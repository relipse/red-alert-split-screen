// Serves web/ on this computer the way the game needs: cross-origin isolated (the engine runs on several threads, SharedArrayBuffer).
//   node serve.mjs [port]      (default 8123)    then open http://127.0.0.1:8123/
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const WEB = path.join(import.meta.dirname, 'web'), port = +process.argv[2] || 8123;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.dat': 'application/octet-stream' };
http.createServer((q, r) => {
  r.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); r.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  r.setHeader('Cross-Origin-Resource-Policy', 'same-origin'); r.setHeader('Cache-Control', 'no-store');
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(WEB, p === '/' ? 'index.html' : path.normalize(p));
  if (!f.startsWith(WEB + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(f, (e, st) => { if (e || !st.isFile()) { r.writeHead(404).end('not here'); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'Content-Length': st.size }); fs.createReadStream(f).pipe(r); });
}).listen(port, '127.0.0.1', () => console.log(`Allies vs Soviets: http://127.0.0.1:${port}/   (Ctrl+C stops it)`));
