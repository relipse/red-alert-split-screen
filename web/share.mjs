// A map goes from one device to another: the one that gets it shows a code of 5 letters, the other one types it in (through the relay of relay.js,
// as in link.js). For the page and for the launcher (the TV). Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { parse, write } from './mapkit.mjs';
import { RELAY, NO_RELAY } from './relay.js';
const LETTERS = 'abcdefghjkmnpqrstuvwxyz', sleep = t => new Promise(o => setTimeout(o, t)), PART = 20000, MOST = 400000;
const rnd = n => Array.from(globalThis.crypto.getRandomValues(new Uint32Array(n)), x => LETTERS[x % LETTERS.length]).join('');
const ask = async (relay, q, body) => { const r = await fetch(relay + '?' + new URLSearchParams(q), { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(9000) }); return { ok: r.ok, code: r.status, ...(await r.json().catch(() => ({}))) }; };
const through = (bytes, s) => new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer().then(b => new Uint8Array(b));
const zip = async t => { const b = await through(new TextEncoder().encode(t), new CompressionStream('gzip')); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
async function unzip(t) { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)), r = new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(), d = new TextDecoder(); let s = ''; for (;;) { const { done, value } = await r.read(); if (done) return s + d.decode(); s += d.decode(value, { stream: true }); if (s.length > MOST) { r.cancel(); throw new Error('too big'); } } }
/** What came from elsewhere or was drawn here, as a plain map file: only the ground and what stands on it, no rules of its own. Throws if it isn't a map. */
export const plainMap = text => { const m = parse(text); m.name = nameOf(m.name); return write(m); };
export const nameOf = n => String(n ?? '').normalize('NFKD').replace(/[^\w '.!()-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'My map';
/** Waits for maps: -> {code, close()}; onMap(text, name) for every one that comes */
export async function receive(onMap, relay = RELAY) {
  if (!relay) throw new Error(NO_RELAY);
  const sec = rnd(32); let code, open = true; for (let i = 0; ; i++) { code = rnd(5); const r = await ask(relay, { a: 'open', tok: 'avm' + code }, { sec }).catch(() => ({})); if (r.ok) break; if (i > 3) throw new Error('The relay does not answer. Is the internet on?'); await sleep(800); }
  (async () => { const tok = 'avm' + code, got = new Map(); let since = 0, out = {};
    while (open) { const o = out; out = {}; let r; try { r = await ask(relay, { a: 'tv', tok, since, w: 1 }, { sec, out: o }); } catch { r = {}; } if (!open) return; if (!r.ok) { for (const k in o) out[k] = o[k]; await sleep(1500); if (r.code === 403) await ask(relay, { a: 'open', tok }, { sec }).catch(() => {}); continue; }
      since = r.seq; for (const m of r.msgs ?? []) { if (m.t !== 'avsmap' || typeof m.d !== 'string' || typeof m.ph !== 'string' || !(m.of >= 1 && m.of <= 12) || !(m.i >= 0 && m.i < m.of)) continue; const l = got.get(m.ph) ?? []; if (got.size > 20) got.clear(); got.set(m.ph, l); l[m.i] = m.d; if (Object.keys(l).length < m.of) continue; got.delete(m.ph);
        let why = ''; try { const t = plainMap(await unzip(l.join(''))); onMap(t, parse(t).name); } catch { why = 'This could not be read as a map.'; } (out[m.ph] ??= []).push({ t: 'avsgot', why }); }
      if (!open && Object.keys(out).length) await ask(relay, { a: 'tv', tok, since, n: 1 }, { sec, out }).catch(() => {}); } })();       // (closed as soon as the map was there: the sender still hears of it)
  return { code, close() { open = false; } };
}
export async function send(code, text, relay = RELAY) {
  if (!relay) throw new Error(NO_RELAY);
  code = String(code).toLowerCase().replace(/[^a-z]/g, '').slice(0, 5); if (code.length !== 5) throw new Error('The code has 5 letters. It stands on the other screen.');
  const z = await zip(text), of = Math.ceil(z.length / PART), q = { a: 'c', tok: 'avm' + code, ph: 'm' + rnd(14) }; let since = 0;
  for (let i = 0; i < of; i++) { const r = await ask(relay, { ...q, since }, [{ t: 'avsmap', i, of, d: z.slice(i * PART, (i + 1) * PART) }]).catch(() => ({})); if (!r.ok || !r.tv) throw new Error(r.ok || r.code ? 'Nobody waits with the code ' + code.toUpperCase() + '. Look at the other screen again.' : 'The relay does not answer. Is the internet on?'); since = r.seq; }
  for (let t = 0; t < 40; t++) { const r = await ask(relay, { ...q, since }, []).catch(() => ({})); if (r.ok) { since = r.seq; for (const m of r.msgs ?? []) if (m.t === 'avsgot') { if (m.why) throw new Error(m.why); return; } } await sleep(400); }
  throw new Error('The other screen did not answer. Please try again.');
}
