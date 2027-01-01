import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { launch } from "./lib/browser.mjs";
import { FX, LIVE, NOW, RELEASES, STORED, eventsPayload, loaded, macroPayload, openMacro } from "./lib/macro-world.mjs";
import { DASH, MINUS, clock, crowdFaults, day, layoutFaults, money, num, pct, px, signed, still, tableOf, trt, wordFaults } from "./lib/bench-rig.mjs";
import { KEEPER_PATH } from "./lib/inert-keeper.mjs";
import { macroPage, macroNav } from "../shared/flows-pages.js";

let checks = 0;
const misses = [];
const ok = (c, m) => { checks++; if (!c) misses.push(m); };
const eq = (a, b, m) => { checks++; try { assert.deepEqual(a, b, m); } catch (e) { misses.push(e.message); } };
process.on("exit", () => { if (misses.length) { console.error(misses.join("\n\n") + `\n\n${misses.length} of ${checks} assertions failed`); process.exitCode = 1; } });
const PAGE = "/assets/js/flows-macro.js", VIEWS = "/assets/js/flows-macro-views.js", HELP = "/assets/js/flows-lux-macro.js", UI = "/assets/js/flows-ui.js", TABLE = "/assets/js/flows-lux-table.js", CSS = "/assets/css/flows-lux-macro.css";
const TABS = ["overview", "rates", "markets", "odds"];
const PAY = macroPayload("ok");
const NEVER = /dollar index|\bmajors\b|front month/i;

const FUT = { eq: [["ES", 2], ["NQ", 2], ["RTY", 2], ["YM", 0]], bond: [["ZT", 3], ["ZN", 3], ["ZB", 3]], cmd: [["CL", 2], ["NG", 3], ["GC", 2], ["SI", 2], ["HG", 3]] };
const PAIRS = [["EURUSD", 4], ["USDJPY", 2], ["GBPUSD", 4], ["USDCHF", 4], ["AUDUSD", 4], ["USDCAD", 4], ["USDCNY", 2], ["USDTRY", 2]], COINS = [["BTC", 0], ["ETH", 0], ["SOL", 2]];
const NAME = { ES: "S&P 500", NQ: "Nasdaq-100", RTY: "Russell 2000", YM: "Dow", ZT: "2-year note", ZN: "10-year note", ZB: "Long bond", CL: "Crude oil", NG: "Natural gas", GC: "Gold", SI: "Silver", HG: "Copper", EURUSD: "Euro", USDJPY: "Yen", GBPUSD: "Sterling", USDCHF: "Swiss franc", AUDUSD: "Australian dollar", USDCAD: "Canadian dollar", USDCNY: "Yuan", USDTRY: "Lira", BTC: "Bitcoin", ETH: "Ether", SOL: "Solana" };
const CODE = Object.fromEntries([...Object.values(FUT).flat().map(([k]) => [NAME[k], k]), ["Euro", "6E"], ["Yen", "6J"]]);
const wanted = (p) => [
  ["Equity futures", FUT.eq.map(([k, dp]) => [k, dp, p.futures.products[k], 252])], ["Treasury futures", FUT.bond.map(([k, dp]) => [k, dp, p.futures.products[k], 252])],
  ["Currencies", PAIRS.map(([k, dp]) => [k, dp, p.fx.pairs[k], 252])], ["Energy and metals", FUT.cmd.map(([k, dp]) => [k, dp, p.futures.products[k], 252])], ["Crypto", COINS.map(([k, dp]) => [k, dp, p.crypto[k], 365])],
];

class Bad {
  constructor() { this.list = []; }
  is(got, want, what) { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) this.list.push(`${what}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 260)); }
  that(cond, what) { checks++; if (!cond) this.list.push(what); }
}

async function monitor(o, p = PAY) {
  const bad = new Bad(), rows = await tableOf(o.page, "#mcMonB"), groups = wanted(p);
  bad.is(rows.filter((r) => r.band).map((r) => r.band), groups.map((g) => g[0]), "the five bands stand in their order");
  bad.is(rows.filter((r) => !r.band).map((r) => r.t.parts.filter(Boolean)[0]), groups.flatMap((g) => g[1].map((x) => NAME[x[0]])), "each band holds its own series, each by its name");
  const codes = groups.flatMap((g) => g[1].map((x) => x[0]));
  bad.is(rows.filter((r) => !r.band).map((r, i) => { const own = r.t.parts.filter(Boolean)[1]; return own ? own.split(" ")[0] : (NAME[codes[i]] || "").length > 14 ? codes[i] : null; }), codes, "with its code after it, or a long name alone where both do not fit");
  for (const [band, series] of groups) {
    const note = (rows.find((r) => r.band === band) || {}).note || "", days = series.filter((s) => s[2].status === "ok").map((s) => s[2].chg1);
    if (!days.length) { bad.is(note, "not read tonight", band + " says that none of it was read"); continue; }
    if (band === "Currencies") bad.that(note.startsWith(`dollar up on ${p.fx.breadth.up} of ${p.fx.breadth.n}, lira not counted`), "the currency band counts the dollar's pairs and says which it leaves out: " + note);
    else bad.that(note.startsWith(`${days.filter((v) => v > 0).length} of ${days.length} up`), band + " counts its own risers: " + note);
    bad.that(note.endsWith(day(p.session)), band + " carries its date once: " + note);
  }
  for (const [k, dp, x, year] of groups.flatMap((g) => g[1])) {
    const r = rows.find((q) => q.t && q.t.parts.includes(NAME[k])) || {}, at = (c) => (r[c] || {}).text;
    if (x.status !== "ok") { bad.is([at("px"), at("chg"), at("q")], [DASH, DASH, DASH], k + " was withheld and prints dashes"); bad.that(/^Withheld: .+\.$/.test((r.px || {}).title || ""), k + " says why it is withheld"); continue; }
    const c = x.spark.map((q) => q[1]), last = x.last[1], z = Math.abs(x.chg1 / (x.rv21 / Math.sqrt(year)));
    bad.is([at("px"), at("chg"), at("m"), at("q"), at("v")], [px(last, dp), pct(x.chg1, 2, true), pct(last / c[c.length - 22] - 1, 1, true), pct(last / c[0] - 1, 1, true), pct(x.rv21, 1)], k + " prints its last, day, 21 and 63 sessions and volatility");
    bad.is((r.chg || {}).tone, x.chg1 > 0 ? "up" : x.chg1 < 0 ? "down" : null, k + "'s day is coloured by its sign");
    bad.is((r.z || {}).title, `Moved ${px(z, 1)} of its typical day over 21 sessions`, k + "'s day stands inside its own typical day");
    bad.is((r.rg || {}).title, `At or above ${pct(c.filter((q) => q <= last).length / c.length, 0)} of its ${c.length} closes`, k + "'s last stands among its own closes");
    bad.that((r.sp || {}).marks === 1 && (r.rg || {}).marks === 1, k + " draws its path and its closes");
  }
  return bad.list;
}

const svgText = (page, q) => page.evaluate((s) => [...document.querySelectorAll(s + " svg text")].map((t) => t.textContent), q);
async function curve(o, p = PAY) {
  const bad = new Bad(), text = await svgText(o.page, "#mcCrvB"), rows = p.rates.curve, by = Object.fromEntries(rows.map((r) => [r[0], r])), spread = Math.round(p.rates.spreads.s2s10);
  const months = Math.round((by["10year"][3] - by["2year"][3]) * 100);
  bad.that(text.includes("2s10s " + signed(spread) + " bp"), "the 2s10s stands at its place with its unit: " + text.filter((t) => t.includes("2s10s")).join(" | "));
  for (const r of rows.filter((q) => q[0] !== "7year")) {
    bad.that(text.includes(px(r[1], 2)), r[0] + "'s yield is printed");
    bad.that(text.includes(signed(Math.round((r[1] - r[3]) * 100))), r[0] + "'s change over the month is printed in basis points");
  }
  bad.that(text.includes("bp, " + day(rows[0][4])), "the month's row says the date it is measured from");
  bad.that(text.some((t) => t.startsWith("bp, " + day(rows[0][6]).slice(0, 3))), "and the year's row says its month");
  bad.that(text.includes(signed(spread - months)), "the 2s10s change over the month is the difference of the two");
  bad.that(text.includes("Funds " + px(p.rates.fedFunds[0], 2)), "the policy rate is named on the drawing");
  const meta = await o.page.textContent("#mcCrvM");
  bad.is(meta, day(rows[0][2]) + " \u00b7 3m10s " + signed(p.rates.spreads.s3m10) + " bp", "the pane says its day and the 3m10s");
  return bad.list;
}

const joined = (list) => list.join(", ");
async function calendar(o, p = PAY, src = RELEASES) {
  const bad = new Bad(), rows = await tableOf(o.page, "#mcCalB"), said = (await o.page.textContent("#mcSay .bx-say-r")).replace(/\s+/g, " ");
  const fomc = p.odds.events.find((e) => e.tag === "fomc").markets[0], cpi = p.odds.events.find((e) => e.tag === "cpi").markets[0];
  const find = (name) => rows.find((r) => r.e.text === name) || {};
  const text = (r, k) => (r[k] || {}).text;
  bad.is(rows.map((r) => r.h.text), [...new Map(src.map((r) => [r.at + r.event.replace(/,? [YM]\/[YM]%$/, ""), r])).values()].slice(0, rows.length).map((r) => clock(r.at)), "every release stands at its time in TRT");
  bad.that(rows.length >= 6, "the calendar holds what its pane can show");
  const pce = find("PCE price index").p || {}, whole = `2.7% y/y, ${MINUS}0.2% m/m`;
  bad.that(pce.title === whole && (pce.text === whole || pce.text === "2.7% y/y"), "the two readings of one release share one row, each with its unit: " + JSON.stringify(pce));
  bad.is(text(find("New home sales"), "p"), num(701000), "a count is written short");
  bad.is([text(find("Weekly jobless claims"), "p")], rows.some((r) => r.e.text === "Weekly jobless claims") ? [DASH] : [undefined], "a release with no prior prints a dash");
  bad.is(rows.filter((r) => r.d.text !== "\u2060").map((r) => r.d.text), [...new Set(src.map((r) => day(trt(r.at).slice(0, 10))))].slice(0, rows.filter((r) => r.d.text !== "\u2060").length), "a day is written once, above its releases");
  bad.is(text(find("FOMC interest rate decision"), "c"), "4.00%", "the expected figure stands beside the prior when the feed has one");
  bad.is([text(find("FOMC interest rate decision"), "o"), text(find("Consumer price index (CPI)"), "o")], [pct(fomc.price, 0) + (fomc.thin ? " \u25cb" : ""), pct(cpi.price, 0) + (cpi.thin ? " \u25cb" : "")], "a matched prediction market gives its price, hollow when it is thin");
  bad.that(((find("FOMC interest rate decision").o || {}).title || "").startsWith("Yes: Will the Fed cut rates"), "and its question");
  bad.that(((find("FOMC interest rate decision").o || {}).title || "").endsWith("Thin market.") === fomc.thin, "and says when the market is thin");
  const next = src.find((r) => Date.parse(r.at) > NOW);
  bad.that(said.includes(day(trt(next.at).slice(0, 10)) + " " + clock(next.at) + " TRT"), "the answer line ends with the next release and its time in TRT: " + said);
  return bad.list;
}

async function answer(o, p = PAY) {
  const bad = new Bad(), said = await o.page.textContent("#mcSay .bx-say-t"), b = p.fx.breadth;
  const z = wanted(p).flatMap((g) => g[1].map(([k, , x, y]) => ({ k, x, z: x.status === "ok" ? Math.abs(x.chg1 / (x.rv21 / Math.sqrt(y))) : 0 }))).filter((q) => q.k !== "USDTRY").sort((x, y) => y.z - x.z)[0];
  bad.that(said.startsWith(b.up === 0 ? `The dollar fell on all ${b.n} pairs` : b.up === b.n ? `The dollar rose on all ${b.n} pairs` : `The dollar rose on ${b.up} of ${b.n} pairs`), "the sentence opens with the dollar's count: " + said);
  bad.that(z.z < 1 ? said.endsWith("nothing moved more than its typical day.") : new RegExp(PAIRS.some((q) => q[0] === z.k) ? "moved most\\.$" : "moved most, .*%\\.$").test(said), "and ends with the largest move against its typical day: " + said + " / " + z.k + " " + z.z.toFixed(2));
  return bad.list;
}

const ECON = [["cpi", "Consumer prices", 12], ["unemployment", "Unemployment", 12], ["payrolls", "Payrolls", 12], ["retail-sales", "Retail sales", 12], ["durables", "Durable goods", 12], ["gdp", "GDP, one quarter", 4], ["gdp-per-capita", "GDP per head", 4]];
async function economy(o, p = PAY) {
  const bad = new Bad(), rows = await tableOf(o.page, "#mcRecB"), meta = await o.page.getAttribute("#mcRecM", "title");
  for (const [k, name, per] of ECON) {
    const x = p.economy[k], r = rows.find((q) => q.t.text === name), pt = /percent/i.test(x.unit || "");
    if (x.ageDays > 400) { bad.that(!r, name + " is too old for the table"); bad.that(meta.includes(name.split(",")[0]), name + " is named as left out"); continue; }
    bad.that(Boolean(r), name + " has a row");
    if (!r) continue;
    const s = x.spark.map((q) => q[1]), v = x.last[1], move = (a, b) => (pt ? signed(a - b, 2) + " pt" : pct(a / b - 1, 1, true));
    bad.is([r.c.text, r.y.text], [move(v, x.prev[1]), move(v, s[s.length - 1 - per])], name + " changes in the unit it is counted in");
    bad.is(r.px.text, pt ? px(v, 2) + "%" : /dollars/i.test(x.unit) ? money(v * (/millions/i.test(x.unit) ? 1e6 : /billions/i.test(x.unit) ? 1e9 : 1)) : px(v, 2), name + " prints its last reading");
    bad.that(/ days before the session$/.test(r.x.title) && r.x.title.startsWith("Dated " + day(x.last[0])), name + " says how old it is");
  }
  return bad.list;
}

async function markets(o, p = PAY, pick = "ES") {
  const bad = new Bad(), x = p.futures.products[pick], c = x.spark.map((q) => q[1]), last = x.last[1], hi = Math.max(...c);
  const head = await o.page.textContent("#mcOneM"), facts = await o.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#mcOneB .lx-fact-k")].map((k) => [k.textContent, k.nextElementSibling.textContent])));
  bad.that(head.includes(pick) && /\b[A-Z][a-z]{2} 20\d{2}\b/.test(head) && head.endsWith("close of " + day(x.last[0])), "the pane names the contract with its full year and its close: " + head);
  bad.is([facts["Typical day"], facts["Today against it"], facts["21 sessions"], facts["63 sessions"], facts["Below its high"], facts.Volatility, facts["Contracts traded"]],
    ["\u00b1" + pct(x.rv21 / Math.sqrt(252), 2), px(Math.abs(x.chg1 / (x.rv21 / Math.sqrt(252))), 1) + "\u00d7", pct(last / c[c.length - 22] - 1, 1, true), pct(last / c[0] - 1, 1, true), pct(1 - last / hi, 1), pct(x.rv21, 1), num(x.volume)], "the picked instrument's facts are the payload's");
  const ends = wanted(p).flatMap((g) => g[1]).filter((q) => q[2].status === "ok").map(([k, , q]) => ({ k, v: q.last[1] / q.spark[0][1] - 1 })).sort((a, b) => a.v - b.v), did = (q) => (q.v < 0 ? " lost " : " gained ") + pct(Math.abs(q.v), 1), said = await o.page.textContent("#mcSay .bx-say-t");
  const against = { USDJPY: "yen", USDCHF: "franc", USDCAD: "Canadian dollar", USDCNY: "yuan", USDTRY: "lira" }, full = (q) => "the dollar" + did(q) + " on the " + against[q.k], worded = said.slice("Over 63 sessions ".length, -1).split("; ");
  bad.that(said.startsWith("Over 63 sessions ") && worded.length === 2, "the sentence names both ends of 63 sessions: " + said);
  [ends[0], ends[ends.length - 1]].forEach((q, i) => bad.that(q.k.startsWith("USD") ? [full(q), q.k + did(q)].includes(worded[i]) : String(worded[i]).endsWith(did(q)) && String(worded[i]).toLowerCase().replace(/^the /, "").startsWith(NAME[q.k].toLowerCase()), `${i ? "the largest gain" : "the largest loss"} is told as the reader would say it: ${worded[i]} for ${q.k} ${q.v.toFixed(4)}`));
  const contracts = await svgText(o.page, "#mcCtrB"), pts = p.futures.curves.ES.points;
  bad.that(contracts.includes(pct(pts[pts.length - 1][2] / pts[0][2] - 1, 1, true)), "the contract curve ends at the last contract against the first");
  bad.that(contracts.filter((t) => /^[A-Z][a-z]{2} /.test(t)).every((t) => /^[A-Z][a-z]{2} \u2019\d{2}$/.test(t)) && contracts.some((t) => /\u2019/.test(t)), "a contract's month and year cannot be read as a day: " + contracts.filter((t) => /^[A-Z][a-z]{2} /.test(t)).join(" | "));
  bad.that((await o.page.textContent("#mcCtrM")).startsWith("settled " + day(pts[0][3])), "and the settlement's day is said");
  const prints = await tableOf(o.page, "#mcPrnB"), lg = p.futures.large.byProduct;
  for (const r of prints) {
    const k = CODE[r.t.parts[0]], b = lg[k], side = b.buy[1] + b.sell[1];
    bad.is([r.c.text, r.b.text], [num(b.buy[1] + b.sell[1] + b.none[1] + b.crossed[1]), side ? pct(b.buy[1] / side, 0) : DASH], k + "'s bought share counts only contracts with a side");
  }
  const goods = await tableOf(o.page, "#mcGdsB");
  bad.is(goods.filter((r) => r.band).map((r) => r.band), ["Spot, by day", "By month"], "daily and monthly prices never share a heading");
  for (const [name, k] of [["Crude, WTI", "wti"], ["Copper", "copper"]]) { const q = goods.find((r) => r.t && r.t.text === name), d = p.commodities[k]; bad.is(q && q.c.text, pct(d.chg1 ?? d.chgPrev, 1, true), name + " prints its own change"); }
  return bad.list;
}

async function seasons(o, p = PAY) {
  const bad = new Bad(), rows = await tableOf(o.page, "#mcSeaB"), src = p.seasonality.funds.this;
  bad.is(rows.length, src.length, "every fund has a row");
  for (const f of src) {
    const r = rows.find((q) => q.t.parts.includes(f[0])) || {}, few = f[2] === null || f[2] === undefined;
    bad.is([(r.ak || {}).text, (r.a || {}).title], few ? [DASH, "Fewer than 8 years: no share is shown"] : [`${f[2]} of ${f[1]}`, `Up in ${f[2]} of ${f[1]} years: ${pct(f[3], 0)} to ${pct(f[4], 0)} at 95%`], f[0] + " prints its count and its interval");
  }
  const enough = src.filter((f) => f[2] !== null && f[2] !== undefined), years = enough.map((f) => f[1]), n = [...new Set(years)].sort((a, b) => years.filter((x) => x === b).length - years.filter((x) => x === a).length || b - a)[0], bin = (f) => Math.round(f[2] / f[1] * n), pile = await o.page.evaluate(() => { const g = document.querySelector("#mcSeaB .mc-luck svg g"); return g ? [...g.querySelectorAll("text")].map((t) => ({ t: t.textContent, x: Number(t.getAttribute("x")), y: Number(t.getAttribute("y")) })) : null; });
  if (enough.length > 2) {
    const mid = pile.find((q) => q.t === "half the years"), own = enough.map((f) => ({ f, q: pile.find((q) => q.t === f[0]) })), far = own.filter((e) => e.q).sort((a, b) => Math.abs(bin(b.f) - n / 2) - Math.abs(bin(a.f) - n / 2))[0], unit = (far.q.x - mid.x) / (bin(far.f) - n / 2);
    bad.that(own.every((e) => e.q), "every fund with enough years stands in the pile");
    bad.that(unit > 0 && own.every((e) => e.q && Math.abs(e.q.x - mid.x - (bin(e.f) - n / 2) * unit) < 0.7), "each at its own share of the years: " + own.map((e) => e.f[0] + " " + (e.q ? ((e.q.x - mid.x) / unit + n / 2).toFixed(2) : "none") + "/" + bin(e.f)).join(", "));
    bad.that(own.every((e) => own.every((q) => q === e || !q.q || !e.q || bin(q.f) !== bin(e.f) || Math.abs(q.q.y - e.q.y) > 10)), "and none on top of another");
  }
  const geo = await o.page.evaluate(() => [...document.querySelectorAll('#mcSeaB .lx-tr:not(.lx-th)')].map((r) => { const n = r.querySelector('[data-k="a"]'), svg = n.querySelector("svg"); return { t: r.querySelector(".lx-tk").textContent, w: Number(svg.getAttribute("width")), at: [...svg.querySelectorAll("circle")].map((c) => Number(c.getAttribute("cx"))).pop(), ends: [...svg.querySelectorAll("path")].map((q) => q.getAttribute("d")).filter((d) => /^M[\d.]+ [\d.]+H/.test(d) && !/^M0 /.test(d)).map((d) => d.match(/^M([\d.]+) [\d.]+H([\d.]+)/).slice(1).map(Number))[0] }; }));
  for (const g of geo) {
    const f = src.find((q) => q[0] === g.t);
    if (!g.ends) { bad.that(f[2] === null || f[2] === undefined, g.t + " draws no interval only when it has none"); continue; }
    const X = (v) => 1 + v * (g.w - 2);
    bad.that(Math.abs(g.ends[0] - X(f[3])) < 0.2 && Math.abs(g.ends[1] - X(f[4])) < 0.2 && Math.abs(g.at - X(f[2] / f[1])) < 0.2, `${g.t}'s interval is drawn from its low to its high: ${g.ends} for ${X(f[3]).toFixed(1)} ${X(f[4]).toFixed(1)}`);
  }
  const told = src.filter((f) => f[2] !== null && (f[3] > 0.5 || f[4] < 0.5)).length, said = await o.page.textContent("#mcSay .bx-say-t"), all = src.filter((f) => f[2] !== null && f[2] !== undefined).length;
  bad.is(said, !all ? "Too few years were read to show a share." : told ? `In October, ${told} of ${all} funds ${told === 1 ? "differs" : "differ"} from a coin flip.` : "In October no fund's record can be told from a coin flip.", "the sentence counts the funds whose interval leaves one half out");
  const picked = p.seasonality.performers.this.rows, ways = (n, k) => { let c = 1n; for (let i = 1n; i <= BigInt(k); i++) c = c * (BigInt(n) - i + 1n) / i; return c; };
  const tail = ([, , n, k]) => { let sum = 0n; for (let i = k; i <= n; i++) sum += ways(n, i); return Number(sum) / 2 ** n; }, easiest = Math.max(...picked.map(tail));
  bad.is(await o.page.textContent("#mcScrB .bx-foot"), `Among ${px(Math.ceil(picked.length / easiest), 0)} names flipping coins, ${picked.length} would do as well.`, "a list the feed picked says how many coins would do as well");
  return bad.list;
}

async function gaps(o) {
  const paths = await o.page.evaluate(() => [...document.querySelectorAll("#mcOneB .lx-plot.bx-fill svg path")].filter((q) => Number(q.getAttribute("stroke-width")) === 1.7 && !q.classList.contains("lx-halo")).map((q) => q.getAttribute("d")));
  return paths.length === 2 && paths.every((d) => (d.match(/M/g) || []).length === 1) ? [] : ["a session with no close leaves a gap in the line: " + paths.length + " pieces"];
}
const holed = structuredClone(PAY);
holed.futures.products.ES.spark = holed.futures.products.ES.spark.map((q, i) => (i === 30 ? [q[0], null] : q));

const browser = await launch();
const SIZES = { d: false, w: false, t: true, m: true };
async function settles(size, view, patch = {}) {
  let go = null;
  const held = new Promise((done) => { go = done; }), o = await openMacro(browser, { size, patch, hash: "#view=" + view, answer: (p) => held.then(() => p) });
  const most = { overview: 4, rates: 4, markets: 4, odds: 3 }[view];
  const boxes = () => o.page.evaluate(([phone, n]) => [...document.querySelectorAll("#mcTabs, #mcSay, .bx-view:not([hidden]) .bx-p")].slice(0, n).map((e) => { const b = e.getBoundingClientRect(); return [e.id, Math.round(b.left), Math.round(b.top), Math.round(b.width), phone ? 0 : Math.round(b.height)]; }), [size === "m", size === "m" || view === "odds" ? most : 99]);
  await o.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.macro);
  await o.page.evaluate(() => document.fonts.ready);
  await o.page.waitForTimeout(400);
  await still(o.page);
  const was = await boxes();
  go();
  await loaded(o.page, view);
  const now = await boxes();
  await o.close();
  return now.filter((b, i) => JSON.stringify(b) !== JSON.stringify(was[i])).map((b) => b.join(" "));
}
const near = (page, tab) => page.evaluate((t) => { const x = document.querySelector("#mcV-" + t); return Boolean(x && !x.hidden && document.querySelectorAll('#mc [role="tabpanel"]:not([hidden])').length === 1); }, tab);

const html = macroPage({ username: "t", live: true });
ok(/role="tablist"/.test(html) && TABS.every((t) => html.includes(`id="mcT-${t}"`)) && (html.match(/role="tab"/g) || []).length === 4, "four views, one row of tabs");
ok(!/<script[^>]+flows-macro-views/.test(html) && /data-defer="macro-views" data-src="[^"]*flows-macro-views\.js\?v=/.test(html), "the two later views are a deferred group, not a script");

for (const [size, scrolls] of Object.entries(process.env.PLANTS_ONLY ? {} : SIZES)) {
  const o = await openMacro(browser, { size });
  await loaded(o.page);
  for (const tab of TABS) {
    await o.page.evaluate((t) => document.getElementById("mcT-" + t).click(), tab);
    await loaded(o.page, tab);
    ok(await near(o.page, tab), `${size} ${tab}: one view is shown`);
    eq(await layoutFaults(o.page, { scrolls }), [], `${size} ${tab}: nothing is cut, nothing overlaps, no pane is empty and every target is reachable`);
    eq(await wordFaults(o.page, { never: NEVER }), [], `${size} ${tab}: every sentence is short, in TRT and in the site's words`);
  }
  eq(o.errors, [], `${size}: no page error`);
  eq(o.requests.filter((r) => r === STORED).length, 1, `${size}: the stored board is read once`);
  ok(!o.requests.some((r) => r.startsWith(LIVE)), `${size}: with the live switch off nothing asks for a live figure`);
  await o.close();
}
const MOUSE = { size: [720, 3000], touch: false };
async function narrow(patch = {}, tab = "overview") {
  const o = await openMacro(browser, { ...MOUSE, patch, hash: "#view=" + tab });
  try { await loaded(o.page, tab); return await crowdFaults(o.page); } finally { await o.close(); }
}
for (const tab of TABS) eq(await narrow({}, tab), [], `a narrow window with a mouse, ${tab}: two lines never share one line's height`);

for (const size of ["d", "m"]) for (const tab of TABS) eq(await settles(size, tab), [], `${size} ${tab}: nothing on the page moves when the figures land`);

const HOLD = {
  monitor: [{}, "overview", monitor], curve: [{}, "overview", curve], calendar: [{}, "overview", calendar], answer: [{}, "overview", answer],
  economy: [{}, "rates", economy], markets: [{}, "markets", markets], seasons: [{}, "odds", seasons], gaps: [{ payload: holed }, "markets", gaps],
};
async function judged([opts, view, judge], patch = {}, extra = {}) {
  const o = await openMacro(browser, { ...opts, ...extra, patch, hash: extra.hash || (view === "overview" ? "" : "#view=" + view) });
  try { await loaded(o.page, view); return await judge(o, (extra.payload || opts.payload) ?? PAY); } finally { await o.close(); }
}
for (const [name, held] of Object.entries(HOLD)) eq(await judged(held), [], name + " holds on the stored board");

const withheld = macroPayload("limited"), empty = macroPayload("failed"), thin = macroPayload("odds-thin"), old = structuredClone(PAY), cut = structuredClone(PAY), few = macroPayload("season-few"), points = structuredClone(PAY), franc = structuredClone(PAY);
franc.fx.pairs.USDCHF.spark = franc.fx.pairs.USDCHF.spark.map((q, i) => (i ? q : [q[0], q[1] * 0.8]));
old.economy.unemployment.ageDays = 720;
points.economy.unemployment = { ...points.economy.unemployment, unit: "Percent", last: ["2026-09-01", 4], prev: ["2026-08-01", 4.1] };
for (const x of Object.values(cut.futures.products)) if (x.label) x.label = x.label.replace(" 20", " ");
for (const c of Object.values(cut.futures.curves)) for (const q of c.points || []) q[1] = q[1].replace(" 20", " ");
ok(withheld.fx.pairs.EURUSD.status !== "ok" && Object.values(empty.futures.products).every((x) => x.status !== "ok"), "one world withholds a pair and one every future");
ok(thin.odds.events.some((e) => e.markets[0] && e.markets[0].thin), "the thin world holds a thin market");
eq(await judged(HOLD.monitor, {}, { payload: withheld }), [], "a withheld series prints a dash and its reason");
eq(await judged(HOLD.monitor, {}, { payload: empty }), [], "a band with nothing read says so");
eq(await judged(HOLD.calendar, {}, { payload: thin }), [], "a thin market is hollow and says so");
eq(await judged(HOLD.economy, {}, { payload: old }), [], "a series last read years ago leaves the table and is named");
eq(await judged(HOLD.economy, {}, { payload: points }), [], "a rate changes in points");
eq(await judged(HOLD.markets, {}, { payload: cut }), [], "a contract stored with a two-digit year is written in full");
eq(await judged(HOLD.seasons, {}, { payload: few }), [], "a fund with too few years shows no share");
eq(await judged(HOLD.markets, {}, { payload: franc }), [], "a dollar that gained most is told as the dollar's gain on the franc");
async function told(o) {
  const bad = new Bad(), rows = (await tableOf(o.page, "#mcSeaB")).map((r) => r.t.parts.filter(Boolean));
  bad.that(rows.length > 9 && rows.every((r) => r.length === 2 && r[1] !== r[0]), "each fund's name stands under its ticker: " + JSON.stringify(rows.filter((r) => r.length !== 2).slice(0, 3)));
  bad.is(await o.page.evaluate(() => [...document.querySelectorAll("#mcSeaB .lx-tb .lx-tr")].every((r) => { const own = r.querySelector(".lx-tf"); if (!own) return false; const a = r.querySelector(".lx-tk").getBoundingClientRect(), b = own.getBoundingClientRect(), q = r.getBoundingClientRect(); return b.top >= a.bottom - 1 && b.bottom <= q.bottom && Math.abs(a.left - b.left) < 1; })), true, "in the row, on one edge with it");
  return bad.list;
}
eq(await judged([{ size: "m" }, "odds", told]), [], "a phone names each fund");

async function tabsHold(o) {
  const bad = new Bad(), { page } = o, at = () => page.evaluate(() => ({ on: document.querySelector('#mcTabs [aria-selected="true"]').dataset.v, focus: document.activeElement.dataset.v || null, hash: location.hash }));
  await page.focus("#mcT-overview");
  for (const [key, want] of [["ArrowRight", "rates"], ["ArrowRight", "markets"], ["End", "odds"], ["ArrowRight", "overview"], ["ArrowLeft", "odds"], ["Home", "overview"]]) {
    await page.keyboard.press(key);
    const now = await at();
    bad.is([now.on, now.focus, now.hash], [want, want, "#view=" + want], key + " moves to " + want);
  }
  return bad.list;
}
eq(await judged([{}, "overview", tabsHold]), [], "the arrow keys, Home and End walk the views and the address follows");
for (const [hash, view, pick] of [["#view=commodities", "markets", "CL"], ["#view=fx", "markets", "EURUSD"], ["#view=crypto", "markets", "BTC"], ["#view=seasonality", "odds", null], ["#view=nothing", "overview", null], ["#view=markets&i=GC", "markets", "GC"]]) {
  const o = await openMacro(browser, { hash });
  await loaded(o.page, view);
  const got = await o.page.evaluate(() => [document.querySelector('#mcTabs [aria-selected="true"]').dataset.v, window.FlowsUI.macro.state().pick]);
  ok(got[0] === view && (!pick || got[1] === pick), `an address kept from before opens its view: ${hash} gives ${got}`);
  await o.close();
}

async function crosshair(o) {
  const bad = new Bad(), { page } = o, x = PAY.futures.products.ES.spark, plot = page.locator("#mcOneB .bx-fill"), meta = () => page.textContent("#mcOneM");
  const rest = await meta();
  await plot.focus();
  await page.keyboard.press("ArrowLeft");
  bad.that((await meta()).startsWith(day(x[x.length - 1][0]) + "  " + px(x[x.length - 1][1], 2)), "the first key reads the last session: " + await meta());
  await page.keyboard.press("ArrowLeft");
  bad.that((await meta()).startsWith(day(x[x.length - 2][0]) + "  " + px(x[x.length - 2][1], 2) + "  " + pct(x[x.length - 2][1] / x[x.length - 3][1] - 1, 2, true)), "the next reads the session before it with its move: " + await meta());
  const held = await meta();
  await plot.evaluate((h) => { h.querySelector("svg").dataset.old = "1"; const box = [h.clientWidth - 3, h.clientHeight - 3]; h.style.flex = "none"; h.style.width = box[0] + "px"; h.style.height = box[1] + "px"; });
  await page.waitForFunction(() => !document.querySelector("#mcOneB .bx-fill svg[data-old]"), null, { timeout: 8000 }).catch(() => null);
  bad.that(await meta() === held && await page.locator("#mcOneB .bx-fill .lx-rule-r").count() === 1, "a redraw keeps the crosshair and its words: " + await meta() + " after " + held);
  await page.keyboard.press("Escape");
  bad.is(await meta(), rest, "Escape gives the pane its own line back");
  const box = await plot.boundingBox();
  await page.mouse.move(box.x + 2, box.y + 40);
  bad.that((await meta()).startsWith(day(x[0][0])), "the pointer at the left edge reads the first session: " + await meta());
  return bad.list;
}
eq(await judged([{}, "markets", crosshair]), [], "the chart is read by key and by pointer in the pane's own line");

async function kept(o) {
  const bad = new Bad(), { page } = o, days = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 0, 5) + i * 864e5).toISOString().slice(0, 10));
  await page.evaluate((all) => {
    const host = document.createElement("div"), note = document.createElement("span");
    host.id = "zzLines";
    note.id = "zzNote";
    host.style.cssText = "position:fixed;left:0;top:0;width:640px;height:220px";
    document.body.append(host, note);
    const chart = window.FlowsUI.bench.lines(host, { read: note });
    window.__lines = (from, none) => chart.set({ dates: all.slice(from, from + 30), series: none ? [] : [{ k: "a", name: "A", v: all.slice(from, from + 30).map((_, i) => 100 + from + i) }] });
    window.__lines(0);
  }, days);
  await page.waitForSelector("#zzLines svg");
  await page.focus("#zzLines");
  for (const k of ["End", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(k);
  const said = () => page.evaluate(() => document.getElementById("zzNote").textContent);
  const day = (await said()).split("  ")[0];
  await page.evaluate(() => window.__lines(5));
  const now = (await said()).split("  ")[0];
  bad.that(Boolean(day) && now === day, "new data keeps the day the reader is on, not the place: " + day + " then " + now);
  await page.evaluate(() => window.__lines(5, true));
  bad.is(await said(), "", "a chart with nothing to draw reads nothing");
  return bad.list;
}
eq(await judged([{}, "markets", kept]), [], "a redraw with new data keeps the day being read, and an empty chart reads nothing");
const JS = new URL("../assets/js/", import.meta.url), asWritten = (f) => readFileSync(new URL(f, JS), "utf8");
function nameless(src) {
  const out = [];
  for (const m of src.matchAll(/(?<![\w.])scrub\(host, \{|\b(?:B|bench)\.scrub\(/g)) {
    let depth = 0, i = m.index + m[0].indexOf("(");
    for (; i < src.length; i++) { if (src[i] === "(") depth++; else if (src[i] === ")" && --depth === 0) break; }
    if (!/\bkeys\s*:/.test(src.slice(m.index, i))) out.push(m[0]);
  }
  return out;
}
const readers = readdirSync(JS).filter((f) => /^flows.*\.js$/.test(f) && !f.endsWith(".bundle.js"));
eq(readers.filter((f) => nameless(asWritten(f)).length), [], "every reading of a bench chart is named by its day or contract, never by its place");
ok(nameless(asWritten("flows-pos.js").replace("keys: () => S.flows.days, ", "")).length === 1, "PLANTED WRONG BUILD caught: a reading named by its place");

async function contractKeys(o) {
  const bad = new Bad(), { page } = o, es = PAY.futures.curves.ES.points, plot = page.locator("#mcCtrB .bx-fill"), meta = () => page.textContent("#mcCtrM"), rest = await meta(), year = (l) => l.replace(/^([A-Z][a-z]{2}) (?:20)?(\d{2})$/, "$1 \u2019$2");
  await plot.focus();
  await page.keyboard.press("Home");
  bad.that((await meta()).startsWith(year(es[0][1])) && (await meta()).includes("S&P 500 " + px(es[0][2], 2)), "the first key reads the first contract month: " + await meta());
  await page.keyboard.press("End");
  bad.that((await meta()).startsWith(year(es[es.length - 1][1])) && (await meta()).includes("S&P 500 " + px(es[es.length - 1][2], 2)), "and the last its own settlement: " + await meta());
  await page.keyboard.press("Escape");
  bad.is(await meta(), rest, "Escape gives the pane its own line back");
  return bad.list;
}
eq(await judged([{}, "markets", contractKeys]), [], "each contract month's prices are read by key");

async function pickRow(o) {
  await o.page.click('#mcMonB .lx-tr:has(.lx-tk:text-is("Gold")) .lx-go');
  await loaded(o.page, "markets");
  const got = await o.page.evaluate(() => [document.querySelector('#mcTabs [aria-selected="true"]').dataset.v, document.getElementById("mcOneT").textContent, location.hash, document.querySelector("#mcInsB [data-on] .lx-tk").textContent]);
  return JSON.stringify(got) === JSON.stringify(["markets", "Gold futures", "#i=GC&view=markets", "Gold"]) ? [] : ["a row opens its instrument: " + got];
}
eq(await judged([{}, "overview", pickRow]), [], "a row of the monitor opens that instrument");

async function sheets(o) {
  const bad = new Bad(), { page } = o;
  await page.click("#mcCrv .ui-more");
  const rows = await page.$$eval("#bxSheet[open] tbody tr", (a) => a.map((r) => [...r.children].map((c) => c.textContent)));
  bad.is(rows.map((r) => r[1]), PAY.rates.curve.map((r) => px(r[1], 2) + "%"), "the curve's table holds every maturity");
  bad.is(rows.map((r) => r[4]), PAY.rates.curve.map((r) => signed(Math.round((r[1] - r[3]) * 100))), "and its change over the month");
  await page.keyboard.press("Escape");
  bad.is(await page.evaluate(() => [document.querySelector("#bxSheet").open, document.activeElement.textContent]), [false, "Table"], "Escape closes it and focus returns to its button");
  return bad.list;
}
eq(await judged([{}, "overview", sheets]), [], "the curve has a table a keyboard can open and leave");

const FAILED = "The figures could not be read just now.", UNPUBLISHED = "Tonight's run has not published this yet.";
const CASES = { 500: () => ({ httpStatus: 500, body: "{}" }), 503: () => ({ httpStatus: 503, body: "{}" }), dropped: () => "abort", unreadable: () => ({ status: "unreadable" }), garbled: () => ({ httpStatus: 200, body: "not json" }) };
const lines = (page) => page.evaluate(() => ({ say: document.querySelector("#mcSay .bx-say-t").textContent, status: document.getElementById("mcStatus").textContent, retry: [...document.querySelectorAll("#mc button")].filter((b) => b.textContent === "Retry").length, panes: [...document.querySelectorAll("#mcV-overview .bx-p")].filter((x) => x.checkVisibility()).map((x) => x.querySelector(".bx-b").innerText.trim()) }));
const failed = async (o) => { const bad = new Bad(), t = await lines(o.page); bad.is([t.say, t.status, t.retry], [FAILED, FAILED, 1], "a failed read is said once, with one Retry"); bad.that(t.panes.every((x) => x === DASH + " not read" || /^Date/.test(x)), "and every pane it feeds says it was not read: " + t.panes.join("|")); return bad.list; };
const unpublished = async (o) => { const bad = new Bad(), t = await lines(o.page); bad.is([t.say, t.status, t.retry], [UNPUBLISHED, UNPUBLISHED, 0], "a board that is not published yet says so and offers no Retry"); bad.that(t.panes.every((x) => x === DASH + " not published yet" || /^Date/.test(x)), "in every pane it feeds: " + t.panes.join("|")); return bad.list; };
for (const [name, body] of Object.entries(CASES)) eq(await judged([{ answer: body }, "overview", failed]), [], name + ": a failed read is said to have failed");
eq(await judged([{ answer: () => ({ status: "pending" }) }, "overview", unpublished]), [], "an unpublished board is said to be unpublished");

async function inflight(patch = {}) {
  let let_go;
  const gate = new Promise((r) => { let_go = r; }), o = await openMacro(browser, { patch, answer: async (p) => { await gate; return p; } });
  await o.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.macro);
  const t = await lines(o.page), waits = await o.page.$$eval("#mcV-overview .bx-b", (a) => a.filter((x) => x.dataset.wait).length), bad = new Bad();
  bad.that(!t.say.includes("could not") && !t.say.includes("not published") && t.retry === 0 && t.panes.every((x) => x === ""), "while the read is on its way no pane says it failed: " + t.say + "|" + t.panes.join("|"));
  bad.that(waits >= 4, "each pane shows that it is waiting");
  let_go();
  await loaded(o.page);
  bad.is((await lines(o.page)).status, "Macro board loaded.", "and the board is announced when it lands");
  await o.close();
  return bad.list;
}
eq(await inflight(), [], "a read in flight looks like a page about to arrive");

async function retry(patch = {}, second = null) {
  const bad = new Bad();
  let n = 0;
  const o = await openMacro(browser, { patch, inert: [KEEPER_PATH], answer: (p) => (n++ === 0 || second ? { httpStatus: 500, body: "{}" } : p) });
  await loaded(o.page);
  await o.page.focus("#mcRetry");
  await o.page.keyboard.press("Enter");
  await o.page.waitForFunction((k) => window.FlowsUI.macro.state().pending === false && performance.now() > k, await o.page.evaluate(() => performance.now()) + 60);
  await still(o.page);
  const t = await lines(o.page), where = await o.page.evaluate(() => document.activeElement.id);
  bad.is(o.requests.filter((r) => r === STORED).length, 2, "Retry reads the board again");
  if (second) { bad.is([t.say, where], [FAILED, "mcRetry"], "a Retry that fails keeps the keyboard on Retry"); }
  else { bad.is([t.status, t.retry, where], ["Macro board loaded.", 0, "mcStatus"], "a Retry that works draws the board and leaves the keyboard on its status"); }
  await o.close();
  return bad.list;
}
eq(await retry(), [], "Retry works");
eq(await retry({}, true), [], "and a failed Retry can be pressed again");

async function liveHold(o) {
  const bad = new Bad(), { page, requests } = o, asked = () => requests.filter((r) => r.startsWith(LIVE)).length, body = FX.live.ok;
  await page.waitForFunction(() => window.FlowsUI.macro.state().liveAt > 0);
  await still(page);
  bad.is(requests.filter((r) => r.startsWith(LIVE)), [LIVE + "?part=board"], "the overview asks for one live part");
  const row = (await tableOf(page, "#mcMonB")).find((r) => r.t && r.t.parts.includes("Bitcoin")), rows = await tableOf(page, "#mcMonB");
  bad.that(/^Read \d\d:\d\d TRT$/.test(row.px.title), "a live figure says when it was read: " + row.px.title);
  bad.that(rows.find((r) => r.band === "Crypto").note.includes("read "), "and so does its band");
  bad.that(Boolean(body), "the live fixture is present");
  const first = asked();
  await page.clock.runFor(4 * 60 * 1000);
  bad.is(asked(), first, "nothing is read again inside five minutes");
  await page.clock.runFor(90 * 1000);
  bad.that(asked() === first + 1, "and once after them");
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => true }); document.dispatchEvent(new Event("visibilitychange")); });
  const away = asked();
  await page.clock.runFor(11 * 60 * 1000);
  bad.is(asked(), away, "a hidden tab reads nothing");
  return bad.list;
}
const LIVE_VIEW = [{ live: true }, "overview", liveHold];
eq(await judged(LIVE_VIEW), [], "the live read is shared, slow and quiet when the page is hidden");

const PLANTS = [
  ["the luck of an exact count and not of one as good", HOLD.seasons, { [VIEWS]: [["for (let i = n; i >= k; i--) { all += c; c = c * i / (n - i + 1); }", "for (let i = n; i >= k; i--) { all = c; c = c * i / (n - i + 1); }"]] }],
  ["the spread printed without its unit", HOLD.curve, { [PAGE]: [['text: (slim ? "" : "2s10s ") + bp(d.s.v) + (tiny ? "" : " bp") }', 'text: (slim ? "" : "2s10s ") + bp(d.s.v) }']] }],
  ["the curve's changes with no date they are measured from", HOLD.curve, { [PAGE]: [['put3(2, (tiny ? "" : "bp, ") + d.month,', 'put3(2, "bp, month",']] }],
  ["the 2s10s taken the wrong way round", HOLD.curve, { [PAGE]: [["Math.round((ten[q] - two[q]) * 100)", "Math.round((two[q] - ten[q]) * 100)"]] }],
  ["a missing value drawn as zero", HOLD.monitor, { [PAGE]: [["put(n, known(v) ? F.pct(v, dp, true) : null, o.tone ? L.toneOf(v) : undefined)", "put(n, F.pct(known(v) ? v : 0, dp, true), o.tone ? L.toneOf(v) : undefined)"]] }, { payload: withheld }],
  ["a typical day of a coin counted in trading days", HOLD.monitor, { [PAGE]: [['g === "coin" ? YEAR_COIN : YEAR', "YEAR"]] }],
  ["the dollar count off by one", HOLD.monitor, { [PAGE]: [['"dollar up on " + b.up + " of " + b.n', '"dollar up on " + b.up + " of " + (b.n + 1)']] }],
  ["the lira's exclusion not said", HOLD.monitor, { [PAGE]: [['(brief ? "" : ", lira not counted")', '""']] }],
  ["21 sessions counted as 20", HOLD.monitor, { [PAGE]: [["m1: back(sp, 21)", "m1: back(sp, 20)"]] }],
  ["a thin market drawn solid", HOLD.calendar, { [HELP]: [['chance(m.price) + (m.thin ? " \\u25cb" : "")', "chance(m.price)"]] }, { payload: thin }],
  ["odds with no question behind them", HOLD.calendar, { [HELP]: [['const marketSaid = (m) => (m.outcome ? m.outcome + ": " : "") + m.question + (m.thin ? " Thin market." : "");', "const marketSaid = () => null;"]] }],
  ["the zone named Eastern", HOLD.calendar, { [UI]: [['(zone === false ? "" : " TRT")', '(zone === false ? "" : " ET")']] }],
  ["a release an hour off", HOLD.calendar, { [PAGE]: [['f: (n, r) => put(n, F.time(r.at, false)) },', 'f: (n, r) => put(n, F.time(Date.parse(r.at) - 36e5, false)) },']] }],
  ["two readings of one release on two rows", HOLD.calendar, { [HELP]: [['name = tidy(String(r.event).replace(RATE, ""))', "name = tidy(String(r.event))"]] }],
  ["a phone's funds by ticker alone", [{ size: "m" }, "odds", told], { [HELP]: [["n.classList.add(\"is-over\"); c.f(n, r, q);", "T.cell.name({ ...o, firm: false }).f(n, r, q);"]] }],
  ["the dollar's gain told as the other currency's", HOLD.markets, { [PAGE]: [["\"the dollar\" + went(r) + \" on \" + SAID[r.k].replace(\"Swiss \", \"\")", "SAID[r.k] + went(r)"]] }, { payload: franc }],
  ["a loss told as a gain", HOLD.markets, { [PAGE]: [["(r.q1 < 0 ? \" lost \" : \" gained \")", "(r.q1 < 1 ? \" gained \" : \" lost \")"]] }],
  ["a sentence about the yen when the euro moved most", HOLD.answer, { [PAGE]: [["Math.abs(y.z) - Math.abs(x.z))[0]", "Math.abs(x.z) - Math.abs(y.z))[0]"]] }],
  ["a rate change printed as a relative percent", HOLD.economy, { [PAGE]: [['pt = /percent/i.test(x.unit || "")', "pt = false"]] }, { payload: points }],
  ["an old reading shown as current", HOLD.economy, { [PAGE]: [["OLD_DAYS = 400", "OLD_DAYS = 4000"]] }, { payload: old }],
  ["a stored two-digit year printed as it came", HOLD.markets, { [PAGE]: [['label.replace(/^([A-Z][a-z]{2}) (\\d{2})$/, "$1 20$2")', "label"]] }, { payload: cut }],
  ["a code standing where the name belongs", HOLD.monitor, { [PAGE]: [['h("b", { class: "lx-tk" }, r.name)', 'h("b", { class: "lx-tk" }, r.k)']] }],
  ["contracts placed by their number and not by their month", [{}, "markets", contractKeys], { [VIEWS]: [["const m = months[i], x = Math.round(X(m)) + 0.5, got", "const m = months[Math.max(0, i - 1)], x = Math.round(X(m)) + 0.5, got"]] }],
  ["a contract's year read as a day", HOLD.markets, { [VIEWS]: [['20(\\d{2})$/, "$1 \\u2019$2"), names', '20(\\d{2})$/, "$1 $2"), names']] }],
  ["contracts with no side counted as sold", HOLD.markets, { [VIEWS]: [["const side = b.buy[1] + b.sell[1];", "const side = b.buy[1] + b.sell[1] + b.none[1] + b.crossed[1];"]] }],
  ["a settlement with no day", HOLD.markets, { [VIEWS]: [['"settled " + ', '"" && "settled " + ']] }],
  ["an interval drawn on its share alone", HOLD.seasons, { [VIEWS]: [["`M${f1(X(d.lo))} ${y}H${f1(X(d.hi))}M${f1(X(d.lo))}", "`M${f1(at)} ${y}H${f1(at)}M${f1(X(d.lo))}"]] }],
  ["names of the pile written over each other", [{}, "odds", async (o) => (await layoutFaults(o.page, { scrolls: false })).filter((q) => q.startsWith("TEXT OVER TEXT"))], { [VIEWS]: [["Math.abs(q.k - k) * step < (room(q.t) + room(r.t)) / 2 + 1", "q.k === k"]] }],
  ["a name one year from its own count", HOLD.seasons, { [VIEWS]: [["const k = at(r); let up = 0;", "const k = at(r) + (r.t === p.own[0].t ? 1 : 0); let up = 0;"]] }],
  ["a coin flip counted as a season", HOLD.seasons, { [PAGE]: [["r[3] > 0.5 || r[4] < 0.5", "r[2] / r[1] > 0.5"]] }],
  ["a gap bridged", HOLD.gaps, { [HELP]: [["for (const part of runs(pts)) {", "for (const part of [pts.filter(Boolean)]) {"]] }],
  ["a failed read worded as unpublished", [{ answer: CASES[500] }, "overview", failed], { [PAGE]: [["S.bad = !m.body || m.body.status === \"unreadable\";", "S.bad = false;"]] }],
  ["an unreadable row worded as unpublished", [{ answer: CASES.unreadable }, "overview", failed], { [PAGE]: [['S.bad = !m.body || m.body.status === "unreadable";', "S.bad = !m.body;"]] }],
  ["an unpublished board worded as a failure", [{ answer: () => ({ status: "pending" }) }, "overview", unpublished], { [PAGE]: [['S.bad = !m.body || m.body.status === "unreadable";', "S.bad = !m.body || !S.macro;"]] }],
  ["a live read every thirty seconds", LIVE_VIEW, { [PAGE]: [["LIVE_EVERY_MS = 300000", "LIVE_EVERY_MS = 30000"]] }],
  ["a live read while the tab is hidden", LIVE_VIEW, { [PAGE]: [["if (!S.liveOn || document.hidden || !S.macro) return;", "if (!S.liveOn || !S.macro) return;"], ["setInterval(() => { if (!document.hidden) loadLive(needed()); }, LIVE_EVERY_MS)", "setInterval(() => { loadLive(needed()); }, LIVE_EVERY_MS)"]] }],
  ["a live figure with no reading time", LIVE_VIEW, { [PAGE]: [['r.none || (r.at ? "Read " + F.time(r.at) : r.d', "r.none || (r.d"]] }],
  ["arrow keys that skip a view", [{}, "overview", tabsHold], { [HELP]: [['e.key === "ArrowRight" ? (i + 1) % tabs.length', 'e.key === "ArrowRight" ? (i + 2) % tabs.length']] }],
  ["a redraw that drops the reading", [{}, "markets", crosshair], { [HELP]: [["host.addEventListener(\"lx-paint\", () => { if (at === null) return; const names = o.keys && o.keys(), j = names ? names.indexOf(key) : key; at = -1; set(j === -1 ? null : j, false); });", ""]] }],
  ["a redraw that keeps the place, not the day", [{}, "markets", kept], { [HELP]: [["j = names ? names.indexOf(key) : key; at = -1;", "j = at; at = -1;"]] }],
  ["a reading that outlives its chart", [{}, "markets", kept], { [HELP]: [["      if (i === null) read(node, null);\n      if (!P || !cross) return null;\n", "      if (!P || !cross) return null;\n      if (i === null) read(node, null);\n"]] }],
  ["a crosshair one session late", [{}, "markets", crosshair], { [VIEWS]: [["c = pct(i), text = (days ? F.day(when[i]) : F.time(when[i]))", "c = pct(i), text = (days ? F.day(when[Math.max(0, i - 1)]) : F.time(when[i]))"]] }],
];
for (const [name, held, patch, extra] of PLANTS) ok((await judged(held, patch, extra)).length > 0, "PLANTED WRONG BUILD caught: " + name);
ok((await inflight({ [PAGE]: [["const lack = () => (S.pending ? \"\" : S.bad", "const lack = () => (S.pending || S.bad"]] })).length > 0, "PLANTED WRONG BUILD caught: a read on its way worded as failed");
ok((await retry({ [PAGE]: [["function retry() { if (S.pending) return; S.refocus = true; boot(); }", "function retry() { if (S.pending) return; S.refocus = true; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a Retry that re-runs nothing");
ok((await retry({ [PAGE]: [["S.refocus = true; boot(); }", "boot(); }"]] }, true)).length > 0, "PLANTED WRONG BUILD caught: focus lost after a failed Retry");

async function layoutPlant(patch, size, view, extra = {}) {
  const o = await openMacro(browser, { size, patch, hash: "#view=" + view, ...extra });
  try { await loaded(o.page, view); return (await layoutFaults(o.page, { scrolls: SIZES[size] })).concat(await wordFaults(o.page, { never: NEVER })); } finally { await o.close(); }
}
const said = (text) => ({ [PAGE]: [['if (!S.macro) return lack();\n    if (S.view === "rates")', `if (!S.macro) return lack();\n    if (S.view) return ${JSON.stringify(text)};\n    if (S.view === "rates")`]] });
for (const [name, patch, size, view] of [
  ["a page taller than the screen", { [CSS]: [[".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 130dvh; }"]] }, "d", "overview"],
  ["a column too narrow for its figure", { [PAGE]: [['last: { k: "px", t: "Last", min: 72,', 'last: { k: "px", t: "Last", min: 22, w: "22px",']] }, "d", "overview"],
  ["a sentence of fifteen words", said("One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen."), "d", "overview"],
  ["a word the site never uses", said("From the tape."), "d", "overview"],
  ["a wallet address", said("0x" + "ab".repeat(20)), "d", "overview"],
  ["a broken value", said("The dollar rose on undefined pairs."), "d", "overview"],
  ["a dollar index the feed does not have", said("The dollar index fell."), "d", "overview"],
  ["the pairs called majors", said("The dollar rose on 3 of 7 majors."), "d", "overview"],
  ["the most active contract called the front month", { [VIEWS]: [['r.d ? "close of " + F.day(r.d) : ""].filter(Boolean).join(MID)', 'r.d ? "front month" : ""].filter(Boolean).join(MID)']] }, "d", "markets"],
]) ok((await layoutPlant(patch, size, view)).length > 0, "PLANTED WRONG BUILD caught: " + name);
ok((await settles("m", "overview", { [CSS]: [[".bx-b[data-wait] { min-height: var(--bx-wait, 544px); }", ".bx-b[data-wait] { min-height: 40px; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a phone page that moves when its figures land");
ok((await narrow({ [PAGE]: [["get fill() { return B.flow() ? null : [24, B.WIDE.matches ? 44 : 26]; }", "fill: [24, 26]"]] })).length > 0, "PLANTED WRONG BUILD caught: two lines at one line's height");

ok(macroNav("<nav></nav>").length > 0, "the page keeps its place in the sidebar");
await browser.close();
if (!misses.length) console.log(`\u2713 flows-macro-render: ${checks} assertions: Macro's four views at four sizes, every figure against the stored board, its states and its live read, ${PLANTS.length + 14} planted wrong builds caught`);
