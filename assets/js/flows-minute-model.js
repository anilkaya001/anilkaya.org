(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.minuteModel) return;
  const { F, isNum } = UI;

  const RULE = Object.freeze({ TIDE_MIN: 6, YEAR_MIN: 60, YEAR: 252, NAMES_MIN: 30, FAR: 2, TAIL: 0.0455003, TOP: 3, WINDOWS_MIN: 10, CURVE_MIN: 4, NEXT: 12, PART_MIN: 0.004, SESSION: 390 });
  const ROOT = Math.sqrt(RULE.YEAR);
  const TENORS = Object.freeze([["v1", 1], ["v5", 5], ["v7", 7], ["v14", 14], ["v30", 30], ["v60", 60], ["v90", 90], ["v180", 180], ["v365", 365]]);
  const ALIAS = Object.freeze({ SPXW: "SPX", NDXP: "NDX", RUTW: "RUT", VIXW: "VIX", MRUT: "RUT" });
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const isDay = (d) => typeof d === "string" && DAY.test(d);
  const col = (cols, name) => (Array.isArray(cols) ? cols.indexOf(name) : -1);
  const whole = (v) => (isNum(v) === null ? null : Number(v));

  function daySaid(d) {
    return isDay(d) ? WEEK[new Date(d + "T12:00:00Z").getUTCDay()] + " " + F.day(d) : null;
  }

  function tideFrom(day, rows) {
    const open = F.open(day), pts = [];
    if (open === null) return null;
    for (const [t, call, put] of rows) {
      const m = F.axis(t, day), c = whole(call), p = whole(put);
      if (m === null || c === null || p === null || m < open || m > open + RULE.SESSION) continue;
      if (!pts.length || m > pts[pts.length - 1].m) pts.push({ m, call: c, put: p, net: c - p });
    }
    return pts.length >= RULE.TIDE_MIN ? { day, open, close: open + RULE.SESSION, pts } : null;
  }

  function tideOf(live, pulse) {
    const a = live && live.tide && live.tide.status === "ok" && isDay(live.session) && Array.isArray(live.tide.t)
      ? tideFrom(live.session, live.tide.t.map((t, i) => [t, (live.tide.ncp || [])[i], (live.tide.npp || [])[i]])) : null;
    const b = pulse && pulse.tide && Array.isArray(pulse.tide.points) && isDay(pulse.sessionDate)
      ? tideFrom(pulse.sessionDate, pulse.tide.points.map((p) => [p.t, p.callPrem, p.putPrem])) : null;
    if (!a || !b) return a || b;
    return a.day > b.day || (a.day === b.day && a.pts.length >= b.pts.length) ? a : b;
  }

  function yearOf(ledger, tide) {
    const cols = ledger && ledger.status === "ok" ? ledger.cols : null, d = col(cols, "d"), n = col(cols, "net");
    if (d < 0 || n < 0 || !Array.isArray(ledger.days)) return null;
    const days = ledger.days.map((r) => ({ d: r[d], net: whole(r[n]) })).filter((r) => isDay(r.d) && r.net !== null && r.d < tide.day).slice(-(RULE.YEAR - 1));
    if (days.length < RULE.YEAR_MIN) return null;
    const last = tide.pts[tide.pts.length - 1].net;
    return { days, above: days.filter((r) => r.net > last).length, under: days.filter((r) => r.net < last).length, n: days.length };
  }

  const tideUsd = F.unit.of("moneyCompact", { dp: "short", signed: true });

  function sceneTide(p, ctx) {
    const tide = ctx.tide, last = tide.pts[tide.pts.length - 1], year = yearOf(p.ledger, tide);
    const less = year && year.above >= year.under, share = year ? (less ? year.above : year.under) / year.n : null;
    return {
      id: "tide", kind: "Net premium", href: "/flows/market/#view=tide", place: "Market", tide, year, at: last.m,
      figure: { unit: "money", short: true, v: last.net }, tone: last.net > 0 ? "up" : last.net < 0 ? "down" : "white",
      say: (year ? `${less ? "Below" : "Above"} ${F.pct(share, 0)} of the year\u2019s sessions` : "Calls less puts") + (ctx.done ? "." : ", so far."), share, less,
      note: `Calls ${tideUsd(last.call)}, puts ${tideUsd(last.put)}, ask side less bid side.`,
    };
  }

  function partsOf(r) {
    const x = F.askSplit(r);
    if (!x || (r.cp !== "C" && r.cp !== "P")) return null;
    return r.cp === "C" ? { up: x.ask, down: x.bid, flat: x.none } : { up: x.bid, down: x.ask, flat: x.none };
  }

  function moneyFrom(alerts, day) {
    if (!alerts || !Array.isArray(alerts.rows) || (alerts.session || alerts.sessionDate) !== day) return null;
    const by = new Map();
    let total = 0, n = 0;
    for (const r of alerts.rows) {
      const parts = r && typeof r.t === "string" ? partsOf(r) : null;
      if (!parts) continue;
      const t = Object.prototype.hasOwnProperty.call(ALIAS, r.t) ? ALIAS[r.t] : r.t;
      const prem = parts.up + parts.down + parts.flat, e = by.get(t) || { t, prem: 0, up: 0, down: 0, flat: 0, wins: [] };
      e.prem += prem; e.up += parts.up; e.down += parts.down; e.flat += parts.flat;
      e.wins.push({ prem, ...parts });
      by.set(t, e);
      total += prem; n += 1;
    }
    if (n < RULE.WINDOWS_MIN || !(total > 0)) return null;
    const names = [...by.values()].sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1));
    for (const e of names) e.wins.sort((a, b) => b.prem - a.prem);
    return { names, total, n, seen: Number.isInteger(alerts.seen) && alerts.seen >= n ? alerts.seen : null };
  }

  const listed = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);

  function sceneMoney(money) {
    const top = money.names.slice(0, RULE.TOP), share = top.reduce((s, e) => s + e.prem, 0) / money.total;
    return {
      id: "money", kind: "Flagged premium", href: "/flows/market/#view=floor", place: "Market", money,
      figure: { unit: "money", v: money.total }, tone: "white",
      say: `${listed(top.map((e) => e.t))} carried ${F.pct(share, 0)} of it.`,
      note: money.seen !== null && money.seen > money.n ? `The ${money.n} largest of ${money.seen} flagged windows.` : `${money.n} flagged windows.`,
    };
  }

  function movesFrom(p, day) {
    const out = [], u = p.universe, s = p.strips;
    const push = (t, chg, iv, rd) => { if (typeof t === "string" && chg !== null && iv !== null && iv > 0) out.push({ t, chg, z: chg / (iv / ROOT), fresh: rd === 0 }); };
    if (u && u.sessionDate === day && u.cols && Array.isArray(u.t)) {
      const un = u.units || {}, get = (c, i) => { const v = (u.cols[c] || [])[i], k = un[c] && un[c][1]; return isNum(v) === null || !k ? null : v / k; };
      u.t.forEach((t, i) => push(t, get("chg", i), get("iv30p", i), get("rd", i)));
      return out.length ? { basis: "nightly", rows: out } : null;
    }
    if (s && s.session === day && Array.isArray(s.fields) && s.rows) {
      const c = col(s.fields, "chg"), v = col(s.fields, "iv30p");
      if (c < 0 || v < 0) return null;
      for (const [t, r] of Object.entries(s.rows)) push(t, isNum(r[c]), isNum(r[v]), null);
      return out.length ? { basis: "live", rows: out } : null;
    }
    return null;
  }

  function sceneMoves(moves) {
    const far = moves.rows.filter((r) => Math.abs(r.z) >= RULE.FAR), usual = Math.round(moves.rows.length * RULE.TAIL), fresh = far.filter((r) => r.fresh).length;
    return {
      id: "moves", kind: "Names past two implied days", href: "/flows/moves/", place: "Moves", moves, far: far.length, usual,
      figure: { unit: "int", v: far.length }, tone: "white",
      say: `${usual} of ${moves.rows.length} would be usual.`,
      note: fresh ? `${fresh} of them had just reported.` : moves.basis === "live" ? "Names read live this session." : "Each move over its own implied day.",
    };
  }

  function pickOne(moves, money) {
    const flagged = new Map((money ? money.names : []).map((e) => [e.t, e.prem]));
    const far = moves.rows.filter((r) => Math.abs(r.z) >= RULE.FAR), both = far.filter((r) => flagged.has(r.t));
    const pool = both.length ? both : far.length ? far : moves.rows;
    const best = pool.slice().sort((a, b) => (both.length ? flagged.get(b.t) - flagged.get(a.t) : Math.abs(b.z) - Math.abs(a.z)) || (a.t < b.t ? -1 : 1))[0];
    return best ? { ...best, prem: flagged.has(best.t) ? flagged.get(best.t) : null, rule: both.length ? "flagged" : "largest" } : null;
  }

  function closesOf(card, day, move) {
    const c = card && card.panels && card.panels.context, rows = c && Array.isArray(c.candles) ? c.candles : [], out = [];
    for (const r of rows) {
      const [d, , hi, lo, cl, vol] = r || [];
      if (isDay(d) && d <= day && isNum(cl) !== null && cl > 0) out.push({ d, hi: isNum(hi), lo: isNum(lo), c: cl, vol: isNum(vol) });
    }
    if (out.length && out[out.length - 1].d < day && move) {
      const from = out[out.length - 1].c, c1 = from * (1 + move.chg);
      out.push({ d: day, hi: null, lo: null, c: c1, vol: null });
    }
    return out.slice(-RULE.YEAR);
  }

  function sceneOne(one, card, day) {
    const year = closesOf(card, day, one);
    if (year.length < RULE.YEAR_MIN) return null;
    const prev = year[year.length - 2].c, day1 = Math.abs(one.chg / one.z);
    return {
      id: "one", kind: one.t, t: one.t, href: "/flows/ticker/?t=" + encodeURIComponent(one.t), place: one.t, year, prev, implied: day1, z: one.z,
      figure: { unit: "pct", v: one.chg, dp: 1, signed: true }, tone: one.chg > 0 ? "up" : one.chg < 0 ? "down" : "white",
      say: `${one.t} moved ${F.px(Math.abs(one.z), 1)} of its implied days${one.prem === null ? "" : ", with " + F.money(one.prem) + " flagged"}.`,
      note: one.rule === "flagged" ? "Most flagged premium past two implied days." : "The largest move in implied days.",
    };
  }

  function sceneFear(vol, card, day) {
    const v = vol && vol.session === day && vol.index && vol.index.SPY && vol.index.SPY.status === "ok" ? vol.index.SPY : null;
    const rows = card && card.panels && card.panels.volContext && card.panels.volContext.ivRank && Array.isArray(card.panels.volContext.ivRank.rows) ? card.panels.volContext.ivRank.rows : [];
    const held = !v && card && card.sessionDate === day ? rows.find((r) => r && r.date === day) || null : null;
    if (!v && !held) return null;
    const curve = v ? TENORS.map(([k, d]) => ({ d, v: isNum(v[k]) })).filter((x) => x.v !== null && x.v > 0)
      : (card.engine && Array.isArray(card.engine.expiries) ? card.engine.expiries : []).map((x) => ({ d: isNum(x.dte), v: x.smile ? isNum(x.smile.atmIv) : null })).filter((x) => x.d !== null && x.v !== null && x.v > 0);
    const now = isNum(v ? v.iv30 : held.vol), rank = isNum(v ? v.ivRank : held.rank1y), rv = isNum(v ? v.rv : card.x && card.x.vol ? card.x.vol.rv21 : null);
    if (curve.length < RULE.CURVE_MIN || now === null) return null;
    const past = rows.filter((r) => r && isDay(r.date) && r.date < day && isNum(r.vol) !== null && r.vol > 0).map((r) => ({ d: r.date, v: r.vol }));
    return {
      id: "fear", kind: "SPY 30-day volatility", href: "/flows/ticker/?t=SPY", place: "SPY", curve, past, now, rank, rv,
      figure: { unit: "pct", v: now, dp: 1 }, tone: "ice",
      say: rank === null ? "Implied volatility by days to expiry." : `Rank ${Math.round(rank)} of 100 in its year.`,
      note: rv === null ? "Implied by at-the-money options." : `SPY itself moved at ${F.pct(rv, 1)} over 20 sessions.`,
    };
  }

  function stepsOf(card, day) {
    const e = card && card.engine && Array.isArray(card.engine.expiries) ? card.engine.expiries : [], out = [];
    let w0 = 0, s0 = 0, from = card && card.engine ? card.engine.asOf : null;
    for (const x of e) {
      const iv = x && x.smile ? isNum(x.smile.atmIv) : null, T = isNum(x && x.T), n = x && x.sessions;
      if (!isDay(x && x.expiry) || iv === null || T === null || !Number.isInteger(n) || n <= s0) continue;
      const w = iv * iv * T, k = n - s0, per = w > w0 ? Math.sqrt((w - w0) / k) : null;
      if (x.expiry > day) out.push({ from, to: x.expiry, k, sd: per });
      w0 = w; s0 = n; from = x.expiry;
    }
    return out;
  }

  const MACRO = [[/\bFOMC|FED(ERAL)? FUNDS|RATE DECISION/i, "Fed"], [/\bCPI\b|CONSUMER PRICE/i, "CPI"], [/\bPCE\b/i, "PCE"], [/PAYROLL|EMPLOYMENT SIT|JOBS? REPORT/i, "Jobs"], [/\bGDP\b/i, "GDP"], [/\bPPI\b|PRODUCER PRICE/i, "PPI"], [/JOBLESS|INITIAL CLAIMS/i, "Claims"], [/RETAIL SALES/i, "Retail sales"], [/CONFIDENCE|SENTIMENT/i, "Confidence"], [/\bISM\b/i, "ISM"]];

  function sceneNext(card, events, day) {
    const steps = stepsOf(card, day).slice(0, RULE.NEXT), single = steps.filter((s) => s.k === 1 && s.sd !== null);
    if (single.length < 2) return null;
    const top = single.reduce((a, b) => (b.sd > a.sd ? b : a)), last = steps[steps.length - 1].to, marks = new Map();
    const put = (d, kind, text) => { if (!isDay(d) || d <= day || d > last) return; const m = marks.get(d) || { macro: [], names: [] }; if (!m[kind].includes(text)) m[kind].push(text); marks.set(d, m); };
    const macro = events && events.macro && Array.isArray(events.macro.rows) ? events.macro.rows : [];
    for (const r of macro) { const hit = MACRO.find(([re]) => re.test(String(r && r.event))); if (hit) put(r.day, "macro", hit[1]); }
    for (const r of events && Array.isArray(events.rows) ? events.rows : []) if (r && typeof r.t === "string") put(r.d, "names", r.t);
    return {
      id: "next", kind: "SPY\u2019s largest day ahead", href: "/flows/events/", place: "Events", steps, marks: [...marks].map(([d, m]) => ({ d, ...m })), top,
      figure: { unit: "move", v: top.sd, dp: 2 }, tone: "white",
      say: `Options price it on ${daySaid(top.to)}.`,
      note: "One standard deviation, from at-the-money options.",
    };
  }

  function sceneMine(list, moves) {
    const want = new Set(list || []);
    if (!want.size || !moves) return null;
    const rows = moves.rows.filter((r) => want.has(r.t)).sort((a, b) => b.z - a.z);
    if (!rows.length) return null;
    const far = rows.filter((r) => Math.abs(r.z) >= 1).length;
    return {
      id: "mine", kind: "Your names past one implied day", href: "/flows/watch/", place: "Watchlist", rows, private: true,
      figure: { unit: "int", v: far }, tone: "white",
      say: `${rows[0].t} rose most, ${rows[rows.length - 1].t} fell most.`,
      note: "Your list stays in this browser.",
    };
  }

  function model(p, now) {
    const tide = tideOf(p.live, p.pulse);
    if (!tide) return { day: null, scenes: [], why: "No session\u2019s tide is held." };
    const day = tide.day, clock = F.axis(now, day), last = tide.pts[tide.pts.length - 1].m;
    const done = clock === null || clock >= tide.close || last >= tide.close;
    const ctx = { tide, done }, money = moneyFrom(p.alerts, day), moves = movesFrom(p, day);
    const one = moves && moves.rows.length >= RULE.NAMES_MIN ? pickOne(moves, money) : null;
    const scenes = [sceneTide(p, ctx)];
    if (money) scenes.push(sceneMoney(money));
    if (moves && moves.rows.length >= RULE.NAMES_MIN) scenes.push(sceneMoves(moves));
    const lone = one && p.card && p.card.ticker === one.t ? sceneOne(one, p.card, day) : null;
    if (lone) scenes.push(lone);
    const fear = sceneFear(p.vol, p.spy, day), next = sceneNext(p.spy, p.events, day), mine = sceneMine(p.list, moves);
    for (const x of [fear, next, mine]) if (x) scenes.push(x);
    return { day, said: daySaid(day), done, at: last, one: one ? one.t : null, scenes, why: null };
  }

  function figureText(f) {
    if (!f) return F.money(null);
    if (f.unit === "money") return f.short ? tideUsd(f.v) : F.money(f.v, f.v < 0);
    if (f.unit === "pct") return F.pct(f.v, f.dp, !!f.signed);
    if (f.unit === "move") return "\u00b1" + F.pct(f.v, f.dp);
    return F.int(f.v);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { minuteModel: Object.freeze({ model, tideOf, yearOf, moneyFrom, movesFrom, pickOne, stepsOf, closesOf, daySaid, figureText, RULE }) }));
})();
