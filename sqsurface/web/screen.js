// The touchscreen: title bar plus one page per screen key.
// Page names and block order follow the SQ Reference Guide V1.6 (section 4.9); the drawing of each
// page is this app's own, limited to what the MixPad protocol exposes.
import { S, ui, on, fire, setUi, Scope, val, valOr, pmeta, has, send, setParam, toggle, nudge, fmt, toPos, fromPos, h, stripColor, layers, softkeys, saveCfg, online, PALETTE } from './core.js'; // prettier-ignore
import { pageRouting, routingTitle, routingHome } from './pages_routing.js';
import { pageMeters, metersTitle } from './pages_meters.js';
import { pageFx, openFxLibrary } from './pages_fx.js';
import { pageScenes } from './pages_scenes.js';
import { pageSetup } from './pages_setup.js';
import { pageUtility, utilityTitle } from './pages_utility.js';
import { pageIo, ioTitle } from './pages_io.js';

const TITLES = { processing: 'Processing', routing: 'Routing', meters: 'Meters', fx: 'FX', scenes: 'Scene Manager', setup: 'Setup', utility: 'Utility', io: 'I/O' };
const BLOCKS = { preamp: 'Preamp', hpf: 'Filter', gate: 'Gate', insert: 'Insert', peq: 'PEQ', comp: 'Compressor' };
const KIND_LABEL = { ip: 'Ip', st: 'St', fxr: 'FX Ret', grp: 'Grp', mix: 'Aux', lr: 'Main', fxs: 'FX Snd', mtx: 'Mtx', dca: 'DCA', mg: 'MGrp' };
const BAND_COLORS = { lf: '#e04fd0', lm: '#35c6d8', hm: '#2b7de0', hf: '#e03a2e' };

let scope = new Scope();
let body, toastEl, retitle = () => {};
const tab = { processing: 'preamp', procView: 'single', setup: 'connection', audio: 'pafl', surf: 'strips', sceneSel: 1, meters: 'in1', io: 'outputs', fx: 1 };

const note = (text) => h('p.note', {}, text);
/** Marks a control that is drawn like the desk's but does nothing yet: red * and a hover message. */
function ni(el) {
  el.classList.add('ni');
  el.title = 'Not yet implemented';
  el.append(h('sup.nistar', {}, '*'));
  return el;
}
const btn = (label, onclick, cls = '') => h('button.btn ' + cls, { type: 'button', onclick }, label);
/** Black or white text, whichever reads on the given '#rrggbb' background. */
const ink = (c) => (parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 140 ? '#1a1a1a' : '#fff');
const tint = (id) => ({ background: stripColor(id), color: ink(stripColor(id)) });
/** Dark-headed panel, as on the desk. */
const panel = (title, cls, ...kids) => h('div.pnl ' + (cls || ''), {}, title ? h('div.pnl-h', {}, title) : null, h('div.pnl-b', {}, ...kids));
/** Vertical tab strip on the left edge of a page. */
const sideTabs = (key, TABS) => h('div.sidetabs', {}, ...TABS.map(([id, label]) => h('button.stab' + (id === tab[key] ? '.active' : ''), { type: 'button', onclick: () => ((tab[key] = id), render()) }, label)));
const topTabs = (key, TABS) => h('div.tabs', {}, ...TABS.map(([id, label]) => h('button.tab' + (id === tab[key] ? '.active' : ''), { type: 'button', onclick: () => ((tab[key] = id), render()) }, label)));
/** Live text of one parameter. */
function live(s, k, f = (v) => fmt(s, k, v)) {
  const el = h('b');
  scope.bind(s, k, (v) => (el.textContent = f(v)));
  return el;
}

// ── parameter controls: value box (label above, black box, level bar) and on/off button ─────
function tile(s, k, label, cls = '') {
  const meta = pmeta(s, k);
  if (!meta) return null;
  const text = label ?? meta.label;
  const hint = meta.readback ? '' : 'The desk does not report this value on connect: shown as -- until it changes';
  if (meta.type === 'bool') {
    const el = h('button.sqb ' + cls, { type: 'button', title: hint, onclick: () => toggle(s, k) }, text);
    scope.bind(s, k, (v) => el.classList.toggle('on', !!v));
    return el;
  }
  const value = h('b'), bar = h('i'); // prettier-ignore
  const el = h('div.tile ' + cls, { title: hint }, h('span', {}, text), h('div.vb', {}, value, h('u', {}, bar)));
  scope.bind(s, k, (v) => {
    value.textContent = fmt(s, k, v);
    bar.style.width = (v === null ? 0 : toPos(meta, v) * 100) + '%';
  });
  const mark = () => el.classList.toggle('touch', ui.touch?.s === s && ui.touch?.k === k);
  scope.on('ui:touch', mark);
  mark();
  el.onclick = () => setUi('touch', { s, k });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    nudge(s, k, e.deltaY < 0 ? 1 : -1);
  }, { passive: false }); // prettier-ignore
  // Vertical drag on the box behaves like the touchscreen rotary.
  el.addEventListener('pointerdown', (e) => {
    const y0 = e.clientY, p0 = toPos(meta, valOr(s, k)); // prettier-ignore
    el.setPointerCapture(e.pointerId);
    const mv = (ev) => Math.abs(ev.clientY - y0) > 3 && setParam(s, k, fromPos(meta, p0 + (y0 - ev.clientY) / 220));
    const up = () => (el.removeEventListener('pointermove', mv), el.removeEventListener('pointerup', up));
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
  });
  return el;
}
const tiles = (s, keys) => h('div.tiles', {}, ...keys.map((k) => (Array.isArray(k) ? tile(s, k[0], k[1]) : tile(s, k))));
/** The round green "In" key of a processing block. */
/** Button that steps a parameter through a fixed list of wire codes (band shape, filter type). */
function cycleBtn(s, k, order, cls = '') {
  if (!pmeta(s, k)) return null;
  const el = h('button.sqb ' + cls, { type: 'button', onclick: (e) => { e.stopPropagation(); setParam(s, k, order[(order.indexOf(valOr(s, k)) + 1) % order.length]); } }); // prettier-ignore
  scope.bind(s, k, (v) => (el.textContent = fmt(s, k, v)));
  return el;
}
/** Two-state button whose caption names the current state (RMS / Peak). */
function flipBtn(s, k, onText, offText) {
  if (!pmeta(s, k)) return null;
  const el = h('button.sqb.on', { type: 'button', onclick: () => toggle(s, k) });
  scope.bind(s, k, (v) => (el.textContent = v === null ? '--' : v ? onText : offText));
  return el;
}
const inKey = (s, k) => (has(s, k) ? h('div.inkey', {}, h('span', {}, 'In'), tile(s, k, '', 'round')) : null);

// ── graphs ───────────────────────────────────────────────────────────────
const FS = 96000;
function biquad(type, f0, gainDb, bwOct) {
  const A = Math.pow(10, gainDb / 40), w0 = (2 * Math.PI * f0) / FS, cs = Math.cos(w0), sn = Math.sin(w0); // prettier-ignore
  let b0, b1, b2, a0, a1, a2;
  if (type === 'bell') {
    const alpha = sn * Math.sinh((Math.LN2 / 2) * bwOct * (w0 / sn));
    [b0, b1, b2, a0, a1, a2] = [1 + alpha * A, -2 * cs, 1 - alpha * A, 1 + alpha / A, -2 * cs, 1 - alpha / A];
  } else if (type === 'loshelf' || type === 'hishelf') {
    const alpha = (sn / 2) * Math.SQRT2, q = 2 * Math.sqrt(A) * alpha, sg = type === 'loshelf' ? 1 : -1; // prettier-ignore
    b0 = A * (A + 1 - sg * (A - 1) * cs + q);
    b1 = sg * 2 * A * (A - 1 - sg * (A + 1) * cs);
    b2 = A * (A + 1 - sg * (A - 1) * cs - q);
    a0 = A + 1 + sg * (A - 1) * cs + q;
    a1 = sg * -2 * (A - 1 + sg * (A + 1) * cs);
    a2 = A + 1 + sg * (A - 1) * cs - q;
  } else {
    const alpha = sn / Math.SQRT2, hp = type === 'hpf'; // 12 dB/oct Butterworth
    b1 = hp ? -(1 + cs) : 1 - cs;
    b0 = b2 = Math.abs(b1) / 2;
    [a0, a1, a2] = [1 + alpha, -2 * cs, 1 - alpha];
  }
  return (f) => {
    const w = (2 * Math.PI * f) / FS, c1 = Math.cos(w), c2 = Math.cos(2 * w), s1 = Math.sin(w), s2 = Math.sin(2 * w); // prettier-ignore
    const num = (b0 + b1 * c1 + b2 * c2) ** 2 + (b1 * s1 + b2 * s2) ** 2;
    const den = (a0 + a1 * c1 + a2 * c2) ** 2 + (a1 * s1 + a2 * s2) ** 2;
    return 10 * Math.log10(num / den);
  };
}

const FREQ_LINES = [20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 20000];
const FREQ_LABELS = { 50: '50', 100: '100', 200: '200', 500: '500', 1000: '1k', 2000: '2k', 5000: '5k', 10000: '10k' };
/** Frequency-response canvas in the desk's style: navy field, white grid, yellow response. */
function freqGraph(s, w, ht, { top, bottom, dbs, bands }) {
  const cv = h('canvas.graph', { width: w, height: ht });
  const X = (f) => (Math.log10(f / 20) / 3) * w, Y = (db) => ((top - db) / (top - bottom)) * ht; // prettier-ignore
  let raf = 0;
  const draw = () => {
    raf = 0;
    const g = cv.getContext('2d');
    g.fillStyle = '#16263a';
    g.fillRect(0, 0, w, ht);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1;
    g.font = 'bold 10px sans-serif';
    for (const f of FREQ_LINES) { g.beginPath(); g.moveTo(X(f), 0); g.lineTo(X(f), ht); g.stroke(); } // prettier-ignore
    for (const db of dbs) { g.beginPath(); g.moveTo(0, Y(db)); g.lineTo(w, Y(db)); g.stroke(); } // prettier-ignore
    const curve = (fn) => {
      const pts = [];
      for (let x = 0; x <= w; x += 2) pts.push([x, Y(Math.max(bottom - 6, fn(20 * Math.pow(1000, x / w))))]);
      return pts;
    };
    const fill = (pts, color, toY) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, toY);
      for (const [x, y] of pts) g.lineTo(x, y);
      g.lineTo(w, toY);
      g.fill();
    };
    const stages = [];
    const hpfOn = has(s, 'hpf.on') && val(s, 'hpf.on');
    if (hpfOn) {
      const fc = valOr(s, 'hpf.freq'), n = (S.meta.hpfSlopes[valOr(s, 'hpf.slope')] ?? 12) / 6; // prettier-ignore
      const hp = (f) => -10 * Math.log10(1 + Math.pow(fc / f, 2 * n));
      stages.push(hp);
      // Green area: what the filter removes.
      g.fillStyle = '#3fbf2f';
      g.beginPath();
      g.moveTo(0, ht);
      for (const [x, y] of curve(hp)) if (x <= X(fc)) g.lineTo(x, Math.min(y, ht));
      g.lineTo(X(fc), ht);
      g.fill();
    }
    if (bands) {
      const on = val(s, 'peq.on');
      g.globalAlpha = on ? 0.6 : 0.25;
      for (const b of ['lf', 'lm', 'hm', 'hf']) {
        const shape = valOr(s, `peq.${b}.shape`), f0 = valOr(s, `peq.${b}.freq`), gain = valOr(s, `peq.${b}.gain`); // prettier-ignore
        const bw = S.meta.peqWidths[valOr(s, `peq.${b}.width`)]?.[1] ?? 1; // wire step -> octaves
        const st = shape === 11 ? biquad('hpf', f0, 0, 1) : shape === 10 ? biquad('lpf', f0, 0, 1) : shape === 6 ? biquad('loshelf', f0, gain, 1) : shape === 7 ? biquad('hishelf', f0, gain, 1) : biquad('bell', f0, gain, bw);
        stages.push(st);
        fill(curve(st), BAND_COLORS[b], Y(0));
      }
      g.globalAlpha = 1;
      for (const b of ['lf', 'lm', 'hm', 'hf']) {
        const f0 = valOr(s, `peq.${b}.freq`), gain = valOr(s, `peq.${b}.shape`) >= 10 ? 0 : valOr(s, `peq.${b}.gain`); // prettier-ignore
        g.strokeStyle = BAND_COLORS[b];
        g.lineWidth = b === ui.band ? 3 : 1.5;
        g.strokeRect(X(f0) - 5, Y(gain) - 5, 10, 10);
      }
    }
    g.fillStyle = '#fff';
    for (const [f, t] of Object.entries(FREQ_LABELS)) g.fillText(t, X(+f) - 8, ht - 4);
    for (const db of dbs) g.fillText(db, 4, Y(db) + 4);
    g.strokeStyle = '#ffe600';
    g.lineWidth = 2.5;
    g.beginPath();
    curve((f) => stages.reduce((a, st) => a + st(f), 0)).forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const kick = () => (raf ||= requestAnimationFrame(draw));
  for (const k of Object.keys(S.meta.kinds[S.strips[s].kind])) if (k.startsWith('peq.') || k.startsWith('hpf.')) scope.bind(s, k, kick);
  scope.on('ui:band', kick);
  return cv;
}

/** Output level of a gate or compressor for one input level (dB), without make-up gain. */
function prXfer(s, kind, db) {
  const thr = valOr(s, kind + '.thr');
  if (kind === 'comp') return db > thr ? thr + (db - thr) / (S.meta.compRatios[valOr(s, 'comp.ratio')] ?? 1e6) : db;
  return db < thr ? db - valOr(s, 'gate.depth') : db;
}

/** Transfer curve of the gate or compressor: input level across, output level up (Reference Guide 7.4, 7.8). */
function dynGraph(s, kind, w = 250, ht = 200) {
  const cv = h('canvas.graph', { width: w, height: ht });
  const lo = -72, hi = 12, P = (db) => ((db - lo) / (hi - lo)) * cv.width, Q = (db) => cv.height - ((db - lo) / (hi - lo)) * cv.height; // prettier-ignore
  const draw = () => {
    const g = cv.getContext('2d');
    g.fillStyle = '#16263a';
    g.fillRect(0, 0, cv.width, cv.height);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.fillStyle = '#fff';
    g.font = 'bold 10px sans-serif';
    g.lineWidth = 1;
    for (const db of [-60, -40, -20, 0]) {
      g.beginPath(); g.moveTo(P(db), 0); g.lineTo(P(db), cv.height); g.moveTo(0, Q(db)); g.lineTo(cv.width, Q(db)); g.stroke(); // prettier-ignore
      g.fillText(db, P(db) + 3, cv.height - 4);
      g.fillText(db, 3, Q(db) - 3);
    }
    const line = (gain, color, width) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      for (let db = lo; db <= hi; db += 1) {
        const out = Math.max(lo, prXfer(s, kind, db) + gain);
        db === lo ? g.moveTo(P(db), Q(out)) : g.lineTo(P(db), Q(out));
      }
      g.stroke();
    };
    // Compressor: grey line = curve before make-up gain, as on the desk.
    const gain = kind === 'comp' ? valOr(s, 'comp.gain') : 0;
    if (gain) line(0, '#9fb0c4', 1.2);
    line(gain, val(s, kind + '.on') ? '#ffe600' : '#c9d3da', 2.5);
  };
  for (const k of Object.keys(S.meta.kinds[S.strips[s].kind])) if (k.startsWith(kind + '.')) scope.bind(s, k, draw);
  return cv;
}

// ── pages ────────────────────────────────────────────────────────────────
function nameEditor(s) {
  const input = h('input', { maxlength: 6, value: S.names[s] ?? '', size: 8 });
  const apply = () => send({ t: 'name', s, v: input.value });
  input.addEventListener('keydown', (e) => e.key === 'Enter' && apply());
  const swatches = Object.entries(PALETTE).map(([name, rgb]) =>
    h('button.swatch', { type: 'button', title: name, style: { background: rgb ?? '#16181b' }, onclick: () => send({ t: 'color', s, v: rgb }) }));
  return [h('div.row', {}, input, btn('Apply', apply)), h('div.row', {}, ...swatches)];
}

const sourceOf = (s) => S.patch?.in?.[s] ?? '';

// -- Processing screen helpers (Reference Guide V1.6 chapter 7; class prefix pr-) --
const PR_MIX = ['grp', 'mix', 'lr', 'mtx']; // mix channels: Mix Ext In, Insert, GEQ, PEQ, Compressor
const PR_DB = ['Pk', '+10', '0', '-10', '-20', '-30', '-40', '-50', '-60', '-72'];
const PR_LVL = ['Pk', '+10', '0', '-10', '-20', '-30', '-40'];
const PR_GEQ = ['31', '40', '50', '63', '80', '100', '125', '160', '200', '250', '315', '400', '500', '630', '800', '1k', '1k25', '1k6', '2k', '2k5', '3k15', '4k', '5k', '6k3', '8k', '10k', '12k5', '16k'];
// Source Select list (7.1). Only the four socket types can be patched over the protocol.
const PR_SRC = [['none', 'Unassigned'], ['local', 'Local Socket'], ['slink', 'SLink Socket'], ['usb', 'USB Port'], ['ioport', 'IO Port'], ['siggen', 'Signal Generator']];
const PR_SRC_CODE = { Local: 'local', SLink: 'slink', USB: 'usb', 'I/O Port': 'ioport' };
// Library per screen (table in 11.5). Factory items are the ones the guide names; user items are not readable.
const PR_LIB = {
  preamp: ['Preamp Model', ['No Model', 'Tube Stage']],
  gate: ['Gate', []],
  geq: ['GEQ', ['Constant-Q', 'Proportional-Q', 'Hybrid GEQ', 'Digi GEQ']],
  peq: ['PEQ', []],
  comp: ['Compressor', ['Ducker Mode', 'Opto', '16T', '16VU', 'Peak Limiter 76', 'Mighty', 'OptTronik', 'Bus']],
};
const prIsMix = (s) => PR_MIX.includes(S.strips[s]?.kind);
const prIsIn = (s) => ['ip', 'st'].includes(S.strips[s]?.kind);
/** Which library the Library key opens for the current view, or null when it would not light. */
function prLibFor(s, view) {
  if (view === 'bank') return prIsIn(s) ? ['Input Channel', []] : prIsMix(s) ? ['Mix Channel', []] : null;
  if (view === 'preamp' && !prIsIn(s)) return null;
  return PR_LIB[view] ?? null;
}

/** Navy selection box with white frame (source type, socket, side chain source...). */
const prBox = (text, cls = '', onclick = null) => h('button.vbtn.pr-box ' + cls, { type: 'button', onclick }, text);
/** Value box drawn like a parameter tile, for values the protocol does not expose. */
const prStatic = (label, text, cls = '') => h('div.tile.pr-static ' + cls, {}, h('span', {}, label), h('div.vb', {}, h('b', {}, text), h('u', {}, h('i'))));
/** Replaces the text of a tile's value box with the desk's own wording. */
function prRetext(el, s, k, f, alsoSys = null) {
  if (!el) return el;
  const b = el.querySelector('.vb b');
  const paint = () => val(s, k) !== null && (b.textContent = f(val(s, k)));
  scope.bind(s, k, paint);
  if (alsoSys && has('sys', alsoSys)) scope.bind('sys', alsoSys, paint);
  return el;
}
/** Channel delay value in the unit chosen in Surface Prefs. Metres and feet depend on a temperature
 *  setting that is not decoded, so those two fall back to milliseconds. */
const prDelayTile = (s) => prRetext(tile(s, 'delay.time', ''), s, 'delay.time', (v) => (val('sys', 'surf.delayunits') === 3 ? Math.round(v * 96) + ' S' : v.toFixed(2) + ' ms'), 'surf.delayunits');
const prRound = (label, cls = '') => h('div.inkey', {}, h('span', {}, label), h('span.sqb.round ' + cls));
const prScale = (labels, cls = '') => h('div.pr-scale ' + cls, {}, ...labels.map((t) => h('span', {}, t)));
/** Vertical meter bar. `get` returns dB; cls 'gr' fills from the top (gain reduction). */
function prMeter(get, lo, hi, cls = '') {
  const fill = h('i');
  scope.on('meters', () => {
    const db = get();
    fill.style.height = (db === undefined || db === null ? 0 : Math.max(0, Math.min(1, (db - lo) / (hi - lo))) * 100) + '%';
  });
  return h('div.pr-meter ' + cls, {}, fill);
}
const prLevel = (s, lo = -40) => prMeter(() => S.meters.v?.[s], lo, 20);
/** Gain reduction meter 0..-30 dB: red while the block is in, white when out (7.4, 7.8). */
function prGr(s, kind) {
  const el = prMeter(() => S.meters.gr?.[s]?.[kind === 'comp' ? 1 : 0], 0, 30, 'gr');
  scope.bind(s, kind + '.on', (v) => el.classList.toggle('out', !v));
  return el;
}
/** Histogram: the last 12 seconds of gain reduction, moving right to left. */
function prHisto(s, kind) {
  const W = 300, H = 60, SPAN = 12000, idx = kind === 'comp' ? 1 : 0;
  const cv = h('canvas.pr-histo', { width: W, height: H });
  const buf = ((tab.prHist ??= {})[s + kind] ??= []);
  const draw = () => {
    const now = Date.now(), g = cv.getContext('2d'); // prettier-ignore
    while (buf.length && now - buf[0][0] > SPAN) buf.shift();
    g.fillStyle = '#16263a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = val(s, kind + '.on') ? '#b3323a' : '#aab4bd';
    g.beginPath();
    g.moveTo(W, 0);
    let x = W;
    for (let i = buf.length - 1; i >= 0; i--) {
      x = W - ((now - buf[i][0]) / SPAN) * W;
      g.lineTo(x, Math.min(H, (buf[i][1] / 30) * H));
    }
    g.lineTo(x, 0);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.fillStyle = '#fff';
    g.font = 'bold 9px sans-serif';
    g.lineWidth = 1;
    for (const db of [10, 20]) {
      g.beginPath(); g.moveTo(0, (db / 30) * H); g.lineTo(W, (db / 30) * H); g.stroke(); // prettier-ignore
      g.fillText('-' + db, 3, (db / 30) * H - 2);
    }
  };
  scope.on('meters', () => {
    const now = Date.now(), last = buf.length ? buf[buf.length - 1][0] : now; // prettier-ignore
    if (now - last > 1500) buf.push([last + 1, 0], [now - 1, 0]); // the screen was away: no data for that stretch
    buf.push([now, S.meters.gr?.[s]?.[idx] ?? 0]);
    draw();
  });
  draw();
  return cv;
}
/** Small line icons: PEQ band modes and side chain filter types. */
function prIcon(type, color = '#fff') {
  const cv = h('canvas.pr-icon', { width: 26, height: 16 });
  const LINES = {
    loshelf: [[[2, 3], [9, 3], [14, 8], [24, 8]], [[2, 13], [9, 13], [14, 8]]],
    hishelf: [[[24, 3], [17, 3], [12, 8], [2, 8]], [[24, 13], [17, 13], [12, 8]]],
    bell: [[[2, 8], [9, 8], [13, 3], [17, 8], [24, 8]], [[9, 8], [13, 13], [17, 8]]],
    hpf: [[[2, 13], [10, 4], [24, 4]]],
    lpf: [[[24, 13], [16, 4], [2, 4]]],
    bpf: [[[2, 13], [9, 4], [17, 4], [24, 13]]],
  };
  const g = cv.getContext('2d');
  g.strokeStyle = color;
  g.lineWidth = 1.6;
  for (const line of LINES[type] ?? []) {
    g.beginPath();
    line.forEach(([x, y], n) => (n ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  return cv;
}
/** Thumbnail of the gate / compressor curve for the channel overview column. */
function prThumb(s, kind) {
  const W = 54, H = 24, cv = h('canvas.pr-thumb', { width: W, height: H });
  const lo = -72, hi = 12, P = (db) => ((db - lo) / (hi - lo)) * W, Q = (db) => H - ((db - lo) / (hi - lo)) * H; // prettier-ignore
  const draw = () => {
    const g = cv.getContext('2d');
    g.fillStyle = '#16263a';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = val(s, kind + '.on') ? '#ffe600' : '#e8eef2';
    g.lineWidth = 1.5;
    g.beginPath();
    for (let db = lo; db <= hi; db += 2) {
      const out = Math.max(lo, prXfer(s, kind, db));
      db === lo ? g.moveTo(P(db), Q(out)) : g.lineTo(P(db), Q(out));
    }
    g.stroke();
  };
  for (const k of ['on', 'thr', kind === 'comp' ? 'ratio' : 'depth']) scope.bind(s, `${kind}.${k}`, draw);
  return cv;
}
/** Pop-up over the page, with the desk's X at the top right (4.3). */
function prPop(title, cls, ...kids) {
  const close = () => ((tab.prPop = null), render());
  return h('div.pr-pop', { onclick: (e) => e.target === e.currentTarget && close() },
    h('div.pr-popbox ' + cls, {}, h('div.pr-poph', {}, h('span', {}, title), h('button.pr-x', { type: 'button', title: 'Close', onclick: close }, 'X')), ...kids)); // prettier-ignore
}
/** Library pop-up (7.1 DEEP Preamp picture, 11.5): list, Factory / User, Recall, Store New, Overwrite, Delete. */
function prLibPop(lib) {
  const [name, factory] = lib;
  tab.prLibTab ??= 'factory';
  const items = tab.prLibTab === 'factory' ? factory : [];
  const sel = items.includes(tab.prLibSel) ? tab.prLibSel : null;
  const pickTab = (id) => () => ((tab.prLibTab = id), render());
  const act = (label) => ni(h('button.sqb.pr-libact', { type: 'button' }, label));
  return prPop(name + ' Library', 'pr-lib',
    h('div.pr-libname', {}, h('span', {}, 'Name:'), ni(h('div.vbtn.pr-libfield', {}, sel ?? ''))),
    h('div.pr-libbody', {},
      h('div.pr-liblist', {}, ...items.map((it) => h('button.pr-libitem' + (it === sel ? '.on' : ''), { type: 'button', onclick: () => ((tab.prLibSel = it), render()) }, it))),
      h('div.pr-libside', {},
        h('div.pr-libtabs', {}, h('button.stab' + (tab.prLibTab === 'factory' ? '.active' : ''), { type: 'button', onclick: pickTab('factory') }, 'Factory'), h('button.stab' + (tab.prLibTab === 'user' ? '.active' : ''), { type: 'button', onclick: pickTab('user') }, 'User')),
        act('Recall'), act('Store New'), act('Overwrite'), act('Delete')))); // prettier-ignore
}
/** "Enter Channel name:" keyboard pop-up with the colour button (4.3). */
function prNamePop(s) {
  if (tab.prKb?.s !== s) tab.prKb = { s, text: S.names[s] ?? '', caps: false, num: false, col: false };
  const st = tab.prKb;
  const close = () => ((tab.prPop = null), (tab.prKb = null), render());
  const input = h('input.pr-kbname', { maxlength: 6, value: st.text, style: tint(s), oninput: (e) => (st.text = e.target.value) });
  const apply = () => (send({ t: 'name', s, v: st.text }), close());
  input.addEventListener('keydown', (e) => e.key === 'Enter' && apply());
  const type = (c) => () => {
    st.text = c === '\b' ? st.text.slice(0, -1) : (st.text + c).slice(0, 6);
    input.value = st.text;
  };
  const key = (c) => h('button.pr-key', { type: 'button', onclick: type(st.caps ? c.toUpperCase() : c) }, st.caps ? c.toUpperCase() : c);
  const flip = (k) => () => ((st[k] = !st[k]), render());
  const rows = [st.num ? '1234567890' : 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((r) => [...r].map(key));
  const swatches = Object.entries(PALETTE).map(([name, rgb]) =>
    h('button.swatch', { type: 'button', title: name, style: { background: rgb ?? '#16181b' }, onclick: () => send({ t: 'color', s, v: rgb }) }));
  return prPop('Enter Channel name:', 'pr-kb',
    input,
    h('div.pr-krow', {}, ...rows[0]),
    h('div.pr-krow', {}, ...rows[1]),
    h('div.pr-krow', {}, h('button.pr-key.wide' + (st.caps ? '.on' : ''), { type: 'button', title: 'Shift', onclick: flip('caps') }, '^'), ...rows[2], h('button.pr-key.wide', { type: 'button', title: 'Backspace', onclick: type('\b') }, '<')),
    st.col ? h('div.pr-krow', {}, ...swatches) : null,
    h('div.pr-krow', {}, h('button.pr-key.fn', { type: 'button', onclick: close }, 'Cancel'), h('button.pr-key.wide' + (st.num ? '.on' : ''), { type: 'button', onclick: flip('num') }, '123'),
      h('button.pr-key.space', { type: 'button', onclick: type(' ') }, '\u2423'), h('button.pr-key.wide.pr-colkey' + (st.col ? '.on' : ''), { type: 'button', title: 'Choose channel colour', onclick: flip('col') }),
      h('button.pr-key.fn', { type: 'button', onclick: apply }, 'Apply'))); // prettier-ignore
}

/** Current source of an input channel as { src, socket, type, num } from the desk's input patch. */
function prSource(s) {
  const m = sourceOf(s).match(/^(.*?)\s*([\d/]+)$/);
  const src = m ? PR_SRC_CODE[m[1]] ?? 'none' : 'none';
  return { src, num: m && src !== 'none' ? m[2] : '', socket: m ? parseInt(m[2], 10) || 1 : 1 };
}
const prSrcLabel = (src) => PR_SRC.find(([id]) => id === src)?.[1] ?? 'Unassigned';

/** Preamp screen: input channels (7.1) and Mix Ext In of mix channels (7.2). */
function prPreamp(s) {
  const mix = !prIsIn(s), stereo = S.strips[s].kind === 'st'; // prettier-ignore
  const cur = prSource(s);
  const pend = tab.prSrc?.s === s ? tab.prSrc : null;
  const shown = pend ?? cur;
  scope.on('patch', () => ui.page === 'processing' && render());
  const stage = (socket) => ((tab.prSrc = { s, src: shown.src, socket: Math.max(1, Math.min(128, socket)) }), render());
  // Socket number: wheel or vertical drag steps through the sockets, then Apply patches it.
  const sock = prBox(shown.src === 'none' ? '' : pend ? String(pend.socket) : cur.num, 'pr-sock' + (pend ? ' pend' : ''));
  if (shown.src !== 'none') {
    sock.addEventListener('wheel', (e) => (e.preventDefault(), stage(shown.socket + (e.deltaY < 0 ? 1 : -1))), { passive: false });
    sock.addEventListener('pointerdown', (e) => {
      const y0 = e.clientY;
      sock.setPointerCapture(e.pointerId);
      sock.addEventListener('pointerup', (ev) => Math.abs(ev.clientY - y0) > 6 && stage(shown.socket + Math.round((y0 - ev.clientY) / 12)), { once: true });
    });
    sock.title = 'Scroll or drag to change the socket, then Apply';
  }
  const apply = () => {
    send({ t: 'patchIn', src: pend.src, socket: pend.socket, s });
    fire('toast', 'Input patch sent');
    tab.prSrc = null;
    render();
  };
  const srcSel = panel('Source Select', 'pr-srcsel', h('div.row.pr-nowrap', {},
    prBox(prSrcLabel(shown.src), 'pr-type' + (pend ? ' pend' : ''), () => ((tab.prPop = 'src'), render())),
    sock)); // prettier-ignore
  const okBox = h('div.pnl.pr-confirm', {},
    h('button.sqb' + (pend ? '.go' : '.off'), { type: 'button', onclick: () => pend && apply() }, 'Apply'),
    h('button.sqb' + (pend ? '' : '.off'), { type: 'button', onclick: () => pend && ((tab.prSrc = null), render()) }, 'Cancel'));
  // 48V, Pad and Gain exist only when the source is a socket with a preamp.
  const noPre = mix || !['local', 'slink'].includes(cur.src) || !has(s, 'gain');
  const hold = (el) => h('div.inkey', {}, h('span', {}, '(Hold)'), el);
  const socket = panel('Socket Preamp', 'pr-socket', h('div.row.spread' + (noPre ? '.pr-dim' : ''), {},
    ...(mix ? [ni(hold(h('span.sqb.red', {}, '48V'))), ni(h('span.sqb', {}, 'Pad')), ni(prStatic('Gain', ''))] : [hold(tile(s, 'phantom', '48V', 'red')), tile(s, 'pad', 'Pad'), tile(s, 'gain', 'Gain')]))); // prettier-ignore
  const image = stereo ? panel('Stereo Image', 'pr-sub', h('span.pr-lbl', {}, 'Mode'), ni(prBox('L / R')), ni(prStatic('Width', 'Stereo'))) : null;
  const delay = has(s, 'delay.time') ? panel('Delay', 'pr-sub', prDelayTile(s), inKey(s, 'delay.on')) : null;
  const trim = mix && !has(s, 'trim')
    ? panel('Trim', 'pr-sub', ni(h('div.inkey', {}, h('span', {}, 'Polarity'), h('span.sqb.pr-blank'))), ni(prStatic('Trim', '0.0 dB')))
    : panel('Trim', 'pr-sub', h('div.inkey', {}, h('span', {}, 'Polarity'), tile(s, 'polarity', '', 'pr-blank')), tile(s, 'trim', 'Trim'));
  const model = mix
    ? h('div.pnl.pr-model', {}, h('p', {}, 'Mix External Input'), h('p', {}, 'Add signal from a single', h('br'), 'mono or stereo input source', h('br'), 'to the mix at unity gain'))
    : h('div.pnl.pr-model', {}, ni(h('p', {}, 'Press Library to load', h('br'), 'Preamp Model')));
  return h('div.proc.pr-pre', {},
    h('div.pr-prel', {},
      h('div.pr-prerow', {}, srcSel, okBox),
      h('div.pr-prerow.grow', {},
        h('div.col.grow', {}, socket, h('div.pr-prerow.grow.pr-end', {}, image, delay, trim)),
        h('div.pr-mcol', {}, prLevel(s), prScale(PR_LVL)))),
    model); // prettier-ignore
}

/** Source type list of Source Select (7.1). */
function prSrcPop(s) {
  const cur = tab.prSrc?.s === s ? tab.prSrc : prSource(s);
  const choose = (id) => () => {
    tab.prSrc = { s, src: id, socket: cur.socket || 1 };
    tab.prPop = null;
    render();
  };
  return prPop('Source Select', 'pr-srcpop', ...PR_SRC.map(([id, label]) => {
    const live = id in { none: 1, local: 1, slink: 1, usb: 1, ioport: 1 };
    const el = h('button.pr-libitem' + (id === cur.src ? '.on' : ''), { type: 'button', onclick: live ? choose(id) : null }, label);
    return live ? el : ni(el);
  })); // prettier-ignore
}

/** HPF screen, titled "Filter" on the desk (7.3). */
function prFilter(s) {
  const slope = prRetext(tile(s, 'hpf.slope', '', 'wide'), s, 'hpf.slope', (v) => (S.meta.hpfSlopes[v] ?? '?') + 'dB Butterworth');
  return h('div.proc', {}, freqGraph(s, 648, 206, { top: 3, bottom: -24, dbs: [0, -6, -12, -20] }),
    h('div.row.ctl.pr-filter', {}, h('span.grow'), panel('Freq', '', tile(s, 'hpf.freq', '')), h('span.grow'), panel('Slope', '', slope), h('span.grow'), h('span.grow'), inKey(s, 'hpf.on'))); // prettier-ignore
}

/** Gate (7.4) and Compressor (7.8) screens: side chain, parameters and graph, histogram. */
function prDyn(s, kind) {
  const comp = kind === 'comp';
  let type, freq, fin;
  if (comp) {
    // Filter type button: HPF / BPF / LPF, the dot row shows which one is active.
    const order = S.meta.scFilterOrder, dots = order.map(() => h('i')), name = h('span'), pic = h('span.pr-scpic'); // prettier-ignore
    type = h('button.pr-sctype', { type: 'button', onclick: () => setParam(s, 'comp.sc.type', order[(order.indexOf(valOr(s, 'comp.sc.type')) + 1) % order.length]) }, name, pic, h('div.pr-dots', {}, ...dots));
    scope.bind(s, 'comp.sc.type', (v) => {
      const code = v ?? pmeta(s, 'comp.sc.type').def;
      name.textContent = fmt(s, 'comp.sc.type', code);
      pic.replaceChildren(prIcon((S.meta.scFilters[code] ?? 'HPF').toLowerCase()));
      dots.forEach((d, n) => d.classList.toggle('on', order[n] === code));
    });
    freq = tile(s, 'comp.sc.freq', '');
    fin = h('div.inkey', {}, h('span', {}, 'Filter In'), tile(s, 'comp.sc.on', '', 'round'));
  } else {
    type = ni(h('div.pr-sctype', {}, h('span', {}, 'HPF'), h('span.pr-scpic', {}, prIcon('hpf')), h('div.pr-dots', {}, h('i.on'), h('i'), h('i'))));
    freq = ni(prStatic('', '50.0Hz'));
    fin = ni(prRound('Filter In'));
  }
  const side = panel('Side Chain', 'pr-sc', ni(prBox('Self Keyed', 'pr-key2')), type, freq, fin);
  let top, right;
  if (comp) {
    const rms = h('button.pr-det', { type: 'button', title: 'Compressor mode', onclick: () => toggle(s, 'comp.rms') }, h('span', {}, 'RMS'), h('span', {}, 'Peak'));
    scope.bind(s, 'comp.rms', (v) => (rms.firstChild.classList.toggle('on', v !== false), rms.lastChild.classList.toggle('on', v === false)));
    top = [rms, tile(s, 'comp.attack', 'Attack'), tile(s, 'comp.release', 'Release')];
    right = [h('div.inkey', {}, h('span', {}, 'Soft Knee'), tile(s, 'comp.knee', '', 'pr-blank')), tile(s, 'comp.ratio', 'Ratio'), tile(s, 'comp.thr', 'Threshold'), tile(s, 'comp.gain', 'Gain')];
  } else {
    top = [tile(s, 'gate.attack', 'Attack'), tile(s, 'gate.hold', 'Hold'), tile(s, 'gate.release', 'Release')];
    right = [tile(s, 'gate.thr', 'Threshold'), tile(s, 'gate.depth', 'Depth')];
  }
  const main = h('div.pnl.pr-dynmain', {},
    h('div.pr-dyncol', {},
      h('div.pr-dyntop', {}, ...top),
      h('div.pr-gcell', {}, prScale(PR_DB), ni(h('div.pr-meter', { title: 'Side chain input level' }, h('i'))), dynGraph(s, kind, 300, 184), prGr(s, kind), h('div.pr-grlbl', {}, h('span', {}, '0'), h('span', {}, '-30')), prLevel(s, -72), prScale(PR_DB))),
    h('div.pr-dynright', {}, ...right)); // prettier-ignore
  const par = comp ? h('div.pnl.pr-par', {}, tile(s, 'comp.par.on', 'Parallel Path', 'pr-parbtn'), h('div.row.pr-nowrap', {}, tile(s, 'comp.par.dry', 'Dry'), tile(s, 'comp.par.wet', 'Wet'))) : null;
  return h('div.proc.pr-dyn', {},
    h('div.pr-dynrow.grow', {}, side, main),
    h('div.pr-dynrow.pr-dynbot', {}, par, h('div.pnl.pr-histop.grow', {}, prHisto(s, kind)), h('div.pnl.pr-inp', {}, inKey(s, kind + '.on')))); // prettier-ignore
}

/** Insert screen (7.5). Only the In switch is exposed by the protocol. */
function prInsert(s) {
  const st = S.strips[s], ip = st.kind === 'ip', stereo = st.kind === 'st'; // prettier-ignore
  const cell = (below) => h('div.pr-icell', {}, h('small', {}, ''), h('div.row.pr-nowrap', {}, ni(prBox('Unassigned', 'pr-type')), ni(prBox('', 'pr-sock'))), h('small', {}, below));
  const send_ = stereo ? [cell(''), cell('')] : [cell(ip ? `Ip Insert Send, ${st.index}` : '')];
  return h('div.proc.pr-ins', {},
    h('div.pr-dynrow.grow', {},
      h('div.col.grow', {}, panel('Send', 'pr-isend grow', h('div.pr-icells', {}, ...send_)), panel('Return', 'pr-isend grow', h('div.pr-icells', {}, cell(ip ? `Insert RTN for Ip ${st.index}` : '')))),
      h('div.pnl.pr-istat')),
    h('div.pnl.pr-ibot', {},
      h('div.pr-ibotl', {},
        h('div.row.pr-nowrap', {}, h('span', {}, 'Operating Level:'), ni(prBox('Digital', 'pr-type'))),
        h('div.row.pr-nowrap.pr-ibtns', {}, ni(h('button.sqb', { type: 'button' }, 'Unassign')), ni(h('button.sqb.off', { type: 'button' }, 'Apply')), ni(h('button.sqb.off', { type: 'button' }, 'Cancel')))),
      inKey(s, 'insert.on'))); // prettier-ignore
}

/** RTA SETTINGS strip shared by the GEQ (7.6, 9.2) and PEQ (9.2) screens. Not exposed by the protocol. */
function prRta(peq) {
  // Dial: drag up / down. The desk shows no value for these, only the pointer.
  const dial = (label, lo, hi, extra = null, k = null) => {
    const knob = h('i.pr-knob');
    const el = h('div.pr-rdial', {}, h('span', {}, label), knob, h('div.pr-lohi', {}, h('small', {}, lo), h('small', {}, hi)), extra);
    const meta = k && pmeta('sys', k);
    if (!meta) return ni(el);
    scope.bind('sys', k, (v) => (knob.style.transform = `rotate(${(toPos(meta, v ?? meta.def) - 0.5) * 270}deg)`));
    let y0 = 0, p0 = 0; // prettier-ignore
    const move = (e) => setParam('sys', k, fromPos(meta, Math.max(0, Math.min(1, p0 + (y0 - e.clientY) / 120))));
    knob.style.touchAction = 'none';
    knob.onpointerdown = (e) => (knob.setPointerCapture(e.pointerId), (y0 = e.clientY), (p0 = toPos(meta, valOr('sys', k))), (knob.onpointermove = move));
    knob.onpointerup = knob.onpointercancel = () => (knob.onpointermove = null);
    return el;
  };
  const sw = (...opts) => h('div.pr-sw', {}, h('i'), h('div.pr-lohi', {}, ...opts.map((t) => h('small', {}, t))));
  // Max / Off / Peak slider: tap to step through the three positions.
  const mode = () => {
    if (!pmeta('sys', 'rta.mode')) return sw('Max', 'Off', 'Peak');
    const bar = h('i'), el = h('div.pr-sw', { title: 'Tap to change', onclick: () => setParam('sys', 'rta.mode', ((valOr('sys', 'rta.mode') ?? 0) + 1) % 3) }, bar, h('div.pr-lohi', {}, ...['Max', 'Off', 'Peak'].map((t) => h('small', {}, t)))); // prettier-ignore
    scope.bind('sys', 'rta.mode', (v) => { const a = ((v ?? 2) * 100) / 3; bar.style.background = `linear-gradient(90deg, #0c1826 ${a}%, #fff ${a}%, #fff ${a + 33.4}%, #0c1826 ${a + 33.4}%)`; }); // prettier-ignore
    return el;
  };
  const lf = () => {
    const el = h('button.sqb.pr-lf', { type: 'button' }, 'LF', h('br'), 'Damping');
    if (!pmeta('sys', 'rta.lf')) return ni(el);
    el.onclick = () => toggle('sys', 'rta.lf');
    scope.bind('sys', 'rta.lf', (v) => el.classList.toggle('on', !!v));
    return el;
  };
  return h('div.pnl.pr-rta.grow', {},
    h('div.pr-rtah', {}, 'RTA SETTINGS'),
    dial('Average', 'Slow', 'Fast', peq ? ni(sw('Bar', 'Line')) : null, 'rta.avg'),
    dial('Max / Peak', 'Slow', 'Fast', mode(), 'rta.peak'),
    h('div.col', {}, dial('Trim', 'Lo', 'Hi', null, 'rta.trim'), peq ? dial('Opacity', 'Lo', 'Hi') : null),
    lf(),
    h('div.pr-rsrc', {}, h('span', {}, 'Source'), cycleBtn('sys', 'rta.source', [1, 2], 'vsel pr-rsel') ?? ni(prBox('Selected Channel', 'pr-type')), ni(h('button.sqb.on', { type: 'button' }, 'Follow This Device'))),
    h('div.pr-rsrc', {}, h('span', {}, 'RTA'), ni(h('button.sqb.on', { type: 'button' }, 'On')))); // prettier-ignore
}

/** GEQ screen of mix channels (7.6): 28 bands, +/-12 dB. Drawn flat: the protocol has no GEQ parameters. */
function prGeq(s) {
  // One fader per band: drag to set (0.5 dB steps), double tap for 0 dB.
  const band = (f, i) => {
    const k = 'geq.' + (i + 1);
    const knob = h('b'), slot = h('div.pr-gslot', {}, knob); // prettier-ignore
    const el = h('div.pr-gf', {}, slot, h('span', {}, f));
    if (!has(s, k)) return ni(el);
    scope.bind(s, k, (v) => ((knob.style.top = 100 - (((v ?? 0) + 12) / 24) * 100 + '%'), (el.title = `${f} Hz: ${fmt(s, k, v)}`)));
    const move = (e) => {
      const r = slot.getBoundingClientRect();
      setParam(s, k, Math.max(-12, Math.min(12, Math.round((((r.bottom - e.clientY) / r.height) * 24 - 12) * 2) / 2)));
    };
    el.style.touchAction = 'none';
    el.onpointerdown = (e) => (el.setPointerCapture(e.pointerId), move(e), (el.onpointermove = move));
    el.onpointerup = el.onpointercancel = () => (el.onpointermove = null);
    el.ondblclick = () => setParam(s, k, 0);
    return el;
  };
  return h('div.proc.pr-geq', {},
    h('div.pnl.pr-geqmain.grow', {},
      h('div.pr-geqh', {}, 'Constant-Q'),
      h('div.pr-geqb', {},
        prScale(['+12', '+6', '0', '-6', '-12'], 'pr-geqscale'),
        h('div.pr-gbands', {}, ...PR_GEQ.map(band)),
        h('div.pr-mcol', {}, prLevel(s), prScale(PR_LVL)))),
    h('div.pr-dynrow.pr-geqbot', {}, prRta(false), h('div.pnl.pr-inp', {}, inKey(s, 'geq.on') ?? ni(prRound('In'))))); // prettier-ignore
}

/** PEQ screen (7.7) with its RTA settings view (9.2). */
function prPeq(s) {
  const MODES = { lf: [[6, 'loshelf'], [0, 'bell'], [11, 'hpf']], hf: [[7, 'hishelf'], [0, 'bell'], [10, 'lpf']] }; // Shelf, Bell, filter
  const modes = (b) => {
    const k = `peq.${b}.shape`;
    if (!MODES[b] || !has(s, k)) return null;
    const btns = MODES[b].map(([code, icon]) => [code, h('button.pr-shape', { type: 'button', title: S.meta.peqShapes[code] ?? '', onclick: (e) => (e.stopPropagation(), setUi('band', b), setParam(s, k, code)) }, prIcon(icon))]);
    scope.bind(s, k, (v) => btns.forEach(([code, el]) => el.classList.toggle('on', (v ?? pmeta(s, k).def) === code)));
    return h('div.pr-shapes', {}, ...btns.map(([, el]) => el));
  };
  const band = (b) => {
    const width = prRetext(tile(s, `peq.${b}.width`, ''), s, `peq.${b}.width`, (v) => S.meta.peqWidths[v]?.[0] ?? '?');
    const el = h('div.band.pr-band' + (b === ui.band ? '.active' : ''), { onclick: () => setUi('band', b) }, h('h4', {}, b.toUpperCase()),
      h('div.pr-bandb', {}, b === 'lf' ? modes(b) : null, h('div.pr-btiles', {}, width, tile(s, `peq.${b}.freq`, ''), tile(s, `peq.${b}.gain`, '')), b === 'hf' ? modes(b) : null)); // prettier-ignore
    el.style.setProperty('--bc', BAND_COLORS[b]);
    return el;
  };
  scope.on('ui:band', () => tab.processing === 'peq' && ui.page === 'processing' && render());
  const flip = () => ((tab.prRta = !tab.prRta), render());
  return h('div.proc.pr-peq', {},
    h('div.pr-dynrow', {}, freqGraph(s, 606, 166, { top: 15, bottom: -15, dbs: [12, 6, 0, -6, -12], bands: true }), h('div.pr-mcol', {}, prLevel(s), prScale(PR_LVL))),
    h('div.pr-dynrow.grow', {},
      tab.prRta ? prRta(true) : h('div.bands', {}, ...['lf', 'lm', 'hm', 'hf'].map(band)),
      h('div.pr-peqr', {}, h('button.sqb.pr-rtabtn', { type: 'button', title: tab.prRta ? 'Return to the PEQ settings' : 'RTA settings', onclick: flip }, tab.prRta ? 'PEQ' : 'RTA'), inKey(s, 'peq.on')))); // prettier-ignore
}

/** Channel overview column: name, source and gain, then one block per processing stage in signal
 *  order (chapter 7). onPick gets 'name', 'sel' or a block id. */
function chanCol(s, active, onPick) {
  const pick = (id) => (e) => (e.stopPropagation(), onPick(id));
  const st = S.strips[s], kind = st.kind; // prettier-ignore
  const blk = (id, onKey, ...kids) => {
    const el = h('div.cblk.pr-blk' + (active === id ? '.active' : ''), { onclick: pick(id) }, ...kids);
    if (onKey && has(s, onKey)) scope.bind(s, onKey, (v) => el.classList.toggle('in', !!v));
    return el;
  };
  const gap = () => h('div.pr-gap');
  const kids = [h('div.cname', { style: tint(s), title: 'Touch to rename and change colour', onclick: pick('name') }, S.names[s] ?? s)];
  if (kind === 'dca') {
    // DCA: list of up to 28 members, then '...' (chapter 7).
    const bit = 1 << (st.index - 1);
    const members = Object.keys(S.groups).filter((id) => S.groups[id]?.[0] & bit && S.strips[id]);
    kids.push(h('div.pr-members', {}, ...members.slice(0, 28).map((id) => h('span', {}, S.names[id] ?? id)), members.length > 28 ? h('span', {}, '...') : null));
  } else if (prIsIn(s)) {
    const knob = h('i.cknob');
    scope.bind(s, 'gain', (v) => (knob.style.transform = `rotate(${toPos(pmeta(s, 'gain'), v ?? 0) * 270 - 135}deg)`));
    const v48 = h('em.pr-48', {}, '48V');
    scope.bind(s, 'phantom', (v) => v48.classList.toggle('on', !!v));
    kids.push(h('div.cpre' + (active === 'preamp' ? '.active' : ''), { onclick: pick('preamp') }, h('small', {}, sourceOf(s) || 'Unassigned'),
      h('div', {}, knob, live(s, 'gain', (v) => (v === null ? '--' : Math.round(v))), h('small', {}, 'dB'), prLevel(s)), v48)); // prettier-ignore
    kids.push(blk('hpf', 'hpf.on', h('span', {}, 'HPF'), live(s, 'hpf.freq', (v) => fmt(s, 'hpf.freq', v).replace(' ', ''))));
    kids.push(blk('gate', 'gate.on', h('div.pr-trow', {}, prThumb(s, 'gate'), prGr(s, 'gate'))));
  } else if (prIsMix(s)) {
    kids.push(h('div.cpre.pr-ext' + (active === 'preamp' ? '.active' : ''), { onclick: pick('preamp') }, h('small', {}, 'Mix Ext In'), ni(h('small', {}, 'Unassigned'))), gap(), gap());
  } else if (kind === 'fxr') kids.push(h('div.cpre.pr-ext'), gap(), gap(), gap());
  if (prIsIn(s) || prIsMix(s)) {
    const led = h('i.pr-led');
    scope.bind(s, 'insert.on', (v) => led.classList.toggle('on', !!v));
    kids.push(blk('insert', 'insert.on', h('div.pr-trow', {}, 'Insert', led)));
  }
  if (prIsMix(s)) kids.push(blk('geq', null, h('span', {}, 'GEQ'), h('i.pr-geqicon')));
  if (prIsIn(s) || prIsMix(s) || kind === 'fxr') kids.push(blk('peq', 'peq.on', h('span', {}, 'PEQ'), h('i.eqicon')));
  if (prIsIn(s) || prIsMix(s)) {
    kids.push(blk('comp', 'comp.on', h('div.pr-trow', {}, h('div.pr-cthumb', {}, prThumb(s, 'comp'), live(s, 'comp.rms', (v) => (v === false ? 'Peak' : 'RMS'))), prGr(s, 'comp'))));
  }
  if (['ip', 'st', 'fxr'].includes(kind) && has(s, 'pan')) {
    const dot = h('i');
    scope.bind(s, 'pan', (v) => (dot.style.left = ((v ?? 0) + 100) / 2 + '%'));
    kids.push(h('div.cpan', {}, h('span', {}, kind === 'ip' ? 'Pan' : 'Bal'), h('div.panarc', {}, dot), h('small', {}, 'MainLR')));
  }
  return h('div.chancol.pr-col' + (active === 'sel' ? '.pr-sel' : ''), { onclick: pick('sel') }, ...kids);
}

/** Processing blocks of a channel in signal order. Inputs: 7.1-7.8. Mix channels (Group, Aux, Main,
 *  Matrix): Mix Ext In preamp, Insert, GEQ, PEQ, Compressor. FX returns: PEQ only (spec sheet).
 *  FX sends, DCAs and mute groups have no processing. */
function procBlocks(s) {
  BLOCKS.geq ??= 'GEQ';
  if (prIsIn(s)) return ['preamp', 'hpf', 'gate', 'insert', 'peq', 'comp'];
  if (prIsMix(s)) return ['preamp', 'insert', 'geq', 'peq', 'comp'];
  return S.strips[s]?.kind === 'fxr' ? ['peq'] : [];
}

function pageProcessing() {
  const s = ui.sel;
  const blocks = procBlocks(s);
  const bankView = tab.procView === 'bank' || !blocks.length;
  if (!bankView && !blocks.includes(tab.processing)) tab.processing = blocks[0];
  const view = bankView ? 'bank' : tab.processing;
  const lib = prLibFor(s, view);
  // The Library key (surface) opens the library of the screen in view: fire('library') toggles it.
  scope.on('library', () => ((tab.prPop = tab.prPop === 'lib' ? null : lib ? 'lib' : null), render()));
  if (tab.prPop === 'lib' && !lib) tab.prPop = null;
  if (tab.prPop === 'src' && view !== 'preamp') tab.prPop = null;
  const pop = tab.prPop === 'lib' ? prLibPop(lib) : tab.prPop === 'name' ? prNamePop(s) : tab.prPop === 'src' ? prSrcPop(s) : null;
  const libKey = lib ? h('button.pr-libkey', { type: 'button', title: 'Library', onclick: () => ((tab.prPop = 'lib'), render()) }, 'Library') : null;
  const select = (id) => (ui.sel === id ? render() : setUi('sel', id));
  if (bankView) {
    // Bank view: every strip of the current layer, eight in view, drag left / right for the rest.
    const layer = layers()[ui.layer] ?? [];
    const bank = h('div.bank.pr-bank', { onscroll: () => (tab.prBankX = bank.scrollLeft) }, ...layer.map((id) => (id && S.strips[id]
      ? chanCol(id, id === s ? 'sel' : '', (what) => {
        if (what === 'name') tab.prPop = 'name';
        else if (what !== 'sel' && procBlocks(id).includes(what)) { tab.processing = what; tab.procView = 'single'; }
        select(id);
      })
      : h('div.chancol.empty')))); // prettier-ignore
    const at = layer.indexOf(s), key = ui.layer + '|' + s; // prettier-ignore
    requestAnimationFrame(() => {
      // Keep the scroll position, but bring a newly selected strip into view.
      const col = bank.children[at];
      let x = tab.prBankX ?? 0;
      if (col && tab.prBankKey !== key && (col.offsetLeft < x || col.offsetLeft + col.offsetWidth > x + bank.clientWidth)) x = at < 8 ? 0 : bank.scrollWidth;
      tab.prBankKey = key;
      bank.scrollLeft = x;
    });
    return [h('div.single.pr-root', {}, bank, libKey, pop)];
  }
  const col = chanCol(s, tab.processing, (what) => {
    if (what === 'name') tab.prPop = 'name';
    else if (what === tab.processing) tab.procView = 'bank'; // touching the active block returns to the bank view
    else if (blocks.includes(what)) tab.processing = what;
    render();
  });
  if (tab.processing !== 'peq') tab.prRta = false;
  const main = { preamp: prPreamp, hpf: prFilter, gate: (x) => prDyn(x, 'gate'), insert: prInsert, geq: prGeq, peq: prPeq, comp: (x) => prDyn(x, 'comp') }[tab.processing](s);
  return [h('div.single.pr-root', {}, col, main, libKey, pop)];
}





function stripSelect(value, onchange, { empty = true, kinds = null } = {}) {
  const sel = h('select', { onchange: (e) => onchange(e.target.value || null) });
  if (empty) sel.append(h('option', { value: '' }, '-'));
  for (const st of S.meta.strips) {
    if (st.kind === 'mg' || st.kind === 'sys' || (kinds && !kinds.includes(st.kind))) continue;
    sel.append(h('option', { value: st.id, selected: st.id === value }, `${st.label}${S.names[st.id] && S.names[st.id] !== st.label ? ' ' + S.names[st.id] : ''}`));
  }
  return sel;
}




const PAGES = { processing: pageProcessing, routing: pageRouting, meters: pageMeters, fx: pageFx, scenes: pageScenes, setup: pageSetup, utility: pageUtility, io: pageIo };

function render() {
  if (!S.meta || !body) return;
  scope.dispose();
  scope = new Scope();
  if (!S.strips[ui.sel]) ui.sel = 'ip1';
  body.className = 'scr-body page-' + ui.page;
  body.replaceChildren(...PAGES[ui.page]().flat().filter(Boolean));
  retitle();
}

export function buildScreen(host) {
  const tSel = h('div.t-sel'), tPage = h('div.t-page'), tCur = h('div.t-scene'), tNext = h('div.t-scene'), tConn = h('div.t-conn'), tMix = h('div.t-mix'); // prettier-ignore
  body = h('div.scr-body');
  toastEl = h('div.toast');
  host.append(h('div.titlebar', {}, tSel, tPage, tCur, tNext, tConn, tMix), body, toastEl);
  const two = (el, a, b) => el.replaceChildren(h('small', {}, a), h('b', {}, b));
  const title = () => {
    if (!S.meta) return;
    const single = ui.page === 'processing' && tab.procView === 'single' && procBlocks(ui.sel).length;
    // Channel tab only on the pages that work on the selected channel, as on the desk.
    const chan = ui.page === 'processing' || ui.page === 'routing';
    two(tSel, chan ? KIND_LABEL[S.strips[ui.sel]?.kind] ?? '' : '', chan ? S.names[ui.sel] ?? ui.sel : '');
    Object.assign(tSel.style, chan ? tint(ui.sel) : { background: '#e9e4cb', color: '#333' });
    // Sub-page name, as the desk shows it.
    const SUB = { routing: routingTitle, meters: metersTitle, utility: utilityTitle, io: ioTitle };
    tPage.textContent = single ? BLOCKS[tab.processing] : SUB[ui.page]?.() || TITLES[ui.page];
    const cur = S.sceneCurrent, nxt = S.sceneSelected; // prettier-ignore
    two(tCur, 'Current:', cur ? S.scenes[cur - 1] ?? `Scene ${cur}` : 'No Scene');
    two(tNext, 'Next:', nxt ? S.scenes[nxt - 1] ?? `Scene ${nxt}` : '--');
    tConn.textContent = S.conn.mode === 'dummy' ? 'DUMMY' : S.conn.mode === 'desk' ? S.conn.host : 'OFFLINE';
    tConn.className = 't-conn ' + S.conn.status;
    // Selected mix, in that mix's own colour.
    const mixId = ui.mix === 'lr' ? 'lr' : ui.mix.startsWith('mix') ? ui.mix : 'fxs' + ui.mix.slice(2);
    two(tMix, KIND_LABEL[S.strips[mixId]?.kind] ?? '', ui.mix === 'lr' && S.names.lr === 'LR' ? 'MainLR' : S.names[mixId] ?? mixId);
    Object.assign(tMix.style, tint(mixId));
  };
  retitle = title;
  for (const t of ['hello', 'snap', 'ui', 'name', 'scenes', 'conn', 'cfg']) on(t, title);
  for (const t of ['hello', 'snap', 'ui:page']) on(t, render);
  on('ui:sel', () => ['processing', 'routing'].includes(ui.page) && render());
  on('ui:layer', () => ui.page === 'processing' && tab.procView === 'bank' && render());
  on('cfg', () => ui.page === 'processing' && tab.procView === 'bank' && render());
  on('conn', () => ui.page === 'meters' && render());
  // Surface keys: Library opens the library of the page in view; a screen key pressed again goes
  // back to that page's top level (bank view), as on the desk.
  on('library', () => ui.page === 'fx' && openFxLibrary());
  on('pagehome', (id) => {
    if (id === 'routing') routingHome();
    else if (id === 'processing' && tab.procView !== 'bank') ((tab.procView = 'bank'), render());
  });
  let timer = 0;
  on('toast', (text) => {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => toastEl.classList.remove('show'), 2500);
  });
  on('link', (up) => !up && fire('toast', 'Lost the link to the sqsurface server, retrying'));
  // First run with nothing configured: land on the connection page.
  on('snap', () => {
    if (S.conn.mode === 'off' && ui.page !== 'setup') {
      tab.setup = 'connection';
      setUi('page', 'setup');
    }
  });
}
export { online };

// Shared with the per-screen page modules (pages_*.js). `scope` is replaced on every render: always
// read it through this live binding, never cache it.
export { scope, tab, render, note, ni, btn, ink, tint, panel, sideTabs, topTabs, live, tile, tiles, cycleBtn, flipBtn, inKey, stripSelect, nameEditor, sourceOf, KIND_LABEL };
