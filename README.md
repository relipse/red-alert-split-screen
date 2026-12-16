# Allies vs Soviets: Red Alert (1996) in a web browser

![Two players in split screen on one TV: the Allies on the left, the Soviets on the right](docs/split-screen-on-tv.png)

The real-time strategy game, built from the source code Electronic Arts published, running as WebAssembly in a page: on a Mac, Windows,
Linux, a Steam Deck, an iPhone, iPad or Android phone. Unofficial; not made, approved or supported by Electronic Arts.

> **🖱️🖱️ MULTIPLE MICE ARE SUPPORTED!** Plug in several mice and each one is a player of its own, with its own pointer in its own
> part of the screen: everybody clicks, selects and orders at the same time. Side buttons and the wheel work too (to my base, scrolling
> the building list; change them under Controls). A web browser alone joins all mice into one pointer, so something must read them one
> by one: **`./test-on-mac.sh` (or `node serve.mjs`) does** (`mice/`: Mac, Windows, Linux), and so does the free
> Kinsman app. On a Mac, allow it once under System Settings > Privacy & Security > Input Monitoring
> (Terminal for `test-on-mac.sh`). Then: Split screen on this screen; the mice are handed out by themselves, or "Choose who plays where".
>
> **On a Mac, without this only one mouse works:** System Settings > Privacy & Security > Input Monitoring, turn on
> **Kinsman Platform TV Controller** (or **Terminal**, for `test-on-mac.sh`), then open it again.
>
> <img src="docs/mac-input-monitoring.png" alt="Input Monitoring in System Settings with Kinsman Platform TV Controller turned on" width="600">

- **Play alone:** the missions of both sides, or a battle against the computer on 400 maps (or a new one made by chance).
- **Split screen on one screen:** 2 to 8 people, each with a part of the screen and a whole copy of the game (they play over a network
  inside the page). Controllers, this computer's mouse and keyboard; "Choose who plays where": each person presses a button to take a part.
- **Play with somebody:** each on their own screen, joined by a 5-letter code (needs a relay of your own: see "Put it on a site").
- **Map editor**, and **Controls**: what every controller and mouse button does (side buttons, the wheel scrolling the building list).

The game's own files (pictures, sound, missions) are **not** here. Electronic Arts gave the two discs away as freeware in 2008; the page
fetches them from the Internet Archive when the player says so, and the browser keeps them.

## Try it on a Mac (or any computer with Node.js 18+)
    ./test-on-mac.sh            # serves web/ at http://127.0.0.1:8123/ and opens it
    node serve.mjs 8123         # the same, without opening a browser (Windows, Linux)
The page must be **cross-origin isolated** (the engine uses threads): `serve.mjs` sends the two headers. It also reads every mouse on its own
for the page (only for pages from this computer); `NO_MICE=1` leaves that out. Linux: be in the `input` group (`sudo usermod -aG input $USER`). Opening `web/index.html` as a
file does not work.

## Put it on a site
Copy `web/` to the server and send these headers with every file of it (Apache: `.htaccess` with mod_headers):

    Cross-Origin-Opener-Policy: same-origin
    Cross-Origin-Embedder-Policy: require-corp

and serve `.wasm` as `application/wasm`. A folder's address should open `index.html`.
"Play with somebody" and passing a map on by a code need a relay of your own, a small server through which the screens find each
other: put its address in `web/relay.js` (or open the page with `?relay=<its address>`). What it must do: [MULTIPLAYER.md](MULTIPLAYER.md).
Without one, everything else works: alone, against the computer, split screen.

## Build the engine (WebAssembly)
Needs [Emscripten](https://emscripten.org) (`emcmake` in the PATH), CMake and Ninja:

    ./build-web.sh              # engine/ -> web/vanillara.js, web/vanillara.wasm

`engine/` is [Vanilla Conquer](https://github.com/TheAssemblyArmada/Vanilla-Conquer) (commit 9103a8e) with the changes in `CHANGES.md`:
the engine as WebAssembly with its own sound mixer, several copies playing each other in one page (`KINSMAN_SEAT`, `common/wspudp.cpp`),
a match that starts by itself as settled in the page (`redalert/kinsman_net.cpp`), split screen and battle maps.

## Licence
GNU General Public License 3 with Electronic Arts' additional terms: `LICENSE`. Details, and the battle maps by players: `LICENSES.md`.
"Command & Conquer" and "Red Alert" are trademarks of Electronic Arts.
