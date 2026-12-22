import { readFileSync } from "node:fs";
import vm from "node:vm";

const JS = new URL("../../assets/js/", import.meta.url);

class Style {
  constructor() { this.map = new Map(); }
  setProperty(k, v) { this.map.set(k, String(v)); }
  getPropertyValue(k) { return this.map.get(k) || ""; }
}

export class Node {
  constructor(tag, text = null) {
    this.tag = tag; this.data = text; this.kids = []; this.attrs = new Map(); this.parent = null; this.style = new Style(); this.dataset = {};
    this.clientWidth = 0; this.clientHeight = 0; this.className = "";
    this.classList = { add: (c) => { this.className = (this.className + " " + c).trim(); }, remove: (c) => { this.className = this.className.split(" ").filter((x) => x && x !== c).join(" "); }, contains: (c) => this.className.split(" ").includes(c) };
  }
  append(...list) { for (const x of list) { const n = x instanceof Node ? x : new Node("#text", String(x)); n.parent = this; this.kids.push(n); } }
  replaceChildren(...list) { this.kids = []; this.append(...list); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === "class") this.className = String(v); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  addEventListener() {}
  closest() { return null; }
  querySelector(q) { return this.all(q)[0] || null; }
  querySelectorAll(q) { return this.all(q); }
  all(q) {
    const want = q.startsWith(".") ? (n) => n.className.split(" ").includes(q.slice(1)) : (n) => n.tag === q, out = [];
    const walk = (n) => { for (const k of n.kids) { if (k.tag !== "#text" && want(k)) out.push(k); walk(k); } };
    walk(this);
    return out;
  }
  get textContent() { return this.tag === "#text" ? this.data : this.kids.map((k) => k.textContent).join(""); }
  set textContent(v) { this.replaceChildren(String(v)); }
  getContext() { return this.ctx || (this.ctx = recorder()); }
  getBoundingClientRect() { return { left: 0, top: 0, right: this.clientWidth, bottom: this.clientHeight, width: this.clientWidth, height: this.clientHeight }; }
}

export function recorder() {
  const calls = [];
  const none = () => {}, wash = () => ({ addColorStop: none }), idle = Object.fromEntries(["beginPath", "closePath", "moveTo", "lineTo", "arc", "ellipse", "rect", "fill", "stroke", "clip", "save", "restore", "translate", "scale", "rotate", "setTransform", "clearRect", "strokeRect", "quadraticCurveTo", "bezierCurveTo", "drawImage", "putImageData", "fillText", "setLineDash"].map((k) => [k, none]));
  return { ...idle, createRadialGradient: wash, createLinearGradient: wash, createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * w * h) }), measureText: (t) => ({ width: 7 * String(t).length }), calls, globalAlpha: 1, fillStyle: "", fillRect(x, y, w, h) { calls.push({ x, y, w, h, a: this.globalAlpha, fill: this.fillStyle }); }, getImageData: () => ({ data: [1, 2, 3, 255] }) };
}

export function bootLux(patches = [], { tokens = {}, reduced = true, files = [], more = {} } = {}) {
  const body = new Node("body");
  body.dataset.lux = "1";
  const document = {
    body, documentElement: new Node("html"), styleSheets: [], getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {},
    createElement: (t) => new Node(t), createElementNS: (ns, t) => new Node(t),
    createRange: () => { let held = null; return { selectNodeContents(n) { held = n; }, getBoundingClientRect: () => (held ? held.getBoundingClientRect() : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }) }; },
  };
  const win = { matchMedia: () => ({ matches: reduced, addEventListener() {}, addListener() {} }), addEventListener() {}, location: { pathname: "/flows/" }, devicePixelRatio: 1, innerWidth: 1440, innerHeight: 900 };
  const ctx = {
    window: win, document, Node, Element: Node, Intl, console, setTimeout, clearTimeout, requestAnimationFrame: (f) => { f(); return 1; }, navigator: {}, performance: { now: () => 0 }, BigInt, NodeFilter: {},
    getComputedStyle: () => ({ getPropertyValue: (k) => tokens[k] || k }), addEventListener() {}, matchMedia: win.matchMedia,
  };
  win.window = win;
  win.document = document;
  vm.createContext(ctx);
  let kernel = readFileSync(new URL("flows-ui.js", JS), "utf8");
  for (const [from, to] of more["flows-ui.js"] || []) {
    if (kernel.split(from).length !== 2) throw new Error("mutant anchor must occur exactly once in flows-ui.js: " + from.slice(0, 80));
    kernel = kernel.replace(from, () => to);
  }
  vm.runInContext('"use strict";\n' + kernel, ctx);
  let text = readFileSync(new URL("flows-lux.js", JS), "utf8");
  for (const [from, to] of patches) {
    if (text.split(from).length !== 2) throw new Error("mutant anchor must occur exactly once in flows-lux.js: " + from.slice(0, 80));
    text = text.replace(from, () => to);
  }
  vm.runInContext(text, ctx);
  for (const file of files) {
    if (typeof file === "function") { file(win); continue; }
    let own = readFileSync(new URL(file, JS), "utf8");
    for (const [from, to] of more[file] || []) {
      if (own.split(from).length !== 2) throw new Error("mutant anchor must occur exactly once in " + file + ": " + from.slice(0, 80));
      own = own.replace(from, () => to);
    }
    vm.runInContext(own, ctx);
  }
  return { UI: win.FlowsUI, lux: win.FlowsUI.lux, host: (w, h) => { const n = new Node("div"); n.clientWidth = w; n.clientHeight = h; return n; } };
}
