// Shared state, WebSocket link, value formatting and control laws.
// The browser never sees wire bytes: it exchanges (strip, key, engineering value) with the server.

export const S = {
  version: '',
  meta: null, // { strips, kinds, compRatios, hpfSlopes, peqShapes, levelOff }
  strips: {}, // id -> strip meta
  values: {}, // strip -> key -> value | null (unknown)
  names: {},
  scenes: [],
  sceneCurrent: null,
  sceneSelected: null,
  talk: null,
  conn: { status: 'off', mode: 'off', host: '', error: '', fw: '', meters: false },
  layers: null, // surface layers as read from the desk: 6 x 32 strip ids
  softkeys: null, // SoftKey assignments as read from the desk (16 keys)
  patch: null, // { in: {ip1: 'Local 1'}, out: [{i, s, lr, txt}] } as read from the desk
  groups: {}, // id -> [DCA membership bits, mute group bits]
  fx: null, // FX rack read from the desk: { units: 8 x { type, code, preset, p: raw values }, tap: ms }
  gangs: null, // { members: 8 lists of strip ids, attrs: 8 bit masks } read from the desk
  colors: {}, // LCD colours as read from the desk: id -> '#rrggbb' | null (none)
  cfg: {}, // persisted, shared UI settings: softkeys, talkback
  meters: { v: {}, gr: {} },
};

// Transient surface state (not persisted).
export const ui = {
  sel: 'ip1', // selected strip
  layer: 0, // 0..5
  mix: 'lr', // 'lr' | 'mix1'.. | 'fx1'..  (sends-on-faders target)
  chToAll: false,
  band: 'lf',
  page: 'processing',
  armed: null, // 'copy' | 'paste' | 'reset' | null
  view: false,
  touch: null, // { s, k } parameter owned by the touchscreen rotary
};

// ── tiny pub/sub ─────────────────────────────────────────────────────────
const topics = new Map();
export function on(topic, fn) {
  if (!topics.has(topic)) topics.set(topic, new Set());
  topics.get(topic).add(fn);
  return () => topics.get(topic).delete(fn);
}
export function fire(topic, ...a) {
  const set = topics.get(topic);
  if (set) for (const fn of [...set]) fn(...a);
}
export function setUi(key, value) {
  if (ui[key] === value) return;
  ui[key] = value;
  fire('ui:' + key, value);
  fire('ui', key);
}

// Parameter bindings, grouped so a re-rendered region can drop all of its listeners at once.
const binds = new Map(); // "strip|key" -> Set<fn>
export class Scope {
  constructor() {
    this.offs = [];
  }
  bind(s, k, fn) {
    const id = s + '|' + k;
    if (!binds.has(id)) binds.set(id, new Set());
    binds.get(id).add(fn);
    this.offs.push(() => binds.get(id).delete(fn));
    fn(val(s, k));
  }
  on(topic, fn) {
    this.offs.push(on(topic, fn));
  }
  dispose() {
    for (const off of this.offs) off();
    this.offs = [];
  }
}
function notify(s, k) {
  const set = binds.get(s + '|' + k);
  if (set) for (const fn of [...set]) fn(val(s, k));
}

export const val = (s, k) => S.values[s]?.[k] ?? null;
export const pmeta = (s, k) => S.meta?.kinds[S.strips[s]?.kind]?.[k] ?? null;
export const has = (s, k) => pmeta(s, k) !== null;
/** Current value, or the table default when the desk has not reported one yet. */
export const valOr = (s, k) => val(s, k) ?? pmeta(s, k)?.def ?? 0;
export const online = () => S.conn.status === 'online';

// ── WebSocket ────────────────────────────────────────────────────────────
let ws = null;
export function send(msg) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function apply(m) {
  switch (m.t) {
    case 'hello':
      S.meta = m.meta;
      S.version = m.version || '';
      S.strips = Object.fromEntries(m.meta.strips.map((s) => [s.id, s]));
      S.cfg = m.ui || {};
      fire('hello');
      break;
    case 'snap':
      Object.assign(S, { values: m.values, names: m.names, scenes: m.scenes, sceneCurrent: m.sceneCurrent, sceneSelected: m.sceneSelected, talk: m.talk, conn: m.conn, layers: m.layers ?? null, colors: m.colors ?? {}, groups: m.groups ?? {}, gangs: m.gangs ?? null, fx: m.fx ?? null, softkeys: m.softkeys ?? null, patch: m.patch ?? null });
      fire('snap');
      break;
    case 'batch':
      for (const x of m.m) apply(x);
      break;
    case 'p':
      (S.values[m.s] ??= {})[m.k] = m.v;
      notify(m.s, m.k);
      break;
    case 'name':
      S.names[m.s] = m.v;
      fire('name', m.s);
      break;
    case 'fx':
      S.fx = m.v;
      fire('fx');
      break;
    case 'fxp':
      if (S.fx) S.fx.units[m.u].p[m.i] = m.v;
      fire('fxp', m.u, m.i);
      break;
    case 'gangs':
      S.gangs = m.v;
      fire('cfg');
      break;
    case 'grp':
      S.groups[m.s] = m.v;
      fire('grp', m.s);
      break;
    case 'color':
      S.colors[m.s] = m.v;
      fire('cfg');
      break;
    case 'layers':
      S.layers = m.v;
      fire('cfg');
      break;
    case 'softkeys':
      S.softkeys = m.v;
      fire('cfg');
      break;
    case 'patch':
      S.patch = m.v;
      fire('patch');
      break;
    case 'scenes':
      S.scenes = m.scenes;
      fire('scenes');
      break;
    case 'scene':
      S.scenes[m.n - 1] = m.name;
      fire('scenes');
      break;
    case 'sceneState':
      S.sceneCurrent = m.current;
      S.sceneSelected = m.selected;
      fire('scenes');
      break;
    case 'talk':
      S.talk = m.v;
      fire('talk');
      break;
    case 'conn':
      S.conn = m.conn;
      fire('conn');
      break;
    case 'ui':
      Object.assign(S.cfg, m.v);
      fire('cfg');
      break;
    case 'toast':
      fire('toast', m.text);
      break;
    case 'm':
      S.meters = m;
      fire('meters');
      break;
    case 'mon':
      fire('mon', [m.line]);
      break;
    case 'monlog':
      fire('mon', m.lines, true);
      break;
    case 'found':
      fire('found', m.hosts);
      break;
  }
}

export function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onmessage = (e) => apply(JSON.parse(e.data));
  ws.onopen = () => fire('link', true);
  ws.onclose = () => {
    fire('link', false);
    setTimeout(connect, 1500);
  };
}

// ── parameter writes (rate-limited per parameter, last value wins) ──────────
const SEND_GAP_MS = 33;
const pending = new Map();
export function setParam(s, k, v) {
  if (!has(s, k)) return;
  (S.values[s] ??= {})[k] = v; // optimistic; the server answers with the wire-quantised value
  notify(s, k);
  const id = s + '|' + k;
  const slot = pending.get(id);
  if (slot) {
    slot.v = v;
    return;
  }
  send({ t: 'set', s, k, v });
  const entry = { v: undefined };
  pending.set(id, entry);
  setTimeout(() => {
    pending.delete(id);
    if (entry.v !== undefined) setParam(s, k, entry.v);
  }, SEND_GAP_MS);
}
export const toggle = (s, k) => setParam(s, k, !val(s, k));

export function saveCfg(patch) {
  Object.assign(S.cfg, patch);
  send({ t: 'ui', v: patch });
  fire('cfg');
}

// ── control laws: value <-> 0..1 position ──────────────────────────────────
// Fader position per printed mark. The desk's exact dB-to-travel curve is not published, so this
// is this app's approximation, linear between the printed marks (10 5 0 5 10 20 30 40 inf).
export const FADER_MARKS = [
  [10, 1.0], [5, 0.875], [0, 0.75], [-5, 0.625], [-10, 0.5], [-20, 0.36], [-30, 0.23], [-40, 0.11], [-100, 0.0],
]; // prettier-ignore
const LEVEL_FLOOR = -60; // below the last printed mark the fader runs out to "inf"

function levelToPos(db) {
  if (db <= -90) return 0;
  const m = FADER_MARKS;
  if (db >= 10) return 1;
  for (let i = 0; i < m.length - 2; i++) {
    const [d1, p1] = m[i], [d0, p0] = m[i + 1]; // prettier-ignore
    if (db >= d0) return p0 + ((db - d0) / (d1 - d0)) * (p1 - p0);
  }
  return Math.max(0.005, ((db - LEVEL_FLOOR) / (-40 - LEVEL_FLOOR)) * 0.11);
}
function posToLevel(pos) {
  if (pos <= 0.004) return S.meta.levelOff;
  const m = FADER_MARKS;
  for (let i = 0; i < m.length - 2; i++) {
    const [d1, p1] = m[i], [d0, p0] = m[i + 1]; // prettier-ignore
    if (pos >= p0) return d0 + ((pos - p0) / (p1 - p0)) * (d1 - d0);
  }
  return LEVEL_FLOOR + (pos / 0.11) * (-40 - LEVEL_FLOOR);
}

const LOG_TYPES = new Set(['freq', 'time']);
export function toPos(meta, v) {
  if (v === null || v === undefined) v = meta.def;
  if (meta.type === 'level') return levelToPos(v);
  if (meta.type === 'bool') return v ? 1 : 0;
  if (LOG_TYPES.has(meta.type)) return Math.log(v / meta.min) / Math.log(meta.max / meta.min);
  return (v - meta.min) / (meta.max - meta.min);
}
export function fromPos(meta, pos) {
  pos = Math.max(0, Math.min(1, pos));
  if (meta.type === 'level') return Math.round(posToLevel(pos) * 10) / 10;
  if (meta.type === 'bool') return pos >= 0.5;
  if (LOG_TYPES.has(meta.type)) return meta.min * Math.pow(meta.max / meta.min, pos);
  const v = meta.min + pos * (meta.max - meta.min);
  return meta.type === 'enum' || meta.type === 'pan' ? Math.round(v) : v;
}
/** One encoder click (wheel notch) for a parameter. */
export function nudge(s, k, clicks) {
  const meta = pmeta(s, k);
  if (!meta) return;
  const cur = valOr(s, k);
  let next;
  switch (meta.type) {
    case 'enum':
      next = cur + Math.sign(clicks);
      break;
    case 'pan':
      next = Math.round((Math.round((cur / 100) * 37) + clicks) / 37 * 100); // one wire step per click
      break;
    case 'level':
      next = cur <= -90 ? (clicks > 0 ? LEVEL_FLOOR : cur) : cur + clicks * 0.5 < LEVEL_FLOOR ? S.meta.levelOff : cur + clicks * 0.5;
      break;
    case 'db':
      next = cur + clicks * (k === 'gain' ? 1 : 0.5); // preamp gain moves in 1 dB steps on the desk
      break;
    case 'freq':
      next = Math.pow(10, Math.log10(cur) + (clicks * 425) / 15308); // 425 wire units per desk click
      break;
    case 'time':
      next = cur * Math.pow(1.06, clicks);
      break;
    case 'delay':
      next = cur + clicks * 0.5;
      break;
    default:
      next = cur + (clicks * (meta.max - meta.min)) / 40;
  }
  setParam(s, k, Math.max(meta.min, Math.min(meta.max, next)));
}

// ── formatting ───────────────────────────────────────────────────────────
export function fmt(s, k, v = val(s, k)) {
  const meta = pmeta(s, k);
  if (v === null || v === undefined || !meta) return '--';
  switch (meta.type) {
    case 'bool':
      return v ? 'On' : 'Off';
    case 'level':
      return v <= -90 ? '-inf' : (v > 0 ? '+' : '') + v.toFixed(1);
    case 'db':
      return (v > 0 ? '+' : '') + v.toFixed(1) + ' dB';
    case 'pan':
      return v === 0 ? 'C' : (v < 0 ? 'L' : 'R') + Math.abs(v);
    case 'freq':
      return v >= 1000 ? (v / 1000).toFixed(2) + ' kHz' : v.toFixed(v < 100 ? 1 : 0) + ' Hz';
    case 'time':
      return v >= 1000 ? (v / 1000).toFixed(2) + ' s' : v < 1 ? Math.round(v * 1000) + ' us' : v.toFixed(v < 10 ? 1 : 0) + ' ms';
    case 'delay':
      return v.toFixed(1) + ' ms';
    case 'pct':
      return Math.round(v) + ' %';
    case 'enum':
      if (k === 'comp.ratio') return (S.meta.compRatios[v] ?? 'inf') + ':1';
      if (k === 'hpf.slope') return (S.meta.hpfSlopes[v] ?? '?') + ' dB/oct';
      if (k.endsWith('.shape')) return S.meta.peqShapes[v] ?? `Type ${v}`;
      if (k.endsWith('.width')) return (S.meta.peqWidths[v]?.[0] ?? '?') + ' oct';
      if (k === 'comp.sc.type') return S.meta.scFilters[v] ?? `Type ${v}`;
      if (k === 'sg.type') return S.meta.sigTypes[v] ?? `Type ${v}`;
      if (k === 'rta.source') return v === 2 ? 'Fixed Channel' : 'Selected Channel';
      if (k === 'pafl.source') return S.meta.paflSources[v] ?? `Source ${v}`;
      if (k === 'surf.delayunits') return S.meta.delayUnits[v] ?? `Unit ${v}`;
      return String(v);
    default:
      return String(Math.round(v * 100) / 100);
  }
}

// ── DOM helper ───────────────────────────────────────────────────────────
export function h(tag, attrs = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [a, v] of Object.entries(attrs || {})) {
    if (a.startsWith('on')) el.addEventListener(a.slice(2), v);
    else if (a === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (v === true) el.setAttribute(a, '');
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(a, v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

// ── strips, layers, colours ────────────────────────────────────────────────
const NO_COLOR = '#23272b'; // strip with no colour set on the desk
// Palette named in the reference library (the desk's own colour list is not documented).
export const PALETTE = { Off: null, Red: '#ff0000', Green: '#00ff00', Blue: '#0000ff', Turquoise: '#00ffff', Yellow: '#ffff00', Pink: '#ff00ff', White: '#ffffff' };

// What the desk shows for a strip whose colour was never set, by strip type. Only the input
// default is known so far (reported from a real SQ-5); other types fall back to NO_COLOR.
const KIND_DEFAULT_COLOR = { ip: '#00ff00' };
export function stripColor(id) {
  const c = S.colors[id];
  if (c === '#000000') return NO_COLOR; // colour explicitly set to Off
  return c ?? KIND_DEFAULT_COLOR[S.strips[id]?.kind] ?? NO_COLOR;
}
export function defaultLayers() {
  const r = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i));
  const pad = (a) => [...a, ...Array(16).fill(null)].slice(0, 16);
  // Fallback only, used until the desk's own layout has been read.
  return [
    r('ip', 1, 16), r('ip', 17, 32), r('ip', 33, 48),
    pad([...r('st', 1, 3), ...r('fxr', 1, 4), null, ...r('dca', 1, 8)]),
    pad(r('mix', 1, 12)), pad([]),
  ]; // prettier-ignore
}
/** The desk's strip layout (first 16 slots per layer: the SQ-5 has 16 faders). */
export const layers = () => (S.layers ? S.layers.map((l) => l.slice(0, 16)) : defaultLayers());

/** The desk's SoftKey assignments (first 8: the SQ-5 has 8 keys). Until they have been read, the
 *  factory layout: Mute Groups 1-6, unassigned, Global Tap Tempo (Reference Guide 17.1). */
export function softkeys() {
  if (S.softkeys) return S.softkeys.slice(0, 8);
  return [...Array.from({ length: 6 }, (_, i) => ({ type: 'mg', code: 2, n: i + 1, s: 'mg' + (i + 1) })), { type: 'none', code: 0 }, { type: 'tap', code: 0x14 }];
}

/** Which (strip, key) a fader strip controls in the current sends-on-faders state. */
export function faderTarget(id) {
  const st = S.strips[id];
  if (!st) return null;
  if (ui.chToAll && st.kind === 'mix' && has(ui.sel, 'send.' + st.index)) return { s: ui.sel, k: 'send.' + st.index };
  if (ui.mix !== 'lr' && ['ip', 'st', 'fxr'].includes(st.kind)) {
    const k = ui.mix.startsWith('mix') ? 'send.' + ui.mix.slice(3) : 'fxsend.' + ui.mix.slice(2);
    return has(id, k) ? { s: id, k } : null;
  }
  return has(id, 'level') ? { s: id, k: 'level' } : null;
}
