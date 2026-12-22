// Utility screen key (SQ Reference Guide V1.6: 4.6 and 4.9, 11.6, 13 to 17.3).
// Left menu General / Data / USB Utility / SQ Drive / Auto Mic Mixer with the desk's top tabs.
// Hardly any of this is in the MixPad protocol map: the pages are drawn like the desk's and every
// control without working backing is marked "Not yet implemented". Live today: firmware version and
// IP address (Diagnostics) and the SQ scene list (Data > Scenes). The protocol monitor at the end
// of the left menu is this app's own tool, not a desk screen.
import { S, fire, send, h } from './core.js';
import { scope, tab, render, note, ni, btn, tint, topTabs } from './screen.js';

const NYI = 'Not yet implemented';
const MENU = [['general', 'General'], ['data', 'Data'], ['usb', 'USB Utility'], ['drive', 'SQ Drive'], ['amm', 'Auto Mic Mixer'], ['monitor', 'Protocol Monitor (app)']]; // prettier-ignore
const GENERAL = [['diag', 'Diagnostics'], ['cal', 'Calibration'], ['midi', 'MIDI'], ['addons', 'Add-ons']]; // prettier-ignore
const DATA = [['shows', 'Shows'], ['scenes', 'Scenes'], ['libs', 'Libraries'], ['sync', 'Sync']]; // prettier-ignore
const USB = [['status', 'Status/Format'], ['fw', 'Firmware Update']]; // prettier-ignore
const DRIVE = [['stereo', 'Stereo'], ['multi', 'Multitrack']]; // prettier-ignore
const AMM = [['overview', 'Overview'], ['assign', 'Input Assign'], ['setup', 'Setup']]; // prettier-ignore
// Title bar text per page, as on the desk (USB Utility and Calibration are not shown in the guide).
const TITLES = {
  general: { diag: 'Diagnostics', cal: 'Calibration', midi: 'MIDI', addons: 'Add-ons' },
  data: { shows: 'Show Manager', scenes: 'Scenes', libs: 'Libraries', sync: 'Sync' },
  usb: { status: 'USB Utility', fw: 'USB Utility' },
  drive: { stereo: 'Stereo', multi: 'Multitrack' },
  amm: { overview: 'AMM Overview', assign: 'AMM Input Assign', setup: 'AMM Setup' },
};
const SUBKEY = { general: 'utGen', data: 'utData', usb: 'utUsb', drive: 'utDrive', amm: 'utAmm' };
// Add-ons as listed on the desk's Add-ons page (Reference Guide chapter 16).
const ADDONS = ['De-Esser', 'Bucket Brigade Delay', 'Echo', 'Hypabass', 'Bus - Compressor', 'OptTronik - Compressor'];
const ADDON_TEXT = { 'OptTronik - Compressor': 'Inspired by a legendary tube-driven, electro-optical levelling amplifier, OptTronik\'s smooth, musical \'2A-style compression makes it perfect for many sources, including vocals and bass guitar.' };

let monOn = false; // protocol monitor capture, kept across page changes

/** Title bar text of the Utility screen for the current page, as on the desk. */
export function utilityTitle() {
  if (tab.utility === 'monitor') return 'Protocol Monitor';
  return TITLES[tab.utility]?.[tab[SUBKEY[tab.utility]]] ?? 'Utility';
}

// -- drawing helpers --
const nyi = () => fire('toast', NYI);
/** Desk button with no backing. */
const nb = (label, cls = '') => ni(h('button.sqb ' + cls, { type: 'button', onclick: nyi }, label));
/** Black value window with no backing. */
const nwin = (text = '--', cls = '') => ni(h('div.ut-win ' + cls, { onclick: nyi }, text));
/** Red * with a specific hover text. */
function star(el, text) {
  ni(el);
  el.title = `${NYI}: ${text}`;
  return el;
}
const box = (cls, ...kids) => h('div.ut-box ' + (cls || ''), {}, ...kids);
const lbl = (text, ...kids) => h('div.ut-lbl', {}, h('span', {}, text), ...kids);
/** List panel with a navy header, as on the Data pages. */
const listPanel = (title, list, live) => h('div.pnl.ut-lp', {}, live ? h('div.pnl-h', {}, title) : ni(h('div.pnl-h', {}, title)), list);
/** Transport key: the symbol is drawn in CSS. */
const tkey = (icon, cls = '') => ni(h('button.sqb.ut-tk ' + cls, { type: 'button', onclick: nyi }, h('i.ut-ic.ut-ic-' + icon)));
const meter = (text) => h('div.ut-mtr', {}, h('i'), h('span', {}, text || ''));

// -- General --
function diagnostics() {
  const fw = h('b'), ip = h('b'); // prettier-ignore
  const paint = () => {
    fw.textContent = S.conn.fw || '--';
    ip.textContent = S.conn.mode === 'desk' && S.conn.host ? S.conn.host : '--';
  };
  scope.on('conn', paint);
  paint();
  const unk = () => ni(h('b', {}, '--'));
  const ROWS = [['Core temp:'], ['Core voltage:'], ['DAC temp:'], ['Fan speed:'], ['MAC1:'], ['MAC2:'], ['Fader Version:'], ['Firmware Version:', fw], ['Build:'], ['IP Address:', ip], ['Active Image:'], ['Bootloader Version:']]; // prettier-ignore
  return box('ut-diag', ...ROWS.map(([label, el]) => h('div.ut-drow', {}, h('span', {}, label), el ?? unk())),
    h('div.ut-drow.ut-dna', {}, h('span', {}, 'DNA:'), unk())); // prettier-ignore
}

function calibration() {
  // The guide (17.3) names only the Calibrate button; the rest of the page is not shown in it.
  return box('ut-center', nb('Calibrate', 'ut-wide'));
}

function midi() {
  const KEYS = [['Back', 'rew', 'yel'], ['Stop', 'stop', 'cyan'], ['Play', 'play', 'grn'], ['Pause', 'pause', ''], ['Rec /Arm', 'rec', 'redb'], ['Fwd', 'ff', 'yel']]; // prettier-ignore
  return h('div.ut-stack', {},
    box('ut-mmc', h('div.ut-h', {}, 'MMC Controls'),
      h('div.ut-row', {}, ...KEYS.map(([label, icon, cls]) => h('div.ut-key', {}, h('span', {}, label), tkey(icon, cls))))),
    box('ut-midi',
      h('div.ut-row', {},
        lbl('MIDI Channel', nwin('--', 'ut-w70')),
        lbl('MIDI DAW Control Channel', ni(h('b.ut-plain', {}, '--'))),
        lbl('NRPN Fader Law', nwin('--', 'ut-w170'))),
      h('div.ut-row', {}, nb('Apply', 'ut-ac'), nb('Cancel', 'ut-ac')))); // prettier-ignore
}

function addons() {
  tab.utAddon ??= 0;
  const list = h('div.ut-list', {}, ...ADDONS.map((name, i) => h('div.ut-item' + (i === tab.utAddon ? '.sel' : ''), { onclick: () => ((tab.utAddon = i), render()) },
    h('span', {}, name), star(h('i.ut-chk'), 'whether this add-on is activated is not read from the desk')))); // prettier-ignore
  return h('div.ut-stack', {},
    box('ut-addons', list, h('div.ut-addinfo', {}, ADDON_TEXT[ADDONS[tab.utAddon]] ?? '')),
    h('div.ut-addrow', {}, nb('Enter Add-on Key', 'ut-addkey'),
      h('div.ut-addtxt', {}, h('span', {}, 'Add-ons available from shop.allen-heath.com'), h('div.ut-dna', {}, 'DNA:\u00a0', ni(h('b', {}, '--')))))); // prettier-ignore
}

// -- Data --
function shows() {
  return h('div.ut-cols', {},
    h('div.ut-acts', {},
      lbl('From USB', nb('Recall', 'ut-act')),
      lbl('To USB', nb('Store New', 'ut-act')),
      lbl('Existing USB Show', nb('Overwrite', 'ut-act'))),
    h('div.pnl.ut-name', {}, h('div.pnl-h', {}, 'Name'),
      h('div.pnl-b', {},
        h('span', {}, 'Name (Touch to rename):'),
        ni(h('div.ut-namefield', { onclick: nyi }, '\u00a0')),
        h('div.ut-stores', {}, 'A show stores:', h('br'), '\u2022 Current settings', h('br'), '\u2022 All scenes', h('br'), '\u2022 All libraries'))),
    listPanel('USB Shows', h('div.ut-list'))); // prettier-ignore
}

function scenes() {
  // SQ Scenes is live (the desk's scene list); everything that touches the USB drive is not.
  tab.utScene ??= S.sceneSelected || S.sceneCurrent || 1;
  const list = h('div.ut-list');
  const toSqText = h('span');
  const toSq = nb(toSqText, 'ut-act');
  const stored = () => S.scenes[tab.utScene - 1] !== null && S.scenes[tab.utScene - 1] !== undefined;
  const paint = () => {
    list.replaceChildren(...S.scenes.map((name, i) => h('div.ut-item' + (i + 1 === tab.utScene ? '.sel' : ''), { onclick: () => ((tab.utScene = i + 1), paint()) }, h('span', {}, `${i + 1}) ${name ?? ''}`))));
    toSqText.textContent = stored() ? '< Overwrite SQ' : '< To SQ'; // "To SQ" for an empty slot (Reference Guide 11.6)
  };
  scope.on('scenes', paint);
  paint();
  requestAnimationFrame(() => {
    const sel = list.querySelector('.sel');
    if (sel) list.scrollTop = sel.offsetTop - 100;
  });
  return h('div.ut-cols', {},
    listPanel('SQ Scenes', list, true),
    h('div.ut-xfer', {}, toSq, nb('To USB >', 'ut-act'), nb('Delete >', 'ut-act ut-low')),
    listPanel('USB Scenes', h('div.ut-list'))); // prettier-ignore
}

function libraries() {
  return h('div.ut-cols', {},
    listPanel('SQ Libraries', h('div.ut-list')),
    h('div.ut-xfer', {}, nb('< To SQ', 'ut-act'), nb('To USB >', 'ut-act'), nb('Delete >', 'ut-act ut-low')),
    listPanel('USB Libraries', h('div.ut-list'))); // prettier-ignore
}

function sync() {
  return h('div.ut-sync', {},
    h('div.ut-syncpic', {}, h('div.ut-desk', {}, h('i'), h('u')), h('div.ut-arrows', {}, h('span', {}, '< < < <'), h('span', {}, '> > > >')), h('div.ut-tablet')),
    h('div.ut-h', {}, 'Connect to a device'),
    nb('Sync Mode', 'grn ut-syncbtn')); // prettier-ignore
}

// -- USB Utility --
// The guide shows neither tab: it only says that Status/Format has two status windows and a Format
// button, and that Firmware Update shows the version found on the drive and an Update button
// (chapter 3). Those are drawn and nothing more.
const usbStatus = () => box('ut-center', h('div.ut-row', {}, nwin('--', 'ut-w170'), nwin('--', 'ut-w170')), nb('Format', 'ut-wide'));
const usbFirmware = () => box('ut-center', nwin('--', 'ut-w170'), nb('Update', 'ut-wide'));

// -- SQ Drive --
const times = (load, errors) => h('div.ut-times', {},
  h('span', {}, 'Elapsed:'), ni(h('b', {}, '--:--:--')), h('span', {}, 'Remaining:'), ni(h('b', {}, '--:--:--')),
  h('span', {}, load), ni(h('b.ut-load', {}, h('i'))), errors ? h('span', {}, 'Errors:') : h('span'), errors ? ni(h('b', {}, '--')) : h('span')); // prettier-ignore
const position = () => ni(h('div.ut-pos', { onclick: nyi }));

function driveStereo() {
  return h('div.ut-stack', {},
    box('ut-rec',
      h('div.ut-files', {}, lbl('Stereo Record', nwin('\u00a0', 'ut-file'))),
      star(h('div.ut-mpair', {}, meter(), meter()), 'record meters'),
      h('div.ut-tcol', {}, h('div.ut-row', {}, tkey('stop', 'cyan'), tkey('playpause'), tkey('rec')), times('USB Record Load:', true))),
    box('ut-play',
      h('div.ut-files', {}, lbl('Stereo Playback', nwin('\u00a0', 'ut-file')), lbl('Playback Mode', nwin('--', 'ut-file'))),
      star(h('div.ut-mpair', {}, meter(), meter()), 'playback meters'),
      h('div.ut-tcol', {}, h('div.ut-row', {}, tkey('rew'), tkey('stop'), tkey('playpause'), h('span.ut-gap'), tkey('ff')), times('USB Playback Load:', false)),
      position())); // prettier-ignore
}

function driveMulti() {
  const bank = (from) => h('div.ut-mrow', {}, ...Array.from({ length: 16 }, (_, i) => h('div.ut-mtr.num', {}, h('i'), h('span'), h('em', {}, String(from + i)))));
  return h('div.ut-stack', {},
    star(box('ut-mbank', bank(1), bank(17)), 'USB record and playback meters'),
    box('ut-play ut-mt',
      h('div.ut-files', {}, lbl('Touch to select track', nwin('\u00a0', 'ut-file')), lbl('Playback Mode', nwin('--', 'ut-file'))),
      h('div.ut-tcol', {}, h('div.ut-row', {}, tkey('rew', 'yel'), tkey('stop', 'cyan'), tkey('playpause', 'grn'), tkey('rec'), tkey('ff', 'yel')), times('USB Playback Load:', true)),
      position())); // prettier-ignore
}

// -- Auto Mic Mixer --
/** The two AMM overview boxes (gain meters per slot in blocks of 8, In/Out key on the lower edge). */
function ammBanks() {
  const bank = (n) => h('div.ut-amm.a' + n, {},
    h('div.ut-ammbars', {}, ...Array.from({ length: 24 }, (_, i) => h('i' + (i % 8 === 7 ? '.end' : '')))),
    nb('--', 'ut-inout')); // prettier-ignore
  return star(h('div.ut-ammtop', {}, bank(1), bank(2)), 'AMM gain metering and bank selection');
}

function ammOverview() {
  const strip = (n) => h('div.ut-astrip', {}, nb('--', 'ut-onoff'),
    h('div.ut-afad', {}, h('div.ut-afcol', {}, nwin('--', 'ut-prio'), h('div.ut-atrack', {}, h('i'))), h('div.ut-again')),
    h('div.ut-aname', {}, `${n}:`)); // prettier-ignore
  return h('div.ut-stack', {}, ammBanks(), h('div.ut-astrips', {}, ...Array.from({ length: 8 }, (_, i) => strip(i + 1))));
}

function ammAssign() {
  tab.utAmmSel ??= 1;
  const chans = S.meta.strips.filter((st) => st.kind === 'ip').map((st) => h('div.ut-chan', { title: NYI }, h('i', { style: tint(st.id) }), h('span', {}, S.names[st.id] ?? st.label)));
  const slots = Array.from({ length: 24 }, (_, i) => h('div.ut-slot', { title: NYI }, h('span', {}, `Spacer ${i + 1}`)));
  const selBtn = (n) => h('button.ut-seg' + (tab.utAmmSel === n ? '.on' : ''), { type: 'button', onclick: () => ((tab.utAmmSel = n), render()) }, String(n));
  return h('div.ut-assign', {},
    h('div.ut-acol', {},
      star(h('div.ut-chanwrap', {}, h('div.ut-chans', {}, ...chans)), 'drag and drop of input channels to AMM slots'),
      star(h('div.ut-slots', {}, h('div.ut-slotrow', {}, ...slots), h('b', {}, `AMM ${tab.utAmmSel}`)), 'AMM slot assignments are not read from the desk')),
    h('div.ut-aside', {},
      lbl('Number of AMMs', ni(h('div.ut-drop', { onclick: nyi }, h('b', {}, '--'), h('i', {}, 'v')))),
      ni(h('div.ut-segs', {}, selBtn(1), selBtn(2))),
      nb('Clear', 'ut-clear'))); // prettier-ignore
}

function ammSetup() {
  // Side chain filter graph: the desk's axes, no curve (HPF and LPF are not read from the desk).
  const W = 256, H = 150, x = (f) => (Math.log10(f / 20) / 3) * W, y = (db) => ((3 - db) / 27) * H; // prettier-ignore
  const FREQS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 20000];
  const graph = h('div.ut-graph');
  graph.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    FREQS.map((f) => `<line x1="${x(f).toFixed(1)}" x2="${x(f).toFixed(1)}" y1="0" y2="${H}" stroke="#fff" stroke-opacity="0.22"/>`).join('') +
    [0, -6, -12, -20].map((db) => `<line x1="0" x2="${W}" y1="${y(db).toFixed(1)}" y2="${y(db).toFixed(1)}" stroke="#fff" stroke-opacity="0.3"/><text x="3" y="${(y(db) - 2).toFixed(1)}" fill="#fff" font-size="9">${db}</text>`).join('') +
    [[20, '20'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k']].map(([f, t]) => `<text x="${(x(f) + 2).toFixed(1)}" y="${H - 3}" fill="#fff" font-size="9">${t}</text>`).join('') +
    '</svg>'; // prettier-ignore
  return h('div.ut-stack', {}, ammBanks(),
    h('div.ut-sc', {},
      h('div.ut-ff', {}, h('span', {}, 'Follow Fader'), nb('--', 'ut-onoff')),
      h('div.ut-sccol', {}, h('div.ut-h', {}, 'AMM SIDE CHAIN FILTER'), star(graph, 'side chain filter response')),
      h('div.ut-scv', {}, lbl('HPF', nwin('--', 'ut-w70')), lbl('LPF', nwin('--', 'ut-w70'))))); // prettier-ignore
}

// -- this app's own tool: protocol monitor with raw send --
function monitor() {
  const log = h('pre.monitor.ut-mon');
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
  return [h('div.ut-app', {}, h('h4', {}, 'Protocol monitor (app diagnostics, not a desk screen)'),
    h('div.row', {}, h('label', {}, enable, ' capture frames'), hex, btn('Send raw', () => confirm('Send these raw bytes to the desk?') && send({ t: 'raw', hex: hex.value }), 'danger')),
    log, note('TX = sent by this app. RX = DSP frames from the desk; "(unmapped)" marks frames outside the parameter table, which is how new functions get found. Shows, libraries, firmware, SQ-Drive and AMM are not in the protocol map.'))]; // prettier-ignore
}

const PAGES = {
  general: [GENERAL, { diag: diagnostics, cal: calibration, midi, addons }],
  data: [DATA, { shows, scenes, libs: libraries, sync }],
  usb: [USB, { status: usbStatus, fw: usbFirmware }],
  drive: [DRIVE, { stereo: driveStereo, multi: driveMulti }],
  amm: [AMM, { overview: ammOverview, assign: ammAssign, setup: ammSetup }],
};

export function pageUtility() {
  if (!MENU.some(([id]) => id === tab.utility)) tab.utility = 'general';
  const menu = h('div.sidetabs.ut-menu', {}, ...MENU.map(([id, label]) => h('button.stab' + (id === tab.utility ? '.active' : '') + (id === 'monitor' ? '.ut-own' : ''),
    { type: 'button', title: id === 'monitor' ? 'Not a desk screen: this app\'s own protocol monitor' : '', onclick: () => ((tab.utility = id), render()) }, label))); // prettier-ignore
  let content;
  if (tab.utility === 'monitor') content = monitor();
  else {
    const [TABS, fns] = PAGES[tab.utility];
    const key = SUBKEY[tab.utility];
    if (!fns[tab[key]]) tab[key] = TABS[0][0];
    const tabs = topTabs(key, TABS);
    // Data: Shows, Scenes and Libraries sit under one "USB" bracket on the desk.
    content = [tab.utility === 'data' ? h('div.ut-dtabs', {}, tabs, h('span.ut-usb', {}, 'USB')) : tabs, fns[tab[key]]()];
  }
  return [h('div.single.ut', {}, menu, h('div.ut-body', {}, ...content))];
}
