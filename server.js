// Reginald the Fox: serves the game and passes each player's position to everyone else in the same forest.
// Nothing is stored. Players have no accounts; a name lasts only while its player is connected.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { englishDataset, englishRecommendedTransformers, RegExpMatcher } from 'obscenity';
import { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 3000;
const PER_FOREST = 26;            // one player for each character; when a forest is full, the next player with its link starts another one
const MOST_PLAYERS = 160;         // across all forests, to suit a small server
const TICK = 100;                 // positions go out ten times a second, and only the ones that changed
const AWAY = 12 * 60_000;         // a player who has sent nothing for this long is let go, so the server can sleep

// ---------------------------------------------------------------- the game's files, kept in memory
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg' };
const files = new Map();
(function load(dir, base) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const path = join(dir, e.name);
    if (e.isDirectory()) { load(path, `${base}${e.name}/`); continue; }
    let body = readFileSync(path);
    if (e.name === 'index.html') body = Buffer.from(body.toString().replaceAll('%ORIGIN%', process.env.RENDER_EXTERNAL_URL || ''));   // link previews need the full address
    const type = TYPES[extname(e.name)] || 'application/octet-stream';
    files.set(base + e.name, { body, type, etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"`, squeeze: !/^image\//.test(type), packed: {} });
  }
})(fileURLToPath(new URL('./public', import.meta.url)), '/');

const pack = {
  br: body => promisify(brotliCompress)(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }),
  gzip: body => promisify(gzip)(body, { level: 9 }),
};
const POLICY = "default-src 'none'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' ws: wss:; media-src blob:; base-uri 'none'; form-action 'none'";

const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const path = req.url.split('?')[0];
    if (path === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok'); return; }
    const f = files.get(path === '/' ? '/index.html' : path);
    if (!f) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
    const head = { 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', Vary: 'Accept-Encoding' };
    if (path === '/' || path === '/index.html') head['Content-Security-Policy'] = POLICY;
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, head).end(); return; }
    const takes = req.headers['accept-encoding'] || '', how = f.squeeze && (/\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) ? 'gzip' : null);
    const body = how ? await (f.packed[how] ??= pack[how](f.body)) : f.body;   // squeezed once, on first use
    if (how) head['Content-Encoding'] = how;
    head['Content-Length'] = body.length;
    res.writeHead(200, head).end(req.method === 'HEAD' ? undefined : body);
  } catch (e) { console.error('request failed:', e.message); if (!res.headersSent) res.writeHead(500); res.end(); }
});

// ---------------------------------------------------------------- players
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
function tidyName(s) {
  const name = [...s.normalize('NFKC').replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
  return rude.hasMatch(name) || rude.hasMatch(name.replace(/[^\p{L}\p{N}]/gu, '')) ? '' : name;
}

const forests = new Set();        // each forest is a Map of player number -> player. Its code is in the link: only people with the same link are in the same forest
const CODE = /^[a-z0-9]+(-[a-z0-9]+){0,5}$/, codeOf = url => { const c = new URL(url, 'http://x').searchParams.get('forest') || 'open'; return c.length <= 48 && CODE.test(c) ? c : null; };
const wss = new WebSocketServer({ noServer: true, maxPayload: 256, perMessageDeflate: false });
const words = o => JSON.stringify(o);
function shout(forest, data, opts) { for (const p of forest.values()) if (p.ws.readyState === 1 && (typeof data === 'string' || p.ws.bufferedAmount < 32_768)) p.ws.send(data, opts); }

const REGROW = 280_000, MOST_CUTS = 60;   // felled trees grow back after a while, as they do on the page
const standing = forest => (forest.cuts = forest.cuts.filter(c => Date.now() - c.at < REGROW));

let arrivals = 0;
const keeper = forest => [...forest.values()].reduce((a, b) => (b.came < a.came ? b : a));       // whoever has been here longest looks after the season

function welcome(ws, code) {
  let forest = [...forests].find(f => f.code === code && f.size < PER_FOREST);
  if (!forest) { forests.add(forest = new Map()); forest.code = code; forest.season = 'summer'; forest.since = Date.now(); forest.cuts = []; }
  let id = 0; while (forest.has(id)) id++;
  const me = { ws, id, came: ++arrivals, name: '', who: -1, entry: null, fresh: false, heard: Date.now(), alive: true, budget: 60, at: Date.now(), cutAt: 0 };
  ws.send(words({ you: id, names: [...forest.values()].filter(p => p.name).map(p => [p.id, p.name]), season: forest.season, age: Math.round((Date.now() - forest.since) / 100) / 10, keeper: forest.size ? keeper(forest).id : id, cuts: standing(forest).map(c => [c.x, c.z, c.turn, Math.round((Date.now() - c.at) / 1000)]) }));
  const now = [...forest.values()].filter(p => p.entry).map(p => p.entry);
  if (now.length) ws.send(Buffer.concat([Buffer.of(4), ...now]), { binary: true });
  forest.set(id, me);

  ws.on('pong', () => { me.alive = true; });
  ws.on('error', () => {});       // a broken connection also closes, below
  ws.on('message', (data, binary) => {
    const t = Date.now(); me.budget = Math.min(60, me.budget + (t - me.at) * .03); me.at = t;   // about 30 messages a second is plenty
    if (me.budget < 1) return; me.budget--; me.heard = t;
    if (binary) {
      if (data.length !== 13 || data[0] !== 4 || (data[10] & 63) !== me.who) return;             // [4, x, z, height, turn, speed, character and what it is doing, calls and mood, special move]
      const x = data.readInt16LE(1), z = data.readInt16LE(3), y = data.readInt16LE(5);
      if (Math.abs(x) > 12500 || Math.abs(z) > 12500 || y < -900 || y > 9000) return;
      const e = Buffer.allocUnsafe(14); e.writeUInt16LE(id, 0); data.copy(e, 2, 1, 13); me.entry = e; me.fresh = true;
    } else {
      let m; try { m = JSON.parse(data); } catch { return; }
      if (Number.isInteger(m?.who) && m.who >= 0 && m.who < 64) {                               // asking to play someone: only if nobody else is. Who exists is the page's business
        if ([...forest.values()].some(p => p !== me && p.who === m.who)) { ws.send(words({ taken: m.who })); return; }
        if (me.who !== m.who) { me.who = m.who; me.entry = null; me.fresh = false; } ws.send(words({ yours: m.who })); return;
      }
      if (SEASONS.includes(m?.season)) {                                                         // the season, and how long it has lasted: the weather runs on that
        if (keeper(forest) !== me) return; const age = Number.isFinite(m.age) ? Math.max(0, Math.min(1e6, m.age)) : 0; forest.season = m.season; forest.since = t - age * 1000;
        for (const p of forest.values()) if (p !== me && p.ws.readyState === 1) p.ws.send(words({ season: m.season, age })); return;
      }
      if (Array.isArray(m?.cut)) {                                                               // a beaver has brought down a tree: tell everyone, and remember it until a new one grows
        const [x, z, turn] = m.cut; if (![x, z, turn].every(Number.isFinite) || Math.abs(x) > 80 || Math.abs(z) > 80 || Math.abs(turn) > 9 || t - me.cutAt < 4000) return;
        me.cutAt = t; const list = standing(forest); if (list.length >= MOST_CUTS || list.some(c => Math.hypot(c.x - x, c.z - z) < .5)) return;
        list.push({ x, z, turn, at: t }); for (const p of forest.values()) if (p !== me && p.ws.readyState === 1) p.ws.send(words({ cut: [x, z, turn, 0] })); return;
      }
      if (typeof m?.name !== 'string') return;
      const name = tidyName(m.name); if (name !== me.name) { me.name = name; shout(forest, words({ name: [id, name] })); }
    }
  });
  ws.on('close', () => { const was = keeper(forest) === me; forest.delete(id); if (forest.size) shout(forest, words(was ? { left: id, keeper: keeper(forest).id } : { left: id })); else forests.delete(forest); });
}

server.on('upgrade', (req, socket, head) => {
  let ours = false; try { ours = new URL(req.headers.origin).host === req.headers.host; } catch {}   // only the game's own page may join
  const code = req.url.split('?')[0] === '/play' ? codeOf(req.url) : null;
  if (!ours || !code || wss.clients.size >= MOST_PLAYERS) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  wss.handleUpgrade(req, socket, head, ws => welcome(ws, code));
});

setInterval(() => {
  for (const forest of forests) {
    const moved = []; for (const p of forest.values()) if (p.fresh) { moved.push(p.entry); p.fresh = false; }
    if (moved.length) shout(forest, Buffer.concat([Buffer.of(4), ...moved]), { binary: true });
  }
}, TICK);

setInterval(() => {
  for (const forest of forests) for (const p of forest.values()) {
    if (!p.alive) { p.ws.terminate(); continue; }
    if (Date.now() - p.heard > AWAY) { p.ws.close(4001, 'away'); continue; }
    p.alive = false; p.ws.ping();
  }
}, 30_000);

process.on('SIGTERM', () => {     // Render is restarting or putting the server to sleep: players reconnect by themselves
  for (const ws of wss.clients) ws.close(1012, 'restarting');
  server.close(); setTimeout(() => process.exit(0), 1500);
});
server.listen(PORT, '0.0.0.0', () => console.log(`Reginald the Fox is running on port ${PORT}`));
