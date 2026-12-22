(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.viewKit) return;
  const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/, DAY = /^\d{4}-\d{2}-\d{2}$/, LOT = 100;
  const { F, clamp } = UI;

  function readAddress(search) {
    const q = new URLSearchParams(search || ""), t = String(q.get("t") || "").trim().toUpperCase(), e = String(q.get("e") || ""), s = String(q.get("s") || "");
    const p = String(q.get("p") || "").split(",").map((v) => (v.trim() === "" ? NaN : Number(v)));
    return { t: TICKER.test(t) ? t : null, e: DAY.test(e) ? e : null, p: p.length === 3 && p.every((v) => v > 0 && Number.isFinite(v)) && p[0] < p[1] && p[1] < p[2] ? p : null, s: /^[a-zA-Z]{3,10}$/.test(s) ? s : null };
  }
  const cents = (p) => String(Number(F.px(p))), odds = (v) => (v >= 0.995 && v < 1 ? ">99%" : F.pct(v, 0));
  function writeAddress({ t, e = null, p = null, s = null }) {
    const q = ["t=" + encodeURIComponent(t)];
    if (e) q.push("e=" + e);
    if (p) q.push("p=" + p.map(cents).join(","));
    if (s) q.push("s=" + s);
    return "?" + q.join("&");
  }
  function strategyHref(t, expiry = null, legs = null) {
    const q = ["t=" + encodeURIComponent(t)];
    if (expiry && legs && legs.length) q.push("s=custom", "expiry=" + expiry, "legs=" + legs.map((l) => l.sym + "@" + l.qty).join(","));
    return "/flows/strategy/?" + q.join("&");
  }

  function openingOf(rows, monthly) {
    let best = -1, least = Infinity;
    rows.forEach((r, i) => { const d = Math.abs(r.days - 30) - (monthly(r.expiry) ? 9 : 0) + (r.days < 5 ? 40 : 0); if (d < least) { least = d; best = i; } });
    return best;
  }
  function strongestOf(ideas, boards) {
    const cnv = new Map();
    for (const b of boards) for (const r of (b && b.rows) || []) if (r && r.t) cnv.set(r.t, Math.max(cnv.get(r.t) || 0, Number(r.cnv) || 0));
    const rows = ((ideas && ideas.rows) || []).filter((r) => r && TICKER.test(String(r.t)));
    rows.sort((a, b) => (b.grade || 0) - (a.grade || 0) || (cnv.get(b.t) || 0) - (cnv.get(a.t) || 0) || (a.t < b.t ? -1 : 1));
    return rows.length ? rows[0].t : null;
  }

  const blend = (a, b, k) => ({ c: a.c + (b.c - a.c) * k, sL: Math.exp(Math.log(a.sL) + (Math.log(b.sL) - Math.log(a.sL)) * k), sR: Math.exp(Math.log(a.sR) + (Math.log(b.sR) - Math.log(a.sR)) * k) });
  const glide = (k) => 1 - Math.pow(1 - k, 3) * (1 + 1.6 * k * (1 - k));

  function compare(market, mine, move = 0) {
    const part = (p, i, j) => Math.log(p[j] / p[i]), up = part(mine, 1, 2) / part(market, 1, 2), low = part(mine, 0, 1) / part(market, 0, 1);
    return { move, width: part(mine, 0, 2) / part(market, 0, 2) - 1, lean: Math.abs(Math.log(up / low)) < Math.log(1.06) ? 0 : up > low ? 1 : -1 };
  }

  function sentence(kind, d, day, slim = false) {
    const wide = Math.abs(d.width) >= 5e-3 ? F.pct(Math.abs(d.width), 0) + (d.width > 0 ? " wider" : " narrower") : null;
    if (kind === "market") return [["What options price for "], [day, 1], [". "], ["Drag the curve to draw your view."]];
    if (kind === "site") return [["Flows' model for "], [day, 1], [" is "], ...(wide ? [[wide, 1], [slim ? ". " : " than the market's. "]] : [["as wide as the market's. "]]), ["Drag the curve to draw yours."]];
    const parts = [];
    if (Math.abs(d.move) >= 5e-4) parts.push([F.pct(Math.abs(d.move), 1) + (d.move > 0 ? " higher" : " lower"), 1]);
    if (wide) parts.push([wide, 1]);
    if (!parts.length && !d.lean) return [["Your view is the market's."]];
    const out = [["Your view: "]];
    parts.forEach((p, i) => { if (i) out.push([" and "]); out.push(p); });
    if (parts.length) out.push([" than the market's"]);
    if (d.lean) out.push([(parts.length ? ", " : "as wide as the market's, ") + (d.lean > 0 ? "leaning up" : "leaning down")]);
    return [...out, ["."]];
  }

  function reachSaid(prices, law = null) {
    const low = law && law.left > 0.1, high = law && law.right > 0.1, at = (x) => F.px(law.F * Math.exp(x));
    return (low ? "under " + at(law.lo) : F.px(prices[0])) + " to " + (high ? "over " + at(law.hi) : F.px(prices[2]));
  }
  const most = (v) => "<" + F.pct(Math.ceil(v * 100 - 1e-9) / 100, 0), least = (v) => ">" + F.pct(Math.floor(v * 100 + 1e-9) / 100, 0);
  const belowSaid = (law, x) => (x < law.lo ? most(law.left) : x > law.hi ? least(1 - law.right) : odds(law.cdf(x)));
  const aboveSaid = (law, x) => (x < law.lo ? least(1 - law.left) : x > law.hi ? most(law.right) : odds(1 - law.cdf(x)));
  function middleSaid(law) {
    const low = law.left > 0.16, high = law.right > 0.16;
    return "\u00b1" + (low || high ? F.pct(((high ? law.hi : law.at(0.84)) - (low ? law.lo : law.at(0.16))) / 2, 1) + " or more" : F.pct(law.half, 1));
  }

  const payAt = (card, S) => card.legs.reduce((v, l) => v + l.qty * (l.type === "C" ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0)), 0) * LOT - card.cost;
  const strikesOf = (card) => [...new Set(card.legs.map((l) => l.K))].sort((x, y) => x - y);
  function payPoints(card, a, b) {
    return [...new Set([a, ...strikesOf(card), ...card.breakevens, b])].filter((x) => x >= a && x <= b).sort((x, y) => x - y).map((x) => [x, payAt(card, x)]);
  }
  function level(card, value, a, b) {
    const xs = [a, ...strikesOf(card).filter((K) => K > a && K < b), b], on = xs.map((x) => Math.abs(payAt(card, x) - value) < 0.5);
    let best = null;
    for (let i = 1; i < xs.length; i++) if (on[i - 1] && on[i] && (!best || xs[i] - xs[i - 1] > best[1] - best[0])) best = [xs[i - 1], xs[i]];
    if (best) return best;
    const i = on.indexOf(true);
    return i < 0 ? null : [xs[i], xs[i]];
  }

  function liveOf(body, t, after) {
    const r = body && body.status === "ok" && body.rows ? body.rows[t] : null, at = body && body.fresh ? Date.parse(body.fresh.readAt) : NaN, i = body && Array.isArray(body.fields) ? body.fields.indexOf("px") : -1;
    if (!Array.isArray(r) || i < 0 || !DAY.test(String(body.session)) || !(body.session > after) || !Number.isFinite(at) || !(r[i] > 0)) return null;
    return { px: r[i], at, session: body.session };
  }

  function lattice({ W, p, count, mine, market }) {
    const n = Math.ceil(W / p) + 1, x0 = W / 2 - Math.ceil(n / 2) * p, a = [], b = [], out = [];
    for (let i = 0; i <= n + 1; i++) { const x = clamp(x0 + (i - 0.5) * p, 0, W); a.push(mine(x)); b.push(market(x)); }
    for (let i = 0; i <= n; i++) { const x = x0 + i * p, has = count * Math.max(0, a[i + 1] - a[i]), had = count * Math.max(0, b[i + 1] - b[i]); if (x > -p && x < W + p && (has > 0.02 || had > 0.02)) out.push({ x, has, had }); }
    return { cols: out, below: count * a[0], above: count * (1 - a[n + 1]) };
  }

  const COUNTS = Object.freeze([200, 500, 1000, 2000]), PITCH = 9.5;
  const countFor = (area) => COUNTS.reduce((best, n) => (Math.sqrt(area / n) >= PITCH ? n : best), COUNTS[0]);
  function layout(W, H, split = 1) {
    const phone = W < 620, short = H < 420, top = 70, foot = H - 22, room = Math.max(90, foot - top), gap = phone || short ? 14 : 20, pay = Math.round(room * (phone ? 0.32 : 0.31));
    return { W, H, phone, top, base: foot - (pay + gap) * split, payTop: foot - pay, payBot: foot - (short ? 12 : 18), foot };
  }

  function pricesAt(ticks, a, b, count, mid) {
    let n = count, ps = ticks(a, b, n);
    while (ps.length < Math.min(count, 3) && n < count + 12) ps = ticks(a, b, ++n);
    return ps.length <= count ? ps : ps.slice().sort((x, y) => Math.abs(x - mid) - Math.abs(y - mid)).slice(0, count).sort((x, y) => x - y);
  }
  function rollOf(u) {
    const col = (k) => { const scale = u && u.units && Array.isArray(u.units[k]) ? u.units[k][1] : 0, own = u && u.cols && u.cols[k]; return (i) => (scale > 0 && Array.isArray(own) && typeof own[i] === "number" ? own[i] / scale : null); };
    const names = u && Array.isArray(u.t) ? u.t : [], chg = col("chg"), cap = col("mcap");
    return names.map((t, i) => ({ t, chg: chg(i), cap: cap(i) || 0 })).filter((r) => TICKER.test(String(r.t))).sort((a, b) => b.cap - a.cap || (a.t < b.t ? -1 : 1));
  }

  const RANKS = Object.freeze(["Nearest structure", "Second nearest", "Third nearest"]);
  const times = (v) => (v > 0 ? F.strike(v) : "0") + "\u00d7";
  const viewKit = Object.freeze({ TICKER, DAY, LOT, RANKS, times, COUNTS, PITCH, countFor, layout, readAddress, writeAddress, cents, odds, strategyHref, openingOf, strongestOf, blend, glide, compare, sentence, reachSaid, belowSaid, aboveSaid, middleSaid, payAt, payPoints, level, liveOf, lattice, rollOf, pricesAt });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { viewKit }));
})();
