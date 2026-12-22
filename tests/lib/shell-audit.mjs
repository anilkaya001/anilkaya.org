import { SCALE } from "./lux-audit.mjs";

export const dialogRead = () => {
  const d = [...document.querySelectorAll("dialog[open]")].pop();
  if (!d) return null;
  const vw = document.documentElement.clientWidth, vh = innerHeight, n = (v) => Math.round(v * 10) / 10;
  const box = (b) => ({ l: n(b.left), t: n(b.top), r: n(b.right), b: n(b.bottom), w: n(b.width), h: n(b.height) });
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const said = (e) => (e.getAttribute("aria-label") || e.textContent || "").trim();
  const range = document.createRange();
  const title = document.getElementById(d.getAttribute("aria-labelledby") || "") || d.querySelector("h1, h2, h3");
  let head = null;
  if (title) {
    range.selectNodeContents(title);
    const line = [...range.getClientRects()].find((q) => q.width > 1);
    const at = line && document.elementFromPoint(Math.min(line.left + 6, vw - 1), line.top + line.height / 2);
    head = { said: title.textContent.trim().slice(0, 60), size: parseFloat(getComputedStyle(title).fontSize), box: line ? box(line) : null, seen: Boolean(at && (title.contains(at) || at.contains(title))) };
  }
  const closes = [...d.querySelectorAll("button, a")].filter((b) => shown(b) && /^(close|done|cancel)\b/i.test(said(b))).map((b) => {
    const q = b.getBoundingClientRect(), style = getComputedStyle(b), cx = q.left + q.width / 2, cy = q.top + q.height / 2;
    const mine = (x, y) => { const e = document.elementFromPoint(Math.max(0, Math.min(vw - 1, x)), Math.max(0, Math.min(vh - 1, y))); return Boolean(e && (e === b || b.contains(e))); };
    const far = (dx, dy) => { let k = 0; while (k < 30 && mine(cx + dx * (k + 1), cy + dy * (k + 1))) k++; return k; };
    const reach = Math.min(far(-1, 0) + far(1, 0) + 1, far(0, -1) + far(0, 1) + 1);
    return { said: said(b).slice(0, 30), box: box(q), reach, seen: mine(cx, cy), drawn: style.fontSize === "0px" || Boolean(b.querySelector("svg")) };
  });
  const rolls = [...d.querySelectorAll("*"), d].filter((e) => shown(e) && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1);
  const cut = getComputedStyle(d).overflowY === "hidden" && d.scrollHeight > d.clientHeight + 1 ? d.scrollHeight - d.clientHeight : 0;
  let low = 0;
  const walk = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
  let node, words = 0;
  while ((node = walk.nextNode())) {
    if (!node.data.trim() || !shown(node.parentElement) || (title && title.contains(node.parentElement)) || node.parentElement.closest("button")) continue;
    range.selectNodeContents(node);
    const q = range.getBoundingClientRect();
    if (q.width < 2 || q.height < 2) continue;
    words++;
    low = Math.max(low, q.bottom);
  }
  return { id: d.id || d.className, vw, vh, box: box(d.getBoundingClientRect()), head, closes, rolls: rolls.map((e) => (e === d ? "dialog" : e.id || e.className || e.tagName)), cut, words, low: n(low), coarse: matchMedia("(pointer: coarse)").matches };
};

export function dialogFaults(r) {
  const bad = [];
  if (!r) return ["NO DIALOG IS OPEN"];
  const { vw, vh, box: q } = r;
  if (q.l < -0.6 || q.t < -0.6 || q.r > vw + 0.6 || q.b > vh + 0.6) bad.push(`IT LEAVES THE SCREEN (${q.l} ${q.t} ${q.r} ${q.b} of ${vw}x${vh})`);
  if (vw < 768 && (q.l > 0.6 || q.r < vw - 0.6 || q.b < vh - 0.6)) bad.push(`ON A PHONE IT DOES NOT SIT ON THE BOTTOM EDGE (${q.l} ${q.r} ${q.b})`);
  if (!r.head || !r.head.box) return bad.concat("IT HAS NO TITLE");
  if (Math.abs(r.head.size - 15) > 0.1) bad.push(`ITS TITLE IS ${r.head.size}px, NOT 15`);
  if (!r.head.seen) bad.push("ITS TITLE IS COVERED OR SCROLLED AWAY");
  if (r.closes.length !== 1) bad.push(`IT HAS ${r.closes.length} WAYS TO CLOSE IN SIGHT (${r.closes.map((c) => c.said).join(", ")})`);
  for (const c of r.closes.slice(0, 1)) {
    const off = (c.box.t + c.box.b) / 2 - (r.head.box.t + r.head.box.b) / 2, side = q.r - c.box.r;
    if (Math.abs(off) > 3) bad.push(`THE CLOSE STANDS ${Math.round(off)}px OFF THE TITLE'S LINE`);
    if (side < 2 || side > 22) bad.push(`THE CLOSE STANDS ${Math.round(side)}px FROM THE RIGHT EDGE`);
    if (c.reach < (r.coarse ? 42 : 24)) bad.push(`THE CLOSE IS A TARGET OF ${c.reach}px`);
    if (!c.seen) bad.push("THE CLOSE IS COVERED");
    if (!c.drawn) bad.push(`THE CLOSE IS THE WORD ${c.said}`);
  }
  if (r.rolls.length > 1) bad.push(`IT SCROLLS IN ${r.rolls.length} PLACES (${r.rolls.join(", ")})`);
  if (r.cut) bad.push(`${r.cut}px OF IT ARE CUT`);
  if (r.words && r.low < r.head.box.b + 8) bad.push("NOTHING STANDS UNDER ITS TITLE");
  return bad;
}

export const popRead = () => {
  const d = [...document.querySelectorAll(":popover-open")].pop();
  if (!d) return null;
  const vw = document.documentElement.clientWidth, vh = innerHeight, n = (v) => Math.round(v * 10) / 10;
  const box = (b) => ({ l: n(b.left), t: n(b.top), r: n(b.right), b: n(b.bottom), w: n(b.width), h: n(b.height) });
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const title = d.querySelector("h2, h3"), range = document.createRange(), sizes = new Set();
  const walk = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
  let node, out = 0;
  const q = d.getBoundingClientRect(), roll = d.scrollHeight > d.clientHeight + 1;
  while ((node = walk.nextNode())) {
    const el = node.parentElement;
    if (!node.data.trim() || !shown(el) || el.closest(".visually-hidden, .ui-sr, title, desc")) continue;
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const svg = el.closest("svg"), k = svg && el.getScreenCTM ? Math.hypot(el.getScreenCTM().a, el.getScreenCTM().b) : 1;
    sizes.add(n(parseFloat(getComputedStyle(el).fontSize) * k));
    if (r.right > q.right + 0.6 || r.left < q.left - 0.6 || (!roll && r.bottom > q.bottom + 0.6)) out++;
  }
  const closes = [...d.querySelectorAll("button")].filter((b) => shown(b) && /^close\b/i.test((b.getAttribute("aria-label") || b.textContent || "").trim())).length;
  return { vw, vh, box: box(q), title: title ? title.textContent.trim() : "", closes, sizes: [...sizes], out, roll, overflow: getComputedStyle(d).overflowY };
};

export function popFaults(r, opener) {
  if (!r) return ["NOTHING OPENED"];
  const bad = [], { vw, vh, box: q } = r, docked = vw < 600;
  if (q.l < -0.6 || q.t < -0.6 || q.r > vw + 0.6 || q.b > vh + 0.6) bad.push(`IT LEAVES THE SCREEN (${q.l} ${q.t} ${q.r} ${q.b})`);
  if (docked && (q.l > 0.6 || q.r < vw - 0.6 || q.b < vh - 0.6)) bad.push("ON A PHONE IT DOES NOT SIT ON THE BOTTOM EDGE");
  if (!docked && opener) {
    const gap = q.t >= opener.b - 1 ? q.t - opener.b : opener.t - q.b;
    if (gap < -1 || gap > 26) bad.push(`IT STANDS ${Math.round(gap)}px FROM ITS CONTROL`);
    if (opener.r < q.l - 1 || opener.l > q.r + 1) bad.push("IT DOES NOT STAND OVER OR UNDER ITS CONTROL");
  }
  if (!r.title) bad.push("IT HAS NO TITLE");
  if (r.closes !== 1) bad.push(`IT HAS ${r.closes} WAYS TO CLOSE IN SIGHT`);
  if (r.out) bad.push(`${r.out} LINES RUN OUT OF IT`);
  if (r.roll && !/auto|scroll/.test(r.overflow)) bad.push("IT IS CUT");
  for (const v of r.sizes) if (v < 33.9 && !SCALE.some((s) => Math.abs(s - v) < 0.35)) bad.push(`IT WRITES AT ${v}px, OFF THE SCALE`);
  return bad;
}

export const stripRead = ([q, deep = 44]) => {
  const d = [...document.querySelectorAll(q)].filter((e) => e.getClientRects().length && e.checkVisibility({ visibilityProperty: true })).pop();
  if (!d) return null;
  const box = d.getBoundingClientRect(), PRESS = "button, a, input, select, textarea, summary", loose = new Set(), under = [];
  const name = (e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : "");
  const kept = (e) => { for (let a = e; a; a = a.parentElement) { const c = getComputedStyle(a); if (c.touchAction === "none") return true; if (/auto|scroll/.test(c.overflowY)) return false; } return false; };
  for (let y = 1; y < deep; y += 3) for (let x = 3; x < box.width; x += 8) {
    if (y < 16 && Math.min(x, box.width - x) < 16) continue;
    const e = document.elementFromPoint(box.left + x, box.top + y);
    if (e && !(e.closest(PRESS) && d.contains(e.closest(PRESS))) && !kept(e)) loose.add(`${name(e)} at ${y}px`);
  }
  for (const c of d.querySelectorAll(PRESS)) {
    const r = c.getBoundingClientRect(), x = r.left + r.width / 2;
    if (!r.width || r.top > box.top + 60 || r.bottom < box.top || getComputedStyle(c).pointerEvents === "none" || !c.checkVisibility({ visibilityProperty: true })) continue;
    let from = box.top;
    for (let a = c.parentElement; a && a !== d; a = a.parentElement) if (getComputedStyle(a).overflowY !== "visible") from = Math.max(from, a.getBoundingClientRect().top);
    if (r.bottom < from + 4) continue;
    for (const y of [Math.max(from, r.top) + 2, (Math.max(from, r.top) + r.bottom) / 2]) { const e = document.elementFromPoint(x, y); if (!e || !(c.contains(e) || (e.closest(PRESS) && !c.contains(e.closest(PRESS))))) under.push(name(c)); }
  }
  return { loose: [...loose], under: [...new Set(under)] };
};

export function stripFaults(r) {
  if (!r) return ["NO SHEET STANDS"];
  return [...(r.loose.length ? [`THE TOP OF IT IS NOT ALL THE PULL'S (${r.loose.slice(0, 4).join(", ")})`] : []), ...(r.under.length ? [`A CONTROL LIES UNDER THE STRIP OF THE PULL (${r.under.slice(0, 4).join(", ")})`] : [])];
}

export const barRead = () => {
  const vw = document.documentElement.clientWidth, bar = document.getElementById("fxBar"), n = (v) => Math.round(v);
  if (!bar) return null;
  const b = bar.getBoundingClientRect(), shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }), range = document.createRange();
  const name = (e) => (e.id ? "#" + e.id : e.tagName.toLowerCase() + (typeof e.className === "string" && e.className ? "." + e.className.trim().split(/\s+/)[0] : ""));
  const held = [], add = (el, q, side) => { if (q.right - q.left > 1 && q.bottom - q.top > 1) held.push({ by: name(el), side, l: q.left, t: q.top, r: q.right, b: q.bottom }); };
  const clip = (el, q, stop) => { let c = { left: q.left, top: q.top, right: q.right, bottom: q.bottom }; for (let a = el; a && a !== stop; a = a.parentElement) { const s = getComputedStyle(a); if (s.overflowX === "visible" && s.overflowY === "visible") continue; const w = a.getBoundingClientRect(); c = { left: Math.max(c.left, w.left), top: Math.max(c.top, w.top), right: Math.min(c.right, w.right), bottom: Math.min(c.bottom, w.bottom) }; } return c; };
  const cut = [];
  const text = (root, side) => {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const el = node.parentElement, s = getComputedStyle(el);
      if (!node.data.trim() || !shown(el) || el.closest(".visually-hidden, .ui-sr, title, desc, option") || s.clipPath === "inset(50%)") continue;
      range.selectNodeContents(node);
      for (const q of range.getClientRects()) {
        const c = clip(el, q, document.body);
        if (q.top > b.bottom - 2 || q.bottom < 2) continue;
        if (c.right - c.left > 1 && c.bottom - c.top > 3) add(el, c, side);
        if (q.right > vw + 1) cut.push(name(el));
        else if (q.right > c.right + 1.5) { let a = el, said = false; while (a && a !== document.body && !said) { said = getComputedStyle(a).textOverflow === "ellipsis" || Boolean(a.title); a = a.parentElement; } if (!said) cut.push(name(el) + ' "' + node.data.trim().slice(0, 20) + '"'); }
      }
    }
  };
  for (const e of bar.children) if (!e.matches(".fx-bar-sp") && shown(e)) { if (e.matches("button, a, #orcSlot")) add(e, e.getBoundingClientRect(), "bar"); else text(e, "bar"); }
  const main = document.getElementById("flowsMain");
  if (main) for (const e of main.querySelectorAll("h1, h1 ~ *, [role=tablist], nav")) {
    const q = e.getBoundingClientRect();
    if (!shown(e) || e.closest("dialog, [popover], [inert]") || q.top > b.bottom - 6 || q.bottom < 2 || q.height > 90) continue;
    text(e, "row");
    for (const c of e.matches("button, a, input, select") ? [e] : e.querySelectorAll("button, a, input, select")) if (shown(c)) add(c, clip(c.parentElement, c.getBoundingClientRect(), document.body), "row");
  }
  const met = new Set();
  for (const x of held.filter((h) => h.side === "row")) for (const y of held.filter((h) => h.side === "bar")) if (Math.min(x.r, y.r) - Math.max(x.l, y.l) > 1 && Math.min(x.b, y.b) - Math.max(x.t, y.t) > 2) met.add(`${x.by} over ${y.by} at ${n(Math.max(x.l, y.l))}`);
  const reach = [];
  if (matchMedia("(pointer: coarse)").matches) for (const e of bar.querySelectorAll("button, a")) {
    if (!shown(e) || e.closest("[inert]")) continue;
    const c = e.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2, mine = (i, j) => { const at = document.elementFromPoint(i, j); return Boolean(at && e.contains(at)); };
    if (!mine(x, y)) continue;
    const far = (dx, dy) => { let k = 0; while (k < 120 && mine(x + dx * (k + 1) / 4, y + dy * (k + 1) / 4)) k++; return k / 4; };
    reach.push([name(e), far(-1, 0) + far(1, 0), far(0, -1) + far(0, 1)]);
  }
  const h1 = document.querySelector("#flowsMain h1, .fx-bar-lead h1"), q = h1 && h1.getBoundingClientRect();
  return { vw, bar: [n(b.top), n(b.bottom)], items: held.length, reach, met: [...met], cut: [...new Set(cut)], h1: q ? { said: h1.textContent.trim(), l: n(q.left), t: n(q.top), r: n(q.right), b: n(q.bottom), size: parseFloat(getComputedStyle(h1).fontSize) } : null, end: getComputedStyle(document.body).getPropertyValue("--bar-end"), wide: document.documentElement.scrollWidth - vw };
};

export function barFaults(r, inBar = true) {
  if (!r) return ["THE PAGE HAS NO BAR"];
  const bad = [];
  for (const m of r.met) bad.push("THE TITLE ROW LIES OVER THE BAR: " + m);
  for (const m of r.cut) bad.push("A LINE OF THE BAR IS CUT WITHOUT SAYING SO: " + m);
  if (r.wide > 1) bad.push(`THE PAGE SCROLLS SIDEWAYS BY ${r.wide}px`);
  for (const [who, w, h] of r.reach) if (Math.min(w, h) < 43) bad.push(`A CONTROL OF THE BAR IS TOO SMALL FOR A FINGER: ${who} ${w}x${h}`);
  if (r.h1 && inBar && (r.vw >= 1200 || r.vw < 900) && (r.h1.t < r.bar[0] - 1 || r.h1.b > r.bar[1] + 1)) bad.push(`THE TITLE STANDS OUTSIDE THE BAR (${r.h1.t} to ${r.h1.b})`);
  return bad;
}
