import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as G from "../shared/flows-g2.js";
import { buildGlass, parseRules, nestSelector, entriesOf, G2_OUT, G2_PREFIX, G2_TIER1, G2_TIER2, G2_SCOPE } from "../scripts/build-flows-glass.mjs";
import { evalShape } from "./lib/g2-world.mjs";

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
const lastCompoundOf = (sel) => { let depth = 0, from = 0; for (let i = 0; i < sel.length; i++) { const ch = sel[i]; if (ch === "(" || ch === "[") depth++; else if (ch === ")" || ch === "]") depth--; else if (depth === 0 && /[\s>+~]/.test(ch)) from = i + 1; } return sel.slice(from).replace(/^&/, ""); };

const { css, report } = await buildGlass();
{
  eq(fs.readFileSync(path.join(ROOT, G2_OUT), "utf8"), css, `${G2_OUT} IS WHAT scripts/build-flows-glass.mjs WRITES: run node scripts/build-flows-glass.mjs`);
  eq((await buildGlass()).css, css, "two builds are byte identical");
  eq(report.unmeasured, [], "every pill selector has a height the mirror can read");
  ok(!/\/\*/.test(css), "the generated sheet carries no comment");
  const sheets = report.files.map((f) => [f, fs.readFileSync(path.join(ROOT, "assets/css", f), "utf8")]);
  let declared = 0;
  for (const [f, text] of sheets) {
    for (const r of parseRules(text, f)) if (r.decls.has("border-radius") && !r.ctx.some((c) => /^@supports\s*\(\s*corner-shape/.test(c))) declared += r.selectors.length;
    ok(!/border-(?:top|bottom|start|end)-(?:left|right|start|end)-radius/.test(text), `${f}: no corner is rounded by a longhand the mirror does not read`);
  }
  const { radius, zero, pill, round, corners, own, inherit } = report;
  eq(radius + zero + pill + round + corners + own + inherit, declared, `EVERY border-radius DECLARATION OF THE ${sheets.length} FLOWS SHEETS IS MIRRORED (${declared} selectors)`);
  ok(report.files[0] === "base.css" && report.files[1] === "flows.css" && report.files.at(-1) === "flows-d2.css", "the mirror follows the order the pages link their sheets in: base, the shell, the page sheets, the design sheet last");
  const mirror = css.slice(css.indexOf(G2_PREFIX + " {"), css.indexOf("@supports " + G2_TIER1 + " {"));
  const lines = mirror.split("\n").filter((l) => /--g2-r:/.test(l));
  eq(lines.length >= 600, true, `the mirror holds ${lines.length} radius rules`);
  ok(lines.every((l) => /--g2-r: [^;]+; --g2-q: (?:0|1|2|inherit)(?: !important)?; --g2-t: (?:|initial|inherit)(?: !important)?;/.test(l)), "each sets the radius, the role index and the clip toggle together, so a later rule never inherits half of an earlier one");
  ok(lines.filter((l) => /--g2-q: 1;/.test(l)).every((l) => /--g2-r: 999px;/.test(l)), "a pill's mirrored radius is 999px");
  ok(lines.filter((l) => /--g2-q: 2/.test(l)).every((l) => /--g2-t: initial/.test(l)), "a full circle is never clipped");
  ok(lines.filter((l) => /--g2-r: 0px/.test(l)).every((l) => /--g2-t: initial/.test(l)), "and neither is a square corner");
  eq(nestSelector(".a .b"), ".a .b", "a plain selector nests under the design body as it is");
  eq(nestSelector(".flows-body .fx-bar .x"), "&.flows-body .fx-bar .x", "one that names the body joins it");
  eq(nestSelector(G2_PREFIX + " .x"), "&" + G2_PREFIX + " .x", "and a design rule names the body twice, so every mirrored rule weighs its source plus one class and one attribute");
  assert.throws(() => nestSelector(":root .x"), /root selector/); checks++;

  const t = G.roleTable();
  const tier1 = css.slice(css.indexOf("@supports " + G2_TIER1 + " {"), css.indexOf("@supports " + G2_TIER2 + " {"));
  const tier2 = css.slice(css.indexOf("@supports " + G2_TIER2 + " {"));
  eq(G2_SCOPE, `@scope (${G2_PREFIX}) to (svg > *)`, "each tier's rule lives in a scope: the design body down to, and not into, the content of an svg");
  eq([tier1, tier2].map((t) => t.split(G2_SCOPE + " {").length), [2, 2], "written once in each tier");
  const listOf = (t) => splitSelectors(t.slice(t.indexOf(G2_SCOPE + " {")).split("\n")[1].trim().replace(/ \{.*$/, ""));
  const listed = listOf(tier1);
  eq(listed, report.keys, "the native tier's rule lists the keys");
  eq(listOf(tier2), report.keys, "and the path tier's rule lists the same ones");
  const bodyOf = (t) => { const from = t.indexOf(G2_SCOPE + " {"); return t.slice(from, t.indexOf("\n  }", from)); };
  ok(!bodyOf(tier1).slice(G2_SCOPE.length).includes("@") && !bodyOf(tier2).slice(G2_SCOPE.length).includes("@"), "no group rule is nested inside the rule that lists the keys: a nested group is matched as one :is() of every key, on every element");
  const unmirror = (sel) => (sel.startsWith("&" + G2_PREFIX) ? sel.slice(1) : sel.startsWith("&") ? sel.slice(1) : sel.replace(/^body&/, "body"));
  const covered = (keys) => {
    const missing = [];
    for (const line of mirror.split("\n")) {
      const m = /^\s*(.+?) \{ --g2-r: ([^;]+?)(?: !important)?; --g2-q: /.exec(line);
      if (!m || m[2] === "0px") continue;
      for (const sel of splitSelectors(m[1])) for (const k of entriesOf(unmirror(sel))) if (!keys.includes(k)) missing.push(`${sel} needs ${k}`);
    }
    return missing;
  };
  eq(covered(listed), [], "EVERY MIRRORED RULE THAT CAN ROUND AN ELEMENT IS REACHED BY THE TIER RULE: by a class of its subject, or by the whole selector where the subject has none");
  ok(covered(listed.filter((k) => k !== ".ui-card")).some((m) => /needs \.ui-card$/.test(m)), "PLANTED WRONG BUILD FAILS: a list without the pane's class leaves the pane on its arc");
  const classes = listed.filter((k) => /^\.[\w-]+(?:::[\w-]+)?$/.test(k)), whole = listed.filter((k) => !classes.includes(k));
  ok(whole.every((k) => /^:where\(.+\)(?:::[\w-]+)?$/.test(k)), "every other entry is a whole selector at no specificity, so the tier rule weighs the scope's own and an explicit corner rule always outranks it");
  const bare = whole.filter((k) => /^:where\((?:\*|[a-z][\w-]*)\)/.test(k));
  eq(bare, [], "NO ENTRY IS A BARE TAG OR THE UNIVERSAL SELECTOR: the tier rule is tried only on an element that carries a listed class or sits where a radius rule put it");
  console.log(`    the tier rule: ${classes.length} class keys, ${whole.length} whole selectors`);
  for (const [selector, entries] of [[".ui-card", [".ui-card"]], [".x button.ui-seg-i:hover", [".ui-seg-i"]], [".a:is(.b, .c)::after", [".a::after"]], [".fx-doc :is(h2, h3)", [":where(.fx-doc h2)", ":where(.fx-doc h3)"]], [":is(.x .y, .z > button)::before", [".y::before", ":where(.z > button)::before"]], [".ui-legend span", [":where(.ui-legend span)"]], [G2_PREFIX + " :is(.pill a, .pill__ind)", [":where(.pill a)", ".pill__ind"]], [G2_PREFIX + " .tl table td", [":where(.tl table td)"]], ["#mkStage", [":where(#mkStage)"]], [".fx-doc:not(:has(> section, > .fx-doc-list))", [".fx-doc"]]]) {
    eq(entriesOf(selector), entries, `the tier entry of ${selector}`);
  }
  const numbers = (text) => [...text.matchAll(/-?\d+\.?\d*(?:e-?\d+)?/g)].map(Number);
  const polyOf = (prop, text) => { const m = new RegExp(prop + "calc\\(([^;]*?)\\)(?:\\)| !important|;)").exec(text); return m ? m[1] : null; };
  const kText = /corner-shape: superellipse\(calc\(([^;]+?)\)\) !important;/.exec(tier1)[1];
  const kq = (q) => Function("q", "return " + kText.replace(/var\(--g2-q\)/g, "q"))(q);
  eq([0, 1, 2].map((q) => Number(kq(q).toFixed(6))), [1.6, 1.25, 1], "TIER 1 DRAWS superellipse(1.6), superellipse(1.25) AND A CIRCLE BY THE ROLE INDEX");
  ok(/border-radius: calc\(var\(--g2-r\) \* calc\([^;]+\)\) \/ calc\(var\(--g2-r\) \* calc\([^;]+\)\) !important;/.test(tier1), "and scales the mirrored radius");
  const expr = (name) => new RegExp(`--g2-${name}: var\\(--g2-t\\) calc\\(([^;]+)\\);`).exec(tier2)[1];
  const at = (text, q) => Function("q", "return " + text.replace(/var\(--g2-q\)/g, "q"))(q);
  for (const [q, role] of G.G2_INDEXED.entries()) {
    if (role.k === 1) continue;
    const u = G.unitCorner(G.exponentOf(role.k));
    near(at(expr("m"), q), u.m, 1e-6, `tier 2, index ${q}: the diagonal coefficient in the sheet is the leaf's`);
    near(at(expr("p"), q), u.p, 1e-6, `tier 2, index ${q}: THE CONTROL POINT IN THE SHEET IS THE LEAF'S`);
  }
  const shape = G.shapeCss(G.cornerTerms("var(--g2-x)", "var(--g2-y)", "var(--g2-m)", "var(--g2-p)"));
  ok(tier2.includes(`--g2-s: var(--g2-t) ${shape};`), "tier 2's path is the leaf's shape() and no hand-typed control point");
  ok(tier2.includes("clip-path: var(--g2-c, var(--g2-s, none)) !important;"), "a clip path of the page's own wins over the generated one, and an element with neither is not clipped");
  ok(/--g2-b: var\(--g2-t\) calc\(var\(--g2-x\) \* calc\([^;]+\)\) \/ calc\(var\(--g2-y\) \* calc\([^;]+\)\);/.test(tier2) && tier2.includes("border-radius: var(--g2-b, var(--g2-r)) !important;"), "a clipped element's rim takes the hugging arc, and an element that is not clipped keeps its design radius");
  for (const name of ["e", "x", "y", "m", "p", "s", "b", "f"]) ok(new RegExp(`--g2-${name}: var\\(--g2-t\\) `).test(tier2), `--g2-${name} is computed only where the clip toggle is on`);
  for (const name of ["e", "x", "y"]) ok(css.includes(`@property --g2-${name} { syntax: "<length-percentage>"; inherits: false; initial-value: 0px; }`), `--g2-${name} is registered, so the path string is built from computed lengths and not from nested expressions`);
  const floor = G.pathFloor();
  near(floor, G.G2_PATH_GAP / (G.hugGap(G.exponentOf(G.G2_ROLES.pane.k)).gap * G.G2_ROLES.pane.scale), 1e-12, "the path floor is the design radius at which the path leaves its hugging arc by the stated gap");
  ok(floor > 5 && floor < 5.1 && G.G2_PATH_GAP === 0.1, `under ${floor.toFixed(2)} px of design radius the path and the arc that hugs it differ by less than 0.1 px`);
  const literal = lines.map((l) => /--g2-r: (\d*\.?\d+)px(?: !important)?; --g2-q: 0(?: !important)?; --g2-t: (|initial)(?: !important)?;/.exec(l)).filter(Boolean);
  ok(literal.length > 200 && literal.every((m) => Number(m[1]) === 0 || (Number(m[1]) < floor) === (m[2] === "initial")), "IN THE PATH TIER A LITERAL RADIUS UNDER THE FLOOR KEEPS ITS ARC AND EVERY OTHER ONE IS CLIPPED TO THE PATH");
  eq(report.arcs, literal.filter((m) => Number(m[1]) > 0 && Number(m[1]) < floor).length, `${report.arcs} selectors sit under the floor`);
  for (const [w, h, x, y] of [[320, 180, 28.6, 28.6], [96, 28, 10.4, 10.4], [120, 32, 20.8, 16]]) {
    for (const [name, role] of roles) {
      const u = G.unitCorner(G.exponentOf(role.k));
      const got = evalShape(shape, { w, h, vars: { "--g2-x": x, "--g2-y": y, "--g2-m": u.m, "--g2-p": u.p } });
      const want = G.outline(w, h, [[x, y], [x, y], [x, y], [x, y]], G.exponentOf(role.k)).filter((s) => s.kind === "C").flatMap((s) => s.points.slice(1));
      eq(got.curves.length, 8, `${name} ${w}x${h}: the shape() string holds eight cubics`);
      const flat = got.curves.flatMap((c) => [c.c1, c.c2, c.to]);
      ok(flat.every((pt, i) => Math.hypot(pt[0] - want[i][0], pt[1] - want[i][1]) < 1e-9), `${name} ${w}x${h}: EVALUATED WITH NUMBERS, THE shape() STRING IS THE LEAF'S OUTLINE, CONTROL POINT FOR CONTROL POINT`);
    }
  }
  const u0 = G.unitCorner(G.exponentOf(G.G2_ROLES.pane.k));
  const bad = evalShape(shape, { w: 320, h: 180, vars: { "--g2-x": 28.6, "--g2-y": 28.6, "--g2-m": u0.m, "--g2-p": u0.p * 1.03 } });
  const good = G.outline(320, 180, 28.6, G.exponentOf(G.G2_ROLES.pane.k)).filter((s) => s.kind === "C").flatMap((s) => s.points.slice(1));
  ok(bad.curves.flatMap((c) => [c.c1, c.c2, c.to]).some((pt, i) => Math.hypot(pt[0] - good[i][0], pt[1] - good[i][1]) > 0.5), "PLANTED WRONG BUILD FAILS: a control point moved 3 per cent is 0.6 px off the leaf's at the pane size");
  ok(/@supports \(not \(corner-shape: superellipse\(2\)\)\) and \(clip-path: shape\(/.test(css), "tier 2 applies where shape() parses and corner-shape does not");
  ok(tier2.includes("--g2-f: var(--g2-t) -2px;") && tier2.includes("    :focus-visible { outline-offset: var(--g2-f, var(--g2-o)) !important; }") && !tier1.includes("outline-offset"), "in tier 2 a clipped element draws its focus ring inside its outline, where the clip cannot remove it, and every other element keeps the offset its own rule gave it");
  let rings = 0;
  for (const [f, text] of sheets) for (const r of parseRules(text, f)) if (r.decls.has("outline-offset") && !r.ctx.some((c) => /^@supports\s*\(\s*corner-shape/.test(c))) rings += r.selectors.length;
  eq(report.rings, rings, `every outline-offset of the Flows sheets is mirrored for that fallback (${rings} selectors)`);
  eq(mirror.split("\n").filter((l) => /--g2-o: /.test(l)).length > 80, true, "as rules of the mirror");
  eq(numbers(expr("m")).length >= 3, true, "the coefficients are written as numbers");
  ok(polyOf("--g2-p: var\\(--g2-t\\) ", tier2) !== null, "and read back");
}

{
  const pages = fs.readFileSync(path.join(ROOT, "shared/flows-pages.js"), "utf8");
  ok(/flows-d2\.css"\)\}">\\n<link rel="stylesheet" href="\$\{v\("\/assets\/css\/flows-g2\.css"\)\}">\\n<link rel="stylesheet" href="\$\{v\("\/assets\/css\/flows-glass\.css"\)\}">\\n<\/head>/.test(pages), "the design switch links the generated sheet after the design sheet, so the mirror of a design rule follows the rule, and the glass sheet last");
  const leaf = fs.readFileSync(path.join(ROOT, "shared/flows-g2.js"), "utf8");
  ok(!/^import /m.test(leaf) && !/\bDate\b|\bdocument\b|\bwindow\b|Math\.random/.test(leaf), "the leaf imports nothing and reads no clock, no document and no random number");
}

console.log(`✓ flows-g2: ${checks} assertions — the house corner as a two-cubic path in closed form: zero curvature on both sides of every join with a straight edge, one curvature maximum per corner, within 0.0012 of a corner box of superellipse(1.6) and 0.0017 of superellipse(1.25), the hugging arc that contains it, five planted wrong constructions that each fail, and the generated sheet held to the leaf: every border-radius of the Flows sheets mirrored, the role polynomials, and the shape() string evaluated control point for control point`);
