export const SCALE = Object.freeze([11, 12, 13, 15, 20, 22, 28]);
export const HERO_MIN = 34;
export const EMPTY_BELOW = 0.42;
export const PANES = ".ui-card, .ftg-card, .ft-gchart, .ft-rail, .f2-pane, .mv-panel, .pl-panel, .rt-panel, .ffx-panel, .ffx-ib-panel, .fv2-destination, .hm-kpi, .st-tile, .lx-pane";
export const SIZES = Object.freeze({ d: [1440, 900], w: [2560, 1440], t: [1024, 768], m: [390, 844] });

export const luxRead = ({ scale, hero, empty, panes }) => {
  const vw = document.documentElement.clientWidth, vh = innerHeight, out = { sizes: [], overlap: [], empty: [], faint: [], rows: [] };
  const name = (el) => { const own = el.closest("[id]"); const c = (n) => (n.id ? "#" + n.id : n.tagName.toLowerCase() + (typeof n.className === "string" && n.className ? "." + n.className.split(" ")[0] : n.className && n.className.baseVal ? "." + n.className.baseVal.split(" ")[0] : "")); return (own && own !== el ? c(own) + " " : "") + c(el); };
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !e.closest("[inert], .visually-hidden, .ui-sr, dialog:not([open]), [popover]:not(:popover-open)");
  const clipOf = (el) => {
    let box = { l: 0, t: 0, r: vw, b: vh };
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === "visible" && cs.overflowY === "visible" && cs.clipPath === "none") continue;
      const q = a.getBoundingClientRect();
      box = { l: Math.max(box.l, q.left), t: Math.max(box.t, q.top), r: Math.min(box.r, q.right), b: Math.min(box.b, q.bottom) };
    }
    return box;
  };
  const clips = new Map(), clip = (el) => { const p = el.parentElement; if (!clips.has(p)) clips.set(p, clipOf(el)); return clips.get(p); };
  const texts = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
  let node;
  while ((node = walker.nextNode())) {
    const said = node.data.trim(), el = node.parentElement;
    if (!said || !el || el.closest("option, script, style, noscript, template, title, desc, .ui-roll") || !shown(el)) continue;
    const own = el.getBoundingClientRect(), style = getComputedStyle(el);
    if (own.width <= 2 || own.height <= 2 || style.clipPath === "inset(50%)") continue;
    range.selectNodeContents(node);
    const c = clip(el);
    for (const q of range.getClientRects()) {
      const l = Math.max(q.left, c.l), r = Math.min(q.right, c.r), t = Math.max(q.top, c.t), b = Math.min(q.bottom, c.b);
      if (r - l < 2 || b - t < 3) continue;
      const cs = style, svg = el.closest("svg"), k = svg && el.getScreenCTM ? Math.hypot(el.getScreenCTM().a, el.getScreenCTM().b) : 1, size = parseFloat(cs.fontSize) * k, trim = (q.height - size * 0.74) / 2;
      texts.push({ el, said, size, l, r, t: Math.max(t, q.top + trim), b: Math.min(b, q.bottom - trim), svg: Boolean(svg) });
    }
  }
  const seenSize = new Map();
  for (const x of texts) {
    if (x.el.closest(".ui-logo, .lx-any, sup, sub") || x.size >= hero - 0.1) continue;
    const near = scale.reduce((a, v) => (Math.abs(v - x.size) < Math.abs(a - x.size) ? v : a), scale[0]);
    if (Math.abs(near - x.size) > 0.35) { const key = Math.round(x.size * 10) / 10 + "px " + name(x.el); seenSize.set(key, x.said.slice(0, 24)); }
  }
  out.sizes = [...seenSize].map(([k, v]) => k + ' "' + v + '"');
  const cells = new Map(), G = 48;
  texts.forEach((x, i) => { for (let gx = Math.floor(x.l / G); gx <= Math.floor(x.r / G); gx++) for (let gy = Math.floor(x.t / G); gy <= Math.floor(x.b / G); gy++) { const key = gx + "," + gy; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(i); } });
  const met = new Set();
  const chrome = (x) => x.el.closest(".fx-tabs, .fx-bar, dialog, [popover], .orc, .ak-dock-panel");
  const front = (x) => { const hit = document.elementFromPoint((x.l + x.r) / 2, (x.t + x.b) / 2); return !hit || hit === x.el || x.el.contains(hit) || hit.contains(x.el) || x.svg || getComputedStyle(x.el).pointerEvents === "none"; };
  for (const list of cells.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const i = Math.min(list[a], list[b]), j = Math.max(list[a], list[b]), key = i + ":" + j;
    if (met.has(key)) continue;
    met.add(key);
    const x = texts[i], y = texts[j];
    if (x.el === y.el || chrome(x) !== chrome(y)) continue;
    if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 1 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 1.5 && front(x) && front(y)) out.overlap.push(name(x.el) + ' "' + x.said.slice(0, 18) + '" over "' + y.said.slice(0, 18) + '"');
  }
  const cell = 8, reach = 14;
  for (const pane of document.querySelectorAll(panes)) {
    if (!shown(pane)) continue;
    const q = pane.getBoundingClientRect(), box = { l: Math.max(0, q.left), t: Math.max(0, q.top), r: Math.min(vw, q.right), b: Math.min(vh, q.bottom) }, w = box.r - box.l, h = box.b - box.t;
    if (w * h < 16000 || w < 80 || h < 60) continue;
    const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell), grid = new Uint8Array(cols * rows);
    const mark = (l, t, r, b) => { const x0 = Math.max(0, Math.floor((l - reach - box.l) / cell)), x1 = Math.min(cols, Math.ceil((r + reach - box.l) / cell)), y0 = Math.max(0, Math.floor((t - reach - box.t) / cell)), y1 = Math.min(rows, Math.ceil((b + reach - box.t) / cell)); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) grid[y * cols + x] = 1; };
    for (const x of texts) if (pane.contains(x.el)) mark(x.l, x.t, x.r, x.b);
    for (const e of pane.querySelectorAll("canvas, img, svg path, svg rect, svg circle, svg line, i, em")) {
      if (!shown(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 0.5) continue;
      const cs = getComputedStyle(e);
      if ((e.tagName === "I" || e.tagName === "EM") && cs.backgroundColor === "rgba(0, 0, 0, 0)" && cs.backgroundImage === "none") continue;
      if (e.ownerSVGElement && cs.fill === "none" && cs.stroke === "none") continue;
      if (e.ownerSVGElement && (cs.fill === "rgba(0, 0, 0, 0)" || cs.fill === "transparent") && cs.stroke === "none") continue;
      mark(Math.max(r.left, box.l), Math.max(r.top, box.t), Math.min(r.right, box.r), Math.min(r.bottom, box.b));
    }
    let lit = 0;
    for (const v of grid) lit += v;
    if (lit / grid.length < empty) out.empty.push(name(pane) + " " + Math.round(w) + "x" + Math.round(h) + " holds " + Math.round(100 * lit / grid.length) + "% ink");
  }
  out.texts = texts.length;
  out.overlap = [...new Set(out.overlap)];
  return out;
};

export const readWith = () => ({ scale: SCALE, hero: HERO_MIN, empty: EMPTY_BELOW, panes: PANES });

export const settled = async (page, { tries = 24, gap = 500 } = {}) => {
  let last = "", same = 0;
  for (let i = 0; i < tries && same < 3; i++) {
    await page.waitForTimeout(gap);
    const now = await page.evaluate(() => document.querySelectorAll("body *").length + ":" + document.body.innerText.length + ":" + [...document.querySelectorAll("canvas")].map((c) => c.width + "x" + c.height).join());
    same = now === last ? same + 1 : 0;
    last = now;
  }
};

export function luxFaults(read, base) {
  const bad = [];
  if (base.h1 !== 1) bad.push(`${base.h1} FIRST HEADINGS`);
  if (base.sw > base.iw + 1) bad.push(`THE PAGE SCROLLS SIDEWAYS BY ${base.sw - base.iw}px`);
  for (const q of base.clipped) bad.push("CUT: " + q);
  for (const q of base.cut) bad.push("CUT WITHOUT A TITLE: " + q);
  for (const q of base.small) bad.push("A TARGET UNDER 24px: " + q);
  for (const q of read.sizes) bad.push("OFF THE TYPE SCALE: " + q);
  for (const q of read.overlap) bad.push("TEXT OVER TEXT: " + q);
  for (const q of read.empty) bad.push("AN EMPTY PANE: " + q);
  return bad;
}
