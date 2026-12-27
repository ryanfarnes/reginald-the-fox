# Reginald the Fox

A peaceful low-poly forest to roam together. Type your name, pick one of 26 animals and send friends your link. It runs in the browser: no accounts and nothing to install.

![Foxes, bears, mountain lions, skunks, beavers and others gathered by a pond, with an owl overhead](public/preview.jpg)

## Who you can be

- **Foxes:** Reginald, Elizabeth, Henry, George, Cecilia
- **Grizzly bears:** Boris, Sarah, Sasha, Acen
- **Mountain lions:** Growler, Mrs. Growler, Growler Jr.
- **Skunks:** Mr. Skunk, Mrs. Skunk, Skunk Kit #1, Skunk Kit #2
- **Wolverines:** Wallace, Willamina, Willy, Wanda
- **Beavers:** Mr. Beaver, Mrs. Beaver, Beaver Kit #1, Beaver Kit #2
- **Bobcat:** Bobby
- **Owl:** Mr. Owl

Each character can be played by one person at a time. Relatives nobody is playing keep the nearest played one company from a few steps away: they hunt, graze, gnaw, play tag, sit and rest, each kind in its own way.

Every family has a home within a short walk of the pond: the foxes' den, the bears' cave up the mountainside, the mountain lions' den of fallen trees, Bobby's boulder, the skunks' hollow log, the wolverines' snow den, the beavers' lodge and Mr. Owl's lookout. There is also a cave behind the falls and a hollow old oak. Anyone may go into any of them. The mountains are to the north; on the other sides the woods go on into the haze.

## Controls

| | Keyboard | Phone |
|---|---|---|
| Forward, back up | W and S, or the up and down arrows | Left thumb up and down |
| Turn | A and D, or the left and right arrows | Left thumb sideways |
| Run | Shift | Push the left thumb all the way |
| Jump: tap for a hop, hold to leap higher | Space | Jump |
| Come up in water, or fly as the owl | Space | Up, Fly |
| Dive, or fly down as the owl | Q | Dive, Down |
| Eat berries and acorns. As a beaver, take a piece of a felled tree and lay it on the dam | E | Eat |
| Call, or slap the beaver's tail | C | Call, Tail slap |
| Special move | Space three times, quickly | Jump three times, quickly |
| Map, seasons and who is here | M | Map |
| Look around | Drag | Right thumb |
| Camera back behind you | F | |
| Show or hide names | T | |
| Show or hide signposts | G | |
| Sound on or off | V | Button in the map |
| Switch animal | Escape | Switch |

Special moves:

- **Skunks** turn round and spray.
- **Fox kits** crouch and sweep their tails.
- **Beavers** beside a tree gnaw it until it falls. Beavers nobody is playing come and drag it to the dam piece by piece. A new tree grows after a few minutes.
- **Mountain lions, Bobby, wolverines and bears** beside a tree climb it. Bears slowly slip down again.

And without tapping three times:

- **Foxes** that hold a jump while standing or trotting go straight up and come down nose first.
- **Mr. Owl** settles on a branch when you tap Space near one in flight. In a thunderstorm he is the one the lightning finds; he flies on regardless.

## Seasons and weather

Whoever has been in the forest longest chooses the season on the map. In spring, gusts blow blossoms about; in summer a thunderstorm comes through now and then; in autumn leaves fly; in winter it snows, and the pond freezes over with two openings in the ice. Walk into one, or press Q beside it, to go under; hold Space to swim to one and leap out. Pressing the current season again calls up its weather.

## Private forests

Every forest has a link of its own, such as `your-address/?forest=clover-finch-hollow-287`. Only people who open the same link meet. Someone who comes without one gets an empty forest to themselves, and finds the same one again next time. **Copy link** gives you the link to send to friends, and **New forest** starts another.

## Put it online

1. **GitHub:** create a new, empty repository. On its page choose **uploading an existing file**, then drag in everything inside this folder, including the `public` folder. `package.json` should end up at the top level, not inside another folder. Commit.
2. **Render:** choose **+ New**, then **Web Service**, pick the repository and click **Connect**. Fill in:
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Compute: **Free**

   Then click **Deploy**.
3. When the status says **Live**, open the `onrender.com` address, press **Copy link** in the game and send that link to your friends. The bare address would give each of them a forest of their own.

After that, every change saved to the repository goes online by itself.

## Good to know

- On Render's free plan the server sleeps after 15 quiet minutes. The next visitor waits about a minute while it wakes.
- Up to 26 players share a forest, one for each character. The server takes 160 players in all.
- The map panel shows how many frames per second the game is running at. On phones it draws less detail, and it lowers its sharpness by itself when frames come slowly.
- Nothing is stored. Names pass through a filter for rude words, and there is no chat.

## Run it on your own computer

With [Node.js](https://nodejs.org) 22 installed: `npm install`, then `npm start`, then open http://localhost:3000.

## What is where

- `server.js` serves the game, passes positions between players and makes sure no two people play the same character. The limits are at the top.
- `public/index.html` is the whole game, sounds included. What each kind of animal can do is in `KIND`; anything a line leaves out has a default, so every animal can jump, swim and dive.
- `public/cast.bin` holds the animals' shapes and movement, and `kit.bin` the trees, rocks and other pieces. Both were made in Blender. `layout.json` holds the characters, the colors and a few fixed places; the land itself is grown by the page, the same way each time.
