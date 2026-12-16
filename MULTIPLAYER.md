# Playing together (14 December 2026)

| | How | State |
|---|---|---|
| One TV, 2 to 4 people | A Mac runs a copy of the game for each and sends one picture. The list on the TV: against each other, or together against the computer. Everybody needs a controller, or a phone as one. | Works in the simulated TV. Not tried on a real one. |
| Two to eight screens (Macs, PCs, Steam Decks, phones) | The page: "Play with somebody". One makes a match and gets a code of 5 letters, the others type it in. | Needs a relay of your own (below). Works between two pages on one Mac. Not tried between two devices. |
| One computer, 2 people | The page: "Two people on this screen". Two controllers, or one and the mouse. | Two copies run; real controllers not tried. |
| Two TVs | Not built. | |

## How
- Every screen runs the whole game and only the orders travel (`engine/redalert/kinsman_net.cpp` starts the match by itself).
- Pages find each other through a relay (its address: `web/relay.js`), then talk directly (WebRTC, `web/link.js`). In two different homes a
  public STUN server of Google's tells each its own address; some networks do not allow direct links, and there is no detour yet.
- Only maps with a starting place for everybody are offered (`web/maps.mjs`; a map without marked places takes up to 4, and the engine picks them).
- The TV's menu stops a split-screen match for everybody.

## The relay (bring your own)
None is built in. It only passes a few short messages while screens find each other (and a map passed on by a code); the
game itself goes directly between them. It holds rooms, each named by a token (`avs` + the 5-letter code for a match, `avm` + it for a map),
answers JSON, and allows any origin (CORS). Every request is a POST with a JSON body:

    ?a=open&tok=T              {"sec":S}                    the host claims the room with a secret of its own
    ?a=tv&tok=T&since=N&w=1    {"sec":S,"out":{PH:[msgs]}}  the host: delivers to each guest (PH) what it has for them, and gets
                                                            {"seq":N,"msgs":[...]}: guests' messages newer than since, each with
                                                            its "ph"; w=1: held up to a second until there is something
    ?a=tv&...&n=1                                           the same, only delivering (brings nothing back)
    ?a=c&tok=T&ph=PH&since=N   [msgs]                       a guest: sends, and gets {"seq","msgs" (the host's for PH),
                                                            "tv": whether a host holds the room}

A wrong secret gets 403; old rooms and messages may be dropped after a minute or so.

## Two TVs: what is missing
The Kinsman app holds one TV at a time; sound comes from the Mac, so in another room it would have to go to that TV; the TV's program would have
to join the page's matches (a WebRTC library for Node).
