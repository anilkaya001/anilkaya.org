import vm from "node:vm";
import { readFileSync } from "node:fs";

const JS = new URL("../../assets/js/", import.meta.url);
const TOKENS = { "--white": "#dfe6f5", "--label-1": "#f3f5f9", "--label-2": "#a9b1c2", "--label-3": "#7d8799", "--label-4": "#4a5264", "--sep": "#22262f", "--sep-strong": "#343a46", "--up-mark": "#28b67a", "--down-mark": "#d8564c", "--up": "#4fd99c", "--down": "#ff8176", "--up-fill": "#143c2c", "--down-fill": "#44211f", "--up-hot": "#a5f2cf", "--down-hot": "#ffc1b9", "--on-accent": "#07080b", "--surface-1": "#101218", "--lx-void": "#07080b", "--lvl-call": "#4fd99c", "--lvl-put": "#ff8176", "--lvl-pain": "#a99bf0", "--lvl-flip": "#e8cf87", "--s-blue": "#8dbbff", "--s-orange": "#e0a24a", "--warn": "#e8b04a" };
const rgb = (c) => { const m = /^#(..)(..)(..)$/.exec(c || ""); return m ? m.slice(1).map((x) => parseInt(x, 16)) : [255, 0, 255]; };

const one = (sel) => {
  const m = /^([a-z0-9*]*)((?:[.#][\w-]+|\[[^\]]+\]|:[a-z-]+(?:\([^)]*\))?)*)$/i.exec(sel.trim());
  if (!m) return () => false;
  const parts = (m[2].match(/[.#][\w-]+|\[[^\]]+\]/g) || []).map((p) => {
    if (p[0] === ".") return (n) => n.classList.contains(p.slice(1));
    if (p[0] === "#") return (n) => n.id === p.slice(1);
    const q = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p);
    return (n) => q && (q[2] === undefined ? n.hasAttribute(q[1]) : n.getAttribute(q[1]) === q[2]);
  });
  return (n) => (!m[1] || m[1] === "*" || n.tagName === m[1].toUpperCase()) && parts.every((f) => f(n));
};
const matcher = (sel) => { const list = sel.split(",").map((s) => s.trim().split(/\s+/).filter((x) => x !== ">")); return (n) => list.some((chain) => { let at = n; for (let i = chain.length - 1; i >= 0; i--) { const f = one(chain[i]); if (i === chain.length - 1) { if (!f(at)) return false; } else { at = at.parentNode; while (at && at.tagName && !f(at)) at = at.parentNode; if (!at || !at.tagName) return false; } } return true; }); };

class N {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.nodeType = 1; this.childNodes = []; this.parentNode = null; this.at = new Map(); this.on = {}; this.style = { setProperty(k, v) { this[k] = v; } }; this.scrollLeft = 0; this.box = null; const self = this; this.dataset = new Proxy({}, { get: (_, k) => { const v = self.getAttribute("data-" + String(k).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())); return v === null ? undefined : v; }, set: (_, k, v) => { self.setAttribute("data-" + String(k).replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()), v); return true; } });
    this.classList = { contains: (c) => (self.at.get("class") || "").split(/\s+/).includes(c), add: (c) => { if (!self.classList.contains(c)) self.className += " " + c; }, remove: (c) => { self.className = self.className.split(/\s+/).filter((x) => x !== c).join(" "); }, toggle: (c, on) => { const want = on === undefined ? !self.classList.contains(c) : on; if (want) self.classList.add(c); else self.classList.remove(c); return want; } }; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] || null; } get firstElementChild() { return this.children[0] || null; }
  get className() { return this.at.get("class") || ""; } set className(v) { this.at.set("class", v); }
  get id() { return this.at.get("id") || ""; } set id(v) { this.at.set("id", v); }
  get hidden() { return this.at.has("hidden"); } set hidden(v) { if (v) this.at.set("hidden", ""); else this.at.delete("hidden"); }
  get title() { return this.at.get("title") || ""; } set title(v) { this.at.set("title", String(v)); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(""); } set textContent(v) { this.childNodes = []; if (String(v)) this.append(String(v)); }
  setAttribute(k, v) { this.at.set(k, String(v)); } getAttribute(k) { return this.at.has(k) ? this.at.get(k) : null; } hasAttribute(k) { return this.at.has(k); } removeAttribute(k) { this.at.delete(k); }
  toggleAttribute(k, on) { if (on) this.at.set(k, ""); else this.at.delete(k); }
  append(...list) { for (const x of list) { const n = typeof x === "object" && x ? x : { nodeType: 3, textContent: String(x), parentNode: null }; if (n.parentNode) n.remove && n.remove(); n.parentNode = this; this.childNodes.push(n); } }
  replaceChildren(...list) { for (const n of this.childNodes) n.parentNode = null; this.childNodes = []; this.append(...list); }
  before(n) { const p = this.parentNode, i = p.childNodes.indexOf(this); n.parentNode = p; p.childNodes.splice(i, 0, n); }
  remove() { if (this.parentNode) { this.parentNode.childNodes = this.parentNode.childNodes.filter((x) => x !== this); this.parentNode = null; } }
  contains(n) { for (let at = n; at; at = at.parentNode) if (at === this) return true; return false; }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  querySelectorAll(sel) { const f = matcher(sel); return this.all().filter(f); } querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { const f = matcher(sel); for (let at = this; at && at.tagName; at = at.parentNode) if (f(at)) return at; return null; }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); } removeEventListener(t, f) { this.on[t] = (this.on[t] || []).filter((x) => x !== f); }
  dispatchEvent(e) { e.target ||= this; for (let at = this; at; at = at.parentNode) { e.currentTarget = at; for (const f of (at.on && at.on[e.type]) || []) f(e); if (!e.bubbles) break; } return true; }
  fire(type, more = {}) { this.dispatchEvent({ type, bubbles: true, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...more }); }
  getBoundingClientRect() { const b = this.box || (this.parentNode && this.parentNode.getBoundingClientRect ? this.parentNode.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 }); if (this.className.split(" ").includes("fb-read")) return { left: b.left, top: b.top, width: 5.6 * this.textContent.length, height: 16, right: b.left + 5.6 * this.textContent.length, bottom: b.top + 16 }; return { left: b.left, top: b.top, width: b.width, height: b.height, right: b.left + b.width, bottom: b.top + b.height }; }
  getClientRects() { return [this.getBoundingClientRect()]; }
  get clientWidth() { return this.getBoundingClientRect().width; } get clientHeight() { return this.getBoundingClientRect().height; }
  get isConnected() { return true; } focus() {} scrollIntoView() {} setPointerCapture() {} releasePointerCapture() {} showModal() { this.open = true; } close() { this.open = false; }
  getContext() { return this.ctx || (this.ctx = pen(this)); }
}

function pen(canvas) {
  const st = { fillStyle: "#000000", strokeStyle: "#000000", globalAlpha: 1, lineWidth: 1, font: "11px x", textAlign: "left", textBaseline: "alphabetic", shadowBlur: 0, shadowColor: "", lineJoin: "miter", clip: null, dash: [] }, stack = [];
  let path = [], rects = [];
  const put = (o) => { (canvas.ink ||= []).push({ ...o, alpha: st.globalAlpha, clip: st.clip }); };
  const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(st.font)?.[1] || 11);
  const c = {
    canvas, save() { stack.push({ ...st }); }, restore() { Object.assign(st, stack.pop()); }, setTransform() {}, setLineDash(d) { st.dash = d; },
    beginPath() { path = []; rects = []; }, moveTo(x, y) { path.push([[x, y]]); }, lineTo(x, y) { if (!path.length) path.push([]); path[path.length - 1].push([x, y]); }, closePath() {}, arc() {}, roundRect(x, y, w, h) { rects.push([x, y, w, h]); }, rect(x, y, w, h) { rects.push([x, y, w, h]); },
    clip() { const [x, y, w, h] = rects[rects.length - 1]; const a = st.clip || [-1e9, -1e9, 1e9, 1e9]; st.clip = [Math.max(a[0], x), Math.max(a[1], y), Math.min(a[2], x + w), Math.min(a[3], y + h)]; },
    fill() { for (const r of rects) put({ t: "rect", r, c: st.fillStyle }); for (const p of path) put({ t: "shape", p, c: st.fillStyle }); }, stroke() { for (const p of path) if (p.length > 1) put({ t: "line", p: p.slice(), c: st.strokeStyle, w: st.lineWidth, dash: st.dash }); },
    clearRect() { canvas.ink = []; canvas.clears = (canvas.clears || 0) + 1; }, fillRect(x, y, w, h) { put({ t: "rect", r: [x, y, w, h], c: st.fillStyle, op: st.globalCompositeOperation }); if (canvas.width === 1 || canvas.probe !== undefined) canvas.probe = st.fillStyle; canvas.probe = st.fillStyle; },
    fillText(text, x, y) { const w = c.measureText(text).width; put({ t: "text", text: String(text), x: st.textAlign === "right" ? x - w : st.textAlign === "center" ? x - w / 2 : x, y, w, c: st.fillStyle }); }, strokeText(text, x, y) { const w = c.measureText(text).width; put({ t: "halo", text: String(text), x: st.textAlign === "right" ? x - w : st.textAlign === "center" ? x - w / 2 : x, y, w, c: st.strokeStyle, lw: st.lineWidth }); },
    measureText(text) { return { width: String(text).length * size() * 0.51 }; },
    drawImage(img, ...a) { put({ t: "image", img, a }); }, createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }; }, putImageData(d) { canvas.image = d; canvas.puts = (canvas.puts || 0) + 1; },
    getImageData() { const [r, g, b] = rgb(canvas.probe || st.fillStyle); return { data: Uint8ClampedArray.of(r, g, b, 255) }; }, createLinearGradient(...at) { const stops = []; return { at, stops, addColorStop(o, c) { stops.push([o, c]); } }; },
  };
  return new Proxy(c, { get: (o, k) => (k in o ? o[k] : st[k]), set: (o, k, v) => { st[k] = v; return true; } });
}

export async function chartRig({ files = {}, layers = [], bars, answers = {}, card, cardX = null, expiry = null, chosen = null, box = [636, 380], cookie = "", hash = "", levels = [], reduced = true, now = 0, dpr = 1 } = {}) {
  const doc = new N("html"), head = new N("head"), body = new N("body"), host = new N("div"), ctl = new N("div");
  doc.append(head, body); body.append(host, ctl); host.box = { left: 0, top: 0, width: box[0], height: box[1] }; ctl.box = { left: 0, top: 0, width: 400, height: 28 };
  for (const l of layers) { const i = new N("i"); for (const [k, v] of Object.entries(l)) i.setAttribute("data-" + k, v); body.append(i); }
  const frames = [], timers = [], asked = [], said = [], errors = [], preloads = [];
  let clock = now, seq = 0, jar = cookie;
  const document = new Proxy(doc, { get: (o, k) => { if (k === "head") return head; if (k === "body") return body; if (k === "documentElement") return doc; if (k === "createElement") return (t) => new N(t); if (k === "createElementNS") return (_, t) => new N(t); if (k === "getElementById") return (id) => doc.all().find((n) => n.id === id) || null; if (k === "cookie") return jar; if (k === "visibilityState") return "visible"; if (k === "styleSheets") return []; if (k === "fonts") return { ready: Promise.resolve(), addEventListener() {} }; if (k === "activeElement") return body; const v = o[k]; return typeof v === "function" ? v.bind(o) : v; }, set: (o, k, v) => { if (k === "cookie") jar = String(v).split(";")[0]; else o[k] = v; return true; } });
  const location = { pathname: "/flows/ticker/", search: "?t=SYA", hash, hostname: "example.test", href: "" };
  const setT = (f, ms = 0) => { timers.push({ id: ++seq, at: clock + ms, f }); return seq; }, clearT = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
  const win = { document, location, Node: N, Element: N, HTMLElement: N, CustomEvent: class { constructor(type, o = {}) { this.type = type; Object.assign(this, o); } }, history: { state: null, replaceState: (_, __, to) => { const i = String(to).indexOf("#"); location.hash = i < 0 ? "" : String(to).slice(i); } },
    matchMedia: (q) => ({ matches: /reduce/.test(q) ? reduced : false, addEventListener() {}, addListener() {} }), addEventListener: (t, f) => doc.addEventListener("w:" + t, f), removeEventListener() {}, devicePixelRatio: dpr, innerWidth: 1440, innerHeight: 900,
    getComputedStyle: () => ({ fontFamily: "x", getPropertyValue: (k) => TOKENS[k] || "" }), requestAnimationFrame: (f) => frames.push(f), cancelAnimationFrame() {}, performance: { now: () => clock }, setTimeout: setT, clearTimeout: clearT, setInterval: (f, ms) => { const id = ++seq; const again = () => { timers.push({ id, at: clock + ms, f: () => { f(); if (!gone.has(id)) again(); } }); }; again(); return id; }, clearInterval: (id) => { gone.add(id); clearT(id); },
    ResizeObserver: class { observe() {} disconnect() {} }, MutationObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} }, AbortController, navigator: { connection: null },
    console: { ...console, error: (...a) => { errors.push(a.map((x) => (x && x.stack) || String(x)).join(" ")); } }, fetch: async (url) => { asked.push(String(url)); const u = String(url), hit = Object.keys(answers).find((k) => u.startsWith(k)); const v = hit ? (typeof answers[hit] === "function" ? answers[hit](u) : answers[hit]) : u.startsWith("/api/flows/bars") ? bars(new URL(u, "https://e.test").searchParams.get("tf")) : null; return { ok: v !== null, status: v === null ? 404 : 200, json: async () => JSON.parse(JSON.stringify(v)) }; } };
  const gone = new Set();
  class D extends Date { constructor(...a) { if (a.length) super(...a); else super(clock); } static now() { return clock; } }
  Object.assign(win, { Date: D, window: win, globalThis: win, Intl, BigInt, URLSearchParams, URL, Float64Array, Uint8ClampedArray, Math, JSON, Promise, Object, Array, Number, String, Set, Map, WeakMap, Symbol, Proxy, RegExp, Error, encodeURIComponent, decodeURIComponent, isFinite, parseInt, parseFloat });
  vm.createContext(win);
  const run = (file) => vm.runInContext(files[file] !== undefined ? files[file] : readFileSync(new URL(file, JS), "utf8"), win, { filename: file });
  run("flows-ui.js");
  const UI = win.FlowsUI, loaded = new Set();
  const cssVar = (k) => TOKENS[k] || "#ff00ff";
  win.FlowsUI = Object.freeze({ ...UI, cssVar, lux: Object.freeze({}), announce: (t) => said.push(t), reduced: () => reduced, segmented: (label, items, pick) => { const n = new N("div"); n.className = "ui-seg"; items.forEach((it, i) => { const b = new N("button"); b.append(it.label); b.addEventListener("click", () => pick(i)); n.append(b); }); return n; },
    infoButton: (label, build) => { const b = new N("button"); b.className = "ui-info"; b.build = build; return b; },
    defer: (group) => { const list = layers.filter((l) => l.defer === group && l.src); return Promise.resolve().then(() => { for (const l of list) if (!loaded.has(l.src)) { if (l.lost) return new Promise(() => {}); loaded.add(l.src); run(l.src); } }); } });
  run("flows-quant-read.bundle.js"); run("flows-bars-ind.js"); run("flows-bars.js");
  const settle = async (ms = 0) => { const end = clock + ms; for (let i = 0; i < 400; i++) { await new Promise((r) => setImmediate(r)); if (frames.length) { clock += 16; for (const f of frames.splice(0)) f(clock); continue; } const due = timers.filter((t) => t.at <= Math.max(clock, end)).sort((a, b) => a.at - b.at)[0]; if (due) { clock = Math.max(clock, due.at); clearT(due.id); due.f(); continue; } if (clock < end) { clock = end; continue; } break; } };
  const page = { card, cardX };
  const events = [];
  for (const t of ["ft:expiry", "ft:odds"]) doc.addEventListener(t, (e) => events.push([t, e.detail]));
  const api = win.FlowsUI.bars.mount(host, { ticker: "SYA", bar: ctl, levels, top: 26, state: page, expiry: () => expiry, chosen: () => chosen });
  await settle(700);
  const canvas = host.querySelector(".fb-canvas");
  return {
    win, doc, host, ctl, api, canvas, page, asked, said, errors, events, settle, tokens: TOKENS, rgb,
    texts: () => (canvas.ink || []).filter((q) => q.t === "text"), ink: () => canvas.ink || [], cookie: () => jar, hash: () => location.hash,
    read: () => host.querySelector(".fb-read").textContent, pick: (name) => ctl.querySelector('[data-layer="' + name + '"]'),
    async point(x, y, type = "mouse") { canvas.fire("pointermove", { clientX: x, clientY: y, pointerId: 1, pointerType: type }); await settle(); },
    async tap(x, y, type = "mouse") { canvas.fire("pointerdown", { clientX: x, clientY: y, pointerId: 1, pointerType: type }); canvas.fire("pointerup", { clientX: x, clientY: y, pointerId: 1, pointerType: type }); await settle(); },
    async leave() { canvas.fire("pointerleave", { pointerId: 1, pointerType: "mouse" }); await settle(); },
    async press(key, more = {}) { canvas.fire("keydown", { key, ...more }); await settle(); },
    async say(type, detail) { doc.dispatchEvent({ type, detail, bubbles: true }); await settle(5); },
  };
}
