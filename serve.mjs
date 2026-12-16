// Serves web/ on this computer the way the game needs: cross-origin isolated (the engine runs on several threads, SharedArrayBuffer).
// And every mouse of this computer on its own (mice/: the readers the Kinsman app uses), so in split screen each mouse is a player of its
// own, in any browser: the page asks /mice/ (only from this computer). A browser alone joins all mice into one pointer.
//   node serve.mjs [port]      (default 8123)    then open http://127.0.0.1:8123/      NO_MICE=1: without the mice
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const WEB = path.join(import.meta.dirname, 'web'), port = +process.argv[2] || 8123;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.dat': 'application/octet-stream' };

// ---- the mice: the reader starts when a page first asks; mice the page took go back to the computer when no page is left
let mice = null; const pages = new Set(), taken = new Set();
function miceOn() {
  if (mice || process.env.NO_MICE) return mice; const { Mice } = createRequire(import.meta.url)('./mice/mice.js'); mice = new Mice();
  const all = (ev, data) => { for (const r of pages) r.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`); };
  mice.on('change', l => { for (const id of [...taken]) if (!l.some(m => m.id === id && m.taken)) taken.delete(id); all('list', l); });
  mice.on('fingers', f => all('mt', f));
  mice.on('input', (id, o) => { if (taken.has(id)) all('in', [id, o]); });
  mice.on('problem', t => { if (t) console.log('Mice: ' + t); all('problem', t); });
  mice.start(); setTimeout(() => { if (!mice.kid) console.log('Mice: the reader of the mice did not start (' + process.platform + '); one pointer for all.'); }, 1500);
  return mice;
}
const body = q => new Promise(o => { let b = ''; q.on('data', d => { b += d; if (b.length > 4096) q.destroy(); }); q.on('end', () => { try { o(JSON.parse(b || '{}')); } catch { o({}); } }); });
async function miceAsk(q, r, p) {
  // only pages of this server, on this computer (no other site can take the mice)
  const from = q.headers.origin || q.headers.referer || '', here = `http://${q.headers.host}`;
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(q.headers.host || '') || (q.method === 'POST' && !from.startsWith(here))) { r.writeHead(403).end(); return; }
  const m = miceOn(), json = o => { r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (!m) { r.writeHead(404).end(); return; }
  if (p === '/mice/hello') return json({ ok: true });
  if (p === '/mice/events') { r.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }); r.write(`event: list\ndata: ${JSON.stringify(m.list())}\n\n`); pages.add(r);
    q.on('close', () => { pages.delete(r); if (!pages.size) setTimeout(() => { if (pages.size) return; for (const id of taken) m.take(id, false); taken.clear(); }, 3000); }); return; }
  if (q.method !== 'POST') { r.writeHead(405).end(); return; }
  const b = await body(q);
  if (p === '/mice/start') return json({ list: m.list(), problem: m.problem });
  if (p === '/mice/take') { const id = String(b.id || ''), on = !!b.on, ok = m.take(id, on); if (ok) on ? taken.add(id) : taken.delete(id); return json({ ok }); }
  r.writeHead(404).end();
}

http.createServer((q, r) => {
  r.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); r.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  r.setHeader('Cross-Origin-Resource-Policy', 'same-origin'); r.setHeader('Cache-Control', 'no-store');
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.startsWith('/mice/')) { miceAsk(q, r, p).catch(() => { if (!r.headersSent) r.writeHead(500).end(); }); return; }
  const f = path.join(WEB, p === '/' ? 'index.html' : path.normalize(p));
  if (!f.startsWith(WEB + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(f, (e, st) => { if (e || !st.isFile()) { r.writeHead(404).end('not here'); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Content-Length': st.size }); fs.createReadStream(f).pipe(r); });
}).listen(port, '127.0.0.1', () => console.log(`Allies vs Soviets: http://127.0.0.1:${port}/   (Ctrl+C stops it)`));
const bye = () => { try { mice?.stop(); } catch { /* gone */ } setTimeout(() => process.exit(0), 300); }; process.on('SIGINT', bye); process.on('SIGTERM', bye);
