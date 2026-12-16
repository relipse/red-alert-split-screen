// Red Alert in a page: a phone, a tablet, a Mac, Windows, Linux, a Steam Deck. Alone, or together with other screens (link.js).
// Copyright (c) 2026 Kinsman Software. GNU General Public License, version 3 or later.
import { Game, wake, hush } from './game.js'; import { Link, clean } from './link.js'; import { Hands, PADTEXT, padsNow, buttonSet, keepButtons, buttonProfiles, seenOf, kindOf, setKind, markSeen, onSeen, padLike } from './hands.js'; import { ACTIONS, BUTTONS, NORMAL, MOUSE, SIDE, WHEEL, SWIPE, WDIR, SPEED, FINGERS, PAN, isMore, devKey } from './buttons.mjs'; import * as M from './maps.mjs'; import { Editor, fresh as emptyMap, chance as chanceMap, parse as readMap } from './editor.js'; import { send as sendMap, receive as getMap } from './share.mjs'; import { write } from './mapkit.mjs';
const $ = id => document.getElementById(id), NATIVE = window.kinsmanNative, APP = window.webkit?.messageHandlers?.kinsmanGame /* the iPhone / iPad app (ios/RokFunnel/WarGame.swift) */, Q = new URLSearchParams(location.search), TEST = ['localhost', '127.0.0.1'].includes(location.hostname);
const DISCS = TEST && Q.get('discs') || (NATIVE?.discs ? './discs/' : 'https://archive.org/cors/red_alert_cd/'), RELAY = TEST && Q.get('relay') || undefined;
const COLORS = [null, [1, '#6fb3ff'], [2, '#ff5b4d'], [3, '#5fd06a'], [4, '#ff9d3c'], [0, '#ffd84d'], [5, '#b7bcc6'], [6, '#4668ff'], [7, '#a9744f']], COLOR_NAMES = { '#6fb3ff': 'Blue', '#ff5b4d': 'Red', '#5fd06a': 'Green', '#ff9d3c': 'Orange', '#ffd84d': 'Yellow', '#b7bcc6': 'Gray', '#4668ff': 'Dark blue', '#a9744f': 'Brown' },
  colorOf = p => COLORS.find(c => c && c[0] === p.color) ?? COLORS[p.seat], SIDES = { allies: [3, 'Allies'], soviets: [2, 'Soviets'] };       // [country or color number in the game]
const el = (t, o = {}, ...kids) => { const e = document.createElement(t); for (const [k, v] of Object.entries(o)) if (k.startsWith('on')) e[k] = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); e.append(...kids.filter(x => x != null && x !== '')); return e; };
const mem = { get: (k, d) => { try { return localStorage.getItem('avs.' + k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('avs.' + k, v); } catch { /* private window */ } } };
const big = (t, small, f, go, icon) => el('button', { class: (go ? 'go' : '') + (icon ? ' ic' : ''), onclick: f }, icon ? svg(icon, 'icon') : '', el('span', {}, t, small ? el('small', {}, small) : '')), note = (t, ms = 5000) => { $('note').textContent = t; clearTimeout(note.t); if (t) note.t = setTimeout(() => { $('note').textContent = ''; }, ms); };
function show(...kids) { const had = document.activeElement?.dataset?.k; $('box').replaceChildren(...kids.filter(x => x != null && x !== '')); const f = had && $('box').querySelector(`[data-k="${had}"]`); if (f) f.focus(); else if (padUsed) $('box').querySelector('button.go:not(:disabled),button:not(:disabled)')?.focus(); }
const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = { alone: I('<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>'), computer: I('<rect x="5" y="7" width="14" height="11" rx="3"/><path d="M12 7V4M9 12h.01M15 12h.01M9.5 15h5"/>'),
  two: I('<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M14.5 14.2c2.6-.4 5.6.8 6.5 4.3"/>'), split: I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18"/>'),
  map: I('<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>'), pad: I('<path d="M7 8h10a4 4 0 0 1 4 4l.6 4a2.5 2.5 0 0 1-4.4 1.9L15.5 16h-7l-1.7 1.9A2.5 2.5 0 0 1 2.4 16l.6-4a4 4 0 0 1 4-4z"/><path d="M7.5 11v3M6 12.5h3M15.5 12h.01M17.5 13.5h.01"/>'),
  dice: I('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01"/>'),
  mouse: I('<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v3"/>') };
const title = t => el('h1', {}, t), leaveApp = () => { if (APP) return APP.postMessage('close'); location.href = NATIVE ? '../' : '/btfunnel/play/'; };
let padUsed = false, game = null, link = null, screen = null;

// ---------------------------------------------------------------- the game's own files
const disc = new Worker(new URL('./disc.js', import.meta.url), { type: 'module' }), files = { ready: false, st: 'look', done: 0, all: 110289188, why: '' }, MB = n => Math.round(n / 1e6);
disc.onmessage = e => { const m = e.data; Object.assign(files, m, { st: m.st === 'look' ? 'idle' : m.st }); if (m.st === 'got' || m.ready) { files.ready = true; files.st = 'got'; navigator.storage?.persist?.().catch(() => {}); warm(); } if (link) me(); screen?.(); };
disc.onerror = () => { files.st = 'fail'; files.why = 'This browser is too old for the game.'; screen?.(); };
const warm = () => { for (const f of ['vanillara.wasm', 'vanillara.js']) fetch(new URL(f, import.meta.url)).then(r => r.arrayBuffer()).catch(() => {}); };
const getFiles = () => { navigator.storage?.persist?.().catch(() => {});          // the browser keeps them (Safari would clear a site's files after 7 days away)
  files.st = 'get'; disc.postMessage({ cmd: 'get', url: DISCS }); if (NATIVE?.keepAwake) NATIVE.keepAwake(true); else navigator.wakeLock?.request('screen').catch(() => {}); screen?.(); };
function filesPart() {
  if (files.ready) return null; const pct = Math.floor(files.done / files.all * 100);
  if (files.st === 'look') return el('p', {}, 'One moment…');
  if (files.st === 'get' || files.st === 'again' || files.st === 'check') return el('div', {}, el('p', { role: 'status' }, files.st === 'check' ? 'Checking the files…' : files.st === 'again' ? 'The connection broke off. Trying again…' : files.done < files.all ? `Getting the game's files: ${MB(files.done)} of ${MB(files.all)} MB` : 'Almost there…'), el('progress', { max: 100, value: pct, 'aria-label': 'Download' }), el('p', {}, 'Keep this page open. It is only needed once.'));
  return el('div', {}, files.st === 'fail' ? el('p', { class: 'bad', role: 'alert' }, files.why) : '', el('p', {}, 'The game needs the files of its original disc once. Their makers gave them away as freeware; they come from the Internet Archive. ' + (NATIVE?.discs ? 'About 110 MB.' : 'They take 110 MB here, but a browser has to read through the disc for them (about 550 MB): use Wi-Fi.')), el('div', { class: 'col' }, big(files.done > 0 && files.done < files.all ? 'Go on with the download' : 'Get the files', '', getFiles, true)));
}

// ---------------------------------------------------------------- first screen
function home(why = '') { if (chose() || asking) setWho(false);
  atlas = false; waits?.close(); waits = null; link?.close(); link = null; document.body.classList.remove('playing');
  (screen = () => { const f = filesPart(); show(title('Red Alert'), el('p', {}, 'Build a base, gather ore and command an army.'), why ? el('p', { class: 'bad', role: 'alert' }, why) : '', f,
    f ? '' : el('div', { class: 'col' }, big('Play alone', 'The missions of both sides', () => play(), true, ICON.alone), big('Battle against the computer', 'Choose from 400 maps, or get a new one by chance', solo, false, ICON.computer), big('Play with somebody', 'Each on their own screen, in the same room or another', together, false, ICON.two), big(MAXHERE > 2 ? 'Split screen on this screen' : 'Two people on this screen', MAXHERE > 2 ? '2 to 8 people, each with a controller (one may use the mouse and keyboard)' : 'Split screen: two controllers, or one controller and the mouse', () => split(), false, ICON.split), big('Map editor', 'Draw your own maps, and send them to the TV', () => myMaps(), false, ICON.map)), f ? '' : el('p', { class: 'foot' }, 'Phone: tap to select and order, drag for a box, two fingers move the map. ' + PADTEXT),
    el('div', { class: 'row', style: 'margin-top:16px' }, el('button', { class: 'ic small', onclick: buttonsScreen }, svg(ICON.pad, 'icon'), 'Controller and mouse'), el('button', { onclick: leaveApp }, 'Back to the games')), el('p', { class: 'foot' }, 'Made from the source code Electronic Arts published (GPL 3) and Vanilla Conquer. Not made or supported by Electronic Arts. ', 'Maps: made by players in the 1990s, kept by the Red Alert Archive. ', el('a', { href: 'https://kinsman.cc/btfunnel/games/alliesvssoviets/alliesvssoviets-source-1.3.0.tar.gz', target: '_blank', rel: 'noopener' }, 'Source code'))); })();
}

// ---------------------------------------------------------------- what the controller's buttons do
// Controls: a picture of the controller and of the mouse; each button a card with what it does (pressing one finds its card)
const svg = (t, cls = '') => { const x = el('span', { class: cls }); x.innerHTML = t; return x; };
const PAD_SVG = `<svg viewBox="0 0 400 240" role="img" aria-label="A controller"><g class="pb" data-b="lt"><rect x="70" y="6" width="80" height="22" rx="10"/><text x="110" y="22">LT</text></g><g class="pb" data-b="rt"><rect x="250" y="6" width="80" height="22" rx="10"/><text x="290" y="22">RT</text></g>
<g class="pb" data-b="lb"><rect x="60" y="32" width="100" height="16" rx="8"/><text x="110" y="45">LB</text></g><g class="pb" data-b="rb"><rect x="240" y="32" width="100" height="16" rx="8"/><text x="290" y="45">RB</text></g>
<path class="body" d="M90 52H310C360 52 392 90 396 150C400 205 372 232 345 226C318 220 300 185 280 178H120C100 185 82 220 55 226C28 232 0 205 4 150C8 90 40 52 90 52Z"/>
<g class="pb" data-b="ls"><circle cx="110" cy="105" r="26"/><circle cx="110" cy="105" r="16" class="in"/></g><g class="pb" data-b="rs"><circle cx="252" cy="158" r="26"/><circle cx="252" cy="158" r="16" class="in"/></g>
<path class="fixed" d="M140 140h20v18h18v20h-18v18h-20v-18h-18v-20h18z"/><g class="pb" data-b="options"><rect x="164" y="92" width="26" height="14" rx="7"/></g><g class="fixed"><rect x="210" y="92" width="26" height="14" rx="7"/></g>
<g class="pb face" data-b="y"><circle cx="300" cy="80" r="13" style="fill:#e6b93a"/><text x="300" y="85">Y</text></g><g class="pb face" data-b="x"><circle cx="274" cy="105" r="13" style="fill:#3a7be6"/><text x="274" y="110">X</text></g>
<g class="pb face" data-b="b"><circle cx="326" cy="105" r="13" style="fill:#e64a3a"/><text x="326" y="110">B</text></g><g class="pb face" data-b="a"><circle cx="300" cy="130" r="13" style="fill:#3ab36a"/><text x="300" y="135">A</text></g></svg>`;
const MOUSE_SVG = `<svg viewBox="0 0 200 280" role="img" aria-label="A mouse"><path class="body" d="M100 10C150 10 170 50 170 110V190C170 240 140 270 100 270C60 270 30 240 30 190V110C30 50 50 10 100 10Z"/>
<g class="pb" data-b="ml"><path d="M98 13C56 14 34 50 33 112H98Z"/></g><g class="pb" data-b="mr"><path d="M102 13C144 14 166 50 167 112H102Z"/></g>
<g class="pb" data-b="mx"><rect x="89" y="38" width="22" height="50" rx="11"/><path class="in" d="M100 48v30M93 55l7-7 7 7M93 71l7 7 7-7"/></g>
<g class="pb" data-b="m5"><rect x="18" y="122" width="16" height="34" rx="7"/></g><g class="pb" data-b="m4"><rect x="18" y="162" width="16" height="34" rx="7"/></g></svg>`;
const GLYPH = { a: ['A', '#3ab36a'], b: ['B', '#e64a3a'], x: ['X', '#3a7be6'], y: ['Y', '#e6b93a'], lb: ['LB'], rb: ['RB'], lt: ['LT'], rt: ['RT'], ls: ['L3'], rs: ['R3'], options: ['View'],
  ml: ['Left'], mr: ['Right'], wdir: ['⇅'], pan: ['✥'], wu: ['⇡'], wd: ['⇣'], t3: ['3·'], g3l: ['3◀'], g3r: ['3▶'], g3u: ['3▲'], g3d: ['3▼'], t4: ['4·'], g4l: ['4◀'], g4r: ['4▶'], g4u: ['4▲'], g4d: ['4▼'], more: ['+'], mx: ['Middle'], m4: ['Back'], m5: ['Front'], wheel: ['Wheel'], lock: ['Keep'], sl: ['◀'], sr: ['▶'] };
const TRACK_SVG = `<svg viewBox="0 0 200 280" role="img" aria-label="A trackpad"><rect x="20" y="40" width="160" height="200" rx="18" class="body"/><g class="pb" data-b="ml"><circle cx="100" cy="120" r="14"/></g><g class="pb" data-b="mr"><circle cx="84" cy="180" r="11"/><circle cx="116" cy="180" r="11"/></g>
<g class="pb" data-b="wheel"><path d="M100 62v30M90 72l10-10 10 10M90 82l10 10 10-10" fill="none" stroke-width="4"/></g><g class="pb" data-b="sl"><path d="M66 214H34M44 204l-10 10 10 10" fill="none" stroke-width="4"/></g><g class="pb" data-b="sr"><path d="M134 214h32M156 204l10 10-10 10" fill="none" stroke-width="4"/></g></svg>`;
// a Mac lets an app read mice one by one only when it is allowed: where to allow it, with a picture of the switch
const MACOS = /Mac/.test(navigator.platform || '') && !matchMedia('(pointer:coarse)').matches;
function macHelp() { if (!MACOS) return ''; return el('details', { class: 'machelp' }, el('summary', {}, 'Several mice, but only one works? On a Mac, allow it once'),
  el('p', {}, 'Open System Settings > Privacy & Security > Input Monitoring and turn on ', el('b', {}, GM ? 'Kinsman Platform TV Controller' : 'Terminal (when you started this with test-on-mac.sh)'), ', then open ' + (GM ? 'the Kinsman app' : 'it') + ' again. Each mouse then plays as a player of its own.'),
  el('img', { src: 'mac-input-monitoring.png', alt: 'Input Monitoring in System Settings, with Kinsman Platform TV Controller turned on', loading: 'lazy' })); }
/** 3 and 4 finger gestures: a touch screen, or a Mac's trackpad read by the Kinsman app (or test-on-mac.sh) */
const fingersHere = () => matchMedia('(pointer:coarse)').matches || !!(MACOS && GM?.onFingers);
let ctKind = '', addWait = false, pageButton = null, gmPrev = new Map();          // the Mouse page for everybody: shown as a mouse or a trackpad
onSeen(key => { if (ctlAgain && ctab === 'mouse' && (key === cfor || (key === 'pointer' && !cfor))) ctlAgain(); });
let ctab = 'pad', cfor = '', ctlAgain = null;          // cfor: whose buttons the page shows ('' everybody; devKey of one controller or mouse)
/** the controllers and mice found here, for "Buttons for" */
function devices(tab) { const l = [['', 'Everybody (unless one has its own)']], seen = new Set();
  if (tab === 'pad') for (const p of padsNow()) { const k = devKey('pad', p.id); if (!seen.has(k)) { seen.add(k); l.push([k, padName(p)]); } }
  else { l.push(['pointer', 'This computer\'s mouse and trackpad']); for (const m of ownMice.values()) { const k = devKey('mouse', m.name); if (!seen.has(k)) { seen.add(k); l.push([k, m.name + ' (a player of its own)']); } } }
  for (const k of Object.keys(buttonProfiles().own)) if (k.startsWith(tab === 'pad' ? 'pad:' : 'mouse:') && !seen.has(k)) l.push([k, k.slice(k.indexOf(':') + 1) + ' (not here now)']);
  return l; }
// on the Controls page a button pressed on another controller shows that one's buttons
let padSeen = {}; setInterval(() => { if (!ctlAgain || ctab !== 'pad') { padSeen = {}; return; } for (const p of padsNow()) { const k = devKey('pad', p.id), any = p.buttons.some(b => b?.pressed); if (any && !padSeen[p.index] && k !== cfor && padsNow().length > 1) { cfor = k; ctlAgain(); } padSeen[p.index] = any; } }, 60);
function buttonsPart(again, back) {
  ctlAgain = again; if (!devices(ctab).some(d => d[0] === cfor)) cfor = '';
  const now = buttonSet(cfor), keep = (k, v) => { keepButtons({ ...buttonSet(cfor), [k]: v }, cfor); if (cfor && !own) again(); }, own = !!(cfor && buttonProfiles().own[cfor]);
  const devName = devices('mouse').find(d => d[0] === cfor)?.[1] ?? '', seenKey = cfor || 'pointer', seen = seenOf(seenKey), kind = ctab !== 'mouse' ? '' : cfor ? kindOf(cfor, devName) : (ctKind || kindOf('pointer'));
  const pic = svg(ctab === 'pad' ? PAD_SVG : kind === 'trackpad' ? TRACK_SVG : MOUSE_SVG, 'pic ' + ctab), lit = (b, on) => { for (const g of pic.querySelectorAll('[data-b="' + (b === 'wheel' ? 'mx' : b) + '"]')) g.classList.toggle('lit', on); };
  const card = (b, name, ctl) => { const g = GLYPH[b] || [b], c = el('label', { class: 'card', 'data-for': b }, el('span', { class: 'glyph' + (g[1] ? ' face' : '') + (g[0].length > 3 ? ' long' : ''), style: g[1] ? 'background:' + g[1] : '' }, g[0]), el('span', { class: 'what' }, name, ctl));
    c.onmouseenter = c.onfocusin = () => lit(b, true); c.onmouseleave = c.onfocusout = () => lit(b, false); return c; };
  const pick = (b, list, val, k = 'b-' + b) => { const s = el('select', { 'data-k': k, onchange: () => keep(b, s.value) }, ...list.map(([id, t]) => el('option', { value: id, selected: val === id }, t))); return s; };
  const RIGHT = ACTIONS.filter(a => ['cancel', 'cmds'].includes(a[0])), lockCard = card('lock', 'Keep the pointer inside the game (Esc lets it go)', pick('lock', [['on', 'Yes'], ['off', 'No']], now.lock));
  // a button nobody pressed yet on this mouse: maybe it has none. Shown faint; pressing it once shows it
  const HAS = { mx: 'b1', m4: 'b3', m5: 'b4', sl: 'h', sr: 'h' }, unseen = (c, b) => { if (seen[HAS[b]]) return c; c.classList.add('unseen'); c.querySelector('.what').append(el('small', {}, 'Not found on this mouse yet: press it once if it has one.')); return c; };
  pageButton = null; if (ctab !== 'mouse') addWait = false;
  const cards = ctab === 'pad' ? BUTTONS.map(([b, name]) => card(b, name, pick(b, ACTIONS.filter(a => a[2] !== 'cmds'), now[b])))
    : kind === 'trackpad' ? [card('ml', 'Click (one finger)', el('b', {}, 'Select, order (hold: box)')), card('mr', 'Two-finger click (held a moment: the menu of commands)', pick('mr', RIGHT, now.mr)),
      card('pan', 'Fingers dragged on the map: move the map', pick('pan', fingersHere() ? PAN : PAN.filter(p => ['on', 'off'].includes(p[0])), now.pan)),
      card('wheel', now.pan !== 'on' ? 'Two fingers up and down: buying and building' : 'Two fingers over the building list: scroll it', pick('wheel', WHEEL, now.wheel)), card('wdir', 'Which way the fingers move things', pick('wdir', WDIR, now.wdir)),
      ...(now.pan !== 'on' ? SWIPE.map(([b, d]) => card(b, 'Two fingers swiped ' + d, pick(b, ACTIONS, now[b]))) : []), lockCard,
      ...(fingersHere() ? FINGERS.flatMap(([n, l]) => l.map(([b, t]) => card(b, (n === 3 ? 'Three' : 'Four') + ' fingers: ' + t.toLowerCase() + (now.pan === (n === 3 ? 'three' : 'four') && b[0] === 'g' ? ' (now: they move the map)' : ''), pick(b, ACTIONS, now[b])))) : [])]
    : [card('ml', 'Left button', el('b', {}, 'Select, order (hold: box)')), card('mr', 'Right button (held a moment: the menu of commands)', pick('mr', RIGHT, now.mr)), ...[...MOUSE, ...SIDE].map(([b, name]) => unseen(card(b, name, pick(b, ACTIONS, now[b])), b)),
      card('mgrab', 'The middle button held and dragged: grab the map', pick('mgrab', [['on', 'Yes (a quick click still does the above)'], ['off', 'No']], now.mgrab ?? 'on')), card('wheel', 'The wheel: buying and building, without going to the list', pick('wheel', WHEEL, now.wheel)), card('wdir', 'Which way the wheel turns the list', pick('wdir', WDIR, now.wdir)),
      ...(now.wheel === 'near' ? [card('wu', 'The wheel turned up over the map', pick('wu', ACTIONS, now.wu)), card('wd', 'The wheel turned down over the map', pick('wd', ACTIONS, now.wd))] : []),
      ...SWIPE.map(([b, d]) => unseen(card(b, 'Thumb wheel or wheel tilted ' + d, pick(b, ACTIONS, now[b])), b)),
      ...Object.keys(now).filter(isMore).sort((a, b) => a.slice(1) - b.slice(1)).map(k => { const c = card(k, 'Button ' + k.slice(1), pick(k, ACTIONS, now[k])); c.querySelector('.what').append(el('button', { class: 'linky', 'data-k': 'rm-' + k, onclick: e => { e.preventDefault(); const o = { ...buttonSet(cfor) }; delete o[k]; keepButtons(o, cfor); again(); } }, 'Remove this button')); return c; }),
      card('more', addWait ? 'Now press the new button on the mouse…' : 'A button not listed here? (mice differ)', el('button', { class: addWait ? 'go' : '', 'data-k': 'add-button', onclick: e => { e.preventDefault(); addWait = !addWait; again(); } }, addWait ? 'Waiting… (click here to stop)' : 'Add a button')),
      lockCard];
  const box = el('div', { class: 'cards' }, ...cards);
  // a mouse button pressed over the page finds its card (the side buttons don't go Back here)
  if (ctab === 'mouse') { pageButton = i => { const b = ['ml', 'mr', 'mx', 'm4', 'm5'][i] ?? 'b' + (i + 1);
      // a button with no card yet (the 6th and on): it gets one; "Add a button" waits for exactly that
      if (!box.querySelector('[data-for="' + b + '"]') && isMore(b)) { addWait = false; keepButtons({ ...buttonSet(cfor), [b]: 'none' }, cfor); again(); setTimeout(() => pageButton?.(i), 50); return; }
      if (addWait && i < 2) return; if (addWait) { addWait = false; again(); setTimeout(() => pageButton?.(i), 50); return; }
      const c = box.querySelector('[data-for="' + b + '"]'); if (!c) return; c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); lit(b, true); setTimeout(() => lit(b, false), 700); c.querySelector('select')?.focus(); };
    pic.onmousedown = box.onmousedown = e => { if (e.button > 2) e.preventDefault(); if (e.target.closest('select, button')) return; if (!cfor || cfor === 'pointer') markSeen('pointer', 'b' + e.button); if (cfor && cfor !== 'pointer') return; pageButton({ 0: 0, 2: 1, 1: 2, 3: 3, 4: 4 }[e.button] ?? e.button); };
    pic.onauxclick = box.onauxclick = e => e.preventDefault(); if (!cfor || cfor === 'pointer') box.onwheel = pic.onwheel = e => { padLike(e); if (Math.abs(e.deltaX) > 4 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) markSeen('pointer', 'h'); }; }
  const tab = (k, t, icon) => el('button', { class: 'tab' + (ctab === k ? ' on' : ''), 'data-k': 'tab-' + k, 'aria-pressed': String(ctab === k), onclick: () => { ctab = k; again(); } }, svg(icon, 'ti'), t);
  const whose = el('select', { 'data-k': 'for', onchange: () => { cfor = whose.value; again(); } }, ...devices(ctab).map(([k, t]) => el('option', { value: k, selected: k === cfor }, t + (k && buttonProfiles().own[k] ? ' ★ its own' : ''))));
  const forRow = el('div', { class: 'row forrow' }, el('label', {}, 'Buttons for', whose), cfor && own ? el('button', { 'data-k': 'b-all', onclick: () => { keepButtons(null, cfor); again(); } }, 'As everybody\'s again') : '');
  return [title('Controls'), el('div', { class: 'tabs' }, tab('pad', 'Controller', ICON.pad), tab('mouse', 'Mouse', ICON.mouse)), forRow,
    cfor && !own ? el('p', { class: 'foot' }, 'Now as everybody\'s. Change one and this ' + (ctab === 'pad' ? 'controller' : 'mouse') + ' gets buttons of its own.') : '',
    ctab === 'mouse' ? el('div', { class: 'row kindrow' }, el('span', {}, cfor ? 'This is a' : 'Show for a'), el('div', { class: 'seg', role: 'group', 'aria-label': 'Mouse or trackpad' }, ...[['mouse', 'Mouse'], ['trackpad', 'Trackpad']].map(([k, t]) => el('button', { class: 'vw' + (kind === k ? ' on' : ''), 'aria-pressed': String(kind === k), 'data-k': 'kind-' + k, onclick: () => { if (cfor) setKind(cfor, k); else ctKind = k; again(); } }, t))),
      el('small', { class: 'foot' }, kind === 'trackpad' ? 'Found by its name or the way it scrolls.' : 'Found on it so far: ' + ['left', 'right', seen.b1 && 'middle', seen.b3 && 'back', seen.b4 && 'front', seen.h && 'sideways scrolling'].filter(Boolean).join(', ') + '.')) : '',
    el('p', {}, ctab === 'pad' ? 'Left stick or d-pad: the pointer. Right stick: the map. The three lines (Start): the menu. Press a button on the controller to find it; left and right change it. Circling tanks: hold RB (Q) and LT (fire anyway), press A on an enemy, then A around it; RB held, they drive round and keep firing.' : kind === 'trackpad' ? (fingersHere() ? 'Three and four fingers: a tap or a swipe each does what is chosen below. ' + (MACOS ? 'If macOS also reacts (Mission Control, other desktops), set those gestures to other fingers or off in System Settings > Trackpad > More Gestures. ' : '') : '') + (now.pan !== 'on' ? 'A trackpad has no extra buttons: two fingers swiped left or right do what is chosen below (one clear swipe, then a short pause).' : 'Drag two fingers to move the map, as in today\'s games. Over the building list on the right they scroll it.') : 'Press each button of your mouse here: the page shows what it has. Side buttons, a thumb wheel or a tilting wheel can each do anything below. Circling tanks: hold the front side button (Q) and the back one (fire anyway), click an enemy, then click around it; with Q held they drive round it and keep firing. Next enemy: click it, Q still held.'),
    ctab === 'mouse' ? macHelp() : '', el('div', { class: 'controls' }, pic, box),
    el('div', { class: 'row', style: 'margin-top:14px' }, el('button', { class: 'go', onclick: () => { ctlAgain = null; back(); } }, 'Done'), el('button', { 'data-k': 'b-normal', onclick: () => { keepButtons(NORMAL, cfor); again(); } }, 'As they were'))];
}
function buttonsScreen() { screen = null; show(...buttonsPart(buttonsScreen, () => home())); }
const JUMP = [[2, 'x'], [3, 'y'], [4, 'lb'], [5, 'rb'], [6, 'lt'], [7, 'rt'], [10, 'ls'], [11, 'rs'], [8, 'options']];

// ---------------------------------------------------------------- maps drawn here (editor.js): kept by the browser, with what was drawn last
const OWN = (() => { try { return JSON.parse(mem.get('mine', '[]')).filter(t => typeof t === 'string'); } catch { return []; } })(); for (const t of OWN) try { M.put(t); } catch { /* not a map */ }
function keepMine() { const t = JSON.stringify(M.mine().map(m => m.text)); try { localStorage.setItem('avs.mine', t); } catch { throw new Error('There is no room left here for another map. Delete one first.'); } }
function addMine(text) { const f = M.put(text); try { keepMine(); } catch (e) { M.drop(f); throw e; } return f; }
let editor = null, editing = null, waits = null;        // editing: the file of the map being changed ('' a new one), null: nobody is drawing
function draw(m, file = '') {
  screen = null; editing = file; wake(); editor ??= new Editor($('edit'), {
    draft: t => mem.set('draft', JSON.stringify({ text: t, file: editing })),
    save: x => { const was = editing, f = addMine(write(x)); if (was && was !== f) { M.drop(was); if (set.map === was) set.map = f; keepMine(); } editing = f; mem.set('draft', ''); return f; },
    test: f => { shut(); set.map = f; mem.set('map2', f); solo(); }, send: f => { shut(); sendScreen(f); }, leave: () => { mem.set('draft', ''); shut(); myMaps(); } });
  const shut = () => { editor.stop(); editing = null; $('ui').hidden = false; $('ui').style.display = ''; held = true; }; editor.hooks.shut = shut; editor.fresh = true; $('ui').hidden = true; $('ui').style.display = 'none'; editor.start(m);
}
const back = f => el('div', { class: 'row', style: 'margin-top:18px' }, el('button', { onclick: f }, 'Back'));
function myMaps(why = '') {
  waits?.close(); waits = null; screen = null; let sure = ''; let draft = null; try { draft = JSON.parse(mem.get('draft', '') || 'null'); } catch { /* none */ }
  const paint = () => show(title('Map editor'), el('p', {}, 'Draw your own battle maps, alone or together, and play on them.'), why ? el('p', { role: 'status' }, why) : '', el('div', { class: 'col' }, draft?.text ? big('Go on with the last drawing', 'It was not saved yet', () => draw(readMap(draft.text), M.find(draft.file, 1) ? draft.file : ''), true) : '', big('New map', 'Empty, by chance, or from one that is there', newMap, !draft?.text), big('Get a map from another device', 'It gets a code from this one', getScreen)),
    el('h2', {}, 'My maps'), M.mine().length ? el('div', { class: 'mine' }, ...M.mine().map(m => el('div', { class: 'own' }, drawing(m.file, 1, 'thumb'), el('b', {}, m.name), el('small', {}, 'up to ' + m.starts + ' armies'), el('div', { class: 'row' }, el('button', { 'data-k': 'p' + m.file, onclick: () => { set.map = m.file; mem.set('map2', m.file); solo(); } }, 'Play'), el('button', { onclick: () => draw(readMap(m.text), m.file) }, 'Change'), el('button', { onclick: () => sendScreen(m.file) }, 'Send'), el('button', { 'data-k': 'd' + m.file, onclick: () => { if (sure !== m.file) { sure = m.file; paint(); return; } M.drop(m.file); keepMine(); sure = ''; paint(); } }, sure === m.file ? 'Really delete?' : 'Delete'))))) : el('p', {}, 'None yet.'), back(() => home()));
  paint();
}
function newMap() {
  const o = { size: mem.get('esize', 'S'), land: 'TEMPERATE' }; const paint = () => { const m = M.find(set.map, 1), has = m && !/INI$/.test(m.file), sel = (label, k, l) => { const s = el('select', { 'data-k': k, onchange: () => { o[k] = s.value; if (k === 'size') mem.set('esize', s.value); } }, ...l.map(([v, t]) => el('option', { value: v, selected: o[k] === v }, t))); return el('label', {}, label, s); };
    show(title('New map'), el('div', { class: 'row' }, sel('Size', 'size', [['S', 'Small'], ['M', 'Medium'], ['L', 'Large']]), sel('Land', 'land', [['TEMPERATE', 'Green'], ['SNOW', 'Snow']])), el('div', { class: 'col', style: 'margin-top:14px' }, big('Empty', 'Only ground', () => draw(emptyMap(o.size, o.land)), true), big('By chance', 'Lakes, cliffs, ore and start places are there already, change what you like (green or snow by chance too)', () => draw(chanceMap(o.size))), has ? big('From "' + m.name + '"', 'A copy of the map chosen last for a battle', async () => { try { const c = readMap(await M.text(m.file)); if (!M.isOwn(m.file)) c.name = 'My ' + m.name; draw(c); } catch (e) { myMaps(e.message); } }) : ''), back(() => myMaps())); };
  screen = null; paint();
}
function sendScreen(file) {
  screen = null; const m = M.find(file, 1), code = el('input', { type: 'text', maxlength: 9, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Code' }), say = el('p', { role: 'status' }), go = async () => { b.disabled = true; say.className = ''; say.textContent = 'Sending…'; try { await sendMap(code.value, await M.text(file), RELAY); say.textContent = 'It is there.'; } catch (e) { say.className = 'bad'; say.textContent = e.message; } b.disabled = false; }, b = el('button', { class: 'go', onclick: go }, 'Send');
  code.onkeydown = e => { if (e.key === 'Enter') go(); }; show(title('Send "' + m.name + '"'), el('p', {}, 'On the TV: a battle, Choose the map, Get a map from a phone or computer. On another phone or computer: Map editor, Get a map. It shows a code; type it in here.'), el('div', { class: 'row' }, el('label', {}, 'Code', code), b), say, back(() => myMaps())); code.focus();
}
async function getScreen() {
  screen = null; show(title('Get a map'), el('p', { role: 'status' }, 'One moment…'), back(() => myMaps())); const mark = $('box').firstChild, here = () => $('box').firstChild === mark; let w; try { w = await getMap(t => { try { const f = addMine(t); w.close(); if (here()) myMaps('"' + M.find(f, 1).name + '" is here now.'); } catch (e) { if (here()) myMaps(e.message); } }, RELAY); } catch (e) { if (here()) myMaps(e.message); return; }
  if (!here()) { w.close(); return; } waits = w; $('box').children[1].replaceWith(el('div', {}, el('p', {}, 'On the other device: Map editor, Send, and this code:'), el('div', { id: 'code' }, w.code.toUpperCase())));
}

// ---------------------------------------------------------------- two here: the same lobby, without another device
// up to 8 here (a phone or tablet: 2, it has the memory for that); each part of the screen is one person's
const MAXHERE = matchMedia('(pointer:coarse)').matches ? 2 : 8;
function split(n = +mem.get('here', '2') || 2) { n = Math.max(2, Math.min(MAXHERE, n)); mem.set('here', n); const s0 = mine.side || 'allies', s1 = s0 === 'allies' ? 'soviets' : 'allies', was = people; let cs = []; try { cs = JSON.parse(mem.get('colors', '[]')) || []; } catch { /* none */ } people = Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: i ? '' : mine.name, side: was[i]?.side ?? (i % 2 ? s1 : s0), ready: true, ...(Number.isInteger(cs[i]) ? { color: cs[i] } : {}) }));
  for (const p of people) if (people.some(q => q !== p && colorOf(q)[0] === colorOf(p)[0])) delete p.color;          // two the same: the usual ones
  link = { local: true, isHost: true, seat: 1, open: true, code: '', seats: () => people.slice(1).map(p => p.seat), send() {}, wait() {}, packet() {}, close() { this.open = false; } }; lobby(); }

// ---------------------------------------------------------------- one person, and the computer's armies: the same lobby again
function solo() { people = [{ seat: 1, name: mine.name, side: mine.side || 'allies', ready: true }]; link = { local: true, solo: true, isHost: true, seat: 1, open: true, code: '', seats: () => [], send() {}, wait() {}, packet() {}, close() { this.open = false; } }; lobby(); }

// ---------------------------------------------------------------- together
let people = [], set = { map: mem.get('map2', ''), mode: mem.get('mode', 'against'), foes: 1, skill: 0, speed: mem.get('speed', '3'), tfn: mem.get('tfn', '0'), money: 10000 }, mine = { name: mem.get('name', ''), side: mem.get('side', '') }, going = false;
const word = s => String(s ?? '').replace(/[^\p{L}\p{N} '.-]/gu, '').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 11);
function together(why = '') {
  screen = null; const name = el('input', { type: 'text', maxlength: 11, value: mine.name, 'data-k': 'name', oninput: () => { mine.name = word(name.value); mem.set('name', mine.name); } }), code = el('input', { type: 'text', maxlength: 9, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'data-k': 'code', onkeydown: e => { if (e.key === 'Enter') join(); } }), say = el('p', { role: 'status', class: typeof why === 'string' && why ? 'bad' : '' }, typeof why === 'string' ? why : '');
  const busy = t => { say.className = ''; say.textContent = t; for (const b of $('box').querySelectorAll('button')) b.disabled = !!t; }, bad = e => { link?.close(); link = null; busy(''); say.className = 'bad'; say.textContent = e.message; };
  const make = async () => { busy('One moment…'); link = fresh(); try { await link.host(); people = [{ seat: 1, ...mine, side: mine.side || 'allies', ready: true }]; lobby(); } catch (e) { bad(e); } };
  const join = async () => { const c = clean(code.value); if (c.length !== 5) { bad(new Error('The code has 5 letters. It stands on the other screen.')); code.focus(); return; } busy('Looking for the other screen…'); link = fresh(); const l = link; try { await l.join(c); if (link !== l) return; people = []; me(); lobby(); } catch (e) { if (link === l) bad(e); } };
  show(title('Play with somebody'), el('p', {}, 'Open this game on the other phone or computer too. One of you makes the match, the other types in its code.'), el('label', {}, 'Your name', name), say, el('h2', {}, 'First screen'), el('div', { class: 'col' }, big('Make a match', 'You get a code for the others', make, true)), el('h2', {}, 'Second screen'), el('div', { class: 'row' }, el('label', {}, 'Code', code), big('Join', '', join)), el('div', { class: 'row', style: 'margin-top:18px' }, el('button', { onclick: () => home() }, 'Back')));
  const c = Q.get('join'); if (c && !together.did) { together.did = true; code.value = clean(c).toUpperCase(); join(); }
}
const fresh = () => new Link({ relay: RELAY, on: { people: came, message: heard, packet: (b, seat) => game?.packet(b, seat), lost: why => { if (game && game.net) { note(why, 8000); link = null; setTimeout(() => game?.quit(), 5000); } else home(why); } } });
const me = () => { const m = { t: 'me', name: mine.name, side: mine.side, ready: files.ready }; if (!link) return; if (link.isHost) { Object.assign(people[0], { name: mine.name, side: mine.side || 'allies', ready: files.ready }); tellAll(); } else link.send(m); };
function came() { const s = link.seats(); if (!link.isHost) return; const left = people.filter(p => p.seat !== 1 && !s.includes(p.seat)); people = people.filter(p => p.seat === 1 || s.includes(p.seat)); for (const n of s) if (!people.some(p => p.seat === n)) people.push({ seat: n, name: '', side: n % 2 ? 'allies' : 'soviets', ready: false }); for (const p of left) if (game?.net) note((p.name || 'A player') + (people.length < 2 ? ' has left. The match is over.' : ' has left.'), 8000); if (left.length && game?.net && people.length < 2) { const g = game; setTimeout(() => g.quit(), 5000); } tellAll(); }
let knows = ''; const tellAll = () => { if (!link.local && M.isOwn(set.map)) { const k = link.code + set.map + people.map(p => p.seat); if (k !== knows) { knows = k; const m = M.mine().find(x => x.file === set.map); if (m) link.send({ t: 'map', text: m.text }); } } link.send({ t: 'lobby', people, set }); screen?.(); };
function heard(m, seat) {
  if (link.isHost) { const p = people.find(x => x.seat === seat); if (p && m.t === 'drift') { drift(); return; } if (!p || m.t !== 'me') return; p.name = word(m.name); if (SIDES[m.side]) p.side = m.side; p.ready = !!m.ready; tellAll(); return; }
  if (m.t === 'map' && typeof m.text === 'string' && m.text.length < 400000) { try { M.put(m.text, false); } catch { /* the start says so */ } screen?.(); return; }       // (drawn by the one who makes the match)
  if (m.t === 'lobby' && Array.isArray(m.people) && m.people.length) { people = m.people.filter(p => p && p.seat >= 1 && p.seat <= 8).map(p => ({ seat: p.seat | 0, name: word(p.name), side: SIDES[p.side] ? p.side : 'allies', ready: !!p.ready })); set = { ...set, ...m.set }; screen?.(); }
  if (m.t === 'go' && typeof m.net === 'string' && m.net.length < 600 && !game) play(m.net);
  if (game?.net && /^(mend|save|reload|unmended)$/.test(m.t)) mendHeard(m);
}
const vs = () => set.mode === 'with' || !!link?.solo, foes = () => (vs() ? Math.min(+set.foes, 8 - people.length) : 0), armies = () => Math.max(2, people.length + foes()), mapNow = () => M.find(set.map, armies()) ?? M.first(armies());
const setMap = f => { set.map = f; mem.set('map2', f); tellAll(); };
/** the map from above, drawn into a canvas */
function drawing(file, z, cls) { const c = el('canvas', { class: cls, 'aria-hidden': 'true' }), p = M.image(file, z); if (p) { c.width = p.w; c.height = p.h; c.getContext('2d').putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); } else { c.width = c.height = 8; } return c; }
/** all maps of a pack as small pictures */
// ---- choosing a map: every map at once, as pictures or a list, found by name, maker, pack, size; the choice is kept
let atlas = false, mapView = mem.get('mapView', 'big'); const mapQ = { text: '', pack: '', by: '', size: '', ships: '' };
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
function allMaps() {
  atlas = true; const n = armies(), every = M.all(n), now = mapNow().file, back = () => { atlas = false; screen?.(); };
  const uniq = f => [...new Set(every.map(f).filter(Boolean))], packs = uniq(m => m.pack), bys = uniq(m => m.by).sort((a, b) => a.localeCompare(b));
  if (mapQ.pack && !packs.includes(mapQ.pack)) mapQ.pack = ''; if (mapQ.by && !bys.includes(mapQ.by)) mapQ.by = '';
  const grid = el('div', { class: 'maps ' + mapView, role: 'list' }), count = el('b', { class: 'count' }), z = mapView === 'big' ? 2 : 1;
  const see = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { see.unobserve(e.target); try { e.target.querySelector('.th').replaceChildren(drawing(e.target.file, z, 'thumb')); } catch { /* no picture */ } } }, { root: null, rootMargin: '400px' });
  const pick = f => { atlas = false; see.disconnect(); setMap(f); };
  let shown = [];
  const fill = () => { const q = mapQ.text.trim().toLowerCase(); see.disconnect();
    shown = every.filter(m => (!q || (m.name + ' ' + (m.by || '') + ' ' + m.pack).toLowerCase().includes(q)) && (!mapQ.pack || m.pack === mapQ.pack) && (!mapQ.by || m.by === mapQ.by)
      && (!mapQ.size || m.size.startsWith(mapQ.size)) && (!mapQ.ships || (mapQ.ships === 'yes') === m.size.includes('ships')));
    count.textContent = shown.length === every.length ? 'All ' + every.length + ' maps' : shown.length + ' of ' + every.length + ' maps';
    const items = shown.map(m => { const b = el('button', { class: 'map' + (m.file === now ? ' now' : ''), role: 'listitem', onclick: () => pick(m.file) }, el('span', { class: 'th' }),
      el('span', { class: 'mt' }, el('b', {}, m.name), el('small', {}, [cap(m.size), m.starts ? 'up to ' + m.starts + ' armies' : '', m.by ? 'by ' + m.by : '', m.pack].filter(Boolean).join(' · ')))); b.file = m.file; return b; });
    grid.replaceChildren(...(items.length ? items : [el('p', {}, 'No map like that. Fewer filters?')])); for (const b of items) see.observe(b); };
  const sel = (k, label, list) => { const x = el('select', { 'data-k': 'f-' + k, onchange: () => { mapQ[k] = x.value; fill(); } }, ...list.map(([v, t]) => el('option', { value: v, selected: mapQ[k] === v }, t))); return el('label', {}, label, x); };
  const search = el('input', { type: 'search', 'data-k': 'f-text', placeholder: 'A name or a maker', value: mapQ.text, 'aria-label': 'Find a map', oninput: () => { mapQ.text = search.value; fill(); } });
  const view = (v, t) => el('button', { class: 'vw' + (mapView === v ? ' on' : ''), 'aria-pressed': String(mapView === v), onclick: () => { mapView = v; mem.set('mapView', v); see.disconnect(); allMaps(); } }, t);
  show(el('div', { class: 'maphead' }, title('Choose a map'), el('button', { onclick: back }, 'Back')),
    el('div', { class: 'mapbar' }, el('label', { class: 'grow' }, 'Find', search), sel('pack', 'Pack', [['', 'All packs'], ...packs.map(p => [p, p])]), sel('by', 'Made by', [['', 'Anybody'], ...bys.map(b => [b, b])]),
      sel('size', 'Size', [['', 'Any size'], ['small', 'Small'], ['medium', 'Medium'], ['large', 'Large']]), sel('ships', 'Water', [['', 'Either'], ['yes', 'With ships'], ['no', 'Land only']])),
    el('div', { class: 'mapbar2' }, count, el('div', { class: 'seg', role: 'group', 'aria-label': 'How to show them' }, view('big', 'Big pictures'), view('small', 'Small pictures'), view('list', 'List')),
      el('button', { 'data-k': 'surprise', onclick: () => { if (shown.length) pick(shown[Math.floor(Math.random() * shown.length)].file); } }, 'Surprise me'),
      mapQ.text || mapQ.pack || mapQ.by || mapQ.size || mapQ.ships ? el('button', { onclick: () => { Object.assign(mapQ, { text: '', pack: '', by: '', size: '', ships: '' }); allMaps(); } }, 'Clear filters') : ''),
    grid);
  fill(); const cur = [...grid.children].find(b => b.file === now); if (cur) { cur.scrollIntoView({ block: 'center' }); cur.focus({ preventScroll: true }); } else search.focus();
}
function mapPart(host) {
  const m = mapNow(), n = armies(), chance = M.isChance(m.file), say = el('div', {}, el('b', { class: 'mname' }, m.name), el('p', { style: 'margin:2px 0 10px' }, [cap(m.size), m.by && 'by ' + m.by, !chance && m.pack, 'white squares: where armies start'].filter(Boolean).join(' · ')));
  if (!host) return el('div', { class: 'choose' }, drawing(m.file, 2, 'see'), say);
  const sizes = chance ? el('div', { class: 'seg', role: 'group', 'aria-label': 'Size' }, ...M.maps(M.CHANCE, n).map(x => el('button', { class: 'vw' + (x.file[1] === m.file[1] ? ' on' : ''), onclick: () => setMap(M.another(x.file[1])) }, cap(x.size)))) : '';
  return el('div', { class: 'choose' }, drawing(m.file, 2, 'see'), el('div', {}, say,
    el('div', { class: 'row' }, el('button', { class: 'ic small', 'data-k': 'all', onclick: () => allMaps() }, svg(ICON.map, 'icon'), 'Choose a map (' + M.all(n).length + ')'),
      el('button', { class: 'ic small', 'data-k': 'another', onclick: () => setMap(M.another(chance ? m.file[1] : 'M')) }, svg(ICON.dice, 'icon'), chance ? 'Another one' : 'A new map by chance')),
    chance ? el('div', { style: 'margin-top:10px' }, el('label', {}, 'Size of the new map'), sizes) : ''));
}
/** What every screen's engine gets, word for word the same (engine/redalert/kinsman_net.cpp). */
function spec(file = mapNow().file) {
  const used = new Set(), who = people.map(p => { let n = p.name || 'Player ' + p.seat; while (used.has(n.toLowerCase())) n = n.slice(0, 9) + ' ' + p.seat; used.add(n.toLowerCase()); return `${p.seat},${SIDES[p.side][0]},${colorOf(p)[0]},${n}`; });
  const w = vs(); return [`${file},${set.money},1,1,1,10,5,${foes()},${crypto.getRandomValues(new Uint32Array(1))[0] % 2e9},${set.speed},${set.skill},${w ? 1 : 0},${set.tfn === '1' ? 1 : 0}`, ...who].join(';');
}
let lobbyTab = 'who';
function lobby() {
  lobbyTab = link?.solo ? 'map' : 'who';
  const pick = (label, k, list) => { const s = el('select', { 'data-k': k, onchange: () => { set[k] = s.value; mem.set(k, s.value); tellAll(); } }, ...list.map(([v, t]) => el('option', { value: v, selected: String(set[k]) === String(v) }, t))); return el('label', {}, label, s); };
  (screen = () => {
    if (atlas) return; const host = link.isHost, alone = !!link.solo, f = filesPart(), all = (alone || people.length > 1) && people.every(p => p.ready) && !(vs() && !alone && foes() < 1), my = people.find(p => p.seat === link.seat);
    const here = link.local && !alone, n = people.length, side = here ? '' : el('button', { 'data-k': 'side', onclick: () => { mine.side = (my?.side ?? 'allies') === 'allies' ? 'soviets' : 'allies'; mem.set('side', mine.side); me(); } }, 'You command the ' + SIDES[my?.side ?? 'allies'][1] + '. Change'),
      sides = here ? people.map(p => el('button', { 'data-k': 'side' + p.seat, onclick: () => { p.side = p.side === 'allies' ? 'soviets' : 'allies'; if (p.seat === 1) { mine.side = p.side; mem.set('side', p.side); } tellAll(); } }, place(p.seat, n) + ': ' + SIDES[p.side][1] + '. Change')) : [],
      many = here && MAXHERE > 2 ? el('label', {}, 'People on this screen', el('select', { 'data-k': 'here', onchange: e => split(+e.target.value) }, ...Array.from({ length: MAXHERE - 1 }, (_, i) => i + 2).map(k => el('option', { value: k, selected: k === n }, String(k))))) : '', crowded = vs() && !alone && foes() < 1;
    // in tabs (Players, Map, Game), with Start and Leave always in sight below: nothing to scroll for
    const tabs = alone ? [['map', 'Map'], ['game', 'Game']] : [['who', 'Players'], ['map', 'Map'], ['game', 'Game']]; if (!tabs.some(t => t[0] === lobbyTab)) lobbyTab = tabs[0][0];
    const tabBar = el('div', { class: 'tabs', role: 'tablist' }, ...tabs.map(([k, t]) => el('button', { role: 'tab', 'data-k': 'tab-' + k, 'aria-selected': String(k === lobbyTab), class: k === lobbyTab ? 'on' : '', onclick: () => { lobbyTab = k; screen?.(); } },
      t, k === 'who' && !alone ? el('small', {}, ' ' + n) : k === 'map' ? el('small', {}, ' ' + (M.isChance(mapNow().file) ? 'by chance' : mapNow().name)) : '')));
    const sideOf = p => el('button', { class: 'side', 'data-k': 'side' + p.seat, onclick: () => { p.side = p.side === 'allies' ? 'soviets' : 'allies'; if (p.seat === 1) { mine.side = p.side; mem.set('side', p.side); } tellAll(); } }, SIDES[p.side][1] + ' ⇄');
    const who = alone ? '' : here ? el('div', { class: 'panel' }, el('div', { class: 'row' }, many, el('button', { 'data-k': 'who', onclick: () => setWho(!asking) }, asking ? 'Stop choosing' : chose() ? 'Choose again' : 'Choose who plays where'), chose() && !asking ? el('button', { 'data-k': 'order', onclick: () => setWho(false) }, 'In order again') : ''),
        el('ul', { 'aria-label': 'Players', class: 'people' }, ...people.map(p => el('li', {}, el('i', { style: 'background:' + colorOf(p)[1] }), el('b', {}, place(p.seat, n)), el('span', { class: 'dev' }, chose() || asking ? whoText(p.seat - 1) : ''), sideOf(p)))),
        asking ? el('div', { class: 'row' }, el('p', { class: 'ask' }, place(asking, n) + ': press A on its controller' + (GM ? ', or click with its mouse' : '') + '.'), el('button', { class: 'go', 'data-k': 'pointer', onclick: () => claim({ k: 'pointer' }) }, place(asking, n) + ': this mouse and the keyboard')) : '',
        el('p', { class: 'found' }, found()), el('details', { class: 'more' }, el('summary', {}, 'How the parts are given out'), el('p', {}, (n > 4 ? 'With ' + n + ' the start takes up to a minute (every part is a whole copy of the game). ' : '') + 'Every part of the screen is one person\'s, in this order: ' + people.map(p => place(p.seat, n).toLowerCase()).join(', ') + '. The controllers go in that order too' + (GM && ownMice.size > 1 ? ', then each mouse of its own' : '') + '. With too few for everybody, the first part has this computer\'s mouse and keyboard. Or choose: each person presses a button.')), macHelp(),
        crowded ? el('p', { class: 'bad' }, 'Together against the computer: 7 people at most (the game has 8 armies).') : '')
      : el('div', { class: 'panel' }, host ? el('div', {}, el('p', {}, 'On the other screen: this game, "Play with somebody", and this code:'), el('div', { id: 'code' }, link.code.toUpperCase())) : '',
        el('ul', { 'aria-label': 'Players', class: 'people' }, ...people.map(p => el('li', {}, el('i', { style: 'background:' + colorOf(p)[1] }), el('b', {}, (p.name || 'Player ' + p.seat) + (p.seat === link.seat ? ' (you)' : '')), el('span', { class: 'dev' }, p.ready ? '' : 'getting the files'), p.seat === link.seat ? side : el('span', { class: 'sd' }, SIDES[p.side][1])))));
    const game = el('div', { class: 'panel' }, alone ? el('div', { class: 'row' }, side) : '', host ? el('div', {}, el('div', { class: 'row' }, alone ? '' : pick('How', 'mode', [['against', 'Against each other'], ['with', 'Together against the computer']]), pick('Speed', 'speed', [['5', 'Calm'], ['3', 'Normal'], ['1', 'Fast']])), el('div', { class: 'row', style: 'margin-top:10px' }, pick('TFN mode', 'tfn', [['0', 'Off: the game exactly as the original'], ['1', 'On: Kinsman\'s extras']])), set.tfn === '1' ? el('p', { class: 'tfn' }, 'TFN mode: the computer can play somebody\'s side for a while (their own menu: "The computer plays for me"). Everything else stays the original.') : '', vs() ? el('div', { class: 'row', style: 'margin-top:10px' }, pick('Computer armies', 'foes', [1, 2, 3, 4].map(n => [n, String(n)])), pick('Computer', 'skill', [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']])) : '') : el('p', {}, `${set.mode === 'with' ? 'Together against the computer' : 'Against each other'}. The first screen starts the match.`));
    const panel = lobbyTab === 'who' ? who : lobbyTab === 'map' ? el('div', { class: 'panel' }, f, mapPart(host)) : game;
    show(el('div', { class: 'lobby' }, title(alone ? 'Battle against the computer' : here ? (n === 2 ? 'Two people on this screen' : n + ' people on this screen') : host ? 'Your match' : 'The match'), tabBar, panel,
      el('div', { class: 'row foot' }, host && all ? el('button', { class: 'go', 'data-k': 'quick', onclick: () => start(M.another(armies() > 3 ? 'M' : 'S')) }, 'Quick game: a new map by chance') : '', host ? el('button', { class: 'go', 'data-k': 'start', disabled: !all, onclick: start }, !alone && people.length < 2 ? 'Waiting for the other screen' : vs() && !alone && foes() < 1 ? 'Too many for together' : all ? 'Start on ' + (M.isChance(mapNow().file) ? 'this new map' : mapNow().name) : 'Waiting for the files') : '', el('button', { 'data-k': 'leave', onclick: () => home() }, 'Leave'))));
  })();
}
function start(file) { if (going || !people.every(p => p.ready)) return; going = true; const net = spec(typeof file === 'string' ? file : undefined); link.shut = true; link.send({ t: 'go', net }); play(net); setTimeout(() => { going = false; }, 2000); }

// ---------------------------------------------------------------- playing
// split screen: two controllers, one each; one controller: the right half, with the mouse and the keyboard for the left
// 2 to 8 here: a controller each, in order; with one controller fewer than people, the first part has the mouse and the keyboard instead
const nHere = () => (link?.local && !link.solo ? people.length : 1), canvasOf = i => $(i ? 'c' + (i + 1) : 'c'), keysOf = i => $(i ? 'keys' + (i + 1) : 'keys');
for (let i = 2; i < 8; i++) { const c = document.createElement('canvas'), k = document.createElement('div'); c.id = 'c' + (i + 1); k.id = 'keys' + (i + 1); k.className = 'keys'; k.hidden = true; $('burger').before(c, k); }
// Who plays which part, chosen by pressing (setWho): whoHere[part] = { k: 'pad', i, name } | { k: 'pointer' } (this computer's pointer
// and keyboard) | { k: 'mouse', id, name } (a mouse of its own: the Kinsman app keeps each apart). Nobody chosen: in order, as below.
let askOne = 0, whoHere = [], asking = 0, padWas = {}, whoRedraw = null; const chose = () => whoHere.some(Boolean), ownMice = new Map(); let GM = NATIVE?.gameMice;
const padName = p => String(p?.id || 'Controller').replace(/\s*\(.*$/, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim().slice(0, 40) || 'Controller';
function whoText(i) { const w = whoHere[i]; if (!chose() && !asking) return ''; if (!w) return asking === i + 1 ? 'press now…' : 'nobody'; if (w.k === 'pointer') return 'this mouse and the keyboard'; return w.name + (w.k === 'pad' ? ' (controller ' + (w.i + 1) + ')' : ''); }
function claim(w) {
  if (!asking || whoHere.some(x => x && x.k === w.k && (w.k === 'pointer' || x.i === w.i && x.id === w.id))) return;
  whoHere[asking - 1] = w; asking = asking < people.length ? asking + 1 : 0; if (!asking) miceKeep(); screen?.(); whoRedraw?.();
}
/** one part only (its own menu): the device pressed plays there; if it played another part, the two parts swap */
function claimOne(w) { const i = askOne - 1; if (i < 0) return; const j = whoHere.findIndex((x, n) => n !== i && x && x.k === w.k && (w.k === 'pointer' || x.i === w.i && x.id === w.id));
  if (j >= 0) whoHere[j] = whoHere[i] ?? null; whoHere[i] = w; askOne = 0; miceKeep(); partShut(i, (w.name || 'This mouse and the keyboard') + ' plays here now.'); }
// the mice of their own: all taken while people press (the trackpad stays with the computer), then only the chosen ones
function miceAll() { if (!GM) return; const l = [...ownMice.values()].sort((a, b) => /internal|trackpad|built-in/i.test(a.name) - /internal|trackpad|built-in/i.test(b.name)); for (const m of l) GM.take(m.id, true); }
function miceKeep() { if (!GM) return; for (const m of ownMice.values()) { const on = whoHere.some(w => w?.k === 'mouse' && w.id === m.id); if (m.taken !== on) GM.take(m.id, on); } }
function setWho(on) { whoHere = []; padWas = {}; asking = on ? 1 : 0; if (on) { for (const p of padsNow()) padWas[p.index] = true; miceAll(); } else miceKeep(); screen?.(); whoRedraw?.(); }
// Without the Kinsman app: the same mice from serve.mjs on this computer (node serve.mjs, test-on-mac.sh), if it has them
async function localMice() {
  if (NATIVE || !/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) return null;
  try { if (!(await fetch('/mice/hello', { cache: 'no-store' })).ok) return null; } catch { return null; }
  let ch = null, inp = null; const es = new EventSource('/mice/events'); es.addEventListener('list', e => ch?.(JSON.parse(e.data))); es.addEventListener('in', e => { const [id, o] = JSON.parse(e.data); inp?.(id, o); }); let mt = null; es.addEventListener('mt', e => mt?.(JSON.parse(e.data)));
  const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(x => x.json()).catch(() => null);
  return { start: () => post('/mice/start', {}), take: (id, on) => post('/mice/take', { id, on }).then(x => !!x?.ok), onChange: f => { ch = f; }, onInput: f => { inp = f; }, onFingers: f => { mt = f; } };
}
function hookMice() { if (!GM) return; const got = l => { ownMice.clear(); for (const m of l || []) ownMice.set(m.id, m); }; GM.onChange(l => { got(l); if (asking) screen?.(); });
  GM.onFingers?.(f => { if (over || ctlAgain) return; const i = hs.findIndex((h, n) => h.game && h.mouse() && !pm.has(n)); if (i >= 0) hs[i].fingers(f, 'pointer'); });
  GM.onInput((id, o) => { if (askOne) { if (o.b & 1) claimOne({ k: 'mouse', id, name: ownMice.get(id)?.name || 'Mouse' }); return; } for (const [i, s] of pm) if (s.dev.mouse === id) { partMouse(i, o); return; } if (asking) { if (o.b & 1) claim({ k: 'mouse', id, name: ownMice.get(id)?.name || 'Mouse' }); return; } if (ctlAgain) { const k0 = devKey('mouse', ownMice.get(id)?.name); for (const [bit, n] of [[4, 1], [8, 3], [16, 4]]) if (o.b & bit) markSeen(k0, 'b' + n); if (o.wx) markSeen(k0, 'h'); } const was = gmPrev.get(id) | 0, down = (o.b | 0) & ~was; gmPrev.set(id, o.b | 0); if (ctlAgain && down) { const k = devKey('mouse', ownMice.get(id)?.name); if (ctab === 'mouse' && k === cfor) { for (let i = 0; i < 16; i++) if (down & 1 << i) pageButton?.(i); return; } if (ctab === 'mouse' && k !== cfor) { cfor = k; ctlAgain(); } return; } const i = whoHere.findIndex(w => w?.k === 'mouse' && w.id === id); if (i >= 0 && i < nHere()) hs[i].own(o, ownMice.get(id)?.name); });
  GM.start().then(r => { got(r?.list); if ($('box')?.querySelector('.found')) screen?.(); }).catch(() => {}); }
if (GM) hookMice(); else localMice().then(g => { if (g) { GM = g; hookMice(); } });
setInterval(() => { if (askOne) { for (const p of padsNow()) { const a = !!p.buttons[0]?.pressed; if (a && !padWas[p.index]) claimOne({ k: 'pad', i: p.index, name: padName(p) }); padWas[p.index] = a; } return; } if (!asking) return; for (const p of padsNow()) { const a = !!p.buttons[0]?.pressed; if (a && !padWas[p.index]) claim({ k: 'pad', i: p.index, name: padName(p) }); padWas[p.index] = a; } }, 30);
// what this screen has: a browser shows a controller only after one of its buttons was pressed here, so say so
function found() { const p = padsNow().length, m = [...ownMice.values()].length; return 'Found here: ' + (p ? p + (p > 1 ? ' controllers' : ' controller') : 'no controller yet') + (GM ? ', ' + (m > 1 ? m + ' mice, each its own' : m ? '1 mouse' : 'the mouse') : '') + '. A controller that isn\'t counted: press any of its buttons.'; }
for (const t of ['gamepadconnected', 'gamepaddisconnected']) addEventListener(t, () => { if (!game && $('box').querySelector('.found')) screen?.(); });
// nobody chose, and the Kinsman app has mice of their own: each part gets one by itself, at the start. Controllers first, in order, then
// the mice; one mouse stays the computer's (the trackpad if there is one), and is the first part's when there are too few for everybody.
function autoWho(n) { if (chose() || !GM || n < 2) return; const own = [...ownMice.values()].sort((a, b) => /internal|trackpad|built-in/i.test(a.name) - /internal|trackpad|built-in/i.test(b.name)).slice(0, -1);
  if (!own.length) return; const list = [...padsNow().map(p => ({ k: 'pad', i: p.index, name: padName(p) })), ...own.map(m => ({ k: 'mouse', id: m.id, name: m.name }))];
  whoHere = []; const first = list.length < n ? (whoHere[0] = { k: 'pointer' }, 1) : 0; for (let i = first, j = 0; i < n && j < list.length; i++, j++) whoHere[i] = list[j]; miceKeep(); }
const padsFor = i => l => { const n = nHere(); if (n < 2) return i ? [] : l; if (chose()) { const w = whoHere[i]; return w?.k === 'pad' ? l.filter(p => p.index === w.i) : []; } if (l.length >= n) return l[i] ? [l[i]] : []; return i && l[i - 1] ? [l[i - 1]] : []; };
const hs = Array.from({ length: 8 }, (_, i) => new Hands(canvasOf(i), keysOf(i), { pads: padsFor(i), keyboard: () => (chose() && nHere() > 1 ? whoHere[i]?.k === 'pointer' : !i), mouse: () => (chose() && nHere() > 1 ? whoHere[i]?.k === 'pointer' : !i || !padsNow().length) })), [hands, hands2] = hs;
/** How the parts fit best: as big as they can be on this screen (640 x 400 each) */
function grid(n, W = innerWidth, H = innerHeight) { let best = { cols: 1, rows: 1, k: 0 }; for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), k = Math.min(W / cols / 640, H / rows / 400); if (k > best.k + 1e-9) best = { cols, rows, k }; } return best; }
function place(seat, n) { if (n === 2 && grid(2).cols === 2) return seat === 1 ? 'Left half' : 'Right half'; const { cols, rows } = grid(n), i = seat - 1, r = Math.floor(i / cols), c = i % cols;
  const rw = rows === 1 ? '' : rows === 2 ? ['Top', 'Bottom'][r] : r === 0 ? 'Top' : r === rows - 1 ? 'Bottom' : 'Middle', cw = cols === 1 ? '' : cols === 2 ? ['left', 'right'][c] : cols === 3 ? ['left', 'middle', 'right'][c] : c === 0 ? 'far left' : c === cols - 1 ? 'far right' : c < cols / 2 ? 'left of the middle' : 'right of the middle';
  const w = rw === 'Middle' && cw === 'middle' ? 'Middle' : (rw + ' ' + cw).trim(); return w ? w[0].toUpperCase() + w.slice(1) : 'Part ' + seat; }
/** the parts of the screen, one for each person here (the last row in the middle) */
function lay(n) { for (let i = 0; i < 8; i++) { const c = canvasOf(i), on = i < n; c.style.display = on ? 'block' : 'none'; if (n < 2) { c.style.left = c.style.top = c.style.width = c.style.height = ''; keysOf(i).style.left = keysOf(i).style.top = ''; continue; } if (!on) continue;
  const { cols, rows } = grid(n), W = innerWidth / cols, H = innerHeight / rows, r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), c0 = i % cols, x = (cols - inRow) * W / 2 + c0 * W;
  Object.assign(c.style, { left: x + 'px', top: r * H + 'px', width: W + 'px', height: H + 'px' }); Object.assign(keysOf(i).style, { left: x + 6 + 'px', top: r * H + H / 2 + 'px' }); } $('game').classList.toggle('many', n > 1); }
addEventListener('resize', () => { if (game) lay(game.parts.length); });        // (the mouse belongs to the left half as soon as somebody has a controller)
async function saved(dir, name, text) { const w = new Worker(URL.createObjectURL(new Blob([`onmessage=async e=>{try{const d=await(await navigator.storage.getDirectory()).getDirectoryHandle(e.data[2],{create:true});const f=await d.getFileHandle(e.data[0],{create:true});if(!(await f.getFile()).size){const h=await f.createSyncAccessHandle();h.write(new TextEncoder().encode(e.data[1]));h.flush();h.close()}}catch(x){}postMessage(1)}`], { type: 'text/javascript' }))); await new Promise(o => { w.onmessage = w.onerror = o; w.postMessage([name, text, dir]); }); w.terminate(); }
async function play(net = '', load = false) {
  if (game) return; if (net && link?.local && !link.solo) autoWho(people.length); screen = null; wake(); const n = net && link?.local && !link.solo ? people.length : 1, gs = []; lay(n); const { cols } = grid(n);
  for (let i = 0; i < n; i++) gs.push(new Game(canvasOf(i), { seat: n > 1 ? i + 1 : link?.seat ?? 1, saves: i ? 'saved' + (i + 1) : 'saved', env: net ? { KINSMAN_NET: net, ...(load ? { KINSMAN_LOAD: '1' } : {}) } : {}, pan: n > 1 && cols > 1 ? -.7 + 1.4 * (i % cols) / (cols - 1) : 0,
    onPacket: n > 1 ? (b, to) => gs[to - 1]?.packet(b, i + 1) : (b, seat) => link?.packet(b, seat), onEnd: c => ended(g, c) }));
  const g = game = gs[0]; g.parts = gs; g.net = !!net; g.spec = net;
  $('ui').hidden = true; $('ui').style.display = 'none'; $('game').hidden = false; document.body.classList.add('playing'); APP?.postMessage('playing'); note('Starting…', 30000); if (NATIVE?.keepAwake) NATIVE.keepAwake(true); else navigator.wakeLock?.request('screen').catch(() => {});
  if (matchMedia('(pointer:coarse)').matches) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => globalThis.screen.orientation?.lock?.('landscape')).catch(() => {});
  const both = gs; $('game').classList.toggle('soon', g.net); if (g.net) { note('The battle is about to start…', 30000); if (load) note('Going on from the first player\'s game…', 30000); for (const [k, x] of both.entries()) x.onSay = t => { x.waitSay?.(t); if (t === 'auto on' || t === 'auto off') { x.auto = t === 'auto on'; note((n > 1 ? place(k + 1, n) + ': ' : '') + (x.auto ? 'the computer plays for you now. Your menu: I play again.' : 'you play again.'), 6000); } if (t === 'net drift') drift(); if (t === 'net noload') { mending = false; note('The game could not be loaded again.', 8000); } if (t === 'net start') { x.began = true; if (both.every(y => y.began)) setTimeout(() => { mending = false; $('game').classList.remove('soon'); note(''); }, 700); } }; }
  let first = !g.net; g.onPicture = () => { if (first) { first = false; note(''); } };
  try { const ini = '[Intro]\r\nPlayIntro=no\r\n'; for (let i = 0; i < n; i++) await saved(i ? 'saved' + (i + 1) : 'saved', 'redalert.ini', ini); await Promise.all(gs.map(x => x.start())); gs.forEach((x, i) => hs[i].use(x)); } catch (e) { ended(g, -1, e.message); }
}
// TFN mode (chosen before the match, the 13th of the match's words): Kinsman's own changes to the game are on
const tfnOn = () => game?.spec?.split(';')[0].split(',')[12] === '1';
// ---- The copies of the game drifted apart (the original says "Games are out of sync!" and the match is over): the first player's copy
// saves its game (the original's own save of a network game), every copy keeps where its view was, and all of them start again from
// that one save. Each copy takes back its own side; the game itself goes on as the first player's copy had it.
let mending = false; const inbox = { d: [], n: 0, view: null };
const said = (x, re, ms) => new Promise(ok => { const t = setTimeout(() => { x.waitSay = null; ok(''); }, ms); x.waitSay = l => { if (re.test(l)) { clearTimeout(t); x.waitSay = null; ok(l); } }; });
// a file of a copy's own folder (case as the engine wrote it); bytes: write it, else read it (null: none)
function folderFile(dir, name, bytes) { const w = new Worker(URL.createObjectURL(new Blob([`onmessage=async e=>{const [dir,name,b]=e.data;try{const d=await(await navigator.storage.getDirectory()).getDirectoryHandle(dir,{create:true});let n=name;for await(const k of d.keys())if(k.toUpperCase()===name.toUpperCase())n=k;if(b){const h=await(await d.getFileHandle(n,{create:true})).createSyncAccessHandle();h.truncate(0);h.write(b);h.flush();h.close();postMessage(1);return}const f=await(await d.getFileHandle(n)).getFile();postMessage(new Uint8Array(await f.arrayBuffer()))}catch(x){postMessage(null)}}`], { type: 'text/javascript' })));
  return new Promise(ok => { w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = () => { w.terminate(); ok(null); }; w.postMessage([dir, name, bytes]); }); }
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }, unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
function drift() { const g = game; if (!g?.net || mending) return; if (link && !link.local && !link.isHost) { link.send({ t: 'drift' }); return; } mend(g); }
async function mend(g) {
  mending = true; note('The copies of the game drifted apart. Putting them together again…', 60000); const far = link && !link.local && link.open; if (far) link.send({ t: 'mend' });
  const w = g.parts.map(x => said(x, /^net (saved|nosave|viewed)/, 15000)); g.parts.forEach((x, i) => x.line('R ' + (i ? 0 : 1))); const r = await Promise.all(w);
  const save = r[0] === 'net saved' ? await folderFile(g.parts[0].saves, 'SAVEGAME.NET') : null;
  if (!save?.length || game !== g) { mending = false; if (far) link.send({ t: 'unmended' }); note('The copies could not be put together again.', 8000); return; }
  for (const x of g.parts.slice(1)) await folderFile(x.saves, 'SAVEGAME.NET', save);
  if (far) { const t = b64(save), k = 48000, n = Math.ceil(t.length / k); for (let i = 0; i < n; i++) link.send({ t: 'save', i, n, d: t.slice(i * k, (i + 1) * k) }); link.send({ t: 'reload' }); }
  again(g);
}
// another screen's copy is the first player's: keep the view, take its save, start again from it
async function mendHeard(m) {
  const g = game; if (m.t === 'mend') { mending = true; inbox.d = []; inbox.n = 0; note('The copies of the game drifted apart. Putting them together again…', 60000); inbox.view = Promise.all(g.parts.map(x => said(x, /^net (viewed|nosave)/, 15000))); g.parts.forEach(x => x.line('R 0')); return; }
  if (m.t === 'unmended') { mending = false; note('The copies could not be put together again.', 8000); return; }
  if (m.t === 'save' && typeof m.d === 'string' && m.n > 0 && m.n < 400 && m.i >= 0 && m.i < m.n) { inbox.d[m.i] = m.d; inbox.n = m.n; return; }
  if (m.t !== 'reload') return; await inbox.view; let save = null; try { if (inbox.n && inbox.d.filter(Boolean).length === inbox.n) save = unb64(inbox.d.join('')); } catch { /* none */ }
  if (!save || game !== g) { mending = false; note('The copies could not be put together again.', 8000); return; } for (const x of g.parts) await folderFile(x.saves, 'SAVEGAME.NET', save); again(g);
}
// every copy here stops quietly and starts again from the save
function again(g) { if (game !== g) return; menuShut(); for (const h of hs) { h.held = null; h.game = null; } game = null; for (const x of g.parts) x.stop(); setTimeout(() => play(g.spec, true), 1200); }
// The menu over the game (the three lines, Start, or the button in the corner): go on, the game's own menu, or leave. It is there in every screen of the game.
let over = false; const menuBox = $('over');
// a split screen on this one screen: every copy of the game is here, so the menu holds them all at once ("P": the game stands still for everybody)
let allHeld = false; const allHere = () => !!(link?.local && !link.solo && hs.filter(h => h.game ?? h.held).length > 1)          // (a part whose menu is open keeps its game in held);
function menuOpen(to) {
  for (const i of [...pm.keys()]) partShut(i);
  const g = game; if (!g || over || !g.m) return; over = true; held = true; for (const h of hs) h.hold(); const many = g.net && !link?.solo; if (!many) g.pause(true); else if (allHere()) { allHeld = true; for (const x of hs) (x.game ?? x.held)?.holdAll(true); }
  const main = () => { menuBox.replaceChildren(el('div', { class: 'col', role: 'dialog', 'aria-label': 'Menu' }, title('Red Alert'), allHeld ? el('p', { class: 'paused' }, '⏸ Paused for everyone') : '', big('Go on', '', menuShut, true),
    nHere() > 1 ? big('Who plays where', 'Give a part of the screen to another controller or mouse', () => whoScreen(main), false, ICON.split) : '', tfnOn() && g.net && !allHere() ? big(g.auto ? 'I play again' : 'The computer plays for me', g.auto ? 'The computer stops playing my side' : 'For a while (TFN mode); here again to play again', () => { g.autoplay(!g.auto); menuShut(); }) : '', big('The game\'s own menu', 'Save, load, settings (during a mission or battle)', () => { menuShut(); setTimeout(() => game?.tap('esc'), 150); }),
    big('Controller and mouse', 'See and change what the buttons do', function again() { menuBox.replaceChildren(el('div', { class: 'col', role: 'dialog', 'aria-label': 'Controller buttons' }, ...buttonsPart(again, menuShut))); menuBox.querySelector('select')?.focus(); }),
    big(many ? 'Leave the match' : 'Exit to the games', many ? 'It ends for the others too' : 'What is not saved is lost', () => { menuShut(); if (link?.open && !link.local) link.close(); ended(g, 0); leaveApp(); }))); menuBox.querySelector('button')?.focus(); }; main(); if (to === 'who' && nHere() > 1) whoScreen(main); menuBox.hidden = false; padUsed = true;
}
// ---- the Players tab: in the empty gap of the game's own top bar (between Options and the money), in every part of the screen; a click there (any mouse of that part) opens Who plays where
// the K button (K and three lines): in the empty gap of the game's own top bar, in every part; it opens that player's own menu.
// It shows after the bar was seen twice and goes only after it was missed for two seconds (menus, briefings), so it doesn't flicker.
const KSVG = '<svg viewBox="0 0 46 20" aria-hidden="true"><defs><linearGradient id="kg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".45" stop-color="#ffcf4a"/><stop offset="1" stop-color="#b8740e"/></linearGradient><linearGradient id="kl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef3ff"/><stop offset="1" stop-color="#8fa0bf"/></linearGradient></defs>'
  + '<path d="M4 2.5h6.2v5.6l5.4-5.6h7.4l-7 7 7.4 8h-7.6l-5.6-6.3v6.3H4z" fill="url(#kg)" stroke="#2a1600" stroke-width="1" stroke-linejoin="round"/>'
  + '<g fill="url(#kl)" stroke="#0a0f1a" stroke-width=".6"><rect x="26" y="4" width="16" height="2.8" rx="1.4"/><rect x="26" y="8.6" width="16" height="2.8" rx="1.4"/><rect x="26" y="13.2" width="16" height="2.8" rx="1.4"/></g></svg>';
const tabs = hs.map((h, i) => { const t = el('button', { class: 'ptab', hidden: true, tabIndex: -1, title: 'My menu', 'aria-label': 'Player ' + (i + 1) + ': my menu', onmousedown: e => { e.preventDefault(); e.stopPropagation(); }, onclick: e => { e.preventDefault(); wake(); partOpen(i); } }); t.innerHTML = KSVG.replace(/\b(kg|kl)\b/g, '$1' + i); t.seen = 0; t.miss = 0; h.onPlayers = () => partOpen(i); return t; });
const tabBar = c => { try { const d = c.getContext('2d').getImageData(0, 0, c.width, 14).data, w = c.width, at = (x, y) => { const k = (y * w + Math.round(x * w / 640)) * 4; return [d[k], d[k + 1], d[k + 2]]; }, grey = ([r, g, b]) => r > 60 && r < 230 && Math.abs(r - g) < 14 && Math.abs(g - b) < 14, dark = ([r, g, b]) => r + g + b < 60;
  return grey(at(80, 8)) && grey(at(40, 8)) && grey(at(400, 8)) && dark(at(200, 4)) && dark(at(280, 4)); } catch { return false; } };
setInterval(() => { hs.forEach((h, i) => { const t = tabs[i], c = h.canvas, can = !!(h.game && !over && !pm.has(i) && c.offsetParent && c.width >= 320);
  if (can && tabBar(c)) { t.seen++; t.miss = 0; } else { t.miss++; t.seen = 0; } const on = can && (t.hidden ? t.seen >= 2 : t.miss < 5); h.tabOn = on; if (!on) { t.hidden = true; return; }
  if (t.parentElement !== c.parentElement) c.parentElement.append(t); const r = c.getBoundingClientRect(), pr = c.parentElement.getBoundingClientRect(), k = Math.min(r.width / c.width, r.height / c.height), ox = r.left - pr.left + (r.width - c.width * k) / 2, oy = r.top - pr.top + (r.height - c.height * k) / 2, u = k * c.width / 640;
  // 13 game dots tall, at least 18 screen dots (8 small parts); as wide as it needs, centered in the gap (x 166 to 316)
  const hh = Math.max(18, 13 * u), ww = hh * 2.3; h.tabRect = [(241 - ww / 2 / u) * c.width / 640, (241 + ww / 2 / u) * c.width / 640, Math.max(14, hh / u) * c.height / 400];
  Object.assign(t.style, { left: ox + 241 * u - ww / 2 + 'px', top: oy + 'px', width: ww + 'px', height: hh + 'px' }); t.hidden = false; }); }, 400);
// the K lights up while that part's pointer (drawn by the game, so the page's own hover never sees it) is over it
setInterval(() => hs.forEach((h, i) => tabs[i].classList.toggle('lit', !tabs[i].hidden && h.onTab())), 50);
// during a split-screen game: who has which part, and choosing again (each person presses a button); the game goes on meanwhile
let whoWas = null;
function whoScreen(back) { const n = nHere(); if (!asking) whoWas = whoHere.slice();
  (whoRedraw = () => { menuBox.replaceChildren(el('div', { class: 'col', role: 'dialog', 'aria-label': 'Who plays where' }, title('Who plays where'),
    el('p', {}, asking ? place(asking, n) + ': press A on its controller' + (GM ? ', or click with its mouse' : '') + '. For this computer\'s mouse and keyboard, the button below.' : 'Each part plays with what is written next to it. To change: choose again, and each person presses a button on what they want to play with.'),
    el('ul', {}, ...people.map(p => el('li', {}, el('i', { style: 'background:' + colorOf(p)[1] }), place(p.seat, n) + ': ' + (whoText(p.seat - 1) || 'in order (as they connected)')))),
    el('div', { class: 'row' }, asking ? el('button', { class: 'go', 'data-k': 'pointer', onclick: () => claim({ k: 'pointer' }) }, place(asking, n) + ': this mouse and the keyboard') : el('button', { class: 'go', 'data-k': 'who', onclick: () => setWho(true) }, 'Choose again (press a button)'),
      asking ? el('button', { onclick: () => { asking = 0; whoHere = whoWas || []; miceKeep(); whoRedraw?.(); } }, 'Stop: as it was') : '', el('button', { onclick: () => { if (asking) { asking = 0; whoHere = whoWas || []; miceKeep(); } whoRedraw = null; back(); } }, 'Back'))));
    menuBox.querySelector('.go')?.focus(); })(); }
function menuShut() { if (!over) return; over = false; ctlAgain = null; whoRedraw = null; if (asking) { asking = 0; whoHere = whoWas || whoHere; miceKeep(); } menuBox.hidden = true; menuBox.replaceChildren(); const g = game; if (g && (!g.net || link?.solo)) g.pause(false); if (allHeld) { allHeld = false; for (const x of hs) (x.game ?? x.held)?.holdAll(false); } for (const h of hs) h.go(); }
// ---- a part's own menu (the Players tab, or Start on that part's controller, in a split game): over that part only, worked only by the
// controller or mouse that plays there; the others play on. It holds what is that player's own; what is everybody's is in the ☰ menu.
const pm = new Map();          // part -> { box, dev, page, at, rows, dy, note, was }
function partDev(i) { const w = chose() ? whoHere[i] : null;
  if (w) return { pad: w.k === 'pad' ? w.i : null, mouse: w.k === 'mouse' ? w.id : null, pointer: w.k === 'pointer', name: w.k === 'pointer' ? 'This mouse and the keyboard' : w.name };
  const p = padsFor(i)(padsNow())[0]; return { pad: p ? p.index : null, mouse: null, pointer: !p, name: p ? padName(p) : 'This mouse and the keyboard' }; }
const devKeyOf = d => d.pad != null ? devKey('pad', padsNow().find(p => p.index === d.pad)?.id) : d.mouse != null ? devKey('mouse', ownMice.get(d.mouse)?.name) : 'pointer';
function partOpen(i) { if (nHere() < 2 || !game) return menuOpen(); if (over) return; if (pm.has(i)) return partShut(i); const h = hs[i];
  const box = el('div', { class: 'pmenu', role: 'dialog', 'aria-label': 'Player ' + (i + 1) + ': own menu' }); h.canvas.parentElement.append(box);
  const s = { box, dev: partDev(i), page: 'main', at: 0, dy: 0, note: '', was: { b: 0 } }; pm.set(i, s); h.hold(); padUsed = true;
  for (const p of padsNow()) s.was['p' + p.index] = p.buttons.map(b => !!b?.pressed);          // what is held now is not a press in the menu
  partDraw(i); }
function partShut(i, say = '') { const s = pm.get(i); if (!s) return; pm.delete(i); if (askOne === i + 1) { askOne = 0; miceKeep(); } s.box.remove(); hs[i].go(); if (say) note(say); }
function partRows(i) { const s = pm.get(i), d = s.dev, k = devKeyOf(d), set = buttonSet(k), mouse = d.pad == null, n = nHere();
  const NAMES = { pan: 'Two fingers move the map', speed: 'Pointer speed', lock: 'Keep the pointer inside my part', mr: 'Right button', mx: 'Middle button', m4: 'Back side button', m5: 'Front side button', mgrab: 'Middle held: grab the map', wheel: 'Wheel', wdir: 'Wheel direction', wu: 'Wheel up over the map', wd: 'Wheel down over the map', sl: 'Tilt or swipe left', sr: 'Tilt or swipe right' };
  const cyc = (b, list) => ({ t: (NAMES[b] ?? (isMore(b) ? 'Button ' + b.slice(1) : GLYPH[b]?.[0] ?? b)) + ': ', v: (list.find(a => a[0] === set[b]) ?? list[0])[1], turn: st => { const x = list.findIndex(a => a[0] === set[b]), nx = list[(x + st + list.length) % list.length][0]; keepButtons({ ...buttonSet(k), [b]: nx }, k); } });
  if (s.page === 'ask') return [{ t: 'This computer\'s mouse and keyboard', ok: () => claimOne({ k: 'pointer' }) }, { t: 'Stop: keep it as it is', ok: () => { askOne = 0; miceKeep(); s.page = 'main'; } }];
  const back = at => ({ t: 'Back', ok: () => { s.page = 'main'; s.at = at; } });
  if (s.page === 'mine') return [...(!d.pointer || set.lock === 'on' ? [cyc('speed', SPEED)] : []), ...(d.pointer ? [cyc('lock', [['on', 'Yes'], ['off', 'No']])] : []), ...(d.pointer && kindOf('pointer') === 'trackpad' ? [cyc('pan', [['on', 'Yes'], ['off', 'No']])] : []), ...(mouse ? [cyc('wdir', WDIR)] : []),
    ...(link?.local ? [{ t: 'My color: ', v: COLOR_NAMES[colorOf(people[i] ?? { seat: i + 1 })[1]] + ' (next match)', turn: st => partColor(i, st) }] : []), back(2)];
  if (s.page === 'cmds') return [{ t: 'Sell mode', sub: 'Then click what to sell; again: off', ok: () => partTap(i, 28) }, { t: 'Repair mode', sub: 'Then click what to repair; again: off', ok: () => partTap(i, 23) },
    { t: 'Ally (A)', sub: 'With the owner of what I selected: select something of theirs first', ok: () => partTap(i, 4) }, back(3)];
  if (s.page === 'buttons') { const A = ACTIONS.filter(a => a[2] !== 'cmds'), R = ACTIONS.filter(a => ['cancel', 'cmds'].includes(a[0]));
    const l = mouse ? [cyc('mr', R), cyc('mx', A), cyc('m4', A), cyc('m5', A), cyc('mgrab', [['on', 'Yes'], ['off', 'No']]), cyc('wheel', WHEEL), cyc('wdir', WDIR), ...(set.wheel === 'near' ? [cyc('wu', A), cyc('wd', A)] : []), cyc('sl', A), cyc('sr', A), ...Object.keys(set).filter(isMore).map(b => cyc(b, A))]
      : BUTTONS.map(([b]) => cyc(b, A));
    return [...l, { t: 'As they were', ok: () => keepButtons(NORMAL, k) }, { t: 'Back', ok: () => { s.page = 'main'; s.at = 1; } }]; }
  return [{ t: 'Go on', ok: () => partShut(i) }, { t: 'My buttons', sub: d.name, ok: () => { s.page = 'buttons'; s.at = 0; } },
    { t: 'My settings', sub: 'Pointer speed, wheel, my color', ok: () => { s.page = 'mine'; s.at = 0; } }, { t: 'Commands', sub: 'Sell, repair, ally', ok: () => { s.page = 'cmds'; s.at = 0; } },
    ...(tfnOn() && game?.parts?.[i] ? [game.parts[i].auto ? { t: 'I play again', sub: 'The computer stops playing for me', ok: () => { game.parts[i].autoplay(false); partShut(i); } } : { t: 'The computer plays for me', sub: 'For a while (TFN mode); here again: I play again', ok: () => { game.parts[i].autoplay(true); partShut(i); } }] : []),
    ...(allHere() ? [{ t: 'Pause for everyone', sub: 'The game stands still on every part, until somebody goes on', ok: () => { partShut(i); menuOpen(); } }] : []),
    { t: 'Switch controller or mouse', sub: 'Or hand this part to somebody else: they press a button', ok: () => { if (!chose()) autoWho(n); askOne = i + 1; padWas = {}; for (const p of padsNow()) padWas[p.index] = true; miceAll(); s.page = 'ask'; s.at = 0; } },
    { t: 'Menu for everybody', sub: 'Save, exit, who plays where: it stops the game for all', ok: () => { partShut(i); menuOpen(); } }]; }
function partDraw(i) { const s = pm.get(i); if (!s) return; const rows = s.rows = partRows(i); s.at = Math.max(0, Math.min(rows.length - 1, s.at)); const n = nHere();
  const head = s.page === 'ask' ? 'Who plays here?' : s.page === 'buttons' ? 'My buttons' : s.page === 'mine' ? 'My settings' : s.page === 'cmds' ? 'Commands' : 'Player ' + (i + 1) + ' · ' + place(i + 1, n);
  const help = s.page === 'ask' ? 'Press A on the controller, or click with the mouse, that will play here. If it plays another part, the two swap.' : s.page === 'buttons' || s.page === 'mine' ? s.dev.name + ' · left and right change it' : s.page === 'cmds' ? 'The menu closes, then click where it should happen.' : 'Only ' + (s.dev.pointer ? 'this mouse and keyboard' : s.dev.name) + ' can work this menu. The others play on.';
  s.box.replaceChildren(el('b', { class: 'ph' }, head), el('small', { class: 'pn' }, help), ...rows.map((r, n) => { const b = el('button', { class: 'pr' + (n === s.at ? ' on' : ''), tabIndex: -1, onclick: e => { e.stopPropagation(); if (!pm.get(i)?.dev.pointer) return; s.at = n; partKey(i, r.turn ? 'right' : 'ok'); }, onmouseenter: () => { if (s.dev.pointer && s.at !== n) { s.at = n; partDraw(i); } } },
    r.turn ? el('span', {}, r.t) : el('span', {}, r.t, r.sub ? el('small', {}, r.sub) : ''), r.turn ? el('span', { class: 'pv' }, el('i', { onclick: e => { e.stopPropagation(); if (!s.dev.pointer) return; s.at = n; partKey(i, 'left'); } }, '◀'), ' ' + r.v + ' ', el('i', {}, '▶')) : ''); return b; }));
  s.box.classList.toggle('mine', !!s.dev.pointer); partPlace(i); }
function partTap(i, code) { partShut(i); const g = hs[i].game; if (!g) return; g.key(code, true); setTimeout(() => g.key(code, false), 70); }
// a color for this part from the next match on (two parts never the same); kept on this computer
function partColor(i, st) { const p = people[i]; if (!p) return; const taken = new Set(people.filter(q => q !== p).map(q => colorOf(q)[0])), all = COLORS.slice(1).map(c => c[0]); let x = all.indexOf(colorOf(p)[0]);
  for (let n = 0; n < all.length; n++) { x = (x + st + all.length) % all.length; if (!taken.has(all[x])) break; } p.color = all[x]; let cs = []; try { cs = JSON.parse(mem.get('colors', '[]')) || []; } catch { /* none */ } cs[i] = p.color; mem.set('colors', JSON.stringify(cs)); }
function partPlace(i) { const s = pm.get(i); if (!s) return; const c = hs[i].canvas, r = c.getBoundingClientRect(), pr = c.parentElement.getBoundingClientRect(), k = Math.min(r.width / c.width, r.height / c.height) || 1, w = c.width * k, h = c.height * k;
  Object.assign(s.box.style, { left: r.left - pr.left + (r.width - w) / 2 + 'px', top: r.top - pr.top + (r.height - h) / 2 + 'px', width: w + 'px', height: h + 'px', fontSize: Math.max(11, Math.min(18, w / 28, h / 15)) + 'px' }); s.box.classList.toggle('tight', h < 300 || w < 330); s.box.querySelector('.pr.on')?.scrollIntoView({ block: 'nearest' }); }
function partKey(i, k) { const s = pm.get(i); if (!s) return; const r = s.rows[s.at];
  if (k === 'up' || k === 'down') s.at = (s.at + (k === 'up' ? -1 : 1) + s.rows.length) % s.rows.length;
  else if ((k === 'left' || k === 'right') && r?.turn) r.turn(k === 'left' ? -1 : 1);
  else if (k === 'ok') { if (r?.turn) r.turn(1); else r?.ok?.(); }
  else if (k === 'back') { if (s.page === 'main') return partShut(i); if (s.page === 'ask') { askOne = 0; miceKeep(); } s.page = 'main'; s.at = 0; }
  if (pm.has(i)) partDraw(i); }
// that part's mouse of its own: moving up and down (or the wheel) picks, left click does, right click goes back, the side buttons change
function partMouse(i, o) { const s = pm.get(i), down = (o.b | 0) & ~s.was.b; s.was.b = o.b | 0; s.dy += (o.dy || 0) + (o.wy || 0) * 30; const st = Math.trunc(s.dy / 26); if (st) { s.dy -= st * 26; for (let n = 0; n < Math.abs(st); n++) partKey(i, st > 0 ? 'down' : 'up'); }
  if (down & 1) partKey(i, 'ok'); if (down & 2) partKey(i, 'back'); if (down & 8) partKey(i, 'left'); if (down & 16) partKey(i, 'right'); }
// that part's controller: d-pad or left stick, A, B; Start closes
setInterval(() => { for (const [i, s] of pm) { if (s.dev.pad == null) continue; const p = padsNow().find(q => q.index === s.dev.pad); if (!p) continue; const was = s.was['p' + p.index] ?? [], now = p.buttons.map(b => !!b?.pressed);
  const edge = n => now[n] && !was[n]; s.was['p' + p.index] = now; const ax = p.axes[0] ?? 0, ay = p.axes[1] ?? 0, t = performance.now(), dir = ay < -.6 ? 'up' : ay > .6 ? 'down' : ax < -.6 ? 'left' : ax > .6 ? 'right' : '';
  if (dir && (dir !== s.stick || t - s.stickAt > 260)) { s.stick = dir; s.stickAt = t; partKey(i, dir); } else if (!dir) s.stick = '';
  for (const [b, k] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [0, 'ok'], [1, 'back'], [9, 'back']]) if (edge(b)) { partKey(i, k); if (!pm.has(i)) break; } } }, 40);
// that part's keyboard (when it plays with this computer's mouse and keyboard)
addEventListener('keydown', e => { const i = [...pm.keys()].find(n => pm.get(n).dev.pointer); if (i == null) return; const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', ' ': 'ok', Escape: 'back' }[e.key]; if (!k) return; e.preventDefault(); e.stopPropagation(); partKey(i, k); }, true);
addEventListener('resize', () => { for (const i of pm.keys()) partPlace(i); });
hs.forEach((h, i) => { h.onMenu = () => (nHere() > 1 && game && !over ? partOpen(i) : menuOpen()); }); $('burger').onclick = e => { e.currentTarget.blur(); wake(); menuOpen(); }; $('burger').hidden = !NATIVE && !APP && !matchMedia('(pointer:coarse)').matches;
function ended(g, code, why = '') {
  if (game !== g) return; menuShut(); for (const h of hs) { h.held = null; h.game = null; } game = null; hush(); for (const x of g.parts || [g]) if (x && !x.over && x.m) x.quit(); note(''); $('game').hidden = true; $('ui').hidden = false; $('ui').style.display = ''; document.body.classList.remove('playing'); APP?.postMessage('menu'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (NATIVE?.keepAwake) NATIVE.keepAwake(false);
  const bad = code !== 0 ? 'The game stopped by itself. ' + (why || g.out.slice(-1)[0] || '') : ''; if (bad) console.warn(bad, g.out.slice(-20).join('\n'));
  if (g.net && link?.open) { if (link.isHost && !link.local) { link.shut = false; link.wait(); } me(); lobby(); if (bad) $('box').prepend(el('p', { class: 'bad', role: 'alert' }, bad)); } else home(bad);
}
document.addEventListener('visibilitychange', () => { if (!game) return; if (!game.net) game.pause(document.hidden); if (document.hidden && !game.net) hush(); else wake(); });
addEventListener('pagehide', () => link?.close());
// a controller on these screens
let held = true; const step = (d) => { const l = [...(over ? menuBox : $('box')).querySelectorAll('button:not(:disabled),select,input,a')], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length]?.focus(); };
setInterval(() => { if ((game && !over) || editing != null || asking) { held = true; return; } let up = 0, ok = false, b = false, side = 0, jump = null; for (const p of padsNow()) { const h = i => p.buttons[i]?.pressed, far = held ? .3 : .6; up += (h(12) || p.axes[1] < -far ? -1 : 0) + (h(13) || p.axes[1] > far ? 1 : 0); side += (h(14) ? -1 : 0) + (h(15) ? 1 : 0); ok ||= h(0); b ||= h(1) || (over && h(9)); for (const [i, n] of JUMP) if (h(i)) jump ??= (over ? menuBox : $('box')).querySelector(`[data-k="b-${n}"]`); }
  if (!up && !ok && !b && !side && !jump) { held = false; return; } if (held) return; held = true; padUsed = true; const a = document.activeElement; if (jump) { jump.focus(); jump.scrollIntoView({ block: 'nearest' }); } else if (up) step(up); else if (side && a?.tagName === 'SELECT') { a.selectedIndex = Math.max(0, Math.min(a.options.length - 1, a.selectedIndex + side)); a.dispatchEvent(new Event('change')); } else if (ok) { if (a?.tagName === 'BUTTON' || a?.tagName === 'A') a.click(); } else if (b) { if (over) menuShut(); else if (atlas) { atlas = false; screen?.(); } else home(); } }, 60);
window.avs = { get editor() { return editor; }, M, get game() { return game; }, get link() { return link; }, get people() { return people; }, files };
if (!self.crossOriginIsolated || !navigator.storage?.getDirectory) show(title('Red Alert'), el('p', { class: 'bad' }, 'This browser cannot run the game. Use a current Chrome, Edge, Firefox or Safari (iPhone and iPad: iOS 17 or newer).'), el('div', { class: 'row' }, el('button', { onclick: leaveApp }, 'Back to the games')));
else { home(); M.load().then(() => screen?.()); disc.postMessage({ cmd: 'look' }); if (TEST && Q.get('get')) getFiles(); if (Q.get('join')) { const t = setInterval(() => { if (files.st !== 'look') { clearInterval(t); together(); } }, 100); } }
