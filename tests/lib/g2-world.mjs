import * as G from "../../shared/flows-g2.js";

export const TIER2_PATCH = Object.freeze({
  "/assets/css/flows-g2.css": [["corner-shape: superellipse(2)", "corner-shape: g2-off"]],
  "/assets/css/flows.css": [["@supports (corner-shape: squircle)", "@supports (corner-shape: g2-off)"]],
  "/assets/css/flows-nn.css": [["@supports (corner-shape: superellipse(1.6))", "@supports (corner-shape: g2-off)"]],
});

export const G2_SHEET = "/assets/css/flows-g2.css";

const splitTop = (text, sep) => {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (depth === 0 && ch === sep) { out.push(text.slice(from, i)); from = i + 1; }
  }
  out.push(text.slice(from));
  return out.map((s) => s.trim()).filter(Boolean);
};

const NUMBER = "-?(?:\\d+\\.?\\d*|\\.\\d+)(?:e-?\\d+)?";

export function evalLength(token, axis, vars = {}) {
  let expr = token.replace(/var\((--[\w-]+)\)/g, (m, name) => { if (!(name in vars)) throw new Error("g2-world: no value for " + name); return "(" + vars[name] + ")"; });
  expr = expr.replace(new RegExp(`(${NUMBER})%`, "g"), (m, n) => `(${n} / 100 * ${axis})`).replace(new RegExp(`(${NUMBER})px`, "g"), "($1)");
  expr = expr.replace(/\bcalc\(/g, "(").replace(/\bmin\(/g, "Math.min(").replace(/\bmax\(/g, "Math.max(");
  if (/[^\d\s.+\-*/(),eMathminx]/.test(expr)) throw new Error("g2-world: a length this evaluator does not read: " + token);
  return Function("return " + expr)();
}

export function evalShape(text, { w, h, vars = {} }) {
  const m = /^shape\((?:(?:nonzero|evenodd)\s+)?(.*)\)$/s.exec(text.trim());
  if (!m) throw new Error("g2-world: not a shape(): " + text.slice(0, 60));
  const pair = (words) => [evalLength(words[0], w, vars), evalLength(words[1], h, vars)];
  const out = { from: null, curves: [], lines: [], closed: false };
  let at = null;
  for (const command of splitTop(m[1], ",")) {
    const words = splitTop(command, " ");
    if (words[0] === "from") { at = pair(words.slice(1)); out.from = at; }
    else if (words[0] === "close") out.closed = true;
    else if (words[0] === "hline") { const to = [evalLength(words[2], w, vars), at[1]]; out.lines.push([at, to]); at = to; }
    else if (words[0] === "vline") { const to = [at[0], evalLength(words[2], h, vars)]; out.lines.push([at, to]); at = to; }
    else if (words[0] === "line") { const to = pair(words.slice(2)); out.lines.push([at, to]); at = to; }
    else if (words[0] === "curve") {
      const withAt = words.indexOf("with"), slash = words.indexOf("/");
      const to = pair(words.slice(2, withAt)), c1 = pair(words.slice(withAt + 1, slash < 0 ? undefined : slash)), c2 = slash < 0 ? c1 : pair(words.slice(slash + 1));
      out.curves.push({ from: at, c1, c2, to });
      at = to;
    } else throw new Error("g2-world: a shape() command this evaluator does not read: " + command);
  }
  return out;
}

export const TIER1_OWNER = 'link[href*="flows-g2.css"]';
export const TIER2_OWNER = "#g2Tier2";
export const TIER2_FLIP = Object.freeze([["corner-shape: superellipse(2)", "corner-shape: g2-off"]]);
export const TIER2_DROP = "*, *::before, *::after { corner-shape: round !important; }";

export const forceTier = async ({ tier, owner1, owner2, flip, drop }) => {
  const link = document.querySelector(owner1);
  if (!link) return false;
  let style = document.querySelector(owner2);
  if (!style) {
    let css = await (await fetch(link.href)).text();
    for (const [from, to] of flip) { if (!css.includes(from)) throw new Error("g2-world: the sheet has no " + from); css = css.split(from).join(to); }
    style = document.createElement("style");
    style.id = owner2.slice(1);
    style.textContent = css + "\n" + drop;
    link.after(style);
  }
  let own = document.getElementById("g2Tier2Own");
  const lacking = [];
  const walk = (rules) => { for (const r of rules) { if (r.constructor.name === "CSSSupportsRule" && /^\(?\s*not\s*\(corner-shape/.test(r.conditionText)) { for (const q of r.cssRules) lacking.push(q.cssText); } else if (r.cssRules && r.cssRules.length) walk(r.cssRules); } };
  for (const sheet of document.styleSheets) { if (sheet === link.sheet || sheet === style.sheet || (own && sheet === own.sheet)) continue; try { walk(sheet.cssRules); } catch { continue; } }
  if (!own) { own = document.createElement("style"); own.id = "g2Tier2Own"; document.head.append(own); }
  if (own.textContent !== lacking.join("\n")) own.textContent = lacking.join("\n");
  link.sheet.disabled = tier === 2;
  style.sheet.disabled = tier !== 2;
  own.sheet.disabled = tier !== 2;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return true;
};

export const collect = ({ owner, exempt = [], boxes: BOXES }) => {
  const link = document.querySelector(owner);
  const spared = exempt.join(", ");
  const CORNERS = ["TopLeft", "TopRight", "BottomRight", "BottomLeft"];
  const radii = (s) => CORNERS.map((c) => s["border" + c + "Radius"]);
  const zero = (r) => r.every((v) => /^0(?:px|%)?(?: 0(?:px|%)?)?$/.test(v));
  const shapeOf = (s) => s.getPropertyValue("corner-shape") || s.cornerShape || "";
  const SIDES = ["top-left", "top-right", "bottom-right", "bottom-left"];
  const parts = (text) => { const out = []; let depth = 0, from = 0; for (let i = 0; i < text.length; i++) { const ch = text[i]; if (ch === "(" || ch === "[") depth++; else if (ch === ")" || ch === "]") depth--; else if (ch === "," && depth === 0) { out.push(text.slice(from, i)); from = i + 1; } } out.push(text.slice(from)); return out; };
  if (!window.__g2Told) { window.__g2Told = new WeakSet(); for (const side of SIDES) CSS.registerProperty({ name: "--g2w-" + side, syntax: "*", inherits: false }); }
  const tell = (rules, kit) => {
    for (const r of rules) {
      if (r.selectorText !== undefined && r.style) {
        const whole = r.style.getPropertyValue("border-radius"), bang = r.style.getPropertyPriority("border-radius");
        const by = kit || parts(r.selectorText).every((sel) => sel.includes('[data-lux="1"]')) || BOXES.includes(whole) || /var\(--lx-r[-)]/.test(whole) || (whole && r.style.getPropertyValue("corner-shape")) ? "design" : "older";
        for (const side of SIDES) { const own = r.style.getPropertyValue(`border-${side}-radius`); if (whole || own) r.style.setProperty("--g2w-" + side, (whole || own) === "inherit" ? "inherit" : by, bang || r.style.getPropertyPriority(`border-${side}-radius`)); }
      }
      if (r.cssRules && r.cssRules.length) tell(r.cssRules, kit);
    }
  };
  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode === link || /flows-g2\.css/.test(sheet.href || "") || /^g2/.test((sheet.ownerNode && sheet.ownerNode.id) || "") || window.__g2Told.has(sheet)) continue;
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    window.__g2Told.add(sheet);
    tell(rules, /\/flows-lux[\w-]*\.css/.test(sheet.href || ""));
  }
  const items = [];
  const pathed = (node) => /^shape\(/.test(getComputedStyle(node).clipPath);
  const covered = (el, pseudo, width, height) => {
    const mine = el.getBoundingClientRect();
    if (pseudo && !(Math.abs(width - mine.width) <= 0.5 && Math.abs(height - mine.height) <= 0.5)) return false;
    for (let up = pseudo ? el : el.parentElement; up && up !== document.body; up = up.parentElement) {
      const box = up.getBoundingClientRect();
      if (Math.abs(box.left - mine.left) > 0.5 || Math.abs(box.top - mine.top) > 0.5 || Math.abs(box.width - mine.width) > 0.5 || Math.abs(box.height - mine.height) > 0.5) return false;
      if (pathed(up)) return true;
    }
    return false;
  };
  for (const el of document.body.querySelectorAll("*")) {
    if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (!el.getClientRects().length || el.closest("[inert]")) continue;
    const own = getComputedStyle(el);
    if (own.visibility === "hidden" || own.display === "contents" || el.offsetWidth < 1 || el.offsetHeight < 1) continue;
    for (const pseudo of ["", "::before", "::after"]) {
      const s = pseudo ? getComputedStyle(el, pseudo) : own;
      if (pseudo && (s.content === "none" || s.content === "normal" || s.display === "none")) continue;
      const box = pseudo ? { width: parseFloat(s.width) || 0, height: parseFloat(s.height) || 0 } : el.getBoundingClientRect();
      const width = pseudo ? box.width + (s.boxSizing === "border-box" ? 0 : (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0) + (parseFloat(s.borderLeftWidth) || 0) + (parseFloat(s.borderRightWidth) || 0)) : el.offsetWidth || box.width;
      const height = pseudo ? box.height + (s.boxSizing === "border-box" ? 0 : (parseFloat(s.paddingTop) || 0) + (parseFloat(s.paddingBottom) || 0) + (parseFloat(s.borderTopWidth) || 0) + (parseFloat(s.borderBottomWidth) || 0)) : el.offsetHeight || box.height;
      items.push({ el, pseudo, exempt: Boolean(spared) && el.matches(spared), covered: covered(el, pseudo, width, height), sized: !pseudo && (el.style.width !== "" || el.style.inlineSize !== ""), door: !pseudo && el.matches(".fx-doc-actions > *, .flows-auth__card .flows-submit"), on: radii(s), shape: shapeOf(s), clip: s.clipPath, w: width, h: height, paints: s.backgroundColor !== "rgba(0, 0, 0, 0)" || s.backgroundImage !== "none" || s.boxShadow !== "none" || parseFloat(s.borderTopWidth) > 0 || s.backdropFilter !== "none" || /hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY) });
    }
  }
  const hush = () => {
    const cut = [];
    for (const sheet of document.styleSheets) {
      let rules;
      try { rules = sheet.cssRules; } catch { continue; }
      for (let i = rules.length - 1; i >= 0; i--) if (rules[i].constructor.name === "CSSSupportsRule" && /corner-shape/.test(rules[i].conditionText) && !/^\(?\s*not\b/.test(rules[i].conditionText) && !/g2-off/.test(rules[i].conditionText) && sheet.ownerNode !== link) { cut.push({ sheet, i, text: rules[i].cssText }); sheet.deleteRule(i); }
    }
    return () => { for (const c of cut.reverse()) c.sheet.insertRule(c.text, c.i); };
  };
  if (link) link.sheet.disabled = true;
  const restore = hush();
  for (const it of items) {
    const s = it.pseudo ? getComputedStyle(it.el, it.pseudo) : getComputedStyle(it.el);
    it.base = radii(s);
    it.baseShape = shapeOf(s);
    it.baseClip = s.clipPath;
    it.by = SIDES.map((side) => s.getPropertyValue("--g2w-" + side).trim());
  }
  restore();
  if (link) link.sheet.disabled = false;
  const seen = new Map();
  const out = [];
  let rounded = 0;
  for (const it of items) {
    if (zero(it.on) && zero(it.base)) continue;
    rounded++;
    const name = it.el.tagName.toLowerCase() + (it.el.id ? "#" + it.el.id : "") + [...it.el.classList].map((c) => "." + c).join("") + it.pseudo;
    const key = [name, it.on.join("|"), it.base.join("|"), it.shape, Math.round(it.w), Math.round(it.h), it.clip.length].join("§");
    if (seen.has(key)) { seen.get(key).n++; continue; }
    const rec = { name, pseudo: it.pseudo, exempt: it.exempt, covered: it.covered, sized: it.sized, door: it.door, on: it.on, base: it.base, shape: it.shape, baseShape: it.baseShape, clip: it.clip, baseClip: it.baseClip, by: it.by, w: it.w, h: it.h, paints: it.paints, n: 1 };
    seen.set(key, rec);
    out.push(rec);
  }
  return { linked: Boolean(link), rounded, records: out };
};

const parseRadius = (text, w, h) => {
  const parts = splitTop(text.trim(), " ");
  const one = (p, axis) => {
    const m = /^(-?[\d.]+(?:e-?\d+)?)(px|%)$/.exec(p);
    if (m) return { v: Number(m[1]), unit: m[2] };
    try { return { v: evalLength(p, axis), unit: "px" }; } catch { return null; }
  };
  const a = one(parts[0], w), b = one(parts[1] || parts[0], h);
  return a && b ? [a, b] : null;
};
const px = (len, size) => (len.unit === "%" ? len.v / 100 * size : len.v);
const CORNER_NAMES = ["top left", "top right", "bottom right", "bottom left"];
const shapeName = (k) => (k === 1 ? /^(?:round|superellipse\(1\))$/ : new RegExp("^superellipse\\(" + String(k).replace(".", "\\.") + "\\)$"));

export const DESIGN_BOXES = Object.freeze([18.2, 10.4, 7.8]);
export const DESIGN_TEXT = Object.freeze(DESIGN_BOXES.map((v) => v + "px"));
export const OWN_CLIP = Object.freeze([/\.orc-pill\b/]);
export const CAPSULE_FROM = 99;

export function arcDistance(n, box, arc, samples = 96) {
  const reach = Math.max(box[0], box[1], arc[0], arc[1]) + 1;
  const quarter = (i) => (Math.PI / 2) * (i / samples);
  const curve = (at) => { const pts = [[0, reach]]; for (let i = 0; i <= samples; i++) pts.push(at(quarter(i))); pts.push([reach, 0]); return pts; };
  const a = curve((t) => { const q = G.superellipsePoint(n, t, box[0], box[1]); return [q[0], q[1]]; }).sort((p, q) => p[0] - q[0]);
  const b = curve((t) => [arc[0] * (1 - Math.cos(t)), arc[1] * (1 - Math.sin(t))]).sort((p, q) => p[0] - q[0]);
  const toSegment = (p, u, v) => { const dx = v[0] - u[0], dy = v[1] - u[1]; const len = dx * dx + dy * dy; const t = len ? Math.max(0, Math.min(1, ((p[0] - u[0]) * dx + (p[1] - u[1]) * dy) / len)) : 0; return Math.hypot(p[0] - u[0] - t * dx, p[1] - u[1] - t * dy); };
  const oneWay = (from, to) => { let worst = 0; for (const p of from) { let best = Infinity; for (let i = 1; i < to.length; i++) best = Math.min(best, toSegment(p, to[i - 1], to[i])); worst = Math.max(worst, best); } return worst; };
  return Math.max(oneWay(a, b), oneWay(b, a));
}

export const ARC_LINE = 0.5;
export const NARROW_LINE = 0.75;

export function roleOf(rec, base) {
  const full = (b) => (b[0].unit === "%" ? b[0].v >= 50 && b[1].v >= 50 : px(b[0], rec.w) >= rec.w / 2 - 0.5 && px(b[1], rec.h) >= rec.h / 2 - 0.5);
  const uniform = base.every((b) => b[0].v === base[0][0].v && b[1].v === base[0][1].v && b[0].unit === base[0][0].unit) && base[0][0].v === base[0][1].v;
  const square = Math.abs(rec.w - rec.h) <= 1;
  const capsule = uniform && base[0][0].unit === "px" && base[0][0].v >= CAPSULE_FROM;
  if (base.every(full) && (base[0][0].unit === "%" || (square && !rec.sized && (capsule || rec.w > 4)))) return { name: "round", uniform, role: G.G2_ROUND };
  if (capsule) return { name: "pill", uniform, role: G.G2_ROLES.pill };
  return { name: "corner", uniform, role: G.G2_ROLES.pane };
}

export function judge(rec, tier) {
  const problems = [];
  const say = (text) => problems.push(`${rec.name} (${Math.round(rec.w)}x${Math.round(rec.h)}): ${text}`);
  const base = rec.base.map((t) => parseRadius(t, rec.w, rec.h)), on = rec.on.map((t) => parseRadius(t, rec.w, rec.h));
  if (base.some((b) => !b) || on.some((b) => !b)) { say(`a radius this suite cannot read (${rec.base.join(" | ")} to ${rec.on.join(" | ")})`); return problems; }
  const baseZero = base.every((b) => b[0].v === 0 || b[1].v === 0);
  const onZero = on.every((b) => Math.abs(b[0].v) < 1e-9 || Math.abs(b[1].v) < 1e-9);
  if (baseZero) { if (!onZero) say(`THE SHEET ROUNDED A CORNER THE DESIGN LEFT SQUARE (${rec.on[0]})`); return problems; }
  const { name, uniform, role: r } = roleOf(rec, base);
  const clipped = /^shape\(/.test(rec.clip);
  if (name === "round") {
    const kept = on.every((o, i) => Math.abs(px(o[0], rec.w) - px(base[i][0], rec.w)) <= 0.05 || Math.abs(px(o[0], rec.w) - Math.min(px(base[i][0], rec.w), rec.w / 2)) <= 0.05);
    if (tier === 1 && !shapeName(1).test(rec.shape)) say(`A FULL CIRCLE THE SHEET TURNED INTO A SUPERELLIPSE: it is ${base[0][0].unit === "%" ? "rounded " + rec.base[0] : "square and fully rounded"}, and its corner-shape is ${rec.shape}`);
    else if (!kept) say(`A FULL CIRCLE THE SHEET TURNED INTO A SUPERELLIPSE: its radius went from ${rec.base[0]} to ${rec.on[0]}`);
    if (tier === 2 && clipped) say("a full circle clipped to a path");
    return problems;
  }
  const k = r.k, n = G.exponentOf(k), u = G.unitCorner(n);
  const pill = name === "pill";
  const mine = (rec.by || []).filter((by) => by === "design").length;
  if (mine > 0 && mine < 4) say(`HALF OF ITS CORNERS ARE THE DESIGN'S AND HALF AN OLDER RULE'S (${rec.by.join(" | ")})`);
  if (mine === 4) {
    const site = pill && rec.door;
    if (pill && !site) say(`A CAPSULE IN THE DESIGN'S OWN RULES, WHICH REGISTER NONE (${rec.base[0]})`);
    if (site) { if (tier === 1 && !shapeName(1).test(rec.shape)) say(`THE SITE'S OWN PILL ON THE SIGNED-OUT DOOR IS NOT ROUND: corner-shape ${rec.shape}`); }
    else if (tier === 1 && !shapeName(k).test(rec.shape)) say(`THE CORNER IS NOT THE REGISTERED SUPERELLIPSE: corner-shape ${rec.shape || "none"}, registered superellipse(${k}) for the design's own corners`);
    if (tier === 2 && clipped) say(`THE DESIGN'S OWN CORNER IS CLIPPED TO AN OLDER PATH: ${rec.clip.slice(0, 40)}`);
    const own = (v) => (tier === 2 && DESIGN_BOXES.some((b) => Math.abs(b - v) < 0.01) ? v / r.scale : v);
    on.forEach((o, i) => { if (Math.abs(px(o[0], rec.w) - own(px(base[i][0], rec.w))) > 0.02 || Math.abs(px(o[1], rec.h) - own(px(base[i][1], rec.h))) > 0.02) say(`THE ${CORNER_NAMES[i].toUpperCase()} CORNER IS ${rec.on[i]} WHERE THE DESIGN STATES ${rec.base[i]}: its own radii are final in both tiers`); });
    return problems;
  }
  const want = base.map((b) => (pill ? [Math.min(rec.h / 2 * r.scale, rec.w / 2), rec.h / 2] : [px(b[0], rec.w) * r.scale, px(b[1], rec.h) * r.rise]));
  if (tier === 1) {
    if (!shapeName(k).test(rec.shape)) say(`THE CORNER IS NOT THE REGISTERED SUPERELLIPSE: corner-shape ${rec.shape || "none"}, registered superellipse(${k})${pill ? " for a capsule" : ""}`);
    on.forEach((o, i) => {
      if (pill) { if (!(o[0].unit === "px" && Math.abs(o[0].v - 999 * r.scale) < 0.01 && Math.abs(o[1].v - 999 * r.rise) < 0.01)) say(`the ${CORNER_NAMES[i]} cap is ${rec.on[i]}, registered ${999 * r.scale}px / ${999 * r.rise}px`); return; }
      const got = [px(o[0], rec.w), px(o[1], rec.h)];
      if (Math.abs(got[0] - want[i][0]) > 0.02 || Math.abs(got[1] - want[i][1]) > 0.02) say(`THE ${CORNER_NAMES[i].toUpperCase()} CORNER BOX IS ${rec.on[i]}, REGISTERED ${r.scale} TIMES THE DESIGN RADIUS ${rec.base[i]}`);
    });
    return problems;
  }
  if (rec.baseClip && rec.baseClip !== "none") {
    if (!OWN_CLIP.some((re) => re.test(rec.name))) say(`clips itself with ${rec.baseClip.slice(0, 40)} and is not on the stated exception list`);
    else if (rec.clip !== rec.baseClip) say(`its own clip path ${rec.baseClip.slice(0, 40)} was replaced`);
    return problems;
  }
  if ((rec.exempt || rec.covered) && !clipped) return problems;
  const clamped = want.map(([x, y]) => [Math.min(x, rec.w / 2), Math.min(y, rec.h / 2)]);
  const hugs = () => on.forEach((o, i) => {
    const hug = [px(o[0], rec.w), px(o[1], rec.h)];
    if (Math.abs(hug[0] - clamped[i][0] * u.hug) > 0.05 || Math.abs(hug[1] - clamped[i][1] * u.hug) > 0.05) say(`the ${CORNER_NAMES[i]} hugging arc is ${rec.on[i]}, not ${u.hug.toFixed(4)} of the corner box ${clamped[i].map((v) => v.toFixed(2)).join(" by ")}${pill ? " for a pill of this height" : ""}`);
  });
  if (!clipped) {
    const size = pill ? rec.h / 2 : Math.max(...base.map((b) => px(b[0], rec.w)));
    const floor = G.pathFloor(r);
    if (!(size < floor + 1e-6)) { say(`TIER 2 DRAWS NO PATH FOR IT: clip-path ${rec.clip.slice(0, 40)}, and its ${pill ? "half height" : "design radius"} of ${size.toFixed(2)} px is not under the ${floor.toFixed(2)} px floor`); return problems; }
    if (!uniform && !pill) {
      on.forEach((o, i) => {
        const mine = px(base[i][0], rec.w) * r.scale * u.hug;
        if (Math.abs(px(o[0], rec.w) - mine) > 0.05 || Math.abs(px(o[1], rec.h) - mine) > 0.05) say(`the ${CORNER_NAMES[i]} hugging arc is ${rec.on[i]}, not ${u.hug.toFixed(4)} of the corner box of a ${rec.base[i]} radius`);
      });
      return problems;
    }
    const native = pill ? [999 * r.scale, 999 * r.rise] : [size * r.scale, size * r.rise];
    const whole = pill ? [rec.h / 2 * r.scale * u.hug, rec.h / 2 * r.rise * u.hug] : [size * r.scale * u.hug, size * r.rise * u.hug];
    const short = Math.min(whole[0], whole[1], rec.h / 2 * u.hug);
    const held = pill ? whole : [short, short];
    const got = [px(on[0][0], rec.w), px(on[0][1], rec.h)];
    const near = (a, b) => Math.abs(a[0] - b[0]) <= 0.05 && Math.abs(a[1] - b[1]) <= 0.05;
    if (!on.every((o) => near([px(o[0], rec.w), px(o[1], rec.h)], got))) say(`four corners that differ where the design radius is one (${rec.on.join(" | ")})`);
    const between = (v, lo, hi) => v >= Math.min(lo, hi) - 0.05 && v <= Math.max(lo, hi) + 0.05;
    if (!(between(got[0], held[0], whole[0]) && between(got[1], held[1], whole[1]))) say(`the hugging arc is ${rec.on[0]}, neither ${u.hug.toFixed(4)} of the corner box ${(whole[0] / u.hug).toFixed(2)} by ${(whole[1] / u.hug).toFixed(2)} nor of that box held to half the height${pill ? ", for a pill of this height" : ""}`);
    const squeeze = (radii) => { const f = Math.min(1, rec.w / (2 * radii[0]), rec.h / (2 * radii[1])); return [radii[0] * f, radii[1] * f]; };
    const gap = arcDistance(n, squeeze(native), squeeze(got));
    rec.arcGap = gap;
    const line = rec.w < rec.h * G.G2_ROLES.pill.scale ? NARROW_LINE : ARC_LINE;
    if (gap > line) say(`LEFT ON ITS HUGGING ARC AND ${gap.toFixed(2)} PX FROM THE NATIVE OUTLINE OF A BOX THIS SIZE, over the ${line} px line: state its height or give it room`);
    return problems;
  }
  let got;
  try { got = evalShape(rec.clip, { w: rec.w, h: rec.h }); } catch (error) { say("a clip path this suite cannot read: " + error.message); return problems; }
  const ideal = G.outline(rec.w, rec.h, clamped, n).filter((s) => s.kind === "C").flatMap((s) => s.points.slice(1));
  const points = got.curves.filter((c) => Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1]) > 1e-9).flatMap((c) => [c.c1, c.c2, c.to]);
  if (points.length !== ideal.length) { say(`a path of ${got.curves.length} cubics`); return problems; }
  let worst = 0;
  points.forEach((pt, i) => { worst = Math.max(worst, Math.hypot(pt[0] - ideal[i][0], pt[1] - ideal[i][1])); });
  if (worst > 0.05) say(`THE TIER 2 PATH IS NOT THE REGISTERED ONE: a control point is ${worst.toFixed(2)} px from the leaf's for ${pill ? "a pill of this height" : "this radius"}`);
  hugs();
  const reach = Math.max(...clamped.flat());
  if (G.hugGap(n, 200).gap * reach > 0.5) say(`a corner box of ${reach.toFixed(1)} px, where the hugging arc that carries the rim leaves the path by more than 0.5 px`);
  return problems;
}

export const focusRings = (limit) => {
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest("[inert], .visually-hidden, dialog:not([open])");
  const all = [...document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=tab], [role=radio], [tabindex='0']")]
    .filter((e) => shown(e) && !e.disabled && e.getBoundingClientRect().width > 2);
  const step = Math.max(1, Math.ceil(all.length / limit));
  const before = document.activeElement;
  const out = [];
  for (let i = 0; i < all.length; i += step) {
    const e = all[i];
    e.focus({ preventScroll: true });
    if (document.activeElement !== e) continue;
    const s = getComputedStyle(e);
    out.push({ i, name: e.tagName.toLowerCase() + [...e.classList].map((c) => "." + c).join(""), ring: e.matches(":focus-visible"), clip: s.clipPath.startsWith("shape("), style: s.outlineStyle, width: parseFloat(s.outlineWidth) || 0, offset: parseFloat(s.outlineOffset) || 0 });
  }
  if (before && before !== document.body && typeof before.focus === "function") before.focus({ preventScroll: true });
  else if (document.activeElement && typeof document.activeElement.blur === "function") document.activeElement.blur();
  return out;
};

export function ringFaults(native, path) {
  const faults = [];
  const first = new Map(native.map((r) => [r.i, r]));
  let clipped = 0;
  for (const r of path) {
    const was = first.get(r.i);
    if (!was || was.name !== r.name || !r.ring) continue;
    const drawn = r.style !== "none" && r.width > 0;
    if (r.clip) { clipped++; if (drawn && r.offset > -r.width + 0.01) faults.push(`${r.name}: CLIPPED TO THE PATH AND ITS FOCUS RING SITS OUTSIDE IT (outline-offset ${r.offset}px, width ${r.width}px)`); }
    else if (Math.abs(r.offset - was.offset) > 0.01) faults.push(`${r.name}: NOT CLIPPED AND ITS FOCUS RING MOVED (outline-offset ${was.offset}px natively, ${r.offset}px in the path tier)`);
  }
  return { faults: [...new Set(faults)], clipped, seen: path.length };
}

export const spill = () => {
  const out = [];
  const seen = new Set();
  for (const el of document.body.querySelectorAll("*")) {
    if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (!el.getClientRects().length || el.closest("[inert]")) continue;
    const s = getComputedStyle(el);
    if (!/^shape\(/.test(s.clipPath) || s.visibility === "hidden") continue;
    const box = el.getBoundingClientRect();
    const name = el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + [...el.classList].map((c) => "." + c).join("");
    const note = (what, by) => { const key = name + "§" + what; if (seen.has(key)) return; seen.add(key); out.push(`${name}: ${what} reaches ${by.toFixed(1)} px outside its clipped box`); };
    for (const pseudo of ["::before", "::after"]) {
      const p = getComputedStyle(el, pseudo);
      if (p.content === "none" || p.content === "normal" || p.display === "none" || p.position !== "absolute") continue;
      const by = Math.max(...["top", "right", "bottom", "left"].map((side) => -(parseFloat(p[side]) || 0)));
      if (by > 0.5) note(pseudo, by);
    }
    const cuts = (st) => [/hidden|clip|auto|scroll/.test(st.overflowX), /hidden|clip|auto|scroll/.test(st.overflowY)];
    const mine = cuts(s);
    if (mine[0] && mine[1]) continue;
    const walk = (node, bound) => {
      for (const child of node.children) {
        if (!child.getClientRects().length) continue;
        const cs = getComputedStyle(child);
        if (cs.visibility === "hidden") { walk(child, bound); continue; }
        const r = child.getBoundingClientRect();
        const seen = { left: Math.max(r.left, bound.left), right: Math.min(r.right, bound.right), top: Math.max(r.top, bound.top), bottom: Math.min(r.bottom, bound.bottom) };
        if (cs.display !== "contents" && seen.right - seen.left > 0.5 && seen.bottom - seen.top > 0.5) {
          const by = Math.max(mine[0] ? 0 : Math.max(box.left - seen.left, seen.right - box.right), mine[1] ? 0 : Math.max(box.top - seen.top, seen.bottom - box.bottom));
          if (by > 1) { note("a descendant (" + child.tagName.toLowerCase() + [...child.classList].map((c) => "." + c).join("") + ")", by); return true; }
        }
        const c = cuts(cs);
        const next = { left: c[0] ? Math.max(bound.left, r.left) : bound.left, right: c[0] ? Math.min(bound.right, r.right) : bound.right, top: c[1] ? Math.max(bound.top, r.top) : bound.top, bottom: c[1] ? Math.min(bound.bottom, r.bottom) : bound.bottom };
        if (walk(child, next)) return true;
      }
      return false;
    };
    walk(el, { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity });
  }
  return out;
};

export const pick = ({ kind, exempt = [], owner }) => {
  const spared = exempt.join(", ");
  const live = [...document.body.querySelectorAll("*")].filter((el) => el.getClientRects().length && !el.closest("svg") && !el.closest("[inert]") && getComputedStyle(el).visibility !== "hidden");
  const link = document.querySelector(owner);
  const cut = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    for (let i = rules.length - 1; i >= 0; i--) if (rules[i].constructor.name === "CSSSupportsRule" && /corner-shape/.test(rules[i].conditionText) && !/^\(?\s*not\b/.test(rules[i].conditionText) && !/g2-off/.test(rules[i].conditionText) && sheet.ownerNode !== link) { cut.push({ sheet, i, text: rules[i].cssText }); sheet.deleteRule(i); }
  }
  if (link) link.sheet.disabled = true;
  const base = new Map(live.map((el) => { const s = getComputedStyle(el); return [el, { r: s.borderTopLeftRadius, same: [s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].every((v) => v === s.borderTopLeftRadius), clip: s.clipPath }]; }));
  if (link) link.sheet.disabled = false;
  for (const c of cut.reverse()) c.sheet.insertRule(c.text, c.i);
  const r = (el) => { const b = base.get(el); const m = /^([\d.]+)px$/.exec(b.r); return m && b.same ? Number(m[1]) : 0; };
  const whole = (el) => { const b = el.getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; };
  const free = (el) => !(spared && el.matches(spared)) && base.get(el).clip === "none";
  const tests = {
    pane: (el) => r(el) >= 13 && r(el) < 99 && el.offsetWidth > 250 && el.offsetHeight > 150,
    button: (el) => /^(?:BUTTON|SUMMARY|A)$/.test(el.tagName) && r(el) >= 6 && r(el) <= 12 && el.offsetWidth >= 44 && el.offsetHeight >= 24 && el.offsetHeight <= 60,
    pill: (el) => r(el) >= 99 && el.offsetWidth >= 1.6 * el.offsetHeight && el.offsetHeight >= 16,
  };
  const fit = live.filter((e) => tests[kind](e) && free(e));
  const el = fit.find(whole) || fit.find((e) => { e.scrollIntoView({ block: "center", behavior: "instant" }); return whole(e); });
  if (!el) return null;
  for (const old of document.querySelectorAll("[data-g2-target]")) old.removeAttribute("data-g2-target");
  document.getElementById("g2Isolate")?.remove();
  const style = document.createElement("style");
  style.id = "g2Isolate";
  style.textContent = "html, body { background: #000 !important; } body * { visibility: hidden !important; } [data-g2-target] { visibility: visible !important; background: #fff !important; box-shadow: none !important; border-image: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; border-color: #fff !important; outline: none !important; color: transparent !important; opacity: 1 !important; filter: none !important; transform: none !important; } [data-g2-target]::before, [data-g2-target]::after { display: none !important; }";
  el.setAttribute("data-g2-target", "");
  document.head.append(style);
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) { p.style.setProperty("opacity", "1", "important"); p.style.setProperty("filter", "none", "important"); }
  const b = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return { name: el.tagName.toLowerCase() + [...el.classList].map((c) => "." + c).join(""), x: b.left, y: b.top, w: b.width, h: b.height, r: r(el), own: s.getPropertyValue("--g2w-top-left").trim() === "design", shape: s.getPropertyValue("corner-shape"), clipped: /^shape\(/.test(s.clipPath) };
};

export const unpick = () => {
  for (const old of document.querySelectorAll("[data-g2-target]")) old.removeAttribute("data-g2-target");
  document.getElementById("g2Isolate")?.remove();
};

export const cornerEdge = async ({ png, scale, padX, padY, flipX, flipY }) => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = "data:image/png;base64," + png; });
  const cv = document.createElement("canvas");
  cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const data = cx.getImageData(0, 0, img.width, img.height).data;
  const W = img.width, H = img.height;
  const cov = (x, y) => data[((flipY ? H - 1 - y : y) * W + (flipX ? W - 1 - x : x)) * 4] / 255;
  const rows = [], cols = [];
  for (let y = 0; y < H; y++) {
    if (cov(W - 1, y) < 0.995) continue;
    let sum = 0;
    for (let x = 0; x < W; x++) sum += cov(x, y);
    rows.push([(W - sum) / scale - padX, (y + 0.5) / scale - padY]);
  }
  for (let x = 0; x < W; x++) {
    if (cov(x, H - 1) < 0.995) continue;
    let sum = 0;
    for (let y = 0; y < H; y++) sum += cov(x, y);
    cols.push([(x + 0.5) / scale - padX, (H - sum) / scale - padY]);
  }
  return { rows, cols };
};

export function cornerError(found, { rx, ry, n, exact = false }) {
  const u = G.unitCorner(n);
  const cubics = G.cornerCubics(n, rx, ry);
  const distance = (pt) => {
    if (!exact) return pt[0] <= rx && pt[1] <= ry && pt[0] >= 0 && pt[1] >= 0 ? G.superellipseDistance(n, pt, rx, ry) : Math.min(Math.abs(pt[0]), Math.abs(pt[1]));
    let best = Math.min(pt[1] > ry ? Math.abs(pt[0]) : Infinity, pt[0] > rx ? Math.abs(pt[1]) : Infinity);
    for (const c of cubics) for (let i = 0; i <= 400; i++) { const q = G.cubicPoint(c, i / 400); best = Math.min(best, Math.hypot(q[0] - pt[0], q[1] - pt[1])); }
    return best;
  };
  const median = (list) => { const v = list.slice().sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
  const flatX = found.rows.filter((pt) => pt[1] > ry + 0.75).map((pt) => pt[0]);
  const flatY = found.cols.filter((pt) => pt[0] > rx + 0.75).map((pt) => pt[1]);
  const dx = flatX.length ? median(flatX) : Math.min(...found.rows.map((pt) => pt[0]), Infinity) === Infinity ? 0 : Math.min(...found.rows.map((pt) => pt[0]));
  const dy = flatY.length ? median(flatY) : Math.min(...found.cols.map((pt) => pt[1]), Infinity) === Infinity ? 0 : Math.min(...found.cols.map((pt) => pt[1]));
  let worst = 0, used = 0;
  for (const raw of found.rows) { const pt = [raw[0] - dx, raw[1] - dy]; if (pt[1] >= u.m * ry && pt[1] <= ry + 3) { used++; worst = Math.max(worst, distance(pt)); } }
  for (const raw of found.cols) { const pt = [raw[0] - dx, raw[1] - dy]; if (pt[0] >= u.m * rx && pt[0] <= rx + 3) { used++; worst = Math.max(worst, distance(pt)); } }
  return { worst, used, snap: [dx, dy] };
}

export const isolate = (selector) => {
  const el = typeof selector === "string" ? document.querySelector(selector) : selector;
  if (!el) return null;
  const style = document.createElement("style");
  style.id = "g2Isolate";
  style.textContent = "html, body { background: #000 !important; } body * { visibility: hidden !important; } [data-g2-target] { visibility: visible !important; background: #fff !important; background-image: none !important; box-shadow: none !important; border-image: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; border-color: #fff !important; outline: none !important; color: transparent !important; opacity: 1 !important; filter: none !important; } [data-g2-target]::before, [data-g2-target]::after { display: none !important; }";
  el.setAttribute("data-g2-target", "");
  document.head.append(style);
  for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) { p.style.setProperty("opacity", "1", "important"); p.style.setProperty("filter", "none", "important"); }
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return { x: r.left, y: r.top, w: r.width, h: r.height, radius: s.borderTopLeftRadius, shape: s.getPropertyValue("corner-shape"), clip: s.clipPath };
};

export const edgePoints = async ({ png, scale }) => {
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = "data:image/png;base64," + png; });
  const cv = document.createElement("canvas");
  cv.width = img.width; cv.height = img.height;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.drawImage(img, 0, 0);
  const data = cx.getImageData(0, 0, img.width, img.height).data;
  const W = img.width, H = img.height;
  const cov = (x, y) => data[(y * W + x) * 4] / 255;
  const pts = [];
  const midX = Math.floor(W / 2), midY = Math.floor(H / 2);
  for (let y = 0; y < H; y++) {
    if (cov(midX, y) < 0.99) continue;
    let left = 0, right = 0;
    for (let x = 0; x < midX; x++) left += cov(x, y);
    for (let x = midX; x < W; x++) right += cov(x, y);
    pts.push({ kind: "row", x: (midX - left) / scale, y: (y + 0.5) / scale }, { kind: "row", x: (midX + right) / scale, y: (y + 0.5) / scale });
  }
  for (let x = 0; x < W; x++) {
    if (cov(x, midY) < 0.99) continue;
    let top = 0, bottom = 0;
    for (let y = 0; y < midY; y++) top += cov(x, y);
    for (let y = midY; y < H; y++) bottom += cov(x, y);
    pts.push({ kind: "col", x: (x + 0.5) / scale, y: (midY - top) / scale }, { kind: "col", x: (x + 0.5) / scale, y: (midY + bottom) / scale });
  }
  return { width: W / scale, height: H / scale, pts };
};

export function silhouetteError(found, { pad, w, h, radii, n, exact = false }) {
  let worst = 0, used = 0;
  const [rx, ry] = radii;
  for (const p of found.pts) {
    const x = p.x - pad, y = p.y - pad;
    const cx = Math.min(x, w - x), cy = Math.min(y, h - y);
    if (cx > rx + 1 && cy > ry + 1) continue;
    const steep = cx < rx && cy < ry ? (() => { const eps = 1e-3; const q = [cx, cy]; const d0 = G.superellipseDistance(n, [q[0] / rx, q[1] / ry]); const dx = G.superellipseDistance(n, [(q[0] + eps) / rx, q[1] / ry]) - d0, dy = G.superellipseDistance(n, [q[0] / rx, (q[1] + eps) / ry]) - d0; return Math.abs(dx) >= Math.abs(dy) ? "row" : "col"; })() : (cx < cy ? "row" : "col");
    if (steep !== p.kind) continue;
    const d = exact ? G.outlineDistance(w, h, [[rx, ry], [rx, ry], [rx, ry], [rx, ry]], n, [x, y]) : (cx <= rx && cy <= ry ? G.superellipseDistance(n, [cx, cy], rx, ry) : Math.min(cx, cy));
    used++;
    if (d > worst) worst = d;
  }
  return { worst, used };
}
