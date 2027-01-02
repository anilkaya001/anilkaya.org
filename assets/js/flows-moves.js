(() => {
  "use strict";

  const MINUS = "−", DASH = "—";
  const SESSIONS = 252;
  const FLOOR_N = 250;
  const SQRT_YEAR = Math.sqrt(252);
  const TOP_INTERACTIVE = 60;
  const DOMAIN_Q = 0.995;
  const MIN_DOT = 2.5;
  const PINS = ["SPY", "QQQ"];
  const LINE = "A ranking, not a test: no error rate measured.";
  const CAPTION = "IV as of the previous close.";
  const X_LINE = "Across: the move in the name's own typical days.";
  const Y_LINE = "Up: the move as a multiple of the implied day.";
  const SIZE_LINE = "Dot area is market cap; the smallest dot when unknown.";
  const REF_LINE = "Dashed lines are reference marks, not a test.";
  const SIG_Q = 0.1, SIG_MIN_Z = 2;
  const SIG_FLAGGED_LINE = "Beyond the usual for this name, after correcting for how many names were tested.";
  const SIG_PLAIN_LINE = "Not beyond the usual for this name, after correcting for how many were tested.";
  const SIG_REASONS = { below: "Below 2 typical days: not tested, but counted in the correction.", noscale: "No typical day is published, so no test.", nomove: "No usable move is published, so no test.", nocount: "The count of days beyond that is not published, so no test.", unplaced: "Earnings are not separated, so no test." };
  const SIG_INFO_SENTENCES = ["The test asks if today's move is beyond the name's own one-year rate.", "The rate is days beyond 2 or 3 typical days, plus one, over 253.", "So the smallest p is 1 in 253, and few names can pass.", "Every name with a typical day and no earnings is counted in the correction.", "Names are corrected together at a 10% false-discovery rate.", "Big market days move many names at once, so the test can overstate.", "It is a ranking aid, not a forecast."];
  const SIG_FOOT_NONE = "No name could be tested.";
  const PEER_MIN = 10;
  const MAD_SCALE = 1.4826;
  const PARTS_LABELS = { market: "Market (SPY)", peers: "Peers' median", peersVsMarket: "Peers vs market", nameVsPeers: "Name vs peers", nameVsMarket: "Name vs market" };
  const PARTS_SENTENCES = ["Parts of the move: market, peers against market, the name against its peers.", "Market is the change in SPY. Peers are the other names in the sector.", "Peers need at least 10 names.", "SPY and QQQ are left out by ticker.", "No fund flag exists, so another fund with a sector counts.", "The parts add to the move. They are not beta-adjusted.", "Peer spread is 1.48 times the median distance of peers from their median."];
  const SECTOR_BEYOND = 2;
  const NO_SECTOR = "No sector";
  const SECTORS_LINE = "Each sector's median move, and its names beyond 2 IV-days.";
  const MEDIAN_NOTE = "Median is signed, in IV-days.";
  const BEYOND_NOTE = "Beyond 2 counts names more than 2 IV-days from flat, up or down.";
  const SHARE_NOTE = "Share is that count over the sector's names.";
  const PINS_NOTE = "SPY and QQQ are left out by ticker.";
  const WHY_NO_IV = "No implied volatility is published for these names.";
  const NO_HORIZON = "Earnings are not separated: this payload does not state the earnings window.";
  const STALE_HORIZON = "Earnings are not separated: the nightly data is more than two sessions old.";
  const NO_RD = "Names that just reported are not separated: no report column tonight.";
  const REPORTED_UNTESTED = "Just reported: not tested.";
  const REPORTED_APART = "Just reported: event not separated.";
  const UNSTATED_APART = "Report time not stated: event not separated.";
  const UNSTATED_UNTESTED = "Report time not stated: not tested.";
  const WHY_UNPLACED = "Earnings are not separated, so no median.";
  const allEvent = (hz) => "Every measured name reports within " + hz + " sessions.";
  const sessionsText = (hz) => (hz === null || hz === undefined ? "the earnings window" : hz + " sessions");
  let W = null;
  const untestedText = () => (W ? "Earnings within " + W.n + " sessions: not tested." : NO_HORIZON);
  const leftOutText = () => (W ? "Names reporting within " + W.n + " sessions are left out of every row." : NO_HORIZON);
  const ringText = () => (W ? "ring: earnings within " + W.n + " sessions" : "ring: earnings window not stated");
  const FROZEN_LINE = "Scores held. Resume to apply the latest read.";
  const SHAPE = { up: "▲", dn: "▼", fl: "◆" };
  const TRI = 2 * Math.sqrt(Math.PI / (3 * Math.sqrt(3)));

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const ivDays = (chg, iv) => (num(chg) === null || num(iv) === null || !(iv > 0) ? null : chg / (iv / SQRT_YEAR));
  const logMove = (chg) => (num(chg) !== null && chg > -1 ? Math.log1p(chg) : null);
  const signed = (m) => (m < 0 ? MINUS : m > 0 ? "+" : "") + Math.abs(m).toFixed(1);
  const usual = (m) => F.signed(m, 1);
  const dirOf = (m) => (m > 0 ? "up" : m < 0 ? "dn" : "fl");
  const toneOf = (d) => (d === "up" ? "up" : d === "dn" ? "down" : "mut");
  const openSign = (x) => x.sure === false;
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const cardKey = (t) => String(t === null || t === undefined ? "" : t).toUpperCase().replace(/[.\-\s]/g, "");
  const tickerHref = (t) => "/flows/ticker/?t=" + encodeURIComponent(String(t).toUpperCase().replace(/[^A-Z0-9.\-]/g, ""));
  const esc = (s) => String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const oneIn = (p) => Math.max(1, Math.round(1 / p));
  const pctText = (x) => (x * 100).toFixed(x * 100 >= 10 ? 0 : 1) + "%";
  function wilson(hits, n) {
    const z = 1.96, p = hits / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n);
    const w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
    return { lo: Math.max(0, (c - w) / d), hi: Math.min(1, (c + w) / d) };
  }
  const OWN = () => window.FlowsUI.movesOwn;
  function rarityParts(x) {
    if (x.own !== undefined) return OWN().rarity(x);
    if (x.sig === null || !(x.sig > 0)) return null;
    const lm = logMove(x.chg);
    if (lm === null) return null;
    const level = Math.abs(lm) >= 3 * x.sig ? 3 : Math.abs(lm) >= 2 * x.sig ? 2 : 0;
    const hits = level === 3 ? x.f3 : level === 2 ? x.f2 : null;
    if (!level || hits === null || !Number.isInteger(hits) || hits < 0 || hits > SESSIONS) return null;
    let how, short;
    if (hits === 0 || SESSIONS / hits > FLOOR_N) {
      how = "rarer than 1 in " + FLOOR_N + " sessions for this name over the last year";
      short = "beyond 1 in " + FLOOR_N;
      if (hits === 0) how += ", and fewer than 1 in " + Math.floor(1 / (1 - Math.pow(0.05, 1 / SESSIONS)) / 10) * 10 + " at 95%";
    } else {
      how = "about 1 in " + oneIn(hits / SESSIONS) + " sessions for this name over the last year";
      short = "1 in " + oneIn(hits / SESSIONS);
      if (hits >= 5) { const w = wilson(hits, SESSIONS); how += " (95% interval 1 in " + oneIn(w.hi) + " to 1 in " + oneIn(w.lo) + ")"; }
    }
    return { level, hits, short, text: "a " + level + "x typical-day move: typical day " + pctText(x.sig) + "; " + how };
  }
  const whyShort = (x) => { if (x.own !== undefined) return OWN().whyShort(x); if (x.sig === null || !(x.sig > 0)) return "no typical day"; const lm = logMove(x.chg); return lm === null ? "no move" : Math.abs(lm) < 2 * x.sig ? "under 2x" : "no count"; };
  function rarityWhy(x) {
    if (x.own !== undefined) return OWN().why(x);
    if (x.sig === null || !(x.sig > 0)) return "No typical day is published for this name.";
    const lm = logMove(x.chg);
    if (lm === null) return "No usable move is published for this name.";
    if (Math.abs(lm) < 2 * x.sig) return "No count is kept below 2 typical days.";
    return "The count of days beyond that is not published.";
  }

  function sigOf(x) {
    const chg = num(x.chg), sig = num(x.sig);
    if (chg === null || sig === null || !(sig > 0)) return { t: x.t, state: "noscale", z: null, level: null, hits: null, p: null };
    const lm = logMove(chg);
    if (lm === null) return { t: x.t, state: "nomove", z: null, level: null, hits: null, p: null };
    const z = lm / sig;
    if (x.event !== true && x.event !== false) return { t: x.t, state: "unplaced", z, level: null, hits: null, p: null };
    if (x.event === true) return { t: x.t, state: "event", z, level: null, hits: null, p: null };
    if (Math.abs(lm) < SIG_MIN_Z * sig) return { t: x.t, state: "below", z, level: null, hits: null, p: 1 };
    const level = Math.abs(lm) >= 3 * sig ? 3 : 2;
    const hits = level === 3 ? x.f3 : x.f2;
    if (!Number.isInteger(hits) || hits < 0 || hits > SESSIONS) return { t: x.t, state: "nocount", z, level, hits: null, p: null };
    return { t: x.t, state: "tested", z, level, hits, p: (hits + 1) / (SESSIONS + 1) };
  }
  function sigRun(rows, q, of = sigOf) {
    const items = rows.map((r) => of(r));
    const idx = [];
    items.forEach((it, i) => { if (it.p !== null) idx.push(i); });
    const m = idx.length;
    const adj = items.map(() => null);
    idx.sort((a, b) => items[a].p - items[b].p);
    let prev = 1;
    for (let r = m - 1; r >= 0; r--) {
      prev = Math.min(prev, items[idx[r]].p * m / (r + 1));
      adj[idx[r]] = prev;
    }
    let tested = 0, flagged = 0;
    const out = items.map((it, i) => {
      const flag = it.state === "tested" && adj[i] <= q;
      if (it.state === "tested") tested++;
      if (flag) flagged++;
      return { ...it, adj: it.state === "tested" ? adj[i] : null, flag, counted: it.p !== null };
    });
    return { q, m, tested, flagged, items: out };
  }

  const quantile = (vals) => {
    if (!vals.length) return 0;
    const v = vals.slice().sort((a, b) => a - b);
    return v[Math.max(0, Math.ceil(DOMAIN_Q * v.length) - 1)];
  };
  function domainOf(pts) {
    const p = pts.filter((x) => x.z !== null);
    return { xmax: Math.min(12, Math.max(3, Math.ceil(quantile(p.map((x) => Math.abs(x.z)))))), ymax: Math.min(10, Math.max(3, Math.ceil(quantile(p.map((x) => x.a))))) };
  }
  const radiusOf = (cap, capMax, rMax) => (cap > 0 && capMax > 0 ? Math.max(MIN_DOT, rMax * Math.sqrt(cap / capMax)) : MIN_DOT);

  function markerPath(dir, r) {
    if (dir === "fl") return "M" + -r + ",0a" + r + "," + r + " 0 1,0 " + 2 * r + ",0a" + r + "," + r + " 0 1,0 " + -2 * r + ",0Z";
    const R = r * TRI, s = dir === "up" ? -1 : 1;
    const a = (R * Math.sqrt(3)) / 2;
    return "M0," + s * R + "L" + a + "," + -s * R / 2 + "L" + -a + "," + -s * R / 2 + "Z";
  }

  const med = (v) => {
    const s = v.slice().sort((a, b) => a - b);
    const k = s.length >> 1;
    return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
  };
  const tenthsOf = (v) => Math.round(v * 1000) + 0;

  function sectorStats(rows, hz = null) {
    const by = new Map();
    for (const r of rows) {
      if (!r || PINS.includes(r.t)) continue;
      const key = r.sector || NO_SECTOR;
      let b = by.get(key);
      if (!b) by.set(key, b = { name: key, key: r.sector || "__none", total: 0, measured: 0, unplaced: 0, ms: [] });
      b.total++;
      const m = ivDays(r.chg, r.iv);
      if (m === null) continue;
      b.measured++;
      if (r.event === false) b.ms.push(m);
      else if (r.event !== true) b.unplaced++;
    }
    return [...by.values()].map((b) => {
      const n = b.ms.length;
      const beyond = b.ms.filter((m) => Math.abs(m) > SECTOR_BEYOND).length;
      return { name: b.name, key: b.key, total: b.total, measured: b.measured, n, apart: b.measured - n - b.unplaced, median: n ? med(b.ms) : null, beyond: n ? beyond : null, share: n ? beyond / n : null, why: n ? null : b.measured === 0 ? WHY_NO_IV : b.unplaced > 0 ? WHY_UNPLACED : allEvent(hz) };
    }).sort((a, b) => (a.key === "__none") - (b.key === "__none") || (a.median === null) - (b.median === null) || (b.median === null ? 0 : b.median) - (a.median === null ? 0 : a.median) || cmp(a.name, b.name));
  }
  function shareText(beyond, n) {
    if (!(n > 0) || !Number.isInteger(beyond) || beyond < 0 || beyond > n) return null;
    const p = Math.round((100 * beyond) / n);
    return beyond > 0 && p === 0 ? "<1%" : p + "%";
  }
  function peerParts(rows, t) {
    const me = rows.find((r) => r.t === t);
    const chg = me ? num(me.chg) : null;
    if (chg === null) return null;
    const spy = t === "SPY" ? null : rows.find((r) => r.t === "SPY");
    const market = spy ? num(spy.chg) : null;
    let peers = null, peerWhy = null;
    if (PINS.includes(t)) peerWhy = "A market reference has no peers.";
    else if (!me.sector) peerWhy = "No sector, so no peers.";
    else {
      const v = [];
      for (const r of rows) if (r !== me && r.t !== t && !PINS.includes(r.t) && r.sector === me.sector && num(r.chg) !== null) v.push(r.chg);
      if (v.length < PEER_MIN) peerWhy = v.length + " peers, needs " + PEER_MIN + ".";
      else {
        const s = med(v);
        const d = MAD_SCALE * med(v.map((x) => Math.abs(x - s)));
        peers = { n: v.length, median: s, spread: d, z: d > 0 ? (chg - s) / d : null };
      }
    }
    const levels = [];
    if (market !== null) levels.push(["market", PARTS_LABELS.market, market]);
    if (peers) levels.push(["peers", market !== null ? PARTS_LABELS.peersVsMarket : PARTS_LABELS.peers, peers.median]);
    const parts = [];
    if (levels.length) {
      let from = 0;
      for (const [key, label, v] of levels) {
        parts.push({ key, label, tenths: tenthsOf(v) - from });
        from = tenthsOf(v);
      }
      parts.push({ key: "name", label: peers ? PARTS_LABELS.nameVsPeers : PARTS_LABELS.nameVsMarket, tenths: tenthsOf(chg) - from });
    }
    return { t, chg, total: tenthsOf(chg), market, peers, peerWhy, parts };
  }

  function closesOf(card) {
    const P = card && card.panels && typeof card.panels === "object" ? card.panels : {};
    const pick = (rows, day, close) => rows.filter((r) => r && typeof day(r) === "string" && num(close(r)) !== null).map((r) => [day(r), close(r)]).slice(-SESSIONS);
    const bars = P.context && Array.isArray(P.context.candles) ? pick(P.context.candles.filter(Array.isArray), (k) => k[0], (k) => k[4]) : [];
    if (bars.length >= 2) {
      const cuts = new Set((Array.isArray(P.context.breaks) ? P.context.breaks : []).map((b) => b && b.date));
      return bars.slice(bars.reduce((from, r, i) => (cuts.has(r[0]) ? i : from), 0));
    }
    return P.scoreOverlay && Array.isArray(P.scoreOverlay.rows) ? pick(P.scoreOverlay.rows, (r) => r.d, (r) => r.close) : [];
  }

  if (typeof document === "undefined") {
    globalThis.__MovesTest = Object.freeze({ rarityParts, sigRun, SIG_Q, ivDays, signed, domainOf, radiusOf, markerPath, TRI, peerParts, sectorStats, shareText, closesOf });
    return;
  }

  const UI = window.FlowsUI;
  const statusEl = document.getElementById("mvStatus");
  if (!UI || !statusEl) return;
  const { F } = UI;
  const L = UI.lux || null, T = UI.luxTable || null, SCENE = UI.movesScene || null;
  const $ = (id) => document.getElementById(id);
  const NARROW = matchMedia("(max-width: 899px)"), WIDE = matchMedia("(min-width: 2000px) and (min-height: 1100px)");
  const coarse = () => matchMedia("(pointer: coarse)").matches;
  const plural = (n, a, b) => F.int(n) + " " + (n === 1 ? a : b);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  };
  const link = (text, title, run) => {
    const b = el("button", "ui-more", text);
    b.type = "button";
    if (title) b.title = title;
    b.addEventListener("click", run);
    return b;
  };

  const VIEWS = Object.freeze(["field", "scales", "own", "sectors"]);
  const S = { rows: null, known: new Map(), day: null, generatedAt: null, live: null, frozen: false, frozenAt: null, held: [], listHeld: false, dirty: false, model: null, sel: null, view: "field", dir: null, earn: false, sector: "", hit: [], geo: null, hz: null, ahead: null, rdOn: false, own: null, ownWhy: null, ownRetry: false, ownTimer: 0, ownAsked: 0 };
  const EARN_EVENT = Object.freeze({ reaction: true, unstated: true, after: true, ahead: true, clear: false, undated: false });
  const earn = (r, hz, j) => {
    const st = hz == null || !Number.isInteger(j) ? null : F.earn(r, hz, j);
    const event = typeof st === "string" && Object.hasOwn(EARN_EVENT, st) ? EARN_EVENT[st] : null;
    return { state: event === null ? null : st, event };
  };
  const tagText = (x) => (x.state === "unstated" ? "Report time not stated" : x.state === "reaction" ? "Reaction session" : x.state === "after" ? "Reacted one session ago" : "Earnings in " + x.away + (x.away === 1 ? " session" : " sessions"));
  const tagShort = (x) => (x.event !== true ? null : x.state === "unstated" ? "time unstated" : x.state === "reaction" ? "reaction day" : x.state === "after" ? "day after" : "in " + x.away + (x.away === 1 ? " session" : " sessions"));
  const eventSaid = (x) => (x.state === "unstated" ? "report time not stated, so it may not have come out yet" : x.state === "reaction" ? "reacted to its report in this session" : x.state === "after" ? "reacted to its report one session ago" : "earnings within " + sessionsText(S.hz));
  const eventNote = (x) => (x.state === "unstated" ? UNSTATED_APART : x.state === "reaction" || x.state === "after" ? REPORTED_APART : W ? W.apart : NO_HORIZON);
  const cards = new Map(), closes = new Map();
  let cardTimer = 0, closeTimer = 0;

  function uniRows(u) {
    if (!u || u.status !== "ok" || !Array.isArray(u.t) || !u.cols || !u.units) return null;
    const col = (k) => {
      const c = u.cols[k], sc = u.units[k] && num(u.units[k][1]);
      return Array.isArray(c) && sc ? c.map((x) => (num(x) === null ? null : x / sc)) : null;
    };
    const chg = col("chg"), iv = col("iv30p"), ed = col("ed"), rd = col("rd"), cap = col("mcap"), sig = col("sig"), f2 = col("f2"), f3 = col("f3");
    if (!chg) return null;
    const hz = F.horizon(u.hz) ? u.hz : null;
    const un = u.rdBasis && u.rdBasis.unstated ? u.rdBasis.unstated : {};
    const eu = u.edUnstated && typeof u.edUnstated === "object" ? u.edUnstated : {};
    const names = Array.isArray(u.sectors) ? u.sectors : [];
    const sec = Array.isArray(u.sec) ? u.sec : [];
    const sector = (i) => (typeof names[sec[i]] === "string" && names[sec[i]] ? names[sec[i]] : null);
    return { cap: Boolean(cap), hz, ahead: u.ahead, rdOn: Boolean(rd), rows: u.t.map((t, i) => { const r = { t, chg: chg[i], iv: iv ? iv[i] : null, ed: ed ? ed[i] : null, rd: rd ? rd[i] : null, rdMax: num(un[t]), edMax: F.later(eu, u.edUnstatedThrough, t, ed ? ed[i] : null), sector: sector(i), cap: cap && cap[i] > 0 ? cap[i] : null, sig: sig ? sig[i] : null, f2: f2 ? f2[i] : null, f3: f3 ? f3[i] : null }; return Object.assign(r, earn(r, hz, 0)); }) };
  }

  function liveRows() {
    const s = UI.rt && UI.rt.feeds && UI.rt.feeds("px") && UI.rt.strips ? UI.rt.strips() : null;
    if (!s || s.status !== "ok" || !Array.isArray(s.fields) || !s.rows || !S.day || !(s.session > S.day)) return null;
    const ci = s.fields.indexOf("chg"), ii = s.fields.indexOf("iv30p");
    if (ci < 0 || ii < 0) return null;
    const pick = (t, k) => (S.known.has(t) ? S.known.get(t)[k] : null);
    const j = S.hz === null ? null : F.elapsed(S.day, S.ahead, s.session);
    return { session: s.session, j, rows: Object.keys(s.rows).map((t) => { const r = { t, chg: num(s.rows[t][ci]), iv: S.held.includes(t) ? null : num(s.rows[t][ii]), ed: pick(t, "ed"), rd: pick(t, "rd"), rdMax: pick(t, "rdMax"), edMax: pick(t, "edMax"), sector: pick(t, "sector"), cap: pick(t, "cap"), sig: pick(t, "sig"), f2: pick(t, "f2"), f3: pick(t, "f3") }; return Object.assign(r, earn(r, S.hz, j)); }) };
  }

  function points(rows, j) {
    const out = [];
    for (const r of rows) {
      const m = ivDays(r.chg, r.iv);
      if (m === null) continue;
      const sig = num(r.sig);
      const ed = num(r.ed);
      out.push({ t: r.t, chg: r.chg, iv: r.iv, m, a: Math.abs(m), z: sig !== null && sig > 0 && logMove(r.chg) !== null ? logMove(r.chg) / sig : null, sig, f2: num(r.f2), f3: num(r.f3), sector: r.sector || null, cap: r.cap || null, ed, state: r.state, event: r.event === true ? true : r.event === false ? false : null, away: r.state === "ahead" && ed !== null ? ed - j : null });
    }
    return out;
  }

  const byA = (a, b) => b.a - a.a || cmp(a.t, b.t);
  const match = (x) => !(S.dir === "up" && !(x.m > 0)) && !(S.dir === "down" && !(x.m < 0)) && !(S.earn && x.event !== true) && !(S.sector && (x.sector || "__none") !== S.sector);

  function ownModel() {
    const O = OWN(), b = O && S.own, j = !b ? null : b.day === S.day ? 0 : S.hz === null ? null : F.elapsed(S.day, S.ahead, b.day);
    const all = b ? O.rowsOf(b, S.known, (k) => { const e = earn(k, S.hz, j), ed = num(k.ed); return { ...e, away: e.state === "ahead" && ed !== null ? ed - j : null }; }) : [], sg = sigRun(all, SIG_Q, O ? O.sig : sigOf);
    all.forEach((x, i) => { x.sg = sg.items[i]; });
    return { own: b || null, live: null, j, sg, rows: all, sectors: [], all, by: new Map(all.map((x) => [x.t, x])), plotted: all, pins: [], dom: { xmax: 3, ymax: 3 }, day: b && SCENE ? O.usual(all, SCENE.reading) : null, capMax: 0 };
  }

  const shown = () => (S.view === "own" && !S.own && S.ownWhy ? "field" : S.view);
  function model() {
    if (shown() === "own") return ownModel();
    const live = S.live;
    const rows = live ? live.rows : S.rows;
    const j = live ? live.j : 0;
    const all = points(rows || [], j);
    const plotted = all.filter((x) => x.z !== null);
    const pins = plotted.filter((x) => PINS.includes(x.t));
    const sg = sigRun(all, SIG_Q);
    all.forEach((x, i) => { x.sg = sg.items[i]; });
    return { live, j, sg, rows: rows || [], sectors: sectorStats(rows || [], S.hz), all, by: new Map(all.map((x) => [x.t, x])), plotted, pins, dom: domainOf(plotted), day: SCENE ? SCENE.reading(all.map((x) => x.m)) : null, capMax: Math.max(0, ...plotted.filter((x) => !PINS.includes(x.t)).map((x) => x.cap || 0)) };
  }

  function lists(M) {
    const ok = M.all.filter(match);
    const ev = ok.filter((x) => x.event).sort(byA);
    return { now: S.earn ? ev : ok.filter((x) => !x.event).sort(byA), apart: S.earn ? [] : ev, ok };
  }

  const fday = (s) => F.day(s);
  const pct = (v) => F.pct(v, 1, true);
  const filtered = () => Boolean(S.dir || S.earn || S.sector);
  const secName = (k) => (k === "__none" ? NO_SECTOR : k);

  const stampOwn = (b) => (b ? "Session " + fday(b.day) + (b.live ? " · " + F.time(b.readAt) : " · at the close") : "Session " + (S.day ? fday(S.day) : DASH));
  function paintHead(M) {
    const readAt = S.generatedAt;
    const read = readAt && F.trtDay(readAt) ? fday(F.trtDay(readAt)) + " " + F.time(readAt) : DASH;
    const text = (shown() === "own" ? stampOwn(M.own) : M.live ? "Live roster, session " + fday(M.live.session) : "Session " + (S.day ? fday(S.day) : DASH) + " · read " + read) + (S.frozen ? " · Frozen at " + F.time(S.frozenAt) : "");
    const stamp = $("mvStamp");
    if (stamp.textContent !== text) stamp.replaceChildren(...text.split(/(?= · )/).map((t) => el("span", "", t)));
    stamp.title = S.frozen ? FROZEN_LINE : "";
    statusEl.textContent = M.all.length ? "Measured " + M.all.length + " names." + (S.frozen ? " " + FROZEN_LINE : "") : "No name could be measured.";
  }

  function paintLead(M) {
    const d = M.day, say = $("mvSay"), b = (t) => el("b", "", t);
    const mine = shown() === "own", none = S.view === "own" && !mine, bits = none ? [S.ownWhy, ...(S.ownRetry ? [" ", link("Retry", null, () => loadOwn(true))] : []), ...(d ? [" Below, every move in its implied day."] : [])] : !d ? [mine ? "Reading the split of every name." : "No name could be measured."]
      : [b(F.int(d.two.up + d.two.down) + " of " + F.int(d.n) + " names"), mine ? " moved past two usual days on their own; an ordinary day has " : " moved past two implied days; options priced ", b(F.int(d.two.want)), "."];
    const text = bits.map((x) => (typeof x === "string" ? x : x.textContent)).join("");
    if (say.textContent !== text) say.replaceChildren(...bits);
    const box = $("mvFacts");
    box.hidden = !d;
    if (!d) return;
    const rows = M.own ? [
      [M.own.market.t, pct(M.own.market.chg / 1e4), "The market\u2019s move over the same time"],
      ["Beyond three", F.int(d.three.up + d.three.down) + (d.three.want < 1 ? "" : ", usual " + F.int(d.three.want)), "Names more than three usual days from flat on their own, against an ordinary day of their year"],
      ["Median", usual(d.median), "The middle name\u2019s own part, in its own usual days"],
      ["Rose", F.int(d.up), "Names up on their own"],
      ["Fell", F.int(d.down), "Names down on their own"],
    ] : [
      ["Against priced", F.px(d.rms, 2) + "×", "Root mean square of every move in implied days; 1.00 is what options priced"],
      ["Beyond three", F.int(d.three.up + d.three.down) + (d.three.want < 1 ? "" : ", priced " + F.int(d.three.want)), "Names more than three implied days from flat, against the count options priced"],
      ["Median", signed(d.median), "The middle name, in implied days"],
      ["Rose", F.int(d.up), "Names up on the day"],
      ["Fell", F.int(d.down), "Names down on the day"],
    ];
    const key = JSON.stringify(rows);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...rows.map(([k, v, why]) => { const r = el("div", "mv-fact"); r.title = why; r.append(el("dt", "", k), el("dd", "", v)); return r; }));
  }

  function paintFilters(M) {
    if (S.seg.dir) S.seg.dir.pick(S.dir === "up" ? 1 : S.dir === "down" ? 2 : 0);
    if (S.seg.earn) S.seg.earn.pick(S.earn ? 1 : 0);
    if (S.seg.view) S.seg.view.pick(VIEWS.indexOf(S.view));
    const fr = $("mvFreeze");
    fr.setAttribute("aria-pressed", String(S.frozen));
    fr.textContent = S.frozen ? "Resume" : "Freeze";
    const sel = $("mvSector");
    const names = [...new Set(M.all.map((x) => x.sector || "__none"))].sort((a, b) => (a === "__none") - (b === "__none") || cmp(a, b));
    const sig = names.join("|") + "#" + S.sector;
    if (sel.dataset.sig !== sig) {
      sel.dataset.sig = sig;
      sel.replaceChildren(...[["", "All sectors"], ...names.map((n) => [n, secName(n)])].map(([v, l]) => { const o = document.createElement("option"); o.value = v; o.textContent = l; return o; }));
    }
    sel.value = S.sector;
    $("mvClear").hidden = !filtered();
  }

  const howOf = (x) => { const r = rarityParts(x); return r ? r.short : null; };
  const lightSaid = (x) => x.own !== undefined ? x.t + " " + SHAPE[dirOf(x.m)] + " " + F.pct(x.own, 2, true) + " on its own" + (openSign(x) ? ", sign not decided" : "") + " · " + usual(x.m) + " usual days" + (howOf(x) ? " · " + howOf(x) + " sessions" : "") + (x.event ? " · " + tagShort(x) : "") : x.t + " " + SHAPE[dirOf(x.m)] + " " + pct(x.chg) + " · " + signed(x.m) + " implied days" + (howOf(x) ? " · " + howOf(x) + " sessions" : "") + (x.event ? " · " + tagShort(x) : "");

  let field = null;
  const makeField = () => SCENE.field($("mvField"), { read: readField, pick: (id) => select(id, { now: true, open: true }) });
  function readField(id) {
    const x = id && S.model ? S.model.by.get(id) : null, m = $("mvHeroM"), text = x ? lightSaid(x) : LEGEND();
    if (m.textContent !== text) m.textContent = text;
    m.classList.toggle("is-read", Boolean(x));
    if (x && document.activeElement === $("mvField")) $("mvFieldSaid").textContent = text;
  }
  const LEGEND = () => shown() === "own" ? (NARROW.matches ? "curve: their year\u2019s own days" : "each move less its market and group parts" + (W ? "; hollow, a report within " + W.n + " sessions" : "") + "; grey, no sign decided") : (NARROW.matches ? (shown() === "field" ? (filtered() ? "" : "curve: what options priced") : S.view === "scales" ? "up: implied days" : "") : S.view === "scales" ? "typical days across, implied days up" : S.view === "sectors" ? "a light a name; hollow ones report soon and are not counted" : "a light a name, larger by market value" + (W ? "; hollow, a report within " + W.n + " sessions" : ""));

  function paintHero(M) {
    const v = shown();
    $("mv").dataset.view = v;
    for (const [id, on] of [["mvField", v === "own" ? "own" : "field"], ["mvPlot", "scales"], ["mvSecBox", "sectors"]]) $(id).hidden = v !== on;
    $("mvHeroT").textContent = v === "own" ? "On its own" : v === "scales" ? "Two scales" : v === "sectors" ? "Sectors" : "Every name";
    readField(null);
    const lit = filtered() ? M.all.filter(match).length : M.all.length, one = S.sector && v !== "scales" ? M.sectors.find((r) => r.key === S.sector) : null;
    $("mvCount").textContent = v === "scales" ? M.plotted.filter(match).length + " of " + M.plotted.length + " shown" : filtered() ? F.int(lit) + " of " + plural(M.all.length, "name", "names") + " lit" + (one && one.median !== null ? " · median " + signed(flatten(one.median)) : "") : plural(M.all.length, "name", "names");
    if (v === "own") paintOwn(M);
    else if (v === "field") {
      if (!SCENE) return;
      $("mvField").setAttribute("aria-label", FIELD_SAID);
      if (!field) field = makeField();
      field.set(M.all.map((x) => ({ id: x.t, z: x.m, cap: x.cap, event: x.event === true, lit: match(x), move: pct(x.chg), mult: signed(x.m) + "×", how: howOf(x) || signed(x.m) + "×" })), M.day);
      field.select(S.sel);
    } else if (v === "scales") drawPlot();
    else paintSectors();
    if (v !== "sectors") { $("mvSecNote").textContent = ""; $("mvSecMore").hidden = true; }
    paintFoot(M);
  }

  const FIELD_SAID = $("mvField").getAttribute("aria-label");
  function paintOwn(M) {
    if (!SCENE) return;
    $("mvField").setAttribute("aria-label", "Every name along one axis of its own usual days, after its market and group parts. Arrow keys move from name to name, Enter reads one.");
    if (!field) field = makeField();
    field.set(M.all.map((x) => ({ id: x.t, cap: x.cap, z: x.m, sure: x.sure, lit: match(x), event: x.event === true, move: F.pct(x.own, 1, true), mult: usual(x.m) + "×", how: howOf(x) || usual(x.m) + "×" })), M.day, { curve: M.own ? OWN().curve(M.own.year) : null, note: "their year\u2019s own days", want: "usually ", grow: true });
    field.select(S.sel);
  }

  function paintFoot(M) {
    const off = M.all.length - M.plotted.length, notes = [];
    if (M.own) { const few = M.own.t.length - M.all.length; if (few > 0) notes.push(plural(few, "name is", "names are") + " not split: too few of the group priced, or no price."); }
    if (S.view === "scales") {
      const { xmax, ymax } = M.dom, clipped = M.plotted.filter((x) => Math.abs(x.z) > xmax || x.a > ymax).length;
      if (off > 0) notes.push(plural(off, "name has", "names have") + " no typical day and " + (off === 1 ? "is" : "are") + " listed only.");
      if (clipped > 0) notes.push(plural(clipped, "name is", "names are") + " beyond the axis, drawn at the edge.");
      if (!(M.capMax > 0)) notes.push("No market cap is published, so every dot is the smallest size.");
    }
    if (S.held.length && !M.own) notes.push(plural(S.held.length, "name is", "names are") + " left out for a doubtful previous-close IV: " + S.held.slice(0, 5).join(", ") + (S.held.length > 5 ? " and " + (S.held.length - 5) + " more" : "") + ".");
    if (S.hz === null) notes.push(NO_HORIZON);
    else if (M.j === null) notes.push(STALE_HORIZON);
    else if (!S.rdOn) notes.push(NO_RD);
    notes.push(M.own && M.sg.m && !M.sg.tested ? "Outside a report, no name moved two usual days." : M.sg.m ? "Corrected for " + F.int(M.sg.m) + " names, " + M.sg.flagged + " of " + plural(M.sg.tested, "large move", "large moves") + (M.sg.flagged === 1 ? " stands out." : " stand out.") : SIG_FOOT_NONE);
    const f = $("mvFnote"), text = notes.join(" ");
    if (f.textContent !== text) f.textContent = text;
  }

  function geometry() {
    const host = $("mvPlot");
    const W = host.clientWidth, H = host.clientHeight;
    if (!(W > 40) || !(H > 40)) return null;
    const compact = W < 560;
    return { W, H, L: compact ? 40 : 56, R: 16, T: 14, B: compact ? 30 : 34, compact };
  }

  function drawPlot() {
    const M = S.model, host = $("mvPlot");
    if (!M) return;
    const g = geometry();
    if (!g) return;
    const { W, H, L, R, T, B, compact } = g;
    const { xmax, ymax } = M.dom;
    const iw = W - L - R, ih = H - T - B;
    const px = (z) => L + ((Math.max(-xmax, Math.min(xmax, z)) + xmax) / (2 * xmax)) * iw;
    const py = (r) => T + (1 - Math.max(0, Math.min(ymax, r)) / ymax) * ih;
    const rMax = compact ? 10 : 14;
    const lt = lists(M);
    const okSet = new Set(lt.ok.map((x) => x.t));
    const ranked = M.plotted.filter((x) => okSet.has(x.t) && !PINS.includes(x.t)).sort(byA);
    const inter = new Set(ranked.slice(0, TOP_INTERACTIVE).map((x) => x.t));
    if (S.sel) inter.add(S.sel);
    const dots = M.plotted.filter((x) => !PINS.includes(x.t)).map((x) => ({ x, r: radiusOf(x.cap, M.capMax, rMax), px: px(x.z), py: py(x.a), on: okSet.has(x.t) }));
    dots.sort((a, b) => a.on - b.on || b.r - a.r);
    const xstep = xmax <= 6 ? 1 : 2, ystep = ymax <= 4 ? 1 : 2;
    let s = '<svg class="mv-svg" id="mvSvg" viewBox="0 0 ' + W + " " + H + '" role="group" aria-label="' + esc("Scatter of " + M.plotted.length + " names. Across: move in typical days, from " + MINUS + xmax + " to +" + xmax + ". Up: move as a multiple of the implied day, from 0 to " + ymax + ". Arrow keys move between the largest moves. Enter opens the ticker page.") + '" data-xmax="' + xmax + '" data-ymax="' + ymax + '" data-l="' + L + '" data-t="' + T + '" data-w="' + iw + '" data-h="' + ih + '">';
    s += '<line class="axis" x1="' + L + '" y1="' + (T + ih) + '" x2="' + (L + iw) + '" y2="' + (T + ih) + '"/><line class="axis" x1="' + px(0) + '" y1="' + T + '" x2="' + px(0) + '" y2="' + (T + ih) + '"/>';
    for (let v = -xmax; v <= xmax; v += xstep) if (v % xstep === 0) s += '<text x="' + px(v) + '" y="' + (T + ih + 14) + '" text-anchor="middle">' + (v < 0 ? MINUS + -v : v > 0 ? "+" + v : "0") + "</text>";
    for (let v = 0; v <= ymax; v += ystep) s += '<text x="' + (L - (compact ? 14 : 20)) + '" y="' + (py(v) + 3.5) + '" text-anchor="end">' + v + "×</text>";
    for (const v of [-3, -2, 2, 3]) if (Math.abs(v) < xmax) s += '<line class="ref" data-ref="x' + v + '" x1="' + px(v) + '" y1="' + T + '" x2="' + px(v) + '" y2="' + (T + ih) + '"/>';
    s += '<line class="ref" data-ref="y1" x1="' + L + '" y1="' + py(1) + '" x2="' + (L + iw) + '" y2="' + py(1) + '"/>';
    s += '<text class="ttl" x="' + (L + iw / 2) + '" y="' + (H - 3) + '" text-anchor="middle">Move in typical days</text>';
    if (!compact) s += '<text class="ttl" transform="translate(11 ' + (T + ih / 2) + ') rotate(-90)" text-anchor="middle">Move × implied day</text>';
    const hit = [];
    for (const d of dots) {
      const x = d.x, dir = dirOf(x.m), isI = inter.has(x.t) && d.on;
      const R0 = dir === "fl" ? d.r : d.r * TRI;
      const label = x.t + ", " + (dir === "up" ? "up" : dir === "dn" ? "down" : "flat") + ", " + signed(x.z) + " typical days, " + x.a.toFixed(1) + " times implied" + (x.event ? ", " + eventSaid(x) : "");
      if (x.event) s += '<circle class="ring' + (d.on ? "" : " off") + '" data-ring="' + esc(x.t) + '" cx="' + d.px.toFixed(2) + '" cy="' + d.py.toFixed(2) + '" r="' + (R0 + 3).toFixed(2) + '" aria-hidden="true"/>';
      if (isI) s += '<g class="hit" data-t="' + esc(x.t) + '" role="button" tabindex="-1" aria-label="' + esc(label) + '"><circle class="hz" cx="' + d.px.toFixed(2) + '" cy="' + d.py.toFixed(2) + '" r="22.5"/>';
      s += '<path class="pt ' + dir + (d.on ? (isI ? "" : " bg") : " off") + '" data-t="' + esc(x.t) + '" data-r="' + d.r.toFixed(3) + '" data-x="' + d.px.toFixed(2) + '" data-y="' + d.py.toFixed(2) + '" transform="translate(' + d.px.toFixed(2) + " " + d.py.toFixed(2) + ')" d="' + markerPath(dir, d.r) + '"' + (isI ? "" : ' aria-hidden="true"') + (S.sel === x.t ? " data-sel" : "") + "/>";
      if (isI) s += "</g>";
      if (d.on) hit.push({ t: x.t, x: d.px, y: d.py });
    }
    for (const x of M.pins) {
      const cx = px(x.z), cy = py(x.a), dir = dirOf(x.m);
      s += '<g class="hit" data-t="' + esc(x.t) + '" role="button" tabindex="-1" aria-label="' + esc(x.t + ", pinned, " + signed(x.z) + " typical days, " + x.a.toFixed(1) + " times implied") + '"><circle class="hz" cx="' + cx.toFixed(2) + '" cy="' + cy.toFixed(2) + '" r="22.5"/><rect class="pt pin ' + dir + '" data-pin="1" data-t="' + esc(x.t) + '" data-x="' + cx.toFixed(2) + '" data-y="' + cy.toFixed(2) + '" x="' + (cx - 4.5).toFixed(2) + '" y="' + (cy - 4.5).toFixed(2) + '" width="9" height="9"' + (S.sel === x.t ? " data-sel" : "") + "/></g>";
      hit.push({ t: x.t, x: cx, y: cy });
    }
    s += '<g id="mvLabels"></g></svg>';
    host.innerHTML = s;
    S.hit = hit;
    S.geo = { px, py, W, H, L, R, T, B, compact, rMax, M };
    const first = host.querySelector(".hit");
    const cur = host.querySelector('.hit[data-t="' + CSS.escape(S.sel || "") + '"]');
    if (cur) cur.tabIndex = 0; else if (first) first.tabIndex = 0;
    paintLabels();
  }

  function paintLabels() {
    const geo = S.geo, host = $("mvLabels");
    if (!geo || !host) return;
    const { px, py, W, L, R, compact, M } = geo;
    const okSet = new Set(lists(M).ok.map((x) => x.t));
    const order = [];
    const seen = new Set();
    const add = (x) => { if (x && !seen.has(x.t)) { seen.add(x.t); order.push(x); } };
    add(M.plotted.find((x) => x.t === S.sel));
    for (const x of M.pins) add(x);
    for (const x of M.plotted.filter((y) => okSet.has(y.t)).sort(byA)) add(x);
    const boxes = [], dots = M.plotted.map((x) => [px(x.z), py(x.a), x.t]);
    const over = (t, x0, x1, y0, y1) => dots.some(([x, y, id]) => id !== t && x > x0 - 3 && x < x1 + 3 && y > y0 - 1 && y < y1 + 1);
    let out = "";
    let n = 0;
    const cap = compact ? 4 : W > 1600 ? 24 : 14;
    for (const x of order) {
      const pin = PINS.includes(x.t), selected = x.t === S.sel;
      if (!selected && !pin && n >= cap) continue;
      const text = x.t + " " + pct(x.chg);
      const w = text.length * 6.4 + 4, h = 13;
      const cx = px(x.z), cy = py(x.a);
      const rr = pin ? 7 : radiusOf(x.cap, M.capMax, geo.rMax) * TRI + (x.event ? 8 : 4);
      const y0 = cy - h / 2 - 1, sides = [["start", cx + rr, cx + rr], ["end", cx - rr, cx - rr - w]].filter((q) => (q[0] === "start" ? q[2] + w <= W - R : q[2] >= L || cx + rr + w > W - R));
      const clear = sides.find((q) => !boxes.some((b) => q[2] < b.x1 && q[2] + w > b.x0 && y0 < b.y1 && y0 + h > b.y0) && !over(x.t, q[2], q[2] + w, y0, y0 + h));
      if (!clear && !selected && !pin) continue;
      const [anchor, bx, x0] = clear || sides[0];
      boxes.push({ x0, x1: x0 + w, y0, y1: y0 + h });
      if (!selected && !pin) n++;
      out += '<text class="lab' + (selected ? " sel" : "") + '" data-lab="' + esc(x.t) + '" x="' + Math.max(L, bx).toFixed(1) + '" y="' + (cy + 4).toFixed(1) + '" text-anchor="' + anchor + '" aria-hidden="true">' + esc(x.t) + ' <tspan class="' + dirOf(x.m) + '">' + esc(pct(x.chg)) + "</tspan></text>";
    }
    host.innerHTML = out;
  }

  const nameSaid = (x) => {
    const dir = dirOf(x.m), rr = rarityParts(x);
    if (x.own !== undefined) return x.t + " " + (dir === "up" ? "up" : dir === "dn" ? "down" : "flat") + " " + usual(x.m) + " usual days on its own, " + F.pct(x.own, 2, true) + " in a day of " + F.pct(x.chg, 2, true) + ". " + (openSign(x) ? "Its sign is not decided. " : "") + (rr ? rr.text.charAt(0).toUpperCase() + rr.text.slice(1) + "." : rarityWhy(x)) + (x.event ? " " + tagText(x) + "." : "");
    return x.t + " " + (dir === "up" ? "up" : dir === "dn" ? "down" : "flat") + " " + signed(x.m) + " implied days, " + pct(x.chg) + " on the day. " + (rr ? "Days like this: " + rr.text + "." : rarityWhy(x)) + (x.event ? " " + tagText(x) + "." : "");
  };
  const lineOf = (t) => { const c = closes.get(t); return c && c.c ? { values: c.c.slice(-42) } : null; };

  const counted = (rows) => shown() !== "own" || rows.some((r) => rarityParts(r) !== null);
  const nameCols = (all, often = true) => (w) => {
    const { cell, put, why } = T, own = shown() === "own";
    const sided = (k, t, min, p, get, o = {}) => ({ k, t, min, p, by: (r) => (num(get(r)) === null ? null : Math.abs(get(r))), f: (n, r) => { const v = num(get(r)); put(n, v === null ? null : (o.print || signed)(v), v === null ? null : openSign(r) ? "mut" : toneOf(dirOf(v))); why(n, v === null ? o.none : null); }, ...o });
    return [
      { k: "i", t: "", min: all ? 32 : 20, w: all ? "32px" : "20px", p: 6, f: (n, r, c) => put(n, c.i < 0 ? null : String(c.i + 1)) },
      w < 290 ? cell.name({ min: 76, fr: 1.7, firm: false }) : cell.name({ min: 132, fr: 1.7 }),
      all ? null : cell.spark((r) => lineOf(r.t), { t: "42 sessions", p: 5, min: 84, fr: 1 }),
      { k: "chg", t: "Day", min: 58, p: own ? 2 : 0, by: (r) => num(r.chg), f: (n, r) => put(n, pct(r.chg), toneOf(dirOf(r.chg))) },
      own ? { k: "own", t: "On its own", min: 74, by: (r) => Math.abs(r.own), f: (n, r) => { put(n, F.pct(r.own, 2, true), openSign(r) ? "mut" : toneOf(dirOf(r.own))); why(n, openSign(r) ? "Within \u00b1" + F.pct(r.span, 2) + ", so its sign is not decided." : null); }, said: "The move less its market part and its group part" } : cell.implied((r) => ({ v: r.chg, im: r.iv / SQRT_YEAR }), { t: "In its implied day", min: 92, p: 3, w: "minmax(92px, 0.9fr)", lim: 5 }),
      own ? { ...sided("m", "Usual days", 66, 0, (r) => r.m, { print: usual }), said: "The own part over the name\u2019s usual day on its own" } : { ...sided("m", "Implied days", 66, 0, (r) => r.m), said: "The move over the move options priced for one day" },
      own ? null : sided("td", "Typical days", 66, 4, (r) => r.z, { none: "No typical day is published for this name.", said: "The move over the name's own ordinary daily move" }),
      own ? { k: "rng", t: "Range", min: 62, p: often ? 6 : 1, by: (r) => num(r.span), f: (n, r) => put(n, r.span === null ? null : "\u00b1" + F.pct(r.span, 2), "mut"), said: "What the fitted beta and loading leave open, nineteen times in twenty" } : null,
      !often ? null : { k: "how", t: "How often", min: 102, p: 1, by: (r) => { const q = rarityParts(r); return q ? q.hits : null; }, first: "asc", said: "Sessions like this in the last year, for this name", f: (n, r) => { const q = rarityParts(r); put(n, q ? q.short : DASH + " " + whyShort(r)); n.classList.toggle("is-none", !q); why(n, q ? q.text : rarityWhy(r)); } },
      { k: "ev", t: "Report", min: 84, p: 2, by: (r) => (r.away === null ? null : r.away), first: "asc", f: (n, r) => { put(n, tagShort(r) || "clear"); n.classList.toggle("is-none", r.event !== true); why(n, r.event === true ? tagText(r) : W ? "No report within " + W.n + " sessions" : NO_HORIZON); } },
      { k: "sec", t: "Sector", l: true, min: 150, p: 7, by: (r) => r.sector, first: "asc", f: (n, r) => put(n, r.sector || NO_SECTOR) },
    ].filter((c) => c && (c.k !== "ev" || S.earn));
  };

  const made = { table: null, sig: "" };
  function note(msg) {
    const e = $("mvEmpty");
    e.hidden = !msg;
    if (msg && e.textContent !== msg) e.textContent = msg;
  }

  function paintNames() {
    const M = S.model, host = $("mvNow");
    if (!M) return;
    const rows = lists(M).now, own = shown() === "own", often = counted(rows), sig = [S.earn, WIDE.matches, own, often].join();
    $("mvNowH").textContent = S.earn ? "Around a report" : "Largest moves";
    if (own && !S.earn) $("mvNowH").textContent = "On their own";
    note(rows.length ? "" : own && !M.own ? "Reading the split of every name." : S.earn ? "No name matches that reports within " + sessionsText(S.hz) + "." : "No name matches the filters.");
    host.hidden = !rows.length;
    host.style.height = NARROW.matches && rows.length ? 24 + 44 * Math.min(rows.length, 8) + "px" : "";
    if (!T) {
      host.replaceChildren(...rows.slice(0, 12).map((x) => { const p = el("p", "mv-plain", nameSaid(x)); p.dataset.t = x.t; return p; }));
      return;
    }
    if (!made.table || made.sig !== sig) {
      host.replaceChildren();
      made.sig = sig;
      made.table = T.table(host, {
        label: own ? "Largest own moves in usual days" : "Largest moves in implied days", cols: nameCols(false, often), key: (r) => r.t, sorts: true, said: nameSaid, on: (r) => r.t === S.sel,
        pick: (r) => select(r.t, { now: true, open: true }), peek: (r) => { if (field && (S.view === "field" || S.view === "own")) field.look(r ? r.t : null); },
        fit: footer,
      });
    }
    made.table.set(rows);
    wantCloses(made.table.painted);
  }

  function footer(shown, total) {
    const f = $("mvNowNote");
    f.replaceChildren(el("span", "", S.listHeld && S.dirty ? "Order held while you read." : "Showing " + F.int(shown) + " of " + F.int(total)));
    if (total > shown) f.append(link("All " + F.int(total), "Every name in this list", openAll));
  }

  function openAll() {
    const rows = lists(S.model).now, dlg = el("dialog", "mv-dlg tl-dlg is-wide mv-every"), box = el("div", "dg"), h2 = el("h2", "", (S.earn ? "Around a report, " : "Largest moves, ") + F.int(rows.length)), host = el("div", "mv-every-t tl-scroll"), x = el("div", "x"), close = el("button", "link", "Close");
    h2.id = "mvEveryT";
    h2.tabIndex = -1;
    h2.autofocus = true;
    dlg.id = "mvEvery";
    dlg.setAttribute("aria-labelledby", "mvEveryT");
    close.type = "button";
    close.addEventListener("click", () => dlg.close());
    x.append(close);
    box.append(h2, host, x);
    dlg.append(box);
    dlg.addEventListener("close", () => dlg.remove());
    document.querySelector(".flows-main").append(dlg);
    dlg.showModal();
    T.table(host, { label: "Every name in this list", cols: nameCols(true, counted(rows)), key: (r) => r.t, sorts: true, scroll: true, said: nameSaid, pick: (r) => { dlg.close(); select(r.t, { now: true, open: true }); } }).set(rows);
  }

  function wantCloses(rows) {
    const need = rows.map((r) => r.t).filter((t) => !closes.has(t)).slice(0, 30);
    clearTimeout(closeTimer);
    if (!need.length) return;
    closeTimer = setTimeout(() => {
      for (const t of need) closes.set(t, null);
      get("/api/flows/closes?t=" + need.map(encodeURIComponent).join(",")).then((b) => {
        if (!b || !b.names) return;
        for (const t of need) if (b.names[t]) closes.set(t, b.names[t]);
        if (made.table) made.table.paint();
      }).catch(() => {});
    }, 160);
  }

  const flatten = (m) => ((m < 0 ? -1 : 1) * Math.round(Math.abs(m) * 10)) / 10 + 0;
  const secLabel = (r) => r.name + ", " + (r.median === null ? "no median. " + r.why : r.n + " of " + r.total + " names measured, median " + signed(flatten(r.median)) + " IV-days, " + r.beyond + " beyond 2, " + shareText(r.beyond, r.n));

  function secRow(r) {
    const shown = r.median === null ? null : flatten(r.median), dir = shown === null ? null : dirOf(shown);
    const b = el("button", "mv-srow"), name = el("span", "mv-sn"), plot = el("span", "mv-ss lx-plot"), mid = el("span", "mv-sm", dir ? signed(shown) : DASH), far = el("span", "mv-sb", r.median === null ? DASH : r.beyond + " · " + shareText(r.beyond, r.n));
    b.type = "button";
    b.dataset.sector = r.key;
    b.tabIndex = -1;
    b.disabled = !r.measured;
    b.setAttribute("aria-pressed", String(S.sector === r.key));
    b.setAttribute("aria-label", secLabel(r));
    b.title = r.median === null ? r.why : secLabel(r);
    name.append(el("b", "", r.name), el("span", "sub", r.median === null ? r.why : r.n === r.total ? plural(r.total, "name", "names") : r.n + " of " + plural(r.total, "name", "names")));
    mid.dataset.k = "median";
    if (dir && dir !== "fl") mid.dataset.tone = toneOf(dir);
    far.dataset.k = "beyond";
    plot.setAttribute("aria-hidden", "true");
    b.append(name, plot, mid, far);
    b.fill = (o) => { if (SCENE && plot.clientWidth) SCENE.strip(plot, S.model.all.filter((x) => (x.sector || "__none") === r.key && !PINS.includes(x.t)).map((x) => ({ id: x.t, z: x.m, cap: x.cap, event: x.event === true, lit: !S.dir || (S.dir === "up" ? x.m > 0 : x.m < 0) })), { ...o, median: r.median }); };
    return b;
  }

  function secFill(box, rows) {
    const inner = rows.map(secRow), top = S.model.all.reduce((m, x) => Math.max(m, x.cap || 0), 0);
    box.replaceChildren(...inner);
    requestAnimationFrame(() => {
      if (!inner[0] || !inner[0].isConnected) return;
      const high = inner[0].querySelector(".mv-ss").clientHeight;
      for (const b of inner) b.fill({ top, pitch: Math.max(3, Math.min(6, high / 5)) });
    });
  }

  function paintSectors() {
    const M = S.model;
    if (!M) return;
    const rows = M.sectors, box = $("mvSec"), floor = NARROW.matches || coarse() ? 44 : 24;
    const n = NARROW.matches ? rows.length : Math.max(1, Math.min(rows.length, Math.floor(box.clientHeight / floor) || 1));
    box.style.setProperty("--mv-srow", (NARROW.matches ? 44 : Math.max(floor, Math.min(innerWidth < 2000 ? 46 : 60, Math.floor(box.clientHeight / Math.max(1, n))))) + "px");
    secFill(box, rows.slice(0, n));
    if (!rows.length) box.append(el("p", "mv-empty", "No sector could be listed."));
    $("mvSecNote").textContent = S.listHeld && S.dirty ? "Order held while you read." : rows.length ? n + " of " + rows.length : "";
    $("mvSecMore").hidden = rows.length <= n;
    if (SCENE) SCENE.scale($("mvSecAxis"));
    syncSecRows();
  }

  function syncSecRows() {
    const rows = [...$("mvSec").querySelectorAll(".mv-srow")];
    const cur = rows.find((b) => b.getAttribute("aria-pressed") === "true") || rows[0];
    for (const b of rows) b.tabIndex = b === cur ? 0 : -1;
  }

  function pickSector(key) {
    S.sector = S.sector === key ? "" : key;
    const had = document.activeElement && document.activeElement.closest("#mvSec") !== null;
    redraw();
    if (had) { const b = $("mvSec").querySelector('.mv-srow[data-sector="' + CSS.escape(key) + '"]'); if (b) b.focus(); }
  }

  function openSectors() {
    const rows = S.model.sectors, dlg = $("mvSecDlg");
    $("mvSecT").textContent = "Sectors, " + rows.length;
    $("mvSecP").textContent = [SECTORS_LINE, MEDIAN_NOTE, BEYOND_NOTE, SHARE_NOTE, leftOutText(), PINS_NOTE].join(" ");
    dlg.showModal();
    secFill($("mvSecG"), rows);
    for (const b of $("mvSecG").children) b.tabIndex = 0;
    const f = $("mvSecG").querySelector('[aria-pressed="true"]') || $("mvSecG").firstElementChild;
    if (f) f.focus();
  }

  function cardFields(c) {
    if (!c || typeof c !== "object" || !c.panels || typeof c.panels !== "object") return null;
    const vol = c.x && c.x.vol && typeof c.x.vol === "object" ? c.x.vol : null;
    const reg = c.regime && typeof c.regime === "object" ? c.regime : null;
    const track = c.panels.premiumTrack && Array.isArray(c.panels.premiumTrack.rows) ? c.panels.premiumTrack.rows : [];
    let last = null;
    for (const r of track) if (r && num(r.p) !== null) last = r;
    const cap1 = (s) => (typeof s === "string" && s ? s[0].toUpperCase() + s.slice(1) : null);
    return {
      conviction: num(c.conviction),
      ivRank: vol && num(vol.iv30Pct) !== null ? Math.round(vol.iv30Pct * 100) : null,
      gammaBook: reg ? cap1(reg.label) : null,
      flowP: last ? last.p : null,
      asOf: typeof c.sessionDate === "string" ? c.sessionDate : null,
      closes: closesOf(c),
    };
  }

  function get(path) {
    return fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => {
      if (r.status === 401) { location.replace("/flows/"); return null; }
      if (!r.ok) throw new Error("HTTP " + r.status);
      const at = Number(r.headers.get("X-Payload-Updated"));
      return r.json().then((body) => { if (body && typeof body === "object") body.__updatedAt = at > 0 ? at : null; return body; });
    });
  }

  function loadCard(t, now) {
    clearTimeout(cardTimer);
    if (cards.has(t)) return;
    const run = () => {
      if (cards.has(t)) return;
      cards.set(t, { state: "pending" });
      get("/api/flows/card?t=" + encodeURIComponent(cardKey(t))).then((body) => {
        if (!body) return;
        const cf = cardFields(body), judge = typeof body.judge === "object" ? body.judge : null;
        cards.set(t, cf ? { state: "ok", cf, judge } : { state: "absent", page: body.lite === true, judge });
      }).catch((err) => cards.set(t, { state: "failed", reason: "The Flows card for " + t + " could not be read (" + (err && err.message ? err.message : "request failed") + "). The move above is unaffected." }))
        .then(() => { if (S.sel === t) renderSel(); });
    };
    if (now) run(); else cardTimer = setTimeout(() => { if (S.sel === t) run(); }, 220);
  }

  function yearPlot(host, x, cf) {
    const c = cf.closes, vs = c.map((r) => r[1]), last = vs[vs.length - 1], prev = vs[vs.length - 2], day = x.iv / SQRT_YEAR, tone = toneOf(dirOf(x.own === undefined ? x.m : last - prev));
    const own = x.iv > 0 && S.live === null && cf.asOf === S.day, lo0 = own ? prev * (1 - day) : null, hi0 = own ? prev * (1 + day) : null;
    host.dataset.n = c.length;
    host.setAttribute("role", "img");
    host.setAttribute("aria-label", "Closes for " + x.t + " over " + c.length + " sessions, from " + F.px(vs[0]) + " to " + F.px(last) + (own ? "; options priced the last day from " + F.px(lo0) + " to " + F.px(hi0) : "") + ".");
    if (!L) return;
    L.stage(host, (box, W, H) => {
      const svg = L.svgIn(box, W, H, ""), foot = 15, right = 58, all = vs.concat(own ? [lo0, hi0] : []), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
      const X = (i) => (i / (c.length - 1)) * (W - right), Y = (v) => 8 + ((hi - v) / span) * (H - foot - 16), s = UI.s, e = [X(c.length - 1), Y(last)], line = L.pathOf(vs.map((v, i) => [X(i), Y(v)]));
      for (const v of [hi, lo]) s("path", { class: "lx-hair", d: "M0 " + (Math.round(Y(v)) + 0.5) + "H" + (W - right) }, svg);
      const peak = Math.max(...vs), deep = Math.min(...vs);
      for (const v of [peak, deep]) if (Math.abs(Y(v) - e[1]) > 13) s("text", { class: "lx-tx-3", x: W, y: L.f1(Y(v) + 4), "text-anchor": "end", text: F.px(v) }, svg);
      s("path", { d: line + "V" + (H - foot) + "H0Z", fill: L.fade(svg, "white", 0.1, 0, L.nextId("y")) }, svg);
      L.beam(svg, line, { tone: "white", w: 1.2, k: 0.35 });
      if (own) s("path", { d: "M" + L.f1(e[0] + 12) + " " + L.f1(Y(hi0)) + "h-4V" + L.f1(Y(lo0)) + "h4", fill: "none", stroke: L.hue("--label-2"), "stroke-width": 1.2 }, svg);
      if (c.length > 1) L.beam(svg, "M" + L.f1(X(c.length - 2)) + " " + L.f1(Y(prev)) + "L" + L.f1(e[0]) + " " + L.f1(e[1]), { tone, w: 1.8, k: 1 });
      L.point(svg, e[0], e[1], { tone, r: 2.6, k: 1 });
      s("text", { class: "lx-tx-1", x: W, y: L.f1(e[1] + 4), "text-anchor": "end", text: F.px(last) }, svg);
      s("text", { class: "lx-tx-3", x: 0, y: H - 2, text: fday(c[0][0]) }, svg);
      s("text", { class: "lx-tx-3", x: W - right, y: H - 2, "text-anchor": "end", text: fday(c[c.length - 1][0]) }, svg);
    });
  }

  const dashWhy = (why) => DASH + " " + why;
  const signedTenths = (k) => (k < 0 ? MINUS : k > 0 ? "+" : "") + Math.abs(k / 10).toFixed(1) + "%";
  function partsBox(P) {
    if (!P) return null;
    const box = el("div", "mv-parts");
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Parts of the move");
    box.title = PARTS_SENTENCES[5];
    for (const p of P.parts) {
      const extra = p.key === "peers" ? P.peers.n + " peers" : p.key === "name" && P.peers && P.peers.z !== null ? Math.abs(P.peers.z).toFixed(1) + "× peer spread" : "";
      const c = el("span", "lx-cell mv-pt"), v = el("b", "", signedTenths(p.tenths));
      c.dataset.k = p.key;
      c.title = p.label + " " + signedTenths(p.tenths) + (extra ? ", " + extra : "");
      v.dataset.tone = toneOf(dirOf(p.tenths));
      c.append(el("span", "", p.label), v);
      if (extra) c.append(el("em", "", extra));
      box.append(c);
    }
    if (!P.peers) { const w = el("span", "mv-pn", P.peerWhy); w.dataset.k = "why"; box.append(w); }
    return box;
  }

  function ownBox(x) {
    const box = el("div", "mv-parts"), own = x.bp.own;
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "Parts of the move");
    for (const [k, label, v, extra] of [["market", "Market and group", x.bp.chg - own, ""], ["name", "Its own", own, x.span === null ? "" : "± " + F.px(x.span * 100, 2)]]) {
      const c = el("span", "lx-cell mv-pt"), b = el("b", "", F.pct(v / 1e4, 2, true));
      c.dataset.k = k;
      b.dataset.tone = k === "name" && openSign(x) ? "mut" : toneOf(dirOf(v));
      c.append(el("span", "", label), b);
      if (extra) c.append(el("em", "", extra));
      box.append(c);
    }
    return box;
  }

  function sigLine(x) {
    const g = x.sg;
    if (g.state === "tested") return g.flag ? SIG_FLAGGED_LINE : SIG_PLAIN_LINE;
    if (g.state === "event") return x.state === "unstated" ? UNSTATED_UNTESTED : x.state === "reaction" || x.state === "after" ? REPORTED_UNTESTED : untestedText();
    return x.own !== undefined && g.state === "below" ? OWN().BELOW : SIG_REASONS[g.state];
  }

  function pairs(rows) {
    const box = el("dl", "mv-kvs");
    for (const [k, v, why, id] of rows.filter(Boolean)) {
      const r = el("div", "kv"), dash = String(v).startsWith(DASH);
      if (id) r.dataset.k = id;
      r.append(el("dt", "", k), el("dd", dash ? "is-none" : "", v));
      if (why) r.title = why;
      box.append(r);
    }
    return box;
  }

  function cardHead(x) {
    const head = $("mvCardH"), h2 = $("mvCardT"), bits = [];
    if (head.dataset.t === x.t && head.dataset.st === tagText(x) + x.event) return;
    head.dataset.t = x.t;
    head.dataset.st = tagText(x) + x.event;
    h2.textContent = x.t;
    if (UI.asset && typeof UI.asset.mark === "function") bits.push(UI.asset.mark(x.t, { size: 20 }));
    const co = el("span", "lx-meta mv-co", ""), sec = el("span", "lx-meta mv-cs", x.sector || NO_SECTOR);
    bits.push(h2, co, sec);
    if (UI.asset && typeof UI.asset.name === "function") {
      const put = () => { const n = UI.asset.name(x.t); if (n && head.dataset.t === x.t) { co.textContent = n; co.title = n; } };
      put();
      UI.asset.load().then(put).catch(() => {});
    }
    if (x.event) { const tag = el("span", "mv-st ev", tagText(x)); tag.title = eventNote(x); bits.push(tag); }
    const side = el("span", "mv-go"), open = el("a", "ui-more mv-open", "Open");
    if (document.getElementById("fxFlowlab")) { const f = el("a", "ui-more", "Flow Lab"); f.href = "/flows/flowlab/#view=screen&t=" + encodeURIComponent(String(x.t).toUpperCase().replace(/[^A-Z0-9.\-]/g, "")); side.append(f); }
    open.href = tickerHref(x.t);
    open.title = "Open " + x.t;
    side.append(open);
    bits.push(side);
    head.replaceChildren(...bits);
  }

  const REPORTED = Object.freeze(["reaction", "after", "unstated"]);
  function storyOf(x, e) {
    const judge = e && e.judge;
    if (!judge || !UI.defer || !document.querySelector('i[data-defer="story"]')) return null;
    const T = window.FlowsUI.story;
    if (T) return T.beside(judge, { session: S.live ? S.live.session : S.day, past: Math.abs(x.m) > 1, report: REPORTED.includes(x.state), href: e.state === "ok" || e.page ? tickerHref(x.t) + "#m-news" : null });
    UI.defer("story").then(() => window.FlowsUI.story && window.FlowsUI.story.styled).then(() => { if (!window.FlowsUI.story || S.sel !== x.t) return; delete $("mvDetail").dataset.key; renderSel(); });
    return null;
  }

  function renderSel() {
    const box = $("mvDetail"), M = S.model, x = M && S.sel ? M.by.get(S.sel) : null;
    if (!x) { $("mvCardH").replaceChildren($("mvCardT")); $("mvCardT").textContent = "The name"; delete $("mvCardH").dataset.t; box.replaceChildren(el("p", "mv-empty", "Select a name to read its move.")); return; }
    const rr = rarityParts(x), iday = x.iv > 0 ? x.iv / SQRT_YEAR : null, e = cards.get(x.t), cf = e && e.state === "ok" ? e.cf : null, tone = toneOf(dirOf(x.m));
    const key = JSON.stringify([shown() === "own", x.own, x.t, x.chg, x.iv, x.sig, x.f2, x.f3, x.state, x.sg.state, x.sg.adj, x.sg.flag, e ? e.state : 0, S.live ? S.live.session : "", M.sg.m]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    cardHead(x);
    const lead = el("div", "mv-dl"), n = el("span", "mv-ds");
    n.append(L ? L.fig(pct(x.chg), { size: "l", tone: tone === "mut" ? null : tone }) : el("b", "", pct(x.chg)));
    const mine = x.own !== undefined, both = el("span", "mv-dn"), imp = el("span", "lx-pair"), typ = el("span", "lx-pair"), parts = mine ? ownBox(x) : partsBox(peerParts(M.rows, x.t));
    imp.append(el("b", "", (mine ? usual : signed)(x.m)), mine ? " usual days on its own" : " implied days");
    if (!mine) typ.append(el("b", "", x.z !== null ? signed(x.z) : DASH), x.z !== null ? " typical days" : " no typical day");
    both.append(...(mine ? [imp] : [imp, typ]));
    lead.append(n, both);
    if (parts) lead.append(parts);
    const chart = el("div", "mv-year lx-plot"), out = [lead, chart];
    chart.classList.toggle("is-none", Boolean(e && e.state !== "pending" && !(cf && cf.closes.length >= 2)));
    if (!e || e.state === "pending") chart.append(el("p", "mv-wait", "Reading the year."));
    else if (e.state === "failed") { const p = el("p", "mv-wait", e.reason + " "), b = link("Retry", null, () => { cards.delete(x.t); loadCard(x.t, true); renderSel(); }); b.id = "mvRetry"; p.append(b); chart.append(p); }
    else if (e.state === "absent") chart.append(el("p", "mv-wait", x.t + " has no Flows card, so no closes or context are shown."));
    else if (cf.closes.length < 2) chart.append(el("p", "mv-wait", "The card holds fewer than two closes."));
    const told = storyOf(x, e);
    if (told) out.push(told);
    const none = !e || e.state === "pending" ? "reading" : e.state === "failed" ? "not read" : "no card";
    out.push(pairs([
      mine ? ["Usual day alone", x.m ? F.pct(Math.abs(x.own / x.m), 2) : DASH, "1.4826 times the median distance of its own part from its median, over the fitted year", "usual"] : null,
      ["Implied day", iday !== null ? pctText(iday) : DASH, "Prior-close 30-day IV over the square root of 252. " + CAPTION],
      mine ? null : ["Typical day", x.sig !== null ? pctText(x.sig) : dashWhy("none"), "1.4826 times the median distance of the year's daily moves from their median"],
      ["Agreement", cf ? (cf.conviction === null ? dashWhy("not ranked") : cf.conviction + " of 100") : dashWhy(none), "How far the score's families agree", "agr"],
      ["IV percentile", cf ? (cf.ivRank === null ? dashWhy("not published") : String(cf.ivRank)) : dashWhy(none), "Where the 30-day level stood in the past year"],
      ["Dealer γ book", cf ? cf.gammaBook || dashWhy("not published") : dashWhy(none), "On the feed's convention: dealers long calls, short puts", "book"],
      ["Latest flow", cf ? (cf.flowP === null ? dashWhy("not ranked") : F.money(cf.flowP, true)) : dashWhy(none), "Net option premium of the last ranked session"],
    ]));
    const words = el("div", "mv-words"), say = el("p", "", rr ? rr.text.charAt(0).toUpperCase() + rr.text.slice(1) + "." : rarityWhy(x)), sig = el("p", "", sigLine(x) + (x.sg.state === "tested" ? " p " + x.sg.p.toFixed(3) + ", adjusted " + x.sg.adj.toFixed(3) + "." : ""));
    say.dataset.k = "say";
    sig.dataset.k = "sig";
    words.append(say, sig);
    out.push(words);
    box.replaceChildren(...out);
    if (cf && cf.closes.length >= 2) yearPlot(chart, x, cf);
    fitCard();
  }

  function fitCard() {
    const box = $("mvDetail");
    if (NARROW.matches) return;
    for (const p of [...box.querySelectorAll(".mv-words p")].reverse()) {
      if (box.scrollHeight <= box.clientHeight + 1) return;
      p.hidden = true;
    }
  }

  function openCard() {
    const dlg = $("mvCardDlg");
    if (!dlg || dlg.open || !NARROW.matches) return;
    $("mvCardIn").append($("mvRail"));
    dlg.showModal();
    delete $("mvDetail").dataset.key;
    renderSel();
  }

  function select(t, o = {}) {
    S.sel = t;
    keep({ t });
    if (S.view === "scales") {
      const host = $("mvPlot");
      for (const n of host.querySelectorAll(".pt")) { if (n.dataset.t === t) n.setAttribute("data-sel", ""); else n.removeAttribute("data-sel"); }
      for (const n of host.querySelectorAll(".hit")) n.tabIndex = n.dataset.t === t ? 0 : -1;
      if (!host.querySelector(".hit[tabindex='0']")) { const f = host.querySelector(".hit"); if (f) f.tabIndex = 0; }
      paintLabels();
    }
    if (field) field.select(t);
    if (made.table) made.table.paint();
    renderSel();
    loadCard(t, o.now);
    if (o.open) openCard();
  }

  const go = (t) => { location.href = tickerHref(t); };

  function nearestTo(x, y, r) {
    let best = null, bd = r * r;
    for (const p of S.hit) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d <= bd) { bd = d; best = p; } }
    return best;
  }

  function neighbour(from, key) {
    const host = $("mvPlot");
    const cur = S.hit.find((p) => p.t === from);
    if (!cur) return null;
    const cand = [...host.querySelectorAll(".hit")].map((n) => S.hit.find((p) => p.t === n.dataset.t)).filter(Boolean);
    let best = null, bs = Infinity;
    for (const p of cand) {
      if (p.t === cur.t) continue;
      const dx = p.x - cur.x, dy = p.y - cur.y;
      const along = key === "ArrowRight" ? dx : key === "ArrowLeft" ? -dx : key === "ArrowDown" ? dy : -dy;
      const across = key === "ArrowRight" || key === "ArrowLeft" ? Math.abs(dy) : Math.abs(dx);
      if (along <= 0.5) continue;
      const sc = along + 2 * across;
      if (sc < bs) { bs = sc; best = p; }
    }
    return best;
  }

  function focusPoint(t) {
    const n = $("mvPlot").querySelector('.hit[data-t="' + CSS.escape(t) + '"]');
    if (n) { for (const o of $("mvPlot").querySelectorAll(".hit")) o.tabIndex = -1; n.tabIndex = 0; n.focus(); }
  }

  function setView(v) {
    const own = v === "own" || S.view === "own";
    S.view = v;
    keep({ view: v === "field" ? "" : v });
    if (v === "own") loadOwn(false); else clearTimeout(S.ownTimer);
    if (S.model && own) paint(); else if (S.model) { paintFilters(S.model); paintHero(S.model); }
  }

  function planOwn(wait) {
    clearTimeout(S.ownTimer);
    if (S.view !== "own" || document.hidden || !OWN()) return;
    const w = wait || OWN().due(S.own, Date.now(), Boolean(UI.freshness.market().open));
    if (w !== null) S.ownTimer = setTimeout(() => loadOwn(true), w);
  }

  function loadOwn(again) {
    if (S.own && !again) { planOwn(); return; }
    S.ownAsked = Date.now();
    UI.defer("own", { when: "now" }).then(() => get("/api/flows/relations?own=1")).then((b) => {
      if (!b) return;
      const why = OWN().lack(b);
      S.ownWhy = why;
      S.ownRetry = false;
      if (!why) S.own = b;
      if (!why && b.live) UI.freshness({ readAt: b.readAt, live: true, source: "changes" });
      if (S.view === "own") request();
      planOwn();
    }).catch(() => {
      if (!S.own) { S.ownWhy = "The split of every name could not be read."; S.ownRetry = true; }
      if (S.view === "own") request();
      planOwn(60000);
    });
  }

  function holding() { return S.frozen || S.listHeld; }

  function paint() {
    S.model = model();
    const M = S.model;
    if (S.view === "own" && !S.own && !S.ownAsked) loadOwn(false);
    if (shown() === "own" ? M.all.length && !M.by.has(S.sel) : !S.sel || !M.by.has(S.sel)) {
      const L = lists(M), top = L.now.find((x) => x.z !== null) || L.apart.find((x) => x.z !== null) || M.plotted[0] || L.now[0] || L.apart[0] || null;
      S.sel = top ? top.t : null;
    }
    S.dirty = false;
    paintHead(M);
    paintLead(M);
    paintFilters(M);
    paintHero(M);
    paintNames();
    renderSel();
    if (S.sel) loadCard(S.sel);
    $("mv").dataset.ready = "1";
  }

  function request() {
    if (holding()) { S.dirty = true; if (S.listHeld) { const f = $("mvNowNote").firstChild; if (f) f.textContent = "Order held while you read."; if (S.view === "sectors") $("mvSecNote").textContent = "Order held while you read."; } return; }
    paint();
  }

  function keep(o) {
    const q = new URLSearchParams(location.hash.slice(1));
    for (const k in o) { if (o[k]) q.set(k, o[k]); else q.delete(k); }
    const h = String(q);
    try { history.replaceState(null, "", location.pathname + location.search + (h ? "#" + h : "")); } catch (e) { return; }
  }

  function redraw() {
    if (!S.model) return;
    keep({ dir: S.dir, earn: S.earn ? "1" : "", sector: S.sector });
    paintFilters(S.model);
    paintHero(S.model);
    paintNames();
    renderSel();
    const cur = S.model.by.get(S.sel);
    if (cur && !match(cur)) {
      const L = lists(S.model), top = [...L.now, ...L.apart].find((x) => x.z !== null) || L.ok[0];
      if (top) { const pinned = /(^|&)t=/.test(location.hash.slice(1)); select(top.t); if (!pinned) keep({ t: "" }); }
    }
  }

  function openInfo() {
    $("mvInfoB").replaceChildren(...(OWN() ? [OWN().INFO.join(" ")] : []).concat([
      "Implied days, also written IV-days: the move divided by the implied day. The implied day is prior-close 30-day IV over the square root of 252. " + LINE,
      "The curve is the bell options would give if every move were one draw from its own implied day. Lights above it are more names than options priced. Names move together, so one day can sit far from the curve.",
      "Typical days: the move over the name's ordinary daily move. A typical day is the name's ordinary daily move over 252 sessions. It uses the median, so one wild day barely moves it.",
      X_LINE + " " + Y_LINE + " " + SIZE_LINE + " " + REF_LINE,
      "How often counts days in the last year beyond that many typical days. It is never a model probability.",
      "Names with earnings within " + sessionsText(S.hz) + ", or a report just made, are listed apart.",
      SIG_INFO_SENTENCES.join(" "),
      PARTS_SENTENCES.join(" "),
      "Sectors: each one's median move in implied days, and its names past two.",
    ]).map((t) => el("p", "", t)));
    $("mvInfoDlg").showModal();
    $("mvInfoX").focus();
  }

  function seg(host, label, items, start, on) {
    const b = UI.segmented(label, items, on, start);
    host.replaceChildren(b);
    return b;
  }

  document.addEventListener("visibilitychange", () => { if (S.view !== "own") return; if (document.hidden) { clearTimeout(S.ownTimer); return; } const w = OWN() ? OWN().due(S.own, Date.now(), Boolean(UI.freshness.market().open)) : null; if (w !== null && w <= 60000 && Date.now() - S.ownAsked > 60000) loadOwn(true); else planOwn(); });

  function wire() {
    S.seg = {
      view: seg($("mvView"), "Picture", [{ label: "Field" }, { label: "Two scales" }, { label: "On its own", title: "The move less its market and group parts" }, { label: "Sectors" }], 0, (i) => setView(VIEWS[i])),
      dir: seg($("mvDir"), "Direction", [{ label: "Both", title: "Up and down" }, { label: "▲", title: "Up only" }, { label: "▼", title: "Down only" }], 0, (i) => { S.dir = [null, "up", "down"][i]; redraw(); }),
      earn: seg($("mvEarn"), "Reports", [{ label: "No report", title: "Names with no report near" }, { label: "Report near", title: "Names with a report near, ranked apart" }], 0, (i) => { S.earn = i === 1; redraw(); }),
    };
    for (const b of $("mvDir").querySelectorAll("button")) b.setAttribute("aria-label", b.title);
    const plot = $("mvPlot");
    plot.addEventListener("click", (e) => {
      const p = nearestTo(e.clientX - plot.getBoundingClientRect().left, e.clientY - plot.getBoundingClientRect().top, coarse() ? 22 : 14);
      if (p) select(p.t, { now: true, open: true });
    });
    plot.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || NARROW.matches) return;
      const r = plot.getBoundingClientRect(), p = nearestTo(e.clientX - r.left, e.clientY - r.top, 14);
      if (S.over !== (p ? p.t : null)) { S.over = p ? p.t : null; readField(S.over); }
    });
    plot.addEventListener("pointerleave", () => { S.over = null; readField(null); });
    plot.addEventListener("keydown", (e) => {
      const b = e.target.closest(".hit");
      if (!b) return;
      if (e.key === "Enter") { e.preventDefault(); go(b.dataset.t); return; }
      if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key)) return;
      e.preventDefault();
      const n = neighbour(b.dataset.t, e.key);
      if (n) { select(n.t); focusPoint(n.t); }
    });
    $("mvSecMore").addEventListener("click", openSectors);
    $("mvSecX").addEventListener("click", () => $("mvSecDlg").close());
    $("mvSecG").addEventListener("click", (e) => { const b = e.target.closest(".mv-srow"); if (!b) return; $("mvSecDlg").close(); pickSector(b.dataset.sector); });
    $("mvSec").addEventListener("click", (e) => { const b = e.target.closest(".mv-srow"); if (b) pickSector(b.dataset.sector); });
    const walk = (host) => host.addEventListener("keydown", (e) => {
      const bs = [...host.querySelectorAll(".mv-srow:not(:disabled)")], i = bs.indexOf(e.target.closest(".mv-srow"));
      if (i < 0) return;
      const to = { ArrowDown: bs[i + 1], ArrowUp: bs[i - 1], Home: bs[0], End: bs[bs.length - 1] }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      if (to) { if (host.id === "mvSec") for (const b of bs) b.tabIndex = b === to ? 0 : -1; to.focus(); }
    });
    walk($("mvSec"));
    walk($("mvSecG"));
    $("mvInfoBtn").addEventListener("click", openInfo);
    $("mvInfoX").addEventListener("click", () => $("mvInfoDlg").close());
    $("mvCardX").addEventListener("click", () => $("mvCardDlg").close());
    $("mvCardDlg").addEventListener("close", () => { $("mv").append($("mvRail")); delete $("mvDetail").dataset.key; renderSel(); });
    for (const d of document.querySelectorAll(".mv-dlg")) d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    $("mvSector").addEventListener("change", (e) => { S.sector = e.target.value; redraw(); });
    $("mvClear").addEventListener("click", () => { S.dir = null; S.earn = false; S.sector = ""; const s = $("mvSector"); s.dataset.sig = ""; redraw(); });
    $("mvFreeze").addEventListener("click", () => {
      S.frozen = !S.frozen;
      S.frozenAt = S.frozen ? Date.now() : null;
      if (!S.frozen && S.dirty) paint(); else { paintHead(S.model); paintFilters(S.model); }
    });
    const lp = $("mvNow");
    const syncHold = (v) => { S.listHeld = v; if (!v && S.dirty && !S.frozen) paint(); };
    for (const host of [lp, $("mvSec")]) {
      host.addEventListener("pointerenter", () => syncHold(true));
      host.addEventListener("pointerleave", () => syncHold(host.matches(":focus-within")));
      host.addEventListener("focusin", () => syncHold(true));
      host.addEventListener("focusout", () => setTimeout(() => syncHold(host.matches(":hover, :focus-within")), 0));
    }
    let rz = 0;
    const again = () => { clearTimeout(rz); rz = setTimeout(() => { if (!S.model) return; if (S.view === "scales") drawPlot(); else if (S.view === "sectors") paintSectors(); paintNames(); delete $("mvDetail").dataset.key; renderSel(); }, 60); };
    const ro = new ResizeObserver(again);
    for (const id of ["mv", "mvPlot", "mvSec", "mvRail"]) ro.observe($(id));
    NARROW.addEventListener("change", () => { if (!NARROW.matches && $("mvCardDlg").open) $("mvCardDlg").close(); again(); });
  }

  function fail(kind, text, retry) {
    statusEl.textContent = text;
    statusEl.dataset.empty = kind;
    const box = $("mvNote");
    $("mv").dataset.empty = kind;
    box.hidden = false;
    box.replaceChildren(text + " ");
    box.dataset.empty = kind;
    if (retry) box.append(link("Retry", null, () => { box.hidden = true; delete $("mv").dataset.empty; read(); }));
    $("mv").dataset.ready = "1";
  }

  function read() {
    get("/api/flows/universe?cols=t,sec,chg,iv30p,sig,f2,f3,ed,rd,mcap").then((u) => {
      if (!u) return;
      const got = uniRows(u);
      if (!got) return fail("pending", "The universe is not published yet, so there is nothing to draw.");
      S.rows = got.rows;
      S.hz = got.hz;
      S.ahead = got.ahead;
      S.rdOn = got.rdOn;
      W = F.horizon(got.hz);
      S.known = new Map(got.rows.map((r) => [r.t, r]));
      S.held = Array.isArray(u.iv30pHeld) ? u.iv30pHeld.filter((t) => typeof t === "string").slice(0, 40) : [];
      S.day = u.sessionDate || null;
      S.generatedAt = typeof u.generatedAt === "string" ? u.generatedAt : null;
      UI.freshness({ sessionDate: u.sessionDate, generatedAt: u.generatedAt, updatedAt: u.__updatedAt, source: "universe" });
      const hq = new URLSearchParams(location.hash.slice(1)), hs = hq.get("sector"), ht = (hq.get("t") || "").toUpperCase();
      S.dir = ["up", "down"].includes(hq.get("dir")) ? hq.get("dir") : null;
      S.earn = hq.get("earn") === "1";
      S.view = VIEWS.includes(hq.get("view")) ? hq.get("view") : "field";
      S.sector = hs && S.rows.some((r) => (r.sector || "__none") === hs) ? hs : "";
      if (S.known.has(ht)) S.sel = ht;
      paint();
      const rt = UI.rt && UI.rt.connect({ topics: ["px"] });
      if (rt) {
        rt.on("px", () => {
          const l = liveRows();
          if (!l && !S.live) return;
          S.live = l;
          request();
        });
      }
    }).catch((error) => fail("unreadable", "The universe could not be loaded. (" + error.message + ")", true));
  }

  wire();
  read();
})();
