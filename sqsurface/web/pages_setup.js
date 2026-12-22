// Setup screen: left menu and top tabs as on the desk (SQ Reference Guide V1.6, chapter 12, and
// photos of a real SQ-5). Connection is this app's own page and stays first in the left menu.
// A control with no working backing is drawn like the desk's and marked with ni(); where the app
// cannot read the desk's value such a control shows "--" instead of a guessed state.
import { S, ui, pmeta, send, toggle, fmt, toPos, h, layers, softkeys, fire } from './core.js';
import { scope, tab, render, note, ni, btn, tint, panel, sideTabs, topTabs, tile, cycleBtn, inKey } from './screen.js';

const MENU = [['connection', 'Connection'], ['audio', 'Audio'], ['surface', 'Surface'], ['mixcfg', 'Mixer Config'], ['ganging', 'Ganging'], ['network', 'Network Setup'], ['users', 'Users']]; // prettier-ignore
const AUDIO = [['pafl', 'PAFL'], ['talkback', 'Talkback'], ['siggen', 'SigGen'], ['digital', 'Digital I/O'], ['ioport', 'I/O Port']];
const SURF = [['strips', 'Strip Assign'], ['soft', 'Soft Controls'], ['foot', 'Footswitch'], ['prefs', 'Surface Prefs']];
const MIXCFG = [['instereo', 'Input Stereo'], ['mixstereo', 'Mix Stereo'], ['bus', 'Bus Config'], ['role', 'Role']];
const USERS = [['settings', 'User Settings'], ['setup', 'Setup'], ['params', 'Parameters'], ['control', 'Control']];

// ---- small drawing helpers ----
/** Navy value box with a white outline (a selection box on the desk). */
const vbox = (text, cls = '') => h('span.vbtn.su-vb ' + cls, {}, text);
/** Dim empty box: the desk's look for an option that does not apply. */
const blank = (cls = '') => h('span.su-blank ' + cls);
/** Key drawn like the desk's, not wired to anything. */
const key = (text, cls = '') => h('span.sqb ' + cls, {}, text);
/** Label above a control. */
const lab = (text, el, cls = '') => h('div.inkey ' + cls, {}, h('span', {}, text), el);
/** Apply / Cancel pair. Nothing in this app is staged for Apply, so both are markers only. */
const applyCancel = (cls = '') => h('div.su-ac ' + cls, {}, ni(key(['Apply ', h('i.su-tick', {}, '\u2713')], 'su-apply')), ni(key(['Cancel ', h('i.su-x', {}, '\u2715')], 'su-cancel')));
/** On / Off key bound to a bool parameter, captioned with its state. */
function onoff(s, k, cls = '') {
  const el = h('button.sqb ' + cls, { type: 'button', onclick: () => toggle(s, k) });
  scope.bind(s, k, (v) => ((el.textContent = v === null ? '--' : v ? 'On' : 'Off'), el.classList.toggle('on', !!v)));
  return el;
}
/** Name the desk shows for a strip. */
const nameOf = (id) => (id === 'lr' && S.names.lr === 'LR' ? 'MainLR' : S.names[id] ?? S.strips[id]?.label ?? id);
/** Re-run the page when the desk's surface configuration (layers, soft keys, colours) changes. */
const followCfg = () => scope.on('cfg', () => ui.page === 'setup' && render());
/** Level meter scale of a socket. The desk does not send this meter to apps, so it stays empty. */
const vmeter = () => h('div.vmeter', {}, h('i'), h('div', {}, ...['Pk', '+10', '0', '-10', '-20', '-30', '-40'].map((t) => h('span', {}, t))));
/** Tall strip cell: coloured name head over a navy body with the name written vertically. */
function stripCell(id, foot) {
  if (id && !S.strips[id]) return h('div.su-ch.su-unk', { title: `${id}: a strip type this app does not know yet (e.g. MIDI strips)` }, h('b', {}, '?'), h('span', {}, '?'), foot ? h('small', {}, foot) : null);
  const c = tint(id);
  return h('div.su-ch', { title: id, style: { borderColor: c.background } }, h('b', { style: c }, nameOf(id)), h('span', {}, nameOf(id)), foot ? h('small', {}, foot) : null);
}
/** Empty slot of a strip row, captioned like the desk's ("Strip 5", "Member 4"). */
const emptyCell = (text, foot) => h('div.su-ch.su-empty', {}, h('b', {}, '\u00a0'), h('span', {}, text), foot ? h('small', {}, foot) : null);

// ---- Connection (this app's own page) ----
function connectionPage() {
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
  return [status,
    h('div.row', {}, btn('Dummy desk (practice)', () => send({ t: 'target', mode: 'dummy' }), 'go')),
    h('div.row', {}, host, btn('Connect to desk', () => host.value.trim() && send({ t: 'target', mode: 'desk', host: host.value.trim() }), 'go'), btn('Find', () => (found.textContent = 'searching...', send({ t: 'discover' }))), found),
    h('div.row', {}, btn('Disconnect', () => send({ t: 'target', mode: 'off' }))),
    note(`SQ5 app version ${S.version || 'unknown'}`),
    note('Desk link: TCP 51326 (MixPad protocol), discovery by UDP broadcast "SQ Find" on 51320. The desk does not ask for a password on this port. Every change made here is applied to the live desk immediately.')]; // prettier-ignore
}

// ---- Audio: PAFL, Talkback, SigGen, Digital I/O, I/O Port ----
/** Mix assign grid: 4 across, the 12 mixes, then MainLR beside Mtx1-3 and Mtx4-6, as on the desk. */
function assigns(k) {
  const OUTS = S.meta.strips.filter((st) => ['mix', 'lr', 'mtx'].includes(st.kind)).map((st) => st.id);
  const cell = (id) => h('div.asg' + (id === 'lr' ? '.su-lr' : ''), {}, h('span', {}, nameOf(id)), onoff(id, k));
  // The app knows three matrices; the desk lists six.
  const extra = [4, 5, 6].filter((n) => !S.strips['mtx' + n]).map((n) => h('div.asg', {}, h('span', {}, 'Mtx' + n), ni(key('--'))));
  return h('div.agrid.su-agrid', {}, ...OUTS.map(cell), ...extra);
}

function paflPage() {
  const lrow = (k) => h('div.lrow.su-r', {}, h('span', {}, pmeta('sys', k).label), onoff('sys', k));
  return h('div.audio', {},
    h('div.col.a-sw', {},
      panel('', 'grow', lrow('pafl.additive'), lrow('pafl.selfollow'), lrow('pafl.followmix'), lrow('pafl.override'), lrow('pafl.lr')),
      panel('', '', lrow('pafl.outafl'), lrow('pafl.inafl'))),
    h('div.col.grow', {},
      h('div.su-pair.grow', {},
        // External input to the PAFL bus: no backing in the app.
        panel('Ext In Source Select', 'grow',
          h('div.lrow.su-c', {}, h('span', {}, 'Ext in to PAFL'), ni(key('--'))),
          ni(vbox('--', 'su-w')), blank('su-sq'), applyCancel()),
        panel('Ext In Preamp/Trim', 'grow', h('div.su-pre', {},
          h('div.col.grow', {},
            h('div.row.spread', {}, lab('(Hold)', ni(key('48V', 'red'))), lab('\u00a0', ni(key('Pad')))),
            h('div.row.spread', {}, lab('Gain', blank('su-sq')), lab('Trim', ni(vbox('--', 'su-n'))))),
          vmeter()))),
      h('div.su-pair', {},
        panel('', 'grow', lab('Input to PAFL Source', cycleBtn('sys', 'pafl.source', S.meta.paflSourceOrder, 'vsel'))),
        panel('', 'grow su-t3', h('div.row.spread', {}, tile('sys', 'pafl.pfltrim', 'PFL Trim'), tile('sys', 'pafl.delay', 'Delay'), tile('sys', 'pafl.listen', 'Listen Level')))))); // prettier-ignore
}

function talkbackPage() {
  // The box beside the source is the app's Talk on / off (the desk shows the socket name there).
  const talk = h('button.vbtn' + (S.talk ? '.on' : ''), { type: 'button', title: 'Talk on / off', onclick: () => send({ t: 'talk', v: !S.talk }) }, 'Talk');
  scope.on('talk', () => talk.classList.toggle('on', !!S.talk));
  return h('div.audio', {},
    h('div.col.a-main', {},
      h('div.row.top', {}, panel('Source Select', 'grow', h('div.row', {}, ni(vbox('--', 'su-n')), talk)), panel('', '', applyCancel('su-v'))),
      panel('Socket Preamp', '', h('div.row.spread', {}, lab('(Hold)', tile('sys', 'tb.phantom', '48V', 'red')), tile('sys', 'tb.pad', 'Pad'), tile('sys', 'tb.gain', 'Gain'))),
      h('div.row.top', {},
        panel('HPF', 'grow', h('div.row', {}, tile('sys', 'tb.hpf.freq', 'Frequency'), inKey('sys', 'tb.hpf.on'))),
        panel('Momentary + Latch', 'grow', onoff('sys', 'tb.latch')),
        panel('Trim', 'grow', tile('sys', 'tb.trim', '')))),
    vmeter(), assigns('tb.assign')); // prettier-ignore
}

function siggenPage() {
  // The noise types have no frequency: the desk shows an empty box in its place.
  const freq = tile('sys', 'sg.freq', 'Frequency');
  const none = h('div.tile', {}, h('span', {}, 'Frequency'), blank('su-tb'));
  scope.bind('sys', 'sg.type', (v) => {
    const noise = v === 1 || v === 2;
    freq.style.display = noise ? 'none' : '';
    none.style.display = noise ? '' : 'none';
  });
  return h('div.audio', {},
    h('div.col.a-main', {}, panel('', 'grow',
      lab('Signal Type:', cycleBtn('sys', 'sg.type', [0, 1, 2, 3], 'vsel')),
      lab('Mute', tile('sys', 'sg.mute', '-', 'red')),
      h('div.row.spread', {}, freq, none, tile('sys', 'sg.level', 'Level')))),
    vmeter(), assigns('sg.assign')); // prettier-ignore
}

/** Audio clock source and sample rates (12.11). Nothing here is in the protocol map. */
function digitalPage() {
  return h('div.su-page', {},
    h('div.su-dio', {},
      lab('Audio Clock Source', ni(vbox('--', 'su-w'))),
      h('div.col.su-gap', {}, lab('Local AES out Sample Rate', ni(vbox('--', 'su-w'))), lab('USB Sample Rate', ni(vbox('--', 'su-w'))))),
    applyCancel()); // prettier-ignore
}

/** Option card page (12.12). The lower area is specific to the fitted card, which the app cannot see. */
function ioPortPage() {
  return h('div.su-page', {},
    h('div.su-iotop', {},
      h('div.lrow.su-c', {}, h('span', {}, 'I/O Card'), ni(vbox('--', 'su-w'))),
      h('div.lrow.su-c', {}, h('span', {}, 'Control Network Bridge'), ni(key('--')))),
    panel('', 'grow')); // prettier-ignore
}

// ---- Surface: Strip Assign, Soft Controls, Footswitch, Surface Prefs ----
function stripAssignPage() {
  // Channel type buttons of the top row. Which strips the desk files under each button is not
  // spelled out in the guide: FX sends and matrices are listed with the mixes here.
  const TYPES = [['ip', 'IP', ['ip', 'st']], ['fx', 'FX', ['fxr']], ['mix', 'Mix', ['mix', 'lr', 'fxs', 'mtx']], ['dca', 'DCA/MIDI', ['dca']]];
  tab.suType ??= 'ip';
  tab.suLayer ??= ui.layer || 0;
  followCfg();
  // Switching layers on the surface switches the layer shown here, as on the desk.
  scope.on('ui:layer', (v) => ((tab.suLayer = v), ui.page === 'setup' && render()));
  const kinds = TYPES.find((t) => t[0] === tab.suType)[2];
  const pick = (k, id, text) => h('button.sqb' + (tab[k] === id ? '.on' : ''), { type: 'button', onclick: () => ((tab[k] = id), render()) }, text);
  // Drag and drop as on the desk: a channel from the top row onto a fader strip assigns it, a fader
  // strip dragged up and out of the bottom row is cleared. A drag starts on a mostly vertical move,
  // so sideways movement still scrolls the channel row. Tap a channel, then a strip, also assigns.
  const assign = (slot, id) => send({ t: 'assign', layer: tab.suLayer, slot, s: id });
  const slotAt = (x, y) => {
    for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) if (el.dataset && el.dataset.slot !== undefined) return +el.dataset.slot;
    return null;
  };
  const draggable = (el, id, fromSlot) => {
    el.addEventListener('pointerdown', (e) => {
      const x0 = e.clientX, y0 = e.clientY; // prettier-ignore
      let ghost = null;
      const mv = (ev) => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0; // prettier-ignore
        if (!ghost && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
          ghost = h('div.su-ghost', { style: tint(id) }, nameOf(id));
          document.body.append(ghost);
          el.classList.add('su-drag');
        }
        if (!ghost) return;
        ev.preventDefault();
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
      };
      const up = (ev) => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        el.classList.remove('su-drag');
        if (!ghost) return;
        ghost.remove();
        if (ev.type === 'pointercancel') return;
        const to = slotAt(ev.clientX, ev.clientY);
        if (fromSlot === null) to !== null && assign(to, id);
        else if (to === null && ev.clientY < y0 - 20) assign(fromSlot, null); // dragged up and out
      };
      window.addEventListener('pointermove', mv, { passive: false });
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    return el;
  };
  const chans = S.meta.strips.filter((st) => kinds.includes(st.kind)).map((st) => {
    const el = draggable(stripCell(st.id), st.id, null);
    if (tab.suPick === st.id) el.classList.add('su-picked');
    el.addEventListener('click', () => ((tab.suPick = tab.suPick === st.id ? null : st.id), render()));
    return el;
  });
  const slots = layers()[tab.suLayer].map((id, i) => {
    const el = id ? stripCell(id, String(i + 1)) : emptyCell(`Strip ${i + 1}`, String(i + 1));
    el.dataset.slot = String(i);
    if (id && S.strips[id]) draggable(el, id, i);
    el.addEventListener('click', () => {
      if (!tab.suPick) return;
      assign(i, tab.suPick);
      tab.suPick = null;
    });
    return el;
  });
  return h('div.su-sa', {},
    h('div.col.grow', {},
      h('div.su-rowwrap', {}, h('div.su-chans', {}, ...chans)),
      h('div.su-rowwrap', {}, h('div.su-slots', {}, ...slots)),
      S.layers ? null : note('Not read from the desk yet: showing a placeholder layout.')),
    h('div.col.su-saside', {},
      h('div.su-types', {}, ...TYPES.map(([id, text]) => pick('suType', id, text))),
      h('div.su-layers', {}, ...'ABCDEF'.split('').map((c, i) => pick('suLayer', i, c))))); // prettier-ignore
}

function softControlsPage() {
  // Like the desk: choose a key, choose its control type (box 1) and what it acts on (box 3), then
  // Apply. Nothing is sent before Apply. Types whose options are not decoded are shown and starred.
  followCfg();
  const FNS = S.meta.softFns; // [code, name, option kind | null] in the order of the desk's list
  const keys = softkeys();
  tab.suSoft = Math.min(tab.suSoft ?? 0, keys.length - 1);
  const cur = keys[tab.suSoft];
  const ed = tab.suEdit && tab.suEdit.key === tab.suSoft ? tab.suEdit : null; // chosen, not applied yet
  const code = ed ? ed.code : cur.code;
  const fn = FNS.find((f) => f[0] === code) ?? [code, `Code ${code}`, null];
  const targets = fn[2] ? S.meta.strips.filter((st) => st.kind === fn[2]) : [];
  const target = ed ? ed.s : (cur.s ?? null);
  const nameOf = (id) => S.names[id] ?? S.strips[id]?.label ?? id;
  const go = (patch) => (Object.assign(tab, patch), render());
  const softBtn = (k, i) => h('button.sqb' + (i === tab.suSoft ? '.on' : ''), { type: 'button', title: k.label ?? '', onclick: () => go({ suSoft: i, suEdit: null, suList: null }) }, `Soft ${i + 1}`);
  const half = Math.ceil(keys.length / 2);
  const box = (text, list) => h('button.vbtn.su-vb.su-w', { type: 'button', onclick: () => go({ suList: tab.suList === list ? null : list }) }, text);
  // Box 3: the strip the key acts on. An option the app cannot decode is shown as a number.
  let box3 = blank('su-w');
  if (targets.length) box3 = box(target ? nameOf(target) : '', 'opt');
  else if (!ed && fn[2] === null && (cur.arg || cur.sub)) box3 = ni(vbox(`Option ${cur.arg}${cur.sub ? ' / ' + cur.sub : ''}`, 'su-w'));
  const apply = () => {
    if (!ed) return;
    if (targets.length && !ed.s) return fire('toast', 'Choose what the key controls first');
    send({ t: 'soft', key: tab.suSoft, code: ed.code, s: ed.s });
    go({ suEdit: null, suList: null });
  };
  const item = (text, on, pick, dead) => {
    const el = h('button.su-li' + (on ? '.on' : ''), { type: 'button', onclick: dead ? null : pick }, text);
    return dead ? ni(el) : el;
  };
  let list = null;
  if (tab.suList === 'type')
    list = FNS.map(([c, name, opt]) => item(name, c === code, () => go({ suList: null, suEdit: { key: tab.suSoft, code: c, s: opt ? (S.meta.strips.find((st) => st.kind === opt)?.id ?? null) : null } }), opt === null));
  else if (tab.suList === 'opt' && targets.length)
    list = targets.map((st) => item(nameOf(st.id), st.id === target, () => go({ suList: null, suEdit: { key: tab.suSoft, code, s: st.id } })));
  return h('div.audio.su-softpg', {},
    panel('', 'grow', h('div.su-softs', {},
      h('div.col', {}, ...keys.slice(0, half).map(softBtn)),
      h('i.su-div'),
      h('div.col', {}, ...keys.slice(half).map((k, i) => softBtn(k, i + half)))),
      S.softkeys ? null : note('Not read from the desk yet: showing the factory layout.')),
    panel('Soft Key Controls', 'su-skc', box(fn[1], 'type'), blank('su-w'), box3,
      h('div.su-ac', {},
        h('button.sqb.su-apply' + (ed ? '.on' : ''), { type: 'button', onclick: apply }, 'Apply ', h('i.su-tick', {}, '\u2713')),
        h('button.sqb.su-cancel', { type: 'button', onclick: () => go({ suEdit: null, suList: null }) }, 'Cancel ', h('i.su-x', {}, '\u2715')))),
    list ? h('div.su-list', {}, ...list) : null); // prettier-ignore
}

/** Footswitch (12.6): the desk does not report the footswitch setup to apps. */
function footswitchPage() {
  return h('div.su-page', {},
    h('div.su-foot', {},
      h('div.su-fsw', {},
        h('div.su-fline.su-tipline', {}, ni(key('Tip')), h('i')),
        h('div.su-fline.su-ringline', {}, ni(key('Ring')), h('i')),
        h('div.su-fcal', {}, ni(key('Calibrate')))),
      h('div.su-jack', {}, h('i.su-jtip'), h('i.su-jring'), h('i.su-jsleeve'), h('i.su-jbase')),
      h('div.col.su-gap', {}, ni(vbox('--', 'su-w')), blank('su-w'), blank('su-w'))),
    applyCancel()); // prettier-ignore
}

function surfacePrefsPage() {
  const sw = (k, text) => h('div.inkey.pref', {}, h('span', {}, text), k ? onoff('sys', k) : ni(key('--')));
  const dial = (k) => {
    const meta = pmeta('sys', k), knob = h('i.dial'), el = tile('sys', k, meta.label, 'dialt'); // prettier-ignore
    scope.bind('sys', k, (v) => (knob.style.setProperty('--a', -135 + toPos(meta, v) * 270 + 'deg'), (el.title = fmt('sys', k, v))));
    el.append(knob);
    return el;
  };
  // Temperature applies to Metres and Feet only; the desk shows an empty box otherwise.
  const temp = ni(vbox('--', 'su-n')), none = blank('su-n'); // prettier-ignore
  scope.bind('sys', 'surf.delayunits', (v) => {
    const dist = v === 1 || v === 2;
    temp.style.display = dist ? '' : 'none';
    none.style.display = dist ? 'none' : '';
  });
  return h('div.audio', {},
    h('div.col.grow', {},
      panel('', 'grow', h('div.pgrid', {},
        sw('surf.confirm', 'Confirm Scene Operations'), sw('surf.preamp', 'Preamp On Surface'), sw('surf.safeio', 'Safe I/O Patching'),
        sw('surf.procfollow', 'Processing Screens Follow Surface'), sw(null, 'PEQ Band Follow Screen'), sw('surf.fxfollow', 'FX Screen Follow Sel'))),
      panel('', '', h('div.row.spread', {},
        lab('Delay Units', cycleBtn('sys', 'surf.delayunits', [0, 1, 2, 3], 'vsel')),
        lab('Temperature', h('span', {}, temp, none))))),
    panel('Brightness', 'bright', ...['screen', 'leds', 'lcds', 'bar', 'balance'].map((n) => dial('surf.bright.' + n)))); // prettier-ignore
}

// ---- Mixer Config: Input Stereo, Mix Stereo, Bus Config, Role (12.2 - 12.4, 12.13) ----
// The mono / stereo state, the bus split and the master fader mode are not in the protocol map.
function inputStereoPage() {
  const pairs = Array.from({ length: 24 }, (_, i) => `${i * 2 + 1}/${i * 2 + 2}`);
  return h('div.su-page', {},
    h('div.su-msgrid.su-c8', {}, ...pairs.map((t) => h('div.asg', {}, h('span', {}, t), ni(key('--'))))),
    applyCancel()); // prettier-ignore
}

function mixStereoPage() {
  const ids = S.meta.strips.filter((st) => st.kind === 'mix' || st.kind === 'mtx').map((st) => st.id);
  scope.on('name', () => ui.page === 'setup' && render());
  return h('div.su-page', {},
    h('div.su-msgrid.su-c6', {}, ...ids.map((id) => h('div.asg', {}, h('span', {}, nameOf(id)), ni(key('--'))))),
    applyCancel()); // prettier-ignore
}

function busConfigPage() {
  return h('div.su-page', {},
    h('div.su-bus', {},
      h('div.su-busrow', {}, lab('Number of Groups:', ni(vbox('--', 'su-n'))), lab('Number of Auxes:', ni(vbox('--', 'su-n')))),
      h('i.su-brace')),
    applyCancel()); // prettier-ignore
}

function rolePage() {
  const radio = (text, on) => h('div.su-radio', {}, h('i' + (on ? '.on' : '')), ni(key(text, on ? 'on' : '')));
  // Description of the Standard role, as printed on the desk's Role page.
  const STANDARD = ['Reset as a starting point for general purpose, FOH, monitors from FOH, or studio mixing.', '40 Mono / 4 Stereo Inputs\n4 Mono / 4 Stereo Aux\n4 Stereo Groups\nLR assigned', 'Channel faders = -inf dB', 'Auxes = pre-fade, post-EQ', 'Master fader = Mix Master'];
  return h('div.audio', {},
    h('div.pnl.grow.su-role', {},
      h('b', {}, 'Reset Mix Settings:'),
      h('div.su-rolebody', {},
        h('div.col.su-gap', {}, radio('Standard', true), radio('Monitor', false), h('div.su-reset', {}, ni(key(['Reset ', h('i.su-go', {}, '\u25B6')], 'su-cancel')))),
        h('div.su-desc', {}, ...STANDARD.map((t) => h('p', {}, t))))),
    h('div.pnl.su-role.su-mfm', {},
      h('b', {}, 'Master Fader Mode:'),
      h('div.col.su-gap', {}, radio('Mix Master', false), radio('Listen Level', false)))); // prettier-ignore
}

// ---- Ganging (12.15): gang membership and linked attributes are not in the protocol map ----
function gangingPage() {
  tab.suGang ??= 1;
  followCfg();
  // Index = bit of the desk's linked-attribute mask (bit 4 is unused). Members and attributes are
  // read from the desk and follow it; changing them from here is not implemented. The desk does not
  // tell which member is the source, so members are listed in channel order.
  const ATTR = ['Trim', 'Filter', 'Gate', 'PEQ', null, 'Compressor', 'Delay', 'Fader', 'Mute', 'Pan', 'Routing', 'Direct Out'];
  const mem = S.gangs?.members[tab.suGang - 1] ?? [];
  const mask = S.gangs?.attrs[tab.suGang - 1] ?? 0;
  const chans = h('div.su-chans', {}, ...S.meta.strips.filter((st) => st.kind === 'ip').map((st) => stripCell(st.id)));
  const step = (d) => h('button.su-arrow', { type: 'button', onclick: () => (chans.scrollLeft += d * 320) }, d < 0 ? '\u2039' : '\u203A');
  return h('div.su-page.su-gang', {},
    h('div.tabs', {}, ...Array.from({ length: 8 }, (_, i) => h('button.tab' + (tab.suGang === i + 1 ? '.active' : ''), { type: 'button', onclick: () => ((tab.suGang = i + 1), render()) }, String(i + 1)))),
    h('div.su-gangrow', {}, step(-1), ni(h('div.su-rowwrap', {}, chans)), step(1)),
    ni(h('div.su-rowwrap', {}, h('div.su-slots', {}, ...Array.from({ length: 12 }, (_, i) => (mem[i] ? stripCell(mem[i]) : emptyCell(`Member ${i + 1}`)))))),
    h('div.su-gangbot', {},
      h('div.pnl.su-attr', {}, h('b', {}, 'Attributes'),
        h('div.su-attrgrid', {}, ...ATTR.map((t, bit) => (t ? lab(t, ni(key('\u00a0', (mask >> bit) & 1 ? 'on' : ''))) : h('span'))))),
      h('div.pnl.su-acbox', {}, applyCancel('su-v')))); // prettier-ignore
}

// ---- Network Setup (12.16): the desk's network settings are not in the protocol map ----
function networkPage() {
  const edit = (cls = '') => ni(h('span.vbtn.su-vb.su-edit ' + cls, {}, h('b', {}, '--'), h('i', {}, '\u270E')));
  const addr = (title, cls) => panel(title, 'grow', lab('IP Address', edit(cls)), lab('Subnet Mask', edit(cls)), lab('Gateway', edit(cls)));
  return h('div.su-page', {},
    h('div.su-pair.grow', {}, addr('Static Address', ''), addr('Dynamic Address', 'su-ro')),
    h('div.su-pair', {},
      panel('DHCP', 'su-dhcp', ni(key('--'))),
      panel('Unit Name', 'grow', edit('su-wide')),
      h('div.pnl.su-acbox', {}, applyCancel('su-v')))); // prettier-ignore
}

// ---- Users (12.17): users and permissions are not in the protocol map ----
// Permission names: on-screen text where the guide's screenshot shows it, else the guide's table.
const PERMS = {
  setup: ['USB Data Recall', 'USB Data Store', 'USB Data Modify', 'Sync Push', 'Sync Pull', 'Scene Recall', 'Scene Store', 'Scene Modify', 'Cue List Modify', 'Global Filter', 'Channel Safes', 'Scene Preferences',
    'Library Recall', 'Library Store', 'Library Modify', 'FX Library Recall', 'FX Library Store', 'FX Library Modify', 'Input Stereo', 'Mix Stereo', 'Bus Config', 'Reset Mix Settings', 'PAFL/Talkback Settings',
    'Signal Generator', 'Audio Sync Options', 'USB', 'Surface Strip Assign', 'SQ Control Setup (SQ-Rack)', 'Master Fader Mode', 'Soft Control Setup', 'Meter Settings', 'MIDI Settings', 'Network Settings',
    'I/O Port Settings', 'USB Format'].map((t) => ['', t]),
  params: [['', 'Name/Colour'], ['Input Channel/Group', 'Input/Grp Preamp'], ['', 'Input/Grp EQ'], ['', 'Input/Grp Other Proc.'], ['', 'Mix Preamp'], ['', 'Mix EQ'], ['', 'Mix Other Proc.'], ['FX', 'FX Parameters'],
    ['Routing', 'Dir Out & Mix Settings'], ['', 'Mix Assign and Pre/Post'], ['', 'DCA/Mute Group Assign'], ['', 'Input Patching/Library'], ['', 'Output/Insert/FX Patching'], ['', 'AMM Setup/Assign'], ['', 'AMM Parameters'],
    ['', 'Ganging Setup']],
  control: ['All Screens (SQ-Rack)', 'SQ Control Screen (SQ-Rack)', 'Faders Screen (SQ-Rack)', 'SQ MixPad App Access', 'SQ4You App Access', 'SQ Control App Access', 'Layers B-F', 'Groups 1-12', 'Auxes 1-12',
    'FX Sends 1-4', 'Matrices 1-6', 'SQ-Drive Playback', 'SQ-Drive Stereo Record', 'SQ-Drive Multitrack Record', 'RTA Settings', 'RTA Follow'].map((t) => ['', t]),
}; // prettier-ignore

function usersPage() {
  tab.users ??= 'settings';
  tab.suUser ??= 0;
  // Admin always exists, is always active and cannot be blocked (guide 12.17); the ten other
  // users' names and states cannot be read.
  const admin = tab.suUser === 0;
  const names = ['Admin', ...Array(10).fill('--')];
  const list = h('div.su-ulist', {}, ...names.map((n, i) => h('div.scene.stored' + (i === tab.suUser ? '.sel' : ''), { onclick: () => ((tab.suUser = i), render()) }, h('span', {}, n), h('em', {}, i === 0 ? '\u2713' : ''))));
  let right;
  if (tab.users === 'settings') {
    right = h('div.pnl.grow.su-uset', {},
      h('div.su-urow', {}, ni(h('span.vbtn.su-vb.su-edit.su-wide', {}, h('b', {}, names[tab.suUser]), h('i', {}, '\u270E'))), ni(key(admin ? 'Active' : '--'))),
      ni(key('Set Password')),
      lab('Scene Range', ni(vbox('--', 'su-wide'))), h('span', {}, 'to'), ni(vbox('--', 'su-wide')),
      lab('User Scene', ni(vbox('--', 'su-wide')))); // prettier-ignore
  } else {
    right = h('div.pnl.grow.su-perms', {}, ...PERMS[tab.users].map(([grp, text]) => h('div.su-perm', {}, h('small', {}, grp), h('span', {}, text), ni(key(admin ? 'Allow' : '--')))));
  }
  return h('div.su-page', {},
    h('div.su-utabs', {}, topTabs('users', USERS), h('small', {}, 'Permissions')),
    h('div.su-pair.grow', {}, panel('Users', 'su-users', list), right)); // prettier-ignore
}

// ---- the Setup screen ----
const AUDIO_PAGES = { pafl: paflPage, talkback: talkbackPage, siggen: siggenPage, digital: digitalPage, ioport: ioPortPage };
const SURF_PAGES = { strips: stripAssignPage, soft: softControlsPage, foot: footswitchPage, prefs: surfacePrefsPage };
const MIXCFG_PAGES = { instereo: inputStereoPage, mixstereo: mixStereoPage, bus: busConfigPage, role: rolePage };

export function pageSetup() {
  tab.mixcfg ??= 'instereo';
  let content;
  switch (tab.setup) {
    case 'audio':
      content = [topTabs('audio', AUDIO), (AUDIO_PAGES[tab.audio] ?? paflPage)()];
      break;
    case 'surface':
      content = [topTabs('surf', SURF), (SURF_PAGES[tab.surf] ?? stripAssignPage)()];
      break;
    case 'mixcfg':
      content = [topTabs('mixcfg', MIXCFG), (MIXCFG_PAGES[tab.mixcfg] ?? inputStereoPage)()];
      break;
    case 'ganging':
      content = [gangingPage()];
      break;
    case 'network':
      content = [networkPage()];
      break;
    case 'users':
      content = [usersPage()];
      break;
    default:
      content = connectionPage();
  }
  return [h('div.single', {}, sideTabs('setup', MENU), h('div.col.grow.scroll.su-body', {}, ...content))];
}
