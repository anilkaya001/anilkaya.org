import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { apart } from "./lib/film-apart.mjs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { crossed, flights } from "./lib/film-flights.mjs";
import { boxesOf } from "./lib/film-proof.mjs";

const FILM = "design", read = (path) => readFileSync(new URL(path, import.meta.url));
if (process.argv.includes("--dump")) {
  const { flock, w, win, school, births } = bootFilm(FILM).film.data;
  writeFileSync(1, JSON.stringify({ sides: flock.tosses.map((q) => q.side.join("")), mark: [...w.mark], pay: [...win.pay], promise: [...w.promise], up: school.up.slice(0, school.m), down: school.up.slice(0, school.m).map((i) => school.mate[i]), births }));
  process.exit(0);
}

const want = JSON.parse(read("fixtures-film-design.json")), maker = createHash("sha256").update(read("gen-hands-c-fixtures.py")).digest("hex");
const ROOMS = ["phone", "desk", "wide", "figure"], close = (a, b, e = 0.02) => Math.abs(a - b) <= e;
const least = (h) => ({ ...SIZES.small, y: 454 - h, h });
let checks = 0;
class Miss extends Error {}

function judge(own, only = null) {
  const bad = [], t = (c, m) => { checks++; if (!c) { bad.push(m); if (only) throw new Miss(m); } }, { data: d, pure } = own.film, { fixed, signed, F, TONE } = own.light, one = (v) => fixed(v, 1), two = (v) => fixed(v, 2);
  const of = (pen, name) => pen.groups.get(name).at.map((i) => Array.from(pen.f.subarray(i * F, i * F + 9))), tag = (pen, id) => pen.tags.find((q) => q.id === id);
  const ruler = (pen, a, va, b, vb) => { const x = tag(pen, a).x, k = (tag(pen, b).x - x) / (vb - va); return (v) => x + (v - va) * k; };

  if (!only || only === "experiment") {
    t(d.flock.y.length === 302 && digest(d.flock.y, 1) === want.shares, "the 302 districts are the real ones, to the tenth of a point");
    t(near(d.flock.usual, want.usual, 1e-9) && digest(d.flock.gaps, 7) === want.gaps && near(d.flock.tosses[0].gap, want.first, 1e-9), "every toss gives the gap numpy finds between its halves");
    t(Math.abs(want.spread / want.usual - 1) < 0.08, "the 400 tosses scatter as the formula says");
    { const l = own.text("experiment"); t(l.figure === signed(want.first, 1) && l.say === `Nothing was done to anybody. The halves still lie ${one(-want.first)} points apart.` && l.note.includes(`usual gap is ${one(want.usual)}.`), "at rest the picture prints the gap of its own toss and the usual one"); }
    for (const [give, seen, luck] of want.give) {
      const l = own.text("experiment", undefined, { give }), said = one(Math.abs(seen)), at = `a programme of ${give.toFixed(1)}`;
      t(l.figure === signed(seen, 1) && l.s.luck === luck, `${at}: the gap in sight and how often luck does as much`);
      t(own.pic("experiment").figure(l.s).tone === (luck > 20 ? "amber" : "up"), `${at}: amber as long as luck does it more often than once in twenty`);
      if (give >= 0.05) t(said === "0.0" ? /stands level/.test(l.say) : seen < 0 ? /still looks worse/.test(l.say) : l.say.includes(`It lifts by ${one(give)}. You see ${said}`) && l.say.includes(luck > 4 ? `${Math.round(luck / 4)} times in 100` : luck ? `once in ${fixed(400 / luck)} tosses` : "luck never did as much"), `${at}: the sentence says what is seen: ${l.say}`);
      for (const size of ROOMS) {
        const pen = own.draw("experiment", SIZES[size], undefined, { give }), X = ruler(pen, "x-5", -5, "x5", 5), [n] = of(pen, "needle"), [b] = of(pen, "beam"), where = `${size}, ${at}`;
        t(close(n[2], X(seen)) && close(n[0], X(0)), `${where}: the needle points at the gap`);
        t(Math.abs((n[2] - n[0]) * (b[2] - b[0]) + (n[3] - n[1]) * (b[3] - b[1])) < 0.02 * Math.hypot(n[2] - n[0], n[3] - n[1]), `${where}: the needle stands square on the beam`);
        const hill = of(pen, "toss"), wide = [...new Set(hill.map((m) => m[0].toFixed(3)))].map(Number).sort((p, q) => p - q), col = Math.min(...wide.slice(1).map((v, i) => v - wide[i]));
        t(hill.length === 400 && hill.filter((m) => m[8] === TONE.amber).length === luck && hill.every((m, i) => Math.abs(m[0] - X(d.flock.gaps[i])) <= col / 2 + 0.01), `${where}: each toss stands at its gap, and those as far out as the needle are lit`);
        const lights = of(pen, "district"), pans = [-1, 1].map((q) => lights.filter((_, i) => (d.flock.tosses[0].side[i] ? -1 : 1) === q)), ends = [b[0], b[2]];
        t(pans.every((p, k) => p.length === 151 && close(p.reduce((a, m) => a + m[0], 0) / 151, ends[k], 0.05)), `${where}: 151 districts hang under each end`);
        const gift = of(pen, "gift").map((m) => m[1] - m[3]), full = own.draw("experiment", SIZES[size], undefined, { give: 9 });
        t(gift.every((h) => close(h, give / 9 * (of(full, "gift")[0][1] - of(full, "gift")[0][3]))), `${where}: the programme is drawn as high as it is`);
      }
    }
  }

  if (!only || only === "jump") {
    t(want.world < 1e-6 && want.marks.every((v, k) => near(d.w.mark[100 + 200 * k], v, 1e-6)), "the marks are the quantiles of the exam's law");
    t(Math.abs(want.noise[0]) < 0.01 && Math.abs(want.noise[1] - 1) < 0.01, "luck in the pay has mean zero and its stated size");
    for (const [h, gap, lo, hi, n, lose, win] of want.near) {
      const l = own.text("jump", undefined, { near: h }), at = `a window of ${h}`, holds = lo <= 3 && hi >= 3;
      t(l.figure === signed(gap, 1) && l.note.includes(`${fixed(n)} simulated pupils, 95% interval ${one(lo)} to ${one(hi)}.`), `${at}: the gap and its interval: ${l.figure}, ${l.note}`);
      t(holds === (own.pic("jump").figure(l.s).tone === "up") && holds === /adds 3\.0 there/.test(l.say) && (h > 59 ? l.say === `Winners earn ${one(gap)} thousand more. The scholarship did not do all this.` : l.say.includes(`: ${one(gap)}.`)), `${at}: the truth is claimed only where the interval holds it`);
      for (const size of ROOMS) {
        const pen = own.draw("jump", SIZES[size], undefined, { near: h }), X = ruler(pen, "x20", 20, "x100", 100), gate = of(pen, "gate"), dust = of(pen, "dust"), step = 4000 / dust.length, who = (i) => step / 2 + i * step, where = `${size}, ${at}`;
        const y0 = dust[0][1], y1 = dust.at(-1)[1], p0 = d.win.pay[who(0)], p1 = d.win.pay[who(dust.length - 1)], Y = (v) => y0 + (v - p0) * (y1 - y0) / (p1 - p0);
        t(close(gate[0][0], X(60 - h)) && close(gate[1][0], X(Math.min(100, 60 + h))), `${where}: the gates stand where the window ends`);
        t(dust.every((m, i) => close(m[0], X(d.w.mark[who(i)]), 0.05) && close(m[1], Y(d.win.pay[who(i)]), 0.05)), `${where}: every light is a pupil at his mark and his pay`);
        const mean = of(pen, "mean"), [g] = of(pen, "gap"), [r] = of(pen, "truth");
        t(close(mean[0][1], Y(lose), 0.05) && close(mean[1][1], Y(win), 0.05) && close(g[1], mean[0][1], 1e-3) && close(g[3], mean[1][1], 1e-3), `${where}: the two steps are the means of the two sides`);
        t(close(r[1], Y(lose + 3), 0.05), `${where}: the dashed line lies 3.0 above those without the money`);
      }
    }
    t(["9.6", "3.9", "3.3"].every((v, k) => own.text("jump", undefined, { near: [60, 5, 2][k] }).figure === "+" + v) && own.text("jump").figure === "+3.3", "the three gaps the lesson prints");
  }

  if (!only || only === "proof") {
    t(d.school.below === want.beside[0] && d.school.above === want.beside[1] && want.beside.join() === "156,153", "156 and 153 pupils stand beside the line");
    for (const [u, k, pay, mum, bars, means, l0, r0] of want.swaps) {
      const l = own.text("proof", undefined, { swap: u }), q = l.s.q, at = `${k} swaps`;
      t(l.s.done === k && near(q.pay.gap, pay, 1e-7) && near(q.mum.gap, mum, 1e-7) && digest(q.n, 0) === bars && digest(q.mum.mean, 7) === means, `${at}: both jumps are those of the weighted lines statsmodels fits`);
      t(l.figure === signed(pay, 1) && (k ? l.say === `${k === 1 ? "One promising pupil took the mark of a weak one" : `${k} promising pupils took the marks of weak ones`}. No bar moves. ${mum < 0.25 ? "Nobody can tell." : "The mothers\u2019 schooling jumps."}` : /nothing jumps/.test(l.say)), `${at}: the figure and the sentence: ${l.figure}, ${l.say}`);
      for (const size of ROOMS) {
        const pen = own.draw("proof", SIZES[size], undefined, { swap: u }), X = ruler(pen, "x50", 50, "x70", 70), dots = of(pen, "mothers"), where = `${size}, ${at}`, rest = own.draw("proof", SIZES[size]), a = of(rest, "mothers")[0][1], c = of(rest, "mothers")[19][1], M = (v) => a + (v - want.means[0]) * (c - a) / (want.means[19] - want.means[0]);
        const [g] = of(pen, "gap"), sides = of(pen, "sides");
        t((tag(pen, "gap").o.k > 0) === mum >= 0.25, `${where}: the mothers' gap is named as soon as the sentence says that they tell`);
        const said = boxesOf(pen.tags, SIZES[size]).find((q) => q.text === tag(pen, "gap").text);
        t(!said || dots.every((m) => m[0] < said.x0 - 1 || m[0] > said.x1 + 1 || m[1] < said.y0 - 1 || m[1] > said.y1 + 1), `${where}: the mothers' gap is written beside their lights, not over them`);
        t(dots.every((m, i) => close(m[0], X(50.5 + i)) && close(m[1], M(q.mum.mean[i]), 0.05)), `${where}: every dot is the mean of its mark`);
        t(close(g[1], M(l0), 0.05) && close(g[3], M(r0), 0.05) && close(sides[0][3], M(l0), 0.05) && close(sides[1][1], M(r0), 0.05) && close(g[0], X(60)), `${where}: the gap runs from one line to the other, at the mark of 60`);
        if (u === 1) {
          const seat = (q) => of(own.draw("proof", SIZES[size], undefined, { swap: q }), "dust").map((m) => [m[0], m[1]]), sort = (v) => [...v].sort((p, c) => p[0] - c[0] || p[1] - c[1]), was = seat(0), now = seat(1), a0 = sort(was), a1 = sort(now), full = new Array(20).fill(0);
          for (const m of now) full[Math.floor((m[0] - X(50)) / (X(51) - X(50)))] += 1;
          t(a0.every((m, i) => close(m[0], a1[i][0]) && close(m[1], a1[i][1])) && full.every((v, i) => v === want.bars[i]), `${where}: after the last swap the lights fill the same seats, and each bar holds its pupils`);
          t(d.school.all.filter((i, n) => d.school.turn[i] < d.school.m && was[n][0] < X(60) && now[n][0] > X(60)).length === k, `${where}: ${k} of them came over the line`);
        }
      }
    }
    { const l = own.text("proof"), z = own.text("proof", undefined, { swap: 0 }); t(l.figure === "+6.2" && z.figure === "0.0" && one(l.s.q.mum.gap) === "2.8", "the lesson's false jump of 6.2 and the mothers' 2.8 years"); }
  }

  if (!only || only === "synthetic") {
    t(digest([d.births.own, ...d.births.donors].flat(), 3) === want.births, "the births are the World Bank's");
    t(near(want.ghost.Hungary, 0.39469, 1e-4) && near(want.ghost.Latvia, 0.15293, 1e-4) && near(want.ghost["Russian Federation"], 0.45239, 1e-4) && own.text("synthetic", undefined, null).s.mix.every((v, i) => near(v, Object.values(want.ghost)[i], 1e-4)), "at rest the ghost is the best mixture of all the countries, and only three have a share");
    const floor = two(want.floor);
    want.mixes.forEach(([h, l, miss, gap, home]) => {
      const q = own.text("synthetic", undefined, { h, l }), at = `a mixture of ${h.toFixed(2)} and ${l.toFixed(2)}`;
      t(near(q.s.q.miss, miss, 1e-9) && near(q.s.q.gap, gap, 1e-9) && q.figure === signed(gap, 2) && gap >= want.floor - 1e-9 && q.note.includes(`nearer than ${floor}.`), `${at}: how far it misses before and in 1967`);
      t(miss >= 0.0555 ? q.say === `This ghost already missed by ${two(miss)} before the ban. Births still leap by ${two(gap)}.` : q.say === `Romania bans abortion. Births leap ${two(gap)} above its ghost, a mixture of three countries.` && q.note.includes(`From 1993 to 2010 they stay within ${two(home)}.`), `${at}: ${q.say} ${q.note}`);
      for (const size of ROOMS) {
        const pen = own.draw("synthetic", SIZES[size], undefined, { h, l }), dots = of(pen, "dot"), own0 = d.births.own, a = dots[0][1], c = dots[7][1], Y = (v) => a + (v - own0[0]) * (c - a) / (own0[7] - own0[0]), where = `${size}, ${at}`, [g] = of(pen, "gap"), ghost = q.s.q.ghost;
        t(dots.every((m, k) => close(m[1], Y(own0[k]), 0.05)) && of(pen, "ghost").every((m, k) => close(m[1], Y(ghost[k]), 0.05)), `${where}: both lines are drawn to one scale`);
        t(close(g[1], Y(ghost[7]), 0.05) && close(g[3], Y(own0[7]), 0.05), `${where}: the gap of 1967 is as long as it is`);
        t(of(pen, "miss").every((m, k) => close(m[1], Y(own0[k]), 0.05) && close(m[3], Y(ghost[k]), 0.05)), `${where}: seven years, seven misses`);
        const map = of(pen, "map"), me = of(pen, "me")[0], mix = [h, l, 1 - h - l];
        t([0, 1].every((k) => close(me[k], map.slice(0, 3).reduce((s, m, i2) => s + m[k] * mix[i2], 0), 0.05)), `${where}: the light stands at the mixture`);
      }
    });
    t(own.text("synthetic").figure === "+1.67" && floor === "1.62", "the lesson's 1.67, and 1.62 at the least");
  }

  if (!only || only === "sdid") {
    t(pure.LOVES.every((v, i) => near(v, want.loves[i], 1e-9)) && pure.HEAT.every((v, i) => v === want.heat[i]), "towns and summers are the lesson's");
    for (const [love, heat, wide, high, whole, wt, vt] of want.sides) {
      const dx = Math.round(100 * wide) / 100, dy = Math.round(10 * high) / 10, area = dx * dy, l = own.text("sdid", undefined, { love, heat }), at = `sides of ${dx.toFixed(2)} and ${dy.toFixed(1)}`;
      t(l.figure === signed(area, 2) && [0, 14, 29].every((i, k) => near(l.s.wt[i], wt[k], 1e-6)) && [0, 5, 13].every((i, k) => near(l.s.vt[i], vt[k], 1e-6)), `${at}: the area, and the weights that close a side`);
      t(dx && dy ? l.say === "The law does nothing. A town that loves heat met hotter summers." : l.figure === "0.00" && (dx ? /^Compare these summers with summers as hot/ : dy ? /^Compare it with towns that love heat as much/ : /^Both sides are closed/).test(l.say), `${at}: ${l.say}`);
      for (const size of ROOMS) {
        const pen = own.draw("sdid", SIZES[size], undefined, { love, heat }), said = tag(pen, "area"), town = of(pen, "town"), sum = of(pen, "summer"), box = of(pen, "sides"), me = of(pen, "me")[0], fat = town.map((m, i) => [l.s.wt[i], m[4]]).sort((a, c) => a[0] - c[0]), where = `${size}, ${at}`, kx = (town[29][0] - town[0][0]) / (want.loves[29] - want.loves[0]), ky = (sum[0][1] - sum[5][1]) / (want.heat[5] - want.heat[0]);
        t(close(Math.abs((box[0][2] - box[0][0]) * (box[1][3] - box[1][1])) / kx / ky, whole, 2e-3) && close(me[0], town[0][0] + (love - want.loves[0]) * kx) && close(me[1], sum[0][1] - (heat - want.heat[0]) * ky), `${where}: the rectangle has the area of the false effect, and the finger holds its corner`);
        t(!said || signed(said.text.split(" \u00d7 ").reduce((p, v) => p * v, 1), 2) === l.figure, `${where}: ${said && said.text} is not ${l.figure}`);
        t(fat.every((q, i) => !i || q[1] >= fat[i - 1][1] - 1e-6), `${where}: a town that counts for more is drawn larger`);
      }
    }
    t(own.text("sdid").figure === "+1.98" && two(want.sides[0][2]) === "0.62" && one(want.sides[0][3]) === "3.2", "the lesson's 0.62 times 3.2");
    for (let i = 0; i <= 40; i++) for (const heat of [2.8, 4.13, 5.97]) { const l = own.text("sdid", undefined, { love: 1.4 - i / 65, heat }), [p, q] = [two(l.s.dx), one(l.s.dy)]; t(l.figure === signed(p * q, 2) && (l.figure === "0.00") === /nothing is left|One would/.test(l.say), `${p} times ${q} is printed as ${l.figure}: ${l.say}`); }
  }

  const grip = { experiment: want.give.map(([give]) => ({ give })), jump: want.near.map(([near]) => ({ near })), proof: want.swaps.map(([swap]) => ({ swap })), synthetic: want.mixes.map(([h, l]) => ({ h, l })), sdid: want.sides.map(([love, heat]) => ({ love, heat })) };
  if (only) for (const name of Object.keys(grip)) if (name !== only) delete grip[name];
  for (const [name, list] of Object.entries(grip)) for (const held of list) for (const [size, b] of Object.entries(SIZES)) {
    if (b.bare) continue;
    const h = own.pic(name).touch, s = own.at(name, undefined, held), [x, y] = h.at(s, b), back = h.of(x, y, s, b), got = typeof back === "number" ? { [h.key]: back } : back, [mx, my] = of(own.draw(name, b, undefined, held), "me")[0];
    t(Object.entries(held).every(([k, v]) => Math.abs(got[k] - v) < 1e-6), `${size}, ${name}: the finger at ${JSON.stringify(held)} gives back ${JSON.stringify(got)}`);
    t(close(mx, x, 0.05) && close(my, y, 0.05) && x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.H - 12, `${size}, ${name}: the light that moves lies under the finger, inside the picture`);
  }
  for (const [name, list] of Object.entries(grip)) for (const held of [null, ...list]) for (const size of [...ROOMS, "small", "low", "least", "short"]) {
    const room = SIZES[size] || least(size === "short" ? 226 : name === "proof" ? 122 : 144), pen = own.draw(name, room, undefined, held), [x, y] = of(pen, "me")[0], boxes = boxesOf(pen.tags, room), cut = crossed(own.light, pen, boxes), hid = boxes.filter((q) => Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.y0 - y, 0, y - q.y1)) < (held ? 14 : 18));
    t(!hid.length, `${size}, ${name}${held ? " at " + JSON.stringify(held) : ""}: the ring round the light lies on ${hid.map((q) => q.text).join(", ")}`);
    const met = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((c) => a.y1 > c.y0 + 1 && c.y1 > a.y0 + 1 && a.x1 > c.x0 && c.x1 > a.x0).map((c) => `${a.text} and ${c.text}`));
    t(size !== "short" || !met.length, `${size}, ${name}${held ? " at " + JSON.stringify(held) : ""}: words lie on each other: ${met.join(", ")}`);
    t(!cut.length, `${size}, ${name}${held ? " at " + JSON.stringify(held) : ""}: a line runs through ${cut.join(", ")}`);
  }
  const rows = (text, px, wide) => { let n = 1, x = 0; for (const word of text.split(" ")) { const w = word.length * px * 0.5; if (x && x + w > wide) { n += 1; x = 0; } x += w + px * 0.26; } return n; }, tall = (l) => [rows(l.say, 24.5, 588) + rows(l.note, 14, 728), rows(l.say, 20, 342) + rows(l.note, 13, 342)];
  for (const [name, list] of Object.entries(grip)) { const rest = tall(own.text(name)); for (const held of list) { const l = own.text(name, undefined, held); t(tall(l).every((n, k) => n <= rest[k]), `${name} at ${JSON.stringify(held)}: more lines than the picture keeps room for: ${l.say}`); } }
  for (const p of own.film.pictures) if (!only || only === p.id) for (let k = 0; k <= 40; k++) for (const line of (({ figure, kind, say, note }) => [figure, kind, say, note])(own.text(p.id, p.hold * k / 40))) t(!/undefined|NaN|null|Infinity|-\d|\u22120(\.0+)?(?![\d.])/.test(line), `${p.id} at ${p.hold * k / 40}: ${line}`);
  if (!only) bad.push(...lint(own), ...flights(own));
  return bad;
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.ok(gzipSync(read("../assets/js/films/design.js"), { level: 9 }).length < 12 * 1024, "the film is lighter than 12 KB");
assert.deepEqual(judge(bootFilm(FILM)).slice(0, 40), [], "the film of experiments and quasi-experiments");

const PLANTS = [
  ["experiment", "halves that are not halves", "side[o[i]] = 1; a += y[o[i]]; } else b += y[o[i]];", "side[o[i]] = 1; a += y[o[i]]; } else if (i > HALF) b += y[o[i]];"],
  ["experiment", "luck counted on one side only", "gaps.filter((v) => isFar(v, seen))", "gaps.filter((v) => v >= Math.abs(seen) - 1e-9)"],
  ["experiment", "a beam that tilts less than its needle", "turn = Math.atan(S * seen / deep)", "turn = Math.atan(0.8 * S * seen / deep)"],
  ["experiment", "a programme nobody weighs", "* (s.free > 0 ? 1 - swing : 0) + s.give;", "* (s.free > 0 ? 1 - swing : 0) + 0.9 * s.give;"],
  ["experiment", "a hill of other tosses", "g.X(-8) + (heap.col[i] + 0.5) * w", "g.X(8) - (heap.col[i] + 0.5) * w"],
  ["jump", "a window with one wall", "part(since(mark, LINE - h), line)", "part(0, line)"],
  ["jump", "an interval with half its error", "Math.sqrt(win.v / win.n + lose.v / lose.n)", "Math.sqrt(win.v / win.n)"],
  ["jump", "a truth that is always held", "s.held3 = s.q.lo <= TRUTH && s.q.hi >= TRUTH", "s.held3 = s.q.lo <= TRUTH + 0.2"],
  ["jump", "a truth measured from the winners", "const t = low - (Y(20) - Y(20 + TRUTH))", "const t = high - (Y(20) - Y(20 + TRUTH))"],
  ["jump", "a gate through the figure", "right < 0 ? X(c) + 9 * p.z : x + 12 * p.z", "x + 12 * p.z"],
  ["jump", "a gate through the truth's own words", "left < 0 ? X(a) : x)", "x)"],
  ["proof", "pay that follows the mark and not the pupil", "pay[c] += without(mark[i]) + 4 * promise[i];", "pay[c] += without(mark[turn[i] < done ? mate[i] : i]) + 4 * promise[i];"],
  ["proof", "a figure written over the lights it speaks of", "Math.min(g.M(12) + 18 * p.z, g.top - 28 * p.z)", "g.M((l[0] + r[0]) / 2)"],
  ["proof", "mothers who tell before anything shows", "s.q.mum.gap < 0.25", "s.q.mum.gap < 0"],
  ["proof", "far marks that weigh as much as near ones", "n[from + c] * (1 - Math.abs(a) / 10)", "n[from + c]"],
  ["proof", "a pupil who swaps and stays", "p.point(x, y, { r: far,", "p.point(q.up[j] === i ? spot(i)[0] : x, y, { r: far,"],
  ["synthetic", "a country written over a year", "b.h > b.w * 0.95", "b.h > b.w * 0.8"],
  ["synthetic", "a ghost judged on 1967 as well", "own.slice(0, 7).reduce((a, v, t) => a + (v - ghost[t]) ** 2, 0) / 7", "own.slice(0, 8).reduce((a, v, t) => a + (v - ghost[t]) ** 2, 0) / 8"],
  ["synthetic", "a light that names other shares than it mixes", "h * at[0][k] + l * at[1][k] + (1 - h - l) * at[2][k]", "l * at[0][k] + h * at[1][k] + (1 - h - l) * at[2][k]"],
  ["synthetic", "hairs that end at the wrong line", "p.beam(g.X(t), g.Y(own[t]), g.X(t), g.Y(ghost[t]), { tone: \"amber\"", "p.beam(g.X(t), g.Y(own[t]), g.X(t), g.Y(donors[0][t]), { tone: \"amber\""],
  ["sdid", "weights that do not reach their mean", "for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2; if (mean(at(m)) < want)", "for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2; if (mean(at(m)) < 0.98 * want)"],
  ["sdid", "a rectangle whose side ends too low", "y1 = g.Y(LATER), x = g.X(s.love)", "y1 = g.Y(LATER - 0.4), x = g.X(s.love)"],
  ["sdid", "a product that is not the product of its printed sides", "s.dx = Math.round(100 * Math.max(0, OWN - s.love)) / 100;", "s.dx = Math.max(0, OWN - s.love);"],
  ["experiment", "a finger that forgets where the needle rests", "(x - g.cx) / g.S - s.flock.tosses[0].gap", "(x - g.cx) / g.S"],
];
const alive = [];
for (const [picture, name, from, to] of PLANTS) {
  const own = bootFilm(FILM, [[from, to]]);
  let bad = "";
  try { judge(own, picture); } catch (e) { if (!(e instanceof Miss)) throw new Error(`${name}: the planted build breaks down instead of failing a check: ${e.message}`); bad = e.message; }
  if (process.env.SHOW) console.log(name, "|", bad);
  if (!bad) alive.push(name);
}
assert.deepEqual(alive, [], "planted wrong builds that passed");
const rooms = apart(FILM, [["two countries whose names lie on each other", "i && sm ? 34 : 17", "17"]]);
console.log(`\u2713 film-design: ${checks} assertions \u2014 every figure of the film is the one numpy, scipy and statsmodels compute, and what is drawn is as long as what is printed; ${PLANTS.length + 1} planted wrong builds caught, no word meets another in ${rooms} rooms`);
