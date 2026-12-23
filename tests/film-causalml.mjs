import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { apart } from "./lib/film-apart.mjs";
import { bootFilm, digest, lint, near, SIZES } from "./lib/film-boot.mjs";
import { crossed, flights } from "./lib/film-flights.mjs";
import { boxesOf } from "./lib/film-proof.mjs";

const FILM = "causalml", read = (path) => readFileSync(new URL(path, import.meta.url));
if (process.argv.includes("--dump")) {
  const { film, light } = bootFilm(FILM), { office, land, campaign } = film.data, g = light.rng(film.pure.SEED);
  const people = Array.from({ length: film.pure.STUDIES }, () => film.pure.people(g)), col = (k) => office.who.map((q) => q[k]);
  writeFileSync(1, JSON.stringify({ people, who: { u: col("u"), last: col("last"), luck: col("luck"), pay: col("pay") }, maps: land.maps.map((m) => m.map((q) => [q.x, q.y, q.k, q.pay])), sent: campaign.sent.map((v) => [...v]), said: campaign.said.map((v) => [...v]) }));
  process.exit(0);
}

const want = JSON.parse(read("fixtures-film-causalml.json")), maker = createHash("sha256").update(read("gen-hands-c-fixtures.py")).digest("hex");
const ROOMS = ["phone", "desk", "wide", "figure"], close = (a, b, e = 0.02) => Math.abs(a - b) <= e;
const least = (h) => ({ ...SIZES.small, y: 454 - h, h });
let checks = 0;
class Miss extends Error {}

function judge(own, only = null) {
  const bad = [], t = (c, m) => { checks++; if (!c) { bad.push(m); if (only) throw new Miss(m); } }, { data: d, pure } = own.film, { fixed, signed, pct, F, TONE } = own.light, one = (v) => fixed(v, 1), two = (v) => fixed(v, 2);
  const of = (pen, name) => pen.groups.get(name).at.map((i) => Array.from(pen.f.subarray(i * F, i * F + 9))), tag = (pen, id) => pen.tags.find((q) => q.id === id), lit = (m) => m[5] + m[6] > 1e-3;

  if (!only || only === "selection") {
    const all = d.studies.all;
    t(all.length === 1000 && digest([...all.map((q) => q.kept), ...all.map((q) => q.lost), ...all.map((q) => q.loud)], 7) === want.studies && want.regressions < 1e-7, "both regressions of every study are the ones numpy and statsmodels find");
    t(want.draws.every((p) => p > 0.01), "the studies are drawn from the law of 200 people");
    for (const [price, close1, lost, heap] of want.prices) {
      const l = own.text("selection", undefined, { price }), at = `a bar at ${price}`;
      t(l.s.q.near === close1 && l.s.q.lost === lost && l.figure === fixed(close1) && heap.every((n, i) => n === l.s.q.heap[i]), `${at}: how many studies drop the column, and how many come near the truth`);
      t(l.say === (lost > 940 ? `${fixed(lost)} studies dropped the column. They agree, and they are wrong.` : `One study in ${fixed(1000 / close1)} sees that the course does nothing. ${lost ? `${fixed(lost)} dropped a column that looked useless.` : "All of them keep the column."}`), `${at}: ${l.say}`);
      for (const size of ROOMS) {
        const pen = own.draw("selection", SIZES[size], undefined, { price }), dots = of(pen, "study"), bars = of(pen, "bar"), line = of(pen, "twice"), where = `${size}, ${at}`, x0 = tag(pen, "x-0.3").x, x1 = tag(pen, "x0.3").x, X = (v) => x0 + (v + 0.3) / 0.6 * (x1 - x0), [bar] = of(pen, "price");
        const a = dots.findIndex((_, i) => all[i].loud === Math.max(...all.map((q) => (q.loud < 5.4 ? q.loud : 0)))), c = dots.findIndex((_, i) => all[i].loud === Math.min(...all.map((q) => q.loud))), Y = (v) => dots[c][1] + (Math.min(v, 5.4) - all[c].loud) * (dots[a][1] - dots[c][1]) / (all[a].loud - all[c].loud);
        t(dots.every((m, i) => close(m[1], Y(all[i].loud), 0.05) && (all[i].loud > price ? close(m[0], X(all[i].kept), 0.05) : price - all[i].loud >= 0.3 ? close(m[0], X(all[i].lost), 0.05) : true)), `${where}: every light is a study, as high as its column is loud, at the answer it gives`);
        t(close(bar[1], Y(price), 0.05) && dots.every((m, i) => (m[8] === TONE.up) || (m[8] === TONE.amber) === all[i].loud <= price), `${where}: the bar parts those that keep the column from those that drop it`);
        const tall = bars.map((m) => m[1] - m[3]), unit = tall.reduce((q, v) => q + v, 0) / heap.reduce((q, v) => q + v, 0), full = own.draw("selection", SIZES[size], undefined, { price: 0 });
        t(tall.every((h, i) => close(h, unit * heap[i], 0.03)) && close(unit, of(full, "bar").reduce((q, m) => q + m[1] - m[3], 0) / want.prices[0][3].reduce((q, v) => q + v, 0), 1e-3), `${where}: the bars count the studies, to one scale`);
        t(line.every((m, i) => close(bars[i][1] - m[1], unit * want.prices[0][3][i], 0.03)), `${where}: asked twice, no study drops the column`);
        t(bars.filter((m) => m[8] === TONE.up).length === 4 && dots.filter((m) => m[8] === TONE.up).length === close1, `${where}: the four bars near the truth are lit, and as many studies as the figure counts`);
      }
    }
    const rest = own.text("selection");
    t(rest.figure === "40" && /^One study in 25 /.test(rest.say) && /^One study in 3 /.test(own.text("selection", undefined, { price: 0 }).say), "one study in 25 after one look, one in three after two, as in the lesson");
    [0, 1.5, 2.5].forEach((price, k) => { const p = want.fresh[k]; t(Math.abs(d.studies.at(price).near / 1000 - p) < 3.5 * Math.sqrt(p * (1 - p) / 1000), `a bar at ${price}: 20,000 fresh studies in numpy come near as often, ${p}`); });
  }

  if (!only || only === "orthogonal") {
    t(near(d.law.most, want.most, 2e-5) && Math.abs(want.brute[0] - want.forecasts[5][1]) < 0.01 && Math.abs(want.brute[1] - want.forecasts[5][2]) < 0.01, "the law is the integral of scipy, and four million simulated people agree");
    for (const [left, a, c] of want.forecasts) {
      const l = own.text("orthogonal", undefined, { left }), at = `${Math.round(100 * left)}% of the mistakes`;
      t(near(l.s.a, a, 2e-5) && near(l.s.c, c, 2e-5) && l.figure === two(c), `${at}: what one forecast misses and what two miss`);
      t(left > 0.995 ? /knows nothing\. One forecast or two, the miss is the same/.test(l.say) && two(a) === two(c) : left < 0.005 ? /are exact/.test(l.say) : l.say === `${pct(left)} of both mistakes is left. Multiplied they cost ${two(c)}, one alone ${two(a)}.`, `${at}: ${l.say}`);
      for (const size of ROOMS) {
        const pen = own.draw("orthogonal", SIZES[size], undefined, { left }), [slope] = of(pen, "once"), curve = of(pen, "twice"), [miss] = of(pen, "miss"), [plane] = of(pen, "plane"), [floor] = of(pen, "floor"), where = `${size}, ${at}`, unit = (floor[1] - slope[1]) / want.most, X = (q) => slope[2] + (slope[0] - slope[2]) * q;
        t(close(miss[1] - miss[3], unit * c, 0.03) && close(floor[1] - plane[1], unit * a, 0.03) && close(miss[0], X(left)) && close(plane[0], X(left)), `${where}: both misses stand on the floor to one scale`);
        t(close(slope[3], floor[1]) && curve.length === 60 && curve.every((m, i) => { const q = 1 - i / 60; return close(floor[1] - m[1], unit * q * q * want.most / ((want.forecasts[25][2] * 0 + 1) * (1 - shareOf(want) + q * q * shareOf(want))), 0.05 * SIZES[size].h / 300 + 0.03); }), `${where}: one line comes down straight, the other lands level`);
        const age = of(pen, "age"), true0 = age[18][1], flat = own.draw("orthogonal", SIZES[size], undefined, { left: 1 }), gap = of(flat, "age").map((m) => m[3] - m[1]);
        t(close(true0, of(flat, "age")[18][1]) && age.every((m, i) => close(m[3] - m[1], left * gap[i], 0.03)), `${where}: both forecasts are wrong by that share of their whole curve`);
        const many = age.length / 2, law = [(u) => 1 - u * u, (u) => 1 / (1 + Math.exp(-1.5 * (3 * u * u - 1)))];
        t(law.every((f, k) => age.slice(k * many, (k + 1) * many).every((m, i, q) => { const u = 2 * i / (many - 1) - 1; return close((m[1] - q[0][1]) * (f(0) - f(-1)), (q[(many - 1) / 2][1] - q[0][1]) * (f(u) - f(-1)), 0.05); })), `${where}: one inset is pay by age, the other the chance to go`);
      }
    }
    t(own.text("orthogonal").figure === two(want.forecasts[5][2]) && want.forecasts[5][0] === 0.2, "at rest a fifth of the mistakes is left");
  }

  if (!only || only === "robust") {
    t(want.office.every((p) => p > 0.005), "ages, last pay, chance and noise come from the laws the lesson names");
    for (const [pull, stayed, voices, share, loud, answer, weights] of want.pulls) {
      const l = own.text("robust", undefined, { pull }), q = l.s.q, at = `strength ${pull}`;
      t(q.stayed === stayed && near(q.voices, voices, 1e-8) && near(q.share, share, 1e-8) && q.loud === loud && near(q.answer, answer, 1e-7) && digest(q.w, 6) === weights, `${at}: voices, the loudest and the weighted answer are numpy's`);
      t(l.figure === fixed(voices) && l.kind === `Voices left among ${fixed(stayed)} who stayed` && (pull < 0.02 ? l.say.includes(`${fixed(stayed)} stay, and each has one voice`) : l.say === `${fixed(stayed)} stayed and speak like ${fixed(voices)}. ${share < 0.1 ? "The few of a rare age speak for many." : `This unlucky office finds ${one(answer)}, the truth is 1.0.`}`), `${at}: ${l.figure}, ${l.say}`);
      t(l.note.startsWith("Simulated") && /half of all such offices keep over 160 voices\.$/.test(l.note) === share >= 0.1 && (share < 0.1 || voices < 160), `${at}: the note calls the office unlucky where it keeps fewer voices than half of such offices do: ${l.note}`);
      for (const size of ROOMS) {
        const pen = own.draw("robust", SIZES[size], undefined, { pull }), crowd = of(pen, "crowd"), rule = of(pen, "rule"), where = `${size}, ${at}`, x0 = tag(pen, "x20").x, x1 = tag(pen, "x60").x, X = (u) => x0 + (u + 1) / 2 * (x1 - x0);
        t(crowd.every((m, i) => close(m[0], X(d.office.who[i].u), 0.05)) && crowd.every((m, i) => near(m[4] / crowd[0][4], Math.sqrt(q.w[i] / q.w[0]), 1e-4)), `${where}: a light stands at its age and covers an area as large as its weight`);
        let wrong = 0;
        crowd.forEach((m, i) => { const k = Math.min(69, Math.max(0, Math.floor((m[0] - x0) / (x1 - x0) * 70))), r = rule[k], y = r[1] + (r[3] - r[1]) * (m[0] - r[0]) / (r[2] - r[0]); if ((m[1] > y) !== Boolean(q.went[i]) && Math.abs(m[1] - y) > 0.004 * SIZES[size].h) wrong += 1; });
        t(wrong === 0 && crowd.every((m, i) => (m[8] === TONE.teal) === Boolean(q.went[i])), `${where}: who went lies under the rule, who stayed above it (${wrong} on the wrong side)`);
        const under = boxesOf(pen.tags, SIZES[size]).filter((c) => crowd.some((m) => Math.hypot(Math.max(c.x0 - m[0], 0, m[0] - c.x1), Math.max(c.y0 - m[1], 0, m[1] - c.y1)) < m[4]));
        t(!under.length, `${where}: a person stands under ${under.map((c) => c.text).join(", ")}`);
      }
    }
    t(want.offices[0][0] <= want.pulls.find((q) => q[3] >= 0.1)[0] && want.offices.every(([, half, over]) => half > 160 && over > 0.5) && want.offices[2][1] < 176 && want.offices[2][3] < 0.05, "8,000 fresh offices in numpy: half of them keep over 160 voices, and fewer than one in twenty is as poor as this one");
    const l = own.text("robust");
    t(l.figure === "7" && l.say === "1,100 stayed and speak like 7. This unlucky office finds 2.4, the truth is 1.0." && /^one person: 3[4-6]%$/.test(tag(own.draw("robust", SIZES.phone), "loud").text), `the lesson's 1,100 people who speak like seven, one of them for a third: ${l.kind}, ${l.figure}, ${l.say}`);
  }

  if (!only || only === "honest") {
    t(d.land.cells.every((m, k) => digest(m, 7) === want.maps[k]) && d.land.best.every((v, k) => near(v, want.best[k])), "both maps are the regressions of pay on the coin inside each ring, and the brightest place is found");
    t(want.whole.every((v) => Math.abs(v - 1) < 0.35), "in both halves the course adds about one");
    want.rings.forEach(([x, y, n, a, m, c], i) => {
      const held = { x, y }, l = own.text("honest", undefined, held), at = `a ring at ${x.toFixed(2)}, ${y.toFixed(2)}`;
      t(l.s.q[0].n === n && l.s.q[1].n === m && near(l.s.q[0].gain, a, 1e-7) && near(l.s.q[1].gain, c, 1e-7), `${at}: both gains`);
      t(l.figure === signed(a, 1) && l.say === `Everybody gains exactly 1.0. In this ring one half shows ${one(a)}, the other ${one(c)}.`, `${at}: ${l.figure}, ${l.say}`);
      if (i) t(a <= want.rings[0][3] + 0.75, `${at}: no place shows much more than the brightest cell`);
      for (const size of ROOMS) {
        const pen = own.draw("honest", SIZES[size], undefined, held), cells = of(pen, "cell"), ring = of(pen, "ring"), where = `${size}, ${at}`, me = of(pen, "me")[0], step = cells[1][0] - cells[0][0], side = step * 14 / 0.8, x0 = cells[0][0] - 0.1 * side, y0 = cells[0][1] + 0.1 * side;
        t(close(me[0], x0 + x * side, 0.05) && close(me[1], y0 - y * side, 0.05), `${where}: the light stands where the ring is`);
        t(ring.length === 96 && ring.slice(0, 48).every((q) => close(Math.hypot(q[0] - me[0], q[1] - me[1]), 0.2 * side, 0.08)) && close(ring[48][0] - ring[0][0], cells[225][0] - cells[0][0], 0.05) && close(ring[48][1] - ring[0][1], cells[225][1] - cells[0][1], 0.05), `${where}: the same ring lies on both maps`);
        const big = Math.max(...d.land.cells[0]), k = d.land.cells[0].indexOf(big), small = d.land.cells[0].findIndex((v) => v > 0.8 && v < 1.2);
        t(near(cells[small][4] / cells[k][4], Math.sqrt(d.land.cells[0][small] / Math.min(big, 2.64)), 1e-4), `${where}: a brighter place is one where more seems to be gained`);
        t(signed(a, 1) === tag(pen, "gain0").text && signed(c, 1) === tag(pen, "gain1").text, `${where}: each map says its own gain`);
      }
    });
    const l = own.text("honest");
    t(l.figure === "+2.3" && /shows 2\.3, the other 1\.0\.$/.test(l.say), `the lesson's 2.3 among those who drew the groups and 1.0 among the others: ${l.say}`);
  }

  if (!only || only === "letters") {
    t(want.rule && Math.abs(want.answered - 0.2) < 0.03 && d.campaign.rank.every((k, i) => k === want.rank[i]), "after 25 each, every letter goes to the best so far");
    for (const [at0, n, v] of want.letters) {
      const l = own.text("letters", undefined, { t: at0 }), least = n.reduce((a, q, i) => (q <= n[a] ? i : a), 0), at = `${at0} letters`;
      t(l.s.now === at0 && n.every((q, i) => d.campaign.sent[want.rank[i]][at0] === q && near(d.campaign.share(want.rank[i], at0), v[i])), `${at}: how often each was sent and answered`);
      t(at0 <= 100 ? l.figure === "100" && /^Four letters, all equally good\./.test(l.say) : l.figure === pct(v[least]) && n[least] === 25 && l.say === "All four letters are equally good. The one with bad luck is not sent again.", `${at}: the letter sent least shows ${l.figure}, and it was sent ${n[least]} times: ${l.say}`);
      for (const size of ROOMS) {
        const pen = own.draw("letters", SIZES[size], undefined, { t: at0 }), ends = of(pen, "end"), lines = of(pen, "letter"), dashes = of(pen, "truth"), where = `${size}, ${at}`, unit = (ends[3][1] - ends[0][1]) / (v[0] - v[3]), Y = (q) => ends[0][1] + (v[0] - q) * unit;
        t(dashes.every((m) => close(m[1], Y(0.2), 0.05) && m[2] <= ends[0][0] + 0.05) && ends[0][0] - dashes.at(-1)[2] < 12 && ends.every((m, i) => close(m[1], Y(v[i]), 0.05)), `${where}: four ends and the truth on one scale`);
        t([0, 1, 2, 3].every((i) => { const last = lines.slice(90 * i, 90 * i + 90).filter(lit).at(-1); return close(last[2], ends[i][0], 0.05) && close(last[3], ends[i][1], 0.05); }), `${where}: each line ends where its letter stands`);
        t(want.rank.every((k, i) => tag(pen, "end" + k).text === `${pct(v[i])} of ${n[i]}`), `${where}: each end says its share and its count`);
        const asleep = [1, 2, 3].filter((i) => d.campaign.sent[want.rank[i]][at0] === d.campaign.sent[want.rank[i]][Math.min(at0, 400)] && at0 > 700);
        t(asleep.every((i) => { const tail = lines.slice(90 * i + 70, 90 * i + 90).filter(lit); return tail.every((m) => close(m[1], m[3], 0.02)); }), `${where}: who is not asked stays where he was`);
      }
    }
    t(Math.abs(want.campaigns[1][3] - 13.2) < 0.15 && /shows 13\.2% instead of 20%/.test(own.text("letters").note), `40,000 campaigns in numpy leave the letter sent least at ${want.campaigns[1][3]}%`);
    t([20.5, 17.4, 15.1, 13.2].every((v, i) => Math.abs(want.campaigns[1][i] - v) < 0.2) && [854, 87, 33, 26].every((v, i) => Math.abs(want.campaigns[0][i] - v) < 0.04 * v + 1), "and give the four rows of the lesson's table");
  }

  const grip = { selection: want.prices.map(([price]) => ({ price })), orthogonal: want.forecasts.map(([left]) => ({ left })), robust: want.pulls.map(([pull]) => ({ pull })), honest: want.rings.map(([x, y]) => ({ x, y })), letters: want.letters.map(([t0]) => ({ t: t0 })) };
  if (only) for (const name of Object.keys(grip)) if (name !== only) delete grip[name];
  for (const [name, list] of Object.entries(grip)) for (const held of list) for (const [size, b] of Object.entries(SIZES)) {
    if (b.bare) continue;
    const h = own.pic(name).touch, s = own.at(name, undefined, held), [x, y] = h.at(s, b), back = h.of(x, y, s, b), got = typeof back === "number" ? { [h.key]: back } : back, [mx, my] = of(own.draw(name, b, undefined, held), "me")[0];
    t(Object.entries(held).every(([k, v]) => Math.abs(got[k] - v) < 1e-6 * Math.max(1, Math.abs(v))), `${size}, ${name}: the finger at ${JSON.stringify(held)} gives back ${JSON.stringify(got)}`);
    t(close(mx, x, 0.05) && close(my, y, 0.05) && x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.H - 12, `${size}, ${name}: the light that moves lies under the finger, inside the picture`);
  }
  for (const [name, list] of Object.entries(grip)) for (const held of [null, ...list]) for (const size of [...ROOMS, "small", "low", "least"]) {
    const room = SIZES[size] || least(name === "proof" ? 122 : 144), pen = own.draw(name, room, undefined, held), [x, y] = of(pen, "me")[0], boxes = boxesOf(pen.tags, room), cut = crossed(own.light, pen, boxes), hid = boxes.filter((q) => Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.y0 - y, 0, y - q.y1)) < (held ? 14 : 18));
    t(!hid.length, `${size}, ${name}${held ? " at " + JSON.stringify(held) : ""}: the ring round the light lies on ${hid.map((q) => q.text).join(", ")}`);
    t(!cut.length, `${size}, ${name}${held ? " at " + JSON.stringify(held) : ""}: a line runs through ${cut.join(", ")}`);
  }
  const rows = (text, px, wide) => { let n = 1, x = 0; for (const word of text.split(" ")) { const w = word.length * px * 0.5; if (x && x + w > wide) { n += 1; x = 0; } x += w + px * 0.26; } return n; }, tall = (l) => [rows(l.say, 24.5, 588) + rows(l.note, 14, 728), rows(l.say, 20, 342) + rows(l.note, 13, 342)];
  for (const [name, list] of Object.entries(grip)) { const rest = tall(own.text(name)); for (const held of list) { const l = own.text(name, undefined, held); t(tall(l).every((n, k) => n <= rest[k]), `${name} at ${JSON.stringify(held)}: more lines than the picture keeps room for: ${l.say}`); } }
  for (const p of own.film.pictures) if (!only || only === p.id) for (let k = 0; k <= 40; k++) for (const line of (({ figure, kind, say, note }) => [figure, kind, say, note])(own.text(p.id, p.hold * k / 40))) t(!/undefined|NaN|null|Infinity|-\d|\u22120(\.0+)?(?![\d.])/.test(line), `${p.id} at ${p.hold * k / 40}: ${line}`);
  if (!only) bad.push(...lint(own), ...flights(own));
  return bad;
}

function shareOf(w) {
  const [q, , c] = w.forecasts[5];
  return (q * q * w.most / c - 1) / (q * q - 1);
}

assert.equal(want.provenance.generator_sha256, maker, "the fixture was written by the generator as it stands: run it again");
assert.ok(gzipSync(read("../assets/js/films/causalml.js"), { level: 9 }).length < 12 * 1024, "the film is lighter than 12 KB");
assert.deepEqual(judge(bootFilm(FILM)).slice(0, 40), [], "the film of causal machine learning");

const PLANTS = [
  ["selection", "a column kept when it is faint", "q.loud > price ? q.kept : q.lost, c =", "q.loud < price ? q.kept : q.lost, c ="],
  ["selection", "a regression without the column's tie", "kept = (dy * xx - xy * xd) / det", "kept = (dy * xx - 0.98 * xy * xd) / det"],
  ["selection", "a loudness without its error", "/ (SIZE - 3) * dd / det)", "/ (SIZE - 1) * dd / det)"],
  ["selection", "studies near the truth on one side only", "if (Math.abs(v) < NEAR) near++;", "if (v < NEAR && v > -2 * NEAR) near++;"],
  ["selection", "a second look that drops the column too", "g.H(s.studies.twice[c])", "g.H(heap[c])"],
  ["selection", "dropped studies that stay where they were", "v = mix(q.kept, q.lost, u), on =", "v = mix(q.kept, q.lost, u / 2), on ="],
  ["selection", "lights that are lit while they pass the truth", "hit = Math.abs(q.loud > s.price ? q.kept : q.lost) < NEAR", "hit = Math.abs(v) < NEAR"],
  ["orthogonal", "a second forecast whose mistake is not multiplied", "twice: (q) => q * q * cov /", "twice: (q) => q * cov /"],
  ["orthogonal", "a forecast that forgets the spread it leaves", "(all - spread + q * q * spread)", "all"],
  ["orthogonal", "a second plane on the first one's path", "g.Y(s.law.twice(1 - i / n))", "g.Y(s.law.once(1 - i / n))"],
  ["orthogonal", "a forecast drawn better than it is", "mean + (1 - s.left) * (truth(u) - mean)", "mean + (1 - s.left ** 2) * (truth(u) - mean)"],
  ["orthogonal", "an office that sends the old and never the young", "(u) => odds(PULL * (3 * u * u - 1)), s.law.goes", "(u) => odds(PULL * (3 * u - 1)), s.law.goes"],
  ["orthogonal", "two mistakes that are told as a sum", "Multiplied they cost \" + two(s.c)", "Multiplied they cost \" + two(s.a + s.c)"],
  ["robust", "voices counted without their squares", "voices: sum[0] * sum[0] / sq[0]", "voices: sum[0] / top[0]"],
  ["robust", "a weight of the other side", "w[i] = 1 + Math.exp(k ? -v : v);", "w[i] = 1 + Math.exp(k ? v : -v);"],
  ["robust", "everybody's gain is one", "(q.pay + k * (1 - 1.5 * q.u))", "(q.pay + k)"],
  ["robust", "people who stand on the wrong side of the rule", "g.Y(odds(q.luck + 0.3 * s.pull * q.last))", "g.Y(odds(q.luck))"],
  ["robust", "an unlucky office that passes for a usual one", "s.q.share < 0.1 ? \"Simulated: 2,000", "s.q.share < 2 ? \"Simulated: 2,000"],
  ["robust", "a giant under his own words", "Math.min(small(b) ? 44 : 64 * zoom(b), b.h * 0.24)", "Math.min(small(b) ? 44 : 64, b.h * 0.24)"],
  ["robust", "giants drawn by width and not by area", "const r = unit * Math.sqrt(w[i])", "const r = unit * w[i] ** 0.4"],
  ["honest", "the others measured by those who drew the map", "s.q = [0, 1].map((k) => s.land.gain(k, s.x, s.y));", "s.q = [0, 1].map(() => s.land.gain(0, s.x, s.y));"],
  ["honest", "a gain that forgets who stayed", "gain: sum[1] / n[1] - sum[0] / n[0] };", "gain: sum[1] / n[1] - 18.33 };"],
  ["honest", "a ring that lies elsewhere on the second map", "p.path(each(49, (i) => g.P(k, ...turn(i)))", "p.path(each(49, (i) => g.P(k, turn(i)[0], k ? 1 - turn(i)[1] : turn(i)[1]))"],
  ["letters", "a system that sends the worst", "if (yes[j] / n[j] > yes[k] / n[k]) k = j;", "if (yes[j] / n[j] < yes[k] / n[k]) k = j;"],
  ["letters", "the most sent called the least", "s.least = s.rows[3];", "s.least = s.rows[0];"],
  ["letters", "a letter that is sent again and said not to be", "if (t > 4 * FIRST) {", "if (t > 4 * FIRST + 4) {"],
  ["letters", "a truth that runs on through the words", ".dash(b.x, g.Y(TRUE), x, g.Y(TRUE)", ".dash(b.x, g.Y(TRUE), b.x + g.wide, g.Y(TRUE)"],
  ["letters", "a truth drawn at 18", ".dash(b.x, g.Y(TRUE)", ".dash(b.x, g.Y(0.18)"],
  ["letters", "a finger on another scale of time", "SENT * clamp((x - b.x) / wide, 0, 1) ** 2, wide }", "SENT * clamp((x - b.x) / wide, 0, 1), wide }"],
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
const rooms = apart(FILM, [["four ends whose shares lie on each other", "gap = 17 * (sm ? 1 : p.z);", "gap = 0;"]]);
console.log(`\u2713 film-causalml: ${checks} assertions \u2014 every figure of the film is the one numpy, scipy and statsmodels compute, and what is drawn is as long as what is printed; ${PLANTS.length + 1} planted wrong builds caught, no word meets another in ${rooms} rooms`);
