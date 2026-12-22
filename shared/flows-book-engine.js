import { calendarDays, closeUtcMs, etDayOf, isSession } from "./flows-quant-time.js";
import { BOOK_SIM, makeRun, openBook } from "./flows-book-sim.js";
import { BOOK_VALUE, ROUGH_MARKS, bounded, clockAt, costOf, exerciseBefore, exercisePays, greeksAt, legAt, legMarks, multOf, onFloor, positionValue, priceAt, sessionBefore, timeOf } from "./flows-book-value.js";
import { bookEnds, positionEnds } from "./flows-book-ends.js";
import { countBelow, driversOf, farWins, greeksOf, gridOf, otherOf, pastOf, rangesOf, reachOf, recordOf, tailOf, thetaTo, winsOf } from "./flows-book-risk.js";

export const BOOK_ENGINE = Object.freeze({ PAST: BOOK_SIM.SESSIONS, SHOCK: "none", SHOCKS: Object.freeze(["down", "none", "up", "moves"]) });

const firstEnd = (legs) => legs.filter((l) => l.y !== "S").map((l) => l.x).sort()[0] || null;

export function eventsOf(book) {
  const at = new Map(book.days.map((d, j) => [d, j])), out = [], held = new Map();
  for (const p of book.live) {
    held.set(p.name, true);
    for (const l of p.legs) {
      if (l.y === "S" || !at.has(l.x)) continue;
      const t = book.names[p.name].t, had = out.find((e) => e.kind === "expiry" && e.t === t && e.day === l.x);
      if (had) { if (!had.of.includes(p.i)) had.of.push(p.i); } else out.push({ kind: "expiry", t, day: l.x, j: at.get(l.x), of: [p.i] });
    }
  }
  for (const i of held.keys()) {
    const { t, rec } = book.names[i], ev = rec.ev, dv = rec.dv;
    if (book.names[i].report) out.push({ kind: "report", t, day: ev.r, j: at.get(ev.r), said: ev.d, when: ev.w, how: ev.s, sure: ev.ok === true });
    if (dv && at.has(dv.d)) out.push({ kind: "ex", t, day: dv.d, j: at.get(dv.d), sure: dv.k === "declared" });
  }
  const order = { expiry: 0, report: 1, ex: 2 };
  return out.sort((a, b) => a.j - b.j || order[a.kind] - order[b.kind] || (a.t < b.t ? -1 : 1));
}

function nextOf(book, p) {
  const { t, rec, model } = book.names[p.name], day = book.clock.day, end = firstEnd(p.legs), list = [], { ev } = rec;
  if (end) list.push({ kind: "expiry", t, day: end, sure: true });
  if (ev && ev.r && ev.d && model.ev && model.ev.T > timeOf(model, book.clock.ms)) list.push({ kind: "report", t, day: ev.d, when: ev.w, sure: ev.ok === true });
  if (rec.dv && rec.dv.d > day && rec.dv.k === "declared") list.push({ kind: "ex", t, day: rec.dv.d, sure: true });
  return list.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))[0] || null;
}

function watchOf(book, p) {
  const { rec, model, S0 } = book.names[p.name], { ms } = book.clock, day = etDayOf(ms), now = timeOf(model, ms), out = [];
  p.legs.forEach((l, leg) => {
    if (l.y === "S") return;
    const short = p.n * l.q < 0, pays = exercisePays(l, S0);
    if (l.x === day) { out.push({ kind: "today", leg, short, pays, day }); return; }
    if (!short || !(pays > 0)) return;
    const ex = l.y === "C" && rec.dv ? exerciseBefore(rec.dv, l.x, day) : null;
    if (ex) out.push({ kind: "ex", leg, short, pays, ...ex, sure: ex.by !== null });
    if (l.y === "P" && onFloor(legAt(model, l, now), l, S0)) out.push({ kind: "deep", leg, short, pays, day: null });
  });
  return out;
}

const sessionOn = (ms) => { const d = etDayOf(ms); return isSession(d) ? d : sessionBefore(d); };

export function changeOf(book, seen) {
  const on = seen === null ? book.live.map((p) => book.names[p.name].rec.at).sort().pop() || book.clock.day : sessionOn(seen), before = book.pack.dates.filter((d) => d < on), prior = before[before.length - 1] || null;
  return { on, prior, whole: prior === sessionBefore(on) };
}

const monthOf = (model, t) => model.units(t + 30 / 365) - model.units(t);
const liftAt = ({ rec, model }, day) => (rec.u > 0 && day === sessionBefore(rec.at) ? bounded(Math.log(rec.u) + 0.5 * Math.log(monthOf(model, 0) / monthOf(model, timeOf(model, closeUtcMs(day))))) : 0);

export function sheetOf(book, prices = {}, seen = book.live.some((p) => prices[book.names[p.name].t] > 0) ? book.clock.ms : null) {
  const greeks = greeksOf(book), theta = thetaTo(book), change = changeOf(book, seen), { prior } = change, at = prior === null ? -1 : book.pack.dates.indexOf(prior), until = Math.min(book.clock.ms, closeUtcMs(change.on)), rows = [], ends = [];
  book.live.forEach((p, k) => {
    const a = book.names[p.name], asWas = { ...a.model, lift: liftAt(a, prior) }, t0 = timeOf(a.model, book.clock.ms), cost = costOf(p.pos), end = firstEnd(p.legs), was = at < 0 ? null : a.rec.c[at], since = p.pos.o || null, later = since !== null && since > change.on, fresh = !later && since !== null && (prior === null || since > prior);
    const held = p.pos.legs.filter((l) => l.y === "S" || closeUtcMs(l.x) > closeUtcMs(prior || book.clock.day)), done = p.ended.filter((l) => !held.some((h) => h.y === l.y && h.k === l.k && h.x === l.x && h.q === l.q));
    const before = later ? null : fresh ? cost : was > 0 ? positionValue(asWas, { n: p.n, legs: held }, was, timeOf(a.model, closeUtcMs(prior))) + done.reduce((s, l) => s + (l.S === null ? 0 : p.n * l.q * multOf(l) * exercisePays(l, l.S)), 0) : null;
    const then = until === book.clock.ms ? book.value0[k] : p.cash + positionValue(a.model, { n: p.n, legs: p.legs }, a.S0, timeOf(a.model, until));
    const legs = p.legs.map((l) => { const c = legAt(a.model, l, t0), g = greeksAt(c, l, a.S0); return { q: l.q, y: l.y, k: l.k, x: l.x, each: priceAt(c, l, a.S0), iv: l.y === "S" ? null : c.sigma, delta: g.delta, value: p.n * l.q * multOf(l) * priceAt(c, l, a.S0), marks: legMarks(a.model, l), floor: onFloor(c, l, a.S0) }; });
    const own = { t: a.t, n: p.n, legs: p.legs, cash: p.cash, cost, part: !p.whole };
    ends.push(own);
    rows.push({
      i: p.i, t: a.t, px: a.S0, live: prices[a.t] > 0, from: a.rec.at, old: a.rec.s < book.pack.session, value: book.value0[k], cost, profit: cost === null || !p.whole ? null : book.value0[k] - cost, part: !p.whole, fresh, later, day: before === null ? null : then - before,
      dollars: greeks.each[k].dollars, market: greeks.each[k].market, bend: greeks.each[k].bend, vega: greeks.each[k].vega, theta: theta.each[k], report: theta.reports[k], end, left: end ? calendarDays(etDayOf(book.clock.ms), end) : null, next: nextOf(book, p), watch: watchOf(book, p),
      rough: legs.some((l) => l.marks.some((m) => ROUGH_MARKS.includes(m))), ended: p.ended.map((l) => ({ q: l.q, y: l.y, k: l.k, x: l.x, S: l.S, each: l.S === null ? null : exercisePays(l, l.S) })), cash: p.cash, legs, ends: positionEnds(own),
    });
  });
  const priced = rows.filter((r) => r.profit !== null), dayed = rows.filter((r) => !r.later), sum = (list, key) => list.reduce((s, r) => s + r[key], 0), froms = rows.map((r) => book.names[book.live[rows.indexOf(r)].name].rec.s).sort();
  return {
    clock: { ...book.clock }, measure: book.measure, session: book.pack.session, since: froms.length ? [froms[0], froms[froms.length - 1]] : null, days: book.days, along: book.along, next: book.next, at: book.at, horizon: book.horizon, market: book.market < 0 ? null : book.names[book.market].t,
    value: book.total0, cost: priced.length ? sum(priced, "cost") : null, profit: priced.length ? sum(priced, "profit") : null, priced: priced.length, held: rows.length, rough: rows.filter((r) => r.rough).length,
    day: dayed.length && dayed.every((r) => r.day !== null) ? sum(dayed, "day") : null, change, rows, idle: book.idle, notes: book.notes, events: eventsOf(book), past: pastOf(book, BOOK_ENGINE.PAST),
    theta: { day: theta.day, gap: theta.gap, sum: theta.sum, report: theta.report }, greeks: { dollars: greeks.dollars, market: greeks.market, bend: greeks.bend, bendMarket: greeks.bendMarket, vega: greeks.vega },
    names: [...new Set(rows.map((r) => r.t))].sort(), ends: book.idle.length ? null : bookEnds(ends),
  };
}

export function gridFor(book, { driver = null, shock = BOOK_ENGINE.SHOCK } = {}) {
  const lead = driver || (book.market < 0 ? (book.names[0] || {}).t : book.names[book.market].t), grid = lead ? gridOf(book, { driver: lead, shock }) : null;
  return grid && { driver: lead, shock, day: grid.day, moves: [...grid.moves], total: grid.total, rows: book.live.map((p, k) => ({ i: p.i, v: grid.rows[k] })) };
}

export function fieldOf(run, far = new Map()) {
  const { book, total, posH, horizonNode: H, done } = run, floor = (t) => countBelow(t.sorted, Math.max(0.5, Math.abs(t.var) * 0.002) - t.var) / done, tail = tailOf(total[H].subarray(0, done), posH.map((x) => x.subarray(0, done)));
  return {
    done, size: run.size, nodes: book.at.map((j) => ({ j, day: book.days[j], at: book.along[j] })), horizon: H,
    sorted: total.map((x) => Float32Array.from(x.subarray(0, done)).sort()),
    tail: { var: tail.var, es: tail.es, often: floor(tail), parts: book.live.map((p, k) => ({ i: p.i, es: tail.parts[k].es })) },
    drivers: driversOf(run), wins: winsOf(run, far).map((w, k) => ({ i: book.live[k].i, ...w })),
  };
}

const otherMeasure = (m) => (m === "options" ? "history" : "options");
const bothRead = (book) => book.live.every((p) => book.names[p.name].model.nodes.length > 0);

const turned = (was, now) => was.day !== now.day || (was.left > 0) !== (now.left > 0);

export function createDesk(post, later = (f) => setTimeout(f, 0)) {
  let turn = 0, trial = 0, pack = null, book = null, view = { driver: null, shock: BOOK_ENGINE.SHOCK };
  const open = (m) => openBook({ pack, positions: m.positions, clock: clockAt(m.now), prices: m.prices || {}, measure: m.measure, horizon: m.horizon });
  const say = (kind, id, body, buffers = []) => post({ kind, id, ...body }, buffers);

  function run(m) {
    const tried = m.trial === true, mine = tried ? ++trial : ++turn, current = () => mine === (tried ? trial : turn), paths = m.paths || BOOK_SIM.PATHS;
    if (m.pack) pack = m.pack;
    const own = open(m);
    if (!tried) { book = own; trial++; }
    say("sheet", m.id, { sheet: sheetOf(own, m.prices || {}, m.seen), grid: gridFor(own, view), trial: tried });
    if (!own.live.length) return;
    const work = makeRun(own, { paths });
    const show = (far, last) => { const field = fieldOf(work, far); say("field", m.id, { field, last, trial: tried }, field.sorted.map((s) => s.buffer)); };
    work.step();
    show(new Map(), false);
    const more = [
      () => { say("more", m.id, { reach: reachOf(work) }); return false; },
      () => { say("more", m.id, { record: recordOf(own) }); return false; },
      ...(bothRead(own) ? [(() => { let job = null; return () => { job = job || otherOf(open({ ...m, measure: otherMeasure(own.measure) })); if (job.step()) return true; say("more", m.id, { other: job.table() }); return false; }; })()] : [() => { say("more", m.id, { other: null }); return false; }]),
      (() => { let ranges = null; return () => { ranges = ranges || rangesOf(own); if (ranges.step()) return true; say("more", m.id, { range: ranges.table() }); return false; }; })(),
    ];
    const rest = () => { if (!current() || !more.length) return; if (!more[0]()) more.shift(); later(rest); };
    const end = () => { if (!current()) return; show(farWins(own, { every: own.measure !== "history" }), true); if (!tried && m.more !== false) later(rest); };
    const tick = () => { if (!current()) return; if (work.done < work.size) { work.step(); later(tick); } else end(); };
    later(tick);
  }

  return {
    handle(m) {
      try {
        if (m.kind === "run") run(m);
        else if (m.kind === "mark" && pack) {
          const was = book && book.clock;
          book = open(m);
          say("sheet", m.id, { sheet: sheetOf(book, m.prices || {}, m.seen), grid: gridFor(book, view), mark: true, turned: !!was && turned(was, book.clock) });
        }
        else if (m.kind === "price") {
          if (m.pack) pack = m.pack;
          const priced = openBook({ pack, positions: m.positions, clock: clockAt(m.now), prices: m.prices || {}, nodes: [] });
          say("price", m.id, { each: m.positions.map((p, i) => { const k = priced.live.findIndex((l) => l.i === i); return k < 0 ? null : priced.value0[k] / (p.n * (p.f === "shares" ? 1 : BOOK_VALUE.LOT)); }) });
        }
        else if (m.kind === "grid" && book) { view = { driver: m.driver, shock: m.shock }; say("grid", m.id, { grid: gridFor(book, view) }); }
        else if (m.kind === "stop") { turn++; trial++; }
        else if (m.kind === "untry") trial++;
      } catch (error) { if (m.trial) trial++; else turn++; say("fault", m.id, { why: error instanceof RangeError ? "range" : "engine", trial: m.trial === true }); }
    },
  };
}
