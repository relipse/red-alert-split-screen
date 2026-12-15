// Battle maps: reads the original's map files (.MPR), draws a small picture of one, and makes new ones by chance. The same in the page and in
// the launcher (Node). A random map comes from its name alone, with whole numbers only, so every player's computer makes exactly the same one.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { TILES } from './tiles.mjs'; import { SHAPES } from './shapes.mjs';
export const W = 128, N = W * W; const THEATER = { TEMPERATE: 'TEM', SNOW: 'SNO', INTERIOR: 'INT' }, WALK = new Set([0, 1, 6, 7]); export const walks = k => WALK.has(k);        // ground one can drive on
// ---- the files
function lcw(s, size) {       // Westwood's "format 80"
  const d = new Uint8Array(size); let i = 0, o = 0; const bad = () => { throw new Error('not a map'); }, copy = (from, n) => { if (from < 0 || from >= o || o + n > size) bad(); while (n--) d[o++] = d[from++]; };
  while (i < s.length) { const c = s[i++];
    if (!(c & 128)) { copy(o - ((c & 15) << 8 | s[i++]), (c >> 4) + 3); } else if (!(c & 64)) { const n = c & 63; if (!n) return d; if (o + n > size || i + n > s.length) bad(); d.set(s.subarray(i, i + n), o); o += n; i += n; }
    else if (c === 254) { const n = s[i] | s[i + 1] << 8, v = s[i + 2]; i += 3; if (o + n > size) bad(); d.fill(v, o, o + n); o += n; } else { let n = (c & 63) + 3; if (c === 255) { n = s[i] | s[i + 1] << 8; i += 2; } const a = s[i] | s[i + 1] << 8; i += 2; copy(a, n); } }
  return d;
}
function unpack(b64, size) {
  const t = atob(b64), s = Uint8Array.from(t, c => c.charCodeAt(0)), d = new Uint8Array(size); let i = 0, o = 0;
  while (i + 4 <= s.length && o < size) { const n = s[i] | s[i + 1] << 8, m = s[i + 2] | s[i + 3] << 8; i += 4; if (!m || i + n > s.length || o + m > size) throw new Error('not a map'); d.set(lcw(s.subarray(i, i + n), m), o); i += n; o += m; }
  if (o < size) throw new Error('not a map'); return d;
}
function pack(d) {            // (only runs and plain bytes: short enough, and simple)
  const out = []; for (let at = 0; at < d.length; at += 8192) { const c = d.subarray(at, at + 8192), l = []; let i = 0, plain = 0;
    const flush = to => { while (plain < to) { const n = Math.min(63, to - plain); l.push(128 | n, ...c.subarray(plain, plain + n)); plain += n; } };
    while (i < c.length) { let n = 1; while (i + n < c.length && c[i + n] === c[i]) n++; if (n > 4) { flush(i); l.push(254, n & 255, n >> 8, c[i]); plain = i + n; } i += n; } flush(c.length); l.push(128); out.push(l.length & 255, l.length >> 8, c.length & 255, c.length >> 8, ...l); }
  let t = ''; for (const b of out) t += String.fromCharCode(b); return btoa(t).match(/.{1,70}/g).map((x, i) => `${i + 1}=${x}`).join('\r\n');
}
export function sections(text) { const r = {}; let now = null; for (const l of text.split(/\r?\n/)) { const m = /^\s*\[([^\]]+)\]/.exec(l); if (m) { now = r[m[1].toUpperCase()] ??= []; continue; } const k = /^\s*([^=;\s][^=;]*)=([^;]*)/.exec(l); if (k && now) now.push([k[1].trim(), k[2].trim()]); } return r; }
/** -> {name, theater, x, y, w, h, tile, icon, over, starts: [[x, y]], things: [[cell, name]]} */
export function parse(text) {
  const s = sections(text), one = (a, k) => s[a]?.find(x => x[0].toUpperCase() === k)?.[1], n = k => Number(one('MAP', k)), join = a => (s[a] ?? []).map(x => x[1]).join(''), th = (one('MAP', 'THEATER') ?? '').toUpperCase(), m = { name: one('BASIC', 'NAME') ?? '', theater: th, x: n('X'), y: n('Y'), w: n('WIDTH'), h: n('HEIGHT') };
  if (!THEATER[th] || ![m.x, m.y, m.w, m.h].every(Number.isInteger) || m.x < 1 || m.y < 1 || m.w < 16 || m.h < 16 || m.x + m.w > 127 || m.y + m.h > 127) throw new Error('not a map');
  const p = unpack(join('MAPPACK') , N * 3); m.tile = new Uint16Array(N); m.icon = p.slice(N * 2); for (let i = 0; i < N; i++) m.tile[i] = p[i * 2] | p[i * 2 + 1] << 8; m.over = join('OVERLAYPACK') ? unpack(join('OVERLAYPACK'), N) : new Uint8Array(N).fill(255);
  m.starts = []; for (const [k, v] of s.WAYPOINTS ?? []) if (/^[0-7]$/.test(k) && +v > 0 && +v < N) m.starts[+k] = [v % W, v >> 7]; m.starts = m.starts.filter(Boolean); m.things = (s.TERRAIN ?? []).filter(x => +x[0] >= 0 && +x[0] < N).map(x => [+x[0], x[1].split(',')[0].toUpperCase()]); return m;
}
const ground = m => { const snow = m.theater === 'SNOW', shade = snow ? [3.75, 3.75, 3.8] : [6.4, 6.8, 6]; const t = TILES[THEATER[m.theater]], memo = new Map(); return c => { const a = m.tile[c], i = m.icon[c], k = a << 8 | i; let g = memo.get(k); if (!g) { const e = a === 0xffff ? null : t[a], q = e && a ? e[1].substr(i * 7, 7) : ''; const z = q && q[0] !== '-' ? q : t[0][1]; g = [0, 2, 4].map(j => Math.min(255, parseInt(z.substr(j, 2), 16) * shade[j >> 1] | 0)); g.kind = +z[6]; memo.set(k, g); } return g; }; };
export const kinds = m => { const g = ground(m); return c => g(c).kind; };
/** The map from above: {w, h, rgba}, every cell `z` dots wide. The starting places are white squares. */
export function picture(m, z = 2) {
  const g = ground(m), w = m.w * z, h = m.h * z, d = new Uint8ClampedArray(w * h * 4), put = (x, y, c, n = 1) => { for (let j = 0; j < n * z; j++) for (let i = 0; i < n * z; i++) { const a = (x - m.x) * z + i, b = (y - m.y) * z + j; if (a >= 0 && b >= 0 && a < w && b < h) { const o = (b * w + a) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; } } };
  for (let y = m.y; y < m.y + m.h; y++) for (let x = m.x; x < m.x + m.w; x++) { const c = y * W + x, o = m.over[c]; put(x, y, o === 255 ? g(c) : o >= 5 && o <= 8 ? [232, 182, 52] : o >= 9 && o <= 12 ? [214, 92, 210] : o < 5 || o === 23 ? [150, 150, 150] : g(c)); }
  const snow = m.theater === 'SNOW'; for (const [c, n] of m.things) { const x = c % W, y = c >> 7; if (n === 'MINE') put(x, y, [255, 224, 120]); else if (n[0] === 'T') { put(x, y + (n[1] === 'C' ? 0 : 1), snow ? [60, 84, 66] : [24, 58, 22]); if (n[1] === 'C') put(x + 1, y + 1, snow ? [60, 84, 66] : [24, 58, 22]); } }
  for (const [x, y] of m.starts) { put(x - 1, y - 1, [0, 0, 0], 4); put(x, y, [255, 255, 255], 2); } return { w, h, rgba: d };
}
// ---- maps made by chance
export const SIZES = { S: ['small', 52, 4], M: ['medium', 78, 8], L: ['large', 112, 8] }, isRandom = f => /^R[SML][0-9A-Z]{6}\.MPR$/.test(f);
export const randomName = size => 'R' + size + Array.from(globalThis.crypto.getRandomValues(new Uint8Array(6)), v => '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'[v % 34]).join('') + '.MPR';
const PLACES = [[0, 0], [2, 2], [2, 0], [0, 2], [1, 0], [1, 2], [0, 1], [2, 1]];
export function random(file) {
  if (!isRandom(file)) throw new Error('not a random map'); let h = 2166136261; for (const c of file) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let s = h >>> 0;
  const rnd = n => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % n; }, pick = l => l[rnd(l.length)];
  const [, side, people] = SIZES[file[1]], w = side + rnd(5), hh = side - rnd(5), x0 = (W - w) >> 1, y0 = (W - hh) >> 1, snow = rnd(3) === 0, m = { name: 'Random ' + file.slice(2, 8), theater: snow ? 'SNOW' : 'TEMPERATE', x: x0, y: y0, w, h: hh, tile: new Uint16Array(N).fill(0xffff), icon: new Uint8Array(N), over: new Uint8Array(N).fill(255), starts: [], things: [] };
  const used = new Uint8Array(N), kind = kinds(m), edge = 7, inside = (x, y, e = 1) => x >= x0 + e && y >= y0 + e && x < x0 + w - e && y < y0 + hh - e, far = (x, y, r) => m.starts.every(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) >= r);
  for (const [a, b] of PLACES.slice(0, people)) { const at = (p, from, n) => from + (p === 0 ? edge + rnd(4) : p === 2 ? n - edge - 2 - rnd(4) : (n >> 1) - 4 + rnd(8)); m.starts.push([at(a, x0, w), at(b, y0, hh)]); }
  // every army can drive to every other, and to most of the map
  const joined = () => { const seen = new Uint8Array(N), q = [m.starts[0][1] * W + m.starts[0][0]]; seen[q[0]] = 1; for (let i = 0; i < q.length; i++) for (const d of [1, -1, W, -W]) { const c = q[i] + d; if (!seen[c] && inside(c % W, c >> 7, 0) && WALK.has(kind(c))) { seen[c] = 1; q.push(c); } } return m.starts.every(([x, y]) => seen[y * W + x]) ? q.length : 0; };
  // lakes, rivers, cliffs and rocks: whole ones, as they are on maps made by people
  const list = SHAPES[snow ? 'SNO' : 'TEM'], lakes = list.filter(s => s[2].length > 480 && /^(.{8})*?.{4}00[48]/.test(s[2])), wet = rnd(3), area = w * hh, budget = area * (16 + rnd(16)) / 100 | 0; let filled = 0, blocked = 0;
  for (let t = 0; t < 400 && filled < budget; t++) {
    const big = t < 120, sh = pick(big && lakes.length && t % 3 < wet ? lakes : list), n = sh[2].length / 8; if (big ? n < 60 : n > 90) continue; if (sh[0] > w * .62 || sh[1] > hh * .62) continue;
    const ox = x0 + 2 + rnd(Math.max(1, w - sh[0] - 3)), oy = y0 + 2 + rnd(Math.max(1, hh - sh[1] - 3)), cells = []; let ok = true;
    for (let i = 0; i < n && ok; i++) { const v = parseInt(sh[2].substr(i * 8, 4), 16), x = ox + (v & 127), y = oy + (v >> 7), c = y * W + x; if (!inside(x, y, 2) || !far(x, y, 8)) { ok = false; break; } for (let b = -2; b <= 2 && ok; b++) for (let a = -2; a <= 2; a++) if (used[c + b * W + a]) { ok = false; break; } const u = parseInt(sh[2].substr(i * 8 + 4, 4), 16); cells.push([c, u >> 6, u & 63]); }
    if (!ok) continue; for (const [c, a, b] of cells) { m.tile[c] = a; m.icon[c] = b; } const shut = cells.filter(([c]) => !WALK.has(kind(c))).length, open = joined();
    if (open < (area - blocked - shut) * .93) { for (const [c] of cells) { m.tile[c] = 0xffff; m.icon[c] = 0; } continue; } blocked += shut; for (const [c] of cells) used[c] = 1; filled += n;
  }
  // ore near every army, and more (some with gems) to fight for
  const free = c => !used[c] && m.over[c] === 255 && inside(c % W, c >> 7, 1), field = (x, y, n, gems) => { const q = [y * W + x], seen = new Set(q); if (!free(q[0])) return false; let left = n; for (let i = 0; i < q.length && left > 0; i++) { const j = i + rnd(Math.min(6, q.length - i)), c = q[j]; q[j] = q[i]; q[i] = c; if (c !== y * W + x) m.over[c] = gems && rnd(2) ? 9 + rnd(4) : 5 + rnd(4); left--; for (const d of [1, -1, W, -W]) if (!seen.has(c + d) && free(c + d) && far((c + d) % W, (c + d) >> 7, 5)) { seen.add(c + d); q.push(c + d); } } m.things.push([y * W + x, 'MINE']); used[y * W + x] = 1; return true; };
  const size = 34 + rnd(16); for (const [x, y] of [...m.starts]) for (let t = 0, got = 0; t < 300 && !got; t++) { const r = 7 + (t >> 5), a = x + rnd(2 * r + 1) - r, b = y + rnd(2 * r + 1) - r; if (inside(a, b, 3) && far(a, b, 7)) got = field(a, b, size, false); }
  for (let t = 0, more = 2 + (area / 1500 | 0); t < 200 && more > 0; t++) { const a = x0 + 4 + rnd(w - 8), b = y0 + 4 + rnd(hh - 8); if (far(a, b, 13) && m.things.every(([c]) => Math.max(Math.abs(c % W - a), Math.abs((c >> 7) - b)) > 10) && field(a, b, 24 + rnd(30), rnd(3) === 0)) more--; }
  // woods
  for (let t = 0, woods = area / 260 | 0; t < woods; t++) { let x = x0 + 3 + rnd(w - 6), y = y0 + 3 + rnd(hh - 6); for (let k = 3 + rnd(9); k > 0; k--) { const n = rnd(3) ? pick(['T01', 'T02', 'T03', 'T05', 'T06', 'T07', 'T08', 'T16', 'T17']) : pick(['TC01', 'TC02', 'TC04']), c = y * W + x; let ok = inside(x, y, 3) && inside(x + 3, y + 3, 3) && far(x, y, 7); for (let b = 0; b < 3 && ok; b++) for (let a = 0; a < 4; a++) if (!free(c + b * W + a)) ok = false; if (ok) { m.things.push([c, n]); for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) used[c + b * W + a] = 1; } x += rnd(7) - 3; y += rnd(7) - 3; } }
  return m;
}
export function write(m) {
  const p = new Uint8Array(N * 3); for (let i = 0; i < N; i++) { p[i * 2] = m.tile[i] & 255; p[i * 2 + 1] = m.tile[i] >> 8; } p.set(m.icon, N * 2); const ways = m.starts.map(([x, y], i) => `${i}=${y * W + x}`); ways.push('98=' + ((m.y + (m.h >> 1)) * W + m.x + (m.w >> 1)));
  return ['[Basic]', 'NewINIFormat=3', 'Name=' + m.name, '', '[Map]', 'Theater=' + m.theater, 'X=' + m.x, 'Y=' + m.y, 'Width=' + m.w, 'Height=' + m.h, '', '[Waypoints]', ...ways, '', '[TERRAIN]', ...m.things.map(([c, n]) => `${c}=${n}`), '', '[MapPack]', pack(p), '', '[OverlayPack]', pack(m.over), ''].join('\r\n');
}
