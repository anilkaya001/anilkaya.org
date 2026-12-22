(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.boardsModel) return;
  const { F } = UI;

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const isDay = (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d);
  const unread = (f) => Boolean(f && f.__unreadable === true);
  const ok = (f) => (f && typeof f === "object" && f.status !== "pending" && f.status !== "unavailable" && !unread(f) ? f : null);
  const usdS = F.unit.of("moneyCompact", { dp: "short", signed: true });
  const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const weekday = (d) => (isDay(d) ? WEEK[new Date(d + "T12:00:00Z").getUTCDay()] : null);
  const times = (n, one, many) => F.int(n) + " " + (n === 1 ? one : many || one + "s");
  const YEAR = Math.sqrt(252);
  const SHORT = Object.freeze({ "Consumer Cyclical": "Cyclicals", "Consumer Defensive": "Defensives", "Communication Services": "Communications", "Financial Services": "Financials", "Basic Materials": "Materials", "Real Estate": "Real estate", Healthcare: "Health care" });
  const short = (name) => SHORT[name] || name;

  const VIEWS = Object.freeze({ long: 1, short: -1, watch: 0 });
  const WORD = Object.freeze({ long: "bullish", short: "bearish" });

  function median(values) {
    const v = values.filter((x) => num(x) !== null).sort((a, b) => a - b), m = v.length >> 1;
    return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null;
  }

  function table(u) {
    const own = ok(u), at = new Map();
    if (!own || !Array.isArray(own.t) || !own.cols) return { at: () => null, has: () => false, day: null, pct: () => null };
    own.t.forEach((t, i) => at.set(String(t).toUpperCase(), i));
    const get = (t, k) => { const i = at.get(t), c = own.cols[k], unit = own.units && own.units[k]; if (i === undefined || !Array.isArray(c) || num(c[i]) === null) return null; return c[i] / (Array.isArray(unit) && unit[1] > 0 ? unit[1] : 1); };
    const orders = new Map();
    const pct = (t, k) => {
      const v = get(t, k);
      if (v === null) return null;
      if (!orders.has(k)) orders.set(k, own.t.map((q) => get(String(q).toUpperCase(), k)).filter((x) => x !== null).sort((a, b) => a - b));
      const s = orders.get(k);
      let lo = 0, hi = s.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] <= v) lo = m + 1; else hi = m; }
      return s.length < 20 ? null : Math.max(0, lo - 1) / (s.length - 1);
    };
    const sector = (t) => { const i = at.get(t), k = i === undefined || !Array.isArray(own.sec) ? null : own.sec[i]; return Number.isInteger(k) && Array.isArray(own.sectors) ? own.sectors[k] || null : null; };
    return { at: get, has: (t) => at.has(t), day: own.sessionDate || null, pct, sector, names: own.t };
  }

  function strips(D) {
    const s = ok(D.strips), f = s && Array.isArray(s.fields) ? s.fields : [], day = s ? s.session || s.sessionDate || null : null;
    const get = (t, k) => { const r = s && s.rows ? s.rows[t] : null, i = f.indexOf(k); return Array.isArray(r) && i >= 0 ? num(r[i]) : null; };
    return { get, day, has: (t) => Boolean(s && s.rows && Array.isArray(s.rows[t])), at: s && s.fresh ? s.fresh.readAt : null };
  }

  const stateOf = (f) => (f && f.__ff && typeof f.__ff.stateAt === "function" ? f.__ff.stateAt() : null), lapsed = (f) => stateOf(f) === "stale";
  function prices(stream, stored) {
    const fit = (b) => { const own = ok(b); return own && !lapsed(own) && Array.isArray(own.fields) && own.rows && typeof own.rows === "object" ? own : null; }, a = fit(stream), b = fit(stored), day = (q) => q.session || q.sessionDate || "";
    if (!a || !b) return a || b;
    if (day(a) !== day(b)) return day(a) > day(b) ? a : b;
    const at = a.fields.map((k) => b.fields.indexOf(k)), rows = Object.assign({}, a.rows);
    for (const [t, r] of Object.entries(b.rows)) if (!Array.isArray(rows[t]) && Array.isArray(r)) rows[t] = at.map((i) => (i < 0 ? null : r[i]));
    return Object.assign({}, a, { rows });
  }

  const sideOf = (v, band) => (num(v) === null || Math.abs(v) <= band ? 0 : v > 0 ? 1 : -1);

  function collect(D) {
    const all = ["long", "short", "watch"].map((k) => ok(D[k])).filter((b) => b && Array.isArray(b.rows)), T = ok(D.track), U = table(D.uni), S = strips(D);
    const day = all.map((b) => b.sessionDate).filter(isDay).sort().pop() || (T && isDay(T.sessionDate) ? T.sessionDate : null), books = all.filter((b) => b.sessionDate === day);
    const rows = new Map(), ideas = new Map(), early = new Set();
    for (const b of books) for (const r of b.rows) if (r && typeof r.t === "string" && !rows.has(r.t)) { rows.set(r.t, r); if (!(num(b.v) >= 2)) early.add(r.t); }
    const I = ok(D.ideas);
    for (const r of (I && I.sessionDate === day && Array.isArray(I.rows) ? I.rows : [])) if (r && r.t && !ideas.has(r.t)) ideas.set(r.t, r);
    const first = books[0] || null;
    const band = first && num(first.deadBand) !== null ? first.deadBand : T && num(T.deadBand) !== null ? T.deadBand : 0;
    const track = new Map(), n = T && Array.isArray(T.sessions) ? T.sessions.length : 0, fits = Boolean(T && n && T.sessionDate === day);
    for (const x of (T && Array.isArray(T.names) ? T.names : [])) if (x && x.t) track.set(String(x.t).toUpperCase(), x);
    const live = Boolean(S.day && day && S.day > day), scored = [], gone = ok(D.uni) ? F.elapsed(D.uni.sessionDate, D.uni.ahead, live ? S.day : D.uni.sessionDate) : null;
    const running = typeof D.running === "function" ? D.running : () => null, names = new Set(rows.keys());
    if (fits) for (const [t, x] of track) if (x.lastAt === n - 1 && num(x.last) !== null) names.add(t);

    function build(t) {
      const row = rows.get(t) || null, x = track.get(t) || null, hist = x && Array.isArray(x.s) ? x.s.map(num) : [], now = fits && x && x.lastAt === n - 1 ? num(x.last) : null;
      const s = row && num(row.s) !== null ? row.s : now, prev = fits && hist.length === n && n > 1 ? hist[n - 2] : null, side = sideOf(s, band);
      const on = live && S.has(t), px = on ? S.get(t, "px") : null, iv = on ? S.get(t, "iv30p") : U.at(t, "iv30p"), idea = row && row.idea ? row.idea : ideas.get(t) || null, ed = U.at(t, "ed"), flow = num(running(t, day));
      const chg = px !== null ? S.get(t, "chg") : row && num(row.chg) !== null ? row.chg : U.at(t, "chg"), im = iv !== null && iv > 0 ? iv / YEAR : null;
      return {
        t, s, prev, side, hist, crossed: side !== 0 && fits && sideOf(prev, band) !== side, run: runOf(hist, band), row, rank: null,
        isNew: row ? row.nw === true : null, dr: row ? num(row.dr) : null,
        lit: px !== null, px: px !== null ? px : row && num(row.px) !== null ? row.px : U.at(t, "px"), chg,
        im, z: chg === null || im === null || (live && px === null) ? null : chg / im, today: flow !== null ? flow : on ? S.get(t, "net") : null, flowing: flow !== null, net: row ? num(row.netPrem) : null, share: U.day === day ? U.at(t, "tilt") : null,
        fam: row && row.fam && typeof row.fam === "object" ? (early.has(t) ? { F: row.fam.F, P: row.fam.P, D: row.fam.D } : row.fam) : null, agree: row ? num(row.cnv) : null, breadth: row ? num(row.bth) : null,
        hm: row ? num(row.hm) : null, hr: row ? num(row.hr) : null, regime: row && (row.gRegime === "short" || row.gRegime === "long") ? row.gRegime : null,
        ivr: row && num(row.ivr) !== null ? row.ivr : null, ivp: U.at(t, "ivp") === null ? null : U.at(t, "ivp") / 100, si: U.pct(t, "si"), siRaw: U.at(t, "si"), vrp: U.pct(t, "vrp"),
        days: row && num(row.edte) !== null ? row.edte : null, report: row && isDay(row.ed) ? row.ed : null, ed, ahead: ed === null || gone === null || ed < gone ? null : ed - gone,
        spark: row && typeof row.spark === "string" ? row.spark : null, w52: row ? num(row.w52) : null, idea: idea ? (typeof idea === "string" ? idea : idea.structure || null) : null,
        sector: row && row.sector ? row.sector : U.sector ? U.sector(t) : null, known: Boolean(row || x || U.has(t) || S.has(t)),
      };
    }
    for (const t of names) { const r = build(t); if (r.s !== null) scored.push(r); }
    scored.sort((a, b) => b.s - a.s || order(a) - order(b) || (a.t < b.t ? -1 : 1));
    const up = scored.filter((r) => r.side > 0), down = scored.filter((r) => r.side < 0).sort((a, b) => a.s - b.s || order(a) - order(b) || (a.t < b.t ? -1 : 1));
    up.forEach((r, i) => { r.rank = i + 1; });
    down.forEach((r, i) => { r.rank = i + 1; });
    const own = (k, f) => { const b = books.find((q) => q.side === k); return b ? num(b[f]) : null; }, shown = { long: up.length, short: down.length }, pool = Object.fromEntries(["long", "short"].map((k) => [k, fits ? shown[k] : Math.max(shown[k], own(k, "cleared") || 0)]));
    return { day, band, pool, total: fits ? scored.length : Math.max(scored.length, own("long", "scored") || 0, own("short", "scored") || 0), flows: scored.some((r) => r.flowing), scored, up, down, moves: scored.some((r) => r.dr !== null || r.isNew === true), inside: scored.filter((r) => r.side === 0), fits, sessions: n, prevDay: fits && n > 1 && T.sessions[n - 2] ? T.sessions[n - 2].d : null, live, liveDay: S.day, liveAt: S.at, liveNow: live && [null, "live"].includes(stateOf(ok(D.strips))), horizon: first && num(first.horizonSessions), hz: ok(D.uni) && Number.isInteger(D.uni.hz) ? D.uni.hz : null, uni: U, build, at: first ? first.generatedAt : null, days: T && Array.isArray(T.sessions) ? T.sessions.map((q) => q.d) : [] };
  }
  const order = (r) => (r.row && num(r.row.r) !== null ? r.row.r : 1e6);

  function runOf(hist, band) {
    let n = 0;
    const last = hist.length ? sideOf(hist[hist.length - 1], band) : 0;
    if (!last) return null;
    for (let i = hist.length - 1; i >= 0 && sideOf(hist[i], band) === last; i--) n++;
    return n;
  }

  function said(m, view) {
    const own = view === "long" ? m.up : m.down, n = m.total;
    if (!m.scored.length) return null;
    if (!own.length) return "No name leans " + WORD[view] + " tonight.";
    if (m.pool[view] > own.length) return "The strongest " + F.int(own.length) + " of " + F.int(m.pool[view]) + " names that lean " + WORD[view] + ".";
    const crossed = own.filter((r) => r.crossed).length;
    return F.int(own.length) + " of " + F.int(n) + " names lean " + WORD[view] + (m.fits && m.sessions > 1 ? "; " + (crossed ? F.int(crossed) + (crossed === 1 ? " was" : " were") + " not a session ago." : "all of them were a session ago.") : ".");
  }

  function facts(m, view) {
    const own = view === "long" ? m.up : m.down, known = own.filter((r) => r.regime), short = known.filter((r) => r.regime === "short").length, prem = own.filter((r) => r.net !== null), against = own.filter((r) => r.share !== null && Math.sign(r.share) === -r.side).length, shares = own.filter((r) => r.share !== null).length;
    const net = prem.reduce((a, r) => a + r.net, 0), mid = median(own.map((r) => r.s)), run = own.length > 0 && own.every((r) => r.flowing), sum = run ? own.reduce((a, r) => a + r.today, 0) : null;
    return [
      { k: "Median score", v: mid === null ? null : F.signed(Math.round(mid)), of: null, tone: mid },
      run ? { k: "Net premium today", v: usdS(sum), of: prem.length ? weekday(m.day).slice(0, 3) + " " + usdS(net) : null, tone: sum } : { k: "Net premium", v: prem.length ? usdS(net) : null, of: prem.length ? times(prem.length, "name") : null, tone: prem.length ? net : null, why: "No net premium on this board" },
      { k: "Premium against the score", v: shares ? F.int(against) : null, of: shares ? "of " + F.int(shares) : null, why: "No premium share for these names" },
      { k: "Dealers short gamma", v: known.length ? F.int(short) : null, of: known.length ? "of " + F.int(known.length) + " books" : null, why: "No dealer book for these names", said: known.length ? "A dealer book is stored for " + F.int(known.length) + " of the " + F.int(own.length) + " names" : null },
    ];
  }

  function pick(m, view, o = {}) {
    let rows = view === "long" ? m.up : view === "short" ? m.down : o.names ? o.names.map((t) => m.build(t)) : [];
    if (view === "watch") rows = rows.map((r) => { const s = m.scored.find((q) => q.t === r.t); return s || r; });
    if (o.range) rows = rows.filter((r) => r.s !== null && r.s >= o.range[0] && r.s <= o.range[1]);
    const q = (o.q || "").trim().toUpperCase();
    if (q) rows = rows.filter((r) => r.t.startsWith(q) || (r.sector && r.sector.toUpperCase().includes(q)) || (o.firm && q.length > 1 && o.firm(r.t).toUpperCase().includes(q)));
    return rows;
  }

  const READY = Object.freeze({
    seven: Object.freeze({ label: "Magnificent 7", brief: "Mag 7", names: Object.freeze(["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"]) }),
    metals: Object.freeze({ label: "Metals", names: Object.freeze(["GLD", "SLV", "CPER", "GDX", "COPX", "NEM", "FCX", "SCCO", "PAAS", "WPM"]) }),
  });
  const agreed = (m) => m.scored.filter((r) => r.agree !== null && r.side !== 0).sort((a, b) => b.agree - a.agree || Math.abs(b.s) - Math.abs(a.s)).slice(0, 12).map((r) => r.t);

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { boardsModel: Object.freeze({ num, isDay, unread, ok, usdS, short, weekday, times, median, table, strips, lapsed, prices, sideOf, runOf, collect, said, facts, pick, READY, agreed, VIEWS, WORD }) }));
})();
