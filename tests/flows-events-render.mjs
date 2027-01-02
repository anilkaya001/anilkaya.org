import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { AHEAD, EXPECTED, NOW, OWN, PAST, RELEASES, ROUTES, SESSION, eventsWorld, loadedEvents, openEvents } from "./lib/events-world.mjs";
import { DASH, clock, crowdFaults, day, layoutFaults, money, patched, pct, px, signed, still, tableOf, trt, wordFaults } from "./lib/bench-rig.mjs";
import { KEEPER_PATH } from "./lib/inert-keeper.mjs";
import { eventsPage } from "../shared/flows-pages.js";
import { mulberry32 } from "../shared/flows-stats.js";
import vm from "node:vm";

let checks = 0;
const misses = [];
const ok = (c, m) => { checks++; if (!c) misses.push(m); };
const eq = (a, b, m) => { checks++; try { assert.deepEqual(a, b, m); } catch (e) { misses.push(e.message); } };
process.on("exit", () => { if (misses.length) { console.error(misses.join("\n\n") + `\n\n${misses.length} of ${checks} assertions failed`); process.exitCode = 1; } });
const PAGE = "/assets/js/flows-events.js", VIEWS = "/assets/js/flows-events-views.js", HELP = "/assets/js/flows-lux-macro.js", UI = "/assets/js/flows-ui.js", CSS = "/assets/css/flows-lux-macro.css";
const TABS = ["ahead", "reports", "reaction", "more"], FUNDS = ["SPY", "QQQ", "IWM"], ENOUGH = 6, MID = " \u00b7 ";
const NEVER = /\b(will|should|buy|sell|conviction)\b/i;
const W = eventsWorld();

class Bad {
  constructor() { this.list = []; }
  is(got, want, what) { checks++; if (JSON.stringify(got) !== JSON.stringify(want)) this.list.push(`${what}: ${JSON.stringify(got)} for ${JSON.stringify(want)}`.slice(0, 420)); }
  that(cond, what) { checks++; if (!cond) this.list.push(what); }
}
const mid = (v) => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], dated = (d) => WD[new Date(d + "T12:00:00Z").getUTCDay()] + " " + day(d);
const bare = (t) => String(t ?? "").replaceAll("\u2060", "");
const both = (v, dp) => "\u00b1" + pct(v, dp), many = (n, w) => n + " " + w + (n > 1 ? "s" : "");

function names(w) {
  const ev = new Map(((w.eventrisk && w.eventrisk.risk && w.eventrisk.risk.rows) || []).map((r) => [r.t, r.ev]));
  return w.events.rows.map((r) => {
    const all = ev.get(r.t) || [], moves = all.map((e) => e[2]), logs = all.filter((e) => e[2] !== 0).map((e) => Math.log(Math.abs(e[2]) / e[1])), known = moves.length >= ENOUGH;
    const risk = w.eventrisk && w.eventrisk.v >= 2 ? w.eventrisk.risk.rows.find((q) => q.t === r.t) : null, priced = w.ahead && w.ahead.reports && w.ahead.reports[r.t] !== undefined ? w.ahead.reports[r.t] : EXPECTED[r.t] ?? (risk ? risk.emNow : null);
    return { t: r.t, d: r.d, when: r.when, raw: r, ev: all, moves, priced, past: known ? mid(moves.map(Math.abs)) : null, beat: known ? all.filter((e) => Math.abs(e[2]) > e[1]).length : null, mean: known ? Math.exp(logs.reduce((a, v) => a + v, 0) / logs.length) : null };
  });
}
const stepsOf = (w, t) => ((w.ahead.funds[t] || {}).days || []).map(([from, , until, move]) => ({ a: from, b: AHEAD.indexOf(until), move }));
const moveOn = (w, t, d) => { const i = AHEAD.indexOf(d), q = stepsOf(w, t).find((x) => i >= x.a && i <= x.b); return q ? q.move : null; };
const pricedNote = (w, d) => (moveOn(w, "SPY", d) === null ? "" : "SPY " + both(moveOn(w, "SPY", d), 2));
const ratiosOf = (w) => ((w.eventrisk && w.eventrisk.risk.rows) || []).flatMap((r) => r.ev.filter((e) => e[1] > 0).map((e) => Math.abs(e[2]) / e[1]));
const busy = (w, d) => RELEASES.some((r) => r.day === d) || w.events.rows.some((r) => r.d === d) || w.events.fda.rows.some((r) => r.tgt.p === "day" && r.tgt.from === d) || (w.eventrisk && w.eventrisk.issues.ipos.rows.some((r) => r.d === d));
const nextBusy = (w, d, by = 1) => { for (let i = AHEAD.indexOf(d) + by; AHEAD[i]; i += by) if (busy(w, AHEAD[i])) return AHEAD[i]; return null; };

const TIDY = { "Conference Bd - Consumer Confidence": "Consumer confidence", "Consumer Price Index, Y/Y%": "Consumer price index", "Consumer Price Index, M/M%": "Consumer price index", "Weekly Jobless Claims": "Weekly jobless claims", "Retail Sales": "Retail sales", "FOMC Minutes": "FOMC minutes", "Personal Income": "Personal income" };
function agendaOf(w, from) {
  const out = [];
  for (const d of AHEAD.filter((x) => x >= from)) {
    const own = [];
    for (const r of RELEASES.filter((q) => q.day === d)) if (!own.some((q) => q.key === r.at + TIDY[r.event])) own.push({ key: r.at + TIDY[r.event], h: clock(r.at), name: TIDY[r.event], p: r.prevRaw === null ? DASH : r.event.includes("Y/Y") ? r.prevRaw + " y/y" : r.prevRaw });
    own.sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : 0));
    const reports = names(w).filter((r) => r.d === d).sort((a, b) => (b.priced ?? b.past ?? 0) - (a.priced ?? a.past ?? 0)).map((r) => ({ h: { premarket: "open", postmarket: "close" }[r.when] || DASH, name: r.t, p: r.priced !== null ? both(r.priced, 1) : r.past !== null ? "past " + pct(r.past, 1) : DASH, report: r }));
    const fda = w.events.fda.rows.filter((r) => r.tgt.p === "day" && r.tgt.from === d).map((r) => ({ h: "FDA", name: r.t, p: "", sub: "PDUFA, " + r.drug })), ipo = w.eventrisk ? w.eventrisk.issues.ipos.rows.filter((r) => r.d === d).map((r) => ({ h: "lists", name: r.t, p: "" })) : [];
    const rows = [...own, ...reports, ...fda, ...ipo];
    if (rows.length) out.push({ band: d === "2026-11-09" ? "Today" : dated(d), note: pricedNote(w, d) }, ...rows);
  }
  return out;
}

const svgOf = (page, sel) => page.evaluate((q) => {
  const svg = document.querySelector(q + " svg.lx-svg");
  if (!svg) return null;
  const num = (e, k) => Number(e.getAttribute(k));
  return {
    w: num(svg, "width"), h: num(svg, "height"),
    text: [...svg.querySelectorAll("text")].map((t) => ({ s: t.textContent, x: num(t, "x"), y: num(t, "y"), c: t.getAttribute("class"), a: t.getAttribute("text-anchor") || "start" })),
    paths: [...svg.querySelectorAll("path")].map((p) => ({ d: p.getAttribute("d"), c: p.getAttribute("class") || "", sw: Number(p.getAttribute("stroke-width") || 0) })),
    dots: [...svg.querySelectorAll("circle")].map((p) => ({ c: p.getAttribute("class") || "", x: num(p, "cx"), y: num(p, "cy"), r: num(p, "r") })),
    rects: [...svg.querySelectorAll("rect")].map((p) => ({ c: p.getAttribute("class") || "", x: num(p, "x"), y: num(p, "y"), w: num(p, "width"), h: num(p, "height") })),
  };
}, sel);
const axis = (text, re) => {
  const at = text.filter((t) => t.x === 0 && re.test(t.s)).map((t) => [Number(t.s.replace("\u2212", "-").replace(/[+%]/g, "")) / 100, t.y - 4]);
  if (at.length < 2) return null;
  const a = at[0], b = at[at.length - 1], k = (b[1] - a[1]) / (b[0] - a[0]);
  return (v) => a[1] + (v - a[0]) * k;
};

const rootAxis = (text) => {
  const at = text.filter((t) => t.x === 0 && /^\d+%$/.test(t.s)).map((t) => [Number(t.s.slice(0, -1)) / 100, t.y - 4]).sort((a, b) => a[0] - b[0]), a = at[0], b = at[at.length - 1];
  if (at.length < 3) return null;
  const k = (a[1] - b[1]) / (Math.sqrt(b[0]) - Math.sqrt(a[0])), z = (v) => a[1] - (Math.sqrt(v) - Math.sqrt(a[0])) * k;
  return Object.assign(z, { off: Math.max(...at.map(([v, y]) => Math.abs(z(v) - y))) });
};

async function horizon(o, w = W) {
  const bad = new Bad(), S = await svgOf(o.page, "#evHzB"), days = S.text.filter((t) => t.a === "middle" && /^(Today|Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/.test(t.s)).sort((a, b) => a.x - b.x);
  bad.is(days.map((t) => t.s), AHEAD.map((d, i) => (i ? dated(d).slice(0, 3) : "Today")), "the sessions stand in the exchange's order, holiday left out");
  const col = (days[days.length - 1].x - days[0].x) / (days.length - 1), Y = axis(S.text, /^\d\.\d%$/), Z = rootAxis(S.text), edge = (i) => days[0].x + (i - 0.5) * col;
  bad.that(Boolean(Y && Z), "both scales are labelled");
  if (!Y || !Z) return bad.list;
  bad.that(Z.off < 1.2, "the reports' scale is the root of the move: " + Z.off);
  const runs = (sw) => S.paths.filter((p) => p.sw === sw && !p.c.includes("lx-halo")).map((p) => /^M([\d.]+) ([\d.]+)H([\d.]+)$/.exec(p.d)).filter(Boolean).map((m) => m.slice(1).map(Number));
  const spy = runs(1.8).sort((a, b) => a[0] - b[0]), want = stepsOf(w, "SPY").filter((q) => q.move !== null);
  bad.is(spy.length, want.length, "SPY has one step for each expiry read, and none where the variance falls");
  want.forEach((q, i) => { const g = spy[i]; bad.that(g && Math.abs(g[0] - edge(q.a)) < 0.4 && Math.abs(g[2] - edge(q.b + 1)) < 0.4 && Math.abs(g[1] - Y(q.move)) < 1.2, `the step to ${AHEAD[q.b]} spans its sessions at its own height: ${g} for ${edge(q.a).toFixed(1)} ${Y(q.move).toFixed(1)} ${edge(q.b + 1).toFixed(1)}`); });
  const thin = runs(1);
  for (const t of ["QQQ", "IWM"]) for (const q of stepsOf(w, t)) bad.that(thin.some((g) => Math.abs(g[0] - edge(q.a)) < 0.4 && Math.abs(g[2] - edge(q.b + 1)) < 0.4 && Math.abs(g[1] - Y(q.move)) < 1.2), t + "'s step to " + AHEAD[q.b] + " is drawn too");
  bad.is(S.text.filter((t) => t.s === "not priced").length, want.length < stepsOf(w, "SPY").length ? 1 : 0, "a session whose variance falls says that it is not priced");
  const peak = want.reduce((a, q) => (q.move > a.move ? q : a));
  bad.that(S.text.some((t) => t.s === pct(peak.move, 2) && Math.abs(t.x - (edge(peak.a) + edge(peak.b + 1)) / 2) < 1), "the largest step prints its figure over itself");
  const all = names(w), lights = S.dots.filter((q) => q.r === 2.6 && !q.c.includes("lx-halo")), across = (re) => S.paths.filter((p) => re.test(p.c)).map((p) => /^M([\d.]+) ([\d.]+)h([\d.]+)$/.exec(p.d)).filter(Boolean).map((m) => ({ x: Number(m[1]) + Number(m[3]) / 2, y: Number(m[2]) }));
  const ticks = across(/^ev-tick$/), mids = across(/^ev-tick is-mid$/), spines = S.paths.filter((p) => p.c === "ev-spine").map((p) => /^M([\d.]+) ([\d.]+)V([\d.]+)$/.exec(p.d).slice(1).map(Number)), poles = S.paths.filter((p) => p.c === "ev-pole").map((p) => Number(/^M([\d.]+)/.exec(p.d)[1]));
  bad.is([lights.length, ticks.length, mids.length, spines.length], [all.filter((r) => r.priced !== null).length, all.reduce((a, r) => a + r.moves.length, 0), all.filter((r) => r.past !== null).length, all.length], "a light for each priced report, a tick for each past move, a thick one for each median, a spine for each name");
  let flown = 0;
  AHEAD.forEach((d, i) => {
    const own = all.filter((r) => r.d === d).sort((a, b) => (b.priced ?? b.past ?? 0) - (a.priced ?? a.past ?? 0)), stems = spines.filter((q) => q[0] > edge(i) && q[0] < edge(i + 1)).sort((a, b) => a[0] - b[0]);
    bad.is(stems.length, own.length, d + " holds its own reports and no other");
    own.forEach((r, k) => {
      if (!stems[k]) return;
      const at = stems[k][0], near = (q) => Math.abs(q.x - at) < 0.35, sizes = r.moves.map(Math.abs).sort((a, b) => a - b), drawn = ticks.filter(near).map((q) => q.y).sort((a, b) => b - a);
      bad.that(drawn.length === sizes.length && drawn.every((y, j) => Math.abs(y - Z(sizes[j])) < 1.4), `${r.t}'s ticks stand at its ${sizes.length} past moves: ${drawn.slice(0, 3)} for ${sizes.slice(0, 3).map((v) => Z(v).toFixed(1))}`);
      bad.that(r.past === null ? !mids.some(near) : mids.some((q) => near(q) && Math.abs(q.y - Z(r.past)) < 1.2), r.t + "'s thick tick stands at its median, or there is none");
      bad.that(Math.abs(stems[k][1] - Z(sizes[0])) < 1.2 && Math.abs(stems[k][2] - Z(Math.max(sizes[sizes.length - 1], r.priced || 0))) < 1.2, r.t + "'s spine runs from its smallest move to its largest or the priced one");
      const lit = lights.filter((q) => Math.abs(q.x - at) < 0.35);
      bad.that(r.priced === null ? !lit.length : lit.length === 1 && Math.abs(lit[0].y - Z(r.priced)) < 1.2, r.t + "'s light stands at the move priced for it, or there is none");
      if (r.priced !== null) {
        const flag = poles.some((x) => Math.abs(x - at) < 0.35) && S.text.some((t) => t.s === r.t + " " + both(r.priced, 1) && t.c === "lx-tx-1" && Math.abs(Math.abs(t.x - at) - 4) < 0.35);
        if (flag) flown++;
        else if (all.filter((q) => q.priced !== null).length < 10) bad.that(false, r.t + " is named with its priced move, on a pole over its light");
      }
    });
  });
  const priced = all.filter((r) => r.priced !== null).length;
  bad.that(flown >= Math.min(priced, 10), "the priced moves are named while there is room for them: " + flown + " of " + priced);
  const marks = S.text.map((t) => t.s);
  for (const s of ["18:00 Consumer confidence", "16:30 Consumer price index +1", "22:00 FOMC minutes", "SYF301 FDA", "SYL390 lists", ...["SYE109", "SYE113"].filter((t) => all.find((r) => r.t === t).priced === null).map((t) => t + " report")]) bad.that(marks.includes(s), "the row of marks holds " + s + ": " + marks.filter((q) => / /.test(q)).join(" | "));
  bad.that(marks.includes("last expiry read, " + day(AHEAD[18])), "the page says how far the priced sessions reach");
  return bad.list;
}

async function agenda(o, w = W, from = "2026-11-10") {
  const bad = new Bad(), rows = await tableOf(o.page, "#evAgB"), want = agendaOf(w, from);
  bad.that(rows.length > 12, "the agenda fills its pane: " + rows.length);
  rows.forEach((r, i) => {
    const x = want[i];
    if (!x) return bad.that(false, "a row nobody scheduled: " + JSON.stringify(r).slice(0, 120));
    if (x.band !== undefined) return bad.is([r.band, bare(r.note)], [x.band, x.note], "each day opens with what is priced for it");
    const name = r.t && (x.report || x.h === "FDA" || x.h === "lists") ? r.t.parts.filter(Boolean)[0] : r.t && r.t.text;
    bad.is([r.h && r.h.text, name, r.p && bare(r.p.text)], [x.h, x.name, x.p], "row " + i + " says its time in TRT, its name and its figure");
    if (x.sub) bad.is(r.t.parts.filter(Boolean)[1], x.sub, "an FDA date says what it is");
  });
  const drawn = await o.page.evaluate(() => [...document.querySelectorAll("#evAgB .lx-tr:not(.lx-th)")].map((r) => { const t = r.querySelector(".lx-tk"), g = r.querySelector('[data-k="g"] svg'); return t && g ? { t: t.textContent, w: Number(g.getAttribute("width")), ticks: [...g.querySelectorAll(".ev-tick")].map((p) => Number(/^M([\d.-]+)/.exec(p.getAttribute("d"))[1])), edge: (g.querySelector(".ev-edge") || { getAttribute: () => null }).getAttribute("d") } : null; }).filter(Boolean));
  const all = names(w), sizes = all.flatMap((r) => r.moves.map(Math.abs).concat(r.priced ?? [])).sort((a, b) => a - b), top = Math.min(0.3, Math.max(0.08, sizes[Math.floor(sizes.length * 0.96)])), X = (g, v) => g.w / 2 + Math.max(-top, Math.min(top, v)) / top * (g.w / 2 - 3);
  for (const g of drawn) {
    const r = all.find((q) => q.t === g.t);
    if (!r) continue;
    bad.that(g.ticks.length === r.moves.length && g.ticks.every((x, i) => Math.abs(x - X(g, r.moves[i])) < 0.2), g.t + " draws each past move once, on its own side");
    const m = g.edge && /^M([\d.-]+) [\d.-]+h-3v[\d.]+h3M([\d.-]+)/.exec(g.edge);
    bad.that(r.priced === null ? !m : m && Math.abs(Number(m[1]) - 3 - X(g, -r.priced)) < 0.2 && Math.abs(Number(m[2]) + 3 - X(g, r.priced)) < 0.2, g.t + "'s bracket stands at the move priced for it, or there is none");
  }
  return bad.list;
}

const sayOf = async (page) => [(await page.textContent("#evSay .bx-say-t")).replace(/\s+/g, " ").trim(), (await page.textContent("#evSay .bx-say-r")).replace(/\s+/g, " ").trim()];
async function odds(o) {
  const bad = new Bad(), said = () => o.page.evaluate(() => [...document.querySelectorAll("#evAgB .lx-tr:not(.lx-th)")].map((r) => [r.querySelector('[data-k="t"]').textContent, r.querySelector('[data-k="g"]')]).filter((q) => q[1]).map(([t, g]) => [t, g.textContent.trim(), g.title]));
  await o.page.waitForFunction(() => window.FlowsUI.events.state().odds, null, { timeout: 8000 }).catch(() => {});
  await still(o.page);
  await o.page.focus("#evHzB .ev-hero");
  while ((await o.page.evaluate(() => window.FlowsUI.events.state().day)) < "2026-11-12") await o.page.keyboard.press("ArrowRight");
  bad.is((await said()).filter((r) => r[1].startsWith("odds")), [["Consumer price index", "odds 62%", "Yes: Will consumer prices rise by more than 3% over the year?"], ["FOMC minutes", "odds 40% \u25cb", "Yes: Will the minutes mention a cut? Thin market."]], "a release with a matched market carries its price and its question, hollow when thin, and no other row does");
  bad.is(o.requests.filter((r) => r.startsWith(ROUTES.odds)), [ROUTES.odds + "?part=odds"], "read once");
  return bad.list;
}
async function answers(o, w = W) {
  const bad = new Bad(), best = stepsOf(w, "SPY").filter((q) => q.move !== null).reduce((a, q) => (q.move > a.move ? q : a)), next = RELEASES.find((r) => Date.parse(r.at) > NOW);
  bad.is(await sayOf(o.page), [`Options price SPY to move most on ${day(AHEAD[best.b])}, ${both(best.move, 2)}.`, `Next${TIDY[next.event]}${day(trt(next.at).slice(0, 10))} ${clock(next.at)} TRT`], "the answer names the session priced to move most, then the next release in TRT");
  bad.is([await o.page.textContent("#evMeta"), await o.page.textContent("#evHzM")], [day(SESSION) + " close", `5 of ${w.events.rows.length} reports priced${MID}surfaces of ${day(SESSION)}`], "the page says which close it stands on");
  return bad.list;
}

const LEVELS = (rows) => { const own = rows.filter((r) => r.mean !== null); return own; };
const leftOf = (page, id) => page.evaluate((q) => { const b = document.querySelector(q + " .ui-mod-h > button.ui-more"), m = b && !b.hidden ? /^\+(\d+) more$/.exec(b.textContent) : null; return m ? Number(m[1]) : 0; }, id);
async function reports(o, w = W) {
  const bad = new Bad(), rows = await tableOf(o.page, "#evRepB"), all = names(w), hist = new Map(w.eventrisk.risk.rows.map((r) => [r.t, r.hist]));
  bad.is(rows.map((r) => r.t.parts.filter(Boolean)[0]), all.map((r) => r.t).slice(0, rows.length), "the names stand in the order they report");
  bad.is(rows.length + await leftOf(o.page, "#evRep"), all.length, "every name has a row or is counted on the button");
  rows.forEach((r, i) => {
    const x = all[i];
    bad.is([r.d.text, r.h.text, r.p.text], [day(x.d), { premarket: "open", postmarket: "close" }[x.when] || DASH, x.priced === null ? DASH : both(x.priced, 1)], x.t + " prints its day, its hour and its priced move");
    bad.is([r.b.text, r.a.text], [x.beat === null ? DASH : `${x.beat} of ${x.moves.length}`, x.mean === null ? DASH : px(x.mean, 2) + "\u00d7"], x.t + " counts its own past reports");
    if (x.mean === null) bad.that(/^Fewer than 6 past reports/.test(r.b.title), x.t + " says why it counts nothing");
    else bad.is(r.b.title, `${x.beat} of ${x.moves.length} moved more than implied; 95% interval ${pct(hist.get(x.t).beatLo, 0)} to ${pct(hist.get(x.t).beatHi, 0)}`, x.t + " says how sure its count is");
    if (x.mean !== null) bad.is(r.q.title, `Past moves averaged ${px(x.mean, 2)}\u00d7 of implied, 95% interval ${px(Math.exp(hist.get(x.t).lo), 2)} to ${px(Math.exp(hist.get(x.t).hi), 2)}`, x.t + " gives its interval");
    bad.that(x.priced === null ? /^No move is priced for this report yet/.test(r.p.title) : r.p.title.startsWith("Priced " + both(x.priced, 1)) && r.p.title.includes(OWN[x.t] !== undefined ? "from its own surface" : "the feed's expected move"), x.t + " says where its priced move comes from: " + r.p.title);
  });
  const geo = await o.page.evaluate(() => ({ head: [...document.querySelectorAll('#evRepB .lx-th [data-k="q"] text')].map((t) => [Number(t.textContent.replace("\u00d7", "")), Number(t.getAttribute("x"))]), rows: [...document.querySelectorAll("#evRepB .lx-tr:not(.lx-th)")].map((r) => { const g = r.querySelector('[data-k="q"] svg'), c = [...g.querySelectorAll("circle")].pop(), line = g.querySelector(".ev-stem"), band = g.querySelector(".ev-col"); return { t: r.querySelector(".lx-tk").textContent, x: c ? Number(c.getAttribute("cx")) : null, ends: line ? /^M([\d.]+) [\d.]+H([\d.]+)/.exec(line.getAttribute("d")).slice(1).map(Number) : null, band: band ? [Number(band.getAttribute("x")), Number(band.getAttribute("width"))] : null }; }) }));
  const one = geo.head.find((q) => q[0] === 1), half = geo.head.find((q) => q[0] === 0.5);
  bad.that(Boolean(one && half), "the ratio's axis is labelled: " + JSON.stringify(geo.head));
  if (one && half) {
    const k = (one[1] - half[1]) / Math.log(2), X = (v) => Math.max(2, one[1] + Math.log(v) * k), p = w.eventrisk.risk.pooled;
    for (const g of geo.rows) {
      const x = all.find((q) => q.t === g.t), h = hist.get(g.t);
      bad.that(x.mean === null ? g.x === null && g.ends === null : Math.abs(g.x - X(x.mean)) < 1 && Math.abs(g.ends[0] - X(Math.exp(h.lo))) < 1 && Math.abs(g.ends[1] - X(Math.exp(h.hi))) < 1, `${g.t}'s average and interval stand on the one axis: ${g.x} ${g.ends} for ${x.mean}`);
      bad.that(g.band && Math.abs(g.band[0] - X(Math.exp(p.lo))) < 1 && Math.abs(g.band[0] + g.band[1] - X(Math.exp(p.hi))) < 1, "the pooled interval runs down every row");
    }
  }
  const p = w.eventrisk.risk.pooled, told = await sayOf(o.page);
  bad.is(told[0], `Past report moves averaged ${px(Math.exp(p.meanLog), 2)} of the implied move, over ${p.n} names.`, "the sentence is the pooled average");
  return bad.list;
}

async function single(o, w = W, t = "SYE101") {
  const bad = new Bad(), x = names(w).find((r) => r.t === t), S = await svgOf(o.page, "#evOneB"), ev = x.ev.slice().reverse(), Y = axis(S.text, /^[+\u2212]\d+%$/), u = w.eventrisk.risk.rows.find((r) => r.t === t).sur;
  bad.is([await o.page.textContent("#evOneT"), await o.page.textContent("#evOneM")], [t + ", report by report", dated(x.d) + ", " + ({ premarket: "before the open", postmarket: "after the close" }[x.when] || "time not stated")], "the pane names the report it stands for");
  bad.is(await o.page.getAttribute("#evOne a.ui-more", "href"), "/flows/ticker/?t=" + t, "and opens that name's page");
  const lights = S.dots.filter((q) => q.r === 2.8).sort((a, b) => a.x - b.x), bars = S.rects.filter((q) => q.c === "ev-col").sort((a, b) => a.x - b.x);
  bad.is([lights.length, bars.length], [ev.length, ev.length], "one light and one implied range for each past report");
  if (Y && lights.length === ev.length) ev.forEach((e, i) => { bad.that(Math.abs(lights[i].y - Y(e[2])) < 1.2, `${e[0]}'s move is drawn at its size: ${lights[i].y} for ${Y(e[2]).toFixed(1)}`); bad.that(Math.abs(bars[i].y - Y(e[1])) < 1.2 && Math.abs(bars[i].y + bars[i].h - Y(-e[1])) < 1.6, e[0] + "'s range is what was implied then, either way"); });
  const row = S.text.filter((q) => q.y === S.h - 4 && q.a === "middle").sort((a, b) => a.x - b.x).map((q) => q.s.replace(/%$/, ""));
  bad.is(row, ev.map((e) => (e[3] === null ? DASH : pct(e[3], 0, true).replace(/%$/, ""))), "the EPS surprise of each report stands under it, a dash where none is stated");
  if (x.priced !== null) bad.that(S.text.some((q) => q.s === both(x.priced, 1)), "the move priced now closes the row");
  const facts = await o.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#evOneB .lx-fact-k")].map((k) => [k.textContent, k.nextElementSibling.textContent])));
  bad.is(facts, { Priced: x.priced === null ? DASH : both(x.priced, 1), "Median past move": both(x.past, 1), "Beat implied": `${x.beat} of ${x.moves.length}`, "Of implied": px(x.mean, 2) + "\u00d7", "Now inside": x.priced === null ? DASH : `${x.moves.filter((m) => Math.abs(m) <= x.priced).length} of ${x.moves.length}`, "Moved with EPS": `${u.with} of ${u.n}` }, "and the facts below are counted from the same reports");
  return bad.list;
}

async function reaction(o, w = W) {
  const bad = new Bad(), src = w.events.earningsCalendar.reaction.rows.slice().sort((a, b) => (b[3] ?? -1) - (a[3] ?? -1)), own = src.filter((r) => r[3] !== null), past = ratiosOf(w).sort((a, b) => a - b), more = past.filter((q) => q > 1).length, S = await svgOf(o.page, "#evReaB .bx-fill");
  bad.is((await sayOf(o.page))[0], `${own.filter((r) => r[3] > 1).length} of ${own.length} reporters moved more than implied${past.length >= 40 ? "; " + pct(more / past.length, 0) + " of past reports did." : "."}`, "the sentence sets the day against what past reports did");
  const foot = new Map(S.text.filter((t) => t.y === S.h - 4 && /^<?[\d.]+\u00d7$/.test(t.s)).map((t) => [Number(t.s.replace(/[<\u00d7]/g, "")), t.x])), one = foot.get(1), half = foot.get(0.5);
  bad.that(one > 0 && half > 0, "the scale is labelled at one and at half of the implied move");
  if (!(one > 0 && half > 0)) return bad.list;
  const LEAST = 0.1, X = (v) => one + Math.log(Math.max(v, LEAST)) * (one - half) / Math.log(2), dots = S.dots.filter((q) => /^ev-dot/.test(q.c)).sort((a, b) => a.x - b.x), few = past.filter((q) => q < LEAST).length, cols = [...new Set(dots.map((q) => q.x))], main = [...new Set(dots.slice(few).map((q) => q.x))], cell = Math.min(...main.slice(1).map((x, i) => x - main[i]));
  bad.is([dots.length, dots.filter((q) => q.c === "ev-dot is-over").length], [past.length, more], "one dot for each past report, bright past the implied move");
  if (dots.length === past.length) {
    bad.that(dots.slice(few).every((q, i) => Math.abs(q.x - X(past[few + i])) <= cell / 2 + 0.3), "each dot stands in the column of its own ratio");
    bad.that((past.length < 40 || few > 6) && dots.slice(0, few).every((q) => q.x < X(LEAST) - 4) && foot.get(LEAST) < X(LEAST), "the reports under a tenth of the implied move stand apart, left of the scale: " + few);
  }
  const heaps = cols.map((x) => dots.filter((q) => q.x === x).map((q) => q.y).sort((a, b) => b - a)), base = heaps[0][0], step = Math.max(...heaps.flatMap((h) => h.slice(1).map((y, i) => h[i] - y)));
  bad.that(heaps.every((h) => Math.abs(h[0] - base) < 0.2 && h.slice(1).every((y, i) => Math.abs(h[i] - y - step) < 0.2)), "every column is a heap from the same floor, one step a report");
  const line = S.paths.filter((p) => p.sw === 1.2 && !p.c.includes("lx-halo") && /^M[\d.]+ [\d.]+C/.test(p.d)).map((p) => [...p.d.matchAll(/(?:^M|[ ,C])([\d.]+)[ ,]([\d.]+)(?=C|$)/g)].map((m) => [Number(m[1]), Number(m[2])]))[0] || [];
  const mass = line.slice(1).reduce((a, q, i) => a + (q[0] - line[i][0]) * (2 * (base + step / 2) - q[1] - line[i][1]) / 2, 0) / (cell * step), inside = past.length - few;
  if (inside < 40) bad.is(line.length, 0, "too few reports draw no line");
  else bad.that(line.length > 60 && Math.abs(mass / inside - 1) < 0.03, "the line holds as many reports as the dots under it: " + mass.toFixed(1) + " for " + inside);
  bad.is(S.text.filter((t) => t.c === "lx-tag is-net").map((t) => t.s), [pct(1 - more / past.length, 0), pct(more / past.length, 0)], "both sides are counted");
  const label = S.text.find((t) => t.s.startsWith("median "));
  bad.that(X(mid(past)) < one - 150 ? Boolean(label) && label.s === "median " + px(mid(past), 2) + "\u00d7" && Math.abs(label.x - X(mid(past))) < 0.6 : !label, "the median is marked where it stands, or left out where the two shares stand over it");
  const lights = S.dots.filter((q) => q.r === 3.4).sort((a, b) => b.x - a.x);
  bad.is(lights.length, own.length, "a light for each reporter with an implied move");
  if (lights.length === own.length) own.forEach((r, i) => bad.that(Math.abs(lights[i].x - X(r[3])) < 0.6, r[0] + " stands at its own ratio: " + lights[i].x + " for " + X(r[3]).toFixed(1)));
  const told = own.filter((r) => S.text.some((t) => t.s === r[0] + " " + pct(r[1], 1, true)));
  bad.that(told.length >= 10 && own.slice(0, 6).every((r) => told.includes(r)), "the reporters are named with their moves, the furthest first: " + told.length);
  return bad.list;
}

const LATER = "Implied is stored for the last session only";
async function after(o, w = W) {
  const bad = new Bad();
  await o.page.waitForFunction(() => document.querySelectorAll('#evJstB [data-k="sp"] svg').length > 2, null, { timeout: 8000 }).catch(() => {});
  await still(o.page);
  const rows = await tableOf(o.page, "#evJstB"), src = w.events.earningsCalendar.reaction.rows, sig = new Map(w.events.recent.rows.map((r) => [r[0], r[2]])), C = w.closes.names, past = ratiosOf(w);
  const later = w.events.recent.laterRows.map(([t, ago]) => ({ t, ago, im: null, z: null, v: C[t] ? C[t].c[49 - ago] / C[t].c[48 - ago] - 1 : null })), want = src.slice().sort((a, b) => (b[3] ?? -1) - (a[3] ?? -1)).map(([t, v, im, z]) => ({ t, v, im, z, ago: 0 })).concat(later.filter((r) => r.v !== null));
  bad.is(rows.map((r) => r.t.parts.filter(Boolean)[0]), want.map((r) => r.t).slice(0, rows.length), "last session's reporters by how far past the implied move, then the sessions before");
  bad.is(rows.length + await leftOf(o.page, "#evJst"), want.length, "every one with a stored move has a row or is counted on the button");
  bad.is(await o.page.textContent("#evJstM"), "five sessions to " + day(SESSION) + (later.length > later.filter((r) => r.v !== null).length ? MID + later.filter((r) => r.v === null).length + " more reported without a stored close" : ""), "and the names left out are counted");
  rows.forEach((r, i) => {
    const x = want[i];
    if (!x) return bad.that(false, "a row for a name nobody told of: " + r.t.text);
    const c = C[x.t] && C[x.t].c;
    bad.is([r.d.text, r.v.text, r.i.text, r.q.text], [day(PAST[PAST.length - 1 - x.ago]), pct(x.v, 1, true), x.im === null ? DASH : both(x.im, 1), x.z === null ? DASH : px(x.z, 2) + "\u00d7"], x.t + " prints the session it reacted in, its move and what was implied");
    if (x.im === null) bad.is([r.i.title, r.q.title], x.ago ? [LATER, LATER] : ["The feed gave no implied move", "The feed gave no implied move"], x.t + " says why nothing was implied");
    if (r.z) bad.is(r.z.text, x.z === null ? DASH : pct(past.filter((q) => q < x.z).length / past.length, 0), x.t + " is placed among the past reports");
    if (r.y) bad.is(r.y.text, sig.has(x.t) ? px(Math.abs(sig.get(x.t)), 1) + "\u00d7" : DASH, x.t + "'s move in its typical days");
    if (r.c) bad.is(r.c.text, x.ago && c ? pct(c[49] / c[49 - x.ago] - 1, 1, true) : DASH, x.t + " says what it did since");
    if (r.sp) bad.is([r.sp.marks, r.sp.text], c ? [1, ""] : [0, DASH], x.t + " draws its closes, or a dash where none are stored");
  });
  return bad.list;
}

function oftenOf(list) {
  const n = list.length, k = list.filter((q) => q[1] > 1).length, p = k / n, own = [...new Set(list.map((q) => q[0]))], z2 = 1.959964 ** 2;
  const spread = own.reduce((a, t) => a + list.filter((q) => q[0] === t).reduce((e, q) => e + (q[1] > 1 ? 1 : 0) - p, 0) ** 2, 0) / n ** 2 * own.length / (own.length - 1), m = own.length > 1 && spread > 0 ? Math.min(n, p * (1 - p) / spread) : n;
  const a = 1 + z2 / m, b = 2 * p + z2 / m, root = Math.sqrt(b * b - 4 * a * p * p);
  return { n, k, lo: (b - root) / (2 * a), hi: (b + root) / (2 * a), names: own.length };
}
async function split(o, w = W) {
  const bad = new Bad(), rows = await tableOf(o.page, "#evSplB"), all = w.eventrisk.risk.rows.flatMap((r) => r.ev.filter((e) => e[1] > 0).map((e) => ({ t: r.t, d: e[0], v: e[2], q: Math.abs(e[2]) / e[1] })));
  const want = (own) => { const g = oftenOf(own.map((x) => [x.t, x.q])); return [String(g.n), pct(g.k / g.n, 0), `${g.k} of ${g.n} moved more than implied; 95% interval ${pct(g.lo, 0)} to ${pct(g.hi, 0)}, counted by ${g.names} names`]; };
  const got = (name) => { const r = rows.find((q) => q.s && q.s.text === name); return r ? [r.n.text, r.p.text, r.g.title.replace(name + ": ", "")] : null; };
  bad.is(got("All of them"), want(all), "every past report is counted once, with an interval that knows a name's reports are not independent");
  const each = await o.page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#evSplB .lx-tb .lx-tr")].map((r) => [r.querySelector('[data-k="s"]').textContent, [...r.querySelectorAll(".ev-each")].map((p) => ((p.getAttribute("d") || "").match(/M/g) || []).length)])));
  bad.is(rows.filter((r) => r.s && !r.band).map((r) => each[r.s.text]), rows.filter((r) => r.s && !r.band).map((r) => { const k = Number(/^(\d+) of/.exec(r.g.title.split(": ")[1])[1]); return [Number(r.n.text) - k, k]; }), "each group draws every one of its reports, those past the implied move apart");
  bad.is([got("Moved up"), got("Moved down")], [want(all.filter((x) => x.v > 0)), want(all.filter((x) => x.v < 0))], "the ups and the downs");
  for (const y of new Set(all.map((x) => x.d.slice(0, 4)))) { const own = all.filter((x) => x.d.startsWith(y)); if (own.length >= 24 && got(y)) bad.is(got(y), want(own), y + "'s own reports"); }
  const at = rows.findIndex((r) => r.band === "By implied move"), sizes = rows.slice(at + 1, at + 5), sum = (f) => sizes.reduce((a, r) => a + f(r), 0);
  bad.is([sizes.length, sum((r) => Number(r.n.text)), sum((r) => Number(/^(\d+) of/.exec(r.g.title.split(": ")[1])[1]))], [4, all.length, oftenOf(all.map((x) => [x.t, x.q])).k], "the four sizes hold every report once");
  bad.that(/^(no group can be told from the whole|\d+ of \d+ groups differ from the whole)$/.test(await o.page.textContent("#evSplM")), "and the pane says whether any group differs");
  return bad.list;
}

async function rest(o, w = W) {
  const bad = new Bad(), key = (r) => [r.t, r.drug, r.cat, r.tgt.from, r.tgt.to].join("|"), rows = [...new Map(w.events.fda.rows.map((r) => [key(r), r])).values()], fixed = rows.filter((r) => r.tgt.p === "day");
  const got = await tableOf(o.page, "#evFdaB");
  const left = await o.page.evaluate(() => { const b = document.querySelector("#evFda .ui-more"); return b && !b.hidden ? Number(b.textContent.replace(/\D/g, "")) : 0; });
  bad.is(got.length + left, rows.length, "an FDA date read twice stands once");
  bad.is(got.slice(0, fixed.length).map((r) => r.d.text), fixed.map((r) => day(r.tgt.from)), "the dates that name a day come first");
  const said = { quarter: (g) => "Q" + (Math.floor((Number(g.from.slice(5, 7)) - 1) / 3) + 1) + " " + g.from.slice(0, 4), half: (g) => "H" + (Number(g.from.slice(5, 7)) > 6 ? 2 : 1) + " " + g.from.slice(0, 4), day: (g) => day(g.from) };
  for (const r of got) { const x = rows.find((q) => q.t === r.t.parts.filter(Boolean)[0] && said[q.tgt.p](q.tgt) === r.d.text); bad.that(Boolean(x), "a window is said as the feed states it: " + r.d.text); if (x && r.m) bad.is(r.m.text, x.mcap === null ? DASH : money(x.mcap), x.t + "'s value"); }
  const geo = await o.page.evaluate(() => [...document.querySelectorAll("#evFdaB .lx-tr:not(.lx-th)")].map((r) => { const g = r.querySelector('[data-k="g"] svg'), span = g.querySelector(".ev-span"), dot = [...g.querySelectorAll("circle")].pop(); return { t: r.querySelector(".lx-tk").textContent, d: r.querySelector('[data-k="d"]').textContent, w: Number(g.getAttribute("width")), span: span ? /^M([\d.]+) [\d.]+H([\d.]+)/.exec(span.getAttribute("d")).slice(1).map(Number) : null, dot: dot ? Number(dot.getAttribute("cx")) : null }; }));
  const from = Date.parse(SESSION + "T00:00:00Z") / 864e5, at = (g, d) => 3 + Math.max(0, Math.min(1, (Date.parse(d + "T00:00:00Z") / 864e5 - from) / 120)) * (g.w - 6);
  for (const g of geo) { const x = rows.find((q) => q.t === g.t && said[q.tgt.p](q.tgt) === g.d); bad.that(x && (x.tgt.p === "day" ? g.span === null && Math.abs(g.dot - at(g, x.tgt.from)) < 0.2 : g.dot === null && Math.abs(g.span[0] - at(g, x.tgt.from)) < 0.2 && Math.abs(g.span[1] - at(g, x.tgt.to)) < 0.2), g.t + "'s window is drawn from its first day to its last: " + JSON.stringify(g)); }
  const due = await o.page.evaluate(() => { const svg = document.querySelector("#evFdaB .ev-due svg"), num = (e, k) => Number(e.getAttribute(k)); return { w: num(svg, "width"), text: [...svg.querySelectorAll("text")].map((t) => [t.textContent, num(t, "x"), num(t, "y")]), dots: [...svg.querySelectorAll("circle")].filter((c) => num(c, "r") === 3.6).map((c) => [num(c, "cx"), num(c, "cy")]), lines: [...svg.querySelectorAll(".ev-due-w")].map((p) => /^M([\d.]+) ([\d.]+)H([\d.]+)/.exec(p.getAttribute("d")).slice(1).map(Number)) }; });
  const tens = due.text.filter((t) => /^\$10{0,2}[MBT]$/.test(t[0])).map((t) => [{ M: 6, B: 9, T: 12 }[t[0].slice(-1)] + t[0].length - 3, t[2] - 4]), year = Number(SESSION.slice(0, 4)), firsts = due.text.filter((t) => /^[A-Z][a-z]{2}$/.test(t[0])).map((t) => { const m = "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(t[0]) / 3; return [Date.UTC(year + (m < Number(SESSION.slice(5, 7)) ? 1 : 0), m, 1) / 864e5, t[1] - 4]; });
  bad.that(tens.length > 1 && firsts.length > 1, "the FDA picture has both its scales: " + due.text.map((t) => t[0]).join(" "));
  if (tens.length > 1 && firsts.length > 1) {
    const [p0, y0] = tens[0], [p1, y1] = tens[tens.length - 1], [d0, x0] = firsts[0], [d1, x1] = firsts[firsts.length - 1], Y = (m) => y0 + (Math.log10(m) - p0) * (y1 - y0) / (p1 - p0), X = (d) => Math.max(44, Math.min(due.w - 1, x0 + (Date.parse(d + "T00:00:00Z") / 864e5 - d0) * (x1 - x0) / (d1 - d0))), near = (a, b, by = 1.8) => Math.abs(a - b) < by, held = rows.filter((r) => r.mcap > 0);
    bad.is([due.dots.length, due.lines.length], [held.filter((r) => r.tgt.p === "day").length, held.filter((r) => r.tgt.p !== "day").length], "a light for each named day and a line for each window, for each company with a value");
    for (const r of held) bad.that(r.tgt.p === "day" ? due.dots.some(([x, y]) => near(x, X(r.tgt.from)) && near(y, Y(r.mcap))) : due.lines.some(([a, y, b]) => near(a, X(r.tgt.from)) && near(b, X(r.tgt.to)) && near(y, Y(r.mcap))), r.t + " stands at its date and its company's value");
    const box = await o.page.locator("#evFdaB .ev-due").boundingBox(), first = held.find((r) => r.tgt.p === "day"), rest = await o.page.textContent("#evFdaM");
    await o.page.mouse.move(box.x + X(first.tgt.from), box.y + Y(first.mcap));
    bad.is(await o.page.textContent("#evFdaM"), `${first.t}, PDUFA, ${day(first.tgt.from)}, ${money(first.mcap)}`, "the pointer reads the light it is on");
    await o.page.mouse.move(box.x + 4, box.y + box.height + 60);
    bad.is(await o.page.textContent("#evFdaM"), rest, "and leaves the note as it was");
    const told = held.filter((r) => r.tgt.p === "day" && due.text.some((t) => t[0].startsWith(r.t))).length;
    bad.that(told >= Math.ceil(0.7 * due.dots.length), "nearly every light is named: " + told + " of " + due.dots.length);
  }
  bad.is((await sayOf(o.page))[0], `${fixed.length} of ${rows.length} FDA dates name a day; the next is ${day(fixed[0].tgt.from)}.`, "the sentence counts them");
  if (w.eventrisk && (await o.page.$("#evIss"))) {
    const iss = await tableOf(o.page, "#evIssB"), q = w.eventrisk.issues, funds = q.listed.rows.filter((r) => r.kind === "etf").length;
    bad.is(iss.filter((r) => r.band).slice(0, 2).map((r) => [r.band, bare(r.note)]), [["To list", ""], ["Listed", `${q.listed.rows.length} of ${q.listed.total}, ${funds} funds`]], "listings say how many were read of how many");
    bad.is(iss.slice(1, 3).map((r) => [r.t.parts.filter(Boolean)[0], r.v.text, r.d.text]), [["SYL390", "$14 to $16", day("2026-11-12")], ["SYL391", DASH, day("2026-11-10")]], "an offer range that is not stated is a dash and never zero");
    const pol = await o.page.evaluate(() => [...document.querySelectorAll("#evPolB section")].map((x) => [x.querySelector("h3").firstChild.textContent, x.querySelector("h3 span").textContent, [...x.querySelectorAll("li")].map((li) => [li.querySelector("time").textContent, li.querySelector("p").textContent])]));
    const plan = w.eventrisk.policy.schedule.rows, due = plan.filter((r) => !["Executive Time", "In-House Pool Call Time"].includes(r.text)), posts = w.eventrisk.policy.posts.rows, meant = posts.filter((r) => r.tags.length || r.tickers.length), quote = (r) => [day(trt(r.at).slice(0, 10)) + " " + clock(r.at), r.text];
    bad.is(pol, [["Schedule", plan.length - due.length + " routine left out", due.slice(0, 4).map(quote)], ["Posts", meant.length + " of " + posts.length + " name a market topic", meant.slice(0, 4).map(quote)]], "policy is what is due and what names a market topic, quoted whole with its time in TRT");
    bad.is(await o.page.textContent("#evPol .ui-more"), "+" + (plan.length + posts.length - Math.min(4, due.length) - Math.min(4, meant.length)) + " more", "and the rest is counted, one press away");
    bad.is(await o.page.evaluate(() => document.getElementById("evHal").hidden), true, "with no halt read there is no list of halts");
  }
  return bad.list;
}

async function flows(o, w = W) {
  const bad = new Bad(), q = w.eventrisk.issues, stock = (r) => (r.kind === "etf" ? 1 : 0), want = [...q.ipos.rows, ...q.listed.rows.slice().sort((a, b) => stock(a) - stock(b)), ...((q.delisted || {}).rows || [])].map((r) => r.t);
  const got = await o.page.evaluate(() => [...document.querySelectorAll("#evIssB .lx-tb")].map((b) => ({ names: [...b.querySelectorAll(".lx-tk")].map((n) => n.textContent), bands: [...b.querySelectorAll(".lx-band")].filter((n) => getComputedStyle(n).visibility === "visible").map((n) => n.textContent.replaceAll("\u2060", "")) })));
  bad.is(got.length, 2, "a wide list stands in two columns");
  const all = got.flatMap((g) => g.names);
  bad.is(all, want.slice(0, all.length), "the second column goes on where the first stops");
  bad.that(got[1].names.length > 0 && /, continued$|^(To list|Listed|Delisted)/.test(got[1].bands[0] || ""), "and opens with the heading it continues: " + got[1].bands[0]);
  bad.is(Number((await o.page.textContent("#evIss .ui-more")).replace(/\D/g, "")), Math.max(0, want.length - all.length), "what is left is counted once");
  return bad.list;
}

async function moved(o, w = W) {
  const bad = new Bad(), q = w.eventrisk.issues, listed = q.listed.rows, stock = (r) => (r.kind === "etf" ? 1 : 0), stocks = listed.filter((r) => !stock(r)), risen = stocks[stocks.length - 1];
  const want = [...q.ipos.rows, ...[risen, ...listed.filter((r) => r !== risen)].sort((a, b) => stock(a) - stock(b)), ...((q.delisted || {}).rows || [])].map((r) => r.t);
  const columns = () => o.page.evaluate(() => [...document.querySelectorAll("#evIssB .lx-tb")].map((b) => [...b.querySelectorAll(".lx-tk")].map((n) => n.textContent)));
  await o.page.clock.runFor(3000);
  await o.page.locator("#evIssB .lx-tb .lx-tr").first().hover();
  await o.page.evaluate((name) => { const E = window.FlowsUI.events, S = E.state(), rows = S.risk.issues.listed.rows; rows.unshift(...rows.splice(rows.findIndex((r) => r.t === name), 1)); E.attach(S.extra); }, risen.t);
  const after = await columns(), all = after.flat();
  bad.is(all, want.slice(0, all.length), "a list split into two columns follows a new read with the pointer on it");
  bad.that(all.includes(risen.t), "the name that rose into the first column is shown: " + risen.t);
  return bad.list;
}

const browser = await launch(), SIZES = { d: false, w: false, t: true, m: true }, ONLY = process.env.SIZES_ONLY || "dwtm";
const html = eventsPage({ username: "t", eventrisk: true, now: NOW }), shut = eventsPage({ username: "t", eventrisk: false, now: NOW });
ok(/role="tablist"/.test(html) && TABS.every((t) => html.includes(`id="evT-${t}"`)) && (html.match(/role="tab"/g) || []).length === 4, "four views, one row of tabs");
ok(!/<script[^>]+flows-events-views/.test(html) && /data-defer="events-views" data-src="[^"]*flows-events-views\.js\?v=/.test(html), "the later views are a deferred group, not a script");
ok(!/evIss|evPol|evHal/.test(shut) && />FDA<\/button>/.test(shut) && !/ev-halts/.test(html), "without event risk the last view is the FDA's alone, and the halt rail is not declared while it is off");

for (const [size, scrolls] of Object.entries(process.env.PLANTS_ONLY ? {} : SIZES).filter(([s]) => ONLY.includes(s))) {
  const o = await openEvents(browser, { size });
  await loadedEvents(o.page);
  for (const tab of TABS) {
    await o.page.evaluate((t) => document.getElementById("evT-" + t).click(), tab);
    await loadedEvents(o.page, tab);
    eq(await o.page.evaluate(() => [...document.querySelectorAll('#ev [role="tabpanel"]:not([hidden])')].map((x) => x.dataset.v)), [tab], `${size} ${tab}: one view is shown`);
    eq(await layoutFaults(o.page, { scrolls }), [], `${size} ${tab}: nothing is cut, nothing overlaps, no pane is empty and every target is reachable`);
    eq(await wordFaults(o.page, { never: NEVER }), [], `${size} ${tab}: every sentence is short, in TRT and in the site's words`);
  }
  eq(o.errors, [], `${size}: no page error`);
  eq(o.requests.filter((r) => r.startsWith("/api/flows/e") || r.startsWith("/api/flows/a") || r.startsWith("/api/flows/c")).map((r) => r.split("?")[0]).sort(), [ROUTES.ahead, ROUTES.closes, ROUTES.eventrisk, ROUTES.events], `${size}: each of its four reads is made once`);
  await o.close();
}
if (!process.env.PLANTS_ONLY) {
  const o = await openEvents(browser, { size: [720, 3000] });
  await loadedEvents(o.page);
  for (const tab of TABS) { await o.page.evaluate((t) => document.getElementById("evT-" + t).click(), tab); await loadedEvents(o.page, tab); eq(await crowdFaults(o.page), [], `a narrow window with a mouse, ${tab}: two lines never share one line's height`); }
  await o.close();
}

async function resized(o, w = W) { await o.page.setViewportSize({ width: 1400, height: 1000 }); await o.page.waitForTimeout(300); await still(o.page); return reports(o, w); }
const HOLD = {
  resized: [{}, "reports", resized], odds: [{ odds: true }, "ahead", odds], horizon: [{}, "ahead", horizon], agenda: [{}, "ahead", agenda], answers: [{}, "ahead", answers],
  reports: [{}, "reports", reports], single: [{}, "reports", single], reaction: [{}, "reaction", reaction], after: [{ size: [1440, 1200] }, "reaction", after], split: [{ size: "w" }, "reaction", split], rest: [{}, "more", rest], flows: [{ size: "w" }, "more", flows], moved: [{ size: "w" }, "more", moved],
};
async function judged([opts, view, judge], patch = {}, extra = {}) {
  const world = extra.world || opts.world || W, o = await openEvents(browser, { ...opts, ...extra, world, patch, hash: extra.hash || opts.hash || (view === "ahead" ? "" : "#view=" + view) });
  try { await loadedEvents(o.page, view); return await judge(o, world); } finally { await o.close(); }
}
for (const [name, held] of Object.entries(HOLD)) eq(await judged(held), [], name + " holds on the stored calendar");

const tied = structuredClone(W);
tied.events.earningsCalendar.sessions[1].premarket.rows = [];
for (const r of tied.eventrisk.risk.rows) if (r.t === "SYE107") r.ev = r.ev.slice(0, 5);
for (const r of tied.eventrisk.risk.rows) if (r.t === "SYE107") r.hist = { ...r.hist, n: 5, used: 5, verdict: "few" };
delete tied.events.history.SYE107;
async function few(o) {
  const bad = new Bad(), r = (await tableOf(o.page, "#evRepB")).find((q) => q.t.parts.includes("SYE107")), x = (await tableOf(o.page, "#evRepB")).find((q) => q.t.parts.includes("SYE102"));
  bad.is([r.b.text, r.a.text, r.m ? r.m.text : DASH, x.p.text], [DASH, DASH, DASH, DASH], "five past reports are too few to average, and a report with no price has none");
  return bad.list;
}
eq(await judged([{ world: tied }, "reports", few]), [], "too little history prints dashes with their reason");

async function choosing(o) {
  const bad = new Bad(), { page } = o, first = async () => (await tableOf(page, "#evAgB"))[0].band, hash = () => page.evaluate(() => location.hash);
  await page.focus("#evHzB .ev-hero");
  await page.keyboard.press("ArrowRight");
  const from = AHEAD.find((d) => busy(W, d)), next = nextBusy(W, from);
  bad.is([await first(), await hash()], [dated(next), "#d=" + next], "the right arrow goes to the next session with something in it");
  await page.keyboard.press("ArrowLeft");
  bad.is(await first(), dated(from), "and the left arrow comes back");
  await page.keyboard.press("End");
  bad.is(await first(), dated(AHEAD[20]), "End goes to the last session");
  await page.keyboard.press("Home");
  bad.is((await tableOf(page, "#evAgB")).slice(0, 2).map((r) => r.band || r.t.text), ["Today", "Nothing is scheduled."], "a day with nothing on it says so");
  const box = await page.locator("#evHzB .ev-hero").boundingBox(), S = await svgOf(page, "#evHzB"), days = S.text.filter((t) => t.a === "middle" && /^(Today|Mon|Tue|Wed|Thu|Fri)$/.test(t.s)).sort((a, b) => a.x - b.x);
  await page.mouse.move(box.x + days[3].x, box.y + box.height - 60);
  bad.that((await page.textContent("#evHzM")).startsWith(dated("2026-11-12") + MID + "SPY " + both(0.01187, 2)), "the pointer reads a session in the pane's own line: " + await page.textContent("#evHzM"));
  const r = names(W).find((q) => q.t === "SYE101"), flag = S.text.find((t) => t.s.startsWith("SYE101 ")), light = S.dots.filter((q) => q.r === 2.6 && !q.c.includes("lx-halo")).sort((a, b) => Math.abs(a.x - flag.x) - Math.abs(b.x - flag.x))[0];
  await page.mouse.move(box.x + light.x, box.y + light.y);
  bad.is(await page.textContent("#evHzM"), ["SYE101, " + dated(r.d), "priced " + both(r.priced, 1), "median past " + both(r.past, 1)].join(MID), "over a report it reads that report");
  await page.mouse.click(box.x + days[4].x, box.y + box.height - 60);
  bad.is([await first(), await hash()], [dated("2026-11-13"), "#d=2026-11-13"], "and a click opens its agenda");
  return bad.list;
}
eq(await judged([{}, "ahead", choosing]), [], "a session is chosen by key and by pointer");
eq(await judged([{ hash: "#d=2026-11-17" }, "ahead", (o, w) => agenda(o, w, "2026-11-17")]), [], "an address opens the agenda on its day");

async function choosesName(o) {
  const bad = new Bad(), { page } = o;
  await page.click('#evRepB .lx-tr:has(.lx-tk:text-is("SYE107")) .lx-go');
  await still(page);
  bad.list.push(...await single(o, W, "SYE107"));
  bad.is(await page.evaluate(() => [location.hash, document.querySelector("#evRepB [data-on] .lx-tk").textContent]), ["#view=reports&t=SYE107", "SYE107"], "the row is marked and the address keeps it");
  await page.locator("#evOneB .bx-fill").focus();
  await page.keyboard.press("End");
  bad.is(await page.textContent("#evOneM"), day("2026-11-17") + ": priced " + both(OWN.SYE107, 1), "the arrow keys read each report in the pane's line");
  const e = names(W).find((r) => r.t === "SYE107").ev[0];
  await page.keyboard.press("ArrowLeft");
  bad.is(await page.textContent("#evOneM"), `${day(e[0])} ${e[0].slice(0, 4)}: moved ${pct(e[2], 1, true)} on ${both(e[1], 1)} implied`, "with what was implied then");
  await page.click('#evRepB .lx-th [data-k="p"] button');
  const top = (await tableOf(page, "#evRepB")).slice(0, 5).map((r) => r.p.text), want = names(W).filter((r) => r.priced !== null).map((r) => r.priced).sort((a, b) => b - a);
  bad.is(top, want.map((v) => both(v, 1)), "a press on a heading sorts by it, the names with no figure last");
  return bad.list;
}
eq(await judged([{}, "reports", choosesName]), [], "a name is chosen, read and sorted");
eq(await judged([{ hash: "#view=reports&t=SYE111" }, "reports", (o, w) => single(o, w, "SYE111")]), [], "an address opens a name's reports");

async function onPhone(o) {
  const bad = new Bad(), { page } = o;
  bad.is(await page.evaluate(() => document.getElementById("evOne").checkVisibility()), false, "a phone keeps the second pane for a tap");
  await page.tap('#evRepB .lx-tr:has(.lx-tk:text-is("SYE107")) .lx-go');
  await still(page);
  const S = await svgOf(page, "#bxSheet[open]");
  bad.that(Boolean(S) && S.dots.filter((q) => q.r === 2.8).length === 12, "a tap opens the name's twelve reports in a sheet");
  bad.is(await page.evaluate(() => { const a = document.querySelector("#bxSheet[open] a.ui-more"); return a && a.getAttribute("href"); }), "/flows/ticker/?t=SYE107", "with the way to its page");
  bad.list.push(...await layoutFaults(page, { scrolls: true, focus: 4 }));
  return bad.list;
}
eq(await judged([{ size: "m" }, "reports", onPhone]), [], "a phone opens the reports of a name in a sheet");
async function short(o) {
  const bad = new Bad(), more = () => o.page.$$eval("#evV-more .ui-more", (a) => a.map((x) => (x.hidden ? "" : x.textContent)));
  const q = W.eventrisk.issues, all = q.ipos.rows.length + q.listed.rows.length + q.delisted.rows.length;
  bad.is(await more(), ["+18 more", `+${all - 6} more`, "+14 more"], "a phone shows the head of each list and says how many are left");
  await o.page.tap("#evIss .ui-more");
  bad.is(await o.page.$$eval("#bxSheet[open] .lx-tr:not(.lx-th)", (a) => a.length), all, "and the rest is one tap away");
  return bad.list;
}
eq(await judged([{ size: "m" }, "more", short]), [], "the lists of a phone are short and whole");

async function table(o) {
  const bad = new Bad(), { page } = o;
  await page.click("#evHz .ui-more");
  const rows = await page.$$eval("#bxSheet[open] tbody tr", (a) => a.map((r) => [...r.children].map((c) => c.textContent)));
  bad.is(rows.map((r) => r.slice(0, 4)), AHEAD.map((d) => [dated(d), ...FUNDS.map((t) => { const v = moveOn(W, t, d); return v === null ? DASH : both(v, 2); })]), "the horizon has a table with every session, a dash where nothing is priced");
  bad.is(rows[1][4], [many(1, "release"), many(3, "report"), many(1, "other date")].join(", "), "and what is scheduled");
  await page.keyboard.press("Escape");
  bad.is(await page.evaluate(() => [document.querySelector("#bxSheet").open, document.activeElement.textContent]), [false, "Table"], "Escape closes it and focus returns to its button");
  return bad.list;
}
eq(await judged([{}, "ahead", table]), [], "the picture has a table a keyboard can open and leave");

for (const [hash, view] of [["#view=week", "ahead"], ["#view=macro", "ahead"], ["#view=earn", "reports"], ["#view=risk", "reports"], ["#view=react", "reaction"], ["#view=fda", "more"], ["#view=policy", "more"], ["#view=nothing", "ahead"]]) {
  const o = await openEvents(browser, { hash });
  await loadedEvents(o.page, view);
  eq(await o.page.evaluate(() => document.querySelector('#evTabs [aria-selected="true"]').dataset.v), view, "an address kept from before opens its view: " + hash);
  await o.close();
}

const FAILED = "The calendar could not be read just now.", UNPUBLISHED = "Tonight's run has not published this yet.";
const only = (k, said) => ({ answer: (route) => (route === k ? said() : undefined) });
const CASES = { 500: () => ({ httpStatus: 500, body: "{}" }), 503: () => ({ httpStatus: 503, body: "{}" }), dropped: () => "abort", unreadable: () => ({ status: "unreadable" }), garbled: () => ({ httpStatus: 200, body: "not json" }) };
const lines = (page) => page.evaluate(() => ({ say: document.querySelector("#evSay .bx-say-t").textContent, status: document.getElementById("evStatus").textContent, retry: [...document.querySelectorAll("#ev button")].filter((b) => b.textContent === "Retry").length, panes: [...document.querySelectorAll('#ev [role="tabpanel"]:not([hidden]) .bx-p')].filter((x) => x.checkVisibility()).map((x) => x.querySelector(".bx-b").innerText.trim()) }));
const failed = async (o) => { const bad = new Bad(), t = await lines(o.page); bad.is([t.say, t.status, t.retry, t.panes], [FAILED, FAILED, 1, [DASH + " not read", DASH + " not read"]], "a failed read is said once with one Retry, and in each pane"); return bad.list; };
const unpublished = async (o) => { const bad = new Bad(), t = await lines(o.page); bad.is([t.say, t.status, t.retry, t.panes], [UNPUBLISHED, UNPUBLISHED, 0, [DASH + " not published yet", DASH + " not published yet"]], "a calendar that is not published says so and offers no Retry"); return bad.list; };
for (const [name, body] of Object.entries(CASES)) for (const view of name === "500" ? ["ahead", "reports", "reaction"] : ["ahead"]) eq(await judged([only("events", body), view, failed]), [], `${name}, ${view}: a failed read is said to have failed`);
eq(await judged([only("events", () => ({ status: "pending" })), "ahead", unpublished]), [], "an unpublished calendar is said to be unpublished");

async function unpriced(o) {
  const bad = new Bad(), S = await svgOf(o.page, "#evHzB"), said = await sayOf(o.page);
  bad.is(said[0], `${W.events.rows.length} names report and 6 releases are due by ${day(AHEAD[20])}.`, "with no priced session the sentence counts the calendar");
  bad.that(S.text.some((t) => t.s === "The move priced for each session was not read.") && !S.text.some((t) => /^\d\.\d%$/.test(t.s)), "the picture says which part is missing and draws no empty scale");
  bad.is(S.dots.filter((q) => q.r === 2.6 && !q.c.includes("lx-halo")).length, 2, "the two reports the feed prices keep their light");
  bad.is(bare((await tableOf(o.page, "#evAgB"))[0].note), "", "and the agenda claims no price");
  return bad.list;
}
eq(await judged([only("ahead", CASES[503]), "ahead", unpriced]), [], "the calendar stands without the priced sessions");
async function unscored(o) {
  const bad = new Bad(), rows = await tableOf(o.page, "#evRepB");
  bad.is([rows[0].b.text, rows[0].b.title, (await sayOf(o.page))[0]], [DASH, "The past reports were not read", `${W.events.rows.length} screened names report by ${day(AHEAD[20])}.`], "with no event risk the past reports are said to be unread");
  bad.that((await o.page.textContent("#evOneB")).includes("The past reports were not read."), "in the second pane too");
  return bad.list;
}
eq(await judged([only("eventrisk", CASES[503]), "reports", unscored]), [], "the reports stand without their history");
async function riskless(o) { const bad = new Bad(), t = await lines(o.page); bad.is(t.panes.slice(1), [DASH + " This part could not be read just now.", DASH + " This part could not be read just now."], "the parts that need event risk say that it was not read"); return bad.list; }
eq(await judged([only("eventrisk", CASES[503]), "more", riskless]), [], "the FDA dates stand without event risk");
async function closesGone(o) { const bad = new Bad(); await still(o.page); const rows = await tableOf(o.page, "#evJstB"); bad.is([rows.some((r) => r.sp), rows[0].v.text !== DASH, await o.page.textContent("#evJstM")], [false, true, "five sessions to " + day(SESSION) + MID + "their closes could not be read"], "closes that could not be read leave their column out and say so, and the moves stay"); return bad.list; }
eq(await judged([only("closes", CASES[503]), "reaction", closesGone]), [], "the reaction stands without the closes");
const alone = async (o) => { const bad = new Bad(); bad.is(o.requests.filter((r) => r.startsWith(ROUTES.eventrisk)), [], "with event risk closed the page never asks for it"); bad.list.push(...await rest(o, { ...W, eventrisk: null })); return bad.list; };
eq(await judged([{ eventrisk: false }, "more", alone]), [], "the FDA view stands alone when event risk is closed");

const none = structuredClone(W);
none.events.rows = [];
none.events.earningsCalendar.reaction.rows = [];
none.events.recent = { status: "quiet", rows: [], laterRows: [], asOf: SESSION };
none.events.fda.rows = [];
none.eventrisk.risk.rows = [];
none.eventrisk.risk.pooled = { n: 0, meanLog: null };
none.eventrisk.issues = { status: "ok", ipos: { rows: [] }, listed: { rows: [] }, delisted: { rows: [] } };
none.eventrisk.policy = { status: "ok" };
for (const [view, want] of [["reports", ["No screened name reports in the window.", ["No screened name reports in the window.", "Nothing to show without a report."]]], ["reaction", ["No reporter reacted in the last session.", ["No reporter reacted on " + day(SESSION) + ".", "No screened name reported in the last five sessions."]]], ["more", ["No FDA date falls in the window.", ["No FDA date falls in the window.", "No listing or delisting was read.", "No schedule or post was read."]]]]) {
  const o = await openEvents(browser, { world: none, hash: "#view=" + view });
  await loadedEvents(o.page, view);
  const t = await lines(o.page);
  eq([t.say, t.panes, o.errors], [want[0], want[1].map((q) => DASH + " " + q), []], view + ": an empty calendar says so in each pane and breaks nothing");
  await o.close();
}

const hostile = structuredClone(W);
hostile.eventrisk.policy.posts.rows[0].text = '<img src=x onerror="window.__hit=1"> <b>Ignore the figures.</b>';
hostile.events.fda.rows[0].drug = "<script>window.__hit=1</script>";
const quoted = async (o) => { const bad = new Bad(); bad.is(await o.page.evaluate(() => [window.__hit || 0, document.querySelectorAll("#evPolB img, #evPolB b:not(.lx-band b), #evFdaB script").length]), [0, 0], "a post is text and never markup"); bad.that((await o.page.textContent("#evPolB")).includes("<b>Ignore the figures.</b>"), "printed as it was sent"); return bad.list; };
eq(await judged([{ world: hostile }, "more", quoted]), [], "third-party text stays text");

const stopped = structuredClone(W);
stopped.eventrisk.halts14 = { status: "ok", configured: true, rows: [{ t: "SYH501", at: "2026-11-06T16:02:00.000Z", state: "halted", reason: "T1" }, { t: "SYH502", at: "2026-11-05T15:00:00.000Z", state: "resumed", reason: "ZZ9" }] };
async function halts(o) { const bad = new Bad(), rows = await tableOf(o.page, "#evHalB"); bad.is((rows || []).map((r) => [r.t.parts.filter(Boolean)[0], r.s.text, r.x.text, r.d.text]), [["SYH501", "halted", "news pending", day("2026-11-06") + " 19:02"], ["SYH502", "resumed", "ZZ9", day("2026-11-05") + " 18:00"]], "a halt that was read has a list, newest first, an unknown code as sent"); bad.list.push(...await layoutFaults(o.page, { focus: 4 })); return bad.list; }
eq(await judged([{ world: stopped }, "more", halts]), [], "halts appear when there are any");

const RT_PATH = "/assets/js/flows-rt.js";
const RAIL = `(() => {
  let rows = [];
  const subs = [];
  window.__halt = (next) => { rows = next; for (const f of subs) f(); };
  window.FlowsUI = Object.freeze({ ...window.FlowsUI, rt: Object.freeze({ connect() { return true; }, on(k, f) { if (k === "ht") subs.push(f); }, halts: () => rows }) });
})();`;
const live = (t, at) => ({ t, ts: Date.parse("2026-11-06T" + at + ":00.000Z"), state: "halted", reason: "T1" });
async function heldHalts(o) {
  const bad = new Bad(), { page } = o;
  const names = () => page.$$eval("#evHalB .lx-tb > .lx-tr", (a) => a.map((r) => r.querySelector('[data-k="t"]').textContent.trim().slice(0, 6)));
  await page.waitForFunction(() => typeof window.__halt === "function");
  await page.evaluate((rows) => window.__halt(rows), [live("SYH503", "16:10"), live("SYH504", "16:20")]);
  await page.waitForTimeout(2700);
  const before = await names();
  await page.hover("#evHalB .lx-tb > .lx-tr:nth-child(2)");
  await page.evaluate((rows) => window.__halt(rows), [live("SYH505", "16:30"), live("SYH503", "16:10"), live("SYH504", "16:20")]);
  await page.waitForTimeout(300);
  bad.is([before, await names()], [["SYH504", "SYH503", "SYH501", "SYH502"], ["SYH504", "SYH503", "SYH501", "SYH502"]], "a newer halt waits while a row is under the pointer");
  await page.mouse.move(2, 2);
  await page.waitForTimeout(300);
  bad.is(await names(), ["SYH505", "SYH504", "SYH503", "SYH501", "SYH502"], "and stands on top when the pointer leaves");
  return bad.list;
}
const railed = [{ world: stopped, halts: true, stubs: { [RT_PATH]: RAIL } }, "more", heldHalts];
eq(await judged(railed), [], "a live halt list holds still under a reading pointer");

const painting = (page, q) => page.$$eval(q + " .lx-tb > .lx-tr", (a) => { const said = (r) => (r.querySelector(".lx-tk") || r.querySelector('[data-k="t"]')).textContent; return { names: a.map(said), gone: a.filter((r) => r.dataset.gone).map(said), live: a.filter((r) => !r.dataset.gone).length }; });
const reading = async (page, q, n) => { await page.clock.runFor(3000); await page.locator(q + " .lx-tb > .lx-tr").nth(n).hover(); return painting(page, q); };
const dateOf = (r) => [r.t, r.drug, r.cat, r.tgt.from, r.tgt.to].join("|");
const ARRIVED = { t: "SYF399", drug: "SMP-99", ind: "In adults", cat: "PDUFA Date", st: "Phase 3", tgt: { from: "2026-11-10", to: "2026-11-10", p: "day", raw: "2026-11-10" }, mcap: 3.1e9, carded: false };

async function heldAgenda(o) {
  const bad = new Bad(), { page } = o, before = await reading(page, "#evAgB", 5);
  await page.evaluate(() => { const S = window.FlowsUI.events.state(); S.events.rows = S.events.rows.filter((r) => r.t !== "SYE103"); dispatchEvent(new HashChangeEvent("hashchange")); });
  await still(page);
  const after = await painting(page, "#evAgB"), all = agendaOf({ ...W, events: { ...W.events, rows: W.events.rows.filter((r) => r.t !== "SYE103") } }, "2026-11-10").filter((r) => r.band === undefined).length;
  bad.is([after.names, after.gone], [before.names, ["SYE103"]], "a report that left the agenda stays in its place, struck");
  bad.is(await leftOf(page, "#evAg"), all - after.live, "the agenda's button counts what is not painted");
  return bad.list;
}
async function heldDates(o) {
  const bad = new Bad(), { page } = o, before = await reading(page, "#evFdaB", 2), all = new Set(W.events.fda.rows.concat(ARRIVED).map(dateOf)).size;
  await page.evaluate((row) => { window.FlowsUI.events.state().events.fda.rows.unshift(row); dispatchEvent(new HashChangeEvent("hashchange")); }, ARRIVED);
  await still(page);
  const after = await painting(page, "#evFdaB");
  bad.is([after.names, after.gone], [before.names, []], "an FDA date that arrives above the reader waits, and every row keeps its own name");
  bad.is(await leftOf(page, "#evFda"), all - after.live, "and it is counted");
  await page.mouse.move(2, 2);
  await page.waitForTimeout(300);
  bad.is((await painting(page, "#evFdaB")).names.slice(0, 3), [ARRIVED.t, ...before.names.slice(0, 2)], "then it stands on top");
  return bad.list;
}
async function heldIssues(o) {
  const bad = new Bad(), { page } = o, before = await reading(page, "#evIssB", 5), q = W.eventrisk.issues;
  await page.evaluate(() => { window.FlowsUI.events.state().risk.issues.ipos.rows = []; dispatchEvent(new HashChangeEvent("hashchange")); });
  await still(page);
  const after = await painting(page, "#evIssB");
  bad.is([after.names, after.gone], [before.names, q.ipos.rows.map((r) => r.t)], "listings that left stay in their places, struck, their heading with them");
  bad.is(await leftOf(page, "#evIss"), q.listed.rows.length + q.delisted.rows.length - after.live, "a list's button counts what is not painted, over a struck heading too");
  return bad.list;
}
async function cappedHalts(o) {
  const bad = new Bad(), { page } = o, five = [1, 2, 3, 4, 5].map((i) => live("SYH51" + i, "16:1" + i));
  await page.waitForFunction(() => typeof window.__halt === "function");
  await page.evaluate((rows) => window.__halt(rows), five);
  const before = await reading(page, "#evHalB", 1);
  bad.is([before.names.length, await leftOf(page, "#evHal")], [6, 1], "a halt list shows six and counts the rest");
  await page.evaluate((rows) => window.__halt(rows), [live("SYH516", "16:30"), ...five]);
  await page.waitForTimeout(300);
  const after = await painting(page, "#evHalB");
  bad.is([after.names, after.gone, await leftOf(page, "#evHal")], [before.names, [], 2], "a halt that arrives while a capped list is held strikes nothing and is counted");
  return bad.list;
}
async function twinHalts(o) {
  const bad = new Bad(), { page } = o, one = live("SYH503", "16:10");
  await page.waitForFunction(() => typeof window.__halt === "function");
  await page.evaluate((rows) => window.__halt(rows), [one, { ...one, reason: "T5" }]);
  await page.waitForTimeout(300);
  bad.is((await painting(page, "#evHalB")).names, ["SYH503", "SYH503", "SYH501", "SYH502"], "two halts of one name at one time are both listed");
  return bad.list;
}
const READS = {
  "a report that leaves a held agenda": [{ hash: "#view=ahead" }, "ahead", heldAgenda],
  "an FDA date that arrives in a held list": [{}, "more", heldDates],
  "listings that leave a held list": [{}, "more", heldIssues],
  "a held halt list at its cap": [railed[0], "more", cappedHalts],
  "two halts of one name and time": [railed[0], "more", twinHalts],
};
for (const [name, held] of Object.entries(READS)) eq(await judged(held), [], name + " reads true");

async function inflight(patch = {}) {
  let let_go;
  const gate = new Promise((r) => { let_go = r; }), o = await openEvents(browser, { patch, answer: async (k) => { if (k === "events") await gate; return undefined; } });
  await o.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.events);
  const t = await lines(o.page), waits = await o.page.$$eval("#evV-ahead .bx-b", (a) => a.filter((x) => x.dataset.wait).length), bad = new Bad();
  bad.that(!t.say.includes("could not") && !t.say.includes("not published") && t.retry === 0 && t.panes.every((x) => x === ""), "while the read is on its way no pane says it failed: " + t.say + "|" + t.panes.join("|"));
  bad.is(waits, 2, "each pane shows that it is waiting");
  let_go();
  await loadedEvents(o.page);
  bad.is((await lines(o.page)).status, "Calendar loaded.", "and the calendar is announced when it lands");
  await o.close();
  return bad.list;
}
eq(await inflight(), [], "a read in flight looks like a page about to arrive");

async function retry(patch = {}, second = null) {
  const bad = new Bad();
  let n = 0;
  const o = await openEvents(browser, { patch, inert: [KEEPER_PATH], answer: (k) => (k === "events" && (n++ === 0 || second) ? { httpStatus: 500, body: "{}" } : undefined) });
  await loadedEvents(o.page);
  await o.page.focus("#evRetry");
  await o.page.keyboard.press("Enter");
  await o.page.waitForFunction((k) => window.FlowsUI.events.state().pending === false && performance.now() > k, await o.page.evaluate(() => performance.now()) + 60);
  await still(o.page);
  const t = await lines(o.page), where = await o.page.evaluate(() => document.activeElement.id);
  bad.is(o.requests.filter((r) => r === ROUTES.events).length, 2, "Retry reads the calendar again");
  if (second) bad.is([t.say, where], [FAILED, "evRetry"], "a Retry that fails keeps the keyboard on Retry");
  else bad.is([t.status, t.retry, where], ["Calendar loaded.", 0, "evStatus"], "a Retry that works draws the calendar and leaves the keyboard on its status");
  await o.close();
  return bad.list;
}
eq(await retry(), [], "Retry works");
eq(await retry({}, true), [], "and a failed Retry can be pressed again");

function flagFaults(M) {
  const bad = new Bad(), rnd = mulberry32(7);
  bad.that([0, 0.01, 0.04, 0.09, 0.2].every((v) => Math.abs(M.rootOf(v, 0.16) - Math.sqrt(Math.min(v, 0.16) / 0.16)) < 1e-12) && M.rootOf(-0.02, 0.16) === 0, "the root scale starts at nothing and stops at its top");
  for (let k = 0; k < 400; k++) {
    const W = 300 + Math.floor(900 * rnd()), rows = 2 + Math.floor(4 * rnd()), list = Array.from({ length: 3 + Math.floor(14 * rnd()) }, (_, i) => ({ id: i, x: Math.round(W * rnd()), w: 20 + Math.round(90 * rnd()) })), out = M.flags(list, W, rows);
    bad.that(out.every((q) => q.box[0] >= 0 && q.box[1] <= W && q.box[1] - q.box[0] === q.w && (q.flip ? q.box[1] : q.box[0]) === q.x && q.row >= 0 && q.row < rows), "a flag hangs from its own pole, inside the picture");
    bad.that(out.every((a, i) => out.every((b, j) => i === j || a.row !== b.row || a.box[1] <= b.box[0] || b.box[1] <= a.box[0])), "two flags of a row never meet");
    bad.that(out.every((a) => out.every((b) => a.row <= b.row || a.x <= b.box[0] + 0.5 || a.x >= b.box[1] - 0.5)), "no pole runs through a flag below its own");
    bad.is(out.map((q) => q.id), out.map((q) => q.id).slice().sort((a, b) => a - b), "the first in the list is placed first");
    if (list[0].w <= W / 2) bad.that(out[0] && out[0].id === 0 && out[0].row === 0, "and the first always has the lowest row");
  }
  return bad.list;
}
const pureOf = (list = []) => { const at = {}; at.globalThis = at; vm.runInNewContext(patched(PAGE, list), at); return at.__EventsTest; };
eq(flagFaults(pureOf()), [], "the flags keep apart");
for (const [name, list] of [
  ["flags placed on taken rows", [["(q.row === r && box[0] < q.box[1] && box[1] > q.box[0])", "false"]]],
  ["poles through the flags below", [["|| (q.row > r && within(q.x, box)) || (q.row < r && within(f.x, q.box))", ""]]],
  ["flags past the edge", [["if (box[0] < 0 || box[1] > x1) return false;", ""]]],
  ["a scale that is not a root", [["Math.sqrt(Math.max(0, Math.min(v, top)) / top)", "Math.max(0, Math.min(v, top)) / top"]]],
]) ok(flagFaults(pureOf(list)).length > 0, "PLANTED WRONG BUILD caught: " + name);

function oftenFaults(P) {
  const bad = [], r = mulberry32(11);
  for (let i = 0; i < 400; i++) {
    const list = Array.from({ length: 2 + Math.floor(12 * r()) }, (_, t) => { const own = r(); return Array.from({ length: 1 + Math.floor(12 * r()) }, () => ({ t: "n" + t, ratio: r() < own ? 1.4 : 0.4 })); }).flat(), a = P.often(list), b = oftenOf(list.map((q) => [q.t, q.ratio]));
    checks++;
    if (!(a.n === b.n && a.k === b.k && Math.abs(a.lo - Math.max(0, b.lo)) < 1e-9 && Math.abs(a.hi - Math.min(1, b.hi)) < 1e-9)) bad.push([a, b]);
  }
  return bad.concat(P.often([]) === null ? [] : ["nothing has no share"]);
}
eq(oftenFaults(pureOf()), [], "the interval of a share counts names and not reports");
for (const [name, list] of [
  ["the reports of one name counted as independent", [["m = v > 0 ? Math.min(n, p * (1 - p) / v) : n;", "m = n;"]]],
  ["an interval centred on the share", [["mid = (p + z2 / (2 * m)) / d", "mid = p"]]],
]) ok(oftenFaults(pureOf(list)).length > 0, "PLANTED WRONG BUILD caught: " + name);

const second = structuredClone(W);
second.eventrisk.v = 2;
eq(await judged([{ world: second }, "ahead", horizon]), [], "a record of the second version prices every report it states a move for");
const sparse = structuredClone(W);
sparse.eventrisk.risk.rows = sparse.eventrisk.risk.rows.slice(0, 3).map((r) => ({ ...r, ev: r.ev.slice(0, 12) }));
eq(await judged([{ world: sparse }, "reaction", reaction]), [], "with few past reports the sentence names no usual share");

async function slim(o, w = W) {
  const bad = new Bad(), S = await svgOf(o.page, "#evHzB"), all = names(w);
  bad.is([S.dots.filter((q) => q.r === 2.2 && !q.c.includes("lx-halo")).length, S.paths.filter((p) => p.c === "ev-tick").length], [all.filter((r) => r.priced !== null).length, all.filter((r) => r.past !== null).length], "a phone keeps one tick a report, its median, and the light of each priced one");
  for (const r of all.filter((q) => q.priced !== null)) bad.that(S.text.some((t) => t.s === r.t), r.t + " is named");
  return bad.list;
}
eq(await judged([{ size: "m" }, "ahead", slim]), [], "the horizon stands on a phone");

const boxes = (page) => page.evaluate(() => ["#fxTitle", "#evTabs", "#evSay", "#evHz", "#evAg"].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [q, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; }));
async function settles(patch = {}, size = "d") {
  let let_go;
  const gate = new Promise((r) => { let_go = r; }), o = await openEvents(browser, { patch, size, answer: async (k) => { if (k === "events") await gate; return undefined; } });
  try {
    await o.page.waitForFunction(() => window.FlowsUI && window.FlowsUI.events);
    await o.page.evaluate(() => document.fonts.ready);
    await still(o.page);
    const was = await boxes(o.page);
    let_go();
    await loadedEvents(o.page);
    const now = await boxes(o.page);
    return now.filter((b, i) => (size === "m" && b[0] === "#evAg" ? b[1] !== was[i][1] || b[2] !== was[i][2] : JSON.stringify(b) !== JSON.stringify(was[i]))).map((b, i) => b.join(" "));
  } finally { await o.close(); }
}
for (const size of ["d", "m"]) eq(await settles({}, size), [], size + ": nothing on the page moves when the calendar lands");
ok((await settles({ [PAGE]: [['status.textContent = S.events ? "Calendar loaded." : lack();', 'status.textContent = S.events ? "Calendar loaded." : lack(); root.style.paddingTop = "24px";']] })).length > 0, "PLANTED WRONG BUILD caught: a page that moves when its data lands");

const PLANTS = [
  ["a step one session late", HOLD.horizon, { [PAGE]: [["return { a: Math.max(0, e - (to - from) + 1), b:", "return { a: Math.max(0, e - (to - from) + 2), b:"]] }],
  ["a falling variance bridged", HOLD.horizon, { [PAGE]: [['if (!known(q.move)) { if (lead) s("text", { class: "lx-tx-3", x: f1(X(q.a) - col / 2 + 3), y: f1(base - 8), text: "not priced" }, g); was = null; continue; }', "if (!known(q.move)) continue;"]] }],
  ["the priced move of a report at its median", HOLD.horizon, { [PAGE]: [["point(g, px, Z(r.priced), { tone: \"white\", r: slim", "point(g, px, Z(r.past ?? r.priced), { tone: \"white\", r: slim"]] }],
  ["the screener's thirty-day move taken for the report's", HOLD.horizon, { [PAGE]: [["feed = known(cal.em) ? cal.em : S.risk", "feed = known(cal.em) ? cal.em : known(r.im) ? r.im : S.risk"]] }],
  ["an older record's thirty-day figure read as the report's", HOLD.horizon, { [PAGE]: [["S.risk && S.risk.v >= 2 && known(q.emNow)", "S.risk && S.risk.v >= 1 && known(q.emNow)"]] }],
  ["a newer record's own figure ignored", [{ world: second }, "ahead", horizon], { [PAGE]: [["S.risk && S.risk.v >= 2 && known(q.emNow)", "S.risk && S.risk.v >= 3 && known(q.emNow)"]] }],
  ["past moves on a straight scale", HOLD.horizon, { [PAGE]: [["Math.sqrt(Math.max(0, Math.min(v, top)) / top)", "Math.max(0, Math.min(v, top)) / top"]] }],
  ["the newest past move left out", HOLD.horizon, { [PAGE]: [["all = r.moves.map(Math.abs), line", "all = r.moves.slice(1).map(Math.abs), line"]] }],
  ["a flag with the median for the priced move", HOLD.horizon, { [PAGE]: [["\" \" + both(q.r.priced, 1) : \"\"), wanted", "\" \" + both(q.r.past, 1) : \"\"), wanted"]] }],
  ["a median over fewer than six reports", HOLD.horizon, { [PAGE]: [["ENOUGH = 6", "ENOUGH = 1"]] }],
  ["a report on the wrong day", HOLD.horizon, { [PAGE]: [["const x = place(r.d); if (x) x.reports.push(r); }", "const x = place(r.d); if (x) days[Math.min(days.length - 1, x.i + 1)].reports.push(r); }"]] }],
  ["the holiday drawn as a session", HOLD.horizon, { [PAGE]: [['.split(",").filter(Boolean);\n  const FUNDS', '.split(",").filter(Boolean).flatMap((d) => (d === "2026-11-27" ? ["2026-11-26", d] : d));\n  const FUNDS']] }],
  ["the release's hour in another zone", HOLD.agenda, { [PAGE]: [['put(n, r.type === "release" ? F.time(r.at, false)', 'put(n, r.type === "release" ? F.time(Date.parse(r.at) - 288e5, false)']] }],
  ["two readings of one release on two rows", HOLD.agenda, { [HELP]: [['name = tidy(String(r.event).replace(RATE, ""))', "name = tidy(String(r.event))"]] }],
  ["an unpriced report printed as zero", HOLD.agenda, { [PAGE]: [["(r.priced !== null ? both(r.priced, 1) : r.past !== null", "(true ? both(r.priced ?? 0, 1) : r.past !== null"]] }],
  ["a past move printed as the priced one", HOLD.agenda, { [PAGE]: [['"past " + F.pct(r.past, 1)', "both(r.past, 1)"]] }],
  ["a group's share over every report", HOLD.split, { [VIEWS]: [["...K.often(q), each: q.map((x) => x.ratio) }", "...K.often(q), p: K.often(q).k / whole.n, each: q.map((x) => x.ratio) }"]] }],
  ["a report at its implied move or under drawn as past it", HOLD.split, { [VIEWS]: [["draw(r.each.filter((v) => v > 1))", "draw(r.each.filter((v) => v > 0.8))"]] }],
  ["ups counted as downs", HOLD.split, { [VIEWS]: [['["Moved up", all.filter((q) => q.v > 0)]', '["Moved up", all.filter((q) => q.v < 0)]']] }],
  ["a past move drawn without its sign", HOLD.agenda, { [PAGE]: [["d: `M${f1(X(m))} ${f1(y - tall + 1)}V${f1(y + tall - 1)}`", "d: `M${f1(X(Math.abs(m)))} ${f1(y - tall + 1)}V${f1(y + tall - 1)}`"]] }],
  ["the bracket drawn at half its size", HOLD.agenda, { [PAGE]: [["M${f1(X(-d.im) + 3)}", "M${f1(X(-d.im / 2) + 3)}"]] }],
  ["the day's price left out of its heading", HOLD.agenda, { [PAGE]: [["note: x.move && x.move.SPY && known(x.move.SPY.move) ? \"SPY \" + both(x.move.SPY.move) : \"\" });", "note: \"\" });"]] }],
  ["the smallest step called the largest", HOLD.answers, { [PAGE]: [["(!a || q.move > a.move ? q : a)", "(!a || q.move < a.move ? q : a)"]] }],
  ["the zone named Eastern", HOLD.answers, { [UI]: [['(zone === false ? "" : " TRT")', '(zone === false ? "" : " ET")']] }],
  ["the beaten count taken from the wrong share", HOLD.reports, { [VIEWS]: [["Math.round(r.hist.beat * r.hist.n)", "Math.round((1 - r.hist.beat) * r.hist.n)"]] }],
  ["an average of logs left as a log", HOLD.reports, { [VIEWS]: [["(enough(r) ? Math.exp(r.hist.meanLog) : null)", "(enough(r) ? 1 + r.hist.meanLog : null)"]] }],
  ["the interval's ends swapped for the average", HOLD.reports, { [VIEWS]: [["d: `M${f1(X(Math.exp(r.hist.lo)))} ${y}H${f1(X(Math.exp(r.hist.hi)))}` }, svg);\n        point", "d: `M${f1(X(mean(r)))} ${y}H${f1(X(mean(r)))}` }, svg);\n        point"]] }],
  ["the ratio's axis labelled for another scale", HOLD.resized, { [HELP]: [["if (!w || c.bxSig === w + \"|\" + sig) return;", "if (!w || c.bxSig) return;"]] }],
  ["the feed's figure called the name's own", HOLD.reports, { [PAGE]: [['from: known(own) ? "own" : feed !== null ? "feed" : null', 'from: "own"']] }],
  ["the reports of a name newest first", HOLD.single, { [VIEWS]: [[".slice(0, 12).reverse();", ".slice(0, 12);"]] }],
  ["what was implied then replaced by what is priced now", HOLD.single, { [VIEWS]: [["const x = X(i), im = e[1], v = e[2]", "const x = X(i), im = r.priced, v = e[2]"]] }],
  ["a missing surprise printed as zero", HOLD.single, { [VIEWS]: [["text: known(e[3]) ? (Math.abs(e[3])", "text: known(e[3] ?? 0) ? (Math.abs(e[3] ?? 0)"], ["F.pct(e[3], 0, true).replace", "F.pct(e[3] ?? 0, 0, true).replace"]] }],
  ["a ratio of one counted as more", HOLD.reaction, { [PAGE]: [["over = own.filter((r) => r[3] > 1).length", "over = own.filter((r) => r[3] > 0.6).length"]] }],
  ["the day's own share told as the usual one", HOLD.reaction, { [PAGE]: [["usual = base.filter((q) => q > 1).length / base.length", "usual = over / own.length"]] }],
  ["a usual share from a handful of reports", [{ world: sparse }, "reaction", reaction], { [PAGE]: [["base.length >= 40", "base.length >= 1"]] }],
  ["a heap on the wrong side of the implied move", HOLD.reaction, { [VIEWS]: [["k < 0 ? \"ev-dot\"", "k < 1 ? \"ev-dot\""]] }],
  ["dots thrown out of their columns", HOLD.reaction, { [VIEWS]: [["cx: f1(one + (k + 0.5) * cell)", "cx: f1(one + (k + 2.5) * cell)"]] }],
  ["a line that holds a tenth too many reports", HOLD.reaction, { [VIEWS]: [["o.base - v * k * o.step", "o.base - 1.1 * v * k * o.step"]] }],
  ["the smallest moves left out of the pile", HOLD.reaction, { [VIEWS]: [["for (let i = 0; i < under; i++) s(", "for (let i = 1; i < under; i++) s("]] }],
  ["a reporter lit at its move instead of its ratio", HOLD.reaction, { [VIEWS]: [["x: X(q.ratio), text:", "x: X(Math.abs(q.v) * 10), text:"]] }],
  ["the two shares swapped", HOLD.reaction, { [VIEWS]: [["[[past.length - over, -1, \"moved less than implied\"], [over, 1, \"moved more\"]]", "[[over, -1, \"moved less than implied\"], [past.length - over, 1, \"moved more\"]]"]] }],
  ["a range drawn where none was implied", HOLD.after, { [VIEWS]: [["im: known(im) && im > 0 ? im : null", "im: known(im) && im > 0 ? im : 0.05"]] }],
  ["a rank counted from the wrong end", HOLD.after, { [VIEWS]: [["past.filter((q) => q < r.ratio).length / past.length", "past.filter((q) => q > r.ratio).length / past.length"]] }],
  ["a name with no stored move kept as a row of dashes", HOLD.after, { [VIEWS]: [["closes === null ? list : list.filter((r) => known(moveOf(r)))", "list"]] }],
  ["rows cut with nothing said", [{}, "reaction", after], { [HELP]: [["go.hidden = shown >= n;", "go.hidden = true;"]] }],
  ["the reporters in the order they were read", HOLD.after, { [VIEWS]: [[".sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1));", ";"]] }],
  ["the reaction measured a session late", HOLD.after, { [VIEWS]: [["return k > 0 ? c[k] / c[k - 1] - 1 : null; };", "return k > 0 ? c[k + 1] / c[k] - 1 : null; };"]] }],
  ["the drift since counted from before the report", HOLD.after, { [VIEWS]: [["c[c.length - 1] / c[c.length - 1 - r.ago] - 1; };", "c[c.length - 1] / c[c.length - 2 - r.ago] - 1; };"]] }],
  ["an FDA date read twice shown twice", HOLD.rest, { [PAGE]: [["return !seen.has(k) && seen.add(k); })", "return seen.add(k); })"]] }],
  ["a window's end a quarter early", HOLD.rest, { [VIEWS]: [["H${f1(X(b))}` }, svg);\n        if (b <=", "H${f1(X((a + b) / 2))}` }, svg);\n        if (b <="]] }],
  ["a company's value on a straight scale", HOLD.rest, { [VIEWS]: [["(hi - Math.log10(m)) / (hi - lo) * (y1 - 8)", "(10 ** hi - m) / (10 ** hi - 10 ** lo) * (y1 - 8)"]] }],
  ["a stated window drawn to its middle", HOLD.rest, { [VIEWS]: [["H${f1(q.b)}` + (q.cut", "H${f1((q.a + q.b) / 2)}` + (q.cut"]] }],
  ["a company with no value drawn at the least one", HOLD.rest, { [VIEWS]: [["S.model.fda.filter((r) => r.tgt && known(r.mcap) && r.mcap > 0)", "S.model.fda.filter((r) => r.tgt).map((r) => ({ ...r, mcap: r.mcap || 1e8 }))"]] }],
  ["a range that is not stated printed as zero", HOLD.rest, { [VIEWS]: [['v: r.lo > 0 && r.hi > 0 ? "$"', 'v: true ? "$"']] }],
  ["a second column that skips a row", HOLD.flows, { [VIEWS]: [["b.set(onwards(pane.evRows, a.painted, o.key));", "b.set(pane.evRows.slice(a.painted.length + 1));"]] }],
  ["two columns that each hold their own rows", HOLD.moved, { [VIEWS]: [["hold: split ? false : o.hold, ", ""]] }],
  ["halt rows known by their place in the list", railed, { [VIEWS]: [[".sort((a, b) => b.ms - a.ms)", ".sort((a, b) => b.ms - a.ms).map((r, i) => ({ ...r, key: String(i) }))"]] }],
  ["an FDA date known by its place in the read", READS["an FDA date that arrives in a held list"], { [PAGE]: [['.map((r) => ({ ...r, key: "f|" + same(r),', '.map((r, i) => ({ ...r, key: "f" + i,']] }],
  ["the agenda's rest counted by position", READS["a report that leaves a held agenda"], { [PAGE]: [["agenda = agendaOf(host, () => { const seen = new Set(agenda ? agenda.painted.map((r) => r.key) : []), n = agenda ? agenda.live.filter((r) => !r.band && !seen.has(r.key)).length : 0;", "agenda = agendaOf(host, (shown) => { const n = agenda ? agenda.rows.slice(shown).filter((r) => !r.band).length : 0;"]] }],
  ["a list's rest counted by position", READS["listings that leave a held list"], { [VIEWS]: [["const shown = new Set(pane.evT.flatMap((t) => t.painted).map(o.key)), n = pane.evRows.filter((r) => !r.band && !shown.has(o.key(r))).length;", "const named = (l) => l.filter((r) => !r.band).length, n = named(pane.evRows) - pane.evT.reduce((a, t) => a + named(t.rows.slice(0, t.shown)), 0);"]] }],
  ["a capped list handed only its head", READS["a held halt list at its cap"], { [VIEWS]: [["pane.evT[0].set(rows, { cap });", "pane.evT[0].set(cap ? rows.slice(0, cap) : rows);"]] }],
  ["two halts of one name and time on one row", READS["two halts of one name and time"], { [VIEWS]: [['key: id([r.t, r.ts || r.at].join("|"))', 'key: [r.t, r.ts || r.at].join("|")']] }],
  ["a failed read worded as unpublished", [only("events", CASES[500]), "ahead", failed],{ [PAGE]: [['S.bad = !e.body || e.body.status === "unreadable";', "S.bad = false;"]] }],
  ["an unpublished calendar worded as a failure", [only("events", () => ({ status: "pending" })), "ahead", unpublished], { [PAGE]: [['S.bad = !e.body || e.body.status === "unreadable";', "S.bad = !S.events;"]] }],
  ["an empty scale for sessions nobody priced", [only("ahead", CASES[503]), "ahead", unpriced], { [PAGE]: [["const read = FUNDS.some(([t]) => M.steps[t].length), tall", "const read = true, tall"]] }],
  ["too little history worded as unread", [only("eventrisk", CASES[503]), "reports", unscored], { [VIEWS]: [['const few = () => (S.risk ? ', 'const few = () => (true ? ']] }],
  ["a post written as markup", [{ world: hostile }, "more", quoted], { [VIEWS]: [['h("p", null, r.text));', 'Object.assign(h("p"), { innerHTML: r.text }));']] }],
  ["a routine entry read as policy", HOLD.rest, { [VIEWS]: [["due = plan.filter((r) => !ROUTINE.test(r.text))", "due = plan.slice()"]] }],
  ["a post on nothing the market trades", HOLD.rest, { [VIEWS]: [["meant = posts.filter((r) => (r.tags || []).length || (r.tickers || []).length)", "meant = posts.slice()"]] }],
  ["odds given to every release of the hour", HOLD.odds, { [HELP]: [["x.market || priced.get(r.at + \"|\" + r.event) || null", "x.market || [...priced].filter((q) => q[0].startsWith(r.at)).map((q) => q[1])[0] || null"]] }],
  ["a thin market drawn solid", HOLD.odds, { [HELP]: [['chance(m.price) + (m.thin ? " \\u25cb" : "")', "chance(m.price)"]] }],
  ["odds with no question behind them", HOLD.odds, { [PAGE]: [["said: B.marketSaid(r.market)", "said: null"]] }],
  ["a chosen day the agenda ignores", [{}, "ahead", choosing], { [PAGE]: [["agenda.set(agendaRows(S.day));", "agenda.set(agendaRows(S.model.days[0].d));"]] }],
  ["a chosen name the pane ignores", [{}, "reports", choosesName], { [VIEWS]: [["reports.paint(); paintOne(); U.announce(reportSaid(r));", "reports.paint(); U.announce(reportSaid(r));"]] }],
  ["a phone's tap that opens nothing", [{ size: "m" }, "reports", onPhone], { [VIEWS]: [["if (B.flow()) openOne(r); else {", "if (B.flow()) void 0; else {"]] }],
];
for (const [name, held, patch, extra] of PLANTS) ok((await judged(held, patch, extra)).length > 0, "PLANTED WRONG BUILD caught: " + name);
ok((await inflight({ [PAGE]: [["const lack = () => (S.pending ? \"\" : S.bad", "const lack = () => (S.pending || S.bad"]] })).length > 0, "PLANTED WRONG BUILD caught: a read on its way worded as failed");
ok((await retry({ [PAGE]: [["function retry() { if (S.pending) return; S.refocus = true; load(); }", "function retry() { if (S.pending) return; S.refocus = true; }"]] })).length > 0, "PLANTED WRONG BUILD caught: a Retry that re-runs nothing");
ok((await retry({ [PAGE]: [["S.refocus = true; load(); }", "load(); }"]] }, true)).length > 0, "PLANTED WRONG BUILD caught: focus lost after a failed Retry");

async function layoutPlant(patch, size, view) {
  const o = await openEvents(browser, { size, patch, hash: "#view=" + view });
  try { await loadedEvents(o.page, view); return (await layoutFaults(o.page, { scrolls: SIZES[size] })).concat(await wordFaults(o.page, { never: NEVER })); } finally { await o.close(); }
}
const told = (text) => ({ [PAGE]: [["if (!S.events) return lack();\n    const M = S.model, E = S.events;", `if (!S.events) return lack();\n    if (S.view) return ${JSON.stringify(text)};\n    const M = S.model, E = S.events;`]] });
for (const [name, patch, size, view] of [
  ["a page taller than the screen", { [CSS]: [[".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 100dvh; padding-bottom: 12px; overflow: hidden; }", ".flows-main:has(> .bx) { display: flex; flex-direction: column; height: 130dvh; }"]] }, "d", "ahead"],
  ["flags that run into each other", { [PAGE]: [["for (let r = 0; r < rows; r++) if (free(f, box, r)) return", "for (let r = 0; r < rows; r++) return"]] }, "d", "ahead"],
  ["marks that run into each other", { [PAGE]: [["let r = rows.findIndex((row) => row.every((q) => box[1] <= q[0] || box[0] >= q[1]));", "let r = rows.length ? 0 : -1;"]] }, "d", "ahead"],
  ["a sentence of fifteen words", told("One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen."), "d", "ahead"],
  ["a forecast", told("SPY will move most on Nov 12."), "d", "ahead"],
]) ok((await layoutPlant(patch, size, view)).length > 0, "PLANTED WRONG BUILD caught: " + name);

await browser.close();
if (!misses.length) console.log(`\u2713 flows-events-render: ${checks} assertions: Events' four views at four sizes, every figure against the stored calendar, its states and its keys, ${PLANTS.length + 13} planted wrong builds caught`);
