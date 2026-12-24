import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { chromium } from "playwright";
import { MARKET_INDICES, buildSnapshot } from "../shared/markets.js";
import { ideas } from "../scripts/build-site-lists.mjs";
import { measure, referenceKernel } from "./lib/cpu-budget.mjs";

const ROOT = new URL("../", import.meta.url).pathname, ORIGIN = "http://landing.test";
const FIELD = readFileSync(join(ROOT, "assets/js/site-field.js"), "utf8");
const HOME = readFileSync(join(ROOT, "assets/js/site-home.js"), "utf8");
const SHEET = readFileSync(join(ROOT, "assets/css/site-home.css"), "utf8");
const CLOCK = readFileSync(join(ROOT, "assets/js/market-clock.js"), "utf8");
const fieldTest = (src) => { const box = vm.createContext({}); vm.runInContext(src, box); return box.__FieldTest; };
const plant = (src, pairs, what) => pairs.reduce((out, [from, to]) => {
  assert.equal(out.split(from).length - 1, 1, `${what}: the planted change needs exactly one ${JSON.stringify(from)} in the source`);
  return out.replace(from, () => to);
}, src);

const MES = [[1.08, 1.02], [-0.62, 0.44], [1.5, -1.2], [-1.9, 1.6], [0, 0]];
if (process.argv.includes("--dump")) {
  const T = fieldTest(FIELD);
  process.stdout.write(JSON.stringify([T.DESK, T.PHONE].map((n) => { const c = T.cloud(n); return { n, weight: n * T.SHARE, mes: MES, xs: [...c.xs], ys: [...c.ys], zs: [...c.zs] }; })), () => process.exit(0));
  await new Promise(() => {});
}

let checks = 0, planted = 0;
const failed = [];
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const near = (a, b, e, msg) => ok(Math.abs(a - b) <= e, `${msg} (${a} against ${b})`);
const failsWith = async (run, what) => {
  let failed = null;
  try { await run(); } catch (err) { failed = err; }
  if (failed && process.env.LM_SHOW) console.log(`  planted: ${what}\n    caught by: ${failed.message.split("\n")[0].slice(0, 220)}`);
  ok(failed !== null && failed.code === "ERR_ASSERTION", `a planted wrong build fails its check: ${what}${failed && failed.code !== "ERR_ASSERTION" ? " (it broke for another reason: " + failed.message + ")" : ""}`);
  planted++;
};
const HALVES = [["pure", "cost", "live", "wrongFigures", "arrival", "rest", "still", "light", "keys", "touch", "words", "strip"], ["day", "fits", "rooms"]];
const half = /^--part=([12])\/2$/.exec(process.argv[2] || ""), mine = half ? HALVES[half[1] - 1] : HALVES.flat();
const only = (process.env.LM_ONLY || "").split(",").filter(Boolean), wanted = (name) => mine.includes(name) && (!only.length || only.includes(name));

const mulberry = (seed) => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const solveQR = (xs, ys, zs, ws = null) => {
  const n = xs.length, A = Array.from({ length: n }, (_, i) => { const w = ws ? Math.sqrt(ws[i]) : 1; return [w, w * xs[i], w * zs[i], w * ys[i]]; });
  for (let k = 0; k < 3; k++) {
    let norm = 0;
    for (let i = k; i < n; i++) norm += A[i][k] * A[i][k];
    norm = Math.sqrt(norm);
    const v = new Float64Array(n);
    for (let i = k; i < n; i++) v[i] = A[i][k];
    v[k] -= A[k][k] > 0 ? -norm : norm;
    let vv = 0;
    for (let i = k; i < n; i++) vv += v[i] * v[i];
    if (!(vv > 0)) continue;
    for (let j = k; j < 4; j++) {
      let dot = 0;
      for (let i = k; i < n; i++) dot += v[i] * A[i][j];
      for (let i = k; i < n; i++) A[i][j] -= 2 * dot / vv * v[i];
    }
  }
  const c = A[2][3] / A[2][2], b = (A[1][3] - A[1][2] * c) / A[1][1];
  return [(A[0][3] - A[0][1] * b - A[0][2] * c) / A[0][0], b, c];
};

async function pure() {
  const T = fieldTest(FIELD);
  ok(T && typeof T.fitPlane === "function" && Object.isFrozen(T), "where there is no document the script binds its pure functions as __FieldTest and does nothing else");
  eq(FIELD.split("__FieldTest").length - 1, 1, "the hook is bound once, in the branch that has no document");

  const cloud = (seed, n, shift) => {
    const rnd = mulberry(seed), xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = 200 + 1100 * rnd(), t = rnd() * Math.PI * 2;
      xs[i] = shift + r * Math.cos(t); zs[i] = r * Math.sin(t) - shift / 2;
      ys[i] = 12 + 0.11 * xs[i] - 0.07 * zs[i] + (rnd() - 0.5) * 180 + (rnd() < 0.1 ? (rnd() - 0.5) * 900 : 0);
    }
    return { xs, ys, zs, n };
  };
  const CLOUDS = [cloud(11, 1200, 0), cloud(12, 900, 800), cloud(13, 3, 0), cloud(14, 40, -2500), cloud(15, 2200, 300)];
  const fitsLikeQR = (fit) => {
    let worst = 0;
    for (const { xs, ys, zs, n } of CLOUDS) {
      const out = new Float64Array(3);
      assert.equal(fit(xs, ys, zs, n, out), true, `the fit solves a cloud of ${n} points`);
      const want = solveQR(xs, ys, zs);
      for (let k = 0; k < 3; k++) {
        const gap = Math.abs(out[k] - want[k]) / Math.max(1, Math.abs(want[k]));
        worst = Math.max(worst, gap);
        assert.ok(gap <= 1e-6, `coefficient ${k} of the plane over ${n} seeded points is ${out[k]}, and an independent Householder QR solve gives ${want[k]}`);
      }
    }
    return worst;
  };
  const worst = fitsLikeQR(T.fitPlane);
  checks += CLOUDS.length * 4;
  ok(worst <= 1e-6, `the fitted plane equals an independent least-squares solve (Householder QR of [1, x, z]) on ${CLOUDS.length} seeded clouds, worst relative gap ${worst.toExponential(2)}`);
  {
    const { xs, ys, zs, n } = CLOUDS[0], out = new Float64Array(3);
    T.fitPlane(xs, ys, zs, n, out);
    let e = 0, ex = 0, ez = 0, scale = 0;
    for (let i = 0; i < n; i++) { const r = ys[i] - out[0] - out[1] * xs[i] - out[2] * zs[i]; e += r; ex += r * xs[i]; ez += r * zs[i]; scale += Math.abs(r); }
    ok(Math.abs(e) < 1e-6 * scale && Math.abs(ex) < 1e-6 * scale * 1300 && Math.abs(ez) < 1e-6 * scale * 1300, "the residuals of the fit are orthogonal to the constant and to both regressors");
    const exact = new Float64Array(3), px = [0, 1, 0, 1, 2, -3], pz = [0, 0, 1, 1, 3, 5], py = px.map((x, i) => 3 + 0.25 * x - 0.5 * pz[i]);
    ok(T.fitPlane(px, py, pz, 6, exact) && Math.abs(exact[0] - 3) < 1e-12 && Math.abs(exact[1] - 0.25) < 1e-12 && Math.abs(exact[2] + 0.5) < 1e-12, "points that lie on y = 3 + 0.25x - 0.5z give that plane back");
    const kept = new Float64Array([7, 8, 9]);
    eq(T.fitPlane([1, 2], [1, 2], [3, 4], 2, kept), false, "two points do not fix a plane");
    eq(T.fitPlane([0, 1, 2, 3], [5, 1, 2, 8], [0, 2, 4, 6], 4, kept), false, "points on one line in the horizontal plane do not fix a plane");
    eq(Array.from(kept).join(","), "7,8,9", "a refused fit leaves the last plane untouched");
  }

  const owns = (html) => {
    const line = /<p class="truth__who">([\s\S]*?)<\/p>/.exec(html), said = line ? line[1].replace(/<[^>]*>/g, "") : "";
    assert.ok(/\bone of 1,401, all simulated but you\./.test(said), `the head of the page says that every observation but the reader's is simulated, in the line that counts them ("${said}")`);
    return said;
  };
  const PAGE = readFileSync(join(ROOT, "index.html"), "utf8");
  ok(owns(PAGE).split(/(?<=\.) /).every((q) => q.split(" ").length <= 14), "and says it in short sentences");
  await failsWith(() => owns(plant(PAGE, [[", all simulated but you. You count for", ", with the weight of"]], "observations that pass for data")), "observations that pass for data");

  const want = JSON.parse(readFileSync(new URL("fixtures-field.json", import.meta.url), "utf8")), maker = createHash("sha256").update(readFileSync(new URL("gen-home-fixtures.py", import.meta.url))).digest("hex");
  eq(want.provenance.generator_sha256, maker, "the reference was written by the generator as it stands");
  const digest = (v) => createHash("sha256").update(Array.from(v, (q) => q.toFixed(9)).join(",")).digest("hex");
  const likeStatsmodels = (t) => {
    let n = 0;
    const same = (a, b, what, e = 1e-9) => { n++; assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${what}: ${a} against statsmodels' ${b}`); };
    for (const c of want.cases) {
      const q = t.cloud(c.n), m = t.moments(q.xs, q.ys, q.zs, c.n, new Float64Array(10));
      assert.deepEqual([q.xs, q.ys, q.zs].map(digest), c.data, `the ${c.n} observations of the page are those the reference was computed from`);
      for (const w of [{ me: null, ...c.bare }, ...c.with]) {
        const own = Float64Array.from(m), b = new Float64Array(3), inv = new Float64Array(6), who = w.me ? `${c.n} observations and the reader at ${w.me}` : `${c.n} observations`;
        if (w.me) t.weigh(own, c.weight, w.me[0], w.me[1], 0);
        assert.equal(t.solve(own, b, inv), true, who);
        w.coef.forEach((v, k) => same(b[k], v, `${who}, coefficient ${k}`));
        const s = t.squares(own, b, 1);
        same(s.r2, w.r2, `${who}, R squared`); same(s.rss, w.rss, `${who}, the squared misses`, 1e-8); same(s.tss, w.tss, `${who}, the squares about the mean`, 1e-8);
        [[0, 0], [1.1, 0], [-1.6, 0.7]].forEach((at, k) => same(t.varAt(inv, ...at), w.lever[k], `${who}, the variance of the fit at ${at}`));
        assert.equal(t.squares(own, b, 0).r2, 1, `${who}: with no miss left R squared is one`);
      }
    }
    return n;
  };
  checks += likeStatsmodels(T);

  const falls = (t) => {
    for (let x = -t.EDGE_X; x <= t.EDGE_X + 1e-9; x += t.EDGE_X / 10) for (const r of [0, 0.5, 1]) {
      const d = t.delayOf(x, r);
      let last = Infinity;
      for (let a = 0; a <= t.ARRIVED; a += 0.02) { const h = t.dropAt(a, d); assert.ok(h <= last && h >= 0, `an observation only falls (${h} after ${last})`); last = h; }
      assert.equal(t.dropAt(t.ARRIVED, d), 0, `the observation at ${x.toFixed(2)} has landed by ${t.ARRIVED} s`);
    }
  };
  falls(T);
  const swings = (t) => {
    const closed = (s, w, z) => { const d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * s) * (Math.cos(d * s) + z / Math.sqrt(1 - z * z) * Math.sin(d * s)); };
    for (const [w, z] of [[8.4, 0.46], [11, 0.9]]) {
      let at = 0, v = 0, high = 0;
      for (let s = 0; s < 3; s += 1 / 60) { [at, v] = t.spring(at, v, 1, w, z, 1 / 60); high = Math.max(high, at); assert.ok(Math.abs(at - closed(s + 1 / 60, w, z)) < 0.02, `the spring follows the damped oscillator it stands for (${at} against ${closed(s + 1 / 60, w, z)} at ${s.toFixed(2)} s)`); }
      assert.ok(Math.abs(at - 1) < 1e-3, `and comes to rest on the fit (${at})`);
      if (z < 0.7) assert.ok(high > 1.05 && high < 1.35, `the sheet has weight: it leans past the fit and back (${high})`);
    }
  };
  swings(T);
  checks += 40;

  for (const [what, pairs, judge] of [
    ["a wrong cofactor in the normal equations", [["const c12 = sx * sz - n * sxz;", "const c12 = sx * sz + n * sxz;"]], (t) => fitsLikeQR(t.fitPlane)],
    ["the mean in place of the intercept", [["out[0] = (c00 * sy + c01 * sxy + c02 * szy) / det;", "out[0] = sy / n;"]], (t) => fitsLikeQR(t.fitPlane)],
    ["the cross product of the two regressors dropped", [["sxx += x * x; sxz += x * z; szz += z * z;", "sxx += x * x; szz += z * z;"]], (t) => fitsLikeQR(t.fitPlane)],
    ["the reader's weight left out of the count", [["m[0] += w; m[1] += w * x;", "m[0] += 1; m[1] += w * x;"]], likeStatsmodels],
    ["the reader's weight squared in the cross product", [["m[7] += w * x * y;", "m[7] += w * w * x * y;"]], likeStatsmodels],
    ["R squared about zero instead of the mean", [["const tss = m[9] - m[6] * m[6] / m[0]", "const tss = m[9]"]], likeStatsmodels],
    ["a variance without its covariance", [["2 * x * z * inv[4]", "0 * inv[4]"]], likeStatsmodels],
    ["observations still in the air when the arrival is over", [["const LAND = 0.62,", "const LAND = 1.4,"]], falls],
    ["a sheet with no weight", [["for (let i = 0; i < steps; i++) { v +=", "return [to, 0]; for (let i = 0; i < steps; i++) { v +="]], swings],
  ]) await failsWith(() => judge(fieldTest(plant(FIELD, pairs, what))), what);
}

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const NOW = Date.UTC(2026, 8, 29, 14, 0);
const snapshot = (bump = 0) => buildSnapshot(MARKET_INDICES.map((index, i) => {
  const changePct = (i % 3 - 1) * 0.37 + 0.05 + bump, price = 1000 * (i + 2) + 0.25 + bump * 100;
  return { key: index.key, label: index.label, city: index.city, currency: index.currency, price, changePct, prevClose: price / (1 + changePct / 100), asOf: NOW - 60000, asOfDay: "2026-09-29", prevDay: "2026-09-28", sessionEnd: null };
}), NOW);
const money = (v) => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

let browser = null;
async function open({ motion = "no-preference", size = [1280, 800], dpr = 1, touch = false, path = "", field = null, css = null, home = null, snaps = [snapshot()], clock = false, init = null, contrast = "no-preference", forced = "none", block = null } = {}) {
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, reducedMotion: motion, contrast, forcedColors: forced, hasTouch: touch, isMobile: touch });
  const page = await context.newPage(), errors = [], asked = [];
  let calls = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((calm) => { const real = window.requestAnimationFrame.bind(window); window.__asked = 0; window.requestAnimationFrame = (f) => { window.__asked++; return calm ? setTimeout(() => real(f), 300) : real(f); }; if (calm) window.cancelAnimationFrame = (id) => clearTimeout(id); }, /light=gl/.test(path));
  if (init) await page.addInitScript(init);
  if (clock) await page.clock.install({ time: NOW });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    asked.push(url.pathname);
    if (block && block.test(url.pathname)) return route.fulfill({ status: 404, body: "" });
    if (url.pathname === "/api/markets") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(snaps[Math.min(calls++, snaps.length - 1)]) });
    if (field !== null && url.pathname === "/assets/js/site-field.js") return route.fulfill({ status: 200, contentType: "text/javascript", body: field });
    if (home !== null && url.pathname === "/assets/js/site-home.js") return route.fulfill({ status: 200, contentType: "text/javascript", body: home });
    if (css !== null && url.pathname === "/assets/css/site-home.css") return route.fulfill({ status: 200, contentType: "text/css", body: css });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
    const file = join(ROOT, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: TYPES[file.slice(file.lastIndexOf("."))] || "application/octet-stream", body: readFileSync(file) });
  });
  await page.goto(`${ORIGIN}/${path}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  return { context, page, errors, asked, calls: () => calls, close: async () => { eq(errors.join(" | "), "", `no page error (${path || "/"}, ${size.join(" by ")}, ${motion})`); await context.close(); } };
}

const ready = (page) => page.waitForFunction(() => { const f = document.getElementById("field"); return f && f.field && f.dataset.light; }, null, { timeout: 60000 });
const until = (page, f, arg, ms = 15000) => page.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);
const ROOMS = /lab-sky|flows-door|light\.js|films\//;
const drive = (page, ...steps) => page.evaluate((list) => {
  const f = document.getElementById("field").field;
  let out = null;
  for (const [name, ...args] of list) out = f[name](...args) || out;
  return { state: f.state(), text: [...document.querySelectorAll("#truth b, #truthN, #truthW")].reduce((o, el) => ({ ...o, [el.id]: el.textContent }), {}), mode: document.getElementById("truth").dataset.mode };
}, steps);
const rowsOf = (page) => page.evaluate(() => { const r = document.getElementById("field").field.rows(); return { xs: [...r.xs], ys: [...r.ys], zs: [...r.zs], n: r.n, w: r.w, me: r.me, drawn: r.drawn }; });
const three = (v) => (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(3);

async function truthful(page, what) {
  const { state, text } = await drive(page, ["run", 4]), r = await rowsOf(page);
  const bare = solveQR(r.xs, r.ys, r.zs), full = solveQR([...r.xs, r.me[0]], [...r.ys, r.me[1]], [...r.zs, 0], [...r.xs.map(() => 1), r.w]);
  assert.ok(Math.abs(state.from - bare[1]) < 1e-8 && Math.abs(state.to - full[1]) < 1e-8, `${what}: the slope goes from ${state.from} to ${state.to}; an independent solve over the ${r.n} observations drawn, without and with the reader, says ${bare[1]} and ${full[1]}`);
  assert.ok(state.plane.every((v, k) => Math.abs(v - full[k]) < 1e-3), `${what}: the sheet drawn has come to rest on the fit (${state.plane.join(", ")} against ${full.join(", ")})`);
  assert.equal(text.truthFrom, three(bare[1]), `${what}: the line of figures says where the slope was`);
  assert.equal(text.truthTo, three(full[1]), `${what}: and where the reader moved it`);
  assert.equal(text.truthN, String(r.n + 1).replace(/\B(?=(\d{3})+$)/g, ","), `${what}: the reader is counted`);
  assert.equal(text.truthW, String(Math.round(r.w)), `${what}: and weighed`);
  return { state, full, bare };
}

async function live(kind) {
  const { page, close } = await open({ path: `?light=${kind}`, size: [1440, 900] });
  await ready(page);
  eq(await page.evaluate(() => document.getElementById("field").dataset.light), kind, `the page draws with ${kind}`);
  const seen = [];
  await drive(page, ["seek", 5]);
  for (const [at, what] of [[null, "at rest"], [[900, 700], "low on the right"], [[300, 760], "low on the left"], [[1300, 80], "high on the right"], [[720, 420], "in the middle"]]) {
    if (at) await drive(page, ["aim", ...at], ["run", 0.1]);
    const { state, full } = await truthful(page, `${kind}, ${what}`);
    seen.push(full[1]);
    if (at) ok(Math.abs(state.at[0] - at[0]) < 1.5 && Math.abs(state.at[1] - at[1]) < 1.5, `${kind}: the reader's light stands under the pointer (${state.at.map(Math.round)} against ${at})`);
  }
  checks += seen.length * 7;
  ok(Math.max(...seen) - Math.min(...seen) > 0.12, `${kind}: where the reader stands moves the slope (${seen.map((v) => v.toFixed(3)).join(", ")})`);

  const loose = await drive(page, ["run", 0.1]), held = await drive(page, ["hold", true], ["run", 1.6]), r = await rowsOf(page), f = held.state.fit;
  ok(loose.state.r2 < 0.9 && held.state.r2 === 1 && held.text.truthR === "1.000" && held.mode === "held", `${kind}: held, every observation falls on the plane, and the line says R squared 1.000`);
  near(r.drawn[1], f[0] + f[1] * r.drawn[0], 1e-6, `${kind}: the reader's light lies on it too`);
  ok(held.state.fit.every((v, k) => Math.abs(v - loose.state.fit[k]) < 1e-9), `${kind}: and the plane itself has not moved`);
  const freed = await drive(page, ["hold", false], ["run", 3]);
  ok(Math.abs(freed.state.r2 - loose.state.r2) < 1e-3 && freed.mode === "free", `${kind}: let go, they spring back (${freed.state.r2} against ${loose.state.r2})`);
  await close();
}

async function wrongFigures() {
  for (const [what, pairs] of [
    ["figures from the spring instead of the fit", [["S.r2 = sq.r2; S.from = F0[1]; S.to = F[1];", "S.r2 = sq.r2; S.from = F0[1]; S.to = D[1] * 0.98;"]]],
    ["the reader weighed twice in the plane", [["weigh(M1, W0 * S.pull,", "weigh(M1, 2 * W0 * S.pull,"]]],
    ["a sheet that never quite arrives", [["const [at, v] = spring(D[i], V[i], F[i], 8.4, 0.46, dt);", "const [at, v] = spring(D[i], V[i], F[i] * 0.99, 8.4, 0.46, dt);"]]],
  ]) {
    const { page, context } = await open({ path: "?light=2d", field: plant(FIELD, pairs, what) });
    await ready(page);
    await drive(page, ["seek", 5], ["aim", 1000, 200]);
    await failsWith(() => truthful(page, "planted"), what);
    await context.close();
  }
}

async function unhoured(page, what) {
  const [dot, line, hour] = await page.evaluate(() => [document.querySelector(".day__at").getClientRects().length, getComputedStyle(document.getElementById("dayRows"), "::before").display, document.getElementById("marketBoard").style.getPropertyValue("--now")]);
  assert.ok(hour === "" && !dot && line === "none", `${what}: the day marks an hour before its clock has one (${dot ? "the dot" : ""} ${line === "none" ? "" : "the line"} ${hour})`);
}

async function arrival() {
  const { page, close } = await open({ size: [1440, 900], init: () => {
    window.__shifts = []; window.__boxes = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__shifts.push(...(e.sources || []).map((s) => s.node && s.node.nodeType === 1 ? s.node.className || s.node.id : String(s.node && s.node.nodeName))); }).observe({ type: "layout-shift", buffered: true });
    const look = () => { const h = document.getElementById("youTitle"); if (h) { const r = h.getBoundingClientRect(), key = [r.left, r.top, r.width, r.height].map((v) => v.toFixed(1)).join(" ") + " " + getComputedStyle(h).opacity; if (!window.__boxes.includes(key)) window.__boxes.push(key); } if (performance.now() < 4000) setTimeout(look, 16); };
    look();
  } });
  await ready(page);
  await page.waitForTimeout(4200);
  const { shifts, boxes, title } = await page.evaluate(() => ({ shifts: window.__shifts, boxes: window.__boxes, title: getComputedStyle(document.getElementById("youTitle")).color }));
  eq(shifts.join(" ; "), "", "nothing on the first screen shifts while the page arrives");
  ok(boxes.length <= 2 && boxes.every((b) => b.endsWith(" 1")), `the headline is there from the first frame and never moves, but for the change of the font (${boxes.join(" | ")})`);
  ok(/^rgb\(/.test(title), `and its ink is opaque (${title})`);
  const { state } = await drive(page, ["state"]);
  ok(state.age > 1.6 || state.frames > 4, "the observations have fallen by then");
  await close();
  const early = { size: [1440, 900], path: "?light=2d", block: new RegExp(`${ROOMS.source}|market-clock`) }, dumb = await open(early);
  await unhoured(dumb.page, "a day whose clock has not spoken");
  checks++;
  await dumb.close();
  const what = "a mark that stands at midnight and then jumps to its hour";
  await wrongly({ ...early, css: plant(SHEET, [['.day:not([style*="--now"]) .day__at, .day:not([style*="--now"]) .day__rows::before { content: none; display: none; }', ""]], what) }, what, unhoured, { seek: null });
}

const spell = async (page, n, ms = 90000) => {
  const got = await page.evaluate(([n, ms]) => new Promise((done) => {
    const f = document.getElementById("field").field, had = f.state().frames;
    let given = 0;
    const end = () => { clearTimeout(limit); done({ given, drawn: f.state().frames - had }); }, limit = setTimeout(end, ms);
    const step = () => { given++; if (given < n) requestAnimationFrame(step); else end(); };
    requestAnimationFrame(step);
  }), [n, ms]);
  if (got.given < n) throw new Error(`the browser gave the page ${got.given} of ${n} frames in ${ms} ms`);
  return got.drawn;
};
const quiet = (page, n = 24) => spell(page, n);
const moves = async (page) => { let drawn = 0; for (let i = 0; i < 10 && drawn < 3; i++) drawn += await spell(page, 12); return drawn >= 3; };

const wrongly = async (o, what, judge, { seek = 5, wait = 0 } = {}) => {
  const wrong = await open(o);
  try {
    if (seek !== null || wait) await ready(wrong.page);
    if (seek !== null) await drive(wrong.page, ["seek", seek]);
    await wrong.page.waitForTimeout(wait);
    await failsWith(() => judge(wrong.page, what), what);
  } finally { await wrong.context.close(); }
};
async function underFilm(page) {
  assert.ok(await moves(page), "the field stands still before the film");
  await page.evaluate(() => { const d = document.createElement("dialog"); d.className = "fm"; document.body.append(d); d.showModal(); });
  await page.waitForTimeout(200);
  await spell(page, 12);
  const drawn = await quiet(page);
  assert.equal(drawn, 0, `under an open film the field draws ${drawn} pictures in 24 frames`);
  await page.evaluate(() => { const d = document.querySelector("dialog.fm"); d.close(); d.remove(); });
  assert.ok(await moves(page), "the field does not wake when the film is closed");
}
async function rest() {
  const { page, close } = await open({ path: "?light=2d", size: [1280, 800], block: ROOMS });
  await ready(page);
  await page.waitForTimeout(1500);
  ok(await moves(page), "the field breathes while it is on the screen");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.waitForTimeout(200);
  eq(await quiet(page), 0, "nothing is drawn while the tab is hidden");
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); });
  ok(await moves(page), "drawing resumes when the tab is shown again");
  await page.evaluate(() => document.getElementById("roomFlows").scrollIntoView({ behavior: "instant" }));
  await page.waitForTimeout(500);
  eq(await quiet(page), 0, "nothing is drawn while the field is off the screen");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(300);
  ok(await moves(page), "drawing resumes when the field is back on the screen");
  await underFilm(page);
  checks += 2;
  await close();
  for (const [what, pairs] of [
    ["a field that draws on under an open film", [[' && !document.querySelector("dialog.fm[open]")', ""]]],
  ]) await wrongly({ path: "?light=2d", size: [1280, 800], block: ROOMS, field: plant(FIELD, pairs, what) }, what, underFilm, { seek: null, wait: 2500 });
}

async function still(kind) {
  const { page, close } = await open({ motion: "reduce", path: `?light=${kind}`, size: [1280, 800] });
  await ready(page);
  await page.waitForTimeout(1200);
  const asked = await page.evaluate(() => window.__asked), before = (await drive(page, ["state"])).state;
  await page.waitForTimeout(1500);
  const later = (await drive(page, ["state"])).state;
  eq(await page.evaluate(() => window.__asked), asked, `${kind}: under reduced motion no animation frame is asked for after the first second`);
  eq(later.frames, before.frames, `${kind}: the picture stands`);
  ok(before.age >= 1.6 && before.spread === 1, `${kind}: and it is the finished one: every observation has landed`);
  await truthful(page, `${kind}, reduced motion`);
  checks += 7;
  const seen = (await drive(page, ["state"])).state.frames;
  await page.mouse.move(400, 700);
  await until(page, (n) => document.getElementById("field").field.state().frames > n, seen);
  await page.waitForTimeout(150);
  const moved = (await drive(page, ["state"])).state, text = await page.textContent("#truthTo");
  ok(Math.abs(moved.to - before.to) > 0.03 && text === three(moved.to), `${kind}: the pointer still moves the figures (${three(before.to)} becomes ${text})`);
  ok(moved.plane.every((v, k) => v === moved.fit[k]), `${kind}: and the sheet is simply there, with no swing`);
  const at = moved.frames;
  await page.evaluate(() => scrollTo({ top: 200, behavior: "instant" }));
  await page.waitForTimeout(500);
  eq((await drive(page, ["state"])).state.frames, at, `${kind}: a scroll draws nothing`);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.setViewportSize({ width: 900, height: 700 });
  await until(page, (n) => { const s = document.getElementById("field").field.state(); return s.size[0] === document.documentElement.offsetWidth && s.size[0] < 960 && s.frames > n; }, at);
  await page.waitForTimeout(500);
  const sized = (await drive(page, ["state"])).state;
  ok(sized.size[0] === (await page.evaluate(() => document.documentElement.offsetWidth)) && sized.frames > at && sized.frames <= at + 3, `${kind}: a new window size draws the picture again, once or twice (${sized.frames - at})`);
  await close();
}

async function light() {
  for (const [what, kind, init, block] of [
    ["a card that cannot compile the light", "2d", () => { const real = WebGL2RenderingContext.prototype.getShaderParameter; WebGL2RenderingContext.prototype.getShaderParameter = function (s, p) { return p === this.COMPILE_STATUS ? false : real.call(this, s, p); }; }],
    ["a browser without WebGL2", "2d", () => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return k === "webgl2" ? null : real.call(this, k, ...a); }; }],
  ]) {
    const { page, close } = await open({ init, path: "?light=gl" });
    await ready(page);
    eq(await page.evaluate(() => document.getElementById("field").dataset.light), kind, `${what} gets the brush`);
    await drive(page, ["seek", 5]);
    await truthful(page, what);
    const lit = await page.evaluate(() => { const c = document.getElementById("field"), d = c.getContext("2d").getImageData(0, 0, c.width, Math.round(c.height * 0.8)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 2] > 60) n++; return n; });
    ok(lit > 4000, `${what}: and the picture is on the canvas (${lit} lit pixels)`);
    checks += 7;
    await close();
  }
  const { page, close } = await open({ path: "?light=gl", size: [640, 480], block: ROOMS });
  await ready(page);
  ok(await moves(page), "the card draws");
  await page.evaluate(() => { window.__lose = document.getElementById("field").getContext("webgl2").getExtension("WEBGL_lose_context"); window.__lose.loseContext(); });
  await page.waitForTimeout(300);
  eq(await quiet(page, 4), 0, "a lost card draws nothing");
  await page.evaluate(() => window.__lose.restoreContext());
  ok(await moves(page), "a card that comes back draws again");
  await close();
  const handles = async (page, what) => {
    const seen = await page.evaluate(() => { const el = document.getElementById("youGrip"); el.focus(); return [el.getClientRects().length, document.activeElement === el]; });
    assert.ok(!seen[0] && !seen[1], `${what}: a handle is left for a picture that is not there (${seen})`);
  };
  const none = () => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return this.id === "field" ? null : real.call(this, k, ...a); }; };
  for (const [what, mode] of [["with more contrast", { contrast: "more" }], ["with forced colours", { forced: "active" }], ["with no canvas at all", { init: none }]]) {
    const plain = await open(mode), seen = await plain.page.evaluate(() => ({ field: getComputedStyle(document.getElementById("field")).display, truth: document.getElementById("truth").hidden, title: document.getElementById("youTitle").textContent, rows: document.querySelectorAll("#dayRows .market").length }));
    ok((mode.init || (seen.field === "none" && seen.truth)) && seen.title.includes("Trust") && seen.rows === 8, `${what} the page is whole without the light (${JSON.stringify(seen)})`);
    await handles(plain.page, what);
    checks++;
    await plain.close();
  }
  for (const [what, mode, from, to] of [
    ["a handle left when more contrast takes the picture away", { contrast: "more" }, "cv.hidden = true; without(); return;", "cv.hidden = true; return;"],
    ["a handle left where nothing can draw", { init: none }, "if (!S.light) { without(); return; }", "if (!S.light) return;"],
  ]) await wrongly({ ...mode, field: plant(FIELD, [[from, to]], what) }, what, handles, { seek: null });
}

async function voice(page) {
  const said = [], hear = async (what) => {
    await drive(page, ["run", 2]);
    const same = await until(page, () => { const t = (id) => document.getElementById(id).textContent; return (document.getElementById("youGrip").getAttribute("aria-valuetext") || "").endsWith(`from ${t("truthFrom")} to ${t("truthTo")}.`); }, null, 3000);
    const [spoken, printed] = await page.evaluate(() => [document.getElementById("youGrip").getAttribute("aria-valuetext"), document.getElementById("truthTo").textContent]);
    assert.ok(same, `${what} the page prints ${printed} and the handle says "${spoken}"`);
    said.push(printed);
  };
  await hear("at rest");
  await page.mouse.move(980, 690);
  await hear("with the pointer low on the right");
  await page.mouse.move(300, 120);
  await hear("with the pointer high on the left");
  await page.focus("#youGrip");
  await hear("with the focus on the handle");
  for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
  await hear("after six steps to the right");
  await page.keyboard.press("Shift+ArrowUp");
  await hear("after one long step up");
  assert.ok(new Set(said).size >= 5, `the reader's place has moved the slope each time (${said.join(", ")})`);
  return said.length;
}

async function keys() {
  const { page, close } = await open({ path: "?light=2d" });
  await ready(page);
  await drive(page, ["seek", 5]);
  const hidden = await page.evaluate(() => document.getElementById("field").getAttribute("aria-hidden"));
  eq(hidden, "true", "the canvas is no thing to read");
  await page.focus("#youGrip");
  const me = (await drive(page, ["state"])).state.me;
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Shift+ArrowDown");
  const { state, text } = await drive(page, ["run", 3]);
  ok(Math.abs(state.me[0] - me[0] + 0.4) < 1e-6 && Math.abs(state.me[1] - me[1] + 0.4) < 1e-6, `the arrow keys move the reader's light, Shift four times as far (${state.me} from ${me})`);
  await page.waitForTimeout(150);
  const said = await page.getAttribute("#youGrip", "aria-valuetext"), role = await page.getAttribute("#youGrip", "role");
  ok(role === "slider" && said.includes(text.truthFrom) && /to \u2212?\d\.\d{3}\.$/.test(said), `and a screen reader hears the figures (${said})`);
  await page.keyboard.down("Space");
  await page.waitForTimeout(150);
  ok((await drive(page, ["run", 1.6])).state.r2 === 1 && (await until(page, () => /lies on the plane/.test(document.getElementById("youGrip").getAttribute("aria-valuetext")), null, 3000)), "the space bar holds");
  await page.keyboard.up("Space");
  ok(!(await drive(page, ["run", 0.1])).state.held, "and lets go");
  await close();
  const other = await open({ path: "?light=2d", size: [1440, 900], block: ROOMS });
  await ready(other.page);
  await drive(other.page, ["seek", 5]);
  checks += await voice(other.page);
  await other.close();
  for (const [what, pairs] of [
    ["a handle that says the slope of the place before", [["if (say.grip && !voice && heard !== mode + to)", "if (say.grip && !voice && !heard)"]]],
    ["a handle that only hears the arrow keys", [["if (say.grip && !voice && heard !== mode + to)", "if (say.grip && !voice && (!heard || S.keyed) && heard !== mode + to)"]]],
  ]) await wrongly({ path: "?light=2d", size: [1440, 900], block: ROOMS, field: plant(FIELD, pairs, what) }, what, voice);
}

const fingers = async (page) => {
  const cdp = await page.context().newCDPSession(page), send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  return { send, swipe: async (from, to, n = 10) => { await send("touchStart", ...from); for (let i = 1; i <= n; i++) { await send("touchMove", from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n); await page.waitForTimeout(16); } } };
};
async function flicks() {
  const { page, context } = await open({ path: "?light=2d", size: [390, 844], touch: true, block: ROOMS, init: () => {
    window.__taps = 0; window.__marks = [];
    for (const t of ["touchstart", "touchend"]) addEventListener(t, (e) => window.__marks.push([t, e.timeStamp]), { capture: true, passive: true });
    addEventListener("click", (e) => { if (e.target.closest && e.target.closest("#playSite")) { window.__taps++; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  } });
  await ready(page);
  await drive(page, ["seek", 5], ["free"]);
  const { send, swipe } = await fingers(page), b = await page.evaluate(() => { const r = document.getElementById("playSite").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  let sent = 0, slow = 0;
  const gone = () => page.evaluate((n) => n - window.__taps, sent);
  for (let k = 0; k < 24; k++) {
    if (sent === 12 || (sent === 6 && !(await gone())) || (await gone()) > 1) break;
    const wait = [60, 100, 160, 100, 60, 160][k % 6];
    const had = await page.evaluate(() => { window.__marks.length = 0; return window.__taps; });
    await swipe(sent % 2 ? [300, 560] : [80, 560], sent % 2 ? [70, 566] : [310, 554], 5);
    await send("touchEnd");
    await page.waitForTimeout(wait);
    await send("touchStart", ...b);
    await page.waitForTimeout(24);
    await send("touchEnd");
    await page.waitForTimeout(700);
    const [down, up] = (await page.evaluate(() => window.__marks)).slice(-2), long = down && up && up[1] - down[1] > 300;
    if (long) { slow++; await page.evaluate((n) => { window.__taps = n; }, had); continue; }
    sent++;
  }
  const lost = await gone();
  await context.close();
  ok(sent >= 6 && lost <= (sent === 12 ? 1 : 0), `a tap on Play 60 to 160 ms after a quick drag counts: ${lost} of ${sent} were lost, and only one of twelve may be the browser's own (${slow} touches of this machine lasted over 300 ms and were not taps)`);
}
async function touch() {
  const { page, close } = await open({ path: "?light=2d", size: [390, 844], touch: true, init: () => { window.__stopped = []; for (const t of ["touchstart", "touchmove"]) addEventListener(t, (e) => { if (e.defaultPrevented) window.__stopped.push(t); }); } });
  await ready(page);
  await page.waitForTimeout(400);
  const { send, swipe } = await fingers(page);
  eq(await page.evaluate(() => getComputedStyle(document.getElementById("field")).touchAction), "pan-y", "the canvas leaves vertical swipes to the page");
  await drive(page, ["seek", 5], ["free"]);
  const me = async () => (await drive(page, ["state"])).state.me, start = await me();
  await swipe([120, 520], [300, 524]);
  await until(page, (x) => document.getElementById("field").field.state().me[0] > x + 0.5, start[0]);
  const after = await me(), y = await page.evaluate(() => scrollY);
  await send("touchEnd");
  ok(after[0] > start[0] + 0.5 && y === 0, `a finger drawn sideways carries the reader's light and the page stays (${start[0].toFixed(2)} to ${after[0].toFixed(2)}, scrolled ${y})`);
  await page.waitForTimeout(300);
  const parked = await me();
  await swipe([200, 600], [203, 260]);
  await send("touchEnd");
  await until(page, () => scrollY > 150);
  await page.waitForTimeout(400);
  const kept = await me(), far = await page.evaluate(() => scrollY);
  ok(far > 150 && Math.hypot(kept[0] - parked[0], kept[1] - parked[1]) < 0.02, `a finger drawn upwards scrolls the page and leaves the light where it is (scrolled ${Math.round(far)})`);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(300);
  await send("touchStart", 200, 560);
  ok(await until(page, () => document.getElementById("field").field.state().held), "a finger that rests holds");
  await send("touchEnd");
  ok(await until(page, () => !document.getElementById("field").field.state().held), "and lets go when it lifts");
  eq((await page.evaluate(() => window.__stopped)).join(), "", "no touch is taken from the page");
  await close();
  await flicks();
}

const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const WORDS = [["#youTitle span", 1], [".hero__lede", 1], [".hero__act .btn--quiet", 1], [".truth__who", 1], [".truth__free", 1], [".truth__hint", 1], [".day__say", 1], [".day__zone", 0], [".disclaimer__summary", 1]];
async function legible(page, what, list = WORDS) {
  const spots = await page.evaluate((words) => {
    const out = [], c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true });
    const ink = (el) => { g.clearRect(0, 0, 1, 1); g.fillStyle = getComputedStyle(el).color; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; };
    for (const [sel, must] of words) for (const el of document.querySelectorAll(sel)) {
      let shown = 1;
      for (let n = el; n; n = n.parentElement) shown *= Number(getComputedStyle(n).opacity);
      if (!el.getClientRects().length || getComputedStyle(el).visibility === "hidden" || shown < 0.05) { if (must && !/truth/.test(sel)) out.push({ sel, missing: true }); continue; }
      const r = document.createRange(); r.selectNodeContents(el);
      let mine = ink(el);
      for (const b of el.querySelectorAll("b, span")) { const q = ink(b); if (q[0] + q[1] + q[2] < mine[0] + mine[1] + mine[2]) mine = q; }
      out.push({ sel, ink: mine, rects: [...r.getClientRects()].filter((q) => q.width > 2 && q.height > 2).map((q) => [q.left, q.top, q.width, q.height]) });
    }
    const s = document.createElement("style");
    s.id = "lmInk"; s.textContent = ".you, .you * { transition: none !important; } .you :is(h1, p, b, span, a, summary, li) { color: transparent !important; } .you a::after { opacity: 0 !important; } .btn--big { visibility: hidden !important; } .day__line { opacity: 0 !important; }";
    document.head.append(s);
    return out;
  }, list);
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  await page.evaluate(() => document.getElementById("lmInk").remove());
  const read = await page.evaluate(async ({ png, spots }) => {
    const img = new Image();
    await new Promise((done) => { img.onload = done; img.src = "data:image/png;base64," + png; });
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), k = img.width / innerWidth;
    c.width = img.width; c.height = img.height; g.drawImage(img, 0, 0);
    return spots.map((s) => {
      let best = [0, 0, 0], sum = -1;
      for (const [x, y, w, h] of s.rects || []) {
        const X = Math.max(0, Math.floor(x * k)), Y = Math.max(0, Math.floor(y * k)), W = Math.min(c.width - X, Math.ceil(w * k)), H = Math.min(c.height - Y, Math.ceil(h * k));
        if (W < 1 || H < 1) continue;
        const d = g.getImageData(X, Y, W, H).data;
        for (let i = 0; i < d.length; i += 4) { const v = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; if (v > sum) { sum = v; best = [d[i], d[i + 1], d[i + 2]]; } }
      }
      return { ...s, rects: undefined, ground: best };
    });
  }, { png, spots });
  let worst = [99, ""];
  const faults = [];
  for (const s of read) {
    if (s.missing) { faults.push(`${s.sel} is not on the screen`); continue; }
    if (s.ink[3] !== 255) faults.push(`${s.sel} is not written in an opaque ink`);
    const ratio = (lum(s.ink) + 0.05) / (lum(s.ground) + 0.05);
    if (ratio < worst[0]) worst = [ratio, s.sel];
    if (ratio < 4.5) faults.push(`${s.sel} reads at ${ratio.toFixed(2)}:1 against the brightest pixel under it (${s.ground})`);
  }
  assert.ok(!faults.length, `${what}: ${[...new Set(faults)].join("; ")}`);
  checks += read.length;
  return worst;
}

const CALM = (page) => page.addStyleTag({ content: ".you, .you *, .you *::before, .you *::after { transition: none !important; }" });
async function words() {
  let least = [99, "", ""];
  for (const kind of ["gl", "2d"]) for (const [size, touchy] of [[[1440, 900], false], [[390, 844], true], [[2560, 1440], false]]) {
    const { page, close } = await open({ path: `?light=${kind}`, size, touch: touchy });
    await ready(page);
    await CALM(page);
    await drive(page, ["seek", 5]);
    await page.waitForTimeout(700);
    const spots = await page.evaluate(() => ["#youTitle", ".hero__lede", ".truth__free", ".day__say"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width * 0.4, r.top + r.height * 0.5]; }));
    for (const at of [null, ...spots]) {
      await drive(page, ["aim", ...(at || [null])], ["run", 1.2]);
      const [r, sel] = await legible(page, `${kind} at ${size.join(" by ")}, the light ${at ? "at " + at.map(Math.round) : "at rest"}`);
      if (r < least[0]) least = [r, sel, `${kind} ${size[0]}`];
    }
    await close();
  }
  console.log(`  words over the light: the least contrast is ${least[0].toFixed(2)}:1, ${least[1]}, ${least[2]}`);
  for (const [kind, what, pairs] of [
    ["gl", "no limit behind the words, on the card", [["if (uK[i] <= 0.0) continue;", "continue;"]]],
    ["2d", "no limit behind the words, with the brush", [["for (const z of S.zones) veil(", "for (const z of []) veil("]]],
  ]) {
    const { page, context } = await open({ path: `?light=${kind}`, size: [1440, 900], field: plant(FIELD, pairs, what) });
    await ready(page);
    await CALM(page);
    await drive(page, ["seek", 5], ["aim", 300, 200], ["run", 1.2]);
    await page.waitForTimeout(700);
    await failsWith(() => legible(page, "planted"), what);
    await context.close();
  }
}

const DAYWORDS = [["#youTitle span", 0], [".hero__lede", 1], [".hero__act .btn--quiet", 1], [".day__say", 1], [".day__zone", 0], [".disclaimer__summary", 1], [".day__marks span", 1], [".market__city", 1], [".market__status", 1], [".tk__price", 1]];
const gather = () => {
  const faults = [];
  return { run: async (f) => { try { await f(); } catch (err) { if (err.code !== "ERR_ASSERTION") throw err; faults.push(err.message.split("\n")[0]); } }, end: () => assert.ok(!faults.length, faults.join(" | ")) };
};
const clockOf = (src) => { const box = vm.createContext({ Intl, Date, Math, Map, Set }); vm.runInContext(src, box); return box.__MarketClockTest; };
const saidAt = (T, now) => T.sentence(T.MARKETS.map((m) => ({ m, next: T.nextSession(m, now) })), now);
const HELD = JSON.parse(readFileSync(new URL("fixtures-market-days.json", import.meta.url), "utf8"));
const HOUSES = Object.entries(HELD.markets).map(([city, m]) => ({ city, known: Date.parse(m.known + "T00:00:00Z") + 864e5, list: m.sessions.map(([, a, b]) => [a * 1000, b * 1000]) }));
const span = (ms) => { const t = Math.max(1, Math.round(ms / 60000)); return [Math.floor(t / 60) && `${Math.floor(t / 60)} h`, t % 60 && `${t % 60} min`].filter(Boolean).join(" "); };
function truly(now) {
  const all = HOUSES.map(({ city, list }) => { const [a, b] = list.find((q) => now < q[1]); return { city, a, b, open: a <= now }; }), open = all.filter((q) => q.open), shut = all.filter((q) => !q.open);
  const ends = open.reduce((x, q) => (x && x.b <= q.b ? x : q), null), starts = shut.reduce((x, q) => (x && x.a <= q.a ? x : q), null), there = starts && new Date(starts.a + 108e5).toISOString();
  return [
    !open.length ? "Every market is closed." : open.length === 1 ? `Only ${open[0].city} is open.` : `${open.length} of ${all.length} markets are open.`,
    ends && (!starts || ends.b < starts.a) ? `${open.length === 1 ? "It" : ends.city} closes in ${span(ends.b - now)}.` : starts.a - now > 72e6 ? `${starts.city} opens ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(starts.a + 108e5).getUTCDay()]} at ${there.slice(11, 16)}.` : `${starts.city} opens in ${span(starts.a - now)}.`,
  ];
}
function keepsDays(src) {
  const T = clockOf(src), from = Date.UTC(2026, 11, 22);
  let asked = 0;
  for (const { city, list } of HOUSES) {
    const m = T.MARKETS.find((q) => q.city === city);
    for (let i = 1; i < list.length; i++) for (const now of [list[i - 1][1], (list[i - 1][1] + list[i][0]) / 2, list[i][0] - 1000, list[i][0], list[i][1] - 1000]) {
      if (now < from) continue;
      const got = T.nextSession(m, now);
      asked++;
      assert.ok(got && got.openMs === list[i][0] && got.closeMs === list[i][1] && got.isOpen === now >= list[i][0], `${city} at ${new Date(now).toISOString()}: the page says ${got && [got.openMs, got.closeMs].map((v) => new Date(v).toISOString()).join(" to ")}, the exchange ${list[i].map((v) => new Date(v).toISOString()).join(" to ")}`);
    }
  }
  const sure = Math.min(...HOUSES.map((q) => q.known));
  for (let now = from + 20000; now < sure - 6 * 864e5; now += 11 * 60000) { asked++; assert.deepEqual([...saidAt(T, now)], truly(now), `what the day's line says at ${new Date(now).toISOString()}`); }
  for (const now of [sure + 40 * 36e5, sure + 5 * 864e5]) { asked++; assert.match(saidAt(T, now).join(" "), /^By the clock, .* open\. $/, `past the last day the page knows, it says so (${new Date(now).toISOString()})`); }
  return asked;
}
async function closedDays() {
  eq(HELD.provenance.generator_sha256, createHash("sha256").update(readFileSync(new URL("gen-market-days.py", import.meta.url))).digest("hex"), "the market days were written by the generator as it stands");
  const asked = keepsDays(CLOCK);
  ok(asked > 9000, `every opening and closing until the end of 2027, and the day's line every eleven minutes, holidays and half days included (${asked} questions)`);
  const [eve, christmas] = [Date.UTC(2026, 11, 24, 18, 30), Date.UTC(2026, 11, 25, 16, 0)].map((at) => saidAt(clockOf(CLOCK), at).join(" "));
  ok(eve === "Every market is closed. Tokyo opens in 5 h 30 min." && christmas === "Every market is closed. Tokyo opens Monday at 03:00.", `on Christmas Eve New York has shut early and on Christmas Day all eight are shut (${eve} ${christmas})`);
  for (const [what, pairs] of [
    ["a clock without holidays", [["|| shut.includes(day)) return null;", ") return null;"]]],
    ["a half day taken for a whole one", [["half.includes(day) ? till : m.close", "m.close"]]],
    ["a clock that looks only a week ahead", [["for (let i = 0; i < 14; i++)", "for (let i = 0; i < 8; i++)"]]],
    ["one holiday missing", [["261225 261228 270101 270326", "261225 270101 270326"]]],
    ["a clock that is sure of days nobody has stated", [["sure: day <= known", "sure: true"]]],
  ]) await failsWith(() => keepsDays(plant(CLOCK, pairs, what)), what);
}
function spoken(src) {
  const T = clockOf(src), first = new Set(), second = new Set();
  for (const from of [[2026, 11, 22], [2026, 11, 24], [2026, 11, 26], [2026, 11, 31], [2027, 0, 1], [2027, 0, 9], [2027, 1, 5], [2027, 2, 2], [2027, 2, 6], [2026, 6, 7]].map((d) => Date.UTC(...d))) for (let i = 0; i < 1440; i++) {
    const now = from + i * 60000 + 20000, [a, b] = saidAt(T, now);
    first.add(a); second.add(b);
  }
  return [[...first], [...second]];
}
async function unfolded(said, sizes) {
  const faults = [];
  for (const size of sizes) {
    const { page, close } = await open({ size, touch: true, field: "" });
    await page.waitForSelector("#dayLine i", { state: "attached" });
    faults.push(...await page.evaluate(({ said, size }) => {
      const both = [document.getElementById("daySaid"), document.getElementById("dayThen")], out = [], line = document.getElementById("dayLine").getBoundingClientRect(), long = ["", ""];
      both.forEach((el, k) => {
        if (getComputedStyle(el).display === "none") return;
        let most = 0;
        for (const text of said[k]) {
          el.textContent = text;
          const r = document.createRange(); r.selectNodeContents(el);
          const q = r.getBoundingClientRect(), rows = new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size;
          if (rows > 1) out.push(`"${text}" folds at ${size[0]} px`);
          if (q.width > most) { most = q.width; long[k] = text; }
        }
      });
      both.forEach((el, k) => { el.textContent = long[k]; });
      const r = document.createRange(); r.selectNodeContents(both[0].parentElement);
      const words = r.getBoundingClientRect(), door = document.querySelector(".disclaimer__summary").getBoundingClientRect();
      if (words.bottom > line.top + 1) out.push(`the day's words reach ${(words.bottom - line.top).toFixed(1)} px into its line at ${size[0]} px`);
      if (words.right > door.left) out.push(`the day's words reach the disclaimer at ${size[0]} px`);
      return out.slice(0, 3);
    }, { said, size }));
    await close();
  }
  assert.ok(!faults.length, faults.join("; "));
}
const FULL = buildSnapshot(MARKET_INDICES.map((index) => ({ key: index.key, label: index.label, city: index.city, currency: index.currency, price: 88888.88, changePct: -10.88, prevClose: 99999.99, asOf: Date.UTC(2026, 11, 18, 18, 0), asOfDay: "2026-12-18", prevDay: "2026-12-17", sessionEnd: Date.UTC(2026, 11, 18, 18, 0) })), Date.UTC(2026, 11, 21, 0, 10));
async function besides(css, widths) {
  const faults = [];
  for (const w of widths) {
    const { page, close } = await open({ size: [w, 800], field: "", css, snaps: [FULL], init: "Date.now = () => " + Date.UTC(2026, 11, 21, 0, 10) + ";" });
    await page.waitForSelector("#dayRows .tk__price", { state: "attached" });
    faults.push(...await page.evaluate(({ from, w }) => {
      const real = Date.now, W = document.documentElement.offsetWidth, least = new Map();
      for (let h = 0; h < 168; h++) {
        Date.now = () => from + h * 3600000 + (h % 7) * 480000;
        document.dispatchEvent(new Event("visibilitychange"));
        for (const el of document.querySelectorAll(".market__text")) {
          const r = el.getBoundingClientRect(), room = Math.min(r.left, W - r.right), city = el.querySelector(".market__city").textContent;
          if (!least.has(city) || room < least.get(city)[0]) least.set(city, [room, el.innerText.replace(/\s+/g, " ")]);
        }
      }
      Date.now = real;
      return [...least.values()].filter(([room]) => room < 8).map(([room, text]) => `"${text}" stands ${room.toFixed(1)} px from the edge of a window of ${w}`);
    }, { from: Date.UTC(2026, 11, 21, 0, 10), w }));
    await close();
  }
  assert.ok(!faults.length, faults.join("; "));
}
async function says() {
  await besides(null, [1200, 1280, 1360, 1440]);
  checks += 4;
  await failsWith(() => besides(plant(SHEET, [["(min-width: 1200px) and (max-width: 1359.98px)", "(min-width: 1200px) and (max-width: 1200.98px)"]], "words that leave a window of 1,240"), [1240]), "words that leave a window of 1,240 when Istanbul is shut");
  const said = spoken(CLOCK);
  ok(said[0].length >= 5 && said[1].length > 700 && said.flat().every((s) => s.split(" ").length <= 8), `every minute of ten days has its sentence (${said[0].length} and ${said[1].length} of them)`);
  await unfolded(said, [[320, 568], [360, 740], [375, 812], [390, 844]]);
  checks += 4;
  await failsWith(() => unfolded(spoken(plant(CLOCK, [['"Only " + names[0] + " is open."', 'names[0] + " is open for another " + spell(last.next.closeMs - now) + "."']], "a sentence too long for a phone")), [[390, 844]]), "a sentence too long for a phone");
}
async function day() {
  await says();
  let least = [99, ""];
  const all = gather();
  for (const [kind, size, touchy] of [["2d", [1440, 900], false], ["gl", [1440, 900], false], ["2d", [2560, 1440], false], ["2d", [1024, 768], false], ["2d", [390, 844], true], ["gl", [390, 844], true]]) {
    const { page, close } = await open({ path: `?light=${kind}`, size, touch: touchy });
    await ready(page);
    await CALM(page);
    await drive(page, ["seek", 5]);
    const to = (k) => page.evaluate((f) => { const m = document.getElementById("you"), p = m.querySelector(".you__pin"); scrollTo({ top: m.offsetTop + m.offsetHeight - p.offsetHeight + f * p.offsetHeight, behavior: "instant" }); }, k);
    const low = touchy ? 1 : 0.6, what = `the day at ${size.join(" by ")}, ${kind}`, folded = (v) => until(page, (f) => document.getElementById("field").field.state().fold > f - 0.005, v, 40000);
    await to(0);
    await folded(low);
    const { state } = await drive(page, ["run", 3]);
    await all.run(() => ok(Math.abs(state.dip - low) < 0.01 && Math.abs(state.spread - (touchy ? 0 : 1)) < 0.02, `${what}: ${touchy ? "on a phone the sheet has folded into the day's line" : "the sheet rests low over the day's line, its observations still in the air"} (${state.dip.toFixed(2)}, ${state.spread.toFixed(2)})`));
    await all.run(async () => { const [r, sel] = await legible(page, what, DAYWORDS); if (r < least[0]) least = [r, sel]; });
    if (!touchy) {
      await to(0.62);
      await folded(1);
      const gone = (await drive(page, ["run", 3])).state;
      await all.run(() => ok(gone.dip > 0.98 && gone.spread < 0.05, `${what}: it has folded into the line when the scene leaves (${gone.dip.toFixed(2)}, ${gone.spread.toFixed(2)})`));
    }
    await close();
  }
  console.log(`  words over the folded light: the least contrast is ${least[0].toFixed(2)}:1, ${least[1]}`);
  all.end();
}

async function strip() {
  for (const motion of ["no-preference", "reduce"]) {
    const snaps = [snapshot(), snapshot(0.5), snapshot(1)];
    const { page, close, calls } = await open({ motion, snaps, clock: true, field: "" });
    await page.waitForSelector("#dayRows .tk__price");
    const first = () => page.$eval("#dayRows .market__quote[data-city='New York'] .tk__price", (el) => el.textContent), label = () => page.$eval(".market-ticker__toggle", (el) => el.textContent);
    const priced = (snap) => money(snap.quotes.find((q) => q.city === "New York").price);
    eq(await first(), priced(snaps[0]), `the first quotes stand in their rows, ${motion}`);
    eq(await page.$$eval("#dayRows .tk", (els) => els.length), 8, `each of the eight in its own row, ${motion}`);
    await page.focus(".market-ticker__toggle");
    await page.keyboard.press("Enter");
    eq(await page.$eval("#marketTicker", (el) => el.dataset.paused), "true", `the prices are paused before the refresh, ${motion}`);
    await page.clock.runFor(5 * 60 * 1000 + 1000);
    for (let i = 0; i < 50 && calls() < 2; i++) await page.waitForTimeout(100);
    eq(calls(), 2, `the five-minute refresh fetched new prices while paused, ${motion}`);
    await page.waitForTimeout(300);
    eq(await first(), priced(snaps[0]), `paused prices stay as the reader stopped them, ${motion}`);
    await page.keyboard.press("Enter");
    eq(await first(), priced(snaps[1]), `Play shows the prices that arrived meanwhile, ${motion}`);
    await page.keyboard.press("Enter"); eq(await label(), "Play", `a second Pause with nothing held pauses, ${motion}`);
    await page.keyboard.press("Enter"); eq(await label(), "Pause", `a second Play with nothing held plays, ${motion}`);
    ok(await page.evaluate(() => document.activeElement.classList.contains("market-ticker__toggle")), `the control keeps focus, ${motion}`);
    await page.clock.runFor(5 * 60 * 1000 + 1000);
    for (let i = 0; i < 50 && calls() < 3; i++) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    eq(await first(), priced(snaps[2]), `while playing a refresh shows at once, ${motion}`);
    await close();
  }

  const { page, close } = await open({ path: "?light=2d", block: ROOMS });
  await ready(page);
  await page.waitForSelector("#dayRows .tk__price");
  await drive(page, ["seek", 5], ["free"]);
  const label = () => page.$eval(".market-ticker__toggle", (el) => el.textContent), focused = () => page.evaluate(() => document.activeElement && document.activeElement.classList.contains("market-ticker__toggle"));
  let reached = false;
  for (let i = 0; i < 30 && !reached; i++) { await page.keyboard.press("Tab"); reached = await focused(); }
  ok(reached, "Tab reaches the control that pauses prices and light");
  const named = await page.evaluate(() => { const el = document.activeElement, r = el.getBoundingClientRect(); return { tag: el.tagName, type: el.type, text: el.textContent, label: el.getAttribute("aria-label"), h: r.height }; });
  ok(named.tag === "BUTTON" && named.type === "button" && named.text === "Pause" && named.label.startsWith("Pause") && named.h >= 44, `it is a native button, 44 px tall, whose name begins with the word on it (${JSON.stringify(named)})`);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(300);
  ok(await moves(page), "reaching it stops nothing by itself");
  const yaw = async () => (await drive(page, ["state"])).state.at.map((v) => v.toFixed(2)).join();
  await page.keyboard.press("Enter");
  eq(await label(), "Play", "Enter pauses, and the control reads Play");
  await page.waitForTimeout(250);
  const stood = await yaw();
  eq(await quiet(page), 0, "the light stands still");
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForTimeout(400);
  eq(await quiet(page), 0, "and stays so when the focus leaves");
  eq(await yaw(), stood, "where it stood");
  await page.focus(".market-ticker__toggle", { preventScroll: true });
  await page.keyboard.press("Space");
  eq(await label(), "Pause", "Space plays again");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(300);
  ok(await moves(page), "and the light moves again");
  await page.click(".market-ticker__toggle"); eq(await label(), "Play", "a click pauses");
  await page.click(".market-ticker__toggle"); eq(await label(), "Pause", "a second click plays");
  await page.click(".disclaimer__summary");
  ok(/not real time/.test(await page.textContent(".disclaimer__body")) && await page.isVisible(".disclaimer__body"), "the disclaimer opens where the prices are");
  await page.keyboard.press("Escape");
  ok(!(await page.isVisible(".disclaimer__body")), "and Escape closes it");
  await close();
}

const LOW = [[640, 360], [667, 375], [780, 360], [844, 390], [932, 430]];
async function firstLow(page, what) {
  const { top, end, inks } = await page.evaluate(() => {
    const ink = (s) => { const r = document.createRange(); r.selectNodeContents(document.querySelector(s)); const q = r.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom].map(Math.round); }, foot = document.querySelector(".pill").getBoundingClientRect();
    return { top: Math.round(document.querySelector(".topbar__brand").getBoundingClientRect().bottom), end: Math.round(foot.top > innerHeight / 2 ? foot.top : innerHeight), inks: [["the title", ink("#youTitle")], ["the sentence", ink(".hero__lede")], ["the buttons", ink(".hero__act")], ["the line of figures", ink(".truth__free")]] };
  });
  for (const [k, b] of inks) assert.ok(b[3] > b[1] && b[1] >= top && b[3] <= end, `${what}: ${k} from ${b[1]} to ${b[3]} leaves the first screen, which reads from ${top} to ${end}`);
  inks.forEach(([k, a], i) => inks.slice(i + 1).forEach(([l, b]) => assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `${what}: ${k} and ${l} stand on one another (${a} and ${b})`)));
  return 10;
}
async function hourline(page, what) {
  const [shown, digits] = await page.evaluate(() => { const box = document.getElementById("dayRows"), q = getComputedStyle(box, "::before"); return [q.display !== "none" && q.content !== "none" && Number(q.opacity) > 0, box.querySelectorAll(".tk__price").length]; });
  assert.ok(digits === 8 && shown === (await page.evaluate(() => innerWidth >= 1200)), `${what}: the hour's line ${shown ? "runs through" : "is missing beside"} the quotes`);
}
async function fits() {
  for (const [w, h, touchy] of [[320, 568, true], [360, 640, true], [375, 667, true], [390, 664, true], [390, 844, true], ...LOW.map((q) => [...q, true]), [768, 1024, false], [1024, 768, false], [1280, 720, false], [1440, 900, false], [2560, 1440, false]]) {
    const { page, close } = await open({ size: [w, h], touch: touchy, path: "?light=2d", block: ROOMS });
    await ready(page);
    await page.waitForSelector("#dayRows .tk__price", { state: "attached" });
    await drive(page, ["seek", 5]);
    await page.waitForTimeout(150);
    const seen = await page.evaluate(() => {
      const box = (s) => { const el = document.querySelector(s); if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
      const list = { title: box("#youTitle"), lede: box(".hero__lede"), act: box(".hero__act"), truth: box("#truth"), day: box(".day__top"), line: box(".day__line") };
      return { wide: document.scrollingElement.scrollWidth, inner: document.documentElement.offsetWidth, high: innerHeight, list, rows: document.querySelectorAll("#dayRows .market").length, texts: [...document.querySelectorAll(".market__text")].map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }) };
    });
    const { list } = seen, name = `${w} by ${h}`;
    ok(seen.wide <= seen.inner, `${name}: no sideways scroll (${seen.wide})`);
    for (const [k, b] of Object.entries(list)) if (b) ok(b[0] >= 0 && b[2] <= seen.inner + 0.5, `${name}: ${k} stands inside the window (${b.map(Math.round)})`);
    if (h > 500) {
      const order = ["title", "lede", "act", "truth", "day"].filter((k) => list[k]);
      if (w < 768) for (let i = 1; i < order.length; i++) ok(list[order[i]][1] >= list[order[i - 1]][3] - 0.5, `${name}: ${order[i]} stands under ${order[i - 1]} (${Math.round(list[order[i]][1])} and ${Math.round(list[order[i - 1]][3])})`);
      ok(list.line[3] <= seen.high, `${name}: the day's line closes the first screen (${Math.round(list.line[3])})`);
    } else checks += await firstLow(page, name);
    near(list.line[0] + list.line[2], seen.inner, 1, `${name}: the day stands in the middle of the page`);
    await hourline(page, name);
    checks++;
    eq(seen.rows, 8, `${name}: with its eight markets`);
    ok(seen.texts.length === 8 && seen.texts.every(([a, b]) => a >= 0 && b <= w), `${name}: whose words all stand inside the window (${seen.texts.map((t) => t.join(" to ")).join(", ")})`);
    await close();
  }
  for (const [what, size, pairs, judge] of [
    ["a phone on its side that gets the screen of a desk", [844, 390], [["(min-width: 640px) and (max-height: 519.98px)", "(min-width: 6400px) and (max-height: 519.98px)"]], firstLow],
    ["an hour's line through the digits", [390, 844], [[".day__rows::before { display: none; }", ".day__rows::before { opacity: 0.2; }"]], hourline],
  ]) await wrongly({ size, touch: true, path: "?light=2d", block: ROOMS, css: plant(SHEET, pairs, what) }, what, async (page) => { await page.waitForSelector("#dayRows .tk__price", { state: "attached" }); await judge(page, what); });
}

const opens = async (page, sel, scene, what) => {
  await page.evaluate((q) => document.querySelector(q).scrollIntoView({ behavior: "instant", block: "center" }), sel);
  const [x, y] = await page.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
  await page.mouse.click(x, y);
  await page.waitForSelector("dialog.fm[open]", { timeout: 90000 });
  await page.waitForFunction((id) => document.querySelector("dialog.fm").dataset.scene === id, scene, { timeout: 90000 });
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector("dialog.fm[open]"), null, { timeout: 60000 });
  ok(await page.evaluate((q) => document.activeElement === document.querySelector(q), sel), what);
};
const go = (page, id) => page.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "instant" }), id);
const comes = (page, id, what = "ready") => page.waitForFunction(([i, k]) => document.getElementById(i).dataset[k] === "1", [id, what], { timeout: 60000 });
async function twoIdeas(page) {
  await go(page, "roomLab");
  await comes(page, "roomLabPlay");
  await go(page, "roomRead");
  await comes(page, "roomIdea");
  const today = await page.evaluate(() => {
    const all = window.Light.ideas, day = Math.floor(Date.now() / 864e5), of = (id) => { const el = document.getElementById(id), it = all.find((q) => q.id === el.dataset.play); return { id: it && it.id, own: !!it && el.getAttribute("href") === it.href + "#play" && el.textContent === it.title }; };
    return { due: all[day % all.length].id, read: of("roomPlay"), lab: of("roomLabPlay") };
  });
  assert.ok(today.read.own && today.lab.own, "each room's play names a film and opens that course's own page");
  assert.ok(today.read.id === today.due && today.lab.id !== today.due, `Articles plays the idea of the day (${today.due}) and the Lab another one (${today.lab.id})`);
  return `Articles plays ${today.read.id} today, the Lab ${today.lab.id}`;
}
async function dims(page) {
  const glow = () => page.evaluate(() => { const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = 240; c.height = 150; for (const v of document.querySelectorAll("#roomSky canvas")) g.drawImage(v, 0, 0, 240, 150); const d = g.getImageData(0, 0, 240, 150).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) * d[i + 3] / 255; return sum; });
  await go(page, "roomLab");
  await comes(page, "roomLabPlay");
  await page.mouse.move(700, 880);
  let full = 0;
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); const now = await glow(); if (full > 1e5 && Math.abs(now / full - 1) < 0.002) break; full = now; }
  const [bx, by] = await page.evaluate(() => { const r = document.getElementById("roomLabPlay").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.move(bx, by);
  await page.waitForTimeout(300);
  const one = await glow();
  await page.mouse.move(700, 880);
  await page.waitForTimeout(300);
  const again = await glow();
  assert.ok(one < 0.8 * full && one > 0.02 * full && again > 0.95 * full, `the sky keeps ${(one / full).toFixed(2)} of its light while the pointer rests on the Lab's play, ${(again / full).toFixed(2)} after it`);
  return one / full;
}
async function early(page) {
  await page.evaluate(() => scrollTo({ top: 60, behavior: "instant" }));
  const there = await until(page, () => document.getElementById("roomSky").dataset.ready === "1", null, 15000), at = await page.evaluate(() => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    c.width = 120; c.height = 75;
    for (const v of document.querySelectorAll("#roomSky canvas")) g.drawImage(v, 0, 0, 120, 75);
    const d = g.getImageData(0, 0, 120, 75).data;
    let light = 0;
    for (let i = 0; i < d.length; i += 4) light += d[i] * d[i + 3] / 255;
    return { light, top: document.getElementById("roomLab").getBoundingClientRect().top, H: innerHeight };
  });
  assert.ok(there && at.top > at.H && at.light > 1e4, `the Lab's sky stands finished before a reader who has only begun to scroll sees the room (${Math.round(at.top - at.H)} px below the screen, light ${Math.round(at.light)})`);
}
const SAID = ".room__t, .room__p, .room__note, .room .btn--quiet";
async function clear(page, id, what) {
  await go(page, id);
  await comes(page, { roomLab: "roomSky", roomFlows: "roomSurface", roomRead: "roomIdea" }[id]);
  const low = await page.evaluate(() => innerHeight < 520);
  if (low && id === "roomLab") await comes(page, "roomLabPlay");
  await page.waitForTimeout(900);
  const spots = await page.evaluate(([i, sel, low]) => {
    const room = document.getElementById(i), play = room.querySelector("#roomLabPlay");
    if (low && play) play.textContent = window.Light.ideas.map((q) => q.title).sort((a, b) => b.length - a.length)[0];
    const out = [...document.querySelectorAll(sel)].filter((el) => el.closest("#" + i) && el.textContent.trim()).map((el) => { const r = document.createRange(); r.selectNodeContents(el); return { is: el.className, rects: [...r.getClientRects()].filter((q) => q.width > 2 && q.height > 2).map((q) => [q.left, q.top, q.width, q.height]) }; });
    if (low) {
      for (const el of room.querySelectorAll(".btn:not(.btn--quiet)")) { const q = el.getBoundingClientRect(); out.push({ is: "the white pill", rects: [[q.left, q.top, q.width, q.height]] }); }
      const bar = document.querySelector(".topbar__brand").getBoundingClientRect().bottom;
      if (i !== "roomFlows") out.push({ is: "the bar", rects: [[0, 0, innerWidth, bar + 6]] });
    }
    const s = document.createElement("style");
    s.id = "lmInk"; s.textContent = ".room__say, .room__say * { transition: none !important; color: transparent !important; } .room .btn--quiet::after { opacity: 0 !important; } .topbar { visibility: hidden !important; }" + (low ? " .room .btn:not(.btn--quiet) { visibility: hidden !important; }" : "");
    document.head.append(s);
    return out;
  }, [id, SAID, low]);
  const png = (await page.screenshot({ type: "png" })).toString("base64");
  await page.evaluate(() => document.getElementById("lmInk").remove());
  const found = await page.evaluate(async ({ png, spots }) => {
    const img = new Image();
    img.src = "data:image/png;base64," + png;
    await img.decode();
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), k = img.width / innerWidth;
    c.width = img.width; c.height = img.height; g.drawImage(img, 0, 0);
    return spots.map((s) => {
      let top = 0;
      for (const [x, y, w, h] of s.rects) {
        const X = Math.max(0, Math.floor(x * k)), Y = Math.max(0, Math.floor(y * k)), W = Math.min(c.width - X, Math.ceil(w * k)), H = Math.min(c.height - Y, Math.ceil(h * k));
        if (W < 1 || H < 1) continue;
        for (const v of g.getImageData(X, Y, W, H).data.filter((_, i) => i % 4 !== 3)) if (v > top) top = v;
      }
      return [s.is, top / 255];
    });
  }, { png, spots });
  assert.ok(found.length >= 3, `${what}: the room's words are there`);
  const lit = found.filter((f) => f[1] > 0.15);
  assert.ok(!lit.length, `${what}: light above 0.15 stands inside the words of ${lit.map(([is, v]) => `${is} (${v.toFixed(2)})`).join(", ")}`);
  return Math.max(...found.map((f) => f[1]));
}
const PLACES = [[[320, 568], true], [[390, 844], true], [[430, 932], true], [[768, 1024], false], [[1024, 768], false], [[1440, 900], false], ...LOW.slice(1, 4).map((q) => [q, true])];
async function under(page, idea) {
  await page.evaluate(async (id) => { const host = document.getElementById("roomIdea"), play = document.getElementById("roomPlay"); play.textContent = window.Light.ideas.find((q) => q.id === id).title; host.replaceChildren(); host.dataset.ready = "0"; await window.Light.poster(host, id); host.dataset.ready = "1"; }, idea);
  return clear(page, "roomRead", `the picture of ${idea} at 1024 by 768`);
}
const IDEAS = ideas(), pickOf = (day) => ({ read: IDEAS[day % IDEAS.length], lab: IDEAS[(day + (IDEAS.length >> 1)) % IDEAS.length] });
const dayOf = (id) => 20000 - 20000 % IDEAS.length + IDEAS.findIndex((q) => q.id === id);
const LONGEST = Math.max(...IDEAS.map((q) => q.name.length)), LONG_DAY = Date.UTC(2026, 11, 1) / 864e5 + IDEAS.findIndex((q, i) => pickOf(Date.UTC(2026, 11, 1) / 864e5 + i).lab.name.length === LONGEST);
async function named(page, what) {
  const { read, lab } = pickOf(LONG_DAY), found = await page.evaluate(() => ({ engine: !!window.Light, wide: document.documentElement.scrollWidth - innerWidth, all: ["roomLabPlay", "roomPlay"].map((id) => { const el = document.getElementById(id), r = el.getBoundingClientRect(); return [el.dataset.play, el.getAttribute("href"), el.textContent, r.left >= 16 && r.right <= innerWidth - 16].join(" "); }) }));
  assert.equal(found.engine, false, `${what}: the engine came although it is held back`);
  assert.deepEqual(found.all, [lab, read].map((q) => [q.id, `${q.href}#play`, q.name, true].join(" ")), `${what}: the day's names are not there before the engine, or stick out of their room`);
  assert.ok(found.wide <= 0, `${what}: the page is ${found.wide} px wider than its window`);
}
async function firm(page, what) {
  const at = () => page.evaluate(() => [document.getElementById("roomLab").getBoundingClientRect().top + scrollY, document.querySelector(".day__foot .tk").getBoundingClientRect().height]);
  const [own, one] = await at();
  await page.addStyleTag({ content: ".day__foot { letter-spacing: 0.07em; }" });
  const [wide, two] = await at();
  assert.ok(two > one + 8, `${what}: the wider letters took no further line (${one}, ${two}), so nothing was asked`);
  assert.ok(Math.abs(wide - own) < 0.5, `${what}: until the site's font has come the rooms stand ${wide - own} px lower`);
}
async function still3(size, touchy, css = null) { const o = await open({ path: "?light=2d", motion: "reduce", size, touch: touchy, css }); await ready(o.page); return o; }
async function rooms() {
  const { page, close, asked } = await open({ path: "?light=2d", size: [1440, 900] });
  await ready(page);
  await drive(page, ["seek", 5]);
  const first = asked.filter((p) => /lab-sky|flows-door|skill-catalog|films\//.test(p));
  eq(first.join(), "", "the first screen asks for nothing the rooms below need");
  await go(page, "roomLab");
  await page.waitForFunction(() => document.getElementById("roomSky").dataset.ready === "1", null, { timeout: 60000 });
  const note = await page.textContent("#roomSkyNote"), have = await page.evaluate(() => [window.TOPIC_META.length, window.SKILL_CATALOG.length]);
  ok(note.includes(`${have[0]} courses`) && note.includes(`${have[1]} skills`) && /finished/.test(note), `the sky of somebody new is a finished one, says so, and is counted from the catalogue (${note})`);
  await go(page, "roomFlows");
  await page.waitForFunction(() => document.getElementById("roomSurface").dataset.ready === "1", null, { timeout: 60000 });
  await go(page, "roomRead");
  await page.waitForFunction(() => document.getElementById("roomIdea").dataset.ready === "1", null, { timeout: 60000 });
  const said = await twoIdeas(page);
  ok(true, said);
  const first3 = await page.evaluate(() => [...document.querySelectorAll(".room")].map((r) => { const [a, b, ...more] = r.querySelectorAll(".btns > *"); return [r.id, !!a.dataset.play, !!b && b.tagName === "A" && !b.dataset.play, more.length].join(" "); }).join(" | "));
  eq(first3, "roomLab true true 0 | roomFlows true true 0 | roomRead true true 0", "every room answers to a play first and has its door second");
  ok(await dims(page) < 0.8, "a pointer on the Lab's play leaves its own shape lit and dims the others");
  await opens(page, "#playSite", "one", "Play the site opens the film at its first picture, Escape closes it, and the focus is back on the button");
  await close();
  const calm = await open({ path: "?light=2d", motion: "reduce", size: [1440, 900] });
  await ready(calm.page);
  await opens(calm.page, '#roomFlows [data-play="site"]', "prices", "Flows plays the chance of a fall: the film opens at that picture, and the focus comes back");
  await calm.close();

  const bare = await open({ path: "?light=2d", block: ROOMS });
  await ready(bare.page);
  for (const id of ["roomLab", "roomFlows", "roomRead"]) { await bare.page.evaluate((i) => document.getElementById(i).scrollIntoView({ behavior: "instant" }), id); await bare.page.waitForTimeout(500); }
  const left = await bare.page.evaluate(() => [...document.querySelectorAll(".room")].map((r) => [r.querySelector("h2").textContent, r.querySelector(".btn--quiet").getAttribute("href")].join(" ")));
  eq(left.join(" | "), "The Lab /lab/ | Flows /flows/ | Articles /articles/", "a room whose picture does not come keeps its words and its door");
  await bare.context.close();
  checks++;
  let most = 0;
  const all = gather();
  for (const [size, touchy] of PLACES) {
    const { page: at, context } = await still3(size, touchy);
    for (const id of ["roomLab", "roomFlows", "roomRead"]) await all.run(async () => { most = Math.max(most, await clear(at, id, `${id} at ${size.join(" by ")}`)); checks++; });
    if (size[0] === 1024) for (const idea of await at.evaluate(() => window.Light.ideas.map((q) => q.id))) await all.run(async () => { most = Math.max(most, await under(at, idea)); checks++; });
    await context.close();
  }
  all.end();
  console.log(`  words in the rooms: the most light inside a word's box is ${most.toFixed(2)}`);
  const leans = await still3([1024, 768], false, plant(SHEET, [["@media (min-width: 768px) and (max-width: 1199.98px) and (min-height: 520px) { .room__idea { left: 44%; } }\n", ""]], "a picture that leans into the words on a tablet"));
  await clear(leans.page, "roomRead", "today's picture").catch(() => null);
  await failsWith(() => under(leans.page, "var"), "a picture that leans into the words on a tablet");
  await leans.context.close();
  const behind = await still3([390, 844], true, plant(SHEET, [["position: relative; inset: auto; flex: 1 1 0; min-height: 420px; margin: -28px calc(-1 * var(--home-x) - 30vw) var(--foot-room);", "inset: 200px -30% var(--foot-room) -30%;"]], "a summit behind the words"));
  await failsWith(() => clear(behind.page, "roomFlows", "planted"), "a summit behind the words");
  await behind.context.close();
  for (const [what, id, css, home] of [
    ["the sky of a desk on a phone that lies on its side", "roomLab", null, plant(HOME, [["small.matches || low.matches ? \"tall\" : \"wide\"", "small.matches ? \"tall\" : \"wide\""], [": low.matches ?", ": !low.media ?"]], "the sky of a desk on a phone that lies on its side")],
    ["a poster under the words of a phone on its side", "roomRead", plant(SHEET, [["  .room__idea { left: max(52%, 440px); }\n", ""]], "a poster under the words of a phone on its side"), null],
  ]) await wrongly({ path: "?light=2d", motion: "reduce", size: [844, 390], touch: true, css, home, init: `Date.now = () => ${dayOf("var") * 864e5 + 36e6}` }, what, (page) => clear(page, id, "planted"), { seek: null, wait: 1 });
  {
    const o = await open({ path: "?light=2d", size: [1440, 900] });
    await ready(o.page);
    await early(o.page);
    checks++;
    await o.context.close();
  }
  const held = (size, more = {}) => ({ path: "?light=2d", motion: "reduce", size, touch: true, block: ROOMS, init: `Date.now = () => ${LONG_DAY * 864e5 + 36e6}`, ...more });
  for (const size of [[320, 568], [360, 640], [390, 844]]) { const o = await open(held(size)); await ready(o.page); await named(o.page, `the longest name at ${size.join(" by ")}`); if (size[0] === 390) await firm(o.page, "the board's foot"); checks += 3; await o.context.close(); }
  await wrongly(held([390, 844], { home: plant(HOME, [["offer(play, all[(day + (n >> 1)) % n]); ", ""]], "a name that waits for the engine") }), "a name that waits for the engine", named, { seek: null, wait: 1 });
  await wrongly(held([390, 844], { css: plant(SHEET, [["  .day__foot { min-height: 48px; font", "  .day__foot { font"]], "a board that grows with a wider font") }), "a board that grows with a wider font", firm, { seek: null, wait: 1 });
  for (const [what, pairs, judge] of [
    ["the Lab plays what Articles plays", [["all[(day + (n >> 1)) % n]", "all[day % n]"]], twoIdeas],
    ["a play that leaves its sky as it is", [["view.find(on ? stars : null)", "view.find(null)"]], dims],
    ["a sky that is only drawn once the reader sees the room", [['rootMargin: "100% 0px"', 'rootMargin: "-20% 0px"']], early],
  ]) {
    const { page: wrong, context } = await open({ path: "?light=2d", size: [1440, 900], home: plant(HOME, pairs, what) });
    await ready(wrong);
    await failsWith(() => judge(wrong), what);
    await context.close();
  }
}

function rig(src, kind, phone) {
  const [W, H] = phone ? [390, 844] : [1440, 900], none = () => {};
  const el = (o = {}) => ({ style: { setProperty: none }, dataset: {}, clientWidth: W, clientHeight: H, offsetHeight: H, offsetTop: 0, addEventListener: none, setAttribute: none, querySelector: () => null, querySelectorAll: () => [], getClientRects: () => [1], getBoundingClientRect: () => ({ left: 0, top: 0, right: W, bottom: H, width: W, height: H }), textContent: "", ...o });
  const seen = { calls: 0, bytes: 0, strokes: 0 }, stop = { addColorStop: none };
  const gl = new Proxy({}, { get: (t, k) => {
    if (typeof k !== "string") return undefined;
    if (/^[A-Z0-9_]+$/.test(k)) return k;
    if (k === "getShaderParameter") return () => true;
    if (k === "getProgramParameter") return (p, w) => (w === "ACTIVE_UNIFORMS" ? 0 : true);
    if (k === "isContextLost") return () => false;
    if (k === "checkFramebufferStatus") return () => "FRAMEBUFFER_COMPLETE";
    if (k === "bufferData") return (at, d) => { seen.calls++; seen.bytes += d.byteLength || 0; };
    return () => { seen.calls++; return {}; };
  } });
  const flat = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "getImageData" ? () => ({ data: [200, 210, 255, 255] }) : /Gradient/.test(k) ? () => stop : () => { seen.calls++; }), set: (t, k, v) => { t[k] = v; return true; } });
  const hero = el({ getBoundingClientRect: () => ({ left: 24, top: 72, right: W - 24, bottom: H * 0.45, width: W - 48, height: H * 0.38 }) }), day = el({ offsetHeight: 135 }), line = el();
  const pin = el({ querySelector: (q) => (q === ".hero" ? hero : null) }), scene = el({ offsetHeight: H * 1.5, querySelector: (q) => (q === ".day" ? day : q === ".day__line" ? line : null) });
  const canvas = el({ width: 0, height: 0, closest: (q) => (q === ".you" ? scene : pin), getContext: (k) => (k === "webgl2" ? (kind === "gl" ? gl : null) : flat) }), text = new Map();
  const box = vm.createContext({ console, performance, location: { search: `?light=${kind}` }, innerWidth: W, innerHeight: H, devicePixelRatio: phone ? 2 : 1, matchMedia: () => ({ matches: false, addEventListener: none }), requestAnimationFrame: () => 1, cancelAnimationFrame: none, setTimeout: () => 1, clearTimeout: none, addEventListener: none, getComputedStyle: () => ({ getPropertyValue: () => "" }), ResizeObserver: class { observe() {} },
    MutationObserver: class { observe() {} },
    document: { body: el(), hidden: false, addEventListener: none, querySelector: () => null, getElementById: (id) => { if (id === "field") return canvas; if (!text.has(id)) text.set(id, el()); return text.get(id); }, createElement: () => ({ getContext: () => flat }), querySelectorAll: () => [] } });
  box.window = box;
  vm.runInContext(src, box);
  const f = canvas.field;
  assert.equal(f.state().light, kind, `the rig draws with ${kind}`);
  f.seek(5);
  let k = 0;
  return { seen, frame() { k++; f.aim(W * (0.2 + 0.6 * (k % 97) / 97), H * (0.5 + 0.3 * (k % 61) / 61)); f.run(1 / 60); } };
}

async function cost() {
  const dear = (src, kind, phone, limit) => {
    const r = rig(src, kind, phone), mine = measure(r.frame, { windows: 16, perWindow: 24, warmup: 240 }), ref = measure(referenceKernel, { windows: 8, perWindow: 2, warmup: 6 }), ratio = mine.median / ref.median;
    assert.ok(ratio <= limit, `${kind} on a ${phone ? "phone" : "desk"}: the script of a frame takes ${mine.median.toFixed(3)} ms, ${ratio.toFixed(3)} of the reference work, over ${limit}`);
    return { ms: mine.median, ratio };
  };
  for (const [kind, phone, limit] of [["gl", true, 0.12], ["gl", false, 0.2], ["2d", true, 1.8], ["2d", false, 3.6]]) {
    const { ms, ratio } = dear(FIELD, kind, phone, limit);
    console.log(`  the script of a frame, ${kind} on a ${phone ? "phone" : "desk"}: ${ms.toFixed(3)} ms of processor time, ${(4 * ms).toFixed(2)} at a quarter of the speed, ${ratio.toFixed(3)} of the reference work`);
    if (kind === "gl") ok(4 * ms < 4 || ratio <= limit, "under four milliseconds on a phone at a quarter of this machine's speed");
    checks++;
  }
  await failsWith(() => dear(plant(FIELD, [["    fit();\n    let busy = 0;", "    for (let q = 0; q < 600; q++) fit();\n    let busy = 0;"]], "six hundred fits a frame"), "gl", true, 0.12), "six hundred fits a frame");
}

const PARTS = { live: async () => { await live("gl"); await live("2d"); }, wrongFigures, arrival, rest, still: async () => { await still("2d"); await still("gl"); }, light, keys, touch, words, day, strip, fits, rooms };
eq([...HALVES.flat()].sort().join(), ["pure", "cost", ...Object.keys(PARTS)].sort().join(), "each part of the suite belongs to one of its halves");
if (wanted("pure")) { await pure(); await closedDays(); }
if (wanted("cost")) await cost();
if (Object.keys(PARTS).some(wanted)) {
  browser = await chromium.launch({ ...(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {}), args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    for (const [name, run] of Object.entries(PARTS)) if (wanted(name)) {
      const t = Date.now(), had = checks;
      try { await run(); } catch (err) { await Promise.all(browser.contexts().map((c) => c.close().catch(() => null))); failed.push(`${name}: ${err.message.split("\n").slice(0, 3).join(" ")}`); console.log(`  \u2717 ${failed[failed.length - 1]}`); }
      console.log(`  ${name}: ${checks - had} checks in ${((Date.now() - t) / 1000).toFixed(1)} s`);
    }
  } finally { await browser.close(); }
}
assert.deepEqual(failed, [], `${failed.length} parts of the suite failed`);
console.log(`landing-motion: ${checks} checks, ${planted} planted wrong builds caught`);
