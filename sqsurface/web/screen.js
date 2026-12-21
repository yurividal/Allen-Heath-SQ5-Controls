// The touchscreen: title bar plus one page per screen key.
// Page names and block order follow the SQ Reference Guide V1.6 (section 4.9); the drawing of each
// page is this app's own, limited to what the MixPad protocol exposes.
import { S, ui, on, fire, setUi, Scope, val, valOr, pmeta, has, send, setParam, toggle, nudge, fmt, toPos, fromPos, h, stripColor, layers, softkeys, saveCfg, online, PALETTE } from './core.js'; // prettier-ignore

const TITLES = { processing: 'Processing', routing: 'Routing', meters: 'Meters', fx: 'FX', scenes: 'Scene Manager', setup: 'Setup', utility: 'Utility', io: 'I/O' };
const BLOCKS = { preamp: 'Preamp', hpf: 'Filter', gate: 'Gate', insert: 'Insert', peq: 'PEQ', comp: 'Compressor' };
const KIND_LABEL = { ip: 'Ip', st: 'St', fxr: 'FX Ret', grp: 'Grp', mix: 'Aux', lr: 'Main', fxs: 'FX Snd', mtx: 'Mtx', dca: 'DCA', mg: 'MGrp' };
const BAND_COLORS = { lf: '#e04fd0', lm: '#35c6d8', hm: '#2b7de0', hf: '#e03a2e' };

let scope = new Scope();
let body, toastEl, retitle = () => {};
const tab = { processing: 'preamp', procView: 'single', setup: 'connection', sceneSel: 1, meters: 'in1', io: 'outputs', fx: 1 };

const note = (text) => h('p.note', {}, text);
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

function dynGraph(s, kind) {
  const cv = h('canvas.graph', { width: 250, height: 200 });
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
    const thr = valOr(s, kind + '.thr');
    g.strokeStyle = val(s, kind + '.on') ? '#ffe600' : '#c9d3da';
    g.lineWidth = 2.5;
    g.beginPath();
    for (let db = lo; db <= hi; db += 1) {
      let out = db;
      if (kind === 'comp' && db > thr) out = thr + (db - thr) / (S.meta.compRatios[valOr(s, 'comp.ratio')] ?? 1e6);
      if (kind === 'gate' && db < thr) out = db - valOr(s, 'gate.depth');
      db === lo ? g.moveTo(P(db), Q(Math.max(lo, out))) : g.lineTo(P(db), Q(Math.max(lo, out)));
    }
    g.stroke();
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
/** Channel overview column: name, source, gain, then one button per processing block. */
function chanCol(s, active, onPick) {
  const pick = (id) => () => onPick(id);
  const blk = (id, onKey, ...kids) => {
    const el = h('div.cblk' + (active === id ? '.active' : ''), { onclick: pick(id) }, ...kids);
    if (has(s, onKey)) scope.bind(s, onKey, (v) => el.classList.toggle('in', !!v));
    return el;
  };
  const kids = [h('div.cname', { style: tint(s), title: 'Show the whole bank', onclick: pick('bank') }, S.names[s] ?? s)];
  if (has(s, 'gain')) {
    const knob = h('i.cknob');
    scope.bind(s, 'gain', (v) => (knob.style.transform = `rotate(${toPos(pmeta(s, 'gain'), v ?? 0) * 270 - 135}deg)`));
    kids.push(h('div.cpre' + (active === 'preamp' ? '.active' : ''), { onclick: pick('preamp') }, h('small', {}, sourceOf(s)), h('div', {}, knob, live(s, 'gain', (v) => (v === null ? '--' : Math.round(v))), h('small', {}, 'dB'))));
  } else if (has(s, 'trim')) kids.push(blk('preamp', 'delay.on', h('span', {}, 'Trim'), live(s, 'trim')));
  if (has(s, 'hpf.on')) kids.push(blk('hpf', 'hpf.on', h('span', {}, 'HPF'), live(s, 'hpf.freq', (v) => fmt(s, 'hpf.freq', v).replace(' ', ''))));
  if (has(s, 'gate.on')) kids.push(blk('gate', 'gate.on', h('span', {}, 'Gate'), live(s, 'gate.thr')));
  if (has(s, 'insert.on')) kids.push(blk('insert', 'insert.on', h('span', {}, 'Insert')));
  if (has(s, 'peq.on')) kids.push(blk('peq', 'peq.on', h('span', {}, 'PEQ'), h('i.eqicon')));
  if (has(s, 'comp.on')) kids.push(blk('comp', 'comp.on', h('span', {}, 'Comp'), live(s, 'comp.ratio')));
  if (has(s, 'pan')) {
    const dot = h('i');
    scope.bind(s, 'pan', (v) => (dot.style.left = ((v ?? 0) + 100) / 2 + '%'));
    kids.push(h('div.cpan', {}, h('span', {}, 'Pan'), h('div.panarc', {}, dot), h('small', {}, 'MainLR')));
  }
  return h('div.chancol', {}, ...kids);
}

function procBlocks(s) {
  return [['preamp', ['gain', 'trim', 'delay.time']], ['hpf', ['hpf.on']], ['gate', ['gate.on']], ['insert', ['insert.on']], ['peq', ['peq.on']], ['comp', ['comp.on']]]
    .filter(([, keys]) => keys.some((k) => has(s, k))).map(([id]) => id); // prettier-ignore
}

function pageProcessing() {
  const s = ui.sel;
  const blocks = procBlocks(s);
  if (tab.procView === 'bank' || !blocks.length) {
    // The eight strips of the current layer around the selected one, as on the desk's bank view.
    const layer = layers()[ui.layer] ?? [];
    const at = Math.max(0, layer.indexOf(s));
    const ids = layer.slice(at < 8 ? 0 : 8, at < 8 ? 8 : 16);
    return [h('div.bank', {}, ...ids.map((id) => (id && S.strips[id]
      ? chanCol(id, id === s ? 'sel' : '', (blkId) => { if (blkId !== 'bank') { tab.processing = blkId; tab.procView = 'single'; } ui.sel === id ? render() : setUi('sel', id); })
      : h('div.chancol.empty'))))]; // prettier-ignore
  }
  if (!blocks.includes(tab.processing)) tab.processing = blocks[0];
  const col = chanCol(s, tab.processing, (id) => { id === 'bank' ? (tab.procView = 'bank') : (tab.processing = id); render(); }); // prettier-ignore
  let main;
  switch (tab.processing) {
    case 'preamp':
      main = h('div.proc.pre', {},
        h('div.col', {},
          has(s, 'gain') ? panel('Source Select', '', h('div.row', {}, h('div.vbtn', {}, sourceOf(s).replace(/ \d+$/, '') || 'Unassigned'), h('div.vbtn', {}, sourceOf(s).match(/\d+$/)?.[0] ?? '-'))) : null,
          has(s, 'gain') ? panel('Socket Preamp', '', h('div.row', {}, tile(s, 'phantom', '48V', 'red'), tile(s, 'pad', 'Pad'), tile(s, 'gain', 'Gain'))) : null,
          h('div.row.top', {}, has(s, 'delay.time') ? panel('Delay', '', tile(s, 'delay.time', ''), inKey(s, 'delay.on')) : null,
            has(s, 'trim') ? panel('Trim', '', tile(s, 'polarity', 'Polarity'), tile(s, 'trim', 'Trim')) : null)),
        panel('Name / Colour', 'grow', ...nameEditor(s), has(s, 'gain') ? note('Gain and 48V act on the socket this channel is patched to, local or stage box.') : null)); // prettier-ignore
      break;
    case 'hpf':
      main = h('div.proc', {}, freqGraph(s, 630, 210, { top: 3, bottom: -24, dbs: [0, -6, -12, -20] }),
        h('div.row.ctl', {}, panel('Freq', '', tile(s, 'hpf.freq', '')), panel('Slope', '', tile(s, 'hpf.slope', '', 'wide')), h('span.grow'), inKey(s, 'hpf.on')));
      break;
    case 'gate':
      main = h('div.proc.dyn', {}, dynGraph(s, 'gate'),
        h('div.col', {}, h('div.row', {}, tile(s, 'gate.attack', 'Attack'), tile(s, 'gate.hold', 'Hold'), tile(s, 'gate.release', 'Release')),
          h('div.row', {}, tile(s, 'gate.thr', 'Threshold'), tile(s, 'gate.depth', 'Depth')), inKey(s, 'gate.on')));
      break;
    case 'insert':
      main = h('div.proc', {}, panel('Insert', '', inKey(s, 'insert.on'), note('The insert only passes audio when its send and return are patched on the desk.')));
      break;
    case 'peq': {
      const band = (b) => h('div.band' + (b === ui.band ? '.active' : ''), { style: { '--bc': BAND_COLORS[b] }, onclick: () => setUi('band', b) }, h('h4', {}, b.toUpperCase()),
        tile(s, `peq.${b}.width`, ''), tile(s, `peq.${b}.freq`, ''), tile(s, `peq.${b}.gain`, ''), cycleBtn(s, `peq.${b}.shape`, S.meta.peqShapeOrder[b] ?? [0])); // prettier-ignore
      main = h('div.proc', {}, freqGraph(s, 630, 176, { top: 15, bottom: -15, dbs: [12, 6, 0, -6, -12], bands: true }),
        h('div.row.ctl', {}, h('div.bands', {}, ...['lf', 'lm', 'hm', 'hf'].map(band)), inKey(s, 'peq.on')));
      scope.on('ui:band', () => tab.processing === 'peq' && ui.page === 'processing' && render());
      break;
    }
    case 'comp':
      // Same grouping as the desk's Compressor screen: side chain and parallel path on the left,
      // curve in the middle, detector / timing / ratio / threshold / gain on the right.
      main = h('div.proc.dyn', {},
        h('div.col.sc', {},
          panel('Side Chain', '', cycleBtn(s, 'comp.sc.type', S.meta.scFilterOrder), tile(s, 'comp.sc.freq', ''), tile(s, 'comp.sc.on', 'Filter In')),
          panel('Parallel Path', '', tile(s, 'comp.par.on', 'On'), h('div.row', {}, tile(s, 'comp.par.dry', 'Dry'), tile(s, 'comp.par.wet', 'Wet')))),
        dynGraph(s, 'comp'),
        h('div.col', {},
          h('div.row', {}, flipBtn(s, 'comp.rms', 'RMS', 'Peak'), tile(s, 'comp.knee', 'Soft Knee')),
          h('div.row', {}, tile(s, 'comp.attack', 'Attack'), tile(s, 'comp.release', 'Release')),
          h('div.row', {}, tile(s, 'comp.ratio', 'Ratio'), tile(s, 'comp.thr', 'Threshold')),
          h('div.row', {}, tile(s, 'comp.gain', 'Gain'), inKey(s, 'comp.on')))); // prettier-ignore
      break;
  }
  return [h('div.single', {}, col, main)];
}

function pageRouting() {
  const s = ui.sel;
  const head = (id, text) => h('div.rhead' + (ui.mix === id ? '.active' : ''), { title: 'Sends on faders for this mix', onclick: () => setUi('mix', id) }, text);
  const cols = [h('div.rcol', {}, head('lr', 'MainLR'), tile(s, 'lron', 'On'), tile(s, 'mute', 'Mute'), tile(s, 'pan', 'Pan'), tile(s, 'level', 'Level'))];
  if (has(s, 'send.1')) {
    for (let n = 1; n <= 12; n++) cols.push(h('div.rcol', {}, head('mix' + n, S.names['mix' + n] ?? 'Aux' + n), tile(s, 'sendon.' + n, 'On'), tile(s, 'send.' + n, 'Level')));
    for (let n = 1; n <= 4; n++) if (has(s, 'fxsend.' + n)) cols.push(h('div.rcol', {}, head('fx' + n, S.names['fxs' + n] ?? 'FX' + n), tile(s, 'fxsendon.' + n, 'On'), tile(s, 'fxsend.' + n, 'Level')));
  }
  scope.on('ui:mix', () => ui.page === 'routing' && render());
  const grp = (title, kids) => h('div.rgrp', {}, h('div.pnl-h', {}, title), h('div.rgrid', {}, ...kids));
  const left = h('div.chancol.rleft', {}, h('div.cname', { style: tint(s) }, S.names[s] ?? s),
    grp('Mute Groups', Array.from({ length: 8 }, (_, i) => tile(`mg${i + 1}`, 'on', String(i + 1), 'mini'))),
    grp('DCA Mutes', Array.from({ length: 8 }, (_, i) => tile(`dca${i + 1}`, 'mute', String(i + 1), 'mini'))));
  const dcas = h('div.dcarow', {}, ...Array.from({ length: 8 }, (_, i) => tile(`dca${i + 1}`, 'level', S.names[`dca${i + 1}`] ?? `DCA${i + 1}`)));
  return [h('div.single', {}, left, h('div.col.grow', {}, h('div.rcols', {}, ...cols), panel('DCA Levels', '', dcas)))];
}

function pageMeters() {
  const ids = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
  const SETS = { in1: [ids('ip', 1, 16), ids('ip', 17, 32)], in2: [ids('ip', 33, 48)], mix: [[...ids('mix', 1, 12), 'lr'], [...ids('fxs', 1, 4), ...ids('fxr', 1, 4)]] };
  const bars = [];
  const bar = (id) => {
    const fill = h('i');
    const el = h('div.mcol', {}, h('div.mtrack', {}, fill), h('span', {}, S.names[id] ?? id));
    bars.push([id, fill]);
    return el;
  };
  const scale = () => h('div.mscale', {}, ...['Pk', '+10', '0', '-10', '-20', '-30', '-40'].map((t) => h('span', {}, t)));
  scope.on('meters', () => {
    for (const [id, fill] of bars) {
      const db = S.meters.v[id];
      fill.style.height = (db === undefined ? 0 : Math.max(0, Math.min(1, (db + 40) / 58)) * 100) + '%';
    }
  });
  return [h('div.single', {}, sideTabs('meters', [['in1', 'Input Meters 1-32'], ['in2', 'Input Meters 33-48'], ['mix', 'Mix / FX Meters']]),
    h('div.col.grow', {}, ...SETS[tab.meters].map((row) => h('div.mrow', {}, scale(), ...row.map(bar), scale())),
      S.conn.meters ? null : note('No meter data is arriving from the desk. A firewall on this computer may be blocking it (UDP from the desk).')))]; // prettier-ignore
}

function pageFx() {
  const n = tab.fx, snd = 'fxs' + n, rtn = 'fxr' + n; // prettier-ignore
  const strip = (id) => panel(S.names[id] ?? id, 'fxstrip', h('div.row', {}, tile(id, 'pafl', 'PAFL'), tile(id, 'mute', 'Mute'), tile(id, 'level', 'Level')));
  return [h('div.single', {}, sideTabs('fx', [1, 2, 3, 4].map((i) => [i, `FX ${i}`])),
    h('div.col.grow', {}, h('div.fxunit', {}, h('div.pnl-h', {}, `FX Unit ${n}`), h('p', {}, 'FX engine type and parameters are not available over this protocol. Use the console for those; the send and return below are live.')),
      h('div.row.top', {}, strip(snd), panel('FX Unit Output', '', tile(rtn, 'peq.on', 'PEQ')), strip(rtn))))]; // prettier-ignore
}

function pageScenes() {
  const list = h('div.scenelist');
  const nameIn = h('input.scname', { maxlength: 16, placeholder: 'Scene name' });
  const paint = () => {
    list.replaceChildren(...S.scenes.map((name, i) => {
      const n = i + 1;
      const cls = (name !== null ? '.stored' : '') + (n === tab.sceneSel ? '.sel' : '') + (n === S.sceneCurrent ? '.cur' : '');
      return h('div.scene' + cls, { onclick: () => { tab.sceneSel = n; nameIn.value = S.scenes[i] ?? ''; send({ t: 'scene', op: 'select', n }); paint(); } },
        h('span', {}, `${n}) ${name ?? ''}`), name !== null ? h('em', {}, n === S.sceneCurrent ? 'CURRENT' : '\u2713') : null);
    })); // prettier-ignore
  };
  scope.on('scenes', () => {
    if (S.sceneSelected && S.sceneSelected !== tab.sceneSel) tab.sceneSel = S.sceneSelected;
    paint();
  });
  paint();
  nameIn.value = S.scenes[tab.sceneSel - 1] ?? '';
  requestAnimationFrame(() => list.querySelector('.sel')?.scrollIntoView({ block: 'center' }));
  const n = () => tab.sceneSel;
  const stored = () => S.scenes[n() - 1] !== null && S.scenes[n() - 1] !== undefined;
  return [h('div.single', {}, h('div.sidetabs', {}, h('button.stab.active', { type: 'button' }, 'Scene Manager')), list,
    h('div.col.grow', {}, h('div.row', {}, nameIn, btn('Rename', () => send({ t: 'scene', op: 'rename', n: n(), name: nameIn.value }))),
      panel('Recall', '', btn('Go \u25B6', () => (stored() ? send({ t: 'scene', op: 'recall', n: n() }) : fire('toast', `Scene ${n()} is empty`)), 'go big')),
      panel('Modify', '', h('div.row', {}, btn('Store', () => (!stored() || confirm(`Overwrite scene ${n()} "${S.scenes[n() - 1]}"?`)) && send({ t: 'scene', op: 'store', n: n() }), 'big'),
        btn('Delete', () => stored() && confirm(`Delete scene ${n()} "${S.scenes[n() - 1]}"?`) && send({ t: 'scene', op: 'delete', n: n() }), 'danger big')))))]; // prettier-ignore
}

function stripSelect(value, onchange, { empty = true, kinds = null } = {}) {
  const sel = h('select', { onchange: (e) => onchange(e.target.value || null) });
  if (empty) sel.append(h('option', { value: '' }, '-'));
  for (const st of S.meta.strips) {
    if (st.kind === 'mg' || (kinds && !kinds.includes(st.kind))) continue;
    sel.append(h('option', { value: st.id, selected: st.id === value }, `${st.label}${S.names[st.id] && S.names[st.id] !== st.label ? ' ' + S.names[st.id] : ''}`));
  }
  return sel;
}

function pageSetup() {
  const TABS = [['connection', 'Connection'], ['strips', 'Strip Assign'], ['soft', 'Soft Keys'], ['talkback', 'Talkback']]; // prettier-ignore
  const tabs = sideTabs('setup', TABS);
  let content = [];
  if (tab.setup === 'connection') {
    const host = h('input', { value: S.conn.host || '', placeholder: 'desk IP, e.g. 192.168.1.50', size: 22 });
    const found = h('span');
    const status = h('div.status');
    const paint = () => {
      const c = S.conn;
      status.className = 'status ' + c.status;
      status.textContent = `${c.mode === 'dummy' ? 'Dummy desk' : c.mode === 'desk' ? `Desk ${c.host}` : 'Not connected'}: ${c.status}${c.fw ? `, firmware ${c.fw}` : ''}${c.error ? ` (${c.error})` : ''}`;
    };
    scope.on('conn', paint);
    paint();
    scope.on('found', (hosts) => {
      found.replaceChildren(...(hosts.length ? hosts.map((ip) => btn(ip, () => (host.value = ip))) : ['no desk answered']));
    });
    content = [status,
      h('div.row', {}, btn('Dummy desk (practice)', () => send({ t: 'target', mode: 'dummy' }), 'go')),
      h('div.row', {}, host, btn('Connect to desk', () => host.value.trim() && send({ t: 'target', mode: 'desk', host: host.value.trim() }), 'go'), btn('Find', () => (found.textContent = 'searching...', send({ t: 'discover' }))), found),
      h('div.row', {}, btn('Disconnect', () => send({ t: 'target', mode: 'off' }))),
      note(`SQ5 app version ${S.version || 'unknown'}`),
      note('Desk link: TCP 51326 (MixPad protocol), discovery by UDP broadcast "SQ Find" on 51320. The desk does not ask for a password on this port. Every change made here is applied to the live desk immediately.')]; // prettier-ignore
  } else if (tab.setup === 'strips') {
    const cell = (id) => h('span.acell', { style: id && S.strips[id] ? tint(id) : {}, title: id ?? '' }, !id ? '' : S.strips[id] ? S.names[id] ?? id : '?');
    const grid = h('div.assign', {}, ...layers().map((layer, li) => h('div.assign-row', {}, h('b', {}, 'ABCDEF'[li]), ...layer.map(cell))));
    scope.on('cfg', () => tab.setup === 'strips' && ui.page === 'setup' && render());
    content = [grid, note(S.layers
      ? 'Read live from the desk (Setup > Surface > Strip Assign on the console). Change it there and this follows. "?" marks a strip type this app does not know yet (e.g. MIDI strips).'
      : 'Not read from the desk yet: showing a placeholder layout.')]; // prettier-ignore
  } else if (tab.setup === 'soft') {
    const DESC = { none: () => 'Unassigned', mg: (k) => `Mute Group ${k.n}`, tap: () => 'Global Tap Tempo (shown only: not controllable from here)', unknown: (k) => `Not decoded yet (function code ${k.code}, option ${k.n})` };
    scope.on('cfg', () => tab.setup === 'soft' && ui.page === 'setup' && render());
    content = [...softkeys().map((k, i) => h('div.row', {}, h('b', {}, `Soft ${i + 1}`), h('span', {}, (DESC[k.type] ?? DESC.unknown)(k)))),
      note(S.softkeys
        ? 'Read live from the desk (Setup > Surface > Surface Controls on the console). Only Mute Group and Global Tap Tempo are decoded so far; anything else shows its raw code.'
        : 'Not read from the desk yet: showing the factory layout.')]; // prettier-ignore
  } else {
    const tb = (S.cfg.talkback ??= {});
    const set = (k, v) => (send({ t: 'tb', k, v }), saveCfg({ talkback: { ...tb, [k]: v } }), render());
    const flag = (k, label) => h('button.sqb' + (tb[k] ? '.on' : ''), { type: 'button', onclick: () => set(k, !tb[k]) }, label);
    const source = h('select', { onchange: (e) => set('source', +e.target.value) }, h('option', { value: 0, selected: !tb.source }, 'Talk socket'),
      ...Array.from({ length: 16 }, (_, i) => h('option', { value: i + 1, selected: tb.source === i + 1 }, `Input ${i + 1}`))); // prettier-ignore
    const gain = h('input', { type: 'number', min: -20, max: 40, value: tb.gain ?? 0, onchange: (e) => set('gain', +e.target.value) });
    const talkTile = h('button.sqb' + (S.talk ? '.on' : ''), { type: 'button', onclick: () => send({ t: 'talk', v: !S.talk }) }, 'Talk');
    scope.on('talk', render);
    content = [h('div.tiles', {}, talkTile, flag('phantom', '48V'), flag('pad', 'Pad'), flag('hpf', 'HPF'), flag('momentary', 'Momentary')),
      h('div.row', {}, h('span', {}, 'Source'), source, h('span', {}, 'Gain dB'), gain),
      h('h4', {}, 'Talk to'), h('div.tiles', {}, flag('to.lr', 'LR'), ...Array.from({ length: 8 }, (_, i) => flag(`to.aux${i + 1}`, `Aux ${i + 1}`)), ...Array.from({ length: 4 }, (_, i) => flag(`to.grp${i + 1}`, `Grp ${i + 1}`)), ...Array.from({ length: 6 }, (_, i) => flag(`to.mtx${i + 1}`, `Mtx ${i + 1}`))),
      note('Talkback settings are send-only: the desk does not report them, so the states shown are what this app last sent.')]; // prettier-ignore
  }
  return [h('div.single', {}, tabs, h('div.col.grow.scroll', {}, ...content))];
}

let monOn = false;
function pageUtility() {
  const log = h('pre.monitor');
  const add = (lines, replace) => {
    if (replace) log.textContent = '';
    log.append(lines.join('\n') + '\n');
    if (log.textContent.length > 60000) log.textContent = log.textContent.slice(-40000);
    log.scrollTop = log.scrollHeight;
  };
  scope.on('mon', add);
  const hex = h('input', { size: 30, placeholder: 'f7 07 07 0c 00 00 01 00' });
  const enable = h('input', { type: 'checkbox', checked: monOn, onchange: (e) => ((monOn = e.target.checked), send({ t: 'mon', on: monOn })) });
  if (monOn) send({ t: 'mon', on: true });
  return [h('h4', {}, 'Protocol monitor (app diagnostics)'),
    h('div.row', {}, h('label', {}, enable, ' capture frames'), hex, btn('Send raw', () => confirm('Send these raw bytes to the desk?') && send({ t: 'raw', hex: hex.value }), 'danger')),
    log, note('TX = sent by this app. RX = DSP frames from the desk; "(unmapped)" marks frames outside the parameter table, which is how new functions get found. Shows, libraries, firmware, SQ-Drive and AMM are not in the protocol map.')]; // prettier-ignore
}

function pageIo() {
  const st = { src: 'local', socket: 1, ch: ui.sel.startsWith('ip') ? ui.sel : 'ip1', out: 'lr', dest: 'local', osock: 1 };
  const pick = (obj, key, opts) => h('select', { onchange: (e) => (obj[key] = e.target.value) }, ...Object.entries(opts).map(([v, l]) => h('option', { value: v, selected: v === obj[key] }, l)));
  const num = (obj, key) => h('input', { type: 'number', min: 1, max: 128, value: obj[key], onchange: (e) => (obj[key] = Math.max(1, +e.target.value || 1)) });
  scope.on('patch', () => ui.page === 'io' && render());
  const P = S.patch;
  const srcName = (o) => (o.s ? (S.names[o.s] ?? o.s) + (o.lr ? ' ' + o.lr : '') : o.txt);
  let content;
  if (!P && tab.io !== 'send') content = [note('Patch not read from the desk yet.')];
  else if (tab.io === 'outputs') {
    // Crosspoint grid as on the desk: mix outputs down the side, local output sockets across.
    const SOCKETS = [...Array.from({ length: 12 }, (_, i) => String(i + 1)), 'A', 'B'];
    const local = P.out.filter((o) => o.i < SOCKETS.length && o.s);
    const rows = [];
    for (const id of [...Array.from({ length: 12 }, (_, i) => 'mix' + (i + 1)), 'lr', 'mtx1', 'mtx2', 'mtx3']) {
      const stereo = P.out.some((o) => o.s === id && o.lr);
      for (const lr of stereo ? ['L', 'R'] : ['']) rows.push([id, lr]);
    }
    content = [h('div.xgrid', { style: { gridTemplateColumns: `92px repeat(${SOCKETS.length}, 1fr)` } }, h('b.xh', {}, 'Local'), ...SOCKETS.map((t) => h('b.xh', {}, t)),
      ...rows.flatMap(([id, lr]) => [h('b.xr', {}, `${S.names[id] ?? id}${lr ? ' ' + lr : ''}`), ...SOCKETS.map((_, i) => h('i' + (local.some((o) => o.i === i && o.s === id && o.lr === lr) ? '.on' : '')))])),
      note('Read live from the desk. Sockets A and B are assumed to follow output 12. To change a patch use the Send Patch tab or the console.')]; // prettier-ignore
  } else if (tab.io === 'inputs') {
    content = [h('div.patch', {}, ...Object.entries(P.in).map(([id, src]) => h('span.pcell', { title: id, style: tint(id) }, h('b', {}, S.names[id] ?? id), h('i', {}, src)))), note('Input source of each channel, read live from the desk.')];
  } else if (tab.io === 'other') {
    content = [h('div.patch', {}, ...P.out.filter((o) => o.i >= 14).map((o) => h('span.pcell', {}, h('b', {}, `Slot ${o.i + 1}`), h('i', {}, srcName(o))))),
      note('The rest of the desk\'s output patch table (SLink, USB, ME, direct outputs, tie lines). Which slot is which socket is not mapped yet.')];
  } else {
    content = [h('h4', {}, 'Input patch'),
      h('div.row', {}, pick(st, 'src', { local: 'Local', slink: 'SLink', usb: 'USB', ioport: 'I/O Port' }), h('span', {}, 'socket'), num(st, 'socket'), h('span', {}, 'to'), stripSelect(st.ch, (v) => (st.ch = v), { empty: false, kinds: ['ip', 'st'] }),
        btn('Patch', () => confirm(`Patch ${st.src} socket ${st.socket} to ${S.names[st.ch]}?`) && (send({ t: 'patchIn', src: st.src, socket: st.socket, s: st.ch }), fire('toast', 'Input patch sent')), 'danger')),
      h('h4', {}, 'Output patch'),
      h('div.row', {}, stripSelect(st.out, (v) => (st.out = v), { empty: false, kinds: ['mix', 'lr'] }), h('span', {}, 'to'), pick(st, 'dest', { local: 'Local', me: 'ME', slink: 'SLink', usb: 'USB', ioport: 'I/O Port' }), h('span', {}, 'socket'), num(st, 'osock'),
        btn('Patch', () => confirm(`Patch ${S.names[st.out]} to ${st.dest} socket ${st.osock}?`) && (send({ t: 'patchOut', s: st.out, dest: st.dest, socket: st.osock }), fire('toast', 'Output patch sent')), 'danger')),
      note('Input patching is hardware-confirmed upstream; output patching is from captures only. The other tabs update from the desk within about a second.')]; // prettier-ignore
  }
  return [h('div.single', {}, sideTabs('io', [['inputs', 'Inputs'], ['outputs', 'Outputs'], ['other', 'Other Slots'], ['send', 'Send Patch']]), h('div.col.grow.scroll', {}, ...content))];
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
    tPage.textContent = single ? BLOCKS[tab.processing] : TITLES[ui.page];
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
