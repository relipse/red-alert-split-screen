// What a controller's buttons do in the game: set by themselves, and everybody can change them. For the page and for the launcher (the TV).
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
// [id, name, how, key (SDL scancode) or mouse button]
export const ACTIONS = [['select', 'Select, order (hold: box)', 'click', 'a'], ['cancel', 'Cancel', 'click', 'b'], ['add', 'Hold: add to the group', 'hold', 225], ['force', 'Hold: fire anyway', 'hold', 224], ['fast', 'Hold: faster pointer', 'fast', 0], ['stop', 'Stop', 'tap', 22], ['guard', 'Guard here', 'tap', 10], ['scatter', 'Scatter', 'tap', 27], ['form', 'March in formation', 'tap', 9],
  ['base', 'To my base', 'tap', 11], ['all', 'Select all here', 'tap', 8], ['next', 'Next unit', 'tap', 17], ['repair', 'Repair on, off', 'tap', 23], ['sell', 'Sell on, off', 'tap', 28], ['radar', 'Radar map near, far', 'tap', 24], ['down', 'Building list down', 'tap', 81], ['up', 'Building list up', 'tap', 82], ['team1', 'Team 1 (with fire anyway: make it)', 'tap', 30], ['team2', 'Team 2 (with fire anyway: make it)', 'tap', 31], ['team3', 'Team 3 (with fire anyway: make it)', 'tap', 32], ['menu', 'The game’s own menu', 'tap', 41], ['none', 'Nothing', 'none', 0]];
export const BUTTONS = [['a', 'A (Cross)'], ['b', 'B (Circle)'], ['x', 'X (Square)'], ['y', 'Y (Triangle)'], ['lb', 'LB (L1)'], ['rb', 'RB (R1)'], ['lt', 'LT (L2)'], ['rt', 'RT (R2)'], ['ls', 'Left stick pressed (L3)'], ['rs', 'Right stick pressed (R3)'], ['options', 'View (Share)']];
export const NORMAL = { a: 'select', b: 'cancel', x: 'add', y: 'stop', lb: 'base', rb: 'all', lt: 'force', rt: 'fast', ls: 'next', rs: 'repair', options: 'menu', mx: 'base', m4: 'base', m5: 'all' };
/** A mouse's own: its left and right buttons always select and cancel, its middle button (the wheel pressed) does what mx says. Its wheel
 *  turns the building list when it points at it (Controls). */
export const MOUSE = [['mx', 'Middle button (press the wheel)']];
/** On this computer's screen also: the side buttons (back, forward), what the wheel does, and the mouse kept inside the game */
export const SIDE = [['m4', 'Back side button'], ['m5', 'Front side button']];
export const WHEEL = [['near', 'Over the building list: scrolls it'], ['list', 'Anywhere: scrolls the building list'], ['off', 'Nothing']];
const EXTRA = { wheel: WHEEL.map(w => w[0]), lock: ['on', 'off'] };
const by = new Map(ACTIONS.map(a => [a[0], a]));
/** What was kept, as far as it makes sense. Somebody must be able to select: without a button for that, A does it. */
export function clean(o) { const r = { ...NORMAL }; for (const k in NORMAL) if (o && by.has(o[k])) r[k] = o[k]; for (const k in EXTRA) r[k] = EXTRA[k].includes(o?.[k]) ? o[k] : EXTRA[k][0]; if (!Object.values(r).includes('select')) r.a = 'select'; return r; }
export const action = id => { const a = by.get(id) ?? by.get('none'); return { id: a[0], name: a[1], how: a[2], key: a[3] }; };
export const turn = (set, b, step) => clean({ ...set, [b]: ACTIONS[(ACTIONS.findIndex(a => a[0] === set[b]) + step + ACTIONS.length) % ACTIONS.length][0] });
/** Does what the button does: to = {button(name, on), key(code, on)}. -> true for "faster", which the caller does */
export function act(set, b, on, to) { const a = action(set[b]); if (a.how === 'click') to.button(a.key, on); else if (a.how === 'hold' || a.how === 'tap') to.key(a.key, on); return a.how === 'fast'; }
