export const VIEWPORTS = Object.freeze([[1440, 820], [1024, 768], [390, 844]]);

export const SCROLLS = Object.freeze({ strategy: [1440, 1024, 390], ticker: [390], view: [390], atlas: [390], about: [1440, 1024, 390] });

export const scrollsAt = (id, width) => (SCROLLS[id] || []).includes(width);

export const TABLISTS = Object.freeze({ events: ".fd-tabs", overview: '#hmPager, .flows-main [role="tablist"]' });

export const tabNames = (selector) => {
  const lists = [...document.querySelectorAll(selector || '.flows-main [role="tablist"]')]
    .filter((l) => l.getClientRects().length && getComputedStyle(l).visibility !== "hidden" && !l.closest("[inert]"));
  const list = lists[0];
  if (!list) return [];
  list.setAttribute("data-d2-tabs", "");
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  if (!tabs.length) for (const b of list.querySelectorAll("button")) { b.setAttribute("data-d2-tab", ""); tabs.push(b); }
  return tabs.map((t) => t.textContent.trim().replace(/\s+/g, " ").slice(0, 40));
};

export const pressTab = (index) => {
  const tab = document.querySelectorAll('[data-d2-tabs] [role="tab"], [data-d2-tabs] [data-d2-tab]')[index];
  if (tab) tab.click();
  return Boolean(tab);
};

export const audit = (within) => {
  const vw = document.documentElement.clientWidth;
  const pathOf = (el) => {
    const bits = [];
    for (let a = el, n = 0; a && a !== document.body && n < 4; a = a.parentElement, n++) {
      bits.unshift(a.tagName.toLowerCase() + (a.id ? "#" + a.id : "") + (a.classList.length ? "." + [...a.classList].slice(0, 2).join(".") : ""));
    }
    return bits.join(">");
  };
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !e.closest("[inert], .visually-hidden, dialog:not([open])");
  const tinyBox = (e) => { const r = e.getBoundingClientRect(); return r.width <= 2 || r.height <= 2; };
  const clipped = [];
  const cut = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.data.trim()) continue;
    const el = node.parentElement;
    if (!el || el.closest("svg, select, option, script, style, noscript, template, .ui-roll, [data-d2-free]") || !shown(el)) continue;
    if (within && !el.closest(within)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
    if (!rects.length) continue;
    const box = { top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)), left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)) };
    const slack = Math.max(2, 0.24 * parseFloat(getComputedStyle(el).fontSize));
    let ellipsis = false, clamp = false, hid = false;
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.textOverflow === "ellipsis") ellipsis = true;
      if (cs.webkitLineClamp && cs.webkitLineClamp !== "none") clamp = true;
      const ox = cs.overflowX, oy = cs.overflowY;
      if (ox === "visible" && oy === "visible") continue;
      if (tinyBox(a)) { hid = true; break; }
      const r = a.getBoundingClientRect();
      const scrollY = oy === "auto" || oy === "scroll", scrollX = ox === "auto" || ox === "scroll";
      const over = Math.max(box.bottom - r.bottom, r.top - box.top);
      const side = Math.max(box.right - r.right, r.left - box.left);
      if (cs.flexWrap === "wrap" && cs.display.includes("flex") && (box.top >= r.bottom - 0.5 || box.bottom <= r.top + 0.5)) { hid = true; break; }
      if (!scrollY && oy !== "visible" && over > slack && !clamp) { clipped.push(`${pathOf(el)} "${node.data.trim().slice(0, 24)}" cut ${Math.round(over)}px by ${pathOf(a)}`); break; }
      if (!scrollX && ox !== "visible" && side > 1.5) {
        if (ellipsis || clamp) { if (!el.closest("[title], [aria-label], [data-tip]") && el.scrollWidth > el.clientWidth + 1) cut.push(pathOf(el)); }
        else clipped.push(`${pathOf(el)} "${node.data.trim().slice(0, 24)}" cut ${Math.round(side)}px sideways by ${pathOf(a)}`);
        break;
      }
      if (scrollY || scrollX) break;
    }
    void hid;
  }
  const controls = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [role=radio]")]
    .filter((e) => shown(e) && !e.disabled && e.getAttribute("aria-disabled") !== "true" && !tinyBox(e) && (!within || e.closest(within)));
  const scrolledOut = (e, cx, cy) => {
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (!/auto|scroll/.test(cs.overflowY + cs.overflowX)) continue;
      if (a.scrollHeight <= a.clientHeight + 1 && a.scrollWidth <= a.clientWidth + 1) continue;
      const q = a.getBoundingClientRect();
      if (cy - 12 < q.top || cy + 12 > q.bottom || cx - 12 < q.left || cx + 12 > q.right) return true;
    }
    return false;
  };
  const hit = (e, x, y) => { const at = document.elementFromPoint(x, y); return !!at && (at === e || e.contains(at) || at.contains(e) && at.closest("label") !== null); };
  const inSentence = (e) => e.tagName === "A" && getComputedStyle(e).display.startsWith("inline") && [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.data.trim().length > 1);
  const small = [];
  const under44 = [];
  let marks = 0;
  for (const e of controls) {
    const r = e.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > vw) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const reach = (d) => hit(e, cx - d, cy) && hit(e, cx + d, cy) && hit(e, cx, cy - d) && hit(e, cx, cy + d);
    if (e.closest("svg")) { if (r.width < 24 || r.height < 24) marks++; continue; }
    if (scrolledOut(e, cx, cy)) continue;
    if ((r.width < 24 || r.height < 24) && !inSentence(e) && !reach(11.5)) small.push(`${pathOf(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if ((r.width < 44 || r.height < 44) && !inSentence(e) && !reach(21.5)) under44.push(pathOf(e));
  }
  const d = document.documentElement;
  return {
    h1: document.querySelectorAll("h1").length,
    sw: d.scrollWidth, iw: vw, sh: d.scrollHeight, ih: innerHeight,
    clipped, cut: [...new Set(cut)], small, marks, under44: under44.length, controls: controls.length,
    design: document.body.getAttribute("data-design"),
  };
};

export const focusAudit = (limit) => {
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest("[inert], .visually-hidden, dialog:not([open])");
  const all = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=tab], [role=radio], [tabindex='0']")]
    .filter((e) => shown(e) && !e.disabled && e.getBoundingClientRect().width > 2);
  const step = Math.max(1, Math.ceil(all.length / limit));
  const bad = [];
  let seen = 0;
  const was = document.activeElement;
  for (let i = 0; i < all.length; i += step) {
    const e = all[i];
    const before = getComputedStyle(e).boxShadow;
    const kids = [...e.querySelectorAll("*")].slice(0, 6);
    const paint = () => kids.map((k) => { const c = getComputedStyle(k); return c.stroke + c.strokeWidth + c.outlineStyle + c.boxShadow + c.fill; }).join("|");
    const drawn = paint();
    e.focus({ preventScroll: true });
    if (document.activeElement !== e) continue;
    seen++;
    const ring = (n) => { const cs = getComputedStyle(n); return (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1.5 && !/rgba\([^)]*,\s*0\)$/.test(cs.outlineColor)) || cs.boxShadow !== "none" && n === e && cs.boxShadow !== before; };
    let ok = ring(e) || paint() !== drawn;
    for (let a = e.parentElement, n = 0; !ok && a && n < 6; a = a.parentElement, n++) {
      const cs = getComputedStyle(a);
      if (a.matches(":focus-within") && (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1.5 || /\b2px\b/.test(cs.boxShadow))) ok = true;
    }
    if (!ok) bad.push(e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.classList.length ? "." + [...e.classList].slice(0, 2).join(".") : ""));
  }
  if (was && was.focus) was.focus({ preventScroll: true }); else if (document.activeElement) document.activeElement.blur();
  return { seen, bad: [...new Set(bad)] };
};

export const FLOATS = 'dialog[open], [popover]:popover-open, .ft-sheet, .ak-dock.is-open .ak-dock-panel';
export const FLOAT_GAP = 8;

export const openDialogs = () => {
  let opened = 0;
  for (const d of document.querySelectorAll("dialog")) {
    if (d.open) continue;
    try { d.showModal(); opened++; } catch (error) { continue; }
  }
  return opened;
};

export const closeFloats = () => {
  for (const d of [...document.querySelectorAll("dialog[open]")].reverse()) d.close();
  for (const p of document.querySelectorAll("[popover]:popover-open")) p.hidePopover();
  const x = document.querySelector(".ak-dock.is-open .ak-dock-close");
  if (x) x.click();
};

export const pressFirst = (how) => {
  const shown = (b) => b.getClientRects().length && getComputedStyle(b).visibility !== "hidden" && !b.disabled && !b.closest("[inert], dialog, [popover], .ak-dock-panel, .ft-sheet");
  const pool = how.selector ? [...document.querySelectorAll(how.selector)] : [...document.querySelectorAll(".flows-main button")].filter((b) => new RegExp(how.text, "i").test(b.textContent.trim()));
  const b = pool.find(shown);
  if (!b) return null;
  b.click();
  return (b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30) || b.className;
};

export const floatRead = ({ selector, rim, material }) => {
  const body = getComputedStyle(document.body);
  const urlOf = (value) => { const m = /url\("?([^")]+)"?\)/.exec(value || ""); return m ? m[1] : ""; };
  const want = urlOf(body.getPropertyValue("--gl-rim-" + rim));
  const probe = document.createElement("i");
  probe.style.cssText = `position:absolute;visibility:hidden;background:var(${material})`;
  document.body.append(probe);
  const tint = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const name = (el) => (el.id ? "#" + el.id : el.tagName.toLowerCase()) + (el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : "");
  const under = (el, r) => {
    if (r.height < 12 || r.width < 12) return "";
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2));
    for (const [x, y, side] of [[cx, r.top + 4, "top"], [cx, r.bottom - 4, "bottom"], [r.left + 4, cy, "left"], [r.right - 4, cy, "right"]]) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit && hit !== el && !el.contains(hit)) return `${side} edge under ${name(hit)}`;
    }
    if (el.matches("dialog[open], :popover-open")) return "";
    const level = (n) => { for (let a = n; a && a !== document.body; a = a.parentElement) { const z = parseInt(getComputedStyle(a).zIndex, 10); if (z === z) return z; } return 0; };
    for (const bar of document.querySelectorAll(".fx-tabs, .fx-bar")) {
      const q = bar.getBoundingClientRect();
      if (!q.height || getComputedStyle(bar).visibility === "hidden" || bar.contains(el) || el.contains(bar)) continue;
      const over = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top), wide = Math.min(r.right, q.right) - Math.max(r.left, q.left);
      if (over > 2 && wide > 2 && level(bar) > level(el)) return `${q.top > r.top ? "bottom" : "top"} edge under ${name(bar)}`;
    }
    return "";
  };
  const out = [];
  for (const el of document.querySelectorAll(selector)) {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4) continue;
    let edge = null;
    for (const box of [el, ...el.querySelectorAll("*")]) {
      if (box.scrollHeight <= box.clientHeight + 1) continue;
      const flow = getComputedStyle(box).overflowY;
      if (flow !== "auto" && flow !== "scroll") continue;
      const q = box.getBoundingClientRect();
      if (q.height < 4) continue;
      const d = box === el ? 0 : Math.round(Math.min(q.top - r.top, r.bottom - q.bottom) * 10) / 10;
      edge = edge === null ? d : Math.min(edge, d);
    }
    out.push({
      el: name(el), edge, tint: s.backgroundColor === tint, rim: want !== "" && urlOf(s.borderImageSource) === want, bare: s.borderImageSource === "none",
      frost: (s.backdropFilter || s.webkitBackdropFilter || "none") !== "none",
      radii: [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map((v) => parseFloat(v)),
      gaps: [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].map((v) => Math.round(v * 10) / 10), w: Math.round(r.width), h: Math.round(r.height),
      text: (el.innerText || "").trim().length, under: under(el, r),
    });
  }
  return out;
};

export function floatFaults(found, { radius, scale, gap = FLOAT_GAP, alone = true, clear = 0, held = [] }) {
  const faults = [];
  for (const f of found) {
    const bleed = f.h >= 4 && f.gaps.every((g) => Math.abs(g) <= 0.5);
    if (!f.tint) faults.push(`${f.el}: A FLOAT THAT IS NOT THE FLOAT GLASS`);
    if (!f.frost) faults.push(`${f.el}: A FLOAT WITH NOTHING FROSTED BEHIND IT`);
    if (bleed) {
      if (f.radii.some((r) => r !== 0) || !f.bare) faults.push(`${f.el}: A FULL-BLEED SHEET WITH A ROUNDED CORNER OR A RIM`);
      continue;
    }
    if (!f.rim) faults.push(`${f.el}: A FLOAT WITHOUT THE FLOAT RIM`);
    if (f.radii.some((r) => Math.abs(r - radius * scale) > 0.01)) faults.push(`${f.el}: CORNERS OF ${f.radii.join("/")}px, NOT FOUR OF ${radius}px ON THE REGISTERED BOX`);
    if (f.h >= 4 && f.gaps.some((g) => g < gap - 0.5)) faults.push(`${f.el}: STANDS ${f.gaps.join("/")}px FROM THE LEFT, TOP, RIGHT AND BOTTOM OF THE VIEWPORT, UNDER ${gap}px`);
    if (alone && f.under) faults.push(`${f.el}: COVERED BY SOMETHING THAT IS NOT PART OF IT: ITS ${f.under.toUpperCase()}`);
    if (clear && f.edge !== null && f.edge < clear - 0.5 && held.some((kind) => f.el.includes(kind))) faults.push(`${f.el}: CONTENT SCROLLS UNDER THE BEVEL: A SCROLLING BOX ENDS ${f.edge}px FROM THE OUTLINE, UNDER ${clear}px`);
  }
  return faults;
}

export const DESIGN_PREFIX = '.flows-body[data-design="2"]';

const splitTop = (text) => {
  const out = [];
  let depth = 0, quote = "", part = "";
  for (const ch of text) {
    if (quote) { if (ch === quote) quote = ""; part += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; part += ch; continue; }
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) { out.push(part); part = ""; continue; }
    part += ch;
  }
  out.push(part);
  return out.map((s) => s.trim()).filter(Boolean);
};

export function sheetProblems(css) {
  const problems = [];
  if (css.includes("/*")) problems.push("a comment");
  const stack = [];
  let head = "", quote = "", body = "";
  for (const ch of css) {
    if (quote) { if (ch === quote) quote = ""; head += ch; body += ch; continue; }
    if (ch === '"' || ch === "'") { quote = ch; head += ch; body += ch; continue; }
    if (ch === "{") {
      const prelude = head.trim();
      if (prelude.startsWith("@")) stack.push(prelude.split(/[\s(]/)[0]);
      else {
        stack.push("rule");
        if (!stack.includes("@keyframes")) {
          for (const sel of splitTop(prelude)) if (!sel.startsWith(DESIGN_PREFIX)) problems.push("a selector without the design prefix: " + sel.slice(0, 80));
        }
      }
      head = ""; body = "";
    } else if (ch === "}") {
      if (stack.pop() === "rule" && /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch)\(/.test(body)) problems.push("a colour literal: " + body.trim().slice(0, 80));
      head = ""; body = "";
    } else if (ch === ";") { head = ""; body += ch; }
    else { head += ch; body += ch; }
  }
  if (stack.length) problems.push("unbalanced braces");
  return problems;
}
