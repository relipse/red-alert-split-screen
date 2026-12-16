// What a controller's buttons do in the game: set by themselves, and everybody can change them. For the page and for the launcher (the TV).
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
// [id, name, how, key (SDL scancode) or mouse button]
export const ACTIONS = [['select', 'Select, order (hold: box)', 'click', 'a'], ['cancel', 'Cancel', 'click', 'b'], ['add', 'Hold: add to the group', 'hold', 225], ['force', 'Hold: fire anyway', 'hold', 224], ['fast', 'Hold: faster pointer', 'fast', 0], ['stop', 'Stop', 'tap', 22], ['guard', 'Guard here', 'tap', 10], ['scatter', 'Scatter', 'tap', 27], ['form', 'March in formation', 'tap', 9],
  ['base', 'To my base', 'tap', 11], ['all', 'Select all here', 'tap', 8], ['next', 'Next unit', 'tap', 17], ['prev', 'Previous unit', 'tap', 5], ['follow', 'The view follows what is selected: on, off', 'line', 'v -1'], ['repair', 'Repair on, off', 'tap', 23], ['sell', 'Sell on, off', 'tap', 28], ['radar', 'Radar map near, far', 'tap', 24], ['down', 'Building list down', 'tap', 81], ['up', 'Building list up', 'tap', 82], ['team1', 'Team 1 (with fire anyway: make it)', 'tap', 30], ['team2', 'Team 2 (with fire anyway: make it)', 'tap', 31], ['team3', 'Team 3 (with fire anyway: make it)', 'tap', 32], ['ally', 'Ally with whose thing is selected (A)', 'tap', 4], ['queue', 'Hold: moves one after another (Q)', 'hold', 20], ['cmds', 'A menu of commands, where it points (mouse)', 'cmds', 0], ['menu', 'The game’s own menu', 'tap', 41], ['none', 'Nothing', 'none', 0]];
export const BUTTONS = [['a', 'A (Cross)'], ['b', 'B (Circle)'], ['x', 'X (Square)'], ['y', 'Y (Triangle)'], ['lb', 'LB (L1)'], ['rb', 'RB (R1)'], ['lt', 'LT (L2)'], ['rt', 'RT (R2)'], ['ls', 'Left stick pressed (L3)'], ['rs', 'Right stick pressed (R3)'], ['options', 'View (Share)']];
export const NORMAL = { a: 'select', b: 'cancel', x: 'add', y: 'stop', lb: 'base', rb: 'queue', lt: 'force', rt: 'fast', ls: 'next', rs: 'repair', options: 'menu', mx: 'base', m4: 'force', m5: 'queue', mr: 'cancel', sl: 'base', sr: 'next', wu: 'prev', wd: 'next',          // wu, wd: the wheel turned up, down over the map
 
  t3: 'cmds', g3l: 'base', g3r: 'next', g3u: 'all', g3d: 'stop', t4: 'radar', g4l: 'sell', g4r: 'repair', g4u: 'scatter', g4d: 'guard' };          // 3 and 4 fingers: a tap, swipes
/** A mouse's own: its left and right buttons always select and cancel, its middle button (the wheel pressed) does what mx says. Its wheel
 *  turns the building list when it points at it (Controls). */
export const MOUSE = [['mx', 'Middle button (press the wheel)']];
/** On this computer's screen also: the side buttons (back, forward), what the wheel does, and the mouse kept inside the game */
export const SIDE = [['m4', 'Back side button'], ['m5', 'Front side button']];
/** Sideways: a trackpad's two fingers swiped left or right, or a mouse's thumb wheel or tilted wheel */
export const SWIPE = [['sl', 'left'], ['sr', 'right']];
/** three and four fingers (a Mac's trackpad in the Kinsman app, a touch screen): a tap and four swipes each */
export const FINGERS = [3, 4].map(n => [n, [['t' + n, 'Tap (press and lift)'], ['g' + n + 'l', 'Swipe left'], ['g' + n + 'r', 'Swipe right'], ['g' + n + 'u', 'Swipe up'], ['g' + n + 'd', 'Swipe down']]]);
export const PAN = [['on', 'Two fingers (as in today\'s games)'], ['three', 'Three fingers'], ['four', 'Four fingers'], ['off', 'Not with fingers']];
export const WHEEL = [['near', 'Over a column of the sidebar: scrolls that one; over the map: as chosen below'], ['list', 'Anywhere: scrolls both lists'], ['off', 'Nothing']];
/** where the wheel is over the side: which column (0 buildings, 1 units, the line between them at 563 of 640 dots); -1: not over it */
export const stripAt = (x, w) => (x > w * .75 ? (x < w * .88 ? 0 : 1) : -1);
/** which way the wheel turns the list: 'normal' = the wheel turned away from you scrolls up */
export const WDIR = [['normal', 'Turned up: the list goes up'], ['reverse', 'The other way round']];
/** how fast this player's pointer moves (a controller, a mouse of its own, a mouse kept inside the game) */
export const SPEED = [['normal', 'Normal'], ['slow', 'Slow'], ['fast', 'Fast'], ['faster', 'Faster']], SPEEDS = { slow: 0.6, normal: 1, fast: 1.5, faster: 2.2 };
const EXTRA = { mgrab: ['on', 'off'], wheel: WHEEL.map(w => w[0]), lock: ['on', 'off'], wdir: WDIR.map(w => w[0]), speed: SPEED.map(w => w[0]), pan: ['on', 'three', 'four', 'off'] };          // pan: which fingers on a trackpad move the map (on: two)
/** buttons a mouse may have beyond the usual five (added on the Mouse page): b6 to b16 */
export const isMore = k => /^b([6-9]|1[0-6])$/.test(k);
const by = new Map(ACTIONS.map(a => [a[0], a]));
/** What was kept, as far as it makes sense. Somebody must be able to select: without a button for that, A does it. */
export function clean(o) { const r = { ...NORMAL }; for (const k in NORMAL) if (o && by.has(o[k])) r[k] = o[k]; for (const k in EXTRA) r[k] = EXTRA[k].includes(o?.[k]) ? o[k] : EXTRA[k][0]; for (const k in o ?? {}) if (isMore(k) && by.has(o[k])) r[k] = o[k]; if (!Object.values(r).includes('select')) r.a = 'select'; return r; }
/** Each controller or mouse may have buttons of its own: { all: set, own: { key: set } }; an old single set is everybody's.
 *  key: devKey(kind, name): 'pad:xbox wireless controller', 'mouse:mx anywhere 3s', 'pointer' (this computer's mouse), 'player:anna' (TV). */
export function profiles(o) { if (o && !o.all && !o.own) return { all: clean(o), own: {} }; const own = {}; for (const [k, v] of Object.entries(o?.own ?? {}).slice(0, 40)) if (k.length < 90) own[k] = clean(v); return { all: clean(o?.all), own }; }
export const devKey = (kind, name = '') => kind === 'pointer' ? 'pointer' : kind + ':' + String(name).replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim().toLowerCase().slice(0, 60);
export const setOf = (pr, key) => (key && pr.own[key]) || pr.all;
export const action = id => { const a = by.get(id) ?? by.get('none'); return { id: a[0], name: a[1], how: a[2], key: a[3] }; };
/** the next or the one before (the menu of commands is a mouse's only: the TV and controllers skip it) */
export const turn = (set, b, step) => { const l = ACTIONS.filter(a => a[2] !== 'cmds'), i = l.findIndex(a => a[0] === set[b]); return clean({ ...set, [b]: l[(i + step + l.length) % l.length][0] }); };
/** Does what the button does: to = {button(name, on), key(code, on)}. -> true for "faster", which the caller does */
export function act(set, b, on, to) { const a = action(set[b]); if (a.how === 'click') to.button(a.key, on); else if (a.how === 'hold' || a.how === 'tap') to.key(a.key, on); else if (a.how === 'line' && on) to.line?.(a.key); return a.how === 'fast'; }
