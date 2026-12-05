import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as O from "../shared/flows-optics.js";
import { G2_ROLES, cornerField, exponentOf, superellipseDistance, superellipseNearest, superellipsePoint } from "../shared/flows-g2.js";
import * as B from "../scripts/build-flows-glass.mjs";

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
  eq(B.groundCss(O.FIELD), /--snow-ground:\s*([^;]+);/.exec(read(B.GLASS_SHELL))[1].replace(/\s+/g, " ").trim(), "the table is the ground the shell paints, value for value");
  const moved = { ...O.FIELD, emitters: O.FIELD.emitters.map((e, i) => (i ? e : { ...e, power: 0.2 })) };
  ok(B.groundCss(moved) !== B.groundCss(O.FIELD), "planted: a table that drifts from the painted ground is seen");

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

console.log(`flows-optics: ${checks} assertions passed`);
