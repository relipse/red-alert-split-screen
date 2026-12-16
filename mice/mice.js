'use strict';
// Every mouse of this computer on its own, so each can be a player (as the Kinsman app's desktop/mice.js; here for serve.mjs).
// A small helper per system does the reading (games/mice): mice-mac (IOKit HID), mice-win.ps1 (Raw Input), mice-linux.py (/dev/input).
// A mouse goes to the TV only when the person ticks it ("taken"); on the Mac and Linux it then stops moving this computer's pointer;
// Windows can't do that (it moves both). Events: change(list), input(id, {dx, dy, wx, wy, b}), problem(text)
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');

const DIR = __dirname;          // (in the Kinsman app: desktop/games/mice)
const WHY = {
  darwin: 'macOS has to allow it first: System Settings > Privacy & Security > Input Monitoring, turn on Terminal (or the app this runs in: iTerm, the Kinsman app), then start it again.',
  linux: 'Linux has to allow reading the mice: run  sudo usermod -aG input $USER  in a terminal, then log out and in again.',
  win32: 'Windows would not let the app read the mice one by one.',
};

class Mice extends EventEmitter {
  constructor() { super(); this.mice = new Map(); this.kid = null; this.problem = ''; this.tries = 0; this.out = ''; this.want = new Set(); this.denied = false; }

  command() {
    if (process.platform === 'darwin') return [path.join(DIR, 'mice-mac'), []];
    if (process.platform === 'win32') return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(DIR, 'mice-win.ps1')]];
    if (process.platform === 'linux') return ['python3', [path.join(DIR, 'mice-linux.py')]];
    return null;
  }

  start() {
    if (this.kid || this.stopped) return;
    const c = this.command();
    if (!c || (process.platform === 'darwin' && !fs.existsSync(c[0]))) return;
    let kid;
    try { kid = spawn(c[0], c[1], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }); } catch (e) { return; }
    this.kid = kid; this.out = '';
    kid.on('error', () => {});
    kid.stdout.on('data', b => {
      this.out += b.toString('utf8');
      let i;
      while ((i = this.out.indexOf('\n')) >= 0) { const l = this.out.slice(0, i); this.out = this.out.slice(i + 1); try { this.heard(JSON.parse(l)); } catch (e) {} }
    });
    kid.on('exit', () => {
      if (this.kid !== kid) return;
      this.kid = null; this.mice.clear(); this.emit('change', this.list());
      // started again a few times (a helper that dies at once, e.g. no python3, is left alone)
      if (!this.stopped && ++this.tries < 4) setTimeout(() => this.start(), 3000 * this.tries).unref();
    });
  }

  heard(o) {
    const m = this.mice.get(o.id);
    if (o.t === 'add') { const name = String(o.name || 'Mouse').slice(0, 40); this.mice.set(o.id, { id: o.id, name, taken: false }); this.emit('change', this.list()); if (this.want.has(name)) setTimeout(() => this.take(o.id, true), 200); }
    else if (o.t === 'del') { this.mice.delete(o.id); this.emit('change', this.list()); }
    else if (o.t === 'taken' && m) { if (o.on) { this.want.delete(m.name); this.denied = false; } m.taken = !!o.on; m.stays = !!o.stays; this.say(''); this.emit('change', this.list()); }
    else if (o.t === 'mt') this.emit('fingers', { n: o.n | 0, x: +o.x || 0, y: +o.y || 0 });          // 3 or 4 fingers on a trackpad (n 0: lifted)
    else if (o.t === 'in' && m && m.taken) this.emit('input', o.id, { dx: +o.dx || 0, dy: +o.dy || 0, wx: +o.wx || 0, wy: +o.wy || 0, b: o.b | 0 });
    else if (o.t === 'err' && o.id && m) { if (o.why === 'access') { this.denied = true; this.emit('denied'); } this.say(o.why === 'access' ? WHY[process.platform] || 'Not allowed.' : m.name + ' could not be given to the TV (' + o.why + ').'); this.emit('change', this.list()); }
    else if (o.t === 'err') this.say(o.why === 'access' ? WHY[process.platform] || 'Not allowed.' : 'A mouse could not be taken: ' + o.why);
  }

  say(t) { if (t !== this.problem) { this.problem = t; this.emit('problem', t); } }

  list() { return [...this.mice.values()].map(m => ({ id: m.id, name: m.name, taken: m.taken, stays: !!m.stays })); }

  /** Give a mouse to the TV (on) or back to this computer. One mouse always stays with the computer. */
  take(id, on) {
    const m = this.mice.get(String(id));
    if (!m || !this.kid) return false;
    if (on && ![...this.mice.values()].some(x => x !== m && !x.taken)) { this.say(m.name + ' is the last mouse with this computer, so it stays here (or the computer would have none).'); return false; }
    if (on) { this.want.add(m.name); this.asked = false; } else this.want.delete(m.name);
    this.kid.stdin.write((on ? 'take ' : 'give ') + m.id + '\n');
    return true;
  }

  /** After the person allowed it (Input Monitoring): a fresh helper, which macOS lets read the mice now. */
  again() { this.tries = 0; this.say(''); const k = this.kid; this.kid = null; if (k) { try { k.stdin.end(); k.kill(); } catch (e) {} } this.mice.clear(); setTimeout(() => this.start(), 400); }

  releaseAll() { if (this.kid) this.kid.stdin.write('all\n'); }

  stop() { this.stopped = true; const k = this.kid; this.kid = null; if (k) { try { k.stdin.write('all\n'); k.stdin.end(); } catch (e) {} setTimeout(() => { try { k.kill(); } catch (e) {} }, 500).unref(); } }
}

module.exports = { Mice };
