// FX screen, laid out like the desk's (SQ Reference Guide V1.6 chapter 10, PDF pages 60-65, and a
// photo of the owner's desk). Live: slot selection, FX Screen Follow Sel, the send and return strips
// (PAFL, meter, Mute, Level) and the PEQ shortcut. The MixPad protocol map of this app has nothing on
// which FX type sits in a slot, its parameters, its routing or the tap tempo, so those are drawn like
// the desk's and marked ni().
import { S, ui, on, setUi, valOr, has, h, send } from './core.js';
import { scope, tab, render, ni, panel, tile } from './screen.js';

// What each of the 8 rack slots holds. NOT read from the desk: this is the rack seen on the owner's
// SQ-5 (SMR reverb, Stereo Tap Delay, SMR reverb, ADT Doubler, four empty slots).
const RACK_DEFAULT = ['smr', 'tap', 'smr', 'adt', null, null, null, null]; // until the desk has been read
const ICON = { smr: ['SMR', 'VERB'], tap: ['STEREO', 'Tap Delay'], adt: ['A.D.T.', 'DOUBLER'], other: ['FX', 'unit'] };
/** What the 8 rack slots hold, read from the desk (type codes seen so far: SMR reverb, tap delay, ADT). */
const rack = () => (S.fx ? S.fx.units.map((u) => u.type || null) : RACK_DEFAULT);
const presetOf = (n) => S.fx?.units[n - 1]?.preset ?? '';

// Live controls of a unit: parameter numbers and raw ranges as captured from an SQ-5 (the desk shows
// no values for these, only the pointer). Only the ADT Doubler has been captured so far.
let unitNo = 1; // the slot being drawn
const raw = (i) => S.fx?.units[unitNo - 1]?.p[i] ?? null;
/** Make a drawn knob live: drag up / down between the raw end stops. */
function liveKnob(el, i, lo, hi) {
  if (!S.fx) return ni(el);
  const u = unitNo, paint = () => (el.style.transform = `rotate(${(((raw(i) ?? lo) - lo) / (hi - lo) - 0.5) * 270}deg)`); // prettier-ignore
  scope.on('fxp', (uu, ii) => uu === u - 1 && ii === i && paint());
  paint();
  let y0 = 0, v0 = 0; // prettier-ignore
  const move = (e) => send({ t: 'fxp', u: u - 1, i, v: Math.round(Math.max(lo, Math.min(hi, v0 + ((y0 - e.clientY) / 120) * (hi - lo)))) });
  el.style.touchAction = 'none';
  el.onpointerdown = (e) => (el.setPointerCapture(e.pointerId), (y0 = e.clientY), (v0 = raw(i) ?? lo), (el.onpointermove = move));
  el.onpointerup = el.onpointercancel = () => (el.onpointermove = null);
  return el;
}
/** Make a drawn two-position switch live (raw 0x8000 = left, 0x8010 = right). */
function liveSwitch(el, i, cls = 'on', flip = false) {
  if (!S.fx) return ni(el);
  const u = unitNo, paint = () => el.classList.toggle(cls, (raw(i) ?? 0x8000) > 0x8000 !== flip); // prettier-ignore
  scope.on('fxp', (uu, ii) => uu === u - 1 && ii === i && paint());
  paint();
  el.onclick = () => send({ t: 'fxp', u: u - 1, i, v: (raw(i) ?? 0x8000) > 0x8000 ? 0x8000 : 0x8010 });
  return el;
}

// A channel selection made anywhere on the surface, not yet applied to the FX screen.
let selChanged = true;
on('ui:sel', () => (selChanged = true));

/** FX Screen Follow Sel (10.6): selecting an FX send or return shows that slot. */
function followSel() {
  if (!selChanged) return false;
  selChanged = false;
  const m = /^fx[sr](\d)$/.exec(ui.sel);
  if (!m || !has('sys', 'surf.fxfollow') || !valOr('sys', 'surf.fxfollow') || tab.fx === +m[1]) return false;
  tab.fx = +m[1];
  return true;
}

// ---- unit front panels (controls only drawn: no parameter data in the protocol map) ----
/** Parameter box of the SMR unit: value in the box, caption below. */
const pbox = (label) => h('div.fx-pv', {}, ni(h('span.fx-pvb', {}, '--')), h('small', {}, label));
// Raw value scales of FX parameters, from end stops and readings off an SQ-5 (SMR Reverb).
const hz = (w) => Math.pow(10, (w + 9218) / 15308);
const fHz = (f) => (f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 1 : 2) + 'kHz' : f.toFixed(1) + ' Hz');
const FXFMT = {
  ms: (w) => Math.round((w - 0x8000) / 16) + ' ms',
  rawms: (w) => w + ' ms', // tap delay times are plain milliseconds
  x: (w) => ((w - 0x8000) / 16).toFixed(1),
  s: (w) => Math.pow(10, (w - 35747.5) / 5957.5).toFixed(2) + ' s',
  hz: (w) => fHz(hz(w)),
  lfcut: (w) => (w <= 0x29aa ? 'Off' : fHz(hz(w))),
  n: (w) => String(Math.floor((w - 0x8000) / 16)), // whole numbers, shown rounded down like the desk
  x1: (w) => ((w - 0x8000) / 16).toFixed(1),
  db: (w) => (w <= 0x5800 ? 'Off' : ((w - 0x8000) / 256).toFixed(1) + ' dB'),
  hzr: (w) => (hz(w) >= 1000 ? fHz(hz(w)) : Math.round(hz(w)) + 'Hz'),
};
/** Live parameter box: shows the desk's value; drag up / down (or scroll) between the end stops. */
function lbox(label, i, kind, lo, hi) {
  const box = h('span.fx-pvb', {}, '--'), el = h('div.fx-pv', {}, box, h('small', {}, label)); // prettier-ignore
  if (!S.fx) return h('div.fx-pv', {}, ni(box), h('small', {}, label));
  const u = unitNo, paint = () => (box.textContent = raw(i) === null ? '--' : FXFMT[kind](raw(i))); // prettier-ignore
  scope.on('fxp', (uu, ii) => uu === u - 1 && ii === i && paint());
  paint();
  const set = (v) => send({ t: 'fxp', u: u - 1, i, v: Math.round(Math.max(lo, Math.min(hi, v))) });
  let y0 = 0, v0 = 0; // prettier-ignore
  const move = (e) => set(v0 + ((y0 - e.clientY) / 160) * (hi - lo));
  box.style.touchAction = 'none';
  box.style.cursor = 'ns-resize';
  box.title = 'Drag up or down, or scroll';
  box.onpointerdown = (e) => (box.setPointerCapture(e.pointerId), (y0 = e.clientY), (v0 = raw(i) ?? lo), (box.onpointermove = move));
  box.onpointerup = box.onpointercancel = () => (box.onpointermove = null);
  box.addEventListener('wheel', (e) => (e.preventDefault(), set((raw(i) ?? lo) + (e.deltaY < 0 ? 1 : -1) * (hi - lo) / 200)), { passive: false });
  return el;
}
/** Rotary with its printed scale: marks are [top left, top right, bottom left, bottom right]. */
function knob(label, [tl, tr, bl, br] = [], cls = '', labelTop = false, live = null) {
  const lab = label ? h('small.fx-kl', {}, label) : null;
  const marks = (a, b) => h('span.fx-km', {}, h('i', {}, a ?? ''), h('i', {}, b ?? ''));
  const cap = live ? liveKnob(h('span.fx-kc'), ...live) : ni(h('span.fx-kc'));
  return h('div.fx-knob ' + cls, {}, labelTop ? lab : null, h('div.fx-kr', {}, marks(tl, bl), cap, marks(tr, br)), labelTop ? null : lab);
}
/** Two-position switch with a legend on each side. */
const sw = (a, b, cls = '', live = null, flip = false) => h('div.fx-sw ' + cls, {}, h('small', {}, a), live === null ? ni(h('span.fx-swi')) : liveSwitch(h('span.fx-swi'), live, 'on', flip), h('small', {}, b));
/** Latching button with an LED (raw 0x8010 = lit). */
const ledBtn = (label, i) => liveSwitch(h('span.fx-led-btn', {}, label), i, 'lit');
/** Outlined group with its title set into the top edge. */
const group = (title, cls, ...kids) => h('div.fx-fs ' + cls, {}, title ? h('em', {}, title) : null, ...kids);

// SMR Expert pages, in the order the Page key steps through them: [title, up to four of
// [label, parameter, scale, raw low, raw high]]. Numbers and end stops as captured from an SQ-5.
const SMR_EXPERT = [
  ['Reflections', [['Diffusion', 6, 'n', 0x8000, 0x8140], ['Size', 7, 'n', 0x8010, 0x80a0], ['Shape', 8, 'n', 0x8010, 0x8140], ['Ref Detail', 9, 'n', 0x8000, 0x8140]]],
  ['Echoes', [['Echo 1', 10, 'ms', 0x8140, 0x8aa0], ['Echo 1 Level', 11, 'db', 0x5800, 0x8000], ['Echo 2', 12, 'ms', 0x8140, 0x8aa0], ['Echo 2 Level', 13, 'db', 0x5800, 0x8000]]],
  ['Decay Texture', [['Body Diffusion', 14, 'n', 0x8000, 0x8140], ['Tail Diffusion', 15, 'n', 0x8000, 0x8140], ['Mod Depth', 16, 'n', 0x8010, 0x8140], ['Mod Speed', 17, 'n', 0x8010, 0x8140]]],
  ['Decay Spectrum', [['LF Decay', 18, 'x1', 0x7f60, 0x8050], ['LF XOver', 19, 'hzr', 0x29cb, 0x8f63], ['Colour', 20, 'x1', 0x7f60, 0x8050], ['Colour Freq', 21, 'hzr', 0x7d62, 0xd5b5]]],
  ['Reflection/Decay Level', [['Ref Level', 22, 'db', 0x5800, 0x8000], ['Decay Level', 23, 'db', 0x5800, 0x8000]]],
]; // prettier-ignore

function unitSmr() {
  const pg = SMR_EXPERT[tab.fxExpPage ?? 0];
  return h('div.fx-u.fx-smr', {},
    h('div.fx-ucol.fx-smr-l', {},
      h('div.fx-smr-logo', {}, h('b', {}, 'SMR'), h('span', {}, h('i', {}, 'Spatial Modelling'), h('i', {}, 'REVERBERATOR')), h('b', {}, 'Live')),
      h('div.fx-smr-bar'),
      h('div.fx-smr-disp', {}, presetOf(unitNo) || '--'), // preset name, as read from the desk
      h('div.fx-smr-box', {}, lbox('LF Cut', 0, 'lfcut', 0x29aa, 0x7797), lbox('HF Cut', 1, 'hz', 0xa162, 0xdd2e))),
    h('div.fx-ucol.fx-smr-r', {},
      h('div.fx-smr-row', {}, lbox('Predelay', 2, 'ms', 0x8000, 0x8aa0), lbox('Decay Time', 3, 's', 0x745e, 0xa2e9), lbox('HF Decay', 4, 'hz', 0xa162, 0xdd2e), lbox('HF Slope', 5, 'x', 0x8010, 0x80a0)),
      h('div.fx-smr-box.fx-smr-exp', {},
        h('div.fx-smr-row', {}, h('span.fx-pvb.fx-small' + (tab.fxExpert ? '.active' : ''), { onclick: () => ((tab.fxExpert = !tab.fxExpert), render()) }, 'Expert'),
          h('b.fx-smr-pg', {}, tab.fxExpert ? pg[0] : ''),
          h('span.fx-pvb.fx-small', { onclick: () => tab.fxExpert && ((tab.fxExpPage = ((tab.fxExpPage ?? 0) + 1) % SMR_EXPERT.length), render()) }, 'Page')),
        h('div.fx-smr-row', {}, ...[0, 1, 2, 3].map((k) => (tab.fxExpert && pg[1][k] ? lbox(...pg[1][k]) : h('span.fx-pvb.fx-none'))))))); // prettier-ignore
}

// Stereo Tap Delay, parameters as captured: 0 / 1 L and R time in ms (5..2700), 2 Scatter, 3 Feedback,
// 4 Width, 5 / 6 input filters, 7 / 8 feedback filter, 9 Link, 10 Local (0x8000) / Global tap,
// 11 / 12 L and R note division (13 steps), 13 ms (0x8000) / BPM.
function unitTap() {
  if (S.fx) scope.on('fxp', (uu, ii) => uu === unitNo - 1 && ii === 13 && render()); // ms / BPM changes the middle row
  const bpm = (raw(13) ?? 0x8000) > 0x8000, global = (raw(10) ?? 0x8000) > 0x8000; // prettier-ignore
  const led = () => h('i.fx-tled');
  // Note division dial: raw 0x8000 + 16 * step. Names as read off the desk's dial (raw 0x8070 showed 1/4).
  const DIV = ['1/16r', '1/16', '1/8r', '1/16.', '1/8', '1/4r', '1/8.', '1/4', '1/2r', '1/4.', '1/2', '1r', '1/2.'];
  const division = (side, i) => {
    const el = h('span.fx-tsel', { title: 'Scroll, or tap the top or bottom half' }, '--');
    if (!S.fx) return h('div.fx-tdiv', {}, h('small', {}, side), ni(el));
    const u = unitNo, step = () => Math.max(0, Math.min(12, Math.round(((raw(i) ?? 0x8000) - 0x8000) / 16))), paint = () => (el.textContent = DIV[step()]); // prettier-ignore
    const go = (d) => send({ t: 'fxp', u: u - 1, i, v: 0x8000 + 16 * Math.max(0, Math.min(12, step() + d)) });
    scope.on('fxp', (uu, ii) => uu === u - 1 && ii === i && paint());
    paint();
    el.style.cursor = 'pointer';
    el.onclick = (e) => go(e.offsetY < el.clientHeight / 2 ? 1 : -1);
    el.addEventListener('wheel', (e) => (e.preventDefault(), go(e.deltaY < 0 ? 1 : -1)), { passive: false });
    return h('div.fx-tdiv', {}, h('small', {}, side), el);
  };
  const mid = bpm
    ? [division('L', 11), led(), h('div.fx-tdiv', {}, h('small', {}, 'Tap'), h('span.fx-tapbtn', { title: 'Beats per minute' }, global && S.fx ? String(Math.floor(60000 / S.fx.tap)) : '--')), led(), division('R', 12)]
    : [lbox('L TAP', 0, 'rawms', 5, 2700), led(), led(), lbox('R TAP', 1, 'rawms', 5, 2700)];
  return h('div.fx-u.fx-tapd', {},
    h('div.fx-ucol.fx-tap-l', {},
      group('Input Filters', '', knob('', ['150', '1k', '20', '8k'], '', false, [5, 0x29cb, 0xc562]), knob('', ['1k6', '5k', '400', '20k'], '', false, [6, 0x7797, 0xdd2e])),
      h('div.fx-blank'),
      h('div.fx-preset', {}, presetOf(unitNo))),
    h('div.fx-ucol.fx-tap-c', {},
      h('div.fx-tap-logo', {}, h('b', {}, 'STEREO'), h('span', {}, 'Tap Delay')),
      h('div.fx-urow.fx-tap-mid', {}, ...mid),
      ledBtn('Link', 9),
      h('div.fx-urow', {}, sw('Local Tap', 'Global Tap', '', 10), sw('BPM', 'ms', '', 13, true))),
    h('div.fx-ucol.fx-tap-r', {},
      group('Feedback Filter', '', knob('Frequency', ['3k', '7k', '1k', '20k'], '', true, [7, 0x8f63, 0xdd2e]), knob('Slope', ['', '', '0', '10'], '', true, [8, 0x8010, 0x80a0])),
      ledBtn('Scatter', 2),
      h('div.fx-urow', {}, group('', '', knob('Feedback', ['', '', '0', '10'], '', true, [3, 0x8010, 0x8140])), group('', '', knob('Width', ['', '', 'Mono', 'LR'], '', true, [4, 0x8010, 0x8140]))))); // prettier-ignore
}

function unitAdt() {
  return h('div.fx-u.fx-adt', {},
    h('div.fx-ucol.fx-adt-l', {},
      h('div.fx-adt-logo', {}, h('b', {}, 'A.D.T'), h('span', {}, 'DOUBLER'), h('small', {}, 'Automatic Double Tracking Unit')),
      h('div.fx-blank.fx-line'),
      h('div.fx-preset', {}, presetOf(unitNo)),
      sw('DOUBLE TRACK', 'QUAD TRACK', 'fx-h', 6)),
    group('', 'fx-adt-m',
      h('div.fx-urow', {}, knob('DELAY SEPERATION', [], 'red', false, [5, 0x8010, 0x8140]), knob('THICKNESS', [], 'red', false, [3, 0x8010, 0x8140])),
      h('div.fx-adt-wide', {}, h('small', {}, 'WIDE'), sw('OFF', 'ON', 'fx-h', 4))),
    group('', 'fx-adt-a', h('small', {}, 'AUTOPAN'), knob('SPEED', [], 'red', false, [7, 0x8010, 0x8140]), knob('DEPTH', ['', '', 'OFF', ''], 'blue', false, [8, 0x8000, 0x9400]))); // prettier-ignore
}

const UNITS = { smr: unitSmr, tap: unitTap, adt: unitAdt };

/** Back Panel view (10.4): routing type, current routing, source and channel, Apply / Cancel. */
function backPanel() {
  return h('div.fx-u.fx-back', {},
    h('div.fx-ucol.fx-back-l', {}, ni(h('span.vbtn', {}, '--')), ni(h('span.fx-cur', {}, '--'))),
    h('div.fx-back-src', {}, ni(h('span.vbtn.fx-bsrc', {}, '--')), ni(h('span.vbtn', {}, '--'))),
    h('div.fx-ucol.fx-back-r', {}, ni(h('span.sqb', {}, 'Apply')), ni(h('span.sqb', {}, 'Cancel')))); // prettier-ignore
}

/** FX Library pop-up (11.5): opened by the surface's Library key while the FX screen is shown. */
function libraryPop() {
  const close = () => ((tab.fxLib = false), render());
  const lb = (text, cls = '') => ni(h('span.sqb.fx-lbtn ' + cls, {}, text));
  return [h('div.fx-dim', { onclick: close }),
    h('div.fx-pop', {},
      h('button.fx-x', { type: 'button', title: 'Close', onclick: close }, '\u00d7'),
      h('div.fx-lib-l', {}, h('b', {}, 'FX Library')),
      h('div.fx-lib-c', {}, h('div.fx-lib-name', {}, h('span', {}, 'Name:'), ni(h('span.fx-lib-field'))), ni(h('div.fx-lib-list'))),
      h('div.fx-lib-r', {}, h('div.fx-lib-fu', {}, ni(h('span.sqb.on', {}, 'Factory')), ni(h('span.sqb', {}, 'User'))),
        lb('Recall', 'fx-go'), lb('Store New'), lb('Delete'), lb('Overwrite')))]; // prettier-ignore
}

/** For the Library key on the surface: shows the FX Library pop-up over the FX screen. */
export function openFxLibrary() {
  tab.fxLib = true;
  if (ui.page === 'fx') render();
}

export function pageFx() {
  tab.fx ??= 1;
  tab.fxView ??= 'front';
  followSel();
  scope.on('ui:sel', () => ui.page === 'fx' && followSel() && render());
  const RACK = rack();
  scope.on('fx', () => ui.page === 'fx' && render());
  const n = tab.fx, snd = 'fxs' + n, rtn = 'fxr' + n, type = RACK[n - 1]; // prettier-ignore
  unitNo = n;

  // Left edge: the 8 rack slots, selected slot on a cream tab.
  const slot = (i) => {
    const t = RACK[i - 1];
    const face = t ? h('span.fx-ico.fx-ico-' + t, {}, h('b', {}, ICON[t][0]), h('small', {}, ICON[t][1])) : h('span.fx-ico.fx-ico-empty', {}, 'Empty', h('br'), 'Rack');
    const el = h('button.fx-slot' + (i === n ? '.active' : ''), { type: 'button', onclick: () => ((tab.fx = i), render()) }, face);
    el.title = S.fx ? presetOf(i) || 'Empty rack' : 'Not read from the desk yet';
    return el;
  };
  const view = (id, a, b) => h('button' + (tab.fxView === id ? '.active' : ''), { type: 'button', onclick: () => ((tab.fxView = id), render()) }, a, h('br'), b);
  const top = h('div.fx-top', {}, h('div.fx-unitname', {}, `FX Unit ${n}`),
    h('div.fx-tap', {}, h('span', {}, 'Global Tap Tempo:'), S.fx ? h('span.vbtn', { title: 'Tap to type a tempo in ms', onclick: () => { const v = parseInt(prompt('Global Tap Tempo in ms', S.fx.tap), 10); if (v >= 50 && v <= 2000) send({ t: 'fxtap', v }); } }, `${S.fx.tap} ms`) : ni(h('span.vbtn', {}, '-- ms'))), // prettier-ignore
    h('div.fx-fb', {}, view('front', 'Front', 'Panel'), view('back', 'Back', 'Panel'))); // prettier-ignore
  const other = () => ni(h('div.fx-u.fx-empty', {}, h('p', {}, `FX type ${S.fx?.units[n - 1]?.code} "${presetOf(n)}": its panel is not drawn yet`)));
  const unit = tab.fxView === 'back' ? backPanel() : type ? (UNITS[type] ?? other)() : h('div.fx-u.fx-empty');

  // Bottom: send strip, FX Unit Output, return strip. One level per strip arrives from the desk, so
  // both bars of the stereo return meter show the same value.
  const fills = [];
  const meter = (id, bars) => h('div.fx-meter', {}, ...Array.from({ length: bars }, () => {
    const fill = h('i');
    fills.push([id, fill]);
    return h('span', {}, fill);
  })); // prettier-ignore
  scope.on('meters', () => {
    for (const [id, fill] of fills) {
      const db = S.meters.v[id];
      fill.style.height = (db === undefined ? 0 : Math.max(0, Math.min(1, (db + 40) / 58)) * 100) + '%';
    }
  });
  const strip = (id, bars) => (S.strips[id]
    ? panel(S.names[id] ?? id, 'fx-strip', h('div.fx-srow', {},
      h('div.inkey', {}, h('span', {}, 'PAFL'), tile(id, 'pafl', '', 'round')), meter(id, bars),
      h('div.inkey', {}, h('span', {}, 'Mute'), tile(id, 'mute', '', 'red fx-mute')), tile(id, 'level', 'Level')))
    : panel('\u00a0', 'fx-strip')); // prettier-ignore
  // PEQ of the FX unit output is the PEQ of its return channel (10.5): open it on the Processing screen.
  const peq = h('button.sqb.fx-peq', { type: 'button', title: 'PEQ of this FX return', onclick: () => {
    if (!S.strips[rtn]) return;
    tab.processing = 'peq';
    tab.procView = 'single';
    setUi('sel', rtn);
    setUi('page', 'processing');
  } }, 'PEQ'); // prettier-ignore
  const bottom = h('div.fx-bottom', {}, strip(snd, 1), panel(['FX Unit', h('br'), 'Output'], 'fx-out', peq), strip(rtn, 2));

  return [h('div.fx-page', {}, h('div.fx-slots', {}, ...RACK.map((_, i) => slot(i + 1))), h('div.fx-main', {}, top, unit, bottom)),
    ...(tab.fxLib ? libraryPop() : [])]; // prettier-ignore
}
