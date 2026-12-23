(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.minuteModel || UI.playModel) return;
  const { F, isNum: num, minuteModel: DAY } = UI;

  const RULE = Object.freeze({
    YEAR: 252, YEAR_MIN: 60, LAG: 2, ODDS_LAG: 2, WINDOWS_MIN: 3, THREADS: 40, RARE: Object.freeze([20, 10, 5, 4]), MONTH: 30, SOON: 7, FAR: 1.5, PAD: 0.05, SESSIONS: 21, WAYS: 30,
    VOL_MIN: 20, OFF_MAX: 0.01, REPORTS: 8, REPORTS_MIN: 4, NEAR: 0.005, LATER: 330, MOST: 12, LATEST: 70, WIDE: 1.45, ROOM: 1.25, NEXT: 5,
  });
  const ROOT = Math.sqrt(RULE.YEAR);
  const CLAUSE = "On the feed's convention (dealers long calls, short puts).";
  const ALIAS = Object.freeze({ SPXW: "SPX", NDXP: "NDX", RUTW: "RUT", VIXW: "VIX", MRUT: "RUT" });
  const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const isDay = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const cut = (d) => (typeof d === "string" ? d.slice(0, 10) : null);
  const ok = (x) => (x && typeof x === "object" && x.status === "ok" ? x : null);
  const past = (v) => num(v) !== null && v > 0;
  const span = (a, b) => (Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5;
  const weekday = (d) => WEEK[new Date(d + "T12:00:00Z").getUTCDay()];
  const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

  function passed(days, from, to) {
    if (!isDay(from) || !isDay(to)) return null;
    if (from >= to) return 0;
    if (!Array.isArray(days) || !days.length) return null;
    if (from < days[0]) return Infinity;
    return days.filter((d) => d > from && d <= to).length;
  }

  function closes(card) {
    const c = ok(card && card.panels && card.panels.context), keys = c && Array.isArray(c.candleKeys) ? c.candleKeys : ["date", "open", "high", "low", "close", "volume"];
    const [d, hi, lo, cl, vol] = ["date", "high", "low", "close", "volume"].map((k) => keys.indexOf(k)), out = [];
    for (const r of c && Array.isArray(c.candles) ? c.candles : []) {
      if (!Array.isArray(r) || !isDay(r[d]) || !past(r[cl]) || (out.length && r[d] <= out[out.length - 1].d)) continue;
      out.push({ d: r[d], hi: num(r[hi]), lo: num(r[lo]), c: r[cl], vol: num(r[vol]) });
    }
    return out;
  }

  function vols(card) {
    const rk = card && card.panels && ok(card.panels.volContext) ? ok(card.panels.volContext.ivRank) : null;
    return (rk && Array.isArray(rk.rows) ? rk.rows : []).filter((r) => r && isDay(r.date) && past(r.vol)).sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  function realised(px, n = RULE.SESSIONS) {
    const r = px.map((v, i) => (i && past(v) && past(px[i - 1]) ? Math.log(v / px[i - 1]) : null));
    return px.map((_, i) => {
      if (i < n) return null;
      const w = r.slice(i - n + 1, i + 1);
      if (w.includes(null)) return null;
      const m = w.reduce((a, b) => a + b, 0) / n;
      return Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) * ROOT;
    });
  }

  function volYear(card, cardX) {
    const bars = closes(card), rv = realised(bars.map((b) => b.c)), at = new Map(bars.map((b, i) => [b.d, rv[i]])), near = new Map(vols(card).map((r) => [r.date, r.vol])), by = new Map(), off = [];
    const vr = ok(cardX && cardX.vrp), s = vr && vr.series && Array.isArray(vr.series.d) && Array.isArray(vr.series.x) ? vr.series : { d: [], x: [] };
    s.d.forEach((d, i) => {
      const x = num(s.x[i]), r = at.has(d) ? at.get(d) : null;
      if (x === null || r === null || !(x + r > 0)) return;
      by.set(d, x + r);
      if (near.has(d)) off.push(Math.abs(x + r - near.get(d)));
    });
    off.sort((a, b) => a - b);
    const far = off.length ? off[Math.min(off.length - 1, Math.ceil(0.9 * (off.length - 1)))] : 1;
    if (off.length < RULE.VOL_MIN || far > RULE.OFF_MAX) by.clear();
    for (const [d, v] of near) by.set(d, v);
    return { iv: [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([d, v]) => ({ d, v })), rv: bars.map((b, i) => ({ d: b.d, v: rv[i] })).filter((r) => r.v !== null) };
  }

  function dayOf(p) {
    const c = p.card, live = p.now && isDay(p.now.session) && p.now.session > c.sessionDate && past(p.now.px) ? p.now : null;
    const year = closes(c), last = year[year.length - 1] || null, spot = num(c.engine && c.engine.spot);
    const px = live ? live.px : last && last.d === c.sessionDate ? last.c : spot;
    if (live && last && last.d < live.session) year.push({ d: live.session, hi: null, lo: null, c: live.px, vol: null });
    return { t: c.ticker, day: live ? live.session : c.sessionDate, card: c.sessionDate, live, going: Boolean(live && live.going), px, year: year.slice(-RULE.YEAR), days: p.days, at: live ? live.at : Date.parse(c.generatedAt) };
  }

  const strike = (k) => F.strike(k);
  const money = (v) => F.money(v);
  const px2 = (v) => F.px(v, v < 1000 ? 2 : 0);
  function daySaid(d, from) {
    return F.day(d) + (from && span(from, d) > RULE.LATER ? ", " + d.slice(0, 4) : "");
  }
  const monthSaid = (d, from) => (span(from, d) > RULE.LATER ? F.day(d).slice(0, 3) + " " + d.slice(0, 4) : F.day(d));
  const own = (ctx, d) => (d === ctx.day ? "" : span(d, ctx.day) < 7 ? " on " + weekday(d) : " on " + F.day(d));
  const page = (ctx, id) => "/flows/ticker/?t=" + encodeURIComponent(ctx.t) + (id ? "#" + id : "");
  const fresh = (ctx, d, most = RULE.LAG) => { const n = passed(ctx.days, d, ctx.day); return n !== null && n <= most; };

  const impliedDays = (x) => `${x < 0.05 ? "under a tenth" : F.px(x, 1)} of its implied day${x >= 1.95 ? "s" : ""}`;
  function impliedDay(p, ctx) {
    const rows = vols(p.card), live = ctx.live;
    const base = live ? (past(live.ivp) ? live.ivp : (rows.filter((r) => r.date <= ctx.card).pop() || {}).vol) : (rows.filter((r) => r.date < ctx.card).pop() || {}).vol;
    return past(base) ? base / ROOT : null;
  }

  function scenePrice(p, ctx) {
    const { year, t, live } = ctx, c = ok(p.card.panels.context);
    if (year.length < RULE.YEAR_MIN || !past(ctx.px)) return null;
    const prev = year[year.length - 2].c, chg = live ? num(live.chg) : c && num(c.changePct) !== null ? c.changePct : year[year.length - 1].c / prev - 1;
    if (chg === null) return null;
    const one = impliedDay(p, ctx), z = one === null ? null : chg / one, x = z === null ? null : Math.abs(z), so = ctx.going ? ", so far." : ".";
    return {
      id: "price", kind: t, t, href: page(ctx), place: t, level: true, day: ctx.day, year, chg, one, z, px: ctx.px,
      figure: { unit: "px", v: ctx.px }, tone: "white",
      say: `${t} moved ${F.pct(chg, 2, true)}` + (x === null ? so : `, ${impliedDays(x)}${so}`),
      note: one === null ? "No implied day: the card holds no volatility for it." : `One implied day is \u00b1${F.pct(one, 2)}, set at the close before.`,
    };
  }

  function sided(r) {
    const x = F.askSplit(r);
    return x ? { ask: x.ask, bid: x.bid, flat: x.none } : null;
  }

  function shared(p, a, b) {
    if (!past(p)) return null;
    const x = Math.max(0, num(a) || 0), y = Math.max(0, num(b) || 0), k = x + y > 1 ? 1 / (x + y) : 1;
    return { ask: p * x * k, bid: p * y * k, flat: Math.max(0, p - p * (x + y) * k) };
  }

  function heldOf(feed) {
    const n = feed.rows.length, seen = num(feed.seen);
    return (num(feed.shed) || 0) > 0 || (seen !== null && seen > n) || feed.readTruncated === true || feed.vendorTruncated === true ? n : null;
  }

  function windowsOf(p, ctx) {
    const sets = [], al = ok(p.cardX && p.cardX.alerts), fd = p.alerts;
    const add = (day, rows, n, prem, from, most) => {
      const list = [];
      for (const r of rows) {
        const s = r.s;
        if (!s || (r.cp !== "C" && r.cp !== "P") || !past(r.k) || !isDay(r.e) || r.e < day) continue;
        list.push({ p: s.ask + s.bid + s.flat, cp: r.cp, k: r.k, e: r.e, up: r.cp === "C" ? s.ask : s.bid, down: r.cp === "C" ? s.bid : s.ask, flat: s.flat });
      }
      list.sort((a, b) => b.p - a.p || a.k - b.k || (a.e < b.e ? -1 : 1));
      const drawn = list.reduce((s, w) => s + w.p, 0);
      if (list.length >= RULE.WINDOWS_MIN) sets.push({ day, list, drawn, n: Number.isInteger(n) && n >= list.length ? n : list.length, total: past(prem) && prem >= drawn ? prem : drawn, from, most });
    };
    if (al && Array.isArray(al.dots) && isDay(cut(al.asOf || ctx.card))) add(cut(al.asOf || ctx.card), al.dots.map((d) => ({ cp: d.cp, k: num(d.k), e: cut(d.e), s: shared(num(d.p), d.a, d.b) })), al.n, num(al.prem), al.complete === false && num(al.coverFromM) !== null && al.coverFromM > 0 ? al.coverFromM : null, null);
    const rows = fd && Array.isArray(fd.rows) ? fd.rows.filter((r) => r && typeof r.t === "string" && rootOf(r.t) === ctx.t) : [];
    if (rows.length && isDay(fd.session || fd.sessionDate)) add(fd.session || fd.sessionDate, rows.map((r) => ({ cp: r.cp, k: num(r.k), e: cut(r.exp), s: sided(r) })), rows.length, null, null, heldOf(fd));
    return sets.filter((s) => fresh(ctx, s.day) && s.day <= ctx.day).sort((a, b) => (a.day > b.day ? -1 : a.day < b.day ? 1 : b.list.length - a.list.length))[0] || null;
  }

  function sceneMoney(p, ctx) {
    const w = windowsOf(p, ctx);
    if (!w) return null;
    const by = new Map();
    for (const x of w.list) { const key = x.k + "|" + x.e, e = by.get(key) || { k: x.k, e: x.e, p: 0, C: 0, P: 0 }; e.p += x.p; e[x.cp] += x.p; by.set(key, e); }
    const [top, next] = [...by.values()].sort((a, b) => b.p - a.p || a.k - b.k), some = w.n > w.list.length, sure = w.most === null && w.total - w.drawn <= top.p - (next ? next.p : 0);
    return {
      id: "money", kind: "Flagged premium" + own(ctx, w.day) + (w.from === null ? "" : ` from ${F.tick(F.open(w.day) + w.from)} TRT`), href: page(ctx, "m-network"), place: "flow", level: true, day: w.day, list: w.list, top, n: w.n,
      figure: { unit: "money", v: w.total }, tone: "white",
      say: `${top.C && top.P ? "Calls and puts" : top.C ? "Calls" : "Puts"} at ${strike(top.k)} for ${monthSaid(top.e, w.day)} ${sure ? "took the most" : `led ${w.most === null ? "the" : "its"} ${w.list.length} largest windows`}, ${money(top.p)}.`,
      note: w.most !== null ? `${w.n} among the market\u2019s ${w.most} largest flagged windows.` : `${w.n} flagged windows${some ? `; the ${w.list.length} largest are drawn` : ""}.`,
    };
  }

  function profileOf(card) {
    const zg = ok(card.panels && card.panels.levels) ? card.panels.levels.zeroGamma : null, pf = zg && zg.profile;
    const pts = pf && Array.isArray(pf.x) && Array.isArray(pf.g) ? pf.x.map((x, i) => [num(x), num(pf.g[i])]).filter((q) => q[0] !== null && q[1] !== null).sort((a, b) => a[0] - b[0]) : [];
    return { pts, flip: num(zg && zg.px), count: num(zg && zg.count) };
  }

  function strikesOf(card) {
    const s = ok(card.panels && card.panels.surface), g = s && s.oi && Array.isArray(s.oi.gamma) ? s.oi.gamma : null;
    if (!g || !Array.isArray(s.strikes)) return [];
    return s.strikes.map((k, i) => { const own = (Array.isArray(g[i]) ? g[i] : []).map(num).filter((v) => v !== null); return { k: num(k), g: own.length ? own.reduce((a, b) => a + b, 0) : null }; }).filter((r) => r.k !== null && r.g !== null);
  }

  function wallsOf(card) {
    const L = ok(card.panels && card.panels.levels), by = (kind) => { const l = L && Array.isArray(L.levels) ? L.levels.find((x) => x && x.kind === kind) : null; return l ? num(l.px) : null; };
    return { call: by("call_wall"), put: by("put_wall") };
  }

  function sceneDealers(p, ctx) {
    if (!fresh(ctx, ctx.card) || p.split === true) return null;
    const { pts, flip, count } = profileOf(p.card), strikes = strikesOf(p.card), walls = wallsOf(p.card), S = ctx.px, read = ctx.day === ctx.card ? "" : ` From ${weekday(ctx.card)}.`;
    if (pts.length < 5 || !strikes.length || !past(S)) return null;
    const named = [["Call wall ", walls.call], ["Put wall ", walls.put]].filter((q) => q[1] !== null).map(([word, v]) => word + strike(v)), neg = pts.some((q) => q[1] < 0), pos = pts.some((q) => q[1] > 0), at = gammaAt(pts, S), base = { id: "dealers", href: page(ctx, "m-gamma"), place: "dealer gamma", level: true, day: ctx.card, pts, strikes, walls, rows: named, note: CLAUSE.replace("'", "\u2019") + read };
    if (flip !== null && neg && pos && count === 1 && at !== null) {
      const under = gammaAt(pts, flip * 0.98), over = gammaAt(pts, flip * 1.02);
      if (under === null || over === null || !(under < 0 && over > 0)) return null;
      const near = Math.abs(S / flip - 1) < RULE.NEAR, below = S > flip;
      return { ...base, kind: `${ctx.t}\u2019s gamma flip`, flip, at, rows: [`${F.money(at, true)} per 1% at ${px2(S)}`, ...named], figure: { unit: "px", v: flip }, tone: "amber",
        say: near ? "The price stands on it: dealers are long above, short below." : below ? "Below it dealers turn short gamma, and their hedges follow a move." : "Above it dealers turn long gamma, and their hedges lean against a move." };
    }
    if (neg === pos || at === null || flip !== null) return null;
    return { ...base, kind: "Dealer gamma for a 1% move", flip: null, at, figure: { unit: "money", v: at, signed: true }, tone: at < 0 ? "amber" : "ice",
      say: `Dealers stay ${at < 0 ? "short" : "long"} gamma from ${strike(Math.ceil(pts[0][0]))} to ${strike(Math.floor(pts[pts.length - 1][0]))}.` };
  }

  function gammaAt(pts, x) {
    if (!pts.length || x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
    const i = Math.max(1, pts.findIndex((q) => q[0] >= x)), [xa, a] = pts[i - 1], [xb, b] = pts[i];
    return xb === xa ? b : a + (b - a) * (x - xa) / (xb - xa);
  }

  const rootOf = (t) => (Object.prototype.hasOwnProperty.call(ALIAS, t) ? ALIAS[t] : t);
  const share = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : F.pct(p, 0));

  function sceneOdds(p, ctx) {
    const Q = p.odds, e = p.card.engine;
    if (!Q || typeof p.gate !== "function" || !e || !past(ctx.px)) return null;
    const behind = passed(ctx.days, cut(e.asOf), ctx.day);
    if (behind === null || behind >= RULE.ODDS_LAG) return null;
    const m = Q.oddsModel(p.card, { smileGate: p.gate, ...Q.readsOf(p.cardX), now: { day: ctx.day, px: ctx.px, at: ctx.at } });
    if (!m || !m.ok) return null;
    const dates = Q.datesOf(m).filter((q) => q.s <= m.last && Q.drawn(m, q.s) && span(ctx.day, q.expiry) <= RULE.LATEST), far = dates.filter((q) => span(ctx.day, q.expiry) >= RULE.SOON);
    const near = (list) => list.reduce((a, b) => (Math.abs(span(ctx.day, b.expiry) - RULE.MONTH) < Math.abs(span(ctx.day, a.expiry) - RULE.MONTH) ? b : a));
    const H = far.length ? near(far) : null;
    if (!H) return null;
    const reach = (n) => [Q.quantile(m, H.s, 1 - 1 / n), Q.quantile(m, H.s, 1 / n)].map((v) => (v !== null && Q.inside(m, H.s, v) ? v : null));
    let rare = null;
    for (const n of RULE.RARE) { const [hi, lo] = reach(n); if (hi !== null && lo !== null) { rare = { n, hi, lo }; break; } }
    if (!rare) for (const n of RULE.RARE) { const [hi, lo] = reach(n); if (hi !== null || lo !== null) { rare = { n, hi, lo }; break; } }
    if (!rare) return null;
    const at = [], step = Math.max(1, Math.ceil(H.s / RULE.WAYS));
    for (let s = H.s; s > 0; s -= step) at.unshift(s);
    const N = RULE.THREADS, threads = Array.from({ length: N }, (_, i) => at.map((s) => (Q.drawn(m, s) ? Q.quantile(m, s, (i + 0.5) / N) : null))), seen = at.map((s) => Q.quoted(m, s));
    if (threads.every((w) => w[w.length - 1] === null)) return null;
    const read = (s, v) => {
      const day = Math.max(1, Math.min(H.s, Math.round(s))), up = v >= ctx.px, a = Q.drawn(m, day) && v > 0 ? Q.above(m, day, v) : null, inside = a !== null && Q.inside(m, day, v);
      return { s: day, date: m.dates[day], v, up, p: inside ? (up ? a : 1 - a) : null, why: a === null ? "No sound curve on this date." : inside ? null : "Past the last quoted strike." };
    };
    const [up, down] = [rare.hi, rare.lo], rows = Q.rungs(m, H.s).map((r) => `${share(r.p)} at or above ${px2(r.px)}`);
    return {
      id: "odds", kind: `The finish on ${daySaid(H.expiry, ctx.day)}`, href: page(ctx), place: ctx.t, level: true, day: cut(e.asOf), expiry: H.expiry, s: H.s, at, threads, ends: [Q.quantile(m, H.s, 0.05), Q.quantile(m, H.s, 0.95)], seen, rare, read, dates: m.dates, report: m.report && m.report.inside && m.report.session <= H.s ? m.report.session : null,
      figure: { unit: "odds", v: rare.n }, tone: "ice", rows,
      say: up !== null && down !== null ? `Options put that chance above ${px2(up)}, and again below ${px2(down)}.` : `Options put that chance ${up !== null ? "above " + px2(up) : "below " + px2(down)}.`,
      note: "Each thread is one chance in forty" + (behind ? `, from ${weekday(cut(e.asOf))}\u2019s quotes.` : "."), hint: (p.hover ? "Point at" : "Hold") + " any price to read its own.",
    };
  }

  function placeSaid(list) {
    const now = list[list.length - 1].v, was = list.slice(0, -1), under = was.filter((r) => r.v < now).length, over = was.filter((r) => r.v > now).length, since = ` since ${daySaid(list[0].d)}.`;
    return !under ? "The lowest" + since : !over ? "The highest" + since : `${under < over ? `Lower than on ${over}` : `Higher than on ${under}`} of ${was.length} sessions${since}`;
  }

  function sceneFear(p, ctx) {
    const { iv, rv } = volYear(p.card, p.cardX), live = ctx.live && past(ctx.live.iv) ? ctx.live : null, held = iv.length ? iv[iv.length - 1] : null;
    if (!live && (!held || held.d !== ctx.card || !fresh(ctx, ctx.card))) return null;
    const list = iv.filter((r) => r.d < ctx.day).concat({ d: ctx.day, v: live ? live.iv : held.v }).filter((r, i, all) => !i || r.d > all[i - 1].d), now = list[list.length - 1].v;
    if (list.length < RULE.YEAR_MIN) return null;
    const rows = vols(p.card), rank = live ? num(live.rank) : num((rows[rows.length - 1] || {}).rank1y), last = rv.length ? rv[rv.length - 1] : null, said = p.cardX && ok(p.cardX.rv) ? num(p.cardX.rv.cc21) : null, own = last && fresh(ctx, last.d) ? (said !== null && Math.abs(said - last.v) < 0.002 ? said : last.v) : null;
    return {
      id: "fear", kind: "Implied volatility, 30 days", href: page(ctx, "m-vol"), place: "volatility", day: ctx.day, iv: list, rv: rv.filter((r) => r.d >= list[0].d), now, rank, own,
      figure: { unit: "pct", v: now, dp: 1 }, tone: "ice",
      say: placeSaid(list),
      note: own === null ? "Implied by options at the money." : `Realised volatility over ${RULE.SESSIONS} sessions: ${F.pct(own, 1)}.`,
      rows: rank === null ? null : [`Rank ${Math.round(rank)} of 100 on the feed\u2019s one-year scale`],
    };
  }

  const WHEN = Object.freeze({ premarket: ", before the open", postmarket: ", after the close" });
  const SILENT = Object.freeze({ far: "The expiries around it stand too far apart to price it.", noisy: "Its priced move is within the noise of the quotes.", "no-premium": "The options carry no premium for it." });

  function sceneReport(p, ctx) {
    const X = p.cardX || {}, E = X.earnings && (X.earnings.status === "ok" || X.earnings.status === "thin") ? X.earnings : null, nx = E && E.next && isDay(cut(E.next.d)) ? E.next : null;
    if (!nx || !fresh(ctx, ctx.card) || !Number.isInteger(nx.sessions)) return null;
    const n = nx.sessions - passed(ctx.days, ctx.card, ctx.day), d = cut(nx.d);
    if (!(n >= 0) || d < ctx.day) return null;
    const past8 = (Array.isArray(E.events) ? E.events : []).filter((r) => Array.isArray(r) && isDay(r[0]) && num(r[3]) !== null).sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-RULE.REPORTS).map((r) => ({ d: r[0], em: past(r[2]) ? r[2] : null, mv: r[3] }));
    if (past8.length < RULE.REPORTS_MIN) return null;
    const term = ok(X.term), same = term && term.earnings && cut(term.earnings.date) === d, em = E.impliedNext && past(E.impliedNext.em) ? E.impliedNext.em : same && term.eventMove && past(term.eventMove.meanAbs) ? term.eventMove.meanAbs : null;
    const mean = past8.reduce((a, r) => a + Math.abs(r.mv), 0) / past8.length, many = ["four", "five", "six", "seven", "eight"][past8.length - 4], when = F.day(d) + (WHEN[nx.when] || "") + (nx.confirmed === true ? "." : ", estimated.");
    const code = same && term.silent ? term.silent.eventMove : null;
    return {
      id: "report", kind: n === 0 ? `${ctx.t} reports today` : `Sessions to ${ctx.t}\u2019s next report`, href: page(ctx, "m-events"), place: "earnings", day: ctx.day, n, date: d, sure: nx.confirmed === true, past: past8, em, mean,
      figure: { unit: "int", v: n }, tone: "white",
      say: em === null ? `The last ${many} moved it \u00b1${F.pct(mean, 1)} on average.` : `Options price \u00b1${F.pct(em, 1)}. The last ${many} averaged \u00b1${F.pct(mean, 1)}.`,
      note: when + (em === null && Object.prototype.hasOwnProperty.call(SILENT, code) ? " " + SILENT[code] : ""),
    };
  }

  function sceneAhead(p, ctx) {
    if (!p.card.engine || !fresh(ctx, ctx.card, 1)) return null;
    const steps = DAY.stepsOf(p.card, ctx.day).slice(0, RULE.MOST), priced = steps.filter((s) => s.sd !== null);
    if (priced.filter((s) => s.k === 1).length < 2) return null;
    const top = priced.reduce((a, b) => (b.sd > a.sd ? b : a)), first = top.k === 1 ? null : (Array.isArray(ctx.days) ? ctx.days : []).find((d) => d > top.from && d > ctx.day);
    if (first === undefined) return null;
    return {
      id: "ahead", kind: `${ctx.t}\u2019s largest ${first === null ? "day" : "days"} ahead`, href: page(ctx, "m-vol"), place: "volatility", day: ctx.card, steps, marks: [], top,
      figure: { unit: "move", v: top.sd, dp: 2 }, tone: "white", say: first === null ? `Options price it on ${DAY.daySaid(top.to)}.` : `Options price it a day, on average, from ${F.day(first)} to ${F.day(top.to)}.`, note: "One standard deviation, from at-the-money options.",
    };
  }

  function nice(range, most) {
    const raw = range / Math.max(1, most), mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  }

  function axisOf(ctx, scenes) {
    const S = ctx.px, by = (id) => scenes.find((s) => s && s.id === id) || null, odds = by("odds"), money1 = by("money"), deal = by("dealers"), iv = (vols({ panels: ctx.panels }).pop() || {}).v;
    const ends = odds ? odds.ends : [], wide = Math.exp(2 * (past(iv) ? iv : 0.3) * Math.sqrt(RULE.SESSIONS / RULE.YEAR));
    let lo = ends.length ? Math.max(S * 0.02, S - RULE.WIDE * (S - Math.min(S, ends[0]))) : S / wide, hi = ends.length ? S + RULE.WIDE * (Math.max(S, ends[1]) - S) : S * wide;
    const R = Math.max(Math.log(hi / S), Math.log(S / lo)) * RULE.FAR, low = S * Math.exp(-R), top = S * Math.exp(R);
    for (const v of [deal && deal.flip, deal && deal.walls.call, deal && deal.walls.put, money1 && money1.top.k]) if (past(v) && v >= low && v <= top) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const pad = (hi - lo) * RULE.PAD;
    lo = Math.max(lo - pad, lo * 0.5); hi += pad;
    const ticks = [], step = nice(hi - lo, 6);
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return Object.freeze({ lo, hi, px: S, n: odds ? odds.s : RULE.SESSIONS, ticks });
  }

  function name(p) {
    const c = p && p.card, none = (why) => ({ t: c ? c.ticker : null, day: null, said: null, scenes: [], why });
    if (!c || !isDay(c.sessionDate) || !c.panels) return none("No stored card is held for this name.");
    const ctx = dayOf(p);
    ctx.panels = c.panels;
    if (!past(ctx.px)) return none("The card holds no price for this name.");
    const old = isDay(p.expected) ? passed(ctx.days, ctx.day, p.expected) : 0;
    if (old === null || old > RULE.LAG) return none(`The last full read of ${ctx.t} is from ${F.day(ctx.day)}.`);
    const one = [scenePrice, sceneMoney, sceneDealers, sceneOdds].map((f) => f(p, ctx)), axis = axisOf(ctx, one), rest = [sceneFear(p, ctx), sceneReport(p, ctx) || sceneAhead(p, ctx)];
    const scenes = one.concat(rest).filter(Boolean);
    for (const s of scenes) if (s.level) { s.axis = axis; s.closes = ctx.year; }
    if (scenes.length < 2) return none("Too little is held to tell this name\u2019s day.");
    return { t: ctx.t, day: ctx.day, said: DAY.daySaid(ctx.day), done: !ctx.going, at: F.axis(ctx.at, ctx.day), scenes, why: null };
  }

  function moneyOf(feed, t, day) {
    if (!feed || !Array.isArray(feed.rows) || (feed.session || feed.sessionDate) !== day) return null;
    const own = { n: 0, total: 0, up: 0, down: 0, flat: 0, most: heldOf(feed) };
    for (const r of feed.rows) {
      if (!r || typeof r.t !== "string" || rootOf(r.t) !== t || !past(num(r.prem)) || (r.cp !== "C" && r.cp !== "P")) continue;
      const s = sided(r);
      if (!s) continue;
      own.n += 1; own.total += s.ask + s.bid + s.flat; own.flat += s.flat;
      own.up += r.cp === "C" ? s.ask : s.bid; own.down += r.cp === "C" ? s.bid : s.ask;
    }
    return own;
  }

  function flagSaid(flag) {
    if (!flag) return null;
    if (flag.most !== null) return flag.n ? `${flag.n === 1 ? "One" : flag.n} among the market\u2019s ${flag.most} largest windows, ${money(flag.total)}.` : `None among the market\u2019s ${flag.most} largest flagged windows.`;
    return flag.n ? `${flag.n === 1 ? "One flagged window" : plural(flag.n, "flagged window")}, ${money(flag.total)}.` : "No flagged window.";
  }

  function nextOf(r, day) {
    const ahead = Number.isInteger(r.ahead) && r.ahead >= 0 ? r.ahead : null, date = isDay(r.report) && r.report >= day ? r.report : null;
    if (ahead === null && date === null) return null;
    return { ahead, date, said: ahead === 0 ? "Reports today." : ahead !== null && (ahead <= RULE.NEXT || !date) ? `Reports in ${plural(ahead, "session")}.` : `Next report dated ${F.day(date)}.` };
  }

  function list(p) {
    const none = (why) => ({ t: null, day: null, said: null, scenes: [], why });
    if (!p || !isDay(p.day)) return none("No price is held for this list yet.");
    const size = (r) => (num(r.z) === null ? -1 : Math.abs(r.z)), rows = (Array.isArray(p.rows) ? p.rows : []).filter((r) => r && typeof r.t === "string" && num(r.chg) !== null).sort((a, b) => size(b) - size(a) || Math.abs(b.chg) - Math.abs(a.chg) || (a.t < b.t ? -1 : 1)).slice(0, RULE.MOST);
    if (!rows.length) return none("No name on this list has a price today.");
    const P = p.paths && p.paths.day === p.day && num(p.paths.open) !== null ? p.paths : null, open = P ? P.open : F.open(p.day), at = num(p.at), so = p.going ? ", so far." : ".";
    const scenes = rows.map((r) => {
      const own = P ? P.at(r.t) : null, x = num(r.z), flag = moneyOf(p.alerts, r.t, p.day), next = nextOf(r, p.day), path = own && own.im !== null ? own.z.map((z, i) => ({ m: num(P.mins[i]), z: num(z), v: num(own.move[i]) })).filter((q) => q.m !== null && q.z !== null) : [];
      if (path.length && x !== null && at !== null && at > path[path.length - 1].m) path.push({ m: at, z: x, v: r.chg });
      return {
        id: "one", kind: r.t, t: r.t, href: "/flows/ticker/?t=" + encodeURIComponent(r.t), place: r.t, level: true, day: p.day, open, path, z: x, chg: r.chg, flag, next, at,
        figure: { unit: "pct", v: r.chg, dp: 2, signed: true }, tone: r.chg > 0 ? "up" : r.chg < 0 ? "down" : "white",
        say: x === null ? "No implied day is held for it." : `That is ${impliedDays(Math.abs(x))}${so}`,
        note: [flagSaid(flag), next ? next.said : null].filter(Boolean).join(" "),
      };
    });
    const most = Math.max(...scenes.map((s) => (s.flag ? s.flag.total : 0)));
    for (const s of scenes) { s.most = most; s.top = Math.max(RULE.ROOM, 1.08 * Math.max(Math.abs(s.z || 0), ...s.path.map((q) => Math.abs(q.z)))); }
    return { t: null, day: p.day, said: DAY.daySaid(p.day), done: !p.going, at, scenes, why: null };
  }

  function figure(f) {
    if (f && f.unit === "px") return px2(f.v);
    if (f && f.unit === "odds") return "1 in " + F.int(f.v);
    if (f && f.unit === "money" && f.signed) return F.money(f.v, true);
    return DAY.figureText(f);
  }

  function laid(got) {
    if (got.p === null) return { kind: `${F.day(got.date)}, ${px2(got.v)}`, figure: UI.DASH, tone: "white", say: got.why };
    return { kind: `The finish on ${F.day(got.date)}`, figure: share(got.p), tone: "ice", say: `Options put that chance ${got.up ? "above" : "below"} ${px2(got.v)}.` };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { playModel: Object.freeze({ name, list, figure, laid, passed, closes, volYear, windowsOf, gammaAt, axisOf, share, far: (day, d) => span(day, d) > RULE.LATER, RULE }) }));
})();
