export const VIEWPORTS = Object.freeze([[1440, 820], [1024, 768], [390, 844]]);

export const SCROLLS = Object.freeze({ strategy: [1440, 1024], about: [1920, 1440, 1024], events: [1024], rotation: [1024], political: [1024], "political-layers": [1024], positioning: [1024], macro: [1024] });
export const PHONE = 600;
export const PHONE_HELD = Object.freeze(["login", "refused", "notfound", "overview", "waterfall", "screen"]);
export const PHONE_LIST = Object.freeze({ screen: "tbody#scRows" });

export const DECKS = Object.freeze({ work: "ol#wkStage.wk-stage" });
export const decked = (id, width, inner) => (width < PHONE && DECKS[id] ? inner.filter((x) => !x.startsWith(DECKS[id] + " ") && !x.includes(">" + DECKS[id] + " ")) : inner);

export const scrollsAt = (id, width) => (width < PHONE ? !PHONE_HELD.includes(id) : (SCROLLS[id] || []).includes(width));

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
  const BARS = ".fx-tabs, .topbar", home = scrollY;
  const back = () => { if (scrollY !== home) scrollTo({ top: home, behavior: "instant" }); };
  for (const e of controls) {
    back();
    let r = e.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > vw) continue;
    const mid = r.top + r.height / 2, barred = !e.closest(BARS) && [-11.5, 0, 11.5].some((d) => { const at = document.elementFromPoint(r.left + r.width / 2, mid + d); return at && at.closest(BARS); });
    if (barred) { scrollTo({ top: home + mid - innerHeight / 2, behavior: "instant" }); r = e.getBoundingClientRect(); }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const reach = (d) => hit(e, cx - d, cy) && hit(e, cx + d, cy) && hit(e, cx, cy - d) && hit(e, cx, cy + d);
    if (e.closest("svg")) { if (r.width < 24 || r.height < 24) marks++; continue; }
    if (scrolledOut(e, cx, cy)) continue;
    if ((r.width < 24 || r.height < 24) && !inSentence(e) && !reach(11.5)) small.push(`${pathOf(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if ((r.width < 44 || r.height < 44) && !inSentence(e) && !reach(21.5)) under44.push(pathOf(e));
  }
  back();
  const rolls = [];
  for (const e of document.querySelectorAll("main *")) {
    if (e.scrollHeight <= e.clientHeight + 1 || e.clientHeight < 2 || !/auto|scroll/.test(getComputedStyle(e).overflowY) || !shown(e) || (within && !e.closest(within))) continue;
    rolls.push(`${pathOf(e)} ${e.scrollHeight} px in ${e.clientHeight}`);
  }
  const d = document.documentElement;
  return {
    rolls, h1: document.querySelectorAll("h1").length,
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
    const drawnBy = (part) => { const cs = getComputedStyle(e, part); return cs.content !== "none" && cs.content !== "normal" && cs.display !== "none" && cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1.5 && !/rgba\([^)]*,\s*0\)$/.test(cs.outlineColor); };
    let ok = ring(e) || drawnBy("::before") || drawnBy("::after") || paint() !== drawn;
    for (let a = e.parentElement, n = 0; !ok && a && n < 6; a = a.parentElement, n++) {
      const cs = getComputedStyle(a);
      if (a.matches(":focus-within") && (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1.5 || /\b2px\b/.test(cs.boxShadow))) ok = true;
    }
    if (!ok) bad.push(e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (e.classList.length ? "." + [...e.classList].slice(0, 2).join(".") : ""));
  }
  if (was && was.focus) was.focus({ preventScroll: true }); else if (document.activeElement) document.activeElement.blur();
  return { seen, bad: [...new Set(bad)] };
};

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
