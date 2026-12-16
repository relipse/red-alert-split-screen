// The engine in a page: its picture on a canvas, its sound, the players' input in. Used by play.js.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import Engine from './vanillara.js'; import { text as mapText } from './maps.mjs';
// The map of a match, where the engine looks for maps; those of earlier matches go
const putMap = (dir, name, text) => new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob([`onmessage=async e=>{try{const [dir,name,text]=e.data,d=await(await navigator.storage.getDirectory()).getDirectoryHandle(dir,{create:true});for await(const n of d.keys())if(/^[FRU]\\w+\\.MPR$/.test(n)&&n!==name)await d.removeEntry(n);const f=await d.getFileHandle(name,{create:true}),h=await f.createSyncAccessHandle();h.truncate(0);h.write(new TextEncoder().encode(text));h.flush();h.close();postMessage('')}catch(x){postMessage(String(x))}}`], { type: 'text/javascript' }))); w.onmessage = e => { w.terminate(); e.data ? no(new Error('The map could not be kept here. ' + e.data)) : ok(); }; w.postMessage([dir, name, text]); });
export const AXIS = { lx: 0, ly: 1, rx: 2, ry: 3, lt: 4, rt: 5 }, BTN = { a: 0, b: 1 };       // SDL's numbers
export const KEY = { esc: 41, space: 44, enter: 40, h: 11, e: 8, g: 10, s: 22, t: 23, x: 27, n: 17, shift: 225, ctrl: 224, alt: 226, up: 82, down: 81, left: 80, right: 79 };
const CODE = { Escape: 41, Space: 44, Enter: 40, Tab: 43, Backspace: 42, Delete: 76, ShiftLeft: 225, ShiftRight: 229, ControlLeft: 224, ControlRight: 228, AltLeft: 226, AltRight: 230, ArrowUp: 82, ArrowDown: 81, ArrowLeft: 80, ArrowRight: 79, Minus: 45, Equal: 46, Comma: 54, Period: 55, Slash: 56 };
for (let i = 0; i < 26; i++) CODE['Key' + String.fromCharCode(65 + i)] = 4 + i; for (let i = 1; i <= 10; i++) CODE['Digit' + i % 10] = 29 + i; for (let i = 1; i <= 12; i++) CODE['F' + i] = 57 + i;
// Sound: the engine mixes it, this fetches it a little ahead and an AudioWorklet plays it. A browser lets it start with a touch or a key only.
const LET = `registerProcessor('kin', class extends AudioWorkletProcessor { constructor() { super(); this.q = []; this.at = 0; this.n = 0; this.port.onmessage = e => { this.q.push(e.data); this.n += e.data.length / 2; }; }
  process(_, [[l, r]]) { for (let i = 0; i < l.length; i++) { const b = this.q[0]; if (!b) break; const h = b.length / 2; l[i] = b[this.at]; if (r) r[i] = b[h + this.at]; this.n--; if (++this.at >= h) { this.q.shift(); this.at = 0; } } this.port.postMessage(this.n); return true; } })`;
// the engine, made ready once for all copies (each would keep every processor core busy with it)
let code = null; const codeOf = () => code ??= WebAssembly.compileStreaming(fetch(new URL('vanillara.wasm', import.meta.url))).catch(e => { code = null; throw e; });
let sound = null, ready = false, loud = 0;
export async function wake() {
  if (sound) { if (sound.state !== 'running') sound.resume().catch(() => {}); return; }
  try { sound = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); sound.resume().catch(() => {}); await sound.audioWorklet.addModule(URL.createObjectURL(new Blob([LET], { type: 'text/javascript' }))); ready = true; } catch (e) { console.warn('no sound: ' + e.message); }
}
export const hush = () => sound?.suspend().catch(() => {});
export const soundState = () => ({ state: sound?.state ?? 'none', loud });

export class Game {
  /** onEnd(code), onSay(line), onPacket(Uint8Array, seat): a packet for another player */
  constructor(canvas, o = {}) { this.canvas = canvas; this.g = canvas.getContext('2d', { alpha: false }); Object.assign(this, { seat: 1, env: {}, saves: 'saved', pan: 0, onEnd() {}, onSay() {}, onPacket() {}, onPicture() {} }, o); this.count = -1; this.pictures = 0; this.w = 640; this.h = 400; this.out = []; }
  async start() {
    const say = t => { this.out.push(t); if (this.out.length > 200) this.out.shift(); };
    const file = this.env.KINSMAN_NET?.split(',')[0], map = file && await mapText(file); if (map) await putMap(this.saves, file, map);
    const wasm = await codeOf(), m = this.m = await Engine({ instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasm, imports).then(i => ok(i, wasm), e => { say('abort ' + e); this.end(-1); }); return {}; }, canvas: this.canvas2 = document.createElement('canvas'), locateFile: f => new URL(f, import.meta.url).href, print: say, printErr: say,
      preRun: [x => Object.assign(x.ENV, { KINSMAN_PORT: '1', KINSMAN_DATA: '/avs/discs', KINSMAN_USER: '/avs/' + this.saves, KINSMAN_SEAT: String(this.seat), HOME: '/avs/' + this.saves, ...this.env })],
      kinSend: (p, n, seat) => this.over || this.onPacket(m0().HEAPU8.slice(p, p + n), seat), kinSay: l => this.onSay(l), onExit: c => this.end(c), onAbort: w => { say('abort ' + w); this.end(-1); } });
    const self = this; function m0() { return self.m ?? Module0; } let Module0 = m;
    this.line = t => { if (this.over) return; const p = m.stringToNewUTF8(t); m._kin_line(p); m._free(p); };
    this.ears = setInterval(() => this.listen(), 15); const draw = () => { if (this.hidden) return;  if (this.over) return; this.raf = requestAnimationFrame(draw); this.draw(); }; draw(); return this;
  }
  draw() { const m = this.m, n = m._kin_count(); if (n === this.count) return; this.count = n; this.pictures++; const s = m._kin_size(), w = s >> 16, h = s & 0xffff, p = m._kin_frame(); if (!w) return;
    if (!this.img || this.w !== w || this.h !== h) { this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; this.img = this.g.createImageData(w, h); }
    this.img.data.set(m.HEAPU8.subarray(p, p + w * h * 4)); this.g.putImageData(this.img, 0, 0); this.onPicture(); }
  /** Without sound (no touch yet, or the browser has none) the sound is still fetched, at its own pace: the game's films go by it. */
  listen() {
    if (this.over) return; const m = this.m, now = performance.now(), on = sound?.state === 'running' && ready, rate = on ? sound.sampleRate : 22050; this.buf ??= m._malloc(8192 * 8);
    if (on && !this.node) { const n = this.node = new AudioWorkletNode(sound, 'kin', { numberOfInputs: 0, outputChannelCount: [2] }); this.left = 0; n.port.onmessage = e => { this.left = e.data; }; if (this.pan && sound.createStereoPanner) { const p = sound.createStereoPanner(); p.pan.value = this.pan; n.connect(p).connect(sound.destination); } else n.connect(sound.destination); }
    let want = on ? Math.round(rate * 0.07) - this.left : Math.min(2, (now - (this.heard ?? now)) / 1000) * rate | 0; if (on || want >= 128 || this.heard == null) this.heard = now; if (want < 128) return;
    while (want > 0) { const n = Math.min(want, 8192); want -= n; m._kin_sound(this.buf, n, rate); if (!on) continue;
      const b = new Float32Array(m.HEAPU8.slice(this.buf, this.buf + n * 8).buffer); for (let i = 0; i < b.length; i += 16) loud = Math.max(loud * 0.999, Math.abs(b[i])); this.left += n; this.node.port.postMessage(b, [b.buffer]); }
  }
  end(c) { if (this.over) return; this.over = true; clearInterval(this.ears); this.node?.disconnect(); this.node = null; cancelAnimationFrame(this.raf); this.onEnd(c); }
  packet(b, from) { if (this.over || !this.m || b.length > 1024) return; const m = this.m, p = m._malloc(b.length + 1); m.HEAPU8[p] = from; m.HEAPU8.set(b, p + 1); m._kin_packet(p, b.length + 1); m._free(p); }
  to(x, y) { this.line(`m ${Math.round(x)} ${Math.round(y)}`); }
  button(b, on) { this.line(`b ${BTN[b]} ${on ? 1 : 0}`); }
  key(k, on) { const c = typeof k === 'number' ? k : KEY[k]; if (c) this.line(`k ${c} ${on ? 1 : 0}`); }
  code(c, on) { if (!CODE[c]) return false; this.key(CODE[c], on); return true; }
  axis(a, v) { this.line(`a ${AXIS[a]} ${Math.round(Math.max(-1, Math.min(1, v)) * 32767)}`); }
  tap(k) { this.key(k, true); setTimeout(() => this.key(k, false), 80); }
  pause(on) { this.line('p ' + (on ? 1 : 0)); }
  /** held still even in a game over the network: only when every copy is held at once (one split screen); its clocks stop meanwhile */
  /** one column of the sidebar a step: col 0 buildings, 1 units, -1 both; up: true */
  strip(col, up) { this.line(`w ${col} ${up ? -1 : 1}`); }
  /** TFN mode only: the computer plays this side for a while (true), or gives it back */
  autoplay(on) { this.line('A ' + (on ? 1 : 0)); }
  holdAll(on) { this.line('P ' + (on ? 1 : 0)); }
  quit() { if (this.m) this.line('q'); }
  /** gone quietly, to start again (the copies drifted apart): nothing more goes out or comes in, and the page isn't told it ended */
  stop() { this.onEnd = () => {}; this.quit(); this.end(0); }
}
