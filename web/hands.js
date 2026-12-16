// What the player does -> the game: mouse, keyboard, controller, touch.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { wake } from './game.js';
// ---- the controllers here. A Steam Deck whose Steam layout sends keys has none: then its own controls, read directly (WebHID,
// the places as in the Linux driver hid-steam.c), or where that is not possible a controller made of those keys (as in play/index.php).
import { act, action, clean, profiles, setOf, devKey, SPEEDS, stripAt } from './buttons.mjs';
// what the buttons do: everybody's, and those a controller or mouse has of its own (buttons.mjs profiles)
let prof = profiles((() => { try { return JSON.parse(localStorage.getItem('avs.buttons')); } catch { return null; } })());
// what each mouse turned out to be: a trackpad or a mouse, and which buttons were pressed on it (so the page shows what it has)
const seenAll = (() => { try { return JSON.parse(localStorage.getItem('avs.seen')) || {}; } catch { return {}; } })();
const keepSeen = () => { try { localStorage.setItem('avs.seen', JSON.stringify(seenAll)); } catch { /* private */ } };
export const seenOf = key => seenAll[key] ?? {};
function saw(key, what) { if (!key) return false; const s = seenAll[key] ??= {}; if (s[what]) return false; s[what] = 1; keepSeen(); seenChanged?.(key); return true; }
let seenChanged = null; export const onSeen = f => { seenChanged = f; };
/** 'trackpad' or 'mouse': as chosen on the page, else as found (a trackpad's name, or the way its scrolling comes) */
export const kindOf = (key, name = '') => seenOf(key).kind ?? (/trackpad|touchpad|touch pad/i.test(name || key) ? 'trackpad' : seenOf(key).pad ? 'trackpad' : 'mouse');
export function setKind(key, kind) { (seenAll[key] ??= {}).kind = kind; keepSeen(); }
export const buttonSet = key => setOf(prof, key); export const buttonProfiles = () => prof;
/** keep a set: for everybody (key ''), or for one controller or mouse; null: that one does as everybody */
export function keepButtons(o, key = '') { if (!key) prof.all = clean(o); else if (o) prof.own[key] = clean(o); else delete prof.own[key]; try { localStorage.setItem('avs.buttons', JSON.stringify(prof)); } catch { /* private window */ } }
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
const MB = { 0: 0, 2: 1, 1: 2, 3: 3, 4: 4 };          // a mouse button -> its bit in Hands.mb (5 and up: the same number; button 6 and up of a mouse)
const bitOf = b => MB[b] ?? (b >= 5 && b < 16 ? b : null);
// macOS turns the system pointer's wheel around (natural scrolling, on by itself); a mouse of its own (raw) is not turned
const MAC = /Mac/.test(navigator.platform || navigator.userAgent);
const curve = v => (Math.abs(v) < .14 ? 0 : Math.sign(v) * Math.abs(v) ** 1.6);
export const PADTEXT = 'Controller: left stick pointer, right stick scroll, A select and order (hold: box), B cancel, Menu (three lines, Start): menu and exit. The others: Controller and mouse.';
// a trackpad scrolls in small, uneven steps (Chrome: wheelDeltaY is 3 times deltaY), and pinches; a mouse wheel in notches
export const markSeen = (key, what) => saw(key, what);
let padVotes = 0; export function padLike(e) { if (seenOf('pointer').kind || seenOf('pointer').pad) return; const t = e.ctrlKey || (e.wheelDeltaY && Math.abs(e.wheelDeltaY) === Math.abs(e.deltaY) * 3 && Math.abs(e.wheelDeltaY) % 120 !== 0) || (e.deltaX && Math.abs(e.deltaX) < 30 && !Number.isInteger(e.deltaX / 4));
  padVotes = t ? padVotes + 1 : Math.max(0, padVotes - 2); if (padVotes >= 6) saw('pointer', 'pad'); }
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
      if (buttonSet('pointer').lock === 'on' && document.pointerLockElement !== canvas && canvas.requestPointerLock && !matchMedia('(pointer:coarse)').matches) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* not here */ } }
      this.at(e); this.press(e.button, true, 'pointer'); });
    on(canvas, 'mousemove', e => { if (this.game && this.mouse()) this.at(e); });
    on(window, 'mouseup', e => { if (!this.game || !this.mouse() || !(this.mb & 1 << bitOf(e.button))) return; e.preventDefault(); this.press(e.button, false, 'pointer'); });
    on(canvas, 'auxclick', e => e.preventDefault());                    // the side buttons are not Back and Forward here
    on(canvas, 'wheel', e => { e.preventDefault(); if (!this.game || !this.mouse()) return; padLike(e); if (e.ctrlKey) return;
      // a trackpad: two fingers dragged move the map (as in today's games); over the building list they still scroll it
      const set = buttonSet('pointer'), g = this.game; if (kindOf('pointer') === 'trackpad' && set.pan === 'on' && !((this.px ?? 0) > g.w * .75)) { this.pan(e.deltaMode ? e.deltaX * 40 : e.deltaX, e.deltaMode ? e.deltaY * 40 : e.deltaY, set); return; }
      this.side(e.deltaMode ? e.deltaX * 40 : e.deltaX, e.deltaMode ? e.deltaY * 40 : e.deltaY, 120, 'pointer'); this.wy = (this.wy || 0) + (e.deltaMode ? e.deltaY * 40 : e.deltaY); const n = Math.trunc(this.wy / 50); if (n) { this.wy -= n * 50; this.wheel(MAC && kindOf('pointer') !== 'trackpad' ? n : -n, 'pointer'); } }, { passive: false });
    on(window, 'contextmenu', e => e.preventDefault());
    on(window, 'keydown', e => { wake(); if (this.cm && e.key === 'Escape') { this.cmShut(); e.preventDefault(); return; } if (!this.game || !this.kb() || e.metaKey) return; if (e.repeat) { e.preventDefault(); return; } if (this.game.code(e.code, true)) e.preventDefault(); }); on(window, 'keyup', e => { if (this.kb()) this.game?.code(e.code, false); });
    on(window, 'blur', () => { if (this.game) for (const k of ['shift', 'ctrl', 'alt']) this.game.key(k, false); });
    const b = (t, label, f) => { const x = document.createElement('button'); x.textContent = t; x.setAttribute('aria-label', label); x.tabIndex = -1; on(x, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); wake(); if (this.game) f(x); }); keys.append(x); };
    b('Menu', 'Menu: go on, save, leave', () => this.onMenu?.()); b('Build', 'Show or hide the building list', () => this.click(600, 5)); b('Cancel', 'Cancel', () => { this.game.button('b', true); setTimeout(() => this.game?.button('b', false), 80); }); b('All', 'Select all here', () => this.game.tap('e')); b('Base', 'To my base', () => this.game.tap('h')); b('Stop', 'Stop', () => this.game.tap('s'));
    b('Add', 'Add to the group', x => { this.add = !this.add; x.classList.toggle('on', this.add); this.game.key('shift', this.add); });
    const tick = () => { requestAnimationFrame(tick); if (this.game) this.pads(); }; tick();
  }
  /** a mouse button (0 left, 1 middle, 2 right, 3 back, 4 forward): left and right select and cancel, the others do what Controls says */
  /** the Players tab in the gap of the game's top bar (play.js draws it and says when it is there): x 166 to 316, y 0 to 13 of the 640 by 400 picture */
  onTab(x = this.px, y = this.py) { const g = this.game, r = this.tabRect; return !!(this.tabOn && g && r && x != null && x >= r[0] && x < r[1] && y < r[2]); }
  press(b, on, key) { if (b === 0 && on && !(this.mb & 1) && !this.tabEat && !this.cm && this.onTab()) { this.tabEat = true; this.onPlayers?.(); return; } if (b === 0 && !on && this.tabEat) { this.tabEat = false; return; }
    if (on) saw(key, 'b' + b);
    const set = buttonSet(key), g = this.game, i = bitOf(b); if (!g || i == null) return; const bit = 1 << i; if (!!(this.mb & bit) === on) return; this.mb = on ? this.mb | bit : this.mb & ~bit;
    const name = ['', 'mr', 'mx', 'm4', 'm5'][i] ?? 'b' + (i + 1);
    if (this.cm) { if (on) { if (b === 0) this.cmRun(this.cm.at); else this.cmShut(); } return; }      // the menu of commands is open: it takes the clicks
    if (b === 1 && set.mgrab !== 'off' && !['hold', 'fast'].includes(action(set.mx).how)) {          // the middle button: held and dragged, it grabs the map; a quick click: what it's set to
      if (on) { this.grab = { t: performance.now(), far: 0 }; return; }
      const gr = this.grab; this.grab = null; clearTimeout(this.panT); this.axis('rx', 0); this.axis('ry', 0);
      if (gr && gr.far < 8 && performance.now() - gr.t < 450) { act(set, 'mx', true, g); setTimeout(() => { if (this.game === g) act(set, 'mx', false, g); }, 60); } return; }
    if (b === 0) g.button('a', on); else if (action(set[name]).how === 'cmds') { if (on) this.cmOpen(key); } else if (b === 2) {      // right: a quick click cancels; held a moment, the menu of commands opens
      if (on) { clearTimeout(this.rHold); this.rHold = setTimeout(() => { this.rHold = null; this.cmOpen(key); }, 380); }
      else if (this.rHold) { clearTimeout(this.rHold); this.rHold = null; g.button('b', true); setTimeout(() => this.game === g && g.button('b', false), 40); } }
    else act(set, name, on, g); }
  // ---- the menu of commands (a mouse button set to it, normally none; the right one if Controls says so): at the pointer, for what is there
  cmOpen(key) { const g = this.game; if (!g) return; this.cmShut(); const gx = this.px ?? g.w / 2, gy = this.py ?? g.h / 2, r = this.canvas.getBoundingClientRect(), k = Math.min(r.width / g.w, r.height / g.h), pr = this.canvas.parentElement.getBoundingClientRect();
    const x = r.left - pr.left + (r.width - g.w * k) / 2 + gx * k, y = r.top - pr.top + (r.height - g.h * k) / 2 + gy * k;
    const T = (ms, f) => setTimeout(() => { if (this.game === g) f(); }, ms), click = (t0 = 0) => { T(t0, () => { g.to(gx, gy); g.button('a', true); }); T(t0 + 80, () => g.button('a', false)); }, tap = (code, t0 = 0) => { T(t0, () => g.key(code, true)); T(t0 + 70, () => g.key(code, false)); };
    const holdClick = code => { T(0, () => g.key(code, true)); click(40); T(200, () => g.key(code, false)); }, mode = code => { tap(code); click(120); T(320, () => { g.button('b', true); }); T(390, () => g.button('b', false)); };
    const items = [['Attack this (fire anyway)', () => holdClick(224)], ['Go here after what they do now (Q)', () => holdClick(20)], ['Ally with whose this is (A)', () => { T(0, () => g.button('b', true)); T(60, () => g.button('b', false)); click(140); tap(4, 320); }],
      ['Follow with the view (on, off)', () => T(0, () => g.line('v -1'))], ['Next unit', () => tap(17)], ['Previous unit', () => tap(5)], ['Select all of mine here', () => tap(8)], ['March in formation', () => tap(9)],
      ['Guard', () => tap(10)], ['Stop', () => tap(22)], ['Scatter', () => tap(27)], ['Sell this', () => mode(28)], ['Repair this', () => mode(23)], ['Close', () => {}]];
    const box = document.createElement('div'); box.className = 'cmds'; box.setAttribute('role', 'menu');
    items.forEach(([t, f], n) => { const b = document.createElement('button'); b.textContent = t; b.tabIndex = -1; b.setAttribute('role', 'menuitem'); b.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); this.cmRun(n); }; b.onmouseenter = () => this.cmAt(n); box.append(b); });
    this.canvas.parentElement.append(box); const W = pr.width, H = pr.height; box.style.left = Math.max(4, Math.min(W - box.offsetWidth - 4, x + 6)) + 'px'; box.style.top = Math.max(4, Math.min(H - box.offsetHeight - 4, y + 6)) + 'px';
    if (document.pointerLockElement === this.canvas && key === 'pointer') document.exitPointerLock?.();
    this.cm = { box, items, at: 0, dy: 0 }; this.cmAt(0); }
  cmAt(n) { const c = this.cm; if (!c) return; c.at = Math.max(0, Math.min(c.items.length - 1, n)); [...c.box.children].forEach((b, i) => b.classList.toggle('on', i === c.at)); }
  cmRun(n) { const c = this.cm; if (!c) return; this.cmShut(); c.items[n]?.[1](); }
  cmShut() { const c = this.cm; this.cm = null; c?.box.remove(); }
  /** the wheel, n notches (up +): the building list, where Controls says */
  /** the wheel, n notches (more than 0: up). Over a column of the sidebar: scrolls that one; over the map: wheel up / down do what is
   *  chosen (previous, next unit), one a notch, not faster than 6 a second; "list": both lists, wherever it is */
  wheel(n, key) { const set = buttonSet(key), g = this.game; if (set.wdir === 'reverse') n = -n; if (!g || !n || set.wheel === 'off') return;
    const col = set.wheel === 'list' ? -1 : stripAt(this.px ?? 0, g.w);
    if (set.wheel !== 'list' && col < 0) { const now = performance.now(); if (now - (this.wmap ?? 0) < 160) return; this.wmap = now; const b = n > 0 ? 'wu' : 'wd'; act(set, b, true, g); setTimeout(() => { if (this.game === g) act(set, b, false, g); }, 60); return; }
    if (col !== this.wcol) this.wq = 0; this.wcol = col; this.wq = Math.min(6, (this.wq || 0) + Math.abs(n)) * Math.sign(n); if (!this.wt) this.wtick(); }
  wtick() { const g = this.game; if (!g || !this.wq) { this.wt = null; this.wq = 0; return; } const d = Math.sign(this.wq); this.wq -= d; if (this.wcol >= 0 && g.strip) g.strip(this.wcol, d > 0); else g.tap(d > 0 ? 'up' : 'down'); this.wt = setTimeout(() => this.wtick(), 90); }
  kb() { return typeof this.keyboard === 'function' ? this.keyboard() : this.keyboard; }
  /** A mouse of its own (the Kinsman app keeps each mouse apart: kinsmanNative.gameMice): it moves this part's pointer only;
   *  left = A, right = B, middle = its button in Controller buttons; the wheel over the building list scrolls it. */
  own(o, name) { const g = this.game, key = devKey('mouse', name); if (!g) return; const r = this.canvas.getBoundingClientRect(), k = (r.width ? Math.min(2, g.w / r.width * 1.3) : 1) * (SPEEDS[buttonSet(key).speed] ?? 1);
    if (this.px == null) { this.px = g.w / 2; this.py = g.h / 2; }
    if (this.cm) { this.cm.dy += o.dy || 0; const st = Math.trunc(this.cm.dy / 18); if (st) { this.cm.dy -= st * 18; this.cmAt(this.cm.at + st); } }
    else if (this.grab && (o.dx || o.dy)) this.grabMove(o.dx, o.dy);
    else if (o.dx || o.dy) { this.px = Math.max(0, Math.min(g.w - 1, this.px + o.dx * k)); this.py = Math.max(0, Math.min(g.h - 1, this.py + o.dy * k)); g.to(this.px, this.py); }
    const b = o.b | 0; for (let i = 0; i < 16; i++) this.press([0, 2, 1, 3, 4][i] ?? i, !!(b & 1 << i), key);
    if (o.wx) { saw(key, 'h'); this.side(o.wx, o.wy || 0, 1, key); }
    if (o.wy) this.wheel(-(Math.round(o.wy) || Math.sign(o.wy)), key); }
  /** 3 or 4 fingers (a Mac's trackpad through the Kinsman app, or a touch screen): {n, x, y}, x and y from 0 to 1, n 0 when they lift.
   *  Moving with as many fingers as Controls says moves the map; otherwise a short press is a tap, a quick move a swipe. */
  fingers(o, key = 'pointer') { const g = this.game, set = buttonSet(key), now = performance.now(); if (!g) { this.fg = null; return; }
    if (o.n >= 3) { const n = Math.min(4, o.n); let f = this.fg; if (!f || n > f.n) f = this.fg = { n, x0: o.x, y0: o.y, lx: o.x, ly: o.y, t0: f ? f.t0 : now, far: 0, pan: f?.pan };          // another finger: measure from here
      if (n !== f.n) return;          // one lifting first: its jump isn't a move
      const dx = o.x - f.lx, dy = o.y - f.ly; f.lx = o.x; f.ly = o.y; f.far = Math.max(f.far, Math.hypot(o.x - f.x0, o.y - f.y0));
      if (set.pan === (f.n === 3 ? 'three' : 'four')) { f.pan = true; this.pan(dx * 900, dy * 900, set); } return; }
    const f = this.fg; this.fg = null; if (!f || f.pan) return; const dur = now - f.t0, n = f.n;
    let b = ''; if (f.far < 0.05 && dur < 450) b = 't' + n; else if (f.far > 0.1 && dur < 800) { const ex = f.lx - f.x0, ey = f.ly - f.y0; b = 'g' + n + (Math.abs(ex) > Math.abs(ey) ? (ex < 0 ? 'l' : 'r') : (ey < 0 ? 'u' : 'd')); }
    if (!b) return; saw(key, 'f' + n); const a = action(set[b]);
    if (a.how === 'cmds') return this.cmOpen(key); if (a.how === 'none') return; act(set, b, true, g); setTimeout(() => { if (this.game === g) act(set, b, false, g); }, 90); }
  /** the map held with the middle button: dragged down, the view goes up (the map comes along with the mouse) */
  grabMove(dx, dy) { this.grab.far += Math.abs(dx) + Math.abs(dy); this.pan(-dx * 1.5, -dy * 1.5, {}); }
  /** the map follows two fingers: how far they moved sets how fast it goes, and it stops a moment after they stop */
  pan(dx, dy, set) { const f = (set.wdir === 'reverse' ? -1 : 1) / 18; this.axis('rx', Math.max(-1, Math.min(1, dx * f))); this.axis('ry', Math.max(-1, Math.min(1, dy * f)));
    clearTimeout(this.panT); this.panT = setTimeout(() => { if (this.game) { this.axis('rx', 0); this.axis('ry', 0); } }, 90); }
  /** sideways (two fingers swiped, a thumb wheel, a tilted wheel): one clear move left or right does what Controls says, then a pause */
  side(dx, dy, far, key) { const g = this.game; if (!g || !dx) return; const now = performance.now(); if (now < (this.sideRest ?? 0)) return; if (Math.abs(dy) > Math.abs(dx)) { this.sx = 0; return; }
    if (now - (this.sideAt ?? 0) > 300) this.sx = 0; this.sideAt = now; this.sx = (this.sx || 0) + dx; if (Math.abs(this.sx) < far) return;
    const b = this.sx < 0 ? 'sl' : 'sr', set = buttonSet(key); this.sx = 0; this.sideRest = now + 650; saw(key, 'h'); act(set, b, true, g); setTimeout(() => { if (this.game === g) act(set, b, false, g); }, 90); }
  use(game) { this.cmShut(); this.px = this.py = null; this.mb = 0; this.game = game; this.ax = {}; this.add = false; this.keys.hidden = !matchMedia('(pointer:coarse)').matches; for (const x of this.keys.children) x.classList.remove('on'); }
  // the platform's menu is open over the game: nothing stays held down in the game, and what closes the menu is not for the game either
  hold() { this.cmShut(); if (document.pointerLockElement === this.canvas) document.exitPointerLock?.(); this.mb = 0; clearTimeout(this.wt); this.wt = null; this.wq = 0; const g = this.game, set = buttonSet(this.padKey); if (!g) return; for (const a in this.ax) if (this.ax[a]) g.axis(a, 0); this.ax = {}; for (const n in this.was) if (n !== 'menu') act(set, n, false, g); for (const n of ['a', 'b']) g.button(n, false); for (const k of ['shift', 'ctrl']) g.key(k, false); this.was = {}; this.held = g; this.game = null; }
  go() { if (!this.held) return; this.game = this.held; this.held = null; this.skip = true; }
  spot(e) { const r = this.canvas.getBoundingClientRect(), g = this.game, k = Math.min(r.width / g.w, r.height / g.h), x = (e.clientX - r.left - (r.width - g.w * k) / 2) / k, y = (e.clientY - r.top - (r.height - g.h * k) / 2) / k; return [Math.max(0, Math.min(g.w - 1, x)), Math.max(0, Math.min(g.h - 1, y))]; }
  at(e) { const g = this.game;
    if (document.pointerLockElement === this.canvas) { const r = this.canvas.getBoundingClientRect(), k = Math.min(r.width / g.w, r.height / g.h) || 1; if (this.px == null) { this.px = g.w / 2; this.py = g.h / 2; }
      if (e.type === 'mousemove' && this.grab) { this.grabMove(e.movementX, e.movementY); return; }
      if (e.type === 'mousemove') { const f = SPEEDS[buttonSet('pointer').speed] ?? 1; this.px = Math.max(0, Math.min(g.w - 1, this.px + e.movementX * f / k)); this.py = Math.max(0, Math.min(g.h - 1, this.py + e.movementY * f / k)); } g.to(this.px, this.py); return; }
    if (this.grab) { if (e.type === 'mousemove') this.grabMove(e.movementX, e.movementY); return; }
    const [x, y] = this.spot(e); this.px = x; this.py = y; g.to(x, y); }
  click(x, y) { const g = this.game; g.to(x, y); setTimeout(() => g.button('a', true), 50); setTimeout(() => g.button('a', false), 130); setTimeout(() => this.rest(), 260); }
  // a finger that left does not leave the pointer at the edge, where the map would go on scrolling
  rest() { if (!this.touch.size && this.game) this.game.to(this.game.w / 2, this.game.h / 2); }
  // ---- one finger: tap = click there, drag = a box around units. Two: push the map; a short tap with two: cancel
  down(e) { this.touch.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), spot: this.spot(e) }); if (this.touch.size >= 3) { if (this.two) { this.axis('rx', 0); this.axis('ry', 0); this.two = null; } this.many = true; this.touchFingers(); return; } if (this.touch.size === 2) { if (this.box) { this.game.button('a', false); this.box = false; } this.two = { t: performance.now(), far: 0 }; } }
  touchFingers() { const a = [...this.touch.values()], r = this.canvas.getBoundingClientRect(); if (!a.length || !r.width) return; this.fingers({ n: a.length, x: a.reduce((s, p) => s + p.x, 0) / a.length / r.width, y: a.reduce((s, p) => s + p.y, 0) / a.length / r.width }); }
  move(e) { const f = this.touch.get(e.pointerId); if (!f) return; f.x = e.clientX; f.y = e.clientY; if (this.many) { if (this.touch.size >= 3) this.touchFingers(); return; }
    if (this.two) { const a = [...this.touch.values()], dx = a.reduce((s, p) => s + p.x - p.x0, 0) / a.length, dy = a.reduce((s, p) => s + p.y - p.y0, 0) / a.length; this.two.far = Math.max(this.two.far, Math.hypot(dx, dy)); if (this.two.far > 10) { this.axis('rx', Math.max(-1, Math.min(1, dx / 70))); this.axis('ry', Math.max(-1, Math.min(1, dy / 70))); } return; }
    if (!this.box && Math.hypot(f.x - f.x0, f.y - f.y0) > 12) { this.box = true; this.game.to(...f.spot); this.game.button('a', true); }
    if (this.box) this.at(e); }
  up(e) { const f = this.touch.get(e.pointerId); if (!f) return; this.touch.delete(e.pointerId); if (this.many) { if (this.touch.size < 3 && this.fg) this.fingers({ n: 0 }); if (!this.touch.size) this.many = false; return; }
    if (this.two) { if (!this.touch.size) { this.axis('rx', 0); this.axis('ry', 0); if (this.two.far <= 10 && performance.now() - this.two.t < 400) { this.game.button('b', true); setTimeout(() => this.game?.button('b', false), 80); } this.two = null; } return; }
    if (this.box) { this.at(e); this.box = false; const g = this.game; setTimeout(() => g.button('a', false), 30); setTimeout(() => this.rest(), 200); } else this.click(...f.spot); }
  axis(a, v) { if (Math.abs((this.ax[a] ?? 0) - v) > .01 || (v === 0 && this.ax[a])) { this.ax[a] = v; this.game.axis(a, v); } }
  // ---- controllers: everybody here shares the pointer
  pads() {
    const v = { lx: 0, ly: 0, rx: 0, ry: 0, rt: 0 }, now = {}, mine = this.mine(padsNow()); let any = false;
    // the buttons of this player's controller (its own, or everybody's)
    if (mine[0]) this.padKey = devKey('pad', mine[0].id); const set = buttonSet(this.padKey);
    for (const p of mine) { any = true; const h = i => p.buttons[i]?.pressed || p.buttons[i]?.value > .5;
      v.lx += curve(p.axes[0] ?? 0) + .7 * (h(15) - h(14) || 0); v.ly += curve(p.axes[1] ?? 0) + .7 * (h(13) - h(12) || 0); v.rx += curve(p.axes[2] ?? 0); v.ry += curve(p.axes[3] ?? 0); for (const [i, n] of [[0, 'a'], [1, 'b'], [2, 'x'], [3, 'y'], [4, 'lb'], [5, 'rb'], [6, 'lt'], [7, 'rt'], [9, 'menu'], [8, 'options'], [10, 'ls'], [11, 'rs']]) if (h(i)) now[n === 'b' && p.one ? 'menu' : n] = true; }       // (one: Steam's Desktop layout sends Esc for B and for the three lines alike. The way out matters more; a right click, L2, cancels too)
   
    if (!any && !this.had) return; this.had = any; if (this.skip) { if (Object.keys(now).length) return; this.skip = false; } if (Object.keys(now).length) wake();
    for (const n in now) if (n !== 'menu' && action(set[n]).how === 'fast') v.rt = 1;
    const f = SPEEDS[set.speed] ?? 1; v.lx *= f; v.ly *= f;          // this player's pointer speed
    if (!this.two) for (const a in v) this.axis(a, Math.max(-1, Math.min(1, v[a])));
    const g = this.game; for (const n of ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'ls', 'rs', 'options', 'menu']) { const a = !!now[n]; if (a === !!this.was[n]) continue; if (n === 'menu') { if (a) { this.was = now; this.onMenu?.(); return; } } else act(set, n, a, g); } this.was = now;
  }
}
