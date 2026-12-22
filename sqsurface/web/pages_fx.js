// FX screen, laid out like the desk's (SQ Reference Guide V1.6 chapter 10, PDF pages 60-65, and a
// photo of the owner's desk). Live: slot selection, FX Screen Follow Sel, the send and return strips
// (PAFL, meter, Mute, Level) and the PEQ shortcut. The MixPad protocol map of this app has nothing on
// which FX type sits in a slot, its parameters, its routing or the tap tempo, so those are drawn like
// the desk's and marked ni().
import { S, ui, on, setUi, valOr, has, h } from './core.js';
import { scope, tab, render, ni, panel, tile } from './screen.js';

// What each of the 8 rack slots holds. NOT read from the desk: this is the rack seen on the owner's
// SQ-5 (SMR reverb, Stereo Tap Delay, SMR reverb, ADT Doubler, four empty slots).
const RACK = ['smr', 'tap', 'smr', 'adt', null, null, null, null];
const ICON = { smr: ['SMR', 'VERB'], tap: ['STEREO', 'Tap Delay'], adt: ['A.D.T.', 'DOUBLER'] };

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
/** Rotary with its printed scale: marks are [top left, top right, bottom left, bottom right]. */
function knob(label, [tl, tr, bl, br] = [], cls = '', labelTop = false) {
  const lab = label ? h('small.fx-kl', {}, label) : null;
  const marks = (a, b) => h('span.fx-km', {}, h('i', {}, a ?? ''), h('i', {}, b ?? ''));
  return h('div.fx-knob ' + cls, {}, labelTop ? lab : null, h('div.fx-kr', {}, marks(tl, bl), ni(h('span.fx-kc')), marks(tr, br)), labelTop ? null : lab);
}
/** Two-position switch with a legend on each side. */
const sw = (a, b, cls = '') => h('div.fx-sw ' + cls, {}, h('small', {}, a), ni(h('span.fx-swi')), h('small', {}, b));
/** Outlined group with its title set into the top edge. */
const group = (title, cls, ...kids) => h('div.fx-fs ' + cls, {}, title ? h('em', {}, title) : null, ...kids);

function unitSmr() {
  return h('div.fx-u.fx-smr', {},
    h('div.fx-ucol.fx-smr-l', {},
      h('div.fx-smr-logo', {}, h('b', {}, 'SMR'), h('span', {}, h('i', {}, 'Spatial Modelling'), h('i', {}, 'REVERBERATOR')), h('b', {}, 'Live')),
      h('div.fx-smr-bar'),
      ni(h('div.fx-smr-disp', {}, '--')), // reverb model and preset name
      h('div.fx-smr-box', {}, pbox('LF Cut'), pbox('HF Cut'))),
    h('div.fx-ucol.fx-smr-r', {},
      h('div.fx-smr-row', {}, pbox('Predelay'), pbox('Decay Time'), pbox('HF Decay'), pbox('HF Slope')),
      h('div.fx-smr-box.fx-smr-exp', {},
        h('div.fx-smr-row', {}, ni(h('span.fx-pvb.fx-small', {}, 'Expert')), ni(h('span.fx-pvb.fx-small', {}, 'Page'))),
        h('div.fx-smr-row', {}, ...[1, 2, 3, 4].map(() => h('span.fx-pvb.fx-none')))))); // prettier-ignore
}

function unitTap() {
  const division = (side) => h('div.fx-tdiv', {}, h('small', {}, side), ni(h('span.fx-tsel', {}, '--')));
  return h('div.fx-u.fx-tapd', {},
    h('div.fx-ucol.fx-tap-l', {},
      group('Input Filters', '', knob('', ['150', '1k', '20', '8k']), knob('', ['1k6', '5k', '400', '20k'])),
      h('div.fx-blank'),
      ni(h('div.fx-preset'))),
    h('div.fx-ucol.fx-tap-c', {},
      h('div.fx-tap-logo', {}, h('b', {}, 'STEREO'), h('span', {}, 'Tap Delay')),
      h('div.fx-urow', {}, division('L'), h('div.fx-tdiv', {}, h('small', {}, 'Tap'), ni(h('span.fx-tapbtn', {}, '--'))), division('R')),
      ni(h('span.fx-led-btn', {}, 'Link')),
      h('div.fx-urow', {}, sw('Local Tap', 'Global Tap'), sw('BPM', 'ms'))),
    h('div.fx-ucol.fx-tap-r', {},
      group('Feedback Filter', '', knob('Frequency', ['3k', '7k', '1k', '20k'], '', true), knob('Slope', ['', '', '0', '10'], '', true)),
      ni(h('span.fx-led-btn', {}, 'Scatter')),
      h('div.fx-urow', {}, group('', '', knob('Feedback', ['', '', '0', '10'], '', true)), group('', '', knob('Width', ['', '', 'Mono', 'LR'], '', true))))); // prettier-ignore
}

function unitAdt() {
  return h('div.fx-u.fx-adt', {},
    h('div.fx-ucol.fx-adt-l', {},
      h('div.fx-adt-logo', {}, h('b', {}, 'A.D.T'), h('span', {}, 'DOUBLER'), h('small', {}, 'Automatic Double Tracking Unit')),
      h('div.fx-blank.fx-line'),
      ni(h('div.fx-preset')),
      sw('DOUBLE TRACK', 'QUAD TRACK', 'fx-h')),
    group('', 'fx-adt-m',
      h('div.fx-urow', {}, knob('DELAY SEPERATION', [], 'red'), knob('THICKNESS', [], 'red')),
      h('div.fx-adt-wide', {}, h('small', {}, 'WIDE'), sw('OFF', 'ON', 'fx-h'))),
    group('', 'fx-adt-a', h('small', {}, 'AUTOPAN'), knob('SPEED', [], 'red'), knob('DEPTH', ['', '', 'OFF', ''], 'blue'))); // prettier-ignore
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
  const n = tab.fx, snd = 'fxs' + n, rtn = 'fxr' + n, type = RACK[n - 1]; // prettier-ignore

  // Left edge: the 8 rack slots, selected slot on a cream tab.
  const slot = (i) => {
    const t = RACK[i - 1];
    const face = t ? h('span.fx-ico.fx-ico-' + t, {}, h('b', {}, ICON[t][0]), h('small', {}, ICON[t][1])) : h('span.fx-ico.fx-ico-empty', {}, 'Empty', h('br'), 'Rack');
    const el = ni(h('button.fx-slot' + (i === n ? '.active' : ''), { type: 'button', onclick: () => ((tab.fx = i), render()) }, face));
    el.title = 'Not yet implemented: the FX type loaded in this slot is not read from the desk (selecting the slot works)';
    return el;
  };
  const view = (id, a, b) => h('button' + (tab.fxView === id ? '.active' : ''), { type: 'button', onclick: () => ((tab.fxView = id), render()) }, a, h('br'), b);
  const top = h('div.fx-top', {}, h('div.fx-unitname', {}, `FX Unit ${n}`),
    h('div.fx-tap', {}, h('span', {}, 'Global Tap Tempo:'), ni(h('span.vbtn', {}, '-- ms'))),
    h('div.fx-fb', {}, view('front', 'Front', 'Panel'), view('back', 'Back', 'Panel'))); // prettier-ignore
  const unit = tab.fxView === 'back' ? backPanel() : type ? UNITS[type]() : h('div.fx-u.fx-empty');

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
