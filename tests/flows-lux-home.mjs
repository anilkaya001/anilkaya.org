import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { NEWS_NOTICE_RE, NEWS_RELEASE_WIRES, newsTier as leafTier } from "../shared/flows-news.js";
import { pricedReports } from "../shared/flows-er-payload.js";

const SRC = readFileSync(new URL("../assets/js/flows-lux-home.js", import.meta.url), "utf8");
let checks = 0;
function pureOf(patch = []) {
  let text = SRC;
  for (const [from, to] of patch) { assert.equal(text.split(from).length, 2, "mutant anchor once: " + from.slice(0, 90)); text = text.replace(from, () => to); }
  const ctx = {};
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(text, ctx);
  return ctx.__LuxHomeTest;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const plain = (v) => JSON.parse(JSON.stringify(v));

const SOURCES = ["Daily Ledger", "PR Newswire", "GlobeNewswire", "Business Wire", "Newsfile Corp.", "Wire Weekly", "PRWeb Digest", "", null];
const HEADS = [
  "Rates hold as the committee meets", "Orbel raises its outlook for the year", "SHAREHOLDER ALERT: a firm looks into Orbel", "Hale LLP reminds investors of a deadline",
  "A class action is filed over the merger", "Vantor opens a new plant - Daily Ledger", "Norrin and Teal agree on a price", "Law offices move downtown", "Quill reports on Thursday",
];

function judge(T) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, r = rng(29);

  for (let k = 0; k < 500; k++) {
    const n = 1 + Math.floor(6 * r()), gap = 10 + Math.floor(8 * r()), lo = Math.floor(20 * r()), hi = lo + (n - 1) * gap + Math.floor(160 * r());
    const tags = Array.from({ length: n }, (_, i) => ({ i, y: lo - 30 + (hi - lo + 60) * r() })), was = tags.map((q) => q.y), out = T.spreadOut(tags, gap, lo, hi);
    const by = tags.slice().sort((a, b) => was[a.i] - was[b.i] || a.i - b.i);
    t(out === tags && tags.length === n, "the labels handed in are the labels moved");
    t(by.every((q, i) => !i || q.y - by[i - 1].y >= gap - 1e-9), "labels keep their distance and their order");
    t(by.every((q) => q.y >= lo - 1e-9 && q.y <= hi + 1e-9), "labels stay between the two ends");
    const apart = by.every((q, i) => was[q.i] >= lo && was[q.i] <= hi && (!i || was[q.i] - was[by[i - 1].i] >= gap));
    if (apart) t(tags.every((q) => q.y === was[q.i]), "labels that already stand apart are left where they are");
  }

  for (let k = 0; k < 300; k++) {
    const nets = Array.from({ length: Math.floor(40 * r()) }, () => (r() < 0.1 ? null : Math.round(12 * (r() - 0.5)))), now = r() < 0.05 ? null : Math.round(14 * (r() - 0.5)), got = T.standing(nets, now);
    const seen = nets.filter((v) => v !== null);
    if (now === null || !seen.length) { t(got === null, "with no figure or no past there is no place"); continue; }
    let less = 0;
    for (const v of seen) if (v < now) less++;
    const rest = seen.length - less;
    t(got.below === less / seen.length, "the share below counts what is strictly below");
    t(got.of === seen.length + 1 && got.sold === less < rest && got.place === (less < rest ? less : rest) + 1, "the place is counted from the nearer end, today included");
  }
  t(JSON.stringify(plain(T.standing([1, 2, 3, 4], 0))) === JSON.stringify({ sold: true, place: 1, of: 5, below: 0 }), "the lowest of five is the most sold");
  t(JSON.stringify(plain(T.standing([1, 2, 3, 4], 9))) === JSON.stringify({ sold: false, place: 1, of: 5, below: 1 }), "the highest of five is the most bought");

  const rule = new Intl.PluralRules("en", { type: "ordinal" }), tail = { one: "st", two: "nd", few: "rd", other: "th" };
  for (let n = 1; n < 260; n++) t(T.nth(n) === n + tail[rule.select(n)], "ordinals are English ones");

  for (let k = 0; k < 260; k++) {
    const W = 150 + Math.floor(300 * r()), H = 90 + Math.floor(200 * r()), dots = Array.from({ length: 60 }, () => ({ x: W * r(), y: H * r() })), pts = dots.slice(0, 9).map((d, i) => ({ i, ...d }));
    const taken = pts.map((q) => ({ x: q.x - 3, y: q.y - 3, w: 6, h: 6 })), out = T.placeNames(pts, W, H, (q) => 20 + 3 * q.i, 12, taken, dots);
    const cross = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-9 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1e-9;
    t(out.every((b) => b.x >= 1 && b.y >= 1 && b.x + b.w <= W - 1 && b.y + b.h <= H - 1), "a name stays inside the field");
    t(out.every((a, i) => out.every((b, j) => i === j || !cross(a, b))), "no name lies on another");
    t(out.every((a) => taken.every((b) => !cross(a, b))), "no name lies on a named light");
    t(out.every((b, i) => !i || b.p.i > out[i - 1].p.i) && out.every((b) => b.w === 20 + 3 * b.p.i && b.h === 12), "the furthest are named first, each at its own width");
    t(out.every((b) => { const cx = Math.max(b.x, Math.min(b.p.x, b.x + b.w)), cy = Math.max(b.y, Math.min(b.p.y, b.y + b.h)); return Math.hypot(cx - b.p.x, cy - b.p.y) <= 12; }), "a name stands beside its own light");
  }
  const mid = [{ x: 100, y: 50 }], alone = T.placeNames(mid, 200, 100, () => 30, 12), crowd = (from) => Array.from({ length: 40 }, (_, i) => ({ x: from + (i % 10) * 4, y: 38 + 6 * Math.floor(i / 10) }));
  t(alone.length === 1 && alone[0].x > 100 && alone[0].y === 44, "with nothing about, a name follows its light on one line");
  const left = T.placeNames(mid, 200, 100, () => 30, 12, [], crowd(104))[0], right = T.placeNames(mid, 200, 100, () => 30, 12, [], crowd(58))[0];
  t(left.x + left.w <= 100 && right.x >= 100, "a name turns to the side where it covers no light");
  t(T.placeNames([{ x: 20, y: 6 }], 24, 14, () => 40, 12).length === 0, "a name with no room is left out");

  t(JSON.stringify(plain(T.WIRES)) === JSON.stringify([...NEWS_RELEASE_WIRES]) && String(T.NOTICE) === String(NEWS_NOTICE_RE), "the page's release wires and notice words are the leaf's");
  for (let k = 0; k < 400; k++) {
    const names = new Set(["ORBL", "VNTR"].filter(() => r() < 0.6)), rows = Array.from({ length: Math.floor(30 * r()) }, (_, i) => ({
      headline: HEADS[Math.floor(HEADS.length * r())] + (r() < 0.6 ? " " + i : ""), source: SOURCES[Math.floor(SOURCES.length * r())], major: r() < 0.3,
      tickers: ["ORBL", "VNTR", "QLL"].filter(() => r() < 0.25), createdAtMs: r() < 0.05 ? null : 1e12 + Math.floor(40 * r()) * 6e4,
    }));
    for (const row of rows) t(T.newsTier(row, names) === leafTier(row, names), "a headline ranks as the nightly's own rule ranks it");
    const most = 1 + Math.floor(12 * r()), got = T.newsPick(rows, names, most), at = (row) => (row.createdAtMs === null ? -1 : row.createdAtMs);
    const line = rows.map((row, i) => [row, i]).sort((a, b) => at(b[0]) - at(a[0]) || a[1] - b[1]).map((q) => q[0]), told = new Set(), fresh = [];
    for (const row of line) { const key = row.headline.toLowerCase().match(/[a-z0-9]+/g).slice(0, 5).join(" "); if (!told.has(key)) { told.add(key); fresh.push(row); } }
    const keep = new Set();
    for (let tier = 0; tier < 5; tier++) for (const row of fresh) if (leafTier(row, names) === tier && keep.size < most) keep.add(row);
    t(got.length === keep.size && got.every((q) => keep.has(q.r)), "the best tiers are kept first and one story is told once");
    t(got.map((q) => fresh.indexOf(q.r)).every((v, i, all) => !i || v > all[i - 1]), "what is kept reads newest first");
  }
  t(T.newsPick(null, new Set(), 5).length === 0 && T.newsPick([null, {}, { headline: "" }, { headline: 4 }], new Set(), 5).length === 0, "rows without a headline are not headlines");

  const DAY = (n) => new Date(Date.UTC(2026, 10, 27 + n)).toISOString().slice(0, 10), WHEN = ["premarket", "postmarket", null, "unknown"];
  for (let k = 0; k < 400; k++) {
    const pick = (list) => list[Math.floor(list.length * r())], move = () => pick([null, 0, -0.04, 0.01 + Math.round(200 * r()) / 1000]), T0 = ["ORBL", "VNTR", "QLL", "HALE", "NRRN", "TEAL", "MISS", "FORD"], today = r() < 0.1 ? null : DAY(Math.floor(4 * r()));
    const row = (day) => ({ t: pick(T0), ...(r() < 0.7 ? { d: day } : {}), when: pick(WHEN), em: move() }), part = (day) => (r() < 0.2 ? null : { rows: Array.from({ length: Math.floor(4 * r()) }, () => row(day)) });
    const events = { sessionDate: DAY(0), rows: Array.from({ length: Math.floor(16 * r()) }, () => ({ t: pick(T0), d: DAY(Math.floor(14 * r())), im: 0.2, dte: 40 + Math.floor(9 * r()), sdte: pick([null, 0, 1 + Math.floor(20 * r())]) })).filter((a, i, all) => all.findIndex((b) => b.t === a.t && b.d === a.d) === i),
      history: r() < 0.2 ? null : Object.fromEntries(T0.slice(0, 4).map((x) => [x, { mv: move() }])), earningsCalendar: r() < 0.1 ? null : { tonight: part(DAY(0)), sessions: Array.from({ length: 5 }, (_, i) => ({ date: DAY(i + 1), premarket: part(DAY(i + 1)), afterhours: part(DAY(i + 1)) })) } };
    const own = pricedReports(events), most = 1 + Math.floor(18 * r()), got = plain(T.nextReports(events, today, most)), coming = events.rows.filter((q) => today === null || q.d >= today), last = new Map();
    const cal = events.earningsCalendar, parts = cal ? [[DAY(0), cal.tonight], ...cal.sessions.flatMap((s) => [[s.date, s.premarket], [s.date, s.afterhours]])] : [];
    for (const [day, p] of parts) for (const q of p ? p.rows : []) { const key = q.t + " " + (q.d || day), held = last.get(key); if (!held || q.em > 0) last.set(key, q); }
    const want = [];
    for (const day of [...new Set(coming.map((q) => q.d))].sort()) {
      const of = coming.filter((q) => q.d === day).map((q) => ({ q, l: last.get(q.t + " " + q.d) })), em = (x) => own.get(x.q.t + " " + x.q.d) ?? null;
      want.push(...of.filter((x) => em(x) !== null).sort((a, b) => em(b) - em(a)), ...of.filter((x) => em(x) === null));
    }
    const line = got.length === Math.min(most, want.length) && got.every((q, i) => q.t === want[i].q.t && q.d === want[i].q.d);
    t(line, "reports run by date, the priced ones first within a day, none of a day that has passed");
    if (!line) continue;
    t(got.every((q) => q.em === (own.get(q.t + " " + q.d) ?? null)), "a report is priced as the shared leaf prices it: the calendar's own move for that name and that date, or nothing");
    t(got.every((q, i) => q.at === (want[i].l && ["premarket", "postmarket"].includes(want[i].l.when) ? want[i].l.when : null)), "before the open and after the close are said only when the calendar says so");
    t(got.every((q, i) => q.left === (want[i].q.sdte > 0 ? want[i].q.sdte : null)), "the sessions left are the calendar's own count, and none is no number");
    t(got.every((q) => q.mv === ((events.history || {})[q.t] ? events.history[q.t].mv : null)) && got.every((q) => q.soon === parts.some(([day, p], i) => day === q.d && (i > 0 || p !== null))), "the past move is the name's own and the near sessions are the calendar's, tonight's among them");
  }
  const twice = (a, b) => T.nextReports({ sessionDate: "2026-12-01", rows: [{ t: "ORBL", d: "2026-12-02" }, { t: "VNTR", d: "2026-12-01" }], earningsCalendar: { tonight: { rows: [{ t: "VNTR", when: "postmarket", em: null }] }, sessions: [{ date: "2026-12-02", premarket: { rows: a }, afterhours: { rows: b } }] } }, "2026-12-01", 9);
  const [tonight, first] = twice([{ t: "ORBL", when: "premarket", em: 0.07 }], [{ t: "ORBL", when: "postmarket", em: null }]), [, second] = twice([{ t: "ORBL", when: "premarket", em: null }], [{ t: "ORBL", when: "postmarket", em: 0.05 }]);
  t(first.em === 0.07 && first.at === "premarket" && second.em === 0.05 && second.at === "postmarket", "a report listed twice keeps the listing that prices it, and its hour");
  t(tonight.t === "VNTR" && tonight.em === null && tonight.soon === true, "a report tonight that is not priced is one the calendar states no move for");
  t(T.nextReports(null, null, 5).length === 0 && T.nextReports({ rows: [null, { t: "ORBL" }, { d: "2026-12-01" }] }, null, 5).length === 0, "a row with no name or no date is no report");

  for (const [text, want] of [
    ["Orbel raises its outlook https://example.test/a?b=1", "Orbel raises its outlook"], ["Orbel raises its outlook - www.example.test/x", "Orbel raises its outlook"], ["Orbel  raises\n its outlook ", "Orbel raises its outlook"],
    ["Orbel raises its outlook | https://a.test https://b.test", "Orbel raises its outlook"], ["https://example.test/only", "https://example.test/only"], ["Up 3% - and holding", "Up 3% - and holding"], ["See https://a.test for more", "See https://a.test for more"], ["Orbel \u202eraises its\u200b outlook", "Orbel raises its outlook"],
  ]) t(T.tidy(text) === want, "a headline loses the address at its end and nothing else: " + want);
  for (const [text, want] of [
    ["Orbel seeks an extension - N12", ["Orbel seeks an extension", " - N12"]], ["Orbel seeks an extension \u2014 The Daily Ledger", ["Orbel seeks an extension", " \u2014 The Daily Ledger"]], ["Orbel's year-on-year sales rise", ["Orbel's year-on-year sales rise", ""]],
    ["Orbel seeks an extension - and says that it will ask for more", ["Orbel seeks an extension - and says that it will ask for more", ""]], ["One - two - Three", ["One - two", " - Three"]],
  ]) t(JSON.stringify(plain(T.credit(text))) === JSON.stringify(want) && T.credit(text).join("") === text, "a credit after a dash is one piece: " + text);
  return bad;
}

const T = pureOf();
assert.deepEqual(judge(T), [], "HOME'S ARITHMETIC: labels, places in the year, names in the field, the next reports and the pick of the headlines, against independent answers");
checks++;

const WRONG = [
  ["labels pushed down only", [["for (let i = list.length - 1; i >= 0; i--) list[i].y = Math.min(list[i].y, i < list.length - 1 ? list[i + 1].y - gap : hi);", ""]]],
  ["the first label free to leave the top", [["i ? list[i - 1].y + gap : lo)", "i ? list[i - 1].y + gap : list[i].y)"]]],
  ["a tie counted as below", [["past.filter((v) => v < now).length", "past.filter((v) => v <= now).length"]]],
  ["today left out of the count", [["of: past.length + 1", "of: past.length"]]],
  ["the place from the far end", [["place: (sold ? under : over) + 1", "place: (sold ? over : under) + 1"]]],
  ["an absent session counted as zero", [["const past = (nets || []).filter(known);\n    if (!past.length || !known(now)) return null;", "const past = (nets || []).map((v) => v || 0);\n    if (!past.length || !known(now)) return null;"]]],
  ["eleventh written 11st", [["n % 100 > 10 && n % 100 < 14 ? \"th\" : ", ""]]],
  ["names free to leave the field", [["b.x >= 1 && b.y >= 1 && b.x + b.w <= W - 1 && b.y + b.h <= H - 1 && ", ""]]],
  ["names free to lie on each other", [["      boxes.push(spot.b);\n", ""]]],
  ["names blind to the lights", [["sort((a, b) => a.n - b.n || a.i - b.i)[0]", "sort((a, b) => a.i - b.i)[0]"]]],
  ["a notice in a newsroom row sent to the end", [["return !WIRES.includes(sourceKey(row.source)) ? (about ? 0 : 1) : NOTICE.test(row.headline) ? 4 :", "return NOTICE.test(row.headline) ? 4 : !WIRES.includes(sourceKey(row.source)) ? (about ? 0 : 1) :"]]],
  ["a wire known by part of its name", [["!WIRES.includes(sourceKey(row.source))", "!WIRES.some((w) => sourceKey(row.source).includes(w))"]]],
  ["a notice word forgotten", [["|law offices?|llp|", "|llp|"]]],
  ["the same story twice", [["if (seen.has(k)) return false; ", ""]]],
  ["the list left in order of rank", [[".slice(0, most).sort((a, b) => a.i - b.i);", ".slice(0, most);"]]],
  ["the newest whatever their rank", [["sort((a, b) => a.tier - b.tier || a.i - b.i)", "sort((a, b) => a.i - b.i)"]]],
  ["an undated row put on top", [["(known(r.createdAtMs) ? r.createdAtMs : -1)", "(known(r.createdAtMs) ? r.createdAtMs : Infinity)"]]],
  ["the address left on", [[".replace(/(?:\\s+(?:https?:\\/\\/|www\\.)\\S*)+$/i, \"\")", ""]]],
  ["a hyphen read as a credit", [["(\\s[-\\u2013\\u2014]\\s\\S.{0,23})$", "([-\\u2013\\u2014]\\S.{0,23})$"]]],
  ["half a sentence read as a credit", [["m && m[2].trim().split(/\\s+/).length <= 4 ?", "m ?"], ["\\S.{0,23})$/", "\\S.{0,60})$/"]]],
  ["the feed's 30-day move beside a report", [["em: null, at: null, ...own.get(r.t + \" \" + r.d)", "at: null, em: r.im"]]],
  ["a report priced by the name alone", [["typeof r.t === \"string\" ? r.t + \" \" + (r.d || day) : null", "typeof r.t === \"string\" ? r.t : null"], ["...own.get(r.t + \" \" + r.d)", "...own.get(r.t)"]]],
  ["a move of nothing read as a price", [["em = r && known(r.em) && r.em > 0 ? r.em : null", "em = r && known(r.em) ? r.em : null"]]],
  ["an unpriced second listing that erases the price", [["if (key && (em !== null || !own.has(key)))", "if (key)"]]],
  ["tonight counted among the far sessions", [["    if (cal.tonight) days.add(events.sessionDate);\n", ""]]],
  ["a report of yesterday called next", [["&& !(today && r.d < today)", ""]]],
  ["tonight's reports left out", [["    put(cal.tonight, events && events.sessionDate);\n", ""]]],
  ["days said for sessions", [["Number.isInteger(r.sdte) && r.sdte > 0 ? r.sdte : null", "Number.isInteger(r.dte) && r.dte > 0 ? r.dte : null"]]],
  ["the priced reports lost among the rest", [["(b.em ?? -1) - (a.em ?? -1) || a.i - b.i", "a.i - b.i"]]],
];
for (const [title, patch] of WRONG) {
  const found = judge(pureOf(patch));
  assert.ok(found.length > 0, "PLANTED WRONG BUILD FAILS: " + title);
  checks++;
}
console.log(`✓ flows-lux-home: ${checks} assertions: Home's labels, ranks, named lights, next reports and headline pick against independent answers and the nightly's own rules; ${WRONG.length} planted wrong builds caught`);
