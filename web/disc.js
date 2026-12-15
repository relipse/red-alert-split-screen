// A worker: fetches the game's own files once, into the browser's private files (OPFS), checks them (SHA-256), and goes on after a break.
// They are not part of this program: Electronic Arts gave the two discs away as freeware in 2008; they come from the Internet Archive's copy.
// Both discs are the same but for the films, which are left out here: 110 MB with every mission of both sides (the game then shows the
// briefings as text). MAIN.MIX gets a new list of contents, without the films (tools/small-disc.py).
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { Sha256 } from './sha256.js';
const DISC = 'CD1_Allies.iso', HEAD = '0b0062b31405041136a20000000017382100282142aa5c11fc045d0f0400d82f8ebfb92000059eb804001e3cb2d3a2b4ec04ba5c0f00200c9ae375cc0901602dd303b8d5d9ea173821003fd40000b8d5e1f6560c220026200000d4e9e706d5f9dc04cdba0f00f7183912f405060181c603000907014257d904050bda0f000ee129727c2c220078d9e300';
// in the order of the disc; at: where on the disc, n: how many bytes, go one after the other into the file
export const FILES = [
  { to: 'REDALERT.MIX', head: '', parts: [{ at: 24561664, n: 25046328 }], size: 25046328, sha256: 'ad5ad68a08d1d6bb073324e91beb02543deeb9e1b8dca922f3cef768dda07b53' },
  { to: 'MAIN.MIX', head: HEAD, parts: [{ at: 90487020, n: 17419381 }, { at: 477268737, n: 67823341 }], size: 85242860, sha256: 'f43cca822832bbfa3c7a7a4b04816c9274483271c8c6b5f5a5975a8f6c017942' },
];
const ALL = FILES.reduce((a, f) => a + f.size, 0), tell = (st, o = {}) => postMessage({ st, all: ALL, ...o });
// every piece: [file, where in the file, where on the disc, how long]
const PIECES = FILES.flatMap(f => { let to = f.head.length / 2; return f.parts.map(p => { const x = { f, to, at: p.at, n: p.n }; to += p.n; return x; }); });
const dir = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('discs', { create: true });
const sizeOf = async n => { try { return (await (await (await dir()).getFileHandle(n)).getFile()).size; } catch { return 0; } };
const open = async n => (await (await dir()).getFileHandle(n, { create: true })).createSyncAccessHandle();
const good = async f => (await sizeOf(f.to)) === f.size && (await sizeOf(f.to + '.ok')) > 0, ready = async () => (await good(FILES[0])) && (await good(FILES[1]));
const bytes = h => Uint8Array.from(h.match(/../g) ?? [], x => parseInt(x, 16));

/** Reads the disc from `from` to `to` and gives each piece with its place. A server that only sends the whole disc: what comes before is skipped. -> false when it did that */
async function stream(url, from, to, piece, stall = 45000) {
  const stop = new AbortController(); let left; const alive = () => { clearTimeout(left); left = setTimeout(() => stop.abort(), stall); }; alive();
  try {
    const r = await fetch(url, { headers: { Range: `bytes=${from}-${to - 1}` }, signal: stop.signal });
    if (!r.ok) throw new Error('The download is not there right now (' + r.status + ').');
    const part = r.status === 206, rd = r.body.getReader(); let at = part ? from : 0, end = part ? to : PIECES.at(-1).at + PIECES.at(-1).n;
    while (at < end) { const { done, value } = await rd.read(); if (done) throw new Error('broke off'); alive(); piece(value, at); at += value.length; }
    stop.abort(); return part;
  } finally { clearTimeout(left); }
}
async function fetchAll(url, say) {
  const h = {}; try {
    for (const f of FILES) { const x = h[f.to] = await open(f.to); if (x.getSize() > f.size) x.truncate(0); if (f.head && x.getSize() < f.head.length / 2) { x.truncate(0); x.write(bytes(f.head), { at: 0 }); } }
    const left = p => Math.min(p.n, Math.max(0, p.to + p.n - h[p.f.to].getSize())), count = () => FILES.reduce((a, f) => a + h[f.to].getSize(), 0);
    // what of this belongs somewhere and isn't there yet (a file only grows at its end)
    const put = (b, at) => { for (const p of PIECES) { const n = left(p); if (!n) continue; const need = p.at + p.n - n; if (at + b.length <= need || at > need) continue; h[p.f.to].write(b.subarray(need - at, Math.min(b.length, need - at + n)), { at: p.to + p.n - n }); } say(count(), at + b.length); };
    for (const p of PIECES) { const n = left(p); if (n && !await stream(url, p.at + p.n - n, p.at + p.n, put)) break; }
  } finally { for (const x of Object.values(h)) { x.flush(); x.close(); } }
}
async function check(f) {
  const h = await open(f.to), b = new Uint8Array(1 << 20), s = new Sha256(); let at = 0, n;
  try { while ((n = h.read(b, { at })) > 0) { s.update(b.subarray(0, n)); at += n; } if (at === f.size && s.hex() === f.sha256) return true; h.truncate(0); return false; } finally { h.close(); }
}
let busy = false;
onmessage = async e => {
  if (e.data.cmd === 'look') { tell('look', { ready: await ready(), done: await sizeOf('REDALERT.MIX') + await sizeOf('MAIN.MIX') }); return; }
  if (e.data.cmd !== 'get' || busy) return; busy = true;
  try {
    let last = 0, tries = 0, best = 0;
    while (!await ready()) {
      let now = 0;
      try { await fetchAll(e.data.url + DISC, (done, at) => { now = done; const t = performance.now(); if (t - last > 250) { last = t; tell('get', { done, at }); } }); }
      catch (x) { if (x.name === 'QuotaExceededError') throw new Error('This browser has no room for the game: it needs 110 MB.'); tries = now > best ? 0 : tries + 1; best = Math.max(best, now); if (tries > 3) throw new Error('The internet connection broke off. What is here already is kept.'); tell('again'); await new Promise(o => setTimeout(o, 1500 * (tries + 1))); continue; }
      tell('check'); for (const f of FILES) { if (await good(f)) continue; if (!await check(f)) throw new Error('The download was damaged. Please try again.'); const k = await open(f.to + '.ok'); k.write(new Uint8Array([49]), { at: 0 }); k.flush(); k.close(); }
    }
    tell('got');
  } catch (x) { tell('fail', { why: x.message }); }
  busy = false;
};
