// I/O screen key: the patching matrix (SQ Reference Guide V1.6, chapter 6).
// Far-left tabs Inputs / Outputs / Tie Lines, a second column of sub tabs, the socket type tabs
// across the top and the grid of patching blocks, laid out like the desk's.
// Working backing: S.patch (read from the desk) and the patchIn / patchOut messages. Everything
// the protocol map does not cover is drawn and marked "Not yet implemented".
import { S, ui, on, fire, send, val, has, h } from './core.js';
import { scope, tab, render, note, ni, tile } from './screen.js';

const NYI = 'Not yet implemented';
const SRC = { local: 'Local', slink: 'SLink', me: 'ME', usb: 'USB', ioport: 'I/O Port' };
const IN_TYPES = ['local', 'slink', 'usb', 'ioport'];
const OUT_TYPES = ['local', 'slink', 'me', 'usb', 'ioport'];
// Sockets per type. Local inputs: the 16 XLR sockets of the SQ-5 (the socket numbers of the ST and
// talkback sockets are not mapped); local outputs: 1-12, A, B = the first 14 slots of the desk's
// output patch table.
const COUNT_IN = { local: 16, slink: 128, usb: 32, ioport: 128 };
const COUNT_OUT = { local: 14, slink: 128, me: 40, usb: 32, ioport: 128 };
const LOCAL_OUT = [...Array.from({ length: 12 }, (_, i) => String(i + 1)), 'A', 'B'];
const PAGED = { slink: true, ioport: true }; // shown 32 at a time: touch the tab again for the next 32
const PAGE = 32;
const LEFT = [['inputs', 'Inputs'], ['outputs', 'Outputs'], ['tie', 'Tie Lines']]; // prettier-ignore
const SUB_IN = [['chan', 'Input Channel'], ['ext', 'Mix Ext In']]; // prettier-ignore
const SUB_OUT = [['ipdo', 'IP Direct Outputs'], ['mix', 'Mix Out'], ['fx', 'Rack FX'], ['mon', 'Monitor Out']]; // prettier-ignore
const TITLES = { inputs: 'Input Patch', outputs: 'Output Patch', tie: 'Tie Lines', slots: 'I/O' };

// Module state that must survive a re-render.
let patchOn = false; // the Patch switch
let sockPop = null; // open socket control pop-up: { dir, type, n, label }
const pg = {}; // page (0..3) of a paged socket type, per 'in:slink' / 'out:ioport' / 'tie:slink'
const scrolls = {}; // grid scroll position per view

// The desk switches Patch off whenever the I/O screen is left (Reference Guide 6.1).
on('ui:page', (p) => {
  if (p !== 'io') {
    patchOn = false;
    sockPop = null;
  }
});

/** Title bar text of the I/O screen for the current tab, as on the desk. */
export function ioTitle() {
  return TITLES[tab.io] ?? TITLES.inputs;
}

const nyi = () => fire('toast', NYI);
// Patch and name updates arrive in bursts: redraw the grid once per frame.
let queued = false;
function soon() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    if (ui.page === 'io') render();
  });
}
/** Red * with a specific hover text, for controls that only work in part. */
function star(el, text) {
  ni(el);
  el.title = `${NYI}: ${text}`;
  return el;
}
const vt = (text) => h('span.io-vt', {}, text);
const nameOf = (id) => S.names[id] ?? S.strips[id]?.label ?? id;
const kindIds = (...kinds) => S.meta.strips.filter((st) => kinds.includes(st.kind)).map((st) => st.id);

function setState(patch) {
  Object.assign(tab, patch);
  sockPop = null;
  render();
}

// -- sockets --
/** Socket columns (or tie line rows) of one type: [{ n, label }], n = 1-based socket number. */
function sockets(dir, type, pageKey) {
  if (dir === 'out' && type === 'local') return LOCAL_OUT.map((label, i) => ({ n: i + 1, label }));
  const count = (dir === 'in' ? COUNT_IN : COUNT_OUT)[type];
  let ns;
  if (PAGED[type]) {
    const first = (pg[pageKey] || 0) * PAGE;
    ns = Array.from({ length: PAGE }, (_, i) => first + i + 1);
  } else {
    ns = Array.from({ length: count }, (_, i) => i + 1);
    if (dir === 'in' && type === 'local' && S.patch) {
      // Local sockets above 16 that the desk reports as patched (ST, talkback: numbers not mapped to labels).
      const more = new Set();
      for (const src of Object.values(S.patch.in)) {
        const m = /^Local (\d+)$/.exec(src);
        if (m && +m[1] > count) more.add(+m[1]);
      }
      ns.push(...[...more].sort((a, b) => a - b));
    }
  }
  return ns.map((n) => ({ n, label: String(n) }));
}

/** The four page marks of the SLink and I/O Port tabs. */
const marks = (pageKey) => h('span.io-marks', {}, ...[0, 1, 2, 3].map((i) => h('i' + ((pg[pageKey] || 0) === i ? '.on' : ''))));

function sockNote(dir, type) {
  const parts = [];
  if (dir === 'out' && type !== 'local') parts.push('the patch state of these sockets is not read from the desk, so no block lights up (patching Mix Out from here is sent)');
  if (PAGED[type]) parts.push('the connection status of this port is not read from the desk');
  return parts.join('; ');
}

/** Socket type tabs across the top ("Input Sockets" / "Output Sockets"). */
function sockTabs(dir, key, types) {
  const pick = (type) => {
    const pageKey = `${dir}:${type}`;
    if (tab[key] === type && PAGED[type]) pg[pageKey] = ((pg[pageKey] || 0) + 1) % 4;
    setState({ [key]: type });
  };
  return h('div.io-socks', {},
    h('div.io-socklbl', {}, vt(dir === 'in' ? 'Input Sockets' : 'Output Sockets')),
    ...types.map((type) => {
      const sub = type === 'me' ? h('small', {}, 'SLink\u00a0\u00a0\u00a0I/O Port') : PAGED[type] ? h('small', {}, 'Not Connected') : h('small', {}, '\u00a0');
      const el = h('button.io-sk' + (tab[key] === type ? '.active' : ''), { type: 'button', onclick: () => pick(type) },
        h('b', {}, SRC[type]), sub, PAGED[type] ? marks(`${dir}:${type}`) : h('span.io-marks')); // prettier-ignore
      const text = sockNote(dir, type);
      return text ? star(el, text) : el;
    })); // prettier-ignore
}

// -- the patching matrix --
/**
 * view = { key, rows: [{ label, ni, note }], cols: [{ n, label }], isOn(row, col), used(col) | null,
 *          pick(row, col, lit), head(col) | null }
 * Corner (Patch), socket numbers and channel labels stay put; the blocks scroll under them.
 */
function matrix(view) {
  const { rows, cols } = view;
  const safe = val('sys', 'surf.safeio') !== false; // Safe I/O Patching off: no Patch button, always live
  scope.bind('sys', 'surf.safeio', (v) => (v !== false) !== safe && render());
  const live = () => !safe || patchOn;

  const corner = h('div.io-corner', {}, safe ? h('button.io-patch' + (patchOn ? '.on' : ''), { type: 'button', onclick: () => ((patchOn = !patchOn), render()) }, 'Patch') : null);
  const head = h('div.io-head', {}, ...cols.map((c, ci) => h('b' + (view.used && !view.used(c) ? '.free' : '') + (view.head ? '.tap' : ''), { 'data-c': ci }, c.label)));
  const labels = h('div.io-labels', {}, ...rows.map((r) => {
    const el = h('b', {}, h('span', {}, r.label));
    return r.ni ? ni(el) : r.note ? star(el, r.note) : el;
  })); // prettier-ignore
  const cells = h('div.io-cells' + (live() ? '.armed' : ''), { style: { gridTemplateColumns: `repeat(${cols.length}, 40px)` } });
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      const el = document.createElement('i');
      if (view.isOn(rows[r], cols[c])) el.className = 'on';
      if (rows[r].ni) el.title = NYI;
      el.setAttribute('data-r', r);
      el.setAttribute('data-c', c);
      cells.appendChild(el);
    }
  }
  cells.addEventListener('click', (e) => {
    const r = e.target.getAttribute('data-r'), c = e.target.getAttribute('data-c'); // prettier-ignore
    if (r === null || c === null) return;
    if (!live()) return fire('toast', 'Touch Patch to enable patching');
    view.pick(rows[+r], cols[+c], e.target.classList.contains('on'));
  });
  if (view.head) {
    head.addEventListener('click', (e) => {
      const c = e.target.getAttribute('data-c');
      if (c !== null) view.head(cols[+c]);
    });
  }
  // Keep the fixed header and labels in step with the scrolled blocks, and remember the position.
  const pos = (scrolls[view.key] ??= { x: 0, y: 0 });
  const sync = () => {
    head.scrollLeft = pos.x = cells.scrollLeft;
    labels.scrollTop = pos.y = cells.scrollTop;
  };
  cells.addEventListener('scroll', sync);
  requestAnimationFrame(() => {
    cells.scrollLeft = pos.x;
    cells.scrollTop = pos.y;
    head.scrollLeft = pos.x;
    labels.scrollTop = pos.y;
  });
  // Spacers let the header and labels scroll as far as the blocks do (which lose room to their scrollbars).
  head.append(h('em'));
  labels.append(h('em'));
  return h('div.io-mx', {}, h('div.io-top', {}, corner, head),
    h('div.io-bot', {}, labels, h('div.io-cellwrap', {}, cells, S.patch ? null : h('div.io-wait', {}, 'Patch not read from the desk yet.')))); // prettier-ignore
}

/** Mix rows as on the desk: Aux / Grp 1-12, Main LR, matrices; stereo ones as L and R. */
function mixRows() {
  const P = S.patch;
  const rows = [];
  for (const id of [...kindIds('mix'), 'lr', ...kindIds('mtx')]) {
    const stereo = !!P && P.out.some((o) => o.s === id && o.lr);
    for (const lr of stereo ? ['L', 'R'] : ['']) rows.push({ id, lr, label: nameOf(id) + (lr ? ' ' + lr : '') });
  }
  return rows;
}

/** Output patch slot of a local output socket (the only slots whose socket is mapped). */
const localOut = (P, col) => (P ? P.out.filter((o) => o.i === col.n - 1) : []);

function viewInputs() {
  const type = tab.ioSockIn;
  const P = S.patch;
  const cols = sockets('in', type, `in:${type}`);
  const base = { key: `in/${tab.ioIn}/${type}/${pg[`in:${type}`] || 0}`, cols };
  const inUse = new Set(P ? Object.values(P.in) : []);
  const used = (c) => inUse.has(`${SRC[type]} ${c.n}`);
  // Socket control pop-up: local and expander (SLink) sockets only.
  const head = type === 'local' || type === 'slink' ? (c) => ((sockPop = { dir: 'in', type, n: c.n, label: c.label }), render()) : null;
  if (tab.ioIn === 'ext') {
    // Mix external inputs: not in the protocol map.
    return { ...base, rows: mixRows().map((r) => ({ ...r, ni: true })), isOn: () => false, used, head, pick: nyi };
  }
  // The desk's input patch is read for the mono input channels only.
  const rows = kindIds('ip', 'st').map((id) => ({ id, label: nameOf(id), note: S.strips[id].kind === 'st' ? 'the patch of stereo channels is not read from the desk, so no block lights up (patching from here is sent)' : '' }));
  return {
    ...base, rows, used, head,
    isOn: (r, c) => !!P && P.in[r.id] === `${SRC[type]} ${c.n}`,
    pick: (r, c, lit) => {
      if (lit) return fire('toast', `${NYI}: removing a patch (patch another socket to this channel instead)`);
      // A patch changes live audio on the desk: ask once more, on top of the Patch switch.
      if (!confirm(`Patch ${SRC[type]} ${c.label} to ${r.label}?`)) return;
      send({ t: 'patchIn', src: type, socket: c.n, s: r.id });
      fire('toast', `Input patch sent: ${SRC[type]} ${c.label} to ${r.label}`);
    },
  }; // prettier-ignore
}

function viewOutputs() {
  const type = tab.ioSockOut;
  const P = S.patch;
  const cols = sockets('out', type, `out:${type}`);
  const local = type === 'local';
  const base = {
    key: `out/${tab.ioOut}/${type}/${pg[`out:${type}`] || 0}`, cols,
    used: local ? (c) => localOut(P, c).length > 0 : null,
    // Socket control pop-up (Polarity) for local and expander sockets.
    head: type === 'local' || type === 'slink' ? (c) => ((sockPop = { dir: 'out', type, n: c.n, label: c.label }), render()) : null,
    isOn: (r, c) => local && !!r.id && localOut(P, c).some((o) => o.s === r.id && o.lr === (r.lr || '')),
  }; // prettier-ignore
  if (tab.ioOut === 'mix') {
    // patchOut is known for the mixes and Main LR, and carries the left (or mono) side only.
    const can = (r) => (S.strips[r.id].kind === 'mix' || r.id === 'lr') && r.lr !== 'R';
    return {
      ...base, rows: mixRows().map((r) => ({ ...r, ni: !can(r) })),
      pick: (r, c, lit) => {
        if (!can(r)) return nyi();
        if (lit) return fire('toast', `${NYI}: removing a patch (patch another mix to this socket instead)`);
        if (!confirm(`Patch ${r.label} to ${SRC[type]} ${c.label}?`)) return;
        send({ t: 'patchOut', s: r.id, dest: type, socket: c.n });
        fire('toast', `Output patch sent: ${r.label} to ${SRC[type]} ${c.label}`);
      },
    }; // prettier-ignore
  }
  if (tab.ioOut === 'ipdo') return { ...base, rows: kindIds('ip', 'st').map((id) => ({ id, lr: '', label: nameOf(id) })), pick: nyi };
  if (tab.ioOut === 'fx') return { ...base, rows: kindIds('fxr').map((id) => ({ id, lr: '', label: nameOf(id) })), pick: nyi };
  // Monitor Out: the PAFL, talkback and listen outputs (Reference Guide 6.1). Their rows are not in the protocol map.
  return { ...base, rows: ['PAFL', 'Talkback', 'Listen'].map((label) => ({ id: null, label, ni: true })), pick: nyi };
}

function viewTie() {
  const from = tab.ioTie, type = tab.ioSockOut; // prettier-ignore
  const P = S.patch;
  const cols = sockets('out', type, `out:${type}`);
  const rows = sockets('in', from, `tie:${from}`).map((s) => ({ n: s.n, label: `${SRC[from]} ${s.label}` }));
  const local = type === 'local';
  return {
    key: `tie/${from}/${pg[`tie:${from}`] || 0}/${type}/${pg[`out:${type}`] || 0}`, rows, cols,
    used: local ? (c) => localOut(P, c).length > 0 : null,
    head: type === 'local' || type === 'slink' ? (c) => ((sockPop = { dir: 'out', type, n: c.n, label: c.label }), render()) : null,
    // The desk's patch table names a local input socket as the source of a tie line.
    isOn: (r, c) => local && from === 'local' && localOut(P, c).some((o) => o.txt === `Local In ${r.n}`),
    pick: nyi,
  }; // prettier-ignore
}

// -- socket control pop-up (Reference Guide 6.8) --
function socketPopup() {
  const { dir, type, n, label } = sockPop;
  const close = () => ((sockPop = null), render());
  let kids;
  if (dir === 'in') {
    // Preamp controls are addressed through a channel patched to this socket.
    const want = `${SRC[type]} ${n}`;
    const ch = S.patch ? Object.keys(S.patch.in).find((id) => S.patch.in[id] === want) : null;
    const hold = (el) => h('div.inkey', {}, h('span', {}, '(Hold)'), el);
    if (ch && has(ch, 'gain')) {
      kids = [hold(tile(ch, 'phantom', '48V', 'red')), tile(ch, 'pad', 'Pad'), tile(ch, 'gain', 'Gain')];
    } else {
      const why = 'no input channel is patched to this socket, and the app reaches a preamp only through its channel';
      kids = [hold(star(h('span.sqb.red', {}, '48V'), why)), star(h('span.sqb', {}, 'Pad'), why),
        star(h('div.tile', {}, h('span', {}, 'Gain'), h('div.vb', {}, h('b', {}, '--'), h('u', {}, h('i')))), why)]; // prettier-ignore
    }
  } else {
    kids = [ni(h('button.sqb', { type: 'button', onclick: nyi }, 'Polarity'))];
  }
  return h('div.io-dim', { onclick: (e) => e.target === e.currentTarget && close() },
    h('div.io-pop', {},
      h('button.io-x', { type: 'button', title: 'Close', onclick: close }, 'X'),
      h('div.io-pop-t', {}, `${SRC[type]} ${dir === 'in' ? 'Input' : 'Output'} ${label}`),
      h('div.io-pop-b', {}, ...kids))); // prettier-ignore
}

// -- this app's own view: the rest of the output patch table --
function slotsView() {
  const P = S.patch;
  if (!P) return [note('Patch not read from the desk yet.')];
  const srcName = (o) => (o.s ? nameOf(o.s) + (o.lr ? ' ' + o.lr : '') : o.txt);
  return [h('div.patch', {}, ...P.out.filter((o) => o.i >= LOCAL_OUT.length).map((o) => h('span.pcell', {}, h('b', {}, `Slot ${o.i + 1}`), h('i', {}, srcName(o))))),
    note('Not a desk screen: this app\'s own list of the rest of the desk\'s output patch table (SLink, USB, ME, direct outputs, tie lines), read live. Which slot is which socket is not mapped yet, so these patches cannot be shown in the grid.')]; // prettier-ignore
}

export function pageIo() {
  if (!['inputs', 'outputs', 'tie', 'slots'].includes(tab.io)) tab.io = 'inputs';
  tab.ioIn ??= 'chan';
  tab.ioOut ??= 'mix';
  tab.ioTie ??= 'local';
  tab.ioSockIn ??= 'local';
  tab.ioSockOut ??= 'local';
  scope.on('patch', soon);
  scope.on('name', soon);

  const left = h('div.io-ltabs', {},
    ...LEFT.map(([id, label]) => h('button.io-lt' + (tab.io === id ? '.active' : ''), { type: 'button', onclick: () => setState({ io: id }) }, vt(label))),
    h('button.io-lt.io-own' + (tab.io === 'slots' ? '.active' : ''), { type: 'button', title: 'Not a desk screen: this app\'s own list of the unmapped output patch slots', onclick: () => setState({ io: 'slots' }) }, vt('Slots (app)'))); // prettier-ignore

  if (tab.io === 'slots') return [h('div.io', {}, left, h('div.io-app', {}, ...slotsView()))];

  let subs, socks, view;
  const subBtn = (key, id, label, extra) => h('button.io-st' + (tab[key] === id ? '.active' : ''), { type: 'button', onclick: () => setState({ [key]: id }) }, vt(label), extra);
  if (tab.io === 'inputs') {
    subs = SUB_IN.map(([id, label]) => {
      const el = subBtn('ioIn', id, label);
      return id === 'ext' ? ni(el) : el;
    });
    socks = sockTabs('in', 'ioSockIn', IN_TYPES);
    view = viewInputs();
  } else if (tab.io === 'outputs') {
    subs = SUB_OUT.map(([id, label]) => {
      const el = subBtn('ioOut', id, label);
      return id === 'mix' ? el : star(el, 'patching from this tab (patches to local sockets are shown)');
    });
    socks = sockTabs('out', 'ioSockOut', OUT_TYPES);
    view = viewOutputs();
  } else {
    // Tie Lines: the sub tabs are the input socket types; SLink and I/O Port page like the top tabs.
    subs = IN_TYPES.map((type) => {
      const pageKey = `tie:${type}`;
      const el = h('button.io-st' + (tab.ioTie === type ? '.active' : ''), { type: 'button', onclick: () => {
        if (tab.ioTie === type && PAGED[type]) pg[pageKey] = ((pg[pageKey] || 0) + 1) % 4;
        setState({ ioTie: type });
      } }, vt(SRC[type]), PAGED[type] ? marks(pageKey) : null); // prettier-ignore
      return star(el, 'patching tie lines (tie lines from local inputs to local outputs are shown)');
    });
    socks = sockTabs('out', 'ioSockOut', OUT_TYPES);
    view = viewTie();
  }
  return [h('div.io', {}, left, h('div.io-stabs', {}, ...subs), h('div.io-main', {}, socks, matrix(view)), sockPop ? socketPopup() : null)];
}
