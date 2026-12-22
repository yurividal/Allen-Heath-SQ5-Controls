// The physical control surface: rotaries, keys, fader strips, meters.
// Layout and legends follow the SQ-5 top-panel drawing (A&H AP11089) and Reference Guide V1.6.
import { S, ui, on, fire, setUi, Scope, val, valOr, pmeta, has, send, setParam, toggle, nudge, fmt, toPos, fromPos, h, stripColor, layers, softkeys, faderTarget, saveCfg, FADER_MARKS } from './core.js'; // prettier-ignore
import { buildScreen } from './screen.js';

const NA = 'Not available: this function is not exposed by the reverse-engineered MixPad protocol';

// ── widgets ──────────────────────────────────────────────────────────────

/**
 * Vertical drag helper with pointer capture. move(deltaPixelsUp, event, ctx).
 * panX: for a touch, wait to see which way the finger goes, so a sideways swipe can scroll the
 * strip bank (the element needs touch-action: pan-x) and only an up/down drag moves the control.
 */
function dragY(el, { start, move, end, panX = false }) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const wait = panX && e.pointerType === 'touch';
    if (!wait) e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const x0 = e.clientX;
    let y0 = e.clientY, live = false, ctx; // prettier-ignore
    const begin = (ev) => {
      ctx = start(ev);
      if (ctx === false) return false;
      y0 = ev.clientY;
      return (live = true);
    };
    if (!wait && !begin(e)) return;
    const stop = () => {
      el.removeEventListener('pointermove', mv);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      if (live) end?.(ctx);
    };
    // only the finger that started this drag moves or ends it (two fingers can work two faders)
    const mv = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!live) {
        const dx = Math.abs(ev.clientX - x0), dy = Math.abs(ev.clientY - y0); // prettier-ignore
        if (dx > 10 && dx > dy) return stop(); // a sideways swipe: leave it to the scroll
        if (dy < 6) return;
        if (!begin(ev)) return stop();
      }
      move(y0 - ev.clientY, ev, ctx);
    };
    const up = (ev) => ev.pointerId === e.pointerId && stop();
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
}

/** Rotary encoder bound to a retargetable (strip, key). */
export function rotary(label, { cls = '', readout = true } = {}) {
  const knob = h('div.knob', {}, h('div.knob-tick'));
  const out = h('div.knob-val');
  const el = h('div.rotary ' + cls, {}, label ? h('div.legend', {}, label) : null, knob, readout ? out : null);
  let scope = new Scope();
  let tgt = null;
  let dragging = false;
  const paint = () => {
    const meta = tgt && pmeta(tgt.s, tgt.k);
    el.classList.toggle('disabled', !meta);
    if (!meta) {
      out.textContent = '';
      return;
    }
    const v = val(tgt.s, tgt.k);
    knob.style.setProperty('--a', -135 + 270 * toPos(meta, v) + 'deg');
    knob.classList.toggle('unknown', v === null);
    out.textContent = fmt(tgt.s, tgt.k);
  };
  dragY(knob, {
    start: () => {
      if (!tgt || !has(tgt.s, tgt.k)) return false;
      dragging = true;
      return toPos(pmeta(tgt.s, tgt.k), valOr(tgt.s, tgt.k));
    },
    move: (dy, ev, p0) => {
      const meta = pmeta(tgt.s, tgt.k);
      setParam(tgt.s, tgt.k, fromPos(meta, p0 + dy / (ev.shiftKey ? 800 : 200)));
    },
    end: () => (dragging = false),
  });
  knob.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (tgt) nudge(tgt.s, tgt.k, e.deltaY < 0 ? 1 : -1);
  }, { passive: false }); // prettier-ignore
  el.retarget = (s, k) => {
    scope.dispose();
    scope = new Scope();
    tgt = s && k ? { s, k } : null;
    if (tgt && has(s, k)) scope.bind(s, k, () => dragging || paint());
    paint();
    el.title = tgt && has(s, k) ? `${pmeta(s, k).label}: drag up/down or scroll, Shift = fine` : '';
  };
  el.retarget(null, null);
  return el;
}

/** Illuminated key. opts: lit colour class, disabled tooltip. */
export function key(label, cls, onclick, title) {
  return h('button.key ' + (cls || ''), { onclick, title, type: 'button' }, h('span', {}, label));
}
const lit = (el, yes, color) => {
  el.classList.toggle('lit', !!yes);
  if (color) el.style.setProperty('--lit', color);
};
const led = (cls, label) => h('div.ledbox', {}, h('i.led ' + cls), label ? h('span', {}, label) : null);

/** A key that toggles a bool parameter of the selected strip. */
function inKey(key_, color = '#3ddc5a') {
  const el = key('In', 'k-in', () => {
    if (ui.armed) return blockAction(key_.split('.')[0]);
    if (has(ui.sel, key_)) toggle(ui.sel, key_);
  });
  el.dataset.param = key_;
  el.dataset.color = color;
  return el;
}

// ── copy / paste / reset ───────────────────────────────────────────────────
const BLOCKS = { hpf: ['hpf.'], gate: ['gate.'], peq: ['peq.'], comp: ['comp.'] };
// Whole-channel scope excludes preamp gain / 48V / pad on purpose (analogue socket settings).
const CHANNEL_SCOPE = ['hpf.', 'gate.', 'peq.', 'comp.', 'delay.', 'trim', 'polarity'];
let clipboard = null;
const keysOf = (s, prefixes) => Object.keys(S.meta.kinds[S.strips[s].kind]).filter((k) => prefixes.some((p) => k.startsWith(p)));

function blockAction(block, strip = ui.sel) {
  const prefixes = block === 'all' ? CHANNEL_SCOPE : BLOCKS[block];
  const name = S.names[strip] || strip;
  const what = block === 'all' ? 'processing' : block.toUpperCase();
  if (ui.armed === 'copy') {
    clipboard = { block, values: Object.fromEntries(keysOf(strip, prefixes).map((k) => [k, val(strip, k)])) };
    fire('toast', `Copied ${what} from ${name}`);
  } else if (ui.armed === 'paste') {
    if (!clipboard) fire('toast', 'Nothing copied yet');
    else if (block !== 'all' && clipboard.block !== block && clipboard.block !== 'all') fire('toast', `Clipboard holds ${clipboard.block.toUpperCase()}, not ${what}`);
    else {
      let n = 0;
      for (const [k, v] of Object.entries(clipboard.values)) {
        if (v === null || !has(strip, k) || (block !== 'all' && !prefixes.some((p) => k.startsWith(p)))) continue;
        setParam(strip, k, v);
        n++;
      }
      fire('toast', `Pasted ${n} parameters to ${name}`);
    }
  } else if (ui.armed === 'reset') {
    for (const k of keysOf(strip, prefixes)) setParam(strip, k, pmeta(strip, k).def);
    fire('toast', `Reset ${what} on ${name}`);
  }
  setUi('armed', null);
}

// ── soft keys ────────────────────────────────────────────────────────────
function softLabel(a) {
  switch (a?.type) {
    case 'mg': return S.names['mg' + a.n] ?? `MGrp ${a.n}`; // the name set on the desk, else MGrpN
    case 'tap': return 'Tap';
    case 'fn': return a.label;
    case 'mix': return S.names[a.s] ?? a.s;
    case 'scene': return `Scene ${a.n}`;
    case 'go': return 'Scene Go';
    case 'next': return 'Scene +';
    case 'prev': return 'Scene -';
    case 'talk': return 'Talk';
    case 'mute': return `Mute ${S.names[a.s] ?? a.s}`;
    case 'pafl': return `PAFL ${S.names[a.s] ?? a.s}`;
    default: return '';
  }
} // prettier-ignore
function softPress(a) {
  const sel = S.sceneSelected ?? S.sceneCurrent ?? 1;
  switch (a?.type) {
    case 'mg': return toggle('mg' + a.n, 'on');
    case 'tap': return fire('toast', 'Tap Tempo is not available over this protocol');
    case 'fn': return fire('toast', `${a.label}: this soft key function only works on the desk itself`);
    case 'mix': return setUi('mix', ui.mix === a.s ? 'lr' : a.s);
    case 'scene': return send({ t: 'scene', op: 'recall', n: a.n });
    case 'go': return send({ t: 'scene', op: 'recall', n: sel });
    case 'next': return send({ t: 'scene', op: 'select', n: Math.min(300, sel + 1) });
    case 'prev': return send({ t: 'scene', op: 'select', n: Math.max(1, sel - 1) });
    case 'talk': return send({ t: 'talk', v: !S.talk });
    case 'mute': return toggle(a.s, 'mute');
    case 'pafl': return toggle(a.s, 'pafl');
  }
} // prettier-ignore

let softScope = new Scope();
const softEls = [];
function paintSoft() {
  softScope.dispose();
  softScope = new Scope();
  softkeys().forEach((a, i) => {
    const el = softEls[i];
    if (!el) return;
    el.querySelector('em').textContent = softLabel(a);
    el.onclick = () => softPress(a);
    lit(el, false);
    if (a.type === 'mg') softScope.bind('mg' + a.n, 'on', (v) => lit(el, v, '#ff3b30'));
    else if (a.type === 'mix') (softScope.on('ui:mix', () => lit(el, ui.mix === a.s, '#3ddc5a')), lit(el, ui.mix === a.s, '#3ddc5a'));
    else if (a.type === 'mute') softScope.bind(a.s, 'mute', (v) => lit(el, v, '#ff3b30'));
    else if (a.type === 'pafl') softScope.bind(a.s, 'pafl', (v) => lit(el, v, '#ffd60a'));
    else if (a.type === 'talk') {
      softScope.on('talk', () => lit(el, S.talk, '#3ddc5a'));
      lit(el, S.talk, '#3ddc5a');
    } else if (a.type === 'scene') {
      softScope.on('scenes', () => lit(el, S.sceneCurrent === a.n, '#3ddc5a'));
      lit(el, S.sceneCurrent === a.n, '#3ddc5a');
    }
  });
}
function softKey(i) {
  const el = h('button.key.k-soft', { type: 'button', title: 'SoftKey: follows the assignment on the desk' }, h('span', {}, `Soft ${i + 1}`), h('em'));
  softEls[i] = el;
  return el;
}

// ── meters ───────────────────────────────────────────────────────────────
// Chromatic channel meter defaults (Reference Guide 9.3).
function chroma(db) {
  if (db === undefined || db === null) return '';
  if (db > 12) return '#ff7a00';
  if (db > 3) return '#ffb000';
  if (db > -20) return '#2ecc40';
  if (db > -40) return '#19c8a6';
  if (db > -50) return '#2b6cff';
  return '';
}
const PK_DB = 15; // Pk lights at -3 dBFS; meter 0 dB = -18 dBFS
const MAIN_SEGS = [['Pk', PK_DB], ['+12', 12], ['+6', 6], ['+3', 3], ['0', 0], ['-3', -3], ['-6', -6], ['-9', -9], ['-12', -12], ['-16', -16], ['-20', -20], ['-40', -40]]; // prettier-ignore

function mainMeter() {
  const col = () => MAIN_SEGS.map(([, db]) => h('i.seg', { 'data-db': db, class: 'seg ' + (db >= PK_DB ? 'r' : db >= 3 ? 'y' : 'g') }));
  const L = col(), R = col(); // prettier-ignore
  const pafl = h('i.led.y');
  const el = h('div.mainmeter', {},
    h('div.mm-cols', {}, h('div.mm-col', {}, h('b', {}, 'L'), ...L), h('div.mm-labels', {}, h('b', {}, ''), ...MAIN_SEGS.map(([t]) => h('span', {}, t))), h('div.mm-col', {}, h('b', {}, 'R'), ...R)),
    h('div.ledbox', {}, pafl, h('span', {}, 'PAFL'))); // prettier-ignore
  on('meters', () => {
    const src = ui.mix.startsWith('mix') ? ui.mix : 'lr';
    const db = S.meters.v[src];
    for (const col_ of [L, R]) for (const seg of col_) seg.classList.toggle('on', db !== undefined && db >= +seg.dataset.db);
  });
  const anyPafl = () => pafl.classList.toggle('on', Object.values(S.values).some((v) => v.pafl));
  setInterval(anyPafl, 300);
  return el;
}

// ── fader strips ─────────────────────────────────────────────────────────
let stripScope = new Scope();
const stripMeters = []; // { id, pk, sig }

function fader(target) {
  const cap = h('div.fcap');
  const scale = h('div.fscale', {}, ...FADER_MARKS.map(([db, pos]) => h('span', { style: { bottom: pos * 100 + '%' } }, db <= -90 ? '∞' : String(Math.abs(db)))));
  const track = h('div.ftrack', {}, h('div.fslot'), cap);
  const bubble = h('div.fbubble'); // value readout shown above the cap while dragging: a finger hides the cap
  cap.append(bubble);
  const el = h('div.fader', {}, scale, track);
  if (!target) {
    el.classList.add('disabled');
    cap.style.bottom = '0'; // an unused strip rests at the bottom, like a motor fader with nothing assigned
    return el;
  }
  const meta = pmeta(target.s, target.k);
  let dragging = false;
  const paint = (v) => {
    cap.style.bottom = `calc(${toPos(meta, v) * 100}% * var(--travel))`;
    cap.classList.toggle('unknown', v === null);
    el.title = `${S.names[target.s] ?? target.s} ${meta.label}: ${fmt(target.s, target.k, v)}`;
  };
  stripScope.bind(target.s, target.k, (v) => dragging || paint(v));
  // The whole strip width is the drag surface (not just the narrow track), so a finger can grab it.
  // The drag is relative: touching anywhere on the strip never makes the level jump.
  dragY(el, {
    panX: true,
    start: () => {
      dragging = true;
      el.classList.add('dragging');
      bubble.textContent = fmt(target.s, target.k, valOr(target.s, target.k));
      return toPos(meta, valOr(target.s, target.k));
    },
    move: (dy, ev, p0) => {
      const travel = track.getBoundingClientRect().height * 0.86;
      const v = fromPos(meta, p0 + dy / (travel * (ev.shiftKey ? 4 : 1)));
      setParam(target.s, target.k, v);
      paint(v);
      bubble.textContent = fmt(target.s, target.k, v);
    },
    end: () => {
      dragging = false;
      el.classList.remove('dragging');
    },
  });
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    nudge(target.s, target.k, e.deltaY < 0 ? 1 : -1);
  }, { passive: false }); // prettier-ignore
  return el;
}

function stripColumn(id, { master = false } = {}) {
  const st = id && S.strips[id];
  const el = h('div.strip' + (master ? '.master' : ''));
  const lcd = h('div.lcd');
  if (!st) {
    el.append(master ? h('div.lcd.none') : h('div.lcd.blank'), h('div.keys'), h('div.strip-leds'), fader(null));
    if (master) el.querySelector('.strip-leds').after(h('div.master-label', {}, 'Master'));
    return el;
  }
  const l1 = h('b'), l2 = h('small'); // prettier-ignore
  lcd.append(l1, l2);
  const target = master ? (has(id, 'level') ? { s: id, k: 'level' } : null) : faderTarget(id);
  const paintLcd = () => {
    const c = stripColor(id);
    lcd.style.setProperty('--c', c);
    l1.textContent = S.names[id] ?? st.label;
    const sends = target && target.k !== 'level';
    l2.textContent = ui.view && target ? fmt(target.s, target.k) : sends ? `> ${ui.chToAll ? S.names[ui.sel] : S.names[ui.mix] ?? ui.mix.toUpperCase()}` : st.label;
  };
  stripScope.on('name', paintLcd);
  stripScope.on('cfg', paintLcd);
  stripScope.on('ui:view', paintLcd);
  if (target) stripScope.bind(target.s, target.k, paintLcd);
  else paintLcd();

  const mute = key('Mute', 'k-mute', () => toggle(id, 'mute'));
  const sel = key('Sel', 'k-sel', () => (ui.armed ? blockAction('all', id) : setUi('sel', id)));
  const pafl = key('PAFL', 'k-pafl', () => toggle(id, 'pafl'));
  if (has(id, 'mute')) {
    // Like the desk: the Mute key flashes while a DCA or Mute Group this strip belongs to is muting it.
    const paintMute = () => {
      const [dca, mg] = S.groups[id] || [0, 0];
      let held = false;
      for (let n = 0; n < 8; n++) held = held || !!((dca >> n) & 1 && val(`dca${n + 1}`, 'mute')) || !!((mg >> n) & 1 && val(`mg${n + 1}`, 'on'));
      lit(mute, val(id, 'mute'), '#ff3b30');
      if (held && !mute.classList.contains('flash')) {
        // Start every key at the same point of the 1 s cycle so they all flash together.
        const d = `-${Math.round(performance.now() % 1000)}ms`;
        mute.style.animationDelay = d;
        mute.style.webkitAnimationDelay = d;
      }
      mute.classList.toggle('flash', held);
    };
    stripScope.bind(id, 'mute', paintMute);
    if (!/^(dca|mg)/.test(id)) {
      for (let n = 1; n <= 8; n++) (stripScope.bind(`dca${n}`, 'mute', paintMute), stripScope.bind(`mg${n}`, 'on', paintMute));
      stripScope.on('grp', (s) => s === id && paintMute());
      stripScope.on('snap', paintMute);
    }
  }
  if (has(id, 'pafl')) stripScope.bind(id, 'pafl', (v) => lit(pafl, v, '#ffd60a'));
  else pafl.disabled = true;
  const paintSel = () => lit(sel, ui.sel === id, '#3ddc5a');
  stripScope.on('ui:sel', paintSel);
  paintSel();

  const pk = h('i.led.r'), sig = h('i.led.sig'); // prettier-ignore
  stripMeters.push({ id, pk, sig });
  el.append(lcd, h('div.keys', {}, mute, sel, pafl), h('div.strip-leds', {}, h('span', {}, 'Pk'), pk, sig));
  if (master) el.append(h('div.master-label', {}, 'Master'));
  el.append(fader(target));
  return el;
}

function buildStrips(host) {
  stripScope.dispose();
  stripScope = new Scope();
  stripMeters.length = 0;
  host.replaceChildren();
  const ids = layers()[ui.layer] ?? [];
  for (let b = 0; b < 4; b++) {
    const block = h('div.strip-block');
    for (let i = b * 4; i < b * 4 + 4; i++) block.append(stripColumn(ids[i] ?? null));
    host.append(block);
  }
  // Master strip follows the selected mix (LR, Aux n, or FX send n).
  const masterId = ui.mix === 'lr' ? 'lr' : ui.mix.startsWith('mix') ? ui.mix : 'fxs' + ui.mix.slice(2);
  host.append(h('div.strip-block.master-block', {}, stripColumn(masterId, { master: true })));
}

// ── the panel ────────────────────────────────────────────────────────────
export function buildSurface(root) {
  // Processing block (left of the screen): diagonal chain Preamp > HPF > Gate > Comp, then Pan.
  const rGain = rotary('Gain'), rHpf = rotary('Freq'), rGate = rotary('Thres'), rComp = rotary('Thres'), rPan = rotary('Pan'); // prettier-ignore
  const kHpf = inKey('hpf.on'), kGate = inKey('gate.on'), kComp = inKey('comp.on'), kPeq = inKey('peq.on'); // prettier-ignore
  const ledPre = led('r', 'Pk'), ledIns = led('g', 'Insert Active'), ledGate = led('r', 'GR'), ledCompGr = led('r', 'GR'), ledCompPk = led('r', 'Pk'); // prettier-ignore
  const proc = h('div.proc', {},
    h('div.proc-row.r1', {}, h('div.grp', {}, h('label', {}, 'Preamp'), rGain, ledPre), key('Library', 'k-plain', () => fire('library'), 'Library of the screen in view')),
    h('div.proc-row.r2', {}, h('div.grp', {}, h('label', {}, 'HPF'), h('div.pair', {}, kHpf, rHpf)), ledIns),
    h('div.proc-row.r3', {}, h('div.softs-v', {}, softKey(0), softKey(1), softKey(2)), h('div.grp', {}, h('label', {}, 'Gate'), h('div.pair', {}, kGate, rGate), ledGate)),
    h('div.proc-row.r4', {}, h('div.grp', {}, h('label', {}, 'Comp'), h('div.pair', {}, kComp, rComp), h('div.pair', {}, ledCompGr, ledCompPk))),
    h('div.proc-row.r5', {}, h('div.softs-h', {}, softKey(3), softKey(4), softKey(5)), h('div.grp', {}, rPan))); // prettier-ignore

  // Touchscreen with its 8 screen keys and the touchscreen rotary.
  const screenHost = h('div.screen');
  const PAGES = [['processing', 'Processing'], ['routing', 'Routing'], ['meters', 'Meters'], ['fx', 'FX'], ['scenes', 'Scenes'], ['setup', 'Setup'], ['utility', 'Utility'], ['io', 'I/O']]; // prettier-ignore
  const pageKeys = PAGES.map(([id, label]) => {
    const k = key(label, 'k-screen' + (id === 'processing' || id === 'routing' ? ' green' : ''), () => (ui.page === id ? fire('pagehome', id) : setUi('page', id)));
    k.dataset.page = id;
    return k;
  });
  const rTouch = rotary('', { cls: 'touch' });
  const centre = h('div.centre', {}, h('div.brand', {}, 'SQ surface replica'), h('div.bezel', {}, screenHost), h('div.screenkeys', {}, ...pageKeys, rTouch), h('div.model', {}, 'SQ-5'));

  // Main meter + Talk.
  const kTalk = key('Talk', 'k-plain', () => send({ t: 'talk', v: !S.talk }));
  const meterCol = h('div.metercol', {}, mainMeter(), kTalk);

  // EQ block.
  const rW = rotary('Width'), rF = rotary('Freq'), rG = rotary('Gain'); // prettier-ignore
  const bandKeys = ['hf', 'hm', 'lm', 'lf'].map((b) => {
    const k = key(b.toUpperCase(), 'k-plain', () => setUi('band', b));
    k.dataset.band = b;
    return k;
  });
  const eq = h('div.eq', {},
    h('label', {}, 'EQ'),
    h('div.eq-body', {}, h('div.eq-rot', {}, h('div.pair', {}, kPeq, rW), rF, h('div.pair', {}, led('r', 'Pk'), rG)), h('div.eq-bands', {}, ...bandKeys)),
    h('div.geq', {}, h('label', {}, 'GEQ'), led('r', 'Pk'), led('g', 'In'), key('Fader Flip', 'k-plain disabled', null, NA)),
    h('div.softs-h', {}, softKey(6), softKey(7))); // prettier-ignore

  // Far right: sockets (cosmetic) and the FX send keys.
  const fxKeys = [1, 2, 3, 4].map((n) => {
    const k = key(String(n), 'k-mix', () => setUi('mix', ui.mix === 'fx' + n ? 'lr' : 'fx' + n));
    k.dataset.mix = 'fx' + n;
    return k;
  });
  const right = h('div.rightcol', {},
    h('div.sock', { title: 'Cosmetic' }, h('i.jack35'), h('span', {}, 'ST3 in')),
    h('div.sock', { title: 'Cosmetic' }, h('i.usb'), h('span', {}, 'SQ-Drive')),
    h('div.sock', { title: 'Cosmetic: headphone level is an analogue control on the desk' }, h('i.jack63'), h('div.knob.small', {}, h('div.knob-tick'))),
    h('div.fxkeys', {}, h('label', {}, 'FX'), ...fxKeys)); // prettier-ignore

  // Lower section.
  const kView = key('View', 'k-plain', () => setUi('view', !ui.view));
  const kAll = key('CH to All Mix', 'k-blue', () => setUi('chToAll', !ui.chToAll));
  const armKeys = ['copy', 'paste', 'reset'].map((a) => {
    const k = key(a[0].toUpperCase() + a.slice(1), a === 'copy' ? 'k-plain' : 'k-red', () => setUi('armed', ui.armed === a ? null : a), 'Click to arm, then press an In key (one block) or a Sel key (whole channel)');
    k.dataset.arm = a;
    return k;
  });
  const layerKeys = 'ABCDEF'.split('').map((c, i) => {
    const k = key(c, 'k-plain k-layer', () => setUi('layer', i));
    k.dataset.layer = i;
    return k;
  });
  const leftCol = h('div.leftcol', {}, kView, key('Pre Fade', 'k-plain disabled', null, NA), key('Assign', 'k-plain disabled', null, NA), kAll, ...armKeys, h('label', {}, 'Layers'), ...layerKeys);
  const stripsHost = h('div.strips');
  const mixKeys = ['lr', ...Array.from({ length: 12 }, (_, i) => 'mix' + (i + 1))].map((m) => {
    const k = key(m === 'lr' ? 'LR' : m.slice(3), 'k-mix', () => setUi('mix', m !== 'lr' && ui.mix === m ? 'lr' : m));
    k.dataset.mix = m;
    k.append(h('em')); // mix name as set on the desk
    return k;
  });
  const paintMixNames = () => {
    for (const k of mixKeys) {
      const name = S.names[k.dataset.mix] ?? '';
      const dflt = S.strips[k.dataset.mix]?.label;
      k.querySelector('em').textContent = name === dflt ? '' : name; // default names add nothing to the number
      k.title = name;
    }
  };
  const mixCol = h('div.mixcol', {}, h('label', {}, 'Mix Select'), mixKeys[0], h('label', {}, 'Mix'),
    h('div.mixgrp', {}, ...mixKeys.slice(1, 5)), h('div.mixgrp', {}, ...mixKeys.slice(5, 9)), h('div.mixgrp', {}, ...mixKeys.slice(9, 13))); // prettier-ignore

  root.append(h('div.upper', {}, proc, centre, meterCol, eq, right), h('div.lower', {}, leftCol, stripsHost, mixCol));
  buildScreen(screenHost);

  // ── wiring ──
  let selScope = new Scope();
  const retarget = () => {
    const s = ui.sel;
    rGain.retarget(s, has(s, 'gain') ? 'gain' : 'trim');
    rHpf.retarget(s, 'hpf.freq');
    rGate.retarget(s, 'gate.thr');
    rComp.retarget(s, 'comp.thr');
    rPan.retarget(s, 'pan');
    rW.retarget(s, `peq.${ui.band}.width`);
    rF.retarget(s, `peq.${ui.band}.freq`);
    rG.retarget(s, `peq.${ui.band}.gain`);
    selScope.dispose();
    selScope = new Scope();
    for (const k of [kHpf, kGate, kComp, kPeq]) {
      k.disabled = !has(s, k.dataset.param);
      lit(k, false);
      if (!k.disabled) selScope.bind(s, k.dataset.param, (v) => lit(k, v, k.dataset.color));
    }
    const ins = ledIns.querySelector('i');
    ins.classList.remove('on');
    if (has(s, 'insert.on')) selScope.bind(s, 'insert.on', (v) => ins.classList.toggle('on', !!v));
    for (const k of bandKeys) lit(k, k.dataset.band === ui.band, '#ffd60a');
  };
  const rebuild = () => {
    buildStrips(stripsHost);
    for (const k of [...mixKeys, ...fxKeys]) lit(k, k.dataset.mix === ui.mix, '#2f7bff');
    for (const k of layerKeys) lit(k, +k.dataset.layer === ui.layer, '#ffffff');
    lit(kAll, ui.chToAll, '#2f7bff');
  };
  const refreshAll = () => {
    if (!S.meta) return;
    if (!S.strips[ui.sel]) ui.sel = 'ip1';
    retarget();
    rebuild();
    paintSoft();
    paintMixNames();
  };
  on('hello', refreshAll);
  on('snap', refreshAll);
  on('cfg', () => (rebuild(), paintSoft()));
  on('name', (id) => (paintSoft(), (id === 'lr' || id.startsWith('mix')) && paintMixNames()));
  on('ui:sel', () => (retarget(), ui.chToAll && rebuild()));
  on('ui:band', retarget);
  for (const t of ['ui:layer', 'ui:mix', 'ui:chToAll']) on(t, rebuild);
  on('ui:page', () => pageKeys.forEach((k) => lit(k, k.dataset.page === ui.page, '#3ddc5a')));
  on('ui:armed', () => {
    armKeys.forEach((k) => lit(k, k.dataset.arm === ui.armed, '#ffd60a'));
    root.classList.toggle('armed', !!ui.armed);
  });
  on('ui:view', () => lit(kView, ui.view, '#ffffff'));
  on('ui:touch', () => rTouch.retarget(ui.touch?.s, ui.touch?.k));
  on('talk', () => lit(kTalk, S.talk, '#3ddc5a'));
  on('conn', () => root.classList.toggle('offline', S.conn.status !== 'online'));
  on('meters', () => {
    const { v, gr } = S.meters;
    for (const m of stripMeters) {
      const db = v[m.id];
      m.pk.classList.toggle('on', db !== undefined && db >= PK_DB);
      const c = chroma(db);
      m.sig.style.background = c || '';
      m.sig.style.boxShadow = c ? `0 0 6px ${c}` : '';
    }
    const db = v[ui.sel], g = gr[ui.sel] ?? [0, 0]; // prettier-ignore
    ledPre.querySelector('i').classList.toggle('on', db !== undefined && db >= PK_DB);
    ledGate.querySelector('i').classList.toggle('on', g[0] > 0.5);
    ledCompGr.querySelector('i').classList.toggle('on', g[1] > 0.5);
    ledCompPk.querySelector('i').classList.toggle('on', db !== undefined && db >= PK_DB);
  });
  pageKeys.forEach((k) => lit(k, k.dataset.page === ui.page, '#3ddc5a'));
}

export { saveCfg };
