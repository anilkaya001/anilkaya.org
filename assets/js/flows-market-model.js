(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.marketModel) return;
  const { F, DASH } = UI;

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const nums = (a) => (Array.isArray(a) ? a.map(num) : []);
  const known = (a) => a.filter((v) => num(v) !== null);
  const lastOf = (a) => { for (let i = a.length - 1; i >= 0; i--) if (num(a[i]) !== null) return a[i]; return null; };
  const unread = (f) => Boolean(f && f.__unreadable === true);
  const pending = (f) => !f || f.status === "pending";
  const okFeed = (f) => (f && !pending(f) && !unread(f) ? f : null);
  const isDay = (d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d);
  const usd = F.unit.of("moneyCompact", { dp: "short" });
  const usdS = F.unit.of("moneyCompact", { dp: "short", signed: true });
  const toneOf = (v) => (num(v) === null || v === 0 ? "flat" : v > 0 ? "up" : "down");

  const SHORT = Object.freeze({ "Consumer Cyclical": "Cyclicals", "Consumer Defensive": "Defensives", "Communication Services": "Communications", "Financial Services": "Financials", "Basic Materials": "Materials", "Real Estate": "Real estate", "Healthcare": "Health care" });
  const short = (name) => SHORT[name] || name;
  const ROOTS = Object.freeze({ SPXW: "SPX", NDXP: "NDX", RUTW: "RUT", VIXW: "VIX", MRUT: "RUT" });
  const root = (t) => ROOTS[t] || t;

  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekday = (d) => (isDay(d) ? WEEK[new Date(d + "T12:00:00Z").getUTCDay()] : null);
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const times = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");

  function column(u, k) {
    const c = u && u.cols && Array.isArray(u.cols[k]) ? u.cols[k] : null, unit = u && u.units && Array.isArray(u.units[k]) ? u.units[k][1] : 1;
    return c ? c.map((v) => (num(v) === null ? null : v / unit)) : [];
  }

  function median(values) {
    const v = known(values).sort((a, b) => a - b), m = v.length >> 1;
    return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null;
  }

  function standing(past, v) {
    const all = known(past), n = all.length;
    if (!n || num(v) === null) return null;
    const below = all.filter((q) => q < v).length, same = all.filter((q) => q === v).length, above = n - below - same;
    const low = below < above;
    return { n, below, above, share: (below + same) / n, pct: Math.max(1, Math.min(99, Math.round(100 * (below + same) / n))), low, place: (low ? below : above) + 1, of: n + 1 };
  }

  const readAt = (f) => (f && f.fresh && typeof f.fresh.readAt === "string" ? f.fresh.readAt : f && typeof f.readAt === "string" ? f.readAt : null);
  const dayOf = (f) => (f ? f.session || f.sessionDate || null : null);
  const lateAt = (f) => (f && f.__ff && typeof f.__ff.stateAt === "function" && f.__ff.stateAt() === "stale" ? readAt(f) : null);
  const lastPoint = (f) => { const t = f && f.tide && Array.isArray(f.tide.t) ? f.tide.t : [], ms = t.length ? Date.parse(t[t.length - 1]) : NaN; return Number.isFinite(ms) ? ms : null; };
  const behind = (next, held) => { const a = lastPoint(next), b = lastPoint(held); return Boolean(held && held.__rt && next && !next.__rt && dayOf(next) === dayOf(held) && b !== null && (a === null || a < b)); };

  function seriesOf(s, src, day, at) {
    if (!s || s.status !== "ok" || !Array.isArray(s.t) || !s.t.length) return null;
    const pick = (k) => s.t.map((_, i) => num(Array.isArray(s[k]) ? s[k][i] : null));
    const out = { src, day, at, t: s.t, call: pick("ncp"), put: pick("npp"), net: pick("net"), px: Array.isArray(s.px) ? pick("px") : null };
    out.n = known(out.net).length;
    return out.n ? out : null;
  }

  function pulseSeries(tide, src, day, at) {
    const pts = tide && Array.isArray(tide.points) ? tide.points : [], leg = (k) => pts.map((p) => num(p && p[k]));
    const ncp = leg("callPrem"), npp = leg("putPrem");
    return pts.length ? seriesOf({ status: tide.status || "ok", t: pts.map((p) => p && p.t), ncp, npp, net: ncp.map((v, i) => (v === null || npp[i] === null ? null : v - npp[i])) }, src, day, at) : null;
  }

  const endAt = (s) => { for (let i = s.t.length - 1; i >= 0; i--) if (s.net[i] !== null) { const ms = Date.parse(s.t[i]); if (Number.isFinite(ms)) return ms; } return null; };

  function best(list, floor) {
    const all = list.filter(Boolean), top = all.reduce((d, s) => (s.day && (!d || s.day > d) ? s.day : d), floor || null);
    const kept = all.filter((s) => !top || (s.day && s.day >= top));
    return kept.find((s) => s.n >= 2) || kept.sort((a, b) => b.n - a.n)[0] || null;
  }

  function books(D) {
    const P = okFeed(D.pulse), night = P ? P.readDay || P.sessionDate || null : null, L = okFeed(D.live), B = okFeed(D.breadth), R = okFeed(D.regime);
    const lv = L ? seriesOf(L.tide, "live", dayOf(L), readAt(L)) : null;
    const pv = P ? pulseSeries(P.tide, "nightly", night, P.readAt || null) : null;
    const prior = P && P.tide && P.tide.prior ? pulseSeries(P.tide.prior, "nightly", P.tide.prior.date || null, null) : null;
    let market = best([lv, pv], night);
    if (lv && pv && lv.day === pv.day && lv.n >= 2 && pv.n >= 2) { const a = endAt(lv), b = endAt(pv); market = b !== null && (a === null || b > a) ? pv : lv; }
    let opening = null;
    if (market && market.n < 2) { opening = market; market = [pv, prior].find((s) => s && s.n >= 2) || market; }
    const pair = (fromLive, fromBreadth) => best([B ? seriesOf(fromBreadth(B), "live", dayOf(B), readAt(B)) : null, L ? seriesOf(fromLive(L), "live", dayOf(L), readAt(L)) : null], night);
    const zero = pair((f) => f.zeroDte, (f) => f.dte && f.dte.zero), week = pair(() => null, (f) => f.dte && f.dte.weekly);
    const held = {};
    for (const t of ["SPY", "QQQ", "IWM", "DIA"]) held[t] = pair((f) => f.etf && f.etf[t], (f) => f.etf && f.etf[t]) || (R && R.etfTide ? seriesOf(R.etfTide[t], "nightly", R.sessionDate, null) : null);
    return { market, opening, zero, week, held, night };
  }

  function ledger(D) {
    const L = okFeed(D.daily), cols = L && Array.isArray(L.cols) ? L.cols : [], di = cols.indexOf("d"), ni = cols.indexOf("net"), ci = cols.indexOf("close");
    if (!L || di < 0 || ni < 0 || !Array.isArray(L.days)) return [];
    return L.days.map((r) => ({ d: r[di], net: num(r[ni]), close: ci < 0 ? null : num(r[ci]) })).filter((r) => isDay(r.d) && r.net !== null);
  }

  function tideNow(D) {
    const b = books(D), days = ledger(D), last = days[days.length - 1] || null, m = b.market;
    const net = m ? lastOf(m.net) : null, live = Boolean(m && m.day && (!last || m.day > last.d));
    const past = m && last && m.day === last.d ? days.slice(0, -1) : days, prev = past[past.length - 1] || null;
    const path = m ? known(m.net) : [];
    return { ...b, days, past, prev, net, live, day: m ? m.day : last ? last.d : null, call: m ? lastOf(m.call) : null, put: m ? lastOf(m.put) : null,
      hi: path.length ? Math.max(...path) : null, lo: path.length ? Math.min(...path) : null, mid: median(past.map((r) => r.net)), stand: standing(past.map((r) => r.net), net) };
  }

  const placed = (st, low, high) => (st.place === 1 ? "the most " : "the " + nth(st.place) + " most ") + (st.low ? low : high);

  function tideSaid(t) {
    if (t.net === null) return null;
    const so = t.live ? " so far" : "";
    if (!t.stand || t.stand.n < 20) return "Net tide is " + usdS(t.net) + so + ".";
    return "Net tide is " + usdS(t.net) + so + ", " + placed(t.stand, "bearish", "bullish") + " of " + t.stand.of + " sessions.";
  }

  const CAP_WHY = Object.freeze({
    thin: "Too few names carry a full reading.", coverage: "The names read cover under half the market value.", unavailable: "No universe was read.",
    "not-read": "The live read has not run this session.", "vendor-failed": "The live read failed on this pass.", "vendor-prior-session": "The feed still holds the previous session.",
  });
  const CAP_COPY = Object.freeze([
    "Each stock's net premium over its total premium, averaged by market value.",
    "Index options and funds have no market value and are outside it.",
    "So it is not an index of the whole options market.",
    "It is withheld under 30 names or under half the market value.",
  ]);

  function capTide(D) {
    const m = okFeed(D.market), lb = okFeed(D.breadth), night = m && m.capTide && typeof m.capTide === "object" ? m.capTide : null;
    const live = lb && lb.cap && typeof lb.cap === "object" ? lb.cap : null, state = live && lb.__ff && typeof lb.__ff.stateAt === "function" ? lb.__ff.stateAt() : null;
    const newer = Boolean(live && (!m || !m.sessionDate || (lb.session && lb.session >= m.sessionDate))), on = newer && state === "live", dated = night && num(night.value) !== null && m.sessionDate ? m.sessionDate : null;
    const pick = (c, src) => ({ src, value: num(c.value), coverage: num(c.coverage), n: num(c.n), of: num(c.of), effN: num(c.effN), equal: num(c.equal), reason: typeof c.reason === "string" ? c.reason : null,
      at: src === "nightly" ? null : c.at || readAt(lb), day: src === "nightly" ? m.sessionDate || null : lb.session });
    if (newer && num(live.value) !== null && (on || dated === null || lb.session > dated)) return pick(live, on ? "live" : "held");
    if (night && num(night.value) !== null) return pick(night, "nightly");
    return on ? pick(live, "live") : night ? pick(night, "nightly") : null;
  }

  const FUNDS = Object.freeze(["SPY", "QQQ", "IWM"]);
  function fund(D, t) {
    const S = okFeed(D.strips), Q = okFeed(D.series), f = S && Array.isArray(S.fields) ? S.fields : [], row = S && S.rows && Array.isArray(S.rows[t]) ? S.rows[t] : null;
    const at = (k) => (row && f.indexOf(k) >= 0 ? num(row[f.indexOf(k)]) : null);
    const scale = Q && Q.scale ? num(Q.scale.net) : null, path = Q && scale && dayOf(Q) === dayOf(S) && Q.cols && Q.cols.net && Array.isArray(Q.cols.net[t]) ? nums(Q.cols.net[t]).map((v) => (v === null ? null : v * scale)) : [];
    const R = okFeed(D.funds12), year = R && R.n && Array.isArray(R.n[t]) ? nums(R.n[t]) : [];
    return { t, net: at("net"), px: at("px"), chg: at("chg"), call: at("ncp"), put: at("npp"), iv: at("iv30"), day: dayOf(S), path, year };
  }

  function created(D) {
    const R = okFeed(D.regime), by = R && R.fundFlows && R.fundFlows.byEtf && typeof R.fundFlows.byEtf === "object" ? R.fundFlows.byEtf : {};
    return FUNDS.map((t) => {
      const q = by[t] && by[t].status === "ok" ? by[t] : null, f = fund(D, t);
      return { t, day: q && isDay(q.date) ? q.date : null, usd: q ? num(q.changeUsd) : null, sum: q ? num(q.cum20Usd) : null, z: q ? num(q.z20) : null, n: q ? num(q.n) : null, over: q ? num(q.window) : null, net: f.net, netDay: f.day };
    }).filter((r) => r.usd !== null);
  }

  function createdSaid(rows) {
    const moved = rows.filter((r) => r.usd !== 0).sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd)), word = (r) => (r.usd > 0 ? "created" : "redeemed");
    if (!rows.length) return null;
    if (!moved.length) return "No fund shares were created or redeemed.";
    const [a, b] = moved;
    return usd(Math.abs(a.usd)) + " of " + a.t + " was " + word(a) + (b ? ", " + usd(Math.abs(b.usd)) + " of " + b.t + (word(a) === word(b) ? "" : " " + word(b)) : "") + ".";
  }

  function roundUp(v) {
    const e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
  }

  function putCall(D) {
    const P = okFeed(D.pulse), h = P && P.totalsHistory && P.totalsHistory.status === "ok" ? P.totalsHistory : null, q = h && h.pcVolume ? h.pcVolume : null;
    const rows = P && P.totals && Array.isArray(P.totals.rows) ? P.totals.rows : [];
    const days = rows.map((r) => (num(r.putVol) !== null && num(r.callVol) > 0 ? r.putVol / r.callVol : null)).filter((v) => v !== null);
    const now = q ? num(q.now) : days.length ? days[0] : null;
    return now === null ? null : { now, mean: q ? num(q.mean) : null, sd: q ? num(q.sd) : null, z: q ? num(q.z) : null, n: h ? num(h.n) : null, days, day: h ? h.date : rows[0] ? rows[0].date : null };
  }

  const awaits = (f, what) => (f === undefined ? "" : unread(f) ? "Could not be read" : pending(f) ? "Not published yet" : what);

  function strip(D) {
    const m = okFeed(D.market), U = okFeed(D.universe), t = tideNow(D), out = [];
    const newest = [t.day, dayOf(okFeed(D.strips)), m && m.sessionDate].filter(isDay).sort().pop() || null;
    const old = (d) => (isDay(d) && newest && d < newest ? weekday(d) : null);

    out.push(t.net === null ? { k: "tide", name: "Net tide", none: awaits(D.live, "No tide this session") } : {
      k: "tide", name: "Net tide", v: usdS(t.net), tone: toneOf(t.net), day: old(t.day), go: "tide",
      left: t.stand ? nth(t.stand.pct) + " percentile" : "No ledger yet", right: t.prev ? weekday(t.prev.d) + " " + usdS(t.prev.net) : null,
      inst: t.past.length >= 20 ? ["rug", { values: t.past.map((r) => r.net), v: t.net, zero: true, k: t.stand ? 0.45 + 0.55 * Math.abs(2 * t.stand.share - 1) : 0.6 }] : ["path", { values: t.market ? t.market.net : [], ref: 0 }],
      title: "Net tide", lead: "Net call premium less net put premium across the whole market, today.",
      facts: [["Calls", usdS(t.call)], ["Puts", usdS(t.put)], ["Highest today", usdS(t.hi)], ["Lowest today", usdS(t.lo)], ["Median session", usdS(t.mid)], ["Percentile", t.stand ? nth(t.stand.pct) + " of " + t.stand.n + " sessions" : DASH]], notes: ["This is the feed's total, after its own filter. The Floor counts every print with a stated side."],
    });

    const c = capTide(D);
    out.push(!c || c.value === null ? { k: "cap", name: "Cap-weighted", none: c && c.reason ? CAP_WHY[c.reason] || "Withheld" : awaits(D.market, "Not measured"), title: "Cap-weighted tide", lead: c && c.reason ? CAP_WHY[c.reason] || null : null, notes: CAP_COPY } : {
      k: "cap", name: "Cap-weighted", v: F.pct(c.value, 1, true), tone: toneOf(c.value), day: c.src === "live" ? null : old(c.day), src: c.src, go: "tide",
      left: c.equal === null ? null : "unweighted " + F.pct(c.equal, 1, true), right: c.src === "live" ? "live" : c.src === "held" ? F.time(c.at) : "close",
      inst: ["needle", { v: c.value, ref: c.equal, half: roundUp(Math.max(0.02, 1.3 * Math.abs(c.value), 1.3 * Math.abs(c.equal || 0))) }],
      title: "Cap-weighted tide", lead: CAP_COPY[0],
      facts: [["Read", c.src === "nightly" ? "at the " + (F.day(c.day) || "last") + " close" : (c.src === "live" ? "live, " : "last at ") + F.time(c.at)], ["Equal weights", F.pct(c.equal, 2, true)], ["Names", c.n === null ? DASH : F.int(c.n) + " of " + F.int(c.of)], ["Market value covered", F.pct(c.coverage, 0)]], notes: CAP_COPY.slice(1),
    });

    const b = m && m.breadth ? m.breadth : null, bull = b ? num(b.bull) : null, bear = b ? num(b.bear) : null, all = bull === null || bear === null ? 0 : bull + bear + (num(b.flat) || 0);
    out.push(!all ? { k: "breadth", name: "Breadth", none: awaits(D.market, "Not measured") } : {
      k: "breadth", name: "Breadth", v: F.pct(bull / all, 0), tone: null, day: old(m.sessionDate), go: "tide", left: F.int(bull) + " bought, " + F.int(bear) + " sold", right: null,
      inst: ["crowd", { values: column(U, "tilt") }], title: "Breadth", lead: "Share of screened names whose net premium was positive.",
      facts: [["Bought", F.int(bull)], ["Sold", F.int(bear)], ["Level", F.int(num(b.flat) || 0)], ["By dollars", m.premium ? F.pct(m.premium.tilt, 1, true) : DASH]],
    });

    const q = putCall(D), far = q && q.z !== null ? Math.abs(q.z) : null;
    out.push(!q ? { k: "pcr", name: "Put to call", none: awaits(D.pulse, "Not measured") } : {
      k: "pcr", name: "Put to call", v: F.px(q.now, 2), tone: null, day: old(q.day), go: "tide",
      left: far === null ? null : F.px(far, 1) + " sd " + (q.z < 0 ? "under" : "over") + " its year", right: q.mean === null ? null : "mean " + F.px(q.mean, 2),
      inst: ["rug", { values: q.days, v: q.now, band: q.mean === null || q.sd === null ? null : [q.mean - q.sd, q.mean + q.sd], ref: q.mean, k: 0.75 }],
      title: "Put to call", lead: "Put contracts for each call contract, every listed option.",
      facts: [["Today", F.px(q.now, 3)], ["Year's mean", F.px(q.mean, 3)], ["One standard deviation", F.px(q.sd, 3)], ["Sessions in the mean", q.n === null ? DASH : F.int(q.n - 1)]], notes: ["Hairlines are the last " + q.days.length + " sessions; the band is one standard deviation of the year."],
    });

    for (const T of FUNDS) {
      const f = fund(D, T);
      out.push(f.net === null ? { k: T, name: T, none: awaits(D.strips, "Not in this read"), href: "/flows/ticker/?t=" + T } : {
        k: T, name: T, sub: "net", v: usdS(f.net), tone: toneOf(f.net), day: old(f.day), href: "/flows/ticker/?t=" + T, left: f.px === null ? null : F.px(f.px, 2), right: f.chg === null ? null : F.pct(f.chg, 2, true), rightTone: toneOf(f.chg),
        inst: f.year.length >= 60 ? ["rug", { values: f.year, v: f.net, zero: true, k: 0.7 }] : ["path", { values: f.path, ref: 0, n: 27 }],
        said: T + " options, net premium " + usdS(f.net) + (f.px === null ? "" : ", last " + F.px(f.px, 2)) + (f.chg === null ? "" : ", " + F.pct(f.chg, 2, true) + " on the day") + ". Open its page.",
      });
    }

    const v = m && m.vol ? m.vol : null, iv = v ? num(v.iv30dMedian) : null, ivp = median(column(U, "ivp"));
    out.push(iv === null ? { k: "iv", name: "Median IV", none: awaits(D.market, "Not measured") } : {
      k: "iv", name: "Median IV", v: F.pct(iv, 1), tone: null, day: old(m.sessionDate), go: "volatility", left: ivp === null ? F.int(num(v.iv30dQuoted)) + " names" : nth(Math.round(ivp)) + " in its year", right: ivp === null ? null : F.int(num(v.iv30dQuoted)) + " names",
      inst: ["emission", { values: column(U, "iv30"), v: iv }], title: "Median implied volatility", lead: "The middle name's 30-day implied volatility among those screened.",
      facts: [["Median", F.pct(iv, 1)], ["The middle name's percentile in its own year", ivp === null ? DASH : nth(Math.round(ivp))], ["Names", F.int(num(v.iv30dQuoted))]],
    });
    return { cells: out, newest };
  }

  function sectorBreadth(U) {
    const u = okFeed(U);
    if (!u || !Array.isArray(u.t) || !Array.isArray(u.sec) || !Array.isArray(u.sectors)) return [];
    const tilt = column(u, "tilt"), chg = column(u, "chg"), iv = column(u, "iv30"), by = u.sectors.map((name) => ({ name, bought: 0, sold: 0, n: 0, day: [], iv: [], up: 0, down: 0 }));
    u.t.forEach((_, i) => {
      const g = by[u.sec[i]];
      if (!g) return;
      if (tilt[i] > 0) g.bought += 1; else if (tilt[i] < 0) g.sold += 1;
      if (num(chg[i]) !== null) { g.day.push(chg[i]); if (chg[i] > 0) g.up += 1; else if (chg[i] < 0) g.down += 1; }
      if (num(iv[i]) !== null) g.iv.push(iv[i]);
      g.n += 1;
    });
    return by.filter((g) => g.bought + g.sold >= 5).map((g) => ({ name: g.name, bought: g.bought, sold: g.sold, n: g.n, share: g.bought / (g.bought + g.sold), day: median(g.day), iv: median(g.iv), up: g.up, down: g.down })).sort((a, b) => b.share - a.share || b.n - a.n);
  }

  function breadthSaid(m, rows) {
    const b = m && m.breadth ? m.breadth : null, bull = b ? num(b.bull) : null, bear = b ? num(b.bear) : null;
    if (bull === null || bear === null) return null;
    const lead = rows[0], tail = rows[rows.length - 1], half = Math.abs(bull - bear) / Math.max(1, bull + bear) < 0.04;
    return (half ? "As many names bought as sold" : F.pct(Math.max(bull, bear) / Math.max(1, bull + bear), 0) + " of names were " + (bull > bear ? "bought" : "sold")) + (lead && tail && lead !== tail ? "; " + short(lead.name) + " led, " + short(tail.name) + " trailed." : ".");
  }

  function ticks(lo, hi, n) {
    const span = hi - lo;
    if (!(span > 0)) return [lo];
    const raw = span / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(raw))), err = raw / mag, step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag, out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.round(v * 1e10) / 1e10);
    return out;
  }

  function spread(items, gap, lo, hi) {
    const list = items.slice().sort((a, b) => a.y - b.y), n = list.length;
    if (!n) return items;
    const room = Math.min(gap, n > 1 ? (hi - lo) / (n - 1) : gap);
    for (let pass = 0; pass < 200; pass++) {
      let moved = 0;
      for (let i = 1; i < n; i++) {
        const d = room - (list[i].y - list[i - 1].y);
        if (d > 0.01) { list[i - 1].y -= d / 2; list[i].y += d / 2; moved = Math.max(moved, d); }
      }
      for (const t of list) t.y = Math.max(lo, Math.min(hi, t.y));
      if (moved < 0.02) break;
    }
    for (let i = 1; i < n; i++) if (list[i].y - list[i - 1].y < room) list[i].y = list[i - 1].y + room;
    if (list[n - 1].y > hi) { list[n - 1].y = hi; for (let i = n - 2; i >= 0; i--) if (list[i + 1].y - list[i].y < room) list[i].y = list[i + 1].y - room; }
    return items;
  }

  function booksSaid(rows) {
    const own = rows.filter((r) => r.k !== "market" && num(r.net) !== null && r.net !== 0), up = own.filter((r) => r.net > 0), down = own.filter((r) => r.net < 0);
    if (own.length < 2) return null;
    if (!up.length || !down.length) return "Every book leans " + (up.length ? "bullish." : "bearish.");
    const few = up.length <= down.length ? up : down, word = few === up ? "bullish." : "bearish.";
    return few.length === 1 ? "Only " + few[0].name + " leans " + word : few.length + " of " + own.length + " books lean " + word;
  }

  function hourTicks(series) {
    const mins = series.t.map((t) => F.axis(t, series.day)), ok = mins.length > 1 && mins.every((m, i) => m !== null && (i === 0 || m > mins[i - 1]));
    if (!ok) return { x: series.t.map((_, i) => i), ticks: [], timed: false };
    const lo = mins[0], hi = mins[mins.length - 1], step = hi - lo < 150 ? 30 : 60, ticks = [];
    for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) ticks.push({ v: m, label: F.tick(m) });
    return { x: mins, ticks, timed: true };
  }

  const model = Object.freeze({
    num, nums, known, lastOf, unread, pending, okFeed, isDay, usd, usdS, toneOf, SHORT, short, ROOTS, root, weekday, nth, times, column, median, standing, readAt, dayOf, lateAt, behind, books, ledger, booksSaid, tideNow, placed, tideSaid, capTide, CAP_COPY, CAP_WHY, fund, created, createdSaid, roundUp, putCall, awaits, strip, sectorBreadth, breadthSaid, ticks, spread, hourTicks,
  });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { marketModel: model }));
})();
