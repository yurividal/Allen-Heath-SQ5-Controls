// Meters screen, laid out like the desk's (SQ Reference Guide V1.6, chapter 9, and a photo of an SQ-5).
// Tabs: Input Meters, FX Meters, Mix Meters, USB Meters, RTA, Channel Meters.
// Live: level meters fed from S.meters.v, compressor gain reduction and gate activity from S.meters.gr
// (inputs only), In state of gate and compressor. The desk sends apps no USB or RTA data and the
// protocol table has no meter source or Chromatic Channel Meter settings: those are drawn and ni().
import { S, has, h } from './core.js';
import { scope, tab, render, ni, note } from './screen.js';

const SVG = (body) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
// [id, caption line 1, caption line 2, icon] in the desk's tab order (9.2).
const TABS = [
  ['input', 'Input', 'Meters', SVG('<path d="M9 5h11v14H9"/><path d="M3 12h10M10 9l3 3-3 3"/>')],
  ['fx', 'FX', 'Meters', SVG('<rect x="3" y="4" width="18" height="16"/><path d="M7 16V8h4M7 12h3M13 8l5 8M18 8l-5 8"/>')],
  ['mix', 'Mix', 'Meters', SVG('<path d="M15 5H4v14h11"/><path d="M11 12h10M18 9l3 3-3 3"/>')],
  ['usb', 'USB', 'Meters', SVG('<path d="M3 12h17M17 9l3 3-3 3M7 12l3-4h3M9 12l3 4h3"/><circle cx="4" cy="12" r="1.5"/>')],
  ['rta', 'RTA', '', SVG('<rect x="3" y="4" width="18" height="16"/><path d="M7 17v-4M10 17V9M13 17v-6M16 17V8"/>')],
  ['chan', 'Channel', 'Meters', SVG('<rect x="5" y="3" width="14" height="18"/><path d="M12 3v18M5 9h14M5 15h14"/>')],
];
const TITLES = { input: 'Input Meters', fx: 'FX Meters', mix: 'Mix Meters', usb: 'USB Meters', rta: 'RTA', chan: 'Channel Meters' };
// Printed scale of a level meter. Position = (dB + 40) / 58: the meter runs from -40 to +18 (Pk).
const SCALE = [['Pk', 18], ['+10', 10], ['0', 0], ['-10', -10], ['-20', -20], ['-30', -30], ['-40', -40]]; // prettier-ignore
const lvPos = (db) => (db === undefined || db === null ? 0 : Math.max(0, Math.min(1, (db + 40) / 58)));
const RTA_BANDS = ['20', '25', '31.5', '40', '50', '63', '80', '100', '125', '160', '200', '250', '315', '400', '500', '630', '800', '1k', '1k25', '1k6', '2k', '2k5', '3k15', '4k', '5k', '6k3', '8k', '10k', '12k5', '16k', '20k'];
// Meters the engine decodes from the desk's stream; other strip types only move on the dummy desk.
const METERED = ['ip', 'mix', 'lr', 'mtx'];

const seq = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
const nm = (id) => S.names[id] ?? S.strips[id]?.label ?? id;

/** Title bar text of the current Meters tab, as the desk shows it. */
export function metersTitle() {
  return TITLES[tab.mtTab ?? 'input'] ?? 'Meters';
}

export function pageMeters() {
  tab.mtTab ??= 'input';
  if (!TITLES[tab.mtTab]) tab.mtTab = 'input';
  const bars = []; // live meter cells of this render

  const scale = () => h('div.mt-scale', {}, h('div.mt-zone', {}, ...SCALE.map(([t, db]) => h('span', { style: { bottom: lvPos(db) * 100 + '%' } }, t))));
  /** One meter cell: level bar, gain reduction bar and gate indicator (inputs), name written downwards. */
  const cell = (id, label, live = true) => {
    if (!id) return h('div.mt-cell.mt-pad');
    const fill = h('i');
    const dyn = live && has(id, 'comp.on') && has(id, 'gate.on');
    const grFill = dyn ? h('i') : null, grEl = dyn ? h('div.mt-gr', {}, grFill) : null, gate = dyn ? h('em.mt-gate') : null; // prettier-ignore
    const el = h('div.mt-cell', {}, h('div.mt-zone', {}, h('div.mt-lv', {}, fill, h('u')), grEl), h('div.mt-name', {}, gate, h('span', {}, label ?? nm(id))));
    if (dyn) {
      // Red when the block is switched in, grey when it is out (9.2).
      scope.bind(id, 'comp.on', (v) => grEl.classList.toggle('in', !!v));
      scope.bind(id, 'gate.on', (v) => gate.classList.toggle('in', !!v));
    }
    if (!live) return el;
    bars.push({ id, fill, grFill, gate });
    return METERED.includes(S.strips[id]?.kind) || S.meters.v[id] !== undefined ? el : ni(el);
  };
  const row = (ids, live = true) => h('div.mt-row', {}, scale(), ...Array.from({ length: 16 }, (_, i) => cell(ids[i], undefined, live)), scale());
  const source = (label, value) => h('div.mt-src', {}, h('span', {}, label[0], h('br'), label[1]), ni(h('span.vbtn.mt-vsel', {}, value)));
  const noData = () => (S.conn.meters ? null : note('No meter data is arriving from the desk. A firewall on this computer may be blocking it (UDP from the desk).'));

  let main;
  switch (tab.mtTab) {
    case 'input':
      main = [source(['Input Meter', 'Source'], 'Post Compressor'),
        h('div.mt-rows', {}, row(seq('ip', 1, 16)), row(seq('ip', 17, 32)), row(seq('ip', 33, 48)), row(seq('st', 1, 3)), noData())]; // prettier-ignore
      break;
    case 'fx':
      // The dedicated FX send busses, then the stereo FX returns (9.2).
      main = [h('div.mt-rows', {}, row(seq('fxs', 1, 4)), row(seq('fxr', 1, 8)), noData())];
      break;
    case 'mix':
      main = [source(['Mix Meter', 'Source'], 'Post Delay/Fader'),
        h('div.mt-rows', {}, row([...seq('mix', 1, 12), 'lr', ...seq('mtx', 1, 3)]), noData())]; // prettier-ignore
      break;
    case 'usb': {
      // USB inputs carry the name of the highest numbered channel patched to them (9.2).
      const patched = (n) => Object.keys(S.patch?.in ?? {}).filter((id) => S.patch.in[id] === `USB ${n}`).pop();
      const usbRow = (a, b, label) => ni(h('div.mt-row', {}, scale(), ...seq('', a, b).map((n) => cell('usb', label(n), false)), scale()));
      const inName = (n) => (patched(n) ? nm(patched(n)) : 'USB' + n);
      main = [h('div.mt-rows', {},
        h('div.pnl-h', {}, 'USB Inputs'), usbRow(1, 16, inName), usbRow(17, 32, inName),
        h('div.pnl-h', {}, 'USB Outputs'), usbRow(1, 16, (n) => 'USB' + n), usbRow(17, 32, (n) => 'USB' + n))]; // prettier-ignore
      break;
    }
    case 'rta': {
      const band = (t) => h('div.mt-band', {}, h('i'), h('span', {}, t));
      const dial = (label, lo, hi, a) => ni(h('div.mt-dialbox', {}, h('span', {}, label), h('i.mt-dial', { style: { transform: `rotate(${a}deg)` } }), h('div.mt-lohi', {}, h('small', {}, lo), h('small', {}, hi))));
      main = [
        ni(h('div.mt-rta', {}, h('div.mt-vlabel', {}, h('span', {}, '31 BAND 1/3 OCTAVE ANALYSER')),
          h('div.mt-rtarows', {}, h('div.mt-bands', {}, ...RTA_BANDS.map(band)), h('div.mt-bands', {}, ...RTA_BANDS.map(band))))),
        h('div.mt-rtaset', {}, h('div.mt-vlabel', {}, h('span', {}, 'RTA SETTINGS')),
          h('div.mt-sgrp', {}, dial('Average', 'Slow', 'Fast', 140)),
          h('div.mt-sgrp', {}, dial('Max / Peak', 'Slow', 'Fast', 140),
            ni(h('div.mt-sw3', {}, h('div.mt-sw3t', {}, h('i')), h('div.mt-lohi', {}, h('small', {}, 'Max'), h('small', {}, 'Off'), h('small', {}, 'Peak'))))),
          h('div.mt-sgrp.mt-sgrow', {}, dial('Trim', 'Lo', 'Hi', 40), ni(h('span.sqb.mt-lf', {}, 'LF', h('br'), 'Damping'))),
          h('div.mt-sgrp', {}, h('span', {}, 'Source'), ni(h('span.vbtn.mt-vsel', {}, 'PAFL')), h('span.vbtn.mt-vsel.mt-off', {}, 'None')),
          h('div.mt-sgrp', {}, ni(h('div.mt-ms', {}, h('span', {}, 'Mono'), h('span.on', {}, 'Stereo')))))]; // prettier-ignore
      break;
    }
    default: {
      // Chromatic Channel Metering (9.3): the factory defaults, as "Restore to Defaults" sets them.
      const ROWS = [['Upper Nominal Level', '12.0 dB', 'Orange', '#f58220', '#fff'], ['Nominal Level', '3.0 dB', 'Orange/ Yellow', '#f5a623', '#333'], ['Lower Nominal Level', '-20.0 dB', 'Green', '#7ed321', '#222'],
        ['Signal Presence', '-40.0 dB', 'Green/ Blue', '#2f6f6f', '#fff'], ["Active 'Open Mic'", '-50.0 dB', 'Blue', '#2a4fa8', '#fff']]; // prettier-ignore
      const box = (text, cls = '', style = {}) => h('span.mt-cbox ' + cls, { style }, text);
      main = [h('div.mt-chan', {},
        h('div.mt-ctable', {},
          h('div.mt-crow.mt-chead', {}, h('b', {}, 'Audio Signal State'), h('b', {}, 'Audio Level'), h('b', {}, 'Colour'), h('b', {}, 'Intensity')),
          ...ROWS.map(([state, level, colour, bg, fg]) => h('div.mt-crow', {}, h('b', {}, state),
            h('div', {}, h('em', {}, '>'), ni(box(level))), h('div', {}, ni(box(colour, 'mt-col', { background: bg, color: fg }))), h('div', {}, ni(box('Variable 2'))))),
          h('div.mt-crow.mt-inactive', {}, h('b', {}, 'Inactive'), h('div', {}, h('em', {}, '<'), box('-50.0 dB')), h('div', {}, box('Off')), h('div', {}, box('Fixed')))),
        ni(h('span.sqb.mt-restore', {}, 'Restore', h('br'), 'to', h('br'), 'Defaults')))]; // prettier-ignore
    }
  }

  const paint = () => {
    for (const b of bars) {
      b.fill.style.height = lvPos(S.meters.v[b.id]) * 100 + '%';
      if (!b.grFill) continue;
      const [gateGr, compGr] = S.meters.gr?.[b.id] ?? [0, 0];
      b.grFill.style.height = Math.max(0, Math.min(1, compGr / 30)) * 100 + '%'; // 0 to -30 dB, top down
      b.gate.classList.toggle('act', gateGr > 0);
    }
  };
  scope.on('meters', paint);
  paint();
  const tabs = h('div.sidetabs.mt-tabs', {}, ...TABS.map(([id, l1, l2, icon]) => {
    const ico = h('span.mt-ico');
    ico.innerHTML = icon;
    return h('button.stab' + (id === tab.mtTab ? '.active' : ''), { type: 'button', onclick: () => ((tab.mtTab = id), render()) }, ico, h('span', {}, l1), l2 ? h('span', {}, l2) : null);
  })); // prettier-ignore
  return [h('div.single', {}, tabs, h('div.mt-main.mt-' + tab.mtTab, {}, ...main))];
}
