#!/usr/bin/env python3
# Every mouse of this Linux computer on its own (/dev/input/event*), for the Kinsman desktop app (desktop/mice.js). Same lines as mice-mac.swift.
# A mouse taken for the TV is grabbed (EVIOCGRAB): the desktop's pointer stops moving with it. Reading needs the "input" group
# (sudo usermod -aG input $USER, then log in again); without it: {"t":"err","why":"access"}.
import os, sys, json, struct, select, fcntl, time, glob, threading

EVIOCGRAB = 0x40044590
EV = struct.Struct('llHHi')          # struct input_event on 64-bit Linux
mice = {}                            # id -> {path, fd, name, dx, dy, wx, wy, b, sent, taken}
by_path = {}
lock = threading.Lock()
told_access = False

def say(o):
    sys.stdout.write(json.dumps(o) + '\n'); sys.stdout.flush()

def is_mouse(ev):
    base = '/sys/class/input/%s/device/capabilities/' % ev
    try:
        rel = int(open(base + 'rel').read().split()[-1], 16)
        key = open(base + 'key').read().split()
    except Exception:
        return False
    if not (rel & 3) == 3: return False                    # REL_X and REL_Y
    # BTN_LEFT (0x110) in the key bits
    bits = 0
    for i, w in enumerate(reversed(key)): bits |= int(w, 16) << (64 * i)
    return bool(bits >> 0x110 & 1)

def scan():
    global told_access
    seen = set()
    for path in sorted(glob.glob('/dev/input/event*'), key=lambda p: int(p[16:] or 0)):
        ev = os.path.basename(path); seen.add(path)
        if path in by_path or not is_mouse(ev): continue
        try:
            fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK)
        except PermissionError:
            if not told_access: told_access = True; say({'t': 'err', 'why': 'access'})
            continue
        except OSError:
            continue
        try: name = open('/sys/class/input/%s/device/name' % ev).read().strip() or 'Mouse'
        except Exception: name = 'Mouse'
        same = sum(1 for m in mice.values() if m['name'] == name or m['name'].startswith(name + ' '))
        if same: name = '%s %d' % (name, same + 1)
        mid = 'x' + ev[5:]
        with lock:
            mice[mid] = dict(path=path, fd=fd, name=name, dx=0, dy=0, wx=0.0, wy=0.0, b=0, sent=0, taken=False)
            by_path[path] = mid
        say({'t': 'add', 'id': mid, 'name': name})
    for path in [p for p in by_path if p not in seen]: drop(by_path[path])

def drop(mid):
    with lock:
        m = mice.pop(mid, None)
        if not m: return
        by_path.pop(m['path'], None)
    try: os.close(m['fd'])
    except OSError: pass
    say({'t': 'del', 'id': mid})

def take(mid, on):
    with lock: m = mice.get(mid)
    if not m: return
    try:
        fcntl.ioctl(m['fd'], EVIOCGRAB, 1 if on else 0)
    except OSError as e:
        say({'t': 'err', 'id': mid, 'why': str(e)}); return
    m['taken'] = on; m['b'] = 0; m['dx'] = m['dy'] = 0; m['wx'] = m['wy'] = 0.0
    say({'t': 'taken', 'id': mid, 'on': on})

def commands():
    for line in sys.stdin:
        p = line.split()
        if len(p) > 1 and p[0] in ('take', 'give'): take(p[1], p[0] == 'take')
        elif p and p[0] == 'all':
            for mid in list(mice): take(mid, False)
    for mid in list(mice):                                   # the app has gone: give everything back
        try: fcntl.ioctl(mice[mid]['fd'], EVIOCGRAB, 0)
        except Exception: pass
    os._exit(0)

threading.Thread(target=commands, daemon=True).start()
BTN = {0x110: 1, 0x111: 2, 0x112: 4, 0x113: 8, 0x114: 16, 0x115: 32, 0x116: 64, 0x117: 128}      # BTN_SIDE, BTN_EXTRA: the side buttons; FORWARD, BACK, TASK: more
last_scan = 0; last_flush = 0
while True:
    now = time.monotonic()
    if now - last_scan > 2: scan(); last_scan = now
    with lock: fds = {m['fd']: mid for mid, m in mice.items()}
    r = select.select(list(fds), [], [], 0.008)[0] if fds else (time.sleep(0.05) or [])
    for fd in r:
        mid = fds[fd]; m = mice.get(mid)
        if not m: continue
        try: data = os.read(fd, EV.size * 64)
        except BlockingIOError: continue
        except OSError: drop(mid); continue
        for i in range(0, len(data) - EV.size + 1, EV.size):
            _, _, typ, code, val = EV.unpack_from(data, i)
            if typ == 2:
                if code == 0: m['dx'] += val
                elif code == 1: m['dy'] += val
                elif code == 8: m['wy'] -= val
                elif code == 6: m['wx'] += val
            elif typ == 1 and code in BTN:
                if val: m['b'] |= BTN[code]
                else: m['b'] &= ~BTN[code]
    if time.monotonic() - last_flush >= 0.008:
        last_flush = time.monotonic()
        for mid, m in list(mice.items()):
            if m['dx'] or m['dy'] or m['wx'] or m['wy'] or m['b'] != m['sent']:
                say({'t': 'in', 'id': mid, 'dx': m['dx'], 'dy': m['dy'], 'wx': m['wx'], 'wy': m['wy'], 'b': m['b']})
                m['dx'] = m['dy'] = 0; m['wx'] = m['wy'] = 0.0; m['sent'] = m['b']
