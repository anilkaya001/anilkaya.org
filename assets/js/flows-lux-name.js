(() => {
  "use strict";

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const ok = (p) => (p && p.status === "ok" ? p : null);
  const settled = (p) => (p && p.status !== "pending" && !p.loading ? p : null);
  const known = (xs) => (Array.isArray(xs) ? xs.filter((v) => num(v) !== null) : []);
  const last = (xs) => { const v = known(xs); return v.length ? v[v.length - 1] : null; };
  const bound = (v, a, b) => Math.max(a, Math.min(b, v));
  const YEAR = Math.sqrt(252), LEAST = 20, SHORTEST = 3;
  const CELLS = Object.freeze({
    name: ["day", "iv", "rv", "np", "gex", "vol", "pc", "oi", "score"],
    fund: ["day", "iv", "rv", "vrp", "skew", "flow", "flip", "corr", "range"],
    spare: ["range", "vrp", "skew", "flip", "corr", "flow"],
  });
  const LABEL = Object.freeze({ day: ["Day"], iv: ["Implied", "30d"], rv: ["Realised", "21d"], np: ["Net premium"], gex: ["Dealer \u03b3", "1%"], vol: ["Volume", "lots"], pc: ["Put/call", "lots"], oi: ["Open interest"], score: ["Score"],
    vrp: ["IV \u2212 RV", "pts"], skew: ["Skew", "25\u0394"], flow: ["Net premium"], flip: ["Gamma flip"], corr: ["Spot\u2013vol"], range: ["In its year"] });

  const SHORT = Object.freeze({ np: ["Premium", "Prem.", "Net"], flow: ["Premium", "Prem.", "Net"], gex: ["Gamma", "\u03b3"], ts: ["Term"], rvol: ["Vol."], si: ["Short"], pc: ["P/C"], oi: ["Open int.", "OI"], flip: ["Flip"], corr: ["Corr."], range: ["Year"], rv: ["Real."] });

  function quant(xs, p) {
    const v = known(xs).sort((a, b) => a - b);
    if (!v.length) return null;
    const i = (v.length - 1) * p, j = Math.floor(i);
    return v[j] + (v[Math.min(j + 1, v.length - 1)] - v[j]) * (i - j);
  }

  function place(xs, v) {
    const k = known(xs), n = k.length;
    if (num(v) === null || n < LEAST) return null;
    const eps = 1e-9 * Math.max(Math.abs(v), 1e-9);
    let at = 0, under = 0;
    for (const q of k) { if (q <= v + eps) at++; if (q < v - eps) under++; }
    return { p: at / n, n, top: at === n, low: under === 0 };
  }

  const th = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const centile = (p) => Math.floor(100 * p + 0.5 + 1e-9);
  const placed = (r) => (!r ? "" : r.top ? "highest of " + r.n : r.low ? "lowest of " + r.n : th(bound(centile(r.p), 1, 99)) + " pct of " + r.n);
  const far = (r) => (r ? Math.abs(2 * r.p - 1) : 0.4);

  function unpack(series) {
    if (!series || !Array.isArray(series.x)) return [];
    const k = num(series.s) || 0, f = k >= 0 ? 10 ** k : 1 / 10 ** -k;
    return series.x.map((v) => (num(v) === null ? null : v * f));
  }

  function realised(px, n) {
    const r = px.map((v, i) => (i && num(v) !== null && num(px[i - 1]) !== null && v > 0 && px[i - 1] > 0 ? Math.log(v / px[i - 1]) : null));
    return px.map((_, i) => {
      if (i < n) return null;
      const w = r.slice(i - n + 1, i + 1);
      if (w.includes(null)) return null;
      const m = w.reduce((a, b) => a + b, 0) / n;
      return Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) * YEAR;
    });
  }

  function daysOf(hist) {
    const t0 = hist && Array.isArray(hist.dd) ? Date.parse(hist.d0 + "T00:00:00Z") : NaN;
    return Number.isFinite(t0) ? hist.dd.map((d) => new Date(t0 + d * 864e5).toISOString().slice(0, 10)) : [];
  }

  function bars(card) {
    const ctx = ok(card && card.panels && card.panels.context), keys = ctx && Array.isArray(ctx.candleKeys) ? ctx.candleKeys : [], rows = ctx && Array.isArray(ctx.candles) ? ctx.candles : [];
    const d = keys.indexOf("date"), c = keys.indexOf("close");
    return { day: rows.map((r) => r[d]), px: rows.map((r) => num(r[c])) };
  }

  function held(card) {
    const ctx = ok(card && card.panels && card.panels.context), keys = ctx && Array.isArray(ctx.candleKeys) ? ctx.candleKeys : [], at = ["date", "open", "high", "low", "close", "volume"].map((k) => keys.indexOf(k)), out = { v: 1, tf: "1d", unit: "day", status: "ok", stored: true, asOf: card && card.generatedAt, n: 0, t: [], o: [], h: [], l: [], c: [], vol: [], m: null, counts: {} };
    if (at.slice(0, 5).some((i) => i < 0) || !Array.isArray(ctx.candles)) return null;
    for (const row of ctx.candles) {
      const [d, o, hi, lo, c, v] = at.map((i) => (i < 0 ? null : row[i])), t = /^\d{4}-\d\d-\d\d$/.test(d) ? Date.parse(d + "T00:00:00Z") / 1000 : NaN;
      if (!Number.isFinite(t) || [o, hi, lo, c].some((x) => num(x) === null || x <= 0) || hi < Math.max(o, c) || lo > Math.min(o, c) || (out.n && t <= out.t[out.n - 1])) continue;
      out.t.push(t); out.o.push(o); out.h.push(hi); out.l.push(lo); out.c.push(c); out.vol.push(num(v)); out.n++;
    }
    return out.n ? out : null;
  }

  function first(b, W, H) {
    const x1 = W - 78, n = Math.min(b ? b.n : 0, Math.max(40, Math.min(130, Math.floor(x1 / 4.6))));
    if (!b || b.n < 40 || !(x1 >= 160) || !(H >= 160)) return null;
    const at = b.n - n, floor = H - 22, y0 = 26, y1 = Math.round(floor * 0.82) - 4, means = [20, 50].flatMap((k) => b.c.map((_, i) => (i < at || i + 1 < k ? null : b.c.slice(i + 1 - k, i + 1).reduce((p, q) => p + q, 0) / k)).filter((v) => v !== null));
    const lo = Math.min(...b.l.slice(at), ...means), hi = Math.max(...b.h.slice(at), ...means), pad = (hi - lo) * 0.06 || hi * 0.01;
    return b.c.slice(at).map((v, i) => [(i + 0.5) * x1 / (n + 3), y0 + (hi + pad - v) / (hi - lo + 2 * pad) * (y1 - y0)]);
  }

  const vols = (card) => {
    const vc = ok(card && card.panels && card.panels.volContext), rk = vc && ok(vc.ivRank);
    return rk && Array.isArray(rk.rows) ? rk.rows.filter((r) => r && typeof r.date === "string" && num(r.vol) !== null).sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
  };

  function premium(card, cardX) {
    const vr = ok(cardX && cardX.vrp), { day, px } = bars(card), rv = realised(px, 21), at = new Map(day.map((d, i) => [d, rv[i]])), by = new Map();
    if (vr && vr.series && Array.isArray(vr.series.d) && Array.isArray(vr.series.x)) vr.series.d.forEach((d, i) => { if (num(vr.series.x[i]) !== null) by.set(d, vr.series.x[i]); });
    for (const r of vols(card)) if (num(at.get(r.date)) !== null) by.set(r.date, r.vol - at.get(r.date));
    const d = [...by.keys()].sort();
    return { d, x: d.map((k) => by.get(k)) };
  }

  function volYear(card, cardX) {
    const vr = ok(cardX && cardX.vrp), { day, px } = bars(card), rv = realised(px, 21), at = new Map(day.map((d, i) => [d, rv[i]])), near = new Map(vols(card).map((r) => [r.date, r.vol])), by = new Map(), off = [];
    if (vr && vr.series && Array.isArray(vr.series.d) && Array.isArray(vr.series.x)) vr.series.d.forEach((d, i) => {
      const x = num(vr.series.x[i]), r = num(at.get(d) ?? null);
      if (x === null || r === null || !(x + r > 0)) return;
      by.set(d, x + r);
      if (near.has(d)) off.push(Math.abs(x + r - near.get(d)));
    });
    if (off.length < LEAST || quant(off, 0.9) > 0.01) return [];
    for (const [d, v] of near) by.set(d, v);
    return [...by.keys()].sort().map((d) => by.get(d));
  }

  const FIELD = Object.freeze({ px: "px", prev: "prev", chg: "chg", net: "net", iv: "iv30", ivp: "iv30p", rank: "ivRank", pcr: "pcr", cv: "cv", pv: "pv" });
  function today(body, ticker) {
    const r = body && body.status === "ok" && body.rows ? body.rows[ticker] : null, at = body && body.fresh ? Date.parse(body.fresh.readAt) : NaN;
    if (!Array.isArray(r) || !Array.isArray(body.fields) || !/^\d{4}-\d\d-\d\d$/.test(body.session) || !Number.isFinite(at)) return null;
    const out = { ticker, session: body.session, at };
    for (const k in FIELD) { const i = body.fields.indexOf(FIELD[k]); out[k] = i < 0 ? null : num(r[i]); }
    out.vol = out.cv === null || out.pv === null ? null : out.cv + out.pv;
    return out.px === null ? null : out;
  }
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function whenOf(day, from, F) {
    const a = Date.parse(day + "T00:00:00Z"), b = Date.parse(from + "T00:00:00Z"), d = (b - a) / 864e5;
    return d > 0 && d < 7 ? DAYS[new Date(a).getUTCDay()] : F.day(day);
  }

  function onCurve(pf, x) {
    const pts = pf && Array.isArray(pf.x) && Array.isArray(pf.g) ? pf.x.map((v, i) => [num(v), num(pf.g[i])]).filter((p) => p[0] !== null && p[1] !== null).sort((a, b) => a[0] - b[0]) : [];
    if (num(x) === null || pts.length < 2 || x < pts[0][0] || x > pts[pts.length - 1][0]) return null;
    const i = Math.max(1, pts.findIndex((p) => p[0] >= x)), [xa, a] = pts[i - 1], [xb, b] = pts[i];
    return xb === xa ? b : a + (b - a) * (x - xa) / (xb - xa);
  }

  function reads(card, feed) {
    const P = (card && card.panels) || {}, zg = ok(P.levels) ? P.levels.zeroGamma : null, spot = num(card && card.spot) !== null ? card.spot : last(bars(card).px);
    const list = [["feed", num(feed ?? null)], ["strikes", num(card && card.regime ? card.regime.bookGamma : null)], ["curve", onCurve(zg && zg.profile, spot)]].filter((r) => r[1] !== null);
    const top = Math.max(0, ...list.map((r) => Math.abs(r[1]))), said = list.filter((r) => top > 0 && Math.abs(r[1]) >= 0.1 * top);
    return { list, split: said.some((r) => r[1] > 0) && said.some((r) => r[1] < 0) };
  }

  function stand(card, feed, F, own, at) {
    const zg = card && ok(card.panels && card.panels.levels) ? card.panels.levels.zeroGamma : null, flip = num(zg && zg.px), spot = num(at) ?? num(card && card.spot) ?? num(last(bars(card).px)), r = reads(card, feed);
    const g = r.list.reduce((a, q) => (Math.abs(q[1]) > Math.abs(a) ? q[1] : a), 0), d = flip === null || !(spot > 0) ? null : flip / spot - 1;
    if (!g || (r.split && !own)) return null;
    const side = r.split ? "The reads of dealer gamma disagree" : "Dealers are " + (g > 0 ? "long" : "short") + " gamma";
    return side + (d === null ? ", with no flip on record." : "; the flip is " + (Math.abs(d) < 5e-4 ? "at the price, " : F.pct(Math.abs(d), 1) + (d < 0 ? " below, at " : " above, at ")) + F.px(flip) + ".");
  }

  function strip(card, cardX, hist, F, now) {
    const T = now && card && now.session > card.sessionDate ? now : null, was = T ? whenOf(card.sessionDate, T.session, F) : "", going = T && T.going ? " so far" : "";
    const P = (card && card.panels) || {}, X = settled(cardX) || {}, H = settled(hist), fund = card.depth === "index" || card.depth === "fund", wait = !settled(cardX) || (!fund && !settled(hist));
    const { day, px } = bars(card), cells = new Map(), tone = (v) => (v > 0 ? "up" : v < 0 ? "down" : "flat");
    const dated = (c, t) => (t && T && !c.live ? was + " \u00b7 " + t : t || (T && !c.live ? was : ""));
    const add = (id, c) => cells.set(id, { id, label: LABEL[id][0], unit: LABEL[id][1] || "", tone: "white", k: 0.6, ...c, was: T && !c.live, note: dated(c, c.note), brief: c.brief ? dated(c, c.brief) : "" });
    const lit = (v) => T !== null && num(v) !== null, sofar = (r) => (r ? (going ? placed(r).replace(/ of \d+$/, "") + going : placed(r)) : "");
    const spread = (xs, say, more) => ({ facts: (more || []).concat([["Median", say(quant(xs, 0.5))], ["Middle half", say(quant(xs, 0.25)) + " to " + say(quant(xs, 0.75))], ["Lowest", say(quant(xs, 0))], ["Highest", say(quant(xs, 1))], ["Sessions", String(known(xs).length)]]) });
    const span = (xs, v) => { const a = Math.min(quant(xs, 0.01), v), b = Math.max(quant(xs, 0.99), v), pad = (b - a) * 0.02; return { lo: a - pad, hi: b + pad }; };

    const ret = px.slice(1).map((v, i) => (v !== null && px[i] ? v / px[i] - 1 : null)), ctx = ok(P.context);
    const chg = ctx && num(ctx.changePct) !== null ? ctx.changePct : last(ret), ivs = vols(card), prev = ivs.find((r) => r.date < card.sessionDate);
    if (chg !== null && known(ret).length >= LEAST) {
      const live = lit(T && T.chg), v = live ? T.chg : chg, base = live ? (T.ivp !== null ? T.ivp : (ivs.find((r) => r.date <= card.sessionDate) || {}).vol) : null, one = live ? (num(base) === null ? null : base / YEAR) : prev ? prev.vol / YEAR : null;
      const top = Math.max(quant(known(ret).map(Math.abs), 0.985), Math.abs(v), one === null ? 0 : one) * 1.04, r = place(ret, v), n = one === null ? null : Math.abs(v) / one;
      add("day", { live, fig: F.pct(v, 2, true), v, tone: tone(v), lo: -top, hi: top, rug: ret, refs: live ? [{ v: chg }] : [], jaws: one === null ? null : [-one, one], k: one === null ? far(r) : bound(n / 2, 0.25, 1),
        note: one === null ? placed(r) : (n < 0.05 ? "<0.1" : F.px(n, 1)) + " implied days", lead: "The bracket is one implied day, from the previous close\u2019s volatility.", ...spread(ret, (q) => F.pct(q, 2, true), [live ? [was, F.pct(chg, 2, true)] : null, ["Implied day", one === null ? null : "\u00b1" + F.pct(one, 2)], ["Against the year", placed(r)]].filter(Boolean)) });
    }

    const cone = ok(X.cone), t30 = cone && Array.isArray(cone.tenors) ? cone.tenors.find((t) => t.days === 30) : null, pm = ok(P.pricedMove);
    const near = ivs.map((r) => r.vol), ivs1y = volYear(card, X), dense = ivs1y.length >= 5 * LEAST, ivWas = t30 && num(t30.iv) !== null ? t30.iv : pm ? num(pm.iv30) : null, ivLive = lit(T && T.iv), iv = ivLive ? T.iv : ivWas;
    if (iv !== null) {
      const box = t30 && ["min", "q1", "median", "q3", "max", "pct"].every((k) => num(t30[k]) !== null) ? t30 : null, wide = box ? (box.q3 - box.q1) * 3.5 : 0;
      const at = box && !ivLive ? { p: box.pct, n: box.samples, top: box.pct >= 1, low: iv <= box.min } : ivLive && T.rank !== null ? { p: T.rank / 100 } : null;
      add("iv", { live: ivLive, fig: F.pct(iv, 1), v: iv, tone: "ice", k: 0.35 + 0.65 * far(at), wait: !box && wait, refs: ivLive && ivWas !== null ? [{ v: ivWas }] : [],
        ...(box ? { lo: Math.max(box.min, Math.min(iv, box.q1 - wide)), hi: Math.min(box.max, Math.max(iv, box.q3 + wide)), ...(dense ? { rug: ivs1y } : { rug: [], band: [box.q1, box.q3], mid: box.median }), note: ivLive ? (T.rank === null ? "" : "rank " + Math.round(T.rank) + " \u00b7 ") + was + " " + F.pct(ivWas, 1) : placed(at),
          lead: dense ? "Each line is one session of the past year, at 30 days." : "The box is the middle half of its own year at 30 days; the line is the whole year.", facts: [["Median", F.pct(box.median, 1)], ["Middle half", F.pct(box.q1, 1) + " to " + F.pct(box.q3, 1)], ["Lowest", F.pct(box.min, 1)], ["Highest", F.pct(box.max, 1)], ["Sessions", String(box.samples)]] } : near.length >= LEAST ? { ...span(near, iv), rug: near, k: 0.35 + 0.65 * far(place(near, iv)), note: placed(place(near, iv)), lead: "Each line is one of the card\u2019s last sessions.", ...spread(near, (q) => F.pct(q, 1)) } : {}) });
    }

    const rv = realised(px, 21), rvNow = num(rv[rv.length - 1]), rvHeld = ok(X.rv) ? num(X.rv.cc21) : null;
    if (rvNow !== null && known(rv).length >= LEAST) {
      const r = place(rv, rvNow);
      add("rv", { fig: F.pct(rvHeld !== null && Math.abs(rvHeld - rvNow) < 0.002 ? rvHeld : rvNow, 1), v: rvNow, k: 0.35 + 0.65 * far(r), ...span(rv, rvNow), rug: rv, note: placed(r), lead: "Each line is a 21-session window of this card\u2019s closes, annualised.", ...spread(rv, (v) => F.pct(v, 1)) });
    }

    const V = (H && H.volume) || {}, on = daysOf(H), at = new Map(day.map((d, i) => [d, px[i]])), live = H && !H.off;
    const g = live && H.gex ? unpack(H.gex.g).map((v, i) => (v !== null && num(at.get(on[i])) !== null ? v * at.get(on[i]) ** 2 / 100 : null)) : [];
    const past = (id, xs, say, o, late, own) => {
      const last = xs.length ? num(xs[xs.length - 1]) : null, live = lit(late), v = live ? late : last, same = own && num(own.v) !== null && last !== null && Math.abs(own.v - last) <= own.unit * 0.51;
      if (last === null || known(xs).length < LEAST) return;
      const r = place(xs, v);
      add(id, { live, fig: say(live || !same ? v : own.v), v, k: 0.35 + 0.65 * far(r), ...span(xs, v), rug: xs, refs: live ? [{ v: last }] : [], note: live ? sofar(r) : placed(r), lead: "Each line is one session of the past year.", ...spread(xs, say, live ? [[was, say(same ? own.v : last)]] : []), ...o(v) });
    };
    if (live) {
      past("np", unpack(V.np), (v) => F.money(v, true), (v) => ({ tone: tone(v), zero: true, lead: "Net call premium less net put premium, one line a session." }), T && T.net, ok(P.path) && V.np ? { v: P.path.netPremium, unit: 10 ** (num(V.np.s) || 0) } : null);
      past("gex", g, (v) => F.money(v, true), (v) => ({ tone: v < 0 ? "amber" : "ice", zero: true, ...(reads(card, v).split ? { note: "signs disagree" } : {}), lead: "Dollars of stock dealers trade per 1% move, at each day\u2019s own close." }));
      past("vol", unpack(V.vol), (v) => F.num(v), () => ({}), T && T.vol);
      past("pc", unpack(V.pc), (v) => F.px(v, 2), () => ({}), T && T.pcr);
      past("oi", unpack(V.oi), (v) => F.num(v), () => ({}));
    }

    const so = ok(P.scoreOverlay), scores = so && Array.isArray(so.rows) ? so.rows.map((r) => num(r && r.score)) : [], score = num(card.score);
    if (score !== null) add("score", { fig: F.signed(score), v: score, tone: tone(score), lo: -100, hi: 100, from: 0, rug: scores, k: 0.35 + 0.65 * Math.abs(score) / 100, note: num(card.conviction) === null ? known(scores).length + " sessions" : "agreement " + card.conviction });

    const pr = premium(card, X), exWas = ok(X.vrp) && X.vrp.exAnte ? num(X.vrp.exAnte.vrp) : null, exLive = exWas !== null && ivLive && rvNow !== null, ex = exLive ? T.iv - rvNow : exWas, pts = (v) => F.signed(v * 100, 1);
    if (ex !== null && known(pr.x).length >= LEAST) {
      const r = place(pr.x, ex);
      add("vrp", { live: exLive, fig: pts(ex), v: ex, k: 0.35 + 0.65 * far(r), ...span(pr.x, ex), rug: pr.x, refs: exLive ? [{ v: exWas }] : [], zero: true, note: placed(r), lead: "30-day implied less the realised volatility of the 21 sessions before.", ...spread(pr.x, pts, exLive ? [[was, pts(exWas)]] : []) });
    }
    const sk = ok(X.skew), rr = sk && sk.series ? sk.series.rr25 : null;
    if (sk && num(sk.rr25) !== null && known(rr).length >= LEAST) {
      const r = place(rr, sk.rr25);
      add("skew", { fig: pts(sk.rr25), v: sk.rr25, k: 0.35 + 0.65 * far(r), ...span(rr, sk.rr25), rug: rr, zero: true, note: placed(r), lead: "Put volatility less call volatility at 25 delta, in points.", ...spread(rr, pts) });
    }
    const path = ok(P.path), leg = path && Array.isArray(path.series) ? path.series.map((r) => (Array.isArray(r) ? num(r[1]) : null)) : [];
    if (path && num(path.netPremium) !== null && known(leg).length > 2) {
      const end = path.netPremium, live = lit(T && T.net), v = live ? T.net : end, all = known(leg).concat(0, v), a = Math.min(...all), b = Math.max(...all);
      if (live) add("flow", { live, fig: F.money(v, true), v, tone: tone(v), lo: a, hi: b, from: 0, rug: [], zero: true, refs: [{ v: end }], k: bound(Math.abs(v) / (Math.max(-a, b) || 1), 0.3, 1), note: was + " " + F.money(end, true), facts: [[was, F.money(end, true)], [was + " low", F.money(Math.min(...known(leg), 0), true)], [was + " high", F.money(Math.max(...known(leg), 0), true)]], lead: "Net call premium less net put premium" + (going ? ", so far." : ".") });
      else add("flow", { fig: F.money(v, true), v, tone: tone(v), lo: a, hi: b, from: 0, rug: [], zero: true, k: bound(Math.abs(v) / (Math.max(-a, b) || 1), 0.3, 1), note: F.money(a, true) + " to " + F.money(b, true), lead: "Where the session ended between its own low and high." });
    }
    const zg = ok(P.levels) && P.levels.zeroGamma ? num(P.levels.zeroGamma.px) : null, spot = T ? T.px : num(card.spot) !== null ? card.spot : last(px);
    if (zg !== null && spot) add("flip", { live: T !== null, fig: F.px(zg), v: spot, lo: spot * 0.9, hi: spot * 1.1, rug: [], refs: [{ v: zg }], k: 0.6, note: reads(card, null).split ? "signs disagree" : "spot " + F.pct(spot / zg - 1, 1, true), lead: "The tick is the price where dealer gamma changes sign; the light is spot." });
    const dyn = ok(X.ivDyn), rho = dyn ? num(dyn.spotVolCorr) : null;
    if (rho !== null) add("corr", { fig: F.signed(rho, 2), v: rho, lo: -1, hi: 1, from: 0, rug: [], zero: true, k: Math.abs(rho), note: "correlation, " + (num(dyn.changes) || 60) + " days", brief: (num(dyn.changes) || 60) + " days", lead: "Daily changes of price against changes of 30-day volatility." });
    const year = px.slice(-252);
    if (known(year).length >= LEAST) {
      const v = T ? T.px : last(year), a = Math.min(quant(year, 0), v), b = Math.max(quant(year, 1), v), pos = !T && ctx && num(ctx.week52Pos) !== null ? ctx.week52Pos : b > a ? (v - a) / (b - a) : null;
      if (pos !== null) add("range", { live: T !== null, fig: F.pct(pos, 0), v, lo: a, hi: b, rug: year, k: 0.35 + 0.65 * Math.abs(2 * bound(pos, 0, 1) - 1), note: F.px(a, 0) + " to " + F.px(b, 0), lead: "Where the last close stands between the year\u2019s low and high.", ...spread(year, (q) => F.px(q)) });
    }

    const want = fund ? CELLS.fund : CELLS.name.map((k) => (k === "score" && score === null ? "range" : k)), out = [];
    for (const id of want) if (cells.has(id)) out.push(cells.get(id)); else if (wait && id !== "score") out.push({ id, label: LABEL[id][0], unit: LABEL[id][1] || "", wait: true });
    for (const id of CELLS.spare) if (out.length < 9 && cells.has(id) && !out.some((c) => c.id === id)) out.push(cells.get(id));
    return out;
  }

  const letter = (n) => (n > 26 ? letter(Math.floor((n - 1) / 26)) : "") + String.fromCharCode(97 + (n - 1) % 26);

  function runs(list) {
    const out = [];
    for (let i = 0, j; i < list.length; i = j + 1) {
      for (j = i; j + 1 < list.length && list[j + 1] === list[j] + 1;) j++;
      out.push(j - i > 1 ? letter(list[i]) + "\u2013" + letter(list[j]) : list.slice(i, j + 1).map(letter).join(" "));
    }
    return out.join(" ");
  }

  function sentences(text) {
    const t = String(text || "").trim(), out = [];
    let a = 0;
    for (let i = 0; i < t.length; i++) if (/[.!?]/.test(t[i]) && (i + 1 === t.length || (/\s/.test(t[i + 1]) && /[A-Z0-9"\u201c($+\u2212]/.test(t[i + 2] || "")))) { out.push(t.slice(a, i + 1).trim()); a = i + 1; }
    if (a < t.length && t.slice(a).trim()) out.push(t.slice(a).trim());
    return out;
  }

  function stems(text) {
    const one = (sentences(text)[0] || "").replace(/[.!?]$/, ""), out = [one], cut = /[;:]\s+/g;
    for (let m; (m = cut.exec(one));) if (m.index > 20) out.push(one.slice(0, m.index));
    return out.sort((a, b) => b.length - a.length);
  }

  const RESTATES = /^\S+ scored \S+ this session[^;:]*[;:]\s+/;
  function whole(text, fits) {
    const t = String(text || "").trim(), m = RESTATES.exec(t), rest = m ? t[m[0].length].toUpperCase() + t.slice(m[0].length + 1) : "";
    for (const x of (rest ? stems(rest) : []).concat(stems(t))) if (x && fits(x + ".")) return x + ".";
    return null;
  }

  function bar(card, feed, F, text, own, fits, at) {
    const told = whole(text, fits), plain = card ? stand(card, feed, F, own || !told || /gamma/i.test(told), at) : null;
    return plain && fits(plain) ? plain : told;
  }

  function choose(items, most) {
    const kinds = ["now", "drivers", "tensions", "watch"].map((k) => items.map((it, i) => (it[0] === k ? i : -1)).filter((i) => i >= 0)), out = [];
    for (let k = 0; out.length < most && kinds.some((q) => q.length > k); k++) for (const q of kinds) if (q.length > k && out.length < most) out.push(q[k]);
    return out.sort((a, b) => a - b).map((i) => items[i]);
  }

  function once(items) {
    const seen = new Set();
    return items.filter(([kind, it]) => {
      const figs = (it && Array.isArray(it.cites) ? it.cites : []).map((c) => String(c.display)).filter((d) => /\d/.test(d)).sort().join("|"), key = kind + ":" + figs;
      if (figs && seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  const passed = (days, from, to) => new Set(days.filter((d) => d > from && d <= to)).size;
  const nearer = (unit, by) => String(unit).replace(/^in (\d+) sessions?$/, (all, n) => (n - by > 0 ? "in " + (n - by) + (n - by === 1 ? " session" : " sessions") : n - by === 0 ? "today" : ""));

  const model = Object.freeze({ passed, nearer, once, choose, onCurve, reads, stand, bar, strip, place, placed, quant, realised, unpack, premium, volYear, daysOf, bars, held, first, today, whenOf, sentences, stems, whole, runs, CELLS });
  if (typeof document === "undefined") { globalThis.__NameTest = model; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxName) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, pathOf, rule, fam, toneOf, hue, f1, f3, fade, nextId } = L;
  const POP = { "aria-haspopup": "dialog", "aria-controls": "fxPop", "aria-expanded": "false" };
  const put = (n, t) => { if (n.textContent !== t) n.textContent = t; };

  const EMPTY = ["day", "iv", "rv", null, null, null, null, null, null];
  function cellOf(id) {
    const n = h("button", { class: "ln-cell", type: "button", "data-cell": id, ...POP });
    n.lnk = h("span", { class: "ln-k" });
    n.lnu = h("i", null);
    n.lnv = h("b", { class: "ln-v" });
    n.lnr = h("span", { class: "lx-plot ln-r", "aria-hidden": "true" });
    n.lnn = h("span", { class: "ln-n" });
    n.lnl = h("span", { class: "ln-l" }, n.lnk, n.lnu);
    n.append(n.lnl, n.lnv, n.lnr, n.lnn);
    n.dataset.info = UI.info(() => {
      const c = n.lnc || {}, info = n.parentNode && n.parentNode.lnInfo, own = info && typeof info[id] === "function" ? info[id]() || {} : {};
      if (c.split && c.split.info) return c.split.info(c);
      const again = c.again ? h("button", { class: "ui-more", type: "button", onclick: (e) => { e.currentTarget.disabled = true; c.again(); } }, "Retry") : null;
      return { node: again, asOf: c.live && NOW.row ? F.time(NOW.row.at) : null, title: own.title || c.label + (c.unit ? " " + c.unit : ""), lead: own.lead || [c.lack, c.lead].filter(Boolean).join(" ") || null, facts: (own.facts || []).concat(c.facts || []), notes: (own.notes || []).concat(own.lead && c.lead ? [c.lead] : []) };
    });
    return n;
  }

  function fitLabels(row) {
    let open = [...row.children].filter((n) => n.lnc && n.lnl);
    for (const n of open) { put(n.lnk, n.lnc.label); put(n.lnu, n.lnc.unit); }
    for (let k = -1; open.length && k < 3; k++) {
      open = open.filter((n) => n.lnl.scrollWidth > n.lnl.clientWidth);
      for (const n of open) { const alt = SHORT[n.lnc.id] || []; put(n.lnu, ""); if (k >= 0) put(n.lnk, alt[Math.min(k, alt.length - 1)] || n.lnc.label); }
    }
    for (const n of row.children) if (n.lnt && n.lnc && n.lnc.split) for (const t of n.lnc.split.lines) { put(n.lnt, t); if (n.lnn.scrollWidth <= n.lnn.clientWidth) break; }
    const said = [...row.children].filter((n) => n.lnc && n.lnn && n.lnc.note && !n.lnt);
    for (const n of said) put(n.lnn, n.lnc.note);
    const over = () => said.filter((q) => q.lnn.scrollWidth > q.lnn.clientWidth);
    for (const n of over()) put(n.lnn, n.lnc.brief || n.lnc.note.replace(/ of \d+$/, ""));
    for (const n of over()) put(n.lnn, n.lnn.textContent.replace(/^\S+ \u00b7 /, ""));
  }

  const NOW = { row: null, asked: 0, busy: false, card: null, paint: null, wake: null };
  function now(card) {
    const r = NOW.row, m = UI.freshness.market();
    return r && card && r.ticker === card.ticker && r.session > card.sessionDate ? { ...r, going: m.open && m.today === r.session, was: whenOf(card.sessionDate, r.session, F) } : null;
  }
  function take(body) {
    const card = NOW.card;
    if (!card) return;
    const t = today(body, card.ticker), had = now(card);
    if (!t || !(t.session > card.sessionDate) || (had && had.at > t.at)) return;
    NOW.row = t;
    const read = new Date(t.at);
    if (Number.isFinite(read.getTime())) UI.freshness({ readAt: read.toISOString(), live: true, source: "strips" });
    const got = now(card);
    if (had && Object.keys(t).every((k) => t[k] === had[k])) return;
    if (NOW.paint) NOW.paint();
    const open = had ? null : document.querySelector('.ln-cell[data-cell="day"][aria-expanded="true"]');
    if (open) UI.openInfo(open);
    ask();
    if (NOW.wake) NOW.wake(!had || had.session !== got.session);
  }
  function read() {
    const m = UI.freshness.market(), card = NOW.card;
    if (!card || !m.weekday || !(m.today > card.sessionDate) || Date.now() - NOW.asked < 24e4) return;
    NOW.asked = Date.now();
    NOW.busy = true;
    fetch("/api/flows/lk?k=strips", { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then(take).catch(() => {}).finally(() => { NOW.busy = false; });
  }
  const follow = (wake, card) => { NOW.wake = wake; if (card && !NOW.card) NOW.card = card; read(); };

  const TOTAL = { v: null }, SPLIT = { ticker: null, v: null, last: null };
  function split(ticker, v) {
    const was = SPLIT.v;
    SPLIT.ticker = ticker;
    SPLIT.v = v;
    if (NOW.card) { if (NOW.paint && NOW.card.ticker === ticker) NOW.paint(); } else if (SPLIT.last && SPLIT.last[0].isConnected) paintCells(...SPLIT.last);
    const open = document.querySelector('.ln-cell[data-cell="day"][aria-expanded="true"]');
    if (open && (!v.marks || !was || was.say !== v.say)) UI.openInfo(open);
  }
  function marks(list) {
    const W = 6, H = 13, mid = H / 2, svg = s("svg", { class: "ln-m", viewBox: "0 0 " + (list.length * W + 1) + " " + H, width: list.length * W + 1, height: H, "aria-hidden": "true" });
    s("path", { class: "ln-m-0", d: "M0 " + mid + "H" + (list.length * W + 1) }, svg);
    list.forEach((m, i) => {
      const len = Math.max(1, Math.abs(m.v) * (mid - 0.5)), hollow = !m.sure && len > 2;
      s("rect", { class: "ln-m-b", "data-tone": m.tone, "data-sure": m.sure ? "1" : "0", x: 1 + i * W + (hollow ? 0.5 : 0), y: f1((m.v >= 0 ? mid - len : mid) + (hollow ? 0.5 : 0)), width: W - 2 - (hollow ? 1 : 0), height: f1(len - (hollow ? 1 : 0)) }, svg);
    });
    return svg;
  }
  function paintStrip(host, card, cardX, hist, info) {
    NOW.card = card;
    NOW.paint = () => paintStrip(host, card, cardX, hist, info);
    const cells = strip(card, cardX, hist, F, now(card)), gex = cells.find((c) => c.id === "gex");
    TOTAL.v = gex ? num(gex.v) : null;
    paintCells(host, cells, info, "Today inside its own year");
    ask();
  }
  function paintCells(host, cells, info, label) {
    const day = SPLIT.v && (!NOW.card || NOW.card.ticker === SPLIT.ticker) ? cells.find((c) => c.id === "day") : null;
    if (day) { day.split = SPLIT.v.marks ? SPLIT.v : null; day.lack = SPLIT.v.note || null; day.again = SPLIT.v.retry || null; }
    SPLIT.last = [host, cells, info, label];
    let row = host.querySelector(":scope > .ln-strip");
    if (!row) { row = h("div", { class: "ln-strip", role: "group" }); host.replaceChildren(row); }
    row.setAttribute("aria-label", label);
    if (!row.lnSeen && window.ResizeObserver) { row.lnSeen = new ResizeObserver(() => fitLabels(row)); row.lnSeen.observe(row); }
    const fresh = !row.lnDone, left = fresh ? 0 : row.scrollLeft;
    row.lnDone = true;
    const by = new Map([...row.children].filter((n) => n.dataset.cell).map((n) => [n.dataset.cell, n]));
    row.style.setProperty("--n", String(cells.length || 1));
    row.lnInfo = info || null;
    cells.forEach((c, i) => {
      const n = by.get(c.id) || cellOf(c.id), was = n.lnc;
      by.delete(c.id);
      n.lnc = c;
      if (row.children[i] !== n) row.insertBefore(n, row.children[i] || null);
      put(n.lnv, c.fig || "");
      if (c.split) { n.lnt = n.lnt || h("span", null); n.lnn.replaceChildren(marks(c.split.marks), n.lnt); put(n.lnt, c.split.lines[0]); } else { n.lnt = null; put(n.lnn, c.note || ""); }
      n.toggleAttribute("data-split", !!c.split);
      n.setAttribute("aria-label", [c.label + (c.unit ? " " + c.unit : ""), c.fig || "loading", c.split ? c.split.say : c.note].filter(Boolean).join(", "));
      n.toggleAttribute("data-wait", !!c.wait && !c.fig);
      n.toggleAttribute("data-was", !!c.was);
      n.lnv.dataset.tone = c.fig && c.tone !== "white" ? c.tone : "";
      const key = c.v === undefined ? "" : [c.v, c.lo, c.hi, (c.rug || []).length, ...(c.refs || []).map((r) => r.v)].join();
      if (c.lo !== undefined && (!was || was.key !== key)) rule(n.lnr, { ...c, fill: true, rug: c.rug, refs: (c.refs || []).concat(num(c.mid ?? null) === null ? [] : [{ v: c.mid }], c.zero && c.lo < 0 && c.hi > 0 ? [{ v: 0, tall: 4 }] : []) });
      c.key = key;
    });
    for (const n of [...row.children]) if (!cells.some((c) => c.id === n.dataset.cell)) n.remove();
    fitLabels(row);
    if (row.scrollLeft !== left) row.scrollLeft = left;
  }

  const LEVEL = Object.freeze({ call_wall: ["Call", "call"], put_wall: ["Put", "put"], gamma_flip: ["Flip", "flip"], max_pain: ["Pain", "pain"] });
  function berths(list, room) {
    const kept = [];
    for (const l of list) { const a = bound(l.x - l.w / 2, 0, room - l.w), b = a + l.w; if (l.x >= 0 && l.x <= room && kept.every((k) => b + 7 <= k.a || a >= k.b + 7)) kept.push({ ...l, a, b }); }
    return kept;
  }
  let pen = null;
  function wide(t) {
    if (!pen) { pen = document.createElement("canvas").getContext("2d"); pen.font = "11px " + getComputedStyle(document.body).fontFamily; }
    return pen.measureText(t).width;
  }
  function strikes(d, then) {
    const el = h("div", { class: "lx-plot ln-strikes" }), { row, dom, lo, hi, spot, marks } = d;
    stage(el, (host, W, H) => {
      const svg = svgIn(host, W, H, d.say), R = W - (d.solo ? 44 : 34), pad = d.solo ? 13 : 0, X = (K) => pad + (K - lo) / (hi - lo) * (R - 2 * pad), inside = (K) => num(K) !== null && K >= lo && K <= hi;
      const solo = !!d.solo, a0 = solo ? 4 : 18, a1 = solo ? H - 18 : 18 + Math.round((H - 62) * 0.56), b0 = solo ? a1 : a1 + 30, b1 = H - 18, id = nextId("h");
      s("rect", { width: 2, height: 4, class: "ftg-hatch" }, s("pattern", { id, width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, s("defs", null, svg)));
      if (num(row.sd) !== null && num(spot) !== null) { const p = bound(X(spot * Math.exp(-row.sd)), 0, R), q = bound(X(spot * Math.exp(row.sd)), 0, R); s("path", { class: "ftg-sig", d: "M" + f1(p) + " " + a0 + "H" + f1(q) + "V" + a1 + "H" + f1(p) + "ZM" + f1(p) + " " + b0 + "H" + f1(q) + "V" + b1 + "H" + f1(p) + "Z" }, svg); }
      const lines = marks.filter((m) => LEVEL[m.kind] && inside(m.px));
      for (const m of lines) s("path", { class: "ftg-lv ftg-lv-" + m.kind, d: "M" + f1(X(m.px)) + " " + a0 + "V" + a1 + "M" + f1(X(m.px)) + " " + b0 + "V" + b1 }, svg);
      if (inside(spot)) s("path", { class: "ftg-spotline", d: "M" + f1(X(spot)) + " " + a0 + "V" + a1 + "M" + f1(X(spot)) + " " + b0 + "V" + b1 }, svg);

      const head = solo ? null : text(svg, 0, 11, (row.state === "none" && row.quotes.length ? "Quotes" : "Smile") + " \u00b7 " + d.day + (row.state === "none" && row.held ? " \u00b7 " + row.held.toLowerCase() : ""), "lx-tx-2 ln-over");
      if (dom.lo === null) text(svg, R / 2, (a0 + a1) / 2, d.why.smile || "No smile at this expiry", "lx-tx-3", "middle");
      else {
        const Y = (v) => a1 - (bound(v, dom.lo, dom.hi) - dom.lo) / (dom.hi - dom.lo) * (a1 - a0);
        for (const v of d.ticks) { s("path", { class: "lx-hair", d: "M0 " + f1(Y(v)) + "H" + f1(R) }, svg); text(svg, W, Y(v) + 4, F.pct(v, 0), "lx-tx-3", "end"); }
        const run = dom.pts.filter((p) => p[1] !== null).map((p) => [X(p[0]), Y(p[1])]), wk = d.quoted(X, Y);
        if (wk.n) s("path", { class: "ftg-wk", d: wk.d, "data-n": wk.n }, svg);
        if (run.length > 1) beam(svg, smooth(run), { tone: "white", w: 1.5, k: 0.45 });
        else if (num(row.atm) !== null) s("path", { class: "ftg-nf", d: "M0 " + f1(Y(row.atm)) + "H" + f1(R) }, svg);
        const shown = ([K, v]) => inside(K) && v >= dom.lo && v <= dom.hi, deltas = (dom.sk ? [[dom.sk.Kp, dom.sk.ivp, "ftg-d25p"], [dom.sk.Kc, dom.sk.ivc, "ftg-d25c"]] : []).filter(shown);
        if (wk.rings) s("path", { class: "ftg-wo", d: wk.rings }, svg);
        if (!wk.n) for (const [K, v] of row.quotes.filter(shown)) s("circle", { class: "ftg-qd", cx: f1(X(K)), cy: f1(Y(v)), r: 1.8 }, svg);
        for (const [K, v, cls] of deltas) s("circle", { class: cls, cx: f1(X(K)), cy: f1(Y(v)), r: 3.6 }, svg);
        if (d.inside) d.inside(svg, { n: wk.n, head: head && head.getComputedTextLength(), end: R, run, box: [pad + 2, a0 + 1, R - 2, a1 - 2],
          shut: wk.ends.map(([K, a, b]) => [X(K) - 3, a - 3, X(K) + 3, b + 3]).concat(deltas.map(([K, v]) => [X(K) - 8, Y(v) - 8, X(K) + 8, Y(v) + 8]), lines.map((m) => m.px).concat(inside(spot) ? [spot] : []).map((K) => [X(K) - 2, a0, X(K) + 2, a1])) });
      }

      const seen = d.strikes.map((K, i) => [K, row.gamma ? row.gamma[i] : null]).filter(([K, g]) => inside(K) && g !== undefined), big = seen.filter(([, g]) => num(g) !== null && g !== 0).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))[0];
      if (!solo) text(svg, 0, b0 - 8, d.traded ? "Traded by strike" : "Dealer gamma by strike, per 1%", "lx-tx-2 ln-over" + (d.traded ? "" : " ln-gh"));
      if (solo) s("path", { class: "lx-hair", d: "M0 " + b1 + "H" + f1(R) }, svg);
      else if (!big) { text(svg, R / 2, (b0 + b1) / 2, row.gamma ? "No gamma at these strikes" : d.why.gamma || "No gamma at this expiry", "lx-tx-3", "middle"); s("path", { class: "lx-hair", d: "M0 " + b1 + "H" + f1(R) }, svg); }
      else {
        const up = Math.max(0, ...seen.map(([, g]) => g || 0)), dn = Math.min(0, ...seen.map(([, g]) => g || 0)), top = b0 + (big[1] > 0 ? 13 : 3), foot = b1 - (big[1] < 0 ? 13 : 3), G = (g) => top + (up - g) / (up - dn) * (foot - top);
        const pitch = seen.reduce((m, [K], i) => (i ? Math.min(m, Math.abs(X(K) - X(seen[i - 1][0]))) : m), Infinity), w = bound(pitch * 0.7, 1.5, 9), z = G(0);
        s("path", { class: "lx-hair", d: "M0 " + f1(z) + "H" + f1(R) }, svg);
        for (const [K, g] of seen) {
          if (num(g) === null) { s("rect", { class: "ftg-gn", x: f1(X(K) - w / 2), y: f1(z - 3.5), width: f1(w), height: 7 }, svg); continue; }
          const y = G(g);
          s("rect", { class: g >= 0 ? "ftg-gl" : "ftg-gs", x: f1(X(K) - w / 2), y: f1(Math.min(y, z)), width: f1(w), height: f1(Math.max(1, Math.abs(y - z))), ...(g < 0 ? { fill: "url(#" + id + ")" } : {}) }, svg);
        }
        const say = d.word(big[1]);
        text(svg, bound(X(big[0]), say.length * 3.2, R - say.length * 3.2), big[1] > 0 ? G(big[1]) - 4 : G(big[1]) + 11, say, "lx-tx-1 ln-over", "middle");
      }
      const wide = (t) => t.length * 6, names = (inside(spot) ? [{ x: X(spot), t: F.px(spot), cls: "lx-tx-1" }] : []).concat(["call_wall", "put_wall", "gamma_flip", "max_pain"].flatMap((k) => lines.filter((m) => m.kind === k).map((m) => ({ x: X(m.px), t: LEVEL[k][0] + " " + F.px(m.px, m.px % 1 ? 2 : 0), cls: "ln-lv-" + LEVEL[k][1] })))).concat(d.axis.map((K) => ({ x: X(K), t: F.px(K, K % 1 ? 1 : 0), cls: "lx-tx-3" })));
      for (const l of berths(names.map((q) => ({ ...q, w: wide(q.t) })), W)) text(svg, l.a + l.w / 2, H - 4, l.t, l.cls, "middle");
      if (then) then();
    });
    return el;
  }

  const cell = (k, text, tone, why) => h("span", { class: "lx-cell", "data-tone": tone || null, "data-why": why ? "" : null, title: why || null }, h("span", null, k), h("b", null, text));
  const UNPRICED = Object.freeze({ far: "not yet", noisy: "too small", "no-premium": "none" });
  const signedPts = (v) => (num(v) === null ? DASH : F.signed(v * 100, 1));
  const share = (v, dp) => (num(v) === null ? DASH : F.pct(v, dp));

  function parts(c) {
    if (Array.isArray(c.cells)) return c.cells;
    const p = c.parts || {};
    if (c.id === "volatility") return [["vs realised", signedPts(p.prem)], ["Skew", signedPts(p.skew)]];
    if (c.id === "flow") return [["Net delta", num(p.nd) === null ? DASH : F.num(p.nd, true)], ["NOPE", num(p.nope) === null ? DASH : F.pct(p.nope, 1, true)]].filter((x) => x[1] !== DASH);
    if (c.id === "positioning") return [["Float short", share(p.float, 1)], ["Borrow", share(p.borrow, 2)], ["Insiders", num(p.insiders) === null ? DASH : F.money(p.insiders, true), toneOf(p.insiders)]];
    if (c.id === "earnings") return [num(p.priced) === null ? ["Priced", Object.hasOwn(UNPRICED, p.silent) ? UNPRICED[p.silent] : DASH, null, p.why ? "No move priced for this report: " + p.why : "No move priced for this report"] : ["Priced", "\u00b1" + F.pct(p.priced, 1)], ["Typical", num(p.realised) === null ? DASH : "\u00b1" + F.pct(p.realised, 1)], ["Beat priced", p.of ? p.beat + " of " + p.of : DASH]];
    if (c.id === "range") return (c.chips || []).map((k) => [k.k, k.text, k.tone]);
    return [];
  }

  const IN = 14, FOOT = 17;
  const plot = (paint) => { const el = h("div", { class: "lx-plot lx-bleed lx-cardplot" }); stage(el, paint); return el; };
  const text = (svg, x, y, t, cls, anchor) => s("text", { class: cls || "lx-tx-3", x: f1(x), y: f1(y), "text-anchor": anchor || "start", text: t }, svg);
  const apart = (list, gap, top, bot) => {
    list.sort((a, b) => a.y - b.y);
    for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + gap);
    for (let i = list.length - 1, lim = bot; i >= 0; i--) { list[i].y = Math.max(top, Math.min(list[i].y, lim)); lim = list[i].y - gap; }
    return list;
  };

  const seats = (list, W) => {
    list.sort((a, b) => a.x - b.x);
    for (const g of list) { g.w = g.t.length * 6; g.at = bound(g.x - g.w / 2, IN, W - IN - g.w); }
    for (let i = 1; i < list.length; i++) list[i].at = Math.min(Math.max(list[i].at, list[i - 1].at + list[i - 1].w + 8), W - IN - list[i].w);
    for (let i = list.length - 2; i >= 0; i--) list[i].at = Math.min(list[i].at, list[i + 1].at - 8 - list[i].w);
    return list;
  };

  function berth(pts, y, w, W, H) {
    let best = null;
    for (const off of [-15, 4, 18, -29, 32]) for (const x of [IN, (W - w) / 2, W - IN - w]) {
      const y0 = y + off, y1 = y0 + 11;
      if (y0 < 0 || y1 > H) continue;
      let gap = 99;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        if (bx < x - 3 || ax > x + w + 3) continue;
        const lo = Math.min(ay, by), hi = Math.max(ay, by), room = lo > y1 ? lo - y1 : hi < y0 ? y0 - hi : -1;
        gap = room < 0 ? Math.min(gap, 0) - 1 : Math.min(gap, room);
      }
      if (!best || gap > best.gap + 0.5) best = { x, y: y1 - 2, gap };
    }
    return best;
  }

  function term(c, card, X) {
    const rows = (c.term || []).filter((r) => num(r.v) !== null && r.d > 0);
    if (rows.length < 2) return null;
    const cone = ok(X.cone), end = rows[rows.length - 1];
    const band = cone && Array.isArray(cone.tenors) ? cone.tenors.filter((t) => num(t.q1) !== null && num(t.q3) !== null && t.days >= rows[0].d && t.days <= Math.max(end.d, 365)) : [];
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Implied volatility from " + F.pct(rows[0].v, 1) + " at " + rows[0].d + " days to " + F.pct(end.v, 1) + " at " + end.d + " days" + (band.length > 1 ? ", over the middle half of its own year at each tenor" : ""));
      const all = rows.map((r) => r.v).concat(band.length > 1 ? band.flatMap((t) => [t.q1, t.q3]) : []), lo = Math.min(...all), hi = Math.max(...all);
      const l0 = Math.sqrt(rows[0].d), l1 = Math.sqrt(Math.max(end.d, band.length > 1 ? band[band.length - 1].days : 0)), x1 = W - IN;
      const X = (d) => IN + (Math.sqrt(d) - l0) / ((l1 - l0) || 1) * (x1 - IN), Y = (v) => 8 + (hi - v) / ((hi - lo) || 1) * (H - 8 - FOOT - 4);
      if (band.length > 1) {
        const up = smooth(band.map((t) => [X(t.days), Y(t.q3)])), dn = band.slice().reverse().map((t) => [X(t.days), Y(t.q1)]);
        s("path", { class: "ln-band", d: up + "L" + dn.map((p) => f1(p[0]) + " " + f1(p[1])).join("L") + "Z" }, svg);
      }
      const grid = [];
      let used = -99;
      for (const [d, t] of [[7, "7d"], [30, "30d"], [90, "90d"], [180, "180d"], [365, "1y"]]) {
        const x = X(d);
        if (d < rows[0].d || x > x1 + 1) continue;
        grid.push("M" + (Math.round(x) + 0.5) + " 0V" + (H - FOOT));
        if (x - used > 30) { text(svg, Math.min(x, x1 - 4), H - 4, t, null, "middle"); used = x; }
      }
      s("path", { class: "lx-hair", d: grid.join("") }, svg);
      const pts = rows.map((r) => [X(r.d), Y(r.v)]);
      beam(svg, smooth(pts), { tone: "ice", w: 1.5, k: 0.6 });
      let at = rows[0];
      for (const r of rows) if (Math.abs(r.d - 30) < Math.abs(at.d - 30)) at = r;
      point(svg, X(at.d), Y(at.v), { tone: "ice", r: 2.6, k: 1 });
      const e = pts[pts.length - 1], lx = Math.min(x1, Math.max(e[0], IN + 40)), tail = pts.filter((p) => p[0] > e[0] - 46).map((p) => p[1]), above = Math.min(...tail) - 6, below = Math.max(...tail) + 14, under = above < 11 || (below < H - FOOT - 4 && band.length > 1 && e[1] < Y(band[band.length - 1].q3)), ly = under ? below : above;
      text(svg, lx, ly, F.pct(end.v, 1), "lx-tx-1", "end");
      if (band.length > 1 && W > 170) { const b = band[band.length - 1], y = Math.min(H - FOOT - 4, Math.max((Y(b.q1) + Y(b.q3)) / 2 + 4, Y(b.q1) - 3)); if (Math.abs(y - ly) > 13 && (y - 11 > Math.max(...tail) || y + 4 < Math.min(...tail))) text(svg, x1, y, "its year", "lx-tx-3", "end"); }
    });
  }

  function flow(c) {
    const all = c.series ? c.series.p : null, ps = all ? all.map((v, i) => [i, v]).filter((r) => r[1] !== null) : [];
    if (ps.length < 2) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Net premium through the session, ending at " + F.money(c.series.net, true));
      const vs = ps.map((r) => r[1]), hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), n = all.length - 1;
      const X = (i) => i / n * (W - 8), Y = (v) => 14 + (hi - v) / ((hi - lo) || 1) * (H - 14 - FOOT - 6), zero = Math.round(Y(0)) + 0.5;
      const pts = ps.map((r) => [X(r[0]), Y(r[1])]), d = pathOf(pts), e = pts[pts.length - 1], tone = toneOf(c.series.net);
      for (const [t, a, b] of [["up", 0, zero], ["down", zero, H]]) {
        const cl = L.clip(svg, 0, a, W, b - a), g = fade(svg, t, t === "up" ? 0.26 : 0.03, t === "up" ? 0.03 : 0.26, nextId("f"));
        s("path", { d: d + `L${f1(e[0])} ${zero}L${f1(pts[0][0])} ${zero}Z`, fill: g, "clip-path": cl }, svg);
        beam(svg, d, { tone: t, w: 1.4, k: 0.55, clip: cl });
      }
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
      point(svg, e[0], e[1], { tone, r: 2.2, k: 1 });
      for (const [v, y0] of [[hi, -5], [lo, 13]]) {
        if (Math.abs(v) < 0.12 * (hi - lo)) continue;
        const at = ps.find((r) => r[1] === v), t = F.money(v, true), hw = t.length * 3.1, y = Y(v) + y0, low = y > H - FOOT - 6;
        text(svg, bound(X(at[0]), IN + hw + (low && c.series.t0 ? 36 : 0), W - IN - hw - (low && c.series.t1 ? 36 : 0)), y, t, "lx-tx-2", "middle");
      }
      if (c.series.t0) text(svg, IN, H - 4, c.series.t0);
      if (c.series.t1) text(svg, W - IN, H - 4, c.series.t1, null, "end");
    });
  }

  function line(values, o) {
    const vs = known(values);
    if (vs.length < 3) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, o.label), refs = (o.refs || []).filter((r) => num(r.v) !== null), all = vs.concat(refs.map((r) => r.v)), lo = Math.min(...all), hi = Math.max(...all);
      const X = (i) => i / ((values.length - 1) || 1) * (W - 8), Y = (v) => 14 + (hi - v) / ((hi - lo) || 1) * (H - 14 - FOOT - 6);
      const pts = values.map((v, i) => [X(i), v]).filter((p) => num(p[1]) !== null).map((p) => [p[0], Y(p[1])]), d = o.smooth === false ? pathOf(pts) : smooth(pts), e = pts[pts.length - 1];
      for (const r of refs) {
        s("path", { class: r.v === 0 ? "lx-rule-l" : "lx-ref", d: `M0 ${Math.round(Y(r.v)) + 0.5}H${W}` }, svg);
        if (r.t) { const b = berth(pts, Y(r.v), r.t.length * 5.8, W, H - FOOT); if (b) text(svg, b.x, b.y, r.t, b.gap < 0 ? "lx-tx-2 ln-over" : null); }
      }
      if (o.area) s("path", { d: d + `L${f1(e[0])} ${f1(Y(0))}L${f1(pts[0][0])} ${f1(Y(0))}Z`, fill: hue(o.tone || "white"), "fill-opacity": 0.07 }, svg);
      beam(svg, d, { tone: o.tone || "white", w: 1.4, k: 0.45 });
      point(svg, e[0], e[1], { tone: o.tone || "white", r: 2.2, k: 1 });
      if (o.from) text(svg, IN, H - 4, o.from);
      if (o.to) text(svg, W - IN, H - 4, o.to, null, "end");
    });
  }

  function reports(c) {
    const rows = c.bars || [];
    if (!rows.length) return null;
    return plot((el, W, H) => {
      const n = rows.length + (num(c.next) === null ? 0 : 1), side = 26, x1 = W - IN - side, pitch = (x1 - IN) / n, bw = Math.min(11, pitch * 0.44), half = Math.min(20, pitch * 0.78) / 2;
      const top = Math.max(0.01, ...rows.map((r) => Math.max(Math.abs(r.mv || 0), r.em || 0)), c.next || 0), y0 = Math.round((H - FOOT) / 2) + 0.5, per = (y0 - 5) / top;
      const svg = svgIn(el, W, H, "The last " + rows.length + " report moves, signed, inside the move options priced for each");
      s("path", { class: "lx-rule-l", d: `M0 ${y0}H${x1 + 4}` }, svg);
      const jaw = (x, v, cls) => s("path", { class: cls, d: `M${f1(x - half)} ${f1(y0 - v * per)}H${f1(x + half)}M${f1(x - half)} ${f1(y0 + v * per)}H${f1(x + half)}` }, svg);
      let used = -99;
      rows.forEach((r, i) => {
        const x = IN + pitch * (i + 0.5);
        if (r.em !== null) { s("rect", { class: "ln-band", x: f1(x - half), y: f1(y0 - r.em * per), width: f1(half * 2), height: f1(2 * r.em * per) }, svg); jaw(x, r.em, "lx-rule-j"); }
        if (x - used > 27) { text(svg, x, H - 4, F.day(r.d).slice(0, 3), null, "middle"); used = x; }
        if (r.mv === null) return;
        const tone = toneOf(r.mv), y = y0 - r.mv * per, id = nextId("e"), defs = svg.querySelector("defs") || s("defs", null, svg);
        const lg = s("linearGradient", { id, x1: 0, x2: 0, y1: r.mv > 0 ? 1 : 0, y2: r.mv > 0 ? 0 : 1 }, defs);
        s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": 0.08 }, lg);
        s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": 0.6 }, lg);
        s("rect", { x: f1(x - bw / 2), y: f1(Math.min(y, y0)), width: f1(bw), height: f1(Math.max(1, Math.abs(y - y0))), fill: `url(#${id})` }, svg);
        beam(svg, `M${f1(x - bw / 2)} ${f1(y)}H${f1(x + bw / 2)}`, { tone, w: 1.6, k: r.em !== null && Math.abs(r.mv) > r.em ? 1 : 0.45, cap: "butt" });
      });
      if (num(c.next) !== null) {
        const x = IN + pitch * (rows.length + 0.5);
        beam(svg, `M${f1(x - half)} ${f1(y0 - c.next * per)}H${f1(x + half)}M${f1(x - half)} ${f1(y0 + c.next * per)}H${f1(x + half)}`, { tone: "amber", w: 1.4, k: 0.8, cap: "butt" });
        if (x - used > 24) text(svg, x, H - 4, "next", null, "middle");
      }
      text(svg, W - IN, 12, "+" + F.pct(top, 0), null, "end");
      text(svg, W - IN, 2 * y0 - 6, "\u2212" + F.pct(top, 0), null, "end");
    });
  }

  function range(c, card) {
    const cs = known(c.closes), pm = ok(card && card.panels && card.panels.pricedMove);
    if (cs.length < 20 || c.pos === null) return null;
    return plot((el, W, H) => {
      const svg = svgIn(el, W, H, "Daily closes over a year between " + F.px(c.lo) + " and " + F.px(c.hi) + (pm && num(pm.impliedLow) !== null ? "; options imply " + F.px(pm.impliedLow) + " to " + F.px(pm.impliedHigh) + " over " + (pm.sessions || 10) + " sessions" : ""));
      const lo = Math.min(...cs), hi = Math.max(...cs), now = cs[cs.length - 1], rug = 12, x1 = W - IN - 38 - rug, X = (i) => i / (cs.length - 1) * (x1 - 6), Y = (v) => 6 + (hi - v) / ((hi - lo) || 1) * (H - 6 - FOOT - 2);
      const pts = cs.map((v, i) => [X(i), Y(v)]), d = pathOf(pts), e = pts[pts.length - 1];
      s("path", { d: d + `L${f1(e[0])} ${H - FOOT}L0 ${H - FOOT}Z`, fill: fade(svg, "white", 0.09, 0, nextId("r")) }, svg);
      beam(svg, d, { w: 1.3, k: 0.45 });
      const by = ["", "", "", ""];
      for (const [y, k] of L.rugBins(cs, Y)) by[Math.min(4, k) - 1] += `M${x1} ${y + 0.5}h${rug}`;
      by.forEach((p, i) => { if (p) s("path", { class: "lx-rug", "data-n": i + 1, d: p }, svg); });
      if (pm && num(pm.impliedLow) !== null && num(pm.impliedHigh) !== null) {
        const a = bound(Y(pm.impliedHigh), 1, H - FOOT), b = bound(Y(pm.impliedLow), 1, H - FOOT), x = x1 + rug + 5;
        s("path", { class: "lx-rule-j", d: `M${x - 3} ${f1(a)}h3V${f1(b)}h-3` }, svg);
      }
      beam(svg, `M${f1(x1 - 2)} ${f1(Y(now))}h${rug + 4}`, { w: 2, k: 0.9, cap: "butt" });
      point(svg, e[0], e[1], { r: 2.2, k: 1 });
      for (const g of apart([{ y: Y(hi) + 4, t: F.px(hi, lo < 20 ? 1 : 0), c: "lx-tx-3" }, { y: Y(now) + 4, t: F.px(now, lo < 20 ? 1 : 0), c: "lx-tx-1" }, { y: Y(lo) + 4, t: F.px(lo, lo < 20 ? 1 : 0), c: "lx-tx-3" }], 13, 10, H - FOOT)) text(svg, W - IN, g.y, g.t, g.c, "end");
      const { day } = bars(card), from = day.slice(-cs.length)[0];
      if (from) { text(svg, IN, H - 4, F.day(from).slice(0, 3) + " \u2019" + String(from).slice(2, 4)); if (x1 - 6 - 22 > IN + 42 + 8) text(svg, x1 - 6, H - 4, F.day(card.sessionDate).slice(0, 3), null, "end"); }
    });
  }

  function book(c) {
    const p = c.profile;
    if (!p || p.x.length < 3) return null;
    return plot((el, W, H) => {
      const top = Math.max(...p.g.map(Math.abs)) || 1, X = (v) => (v - p.x[0]) / (p.x[p.x.length - 1] - p.x[0]) * W, zero = Math.round(14 + (H - 14 - FOOT) * (Math.max(0, ...p.g) / ((Math.max(0, ...p.g) - Math.min(0, ...p.g)) || 1))) + 0.5;
      const up = Math.max(0, ...p.g), dn = Math.max(0, -Math.min(0, ...p.g)), Y = (g) => (g >= 0 ? zero - g / (up || 1) * (zero - 14) : zero + -g / (dn || 1) * (H - FOOT - 2 - zero));
      const svg = svgIn(el, W, H, "Dealer gamma by price: " + F.money(c.at, true) + " per 1% at spot" + (num(c.flip) === null ? "" : ", changing sign at " + F.px(c.flip)));
      const d = smooth(p.x.map((x, i) => [X(x), Y(p.g[i])]));
      for (const [t, a, b] of [["ice", 0, zero], ["amber", zero, H]]) {
        const cl = L.clip(svg, 0, a, W, b - a);
        s("path", { d: d + `L${W} ${zero}L0 ${zero}Z`, fill: fade(svg, t, t === "ice" ? 0.24 : 0.04, t === "ice" ? 0.04 : 0.24, nextId("g")), "clip-path": cl }, svg);
        beam(svg, d, { tone: t, w: 1.4, k: 0.5, clip: cl });
      }
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
      const x = X(c.spot);
      s("path", { class: "lx-hair", d: `M${f1(x)} 4V${H - FOOT}` }, svg);
      point(svg, x, Y(c.at), { r: 2.4, k: 1 });
      const list = [{ x, t: F.px(c.spot, c.spot < 20 ? 2 : 0), c: "lx-tx-1" }];
      if (num(c.flip) !== null && c.flip > p.x[0] && c.flip < p.x[p.x.length - 1]) { const fx = X(c.flip); s("path", { class: "ln-flip", d: `M${f1(fx)} ${zero - 5}V${zero + 5}` }, svg); list.push({ x: fx, t: "flip " + F.px(c.flip, c.flip < 20 ? 2 : 0), c: "ln-tx-flip" }); }
      for (const g of seats(list, W)) text(svg, g.at, H - 4, g.t, g.c);
    });
  }

  function signal(c, card) {
    const list = fam(c.rows.map((r) => ({ k: r.k, v: r.v, signed: r.signed, text: r.text })), "Score families");
    const so = ok(card && card.panels && card.panels.scoreOverlay), rows = so && Array.isArray(so.rows) ? so.rows.filter((r) => r && num(r.score) !== null) : [];
    if (rows.length < 5) return list;
    const el = h("div", { class: "lx-plot ln-hist" });
    stage(el, (host, W, H) => {
      const svg = svgIn(host, W, H, "The score over its last " + rows.length + " scored sessions"), zero = Math.round(H / 2) + 0.5, X = (i) => (i + 0.5) / rows.length * W, half = Math.max(1, Math.min(5, W / rows.length * 0.42));
      s("path", { class: "lx-rule-l", d: `M0 ${zero}H${W}` }, svg);
      rows.forEach((r, i) => { const y = zero - r.score / 100 * (H / 2 - 2), on = i === rows.length - 1; if (on) beam(svg, `M${f1(X(i))} ${zero}V${f1(y)}`, { tone: toneOf(r.score), w: half * 1.6, k: 0.8, cap: "butt" }); else s("rect", { x: f1(X(i) - half / 2), y: f1(Math.min(y, zero)), width: f1(half), height: f1(Math.max(1, Math.abs(y - zero))), fill: hue(toneOf(r.score)), "fill-opacity": f3(0.28 + 0.5 * Math.abs(r.score) / 100) }, svg); });
    });
    return h("div", { class: "ln-sig" }, el, list);
  }

  const yearly = (cd) => cd && cd.engine && Array.isArray(cd.engine.structures) && (cd.engine.expiries || []).some((e) => e.sessions >= SHORTEST) && bars(cd).px.length > 2 * LEAST && Boolean(document.querySelector('i[data-defer="days"]') && document.querySelector('i[data-defer="sheets"]'));
  function days(c, cd, X) {
    const el = h("div", { class: "lx-plot lx-bleed lx-cardplot" }, h("p", { class: "ln-wait" }, "Reading the year."));
    Promise.all([UI.defer("sheets"), UI.defer("days", { el, label: "The year of windows" })]).then(() => window.FlowsUI.daysLike && window.FlowsUI.daysLike.ready).then(() => {
      const box = el.closest(".ftg-card"), D = window.FlowsUI.daysLike, v = box && D ? D.card({ card: cd, cardX: X, eng: cd.engine, hist: null }) : null;
      if (!box) return;
      const put1 = (q, t) => { const n = box.querySelector(q); if (n) n.textContent = t; };
      put1(".ftg-sub", v ? v.sub : "");
      put1(".ftg-f", v ? v.fig : DASH);
      put1(".ftg-u", v ? v.unit : "no fitted expiry to price");
      if (!v) return;
      put1(".ftg-foot", v.foot);
      put1(":scope > .visually-hidden", c.title + ", " + v.sub + ". " + v.fig + " " + v.unit + ". " + v.foot);
      const row = box.querySelector(".lx-cells");
      if (row) row.replaceChildren(...v.cells.map((x) => cell(...x)));
      v.draw(el);
    });
    return el;
  }

  const BODY = {
    signal, days, volatility: term, flow, earnings: reports, range, gamma: book,
    positioning: (c) => line((c.path || []).map((r) => r[1]), { label: "Short volume over " + (c.path || []).length + " sessions" + (num(c.mean) === null ? "" : " against a mean of " + F.pct(c.mean, 0)), refs: [{ v: c.mean, t: num(c.mean) === null ? "" : "mean " + F.pct(c.mean, 0) }], from: c.path && c.path.length ? F.day(c.path[0][0]) : "", to: c.path && c.path.length ? F.day(c.path[c.path.length - 1][0]) : "" }),
    premium: (c) => line(c.values, { label: c.said, refs: [{ v: 0 }, { v: c.mid, t: "median " + signedPts(c.mid) }], area: true, tone: "ice", smooth: false, from: c.from, to: c.to }),
    skew: (c) => line(c.values, { label: c.said, refs: [{ v: c.mid, t: "median " + signedPts(c.mid) }], tone: "ice", from: c.from, to: c.to }),
  };

  function card(c, own) {
    if (c.missing) return { body: null, parts: null };
    const cd = (own && own.card) || {}, X = settled(own && own.x && own.x.cardX) || {}, body = BODY[c.id] ? BODY[c.id](c, cd, X) : null, cells = parts(c);
    return { body, parts: cells.length ? h("div", { class: "lx-cells", "aria-hidden": "true" }, cells.map((x) => cell(...x))) : null };
  }

  function others(cd, cardX) {
    const X = settled(cardX) || {}, out = [], vr = ok(X.vrp), ex = vr && vr.exAnte ? vr.exAnte : null, pr = premium(cd, X);
    if (ex && num(ex.vrp) !== null && known(pr.x).length >= LEAST) out.push({ id: "premium", title: "Premium", sub: "implied less realised", fig: { text: signedPts(ex.vrp), tone: "flat" }, unit: "points", values: pr.x.slice(-252), mid: quant(pr.x, 0.5), from: F.day(pr.d[0]), to: F.day(pr.d[pr.d.length - 1]),
      said: "30-day implied less 21-session realised volatility over " + pr.x.length + " sessions, now " + signedPts(ex.vrp) + " points", cells: [["Sellers won", num(vr.hitRate) === null ? DASH : F.pct(vr.hitRate, 0)], ["z", num(ex.z) === null ? DASH : F.signed(ex.z, 1)]], foot: "Implied less realised " + signedPts(ex.vrp) + " points" });
    const zg = ok(cd.panels && cd.panels.levels) ? cd.panels.levels.zeroGamma : null, pf = zg && zg.profile, spot = num(cd.spot) !== null ? cd.spot : last(bars(cd).px);
    const here = onCurve(pf, spot);
    if (here !== null && pf.x.length > 2) out.push({ id: "gamma", title: "Dealer gamma", sub: reads(cd, null).split ? "signs disagree" : "by price", fig: { text: F.money(here, true), tone: here < 0 ? "warn" : "flat" }, unit: "per 1%", profile: pf, at: here, flip: num(zg.px), spot, cells: [["Flip", num(zg.px) === null ? DASH : F.px(zg.px)], ["From spot", num(zg.px) === null ? DASH : F.pct(zg.px / spot - 1, 1, true)], num(TOTAL.v) === null ? null : ["Feed\u2019s total", F.money(TOTAL.v, true)]].filter(Boolean), foot: "Dealers long calls, short puts" });
    const sk = ok(X.skew), rr = sk && sk.series ? sk.series.rr25 : null;
    if (sk && num(sk.rr25) !== null && known(rr).length >= LEAST) out.push({ id: "skew", title: "Skew", sub: "25\u0394 put less call", fig: { text: signedPts(sk.rr25), tone: "flat" }, unit: "points", values: rr, mid: quant(rr, 0.5), from: F.day(sk.series.d[0]), to: F.day(sk.series.d[sk.series.d.length - 1]), said: "The 25-delta risk reversal over " + rr.length + " sessions, now " + signedPts(sk.rr25) + " points", cells: [["10\u0394", signedPts(sk.rr10)], ["z", num(sk.z) === null ? DASH : F.signed(sk.z, 1)]], foot: "Put less call volatility " + signedPts(sk.rr25) + " points" });
    return out;
  }

  function deck(list, cd, x, room) {
    const more = others(cd, x && x.cardX), out = [];
    for (const c of list) if (!c.missing) out.push(c); else if (more.length) out.push(more.shift());
    while (out.length < room && more.length) out.splice(Math.min(2, out.length), 0, more.shift());
    if (room > 6 && out.length && yearly(cd)) out.push({ id: "days", title: "Days like this", sub: "", fig: { text: "", tone: "flat" }, unit: "", cells: [["Priced", ""], ["The year", ""], ["On a report", ""]], foot: "" });
    const t = now(cd);
    if (t) {
      const cal = document.getElementById("ftCal"), by = cal ? passed([cal.dataset.past, cal.dataset.sessions].join(",").split(","), cd.sessionDate, t.session) : 0;
      for (const c of out) if (c.id === "earnings") c.unit = nearer(c.unit, by); else c.sub = c.id === "flow" ? t.was : [c.sub, t.was].filter(Boolean).join(" \u00b7 ");
    }
    return out.length ? out : list;
  }

  function trace(host, cd) {
    const r = host.getBoundingClientRect(), pts = first(held(cd), Math.floor(r.width), Math.floor(r.height));
    if (!pts) return;
    const wait = h("p", { class: "visually-hidden", role: "status" }, host.textContent);
    host.replaceChildren(wait);
    s("path", { class: "ln-trace", d: pathOf(pts) }, svgIn(host, Math.floor(r.width), Math.floor(r.height)));
  }

  const spans = (t) => sentences(t).map((x, i) => h("span", { class: "ln-s" }, (i ? " " : "") + x));

  const SAID = {
    "options.state": "Dealer state", "flow.strip.lean": "Lean, \u22121 bearish to +1 bullish", "flow.strip.npp": "Net put premium today", "peers.tilt": "Own tilt, \u22121 puts to +1 calls",
    "peers.vsSector": (l) => "Own tilt " + (/above/.test(l) ? "above" : "below") + " its sector\u2019s", "options.engine.iv.pctile.30.1y": "30-day implied in its own year",
    "options.engine.vrp.rel.21": (l) => "Implied " + (/above/.test(l) ? "above" : "below") + " modelled realised", "analysts.target.upside": "Median price objective from here",
    "positioning.inst.change": "Largest holders\u2019 shares, change", "positioning.inst.share": "Held by the largest institutions", "positioning.congress.lag": "Congress, median days to disclose", "events.sessions": "Sessions after the last close",
  };
  const WALL = Object.freeze({ "options.engine.level.callWall": "call_wall", "options.engine.level.putWall": "put_wall" });
  function named(c, levels) {
    const lv = levels && Object.hasOwn(WALL, c.id) ? levels[WALL[c.id]] : null;
    if (lv && Math.abs(lv.px - Number(String(c.display).replace(/[^\d.]/g, ""))) > 0.005) return c.label + ", engine\u2019s own book";
    const own = Object.hasOwn(SAID, c.id) ? SAID[c.id] : null, whole = String(c.label).replace(/\s*\([^)]*\)$/, "");
    if (own) return typeof own === "function" ? own(whole) : own;
    return whole.length > 40 && whole.indexOf(", ") > 8 ? whole.slice(0, whole.indexOf(", ")) : whole;
  }

  const claims = (items) => choose(once(items), matchMedia("(min-width: 2000px) and (min-height: 1100px)").matches ? 6 : 4);

  function cited(list, ids, levels) {
    const rows = list.map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => (!ids || ids.has(c.id)) && c.untrusted !== true && (/\d/.test(c.display) ? String(c.display).length < 26 : String(c.display).length < 14));
    if (!rows.length) return null;
    return h("ol", { class: "ln-cited", "aria-label": "Figures the reading cites" }, rows.map(({ c, n }) => h("li", { title: c.label + " " + c.display + (c.asOf ? ", as of " + F.time(c.asOf) : "") }, h("i", null, letter(n)), h("span", null, named(c, levels)), h("b", null, /^20\d\d-\d\d-\d\d$/.test(c.display) ? F.day(c.display) : c.id === "options.state" ? c.display.charAt(0).toLowerCase() + c.display.slice(1) : c.display))));
  }

  let watched = null;
  function fitReading(rail) {
    if (watched !== rail && window.MutationObserver) { watched = rail; new MutationObserver(() => fitReading(rail)).observe(rail, { childList: true }); }
    const ol = rail.querySelector(".ft-claims"), table = rail.querySelector(".ln-cited"), desk = matchMedia("(min-width: 900px)").matches, by = rail.querySelector(".ft-rail-cv:not([title])");
    if (by && /dealers long calls, short puts/i.test(by.textContent)) { by.title = by.textContent; by.textContent = "Dealers long calls, short puts, by the feed\u2019s convention."; }
    if (!ol || !rail.clientHeight) return;
    const items = [...ol.children], rows = table ? [...table.children] : [], says = items.map((li) => [...li.querySelectorAll(".ln-s")]), open = items.map((li) => !!li.firstElementChild.dataset.open);
    for (const n of items.concat(rows, says.flat())) n.hidden = false;
    if (table) table.hidden = false;
    const over = () => rail.scrollHeight > rail.clientHeight + 1, seen = (list) => list.filter((n) => !n.hidden);
    const dress = () => items.forEach((li, i) => { const b = li.firstElementChild, cut = says[i].some((n) => n.hidden); if (cut || open[i]) b.setAttribute("aria-expanded", open[i] ? "true" : "false"); else b.removeAttribute("aria-expanded"); });
    if (!desk) {
      items.forEach((_, i) => { if (!open[i]) says[i].slice(2).forEach((n) => { n.hidden = true; }); });
      rows.slice(8).forEach((n) => { n.hidden = true; });
      dress();
      return;
    }
    if (over()) {
      says.forEach((list, i) => { if (!open[i]) list.slice(1).forEach((n) => { n.hidden = true; }); });
      rows.slice(5).forEach((n) => { n.hidden = true; });
      while (over() && seen(rows).length > 3) seen(rows).pop().hidden = true;
      if (over() && table) table.hidden = true;
      while (over() && seen(items).length > 2) seen(items).pop().hidden = true;
      const back = (n) => { n.hidden = false; if (over()) { n.hidden = true; return false; } return true; };
      for (let k = 1, more = true; more; k++) {
        more = false;
        says.forEach((list, i) => { if (!items[i].hidden && !open[i] && k < list.length && !list[k - 1].hidden) { more = true; back(list[k]); } });
      }
      if (table && !table.hidden) for (const n of rows) if (n.hidden && !back(n)) break;
    }
    dress();
  }

  const strapEl = document.getElementById("ftChips"), inner = strapEl && strapEl.closest(".ft-hero-in"), idEl = inner && inner.querySelector(".ft-id"), sayEl = document.getElementById("ftStrip"), gap = document.querySelector("#fxBar .fx-bar-sp");
  if (inner) {
    inner.append(strapEl);
    strapEl.append(h("div", { class: "ln-strip", role: "group", "aria-label": "Today inside its own year", style: { "--n": "9" } }, EMPTY.map((id) => { const n = h("span", { class: "ln-cell", "data-wait": "" }); if (id) n.append(h("span", { class: "ln-l" }, h("span", { class: "ln-k" }, LABEL[id][0]))); return n; })));
  }

  let body = "", mine = false;
  const roomy = matchMedia("(min-width: 1800px)");
  function measure() {
    if (!idEl || !gap) return;
    delete idEl.dataset.tight;
    const g = gap.getBoundingClientRect(), fixed = getComputedStyle(idEl).position === "fixed", was = parseFloat(gap.style.marginLeft) || 0;
    for (const k of ["1", "2", "3"]) { if (fixed ? idEl.getBoundingClientRect().right + 12 <= g.right : idEl.scrollWidth <= idEl.clientWidth + 1) break; idEl.dataset.tight = k; }
    const a = idEl.getBoundingClientRect();
    const want = fixed ? bound(Math.round(a.right + 16 - g.left + was), 0, Math.floor(g.right - g.left + was)) : 0;
    if (want !== was) gap.style.marginLeft = want ? want + "px" : "";
    const line = sayEl && sayEl.querySelector(".ft-strip-line");
    if (!line) return;
    const left = Math.round(a.right) + 28, room = Math.floor(g.right) - left - 24 - (parseFloat(document.body.style.getPropertyValue("--orc-pill-w")) || 0);
    let one = null;
    if (roomy.matches && fixed && (NOW.card || body) && room > 260) {
      sayEl.style.setProperty("--say-l", left + "px");
      sayEl.style.setProperty("--say-w", room + "px");
      sayEl.dataset.say = "on";
      one = bar(NOW.card, TOTAL.v, F, body, mine, (t) => { line.textContent = t; return line.scrollWidth <= room; }, (now(NOW.card) || {}).px);
    }
    sayEl.dataset.say = one === null ? "off" : "on";
    line.textContent = one === null ? body : one;
    line.title = body;
  }
  let soon = 0;
  const ask = () => { cancelAnimationFrame(soon); soon = requestAnimationFrame(measure); };
  function say(t, own) { body = String(t || "").trim(); mine = !!own; ask(); }
  if (idEl && gap && window.ResizeObserver) { const o = new ResizeObserver(ask); o.observe(idEl); o.observe(gap); }
  addEventListener("resize", ask);
  document.addEventListener("oracle:pill", ask);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ask);

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxName: Object.freeze({ total: () => TOTAL.v, card, deck, strip: paintStrip, split, cells: paintCells, now, take, follow, waits: () => NOW.busy, beat: read, held, trace, strikes, wide, claims, cited, runs, spans, fitReading, say, model }) }));
})();
