import assert from "node:assert/strict";
import fs from "node:fs";
import { buildField, readField } from "../shared/flows-field-layout.js";
import { DAY, NIGHT, afterBell, fieldWorld, landed } from "./lib/field-world.mjs";
import { bootModules } from "./lib/ui-boot.mjs";
import { applyTransforms } from "./truth/mutants.mjs";

const CALLED = { "Communication Services": "Communications", "Consumer Cyclical": "Cyclicals", "Consumer Defensive": "Defensives", "Basic Materials": "Materials", "Financial Services": "Financials", Healthcare: "Health care", "Real Estate": "Real estate" };
const FILES = ["flows-field-model.js", "flows-field-read.js", "flows-field-ink.js"], MINUS = "\u2212", KERNEL = bootModules(["flows-ui.js"]).window.FlowsUI;
const SOURCE = Object.fromEntries(FILES.map((f) => [f, fs.readFileSync(new URL("../assets/js/" + f, import.meta.url), "utf8")]));
const boot = (patches = {}) => { const window = { FlowsUI: KERNEL }; for (const f of FILES) new Function("window", patches[f] ? applyTransforms(SOURCE[f], patches[f], f) : SOURCE[f])(window); return window.FlowsUI; };
const WORLD = fieldWorld({ n: 420, seed: 5 }), SAME = landed(WORLD), LATE = afterBell(WORLD.alerts), PAYLOAD = buildField({ relations: WORLD.relations, universe: WORLD.universe }), PLACED = buildField({ relations: SAME.relations, universe: SAME.universe });
const PAYLOAD_PAIRS = (() => { const L = readField(PAYLOAD); return PAYLOAD.t.map((_, i) => L.pairs.filter(([a, b]) => a === i || b === i).map(([a, b, r]) => [a === i ? b : a, r]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 5).map((q) => q[0])); })();
const near = (a, b, e = 1e-7) => (Number.isNaN(a) && Number.isNaN(b)) || a === b || Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const zero = Date.parse(DAY + "T00:00:00Z"), minuteOf = (iso) => (Date.parse(iso) + 3 * 3600e3 - zero) / 60e3, words = (t) => String(t).split(/\s+/).filter(Boolean).length;
const median = (v) => { const s = v.slice().sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const tick = (m) => String(Math.floor((m % 1440) / 60)).padStart(2, "0") + ":" + String(Math.floor(m % 60)).padStart(2, "0");
const whole = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
const sign = (v, dp) => (Math.round(Math.abs(v) * 10 ** dp) === 0 ? "" : v > 0 ? "+" : MINUS) + Math.abs(v).toFixed(dp);
const LINES = { move: [1, 3], flow: [0.1, 0.5], vol: [50, 100], premium: [20, 60], dealers: [0.03, 0.1], reports: [21, 0] };

function truth(world, field, lens, minute) {
  const U = world.universe, at = new Map(U.t.map((t, i) => [t, i])), cell = (k, t) => { const j = at.get(t), v = j === undefined ? null : U.cols[k][j]; return v === null || v === undefined ? NaN : v / U.units[k][1]; };
  const ST = world.strips, fx = (t, k) => { const v = ST.rows[t] ? ST.rows[t][ST.fields.indexOf(k)] : null; return v === null || v === undefined ? NaN : v; }, later = ST.session > U.sessionDate, SE = world.series;
  const swift = lens === "move" || lens === "flow", k = minute === null ? -1 : SE.t.reduce((a, t, q) => (Math.floor(minuteOf(t)) <= minute ? q : a), -1), days = (chg, t) => (cell("sig", t) > 0 ? Math.log(1 + chg) / cell("sig", t) : NaN);
  return field.t.map((t) => {
    const on = world.roster.includes(t), close = { move: days(cell("chg", t), t), flow: cell("tilt", t) };
    if (!swift) return { now: lens === "vol" ? cell("ivp", t) : lens === "premium" ? cell("vrp", t) * 100 : lens === "dealers" ? cell("gexAdv", t) : cell("ed", t) - (later ? 1 : 0) >= 0 ? cell("ed", t) - (later ? 1 : 0) : NaN, old: NaN, px: later && on ? fx(t, "px") : cell("px", t) };
    if (minute !== null) {
      const prev = fx(t, "px") / (1 + fx(t, "chg")), px = on && k >= 0 ? SE.base[t] + SE.cols.px[t][k] * 0.01 : NaN;
      return { now: lens === "move" ? days(px / prev - 1, t) : on && k >= 0 ? Math.max(-1, Math.min(1, SE.cols.net[t][k] * 1000 / (fx(t, "cp") + fx(t, "pp")))) : NaN, old: later ? close[lens] : NaN, px };
    }
    if (!later) return { now: close[lens], old: NaN, px: cell("px", t) };
    return on ? { now: lens === "move" ? days(fx(t, "chg"), t) : fx(t, "net") / (fx(t, "cp") + fx(t, "pp")), old: close[lens], px: fx(t, "px") } : { now: NaN, old: close[lens], px: cell("px", t) };
  });
}

const worth = (world, t) => { const U = world.universe, v = U.cols.mcap[U.t.indexOf(t)]; return v === null || v === undefined ? 0 : v; };

function setting(UI, world, payload, alerts = world.alerts) {
  const M = UI.fieldModel, f = M.decode(payload), cols = M.columns(f, world.universe), m = M.measures(cols, M.liveRows(f, world.strips)), w = M.windowsOf(f, alerts);
  return { f, m, w, s: M.sessionOf(m.day, w, world.series, alerts.readAt, 390, m.same) };
}

function inspect(UI) {
  const M = UI.fieldModel, Q = UI.fieldRead, faults = [];
  let count = 0;
  const say = (c, m) => { count++; if (!c) faults.push(m); };
  const attempt = (name, fn) => { try { fn(); } catch (error) { faults.push(name + " threw " + (error && error.message)); } };
  const A = setting(UI, WORLD, PAYLOAD), B = setting(UI, SAME, PLACED), MOMENTS = [null, 1055, 1075.6, 1237.25, 1380];

  attempt("one reading", () => {
    for (const [name, world, X] of [["live", WORLD, A], ["same night", SAME, B]]) for (const lens of M.LENSES) for (const minute of MOMENTS) {
      const R = Q.reading(X.f, X.m, lens, X.s, minute), want = truth(world, X.f, lens.id, minute), at = name + " " + lens.id + " at " + minute, f = X.f;
      say(want.every((w, i) => near(R.values[i], w.now) && R.state[i] === (Number.isNaN(w.now) ? (Number.isNaN(w.old) ? 0 : 1) : 2) && (R.state[i] !== 1 || near(R.past[i], w.old))), "one reading: " + at + ": every figure is of the session shown or set apart");
      const sums = (own) => { const v = own.map((i) => want[i].now).filter((x) => !Number.isNaN(x)); return { v: median(v), read: v.length, of: own.length, ok: v.length >= 5 || (v.length > 0 && v.length * 2 >= own.length) }; };
      const same = (got, own) => { const w = sums(own); return got.read === w.read && got.of === w.of && got.ok === w.ok && (w.v === null ? got.v === null : near(got.v, w.v)); };
      say(R.sectors.every((g, k) => same(g, f.t.map((_, i) => i).filter((i) => f.sec[i] === k))), "one reading: " + at + ": a sector's figure is of the names read, five or half of them");
      say(R.groups.every((g, k) => same(g, f.groups[k].m)), "one reading: " + at + ": and so is a group's");
      say(Q.standing(R, 999).every((g) => { const lead = f.groups[g.k].m.filter((i) => !Number.isNaN(want[i].now)).sort((i, j) => worth(world, f.t[j]) - worth(world, f.t[i]) || i - j).slice(0, 2).map((i) => f.t[i]); return Q.pack(R, g).startsWith(lead.join(", ") + " and peers") && Q.leads(R, g).join() === lead.join(); }), "one reading: " + at + ": a group is named by names that were read");
      const v = want.map((w) => w.now).filter((x) => !Number.isNaN(x)), band = lens.id === "flow" && minute === null ? 0.05 : 0, signed = !["vol", "reports"].includes(lens.id);
      say(R.count.read === v.length && R.count.held === want.filter((w) => Number.isNaN(w.now) && !Number.isNaN(w.old)).length && R.count.read + R.count.held + R.count.none === f.n && (!signed || (R.count.up === v.filter((x) => x > band).length && R.count.dn === v.filter((x) => x < -band).length && R.count.near === v.filter((x) => Math.abs(x) <= band).length)), "one reading: " + at + ": the counts are of the names read: " + JSON.stringify(R.count));
      say(R.key === (lens.id === "flow" && minute !== null ? "Net so far, share of the day's premium" : lens.key) && R.unit === (lens.id === "flow" && minute !== null ? "of the day's premium, net so far" : lens.unit), "one reading: " + at + ": a net so far is said to be a share of the whole day's premium: " + R.key + " / " + R.unit);
      say(R.today === (["move", "flow"].includes(lens.id) && (name === "live" || minute !== null)), "one reading: " + at + ": and it says whether it is about a session in progress");
    }
  });

  attempt("the last frame", () => {
    for (const [name, X] of [["live", A], ["same night", B]]) for (const id of ["move", "flow"]) {
      const lens = M.lensOf(id), end = Q.reading(X.f, X.m, lens, X.s, X.s.end), rest = Q.reading(X.f, X.m, lens, X.s, null);
      say(JSON.stringify([Array.from(end.values), Array.from(end.state), end.count, end.sectors, end.groups, end.hub]) === JSON.stringify([Array.from(rest.values), Array.from(rest.state), rest.count, rest.sectors, rest.groups, rest.hub]) && end.rep === null, "the last frame: " + name + " " + id + ": the end of the replay is the resting view");
      const last = M.replayAt(X.f, X.m, X.s, X.s.stop), step = X.f.t.reduce((a, _, i) => (X.m.on[i] && rest.state[i] === 2 ? Math.max(a, Math.abs(last[id][i] - rest.values[i])) : a), 0), funds = M.HUB_FUNDS.every((t) => near(last.hub[t].chg, rest.hub[t].chg, 1e-4) || Math.abs(last.hub[t].chg - rest.hub[t].chg) < 2e-5);
      say(step < 0.02 && funds, "the last frame: " + name + " " + id + ": and the frame before it differs by the rounding of the stored read alone: " + step);
    }
    const early = Q.reading(B.f, B.m, M.lensOf("move"), B.s, 1100), roster = new Set(SAME.roster), rest = Q.reading(B.f, B.m, M.lensOf("move"), B.s, null);
    say(B.f.t.every((t, i) => roster.has(t) || (Number.isNaN(early.values[i]) && early.state[i] === 0 && Number.isNaN(early.px[i]))) && rest.count.read > SAME.roster.length * 2, "the last frame: a name without a reading during the session has none until the close");
  });

  attempt("the session's end", () => {
    const w = M.windowsOf(A.f, LATE), s = M.sessionOf(DAY, w, WORLD.series, LATE.readAt), over = M.sessionOf(DAY, w, WORLD.series, LATE.readAt, 390, true), kept = w.rows.length, last = Math.max(...LATE.rows.map((r) => minuteOf(r.spanStart)));
    say(last > 1440 && kept > 100 && near(s.stop, last) && M.tally(s, s.end).n === kept && M.tally(over, over.end).n === kept, "the session's end: the bar ends at the last window, and its counter holds every window kept: " + [s.stop, M.tally(s, s.end).n, kept]);
    say(s.bins.length === Math.ceil((last - 1050) / 5) && s.bins.reduce((a, b) => a + b.n, 0) === kept && s.bins[77].n === w.rows.filter((r) => r.m >= 1435 && r.m < 1440).length, "the session's end: each window stands in its own five minutes, after the bell too");
    say(A.s.stop === 1440 && A.s.end === Math.floor(minuteOf(WORLD.alerts.readAt)) && M.tally(A.s, A.s.end).n === A.w.rows.length, "the session's end: with none after the bell the bar runs to the close and the day so far to its last read: " + [A.s.stop, A.s.end]);
    say(B.s.end === 1440, "the session's end: once the night is stored the whole day is behind");
  });

  attempt("headlines", () => {
    for (const [name, world, X] of [["live", WORLD, A], ["same night", SAME, B]]) for (const lens of M.LENSES) for (const minute of MOMENTS) {
      const f = X.f, R = Q.reading(f, X.m, lens, X.s, minute), [a, b] = Q.headline(R, null, 21), want = truth(world, f, lens.id, minute), at = name + " " + lens.id + " at " + minute, own = want.map((w, i) => ({ i, v: w.now })).filter((x) => !Number.isNaN(x.v)), up = own.filter((x) => x.v > 0).length, dn = own.filter((x) => x.v < 0).length;
      say(words(a) <= 14 && words(b) <= 14 && /\.$/.test(a) && (b === "" || /\.$/.test(b)), "headlines: " + at + ": no sentence past fourteen words: " + a + " | " + b);
      if (!own.length) { say(/^No price had been read by \d\d:\d\d\.$/.test(a) && b === "", "headlines: " + at + ": with nothing read it says so: " + a); continue; }
      const by = minute !== null && ["move", "flow"].includes(lens.id) ? "By " + tick(Math.max(...world.series.t.map((t) => Math.floor(minuteOf(t))).filter((q) => q <= minute))) + ", " : "", live = ["move", "flow"].includes(lens.id) && (name === "live" || minute !== null);
      const first = {
        move: by + whole(up) + " of " + whole(own.length) + (live ? " names read" + (up === 1 ? " is" : " are") + " up." : " names closed up."),
        flow: minute === null ? own.filter((x) => x.v > 0.05).length + " lean bullish, " + own.filter((x) => x.v < -0.05).length + " bearish, " + own.filter((x) => Math.abs(x.v) <= 0.05).length + " near zero." : by + up + " of " + own.length + " names are net bullish, " + dn + " net bearish.",
        vol: "Half the names sit at or below percentile " + Math.round(median(own.map((x) => x.v))) + ".",
        premium: "Implied is below realised in " + whole(dn) + " of " + whole(own.length) + " names.",
        dealers: "Dealers are short gamma in " + whole(dn) + " of " + whole(own.length) + " names, on the feed's convention.",
        reports: whole(own.filter((x) => x.v <= 21).length) + " names report within 21 sessions.",
      }[lens.id];
      say(a === first, "headlines: " + at + ": the count is its own: " + a + " | " + first);
      const [line] = LINES[lens.id], judged = f.groups.map((g, k) => { const m = g.m.filter((i) => !Number.isNaN(want[i].now)); return { k, m, of: g.m.length, v: median(m.map((i) => want[i].now)) }; }).filter((g) => g.m.length >= 3 && (g.m.length >= 5 || g.m.length * 2 >= g.of)), far = judged.filter((g) => (lens.id === "vol" ? g.v : Math.abs(g.v)) >= line).sort((p, q) => Math.abs(q.v) - Math.abs(p.v) || q.m.length - p.m.length || p.k - q.k)[0], lit = own.filter((x) => (lens.id === "vol" ? x.v : Math.abs(x.v)) >= line).length;
      if (lens.id === "reports") { const low = Math.min(...own.map((x) => x.v)), ties = own.filter((x) => x.v === low), when = low === 1 ? "in one session." : low === 0 ? "this session." : "in " + low + " sessions."; say(b.endsWith(when) && (ties.length > 2 ? b.startsWith(ties.length + " names are next") : ties.every((x) => b.includes(f.t[x.i]))), "headlines: " + at + ": the next to report, ties told: " + b); continue; }
      say(Q.standing(R, 99).length === judged.filter((g) => (lens.id === "vol" ? g.v : Math.abs(g.v)) >= line).length, "headlines: " + at + ": a group stands out only past the line a light must pass: " + Q.standing(R, 99).map((g) => g.v.toFixed(3)));
      if (!far) {
        const some = judged.length + " groups" + (live ? " read" : ""), top = own.slice().sort((p, q) => Math.abs(q.v) - Math.abs(p.v) || worth(world, f.t[q.i]) - worth(world, f.t[p.i]))[0], none = { move: lit === 0 ? "No name passed a typical day." : lit === 1 ? f.t[top.i] + " alone passed a typical day: " + sign(top.v, 1) + "." : lit + " passed a typical day; " + f.t[top.i] + " went furthest, " + sign(top.v, 1) + ".", flow: minute === null ? "Of " + some + ", none leans a tenth to one side." : (lit || "None") + (lit > 1 ? " have" : " has") + " reached a tenth of the day's premium.", dealers: "Of " + some + ", none stands past 3% of volume.", vol: "Of " + some + ", none stands in the upper half of its year.", premium: "Of " + some + ", none stands 20 points apart." }[lens.id];
        say(b === none, "headlines: " + at + ": where no group passes the line none is named, and it says of how many, or which name went furthest: " + b + " | " + none);
        say(Q.furthest(R) === (lens.id === "move" && lit ? top.i : -1), "headlines: " + at + ": the name the sentence gives is the one the map must name: " + Q.furthest(R));
        continue;
      }
      const lead = far.m.slice().sort((i, j) => worth(world, f.t[j]) - worth(world, f.t[i]) || i - j).slice(0, 2).map((i) => f.t[i]), said = { move: sign(far.v, 1) + " typical days", flow: sign(far.v * 100, 0) + "%" + (minute === null ? "" : " of the day's premium"), vol: "at " + Math.round(far.v), premium: sign(far.v, 0) + " points", dealers: sign(far.v * 100, 1) + "%" }[lens.id];
      say(b.startsWith(lead.join(", ") + " and peers") && b.includes(said) && (far.m.length < far.of ? b.includes(far.m.length + " of " + far.of + " read") : !/read/.test(b)) && lead.every((t) => !Number.isNaN(want[f.at.get(t)].now)), "headlines: " + at + ": the group furthest out, named by names that were read: " + b + " | " + lead + " " + said + " " + far.m.length + "/" + far.of);
    }
  });

  attempt("reports without a time", () => {
    const f = A.f, plain = A.m.reports, low = Math.min(...plain.filter((v) => !Number.isNaN(v))), firsts = f.t.filter((_, i) => plain[i] === low), at = new Map(WORLD.universe.t.map((t, i) => [t, i])), told = (own, ed) => {
      const uni = { ...WORLD.universe, edUnstated: Object.fromEntries(own.map((t) => [t, 3])), cols: { ...WORLD.universe.cols, ed: ed || WORLD.universe.cols.ed } }, m = M.measures(M.columns(f, uni), M.liveRows(f, WORLD.strips));
      return Q.headline(Q.reading(f, m, M.lensOf("reports"), A.s, null), null, 21)[1];
    }, soon = (rows) => WORLD.universe.cols.ed.map((v, j) => (rows.includes(WORLD.universe.t[j]) ? 2 : v === null ? null : Math.max(v, 9))), [p, q, r] = [...f.t].sort((x, y) => worth(WORLD, y) - worth(WORLD, x));
    say(low === 0 && firsts.length > 0 && !/later|after/.test(told([])), "reports without a time: with every time stated nothing is hedged: " + told([]));
    say(told([q], soon([p, q])) === p + " is next, in one session; " + q + " then or a session later.", "reports without a time: a report whose time is not stated is not told as a day: " + told([q], soon([p, q])));
    say(told([p, q, r], soon([p, q, r])) === "3 names are next, in one session or the one after." && told([p], soon([p])) === p + " is next, in one session or the one after.", "reports without a time: and where none is stated the sentence holds both days: " + told([p], soon([p])));
    say(/ or the one after\.$/.test(told([], WORLD.universe.cols.ed.map((v) => (v === null ? null : Math.max(v, 9))))), "reports without a time: past the days the night can tell, neither can the page: " + told([], WORLD.universe.cols.ed.map((v) => (v === null ? null : Math.max(v, 9)))) + " " + at.size);
  });

  attempt("the largest before any clamp", () => {
    const f = A.f, lens = M.lensOf("premium"), m = { ...A.m, premium: A.m.premium.slice() }, two = f.groups.map((g, k) => ({ k, m: g.m })).filter((g) => g.m.length >= 3).slice(0, 2);
    for (const i of f.groups.flatMap((g) => g.m)) m.premium[i] = 0;
    for (const i of two[0].m) m.premium[i] = -70;
    for (const i of two[1].m) m.premium[i] = -190;
    const top = Q.standing(Q.reading(f, m, lens, null, null), 2);
    say(top[0].k === two[1].k && top[0].v === -190 && top[1].k === two[0].k, "the largest before any clamp: two groups past the scale's end are still ranked by their figures: " + top.map((g) => g.v));
    const six = [5, 6, 7, 8, 40, 41].map((v) => v), odd = M.ranked(six);
    say(odd(5) === 0 && odd(41) === 5 / 6 && odd(6.5) === 2 / 6 && M.ranked([3, 3, 3])(3) === 0, "the largest before any clamp: above so many names means strictly above, never all of them");
  });

  attempt("filters", () => {
    for (const [id, filter, want, test] of [["move", [0, 0.2], "at or below " + MINUS + "1.8", (v) => v <= -1.8 + 1e-9], ["move", [0.8, 1], "at or above +1.8", (v) => v >= 1.8 - 1e-9], ["move", [0.4, 0.6], "from " + MINUS + "0.6 to +0.6", (v) => Math.abs(v) <= 0.6 + 1e-9], ["vol", [0.9, 1], "at or above 90", (v) => v >= 90 - 1e-9], ["reports", [0.8, 1], "within 13 sessions", (v) => v <= 63 * 0.2 + 1e-9], ["reports", [0, 0.2], "50 sessions away or more", (v) => v >= 63 * 0.8 - 1e-9]]) {
      const lens = M.lensOf(id), R = Q.reading(A.f, A.m, lens, A.s, null), [a, b] = Q.headline(R, filter, 21), rows = truth(WORLD, A.f, id, null), own = rows.filter((w) => !Number.isNaN(w.now) && test(w.now)).length, old = rows.filter((w) => Number.isNaN(w.now) && !Number.isNaN(w.old) && test(w.old)).length, read = rows.filter((w) => !Number.isNaN(w.now)).length;
      say(a.startsWith(own + " of " + read + " names") && a.includes(want) && (!R.today || !old || b === old + " more stood there on Dec 18."), "filters: " + id + " " + filter + " says what it holds, and what is older apart: " + a + " " + b + " | " + own + " " + old + " " + want);
    }
    for (const lens of M.LENSES) for (const filter of [[0, 0.3], [0.35, 0.6], [0.7, 1]]) {
      const R = Q.reading(A.f, A.m, lens, A.s, 1237.25), [a] = Q.headline(R, filter, 21), swift = lens.id === "move" || lens.id === "flow";
      say(words(a) <= 14 && /^By /.test(a) === swift && / of the day's premium\.$/.test(a) === (lens.id === "flow"), "filters: " + lens.id + " " + filter + " in a replay: only a figure of that minute is given the minute, and a net so far its base: " + a);
    }
    const seen = new Set();
    for (let from = 30; from <= 96; from += 3) {
      const [, b] = Q.headline(Q.reading(A.f, A.m, M.lensOf("vol"), A.s, null), [from / 100, 1], 21), rows = truth(WORLD, A.f, "vol", null), by = A.f.sectors.map((name, k) => [CALLED[name] || name, rows.filter((w, i) => A.f.sec[i] === k && w.now >= from - 1e-9).length]).sort((x, y) => y[1] - x[1]), all = by.reduce((a, q) => a + q[1], 0);
      seen.add(by[0][0]);
      say(b === (all > 1 && by[0][1] > by[1][1] ? by[0][0] + (by[0][0].endsWith("s") ? " hold" : " holds") + " the most, " + by[0][1] + "." : ""), "filters: from " + from + " up, the sector that holds the most is called by the word the map uses: " + b + " | " + by[0]);
    }
    say([...seen].some((name) => !A.f.sectors.includes(name)), "filters: the trial meets a sector whose word the map uses is its own: " + [...seen]);
  });

  attempt("stamps", () => {
    const lens = M.lensOf("move"), R = Q.reading(A.f, A.m, lens, A.s, null), verdict = (state) => ({ stateAt: () => state }), live = Q.stamp(R, A.m, verdict("live"), 0), old = ["fresh", "closed", "stale"].map((s) => Q.stamp(R, A.m, verdict(s), 0));
    const at = tick(minuteOf(WORLD.strips.fresh.readAt)) + " TRT", held = truth(WORLD, A.f, "move", null).filter((x) => !Number.isNaN(x.now)).length;
    say(live.text === held + " names live, " + at && live.kind === "live", "stamps: live is said by the read's own verdict: " + live.text);
    say(old.every((o) => o.text === held + " names read at " + at + ", Dec 21" && !/live/.test(o.text)) && !/live/.test(Q.stamp(R, A.m, null, 0).text), "stamps: and a read past its time is a read with its time and day: " + old[0].text);
    say(Q.stamp(Q.reading(A.f, A.m, M.lensOf("vol"), A.s, null), A.m, verdict("live"), 0).text.endsWith("names, close of Dec 18") && Q.stamp(Q.reading(B.f, B.m, lens, B.s, null), B.m, verdict("live"), 0).text.endsWith("names, close of Dec 21"), "stamps: a nightly figure carries its night");
    const past = (iso) => Q.stamp(R, { ...A.m, readAt: iso }, verdict("closed"), 0, 1440).text;
    say(past(DAY + "T20:59:30Z") === held + " names read at 23:59 TRT, Dec 21" && [DAY + "T21:00:20Z", DAY + "T21:36:00Z"].every((iso) => past(iso) === held + " names read after the close of Dec 21"), "stamps: a read past midnight in Istanbul is one after the session's close, never a time of the day before: " + past(DAY + "T21:36:00Z"));
    const night = Q.stamp(R, { ...A.m, readAt: DAY + "T21:16:00Z" }, verdict("live"), 0, 1440);
    say(night.text === held + " names live, 00:16 TRT" && night.kind === "live", "stamps: a read that is live after the bell is live: " + night.text);
    for (const l of M.LENSES) for (const minute of [null, 1170]) {
      const text = Q.stamp(Q.reading(A.f, A.m, l, A.s, minute), A.m, verdict("live"), 0).text, swift = l.id === "move" || l.id === "flow";
      say(swift ? /^Replay/.test(text) === (minute !== null) : text.endsWith(l.id === "reports" ? " names, counted from Dec 21" : " names, close of Dec 18"), "stamps: a figure of the night keeps its night in a replay, and sessions are counted from today: " + l.id + " at " + minute + ": " + text);
    }
    const rep = Q.reading(A.f, A.m, lens, A.s, 1170), read = Math.max(...WORLD.series.t.map((t) => Math.floor(minuteOf(t))).filter((m) => m <= 1170));
    say(rep.at === read && Q.stamp(rep, A.m, null, 0).text === "Replay of Dec 21, read at " + tick(read) + " TRT", "stamps: a replayed minute carries the day and the time of its read: " + Q.stamp(rep, A.m, null, 0).text);
    const hole = { ...WORLD.series, t: WORLD.series.t.filter((_, k) => k < 6 || k > 9), cols: { ...WORLD.series.cols, px: Object.fromEntries(Object.entries(WORLD.series.cols.px).map(([t, c]) => [t, c.filter((_, k) => k < 6 || k > 9)])), net: Object.fromEntries(Object.entries(WORLD.series.cols.net).map(([t, c]) => [t, c.filter((_, k) => k < 6 || k > 9)])) } }, s = M.sessionOf(DAY, A.w, hole, WORLD.alerts.readAt), sixth = Math.floor(minuteOf(hole.t[5])), soon = Q.reading(A.f, A.m, lens, s, sixth + 19), late = Q.reading(A.f, A.m, lens, s, sixth + 21);
    say(!soon.late && late.late && Q.stamp(late, A.m, null, 0).text === "Replay of Dec 21, no read since " + tick(sixth) + " TRT", "stamps: past twenty minutes without a read it says so: " + Q.stamp(late, A.m, null, 0).text);
  });

  attempt("windows in words", () => {
    const total = "$" + (A.w.rows.reduce((a, r) => a + r.p, 0) / 1e6).toFixed(1) + "M", n = A.w.rows.length, at = 1170, some = A.w.rows.filter((r) => r.m <= at);
    say(Q.windowsSaid(A.s, A.w, null) === total + " in the " + n + " largest of " + WORLD.alerts.seen + " flagged windows", "windows in words: the kept are said to be the largest of those seen: " + Q.windowsSaid(A.s, A.w, null));
    say(Q.windowsSaid(A.s, A.w, at) === "$" + (some.reduce((a, r) => a + r.p, 0) / 1e6).toFixed(1) + "M by " + tick(at) + ", in " + some.length + " of the day's " + n + " largest windows", "windows in words: and a minute says how many of them had come: " + Q.windowsSaid(A.s, A.w, at));
    say(Q.windowsSaid(A.s, A.w, null, true) === total + " in the " + n + " largest of " + WORLD.alerts.seen + " windows" && Q.windowsSaid(A.s, A.w, at, true).endsWith("M in " + some.length + " of the " + n + " largest windows"), "windows in words: the phone says the same in one line: " + Q.windowsSaid(A.s, A.w, null, true) + " | " + Q.windowsSaid(A.s, A.w, at, true));
    for (const m of [null, 1170, 1300]) {
      const own = A.w.rows.filter((r) => m === null || r.m <= m), raw = new Map(WORLD.alerts.rows.map((r) => [r.oc + "|" + r.spanStart, r])), side = own.reduce((o, r) => { const q = raw.get(r.key), ask = q.askPrem || 0, bid = q.bidPrem || 0; return { up: o.up + (q.cp === "C" ? ask : bid), dn: o.dn + (q.cp === "C" ? bid : ask), all: o.all + q.prem }; }, { up: 0, dn: 0, all: 0 }), lean = Math.round(100 * side.up / (side.up + side.dn)) + "% bullish", base = ", of the " + Math.round(100 * (side.up + side.dn) / side.all) + "% with a side";
      say(Q.leanSaid(A.s, m) === lean + " by convention" + base && Q.leanSaid(A.s, m, true) === lean + base, "windows in words: a lean says of how much: " + Q.leanSaid(A.s, m) + " | " + lean + base);
    }
    const all = M.windowsOf(A.f, { ...WORLD.alerts, rows: WORLD.alerts.rows.slice(0, 40), seen: 40, shed: 0 }), s = M.sessionOf(DAY, all, WORLD.series, WORLD.alerts.readAt);
    say(Q.windowsSaid(s, all, null).endsWith("in the " + all.rows.length + " flagged windows") && Q.windowsSaid(s, all, 1050) === "No flagged window by 17:30" && Q.windowsSaid(null, all, null) === "", "windows in words: a whole record is not called the largest of anything: " + Q.windowsSaid(s, all, null));
  });

  attempt("one colour a side", () => {
    const S = { ink: { l2: "plain", upInk: "up", downInk: "down", coolInk: "cool", warmInk: "warm" } }, far = { move: 1.2, flow: 0.3, premium: 31, dealers: 0.05 }, want = { move: ["up", "down"], flow: ["up", "down"], premium: ["cool", "warm"], dealers: ["cool", "warm"] };
    for (const [id, v] of Object.entries(far)) { const lens = M.lensOf(id), got = [UI.fieldInk.toneInk(S, lens, v), UI.fieldInk.toneInk(S, lens, -v)]; say(got.join() === want[id].join() && UI.fieldInk.toneInk(S, lens, 0) === "plain", "one colour a side: a figure in " + id + " has the colour of its lights: " + got); }
  });

  attempt("faults", () => {
    const own = (o) => Q.troubles(o).map((t) => t.id + (t.retry ? "!" : "")).join(" ");
    say(own({ windows: 5 }) === "" && own({ live: "failed", windows: 5 }) === "live!" && own({ map: "failed", windows: 5 }) === "map!" && own({ placed: "sector", windows: 5 }) === "sector" && own({ mapDay: NIGHT, night: DAY, windows: 5 }) === "days" && own({ windows: 0 }) === "windows", "faults: each says its own line, with a retry where one helps");
    const lost = ["SYZ999", "SPY", "SPX"].map((t) => Q.troubles({ want: t, hub: ["SPY"], windows: 5 }));
    say(lost.every((l) => l.length === 1 && !l[0].retry && words(l[0].text) <= 14) && lost.map((l) => l[0].text).join("|") === "SYZ999 has no light on this map.|SPY is read with the market, in the middle.|SPX has no light; its windows flare in the middle." && lost.map((l) => l[0].open).join() === "SYZ999,SPY,SPX", "faults: an address for a name without a light says so, and where the name can be read: " + JSON.stringify(lost));
    say(Q.troubles({ map: "failed", live: "failed", placed: "sector", mapDay: NIGHT, night: DAY, windows: 0 }).every((t) => words(t.text) <= 14 && /\.$/.test(t.text)), "faults: in plain sentences");
  });

  attempt("the furthest on either side", () => {
    const f = A.f, lens = M.lensOf("move"), calm = f.groups.flatMap((g) => g.m), at = (way) => { const move = A.m.now.move.map((v, i) => (calm.includes(i) ? 0 : v * way)); return Q.reading(f, { ...A.m, now: { ...A.m.now, move } }, lens, null, null); }, seen = [1, -1].map(at), most = Array.from(seen[0].values, (v, i) => [Math.abs(v), i]).filter(([v]) => !Number.isNaN(v)).sort((a, b) => b[0] - a[0])[0][1];
    say(seen.every((R) => Q.furthest(R) === most) && seen[0].values[most] === -seen[1].values[most] && seen.map((R) => Q.headline(R, null, 21)[1]).every((b, k) => b.endsWith(f.t[most] + " went furthest, " + sign(seen[k].values[most], 1) + ".")), "the furthest on either side: the same name whichever way it went: " + seen.map((R) => Q.headline(R, null, 21)[1]));
  });

  attempt("partners now", () => {
    const f = A.f, heard = { few: 0, some: 0, all: 0, none: 0 };
    for (const id of ["move", "flow", "premium", "reports"]) for (const minute of [null, 1170]) {
      const lens = M.lensOf(id), R = Q.reading(f, A.m, lens, A.s, minute), want = truth(WORLD, f, id, minute), bad = [];
      for (let i = 0; i < f.n; i++) {
        const own = PAYLOAD_PAIRS[i], at = own.filter((j) => !Number.isNaN(want[j].now)), v = median(at.map((j) => want[j].now)), said = Q.kinSaid(R, i), enough = at.length * 2 >= own.length;
        const should = own.length < 2 ? "" : !at.length ? "None of its partners has a figure now." : !enough ? at.length + " of its " + own.length + " partners " + (at.length === 1 ? "is" : "are") + " read, too few for a median." : "Its partners' median is " + lens.say(v) + (at.length < own.length ? ", " + at.length + " of " + own.length + " read." : ".");
        heard[own.length < 2 || !at.length ? "none" : !enough ? "few" : at.length < own.length ? "some" : "all"]++;
        if (said !== should || words(said) > 14) bad.push(f.t[i] + ": " + said + " | " + should);
      }
      say(bad.length === 0, "partners now: " + id + " at " + minute + ": the median of the partners that have a figure, half of them at least, and how many: " + bad.slice(0, 2));
    }
    say(Object.values(heard).every((n) => n > 5), "partners now: the trial meets every case: " + JSON.stringify(heard));
  });

  attempt("what grey is", () => {
    const live = Q.reading(A.f, A.m, M.lensOf("move"), A.s, null), night = Q.reading(B.f, B.m, M.lensOf("move"), B.s, null), old = truth(WORLD, A.f, "move", null).filter((w) => Number.isNaN(w.now) && !Number.isNaN(w.old)).length;
    say(Q.restSaid(live, true) === whole(old) + " in grey, of Dec 18" && Q.restSaid(live, false) === whole(A.f.n - live.count.read) + " others dim" && Q.restSaid(night, true) === "" && Q.restSaid(night, false) === "", "what grey is: a list says how many of its figures are older, and of which day: " + Q.restSaid(live, true));
  });

  attempt("which read", () => {
    const at = (iso, status = "ok") => ({ status, fresh: { readAt: iso } }), a = at("2026-12-21T16:00:00Z"), b = at("2026-12-21T16:05:00Z");
    say(Q.newest(a, b) === b && Q.newest(b, a) === b && Q.newest(null, a) === a && Q.newest(a, null) === a && Q.newest(at("2026-12-21T17:00:00Z", "pending"), a) === a, "which read: the newer one stands, streamed or polled");
    for (const gap of [250, 500, 900, 1000, 5000]) {
      let now = 0, runs = 0;
      const due = [], later = (fn, wait) => due.push({ at: now + wait, fn }), poke = Q.pace(() => { runs++; }, 900, later);
      for (now = 0; now < 60000; now += 10) { for (const d of due.splice(0)) if (d.at <= now) d.fn(); else due.push(d); if (now % gap === 0) poke(); }
      say(runs >= Math.min(60000 / gap, 60000 / 1200) - 2 && runs <= 60000 / 900 + 1, "which read: a frame every " + gap + " ms is drawn at least every second: " + runs + " in a minute");
    }
  });

  attempt("company", () => {
    const f = A.f, spot = f.wide;
    let bad = 0;
    for (let i = 0; i < f.n; i += 5) {
      const own = f.partners[i].map(([j]) => j), near12 = f.t.map((_, j) => j).filter((j) => j !== i).sort((p, q) => Math.hypot(spot.x[p] - spot.x[i], spot.y[p] - spot.y[i]) - Math.hypot(spot.x[q] - spot.x[i], spot.y[q] - spot.y[i]) || p - q).slice(0, 12), by = own.filter((j) => near12.includes(j)).length, said = Q.company(f, spot, i);
      if (!(own.length === 0 ? /^No name/.test(said) : by === 0 ? /not stand|None of/.test(said) : said.startsWith(by + " of its " + own.length + " "))) bad++;
    }
    say(bad === 0, "company: a name says how many of its partners stand near it: " + bad);
    const hub = Q.hubSaid(Q.reading(f, A.m, M.lensOf("move"), A.s, null), false);
    say(hub.map((x) => x.t).join() === "SPY,QQQ,IWM" && hub.every((x) => near(x.v, WORLD.strips.rows[x.t][2])), "company: the market's own change is from the last close");
  });

  return { faults, count };
}

const right = inspect(boot());
assert.deepEqual(right.faults, [], "WHAT THE FIELD SAYS passes every check of this file");
let checks = right.count;
const ok = (c, m) => { assert.ok(c, m); checks++; }, [MODEL, READ, INK] = FILES;

const wrong = [
  ["yesterday's figures in a sector's median", { [READ]: [["const at = own.filter((i) => state[i] === READ), v = M.middle(at.map((i) => values[i]));", "const at = own.filter((i) => state[i] !== NONE), v = M.middle(at.map((i) => (state[i] === READ ? values[i] : past[i])));"]] }, /sector's figure/],
  ["yesterday's figures drawn as today's", { [READ]: [["if (real(v)) { values[i] = v; state[i] = READ; } else if (real(p)) { past[i] = p; state[i] = HELD; }", "if (real(v)) { values[i] = v; state[i] = READ; } else if (real(p)) { values[i] = p; state[i] = READ; }"]] }, /set apart/],
  ["the close shown from the first minute", { [READ]: [["const on = m.on[i] === 1, own = rep ? (on ? rep : null)", "const on = m.on[i] === 1, own = rep ? (on ? rep : m.past)"]] }, /set apart|until the close/],
  ["a group from three names of fifteen", { [READ]: [["read > 0 && (read >= ENOUGH || read * 2 >= of)", "read >= 3"]] }, /five or half|and so is/],
  ["a group named by names that were not read", { [READ]: [["g.at.slice().sort(", "R.field.groups[g.k].m.slice().sort("]] }, /named by names that were read/],
  ["the furthest judged after the clamp", { [READ]: [["(M.signedKind(lens) ? Math.abs(b.v) - Math.abs(a.v) :", "(M.signedKind(lens) ? Math.abs(M.strengthOf(lens, b.v)) - Math.abs(M.strengthOf(lens, a.v)) :"]] }, /past the scale's end|furthest out/],
  ["a group named by the size of its dots", { [READ]: [["g.at.slice().sort((a, b) => (R.cap[b] || 0) - (R.cap[a] || 0) || a - b)", "g.at.slice().sort((a, b) => R.field.r[b] - R.field.r[a] || a - b)"]] }, /so is|standing|named|largest|one reading/],
  ["how many were read left out", { [READ]: [['(g.read < g.of ? F.int(g.read) + " of " + F.int(g.of) + (brief ? "" : " read") : "")', '""']] }, /named by names that were read/],
  ["the bar ending at the close", { [MODEL]: [["stop = Math.max(close, window)", "stop = close"]] }, /holds every window kept/],
  ["changes counted from the first read", { [MODEL]: [["from = lastClose(m.now.px[i], m.now.chg[i])", "from = s && s.base[t]"]] }, /set apart|rounding/],
  ["the market counted from the first read", { [MODEL]: [["from = own ? lastClose(own.px, own.chg) : NaN", "from = own && s ? s.base[t] : NaN"]] }, /rounding/],
  ["live said of a read of any age", { [READ]: [["if (state === \"live\") return {", "if (state !== null) return {"]] }, /past its time/],
  ["a percentile that counts the name itself", { [MODEL]: [["if (s[mid] < v) lo = mid + 1;", "if (s[mid] <= v) lo = mid + 1;"]] }, /strictly above/],
  ["a sector called by two names", { [READ]: [["M.sectorName(per[0].name) + (", "per[0].name + ("]] }, /the word the map uses/],
  ["a filter's clamped end printed as a bound", { [READ]: [["low = filter[0] <= 0.0005", "low = false"]] }, /says what it holds/],
  ["older names counted in a filter", { [READ]: [["if (R.state[i] === READ && inside(lens, filter, values[i])) {", "if (inside(lens, filter, R.state[i] === READ ? values[i] : R.past[i])) {"]] }, /says what it holds/],
  ["the kept windows called the session's", { [READ]: [['(seen !== null ? " largest of " + F.int(seen) + (brief ? " windows" : " flagged windows") : cut ? " largest flagged windows" : " flagged windows")', '" flagged windows"']] }, /largest of those seen/],
  ["a refresh that waits for silence", { [READ]: [["return () => { if (due) return; due = true; later(() => { due = false; run(); }, ms); };", "let turn = 0; return () => { const own = ++turn; later(() => { if (own === turn) run(); }, ms); };"]] }, /drawn at least every second/],
  ["the streamed read kept after the rail falls", { [READ]: [["readOf(streamed) > readOf(polled) ? streamed : polled", "true ? streamed : polled"]] }, /newer one stands/],
  ["an old read replayed as a fresh one", { [READ]: [["minute - at > GAP_MIN", "false"]] }, /past twenty minutes/],
  ["the replay's minute given as the read's", { [READ]: [['"read at " + F.tick(R.at)', '"read at " + F.tick(R.minute)']] }, /time of its read/],
  ["near zero counted on a side", { [MODEL]: [["line: 0.1, flat: 0.005, near: 0.05,", "line: 0.1, flat: 0.005, near: 0,"]] }, /count is its own|counts are/],
  ["a figure in the other side's colour", { [INK]: [["v > 0 ? S.ink.coolInk : S.ink.warmInk", "(v > 0) === (lens.kind === \"gamma\") ? S.ink.coolInk : S.ink.warmInk"]] }, /colour of its lights/],
  ["a read after midnight dated a day early", { [READ]: [["return rung(m, close) ? {", "return false ? {"]] }, /never a time of the day before/],
  ["a live read after the bell called the close", { [READ]: [["if (state === \"live\") return", "if (state === \"live\" && !rung(m, close)) return"]] }, /live after the bell is live/],
  ["a stamp that counts more names than the sentence", { [READ]: [["return { text: names(R.count.read) + \" live, \"", "return { text: names(m.liveN + 1) + \" live, \""]] }, /own verdict/],
  ["ties to report dropped", { [READ]: [["if (v === first) next.push(i);", "if (v === first && !next.length) next.push(i);"]] }, /ties told/],
  ["partners said to be near that are not", { [READ]: [["near = new Set(M.nearestTo(spot, i, k))", "near = new Set(own)"]] }, /stand near it/],
  ["a night's figure replayed as a read", { [READ]: [["if (R.rep && R.live) return {", "if (R.rep) return {"]] }, /keeps its night/],
  ["a night's count given the replay's minute", { [READ]: [["by = R.rep && R.live ? \"By \"", "by = R.rep ? \"By \""]] }, /given the minute/],
  ["a morning's net called near zero", { [READ]: [["(rep ? 0 : lens.near)", "lens.near"]] }, /counts are|count is its own/],
  ["a net so far called the share of its own premium", { [READ]: [["words = rep && lens.far ? lens.far : lens", "words = lens"]] }, /share of the whole day's premium|its base/],
  ["sessions counted from today under last night's date", { [READ]: [["if (R.lens.id === \"reports\") return {", "if (false) return {"]] }, /counted from today/],
  ["a report without a time told as a day", { [READ]: [["next.filter((i) => !R.open[i])", "next.slice()"], ["next.filter((i) => R.open[i])", "[]"]] }, /not told as a day/],
  ["a group inside the line called the furthest", { [READ]: [["listed(R).filter((g) => past(R, g.v))", "listed(R)"]] }, /past the line a light must pass/],
  ["a lean without its base", { [READ]: [["(sided > 0.995 ?", "(true ?"]] }, /of how much/],
  ["an address for a name off the map left unanswered", { [READ]: [["if (o.want) out.push", "if (o.wants) out.push"]] }, /without a light says so/],
  ["the market's own funds called missing", { [READ]: [["(o.hub || []).includes(o.want) ?", "o.want === null ?"]] }, /without a light says so/],
  ["an index said to be read that is not", { [READ]: [["(o.hub || []).includes(o.want) ?", "M.HUB_NAMES.includes(o.want) ?"]] }, /without a light says so/],
  ["the furthest name by its sign", { [READ]: [["Math.abs(v) - Math.abs(R.values[a]) ||", "v - R.values[a] ||"]] }, /whichever way it went/],
  ["a name given and not asked of the map", { [READ]: [["!R.values.some((v) => past(R, v)) ? -1 : utmost(R)", "true ? -1 : utmost(R)"]] }, /whichever way it went/],
  ["a median from two partners of five", { [READ]: [["own.length > 1 && at.length * 2 >= own.length", "own.length > 1 && at.length > 0"]] }, /half of them at least/],
  ["partners' older figures in tonight's median", { [READ]: [["at = own.filter((j) => R.state[j] === READ);\n    return { of", "at = own.filter((j) => R.state[j] !== NONE);\n    return { of"], ["M.middle(at.map((j) => R.values[j])) : null", "M.middle(at.map((j) => (R.state[j] === READ ? R.values[j] : R.past[j]))) : null"]] }, /partners that have a figure/],
  ["the largest windows called the day's on a phone", { [READ]: [['(cut ? " largest windows" : " flagged windows"); }', '(brief ? " windows" : cut ? " largest windows" : " flagged windows"); }']] }, /phone says the same/],
  ["a replay without its day", { [READ]: [['"Replay of " + F.day(R.rep.day || m.day || "") + ", "', '"Replay, "']] }, /the day and the time of its read/],
  ["a list that never says what its grey is", { [READ]: [['asList ? (held ?', 'asList ? (false ?']] }, /what grey is/],
  ["the end of the replay a view of its own", { [READ]: [["minute < session.end ? M.replayAt", "minute <= session.end ? M.replayAt"]] }, /resting view/],
];
for (const [name, patches, expect] of wrong) {
  const { faults } = inspect(boot(patches));
  ok(faults.length > 0 && faults.some((x) => expect.test(x)), "PLANTED: " + name + " is caught: " + (faults[0] || "nothing"));
}
console.log("  " + wrong.length + " planted wrong builds of what the page says, each caught");
console.log("\u2713 flows-field-read: " + checks + " assertions passed");
