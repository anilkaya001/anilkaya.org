import vm from "node:vm";

const VOID = new Set(["meta", "link", "input", "br", "img", "hr", "path", "use", "source", "rect", "circle", "line", "stop"]);
const RAW = new Set(["script", "style", "title", "textarea"]);
const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'", nbsp: "\u00a0" };
const kebab = (s) => s.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());
const unescape = (s) => s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, e) => ENTITY[e]);

export class Ev {
  constructor(type, o = {}) {
    Object.assign(this, { bubbles: false, cancelable: true, defaultPrevented: false, timeStamp: Date.now(), button: 0, pointerId: 1, pointerType: "mouse", key: "", shiftKey: false, metaKey: false, ctrlKey: false, altKey: false }, o);
    this.type = type;
  }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this._stop = true; }
  stopImmediatePropagation() { this._stop = this._now = true; }
  composedPath() { return this._path || []; }
}

class Target {
  constructor() { this._l = []; }
  addEventListener(type, f, o) { if (f) this._l.push([type, f, typeof o === "object" ? o : { capture: Boolean(o) }]); }
  removeEventListener(type, f) { this._l = this._l.filter((x) => x[0] !== type || x[1] !== f); }
  _fire(e, capture) {
    for (const x of this._l.slice()) {
      if (x[0] !== e.type || Boolean(x[2].capture) !== capture) continue;
      if (x[2].once) this.removeEventListener(x[0], x[1]);
      e.currentTarget = this;
      try { if (typeof x[1] === "function") x[1].call(this, e); else x[1].handleEvent(e); } catch (wrong) { const say = this._report || (this._doc && this._doc._report); if (!say) throw wrong; say(wrong); }
      if (e._now) return;
    }
  }
  dispatchEvent(e) {
    e.target = e.target || this;
    const path = [this];
    for (let n = this.parentNode; n; n = n.parentNode) path.push(n);
    if (this._doc && this._doc._win && !path.includes(this._doc._win)) path.push(this._doc._win);
    e._path = path;
    for (const n of path.slice().reverse()) { n._fire(e, true); if (e._stop) return !e.defaultPrevented; }
    for (const n of e.bubbles ? path : [this]) {
      n._fire(e, false);
      if (n["on" + e.type]) n["on" + e.type](e);
      if (e._stop) break;
    }
    return !e.defaultPrevented;
  }
}

class PageNode extends Target {
  constructor(doc) { super(); this._doc = doc; this.childNodes = []; this.parentNode = null; }
  get parentElement() { return this.parentNode instanceof PageElement ? this.parentNode : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this._doc; }
  get ownerDocument() { return this._doc; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get children() { return this.childNodes.filter((x) => x instanceof PageElement); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children.at(-1) || null; }
  get childElementCount() { return this.children.length; }
  _beside(step) { const l = this.parentNode && this.parentNode.childNodes; return (l && l[l.indexOf(this) + step]) || null; }
  get nextSibling() { return this._beside(1); }
  get previousSibling() { return this._beside(-1); }
  get nextElementSibling() { let n = this.nextSibling; while (n && !(n instanceof PageElement)) n = n.nextSibling; return n; }
  get previousElementSibling() { let n = this.previousSibling; while (n && !(n instanceof PageElement)) n = n.previousSibling; return n; }
  _nodes(list) { return list.map((x) => (x instanceof PageNode ? x : new PageText(this._doc, String(x)))); }
  _put(n, at) {
    if (n instanceof Fragment) { for (const c of n.childNodes.slice()) this._put(c, at++); return; }
    if (n.parentNode) { const l = n.parentNode.childNodes, i = l.indexOf(n); l.splice(i, 1); if (n.parentNode === this && i < at) at--; }
    n.parentNode = this;
    this.childNodes.splice(at, 0, n);
    if (n instanceof PageElement && n.isConnected) this._doc._added(n);
  }
  append(...l) { for (const n of this._nodes(l)) this._put(n, this.childNodes.length); }
  prepend(...l) { this._nodes(l).forEach((n, i) => this._put(n, i)); }
  appendChild(n) { this.append(n); return n; }
  insertBefore(n, ref) { this._put(n, ref ? this.childNodes.indexOf(ref) : this.childNodes.length); return n; }
  replaceChildren(...l) {
    const on = this._doc.activeElement;
    for (const c of this.childNodes) c.parentNode = null;
    this.childNodes = [];
    this.append(...l);
    if (on && !on.isConnected) this._doc._active = null;
  }
  removeChild(n) { n.remove(); return n; }
  remove() { if (!this.parentNode) return; const l = this.parentNode.childNodes; l.splice(l.indexOf(this), 1); this.parentNode = null; }
  replaceWith(...l) { const p = this.parentNode, at = p.childNodes.indexOf(this); this.remove(); p._nodes(l).forEach((n, i) => p._put(n, at + i)); }
  after(...l) { const p = this.parentNode; for (const n of this._nodes(l).reverse()) p._put(n, p.childNodes.indexOf(this) + 1); }
  before(...l) { const p = this.parentNode; for (const n of this._nodes(l)) p._put(n, p.childNodes.indexOf(this)); }
  contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v) { this.replaceChildren(...(v === "" ? [] : [String(v)])); }
  *_all() { for (const c of this.childNodes) if (c instanceof PageElement) { yield c; yield* c._all(); } }
  querySelectorAll(s) { const m = compile(s), out = []; for (const e of this._all()) if (m(e)) out.push(e); return out; }
  querySelector(s) { const m = compile(s); for (const e of this._all()) if (m(e)) return e; return null; }
  getRootNode() { return this._doc; }
}

class PageText extends PageNode {
  constructor(doc, text) { super(doc); this.data = text; this.nodeType = 3; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = v; }
  get nodeValue() { return this.data; }
}

class Fragment extends PageNode {}

const compiled = new Map();
function pieces(s, mark) {
  const out = [];
  let deep = 0, quote = null, cur = "";
  for (const c of s) {
    if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c; else if (c === "(" || c === "[") deep++; else if (c === ")" || c === "]") deep--;
    if (c === mark && !deep && !quote) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
const HOLDS = { "=": (x, v) => x === v, "*=": (x, v) => x.includes(v), "^=": (x, v) => x.startsWith(v), "$=": (x, v) => x.endsWith(v), "~=": (x, v) => x.split(/\s+/).includes(v) };
const STATES = {
  "popover-open": (e) => e._pop === true, disabled: (e) => e.disabled, checked: (e) => e.checked, focus: (e) => e._doc.activeElement === e, "focus-visible": (e) => e._doc.activeElement === e,
  "first-child": (e) => e.parentNode.firstElementChild === e, "last-child": (e) => e.parentNode.lastElementChild === e, open: (e) => e.open === true, scope: () => true,
};
function simple(text) {
  const tests = [];
  let s = text, m;
  while (s) {
    if ((m = /^([a-zA-Z][\w-]*|\*)/.exec(s))) { const tag = m[1].toLowerCase(); if (tag !== "*") tests.push((e) => e.localName === tag); }
    else if ((m = /^#([\w-]+)/.exec(s))) { const id = m[1]; tests.push((e) => e.id === id); }
    else if ((m = /^\.([\w-]+)/.exec(s))) { const name = m[1]; tests.push((e) => e.classList.contains(name)); }
    else if ((m = /^\[([\w-]+)(?:([*^$~]?=)["']?([^"'\]]*)["']?)?\]/.exec(s))) { const [, a, op, v] = m; tests.push((e) => { const x = e.getAttribute(a); return x !== null && (!op || HOLDS[op](x, v)); }); }
    else if ((m = /^:(not|is|where|has)\(/.exec(s))) {
      let deep = 1, i = m[0].length;
      while (deep) { if (s[i] === "(") deep++; if (s[i] === ")") deep--; i++; }
      const body = s.slice(m[0].length, i - 1), way = m[1], inner = way === "has" ? null : compile(body);
      tests.push((e) => (way === "not" ? !inner(e) : way === "has" ? Boolean(e.querySelector(body)) : inner(e)));
      m = [s.slice(0, i)];
    } else if ((m = /^::?([\w-]+)(\([^)]*\))?/.exec(s))) { const f = STATES[m[1]] || (() => false); tests.push(f); }
    else throw new Error("a selector this page model cannot read: " + text);
    s = s.slice(m[0].length);
  }
  return (e) => tests.every((t) => t(e));
}
function compile(selector) {
  if (compiled.has(selector)) return compiled.get(selector);
  const lists = pieces(selector, ",").map((one) => {
    const parts = [];
    let way = " ";
    for (const token of one.replace(/\s*([>+~])\s*(?![^[]*\])/g, " $1 ").split(/\s+(?![^([]*[)\]])/)) {
      if (!token) continue;
      if (token === ">" || token === "+" || token === "~") { way = token; continue; }
      parts.push([way, simple(token)]);
      way = " ";
    }
    const fits = (n, i) => {
      if (!(n instanceof PageElement) || !parts[i][1](n)) return false;
      if (!i) return true;
      const step = parts[i][0];
      if (step === ">") return fits(n.parentNode, i - 1);
      if (step === "+") return fits(n.previousElementSibling, i - 1);
      const next = step === "~" ? (p) => p.previousElementSibling : (p) => p.parentNode;
      for (let p = next(n); p; p = next(p)) if (fits(p, i - 1)) return true;
      return false;
    };
    return (e) => fits(e, parts.length - 1);
  });
  const f = (e) => lists.some((l) => l(e));
  compiled.set(selector, f);
  return f;
}

function ink() {
  const log = [], marks = [], none = () => undefined, wash = () => ({ addColorStop: none }), sheet = (w, h) => ({ data: new Uint8ClampedArray(4 * w * h) });
  const own = {
    log, fillStyle: "", globalAlpha: 1, measureText: (s) => ({ width: 6 * String(s).length }), getImageData: (x, y, w, h) => sheet(w, h), createImageData: sheet,
    marks, moveTo: (x, y) => { own.from = [x, y]; }, lineTo: (x, y) => { own.to = [x, y]; }, stroke: () => { if (own.from && own.to) marks.push({ kind: "line", at: [...own.from, ...own.to], tone: own.strokeStyle }); own.from = own.to = null; },
    strokeRect: (x, y, w, h) => { marks.push({ kind: "box", at: [x, y, w, h], tone: own.strokeStyle }); }, drawImage: (image, x, y, w) => { marks.push({ kind: "light", x: x + w / 2, y: y + w / 2, r: w / 2, a: own.globalAlpha }); },
    said: [], fillText: (t) => { own.said.push(String(t)); }, clearRect: () => { log.length = 0; marks.length = 0; own.said.length = 0; }, fillRect: (x, y, w, h) => { log.push({ x, y, w, h, tone: own.fillStyle, a: own.globalAlpha }); },
  };
  return new Proxy(own, { get: (o, k) => (k in o ? o[k] : /Gradient$|Pattern$/.test(String(k)) ? wash : none), set: (o, k, v) => { o[k] = v; return true; } });
}

class PageElement extends PageNode {
  constructor(doc, tag) {
    super(doc);
    Object.assign(this, { localName: tag.toLowerCase(), tagName: tag.toUpperCase(), nodeType: 1, _a: new Map(), scrollTop: 0, scrollLeft: 0 });
    const el = this, styles = new Map(), own = { setProperty: (k, v) => { styles.set(k, String(v)); }, getPropertyValue: (k) => styles.get(k) || "", removeProperty: (k) => { styles.delete(k); } };
    this.style = new Proxy(own, { get: (t, k) => (k in t ? t[k] : styles.get(kebab(String(k))) || ""), set: (t, k, v) => { styles.set(kebab(String(k)), String(v)); return true; } });
    this.dataset = new Proxy({}, {
      get: (_, k) => { const v = el.getAttribute("data-" + kebab(String(k))); return v === null ? undefined : v; },
      set: (_, k, v) => { el.setAttribute("data-" + kebab(k), v); return true; },
      deleteProperty: (_, k) => { el.removeAttribute("data-" + kebab(k)); return true; },
      has: (_, k) => el.hasAttribute("data-" + kebab(k)),
    });
    const names = () => (this.getAttribute("class") || "").split(/\s+/).filter(Boolean);
    this.classList = {
      contains: (c) => names().includes(c), add: (...x) => this.setAttribute("class", [...new Set([...names(), ...x])].join(" ")), remove: (...x) => this.setAttribute("class", names().filter((c) => !x.includes(c)).join(" ")),
      toggle: (c, force) => { const on = force === undefined ? !names().includes(c) : force; if (on) this.classList.add(c); else this.classList.remove(c); return on; },
    };
    if (["input", "select", "textarea"].includes(this.localName)) this._v = "";
  }
  get attributes() { return [...this._a].map(([name, value]) => ({ name, value })); }
  getAttribute(k) { return this._a.has(k) ? this._a.get(k) : null; }
  setAttribute(k, v) { this._a.set(k, String(v)); }
  setAttributeNS(_, k, v) { this.setAttribute(k, v); }
  removeAttribute(k) { this._a.delete(k); }
  hasAttribute(k) { return this._a.has(k); }
  toggleAttribute(k, force) { const on = force === undefined ? !this._a.has(k) : Boolean(force); if (on && !this._a.has(k)) this._a.set(k, ""); if (!on) this._a.delete(k); return on; }
  get className() { return this.getAttribute("class") || ""; }
  set className(v) { this.setAttribute("class", v); }
  get tabIndex() { return this._a.has("tabindex") ? Number(this._a.get("tabindex")) : ["a", "button", "input", "select"].includes(this.localName) ? 0 : -1; }
  set tabIndex(v) { this.setAttribute("tabindex", v); }
  get value() { return this.localName === "option" ? this.getAttribute("value") || this.textContent : this._v; }
  set value(v) { this._v = String(v); }
  matches(s) { return compile(s)(this); }
  closest(s) { const m = compile(s); for (let n = this; n instanceof PageElement; n = n.parentNode) if (m(n)) return n; return null; }
  _shown() { for (let n = this; n instanceof PageElement; n = n.parentNode) if (n.hidden || (n.localName === "dialog" && !n.open)) return false; return this.isConnected; }
  _box() { return this._shown() ? this._doc._layout(this) : [0, 0, 0, 0]; }
  getBoundingClientRect() { const [x, y, w, h] = this._box(); return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }; }
  getClientRects() { return [this.getBoundingClientRect()]; }
  get innerText() { return this.textContent; }
  set innerHTML(v) { this.replaceChildren(...parse(this._doc, v)); }
  focus() {
    const was = this._doc.activeElement;
    if (!this._shown() || was === this) return;
    this._doc._active = this;
    if (was && was !== this._doc.body) { was.dispatchEvent(new Ev("blur", { relatedTarget: this })); was.dispatchEvent(new Ev("focusout", { bubbles: true, relatedTarget: this })); }
    this.dispatchEvent(new Ev("focus"));
    this.dispatchEvent(new Ev("focusin", { bubbles: true }));
  }
  blur() { if (this._doc.activeElement !== this) return; this._doc._active = null; this.dispatchEvent(new Ev("blur")); }
  click() { this.dispatchEvent(new Ev("click", { bubbles: true })); }
  scrollTo(o) { if (o) this.scrollTop = o.top || 0; }
  hasPointerCapture() { return true; }
  animate() { return { cancel() { return undefined; }, finished: Promise.resolve() }; }
  getAnimations() { return []; }
  attachShadow() { return new Fragment(this._doc); }
  showModal() { this.open = true; this.setAttribute("open", ""); }
  close() { if (!this.open) return; this.open = false; this.removeAttribute("open"); this._doc._later(() => this.dispatchEvent(new Ev("close"))); }
  showPopover() { this._pop = true; this.dispatchEvent(new Ev("toggle", { newState: "open" })); }
  hidePopover() { this._pop = false; this.dispatchEvent(new Ev("toggle", { newState: "closed" })); }
  getContext() { return this._ctx || (this._ctx = ink()); }
  cloneNode(deep) { const e = new PageElement(this._doc, this.localName); for (const [k, v] of this._a) e.setAttribute(k, v); if (deep) e.append(...this.childNodes.map((c) => (c instanceof PageElement ? c.cloneNode(true) : new PageText(this._doc, c.data)))); return e; }
}
for (const k of ["scrollIntoView", "select", "setSelectionRange", "setPointerCapture", "releasePointerCapture"]) PageElement.prototype[k] = function still() { return undefined; };
for (const k of ["id", "title", "href", "src", "type", "name", "rel", "role", "placeholder", "download", "lang", "popover"]) Object.defineProperty(PageElement.prototype, k, { get() { return this.getAttribute(k) || ""; }, set(v) { this.setAttribute(k, v); } });
for (const k of ["hidden", "disabled", "inert"]) Object.defineProperty(PageElement.prototype, k, { get() { return this.hasAttribute(k); }, set(v) { this.toggleAttribute(k, v); } });
for (const [k, at] of [["offsetTop", 1], ["offsetWidth", 2], ["clientWidth", 2], ["scrollWidth", 2], ["offsetHeight", 3], ["clientHeight", 3], ["scrollHeight", 3]]) Object.defineProperty(PageElement.prototype, k, { get() { return this._box()[at]; } });

function parse(doc, html) {
  const root = new Fragment(doc), stack = [root];
  let i = 0;
  while (i < html.length) {
    const top = stack.at(-1);
    if (html[i] !== "<") {
      const end = html.indexOf("<", i), text = unescape(html.slice(i, end < 0 ? html.length : end));
      if (text) top.append(new PageText(doc, text));
      i = end < 0 ? html.length : end;
      continue;
    }
    if (html.startsWith("<!", i)) { i = html.indexOf(">", i) + 1; continue; }
    if (html[i + 1] === "/") {
      const end = html.indexOf(">", i), tag = html.slice(i + 2, end).trim().toLowerCase();
      while (stack.length > 1 && stack.pop().localName !== tag);
      i = end + 1;
      continue;
    }
    const m = /^<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/.exec(html.slice(i, i + 9000));
    if (!m) throw new Error("markup this page model cannot read: " + html.slice(i, i + 80));
    const e = new PageElement(doc, m[1]);
    for (const a of m[2].matchAll(/([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) e.setAttribute(a[1], unescape(a[2] ?? a[3] ?? a[4] ?? ""));
    top.append(e);
    i += m[0].length;
    if (RAW.has(e.localName)) {
      const end = html.indexOf("</" + e.localName, i), text = html.slice(i, end);
      if (text) e.append(new PageText(doc, text));
      i = html.indexOf(">", end) + 1;
    } else if (!m[3] && !VOID.has(e.localName)) stack.push(e);
  }
  return root.childNodes.slice();
}

export function boot({ html, url, answers, files, size = [1440, 900], touch = false, cookie = "", styles = {}, layout, skip = /flows-early|flows-glass|flows-dock/ }) {
  const doc = new PageNode(null), win = new Target(), asked = [], errors = [], left = [], saved = [], wrote = [], timers = new Map();
  let ended = false, jar = cookie, context = null;
  const guard = (f) => (...a) => { if (ended) return; try { f(...a); } catch (e) { errors.push(e.stack || String(e)); } };
  const later = (f, ms = 0, ...a) => { const t = setTimeout(guard(() => { timers.delete(t); f(...a); }), ms); timers.set(t, Date.now() + ms); return t; };
  const every = (f, ms) => { const t = setInterval(guard(f), ms); timers.set(t, Infinity); return t; };
  const stop = (t) => { clearTimeout(t); timers.delete(t); };
  const run = (src) => {
    const at = new URL(src, url).pathname, text = files(at);
    if (text === null) return false;
    try { vm.runInContext(text, context, { filename: at }); } catch (e) { errors.push(at + ": " + (e.stack || e)); }
    return true;
  };
  Object.assign(doc, {
    _doc: doc, _win: win, _active: null, _report: (e) => errors.push(e.stack || String(e)), _layout: layout, _later: later, nodeType: 9, readyState: "complete", visibilityState: "visible", hidden: false, styleSheets: [],
    _added(n) {
      if (!doc._up) return;
      for (const e of [n, ...n._all()]) {
        if (e._ran) continue;
        if (e.localName === "script" && e.src) { e._ran = true; later(() => e.dispatchEvent(new Ev(run(e.src) ? "load" : "error"))); }
        if (e.localName === "link") { e._ran = true; later(() => e.dispatchEvent(new Ev("load"))); }
      }
    },
    fonts: { ready: Promise.resolve(), addEventListener() { return undefined; }, check: () => true },
    createElement: (t) => new PageElement(doc, t), createElementNS: (_, t) => new PageElement(doc, t), createTextNode: (t) => new PageText(doc, String(t)), createDocumentFragment: () => new Fragment(doc),
    createRange: () => ({ selectNodeContents: () => undefined, setStart: () => undefined, setEnd: () => undefined, getBoundingClientRect: () => ({ left: 0, right: 40, top: 0, bottom: 12, width: 40, height: 12 }), getClientRects: () => [] }),
    getElementById: (id) => { for (const e of doc._all()) if (e.id === id) return e; return null; }, elementFromPoint: () => null, getAnimations: () => [],
  });
  Object.defineProperty(doc, "activeElement", { get: () => (doc._active && doc._active.isConnected ? doc._active : doc.body) });
  Object.defineProperty(doc, "cookie", {
    get: () => jar,
    set: (v) => {
      wrote.push(v);
      const [pair, ...rest] = v.split(";"), name = pair.split("=")[0], list = jar.split("; ").filter((c) => c && !c.startsWith(name + "="));
      if (!/max-age=0\b/i.test(rest.join(";"))) list.push(pair.trim());
      jar = list.join("; ");
    },
  });
  doc.append(...parse(doc, html));
  doc.documentElement = doc.children[0];
  doc.head = doc.querySelector("head");
  doc.body = doc.querySelector("body");

  const place = new URL(url), stack = [{ url: place.href, state: null }];
  let at = 0;
  const seat = (fire) => { place.href = stack[at].url; if (fire) later(() => win.dispatchEvent(new Ev("popstate", { state: stack[at].state }))); };
  const step = (s, u) => ({ url: new URL(u ?? place.href, place.href).href, state: s });
  let bound = null;
  const slow = (n, f) => later(() => (n ? slow(n - 1, f) : f()));
  const go = (by) => { const to = (bound ?? at) + by; if (!stack[to]) return; bound = to; slow(4, () => { if (bound === to) bound = null; at = to; seat(false); win.dispatchEvent(new Ev("popstate", { state: stack[at].state })); }); };
  const location = {
    get href() { return place.href; }, set href(v) { left.push(v); },
    get hash() { return place.hash; }, set hash(v) { const next = new URL(place.href); next.hash = v; if (next.href === place.href) return; stack.splice(at + 1); stack.push({ url: next.href, state: null }); at++; seat(true); },
    get pathname() { return place.pathname; }, get search() { return place.search; }, get origin() { return place.origin; }, get protocol() { return place.protocol; }, get host() { return place.host; }, get hostname() { return place.hostname; },
    assign(v) { left.push(v); }, reload() { left.push("reload"); }, toString: () => place.href,
  };
  const history = {
    get length() { return stack.length; }, get state() { return stack[at].state; },
    pushState(s, _, u) { stack.splice(at + 1); stack.push(step(s, u)); at++; seat(false); }, replaceState(s, _, u) { stack[at] = step(s, u); seat(false); },
    back() { go(-1); }, forward() { go(1); },
  };
  const clause = (c) => {
    const m = /(max|min)-(width|height):\s*([\d.]+)px/.exec(c);
    if (m) { const v = size[m[2] === "width" ? 0 : 1]; return m[1] === "max" ? v <= Number(m[3]) : v >= Number(m[3]); }
    return /pointer: coarse|hover: none/.test(c) ? touch : /reduced-motion: reduce/.test(c);
  };
  const watch = (say) => class { constructor(f) { this.f = f; this.held = new Map(); } observe(e) { const size = () => String(e._box().slice(2)); if (this.held.get(e) === size()) return; this.held.set(e, size()); later(() => this.f([say(e)], this)); } unobserve(e) { this.held.delete(e); } disconnect() { this.held.clear(); } };
  class PageURL extends URL { static createObjectURL(b) { saved.push(b); return "blob:page"; } static revokeObjectURL() { return undefined; } }
  Object.assign(win, {
    _report: doc._report, window: win, self: win, document: doc, location, history, innerWidth: size[0], innerHeight: size[1], devicePixelRatio: 1, performance, console, Blob, Intl, URLSearchParams, AbortController, AbortSignal, Response, Headers, TextEncoder, TextDecoder, structuredClone, queueMicrotask, URL: PageURL,
    navigator: { userAgent: "node", onLine: true, connection: { saveData: false }, clipboard: { writeText: async (t) => { win._clip = t; } } },
    matchMedia: (q) => ({ matches: q.split(",").some((p) => p.split(" and ").every(clause)), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }),
    setTimeout: later, clearTimeout: stop, setInterval: every, clearInterval: stop, requestAnimationFrame: (f) => later(() => f(performance.now())), cancelAnimationFrame: stop, requestIdleCallback: (f) => later(() => f({ timeRemaining: () => 9, didTimeout: false }), 4), cancelIdleCallback: stop,
    getComputedStyle: () => new Proxy({}, { get: (_, k) => (k === "getPropertyValue" ? (n) => (styles[n] || (/^--sc-/.test(n) ? n : "rgba(200,200,200,0.5)")) : "") }),
    ResizeObserver: watch((e) => ({ target: e, contentRect: { width: e._box()[2], height: e._box()[3] } })), IntersectionObserver: watch((e) => ({ target: e, isIntersecting: true, intersectionRatio: 1, boundingClientRect: e.getBoundingClientRect() })),
    MutationObserver: class { observe() { return undefined; } disconnect() { return undefined; } takeRecords() { return []; } },
    Node: PageNode, Element: PageElement, HTMLElement: PageElement, HTMLInputElement: PageElement, SVGElement: PageElement, Event: Ev, CustomEvent: Ev, KeyboardEvent: Ev, PointerEvent: Ev, CSS: { supports: () => false, escape: (s) => s },
    Path2D: class { moveTo() { return undefined; } lineTo() { return undefined; } arc() { return undefined; } rect() { return undefined; } closePath() { return undefined; } }, scrollTo: () => undefined,
    fetch: async (u, o = {}) => {
      const to = new URL(typeof u === "string" ? u : u.url, url);
      asked.push(to.pathname + to.search);
      const got = await answers(to, o);
      return new Response(JSON.stringify(got.body ?? {}), { status: got.status || 200, headers: { "content-type": "application/json", ...got.headers } });
    },
  });
  for (const k of ["addEventListener", "removeEventListener", "dispatchEvent"]) win[k] = Target.prototype[k].bind(win);
  context = vm.createContext(win);
  vm.runInContext("globalThis.window = globalThis; globalThis.self = globalThis;", context);
  doc._up = true;
  for (const s of doc.querySelectorAll("script")) {
    if (!s.src) continue;
    s._ran = true;
    if (skip.test(s.src)) continue;
    doc.currentScript = s;
    run(s.src);
  }
  doc.currentScript = null;
  doc.dispatchEvent(new Ev("DOMContentLoaded", { bubbles: true }));
  win.dispatchEvent(new Ev("load"));
  return { win, doc, asked, errors, left, saved, wrote, history, location, jar: () => jar, $: (s) => doc.querySelector(s), $$: (s) => doc.querySelectorAll(s), idle: () => [...timers.values()].every((due) => due > Date.now() + 40), end() { ended = true; for (const t of timers.keys()) clearTimeout(t); timers.clear(); } };
}
