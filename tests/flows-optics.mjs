import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import * as O from "../shared/flows-optics.js";
import { G2_ROLES, cornerField, exponentOf, superellipseDistance, superellipseNearest, superellipsePoint } from "../shared/flows-g2.js";
import * as B from "../scripts/build-flows-glass.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const near = (a, b, tol, msg) => { assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} against ${b}, off by ${Math.abs(a - b)} over ${tol}`); checks++; };
const fails = (fn, msg) => { let threw = false; try { fn(); } catch { threw = true; } assert.ok(threw, msg); checks++; };

const DEG = Math.PI / 180;
const BK7 = "N-BK7";
const N = O.bandIndices(BK7);
const SELLMEIER = { b: [1.03961212, 0.231792344, 1.01046945], c: [0.00600069867, 0.0200179144, 103.560653] };
const sellmeier = (nm) => { const l2 = (nm / 1000) ** 2; return Math.sqrt(1 + SELLMEIER.b.reduce((s, b, i) => s + b * l2 / (l2 - SELLMEIER.c[i]), 0)); };

{
  const { a, b } = O.cauchy(BK7);
  near(O.indexAt(BK7, O.FRAUNHOFER.d), O.GLASSES[BK7].nd, 1e-12, "the two-term Cauchy fit passes through the catalogue index at the d line");
  near((O.GLASSES[BK7].nd - 1) / (O.indexAt(BK7, O.FRAUNHOFER.F) - O.indexAt(BK7, O.FRAUNHOFER.C)), O.GLASSES[BK7].vd, 1e-9, "the fit reproduces the catalogue Abbe number from its own F and C indices");
  ok(a > 1.5 && a < 1.51 && b > 0.004 && b < 0.0045, `the fitted coefficients are the crown glass's (${a}, ${b})`);
  for (const [band, nm] of Object.entries(O.BANDS)) near(N[band], sellmeier(nm), 2e-4, `the fitted index at ${nm} nm is the data sheet's Sellmeier index`);
  ok(N.b > N.g && N.g > N.r, "the index falls with wavelength: blue bends most");
  near(O.GLASSES[BK7].nd, sellmeier(O.FRAUNHOFER.d), 1e-5, "the catalogue index is the data sheet's own at the d line");
  fails(() => O.cauchy("N-NOPE"), "an unknown glass is refused");
  fails(() => O.cauchy({ nd: 1, vd: 60 }), "air is not a glass");
}

{
  for (const n of [N.r, N.g, N.b, 1.33, 2.4]) {
    near(O.fresnel(1, n), ((n - 1) / (n + 1)) ** 2, 1e-15, `at normal incidence the reflectance is ((n - 1) / (n + 1))^2 for n ${n}`);
    near(O.fresnel(1, n), O.normalReflectance(n), 0, "normalReflectance is that closed form");
    near(O.fresnelParts(Math.cos(O.brewster(n)), n).p, 0, 1e-28, `at Brewster's angle atan(n) the parallel term vanishes for n ${n}`);
    ok(O.fresnelParts(Math.cos(O.brewster(n)), n).s > 0.01, "and the perpendicular term does not");
    near(O.fresnel(0, n), 1, 1e-15, "at grazing incidence the reflectance is 1");
    const c = O.critical(n);
    near(Math.sin(c), 1 / n, 1e-15, "the critical angle from inside is asin(1 / n)");
    near(O.fresnel(Math.cos(c + 1e-9), 1 / n), 1, 0, "past the critical angle, from inside, everything is reflected");
    ok(O.fresnel(Math.cos(c - 1e-3), 1 / n) < 1, "and just inside it something still leaves");
    eq(O.refract([Math.sin(c + 1e-6), 0, -Math.cos(c + 1e-6)], [0, 0, 1], 1 / n), null, "the refraction vector does not exist past the critical angle");
  }
  let worstForm = 0, worstEnergy = 0, last = 0, rising = true;
  for (let k = 1; k < 900; k++) {
    const i = k * 0.1 * DEG, n = N.g;
    const r = Math.asin(Math.sin(i) / n);
    const textbook = ((Math.sin(i - r) / Math.sin(i + r)) ** 2 + (Math.tan(i - r) / Math.tan(i + r)) ** 2) / 2;
    worstForm = Math.max(worstForm, Math.abs(O.fresnel(Math.cos(i), n) - textbook));
    const ts = 2 * Math.cos(i) / (Math.cos(i) + n * Math.cos(r)), tp = 2 * Math.cos(i) / (n * Math.cos(i) + Math.cos(r));
    const flux = n * Math.cos(r) / Math.cos(i);
    const parts = O.fresnelParts(Math.cos(i), n);
    worstEnergy = Math.max(worstEnergy, Math.abs(parts.s + flux * ts * ts - 1), Math.abs(parts.p + flux * tp * tp - 1));
    const total = O.fresnel(Math.cos(i), n);
    if (i > O.brewster(n) && total < last) rising = false;
    last = total;
  }
  near(worstForm, 0, 1e-13, "the reflectance is the textbook form ((sin(i - r) / sin(i + r))^2 + (tan(i - r) / tan(i + r))^2) / 2 at every tenth of a degree");
  near(worstEnergy, 0, 1e-13, "reflected plus transmitted flux is 1 in both polarisations at every tenth of a degree");
  ok(rising, "past Brewster's angle the reflectance only climbs");
  const schlick = (c, n) => { const r0 = ((n - 1) / (n + 1)) ** 2; return r0 + (1 - r0) * (1 - c) ** 5; };
  ok(Math.abs(schlick(Math.cos(60 * DEG), N.g) - O.fresnel(Math.cos(60 * DEG), N.g)) > 0.005, "planted: Schlick's approximation is not this function (it is off by more than half a per cent of the light at 60 degrees)");
  ok(Math.abs(schlick(Math.cos(O.brewster(N.g)), N.g) - O.fresnelParts(Math.cos(O.brewster(N.g)), N.g).s / 2) > 0.01, "planted: at Brewster's angle, where only the perpendicular term is left, Schlick's curve is off by more than a per cent of the light");
}

{
  let worstSnell = 0, worstUnit = 0, worstPlane = 0, worstBack = 0;
  for (let k = 0; k < 400; k++) {
    const i = (k / 400) * 89.9 * DEG, az = k * 2.39996;
    const normal = O.unit([0.2 * Math.cos(az), 0.2 * Math.sin(az), 1]);
    const tangent = O.unit([-normal[1], normal[0], 0]);
    const v = [-Math.cos(i) * normal[0] + Math.sin(i) * tangent[0], -Math.cos(i) * normal[1] + Math.sin(i) * tangent[1], -Math.cos(i) * normal[2] + Math.sin(i) * tangent[2]];
    const t = O.refract(v, normal, N.g);
    const crossOf = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const cross = crossOf(v, normal);
    worstSnell = Math.max(worstSnell, Math.abs(Math.hypot(...cross) - N.g * Math.hypot(...crossOf(t, normal))));
    worstUnit = Math.max(worstUnit, Math.abs(Math.hypot(...t) - 1));
    worstPlane = Math.max(worstPlane, Math.abs(O.dot(cross, t)));
    const back = O.refract(t.map((c) => -c), normal.map((c) => -c), 1 / N.g);
    worstBack = Math.max(worstBack, ...back.map((c, j) => Math.abs(c + v[j])));
    const m = O.reflect(v, normal);
    worstUnit = Math.max(worstUnit, Math.abs(Math.hypot(...m) - 1));
    worstSnell = Math.max(worstSnell, Math.abs(O.dot(m, normal) + O.dot(v, normal)));
  }
  near(worstSnell, 0, 1e-12, "the refraction vector obeys sin(i) = n sin(r), and a mirror keeps the angle, for 400 rays");
  near(worstUnit, 0, 1e-12, "refracted and reflected rays have unit length");
  near(worstPlane, 0, 1e-12, "the refracted ray lies in the plane of incidence");
  near(worstBack, 0, 1e-12, "a ray sent back along its refracted path leaves along the way it came");
  eq(O.refract([0, 0, -1], [0, 0, 1], N.g), [0, 0, -1], "a ray along the normal is not bent");
}

{
  for (const q of [2, exponentOf(G2_ROLES.pane.k), 4]) {
    near(O.profile(0, q), 0, 0, "the edge starts on the page");
    near(O.profile(1, q), 1, 0, "and reaches the slab's thickness at the edge width");
    eq(O.profile(1.7, q), 1, "inside the edge the slab is flat");
    eq(O.profileSlope(1.7, q), 0, "and level");
    eq(O.profileSlope(0, q), Infinity, "the edge leaves the page vertically");
    let worst = 0, falling = true, lastSlope = Infinity;
    for (let k = 1; k < 200; k++) {
      const u = k / 200, h = 1e-6;
      const numeric = (O.profile(u + h, q) - O.profile(u - h, q)) / (2 * h);
      worst = Math.max(worst, Math.abs(numeric - O.profileSlope(u, q)) / Math.max(1, O.profileSlope(u, q)));
      if (O.profileSlope(u, q) > lastSlope) falling = false;
      lastSlope = O.profileSlope(u, q);
    }
    near(worst, 0, 1e-7, `the slope is the derivative of the profile for q ${q}`);
    ok(falling, "the edge only flattens on its way in");
    const bendAt = (u) => (O.profileSlope(u + 1e-4, q) - O.profileSlope(u - 1e-4, q)) / 2e-4;
    if (q === 2) near(O.profile(0.36, 2), Math.sqrt(1 - 0.64 * 0.64), 1e-15, "q = 2 is a quarter round");
    if (q === 2) ok(Math.abs(bendAt(1 - 2e-4)) > 0.9, "a quarter round meets the flat with a jump in curvature (" + bendAt(1 - 2e-4) + ")");
    else ok(Math.abs(bendAt(1 - 2e-4)) < 0.01, `q ${q} meets the flat with no curvature (${bendAt(1 - 2e-4)})`);
  }
  for (const [name, slab] of Object.entries(O.SLABS)) {
    near(slab.q, exponentOf(G2_ROLES.pane.k), 1e-12, `the ${name} slab's edge profile has the exponent of the outline's corner`);
    eq(slab.glass, BK7, `the ${name} slab is the named catalogue glass`);
    eq(slab.w, slab.t, `the ${name} slab's edge is as wide as it is thick`);
  }
}

function trace(d, slab, index) {
  const u = d / slab.w;
  if (u <= 0 || u >= 1) return 0;
  const surface = (x) => slab.t * (1 - (1 - x / slab.w) ** slab.q) ** (1 / slab.q);
  const step = (h) => (surface(d + h) - surface(d - h)) / (2 * h);
  const h = Math.min(1e-4, d / 4, (slab.w - d) / 4);
  const rise = (4 * step(h / 2) - step(h)) / 3;
  const incidence = Math.atan(rise);
  const inside = Math.asin(Math.sin(incidence) / index);
  return surface(d) * Math.tan(incidence - inside);
}

{
  for (const [name, slab] of Object.entries(O.SLABS)) {
    const index = O.slabIndex(slab);
    let worst = 0, at = 0;
    for (let k = 1; k <= 50; k++) {
      const d = slab.w * (k - 0.5) / 50;
      const miss = Math.abs(O.displacement(d, slab, index) - trace(d, slab, index));
      if (miss > worst) { worst = miss; at = d; }
    }
    near(worst, 0, 1e-6, `${name}: the displacement is the ray tracer's at fifty distances across the edge (worst at d ${at})`);
    eq(O.displacement(0, slab, index), 0, `${name}: nothing is bent at the outline, where the slab has no height`);
    eq(O.displacement(slab.w, slab, index), 0, `${name}: nothing is bent inside the edge, where the slab is level`);
    eq(O.displacement(slab.w * 3, slab, index), 0, `${name}: nor deep inside`);
    const b = O.bend(slab.w * 0.3, [0, -1], slab, index);
    ok(b[1] > 0 && b[0] === 0, `${name}: the bend points inward, against the outward normal`);
    const pk = O.peak(slab, index);
    ok(pk.size > 0 && pk.d > 0 && pk.d < slab.w, `${name}: the displacement peaks inside the edge (${pk.size} px at ${pk.d})`);
    near(O.displacement(slab.w * 0.3, slab, 1), 0, 1e-15, `${name}: planted: with air's index the slab bends nothing`);
    ok(O.displacement(slab.w * 0.3, slab, 2.4) > O.displacement(slab.w * 0.3, slab, index), `${name}: a denser glass bends more`);
    const twice = { ...slab, t: 2 * slab.t, w: 2 * slab.w };
    near(O.displacement(slab.w * 0.6, twice, index), 2 * O.displacement(slab.w * 0.3, slab, index), 1e-12, `${name}: a slab twice the size bends twice as far at the same relative depth`);
    near(O.glassPath(slab.w * 2, slab, index), slab.t, 0, `${name}: straight down through the flat the path in the glass is the thickness`);
    ok(O.glassPath(slab.w * 0.3, slab, index) > O.height(slab.w * 0.3, slab), `${name}: a bent ray travels further in the glass than the height above it`);
  }
  const wrong = (d, slab, index) => { const s = O.slope(d, slab), i = Math.atan(s); return O.height(d, slab) * Math.tan(i - Math.asin(Math.sin(i) * index)); };
  ok(Number.isNaN(wrong(1, O.SLABS.pane, N.g)) || Math.abs(wrong(1, O.SLABS.pane, N.g) - trace(1, O.SLABS.pane, N.g)) > 0.1, "planted: Snell's law applied the wrong way round is not the tracer's displacement");
}

{
  for (const [name, slab] of Object.entries(O.SLABS)) {
    const s = O.spread(slab, slab.glass);
    ok(s < 0.5, `${name}: red and blue part by ${s} px at most, under half a pixel, so no channel is drawn apart`);
    ok(s > 0, `${name}: and they do part`);
  }
  ok(O.spread({ t: 80, w: 80, q: O.SLABS.pane.q }, BK7) > 0.3, "a slab sixteen times as thick would begin to show its colours");
  const svg = read(B.GLASS_LENS);
  const filters = svg.match(/<filter /g) || [];
  eq(filters.length, B.GLASS_LENSES.length, "the lens file holds one filter for each registered lens surface");
  eq((svg.match(/<feDisplacementMap /g) || []).length, filters.length, "and each displaces once: red, green and blue move together");
  ok(!/feOffset|feColorMatrix|feComponentTransfer/.test(svg), "no primitive shifts or splits a channel");
}

{
  const css = read(B.GLASS_SHELL);
  const alpha = (token) => Number(new RegExp(`${token}:\\s*rgba\\(\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*([\\d.]+)\\s*\\)`).exec(css)[1]);
  for (const [name, token] of Object.entries(B.GLASS_TINTS)) {
    const slab = O.SLABS[name];
    near(O.slabTint(slab), alpha(token), B.GLASS_TINT_SLACK, `${name}: ${token} is the absorption of its thickness, 1 - exp(-absorb x T)`);
    near(O.tint(O.FINISHES[slab.finish].absorb, slab.t), 1 - Math.exp(-O.FINISHES[slab.finish].absorb * slab.t), 1e-15, `${name}: Beer-Lambert`);
  }
  near(O.transmission(0.3, 4) * O.transmission(0.3, 6), O.transmission(0.3, 10), 1e-15, "two slabs in a row absorb as one of their summed thickness");
  ok(O.slabTint(O.SLABS.float) > O.slabTint(O.SLABS.pane) && O.slabTint(O.SLABS.pane) > O.slabTint(O.SLABS.chrome) && O.slabTint(O.SLABS.chrome) > O.slabTint(O.SLABS.thin), "a thicker slab of the same glass is darker");
  const blur = (token) => Number(new RegExp(`${token}:\\s*blur\\(([\\d.]+)px\\)`).exec(css)[1]);
  near(O.slabFrost(O.SLABS.pane), blur("--mat-blur"), 1e-9, "the pane's frost, thickness times the tangent of the scattering angle, is the blur the shell gives its panes");
  near(O.slabFrost(O.SLABS.knob), blur("--glass-lens"), 1e-9, "the knob's frost is the blur the shell gives its clear controls");
  for (const [name, slab] of Object.entries(O.SLABS)) near(O.slabFrost(slab) / slab.t, Math.tan(O.FINISHES[slab.finish].scatter), 1e-12, `${name}: frost is proportional to thickness`);
}

const scene = O.sceneOf();

{
  eq(scene.lights.map((l) => l.id), O.FIELD.emitters.map((e) => e.id), "every emitter of the ground's table is a light of the scene");
  for (const light of scene.lights) {
    near(Math.hypot(...light.at), 1, 1e-12, `${light.id}: a direction`);
    near(light.at[2], Math.cos(O.LIGHTING.zenith), 1e-12, `${light.id}: stands at the stated zenith angle`);
    ok(light.size < O.LIGHTING.zenith, `${light.id}: its lobe ends before the zenith, so the flat top mirrors none of it`);
    const e = O.FIELD.emitters.find((x) => x.id === light.id);
    const side = (v) => (Math.abs(v) < 1e-9 ? 0 : Math.sign(v));
    ok(side(light.at[0]) === side(e.x - 0.5) && side(light.at[1]) === side(e.y - 0.5), `${light.id}: lies on the side of the field its pool lies on`);
    eq(light.colour, O.linear(e.rgb), `${light.id}: has its pool's colour, in linear light`);
  }
  const [key, , low] = scene.lights;
  eq(key.radiance, O.LIGHTING.gain, "the key's radiance is the stated gain");
  ok(low.radiance < key.radiance * O.LIGHTING.fill, "the emitter below the middle of the field is a fill: weaker than the key by more than the fill ratio, because it is also larger");

  const pane = O.SLABS.pane;
  const best = (e) => { let top = 0, at = 0; for (let k = 1; k < 500; k++) { const d = pane.w * k / 500; const a = O.rimPixel(d, e, pane, scene).alpha; if (a > top) { top = a; at = d; } } return { top, at }; };
  const towards = (light) => { const h = Math.hypot(light.at[0], light.at[1]); return [light.at[0] / h, light.at[1] / h]; };
  const lit = best(towards(key)), away = best(towards(key).map((c) => -c));
  const up = best([0, -1]), down = best([0, 1]), left = best([-1, 0]), right = best([1, 0]);
  ok(lit.top > 0.5, `the edge that faces the key carries the brightest rim (${lit.top})`);
  ok(lit.top > 2 * away.top, `and the edge that faces away from it less than half of that (${away.top})`);
  ok(up.top > down.top && down.top > 0.1, `a top edge outshines a bottom edge, which the fill still reaches (${up.top}, ${down.top})`);
  ok(up.top > left.top && up.top > right.top, "and both side edges");
  near(Math.atan(O.slope(lit.at, pane)), O.LIGHTING.zenith / 2, 0.02, "the highlight sits where the bevel is tilted half the light's zenith angle: the mirror condition");
  eq(O.rimPixel(pane.w, [0, -1], pane, scene).alpha, 0, "the flat top reflects nothing: no light stands at the zenith and the sky is dark");
  eq(O.rimPixel(pane.w * 0.999, towards(low), pane, scene).alpha, 0, "nor does the level end of the bevel");
  for (let k = 1; k < 60; k++) {
    const d = pane.w * k / 60, e = [Math.cos(k), Math.sin(k)];
    const n = O.normal(d, e, pane), m = O.mirror(n);
    near(Math.hypot(...m), 1, 1e-12, "the mirror direction is a direction");
    near(O.dot(m, n), n[2], 1e-12, "and makes the eye's angle with the normal");
    const lin = O.reflected(d, e, pane, O.slabIndex(pane), scene);
    const cap = O.fresnel(n[2], O.slabIndex(pane)) * Math.max(...scene.lights.map((l) => l.radiance), 1);
    ok(lin.every((c) => c >= 0 && c <= cap + 1e-12), "no more light leaves the rim than the reflectance times the brightest radiance");
  }
  const mirrored = O.sceneOf({ ...O.FIELD, emitters: O.FIELD.emitters.map((e) => ({ ...e, x: 1 - e.x, y: 1 - e.y })) });
  const litWrong = (() => { let top = 0; for (let k = 1; k < 500; k++) top = Math.max(top, O.rimPixel(pane.w * k / 500, towards(key), pane, mirrored).alpha); return top; })();
  const awayWrong = (() => { let top = 0; for (let k = 1; k < 500; k++) top = Math.max(top, O.rimPixel(pane.w * k / 500, towards(key).map((c) => -c), pane, mirrored).alpha); return top; })();
  ok(awayWrong > litWrong, "planted: with the lights on the far side the rim is brightest on the side away from the key, and the check above would fail");
  near(O.lobe(key.at, key), 1, 1e-15, "a light is brightest along its own direction");
  eq(O.lobe(O.toward(0, key.size + 1e-9 + Math.acos(key.at[2])), { ...key, at: [0, 0, 1] }), 0, "and dark outside its extent");
  near(O.encode(O.decode(0.5)), 0.5, 1e-12, "the sRGB transfer and its inverse agree");
  near(O.decode(0.04045), 0.04045 / 12.92, 1e-15, "at the knee");
  eq(O.encode(2), 1, "and the encoding clips");
}

{
  const n = exponentOf(G2_ROLES.pane.k);
  let worst = 0, worstNormal = 0;
  for (let k = 0; k < 300; k++) {
    const p = [0.9 * ((k * 0.618) % 1), 0.9 * ((k * 0.381) % 1)];
    const got = superellipseNearest(n, p), want = superellipseDistance(n, p);
    worst = Math.max(worst, Math.abs(got.distance - want));
    const foot = got.point;
    const along = [p[0] - foot[0], p[1] - foot[1]], len = Math.hypot(...along);
    if (len > 0.05 && got.theta > 0.01 && got.theta < Math.PI / 2 - 0.01) worstNormal = Math.max(worstNormal, 1 - Math.abs(along[0] * got.normal[0] + along[1] * got.normal[1]) / len);
  }
  near(worst, 0, 1e-6, "the nearest point on the corner is the corner's distance at 300 points");
  near(worstNormal, 0, 1e-6, "and its normal is the line from the point to its foot");
  const edge = cornerField(n, [3, 40], 28.6, 28.6);
  eq([edge.d, edge.e], [3, [-1, 0]], "beside a straight edge the field is the distance to that edge");
  const top = cornerField(n, [50, 2], 28.6, 28.6);
  eq([top.d, top.e], [2, [0, -1]], "under a straight edge too");
  ok(cornerField(n, [1, 1], 28.6, 28.6).d < 0, "the corner of the box lies outside the outline");
  const diag = cornerField(n, [10, 10], 28.6, 28.6);
  near(diag.e[0], -Math.SQRT1_2, 1e-7, "on the diagonal the outward normal points at the corner");
  near(diag.d, (10 - superellipsePoint(n, Math.PI / 4, 28.6)[0]) * Math.SQRT2, 1e-6, "and the distance is measured along it");
  let jump = 0;
  for (let k = 0; k < 200; k++) {
    const y = 4, x0 = 28.6 - 0.5 + k * 0.005;
    jump = Math.max(jump, Math.abs(cornerField(n, [x0, y], 28.6, 28.6).d - cornerField(n, [x0 + 0.005, y], 28.6, 28.6).d));
  }
  ok(jump < 0.006, `the field has no step where the corner hands over to the straight edge (${jump})`);
}

{
  const { css, svg, report } = B.buildOptics();
  eq(B.pixelsOf(read(B.GLASS_OUT)), B.pixelsOf(css), `${B.GLASS_OUT} is what the build writes, pixel for pixel (run node scripts/build-flows-glass.mjs)`);
  eq(B.pixelsOf(read(B.GLASS_LENS)), B.pixelsOf(svg), `${B.GLASS_LENS} is what the build writes, pixel for pixel`);
  eq(report.version, read("assets/version.txt").trim(), "the lens file is linked at the asset version");
  const sample = Buffer.from("flows-optics");
  const sheet = B.encodePng({ width: 2, height: 2, colourType: 2, bytes: sample });
  eq([...B.decodePng(sheet).rgba], [...sample.subarray(0, 3), 255, ...sample.subarray(3, 6), 255, ...sample.subarray(6, 9), 255, ...sample.subarray(9, 12), 255], "the png writer and reader round-trip a truecolour image");
  const flipped = Buffer.from(sheet); flipped[flipped.length - 20] ^= 1;
  ok(B.pixelsOf("data:image/png;base64," + sheet.toString("base64")).startsWith("png(2x2:"), "the check compares decoded pixels, so another deflate of the same image is the same sheet");

  for (const surface of B.GLASS_RIMS) {
    const image = B.rimImage(surface, scene);
    const { rgba, width, height } = B.decodePng(image.png);
    eq([width, height], [image.cssW * B.GLASS_SCALE, image.cssH * B.GLASS_SCALE], `${surface.id}: the tile is drawn at ${B.GLASS_SCALE} pixels a CSS pixel`);
    ok(image.worst <= B.GLASS_PALETTE_SLACK, `${surface.id}: the palette moves no pixel by more than ${B.GLASS_PALETTE_SLACK} code values (${image.worst})`);
    const slab = O.SLABS[surface.slab];
    let worst = 0, seen = 0, lit = 0;
    for (let k = 0; k < 240; k++) {
      const i = Math.floor(((k * 0.6180339887) % 1) * width), j = Math.floor(((k * 0.7548776662) % 1) * height);
      const sum = [0, 0, 0];
      for (let v = 0; v < B.GLASS_SAMPLES; v++) for (let u = 0; u < B.GLASS_SAMPLES; u++) {
        const f = B.fieldAt(surface, (i + (u + 0.5) / B.GLASS_SAMPLES) / B.GLASS_SCALE, (j + (v + 0.5) / B.GLASS_SAMPLES) / B.GLASS_SCALE, image.cssW, image.cssH);
        if (f.d <= 0 || f.d >= slab.w) continue;
        const lin = O.rimPixel(f.d, f.e, slab, scene).linear;
        sum[0] += lin[0]; sum[1] += lin[1]; sum[2] += lin[2];
      }
      const want = sum.map((c) => 255 * O.encode(c / B.GLASS_SAMPLES ** 2));
      const at = (j * width + i) * 4, a = rgba[at + 3] / 255;
      const got = [rgba[at] * a, rgba[at + 1] * a, rgba[at + 2] * a];
      worst = Math.max(worst, ...want.map((c, x) => Math.abs(c - got[x])));
      seen++;
      if (Math.max(...want) >= 1) lit++;
    }
    near(worst, 0, B.GLASS_PALETTE_SLACK + 1, `${surface.id}: 240 pixels of the tile, traced again here straight from the corner field, are the tile's within the palette's slack and a rounding`);
    ok(surface.sides === "top" ? seen === 240 : lit >= 12, `${surface.id}: the sample reaches the rim (${lit} lit pixels of ${seen})`);
    if (surface.sides !== "top") {
      const px = (x, y) => rgba[(Math.round(y * B.GLASS_SCALE) * width + Math.round(x * B.GLASS_SCALE)) * 4 + 3];
      const mid = image.size + 0.25;
      let topEdge = 0, bottomEdge = 0, leftEdge = 0, rightEdge = 0, centre = 0;
      for (let d = 0; d < slab.w; d += 0.5) { topEdge = Math.max(topEdge, px(mid, d)); bottomEdge = Math.max(bottomEdge, px(mid, image.cssH - 0.5 - d)); leftEdge = Math.max(leftEdge, px(d, mid)); rightEdge = Math.max(rightEdge, px(image.cssW - 0.5 - d, mid)); }
      centre = px(mid, mid);
      ok(topEdge > bottomEdge && topEdge > leftEdge && topEdge > rightEdge, `${surface.id}: the tile's top edge is its brightest straight edge (${topEdge}, ${bottomEdge}, ${leftEdge}, ${rightEdge})`);
      eq(centre, 0, `${surface.id}: its middle is clear`);
      eq(px(0.1, 0.1), 0, `${surface.id}: and so is the corner of its box, outside the outline`);
    }
  }
  const wrongScene = O.sceneOf({ ...O.FIELD, emitters: O.FIELD.emitters.map((e) => ({ ...e, x: 1 - e.x, y: 1 - e.y })) });
  const good = B.rimImage(B.GLASS_RIMS[0], scene), bad = B.rimImage(B.GLASS_RIMS[0], wrongScene);
  ok(B.pixelsOf("data:image/png;base64," + good.png.toString("base64")) !== B.pixelsOf("data:image/png;base64," + bad.png.toString("base64")), "planted: a tile lit from the far side is another image, and the build check would call the sheet stale");

  for (const surface of B.GLASS_LENSES) {
    const { slab, size } = B.tileOf(surface);
    const scale = B.lensScale(surface), index = O.slabIndex(slab);
    ok(scale > 2 * O.peak(slab, index).size, `${surface.id}: the filter's scale holds the largest displacement on both sides of the neutral value`);
    const step = scale / 255;
    for (const part of surface.sides === "top" ? ["top"] : ["tl", "tr", "bl", "br", "top", "bottom", "left", "right"]) {
      const tile = B.lensTile(surface, part);
      const { rgba, width, height } = B.decodePng(tile.png);
      let worst = 0, moved = 0;
      for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
        let f;
        if (part === "top") f = { d: j + 0.5, e: [0, -1] };
        else if (part === "bottom") f = { d: height - j - 0.5, e: [0, 1] };
        else if (part === "left") f = { d: i + 0.5, e: [-1, 0] };
        else if (part === "right") f = { d: width - i - 0.5, e: [1, 0] };
        else { const box = 4 * size; f = B.fieldAt(surface, part[1] === "r" ? box - size + i + 0.5 : i + 0.5, part[0] === "b" ? box - size + j + 0.5 : j + 0.5, box, box); }
        const want = f.d !== 0 && Math.abs(f.d) < slab.w ? O.bend(Math.abs(f.d), f.e, slab, index) : [0, 0];
        const at = (j * width + i) * 4;
        const got = [(rgba[at] / 255 - 0.5) * scale, (rgba[at + 1] / 255 - 0.5) * scale];
        worst = Math.max(worst, Math.abs(got[0] - want[0]), Math.abs(got[1] - want[1]));
        if (Math.hypot(...want) > 0.25) moved++;
      }
      near(worst, 0, step, `${surface.id} ${part}: every pixel of the map decodes to the leaf's displacement within one step of the map (${step} px); a pixel outside the outline, which the outline clips away, carries the displacement of its mirror image inside, so that an engine that interpolates the map near the outline does not blend it toward nothing`);
      ok(moved > 0, `${surface.id} ${part}: the map moves something`);
    }
  }
  const float = B.GLASS_LENSES.find((s) => s.id === "float-22");
  const outward = B.decodePng(B.lensTile(float, "top", { sign: -1 }).png).rgba, inward = B.decodePng(B.lensTile(float, "top").png).rgba;
  ok(inward[1] > 128 && outward[1] < 128, "planted: a map built with the sign turned pushes outward, and decodes to the other side of the neutral value");
  const air = B.decodePng(B.lensTile(float, "top", { index: 1 }).png).rgba;
  ok([...air].every((v, i) => i % 4 === 3 || v === 128), "planted: a map built with air's index is flat");
  ok(/viewBox/.test(B.lensMapSvg(float, { stretch: true })) && !/viewBox/.test(B.lensMapSvg(float)), "the registered map has no viewBox: its tiles keep their size whatever the box, and the planted stretched map does not");
}

{
  const css = read(B.GLASS_OUT);
  for (const surface of B.GLASS_RIMS) ok(css.includes(`--gl-rim-${surface.id}: url("data:image/png;base64,`), `${surface.id}: the sheet carries the rim as a nine-slice image`);
  for (const surface of B.GLASS_LENSES) ok(css.includes(`--gl-back-${surface.id}: var(--gl-frost-${surface.slab}) url("/${B.GLASS_LENS}?v=`), `${surface.id}: the lens follows the frost in the backdrop filter, so the frosted backdrop is what is bent`);
  ok(css.indexOf(B.GLASS_REFRACT + " {") > 0, "the lens tokens are set only under the engine gate");
  const drop = css.slice(css.indexOf(B.GLASS_DROP));
  const defined = [...new Set([...css.matchAll(/(--gl-[\w-]+):/g)].map((m) => m[1]))];
  for (const name of defined) ok(drop.includes(`${name}: initial;`), `${name} is dropped under reduced transparency, increased contrast and forced colours`);
  for (const name of ["--mat-edge", "--glass-chrome-edge", "--glass-knob-edge", "--glass-sheen", "--mat-blur-thick", "--glass-lens"]) ok(drop.includes(`${name}: inherit;`), `${name} goes back to the shell's own value there`);
  ok(!/@media[^{]*\bnot\b/.test(css), "no media query negates a feature: an engine that does not know the feature would lose the whole block");
  ok(css.includes(`@supports ${B.GLASS_RIM_TIERS} {`), "the rim is set only where the outline is the curve it was cut for");
  const d2 = read(B.G2_DESIGN);
  const site = fs.readFileSync(path.join(ROOT, "assets/css/ground.css"), "utf8");
  for (const surface of B.GLASS_RIMS) ok((surface.id === "pane-22" ? site : d2).includes(`var(--gl-rim-${surface.id}, none)`), `${surface.id}: the sheet that owns it gives the rim to its surfaces, with none as the fallback`);
  ok(!/var\(--gl-rim-pane-22/.test(d2), "and Flows draws no pane with the 22 px rim: its panes turn a 14 px corner");
  for (const surface of B.GLASS_LENSES) ok(d2.includes(`var(--gl-back-${surface.id}, `), `${surface.id}: the design sheet gives the lens to its surfaces, with the plain filter as the fallback`);
  const pages = await import("../shared/flows-pages.js");
  const html = pages.designShell(String(pages.FLOWS_PAGES.sidePage({ username: "test", side: "long" })), true);
  ok(html.includes('/assets/css/flows-glass.css?v='), "the design shell links the glass sheet");
  ok(!String(pages.FLOWS_PAGES.sidePage({ username: "test", side: "long" })).includes("flows-glass"), "and the current design does not");
}

const GROUND = O.fieldOf(O.fieldList());
const TABLE = O.encodeTable();
const lum = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
const paintAll = (cols, rows, w, h, dither = true, lib = O, field = GROUND) => {
  const scene = lib.layout(cols, rows, w, h, field), px = new Uint8ClampedArray(cols * rows * 4);
  lib.painter(scene, field).frame(px, dither);
  return { scene, px };
};
const hangAll = (w, h, dpr, t, full, dither = true, lib = O, field = GROUND) => {
  const { cols, rows } = lib.eaveGrid(w, dpr, field), scene = lib.eaveScene(w, h, cols, rows, field), p = lib.eavePainter(scene, field), px = new Uint8ClampedArray(cols * rows * 4);
  p.frame(px, t, full, dither);
  return { scene, p, px, cols, rows };
};
const plantAll = (w, h, dpr, t, full, from = -1, dither = true, lib = O, field = GROUND) => {
  const own = lib.yardOf(field), { cols, rows } = lib.eaveGrid(w, dpr, own), scene = lib.yardScene(w, h, cols, rows, field, from), p = lib.eavePainter(scene, own), px = new Uint8ClampedArray(cols * rows * 4);
  p.frame(px, t, full, dither);
  return { scene, p, px, cols, rows, own };
};
const tally = (px, cols, spots, exact, dither, lift = 0) => {
  let seen = 0, same = 0, worst = 0, off = 0;
  for (const [i, j] of spots) {
    const lin = exact(i, j);
    for (let c = 0; c < 3; c++) {
      const got = px[(j * cols + i) * 4 + c], want = O.codeOf(lin[c], i, j + lift, c, TABLE, dither);
      seen++;
      if (got === want) same++;
      worst = Math.max(worst, Math.abs(got - want));
      off = Math.max(off, Math.abs(got - 255 * O.encode(lin[c])));
    }
  }
  return { seen, same, worst, off };
};
const span = (n) => Array.from({ length: n }, (_, i) => i);
const lines = (cols, rowsOf) => rowsOf.flatMap((j) => span(cols).map((i) => [i, j]));
const scatter = (cols, rows, count, seed) => span(count).map((n) => [Math.min(cols - 1, Math.floor(O.hash(seed + n * 2) * cols)), Math.min(rows - 1, Math.floor(O.hash(seed + n * 2 + 1) * rows))]);
const against = (px, scene, rowsOf, dither = true) => tally(px, scene.cols, lines(scene.cols, rowsOf), (i, j) => O.radiance(scene, i, j, GROUND), dither);
const STRIP = 12;
const nearOf = (scene) => {
  const strips = [];
  for (let from = 0; from < scene.w; from += STRIP) strips.push({ ...scene, items: scene.items.filter((it) => it.bx1 + 1.5 >= from && it.bx0 - 1.5 <= from + STRIP) });
  return (i) => strips[Math.min(strips.length - 1, Math.floor((i + 0.5) * scene.w / scene.cols / STRIP))];
};
const eaveAgainst = (px, scene, spots, t, full, dither = true, field = GROUND) => {
  const near = nearOf(scene);
  return tally(px, scene.cols, spots, (i, j) => O.eaveRadiance(near(i), i, j, t, full, field), dither, Math.round(scene.from * scene.rows / scene.band));
};

{
  near(O.lamp(0), 1, 0, "the ground: under the lamp the falloff is one");
  for (let i = 1; i <= 50; i++) {
    const r = i * 0.07, h = O.FIELD.height;
    near(O.lamp((r / h) ** 2), Math.cos(Math.atan(r / h)) ** 3, 1e-14, `a pool is the irradiance of a small lamp at height ${h} on a matte plane: the cube of the cosine of the angle from the vertical, at distance ${r.toFixed(2)}`);
  }
  eq(O.ambient(0, GROUND), O.linear(O.FIELD.base[0].rgb), "the ambient term starts at the first stop, in linear light");
  eq(O.ambient(1, GROUND), O.linear(O.FIELD.base[O.FIELD.base.length - 1].rgb), "and ends at the last");
  {
    const a = O.FIELD.base[0], b = O.FIELD.base[1], mid = O.ambient((a.at + b.at) / 2, GROUND);
    for (let c = 0; c < 3; c++) near(mid[c], (O.decode(a.rgb[c] / 255) + O.decode(b.rgb[c] / 255)) / 2, 1e-15, "between two stops the ambient term is interpolated in linear light, not in encoded values");
  }
  const only = (i) => ({ ...GROUND, emitters: [GROUND.emitters[i]] });
  let apart = 0;
  for (const [u, v] of [[0.16, 0], [0.5, 0.05], [0.88, 0.02], [0.5, 0.5], [0.05, 0.5], [0.5, 1], [0.95, 0.95], [0.3, 0.2], [0.7, 0.9]]) {
    const all = O.sky(u, v, GROUND), amb = O.ambient(v, GROUND);
    for (let c = 0; c < 3; c++) {
      const parts = GROUND.emitters.map((e, i) => O.sky(u, v, only(i))[c] - amb[c]);
      near(all[c], amb[c] + parts.reduce((s, x) => s + x, 0), 1e-15, `LINEAR LIGHT: at (${u}, ${v}) the field is the ambient term plus each emitter's light, summed as radiance`);
      apart = Math.max(apart, Math.abs(255 * O.encode(all[c]) - 255 * (O.encode(amb[c]) + parts.reduce((s, x) => s + O.encode(x), 0))));
    }
  }
  ok(apart > 6, `the same terms added after encoding, which is what layered backgrounds do, are ${apart.toFixed(1)} code values away from the field: several times the two the render suite allows`);
  eq(O.sceneOf().lights.map((l) => l.id), O.FIELD.emitters.map((e) => e.id), "the rim's lights are the ground's own emitters");
}

{
  const list = O.fieldList();
  eq(O.fieldList(O.fieldOf(list)), list, "the field's table survives the trip through a list of plain numbers");
  ok(list.every((v) => Number.isFinite(v) && !/e/.test(String(v))), "every number of the list is written in plain digits, so a stylesheet can carry it");
  eq(O.fieldOf(list.slice(0, -1)), null, "a list cut short is refused");
  eq(O.fieldOf([...list, 1]), null, "a list with a number too many is refused");
  eq(O.fieldOf([1, ...list.slice(1)]), null, "a list of another version is refused");
  eq(list[0], O.FIELD_LIST, "the list opens with its version");
  eq(O.fieldOf(list.map((v, i) => (i === 9 ? NaN : v))), null, "a list that holds a value that is not a number is refused");
  eq(O.fieldOf("1 2 3"), null, "and so is anything that is not a list");
  eq([O.fieldOf(list).garland.fir, O.fieldOf(list).garland.bulb, O.fieldOf(list).garland.palette], JSON.parse(JSON.stringify([O.FIELD.garland.fir, O.FIELD.garland.bulb, O.FIELD.garland.palette])), "the garland's fir, its bulbs and their colours travel");
  eq(O.fieldOf(list).yard, JSON.parse(JSON.stringify(O.FIELD.yard)), "and so does the yard, with its bank");
}

{
  let sum = 0, low = 1, high = 0, flat = 0;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const v = O.threshold(x, y);
    sum += v; low = Math.min(low, v); high = Math.max(high, v);
    if (x && Math.abs(v - O.threshold(x - 1, y)) < 1e-6) flat++;
  }
  ok(low >= 0 && high < 1, "the dither threshold lies in [0, 1)");
  near(sum / 65536, 0.5, 0.005, "its mean over a tile is one half, so dithering adds no light");
  eq(flat, 0, "no two neighbours share a threshold");
  let across = 0, down = 0;
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    across = Math.max(across, Math.abs(O.threshold(x + 1, y) - O.threshold(x, y)));
    down = Math.max(down, Math.abs(O.threshold(x, y + 1) - O.threshold(x, y)));
  }
  ok(across < 0.58 && down < 0.7, `the thresholds of two neighbours are never a whole step apart (at most ${across.toFixed(3)} across and ${down.toFixed(3)} down): two neighbours can be two code values apart only where the field itself climbs more than ${(1 - across).toFixed(2)} of a code value a pixel across, or ${(1 - down).toFixed(2)} down`);
  let worst = 0;
  for (let i = 0; i <= 20000; i++) {
    const v = (i / 20000) ** 2, s = Math.sqrt(v) * O.ENCODE_STEPS, k = Math.min(O.ENCODE_STEPS, s | 0);
    worst = Math.max(worst, Math.abs(TABLE[k] + (TABLE[k + 1] - TABLE[k]) * (s - k) - 255 * O.encode(v)));
  }
  ok(worst < 0.002, `the encoding table, read with interpolation, is the sRGB transfer curve within ${worst.toExponential(1)} code values`);
  for (const level of [0.0009, 0.004, 0.011, 0.03, 0.08, 0.3]) {
    let total = 0, off = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const code = O.codeOf(level, x, y, 0, TABLE, true); total += code; off = Math.max(off, Math.abs(code - 255 * O.encode(level))); }
    near(total / 4096, 255 * O.encode(level), 0.03, `DITHER: a flat radiance of ${level} is drawn as two neighbouring codes whose mean is its exact encoded value`);
    ok(off < 1, "and no pixel is a whole code value from it");
    eq(O.codeOf(level, 3, 4, 1, TABLE, false), Math.round(255 * O.encode(level)), "without dither the same radiance is rounded");
  }
  eq([O.codeOf(-1, 0, 0, 0, TABLE, true), O.codeOf(2, 0, 0, 0, TABLE, false)], [0, 255], "radiance outside the display's range is clamped");
}

{
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844], [320, 568], [2560, 1300]]) {
    const { cols, rows } = O.gridOf(w, h, GROUND), scene = O.layout(cols, rows, w, h, GROUND);
    ok(cols * rows <= GROUND.limit * 1.001 && Math.abs(cols / rows - w / h) < 0.01, `${w}x${h}: the canvas holds at most the stated pixels and keeps the viewport's shape (${cols}x${rows})`);
    eq(scene.stars.length, Math.min(GROUND.stars.most, Math.round(w * h / GROUND.stars.area)), `${w}x${h}: one star for every ${GROUND.stars.area} square pixels, up to ${GROUND.stars.most}`);
    ok(scene.stars.every((s) => Number.isInteger(s.x) && Number.isInteger(s.y) && s.x >= 0 && s.y >= 0 && s.x < cols && s.y < rows), "every star sits on a pixel of the canvas");
    ok(scene.stars.every((s) => Math.max(...s.rgb) <= GROUND.stars.high * 1.0001 && lum(s.rgb) >= GROUND.stars.low * 0.7), "every star's peak lies between the stated faintest and brightest");
    eq(JSON.stringify(O.layout(cols, rows, w, h, GROUND)), JSON.stringify(scene), "the layout is a function of the size alone");
    eq(Object.keys(scene).sort(), ["cols", "h", "rows", "stars", "w"], "the ground holds the sky and its stars and no light of the winter scene");
  }
}

{
  const g = GROUND.garland, f = g.fir, bl = g.bulb, bark = O.linear(f.bark);
  for (const [w, h, dpr] of [[1440, 820, 1], [1440, 820, 2], [1024, 768, 1.5], [390, 844, 3], [320, 568, 2], [2560, 1300, 2], [5120, 1440, 2]]) {
    const { cols, rows } = O.eaveGrid(w, dpr, GROUND), scale = cols / w, scene = O.eaveScene(w, h, cols, rows, GROUND);
    const cap = Math.sqrt(g.most / (w * g.band));
    ok(cols * rows <= g.most && Math.abs(scale - Math.min(dpr, cap)) < 0.002 * dpr && Math.abs(rows / scale - g.band) < 0.6, `THE EAVE AT ${w} px, ${dpr} device pixels a pixel: ${cols}x${rows}, the band's ${g.band} px at ${scale.toFixed(2)} canvas pixels a CSS pixel${cap < dpr ? `, held to ${g.most} pixels` : ", which is the device's own grid"}`);
    eq(JSON.stringify(O.eaveScene(w, h, cols, rows, GROUND)), JSON.stringify(scene), "the garland is a function of the size alone: every needle, mound and bulb");
    const needles = scene.items.filter((it) => it.kind === 0), mounds = scene.items.filter((it) => it.kind === 1), discs = scene.items.filter((it) => it.kind === 2);
    eq([discs.length, discs.every((b) => scene.bulbs[b.n] === b)], [scene.bulbs.length, true], "every bulb is a thing of the garland, drawn in its depth");
    ok(needles.length > 8 * w && mounds.length > w / 20, `${needles.length} needles and ${mounds.length} mounds of snow over ${w} px`);
    ok(scene.items.every((it, n) => n === 0 || it.z >= scene.items[n - 1].z), "things are kept back to front");
    const spans = Math.max(1, Math.round(w / g.span)), len = w / spans, sag = Math.min(g.deep, len * g.sag), top = Math.cosh(g.droop);
    const dip = (q) => sag * (top - Math.cosh(g.droop * (2 * q - 1))) / (top - 1);
    near(dip(0), 0, 1e-12, "the garland hangs from its pins");
    near(dip(0.5), sag, 1e-12, "and is lowest in the middle of a span, by its sag");
    const fine = 20000, arc = [0];
    for (let i = 1; i <= fine; i++) arc.push(arc[i - 1] + Math.hypot(len / fine, dip(i / fine) - dip((i - 1) / fine)));
    const each = Math.max(1, Math.round(arc[fine] / bl.pitch));
    ok(scene.bulbs.length >= spans * each && scene.bulbs.length <= (spans + 2) * each, `${spans} spans carry ${each} bulbs a span (${scene.bulbs.length} within reach of the canvas)`);
    for (const b of scene.bulbs) {
      const q = ((b.x / len) % 1 + 1) % 1, along = arc[Math.round(q * fine)] / (arc[fine] / each) - 0.5, hang = g.top + dip(q) + bl.drop;
      near(along, Math.round(along), 0.01, "bulbs sit at equal distances along the garland, half a gap from each pin");
      ok(b.y <= Math.max(hang + bl.sway, b.r + 0.5) + 1e-9 && (b.y >= hang - 1e-9 || Math.abs(b.y - (bl.floor - b.r - bl.edge)) < 1e-9), "each hangs just under the garland's line: at the window's edge where the line runs above it, and held up at the floor where the line runs lower");
      ok(b.y + b.r + b.edge <= bl.floor + 1e-9, `NO BULB REACHES BELOW ${bl.floor} px (${(b.y + b.r + b.edge).toFixed(2)}), so the lights hang above the text of the top bar's controls`);
      ok(b.y + g.reach <= g.band, "and the light of every bulb ends inside the band");
      ok(b.z >= bl.front && b.z < 1, "a bulb hangs in front of most of the fir, so few needles cross it");
    }
    const spines = needles.filter((n) => n.taper === 0), leaves = needles.filter((n) => n.taper > 0);
    eq(spines.every((n) => n.rgb.every((v, c) => v === bark[c])), true, "a twig's spine is bark");
    const lowSpine = Math.max(...spines.map((n) => Math.max(n.y0, n.y1))), lowLeaf = Math.max(...leaves.map((n) => Math.max(n.y0, n.y1)));
    ok(lowSpine <= f.low + 1e-9, `no twig ends below ${f.low} px (${lowSpine.toFixed(2)})`);
    ok(lowLeaf <= f.low + f.over + 1e-9, `AND NO NEEDLE REACHES BELOW ${f.low + f.over} px (${lowLeaf.toFixed(2)}): the fir stays above the text of the top bar's controls`);
    ok(mounds.every((m) => m.y + m.r <= f.low + 1 && m.r > 0 && m.r < 2.2), "snow lies on the twigs, in small mounds");
    const lively = scene.bulbs.filter((b) => b.rate > 0);
    ok(lively.length > 0 && lively.length < scene.bulbs.length / 2, "fewer than half of the bulbs twinkle; the others burn steadily");
    ok(lively.every((b) => b.rate >= g.slow && b.rate <= g.fast && b.phase >= 0 && b.phase < 1), "a twinkling bulb turns at the stated rates");
    const hues = new Set(scene.bulbs.map((b) => b.rgb.map((v) => (v / Math.max(...b.rgb)).toFixed(3)).join()));
    eq(hues.size, Math.min(g.palette.length, scene.bulbs.length), "the bulbs take the palette's colours in turn");
    ok(scene.bulbs.every((b) => b.shine.every((v, c) => Math.abs(v / bl.cast - b.rgb[c] / bl.power) < 1e-12) && b.disc.every((v, c) => Math.abs(v / bl.fill - b.rgb[c] / bl.power) < 1e-12 && v < 1)), "what a bulb casts on the fir, its glow and its glass are one colour at one brightness");
    const field = O.layout(...Object.values(O.gridOf(w, h, GROUND)), w, h, GROUND).stars, tall = h / O.gridOf(w, h, GROUND).rows;
    eq(scene.stars.length, field.filter((st) => (st.y - 1) * tall < g.band).length, "the stars of the ground that reach the band are drawn in the eave too, so the sky under the garland is the ground's sky");
    ok(scene.items.every((it) => it.bx0 < it.bx1 && it.by0 < it.by1 && it.by1 < g.band), "every thing has its box, inside the band");
  }
  eq([GROUND.garland.band >= GROUND.garland.bulb.floor + GROUND.garland.reach - GROUND.garland.bulb.size, GROUND.garland.fir.low + GROUND.garland.fir.over < 19], [true, true], "the table itself keeps the band taller than any light and the fir shorter than 19 px");
}

{
  const g = GROUND.garland, y = GROUND.yard, k = y.bank, own = O.yardOf(GROUND);
  eq([own.garland.band, own.garland.reach, own.garland.seed, own.garland.fir.mound, own.garland.fir.frost, own.garland.bulb.size, own.garland.bulb.cast, own.garland.palette, own.emitters, own.base, own.garland.fir.greens], [y.band, y.reach, y.seed, y.mound, y.frost, y.size, y.cast, g.palette, GROUND.emitters, GROUND.base, g.fir.greens], "THE YARD is the garland's fir, bark, snow and bulb colours under the same sky, with its own band, reach, seed, share of snow and smaller, gentler bulbs");
  for (const [w, h, dpr] of [[1440, 820, 1], [1440, 820, 2], [390, 844, 3], [320, 700, 2], [2000, 1300, 2]]) {
    const { cols, rows } = O.eaveGrid(w, dpr, own), scene = O.yardScene(w, h, cols, rows, GROUND);
    ok(cols * rows <= g.most && Math.abs(rows * w / cols - y.band) < 1.5, `the yard at ${w} px, ${dpr} device pixels a pixel: ${cols}x${rows} over the bottom ${y.band} px`);
    eq([scene.from, scene.band, O.yardScene(w, h, cols, rows, GROUND, 333).from], [h - y.band, y.band, 333], "its sky starts where the band starts: the bottom of the window unless the page says where the canvas really lies");
    eq(JSON.stringify(O.yardScene(w, h, cols, rows, GROUND)), JSON.stringify(scene), "the yard is a function of the size alone");
    const bank = scene.items.filter((it) => it.kind === 3), trunks = scene.items.filter((it) => it.kind === 0 && it.half === 0.9), groups = Math.max(1, Math.round(w / y.every));
    const crest = (x) => y.band - k.top + k.a * Math.sin(x / k.l + k.p) + k.b * Math.sin(x / k.m + k.q);
    eq([bank.length, scene.items[scene.items.length - 1] === bank[0]], [1, true], "one bank of snow, in front of everything");
    ok(trunks.length >= groups * y.least && trunks.length <= groups * (y.least + Math.ceil(y.more)), `${trunks.length} firs in ${groups} groups of ${y.least} to ${y.least + Math.ceil(y.more) - 1}`);
    for (const t of trunks) {
      ok(t.y0 > crest(t.x0) + 1, "every fir stands behind the bank's crest: its foot is in the snow");
      ok(t.y1 >= 10 && t.y0 - t.y1 <= (y.low + y.high) * (y.near + y.far) + 1 && t.y0 - t.y1 >= 20, `and is ${(t.y0 - t.y1).toFixed(0)} px tall, inside the band`);
    }
    ok(scene.items.every((it) => it.kind === 3 || (it.by0 > 5 && it.bx0 < it.bx1)), "nothing grows into the top five pixels of the band, so the band begins on open sky");
    const across = scene.bulbs.map((b) => b.x).sort((a, b) => a - b), lit = across.filter((x, n) => n === 0 || x - across[n - 1] > y.every / 3).length;
    ok(scene.bulbs.length > 0 && lit <= Math.ceil(groups / y.each) && lit >= 1, `${scene.bulbs.length} bulbs on ${lit} lit ${lit === 1 ? "fir" : "firs"}: at most one in every ${y.each} groups`);
    for (const b of scene.bulbs) {
      ok(b.y + 8 < crest(b.x), `NO BULB HANGS WITHIN 8 px OF THE SNOW (${(crest(b.x) - b.y).toFixed(1)}), so the bank under a lit fir is never burnt white`);
      const own = trunks.filter((t) => b.y > t.y1 && b.y < t.y0 && Math.abs(b.x - t.x0) < (t.y0 - t.y1) * 0.5);
      ok(own.length > 0 && own.some((t) => trunks.every((c) => Math.abs(c.x0 - t.x0) > y.every / 2 || c.y0 - c.y1 <= t.y0 - t.y1 + 1e-9)), "each bulb hangs on a fir, the tallest of its group");
      ok(b.z > 0 && b.z < 2 && b.r > 1 && b.r < 2.2, "in front of its own boughs and behind the bank");
    }
    ok(scene.bulbs.filter((b) => b.rate > 0).length <= Math.ceil(scene.bulbs.length / g.bulb.every), "one bulb in three twinkles");
    const field = O.layout(...Object.values(O.gridOf(w, h, GROUND)), w, h, GROUND).stars, tall = h / O.gridOf(w, h, GROUND).rows;
    eq(scene.stars.length, field.filter((st) => (st.y + 2) * tall > h - y.band).length, "the stars of the ground behind the band are drawn in it");
  }
  ok(y.room >= 8 && y.band > y.bank.top + y.bank.a + y.bank.b + 40, "the table asks for clear space between a page's card and the yard, and keeps the band taller than its bank");
}

{
  const mark = [0, 0], bank = { kind: 3, y: 100, a: -7, l: 210, p: 1, b: -3.5, m: 71, q: 2.2, fall: 16 };
  const crest = (x) => 100 + 7 * Math.sin(x / 210 + 1) + 3.5 * Math.sin(x / 71 + 2.2);
  for (const x of [0, 77.5, 300, 1203.25]) {
    near(O.cover(bank, x, crest(x), 2, mark), 0.5, 1e-12, "the bank's crest is the line the table draws: two swells, half covered on the line");
    near(mark[1], 1, 1e-12, "and brightest there");
    eq([O.cover(bank, x, crest(x) - 0.26, 2, mark), O.cover(bank, x, crest(x) + 0.26, 2, mark)], [0, 1], "with half a canvas pixel of soft edge");
    O.cover(bank, x, crest(x) + 16, 2, mark);
    near(mark[1], 0.74 + 0.26 / Math.E, 1e-12, "the snow falls into shade below its crest, by a third of its range every sixteen pixels");
    O.cover(bank, x, crest(x) - 5, 2, mark);
    near(mark[1], 1, 0, "and above the crest nothing is shaded");
  }
}

{
  const g = GROUND.garland, { cols, rows } = O.eaveGrid(1440, 1, GROUND), scene = O.eaveScene(1440, 820, cols, rows, GROUND);
  const steady = scene.bulbs.find((b) => b.rate === 0), lively = scene.bulbs.find((b) => b.rate > 0);
  for (const t of [0, 1.3, 77.7, 4000]) near(O.twinkle(steady, t, g), 1, 0, "a steady bulb is at full light at every instant");
  let lowest = 1, highest = 0, jump = 0, before = O.twinkle(lively, 0, g), still = 0;
  const period = 1 / lively.rate;
  for (let i = 1; i <= 40000; i++) {
    const t = i * period / 20000, v = O.twinkle(lively, t, g);
    lowest = Math.min(lowest, v); highest = Math.max(highest, v); jump = Math.max(jump, Math.abs(v - before)); before = v;
    if (v === 1) still++;
  }
  near(lowest, 1 - g.depth, 1e-6, "a twinkling bulb dips to the stated depth");
  near(highest, 1, 0, "and never exceeds full light");
  ok(jump < 0.001, "its light changes smoothly: no step between neighbouring instants");
  near(still / 40000, 1 - g.dip, 0.01, "for the stated share of its turn it does not move at all, so nothing is redrawn for it");
  near(O.twinkle(lively, 3.3, g), O.twinkle(lively, 3.3 + 5 * period, g), 1e-9, "and it repeats with its own period");
}

{
  const mark = [0, 0];
  const segment = (it, x, y) => {
    const ex = it.x1 - it.x0, ey = it.y1 - it.y0, t = Math.min(1, Math.max(0, ((x - it.x0) * ex + (y - it.y0) * ey) / (ex * ex + ey * ey)));
    return { t, d: Math.hypot(x - (it.x0 + ex * t), y - (it.y0 + ey * t)) };
  };
  let worst = 0, part = 0, whole = 0;
  for (let n = 0; n < 4000; n++) {
    const r = (k) => O.hash(n * 16 + k), it = { kind: 0, x0: 10 + 4 * r(0), y0: 10 + 4 * r(1), x1: 10 + 4 * r(0) + (r(2) - 0.5) * 12, y1: 10 + 4 * r(1) + (r(3) - 0.5) * 12, half: 0.3 + 0.5 * r(4), taper: 0.8 * r(5) };
    const x = 4 + 16 * r(6), y = 4 + 16 * r(7), s = [1, 1.5, 2, 3][n % 4], hit = segment(it, x, y);
    const want = Math.min(1, Math.max(0, 0.5 + (it.half * (1 - it.taper * hit.t) - hit.d) * s)), got = O.cover(it, x, y, s, mark);
    worst = Math.max(worst, Math.abs(got - want), Math.abs(mark[1] - Math.max(0, (hit.t - 0.4) / 0.6)));
    if (got > 0 && got < 1) part++;
    if (got === 1) whole++;
  }
  ok(worst < 1e-12 && part > 100 && whole > 20, `A NEEDLE'S COVERAGE: half a canvas pixel of ramp around a tapered stroke, measured from the nearest point of its axis, against a distance worked out in this test at 4,000 points and four device scales (${worst.toExponential(1)}; ${part} on the edge, ${whole} inside)`);
  const needle = { kind: 0, x0: 0, y0: 0, x1: 6, y1: 0, half: 0.5, taper: 0.5 };
  near(O.cover(needle, 3, 0.375, 2, mark), 0.5, 1e-12, "on its outline a stroke covers half a pixel, at its own width there (three quarters of the width half way along)");
  ok(O.cover(needle, 3, 0, 4, mark) === 1 && O.cover(needle, 3, 2, 4, mark) === 0, "inside it covers all of a pixel, and away from it none");
  eq([(O.cover(needle, 1, 0, 2, mark), mark[1]), (O.cover(needle, 6, 0, 2, mark), mark[1])], [0, 1], "rime grows from two fifths of a needle to its tip");
  const mound = { kind: 1, x: 5, y: 5, r: 2 };
  near(O.cover(mound, 5, 5, 3, mark), 0.92, 1e-12, "a mound of snow is never quite opaque: the fir shows faintly through its edge");
  near(mark[1], 0.78, 1e-12, "at its middle a mound is at its mean light");
  eq([(O.cover(mound, 5, 3, 1, mark), +mark[1].toFixed(6)), (O.cover(mound, 5, 6.5, 1, mark), +mark[1].toFixed(6))], [1, 0.615], "its top is lit and its underside is in its own shade");
  ok(O.cover(mound, 5 + 2.6, 5, 1, mark) === 0 && O.cover(mound, 5, 5 + 2.1, 1, mark) === 0 && O.cover(mound, 5 + 2.1, 5, 1, mark) > 0, "it is wider than it is tall, and ends within its box");
  const bulb = { kind: 2, x: 8, y: 8, r: 3, edge: 0.8 };
  eq([O.cover(bulb, 8, 8, 2, mark), mark[1]], [1, 1], "a bulb's centre is covered and at its hottest");
  near(O.cover(bulb, 11, 8, 2, mark), 0.5, 1e-12, "its edge is soft: half covered at its radius");
  eq([O.cover(bulb, 8 + 3.8, 8, 2, mark), O.cover(bulb, 8 + 2.2, 8, 2, mark)], [0, 1], "and it ends one edge width outside, with no step where the edge begins");
  let last = 2, rising = 0;
  for (let d = 0; d <= 4; d += 0.01) { const v = O.cover(bulb, 8 + d, 8, 2, mark); if (v > last + 1e-12) rising++; last = v; }
  eq(rising, 0, "its coverage never rises with distance");
}

{
  const g = GROUND.garland, f = g.fir, bl = g.bulb, cool = f.cool.map((v) => v * f.ambient), snow = O.linear(f.snow);
  const green = [0.02, 0.06, 0.03], tip = [0.3, 0.32, 0.36];
  const needle = { kind: 0, z: 0.2, x0: 20.5, y0: 4.5, x1: 20.5, y1: 14.5, half: 2, taper: 0, rgb: green, tip, bx0: 17, bx1: 24, by0: 3, by1: 16 };
  const mound = { kind: 1, z: 0.3, x: 40.5, y: 8.5, r: 2, bx0: 37.9, bx1: 43.1, by0: 5.9, by1: 11.1 };
  const tone = [1, 0.3, 0.2], lit = 1.05;
  const bulb = { kind: 2, z: 0.9, x: 30.5, y: 6.5, r: 3, edge: 0.8, n: 0, rgb: tone.map((v) => bl.power * lit * v), shine: tone.map((v) => bl.cast * lit * v), disc: tone.map((v) => bl.fill * lit * v), rate: 0.2, phase: 0.1, bx0: 26.7, bx1: 34.3, by0: 2.7, by1: 10.3 };
  const scene = { w: 64, h: 400, cols: 64, rows: g.band, from: 0, band: g.band, wide: 1, tall: 1, items: [needle, mound, bulb], bulbs: [bulb], stars: [] };
  const p = O.eavePainter(scene, GROUND), px = new Uint8ClampedArray(64 * g.band * 4);
  const far = g.reach * g.reach;
  const cast = (x, y) => { const d2 = (x - bulb.x) ** 2 + (y - bulb.y) ** 2; return d2 >= far ? 0 : O.lamp(d2 / bl.near ** 2) * (1 - d2 / far) ** 2; };
  const halo = (x, y) => { const d2 = (x - bulb.x) ** 2 + (y - bulb.y) ** 2; return d2 >= far ? 0 : bl.glow * (1 - d2 / far) ** 2 * O.lamp(d2 / bl.halo ** 2); };
  for (const [t, name] of [[0, "at an instant of its dip"], [3.3, "at another"], [1.9, "and at full light"]]) {
    const level = O.twinkle(bulb, t, g);
    p.frame(px, t, false, false);
    const pixel = (i, j) => [0, 1, 2].map((c) => px[(j * 64 + i) * 4 + c]);
    const code = (lin) => lin.map((v) => Math.round(255 * O.encode(v)));
    const onNeedle = [0, 1, 2].map((c) => green[c] * (cool[c] + level * cast(20.5, 5.5) * bulb.shine[c]) + level * halo(20.5, 5.5) * bulb.rgb[c]);
    eq(pixel(20, 5), code(onNeedle), `A NEEDLE'S LIGHT, ${name} (${level.toFixed(2)}): its own colour times the cold light of the sky and the bulb's light at that distance, plus the bulb's halo, added as radiance`);
    const m = 1, onTip = [0, 1, 2].map((c) => (green[c] + (tip[c] - green[c]) * m) * (cool[c] + level * cast(20.5, 14.5) * bulb.shine[c]) + level * halo(20.5, 14.5) * bulb.rgb[c]);
    eq(pixel(20, 14), code(onTip), "its rimed tip takes the same light on its own, paler colour");
    const sh = 0.78, sky = O.sky(40.5 / 64, 8.5 / 400, GROUND), raw = [0, 1, 2].map((c) => snow[c] * f.sheen * sh * (cool[c] + level * cast(40.5, 8.5) * bulb.shine[c]) / f.ambient);
    eq(pixel(40, 8), code([0, 1, 2].map((c) => sky[c] + (raw[c] - sky[c]) * 0.92 + level * halo(40.5, 8.5) * bulb.rgb[c])), "SNOW TAKES THE BULB'S COLOUR TOO: a mound is the sky seen through its 8 per cent of thinness and the snow in the same two lights");
    eq(pixel(30, 6), code([0, 1, 2].map((c) => level * (bulb.disc[c] + (1 - bulb.disc[c]) * bl.hot) + level * halo(30.5, 6.5) * bulb.rgb[c])), "the bulb's own glass is its colour, whitened toward its hot centre, and dims with it");
    const air = O.sky(55.5 / 64, 20.5 / 400, GROUND);
    eq(pixel(55, 20), code([0, 1, 2].map((c) => air[c] + level * halo(55.5, 20.5) * bulb.rgb[c])), "and the open sky near it carries only its halo");
  }
  const red = px[(5 * 64 + 20) * 4] / px[(5 * 64 + 20) * 4 + 1], cold = O.encode(green[0] * cool[0]) / O.encode(green[1] * cool[1]);
  ok(red > 1.5 * cold, `ten pixels from a red bulb a green needle is warmer than the sky alone leaves it (red over green ${red.toFixed(2)} against ${cold.toFixed(2)})`);
}

{
  {
    const { scene, cols, rows } = hangAll(700, 500, 2, 0, false), near = nearOf(scene);
    let apart = 0;
    for (const [i, j] of scatter(cols, rows, 400, 77)) { const whole = O.eaveRadiance(scene, i, j, 2.2, false, GROUND), few = O.eaveRadiance(near(i), i, j, 2.2, false, GROUND); for (let c = 0; c < 3; c++) apart = Math.max(apart, Math.abs(whole[c] - few[c])); }
    eq(apart, 0, "the model of a pixel is the same whether it is handed the whole garland or only the things within a strip of that pixel, which is how this suite keeps its own running time down");
  }
  for (const [w, h, dpr, t, full, count] of [
    [320, 200, 1, 0, false, 0], [320, 200, 2, 2.9, false, 0], [390, 844, 3, 1.7, false, 30000], [320, 200, 1, 0, true, 0],
    [1440, 820, 1, 6.2, false, 0], [1440, 820, 2, 6.2, false, 40000], [2560, 1300, 2, 0.5, false, 30000],
  ]) {
    const { scene, px, cols, rows } = hangAll(w, h, dpr, t, full);
    const r = eaveAgainst(px, scene, count ? scatter(cols, rows, count, w + count) : lines(cols, span(rows)), t, full);
    ok(r.worst <= 1 && r.same >= r.seen * 0.999, `the eave at ${w} px, ${dpr} device pixels a pixel, ${full ? "every bulb at full" : `at ${t} s`}: THE PAINTER IS THE MODEL, pixel for pixel (${r.seen - r.same} of ${r.seen} values ${count ? "at scattered pixels" : "of the whole band"} differ, by at most ${r.worst}; the band is kept as single-precision radiance, and the model is worked out again for each pixel from the things that cross it)`);
    ok(r.off < 1, `and every value lies within one code value of the exact encoded radiance (${r.off.toFixed(3)})`);
    let opaque = true;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { opaque = false; break; }
    ok(opaque, "the band is opaque");
    ok(cols === scene.cols && rows === scene.rows, "at the grid's own size");
  }
  for (const [w, h, rowsOf] of [[320, 200, null], [390, 844, null], [1440, 820, [0, 1, 2, 5, 9, 14, 20, 27, 33, 40, 44, 45, 46, 120, 205, 410, 656, 819]], [2560, 1300, [0, 3, 8, 15, 30, 300, 700, 1000]]]) {
    const { cols, rows } = O.gridOf(w, h, GROUND), { scene, px } = paintAll(cols, rows, w, h);
    const r = against(px, scene, rowsOf ? rowsOf.filter((j) => j < rows) : span(rows));
    ok(r.worst === 0 && r.same === r.seen, `the ground at ${w}x${h}: the painter is the field and its stars, every value (${r.seen})`);
    ok(r.off < 1, `within one code value of the exact encoded radiance (${r.off.toFixed(3)})`);
    let opaque = true;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { opaque = false; break; }
    ok(opaque, "the frame is opaque");
  }
  {
    const w = 1440, h = 820, low = Math.ceil(GROUND.garland.bulb.floor + GROUND.garland.reach), ground = paintAll(w, h, w, h).px, eave = hangAll(w, h, 1, 4.4, false).px;
    let differ = 0, worst = 0, seen = 0;
    for (let j = low; j < GROUND.garland.band; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) { const d = Math.abs(ground[(j * w + i) * 4 + c] - eave[(j * w + i) * 4 + c]); seen++; if (d) differ++; worst = Math.max(worst, d); }
    ok(worst <= 1 && differ <= seen * 0.001, `NO SEAM: at one canvas pixel a CSS pixel the rows of the band below every light are the ground's own pixels (${differ} of ${seen} values differ, by ${worst}), so the band ends on the sky it lies over`);
  }
  for (const [w, h, dpr, t, full, count] of [[390, 844, 1, 0.7, false, 0], [1440, 820, 2, 3.1, false, 40000], [390, 844, 3, 0, true, 30000], [1024, 768, 1, 5.5, false, 0]]) {
    const { scene, px, cols, rows, own } = plantAll(w, h, dpr, t, full);
    const r = eaveAgainst(px, scene, count ? scatter(cols, rows, count, w + count + 1) : lines(cols, span(rows)), t, full, true, own);
    ok(r.worst <= 1 && r.same >= r.seen * 0.999, `the yard at ${w} px, ${dpr} device pixels a pixel, ${full ? "every bulb at full" : `at ${t} s`}: THE SAME PAINTER IS THE SAME MODEL, firs, bank and lit fir (${r.seen - r.same} of ${r.seen} values ${count ? "at scattered pixels" : "of the whole band"} differ, by at most ${r.worst})`);
    ok(r.off < 1, `within one code value of the exact encoded radiance (${r.off.toFixed(3)})`);
  }
  {
    const w = 1440, h = 820, ground = paintAll(w, h, w, h).px, yard = plantAll(w, h, 1, 2.2, false), from = h - GROUND.yard.band;
    let differ = 0, worst = 0, seen = 0;
    for (let j = 0; j < 5; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) { const d = Math.abs(ground[((from + j) * w + i) * 4 + c] - yard.px[(j * w + i) * 4 + c]); seen++; if (d) differ++; worst = Math.max(worst, d); }
    ok(worst <= 1 && differ <= seen * 0.001, `NO SEAM AT THE YARD EITHER: its top rows, above every fir, are the ground's own pixels at that height (${differ} of ${seen} values differ, by ${worst})`);
    const moved = plantAll(w, h, 1, 2.2, false, from - 40);
    let apart = 0;
    for (let i = 0; i < w * 4; i++) apart += Math.abs(moved.px[i] - yard.px[i]) > 0 ? 1 : 0;
    ok(apart > 0, "a band that lies 40 px higher takes the sky of 40 px higher: the page's word for where the canvas is moves the sky under the firs");
  }
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
    const { scene, px } = paintAll(w, h, w, h, true);
    const starred = new Set();
    for (const s of scene.stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) starred.add((s.y + dy) * w + s.x + dx);
    let steps = 0, pairs = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (starred.has(j * w + i)) continue;
      for (const [di, dj] of [[1, 0], [0, 1]]) {
        if (i + di >= w || j + dj >= h || starred.has((j + dj) * w + i + di)) continue;
        pairs++;
        for (let c = 0; c < 3; c++) if (Math.abs(px[(j * w + i) * 4 + c] - px[((j + dj) * w + i + di) * 4 + c]) >= 2) steps++;
      }
    }
    eq(steps, 0, `NO STEP: at ${w}x${h} no two neighbouring pixels of the bare ground, across or down, are two code values apart (${pairs} pairs outside the stars)`);
  }
  const { scene, px } = paintAll(640, 400, 640, 400, true);
  const lit = new Set();
  for (const s of scene.stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) lit.add((s.y + dy) * 640 + s.x + dx);
  let worstMean = 0;
  for (const j of [100, 200, 320]) for (let from = 0; from + 32 <= 640; from += 32) for (let c = 0; c < 3; c++) {
    let got = 0, want = 0, n = 0;
    for (let i = from; i < from + 32; i++) { if (lit.has(j * 640 + i)) continue; got += px[(j * 640 + i) * 4 + c]; want += 255 * O.encode(O.sky((i + 0.5) / 640, (j + 0.5) / 400, GROUND)[c]); n++; }
    worstMean = Math.max(worstMean, Math.abs(got - want) / n);
  }
  ok(worstMean < 0.25, `NO BAND: the mean of every run of 32 pixels along three scan lines follows the exact field within a quarter of a code value (${worstMean.toFixed(3)}): the dither carries the fraction a rounded pixel loses`);
  const plain = paintAll(640, 400, 640, 400, false).px;
  let lost = 0;
  for (const j of [100, 200, 320]) for (let from = 0; from + 32 <= 640; from += 32) {
    let got = 0, want = 0;
    for (let i = from; i < from + 32; i++) { got += plain[(j * 640 + i) * 4 + 2]; want += 255 * O.encode(O.sky((i + 0.5) / 640, (j + 0.5) / 400, GROUND)[2]); }
    lost = Math.max(lost, Math.abs(got - want) / 32);
  }
  ok(lost > 0.3, `PLANTED WRONG BUILD FAILS: the same frame without dither strays ${lost.toFixed(2)} of a code value from the field over a run, which is a band`);
}

{
  const g = GROUND.garland, { cols, rows } = O.eaveGrid(900, 2, GROUND), scene = O.eaveScene(900, 500, cols, rows, GROUND);
  const lively = scene.bulbs.map((b, n) => n).filter((n) => scene.bulbs[n].rate > 0);
  const alone = (n) => { for (let t = 0.05; t < 4000; t += 0.05) { if (O.twinkle(scene.bulbs[n], t, g) < 0.9 && lively.every((m) => m === n || O.twinkle(scene.bulbs[m], t, g) === 1)) return t; } return -1; };
  const n = lively.find((m) => scene.bulbs[m].x > 30 && scene.bulbs[m].x < 870), b = scene.bulbs[n], t1 = alone(n);
  let t2 = -1;
  for (let t = t1 + 0.05; t < 8000 && t2 < 0; t += 0.05) if (Math.abs(O.twinkle(b, t, g) - O.twinkle(b, t1, g)) > 0.1 && O.twinkle(b, t, g) < 0.95 && lively.every((m) => m === n || O.twinkle(scene.bulbs[m], t, g) === 1)) t2 = t;
  ok(t1 > 0 && t2 > 0, "two instants are found at which one bulb alone is dimmed, to two different levels");
  const near = nearOf(scene);
  let worst = 0, most = 0, seen = 0;
  for (let k = 0; k < 400; k++) {
    const i = Math.round((b.x + (O.hash(k * 2 + 1) - 0.5) * 40) * cols / 900), j = Math.min(rows - 1, Math.round(O.hash(k * 2 + 2) * 40 * rows / g.band));
    const fullLight = O.eaveRadiance(near(i), i, j, 0, true, GROUND), a = O.eaveRadiance(near(i), i, j, t1, false, GROUND), c = O.eaveRadiance(near(i), i, j, t2, false, GROUND);
    for (let ch = 0; ch < 3; ch++) {
      const ka = (fullLight[ch] - a[ch]) / (1 - O.twinkle(b, t1, g)), kc = (fullLight[ch] - c[ch]) / (1 - O.twinkle(b, t2, g));
      worst = Math.max(worst, Math.abs(ka - kc));
      most = Math.max(most, ka);
      ok(ka >= -1e-12, "a bulb only ever adds light");
      seen++;
    }
  }
  ok(worst < 1e-12 && most > 0.05, `LINEAR LIGHT IN THE EAVE: what one bulb adds to a pixel, on needles, on snow, through the fir in front of it and in its halo, is one amount times its level, the same amount whichever level it is read at (${seen} values within ${worst.toExponential(1)}; the largest ${most.toFixed(3)}): so a twinkle is that amount added or taken away, and nothing is ever composited in encoded values`);
}

{
  const { scene, p, px, cols, rows } = hangAll(900, 500, 2, 0, false);
  let t = 0, touched = 0, outside = 0, largest = 0;
  for (let i = 0; i < 400; i++) {
    t += 0.066;
    const moved = p.flick(px, t, 0, true);
    if (!moved.length) continue;
    touched++;
    for (const d of moved) { if (d[0] < 0 || d[1] < 0 || d[0] + d[2] > cols || d[1] + d[3] > rows) outside++; largest = Math.max(largest, d[2] * d[3]); }
  }
  ok(touched > 200 && outside === 0 && largest <= (2 * GROUND.garland.reach * 2 + 3) ** 2, `a tick repaints only the patches of the bulbs whose light moved (${touched} of 400 ticks drew, the largest patch ${largest} canvas pixels, none outside the band)`);
  const fresh = hangAll(900, 500, 2, t, false).px;
  let differ = 0, worst = 0;
  for (let i = 0; i < px.length; i++) { if (px[i] !== fresh[i]) differ++; worst = Math.max(worst, Math.abs(px[i] - fresh[i])); }
  ok(worst <= 1 && differ < px.length * 0.01, `after 400 ticks of small repaints the band is the frame drawn afresh at that instant (${differ} of ${px.length} values differ, by at most ${worst})`);
  const lit = hangAll(900, 500, 2, 0, true);
  eq(lit.p.flick(lit.px, 0, 0.004, true).length > 0, true, "a band drawn with every bulb at full is brought to the instant by the first tick");
  const again = hangAll(900, 500, 2, 7.7, false);
  eq(again.p.flick(again.px, 7.7, 0.004, true), [], "and a tick at the same instant draws nothing");
  eq(scene.bulbs.filter((b) => !(b.rate > 0)).length > 0, true, "the steady bulbs are part of the resting band and are never repainted");
}

{
  const label = /--label-3:\s*rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/.exec(read(B.GLASS_SHELL)).slice(1).map(Number);
  const ratio = (code) => {
    const ink = [0, 1, 2].map((c) => (label[c] * label[3] + code[c] * (1 - label[3])) / 255);
    return (lum(ink.map(O.decode)) + 0.05) / (lum(code.map((v) => O.decode(v / 255))) + 0.05);
  };
  const budget = (lib, field) => {
    let worst = Infinity;
    for (const [w, h] of [[1440, 820], [390, 844]]) {
      const { px } = paintAll(w, h, w, h, false, lib, field);
      for (let i = 0; i < w * h; i++) worst = Math.min(worst, ratio([px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]));
    }
    return worst;
  };
  const kept = budget(O, GROUND);
  ok(kept >= 4.5, `THE GROUND'S CONTRAST BUDGET: the faintest label of the shell, set straight on the ground, keeps ${kept.toFixed(2)}:1 over every pixel at 1440x820 and 390x844, stars included`);
  const bright = { ...GROUND, stars: { ...GROUND.stars, high: GROUND.stars.high * 10 } };
  ok(budget(O, bright) < 4.5, "PLANTED WRONG BUILD FAILS: stars ten times as bright break that budget");
}

{
  const model = B.groundModel();
  const stray = (m) => {
    let worst = 0;
    for (let n = 0; n < 6000; n++) {
      const u = O.hash(n * 2 + 11), v = O.hash(n * 2 + 12), lin = O.sky(u, v, O.FIELD), got = B.modelAt(m, u, v);
      for (let c = 0; c < 3; c++) worst = Math.max(worst, Math.abs(got[c] - 255 * O.encode(lin[c])));
    }
    return worst;
  };
  const worst = stray(model);
  ok(worst < 1.5, `THE FIRST PAINT: the stylesheet's own ground, one fitted gradient per emitter laid over the ambient gradient the way an engine layers backgrounds, is the field within ${worst.toFixed(2)} code values at 6,000 points, so the drawn field takes its place without a visible step`);
  eq(model.pools.length, O.FIELD.emitters.length, "one gradient for each emitter");
  for (const [n, p] of model.pools.entries()) {
    const e = O.FIELD.emitters[n];
    eq([p.x, p.y, p.rx, p.ry], [e.x, e.y, e.rx, e.ry], `${e.id}: the gradient is centred and sized as its emitter`);
    ok(p.stops.every((s, k) => k === 0 || s.alpha <= p.stops[k - 1].alpha) && p.stops[p.stops.length - 1].alpha === 0, `${e.id}: its light falls with distance and ends at nothing`);
    ok(p.stops[0].alpha > 0 && p.stops[0].alpha < 0.25 && p.rgb.every((v) => Number.isInteger(v) && v >= 0 && v <= 255), `${e.id}: its colour and peak are fitted so that the layered result is the radiance sum under the lamp`);
  }
  eq(model.base.length, B.GROUND_BANDS + 1, "the ambient term is sampled into encoded stops, because a gradient interpolates encoded values");
  const text = B.groundCss();
  eq([(text.match(/radial-gradient\(/g) || []).length, (text.match(/linear-gradient\(180deg, /g) || []).length], [O.FIELD.emitters.length, 1], "the ground is those gradients and nothing else");
  for (const e of O.FIELD.emitters) ok(text.includes(`radial-gradient(${+(e.rx * 100).toFixed(4)}% ${+(e.ry * 100).toFixed(4)}% at ${+(e.x * 100).toFixed(4)}% ${+(e.y * 100).toFixed(4)}%, `), `${e.id}: written as an ellipse of the emitter's own radii at its own place`);
  ok(stray(B.groundModel({ ...O.FIELD, emitters: O.FIELD.emitters.map((e, i) => (i ? e : { ...e, power: 0.3 })) })) > 5, "planted: a first paint fitted to another table strays from the field");
  {
    const naive = { base: model.base, pools: O.FIELD.emitters.map((e) => ({ x: e.x, y: e.y, rx: e.rx, ry: e.ry, rgb: e.rgb, stops: [{ at: 0, alpha: e.power }, { at: 0.72, alpha: 0 }] })) };
    ok(stray(naive) > 5, `PLANTED WRONG BUILD FAILS: the hand-written ground this replaces, the same three pools laid on as 72 per cent cones in encoded values, is ${stray(naive).toFixed(1)} code values from the field`);
  }
  const css = read(B.GLASS_OUT), shell = read(B.GLASS_SHELL), design = read(B.GLASS_DESIGN);
  ok(css.includes(`${B.GLASS_GROUND}: ${B.groundCss()};`), "the generated sheet carries the first paint as its ground");
  ok(css.includes(`${B.GLASS_FIELD}: ${O.fieldList().join(" ")};`), "and the field's table, number for number, for the client that draws it");
  ok(design.includes(`${B.G2_PREFIX} { --ground: var(${B.GLASS_GROUND}); }`), "the design sheet paints that ground");
  ok(!/--snow-ground/.test(shell) && !/--snow-ground/.test(design), "and no sheet declares a second, hand-written one");
  ok(css.includes(`${B.GLASS_ROOT} { ${B.poolCss()} }`), "the orb's environment tokens are the field's three emitters");
  eq(B.poolCss(), O.FIELD.emitters.map((e, i) => `--aur-${i + 1}: rgba(${e.rgb.join(", ")}, ${e.power});`).join(" "), "value for value");
  const drop = css.slice(css.indexOf(B.GLASS_DROP));
  ok(drop.includes(`${B.GLASS_ROOT} { ${B.GLASS_POOLS.map((n) => `${n}: transparent;`).join(" ")} }`), "and they go transparent again where the shell makes them so");
  const moved = { ...O.FIELD, emitters: O.FIELD.emitters.map((e, i) => (i ? e : { ...e, power: 0.2 })) };
  ok(B.groundCss(moved) !== B.groundCss() && B.fieldCss(moved) !== B.fieldCss() && B.poolCss(moved) !== B.poolCss(), "planted: a table that drifts is seen in the first paint, in the list and in the orb's tokens");
}

const CLIENT = read(B.GLASS_CLIENT);

function workerWorld(source = CLIENT, { imageData = true } = {}) {
  const posts = [], puts = [], timers = [], listeners = [];
  let now = 1000;
  class Image { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } }
  const surface = (name) => {
    const canvas = { name, width: 300, height: 150, asked: null };
    const ctx = { putImageData: (img, x, y, dx, dy, dw, dh) => puts.push({ on: name, w: img.width, h: img.height, data: img.data.slice(), at: [x, y], rect: dx === undefined ? null : [dx, dy, dw, dh], canvas: [canvas.width, canvas.height] }) };
    canvas.getContext = (kind, how) => { canvas.asked = [kind, how]; return kind === "2d" ? ctx : null; };
    return canvas;
  };
  const canvas = surface("ground"), eave = surface("eave"), under = surface("yard");
  const self = { addEventListener: (type, fn) => { if (type === "message") listeners.push(fn); }, postMessage: (m) => posts.push(m) };
  const box = { self, performance: { now: () => now }, setTimeout: (fn, ms) => { timers.push({ fn, at: now + ms, live: true }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].live = false; } };
  if (imageData) box.ImageData = Image;
  vm.runInNewContext(source, box);
  const send = (m) => { for (const fn of listeners) fn({ data: m }); };
  const advance = (ms) => {
    const until = now + ms;
    for (;;) {
      const next = timers.filter((t) => t.live && t.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      next.live = false;
      now = next.at;
      next.fn();
    }
    now = until;
  };
  const stats = () => { send({ t: "stats" }); return posts.filter((m) => m.t === "stats").pop(); };
  const shown = (on) => {
    let frame = null;
    for (const p of puts) {
      if (p.on !== on) continue;
      if (!p.rect && p.w === p.canvas[0] && p.h === p.canvas[1]) { frame = { w: p.w, h: p.h, data: p.data.slice() }; continue; }
      const [x, y, w, h] = p.rect || [0, 0, p.w, p.h];
      for (let j = y; j < y + h; j++) frame.data.set(p.data.subarray((j * p.w + x) * 4, (j * p.w + x + w) * 4), (j * frame.w + x) * 4);
    }
    return frame;
  };
  const init = (m) => send({ t: "init", canvas, eave, under, yard: -1, ...m });
  return { posts, puts, timers, canvas, eave, under, send, init, advance, stats, shown, on: (name) => puts.filter((p) => p.on === name), pending: () => timers.filter((t) => t.live).length };
}

{
  eq(B.clientWith(CLIENT), CLIENT, "THE CLIENT'S COPY OF THE GROUND AND THE EAVE IS THE LEAF'S OWN SOURCE: the build writes each mirrored function from the leaf, and the committed file is what it writes");
  ok(B.clientWith(CLIENT.replace("52.9829189", "52.9829188")) === CLIENT, "planted: a copy that drifts by one digit is rewritten to the leaf's");
  const flat = (text) => text.replace(/\s+/g, " ");
  for (const name of B.GLASS_MIRROR) ok(flat(CLIENT).includes(flat(String(O[name]))), `${name}: the client holds the leaf's source`);
  const roles = CLIENT.slice(CLIENT.indexOf(B.GLASS_CLIENT_ROLES));
  for (const name of ["fieldOf", "gridOf", "layout", "painter", "eaveGrid", "eavePainter", "yardOf"]) ok(new RegExp(`\\b${name}\\(`).test(roles), `the worker calls ${name}`);
  for (const name of ["eaveScene", "yardScene"]) ok(new RegExp(`\\b${name}\\b`).test(roles), `and builds its bands with ${name}`);
  ok(!/\b(?:Math\.pow|Math\.exp|Math\.cosh|Math\.sqrt|decode|encode|linear|lamp|threshold|cover|twinkle)\(/.test(roles), "and computes no radiance of its own outside the mirrored functions");
  ok(/^\(\(\) => \{\n  "use strict";\n/.test(CLIENT) && !/\bwindow\.[A-Za-z_$]+\s*=|globalThis\.[A-Za-z_$]+\s*=/.test(CLIENT), "the client is one strict function that binds no global");

  const list = O.fieldList(), same = (a, b) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
  const still = workerWorld();
  still.init({ list, w: 420, h: 300, dpr: 2, lit: true, still: true, hidden: false });
  eq([still.canvas.asked[0], still.canvas.asked[1].alpha, still.eave.asked[0], still.eave.asked[1].alpha], ["2d", false, "2d", false], "the worker draws on two opaque two-dimensional canvases");
  eq(still.posts.map((m) => m.t), ["drawn", "hung"], "it reports the ground's frame and then the eave's");
  eq([still.puts.length, still.puts[0].on, still.puts[0].canvas, still.puts[0].rect], [2, "ground", [420, 300], null], "the ground is one frame, at one canvas pixel a CSS pixel");
  ok(same(still.puts[0].data, paintAll(420, 300, 420, 300).px), "THE GROUND'S FRAME IS THE LEAF'S: the sky and its stars, every pixel");
  eq([still.puts[1].on, still.puts[1].canvas, still.puts[1].rect], ["eave", [840, 2 * GROUND.garland.band], null], "the eave is one frame over the band, at the device's two canvas pixels a CSS pixel");
  ok(same(still.puts[1].data, hangAll(420, 300, 2, 0, true).px), "UNDER REDUCED MOTION THE EAVE IS THE LEAF'S BAND WITH EVERY BULB AT FULL, EVERY PIXEL: lights on, nothing moving");
  eq(still.pending(), 0, "and no timer is left running");
  still.advance(5000);
  eq(still.puts.length, 2, "nor is anything drawn afterwards");
  { const st = still.stats(); eq([st.running, st.lit, st.bulbs > 0, st.items > 1000, st.stars > 0, [...st.eave]], [false, true, true, true, true, [840, 2 * GROUND.garland.band]], "the worker says so"); }

  const w = workerWorld();
  w.init({ list, w: 420, h: 300, dpr: 1, lit: false, still: false, hidden: false });
  eq([w.posts.map((m) => m.t), w.puts.map((p) => p.on)], [["drawn"], ["ground"]], "WITHOUT THE WINTER SCENE ONLY THE GROUND IS DRAWN: no garland is built and no bulb is lit");
  eq(w.pending(), 0, "and the worker sleeps");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  eq([w.posts.map((m) => m.t).pop(), w.on("eave").length, w.pending()], ["hung", 1, 1], "when the scene comes on the eave is hung and a tick is scheduled");
  ok(same(w.on("eave")[0].data, hangAll(420, 300, 1, 0, false).px), "the eave's first frame is the leaf's band at its first instant");
  const before = w.puts.length;
  w.advance(20000);
  const after = w.stats(), ticks = w.puts.slice(before), patch = (2 * GROUND.garland.reach + 3) ** 2;
  ok(ticks.length > 100 && ticks.every((p) => p.on === "eave" && p.rect && p.rect[0] >= 0 && p.rect[1] >= 0 && p.rect[0] + p.rect[2] <= 420 && p.rect[1] + p.rect[3] <= GROUND.garland.band && p.rect[2] * p.rect[3] <= patch), `a running scene repaints small patches of the eave and never the ground (${ticks.length} repaints in 20 s, the largest ${Math.max(...ticks.map((p) => p.rect[2] * p.rect[3]))} px)`);
  ok(after.ticks > 200 && after.ticks <= 251 && after.running, `at most twelve and a half ticks a second (${after.ticks} in 20 s)`);
  const live = w.shown("eave"), fresh = hangAll(420, 300, 1, after.time, false).px;
  let differ = 0, worst = 0;
  for (let i = 0; i < fresh.length; i++) { if (live.data[i] !== fresh[i]) differ++; worst = Math.max(worst, Math.abs(live.data[i] - fresh[i])); }
  ok(worst <= 1 && differ < fresh.length * 0.04, `WHAT IS ON THE EAVE AFTER 20 s OF TWINKLING IS THE LEAF'S BAND AT THAT INSTANT (${differ} of ${fresh.length} values differ, by one code value at most: a bulb is repainted only once its light has moved by 0.004)`);
  w.send({ t: "scene", lit: true, still: false, hidden: true });
  eq(w.pending(), 0, "a hidden tab stops the ticks");
  const paused = w.puts.length;
  w.advance(5000);
  eq(w.puts.length, paused, "and draws nothing");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  w.advance(500);
  ok(w.puts.length > paused && w.stats().running, "a shown tab resumes");
  eq(w.posts.filter((m) => m.t === "hung").length, 3, "each time the scene is confirmed lit the page is told the eave is hung, so it can show it again; the garland itself is built once");
  eq(w.stats().hangs, 1, "once");
  w.send({ t: "scene", lit: false, still: false, hidden: false });
  const dark = w.puts.length;
  w.advance(3000);
  eq([w.stats().running, w.pending(), w.puts.length], [false, 0, dark], "when the scene goes off the ticks stop and nothing more is drawn; the page fades the band out");
  w.send({ t: "scene", lit: true, still: true, hidden: false });
  eq([w.stats().running, w.pending()], [false, 0], "reduced motion starts no tick");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  w.advance(900);
  w.send({ t: "scene", lit: true, still: true, hidden: false });
  ok(same(w.on("eave").pop().data, hangAll(420, 300, 1, 0, true).px) && w.pending() === 0, "a scene that was twinkling when reduced motion came on is redrawn once with every bulb at full, and stops");
  w.send({ t: "size", w: 300, h: 500, dpr: 2 });
  eq([w.on("ground").pop().canvas, w.on("eave").pop().canvas, w.posts.filter((m) => m.t === "drawn").pop().cols, w.posts.filter((m) => m.t === "hung").pop().bands[0][0]], [[300, 500], [600, 2 * GROUND.garland.band], 300, 600], "a new size or a new device scale is a new frame on each resized canvas");
  w.send({ t: "freeze", at: 5.5, lit: true, full: false });
  ok(same(w.on("eave").pop().data, hangAll(300, 500, 2, 5.5, false).px) && same(w.on("ground").pop().data, paintAll(300, 500, 300, 500).px), "a frozen instant is the leaf's ground and the leaf's band at that instant, every pixel");
  w.send({ t: "freeze", at: 5.5, lit: true, full: true });
  ok(same(w.on("eave").pop().data, hangAll(300, 500, 2, 5.5, true).px), "frozen with every bulb at full it is the band at full, which is what the contrast checks read");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  eq(w.pending(), 0, "and a frozen worker stays frozen");
  const hungs = w.on("eave").length;
  w.send({ t: "freeze", at: 0, lit: false });
  eq([w.on("eave").length, w.stats().eave], [hungs, null], "frozen without the scene it draws the ground alone");
  w.send({ t: "freeze", at: 0, lit: true });
  w.send({ t: "size", w: 2400, h: 1000, dpr: 3 });
  const big = w.posts.filter((m) => m.t === "drawn").pop();
  ok(big.cols * big.rows <= GROUND.limit * 1.001 && big.cols < 2400, `a very large window is drawn on a canvas of at most ${GROUND.limit} pixels (${big.cols}x${big.rows})`);
  const wide = w.posts.filter((m) => m.t === "hung").pop().bands[0];
  ok(wide[0] * wide[1] <= GROUND.garland.most && wide[0] > 4800 && wide[0] < 7200, `and its eave, on a dense display, on one of at most ${GROUND.garland.most} (${wide[0]}x${wide[1]})`);
  eq([w.on("yard").length, w.stats().yard], [0, null], "a page that never gave the yard a box never has one drawn");

  const yd = workerWorld(), band = GROUND.yard.band;
  yd.init({ list, w: 420, h: 760, dpr: 2, yard: 640, lit: true, still: true, hidden: false });
  eq([yd.posts.map((m) => m.t), yd.puts.map((p) => p.on), yd.on("yard")[0].canvas, [...yd.posts[1].bands.map((b) => [...b])]], [["drawn", "hung"], ["ground", "eave", "yard"], [840, 2 * band], [[840, 2 * GROUND.garland.band], [840, 2 * band]]], "ON AN OPEN PAGE THE WORKER DRAWS THREE CANVASES: the ground, the eave and the yard under it, each band on the device's grid");
  ok(same(yd.on("yard")[0].data, plantAll(420, 760, 2, 0, true, 640).px), "THE YARD IS THE LEAF'S BAND, EVERY PIXEL, with its sky taken from where the page says the canvas lies");
  eq([...yd.stats().yard], [840, 2 * band, 640], "and the worker says where it hung it");
  yd.send({ t: "scene", lit: true, still: false, hidden: false });
  yd.advance(12000);
  const lively = yd.puts.filter((p) => p.rect);
  ok(lively.some((p) => p.on === "yard") && lively.some((p) => p.on === "eave") && lively.every((p) => p.on !== "ground"), "a running scene twinkles in both bands and never touches the ground");
  const yardNow = yd.shown("yard"), yardWant = plantAll(420, 760, 2, yd.stats().time, false, 640).px;
  let yardOff = 0, yardWorst = 0;
  for (let i = 0; i < yardWant.length; i++) { if (yardNow.data[i] !== yardWant[i]) yardOff++; yardWorst = Math.max(yardWorst, Math.abs(yardNow.data[i] - yardWant[i])); }
  ok(yardWorst <= 1 && yardOff < yardWant.length * 0.04, `after 12 s the yard is the leaf's band at that instant (${yardOff} of ${yardWant.length} values differ, by at most ${yardWorst})`);
  const drawnYards = yd.on("yard").filter((p) => !p.rect).length;
  yd.send({ t: "size", w: 420, h: 600, dpr: 2, yard: -1 });
  eq([yd.stats().yard, yd.on("yard").filter((p) => !p.rect).length, [...yd.stats().eave]], [null, drawnYards, [840, 2 * GROUND.garland.band]], "a window too short for the yard takes it down: the eave is hung again and the yard is not drawn");
  yd.send({ t: "size", w: 420, h: 760, dpr: 2, yard: 640 });
  eq([...yd.stats().yard], [840, 2 * band, 640], "and a window tall enough again brings it back");

  const lone = workerWorld();
  lone.send({ t: "init", canvas: lone.canvas, list, w: 420, h: 300, dpr: 1, yard: -1, lit: true, still: false, hidden: false });
  eq([lone.posts.map((m) => m.t), lone.pending()], [["drawn"], 0], "a page with no eave canvas gets the ground and no garland, and nothing ticks");
  const bad = workerWorld();
  bad.init({ list: list.slice(0, 20), w: 420, h: 300 });
  eq([bad.posts.map((m) => m.t), bad.puts.length], [["stop"], 0], "a table it cannot read stops the worker before it draws");
  const old = workerWorld(CLIENT, { imageData: false });
  old.init({ list, w: 420, h: 300 });
  eq(old.posts.map((m) => m.t), ["stop"], "and so does an engine without image data in a worker");
}

{
  const judge = (lib, part = "all") => {
    let off = 0, bias = 0, eave = 0, yard = 0;
    if (part === "all" || part === "off" || part === "bias") {
      const { scene, px } = paintAll(480, 300, 480, 300, true, lib);
      for (let band = 0; band < 10; band++) {
        const sum = [0, 0, 0];
        let n = 0;
        for (let j = band * 30; j < band * 30 + 30; j++) for (let i = 0; i < 480; i++, n++) {
          const lin = O.radiance(scene, i, j, GROUND);
          for (let c = 0; c < 3; c++) { const d = px[(j * 480 + i) * 4 + c] - 255 * O.encode(lin[c]); off = Math.max(off, Math.abs(d)); sum[c] += d; }
        }
        bias = Math.max(bias, ...sum.map((v) => Math.abs(v / n)));
      }
    }
    if (part === "all" || part === "eave") {
      const hung = hangAll(480, 300, 2, 1.1, false, true, lib), near = nearOf(O.eaveScene(480, 300, hung.cols, hung.rows, GROUND));
      for (const j of [2, 9, 15, 22, 28, 47]) for (let i = 0; i < hung.cols; i++) {
        const lin = O.eaveRadiance(near(i), i, j, 1.1, false, GROUND);
        for (let c = 0; c < 3; c++) eave = Math.max(eave, Math.abs(hung.px[(j * hung.cols + i) * 4 + c] - 255 * O.encode(lin[c])));
      }
    }
    if (part === "all" || part === "yard") {
      const planted = plantAll(480, 760, 2, 1.1, false, -1, true, lib), fair = O.yardScene(480, 760, planted.cols, planted.rows, GROUND), by = nearOf(fair), lift = Math.round(fair.from * fair.rows / fair.band);
      for (const j of [30, 90, 140, 190, 215]) for (let i = 0; i < planted.cols; i += 2) {
        const lin = O.eaveRadiance(by(i), i, j, 1.1, false, O.yardOf(GROUND));
        for (let c = 0; c < 3; c++) yard = Math.max(yard, Math.abs(planted.px[(j * planted.cols + i) * 4 + c] - O.codeOf(lin[c], i, j + lift, c, TABLE, true)));
      }
    }
    return { off, bias, eave, yard };
  };
  const true0 = judge(O);
  ok(true0.off < 1 && true0.bias < 0.02 && true0.eave < 1 && true0.yard <= 1, `the leaf passes its own judge: no pixel of the ground, of six rows of the eave or of five rows of the yard a code value from the model, and no band of thirty rows whose mean strays more than 0.02 (${true0.off.toFixed(3)}, ${true0.bias.toFixed(4)}, ${true0.eave.toFixed(3)}, ${true0.yard})`);
  const plants = [
    ["THE SAME FIELD COMPOSITED IN sRGB", [["          r += f * e.c[0];\n          gr += f * e.c[1];\n          b += f * e.c[2];", "          r = decode(encode(r) + encode(f * e.c[0]));\n          gr = decode(encode(gr) + encode(f * e.c[1]));\n          b = decode(encode(b) + encode(f * e.c[2]));"]], "off", 2],
    ["a pool that falls off as a plain inverse square", [["export const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));", "export const lamp = (q) => 1 / (1 + q);"]], "off", 2],
    ["an ambient term interpolated in encoded values", [["out[c] = lo + (decode(b.rgb[c] / 255) - lo) * k;", "out[c] = decode((a.rgb[c] + (b.rgb[c] - a.rgb[c]) * k) / 255);"]], "bias", 0.1],
    ["stars drawn at twice their light", [["byRow.get(y).push(x, k * s.rgb[0], k * s.rgb[1], k * s.rgb[2]);", "byRow.get(y).push(x, 2 * k * s.rgb[0], 2 * k * s.rgb[1], 2 * k * s.rgb[2]);"]], "off", 2],
    ["a frame with no dither", [["(dither ? threshold(i + 5 * c, j + 3 * c) : 0.5)", "0.5"]], "bias", 0.05],
    ["a bulb's light added to the band after encoding", [["to[((q.y0 + j) * cols + q.x0) * 3 + i] += by * q.k[j * q.across * 3 + i];", "{ const at = ((q.y0 + j) * cols + q.x0) * 3 + i; to[at] = decode(encode(to[at]) + encode(by * q.k[j * q.across * 3 + i])); }"]], "eave", 2],
    ["a twinkle that ignores its phase", [["const turn = bulb.rate * t + bulb.phase, x", "const turn = bulb.rate * t, x"]], "eave", 2],
    ["needles drawn at one canvas pixel of softness whatever the device", [["c = cover(it, x, y, s, mark);\n        if (c <= 0) continue;\n        const at = ((j - y0) * across + i - x0) * 3;", "c = cover(it, x, y, 1, mark);\n        if (c <= 0) continue;\n        const at = ((j - y0) * across + i - x0) * 3;"]], "eave", 2],
    ["a fir that takes no light from its bulbs", [["const lf = lamp(d2 / near) * (1 - d2 / far) * (1 - d2 / far);", "const lf = 0;"]], "eave", 2],
    ["a bulb drawn behind the whole fir", [["kind: 2, z: bl.front + (1 - bl.front) * 0.93 * rnd(k + 5),", "kind: 2, z: -1,"]], "eave", 2],
    ["snow that ignores the bulbs", [["r = snow[0] * f.sheen * mark[1] * lf * me.shine[0] / f.ambient;", "r = 0;"]], "eave", 2],
    ["a halo twice as wide", [["const v = bl.glow * (1 - d2 / far) * (1 - d2 / far) * lamp(d2 / halo), at = (j * across + i) * 3;", "const v = bl.glow * (1 - d2 / far) * (1 - d2 / far) * lamp(d2 / (4 * halo)), at = (j * across + i) * 3;"]], "eave", 2],
    ["a garland hung with another seed", [["const rnd = (k) => hash(g.seed + k);", "const rnd = (k) => hash(g.seed + 1 + k);"]], "eave", 2],
    ["a bank that has lost its second swell", [["const under = y - it.y + it.a * Math.sin(x / it.l + it.p) + it.b * Math.sin(x / it.m + it.q), c = 0.5 + under * s;", "const under = y - it.y + it.a * Math.sin(x / it.l + it.p), c = 0.5 + under * s;"]], "yard", 2],
    ["firs that stand in front of their bank", [["items.push({ kind: 3, z: 2, y: g.band - k.top,", "items.push({ kind: 3, z: -1, y: g.band - k.top,"]], "yard", 2],
    ["a yard under the sky of the top of the window", [["const v = (from + (j + 0.5) * py) / h, a = ambient(v, field);", "const v = (j + 0.5) * py / h, a = ambient(v, field);"]], "yard", 2],
    ["a yard that lights every fir", [["const star = n % y.each === (groups > 2 ? 1 : 0) % y.each ? stand.reduce((a, b) => (b.tall > a.tall ? b : a)) : null;", "const star = null;"], ["lit = stand.length > 0 && star !== null && star.id === id;", "lit = true;"]], "yard", 2],
  ];
  for (const [name, transforms, by, over] of plants) {
    const lib = await loadMutated("shared/flows-optics.js", transforms);
    const got = judge(lib, by);
    ok(got[by] > over, `PLANTED WRONG BUILD FAILS: ${name} ${by === "off" ? `leaves the field by ${got.off.toFixed(1)} code values` : by === "eave" ? `leaves the eave's model by ${got.eave.toFixed(1)} code values` : by === "yard" ? `leaves the yard's model by ${got.yard} code values` : `shifts the mean of a band of rows by ${got.bias.toFixed(3)} of a code value`}`);
  }
}

{
  const SF11 = "N-SF11";
  const flint = { b: [1.73759695, 0.313747346, 1.89878101], c: [0.013188707, 0.0623068142, 155.23629] };
  const index = (nm) => { const l2 = (nm / 1000) ** 2; return Math.sqrt(1 + flint.b.reduce((sum, b, i) => sum + b * l2 / (l2 - flint.c[i]), 0)); };
  near(O.GLASSES[SF11].nd, index(O.FRAUNHOFER.d), 1e-5, "the shader's glass: the catalogue index of N-SF11 is its data sheet's own at the d line");
  near(O.GLASSES[SF11].vd, (index(O.FRAUNHOFER.d) - 1) / (index(O.FRAUNHOFER.F) - index(O.FRAUNHOFER.C)), 0.01, "and its Abbe number is the data sheet's");
  const eta = O.bandIndices(SF11);
  for (const [band, nm] of Object.entries(O.BANDS)) near(eta[band], index(nm), 2e-3, `the two-term fit at ${nm} nm is within 0.002 of the data sheet's Sellmeier index`);
  ok(eta.b - eta.r > 0.035 && eta.b - eta.r < 0.05, `blue and red differ by ${(eta.b - eta.r).toFixed(4)} in index: a dense flint, about four times the crown glass`);

  for (const [name, lens] of Object.entries(O.LENSES)) {
    eq(lens.q, 2, `${name}: the meniscus is the owner's circular profile, h = T sqrt(1 - t^2)`);
    eq(lens.glass, SF11, `${name}: one glass for every lens`);
    ok(lens.w >= 3 && lens.w <= 6 && lens.t > 2 * lens.w, `${name}: a bevel of ${lens.w} px, far thinner than it is deep (${lens.t} px)`);
  }
  for (const surface of B.GLASS_RIMS.filter((r) => r.radius > 0)) {
    const lens = O.lensOf(surface.slab, surface.radius);
    ok(lens.w <= surface.radius / O.RIM.quarter + 1e-12 && lens.w <= O.LENSES[surface.slab].w, `${surface.id}: the bevel (${lens.w} px) is no wider than a quarter of the ${surface.radius} px corner`);
  }
  eq(O.lensOf("chrome", 0).w, O.LENSES.chrome.w, "a straight edge has no corner to cap its bevel");
  fails(() => O.lensOf("nope", 10), "an unknown lens is refused");

  const pane = O.lensOf("pane", 22), n = [eta.r, eta.g, eta.b];
  let apart = 0, loss = 0, schlick = 0;
  for (let k = 1; k <= 50; k++) {
    const d = pane.w * (k - 0.5) / 50;
    for (let c = 0; c < 3; c++) {
      const q = O.rimTerms(d, pane, n[c], 0.72);
      near(q.shift, O.displacement(d, pane, n[c]), 1e-12, `the shader's displacement term is the leaf's ray at d ${d.toFixed(2)}, channel ${c}`);
      near(q.path, O.glassPath(d, pane, n[c]), 1e-12, "its path in the glass is the leaf's");
      near(q.r, O.fresnel(q.nz, n[c]), 1e-15, "its reflectance is the exact unpolarised Fresnel term");
      near(q.pass * (1 - O.normalReflectance(n[c])) + q.r, 1, 1e-15, "what is not reflected is passed: R + T = 1, with T stated against the flat face's own");
      near(q.tau, Math.exp(Math.log(1 - 0.72) * q.path / pane.t), 1e-15, "the tint is Beer-Lambert along the bent path, from the surface's own alpha at full thickness");
      near(q.nz * q.nz + q.nr * q.nr, 1, 1e-15, "the normal is a unit vector");
      const f0 = O.normalReflectance(n[c]);
      schlick = Math.max(schlick, Math.abs(q.r - (f0 + (1 - f0) * (1 - q.nz) ** 5)));
      loss = Math.max(loss, q.r);
    }
    apart = Math.max(apart, O.rimTerms(d, pane, n[2]).shift - O.rimTerms(d, pane, n[0]).shift);
  }
  ok(apart > 0.25 && apart < 0.5, `red and blue part by ${apart.toFixed(3)} px at most on the pane's rim at device scale 1, and twice that at scale 2: computed per channel, never added`);
  ok(schlick > 0.02, `Schlick's approximation would be off by ${schlick.toFixed(3)} of full reflectance somewhere on the rim, so the exact term is used`);
  ok(loss > 0.5, "near the outline the meniscus reflects more than half of what reaches it");
  ok(O.peak(pane, eta.g).size > 2 * pane.w, `the bend reaches ${O.peak(pane, eta.g).size.toFixed(1)} px inside a ${pane.w} px bevel`);
  eq(O.rimTerms(pane.w, pane, eta.g).shift, 0, "at the bevel's inner edge the displacement is exactly zero");
  const quiet = { cx: 100, cy: 60, hw: 100, hh: 60, a: 28.6, b: 28.6, n: 2 ** 1.6, lens: pane, eta: n, alpha: 0.72, tint: [0.06, 0.07, 0.1], sat: 1.8, bright: 0.96 };
  const flat = () => [0.02, 0.03, 0.05];
  eq(O.rimShade(100, 60, quiet, flat, O.sceneOf()), null, "the flat core is not the shader's: no tap deeper than the bevel is drawn");
  eq(O.rimShade(4.5, 60, quiet, flat, O.sceneOf()), null, "nor one exactly a bevel inside the outline");
  eq(O.rimShade(-0.5, 60, quiet, flat, O.sceneOf()), null, "nor one outside it");
  ok(O.rimShade(2, 60, quiet, flat, O.sceneOf()) !== null, "a tap inside the bevel is");

  const corners = [[28.6, 28.6, 2 ** 1.6, 6], [18.2, 18.2, 2 ** 1.6, 5.5], [13, 13, 2 ** 1.6, 4.5], [7.8, 7.8, 2 ** 1.6, 3.5], [18.2, 14, 2 ** 1.25, 5], [22, 22, 2, 6]];
  let seed = 20261206;
  const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (const [a, b, bent, reach] of corners) {
    let worst = 0, turned = 0, gauge = 0, seenPoints = 0;
    while (seenPoints < 200) {
      const qx = rnd() * (a + 1), qy = rnd() * (b + 1);
      const want = cornerField(bent, [a - qx, b - qy], a, b);
      if (want.d > reach || want.d < -1) continue;
      seenPoints++;
      const got = O.cornerFoot(qx, qy, a, b, bent);
      worst = Math.max(worst, Math.abs(got[0] - want.d));
      if (want.d > 0.05) turned = Math.max(turned, Math.hypot(got[1] + want.e[0], got[2] + want.e[1]));
      gauge = Math.max(gauge, Math.abs((1 - (Math.abs(qx / a) ** bent + Math.abs(qy / b) ** bent) ** (1 / bent)) * Math.min(a, b) - want.d));
      if (want.d >= 0) ok((1 - (Math.abs(qx / a) ** bent + Math.abs(qy / b) ** bent) ** (1 / bent)) * Math.min(a, b) <= want.d + 1e-9, "inside the outline the gauge never overstates the distance, so the shader's early exit is safe");
    }
    near(worst, 0, 1e-6, `corner ${a} x ${b}, n ${bent.toFixed(2)}: the foot-point distance is the brute-force nearest point's at 200 points of the rim`);
    near(turned, 0, 1e-5, "and its normal is the curve's");
    if (bent > 2) ok(gauge > 0.1, `PLANTED WRONG BUILD FAILS: the superellipse's own gauge used as the distance is off by ${gauge.toFixed(2)} px on this corner`);
  }
  const far = O.outlineField(0, 0, 100, 60, 28.6, 28.6, 2 ** 1.6, 6);
  ok(far[0] >= 6, "deep inside, the field only promises at least the reach");
  const side = O.outlineField(-98, 0, 100, 60, 28.6, 28.6, 2 ** 1.6, 6), low = O.outlineField(0, 57.5, 100, 60, 28.6, 28.6, 2 ** 1.6, 6);
  near(side[0], 2, 1e-12, "on a straight side the distance is the edge's");
  eq(side.slice(1), [-1, 0], "and the normal points out of it");
  near(low[0], 2.5, 1e-12, "the bottom edge is 2.5 px from a point 2.5 px inside it");
  eq(low.slice(1), [0, 1], "and its normal points down the page");

  for (const [w, h, corner, band] of [[560, 190, 31, 6], [170, 36, 15, 5], [240, 804, 31, 6], [1200, 62, 31, 6], [9, 400, 3, 3]]) {
    const strips = O.stripsOf(w, h, corner, band), plan = O.atlasOf(strips);
    const cover = new Uint8Array(w * h);
    for (const [x, y, sw, sh] of strips) for (let j = y; j < y + sh; j++) for (let i = x; i < x + sw; i++) cover[j * w + i]++;
    ok(cover.every((v) => v <= 1), `${w} x ${h}: no pixel is in two strips`);
    let missed = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (!cover[j * w + i] && (i < band || j < band || w - 1 - i < band || h - 1 - j < band || ((i < corner || w - 1 - i < corner) && (j < corner || h - 1 - j < corner)))) missed++;
    eq(missed, 0, "every pixel within the bevel's reach of an edge, and every pixel of a corner box, is in a strip");
    const used = new Map();
    let total = 0, clash = 0;
    for (const piece of plan.pieces) {
      ok(piece.ax >= 0 && piece.ax + piece.w <= O.ATLAS.wide && piece.ay >= 0 && piece.ay + piece.h <= plan.tall && piece.w <= O.ATLAS.piece && piece.h <= O.ATLAS.tall, "an atlas piece lies inside the atlas");
      total += piece.w * piece.h;
      for (const other of plan.pieces) if (other !== piece && piece.ax < other.ax + other.w && other.ax < piece.ax + piece.w && piece.ay < other.ay + other.h && other.ay < piece.ay + piece.h) clash++;
      used.set(piece.of, (used.get(piece.of) || 0) + piece.w * piece.h);
    }
    eq(clash, 0, "no two atlas pieces overlap");
    eq(total, strips.reduce((sum, q) => sum + q[2] * q[3], 0), "the pieces cover their strips exactly");
    ok(strips.reduce((sum, q) => sum + q[2] * q[3], 0) <= w * h && (strips.length === 1 || strips.reduce((sum, q) => sum + q[2] * q[3], 0) < 0.5 * w * h), "a large surface's strips are under half its box");
  }

  const lit = O.fieldUniforms(O.FIELD);
  const shaded = (u, v) => {
    let c = lit.base.slice(0, 3);
    for (let i = 1; i < 4; i++) if (v > lit.base[(i - 1) * 4 + 3]) { const k = Math.min(1, Math.max(0, (v - lit.base[(i - 1) * 4 + 3]) / (lit.base[i * 4 + 3] - lit.base[(i - 1) * 4 + 3]))); c = [0, 1, 2].map((ch) => lit.base[(i - 1) * 4 + ch] + (lit.base[i * 4 + ch] - lit.base[(i - 1) * 4 + ch]) * k); }
    for (let i = 0; i < 3; i++) { const rx = (u - lit.pool[i * 4]) / lit.pool[i * 4 + 2], ry = (v - lit.pool[i * 4 + 1]) / lit.pool[i * 4 + 3], q = 1 + (rx * rx + ry * ry) / lit.glow[i * 4 + 3]; c = c.map((x, ch) => x + lit.glow[i * 4 + ch] / (q * Math.sqrt(q))); }
    return c;
  };
  let fieldMiss = 0;
  for (let k = 0; k < 400; k++) { const u = rnd() * 1.2 - 0.1, v = rnd() * 1.2 - 0.1, want = O.sky(u, v), got = shaded(u, v); for (let ch = 0; ch < 3; ch++) fieldMiss = Math.max(fieldMiss, Math.abs(got[ch] - want[ch])); }
  near(fieldMiss, 0, 1e-12, "the shader's field, read from its uniforms the way its source reads them, is the leaf's radiance at 400 points, beyond the window's edges too");
  eq(O.fieldUniforms(O.FIELD, 0).glow.filter((v, i) => i % 4 !== 3), new Array(9).fill(0), "and the probe can switch every lamp off");

  const probe = O.rimProbe();
  ok(probe.room >= 0.5, `the device probe's lit edge stands ${probe.room.toFixed(2)} px from the nearest ray on either side`);
  ok(probe.lit.some((v) => v > 200) && probe.lit.some((v) => v === 0), `its row shows both a lit and a dark pixel (${probe.lit.join(", ")})`);
  ok(probe.shifts.every((three) => three[2] > three[0]), "and blue is displaced further than red in every cell");
  const css = read(B.GLASS_OUT);
  const token = (name) => new RegExp(`${name}: ([^;]+);`).exec(css)[1];
  eq(token(B.GLASS_LENSED).split(" ").map(Number).map((v) => Number(v.toFixed(6))), B.lensList().map((v) => Number(Number(v).toFixed(6))), "the generated sheet carries the shader's table: curve role, indices, a lens a rim, the three lights and the probe's expectations");
  ok(token(B.GLASS_SEEK).startsWith(`"${B.GLASS_SHADED.join(" ")}|`) && token(B.GLASS_SEEK).endsWith('"') && !/::|\\/.test(token(B.GLASS_SEEK)), "and the selectors of the surfaces whose rim the shader takes, with no pseudo-element among them");
  ok(css.includes(`${B.GLASS_SHADER_ON} ${B.G2_PREFIX} [data-gl] { border-image-width: 0 !important; }`), "a surface the shader has drawn stops painting its rim image, under the root's attribute only");
  const drop = css.slice(css.indexOf(B.GLASS_DROP));
  ok(drop.includes(`${B.GLASS_LENSED}: initial;`) && drop.includes(`${B.GLASS_SEEK}: initial;`), "reduced transparency, more contrast and forced colours take the shader's table away");

  const frag = B.shaderText(O.RIM_FRAGMENT), vert = B.shaderText(O.RIM_VERTEX), client = read(B.GLASS_CLIENT);
  ok(frag.startsWith("#version 300 es\nprecision highp float;") && vert.startsWith("#version 300 es\n"), "the shader is GLSL ES 3.00 with highp floats");
  ok(!/#extension|dFdx|dFdy|fwidth|texture2D|gl_FragColor|\/\/|\/\*/.test(frag + vert), "it asks for no extension, takes no screen-space derivative and carries no comment");
  const loops = frag.match(/for \(int i = \d+; i <=? \d+; i\+\+\)|for \(int ch = 0; ch < 3; ch\+\+\)/g) || [];
  eq(loops.length, (frag.match(/for \(/g) || []).length, "every loop has constant bounds");
  const bases = (frag.match(/pow\(([^,]+(?:\([^)]*\))?[^,]*),/g) || []).map((m) => m.slice(4, -1).trim());
  const safe = ["(x + 0.055) / 1.055", "x", "q.y / ab.y", "q.x / ab.x", "pow(p.x / r.x", "p.x / r.x", "p.y / r.y", "s", "w", "y / r.y", "pow(q.x / ab.x", "q.x / ab.x", "q.y / ab.y", "1.0 - uLens.z"];
  eq(bases.filter((base) => !safe.includes(base)), [], "every pow has a base that cannot be negative: a clamped colour, a distance inside the corner's quadrant, a clamped chart coordinate, or one less an alpha");
  ok(client.includes(`const RIM_FS = ${JSON.stringify(frag)};`) && client.includes(`const RIM_VS = ${JSON.stringify(vert)};`), "the client carries the leaf's shader source, written by the build");
  ok((frag.match(/refract|ct = sqrt\(1\.0 - \(1\.0 - nz \* nz\) \/ \(eta \* eta\)\)/g) || []).length === 1 && /for \(int ch = 0; ch < 3; ch\+\+\) \{\nfloat eta = uEta\[ch\];/.test(frag), "Snell's law is applied once inside the loop over the three channels, each with its own index");
  ok(/float rs = \(nz - eta \* ct\) \/ \(nz \+ eta \* ct\);\nfloat rp = \(ct - eta \* nz\) \/ \(ct \+ eta \* nz\);\nfloat r = 0\.5 \* \(rs \* rs \+ rp \* rp\);/.test(frag), "the reflectance is the two polarisations' mean, not an approximation");
  ok(/if \(d <= 0\.0 \|\| d >= uLens\.y\) return vec4\(0\.0\);/.test(frag), "a tap outside the bevel draws nothing");
  ok(client.includes('const strict = c.dataset.caveat !== "ok";') && client.includes("failIfMajorPerformanceCaveat: strict") && (client.match(/getContext\("webgl2"/g) || []).length === 1, "the client asks for one WebGL2 context and refuses a software one unless the page says otherwise");
  ok(/if \(strict\) \{[^}]*UNMASKED_RENDERER_WEBGL[^}]*return "soft";/.test(client) && /const SOFT = \/[^/]*swiftshader[^/]*llvmpipe[^/]*\/i;/.test(client), "and it refuses a software rasteriser by its renderer's name as well, since not every engine honours the flag");
  ok(/if \(state === "off" && gl\) \{[^}]*WEBGL_lose_context[^}]*loseContext\(\);/.test(client), "a context the shader will not use is given back");
}

console.log(`flows-optics: ${checks} assertions passed`);
