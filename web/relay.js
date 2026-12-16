// The relay through which screens find each other: "Play with somebody" (link.js) and passing a map on by a code (share.mjs).
// There is none built in: put the address of your own here, or open the page with ?relay=<its address>. Without one those
// two say so; everything else (alone, against the computer, split screen) needs no server. What a relay does: MULTIPLAYER.md.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
export const RELAY = new URLSearchParams(globalThis.location?.search ?? '').get('relay') || '';
export const NO_RELAY = 'Playing with other screens needs a relay server of your own: see MULTIPLAYER.md.';
