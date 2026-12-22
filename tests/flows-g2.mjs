import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as G from "../shared/flows-g2.js";
import { buildGlass, parseRules, nestSelector, scopeSelector, outerShadow, specificity, spreadIs, cutList as cutListOf, G2_OUT, G2_PREFIX, G2_FINAL, G2_TIER1, G2_TIER2, G2_SCOPE } from "../scripts/build-flows-glass.mjs";
import { evalShape, arcDistance, NARROW_LINE } from "./lib/g2-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";
import * as PAGES from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const near = (a, b, tol, msg) => { assert.ok(Math.abs(a - b) <= tol, `${msg} (${a} against ${b}, tolerance ${tol})`); checks++; };

const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = (v) => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };

function endOf(seg, end) {
  if (seg.kind === "L") {
    const [a, b] = seg.points;
    return { at: end === 0 ? a : b, tangent: unit([b[0] - a[0], b[1] - a[1]]), curvature: 0, empty: Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-12 };
  }
  return { at: G.cubicPoint(seg.points, end), tangent: G.cubicTangent(seg.points, end), curvature: G.cubicEndCurvature(seg.points, end), empty: false };
}

function g2Problems(segments, { tol = 1e-9, samples = 1500 } = {}) {
  const problems = [];
  const live = segments.filter((s) => !endOf(s, 0).empty);
  for (let i = 0; i < live.length; i++) {
    const a = endOf(live[i], 1), b = endOf(live[(i + 1) % live.length], 0);
    if (Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) > tol) problems.push(`gap at join ${i}`);
    if (Math.abs(cross(a.tangent, b.tangent)) > tol || a.tangent[0] * b.tangent[0] + a.tangent[1] * b.tangent[1] < 0) problems.push(`tangent breaks at join ${i}`);
    if (Math.abs(a.curvature - b.curvature) > tol * Math.max(1, Math.abs(a.curvature))) problems.push(`curvature jumps at join ${i} (${a.curvature} to ${b.curvature})`);
  }
  const corners = new Map();
  for (const s of segments) if (s.kind === "C") { if (!corners.has(s.corner)) corners.set(s.corner, []); corners.get(s.corner).push(s); }
  for (const [corner, parts] of corners) {
    const profile = [];
    for (const s of parts) for (let i = 0; i <= samples; i++) profile.push(Math.abs(G.cubicCurvature(s.points, i / samples)));
    let peaks = 0, rising = true;
    const top = Math.max(...profile);
    for (let i = 1; i < profile.length; i++) {
      const step = profile[i] - profile[i - 1];
      if (rising && step < -1e-12 * top) { peaks++; rising = false; }
      else if (!rising && step > 1e-12 * top) rising = true;
    }
    if (peaks !== 1) problems.push(`corner ${corner} has ${peaks} curvature maxima`);
    if (Math.abs(profile[0]) > tol || Math.abs(profile.at(-1)) > tol) problems.push(`corner ${corner} does not start and end flat`);
  }
  return problems;
}

function eighthArc(r, from, to) {
  const k = (4 / 3) * Math.tan((to - from) / 4);
  const p = (t) => [r - r * Math.cos(t), r - r * Math.sin(t)];
  const d = (t) => [r * Math.sin(t), -r * Math.cos(t)];
  const a = p(from), b = p(to), da = d(from), db = d(to);
  return [a, [a[0] + k * da[0], a[1] + k * da[1]], [b[0] - k * db[0], b[1] - k * db[1]], b];
}
const circleCorner = (n, rx) => [eighthArc(rx, 0, Math.PI / 4), eighthArc(rx, Math.PI / 4, Math.PI / 2)];

const roles = Object.entries(G.G2_ROLES);
{
  eq(Object.keys(G.G2_ROLES), ["pane", "control", "float", "pill"], "four roles are registered: panes, controls, popovers and sheets, pills");
  eq(roles.map(([, r]) => [r.k, r.scale, r.rise]), [[1.6, 1.3, 1.3], [1.6, 1.3, 1.3], [1.6, 1.3, 1.3], [1.25, 1.3, 1]], "ONE EXPONENT AND ONE RADIUS SCALE PER ROLE: panes, controls and floats are superellipse(1.6) on a corner box of 1.3 radii; a pill is superellipse(1.25) with a cap 1.3 half-heights long");
  eq([G.G2_ROUND.k, G.G2_ROUND.scale, G.G2_ROUND.rise, G.G2_ROUND.index], [1, 1, 1, 2], "a full circle is not a role: exponent 2, no scale, index 2");
  ok(roles.every(([, r]) => G.exponentOf(r.k) > 2), "every role's exponent is above 2, so its curvature is 0 where it meets a straight edge");
  near(G.exponentOf(1.6), 3.0314331330207964, 1e-12, "superellipse(1.6) is the exponent 2^1.6");
  near(G.exponentOf(1.25), 2.378414230005442, 1e-12, "superellipse(1.25) is the exponent 2^1.25");
  const t = G.roleTable();
  for (const [q, role] of G.G2_INDEXED.entries()) {
    near(G.decoded(t.k, q), role.k, 1e-12, `index ${q}: the polynomial gives the exponent parameter back`);
    near(G.decoded(t.scale, q), role.scale, 1e-12, `index ${q}: and the scale`);
    near(G.decoded(t.rise, q), role.rise, 1e-12, `index ${q}: and the rise`);
    if (role.k !== 1) {
      const u = G.unitCorner(G.exponentOf(role.k));
      near(G.decoded(t.m, q), u.m, 1e-12, `index ${q}: and the diagonal point`);
      near(G.decoded(t.p, q), u.p, 1e-12, `index ${q}: and the control point`);
      near(G.decoded(t.hug, q), u.hug, 1e-12, `index ${q}: and the hugging arc`);
    } else near(G.decoded(t.hug, q), 1, 1e-12, "a circle's hugging arc is the circle");
  }
}

{
  for (const n of [...new Set(roles.map(([, r]) => G.exponentOf(r.k))), 2.2, 2.6, 3.5, 4, 5]) {
    const u = G.unitCorner(n);
    const m = 1 - Math.pow(2, -1 / n);
    const beta = (3 * m + Math.sqrt(12 * m - 15 * m * m)) / 6;
    near(u.m, m, 1e-15, `n ${n}: the path meets the diagonal where the superellipse does, m = 1 - 2^(-1/n)`);
    near(u.p, 2 * m + beta, 1e-15, `n ${n}: the control point is p = 2m + (3m + sqrt(12m - 15m^2)) / 6`);
    near(m * (1 - u.p) + 4 * m * (u.p - 2 * m) - 3 * (u.p - 2 * m) ** 2, 0, 1e-14, `n ${n}: that p is the root of m(1 - p) + 4m(p - 2m) - 3(p - 2m)^2, where the curvature stops rising at the diagonal`);
    ok(u.p > 2 * m && u.p < 1, `n ${n}: the control point lies between the tangent point and the join, so the curve never doubles back`);
    near(2 * (1 - m) ** n, 1, 1e-12, `n ${n}: the diagonal point is on the superellipse`);
    const [a, b] = G.cornerCubics(n);
    eq([a[0], a[1][0], a[2][0]], [[0, 1], 0, 0], `n ${n}: the first three control points lie on the edge, so the curvature at the join is exactly 0`);
    near(cross(unit([a[3][0] - a[2][0], a[3][1] - a[2][1]]), [Math.SQRT1_2, -Math.SQRT1_2]), 0, 1e-15, `n ${n}: the tangent at the diagonal is perpendicular to it`);
    eq(b.map((q) => [q[1], q[0]]).reverse().map((q) => q.map((v) => Number(v.toFixed(12)))), a.map((q) => q.map((v) => Number(v.toFixed(12)))), `n ${n}: the second cubic is the first mirrored in the diagonal`);
    near(G.cubicEndCurvature(a, 0), 0, 0, `n ${n}: curvature at the edge join, closed form`);
    near(G.cubicCurvature(a, 0), 0, 0, `n ${n}: and from the derivatives`);
    near(Math.abs(G.cubicEndCurvature(a, 1)), u.apex, 1e-12, `n ${n}: curvature at the diagonal is (p - 2m) / (3 sqrt(2) m^2)`);
    near(Math.abs(G.cubicCurvature(a, 1)), u.apex, 1e-9, `n ${n}: and from the derivatives`);
    near(G.cubicEndCurvature(a, 1), G.cubicEndCurvature(b, 0), 1e-12, `n ${n}: THE CURVATURE FROM BOTH SIDES OF THE DIAGONAL JOIN AGREES`);
    const h = 1e-5;
    near((Math.abs(G.cubicCurvature(a, 1)) - Math.abs(G.cubicCurvature(a, 1 - h))) / h, 0, 1e-3, `n ${n}: the curvature is stationary at the diagonal`);
    near(u.apexTrue, (n - 1) * Math.pow(2, 1 / n) / Math.SQRT2, 1e-15, `n ${n}: the superellipse's own curvature at the diagonal is (n - 1) 2^(1/n) / sqrt(2)`);
    near(G.superellipseCurvature(n, Math.PI / 4), u.apexTrue, 1e-12, `n ${n}: which its implicit form gives too`);
    near(Math.abs(G.cubicEndCurvature(G.cornerCubics(n, 1, 1, u.matched)[0], 1)), u.apexTrue, 1e-12, `n ${n}: the control point that matches it is 2m + 3m^2 (n - 1) 2^(1/n)`);
    ok(u.apex > u.apexTrue && u.apex < u.apexTrue * 1.2, `n ${n}: the path's diagonal curvature is ${(100 * (u.apex / u.apexTrue - 1)).toFixed(1)}% above the superellipse's`);
  }
}

{
  const BOXES = [[320, 180, 28.6], [96, 28, 10.4], [64, 24, 7.8], [28, 28, 10.4], [200, 40, 28.6], [44, 12, 7.8]];
  for (const [name, role] of roles) {
    const n = G.exponentOf(role.k);
    for (const [w, h, r] of BOXES) {
      const radii = name === "pill" ? [h / 2 * role.scale, h / 2 * role.rise] : r;
      const segs = G.outline(w, h, [radii, radii, radii, radii], n);
      eq(g2Problems(segs), [], `${name} ${w}x${h}: TANGENT AND CURVATURE AGREE FROM BOTH SIDES OF EVERY JOIN TO 1e-9, THE CURVATURE IS 0 AT THE EDGE JOINS, AND EACH CORNER HAS ONE CURVATURE MAXIMUM`);
      ok(segs.filter((s) => s.kind === "C").length === 8, `${name} ${w}x${h}: four corners of two cubics`);
      const d = G.outlinePath(w, h, [radii, radii, radii, radii], n);
      ok(/^M[\d. -]+(?:[LC][\d. -]+)+Z$/.test(d), `${name} ${w}x${h}: the outline prints as an svg path`);
    }
    const u = G.unitCorner(n);
    const dev = G.cornerDeviation(n, 600);
    const bound = name === "pill" ? 0.0017 : 0.0012;
    ok(dev <= bound, `${name}: THE PATH STAYS WITHIN ${bound} OF A CORNER BOX OF ITS SUPERELLIPSE (${dev.toExponential(3)}), which is ${(dev * 28.6).toFixed(3)} px at the pane's 28.6 px corner box`);
    const hug = G.hugGap(n, 600);
    ok(hug.outside <= 1e-12, `${name}: the hugging arc, radius ${u.hug.toFixed(5)} of the corner box, contains the path`);
    const gap = name === "pill" ? 0.0103 : 0.0154;
    ok(hug.gap <= gap, `${name}: and stays within ${gap} of a corner box of it (${hug.gap.toFixed(5)})`);
    if (name !== "pill") ok(hug.gap * 22 * role.scale < 0.5 && hug.gap * 28 * role.scale > 0.5, `${name}: that is under 0.5 px at the 22 px pane radius and over it at 28 px, so no design-2 surface is rounded more than 25 px`);
  }
  const n = G.exponentOf(G.G2_ROLES.pane.k);
  const mixed = G.outline(300, 200, [[36.4, 36.4], [36.4, 36.4], 0, 0], n);
  eq(g2Problems(mixed).map((x) => x.replace(/ at join \d+/, "")), ["tangent breaks", "tangent breaks"], "a sheet rounded on two corners only is G2 at both, and breaks its tangent only at the two corners the design leaves square");
  ok(g2Problems(G.outline(60, 20, 28.6, n)).length === 0, "a box shorter than its corner boxes clamps each axis and stays G2");
  near(G.outlineDistance(100, 40, 10.4, n, [0, 20]), 0, 1e-12, "a point on the straight edge is on the outline");
  near(G.outlineDistance(100, 40, 10.4, n, [G.unitCorner(n).m * 10.4, G.unitCorner(n).m * 10.4]), 0, 1e-9, "and so is the diagonal point");
}

{
  const n = G.exponentOf(G.G2_ROLES.pane.k);
  const u = G.unitCorner(n);
  const planted = [
    ["a circular arc, which is what border-radius draws", (nn, rx, ry) => circleCorner(nn, rx, ry), /curvature jumps/],
    ["a kink at the diagonal", (nn, rx, ry) => { const c = G.cornerCubics(nn, rx, ry); c[0][2] = [0.03 * rx, c[0][2][1]]; return c; }, /tangent breaks/],
    ["the control point that matches the superellipse's diagonal curvature", (nn, rx, ry) => G.cornerCubics(nn, rx, ry, u.matched), /curvature maxima/],
    ["the control point moved 3 per cent towards the corner", (nn, rx, ry) => G.cornerCubics(nn, rx, ry, u.p * 0.97), /curvature maxima/],
    ["a control point off the edge", (nn, rx, ry) => { const c = G.cornerCubics(nn, rx, ry); c[0][1] = [0.02 * rx, c[0][1][1]]; return c; }, /curvature jumps|does not start and end flat/],
  ];
  for (const [title, corner, want] of planted) {
    const problems = g2Problems(G.outline(320, 180, 28.6, n, corner));
    ok(problems.length > 0 && problems.some((p) => want.test(p)), `PLANTED WRONG BUILD FAILS: ${title} (${problems[0]})`);
  }
  const moved = G.cornerCubics(n, 1, 1, u.p * 1.03);
  const h = 1e-5;
  ok(Math.abs((Math.abs(G.cubicCurvature(moved[0], 1)) - Math.abs(G.cubicCurvature(moved[0], 1 - h))) / h) > 0.05, "PLANTED WRONG BUILD FAILS: the control point moved 3 per cent towards the join keeps one maximum and no longer has a stationary curvature at the diagonal");
  ok(G.cornerDeviation(n, 400, u.p * 1.03) > 0.0012, "and leaves the deviation bound");
  ok(G.cornerDeviation(G.exponentOf(2), 400) > 0.0012 && (() => { const c = G.cornerCubics(4); let worst = 0; for (let i = 0; i <= 300; i++) worst = Math.max(worst, G.superellipseDistance(n, G.cubicPoint(c[0], i / 300))); return worst; })() > 0.02, "PLANTED WRONG BUILD FAILS: the path of another exponent is 0.02 of a corner box off the registered superellipse");
  near(Math.abs(G.cubicEndCurvature(circleCorner(n, 1)[0], 0)), 1, 2e-3, "the planted arc really is a circle: curvature 1 over its radius at the join");
}

const splitSelectors = (text) => { const out = []; let depth = 0, from = 0; for (let i = 0; i < text.length; i++) { const ch = text[i]; if (ch === "(" || ch === "[") depth++; else if (ch === ")" || ch === "]") depth--; else if (depth === 0 && ch === ",") { out.push(text.slice(from, i).trim()); from = i + 1; } } out.push(text.slice(from).trim()); return out.filter(Boolean); };
const { css, report } = await buildGlass();
{
  eq(fs.readFileSync(path.join(ROOT, G2_OUT), "utf8"), css, `${G2_OUT} IS WHAT scripts/build-flows-glass.mjs WRITES: run node scripts/build-flows-glass.mjs`);
  eq((await buildGlass()).css, css, "two builds are byte identical");
  eq(report.unmeasured, [], "every pill selector has a height the sheets state somewhere, or the design sheet recuts it");
  ok(!/\/\*/.test(css), "the generated sheet carries no comment");
  const sheets = report.files.map((f) => [f, fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8")]);
  const old = (r) => r.ctx.some((c) => /^@supports\s*\(\s*corner-shape/.test(c));
  const TOKENS = new Map(parseRules(fs.readFileSync(path.join(ROOT, "assets/css/flows-lux.css"), "utf8"), "flows-lux.css").filter((r) => !r.ctx.length && r.selectors.includes('.flows-body[data-lux="1"]')).flatMap((r) => ["--lx-r", "--lx-r-ctl", "--lx-r-cell"].filter((name) => r.decls.has(name)).map((name) => [r.decls.get(name), `var(${name})`])));
  eq(TOKENS.size, 3, "the design states three corner boxes: the pane's, the control's and the cell's");
  const plain = (r) => r.decls.get("border-radius").replace(/\s*!important$/, "");
  const boxed = (r) => r.decls.has("border-radius") && (TOKENS.has(plain(r)) || /var\(--lx-r[-)]/.test(plain(r)) || r.decls.has("corner-shape"));
  const settled = (r) => r.selectors.every((s) => s.includes(G2_FINAL)) || boxed(r);
  const kitOf = new Set(fs.readdirSync(path.join(ROOT, "assets/css")).filter((f) => /^flows-lux[\w-]*\.css$/.test(f)).flatMap((f) => parseRules(fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8"), f)).filter((r) => r.decls.has("border-radius")).flatMap((r) => r.selectors));
  const designs = (r) => r.selectors.some((s) => s.includes(G2_FINAL) || kitOf.has(unnest(s))) || /border-radius: [^;]*var\(--lx-r[-)]/.test(r.body);
  let declared = 0;
  const radiiOf = new Map();
  for (const [f, text] of sheets) {
    for (const r of parseRules(text, f)) {
      if (!r.decls.has("border-radius") || old(r) || settled(r)) continue;
      declared += r.selectors.length;
      for (const s of r.selectors) { if (!radiiOf.has(s)) radiiOf.set(s, new Set()); radiiOf.get(s).add(r.decls.get("border-radius").replace(/\s*!important$/, "")); }
    }
    ok(!/border-(?:top|bottom|start|end)-(?:left|right|start|end)-radius/.test(text), `${f}: no corner is rounded by a longhand the mirror does not read`);
  }
  const { radius, zero, pill, round, corners, own, inherit } = report;
  eq(radius + zero + pill + round + corners + own + inherit, declared, `EVERY border-radius DECLARATION OF THE ${sheets.length} FLOWS SHEETS IS MIRRORED (${declared} selectors)`);
  ok(report.files[0] === "base.css" && report.files[1] === "flows.css" && report.files.at(-1) === "flows-d2.css", "the mirror follows the order the pages link their sheets in: base, the shell, the page sheets, the design sheet last");

  const at1 = css.indexOf("@supports " + G2_TIER1 + " {"), at2 = css.indexOf("@supports " + G2_TIER2 + " {");
  ok(at1 > 0 && at2 > at1, "the sheet is two blocks: the native tier, then the path tier where shape() parses and corner-shape does not");
  const tier1 = css.slice(at1, at2), tier2 = css.slice(at2);
  const rulesOf = (block) => block.split("\n").map((l) => /^\s*(.+?) \{ (.*) \}$/.exec(l)).filter(Boolean).map((m) => ({ selectors: splitSelectors(m[1]), body: m[2] }));
  const unnest = (sel) => (sel.startsWith("&") ? sel.slice(1) : sel.replace(/^body&/, "body"));

  ok(!/--g2-/.test(tier1) && !/var\(--g2/.test(tier1), "THE NATIVE TIER DECLARES NO CUSTOM PROPERTY OF ITS OWN: an element is matched by the mirror of its radius rule and takes two declarations, nothing is computed for it");
  ok(!tier1.includes("@scope") && !/!important; border-radius[^;]*;\s*\}/.test(tier1.replace(/corner-shape: [^;]+ !important; border-radius: [^;]+ !important;/g, "")), "and no scope and no keyed list: a rule carries !important only where its source did");
  const whole = rulesOf(tier1), native = whole.filter((r) => !designs(r));
  eq(native.reduce((n, r) => n + r.selectors.length, 0), declared, `the native tier holds one rule for every mirrored selector (${declared})`);
  const FORM = /^corner-shape: (superellipse\(1\.6\)|superellipse\(1\.25\)|round|inherit|unset|revert|revert-layer)( !important)?; border-radius: ([^;]+?)( !important)?;$/;
  ok(whole.every((r) => FORM.test(r.body)), "each native rule is corner-shape and border-radius together, so a later rule never keeps half of an earlier one");
  const k = (role) => `superellipse(${role.k})`;
  const scale = G.G2_ROLES.pane.scale;
  let literal = 0, capsules = 0, squares = 0;
  const strays = [];
  for (const r of native) {
    const [, shape, , value] = FORM.exec(r.body);
    if (shape === k(G.G2_ROLES.pill)) { capsules += r.selectors.length; if (value !== `${999 * G.G2_ROLES.pill.scale}px / ${999 * G.G2_ROLES.pill.rise}px`) strays.push(`${r.selectors[0]}: a capsule of ${value}`); continue; }
    if (shape === "round") { squares += r.selectors.length; continue; }
    if (shape !== k(G.G2_ROLES.pane)) continue;
    for (const part of value.split(" ")) {
      const px = /^(\d*\.?\d+)px$/.exec(part);
      if (!px || Number(px[1]) === 0) continue;
      literal++;
      const design = Number(px[1]) / scale;
      const source = [...(radiiOf.get(unnest(r.selectors[0])) || [])].join(" ");
      const stated = [...source.matchAll(/(\d*\.?\d+)px/g)].map((m) => Number(m[1]));
      const tokens = [...source.matchAll(/var\((--r-[\w-]+)/g)].map((m) => m[1]);
      const sheetText = sheets.map(([, t]) => t).join("\n");
      const tokenPx = tokens.flatMap((t) => [...sheetText.matchAll(new RegExp(`${t}:\\s*(\\d*\\.?\\d+)px`, "g"))].map((m) => Number(m[1])));
      const less = [...source.matchAll(/calc\(var\((--r-[\w-]+)\) - (\d*\.?\d+)px\)/g)].flatMap((m) => [...sheetText.matchAll(new RegExp(`${m[1]}:\\s*(\\d*\\.?\\d+)px`, "g"))].map((d) => Number(d[1]) - Number(m[2])));
      if (![...stated, ...tokenPx, ...less].some((v) => Math.abs(v - design) < 1e-3)) strays.push(`${r.selectors[0]}: a corner box of ${part} for a source radius of ${source}`);
    }
  }
  eq(strays, [], `EVERY LITERAL CORNER BOX OF THE NATIVE TIER IS ${scale} TIMES A RADIUS ITS OWN SOURCE RULE STATES, and every capsule is the registered pair (${literal} literal boxes, ${capsules} capsules)`);
  eq(capsules, report.pill, "every pill selector takes superellipse(1.25)");
  eq(squares, report.round + report.zero + report.own, "a full circle, a square corner and an elliptical radius keep corner-shape round");
  ok(native.some((r) => r.selectors.some((s) => /\.ui-card$/.test(s)) && r.body === `corner-shape: superellipse(1.6); border-radius: ${Number((22 * scale).toFixed(4))}px;`), "the pane is superellipse(1.6) on a 28.6 px corner box, written as numbers");

  eq([specificity(".a"), specificity("#x .a::before"), specificity("div > p:hover"), specificity(":is(.a, #x) .b"), specificity(":where(.a, #x) .b"), specificity('button:not(.x)[aria-pressed="true"]'), specificity("a:has(> img)"), specificity("li:nth-child(2n+1)")],
     [[0, 1, 0], [1, 1, 1], [0, 1, 2], [1, 1, 0], [0, 1, 0], [0, 2, 1], [0, 0, 2], [0, 1, 1]], "the build reads a selector's weight as the cascade does: :is(), :not() and :has() weigh their heaviest argument and :where() nothing");
  eq(spreadIs(".p :is(.a, .b)"), [".p .a", ".p .b"], "A SUBJECT THAT IS ONLY A LIST IS WRITTEN AS ITS MEMBERS: an engine files a rule under the class of its subject, and a list of several has none, so it would be tried on every element of the page");
  eq(spreadIs(".p :is(.a, .b)::before"), [".p .a::before", ".p .b::before"], "what follows the list follows each member");
  eq(spreadIs(".p :is(.a.x, .b .c)"), [".p .a.x", ".p :is(.b .c)"], "a member with an ancestor of its own keeps its :is(), because that ancestor need not lie under the rest");
  eq(spreadIs(".p :is(.a, .b .c)"), [".p :is(.a, .b .c)"], "MEMBERS THAT WEIGH DIFFERENTLY ARE LEFT TOGETHER: a list weighs its heaviest member, and written apart the lighter ones would lose to rules they beat in the source");
  eq(spreadIs(".p :is(.a, .b .c)", false), [".p .a", ".p :is(.b .c)"], "where weight does not matter, in the scope's one rule, they are written apart all the same");
  eq(spreadIs(".p button:is(.a, .b)"), [".p button:is(.a, .b)"], "a subject with a name of its own is left as it is");
  eq(spreadIs(".p :is(:is(.a, .b), .c)"), [".p .a", ".p .b", ".p .c"], "and a list inside a list is opened too");
  {
    const loose = [];
    for (const f of report.files) for (const r of parseRules(fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8"), f)) {
      if (!r.decls.has("border-radius")) continue;
      for (const sel of r.selectors) if (spreadIs(sel).length !== 1) loose.push(sel);
    }
    eq(loose, [], "every selector the mirror reads is already written apart where its members weigh the same");
  }
  eq(nestSelector(".a .b"), ".a .b", "a plain selector nests under the design body as it is");
  eq(nestSelector(".flows-body .fx-bar .x"), "&.flows-body .fx-bar .x", "one that names the body joins it");
  eq(nestSelector(G2_PREFIX + " .x"), "&" + G2_PREFIX + " .x", "and a design rule names the body twice, so every mirrored rule weighs its source plus one class and one attribute");
  assert.throws(() => nestSelector(":root .x"), /root selector/); checks++;
  eq(scopeSelector(".a .b"), ".a .b", "in the scope a plain selector is written as it is");
  eq(scopeSelector(G2_PREFIX + " .x"), ".x", "a design rule's subject is written without the root, which the scope already is");
  eq(scopeSelector(G2_PREFIX + ".has-side-open .x"), `:where(:scope):is(${G2_PREFIX}).has-side-open .x`, "unless it asks something more of the root");
  eq(scopeSelector(".flows-body .x"), ":where(:scope).flows-body .x", "and one that names the body names the root");
  eq(scopeSelector("body.flows-body .x"), "body:where(:scope).flows-body .x", "with a tag first where it has one");
  assert.throws(() => scopeSelector("html .x"), /root selector/); checks++;

  for (const name of ["k", "f"]) ok(css.includes(`@property --g2-${name} { syntax: "*"; inherits: false; }`), `--g2-${name} is registered and does not inherit, so a clipped pane does not clip or ring what is inside it`);
  ok(css.includes('@property --g2-o { syntax: "<length>"; inherits: false; initial-value: 0px; }'), "--g2-o is a registered length");
  eq((css.match(/@property /g) || []).length, 3, "three properties are registered, none of them computed from another");
  const nested = tier2.slice(0, tier2.indexOf(`  ${G2_SCOPE} {`));
  const scoped = tier2.slice(tier2.indexOf(`  ${G2_SCOPE} {`));
  eq(G2_SCOPE, `@scope (${G2_PREFIX}) to (svg > *)`, "the path tier's clip lives in a scope: the design body down to, and not into, the content of an svg");
  eq(tier2.split(G2_SCOPE + " {").length, 2, "written once");
  ok(!/clip-path: (?!var\(--g2-k\);)[^;]*;/.test(scoped), "inside it the only clip is the element's own --g2-k");
  ok(scoped.includes("    :focus-visible { outline-offset: var(--g2-f, var(--g2-o)) !important; }"), "a clipped element draws its focus ring inside its outline, where the clip cannot remove it, and every other element keeps the offset its own rule gave it");

  const shapes = new Map([...nested.matchAll(/(--g2-[sp]\d+): (shape\([^;]+\));/g)].map((m) => [m[1], m[2]]));
  eq([...shapes.keys()].sort(), report.shapes.slice().sort(), `the body holds one path for each corner box and each pill height the path tier clips (${shapes.size})`);
  ok(![...shapes.values()].some((text) => /var\(/.test(text)), "each written in numbers: nothing is substituted into a path");
  const u0 = G.unitCorner(G.exponentOf(G.G2_ROLES.pane.k)), up = G.unitCorner(G.exponentOf(G.G2_ROLES.pill.k));
  for (const [name, text] of shapes) {
    const pillShape = name.startsWith("--g2-p");
    const size = Number(name.slice(6)) / 100;
    const role = pillShape ? G.G2_ROLES.pill : G.G2_ROLES.pane;
    const box = pillShape ? [size / 2 * role.scale, size / 2 * role.rise] : [size, size];
    for (const [w, h] of [[320, 180], [96, Math.max(44, Math.ceil(box[1] * 2))], [40, 30]]) {
      const clamp = [Math.min(box[0], w / 2), Math.min(box[1], h / 2)];
      const got = evalShape(text, { w, h });
      const want = G.outline(w, h, [clamp, clamp, clamp, clamp], G.exponentOf(role.k)).filter((s) => s.kind === "C").flatMap((s) => s.points.slice(1));
      eq(got.curves.length, 8, `${name} on ${w}x${h}: the shape() string holds eight cubics`);
      const flat = got.curves.flatMap((c) => [c.c1, c.c2, c.to]);
      ok(flat.every((pt, i) => Math.hypot(pt[0] - want[i][0], pt[1] - want[i][1]) < 2e-3), `${name} on ${w}x${h}: EVALUATED WITH NUMBERS, THE shape() STRING IS THE LEAF'S OUTLINE, CONTROL POINT FOR CONTROL POINT, each axis held to half its side`);
    }
  }
  const pane = shapes.get(`--g2-s${Math.round(22 * scale * 100)}`);
  ok(pane, "the 22 px pane has its path");
  const term = `min(${Number((22 * scale * u0.p).toFixed(4))}px, ${Number((50 * u0.p).toFixed(4))}%)`;
  ok(pane.includes(term), "and its control point is written where the planted build moves it");
  const moved = pane.split(term).join(`min(${Number((22 * scale * u0.p * 1.03).toFixed(4))}px, ${Number((50 * u0.p * 1.03).toFixed(4))}%)`);
  const good = G.outline(320, 180, 28.6, G.exponentOf(G.G2_ROLES.pane.k)).filter((s) => s.kind === "C").flatMap((s) => s.points.slice(1));
  ok(evalShape(moved, { w: 320, h: 180 }).curves.flatMap((c) => [c.c1, c.c2, c.to]).some((pt, i) => Math.hypot(pt[0] - good[i][0], pt[1] - good[i][1]) > 0.5), "PLANTED WRONG BUILD FAILS: a control point moved 3 per cent is 0.6 px off the leaf's at the pane size");

  const floor = G.pathFloor(), pillFloor = 2 * G.pathFloor(G.G2_ROLES.pill);
  near(floor, G.G2_PATH_GAP / (G.hugGap(G.exponentOf(G.G2_ROLES.pane.k)).gap * G.G2_ROLES.pane.scale), 1e-12, "the path floor is the design radius at which the path leaves its hugging arc by the stated gap");
  ok(floor > 12.5 && floor < 12.6 && G.G2_PATH_GAP === 0.25, `under ${floor.toFixed(2)} px of design radius the path and the arc that hugs it differ by less than a quarter of a pixel`);
  ok(pillFloor > 37.6 && pillFloor < 37.8 && Math.abs(report.pillFloor - pillFloor) < 1e-9 && Math.abs(report.floor - floor) < 1e-9, `and a pill under ${pillFloor.toFixed(1)} px of height likewise`);
  const mirror = rulesOf(nested);
  const PATH = /^border-radius: min\((\d*\.?\d+)px, (\d*\.?\d+)%\); --g2-k: var\((--g2-s\d+)\); --g2-f: -2px;$/;
  const ARC = /^border-radius: (\d*\.?\d+)px(?: !important)?; --g2-k: initial(?: !important)?; --g2-f: initial(?: !important)?;$/;
  let paths = 0, arcs = 0;
  const wrong = [];
  for (const r of mirror.filter((x) => !designs(x))) {
    const p = PATH.exec(r.body), a = ARC.exec(r.body);
    if (p) {
      paths += r.selectors.length;
      const box = Number(p[3].slice(6)) / 100;
      if (Math.abs(Number(p[1]) - box * u0.hug) > 1e-3 || Math.abs(Number(p[2]) - 50 * u0.hug) > 1e-3) wrong.push(`${r.selectors[0]}: a rim arc of ${p[1]}px for a ${box}px corner box`);
      if (box / scale < floor) wrong.push(`${r.selectors[0]}: clipped under the floor`);
      if (!shapes.has(p[3])) wrong.push(`${r.selectors[0]}: a path the body does not hold`);
    } else if (a && Number(a[1]) > 0 && Number(a[1]) < 99) {
      arcs += r.selectors.length;
      if (Number(a[1]) / (scale * u0.hug) >= floor + 1e-3) wrong.push(`${r.selectors[0]}: left on an arc of ${a[1]}px, which is not under the floor`);
    }
  }
  eq(wrong, [], "IN THE PATH TIER A RADIUS UNDER THE FLOOR TAKES ITS HUGGING ARC AS A PLAIN LENGTH AND IS NOT CLIPPED, AND EVERY OTHER KNOWN RADIUS IS CLIPPED TO ITS PATH WITH THE HUGGING ARC AS ITS RIM");
  eq([paths, arcs], [report.paths, report.arcs], `${report.paths} selectors are clipped and ${report.arcs} sit under the floor`);
  ok(report.paths > 60 && report.arcs > 210 && report.pillPaths > 10 && report.pillArcs > 30, "panes, sheets and 44 px capsules are on the path; chips, buttons and small capsules are on the arc");
  ok(mirror.filter((r) => /^border-radius: [^;]+; --g2-k: initial(?: !important)?; --g2-f: initial(?: !important)?;$/.test(r.body)).length > 300 && !mirror.some((r) => /--g2-k: [^;]+; (?!--g2-f: )/.test(r.body)), "every radius rule of the path tier sets the clip and the ring together with the radius, so a smaller radius on the same element clears the clip of a larger one");

  const cutList = splitSelectors(/^\s*(.+) \{ clip-path: var\(--g2-k\); \}$/m.exec(scoped)[1]);
  eq(cutList, cutListOf(report.cut), "the scope's one rule lists the selectors the mirror can clip, in the scope's own form");
  const canClip = new Set();
  for (const r of mirror) if (/--g2-k: (?!initial)/.test(r.body)) for (const s of r.selectors) canClip.add(unnest(s));
  eq([...canClip].sort(), report.cut, "and they are exactly the selectors of the rules that set a clip: a path, a height or a radius only the page knows, four corners that differ, or an inherited one");
  ok(report.cut.some((s) => /\.ui-card$/.test(s)) && !report.cut.includes(".ui-chip"), "the pane is listed and a chip is not");
  const without = report.cut.filter((s) => !/\.ui-card$/.test(s));
  ok([...canClip].some((s) => !without.includes(s)), "PLANTED WRONG BUILD FAILS: a list without the pane's selectors leaves a rule that sets a clip unreached");

  const exceptions = rulesOf(nested).filter((r) => /^--g2-k: initial !important/.test(r.body));
  ok(exceptions.length >= report.reach && exceptions.every((r) => r.body === "--g2-k: initial !important; --g2-f: initial !important;"), "an element that must not be clipped has its clip and its ring cleared above every radius rule");
  const freed = new Set(exceptions.flatMap((r) => r.selectors.map(unnest)));
  ok(report.unclipped.every((s) => freed.has(s)), `every host of a part that reaches outside, every selector with an outer shadow and every stated track is freed (${report.unclipped.length})`);
  ok(freed.has(".ui-pop") && freed.has(".ui-seg-i") && !freed.has(".ui-card") && !freed.has(".flows-body .flows-auth__card"), "a popover keeps its lift and a segmented button its hit area, while a pane the design sheet flattens is clipped");
  const kept = rulesOf(nested).filter((r) => /^clip-path: /.test(r.body));
  ok(kept.length > 10 && kept.every((r) => /^clip-path: (?!none)[^;]+ !important;$/.test(r.body)), "a clip path the page's own sheets set is restated above every radius rule, so it is never replaced");
  eq(kept.reduce((n, r) => n + r.selectors.length, 0), report.clips, `all ${report.clips} of them`);
  let rings = 0;
  for (const [f, text] of sheets) for (const r of parseRules(text, f)) if (r.decls.has("outline-offset") && !old(r) && !settled(r)) rings += r.selectors.length;
  eq(report.rings, rings, `every outline-offset of the Flows sheets is mirrored for the ring fallback (${rings} selectors)`);
  ok(mirror.filter((r) => /^--g2-o: /.test(r.body)).length > 80, "as rules of the path tier's mirror");

  const finals = new Map(), kit = (f) => /^flows-lux[\w-]*\.css$/.test(f);
  for (const f of [...report.files, ...fs.readdirSync(path.join(ROOT, "assets/css")).filter(kit)]) for (const r of parseRules(fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8"), f)) {
    if (!(kit(f) || settled(r)) || old(r) || !r.decls.has("border-radius")) continue;
    for (const sel of r.selectors) finals.set(r.ctx.join(" ") + "\n" + sel, sel);
  }
  const curveOf = (r) => { const v = r.decls.get("border-radius").replace(/\s*!important$/, ""), own = r.decls.get("corner-shape"); return own || (/^(?:inherit|unset|revert|revert-layer)$/.test(v) ? v : /^0(?:px)?$|^(?:[5-9]\d|100)%$/.test(v) ? "round" : k(G.G2_ROLES.pane)); };
  const curved = new Map();
  for (const f of [...report.files, ...fs.readdirSync(path.join(ROOT, "assets/css")).filter(kit)]) for (const r of parseRules(fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8"), f)) {
    if (!(kit(f) || settled(r)) || old(r) || !r.decls.has("border-radius")) continue;
    const said = `${curveOf(r)}; ${TOKENS.get(plain(r)) || r.decls.get("border-radius")}`;
    for (const sel of r.selectors) { if (!curved.has(sel)) curved.set(sel, new Set()); curved.get(sel).add(said); }
  }
  const stated = new Set([...report.files, ...fs.readdirSync(path.join(ROOT, "assets/css")).filter(kit)].flatMap((f) => parseRules(fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8"), f)).filter((r) => r.decls.has("border-radius")).map((r) => TOKENS.get(plain(r)) || r.decls.get("border-radius")));
  const faults = (built) => {
    const bad = [], one = built.css.indexOf("@supports " + G2_TIER1 + " {"), two = built.css.indexOf("@supports " + G2_TIER2 + " {");
    const native = rulesOf(built.css.slice(one, two)), first = native.findIndex(designs), box = (r) => /border-radius: ([^;]+);/.exec(r.body)[1];
    const said = native.filter(designs);
    if (said.some((r) => /calc\(|px \/ |var\(--g2/.test(r.body)) || said.some((r) => !stated.has(box(r)))) bad.push("the native tier scales a radius that is already a corner box");
    if (first < 0 || native.slice(first).some((r) => !designs(r))) bad.push("an older radius stands after the design's own");
    const shape = (r) => /^corner-shape: ([^;]+);/.exec(r.body)[1];
    const flat = said.flatMap((r) => r.selectors.map((s) => [unnest(s), `${shape(r)}; ${box(r)}`])).filter(([s, body]) => !curved.has(s) || !curved.get(s).has(body));
    if (flat.length) bad.push("a corner of the design is left round, or a circle of it is squared: " + flat.slice(0, 3).map((x) => x.join(" is ")).join(" and "));
    const told = new Set(said.flatMap((r) => r.selectors.map(unnest))), lost = [...finals.values()].filter((s) => !told.has(s));
    if (lost.length) bad.push("an older radius still wins on " + lost.slice(0, 3).join(" and "));
    const lead = said.findIndex((r) => r.selectors.map(unnest).includes('.flows-body[data-lux="1"] .ui-card')), page = said.findIndex((r) => r.selectors.map(unnest).some((s) => s.includes(".hm-stage")));
    if (!(lead >= 0 && lead < page)) bad.push("a page's radius stands before the kit's");
    const all = rulesOf(built.css.slice(two)), lines = all.filter((r) => r.selectors.some((s) => s.includes(G2_FINAL)));
    const arcs = lines.concat(all.filter((r) => designs(r) && /border-radius/.test(r.body) && !lines.includes(r)));
    if (arcs.some((r) => /clip-path|var\(--g2-s|var\(--g2-p/.test(r.body)) || arcs.some((r) => /border-radius/.test(r.body) && !stated.has(box(r)))) bad.push("the path tier recuts one");
    const free = new Set(all.filter((r) => /^border-radius: [^;]+; --g2-k: initial( !important)?; --g2-f: initial\1;$/.test(r.body) && designs(r)).flatMap((r) => r.selectors.map(unnest)));
    const left = [...finals.values()].filter((s) => !free.has(s));
    if (left.length) bad.push("where there is no corner-shape an older arc or an older clip still wins on " + left.slice(0, 3).join(" and "));
    const cornered = all.map((r, i) => [r, i]).filter(([r]) => /border-radius/.test(r.body)), begin = cornered.findIndex(([r]) => designs(r));
    if (begin < 0 || cornered.slice(begin).some(([r]) => !designs(r))) bad.push("in the path tier an older radius stands after the design's own");
    return bad;
  };
  ok(finals.size > 60, `the design's own rules state ${finals.size} radii`);
  eq([faults({ css, report }), report.final], [[], finals.size], "THE DESIGN'S OWN RADII ARE FINAL: they are corner boxes already, so both tiers restate them unscaled, last and at the weight of the mirror they would otherwise lose to, the native one on the registered curve, and the path tier takes the older clip off exactly the elements they restyle");
  const threeOf = (tier) => parseRules(fs.readFileSync(path.join(ROOT, "assets/css/flows-lux.css"), "utf8"), "flows-lux.css").filter((r) => r.selectors.includes('.flows-body[data-lux="1"]') && r.decls.has("--lx-r") && r.ctx.some((c) => /not \(corner-shape/.test(c)) === tier).map((r) => ["--lx-r", "--lx-r-ctl", "--lx-r-cell"].map((name) => parseFloat(r.decls.get(name))));
  const [boxes] = threeOf(false), [bows] = threeOf(true);
  ok(boxes && bows && boxes.every((v, i) => Math.abs(v - bows[i] * G.G2_ROLES.pane.scale) < 1e-9), `the design's three corner boxes are ${G.G2_ROLES.pane.scale} times the three arcs it draws where there is no corner-shape (${boxes} and ${bows})`);
  const off = boxes.map((v, i) => arcDistance(G.exponentOf(G.G2_ROLES.pane.k), [v, v], [bows[i], bows[i]]));
  ok(off.every((d) => d <= NARROW_LINE), `and each arc lies within ${NARROW_LINE} px of the corner it stands in for (${off.map((d) => d.toFixed(3)).join(", ")} px)`);
  for (const [name, swap] of [["a final radius scaled like a design radius", [["const final = (r) => r.selectors.every((s) => s.includes(G2_FINAL)) || boxed(r);", "const final = () => false;"]]], ["a rebuilt page's own corner box scaled once more", [["return boxes.has(value) || /var\\(--lx-r[-)]/.test(value) || r.decls.has(\"corner-shape\");", "return false;"]]], ["a corner box written as a number left as wide where there is no corner-shape", [["value = boxes.get(stated) || stated;", "value = stated;"]]], ["a final radius left to a lighter rule than the mirror of the old one", [["    emit(t1, r.ctx, r.selectors, d1(finalShape(r, value), value, bang));", "    if (false) emit(t1, r.ctx, r.selectors, d1(finalShape(r, value), value, bang));"]]], ["a final radius scaled once more", [["emit(t1, r.ctx, r.selectors, d1(finalShape(r, value), value, bang));", "emit(t1, r.ctx, r.selectors, d1(finalShape(r, value), scaled(value), bang));"]]], ["a page's radius before the kit's", [["layer(a) - layer(b)", "layer(b) - layer(a)"]]], ["a corner of the design left round", [["kind === \"zero\" || kind === \"round\" ? \"round\"", "kind !== \"pill\" ? \"round\""]]], ["a small corner of the design left round", [["return kind === \"inherit\" ? value", "return /^[1-3]px$/.test(value) ? \"round\" : kind === \"inherit\" ? value"]]], ["the design's own radius told to one tier only, so the older arc wins in Safari", [["    emit(t2, r.ctx, r.selectors, d2(value, \"none\", false, bang));", "    emit(t2, r.ctx, r.selectors, \"--g2-k: initial; --g2-f: initial;\");"]]], ["the design's own arc scaled where there is no corner-shape", [["emit(t2, r.ctx, r.selectors, d2(value, \"none\", false, bang));", "emit(t2, r.ctx, r.selectors, d2(scaled(value), \"none\", false, bang));"]]], ["an older clip left on a final radius", [["    emit(t2, r.ctx, r.selectors, d2(value, \"none\", false, bang));", "    emit(t2, r.ctx, r.selectors, `border-radius: ${value}${bang};`);"]]]]) {
    const wrong = await loadMutated("scripts/build-flows-glass.mjs", [...swap, ['path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")', JSON.stringify(ROOT)], ["if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {", "if (false) {"]]);
    ok(faults(await wrong.buildGlass({ root: ROOT })).length > 0, "PLANTED WRONG BUILD FAILS: " + name);
  }

  const defs = new Map([["--edge", new Set(["inset 0 0 0 1px red"])], ["--lift", new Set(["0 8px 24px black"])], ["--both", new Set(["var(--edge), var(--lift)"])], ["--loop", new Set(["var(--loop)"])]]);
  eq([outerShadow("inset 0 1px 0 red, inset 0 0 0 1px blue", defs), outerShadow("none", defs), outerShadow("var(--edge)", defs), outerShadow("var(--lift)", defs), outerShadow("var(--edge), var(--both)", defs), outerShadow("0 0 0 2px red", defs), outerShadow("var(--loop)", defs), outerShadow("var(--unknown)", defs)], [false, false, false, true, true, true, false, false], "an outer shadow is one layer that is not inset, read through the tokens the sheets define");
}

{
  const order = (html) => [...html.matchAll(/<link rel="stylesheet" href="\/assets\/css\/([\w.-]+)\.css\?v=\d+"/g)].map((m) => m[1]);
  const judge = (list) => { const at = list.indexOf("flows-d2"); return at > 0 && list.slice(at, at + 5).join(" ") === "flows-d2 flows-g2 flows-glass flows-lux-glass flows-lux" && !list.slice(0, at).some((f) => /^flows-(?:g2|glass|lux)/.test(f)); };
  const home = order(PAGES.designShell(PAGES.overviewPage({ username: "g2", net: true, design: true }), true)), door = order(PAGES.designShell(PAGES.loginPage(), true));
  ok(judge(home) && judge(door), "the design links its generated sheet after the design sheet, so the mirror of a design rule follows the rule, then the glass, and the sheet whose radii are final after them all: " + home.join(", "));
  ok(!judge(home.filter((f) => f !== "flows-g2").toSpliced(1, 0, "flows-g2")) && !judge(home.filter((f) => f !== "flows-lux").toSpliced(home.indexOf("flows-g2"), 0, "flows-lux")), "PLANTED WRONG BUILD FAILS: a mirror before the rules it mirrors, or final radii before the mirror");
  const leaf = fs.readFileSync(path.join(ROOT, "shared/flows-g2.js"), "utf8");
  ok(!/^import /m.test(leaf) && !/\bDate\b|\bdocument\b|\bwindow\b|Math\.random/.test(leaf), "the leaf imports nothing and reads no clock, no document and no random number");
}

console.log(`✓ flows-g2: ${checks} assertions — the house corner as a two-cubic path in closed form: zero curvature on both sides of every join with a straight edge, one curvature maximum per corner, within 0.0012 of a corner box of superellipse(1.6) and 0.0017 of superellipse(1.25), the hugging arc that contains it, five planted wrong constructions that each fail, and the generated sheet held to the leaf: every border-radius of the Flows sheets mirrored, a literal exponent and corner box in the native tier, a hugging arc below the floor and a shape() above it in the path tier, every shape() string evaluated control point for control point, and one scoped rule that clips`);
