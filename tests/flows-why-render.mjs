import assert from "node:assert/strict";
import vm from "node:vm";
import { formatFixed } from "../shared/flows-display-round.js";
import { launch } from "./lib/browser.mjs";
import { CLOSED, DAY, DAY0, OPEN, PAGE, T, answerFor, changes, colour, emitted, file, openName, strips } from "./lib/name-page.mjs";
import { storyShell } from "../shared/flows-pages.js";
import { cardJudge, judgedDay } from "./lib/judge-day.mjs";
import { bootUI } from "./lib/ui-boot.mjs";
import { makeRng } from "./truth/rng.mjs";

const SCRIPT = "/assets/js/flows-ticker-why.js", SHEET = "/assets/css/flows-ticker-why.css", NAME = "/assets/js/flows-lux-name.js", LEAF = "/shared/flows-attrib.js";
const ONLY = process.env.WHY_ONLY ? new RegExp(process.env.WHY_ONLY) : null, SHOW = process.env.WHY_SHOW;
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const plain = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v)), same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
const once = (src, from, to) => { const n = src.split(from).length - 1; if (n !== 1) throw new Error("planted build did not apply: " + JSON.stringify(from.slice(0, 70)) + " matched " + n + " times"); return src.replace(from, () => to); };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dayOf = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10);
const clock = (iso) => new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(11, 16);
const bp = (v, plus = true) => formatFixed(v / 1e4, { dp: 2, shift: 2, suffix: "%", plus });
const unit = (said) => { const m = /^([+\u2212\u00b1]?)(\d+)\.(\d\d)%?$/.exec(said); return m ? (m[1] === "\u2212" ? -1 : 1) * Number(m[2] + m[3]) : NaN; };
const F = bootUI().F;

const load = (src) => { const ctx = { Math, Number, Array, Object, String, Date, JSON, Map, Set, Promise, RegExp }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.__WhyTest; };
const PURE = file(SCRIPT);
const at = (min) => new Date(OPEN - min * 6e4).toISOString();
const MOVES = { SYA101: -0.0152, SYA102: -0.0243, SYA103: -0.0081, SYA104: 0.0711, SYA105: 0.0062, SYA106: -0.0395 };
const FRESH = answerFor("SYA101", changes(MOVES, 0.0052, at(6))), NIGHT = answerFor("SYA101");

function battery(W) {
  const bad = [], rule = (name, pass) => { if (pass !== true) bad.push(name); }, rng = makeRng("why:words");
  const PLACES = { market: ["the market", "market"], group: ["semiconductors", "chips"], own: ["its own", "own"] };
  let against = 0, mostly = 0, both = 0;
  for (let k = 0; k < 900; k++) {
    const parts = ["market", "group", "own"].slice(0, k % 4 ? 3 : 2).map((id) => ({ id: k % 4 ? id : id === "group" ? "own" : id, v: Math.round(rng.normal() * 220) || 7, sure: true })), move = parts.reduce((a, p) => a + p.v, 0), order = parts.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), all = parts.reduce((a, p) => a + Math.abs(p.v), 0), top = order[0], next = order[1];
    const words = plain(W.wordings({ parts, move, label: "Semiconductors", named: null })), first = words[0], names = (w, id) => PLACES[id].some((n) => w.includes(n));
    const offset = top.v * next.v < 0 && 2 * Math.abs(move) < Math.abs(top.v), half = 2 * Math.abs(top.v) >= all, along = order.filter((p) => p.v * move > 0), lead = offset || half ? top : along[0], second = offset ? next : along[1];
    if (offset) against++; else if (half) mostly++; else both++;
    if (words.some((w, i) => i && w.length > words[i - 1].length)) rule("the wordings run from the longest to the shortest", false);
    if (!words.every((w) => names(w, lead.id))) rule("EVERY WORDING NAMES THE LARGEST PART, or of two causes the larger that went with the move", false);
    if (!offset && parts.some((p) => p.v * move < 0 && words.some((w) => names(w, p.id)))) rule("NO PART THAT PUSHED THE OTHER WAY IS NAMED AS WHY IT MOVED", false);
    if (/ against | vs /.test(first) !== offset) rule("against is said only when a part of the other sign takes back more than half", false);
    if (/^mostly/.test(first) !== (!offset && half)) rule("mostly is said only of a part that is half of them all", false);
    if ((offset || !half) && !names(first, second.id)) rule("the second part is named when the first is not most of it", false);
  }
  rule("each of the three sayings was met", against > 60 && mostly > 60 && both > 60);
  const row = (v, sure) => ({ id: "own", v, sure });
  rule("a day with nothing in it is called that", plain(W.wordings({ parts: [{ id: "market", v: 0 }, row(0)], move: 0, label: null }))[0] === "no move to split");
  rule("WHEN NO SIGN IS DECIDED no part is named", plain(W.wordings({ parts: [{ id: "market", v: 12, sure: false }, row(-30, false)], move: -18, label: null })).join() === "no part decided,undecided");
  rule("A PART WHOSE SIGN IS OPEN IS NEVER GIVEN AS THE REASON, though another's is decided", plain(W.wordings({ parts: [{ id: "market", v: 16, sure: false }, { id: "group", v: 8, sure: true }, row(6, false)], move: 30, label: "Biotechnology" })).join() === "largest part undecided,undecided" && plain(W.wordings({ parts: [{ id: "market", v: -120, sure: true }, { id: "group", v: 110, sure: true }, row(100, false)], move: 90, label: "Biotechnology" })).join() === "partly biotechnology,partly biotech,biotech" && plain(W.wordings({ parts: [{ id: "market", v: -120, sure: true }, { id: "group", v: 110, sure: false }, row(100, false)], move: 90, label: null })).join() === "what moved it is undecided,undecided");
  rule("a report is the reason only when the name's own part went with the move", plain(W.wordings({ reacted: true, parts: [{ id: "market", v: 125, sure: true }, { id: "group", v: 106, sure: true }, row(-129, true)], move: 102, label: null })).every((w) => !/report/.test(w)));
  const told2 = (v, id = "own") => plain(W.wordings({ reacted: true, parts: [{ id: "market", v: 40, sure: true }, { id, v, sure: true }], move: 40 + v, label: null }));
  rule("ON A REPORT'S SESSION every wording of the name's own part names the report, and mostly only when it is half of the day", told2(-520).every((w) => /report/.test(w)) && told2(-520)[0] === "mostly its own, after its report" && told2(-520, "rest").every((w) => /report/.test(w)) && !told2(-12).some((w) => /report/.test(w)));
  rule("what options priced for a report stands beside when it came, and neither is guessed", W.priced({ d: "2026-08-21", when: "after the close", move: 0.059 }, F) === "Reported after the close; options priced \u00b15.9%." && W.priced({ d: "2026-08-21", when: null, move: 0.059 }, F) === "Options priced \u00b15.9%." && W.priced({ d: "2026-08-21", when: "before the open", move: null }, F) === "Reported before the open." && W.priced({ d: "2026-08-21", when: null, move: null }, F) === null && W.priced(null, F) === null);
  rule("a rest whose group is unread is never called its own", plain(W.wordings({ parts: [{ id: "market", v: 5, sure: true }, { id: "rest", v: -90, sure: true }], move: -85, label: "Gold" })).every((w) => w === "beyond the market"));

  for (const s of [FRESH.split, NIGHT.split]) {
    const w = plain(W.waterfall(s.parts)), cum = s.parts.reduce((a, p) => a.concat(a[a.length - 1] + p.v), [0]), ends = s.parts.flatMap((p, i) => [cum[i + 1] - p.span, cum[i + 1] + p.span]), lo = Math.min(...cum, ...ends), hi = Math.max(...cum, ...ends), place = (v) => (v - lo) / (hi - lo), near = (a, b) => Math.abs(a - b) < 1e-9;
    rule("the steps stand where the parts leave them, their ranges round their ends", near(w.zero, place(0)) && w.steps.every((q, i) => near(q.a, place(Math.min(cum[i], cum[i + 1]))) && near(q.b, place(Math.max(cum[i], cum[i + 1]))) && near(q.lo, place(cum[i + 1] - s.parts[i].span)) && near(q.hi, place(cum[i + 1] + s.parts[i].span))) && near(w.total.b - w.total.a, Math.abs(s.move) / (hi - lo)));
    const how = plain(W.made(s, F)), m = /^Beta ([\u2212]?\d+\.\d\d) \u00d7 SPY ([+\u2212]\d+\.\d\d%)$/.exec(how[0] || ""), g = /^(\d+\.\d\d) \u00d7 the others\u2019 ([+\u2212]\d+\.\d\d%) beyond the market$/.exec(how[1] || ""), half = (v) => Math.sign(v) * Math.floor(Math.abs(v) / 100 + 0.5);
    rule("THE WORKINGS MULTIPLY OUT, as printed, to the printed parts", Boolean(m && g) && half(unit(m[1] + "%") * unit(m[2])) === s.parts[0].v && half(unit(g[1] + "%") * unit(g[2])) === s.parts[1].v);
    rule("the own part stands beside the name's usual day alone", how[2] === F.px(Math.abs(s.times), 1) + " \u00d7 its usual day alone, " + F.pct(s.typical, 2));
  }

  const now = OPEN, live = (min) => ({ live: true, day: DAY, readAt: at(min) }), saying = { now, open: true, day: DAY, clock, short: dayOf }, split = { ...FRESH.split };
  rule("rows six minutes old carry their own time after the words, which may drop", (() => { const l = plain(W.lines(split, saying)); return l[0].endsWith(" \u00b7 " + clock(at(6))) && l.some((x) => !/\d\d:\d\d/.test(x)); })());
  rule("THE TIME OF THE ROWS OUTRANKS LONGER WORDS: no wording without it comes before one with it", (() => { const l = plain(W.lines(split, saying)), bare = l.findIndex((x) => !/\d\d:\d\d/.test(x)); return bare > 0 && l.slice(bare).every((x) => !/\d\d:\d\d/.test(x)); })());
  const first = (l, t) => l.length > 2 && l.slice(0, -1).every((x) => x.startsWith(t + ": ")) && l[l.length - 1] === t;
  rule("OLD ROWS SAY THEIR TIME FIRST, and it never drops: with no room for a word it stands alone", first(plain(W.lines({ ...split, readAt: at(17) }, saying)), clock(at(17))));
  rule("a split of another day says the day first, and it never drops", first(plain(W.lines({ ...NIGHT.split }, saying)), dayOf(DAY0)));
  rule("after the close the night's own split needs no time", plain(W.lines({ ...NIGHT.split }, { ...saying, day: DAY0, open: false })).every((x) => !/\d\d:\d\d|:/.test(x)));
  rule("rows are asked for again a minute after the next are due, and never more than once a minute", W.due(live(6), now, true) === 10 * 6e4 && W.due(live(15.5), now, true) === 6e4 && W.due(live(300), now, true) === 6e4);
  rule("in the session a night's split is asked again in five minutes, and nothing is asked once the market is closed", W.due({ live: false }, now, true) === 5 * 6e4 && W.due(null, now, true) === 5 * 6e4 && W.due(live(300), now, false) === null);

  const near = (events, next, o = {}) => W.nearReport({ day: "2026-08-25", reacted: false, ...o }, { earnings: { events: events.map((d) => [d, "postmarket", 0.05]), next: next ? { d: next } : null } });
  rule("a report counts from its day to five days after it, on record or due", near(["2026-08-25"]) && near(["2026-08-20"]) && near([], "2026-08-25") && !near(["2026-08-19"]) && !near(["2026-05-21"], "2026-08-26") && !near([]));
  rule("A NAME ON ITS REPORT, OR ONE WITH NO COMPANION RECORD, counts as near one", near([], null, { reacted: true }) && W.nearReport({ day: "2026-08-25", reacted: false }, null) === true);
  rule("past one implied day is past it, on the day the cell shows, and never where none is implied", W.beyondOne({ v: -0.0161, jaws: [-0.016, 0.016] }) === true && W.beyondOne({ v: 0.016, jaws: [-0.016, 0.016] }) === false && W.beyondOne({ v: 0.03, jaws: null }) === false && W.beyondOne({ v: 0.03, jaws: [-0.016, 0.016], was: "Aug 24" }) === false && W.beyondOne(null) === false);

  const TOLD = { market: "SPY is the market here: every other name is split against it.", absent: "Not in tonight\u2019s relations.", thin: "Tonight\u2019s split has too few sessions.", unreadable: "Tonight\u2019s relations could not be read.", pending: "The split appears after the next nightly run." };
  rule("EACH ABSENCE HAS ITS OWN SENTENCE", Object.entries(TOLD).every(([k, v]) => W.LACK[W.lackOf({ status: k, split: null }, 251)]("SPY") === v));
  rule("the hundred and twenty sessions are named only for a name that is short of them", W.lackOf({ status: "absent" }, 120) === "short" && W.lackOf({ status: "absent" }, 121) === "absent" && /120 sessions/.test(W.LACK.short("X")));
  rule("a night with no split, a name with no close and a failed read are three things", W.lackOf({ status: "ok", split: null }, 251) === "unsplit" && W.lackOf({ status: "ok", split: { status: "unpriced" } }, 251) === "unpriced" && W.lackOf(null, 251) === "failed" && W.lackOf({ status: "constructor" }, 251) === "failed" && W.lackOf({ status: "ok", split: { status: "ok" } }, 251) === null);
  const told = (o) => plain(W.told({ missing: null, by: "group", label: "Semiconductors", of: 6, priced: 5, live: true, ...o }, "AAPL", F));
  rule("a group that is not priced says how many of it are", told({ missing: "few", priced: 2, of: 5 })[0] === "Only 2 of its 5 group names are priced now." && told({ missing: "few", priced: 0, of: 1, by: "funds", label: "Gold" })[0] === "None of its gold names is priced now." && told({ missing: "few", priced: 1, of: 5, live: false })[0] === "Only 1 of its 5 group names closed on this day.");
  rule("a stand-in, no group at all and a day with no price are each said", told({ by: "industry" })[0] === "In no group, so its line of business stands in." && told({ by: null, named: null })[0] === "AAPL follows no group closely enough to split further." && told({ unpriced: DAY, day: DAY0 })[0] === "No price for " + dayOf(DAY) + ", so this is " + dayOf(DAY0) + ".");
  rule("where the day stands in its year is kept", W.standOf([["Against the year", "28th pct of 250"], ["Implied day", "\u00b11.56%"]]) === "In its year, 28th pct of 250. One implied day is \u00b11.56%." && W.standOf([]) === null);
  const all = [...Object.values(TOLD), W.LACK.failed("X"), W.LACK.unpriced("X"), W.LACK.short("X"), ...told({ missing: "few", priced: 2, of: 5 }), ...told({ by: null, named: null }), ...told({ by: "sector" })];
  rule("no sentence runs past fourteen words", all.every((t) => t.split(/(?<=[.!?]) /).every((x) => x.trim().split(/\s+/).length <= 14)));
  return bad;
}
{
  const bad = battery(load(PURE));
  assert.deepEqual(bad, [], "the page's own reading breaks a rule: " + bad.join(" | "));
  checks += 30;
}
for (const [name, from, to] of [
  ["the first part named, not the largest", "const ps = s.parts.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v))", "const ps = s.parts.slice()"],
  ["mostly said of a third", "MOST: 0.5,", "MOST: 0.34,"],
  ["against said of any opposite sign", "OFFSET: 0.5,", "OFFSET: 9,"],
  ["a sign that is not decided named as the reason", 'if (s.parts.every((p) => p.sure === false)) return ["no part decided", "undecided"];', ""],
  ["A PART THAT PUSHED THE OTHER WAY NAMED AS A CAUSE", "along = ps.filter((p) => p.v * s.move > 0)", "along = ps"],
  ["the largest part named though its own sign is open", 'if (top.sure === false) return ["largest part undecided", "undecided"];', ""],
  ["the rest of an unread group called its own", 'if (id === "rest") return "beyond the market";', 'if (id === "rest") return "its own";'],
  ["ranges drawn round the start of their step", "steps.flatMap(([a, b, e]) => [a, b, b - e, b + e])", "steps.flatMap(([a, b, e]) => [a, b, a - e, a + e])"],
  ["the beta printed to one place", 'F.px(s.beta, 2) + " \\u00d7 "', 'F.px(s.beta, 1) + " \\u00d7 "'],
  ["the others' own moves printed for their mean beyond the market", "bp(F, s.mean)", "bp(F, s.members.reduce((a, m) => a + m.move, 0) / s.members.length)"],
  ["a report's session told like any other in the strip", 'if (s.reacted && (lead.id === "own" || lead.id === "rest"))', "if (false)"],
  ["a priced move that is not on record printed as nothing", "report.move === null ? null :", ""],
  ["longer words before the time of the rows", 'words.map((w) => w + " \\u00b7 " + o.clock(s.readAt)).concat(words) : words', 'words.map((w) => w + " \\u00b7 " + o.clock(s.readAt)).concat(words).sort((a, b) => b.length - a.length) : words'],
  ["OLD ROWS TOLD WITHOUT THEIR TIME", "day || (late ? o.clock(s.readAt) : null)", "day"],
  ["another day's split told as today's", "day || (late ? o.clock(s.readAt) : null)", "late ? o.clock(s.readAt) : null"],
  ["ROWS NEVER ASKED FOR AGAIN", "return Number.isFinite(at) ? Math.max(", "return Number.isFinite(at) ? null && Math.max("],
  ["rows asked for all night", "if (!open) return null;", ""],
  ["EVERY ABSENCE TOLD AS A SHORT RECORD", 'body.status === "absent" && fin(sessions) && sessions <= NEEDS ? "short"', 'body.status === "absent" ? "short"'],
  ["an unreadable night told as a missing name", 'Object.hasOwn(LACK, body.status) ? body.status : "failed"', '"absent"'],
  ["a report of last week forgotten", "daysOn(d, s.day) <= WHY.REPORT_DAYS)", "daysOn(d, s.day) <= 1)"],
  ["a report still to come counted as one behind", "daysOn(d, s.day) >= 0 && ", ""],
  ["a missing record read as no report", "if (s.reacted || !cardX) return true;", "if (s.reacted) return true;\n    if (!cardX) return false;"],
  ["a fall never past its implied day", "Math.abs(cell.v) > cell.jaws[1]", "cell.v > cell.jaws[1]"],
  ["a count of names that leaves out who is missing", '"Only " + s.priced + " of its " + s.of', '"Only " + s.priced + " of its"'],
]) {
  let bad;
  try { bad = battery(load(once(PURE, from, to))); } catch (e) { if (/planted build/.test(e.message)) throw e; bad = ["it threw: " + e.message]; }
  assert.ok(bad.length > 0 && !/^it threw/.test(bad[0]), `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  if (SHOW) console.log("  planted " + name + ": " + bad[0]);
  planted++;
}
{
  const css = file(SHEET);
  ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|!important/.test(css) && !/\/\*/.test(css) && !/#[0-9a-fA-F]{6}\b/.test(PURE), "THE SHEET AND THE SCRIPT hold no colour literal, no comment and nothing forced");
  ok(/<i hidden data-defer="why" data-src="[^"]+flows-ticker-why\.js\?v=\d+" data-css="[^"]+flows-ticker-why\.css\?v=\d+"><\/i>/.test(PAGE) && !/<script[^>]+flows-ticker-why/.test(PAGE) && !/id="ftWhy"/.test(PAGE), "THE PAGE declares the reading's own group with its sheet, ships no script for it and keeps no slot of the old place");
}

const PX = emitted("card-" + T).panels.pricedMove.spot, header = (chg, min = 1, from = OPEN) => strips({ [T]: [PX * (1 + chg), PX] }, new Date(from - min * 6e4).toISOString());
const cell = (page) => page.evaluate(() => {
  const n = document.querySelector('#ftChips .ln-cell[data-cell="day"]');
  if (!n) return null;
  const note = n.querySelector(".ln-n"), t = note.querySelector("span"), box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  return {
    fig: n.querySelector(".ln-v").textContent, note: note.textContent, words: t ? t.textContent : null, label: n.getAttribute("aria-label"), whole: note.scrollWidth <= note.clientWidth + 1, box: box(n), inside: !t || box(t).r <= box(n).r + 0.5, open: n.getAttribute("aria-expanded"),
    bars: [...n.querySelectorAll(".ln-m-b")].map((r) => ({ y: +r.getAttribute("y"), h: +r.getAttribute("height"), tone: r.dataset.tone, sure: r.dataset.sure, fill: getComputedStyle(r).fill, x: +r.getAttribute("x") })),
  };
});
const pop = (page) => page.evaluate((rgbOf) => {
  const p = document.getElementById("fxPop");
  if (!p || !p.matches(":popover-open")) return null;
  const rgb = new Function("return " + rgbOf)(), q = (s) => [...p.querySelectorAll(s)], flat = (n) => n.textContent.replace(/\s+/g, " ").trim(), r = p.getBoundingClientRect(), lum = (c) => c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const under = getComputedStyle(p).backgroundColor, ground = lum(rgb(under)), faint = q(".wy-pop :is(dt, dd, b, span, p, h4, th, td, li, a, button)").filter((n) => [...n.childNodes].some((k) => k.nodeType === 3 && k.textContent.trim()) && !n.closest(".visually-hidden")).map((n) => [flat(n).slice(0, 30), (lum(rgb(getComputedStyle(n).color, under)) + 0.05) / (ground + 0.05)]).filter((x) => x[1] < 4.5);
  return {
    title: p.querySelector("h3").textContent, when: q(".ui-pill").map(flat).join(), lead: q(".ui-lead").map(flat).join(" "), retry: q(".ui-more").map(flat), faint,
    rows: q(".wy-row").map((n) => { const track = n.querySelector(".wy-track"), t = track.getBoundingClientRect(), i = track.querySelector("i"), b = i.getBoundingClientRect(), u = track.querySelector("u"), s = u && u.getBoundingClientRect(), how = n.querySelector(".wy-how"); return { name: n.querySelector("dt").textContent, said: n.querySelector(".wy-fig b").textContent, tone: n.querySelector(".wy-fig b").dataset.tone || null, side: n.querySelector(".wy-fig span") ? n.querySelector(".wy-fig span").textContent : null, how: how ? flat(how) : null, sure: i.dataset.sure, hollow: getComputedStyle(i).backgroundImage === "none" && getComputedStyle(i).backgroundColor === "rgba(0, 0, 0, 0)", a: (b.left - t.left) / t.width, b: (b.right - t.left) / t.width, lo: s ? (s.left - t.left) / t.width : null, hi: s ? (s.right - t.left) / t.width : null, total: n.classList.contains("is-total") }; }),
    says: q(".wy-say").map(flat), keys: q(".wy-key").map(flat), shares: q(".wy-usual li").map(flat), widths: q(".wy-share i").map((n) => n.getBoundingClientRect().width), head: q(".wy-h").map(flat),
    told: q(".hl, .hl-none").map((n) => { const by = n.previousElementSibling; return { words: flat(n), head: flat(n.querySelector(".hl-h") || n), href: n.getAttribute("href"), after: by ? by.className : null, left: n.parentElement === q(".wy-c")[0], size: getComputedStyle(n.querySelector(".hl-h") || n).fontSize, h: n.getBoundingClientRect().height }; }),
    names: q(".wy-tb tbody tr").map((n) => [n.querySelector("a").textContent, n.children[1].textContent, n.querySelector("td b").textContent, n.querySelector("a").getAttribute("href"), n.querySelector("a").getBoundingClientRect().height]), go: q(".wy-go > *").map((n) => [flat(n), n.getAttribute("href"), n.getBoundingClientRect().height]),
    inside: r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.top >= -0.5 && r.bottom <= innerHeight + 0.5, side: p.scrollWidth - p.clientWidth, cut: q(".wy-pop *").filter((n) => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== "visible" && !n.closest(".visually-hidden")).map((n) => flat(n).slice(0, 40)), box: [r.left, r.top, r.right, r.bottom].map(Math.round), focus: p.contains(document.activeElement), html: p.querySelectorAll("img, script").length,
  };
}, colour);

const glyph = (rule, c, s, where) => {
  const top = Math.max(1, ...s.parts.map((p) => Math.abs(p.v)));
  rule(where + "THE CELL CARRIES ONE BAR A PART, its sign, its size and whether its sign is decided", c !== null && c.bars.length === s.parts.length && c.bars.every((b, i) => { const p = s.parts[i], len = Math.max(1, Math.abs(p.v) / top * 6), hollow = p.sure === false && len > 2, h = len - (hollow ? 1 : 0); return Math.abs(b.h - h) < 0.06 && (p.v >= 0 ? b.y < 6.5 : b.y >= 6.4) && b.tone === (p.v > 0 ? "up" : p.v < 0 ? "down" : "mut") && b.sure === (p.sure === false ? "0" : "1"); }));
  const W = load(PURE), s2 = plain(W.wordings(s));
  rule(where + "its words are the split's, whole", c !== null && c.whole && c.inside && s2.some((w) => c.words === w || c.words.startsWith(w + " \u00b7 ") || c.words.endsWith(": " + w)));
};
const panel = (rule, p, s, where, o = {}) => {
  if (!p) { rule(where + "a press opens the split", false); return; }
  const cum = s.parts.reduce((a, x) => a.concat(a[a.length - 1] + x.v), [0]), ends = s.parts.flatMap((x, i) => [cum[i + 1] - x.span, cum[i + 1] + x.span]), lo = Math.min(...cum, ...ends), hi = Math.max(...cum, ...ends), place = (v) => (v - lo) / (hi - lo), steps = p.rows.slice(0, -1), last = p.rows[p.rows.length - 1];
  rule(where + "it is titled with the name, its day and the time of its rows", p.title === "Why " + T + " moved" && p.when === dayOf(s.day) + (s.live ? ", " + clock(s.readAt) + " TRT" : ", at the close"));
  rule(where + "THE PRINTED PARTS ARE THE SPLIT'S and add to the move under them", steps.length === s.parts.length && steps.every((r, i) => r.said === bp(s.parts[i].v)) && last.total && last.said === bp(s.move) && steps.reduce((a, r) => a + unit(r.said), 0) === unit(last.said));
  rule(where + "each part has its range, and a sign that is not decided has a hollow bar and no colour in its figure", steps.every((r, i) => r.side === "\u00b1 " + F.px(s.parts[i].span / 100, 2) && (r.sure === "0") === (s.parts[i].sure === false) && r.hollow === (s.parts[i].sure === false) && (r.tone === null) === (s.parts[i].sure === false)) && p.keys.some((k) => /^Hollow:/.test(k)) === s.parts.some((x) => x.sure === false));
  rule(where + "the bars and the ranges stand where the parts leave them", steps.every((r, i) => Math.abs(r.a - place(Math.min(cum[i], cum[i + 1]))) < 0.012 && Math.abs(r.b - place(Math.max(cum[i], cum[i + 1]))) < 0.012 && Math.abs(r.lo - place(cum[i + 1] - s.parts[i].span)) < 0.012 && Math.abs(r.hi - place(cum[i + 1] + s.parts[i].span)) < 0.012));
  rule(where + "the workings under the parts multiply out as printed", (() => { const m = /^Beta (\S+) \u00d7 SPY (\S+)$/.exec(steps[0].how), g = s.loading === null ? null : /^(\S+) \u00d7 the others\u2019 (\S+) beyond/.exec(steps[1].how), h = (v) => Math.sign(v) * Math.floor(Math.abs(v) / 100 + 0.5); return Boolean(m) && h(unit(m[1] + "%") * unit(m[2])) === s.parts[0].v && (s.loading === null || (Boolean(g) && h(unit(g[1] + "%") * unit(g[2])) === s.parts[1].v)); })());
  rule(where + "the usual shares are the split's and are drawn in their proportion", p.shares.map((x) => /\d+/.exec(x)[0]).join() === [s.share.market, ...(s.by ? [s.share.group] : []), s.share.own].join() && Math.abs(p.widths[0] / p.widths[p.widths.length - 1] - s.share.market / s.share.own) < 0.06 * (s.share.market / s.share.own));
  const others = s.members.slice().sort((a, b) => Math.abs(b.beyond) - Math.abs(a.beyond) || (a.t < b.t ? -1 : 1));
  rule(where + "THE OTHERS ARE LISTED BY THEIR MOVE BEYOND THE MARKET, the figure their mean is made of, beside their own", others.length === 0 || (p.names.length === Math.min(others.length, o.most || 7) && p.names.every((n, i) => n[0] === others[i].t && n[1] === bp(others[i].move) && n[2] === bp(others[i].beyond) && n[3] === "/flows/ticker/?t=" + others[i].t)));
  rule(where + "a name on its report day is left out of the mean and named", s.left.length ? p.says.some((x) => x.startsWith("Left out, on a report day: ") && s.left.slice(0, 3).every((m) => x.includes(m.t + " " + bp(m.move)))) : !p.says.some((x) => /Left out/.test(x)));
  rule(where + "it leads on to every name's own part, to the groups and to the days like it", p.go.map((g) => g.slice(0, 2).join(" ")).join() === "Every name on its own /flows/moves/#view=own,All groups /flows/market/#view=relations,Days like this ");
  if (SHOW && (!p.inside || p.side > 0 || p.cut.length || p.html || p.faint.length)) console.log(JSON.stringify({ where, box: p.box, side: p.side, cut: p.cut, html: p.html, faint: p.faint }));
  rule(where + "all of it is on the screen, and whole", p.inside && p.side <= 0 && p.cut.length === 0 && p.html === 0);
  rule(where + "every word of it reads at 4.5 to 1 or better", p.faint.length === 0);
};
const press = async (w) => { await w.page.evaluate(() => document.querySelector('#ftChips .ln-cell[data-cell="day"]').click()); await w.run(400, 100); return pop(w.page); };
const drawn = (w) => w.until(() => Boolean(document.querySelector('#ftChips .ln-cell[data-cell="day"] .ln-m')));
const calm = (w) => w.until(() => { const n = document.querySelector('#ftChips .ln-cell[data-cell="day"] .ln-n'); return n && n.textContent && !document.querySelector("#ftChips .ln-cell[data-wait]"); });

const live = (o = {}) => async (r, q, W) => {
  if (r === "lk" && q.get("k") === "strips") return { body: header(typeof o.chg === "function" ? o.chg(W) : o.chg === undefined ? FRESH.split.move / 1e4 : o.chg, 1, W.now()) };
  if (r === "relations") return typeof o.read === "function" ? o.read(W) : { body: o.read || FRESH };
  return null;
};
const night = (body) => (r) => (r === "relations" ? { body } : null);

const TELLS = storyShell(PAGE, true), LINE = "Corvane\u2019s largest buyer ends its order", STORY = "/assets/js/flows-story.js";
const judged = (o = {}) => {
  const now = o.now || OPEN, day = judgedDay({ now, session: o.session || null, names: { [T]: { prev: PX, beta: 1, usual: 0.012, own: (m) => (m < 40 ? 0 : -0.021) } }, headlines: o.quiet ? [] : [{ at: Date.parse("2026-08-25T14:08:00Z"), text: LINE, kind: "deal", level: "major", names: [T] }] }), J = cardJudge(day, T, now);
  return o.quiet ? { ...J, moved: null, heads: [], count: 0, none: { since: at(900), upto: at(1), said: "No headline from Aug 24\u2019s close to 18:29 TRT names it." } } : J;
};
const withJudge = (judge, o = {}) => { const base = live(o); return async (r, q, W) => (r === "card" ? { body: { ...emitted("card-" + T), ...(judge ? { judge } : {}) } } : r === "card-x" && o.events ? { body: { ...emitted("card-x-" + T), earnings: { events: o.events.map((d) => [d, "postmarket", 0.05, null, null]), next: null } } } : base(r, q, W)); };
const inside = (page) => page.evaluate(() => { const p = document.getElementById("fxPop"); return p && p.matches(":popover-open") ? p.querySelector(".wy-pop").innerHTML : null; });

const WORLDS = {
  async told(open, rule) {
    const judge = judged(), w = await open({ now: OPEN, html: TELLS, api: withJudge(judge) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await w.run(1200);
    rule("the invented day has a headline the name moved after", Boolean(judge.moved) && judge.moved.h === LINE && judge.session === DAY);
    const p = await press(w), said = p ? p.told : [];
    rule("THE HEADLINE THE NAME MOVED AFTER STANDS UNDER THE SPLIT, once, in the split's own column", said.length === 1 && said[0].head === LINE && /^wy-(fall|key)$/.test(said[0].after) && said[0].left);
    rule("with its kind, its time in TRT and the measured sentence", said.length === 1 && said[0].words.includes("17:08") && said[0].words.includes(judge.moved.line.said) && said[0].size === "13px");
    panel(rule, p, FRESH.split, "with a headline: ");
    rule("and leads to that headline on the name's own sheet", said.length === 1 && said[0].href === "#m-news=" + encodeURIComponent(judge.moved.id));
    for (const again of [false, true]) {
      await w.page.evaluate(() => document.querySelector("#fxPop .hl").click());
      await w.run(900, 100);
      const s = await w.page.evaluate(() => ({ pop: document.getElementById("fxPop").matches(":popover-open"), sheet: Boolean(document.querySelector(".ft-sheet #m-news")) }));
      rule("A PRESS ON IT OPENS THAT SHEET and closes the split" + (again ? ", the second time too" : ""), s.sheet && !s.pop);
      if (again) break;
      await w.page.keyboard.press("Escape");
      await w.run(600, 100);
      await press(w);
    }
    return w;
  },
  async silence(open, rule) {
    const seen = [], errors = [];
    for (const [name, html, judge] of [["the switch off", PAGE, null], ["a name with no headline", TELLS, null], ["a headline of the session before", TELLS, { ...judged(), session: DAY0 }], ["a judge that has not answered", TELLS, { ...judged(), status: "stale" }]]) {
      const w = await open({ now: OPEN, html, api: withJudge(judge) }), asked = [];
      w.page.on("request", (r) => { if (r.url().includes(STORY)) asked.push(1); });
      if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
      await w.run(1200);
      const p = await press(w);
      seen.push([name, await inside(w.page), p ? p.told.length : -1, asked.length]);
      errors.push(...w.errors);
      await w.close();
    }
    rule("WITH THE JUDGE'S SWITCH OFF NOTHING IS MISSING AND NOTHING IS SAID", seen[0][1] !== null && seen[0][2] === 0 && seen[0][3] === 0);
    for (const [name, html, n] of seen.slice(1)) rule("AND THE SPLIT IS THE SAME, WORD FOR WORD, WITH " + name, n === 0 && html === seen[0][1]);
    return { errors, close: async () => {} };
  },
  async unnamed(open, rule) {
    const on = (v) => answerFor("SYA102", changes({ ...MOVES, SYA102: v }, 0.0052, at(6))), far = on(-0.045), judge = judged({ quiet: true }), errors = [], got = {};
    for (const [name, o] of [["far", { read: far }], ["near", { read: on(-0.0243) }], ["report", { read: far, events: ["2026-08-21"] }]]) {
      const w = await open({ now: OPEN, html: TELLS, api: withJudge(judge, { events: ["2026-05-21"], ...o, chg: o.read.split.move / 1e4 }) });
      if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
      await w.run(1200);
      const p = await press(w);
      got[name] = p ? p.told : null;
      errors.push(...w.errors);
      await w.close();
    }
    rule("the invented name has no report of its own on the day", far.split.reacted !== true);
    rule("PAST ONE IMPLIED DAY WITH NO HEADLINE THAT NAMES IT the split says so, in the judge's own sentence", got.far !== null && got.far.length === 1 && got.far[0].words === judge.none.said && got.far[0].href === null && got.far[0].left);
    rule("on an ordinary day it does not", got.near !== null && got.near.length === 0);
    rule("nor within five days of a report, which is the reason the split gives", got.report !== null && got.report.length === 0);
    return { errors, close: async () => {} };
  },
  async night(open, rule) {
    const w = await open({ api: night(NIGHT) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await w.run(800);
    const c = await cell(w.page), s = NIGHT.split;
    glyph(rule, c, s, "after the close: ");
    rule("after the close the words need no clock", !/\d\d:\d\d/.test(c.words) && c.label.includes("Why " + T + " moved " + bp(s.move) + " on " + dayOf(DAY0) + ": the market " + bp(s.parts[0].v)));
    panel(rule, await press(w), s, "after the close: ");
    await w.page.keyboard.press("Escape");
    await w.run(200, 100);
    rule("Escape closes it and gives the cell its focus back", (await pop(w.page)) === null && (await w.page.evaluate(() => document.activeElement && document.activeElement.dataset.cell)) === "day");
    return w;
  },
  async live(open, rule) {
    const w = await open({ now: OPEN, api: live() });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await w.run(800);
    const c = await cell(w.page), s = FRESH.split;
    glyph(rule, c, s, "in the session: ");
    rule("IN THE SESSION the cell's words carry the rows' own time", c.words.endsWith(" \u00b7 " + clock(s.readAt)) && c.fig === bp(s.move));
    panel(rule, await press(w), s, "in the session: ");
    return w;
  },
  async mixed(open, rule) {
    const body = answerFor("SYA101", changes({ SYA101: 0.02, SYA102: 0.031, SYA103: -0.005, SYA104: 0.0711, SYA105: 0.028, SYA106: 0.012 }, 0.025, at(6))), s = body.split, w = await open({ now: OPEN, api: live({ read: body, chg: s.move / 1e4 }) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await w.run(800);
    const c = await cell(w.page), by = (k) => s.members.slice().sort((a, b) => Math.abs(b[k]) - Math.abs(a[k])).map((m) => m.t).join();
    rule("this day has an own part whose sign is not decided, and others whose order turns once the market is taken out", s.parts[2].sure === false && by("move") !== by("beyond"));
    glyph(rule, c, s, "on a day the market carried: ");
    rule("A PART WHOSE SIGN IS NOT DECIDED IS NEVER NAMED AS THE REASON", !/own/.test(c.words) && /market/.test(c.words));
    panel(rule, await press(w), s, "on a day the market carried: ");
    await w.page.setViewportSize({ width: 900, height: 700 });
    await w.run(17 * 6e4, 6e4);
    await w.run(900, 150);
    const thin = await cell(w.page);
    if (SHOW) console.log("  narrow strip: " + JSON.stringify([thin.words, thin.whole, thin.box.w]));
    rule("IN A NARROW STRIP the words give way to the rows' time, and nothing is cut", thin.whole && thin.inside && thin.words.startsWith(clock(s.readAt)));
    return w;
  },
  async fallen(open, rule) {
    const old = answerFor("SYA101", changes(MOVES, 0.0052, at(6))), s = old.split;
    const w = await open({ now: OPEN, api: live({ read: old, chg: (W) => s.move / 1e4 - 0.0004 * ((W.now() - OPEN) / 6e4) }) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    const was = await cell(w.page), asked = w.asked.filter((x) => x === "relations").length;
    await w.run(38 * 6e4, 6e4);
    await w.run(1200, 200);
    const c = await cell(w.page), again = w.asked.filter((x) => x === "relations").length - asked;
    rule("WHEN THE LIVE ROWS STOP the header goes on and the split stays at the rows' time, said first", c.fig !== was.fig && c.words.startsWith(clock(s.readAt) + ": "));
    rule("and new rows are asked for, a minute after they are due and not faster than one a minute", again >= 8 && again <= 34);
    const p = await press(w);
    panel(rule, p, s, "with rows of another time: ");
    rule("THE NAME IS NEVER CHARGED WITH WHAT THE MARKET DID SINCE", p !== null && p.rows[p.rows.length - 1].said === bp(s.move) && unit(p.rows[p.rows.length - 1].said) !== unit(c.fig));
    return w;
  },
  async never(open, rule) {
    const w = await open({ now: OPEN, api: live({ read: NIGHT }) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await w.run(17 * 6e4, 6e4);
    const c = await cell(w.page), n = w.asked.filter((x) => x === "relations").length;
    glyph(rule, c, NIGHT.split, "with no live rows: ");
    rule("WITH NO LIVE ROWS THE NIGHT'S SPLIT STANDS IN BY ITS OWN DAY, and is asked again every five minutes", c.words.startsWith(dayOf(DAY0) + ": ") && c.label.includes(" on " + dayOf(DAY0) + ": ") && n >= 3 && n <= 6);
    panel(rule, await press(w), NIGHT.split, "with no live rows: ");
    return w;
  },
  async unpriced(open, rule) {
    const body = answerFor("SYA101", changes({ ...MOVES, SYA101: null }, 0.0052, at(6))), w = await open({ now: OPEN, api: live({ read: body }) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    const c = await cell(w.page), p = await press(w);
    rule("A NAME THE LIVE ROWS LACK keeps the night's split, by its day, and says why", c.words.startsWith(dayOf(DAY0) + ": ") && p !== null && p.says.some((x) => x.includes("No price for " + dayOf(DAY) + ", so this is " + dayOf(DAY0) + ".")));
    return w;
  },
  async report(open, rule) {
    const s = answerFor("SYA104"), card = emitted("card-x-" + T), w = await open({ api: (r, q) => (r === "relations" ? { body: s } : r === "card-x" ? { body: { ...card, earnings: { ...(card.earnings || {}), events: [["2026-08-21", "postmarket", 0.059, null, null]], next: null } } } : null) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    const p = await press(w), own = p && p.rows.find((r) => /^Its own/.test(r.name));
    rule("ON THE DAY A NAME ANSWERS ITS REPORT the own part says so, with the date and the move options priced", s.split.reacted === true && Boolean(own) && own.name === "Its own, after the report of Aug 21" && own.how.startsWith("Reported after the close; options priced \u00b15.9%."));
    const parts = await w.page.evaluate(() => { const n = [...document.querySelectorAll(".wy-row")].find((r) => /^Its own/.test(r.textContent)); return [...n.querySelectorAll(".wy-how span")].map((e) => e.getClientRects().length); });
    rule("its two sentences break between them and not inside one", parts.length === 2 && parts.every((k) => k === 1));
    const c = await cell(w.page), top = s.split.parts.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0].id;
    rule("and so do the cell's own words, whole", c !== null && c.whole && (top !== "own" || /report$/.test(c.words)));
    return w;
  },
  async silent(open, rule) {
    const s = answerFor("SYA104"), w = await open({ api: (r) => (r === "relations" ? { body: s } : r === "card-x" ? { body: { status: "absent" } } : null) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    const p = await press(w), own = p && p.rows.find((r) => /^Its own/.test(r.name));
    rule("WITH NO COMPANION RECORD the report is still named, with no date and no priced move guessed", s.split.reacted === true && Boolean(own) && own.name === "Its own, after its report" && !/[Rr]eported|priced/.test(own.how));
    return w;
  },
  async few(open, rule) {
    const none = Object.fromEntries(["SYA102", "SYA103", "SYA105"].map((t) => [t, null])), body = answerFor("SYA101", changes({ ...MOVES, ...none }, 0.0052, at(6))), s = body.split, w = await open({ now: OPEN, api: live({ read: body }) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    const c = await cell(w.page), p = await press(w);
    glyph(rule, c, s, "with two others priced: ");
    rule("WITH TOO FEW OTHERS PRICED no group part is guessed, and nothing is called its own", s.missing === "few" && p !== null && p.rows.map((r) => r.name).join("|") === "The market|Beyond the market, after its report|" + T && !/own/.test(c.words) && p.says.some((x) => /^In its year.*Only \d of its \d group names are priced now\.$/.test(x) || /^Only \d of its \d group names are priced now\./.test(x)));
    return w;
  },
  async states(open, rule) {
    const errors = [];
    for (const [name, body, says] of [["absent", { status: "absent" }, "Not in tonight\u2019s relations."], ["thin", { status: "thin" }, "Tonight\u2019s split has too few sessions."], ["unreadable", { status: "unreadable" }, "Tonight\u2019s relations could not be read."], ["pending", { status: "pending" }, "The split appears after the next nightly run."], ["market", { status: "market" }, T + " is the market here: every other name is split against it."]]) {
      const w = await open({ api: night({ ...body, ticker: T, split: null }) });
      await calm(w);
      await w.run(1500);
      const c = await cell(w.page), p = await press(w);
      rule("WITH NO SPLIT, " + name + ": the cell keeps its own caption and the press says why", c !== null && c.bars.length === 0 && c.note.length > 0 && p !== null && p.lead.startsWith(says) && p.retry.length === 0);
      errors.push(...w.errors);
      await w.close();
    }
    return { errors, close: async () => {} };
  },
  async failed(open, rule) {
    let fail = true;
    const w = await open({ api: (r) => (r === "relations" ? (fail ? { body: { error: { code: "x" } }, status: 500 } : { body: NIGHT }) : null) });
    await calm(w);
    await w.run(1500);
    const p = await press(w);
    rule("A READ THAT FAILED says so and offers another", p !== null && p.lead.startsWith("The split could not be read.") && p.retry.join() === "Retry");
    fail = false;
    await w.page.evaluate(() => document.querySelector("#fxPop .ui-more").click());
    await drawn(w);
    await w.run(600);
    panel(rule, await pop(w.page), NIGHT.split, "after a retry, in the popover still open: ");
    return w;
  },
  async early(open, rule) {
    let let1 = () => {};
    const gate = new Promise((done) => { let1 = done; }), w = await open({ api: async (r) => { if (r !== "relations") return null; await gate; return { body: NIGHT }; } });
    await calm(w);
    const p = await press(w);
    rule("a press before the split has been read opens the day's own figures", p !== null && p.title !== "Why " + T + " moved" && p.rows.length === 0);
    let1();
    await drawn(w);
    await w.run(600);
    rule("AND IS FILLED WHEN IT ARRIVES, without another press", (await pop(w.page)) !== null && (await pop(w.page)).title === "Why " + T + " moved");
    return w;
  },
  async coded(open, rule) {
    const w = await open({ hash: "#why", api: night(NIGHT) });
    await drawn(w);
    await w.run(800);
    rule("THE BAR'S CODE WHY OPENS THE SPLIT ITSELF, not the page alone", (await pop(w.page)) !== null && (await pop(w.page)).title === "Why " + T + " moved");
    return w;
  },
  async phone(open, rule) {
    const w = await open({ size: "phone", api: night(NIGHT) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    const p = await press(w);
    panel(rule, p, NIGHT.split, "on a phone: ", { most: 5 });
    rule("ON A PHONE every name and link is a thumb tall", p !== null && p.names.length === Math.min(5, NIGHT.split.members.length) && [...p.names.map((n) => n[4]), ...p.go.map((g) => g[2])].every((h) => h >= 43.5));
    return w;
  },
  async tablet(open, rule) {
    const w = await open({ size: "tablet", now: OPEN, api: live() });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await w.run(600);
    glyph(rule, await cell(w.page), FRESH.split, "at 1024: ");
    panel(rule, await press(w), FRESH.split, "at 1024: ");
    return w;
  },
  async lost(open, rule) {
    const w = await open({ gone: [SHEET], api: night(NIGHT) });
    await calm(w);
    await w.run(3000);
    const c = await cell(w.page);
    rule("with its sheet lost the cell keeps its caption, and nothing is drawn unstyled", c !== null && c.bars.length === 0 && c.note.length > 0);
    return w;
  },
  async forced(open, rule) {
    const w = await open({ api: night(NIGHT) });
    if (!(await drawn(w))) { rule("the split is drawn", false); return w; }
    await press(w);
    await w.page.emulateMedia({ forcedColors: "active" });
    await w.run(300, 100);
    const c = await w.page.evaluate(() => { const i = document.createElement("i"); i.style.color = "CanvasText"; document.body.append(i); const ink = getComputedStyle(i).color; i.remove(); return { ink, solid: [...document.querySelectorAll('.wy-track i[data-sure="1"]')].map((n) => getComputedStyle(n).backgroundColor), shares: new Set([...document.querySelectorAll(".wy-share i")].map((n) => getComputedStyle(n).backgroundColor)).size, n: document.querySelectorAll(".wy-share i").length }; });
    rule("in forced colours the steps take the reader's ink and the shares stay apart", c.solid.length > 0 && c.solid.every((v) => v === c.ink) && c.shares === c.n);
    return w;
  },
};

const PLANTS = [
  ["A HEADLINE OF ANOTHER SESSION TOLD UNDER THIS ONE", ["silence"], { [SCRIPT]: (s) => once(s, "beside(judge, { session: s.day,", "beside(judge, { session: null,") }],
  ["no headline said on an ordinary day", ["unnamed"], { [SCRIPT]: (s) => once(s, "past: s.day === cellDay() && beyondOne(cell),", "past: true,") }],
  ["no headline said on a report day", ["unnamed"], { [SCRIPT]: (s) => once(s, "report: nearReport(s, raw.cardX()),", "report: false,") }],
  ["the headline put at the foot, under what usually moves it", ["told"], { [SCRIPT]: (s) => once(s, '(key && key.matches(".wy-key") ? key : fall).after(line);', "node.append(line);") }],
  ["the headline in the popover's own small print", ["told"], { [SHEET]: (s) => once(s, ".hl > .hl-h { color: var(--label-1); font: 400 13px / 17px var(--font-text); }", ".hl > .hl-h { color: var(--label-1); }") }],
  ["the split left open over the sheet", ["told"], { [SCRIPT]: (s) => once(s, "UI.closeInfo(); if (location.hash === line.hash)", "if (location.hash === line.hash)") }],
  ["a headline that opens once", ["told"], { [SCRIPT]: (s) => once(s, ' if (location.hash === line.hash) dispatchEvent(new HashChangeEvent("hashchange"));', "") }],
  ["two sentences run together and broken anywhere", ["report"], { [SHEET]: (s) => once(s, '.flows-body[data-lux="1"] .wy-pop .wy-how span { display: inline-block; }\n', "") }],
  ["the bar's code opens the page and not the split", ["coded"], { ["/assets/js/flows-ticker.js"]: (s) => once(s, 'const HASH_CELL = { why: "day" };', "const HASH_CELL = {};") }],
  ["a narrow strip that cuts its words", ["mixed"], { [SCRIPT]: (s) => once(s, '.map((w) => dated + ": " + w).concat(dated)', '.map((w) => dated + ": " + w)') }],
  ["every bar drawn upward", ["night"], { [NAME]: (s) => once(s, "y: f1((m.v >= 0 ? mid - len : mid)", "y: f1((mid - len)") }],
  ["an undecided sign drawn as firmly as any", ["mixed"], { [SCRIPT]: (s) => once(s, 'sure: p.sure !== false, tone: tone(p.v)', "sure: true, tone: tone(p.v)") }],
  ["AN UNDECIDED PART WITH A SOLID BAR IN THE SPLIT", ["mixed"], { [SHEET]: (s) => once(s, '.flows-body[data-lux="1"] .wy-pop .wy-track i[data-sure="0"] { border: 1px solid var(--label-3); background: none; }\n', "") }],
  ["THE HEADER'S NEWER PRICE CHARGED TO THE NAME", ["fallen"], { [SCRIPT]: (s) => once(s, "      api.state = s;\n", "      const hq = s && window.FlowsUI.luxName.now(raw.card);\n      if (hq && hq.prev) { const d = Math.round((hq.px / hq.prev - 1) * 1e4) - s.move; s.parts[s.parts.length - 1].v += d; s.move += d; }\n      api.state = s;\n") }],
  ["rows never read again", ["fallen"], { [SCRIPT]: (s) => once(s, "if (wait !== null && (failed || !api.lack || api.lack === \"unpriced\")) timer = setTimeout(() => load(true), wait);", "") }],
  ["the night's split told as today's", ["never"], { [SCRIPT]: (s) => once(s, "const n = raw.card.lite ? null :", "const n = null; void 0; const m1 = raw.card.lite ? null :") }],
  ["a report day told like any other", ["report"], { [SCRIPT]: (s) => once(s, 'after = !s.reacted ? "" :', 'after = s.reacted ? "" :') }],
  ["a report with no record told as an ordinary day", ["silent"], { [SCRIPT]: (s) => once(s, ': ", after its report", own', ': "", own') }],
  ["the others listed by their whole move", ["mixed"], { [SCRIPT]: (s) => once(s, "sort((a, b) => Math.abs(b.beyond) - Math.abs(a.beyond)", "sort((a, b) => Math.abs(b.move) - Math.abs(a.move)") }],
  ["who was left out of the mean is not said", ["night"], { [SCRIPT]: (s) => once(s, "s.left.length ? h(\"p\", { class: \"wy-say\" }", "false ? h(\"p\", { class: \"wy-say\" }") }],
  ["an unread group called its own on the page", ["few"], { [SCRIPT]: (s) => once(s, 'id === "own" ? own : "Beyond the market" + after', "own") }],
  ["a failed read with no way back", ["failed"], { [SCRIPT]: (s) => once(s, 'retry: lack === "failed" ? () => load(true) : null', "retry: null") }],
  ["a popover that stays as it was opened", ["early"], { [NAME]: (s) => once(s, "if (open && (!v.marks || !was || was.say !== v.say)) UI.openInfo(open);", "") }],
  ["steps drawn from the left edge", ["night"], { [SHEET]: (s) => once(s, "top: 1px; bottom: 1px; left: calc(var(--a) * 100%);", "top: 1px; bottom: 1px; left: 0;") }],
  ["a phone's links too short to press", ["phone"], { [SHEET]: (s) => once(once(s, '  .flows-body[data-lux="1"] .wy-pop .wy-tb a, .flows-body[data-lux="1"] .wy-pop .wy-go :is(a, button) { min-height: 44px; }\n', ""), "@media (pointer: coarse) { .wy-tb a, .wy-go :is(a, button) { min-height: 44px; } }\n", "") }],
  ["drawn without its sheet", ["lost"], { [SCRIPT]: (s) => once(s, "styled.then((ok) => { if (ok && !api.dead) load(false); });", "styled.then(() => { if (!api.dead) load(false); });") }],
  ["the workings in grey on grey", ["night"], { [SHEET]: (s) => once(s, ".wy-pop .wy-row .wy-how { grid-column: 1 / -1; color: var(--label-3);", ".wy-pop .wy-row .wy-how { grid-column: 1 / -1; color: var(--sep-strong);") }],
  ["steps lost in forced colours", ["forced"], { [SHEET]: (s) => once(s, "forced-color-adjust: none; background: CanvasText; }", "}") }],
];
for (const [name, , patch] of PLANTS) for (const [f, build] of Object.entries(patch)) ok(build(file(f)) !== file(f), `PLANTED, ${name}: the build applies`);

const browser = await launch();
async function run(names, patch = {}) {
  const bad = [];
  for (const name of names) {
    let ruled = 0;
    const open = (o) => openName(browser, { ...o, patch });
    const rule = (what, pass) => { ruled++; if (pass !== true) bad.push(name + ": " + what); };
    try { const w = await WORLDS[name](open, rule); if (w.errors.length) bad.push(name + ": a page error, " + w.errors[0].slice(0, 160)); await w.close(); } catch (e) { bad.push(name + ": could not finish, " + String(e && e.message ? e.message : e).split("\n")[0].slice(0, 180)); }
    if (!Object.keys(patch).length) checks += ruled;
  }
  return bad;
}
for (const name of Object.keys(WORLDS)) {
  if (ONLY && !ONLY.test(name)) continue;
  const t0 = Date.now(), bad = await run([name]);
  if (SHOW) console.log(`  ${name} ${Date.now() - t0} ms ${bad.join(" | ")}`);
  if (!SHOW) assert.deepEqual(bad, [], "WHY IT MOVED: " + bad.join(" | "));
}
for (const [name, worlds, patch] of PLANTS) {
  if (ONLY && !ONLY.test("plants")) continue;
  const bad = await run(worlds, patch), real = bad.filter((b) => !/could not finish/.test(b));
  if (SHOW) console.log(`  planted ${name}: ${bad[0] || "NOT CAUGHT"}`); else assert.ok(real.length > 0, `PLANTED, ${name}: ${bad[0] || "no rule caught it"}`);
  planted++;
}
await browser.close();
console.log(`✓ flows-why-render: ${checks} assertions, ${planted} planted wrong builds caught; the split under the Day figure in the new design, after the close, in the session, with rows that stopped, with none, on a report day, with a group unread, in every state it can be without one, on a phone and at 1024 px.`);
