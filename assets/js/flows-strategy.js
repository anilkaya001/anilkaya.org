(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI) return;
  const Q = window.FlowsQuant || null;
  const { h, s, F, isNum, glyph, DASH, MINUS } = UI;
  const L = UI.lux || null, PS = UI.payoffScene || null;

  const $ = (id) => document.getElementById(id);
  const GRADE_WHY = {
    "risk.undefined": "A short option's loss is not capped, so grade stops at 2.",
    "edge.none": "No edge can be computed without a real-world figure.",
    "edge.small": "The real-world expected value is under twice the cost of trading.",
    "edge.sign-flips": "The edge changes sign between the models tried.",
    "model.none": "This name's card carries no model of its moves.",
    "card.stale": "The card is older than the session it describes, which caps the grade.",
    "liq.not-tight": "The spread is over 5% of the mid or open interest is under 500.",
    "liq.slippage": "Crossing the spread costs over a fifth of the debit or maximum profit.",
    "liq.spread": "A leg's spread is wider than the liquidity gate allows.",
    "liq.oi": "A leg's open interest is under the liquidity gate.",
    "liq.one-sided": "A leg has no two-sided quote, so it fails the liquidity gate.",
    "fit.flat": "One volatility was published for this expiry, not a curve.",
    "fit.in-spread": "Fewer fitted quotes than ideal sit inside their spread.",
    "fit.out-of-spread": "Many quotes sit outside the spread of the fitted curve.",
    "fit.repaired": "The curve was repaired to remove arbitrage, so the grade stops at 2.",
    "fit.one-sided": "Quotes lie on one side of the money only, so the fit is loose.",
    "fit.none": "No smile could be fitted to this expiry.",
    "event.smooth-slice": "A report falls inside this expiry and the smile does not separate its jump.",
    "event.few-moves": "Only three to five past report moves are on record to weigh the event.",
    "event.q-equals-p": "Fewer than three past report moves are on record to weigh the event.",
  };
  const gradeText = (c) => GRADE_WHY[c] || Q.codeText(c) || (/^fit\.withheld\./.test(c) ? "The smile fit failed its quality gate, so none is used." : /^fit\./.test(c) ? "The smile fit is sound but not clean enough for grade 3." : /^liq\./.test(c) ? "A leg fails the liquidity gate." : "No wording is written for this grade reason.");
  const T = (k, o) => { const n = document.querySelector('#sgCopy [data-k="' + k + '"]'); const t = n ? n.textContent.replace(/\s+/g, " ").trim() : ""; return o ? t.replace(/\{(\w+)\}/g, (m, x) => (x in o ? o[x] : m)) : t; };
  const entry = $("sgEntry"), input = $("sgTicker"), statusEl = $("sgStatus"), root = $("sgMain");
  if (!entry || !input || !root) return;
  if (!Q || !PS || !L) { $("sgSay").textContent = "A part of this page did not load."; $("sgNote").textContent = "Reload it to try again."; $("sgNote").hidden = false; return; }

  const LOT = 100;
  const sg = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "");
  const usd = F.unit.of("money");
  const gusd = (v) => (isNum(v) === null ? DASH : Math.abs(v) < 10 ? usd(v, true) : sg(v) + "$" + Math.round(Math.abs(v)).toLocaleString("en-US"));
  const whole = (v) => (isNum(v) === null ? DASH : PS.whole(v));
  const kf = (K) => (isNum(K) === null ? DASH : String(+(+K).toFixed(2)));
  const pct = F.unit.of("pct");
  const days = (a, b) => {
    const x = Date.parse(String(a).slice(0, 10) + "T00:00:00Z"), y = Date.parse(String(b).slice(0, 10) + "T00:00:00Z");
    return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 864e5) : null;
  };

  const NAMES = { "long-butterfly": "Butterfly", "broken-wing-butterfly": "Broken wing", "long-calendar": "Calendar", custom: "Custom" };
  for (const f of Q.STRUCTURES) if (f.id !== "no-position" && !NAMES[f.id]) NAMES[f.id] = f.id[0].toUpperCase() + f.id.slice(1).replace(/-/g, " ");
  const P_ = (t, K, side, qty = 1) => ({ type: t, K, side, qty });
  const CANON = {
    "long-call": [P_("C", 0.5, 1)], "long-put": [P_("P", 0.5, 1)], "short-put": [P_("P", 0.5, -1)],
    "covered-call": [P_("S", 0, 1), P_("C", 0.6, -1)], "call-debit-spread": [P_("C", 0.42, 1), P_("C", 0.58, -1)],
    "put-debit-spread": [P_("P", 0.58, 1), P_("P", 0.42, -1)], "put-credit-spread": [P_("P", 0.5, -1), P_("P", 0.38, 1)],
    "call-credit-spread": [P_("C", 0.5, -1), P_("C", 0.62, 1)], "long-straddle": [P_("C", 0.5, 1), P_("P", 0.5, 1)],
    "long-strangle": [P_("C", 0.6, 1), P_("P", 0.4, 1)], "short-strangle": [P_("C", 0.62, -1), P_("P", 0.38, -1)],
    "iron-condor": [P_("P", 0.28, 1), P_("P", 0.4, -1), P_("C", 0.6, -1), P_("C", 0.72, 1)],
    "iron-fly": [P_("P", 0.35, 1), P_("P", 0.5, -1), P_("C", 0.5, -1), P_("C", 0.65, 1)],
    "long-butterfly": [P_("C", 0.38, 1), P_("C", 0.5, -1, 2), P_("C", 0.62, 1)],
    "broken-wing-butterfly": [P_("P", 0.62, 1), P_("P", 0.5, -1, 2), P_("P", 0.3, 1)],
    "risk-reversal": [P_("C", 0.6, 1), P_("P", 0.4, -1)], collar: [P_("S", 0, 1), P_("P", 0.42, 1), P_("C", 0.58, -1)],
    "put-ratio": [P_("P", 0.56, 1), P_("P", 0.44, -1, 2)], "call-ratio": [P_("C", 0.44, 1), P_("C", 0.56, -1, 2)],
    "jade-lizard": [P_("P", 0.42, -1), P_("C", 0.58, -1), P_("C", 0.68, 1)],
  };
  const TENT = (c, a, b) => { const o = []; for (let i = 0; i <= 24; i++) { const x = i / 24; o.push([x, a + (b - a) * Math.exp(-(((x - c) / 0.16) ** 2))]); } return o; };
  const MULTI = new Set(["long-calendar", "diagonal"]);

  function sketch(id) {
    if (id === "long-calendar") return TENT(0.5, -0.5, 0.85);
    if (id === "diagonal") return TENT(0.56, -0.45, 0.8);
    const legs = CANON[id];
    if (!legs) return null;
    const val = (x) => legs.reduce((a, l) => a + l.side * l.qty * (l.type === "S" ? x : l.type === "C" ? Math.max(0, x - l.K) : Math.max(0, l.K - x)), 0);
    let cost = 0;
    for (let i = 0; i <= 60; i++) cost += val(0.2 + 0.6 * i / 60) / 61;
    const xs = [0, 1, ...legs.filter((l) => l.type !== "S").map((l) => l.K)].sort((a, b) => a - b);
    const pts = xs.map((x) => [x, val(x) - cost]);
    const m = Math.max(...pts.map((p) => Math.abs(p[1]))) || 1;
    return pts.map(([x, v]) => [x, v / m * 0.9]);
  }

  const FAMS = Q.STRUCTURES.filter((f) => f.id !== "no-position" && NAMES[f.id]);
  const FAM = Object.fromEntries(FAMS.map((f) => [f.id, f]));

  const st = {
    mode: "ideas", t: "", ctx: null, ctxAt: 0, ctxAge: null, ctxErr: null, loading: 0,
    books: new Map(), bookErr: new Map(), pending: new Set(),
    family: null, custom: false, userFamily: false, expiry: "", back: "", legs: [], urlLegs: null,
    basis: "fill", vol: 1, dir: 0, setup: null, setupKey: "", res: null, mf: null, why: null, domain: null, drag: null, seq: 0, expNote: null, fell: null,
  };
  const BASES = ["mid", "fill", "natural"];

  const rootOf = () => st.t.replace(/[^A-Z0-9]/g, "");
  const symOf = (l) => (l.type === "S" ? st.t : rootOf() + l.expiry.slice(2).replace(/-/g, "") + l.type + String(Math.round(l.K * 1000)).padStart(8, "0"));
  const SYM_RE = /^([A-Z0-9]+)(\d{2})(\d{2})(\d{2})([PC])(\d{8})$/;
  function parseLeg(raw) {
    const at = raw.lastIndexOf("@");
    if (at <= 0) return null;
    const sym = raw.slice(0, at).toUpperCase();
    const q = Math.round(Number(raw.slice(at + 1)));
    if (!Number.isFinite(q) || q === 0) return null;
    const qty = Math.min(999, Math.abs(q)), side = q > 0 ? 1 : -1;
    if (sym === st.t) return { type: "S", K: null, side, qty, expiry: null };
    const m = SYM_RE.exec(sym);
    if (!m || m[1] !== rootOf()) return null;
    const K = Number(m[6]) / 1000;
    if (!(K > 0)) return null;
    return { type: m[5], K, side, qty, expiry: "20" + m[2] + "-" + m[3] + "-" + m[4] };
  }

  function readURL() {
    const q = new URLSearchParams(location.search);
    const t = String(q.get("t") || "").trim().toUpperCase();
    if (/^[A-Z][A-Z0-9.-]{0,9}$/.test(t)) { st.t = t; st.mode = "build"; }
    const fam = q.get("s");
    if (fam === "custom") { st.custom = true; st.userFamily = true; }
    else if (fam && FAM[fam]) { st.family = fam; st.userFamily = true; }
    const e = q.get("expiry");
    if (e && /^\d{4}-\d{2}-\d{2}$/.test(e)) st.expiry = e;
    if (e) st.askedExp = e.slice(0, 10);
    const b = q.get("basis");
    if (BASES.includes(b)) st.basis = b;
    const legs = String(q.get("legs") || "").split(",").filter(Boolean).map(parseLeg).filter(Boolean);
    if (legs.length) {
      st.urlLegs = legs;
      if (!st.family) st.custom = true;
      const first = legs.find((l) => l.expiry);
      if (first && !st.expiry) st.expiry = first.expiry;
    }
  }

  function writeURL() {
    if (st.mode === "ideas") {
      const next = location.pathname + (night.pinned && night.sel ? "#idea=" + encodeURIComponent(night.sel) : "");
      if (next !== location.pathname + location.search + location.hash) history.replaceState(null, "", next);
      return;
    }
    const q = new URLSearchParams();
    if (st.t) q.set("t", st.t);
    if (st.custom) q.set("s", "custom");
    else if (st.family && (st.userFamily || st.moved)) q.set("s", st.family);
    if (st.expiry) q.set("expiry", st.expiry);
    if (st.basis !== "fill") q.set("basis", st.basis);
    if (st.legs.length && (st.custom || st.moved)) q.set("legs", st.legs.map((l) => symOf(l) + "@" + (l.side < 0 ? "-" : "") + l.qty).join(","));
    const next = location.pathname + (q.toString() ? "?" + q.toString() : "");
    if (next !== location.pathname + location.search + location.hash) history.replaceState(null, "", next);
  }

  function messageFor(status, code) {
    if (code === "chain_unconfigured") return "live lookup is not configured on this deployment";
    if (code === "invalid_ticker") return "that is not a symbol this route accepts";
    if (code === "invalid_expiry") return "that is not a date this route accepts";
    if (code === "rate_limited") return "too many market data reads in the last minute; try again shortly";
    if (code === "chain_rate_limited" || status === 429) return "the feed is rate limiting";
    if (code === "chain_no_spot") return "the feed returned no usable price for that symbol";
    if (code === "chain_empty") return "the feed lists no options for that symbol";
    if (status >= 500) return "the feed did not answer";
    return "the request failed (" + status + ")";
  }

  async function read(params) {
    let res;
    try {
      res = await fetch("/api/flows/strategy?" + params.toString(), { credentials: "same-origin", deadlineMs: 45000, headers: { Accept: "application/json" } });
    } catch { return { error: "the request did not reach the server" }; }
    if (res.status === 401) { location.replace("/flows/"); return { gone: true }; }
    const age = isNum(res.headers.get("X-Chain-Age"));
    const body = await res.json().catch(() => null);
    if (!res.ok) return { error: messageFor(res.status, body && body.error && body.error.code) };
    if (!body || typeof body !== "object") return { error: "the response could not be read" };
    return { body, age, at: Date.now() };
  }

  async function loadContext(refresh) {
    if (!st.t) return;
    const seq = ++st.seq;
    st.loading++;
    st.ctxErr = null;
    paint();
    const p = new URLSearchParams({ t: st.t });
    if (refresh) p.set("refresh", "1");
    const out = await read(p);
    st.loading--;
    if (out.gone || seq !== st.seq) return;
    if (out.error) { st.ctxErr = out.error; st.ctx = null; }
    else {
      st.ctx = out.body;
      st.ctxAge = out.age;
      st.ctxAt = out.at;
      st.books.clear(); st.bookErr.clear(); st.pending.clear();
      const live = out.body.spotSource === "stock-state";
      UI.freshness({ sessionDate: out.body.asOf, generatedAt: out.body.generatedAt, source: "strategy" });
      if (live && out.age !== null) UI.freshness({ readAt: new Date(Date.now() - out.age * 1000).toISOString(), live: true });
      const list = expiries();
      if (!list.some((e) => e.expiry === st.expiry)) {
        const asked = st.expiry || st.askedExp;
        st.expiry = pickExpiry(st.family);
        st.expNote = asked && st.expiry ? asked + " is not listed. Showing " + F.day(st.expiry) + "." : null;
        if (st.expNote) UI.announce(st.expNote);
      }
      if (st.family && MULTI.has(st.family)) st.back = backFor(st.family, st.expiry);
    }
    const down = failure();
    paint();
    if (!down) ensureBooks();
  }

  function expiries() {
    const c = st.ctx;
    if (!c || !Array.isArray(c.expiries)) return [];
    return c.expiries.filter((e) => e && typeof e.expiry === "string").map((e) => ({ ...e, dte: days(c.asOf, e.expiry) })).filter((e) => e.dte === null || e.dte >= 0);
  }

  function pickExpiry(family) {
    const list = expiries();
    if (!list.length) return "";
    const w = family && FAM[family] && FAM[family].window ? FAM[family].window : { min: 21, max: 45, target: 35 };
    const inWin = list.filter((e) => e.dte !== null && e.dte >= w.min && e.dte <= w.max && (!FAM[family] || !FAM[family].minDte || e.dte >= FAM[family].minDte));
    const pool = inWin.length ? inWin : list;
    return pool.slice().sort((a, b) => Math.abs((a.dte ?? 999) - w.target) - Math.abs((b.dte ?? 999) - w.target) || (a.expiry < b.expiry ? -1 : 1))[0].expiry;
  }

  function backFor(family, front) {
    const fam = FAM[family];
    const list = expiries();
    const f = list.find((e) => e.expiry === front);
    if (!fam || !f || f.dte === null) return "";
    const ok = list.filter((e) => e.expiry > front && e.dte !== null && (fam.back ? e.dte - f.dte >= fam.back.min && e.dte - f.dte <= fam.back.max : e.dte >= fam.backAbs.min && e.dte <= fam.backAbs.max));
    return ok.length ? ok[0].expiry : "";
  }

  function needed() {
    const set = new Set();
    if (st.expiry) set.add(st.expiry);
    if (!st.custom && st.family && MULTI.has(st.family) && st.back) set.add(st.back);
    for (const l of st.custom ? (st.urlLegs || st.legs) : st.legs) if (l.expiry) set.add(l.expiry);
    return [...set].sort();
  }

  function ensureBooks(refresh) {
    for (const e of needed()) loadBook(e, refresh);
    rebuild();
  }

  async function loadBook(expiry, refresh) {
    if (!st.t || !expiry) return;
    if ((st.books.has(expiry) && !refresh) || st.pending.has(expiry)) return;
    const t = st.t;
    st.pending.add(expiry);
    st.bookErr.delete(expiry);
    st.loading++;
    paint();
    const p = new URLSearchParams({ t, expiry, engine: "1" });
    if (refresh) p.set("refresh", "1");
    const out = await read(p);
    st.loading--;
    st.pending.delete(expiry);
    if (out.gone || t !== st.t) return;
    if (out.error) st.bookErr.set(expiry, out.error);
    else st.books.set(expiry, out.body);
    rebuild();
  }

  function engineOf(book) {
    const e = book && book.engine;
    return e && e.status === "ok" && Array.isArray(e.fits) && e.fits.length ? e : null;
  }

  function rebuild() {
    const need = needed();
    const ready = need.length && need.every((e) => st.books.has(e));
    const key = need.join("|") + "|" + need.map((e) => (st.books.get(e) || {}).generatedAt || "").join("|");
    if (ready && key !== st.setupKey) {
      st.setupKey = key;
      const front = st.books.get(need[0]);
      const eng = engineOf(front);
      if (eng) {
        const books = need.map((e) => {
          const b = st.books.get(e), en = engineOf(b);
          return en ? { fit: en.fits[0], rows: Q.bookRows(b.calls, b.puts, st.t) } : null;
        }).filter(Boolean);
        try {
          st.setup = Q.labSetup({ asOfMs: eng.asOfMs, spot: eng.spot, facts: eng.facts, state: eng.state, pLaw: eng.pLaw, levels: eng.levels, event: eng.event, stale: eng.stale, books });
        } catch { st.setup = null; }
      } else st.setup = null;
      st.domain = null;
      if (!st.family && !st.custom) {
        const pick = eng && (eng.ideas && eng.ideas[0] || eng.noTrade && eng.noTrade.closest);
        const s0 = pick && eng.structures.find((x) => x.id === pick);
        st.family = s0 && FAM[s0.family] ? s0.family : "put-credit-spread";
        st.engineFamily = true;
        if (s0 && FAM[s0.family] && !st.urlLegs) {
          st.legs = s0.legs.map((l) => ({ type: l.type, K: l.type === "S" ? null : l.k, side: l.side, qty: l.qty, expiry: l.type === "S" ? null : l.expiry }));
          st.moved = false;
        }
      }
      if (st.custom && st.urlLegs) { st.legs = st.urlLegs.map((l) => ({ ...l })); st.urlLegs = null; }
      else if (st.custom && st.snapLegs && st.setup) {
        st.legs = st.legs.map((l) => (l.type === "S" ? l : { ...l, K: snapTo({ ...l }, l.K) }));
      }
      else if (st.urlLegs && st.family) { st.legs = st.urlLegs.map((l) => ({ ...l })); st.urlLegs = null; st.moved = true; }
      else if (!st.custom && (!st.legs.length || st.rebuildLegs)) buildLegs();
      st.rebuildLegs = false;
      st.snapLegs = false;
      st.domain = null;
      price();
    }
    paint();
  }

  function buildLegs() {
    st.legs = [];
    st.moved = false;
    if (!st.setup || !st.family) return;
    const variants = Q.DELTA_TARGETS[st.family] || [{}];
    const out = Q.structureLegs(st.setup, st.family, variants[0], st.expiry, MULTI.has(st.family) ? st.back : undefined);
    if (!out || !out.legs) { st.why = { state: "unavailable", keep: true, reason: T("no-legs", { d: F.day(st.expiry), s: NAMES[st.family].toLowerCase() }) }; return; }
    st.legs = out.legs.map((l) => ({ type: l.type, K: l.type === "S" ? null : l.K, side: l.side, qty: l.qty, expiry: l.type === "S" ? null : l.expiry || st.expiry }));
    st.snapped = out.snapped || [];
  }

  function rowOf(l) {
    if (l.type === "S") return null;
    const b = st.books.get(l.expiry);
    const rows = b ? (l.type === "C" ? b.calls : b.puts) : null;
    return rows ? rows.find((r) => Math.abs(r.k - l.K) < 1e-9) || null : null;
  }

  const spot = () => {
    const e = engineOf(st.books.get(st.expiry));
    return e ? e.spot : st.ctx ? isNum(st.ctx.spot) : null;
  };

  function riskOf(legs) {
    const q = (t) => legs.filter((l) => l.type === t).reduce((a, l) => a + l.side * l.qty, 0);
    const stock = q("S");
    if (Math.max(0, -(q("C") + stock)) > 0 || Math.max(0, -q("P")) > 0) return "undefined";
    return stock ? "stock" : "defined";
  }

  function legName(l) {
    if (l.type === "S") return (l.side > 0 ? "Long " : "Short ") + l.qty * LOT + " shares";
    return (l.side > 0 ? "Long " : "Short ") + l.qty + " " + F.day(l.expiry) + " " + kf(l.K) + " " + (l.type === "C" ? "call" : "put");
  }

  function modelFree() {
    const S = spot();
    let cost = 0;
    const bad = [];
    for (const l of st.legs) {
      if (l.type === "S") { if (S === null) bad.push({ l, why: "spot" }); else cost += l.side * l.qty * S; continue; }
      const r = rowOf(l);
      if (!r) { bad.push({ l, why: st.bookErr.has(l.expiry) ? "unreadable" : st.books.has(l.expiry) ? "gone" : "pending" }); continue; }
      const bid = isNum(r.bid), ask = isNum(r.ask);
      const nat = l.side > 0 ? ask : bid;
      const mid = bid !== null && ask !== null ? (bid + ask) / 2 : null;
      const px = st.basis === "natural" ? nat : st.basis === "mid" ? mid : mid !== null && nat !== null ? mid + 0.25 * (nat - mid) : null;
      if (px === null) { bad.push({ l, why: "quote" }); continue; }
      cost += l.side * l.qty * px;
    }
    if (bad.length || !st.legs.length) return { bad };
    const multi = new Set(st.legs.filter((l) => l.expiry).map((l) => l.expiry)).size > 1;
    if (multi) return { bad, cost, multi };
    const norm = st.legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty }));
    return { bad, cost, prof: Q.expiryProfile(norm, cost), norm };
  }

  function price() {
    st.res = null;
    st.why = st.why && st.why.keep ? st.why : null;
    st.mf = st.legs.length ? modelFree() : null;
    if (!st.legs.length || !st.setup) return;
    const front = st.legs.filter((l) => l.expiry).map((l) => l.expiry).sort()[0] || st.expiry;
    const fam = st.custom ? { id: "custom", risk: riskOf(st.legs), dir: "neutral" } : null;
    const cand = {
      family: st.custom ? "custom" : st.family, fam, expiry: front,
      legs: st.legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty, expiry: l.expiry || front })),
      dir: st.custom ? "neutral" : Q.familyDirection(FAM[st.family], st.setup.state),
      basis: st.basis === "fill" ? undefined : st.basis,
    };
    try { st.res = Q.priceStructure(st.setup, cand, { detail: true, curves: true }); } catch { st.res = null; }
    if (!st.res && st.mf && !st.mf.bad.length) {
      st.why = st.family === "jade-lizard" && !st.custom
        ? { state: "withheld", reason: T("why-jade") }
        : { state: "withheld", reason: T("why-quote") };
    }
  }

  const night = { state: "wait", body: null, error: "", sel: null, pinned: false, cards: new Map(), hover: 0 };
  const COARSE = window.matchMedia("(pointer: coarse)"), NARROW = window.matchMedia("(max-width: 899px)");
  const TB = UI.luxTable || null;
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const cents = (v) => F.px(v, 2);
  const cash = (v) => "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
  const lotMoney = (v) => (Math.abs(v) >= 1e5 ? F.money(Math.abs(v)) : Math.abs(v) < 10 ? "$" + F.px(Math.abs(v), 2) : cash(v));
  const chance = (v) => (isNum(v) === null ? null : v >= 0.9995 ? ">99.9%" : v > 0 && v < 0.0005 ? "<0.1%" : pct(v, 0));
  const lower = (id) => (NAMES[id] || "position").toLowerCase();
  const toneOf = (v) => (isNum(v) === null ? null : v > 0 ? "up" : v < 0 ? "down" : null);
  const symText = (l) => (l.type === "S" ? "shares" : kf(l.K) + " " + (l.type === "C" ? "call" : "put"));
  const flagText = (l) => sg(l.side) + (l.qty > 1 ? l.qty + " " : "") + kf(l.K) + " " + (l.type === "C" ? "call" : "put");

  function status(text, kind) {
    if (statusEl.textContent !== text) statusEl.textContent = text;
    if (kind) statusEl.dataset.empty = kind; else delete statusEl.dataset.empty;
  }
  const words = (node, ...parts) => node.replaceChildren(...parts.filter((p) => p !== null && p !== undefined && p !== ""));
  const strong = (text, tone) => h("b", { "data-tone": tone || null }, text);
  const act = (text, onclick, o = {}) => h("button", { type: "button", class: "ui-more", onclick, ...o }, text);

  const quantile = (cdf, p, lo, hi) => { let a = lo, b = hi; for (let i = 0; i < 48; i++) { const m = Math.sqrt(a * b); if (cdf(m) < p) a = m; else b = m; } return Math.sqrt(a * b); };
  const bell = (cdf, lo, hi, n) => {
    const out = [], r = (hi / lo) ** (1 / n);
    let x0 = lo, c0 = cdf(lo);
    for (let i = 0; i < n; i++) { const x1 = i === n - 1 ? hi : x0 * r, c1 = cdf(x1); out.push([(x0 + x1) / 2, Math.max(0, c1 - c0) / (x1 - x0)]); x0 = x1; c0 = c1; }
    return out;
  };

  function lawsAt(setup, expiry) {
    const front = setup && setup.expiries.get(expiry);
    if (!front) return null;
    const S = setup.S, law = setup.ctx.lawsOf(front, S).main, q = (x) => Q.riskNeutralCdf(front.slice, x), p = law ? (x) => Q.lawIntervalsProb(law, [[0, x]]) : null;
    const at = (cdf, a) => quantile(cdf, a, S / 60, S * 60), all = p ? [q, p] : [q];
    return { q, p, lo: at(q, 0.005), hi: at(q, 0.995), far: [Math.min(...all.map((f) => at(f, 0.0002))), Math.max(...all.map((f) => at(f, 0.9998)))] };
  }

  function picture(P, held) {
    const { setup, res, legs, expiry, S } = P, laws = lawsAt(setup, expiry), ks = legs.filter((l) => l.type !== "S").map((l) => l.K), must = ks.concat(S === null ? [] : [S], P.be || []);
    let lo = laws ? laws.lo : Math.min(...must) * 0.8, hi = laws ? laws.hi : Math.max(...must) * 1.2;
    if (held) [lo, hi] = held;
    else {
      const pad = (hi - lo) * 0.03;
      for (const v of must) { lo = Math.min(lo, v - pad); hi = Math.max(hi, v + pad); }
      lo = Math.max(lo, S === null ? 0 : S * 0.02);
    }
    const c = res && res.curves, norm = legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty })), many = new Set(legs.filter((l) => l.expiry).map((l) => l.expiry)).size > 1;
    let exp = null;
    if (!many && P.cost !== null) exp = [...new Set([lo, hi, ...ks, ...(P.be || [])])].filter((x) => x >= lo && x <= hi).sort((a, b) => a - b).map((x) => [x, Q.payoffValue(norm, x) * LOT - P.cost]);
    else if (c) exp = c.x.map((x, i) => [x, c.expiry[i]]);
    if (!exp || exp.length < 2) return null;
    const past = laws ? [Math.min(lo, laws.far[0]), Math.max(hi, laws.far[1])] : null, w = isNum(P.popP) === null ? P.popQ : P.popP, win = isNum(w) === null ? null : Math.round(w * 100), other = isNum(P.popP) === null || isNum(P.popQ) === null ? "" : NARROW.matches ? ", options " + chance(P.popQ) : "; options say " + chance(P.popQ);
    return {
      odds: win === null ? null : { win: chance(w), lose: win === 0 || win === 100 ? chance(1 - w) : 100 - win + "%", winSaid: "in profit" + other, loseSaid: "at a loss, " + (isNum(P.popP) === null ? "market" : "model") + "-implied" },
      lo, hi, exp, now: c ? c.x.map((x, i) => [x, c.t0[i]]) : null, q: laws ? bell(laws.q, past[0], past[1], 240) : null, p: laws && laws.p ? bell(laws.p, past[0], past[1], 240) : null,
      spot: S, be: (P.be || []).filter((b) => b >= lo && b <= hi), legs: legs.filter((l) => l.type !== "S").map((l) => ({ K: l.K, text: flagText(l) })),
      mp: P.maxP, ml: P.maxL, pu: P.pu, lu: P.lu, edit: st.mode === "build",
    };
  }

  function setupOf(card, lead) {
    const e = card.engine, names = new Set(lead.legs.map((l) => l.expiry).filter(Boolean)), rows = (x) => lead.legs.filter((l) => l.expiry === x && l.type !== "S").map((l) => ({ K: l.k, type: l.type, bid: l.bid, ask: l.ask, oi: l.oi, volume: l.vol }));
    const books = e.expiries.filter((x) => names.has(x.expiry)).map((x) => ({ fit: { ...x, slice: Q.sliceFromSummary(x) }, rows: rows(x.expiry) }));
    return Q.labSetup({ asOfMs: Date.parse(e.asOf), spot: e.spot, facts: e.facts, state: e.state, pLaw: e.pLaw, levels: e.levels, event: e.event, stale: e.stale, books });
  }

  function ideaOf(row) {
    const kept = night.cards.get(row.t), card = kept && kept.card, legs = row.legs.map(([n, type, K, expiry, bid, ask, iv, delta]) => ({ type, K: type === "S" ? null : K, side: Math.sign(n), qty: Math.abs(n), expiry, bid, ask, iv, delta, oi: null }));
    const P = { kind: "idea", t: row.t, name: NAMES[row.id] || row.id, id: row.id, expiry: row.x, dte: row.dte, S: row.px, legs, cost: row.cost * LOT, maxP: row.mp, maxL: row.ml, pu: row.pu, lu: row.lu, be: row.be, popQ: row.q, popP: row.p, evP: row.ev, band: row.lo === null ? null : [row.lo, row.hi], score: row.score, grade: row.g, why: [], capital: isNum(row.cap) === null ? null : { value: row.cap }, setup: null, res: null, state: kept ? kept.state : "wait", basis: "fill" };
    if (!card) return P;
    if (kept.view === undefined) {
      kept.view = null;
      const e = card.engine, lead = e && Array.isArray(e.structures) && Array.isArray(e.ideas) ? e.structures.find((x) => x && x.id === e.ideas[0]) : null;
      if (lead) {
        try {
          const setup = setupOf(card, lead), res = Q.priceStructure(setup, { family: lead.family, expiry: lead.expiry, dir: lead.dir, legs: lead.legs.map((l) => ({ type: l.type, K: l.type === "S" ? null : l.k, side: l.side, qty: l.qty, expiry: l.expiry || lead.expiry })) }, { detail: true, curves: true });
          if (res && Math.abs(res.price.fill - lead.price.fill) < 0.02) kept.view = { setup, res, lead };
        } catch { kept.view = null; }
      }
    }
    const v = kept.view;
    if (!v) return { ...P, state: "none" };
    return { ...P, setup: v.setup, res: v.res, evQ: v.lead.ev.q, edge: v.lead.ev.edge, evNat: v.lead.ev.pNatural, greeks: v.lead.greeks, capital: v.lead.capital, grid: v.lead.grid, why: v.lead.gradeWhy || [], price: v.lead.price, tail: v.lead.tail, prob: v.lead.prob, legs: legs.map((l, i) => ({ ...l, oi: v.lead.legs[i] ? v.lead.legs[i].oi : null, model: v.lead.legs[i] ? v.lead.legs[i].model : null })) };
  }

  function builtOf() {
    const r = st.res, mf = st.mf && !st.mf.bad.length ? st.mf : null, prof = mf && mf.prof, S = spot(), lot = (v) => (v === null || v === undefined ? null : v * LOT);
    const price0 = r ? { mid: r.price.mid, natural: r.price.natural, fill: r.price.fill }[st.basis] : mf ? mf.cost : null;
    const front = st.legs.filter((l) => l.expiry).map((l) => l.expiry).sort()[0] || st.expiry, e = expiries().find((x) => x.expiry === front);
    const legs = st.legs.map((l, i) => { const q = r ? r.legs[i] : null, row = rowOf(l); return { ...l, bid: q ? q.bid : row ? isNum(row.bid) : null, ask: q ? q.ask : row ? isNum(row.ask) : null, iv: q ? q.iv : null, delta: q ? q.delta : null, oi: q ? q.oi : null, model: q ? q.model : null }; });
    return {
      kind: "build", t: st.t, id: st.custom ? "custom" : st.family, name: st.custom ? "Custom position" : NAMES[st.family] || "Position", expiry: front, dte: e ? e.dte : null, S, legs, cost: isNum(price0) === null ? null : price0 * LOT, basis: st.basis,
      maxP: r ? r.maxProfit : prof ? lot(prof.maxProfit) : null, maxL: r ? r.maxLoss : prof ? lot(prof.maxLoss) : null, pu: r ? r.profitUnbounded : Boolean(prof && prof.profitUnbounded), lu: r ? r.lossUnbounded : Boolean(prof && prof.lossUnbounded), be: r ? r.breakevens : prof ? prof.breakevens : [],
      popQ: r ? r.prob.popQ : null, popP: r ? r.prob.popP : null, evP: r ? r.ev.p : null, evQ: r ? r.ev.q : null, edge: r ? r.ev.edge : null, evNat: r ? r.ev.pNatural : null, band: r && r.ev.pBand ? [Math.min(...r.ev.pBand), Math.max(...r.ev.pBand)] : null, score: r ? r.score : null, grade: r ? r.grade : null, why: r ? r.gradeWhy || [] : [],
      greeks: r ? r.greeks : null, capital: r ? r.capital : null, grid: r ? r.grid : null, price: r ? r.price : null, tail: r ? r.tail : null, prob: r ? r.prob : null, setup: st.setup, res: r, state: "ok",
    };
  }

  const el = { scene: null, table: null, tiles: "", seg: {} };
  let shown = null;

  function lead(P) {
    const say = $("sgSay"), facts = $("sgFacts");
    if (!P || P.cost === null) { facts.replaceChildren(); return; }
    const pays = P.cost < 0, who = [strong(P.t + " " + (P.kind === "idea" ? lower(P.id) : st.custom ? "position" : lower(P.id)))], ev = isNum(P.evP);
    if (ev !== null && P.band && P.band[1] - P.band[0] > 1) words(say, ...who, " averages ", strong(whole(ev), toneOf(ev)), " a lot, within ", strong(whole(P.band[0])), " to ", strong(whole(P.band[1])), ".");
    else if (ev !== null) words(say, ...who, " averages ", strong(whole(ev), toneOf(ev)), " a lot by " + F.day(P.expiry) + ".");
    else words(say, ...who, pays ? " pays " : " costs ", strong(cash(P.cost)), " a lot at " + (P.basis === "fill" ? "the fill" : P.basis === "mid" ? "the mid" : "the natural price") + ".");
    const few = NARROW.matches, rows = [
      [pays ? "Pays you" : "Costs", lotMoney(P.cost), null, "For one lot, at " + (P.basis === "fill" ? "the mid plus a quarter of the spread" : P.basis === "mid" ? "the mid of each leg" : "the ask on buys and the bid on sales")],
      [few ? "At most" : "Most it makes", P.pu ? "no cap" : P.maxP === null ? DASH : whole(P.maxP), P.pu ? "up" : toneOf(P.maxP), P.pu ? T("payoff-pu") : null],
      [few ? "At worst" : "Most it loses", P.lu ? "no floor" : P.maxL === null ? DASH : whole(P.maxL), P.lu ? "down" : toneOf(P.maxL), P.lu ? T("payoff-lu") : null],
      [few ? "Per $1 risked" : "Per dollar at risk", usd(P.score, true), toneOf(P.score), "The average divided by the capital it ties up"],
      ["Grade", isNum(P.grade) === null ? DASH : P.grade + " of 3", null, P.why.map(gradeText).join(" ")],
    ];
    facts.replaceChildren(...rows.map(([k, v, tone, why]) => h("div", { class: "sg-fact", title: why || null }, h("dt", null, k), h("dd", { "data-tone": tone || null }, v))));
  }

  const LEGEND = (P) => (P.dte === null || P.dte === undefined ? "" : P.dte + (P.dte === 1 ? " day; " : " days; ")) + (isNum(P.popP) === null ? "the curve, what options priced; dashed, its value today" : NARROW.matches ? "a light, one outcome in " + PS.COUNT.few + "; dashed, today" : "a light, one outcome in " + F.int(PS.COUNT.many) + "; the curve, what options priced; dashed, its value today");
  function reading(q) {
    const m = $("sgPayM"), text = q ? "at " + F.px(q.x) + " · by " + F.day(shown.expiry) + " " + whole(q.exp) + (q.now === null ? "" : " · today " + whole(q.now)) + (q.above === null ? "" : " · " + chance(q.above) + " end higher") : shown && shown.setup ? LEGEND(shown) : "";
    if (m.textContent !== text) m.textContent = text;
    m.classList.toggle("is-read", Boolean(q));
  }

  function hero(P, held) {
    const box = $("sgPayoff"), d = P ? picture(P, held) : null;
    $("sgPayT").textContent = P ? "Profit or loss by " + F.day(P.expiry) : "Payoff";
    if (!el.scene) el.scene = PS.scene(box, { read: reading, scale: (X, W) => { el.X = X; el.W = W; handles(); } });
    if (!d) { el.X = null; handles(); }
    el.scene.set(d);
    box.setAttribute("aria-label", d ? P.t + " " + lower(P.id) + " by " + F.day(P.expiry) + ": " + (P.pu ? "profit has no cap" : "at most " + whole(P.maxP)) + ", " + (P.lu ? "loss has no floor" : "at worst " + whole(P.maxL)) + (P.be.length ? ", breaks even at " + P.be.map(kf).join(" and ") : "") + ". Arrow keys read it price by price." : "No payoff to draw.");
    reading(null);
    return d;
  }

  const SPOTS = [0, 1, 2, 3, 4, 5, 6], SPOTS_FEW = [0, 1, 3, 5, 6], SD = ["2 sd down", "1 sd down", "half an sd down", "the last price", "half an sd up", "1 sd up", "2 sd up"];
  function heat(P) {
    const g = P.grid;
    if (!g || !Array.isArray(g.pnl)) return null;
    const cols = (NARROW.matches ? SPOTS_FEW : SPOTS).filter((i) => i < g.spot.length), vi = Math.min(g.vol.length - 1, st.vol), last = g.days.length - 1;
    const top = Math.max(1, ...cols.flatMap((i) => g.days.map((d, j) => Math.abs(g.pnl[i][vi][j] || 0)))), px = (v) => (v >= 1000 ? Math.round(v).toLocaleString("en-US") : v >= 100 ? v.toFixed(0) : v.toFixed(2));
    return h("table", { class: "sg-heat" }, h("caption", { class: "visually-hidden" }, "Profit or loss a lot by price and day, volatility " + ["five points lower", "unchanged", "five points higher"][vi]),
      h("thead", null, h("tr", null, h("th", { scope: "col" }, h("span", { class: "visually-hidden" }, "Day")), cols.map((i) => h("th", { scope: "col", title: SD[i], class: i === 3 ? "is-now" : null }, px(g.spot[i]))))),
      h("tbody", null, g.days.map((d, j) => h("tr", null, h("th", { scope: "row" }, j === 0 ? "Now" : j === last ? F.day(P.expiry) : d + "d"), cols.map((i) => {
        const v = g.pnl[i][vi][j];
        return h("td", { "data-tone": toneOf(v), class: i === 3 && j === 0 && g.vol[vi] === 0 ? "is-here" : null, style: { "--a": (0.05 + 0.3 * Math.sqrt(Math.abs(v || 0) / top)).toFixed(3) } }, isNum(v) === null ? DASH : Math.abs(v) >= 1e4 ? F.money(v, true) : whole(v));
      })))));
  }

  const cell = (k, v, tone, why) => h("div", { class: "lx-cell sg-g", title: why || null }, h("span", null, k), h("b", { "data-tone": tone || null }, v));
  function greeks(P) {
    const g = P.greeks;
    if (!g) return null;
    const sh = P.S ? g.delta$ / P.S : null, c = P.capital;
    return h("div", { class: "sg-greeks" },
      cell("Delta", sh === null ? DASH : sg(sh) + Math.abs(sh).toFixed(Math.abs(sh) < 10 ? 1 : 0) + " sh", null, "It moves like this many shares"),
      cell("Gamma", gusd(g.gamma$1pct), null, "Change in dollar delta for a 1% move"),
      cell("Vega", gusd(g.vegaPt), toneOf(g.vegaPt), "For one volatility point up"),
      cell("Theta", gusd(g.thetaDay), toneOf(g.thetaDay), "For one day passing"),
      cell("Capital", c && isNum(c.value) !== null ? lotMoney(c.value) : DASH, null, c && c.kind === "reg-t" ? "The exchange minimum formula, not the most it can lose" : c && c.kind === "stock" ? "With the shares it carries" : "The most it can lose"));
  }

  function legsRead(P) {
    return h("table", { class: "sg-legs" }, h("caption", { class: "visually-hidden" }, "Legs of the position"),
      h("thead", null, h("tr", null, ["Leg", "Bid", "Ask", "IV", "Delta", "OI"].map((t, i) => h("th", { scope: "col", class: i ? null : "is-l" }, t)))),
      h("tbody", null, P.legs.map((l) => h("tr", null, h("th", { scope: "row", class: "is-l" }, h("b", { "data-tone": toneOf(l.side) }, l.side > 0 ? "Buy" : "Sell"), " " + (l.type === "S" ? l.qty * LOT + " shares" : l.qty + " × " + F.day(l.expiry) + " " + symText(l))),
        [l.type === "S" ? cents(P.S) : isNum(l.bid) === null ? DASH : cents(l.bid), l.type === "S" ? cents(P.S) : isNum(l.ask) === null ? DASH : cents(l.ask), isNum(l.iv) === null ? DASH : pct(l.iv, 1), isNum(l.delta) === null ? DASH : sg(l.delta * l.side) + Math.abs(l.delta).toFixed(2), isNum(l.oi) === null ? DASH : F.compact ? F.compact(l.oi) : F.int(l.oi)].map((v) => h("td", null, v))))));
  }

  function legsEdit(P) {
    return h("div", { class: "sg-edit", role: "list", "aria-label": "Legs" }, P.legs.map((l, i) => {
      const what = legName(l), ks = l.type === "S" ? [] : strikesFor(l), j = ks.indexOf(l.K), step = (d) => { const k = ks[Math.max(0, Math.min(ks.length - 1, j + d))]; st.domain = null; if (k !== undefined && setStrike(i, k)) UI.announce(legName(st.legs[i]) + " strike " + kf(k)); };
      return h("div", { class: "sg-leg", role: "listitem", "data-leg": String(i) },
        h("button", { type: "button", class: "sg-side", "data-tone": toneOf(l.side), "aria-label": (l.side > 0 ? "Buy" : "Sell") + ": " + what + ", switch to " + (l.side > 0 ? "sell" : "buy"), onclick: () => flip(i) }, l.side > 0 ? "Buy" : "Sell"),
        h("span", { class: "sg-step" }, h("button", { type: "button", "aria-label": "One fewer of " + what, onclick: () => bump(i, -1) }, MINUS), h("b", null, String(l.type === "S" ? l.qty * LOT : l.qty)), h("button", { type: "button", "aria-label": "One more of " + what, onclick: () => bump(i, 1) }, "+")),
        l.type === "S" ? h("span", { class: "sg-strike" }, h("b", null, "shares")) : h("span", { class: "sg-step sg-strike" }, h("button", { type: "button", "aria-label": "Next strike down for " + what, disabled: j <= 0, onclick: () => step(-1) }, "‹"), h("b", null, kf(l.K)), h("button", { type: "button", "aria-label": "Next strike up for " + what, disabled: j < 0 || j >= ks.length - 1, onclick: () => step(1) }, "›")),
        h("span", { class: "sg-kind" }, l.type === "S" ? "at " + cents(P.S) : (l.type === "C" ? "call" : "put") + ", " + F.day(l.expiry)),
        h("span", { class: "sg-q", title: "Bid and ask" }, l.type === "S" ? "" : (isNum(l.bid) === null ? DASH : cents(l.bid)) + " × " + (isNum(l.ask) === null ? DASH : cents(l.ask))),
        h("span", { class: "sg-iv", title: "Implied volatility on the fitted smile" }, isNum(l.iv) === null || l.type === "S" ? "" : pct(l.iv, 1)),
        h("span", { class: "sg-d", title: "Delta a share, signed by side" }, isNum(l.delta) === null ? "" : sg(l.delta * l.side) + Math.abs(l.delta).toFixed(2)),
        h("button", { type: "button", class: "sg-x", "aria-label": "Remove " + what, onclick: () => removeLeg(i) }, "×"));
    }));
  }

  function engineState() {
    if (st.why) return st.why;
    const l0 = st.legs.find((l) => l.expiry), book = st.books.get(l0 ? l0.expiry : st.expiry), e = book && book.engine;
    if (!e) return { state: "unavailable", reason: "The book came back without its smile." };
    if (e.status !== "ok") return { state: "unavailable", reason: cap(e.reason || "the engine did not price this expiry") + "." };
    if (!engineOf(book)) return { state: "withheld", reason: T("no-fit") };
    if (!st.legs.length) return { state: "quiet", reason: "Pick a structure, or add a leg." };
    if (st.mf && st.mf.bad.length) return badState(st.mf.bad);
    if (!st.res) return { state: "withheld", reason: "The engine could not price this position." };
    return { state: "ok", reason: null };
  }

  function badState(bad) {
    const which = (k) => bad.filter((b) => b.why === k).map((b) => legName(b.l)).join("; ");
    if (bad.some((b) => b.why === "unreadable")) return { state: "unavailable", reason: "The book for " + which("unreadable") + " " + T("bad-read") };
    if (bad.some((b) => b.why === "gone")) return { state: "withheld", reason: which("gone") + " " + T("bad-gone") };
    if (bad.some((b) => b.why === "quote")) return { state: "withheld", reason: which("quote") + " has no " + (st.basis === "natural" ? "quote on the side it would trade at" : "two-sided quote, so it has no mid") + ". " + T("bad-quote") };
    if (bad.some((b) => b.why === "spot")) return { state: "unavailable", reason: "The share leg needs a price, and none was read." };
    return { state: "pending", reason: "Reading the book that prices " + which("pending") + "." };
  }

  function position(P, note) {
    const body = $("sgPosB"), build = P && P.kind === "build", keep = document.activeElement && body.contains(document.activeElement) ? [document.activeElement.closest("[data-leg]"), document.activeElement.getAttribute("aria-label"), [...body.querySelectorAll("button")].indexOf(document.activeElement)] : null;
    $("sgPosM").textContent = P && P.S !== null ? P.t + " " + cents(P.S) + ", a lot is 100 shares" : "";
    $("sgBasisC").hidden = !build;
    if (!P) { body.replaceChildren(h("p", { class: "sg-none" }, note || "")); return; }
    const table = heat(P), out = [build ? legsEdit(P) : legsRead(P)];
    if (build) out.push(h("div", { class: "sg-under" }, act("Add a leg", addLeg, { id: "sgAdd" }), P.price ? h("span", { class: "sg-px4" }, [["Mid", "mid"], ["Fill", "fill"], ["Natural", "natural"], ["Model", "model"]].map(([k, v]) => h("span", { class: "lx-pair", "data-on": st.basis === v ? "1" : null }, k + " ", h("b", null, isNum(P.price[v]) === null ? DASH : lotMoney(P.price[v] * LOT))))) : null));
    if (table) out.push(h("div", { class: "sg-heat-h" }, h("span", null, "Profit or loss by price and day"), el.seg.vol), table);
    const g = greeks(P);
    if (g) out.push(g);
    if (g && !NARROW.matches) { const t = turning(P); out.push(extra(P)); if (t) out.push(h("div", { class: "sg-extra" }, t[1])); }
    if (P.why && P.why.length) out.push(h("p", { class: "sg-why" }, h("b", null, "Grade " + P.grade + "."), " " + P.why.slice(0, 2).map(gradeText).join(" ")));
    if (note) out.push(h("p", { class: "sg-why" }, note));
    body.replaceChildren(...out);
    body.classList.toggle("is-many", P.legs.length > 2);
    trim(body);
    if (keep) { const all = [...body.querySelectorAll("button")], b = all.find((x) => x.getAttribute("aria-label") === keep[1]) || all[Math.min(keep[2], all.length - 1)]; if (b) b.focus({ preventScroll: true }); }
  }

  function trim(body) {
    for (const n of body.children) n.hidden = false;
    body.classList.remove("is-tight", "is-least");
    if (NARROW.matches) return;
    const over = () => body.scrollHeight > body.clientHeight + 1, order = [".sg-extra", ".sg-why", ".sg-greeks"].flatMap((q) => [...body.querySelectorAll(q)].reverse());
    for (const n of order) { if (!over()) return; n.hidden = true; }
    if (over()) body.classList.add("is-tight");
    if (over()) body.classList.add("is-least");
  }

  function metas() {
    for (const m of root.querySelectorAll(".ui-mod-h > .lx-meta")) { m.classList.remove("is-cut"); if (m.scrollWidth > m.clientWidth + 1) m.classList.add("is-cut"); }
  }

  function extra(P) {
    const p = P.prob || {}, some = (v, f) => (isNum(v) === null ? DASH : f(v)), money = (v) => some(v, whole);
    return h("div", { class: "sg-extra" }, pairs([
      ["Average, options' own odds", money(P.evQ), toneOf(P.evQ)], ["Average at the natural price", money(P.evNat), toneOf(P.evNat)],
      ["Mean of the worst 5%", P.tail ? money(P.tail.cvar5P) : DASH, P.tail ? toneOf(P.tail.cvar5P) : null], ["Spread from mid to natural", P.price && isNum(P.price.natural) !== null && isNum(P.price.mid) !== null ? lotMoney((P.price.natural - P.price.mid) * LOT) : DASH],
      ["Reaches its most, model", P.pu ? "no cap" : some(p.pMaxProfitP, (v) => pct(v, 1))], ["Reaches its worst, model", P.lu ? "no floor" : some(p.pMaxLossP, (v) => pct(v, 1))],
    ]));
  }

  function bandCell(top) {
    return {
      k: "band", t: "Per dollar at risk", said: "The average for each dollar at risk, and how far it moves between the models tried", min: 112, w: "minmax(112px, 1.1fr)", by: (r) => isNum(r.score),
      f(n, r, c) {
        const at = (v) => (v === null || !r.cap ? null : v / r.cap), v = isNum(r.score), lo = at(r.lo), hi = at(r.hi), m = top();
        if (!n.lxS) { n.lxS = h("span", { class: "lx-tv" }); n.append(n.lxS); n.classList.add("is-pair"); }
        TB.put(n.lxS, v === null ? null : usd(v, true), toneOf(v));
        TB.why(n, lo === null ? "No spread between models is stored" : "Between " + usd(lo, true) + " and " + usd(hi, true) + " across the models tried");
        const w = Math.max(40, c.w - 52), y = Math.round(c.h / 2) + 0.5, X = (q) => 2 + ((q - m[0]) / (m[1] - m[0])) * (w - 4);
        TB.box(n, w, c.h, [w, c.h, v, lo, hi, m].join("|"), (svg) => {
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}M${Math.round(X(0)) + 0.5} ${y - 4}V${y + 4}` }, svg);
          if (v === null) return;
          if (lo !== null) s("path", { d: `M${L.f1(X(lo))} ${y}H${L.f1(X(hi))}`, stroke: L.hue(toneOf(v) || "white"), "stroke-width": 5, "stroke-opacity": 0.3, "stroke-linecap": "round", fill: "none" }, svg);
          L.point(svg, X(v), y, { tone: toneOf(v) || "white", r: 2.2, k: 0.8 });
        });
      },
    };
  }

  function shapeOf(r) {
    if (r.end) return r.end;
    const legs = r.legs.map(([n, type, K]) => ({ type, K, side: Math.sign(n), qty: Math.abs(n) })), ks = legs.filter((l) => l.type !== "S").map((l) => l.K), iv = Math.max(...r.legs.map((l) => l[6] || 0.3)), sd = iv * Math.sqrt(Math.max(1, r.dte) / 365);
    const lo = Math.min(r.px * Math.exp(-2.4 * sd), ...ks.map((k) => k * 0.97)), hi = Math.max(r.px * Math.exp(2.4 * sd), ...ks.map((k) => k * 1.03));
    return [...new Set([lo, ...ks, ...r.be.filter((b) => b > lo && b < hi), hi])].sort((a, b) => a - b).map((x) => [x, Q.payoffValue(legs, x) * LOT - r.cost * LOT]);
  }

  function ideaCols() {
    const { cell: c, put, why } = TB, rows = night.body.rows, all = rows.flatMap((r) => (r.cap ? [r.lo, r.ev, r.hi].filter((v) => v !== null).map((v) => v / r.cap) : [])), top = [Math.min(0, ...all), Math.max(0.05, ...all)];
    return [
      c.name({ min: 136, fr: 1.8 }),
      { k: "st", t: "Structure", l: true, min: 102, w: "minmax(102px, 0.7fr)", p: 3, by: (r) => NAMES[r.id] || r.id, first: "asc", f: (n, r) => put(n, NAMES[r.id] || r.id) },
      { k: "po", t: "Payoff", min: 72, w: "minmax(72px, 0.8fr)", p: 2, f: (n, r, q) => TB.box(n, q.w, q.h, [q.w, q.h, r.t].join("|"), (svg, box) => PS.mini(svg, shapeOf(r), q.w, q.h, { spot: r.px, pu: r.pu, lu: r.lu })) },
      { k: "x", t: "Expires", min: 48, p: 6, by: (r) => r.dte, first: "asc", f: (n, r) => { put(n, F.day(r.x)); why(n, r.dte + " days"); } },
      { k: "c", t: "Costs", min: 64, p: 5, by: (r) => r.cost, first: "asc", f: (n, r) => { put(n, r.cost < 0 ? "pays " + lotMoney(r.cost * LOT) : lotMoney(r.cost * LOT)); why(n, "For one lot, at the fill"); } },
      { k: "p", t: "In profit", min: 48, p: 4, by: (r) => (r.p === null ? r.q : r.p), f: (n, r) => { put(n, chance(r.p === null ? r.q : r.p)); why(n, (r.p === null ? "No model is published. " : "The model says " + chance(r.p) + "; ") + "options price " + chance(r.q) + "."); } },
      { k: "ev", t: "Average", min: 56, p: 1, by: (r) => r.ev, f: (n, r) => put(n, r.ev === null ? null : whole(r.ev), toneOf(r.ev)) },
      bandCell(() => top),
      { k: "g", t: "Grade", min: 40, p: 7, by: (r) => r.g, f: (n, r) => put(n, r.g === null ? null : r.g + " of 3") },
    ];
  }
  const ideaSaid = (r) => r.t + " " + lower(r.id) + ", expires " + F.day(r.x) + ", averages " + (r.ev === null ? "nothing stated" : whole(r.ev)) + " a lot, ends in profit " + (chance(r.p) || chance(r.q)) + " of the time.";

  function tile(o) {
    const pic = h("span", { class: "sg-tp" }), b = h("button", { type: "button", class: "sg-tile", role: "radio", "aria-checked": String(o.on), "aria-label": o.said, "data-key": o.key, "data-family": o.family || null, tabindex: o.on ? "0" : "-1", title: o.title || null, onclick: o.pick }, pic, h("b", null, o.name, o.rank ? h("i", { title: "The engine's own rank on this expiry" }, String(o.rank)) : null), h("small", { "data-tone": o.tone || null }, o.small));
    b.addEventListener("keydown", (e) => roving(e, b.parentNode));
    return { b, draw: () => { const w = pic.clientWidth, hh = pic.clientHeight; if (w > 8 && hh > 8) { const svg = L.svgIn(pic, w, hh, ""); PS.mini(svg, o.pts, w, hh, o.shape || {}); } } };
  }

  function tiles(list, sig) {
    const box = $("sgTiles"), key = [sig, box.clientWidth, box.clientHeight].join("|");
    if (el.tiles === key) return;
    el.tiles = key;
    const at = box.scrollLeft, had = box.contains(document.activeElement) ? document.activeElement.dataset.key : null, wide = window.matchMedia("(min-width: 2000px)").matches ? 172 : 116, high = (box.clientHeight + 4) / Math.ceil(list.length / Math.max(1, Math.floor((box.clientWidth + 4) / wide))) - 4;
    box.classList.toggle("is-strip", !NARROW.matches && high < 46);
    box.classList.toggle("is-low", !NARROW.matches && high >= 46 && high < 64);
    const made = list.map(tile);
    if (!list.some((o) => o.on) && made[0]) made[0].b.tabIndex = 0;
    box.replaceChildren(...made.map((q) => q.b));
    for (const q of made) q.draw();
    box.scrollLeft = at;
    const on = box.querySelector('[aria-checked="true"]'), back = had && ((made.find((q) => q.b.dataset.key === had) || {}).b || on);
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2);
    if (back) back.focus({ preventScroll: true });
  }

  function roving(e, box) {
    const items = [...box.querySelectorAll("[role=radio]")], i = items.indexOf(e.currentTarget), wide = Math.max(1, items.findIndex((x) => x.offsetTop > items[0].offsetTop));
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + (wide > 1 ? wide : 1), ArrowUp: i - (wide > 1 ? wide : 1), Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const b = items[Math.max(0, Math.min(items.length - 1, to))];
    b.focus();
    b.click();
  }

  function pickIdeas() {
    const rows = night.body.rows;
    $("sgPickT").textContent = "Tonight's ideas";
    $("sgPickM").textContent = NARROW.matches ? "best first" : night.body.rule;
    $("sgExp").hidden = true;
    $("sgDirC").hidden = true;
    const strip = NARROW.matches;
    $("sgList").hidden = strip;
    $("sgTiles").hidden = !strip;
    if (strip) {
      tiles(rows.map((r) => ({ key: r.t, on: r.t === night.sel, name: r.t, small: r.ev === null ? DASH : whole(r.ev), tone: toneOf(r.ev), said: ideaSaid(r), pts: shapeOf(r), shape: { spot: r.px, pu: r.pu, lu: r.lu }, pick: () => pickIdea(r.t) })), "night" + night.sel);
      return;
    }
    if (!TB) return;
    if (!el.table) el.table = TB.table($("sgList"), { fit: (n, all) => { const b = $("sgAll"); b.hidden = n >= all; b.textContent = "All " + all; }, label: "Tonight's ideas, by the stated rule", cols: ideaCols, key: (r) => r.t, said: ideaSaid, on: (r) => r.t === night.sel, sorts: true, pick: (r) => pickIdea(r.t), peek: (r) => { clearTimeout(night.hover); if (r) night.hover = setTimeout(() => loadCard(r.t), 140); }, fill: [24, 34] });
    el.table.set(rows);
  }

  function allIdeas() {
    const rows = night.body.rows, host = h("div", { class: "sg-all tl-scroll" }), dlg = sheet("Tonight's ideas, " + rows.length, [host], true);
    TB.table(host, { label: "Every idea tonight, by the stated rule", cols: ideaCols, key: (r) => r.t, said: ideaSaid, on: (r) => r.t === night.sel, sorts: true, scroll: true, pick: (r) => { dlg.close(); pickIdea(r.t); } }).set(rows);
  }

  function enginePicks() {
    const e = engineOf(st.books.get(st.expiry)), m = new Map();
    if (e) (e.ideas || []).forEach((id, i) => { const s0 = e.structures.find((x) => x.id === id); if (s0 && !m.has(s0.family)) m.set(s0.family, i + 1); });
    return m;
  }
  const dirOf = (fam) => ({ bull: 1, bear: 2 }[Q.familyDirection(fam, st.setup ? st.setup.state : null)] || 3);

  function customShape() {
    const mf = st.mf, ks = mf && mf.prof && mf.norm ? mf.norm.filter((l) => l.type !== "S").map((l) => l.K) : [];
    if (!ks.length) return [[0, 0], [1, 0]];
    const lo = Math.min(...ks) * 0.85, hi = Math.max(...ks) * 1.15;
    return [lo, ...ks, hi].sort((a, b) => a - b).map((x) => [x, Q.payoffValue(mf.norm, x) - mf.cost]);
  }

  function pickBuild() {
    const picks = enginePicks(), list = FAMS.filter((f) => !st.dir || dirOf(f) === st.dir), cur = st.custom ? "custom" : st.family;
    $("sgAll").hidden = true;
    $("sgPickT").textContent = "Structure";
    $("sgPickM").textContent = picks.size && !NARROW.matches ? "a number is the engine's rank on this expiry" : "";
    $("sgDirC").hidden = false;
    $("sgList").hidden = true;
    $("sgTiles").hidden = false;
    const made = list.map((f) => ({
      key: f.id, family: f.id, on: cur === f.id, name: NAMES[f.id], rank: picks.get(f.id) || 0, small: f.legs + (f.legs === 1 ? " leg" : " legs") + (f.window ? ", " + f.window.min + " to " + f.window.max + "d" : ""), title: f.risk === "undefined" ? "Uncovered: a sold option no other leg covers" : null,
      said: NAMES[f.id] + ", " + f.legs + (f.legs === 1 ? " leg" : " legs") + (f.window ? ", " + f.window.min + " to " + f.window.max + " days" : "") + (f.risk === "undefined" ? ", uncovered" : "") + (picks.has(f.id) ? ", engine pick " + picks.get(f.id) : ""), pts: sketch(f.id), pick: () => choose(f.id),
    }));
    if (st.custom) made.unshift({ key: "custom", family: "custom", on: true, name: "Custom", small: st.legs.length + (st.legs.length === 1 ? " leg" : " legs"), said: "Custom, " + st.legs.length + " legs" + (riskOf(st.legs) === "undefined" ? ", uncovered" : ""), pts: customShape(), pick: () => {} });
    tiles(made, ["build", cur, st.dir, [...picks].join(), st.custom ? JSON.stringify(st.legs) : ""].join("|"));
    expiryRow();
  }

  function expiryRow() {
    const box = $("sgExp"), list = expiries(), fam = !st.custom && st.family ? FAM[st.family] : null, w = fam && fam.window, sig = [st.t, st.expiry, st.back, st.family, st.custom, list.length].join("|");
    box.hidden = !list.length;
    if (!list.length || box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const at = box.scrollLeft, had = box.contains(document.activeElement);
    box.replaceChildren(...list.map((e) => {
      const on = e.expiry === st.expiry, back = e.expiry === st.back && fam && MULTI.has(fam.id), inside = w && e.dte !== null && e.dte >= w.min && e.dte <= w.max, n = isNum(e.chains);
      const b = h("button", { type: "button", class: "sg-day" + (inside ? " is-in" : "") + (back ? " is-back" : ""), role: "radio", "aria-checked": String(on), tabindex: on ? "0" : "-1", "data-expiry": e.expiry, "aria-label": F.day(e.expiry) + (e.dte === null ? "" : ", " + e.dte + " days") + (n === null ? "" : ", " + n + " listed") + (back ? ", back month" : ""), title: n === null ? null : n + " contracts listed", onclick: () => setExpiry(e.expiry) }, h("b", null, F.day(e.expiry)), h("span", null, e.dte === null ? DASH : e.dte + "d"));
      b.addEventListener("keydown", (ev) => roving(ev, box));
      return b;
    }));
    box.scrollLeft = at;
    const on = box.querySelector('[aria-checked="true"]');
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, on.offsetLeft - box.clientWidth / 2 + on.offsetWidth / 2);
    if (had && on) on.focus({ preventScroll: true });
  }

  function choose(id) {
    if (!FAM[id]) return;
    Object.assign(st, { custom: false, family: id, userFamily: true, engineFamily: false, why: null, expNote: null });
    const fam = FAM[id], e = expiries().find((x) => x.expiry === st.expiry), fits = e && e.dte !== null && fam.window && e.dte >= fam.window.min && e.dte <= fam.window.max && (!fam.minDte || e.dte >= fam.minDte);
    if (!fits && st.ctx) { const prev = st.expiry; st.expiry = pickExpiry(id); st.expNote = st.expiry && st.expiry !== prev ? "Moved to " + F.day(st.expiry) + " for a " + lower(id) + "." : null; }
    st.back = MULTI.has(id) ? backFor(id, st.expiry) : "";
    if (MULTI.has(id) && !st.back) st.why = { state: "unavailable", keep: true, reason: T("no-back", { s: lower(id), d: F.day(st.expiry) }) };
    st.legs = [];
    st.rebuildLegs = true;
    st.setupKey = "";
    if (!st.t) { paint(); input.focus(); return; }
    ensureBooks();
  }

  function setExpiry(e) {
    if (e === st.expiry) return;
    st.expNote = null;
    st.expiry = e;
    st.why = null;
    if (!st.custom && st.family && MULTI.has(st.family)) {
      st.back = backFor(st.family, e);
      if (!st.back) st.why = { state: "unavailable", keep: true, reason: T("no-back", { s: lower(st.family), d: F.day(e) }) };
    }
    if (st.custom) { st.legs = st.legs.map((l) => (l.expiry ? { ...l, expiry: e } : l)); st.snapLegs = true; }
    else { st.legs = []; st.rebuildLegs = true; }
    st.setupKey = "";
    ensureBooks();
  }

  function stamp() {
    const node = $("sgStamp"), c = st.ctx;
    let text = "";
    if (st.mode === "ideas") { const b = night.body; text = b && b.sessionDate ? "Session " + F.day(b.sessionDate) + (b.generatedAt ? ", priced " + F.time(b.generatedAt) : "") : ""; }
    else if (c) {
      const S = isNum(c.spot), prev = isNum(c.prevClose), live = c.spotSource === "stock-state";
      text = st.t + " " + F.px(S) + (S !== null && prev !== null && prev > 0 ? " " + F.pct(S / prev - 1, 2, true) : "") + (live ? ", read " + ageText() : ", the prior close");
    }
    if (node.textContent !== text) node.textContent = text;
    node.title = st.mode === "build" && c && !(isNum(c.prevClose) > 0) ? "Previous close not reported, so no day change is shown" : "";
  }
  function ageText() {
    if (st.ctxAge === null) return "at an unknown time";
    const sec = st.ctxAge + Math.max(0, (Date.now() - st.ctxAt) / 1000);
    return sec < 45 ? "now" : sec < 5400 ? Math.round(sec / 60) + " min ago" : Math.round(sec / 3600) + " h ago";
  }

  function acts(P) {
    const box = $("sgActs"), key = [st.mode, P ? P.t : "", P ? P.expiry : "", night.sel].join("|");
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    if (!P) { box.replaceChildren(); return; }
    const open = h("a", { class: "ui-more", href: "/flows/ticker/?t=" + encodeURIComponent(P.t), title: "Open " + P.t }, "Open " + P.t);
    const put = window.FlowsUI.bookPut, spec = () => (shown && shown.legs.length ? { t: shown.t, legs: shown.legs.map(({ type, K, side, qty, expiry }) => ({ type, K, side, qty, expiry: expiry || shown.expiry })), e: isNum(shown.cost) === null ? null : Math.round(shown.cost / LOT * 1e4) / 1e4, n: 1 } : null);
    const draw = document.querySelector('.fx-side a[href="/flows/draw/"]') ? [h("a", { class: "ui-more", href: "/flows/draw/?t=" + encodeURIComponent(P.t) + (/^\d{4}-\d\d-\d\d$/.test(P.expiry || "") ? "&e=" + P.expiry : ""), title: "Draw your view of " + P.t }, "Draw your view")] : [];
    box.replaceChildren(...[st.mode === "ideas" ? act("Rework it", () => rework(P), { title: "Read the book now and move its strikes" }) : null, ...draw, put ? put.button(spec) : null, open].filter(Boolean));
  }

  function rework(P) {
    Object.assign(st, { mode: "build", fell: null, t: P.t, ctx: null, ctxErr: null, expiry: P.expiry, back: "", legs: [], urlLegs: P.legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty, expiry: l.expiry })), family: FAM[P.id] ? P.id : null, custom: !FAM[P.id], userFamily: true, engineFamily: false, setup: null, setupKey: "", res: null, mf: null, why: null, moved: true, expNote: null, askedExp: "" });
    if (MULTI.has(P.id)) st.back = P.legs.map((l) => l.expiry).filter(Boolean).sort().pop();
    st.books.clear(); st.bookErr.clear(); st.pending.clear();
    seg(1);
    loadContext(false);
  }

  function silence(text, retry) {
    const note = $("sgNote");
    note.hidden = !text;
    if (!text) { note.replaceChildren(); return; }
    note.replaceChildren(h("span", null, text), ...(retry ? [" ", act("Retry", retry)] : []));
  }

  function hollow(say, o = {}) {
    shown = null;
    root.dataset.empty = o.keep ? "part" : "1";
    words($("sgSay"), say);
    lead(null);
    hero(null);
    position(null, o.pos || "");
    acts(null);
    silence(o.text || "", o.retry);
  }

  function failure() {
    const c = st.ctx, t = st.t;
    if (!t) return null;
    if (st.ctxErr) return { say: t + " could not be read.", text: t + ": " + st.ctxErr + ". " + T("st-fail"), retry: () => again(false), kind: "unreadable" };
    if (c && c.expiryStatus === "unreadable") return { say: t + "'s expiries could not be read.", text: t + ": " + T("st-list"), retry: () => again(true), kind: "unreadable" };
    if (c && !expiries().length) return { say: "No expiries are listed for " + t + ".", text: t + " " + T("st-none"), retry: null, kind: "quiet" };
    return null;
  }
  function again(refresh) { st.mode = "build"; st.fell = null; seg(1); loadContext(refresh); }

  function paint() {
    const f = st.mode === "build" && !st.loading ? failure() : null;
    if (f && night.state === "ok") { st.mode = "ideas"; st.fell = f; seg(0); }
    if (st.fell && st.mode === "ideas" && night.sel) loadCard(night.sel);
    root.dataset.mode = st.mode;
    stamp();
    if (st.mode === "ideas") paintIdeas(); else paintBuild();
    metas();
    writeURL();
  }

  function paintIdeas() {
    if (night.state === "wait") { hollow("Reading tonight's ideas."); status("Reading tonight's ideas.", "pending"); return; }
    if (night.state === "failed") { hollow("Tonight's ideas could not be read.", { text: night.error, retry: () => { night.state = "wait"; paint(); loadNight(); } }); status("Tonight's ideas could not be read.", "unreadable"); return; }
    if (night.state !== "ok") {
      const why = night.state === "pending" ? "Tonight's ideas are not published yet." : "No structure cleared the engine's checks tonight.";
      hollow(why, { text: "Enter a symbol above to build one on its live book." });
      status(why, "quiet");
      return;
    }
    delete root.dataset.empty;
    silence(st.fell ? st.fell.text : "", st.fell && st.fell.retry);
    if (st.fell) status(st.fell.text, st.fell.kind);
    const row = night.body.rows.find((r) => r.t === night.sel) || night.body.rows[0], P = ideaOf(row);
    shown = P;
    lead(P);
    pickIdeas();
    if (P.state === "wait") { if (!st.fell) status("Reading " + P.t + ".", "pending"); position(P); acts(P); return; }
    hero(P);
    position(P, P.setup ? "" : P.state === "failed" ? "The odds could not be read, so only the payoff is drawn." : "The stored card holds no odds for it, so only the payoff is drawn.");
    if (P.state === "failed") $("sgPosB").lastElementChild.append(" ", act("Retry", () => { night.cards.delete(P.t); loadCard(P.t); }));
    acts(P);
    if (!st.fell) status(P.t + " " + lower(P.id) + ". " + night.body.rows.length + " ideas, by the stated rule.");
  }

  function paintBuild() {
    const c = st.ctx;
    if (document.activeElement !== input && st.t && input.value !== st.t) input.value = st.t;
    if (!st.t) { hollow("Enter a symbol to build on its book.", { text: T("empty") }); status("Enter a symbol to begin."); return; }
    const f = failure();
    if (f && !st.loading) { hollow(f.say, { text: f.text, retry: f.retry }); status(f.text, f.kind); return; }
    if (!c || f) { hollow("Reading " + st.t + "'s option book."); status("Reading " + st.t + ".", "pending"); return; }
    delete root.dataset.empty;
    silence(st.expNote || "");
    pickBuild();
    const failed = needed().find((e) => st.bookErr.has(e));
    if (failed) {
      const t = "The book for " + F.day(failed) + " did not come back: " + st.bookErr.get(failed) + ".";
      hollow("The " + F.day(failed) + " book could not be read.", { keep: true, text: t + " " + T("st-book"), pos: t, retry: () => { st.bookErr.delete(failed); loadBook(failed); } });
      status(t, "unreadable");
      return;
    }
    if (needed().some((e) => !st.books.has(e)) || (st.loading > 0 && !st.res && !st.mf)) {
      status("Reading every listed contract at " + F.day(st.expiry) + ".", "pending");
      if (!shown || shown.kind !== "build" || shown.t !== st.t) { words($("sgSay"), "Reading " + st.t + "'s " + F.day(st.expiry) + " book."); lead(null); hero(null); position(null, "Reading the book."); }
      root.dataset.busy = "1";
      return;
    }
    delete root.dataset.busy;
    const P = builtOf(), es = engineState();
    shown = P;
    if (P.cost === null || !st.legs.length) { words($("sgSay"), es.reason || "Pick a structure, or add a leg."); lead(null); hero(null); }
    else { lead(P); st.domain = heldDomain(hero(P, st.drag ? st.domain : null)); }
    position(P, es.state === "ok" ? "" : es.reason);
    acts(P);
    status(st.t + ", " + P.name + ", " + st.legs.length + (st.legs.length === 1 ? " leg" : " legs") + ".");
  }
  const heldDomain = (d) => (d ? [d.lo, d.hi] : null);

  function toCustom() { if (!st.custom) { st.custom = true; st.userFamily = true; } }
  function reprice() { st.moved = true; st.domain = null; price(); paint(); }
  function said(w) { UI.announce(w + "." + (shown && shown.cost !== null ? " " + (shown.cost < 0 ? "Pays " : "Costs ") + lotMoney(shown.cost) + (shown.lu ? ", loss has no floor." : shown.maxL === null ? "." : ", at worst " + whole(shown.maxL) + ".") : "")); }
  function bump(i, d) {
    const l = st.legs[i];
    if (!l) return;
    l.qty = Math.min(999, l.qty + d);
    if (l.qty <= 0) st.legs.splice(i, 1);
    toCustom();
    reprice();
    said(l.qty > 0 ? legName(l) : "Removed the leg");
  }
  function flip(i) { const l = st.legs[i]; if (!l) return; l.side = -l.side; toCustom(); reprice(); said(legName(l)); const b = $("sgPosB").querySelector('[data-leg="' + i + '"] .sg-side'); if (b) b.focus({ preventScroll: true }); }
  function removeLeg(i) { const l = st.legs.splice(i, 1)[0]; toCustom(); reprice(); said("Removed " + legName(l)); }
  function addLeg() {
    const e = st.setup && st.setup.expiries.get(st.expiry), S = spot(), book = st.books.get(st.expiry), ks = e ? e.callStrikes : book ? book.calls.map((r) => r.k) : [];
    if (!ks.length || S === null) return;
    const l = { type: "C", K: ks.reduce((b, k) => (Math.abs(k - S) < Math.abs(b - S) ? k : b), ks[0]), side: 1, qty: 1, expiry: st.expiry };
    st.legs.push(l);
    toCustom();
    reprice();
    said("Added " + legName(l));
  }

  function strikesFor(l) {
    const e = st.setup && st.setup.expiries.get(l.expiry);
    if (e) return l.type === "C" ? e.callStrikes : e.putStrikes;
    const b = st.books.get(l.expiry);
    return b ? (l.type === "C" ? b.calls : b.puts).filter((r) => isNum(r.bid) > 0 && isNum(r.ask) >= isNum(r.bid)).map((r) => r.k) : [];
  }
  function snapTo(l, K) {
    const ks = strikesFor(l).filter((k) => !st.domain || (k >= st.domain[0] && k <= st.domain[1]));
    return ks.length ? ks.reduce((b, k) => (Math.abs(k - K) < Math.abs(b - K) ? k : b), ks[0]) : l.K;
  }
  function setStrike(i, K) {
    const l = st.legs[i];
    if (!l || K === l.K) return false;
    l.K = K;
    st.moved = true;
    price();
    paint();
    return true;
  }

  function handles() {
    const rail = $("sgRail"), on = st.mode === "build" && el.X && shown && shown.kind === "build";
    rail.hidden = !on;
    if (!on) { rail.replaceChildren(); return; }
    const have = new Map([...rail.children].map((n) => [n.dataset.leg, n])), keep = new Set(), now = isNum(shown.S) === null ? null : Math.max(34, Math.min(el.W - 34, el.X(shown.S))), lanes = now === null ? [] : [[[now - 34, now + 34]]];
    for (const o of st.legs.map((l, i) => ({ l, i })).filter((q) => q.l.type !== "S").sort((a, b) => a.l.K - b.l.K || a.i - b.i)) {
      const key = String(o.i), l = o.l, ks = strikesFor(l), txt = flagText(l);
      keep.add(key);
      let b = have.get(key);
      if (!b) {
        b = h("button", { type: "button", class: "sg-handle", role: "slider", "data-leg": key });
        b.addEventListener("pointerdown", (e) => startDrag(e, b));
        b.addEventListener("keydown", (e) => keyDrag(e, b));
        rail.append(b);
      }
      if (b.dataset.text !== txt) { b.dataset.text = txt; b.replaceChildren(h("span", null, txt)); }
      b.dataset.tone = toneOf(l.side);
      b.setAttribute("aria-label", legName(l) + " strike");
      b.setAttribute("aria-valuenow", String(l.K));
      b.setAttribute("aria-valuetext", kf(l.K) + " " + (l.type === "C" ? "call" : "put"));
      if (ks.length) { b.setAttribute("aria-valuemin", String(ks[0])); b.setAttribute("aria-valuemax", String(ks[ks.length - 1])); }
      const w = b.offsetWidth || txt.length * 7 + 16, at = Math.max(w / 2, Math.min(el.W - w / 2, el.X(l.K)));
      if (!(st.drag && st.drag.b === b)) b.style.setProperty("--x", at.toFixed(1) + "px");
      let lane = 0;
      while ((lanes[lane] || []).some((q) => at - w / 2 < q[1] + 6 && at + w / 2 > q[0] - 6)) lane++;
      (lanes[lane] ||= []).push([at - w / 2, at + w / 2]);
      b.style.setProperty("--lane", String(lane));
    }
    for (const [k, n] of have) if (!keep.has(k)) n.remove();
  }

  function startDrag(e, b) {
    if (e.button !== 0 || !el.X) return;
    const i = Number(b.dataset.leg), l = st.legs[i];
    if (!l) return;
    e.preventDefault();
    st.drag = { b, i };
    b.classList.add("is-drag");
    try { b.focus({ preventScroll: true }); b.setPointerCapture(e.pointerId); } catch { b.focus(); }
    const left = $("sgRail").getBoundingClientRect().left;
    const move = (ev) => {
      const px = Math.max(0, Math.min(el.W, ev.clientX - left)), K = snapTo(l, el.X.inv(px));
      b.style.setProperty("--x", px.toFixed(1) + "px");
      if (K !== l.K) setStrike(i, K);
    };
    const stop = () => {
      for (const t of ["pointermove", "pointerup", "pointercancel"]) b.removeEventListener(t, t === "pointermove" ? move : stop);
      b.classList.remove("is-drag");
      st.drag = null;
      st.domain = null;
      paint();
      UI.announce(legName(l) + " strike " + kf(l.K));
    };
    b.addEventListener("pointermove", move);
    b.addEventListener("pointerup", stop);
    b.addEventListener("pointercancel", stop);
  }

  function keyDrag(e, b) {
    const i = Number(b.dataset.leg), l = st.legs[i];
    if (!l) return;
    const ks = strikesFor(l), j = ks.indexOf(l.K), to = { ArrowRight: j + 1, ArrowUp: j + 1, ArrowLeft: j - 1, ArrowDown: j - 1, PageUp: j + 5, PageDown: j - 5, Home: 0, End: ks.length - 1 }[e.key];
    if (to === undefined) return;
    const k = ks[Math.max(0, Math.min(ks.length - 1, to))];
    if (k === undefined) return;
    e.preventDefault();
    st.domain = null;
    if (setStrike(i, k)) UI.announce(legName(l) + " strike " + kf(k));
  }

  async function loadNight() {
    let res;
    try { res = await fetch("/api/flows/payoffs", { credentials: "same-origin", deadlineMs: 15000, headers: { Accept: "application/json" } }); } catch { res = null; }
    if (res && res.status === 401) { location.replace("/flows/"); return; }
    const body = res && res.ok ? await res.json().catch(() => null) : null;
    const unwritten = Boolean(body) && body.status === "pending";
    if (unwritten && !Array.isArray(body.rows)) body.rows = [];
    if (!body || !Array.isArray(body.rows)) { night.state = "failed"; night.error = res ? "The request failed (HTTP " + res.status + ")." : "The request did not reach the server."; if (st.mode === "ideas") paint(); return; }
    night.body = body;
    night.state = body.status !== "ok" ? "pending" : body.rows.length ? "ok" : "none";
    if (body.sessionDate) UI.freshness({ sessionDate: body.sessionDate, generatedAt: body.generatedAt, source: "payoffs" });
    const known = (t) => body.rows.some((r) => r.t === t);
    if (!known(night.sel)) { night.sel = body.rows.length ? body.rows[0].t : null; night.pinned = false; }
    if (st.mode === "ideas" || (!st.loading && failure())) paint();
    if (st.mode === "ideas" && night.sel) loadCard(night.sel);
  }

  async function loadCard(t) {
    if (night.cards.has(t)) return;
    const kept = { state: "wait", card: null };
    night.cards.set(t, kept);
    try {
      const res = await fetch("/api/flows/card?t=" + encodeURIComponent(t), { credentials: "same-origin", deadlineMs: 15000, headers: { Accept: "application/json" } });
      if (res.status === 401) { location.replace("/flows/"); return; }
      const card = res.ok ? await res.json() : null;
      kept.state = !res.ok ? "failed" : card && card.engine ? "ok" : "none";
      kept.card = kept.state === "ok" ? card : null;
    } catch { kept.state = "failed"; }
    if (st.mode === "ideas" && night.sel === t) paint();
  }

  function pickIdea(t) {
    if (night.sel === t && night.pinned && !st.fell) return;
    st.fell = null;
    night.sel = t;
    night.pinned = true;
    clearTimeout(night.hover);
    paint();
    loadCard(t);
  }

  function seg(i) { if (el.seg.view && el.seg.at !== i) { el.seg.at = i; el.seg.view.pick(i); } }
  function view(i) {
    el.seg.at = i;
    st.fell = null;
    if (i === 0) { st.mode = "ideas"; paint(); if (night.sel) loadCard(night.sel); return; }
    if (st.mode === "build") return;
    if (st.t && !failure()) { st.mode = "build"; paint(); return; }
    if (shown && shown.kind === "idea") { rework(shown); return; }
    st.mode = "build";
    paint();
  }

  function sheet(title, parts, wide) {
    const dlg = h("dialog", { class: "tl-dlg" + (wide ? " is-wide" : ""), "aria-labelledby": "sgDlgT" }), close = h("button", { type: "button", class: "link", onclick: () => dlg.close() }, "Close");
    dlg.append(h("div", { class: "dg" }, h("h2", { id: "sgDlgT", tabindex: "-1", autofocus: true }, title), wide ? parts[0] : h("div", { class: "body" }, parts), h("div", { class: "x" }, close)));
    dlg.addEventListener("close", () => dlg.remove());
    document.querySelector(".flows-main").append(dlg);
    dlg.showModal();
    return dlg;
  }

  function pairs(rows) { return h("dl", { class: "sg-pairs" }, rows.filter(Boolean).map(([k, v, tone]) => h("div", null, h("dt", null, k), h("dd", { "data-tone": tone || null }, v)))); }

  function turning(P) {
    if (new Set(P.legs.filter((l) => l.expiry).map((l) => l.expiry)).size > 1 || P.cost === null) return null;
    const norm = P.legs.map((l) => ({ type: l.type, K: l.K, side: l.side, qty: l.qty })), pts = new Map(), add = (x, what) => { if (x >= 0) pts.set(x, (pts.get(x) || []).concat(what)); };
    add(0, "the stock at zero");
    for (const l of P.legs) if (l.type !== "S") add(l.K, "a strike");
    for (const b of P.be) add(b, "breakeven");
    if (P.S !== null) add(P.S, "the last price");
    return [h("h3", null, "At each turning point"), pairs([...pts].sort((a, b) => a[0] - b[0]).map(([x, what]) => { const raw = Q.payoffValue(norm, x) * LOT - P.cost, v = Math.abs(raw) < 0.02 ? 0 : raw; return ["$" + kf(x) + ", " + [...new Set(what)].join(", "), usd(v, true), toneOf(v)]; }))];
  }

  function detail() {
    const P = shown;
    if (!P) return;
    const g = P.greeks, p = P.prob || {}, c = st.mode === "build" ? st.ctx || {} : {}, beta = isNum(c.beta), idx = c.index ? isNum(c.index.spot) : null, sh = g && P.S ? g.delta$ / P.S : null, bw = sh !== null && beta !== null && idx > 0 ? sh * beta * (P.S / idx) : null, name = (c.index && c.index.symbol) || "the index", some = (v, f) => (isNum(v) === null ? DASH : f(v));
    sheet(P.t + " " + lower(P.id) + ", every figure", [
      h("h3", null, P.cost < 0 ? "Paid to you for a lot" : "Price of a lot"), pairs([["Mid", "mid"], ["Fill, mid plus a quarter of the spread", "fill"], ["Natural, ask on buys and bid on sales", "natural"], ["On the smile", "model"]].map(([k, v]) => [k, P.price ? some(P.price[v], (x) => usd(P.cost < 0 ? -x * LOT : x * LOT)) : DASH])),
      h("h3", null, "Odds"), pairs([["In profit, model", some(P.popP, (v) => pct(v, 1))], ["In profit, options", some(P.popQ, (v) => pct(v, 1))], ["Reaches its most, model", P.pu ? "no cap" : some(p.pMaxProfitP, (v) => pct(v, 1))], ["Reaches its worst, model", P.lu ? "no floor" : some(p.pMaxLossP, (v) => pct(v, 1))], ...((p.touchShortQ || []).some((v) => isNum(v) !== null) ? [["Short strike touched, options", p.touchShortQ.filter((v) => isNum(v) !== null).map((v) => pct(v, 0)).join(", ")]] : [])]),
      h("h3", null, "Average outcome of a lot"), pairs([["Under the model", some(P.evP, (v) => usd(v, true)), toneOf(P.evP)], ["Across the models tried", P.band ? usd(P.band[0], true) + " to " + usd(P.band[1], true) : DASH], ["Under the options' own odds", some(P.evQ, (v) => usd(v, true)), toneOf(P.evQ)], ["At the natural price", some(P.evNat, (v) => usd(v, true)), toneOf(P.evNat)], ["Mean of the worst 5%", P.tail ? some(P.tail.cvar5P, (v) => usd(v, true)) : DASH]]),
      h("h3", null, "How it moves"), pairs(g ? [["Delta", usd(g.delta$, true) + (sh === null ? "" : ", like " + sg(sh) + Math.abs(sh).toFixed(1) + " shares")], ["Beta-weighted delta", bw === null ? DASH : sg(bw) + Math.abs(bw).toFixed(1) + " " + name + " shares"], ["Gamma, for a 1% move", usd(g.gamma$1pct, true)], ["Vega, for a volatility point", usd(g.vegaPt, true)], ["Theta, for a day", usd(g.thetaDay, true)], ["Vanna, for a volatility point", usd(g.vannaPt$, true)], ["Charm, for a day", usd(g.charmDay$, true)]] : [["Greeks", DASH]]),
      ...(turning(P) || []),
      h("h3", null, "Grade " + (P.grade === null ? DASH : P.grade + " of 3")), h("ul", null, (P.why.length ? P.why.map(gradeText) : ["No reason is stored against it."]).map((t) => h("li", null, t))),
      bw === null && g ? h("p", null, T("greeks-bw")) : null,
    ].filter(Boolean));
  }

  function about() {
    const say = (...ks) => h("ul", null, ks.map((k) => h("li", null, T(k)))), refuse = $("sgRefusePanel"), dl = refuse && refuse.querySelector("dl");
    sheet("How to read this page", [
      h("p", null, T("about")),
      h("h3", null, "The picture"), say("pic", "lights", "today", "drag"),
      h("h3", null, "The order"), say("rule", "band", "grade"),
      h("h3", null, "The price"), say("fill", "link"),
      ...(dl ? [h("h3", null, "What this page leaves out"), h("ul", null, [...dl.querySelectorAll("dt")].map((t) => h("li", null, h("b", null, t.textContent + ". "), t.nextElementSibling.textContent.replace(/\s+/g, " ").trim())))] : []),
      h("p", null, T("not")),
    ]);
  }

  entry.addEventListener("submit", (e) => {
    e.preventDefault();
    const t = String(input.value || "").trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(t)) {
      status(T("bad-sym"), "unavailable");
      silence(T("bad-sym"));
      input.setAttribute("aria-invalid", "true");
      return;
    }
    input.removeAttribute("aria-invalid");
    st.mode = "build";
    st.fell = null;
    seg(1);
    if (t === st.t && st.ctx) { st.books.clear(); st.setupKey = ""; loadContext(true); return; }
    Object.assign(st, { t, ctx: null, ctxErr: null, expiry: "", back: "", legs: [], urlLegs: null, setup: null, setupKey: "", res: null, mf: null, why: null, moved: false, expNote: null, askedExp: "" });
    if (st.custom) { st.custom = false; st.family = null; st.userFamily = false; }
    else if (st.engineFamily) { st.family = null; st.engineFamily = false; }
    st.books.clear(); st.bookErr.clear(); st.pending.clear();
    loadContext(false);
  });

  readURL();
  const asked = /^#idea=([A-Za-z][A-Za-z0-9.-]{0,9})$/.exec(location.hash);
  if (asked && st.mode === "ideas") { night.sel = asked[1].toUpperCase(); night.pinned = true; }
  el.seg.at = st.mode === "build" ? 1 : 0;
  el.seg.view = UI.segmented("View", [{ label: "Ideas", title: "Tonight's ideas, priced on the stored quotes" }, { label: "Build", title: "Build a position on a name's live book" }], view, el.seg.at);
  $("sgViews").append(el.seg.view);
  $("sgDirC").append(UI.segmented("Direction", [{ label: "All" }, { label: "Up", title: "Structures that gain when the stock rises" }, { label: "Down", title: "Structures that gain when it falls" }, { label: "Flat", title: "Structures that take no side" }], (i) => { st.dir = i; pickBuild(); }, st.dir));
  const basis = UI.segmented("Price legs at", [{ label: "Mid" }, { label: "Fill", title: "The mid plus a quarter of the spread" }, { label: "Natural", title: "The ask on buys, the bid on sales" }], (i) => { st.basis = BASES[i]; price(); paint(); }, BASES.indexOf(st.basis));
  basis.id = "sgBasis";
  $("sgBasisC").append(basis);
  el.seg.vol = UI.segmented("Volatility", [{ label: MINUS + "5 vol", title: "Implied volatility five points lower" }, { label: "Flat", title: "Implied volatility unchanged" }, { label: "+5 vol", title: "Implied volatility five points higher" }], (i) => { st.vol = i; if (shown) { const t = heat(shown), old = $("sgPosB").querySelector(".sg-heat"); if (t && old) old.replaceWith(t); } }, st.vol);
  $("sgInfo").addEventListener("click", about);
  $("sgMore").addEventListener("click", detail);
  $("sgAll").addEventListener("click", allIdeas);
  NARROW.addEventListener("change", () => { el.tiles = ""; paint(); });
  let rz = 0;
  if (window.ResizeObserver) new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (shown) { metas(); trim($("sgPosB")); if (!$("sgTiles").hidden) { if (st.mode === "ideas") pickIdeas(); else pickBuild(); } } }, 90); }).observe($("sgPick"));
  setInterval(() => { if (st.ctx && st.mode === "build") stamp(); }, 30000);
  paint();
  if (st.mode === "build") loadContext(false);
  loadNight();
})();
