// What the player does -> the game: mouse, keyboard, controller, touch.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { wake } from './game.js';
// ---- the controllers here. A Steam Deck whose Steam layout sends keys has none: then its own controls, read directly (WebHID,
// the places as in the Linux driver hid-steam.c), or where that is not possible a controller made of those keys (as in play/index.php).
import { act, action, clean } from './buttons.mjs';
let set = clean((() => { try { return JSON.parse(localStorage.getItem('avs.buttons')); } catch { return null; } })()); export const buttonSet = () => set; export function keepButtons(o) { set = clean(o); try { localStorage.setItem('avs.buttons', JSON.stringify(set)); } catch { /* private window */ } }
const DECK = !!window.kinsmanNative?.deck, raw = { pad: null, at: 0 }, held = new Set(), real = () => [...(navigator.getGamepads?.() ?? [])].filter(p => p?.connected);
const LAYOUT = { desk: { Enter: 0, Escape: 1, Space: 3, ControlLeft: 4, AltLeft: 5, Tab: 9, ArrowUp: 12, ArrowDown: 13, ArrowLeft: 14, ArrowRight: 15 },
  wasd: { Space: 0, KeyE: 1, KeyR: 2, KeyF: 3, Escape: 9, Tab: 8, Digit1: 12, Digit3: 13, Digit4: 14, Digit2: 15, KeyW: 'u', KeyS: 'd', KeyA: 'l', KeyD: 'r' } };
let lay = 'desk', keyed = false; try { if (JSON.parse(localStorage.getItem('rf.deckLay')) === 'wasd') lay = 'wasd'; } catch { /* none */ }
const rawOn = () => !!raw.pad && performance.now() - raw.at < 1000, front = () => document.hasFocus();
export function padsNow() {
  const l = real(); if (l.length || !DECK) return l;
  if (rawOn()) return front() ? [raw.pad] : [];
  if (!keyed) return []; const on = new Set([...held].map(c => LAYOUT[lay][c])), x = (on.has('r') ? 1 : 0) - (on.has('l') ? 1 : 0), y = (on.has('d') ? 1 : 0) - (on.has('u') ? 1 : 0);
  return [{ index: 0, connected: true, one: lay === 'desk', axes: [x, y, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: on.has(i), value: on.has(i) ? 1 : 0 })) }];
}
export function deckReport(d) {
  if (d.byteLength < 56 || d.getUint8(0) !== 1 || d.getUint8(1) !== 0 || d.getUint8(2) !== 9) return null;
  const b = (at, bit) => (d.getUint8(at) >> bit) & 1, t = at => Math.min(1, d.getUint16(at, true) / 32767), a = (at, k) => Math.max(-1, Math.min(1, k * d.getInt16(at, true) / 32767));
  const v = [b(8, 7), b(8, 5), b(8, 6), b(8, 4), b(8, 3), b(8, 2), Math.max(b(8, 1), t(44)), Math.max(b(8, 0), t(46)), b(9, 4), b(9, 6), b(10, 6), b(11, 2), b(9, 0), b(9, 3), b(9, 2), b(9, 1)];
  return { index: 0, connected: true, axes: [a(48, 1), a(50, -1), a(52, 1), a(54, -1)], buttons: v.map(x => ({ pressed: x > .5, value: x })) };
}
if (DECK) {
  const watch = async h => { if (h.vendorId !== 0x28de || h.productId !== 0x1205 || !h.collections?.some(c => c.usagePage >= 0xff00)) return;
    try { if (!h.opened) await h.open(); } catch { return; } h.addEventListener('inputreport', e => { const p = deckReport(e.data); if (p) { raw.pad = p; raw.at = performance.now(); } }); };
  navigator.hid?.getDevices().then(l => l.forEach(watch)).catch(() => {}); navigator.hid?.addEventListener('connect', e => watch(e.device));
  const key = e => { const c = e.code; if (e.target?.closest?.('input,textarea') && !/^Arrow(Up|Down)$/.test(c)) return; if (!(c in LAYOUT.desk || c in LAYOUT.wasd)) return;
    if (!real().length) { e.preventDefault(); e.stopImmediatePropagation(); if (rawOn()) return; }
    if (e.type === 'keyup') { held.delete(c); return; } if (real().length) return;
    lay = /^(Enter|ControlLeft|AltLeft)$/.test(c) ? 'desk' : /^(Key|Digit)/.test(c) ? 'wasd' : lay; held.add(c); keyed = true; };
  addEventListener('keydown', key, true); addEventListener('keyup', key, true); addEventListener('blur', () => held.clear());
}
const MB = { 0: 0, 2: 1, 1: 2, 3: 3, 4: 4 };          // a mouse button -> its bit in Hands.mb
const curve = v => (Math.abs(v) < .14 ? 0 : Math.sign(v) * Math.abs(v) ** 1.6);
export const PADTEXT = 'Controller: left stick pointer, right stick scroll, A select and order (hold: box), B cancel, Menu (three lines, Start): menu and exit. The others: Controller and mouse.';
export class Hands {
  /** pads(): which of the connected controllers are this player's */
  constructor(canvas, keys, { pads = l => l, keyboard = true, mouse = () => true } = {}) {
    Object.assign(this, { canvas, keys, mine: pads, keyboard, mouse }); this.game = null; this.onMenu = null;       // onMenu(): the three lines / Start
    this.was = {}; this.ax = {}; this.touch = new Map(); this.add = false;
    const on = (t, n, f, o) => t.addEventListener(n, f, o);
    // fingers and pens: pointer events; a mouse: mouse events (each of its five buttons has its own, which pointer events do not give)
    on(canvas, 'pointerdown', e => { wake(); if (e.pointerType === 'mouse') return; e.preventDefault(); if (!this.game) return; canvas.setPointerCapture?.(e.pointerId); this.down(e); });
    on(canvas, 'pointermove', e => { if (e.pointerType !== 'mouse' && this.game) this.move(e); });
    const up = e => { if (e.pointerType !== 'mouse' && this.game) this.up(e); }; on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
    on(canvas, 'mousedown', e => { wake(); e.preventDefault(); if (!this.game || !this.mouse()) return;
      // kept inside the game (Controls > Mouse): the pointer can't leave this part of the screen; Esc lets it go
      if (set.lock === 'on' && document.pointerLockElement !== canvas && canvas.requestPointerLock && !matchMedia('(pointer:coarse)').matches) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* not here */ } }
      this.at(e); this.press(e.button, true); });
    on(canvas, 'mousemove', e => { if (this.game && this.mouse()) this.at(e); });
    on(window, 'mouseup', e => { if (!this.game || !this.mouse() || !(this.mb & 1 << MB[e.button])) return; e.preventDefault(); this.press(e.button, false); });
    on(canvas, 'auxclick', e => e.preventDefault());                    // the side buttons are not Back and Forward here
    on(canvas, 'wheel', e => { e.preventDefault(); if (!this.game || !this.mouse()) return; this.wy = (this.wy || 0) + (e.deltaMode ? e.deltaY * 40 : e.deltaY); const n = Math.trunc(this.wy / 50); if (n) { this.wy -= n * 50; this.wheel(-n); } }, { passive: false });
    on(window, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => { wake(); if (!this.game || !this.kb() || e.metaKey) return; if (e.repeat) { e.preventDefault(); return; } if (this.game.code(e.code, true)) e.preventDefault(); }); on(window, 'keyup', e => { if (this.kb()) this.game?.code(e.code, false); });
    on(window, 'blur', () => { if (this.game) for (const k of ['shift', 'ctrl', 'alt']) this.game.key(k, false); });
    const b = (t, label, f) => { const x = document.createElement('button'); x.textContent = t; x.setAttribute('aria-label', label); x.tabIndex = -1; on(x, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); wake(); if (this.game) f(x); }); keys.append(x); };
    b('Menu', 'Menu: go on, save, leave', () => this.onMenu?.()); b('Build', 'Show or hide the building list', () => this.click(600, 5)); b('Cancel', 'Cancel', () => { this.game.button('b', true); setTimeout(() => this.game?.button('b', false), 80); }); b('All', 'Select all here', () => this.game.tap('e')); b('Base', 'To my base', () => this.game.tap('h')); b('Stop', 'Stop', () => this.game.tap('s'));
    b('Add', 'Add to the group', x => { this.add = !this.add; x.classList.toggle('on', this.add); this.game.key('shift', this.add); });
    const tick = () => { requestAnimationFrame(tick); if (this.game) this.pads(); }; tick();
  }
  /** a mouse button (0 left, 1 middle, 2 right, 3 back, 4 forward): left and right select and cancel, the others do what Controls says */
  press(b, on) { const g = this.game, i = MB[b]; if (!g || i == null) return; const bit = 1 << i; if (!!(this.mb & bit) === on) return; this.mb = on ? this.mb | bit : this.mb & ~bit;
    if (b === 0) g.button('a', on); else if (b === 2) g.button('b', on); else act(set, ['mx', 'm4', 'm5'][i - 2], on, g); }
  /** the wheel, n notches (up +): the building list, where Controls says */
  wheel(n) { const g = this.game; if (!g || !n || set.wheel === 'off' || (set.wheel !== 'list' && !((this.px ?? 0) > g.w * .75))) return; this.wq = Math.min(6, (this.wq || 0) + Math.abs(n)) * Math.sign(n); if (!this.wt) this.wtick(); }
  wtick() { const g = this.game; if (!g || !this.wq) { this.wt = null; this.wq = 0; return; } const d = Math.sign(this.wq); this.wq -= d; g.tap(d > 0 ? 'up' : 'down'); this.wt = setTimeout(() => this.wtick(), 90); }
  kb() { return typeof this.keyboard === 'function' ? this.keyboard() : this.keyboard; }
  /** A mouse of its own (the Kinsman app keeps each mouse apart: kinsmanNative.gameMice): it moves this part's pointer only;
   *  left = A, right = B, middle = its button in Controller buttons; the wheel over the building list scrolls it. */
  own(o) { const g = this.game; if (!g) return; const r = this.canvas.getBoundingClientRect(), k = r.width ? Math.min(2, g.w / r.width * 1.3) : 1;
    if (this.px == null) { this.px = g.w / 2; this.py = g.h / 2; }
    if (o.dx || o.dy) { this.px = Math.max(0, Math.min(g.w - 1, this.px + o.dx * k)); this.py = Math.max(0, Math.min(g.h - 1, this.py + o.dy * k)); g.to(this.px, this.py); }
    const b = o.b | 0; for (const [bit, btn] of [[1, 0], [2, 2], [4, 1], [8, 3], [16, 4]]) this.press(btn, !!(b & bit));
    if (o.wy) this.wheel(Math.round(o.wy) || Math.sign(o.wy)); }
  use(game) { this.px = this.py = null; this.mb = 0; this.game = game; this.ax = {}; this.add = false; this.keys.hidden = !matchMedia('(pointer:coarse)').matches; for (const x of this.keys.children) x.classList.remove('on'); }
  // the platform's menu is open over the game: nothing stays held down in the game, and what closes the menu is not for the game either
  hold() { if (document.pointerLockElement === this.canvas) document.exitPointerLock?.(); this.mb = 0; clearTimeout(this.wt); this.wt = null; this.wq = 0; const g = this.game; if (!g) return; for (const a in this.ax) if (this.ax[a]) g.axis(a, 0); this.ax = {}; for (const n in this.was) if (n !== 'menu') act(set, n, false, g); for (const n of ['a', 'b']) g.button(n, false); for (const k of ['shift', 'ctrl']) g.key(k, false); this.was = {}; this.held = g; this.game = null; }
  go() { if (!this.held) return; this.game = this.held; this.held = null; this.skip = true; }
  spot(e) { const r = this.canvas.getBoundingClientRect(), g = this.game, k = Math.min(r.width / g.w, r.height / g.h), x = (e.clientX - r.left - (r.width - g.w * k) / 2) / k, y = (e.clientY - r.top - (r.height - g.h * k) / 2) / k; return [Math.max(0, Math.min(g.w - 1, x)), Math.max(0, Math.min(g.h - 1, y))]; }
  at(e) { const g = this.game;
    if (document.pointerLockElement === this.canvas) { const r = this.canvas.getBoundingClientRect(), k = Math.min(r.width / g.w, r.height / g.h) || 1; if (this.px == null) { this.px = g.w / 2; this.py = g.h / 2; }
      if (e.type === 'mousemove') { this.px = Math.max(0, Math.min(g.w - 1, this.px + e.movementX / k)); this.py = Math.max(0, Math.min(g.h - 1, this.py + e.movementY / k)); } g.to(this.px, this.py); return; }
    const [x, y] = this.spot(e); this.px = x; this.py = y; g.to(x, y); }
  click(x, y) { const g = this.game; g.to(x, y); setTimeout(() => g.button('a', true), 50); setTimeout(() => g.button('a', false), 130); setTimeout(() => this.rest(), 260); }
  // a finger that left does not leave the pointer at the edge, where the map would go on scrolling
  rest() { if (!this.touch.size && this.game) this.game.to(this.game.w / 2, this.game.h / 2); }
  // ---- one finger: tap = click there, drag = a box around units. Two: push the map; a short tap with two: cancel
  down(e) { this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), spot: this.spot(e) }); if (this.touch.size === 2) { if (this.box) { this.game.button('a', false); this.box = false; } this.two = { t: performance.now(), far: 0 }; } }
  move(e) { const f = this.touch.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY;
    if (this.two) { const a = [...this.touch.values()], dx = a.reduce((s, p) => s + p.x - p.x0, 0) / a.length, dy = a.reduce((s, p) => s + p.y - p.y0, 0) / a.length; this.two.far = Math.max(this.two.far, Math.hypot(dx, dy)); if (this.two.far > 10) { this.axis('rx', Math.max(-1, Math.min(1, dx / 70))); this.axis('ry', Math.max(-1, Math.min(1, dy / 70))); } return; }
    if (!this.box && Math.hypot(f.x - f.x0, f.y - f.y0) > 12) { this.box = true; this.game.to(...f.spot); this.game.button('a', true); }
    if (this.box) this.at(e); }
  up(e) { const f = this.touch.get(e.pointerId); if (!f) return; this.touch.delete(e.pointerId);
    if (this.two) { if (!this.touch.size) { this.axis('rx', 0); this.axis('ry', 0); if (this.two.far <= 10 && performance.now() - this.two.t < 400) { this.game.button('b', true); setTimeout(() => this.game?.button('b', false), 80); } this.two = null; } return; }
    if (this.box) { this.at(e); this.box = false; const g = this.game; setTimeout(() => g.button('a', false), 30); setTimeout(() => this.rest(), 200); } else this.click(...f.spot); }
  axis(a, v) { if (Math.abs((this.ax[a] ?? 0) - v) > .01 || (v === 0 && this.ax[a])) { this.ax[a] = v; this.game.axis(a, v); } }
  // ---- controllers: everybody here shares the pointer
  pads() {
    const v = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0 }, now = {}; let any = false;
    for (const p of this.mine(padsNow())) { any = true; const h = i => p.buttons[i]?.pressed || p.buttons[i]?.value > .5;
      v.lx += curve(p.axes[0] ?? 0) + .7 * (h(15) - h(14) || 0); v.ly += curve(p.axes[1] ?? 0) + .7 * (h(13) - h(12) || 0); v.rx += curve(p.axes[2] ?? 0); v.ry += curve(p.axes[3] ?? 0); for (const [i, n] of [[0, 'a'], [1, 'b'], [2, 'x'], [3, 'y'], [4, 'lb'], [5, 'rb'], [6, 'lt'], [7, 'rt'], [9, 'menu'], [8, 'options'], [10, 'ls'], [11, 'rs']]) if (h(i)) now[n === 'b' && p.one ? 'menu' : n] = true; }       // (one: Steam's Desktop layout sends Esc for B and for the three lines alike. The way out matters more; a right click, L2, cancels too)
   
    if (!any && !this.had) return; this.had = any; if (this.skip) { if (Object.keys(now).length) return; this.skip = false; } if (Object.keys(now).length) wake();
    for (const n in now) if (n !== 'menu' && action(set[n]).how === 'fast') v.rt = 1;
    if (!this.two) for (const a in v) this.axis(a, Math.max(-1, Math.min(1, v[a])));
    const g = this.game; for (const n of ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'ls', 'rs', 'options', 'menu']) { const a = !!now[n]; if (a === !!this.was[n]) continue; if (n === 'menu') { if (a) { this.was = now; this.onMenu?.(); return; } } else act(set, n, a, g); } this.was = now;
  }
}
