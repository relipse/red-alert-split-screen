# Playing together (14 December 2026)

| | How | State |
|---|---|---|
| One TV, 2 to 4 people | A Mac runs a copy of the game for each and sends one picture. The list on the TV: against each other, or together against the computer. Everybody needs a controller, or a phone as one. | Works in the simulated TV. Not tried on a real one. |
| Two to eight screens (Macs, PCs, Steam Decks, phones) | The page: "Play with somebody". One makes a match and gets a code of 5 letters, the others type it in. | Works between two pages on one Mac, also through kinsman.cc's relay. Not tried between two devices. |
| One computer, 2 people | The page: "Two people on this screen". Two controllers, or one and the mouse. | Two copies run; real controllers not tried. |
| Two TVs | Not built. | |

## How
- Every screen runs the whole game and only the orders travel (`engine/redalert/kinsman_net.cpp` starts the match by itself).
- Pages find each other through `relay.php` (as the TVs do), then talk directly (WebRTC, `web/link.js`). In two different homes a public STUN
  server of Google's tells each its own address; some networks do not allow direct links, and there is no detour yet.
- Only maps with a starting place for everybody are offered (`web/maps.mjs`; a map without marked places takes up to 4, and the engine picks them).
- The TV's menu stops a split-screen match for everybody.

## Two TVs: what is missing
The Kinsman app holds one TV at a time; sound comes from the Mac, so in another room it would have to go to that TV; the TV's program would have
to join the page's matches (a WebRTC library for Node).
