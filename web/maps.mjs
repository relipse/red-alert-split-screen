// Which battle maps there are: those of the map packs players made in the 1990s (fanmaps.dat, tools/make-maps.mjs), the original ones, and new
// ones by chance (mapkit.mjs). For the page and for the launcher (Node). Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { parse, picture, random, randomName, isRandom, write, SIZES, kinds } from './mapkit.mjs';
// The original battle maps (the disc's MISSIONS.PKT), small ones first. The number: how many armies it has starting places for; one more would start on top of another.
const ORIGINAL = [['SCM03EA.INI', 'Equal Opportunity', 'small', 4], ['SCM10EA.INI', 'First Come, First Serve', 'small', 4], ['SCM11EA.INI', 'Island Hoppers', 'small, ships', 4], ['SCM07EA.INI', 'Ivory Wastelands', 'small', 4], ['SCM05EA.INI', 'Keep off the Grass', 'small', 2], ['SCM02EA.INI', 'Middle Mayhem', 'small', 2],
  ['SCM01EA.INI', 'Coastal Influence', 'medium', 8], ['SCM14EA.INI', 'Combat Alley', 'medium', 8], ['SCM23EA.INI', 'Dugout Isle', 'medium', 8], ['SCM04EA.INI', 'Marooned II', 'medium', 6], ['SCM17EA.INI', 'No Escape', 'medium', 8], ['SCM18EA.INI', 'No Man’s Land', 'medium', 8], ['SCM19EA.INI', 'Normandy', 'medium', 8], ['SCM20EA.INI', 'Pond Skirmish', 'medium', 8], ['SCM21EA.INI', 'Ridge War', 'medium', 8], ['SCM08EA.INI', 'Shallow Grave', 'medium', 4], ['SCM24EA.INI', 'Treasure Isle', 'medium', 8],
  ['SCM22EA.INI', 'A Path Beyond', 'large', 8], ['SCM13EA.INI', 'Central Conflict', 'large', 8], ['SCM16EA.INI', 'Desolation', 'large', 8], ['SCM15EA.INI', 'Island Wars', 'large', 8], ['SCM06EA.INI', 'Isle of Fury', 'large', 8], ['SCM09EA.INI', 'North By Northwest', 'large', 8], ['SCM12EA.INI', 'Raraku', 'large', 8]];
let fan = [], thumbs = {}, byFile = new Map(), loading = null;
async function bytes() { const at = new URL('./fanmaps.dat', import.meta.url); if (at.protocol === 'file:') { const [fs, z] = await Promise.all([import('node:fs'), import('node:zlib')]); return z.gunzipSync(fs.readFileSync(at)).toString(); } const r = await fetch(at); if (!r.ok) throw new Error('The maps are not there right now.'); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text(); }
/** The maps of the packs are there after this; without them (no connection) the others still are. */
export const load = () => loading ??= bytes().then(t => { const d = JSON.parse(t); fan = d.maps; thumbs = d.thumbs; byFile = new Map(fan.map(m => [m.file, m])); return true; }, e => { loading = null; console.warn(String(e)); return false; });
const MINE = 'My maps', RANDOM = 'New map by chance', OLD = 'The original maps', SHORT = /^ReLipse/, size = m => (m.w * m.h < 5200 ? 'small' : m.w * m.h < 10500 ? 'medium' : 'large'), fits = (m, n) => (m.starts || 4) >= n;       // (no marked places: the engine picks some)
const one = m => ({ file: m.file, name: m.name, size: size(m) + (m.sea > 12 ? ', ships' : ''), by: m.by, pack: m.pack, starts: m.starts || 0 }), old = m => ({ file: m[0], name: m[1], size: m[2], by: '', pack: OLD }), chance = f => ({ file: f, name: 'Map ' + f.slice(2, 8), size: SIZES[f[1]][0], by: '', pack: RANDOM });
const drawn = {}; export const another = s => drawn[s] = randomName(s);
// ---- maps drawn in the editor (editor.js), here or by somebody else. Their names come from what is in them, so every player's computer knows
// the same map by the same name: U + 6 characters
const own = new Map(); export const isOwn = f => /^U[0-9A-Z]{6}\.MPR$/.test(f);
export function ownName(text) { let a = 2166136261, b = 5381; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) + c | 0; } let n = (a >>> 0) * 1048576 + (b >>> 0) % 1048576, s = ''; for (let i = 0; i < 6; i++) { s += '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'[n % 34]; n = Math.floor(n / 34); } return 'U' + s + '.MPR'; }
/** A map's text -> its file name here. mine: it is in the list "My maps"; else only known (the other player's, for this match) */
export function put(text, mine = true) { const m = parse(text), file = ownName(text), k = kinds(m); let sea = 0; for (let y = m.y; y < m.y + m.h; y++) for (let x = m.x; x < m.x + m.w; x++) if (k(y * 128 + x) === 2) sea++; own.set(file, { file, name: m.name, w: m.w, h: m.h, starts: m.starts.length, sea: sea / m.w / m.h * 100, by: '', pack: MINE, text, mine: mine || !!own.get(file)?.mine }); return file; }
export const drop = file => own.delete(file);
export const mine = () => [...own.values()].filter(m => m.mine);
/** The packs with maps for n armies: ReLipse's first, then new ones and the original ones */
export function packs(n) { const l = new Map(); for (const m of fan) if (fits(m, n)) l.set(m.pack, (l.get(m.pack) ?? 0) + 1); const a = [...l].filter(x => SHORT.test(x[0])), b = [...l].filter(x => !SHORT.test(x[0])); return [[MINE, mine().filter(m => fits(m, n)).length], ...a, [RANDOM, 0], [OLD, ORIGINAL.filter(m => m[3] >= n).length], ...b].filter(x => x[1] || x[0] === RANDOM); }
export function maps(pack, n) { return pack === MINE ? mine().filter(m => fits(m, n)).map(one) : pack === RANDOM ? Object.keys(SIZES).filter(s => SIZES[s][2] >= n).map(s => chance(drawn[s] ?? another(s))) : pack === OLD ? ORIGINAL.filter(m => m[3] >= n).map(old) : fan.filter(m => m.pack === pack && fits(m, n)).map(one); }
/** The map of that name if n armies have room there, else null */
export function find(file, n = 2) { file = String(file); if (isRandom(file)) { if (SIZES[file[1]][2] < n) return null; drawn[file[1]] = file; return chance(file); } const m = own.get(file) ?? byFile.get(file); if (m) return fits(m, n) ? one(m) : null; const o = ORIGINAL.find(x => x[0] === file); return o && o[3] >= n ? old(o) : null; }
/** Every map for n armies, of every pack (not those by chance): for the map chooser */
export const all = n => packs(n).filter(p => p[0] !== RANDOM).flatMap(([p]) => maps(p, n));
export const CHANCE = RANDOM;
export const first = n => { const p = packs(n).find(x => x[0] !== MINE); return maps(p[0], n)[0]; };
export const isChance = file => isRandom(file);
/** The map file for the engine, or null: the original ones are on the disc */
export async function text(file) { if (isRandom(file)) return write(random(file)); if (isOwn(file)) { const m = own.get(file); if (!m) throw new Error('This map is not here.'); return m.text; } if (!/^F\d{3}\.MPR$/.test(file)) return null; await load(); const m = byFile.get(file); if (!m) throw new Error('This map is not here. Is the game up to date on every screen?'); return m.text; }
const seen = new Map();
/** The map from above: {w, h, rgba}, or null */
export function image(file, z = 2) {
  const k = file + z; if (seen.has(k)) return seen.get(k); let p = null; try { const t = thumbs[file], m = own.get(file) ?? byFile.get(file); if (isRandom(file)) p = picture(random(file), z); else if (m) p = picture(parse(m.text), z); else if (t) { const a = atob(t.px); p = { w: t.w * z, h: t.h * z, rgba: new Uint8ClampedArray(t.w * t.h * z * z * 4) };
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const i = ((y / z | 0) * t.w + (x / z | 0)) * 2, v = a.charCodeAt(i) | a.charCodeAt(i + 1) << 8, o = (y * p.w + x) * 4; p.rgba[o] = (v >> 11) * 8.2; p.rgba[o + 1] = (v >> 5 & 63) * 4; p.rgba[o + 2] = (v & 31) * 8.2; p.rgba[o + 3] = 255; } } } catch (e) { console.warn(file, String(e)); }
  if (seen.size > 60) seen.delete(seen.keys().next().value); seen.set(k, p); return p;
}
export const ORIGINALS = ORIGINAL;
