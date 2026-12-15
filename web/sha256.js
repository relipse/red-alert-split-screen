// SHA-256 piece by piece (the browser's own can only do a file that is wholly in memory, too much for a phone).
const K = new Uint32Array(64), P = []; for (let n = 2; P.length < 64; n++) if (P.every(p => n % p)) P.push(n);
P.forEach((p, i) => { K[i] = cbrtFrac(p); });
function cbrtFrac(p) { let lo = 0n, hi = 1n << 40n; const t = BigInt(p) << 96n; while (lo < hi) { const m = (lo + hi + 1n) >> 1n; if (m * m * m <= t) lo = m; else hi = m - 1n; } return Number(lo & 0xffffffffn); }
export class Sha256 {
  constructor() { this.h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]); this.w = new Uint32Array(64); this.b = new Uint8Array(64); this.n = 0; this.all = 0; }
  update(d) { this.all += d.length; let i = 0; if (this.n) { while (this.n < 64 && i < d.length) this.b[this.n++] = d[i++]; if (this.n < 64) return this; this.block(this.b, 0); this.n = 0; } for (; i + 64 <= d.length; i += 64) this.block(d, i); while (i < d.length) this.b[this.n++] = d[i++]; return this; }
  block(d, o) { const w = this.w, H = this.h; for (let i = 0; i < 16; i++, o += 4) w[i] = d[o] << 24 | d[o + 1] << 16 | d[o + 2] << 8 | d[o + 3];
    for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0; }
    let a = H[0] | 0, b = H[1] | 0, c = H[2] | 0, e0 = H[3] | 0, e = H[4] | 0, f = H[5] | 0, g = H[6] | 0, h = H[7] | 0;
    for (let i = 0; i < 64; i++) { const t = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, u = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0; h = g; g = f; f = e; e = e0 + t | 0; e0 = c; c = b; b = a; a = t + u | 0; }
    H[0] += a; H[1] += b; H[2] += c; H[3] += e0; H[4] += e; H[5] += f; H[6] += g; H[7] += h; }
  hex() { const bits = this.all * 8, n = this.n, p = new Uint8Array(n < 56 ? 64 - n : 128 - n); p[0] = 128; const v = new DataView(p.buffer); v.setUint32(p.length - 8, Math.floor(bits / 2 ** 32)); v.setUint32(p.length - 4, bits >>> 0); this.update(p); return [...this.h].map(x => x.toString(16).padStart(8, '0')).join(''); }
}
