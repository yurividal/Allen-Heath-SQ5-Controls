// Routing screen, laid out like the desk's (SQ Reference Guide V1.6, chapter 8, and photos of an SQ-5).
// Views: bank (8 channels of the layer), Sends, Ch/Mix Settings, DCA/MG Assign, Matrix View, plus the
// DCA / Mute Group "View" window and the Name / Colour pop-up.
// Live: Main LR assign / pan / level, mix and FX send levels and on/off, "All On" / "All Off" of an
// Aux or FX send, DCA and mute group membership (read only), names and colours.
// Everything the protocol table has no key for is drawn like the desk's and marked with ni().
import { S, ui, on, setUi, has, pmeta, setParam, toggle, fmt, toPos, h, layers } from './core.js'; // prettier-ignore
import { scope, tab, render, ni, btn, tint, panel, tile, nameEditor } from './screen.js';

const CH_KINDS = ['ip', 'st', 'fxr']; // strips that feed mixes: the only ones with send parameters
const SEND_KINDS = [...CH_KINDS, 'grp', 'mix', 'lr', 'mtx']; // strips that have a Sends / Matrix View
// Caption of the settings button under the channel name (8.1, 8.2).
const SET_BTN = { ip: 'Dir Out', st: 'Dir Out', grp: 'Group', mix: 'Aux Snd', fxs: 'FX Snd', lr: 'Main Snd', mtx: 'Matrix' };
const CHMIX_KINDS = ['ip', 'st', 'grp', 'mix', 'fxs', 'lr']; // the manual describes no settings page behind "Matrix"

const kindOf = (s) => S.strips[s]?.kind;
const nm = (id) => (id === 'lr' && (S.names.lr ?? 'LR') === 'LR' ? 'MainLR' : S.names[id] ?? S.strips[id]?.label ?? id);
/** True when the desk's output patch shows this mix feeding a left and a right socket. */
const stereo = (id) => !!S.patch?.out?.some((o) => o.s === id && o.lr);
const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// The Routing key always opens the bank view (chapter 8, first paragraph).
on('ui:page', (p) => {
  if (p !== 'routing') return;
  tab.rtView = 'bank';
  tab.rtGroup = null;
  tab.rtName = false;
});

/** The view actually shown for strip `s`: falls back when the strip type has no such page. */
function viewFor(s) {
  const kind = kindOf(s);
  let v = tab.rtView ?? 'bank';
  if (v === 'chmix' && !CHMIX_KINDS.includes(kind)) v = 'sends';
  if (v === 'dcamg' && (kind === 'dca' || kind === 'mg')) v = 'bank';
  if (v === 'sends' && !SEND_KINDS.includes(kind)) v = 'bank';
  return v;
}

/** Title bar text of the current Routing view, as the desk shows it. */
export function routingTitle() {
  const v = viewFor(ui.sel);
  if (v === 'sends') return kindOf(ui.sel) === 'mtx' ? 'Matrix View' : 'Sends';
  return { bank: 'Routing', chmix: 'Ch/Mix Settings', dcamg: 'DCA/MG Assign' }[v] ?? 'Routing';
}
/** Back to the bank view (for the Routing key when the page is already open). */
export function routingHome() {
  tab.rtView = 'bank';
  tab.rtGroup = null;
  tab.rtName = false;
  if (ui.page === 'routing') render();
}

// Group membership arrives as 'grp' events; widgets repaint themselves instead of a full render,
// so scroll positions survive. Reset on every render.
let painters = [];
const addPainter = (s, fn) => (painters.push([s, fn]), fn());
const bitsOf = (s, which) => (S.groups[s] || [0, 0])[which] || 0;
let raf = 0;
const soon = () => (raf ||= requestAnimationFrame(() => ((raf = 0), ui.page === 'routing' && render())));
let sendScroll = 0; // horizontal position of the Sends columns, kept across channel changes

// ---- small widgets ----
const hd = (text) => h('div.rt-h', {}, text);
/** Button face without backing: drawn like the desk's, never clickable. */
const sBtn = (text, cls) => h('span.sqb ' + cls, {}, text);
const staticTile = (label, text = '--') => ni(h('div.tile.rt-static', {}, h('span', {}, label), h('div.vb', {}, h('b', {}, text), h('u', {}, h('i')))));
const arc = () => h('div.rt-arc', {}, h('i'));
/** Pan / balance arc bound to a parameter; behaves like a value box (touch, wheel, drag). */
function panTile(s, k, label) {
  const el = tile(s, k, label, 'rt-pant');
  if (!el) return null;
  const a = arc();
  el.append(a);
  scope.bind(s, k, (v) => {
    a.firstChild.style.transform = `rotate(${((v ?? 0) / 100) * 42}deg)`;
    el.title = fmt(s, k, v);
  });
  return el;
}
const panStatic = (label) => ni(h('div.tile.rt-pant.rt-static', {}, h('span', {}, label), arc()));
function onBtn(s, k) {
  const el = h('button.sqb.rt-on', { type: 'button', onclick: () => toggle(s, k) });
  scope.bind(s, k, (v) => {
    el.textContent = v === null ? '--' : v ? 'On' : 'Off';
    el.classList.toggle('on', !!v);
  });
  return el;
}
const slot = (...kids) => h('div.rt-slot', {}, ...kids);
const lab = (text, ...kids) => h('div.inkey.rt-lab', {}, h('span', {}, text), h('div.row', {}, ...kids));

/** One send bar of the overview: height = send level, filled = assigned, outline = unassigned. */
function bar(s, lk, ok) {
  const fill = h('i');
  const el = h('div.rt-bar', {}, fill);
  if (!lk || !has(s, lk)) return h('div.rt-bar.none');
  const meta = pmeta(s, lk);
  scope.bind(s, lk, (v) => (fill.style.height = Math.round(toPos(meta, v) * 100) + '%'));
  if (has(s, ok)) scope.bind(s, ok, (v) => el.classList.toggle('off', v === false));
  // Green = pre fade, pink = post fade, as on the desk.
  const pk = ok ? ok.replace('on.', 'pre.') : null;
  if (pk && pk !== ok && has(s, pk)) scope.bind(s, pk, (v) => el.classList.toggle('pre', v === true));
  return el;
}
/** Pre / Post button of one send: shows the desk's state and switches it. */
function ppBtn(s, k) {
  if (!has(s, k)) return ni(sBtn('Post', 'rt-pp post'));
  const el = h('button.sqb.rt-pp', { type: 'button', onclick: () => toggle(s, k) });
  scope.bind(s, k, (v) => {
    el.textContent = v === null ? '--' : v ? 'Pre' : 'Post';
    el.classList.toggle('pre', v === true);
    el.classList.toggle('post', v === false);
  });
  return el;
}
const barRow = (s, items) => h('div.rt-bars', {}, ...items.map(([label, lk, ok]) => h('div.rt-bc', {}, bar(s, lk, ok), h('b', {}, label))));

/** The 2 x 4 block of DCA (which = 0) or mute group (which = 1) cells: filled and numbered = member. */
function grpCells(s, which) {
  const cells = seq(1, 8).map(() => h('i'));
  addPainter(s, () => {
    const bits = bitsOf(s, which);
    cells.forEach((c, i) => {
      const member = !!((bits >> i) & 1);
      c.classList.toggle('on', member);
      c.textContent = member ? i + 1 : '';
    });
  });
  return h('div.rt-cells', {}, ...cells);
}

/** Strips assigned to a DCA or mute group, in desk order. */
function membersOf(gid) {
  const which = gid.startsWith('dca') ? 0 : 1, bit = S.strips[gid].index - 1; // prettier-ignore
  return S.meta.strips.filter((st) => (bitsOf(st.id, which) >> bit) & 1).map((st) => st.id);
}

// ---- channel column: bank view column and the left column of every detail view ----
function chanCol(s, view, open) {
  const kind = kindOf(s);
  const go = (what) => (e) => (e.stopPropagation(), open(what));
  // Bank view: touching a column selects its channel. Detail views: the one column is the selected channel.
  const col = (kids) => h('div.rt-col' + (view === 'bank' ? (s === ui.sel ? '.sel' : '') : '.cur'), { onclick: () => view === 'bank' && ui.sel !== s && setUi('sel', s) }, ...kids);
  const kids = [h('div.cname', { style: tint(s), title: 'Name / Colour', onclick: go('name') }, S.names[s] ?? s)];
  if (SET_BTN[kind]) {
    const live = CHMIX_KINDS.includes(kind);
    const b = h('button.rt-set' + (view === 'chmix' ? '.active' : ''), { type: 'button', onclick: live ? go('chmix') : (e) => e.stopPropagation() }, h('span', {}, SET_BTN[kind]), h('i.rt-gear'));
    kids.push(live ? b : ni(b));
  }
  if (kind === 'dca' || kind === 'mg') {
    // DCA channels list up to 28 members, then "..." (8.3).
    const list = h('div.rt-members');
    addPainter(null, () => {
      const ids = membersOf(s);
      list.replaceChildren(...ids.slice(0, 28).map((id) => h('span', {}, S.names[id] ?? id)), ...(ids.length > 28 ? [h('span', {}, '...')] : []));
    });
    kids.push(h('div.rt-blk.rt-sends', { onclick: go('group') }, hd('Members'), list));
    return col(kids);
  }
  kids.push(h('div.rt-blk' + (view === 'dcamg' ? '.active' : ''), { onclick: go('dcamg') }, hd('DCA Assign'), grpCells(s, 0), hd('Mute Assign'), grpCells(s, 1)));
  const mtxRow = () => [hd('Matrix Sends'), barRow(s, seq(1, 6).map((n) => [n, null, null]))];
  let sends = null;
  if (CH_KINDS.includes(kind) || kind === 'grp') {
    const live = kind !== 'grp'; // a group has a fader level but no send keys: draw no bars for it
    sends = h('div.rt-blk.rt-sends', { onclick: go('sends') },
      hd('Main Sends'), barRow(s, [['LR', live && 'level', 'lron']]),
      hd('Mix Sends'), barRow(s, seq(1, 6).map((n) => [n, live && 'send.' + n, 'sendon.' + n])), barRow(s, seq(7, 12).map((n) => [n, live && 'send.' + n, 'sendon.' + n])),
      hd('FX Sends'), barRow(s, seq(1, 4).map((n) => [n, live && 'fxsend.' + n, 'fxsendon.' + n])),
      ...(kind === 'grp' ? mtxRow() : [])); // prettier-ignore
    // Group sends are not in the protocol table: the block is drawn empty.
    if (kind === 'grp') ni(sends);
  } else if (kind === 'mix' || kind === 'lr') {
    sends = ni(h('div.rt-blk.rt-sends', { onclick: go('sends') }, h('div.grow'), ...mtxRow()));
  } else if (kind === 'mtx') {
    sends = ni(h('div.rt-blk.rt-sends', { onclick: go('sends') }, hd('Matrix Sources'),
      h('div.rt-src', {}, h('div', {}, 'LR'), ...seq(1, 12).map((n) => h('div', {}, n))))); // prettier-ignore
  }
  kids.push(sends ?? h('div.grow'));
  return col(kids);
}

// ---- Sends view (8.4) ----
/** Live send column of an input, stereo input or FX return. */
function sendCol(s, { name, mix, lk, ok, pan, pre }) {
  const head = h('div.rt-shead', { title: 'Sends on faders for this mix', onclick: () => setUi('mix', mix) }, name);
  const mark = () => head.classList.toggle('active', ui.mix === mix);
  scope.on('ui:mix', mark);
  mark();
  return h('div.rt-scol', {}, head,
    slot(pre ? ppBtn(s, ok.replace('on.', 'pre.')) : null),
    slot(onBtn(s, ok)),
    slot(pan === 'live' ? panTile(s, 'pan', 'Pan') : pan ? panStatic('Pan') : null),
    slot(tile(s, lk, 'Level'))); // prettier-ignore
}
/** Send column the protocol table has no keys for. */
const niCol = (name, pre, pan) => h('div.rt-scol', {}, h('div.rt-shead', {}, name), slot(pre ? ni(sBtn('Post', 'rt-pp post')) : null), slot(ni(sBtn('On', 'rt-on on'))), slot(pan ? panStatic(pan) : null), slot(staticTile('Level')));

function sendsView(s) {
  const kind = kindOf(s);
  let cols;
  if (CH_KINDS.includes(kind)) {
    cols = [sendCol(s, { name: 'MainLR', mix: 'lr', lk: 'level', ok: 'lron', pan: 'live', pre: false })];
    for (const n of seq(1, 12)) if (has(s, 'send.' + n)) cols.push(sendCol(s, { name: nm('mix' + n), mix: 'mix' + n, lk: 'send.' + n, ok: 'sendon.' + n, pan: stereo('mix' + n) ? 'ni' : null, pre: true }));
    for (const n of seq(1, 4)) if (has(s, 'fxsend.' + n)) cols.push(sendCol(s, { name: S.names['fxs' + n] ?? 'FX' + n, mix: 'fx' + n, lk: 'fxsend.' + n, ok: 'fxsendon.' + n, pan: null, pre: true }));
  } else if (kind === 'grp') {
    cols = [niCol('MainLR', false, 'Pan'), ...seq(1, 12).map((n) => niCol(nm('mix' + n), true, stereo('mix' + n) ? 'Pan' : null)),
      ...seq(1, 4).map((n) => niCol(S.names['fxs' + n] ?? 'FX' + n, true, null)), ...seq(1, 3).map((n) => niCol(nm('mtx' + n), true, null))]; // prettier-ignore
  } else {
    // Aux and Main: their sends go to the matrices.
    cols = seq(1, 3).map((n) => niCol(nm('mtx' + n), true, stereo(s) || kind === 'lr' ? 'Bal' : 'Pan'));
  }
  const el = h('div.rt-scols', { onscroll: () => (sendScroll = el.scrollLeft) }, ...cols);
  const keep = sendScroll;
  requestAnimationFrame(() => (el.scrollLeft = keep));
  return el;
}

/** Matrix View (8.6): every source of the selected matrix, two panels per column. */
function matrixView() {
  const src = (id) => {
    const bal = id === 'lr' || stereo(id);
    return h('div.rt-mp', {}, h('div.rt-shead', {}, nm(id)),
      h('div.rt-mrow', {}, panStatic(bal ? 'Bal' : 'Pan'), ni(sBtn('Post', 'rt-pp post'))),
      h('div.rt-mrow', {}, staticTile('Level'), ni(sBtn('On', 'rt-on on')))); // prettier-ignore
  };
  const cols = [h('div.rt-mcol', {}, src('lr'), h('div.rt-mp.none'))];
  for (let n = 1; n <= 12; n += 2) cols.push(h('div.rt-mcol', {}, src('mix' + n), src('mix' + (n + 1))));
  return h('div.rt-scols', {}, ...cols);
}

// ---- Ch/Mix Settings (8.1, 8.2) ----
function chMixView(s) {
  const kind = kindOf(s);
  /** "All On" / "All Off": the assign switch of every channel's send to this mix. */
  const allAssign = (key, v) => () => {
    if (!confirm(`${v ? 'Assign' : 'Unassign'} all channels ${v ? 'to' : 'from'} ${nm(s)}?`)) return;
    for (const st of S.meta.strips) if (has(st.id, key)) setParam(st.id, key, v);
  };
  const follow = (text, state) => h('div.inkey', {}, h('span', {}, text), ni(sBtn(state, 'rt-on' + (state === 'On' ? ' on' : ''))));
  const sendSettings = (title, key) => panel(title, 'rt-big',
    lab('Channel Source', ni(h('span.vbtn.rt-vsel', {}, 'Post Compressor'))),
    lab('Assign', h('button.sqb.rt-on', { type: 'button', onclick: allAssign(key, true) }, 'All On'), h('button.sqb.rt-on', { type: 'button', onclick: allAssign(key, false) }, 'All Off')),
    lab('Pre-Fade', ni(sBtn('All Pre', 'rt-on')), ni(sBtn('All Post', 'rt-on')))); // prettier-ignore
  const outBal = () => (has(s, 'pan') ? panel('Output Bal', 'rt-small', panTile(s, 'pan', 'Bal')) : null);
  let kids;
  if (kind === 'ip' || kind === 'st') {
    kids = [panel('Direct Out', 'rt-small', staticTile('Level')),
      panel('Global Direct Out Settings', 'rt-big',
        lab('Direct Out Source', ni(h('span.vbtn.rt-vsel', {}, 'Post Compressor'))),
        h('div.rt-fgrid', {}, follow('Follow Fader', 'Off'), follow('Follow Mute', 'On'), follow('Follow DCA Fader', 'Off'), follow('Follow DCA Mute', 'Off'), h('span'), follow('Follow Mute Group', 'Off')))]; // prettier-ignore
  } else if (kind === 'grp') {
    kids = [outBal(), panel('Group Settings', 'rt-big', lab('Assign', ni(sBtn('All On', 'rt-on')), ni(sBtn('All Off', 'rt-on'))))];
  } else if (kind === 'mix') {
    kids = [sendSettings('Aux Send Settings', 'sendon.' + S.strips[s].index)];
  } else if (kind === 'fxs') {
    kids = [sendSettings('FX Send Settings', 'fxsendon.' + S.strips[s].index)];
  } else {
    kids = [outBal()]; // Main: output balance only
  }
  return h('div.rt-cm', {}, ...kids);
}

// ---- DCA/MG Assign (8.3) ----
/** Assign button: lit when `s` is in the group; touching it puts the channel in or takes it out. */
function assignBtn(s, which, bit) {
  const k = (which === 0 ? 'dca.' : 'mgrp.') + (bit + 1);
  if (has(s, k)) {
    const el = h('button.sqb.rt-asg', { type: 'button', onclick: () => toggle(s, k) }, h('i.rt-led'), 'Assign');
    scope.bind(s, k, (v) => el.classList.toggle('on', v === null ? !!((bitsOf(s, which) >> bit) & 1) : !!v));
    return el;
  }
  const el = ni(h('button.sqb.rt-asg', { type: 'button' }, h('i.rt-led'), 'Assign'));
  addPainter(s, () => el.classList.toggle('on', !!((bitsOf(s, which) >> bit) & 1)));
  return el;
}
function dcaMgView(s, openGroup) {
  const col = (gid, which) => h('div.rt-gcol', {}, h('div.rt-gh', {}, nm(gid)), assignBtn(s, which, S.strips[gid].index - 1),
    h('button.sqb.rt-view', { type: 'button', onclick: () => openGroup(gid) }, 'View')); // prettier-ignore
  const block = (title, prefix, which) => h('div.rt-gp', {}, h('div.pnl-h', {}, title), h('div.rt-grow', {}, ...seq(1, 8).map((n) => col(prefix + n, which))));
  return h('div.rt-gwrap', {}, block('DCAs', 'dca', 0), block('Mute Groups', 'mg', 1));
}

/** "View" window: every channel with its assignment to one DCA or mute group. */
function groupWindow(gid, close) {
  const which = gid.startsWith('dca') ? 0 : 1, bit = S.strips[gid].index - 1; // prettier-ignore
  const cells = S.meta.strips.filter((st) => !['dca', 'mg', 'sys'].includes(st.kind))
    .map((st) => h('div.rt-vcell', {}, h('div.rt-vname', { style: tint(st.id) }, S.names[st.id] ?? st.id), assignBtn(st.id, which, bit))); // prettier-ignore
  // The group's own master controls (mute and level of a DCA, the mute of a mute group).
  const master = which === 0 ? [tile(gid, 'mute', 'Mute', 'red'), tile(gid, 'level', 'Level')] : [tile(gid, 'on', 'Mute', 'red')];
  return h('div.rt-win', {}, h('div.rt-winh', {}, h('b', {}, nm(gid)), ...master, btn('Close', close)), h('div.rt-wing', {}, ...cells));
}

export function pageRouting() {
  painters = [];
  const s = ui.sel;
  const view = viewFor(s);
  const redraw = () => render();
  // Touching a block of a channel column opens that view; touching the open view's block again
  // goes back to the bank.
  const open = (id) => (what) => {
    if (what === 'name') tab.rtName = true;
    else if (what === 'group') tab.rtGroup = id;
    else tab.rtView = view !== 'bank' && id === s && tab.rtView === what ? 'bank' : what;
    ui.sel === id ? redraw() : setUi('sel', id);
  };
  let main;
  if (view === 'bank') {
    // All 16 strips of the layer, 8 on screen: drag left / right for the rest.
    const ids = (layers()[ui.layer] ?? []).slice(0, 16);
    main = h('div.rt-bank', {}, ...ids.map((id) => (id && S.strips[id] ? chanCol(id, 'bank', open(id)) : h('div.rt-col.empty'))));
    const at = ids.indexOf(s);
    requestAnimationFrame(() => (main.scrollLeft = at >= 8 ? main.scrollWidth : 0));
  } else {
    const right = view === 'chmix' ? chMixView(s) : view === 'dcamg' ? dcaMgView(s, (gid) => ((tab.rtGroup = gid), redraw())) : kindOf(s) === 'mtx' ? matrixView() : sendsView(s);
    main = h('div.rt-detail', {}, chanCol(s, view, open(s)), right);
  }
  const closeAll = () => ((tab.rtGroup = null), (tab.rtName = false), redraw());
  let over = null;
  if (tab.rtGroup && S.strips[tab.rtGroup]) over = groupWindow(tab.rtGroup, closeAll);
  else if (tab.rtName) over = h('div.rt-pop', { onclick: (e) => e.target === over && closeAll() }, panel('Name / Colour', 'rt-namewin', ...nameEditor(s), btn('Close', closeAll)));

  scope.on('grp', (id) => painters.forEach(([sid, fn]) => (sid === null || sid === id) && fn()));
  scope.on('ui:layer', () => ui.page === 'routing' && viewFor(ui.sel) === 'bank' && render());
  // Names, colours, layers and the patch (stereo mixes) change what is drawn.
  for (const t of ['name', 'cfg', 'patch']) scope.on(t, soon);
  return [h('div.rt-root', {}, main, over)];
}
