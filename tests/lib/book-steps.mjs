import { RANGE_ENDS, SAME_RANGE, about, answersOf, chanceSaid, drawn, endsSaid, lawSaid, otherSaid, plain, rangeSaid, recordSaid, sayChange, sayDay, sayWhat, share, unitOf, usd, usdTo, wholePercents } from "../../shared/flows-book-say.js";
import { PICTURE, chanceAt, framesOf, lightOf, pastCount, quantileAt, rangeAt, rangeOf, slicesOf, someClose, tailAt, tailRange } from "../../shared/flows-book-picture.js";
import { FAR, HELD, NOW, ORIGIN, X, bookOf, livePrices, option, reference, shares } from "./book-page.mjs";

export const watch = () => {
  const bad = []; let n = 0;
  return { bad, get n() { return n; }, must(c, m) { n++; if (!c) bad.push(String(m).slice(0, 400)); }, same(a, b, m) { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${m} (${JSON.stringify(a)} is not ${JSON.stringify(b)})`.slice(0, 600)); } };
};
const words = (page, sel) => page.$eval(sel, (n) => n.textContent.replace(/\u2060/g, "").replace(/\s+/g, " ").trim());
const F = (page, list) => page.evaluate((all) => all.map(([k, ...a]) => window.FlowsUI.F[k](...a)), list);
const pause = (page, ms = 120) => page.waitForTimeout(ms);
const tableOf = (page) => page.evaluate(() => [...document.querySelectorAll(".bk-total .lx-tb .lx-tr, .bk-scroll .lx-tb .lx-tr")].map((r) => Object.fromEntries([...r.querySelectorAll(".lx-tc")].flatMap((c) => { const text = (n) => n.textContent.replace(/\u2060/g, "").trim(), note = c.querySelector(".bk-model"); return note ? [[c.dataset.k, text(note.nextElementSibling)], [c.dataset.k === "value" ? "note" : "of", text(note)]] : [[c.dataset.k, text(c.querySelector(".lx-tv") || c)]]; }))));
const cellMoney = (v) => ["money", v, true, ...(Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? [0] : [])];
const ROUGH = ["value", "day", "theta", "vega"], unitsOf = (r) => Object.fromEntries(ROUGH.map((k) => [k, r.rough && r[k] !== null ? unitOf(r[k]) : 1])), widest = (rows) => Object.fromEntries(ROUGH.map((k) => [k, Math.max(1, ...rows.map((r) => unitsOf(r)[k]))]));
const spanOf = (ref) => ref.sheet.along[ref.sheet.horizon];

export const endsShown = (page) => page.$$eval("#bkEnds:not([hidden]) span", (all) => all.map((n) => [n.firstChild.textContent, n.querySelector("b").textContent]));
const endsOf = (S) => { const e = endsSaid(S.ends); return e ? [["At expiry it can lose", e.lose], ["At expiry it can make", e.make]] : []; };

export async function figures(L, x, ref, { size = 1440, brief = false } = {}) {
  const { must, same } = L, { page } = x, S = ref.sheet, D = ref.field, last = spanOf(ref), frames = framesOf(D, last), H = D.horizon, day = sayDay(D.nodes[H].day, S.clock.day), units = widest(S.rows);
  same(await words(page, "#bkValue"), usdTo(S.value, units.value), "The value of the book");
  same(await words(page, "#bkDay"), S.day === null ? "" : `${usdTo(S.day, units.day, true)} ${sayChange(S.change, ref.today || S.clock.day)}`, "Its change, under the name of the days it covers");
  const parts = D.tail.parts.map((p) => { const w = sayWhat(ref.positions[p.i]); return { t: ref.positions[p.i].t, what: w.text, brief: w.brief, many: w.many, share: D.tail.es > 0 ? p.es / D.tail.es : null }; });
  const answers = answersOf({ measure: S.measure, loss: D.tail.var, often: D.tail.often, day: D.nodes[H].day, asOf: S.clock.day, parts }).map(plain), at = answers.indexOf(await words(page, "#bkAnswer"));
  must(brief ? at > 0 : at === 0, `The answer, ${brief ? "in a shorter wording" : "in full"} (${await words(page, "#bkAnswer")})`);
  must(at === 0 || (await page.$eval("#bkAnswer", (n) => n.title)) === answers[0], "A shorter answer keeps the whole one a hover away");
  const T = tailAt(D, frames, last), R = tailRange(frames, ref.more.range || null, last, T), many = R && (S.measure !== "options" || S.names.length > 1), ends = many ? rangeSaid(-R[0], -R[1]) : null, range = ends ? `${S.measure === "options" ? "Past correlation" : "The history"} allows ${ends}${RANGE_ENDS}` : many ? `${SAME_RANGE}\u00a0` : "", O = ref.more.other || null, twinField = O ? { nodes: D.nodes, sorted: O.sorted } : null, beside = O ? framesOf(twinField, last) : null, alt = O ? otherSaid(O.measure, tailAt(twinField, beside, last).es) : "";
  same(await words(page, "#bkLaw"), `${lawSaid(S.measure, S.names.length)}, ${D.size.toLocaleString("en-US")} paths`, "Whose chances these are, and from how many paths");
  if (range || alt) await page.waitForFunction(([r, o]) => { const full = (q) => { const n = document.querySelector(q); return !!n && n.textContent.trim() !== ""; }; return (!r || full(".bk-slice .bk-lead small:not(.bk-alt)")) && (!o || full(".bk-slice .bk-alt")); }, [!!range, !!alt], { timeout: 60000 }).catch(() => {});
  same(await page.$$eval(".bk-lead", (all) => all.map((n) => n.textContent)), [`\u00b1 ${drawn(D.drivers.sd)}one standard deviation, the next session`, `${drawn(-T.es, true)}the worst twentieth, on average, on ${day}${range}${alt}`], "One standard deviation, and the worst twentieth with what its history gives and what the other reading says");
  same(await page.$$eval(".bk-slice path.bk-other", (all) => all.map((n) => n.dataset.tone)), O ? [O.measure === "options" ? "ice" : "white"] : [], "The other reading is a line beside the chosen one, in its own colour");
  if (O && size > 899) {
    const got = await page.$eval(".bk-slice svg", (n) => { const m = (q) => [...(n.querySelector(q) ? n.querySelector(q).getAttribute("d") : "").matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((p) => [Number(p[1]), Number(p[2])]); return { w: Number(n.getAttribute("width")), h: Number(n.getAttribute("height")), other: m("path.bk-other") }; });
    const n = pastCount(last, S.past.length), even = S.priced === S.held && S.cost !== null ? S.cost - S.value : null, [lo, hi] = rangeOf(frames, S.past.slice(S.past.length - n).map((p) => p.value - S.value), [even]), bins = got.other.length, [, law] = slicesOf([{ frames, done: D.done }, { frames: beside, done: D.done }], last, { lo, hi, bins });
    must(bins >= 60 && got.other.every(([, y], i) => Math.abs(y - (got.h - 16 - law[i] * (got.h - 24))) < 1.2), `And its area is that of the chosen one (${bins} points, ${Math.max(...got.other.map(([, y], i) => Math.abs(y - (got.h - 16 - law[i] * (got.h - 24))))).toFixed(1)} px apart at most)`);
  }
  if (ends) {
    const money = (t) => { const m = /^([+\u2212]?)\$([\d,.]+)([KMB]?)$/.exec(t); return (m[1] === "\u2212" ? -1 : 1) * Number(m[2].replace(/,/g, "")) * ({ K: 1e3, M: 1e6, B: 1e9 }[m[3]] || 1); };
    const [own, said2] = await page.$eval(".bk-slice .bk-lead", (n) => [n.querySelector("b").textContent, n.querySelector("small:not(.bk-alt)").lastChild.textContent]), [p, q] = said2.split(" to ").map(money);
    must(Math.min(p, q) <= money(own) && money(own) <= Math.max(p, q), `A range holds the figure it stands under (${own}, ${said2})`);
  }
  const shares = wholePercents(["market", "sector", "names", "vol", "report"].map((k) => D.drivers.shares[k]));
  same(await page.$$eval(".bk-drv-r", (all) => all.map((n) => [n.firstChild.textContent, n.querySelector("b").textContent])), ["Market", "Sectors", "Names", "Volatility", "Reports"].map((t, i) => [t, share(shares[i] / 100), shares[i]]).filter(([t, , v]) => v !== 0 || t === "Market").map(([t, v]) => [t, v]), "The drivers, adding to a hundred");
  const G = S.greeks;
  same(await page.$$eval(".bk-greeks .lx-fact-v", (all) => all.map((n) => n.textContent)), [...(await F(page, [["money", G.dollars, true], ["money", G.market, true], ["money", G.bendMarket, true]])), usd(G.vega, true), usd(S.theta.sum, true), ...(Math.abs(S.theta.report) >= 1 ? [usd(S.theta.report, true)] : []), ...(size > 899 ? [] : endsOf(S).map(([, v]) => v))], "The Greeks in money, and on a phone the ends of the book");
  same(await endsShown(page), size > 899 ? endsOf(S) : [], "The most the book can lose and make at expiry stands with its rows, or nothing does");
  const lines = [0.95, 0.75, 0.5, 0.25, 0.05].map((p) => quantileAt(frames, last, p)), said = await F(page, lines.map((v) => ["money", v, true])), labels = await page.$$eval("#bkPlot text", (all) => all.map((n) => n.textContent));
  if (size > 899) must(said.every((t) => labels.includes(t)), `The lines at the horizon are named (${said} in ${labels.slice(-14)})`);
  if (S.priced === S.held) must(labels.includes("Cost"), "The cost line is named where every entry price is known");
  else must(!labels.includes("Cost"), "No cost line without every entry price");
  const twin = await words(page, "#bkPlot .visually-hidden");
  must(twin.includes(`One path in twenty stands below ${drawn(quantileAt(frames, last, 0.05), true)}.`) && twin.startsWith(`On ${day}, ${share(chanceAt(D, frames, last, 0).above)} of paths stand above`), `The picture has its words (${twin})`);
}

const amountOf = (t) => { const m = /^([\u2212+]?)\$([\d.]+)([KM]?)$/.exec(t); return m ? (m[1] === "\u2212" ? -1 : 1) * Number(m[2]) * ({ K: 1e3, M: 1e6 }[m[3]] || 1) : null; };
const pointsOf = (d) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

async function pixelsOf(page) {
  const style = await page.addStyleTag({ content: "#bkPlot svg { visibility: hidden !important; }" }), box = await page.$eval("#bkPlot", (n) => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  const shot = await page.screenshot({ clip: box });
  await style.evaluate((n) => n.remove());
  const got = await page.evaluate(async (b64) => { const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return { w: c.width, h: c.height, px: Array.from(g.getImageData(0, 0, c.width, c.height).data) }; }, shot.toString("base64"));
  return { at: (x, y) => { const i = 4 * (Math.round(y) * got.w + Math.round(x)); return got.px.slice(i, i + 3); } };
}
const linear = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4), bright = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

export async function picture(L, x, ref) {
  const { must, same } = L, { page } = x, S = ref.sheet, D = ref.field, last = spanOf(ref), frames = framesOf(D, last), near = (a, b, d = 1) => Math.abs(a - b) <= d;
  const got = await page.evaluate(() => { const host = document.getElementById("bkPlot"), r = host.getBoundingClientRect(); return { W: Math.round(r.width), H: Math.round(r.height), texts: [...host.querySelectorAll("svg text")].map((n) => ({ t: n.textContent, x: Number(n.getAttribute("x")), y: Number(n.getAttribute("y")), a: n.getAttribute("text-anchor"), c: n.getAttribute("class") })), paths: [...host.querySelectorAll("svg path")].map((n) => ({ c: n.getAttribute("class") || "", d: n.getAttribute("d") })) }; });
  const y0 = 10, y1 = got.H - 22, x1 = got.W - 104, x0 = (got.texts.find((t) => t.t === "Now") || {}).x, each = (x1 - x0) / last, Xs = (at) => x0 + at * each, axis = got.texts.filter((t) => t.x === 50 && t.a === "end").map((t) => [amountOf(t.t), t.y - 4]).sort((a, b) => a[0] - b[0]);
  must(axis.length > 2 && axis.every(([v]) => v !== null), `The money axis is printed (${JSON.stringify(axis)})`);
  const [[va, ya], [vb, yb]] = [axis[0], axis[axis.length - 1]], Y = (v) => ya + (v - va) / (vb - va) * (yb - ya);
  must(axis.every(([v, y]) => near(Y(v), y)), "Its ticks are evenly spaced money");
  const n = pastCount(last, S.past.length), past = S.past.slice(S.past.length - n), even = S.priced === S.held && S.cost !== null ? S.cost - S.value : null, [lo, hi] = rangeOf(frames, past.map((p) => p.value - S.value), [even]);
  must(near(Y(hi), y0, 1.5) && near(Y(lo), y1, 1.5), `The frame holds every line (${Y(hi).toFixed(1)}, ${Y(lo).toFixed(1)})`);
  const lines = got.paths.filter((p) => p.c === "bk-q").map((p) => pointsOf(p.d)), wants = [0.95, 0.75, 0.25, 0.05];
  same(lines.length, 4, "Four lines beside the median");
  lines.map((l) => l[l.length - 1]).sort((a, b) => a[1] - b[1]).forEach(([px, py], i) => must(near(px, x1) && near(py, Y(quantileAt(frames, last, wants[i])), 1.2), `The ${wants[i]} line ends where the leaf says (${py} against ${Y(quantileAt(frames, last, wants[i])).toFixed(1)})`));
  for (const l of lines) must(near(l[0][0], x0) && near(l[0][1], Y(0), 1.2), "Every line starts from now, at nothing gained");
  const mid = pointsOf(got.paths.find((p) => p.c === "bk-case").d);
  for (const [px, py] of [mid[12], mid[30], mid[48]]) must(near(py, Y(quantileAt(frames, (px - x0) / each, 0.5)), 1.5), "The median follows the leaf along the way");
  const back = S.next === 1 ? Math.max(0, 1 - S.along[0]) : 1, before = got.paths.map((p) => pointsOf(p.d)).find((p) => p.length === n + 1 && near(p[n][0], x0) && near(p[n][1], Y(0), 1.2) && p[0][0] < x0 - 20);
  must(!!before && before.slice(0, n).every(([px, py], i) => near(px, x0 - (back + n - 1 - i) * each, 1.2) && near(py, Y(past[i].value - S.value), 1.2)), `The line before now is this book on past closes, a session as wide as one ahead (${before && before.slice(0, 3)}, ${each.toFixed(1)} a session)`);
  const note = got.texts.filter((t) => t.t === "Past closes at" || t.t === "today's volatility").map((t) => t.y), close = note.length ? before.filter(([px]) => px < got.texts.find((t) => t.t === "Past closes at").x + 90).map(([, py]) => py) : [];
  must(note.every((y) => axis.every(([, t]) => t < y - 9 || t > y + 3)) && close.every((y) => y < note[0] - 9 || y > note[1] + 3), `The note on the past stands clear of the axis and of the line (${note} by ${axis.map((t) => t[1])})`);
  const line = got.paths.find((p) => p.c.includes("bk-even"));
  if (even !== null && even > lo && even < hi) must(line && near(Number(/ ([\d.]+)H/.exec(line.d)[1]), Y(even), 1.2), "The cost line stands at what was paid less what it is worth");
  else must(!line, "No cost line without every price");
  const ends = got.texts.filter((t) => t.a === "end" && t.x === got.W - 14 && t.t !== "at or above").sort((a, b) => a.y - b.y).map((t) => t.t), at5 = [0.95, 0.75, 0.5, 0.25, 0.05].map((p) => [quantileAt(frames, last, p), p]);
  if (even !== null && even > lo && even < hi) at5.push([even, null]);
  if (lo < 0 && hi > 0 && !at5.some(([v, p]) => p !== null && v === 0)) at5.push([0, null]);
  const money = await F(page, at5.map(([v, p]) => (p === null ? ["int", 0] : ["money", v, true])));
  same(ends, at5.filter(([, p], i) => p === null || money.indexOf(money[i]) === i).sort((a, b) => b[0] - a[0]).map(([v, p]) => share(Math.max(chanceAt(D, frames, last, v).above, p === null ? 0 : 1 - p))), "Each line says how often the book ends at or above it");
  const marks = got.paths.filter((p) => p.c.startsWith("bk-day")).map((p) => Number(/^M([\d.]+)/.exec(p.d)[1])), sessions = [...new Set(S.events.filter((e) => e.j <= S.horizon).map((e) => e.j))];
  same(marks.length, sessions.length, "One mark a day with something on it");
  must(marks.every((m, i) => near(m, Xs(S.along[sessions[i]]), 0.6)), `Each date ahead stands at its session (${marks} against ${sessions.map((j) => Xs(S.along[j]).toFixed(1))})`);
  const foot = got.texts.filter((t) => t.y > got.H - 8 && t.a === "middle" && t.t !== "Now" && t.x > x0);
  must(foot.length > 3 && foot.every((t) => { const j = S.along.findIndex((v) => near(Xs(v), t.x, 0.6)); return j >= 0 && (sayDay(S.days[j], S.clock.day) === t.t || t.t.endsWith(" " + Number(S.days[j].slice(8))) || (t.t === "Today" && j === 0)); }), `The days along the foot are the sessions (${foot.map((t) => t.t)})`);
  const cols = Math.max(40, Math.round((x1 - x0) / 2)), nr = Math.max(40, Math.round((y1 - y0) / 2)), want = lightOf(frames, { lo, hi, last, cols, rows: nr, done: D.done }), pixels = await pixelsOf(page), cells = [];
  for (let c = 6; c < cols - 4; c += 3) for (let r = 4; r < nr - 4; r += 2) cells.push({ v: want[r * cols + c], money: (hi - (r + 0.5) / nr * (hi - lo)) / (hi - lo), rgb: pixels.at(x0 + (c + 0.5) * (x1 - x0) / cols - 0.5, y0 + (r + 0.5) * (y1 - y0) / nr - 0.5) });
  const lit = cells.filter((q) => q.v > 0.2 && Math.abs(q.money) > 0.08), wrong = lit.filter((q) => (q.money > 0) !== (q.rgb[1] > q.rgb[0]));
  must(lit.length > 60 && wrong.length === 0, `Green above what it is worth now, red below (${wrong.length} of ${lit.length})`);
  let pairs = 0, worst = 1, apart = 0, was = -1, falls = 0;
  for (let k = 5; k < 48; k++) {
    const bin = cells.filter((q) => q.v >= k / 50 && q.v < (k + 1) / 50), mean = (list) => list.reduce((s, q) => s + bright(q.rgb), 0) / list.length, sides = [bin.filter((q) => q.money > 0.06), bin.filter((q) => q.money < -0.06), bin.filter((q) => Math.abs(q.money) < 0.02)].filter((s) => s.length > 7).map(mean);
    if (sides.length > 1) { const by = Math.max(...sides) / Math.min(...sides); pairs++; apart += by - 1; worst = Math.max(worst, by); }
    if (bin.length > 5) { const m = mean(bin); if (m < was * 0.985) falls++; was = m; }
  }
  must(pairs > 5 && apart / pairs < 0.05 && worst < 1.2, `Equal likelihood, equal light, above and below and at nothing gained (${(apart / pairs).toFixed(3)} apart on average, ${worst.toFixed(3)} at worst, over ${pairs} levels)`);
  must(falls === 0, `And more light where it is likelier (${falls} levels fall)`);
}

export const noteFor = (S, r, prices) => [r.rough ? "model" : null, !(prices[r.t] > 0) && (S.rows.some((q) => prices[q.t] > 0) || r.old) ? sayDay(r.from) : null].filter(Boolean).join(", ");

export async function rows(L, x, ref) {
  const { must, same } = L, { page } = x, S = ref.sheet, D = ref.field, got = await tableOf(page), parts = new Map(D.tail.parts.map((p) => [p.i, p])), wins = new Map(D.wins.map((w) => [w.i, w])), units = widest(S.rows);
  same(got.length, ref.positions.length + 1, "A row for the whole and one for each position");
  same([got[0].t, got[0].value, got[0].tail, got[0].of, got[0].profit], ["Total", usdTo(S.value, units.value), "100%", S.priced && S.priced < S.held ? `${S.priced} of ${S.held}` : "", S.profit === null ? "\u2014" : usdTo(S.profit, units.value, true)], "The whole on top, and of how many positions its profit is");
  const sum = await F(page, [...ref.grid.total.map(cellMoney)]), still = ref.grid.shock === "none", moves = [0, 1, 2, 3, 4, 5, 6].filter((j) => !still || j !== 3);
  same(moves.map((j) => got[0]["m" + j]), moves.map((j) => sum[j]), "The whole book under each move");
  must(!still || !("m3" in got[0]), "And no column of nothing where nothing moves");
  let tail = 0;
  for (const r of S.rows) {
    const row = got[1 + r.i], w = wins.get(r.i), p = parts.get(r.i), s = p.es / D.tail.es, u = unitsOf(r), cells = ref.grid.rows.find((g) => g.i === r.i).v;
    tail += p.es;
    const [q, delta, ...said] = await F(page, [["int", ref.positions[r.i].n, ref.positions[r.i].f !== "shares"], ["money", r.dollars, true], ...cells.map(cellMoney)]);
    same([row.q, row.value, row.note, row.profit, row.delta, row.theta], [q, usdTo(r.value, u.value), noteFor(S, r, ref.prices || {}), r.profit === null ? "\u2014" : usdTo(r.profit, u.value, true), delta, usdTo(r.theta, u.theta, true)], `Figures of ${r.t}, row ${r.i}`);
    must((s < -0.0005 ? [`${share(-s)} offsets`, share(s)] : [share(Math.max(0, s))]).includes(row.tail), `Its share of the tail (${row.tail} for ${s.toFixed(4)})`);
    same(row.odds, r.end ? `${w.history ? share(w.history.p) : w.far ? "\u2014" : "\u2026"}${w.options === null ? "\u2014" : share(w.options)}` : r.ended && r.ended.length && !r.legs.length ? "settled" : "\u2014", `Its chance of profit under both laws, row ${r.i}`);
    same(moves.map((j) => row["m" + j]), moves.map((j) => (Math.abs(cells[j]) < 0.5 ? "$0" : said[j])), `Under each move of the market, row ${r.i}`);
  }
  must(Math.abs(tail - D.tail.es) < 0.01, "The parts of the tail add to the whole, to a cent");
  const bars = await page.$$eval(".bk-scroll .lx-tb .lx-tc[data-k=tail]", (all) => all.map((c) => { const d = [...c.querySelectorAll("svg path")].map((n) => n.getAttribute("d")), zero = /M(-?[\d.]+) -?[\d.]+V[\d.]+$/.exec(d[0] || ""), end = /^M(-?[\d.]+)/.exec(d[3] || ""), p = c.querySelector("svg"), t = c.querySelector(".lx-tv"), a = p && p.getBoundingClientRect(), b = t.getBoundingClientRect(); return { room: c.clientWidth, zero: zero ? Number(zero[1]) : null, at: end ? Number(end[1]) : null, over: !!p && a.right > b.left + 1 && b.width > 0, cut: c.scrollWidth > c.clientWidth + 1 || b.right > c.getBoundingClientRect().right + 1 || Math.min(b.left, p ? a.left : b.left) < c.getBoundingClientRect().left - 1 }; })), drawnBars = S.rows.map((r) => ({ ...bars[r.i], s: parts.get(r.i).es / D.tail.es })).filter((b) => b.at !== null);
  if (drawnBars.length > 1 && drawnBars[0].room > 60) {
    const long = Math.max(...drawnBars.map((b) => b.at)) - Math.min(...drawnBars.map((b) => Math.min(b.at, b.zero))), top = drawnBars.reduce((a, b) => (b.s > a.s ? b : a)), per = (top.at - top.zero) / top.s;
    must(drawnBars.every((b) => Math.abs(b.zero - top.zero) < 0.6 && Math.abs(b.at - b.zero - b.s * per) < 1.2), `One zero and one scale for every bar of the tail (${JSON.stringify(drawnBars)})`);
    const kept = Math.max(38, ...drawnBars.map((b) => 7.4 * share(b.s).length + 8));
    must(long >= Math.max(14, top.room - kept - 6), `And the bars use the room there is (${long.toFixed(0)} of ${top.room}, ${kept} kept for the figure)`);
    must(drawnBars.every((b) => !b.over && !b.cut), `With no word laid over one or cut by its cell (${JSON.stringify(drawnBars)})`);
  }
  return got;
}

export async function cursor(L, x, ref) {
  const { must, same } = L, { page } = x, S = ref.sheet, D = ref.field, last = spanOf(ref), frames = framesOf(D, last);
  await page.focus("#bkMeasure [aria-selected=true]");
  await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
  await page.evaluate(() => document.getElementById("bkPlot").focus());
  await page.keyboard.press("End");
  await pause(page);
  const read = async () => ({ said: await page.$$eval("#bkSaid > *", (all) => all.map((n) => n.textContent)), slice: await page.$$eval(".bk-lead", (all) => [...all[1].children].slice(0, 2).map((n) => n.textContent).join("")), ring: await page.evaluate(() => getComputedStyle(document.querySelector(".bk-field")).outlineStyle) });
  const seen = [];
  for (const key of ["ArrowLeft", "ArrowLeft", "ArrowUp", "ArrowUp", "ArrowLeft", "Home"]) {
    await page.keyboard.press(key);
    await pause(page, 60);
    const r = await read(), m = /^(below|above) ([\u2212+]?)\$([\d,]+) on (.+)$/.exec(r.said[1] || "");
    must(m !== null, `The cursor says an amount and a day (${r.said})`);
    if (!m) continue;
    const amount = Number(m[3].replace(/,/g, "")) * (m[2] === "\u2212" ? -1 : 1), j = S.days.findIndex((d) => sayDay(d, S.clock.day) === m[4]), at = S.along[j], c = chanceAt(D, frames, at, amount), down = c.below <= c.above;
    const want = chanceSaid({ measure: S.measure, ...c, range: rangeAt(D, frames, ref.more.range || null, at, amount), some: someClose(frames, ref.more.reach || null, at, amount, down), amount, day: S.days[j], asOf: S.clock.day });
    seen.push(j);
    same(r.said, [want.chance, want.words, want.range, want.some].filter(Boolean), "The chance on that day, what its history gives, and the chance of some close until then");
    must(!want.some || parseFloat(want.some) >= parseFloat(want.chance) - 1e-9, "Which is never the smaller of the two");
    same(r.slice, `${drawn(-tailAt(D, frames, at).es, true)}the worst twentieth, on average, on ${m[4]}`, "The slice follows the cursor's day");
    must(r.ring !== "none", "The picture shows its focus");
  }
  same(seen, [S.horizon - 1, S.horizon - 2, S.horizon - 2, S.horizon - 2, S.horizon - 3, 0], "Arrow keys walk the sessions and the amounts");
  await page.keyboard.press("Escape");
  await pause(page, 60);
  same([await words(page, "#bkSaid"), await page.$eval("#bkFieldT", (n) => getComputedStyle(n).display !== "none")], ["", true], "Escape gives the title back");
}

export async function steady(L, { page }, ref) {
  await page.waitForFunction((text) => document.getElementById("bkRecordT").textContent === text, recordSaid(ref.more.record), { timeout: 45000 }).catch(() => {});
  await page.waitForFunction(() => { const s = [...document.querySelectorAll(".bk-slice .bk-lead small")]; return s.length === 3 && s.every((n) => n.textContent.trim() !== ""); }, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const [cut, lines] = await page.evaluate(() => [globalThis.__cut, document.querySelectorAll(".bk-slice .bk-lead small").length]);
  L.same([cut.length, lines], [1, 3], `The day's own picture keeps its height while its range and the other reading are worked out (${cut})`);
  const [heights, plot, drawn] = await page.evaluate(() => [globalThis.__tall, document.getElementById("bkPlot").clientHeight, [...document.querySelectorAll("#bkPlot svg")].map((n) => Number(n.getAttribute("height")))]);
  L.same([heights.length, drawn], [1, [plot, plot]], `The picture keeps its height from its first light until the record is in (${heights})`);
}
export async function record(L, x, ref) {
  const { must, same } = L, { page } = x, R = ref.more.record;
  await page.waitForFunction(() => document.getElementById("bkRecordT").textContent.includes(" of the last "), null, { timeout: 45000 }).catch(() => {});
  same(await words(page, "#bkRecordT"), recordSaid(R), "The record is one line");
  const inside = R.list.filter((d) => d.got >= d.cut).map((d) => d.got / Math.abs(d.cut)), got = await page.$$eval("#bkRecordP path", (all) => all.map((n) => [n.getAttribute("class") || "", (n.getAttribute("d").match(/M/g) || []).length])), line = await page.$eval("#bkRecordP path.bk-day-line", (n) => [...n.getAttribute("d").matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1])));
  const bars = await page.$eval("#bkRecordP path.bk-day-in", (n) => [...n.getAttribute("d").matchAll(/M([\d.]+) ([\d.]+)V([\d.]+)(M\1 4V1)?/g)].map((m) => [Number(m[2]) - Number(m[3]), Boolean(m[4])])), whole = bars.map(([h, broken], i) => [h, inside[i], broken]).filter(([, , broken]) => !broken), [h, v] = whole.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a), [0, 0]), per = h / v;
  same([got.find(([c]) => c === "bk-day-in")[1], got.some(([, n]) => n === R.out)], [inside.length + inside.filter((d) => d > 4).length, true], "And a small picture: a mark a day, and those outside in light");
  same(bars.map(([, broken]) => broken), inside.map((d) => d > 4), "Only a day over four times its line is a broken bar");
  must(Math.abs(h) > 5 && whole.every(([a, b]) => Math.abs(a - per * b) < 0.35), `A day twice as far, against its own line, is a bar twice as long (${whole.map(([a, b]) => (a - per * b).toFixed(1)).filter((d) => Math.abs(d) >= 0.35).slice(0, 6)})`);
  must(line.length === R.list.length && Math.max(...line) - Math.min(...line) < 0.15, `Whose line is one level (${Math.min(...line)} to ${Math.max(...line)})`);
  must(R.out / R.days < 0.2, `The line holds on this world (${R.out} of ${R.days})`);
}

export async function order(L, x, ref) {
  const { same } = L, { page } = x, rowsNow = async () => (await tableOf(page)).slice(1).map((r) => r.t + " " + r.q), typed = await rowsNow();
  same(await page.evaluate(() => document.querySelectorAll(".bk-scroll .lx-tg :is(button, a, [tabindex])").length), 0, "Nothing to focus in headings no one sees");
  const by = (get, up) => ref.sheet.rows.map((r) => [get(r), r.i]).sort((a, b) => (up ? a[0] - b[0] : b[0] - a[0])).map(([, i]) => typed[i]), theta = (r) => r.theta, fall = (r) => ref.grid.rows.find((g) => g.i === r.i).v[0];
  const press = async (k) => { await page.click(`.bk-total .lx-th [data-k=${k}] button`); return [await rowsNow(), await page.evaluate((c) => { const n = document.querySelector(`.bk-total .lx-th [data-k=${c}]`); return [n.getAttribute("aria-sort"), n.contains(document.activeElement)]; }, k)]; };
  same(await press("theta"), [by(theta, false), ["descending", true]], "A heading puts the positions in its order, and keeps the focus");
  same(await press("theta"), [by(theta, true), ["ascending", true]], "Pressed again, the other way round");
  same(await press("theta"), [typed, [null, true]], "And a third time, as they were typed");
  same(await press("m0"), [by(fall, true), ["ascending", true]], "The worst under the largest fall first");
  await press("m0"); await press("m0");
  same(await rowsNow(), typed, "Back as they were typed");
}

export async function moves(L, x, ref) {
  const { same } = L, { page } = x;
  await page.selectOption(".bk-sel select", "SYB201");
  await page.waitForFunction((was) => document.querySelector(".bk-total .lx-tb [data-k=m6]").textContent.replace(/\u2060/g, "").trim() !== was, (await F(page, [cellMoney(ref.grid.total[6])]))[0]);
  const heads = await page.$$eval(".bk-total .lx-th .lx-tc[data-k^=m]", (all) => all.map((n) => n.textContent)), got = await tableOf(page);
  const { gridFor } = await import("../../shared/flows-book-engine.js"), { openBook } = await import("../../shared/flows-book-sim.js"), { clockAt } = await import("../../shared/flows-book-value.js");
  const book = openBook({ pack: ref.pack, positions: ref.positions, clock: clockAt(NOW), prices: ref.prices, measure: "history", horizon: 21 }), own = gridFor(book, { driver: "SYB201", shock: "none" }), up = gridFor(book, { driver: "SYB201", shock: "up" });
  const pct = async (list, day) => (await F(page, list.map((m) => ["pct", Math.expm1(m * day), 1, true]))).map((t, i) => (list[i] === 0 ? "0%" : t));
  same(heads, await pct(own.moves.filter((m) => m !== 0), own.day), "The headings follow the name that moves");
  same(got[0].m6, (await F(page, [cellMoney(own.total[6])]))[0], "The whole when one name moves");
  same(got[3].m6, (await F(page, [cellMoney(own.rows[2].v[6])]))[0], "Another name goes with it by its past tie");
  await page.click(".bk-moves .ui-seg button:nth-of-type(3)");
  await page.waitForFunction(() => document.querySelector(".bk-total .lx-tb [data-k=m3]"));
  same([(await tableOf(page))[0].m3, await page.$$eval(".bk-total .lx-th .lx-tc[data-k^=m]", (all) => all.map((n) => n.textContent))], [(await F(page, [cellMoney(up.total[3])]))[0], await pct(up.moves, up.day)], "Volatility a fifth higher, price still, has a column of its own");
  await page.click(".bk-moves .ui-seg button:nth-of-type(2)");
  await page.selectOption(".bk-sel select", "SPY");
}

export async function fits(L, page, what) {
  const r = await page.evaluate(() => {
    const D = document.documentElement, main = document.getElementById("flowsMain") || document.querySelector(".flows-main"), out = { x: D.scrollWidth - D.clientWidth, y: D.scrollHeight - D.clientHeight, over: main.scrollHeight - main.clientHeight, cut: [] };
    for (const n of document.querySelectorAll(".bk-head *, .bk *")) {
      if (n.closest("dialog, svg, .visually-hidden, .bk-long, .bk-scroll .lx-tg") || n.children.length || !n.textContent.trim()) continue;
      const s = getComputedStyle(n), b = n.getBoundingClientRect();
      if (!b.width || s.visibility === "hidden") continue;
      if (n.scrollWidth > n.clientWidth + 1 && s.overflowX !== "visible" && !n.title && s.display !== "inline") out.cut.push(n.className + ":" + n.textContent.slice(0, 30));
      let p = n.parentElement;
      while (p && !p.classList.contains("bk")) { const ps = getComputedStyle(p), pb = p.getBoundingClientRect(), open = /auto|scroll/.test(ps.overflowX + ps.overflowY); if (ps.overflowX !== "visible" && !open && (b.right > pb.right + 1.5 || b.left < pb.left - 1.5)) { out.cut.push("out of " + p.className + ":" + n.textContent.slice(0, 30)); break; } if (ps.overflowY !== "visible" && !open && (b.bottom > pb.bottom + 1.5 || b.top < pb.top - 1.5)) { out.cut.push("below " + p.className + ":" + n.textContent.slice(0, 30)); break; } if (open) break; p = p.parentElement; }
    }
    return out;
  });
  return { ...r, what };
}

export async function reach(L, page) {
  const short = await page.evaluate(() => {
    const out = [];
    for (const n of document.querySelectorAll(".bk-head :is(button, a), .bk :is(button, a, input, select, summary)")) {
      if (n.closest("dialog, .visually-hidden") || !n.getClientRects().length || getComputedStyle(n).visibility === "hidden") continue;
      n.scrollIntoView({ block: "center" });
      const own = n.getBoundingClientRect(), x = own.left + own.width / 2, y = own.top + own.height / 2, mine = (i, j) => { const at = document.elementFromPoint(i, j); return Boolean(at) && (n.contains(at) || at.contains(n) && Boolean(at.closest("label"))); };
      const far = (dx, dy) => { let k = 0; while (k < 22 && mine(x + dx * (k + 1), y + dy * (k + 1))) k++; return k; };
      const w = Math.max(own.width, far(-1, 0) + far(1, 0) + 1), h = Math.max(own.height, far(0, -1) + far(0, 1) + 1);
      if (w < 43.5 || h < 43.5) out.push(`${n.id || n.className} ${n.textContent.trim().slice(0, 14)} ${Math.round(w)}x${Math.round(h)}`);
    }
    return out;
  });
  L.same(short, [], "Every control answers over 44 px");
}

export { FAR, HELD, NOW, ORIGIN, X, about, bookOf, livePrices, option, reference, shares, words, tableOf, pause, F, usd, usdTo, widest };
