import { bootFilm, near } from "./lib/film-boot.mjs";
import { answer, kin, prove, speaks } from "./lib/film-proof.mjs";
import { apart, BOXES, clear, fixture, held, marks, rules, steady } from "./lib/hands-proof.mjs";

const FILM = "mle-hands", GENERATOR = "gen-hands-a-fixtures.py";
answer({ "--dump": () => ({ growth: [...bootFilm(FILM).film.pure.GROWTH] }) });
const want = fixture(FILM, GENERATOR);

function latent(own, t) {
  const { pct } = own.light, odds = (v, low, high) => (v < 0.005 ? low + "1%" : v > 0.995 ? high + "99%" : pct(v)), said = (v) => odds(v, "under ", "over "), P = own.film.pure, d = own.film.data, w = want.regimes, F = w.film, all = (a, b, e = 1e-9) => a.length === b.length && b.every((v, i) => Math.abs(a[i] - v) < e);
  t(P.GROWTH.length === w.quarters && w.rounded <= 5.001e-4 && w.first === 1959.25, "the 202 quarters are those of the national accounts, to the third decimal");
  t(all([d.m.m1, d.m.m2, d.m.s, d.m.p11, d.m.p22, d.m.first], F.par) && near(d.height, F.height, 1e-9), "sixty steps climb to where numpy's sixty steps arrive");
  t(all(d.after, F.live) && all(d.hind, F.later), "the chances given the past, and given everything, are those of numpy's two passes");
  t(F.library < 1e-9, "and those of statsmodels' filter and smoother, once the first quarters have forgotten how each begins");
  for (const [T, tail] of Object.entries(w.known)) t(all(d.known[T].slice(T - tail.length + 1, +T + 1), tail), `known in quarter ${T}: what the smoother says when the record ends there`);
  t(JSON.stringify(P.OFFICIAL) === JSON.stringify(w.official) && P.lit(d.hind, P.LAST) === w.found && own.text("latent", 3500).figure === `${w.found} of 8`, "eight official recessions, seven of them found");
  t(own.at("latent").T === P.SPRING && P.quarter(P.SPRING) === "spring 2008" && own.text("latent").figure === "29%" && own.text("latent").say === "A slump in spring 2008? The quarters up to then say 29%. All of them say 83%.", "at rest the picture stands in the spring of 2008 and prints the lesson's two figures");
  for (let T = P.FIRST; T <= P.LAST; T++) {
    const l = own.text("latent", undefined, { edge: T }), q = w.first + T / 4, name = ["winter", "spring", "summer", "autumn"][q % 1 * 4] + " " + Math.floor(q), [a, b] = [F.live[T], F.later[T]], after = T > P.SPRING, then = pct(F.spring[0]), now = pct(F.spring[Math.max(0, T - P.SPRING)]), first = (v) => v[0].toUpperCase() + v.slice(1);
    t(l.figure === odds(a, "<", ">") && l.kind.endsWith(name) && l.say.startsWith(`A slump in ${name}? ${after ? first(said(a)) + "." : "The quarters up to then say " + said(a)}`), `${name}: ${said(a)} from the quarters up to then`);
    t(own.pic("latent").touch.text(l.s) === `${name}, ${said(a)}, ${after ? "spring 2008 now " + now : "later " + said(b)}`, `${name}: a reader who hears the picture hears the same`);
    t(!after || (l.say.endsWith(` And spring 2008 has risen from ${then} to ${now}.`) && F.spring[T - P.SPRING] > F.spring[0] + 0.3), `${name}: once time has passed the spring, the sentence says what became of it, ${then} to ${now}`);
    t(said(w.file.live[T]) === said(a) && said(w.file.later[T]) === said(b), `${name}: the same per cents from the figures of the file, unrounded`);
    t(after || l.say.endsWith(said(a) === said(b) ? `${said(a)}, and so do all of them.` : `${said(a)}. All of them say ${said(b)}.`), `${name}: what the whole record says stands beside it, ${said(b)}`);
  }
  for (const [size, box] of Object.entries(BOXES)) for (const edge of [163, 170, 185, 194, 196, 197, 198, 201]) {
    const m = marks(own, "latent", box, { edge }), where = `${size}, ${P.quarter(edge)}`, pillars = m.of("chance"), dots = m.of("later"), gaps = m.of("gap"), growth = m.of("growth"), [floor, zero, half] = m.of("floor"), now = d.known[edge], hind = d.hind, step = pillars[201].x0 - pillars[200].x0, X = (k) => pillars[201].x0 + (k - 201) * step;
    const top = hind.indexOf(Math.max(...hind.slice(163))), one = (floor.y0 - dots[top].y0) / hind[top], unit = (zero.y0 - growth[163].y1) / P.GROWTH[163];
    t(pillars.every((q, k) => Math.abs(q.x0 - X(k)) < 0.05 && Math.abs(growth[k].x0 - q.x0) < 1e-3 && Math.abs(dots[k].x0 - q.x0) < 1e-3), `${where}: a quarter is one column, in every row`);
    t(one > box.h * 0.4 && pillars.every((q, k) => Math.abs((floor.y0 - q.y1) / one - (k <= edge ? Math.min(now[k], hind[k]) : 0)) < 2e-3), `${where}: each pillar is as tall as its chance`);
    t(dots.every((q, k) => k < 159 ? q.core === 0 : Math.abs((floor.y0 - q.y0) / one - hind[k]) < 2e-3 && q.core > 0.5), `${where}: each dot stands where the whole record puts it`);
    t(Math.abs((floor.y0 - half.y0) / one - 0.5) < 2e-3 && Math.abs(m.tag("half").y - half.y0) < 4, `${where}: the faint line is one half, above which a recession counts as found`);
    t(gaps.every((q, k) => k < 159 || k > edge ? q.core === 0 : Math.abs((floor.y0 - q.y0) / one - now[k]) < 2e-3 && Math.abs((floor.y0 - q.y1) / one - hind[k]) < 2e-3 && q.tone === "amber" && (Math.abs(now[k] - hind[k]) < 0.05 || q.core > 0.5)), `${where}: the amber is what later quarters changed`);
    t(growth.every((q, k) => k < 159 || k > edge ? q.core === 0 : q.core > 0.5 && Math.abs((zero.y0 - q.y1) / unit - P.GROWTH[k]) < 5e-3), `${where}: growth is drawn to scale, and none that is not known yet`);
    t(Math.abs(m.me.x0 - X(edge)) < 0.05 && Math.abs((floor.y0 - m.me.y0) / one - d.after[edge]) < 2e-3 && Math.abs(m.one("edge").x0 - X(edge + 0.5)) < 0.05, `${where}: the light stands on the last known quarter, the line behind it`);
    const bands = m.of("bands").filter((q) => q.core > 0), edges = P.OFFICIAL.filter(([a]) => a > 163).flatMap(([a, b]) => [[a - 0.5, 1], [b + 0.5, -1]]);
    t(bands.length === 6 * 9 && [bands[0], bands[17], bands[18], bands[53]].every((q, i) => Math.abs(q.x0 - edges[i][1] * q.w - X(edges[i][0])) < 0.1) && bands.every((q, i) => i === 0 || i === 18 || q.x0 - q.w <= bands[i - 1].x0 + bands[i - 1].w + 0.05), `${where}: the shading covers the official quarters and no other`);
    t(["2000", "2002", "2004", "2006", "2008"].every((y) => !m.tag("y" + y) || Math.abs(m.tag("y" + y).x - X((y - 1959.25) * 4)) < 0.05), `${where}: a year is written under its first quarter`);
    t(/^US growth/.test(m.tag("growth").text) && (edge < 185 || m.tag("growth").o.k === 1), `${where}: whose growth it is stands in the picture`);
    const s = m.tag("spring");
    t(edge < P.SPRING ? !s : s.text === `spring 2008 ${pct(F.spring[edge - P.SPRING])}` && Math.abs((floor.y0 - s.y) / one - now[P.SPRING]) < 2e-3, `${where}: what is said of spring 2008 by then`);
    t((F.later[edge] - F.live[edge] > 0.2) === Boolean(m.tag("later")) && (!m.tag("later") || m.tag("later").text === `${box.w < 300 ? "all" : "later quarters"} say ${pct(F.later[edge])}`), `${where}: what later quarters say is written where it differs`);
  }
  const hand = own.pic("latent").touch;
  for (const [size, box] of Object.entries(BOXES)) { const s = own.at("latent"), [x196] = hand.at(s, box), wide = hand.at(own.at("latent", undefined, { edge: 197 }), box)[0] - x196; for (let v = 163; v <= 201; v += 0.17) { const back = hand.of(x196 + (v - 196) * wide, 0, s, box); t(Number.isInteger(back) && Math.abs(back - v) <= 0.5 + 1e-9, `${size}: a finger at ${v.toFixed(2)} knows a whole number of quarters, the nearest, and the light stands on what the words say: ${back}`); } }
  for (const [ms, share] of [[900, 0.15], [1900, 0.5]]) { const s = own.at("latent", ms), m = marks(own, "latent", BOXES.page, null, ms); t(s.near === 0 && s.edge > 200 * share && s.edge < 200 && m.of("growth").every((q, k) => (q.core > 0) === (k < s.edge + 1)), `after ${ms} ms the record runs from 1959 to quarter ${s.T}, and nothing beyond is drawn`); }
}

function penalised(own, t) {
  const { fixed, signed } = own.light, P = own.film.pure, w = want.penalties, words = { 1: "Penalised, one predictor explains", 3: "Penalised, three predictors explain", 37: "Penalised, 37 predictors explain", 66: "All 66 predictors explain" }, [first, alone, after] = w.first;
  t(w.kkt < 1e-9 && w.others.every(([f, gap, , cost]) => cost < 1e-12 && (f > 44 || gap < 1e-9)) && w.predictors === 66 && w.quarters.join() === "136,60" && w.years.join() === "1960.75,1994.5,1994.75,2009.5", "the path solves the lasso: its conditions hold, and statsmodels finds nothing better");
  t(P.LATER.length === w.stops.length && w.stops.every(([f, , early, later, kept], i) => f === i && Math.abs(100 * early - f) < (i === 78 ? 0.1 : 1e-6) && Math.abs(P.LATER[i] - later) <= 5.001e-5 && P.KEPT[i] === kept), "each stop explains as much of the years after 1994, with as many predictors, as numpy's path");
  const [early, later, kept, names] = w.lesson;
  t(kept === 3 && fixed(100 * early, 0) === "44" && fixed(100 * later, 0) === "45" && names.length === 3 && P.KEPT[44] === 3 && fixed(100 * P.LATER[44], 0) === "45", "the lesson's choice lies on it: three predictors, 44% and 45%");
  t(near(w.least_squares[1], w.stops[78][3], 1e-6) && own.text("penalised").figure === "\u221247%" && own.text("penalised").say === "All 66 predictors explain 78% of the past, then do worse than the average.", "at rest it prints the lesson's figures for all 66");
  t(first === "unemp, 1 back" && fixed(100 * alone, 0) === "43" && fixed(100 * after, 0) === "57", "without a penalty the first predictor on the path, last quarter's change in unemployment, explains the lesson's 43% and 57%");
  for (const [f, , , past, n] of w.stops) {
    const l = own.text("penalised", undefined, { fit: f });
    t(l.figure === signed(100 * past, 0) + "%" && (f ? l.say.includes(`${f}% of the past`) : l.say === "The penalty leaves no predictor: the forecast is the plain average."), `${f}% of the past: ${l.figure}`);
    t(!f || (past < 0 ? l.say.endsWith("then do worse than the average.") : l.say.endsWith(`and ${fixed(100 * past, 0)}% of what came after.`)), `${f}%: the sentence takes the right side`);
    t(!words[n] || l.say.startsWith(words[n]), `${f}%: ${n} predictors are named`);
    t(!f || l.say.startsWith("Penalised, ") === (n < 66) && own.pic("penalised").touch.text(l.s).startsWith(n < 66 ? "penalised, " : "no penalty, "), `${f}%: the sentence says that a penalty is at work: by itself the first predictor would explain ${fixed(100 * alone, 0)}%`);
  }
  const hand = own.pic("penalised").touch;
  for (const [size, box] of Object.entries(BOXES)) { const s = own.at("penalised"), x0 = hand.at(own.at("penalised", undefined, { fit: 0 }), box)[0], wide = (hand.at(s, box)[0] - x0) / 78; for (let v = 0; v <= 78; v += 0.17) { const back = hand.of(x0 + v * wide, 0, s, box); t(Number.isInteger(back) && Math.abs(back - v) <= 0.5 + 1e-9, `${size}: a finger at ${v.toFixed(2)}% takes the nearest stop, and the light stands on what the words say: ${back}`); } }
  for (const [size, box] of Object.entries(BOXES)) for (const fit of [0, 5, 23, 44, 50, 60, 70, 71, 78]) {
    const m = marks(own, "penalised", box, { fit }), where = `${size}, ${fit}%`, path = m.of("path"), [side, ground] = m.of("axis"), X = (f) => box.x + f / 100 * box.w, one = (ground.y0 - path[43].y1) / P.LATER[44], Y = (v) => ground.y0 - v * one, said = (id) => m.tag(id).text, past = P.LATER[fit], miss = m.one("flattery"), dash = m.of("held");
    t(path.length === 78 && one > box.h * 0.5 && path.every((q, i) => Math.abs(q.x1 - X(i + 1)) < 0.05 && Math.abs(q.y1 - Y(P.LATER[i + 1])) < 0.08), `${where}: the curve passes through every stop`);
    t(dash.every((q) => Math.abs(q.y0 - Y((q.x0 - box.x) / box.w)) < 0.08 && Math.abs(q.y1 - Y((q.x1 - box.x) / box.w)) < 0.08) && side.y1 - side.y0 > box.h * 0.9, `${where}: the dashed line is where the two shares are equal`);
    t(Math.abs(m.me.x0 - X(fit)) < 0.05 && Math.abs(m.me.y0 - Y(past)) < 0.08 && miss.tone === "amber" && Math.abs(miss.y0 - m.me.y0) < 0.05 && Math.abs(miss.y1 - Y(fit / 100)) < 0.08, `${where}: the light is on the curve and the amber reaches to the dashed line`);
    t(fit / 100 > past ? miss.core > 1 : miss.core === 0 && miss.glow === 0, `${where}: amber is what the fit promised and the years did not keep, so it burns only below the dashed line`);
    t(["what", "up"].flatMap((id) => (m.tag(id) ? [said(id)] : [])).join(" ") === "change in unemployment explained, 1994 to 2009" && (fit < 16 || said("worse") === (box.small ? "worse than the average" : "worse than the plain average")) && said("across") === "explained, 1960 to 1994" && said("all") === "no penalty, all 66" && said("three") === "three predictors", `${where}: what is forecast, for which years, and where the penalty ends, stand in the picture itself`);
    const lost = fit - 100 * past, tag = m.tag("points");
    t((lost < 10 ? !tag : lost < 26 || tag) && (!tag || tag.text === `${fixed(lost, 0)} points`), `${where}: the points that did not come back, ${lost}`);
  }
}

function judge(own, t) {
  latent(own, t);
  penalised(own, t);
  const edges = Array.from({ length: 39 }, (_, i) => 163 + i), fits = Array.from({ length: 27 }, (_, i) => 3 * i), every = Array.from({ length: 79 }, (_, i) => i);
  held(t, own, "latent", edges);
  held(t, own, "penalised", fits);
  apart(t, own, "latent", edges);
  apart(t, own, "penalised", every);
  clear(t, own, "latent", edges, ["spring", "later", "chance", "growth", "half", "official"], ["chance", "gap", "growth", "edge"]);
  clear(t, own, "penalised", fits, ["what", "up", "worse", "held", "all", "three", "lost", "points"], ["path", "held", "axis"], 0.5);
  steady(t, own, "latent", edges);
  steady(t, own, "penalised", every);
  speaks(t, own);
  kin(t, own);
  for (const line of rules(own)) t(false, line);
}

prove(FILM, judge, [
  ["a live chance that knows the end", "s.live = s.after[s.T];", "s.live = s.hind[s.T];"],
  ["a chance before the quarter is seen", "s.live = s.after[s.T];", "s.live = s.before[s.T];"],
  ["a climb that stops too early", "STEPS = 60", "STEPS = 12"],
  ["a spread over one quarter less", "Math.sqrt(e / Q)", "Math.sqrt(e / (Q - 1))"],
  ["a stay counted over every quarter", "stay[1] / (Q - 1 - one + w[LAST])", "stay[1] / (Q - one)"],
  ["a look back that divides by the wrong chance", "up2 = (1 - w[t + 1]) / (1 - f.before[t + 1])", "up2 = (1 - w[t + 1]) / (1 - f.after[t + 1])"],
  ["growth with two decimals", ".map((v) => v / 1000)", ".map((v) => Math.round(v / 10) / 100)"],
  ["a recession lit at forty per cent", "if (w[t] > 0.5) return true;", "if (w[t] > 0.4) return true;"],
  ["a recession dated from its peak, a quarter too early", "[195, 200]", "[194, 200]"],
  ["and the one before it", "[168, 170]", "[167, 170]"],
  ["a quarter called by its neighbour's name", "const q = t + 1; return", "const q = t; return"],
  ["a spring that nobody follows", "s.T > SPRING ? `${odds(s.live, 2)}.", "s.T > LAST ? `${odds(s.live, 2)}."],
  ["a spring that has known its end from the start", "to ${pct(s.known[s.T][SPRING])}.", "to ${pct(s.hind[SPRING])}."],
  ["agreement claimed too easily", "odds(s.live) === odds(s.later)", "Math.abs(s.later - s.live) < 0.1"],
  ["what later quarters say left out", ". All of them say ${odds(s.later, 1)}.`", ", and later ones agree.`"],
  ["growth of quarters that are still to come", "into = (t) => shown(t) * clamp(s.edge - t + 1, 0, 1)", "into = (t) => shown(t)"],
  ["a chance called certain", "v > 0.995 ?", "v > 1.5 ?"],
  ["a spring told by the whole record", "pct(s.known[T][SPRING])", "pct(s.hind[SPRING])"],
  ["a pillar over its dot", "top = Math.min(v, mix(v, s.hind[t], s.near))", "top = v"],
  ["a light that hangs between two quarters", "Math.round(span({ near: 1 }, box).T(x))", "span({ near: 1 }, box).T(x)"],
  ["a line a quarter too far", "edge = X(s.edge + 0.5)", "edge = X(s.edge + 1.5)"],
  ["a stop with two digits exchanged", "4535, 4579", "4355, 4579"],
  ["one predictor too many", "3, 3, 3, 3, 4, 4, 4, 4, 5", "3, 3, 4, 4, 4, 4, 4, 4, 5"],
  ["a failure told as a success", "(s.later < 0 ? \"then do worse", "(s.later < -0.2 ? \"then do worse"],
  ["an amber measured from nothing", "beam(x, Y(y), x, Y(s.f / 100),", "beam(x, Y(y), x, Y(0),"],
  ["an amber where nothing was lost", "owed = Math.max(0, s.f / 100 - y)", "owed = Math.abs(s.f / 100 - y)"],
  ["a dashed line that is not equal shares", "X(FULL), Y(FULL / 100),", "X(FULL), Y(FULL / 90),"],
  ["a penalty that nobody names", "`Penalised, ${WORDS[s.kept] || s.kept}", "`With ${WORDS[s.kept] || s.kept}"],
  ["nobody told what is forecast", "\"change in unemployment\"", "\"all that came after\""],
  ["the way without a penalty left unmarked", "\"no penalty, all 66\"", "\"all 66\""],
  ["a sentence of one line once the spring has passed", "And spring 2008 has risen from ${pct(s.after[SPRING])} to", "Spring 2008 now:"],
  ["points counted from the average", "lost = s.n - 100 * s.later", "lost = s.n"],
  ["points under the ring of the light", "Math.sqrt(Math.max(0, (25 * p.z) ** 2 - over * over))", "0"],
  ["a word where the fit is nothing", "k: s.f < 16 ? 0 : 1", "k: 1"],
  ["words under the ring where the forecast fails", "small ? \"worse than the average\" : \"worse than the plain average\"", "\"worse than the plain average\""],
  ["a long word over the pillars of 2001 on a small phone", "`${box.w < 300 ? \"all\" : \"later quarters\"} say ${pct(s.later)}`", "`later quarters say ${pct(s.later)}`"],
  ["a name in two lines where a phone lies down", "if (small) p.label(\"what\"", "if (small || box.h < 200) p.label(\"what\""],
  ["a scale that ends where the curve does", "low = -0.66", "low = -0.58"],
  ["a line through the name of the growth", "/ 8, 0, 1) });", "/ 8, 1, 1) });"],
  ["growth that belongs to nobody", "whose = fine ? \"US growth\" : \"US growth each quarter\"", "whose = fine ? \"growth\" : \"growth each quarter\""],
  ["years written under the moving foot", "half + (fine ? 30 : 36) * p.z", "half"],
  ["a finger that slides past the stops", "Math.round(sheet(box).F(x))", "Math.round(sheet(box).F(x) + 0.6)"],
  ["a light above the line over words that say below", "Math.round(sheet(box).F(x))", "sheet(box).F(x)"],
], "chances, recessions, shares and the penalty's path are those of statsmodels and numpy, and every pillar, dot and line is measured in fourteen rooms");
