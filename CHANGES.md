# What was changed in Vanilla Conquer (December 2026, Kinsman Software)

Only used when the launcher starts the engine (`KINSMAN_PORT` is set). Original: commit 9103a8e, unchanged in `src/vanilla-conquer`.
- `common/kinsman_tv.cpp`, `.h` (new): sends each finished picture as a JPEG, takes the players' buttons, holds the game while the TV's menu is open.
- `common/video_sdl2.cpp`: no window then; the pointer can be put in a place.
- `common/wwkeyboard_sdl2.cpp`: the TV's players count as a game controller.
- `common/paths.cpp`: the folders come from the launcher.
- `redalert/conquer.cpp`: the second disc may arrive while the game is running.
- `redalert/winstub.cpp`: which games the TV's menu may hold (not those over a network).
- `CMakeLists.txt`, `common/CMakeLists.txt`: libjpeg-turbo, the new file.
- `redalert/loaddlg.cpp`: a saved game gets a name by itself (nobody has a keyboard at the TV).
- `common/wspudp.cpp`: several copies on one computer, or in several pages, can play each other (`KINSMAN_SEAT`).
- `common/soundio_common.cpp`, `soundio_openal.cpp`, `soundio_imp.h`, `vqaaudio_openal.cpp`: a sound (also a film's) that ran dry on a busy computer is refilled and started again; the game waited for it for good.
- `redalert/kinsman_net.cpp` (new), with hooks in `init.cpp`, `scenario.cpp`, `house.h`: a match starts by itself, as settled outside; people can be on one side.
- `common/kinsman_tv.cpp`, `redalert/startup.cpp`: split screen, 2 to 4 copies make one picture (`KINSMAN_SPLIT`, `KINSMAN_SPLITS`); with two, each is 640x480.
- `common/kinsman_sound.cpp` (new), `kinsman_tv.cpp`, `mssleep.h`, `wwstd.h`, `video_sdl2.cpp`, `startup.cpp`, both `CMakeLists.txt`: the engine as WebAssembly in a page (Emscripten), with its own sound mixer. `tools/fix-web.py` corrects one thing in what Emscripten makes.

## 1.2.0 (14 December 2026)
- Battle maps: 14 map packs by players (395 maps), new maps by chance (`web/mapkit.mjs`), pictures of all maps; one person alone against the
  computer's armies on any of them. Engine: `kinsman_net.cpp` starts with one person too; `scenario.cpp` uses exactly the marked starting places
  of a map that isn't the original's; `common/file.cpp` no longer looks through whole folders for a file that is there under just its name.
- The controller's buttons can be seen and changed (`web/buttons.mjs`), on the TV and on the page. The three lines / Start open a menu with Exit.
- Split screen: pictures as 4:2:0 JPEG like those of one player (4:4:4 was probably why a Hisense TV showed nothing), and a smaller picture when
  the TV says three times that it couldn't show one. The TV's list moves one step at a time. A card on the TV says what the buttons do.

## 1.2.1 (14 December 2026)
- With a launcher or page around it the engine never opens a controller itself (`video_sdl2.cpp`, `wwkeyboard_sdl2.cpp`): every copy of a split
  screen opened the same one connected to the Mac, so one person moved all pointers.
- A mouse plays on the TV as a player of its own; the platform's arrows no longer lie over the picture. Quick game (a new map), or choose the map.

## 1.3.0 (14 December 2026)
- Map editor on the page (`web/editor.js`); own maps are named by what is in them (`U......MPR`) and go to the TV or another device by a code
  (`web/share.mjs`, through kinsman.cc's relay); in a match between screens the one who makes it sends the map along.

## 1.3.1 (14 December 2026)
- Plays inside the iPhone and iPad app (Kinsman Platform TV Devices): full screen, sideways, without Safari's bars; the app's controllers play it and leave the TV alone meanwhile. On the Mac version of that app it opens in the browser.
- On phones in a browser too: the menu button (bottom left) for Exit during a battle.
