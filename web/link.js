// Joins up to 8 screens for one match. They find each other by a short code through a relay of your own (relay.js; the host plays the part
// of "the TV" in its protocol: MULTIPLAYER.md); after that they talk directly (WebRTC), at home over the Wi-Fi. The host passes on what guests send each other.
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz', rnd = (n, a) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => a[x % a.length]).join(''), sleep = t => new Promise(o => setTimeout(o, t));
import { RELAY, NO_RELAY } from './relay.js';
export const clean = c => String(c).toLowerCase().replace(/[^a-z]/g, '').slice(0, 5);
export class Link {
  /** on: people() somebody came or left, message(m, seat), packet(bytes, seat), lost(why) */
  constructor({ relay = RELAY, ice = [{ urls: 'stun:stun.l.google.com:19302' }], on }) { Object.assign(this, { relay, ice, on }); this.peers = new Map(); this.seat = 1; this.open = true; }
  get isHost() { return this.role === 'host'; }
  async ask(q, body) { const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(this.relay + '?' + new URLSearchParams(q), { method: 'POST', body: JSON.stringify(body), signal: c.signal }); return { ok: r.ok, code: r.status, ...(await r.json().catch(() => ({}))) }; } finally { clearTimeout(t); } }

  async host() {
    if (!this.relay) throw new Error(NO_RELAY);
    this.role = 'host'; this.sec = rnd(32, LETTERS);
    for (let i = 0; ; i++) { this.code = rnd(5, LETTERS); const r = await this.ask({ a: 'open', tok: 'avs' + this.code }, { sec: this.sec }).catch(() => ({})); if (r.ok) break; if (i > 4) throw new Error('The relay does not answer. Is the internet on?'); if (!r.code) await sleep(1000); }
    this.wait(); return this.code;
  }
  async wait() {          // for guests, until the match starts
    let since = 0; this.out = {}; const tok = 'avs' + this.code;
    while (this.open && !this.shut) { const out = this.out; this.out = {}; let r; try { r = await this.ask({ a: 'tv', tok, since, w: 1 }, { sec: this.sec, out }); } catch { r = {}; }
      if (!r.ok) { for (const k in out) this.out[k] = [...out[k], ...(this.out[k] ?? [])]; await sleep(1500); if (r.code === 403) await this.ask({ a: 'open', tok }, { sec: this.sec }).catch(() => {}); continue; }
      since = r.seq; for (const m of r.msgs ?? []) if (m.t === 'avsoffer' && typeof m.sdp === 'string') this.answer(m).catch(() => {}); }
  }
  async answer({ ph, sdp }) {
    const used = new Set([1, ...[...this.peers.values()].map(p => p.seat)]), seat = [2, 3, 4, 5, 6, 7, 8].find(n => !used.has(n));
    if (!seat || this.shut) { (this.out[ph] ??= []).push({ t: 'avsno', why: this.shut ? 'The match has started already.' : 'All 8 places are taken.' }); return; }
    const p = this.peer(seat); p.pc.ondatachannel = e => this.channel(p, e.channel);
    await p.pc.setRemoteDescription({ type: 'offer', sdp }); await p.pc.setLocalDescription(); await this.gathered(p.pc);
    (this.out[ph] ??= []).push({ t: 'avsanswer', sdp: p.pc.localDescription.sdp, seat });
    setTimeout(() => { if (!p.up) this.drop(p); }, 25000);
  }
  async join(code) {
    if (!this.relay) throw new Error(NO_RELAY);
    this.role = 'guest'; this.code = clean(code); const q = { a: 'c', tok: 'avs' + this.code, ph: 'g' + rnd(14, LETTERS) }, p = this.peer(1);
    this.channel(p, p.pc.createDataChannel('r')); this.channel(p, p.pc.createDataChannel('g', { ordered: false, maxRetransmits: 0 }));
    await p.pc.setLocalDescription(); await this.gathered(p.pc); let since = 0, sent = false; const until = performance.now() + 30000;
    while (this.open && performance.now() < until) {
      const r = await this.ask({ ...q, since }, sent ? [] : [{ t: 'avsoffer', sdp: p.pc.localDescription.sdp }]).catch(() => ({}));
      if (r.ok && !r.tv) throw new Error('Nobody waits with the code ' + this.code.toUpperCase() + '. Look at the other screen again.');
      if (r.ok) { sent = true; since = r.seq; for (const m of r.msgs ?? []) { if (m.t === 'avsno') throw new Error(m.why); if (m.t === 'avsanswer' && !p.pc.remoteDescription) { this.seat = m.seat; await p.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }); } } }
      if (p.pc.remoteDescription) break; await sleep(500);
    }
    while (this.open && !p.up && performance.now() < until) await sleep(100);
    if (!p.up) throw new Error('The two screens cannot reach each other. Are both on the same Wi-Fi?');
  }
  peer(seat) { const pc = new RTCPeerConnection({ iceServers: this.ice }), p = { pc, seat, up: false }; this.peers.set(seat, p); pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.drop(p); }; return p; }
  gathered(pc) { return new Promise(ok => { const t = setTimeout(ok, 2500); if (pc.iceGatheringState === 'complete') ok(); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); }); }
  channel(p, c) {
    p[c.label] = c; c.binaryType = 'arraybuffer'; c.onopen = () => { if (p.r?.readyState === 'open' && p.g?.readyState === 'open' && !p.up) { p.up = true; this.on.people(); } }; c.onclose = () => this.drop(p);
    if (c.label === 'r') c.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m?.t === 'bye') this.drop(p); else if (m) this.on.message(m, p.seat); };
    else c.onmessage = e => { if (!(e.data instanceof ArrayBuffer) || e.data.byteLength < 3) return; const b = new Uint8Array(e.data), to = b[0], from = this.isHost ? p.seat : b[1]; if (to === this.seat) this.on.packet(b.subarray(2), from); else if (this.isHost) { b[1] = from; this.raw(to, b); } };
  }
  drop(p) { if (p.gone) return; p.gone = true; const was = p.up; p.up = false; if (this.peers.get(p.seat) === p) this.peers.delete(p.seat); try { p.pc.close(); } catch { /* it is */ } if (!this.open || !was) return; if (this.isHost) this.on.people(); else this.on.lost('The connection to the other screen ended.'); }
  raw(seat, b) { const p = this.peers.get(this.isHost ? seat : 1); if (p?.up && p.g.bufferedAmount < 200000) try { p.g.send(b); } catch { /* it goes again by itself */ } }
  packet(bytes, seat) { const b = new Uint8Array(bytes.length + 2); b[0] = seat; b[1] = this.seat; b.set(bytes, 2); this.raw(seat, b); }
  send(m, seat) { const t = JSON.stringify(m); for (const p of this.peers.values()) if (p.up && (seat == null || p.seat === seat)) try { p.r.send(t); } catch { /* gone */ } }
  seats() { return [...this.peers.values()].filter(p => p.up).map(p => p.seat); }
  close() { if (!this.open) return; this.send({ t: 'bye' }); this.open = false; setTimeout(() => { for (const p of this.peers.values()) try { p.pc.close(); } catch { /* it is */ } }, 300); }
}
