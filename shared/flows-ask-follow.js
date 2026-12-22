import { MEASURES, VOL_MEASURES, capital, count, dayOf, fin, money, moveOver, ofYear, pct, placesOf, points, price, said, shortDay, strikeOf } from "./flows-ask-kit.js";
import { formatFixed } from "./flows-display-round.js";
import { addSessions } from "./flows-calendar.js";
import { boundaries, clock } from "./flows-time.js";
import { share } from "./flows-ask-chance.js";
import { releaseSaid } from "./flows-ask-calendar.js";
import { past } from "./flows-ask-clock.js";

export const FOLLOW = Object.freeze({ most: 14, words: 16, step: 6, heard: 50, month: 30 });

const TOKEN = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b|\b\d\d:\d\d TRT|(?<![A-Z\d.])[\u2212+\u00b1<>]*\$?\d(?:[\d,]*\d)?(?:\.\d+)?(?:%|[KMBT]\b|\u00d7)?/g;
const tokensOf = (text) => (String(text).match(TOKEN) || []).map((x) => x.replace(/^[\u2212+\u00b1]/, "")), wordsIn = (text) => text.trim().split(/\s+/).length;
const absent = (x) => x === null || x === undefined || x === "" || (typeof x === "number" && !Number.isFinite(x));
const { abs } = Math, none = Object.freeze({});
const plain = (text) => text.replace("<", "under ").replace(">", "over ");
const near = (a, b, show = pct) => (show(a) === show(b) || (b === 0 && /</.test(show(a))) ? 0 : a > b ? 1 : -1), pick = (c, up, down, same) => (c > 0 ? up : c < 0 ? down : same);
const pc2 = (v) => pct(v, 2), signed = (v, dp = 2) => pct(v, dp, true), pts = (v) => plain(points(abs(v))), two = (v) => formatFixed(v, { dp: 2 }), score = (v) => said("num", v, { dp: 0, signed: true }), cash = (v) => "$" + formatFixed(abs(v), { dp: 0, group: true });
const away = (k, px) => k / px - 1, beside = (d, it = " the price") => (abs(d) < 5e-4 ? "level with" + (it || " it") : pct(abs(d)) + (d > 0 ? " above" : " below") + it), within = (v) => pct(Math.ceil(abs(v) * 1e3 - 1e-9) / 1e3);
const typical = (chg, sig) => (sig > 0 && chg > -1 ? Math.log(1 + chg) / sig : null), sized = (z) => { const t = formatFixed(abs(z), { dp: 1 }); return [t[0] === "<" ? 0.05 : Number(t), plain(t)]; }, plusDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const figureOf = (v, k) => { const f = (v.figures || []).find((x) => x.k === k); return f ? fin(f.value) : null; }, ofYearSaid = (own) => (own <= 0 || own >= 100 ? "at " : "") + ofYear(own);
const optionOf = (k, cp, exp) => "the " + strikeOf(k) + (cp === "C" ? " call" : " put") + " for " + shortDay(exp), unsure = (r) => (r.sure ? "" : ", not confirmed"), nextSaid = (r) => "; the next" + (r.sure ? " is " + shortDay(r.d) + "." : ", " + shortDay(r.d) + ", is not confirmed.");
const gapOf = (gap) => (abs(gap) < 5e-4 ? "level with" : pts(gap) + " points " + (gap > 0 ? "over" : "under")) + " realised";
const pairOf = (A, key) => { const r = A.first.names.length === 2 ? A.first.rows.find((x) => x.key === key) : null; return [0, 1].map((i) => ({ t: A.first.names[i], v: r ? fin(r.v[i]) : null })); };
const both = (p) => ({ a: p[0].v, b: p[1].v }), down = (p) => p.slice().sort((x, y) => y.v - x.v);
const MAJOR = [/fomc|fed (?:funds|rate|interest)|rate decision/i, /\bcpi\b|consumer price/i, /payroll|unemployment rate/i, /\bpce\b/i, /\bgdp\b/i];

function read({ lead = [], views = [], facts = [], now = null }) {
  const first = views[0], put = placesOf(facts), t = first.t || null, day = dayOf(first.session), told = new Set(tokensOf(lead.join(" "))), names = new Set(lead.join(" ").match(/[A-Z][A-Z0-9.]*[A-Z0-9]|[A-Z]/g)), of = (kind, own = t) => views.find((v) => v.kind === kind && (own === null || v.t === own)) || none;
  const N = of("name"), base = N.base || N.session || null, quoted = first.right ? dayOf(first.base) || day : null, same = (v) => (dayOf(v.session) === day ? v : none);
  return {
    first, t, day, views, of, same, N, base, led: names.has(((first.rows || [])[0] || [])[0]), V: of("vol"), S: same(of("smile")), F: of("flagged"), T: same(of("tide", null)), C: same(of("sectors", null)), stored: first.base || first.session, px: N.session === day || N.live ? N.px : null,
    v: (k) => { const x = put.get(t + "." + k); return x ? fin(x.v) : null; }, said: (k) => { const x = put.get(t + "." + k); return x ? x.said : null; },
    was: (d) => past(d, now) !== null, on: (d) => { const at = "On " + shortDay(d) + " "; return d && d !== day && !lead[0].startsWith(at) ? at : ""; }, its: (d) => (d && d !== day ? shortDay(d) + "'s " : "its "), here: N.session !== day && N.live ? " now" : "", since: !quoted || N.session === quoted ? "" : !N.session ? null : N.live ? " now" : " on " + shortDay(N.session),
    fresh: (v, show = pct) => (fin(v) !== null && !told.has(tokensOf(show(v))[0]) ? v : null), told: (text) => { const own = tokensOf(text); return own.length > 0 && own.every((x) => told.has(x)); },
  };
}

const on = (x, words, lift = null) => (Object.values(x).some(absent) ? null : { uses: Object.keys(x), say: words(x), lift: lift ? lift(x) : 0 });

const SAY = {
  "vol.now": ({ V, fresh }) => on({ iv: V.iv, now: fresh((V.now || none).v), at: V.nowOn }, ({ iv, now, at }) => {
    const c = near(now, iv), when = (/TRT$/.test(at) ? " at " : " on ") + at;
    return "Implied volatility has " + (c ? pick(c, "gone up", "come down") + " since: " + pct(now) + when + ", " + pts(now - iv) + " points " + pick(c, "higher.", "lower.") : "not moved since: " + pct(now) + " again" + when + ".");
  }, ({ iv, now }) => (abs(now - iv) >= 0.02 ? 12 : -30)),
  "vol.past": ({ V }) => on({ rv: V.rv, own: V.rvp }, ({ rv, own }) => (own >= 90 ? "The past month was no ordinary one: " + pct(rv) + " realised, " + ofYear(own) + "." : own <= 10 ? "The past month was a quiet one: " + pct(rv) + " realised, " + (own <= 0 ? ofYear(own) : "above only " + own + "% of its year") + "." : null)),
  "vol.model": ({ V, on: at }) => on({ iv: V.iv, model: V.model }, ({ iv, model }) => { const c = near(model, iv); return at(V.session) ? at(V.session) + "the site's own model said " + pct(model) + " for 30 days, against " + pct(iv) + " implied." : "The site's own model puts the next 30 days " + (c ? pick(c, "higher", "lower") + ", at " + pct(model) + " against " + pct(iv) + " implied." : "there too, at " + pct(model) + "."); }),
  "vol.report": ({ V, N }) => on({ from: V.session, report: N.report }, ({ from, report }) => (report.d > plusDays(from, FOLLOW.month) ? "No report falls in the 30 days options price" + nextSaid(report) : "Its next report, " + shortDay(report.d) + unsure(report) + ", falls inside the 30 days options price."), ({ from, report }) => (report.d > plusDays(from, FOLLOW.month) ? 0 : 20)),
  "vol.gap": ({ V, fresh }) => on({ iv: V.iv, rv: V.rv, gap: fresh(V.iv - V.rv, pts) }, ({ iv, rv, gap }) => { const c = near(iv, rv); return "Options implied " + pct(iv) + (c ? " against " + pct(rv) + " realised, " + pts(gap) + " points " + pick(c, "more.", "less.") : ", just what it realised."); }),
  "vol.skew": ({ S, was }) => on({ skew: figureOf(S, "skew"), exp: S.exp }, ({ skew, exp }) => { const c = near(skew, 0, points), be = was(S.session) ? " were " : " are "; return c ? pick(c, "Puts", "Calls") + be + "the dearer side: " + pts(skew) + " points over " + pick(c, "calls", "puts") + " at 25 delta, for " + shortDay(exp) + "." : "Puts and calls" + be + "level at 25 delta, for " + shortDay(exp) + "."; }),
  "vol.daily": ({ V, N, was }) => on({ iv: V.iv, sig: N.sig }, ({ iv, sig }) => { const d = moveOver(iv, 1), c = near(d, sig); return "Options impl" + (was(V.session) ? "ied " : "y ") + pct(d) + " a day, " + (c ? pick(c, "above", "below") + " its typical " + pc2(sig) + "." : "the same as its typical day."); }),
  "vol.term": ({ V: { tenors: T = [] } }) => on({ near: (T[0] || none).iv, far: T.length > 1 ? T[T.length - 1].iv : null }, (x) => { const c = abs(x.far - x.near) < 0.01 ? 0 : x.far - x.near; return pick(c, "Implied volatility rises with time: ", "The front is the dear part: ", "Implied volatility is flat across time: ") + pct(x.near) + " at " + T[0].d + " days, " + pct(x.far) + " at " + T[T.length - 1].d + "."; }, (x) => (x.near - x.far >= 0.02 ? 40 : 0)),

  "gamma.flip": ({ first, N, px, here }) => on({ flip: first.levels.flip, px, book: figureOf(first, "gex"), then: (N.closes || []).slice(-1)[0] }, ({ flip, px, book, then }) => {
    const over = px > flip;
    if (abs(away(flip, px)) < 5e-4) return "The price stands" + here + " right at the flip, where the sign turns.";
    if (book > 0 !== over) return then > flip !== over ? "The price has since crossed the flip: " + price(px) + here + ", on the " + (over ? "long" : "short") + "-gamma side." : "The price, " + price(px) + here + ", stands on the " + (over ? "long" : "short") + "-gamma side of the flip.";
    return "The flip is" + here + " " + beside(away(flip, px)) + "; " + (over ? "under it dealers trade with moves, not against." : "over it dealers trade against moves, not with.");
  }, ({ flip, px, book }) => (book > 0 !== px > flip ? 40 : 0)),
  "gamma.walls": ({ first: { levels: L }, px, here, fresh }) => on({ call: L.call, put: L.put, px }, ({ call, put, px }) => {
    const c = away(call, px), p = away(put, px), most = Math.max(abs(c), abs(p));
    const left = [["put", put, p], ["call", call, c]].filter((w) => fresh(w[1], strikeOf) !== null);
    if (call === put) return "Both walls stand" + here + " at " + strikeOf(call) + ", " + beside(c) + ".";
    return most <= 0.02 ? "Both walls, " + strikeOf(put) + " and " + strikeOf(call) + "," + here + " stand within " + within(most) + " of the price" + (c < 0 && p < 0 ? ", below it." : c > 0 && p > 0 ? ", above it." : ".") : left.length === 1 ? "The " + left[0][0] + " wall, " + strikeOf(left[0][1]) + ", is" + here + " " + beside(left[0][2]) + "." : "The put wall, " + strikeOf(put) + ", is" + here + " " + beside(p) + "; the call wall, " + strikeOf(call) + ", " + beside(c, "") + ".";
  }, ({ call, put, px }) => (fresh(call, strikeOf) === null && fresh(put, strikeOf) === null ? 20 : Math.max(abs(away(call, px)), abs(away(put, px))) <= 0.01 ? 8 : 0)),
  "gamma.size": ({ first, was, day }) => on({ book: figureOf(first, "gex") }, ({ book }) => (book === 0 ? null : "A 1% move " + (was(day) ? "meant " : "means ") + money(abs(book)) + " of dealer hedging, " + (book > 0 ? "against the move." : "with the move."))),
  "odds.model": ({ first, v }) => on({ own: v("odds.model"), p: first.kind2 === "touch" ? null : v(first.kind2 === "either" ? "odds.above" : "odds") }, ({ own, p }) => { const [a, b] = [plain(share(own)), plain(share(p))], n = parseInt(a, 10) - parseInt(b, 10); return "The site's own model " + (a === b ? "says the same." : abs(n) <= 2 ? "nearly agrees, at " + a + "." : "says " + a + (n === n ? ", " + abs(n) + " points " + (n > 0 ? "higher." : "lower.") : ".")); }, ({ own, p }) => (abs(own - p) >= 0.05 ? 16 : abs(own - p) < 0.025 ? -20 : 0)),
  "odds.report": ({ first, N }) => on({ exp: first.exp, report: N.report }, ({ exp, report }) => { const [then, held] = first.right ? ["it expires", "price"] : ["then", "chance"]; return report.d === exp ? null : report.d > exp ? "No report falls before " + then + nextSaid(report) : "Its next report, " + shortDay(report.d) + unsure(report) + ", falls before " + then + ", so the " + held + " includes it."; }, ({ exp, report }) => (report.d < exp ? 20 : first.s <= 1 ? -20 : -14)),
  "odds.wall": ({ first, N: { levels: L = none }, px, base, day, its }) => on({ k: first.k, px, base }, ({ k }) => {
    const said = { call: "call wall", put: "put wall", flip: "gamma flip" }, at = Object.keys(said).find((w) => L[w] === k), passed = (w) => fin(L[w]) !== null && L[w] > Math.min(k, px) && L[w] < Math.max(k, px), W = ["call", "put"].filter(passed).sort((a, b) => abs(L[a] - px) - abs(L[b] - px)).map((w) => [w, strikeOf(L[w])]), flip = passed("flip") ? "gamma flip, " + price(L.flip) : "";
    if (at) return strikeOf(k) + (base === day ? " is also its " + said[at] : " was also its " + said[at] + " on " + shortDay(base)) + ".";
    return !W.length && !flip ? null : "On the way stand" + (W.length + (flip ? 1 : 0) > 1 ? " " : "s ") + its(base) + (W.length > 1 ? "walls, " + W[0][1] + " and " + W[1][1] : W.length ? W[0][0] + " wall, " + W[0][1] : flip) + (W.length && flip ? ", and its " + flip : "") + ".";
  }, ({ k }) => (k === L.call || k === L.put ? 16 : 0)),
  "odds.far": ({ first, of, stored, since }) => on({ at: since === null ? null : 1, k: first.k, spot: first.spot, atm: of("smile").exp === first.exp && of("smile").session === stored ? of("smile").atm : null, s: first.s || null }, ({ k, spot, atm, s }) => strikeOf(k) + " is " + beside(away(k, spot)) + since + "; one deviation by " + shortDay(first.exp) + " is " + pct(moveOver(atm, s)) + "."),
  "odds.half": ({ first: { band = [] } }) => on({ lo: band[1], hi: band[3] }, ({ lo, hi }) => "Options put half of its finishes between " + price(lo) + " and " + price(hi) + "."),

  "con.flow": ({ first: { flow } }) => on({ prem: (flow || none).prem, at: (flow || none).session }, ({ prem, at }) => "On " + shortDay(at) + " " + money(prem) + " of premium was flagged on this very contract."),
  "con.edge": ({ first, stored, was }) => on({ mid: first.mid, fair: first.fair }, ({ mid, fair }) => { const c = near(mid, fair, two); return "The site's own curve put" + (was(stored) ? "" : "s") + " it at " + two(fair) + ", " + (first.within ? "inside that quote." : c ? two(abs(mid - fair)) + pick(c, " under", " over") + " the middle of that quote." : "the middle of that quote."); }),
  "con.even": ({ first, fresh, since }) => on({ at: since === null ? null : 1, even: fresh(first.even, price), spot: first.spot }, ({ even, spot }) => "Bought at its middle it breaks even at " + price(even) + ", " + beside(away(even, spot)) + since + "."),
  "con.theta": ({ first, v }) => on({ theta: v("theta"), mid: first.mid }, ({ theta, mid }) => (theta <= -0.5 ? "Each day that passes costs " + cash(theta) + " of the " + cash(mid * 100) + " it was worth." : null)),
  "con.touch": ({ first, t, said: told }) => on({ touch: told("touch"), k: first.k }, ({ touch, k }) => "The chance that " + t + " touches " + strikeOf(k) + " on the way is " + plain(touch) + "."),

  "cmp.days": (A) => { const c = pairOf(A, "chg"), s = pairOf(A, "sig"), z = c.map((x, i) => (x.v !== null && A.told(signed(x.v)) ? typical(x.v, s[i].v) : null)); return on({ a: z[0], b: z[1] }, () => {
    const [p, q] = c.map((x, i) => [x.t, ...sized(z[i])]).sort((x, y) => y[1] - x[1]);
    if (p[2] === q[2]) return p[1] < 1 ? "Neither move is large: each is " + p[2] + " of its typical day." : "In typical days the two moves are alike: " + p[2] + " each.";
    return p[1] < 1 ? "Neither move is large: " + p[0] + "'s is " + p[2] + " of its typical day, " + q[0] + "'s " + q[2] + "." : (p[1] >= 2 ? p[0] + "'s is the unusual move, in typical days: " : "In typical days " + p[0] + "'s move is ") + p[2] + ", " + q[0] + "'s " + q[2] + ".";
  }, ({ a, b }) => (Math.max(abs(a), abs(b)) >= 2 ? 20 : 0)); },
  "cmp.typical": (A) => { const p = pairOf(A, "sig"), [a, b] = down(p); return on(both(p), () => (a.v / b.v < 1.1 ? "Their typical days are alike: " + a.t + "'s " + pc2(a.v) + ", " + b.t + "'s " + pc2(b.v) + "." : b.t + "'s typical day is " + pc2(b.v) + ", " + a.t + "'s " + pc2(a.v) + ", so the same move means less in " + a.t + ".")); },
  "cmp.gap": (A) => { const p = pairOf(A, "vrp"); return on(both(p), () => {
    const [a, b] = p.slice().sort((x, y) => abs(y.v) - abs(x.v)), way = (v) => (v > 0 ? "over" : "under"), rest = p.filter((x) => A.fresh(x.v, pts) !== null);
    if (abs(b.v) < 5e-4) return null;
    if (rest.length === 1) return capital(A.on(A.stored) + rest[0].t + " implied " + pts(rest[0].v) + " points " + way(rest[0].v) + " realised.");
    return capital(A.on(A.stored) + (a.v > 0 !== b.v > 0 ? a.t + " implied " + pts(a.v) + " points " + way(a.v) + " realised, " + b.t + " " + pts(b.v) + " " + way(b.v) + "." : (a.v < 0 ? "both " + (A.was(A.stored) ? "had" : "have") + " realised more than options implied: " : "options implied more than both realised: ") + (near(abs(a.v), abs(b.v), pts) ? a.t + " by " + pts(a.v) + " points, " + b.t + " " + pts(b.v) + "." : "each by " + pts(a.v) + " points.")));
  }); },
  "cmp.level": (A) => { const p = pairOf(A, "iv30"), y = pairOf(A, "ivp"), [a, b] = down(p); return on({ ...both(p), first: y[0].v, second: y[1].v }, () => (near(a.v, b.v) && down(y)[0].t !== a.t && y.every((x) => A.fresh(x.v, (v) => v + "%") === null) ? capital(A.on(A.stored) + a.t + "'s volatility was still the higher outright, " + pct(a.v) + " against " + pct(b.v) + ".") : null), () => 14); },
  "cmp.reports": ({ views }) => { const [p = none, q = none] = views.filter((v) => v.kind === "name").sort((x, y) => ((x.report || none).d < (y.report || none).d ? -1 : 1)); return on({ a: p.report, b: q.report }, ({ a, b }) => (a.d === b.d ? "Both report on " + shortDay(a.d) + (a.sure || b.sure ? "." : ", not confirmed.") : p.t + " reports first, on " + shortDay(a.d) + "; " + q.t + " follows on " + shortDay(b.d) + (a.sure || b.sure ? "." : ", neither confirmed."))); },
  "cmp.lean": (A) => { const p = pairOf(A, "tilt"), [a, b] = down(p), way = (v) => (v > 0 ? "bullish" : "bearish"), s = (v) => signed(v, 0); return on(both(p), () => (p.some((x) => !/[1-9]/.test(s(x.v).replace(/<.*/, ""))) ? null : capital(A.on(A.stored) + "option premium leaned " + (a.v > 0 === b.v > 0 ? way(a.v) + " in both: " + a.t + " " + s(a.v) + ", " + b.t + " " + s(b.v) + "." : way(a.v) + " in " + a.t + ", " + s(a.v) + ", and " + way(b.v) + " in " + b.t + ", " + s(b.v) + ".")))); },
  "px.days": ({ N }) => on({ chg: N.chg, sig: N.sig || null }, ({ chg, sig }) => { const [n, z] = sized(typical(chg, sig)); return "That is " + (n < 0.5 ? "a quiet day: " + z + " of its typical " : n >= 2 ? "an unusual day: " + z + " times its typical " : n === 1 ? "about its typical day, " : z + (n < 1 ? " of its typical day, " : " times its typical day of ")) + pc2(sig) + "."; }, ({ chg, sig }) => (abs(typical(chg, sig)) >= 1.5 ? 24 : 0)),
  "px.since": ({ first: { span, session, chg, px, live, running } }) => on({ chg: (span || none).to < session ? chg : null, px }, () => (live || running ? "Today it is " + signed(chg) + ", at " : "On " + shortDay(session) + " it moved " + signed(chg) + ", to ") + price(px) + "."),
  "px.span": ({ first: { span, sig }, t }) => on({ chg: (span || none).chg, sig: sig || null }, ({ chg }) => { const usual = sig * Math.sqrt(span.n), [k, z] = sized(typical(chg, usual)), [j] = sized(chg / usual); return "An ordinary " + (span.n === 1 ? "day of " + t + " is " + pc2(usual) : span.n + " sessions of " + t + " make " + pct(usual)) + "; that was " + (k === 1 || (k - 1) * (j - 1) <= 0 ? "about as much." : k !== j ? (k < 1 ? "less." : "more.") : z + (k < 1 ? " of it." : " times as much.")); }),
  "px.walls": ({ N: { levels: L = none, px }, base, its }) => on({ call: L.call, put: L.put, px, base }, ({ call, put }) => { const c = away(call, px), p = away(put, px); return c > 0 !== p > 0 ? "It stands between " + its(base) + "walls: " + strikeOf(put) + ", " + beside(p, "") + ", and " + strikeOf(call) + ", " + beside(c, "") + "." : capital(its(base)) + "walls, " + strikeOf(put) + " and " + strikeOf(call) + ", are both " + (c < 0 ? "below" : "above") + " the price, the nearer by " + pct(Math.min(abs(c), abs(p))) + "."; }),
  "px.flow": ({ F, on: at }) => on({ bull: figureOf(F, "bull"), held: figureOf(F, "held") }, ({ bull, held }) => capital(at(F.session) + "its flagged flow, " + money(held) + (at(F.session) ? ", leaned " : ", leans ") + leans(bull, held) + ".")),
  "px.range": ({ N: { closes = [], px, live, span } }) => on({ px, high: closes.length ? Math.max(...closes) : null, low: closes.length ? Math.min(...closes) : null }, ({ high, low }) => (px >= high || px <= low ? "No close of the last " + closes.length + " sessions was " + (px >= high ? "higher." : "lower.") : "It " + (live && span ? "now " : "") + "stands " + pct(abs(away(px, high))) + " below its highest close of " + closes.length + " sessions, " + price(high) + "."), ({ high, low }) => (px >= high || px <= low ? 34 : 0)),
  "px.report": ({ N: { report }, base }) => on({ report, base }, () => "Its next report is dated " + shortDay(report.d) + ", " + count(report.n, "session") + " after " + shortDay(base) + unsure(report) + ".", () => (report.n <= 10 ? 30 : 0)),

  "flow.side": ({ F, fresh }) => on({ bull: figureOf(F, "bull"), held: figureOf(F, "held") }, ({ bull, held }) => { const calls = figureOf(F, "callShare"), turn = calls !== null && fresh(calls, (v) => pct(v, 0)) === null && calls >= 0.5 !== bull > 0; return (turn ? "Yet counted by side it leans " : "Counted by side it leans ") + leans(bull, held, true) + "."; }),
  "flow.names": ({ first }) => { const top = first.rows.slice(0, 10).map((r) => r[0]), n = (t) => top.filter((x) => x === t).length, t = top.slice().sort((a, b) => n(b) - n(a))[0]; return on({ t, n: top.length === 10 && n(t) >= 3 ? n(t) : null }, () => t + " fills " + n(t) + " of the ten largest."); },
  "flow.far": ({ first, N: { levels: L = none }, px, base, its, here }) => { const [, cp, k, exp] = first.rows[0]; return on({ k, px, exp }, () => "Its largest is " + optionOf(k, cp, exp) + ", " + (L[cp === "C" ? "call" : "put"] === k ? "right at " + its(base) + (cp === "C" ? "call wall." : "put wall.") : (here ? "now " : "") + beside(away(k, px)) + ".")); },
  "mkt.apart": (A) => on({ chg: pairOf(A, "chg")[0].v, tide: figureOf(A.T, "tide") }, ({ chg, tide }) => (chg * tide < 0 ? "Price and premium disagree: " + A.first.names[0] + " is " + (chg > 0 ? "up" : "down") + " while the tide is " + (tide > 0 ? "above" : "below") + " zero." : null)),
  "mkt.vol": (A) => on({ own: pairOf(A, "ivp")[0].v }, ({ own }) => capital(A.on(A.stored) + A.first.names[0] + "'s volatility stood " + ofYearSaid(own) + (own >= 75 ? ", a high reading." : own <= 25 ? ", a low reading." : ", neither high nor low."))),
  "tide.parts": ({ T, fresh }) => on({ calls: fresh(figureOf(T, "netCalls"), (v) => money(v, true)) || null, puts: figureOf(T, "netPuts") || null }, ({ calls, puts }) => { const did = (v) => (v > 0 ? "bought" : "sold"); return (calls > 0 === puts > 0 ? "Calls and puts were both " + did(calls) : "Calls were " + did(calls) + " and puts " + did(puts)) + " on balance: calls " + money(calls, true) + ", puts " + money(puts, true) + "."; }),
  "tide.hour": ({ T }) => on({ tide: figureOf(T, "tide") || null, hour: figureOf(T, "tideHour") || null }, ({ tide, hour }) => "The tide " + (tide > 0 === hour > 0 ? "went " + money(abs(hour)) + " further " + (hour > 0 ? "up" : "down") : "came back by " + money(abs(hour))) + " in the last hour read.", ({ tide, hour }) => (abs(hour) >= 0.4 * abs(tide) ? 20 : 0)),
  "sec.count": ({ C }) => { const r = C.funds ? [] : (C.rows || []).filter((q) => fin(q[1]) !== null), n = r.filter((q) => q[1] < 0).length, low = r.reduce((a, q) => (q[1] < a[1] ? q : a), r[0] || none); return on({ low: low[1] }, () => (n ? n + " of " + r.length + " sectors " + (n === 1 ? "stands" : "stand") + " below zero, " + low[0] + " lowest at " + money(low[1], true) + "." : "None of the " + r.length + " sectors stands below zero.")); },
  "sec.all": ({ C }) => { const r = (C.rows || []).filter((q) => fin(q[1]) !== null); return on({ sum: r.length ? r.reduce((a, q) => a + q[1], 0) : null }, ({ sum }) => "All " + r.length + " sectors together stand at " + money(sum, true) + "; " + r.filter((q) => q[1] < 0).length + " of them are below zero."); },
  "sec.names": ({ views, same }) => { const [a, b] = ["high", "low"].map((o) => (same(views.find((v) => v.kind === "screen" && v.column === "chg" && v.order === o) || none).rows || [])[0] || none); return on({ up: a[1], down: b[1] }, () => (a[0] === b[0] ? null : "Inside it " + a[0] + " leads at " + signed(a[1]) + " and " + b[0] + " trails at " + signed(b[1]) + ".")); },
  "sec.median": ({ views, C, same }) => { const v = same(views.find((q) => q.kind === "screen" && q.column === "chg") || none), r = C.rows.find((q) => q[0] === C.mark) || none; return on({ mid: (v.dist || none).median, fund: r[4] }, ({ mid, fund }) => { const c = near(mid, fund, pc2); return "Its median name, of " + v.of + ", is " + signed(c ? mid : fund) + ", " + (c ? pick(c, "better", "worse") + " than " + r[2] + "'s " + signed(fund) + "." : "the same as " + r[2] + "."); }); },
  "sec.fund": ({ C }) => { const r = (C.rows || []).find((q) => q[0] === C.mark) || (C.rows || [])[0] || none, base = r[1] ?? r[4]; return on({ lean: r[3] || null, gross: r[5], base: base || null }, ({ lean, gross }) => (gross < C.floor ? null : r[2] + "'s own options lean " + (lean > 0 === base > 0 ? "the same way" : "the other way") + ", " + signed(lean, 1) + " on " + money(gross) + ".")); },
  "sec.up": ({ C }) => { const r = C.rows.filter((q) => fin(q[4]) !== null), n = r.filter((q) => q[4] > 0).length; return on({ of: r.length || null }, () => n + " of the " + r.length + " funds " + (n === 1 ? "is" : "are") + " higher on the day."); },

  "rank.both": ({ first, views, led, on: at }) => { const t = first.rows[0][0], v = views[1] || none, m = led && v.kind === "screen" && v.order !== "low" && v.column !== first.column && Object.hasOwn(MEASURES, v.column) ? MEASURES[v.column] : null, i = m ? v.rows.findIndex((r) => r[0] === t) : -1; return on({ at: i < 0 || i > 9 ? null : i + 1 }, () => at(v.session) + t + (at(v.session) ? " was" : " is") + " also number " + (i + 1) + " of " + v.of + " by " + (m.line || m.label) + ", " + said(m.unit, v.rows[i][1], m) + "."); },
  "rank.median": ({ first }) => on({ mid: (first.dist || none).median }, ({ mid }) => { const f = shownBy(first)(mid); return "The median of the " + first.of + " names is " + (/[1-9]/.test(f) ? f : "zero") + "."; }),
  "rank.next": ({ first, led }) => { const [top = none, a = none, b = none] = first.rows, f = shownBy(first); return on({ a: a[1], b: b[1] }, () => (led ? a[0] + " and " + b[0] + " come next, at " + (f(a[1]) === f(b[1]) ? f(a[1]) + " each." : f(a[1]).replace(/ (?:of its shares|points|of 100)$/, "") + " and " + f(b[1]) + ".") : top[0] + " stands at the " + (first.order === "low" ? "foot" : "top") + ", at " + f(top[1]) + ".")); },
  "value.few": ({ first }) => on({ n: first.of || null, among: first.among }, ({ n, among }) => (n * 4 <= among ? "Only " : "") + n + " of " + among + " " + (first.sector || "screened") + " names " + (n === 1 ? "is " : "are ") + (first.order === "low" ? "cheap" : "rich") + " by both measures."),
  "value.next": ({ first, led }) => { const [t, own, gap] = (led && first.rows[1]) || []; return on({ own, gap }, () => t + " comes next: " + ofYearSaid(own) + ", " + gapOf(gap) + "."); },
  "board.new": ({ first, led }) => { const i = led ? first.rows.findIndex((r) => r[2] === "new") : -1, r = first.rows[i] || none; return on({ score: r[1] }, () => (i === 0 ? r[0] + " itself is one of them." : "The highest of the new is " + r[0] + ", number " + (i + 1) + " at " + score(r[1]) + ".")); },
  "board.next": ({ first, led, was, day }) => { const [top = none, a = none, b = none] = first.rows; return on({ a: a[1], b: b[1] }, () => (led ? a[0] + " and " + b[0] + " follow, at " + (a[1] === b[1] ? score(a[1]) + " each." : score(a[1]) + " and " + score(b[1]) + ".") : top[0] + (was(day) ? " led" : " leads") + " it, at " + score(top[1]) + ".")); },

  "rep.macro": ({ first, of }) => { const days = first.days.filter((q) => q.rows.length), d = (days.length === 1 && days[0].d) || null, m = ((of("events", null).days || []).find((q) => q.d === d) || { rows: [] }).rows.find((q) => q[0] === "macro") || none; return on({ d, at: m[1] }, ({ at }) => capital(releaseSaid(m[2])) + " comes out the same day, at " + clock(at) + "."); },
  "rep.first": ({ first }) => { const r = (first.later || [])[0] || none; return on({ d: first.days.some((q) => q.rows.length) ? null : r[1], n: first.later.length > 3 ? 1 : null }, ({ d }) => (first.total ? "Of the largest, " + r[0] + " comes first, on " : "The next large report is " + r[0] + "'s, on ") + shortDay(d) + "."); },
  "rep.size": ({ first }) => { const [a = none, b = none] = first.days.flatMap((d) => d.rows).filter((q) => fin(q[1]) !== null).sort((x, y) => y[1] - x[1]); return on({ m: a[1], next: b[1] }, ({ m, next }) => (near(m, next, money) ? a[0] + (/\blargest\b/.test(first.line) ? " is worth " + money(m) + "; the next largest is " + b[0] + ", at " + money(next) + "." : " is the largest of them, worth " + money(m) + ".") : null)); },
  "er.last": ({ first: { past: P, line }, day, fresh }) => { const now = /\btraded its report\b/.test(line), [d, m] = P.filter((q) => !now || q[0] < plusDays(day, -5)).pop() || []; return on({ d, m: fresh(m, signed) }, () => "The " + (now ? "one before" : "last one") + ", of " + shortDay(d) + ", moved it " + signed(m) + "."); },
  "er.rose": ({ first: { past: P } }) => { const n = P.length, up = P.filter((q) => q[1] > 0).length; return on({ n: n >= 4 ? n : null }, () => (up === n || !up ? "It " + (up ? "rose" : "fell") + " on all of its last " + n + " reports." : "It rose on " + up + " of its last " + n + " reports" + (abs(up / n - 0.5) <= 0.1 ? ", close to a coin toss." : "."))); },
  "er.widest": ({ first: { past: P }, fresh }) => { const [d, m] = P.length >= 4 ? P.reduce((a, b) => (abs(b[1]) > abs(a[1]) ? b : a)) : []; return on({ d, m: fresh(m, signed) }, () => "The widest of the last " + P.length + " was " + signed(m, 1) + ", on the report of " + shortDay(d) + ", " + d.slice(0, 4) + "."); },
  "move.range": (A) => { const [, , lo, hi] = moved(A); return on({ px: A.first.spot, lo, hi }, ({ px }) => "From " + price(px) + " that runs from " + price(lo) + " to " + price(hi) + "."); },
  "move.report": ({ first, N: { report } }) => on({ to: addSessions(first.session, first.n), report }, ({ to }) => (report.d > to ? "No report falls inside it" + nextSaid(report) : "Its next report, " + shortDay(report.d) + unsure(report) + ", falls inside it."), ({ to }) => (report.d > to ? 0 : 30)),
  "move.typical": (A) => { const m = moved(A)[1], n = A.first.n; return on({ m, sig: A.N.sig || null }, ({ sig }) => { const own = sig * Math.sqrt(n), c = near(own, m); return "Its typical day of " + pc2(sig) + (n === 1 ? " is " : " makes " + pct(own) + " over " + n + " sessions, ") + pick(c, "more", "less", "just what") + (c ? " than options imply." : " options imply."); }); },
  "ev.known": ({ first }) => { const all = releases(first), r = MAJOR.map((re) => all.slice(1).find((q) => re.test(q[3]))).find(Boolean) || none; return on({ d: r[0], was: r[5] }, ({ d, was }) => capital(releaseSaid(r[3])) + " is due " + (d === all[0][0] ? "the same day" : "on " + shortDay(d)) + "; it last read " + was + "."); },
  "ev.hour": ({ first }) => { const r = releases(first)[0] || none, b = r[0] ? boundaries(r[0]) : null; return on({ at: r[2], open: b ? b.open.ms : null }, ({ at, open }) => { const m = Math.round((at - open) / 6e4), h = abs(m); return "It is out at " + clock(at) + ", " + (m ? (h % 60 ? h + " minutes " : count(h / 60, "hour") + " ") + (m > 0 ? "after" : "before") : "just as") + " New York opens."; }); },
  "rel.market": ({ first }) => on({ beta: figureOf(first, "beta"), r2: figureOf(first, "beta2") }, ({ beta, r2 }) => "The market explains " + pct(r2, 0) + " of its moves, at a beta of " + two(beta) + "."),
  "rel.top": ({ first }) => { const [u, r] = first.rows[0] || none.rows || []; return on({ r }, () => "Beyond the market it tracks " + u + " most, a rank correlation of " + two(r) + "."); },
  "rel.next": ({ first, led }) => { const [, a = none, b = none] = led ? first.rows : []; return on({ a: a[1], b: b[1] }, () => a[0] + " and " + b[0] + " follow, " + (two(a[1]) === two(b[1]) ? "both at " + two(a[1]) : "at " + two(a[1]) + " and " + two(b[1])) + "."); },
  "pair.lately": ({ first }) => on({ now: (first.roll || []).slice(-1)[0], r: first.r }, ({ now, r }) => { const c = abs(now - r) < 0.05 ? 0 : now - r; return (c ? "Lately it is " + (Math.min(now, r) > 0 ? pick(c, "closer", "looser") : pick(c, "higher", "lower")) : "It is much the same lately") + ": " + two(now) + " over the last " + first.span + " sessions."; }),
  "pair.closest": ({ first, of }) => { const v = of("partners", null), [u, r] = (v.rows || [])[0] || []; return on({ r: first.rho !== null && r > first.rho && !first.names.includes(u) ? r : null }, () => "Beyond the market " + v.t + " tracks " + u + " more closely, at " + two(r) + "."); },
  "def.own": ({ first, t }) => { const p = first.place; return on({ own: (first.figures[0] || none).value, at: first.session }, ({ own, at }) => (t ? t + "'s was " : "Across the screened names it was ") + own + " on " + shortDay(at) + (t && p ? ", above " + p.pct + "% of " + p.n + " names." : ".")); },
  "def.how": ({ first }) => on({ how: first.how }, ({ how }) => how),
  "smile.strikes": ({ first }) => on({ put: first.put25, call: first.call25 }, ({ put, call }) => "Those are the " + price(put) + " put and the " + price(call) + " call, for " + shortDay(first.exp) + "."),
  "moves.report": ({ first }) => { const r = first.rows[0]; return on({ at: r[3] === 1 ? 1 : null }, () => "This is " + r[0] + "'s first session after its report."); },
  "moves.next": ({ first, led }) => { const [t, chg, z] = first.rows[led ? 1 : 0] || []; return on({ chg, z }, () => t + (led ? " comes next: " : " went furthest: ") + signed(chg) + ", " + sized(z)[1] + " typical days."); },
  "led.half": ({ first: { lo, hi } }) => on({ lo, hi }, () => (lo < 0.5 && hi > 0.5 ? "Those bounds hold one half, so neither side is shown to lead." : hi <= 0.5 ? "Even at the top of those bounds takers sold more than they bought." : "Even at the foot of those bounds takers bought more than they sold.")),
};

const leans = (bull, held, sum = false) => { const way = bull > 0 ? "bullish" : "bearish"; return abs(bull) < 0.02 * held ? "neither way" : abs(bull) > 0.98 * held ? "wholly " + way : way + (sum ? ", by " : " by ") + money(abs(bull)) + (sum ? " of " + money(held) : ""); };
const shownBy = (v) => (x) => (v.unit === "pm" ? "\u00b1" + pct(x) : said(v.unit, x, { dp: v.dp, signed: v.signed }));
const moved = (A) => A.first.rows.find((r) => r[0] === A.first.n) || [];
const releases = (v) => v.days.flatMap((d) => d.rows.filter((r) => r[0] === "macro").map((r) => [d.d, ...r]));

export const ORDER = Object.freeze(Object.fromEntries(Object.entries({
  vol: "vol.now vol.past vol.model vol.report vol.gap vol.skew vol.daily vol.term",
  gamma: "gamma.flip gamma.walls gamma.size",
  odds: "odds.model odds.report odds.wall odds.far odds.half",
  contract: "con.flow con.edge con.even odds.report odds.far con.theta con.touch odds.wall",
  compare: "cmp.days cmp.typical cmp.gap cmp.level cmp.reports cmp.lean",
  measure: "cmp.gap cmp.reports cmp.typical cmp.level cmp.lean cmp.days",
  name: "px.days px.walls px.flow px.range px.report",
  past: "px.since px.span px.range px.flow px.walls px.report",
  flagged: "flow.side flow.names",
  flow: "flow.side flow.far",
  market: "mkt.apart tide.parts sec.count tide.hour mkt.vol",
  tide: "tide.parts sec.count tide.hour",
  sectors: "sec.all sec.fund sec.up",
  funds: "sec.up sec.fund",
  sector: "sec.median sec.names sec.all sec.fund",
  rank: "rank.both rank.median rank.next",
  value: "value.few value.next",
  board: "board.new board.next",
  reports: "rep.macro rep.first rep.size",
  report: "er.last er.rose er.widest",
  move: "move.range move.report move.typical vol.model",
  events: "ev.known ev.hour",
  partners: "rel.market rel.top rel.next",
  pair: "pair.lately pair.closest",
  define: "def.own def.how",
  smile: "smile.strikes vol.model vol.now",
  moves: "moves.report moves.next",
  ledger: "led.half",
}).map(([k, ids]) => [k, Object.freeze(ids.split(" "))])));

const HEARD = Object.freeze([
  [/\b(?:sell|write|short)\w* (?:\w+ )?puts?\b|\bskew\b|\bdownside\b|\bprotect|\bhedg/i, "vol.skew"],
  [/\bterm structure\b|\bcurve\b|\bfront\b|\blong[- ]dated\b|\bleaps?\b/i, "vol.term"],
  [/\bcalm|\bswing|\bvolatile\b|\bjumpy|\bwild|\bstead|\bnervous|\bfear|\bvix\b|\bwhy\b/i, "cmp.typical mkt.vol"],
  [/\bbroad|\bbreadth\b|\bnarrow|\bwhole\b|\bevery(?:thing|where)\b/i, "sec.count sec.median flow.names"],
  [/\bstrikes?\b|\bcontracts?\b|\bexpir|\bbiggest\b|\blargest\b|\bworst\b/i, "flow.far er.widest"],
  [/\bhow (?:big|strong)\b|\bhedging\b/i, "gamma.size"],
  [/\btheta\b|\bdecay|\b(?:a|per|each|every) day\b|\btime value\b/i, "con.theta"],
  [/\bbreak ?-?even/i, "con.even"],
  [/\bfair\b|\bcheap|\brich|\bexpensive\b|\boverpriced\b/i, "con.edge"],
  [/\bwalls?\b|\bpin(?:ned|ning)?\b|\blevels?\b|\bsupport\b|\bresist/i, "gamma.walls px.walls"],
  [/\bearnings\b|\breports?\b|\bresults\b/i, "vol.report odds.report move.report px.report cmp.reports"],
  [/\bflows?\b|\bpremium\b|\bbuyers?\b|\bbuying\b/i, "sec.fund px.flow cmp.lean"],
  [/\belse\b|\bothers?\b|\bnames\b/i, "rank.next value.next board.next moves.next rel.next"],
  [/\bnormal|\busual|\btypical|\bordinary\b|\bmatters?\b/i, "px.days px.span move.typical vol.daily"],
]);

export function kindOf(views, ask = null) {
  const v = views[0], q = ask || none, by = q.by || q.column || null, vol = q.topic === "vol" || VOL_MEASURES.includes(by);
  switch (v.kind) {
    case "name": return v.span ? "past" : "name";
    case "compare": return v.names.length !== 2 || !(vol || by === null || by === "chg" || by === "sig") ? null : views.some((x) => x.kind === "tide") ? "market" : vol ? "measure" : "compare";
    case "move": return v.rows.length ? "move" : "report";
    case "flagged": return v.t ? "flow" : "flagged";
    case "sectors": return v.by === "chg" ? "funds" : v.mark ? "sector" : "sectors";
    case "screen": return v.column === "value" ? "value" : v.column === "score" ? "board" : "rank";
    default: return v.kind;
  }
}

export function followUps(answer) {
  const { question = "", lead = [], views = [], asks = [] } = answer || none, kind = views.length && asks.length < 2 ? kindOf(views, asks[0]) : null;
  if (!Object.hasOwn(ORDER, kind || "") || !lead[0] || lead[0] !== views[0].line || (lead.length > 1 && kind !== "market")) return [];
  const A = read(answer), out = [], heard = new Set(HEARD.flatMap(([re, ids]) => (re.test(question) ? ids.split(" ") : [])));
  for (const [i, id] of ORDER[kind].entries()) {
    const got = SAY[id](A);
    if (got && got.say && wordsIn(got.say) <= FOLLOW.words && (id === "odds.wall" || !A.told(got.say))) out.push({ id, say: got.say, uses: got.uses, weight: 100 - FOLLOW.step * i + got.lift + (heard.has(id) ? FOLLOW.heard : 0) });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, FOLLOW.most);
}
