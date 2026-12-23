import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";
import { gzipSync } from "node:zlib";
import { COURSE_TOPICS } from "../shared/course-seo.js";
import { ideas } from "../scripts/build-site-lists.mjs";
import { bootFilm, bootLight, near, SIZES } from "./lib/film-boot.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const want = JSON.parse(read("fixtures-light.json"));
const maker = createHash("sha256").update(readFileSync(new URL("gen-films-a-fixtures.py", import.meta.url))).digest("hex");
const MINE = ["ols", "panel", "foundations", "iv2sls"];
const RAIN = { foundations: { many: "draw" } };
let checks = 0;

function pen(L, box, draw) { const p = new L.Pen(); p.start(box); draw(p); return p; }
const BOX = SIZES.desk;

function numbers(L) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, m = L.math, w = want;
  for (const [seed, [first, pairs]] of Object.entries(w.streams)) {
    const a = L.rng(seed), b = L.rng(seed);
    t(first.every((v) => a.uniform() === v), `the stream of "${seed}" is small fast counter 32 seeded by xmur3`);
    t(pairs.every((v) => near(b.normal(), v, 1e-12)), `its normals are Box and Muller's pairs, cosine first ("${seed}")`);
  }
  const r = L.rng("moments"), z = r.normals(40000), e = r.fill(40000, r.expo), k = r.fill(6000, () => r.int(6));
  t(Math.abs(m.mean(z)) < 0.02 && Math.abs(m.sd(z) - 1) < 0.02 && Math.abs(m.mean(e) - 1) < 0.03, "forty thousand draws have the moments they should");
  t([0, 1, 2, 3, 4, 5].every((q) => Math.abs(k.filter((v) => v === q).length - 1000) < 130), "a die is fair");
  for (const [x, p, c, s] of w.normal) t(near(m.pdf(x), p, 1e-14) && near(m.cdf(x), c, 1e-14) && Math.abs(m.tail(x) / s - 1) < 1e-11, `the normal at ${x}, its far tail to eleven digits`);
  for (const [x, df, p] of w.student) t(near(m.tIn(x, df), p, 1e-11), `Student's t within ${x} at ${df} degrees`);
  for (const [level, df, c] of w.critical) t(near(m.tOut(level, df), c, 1e-9), `the critical value at ${level}, ${df} degrees`);
  for (const [x, df, p] of w.chi2) t(Math.abs(m.chi2(x, df) - p) <= 1e-11 * p + 1e-300, `the upper tail of chi squared at ${x}, ${df} degrees`);
  const { x, w: other, y } = w.sample, l = m.line(x, y), f = m.fit([x.map(() => 1), x, other], y);
  t(near(l.a, w.one.a) && near(l.b, w.one.b) && near(l.se, w.one.se) && near(l.seA, w.one.seA) && near(l.ssr, w.one.ssr) && near(l.r2, w.one.r2), "a line is statsmodels' line with its errors");
  t(f.b.every((v, i) => near(v, w.two.b[i], 1e-8)) && f.se.every((v, i) => near(v, w.two.se[i], 1e-8)) && near(f.ssr, w.two.ssr, 1e-8), "so is a regression on two causes");
  t(m.solve(w.system.A, w.system.y).every((v, i) => near(v, w.system.x[i], 1e-9)) && m.solve([[1, 2], [2, 4]], [1, 2]) === null, "a system is solved, a singular one is refused");
  const v = w.values;
  t(near(m.mean(v), w.spread[0]) && near(m.variance(v), w.spread[1]) && near(m.sd(v), w.spread[2]) && near(m.width(v), w.spread[3]), "mean, variance, deviation and Silverman's width");
  t(w.quantiles.every(([p, q]) => near(m.quantile(v, p), q)), "quantiles by numpy's rule");
  t(Array.from(m.density(v, -1, 9, 40)).every((d, i) => near(d, w.kde[i], 1e-6)), "a density is the average of its bells");
  const s = m.smooth(w.knots, 60);
  t(w.inner.every(([i, q]) => near(s[i][1], q, 1e-9)), "a smooth line is the monotone cubic of Fritsch and Butland");
  t(w.knots.every(([a, b]) => s.some(([q, h]) => Math.abs(q - a) < 1e-9 && near(h, b, 1e-9))) && s.every(([, h]) => h <= 2.3 + 1e-9 && h >= -1e-9), "it goes through its points and never beyond them");
  const heap = m.pile(v, 0, 5, 20);
  t(heap.out === v.filter((q) => q < 0 || q >= 5).length && heap.full.reduce((a, b) => a + b, 0) === v.length && new Set(v.map((_, i) => heap.col[i] * 1000 + heap.row[i])).size === v.length, "a pile gives every value a place of its own and counts the strays");
  for (const [q, d, text] of w.figures) t(L.fixed(q, d) === text, `${q} to ${d} places reads ${text}, not ${L.fixed(q, d)}`);
  t(L.signed(0.004, 2) === "0.00" && L.signed(0.006, 2) === "+0.01" && L.signed(-0.6, 0) === "\u22121" && L.pct(1.005) === "101%" && L.pct(0.0725, 1) === "7.3%" && L.fixed(NaN, 1) === "\u2014" && L.fixed(null) === "\u2014", "signs, shares and what is absent");
  const ink = L.letter();
  t(ink.length === 261 && w.letter.every(([a, b], i) => near(ink[i * 20][0], a, 1e-8) && near(ink[i * 20][1], b, 1e-8)), "the letter is drawn by three normal bells of curvature");
  for (const [[yaw, pitch, dist, fov], P, [a, b, c]] of w.eyes) { const q = L.eye({ yaw, pitch, dist, fov, x: 300, y: 200, unit: 50 })(...P); t(near(q[0], a, 1e-9) && near(q[1], b, 1e-9) && near(q[2], c, 1e-9), "the eye turns, tips and foreshortens as matrices do"); }
  const F = [[100, 2], [300, 6], [400, 6], [500, 0, "line"], [900, 8, "out"]];
  t(L.along(F, 0) === 2 && L.along(F, 1e9) === 8 && near(L.along(F, 200), 4) && near(L.along(F, 475), 1.5) && near(L.along(F, 700), 7) && L.along(F, 350) === 6, "a story moves its number from frame to frame and stays at both ends");
  t(L.ease(0) === 0 && L.ease(1) === 1 && near(L.ease(0.5), 0.5) && L.ease(0.01) < 2e-5, "the ease leaves and lands without a push");
  return bad;
}

const seen = (L, air, i) => air.f[i * L.F + 5] + air.f[i * L.F + 6];
const power = (L, f, n) => { let s = 0; for (let i = 0; i < n; i++) { const j = i * L.F; s += (f[j + 5] + f[j + 6]) * f[j + 4] * (Math.hypot(f[j + 2] - f[j], f[j + 3] - f[j + 1]) + 2 * f[j + 4]); } return s; };

function hands(L) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, F = L.F;
  const a = pen(L, BOX, (p) => { p.as("one"); for (let i = 0; i < 4; i++) p.point(100 + 50 * i, 100, { k: 0.5 }); p.as("two").beam(0, 300, 200, 300, { k: 0.6, tone: "ice" }); p.as("left"); for (let i = 0; i < 6; i++) p.point(400 + i, 200 + i, { k: 0.4 }); p.me(10, 10); });
  const air = new L.Air();
  air.take(a, null, 0, 1, 0);
  const old = air.keep(), b = pen(L, BOX, (p) => { p.as("one"); for (let i = 0; i < 6; i++) p.point(100 + 50 * i, 500, { k: 0.5, tone: "amber" }); p.as("heir", { from: "two" }); for (let i = 0; i < 3; i++) p.beam(10 * i, 600, 10 * i + 5, 600, { k: 0.6 }); p.as("free"); for (let i = 0; i < 3; i++) p.point(700 + i, 700, { k: 0.4 }); p.as("new", { from: null }).point(900, 900, { k: 0.9 }); p.me(800, 400); });
  const hand = L.plan(old, b);
  const at = (s) => { const g = new L.Air(); g.take(b, hand, s, 1, s * 1000); return g; }, id = (g, name, q) => { const base = b.groups.get(name).id * L.ROOM + q; for (let i = 0; i < g.n; i++) if (g.key[i] === base) return i; return -1; };
  const s0 = at(0), s1 = at(5), half = at(0.5);
  for (let q = 0; q < 4; q++) { const i = id(s0, "one", q) * F; t(Math.abs(s0.f[i] - (100 + 50 * q)) < 1e-3 && s0.f[i + 1] === 100, "a light keeps its name and starts where it stood"); }
  t([4, 5].every((q) => seen(L, s0, id(s0, "one", q)) < 1e-6), "lights that come to a group come dark, not as doubles");
  t([0, 1, 2].every((q) => { const i = id(s0, "heir", q) * F; return s0.f[i] === 0 && s0.f[i + 2] === 200 && s0.f[i + 1] === 300; }), "a group grows out of the one it names");
  t([0, 1, 2].every((q) => { const i = id(s0, "free", q) * F; return s0.f[i] >= 400 && s0.f[i] < 406 && s0.f[i + 1] >= 200; }), "what nobody claimed flies to what has no source");
  t(seen(L, s0, id(s0, "new", 0)) === 0 && seen(L, s1, id(s1, "new", 0)) > 1, "what must not fly is born where it stands");
  t(Math.abs(power(L, s0.f, s0.n) / power(L, old.f, old.n) - 1) < 1e-3, "at the first moment the light is the light that was there");
  t(s1.n === b.n && Array.from({ length: b.n }, (_, i) => i).every((i) => { let j = -1; for (const g of b.groups.values()) { const q = g.at.indexOf(i); if (q >= 0) j = id(s1, g.name, q); } return [0, 1, 2, 3, 4, 5, 6, 7].every((k) => Math.abs(s1.f[j * F + k] - b.f[i * F + k]) < 1e-4); }), "at the end every light is exactly where the picture wants it, and nothing is left over");
  t(seen(L, half, id(half, "one", 0)) > 0 && Math.abs(half.f[id(half, "one", 0) * F + 1] - 300) < 1, "half way is half way");
  const i = id(half, "one", 0) * F;
  t(half.f[i + 9] > 0.49 && half.f[i + 9] < 0.51 && half.f[i + 8] % 9 === 0 && ((half.f[i + 8] / 9) | 0) === L.TONE.amber, "colour turns while it flies");
  const late = pen(L, BOX, (p) => { p.as("one", { lag: 1, by: "x" }); p.point(BOX.x, 500, { k: 0.5 }); p.point(BOX.x + BOX.w, 500, { k: 0.5 }); }), lag = L.plan(old, late), g = new L.Air();
  g.take(late, lag, 0.9, 1, 900);
  t(g.f[1] > 480 && g.f[F + 1] === 100, "a lag lets the left go first");
  const big = pen(L, SIZES.wide, (p) => { p.point(10, 10, { r: 2 }); p.beam(0, 0, 5, 5, { w: 1 }); }), small = pen(L, SIZES.phone, (p) => { p.point(10, 10, { r: 2 }); p.me(0, 0); });
  t(near(big.f[4], 2 * 1.7, 1e-6) && small.f[4] === 2 && small.f[F + 4] === 3, "lights grow with a wide window, the traveller is smaller on a phone");
  const clip = pen(L, BOX, (p) => { p.path([[0, 0], [10, 0], [20, 0]], { upto: 0.75 }); p.as("d").dash(0, 0, 100, 0, { on: 10, off: 10 }); p.as("r").ring(0, 0, 10, { n: 16 }); p.label("x", 1, 2, "", {}); p.label("y", 1, 2, null); p.label("z", 1, 2, 0); });
  t(clip.groups.get("ink").at.length === 2 && near(clip.f[F + 2], 15, 1e-6) && clip.groups.get("d").at.length === 5 && clip.groups.get("r").at.length === 16 && clip.tags.length === 1 && clip.tags[0].text === "0", "a path is drawn as far as it has come, a dash has gaps, a ring closes, an empty label is none");
  return bad;
}

function flights(L, own, id) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, F = L.F;
  for (const size of ["phone", "desk"]) {
    const box = SIZES[size], reach = Math.hypot(box.W, box.H), run = new L.Run(own.film), last = own.film.pictures.length;
    run.open(0, box, "cut"); run.frame(run.T, 0);
    let now = 0;
    for (let n = 1; n <= last; n++) {
      const before = power(L, run.air.f, run.air.n);
      run.open(n, box, "fly");
      const name = `${id}, ${size}, into ${run.pic.id}`, rain = RAIN[id] && RAIN[id][run.pic.id];
      let was = null, jump = 0, who = "";
      for (let ms = 0; ms <= run.enter + 2400; ms += 16) {
        now += 16;
        run.frame(ms, now);
        const a = run.air, here = new Map();
        if (!ms) { const p = power(L, a.f, a.n); t(Math.abs(p / before - 1) < 0.02, `${name}: no light is lost or doubled at the turn (${(p / before).toFixed(3)})`); }
        for (let i = 0; i < a.n; i++) { if (seen(L, a, i) < 0.12 || (rain && run.pen.groups.get(rain).id === Math.floor(a.key[i] / L.ROOM))) continue; const j = i * F; here.set(a.key[i], [(a.f[j] + a.f[j + 2]) / 2, (a.f[j + 1] + a.f[j + 3]) / 2]); }
        if (was && ms <= run.enter) for (const [key, p] of here) { const q = was.get(key); if (!q) continue; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > jump) { jump = d; who = `${Math.round(ms)} ms, mark ${key % L.ROOM} of group ${Math.floor(key / L.ROOM)}`; } }
        was = here;
        for (let i = 0; i < a.n * F; i++) if (!Number.isFinite(a.f[i])) { t(false, `${name}: a mark that is not a number`); return bad; }
      }
      t(jump < reach * 0.06, `${name}: a light leaps ${Math.round(jump)} px in one frame (${who})`);
      for (const later of [16, 2000, 2016]) run.frame(run.T === Infinity ? 1e6 : run.T, now + later);
      t(!run.hand, `${name}: the hand-over ends`);
      const free = new L.Run(own.film); free.open(n, box, "cut"); free.frame(run.T === Infinity ? 1e6 : run.T, 0);
      let off = 0; for (let i = 0; i < free.pen.n * F; i++) off = Math.max(off, Math.abs(free.pen.f[i] - run.pen.f[i]));
      t(off < 1e-3 && free.pen.n === run.pen.n, `${name}: it ends as the picture that was never flown to`);
    }
  }
  return bad;
}

function springs(L, own) {
  const bad = [], t = (c, m) => { checks++; if (!c) bad.push(m); }, run = new L.Run(own.film), box = SIZES.phone, i = own.film.pictures.findIndex((p) => p.touch && p.touch.back && !p.touch.key2), pic = own.film.pictures[i], key = pic.touch.key;
  run.open(i, box, "cut"); run.frame(run.T, 0);
  const home = run.s[key];
  run.hold(1e9); run.frame(run.T, 16);
  t(run.s[key] === pic.touch.max && run.s.held === true, "a finger cannot pull a number past its end");
  run.free(run.T);
  let n = 0, far = 0;
  while (run.spring(16) && n < 400) { n++; run.frame(run.T, 16 * n); far = Math.max(far, Math.abs(run.s[key] - home)); }
  run.frame(run.T, 9e3);
  t(n > 15 && n < 160 && run.s[key] === home && run.s.held === false && far <= Math.abs(pic.touch.max - home) + 1e-9, `let go, it swings home and rests (${n} frames)`);
  const two = own.film.pictures.findIndex((p) => p.touch && p.touch.key2), both = own.film.pictures[two].touch, lim = both.limits;
  run.open(two, box, "cut"); run.frame(run.T, 0);
  const from = [run.s[both.key], run.s[both.key2]];
  run.hold({ [both.key]: 1e9, [both.key2]: -1e9 }); run.frame(run.T, 16);
  t(run.s[both.key] === lim[both.key][1] && run.s[both.key2] === lim[both.key2][0], "a light held in two directions stays inside both");
  run.free(run.T);
  for (n = 0; run.spring(16) && n < 400; n++) run.frame(run.T, 16 * n);
  run.frame(run.T, 9e3);
  t(n > 15 && n < 200 && run.s[both.key] === from[0] && run.s[both.key2] === from[1], `and swings home in both (${n} frames)`);
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
{
  const { light } = bootLight();
  assert.deepEqual(numbers(light), [], "the engine's numbers");
  assert.deepEqual(hands(light), [], "the hand-over");
  for (const id of MINE) { const own = bootFilm(id); assert.deepEqual(flights(own.light, own, id), [], `the turns of ${id}`); }
  assert.deepEqual(springs(bootFilm("ols").light, bootFilm("ols")), [], "the spring");

  const box = vm.createContext({ window: {} });
  vm.runInContext(read("../assets/js/course-catalog.js"), box);
  const topics = vm.runInContext("window.TOPIC_META", box);
  const press = new URL(["..", "scripts", "build-mark.mjs"].join("/"), import.meta.url);
  if (existsSync(press)) { const { PEN } = await import(press.href), S = light.STROKE; assert.deepEqual([S.start, S.length, ...S.turns.map((q) => [...q])], [PEN.start, PEN.length, ...PEN.turns.map((q) => [q.by, q.at, q.spread])], "the letter at the end is the site's mark"); checks++; }
  assert.deepEqual([...light.IDEAS].map((q) => q.id).sort(), [...topics].map((c) => c.id).filter((id) => existsSync(new URL(`../assets/js/films/${id}.js`, import.meta.url))).sort(), "every course that has a film is an idea, once, and nothing else is"); checks++;
  for (const q of light.IDEAS) { assert.equal(q.href, `/lab/${COURSE_TOPICS.find((c) => c.id === q.id).slug}/`, `${q.id} leads to its course`); checks++; }
  const asked = ideas().map((r) => [r.id, r.href, r.name]), named = [...light.IDEAS].map((q) => [q.id, q.href, q.title]), agree = (list) => JSON.stringify(list) === JSON.stringify(asked);
  assert.ok(agree(named), "the front page and the engine count the courses in one order, so the idea of the day is one"); checks++;
  assert.ok(!agree([named[1], named[0], ...named.slice(2)]) && !agree(named.slice(1)), "two courses that changed places and a course left out are caught"); checks++;
}
{
  const size = (path) => gzipSync(readFileSync(new URL(path, import.meta.url)), { level: 9 }).length, engine = read("../assets/js/light.js");
  const listed = /(const IDEAS = Object\.freeze\()\[\[[\s\S]*?\]\](\.map)/, bare = gzipSync(engine.replace(listed, "$1[]$2"), { level: 9 }).length;
  assert.ok(listed.test(engine) && bare < 26240, `the engine weighs ${bare} bytes compressed, its list of courses apart`); checks++;
  for (const id of MINE) { assert.ok(size(`../assets/js/films/${id}.js`) < 12 * 1024, `the ${id} film weighs ${size(`../assets/js/films/${id}.js`)}`); checks++; }
  assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest|innerHTML|insertAdjacentHTML|eval\(/.test(engine), "the engine keeps nothing, asks nothing and writes no markup"); checks++;
  for (const id of MINE) { const film = read(`../assets/js/films/${id}.js`); assert.ok(!/localStorage|fetch\(|innerHTML|Math\.random|Date\.now|new Date/.test(film), `${id} is drawn from its seed alone`); checks++; }
}

const PLANTS = [
  ["numbers", "a stream seeded without its mixing", "h ^= h >>> 16; return h | 0;", "return h | 0;"],
  ["numbers", "sine before cosine", "spare = r * Math.sin(t);\n      return r * Math.cos(t);", "spare = r * Math.cos(t);\n      return r * Math.sin(t);"],
  ["numbers", "a variance over n", "return s / (v.length - 1); }", "return s / v.length; }"],
  ["numbers", "a slope's error over n", "const s2 = ssr / (n - 2);", "const s2 = ssr / n;"],
  ["numbers", "a far tail by subtraction", "if (x < 3) {", "if (x < 9) {"],
  ["numbers", "a t with one degree too few", "for (let k = odd ? 3 : 2; k <= df - 2; k += 2)", "for (let k = odd ? 3 : 2; k <= df - 4; k += 2)"],
  ["numbers", "half down", "digits.charCodeAt(point + d) >= 53", "digits.charCodeAt(point + d) > 53"],
  ["numbers", "a hyphen for a minus", "(v < 0 && n > 0n ? \"\\u2212\" : \"\")", "(v < 0 && n > 0n ? \"-\" : \"\")"],
  ["numbers", "an ease that starts with a push", "return t * t * t * (t * (6 * t - 15) + 10);", "return t;"],
  ["numbers", "an eye that tips the wrong way", "y - unit * (Y * cp + w * sp) * s", "y - unit * (Y * cp - w * sp) * s"],
  ["numbers", "a smooth line that overshoots", "s[i - 1] * s[i] <= 0 ? 0 : (a + b) / (a / s[i - 1] + b / s[i])", "(s[i - 1] + s[i]) / 2"],
  ["hands", "doubles instead of dark arrivals", "if (q >= L.length) m.k[q] = 0;", "if (q >= L.length) m.k[q] = 1;"],
  ["hands", "a group that forgets where it came from", "const src = typeof g.from === \"string\" ? g.from : g.name, L = old.groups.get(src);", "const src = g.name, L = old.groups.get(src);"],
  ["hands", "a hand-over that never lands", "p = ease((s - lag) / dur);", "p = Math.min(0.98, ease((s - lag) / dur));"],
  ["hands", "every light at once", "const lag = f0[a + 9] + (g.lag ?", "const lag = f0[a + 9] + (false ?"],
  ["hands", "colour that switches", "blend = p; }", "blend = 1; }"],
  ["hands", "lights thrown away at the turn", "} else for (const i of pool) orphans.push([i, null, -1]);", "}\n    pool.length = 0; orphans.length = 0;"],
];
const JUDGES = { numbers, hands }, alive = [];
for (const [judge, name, from, to] of PLANTS) { let bad; try { bad = JUDGES[judge](bootLight([[from, to]]).light); } catch (e) { if (e.code === "ERR_ASSERTION" && /no longer applies/.test(e.message)) throw e; bad = [String(e.message)]; } if (!bad.length) alive.push(name); }
assert.deepEqual(alive, [], "planted wrong builds that passed");
console.log(`\u2713 light: ${checks} assertions \u2014 the engine's numbers are scipy's, numpy's and Decimal's, every light of ${MINE.length} films flies from picture to picture without a leap, a loss or a double, ${PLANTS.length} planted wrong builds caught`);
