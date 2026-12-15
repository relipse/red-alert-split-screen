// The map editor: draw a battle map with a mouse, a finger, or a controller. What it makes is an ordinary map file (mapkit.mjs).
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { W, N, parse, picture, write, random, randomName, kinds, walks, SIZES } from './mapkit.mjs'; import { SHAPES } from './shapes.mjs'; import { padsNow } from './hands.js'; import { nameOf } from './share.mjs';
const el = (t, o = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(o)) if (k.startsWith('on')) e[k] = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); e.append(...kids.filter(x => x != null && x !== '')); return e; };
const TOOLS = [['land', 'Land'], ['water', 'Water'], ['trees', 'Trees'], ['ore', 'Ore'], ['gems', 'Gems'], ['piece', 'Pieces'], ['start', 'Start place'], ['erase', 'Clear away'], ['hand', 'Move']];
const HELP = { land: 'Plain ground. Takes away what was there.', water: 'Straight edges; for a shore, take a lake or coast from Pieces.', trees: 'Drag to plant a wood.', ore: 'Drag for an ore field. A mine in it lets the ore grow again.', gems: 'Worth twice as much as ore, and does not grow again as fast.', piece: 'Tap where the middle of the piece goes.', start: 'Tap: an army starts here (up to 8). Tap one again: away with it.', erase: 'Takes away trees, ore and start places, not the ground.', hand: 'Drag to move over the map.' };
const TREES = ['T01', 'T02', 'T03', 'T05', 'T06', 'T07', 'T08', 'T16', 'T17'], KIND = { coast: 'Lakes, coast', river: 'Rivers', road: 'Roads', cliff: 'Cliffs, rocks' }, pick = l => l[Math.random() * l.length | 0];
const empty = (w, h, theater) => ({ name: 'My map', theater, x: (W - w) >> 1, y: (W - h) >> 1, w, h, tile: new Uint16Array(N).fill(0xffff), icon: new Uint8Array(N), over: new Uint8Array(N).fill(255), starts: [], things: [] });
const cellsOf = sh => Array.from({ length: sh[2].length / 8 }, (_, i) => { const v = parseInt(sh[2].substr(i * 8, 4), 16), u = parseInt(sh[2].substr(i * 8 + 4, 4), 16); return [v & 127, v >> 7, u >> 6, u & 63]; });
/** The pieces for this kind of land, sorted: {coast: [[w, h, cells]], ...}, big ones first */
const sorted = {}; function pieces(theater) {
  if (sorted[theater]) return sorted[theater]; const r = { coast: [], river: [], road: [], cliff: [] }, m = empty(16, 16, theater), k = kinds(m);
  for (const sh of SHAPES[theater === 'SNOW' ? 'SNO' : 'TEM'] ?? []) { const c = cellsOf(sh), n = {}; for (const [, , a, b] of c) { m.tile[0] = a; m.icon[0] = b; const q = k(0); n[q] = (n[q] ?? 0) + 1; } r[n[2] ? 'coast' : n[8] ? 'river' : n[1] ? 'road' : 'cliff'].push([sh[0], sh[1], c]); }
  for (const q in r) r[q].sort((a, b) => b[2].length - a[2].length); return sorted[theater] = r;
}
/** What keeps a map from being good to play: [serious, text] */
export function problems(m) {
  const l = [], k = kinds(m), at = ([x, y]) => y * W + x; if (m.starts.length < 2) return [[true, 'It needs at least 2 start places: one for every army.']];
  for (const s of m.starts) { let free = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (walks(k(at(s) + b * W + a))) free++; if (!walks(k(at(s))) || free < 20) return [[true, 'A start place needs open ground around it (5 x 5).']]; }
  const seen = new Uint8Array(N), q = [at(m.starts[0])]; seen[q[0]] = 1; for (let i = 0; i < q.length; i++) for (const d of [1, -1, W, -W]) { const c = q[i] + d, x = c % W, y = c >> 7; if (!seen[c] && x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h && walks(k(c))) { seen[c] = 1; q.push(c); } }
  if (m.starts.some(s => !seen[at(s)])) l.push([false, 'Not every army can drive to the others. With ships and planes that can be fun; the computer plays badly there.']);
  let ore = 0; for (const o of m.over) if (o >= 5 && o <= 12) ore++; if (ore < m.starts.length * 15) l.push([false, 'There is little ore: the armies will soon have no money.']); return l;
}
/** hooks: {save(m) -> file, test(file), send(file), leave()}; from: {m} a map to change, {text} a draft */
export class Editor {
  constructor(box, hooks) {
    Object.assign(this, { box, hooks, open: false, tool: 'land', size: 3, group: 'coast', at: [0, 0], pads: {}, touch: new Map() });
    this.canvas = el('canvas', { 'aria-label': 'The map. Draw with the mouse, a finger or a controller.' }); this.bar = el('div', { class: 'ebar' }); this.say = el('div', { class: 'esay', role: 'status' }); this.side = el('div', { class: 'eside', hidden: true }); this.dot = el('div', { class: 'edot', hidden: true });
    box.replaceChildren(this.bar, this.canvas, this.side, this.say, this.dot); const c = this.canvas, on = (n, f) => c.addEventListener(n, f);
    on('pointerdown', e => { e.preventDefault(); c.setPointerCapture?.(e.pointerId); this.side.hidden = true; this.touch.set(e.pointerId, [e.offsetX, e.offsetY]); if (this.touch.size === 2) { this.undoStroke(); this.pinch = null; this.stroke = false; return; } if (this.touch.size > 2) return; this.pan = e.button === 1 || e.button === 2 || this.tool === 'hand'; this.aim(e.offsetX, e.offsetY); if (!this.pan) this.begin(); });
    on('pointermove', e => { const was = this.touch.get(e.pointerId); if (was) this.touch.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (this.touch.size >= 2) { const [a, b] = [...this.touch.values()], now = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; if (this.pinch) { this.zoom(now.d / Math.max(1, this.pinch.d), now.x, now.y); this.ox += now.x - this.pinch.x; this.oy += now.y - this.pinch.y; } this.pinch = now; this.show(); return; }
      if (was && this.pan) { this.ox += e.offsetX - was[0]; this.oy += e.offsetY - was[1]; this.show(); return; } this.aim(e.offsetX, e.offsetY); if (this.stroke) this.draw(); });
    const up = e => { this.touch.delete(e.pointerId); this.pan = false; this.pinch = null; if (this.stroke) this.end(); }; on('pointerup', up); on('pointercancel', up); on('contextmenu', e => e.preventDefault());
    on('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }); addEventListener('resize', () => { if (this.open) this.fit(); });
    addEventListener('keydown', e => { if (!this.open || e.target.closest?.('input')) return; const k = e.key.toLowerCase(); if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); } else if (/^[1-9]$/.test(k) && TOOLS[k - 1]) this.choose(TOOLS[k - 1][0]); else if (k === '+' || k === '=') this.zoom(1.25); else if (k === '-') this.zoom(.8); });
  }
  start(m) { this.m = m; this.past = []; this.later = []; this.dirty = false; this.open = true; this.box.hidden = false; this.piece = null; this.kind = kinds(m); this.side.hidden = true; this.tools(); this.fit(); this.tell(HELP[this.tool]); this.loop(); }
  stop() { this.open = false; this.box.hidden = true; this.dot.hidden = true; }
  tell(t, bad) { this.say.textContent = t; this.say.classList.toggle('bad', !!bad); }
  tools() {
    const b = (t, f, o = {}) => el('button', { onclick: f, tabindex: 0, ...o }, t);
    this.bar.replaceChildren(...TOOLS.map(([id, t]) => b(t, () => this.choose(id), { class: this.tool === id ? 'on' : '', 'aria-pressed': String(this.tool === id) })), b('Brush ' + this.size, () => { this.size = { 1: 3, 3: 5, 5: 9, 9: 1 }[this.size]; this.tools(); }, { 'aria-label': 'Brush: ' + this.size + ' wide. Change' }), b('Undo', () => this.undo(), { disabled: !this.past.length }), b('Redo', () => this.redo(), { disabled: !this.later.length }), b('Check', () => this.check()), b('Save, play, send', () => this.done(), { class: 'go' }), b('Leave', () => this.leave()));
  }
  choose(id) { this.tool = id; this.tools(); this.tell(HELP[id]); if (id === 'piece') this.palette(); else this.side.hidden = true; this.show(); }
  panel(...kids) { this.side.replaceChildren(...kids); this.side.hidden = false; this.side.scrollTop = 0; }
  palette() {
    const all = pieces(this.m.theater), l = all[this.group], mini = empty(16, 16, this.m.theater); if (!SHAPES[this.m.theater === 'SNOW' ? 'SNO' : 'TEM'] || this.m.theater === 'INTERIOR') { this.panel(el('p', {}, 'There are no pieces for maps inside buildings.')); return; }
    const look = sh => { for (const [x, y, a, b] of sh[2]) { const c = (y + 1) * W + x + 1; mini.tile[c] = a; mini.icon[c] = b; } Object.assign(mini, { x: 1, y: 1, w: sh[0], h: sh[1] }); const p = picture(mini, 3), c = el('canvas', { width: p.w, height: p.h, 'aria-hidden': 'true' }); c.getContext('2d').putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); for (const [x, y] of sh[2]) mini.tile[(y + 1) * W + x + 1] = 0xffff; return c; };
    const items = l.slice(0, 150).map(sh => el('button', { class: 'pc', 'aria-label': `${KIND[this.group]}, ${sh[0]} x ${sh[1]}`, onclick: () => { this.piece = sh; this.side.hidden = true; this.tell(HELP.piece); this.show(); } })), see = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { see.unobserve(e.target); e.target.append(look(l[items.indexOf(e.target)])); } }, { root: this.side, rootMargin: '200px' });
    this.panel(el('div', { class: 'row' }, ...Object.entries(KIND).filter(([k]) => all[k].length).map(([k, t]) => el('button', { class: k === this.group ? 'on' : '', onclick: () => { this.group = k; this.palette(); } }, t))), el('div', { class: 'pcs' }, ...items)); for (const i of items) see.observe(i);
  }
  // ---- changes, and back
  snap() { const m = this.m; return { tile: m.tile.slice(), icon: m.icon.slice(), over: m.over.slice(), starts: m.starts.map(s => [...s]), things: m.things.map(t => [...t]) }; }
  put(s) { Object.assign(this.m, s); this.dirty = true; this.old = true; this.tools(); this.show(); }
  undo() { if (!this.past.length) return; this.later.push(this.snap()); this.put(this.past.pop()); }
  redo() { if (!this.later.length) return; this.past.push(this.snap()); this.put(this.later.pop()); }
  undoStroke() { if (!this.stroke) return; this.stroke = false; this.put(this.before); }
  begin() { this.before = this.snap(); this.stroke = true; this.lastCell = null; this.changed = false; this.draw(); }
  end() { this.stroke = false; if (!this.changed) return; this.past.push(this.before); if (this.past.length > 60) this.past.shift(); this.later = []; this.dirty = true; this.tools(); this.hooks.draft?.(write(this.m)); }
  inside(x, y, e = 0) { const m = this.m; return x >= m.x + e && y >= m.y + e && x < m.x + m.w - e && y < m.y + m.h - e; }
  clear(x, y) { const m = this.m, c = y * W + x, n = m.things.length; m.over[c] = 255; m.things = m.things.filter(([t, q]) => q === 'MINE' ? t !== c : !(t === c || t + W === c || t + 1 === c || t + W + 1 === c)); return m.things.length !== n; }
  draw() {       // along the line from the last spot, so that a quick stroke has no holes
    const [x, y] = this.at; if (this.lastCell && this.lastCell[0] === x && this.lastCell[1] === y) return; const [px, py] = this.lastCell ?? [x, y], n = this.tool === 'piece' || this.tool === 'start' ? 1 : Math.max(1, Math.abs(x - px), Math.abs(y - py)), first = !this.lastCell; this.lastCell = [x, y];
    if ((this.tool === 'piece' || this.tool === 'start') && !first) return; for (let i = 1; i <= n; i++) this.dab(Math.round(px + (x - px) * i / n), Math.round(py + (y - py) * i / n)); this.old = true; this.show();
  }
  dab(x, y) {
    const m = this.m, t = this.tool;
    if (t === 'piece') { if (!this.piece) { this.palette(); return; } const [w, h, l] = this.piece, ox = x - (w >> 1), oy = y - (h >> 1), fit = l.filter(([a, b]) => this.inside(ox + a, oy + b)); if (!fit.length) return; for (const [a, b, q, i] of fit) { const c = (oy + b) * W + ox + a; m.tile[c] = q; m.icon[c] = i; this.clear(ox + a, oy + b); } this.changed = true; return; }
    if (t === 'start') { const i = m.starts.findIndex(s => Math.max(Math.abs(s[0] - x), Math.abs(s[1] - y)) < 3); if (i >= 0) m.starts.splice(i, 1); else if (!this.inside(x, y, 4)) { this.tell('Too close to the edge: an army needs room around it.', true); return; } else if (m.starts.length >= 8) { this.tell('There are 8 already, more cannot play.', true); return; } else m.starts.push([x, y]); this.changed = true; this.tell(m.starts.length + (m.starts.length === 1 ? ' start place.' : ' start places.') + ' As many armies can play here.'); return; }
    const r = this.size >> 1, round = (a, b) => a * a + b * b <= (r + .3) ** 2 || this.size === 1; let mine = false;
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const u = x + a, v = y + b, c = v * W + u; if (!round(a, b) || !this.inside(u, v)) continue;
      if (t === 'land' || t === 'water') { this.clear(u, v); m.tile[c] = t === 'land' ? 0xffff : 1; m.icon[c] = 0; this.changed = true; if (t === 'water') m.starts = m.starts.filter(s => Math.max(Math.abs(s[0] - u), Math.abs(s[1] - v)) > 1); }
      else if (t === 'erase') { this.clear(u, v); m.starts = m.starts.filter(s => s[0] !== u || s[1] !== v); this.changed = true; }
      else if (t === 'ore' || t === 'gems') { const k = this.kind(c); if (!walks(k) || k === 6 || !this.inside(u, v, 1)) continue; if (m.over[c] === 255 && Math.hypot(a, b) > r - .5 && this.size > 1 && Math.random() < .35) continue; if (m.things.some(([q]) => q === c || q + W === c || q + W + 1 === c)) continue; m.over[c] = t === 'ore' ? 5 + Math.random() * 4 | 0 : 9 + Math.random() * 4 | 0; this.changed = mine = true; }
      else if (t === 'trees') { if (Math.random() > (this.size === 1 ? 1 : .22) || !this.inside(u, v, 2)) continue; let ok = true; for (const d of [0, 1, W, W + 1]) if (!walks(this.kind(c + d)) || m.over[c + d] !== 255 || m.things.some(([q]) => Math.abs(q % W - (c + d) % W) < 2 && Math.abs((q >> 7) - (c + d >> 7)) < 2) || m.starts.some(s => Math.max(Math.abs(s[0] - u), Math.abs(s[1] - v)) < 4)) ok = false; if (ok) { m.things.push([c, pick(TREES)]); this.changed = true; } } }
    const c = y * W + x; if (mine && t === 'ore' && !m.things.some(([q, n]) => n === 'MINE' && Math.max(Math.abs(q % W - x), Math.abs((q >> 7) - y)) < 7) && m.over[c] !== 255) { m.over[c] = 255; m.things.push([c, 'MINE']); }
  }
  // ---- the picture
  fit() { const r = this.canvas.getBoundingClientRect(), k = devicePixelRatio || 1; this.vw = r.width; this.vh = r.height; this.canvas.width = r.width * k; this.canvas.height = r.height * k; this.s = Math.min(r.width / this.m.w, r.height / this.m.h) * .96; this.ox = (r.width - this.m.w * this.s) / 2; this.oy = (r.height - this.m.h * this.s) / 2; this.old = true; this.show(); }
  zoom(k, x = this.vw / 2, y = this.vh / 2) { const s = Math.max(3, Math.min(48, this.s * k)), f = s / this.s; this.ox = x - (x - this.ox) * f; this.oy = y - (y - this.oy) * f; this.s = s; this.show(); }
  aim(x, y) { this.at = [this.m.x + Math.floor((x - this.ox) / this.s), this.m.y + Math.floor((y - this.oy) / this.s)]; this.show(); }
  show() { if (this.asked || !this.open) return; this.asked = true; requestAnimationFrame(() => { this.asked = false; if (this.open) this.paint(); }); }
  paint() {
    const m = this.m, g = this.canvas.getContext('2d'), k = devicePixelRatio || 1, s = this.s; if (this.old || !this.base) { const p = picture({ ...m, starts: [] }, 3); this.base ??= document.createElement('canvas'); this.base.width = p.w; this.base.height = p.h; this.base.getContext('2d').putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); this.old = false; }
    const keep = m.w * s, high = m.h * s; this.ox = Math.max(60 - keep, Math.min(this.vw - 60, this.ox)); this.oy = Math.max(60 - high, Math.min(this.vh - 60, this.oy)); g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#05070c'; g.fillRect(0, 0, this.vw, this.vh); g.imageSmoothingEnabled = false; g.drawImage(this.base, this.ox, this.oy, keep, high);
    if (s >= 12) { g.strokeStyle = '#0003'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= m.w; x++) { g.moveTo(this.ox + x * s, this.oy); g.lineTo(this.ox + x * s, this.oy + high); } for (let y = 0; y <= m.h; y++) { g.moveTo(this.ox, this.oy + y * s); g.lineTo(this.ox + keep, this.oy + y * s); } g.stroke(); }
    const X = x => this.ox + (x - m.x) * s, Y = y => this.oy + (y - m.y) * s; g.font = `700 ${Math.max(12, s * 1.5)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; m.starts.forEach(([x, y], i) => { g.fillStyle = '#111'; g.beginPath(); g.arc(X(x + .5), Y(y + .5), Math.max(10, s * 1.4), 0, 7); g.fill(); g.fillStyle = '#ffd670'; g.fillText(i + 1, X(x + .5), Y(y + .5)); });
    const [x, y] = this.at; if (this.tool === 'hand') return; g.strokeStyle = '#fff'; g.lineWidth = 2; if (this.tool === 'piece' && this.piece) { const [w, h, l] = this.piece; g.fillStyle = '#ffffff55'; for (const [a, b] of l) g.fillRect(X(x - (w >> 1) + a), Y(y - (h >> 1) + b), s, s); g.strokeRect(X(x - (w >> 1)), Y(y - (h >> 1)), w * s, h * s); } else { const n = ['start', 'piece'].includes(this.tool) ? 5 : this.size, r = n >> 1; g.strokeRect(X(x - r), Y(y - r), n * s, n * s); }
  }
  // ---- done, leave
  check() { const l = problems(this.m); this.tell(l.length ? l.map(x => x[1]).join(' ') : 'Good to play, for up to ' + this.m.starts.length + ' armies.', l.some(x => x[0])); return l; }
  done() {
    const l = this.check(), bad = l.find(x => x[0]), name = el('input', { type: 'text', maxlength: 24, value: this.m.name, 'aria-label': 'Name of the map' }), say = el('p', { role: 'status' }, l.map(x => x[1]).join(' ')), keep = () => { this.m.name = nameOf(name.value); try { const f = this.hooks.save(this.m); this.dirty = false; return f; } catch (e) { say.textContent = e.message; return null; } };
    this.panel(el('label', {}, 'Name of the map', name), say, el('div', { class: 'col' }, el('button', { class: 'go', disabled: !!bad, onclick: () => { const f = keep(); if (f) { this.side.hidden = true; this.tell('Kept in "My maps".'); } } }, 'Save'), el('button', { disabled: !!bad, onclick: () => { const f = keep(); if (f) this.hooks.test(f); } }, 'Save and play'), el('button', { disabled: !!bad, onclick: () => { const f = keep(); if (f) this.hooks.send(f); } }, 'Save and send to a TV or another player'), el('button', { onclick: () => { this.side.hidden = true; } }, 'Go on drawing')));
  }
  leave() { if (!this.dirty) { this.hooks.leave(); return; } this.panel(el('p', {}, 'The last changes are not saved yet.'), el('div', { class: 'col' }, el('button', { class: 'go', onclick: () => this.done() }, 'Save first'), el('button', { onclick: () => this.hooks.leave(true) }, 'Leave without saving'), el('button', { onclick: () => { this.side.hidden = true; } }, 'Go on drawing'))); }
  // ---- a controller: its pointer goes over everything. A draws or presses, B closes or undoes, X / Y the next tool, triggers zoom
  loop() {
    if (!this.open) return; requestAnimationFrame(() => this.loop()); const p = padsNow()[0], now = performance.now(), dt = Math.min(50, now - (this.then ?? now)) / 1000; this.then = now; if (!p) { this.dot.hidden = true; return; }
    const h = i => !!(p.buttons[i]?.pressed || p.buttons[i]?.value > .5), v = a => { const q = p.axes[a] ?? 0; return Math.abs(q) < .15 ? 0 : Math.sign(q) * q * q; }, hit = i => { const a = h(i), b = a && !this.pads[i]; this.pads[i] = a; return b; }, off = i => !h(i) && this.pads[i]; if (this.fresh) { if (p.buttons.some(b => b.pressed)) return; this.fresh = false; }
    const r = this.box.getBoundingClientRect(), cr = this.canvas.getBoundingClientRect(), dx = v(0) + (h(15) - h(14)) * .25, dy = v(1) + (h(13) - h(12)) * .25; this.cx ??= r.width / 2; this.cy ??= r.height / 2; if (dx || dy) { this.dot.hidden = false; this.cx = Math.max(2, Math.min(r.width - 2, this.cx + dx * dt * 900)); this.cy = Math.max(2, Math.min(r.height - 2, this.cy + dy * dt * 900)); this.dot.style.transform = `translate(${this.cx}px,${this.cy}px)`; }
    const under = document.elementFromPoint(this.cx + r.left, this.cy + r.top), over = under === this.canvas; if ((dx || dy) && over) { this.aim(this.cx + r.left - cr.left, this.cy + r.top - cr.top); if (this.stroke) this.draw(); } const sx = v(2), sy = v(3); if (sx || sy) { if (!this.side.hidden) this.side.scrollTop += sy * dt * 1400; else { this.ox -= sx * dt * 900; this.oy -= sy * dt * 900; this.show(); } }
    if (h(6)) this.zoom(1 - dt); if (h(7)) this.zoom(1 + dt); const let0 = off(0); if (hit(0)) { this.dot.hidden = false; if (over) { this.side.hidden = true; this.aim(this.cx + r.left - cr.left, this.cy + r.top - cr.top); if (this.tool !== 'hand') this.begin(); } else under?.closest?.('button:not(:disabled),input')?.[under.closest('button') ? 'click' : 'focus'](); } else if (let0 && this.stroke) this.end();
    if (hit(1)) { if (!this.side.hidden) this.side.hidden = true; else this.undo(); } const step = (hit(3) || hit(5) ? 1 : 0) - (hit(2) || hit(4) ? 1 : 0); if (step) this.choose(TOOLS[(TOOLS.findIndex(t => t[0] === this.tool) + step + TOOLS.length) % TOOLS.length][0]); if (hit(9)) this.done(); if (hit(8)) this.leave();
  }
}
export const fresh = (size, theater) => { const n = SIZES[size][1]; return empty(n, n, theater); };
export const chance = size => { const m = random(randomName(size)); m.name = 'My map'; return m; };
export { parse };
