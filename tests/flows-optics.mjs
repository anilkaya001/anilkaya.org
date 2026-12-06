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
  for (const surface of B.GLASS_RIMS) ok(d2.includes(`var(--gl-rim-${surface.id}, none)`), `${surface.id}: the design sheet gives the rim to its surfaces, with none as the fallback`);
  for (const surface of B.GLASS_LENSES) ok(d2.includes(`var(--gl-back-${surface.id}, `), `${surface.id}: the design sheet gives the lens to its surfaces, with the plain filter as the fallback`);
  const pages = await import("../shared/flows-pages.js");
  const html = pages.designShell(String(pages.FLOWS_PAGES.sidePage({ username: "test", side: "long" })), true);
  ok(html.includes('/assets/css/flows-glass.css?v='), "the design shell links the glass sheet");
  ok(!String(pages.FLOWS_PAGES.sidePage({ username: "test", side: "long" })).includes("flows-glass"), "and the current design does not");
}

const GROUND = O.fieldOf(O.fieldList());
const TABLE = O.encodeTable();
const lum = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
const paintAll = (cols, rows, w, h, t, gain, dither = true, lib = O, field = GROUND) => {
  const scene = lib.layout(cols, rows, w, h, field), p = lib.painter(scene, field), px = new Uint8ClampedArray(cols * rows * 4);
  p.frame(px, t, gain, dither);
  return { scene, p, px };
};
const against = (px, scene, rowsOf, t, gain, dither = true) => {
  let seen = 0, same = 0, worst = 0, off = 0;
  for (const j of rowsOf) for (let i = 0; i < scene.cols; i++) {
    const lin = O.radiance(scene, i, j, t, gain, GROUND);
    for (let c = 0; c < 3; c++) {
      const got = px[(j * scene.cols + i) * 4 + c], want = O.codeOf(lin[c], i, j, c, TABLE, dither);
      seen++;
      if (got === want) same++;
      worst = Math.max(worst, Math.abs(got - want));
      off = Math.max(off, Math.abs(got - 255 * O.encode(lin[c])));
    }
  }
  return { seen, same, worst, off };
};
const span = (n) => Array.from({ length: n }, (_, i) => i);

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
  eq(O.fieldOf([2, ...list.slice(1)]), null, "a list of another version is refused");
  eq(O.fieldOf(list.map((v, i) => (i === 9 ? NaN : v))), null, "a list that holds a value that is not a number is refused");
  eq(O.fieldOf("1 2 3"), null, "and so is anything that is not a list");
  eq(O.fieldOf(list).garland.strings.length, O.FIELD.garland.strings.length, "both strings of the garland travel");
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
    const { cols, rows } = O.gridOf(w, h, GROUND), scene = O.layout(cols, rows, w, h, GROUND), g = GROUND.garland;
    ok(cols * rows <= GROUND.limit * 1.001 && Math.abs(cols / rows - w / h) < 0.01, `${w}x${h}: the canvas holds at most the stated pixels and keeps the viewport's shape (${cols}x${rows})`);
    eq(scene.stars.length, Math.min(GROUND.stars.most, Math.round(w * h / GROUND.stars.area)), `${w}x${h}: one star for every ${GROUND.stars.area} square pixels, up to ${GROUND.stars.most}`);
    ok(scene.stars.every((s) => Number.isInteger(s.x) && Number.isInteger(s.y) && s.x >= 0 && s.y >= 0 && s.x < cols && s.y < rows), "every star sits on a pixel of the canvas");
    ok(scene.stars.every((s) => Math.max(...s.rgb) <= GROUND.stars.high * 1.0001 && lum(s.rgb) >= GROUND.stars.low * 0.7), "every star's peak lies between the stated faintest and brightest");
    eq(JSON.stringify(O.layout(cols, rows, w, h, GROUND)), JSON.stringify(scene), "the layout is a function of the size alone");
    let from = 0;
    for (const r of g.strings) {
      const spans = Math.max(1, Math.round(w / r.span)), len = w / spans, sag = Math.min(r.most, len * r.sag), top = Math.cosh(r.droop);
      const dip = (q) => sag * (top - Math.cosh(r.droop * (2 * q - 1))) / (top - 1);
      const fine = 20000, arc = [0];
      for (let i = 1; i <= fine; i++) arc.push(arc[i - 1] + Math.hypot(len / fine, dip(i / fine) - dip((i - 1) / fine)));
      const each = Math.max(1, Math.round(arc[fine] / r.pitch));
      const mine = scene.bulbs.filter((b) => b.edge === r.edge && b.halo === r.halo);
      ok(mine.length >= spans * each && mine.length <= (spans + 2) * each, `${w}x${h}: a string of ${spans} spans carries ${each} bulbs a span (${mine.length} within reach of the canvas)`);
      near(dip(0), 0, 1e-12, "a string hangs from its pins");
      near(dip(0.5), sag, 1e-12, "and is lowest in the middle of a span, by its sag");
      for (const b of mine) {
        const q = ((b.x / len - r.shift) % 1 + 1) % 1;
        near(b.y, r.top + r.drop + dip(q), 1e-9, "every bulb hangs on the catenary of its span");
        const along = arc[Math.round(q * fine)] / (arc[fine] / each) - 0.5;
        near(along, Math.round(along), 0.01, "at equal distances along the cord, half a gap from each pin");
        ok(b.y + b.r + b.edge <= 12, `no bulb reaches below 12 px (${(b.y + b.r + b.edge).toFixed(1)}), so the lights hang above the text of the top bar's controls`);
      }
      const ids = mine.map((b) => scene.bulbs.indexOf(b));
      ok(mine.filter((b) => b.rate > 0).length > 0 && mine.filter((b) => b.rate > 0).length < mine.length / 2, "fewer than half of a string's bulbs twinkle; the others burn steadily");
      ok(mine.every((b) => b.rate === 0 || (b.rate >= g.slow && b.rate <= g.fast)), "a twinkling bulb turns at the stated rates");
      from += ids.length;
    }
    eq(from, scene.bulbs.length, "every bulb belongs to a string");
    ok(scene.strip >= 1 && scene.strip <= Math.ceil(45 * rows / h) + 1, `${w}x${h}: the lights reach ${scene.strip} rows of the canvas and nothing below`);
  }
}

{
  const g = GROUND.garland, scene = O.layout(1440, 820, 1440, 820, GROUND);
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
  for (const b of [scene.bulbs.find((x) => x.edge === g.strings[0].edge), scene.bulbs.find((x) => x.edge === g.strings[1].edge)]) {
    near(O.bulbAt(0, b, g.reach), 1 + b.glow, 1e-12, "a bulb's centre shows its disc and the peak of its halo");
    eq(O.bulbAt(g.reach * g.reach, b, g.reach), 0, "at its reach a bulb adds nothing, so its patch has no edge");
    let last = Infinity, rising = 0;
    for (let d = 0; d <= g.reach; d += 0.05) { const v = O.bulbAt(d * d, b, g.reach); if (v > last + 1e-12) rising++; last = v; }
    eq(rising, 0, "and its light never rises with distance");
    near(O.bulbAt((b.r - b.edge) ** 2, b, g.reach) - O.bulbAt((b.r - b.edge - 1e-6) ** 2, b, g.reach), 0, 1e-5, "the disc's edge is soft: no step where it begins");
  }
}

{
  for (const [w, h, t, gain, rowsOf] of [
    [320, 200, 0, 1, null], [320, 200, 2.9, 0.4, null], [390, 844, 1.7, 1, null], [320, 200, 0, 0, null],
    [1440, 820, 6.2, 1, [0, 1, 2, 5, 9, 14, 20, 27, 33, 40, 44, 45, 46, 120, 205, 410, 656, 819]],
    [2560, 1300, 0.5, 1, [0, 3, 8, 15, 30, 300, 700, 1000]],
  ]) {
    const { cols, rows } = O.gridOf(w, h, GROUND), { scene, px } = paintAll(cols, rows, w, h, t, gain);
    const r = against(px, scene, rowsOf ? rowsOf.filter((j) => j < rows) : span(rows), t, gain);
    ok(r.worst <= 1 && r.same >= r.seen * 0.999, `${w}x${h} at ${t} s, lights at ${gain}: the painter is the field, pixel for pixel (${r.seen - r.same} of ${r.seen} values differ, by at most ${r.worst}; the lit rows are kept as single-precision radiance)`);
    ok(r.off < 1, `and every value lies within one code value of the exact encoded radiance (${r.off.toFixed(3)})`);
    let opaque = true;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) { opaque = false; break; }
    ok(opaque, "the frame is opaque");
  }
  for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
    const { scene, px } = paintAll(w, h, w, h, 0, 0, true);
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
  const { scene, px } = paintAll(640, 400, 640, 400, 0, 0, true);
  const lit = new Set();
  for (const s of scene.stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) lit.add((s.y + dy) * 640 + s.x + dx);
  let worstMean = 0;
  for (const j of [100, 200, 320]) for (let from = 0; from + 32 <= 640; from += 32) for (let c = 0; c < 3; c++) {
    let got = 0, want = 0, n = 0;
    for (let i = from; i < from + 32; i++) { if (lit.has(j * 640 + i)) continue; got += px[(j * 640 + i) * 4 + c]; want += 255 * O.encode(O.sky((i + 0.5) / 640, (j + 0.5) / 400, GROUND)[c]); n++; }
    worstMean = Math.max(worstMean, Math.abs(got - want) / n);
  }
  ok(worstMean < 0.25, `NO BAND: the mean of every run of 32 pixels along three scan lines follows the exact field within a quarter of a code value (${worstMean.toFixed(3)}): the dither carries the fraction a rounded pixel loses`);
  const plain = paintAll(640, 400, 640, 400, 0, 0, false).px;
  let lost = 0;
  for (const j of [100, 200, 320]) for (let from = 0; from + 32 <= 640; from += 32) {
    let got = 0, want = 0;
    for (let i = from; i < from + 32; i++) { got += plain[(j * 640 + i) * 4 + 2]; want += 255 * O.encode(O.sky((i + 0.5) / 640, (j + 0.5) / 400, GROUND)[2]); }
    lost = Math.max(lost, Math.abs(got - want) / 32);
  }
  ok(lost > 0.3, `PLANTED WRONG BUILD FAILS: the same frame without dither strays ${lost.toFixed(2)} of a code value from the field over a run, which is a band`);
}

{
  const { cols, rows } = O.gridOf(900, 500, GROUND), scene = O.layout(cols, rows, 900, 500, GROUND), p = O.painter(scene, GROUND);
  const full = new Uint8ClampedArray(cols * rows * 4), band = new Uint8ClampedArray(cols * scene.strip * 4);
  p.frame(full, 0, 1, true);
  band.set(full.subarray(0, band.length));
  let t = 0, touched = 0, outside = 0;
  for (let i = 0; i < 400; i++) {
    t += 0.066;
    const d = p.flick(band, t, 1, true, 0);
    if (!d) continue;
    touched++;
    if (d[0] < 0 || d[1] < 0 || d[0] + d[2] > cols || d[1] + d[3] > scene.strip) outside++;
  }
  ok(touched > 200 && outside === 0, `a tick repaints only the patches of the bulbs whose light moved (${touched} of 400 ticks drew, none outside the lit rows)`);
  const fresh = new Uint8ClampedArray(band.length);
  const again = O.painter(scene, GROUND), whole = new Uint8ClampedArray(cols * rows * 4);
  again.frame(whole, t, 1, true);
  fresh.set(whole.subarray(0, band.length));
  let differ = 0, worst = 0;
  for (let i = 0; i < band.length; i++) { if (band[i] !== fresh[i]) differ++; worst = Math.max(worst, Math.abs(band[i] - fresh[i])); }
  ok(worst <= 1 && differ < band.length * 0.01, `after 400 ticks of small repaints the lit rows are the frame drawn afresh at that instant (${differ} of ${band.length} values differ, by at most ${worst})`);
  const dark = O.painter(scene, GROUND), none = new Uint8ClampedArray(cols * rows * 4);
  dark.frame(none, 0, 0, true);
  eq(dark.flick(none.subarray(0, band.length), 5, 0, true, 0.004), null, "with the lights off a tick draws nothing");
  const lightless = against(none, scene, span(scene.strip), 0, 0);
  ok(lightless.worst <= 1 && lightless.same >= lightless.seen * 0.999, "and the rows under the garland are the bare sky and its stars");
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
      const { scene, px } = paintAll(w, h, w, h, 0, 0, false, lib, field);
      for (let i = 0; i < w * h; i++) worst = Math.min(worst, ratio([px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]));
    }
    return worst;
  };
  const kept = budget(O, GROUND);
  ok(kept >= 4.5, `THE GROUND'S CONTRAST BUDGET: the faintest label of the shell, set straight on the ground with the lights off, keeps ${kept.toFixed(2)}:1 over every pixel at 1440x820 and 390x844, stars included`);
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
  const canvas = { width: 300, height: 150, asked: null };
  const ctx = { putImageData: (img, x, y, dx, dy, dw, dh) => puts.push({ w: img.width, h: img.height, data: img.data.slice(), at: [x, y], rect: dx === undefined ? null : [dx, dy, dw, dh], canvas: [canvas.width, canvas.height] }) };
  canvas.getContext = (kind, how) => { canvas.asked = [kind, how]; return kind === "2d" ? ctx : null; };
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
  const shown = () => {
    let frame = null;
    for (const p of puts) {
      if (!p.rect && p.w === p.canvas[0] && p.h === p.canvas[1]) { frame = { w: p.w, h: p.h, data: p.data.slice() }; continue; }
      const [x, y, w, h] = p.rect || [0, 0, p.w, p.h];
      for (let j = y; j < y + h; j++) frame.data.set(p.data.subarray((j * p.w + x) * 4, (j * p.w + x + w) * 4), (j * frame.w + x) * 4);
    }
    return frame;
  };
  return { posts, puts, timers, canvas, send, advance, stats, shown, pending: () => timers.filter((t) => t.live).length };
}

{
  eq(B.clientWith(CLIENT), CLIENT, "THE CLIENT'S COPY OF THE GROUND IS THE LEAF'S OWN SOURCE: the build writes each mirrored function from the leaf, and the committed file is what it writes");
  ok(B.clientWith(CLIENT.replace("52.9829189", "52.9829188")) === CLIENT, "planted: a copy that drifts by one digit is rewritten to the leaf's");
  const flat = (text) => text.replace(/\s+/g, " ");
  for (const name of B.GLASS_MIRROR) ok(flat(CLIENT).includes(flat(String(O[name]))), `${name}: the client holds the leaf's source`);
  const roles = CLIENT.slice(CLIENT.indexOf(B.GLASS_CLIENT_ROLES));
  for (const name of ["fieldOf", "gridOf", "layout", "painter"]) ok(new RegExp(`\\b${name}\\(`).test(roles), `the worker calls ${name}`);
  ok(!/\b(?:Math\.pow|Math\.exp|Math\.cosh|decode|encode|lamp|threshold)\(/.test(roles), "and computes no radiance of its own outside the mirrored functions");
  ok(/^\(\(\) => \{\n  "use strict";\n/.test(CLIENT) && !/\bwindow\.[A-Za-z_$]+\s*=|globalThis\.[A-Za-z_$]+\s*=/.test(CLIENT), "the client is one strict function that binds no global");

  const list = O.fieldList();
  const still = workerWorld();
  still.send({ t: "init", canvas: still.canvas, list, w: 420, h: 300, lit: true, still: true, hidden: false });
  eq([still.canvas.asked[0], still.canvas.asked[1].alpha], ["2d", false], "the worker draws on an opaque two-dimensional canvas");
  eq(still.posts.map((m) => m.t), ["drawn"], "it reports the first frame");
  eq([still.puts.length, still.puts[0].canvas, still.puts[0].rect], [1, [420, 300], null], "one frame, at one canvas pixel a CSS pixel");
  const want = paintAll(420, 300, 420, 300, 0, 1).px;
  eq(Buffer.compare(Buffer.from(still.puts[0].data.buffer), Buffer.from(want.buffer)), 0, "UNDER REDUCED MOTION THE FRAME IS THE LEAF'S FRAME AT REST, EVERY PIXEL: lights on, nothing moving");
  eq(still.pending(), 0, "and no timer is left running");
  still.advance(5000);
  eq(still.puts.length, 1, "nor is anything drawn afterwards");
  eq([still.stats().running, still.stats().gain, still.stats().bulbs > 0, still.stats().stars > 0], [false, 1, true, true], "the worker says so");

  const w = workerWorld();
  w.send({ t: "init", canvas: w.canvas, list, w: 420, h: 300, lit: false, still: false, hidden: false });
  eq(Buffer.compare(Buffer.from(w.puts[0].data.buffer), Buffer.from(paintAll(420, 300, 420, 300, 0, 0).px.buffer)), 0, "WITHOUT THE WINTER SCENE THE FRAME IS THE SKY AND ITS STARS: no bulb is lit");
  eq(w.pending(), 0, "and the worker sleeps");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  eq(w.pending(), 1, "when the scene comes on a tick is scheduled");
  w.advance(700);
  const half = w.stats();
  ok(half.gain > 0.35 && half.gain < 0.6 && half.running, `the lights come up over ${GROUND.garland.rise} s (${half.gain.toFixed(2)} after 0.7 s)`);
  w.advance(1500);
  eq(w.stats().gain, 1, "and reach full light");
  const before = w.puts.length;
  w.advance(20000);
  const after = w.stats(), ticks = w.puts.slice(before);
  ok(ticks.length > 100 && ticks.every((p) => p.rect && p.rect[1] + p.rect[3] <= after.strip && p.h === after.strip), `a running scene repaints small patches inside the lit rows only (${ticks.length} repaints in 20 s, the largest ${Math.max(...ticks.map((p) => p.rect[2] * p.rect[3]))} px)`);
  const live = w.shown(), fresh = paintAll(420, 300, 420, 300, after.time, 1).px;
  let differ = 0, worst = 0;
  for (let i = 0; i < fresh.length; i++) { if (live.data[i] !== fresh[i]) differ++; worst = Math.max(worst, Math.abs(live.data[i] - fresh[i])); }
  ok(worst <= 1 && differ < fresh.length * 0.04, `WHAT IS ON THE CANVAS AFTER 22 s OF TWINKLING IS THE LEAF'S FRAME AT THAT INSTANT (${differ} of ${fresh.length} values differ, by one code value at most: a bulb is repainted only once its light has moved by 0.004)`);
  w.send({ t: "scene", lit: true, still: false, hidden: true });
  eq(w.pending(), 0, "a hidden tab stops the ticks");
  const paused = w.puts.length;
  w.advance(5000);
  eq(w.puts.length, paused, "and draws nothing");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  w.advance(500);
  ok(w.puts.length > paused && w.stats().running, "a shown tab resumes");
  w.send({ t: "scene", lit: false, still: false, hidden: false });
  w.advance(3000);
  eq([w.stats().gain, w.stats().running, w.pending()], [0, false, 0], "when the scene goes off the lights fade out and the worker sleeps again");
  const dark = w.shown(), bare = paintAll(420, 300, 420, 300, 0, 0).px;
  let lit = 0;
  for (let i = 0; i < bare.length; i++) if (Math.abs(dark.data[i] - bare[i]) > 1) lit++;
  eq(lit, 0, "leaving the bare sky");
  w.send({ t: "scene", lit: true, still: true, hidden: false });
  eq([w.stats().gain, w.stats().running, w.pending()], [1, false, 0], "reduced motion switches the lights on at once and starts no tick");
  w.send({ t: "size", w: 300, h: 500 });
  eq([w.puts[w.puts.length - 1].canvas, w.posts.filter((m) => m.t === "drawn").pop().cols], [[300, 500], 300], "a new size is a new frame on a resized canvas");
  w.send({ t: "freeze", at: 5.5, gain: 1 });
  eq(Buffer.compare(Buffer.from(w.puts[w.puts.length - 1].data.buffer), Buffer.from(paintAll(300, 500, 300, 500, 5.5, 1).px.buffer)), 0, "a frozen instant is the leaf's frame at that instant, every pixel");
  w.send({ t: "scene", lit: true, still: false, hidden: false });
  eq(w.pending(), 0, "and a frozen worker stays frozen");
  w.send({ t: "size", w: 3000, h: 2000 });
  const big = w.posts.filter((m) => m.t === "drawn").pop();
  ok(big.cols * big.rows <= GROUND.limit * 1.001 && big.cols < 3000, `a very large window is drawn on a canvas of at most ${GROUND.limit} pixels (${big.cols}x${big.rows})`);

  const bad = workerWorld();
  bad.send({ t: "init", canvas: bad.canvas, list: list.slice(0, 20), w: 420, h: 300 });
  eq([bad.posts.map((m) => m.t), bad.puts.length], [["stop"], 0], "a table it cannot read stops the worker before it draws");
  const old = workerWorld(CLIENT, { imageData: false });
  old.send({ t: "init", canvas: old.canvas, list, w: 420, h: 300 });
  eq(old.posts.map((m) => m.t), ["stop"], "and so does an engine without image data in a worker");
}

{
  const judge = (lib) => {
    const { scene, px } = paintAll(480, 300, 480, 300, 1.1, 1, true, lib);
    let off = 0, bias = 0;
    for (let band = 0; band < 10; band++) {
      const sum = [0, 0, 0];
      let n = 0;
      for (let j = band * 30; j < band * 30 + 30; j++) for (let i = 0; i < 480; i++, n++) {
        const lin = O.radiance(scene, i, j, 1.1, 1, GROUND);
        for (let c = 0; c < 3; c++) { const d = px[(j * 480 + i) * 4 + c] - 255 * O.encode(lin[c]); off = Math.max(off, Math.abs(d)); sum[c] += d; }
      }
      bias = Math.max(bias, ...sum.map((v) => Math.abs(v / n)));
    }
    return { off, bias };
  };
  const true0 = judge(O);
  ok(true0.off < 1 && true0.bias < 0.02, `the leaf passes its own judge: no pixel a code value from the field, and no band of thirty rows whose mean strays more than 0.02 (${true0.off.toFixed(3)}, ${true0.bias.toFixed(4)})`);
  const plants = [
    ["THE SAME FIELD COMPOSITED IN sRGB", [["          r += f * e.c[0];\n          gr += f * e.c[1];\n          b += f * e.c[2];", "          r = decode(encode(r) + encode(f * e.c[0]));\n          gr = decode(encode(gr) + encode(f * e.c[1]));\n          b = decode(encode(b) + encode(f * e.c[2]));"]], "off", 2],
    ["bulbs added after encoding", [["      work[at] += k * rgb[0];\n      work[at + 1] += k * rgb[1];\n      work[at + 2] += k * rgb[2];", "      work[at] = decode(encode(work[at]) + encode(k * rgb[0]));\n      work[at + 1] = decode(encode(work[at + 1]) + encode(k * rgb[1]));\n      work[at + 2] = decode(encode(work[at + 2]) + encode(k * rgb[2]));"]], "off", 2],
    ["a pool that falls off as a plain inverse square", [["export const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));", "export const lamp = (q) => 1 / (1 + q);"]], "off", 2],
    ["an ambient term interpolated in encoded values", [["out[c] = lo + (decode(b.rgb[c] / 255) - lo) * k;", "out[c] = decode((a.rgb[c] + (b.rgb[c] - a.rgb[c]) * k) / 255);"]], "bias", 0.1],
    ["stars drawn at twice their light", [["byRow.get(y).push(x, k * s.rgb[0], k * s.rgb[1], k * s.rgb[2]);", "byRow.get(y).push(x, 2 * k * s.rgb[0], 2 * k * s.rgb[1], 2 * k * s.rgb[2]);"]], "off", 2],
    ["a twinkle that ignores its phase", [["const turn = bulb.rate * t + bulb.phase, x", "const turn = bulb.rate * t, x"]], "off", 2],
    ["a frame with no dither", [["(dither ? threshold(i + 5 * c, j + 3 * c) : 0.5)", "0.5"]], "bias", 0.05],
  ];
  for (const [name, transforms, by, over] of plants) {
    const lib = await loadMutated("shared/flows-optics.js", transforms);
    const got = judge(lib);
    ok(got[by] > over, `PLANTED WRONG BUILD FAILS: ${name} ${by === "off" ? `leaves the field by ${got.off.toFixed(1)} code values` : `shifts the mean of a band of rows by ${got.bias.toFixed(3)} of a code value`}`);
  }
}

console.log(`flows-optics: ${checks} assertions passed`);
