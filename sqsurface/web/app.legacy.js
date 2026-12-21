(() => {
  var __defProp = Object.defineProperty, __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors, __getOwnPropNames = Object.getOwnPropertyNames, __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty, __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key2, value) => key2 in obj ? __defProp(obj, key2, { enumerable: !0, configurable: !0, writable: !0, value }) : obj[key2] = value, __spreadValues = (a, b) => {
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
  function setUi(key2, value) {
    ui[key2] !== value && (ui[key2] = value, fire("ui:" + key2, value), fire("ui", key2));
  }
  function notify(s, k) {
    let set = binds.get(s + "|" + k);
    if (set) for (let fn of [...set]) fn(val(s, k));
  }
  function send(msg) {
    ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
  }
  function apply(m) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    switch (m.t) {
      case "hello":
        S.meta = m.meta, S.version = m.version || "", S.strips = Object.fromEntries(m.meta.strips.map((s) => [s.id, s])), S.cfg = m.ui || {}, fire("hello");
        break;
      case "snap":
        Object.assign(S, { values: m.values, names: m.names, scenes: m.scenes, sceneCurrent: m.sceneCurrent, sceneSelected: m.sceneSelected, talk: m.talk, conn: m.conn, layers: (_a = m.layers) != null ? _a : null, colors: (_b = m.colors) != null ? _b : {}, groups: (_c = m.groups) != null ? _c : {}, softkeys: (_d = m.softkeys) != null ? _d : null, patch: (_e = m.patch) != null ? _e : null }), fire("snap");
        break;
      case "batch":
        for (let x of m.m) apply(x);
        break;
      case "p":
        ((_h = (_f = S.values)[_g = m.s]) != null ? _h : _f[_g] = {})[m.k] = m.v, notify(m.s, m.k);
        break;
      case "name":
        S.names[m.s] = m.v, fire("name", m.s);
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
    let id = s + "|" + k, slot = pending.get(id);
    if (slot) {
      slot.v = v;
      return;
    }
    send({ t: "set", s, k, v });
    let entry = { v: void 0 };
    pending.set(id, entry), setTimeout(() => {
      pending.delete(id), entry.v !== void 0 && setParam(s, k, entry.v);
    }, SEND_GAP_MS);
  }
  function saveCfg(patch) {
    Object.assign(S.cfg, patch), send({ t: "ui", v: patch }), fire("cfg");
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
    var _a, _b, _c, _d, _e, _f;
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
      case "enum":
        return k === "comp.ratio" ? ((_a = S.meta.compRatios[v]) != null ? _a : "inf") + ":1" : k === "hpf.slope" ? ((_b = S.meta.hpfSlopes[v]) != null ? _b : "?") + " dB/oct" : k.endsWith(".shape") ? (_c = S.meta.peqShapes[v]) != null ? _c : `Type ${v}` : k.endsWith(".width") ? ((_e = (_d = S.meta.peqWidths[v]) == null ? void 0 : _d[0]) != null ? _e : "?") + " oct" : k === "comp.sc.type" ? (_f = S.meta.scFilters[v]) != null ? _f : `Type ${v}` : String(v);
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
    return S.softkeys ? S.softkeys.slice(0, 8) : [...Array.from({ length: 6 }, (_, i) => ({ type: "mg", n: i + 1 })), { type: "none" }, { type: "tap" }];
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
      toggle = (s, k) => setParam(s, k, !val(s, k));
      FADER_MARKS = [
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

  // screen.js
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
    let value = h("b"), bar = h("i"), el = h("div.tile " + cls, { title: hint }, h("span", {}, text), h("div.vb", {}, value, h("u", {}, bar)));
    scope.bind(s, k, (v) => {
      value.textContent = fmt(s, k, v), bar.style.width = (v === null ? 0 : toPos(meta, v) * 100) + "%";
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
  function flipBtn(s, k, onText, offText) {
    if (!pmeta(s, k)) return null;
    let el = h("button.sqb.on", { type: "button", onclick: () => toggle(s, k) });
    return scope.bind(s, k, (v) => el.textContent = v === null ? "--" : v ? onText : offText), el;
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
    let cv = h("canvas.graph", { width: w, height: ht }), X = (f) => Math.log10(f / 20) / 3 * w, Y = (db) => (top - db) / (top - bottom) * ht, raf = 0, draw = () => {
      var _a, _b, _c;
      raf = 0;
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
    }, kick = () => raf || (raf = requestAnimationFrame(draw));
    for (let k of Object.keys(S.meta.kinds[S.strips[s].kind])) (k.startsWith("peq.") || k.startsWith("hpf.")) && scope.bind(s, k, kick);
    return scope.on("ui:band", kick), cv;
  }
  function dynGraph(s, kind) {
    let cv = h("canvas.graph", { width: 250, height: 200 }), lo = -72, hi = 12, P = (db) => (db - lo) / (hi - lo) * cv.width, Q = (db) => cv.height - (db - lo) / (hi - lo) * cv.height, draw = () => {
      var _a;
      let g = cv.getContext("2d");
      g.fillStyle = "#16263a", g.fillRect(0, 0, cv.width, cv.height), g.strokeStyle = "rgba(255,255,255,0.55)", g.fillStyle = "#fff", g.font = "bold 10px sans-serif", g.lineWidth = 1;
      for (let db of [-60, -40, -20, 0])
        g.beginPath(), g.moveTo(P(db), 0), g.lineTo(P(db), cv.height), g.moveTo(0, Q(db)), g.lineTo(cv.width, Q(db)), g.stroke(), g.fillText(db, P(db) + 3, cv.height - 4), g.fillText(db, 3, Q(db) - 3);
      let thr = valOr(s, kind + ".thr");
      g.strokeStyle = val(s, kind + ".on") ? "#ffe600" : "#c9d3da", g.lineWidth = 2.5, g.beginPath();
      for (let db = lo; db <= hi; db += 1) {
        let out = db;
        kind === "comp" && db > thr && (out = thr + (db - thr) / ((_a = S.meta.compRatios[valOr(s, "comp.ratio")]) != null ? _a : 1e6)), kind === "gate" && db < thr && (out = db - valOr(s, "gate.depth")), db === lo ? g.moveTo(P(db), Q(Math.max(lo, out))) : g.lineTo(P(db), Q(Math.max(lo, out)));
      }
      g.stroke();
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
  function chanCol(s, active, onPick) {
    var _a;
    let pick = (id) => () => onPick(id), blk = (id, onKey, ...kids2) => {
      let el = h("div.cblk" + (active === id ? ".active" : ""), { onclick: pick(id) }, ...kids2);
      return has(s, onKey) && scope.bind(s, onKey, (v) => el.classList.toggle("in", !!v)), el;
    }, kids = [h("div.cname", { style: tint(s), title: "Show the whole bank", onclick: pick("bank") }, (_a = S.names[s]) != null ? _a : s)];
    if (has(s, "gain")) {
      let knob = h("i.cknob");
      scope.bind(s, "gain", (v) => knob.style.transform = `rotate(${toPos(pmeta(s, "gain"), v != null ? v : 0) * 270 - 135}deg)`), kids.push(h("div.cpre" + (active === "preamp" ? ".active" : ""), { onclick: pick("preamp") }, h("small", {}, sourceOf(s)), h("div", {}, knob, live(s, "gain", (v) => v === null ? "--" : Math.round(v)), h("small", {}, "dB"))));
    } else has(s, "trim") && kids.push(blk("preamp", "delay.on", h("span", {}, "Trim"), live(s, "trim")));
    if (has(s, "hpf.on") && kids.push(blk("hpf", "hpf.on", h("span", {}, "HPF"), live(s, "hpf.freq", (v) => fmt(s, "hpf.freq", v).replace(" ", "")))), has(s, "gate.on") && kids.push(blk("gate", "gate.on", h("span", {}, "Gate"), live(s, "gate.thr"))), has(s, "insert.on") && kids.push(blk("insert", "insert.on", h("span", {}, "Insert"))), has(s, "peq.on") && kids.push(blk("peq", "peq.on", h("span", {}, "PEQ"), h("i.eqicon"))), has(s, "comp.on") && kids.push(blk("comp", "comp.on", h("span", {}, "Comp"), live(s, "comp.ratio"))), has(s, "pan")) {
      let dot = h("i");
      scope.bind(s, "pan", (v) => dot.style.left = ((v != null ? v : 0) + 100) / 2 + "%"), kids.push(h("div.cpan", {}, h("span", {}, "Pan"), h("div.panarc", {}, dot), h("small", {}, "MainLR")));
    }
    return h("div.chancol", {}, ...kids);
  }
  function procBlocks(s) {
    return [["preamp", ["gain", "trim", "delay.time"]], ["hpf", ["hpf.on"]], ["gate", ["gate.on"]], ["insert", ["insert.on"]], ["peq", ["peq.on"]], ["comp", ["comp.on"]]].filter(([, keys]) => keys.some((k) => has(s, k))).map(([id]) => id);
  }
  function pageProcessing() {
    var _a, _b, _c;
    let s = ui.sel, blocks = procBlocks(s);
    if (tab.procView === "bank" || !blocks.length) {
      let layer = (_a = layers()[ui.layer]) != null ? _a : [], at = Math.max(0, layer.indexOf(s)), ids = layer.slice(at < 8 ? 0 : 8, at < 8 ? 8 : 16);
      return [h("div.bank", {}, ...ids.map((id) => id && S.strips[id] ? chanCol(id, id === s ? "sel" : "", (blkId) => {
        blkId !== "bank" && (tab.processing = blkId, tab.procView = "single"), ui.sel === id ? render() : setUi("sel", id);
      }) : h("div.chancol.empty")))];
    }
    blocks.includes(tab.processing) || (tab.processing = blocks[0]);
    let col = chanCol(s, tab.processing, (id) => {
      id === "bank" ? tab.procView = "bank" : tab.processing = id, render();
    }), main;
    switch (tab.processing) {
      case "preamp":
        main = h(
          "div.proc.pre",
          {},
          h(
            "div.col",
            {},
            has(s, "gain") ? panel("Source Select", "", h("div.row", {}, h("div.vbtn", {}, sourceOf(s).replace(/ \d+$/, "") || "Unassigned"), h("div.vbtn", {}, (_c = (_b = sourceOf(s).match(/\d+$/)) == null ? void 0 : _b[0]) != null ? _c : "-"))) : null,
            has(s, "gain") ? panel("Socket Preamp", "", h("div.row", {}, tile(s, "phantom", "48V", "red"), tile(s, "pad", "Pad"), tile(s, "gain", "Gain"))) : null,
            h(
              "div.row.top",
              {},
              has(s, "delay.time") ? panel("Delay", "", tile(s, "delay.time", ""), inKey(s, "delay.on")) : null,
              has(s, "trim") ? panel("Trim", "", tile(s, "polarity", "Polarity"), tile(s, "trim", "Trim")) : null
            )
          ),
          panel("Name / Colour", "grow", ...nameEditor(s), has(s, "gain") ? note("Gain and 48V act on the socket this channel is patched to, local or stage box.") : null)
        );
        break;
      case "hpf":
        main = h(
          "div.proc",
          {},
          freqGraph(s, 630, 210, { top: 3, bottom: -24, dbs: [0, -6, -12, -20] }),
          h("div.row.ctl", {}, panel("Freq", "", tile(s, "hpf.freq", "")), panel("Slope", "", tile(s, "hpf.slope", "", "wide")), h("span.grow"), inKey(s, "hpf.on"))
        );
        break;
      case "gate":
        main = h(
          "div.proc.dyn",
          {},
          dynGraph(s, "gate"),
          h(
            "div.col",
            {},
            h("div.row", {}, tile(s, "gate.attack", "Attack"), tile(s, "gate.hold", "Hold"), tile(s, "gate.release", "Release")),
            h("div.row", {}, tile(s, "gate.thr", "Threshold"), tile(s, "gate.depth", "Depth")),
            inKey(s, "gate.on")
          )
        );
        break;
      case "insert":
        main = h("div.proc", {}, panel("Insert", "", inKey(s, "insert.on"), note("The insert only passes audio when its send and return are patched on the desk.")));
        break;
      case "peq": {
        let band = (b) => {
          var _a2;
          return h(
            "div.band" + (b === ui.band ? ".active" : ""),
            { style: { "--bc": BAND_COLORS[b] }, onclick: () => setUi("band", b) },
            h("h4", {}, b.toUpperCase()),
            tile(s, `peq.${b}.width`, ""),
            tile(s, `peq.${b}.freq`, ""),
            tile(s, `peq.${b}.gain`, ""),
            cycleBtn(s, `peq.${b}.shape`, (_a2 = S.meta.peqShapeOrder[b]) != null ? _a2 : [0])
          );
        };
        main = h(
          "div.proc",
          {},
          freqGraph(s, 630, 176, { top: 15, bottom: -15, dbs: [12, 6, 0, -6, -12], bands: !0 }),
          h("div.row.ctl", {}, h("div.bands", {}, ...["lf", "lm", "hm", "hf"].map(band)), inKey(s, "peq.on"))
        ), scope.on("ui:band", () => tab.processing === "peq" && ui.page === "processing" && render());
        break;
      }
      case "comp":
        main = h(
          "div.proc.dyn",
          {},
          h(
            "div.col.sc",
            {},
            panel("Side Chain", "", cycleBtn(s, "comp.sc.type", S.meta.scFilterOrder), tile(s, "comp.sc.freq", ""), tile(s, "comp.sc.on", "Filter In")),
            panel("Parallel Path", "", tile(s, "comp.par.on", "On"), h("div.row", {}, tile(s, "comp.par.dry", "Dry"), tile(s, "comp.par.wet", "Wet")))
          ),
          dynGraph(s, "comp"),
          h(
            "div.col",
            {},
            h("div.row", {}, flipBtn(s, "comp.rms", "RMS", "Peak"), tile(s, "comp.knee", "Soft Knee")),
            h("div.row", {}, tile(s, "comp.attack", "Attack"), tile(s, "comp.release", "Release")),
            h("div.row", {}, tile(s, "comp.ratio", "Ratio"), tile(s, "comp.thr", "Threshold")),
            h("div.row", {}, tile(s, "comp.gain", "Gain"), inKey(s, "comp.on"))
          )
        );
        break;
    }
    return [h("div.single", {}, col, main)];
  }
  function pageRouting() {
    var _a, _b, _c;
    let s = ui.sel, head = (id, text) => h("div.rhead" + (ui.mix === id ? ".active" : ""), { title: "Sends on faders for this mix", onclick: () => setUi("mix", id) }, text), cols = [h("div.rcol", {}, head("lr", "MainLR"), tile(s, "lron", "On"), tile(s, "mute", "Mute"), tile(s, "pan", "Pan"), tile(s, "level", "Level"))];
    if (has(s, "send.1")) {
      for (let n = 1; n <= 12; n++) cols.push(h("div.rcol", {}, head("mix" + n, (_a = S.names["mix" + n]) != null ? _a : "Aux" + n), tile(s, "sendon." + n, "On"), tile(s, "send." + n, "Level")));
      for (let n = 1; n <= 4; n++) has(s, "fxsend." + n) && cols.push(h("div.rcol", {}, head("fx" + n, (_b = S.names["fxs" + n]) != null ? _b : "FX" + n), tile(s, "fxsendon." + n, "On"), tile(s, "fxsend." + n, "Level")));
    }
    scope.on("ui:mix", () => ui.page === "routing" && render());
    let grp = (title, kids) => h("div.rgrp", {}, h("div.pnl-h", {}, title), h("div.rgrid", {}, ...kids)), left = h(
      "div.chancol.rleft",
      {},
      h("div.cname", { style: tint(s) }, (_c = S.names[s]) != null ? _c : s),
      grp("Mute Groups", Array.from({ length: 8 }, (_, i) => tile(`mg${i + 1}`, "on", String(i + 1), "mini"))),
      grp("DCA Mutes", Array.from({ length: 8 }, (_, i) => tile(`dca${i + 1}`, "mute", String(i + 1), "mini")))
    ), dcas = h("div.dcarow", {}, ...Array.from({ length: 8 }, (_, i) => {
      var _a2;
      return tile(`dca${i + 1}`, "level", (_a2 = S.names[`dca${i + 1}`]) != null ? _a2 : `DCA${i + 1}`);
    }));
    return [h("div.single", {}, left, h("div.col.grow", {}, h("div.rcols", {}, ...cols), panel("DCA Levels", "", dcas)))];
  }
  function pageMeters() {
    let ids = (p, a, b) => Array.from({ length: b - a + 1 }, (_, i) => p + (a + i)), SETS = { in1: [ids("ip", 1, 16), ids("ip", 17, 32)], in2: [ids("ip", 33, 48)], mix: [[...ids("mix", 1, 12), "lr"], [...ids("fxs", 1, 4), ...ids("fxr", 1, 4)]] }, bars = [], bar = (id) => {
      var _a;
      let fill = h("i"), el = h("div.mcol", {}, h("div.mtrack", {}, fill), h("span", {}, (_a = S.names[id]) != null ? _a : id));
      return bars.push([id, fill]), el;
    }, scale = () => h("div.mscale", {}, ...["Pk", "+10", "0", "-10", "-20", "-30", "-40"].map((t) => h("span", {}, t)));
    return scope.on("meters", () => {
      for (let [id, fill] of bars) {
        let db = S.meters.v[id];
        fill.style.height = (db === void 0 ? 0 : Math.max(0, Math.min(1, (db + 40) / 58)) * 100) + "%";
      }
    }), [h(
      "div.single",
      {},
      sideTabs("meters", [["in1", "Input Meters 1-32"], ["in2", "Input Meters 33-48"], ["mix", "Mix / FX Meters"]]),
      h(
        "div.col.grow",
        {},
        ...SETS[tab.meters].map((row) => h("div.mrow", {}, scale(), ...row.map(bar), scale())),
        S.conn.meters ? null : note("No meter data is arriving from the desk. A firewall on this computer may be blocking it (UDP from the desk).")
      )
    )];
  }
  function pageFx() {
    let n = tab.fx, snd = "fxs" + n, rtn = "fxr" + n, strip = (id) => {
      var _a;
      return panel((_a = S.names[id]) != null ? _a : id, "fxstrip", h("div.row", {}, tile(id, "pafl", "PAFL"), tile(id, "mute", "Mute"), tile(id, "level", "Level")));
    };
    return [h(
      "div.single",
      {},
      sideTabs("fx", [1, 2, 3, 4].map((i) => [i, `FX ${i}`])),
      h(
        "div.col.grow",
        {},
        h("div.fxunit", {}, h("div.pnl-h", {}, `FX Unit ${n}`), h("p", {}, "FX engine type and parameters are not available over this protocol. Use the console for those; the send and return below are live.")),
        h("div.row.top", {}, strip(snd), panel("FX Unit Output", "", tile(rtn, "peq.on", "PEQ")), strip(rtn))
      )
    )];
  }
  function pageScenes() {
    var _a;
    let list = h("div.scenelist"), nameIn = h("input.scname", { maxlength: 16, placeholder: "Scene name" }), paint = () => {
      list.replaceChildren(...S.scenes.map((name, i) => {
        let n2 = i + 1, cls = (name !== null ? ".stored" : "") + (n2 === tab.sceneSel ? ".sel" : "") + (n2 === S.sceneCurrent ? ".cur" : "");
        return h(
          "div.scene" + cls,
          { onclick: () => {
            var _a2;
            tab.sceneSel = n2, nameIn.value = (_a2 = S.scenes[i]) != null ? _a2 : "", send({ t: "scene", op: "select", n: n2 }), paint();
          } },
          h("span", {}, `${n2}) ${name != null ? name : ""}`),
          name !== null ? h("em", {}, n2 === S.sceneCurrent ? "CURRENT" : "\u2713") : null
        );
      }));
    };
    scope.on("scenes", () => {
      S.sceneSelected && S.sceneSelected !== tab.sceneSel && (tab.sceneSel = S.sceneSelected), paint();
    }), paint(), nameIn.value = (_a = S.scenes[tab.sceneSel - 1]) != null ? _a : "", requestAnimationFrame(() => {
      var _a2;
      return (_a2 = list.querySelector(".sel")) == null ? void 0 : _a2.scrollIntoView({ block: "center" });
    });
    let n = () => tab.sceneSel, stored = () => S.scenes[n() - 1] !== null && S.scenes[n() - 1] !== void 0;
    return [h(
      "div.single",
      {},
      h("div.sidetabs", {}, h("button.stab.active", { type: "button" }, "Scene Manager")),
      list,
      h(
        "div.col.grow",
        {},
        h("div.row", {}, nameIn, btn("Rename", () => send({ t: "scene", op: "rename", n: n(), name: nameIn.value }))),
        panel("Recall", "", btn("Go \u25B6", () => stored() ? send({ t: "scene", op: "recall", n: n() }) : fire("toast", `Scene ${n()} is empty`), "go big")),
        panel("Modify", "", h(
          "div.row",
          {},
          btn("Store", () => (!stored() || confirm(`Overwrite scene ${n()} "${S.scenes[n() - 1]}"?`)) && send({ t: "scene", op: "store", n: n() }), "big"),
          btn("Delete", () => stored() && confirm(`Delete scene ${n()} "${S.scenes[n() - 1]}"?`) && send({ t: "scene", op: "delete", n: n() }), "danger big")
        ))
      )
    )];
  }
  function stripSelect(value, onchange, { empty = !0, kinds = null } = {}) {
    let sel = h("select", { onchange: (e) => onchange(e.target.value || null) });
    empty && sel.append(h("option", { value: "" }, "-"));
    for (let st of S.meta.strips)
      st.kind === "mg" || kinds && !kinds.includes(st.kind) || sel.append(h("option", { value: st.id, selected: st.id === value }, `${st.label}${S.names[st.id] && S.names[st.id] !== st.label ? " " + S.names[st.id] : ""}`));
    return sel;
  }
  function pageSetup() {
    var _a, _b, _c;
    let tabs = sideTabs("setup", [["connection", "Connection"], ["strips", "Strip Assign"], ["soft", "Soft Keys"], ["talkback", "Talkback"]]), content = [];
    if (tab.setup === "connection") {
      let host = h("input", { value: S.conn.host || "", placeholder: "desk IP, e.g. 192.168.1.50", size: 22 }), found = h("span"), status = h("div.status"), paint = () => {
        let c = S.conn;
        status.className = "status " + c.status, status.textContent = `${c.mode === "dummy" ? "Dummy desk" : c.mode === "desk" ? `Desk ${c.host}` : "Not connected"}: ${c.status}${c.fw ? `, firmware ${c.fw}` : ""}${c.error ? ` (${c.error})` : ""}`;
      };
      scope.on("conn", paint), paint(), scope.on("found", (hosts) => {
        found.replaceChildren(...hosts.length ? hosts.map((ip) => btn(ip, () => host.value = ip)) : ["no desk answered"]);
      }), content = [
        status,
        h("div.row", {}, btn("Dummy desk (practice)", () => send({ t: "target", mode: "dummy" }), "go")),
        h("div.row", {}, host, btn("Connect to desk", () => host.value.trim() && send({ t: "target", mode: "desk", host: host.value.trim() }), "go"), btn("Find", () => (found.textContent = "searching...", send({ t: "discover" }))), found),
        h("div.row", {}, btn("Disconnect", () => send({ t: "target", mode: "off" }))),
        note(`SQ5 app version ${S.version || "unknown"}`),
        note('Desk link: TCP 51326 (MixPad protocol), discovery by UDP broadcast "SQ Find" on 51320. The desk does not ask for a password on this port. Every change made here is applied to the live desk immediately.')
      ];
    } else if (tab.setup === "strips") {
      let cell = (id) => {
        var _a2;
        return h("span.acell", { style: id && S.strips[id] ? tint(id) : {}, title: id != null ? id : "" }, id ? S.strips[id] ? (_a2 = S.names[id]) != null ? _a2 : id : "?" : "");
      }, grid = h("div.assign", {}, ...layers().map((layer, li) => h("div.assign-row", {}, h("b", {}, "ABCDEF"[li]), ...layer.map(cell))));
      scope.on("cfg", () => tab.setup === "strips" && ui.page === "setup" && render()), content = [grid, note(S.layers ? 'Read live from the desk (Setup > Surface > Strip Assign on the console). Change it there and this follows. "?" marks a strip type this app does not know yet (e.g. MIDI strips).' : "Not read from the desk yet: showing a placeholder layout.")];
    } else if (tab.setup === "soft") {
      let DESC = { none: () => "Unassigned", mg: (k) => `Mute Group ${k.n}`, tap: () => "Global Tap Tempo (shown only: not controllable from here)", unknown: (k) => `Not decoded yet (function code ${k.code}, option ${k.n})` };
      scope.on("cfg", () => tab.setup === "soft" && ui.page === "setup" && render()), content = [
        ...softkeys().map((k, i) => {
          var _a2;
          return h("div.row", {}, h("b", {}, `Soft ${i + 1}`), h("span", {}, ((_a2 = DESC[k.type]) != null ? _a2 : DESC.unknown)(k)));
        }),
        note(S.softkeys ? "Read live from the desk (Setup > Surface > Surface Controls on the console). Only Mute Group and Global Tap Tempo are decoded so far; anything else shows its raw code." : "Not read from the desk yet: showing the factory layout.")
      ];
    } else {
      let tb = (_b = (_a = S.cfg).talkback) != null ? _b : _a.talkback = {}, set = (k, v) => (send({ t: "tb", k, v }), saveCfg({ talkback: __spreadProps(__spreadValues({}, tb), { [k]: v }) }), render()), flag = (k, label) => h("button.sqb" + (tb[k] ? ".on" : ""), { type: "button", onclick: () => set(k, !tb[k]) }, label), source = h(
        "select",
        { onchange: (e) => set("source", +e.target.value) },
        h("option", { value: 0, selected: !tb.source }, "Talk socket"),
        ...Array.from({ length: 16 }, (_, i) => h("option", { value: i + 1, selected: tb.source === i + 1 }, `Input ${i + 1}`))
      ), gain = h("input", { type: "number", min: -20, max: 40, value: (_c = tb.gain) != null ? _c : 0, onchange: (e) => set("gain", +e.target.value) }), talkTile = h("button.sqb" + (S.talk ? ".on" : ""), { type: "button", onclick: () => send({ t: "talk", v: !S.talk }) }, "Talk");
      scope.on("talk", render), content = [
        h("div.tiles", {}, talkTile, flag("phantom", "48V"), flag("pad", "Pad"), flag("hpf", "HPF"), flag("momentary", "Momentary")),
        h("div.row", {}, h("span", {}, "Source"), source, h("span", {}, "Gain dB"), gain),
        h("h4", {}, "Talk to"),
        h("div.tiles", {}, flag("to.lr", "LR"), ...Array.from({ length: 8 }, (_, i) => flag(`to.aux${i + 1}`, `Aux ${i + 1}`)), ...Array.from({ length: 4 }, (_, i) => flag(`to.grp${i + 1}`, `Grp ${i + 1}`)), ...Array.from({ length: 6 }, (_, i) => flag(`to.mtx${i + 1}`, `Mtx ${i + 1}`))),
        note("Talkback settings are send-only: the desk does not report them, so the states shown are what this app last sent.")
      ];
    }
    return [h("div.single", {}, tabs, h("div.col.grow.scroll", {}, ...content))];
  }
  function pageUtility() {
    let log = h("pre.monitor"), add = (lines, replace) => {
      replace && (log.textContent = ""), log.append(lines.join(`
`) + `
`), log.textContent.length > 6e4 && (log.textContent = log.textContent.slice(-4e4)), log.scrollTop = log.scrollHeight;
    };
    scope.on("mon", add);
    let hex = h("input", { size: 30, placeholder: "f7 07 07 0c 00 00 01 00" }), enable = h("input", { type: "checkbox", checked: monOn, onchange: (e) => (monOn = e.target.checked, send({ t: "mon", on: monOn })) });
    return monOn && send({ t: "mon", on: !0 }), [
      h("h4", {}, "Protocol monitor (app diagnostics)"),
      h("div.row", {}, h("label", {}, enable, " capture frames"), hex, btn("Send raw", () => confirm("Send these raw bytes to the desk?") && send({ t: "raw", hex: hex.value }), "danger")),
      log,
      note('TX = sent by this app. RX = DSP frames from the desk; "(unmapped)" marks frames outside the parameter table, which is how new functions get found. Shows, libraries, firmware, SQ-Drive and AMM are not in the protocol map.')
    ];
  }
  function pageIo() {
    let st = { src: "local", socket: 1, ch: ui.sel.startsWith("ip") ? ui.sel : "ip1", out: "lr", dest: "local", osock: 1 }, pick = (obj, key2, opts) => h("select", { onchange: (e) => obj[key2] = e.target.value }, ...Object.entries(opts).map(([v, l]) => h("option", { value: v, selected: v === obj[key2] }, l))), num = (obj, key2) => h("input", { type: "number", min: 1, max: 128, value: obj[key2], onchange: (e) => obj[key2] = Math.max(1, +e.target.value || 1) });
    scope.on("patch", () => ui.page === "io" && render());
    let P = S.patch, srcName = (o) => {
      var _a;
      return o.s ? ((_a = S.names[o.s]) != null ? _a : o.s) + (o.lr ? " " + o.lr : "") : o.txt;
    }, content;
    if (!P && tab.io !== "send") content = [note("Patch not read from the desk yet.")];
    else if (tab.io === "outputs") {
      let SOCKETS = [...Array.from({ length: 12 }, (_, i) => String(i + 1)), "A", "B"], local = P.out.filter((o) => o.i < SOCKETS.length && o.s), rows = [];
      for (let id of [...Array.from({ length: 12 }, (_, i) => "mix" + (i + 1)), "lr", "mtx1", "mtx2", "mtx3"]) {
        let stereo = P.out.some((o) => o.s === id && o.lr);
        for (let lr of stereo ? ["L", "R"] : [""]) rows.push([id, lr]);
      }
      content = [
        h(
          "div.xgrid",
          { style: { gridTemplateColumns: `92px repeat(${SOCKETS.length}, 1fr)` } },
          h("b.xh", {}, "Local"),
          ...SOCKETS.map((t) => h("b.xh", {}, t)),
          ...rows.flatMap(([id, lr]) => {
            var _a;
            return [h("b.xr", {}, `${(_a = S.names[id]) != null ? _a : id}${lr ? " " + lr : ""}`), ...SOCKETS.map((_, i) => h("i" + (local.some((o) => o.i === i && o.s === id && o.lr === lr) ? ".on" : "")))];
          })
        ),
        note("Read live from the desk. Sockets A and B are assumed to follow output 12. To change a patch use the Send Patch tab or the console.")
      ];
    } else tab.io === "inputs" ? content = [h("div.patch", {}, ...Object.entries(P.in).map(([id, src]) => {
      var _a;
      return h("span.pcell", { title: id, style: tint(id) }, h("b", {}, (_a = S.names[id]) != null ? _a : id), h("i", {}, src));
    })), note("Input source of each channel, read live from the desk.")] : tab.io === "other" ? content = [
      h("div.patch", {}, ...P.out.filter((o) => o.i >= 14).map((o) => h("span.pcell", {}, h("b", {}, `Slot ${o.i + 1}`), h("i", {}, srcName(o))))),
      note("The rest of the desk's output patch table (SLink, USB, ME, direct outputs, tie lines). Which slot is which socket is not mapped yet.")
    ] : content = [
      h("h4", {}, "Input patch"),
      h(
        "div.row",
        {},
        pick(st, "src", { local: "Local", slink: "SLink", usb: "USB", ioport: "I/O Port" }),
        h("span", {}, "socket"),
        num(st, "socket"),
        h("span", {}, "to"),
        stripSelect(st.ch, (v) => st.ch = v, { empty: !1, kinds: ["ip", "st"] }),
        btn("Patch", () => confirm(`Patch ${st.src} socket ${st.socket} to ${S.names[st.ch]}?`) && (send({ t: "patchIn", src: st.src, socket: st.socket, s: st.ch }), fire("toast", "Input patch sent")), "danger")
      ),
      h("h4", {}, "Output patch"),
      h(
        "div.row",
        {},
        stripSelect(st.out, (v) => st.out = v, { empty: !1, kinds: ["mix", "lr"] }),
        h("span", {}, "to"),
        pick(st, "dest", { local: "Local", me: "ME", slink: "SLink", usb: "USB", ioport: "I/O Port" }),
        h("span", {}, "socket"),
        num(st, "osock"),
        btn("Patch", () => confirm(`Patch ${S.names[st.out]} to ${st.dest} socket ${st.osock}?`) && (send({ t: "patchOut", s: st.out, dest: st.dest, socket: st.osock }), fire("toast", "Output patch sent")), "danger")
      ),
      note("Input patching is hardware-confirmed upstream; output patching is from captures only. The other tabs update from the desk within about a second.")
    ];
    return [h("div.single", {}, sideTabs("io", [["inputs", "Inputs"], ["outputs", "Outputs"], ["other", "Other Slots"], ["send", "Send Patch"]]), h("div.col.grow.scroll", {}, ...content))];
  }
  function render() {
    !S.meta || !body || (scope.dispose(), scope = new Scope(), S.strips[ui.sel] || (ui.sel = "ip1"), body.className = "scr-body page-" + ui.page, body.replaceChildren(...PAGES[ui.page]().flat().filter(Boolean)), retitle());
  }
  function buildScreen(host) {
    let tSel = h("div.t-sel"), tPage = h("div.t-page"), tCur = h("div.t-scene"), tNext = h("div.t-scene"), tConn = h("div.t-conn"), tMix = h("div.t-mix");
    body = h("div.scr-body"), toastEl = h("div.toast"), host.append(h("div.titlebar", {}, tSel, tPage, tCur, tNext, tConn, tMix), body, toastEl);
    let two = (el, a, b) => el.replaceChildren(h("small", {}, a), h("b", {}, b)), title = () => {
      var _a, _b, _c, _d, _e, _f, _g, _h;
      if (!S.meta) return;
      let single = ui.page === "processing" && tab.procView === "single" && procBlocks(ui.sel).length, chan = ui.page === "processing" || ui.page === "routing";
      two(tSel, chan && (_b = KIND_LABEL[(_a = S.strips[ui.sel]) == null ? void 0 : _a.kind]) != null ? _b : "", chan ? (_c = S.names[ui.sel]) != null ? _c : ui.sel : ""), Object.assign(tSel.style, chan ? tint(ui.sel) : { background: "#e9e4cb", color: "#333" }), tPage.textContent = single ? BLOCKS[tab.processing] : TITLES[ui.page];
      let cur = S.sceneCurrent, nxt = S.sceneSelected;
      two(tCur, "Current:", cur ? (_d = S.scenes[cur - 1]) != null ? _d : `Scene ${cur}` : "No Scene"), two(tNext, "Next:", nxt ? (_e = S.scenes[nxt - 1]) != null ? _e : `Scene ${nxt}` : "--"), tConn.textContent = S.conn.mode === "dummy" ? "DUMMY" : S.conn.mode === "desk" ? S.conn.host : "OFFLINE", tConn.className = "t-conn " + S.conn.status;
      let mixId = ui.mix === "lr" ? "lr" : ui.mix.startsWith("mix") ? ui.mix : "fxs" + ui.mix.slice(2);
      two(tMix, (_g = KIND_LABEL[(_f = S.strips[mixId]) == null ? void 0 : _f.kind]) != null ? _g : "", ui.mix === "lr" && S.names.lr === "LR" ? "MainLR" : (_h = S.names[mixId]) != null ? _h : mixId), Object.assign(tMix.style, tint(mixId));
    };
    retitle = title;
    for (let t of ["hello", "snap", "ui", "name", "scenes", "conn", "cfg"]) on(t, title);
    for (let t of ["hello", "snap", "ui:page"]) on(t, render);
    on("ui:sel", () => ["processing", "routing"].includes(ui.page) && render()), on("ui:layer", () => ui.page === "processing" && tab.procView === "bank" && render()), on("cfg", () => ui.page === "processing" && tab.procView === "bank" && render()), on("conn", () => ui.page === "meters" && render());
    let timer = 0;
    on("toast", (text) => {
      toastEl.textContent = text, toastEl.classList.add("show"), clearTimeout(timer), timer = setTimeout(() => toastEl.classList.remove("show"), 2500);
    }), on("link", (up) => !up && fire("toast", "Lost the link to the sqsurface server, retrying")), on("snap", () => {
      S.conn.mode === "off" && ui.page !== "setup" && (tab.setup = "connection", setUi("page", "setup"));
    });
  }
  var TITLES, BLOCKS, KIND_LABEL, BAND_COLORS, scope, body, toastEl, retitle, tab, note, btn, ink, tint, panel, sideTabs, inKey, FS, FREQ_LINES, FREQ_LABELS, sourceOf, monOn, PAGES, init_screen = __esm({
    "screen.js"() {
      init_core();
      TITLES = { processing: "Processing", routing: "Routing", meters: "Meters", fx: "FX", scenes: "Scene Manager", setup: "Setup", utility: "Utility", io: "I/O" }, BLOCKS = { preamp: "Preamp", hpf: "Filter", gate: "Gate", insert: "Insert", peq: "PEQ", comp: "Compressor" }, KIND_LABEL = { ip: "Ip", st: "St", fxr: "FX Ret", grp: "Grp", mix: "Aux", lr: "Main", fxs: "FX Snd", mtx: "Mtx", dca: "DCA", mg: "MGrp" }, BAND_COLORS = { lf: "#e04fd0", lm: "#35c6d8", hm: "#2b7de0", hf: "#e03a2e" }, scope = new Scope(), retitle = () => {
      }, tab = { processing: "preamp", procView: "single", setup: "connection", sceneSel: 1, meters: "in1", io: "outputs", fx: 1 }, note = (text) => h("p.note", {}, text), btn = (label, onclick, cls = "") => h("button.btn " + cls, { type: "button", onclick }, label), ink = (c) => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 140 ? "#1a1a1a" : "#fff", tint = (id) => ({ background: stripColor(id), color: ink(stripColor(id)) }), panel = (title, cls, ...kids) => h("div.pnl " + (cls || ""), {}, title ? h("div.pnl-h", {}, title) : null, h("div.pnl-b", {}, ...kids)), sideTabs = (key2, TABS) => h("div.sidetabs", {}, ...TABS.map(([id, label]) => h("button.stab" + (id === tab[key2] ? ".active" : ""), { type: "button", onclick: () => (tab[key2] = id, render()) }, label)));
      inKey = (s, k) => has(s, k) ? h("div.inkey", {}, h("span", {}, "In"), tile(s, k, "", "round")) : null, FS = 96e3;
      FREQ_LINES = [20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1e3, 2e3, 3e3, 4e3, 5e3, 6e3, 7e3, 8e3, 9e3, 1e4, 2e4], FREQ_LABELS = { 50: "50", 100: "100", 200: "200", 500: "500", 1e3: "1k", 2e3: "2k", 5e3: "5k", 1e4: "10k" };
      sourceOf = (s) => {
        var _a, _b, _c;
        return (_c = (_b = (_a = S.patch) == null ? void 0 : _a.in) == null ? void 0 : _b[s]) != null ? _c : "";
      };
      monOn = !1;
      PAGES = { processing: pageProcessing, routing: pageRouting, meters: pageMeters, fx: pageFx, scenes: pageScenes, setup: pageSetup, utility: pageUtility, io: pageIo };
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
    let knob = h("div.knob", {}, h("div.knob-tick")), out = h("div.knob-val"), el = h("div.rotary " + cls, {}, label ? h("div.legend", {}, label) : null, knob, readout ? out : null), scope2 = new Scope(), tgt = null, dragging = !1, paint = () => {
      let meta = tgt && pmeta(tgt.s, tgt.k);
      if (el.classList.toggle("disabled", !meta), !meta) {
        out.textContent = "";
        return;
      }
      let v = val(tgt.s, tgt.k);
      knob.style.setProperty("--a", -135 + 270 * toPos(meta, v) + "deg"), knob.classList.toggle("unknown", v === null), out.textContent = fmt(tgt.s, tgt.k);
    };
    return dragY(knob, {
      start: () => !tgt || !has(tgt.s, tgt.k) ? !1 : (dragging = !0, toPos(pmeta(tgt.s, tgt.k), valOr(tgt.s, tgt.k))),
      move: (dy, ev, p0) => {
        let meta = pmeta(tgt.s, tgt.k);
        setParam(tgt.s, tgt.k, fromPos(meta, p0 + dy / (ev.shiftKey ? 800 : 200)));
      },
      end: () => dragging = !1
    }), knob.addEventListener("wheel", (e) => {
      e.preventDefault(), tgt && nudge(tgt.s, tgt.k, e.deltaY < 0 ? 1 : -1);
    }, { passive: !1 }), el.retarget = (s, k) => {
      scope2.dispose(), scope2 = new Scope(), tgt = s && k ? { s, k } : null, tgt && has(s, k) && scope2.bind(s, k, () => dragging || paint()), paint(), el.title = tgt && has(s, k) ? `${pmeta(s, k).label}: drag up/down or scroll, Shift = fine` : "";
    }, el.retarget(null, null), el;
  }
  function key(label, cls, onclick, title) {
    return h("button.key " + (cls || ""), { onclick, title, type: "button" }, h("span", {}, label));
  }
  function inKey2(key_, color = "#3ddc5a") {
    let el = key("In", "k-in", () => {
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
    var _a, _b, _c;
    switch (a == null ? void 0 : a.type) {
      case "mg":
        return (_a = S.names["mg" + a.n]) != null ? _a : `MGrp ${a.n}`;
      // the name set on the desk, else MGrpN
      case "tap":
        return "Tap";
      case "unknown":
        return `?${a.code}:${a.n}`;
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
        return `Mute ${(_b = S.names[a.s]) != null ? _b : a.s}`;
      case "pafl":
        return `PAFL ${(_c = S.names[a.s]) != null ? _c : a.s}`;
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
      case "unknown":
        return fire("toast", "This SoftKey function is not decoded yet");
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
      el && (el.querySelector("em").textContent = softLabel(a), el.onclick = () => softPress(a), lit(el, !1), a.type === "mg" ? softScope.bind("mg" + a.n, "on", (v) => lit(el, v, "#ff3b30")) : a.type === "mute" ? softScope.bind(a.s, "mute", (v) => lit(el, v, "#ff3b30")) : a.type === "pafl" ? softScope.bind(a.s, "pafl", (v) => lit(el, v, "#ffd60a")) : a.type === "talk" ? (softScope.on("talk", () => lit(el, S.talk, "#3ddc5a")), lit(el, S.talk, "#3ddc5a")) : a.type === "scene" && (softScope.on("scenes", () => lit(el, S.sceneCurrent === a.n, "#3ddc5a")), lit(el, S.sceneCurrent === a.n, "#3ddc5a")));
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
    let mute = key("Mute", "k-mute", () => toggle(id, "mute")), sel = key("Sel", "k-sel", () => ui.armed ? blockAction("all", id) : setUi("sel", id)), pafl = key("PAFL", "k-pafl", () => toggle(id, "pafl"));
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
      h("div.proc-row.r1", {}, h("div.grp", {}, h("label", {}, "Preamp"), rGain, ledPre), key("Library", "k-plain disabled", null, NA)),
      h("div.proc-row.r2", {}, h("div.grp", {}, h("label", {}, "HPF"), h("div.pair", {}, kHpf, rHpf)), ledIns),
      h("div.proc-row.r3", {}, h("div.softs-v", {}, softKey(0), softKey(1), softKey(2)), h("div.grp", {}, h("label", {}, "Gate"), h("div.pair", {}, kGate, rGate), ledGate)),
      h("div.proc-row.r4", {}, h("div.grp", {}, h("label", {}, "Comp"), h("div.pair", {}, kComp, rComp), h("div.pair", {}, ledCompGr, ledCompPk))),
      h("div.proc-row.r5", {}, h("div.softs-h", {}, softKey(3), softKey(4), softKey(5)), h("div.grp", {}, rPan))
    ), screenHost = h("div.screen"), pageKeys = [["processing", "Processing"], ["routing", "Routing"], ["meters", "Meters"], ["fx", "FX"], ["scenes", "Scenes"], ["setup", "Setup"], ["utility", "Utility"], ["io", "I/O"]].map(([id, label]) => {
      let k = key(label, "k-screen" + (id === "processing" || id === "routing" ? " green" : ""), () => setUi("page", id));
      return k.dataset.page = id, k;
    }), rTouch = rotary("", { cls: "touch" }), centre = h("div.centre", {}, h("div.brand", {}, "SQ surface replica"), h("div.bezel", {}, screenHost), h("div.screenkeys", {}, ...pageKeys, rTouch), h("div.model", {}, "SQ-5")), kTalk = key("Talk", "k-plain", () => send({ t: "talk", v: !S.talk })), meterCol = h("div.metercol", {}, mainMeter(), kTalk), rW = rotary("Width"), rF = rotary("Freq"), rG = rotary("Gain"), bandKeys = ["hf", "hm", "lm", "lf"].map((b) => {
      let k = key(b.toUpperCase(), "k-plain", () => setUi("band", b));
      return k.dataset.band = b, k;
    }), eq = h(
      "div.eq",
      {},
      h("label", {}, "EQ"),
      h("div.eq-body", {}, h("div.eq-rot", {}, h("div.pair", {}, kPeq, rW), rF, h("div.pair", {}, led("r", "Pk"), rG)), h("div.eq-bands", {}, ...bandKeys)),
      h("div.geq", {}, h("label", {}, "GEQ"), led("r", "Pk"), led("g", "In"), key("Fader Flip", "k-plain disabled", null, NA)),
      h("div.softs-h", {}, softKey(6), softKey(7))
    ), fxKeys = [1, 2, 3, 4].map((n) => {
      let k = key(String(n), "k-mix", () => setUi("mix", ui.mix === "fx" + n ? "lr" : "fx" + n));
      return k.dataset.mix = "fx" + n, k;
    }), right = h(
      "div.rightcol",
      {},
      h("div.sock", { title: "Cosmetic" }, h("i.jack35"), h("span", {}, "ST3 in")),
      h("div.sock", { title: "Cosmetic" }, h("i.usb"), h("span", {}, "SQ-Drive")),
      h("div.sock", { title: "Cosmetic: headphone level is an analogue control on the desk" }, h("i.jack63"), h("div.knob.small", {}, h("div.knob-tick"))),
      h("div.fxkeys", {}, h("label", {}, "FX"), ...fxKeys)
    ), kView = key("View", "k-plain", () => setUi("view", !ui.view)), kAll = key("CH to All Mix", "k-blue", () => setUi("chToAll", !ui.chToAll)), armKeys = ["copy", "paste", "reset"].map((a) => {
      let k = key(a[0].toUpperCase() + a.slice(1), a === "copy" ? "k-plain" : "k-red", () => setUi("armed", ui.armed === a ? null : a), "Click to arm, then press an In key (one block) or a Sel key (whole channel)");
      return k.dataset.arm = a, k;
    }), layerKeys = "ABCDEF".split("").map((c, i) => {
      let k = key(c, "k-plain k-layer", () => setUi("layer", i));
      return k.dataset.layer = i, k;
    }), leftCol = h("div.leftcol", {}, kView, key("Pre Fade", "k-plain disabled", null, NA), key("Assign", "k-plain disabled", null, NA), kAll, ...armKeys, h("label", {}, "Layers"), ...layerKeys), stripsHost = h("div.strips"), mixKeys = ["lr", ...Array.from({ length: 12 }, (_, i) => "mix" + (i + 1))].map((m) => {
      let k = key(m === "lr" ? "LR" : m.slice(3), "k-mix", () => setUi("mix", m !== "lr" && ui.mix === m ? "lr" : m));
      return k.dataset.mix = m, k.append(h("em")), k;
    }), paintMixNames = () => {
      var _a, _b;
      for (let k of mixKeys) {
        let name = (_a = S.names[k.dataset.mix]) != null ? _a : "", dflt = (_b = S.strips[k.dataset.mix]) == null ? void 0 : _b.label;
        k.querySelector("em").textContent = name === dflt ? "" : name, k.title = name;
      }
    }, mixCol = h(
      "div.mixcol",
      {},
      h("label", {}, "Mix Select"),
      mixKeys[0],
      h("label", {}, "Mix"),
      h("div.mixgrp", {}, ...mixKeys.slice(1, 5)),
      h("div.mixgrp", {}, ...mixKeys.slice(5, 9)),
      h("div.mixgrp", {}, ...mixKeys.slice(9, 13))
    );
    root.append(h("div.upper", {}, proc, centre, meterCol, eq, right), h("div.lower", {}, leftCol, stripsHost, mixCol)), buildScreen(screenHost);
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
  var desk, PAGES2, linked, init_main = __esm({
    "main.js"() {
      init_core();
      init_surface();
      init_touch();
      desk = document.getElementById("desk");
      buildSurface(desk);
      initLayout(desk);
      PAGES2 = ["processing", "routing", "meters", "fx", "scenes", "setup", "utility", "io"], linked = !1;
      on("snap", () => {
        let page = location.hash.slice(1);
        !linked && PAGES2.includes(page) && setTimeout(() => setUi("page", page), 0), linked = !0;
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
