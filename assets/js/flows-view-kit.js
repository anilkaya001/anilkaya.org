(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.viewKit) return;
  const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/, DAY = /^\d{4}-\d{2}-\d{2}$/, LOT = 100;

  function readAddress(search) {
    const q = new URLSearchParams(search || ""), t = String(q.get("t") || "").trim().toUpperCase(), e = String(q.get("e") || "");
    const p = String(q.get("p") || "").split(",").map((v) => (v.trim() === "" ? NaN : Number(v)));
    return { t: TICKER.test(t) ? t : null, e: DAY.test(e) ? e : null, p: p.length === 3 && p.every((v) => v > 0 && Number.isFinite(v)) && p[0] < p[1] && p[1] < p[2] ? p : null };
  }
  const cents = (p) => String(Number(UI.F.px(p))), odds = (v) => (v >= 0.995 && v < 1 ? ">99%" : UI.F.pct(v, 0));
  function writeAddress({ t, e = null, p = null }) {
    const q = ["t=" + encodeURIComponent(t)];
    if (e) q.push("e=" + e);
    if (p) q.push("p=" + p.map(cents).join(","));
    return "?" + q.join("&");
  }
  function labHref(t, expiry, legs) {
    const q = ["view=lab", "t=" + encodeURIComponent(t), "s=custom", "expiry=" + expiry];
    if (legs && legs.length) q.push("legs=" + legs.map((l) => l.sym + "@" + l.qty).join(","));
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

  function compare(market, mine) {
    const part = (p, i, j) => Math.log(p[j] / p[i]), up = part(mine, 1, 2) / part(market, 1, 2), low = part(mine, 0, 1) / part(market, 0, 1);
    return { move: mine[1] / market[1] - 1, width: part(mine, 0, 2) / part(market, 0, 2) - 1, lean: Math.abs(Math.log(up / low)) < Math.log(1.06) ? 0 : up > low ? 1 : -1 };
  }

  const payAt = (card, S) => card.legs.reduce((v, l) => v + l.qty * (l.type === "C" ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0)), 0) * LOT - card.cost;
  const slopeAt = (card, S) => card.legs.reduce((v, l) => v + l.qty * (l.type === "C" ? (S > l.K ? 1 : 0) : S < l.K ? -1 : 0), 0);
  const strikesOf = (card) => [...new Set(card.legs.map((l) => l.K))].sort((x, y) => x - y);

  function corners(card) {
    const ks = strikesOf(card);
    return ks.map((K, i) => {
      const a = slopeAt(card, i ? (ks[i - 1] + K) / 2 : K - 1e-6), b = slopeAt(card, i < ks.length - 1 ? (K + ks[i + 1]) / 2 : K + 1e-6), to = Math.sign(a + b);
      return { K, turn: Math.sign(b - a), over: b < a, dir: b > a ? to : -to || 0 };
    }).filter((k) => k.turn !== 0);
  }
  function level(card, value, a, b) {
    const xs = [a, ...strikesOf(card).filter((K) => K > a && K < b), b], on = xs.map((x) => Math.abs(payAt(card, x) - value) < 0.5);
    let best = null;
    for (let i = 1; i < xs.length; i++) if (on[i - 1] && on[i] && (!best || xs[i] - xs[i - 1] > best[1] - best[0])) best = [xs[i - 1], xs[i]];
    if (best) return best;
    const i = on.indexOf(true);
    return i < 0 ? null : [xs[i], xs[i]];
  }
  const evens = (card) => card.breakevens.map((at) => ({ at, side: slopeAt(card, at) > 0 ? 1 : -1 }));

  const viewKit = Object.freeze({ TICKER, DAY, LOT, readAddress, writeAddress, cents, odds, labHref, openingOf, strongestOf, blend, glide, compare, payAt, slopeAt, corners, level, evens });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { viewKit }));
})();
