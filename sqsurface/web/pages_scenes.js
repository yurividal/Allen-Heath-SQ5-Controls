// Scenes screen, laid out like the desk's (SQ Reference Guide V1.6 chapter 11, PDF pages 66-79, and
// a photo of the owner's desk): Scene Manager, Cue List Editor, Global Filter and Safes, plus the
// Recall Filter, Renumber and scene name pop-ups. Live: the scene list, select, Go, Store, Delete and
// rename. The protocol map of this app has nothing on the cue list, recall filters, safes, crossfade
// or auto increment, so those are drawn like the desk's and marked ni().
import { S, ui, fire, setUi, val, has, send, h } from './core.js';
import { scope, tab, render, ni, panel, sideTabs, topTabs } from './screen.js';

const SIDE = [['manager', 'Scene Manager'], ['cues', 'Cue List Editor'], ['gfilter', 'Global Filter'], ['safes', 'Safes']];
const FTABS = [['in', 'Input / FX'], ['mix', 'Mix'], ['other', 'Other']];

// Recall filter grids. A row is its cells left to right ('' = empty cell, a single cell is centred);
// { proc } is the outlined Processing group. Mix and Other follow the screenshots on PDF pages 71 and
// 74. The manual has no screenshot of the Input / FX tab: its filters are the ones listed in the
// tables on pages 74-75, arranged like the Mix columns.
const PROC = { proc: [['Insert', 'EQ'], ['Dynamics', 'Other']] };
const mixCol = (title, ...rest) => [title, [['Patch', 'Ext In Preamp'], ['Name/Colour'], PROC, ...rest]];
const FILTERS = {
  in: [
    [['Input', [['Patch', 'Preamp'], ['Name/Colour'], PROC, ['Fader', 'Pan/Balance'], ['Mute', 'AMM']]]],
    [['FX', [['Patch', 'Name/Colour'], ['Parameters'], ['Fader', 'Return\nBalance'], ['Mute', 'Sends\nto FX']]]],
  ],
  mix: [
    [mixCol('Group', ['Fader', 'Pan/Balance'], ['Mute', 'Assign\nto Group'])],
    [mixCol('Aux', ['Fader', ''], ['Mute', 'Sends\nto Aux'])],
    [mixCol('Main', ['Fader', ''], ['Mute', ''])],
    [mixCol('Matrix', ['Fader', ''], ['Mute', 'Sends\nto Matrix'])],
  ],
  other: [
    [['DCA / Mute Group', [['DCA Name\n/ Colour', 'Mute Group\nName'], ['DCA\nFader', ''], ['DCA\nMute', 'Mute Group\nMute'], ['DCA\nAssign', 'Mute Group\nAssign']]]],
    [['Input Sockets', [['Tie Line\nOnly Preamps']]]],
    [['Output Sockets', [['Local\nPatch', ''], ['SLink\nPatch', 'USB\nPatch'], ['ME\nPatch', 'I/O Port\nPatch']]]],
    [['Control', [['Softkeys', 'Strip\nAssign'], ['Foot\nSwitches', 'Ganging'], ['SQ\nControl']]], ['Mixer Config', [['Input\nStereo', 'Mix\nStereo']]]],
  ],
}; // prettier-ignore
const SAFE_KINDS = { in: ['ip'], fx: ['fxs', 'fxr'], mix: ['mix', 'lr', 'mtx'] };

const isStored = (n) => S.scenes[n - 1] !== null && S.scenes[n - 1] !== undefined;
/** Asks before overwriting or deleting, unless Confirm Scene Operations is switched off on the desk. */
// Always ask before overwriting or deleting: the app drives a live desk from another room.
const sure = (text) => confirm(text);
/** Button with the desk's icon on its right. */
const ibtn = (text, cls, icon, onclick) => h('button.sc-btn ' + cls, { type: 'button', onclick }, h('span', {}, text), icon);
/** Same look for a control that is only drawn. */
const dbtn = (text, cls, icon) => ni(h('span.sc-btn ' + cls, {}, h('span', {}, text), icon));
const ico = (cls, text = '') => h('i.sc-i.' + cls, {}, text);

/** The scrolling list of all 300 scene slots: last recalled marker, number and name, stored tick. */
function sceneList(getSel, onPick) {
  const list = h('div.sc-list');
  const paint = () => {
    list.replaceChildren(...S.scenes.map((name, i) => {
      const n = i + 1, stored = name !== null && name !== undefined; // prettier-ignore
      return h('div.sc-row' + (stored ? '.stored' : '') + (n === getSel() ? '.sel' : ''), { onclick: () => onPick(n) },
        h('i', {}, n === S.sceneCurrent ? '\u25B6' : ''), h('span', {}, `${n}) ${name ?? ''}`), stored ? h('em', {}, '\u2713') : null);
    })); // prettier-ignore
  };
  paint();
  requestAnimationFrame(() => {
    const el = list.querySelector('.sel');
    if (el) list.scrollTop = el.offsetTop - list.offsetTop - (list.clientHeight - el.offsetHeight) / 2;
  });
  return { list, paint };
}
const listPanel = (title, list) => h('div.pnl.sc-lp', {}, h('div.pnl-h', {}, title), list);
/** The cue list: this app has no cue data, so it is an empty, marked list. */
const cueList = () => ni(h('div.sc-list'));

// ---- recall filters (scene pop-up and Global Filter tab share the grids) ----
function filterTabs(key) {
  return h('div.tabs.sc-ftabs', {}, ...FTABS.map(([id, text]) =>
    h('button.tab' + (id === tab[key] ? '.active' : ''), { type: 'button', onclick: () => ((tab[key] = id), render()) }, h('i.sc-dot'), text))); // prettier-ignore
}
function filterGrid(key) {
  const cell = (label) => (label === '' ? h('div.sc-fc') : h('div.sc-fc', {}, h('small', {}, label), ni(h('span.sc-fb', {}, 'Allow'))));
  const row = (r) => h('div.sc-fr', {}, ...r.map(cell));
  const rows = (list) => list.map((r) => (Array.isArray(r) ? row(r) : h('div.sc-fproc', {}, h('em', {}, 'Processing'), ...r.proc.map(row))));
  return h('div.sc-filter', {}, ...FILTERS[key].map((col) => h('div.sc-fcol', {}, ...col.map(([title, list]) => panel(title, 'sc-fp', ...rows(list))))));
}

// ---- pop-ups ----
const closePop = () => ((tab.scPop = null), render());
const popup = (cls, ...kids) => [h('div.sc-dim', { onclick: closePop }), h('div.sc-pop ' + cls, {}, ...kids)];
const closeX = () => h('button.sc-x', { type: 'button', title: 'Close', onclick: closePop }, '\u00d7');

/** Recall Filter of the selected scene (PDF page 71). */
function filterPop() {
  const n = tab.sceneSel;
  return popup('sc-fpop', closeX(), h('div.sc-pop-h', {}, `${n}) ${S.scenes[n - 1] ?? ''}`), filterTabs('scPopTab'), filterGrid(tab.scPopTab));
}

/** Renumbering pop-up of the Cue List Editor (PDF page 73). */
function renumberPop() {
  const value = (label) => h('div.sc-ren-row', {}, h('span', {}, label), ni(h('span.vbtn', {}, '--')));
  return popup('sc-ren',
    h('div.sc-ren-l', {}, h('b', {}, 'Renumber selected cues'), h('small', {}, 'To select a range of cues select start cue, then end cue'),
      h('span.sc-ren-from', {}, 'From -- to --'), value('Start at'), value('Increment by'),
      h('div.sc-ren-btns', {}, dbtn('Apply', 'go', ico('ok', '\u2713')), ibtn('Cancel', 'del', ico('no', '\u00d7'), closePop))),
    listPanel('Cue List', cueList())); // prettier-ignore
}

/** Scene name entry. Naming an empty slot stores the scene too, as on the desk (11.1). */
function namePop() {
  const n = tab.sceneSel, stored = isStored(n); // prettier-ignore
  const input = h('input.sc-namein', { maxlength: 16, value: S.scenes[n - 1] ?? '' });
  const apply = () => {
    const name = input.value;
    if (stored) send({ t: 'scene', op: 'rename', n, name });
    else {
      // One command per press: store now, name it once the desk lists the new scene.
      send({ t: 'scene', op: 'store', n });
      if (name.trim()) fire('toast', `Scene ${n} stored. Open the name again to rename it`);
    }
    closePop();
  };
  input.addEventListener('keydown', (e) => (e.key === 'Enter' ? apply() : e.key === 'Escape' && closePop()));
  requestAnimationFrame(() => input.focus());
  return popup('sc-namepop', h('div.sc-pop-h', {}, `${n})`), input,
    h('div.sc-ren-btns', {}, ibtn('Apply', 'go', ico('ok', '\u2713'), apply), ibtn('Cancel', 'del', ico('no', '\u00d7'), closePop))); // prettier-ignore
}

// ---- tabs ----
function manager() {
  const sel = () => tab.sceneSel;
  const cue = tab.scMode === 'cue';
  const nameText = h('b');
  const paintName = () => (nameText.textContent = S.scenes[sel() - 1] ?? '');
  const del = (n) => isStored(n) && sure(`Delete scene ${n} "${S.scenes[n - 1]}"?`) && send({ t: 'scene', op: 'delete', n });
  const pick = (n) => {
    if (ui.armed) {
      // Copy / Paste / Reset key held and a scene touched (11.1): only Reset (delete) has a backing.
      const key = ui.armed;
      setUi('armed', null);
      if (key === 'reset') del(n);
      else fire('toast', `Scene ${key}: not yet implemented`);
      return;
    }
    tab.sceneSel = n;
    send({ t: 'scene', op: 'select', n });
    sl.paint();
    paintName();
  };
  const sl = sceneList(sel, pick);
  scope.on('scenes', () => {
    if (S.sceneSelected && S.sceneSelected !== tab.sceneSel) tab.sceneSel = S.sceneSelected;
    sl.paint();
    paintName();
  });
  paintName();
  const mode = (id, text) => h('button' + (tab.scMode === id ? '.active' : ''), { type: 'button', onclick: () => ((tab.scMode = id), render()) }, text);
  const go = () => (isStored(sel()) ? send({ t: 'scene', op: 'recall', n: sel() }) : fire('toast', `Scene ${sel()} is empty`));
  const store = () => (!isStored(sel()) || sure(`Overwrite scene ${sel()} "${S.scenes[sel() - 1]}"?`)) && send({ t: 'scene', op: 'store', n: sel() });
  return h('div.sc-main', {},
    h('div.sc-left', {},
      h('div.sc-mode', {}, mode('all', 'All Scenes'), ni(mode('cue', 'Cue List'))),
      h('div.sc-listbox', {}, cue ? cueList() : sl.list)),
    h('div.sc-right', {},
      h('button.sc-name', { type: 'button', title: 'Edit scene name', onclick: () => ((tab.scPop = 'name'), render()) }, nameText, h('i.sc-pencil')),
      panel('Recall', 'sc-pnl', h('div.sc-grid', {},
        h('div', {}, ibtn('Go', 'go', ico('goi', '>'), go)),
        h('div.inkey', {}, h('span', {}, 'Auto Increment'), ni(h('span.sqb', {}, '--'))),
        h('div', {}, ibtn('Recall Filter', 'filt', ico('fun'), () => ((tab.scPop = 'filter'), render()))),
        h('div', {}, ni(h('div.tile', {}, h('span', {}, 'Crossfade Time'), h('div.vb', {}, h('b', {}, '--'), h('u', {}, h('i')))))))),
      panel('Modify', 'sc-pnl sc-fill', h('div.sc-grid', {},
        h('div', {}, ibtn('Store', 'store', ico('disk'), store)),
        h('div', {}, ibtn('Delete', 'del', ico('bin'), () => del(sel()))),
        cue ? h('div', {}, dbtn('Add New', 'store', ico('doc'))) : null,
        cue ? h('div', {}, dbtn('Remove', 'del', ico('no', '\u00d7'))) : null)))); // prettier-ignore
}

function cueEditor() {
  tab.scCueSel ??= tab.sceneSel;
  const sl = sceneList(() => tab.scCueSel, (n) => ((tab.scCueSel = n), sl.paint()));
  scope.on('scenes', sl.paint);
  return h('div.sc-main', {},
    listPanel('All Scenes', sl.list),
    h('div.sc-mid', {},
      dbtn('Add', 'store', ico('chev', '\u203A')),
      h('div.sc-move', {}, dbtn('', 'sq', ico('chev', '\u25B2')), h('span', {}, 'Move'), dbtn('', 'sq', ico('chev', '\u25BC'))),
      dbtn('Remove', 'del lead', ico('chev', '\u2039'))),
    h('div.sc-cuer', {}, listPanel('Cue List', cueList()),
      h('div.sc-cuebtns', {}, dbtn('Remove All', 'del lead', ico('chev', '\u2039')),
        h('button.sc-btn.filt.mid', { type: 'button', onclick: () => ((tab.scPop = 'renumber'), render()) }, 'Renumber')))); // prettier-ignore
}

function safes() {
  const ids = SAFE_KINDS[tab.scSafes].flatMap((kind) => S.meta.strips.filter((st) => st.kind === kind).map((st) => st.id));
  return h('div.sc-main.sc-v', {}, topTabs('scSafes', [['in', 'Inputs'], ['fx', 'FX'], ['mix', 'Mix']]),
    h('div.sc-safes', {}, ...ids.map((id) => h('div.sc-safe', {}, h('span.sc-sn', {}, S.names[id] ?? S.strips[id].label ?? id), ni(h('span.sqb', {}, 'Safe')))))); // prettier-ignore
}

export function pageScenes() {
  tab.scTab ??= 'manager';
  tab.scMode ??= 'all';
  tab.scGTab ??= 'in';
  tab.scPopTab ??= 'in';
  tab.scSafes ??= 'in';
  tab.sceneSel ??= 1;
  if (tab.scPop === 'renumber' && tab.scTab !== 'cues') tab.scPop = null;
  if ((tab.scPop === 'filter' || tab.scPop === 'name') && tab.scTab !== 'manager') tab.scPop = null;
  const main = tab.scTab === 'cues' ? cueEditor()
    : tab.scTab === 'gfilter' ? h('div.sc-main.sc-v', {}, filterTabs('scGTab'), filterGrid(tab.scGTab))
    : tab.scTab === 'safes' ? safes()
    : manager(); // prettier-ignore
  const pop = tab.scPop === 'filter' ? filterPop() : tab.scPop === 'renumber' ? renumberPop() : tab.scPop === 'name' ? namePop() : [];
  return [h('div.sc-page', {}, sideTabs('scTab', SIDE), main), ...pop];
}
