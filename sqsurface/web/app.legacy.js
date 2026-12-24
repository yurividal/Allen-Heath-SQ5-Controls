(() => {
  var __defProp = Object.defineProperty, __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors, __getOwnPropNames = Object.getOwnPropertyNames, __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty, __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key3, value) => key3 in obj ? __defProp(obj, key3, { enumerable: !0, configurable: !0, writable: !0, value }) : obj[key3] = value, __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      __hasOwnProp.call(b, prop) && __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b))
        __propIsEnum.call(b, prop) && __defNormalProp(a, prop, b[prop]);
    return a;
  }, __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __esm = (fn, res, err) => function() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };

  // core.js
  function on(topic, fn) {
    return topics.has(topic) || topics.set(topic, /* @__PURE__ */ new Set()), topics.get(topic).add(fn), () => topics.get(topic).delete(fn);
  }
  function fire(topic, ...a) {
    let set = topics.get(topic);
    if (set) for (let fn of [...set]) fn(...a);
  }
  function setUi(key3, value) {
    ui[key3] !== value && (ui[key3] = value, fire("ui:" + key3, value), fire("ui", key3));
  }
  function notify(s, k) {
    let set = binds.get(s + "|" + k);
    if (set) for (let fn of [...set]) fn(val(s, k));
  }
  function send(msg) {
    ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
  }
  function apply(m) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    switch (m.t) {
      case "hello":
        S.meta = m.meta, S.version = m.version || "", S.strips = Object.fromEntries(m.meta.strips.map((s) => [s.id, s])), S.cfg = m.ui || {}, fire("hello");
        break;
      case "snap":
        Object.assign(S, { values: m.values, names: m.names, scenes: m.scenes, sceneCurrent: m.sceneCurrent, sceneSelected: m.sceneSelected, talk: m.talk, conn: m.conn, layers: (_a = m.layers) != null ? _a : null, colors: (_b = m.colors) != null ? _b : {}, groups: (_c = m.groups) != null ? _c : {}, gangs: (_d = m.gangs) != null ? _d : null, fx: (_e = m.fx) != null ? _e : null, softkeys: (_f = m.softkeys) != null ? _f : null, patch: (_g = m.patch) != null ? _g : null }), fire("snap");
        break;
      case "batch":
        for (let x of m.m) apply(x);
        break;
      case "p":
        ((_j = (_h = S.values)[_i = m.s]) != null ? _j : _h[_i] = {})[m.k] = m.v, notify(m.s, m.k);
        break;
      case "name":
        S.names[m.s] = m.v, fire("name", m.s);
        break;
      case "fx":
        S.fx = m.v, fire("fx");
        break;
      case "fxp":
        S.fx && (S.fx.units[m.u].p[m.i] = m.v), fire("fxp", m.u, m.i);
        break;
      case "gangs":
        S.gangs = m.v, fire("cfg");
        break;
      case "grp":
        S.groups[m.s] = m.v, fire("grp", m.s);
        break;
      case "color":
        S.colors[m.s] = m.v, fire("cfg");
        break;
      case "layers":
        S.layers = m.v, fire("cfg");
        break;
      case "softkeys":
        S.softkeys = m.v, fire("cfg");
        break;
      case "patch":
        S.patch = m.v, fire("patch");
        break;
      case "scenes":
        S.scenes = m.scenes, fire("scenes");
        break;
      case "scene":
        S.scenes[m.n - 1] = m.name, fire("scenes");
        break;
      case "sceneState":
        S.sceneCurrent = m.current, S.sceneSelected = m.selected, fire("scenes");
        break;
      case "talk":
        S.talk = m.v, fire("talk");
        break;
      case "conn":
        S.conn = m.conn, fire("conn");
        break;
      case "ui":
        Object.assign(S.cfg, m.v), fire("cfg");
        break;
      case "toast":
        fire("toast", m.text);
        break;
      case "m":
        S.meters = m, fire("meters");
        break;
      case "mon":
        fire("mon", [m.line]);
        break;
      case "monlog":
        fire("mon", m.lines, !0);
        break;
      case "found":
        fire("found", m.hosts);
        break;
    }
  }
  function connect() {
    ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`), ws.onmessage = (e) => apply(JSON.parse(e.data)), ws.onopen = () => fire("link", !0), ws.onclose = () => {
      fire("link", !1), setTimeout(connect, 1500);
    };
  }
  function setParam(s, k, v) {
    var _a, _b;
    if (!has(s, k)) return;
    ((_b = (_a = S.values)[s]) != null ? _b : _a[s] = {})[k] = v, notify(s, k);
    let id = s + "|" + k, slot2 = pending.get(id);
    if (slot2) {
      slot2.v = v;
      return;
    }
    send({ t: "set", s, k, v });
    let entry = { v: void 0 };
    pending.set(id, entry), setTimeout(() => {
      pending.delete(id), entry.v !== void 0 && setParam(s, k, entry.v);
    }, SEND_GAP_MS);
  }
  function levelToPos(db) {
    if (db <= -90) return 0;
    let m = FADER_MARKS;
    if (db >= 10) return 1;
    for (let i = 0; i < m.length - 2; i++) {
      let [d1, p1] = m[i], [d0, p0] = m[i + 1];
      if (db >= d0) return p0 + (db - d0) / (d1 - d0) * (p1 - p0);
    }
    return Math.max(5e-3, (db - LEVEL_FLOOR) / (-40 - LEVEL_FLOOR) * 0.11);
  }
  function posToLevel(pos) {
    if (pos <= 4e-3) return S.meta.levelOff;
    let m = FADER_MARKS;
    for (let i = 0; i < m.length - 2; i++) {
      let [d1, p1] = m[i], [d0, p0] = m[i + 1];
      if (pos >= p0) return d0 + (pos - p0) / (p1 - p0) * (d1 - d0);
    }
    return LEVEL_FLOOR + pos / 0.11 * (-40 - LEVEL_FLOOR);
  }
  function toPos(meta, v) {
    return v == null && (v = meta.def), meta.type === "level" ? levelToPos(v) : meta.type === "bool" ? v ? 1 : 0 : LOG_TYPES.has(meta.type) ? Math.log(v / meta.min) / Math.log(meta.max / meta.min) : (v - meta.min) / (meta.max - meta.min);
  }
  function fromPos(meta, pos) {
    if (pos = Math.max(0, Math.min(1, pos)), meta.type === "level") return Math.round(posToLevel(pos) * 10) / 10;
    if (meta.type === "bool") return pos >= 0.5;
    if (LOG_TYPES.has(meta.type)) return meta.min * Math.pow(meta.max / meta.min, pos);
    let v = meta.min + pos * (meta.max - meta.min);
    return meta.type === "enum" || meta.type === "pan" ? Math.round(v) : v;
  }
  function nudge(s, k, clicks) {
    let meta = pmeta(s, k);
    if (!meta) return;
    let cur = valOr(s, k), next;
    switch (meta.type) {
      case "enum":
        next = cur + Math.sign(clicks);
        break;
      case "pan":
        next = Math.round((Math.round(cur / 100 * 37) + clicks) / 37 * 100);
        break;
      case "level":
        next = cur <= -90 ? clicks > 0 ? LEVEL_FLOOR : cur : cur + clicks * 0.5 < LEVEL_FLOOR ? S.meta.levelOff : cur + clicks * 0.5;
        break;
      case "db":
        next = cur + clicks * (k === "gain" ? 1 : 0.5);
        break;
      case "freq":
        next = Math.pow(10, Math.log10(cur) + clicks * 425 / 15308);
        break;
      case "time":
        next = cur * Math.pow(1.06, clicks);
        break;
      case "delay":
        next = cur + clicks * 0.5;
        break;
      default:
        next = cur + clicks * (meta.max - meta.min) / 40;
    }
    setParam(s, k, Math.max(meta.min, Math.min(meta.max, next)));
  }
  function fmt(s, k, v = val(s, k)) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i;
    let meta = pmeta(s, k);
    if (v == null || !meta) return "--";
    switch (meta.type) {
      case "bool":
        return v ? "On" : "Off";
      case "level":
        return v <= -90 ? "-inf" : (v > 0 ? "+" : "") + v.toFixed(1);
      case "db":
        return (v > 0 ? "+" : "") + v.toFixed(1) + " dB";
      case "pan":
        return v === 0 ? "C" : (v < 0 ? "L" : "R") + Math.abs(v);
      case "freq":
        return v >= 1e3 ? (v / 1e3).toFixed(2) + " kHz" : v.toFixed(v < 100 ? 1 : 0) + " Hz";
      case "time":
        return v >= 1e3 ? (v / 1e3).toFixed(2) + " s" : v < 1 ? Math.round(v * 1e3) + " us" : v.toFixed(v < 10 ? 1 : 0) + " ms";
      case "delay":
        return v.toFixed(1) + " ms";
      case "pct":
        return Math.round(v) + " %";
      case "enum":
        return k === "comp.ratio" ? ((_a = S.meta.compRatios[v]) != null ? _a : "inf") + ":1" : k === "hpf.slope" ? ((_b = S.meta.hpfSlopes[v]) != null ? _b : "?") + " dB/oct" : k.endsWith(".shape") ? (_c = S.meta.peqShapes[v]) != null ? _c : `Type ${v}` : k.endsWith(".width") ? ((_e = (_d = S.meta.peqWidths[v]) == null ? void 0 : _d[0]) != null ? _e : "?") + " oct" : k === "comp.sc.type" ? (_f = S.meta.scFilters[v]) != null ? _f : `Type ${v}` : k === "sg.type" ? (_g = S.meta.sigTypes[v]) != null ? _g : `Type ${v}` : k === "rta.source" ? v === 2 ? "Fixed Channel" : "Selected Channel" : k === "pafl.source" ? (_h = S.meta.paflSources[v]) != null ? _h : `Source ${v}` : k === "surf.delayunits" ? (_i = S.meta.delayUnits[v]) != null ? _i : `Unit ${v}` : String(v);
      default:
        return String(Math.round(v * 100) / 100);
    }
  }
  function h(tag, attrs = {}, ...kids) {
    let [name, ...cls] = tag.split("."), el = document.createElement(name || "div");
    cls.length && (el.className = cls.join(" "));
    for (let [a, v] of Object.entries(attrs || {}))
      a.startsWith("on") ? el.addEventListener(a.slice(2), v) : a === "style" && typeof v == "object" ? Object.assign(el.style, v) : v === !0 ? el.setAttribute(a, "") : v !== !1 && v !== null && v !== void 0 && el.setAttribute(a, v);
    for (let kid of kids.flat()) kid != null && kid !== !1 && el.append(kid);
    return el;
  }
  function stripColor(id) {
    var _a, _b;
    let c = S.colors[id];
    return c === "#000000" ? NO_COLOR : (_b = c != null ? c : KIND_DEFAULT_COLOR[(_a = S.strips[id]) == null ? void 0 : _a.kind]) != null ? _b : NO_COLOR;
  }
  function defaultLayers() {
    let r = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)), pad = (a) => [...a, ...Array(16).fill(null)].slice(0, 16);
    return [
      r("ip", 1, 16),
      r("ip", 17, 32),
      r("ip", 33, 48),
      pad([...r("st", 1, 3), ...r("fxr", 1, 4), null, ...r("dca", 1, 8)]),
      pad(r("mix", 1, 12)),
      pad([])
    ];
  }
  function softkeys() {
    return S.softkeys ? S.softkeys.slice(0, 8) : [...Array.from({ length: 6 }, (_, i) => ({ type: "mg", code: 2, n: i + 1, s: "mg" + (i + 1) })), { type: "none", code: 0 }, { type: "tap", code: 20 }];
  }
  function faderTarget(id) {
    let st = S.strips[id];
    if (!st) return null;
    if (ui.chToAll && st.kind === "mix" && has(ui.sel, "send." + st.index)) return { s: ui.sel, k: "send." + st.index };
    if (ui.mix !== "lr" && ["ip", "st", "fxr"].includes(st.kind)) {
      let k = ui.mix.startsWith("mix") ? "send." + ui.mix.slice(3) : "fxsend." + ui.mix.slice(2);
      return has(id, k) ? { s: id, k } : null;
    }
    return has(id, "level") ? { s: id, k: "level" } : null;
  }
  var S, ui, topics, binds, Scope, val, pmeta, has, valOr, ws, SEND_GAP_MS, pending, toggle, FADER_MARKS, LEVEL_FLOOR, LOG_TYPES, NO_COLOR, PALETTE, KIND_DEFAULT_COLOR, layers, init_core = __esm({
    "core.js"() {
      S = {
        version: "",
        meta: null,
        // { strips, kinds, compRatios, hpfSlopes, peqShapes, levelOff }
        strips: {},
        // id -> strip meta
        values: {},
        // strip -> key -> value | null (unknown)
        names: {},
        scenes: [],
        sceneCurrent: null,
        sceneSelected: null,
        talk: null,
        conn: { status: "off", mode: "off", host: "", error: "", fw: "", meters: !1 },
        layers: null,
        // surface layers as read from the desk: 6 x 32 strip ids
        softkeys: null,
        // SoftKey assignments as read from the desk (16 keys)
        patch: null,
        // { in: {ip1: 'Local 1'}, out: [{i, s, lr, txt}] } as read from the desk
        groups: {},
        // id -> [DCA membership bits, mute group bits]
        fx: null,
        // FX rack read from the desk: { units: 8 x { type, code, preset, p: raw values }, tap: ms }
        gangs: null,
        // { members: 8 lists of strip ids, attrs: 8 bit masks } read from the desk
        colors: {},
        // LCD colours as read from the desk: id -> '#rrggbb' | null (none)
        cfg: {},
        // persisted, shared UI settings: softkeys, talkback
        meters: { v: {}, gr: {} }
      }, ui = {
        sel: "ip1",
        // selected strip
        layer: 0,
        // 0..5
        mix: "lr",
        // 'lr' | 'mix1'.. | 'fx1'..  (sends-on-faders target)
        chToAll: !1,
        band: "lf",
        page: "processing",
        armed: null,
        // 'copy' | 'paste' | 'reset' | null
        view: !1,
        touch: null
        // { s, k } parameter owned by the touchscreen rotary
      }, topics = /* @__PURE__ */ new Map();
      binds = /* @__PURE__ */ new Map(), Scope = class {
        constructor() {
          this.offs = [];
        }
        bind(s, k, fn) {
          let id = s + "|" + k;
          binds.has(id) || binds.set(id, /* @__PURE__ */ new Set()), binds.get(id).add(fn), this.offs.push(() => binds.get(id).delete(fn)), fn(val(s, k));
        }
        on(topic, fn) {
          this.offs.push(on(topic, fn));
        }
        dispose() {
          for (let off of this.offs) off();
          this.offs = [];
        }
      };
      val = (s, k) => {
        var _a, _b;
        return (_b = (_a = S.values[s]) == null ? void 0 : _a[k]) != null ? _b : null;
      }, pmeta = (s, k) => {
        var _a, _b, _c, _d;
        return (_d = (_c = (_b = S.meta) == null ? void 0 : _b.kinds[(_a = S.strips[s]) == null ? void 0 : _a.kind]) == null ? void 0 : _c[k]) != null ? _d : null;
      }, has = (s, k) => pmeta(s, k) !== null, valOr = (s, k) => {
        var _a, _b, _c;
        return (_c = (_b = val(s, k)) != null ? _b : (_a = pmeta(s, k)) == null ? void 0 : _a.def) != null ? _c : 0;
      }, ws = null;
      SEND_GAP_MS = 33, pending = /* @__PURE__ */ new Map();
      toggle = (s, k) => setParam(s, k, !val(s, k)), FADER_MARKS = [
        [10, 1],
        [5, 0.875],
        [0, 0.75],
        [-5, 0.625],
        [-10, 0.5],
        [-20, 0.36],
        [-30, 0.23],
        [-40, 0.11],
        [-100, 0]
      ], LEVEL_FLOOR = -60;
      LOG_TYPES = /* @__PURE__ */ new Set(["freq", "time"]);
      NO_COLOR = "#23272b", PALETTE = { Off: null, Red: "#ff0000", Green: "#00ff00", Blue: "#0000ff", Turquoise: "#00ffff", Yellow: "#ffff00", Pink: "#ff00ff", White: "#ffffff" }, KIND_DEFAULT_COLOR = { ip: "#00ff00" };
      layers = () => S.layers ? S.layers.map((l) => l.slice(0, 16)) : defaultLayers();
    }
  });

  // pages_routing.js
  function viewFor(s) {
    var _a;
    let kind = kindOf(s), v = (_a = tab.rtView) != null ? _a : "bank";
    return v === "chmix" && !CHMIX_KINDS.includes(kind) && (v = "sends"), v === "dcamg" && (kind === "dca" || kind === "mg") && (v = "bank"), v === "sends" && !SEND_KINDS.includes(kind) && (v = "bank"), v;
  }
  function routingTitle() {
    var _a;
    let v = viewFor(ui.sel);
    return v === "sends" ? kindOf(ui.sel) === "mtx" ? "Matrix View" : "Sends" : (_a = { bank: "Routing", chmix: "Ch/Mix Settings", dcamg: "DCA/MG Assign" }[v]) != null ? _a : "Routing";
  }
  function routingHome() {
    tab.rtView = "bank", tab.rtGroup = null, tab.rtName = !1, ui.page === "routing" && render();
  }
  function panTile(s, k, label) {
    let el = tile(s, k, label, "rt-pant");
    if (!el) return null;
    let a = arc();
    return el.append(a), scope.bind(s, k, (v) => {
      a.firstChild.style.transform = `rotate(${(v != null ? v : 0) / 100 * 42}deg)`, el.title = fmt(s, k, v);
    }), el;
  }
  function onBtn(s, k) {
    let el = h("button.sqb.rt-on", { type: "button", onclick: () => toggle(s, k) });
    return scope.bind(s, k, (v) => {
      el.textContent = v === null ? "--" : v ? "On" : "Off", el.classList.toggle("on", !!v);
    }), el;
  }
  function bar(s, lk, ok) {
    let fill = h("i"), el = h("div.rt-bar", {}, fill);
    if (!lk || !has(s, lk)) return h("div.rt-bar.none");
    let meta = pmeta(s, lk);
    scope.bind(s, lk, (v) => fill.style.height = Math.round(toPos(meta, v) * 100) + "%"), has(s, ok) && scope.bind(s, ok, (v) => el.classList.toggle("off", v === !1));
    let pk = ok ? ok.replace("on.", "pre.") : null;
    return pk && pk !== ok && has(s, pk) && scope.bind(s, pk, (v) => el.classList.toggle("pre", v === !0)), el;
  }
  function ppBtn(s, k) {
    if (!has(s, k)) return ni(sBtn("Post", "rt-pp post"));
    let el = h("button.sqb.rt-pp", { type: "button", onclick: () => toggle(s, k) });
    return scope.bind(s, k, (v) => {
      el.textContent = v === null ? "--" : v ? "Pre" : "Post", el.classList.toggle("pre", v === !0), el.classList.toggle("post", v === !1);
    }), el;
  }
  function grpCells(s, which) {
    let cells = seq(1, 8).map(() => h("i"));
    return addPainter(s, () => {
      let bits = bitsOf(s, which);
      cells.forEach((c, i) => {
        let member = !!(bits >> i & 1);
        c.classList.toggle("on", member), c.textContent = member ? i + 1 : "";
      });
    }), h("div.rt-cells", {}, ...cells);
  }
  function membersOf(gid) {
    let which = gid.startsWith("dca") ? 0 : 1, bit = S.strips[gid].index - 1;
    return S.meta.strips.filter((st) => bitsOf(st.id, which) >> bit & 1).map((st) => st.id);
  }
  function chanCol(s, view, open) {
    var _a;
    let kind = kindOf(s), go = (what) => (e) => (e.stopPropagation(), open(what)), col = (kids2) => h("div.rt-col" + (view === "bank" ? s === ui.sel ? ".sel" : "" : ".cur"), { onclick: () => view === "bank" && ui.sel !== s && setUi("sel", s) }, ...kids2), kids = [h("div.cname", { style: tint(s), title: "Name / Colour", onclick: go("name") }, (_a = S.names[s]) != null ? _a : s)];
    if (SET_BTN[kind]) {
      let live2 = CHMIX_KINDS.includes(kind), b = h("button.rt-set" + (view === "chmix" ? ".active" : ""), { type: "button", onclick: live2 ? go("chmix") : (e) => e.stopPropagation() }, h("span", {}, SET_BTN[kind]), h("i.rt-gear"));
      kids.push(live2 ? b : ni(b));
    }
    if (kind === "dca" || kind === "mg") {
      let list = h("div.rt-members");
      return addPainter(null, () => {
        let ids = membersOf(s);
        list.replaceChildren(...ids.slice(0, 28).map((id) => {
          var _a2;
          return h("span", {}, (_a2 = S.names[id]) != null ? _a2 : id);
        }), ...ids.length > 28 ? [h("span", {}, "...")] : []);
      }), kids.push(h("div.rt-blk.rt-sends", { onclick: go("group") }, hd("Members"), list)), col(kids);
    }
    kids.push(h("div.rt-blk" + (view === "dcamg" ? ".active" : ""), { onclick: go("dcamg") }, hd("DCA Assign"), grpCells(s, 0), hd("Mute Assign"), grpCells(s, 1)));
    let mtxRow = () => [hd("Matrix Sends"), barRow(s, seq(1, 6).map((n) => [n, null, null]))], sends = null;
    if (CH_KINDS.includes(kind) || kind === "grp") {
      let live2 = kind !== "grp";
      sends = h(
        "div.rt-blk.rt-sends",
        { onclick: go("sends") },
        hd("Main Sends"),
        barRow(s, [["LR", live2 && "level", "lron"]]),
        hd("Mix Sends"),
        barRow(s, seq(1, 6).map((n) => [n, live2 && "send." + n, "sendon." + n])),
        barRow(s, seq(7, 12).map((n) => [n, live2 && "send." + n, "sendon." + n])),
        hd("FX Sends"),
        barRow(s, seq(1, 4).map((n) => [n, live2 && "fxsend." + n, "fxsendon." + n])),
        ...kind === "grp" ? mtxRow() : []
      ), kind === "grp" && ni(sends);
    } else kind === "mix" || kind === "lr" ? sends = ni(h("div.rt-blk.rt-sends", { onclick: go("sends") }, h("div.grow"), ...mtxRow())) : kind === "mtx" && (sends = ni(h(
      "div.rt-blk.rt-sends",
      { onclick: go("sends") },
      hd("Matrix Sources"),
      h("div.rt-src", {}, h("div", {}, "LR"), ...seq(1, 12).map((n) => h("div", {}, n)))
    )));
    return kids.push(sends != null ? sends : h("div.grow")), col(kids);
  }
  function sendCol(s, { name, mix, lk, ok, pan, pre }) {
    let head = h("div.rt-shead", { title: "Sends on faders for this mix", onclick: () => setUi("mix", mix) }, name), mark = () => head.classList.toggle("active", ui.mix === mix);
    return scope.on("ui:mix", mark), mark(), h(
      "div.rt-scol",
      {},
      head,
      slot(pre ? ppBtn(s, ok.replace("on.", "pre.")) : null),
      slot(onBtn(s, ok)),
      slot(pan === "live" ? panTile(s, "pan", "Pan") : pan ? panStatic("Pan") : null),
      slot(tile(s, lk, "Level"))
    );
  }
  function sendsView(s) {
    var _a;
    let kind = kindOf(s), cols;
    if (CH_KINDS.includes(kind)) {
      cols = [sendCol(s, { name: "MainLR", mix: "lr", lk: "level", ok: "lron", pan: "live", pre: !1 })];
      for (let n of seq(1, 12)) has(s, "send." + n) && cols.push(sendCol(s, { name: nm("mix" + n), mix: "mix" + n, lk: "send." + n, ok: "sendon." + n, pan: stereo("mix" + n) ? "ni" : null, pre: !0 }));
      for (let n of seq(1, 4)) has(s, "fxsend." + n) && cols.push(sendCol(s, { name: (_a = S.names["fxs" + n]) != null ? _a : "FX" + n, mix: "fx" + n, lk: "fxsend." + n, ok: "fxsendon." + n, pan: null, pre: !0 }));
    } else kind === "grp" ? cols = [
      niCol("MainLR", !1, "Pan"),
      ...seq(1, 12).map((n) => niCol(nm("mix" + n), !0, stereo("mix" + n) ? "Pan" : null)),
      ...seq(1, 4).map((n) => {
        var _a2;
        return niCol((_a2 = S.names["fxs" + n]) != null ? _a2 : "FX" + n, !0, null);
      }),
      ...seq(1, 3).map((n) => niCol(nm("mtx" + n), !0, null))
    ] : cols = seq(1, 3).map((n) => niCol(nm("mtx" + n), !0, stereo(s) || kind === "lr" ? "Bal" : "Pan"));
    let el = h("div.rt-scols", { onscroll: () => sendScroll = el.scrollLeft }, ...cols), keep = sendScroll;
    return requestAnimationFrame(() => el.scrollLeft = keep), el;
  }
  function matrixView() {
    let src = (id) => {
      let bal = id === "lr" || stereo(id);
      return h(
        "div.rt-mp",
        {},
        h("div.rt-shead", {}, nm(id)),
        h("div.rt-mrow", {}, panStatic(bal ? "Bal" : "Pan"), ni(sBtn("Post", "rt-pp post"))),
        h("div.rt-mrow", {}, staticTile("Level"), ni(sBtn("On", "rt-on on")))
      );
    }, cols = [h("div.rt-mcol", {}, src("lr"), h("div.rt-mp.none"))];
    for (let n = 1; n <= 12; n += 2) cols.push(h("div.rt-mcol", {}, src("mix" + n), src("mix" + (n + 1))));
    return h("div.rt-scols", {}, ...cols);
  }
  function chMixView(s) {
    let kind = kindOf(s), allAssign = (key3, v) => () => {
      if (confirm(`${v ? "Assign" : "Unassign"} all channels ${v ? "to" : "from"} ${nm(s)}?`))
        for (let st of S.meta.strips) has(st.id, key3) && setParam(st.id, key3, v);
    }, follow = (text, state) => h("div.inkey", {}, h("span", {}, text), ni(sBtn(state, "rt-on" + (state === "On" ? " on" : "")))), sendSettings = (title, key3) => panel(
      title,
      "rt-big",
      lab("Channel Source", ni(h("span.vbtn.rt-vsel", {}, "Post Compressor"))),
      lab("Assign", h("button.sqb.rt-on", { type: "button", onclick: allAssign(key3, !0) }, "All On"), h("button.sqb.rt-on", { type: "button", onclick: allAssign(key3, !1) }, "All Off")),
      lab("Pre-Fade", ni(sBtn("All Pre", "rt-on")), ni(sBtn("All Post", "rt-on")))
    ), outBal = () => has(s, "pan") ? panel("Output Bal", "rt-small", panTile(s, "pan", "Bal")) : null, kids;
    return kind === "ip" || kind === "st" ? kids = [
      panel("Direct Out", "rt-small", staticTile("Level")),
      panel(
        "Global Direct Out Settings",
        "rt-big",
        lab("Direct Out Source", ni(h("span.vbtn.rt-vsel", {}, "Post Compressor"))),
        h("div.rt-fgrid", {}, follow("Follow Fader", "Off"), follow("Follow Mute", "On"), follow("Follow DCA Fader", "Off"), follow("Follow DCA Mute", "Off"), h("span"), follow("Follow Mute Group", "Off"))
      )
    ] : kind === "grp" ? kids = [outBal(), panel("Group Settings", "rt-big", lab("Assign", ni(sBtn("All On", "rt-on")), ni(sBtn("All Off", "rt-on"))))] : kind === "mix" ? kids = [sendSettings("Aux Send Settings", "sendon." + S.strips[s].index)] : kind === "fxs" ? kids = [sendSettings("FX Send Settings", "fxsendon." + S.strips[s].index)] : kids = [outBal()], h("div.rt-cm", {}, ...kids);
  }
  function assignBtn(s, which, bit) {
    let k = (which === 0 ? "dca." : "mgrp.") + (bit + 1);
    if (has(s, k)) {
      let el2 = h("button.sqb.rt-asg", { type: "button", onclick: () => toggle(s, k) }, h("i.rt-led"), "Assign");
      return scope.bind(s, k, (v) => el2.classList.toggle("on", v === null ? !!(bitsOf(s, which) >> bit & 1) : !!v)), el2;
    }
    let el = ni(h("button.sqb.rt-asg", { type: "button" }, h("i.rt-led"), "Assign"));
    return addPainter(s, () => el.classList.toggle("on", !!(bitsOf(s, which) >> bit & 1))), el;
  }
  function dcaMgView(s, openGroup) {
    let col = (gid, which) => h(
      "div.rt-gcol",
      {},
      h("div.rt-gh", {}, nm(gid)),
      assignBtn(s, which, S.strips[gid].index - 1),
      h("button.sqb.rt-view", { type: "button", onclick: () => openGroup(gid) }, "View")
    ), block = (title, prefix, which) => h("div.rt-gp", {}, h("div.pnl-h", {}, title), h("div.rt-grow", {}, ...seq(1, 8).map((n) => col(prefix + n, which))));
    return h("div.rt-gwrap", {}, block("DCAs", "dca", 0), block("Mute Groups", "mg", 1));
  }
  function groupWindow(gid, close) {
    let which = gid.startsWith("dca") ? 0 : 1, bit = S.strips[gid].index - 1, cells = S.meta.strips.filter((st) => !["dca", "mg", "sys"].includes(st.kind)).map((st) => {
      var _a;
      return h("div.rt-vcell", {}, h("div.rt-vname", { style: tint(st.id) }, (_a = S.names[st.id]) != null ? _a : st.id), assignBtn(st.id, which, bit));
    }), master = which === 0 ? [tile(gid, "mute", "Mute", "red"), tile(gid, "level", "Level")] : [tile(gid, "on", "Mute", "red")];
    return h("div.rt-win", {}, h("div.rt-winh", {}, h("b", {}, nm(gid)), ...master, btn("Close", close)), h("div.rt-wing", {}, ...cells));
  }
  function pageRouting() {
    var _a;
    painters = [];
    let s = ui.sel, view = viewFor(s), redraw = () => render(), open = (id) => (what) => {
      what === "name" ? tab.rtName = !0 : what === "group" ? tab.rtGroup = id : tab.rtView = view !== "bank" && id === s && tab.rtView === what ? "bank" : what, ui.sel === id ? redraw() : setUi("sel", id);
    }, main;
    if (view === "bank") {
      let ids = ((_a = layers()[ui.layer]) != null ? _a : []).slice(0, 16);
      main = h("div.rt-bank", {}, ...ids.map((id) => id && S.strips[id] ? chanCol(id, "bank", open(id)) : h("div.rt-col.empty")));
      let at = ids.indexOf(s);
      requestAnimationFrame(() => main.scrollLeft = at >= 8 ? main.scrollWidth : 0);
    } else {
      let right = view === "chmix" ? chMixView(s) : view === "dcamg" ? dcaMgView(s, (gid) => (tab.rtGroup = gid, redraw())) : kindOf(s) === "mtx" ? matrixView() : sendsView(s);
      main = h("div.rt-detail", {}, chanCol(s, view, open(s)), right);
    }
    let closeAll = () => (tab.rtGroup = null, tab.rtName = !1, redraw()), over = null;
    tab.rtGroup && S.strips[tab.rtGroup] ? over = groupWindow(tab.rtGroup, closeAll) : tab.rtName && (over = h("div.rt-pop", { onclick: (e) => e.target === over && closeAll() }, panel("Name / Colour", "rt-namewin", ...nameEditor(s), btn("Close", closeAll)))), scope.on("grp", (id) => painters.forEach(([sid, fn]) => (sid === null || sid === id) && fn())), scope.on("ui:layer", () => ui.page === "routing" && viewFor(ui.sel) === "bank" && render());
    for (let t of ["name", "cfg", "patch"]) scope.on(t, soon);
    return [h("div.rt-root", {}, main, over)];
  }
  var CH_KINDS, SEND_KINDS, SET_BTN, CHMIX_KINDS, kindOf, nm, stereo, seq, painters, addPainter, bitsOf, raf, soon, sendScroll, hd, sBtn, staticTile, arc, panStatic, slot, lab, barRow, niCol, init_pages_routing = __esm({
    "pages_routing.js"() {
      init_core();
      init_screen();
      CH_KINDS = ["ip", "st", "fxr"], SEND_KINDS = [...CH_KINDS, "grp", "mix", "lr", "mtx"], SET_BTN = { ip: "Dir Out", st: "Dir Out", grp: "Group", mix: "Aux Snd", fxs: "FX Snd", lr: "Main Snd", mtx: "Matrix" }, CHMIX_KINDS = ["ip", "st", "grp", "mix", "fxs", "lr"], kindOf = (s) => {
        var _a;
        return (_a = S.strips[s]) == null ? void 0 : _a.kind;
      }, nm = (id) => {
        var _a, _b, _c, _d;
        return id === "lr" && ((_a = S.names.lr) != null ? _a : "LR") === "LR" ? "MainLR" : (_d = (_c = S.names[id]) != null ? _c : (_b = S.strips[id]) == null ? void 0 : _b.label) != null ? _d : id;
      }, stereo = (id) => {
        var _a, _b;
        return !!((_b = (_a = S.patch) == null ? void 0 : _a.out) != null && _b.some((o) => o.s === id && o.lr));
      }, seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
      on("ui:page", (p) => {
        p === "routing" && (tab.rtView = "bank", tab.rtGroup = null, tab.rtName = !1);
      });
      painters = [], addPainter = (s, fn) => (painters.push([s, fn]), fn()), bitsOf = (s, which) => (S.groups[s] || [0, 0])[which] || 0, raf = 0, soon = () => raf || (raf = requestAnimationFrame(() => (raf = 0, ui.page === "routing" && render()))), sendScroll = 0, hd = (text) => h("div.rt-h", {}, text), sBtn = (text, cls) => h("span.sqb " + cls, {}, text), staticTile = (label, text = "--") => ni(h("div.tile.rt-static", {}, h("span", {}, label), h("div.vb", {}, h("b", {}, text), h("u", {}, h("i"))))), arc = () => h("div.rt-arc", {}, h("i"));
      panStatic = (label) => ni(h("div.tile.rt-pant.rt-static", {}, h("span", {}, label), arc()));
      slot = (...kids) => h("div.rt-slot", {}, ...kids), lab = (text, ...kids) => h("div.inkey.rt-lab", {}, h("span", {}, text), h("div.row", {}, ...kids));
      barRow = (s, items) => h("div.rt-bars", {}, ...items.map(([label, lk, ok]) => h("div.rt-bc", {}, bar(s, lk, ok), h("b", {}, label))));
      niCol = (name, pre, pan) => h("div.rt-scol", {}, h("div.rt-shead", {}, name), slot(pre ? ni(sBtn("Post", "rt-pp post")) : null), slot(ni(sBtn("On", "rt-on on"))), slot(pan ? panStatic(pan) : null), slot(staticTile("Level")));
    }
  });

  // pages_meters.js
  function metersTitle() {
    var _a, _b;
    return (_b = TITLES[(_a = tab.mtTab) != null ? _a : "input"]) != null ? _b : "Meters";
  }
  function pageMeters() {
    var _a, _b;
    (_b = (_a = tab).mtTab) != null || (_a.mtTab = "input"), TITLES[tab.mtTab] || (tab.mtTab = "input");
    let bars = [], scale = () => h("div.mt-scale", {}, h("div.mt-zone", {}, ...SCALE.map(([t, db]) => h("span", { style: { bottom: lvPos(db) * 100 + "%" } }, t)))), cell = (id, label, live2 = !0) => {
      var _a2;
      if (!id) return h("div.mt-cell.mt-pad");
      let fill = h("i"), dyn = live2 && has(id, "comp.on") && has(id, "gate.on"), grFill = dyn ? h("i") : null, grEl = dyn ? h("div.mt-gr", {}, grFill) : null, gate = dyn ? h("em.mt-gate") : null, el = h("div.mt-cell", {}, h("div.mt-zone", {}, h("div.mt-lv", {}, fill, h("u")), grEl), h("div.mt-name", {}, gate, h("span", {}, label != null ? label : nm2(id))));
      return dyn && (scope.bind(id, "comp.on", (v) => grEl.classList.toggle("in", !!v)), scope.bind(id, "gate.on", (v) => gate.classList.toggle("in", !!v))), live2 ? (bars.push({ id, fill, grFill, gate }), METERED.includes((_a2 = S.strips[id]) == null ? void 0 : _a2.kind) || S.meters.v[id] !== void 0 ? el : ni(el)) : el;
    }, row = (ids, live2 = !0) => h("div.mt-row", {}, scale(), ...Array.from({ length: 16 }, (_, i) => cell(ids[i], void 0, live2)), scale()), source = (label, value) => h("div.mt-src", {}, h("span", {}, label[0], h("br"), label[1]), ni(h("span.vbtn.mt-vsel", {}, value))), noData = () => S.conn.meters ? null : note("No meter data is arriving from the desk. A firewall on this computer may be blocking it (UDP from the desk)."), main;
    switch (tab.mtTab) {
      case "input":
        main = [
          source(["Input Meter", "Source"], "Post Compressor"),
          h("div.mt-rows", {}, row(seq2("ip", 1, 16)), row(seq2("ip", 17, 32)), row(seq2("ip", 33, 48)), row(seq2("st", 1, 3)), noData())
        ];
        break;
      case "fx":
        main = [h("div.mt-rows", {}, row(seq2("fxs", 1, 4)), row(seq2("fxr", 1, 8)), noData())];
        break;
      case "mix":
        main = [
          source(["Mix Meter", "Source"], "Post Delay/Fader"),
          h("div.mt-rows", {}, row([...seq2("mix", 1, 12), "lr", ...seq2("mtx", 1, 3)]), noData())
        ];
        break;
      case "usb": {
        let patched = (n) => {
          var _a2, _b2;
          return Object.keys((_b2 = (_a2 = S.patch) == null ? void 0 : _a2.in) != null ? _b2 : {}).filter((id) => S.patch.in[id] === `USB ${n}`).pop();
        }, usbRow = (a, b, label) => ni(h("div.mt-row", {}, scale(), ...seq2("", a, b).map((n) => cell("usb", label(n), !1)), scale())), inName = (n) => patched(n) ? nm2(patched(n)) : "USB" + n;
        main = [h(
          "div.mt-rows",
          {},
          h("div.pnl-h", {}, "USB Inputs"),
          usbRow(1, 16, inName),
          usbRow(17, 32, inName),
          h("div.pnl-h", {}, "USB Outputs"),
          usbRow(1, 16, (n) => "USB" + n),
          usbRow(17, 32, (n) => "USB" + n)
        )];
        break;
      }
      case "rta": {
        let band = (t) => h("div.mt-band", {}, h("i"), h("span", {}, t)), dial = (label, lo, hi, a) => ni(h("div.mt-dialbox", {}, h("span", {}, label), h("i.mt-dial", { style: { transform: `rotate(${a}deg)` } }), h("div.mt-lohi", {}, h("small", {}, lo), h("small", {}, hi))));
        main = [
          ni(h(
            "div.mt-rta",
            {},
            h("div.mt-vlabel", {}, h("span", {}, "31 BAND 1/3 OCTAVE ANALYSER")),
            h("div.mt-rtarows", {}, h("div.mt-bands", {}, ...RTA_BANDS.map(band)), h("div.mt-bands", {}, ...RTA_BANDS.map(band)))
          )),
          h(
            "div.mt-rtaset",
            {},
            h("div.mt-vlabel", {}, h("span", {}, "RTA SETTINGS")),
            h("div.mt-sgrp", {}, dial("Average", "Slow", "Fast", 140)),
            h(
              "div.mt-sgrp",
              {},
              dial("Max / Peak", "Slow", "Fast", 140),
              ni(h("div.mt-sw3", {}, h("div.mt-sw3t", {}, h("i")), h("div.mt-lohi", {}, h("small", {}, "Max"), h("small", {}, "Off"), h("small", {}, "Peak"))))
            ),
            h("div.mt-sgrp.mt-sgrow", {}, dial("Trim", "Lo", "Hi", 40), ni(h("span.sqb.mt-lf", {}, "LF", h("br"), "Damping"))),
            h("div.mt-sgrp", {}, h("span", {}, "Source"), ni(h("span.vbtn.mt-vsel", {}, "PAFL")), h("span.vbtn.mt-vsel.mt-off", {}, "None")),
            h("div.mt-sgrp", {}, ni(h("div.mt-ms", {}, h("span", {}, "Mono"), h("span.on", {}, "Stereo"))))
          )
        ];
        break;
      }
      default: {
        let ROWS = [
          ["Upper Nominal Level", "12.0 dB", "Orange", "#f58220", "#fff"],
          ["Nominal Level", "3.0 dB", "Orange/ Yellow", "#f5a623", "#333"],
          ["Lower Nominal Level", "-20.0 dB", "Green", "#7ed321", "#222"],
          ["Signal Presence", "-40.0 dB", "Green/ Blue", "#2f6f6f", "#fff"],
          ["Active 'Open Mic'", "-50.0 dB", "Blue", "#2a4fa8", "#fff"]
        ], box2 = (text, cls = "", style = {}) => h("span.mt-cbox " + cls, { style }, text);
        main = [h(
          "div.mt-chan",
          {},
          h(
            "div.mt-ctable",
            {},
            h("div.mt-crow.mt-chead", {}, h("b", {}, "Audio Signal State"), h("b", {}, "Audio Level"), h("b", {}, "Colour"), h("b", {}, "Intensity")),
            ...ROWS.map(([state, level, colour, bg, fg]) => h(
              "div.mt-crow",
              {},
              h("b", {}, state),
              h("div", {}, h("em", {}, ">"), ni(box2(level))),
              h("div", {}, ni(box2(colour, "mt-col", { background: bg, color: fg }))),
              h("div", {}, ni(box2("Variable 2")))
            )),
            h("div.mt-crow.mt-inactive", {}, h("b", {}, "Inactive"), h("div", {}, h("em", {}, "<"), box2("-50.0 dB")), h("div", {}, box2("Off")), h("div", {}, box2("Fixed")))
          ),
          ni(h("span.sqb.mt-restore", {}, "Restore", h("br"), "to", h("br"), "Defaults"))
        )];
      }
    }
    let paint = () => {
      var _a2, _b2;
      for (let b of bars) {
        if (b.fill.style.height = lvPos(S.meters.v[b.id]) * 100 + "%", !b.grFill) continue;
        let [gateGr, compGr] = (_b2 = (_a2 = S.meters.gr) == null ? void 0 : _a2[b.id]) != null ? _b2 : [0, 0];
        b.grFill.style.height = Math.max(0, Math.min(1, compGr / 30)) * 100 + "%", b.gate.classList.toggle("act", gateGr > 0);
      }
    };
    scope.on("meters", paint), paint();
    let tabs = h("div.sidetabs.mt-tabs", {}, ...TABS.map(([id, l1, l2, icon]) => {
      let ico2 = h("span.mt-ico");
      return ico2.innerHTML = icon, h("button.stab" + (id === tab.mtTab ? ".active" : ""), { type: "button", onclick: () => (tab.mtTab = id, render()) }, ico2, h("span", {}, l1), l2 ? h("span", {}, l2) : null);
    }));
    return [h("div.single", {}, tabs, h("div.mt-main.mt-" + tab.mtTab, {}, ...main))];
  }
  var SVG, TABS, TITLES, SCALE, lvPos, RTA_BANDS, METERED, seq2, nm2, init_pages_meters = __esm({
    "pages_meters.js"() {
      init_core();
      init_screen();
      SVG = (body2) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body2}</svg>`, TABS = [
        ["input", "Input", "Meters", SVG('<path d="M9 5h11v14H9"/><path d="M3 12h10M10 9l3 3-3 3"/>')],
        ["fx", "FX", "Meters", SVG('<rect x="3" y="4" width="18" height="16"/><path d="M7 16V8h4M7 12h3M13 8l5 8M18 8l-5 8"/>')],
        ["mix", "Mix", "Meters", SVG('<path d="M15 5H4v14h11"/><path d="M11 12h10M18 9l3 3-3 3"/>')],
        ["usb", "USB", "Meters", SVG('<path d="M3 12h17M17 9l3 3-3 3M7 12l3-4h3M9 12l3 4h3"/><circle cx="4" cy="12" r="1.5"/>')],
        ["rta", "RTA", "", SVG('<rect x="3" y="4" width="18" height="16"/><path d="M7 17v-4M10 17V9M13 17v-6M16 17V8"/>')],
        ["chan", "Channel", "Meters", SVG('<rect x="5" y="3" width="14" height="18"/><path d="M12 3v18M5 9h14M5 15h14"/>')]
      ], TITLES = { input: "Input Meters", fx: "FX Meters", mix: "Mix Meters", usb: "USB Meters", rta: "RTA", chan: "Channel Meters" }, SCALE = [["Pk", 18], ["+10", 10], ["0", 0], ["-10", -10], ["-20", -20], ["-30", -30], ["-40", -40]], lvPos = (db) => db == null ? 0 : Math.max(0, Math.min(1, (db + 40) / 58)), RTA_BANDS = ["20", "25", "31.5", "40", "50", "63", "80", "100", "125", "160", "200", "250", "315", "400", "500", "630", "800", "1k", "1k25", "1k6", "2k", "2k5", "3k15", "4k", "5k", "6k3", "8k", "10k", "12k5", "16k", "20k"], METERED = ["ip", "mix", "lr", "mtx"], seq2 = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)), nm2 = (id) => {
        var _a, _b, _c;
        return (_c = (_b = S.names[id]) != null ? _b : (_a = S.strips[id]) == null ? void 0 : _a.label) != null ? _c : id;
      };
    }
  });

  // pages_fx.js
  function liveKnob(el, i, lo, hi) {
    if (!S.fx) return ni(el);
    let u = unitNo, paint = () => {
      var _a;
      return el.style.transform = `rotate(${((((_a = raw(i)) != null ? _a : lo) - lo) / (hi - lo) - 0.5) * 270}deg)`;
    };
    scope.on("fxp", (uu, ii) => uu === u - 1 && ii === i && paint()), paint();
    let y0 = 0, v0 = 0, move = (e) => send({ t: "fxp", u: u - 1, i, v: Math.round(Math.max(lo, Math.min(hi, v0 + (y0 - e.clientY) / 120 * (hi - lo)))) });
    return el.style.touchAction = "none", el.onpointerdown = (e) => {
      var _a;
      return el.setPointerCapture(e.pointerId), y0 = e.clientY, v0 = (_a = raw(i)) != null ? _a : lo, el.onpointermove = move;
    }, el.onpointerup = el.onpointercancel = () => el.onpointermove = null, el;
  }
  function liveSwitch(el, i, cls = "on", flip = !1) {
    if (!S.fx) return ni(el);
    let u = unitNo, paint = () => {
      var _a;
      return el.classList.toggle(cls, ((_a = raw(i)) != null ? _a : 32768) > 32768 !== flip);
    };
    return scope.on("fxp", (uu, ii) => uu === u - 1 && ii === i && paint()), paint(), el.onclick = () => {
      var _a;
      return send({ t: "fxp", u: u - 1, i, v: ((_a = raw(i)) != null ? _a : 32768) > 32768 ? 32768 : 32784 });
    }, el;
  }
  function followSel() {
    if (!selChanged) return !1;
    selChanged = !1;
    let m = /^fx[sr](\d)$/.exec(ui.sel);
    return !m || !has("sys", "surf.fxfollow") || !valOr("sys", "surf.fxfollow") || tab.fx === +m[1] ? !1 : (tab.fx = +m[1], !0);
  }
  function lbox(label, i, kind, lo, hi) {
    let box2 = h("span.fx-pvb", {}, "--"), el = h("div.fx-pv", {}, box2, h("small", {}, label));
    if (!S.fx) return h("div.fx-pv", {}, ni(box2), h("small", {}, label));
    let u = unitNo, paint = () => box2.textContent = raw(i) === null ? "--" : FXFMT[kind](raw(i));
    scope.on("fxp", (uu, ii) => uu === u - 1 && ii === i && paint()), paint();
    let set = (v) => send({ t: "fxp", u: u - 1, i, v: Math.round(Math.max(lo, Math.min(hi, v))) }), y0 = 0, v0 = 0, move = (e) => set(v0 + (y0 - e.clientY) / 160 * (hi - lo));
    return box2.style.touchAction = "none", box2.style.cursor = "ns-resize", box2.title = "Drag up or down, or scroll", box2.onpointerdown = (e) => {
      var _a;
      return box2.setPointerCapture(e.pointerId), y0 = e.clientY, v0 = (_a = raw(i)) != null ? _a : lo, box2.onpointermove = move;
    }, box2.onpointerup = box2.onpointercancel = () => box2.onpointermove = null, box2.addEventListener("wheel", (e) => {
      var _a;
      return e.preventDefault(), set(((_a = raw(i)) != null ? _a : lo) + (e.deltaY < 0 ? 1 : -1) * (hi - lo) / 200);
    }, { passive: !1 }), el;
  }
  function knob(label, [tl, tr, bl, br] = [], cls = "", labelTop = !1, live2 = null) {
    let lab3 = label ? h("small.fx-kl", {}, label) : null, marks2 = (a, b) => h("span.fx-km", {}, h("i", {}, a != null ? a : ""), h("i", {}, b != null ? b : "")), cap = live2 ? liveKnob(h("span.fx-kc"), ...live2) : ni(h("span.fx-kc"));
    return h("div.fx-knob " + cls, {}, labelTop ? lab3 : null, h("div.fx-kr", {}, marks2(tl, bl), cap, marks2(tr, br)), labelTop ? null : lab3);
  }
  function unitSmr() {
    var _a;
    let pg2 = SMR_EXPERT[(_a = tab.fxExpPage) != null ? _a : 0];
    return h(
      "div.fx-u.fx-smr",
      {},
      h(
        "div.fx-ucol.fx-smr-l",
        {},
        h("div.fx-smr-logo", {}, h("b", {}, "SMR"), h("span", {}, h("i", {}, "Spatial Modelling"), h("i", {}, "REVERBERATOR")), h("b", {}, "Live")),
        h("div.fx-smr-bar"),
        h("div.fx-smr-disp", {}, presetOf(unitNo) || "--"),
        // preset name, as read from the desk
        h("div.fx-smr-box", {}, lbox("LF Cut", 0, "lfcut", 10666, 30615), lbox("HF Cut", 1, "hz", 41314, 56622))
      ),
      h(
        "div.fx-ucol.fx-smr-r",
        {},
        h("div.fx-smr-row", {}, lbox("Predelay", 2, "ms", 32768, 35488), lbox("Decay Time", 3, "s", 29790, 41705), lbox("HF Decay", 4, "hz", 41314, 56622), lbox("HF Slope", 5, "x", 32784, 32928)),
        h(
          "div.fx-smr-box.fx-smr-exp",
          {},
          h(
            "div.fx-smr-row",
            {},
            h("span.fx-pvb.fx-small" + (tab.fxExpert ? ".active" : ""), { onclick: () => (tab.fxExpert = !tab.fxExpert, render()) }, "Expert"),
            h("b.fx-smr-pg", {}, tab.fxExpert ? pg2[0] : ""),
            h("span.fx-pvb.fx-small", { onclick: () => {
              var _a2;
              return tab.fxExpert && (tab.fxExpPage = (((_a2 = tab.fxExpPage) != null ? _a2 : 0) + 1) % SMR_EXPERT.length, render());
            } }, "Page")
          ),
          h("div.fx-smr-row", {}, ...[0, 1, 2, 3].map((k) => tab.fxExpert && pg2[1][k] ? lbox(...pg2[1][k]) : h("span.fx-pvb.fx-none")))
        )
      )
    );
  }
  function unitTap() {
    var _a, _b;
    S.fx && scope.on("fxp", (uu, ii) => uu === unitNo - 1 && ii === 13 && render());
    let bpm = ((_a = raw(13)) != null ? _a : 32768) > 32768, global = ((_b = raw(10)) != null ? _b : 32768) > 32768, led2 = () => h("i.fx-tled"), DIV = ["1/16r", "1/16", "1/8r", "1/16.", "1/8", "1/4r", "1/8.", "1/4", "1/2r", "1/4.", "1/2", "1r", "1/2."], division = (side, i) => {
      let el = h("span.fx-tsel", { title: "Scroll, or tap the top or bottom half" }, "--");
      if (!S.fx) return h("div.fx-tdiv", {}, h("small", {}, side), ni(el));
      let u = unitNo, step = () => {
        var _a2;
        return Math.max(0, Math.min(12, Math.round((((_a2 = raw(i)) != null ? _a2 : 32768) - 32768) / 16)));
      }, paint = () => el.textContent = DIV[step()], go = (d) => send({ t: "fxp", u: u - 1, i, v: 32768 + 16 * Math.max(0, Math.min(12, step() + d)) });
      return scope.on("fxp", (uu, ii) => uu === u - 1 && ii === i && paint()), paint(), el.style.cursor = "pointer", el.onclick = (e) => go(e.offsetY < el.clientHeight / 2 ? 1 : -1), el.addEventListener("wheel", (e) => (e.preventDefault(), go(e.deltaY < 0 ? 1 : -1)), { passive: !1 }), h("div.fx-tdiv", {}, h("small", {}, side), el);
    }, mid = bpm ? [division("L", 11), led2(), h("div.fx-tdiv", {}, h("small", {}, "Tap"), h("span.fx-tapbtn", { title: "Beats per minute" }, global && S.fx ? String(Math.floor(6e4 / S.fx.tap)) : "--")), led2(), division("R", 12)] : [lbox("L TAP", 0, "rawms", 5, 2700), led2(), led2(), lbox("R TAP", 1, "rawms", 5, 2700)];
    return h(
      "div.fx-u.fx-tapd",
      {},
      h(
        "div.fx-ucol.fx-tap-l",
        {},
        group("Input Filters", "", knob("", ["150", "1k", "20", "8k"], "", !1, [5, 10699, 50530]), knob("", ["1k6", "5k", "400", "20k"], "", !1, [6, 30615, 56622])),
        h("div.fx-blank"),
        h("div.fx-preset", {}, presetOf(unitNo))
      ),
      h(
        "div.fx-ucol.fx-tap-c",
        {},
        h("div.fx-tap-logo", {}, h("b", {}, "STEREO"), h("span", {}, "Tap Delay")),
        h("div.fx-urow.fx-tap-mid", {}, ...mid),
        ledBtn("Link", 9),
        h("div.fx-urow", {}, sw("Local Tap", "Global Tap", "", 10), sw("BPM", "ms", "", 13, !0))
      ),
      h(
        "div.fx-ucol.fx-tap-r",
        {},
        group("Feedback Filter", "", knob("Frequency", ["3k", "7k", "1k", "20k"], "", !0, [7, 36707, 56622]), knob("Slope", ["", "", "0", "10"], "", !0, [8, 32784, 32928])),
        ledBtn("Scatter", 2),
        h("div.fx-urow", {}, group("", "", knob("Feedback", ["", "", "0", "10"], "", !0, [3, 32784, 33088])), group("", "", knob("Width", ["", "", "Mono", "LR"], "", !0, [4, 32784, 33088])))
      )
    );
  }
  function unitAdt() {
    return h(
      "div.fx-u.fx-adt",
      {},
      h(
        "div.fx-ucol.fx-adt-l",
        {},
        h("div.fx-adt-logo", {}, h("b", {}, "A.D.T"), h("span", {}, "DOUBLER"), h("small", {}, "Automatic Double Tracking Unit")),
        h("div.fx-blank.fx-line"),
        h("div.fx-preset", {}, presetOf(unitNo)),
        sw("DOUBLE TRACK", "QUAD TRACK", "fx-h", 6)
      ),
      group(
        "",
        "fx-adt-m",
        h("div.fx-urow", {}, knob("DELAY SEPERATION", [], "red", !1, [5, 32784, 33088]), knob("THICKNESS", [], "red", !1, [3, 32784, 33088])),
        h("div.fx-adt-wide", {}, h("small", {}, "WIDE"), sw("OFF", "ON", "fx-h", 4))
      ),
      group("", "fx-adt-a", h("small", {}, "AUTOPAN"), knob("SPEED", [], "red", !1, [7, 32784, 33088]), knob("DEPTH", ["", "", "OFF", ""], "blue", !1, [8, 32768, 37888]))
    );
  }
  function backPanel() {
    return h(
      "div.fx-u.fx-back",
      {},
      h("div.fx-ucol.fx-back-l", {}, ni(h("span.vbtn", {}, "--")), ni(h("span.fx-cur", {}, "--"))),
      h("div.fx-back-src", {}, ni(h("span.vbtn.fx-bsrc", {}, "--")), ni(h("span.vbtn", {}, "--"))),
      h("div.fx-ucol.fx-back-r", {}, ni(h("span.sqb", {}, "Apply")), ni(h("span.sqb", {}, "Cancel")))
    );
  }
  function libraryPop() {
    let close = () => (tab.fxLib = !1, render()), lb = (text, cls = "") => ni(h("span.sqb.fx-lbtn " + cls, {}, text));
    return [
      h("div.fx-dim", { onclick: close }),
      h(
        "div.fx-pop",
        {},
        h("button.fx-x", { type: "button", title: "Close", onclick: close }, "\xD7"),
        h("div.fx-lib-l", {}, h("b", {}, "FX Library")),
        h("div.fx-lib-c", {}, h("div.fx-lib-name", {}, h("span", {}, "Name:"), ni(h("span.fx-lib-field"))), ni(h("div.fx-lib-list"))),
        h(
          "div.fx-lib-r",
          {},
          h("div.fx-lib-fu", {}, ni(h("span.sqb.on", {}, "Factory")), ni(h("span.sqb", {}, "User"))),
          lb("Recall", "fx-go"),
          lb("Store New"),
          lb("Delete"),
          lb("Overwrite")
        )
      )
    ];
  }
  function openFxLibrary() {
    tab.fxLib = !0, ui.page === "fx" && render();
  }
  function pageFx() {
    var _a, _b, _c, _d, _e;
    (_b = (_a = tab).fx) != null || (_a.fx = 1), (_d = (_c = tab).fxView) != null || (_c.fxView = "front"), followSel(), scope.on("ui:sel", () => ui.page === "fx" && followSel() && render());
    let RACK = rack();
    scope.on("fx", () => ui.page === "fx" && render());
    let n = tab.fx, snd = "fxs" + n, rtn = "fxr" + n, type = RACK[n - 1];
    unitNo = n;
    let slot2 = (i) => {
      let t = RACK[i - 1], face = t ? h("span.fx-ico.fx-ico-" + t, {}, h("b", {}, ICON[t][0]), h("small", {}, ICON[t][1])) : h("span.fx-ico.fx-ico-empty", {}, "Empty", h("br"), "Rack"), el = h("button.fx-slot" + (i === n ? ".active" : ""), { type: "button", onclick: () => (tab.fx = i, render()) }, face);
      return el.title = S.fx ? presetOf(i) || "Empty rack" : "Not read from the desk yet", el;
    }, view = (id, a, b) => h("button" + (tab.fxView === id ? ".active" : ""), { type: "button", onclick: () => (tab.fxView = id, render()) }, a, h("br"), b), top = h(
      "div.fx-top",
      {},
      h("div.fx-unitname", {}, `FX Unit ${n}`),
      h("div.fx-tap", {}, h("span", {}, "Global Tap Tempo:"), S.fx ? h("span.vbtn", { title: "Tap to type a tempo in ms", onclick: () => {
        let v = parseInt(prompt("Global Tap Tempo in ms", S.fx.tap), 10);
        v >= 50 && v <= 2e3 && send({ t: "fxtap", v });
      } }, `${S.fx.tap} ms`) : ni(h("span.vbtn", {}, "-- ms"))),
      // prettier-ignore
      h("div.fx-fb", {}, view("front", "Front", "Panel"), view("back", "Back", "Panel"))
    ), other = () => {
      var _a2, _b2;
      return ni(h("div.fx-u.fx-empty", {}, h("p", {}, `FX type ${(_b2 = (_a2 = S.fx) == null ? void 0 : _a2.units[n - 1]) == null ? void 0 : _b2.code} "${presetOf(n)}": its panel is not drawn yet`)));
    }, unit = tab.fxView === "back" ? backPanel() : type ? ((_e = UNITS[type]) != null ? _e : other)() : h("div.fx-u.fx-empty"), fills = [], meter2 = (id, bars) => h("div.fx-meter", {}, ...Array.from({ length: bars }, () => {
      let fill = h("i");
      return fills.push([id, fill]), h("span", {}, fill);
    }));
    scope.on("meters", () => {
      for (let [id, fill] of fills) {
        let db = S.meters.v[id];
        fill.style.height = (db === void 0 ? 0 : Math.max(0, Math.min(1, (db + 40) / 58)) * 100) + "%";
      }
    });
    let strip = (id, bars) => {
      var _a2;
      return S.strips[id] ? panel((_a2 = S.names[id]) != null ? _a2 : id, "fx-strip", h(
        "div.fx-srow",
        {},
        h("div.inkey", {}, h("span", {}, "PAFL"), tile(id, "pafl", "", "round")),
        meter2(id, bars),
        h("div.inkey", {}, h("span", {}, "Mute"), tile(id, "mute", "", "red fx-mute")),
        tile(id, "level", "Level")
      )) : panel("\xA0", "fx-strip");
    }, peq = h("button.sqb.fx-peq", { type: "button", title: "PEQ of this FX return", onclick: () => {
      S.strips[rtn] && (tab.processing = "peq", tab.procView = "single", setUi("sel", rtn), setUi("page", "processing"));
    } }, "PEQ"), bottom = h("div.fx-bottom", {}, strip(snd, 1), panel(["FX Unit", h("br"), "Output"], "fx-out", peq), strip(rtn, 2));
    return [
      h("div.fx-page", {}, h("div.fx-slots", {}, ...RACK.map((_, i) => slot2(i + 1))), h("div.fx-main", {}, top, unit, bottom)),
      ...tab.fxLib ? libraryPop() : []
    ];
  }
  var RACK_DEFAULT, ICON, rack, presetOf, unitNo, raw, selChanged, hz, fHz, FXFMT, sw, ledBtn, group, SMR_EXPERT, UNITS, init_pages_fx = __esm({
    "pages_fx.js"() {
      init_core();
      init_screen();
      RACK_DEFAULT = ["smr", "tap", "smr", "adt", null, null, null, null], ICON = { smr: ["SMR", "VERB"], tap: ["STEREO", "Tap Delay"], adt: ["A.D.T.", "DOUBLER"], other: ["FX", "unit"] }, rack = () => S.fx ? S.fx.units.map((u) => u.type || null) : RACK_DEFAULT, presetOf = (n) => {
        var _a, _b, _c;
        return (_c = (_b = (_a = S.fx) == null ? void 0 : _a.units[n - 1]) == null ? void 0 : _b.preset) != null ? _c : "";
      }, unitNo = 1, raw = (i) => {
        var _a, _b, _c;
        return (_c = (_b = (_a = S.fx) == null ? void 0 : _a.units[unitNo - 1]) == null ? void 0 : _b.p[i]) != null ? _c : null;
      };
      selChanged = !0;
      on("ui:sel", () => selChanged = !0);
      hz = (w) => Math.pow(10, (w + 9218) / 15308), fHz = (f) => f >= 1e3 ? (f / 1e3).toFixed(f >= 1e4 ? 1 : 2) + "kHz" : f.toFixed(1) + " Hz", FXFMT = {
        ms: (w) => Math.round((w - 32768) / 16) + " ms",
        rawms: (w) => w + " ms",
        // tap delay times are plain milliseconds
        x: (w) => ((w - 32768) / 16).toFixed(1),
        s: (w) => Math.pow(10, (w - 35747.5) / 5957.5).toFixed(2) + " s",
        hz: (w) => fHz(hz(w)),
        lfcut: (w) => w <= 10666 ? "Off" : fHz(hz(w)),
        n: (w) => String(Math.floor((w - 32768) / 16)),
        // whole numbers, shown rounded down like the desk
        x1: (w) => ((w - 32768) / 16).toFixed(1),
        db: (w) => w <= 22528 ? "Off" : ((w - 32768) / 256).toFixed(1) + " dB",
        hzr: (w) => hz(w) >= 1e3 ? fHz(hz(w)) : Math.round(hz(w)) + "Hz"
      };
      sw = (a, b, cls = "", live2 = null, flip = !1) => h("div.fx-sw " + cls, {}, h("small", {}, a), live2 === null ? ni(h("span.fx-swi")) : liveSwitch(h("span.fx-swi"), live2, "on", flip), h("small", {}, b)), ledBtn = (label, i) => liveSwitch(h("span.fx-led-btn", {}, label), i, "lit"), group = (title, cls, ...kids) => h("div.fx-fs " + cls, {}, title ? h("em", {}, title) : null, ...kids), SMR_EXPERT = [
        ["Reflections", [["Diffusion", 6, "n", 32768, 33088], ["Size", 7, "n", 32784, 32928], ["Shape", 8, "n", 32784, 33088], ["Ref Detail", 9, "n", 32768, 33088]]],
        ["Echoes", [["Echo 1", 10, "ms", 33088, 35488], ["Echo 1 Level", 11, "db", 22528, 32768], ["Echo 2", 12, "ms", 33088, 35488], ["Echo 2 Level", 13, "db", 22528, 32768]]],
        ["Decay Texture", [["Body Diffusion", 14, "n", 32768, 33088], ["Tail Diffusion", 15, "n", 32768, 33088], ["Mod Depth", 16, "n", 32784, 33088], ["Mod Speed", 17, "n", 32784, 33088]]],
        ["Decay Spectrum", [["LF Decay", 18, "x1", 32608, 32848], ["LF XOver", 19, "hzr", 10699, 36707], ["Colour", 20, "x1", 32608, 32848], ["Colour Freq", 21, "hzr", 32098, 54709]]],
        ["Reflection/Decay Level", [["Ref Level", 22, "db", 22528, 32768], ["Decay Level", 23, "db", 22528, 32768]]]
      ];
      UNITS = { smr: unitSmr, tap: unitTap, adt: unitAdt };
    }
  });

  // pages_scenes.js
  function sceneList(getSel, onPick) {
    let list = h("div.sc-list"), paint = () => {
      list.replaceChildren(...S.scenes.map((name, i) => {
        let n = i + 1, stored = name != null;
        return h(
          "div.sc-row" + (stored ? ".stored" : "") + (n === getSel() ? ".sel" : ""),
          { onclick: () => onPick(n) },
          h("i", {}, n === S.sceneCurrent ? "\u25B6" : ""),
          h("span", {}, `${n}) ${name != null ? name : ""}`),
          stored ? h("em", {}, "\u2713") : null
        );
      }));
    };
    return paint(), requestAnimationFrame(() => {
      let el = list.querySelector(".sel");
      el && (list.scrollTop = el.offsetTop - list.offsetTop - (list.clientHeight - el.offsetHeight) / 2);
    }), { list, paint };
  }
  function filterTabs(key3) {
    return h("div.tabs.sc-ftabs", {}, ...FTABS.map(([id, text]) => h("button.tab" + (id === tab[key3] ? ".active" : ""), { type: "button", onclick: () => (tab[key3] = id, render()) }, h("i.sc-dot"), text)));
  }
  function filterGrid(key3) {
    let cell = (label) => label === "" ? h("div.sc-fc") : h("div.sc-fc", {}, h("small", {}, label), ni(h("span.sc-fb", {}, "Allow"))), row = (r) => h("div.sc-fr", {}, ...r.map(cell)), rows = (list) => list.map((r) => Array.isArray(r) ? row(r) : h("div.sc-fproc", {}, h("em", {}, "Processing"), ...r.proc.map(row)));
    return h("div.sc-filter", {}, ...FILTERS[key3].map((col) => h("div.sc-fcol", {}, ...col.map(([title, list]) => panel(title, "sc-fp", ...rows(list))))));
  }
  function filterPop() {
    var _a;
    let n = tab.sceneSel;
    return popup("sc-fpop", closeX(), h("div.sc-pop-h", {}, `${n}) ${(_a = S.scenes[n - 1]) != null ? _a : ""}`), filterTabs("scPopTab"), filterGrid(tab.scPopTab));
  }
  function renumberPop() {
    let value = (label) => h("div.sc-ren-row", {}, h("span", {}, label), ni(h("span.vbtn", {}, "--")));
    return popup(
      "sc-ren",
      h(
        "div.sc-ren-l",
        {},
        h("b", {}, "Renumber selected cues"),
        h("small", {}, "To select a range of cues select start cue, then end cue"),
        h("span.sc-ren-from", {}, "From -- to --"),
        value("Start at"),
        value("Increment by"),
        h("div.sc-ren-btns", {}, dbtn("Apply", "go", ico("ok", "\u2713")), ibtn("Cancel", "del", ico("no", "\xD7"), closePop))
      ),
      listPanel("Cue List", cueList())
    );
  }
  function namePop() {
    var _a;
    let n = tab.sceneSel, stored = isStored(n), input = h("input.sc-namein", { maxlength: 16, value: (_a = S.scenes[n - 1]) != null ? _a : "" }), apply2 = () => {
      let name = input.value;
      stored ? send({ t: "scene", op: "rename", n, name }) : (send({ t: "scene", op: "store", n }), name.trim() && fire("toast", `Scene ${n} stored. Open the name again to rename it`)), closePop();
    };
    return input.addEventListener("keydown", (e) => e.key === "Enter" ? apply2() : e.key === "Escape" && closePop()), requestAnimationFrame(() => input.focus()), popup(
      "sc-namepop",
      h("div.sc-pop-h", {}, `${n})`),
      input,
      h("div.sc-ren-btns", {}, ibtn("Apply", "go", ico("ok", "\u2713"), apply2), ibtn("Cancel", "del", ico("no", "\xD7"), closePop))
    );
  }
  function manager() {
    let sel = () => tab.sceneSel, cue = tab.scMode === "cue", nameText = h("b"), paintName = () => {
      var _a;
      return nameText.textContent = (_a = S.scenes[sel() - 1]) != null ? _a : "";
    }, del = (n) => isStored(n) && sure(`Delete scene ${n} "${S.scenes[n - 1]}"?`) && send({ t: "scene", op: "delete", n }), sl = sceneList(sel, (n) => {
      if (ui.armed) {
        let key3 = ui.armed;
        setUi("armed", null), key3 === "reset" ? del(n) : fire("toast", `Scene ${key3}: not yet implemented`);
        return;
      }
      tab.sceneSel = n, send({ t: "scene", op: "select", n }), sl.paint(), paintName();
    });
    scope.on("scenes", () => {
      S.sceneSelected && S.sceneSelected !== tab.sceneSel && (tab.sceneSel = S.sceneSelected), sl.paint(), paintName();
    }), paintName();
    let mode = (id, text) => h("button" + (tab.scMode === id ? ".active" : ""), { type: "button", onclick: () => (tab.scMode = id, render()) }, text), go = () => isStored(sel()) ? send({ t: "scene", op: "recall", n: sel() }) : fire("toast", `Scene ${sel()} is empty`), store2 = () => (!isStored(sel()) || sure(`Overwrite scene ${sel()} "${S.scenes[sel() - 1]}"?`)) && send({ t: "scene", op: "store", n: sel() });
    return h(
      "div.sc-main",
      {},
      h(
        "div.sc-left",
        {},
        h("div.sc-mode", {}, mode("all", "All Scenes"), ni(mode("cue", "Cue List"))),
        h("div.sc-listbox", {}, cue ? cueList() : sl.list)
      ),
      h(
        "div.sc-right",
        {},
        h("button.sc-name", { type: "button", title: "Edit scene name", onclick: () => (tab.scPop = "name", render()) }, nameText, h("i.sc-pencil")),
        panel("Recall", "sc-pnl", h(
          "div.sc-grid",
          {},
          h("div", {}, ibtn("Go", "go", ico("goi", ">"), go)),
          h("div.inkey", {}, h("span", {}, "Auto Increment"), ni(h("span.sqb", {}, "--"))),
          h("div", {}, ibtn("Recall Filter", "filt", ico("fun"), () => (tab.scPop = "filter", render()))),
          h("div", {}, ni(h("div.tile", {}, h("span", {}, "Crossfade Time"), h("div.vb", {}, h("b", {}, "--"), h("u", {}, h("i"))))))
        )),
        panel("Modify", "sc-pnl sc-fill", h(
          "div.sc-grid",
          {},
          h("div", {}, ibtn("Store", "store", ico("disk"), store2)),
          h("div", {}, ibtn("Delete", "del", ico("bin"), () => del(sel()))),
          cue ? h("div", {}, dbtn("Add New", "store", ico("doc"))) : null,
          cue ? h("div", {}, dbtn("Remove", "del", ico("no", "\xD7"))) : null
        ))
      )
    );
  }
  function cueEditor() {
    var _a, _b;
    (_b = (_a = tab).scCueSel) != null || (_a.scCueSel = tab.sceneSel);
    let sl = sceneList(() => tab.scCueSel, (n) => (tab.scCueSel = n, sl.paint()));
    return scope.on("scenes", sl.paint), h(
      "div.sc-main",
      {},
      listPanel("All Scenes", sl.list),
      h(
        "div.sc-mid",
        {},
        dbtn("Add", "store", ico("chev", "\u203A")),
        h("div.sc-move", {}, dbtn("", "sq", ico("chev", "\u25B2")), h("span", {}, "Move"), dbtn("", "sq", ico("chev", "\u25BC"))),
        dbtn("Remove", "del lead", ico("chev", "\u2039"))
      ),
      h(
        "div.sc-cuer",
        {},
        listPanel("Cue List", cueList()),
        h(
          "div.sc-cuebtns",
          {},
          dbtn("Remove All", "del lead", ico("chev", "\u2039")),
          h("button.sc-btn.filt.mid", { type: "button", onclick: () => (tab.scPop = "renumber", render()) }, "Renumber")
        )
      )
    );
  }
  function safes() {
    let ids = SAFE_KINDS[tab.scSafes].flatMap((kind) => S.meta.strips.filter((st) => st.kind === kind).map((st) => st.id));
    return h(
      "div.sc-main.sc-v",
      {},
      topTabs("scSafes", [["in", "Inputs"], ["fx", "FX"], ["mix", "Mix"]]),
      h("div.sc-safes", {}, ...ids.map((id) => {
        var _a, _b;
        return h("div.sc-safe", {}, h("span.sc-sn", {}, (_b = (_a = S.names[id]) != null ? _a : S.strips[id].label) != null ? _b : id), ni(h("span.sqb", {}, "Safe")));
      }))
    );
  }
  function pageScenes() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l;
    (_b = (_a = tab).scTab) != null || (_a.scTab = "manager"), (_d = (_c = tab).scMode) != null || (_c.scMode = "all"), (_f = (_e = tab).scGTab) != null || (_e.scGTab = "in"), (_h = (_g = tab).scPopTab) != null || (_g.scPopTab = "in"), (_j = (_i = tab).scSafes) != null || (_i.scSafes = "in"), (_l = (_k = tab).sceneSel) != null || (_k.sceneSel = 1), tab.scPop === "renumber" && tab.scTab !== "cues" && (tab.scPop = null), (tab.scPop === "filter" || tab.scPop === "name") && tab.scTab !== "manager" && (tab.scPop = null);
    let main = tab.scTab === "cues" ? cueEditor() : tab.scTab === "gfilter" ? h("div.sc-main.sc-v", {}, filterTabs("scGTab"), filterGrid(tab.scGTab)) : tab.scTab === "safes" ? safes() : manager(), pop = tab.scPop === "filter" ? filterPop() : tab.scPop === "renumber" ? renumberPop() : tab.scPop === "name" ? namePop() : [];
    return [h("div.sc-page", {}, sideTabs("scTab", SIDE), main), ...pop];
  }
  var SIDE, FTABS, PROC, mixCol, FILTERS, SAFE_KINDS, isStored, sure, ibtn, dbtn, ico, listPanel, cueList, closePop, popup, closeX, init_pages_scenes = __esm({
    "pages_scenes.js"() {
      init_core();
      init_screen();
      SIDE = [["manager", "Scene Manager"], ["cues", "Cue List Editor"], ["gfilter", "Global Filter"], ["safes", "Safes"]], FTABS = [["in", "Input / FX"], ["mix", "Mix"], ["other", "Other"]], PROC = { proc: [["Insert", "EQ"], ["Dynamics", "Other"]] }, mixCol = (title, ...rest) => [title, [["Patch", "Ext In Preamp"], ["Name/Colour"], PROC, ...rest]], FILTERS = {
        in: [
          [["Input", [["Patch", "Preamp"], ["Name/Colour"], PROC, ["Fader", "Pan/Balance"], ["Mute", "AMM"]]]],
          [["FX", [["Patch", "Name/Colour"], ["Parameters"], ["Fader", `Return
Balance`], ["Mute", `Sends
to FX`]]]]
        ],
        mix: [
          [mixCol("Group", ["Fader", "Pan/Balance"], ["Mute", `Assign
to Group`])],
          [mixCol("Aux", ["Fader", ""], ["Mute", `Sends
to Aux`])],
          [mixCol("Main", ["Fader", ""], ["Mute", ""])],
          [mixCol("Matrix", ["Fader", ""], ["Mute", `Sends
to Matrix`])]
        ],
        other: [
          [["DCA / Mute Group", [[`DCA Name
/ Colour`, `Mute Group
Name`], [`DCA
Fader`, ""], [`DCA
Mute`, `Mute Group
Mute`], [`DCA
Assign`, `Mute Group
Assign`]]]],
          [["Input Sockets", [[`Tie Line
Only Preamps`]]]],
          [["Output Sockets", [[`Local
Patch`, ""], [`SLink
Patch`, `USB
Patch`], [`ME
Patch`, `I/O Port
Patch`]]]],
          [["Control", [["Softkeys", `Strip
Assign`], [`Foot
Switches`, "Ganging"], [`SQ
Control`]]], ["Mixer Config", [[`Input
Stereo`, `Mix
Stereo`]]]]
        ]
      }, SAFE_KINDS = { in: ["ip"], fx: ["fxs", "fxr"], mix: ["mix", "lr", "mtx"] }, isStored = (n) => S.scenes[n - 1] !== null && S.scenes[n - 1] !== void 0, sure = (text) => confirm(text), ibtn = (text, cls, icon, onclick) => h("button.sc-btn " + cls, { type: "button", onclick }, h("span", {}, text), icon), dbtn = (text, cls, icon) => ni(h("span.sc-btn " + cls, {}, h("span", {}, text), icon)), ico = (cls, text = "") => h("i.sc-i." + cls, {}, text);
      listPanel = (title, list) => h("div.pnl.sc-lp", {}, h("div.pnl-h", {}, title), list), cueList = () => ni(h("div.sc-list"));
      closePop = () => (tab.scPop = null, render()), popup = (cls, ...kids) => [h("div.sc-dim", { onclick: closePop }), h("div.sc-pop " + cls, {}, ...kids)], closeX = () => h("button.sc-x", { type: "button", title: "Close", onclick: closePop }, "\xD7");
    }
  });

  // pages_setup.js
  function onoff(s, k, cls = "") {
    let el = h("button.sqb " + cls, { type: "button", onclick: () => toggle(s, k) });
    return scope.bind(s, k, (v) => (el.textContent = v === null ? "--" : v ? "On" : "Off", el.classList.toggle("on", !!v))), el;
  }
  function stripCell(id, foot) {
    if (id && !S.strips[id]) return h("div.su-ch.su-unk", { title: `${id}: a strip type this app does not know yet (e.g. MIDI strips)` }, h("b", {}, "?"), h("span", {}, "?"), foot ? h("small", {}, foot) : null);
    let c = tint(id);
    return h("div.su-ch", { title: id, style: { borderColor: c.background } }, h("b", { style: c }, nameOf(id)), h("span", {}, nameOf(id)), foot ? h("small", {}, foot) : null);
  }
  function connectionPage() {
    let host = h("input", { value: S.conn.host || "", placeholder: "desk IP, e.g. 192.168.1.50", size: 22 }), found = h("span"), status = h("div.status"), paint = () => {
      let c = S.conn;
      status.className = "status " + c.status, status.textContent = `${c.mode === "dummy" ? "Dummy desk" : c.mode === "desk" ? `Desk ${c.host}` : "Not connected"}: ${c.status}${c.fw ? `, firmware ${c.fw}` : ""}${c.error ? ` (${c.error})` : ""}`;
    };
    return scope.on("conn", paint), paint(), scope.on("found", (hosts) => {
      found.replaceChildren(...hosts.length ? hosts.map((ip) => btn(ip, () => host.value = ip)) : ["no desk answered"]);
    }), [
      status,
      h("div.row", {}, btn("Dummy desk (practice)", () => send({ t: "target", mode: "dummy" }), "go")),
      h("div.row", {}, host, btn("Connect to desk", () => host.value.trim() && send({ t: "target", mode: "desk", host: host.value.trim() }), "go"), btn("Find", () => (found.textContent = "searching...", send({ t: "discover" }))), found),
      h("div.row", {}, btn("Disconnect", () => send({ t: "target", mode: "off" }))),
      note(`SQ5 app version ${S.version || "unknown"}`),
      note('Desk link: TCP 51326 (MixPad protocol), discovery by UDP broadcast "SQ Find" on 51320. The desk does not ask for a password on this port. Every change made here is applied to the live desk immediately.')
    ];
  }
  function assigns(k) {
    let OUTS = S.meta.strips.filter((st) => ["mix", "lr", "mtx"].includes(st.kind)).map((st) => st.id), cell = (id) => h("div.asg" + (id === "lr" ? ".su-lr" : ""), {}, h("span", {}, nameOf(id)), onoff(id, k)), extra = [4, 5, 6].filter((n) => !S.strips["mtx" + n]).map((n) => h("div.asg", {}, h("span", {}, "Mtx" + n), ni(key("--"))));
    return h("div.agrid.su-agrid", {}, ...OUTS.map(cell), ...extra);
  }
  function paflPage() {
    let lrow = (k) => h("div.lrow.su-r", {}, h("span", {}, pmeta("sys", k).label), onoff("sys", k));
    return h(
      "div.audio",
      {},
      h(
        "div.col.a-sw",
        {},
        panel("", "grow", lrow("pafl.additive"), lrow("pafl.selfollow"), lrow("pafl.followmix"), lrow("pafl.override"), lrow("pafl.lr")),
        panel("", "", lrow("pafl.outafl"), lrow("pafl.inafl"))
      ),
      h(
        "div.col.grow",
        {},
        h(
          "div.su-pair.grow",
          {},
          // External input to the PAFL bus: no backing in the app.
          panel(
            "Ext In Source Select",
            "grow",
            h("div.lrow.su-c", {}, h("span", {}, "Ext in to PAFL"), ni(key("--"))),
            ni(vbox("--", "su-w")),
            blank("su-sq"),
            applyCancel()
          ),
          panel("Ext In Preamp/Trim", "grow", h(
            "div.su-pre",
            {},
            h(
              "div.col.grow",
              {},
              h("div.row.spread", {}, lab2("(Hold)", ni(key("48V", "red"))), lab2("\xA0", ni(key("Pad")))),
              h("div.row.spread", {}, lab2("Gain", blank("su-sq")), lab2("Trim", ni(vbox("--", "su-n"))))
            ),
            vmeter()
          ))
        ),
        h(
          "div.su-pair",
          {},
          panel("", "grow", lab2("Input to PAFL Source", cycleBtn("sys", "pafl.source", S.meta.paflSourceOrder, "vsel"))),
          panel("", "grow su-t3", h("div.row.spread", {}, tile("sys", "pafl.pfltrim", "PFL Trim"), tile("sys", "pafl.delay", "Delay"), tile("sys", "pafl.listen", "Listen Level")))
        )
      )
    );
  }
  function talkbackPage() {
    let talk = h("button.vbtn" + (S.talk ? ".on" : ""), { type: "button", title: "Talk on / off", onclick: () => send({ t: "talk", v: !S.talk }) }, "Talk");
    return scope.on("talk", () => talk.classList.toggle("on", !!S.talk)), h(
      "div.audio",
      {},
      h(
        "div.col.a-main",
        {},
        h("div.row.top", {}, panel("Source Select", "grow", h("div.row", {}, ni(vbox("--", "su-n")), talk)), panel("", "", applyCancel("su-v"))),
        panel("Socket Preamp", "", h("div.row.spread", {}, lab2("(Hold)", tile("sys", "tb.phantom", "48V", "red")), tile("sys", "tb.pad", "Pad"), tile("sys", "tb.gain", "Gain"))),
        h(
          "div.row.top",
          {},
          panel("HPF", "grow", h("div.row", {}, tile("sys", "tb.hpf.freq", "Frequency"), inKey("sys", "tb.hpf.on"))),
          panel("Momentary + Latch", "grow", onoff("sys", "tb.latch")),
          panel("Trim", "grow", tile("sys", "tb.trim", ""))
        )
      ),
      vmeter(),
      assigns("tb.assign")
    );
  }
  function siggenPage() {
    let freq = tile("sys", "sg.freq", "Frequency"), none = h("div.tile", {}, h("span", {}, "Frequency"), blank("su-tb"));
    return scope.bind("sys", "sg.type", (v) => {
      let noise = v === 1 || v === 2;
      freq.style.display = noise ? "none" : "", none.style.display = noise ? "" : "none";
    }), h(
      "div.audio",
      {},
      h("div.col.a-main", {}, panel(
        "",
        "grow",
        lab2("Signal Type:", cycleBtn("sys", "sg.type", [0, 1, 2, 3], "vsel")),
        lab2("Mute", tile("sys", "sg.mute", "-", "red")),
        h("div.row.spread", {}, freq, none, tile("sys", "sg.level", "Level"))
      )),
      vmeter(),
      assigns("sg.assign")
    );
  }
  function digitalPage() {
    return h(
      "div.su-page",
      {},
      h(
        "div.su-dio",
        {},
        lab2("Audio Clock Source", ni(vbox("--", "su-w"))),
        h("div.col.su-gap", {}, lab2("Local AES out Sample Rate", ni(vbox("--", "su-w"))), lab2("USB Sample Rate", ni(vbox("--", "su-w"))))
      ),
      applyCancel()
    );
  }
  function ioPortPage() {
    return h(
      "div.su-page",
      {},
      h(
        "div.su-iotop",
        {},
        h("div.lrow.su-c", {}, h("span", {}, "I/O Card"), ni(vbox("--", "su-w"))),
        h("div.lrow.su-c", {}, h("span", {}, "Control Network Bridge"), ni(key("--")))
      ),
      panel("", "grow")
    );
  }
  function stripAssignPage() {
    var _a, _b, _c, _d;
    let TYPES = [["ip", "IP", ["ip", "st"]], ["fx", "FX", ["fxr"]], ["mix", "Mix", ["mix", "lr", "fxs", "mtx"]], ["dca", "DCA/MIDI", ["dca"]]];
    (_b = (_a = tab).suType) != null || (_a.suType = "ip"), (_d = (_c = tab).suLayer) != null || (_c.suLayer = ui.layer || 0), followCfg(), scope.on("ui:layer", (v) => (tab.suLayer = v, ui.page === "setup" && render()));
    let kinds = TYPES.find((t) => t[0] === tab.suType)[2], pick = (k, id, text) => h("button.sqb" + (tab[k] === id ? ".on" : ""), { type: "button", onclick: () => (tab[k] = id, render()) }, text), assign = (slot2, id) => send({ t: "assign", layer: tab.suLayer, slot: slot2, s: id }), slotAt = (x, y) => {
      for (let el = document.elementFromPoint(x, y); el; el = el.parentElement) if (el.dataset && el.dataset.slot !== void 0) return +el.dataset.slot;
      return null;
    }, draggable = (el, id, fromSlot) => (el.addEventListener("pointerdown", (e) => {
      let x0 = e.clientX, y0 = e.clientY, ghost = null, mv = (ev) => {
        let dx = ev.clientX - x0, dy = ev.clientY - y0;
        !ghost && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) && (ghost = h("div.su-ghost", { style: tint(id) }, nameOf(id)), document.body.append(ghost), el.classList.add("su-drag")), ghost && (ev.preventDefault(), ghost.style.left = ev.clientX + "px", ghost.style.top = ev.clientY + "px");
      }, up = (ev) => {
        if (window.removeEventListener("pointermove", mv), window.removeEventListener("pointerup", up), window.removeEventListener("pointercancel", up), el.classList.remove("su-drag"), !ghost || (ghost.remove(), ev.type === "pointercancel")) return;
        let to = slotAt(ev.clientX, ev.clientY);
        fromSlot === null ? to !== null && assign(to, id) : to === null && ev.clientY < y0 - 20 && assign(fromSlot, null);
      };
      window.addEventListener("pointermove", mv, { passive: !1 }), window.addEventListener("pointerup", up), window.addEventListener("pointercancel", up);
    }), el), chans = S.meta.strips.filter((st) => kinds.includes(st.kind)).map((st) => {
      let el = draggable(stripCell(st.id), st.id, null);
      return tab.suPick === st.id && el.classList.add("su-picked"), el.addEventListener("click", () => (tab.suPick = tab.suPick === st.id ? null : st.id, render())), el;
    }), slots = layers()[tab.suLayer].map((id, i) => {
      let el = id ? stripCell(id, String(i + 1)) : emptyCell(`Strip ${i + 1}`, String(i + 1));
      return el.dataset.slot = String(i), id && S.strips[id] && draggable(el, id, i), el.addEventListener("click", () => {
        tab.suPick && (assign(i, tab.suPick), tab.suPick = null);
      }), el;
    });
    return h(
      "div.su-sa",
      {},
      h(
        "div.col.grow",
        {},
        h("div.su-rowwrap", {}, h("div.su-chans", {}, ...chans)),
        h("div.su-rowwrap", {}, h("div.su-slots", {}, ...slots)),
        S.layers ? null : note("Not read from the desk yet: showing a placeholder layout.")
      ),
      h(
        "div.col.su-saside",
        {},
        h("div.su-types", {}, ...TYPES.map(([id, text]) => pick("suType", id, text))),
        h("div.su-layers", {}, ..."ABCDEF".split("").map((c, i) => pick("suLayer", i, c)))
      )
    );
  }
  function softControlsPage() {
    var _a, _b, _c;
    followCfg();
    let FNS = S.meta.softFns, keys = softkeys();
    tab.suSoft = Math.min((_a = tab.suSoft) != null ? _a : 0, keys.length - 1);
    let cur = keys[tab.suSoft], ed = tab.suEdit && tab.suEdit.key === tab.suSoft ? tab.suEdit : null, code = ed ? ed.code : cur.code, fn = (_b = FNS.find((f) => f[0] === code)) != null ? _b : [code, `Code ${code}`, null], targets = fn[2] ? S.meta.strips.filter((st) => st.kind === fn[2]) : [], target = ed ? ed.s : (_c = cur.s) != null ? _c : null, nameOf3 = (id) => {
      var _a2, _b2, _c2;
      return (_c2 = (_b2 = S.names[id]) != null ? _b2 : (_a2 = S.strips[id]) == null ? void 0 : _a2.label) != null ? _c2 : id;
    }, go = (patch) => (Object.assign(tab, patch), render()), softBtn = (k, i) => {
      var _a2;
      return h("button.sqb" + (i === tab.suSoft ? ".on" : ""), { type: "button", title: (_a2 = k.label) != null ? _a2 : "", onclick: () => go({ suSoft: i, suEdit: null, suList: null }) }, `Soft ${i + 1}`);
    }, half = Math.ceil(keys.length / 2), box2 = (text, list2) => h("button.vbtn.su-vb.su-w", { type: "button", onclick: () => go({ suList: tab.suList === list2 ? null : list2 }) }, text), box3 = blank("su-w");
    targets.length ? box3 = box2(target ? nameOf3(target) : "", "opt") : !ed && fn[2] === null && (cur.arg || cur.sub) && (box3 = ni(vbox(`Option ${cur.arg}${cur.sub ? " / " + cur.sub : ""}`, "su-w")));
    let apply2 = () => {
      if (ed) {
        if (targets.length && !ed.s) return fire("toast", "Choose what the key controls first");
        send({ t: "soft", key: tab.suSoft, code: ed.code, s: ed.s }), go({ suEdit: null, suList: null });
      }
    }, item = (text, on2, pick, dead) => {
      let el = h("button.su-li" + (on2 ? ".on" : ""), { type: "button", onclick: dead ? null : pick }, text);
      return dead ? ni(el) : el;
    }, list = null;
    return tab.suList === "type" ? list = FNS.map(([c, name, opt]) => item(name, c === code, () => {
      var _a2, _b2;
      return go({ suList: null, suEdit: { key: tab.suSoft, code: c, s: opt && (_b2 = (_a2 = S.meta.strips.find((st) => st.kind === opt)) == null ? void 0 : _a2.id) != null ? _b2 : null } });
    }, opt === null)) : tab.suList === "opt" && targets.length && (list = targets.map((st) => item(nameOf3(st.id), st.id === target, () => go({ suList: null, suEdit: { key: tab.suSoft, code, s: st.id } })))), h(
      "div.audio.su-softpg",
      {},
      panel(
        "",
        "grow",
        h(
          "div.su-softs",
          {},
          h("div.col", {}, ...keys.slice(0, half).map(softBtn)),
          h("i.su-div"),
          h("div.col", {}, ...keys.slice(half).map((k, i) => softBtn(k, i + half)))
        ),
        S.softkeys ? null : note("Not read from the desk yet: showing the factory layout.")
      ),
      panel(
        "Soft Key Controls",
        "su-skc",
        box2(fn[1], "type"),
        blank("su-w"),
        box3,
        h(
          "div.su-ac",
          {},
          h("button.sqb.su-apply" + (ed ? ".on" : ""), { type: "button", onclick: apply2 }, "Apply ", h("i.su-tick", {}, "\u2713")),
          h("button.sqb.su-cancel", { type: "button", onclick: () => go({ suEdit: null, suList: null }) }, "Cancel ", h("i.su-x", {}, "\u2715"))
        )
      ),
      list ? h("div.su-list", {}, ...list) : null
    );
  }
  function footswitchPage() {
    return h(
      "div.su-page",
      {},
      h(
        "div.su-foot",
        {},
        h(
          "div.su-fsw",
          {},
          h("div.su-fline.su-tipline", {}, ni(key("Tip")), h("i")),
          h("div.su-fline.su-ringline", {}, ni(key("Ring")), h("i")),
          h("div.su-fcal", {}, ni(key("Calibrate")))
        ),
        h("div.su-jack", {}, h("i.su-jtip"), h("i.su-jring"), h("i.su-jsleeve"), h("i.su-jbase")),
        h("div.col.su-gap", {}, ni(vbox("--", "su-w")), blank("su-w"), blank("su-w"))
      ),
      applyCancel()
    );
  }
  function surfacePrefsPage() {
    let sw2 = (k, text) => h("div.inkey.pref", {}, h("span", {}, text), k ? onoff("sys", k) : ni(key("--"))), dial = (k) => {
      let meta = pmeta("sys", k), knob2 = h("i.dial"), el = tile("sys", k, meta.label, "dialt");
      return scope.bind("sys", k, (v) => (knob2.style.setProperty("--a", -135 + toPos(meta, v) * 270 + "deg"), el.title = fmt("sys", k, v))), el.append(knob2), el;
    }, temp = ni(vbox("--", "su-n")), none = blank("su-n");
    return scope.bind("sys", "surf.delayunits", (v) => {
      let dist = v === 1 || v === 2;
      temp.style.display = dist ? "" : "none", none.style.display = dist ? "none" : "";
    }), h(
      "div.audio",
      {},
      h(
        "div.col.grow",
        {},
        panel("", "grow", h(
          "div.pgrid",
          {},
          sw2("surf.confirm", "Confirm Scene Operations"),
          sw2("surf.preamp", "Preamp On Surface"),
          sw2("surf.safeio", "Safe I/O Patching"),
          sw2("surf.procfollow", "Processing Screens Follow Surface"),
          sw2(null, "PEQ Band Follow Screen"),
          sw2("surf.fxfollow", "FX Screen Follow Sel")
        )),
        panel("", "", h(
          "div.row.spread",
          {},
          lab2("Delay Units", cycleBtn("sys", "surf.delayunits", [0, 1, 2, 3], "vsel")),
          lab2("Temperature", h("span", {}, temp, none))
        ))
      ),
      panel("Brightness", "bright", ...["screen", "leds", "lcds", "bar", "balance"].map((n) => dial("surf.bright." + n)))
    );
  }
  function inputStereoPage() {
    let pairs = Array.from({ length: 24 }, (_, i) => `${i * 2 + 1}/${i * 2 + 2}`);
    return h(
      "div.su-page",
      {},
      h("div.su-msgrid.su-c8", {}, ...pairs.map((t) => h("div.asg", {}, h("span", {}, t), ni(key("--"))))),
      applyCancel()
    );
  }
  function mixStereoPage() {
    let ids = S.meta.strips.filter((st) => st.kind === "mix" || st.kind === "mtx").map((st) => st.id);
    return scope.on("name", () => ui.page === "setup" && render()), h(
      "div.su-page",
      {},
      h("div.su-msgrid.su-c6", {}, ...ids.map((id) => h("div.asg", {}, h("span", {}, nameOf(id)), ni(key("--"))))),
      applyCancel()
    );
  }
  function busConfigPage() {
    return h(
      "div.su-page",
      {},
      h(
        "div.su-bus",
        {},
        h("div.su-busrow", {}, lab2("Number of Groups:", ni(vbox("--", "su-n"))), lab2("Number of Auxes:", ni(vbox("--", "su-n")))),
        h("i.su-brace")
      ),
      applyCancel()
    );
  }
  function rolePage() {
    let radio = (text, on2) => h("div.su-radio", {}, h("i" + (on2 ? ".on" : "")), ni(key(text, on2 ? "on" : ""))), STANDARD = ["Reset as a starting point for general purpose, FOH, monitors from FOH, or studio mixing.", `40 Mono / 4 Stereo Inputs
4 Mono / 4 Stereo Aux
4 Stereo Groups
LR assigned`, "Channel faders = -inf dB", "Auxes = pre-fade, post-EQ", "Master fader = Mix Master"];
    return h(
      "div.audio",
      {},
      h(
        "div.pnl.grow.su-role",
        {},
        h("b", {}, "Reset Mix Settings:"),
        h(
          "div.su-rolebody",
          {},
          h("div.col.su-gap", {}, radio("Standard", !0), radio("Monitor", !1), h("div.su-reset", {}, ni(key(["Reset ", h("i.su-go", {}, "\u25B6")], "su-cancel")))),
          h("div.su-desc", {}, ...STANDARD.map((t) => h("p", {}, t)))
        )
      ),
      h(
        "div.pnl.su-role.su-mfm",
        {},
        h("b", {}, "Master Fader Mode:"),
        h("div.col.su-gap", {}, radio("Mix Master", !1), radio("Listen Level", !1))
      )
    );
  }
  function gangingPage() {
    var _a, _b, _c, _d, _e, _f;
    (_b = (_a = tab).suGang) != null || (_a.suGang = 1), followCfg();
    let ATTR = ["Trim", "Filter", "Gate", "PEQ", null, "Compressor", "Delay", "Fader", "Mute", "Pan", "Routing", "Direct Out"], mem = (_d = (_c = S.gangs) == null ? void 0 : _c.members[tab.suGang - 1]) != null ? _d : [], mask = (_f = (_e = S.gangs) == null ? void 0 : _e.attrs[tab.suGang - 1]) != null ? _f : 0, chans = h("div.su-chans", {}, ...S.meta.strips.filter((st) => st.kind === "ip").map((st) => stripCell(st.id))), step = (d) => h("button.su-arrow", { type: "button", onclick: () => chans.scrollLeft += d * 320 }, d < 0 ? "\u2039" : "\u203A");
    return h(
      "div.su-page.su-gang",
      {},
      h("div.tabs", {}, ...Array.from({ length: 8 }, (_, i) => h("button.tab" + (tab.suGang === i + 1 ? ".active" : ""), { type: "button", onclick: () => (tab.suGang = i + 1, render()) }, String(i + 1)))),
      h("div.su-gangrow", {}, step(-1), ni(h("div.su-rowwrap", {}, chans)), step(1)),
      ni(h("div.su-rowwrap", {}, h("div.su-slots", {}, ...Array.from({ length: 12 }, (_, i) => mem[i] ? stripCell(mem[i]) : emptyCell(`Member ${i + 1}`))))),
      h(
        "div.su-gangbot",
        {},
        h(
          "div.pnl.su-attr",
          {},
          h("b", {}, "Attributes"),
          h("div.su-attrgrid", {}, ...ATTR.map((t, bit) => t ? lab2(t, ni(key("\xA0", mask >> bit & 1 ? "on" : ""))) : h("span")))
        ),
        h("div.pnl.su-acbox", {}, applyCancel("su-v"))
      )
    );
  }
  function networkPage() {
    let edit = (cls = "") => ni(h("span.vbtn.su-vb.su-edit " + cls, {}, h("b", {}, "--"), h("i", {}, "\u270E"))), addr = (title, cls) => panel(title, "grow", lab2("IP Address", edit(cls)), lab2("Subnet Mask", edit(cls)), lab2("Gateway", edit(cls)));
    return h(
      "div.su-page",
      {},
      h("div.su-pair.grow", {}, addr("Static Address", ""), addr("Dynamic Address", "su-ro")),
      h(
        "div.su-pair",
        {},
        panel("DHCP", "su-dhcp", ni(key("--"))),
        panel("Unit Name", "grow", edit("su-wide")),
        h("div.pnl.su-acbox", {}, applyCancel("su-v"))
      )
    );
  }
  function usersPage() {
    var _a, _b, _c, _d;
    (_b = (_a = tab).users) != null || (_a.users = "settings"), (_d = (_c = tab).suUser) != null || (_c.suUser = 0);
    let admin = tab.suUser === 0, names = ["Admin", ...Array(10).fill("--")], list = h("div.su-ulist", {}, ...names.map((n, i) => h("div.scene.stored" + (i === tab.suUser ? ".sel" : ""), { onclick: () => (tab.suUser = i, render()) }, h("span", {}, n), h("em", {}, i === 0 ? "\u2713" : "")))), right;
    return tab.users === "settings" ? right = h(
      "div.pnl.grow.su-uset",
      {},
      h("div.su-urow", {}, ni(h("span.vbtn.su-vb.su-edit.su-wide", {}, h("b", {}, names[tab.suUser]), h("i", {}, "\u270E"))), ni(key(admin ? "Active" : "--"))),
      ni(key("Set Password")),
      lab2("Scene Range", ni(vbox("--", "su-wide"))),
      h("span", {}, "to"),
      ni(vbox("--", "su-wide")),
      lab2("User Scene", ni(vbox("--", "su-wide")))
    ) : right = h("div.pnl.grow.su-perms", {}, ...PERMS[tab.users].map(([grp, text]) => h("div.su-perm", {}, h("small", {}, grp), h("span", {}, text), ni(key(admin ? "Allow" : "--"))))), h(
      "div.su-page",
      {},
      h("div.su-utabs", {}, topTabs("users", USERS), h("small", {}, "Permissions")),
      h("div.su-pair.grow", {}, panel("Users", "su-users", list), right)
    );
  }
  function pageSetup() {
    var _a, _b, _c, _d, _e;
    (_b = (_a = tab).mixcfg) != null || (_a.mixcfg = "instereo");
    let content;
    switch (tab.setup) {
      case "audio":
        content = [topTabs("audio", AUDIO), ((_c = AUDIO_PAGES[tab.audio]) != null ? _c : paflPage)()];
        break;
      case "surface":
        content = [topTabs("surf", SURF), ((_d = SURF_PAGES[tab.surf]) != null ? _d : stripAssignPage)()];
        break;
      case "mixcfg":
        content = [topTabs("mixcfg", MIXCFG), ((_e = MIXCFG_PAGES[tab.mixcfg]) != null ? _e : inputStereoPage)()];
        break;
      case "ganging":
        content = [gangingPage()];
        break;
      case "network":
        content = [networkPage()];
        break;
      case "users":
        content = [usersPage()];
        break;
      default:
        content = connectionPage();
    }
    return [h("div.single", {}, sideTabs("setup", MENU), h("div.col.grow.scroll.su-body", {}, ...content))];
  }
  var MENU, AUDIO, SURF, MIXCFG, USERS, vbox, blank, key, lab2, applyCancel, nameOf, followCfg, vmeter, emptyCell, PERMS, AUDIO_PAGES, SURF_PAGES, MIXCFG_PAGES, init_pages_setup = __esm({
    "pages_setup.js"() {
      init_core();
      init_screen();
      MENU = [["connection", "Connection"], ["audio", "Audio"], ["surface", "Surface"], ["mixcfg", "Mixer Config"], ["ganging", "Ganging"], ["network", "Network Setup"], ["users", "Users"]], AUDIO = [["pafl", "PAFL"], ["talkback", "Talkback"], ["siggen", "SigGen"], ["digital", "Digital I/O"], ["ioport", "I/O Port"]], SURF = [["strips", "Strip Assign"], ["soft", "Soft Controls"], ["foot", "Footswitch"], ["prefs", "Surface Prefs"]], MIXCFG = [["instereo", "Input Stereo"], ["mixstereo", "Mix Stereo"], ["bus", "Bus Config"], ["role", "Role"]], USERS = [["settings", "User Settings"], ["setup", "Setup"], ["params", "Parameters"], ["control", "Control"]], vbox = (text, cls = "") => h("span.vbtn.su-vb " + cls, {}, text), blank = (cls = "") => h("span.su-blank " + cls), key = (text, cls = "") => h("span.sqb " + cls, {}, text), lab2 = (text, el, cls = "") => h("div.inkey " + cls, {}, h("span", {}, text), el), applyCancel = (cls = "") => h("div.su-ac " + cls, {}, ni(key(["Apply ", h("i.su-tick", {}, "\u2713")], "su-apply")), ni(key(["Cancel ", h("i.su-x", {}, "\u2715")], "su-cancel")));
      nameOf = (id) => {
        var _a, _b, _c;
        return id === "lr" && S.names.lr === "LR" ? "MainLR" : (_c = (_b = S.names[id]) != null ? _b : (_a = S.strips[id]) == null ? void 0 : _a.label) != null ? _c : id;
      }, followCfg = () => scope.on("cfg", () => ui.page === "setup" && render()), vmeter = () => h("div.vmeter", {}, h("i"), h("div", {}, ...["Pk", "+10", "0", "-10", "-20", "-30", "-40"].map((t) => h("span", {}, t))));
      emptyCell = (text, foot) => h("div.su-ch.su-empty", {}, h("b", {}, "\xA0"), h("span", {}, text), foot ? h("small", {}, foot) : null);
      PERMS = {
        setup: [
          "USB Data Recall",
          "USB Data Store",
          "USB Data Modify",
          "Sync Push",
          "Sync Pull",
          "Scene Recall",
          "Scene Store",
          "Scene Modify",
          "Cue List Modify",
          "Global Filter",
          "Channel Safes",
          "Scene Preferences",
          "Library Recall",
          "Library Store",
          "Library Modify",
          "FX Library Recall",
          "FX Library Store",
          "FX Library Modify",
          "Input Stereo",
          "Mix Stereo",
          "Bus Config",
          "Reset Mix Settings",
          "PAFL/Talkback Settings",
          "Signal Generator",
          "Audio Sync Options",
          "USB",
          "Surface Strip Assign",
          "SQ Control Setup (SQ-Rack)",
          "Master Fader Mode",
          "Soft Control Setup",
          "Meter Settings",
          "MIDI Settings",
          "Network Settings",
          "I/O Port Settings",
          "USB Format"
        ].map((t) => ["", t]),
        params: [
          ["", "Name/Colour"],
          ["Input Channel/Group", "Input/Grp Preamp"],
          ["", "Input/Grp EQ"],
          ["", "Input/Grp Other Proc."],
          ["", "Mix Preamp"],
          ["", "Mix EQ"],
          ["", "Mix Other Proc."],
          ["FX", "FX Parameters"],
          ["Routing", "Dir Out & Mix Settings"],
          ["", "Mix Assign and Pre/Post"],
          ["", "DCA/Mute Group Assign"],
          ["", "Input Patching/Library"],
          ["", "Output/Insert/FX Patching"],
          ["", "AMM Setup/Assign"],
          ["", "AMM Parameters"],
          ["", "Ganging Setup"]
        ],
        control: [
          "All Screens (SQ-Rack)",
          "SQ Control Screen (SQ-Rack)",
          "Faders Screen (SQ-Rack)",
          "SQ MixPad App Access",
          "SQ4You App Access",
          "SQ Control App Access",
          "Layers B-F",
          "Groups 1-12",
          "Auxes 1-12",
          "FX Sends 1-4",
          "Matrices 1-6",
          "SQ-Drive Playback",
          "SQ-Drive Stereo Record",
          "SQ-Drive Multitrack Record",
          "RTA Settings",
          "RTA Follow"
        ].map((t) => ["", t])
      };
      AUDIO_PAGES = { pafl: paflPage, talkback: talkbackPage, siggen: siggenPage, digital: digitalPage, ioport: ioPortPage }, SURF_PAGES = { strips: stripAssignPage, soft: softControlsPage, foot: footswitchPage, prefs: surfacePrefsPage }, MIXCFG_PAGES = { instereo: inputStereoPage, mixstereo: mixStereoPage, bus: busConfigPage, role: rolePage };
    }
  });

  // pages_utility.js
  function utilityTitle() {
    var _a, _b;
    return tab.utility === "monitor" ? "Protocol Monitor" : (_b = (_a = TITLES2[tab.utility]) == null ? void 0 : _a[tab[SUBKEY[tab.utility]]]) != null ? _b : "Utility";
  }
  function star(el, text) {
    return ni(el), el.title = `${NYI}: ${text}`, el;
  }
  function diagnostics() {
    let fw = h("b"), ip = h("b"), paint = () => {
      fw.textContent = S.conn.fw || "--", ip.textContent = S.conn.mode === "desk" && S.conn.host ? S.conn.host : "--";
    };
    scope.on("conn", paint), paint();
    let unk = () => ni(h("b", {}, "--"));
    return box(
      "ut-diag",
      ...[["Core temp:"], ["Core voltage:"], ["DAC temp:"], ["Fan speed:"], ["MAC1:"], ["MAC2:"], ["Fader Version:"], ["Firmware Version:", fw], ["Build:"], ["IP Address:", ip], ["Active Image:"], ["Bootloader Version:"]].map(([label, el]) => h("div.ut-drow", {}, h("span", {}, label), el != null ? el : unk())),
      h("div.ut-drow.ut-dna", {}, h("span", {}, "DNA:"), unk())
    );
  }
  function calibration() {
    return box("ut-center", nb("Calibrate", "ut-wide"));
  }
  function midi() {
    let KEYS = [["Back", "rew", "yel"], ["Stop", "stop", "cyan"], ["Play", "play", "grn"], ["Pause", "pause", ""], ["Rec /Arm", "rec", "redb"], ["Fwd", "ff", "yel"]];
    return h(
      "div.ut-stack",
      {},
      box(
        "ut-mmc",
        h("div.ut-h", {}, "MMC Controls"),
        h("div.ut-row", {}, ...KEYS.map(([label, icon, cls]) => h("div.ut-key", {}, h("span", {}, label), tkey(icon, cls))))
      ),
      box(
        "ut-midi",
        h(
          "div.ut-row",
          {},
          lbl("MIDI Channel", nwin("--", "ut-w70")),
          lbl("MIDI DAW Control Channel", ni(h("b.ut-plain", {}, "--"))),
          lbl("NRPN Fader Law", nwin("--", "ut-w170"))
        ),
        h("div.ut-row", {}, nb("Apply", "ut-ac"), nb("Cancel", "ut-ac"))
      )
    );
  }
  function addons() {
    var _a, _b, _c;
    (_b = (_a = tab).utAddon) != null || (_a.utAddon = 0);
    let list = h("div.ut-list", {}, ...ADDONS.map((name, i) => h(
      "div.ut-item" + (i === tab.utAddon ? ".sel" : ""),
      { onclick: () => (tab.utAddon = i, render()) },
      h("span", {}, name),
      star(h("i.ut-chk"), "whether this add-on is activated is not read from the desk")
    )));
    return h(
      "div.ut-stack",
      {},
      box("ut-addons", list, h("div.ut-addinfo", {}, (_c = ADDON_TEXT[ADDONS[tab.utAddon]]) != null ? _c : "")),
      h(
        "div.ut-addrow",
        {},
        nb("Enter Add-on Key", "ut-addkey"),
        h("div.ut-addtxt", {}, h("span", {}, "Add-ons available from shop.allen-heath.com"), h("div.ut-dna", {}, "DNA:\xA0", ni(h("b", {}, "--"))))
      )
    );
  }
  function shows() {
    return h(
      "div.ut-cols",
      {},
      h(
        "div.ut-acts",
        {},
        lbl("From USB", nb("Recall", "ut-act")),
        lbl("To USB", nb("Store New", "ut-act")),
        lbl("Existing USB Show", nb("Overwrite", "ut-act"))
      ),
      h(
        "div.pnl.ut-name",
        {},
        h("div.pnl-h", {}, "Name"),
        h(
          "div.pnl-b",
          {},
          h("span", {}, "Name (Touch to rename):"),
          ni(h("div.ut-namefield", { onclick: nyi }, "\xA0")),
          h("div.ut-stores", {}, "A show stores:", h("br"), "\u2022 Current settings", h("br"), "\u2022 All scenes", h("br"), "\u2022 All libraries")
        )
      ),
      listPanel2("USB Shows", h("div.ut-list"))
    );
  }
  function scenes() {
    var _a, _b;
    (_b = (_a = tab).utScene) != null || (_a.utScene = S.sceneSelected || S.sceneCurrent || 1);
    let list = h("div.ut-list"), toSqText = h("span"), toSq = nb(toSqText, "ut-act"), stored = () => S.scenes[tab.utScene - 1] !== null && S.scenes[tab.utScene - 1] !== void 0, paint = () => {
      list.replaceChildren(...S.scenes.map((name, i) => h("div.ut-item" + (i + 1 === tab.utScene ? ".sel" : ""), { onclick: () => (tab.utScene = i + 1, paint()) }, h("span", {}, `${i + 1}) ${name != null ? name : ""}`)))), toSqText.textContent = stored() ? "< Overwrite SQ" : "< To SQ";
    };
    return scope.on("scenes", paint), paint(), requestAnimationFrame(() => {
      let sel = list.querySelector(".sel");
      sel && (list.scrollTop = sel.offsetTop - 100);
    }), h(
      "div.ut-cols",
      {},
      listPanel2("SQ Scenes", list, !0),
      h("div.ut-xfer", {}, toSq, nb("To USB >", "ut-act"), nb("Delete >", "ut-act ut-low")),
      listPanel2("USB Scenes", h("div.ut-list"))
    );
  }
  function libraries() {
    return h(
      "div.ut-cols",
      {},
      listPanel2("SQ Libraries", h("div.ut-list")),
      h("div.ut-xfer", {}, nb("< To SQ", "ut-act"), nb("To USB >", "ut-act"), nb("Delete >", "ut-act ut-low")),
      listPanel2("USB Libraries", h("div.ut-list"))
    );
  }
  function sync() {
    return h(
      "div.ut-sync",
      {},
      h("div.ut-syncpic", {}, h("div.ut-desk", {}, h("i"), h("u")), h("div.ut-arrows", {}, h("span", {}, "< < < <"), h("span", {}, "> > > >")), h("div.ut-tablet")),
      h("div.ut-h", {}, "Connect to a device"),
      nb("Sync Mode", "grn ut-syncbtn")
    );
  }
  function driveStereo() {
    return h(
      "div.ut-stack",
      {},
      box(
        "ut-rec",
        h("div.ut-files", {}, lbl("Stereo Record", nwin("\xA0", "ut-file"))),
        star(h("div.ut-mpair", {}, meter(), meter()), "record meters"),
        h("div.ut-tcol", {}, h("div.ut-row", {}, tkey("stop", "cyan"), tkey("playpause"), tkey("rec")), times("USB Record Load:", !0))
      ),
      box(
        "ut-play",
        h("div.ut-files", {}, lbl("Stereo Playback", nwin("\xA0", "ut-file")), lbl("Playback Mode", nwin("--", "ut-file"))),
        star(h("div.ut-mpair", {}, meter(), meter()), "playback meters"),
        h("div.ut-tcol", {}, h("div.ut-row", {}, tkey("rew"), tkey("stop"), tkey("playpause"), h("span.ut-gap"), tkey("ff")), times("USB Playback Load:", !1)),
        position()
      )
    );
  }
  function driveMulti() {
    let bank = (from) => h("div.ut-mrow", {}, ...Array.from({ length: 16 }, (_, i) => h("div.ut-mtr.num", {}, h("i"), h("span"), h("em", {}, String(from + i)))));
    return h(
      "div.ut-stack",
      {},
      star(box("ut-mbank", bank(1), bank(17)), "USB record and playback meters"),
      box(
        "ut-play ut-mt",
        h("div.ut-files", {}, lbl("Touch to select track", nwin("\xA0", "ut-file")), lbl("Playback Mode", nwin("--", "ut-file"))),
        h("div.ut-tcol", {}, h("div.ut-row", {}, tkey("rew", "yel"), tkey("stop", "cyan"), tkey("playpause", "grn"), tkey("rec"), tkey("ff", "yel")), times("USB Playback Load:", !0)),
        position()
      )
    );
  }
  function ammBanks() {
    let bank = (n) => h(
      "div.ut-amm.a" + n,
      {},
      h("div.ut-ammbars", {}, ...Array.from({ length: 24 }, (_, i) => h("i" + (i % 8 === 7 ? ".end" : "")))),
      nb("--", "ut-inout")
    );
    return star(h("div.ut-ammtop", {}, bank(1), bank(2)), "AMM gain metering and bank selection");
  }
  function ammOverview() {
    let strip = (n) => h(
      "div.ut-astrip",
      {},
      nb("--", "ut-onoff"),
      h("div.ut-afad", {}, h("div.ut-afcol", {}, nwin("--", "ut-prio"), h("div.ut-atrack", {}, h("i"))), h("div.ut-again")),
      h("div.ut-aname", {}, `${n}:`)
    );
    return h("div.ut-stack", {}, ammBanks(), h("div.ut-astrips", {}, ...Array.from({ length: 8 }, (_, i) => strip(i + 1))));
  }
  function ammAssign() {
    var _a, _b;
    (_b = (_a = tab).utAmmSel) != null || (_a.utAmmSel = 1);
    let chans = S.meta.strips.filter((st) => st.kind === "ip").map((st) => {
      var _a2;
      return h("div.ut-chan", { title: NYI }, h("i", { style: tint(st.id) }), h("span", {}, (_a2 = S.names[st.id]) != null ? _a2 : st.label));
    }), slots = Array.from({ length: 24 }, (_, i) => h("div.ut-slot", { title: NYI }, h("span", {}, `Spacer ${i + 1}`))), selBtn = (n) => h("button.ut-seg" + (tab.utAmmSel === n ? ".on" : ""), { type: "button", onclick: () => (tab.utAmmSel = n, render()) }, String(n));
    return h(
      "div.ut-assign",
      {},
      h(
        "div.ut-acol",
        {},
        star(h("div.ut-chanwrap", {}, h("div.ut-chans", {}, ...chans)), "drag and drop of input channels to AMM slots"),
        star(h("div.ut-slots", {}, h("div.ut-slotrow", {}, ...slots), h("b", {}, `AMM ${tab.utAmmSel}`)), "AMM slot assignments are not read from the desk")
      ),
      h(
        "div.ut-aside",
        {},
        lbl("Number of AMMs", ni(h("div.ut-drop", { onclick: nyi }, h("b", {}, "--"), h("i", {}, "v")))),
        ni(h("div.ut-segs", {}, selBtn(1), selBtn(2))),
        nb("Clear", "ut-clear")
      )
    );
  }
  function ammSetup() {
    let x = (f) => Math.log10(f / 20) / 3 * 256, y = (db) => (3 - db) / 27 * 150, FREQS = [20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1e3, 2e3, 3e3, 4e3, 5e3, 6e3, 7e3, 8e3, 9e3, 1e4, 2e4], graph = h("div.ut-graph");
    return graph.innerHTML = '<svg viewBox="0 0 256 150" width="256" height="150">' + FREQS.map((f) => `<line x1="${x(f).toFixed(1)}" x2="${x(f).toFixed(1)}" y1="0" y2="150" stroke="#fff" stroke-opacity="0.22"/>`).join("") + [0, -6, -12, -20].map((db) => `<line x1="0" x2="256" y1="${y(db).toFixed(1)}" y2="${y(db).toFixed(1)}" stroke="#fff" stroke-opacity="0.3"/><text x="3" y="${(y(db) - 2).toFixed(1)}" fill="#fff" font-size="9">${db}</text>`).join("") + [[20, "20"], [50, "50"], [100, "100"], [200, "200"], [500, "500"], [1e3, "1k"], [2e3, "2k"], [5e3, "5k"], [1e4, "10k"]].map(([f, t]) => `<text x="${(x(f) + 2).toFixed(1)}" y="147" fill="#fff" font-size="9">${t}</text>`).join("") + "</svg>", h(
      "div.ut-stack",
      {},
      ammBanks(),
      h(
        "div.ut-sc",
        {},
        h("div.ut-ff", {}, h("span", {}, "Follow Fader"), nb("--", "ut-onoff")),
        h("div.ut-sccol", {}, h("div.ut-h", {}, "AMM SIDE CHAIN FILTER"), star(graph, "side chain filter response")),
        h("div.ut-scv", {}, lbl("HPF", nwin("--", "ut-w70")), lbl("LPF", nwin("--", "ut-w70")))
      )
    );
  }
  function monitor() {
    let log = h("pre.monitor.ut-mon"), add = (lines, replace) => {
      replace && (log.textContent = ""), log.append(lines.join(`
`) + `
`), log.textContent.length > 6e4 && (log.textContent = log.textContent.slice(-4e4)), log.scrollTop = log.scrollHeight;
    };
    scope.on("mon", add);
    let hex = h("input", { size: 30, placeholder: "f7 07 07 0c 00 00 01 00" }), enable = h("input", { type: "checkbox", checked: monOn, onchange: (e) => (monOn = e.target.checked, send({ t: "mon", on: monOn })) });
    return monOn && send({ t: "mon", on: !0 }), [h(
      "div.ut-app",
      {},
      h("h4", {}, "Protocol monitor (app diagnostics, not a desk screen)"),
      h("div.row", {}, h("label", {}, enable, " capture frames"), hex, btn("Send raw", () => confirm("Send these raw bytes to the desk?") && send({ t: "raw", hex: hex.value }), "danger")),
      log,
      note('TX = sent by this app. RX = DSP frames from the desk; "(unmapped)" marks frames outside the parameter table, which is how new functions get found. Shows, libraries, firmware, SQ-Drive and AMM are not in the protocol map.')
    )];
  }
  function pageUtility() {
    MENU2.some(([id]) => id === tab.utility) || (tab.utility = "general");
    let menu = h("div.sidetabs.ut-menu", {}, ...MENU2.map(([id, label]) => h(
      "button.stab" + (id === tab.utility ? ".active" : "") + (id === "monitor" ? ".ut-own" : ""),
      { type: "button", title: id === "monitor" ? "Not a desk screen: this app's own protocol monitor" : "", onclick: () => (tab.utility = id, render()) },
      label
    ))), content;
    if (tab.utility === "monitor") content = monitor();
    else {
      let [TABS2, fns] = PAGES[tab.utility], key3 = SUBKEY[tab.utility];
      fns[tab[key3]] || (tab[key3] = TABS2[0][0]);
      let tabs = topTabs(key3, TABS2);
      content = [tab.utility === "data" ? h("div.ut-dtabs", {}, tabs, h("span.ut-usb", {}, "USB")) : tabs, fns[tab[key3]]()];
    }
    return [h("div.single.ut", {}, menu, h("div.ut-body", {}, ...content))];
  }
  var NYI, MENU2, GENERAL, DATA, USB, DRIVE, AMM, TITLES2, SUBKEY, ADDONS, ADDON_TEXT, monOn, nyi, nb, nwin, box, lbl, listPanel2, tkey, meter, usbStatus, usbFirmware, times, position, PAGES, init_pages_utility = __esm({
    "pages_utility.js"() {
      init_core();
      init_screen();
      NYI = "Not yet implemented", MENU2 = [["general", "General"], ["data", "Data"], ["usb", "USB Utility"], ["drive", "SQ Drive"], ["amm", "Auto Mic Mixer"], ["monitor", "Protocol Monitor (app)"]], GENERAL = [["diag", "Diagnostics"], ["cal", "Calibration"], ["midi", "MIDI"], ["addons", "Add-ons"]], DATA = [["shows", "Shows"], ["scenes", "Scenes"], ["libs", "Libraries"], ["sync", "Sync"]], USB = [["status", "Status/Format"], ["fw", "Firmware Update"]], DRIVE = [["stereo", "Stereo"], ["multi", "Multitrack"]], AMM = [["overview", "Overview"], ["assign", "Input Assign"], ["setup", "Setup"]], TITLES2 = {
        general: { diag: "Diagnostics", cal: "Calibration", midi: "MIDI", addons: "Add-ons" },
        data: { shows: "Show Manager", scenes: "Scenes", libs: "Libraries", sync: "Sync" },
        usb: { status: "USB Utility", fw: "USB Utility" },
        drive: { stereo: "Stereo", multi: "Multitrack" },
        amm: { overview: "AMM Overview", assign: "AMM Input Assign", setup: "AMM Setup" }
      }, SUBKEY = { general: "utGen", data: "utData", usb: "utUsb", drive: "utDrive", amm: "utAmm" }, ADDONS = ["De-Esser", "Bucket Brigade Delay", "Echo", "Hypabass", "Bus - Compressor", "OptTronik - Compressor"], ADDON_TEXT = { "OptTronik - Compressor": "Inspired by a legendary tube-driven, electro-optical levelling amplifier, OptTronik's smooth, musical '2A-style compression makes it perfect for many sources, including vocals and bass guitar." }, monOn = !1;
      nyi = () => fire("toast", NYI), nb = (label, cls = "") => ni(h("button.sqb " + cls, { type: "button", onclick: nyi }, label)), nwin = (text = "--", cls = "") => ni(h("div.ut-win " + cls, { onclick: nyi }, text));
      box = (cls, ...kids) => h("div.ut-box " + (cls || ""), {}, ...kids), lbl = (text, ...kids) => h("div.ut-lbl", {}, h("span", {}, text), ...kids), listPanel2 = (title, list, live2) => h("div.pnl.ut-lp", {}, live2 ? h("div.pnl-h", {}, title) : ni(h("div.pnl-h", {}, title)), list), tkey = (icon, cls = "") => ni(h("button.sqb.ut-tk " + cls, { type: "button", onclick: nyi }, h("i.ut-ic.ut-ic-" + icon))), meter = (text) => h("div.ut-mtr", {}, h("i"), h("span", {}, text || ""));
      usbStatus = () => box("ut-center", h("div.ut-row", {}, nwin("--", "ut-w170"), nwin("--", "ut-w170")), nb("Format", "ut-wide")), usbFirmware = () => box("ut-center", nwin("--", "ut-w170"), nb("Update", "ut-wide")), times = (load, errors) => h(
        "div.ut-times",
        {},
        h("span", {}, "Elapsed:"),
        ni(h("b", {}, "--:--:--")),
        h("span", {}, "Remaining:"),
        ni(h("b", {}, "--:--:--")),
        h("span", {}, load),
        ni(h("b.ut-load", {}, h("i"))),
        errors ? h("span", {}, "Errors:") : h("span"),
        errors ? ni(h("b", {}, "--")) : h("span")
      ), position = () => ni(h("div.ut-pos", { onclick: nyi }));
      PAGES = {
        general: [GENERAL, { diag: diagnostics, cal: calibration, midi, addons }],
        data: [DATA, { shows, scenes, libs: libraries, sync }],
        usb: [USB, { status: usbStatus, fw: usbFirmware }],
        drive: [DRIVE, { stereo: driveStereo, multi: driveMulti }],
        amm: [AMM, { overview: ammOverview, assign: ammAssign, setup: ammSetup }]
      };
    }
  });

  // pages_io.js
  function ioTitle() {
    var _a;
    return (_a = TITLES3[tab.io]) != null ? _a : TITLES3.inputs;
  }
  function soon2() {
    queued || (queued = !0, requestAnimationFrame(() => {
      queued = !1, ui.page === "io" && render();
    }));
  }
  function star2(el, text) {
    return ni(el), el.title = `${NYI2}: ${text}`, el;
  }
  function setState(patch) {
    Object.assign(tab, patch), sockPop = null, render();
  }
  function sockets(dir, type, pageKey) {
    if (dir === "out" && type === "local") return LOCAL_OUT.map((label, i) => ({ n: i + 1, label }));
    let count = (dir === "in" ? COUNT_IN : COUNT_OUT)[type], ns;
    if (PAGED[type]) {
      let first = (pg[pageKey] || 0) * PAGE;
      ns = Array.from({ length: PAGE }, (_, i) => first + i + 1);
    } else if (ns = Array.from({ length: count }, (_, i) => i + 1), dir === "in" && type === "local" && S.patch) {
      let more = /* @__PURE__ */ new Set();
      for (let src of Object.values(S.patch.in)) {
        let m = /^Local (\d+)$/.exec(src);
        m && +m[1] > count && more.add(+m[1]);
      }
      ns.push(...[...more].sort((a, b) => a - b));
    }
    return ns.map((n) => ({ n, label: String(n) }));
  }
  function sockNote(dir, type) {
    let parts = [];
    return dir === "out" && type !== "local" && parts.push("the patch state of these sockets is not read from the desk, so no block lights up (patching Mix Out from here is sent)"), PAGED[type] && parts.push("the connection status of this port is not read from the desk"), parts.join("; ");
  }
  function sockTabs(dir, key3, types) {
    let pick = (type) => {
      let pageKey = `${dir}:${type}`;
      tab[key3] === type && PAGED[type] && (pg[pageKey] = ((pg[pageKey] || 0) + 1) % 4), setState({ [key3]: type });
    };
    return h(
      "div.io-socks",
      {},
      h("div.io-socklbl", {}, vt(dir === "in" ? "Input Sockets" : "Output Sockets")),
      ...types.map((type) => {
        let sub = type === "me" ? h("small", {}, "SLink\xA0\xA0\xA0I/O Port") : PAGED[type] ? h("small", {}, "Not Connected") : h("small", {}, "\xA0"), el = h(
          "button.io-sk" + (tab[key3] === type ? ".active" : ""),
          { type: "button", onclick: () => pick(type) },
          h("b", {}, SRC[type]),
          sub,
          PAGED[type] ? marks(`${dir}:${type}`) : h("span.io-marks")
        ), text = sockNote(dir, type);
        return text ? star2(el, text) : el;
      })
    );
  }
  function matrix(view) {
    var _a, _b;
    let { rows, cols } = view, safe = val("sys", "surf.safeio") !== !1;
    scope.bind("sys", "surf.safeio", (v) => v !== !1 !== safe && render());
    let live2 = () => !safe || patchOn, corner = h("div.io-corner", {}, safe ? h("button.io-patch" + (patchOn ? ".on" : ""), { type: "button", onclick: () => (patchOn = !patchOn, render()) }, "Patch") : null), head = h("div.io-head", {}, ...cols.map((c, ci) => h("b" + (view.used && !view.used(c) ? ".free" : "") + (view.head ? ".tap" : ""), { "data-c": ci }, c.label))), labels = h("div.io-labels", {}, ...rows.map((r) => {
      let el = h("b", {}, h("span", {}, r.label));
      return r.ni ? ni(el) : r.note ? star2(el, r.note) : el;
    })), cells = h("div.io-cells" + (live2() ? ".armed" : ""), { style: { gridTemplateColumns: `repeat(${cols.length}, 40px)` } });
    for (let r = 0; r < rows.length; r++)
      for (let c = 0; c < cols.length; c++) {
        let el = document.createElement("i");
        view.isOn(rows[r], cols[c]) && (el.className = "on"), rows[r].ni && (el.title = NYI2), el.setAttribute("data-r", r), el.setAttribute("data-c", c), cells.appendChild(el);
      }
    cells.addEventListener("click", (e) => {
      let r = e.target.getAttribute("data-r"), c = e.target.getAttribute("data-c");
      if (!(r === null || c === null)) {
        if (!live2()) return fire("toast", "Touch Patch to enable patching");
        view.pick(rows[+r], cols[+c], e.target.classList.contains("on"));
      }
    }), view.head && head.addEventListener("click", (e) => {
      let c = e.target.getAttribute("data-c");
      c !== null && view.head(cols[+c]);
    });
    let pos = (_b = scrolls[_a = view.key]) != null ? _b : scrolls[_a] = { x: 0, y: 0 }, sync2 = () => {
      head.scrollLeft = pos.x = cells.scrollLeft, labels.scrollTop = pos.y = cells.scrollTop;
    };
    return cells.addEventListener("scroll", sync2), requestAnimationFrame(() => {
      cells.scrollLeft = pos.x, cells.scrollTop = pos.y, head.scrollLeft = pos.x, labels.scrollTop = pos.y;
    }), head.append(h("em")), labels.append(h("em")), h(
      "div.io-mx",
      {},
      h("div.io-top", {}, corner, head),
      h("div.io-bot", {}, labels, h("div.io-cellwrap", {}, cells, S.patch ? null : h("div.io-wait", {}, "Patch not read from the desk yet.")))
    );
  }
  function mixRows() {
    let P = S.patch, rows = [];
    for (let id of [...kindIds("mix"), "lr", ...kindIds("mtx")]) {
      let stereo2 = !!P && P.out.some((o) => o.s === id && o.lr);
      for (let lr of stereo2 ? ["L", "R"] : [""]) rows.push({ id, lr, label: nameOf2(id) + (lr ? " " + lr : "") });
    }
    return rows;
  }
  function viewInputs() {
    let type = tab.ioSockIn, P = S.patch, cols = sockets("in", type, `in:${type}`), base = { key: `in/${tab.ioIn}/${type}/${pg[`in:${type}`] || 0}`, cols }, inUse = new Set(P ? Object.values(P.in) : []), used = (c) => inUse.has(`${SRC[type]} ${c.n}`), head = type === "local" || type === "slink" ? (c) => (sockPop = { dir: "in", type, n: c.n, label: c.label }, render()) : null;
    if (tab.ioIn === "ext")
      return __spreadProps(__spreadValues({}, base), { rows: mixRows().map((r) => __spreadProps(__spreadValues({}, r), { ni: !0 })), isOn: () => !1, used, head, pick: nyi2 });
    let rows = kindIds("ip", "st").map((id) => ({ id, label: nameOf2(id), note: S.strips[id].kind === "st" ? "the patch of stereo channels is not read from the desk, so no block lights up (patching from here is sent)" : "" }));
    return __spreadProps(__spreadValues({}, base), {
      rows,
      used,
      head,
      isOn: (r, c) => !!P && P.in[r.id] === `${SRC[type]} ${c.n}`,
      pick: (r, c, lit2) => {
        if (lit2) return fire("toast", `${NYI2}: removing a patch (patch another socket to this channel instead)`);
        confirm(`Patch ${SRC[type]} ${c.label} to ${r.label}?`) && (send({ t: "patchIn", src: type, socket: c.n, s: r.id }), fire("toast", `Input patch sent: ${SRC[type]} ${c.label} to ${r.label}`));
      }
    });
  }
  function viewOutputs() {
    let type = tab.ioSockOut, P = S.patch, cols = sockets("out", type, `out:${type}`), local = type === "local", base = {
      key: `out/${tab.ioOut}/${type}/${pg[`out:${type}`] || 0}`,
      cols,
      used: local ? (c) => localOut(P, c).length > 0 : null,
      // Socket control pop-up (Polarity) for local and expander sockets.
      head: type === "local" || type === "slink" ? (c) => (sockPop = { dir: "out", type, n: c.n, label: c.label }, render()) : null,
      isOn: (r, c) => local && !!r.id && localOut(P, c).some((o) => o.s === r.id && o.lr === (r.lr || ""))
    };
    if (tab.ioOut === "mix") {
      let can = (r) => (S.strips[r.id].kind === "mix" || r.id === "lr") && r.lr !== "R";
      return __spreadProps(__spreadValues({}, base), {
        rows: mixRows().map((r) => __spreadProps(__spreadValues({}, r), { ni: !can(r) })),
        pick: (r, c, lit2) => {
          if (!can(r)) return nyi2();
          if (lit2) return fire("toast", `${NYI2}: removing a patch (patch another mix to this socket instead)`);
          confirm(`Patch ${r.label} to ${SRC[type]} ${c.label}?`) && (send({ t: "patchOut", s: r.id, dest: type, socket: c.n }), fire("toast", `Output patch sent: ${r.label} to ${SRC[type]} ${c.label}`));
        }
      });
    }
    return tab.ioOut === "ipdo" ? __spreadProps(__spreadValues({}, base), { rows: kindIds("ip", "st").map((id) => ({ id, lr: "", label: nameOf2(id) })), pick: nyi2 }) : tab.ioOut === "fx" ? __spreadProps(__spreadValues({}, base), { rows: kindIds("fxr").map((id) => ({ id, lr: "", label: nameOf2(id) })), pick: nyi2 }) : __spreadProps(__spreadValues({}, base), { rows: ["PAFL", "Talkback", "Listen"].map((label) => ({ id: null, label, ni: !0 })), pick: nyi2 });
  }
  function viewTie() {
    let from = tab.ioTie, type = tab.ioSockOut, P = S.patch, cols = sockets("out", type, `out:${type}`), rows = sockets("in", from, `tie:${from}`).map((s) => ({ n: s.n, label: `${SRC[from]} ${s.label}` })), local = type === "local";
    return {
      key: `tie/${from}/${pg[`tie:${from}`] || 0}/${type}/${pg[`out:${type}`] || 0}`,
      rows,
      cols,
      used: local ? (c) => localOut(P, c).length > 0 : null,
      head: type === "local" || type === "slink" ? (c) => (sockPop = { dir: "out", type, n: c.n, label: c.label }, render()) : null,
      // The desk's patch table names a local input socket as the source of a tie line.
      isOn: (r, c) => local && from === "local" && localOut(P, c).some((o) => o.txt === `Local In ${r.n}`),
      pick: nyi2
    };
  }
  function socketPopup() {
    let { dir, type, n, label } = sockPop, close = () => (sockPop = null, render()), kids;
    if (dir === "in") {
      let want = `${SRC[type]} ${n}`, ch = S.patch ? Object.keys(S.patch.in).find((id) => S.patch.in[id] === want) : null, hold = (el) => h("div.inkey", {}, h("span", {}, "(Hold)"), el);
      if (ch && has(ch, "gain"))
        kids = [hold(tile(ch, "phantom", "48V", "red")), tile(ch, "pad", "Pad"), tile(ch, "gain", "Gain")];
      else {
        let why = "no input channel is patched to this socket, and the app reaches a preamp only through its channel";
        kids = [
          hold(star2(h("span.sqb.red", {}, "48V"), why)),
          star2(h("span.sqb", {}, "Pad"), why),
          star2(h("div.tile", {}, h("span", {}, "Gain"), h("div.vb", {}, h("b", {}, "--"), h("u", {}, h("i")))), why)
        ];
      }
    } else
      kids = [ni(h("button.sqb", { type: "button", onclick: nyi2 }, "Polarity"))];
    return h(
      "div.io-dim",
      { onclick: (e) => e.target === e.currentTarget && close() },
      h(
        "div.io-pop",
        {},
        h("button.io-x", { type: "button", title: "Close", onclick: close }, "X"),
        h("div.io-pop-t", {}, `${SRC[type]} ${dir === "in" ? "Input" : "Output"} ${label}`),
        h("div.io-pop-b", {}, ...kids)
      )
    );
  }
  function slotsView() {
    let P = S.patch;
    if (!P) return [note("Patch not read from the desk yet.")];
    let srcName = (o) => o.s ? nameOf2(o.s) + (o.lr ? " " + o.lr : "") : o.txt;
    return [
      h("div.patch", {}, ...P.out.filter((o) => o.i >= LOCAL_OUT.length).map((o) => h("span.pcell", {}, h("b", {}, `Slot ${o.i + 1}`), h("i", {}, srcName(o))))),
      note("Not a desk screen: this app's own list of the rest of the desk's output patch table (SLink, USB, ME, direct outputs, tie lines), read live. Which slot is which socket is not mapped yet, so these patches cannot be shown in the grid.")
    ];
  }
  function pageIo() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    ["inputs", "outputs", "tie", "slots"].includes(tab.io) || (tab.io = "inputs"), (_b = (_a = tab).ioIn) != null || (_a.ioIn = "chan"), (_d = (_c = tab).ioOut) != null || (_c.ioOut = "mix"), (_f = (_e = tab).ioTie) != null || (_e.ioTie = "local"), (_h = (_g = tab).ioSockIn) != null || (_g.ioSockIn = "local"), (_j = (_i = tab).ioSockOut) != null || (_i.ioSockOut = "local"), scope.on("patch", soon2), scope.on("name", soon2);
    let left = h(
      "div.io-ltabs",
      {},
      ...LEFT.map(([id, label]) => h("button.io-lt" + (tab.io === id ? ".active" : ""), { type: "button", onclick: () => setState({ io: id }) }, vt(label))),
      h("button.io-lt.io-own" + (tab.io === "slots" ? ".active" : ""), { type: "button", title: "Not a desk screen: this app's own list of the unmapped output patch slots", onclick: () => setState({ io: "slots" }) }, vt("Slots (app)"))
    );
    if (tab.io === "slots") return [h("div.io", {}, left, h("div.io-app", {}, ...slotsView()))];
    let subs, socks, view, subBtn = (key3, id, label, extra) => h("button.io-st" + (tab[key3] === id ? ".active" : ""), { type: "button", onclick: () => setState({ [key3]: id }) }, vt(label), extra);
    return tab.io === "inputs" ? (subs = SUB_IN.map(([id, label]) => {
      let el = subBtn("ioIn", id, label);
      return id === "ext" ? ni(el) : el;
    }), socks = sockTabs("in", "ioSockIn", IN_TYPES), view = viewInputs()) : tab.io === "outputs" ? (subs = SUB_OUT.map(([id, label]) => {
      let el = subBtn("ioOut", id, label);
      return id === "mix" ? el : star2(el, "patching from this tab (patches to local sockets are shown)");
    }), socks = sockTabs("out", "ioSockOut", OUT_TYPES), view = viewOutputs()) : (subs = IN_TYPES.map((type) => {
      let pageKey = `tie:${type}`, el = h("button.io-st" + (tab.ioTie === type ? ".active" : ""), { type: "button", onclick: () => {
        tab.ioTie === type && PAGED[type] && (pg[pageKey] = ((pg[pageKey] || 0) + 1) % 4), setState({ ioTie: type });
      } }, vt(SRC[type]), PAGED[type] ? marks(pageKey) : null);
      return star2(el, "patching tie lines (tie lines from local inputs to local outputs are shown)");
    }), socks = sockTabs("out", "ioSockOut", OUT_TYPES), view = viewTie()), [h("div.io", {}, left, h("div.io-stabs", {}, ...subs), h("div.io-main", {}, socks, matrix(view)), sockPop ? socketPopup() : null)];
  }
  var NYI2, SRC, IN_TYPES, OUT_TYPES, COUNT_IN, COUNT_OUT, LOCAL_OUT, PAGED, PAGE, LEFT, SUB_IN, SUB_OUT, TITLES3, patchOn, sockPop, pg, scrolls, nyi2, queued, vt, nameOf2, kindIds, marks, localOut, init_pages_io = __esm({
    "pages_io.js"() {
      init_core();
      init_screen();
      NYI2 = "Not yet implemented", SRC = { local: "Local", slink: "SLink", me: "ME", usb: "USB", ioport: "I/O Port" }, IN_TYPES = ["local", "slink", "usb", "ioport"], OUT_TYPES = ["local", "slink", "me", "usb", "ioport"], COUNT_IN = { local: 16, slink: 128, usb: 32, ioport: 128 }, COUNT_OUT = { local: 14, slink: 128, me: 40, usb: 32, ioport: 128 }, LOCAL_OUT = [...Array.from({ length: 12 }, (_, i) => String(i + 1)), "A", "B"], PAGED = { slink: !0, ioport: !0 }, PAGE = 32, LEFT = [["inputs", "Inputs"], ["outputs", "Outputs"], ["tie", "Tie Lines"]], SUB_IN = [["chan", "Input Channel"], ["ext", "Mix Ext In"]], SUB_OUT = [["ipdo", "IP Direct Outputs"], ["mix", "Mix Out"], ["fx", "Rack FX"], ["mon", "Monitor Out"]], TITLES3 = { inputs: "Input Patch", outputs: "Output Patch", tie: "Tie Lines", slots: "I/O" }, patchOn = !1, sockPop = null, pg = {}, scrolls = {};
      on("ui:page", (p) => {
        p !== "io" && (patchOn = !1, sockPop = null);
      });
      nyi2 = () => fire("toast", NYI2), queued = !1;
      vt = (text) => h("span.io-vt", {}, text), nameOf2 = (id) => {
        var _a, _b, _c;
        return (_c = (_b = S.names[id]) != null ? _b : (_a = S.strips[id]) == null ? void 0 : _a.label) != null ? _c : id;
      }, kindIds = (...kinds) => S.meta.strips.filter((st) => kinds.includes(st.kind)).map((st) => st.id);
      marks = (pageKey) => h("span.io-marks", {}, ...[0, 1, 2, 3].map((i) => h("i" + ((pg[pageKey] || 0) === i ? ".on" : ""))));
      localOut = (P, col) => P ? P.out.filter((o) => o.i === col.n - 1) : [];
    }
  });

  // screen.js
  function ni(el) {
    return el.classList.add("ni"), el.title = "Not yet implemented", el.append(h("sup.nistar", {}, "*")), el;
  }
  function live(s, k, f = (v) => fmt(s, k, v)) {
    let el = h("b");
    return scope.bind(s, k, (v) => el.textContent = f(v)), el;
  }
  function tile(s, k, label, cls = "") {
    let meta = pmeta(s, k);
    if (!meta) return null;
    let text = label != null ? label : meta.label, hint = meta.readback ? "" : "The desk does not report this value on connect: shown as -- until it changes";
    if (meta.type === "bool") {
      let el2 = h("button.sqb " + cls, { type: "button", title: hint, onclick: () => toggle(s, k) }, text);
      return scope.bind(s, k, (v) => el2.classList.toggle("on", !!v)), el2;
    }
    let value = h("b"), bar2 = h("i"), el = h("div.tile " + cls, { title: hint }, h("span", {}, text), h("div.vb", {}, value, h("u", {}, bar2)));
    scope.bind(s, k, (v) => {
      value.textContent = fmt(s, k, v), bar2.style.width = (v === null ? 0 : toPos(meta, v) * 100) + "%";
    });
    let mark = () => {
      var _a, _b;
      return el.classList.toggle("touch", ((_a = ui.touch) == null ? void 0 : _a.s) === s && ((_b = ui.touch) == null ? void 0 : _b.k) === k);
    };
    return scope.on("ui:touch", mark), mark(), el.onclick = () => setUi("touch", { s, k }), el.addEventListener("wheel", (e) => {
      e.preventDefault(), nudge(s, k, e.deltaY < 0 ? 1 : -1);
    }, { passive: !1 }), el.addEventListener("pointerdown", (e) => {
      let y0 = e.clientY, p0 = toPos(meta, valOr(s, k));
      el.setPointerCapture(e.pointerId);
      let mv = (ev) => Math.abs(ev.clientY - y0) > 3 && setParam(s, k, fromPos(meta, p0 + (y0 - ev.clientY) / 220)), up = () => (el.removeEventListener("pointermove", mv), el.removeEventListener("pointerup", up));
      el.addEventListener("pointermove", mv), el.addEventListener("pointerup", up);
    }), el;
  }
  function cycleBtn(s, k, order, cls = "") {
    if (!pmeta(s, k)) return null;
    let el = h("button.sqb " + cls, { type: "button", onclick: (e) => {
      e.stopPropagation(), setParam(s, k, order[(order.indexOf(valOr(s, k)) + 1) % order.length]);
    } });
    return scope.bind(s, k, (v) => el.textContent = fmt(s, k, v)), el;
  }
  function biquad(type, f0, gainDb, bwOct) {
    let A = Math.pow(10, gainDb / 40), w0 = 2 * Math.PI * f0 / FS, cs = Math.cos(w0), sn = Math.sin(w0), b0, b1, b2, a0, a1, a2;
    if (type === "bell") {
      let alpha = sn * Math.sinh(Math.LN2 / 2 * bwOct * (w0 / sn));
      [b0, b1, b2, a0, a1, a2] = [1 + alpha * A, -2 * cs, 1 - alpha * A, 1 + alpha / A, -2 * cs, 1 - alpha / A];
    } else if (type === "loshelf" || type === "hishelf") {
      let alpha = sn / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * alpha, sg = type === "loshelf" ? 1 : -1;
      b0 = A * (A + 1 - sg * (A - 1) * cs + q), b1 = sg * 2 * A * (A - 1 - sg * (A + 1) * cs), b2 = A * (A + 1 - sg * (A - 1) * cs - q), a0 = A + 1 + sg * (A - 1) * cs + q, a1 = sg * -2 * (A - 1 + sg * (A + 1) * cs), a2 = A + 1 + sg * (A - 1) * cs - q;
    } else {
      let alpha = sn / Math.SQRT2;
      b1 = type === "hpf" ? -(1 + cs) : 1 - cs, b0 = b2 = Math.abs(b1) / 2, [a0, a1, a2] = [1 + alpha, -2 * cs, 1 - alpha];
    }
    return (f) => {
      let w = 2 * Math.PI * f / FS, c1 = Math.cos(w), c2 = Math.cos(2 * w), s1 = Math.sin(w), s2 = Math.sin(2 * w), num = (b0 + b1 * c1 + b2 * c2) ** 2 + (b1 * s1 + b2 * s2) ** 2, den = (a0 + a1 * c1 + a2 * c2) ** 2 + (a1 * s1 + a2 * s2) ** 2;
      return 10 * Math.log10(num / den);
    };
  }
  function freqGraph(s, w, ht, { top, bottom, dbs, bands }) {
    let cv = h("canvas.graph", { width: w, height: ht }), X = (f) => Math.log10(f / 20) / 3 * w, Y = (db) => (top - db) / (top - bottom) * ht, raf2 = 0, draw = () => {
      var _a, _b, _c;
      raf2 = 0;
      let g = cv.getContext("2d");
      g.fillStyle = "#16263a", g.fillRect(0, 0, w, ht), g.strokeStyle = "rgba(255,255,255,0.55)", g.lineWidth = 1, g.font = "bold 10px sans-serif";
      for (let f of FREQ_LINES)
        g.beginPath(), g.moveTo(X(f), 0), g.lineTo(X(f), ht), g.stroke();
      for (let db of dbs)
        g.beginPath(), g.moveTo(0, Y(db)), g.lineTo(w, Y(db)), g.stroke();
      let curve = (fn) => {
        let pts = [];
        for (let x = 0; x <= w; x += 2) pts.push([x, Y(Math.max(bottom - 6, fn(20 * Math.pow(1e3, x / w))))]);
        return pts;
      }, fill = (pts, color, toY) => {
        g.fillStyle = color, g.beginPath(), g.moveTo(0, toY);
        for (let [x, y] of pts) g.lineTo(x, y);
        g.lineTo(w, toY), g.fill();
      }, stages = [];
      if (has(s, "hpf.on") && val(s, "hpf.on")) {
        let fc = valOr(s, "hpf.freq"), n = ((_a = S.meta.hpfSlopes[valOr(s, "hpf.slope")]) != null ? _a : 12) / 6, hp = (f) => -10 * Math.log10(1 + Math.pow(fc / f, 2 * n));
        stages.push(hp), g.fillStyle = "#3fbf2f", g.beginPath(), g.moveTo(0, ht);
        for (let [x, y] of curve(hp)) x <= X(fc) && g.lineTo(x, Math.min(y, ht));
        g.lineTo(X(fc), ht), g.fill();
      }
      if (bands) {
        let on2 = val(s, "peq.on");
        g.globalAlpha = on2 ? 0.6 : 0.25;
        for (let b of ["lf", "lm", "hm", "hf"]) {
          let shape = valOr(s, `peq.${b}.shape`), f0 = valOr(s, `peq.${b}.freq`), gain = valOr(s, `peq.${b}.gain`), bw = (_c = (_b = S.meta.peqWidths[valOr(s, `peq.${b}.width`)]) == null ? void 0 : _b[1]) != null ? _c : 1, st = shape === 11 ? biquad("hpf", f0, 0, 1) : shape === 10 ? biquad("lpf", f0, 0, 1) : shape === 6 ? biquad("loshelf", f0, gain, 1) : shape === 7 ? biquad("hishelf", f0, gain, 1) : biquad("bell", f0, gain, bw);
          stages.push(st), fill(curve(st), BAND_COLORS[b], Y(0));
        }
        g.globalAlpha = 1;
        for (let b of ["lf", "lm", "hm", "hf"]) {
          let f0 = valOr(s, `peq.${b}.freq`), gain = valOr(s, `peq.${b}.shape`) >= 10 ? 0 : valOr(s, `peq.${b}.gain`);
          g.strokeStyle = BAND_COLORS[b], g.lineWidth = b === ui.band ? 3 : 1.5, g.strokeRect(X(f0) - 5, Y(gain) - 5, 10, 10);
        }
      }
      g.fillStyle = "#fff";
      for (let [f, t] of Object.entries(FREQ_LABELS)) g.fillText(t, X(+f) - 8, ht - 4);
      for (let db of dbs) g.fillText(db, 4, Y(db) + 4);
      g.strokeStyle = "#ffe600", g.lineWidth = 2.5, g.beginPath(), curve((f) => stages.reduce((a, st) => a + st(f), 0)).forEach(([x, y], n) => n ? g.lineTo(x, y) : g.moveTo(x, y)), g.stroke();
    }, kick = () => raf2 || (raf2 = requestAnimationFrame(draw));
    for (let k of Object.keys(S.meta.kinds[S.strips[s].kind])) (k.startsWith("peq.") || k.startsWith("hpf.")) && scope.bind(s, k, kick);
    return scope.on("ui:band", kick), cv;
  }
  function prXfer(s, kind, db) {
    var _a;
    let thr = valOr(s, kind + ".thr");
    return kind === "comp" ? db > thr ? thr + (db - thr) / ((_a = S.meta.compRatios[valOr(s, "comp.ratio")]) != null ? _a : 1e6) : db : db < thr ? db - valOr(s, "gate.depth") : db;
  }
  function dynGraph(s, kind, w = 250, ht = 200) {
    let cv = h("canvas.graph", { width: w, height: ht }), lo = -72, hi = 12, P = (db) => (db - lo) / (hi - lo) * cv.width, Q = (db) => cv.height - (db - lo) / (hi - lo) * cv.height, draw = () => {
      let g = cv.getContext("2d");
      g.fillStyle = "#16263a", g.fillRect(0, 0, cv.width, cv.height), g.strokeStyle = "rgba(255,255,255,0.55)", g.fillStyle = "#fff", g.font = "bold 10px sans-serif", g.lineWidth = 1;
      for (let db of [-60, -40, -20, 0])
        g.beginPath(), g.moveTo(P(db), 0), g.lineTo(P(db), cv.height), g.moveTo(0, Q(db)), g.lineTo(cv.width, Q(db)), g.stroke(), g.fillText(db, P(db) + 3, cv.height - 4), g.fillText(db, 3, Q(db) - 3);
      let line = (gain2, color, width) => {
        g.strokeStyle = color, g.lineWidth = width, g.beginPath();
        for (let db = lo; db <= hi; db += 1) {
          let out = Math.max(lo, prXfer(s, kind, db) + gain2);
          db === lo ? g.moveTo(P(db), Q(out)) : g.lineTo(P(db), Q(out));
        }
        g.stroke();
      }, gain = kind === "comp" ? valOr(s, "comp.gain") : 0;
      gain && line(0, "#9fb0c4", 1.2), line(gain, val(s, kind + ".on") ? "#ffe600" : "#c9d3da", 2.5);
    };
    for (let k of Object.keys(S.meta.kinds[S.strips[s].kind])) k.startsWith(kind + ".") && scope.bind(s, k, draw);
    return cv;
  }
  function nameEditor(s) {
    var _a;
    let input = h("input", { maxlength: 6, value: (_a = S.names[s]) != null ? _a : "", size: 8 }), apply2 = () => send({ t: "name", s, v: input.value });
    input.addEventListener("keydown", (e) => e.key === "Enter" && apply2());
    let swatches = Object.entries(PALETTE).map(([name, rgb]) => h("button.swatch", { type: "button", title: name, style: { background: rgb != null ? rgb : "#16181b" }, onclick: () => send({ t: "color", s, v: rgb }) }));
    return [h("div.row", {}, input, btn("Apply", apply2)), h("div.row", {}, ...swatches)];
  }
  function prLibFor(s, view) {
    var _a;
    return view === "bank" ? prIsIn(s) ? ["Input Channel", []] : prIsMix(s) ? ["Mix Channel", []] : null : view === "preamp" && !prIsIn(s) ? null : (_a = PR_LIB[view]) != null ? _a : null;
  }
  function prRetext(el, s, k, f, alsoSys = null) {
    if (!el) return el;
    let b = el.querySelector(".vb b"), paint = () => val(s, k) !== null && (b.textContent = f(val(s, k)));
    return scope.bind(s, k, paint), alsoSys && has("sys", alsoSys) && scope.bind("sys", alsoSys, paint), el;
  }
  function prMeter(get, lo, hi, cls = "") {
    let fill = h("i");
    return scope.on("meters", () => {
      let db = get();
      fill.style.height = (db == null ? 0 : Math.max(0, Math.min(1, (db - lo) / (hi - lo))) * 100) + "%";
    }), h("div.pr-meter " + cls, {}, fill);
  }
  function prGr(s, kind) {
    let el = prMeter(() => {
      var _a, _b;
      return (_b = (_a = S.meters.gr) == null ? void 0 : _a[s]) == null ? void 0 : _b[kind === "comp" ? 1 : 0];
    }, 0, 30, "gr");
    return scope.bind(s, kind + ".on", (v) => el.classList.toggle("out", !v)), el;
  }
  function prHisto(s, kind) {
    var _a, _b, _c, _d;
    let idx = kind === "comp" ? 1 : 0, cv = h("canvas.pr-histo", { width: 300, height: 60 }), buf = (_d = (_b = (_a = tab.prHist) != null ? _a : tab.prHist = {})[_c = s + kind]) != null ? _d : _b[_c] = [], draw = () => {
      let now = Date.now(), g = cv.getContext("2d");
      for (; buf.length && now - buf[0][0] > 12e3; ) buf.shift();
      g.fillStyle = "#16263a", g.fillRect(0, 0, 300, 60), g.fillStyle = val(s, kind + ".on") ? "#b3323a" : "#aab4bd", g.beginPath(), g.moveTo(300, 0);
      let x = 300;
      for (let i = buf.length - 1; i >= 0; i--)
        x = 300 - (now - buf[i][0]) / 12e3 * 300, g.lineTo(x, Math.min(60, buf[i][1] / 30 * 60));
      g.lineTo(x, 0), g.fill(), g.strokeStyle = "rgba(255,255,255,0.45)", g.fillStyle = "#fff", g.font = "bold 9px sans-serif", g.lineWidth = 1;
      for (let db of [10, 20])
        g.beginPath(), g.moveTo(0, db / 30 * 60), g.lineTo(300, db / 30 * 60), g.stroke(), g.fillText("-" + db, 3, db / 30 * 60 - 2);
    };
    return scope.on("meters", () => {
      var _a2, _b2, _c2;
      let now = Date.now(), last = buf.length ? buf[buf.length - 1][0] : now;
      now - last > 1500 && buf.push([last + 1, 0], [now - 1, 0]), buf.push([now, (_c2 = (_b2 = (_a2 = S.meters.gr) == null ? void 0 : _a2[s]) == null ? void 0 : _b2[idx]) != null ? _c2 : 0]), draw();
    }), draw(), cv;
  }
  function prIcon(type, color = "#fff") {
    var _a;
    let cv = h("canvas.pr-icon", { width: 26, height: 16 }), LINES = {
      loshelf: [[[2, 3], [9, 3], [14, 8], [24, 8]], [[2, 13], [9, 13], [14, 8]]],
      hishelf: [[[24, 3], [17, 3], [12, 8], [2, 8]], [[24, 13], [17, 13], [12, 8]]],
      bell: [[[2, 8], [9, 8], [13, 3], [17, 8], [24, 8]], [[9, 8], [13, 13], [17, 8]]],
      hpf: [[[2, 13], [10, 4], [24, 4]]],
      lpf: [[[24, 13], [16, 4], [2, 4]]],
      bpf: [[[2, 13], [9, 4], [17, 4], [24, 13]]]
    }, g = cv.getContext("2d");
    g.strokeStyle = color, g.lineWidth = 1.6;
    for (let line of (_a = LINES[type]) != null ? _a : [])
      g.beginPath(), line.forEach(([x, y], n) => n ? g.lineTo(x, y) : g.moveTo(x, y)), g.stroke();
    return cv;
  }
  function prThumb(s, kind) {
    let cv = h("canvas.pr-thumb", { width: 54, height: 24 }), lo = -72, hi = 12, P = (db) => (db - lo) / (hi - lo) * 54, Q = (db) => 24 - (db - lo) / (hi - lo) * 24, draw = () => {
      let g = cv.getContext("2d");
      g.fillStyle = "#16263a", g.fillRect(0, 0, 54, 24), g.strokeStyle = val(s, kind + ".on") ? "#ffe600" : "#e8eef2", g.lineWidth = 1.5, g.beginPath();
      for (let db = lo; db <= hi; db += 2) {
        let out = Math.max(lo, prXfer(s, kind, db));
        db === lo ? g.moveTo(P(db), Q(out)) : g.lineTo(P(db), Q(out));
      }
      g.stroke();
    };
    for (let k of ["on", "thr", kind === "comp" ? "ratio" : "depth"]) scope.bind(s, `${kind}.${k}`, draw);
    return cv;
  }
  function prPop(title, cls, ...kids) {
    let close = () => (tab.prPop = null, render());
    return h(
      "div.pr-pop",
      { onclick: (e) => e.target === e.currentTarget && close() },
      h("div.pr-popbox " + cls, {}, h("div.pr-poph", {}, h("span", {}, title), h("button.pr-x", { type: "button", title: "Close", onclick: close }, "X")), ...kids)
    );
  }
  function prLibPop(lib) {
    var _a;
    let [name, factory] = lib;
    (_a = tab.prLibTab) != null || (tab.prLibTab = "factory");
    let items = tab.prLibTab === "factory" ? factory : [], sel = items.includes(tab.prLibSel) ? tab.prLibSel : null, pickTab = (id) => () => (tab.prLibTab = id, render()), act = (label) => ni(h("button.sqb.pr-libact", { type: "button" }, label));
    return prPop(
      name + " Library",
      "pr-lib",
      h("div.pr-libname", {}, h("span", {}, "Name:"), ni(h("div.vbtn.pr-libfield", {}, sel != null ? sel : ""))),
      h(
        "div.pr-libbody",
        {},
        h("div.pr-liblist", {}, ...items.map((it) => h("button.pr-libitem" + (it === sel ? ".on" : ""), { type: "button", onclick: () => (tab.prLibSel = it, render()) }, it))),
        h(
          "div.pr-libside",
          {},
          h("div.pr-libtabs", {}, h("button.stab" + (tab.prLibTab === "factory" ? ".active" : ""), { type: "button", onclick: pickTab("factory") }, "Factory"), h("button.stab" + (tab.prLibTab === "user" ? ".active" : ""), { type: "button", onclick: pickTab("user") }, "User")),
          act("Recall"),
          act("Store New"),
          act("Overwrite"),
          act("Delete")
        )
      )
    );
  }
  function prNamePop(s) {
    var _a, _b;
    ((_a = tab.prKb) == null ? void 0 : _a.s) !== s && (tab.prKb = { s, text: (_b = S.names[s]) != null ? _b : "", caps: !1, num: !1, col: !1 });
    let st = tab.prKb, close = () => (tab.prPop = null, tab.prKb = null, render()), input = h("input.pr-kbname", { maxlength: 6, value: st.text, style: tint(s), oninput: (e) => st.text = e.target.value }), apply2 = () => (send({ t: "name", s, v: st.text }), close());
    input.addEventListener("keydown", (e) => e.key === "Enter" && apply2());
    let type = (c) => () => {
      st.text = c === "\b" ? st.text.slice(0, -1) : (st.text + c).slice(0, 6), input.value = st.text;
    }, key3 = (c) => h("button.pr-key", { type: "button", onclick: type(st.caps ? c.toUpperCase() : c) }, st.caps ? c.toUpperCase() : c), flip = (k) => () => (st[k] = !st[k], render()), rows = [st.num ? "1234567890" : "qwertyuiop", "asdfghjkl", "zxcvbnm"].map((r) => [...r].map(key3)), swatches = Object.entries(PALETTE).map(([name, rgb]) => h("button.swatch", { type: "button", title: name, style: { background: rgb != null ? rgb : "#16181b" }, onclick: () => send({ t: "color", s, v: rgb }) }));
    return prPop(
      "Enter Channel name:",
      "pr-kb",
      input,
      h("div.pr-krow", {}, ...rows[0]),
      h("div.pr-krow", {}, ...rows[1]),
      h("div.pr-krow", {}, h("button.pr-key.wide" + (st.caps ? ".on" : ""), { type: "button", title: "Shift", onclick: flip("caps") }, "^"), ...rows[2], h("button.pr-key.wide", { type: "button", title: "Backspace", onclick: type("\b") }, "<")),
      st.col ? h("div.pr-krow", {}, ...swatches) : null,
      h(
        "div.pr-krow",
        {},
        h("button.pr-key.fn", { type: "button", onclick: close }, "Cancel"),
        h("button.pr-key.wide" + (st.num ? ".on" : ""), { type: "button", onclick: flip("num") }, "123"),
        h("button.pr-key.space", { type: "button", onclick: type(" ") }, "\u2423"),
        h("button.pr-key.wide.pr-colkey" + (st.col ? ".on" : ""), { type: "button", title: "Choose channel colour", onclick: flip("col") }),
        h("button.pr-key.fn", { type: "button", onclick: apply2 }, "Apply")
      )
    );
  }
  function prSource(s) {
    var _a;
    let m = sourceOf(s).match(/^(.*?)\s*([\d/]+)$/), src = m && (_a = PR_SRC_CODE[m[1]]) != null ? _a : "none";
    return { src, num: m && src !== "none" ? m[2] : "", socket: m && parseInt(m[2], 10) || 1 };
  }
  function prPreamp(s) {
    var _a;
    let mix = !prIsIn(s), stereo2 = S.strips[s].kind === "st", cur = prSource(s), pend = ((_a = tab.prSrc) == null ? void 0 : _a.s) === s ? tab.prSrc : null, shown = pend != null ? pend : cur;
    scope.on("patch", () => ui.page === "processing" && render());
    let stage = (socket2) => (tab.prSrc = { s, src: shown.src, socket: Math.max(1, Math.min(128, socket2)) }, render()), sock = prBox(shown.src === "none" ? "" : pend ? String(pend.socket) : cur.num, "pr-sock" + (pend ? " pend" : ""));
    shown.src !== "none" && (sock.addEventListener("wheel", (e) => (e.preventDefault(), stage(shown.socket + (e.deltaY < 0 ? 1 : -1))), { passive: !1 }), sock.addEventListener("pointerdown", (e) => {
      let y0 = e.clientY;
      sock.setPointerCapture(e.pointerId), sock.addEventListener("pointerup", (ev) => Math.abs(ev.clientY - y0) > 6 && stage(shown.socket + Math.round((y0 - ev.clientY) / 12)), { once: !0 });
    }), sock.title = "Scroll or drag to change the socket, then Apply");
    let apply2 = () => {
      send({ t: "patchIn", src: pend.src, socket: pend.socket, s }), fire("toast", "Input patch sent"), tab.prSrc = null, render();
    }, srcSel = panel("Source Select", "pr-srcsel", h(
      "div.row.pr-nowrap",
      {},
      prBox(prSrcLabel(shown.src), "pr-type" + (pend ? " pend" : ""), () => (tab.prPop = "src", render())),
      sock
    )), okBox = h(
      "div.pnl.pr-confirm",
      {},
      h("button.sqb" + (pend ? ".go" : ".off"), { type: "button", onclick: () => pend && apply2() }, "Apply"),
      h("button.sqb" + (pend ? "" : ".off"), { type: "button", onclick: () => pend && (tab.prSrc = null, render()) }, "Cancel")
    ), noPre = mix || !["local", "slink"].includes(cur.src) || !has(s, "gain"), hold = (el) => h("div.inkey", {}, h("span", {}, "(Hold)"), el), socket = panel("Socket Preamp", "pr-socket", h(
      "div.row.spread" + (noPre ? ".pr-dim" : ""),
      {},
      ...mix ? [ni(hold(h("span.sqb.red", {}, "48V"))), ni(h("span.sqb", {}, "Pad")), ni(prStatic("Gain", ""))] : [hold(tile(s, "phantom", "48V", "red")), tile(s, "pad", "Pad"), tile(s, "gain", "Gain")]
    )), image = stereo2 ? panel("Stereo Image", "pr-sub", h("span.pr-lbl", {}, "Mode"), ni(prBox("L / R")), ni(prStatic("Width", "Stereo"))) : null, delay = has(s, "delay.time") ? panel("Delay", "pr-sub", prDelayTile(s), inKey(s, "delay.on")) : null, trim = mix && !has(s, "trim") ? panel("Trim", "pr-sub", ni(h("div.inkey", {}, h("span", {}, "Polarity"), h("span.sqb.pr-blank"))), ni(prStatic("Trim", "0.0 dB"))) : panel("Trim", "pr-sub", h("div.inkey", {}, h("span", {}, "Polarity"), tile(s, "polarity", "", "pr-blank")), tile(s, "trim", "Trim")), model = mix ? h("div.pnl.pr-model", {}, h("p", {}, "Mix External Input"), h("p", {}, "Add signal from a single", h("br"), "mono or stereo input source", h("br"), "to the mix at unity gain")) : h("div.pnl.pr-model", {}, ni(h("p", {}, "Press Library to load", h("br"), "Preamp Model")));
    return h(
      "div.proc.pr-pre",
      {},
      h(
        "div.pr-prel",
        {},
        h("div.pr-prerow", {}, srcSel, okBox),
        h(
          "div.pr-prerow.grow",
          {},
          h("div.col.grow", {}, socket, h("div.pr-prerow.grow.pr-end", {}, image, delay, trim)),
          h("div.pr-mcol", {}, prLevel(s), prScale(PR_LVL))
        )
      ),
      model
    );
  }
  function prSrcPop(s) {
    var _a;
    let cur = ((_a = tab.prSrc) == null ? void 0 : _a.s) === s ? tab.prSrc : prSource(s), choose = (id) => () => {
      tab.prSrc = { s, src: id, socket: cur.socket || 1 }, tab.prPop = null, render();
    };
    return prPop("Source Select", "pr-srcpop", ...PR_SRC.map(([id, label]) => {
      let live2 = id in { none: 1, local: 1, slink: 1, usb: 1, ioport: 1 }, el = h("button.pr-libitem" + (id === cur.src ? ".on" : ""), { type: "button", onclick: live2 ? choose(id) : null }, label);
      return live2 ? el : ni(el);
    }));
  }
  function prFilter(s) {
    let slope = prRetext(tile(s, "hpf.slope", "", "wide"), s, "hpf.slope", (v) => {
      var _a;
      return ((_a = S.meta.hpfSlopes[v]) != null ? _a : "?") + "dB Butterworth";
    });
    return h(
      "div.proc",
      {},
      freqGraph(s, 648, 206, { top: 3, bottom: -24, dbs: [0, -6, -12, -20] }),
      h("div.row.ctl.pr-filter", {}, h("span.grow"), panel("Freq", "", tile(s, "hpf.freq", "")), h("span.grow"), panel("Slope", "", slope), h("span.grow"), h("span.grow"), inKey(s, "hpf.on"))
    );
  }
  function prDyn(s, kind) {
    let comp = kind === "comp", type, freq, fin;
    if (comp) {
      let order = S.meta.scFilterOrder, dots = order.map(() => h("i")), name = h("span"), pic = h("span.pr-scpic");
      type = h("button.pr-sctype", { type: "button", onclick: () => setParam(s, "comp.sc.type", order[(order.indexOf(valOr(s, "comp.sc.type")) + 1) % order.length]) }, name, pic, h("div.pr-dots", {}, ...dots)), scope.bind(s, "comp.sc.type", (v) => {
        var _a;
        let code = v != null ? v : pmeta(s, "comp.sc.type").def;
        name.textContent = fmt(s, "comp.sc.type", code), pic.replaceChildren(prIcon(((_a = S.meta.scFilters[code]) != null ? _a : "HPF").toLowerCase())), dots.forEach((d, n) => d.classList.toggle("on", order[n] === code));
      }), freq = tile(s, "comp.sc.freq", ""), fin = h("div.inkey", {}, h("span", {}, "Filter In"), tile(s, "comp.sc.on", "", "round"));
    } else
      type = ni(h("div.pr-sctype", {}, h("span", {}, "HPF"), h("span.pr-scpic", {}, prIcon("hpf")), h("div.pr-dots", {}, h("i.on"), h("i"), h("i")))), freq = ni(prStatic("", "50.0Hz")), fin = ni(prRound("Filter In"));
    let side = panel("Side Chain", "pr-sc", ni(prBox("Self Keyed", "pr-key2")), type, freq, fin), top, right;
    if (comp) {
      let rms = h("button.pr-det", { type: "button", title: "Compressor mode", onclick: () => toggle(s, "comp.rms") }, h("span", {}, "RMS"), h("span", {}, "Peak"));
      scope.bind(s, "comp.rms", (v) => (rms.firstChild.classList.toggle("on", v !== !1), rms.lastChild.classList.toggle("on", v === !1))), top = [rms, tile(s, "comp.attack", "Attack"), tile(s, "comp.release", "Release")], right = [h("div.inkey", {}, h("span", {}, "Soft Knee"), tile(s, "comp.knee", "", "pr-blank")), tile(s, "comp.ratio", "Ratio"), tile(s, "comp.thr", "Threshold"), tile(s, "comp.gain", "Gain")];
    } else
      top = [tile(s, "gate.attack", "Attack"), tile(s, "gate.hold", "Hold"), tile(s, "gate.release", "Release")], right = [tile(s, "gate.thr", "Threshold"), tile(s, "gate.depth", "Depth")];
    let main = h(
      "div.pnl.pr-dynmain",
      {},
      h(
        "div.pr-dyncol",
        {},
        h("div.pr-dyntop", {}, ...top),
        h("div.pr-gcell", {}, prScale(PR_DB), ni(h("div.pr-meter", { title: "Side chain input level" }, h("i"))), dynGraph(s, kind, 300, 184), prGr(s, kind), h("div.pr-grlbl", {}, h("span", {}, "0"), h("span", {}, "-30")), prLevel(s, -72), prScale(PR_DB))
      ),
      h("div.pr-dynright", {}, ...right)
    ), par = comp ? h("div.pnl.pr-par", {}, tile(s, "comp.par.on", "Parallel Path", "pr-parbtn"), h("div.row.pr-nowrap", {}, tile(s, "comp.par.dry", "Dry"), tile(s, "comp.par.wet", "Wet"))) : null;
    return h(
      "div.proc.pr-dyn",
      {},
      h("div.pr-dynrow.grow", {}, side, main),
      h("div.pr-dynrow.pr-dynbot", {}, par, h("div.pnl.pr-histop.grow", {}, prHisto(s, kind)), h("div.pnl.pr-inp", {}, inKey(s, kind + ".on")))
    );
  }
  function prInsert(s) {
    let st = S.strips[s], ip = st.kind === "ip", stereo2 = st.kind === "st", cell = (below) => h("div.pr-icell", {}, h("small", {}, ""), h("div.row.pr-nowrap", {}, ni(prBox("Unassigned", "pr-type")), ni(prBox("", "pr-sock"))), h("small", {}, below)), send_ = stereo2 ? [cell(""), cell("")] : [cell(ip ? `Ip Insert Send, ${st.index}` : "")];
    return h(
      "div.proc.pr-ins",
      {},
      h(
        "div.pr-dynrow.grow",
        {},
        h("div.col.grow", {}, panel("Send", "pr-isend grow", h("div.pr-icells", {}, ...send_)), panel("Return", "pr-isend grow", h("div.pr-icells", {}, cell(ip ? `Insert RTN for Ip ${st.index}` : "")))),
        h("div.pnl.pr-istat")
      ),
      h(
        "div.pnl.pr-ibot",
        {},
        h(
          "div.pr-ibotl",
          {},
          h("div.row.pr-nowrap", {}, h("span", {}, "Operating Level:"), ni(prBox("Digital", "pr-type"))),
          h("div.row.pr-nowrap.pr-ibtns", {}, ni(h("button.sqb", { type: "button" }, "Unassign")), ni(h("button.sqb.off", { type: "button" }, "Apply")), ni(h("button.sqb.off", { type: "button" }, "Cancel")))
        ),
        inKey(s, "insert.on")
      )
    );
  }
  function prRta(peq) {
    var _a;
    let dial = (label, lo, hi, extra = null, k = null) => {
      let knob2 = h("i.pr-knob"), el = h("div.pr-rdial", {}, h("span", {}, label), knob2, h("div.pr-lohi", {}, h("small", {}, lo), h("small", {}, hi)), extra), meta = k && pmeta("sys", k);
      if (!meta) return ni(el);
      scope.bind("sys", k, (v) => knob2.style.transform = `rotate(${(toPos(meta, v != null ? v : meta.def) - 0.5) * 270}deg)`);
      let y0 = 0, p0 = 0, move = (e) => setParam("sys", k, fromPos(meta, Math.max(0, Math.min(1, p0 + (y0 - e.clientY) / 120))));
      return knob2.style.touchAction = "none", knob2.onpointerdown = (e) => (knob2.setPointerCapture(e.pointerId), y0 = e.clientY, p0 = toPos(meta, valOr("sys", k)), knob2.onpointermove = move), knob2.onpointerup = knob2.onpointercancel = () => knob2.onpointermove = null, el;
    }, sw2 = (...opts) => h("div.pr-sw", {}, h("i"), h("div.pr-lohi", {}, ...opts.map((t) => h("small", {}, t)))), mode = () => {
      if (!pmeta("sys", "rta.mode")) return sw2("Max", "Off", "Peak");
      let bar2 = h("i"), el = h("div.pr-sw", { title: "Tap to change", onclick: () => {
        var _a2;
        return setParam("sys", "rta.mode", (((_a2 = valOr("sys", "rta.mode")) != null ? _a2 : 0) + 1) % 3);
      } }, bar2, h("div.pr-lohi", {}, ...["Max", "Off", "Peak"].map((t) => h("small", {}, t))));
      return scope.bind("sys", "rta.mode", (v) => {
        let a = (v != null ? v : 2) * 100 / 3;
        bar2.style.background = `linear-gradient(90deg, #0c1826 ${a}%, #fff ${a}%, #fff ${a + 33.4}%, #0c1826 ${a + 33.4}%)`;
      }), el;
    }, lf = () => {
      let el = h("button.sqb.pr-lf", { type: "button" }, "LF", h("br"), "Damping");
      return pmeta("sys", "rta.lf") ? (el.onclick = () => toggle("sys", "rta.lf"), scope.bind("sys", "rta.lf", (v) => el.classList.toggle("on", !!v)), el) : ni(el);
    };
    return h(
      "div.pnl.pr-rta.grow",
      {},
      h("div.pr-rtah", {}, "RTA SETTINGS"),
      dial("Average", "Slow", "Fast", peq ? ni(sw2("Bar", "Line")) : null, "rta.avg"),
      dial("Max / Peak", "Slow", "Fast", mode(), "rta.peak"),
      h("div.col", {}, dial("Trim", "Lo", "Hi", null, "rta.trim"), peq ? dial("Opacity", "Lo", "Hi") : null),
      lf(),
      h("div.pr-rsrc", {}, h("span", {}, "Source"), (_a = cycleBtn("sys", "rta.source", [1, 2], "vsel pr-rsel")) != null ? _a : ni(prBox("Selected Channel", "pr-type")), ni(h("button.sqb.on", { type: "button" }, "Follow This Device"))),
      h("div.pr-rsrc", {}, h("span", {}, "RTA"), ni(h("button.sqb.on", { type: "button" }, "On")))
    );
  }
  function prGeq(s) {
    var _a;
    let band = (f, i) => {
      let k = "geq." + (i + 1), knob2 = h("b"), slot2 = h("div.pr-gslot", {}, knob2), el = h("div.pr-gf", {}, slot2, h("span", {}, f));
      if (!has(s, k)) return ni(el);
      scope.bind(s, k, (v) => (knob2.style.top = 100 - ((v != null ? v : 0) + 12) / 24 * 100 + "%", el.title = `${f} Hz: ${fmt(s, k, v)}`));
      let move = (e) => {
        let r = slot2.getBoundingClientRect();
        setParam(s, k, Math.max(-12, Math.min(12, Math.round(((r.bottom - e.clientY) / r.height * 24 - 12) * 2) / 2)));
      };
      return el.style.touchAction = "none", el.onpointerdown = (e) => (el.setPointerCapture(e.pointerId), move(e), el.onpointermove = move), el.onpointerup = el.onpointercancel = () => el.onpointermove = null, el.ondblclick = () => setParam(s, k, 0), el;
    };
    return h(
      "div.proc.pr-geq",
      {},
      h(
        "div.pnl.pr-geqmain.grow",
        {},
        h("div.pr-geqh", {}, "Constant-Q"),
        h(
          "div.pr-geqb",
          {},
          prScale(["+12", "+6", "0", "-6", "-12"], "pr-geqscale"),
          h("div.pr-gbands", {}, ...PR_GEQ.map(band)),
          h("div.pr-mcol", {}, prLevel(s), prScale(PR_LVL))
        )
      ),
      h("div.pr-dynrow.pr-geqbot", {}, prRta(!1), h("div.pnl.pr-inp", {}, (_a = inKey(s, "geq.on")) != null ? _a : ni(prRound("In"))))
    );
  }
  function prPeq(s) {
    let MODES = { lf: [[6, "loshelf"], [0, "bell"], [11, "hpf"]], hf: [[7, "hishelf"], [0, "bell"], [10, "lpf"]] }, modes = (b) => {
      let k = `peq.${b}.shape`;
      if (!MODES[b] || !has(s, k)) return null;
      let btns = MODES[b].map(([code, icon]) => {
        var _a;
        return [code, h("button.pr-shape", { type: "button", title: (_a = S.meta.peqShapes[code]) != null ? _a : "", onclick: (e) => (e.stopPropagation(), setUi("band", b), setParam(s, k, code)) }, prIcon(icon))];
      });
      return scope.bind(s, k, (v) => btns.forEach(([code, el]) => el.classList.toggle("on", (v != null ? v : pmeta(s, k).def) === code))), h("div.pr-shapes", {}, ...btns.map(([, el]) => el));
    }, band = (b) => {
      let width = prRetext(tile(s, `peq.${b}.width`, ""), s, `peq.${b}.width`, (v) => {
        var _a, _b;
        return (_b = (_a = S.meta.peqWidths[v]) == null ? void 0 : _a[0]) != null ? _b : "?";
      }), el = h(
        "div.band.pr-band" + (b === ui.band ? ".active" : ""),
        { onclick: () => setUi("band", b) },
        h("h4", {}, b.toUpperCase()),
        h("div.pr-bandb", {}, b === "lf" ? modes(b) : null, h("div.pr-btiles", {}, width, tile(s, `peq.${b}.freq`, ""), tile(s, `peq.${b}.gain`, "")), b === "hf" ? modes(b) : null)
      );
      return el.style.setProperty("--bc", BAND_COLORS[b]), el;
    };
    scope.on("ui:band", () => tab.processing === "peq" && ui.page === "processing" && render());
    let flip = () => (tab.prRta = !tab.prRta, render());
    return h(
      "div.proc.pr-peq",
      {},
      h("div.pr-dynrow", {}, freqGraph(s, 606, 166, { top: 15, bottom: -15, dbs: [12, 6, 0, -6, -12], bands: !0 }), h("div.pr-mcol", {}, prLevel(s), prScale(PR_LVL))),
      h(
        "div.pr-dynrow.grow",
        {},
        tab.prRta ? prRta(!0) : h("div.bands", {}, ...["lf", "lm", "hm", "hf"].map(band)),
        h("div.pr-peqr", {}, h("button.sqb.pr-rtabtn", { type: "button", title: tab.prRta ? "Return to the PEQ settings" : "RTA settings", onclick: flip }, tab.prRta ? "PEQ" : "RTA"), inKey(s, "peq.on"))
      )
    );
  }
  function chanCol2(s, active, onPick) {
    var _a;
    let pick = (id) => (e) => (e.stopPropagation(), onPick(id)), st = S.strips[s], kind = st.kind, blk = (id, onKey, ...kids2) => {
      let el = h("div.cblk.pr-blk" + (active === id ? ".active" : ""), { onclick: pick(id) }, ...kids2);
      return onKey && has(s, onKey) && scope.bind(s, onKey, (v) => el.classList.toggle("in", !!v)), el;
    }, gap = () => h("div.pr-gap"), kids = [h("div.cname", { style: tint(s), title: "Touch to rename and change colour", onclick: pick("name") }, (_a = S.names[s]) != null ? _a : s)];
    if (kind === "dca") {
      let bit = 1 << st.index - 1, members = Object.keys(S.groups).filter((id) => {
        var _a2;
        return ((_a2 = S.groups[id]) == null ? void 0 : _a2[0]) & bit && S.strips[id];
      });
      kids.push(h("div.pr-members", {}, ...members.slice(0, 28).map((id) => {
        var _a2;
        return h("span", {}, (_a2 = S.names[id]) != null ? _a2 : id);
      }), members.length > 28 ? h("span", {}, "...") : null));
    } else if (prIsIn(s)) {
      let knob2 = h("i.cknob");
      scope.bind(s, "gain", (v) => knob2.style.transform = `rotate(${toPos(pmeta(s, "gain"), v != null ? v : 0) * 270 - 135}deg)`);
      let v48 = h("em.pr-48", {}, "48V");
      scope.bind(s, "phantom", (v) => v48.classList.toggle("on", !!v)), kids.push(h(
        "div.cpre" + (active === "preamp" ? ".active" : ""),
        { onclick: pick("preamp") },
        h("small", {}, sourceOf(s) || "Unassigned"),
        h("div", {}, knob2, live(s, "gain", (v) => v === null ? "--" : Math.round(v)), h("small", {}, "dB"), prLevel(s)),
        v48
      )), kids.push(blk("hpf", "hpf.on", h("span", {}, "HPF"), live(s, "hpf.freq", (v) => fmt(s, "hpf.freq", v).replace(" ", "")))), kids.push(blk("gate", "gate.on", h("div.pr-trow", {}, prThumb(s, "gate"), prGr(s, "gate"))));
    } else prIsMix(s) ? kids.push(h("div.cpre.pr-ext" + (active === "preamp" ? ".active" : ""), { onclick: pick("preamp") }, h("small", {}, "Mix Ext In"), ni(h("small", {}, "Unassigned"))), gap(), gap()) : kind === "fxr" && kids.push(h("div.cpre.pr-ext"), gap(), gap(), gap());
    if (prIsIn(s) || prIsMix(s)) {
      let led2 = h("i.pr-led");
      scope.bind(s, "insert.on", (v) => led2.classList.toggle("on", !!v)), kids.push(blk("insert", "insert.on", h("div.pr-trow", {}, "Insert", led2)));
    }
    if (prIsMix(s) && kids.push(blk("geq", null, h("span", {}, "GEQ"), h("i.pr-geqicon"))), (prIsIn(s) || prIsMix(s) || kind === "fxr") && kids.push(blk("peq", "peq.on", h("span", {}, "PEQ"), h("i.eqicon"))), (prIsIn(s) || prIsMix(s)) && kids.push(blk("comp", "comp.on", h("div.pr-trow", {}, h("div.pr-cthumb", {}, prThumb(s, "comp"), live(s, "comp.rms", (v) => v === !1 ? "Peak" : "RMS")), prGr(s, "comp")))), ["ip", "st", "fxr"].includes(kind) && has(s, "pan")) {
      let dot = h("i");
      scope.bind(s, "pan", (v) => dot.style.left = ((v != null ? v : 0) + 100) / 2 + "%"), kids.push(h("div.cpan", {}, h("span", {}, kind === "ip" ? "Pan" : "Bal"), h("div.panarc", {}, dot), h("small", {}, "MainLR")));
    }
    return h("div.chancol.pr-col" + (active === "sel" ? ".pr-sel" : ""), { onclick: pick("sel") }, ...kids);
  }
  function procBlocks(s) {
    var _a, _b;
    return (_a = BLOCKS.geq) != null || (BLOCKS.geq = "GEQ"), prIsIn(s) ? ["preamp", "hpf", "gate", "insert", "peq", "comp"] : prIsMix(s) ? ["preamp", "insert", "geq", "peq", "comp"] : ((_b = S.strips[s]) == null ? void 0 : _b.kind) === "fxr" ? ["peq"] : [];
  }
  function pageProcessing() {
    var _a;
    let s = ui.sel, blocks = procBlocks(s), bankView = tab.procView === "bank" || !blocks.length;
    !bankView && !blocks.includes(tab.processing) && (tab.processing = blocks[0]);
    let view = bankView ? "bank" : tab.processing, lib = prLibFor(s, view);
    scope.on("library", () => (tab.prPop = tab.prPop === "lib" ? null : lib ? "lib" : null, render())), tab.prPop === "lib" && !lib && (tab.prPop = null), tab.prPop === "src" && view !== "preamp" && (tab.prPop = null);
    let pop = tab.prPop === "lib" ? prLibPop(lib) : tab.prPop === "name" ? prNamePop(s) : tab.prPop === "src" ? prSrcPop(s) : null, libKey = lib ? h("button.pr-libkey", { type: "button", title: "Library", onclick: () => (tab.prPop = "lib", render()) }, "Library") : null, select = (id) => ui.sel === id ? render() : setUi("sel", id);
    if (bankView) {
      let layer = (_a = layers()[ui.layer]) != null ? _a : [], bank = h("div.bank.pr-bank", { onscroll: () => tab.prBankX = bank.scrollLeft }, ...layer.map((id) => id && S.strips[id] ? chanCol2(id, id === s ? "sel" : "", (what) => {
        what === "name" ? tab.prPop = "name" : what !== "sel" && procBlocks(id).includes(what) && (tab.processing = what, tab.procView = "single"), select(id);
      }) : h("div.chancol.empty"))), at = layer.indexOf(s), key3 = ui.layer + "|" + s;
      return requestAnimationFrame(() => {
        var _a2;
        let col2 = bank.children[at], x = (_a2 = tab.prBankX) != null ? _a2 : 0;
        col2 && tab.prBankKey !== key3 && (col2.offsetLeft < x || col2.offsetLeft + col2.offsetWidth > x + bank.clientWidth) && (x = at < 8 ? 0 : bank.scrollWidth), tab.prBankKey = key3, bank.scrollLeft = x;
      }), [h("div.single.pr-root", {}, bank, libKey, pop)];
    }
    let col = chanCol2(s, tab.processing, (what) => {
      what === "name" ? tab.prPop = "name" : what === tab.processing ? tab.procView = "bank" : blocks.includes(what) && (tab.processing = what), render();
    });
    tab.processing !== "peq" && (tab.prRta = !1);
    let main = { preamp: prPreamp, hpf: prFilter, gate: (x) => prDyn(x, "gate"), insert: prInsert, geq: prGeq, peq: prPeq, comp: (x) => prDyn(x, "comp") }[tab.processing](s);
    return [h("div.single.pr-root", {}, col, main, libKey, pop)];
  }
  function render() {
    !S.meta || !body || (scope.dispose(), scope = new Scope(), S.strips[ui.sel] || (ui.sel = "ip1"), body.className = "scr-body page-" + ui.page, body.replaceChildren(...PAGES2[ui.page]().flat().filter(Boolean)), retitle());
  }
  function buildScreen(host) {
    let tSel = h("div.t-sel"), tPage = h("div.t-page"), tCur = h("div.t-scene"), tNext = h("div.t-scene"), tConn = h("div.t-conn"), tMix = h("div.t-mix");
    body = h("div.scr-body"), toastEl = h("div.toast"), host.append(h("div.titlebar", {}, tSel, tPage, tCur, tNext, tConn, tMix), body, toastEl);
    let two = (el, a, b) => el.replaceChildren(h("small", {}, a), h("b", {}, b)), title = () => {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i;
      if (!S.meta) return;
      let single = ui.page === "processing" && tab.procView === "single" && procBlocks(ui.sel).length, chan = ui.page === "processing" || ui.page === "routing";
      two(tSel, chan && (_b = KIND_LABEL[(_a = S.strips[ui.sel]) == null ? void 0 : _a.kind]) != null ? _b : "", chan ? (_c = S.names[ui.sel]) != null ? _c : ui.sel : ""), Object.assign(tSel.style, chan ? tint(ui.sel) : { background: "#e9e4cb", color: "#333" });
      let SUB = { routing: routingTitle, meters: metersTitle, utility: utilityTitle, io: ioTitle };
      tPage.textContent = single ? BLOCKS[tab.processing] : ((_d = SUB[ui.page]) == null ? void 0 : _d.call(SUB)) || TITLES4[ui.page];
      let cur = S.sceneCurrent, nxt = S.sceneSelected;
      two(tCur, "Current:", cur ? (_e = S.scenes[cur - 1]) != null ? _e : `Scene ${cur}` : "No Scene"), two(tNext, "Next:", nxt ? (_f = S.scenes[nxt - 1]) != null ? _f : `Scene ${nxt}` : "--"), tConn.textContent = S.conn.mode === "dummy" ? "DUMMY" : S.conn.mode === "desk" ? S.conn.host : "OFFLINE", tConn.className = "t-conn " + S.conn.status;
      let mixId = ui.mix === "lr" ? "lr" : ui.mix.startsWith("mix") ? ui.mix : "fxs" + ui.mix.slice(2);
      two(tMix, (_h = KIND_LABEL[(_g = S.strips[mixId]) == null ? void 0 : _g.kind]) != null ? _h : "", ui.mix === "lr" && S.names.lr === "LR" ? "MainLR" : (_i = S.names[mixId]) != null ? _i : mixId), Object.assign(tMix.style, tint(mixId));
    };
    retitle = title;
    for (let t of ["hello", "snap", "ui", "name", "scenes", "conn", "cfg"]) on(t, title);
    for (let t of ["hello", "snap", "ui:page"]) on(t, render);
    on("ui:sel", () => ["processing", "routing"].includes(ui.page) && render()), on("ui:layer", () => ui.page === "processing" && tab.procView === "bank" && render()), on("cfg", () => ui.page === "processing" && tab.procView === "bank" && render()), on("conn", () => ui.page === "meters" && render()), on("library", () => ui.page === "fx" && openFxLibrary()), on("pagehome", (id) => {
      id === "routing" ? routingHome() : id === "processing" && tab.procView !== "bank" && (tab.procView = "bank", render());
    });
    let timer = 0;
    on("toast", (text) => {
      toastEl.textContent = text, toastEl.classList.add("show"), clearTimeout(timer), timer = setTimeout(() => toastEl.classList.remove("show"), 2500);
    }), on("link", (up) => !up && fire("toast", "Lost the link to the sqsurface server, retrying")), on("snap", () => {
      S.conn.mode === "off" && ui.page !== "setup" && (tab.setup = "connection", setUi("page", "setup"));
    });
  }
  var TITLES4, BLOCKS, KIND_LABEL, BAND_COLORS, scope, body, toastEl, retitle, tab, note, btn, ink, tint, panel, sideTabs, topTabs, inKey, FS, FREQ_LINES, FREQ_LABELS, sourceOf, PR_MIX, PR_DB, PR_LVL, PR_GEQ, PR_SRC, PR_SRC_CODE, PR_LIB, prIsMix, prIsIn, prBox, prStatic, prDelayTile, prRound, prScale, prLevel, prSrcLabel, PAGES2, init_screen = __esm({
    "screen.js"() {
      init_core();
      init_pages_routing();
      init_pages_meters();
      init_pages_fx();
      init_pages_scenes();
      init_pages_setup();
      init_pages_utility();
      init_pages_io();
      TITLES4 = { processing: "Processing", routing: "Routing", meters: "Meters", fx: "FX", scenes: "Scene Manager", setup: "Setup", utility: "Utility", io: "I/O" }, BLOCKS = { preamp: "Preamp", hpf: "Filter", gate: "Gate", insert: "Insert", peq: "PEQ", comp: "Compressor" }, KIND_LABEL = { ip: "Ip", st: "St", fxr: "FX Ret", grp: "Grp", mix: "Aux", lr: "Main", fxs: "FX Snd", mtx: "Mtx", dca: "DCA", mg: "MGrp" }, BAND_COLORS = { lf: "#e04fd0", lm: "#35c6d8", hm: "#2b7de0", hf: "#e03a2e" }, scope = new Scope(), retitle = () => {
      }, tab = { processing: "preamp", procView: "single", setup: "connection", audio: "pafl", surf: "strips", sceneSel: 1, meters: "in1", io: "outputs", fx: 1 }, note = (text) => h("p.note", {}, text);
      btn = (label, onclick, cls = "") => h("button.btn " + cls, { type: "button", onclick }, label), ink = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 140 ? "#1a1a1a" : "#fff", tint = (id) => ({ background: stripColor(id), color: ink(stripColor(id)) }), panel = (title, cls, ...kids) => h("div.pnl " + (cls || ""), {}, title ? h("div.pnl-h", {}, title) : null, h("div.pnl-b", {}, ...kids)), sideTabs = (key3, TABS2) => h("div.sidetabs", {}, ...TABS2.map(([id, label]) => h("button.stab" + (id === tab[key3] ? ".active" : ""), { type: "button", onclick: () => (tab[key3] = id, render()) }, label))), topTabs = (key3, TABS2) => h("div.tabs", {}, ...TABS2.map(([id, label]) => h("button.tab" + (id === tab[key3] ? ".active" : ""), { type: "button", onclick: () => (tab[key3] = id, render()) }, label)));
      inKey = (s, k) => has(s, k) ? h("div.inkey", {}, h("span", {}, "In"), tile(s, k, "", "round")) : null, FS = 96e3;
      FREQ_LINES = [20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1e3, 2e3, 3e3, 4e3, 5e3, 6e3, 7e3, 8e3, 9e3, 1e4, 2e4], FREQ_LABELS = { 50: "50", 100: "100", 200: "200", 500: "500", 1e3: "1k", 2e3: "2k", 5e3: "5k", 1e4: "10k" };
      sourceOf = (s) => {
        var _a, _b, _c;
        return (_c = (_b = (_a = S.patch) == null ? void 0 : _a.in) == null ? void 0 : _b[s]) != null ? _c : "";
      }, PR_MIX = ["grp", "mix", "lr", "mtx"], PR_DB = ["Pk", "+10", "0", "-10", "-20", "-30", "-40", "-50", "-60", "-72"], PR_LVL = ["Pk", "+10", "0", "-10", "-20", "-30", "-40"], PR_GEQ = ["31", "40", "50", "63", "80", "100", "125", "160", "200", "250", "315", "400", "500", "630", "800", "1k", "1k25", "1k6", "2k", "2k5", "3k15", "4k", "5k", "6k3", "8k", "10k", "12k5", "16k"], PR_SRC = [["none", "Unassigned"], ["local", "Local Socket"], ["slink", "SLink Socket"], ["usb", "USB Port"], ["ioport", "IO Port"], ["siggen", "Signal Generator"]], PR_SRC_CODE = { Local: "local", SLink: "slink", USB: "usb", "I/O Port": "ioport" }, PR_LIB = {
        preamp: ["Preamp Model", ["No Model", "Tube Stage"]],
        gate: ["Gate", []],
        geq: ["GEQ", ["Constant-Q", "Proportional-Q", "Hybrid GEQ", "Digi GEQ"]],
        peq: ["PEQ", []],
        comp: ["Compressor", ["Ducker Mode", "Opto", "16T", "16VU", "Peak Limiter 76", "Mighty", "OptTronik", "Bus"]]
      }, prIsMix = (s) => {
        var _a;
        return PR_MIX.includes((_a = S.strips[s]) == null ? void 0 : _a.kind);
      }, prIsIn = (s) => {
        var _a;
        return ["ip", "st"].includes((_a = S.strips[s]) == null ? void 0 : _a.kind);
      };
      prBox = (text, cls = "", onclick = null) => h("button.vbtn.pr-box " + cls, { type: "button", onclick }, text), prStatic = (label, text, cls = "") => h("div.tile.pr-static " + cls, {}, h("span", {}, label), h("div.vb", {}, h("b", {}, text), h("u", {}, h("i"))));
      prDelayTile = (s) => prRetext(tile(s, "delay.time", ""), s, "delay.time", (v) => val("sys", "surf.delayunits") === 3 ? Math.round(v * 96) + " S" : v.toFixed(2) + " ms", "surf.delayunits"), prRound = (label, cls = "") => h("div.inkey", {}, h("span", {}, label), h("span.sqb.round " + cls)), prScale = (labels, cls = "") => h("div.pr-scale " + cls, {}, ...labels.map((t) => h("span", {}, t)));
      prLevel = (s, lo = -40) => prMeter(() => {
        var _a;
        return (_a = S.meters.v) == null ? void 0 : _a[s];
      }, lo, 20);
      prSrcLabel = (src) => {
        var _a, _b;
        return (_b = (_a = PR_SRC.find(([id]) => id === src)) == null ? void 0 : _a[1]) != null ? _b : "Unassigned";
      };
      PAGES2 = { processing: pageProcessing, routing: pageRouting, meters: pageMeters, fx: pageFx, scenes: pageScenes, setup: pageSetup, utility: pageUtility, io: pageIo };
    }
  });

  // surface.js
  function dragY(el, { start, move, end, panX = !1 }) {
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      let wait = panX && e.pointerType === "touch";
      wait || e.preventDefault(), el.setPointerCapture(e.pointerId);
      let x0 = e.clientX, y0 = e.clientY, live2 = !1, ctx, begin = (ev) => (ctx = start(ev), ctx === !1 ? !1 : (y0 = ev.clientY, live2 = !0));
      if (!wait && !begin(e)) return;
      let stop = () => {
        el.removeEventListener("pointermove", mv), el.removeEventListener("pointerup", up), el.removeEventListener("pointercancel", up), live2 && (end == null || end(ctx));
      }, mv = (ev) => {
        if (ev.pointerId === e.pointerId) {
          if (!live2) {
            let dx = Math.abs(ev.clientX - x0), dy = Math.abs(ev.clientY - y0);
            if (dx > 10 && dx > dy) return stop();
            if (dy < 6) return;
            if (!begin(ev)) return stop();
          }
          move(y0 - ev.clientY, ev, ctx);
        }
      }, up = (ev) => ev.pointerId === e.pointerId && stop();
      el.addEventListener("pointermove", mv), el.addEventListener("pointerup", up), el.addEventListener("pointercancel", up);
    });
  }
  function rotary(label, { cls = "", readout = !0 } = {}) {
    let knob2 = h("div.knob", {}, h("div.knob-tick")), out = h("div.knob-val"), el = h("div.rotary " + cls, {}, label ? h("div.legend", {}, label) : null, knob2, readout ? out : null), scope2 = new Scope(), tgt = null, dragging = !1, paint = () => {
      let meta = tgt && pmeta(tgt.s, tgt.k);
      if (el.classList.toggle("disabled", !meta), !meta) {
        out.textContent = "";
        return;
      }
      let v = val(tgt.s, tgt.k);
      knob2.style.setProperty("--a", -135 + 270 * toPos(meta, v) + "deg"), knob2.classList.toggle("unknown", v === null), out.textContent = fmt(tgt.s, tgt.k);
    };
    return dragY(knob2, {
      start: () => !tgt || !has(tgt.s, tgt.k) ? !1 : (dragging = !0, toPos(pmeta(tgt.s, tgt.k), valOr(tgt.s, tgt.k))),
      move: (dy, ev, p0) => {
        let meta = pmeta(tgt.s, tgt.k);
        setParam(tgt.s, tgt.k, fromPos(meta, p0 + dy / (ev.shiftKey ? 800 : 200)));
      },
      end: () => dragging = !1
    }), knob2.addEventListener("wheel", (e) => {
      e.preventDefault(), tgt && nudge(tgt.s, tgt.k, e.deltaY < 0 ? 1 : -1);
    }, { passive: !1 }), el.retarget = (s, k) => {
      scope2.dispose(), scope2 = new Scope(), tgt = s && k ? { s, k } : null, tgt && has(s, k) && scope2.bind(s, k, () => dragging || paint()), paint(), el.title = tgt && has(s, k) ? `${pmeta(s, k).label}: drag up/down or scroll, Shift = fine` : "";
    }, el.retarget(null, null), el;
  }
  function key2(label, cls, onclick, title) {
    return h("button.key " + (cls || ""), { onclick, title, type: "button" }, h("span", {}, label));
  }
  function inKey2(key_, color = "#3ddc5a") {
    let el = key2("In", "k-in", () => {
      if (ui.armed) return blockAction(key_.split(".")[0]);
      has(ui.sel, key_) && toggle(ui.sel, key_);
    });
    return el.dataset.param = key_, el.dataset.color = color, el;
  }
  function blockAction(block, strip = ui.sel) {
    let prefixes = block === "all" ? CHANNEL_SCOPE : BLOCKS2[block], name = S.names[strip] || strip, what = block === "all" ? "processing" : block.toUpperCase();
    if (ui.armed === "copy")
      clipboard = { block, values: Object.fromEntries(keysOf(strip, prefixes).map((k) => [k, val(strip, k)])) }, fire("toast", `Copied ${what} from ${name}`);
    else if (ui.armed === "paste")
      if (!clipboard) fire("toast", "Nothing copied yet");
      else if (block !== "all" && clipboard.block !== block && clipboard.block !== "all") fire("toast", `Clipboard holds ${clipboard.block.toUpperCase()}, not ${what}`);
      else {
        let n = 0;
        for (let [k, v] of Object.entries(clipboard.values))
          v === null || !has(strip, k) || block !== "all" && !prefixes.some((p) => k.startsWith(p)) || (setParam(strip, k, v), n++);
        fire("toast", `Pasted ${n} parameters to ${name}`);
      }
    else if (ui.armed === "reset") {
      for (let k of keysOf(strip, prefixes)) setParam(strip, k, pmeta(strip, k).def);
      fire("toast", `Reset ${what} on ${name}`);
    }
    setUi("armed", null);
  }
  function softLabel(a) {
    var _a, _b, _c, _d;
    switch (a == null ? void 0 : a.type) {
      case "mg":
        return (_a = S.names["mg" + a.n]) != null ? _a : `MGrp ${a.n}`;
      // the name set on the desk, else MGrpN
      case "tap":
        return "Tap";
      case "fn":
        return a.label;
      case "mix":
        return (_b = S.names[a.s]) != null ? _b : a.s;
      case "scene":
        return `Scene ${a.n}`;
      case "go":
        return "Scene Go";
      case "next":
        return "Scene +";
      case "prev":
        return "Scene -";
      case "talk":
        return "Talk";
      case "mute":
        return `Mute ${(_c = S.names[a.s]) != null ? _c : a.s}`;
      case "pafl":
        return `PAFL ${(_d = S.names[a.s]) != null ? _d : a.s}`;
      default:
        return "";
    }
  }
  function softPress(a) {
    var _a, _b;
    let sel = (_b = (_a = S.sceneSelected) != null ? _a : S.sceneCurrent) != null ? _b : 1;
    switch (a == null ? void 0 : a.type) {
      case "mg":
        return toggle("mg" + a.n, "on");
      case "tap":
        return fire("toast", "Tap Tempo is not available over this protocol");
      case "fn":
        return fire("toast", `${a.label}: this soft key function only works on the desk itself`);
      case "mix":
        return setUi("mix", ui.mix === a.s ? "lr" : a.s);
      case "scene":
        return send({ t: "scene", op: "recall", n: a.n });
      case "go":
        return send({ t: "scene", op: "recall", n: sel });
      case "next":
        return send({ t: "scene", op: "select", n: Math.min(300, sel + 1) });
      case "prev":
        return send({ t: "scene", op: "select", n: Math.max(1, sel - 1) });
      case "talk":
        return send({ t: "talk", v: !S.talk });
      case "mute":
        return toggle(a.s, "mute");
      case "pafl":
        return toggle(a.s, "pafl");
    }
  }
  function paintSoft() {
    softScope.dispose(), softScope = new Scope(), softkeys().forEach((a, i) => {
      let el = softEls[i];
      el && (el.querySelector("em").textContent = softLabel(a), el.onclick = () => softPress(a), lit(el, !1), a.type === "mg" ? softScope.bind("mg" + a.n, "on", (v) => lit(el, v, "#ff3b30")) : a.type === "mix" ? (softScope.on("ui:mix", () => lit(el, ui.mix === a.s, "#3ddc5a")), lit(el, ui.mix === a.s, "#3ddc5a")) : a.type === "mute" ? softScope.bind(a.s, "mute", (v) => lit(el, v, "#ff3b30")) : a.type === "pafl" ? softScope.bind(a.s, "pafl", (v) => lit(el, v, "#ffd60a")) : a.type === "talk" ? (softScope.on("talk", () => lit(el, S.talk, "#3ddc5a")), lit(el, S.talk, "#3ddc5a")) : a.type === "scene" && (softScope.on("scenes", () => lit(el, S.sceneCurrent === a.n, "#3ddc5a")), lit(el, S.sceneCurrent === a.n, "#3ddc5a")));
    });
  }
  function softKey(i) {
    let el = h("button.key.k-soft", { type: "button", title: "SoftKey: follows the assignment on the desk" }, h("span", {}, `Soft ${i + 1}`), h("em"));
    return softEls[i] = el, el;
  }
  function chroma(db) {
    return db == null ? "" : db > 12 ? "#ff7a00" : db > 3 ? "#ffb000" : db > -20 ? "#2ecc40" : db > -40 ? "#19c8a6" : db > -50 ? "#2b6cff" : "";
  }
  function mainMeter() {
    let col = () => MAIN_SEGS.map(([, db]) => h("i.seg", { "data-db": db, class: "seg " + (db >= PK_DB ? "r" : db >= 3 ? "y" : "g") })), L = col(), R = col(), pafl = h("i.led.y"), el = h(
      "div.mainmeter",
      {},
      h("div.mm-cols", {}, h("div.mm-col", {}, h("b", {}, "L"), ...L), h("div.mm-labels", {}, h("b", {}, ""), ...MAIN_SEGS.map(([t]) => h("span", {}, t))), h("div.mm-col", {}, h("b", {}, "R"), ...R)),
      h("div.ledbox", {}, pafl, h("span", {}, "PAFL"))
    );
    return on("meters", () => {
      let src = ui.mix.startsWith("mix") ? ui.mix : "lr", db = S.meters.v[src];
      for (let col_ of [L, R]) for (let seg of col_) seg.classList.toggle("on", db !== void 0 && db >= +seg.dataset.db);
    }), setInterval(() => pafl.classList.toggle("on", Object.values(S.values).some((v) => v.pafl)), 300), el;
  }
  function fader(target) {
    let cap = h("div.fcap"), scale = h("div.fscale", {}, ...FADER_MARKS.map(([db, pos]) => h("span", { style: { bottom: pos * 100 + "%" } }, db <= -90 ? "\u221E" : String(Math.abs(db))))), track = h("div.ftrack", {}, h("div.fslot"), cap), bubble = h("div.fbubble");
    cap.append(bubble);
    let el = h("div.fader", {}, scale, track);
    if (!target)
      return el.classList.add("disabled"), cap.style.bottom = "0", el;
    let meta = pmeta(target.s, target.k), dragging = !1, paint = (v) => {
      var _a;
      cap.style.bottom = `calc(${toPos(meta, v) * 100}% * var(--travel))`, cap.classList.toggle("unknown", v === null), el.title = `${(_a = S.names[target.s]) != null ? _a : target.s} ${meta.label}: ${fmt(target.s, target.k, v)}`;
    };
    return stripScope.bind(target.s, target.k, (v) => dragging || paint(v)), dragY(el, {
      panX: !0,
      start: () => (dragging = !0, el.classList.add("dragging"), bubble.textContent = fmt(target.s, target.k, valOr(target.s, target.k)), toPos(meta, valOr(target.s, target.k))),
      move: (dy, ev, p0) => {
        let travel = track.getBoundingClientRect().height * 0.86, v = fromPos(meta, p0 + dy / (travel * (ev.shiftKey ? 4 : 1)));
        setParam(target.s, target.k, v), paint(v), bubble.textContent = fmt(target.s, target.k, v);
      },
      end: () => {
        dragging = !1, el.classList.remove("dragging");
      }
    }), el.addEventListener("wheel", (e) => {
      e.preventDefault(), nudge(target.s, target.k, e.deltaY < 0 ? 1 : -1);
    }, { passive: !1 }), el;
  }
  function stripColumn(id, { master = !1 } = {}) {
    let st = id && S.strips[id], el = h("div.strip" + (master ? ".master" : "")), lcd = h("div.lcd");
    if (!st)
      return el.append(master ? h("div.lcd.none") : h("div.lcd.blank"), h("div.keys"), h("div.strip-leds"), fader(null)), master && el.querySelector(".strip-leds").after(h("div.master-label", {}, "Master")), el;
    let l1 = h("b"), l2 = h("small");
    lcd.append(l1, l2);
    let target = master ? has(id, "level") ? { s: id, k: "level" } : null : faderTarget(id), paintLcd = () => {
      var _a, _b;
      let c = stripColor(id);
      lcd.style.setProperty("--c", c), l1.textContent = (_a = S.names[id]) != null ? _a : st.label;
      let sends = target && target.k !== "level";
      l2.textContent = ui.view && target ? fmt(target.s, target.k) : sends ? `> ${ui.chToAll ? S.names[ui.sel] : (_b = S.names[ui.mix]) != null ? _b : ui.mix.toUpperCase()}` : st.label;
    };
    stripScope.on("name", paintLcd), stripScope.on("cfg", paintLcd), stripScope.on("ui:view", paintLcd), target ? stripScope.bind(target.s, target.k, paintLcd) : paintLcd();
    let mute = key2("Mute", "k-mute", () => toggle(id, "mute")), sel = key2("Sel", "k-sel", () => ui.armed ? blockAction("all", id) : setUi("sel", id)), pafl = key2("PAFL", "k-pafl", () => toggle(id, "pafl"));
    if (has(id, "mute")) {
      let paintMute = () => {
        let [dca, mg] = S.groups[id] || [0, 0], held = !1;
        for (let n = 0; n < 8; n++) held = held || !!(dca >> n & 1 && val(`dca${n + 1}`, "mute")) || !!(mg >> n & 1 && val(`mg${n + 1}`, "on"));
        if (lit(mute, val(id, "mute"), "#ff3b30"), held && !mute.classList.contains("flash")) {
          let d = `-${Math.round(performance.now() % 1e3)}ms`;
          mute.style.animationDelay = d, mute.style.webkitAnimationDelay = d;
        }
        mute.classList.toggle("flash", held);
      };
      if (stripScope.bind(id, "mute", paintMute), !/^(dca|mg)/.test(id)) {
        for (let n = 1; n <= 8; n++) stripScope.bind(`dca${n}`, "mute", paintMute), stripScope.bind(`mg${n}`, "on", paintMute);
        stripScope.on("grp", (s) => s === id && paintMute()), stripScope.on("snap", paintMute);
      }
    }
    has(id, "pafl") ? stripScope.bind(id, "pafl", (v) => lit(pafl, v, "#ffd60a")) : pafl.disabled = !0;
    let paintSel = () => lit(sel, ui.sel === id, "#3ddc5a");
    stripScope.on("ui:sel", paintSel), paintSel();
    let pk = h("i.led.r"), sig = h("i.led.sig");
    return stripMeters.push({ id, pk, sig }), el.append(lcd, h("div.keys", {}, mute, sel, pafl), h("div.strip-leds", {}, h("span", {}, "Pk"), pk, sig)), master && el.append(h("div.master-label", {}, "Master")), el.append(fader(target)), el;
  }
  function buildStrips(host) {
    var _a, _b;
    stripScope.dispose(), stripScope = new Scope(), stripMeters.length = 0, host.replaceChildren();
    let ids = (_a = layers()[ui.layer]) != null ? _a : [];
    for (let b = 0; b < 4; b++) {
      let block = h("div.strip-block");
      for (let i = b * 4; i < b * 4 + 4; i++) block.append(stripColumn((_b = ids[i]) != null ? _b : null));
      host.append(block);
    }
    let masterId = ui.mix === "lr" ? "lr" : ui.mix.startsWith("mix") ? ui.mix : "fxs" + ui.mix.slice(2);
    host.append(h("div.strip-block.master-block", {}, stripColumn(masterId, { master: !0 })));
  }
  function buildSurface(root) {
    let rGain = rotary("Gain"), rHpf = rotary("Freq"), rGate = rotary("Thres"), rComp = rotary("Thres"), rPan = rotary("Pan"), kHpf = inKey2("hpf.on"), kGate = inKey2("gate.on"), kComp = inKey2("comp.on"), kPeq = inKey2("peq.on"), ledPre = led("r", "Pk"), ledIns = led("g", "Insert Active"), ledGate = led("r", "GR"), ledCompGr = led("r", "GR"), ledCompPk = led("r", "Pk"), proc = h(
      "div.proc",
      {},
      h("div.proc-row.r1", {}, h("div.grp", {}, h("label", {}, "Preamp"), rGain, ledPre), key2("Library", "k-plain", () => fire("library"), "Library of the screen in view")),
      h("div.proc-row.r2", {}, h("div.grp", {}, h("label", {}, "HPF"), h("div.pair", {}, kHpf, rHpf)), ledIns),
      h("div.proc-row.r3", {}, h("div.softs-v", {}, softKey(0), softKey(1), softKey(2)), h("div.grp", {}, h("label", {}, "Gate"), h("div.pair", {}, kGate, rGate), ledGate)),
      h("div.proc-row.r4", {}, h("div.grp", {}, h("label", {}, "Comp"), h("div.pair", {}, kComp, rComp), h("div.pair", {}, ledCompGr, ledCompPk))),
      h("div.proc-row.r5", {}, h("div.softs-h", {}, softKey(3), softKey(4), softKey(5)), h("div.grp", {}, rPan))
    ), screenHost = h("div.screen"), pageKeys = [["processing", "Processing"], ["routing", "Routing"], ["meters", "Meters"], ["fx", "FX"], ["scenes", "Scenes"], ["setup", "Setup"], ["utility", "Utility"], ["io", "I/O"]].map(([id, label]) => {
      let k = key2(label, "k-screen" + (id === "processing" || id === "routing" ? " green" : ""), () => ui.page === id ? fire("pagehome", id) : setUi("page", id));
      return k.dataset.page = id, k;
    }), rTouch = rotary("", { cls: "touch" }), centre = h("div.centre", {}, h("div.brand", {}, "SQ surface replica"), h("div.bezel", {}, screenHost), h("div.screenkeys", {}, ...pageKeys, rTouch), h("div.model", {}, "SQ-5")), kTalk = key2("Talk", "k-plain", () => send({ t: "talk", v: !S.talk })), meterCol = h("div.metercol", {}, mainMeter(), kTalk), rW = rotary("Width"), rF = rotary("Freq"), rG = rotary("Gain"), bandKeys = ["hf", "hm", "lm", "lf"].map((b) => {
      let k = key2(b.toUpperCase(), "k-plain", () => setUi("band", b));
      return k.dataset.band = b, k;
    }), eq = h(
      "div.eq",
      {},
      h("label", {}, "EQ"),
      h("div.eq-body", {}, h("div.eq-rot", {}, h("div.pair", {}, kPeq, rW), rF, h("div.pair", {}, led("r", "Pk"), rG)), h("div.eq-bands", {}, ...bandKeys)),
      h("div.geq", {}, h("label", {}, "GEQ"), led("r", "Pk"), led("g", "In"), key2("Fader Flip", "k-plain disabled", null, NA)),
      h("div.softs-h", {}, softKey(6), softKey(7))
    ), fxKeys = [1, 2, 3, 4].map((n) => {
      let k = key2(String(n), "k-mix", () => setUi("mix", ui.mix === "fx" + n ? "lr" : "fx" + n));
      return k.dataset.mix = "fx" + n, k;
    }), right = h(
      "div.rightcol",
      {},
      h("div.sock", { title: "Cosmetic" }, h("i.jack35"), h("span", {}, "ST3 in")),
      h("div.sock", { title: "Cosmetic" }, h("i.usb"), h("span", {}, "SQ-Drive")),
      h("div.sock", { title: "Cosmetic: headphone level is an analogue control on the desk" }, h("i.jack63"), h("div.knob.small", {}, h("div.knob-tick"))),
      h("div.fxkeys", {}, h("label", {}, "FX"), ...fxKeys)
    ), kView = key2("View", "k-plain", () => setUi("view", !ui.view)), kAll = key2("CH to All Mix", "k-blue", () => setUi("chToAll", !ui.chToAll)), armKeys = ["copy", "paste", "reset"].map((a) => {
      let k = key2(a[0].toUpperCase() + a.slice(1), a === "copy" ? "k-plain" : "k-red", () => setUi("armed", ui.armed === a ? null : a), "Click to arm, then press an In key (one block) or a Sel key (whole channel)");
      return k.dataset.arm = a, k;
    }), layerKeys = "ABCDEF".split("").map((c, i) => {
      let k = key2(c, "k-plain k-layer", () => setUi("layer", i));
      return k.dataset.layer = i, k;
    }), leftCol = h("div.leftcol", {}, kView, key2("Pre Fade", "k-plain disabled", null, NA), key2("Assign", "k-plain disabled", null, NA), kAll, ...armKeys, h("label", {}, "Layers"), ...layerKeys), stripsHost = h("div.strips"), mixKeys = ["lr", ...Array.from({ length: 12 }, (_, i) => "mix" + (i + 1))].map((m) => {
      let k = key2(m === "lr" ? "LR" : m.slice(3), "k-mix", () => setUi("mix", m !== "lr" && ui.mix === m ? "lr" : m));
      return k.dataset.mix = m, k.append(h("em")), k;
    }), paintMixNames = () => {
      var _a, _b;
      for (let k of mixKeys) {
        let name = (_a = S.names[k.dataset.mix]) != null ? _a : "", dflt = (_b = S.strips[k.dataset.mix]) == null ? void 0 : _b.label;
        k.querySelector("em").textContent = name === dflt ? "" : name, k.title = name;
      }
    }, mixCol2 = h(
      "div.mixcol",
      {},
      h("label", {}, "Mix Select"),
      mixKeys[0],
      h("label", {}, "Mix"),
      h("div.mixgrp", {}, ...mixKeys.slice(1, 5)),
      h("div.mixgrp", {}, ...mixKeys.slice(5, 9)),
      h("div.mixgrp", {}, ...mixKeys.slice(9, 13))
    );
    root.append(h("div.upper", {}, proc, centre, meterCol, eq, right), h("div.lower", {}, leftCol, stripsHost, mixCol2)), buildScreen(screenHost);
    let selScope = new Scope(), retarget = () => {
      let s = ui.sel;
      rGain.retarget(s, has(s, "gain") ? "gain" : "trim"), rHpf.retarget(s, "hpf.freq"), rGate.retarget(s, "gate.thr"), rComp.retarget(s, "comp.thr"), rPan.retarget(s, "pan"), rW.retarget(s, `peq.${ui.band}.width`), rF.retarget(s, `peq.${ui.band}.freq`), rG.retarget(s, `peq.${ui.band}.gain`), selScope.dispose(), selScope = new Scope();
      for (let k of [kHpf, kGate, kComp, kPeq])
        k.disabled = !has(s, k.dataset.param), lit(k, !1), k.disabled || selScope.bind(s, k.dataset.param, (v) => lit(k, v, k.dataset.color));
      let ins = ledIns.querySelector("i");
      ins.classList.remove("on"), has(s, "insert.on") && selScope.bind(s, "insert.on", (v) => ins.classList.toggle("on", !!v));
      for (let k of bandKeys) lit(k, k.dataset.band === ui.band, "#ffd60a");
    }, rebuild = () => {
      buildStrips(stripsHost);
      for (let k of [...mixKeys, ...fxKeys]) lit(k, k.dataset.mix === ui.mix, "#2f7bff");
      for (let k of layerKeys) lit(k, +k.dataset.layer === ui.layer, "#ffffff");
      lit(kAll, ui.chToAll, "#2f7bff");
    }, refreshAll = () => {
      S.meta && (S.strips[ui.sel] || (ui.sel = "ip1"), retarget(), rebuild(), paintSoft(), paintMixNames());
    };
    on("hello", refreshAll), on("snap", refreshAll), on("cfg", () => (rebuild(), paintSoft())), on("name", (id) => (paintSoft(), (id === "lr" || id.startsWith("mix")) && paintMixNames())), on("ui:sel", () => (retarget(), ui.chToAll && rebuild())), on("ui:band", retarget);
    for (let t of ["ui:layer", "ui:mix", "ui:chToAll"]) on(t, rebuild);
    on("ui:page", () => pageKeys.forEach((k) => lit(k, k.dataset.page === ui.page, "#3ddc5a"))), on("ui:armed", () => {
      armKeys.forEach((k) => lit(k, k.dataset.arm === ui.armed, "#ffd60a")), root.classList.toggle("armed", !!ui.armed);
    }), on("ui:view", () => lit(kView, ui.view, "#ffffff")), on("ui:touch", () => {
      var _a, _b;
      return rTouch.retarget((_a = ui.touch) == null ? void 0 : _a.s, (_b = ui.touch) == null ? void 0 : _b.k);
    }), on("talk", () => lit(kTalk, S.talk, "#3ddc5a")), on("conn", () => root.classList.toggle("offline", S.conn.status !== "online")), on("meters", () => {
      var _a;
      let { v, gr } = S.meters;
      for (let m of stripMeters) {
        let db2 = v[m.id];
        m.pk.classList.toggle("on", db2 !== void 0 && db2 >= PK_DB);
        let c = chroma(db2);
        m.sig.style.background = c || "", m.sig.style.boxShadow = c ? `0 0 6px ${c}` : "";
      }
      let db = v[ui.sel], g = (_a = gr[ui.sel]) != null ? _a : [0, 0];
      ledPre.querySelector("i").classList.toggle("on", db !== void 0 && db >= PK_DB), ledGate.querySelector("i").classList.toggle("on", g[0] > 0.5), ledCompGr.querySelector("i").classList.toggle("on", g[1] > 0.5), ledCompPk.querySelector("i").classList.toggle("on", db !== void 0 && db >= PK_DB);
    }), pageKeys.forEach((k) => lit(k, k.dataset.page === ui.page, "#3ddc5a"));
  }
  var NA, lit, led, BLOCKS2, CHANNEL_SCOPE, clipboard, keysOf, softScope, softEls, PK_DB, MAIN_SEGS, stripScope, stripMeters, init_surface = __esm({
    "surface.js"() {
      init_core();
      init_screen();
      NA = "Not available: this function is not exposed by the reverse-engineered MixPad protocol";
      lit = (el, yes, color) => {
        el.classList.toggle("lit", !!yes), color && el.style.setProperty("--lit", color);
      }, led = (cls, label) => h("div.ledbox", {}, h("i.led " + cls), label ? h("span", {}, label) : null);
      BLOCKS2 = { hpf: ["hpf."], gate: ["gate."], peq: ["peq."], comp: ["comp."] }, CHANNEL_SCOPE = ["hpf.", "gate.", "peq.", "comp.", "delay.", "trim", "polarity"], clipboard = null, keysOf = (s, prefixes) => Object.keys(S.meta.kinds[S.strips[s].kind]).filter((k) => prefixes.some((p) => k.startsWith(p)));
      softScope = new Scope(), softEls = [];
      PK_DB = 15, MAIN_SEGS = [["Pk", PK_DB], ["+12", 12], ["+6", 6], ["+3", 3], ["0", 0], ["-3", -3], ["-6", -6], ["-9", -9], ["-12", -12], ["-16", -16], ["-20", -20], ["-40", -40]];
      stripScope = new Scope(), stripMeters = [];
    }
  });

  // touch.js
  function initLayout(desk2) {
    var _a;
    let stage = document.getElementById("stage"), touch = matchMedia("(pointer: coarse)").matches || location.hash === "#touch", view = "full", rail = null, fit = () => {
      let W = innerWidth - (rail ? rail.offsetWidth : 0), H = innerHeight;
      document.body.className = "v-" + view + (rail ? " has-rail" : "");
      let k, w = FULL_W, hgt = FULL_H, extra = 0, left = 0, top = 0;
      view === "faders" ? (hgt = Math.max(440, H / 1.15), k = H / hgt, w = W / k) : view === "top" ? (hgt = TOP_H, k = Math.min(H / TOP_H, Math.max(W / FULL_W, 0.9)), top = (H - TOP_H * k) / 2) : (k = Math.min(W / FULL_W, H / FULL_H), extra = Math.max(0, Math.min(400, H / k - FULL_H)), hgt = FULL_H + extra, left = Math.max(0, (W - FULL_W * k) / 2), top = Math.max(0, (H - hgt * k) / 2)), desk2.style.setProperty("--extra", extra + "px"), Object.assign(desk2.style, { width: w + "px", height: hgt + "px", transform: `scale(${k})`, left: left + "px", top: top + "px" });
      let centre = desk2.querySelector(".centre");
      stage.scrollLeft = view === "top" && centre ? Math.max(0, (centre.offsetLeft + centre.offsetWidth / 2) * k - W / 2) : 0;
    };
    if (touch) {
      let paint = function() {
        viewKeys.forEach((b, i) => b.classList.toggle("on", VIEWS[i][0] === view)), layerKeys.forEach((b, i) => b.classList.toggle("on", i === ui.layer)), mixKey.textContent = mixName(ui.mix), mixKey.style.setProperty("--c", stripColor(mixStrip(ui.mix))), picker.replaceChildren(
          ...MIXES.map((m) => {
            let b = h("button.mp" + (m === ui.mix ? ".on" : ""), { onclick: () => setUi("mix", m) }, h("small", {}, m === "lr" ? "Main" : m.startsWith("fx") ? "FX " + m.slice(2) : "Mix " + m.slice(3)), h("b", {}, mixName(m)));
            return b.style.setProperty("--c", stripColor(mixStrip(m))), b;
          })
        );
      };
      view = (_a = store.get("sq5.view")) != null ? _a : Math.min(innerWidth, innerHeight) < 600 ? "faders" : "full";
      let viewKeys = VIEWS.map(([id, label]) => h("button.rk", { onclick: () => (view = id, store.set("sq5.view", id), paint(), fit()) }, label)), layerKeys = "ABCDEF".split("").map((c, i) => h("button.rk.rk-layer", { onclick: () => setUi("layer", i) }, c)), mixKey = h("button.rk.rk-mix", { onclick: () => picker.classList.add("open") }), picker = h("div.mixpick", { onclick: () => picker.classList.remove("open") });
      rail = h("div.rail", {}, ...viewKeys, h("i"), ...layerKeys, h("i"), mixKey), document.body.append(rail, picker);
      for (let t of ["hello", "snap", "name", "cfg", "color", "ui:layer", "ui:mix"]) on(t, paint);
      paint();
    }
    addEventListener("resize", fit), addEventListener("orientationchange", () => setTimeout(fit, 300)), fit(), addEventListener("gesturestart", (e) => e.preventDefault()), document.addEventListener("touchmove", (e) => view === "top" || e.target.closest(".scroll, .scenelist, .page-utility, .monitor, .strips, .mixpick") || e.preventDefault(), { passive: !1 });
  }
  var FULL_W, FULL_H, TOP_H, VIEWS, MIXES, store, mixStrip, mixName, init_touch = __esm({
    "touch.js"() {
      init_core();
      FULL_W = 1600, FULL_H = 1040, TOP_H = 528, VIEWS = [["faders", "Faders"], ["top", "Top"], ["full", "Full"]], MIXES = ["lr", ...Array.from({ length: 12 }, (_, i) => "mix" + (i + 1)), "fx1", "fx2", "fx3", "fx4"], store = {
        get: (k) => {
          try {
            return localStorage.getItem(k);
          } catch (e) {
            return null;
          }
        },
        // prettier-ignore
        set: (k, v) => {
          try {
            localStorage.setItem(k, v);
          } catch (e) {
          }
        }
        // prettier-ignore
      }, mixStrip = (m) => m.startsWith("fx") ? "fxs" + m.slice(2) : m, mixName = (m) => {
        var _a;
        return (_a = S.names[mixStrip(m)]) != null ? _a : m === "lr" ? "LR" : m.startsWith("fx") ? "FX " + m.slice(2) : "Mix " + m.slice(3);
      };
    }
  });

  // main.js
  var main_exports = {};
  var desk, PAGES3, linked, init_main = __esm({
    "main.js"() {
      init_core();
      init_surface();
      init_touch();
      desk = document.getElementById("desk");
      buildSurface(desk);
      initLayout(desk);
      PAGES3 = ["processing", "routing", "meters", "fx", "scenes", "setup", "utility", "io"], linked = !1;
      on("snap", () => {
        let page = location.hash.slice(1);
        !linked && PAGES3.includes(page) && setTimeout(() => setUi("page", page), 0), linked = !0;
      });
      connect();
    }
  });

  // legacy.js
  Element.prototype.replaceChildren || (Element.prototype.replaceChildren = function(...kids) {
    for (; this.lastChild; ) this.removeChild(this.lastChild);
    this.append(...kids);
  });
  if (!window.PointerEvent) {
    Element.prototype.setPointerCapture = function() {
    }, Element.prototype.releasePointerCapture = function() {
    };
    let relay = (type) => (e) => {
      for (let t of Array.from(e.changedTouches)) {
        let ev = new MouseEvent(type, { bubbles: !0, cancelable: !0, clientX: t.clientX, clientY: t.clientY, button: 0, shiftKey: e.shiftKey });
        Object.defineProperty(ev, "pointerId", { value: t.identifier }), t.target.dispatchEvent(ev) || e.preventDefault();
      }
    };
    for (let [touch, pointer] of [["touchstart", "pointerdown"], ["touchmove", "pointermove"], ["touchend", "pointerup"], ["touchcancel", "pointercancel"]])
      document.addEventListener(touch, relay(pointer), { passive: !1, capture: !0 });
  }
  {
    let probe = document.createElement("div");
    probe.style.cssText = "display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden", probe.append(document.createElement("div"), document.createElement("div")), document.documentElement.append(probe), probe.scrollHeight !== 1 && document.documentElement.classList.add("no-flexgap"), probe.remove();
  }
  Promise.resolve().then(() => init_main());
})();
