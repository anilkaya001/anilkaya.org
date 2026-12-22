(function () {
  "use strict";

  const UI = window.FlowsUI;
  const heroEl = document.getElementById("ftHero");
  if (!UI || !heroEl) return;

  const { h, s, F, glyph, num, clamp, tone, cap, cssVar } = UI;
  const C = UI.chart;
  const { fx1, tw: textW, dateTicks, heightFor, marker: mark, spread: spreadTags } = C;
  const DASH = UI.DASH, MINUS = UI.MINUS, SEP = " " + UI.MID + " ";
  const DEALER_CLAUSE = "on the feed's convention (dealers long calls, short puts)";
  const NOPE_SIGN = { "sign-agrees": "agrees with", "sign-differs": "differs from" };
  const EVENT_WHY = Object.freeze({
    far: "No implied earnings move: the expiries around the report are too far apart.",
    noisy: "No implied earnings move: the report's premium is within the quotes' noise.",
    "no-premium": "No implied earnings move: the options carry no premium for the report.",
  });
  const EVENT_WHY_SHORT = Object.freeze({ far: "expiries far apart", noisy: "within quote noise", "no-premium": "none in the options" });
  const $ = (id) => document.getElementById(id);
  const statusEl = $("ftStatus");
  const gridEl = $("ftGrid");
  const verdictEl = $("ftVerdict");
  const pickerEl = $("ftPicker");
  const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
  const isoOk = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);
  const day = (d) => F.day(d);
  const openTick = (d, mm) => { const o = F.open(d); return o === null ? "+" + mm + "m" : F.tick(o + mm); };
  const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const sgn = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "");
  const K = (k) => (num(k) === null ? DASH : Number.isInteger(k) ? String(k) : Math.abs(k * 10 - Math.round(k * 10)) < 1e-6 ? k.toFixed(1) : k.toFixed(2));
  const ratioP = (v, dp = 0) => (num(v) === null ? DASH : (v * 100).toFixed(dp) + "%");
  const popText = (v) => (num(v) === null || v < 0 || v > 1 ? DASH : v >= 0.995 ? ">99%" : v < 0.005 ? "<1%" : Math.round(v * 100) + "%");
  const sentence = (t) => { const x = str(t); return x ? cap(x) : null; };
  const firstSentence = (t) => (typeof t === "string" ? (t.match(/^.*?[.!?](\s|$)/) || [t])[0].trim() : "");
  function headline(t) {
    const one = firstSentence(t);
    if (one.length <= 120) return [one, one.length];
    const m = one.slice(24).search(/[;:]\s|\s[–—]\s/);
    return m < 0 ? [one, one.length] : [one.slice(0, 24 + m).trim() + ".", 24 + m + 1];
  }
  const STALE_LEAD = "This card describes an earlier session than the last closed one, so every grade is capped at weak.";
  const held = (t) => (UI.lux ? t.replace(/\u2212(?=[$\d])/g, "\u2212\u2060") : t);
  function mute(st, label, height) {
    if (!UI.luxName) return UI.silent(st, label, height);
    const why = String((st && st.reason) || "Nothing was read."), one = UI.luxName.model.sentences(why)[0] || why;
    return h("div", { class: "ln-mute", role: "note", "data-state": (st && st.state) || "unavailable", "aria-label": label + ": " + why, title: one === why ? null : why, style: { "--silent-h": (height || 180) + "px" } }, h("p", null, one));
  }
  const dayed = (t) => (UI.luxName ? t.replace(/\b20\d\d-\d\d-\d\d\b/g, (d) => F.day(d)) : t);
  const typo = (t) => held(dayed(String(t)).replace(/(^|[\s(])-(?=\d)/g, "$1" + MINUS));
  const chipDash = (state) => h("span", { class: "ft-cdash" }, DASH, glyph((UI.STATES[state] || UI.STATES.unavailable).g));
  const dayDiff = (a, b) => Math.round((Date.parse(b.slice(0, 10) + "T00:00:00Z") - Date.parse(a.slice(0, 10) + "T00:00:00Z")) / 864e5);
  const dirTone = (d) => (/^(bull|bullish|up|long)$/i.test(String(d || "")) ? "up" : /^(bear|bearish|down|short)$/i.test(String(d || "")) ? "down" : "flat");
  const dirWord = (t) => (t === "up" ? "Bullish" : t === "down" ? "Bearish" : "Neutral");
  const famWord = (f) => { const t = String(f || "").replace(/-/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : DASH; };

  const STATE = {
    ticker: null, card: null, cardX: null, hist: null, tape: null, neuron: null, quote: null, phase: null,
    meta: null, first: true, hb: null, pxShown: null, beats: 0,
  };

  const ST = (state, reason, word) => ({ state, reason: reason || null, word: word || null });
  const NA = (reason) => ST("unavailable", reason, "Unavailable");
  const OK = ST("ok");
  const isIndex = (card) => !!card && (card.depth === "index" || card.depth === "fund");
  const isDeep = (card) => !!card && (card.depth === "board" || card.depth === "focus" || card.depth === "deepened" || !!engineOf(card));
  const behind = (card) => isoOk(card.sessionDate) && card.sessionDate < UI.freshness.market().expected;
  const etDay = (t) => { const d = new Date(t || NaN); return isNaN(d) ? null : d.toLocaleDateString("en-CA", { timeZone: "America/New_York" }); };
  function joined(x, card) {
    if (!x || typeof x !== "object") return { status: "absent" };
    if (!isoOk(x.sessionDate) || !isoOk(card.sessionDate) || x.sessionDate === card.sessionDate) return x;
    return x.sessionDate < card.sessionDate ? { ...x, off: x.sessionDate } : { status: "absent", off: x.sessionDate, earnings: x.earnings };
  }
  const vwSt = (vw) => UI.partial(vw.views.map((v) => ({ name: v.label, st: v.st })));
  const slot = (l, v) => h("div", { class: "ft-slot" }, h("span", { class: "ft-slot-l" }, l), v);
  const offIndex = (card, sec) => isIndex(card) && sec == null;
  const stOf = (p, what) => UI.stateOf(p, what);
  const okOf = (p) => (p && p.status === "ok" ? p : null);
  const PRE = {};
  for (const [w, ks] of [["option chain leg", "ivSurface skewTerm topContracts aggressor"], ["per-name deep feeds", "darkpool oiDeltas volContext"], ["market-wide join", "marketRank"],
    ["hedging stage", "variation"], ["score overlay", "scoreOverlay premiumTrack"], ["congress read", "congress"], ["gamma roll-off", "calendar"], ["gamma surface", "surface"],
    ["second-order greeks", "vanna charm deltaExposure"], ["displacement read", "displacement"], ["priced move", "pricedMove"]]) for (const k of ks.split(" ")) PRE[k] = "the " + w;
  function panelSt(card, key, what) {
    const P = (card && card.panels) || {};
    if (!Object.prototype.hasOwnProperty.call(P, key)) {
      const wave = PRE[key];
      return ST("unavailable", wave ? "This card was built before " + wave + " shipped, so it carries no " + (what || key) + "." : "The card carries no " + (what || key) + " for this name.");
    }
    return stOf(P[key], what);
  }
  const xSt = (sec, what) => {
    const X = STATE.cardX;
    if (X && X.status === "pending") return ST("pending", X.loading ? "Loading this name's dossier." : "Publishes with tonight's run.");
    if (!X || X.status === "absent" || X.status === "unavailable") return NA(X && X.off ? "Built for " + day(X.off) + ", not this card's session." : X && X.reason === "store" ? "The store could not be read." : "Not built for this name.");
    if (!sec || typeof sec !== "object") return ST("unavailable", "This name's dossier carries no " + what + ".");
    const why = STATE.cardX.why || {};
    const code = sec.why || sec.code || sec.reason || null;
    const said = code && why[code] ? why[code] : code && FLOW_CODES[code] ? FLOW_CODES[code] : typeof sec.reason === "string" && sec.reason.length > 12 ? sec.reason : null;
    if (sec.status === "ok" || sec.status === "thin") return OK;
    if (sec.status === "stale") return ST("stale", sentence(said) || "The feed dated this read to another session.");
    if (sec.status === "quiet") return ST("quiet", sentence(said) || "Read, with nothing to report.");
    if (sec.status === "unreadable" || sec.status === "unshaped") return ST("withheld", sentence(said) || FLOW_CODES.malformed);
    if (sec.status === "pending") return ST("pending", sentence(said) || "Not computed yet.");
    return ST("unavailable", sentence(said) || "Not measured this run.");
  };
  const T = (k) => { const n = document.querySelector('#ftCopy [data-k="' + k + '"]'); return n ? n.textContent.replace(/\s+/g, " ").trim() : ""; };
  const FLOW_CODES = new Proxy({}, { get: (_, k) => T("fc-" + k) || undefined });

  const numOr = (...vs) => { for (const v of vs) if (num(v) !== null) return v; return null; };
  function candlesOf(card) {
    const c = card.panels && card.panels.context;
    if (!c || !Array.isArray(c.candles)) return [];
    const keys = Array.isArray(c.candleKeys) ? c.candleKeys : ["date", "open", "high", "low", "close", "volume"];
    const ix = (k) => keys.indexOf(k);
    return c.candles.filter((r) => Array.isArray(r) && isoOk(r[ix("date")]) && num(r[ix("close")]) !== null)
      .map((r) => ({ d: r[ix("date")], o: r[ix("open")], h: r[ix("high")], l: r[ix("low")], c: r[ix("close")], v: r[ix("volume")] }))
      .sort((a, b) => (a.d < b.d ? -1 : 1));
  }
  function spotOf(card) {
    const P = (card && card.panels) || {};
    const pick = (p) => (p && p.status === "ok" ? num(p.spot) : null);
    const c = candlesOf(card);
    return numOr(pick(P.pricedMove), pick(P.levels), pick(P.gamma), card.engine && card.engine.spot, c.length ? c[c.length - 1].c : null, card.u && card.u.px);
  }
  function levelsOf(card) {
    const L = card.panels && card.panels.levels;
    const out = {};
    if (L && L.status === "ok" && Array.isArray(L.levels)) {
      for (const l of L.levels) {
        if (!l || num(l.px) === null) continue;
        const kind = l.kind === "zero_gamma" ? "gamma_flip" : l.kind;
        if (kind === "gamma_flip" && out.gamma_flip && l.kind !== "zero_gamma") continue;
        out[kind] = { ...l, kind };
      }
    }
    if (!out.gamma_flip && num(card.gammaFlip) !== null) out.gamma_flip = { kind: "gamma_flip", label: "Gamma flip", px: card.gammaFlip };
    if (!out.gamma_flip && num(card.zeroGamma) !== null) out.gamma_flip = { kind: "gamma_flip", label: "Zero-gamma level", px: card.zeroGamma };
    return out;
  }
  const flipCount = (L) => {
    const n = L && L.zeroGamma ? num(L.zeroGamma.count) : null;
    return n === null || n < 1 ? "" : n === 1 ? " · only sign change within ±15%" : " · nearest to spot of " + n + " sign changes within ±15%";
  };
  const levelList = (card) => Object.values(levelsOf(card)).filter((l) => C.LEVELS[l.kind]);
  const LVL_KEY = { gamma_flip: ["--lvl-flip", "dia", "Flip"], call_wall: ["--lvl-call", "dot", "Call wall"], put_wall: ["--lvl-put", "dot", "Put wall"], max_pain: ["--lvl-pain", "dia", "Max pain"] };
  const atrOf = (card) => numOr(card.atr, card.panels && card.panels.levels && card.panels.levels.atr, card.engine && card.engine.atr);


  function leadOf(p) { return p && p.lead && typeof p.lead.say === "string" ? p.lead.say : null; }
  function notesOf(p, keys) { return (keys || ["note", "relation", "reads", "bandNote", "unit"]).map((k) => (p && typeof p[k] === "string" ? p[k] : null)).filter(Boolean); }
  function reasonOf(st) { return st && st.state !== "ok" ? st.reason : null; }

  function info(label, build) { return UI.infoButton(label, build); }
  function tag(text, o) { return UI.tag(text, o); }
  function metric(label, value, o) { return UI.metric(label, value, o); }
  const fx = (v, dp, signed) => (num(v) === null ? DASH : signed ? F.signed(v, dp) : (v < 0 ? MINUS : "") + Math.abs(v).toFixed(dp));
  function mets(list, o) { const el = UI.metrics(list.filter(Boolean), o); el.dataset.n = String(el.childElementCount); return el; }
  function keyOf(c, shape, label) { return UI.key(c, shape, label); }
  function dashKey(c, label) { const k = UI.key(c, "ln", label); k.firstChild.classList.add("ft-dash"); return k; }
  const fadeG = (d, p) => s("g", { class: "fade", style: { "--delay": d + "ms" } }, p);
  const netKeys = () => [keyOf("--up-mark", "", "Net bought"), keyOf("--down-mark", "", "Net sold")];
  function legend(keys) { return UI.legend(keys.filter(Boolean)); }

  function freshNote(sec) {
    if (!sec || sec.sameSession !== false) return null;
    return "The feed dated this read " + (sec.asOf || "to another session") + ", not the session the card describes.";
  }

  const SESSIONS = (n) => n + (n === 1 ? " session" : " sessions");
  const POINTS = (n) => (Math.abs(n) === 1 ? " score point" : " score points");
  const NAMES = (n) => n + (n === 1 ? " name" : " names");
  const CROSSING = {
    cleared: "Cleared the dead band — this name became actionable this session.",
    faded: "Faded into the dead band — the exit signal.",
    flipped: "Flipped sign — outside the band at both ends, on opposite sides.",
  };

  function changeFrom(join) {
    if (join === undefined || join === null) {
      return { status: "unavailable", reason: "this card was built before the score overlay existed, so it carries no score history to measure a move against" };
    }
    if (join.status !== "ok") {
      return { status: join.status === "quiet" ? "quiet" : "unavailable",
        reason: join.reason || (join.status === "quiet" ? "the score archive and this card's price window share no session" : "the score history for this name was not published on this card") };
    }
    const rows = Array.isArray(join.rows) ? join.rows : [];
    const scored = [];
    for (let i = 0; i < rows.length; i++) if (num(rows[i] && rows[i].score) !== null) scored.push(i);
    if (!scored.length) return { status: "quiet", reason: "not one of the " + rows.length + " sessions this card shares with the score archive carries a score for this name" };
    const window = { sessions: rows.length, from: rows[0].d, to: rows[rows.length - 1].d, scored: scored.length };
    const iAt = scored[scored.length - 1];
    const at = { i: iAt, d: rows[iAt].d, score: num(rows[iAt].score) };
    const stale = rows.length - 1 - iAt;
    let prior = null, d1 = null;
    if (scored.length >= 2) {
      const iPrior = scored[scored.length - 2];
      prior = { i: iPrior, d: rows[iPrior].d, score: num(rows[iPrior].score) };
      d1 = { v: at.score - prior.score, gap: iAt - iPrior, from: prior.d, to: at.d };
    }
    let run = 0, runBroken = false, runCapped = false;
    if (at.score !== 0) {
      const sign = at.score < 0 ? -1 : 1;
      let i = iAt;
      for (;;) {
        run++;
        if (i === 0) { runCapped = true; break; }
        const prevV = num(rows[i - 1].score);
        if (prevV === null) { runBroken = true; break; }
        if ((prevV < 0 ? -1 : prevV > 0 ? 1 : 0) !== sign) break;
        i--;
      }
    }
    let hi = null, hiAt = null, lo = null, loAt = null;
    for (const i of scored) {
      const v = num(rows[i].score);
      if (hi === null || v > hi) { hi = v; hiAt = rows[i].d; }
      if (lo === null || v < lo) { lo = v; loAt = rows[i].d; }
    }
    const band = num(join.deadBand);
    const bandKnown = band !== null && band >= 0;
    const insideOf = (v) => Math.abs(v) <= band;
    let cross = null;
    if (bandKnown && prior) {
      const wasIn = insideOf(prior.score), isIn = insideOf(at.score);
      if (wasIn && !isIn) cross = "cleared";
      else if (!wasIn && isIn) cross = "faded";
      else if (!wasIn && !isIn && Math.sign(prior.score) !== Math.sign(at.score)) cross = "flipped";
    }
    return { status: "ok", window, at, prior, d1, stale, run, runBroken, runCapped, ext: { hi, hiAt, lo, loAt },
      band: bandKnown ? band : null, inside: bandKnown ? insideOf(at.score) : null, cross, crossKnown: bandKnown && !!prior };
  }

  function changeLines(chg) {
    if (chg.status !== "ok") return { lead: (chg.status === "quiet" ? "Nothing to report — " : "Unavailable — ") + chg.reason + ".", lines: [] };
    const signed = (v) => sgn(v) + Math.abs(v);
    const lines = [];
    const stale = chg.stale > 0 ? "This reading is " + SESSIONS(chg.stale) + " old: the newest session in the joined window is " + chg.window.to + " and it carries no score for this name. The newest score below is " + chg.at.d + "." : null;
    if (chg.cross) lines.push(CROSSING[chg.cross]);
    else if (chg.crossKnown) lines.push(chg.inside ? "No crossing — inside the dead band at both ends." : "No crossing — outside the dead band at both ends, on the same side.");
    else lines.push(chg.band === null ? "No dead band was published on this card, so whether this move crossed one cannot be stated — it is unknown, not absent." : "Only one session in this window carries a score for this name, so there is no crossing to state.");
    let lead;
    if (chg.d1) {
      lead = signed(chg.d1.v) + (chg.d1.v === 0 ? POINTS(chg.d1.v) + " — unchanged since " : POINTS(chg.d1.v) + " since ") + chg.d1.from + ", " + SESSIONS(chg.d1.gap) + " earlier" +
        (chg.d1.gap === 1 ? ". " : " — this name carries no score for the " + SESSIONS(chg.d1.gap - 1) + " in between, so whether the move came in one night or two is not known. ") +
        "It stands at " + signed(chg.at.score) + " on " + chg.at.d + ".";
    } else {
      lead = signed(chg.at.score) + POINTS(chg.at.score) + " on " + chg.at.d + ". No earlier session in this window carries a score for this name, so there is no move to state — which is not a move of zero.";
    }
    if (chg.run === 0) lines.push("The newest score is exactly zero — the centre of the dead band, which is a reading this pipeline assigns and not an absence.");
    else {
      const side = chg.at.score < 0 ? "bearish" : "bullish";
      lines.push((chg.runCapped ? "At least " : "") + chg.run + (chg.run === 1 ? " scored session" : " consecutive scored sessions") + " on the " + side + " side" +
        (chg.runCapped ? ", which is as far back as this card's own window reaches — the run may be older." : chg.runBroken ? ", counted back to a session this name carries no score for. The run is not stepped over that gap: continuity nobody measured is not continuity." : "."));
    }
    lines.push("Derived from the " + SESSIONS(chg.window.sessions) + " between " + chg.window.from + " and " + chg.window.to + " that this card's price window shares with the score archive, " + chg.window.scored + " of which carry a score for this name.");
    return { lead: stale ? stale + " " + lead : lead, lines };
  }

  function convMath(card) {
    const c = card.conv || {};
    const w = c.weights;
    if (!w || num(card.conviction) === null) return null;
    const terms = [["agreement", c.agreement], ["coverage", c.coverage], ["persistence", c.persistence]];
    if (terms.some(([k, v]) => num(v) === null || num(w[k]) === null)) return null;
    const raw = terms.reduce((a, [k, v]) => a + w[k] * v, 0);
    if (Math.round(raw * 100) !== card.conviction) return null;
    return "Agreement " + card.conviction + " = " + terms.map(([k, v]) => Math.round(w[k] * 100) + "% × " + k + " " + Math.round(v * 100)).join(" + ") +
      ". Agreement is a COUNT of families on the score's side, so it steps rather than slides, and two nearby values can differ by a whole axis.";
  }

  const FAMS = [["F", "Flow", true], ["P", "Positioning", true], ["D", "Path", true], ["V", "Volatility", false], ["O", "Quality", false]];
  const legacyFam = (card, k) => (k === "V" || k === "O") && (num(card.v) === null ? 1 : card.v) < 2;
  const famOf = (card, k) => (legacyFam(card, k) ? null : num((card.fam || {})[k]));
  const famFacts = (card) => FAMS.map(([k, l, sg]) => [l, legacyFam(card, k) ? "withheld on a card built before it was a gauge" : famOf(card, k) === null ? (k === "P" ? "not scored" : "no reading") : F.num(card.fam[k], sg)]);
  const convFacts = (card) => { const c = card.conv || {}; return [["Agreement", F.pct(c.agreement, 0)], ["Coverage", F.pct(c.coverage, 0)], ["Persistence", F.pct(c.persistence, 0)], ["Breadth", num(c.breadth) === null ? null : String(c.breadth)], ["Quality gate on score", num(c.gate) === null ? null : c.gate.toFixed(2)]]; };

  function ivRankOf(card) {
    const pm = (card.panels || {}).pricedMove;
    if (!pm || pm.status !== "ok" || !Object.prototype.hasOwnProperty.call(pm, "ivRank") || pm.ivRank === null || pm.ivRank === undefined) {
      return { v: null, st: ST("unavailable", "The priced-move panel published no IV rank for this name, so its place in its own year is not stated rather than stated as the bottom of it.") };
    }
    const v = num(pm.ivRank);
    if (v === null || v < 0 || v > 1) return { v: null, st: ST("withheld", "This card publishes pricedMove.ivRank as " + String(pm.ivRank) + ", and this line reads that field as a fraction of one. A value outside zero to one is in some other unit, so the rank is withheld rather than multiplied by a hundred and printed.") };
    return { v, st: OK };
  }

  const RICHNESS_LINE = 0.1;
  function richnessRel(pm) {
    const iv = num(pm.iv30), rf = num(pm.rvForward);
    if (pm.richnessFrom === "forward" && iv !== null && rf !== null && rf > 0) return (iv - rf) / rf;
    const trailing = num(pm.vrpTrailing) !== null ? num(pm.vrpTrailing) : num(pm.vrp);
    const rv = num(pm.rv30);
    if (trailing === null || rv === null || !(rv > 0)) return null;
    return trailing / rv;
  }
  function richnessBand(pm) {
    const stored = typeof pm.richness === "string" && pm.richness ? pm.richness : null;
    if (stored !== null && stored !== "rich" && stored !== "cheap" && stored !== "fair") return stored;
    const rel = richnessRel(pm);
    if (rel === null) return stored;
    return rel >= RICHNESS_LINE ? "rich" : rel <= -RICHNESS_LINE ? "cheap" : "fair";
  }

  function rankByDate(card) {
    const vc = (card.panels || {}).volContext;
    const rows = vc && vc.ivRank && Array.isArray(vc.ivRank.rows) ? vc.ivRank.rows.filter((r) => isoOk(r.date) && num(r.rank1y) !== null) : [];
    if (!rows.length) return null;
    return rows.slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  }

  function keyStats(card) {
    const S = spotOf(card);
    const atr = atrOf(card);
    const L = card.panels && card.panels.levels;
    const rows = [["Spot", S === null ? null : "$" + F.px(S)], ["ATR", atr === null ? null : "$" + F.px(atr)]];
    const lvls = L && L.status === "ok" && Array.isArray(L.levels) ? L.levels : [];
    for (const l of lvls) {
      if (num(l.px) === null) continue;
      rows.push([l.label || l.kind, "$" + F.px(l.px) + (num(l.distAtr) !== null ? " · " + sgn(l.distAtr) + Math.abs(l.distAtr).toFixed(2) + " ATR" : "") + (l.edge ? " (" + (l.note || "window edge") + ")" : "") + (l.kind === "zero_gamma" ? flipCount(L) : "")]);
    }
    if (!lvls.some((l) => l.kind === "strike_sum_crossing")) rows.push(["Strike-sum crossing", num(card.strikeSumCrossing) !== null ? "$" + F.px(card.strikeSumCrossing) : "— quiet: the strike ladder's running sum does not change sign over the strikes read"]);
    if (!lvls.some((l) => l.kind === "zero_gamma")) rows.push(["Zero-gamma level", num(card.zeroGamma) !== null ? "$" + F.px(card.zeroGamma) : "— unavailable: the card carries no chain profile, or its profile changes no sign within ±15% of spot"]);
    const pm = (card.panels || {}).pricedMove;
    if (pm && pm.status === "ok") rows.push([num(pm.movePerc) !== null ? "Priced move over " + spanSaid(pm) : "Priced move, " + (num(pm.sessions) || 10) + " sessions, one s.d.", num(pm.movePerc) !== null ? "±" + F.pct(pm.movePerc) : num(pm.impliedMove) !== null ? "±" + F.pct(pm.impliedMove) : null]);
    const rk = rankByDate(card);
    const vc = (card.panels || {}).volContext;
    const why = !vc ? "the card predates the volatility context panel" : vc.status !== "ok" ? String(vc.reason || vc.note || "the volatility context was not published").replace(/\.$/, "") : !vc.ivRank || vc.ivRank.status !== "ok" ? String((vc.ivRank && (vc.ivRank.reason || vc.ivRank.note)) || "no ranked session on the card").replace(/\.$/, "") : "no ranked session on the card";
    rows.push(["IV rank", rk ? rk.rank1y + "% · " + rk.date : "— unavailable: " + why]);
    return rows;
  }

  const RANGES = [["1M", 21], ["3M", 63], ["6M", 126], ["1Y", 252]];
  let rangePick = 0;

  function liveQuote() {
    const q = STATE.quote;
    if (!q || q.status !== "ok" || num(q.price) === null) return null;
    const t = Date.parse(q.readAt);
    if (STATE.phase !== "rth" || !Number.isFinite(t) || Date.now() - t > 3 * 60 * 1000) return null;
    return q;
  }
  function pricePoint(card) {
    const S = spotOf(card);
    const lq = liveQuote();
    if (lq) return { px: lq.price, prev: numOr(lq.prevClose, S !== null && card.sessionDate === UI.freshness.market().expected ? S : null), live: true, readAt: lq.readAt };
    const T = UI.luxName ? UI.luxName.now(card) : null;
    if (T) return { px: T.px, prev: T.prev, live: false, late: T, readAt: new Date(T.at).toISOString() };
    const q = quoteOf();
    if (q && (card.lite || behind(card))) return { px: q.price, prev: num(q.prevClose), live: false, close: true, readAt: q.readAt, day: closeDay(q) };
    const ctx = (card.panels || {}).context || {};
    const c = candlesOf(card);
    const ch = ctx.status === "ok" ? num(ctx.changePct) : card.u ? num(card.u.chg) : null;
    const prev = S !== null && ch !== null ? S / (1 + ch) : c.length > 1 ? c[c.length - 2].c : null;
    return { px: S, prev, live: false, readAt: null };
  }
  function closeDay(q) {
    const d = etDay(q.tapeTime), lc = STATE.lastClosed;
    return d && STATE.phase !== "rth" && isoOk(lc) && d > lc ? lc : d;
  }
  function quoteOf() { const q = STATE.quote; return q && q.status === "ok" && num(q.price) !== null ? q : null; }

  let calDays = null;
  function sessionDays() {
    if (calDays) return calDays;
    const el = document.getElementById("ftCal");
    const read = (k) => (el && el.dataset[k] ? el.dataset[k].split(",").filter(isoOk) : []);
    calDays = [...new Set(read("past").concat(read("sessions")))].sort();
    return calDays;
  }
  function sessionsBehind(from, to) {
    const days = sessionDays();
    const j = days.indexOf(to);
    if (j < 0 || !days.length) return null;
    if (from < days[0]) return { n: j + 1, more: true };
    const i = days.indexOf(from);
    return i < 0 || i > j ? null : { n: j - i, more: false };
  }
  function ageWords(card, expected, meta) {
    const d = card.sessionDate, gap = sessionsBehind(d, expected);
    const span = gap === null ? "behind" : (gap.more ? "at least " : "") + gap.n + (gap.n === 1 ? " session" : " sessions") + " behind";
    const known = !!meta && isoOk(meta.sessionDate), landed = known && meta.sessionDate >= expected;
    const why = !known ? "" : !landed && meta.sessionDate > d ? " The run for " + meta.sessionDate + " did not rebuild this card, and the run for " + expected + " has not published yet."
      : !landed ? " The run for " + expected + " has not published yet, so this is the newest full read of the name."
      : card.depth === "deepened" ? " The run for " + expected + " did not land a new read of this name, so the read of " + d + " is kept until one does."
      : " The run for " + expected + " did not rebuild this card, so the card of " + d + " is kept.";
    return "Stale: every figure on this page is from the session of " + d + ", " + span + " the last completed session, " + expected + "." + why;
  }

  function staleState(card) {
    const m = UI.freshness.market();
    const out = [];
    if (isoOk(card.sessionDate) && card.sessionDate < m.expected) out.push(ST("stale", ageWords(card, m.expected, STATE.meta)));
    const meta = STATE.meta;
    if (meta && meta.sessionDate === card.sessionDate && Date.parse(meta.generatedAt) > Date.parse(card.generatedAt)) {
      out.push(ST("stale", "This card was built by an earlier run of the " + card.sessionDate + " session (" + F.stamp(card.generatedAt) + ") than the boards it sits under (" + F.stamp(meta.generatedAt) + "), so it can describe a board this name is no longer on."));
    }
    return out;
  }

  const heroName = (card) => (UI.asset && UI.asset.name(card.ticker)) || card.nm || card.sector || "";

  function heroIdentity(card, sub) {
    const A = UI.asset;
    if (!A) return;
    const head = $("ftHeroT");
    const old = head.parentNode.querySelector(":scope > .ui-logo");
    if (!old || old.dataset.t !== card.ticker) {
      const logo = A.mark(card.ticker, { size: 40 });
      if (old) old.replaceWith(logo); else head.before(logo);
    }
    A.load().then(() => {
      if (STATE.card !== card || !sub.isConnected) return;
      sub.replaceChildren(...[heroName(card), kindTag(card)].filter(Boolean)); sub.title = heroName(card);
    });
  }

  function renderHero(card) {
    heroEl.hidden = false;
    heroEl.classList.remove("is-loading");
    const P = card.panels || {};
    const pm = okOf(P.pricedMove) || {};
    $("ftHeroT").textContent = card.ticker;
    const sub = $("ftHeroSub");
    sub.replaceChildren(...[heroName(card), kindTag(card)].filter(Boolean)); sub.title = heroName(card);
    heroIdentity(card, sub);
    renderFlags(card);
    paintPrice(card, true);
    renderChips(card, pm);
  }

  function kindTag(card) {
    const k = card.depth === "fund" || /etf/i.test(card.type || "") ? "ETF" : card.depth === "index" ? "Index" : /adr/i.test(card.type || "") ? "ADR" : null;
    return k ? tag(k) : null;
  }
  function staleChip(card, st) {
    const b = UI.stateButton(st, "Session");
    b.classList.add("ft-stale");
    b.append(h("span", null, "Stale"), h("b", null, day(card.sessionDate)));
    const gap = sessionsBehind(card.sessionDate, UI.freshness.market().expected);
    b.setAttribute("aria-label", "Stale: session " + day(card.sessionDate) + (gap ? ", " + (gap.more ? "at least " : "") + gap.n + (gap.n === 1 ? " session" : " sessions") + " behind" : ""));
    return b;
  }
  function renderFlags(card) {
    const flags = $("ftHeroFlags");
    flags.replaceChildren(...staleState(card).map((st, i) => (i === 0 && behind(card) ? staleChip(card, st) : UI.stateButton(st, "Session"))),
      info("this name", () => ({
        title: card.ticker + (card.nm ? SEP + card.nm : ""), asOf: "Session " + card.sessionDate,
        lead: "The dossier the post-close pipeline published for this name; during the session only price is re-read live.",
        facts: keyStats(card).concat([["Sector", card.sector || null], ["Depth", card.depth || null], ["Built", F.time(card.generatedAt)]]),
      })));
  }

  const PX = { key: null, mode: null };
  const put = (n, text) => { if (n.textContent !== text) n.textContent = text; };
  const liveInfo = () => ({ title: "Live price", state: "live", asOf: F.time(PX.pp.readAt),
    lead: "Re-read from the feed's live quote while the session is open. Every other reading on this page is the session's, as the card published it.",
    facts: [["Last", F.px(PX.q.price)], ["Previous close", F.px(PX.q.prevClose)], ["Session open", F.px(PX.q.open)], ["High", F.px(PX.q.high)], ["Low", F.px(PX.q.low)], ["Print time", PX.q.tapeTime ? F.time(PX.q.tapeTime) : null], ["Card close", F.px(PX.S)]] });
  const lateInfo = () => ({ title: "Last read", asOf: F.time(PX.pp.readAt), lead: "The feed\u2019s price at the site\u2019s last read of this session.", facts: [["Last", F.px(PX.pp.px)], ["Previous close", F.px(PX.pp.prev)], ["Card close", F.px(PX.S)]] });
  const closeInfo = () => ({ title: "Close", asOf: F.time(PX.pp.readAt), lead: "The feed's last price, which can include trades after the regular session closed. The session close is the figure below as Card close. Every other figure on this page is from the session of " + PX.card.sessionDate + ".",
    facts: [["Last", F.px(PX.q.price)], ["Previous close", F.px(PX.q.prevClose)], ["Card close", F.px(PX.S)]] });
  const readInfo = () => ({ title: "Last read", asOf: F.time(PX.at),
    lead: PX.q ? "The feed's quote as last read; the market is not in its regular session, so the dossier stays on the session close." : PX.rp.note,
    facts: [["Last read", F.px(PX.lastPx)], ["Session close", F.px(PX.S)], ["Source", PX.q ? "live quote" : PX.rp.source], ["Basis", PX.q ? null : PX.rp.spotBasis], ["Previous close", PX.q ? F.px(PX.q.prevClose) : null]] });
  const cell = (tag) => h(tag, { "data-c": "" });
  const LAST = {
    live: () => [h("span", { class: "ft-live" }, glyph("live")), cell("span"), info("the live price", liveInfo)],
    late: () => [h("i", { class: "ln-on", "aria-hidden": "true" }), cell("span"), cell("span"), info("the last read price", lateInfo)],
    close: () => [glyph("closed"), h("span", null, "Close"), cell("b"), cell("span"), info("the close", closeInfo)],
    close0: () => [glyph("closed"), h("span", null, "Close"), info("the close", closeInfo)],
    read: () => [glyph("closed"), h("span", null, "Last print"), cell("b"), cell("span"), cell("span"), info("the last read price", readInfo)],
    none: () => [],
  };

  function paintPrice(card, first) {
    const pp = pricePoint(card);
    const text = F.px(pp.px);
    const chg = pp.px !== null && pp.prev !== null ? pp.px - pp.prev : null;
    const pct = chg !== null && pp.prev ? chg / pp.prev : null;
    const t = pct === null ? "flat" : tone(pct);
    const S = spotOf(card);
    const q = quoteOf();
    const rp = card.readPx && num(card.readPx.px) !== null ? card.readPx : null;
    const mode = pp.live ? "live" : pp.late ? "late" : pp.close ? (pp.day ? "close" : "close0") : (q || rp) && S !== null ? "read" : "none";
    const lastPx = mode === "read" ? (q ? q.price : rp.px) : null;
    const at = mode === "read" ? (q ? q.readAt : rp.readAt) : pp.readAt;
    const d = mode === "read" ? lastPx / S - 1 : null;
    const same = mode === "read" && S !== null && Math.abs(lastPx - S) < 0.005;
    const dTone = same ? "flat" : tone(d, 0.00005);
    const chgText = chg === null ? null : F.signed(chg, 2) + "  " + F.pct(pct, 2, true);
    const chgLabel = chg === null ? null : (pp.live || pp.late ? "Change against the previous close " : "Session change ") + F.px(chg) + ", " + F.pct(pct, 2, true);
    const cells = mode === "live" ? [F.time(at)] : mode === "late" ? [F.time(at), pp.late.was + " close " + F.px(S)] : mode === "close" ? [day(pp.day), S !== null && pp.px !== null && Math.abs(pp.px - S) >= 0.005 ? "Session close " + F.px(S) : ""] : mode === "read" ? [F.px(lastPx), same ? "same as close" : F.pct(d, 2, true) + (UI.lux ? "" : " vs session close"), F.time(at)] : [];
    const key = [text, mode, t, chgText, chgLabel, dTone, ...cells].join("\n");
    Object.assign(PX, { card, pp, q, S, rp, lastPx, at });
    const fresh = !$("ftPxV") || STATE.pxShown === null;
    if (!fresh && key === PX.key) return;
    PX.key = key;
    if (fresh) {
      $("ftPx").replaceChildren(h("span", { class: "ft-pxv", id: "ftPxV" }), h("span", { id: "ftChg" }));
      UI.roll($("ftPxV"), text, pp.prev !== null && first && STATE.first ? F.px(pp.prev) : null, first && STATE.first);
      PX.mode = null;
    } else if (STATE.pxShown !== text) {
      UI.roll($("ftPxV"), text, STATE.pxShown, true);
    }
    STATE.pxShown = text;
    const chgEl = $("ftChg"), cap = chgEl.firstElementChild;
    if (chg === null) { if (!cap || !cap.classList.contains("ui-dash")) chgEl.replaceChildren(UI.dash(ST("unavailable", "The card carries no previous close to measure a change against."), "Change")); }
    else if (cap && cap.classList.contains("ui-capsule") && cap.dataset.tone === t) { put(cap.lastChild, chgText); if (cap.getAttribute("aria-label") !== chgLabel) cap.setAttribute("aria-label", chgLabel); }
    else chgEl.replaceChildren(UI.capsule(chgText, { tone: t, label: chgLabel }));
    const last = $("ftLast");
    if (last.hidden !== (mode === "none")) last.hidden = mode === "none";
    if (mode !== PX.mode) {
      const open = last.querySelector('[aria-expanded="true"]'), f = document.activeElement;
      if (open) UI.closeInfo();
      PX.mode = mode;
      last.replaceChildren(...LAST[mode]());
      const b = open && (!f || f === document.body || $("fxPop").contains(f)) ? last.querySelector(".ui-info") : null;
      if (b) b.focus({ preventScroll: true });
    }
    put($("ftAsOf"), (mode === "close" || mode === "close0") && pp.readAt ? "as of " + F.time(pp.readAt) : "");
    const slots = last.querySelectorAll("[data-c]");
    cells.forEach((c, i) => put(slots[i], c));
    if (mode === "read" && slots[1].dataset.tone !== dTone) slots[1].dataset.tone = dTone;
  }

  function renderChips(card, pm) {
    const reg = card.regime || {};
    const gl = reg.label === "short" ? "short" : reg.label === "long" ? "long" : null;
    const score = num(card.score);
    const ivr = ivRankOf(card);
    const im = num(pm.impliedMove);
    const cx = STATE.cardX && okOf(STATE.cardX.gex);
    const gate = score === null && card.gate && isoOk(card.gate.earnings) ? card.gate : null;
    const tell = {
      score: () => ({ title: "Options score", lead: score === null ? "No score was published on this card." : card.ticker + " scores " + F.signed(score) + " of ±100 this session, with agreement " + (num(card.conviction) === null ? DASH : card.conviction) + " of 100.",
        facts: famFacts(card), notes: ["Flow and Path are blended, then scaled by the Quality gate.", "Sector and size are then taken out of the result.", "So the rows do not add up to the score.", "Volatility is context, not part of the score.", "Agreement is a separate number."] }),
      agreement: () => ({ title: "Agreement", lead: "How far the families agree, how much of the card was measured, and how long the flow persisted.", facts: convFacts(card), notes: [convMath(card)] }),
      gamma: () => ({ title: "Dealer gamma", lead: gl ? "Dealers are " + gl + " gamma " + DEALER_CLAUSE + ": their hedging " + (gl === "short" ? "buys rallies and sells dips, which amplifies moves." : "sells rallies and buys dips, which dampens moves.") : "No regime reading on this card.",
        facts: [["Book γ per 1%", F.money(reg.bookGamma, true)], ["Added today per 1%", F.money(numOr(reg.flowGamma, reg.netGamma), true)], ["Read from", reg.labelFrom || null], ["Zero crossings", num(reg.crossings) === null ? null : String(reg.crossings)], ["Zero-gamma level", card.panels.levels && card.panels.levels.zeroGamma && num(card.panels.levels.zeroGamma.px) !== null ? F.px(card.panels.levels.zeroGamma.px) + flipCount(card.panels.levels) : null],
          ["1Y z", cx && num(cx.z) !== null ? F.signed(cx.z, 2) : null], ["Same sign for", cx && num(cx.persist) !== null ? SESSIONS(cx.persist) : null], ["Long share of the year", cx ? F.pct(cx.longShare, 0) : null]],
        notes: ["The zero-gamma level is open-interest dealer gamma re-priced at each hypothetical spot, each contract at its own volatility and expiry, assuming dealers long calls and short puts."] }),
      iv: () => ({ title: "IV rank", state: ivr.st.state === "ok" ? null : ivr.st.state, lead: ivr.st.state === "ok" ? "IV rank, " + Math.round(ivr.v * 100) + " of 100: where today sits between its 1-year low and high. The feed does not document which tenor of implied volatility it ranks." : ivr.st.reason,
        facts: [["IV 30d", F.pct(numOr((okOf((STATE.cardX || {}).cone) || {}).iv30, pm.iv30))], ["Momentum", num(pm.ivMomentum) === null ? null : F.pts(pm.ivMomentum) + " pts"]] }),
    };
    if (UI.luxName) {
      const spare = card.panels.levels && card.panels.levels.zeroGamma ? num(card.panels.levels.zeroGamma.atSpot) : null;
      UI.luxName.strip($("ftChips"), card, STATE.cardX, STATE.hist, {
        score: () => { const a = tell.score(), b = tell.agreement(); return { ...a, facts: a.facts.concat(b.facts), notes: a.notes.concat(b.notes) }; },
        iv: () => { const a = tell.iv(); return { title: "Implied volatility, 30 days", facts: [["IV rank", ivr.v === null ? null : F.pct(ivr.v, 0).slice(0, -1) + " of 100"], ["Change on the day", a.facts[1][1]]] }; },
        gex: () => { const a = tell.gamma(); return { ...a, facts: [["Whole chain, the feed's figure", cx ? F.money(cx.usd1pct, true) : null], ["Strikes on this card", F.money(reg.bookGamma, true)], ["Chain re-priced at spot", spare === null ? null : F.money(spare, true)]].concat(a.facts.slice(1)) }; },
        flip: () => { const a = tell.gamma(); return { ...a, facts: [["Strikes on this card, per 1%", F.money(reg.bookGamma, true)], ["Chain re-priced at spot", spare === null ? null : F.money(spare, true)]].concat(a.facts.slice(1)) }; },
      });
      return;
    }
    const chipList = [
      gate ? UI.gaugeChip({ icon: "cal", color: "--lvl-flip", value: day(gate.earnings), label: "Earnings", info: () => ({ title: "Earnings gate", lead: card.ticker + " reports " + gate.earnings + ", inside the earnings gate, so this session carries no score." }) }) :
      isIndex(card) && score === null ? null : UI.gaugeChip({ diverging: score, value: score === null ? chipDash("unavailable") : F.signed(score), label: "Score", tone: tone(score),
        info: tell.score }),
      isIndex(card) && num(card.conviction) === null ? null : UI.gaugeChip({ ring: num(card.conviction) === null ? null : card.conviction / 100, color: "--label-1", value: num(card.conviction) === null ? chipDash("unavailable") : String(card.conviction), label: "Agreement",
        info: tell.agreement }),
      UI.gaugeChip({ icon: "gamma", color: gl === "short" ? "--g-short-ink" : "--g-long-ink", value: gl ? (gl === "short" ? MINUS : "+") + "γ" : chipDash("unavailable"), label: "Dealer γ", tone: gl,
        info: tell.gamma }),
      UI.gaugeChip({ ring: ivr.v, color: "--s-blue", value: ivr.v === null ? chipDash(ivr.st.state) : String(Math.round(ivr.v * 100)), label: "IV rank",
        info: tell.iv }),
      UI.gaugeChip({ icon: "levels", color: "--accent-soft", value: im === null ? chipDash(stOf(card.panels.pricedMove, "priced move").state) : "±" + F.pct(im), label: (num(pm.sessions) || 10) + "d move",
        info: () => ({ title: "Priced move", state: stOf(card.panels.pricedMove, "priced move").state === "ok" ? null : stOf(card.panels.pricedMove, "priced move").state,
          lead: leadOf(card.panels.pricedMove) || reasonOf(stOf(card.panels.pricedMove, "priced move")),
          facts: [["Implied, one standard deviation", im === null ? null : "±" + F.pct(im)], ["Range", F.px(pm.impliedLow) + " – " + F.px(pm.impliedHigh)], ["Realized, same scaling", num(pm.realizedMove) === null ? null : "±" + F.pct(pm.realizedMove)], ["Feed's figure over " + spanSaid(pm), num(pm.movePerc) === null ? null : "±" + F.pct(pm.movePerc)]],
          notes: [pm.bandNote, num(pm.movePerc) === null ? null : "The feed's figure is about 0.85 of the at-the-money straddle over " + spanSaid(pm) + ": a band the market prices to hold about half the time, not a forecast and not a one-day move."] }) }),
    ];
    $("ftChips").replaceChildren(UI.chips(chipList.filter(Boolean), "Signal"));
  }

  function breaksOf(ctx) {
    const b = ctx && Array.isArray(ctx.breaks) ? ctx.breaks : [];
    return b.map((x) => "The feed’s history steps on " + x.date + " (close ×" + x.ratio + (num(x.volumeRatio) !== null ? ", volume ×" + Math.round(x.volumeRatio) + " against the sessions before" : "") + (x.shape === "split" ? ", the shape of an unadjusted split" : "") + "), so the " + x.before + " sessions before it are cut.");
  }

  function paintFreshness(card) {
    UI.freshness({ sessionDate: card.sessionDate, generatedAt: card.generatedAt, source: "card", primary: true });
    const lq = liveQuote();
    if (lq) UI.freshness({ readAt: lq.readAt, live: true });
  }

  const BASIS = { state: "State", gamma: "γ", levels: "Levels", aggressor: "Aggressor", oiDeltas: "OI Δ", pricedMove: "Move", ivSurface: "Smile", volContext: "Term", skewTerm: "Skew", calendar: "Roll-off", path: "Path", darkpool: "Dark pool", topContracts: "Contracts", variation: "Hedging", displacement: "Displacement", surface: "Grid", context: "Trend", premiumTrack: "Premium", congress: "Congress", vanna: "Vanna", charm: "Charm", deltaExposure: "Delta" };
  const LOT = 100;
  const NO_TRADE = {
    "ev.none-positive": ["No positive edge", "no structure it priced has a positive expected P&L in the real world"],
    "grade.none": ["None cleared the grade", "the structures with a positive edge all grade below 1"],
    "risk.undefined-only": ["Only undefined risk", "every structure that cleared the bar carries undefined risk, and the first idea must be a defined-risk one"],
    "model.none": ["Nothing priced", "the model could not price any structure on this card"],
    "candidates.none": ["No candidates", "no structure family fits this card's expiries and state"],
  };
  const usd0 = (v) => (num(v) === null ? DASH : (v < 0 ? MINUS + "$" : "$") + Math.abs(v).toFixed(Math.abs(v) < 10 ? 2 : 0));
  const legText = (l) => (l.side > 0 ? "+" : l.side < 0 ? MINUS : "") + (l.qty > 1 ? l.qty : "") + l.type + (num(l.k) === null ? "" : K(l.k));

  function engineOf(card) { return card && card.engine && Array.isArray(card.engine.structures) ? card.engine : null; }

  function shownIdeas(card, neuron) { return neuron && neuron.tier === "expired" ? [] : ideaEntries(card, neuron); }

  function ideaEntries(card, neuron) {
    const eng = engineOf(card);
    if (eng) {
      const byId = new Map(eng.structures.map((x) => [x.id, x]));
      const nIdeas = neuron && neuron.engine && Array.isArray(neuron.ideas) && neuron.ideas.length ? neuron.ideas : null;
      const order = nIdeas ? nIdeas.map((n) => ({ id: n.structure, n })) : (Array.isArray(eng.ideas) ? eng.ideas : []).map((id) => ({ id, n: null }));
      return order.slice(0, 3).map((o) => ({ kind: "engine", id: o.id, st: byId.get(o.id) || null, n: o.n }));
    }
    const ideas = neuron && neuron.status === "ok" && !neuron.engine && Array.isArray(neuron.ideas) ? neuron.ideas : [];
    return ideas.slice(0, 3).map((idea) => ({ kind: "legacy", idea }));
  }

  function clipTo(pts, a, b) {
    if (!pts || pts.length < 2) return null;
    const at = (x) => { for (let i = 1; i < pts.length; i++) if (pts[i][0] >= x) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); } return null; };
    const lo = Math.max(a, pts[0][0]), hi = Math.min(b, pts[pts.length - 1][0]);
    if (!(hi > lo)) return null;
    const mid = pts.filter((p) => p[0] > lo && p[0] < hi);
    return [[lo, at(lo)], ...mid, [hi, at(hi)]].filter((p) => p[1] !== null);
  }

  function payoffPoints(st, S) {
    const legs = (st.legs || []).filter((l) => l && (l.type === "S" || num(l.k) !== null));
    const cost = numOr(st.price && st.price.fill, st.price && st.price.mid);
    const expiries = new Set(legs.filter((l) => l.type !== "S").map((l) => l.expiry));
    const G = st.grid && Array.isArray(st.grid.spot) ? st.grid : null;
    const v0 = G && Array.isArray(G.vol) ? G.vol.findIndex((v) => Math.abs(v) < 1e-9) : -1;
    const projected = G && v0 >= 0 ? G.spot.map((x, i) => [x, num(G.pnl[i] && G.pnl[i][v0] && G.pnl[i][v0][0])]).filter((p) => num(p[0]) !== null && p[1] !== null).sort((a, b) => a[0] - b[0]) : null;
    if (expiries.size <= 1 && cost !== null && legs.length) {
      const ks = legs.filter((l) => l.type !== "S").map((l) => l.k);
      const be = (st.breakevens || []).filter((b) => num(b) !== null);
      const span = [...ks, ...be, S].filter((v) => num(v) !== null);
      const lo = Math.min(...span), hi = Math.max(...span);
      const pad = Math.max((hi - lo) * 0.35, S * 0.04);
      const xs = [...new Set([lo - pad, hi + pad, ...ks, ...be].map((v) => +v.toFixed(4)))].filter((x) => x > 0).sort((a, b) => a - b);
      const pay = (x) => LOT * (legs.reduce((a, l) => a + l.side * (l.qty || 1) * (l.type === "S" ? x : l.type === "C" ? Math.max(0, x - l.k) : Math.max(0, l.k - x)), 0) - cost);
      return { points: xs.map((x) => [x, pay(x)]), projected: clipTo(projected, xs[0], xs[xs.length - 1]), exact: true };
    }
    if (!G || v0 < 0) return null;
    const last = G.days.length - 1;
    const pts = G.spot.map((x, i) => [x, num(G.pnl[i] && G.pnl[i][v0] && G.pnl[i][v0][last])]).filter((p) => num(p[0]) !== null && p[1] !== null);
    for (const b of st.breakevens || []) if (num(b) !== null) pts.push([b, 0]);
    for (const [a, b] of st.maxProfitAt || []) if (num(a) !== null && num(st.maxProfit) !== null && (b === null || Math.abs(a - b) < 1e-9)) pts.push([a, st.maxProfit]);
    pts.sort((a, b) => a[0] - b[0]);
    return { points: pts, projected, exact: false };
  }

  function sessionBehind() {
    const c = STATE.card;
    if (!c) return false;
    const said = STATE.neuron && STATE.neuron.context ? STATE.neuron.context.stale : null;
    if (typeof said === "boolean") return said;
    return isoOk(c.sessionDate) && c.sessionDate < UI.freshness.market().expected;
  }
  function vettedGrade(st, n) {
    const g = num(st && st.grade);
    const v = n ? num(n.grade) : null;
    const out = v !== null ? (g !== null ? Math.min(v, g) : v) : g;
    return out !== null && sessionBehind() ? Math.min(out, 1) : out;
  }
  const NIGHT_SAID = {
    absent: "no quote of this name was stored before the close",
    unusable: "the quotes stored before the close could not be used",
    thin: "under half of its contracts were quoted before the close",
    unpriced: "the quotes read before the close could not be priced",
    none: "no quotes read before the close were usable this run",
  };
  function quotesSaid(eng) {
    const q = eng && eng.quotes;
    if (q && q.basis === "preclose" && num(q.px) !== null && q.at) return "read " + F.time(q.at) + (num(q.before) !== null ? SEP + q.before + " min before the close" : "") + SEP + "spot " + F.px(q.px);
    if (q && q.basis === "night" && Object.prototype.hasOwnProperty.call(NIGHT_SAID, q.why)) return "read after the close" + SEP + NIGHT_SAID[q.why];
    return "read after the close";
  }

  function ideaFacts(st, n, eng) {
    const pr = st.prob || {}, ev = st.ev || {}, pc = (v) => (num(v) === null ? DASH : (v * 100).toFixed(0) + "%");
    const factMap = new Map((eng.facts || []).map((f) => [f.id, f]));
    const because = n && Array.isArray(n.because) ? n.because.map((id) => { const f = factMap.get(id); return f ? id + " = " + (f.v === null ? "withheld" : String(f.v)) + (f.u ? " " + f.u : "") : id; }) : [];
    return [
      ["Structure", famWord(st.family) + SEP + st.risk + " risk"],
      ["Legs", (st.legs || []).map(legText).join(" ")],
      ["Expiry", st.expiry + SEP + st.dte + "d"],
      ["Price", st.price ? "mid " + F.px(st.price.mid) + SEP + "natural " + F.px(st.price.natural) + SEP + "fill " + F.px(st.price.fill) + SEP + "model " + F.px(st.price.model) : null],
      ["Quotes", quotesSaid(eng)],
      ["Chance of profit", "Q " + pc(pr.popQ) + SEP + "P " + pc(pr.popP)],
      ["Expected P&L", usd0(ev.p) + " real world" + SEP + usd0(ev.q) + " on the smile"],
      ["Edge", num(ev.edge) === null ? null : usd0(ev.edge)],
      ["Max profit", st.profitUnbounded ? "unbounded" : usd0(st.maxProfit)],
      ["Max loss", st.lossUnbounded ? "unbounded" : usd0(st.maxLoss)],
      ["Breakevens", (st.breakevens || []).map((b) => F.px(b)).join(SEP) || null],
      ["Capital", st.capital ? usd0(st.capital.value) + " " + (st.capital.kind || "") : null],
      ["Tail", st.tail ? "VaR 5% " + usd0(st.tail.var5P) + SEP + "CVaR " + usd0(st.tail.cvar5P) : null],
      ["Greeks", st.greeks ? "Δ$ " + F.num(st.greeks["delta$"], true) + SEP + "Γ$ per 1% " + F.num(st.greeks["gamma$1pct"], true) + SEP + "vega " + F.num(st.greeks.vegaPt, true) + SEP + "θ/day " + F.num(st.greeks.thetaDay, true) : null],
      ["Grade", (vettedGrade(st, n) === null ? DASH : vettedGrade(st, n)) + " of 3" + (sessionBehind() && num(st.grade) !== null && st.grade > 1 ? ", capped at 1 because this card describes an earlier session than the last one to close (the structure alone grades " + st.grade + ")"
        : n && num(n.grade) !== null && num(st.grade) !== null && n.grade < st.grade ? ", capped by the weakest fact it rests on (the structure alone grades " + st.grade + ")" : "") + (st.gradeParts ? " (" + Object.entries(st.gradeParts).map(([k, v]) => k + " " + v).join(", ") + ")" : "")],
      ["Rules", (st.rules || []).join(" ") || null],
      ["Rests on", because.join(SEP) || null],
      ["Source", n ? (n.from === "model" ? "model's pick, vetted against the engine" : "engine ranking") : "engine ranking"],
    ];
  }

  function legRow(l) {
    const tone2 = l.type === "C" ? "up" : l.type === "P" ? "down" : null;
    return h("li", { class: "ft-leg" },
      h("span", { class: "ft-leg-q", "data-tone": l.side > 0 ? "up" : l.side < 0 ? "down" : "flat" }, (l.side > 0 ? "+" : l.side < 0 ? MINUS : "") + (l.qty || 1)),
      h("span", { class: "ui-badge", "data-tone": tone2, "aria-label": l.type === "C" ? "Call" : l.type === "P" ? "Put" : "Stock" }, l.type),
      h("b", null, l.type === "S" ? "Stock" : K(l.k)),
      h("span", { class: "ft-leg-e" }, l.type === "S" ? "" : day(l.expiry)),
      h("span", { class: "ft-leg-d" }, num(l.delta) === null ? "" : Math.round(Math.abs(l.delta) * 100) + "Δ"));
  }

  function engineIdeaCard(e, card, i, eng) {
    const S = spotOf(card);
    if (!e.st) {
      const st = ST("unavailable", "Structure " + e.id + " is not on the card this page holds, so it is not drawn with figures from nowhere.");
      return h("article", { class: "ft-idea is-silent ui-enter", role: "listitem", style: { "--i": String(i + 2) } },
        h("div", { class: "ft-idea-h" }, h("span", { class: "ft-idea-t" }, e.n && e.n.word ? e.n.word : "Idea " + (i + 1)), tag(e.n && e.n.from === "model" ? "Model's pick" : "Engine ranking")),
        mute(st, "Idea " + e.id, 150));
    }
    const st = e.st;
    const tn = dirTone(st.dir);
    const pr = st.prob || {};
    const evP = st.ev ? num(st.ev.p) : null;
    const noFig = (what) => ST("unavailable", "The engine published no " + what + " for this structure" + (what.indexOf("real-world") === 0 && !eng.pLaw ? ": the card carries no real-world law to compute it under." : ": a figure it could not compute leaves the engine as null, and a null is not a zero."));
    const pay = payoffPoints(st, S);
    const chartHost = h("div", { class: "ft-idea-pay" });
    const word = e.n && e.n.word ? e.n.word : null;
    const infoId = UI.info(() => ({
      title: (word ? word + SEP : "") + famWord(st.family), state: null, asOf: eng.asOf || null,
      lead: "Priced by the options engine on this name's own smile: the chance of profit and the expected P&L are computed twice, under the risk-neutral density the smile implies (Q) and under the real-world GARCH law (P).",
      facts: ideaFacts(st, e.n, eng),
      notes: [pay && !pay.exact ? "This structure spans two expiries, so its expiry curve is the engine's own scenario grid at the front expiry, joined point to point." : "The solid line is the P&L at expiry per one lot; the dashed line is the engine's P&L today at the grid's spot scenarios.",
        (st.gradeWhy || []).length ? "Grade held back by: " + st.gradeWhy.join(", ") + "." : null],
    }));
    const card_ = h("article", { class: "ft-idea ui-enter", role: "listitem", style: { "--i": String(i + 2) }, "data-structure": st.id, "data-dir": tn },
      h("div", { class: "ft-idea-h" },
        h("span", { class: "ft-dir", "data-tone": tn, "aria-label": dirWord(tn) }, glyph(tn === "down" ? "down" : tn === "up" ? "up" : "flat")),
        h("button", { class: "ft-idea-t", type: "button", "data-info": infoId, "aria-haspopup": "dialog", "aria-controls": "fxPop" }, famWord(st.family)),
        UI.robustness(vettedGrade(st, e.n) || 0, "grade")),
      h("div", { class: "ft-idea-s" }, word ? tag(word, { accent: true }) : null, h("span", null, day(st.expiry) + SEP + st.dte + "d")),
      h("ul", { class: "ft-legs", "aria-label": "Legs" }, (st.legs || []).map(legRow)),
      chartHost,
      h("div", { class: "ft-slots" },
        slot("PoP",
          h("span", { class: "ft-slot-v", "aria-label": "Chance of profit " + (num(pr.popQ) === null ? "not published" : popText(pr.popQ)) + " implied, " + (num(pr.popP) === null ? "not published" : popText(pr.popP)) + " real world" },
            h("i", { class: "ft-k is-q", "aria-hidden": "true" }), num(pr.popQ) === null ? UI.dash(noFig("chance of profit on the smile"), "PoP implied") : popText(pr.popQ),
            h("i", { class: "ft-k is-p", "aria-hidden": "true" }), num(pr.popP) === null ? UI.dash(noFig("real-world chance of profit"), "PoP real world") : popText(pr.popP))),
        slot("EV",
          h("span", { class: "ft-slot-v", "data-tone": evP === null ? "silent" : tone(evP), "aria-label": evP === null ? null : "Expected P&L in the real world " + (evP > 0 ? "+" : "") + usd0(evP) },
            h("i", { class: "ft-k is-p", "aria-hidden": "true" }), evP === null ? UI.dash(noFig("real-world expected P&L"), "EV") : (evP > 0 ? "+" : "") + usd0(evP))),
        slot("Risk",
          h("span", { class: "ft-slot-v", "data-tone": !st.lossUnbounded && num(st.maxLoss) === null ? "silent" : null }, st.lossUnbounded ? "Unbounded" : num(st.maxLoss) === null ? UI.dash(noFig("maximum loss"), "Risk") : usd0(st.maxLoss)))));
    const fmtPl = (v) => (v > 0 ? "+" : "") + usd0(v);
    requestAnimationFrame(() => {
      if (!pay || pay.points.length < 2) { chartHost.append(mute(NA("The engine published no expiry curve for this structure."), "Payoff", 96)); return; }
      C.payoff(chartHost, { points: pay.points, projected: pay.projected, spot: S, breakevens: st.breakevens || [], height: 92, format: fmtPl,
        maxLabel: st.profitUnbounded ? "∞" : num(st.maxProfit) !== null ? fmtPl(st.maxProfit) : null,
        minLabel: st.lossUnbounded ? MINUS + "∞" : num(st.maxLoss) !== null ? fmtPl(st.maxLoss) : null, label: famWord(st.family) + " P&L at expiry" });
    });
    return card_;
  }

  function standAside(eng) {
    const nt = eng.noTrade || {};
    const why = NO_TRADE[nt.code] || [nt.code || "No trade", nt.code || "no structure cleared the bar"];
    const n = num(eng.priced) !== null ? eng.priced : eng.structures.length;
    const st = nt.closest ? eng.structures.find((x) => x.id === nt.closest) || null : null;
    const evC = st && st.ev ? num(st.ev.p) : null;
    const pr = (st && st.prob) || {};
    const lead = "The engine priced " + n + " structures and stands aside: " + why[1] + "." + (st ? " The closest was " + famWord(st.family).toLowerCase() + " (" + st.id + ")." : "");
    return h("article", { class: "ft-idea ft-aside is-wide", role: "listitem", "data-code": nt.code || "" },
      h("span", { class: "ft-aside-g", "aria-hidden": "true" }, glyph("quiet")),
      h("div", { class: "ft-aside-m" }, h("span", { class: "ft-idea-t" }, "Stand aside"), h("span", { class: "ft-aside-s" }, n + " priced" + SEP + why[0])),
      st ? h("div", { class: "ft-aside-c", "aria-label": "Closest structure" },
        h("span", { class: "ft-aside-l" }, "Closest"), h("b", null, famWord(st.family)),
        h("span", { class: "ft-slot-v", "data-tone": evC === null ? "silent" : tone(evC) }, h("i", { class: "ft-k is-p", "aria-hidden": "true" }), evC === null ? DASH : (evC > 0 ? "+" : "") + usd0(evC)),
        h("span", { class: "ft-slot-v" }, h("i", { class: "ft-k is-q", "aria-hidden": "true" }), num(pr.popQ) === null ? DASH : popText(pr.popQ), h("i", { class: "ft-k is-p", "aria-hidden": "true" }), num(pr.popP) === null ? DASH : popText(pr.popP)), UI.calibTag()) : null,
      info("standing aside", () => ({ title: "Stand aside", state: "quiet", asOf: eng.asOf || null, lead, facts: st ? ideaFacts(st, null, eng) : [],
        sections: [{ title: "Families", lines: (eng.families || []).map((fm) => famWord(fm.family) + SEP + "score " + fx(fm.score, 2) + (fm.veto && fm.veto.length ? ", vetoed: " + fm.veto.join(", ") : "")) }] })));
  }

  function featureTitle(k) {
    const fs = STATE.neuron && STATE.neuron.context && Array.isArray(STATE.neuron.context.features) ? STATE.neuron.context.features : [];
    const f = fs.find((x) => x && x.key === k);
    return f && f.title ? f.title : BASIS[k] || k;
  }
  function numbersIn(t) { return (String(t || "").match(/\d+(?:\.\d+)?/g) || []).map(Number).filter((v) => v > 0); }
  function legacyIdeaCard(idea, card, i) {
    const S = spotOf(card);
    const tn = dirTone(idea.direction);
    const inv = numbersIn(idea.invalidation);
    const invV = inv.length === 1 ? F.px(inv[0]) : inv.length === 2 ? F.px(inv[0]) + " / " + F.px(inv[1]) : DASH;
    let hz = DASH, hzD = null;
    if (isoOk(idea.horizon)) { hz = day(idea.horizon); hzD = dayDiff(card.sessionDate, idea.horizon) + "d"; }
    else if (/(\d+)\s*session/.test(idea.horizon || "")) hz = RegExp.$1 + " sessions";
    const basis = (idea.restsOn || []).filter((k) => k !== "state").map((k) => BASIS[k] || k);
    const infoId = UI.info(() => ({ title: idea.title, lead: idea.thesis,
      facts: [["Structure", idea.structure], ["Direction", idea.direction], ["Invalidation", idea.invalidation], ["Horizon", idea.horizon],
        ["Robustness", (idea.robustnessWord || "") + (num(idea.robustness) !== null ? " (" + idea.robustness + " of 3)" : "")], ["Rests on", (idea.restsOn || []).map((k) => featureTitle(k)).join(SEP)],
        ["Source", idea.fromState ? "the implied-state engine" : "the model"]],
      notes: ["Strikes, prices, breakevens, probability of profit and expected value come from the structure engine, which this card does not carry yet. The sketch is the structure's shape at expiry, not a priced position."] }));
    const pend = NA("The engine did not price this idea, so no strike, price or probability is claimed.");
    return h("article", { class: "ft-idea is-legacy ui-enter", role: "listitem", style: { "--i": String(i + 2) }, "data-dir": tn },
      h("div", { class: "ft-idea-h" },
        h("span", { class: "ft-dir", "data-tone": tn, "aria-label": dirWord(tn) }, glyph(tn === "down" ? "down" : tn === "up" ? "up" : "flat")),
        h("button", { class: "ft-idea-t", type: "button", "data-info": infoId, "aria-haspopup": "dialog", "aria-controls": "fxPop" }, idea.structure ? idea.structure[0].toUpperCase() + idea.structure.slice(1) : idea.title),
        C.payoff(null, { structure: idea.structure })),
      h("div", { class: "ft-idea-s" }, idea.fromState ? tag("Implied state", { accent: true }) : null, basis.slice(0, 3).map((b) => tag(b)), UI.robustness(num(idea.robustness) || 0, idea.robustnessWord)),
      h("div", { class: "ft-facts2" },
        slot([glyph("stop"), "Stop"], h("span", { class: "ft-slot-v" }, invV, inv.length === 1 && S ? h("small", null, " " + F.pct(inv[0] / S - 1, 1, true)) : null)),
        slot([glyph("cal"), "Horizon"], h("span", { class: "ft-slot-v" }, hz, hzD ? h("small", null, " " + hzD) : null))),
      isIndex(card) || !isDeep(card) ? null : h("div", { class: "ft-slots", "aria-label": "Not priced" }, ["PoP", "EV", "Risk"].map((l) => slot(l, h("span", { class: "ft-slot-v", "data-tone": "silent" }, UI.dash(pend, l))))));
  }

  function stanceOf(card, neuron) {
    const eng = engineOf(card);
    const ctx = neuron && neuron.context && neuron.context.state ? neuron.context.state : null;
    const d = (eng && eng.state && eng.state.direction) || (ctx && ctx.direction) || (neuron && neuron.screen && neuron.screen.lean) || null;
    if (d) return dirTone(d);
    const ideas = neuron && Array.isArray(neuron.ideas) ? neuron.ideas.map((i) => i.direction).filter(Boolean) : [];
    if (ideas.length) return dirTone(ideas[0]);
    const flow = (ctx && ctx.flow) || (eng && eng.state && eng.state.flow) || null;
    if (flow) return dirTone(flow);
    const sc = num(card.score);
    const band = num(((card.panels || {}).scoreOverlay || {}).deadBand);
    if (sc !== null && band !== null && Math.abs(sc) <= band) return "flat";
    return sc === null ? "flat" : sc < 0 ? "down" : sc > 0 ? "up" : "flat";
  }

  function stateMeta(st) {
    if (!st || st.state === "undetermined") return [];
    const inv = st.invalidation && typeof st.invalidation === "object" ? st.invalidation : null;
    const hz = st.horizon && typeof st.horizon === "object" ? st.horizon : null;
    return [["Flow", st.flow || ("flow" in st ? "no side resolved" : null)], ["Premium", typeof st.premium === "string" ? st.premium : "unreadable"],
      ["Prefer", Array.isArray(st.preferred) && st.preferred.length ? st.preferred.join(SEP) : null],
      ["Avoid", Array.isArray(st.avoid) && st.avoid.length ? st.avoid.join(SEP) : null],
      ["Ends past", inv && num(inv.px) !== null ? String(inv.label || inv.kind || "level").toLowerCase() + " " + inv.px.toFixed(2) : null],
      ["Horizon", hz ? (hz.kind === "priced_sessions" ? hz.value + " sessions" : String(hz.value) + (num(hz.days) !== null ? " (" + hz.days + "d)" : "")) : null]];
  }

  function coverageLine(ctx) {
    const c = ctx && ctx.coverage;
    if (!c || num(c.features) === null) return null;
    return "Neuron read " + c.read + " of " + c.features + " features (" + c.robust + " robust" + SEP + c.fair + " fair" + SEP + c.weak + " weak" + SEP + c.withheld + " withheld); nothing here is advice.";
  }

  function cardRead(card, n) {
    const st = [n.context && n.context.state, card.engine && card.engine.state].find((x) => x && x.state && x.state !== "undetermined");
    const sc = num(card.score);
    if (st) {
      const sp = st.state.replace("-", " "), fl = st.state === "transitional", c = num(st.confidence), flow = str(st.flow) || str(st.direction);
      return { text: str(st.brief) || "The greeks imply " + (fl ? "a transitional state on the flip" : (/^[aeiou]/.test(sp) ? "an " : "a ") + sp + " state") + " for " + card.ticker + (flow ? " with flow " + flow : "") + (c === null ? "" : " (confidence " + c + " of 2)") + ".",
        st, word: str(st.word) || (fl ? "On the flip" : cap(sp)), stale: st.stale };
    }
    return sc === null ? null : { text: card.ticker + " scores " + F.signed(sc) + " of ±100" + (num(card.conviction) === null ? "" : ", agreement " + card.conviction) + ".", st: null };
  }

  const screenMeta = (s) => s.facts.map((f) => [f.label, f.display + SEP + "grade " + f.grade]).concat(s.withheld.map((w) => [w.label, "withheld, " + w.reason]));
  function screenIdea(s) {
    const i = s.idea, tn = dirTone(i.direction);
    return h("article", { class: "ft-idea is-legacy is-wide ui-enter", role: "listitem", "data-dir": tn },
      h("div", { class: "ft-idea-h" }, h("span", { class: "ft-dir", "data-tone": tn, "aria-label": dirWord(tn) }, glyph(tn === "down" ? "down" : tn === "up" ? "up" : "flat")),
        h("span", { class: "ft-idea-t" }, i.kind === "none" ? "No position" : s.families.map(famWord).join(SEP)), tag("Not priced"),
        info("this reading", () => ({ title: "Screen read", lead: s.limits, facts: s.facts.map((f) => [f.label, f.display]), notes: s.facts.map((f) => f.label + ": " + f.note) }))),
      h("p", { class: "ft-v-src" }, i.text), i.kind === "none" ? h("p", { class: "ft-v-src" }, s.limits) : null);
  }

  const readIs = (r, ...states) => !!r && typeof r === "object" && states.includes(r.status);
  const refreshing = (x) => !!x && typeof x === "object" && x.held === "previous" && x.refreshing === true;
  const readPending = (neuron) => !!neuron && (readIs(neuron.read, "generating") || (readIs(neuron.read, "ready") && refreshing(neuron.read)));
  const retryOf = (x) => (!!x && typeof x === "object" && Number.isFinite(x.retryAfterS) && x.retryAfterS > 0 ? x.retryAfterS : null);
  const neuronPending = (neuron) => !!neuron && ((neuron.status === "pending" && retryOf(neuron) === null) || (neuron.status === "ok" && refreshing(neuron)));
  const nextIn = (sec) => { const m = Math.max(1, Math.round(sec / 60)); return "The next attempt is in about " + m + (m === 1 ? " minute." : " minutes."); };
  const WAIT_ROUNDS = 3;
  const WAIT_AGAIN_S = 300;
  const WAITED_READ = "The model's wording did not arrive while this page waited.";
  const WAITED_ASSEMBLY = "The dossier was still being assembled when this page stopped waiting.";
  const WAITED_NEURON = "The Neuron's wording did not arrive while this page waited.";
  const WAITED_LAST = "Reload the page to ask again.";

  const LOADING_READ = "Loading the Neuron's read.";
  const statePillOf = (state) => { const d = UI.STATES[state]; return d ? h("span", { class: "ui-pill", "data-state": state }, glyph(d.g), d.word) : null; };
  const spanSaid = (pm) => { const d = pm && pm.horizonDays === undefined ? 30 : num(pm && pm.horizonDays); return d === null ? "a span the feed does not state" : d === 30 ? "the next 30 days" : "about " + d + (d === 1 ? " day" : " days"); };
  const arr = (v) => (Array.isArray(v) ? v : []);
  const citesOf = (it) => arr(it && it.cites).filter((c) => c && typeof c.id === "string");
  const CLAIM_TONES = ["--accent", "--lvl-flip", "--warn", "--s-teal"];
  const LIVE = { asked: 0, ping: null, beat: null };
  const NN = { strip: 0, rail: 0, spoke: false, spokeRail: false };
  const nnOrb = (size) => h("span", { class: "ft-neuron nn-orb" + (size ? " is-" + size : ""), "aria-hidden": "true" }, h("i"), h("i"), h("i"), glyph("neuron"));
  const nnEdge = () => h("i", { class: "nn-edge", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"));
  function nnSync() {
    const n = STATE.neuron || {};
    const ok = n.status === "ok" && typeof n.summary === "string" && n.summary.trim();
    let a;
    if (NN.strip && n.status === "pending") a = "think";
    else if (NN.strip && ok && refreshing(n)) a = "refresh";
    else if (ok) a = n.llm ? "idle" : "plain";
    else a = STATE.card && cardRead(STATE.card, n) ? "plain" : "off";
    if (NN.spoke && a === "idle") a = "spoke";
    UI.nn(stripEl, a, "strip");
    UI.nn(verdictEl, a);
    const r = n.read;
    const shown = r && typeof r.sections === "object" && r.sections && (r.sections.now || r.sections.identity);
    let b;
    if (NN.rail && readIs(r, "generating")) b = "think";
    else if (NN.rail && readIs(r, "ready") && refreshing(r)) b = "refresh";
    else if (readIs(r, "ready") && r.generated === true) b = "idle";
    else if (readIs(r, "ready", "fallback", "generating") && shown) b = "plain";
    else b = "off";
    if (NN.spokeRail && b === "idle") b = "spoke";
    UI.nn(railEl, b, "rail");
  }
  const nnLoad = () => { UI.defer("nn-orb", { when: "idle" }).then(() => { if (window.FlowsUI.nnOrb) window.FlowsUI.nnOrb.scan(); }); };
  const GLANCE = { mount: null, ready: false, focus: null, read: null, claims: [], idx: null, pop: null, popBtn: null, sheet: null, expiry: null, worlds: null };
  const SURF = { view: "price", api: null, load: null, tabs: null, seq: 0, pair: false };
  const ONE = UI.luxName && typeof matchMedia === "function" ? matchMedia("(max-width: 899.98px)") : null;
  const ROOMY = document.body.dataset.design === "2" && typeof matchMedia === "function" ? matchMedia("(min-width: 2000px) and (min-height: 1100px)") : null;
  const RESPONSE = { api: null, load: null };
  const BARS = { api: null, load: null, host: null };
  const frameEl = $("ftGlance"), stripEl = $("ftStrip"), railEl = $("ftReadRail"), dockEl = $("ftDock"), diveEl = $("ftDive");

  function emitFocus(id, source) {
    document.dispatchEvent(new CustomEvent("ft:focus", { bubbles: true, detail: { id, source } }));
  }

  function citeIndex(read, first) {
    const sec = read && read.sections && typeof read.sections === "object" ? read.sections : {};
    const items = arr(first).concat([sec.identity, sec.now], arr(sec.drivers), arr(sec.tensions), arr(sec.watch)).filter(Boolean);
    const list = [], at = new Map();
    for (const it of items) for (const c of citesOf(it)) if (!at.has(c.id)) { at.set(c.id, list.length + 1); list.push(c); }
    return { list, at };
  }

  function claimsOf(read) {
    const sec = read && read.sections && typeof read.sections === "object" ? read.sections : {};
    const items = [["now", sec.now]].concat(["drivers", "tensions", "watch"].flatMap((k) => arr(sec[k]).map((it) => [k, it])))
      .filter(([, it]) => it && typeof it.text === "string" && it.text.trim() && citesOf(it).length);
    return (UI.luxName ? UI.luxName.claims(items) : items.slice(0, 4)).map(([list, it], i) => ({ it, list, id: String(i + 1) }));
  }

  const citeText = (c) => c.label + " " + (c.untrusted === true ? "“" + c.display + "”" : c.display);
  const nums = (it, idx) => citesOf(it).map((c) => idx.at.get(c.id));
  const sup = (list) => (list.length ? h("sup", { "aria-label": "sources " + (UI.luxName ? list.map((n) => UI.luxName.runs([n])) : list).join(", ") }, UI.luxName ? UI.luxName.runs(list) : list.join(" ")) : null);

  function engineWord(card, neuron) {
    const eng = engineOf(card);
    if (eng && eng.noTrade) return "Engine: stand aside";
    if (eng && eng.structures.length) { const k = shownIdeas(card, neuron).length; return "Engine: " + (k && k < eng.structures.length ? k + " of " : "") + eng.structures.length + " priced"; }
    return neuron && neuron.tier && neuron.tier !== "none" ? "Engine: not priced" : "";
  }

  function engineChip(word) {
    if (!word || !verdictEl.querySelector(".ft-ideas")) return h("span", { class: "ft-eng" }, word);
    const b = h("button", { class: "ft-eng", type: "button", "aria-haspopup": "dialog", title: "Open ideas" }, word);
    b.addEventListener("click", () => { if ($("m-ideas") || (GLANCE.sheet && GLANCE.sheet.cur === "m-ideas")) openSheet("m-ideas", b); });
    return b;
  }

  function paintStrip(card, neuron) {
    if (!stripEl) return;
    stripEl.hidden = !STATE.glance;
    if (!STATE.glance) return;
    const n = neuron || { status: "unavailable" };
    const ok = n.status === "ok" && typeof n.summary === "string" && n.summary.trim();
    const own = ok ? null : cardRead(card, n);
    const said = ok ? n.summary.trim() : own ? own.text : null;
    const caveat = ok && said.startsWith(STALE_LEAD) && said.length > STALE_LEAD.length + 1 ? STALE_LEAD : null;
    const body = said ? typo(caveat ? said.slice(caveat.length).trim() : said) : null;
    const st = ok ? (n.context && n.context.state) || null : own && own.st;
    const conf = st && num(st.confidence) !== null ? " " + SEP.trim() + " confidence " + st.confidence + " of 2" : "";
    stripEl.replaceChildren(
      nnEdge(),
      nnOrb(32),
      h("div", { class: "ft-strip-m" }, h("span", { class: "ft-strip-k" }, "Neuron" + conf),
        h("p", { class: "ft-strip-line" + (body ? "" : " is-empty"), title: body || null }, body || (n.loading ? LOADING_READ : "No read"))),
      engineChip(engineWord(card, n)));
    if (UI.luxName) UI.luxName.say(body);
  }

  function closePop(focus) {
    const p = GLANCE.pop, b = GLANCE.popBtn;
    GLANCE.pop = null;
    GLANCE.popBtn = null;
    if (p) p.remove();
    if (b) { b.setAttribute("aria-expanded", "false"); if (focus && b.isConnected) b.focus(); }
  }

  function openPop(btn, title, build) {
    const was = GLANCE.popBtn === btn;
    closePop(false);
    if (was) return;
    const foot = railEl.querySelector(".ft-foot");
    const pop = h("div", { class: "ft-pop", role: "dialog", "aria-label": title, tabindex: "-1" }, h("div", { class: "ft-pop-t" }, title), build(),
      h("button", { class: "ft-pop-x", type: "button", onclick: () => closePop(true) }, "Close"));
    foot.append(pop);
    GLANCE.pop = pop;
    GLANCE.popBtn = btn;
    btn.setAttribute("aria-expanded", "true");
    pop.focus({ preventScroll: true });
  }

  function citeList(read, idx) {
    return h("ul", null, idx.list.map((c, i) => h("li", null, h("span", null, UI.luxName ? UI.luxName.runs([i + 1]) : String(i + 1)),
      h("div", null, h("b", null, citeText(c)), h("span", { class: "ft-pop-id" }, c.id)),
      h("i", null, c.asOf ? F.time(c.asOf) : "no source time"))));
  }

  function paintFoot() {
    const foot = railEl.querySelector(".ft-foot");
    if (!foot) return;
    const read = GLANCE.read, idx = GLANCE.idx;
    const keep = GLANCE.pop && GLANCE.popBtn && foot.contains(GLANCE.pop) ? GLANCE.pop : null;
    const claim = GLANCE.focus ? GLANCE.claims.find((c) => c.id === GLANCE.focus) : null;
    const old = foot.querySelector(".ft-foot-body");
    let next;
    if (claim) {
      next = h("ul", { class: "ft-foot-cs ft-foot-body", "data-claim": claim.id },
        citesOf(claim.it).map((c) => h("li", { title: citeText(c) }, h("span", { class: "ft-foot-n" }, String(idx.at.get(c.id))), h("span", { class: "ft-foot-t" }, citeText(c)))));
      if (!citesOf(claim.it).length) next = h("p", { class: "ft-foot-body" }, "This claim cites no figure.");
    } else {
      const sec = read.sections || {};
      const shown = new Set(nums(sec.now || sec.identity, idx));
      for (const c of GLANCE.claims) for (const n of nums(c.it, idx)) shown.add(n);
      const top = [...shown].sort((a, b) => a - b).slice(0, 8);
      const unknown = arr(sec.unknown);
      const allBtn = idx.list.length ? h("button", { class: "ft-foot-b", type: "button", "aria-expanded": "false", "aria-haspopup": "dialog", id: "ftAllCites" }, "all " + idx.list.length) : null;
      const unkBtn = unknown.length ? h("button", { class: "ft-foot-b", type: "button", "aria-expanded": "false", "aria-haspopup": "dialog", id: "ftUnknown" }, "What is not known") : null;
      if (allBtn) allBtn.addEventListener("click", () => openPop(allBtn, "All sources", () => citeList(read, idx)));
      if (unkBtn) unkBtn.addEventListener("click", () => openPop(unkBtn, "What is not known", () => h("ul", null, unknown.map((u) =>
        h("li", null, h("span", null, "•"), h("b", null, typo(String(u.text))), h("i", null, arr(u.missing).join(", ")))))));
      next = h("div", { class: "ft-foot-r ft-foot-body" },
        read.status === "fallback" ? h("span", null, "Deterministic reading") : null,
        top.length ? h("span", null, "sources ", top.map((n, i) => [i ? " " : "", h("span", { class: "ft-foot-m" }, String(n))])) : null,
        allBtn, unkBtn);
      if (GLANCE.popBtn && !foot.contains(GLANCE.popBtn)) {
        const again = allBtn && GLANCE.popBtn.id === "ftAllCites" ? allBtn : unkBtn && GLANCE.popBtn.id === "ftUnknown" ? unkBtn : null;
        if (again) { again.setAttribute("aria-expanded", "true"); GLANCE.popBtn = again; }
      }
    }
    if (old) old.replaceWith(next); else foot.prepend(next);
    if (keep && !claim && !foot.contains(keep)) foot.append(keep);
  }

  function setRailFocus(id) {
    const hit = id !== null && GLANCE.claims.some((c) => c.id === id) ? id : null;
    if (GLANCE.focus === hit || !railEl) return;
    GLANCE.focus = hit;
    railEl.dataset.focus = hit || "";
    for (const n of document.querySelectorAll("[data-claims]")) n.toggleAttribute("data-nn-cite", hit !== null && n.getAttribute("data-claims").split(" ").includes(hit));
    for (const b of railEl.querySelectorAll(".ft-claim")) b.classList.toggle("is-on", b.dataset.claim === hit);
    paintFoot();
  }

  document.addEventListener("ft:focus", (e) => { const d = e.detail || {}; setRailFocus(d.id === null || d.id === undefined ? null : String(d.id)); });
  document.addEventListener("ft:expiry", (e) => { const d = e.detail || {}; if (typeof d.expiry === "string") GLANCE.expiry = d.expiry; });

  let fitRaf = 0;
  const scheduleFit = () => { cancelAnimationFrame(fitRaf); fitRaf = requestAnimationFrame(fitClaims); };
  document.addEventListener("oracle:glance", () => scheduleFit());
  if (railEl && typeof ResizeObserver === "function") { let last = ""; new ResizeObserver(() => { const k = railEl.clientWidth + "x" + railEl.clientHeight; if (k === last) return; last = k; scheduleFit(); }).observe(railEl); }

  function fitClaims() {
    const ol = railEl && railEl.querySelector(".ft-claims");
    if (!ol || railEl.hidden || !railEl.clientHeight) return;
    if (UI.luxName) { UI.luxName.fitReading(railEl); return; }
    const ts = [...ol.querySelectorAll(".ft-claim-t")];
    const set = (el, n) => el.style.setProperty("--claim-lines", String(n));
    const over = () => railEl.scrollHeight > railEl.clientHeight + 1;
    const dis = railEl.querySelector(".ft-dis");
    if (dis) dis.classList.remove("is-cut");
    const most = UI.lux ? 14 : 8;
    let n = most;
    ts.forEach((el) => set(el, n));
    while (n > 2 && over()) { n--; ts.forEach((el) => set(el, n)); }
    if (over() && dis) dis.classList.add("is-cut");
    if (over()) return;
    for (let more = true, pass = 0; more && pass < 6; pass++) {
      more = false;
      for (const el of ts) {
        const cur = Number(el.style.getPropertyValue("--claim-lines"));
        if (cur >= most) continue;
        set(el, cur + 1);
        if (over()) set(el, cur); else more = true;
      }
    }
  }

  const opposed = (a, b) => {
    const sign = (c) => (/[0-9]/.test(String(c.display)) ? (/^\s*[−-]/.test(String(c.display)) || /[−-]\s*\$?\d/.test(String(c.display)) ? -1 : 1) : 0);
    return sign(a) !== 0 && sign(b) !== 0 && sign(a) !== sign(b);
  };

  function disagreeBlock(read, idx, claims) {
    const t = arr(read.sections && read.sections.tensions)[0];
    if (!t || typeof t.text !== "string") return null;
    const cs = citesOf(t);
    const box = h("div", { class: "ft-dis", id: "ftDis" }, h("span", { class: "ft-dis-k" }, "Where it disagrees"));
    if (cs.length === 2 && opposed(cs[0], cs[1])) {
      const chip = (c) => { const up = !/[−-]\s*\$?\d/.test(String(c.display)); return h("div", { class: "ft-dis-c", "data-tone": up ? "up" : "down" }, h("span", { "aria-hidden": "true" }, up ? "▲" : "▼"), h("span", null, c.label), h("b", null, c.display), sup([idx.at.get(c.id)])); };
      box.append(h("div", { class: "ft-dis-row" }, chip(cs[0]), h("span", { class: "ft-dis-v" }, "versus"), chip(cs[1])));
    } else {
      const said = (s) => String(s).replace(/\s+/g, " ").trim().toLowerCase();
      if (arr(claims).some((c) => c.it === t || said(c.it.text) === said(t.text))) return null;
      box.append(h("p", { class: "ft-dis-one" }, h("span", { class: "ft-dis-tx" }, typo(t.text)), sup(nums(t, idx))));
    }
    return box;
  }

  function paintRail(read) {
    if (!railEl) return;
    closePop(false);
    railEl.hidden = !railRoom(SURF.view);
    railEl.replaceChildren(nnEdge());
    GLANCE.focus = null;
    railEl.dataset.focus = "";
    if (!STATE.glance) return;
    const known = readIs(read, "ready", "generating", "fallback", "absent", "unavailable");
    railEl.append(h("div", { class: "ft-rail-h" }, h("h2", { id: "ftReadRailT" }, "Reading"), known && read.asOf ? h("span", { class: "ft-rail-at" }, "as of " + F.time(read.asOf)) : null));
    if (!known) {
      GLANCE.read = null; GLANCE.claims = []; GLANCE.idx = null;
      const wait = !!(STATE.neuron && STATE.neuron.loading);
      railEl.append(h("p", { class: "ft-rail-state", role: "status" }, UI.luxName ? null : statePillOf(wait ? "pending" : "quiet"), wait ? "Loading the reading." : "No reading is available for this name."));
      return;
    }
    const sec = read.sections && typeof read.sections === "object" ? read.sections : {};
    const claims = claimsOf(read), idx = citeIndex(read, UI.luxName ? claims.map((c) => c.it) : null);
    Object.assign(GLANCE, { read, idx, claims });
    const lead = sec.now || sec.identity;
    const bare = read.status === "absent" || read.status === "unavailable" || ((read.status === "generating" || read.status === "fallback") && !lead);
    railEl.dataset.status = read.status;
    const bits = [read.generated ? "Model wording" : "Deterministic reading"];
    if (read.asOf) bits.push("Dossier as of " + F.time(read.asOf));
    railEl.append(h("p", { class: "visually-hidden", id: "ftReadSrc" }, bits.join(" · ") + "." + (read.provenance ? " " + String(read.provenance) : "")));
    if (bare) {
      const state = read.status === "generating" ? "pending" : read.status === "absent" ? "quiet" : read.status === "fallback" ? "stale" : "unavailable";
      railEl.append(h("p", { class: "ft-rail-state", role: "status" }, statePillOf(state),
        String(read.note || (read.status === "generating" ? "The reading is being written." : "No reading is available for this name."))));
    } else if (read.status === "generating") {
      railEl.append(h("p", { class: "ft-rail-state", role: "status" }, "Model wording is being written."));
    } else if (read.status === "ready" && (read.held === "previous" || read.held === "limited") && typeof read.note === "string" && read.note) {
      const soon = read.refreshing === true;
      const wait = soon ? null : retryOf(read);
      const said = (soon ? "A newer reading is being written. " : wait !== null ? nextIn(wait) + " " : read.waited ? WAITED_READ + " " : "") + read.note;
      railEl.append(h("p", { class: "ft-rail-state ft-rail-held", role: "status", title: said }, statePillOf(soon ? "pending" : "stale"), h("span", null, said)));
    } else if (read.status === "fallback" && typeof read.note === "string" && read.note && (retryOf(read) !== null || read.waited)) {
      const said = "Model wording: " + read.note + " " + (retryOf(read) !== null ? nextIn(retryOf(read)) : "");
      railEl.append(h("p", { class: "ft-rail-state ft-rail-held", role: "status", title: said.trim() }, statePillOf("stale"), h("span", null, said.trim())));
    }
    const said = claims.length && claims[0] && claims[0].it && String(claims[0].it.text) === String(lead && lead.text);
    if (lead && !said) railEl.append(h("p", { class: "ft-rail-lead" }, typo(String(lead.text)), sup(nums(lead, idx))));
    if (claims.length) {
      const ol = h("ol", { class: "ft-claims", "aria-label": "What the reading rests on", role: "list" });
      if (window.matchMedia && matchMedia("(max-width: 599.98px)").matches) { ol.setAttribute("role", "region"); ol.setAttribute("aria-label", "What the reading rests on, swipe for more"); ol.tabIndex = 0; }
      for (const c of claims) {
        const b = h("button", { class: "ft-claim", type: "button", "data-claim": c.id, "data-list": c.list, style: { "--c": "var(" + CLAIM_TONES[(Number(c.id) - 1) % CLAIM_TONES.length] + ")" } },
          h("span", { class: "ft-claim-n", "aria-hidden": "true" }, c.id), h("span", { class: "ft-claim-t" }, UI.luxName ? UI.luxName.spans(typo(String(c.it.text))) : typo(String(c.it.text)), sup(nums(c.it, idx))));
        if (UI.luxName) b.addEventListener("click", () => { if (!b.hasAttribute("aria-expanded")) return; if (b.dataset.open) delete b.dataset.open; else b.dataset.open = "1"; fitClaims(); });
        b.addEventListener("mouseenter", () => emitFocus(c.id, "claim"));
        b.addEventListener("mouseleave", () => emitFocus(null, "claim"));
        b.addEventListener("focus", () => emitFocus(c.id, "claim"));
        b.addEventListener("blur", () => emitFocus(null, "claim"));
        ol.append(h("li", null, b));
      }
      railEl.append(ol);
    }
    const dis = UI.luxName ? UI.luxName.cited(idx.list, new Set(claims.flatMap((c) => citesOf(c.it).map((x) => x.id)))) : disagreeBlock(read, idx, claims);
    if (dis) railEl.append(dis);
    if (!bare && typeof read.convention === "string" && read.convention) railEl.append(h("p", { class: "ft-rail-cv" }, read.convention));
    railEl.append(h("div", { class: "ft-foot" }));
    if (STATE.ticker && window.FlowsUI.oracle) window.FlowsUI.oracle.glance(railEl, STATE.ticker);
    paintFoot();
    fitClaims();
    scheduleFit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);
  }

  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && GLANCE.pop && railEl.contains(document.activeElement)) { e.preventDefault(); closePop(true); } });
  document.addEventListener("pointerdown", (e) => { if (GLANCE.pop && !GLANCE.pop.contains(e.target) && !(GLANCE.popBtn && GLANCE.popBtn.contains(e.target))) closePop(false); });

  function paintReading(read) {
    paintRail(read);
    if (GLANCE.ready) glanceUpdate();
    nnSync();
  }

  const DOCK = [["m-ideas", "Ideas"], ["m-hedge", "Hedging grid"], ["m-worlds", "Two worlds"], ["m-volmap", "Volatility map"], ["m-tape", "Prints"], ["m-movelab", "Move lab"], ["m-network", "Flow network"]].concat(document.getElementById("ftFin") ? [["m-fin", "Financials"]] : []);

  function glanceOpts() {
    const n = STATE.neuron || null;
    return { reading: n && readIs(n.read, "ready", "generating", "fallback", "absent", "unavailable") ? n.read : null, claims: GLANCE.claims.map((c) => ({ id: c.id, cites: citesOf(c.it) })), cardX: STATE.cardX, tape: STATE.tape, expiry: GLANCE.expiry };
  }

  function glanceUpdate() {
    if (GLANCE.mount && typeof GLANCE.mount.update === "function") {
      try { GLANCE.mount.update({ ...glanceOpts(), summary: STATE.neuron || null, card: STATE.card }); } catch (e) { console.error("flows-ticker: glance update failed", e); }
    }
  }

  function mountGlance() {
    if (!frameEl || !STATE.glance || !STATE.card) return;
    if (GLANCE.mount && GLANCE.mount.destroy) { try { GLANCE.mount.destroy(); } catch (e) { console.error("flows-ticker: glance destroy failed", e); } }
    GLANCE.mount = null;
    const hosts = { chart: $("ftGlanceChart"), cards: $("ftGlanceCards") };
    hosts.chart.replaceChildren();
    hosts.cards.replaceChildren();
    const api = window.FlowsUI && window.FlowsUI.tickerGlance;
    if (!api || typeof api.mount !== "function") return;
    const n = STATE.neuron || null;
    try { GLANCE.mount = api.mount(STATE.card, hosts, { ...glanceOpts(), summary: n, range: RANGES[rangePick][0] }); }
    catch (e) { console.error("flows-ticker: glance mount failed", e); }
    if (LIVE.ping) LIVE.ping();
  }

  function paintRange() {
    const host = $("ftGRange");
    if (!host || host.firstChild) return;
    host.title = "Chart range";
    host.append(UI.segmented("Chart range", RANGES.map(([l]) => ({ label: l })), (i) => { rangePick = i; if (GLANCE.mount && GLANCE.mount.setRange) GLANCE.mount.setRange(RANGES[i][0]); }, rangePick));
  }

  function surfaceInput() {
    return { card: STATE.card, cardX: STATE.cardX, ticker: STATE.card.ticker, wide: SURF.pair && !!UI.luxName, expiry: GLANCE.mount && GLANCE.mount.expiry ? GLANCE.mount.expiry() : GLANCE.expiry };
  }

  function dropSurface() {
    SURF.seq++;
    if (SURF.api && SURF.api.destroy) { try { SURF.api.destroy(); } catch (e) { console.error("flows-ticker: surface destroy failed", e); } }
    SURF.api = null;
    SURF.load = null;
  }

  function loadSurface() {
    const host = $("ftGSurf");
    if (!host || !STATE.card) return;
    if (SURF.api) { SURF.api.repaint(); return; }
    if (SURF.load) return;
    const seq = ++SURF.seq;
    host.replaceChildren(mute(ST("pending", UI.luxName ? "Loading the surface." : "The surface and terrain load when this tab opens."), "Surface and terrain", 140));
    SURF.load = UI.defer("surface", { when: "visible", el: host, label: "The surface and terrain" }).then(() => {
      if (seq !== SURF.seq || (SURF.view !== "surface" && !SURF.pair)) { SURF.load = null; return; }
      const api = window.FlowsUI && window.FlowsUI.tickerSurface;
      if (!api) { SURF.load = null; return; }
      try { SURF.api = api.mount(host, surfaceInput()); } catch (e) { console.error("flows-ticker: surface mount failed", e); host.replaceChildren(mute(ST("unavailable", "The surface could not be drawn."), "Surface and terrain", 140)); }
      SURF.load = null;
    });
  }

  function loadResponse() {
    const host = $("ftGResponse");
    if (!host || !STATE.card) return;
    if (RESPONSE.api) { RESPONSE.api.repaint(); return; }
    if (RESPONSE.load) return;
    host.replaceChildren(mute(ST("pending", "Loading the response workspace."), "Price response", 140));
    RESPONSE.load = Promise.all([UI.defer("response", { when: "visible", el: host, label: "Price response" }), UI.luxName ? UI.defer("sheets", { when: "now", el: host, label: "This view" }) : null]).then(() => {
      if (SURF.view !== "response") return;
      try {
        RESPONSE.api = window.FlowsUI.tickerResponse.mount(host, { ticker: STATE.card.ticker, card: STATE.card });
      } catch (e) {
        console.error("flows-ticker: response mount failed", e);
        host.replaceChildren(mute(ST("unavailable", "The response workspace could not be opened."), "Price response", 140));
      }
    }).finally(() => { RESPONSE.load = null; });
  }

  function sheet(group) {
    const i = document.querySelector('i[data-defer="' + group + '"][data-css]'), href = i ? i.dataset.css : null;
    if (!href) return Promise.resolve();
    let l = document.querySelector('link[rel="stylesheet"][href="' + href + '"]');
    if (l && l.sheet) return Promise.resolve();
    if (!l) { l = Object.assign(document.createElement("link"), { rel: "stylesheet", href }); document.head.append(l); }
    return new Promise((go) => { l.addEventListener("load", go, { once: true }); l.addEventListener("error", go, { once: true }); setTimeout(go, 4000); });
  }

  function loadBars() {
    const glance = GLANCE.mount;
    if (!STATE.card || !glance || typeof glance.candles !== "function") return;
    const host = glance.candles(true);
    if (!host) return;
    if (BARS.host === host && (BARS.api || BARS.load)) { if (BARS.api) BARS.api.repaint(); return; }
    if (BARS.api) { try { BARS.api.destroy(); } catch (e) { console.error("flows-ticker: chart destroy failed", e); } BARS.api = null; }
    BARS.host = host;
    host.replaceChildren(mute(ST("pending", "Loading the price chart."), "Price chart", 140));
    if (UI.luxName) UI.luxName.trace(host, STATE.card);
    const worn = UI.luxName ? sheet("bars") : null;
    const load = BARS.load = UI.defer("bars", { when: "visible", el: host, label: "The price chart" }).then(() => worn).then(() => {
      if (SURF.view !== "bars" || BARS.host !== host || !host.isConnected) return;
      try {
        const gl = window.FlowsUI.tickerGlance;
        let levels = [];
        try { levels = gl ? gl.model(STATE.card, "1M", {}).levels : []; } catch (e) { levels = []; }
        const held = window.FlowsUI.luxName ? window.FlowsUI.luxName.held(STATE.card) : null;
        BARS.api = window.FlowsUI.bars.mount(host, { ticker: STATE.card.ticker, held, bar: $("ftGBarsCtl"), levels, top: 26, onScale: (a) => { if (GLANCE.mount === glance) glance.axis(a); }, onCross: (px) => { if (GLANCE.mount === glance && typeof glance.cross === "function") glance.cross(px); } });
      } catch (e) {
        console.error("flows-ticker: chart mount failed", e);
        host.replaceChildren(mute(ST("unavailable", "The price chart could not be opened."), "Price chart", 140));
      }
    }).finally(() => { if (BARS.load === load) BARS.load = null; });
  }

  const CHART_TITLES = { price: "Price, levels and the month ahead", surface: "Volatility surface and dealer gamma terrain", response: "Dealer gamma and price response", bars: "Price chart and indicators" };
  const linkedResponse = () => new URLSearchParams(location.search).get("chart") === "response";

  const railRoom = (view) => Boolean(STATE.glance && (view === "price" || view === "bars" || (ONE && ONE.matches)));

  function setView(view) {
    const bars = Boolean($("ftBars")), home = bars ? "bars" : "price";
    if (view === "price" && bars) view = "bars";
    if (view === "surface" && SURF.gated) view = home;
    const main = $("ftGMain"), a = $("ftGlanceChart"), b = $("ftGSurf"), c = $("ftGResponse");
    if (!main || !a || !b || (view === "surface" && !$("ftSurface")) || (view === "response" && !c) || (view === "bars" && !bars)) return;
    const pair = Boolean(ROOMY && ROOMY.matches && view !== "response" && $("ftSurface") && SURF.gated === false);
    if (pair && view === "surface") view = home;
    SURF.pair = pair;
    SURF.view = view;
    main.dataset.view = view;
    main.toggleAttribute("data-both", pair);
    if (SURF.tabs) {
      const tab = SURF.tabs.querySelector('[data-tab="surface"]');
      if (tab) { tab.hidden = pair; SURF.tabs.hidden = pair && !c; }
      const want = [...SURF.tabs.querySelectorAll("button")].findIndex((x) => x.dataset.tab === view);
      if (want >= 0 && typeof SURF.tabs.pick === "function" && SURF.tabs.index() !== want) SURF.tabs.pick(want);
    }
    const ttl = $("ftGChartT");
    if (ttl) ttl.textContent = CHART_TITLES[view] || CHART_TITLES.price;
    a.hidden = view !== "price" && view !== "bars";
    const tab = $(view === "bars" ? "ftTabBars" : "ftTabPrice");
    if (tab) a.setAttribute("aria-labelledby", tab.id);
    b.hidden = view !== "surface" && !pair;
    if (c) c.hidden = view !== "response";
    if (view === "price" && GLANCE.mount && typeof GLANCE.mount.candles === "function") GLANCE.mount.candles(false);
    const ctl = $("ftGBarsCtl");
    if (ctl) ctl.hidden = view !== "bars";
    const range = $("ftGRange"), reset = $("ftGReset");
    if (range) range.hidden = view !== "price";
    if (reset) reset.hidden = view !== "surface" && !pair;
    railEl.hidden = !railRoom(view);
    if (view === "surface" || pair) loadSurface();
    else { dropSurface(); b.replaceChildren(); }
    if (view === "response") loadResponse();
    if (view === "bars") loadBars();
    if (!railEl.hidden) fitClaims();
  }

  function paintTabs() {
    const host = $("ftGTabs");
    const surface = $("ftSurface"), response = $("ftResponse"), bars = $("ftBars");
    if (!host || host.firstChild || (!surface && !response && !bars)) return;
    const gl = window.FlowsUI && window.FlowsUI.tickerGlance;
    let em = null;
    try { em = gl && STATE.card ? gl.model.expiries(STATE.card, window.FlowsQuant || null) : null; } catch (e) { em = null; }
    const gated = !!(em && !em.rows.length);
    const why = gated ? "Not on this card: " + (em.why.gamma || em.why.smile || "no expiries") + (em.why.gamma && em.why.smile ? " " + em.why.smile : "") : null;
    SURF.gated = gated;
    if (gated && SURF.view === "surface") setView("price");
    const short = !!(response || bars);
    const views = bars ? [{ key: "bars", tab: "ftTabBars", panel: "ftGlanceChart", label: "Price" }] : [{ key: "price", tab: "ftTabPrice", panel: "ftGlanceChart", label: short ? "Price" : "Price & levels" }];
    if (surface) views.push({ key: "surface", tab: "ftTabSurface", panel: "ftGSurf", label: short ? "Surface" : "Surface & terrain", disabled: gated, title: why });
    if (response) views.push({ key: "response", tab: "ftTabResponse", panel: "ftGResponse", label: "Gamma" });
    const asked = new URLSearchParams(location.search).get("chart"), linked = (asked === "response" && response) || (asked === "bars" && bars) ? asked : null;
    const start = Math.max(0, views.findIndex((it) => it.key === (linked || (bars && !asked && !GLANCE.ready ? "bars" : SURF.view))));
    const seg = UI.segmented("Chart view", views, (i) => setView(views[i].key), start);
    const btns = [...seg.querySelectorAll("button")];
    for (const [i, it] of views.entries()) {
      const b = btns[i];
      b.id = it.tab;
      b.dataset.tab = it.key;
      b.setAttribute("aria-controls", it.panel);
      if (it.disabled) b.setAttribute("aria-disabled", "true");
      $(it.panel).setAttribute("aria-labelledby", it.tab);
    }
    host.append(seg);
    SURF.tabs = seg;
    const reset = $("ftGReset");
    if (reset && !reset.firstChild) { reset.hidden = true; reset.append(h("button", { class: "ft-gbtn", type: "button", onclick: () => { if (SURF.api) SURF.api.reset(); } }, "Reset view")); }
    if (linked) setView(linked);
    else if (ROOMY) { setView(SURF.view); if (!ROOMY.onchange) ROOMY.onchange = () => setView(SURF.view); }
    if (ONE && !ONE.onchange) ONE.onchange = () => { railEl.hidden = !railRoom(SURF.view); if (!railEl.hidden) fitClaims(); };
  }

  const BEHIND = "body > .flows-skip, #fxSide, #fxScrim, #fxBar, #flowsMain, #fxTabs, #askDock";

  function placeholderFor(m, id) {
    const keep = [...m.classList].filter((c) => /^ft-(lg|md)\d+$/.test(c));
    return h("div", { class: ["ft-ph", ...keep].join(" "), "data-for": id, "aria-hidden": "true", style: { height: m.getBoundingClientRect().height + "px" } });
  }

  function seat(id) {
    const s = GLANCE.sheet;
    const m = $(id);
    if (!m) return false;
    if (s.cur) {
      const back = $(s.cur);
      const slot = gridEl.querySelector('.ft-ph[data-for="' + s.cur + '"]');
      if (back && slot) slot.replaceWith(back);
    }
    const ph = placeholderFor(m, id);
    m.replaceWith(ph);
    s.body.replaceChildren(m);
    s.cur = id;
    for (const t of s.tabs) { const on = t.dataset.mod === id; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }
    const tab = s.tabs.find((t) => t.dataset.mod === id);
    tab.scrollIntoView({ inline: "center", block: "nearest" });
    s.body.setAttribute("aria-labelledby", tab.id);
    s.shell.setAttribute("aria-label", s.tabs.find((t) => t.dataset.mod === id).textContent);
    for (const b of dockEl.querySelectorAll(".ft-dock-b")) b.setAttribute("aria-pressed", String(b.dataset.mod === id));
    s.body.scrollTop = 0;
    if (id === "m-worlds" && GLANCE.worlds && GLANCE.expiry) GLANCE.worlds(GLANCE.expiry);
    dress(id);
    return true;
  }

  const DRESSED = ["m-ideas", "m-worlds", "m-hedge", "m-tape", "m-movelab", "m-network", "m-volmap", "m-fin", "m-private"];
  function sheetOf(card) {
    const eng = engineOf(card), entries = shownIdeas(card, STATE.neuron).filter((e) => e.kind === "engine");
    return { card, eng, cardX: STATE.cardX || {}, hist: STATE.hist || {}, tape: STATE.tape || null, spot: spotOf(card), closes: candlesOf(card).map((r) => [r.d, r.c]), ideas: entries, levels: levelsOf(card), expiry: GLANCE.expiry || null, quotes: eng ? quotesSaid(eng) : "", grade: vettedGrade, copy: T };
  }
  function dress(id) {
    const m = $(id), card = STATE.card;
    if (!UI.luxName || !m || !card || card.lite || !DRESSED.includes(id) || !document.querySelector('i[data-defer="sheets"]')) return;
    m.toggleAttribute("data-dressing", !m.classList.contains("ls"));
    UI.defer("sheets", { when: "now", el: m, label: "This view" }).then(() => {
      const now = $(id);
      if (now !== m || STATE.card !== card || !window.FlowsUI.luxSheets) return false;
      return window.FlowsUI.luxSheets.paint(id, m, sheetOf(card));
    }).finally(() => m.removeAttribute("data-dressing"));
  }

  function closeSheet(quiet) {
    const s = GLANCE.sheet;
    if (!s) return;
    GLANCE.sheet = null;
    const back = s.cur && $(s.cur), slot = s.cur && gridEl.querySelector('.ft-ph[data-for="' + s.cur + '"]');
    if (back && slot) slot.replaceWith(back);
    else if (slot) slot.remove();
    s.shell.remove();
    s.scrim.remove();
    for (const n of s.behind) n.inert = false;
    for (const b of dockEl.querySelectorAll(".ft-dock-b")) b.setAttribute("aria-pressed", "false");
    document.removeEventListener("keydown", s.key, true);
    if (quiet) return;
    const o = s.opener && s.opener.isConnected && s.opener.getClientRects().length ? s.opener : dockEl.querySelector(".ft-dock-b");
    if (o) o.focus({ preventScroll: true });
  }

  function openSheet(id, opener) {
    if (GLANCE.sheet) { if (GLANCE.sheet.cur !== id) { seat(id); const t = GLANCE.sheet.tabs.find((x) => x.dataset.mod === id); if (t) t.focus(); } return; }
    if (!$(id)) return;
    const mods = DOCK.filter(([m]) => $(m));
    const scrim = h("div", { class: "ft-scrim" });
    const tabs = mods.map(([m, label], i) => h("button", { class: "ft-sheet-tab", type: "button", role: "tab", id: "ftTab" + i, "data-mod": m, "aria-selected": "false", tabindex: "-1" }, label));
    const head = h("div", { class: "ft-sheet-h", role: "tablist", "aria-label": "Open in place" }, tabs);
    const x = h("button", { class: "ft-sheet-x", type: "button", "aria-label": "Close" }, glyph("x"));
    const bar = h("div", { class: "ft-sheet-h ft-sheet-top" }, h("div", { class: "ft-sheet-h ft-sheet-tabs", style: { flex: "1 1 0", minWidth: 0 } }, head), h("span", { class: "ft-sheet-k" }, "Esc"), x);
    const body = h("div", { class: "ft-sheet-b", role: "tabpanel" });
    const shell = h("section", { class: "ft-sheet", role: "dialog", "aria-modal": "true" }, bar, body);
    const main = $("flowsMain");
    const r = main ? main.getBoundingClientRect() : null;
    if (r && window.innerWidth >= 600) {
      const cs = main ? getComputedStyle(main) : null;
      shell.style.setProperty("--sheet-l", Math.round(r.left + parseFloat(cs.paddingLeft || "0")) + "px");
      shell.style.setProperty("--sheet-r", Math.round(window.innerWidth - r.right + parseFloat(cs.paddingRight || "0")) + "px");
    }
    const behind = [...document.querySelectorAll(BEHIND)].filter((n) => !n.inert);
    const key = (e) => {
      if (e.key === "Escape") {
        try { if (document.querySelector(":popover-open")) return; } catch (err) { void err; }
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-esc="first"]')) return;
        e.preventDefault(); e.stopPropagation(); closeSheet(false); return;
      }
      if (e.key === "Tab") {
        const f = [...shell.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((n) => !n.disabled && n.tabIndex >= 0 && n.getClientRects().length);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1], a = document.activeElement;
        if (!shell.contains(a)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
      }
    };
    GLANCE.sheet = { shell, scrim, body, tabs, cur: null, behind, opener, key };
    document.body.append(scrim, shell);
    for (const n of behind) n.inert = true;
    document.addEventListener("keydown", key, true);
    scrim.addEventListener("click", () => closeSheet(false));
    x.addEventListener("click", () => closeSheet(false));
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => { seat(t.dataset.mod); });
      t.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const n = tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
        seat(n.dataset.mod);
        n.focus();
      });
    });
    seat(id);
    const on = tabs.find((t) => t.dataset.mod === id);
    if (on) on.focus();
  }

  const DOCK_WHY = { "m-movelab": "Not for index funds and funds: they have no single-company report or typical day.", "m-worlds": "Not on this card: no fitted smile to draw two worlds from.", "m-hedge": "Not on this card: no priced structures to hedge with.", "m-ideas": "Not on this card: the engine priced no ideas.", "m-network": UI.luxName ? "Not on this card: no flagged windows read." : "Not on this card: this page has no flow network to draw.", "m-volmap": "Not on this card: no fitted expiries to map.", "m-tape": "Not on this card: no prints read.", "m-fin": "Not for index funds and funds: they file no company statements." };

  function paintDock() {
    if (!dockEl) return;
    const mods = DOCK.filter(([m]) => $(m) || (GLANCE.sheet && GLANCE.sheet.cur === m));
    const gone = DOCK.filter((d) => !mods.includes(d));
    dockEl.hidden = !STATE.glance || !mods.length;
    let skip = $("ftSkipDock");
    if (!skip) {
      const first = document.querySelector("body > .flows-skip");
      if (first) { skip = h("a", { class: "flows-skip", id: "ftSkipDock", href: "#ftDock", onclick: (e) => { e.preventDefault(); const b = dockEl.querySelector(".ft-dock-b"); if (b) b.focus(); } }, "Skip to modules"); first.after(skip); }
    }
    if (skip) skip.hidden = dockEl.hidden;
    dockEl.replaceChildren(h("span", { class: "ft-dock-l" }, "Open in place"),
      ...mods.map(([m, label]) => { const b = h("button", { class: "ft-dock-b", type: "button", "data-mod": m, "aria-pressed": "false" }, label); b.addEventListener("click", () => openSheet(m, b)); return b; }),
      ...gone.map(([m, label]) => { const why = DOCK_WHY[m] || "Not built for this name."; return h("button", { class: "ft-dock-b", type: "button", "aria-disabled": "true", "data-mod": m, title: why, "aria-label": label + ": " + why, onclick: () => { const w = dockEl.querySelector(".ft-dock-why"); if (w) w.textContent = label + ": " + why; } }, label); }),
      h("span", { class: "ft-dock-why", role: "status" }),
      h("span", { class: "ft-dock-sp" }),
      h("a", { class: "ft-dock-a", href: "#ftGrid", "aria-expanded": String(!!STATE.all), onclick: (e) => { e.preventDefault(); closeSheet(true); STATE.all = !STATE.all; showGrid(); paintDock(); if (STATE.all) enterGrid(); else window.scrollTo({ top: 0, behavior: "instant" }); } }, STATE.all ? "Back to one screen" : "Every module, as one page"));
  }

  function enterGrid() {
    gridEl.setAttribute("tabindex", "-1");
    (diveEl && !diveEl.hidden ? diveEl : gridEl).scrollIntoView({ block: "start", behavior: "instant" });
    gridEl.focus({ preventScroll: true });
  }

  function showGrid() {
    const all = !STATE.glance || !!STATE.all;
    gridEl.hidden = !all;
    if (diveEl) diveEl.hidden = !(STATE.glance && STATE.all);
    if (all && STATE.glance) for (const id of DRESSED) dress(id);
    if (verdictEl.firstChild) homeVerdict();
  }

  function setGlance(on) {
    STATE.glance = on;
    if (!on) STATE.all = false;
    if (frameEl) frameEl.dataset.glance = on ? "on" : "off";
    showGrid();
  }

  function renderGlance(card) {
    paintRange();
    paintTabs();
    dropSurface();
    if (SURF.view === "surface" || SURF.pair) loadSurface();
    if (SURF.view === "response") loadResponse();
    paintDock();
    const opening = !GLANCE.ready;
    mountGlance();
    GLANCE.ready = true;
    if (opening && $("ftBars") && SURF.view === "price" && !/^(response|surface)$/.test(new URLSearchParams(location.search).get("chart") || "")) setView("bars");
    else if (SURF.view === "bars") loadBars();
  }

  function renderVerdict(card, neuron) {
    renderVerdictCard(card, neuron);
    seatVerdict();
    paintStrip(card, neuron);
    paintReading(neuron && neuron.read);
    nnSync();
    nnLoad();
  }

  function renderVerdictCard(card, neuron) {
    verdictEl.hidden = false;
    verdictEl.replaceChildren();
    const eng = engineOf(card);
    const n = neuron || { status: "unavailable" };
    const ok = n.status === "ok" && typeof n.summary === "string" && n.summary.trim();
    const own = ok ? null : cardRead(card, n);
    const tn = stanceOf(card, n);
    const head = h("div", { class: "ft-v-h" }, nnOrb());
    const mid = h("div", { class: "ft-v-m" });
    const gone = n.tier === "expired";
    const entries = shownIdeas(card, n);
    verdictEl.dataset.read = ok ? "neuron" : own ? "card" : "none";
    if (ok || own) {
      const said = ok ? n.summary.trim() : own.text;
      const caveat = ok ? (said.startsWith(STALE_LEAD) && said.length > STALE_LEAD.length + 1 ? STALE_LEAD : null) : own.stale ? STALE_LEAD : null;
      const body = ok && caveat ? said.slice(caveat.length).trim() : said;
      const [one, cut] = headline(body);
      mid.append(h("h2", { class: "ft-v-line", id: "ftVerdictT" }, typo(one)));
      const grades = ok ? entries.map((e) => (e.kind === "engine" ? (e.st ? vettedGrade(e.st, e.n) : null) : num(e.idea.robustness))).filter((v) => v !== null) : [];
      const st = ok ? (n.context && n.context.state ? n.context.state : null) : own.st;
      const word = ok ? (n.verdictWord || (st && st.word && st.state !== "undetermined" ? st.word : null)) : own.word;
      mid.append(h("div", { class: "ft-v-meta" },
        UI.capsule(dirWord(tn), { tone: tn }),
        caveat ? UI.stateButton(ST("stale", caveat), "Neuron") : null,
        word ? tag(word, { accent: true }) : null,
        grades.length ? h("span", { class: "ui-key" }, UI.robustness(Math.max(...grades)), "Robustness") : null,
        ok && n.generatedAt ? h("span", { class: "ui-key" }, glyph("clock"), F.time(n.generatedAt)) : null));
      const rest = cap(body.slice(cut).trim());
      const xid = "ftVerdictX";
      const meta = st ? stateMeta(st) : n.screen ? screenMeta(n.screen) : [];
      const src = ok ? (n.provenance || (n.llm ? "Worded by " + String(n.model || "the model").replace(/^@cf\//, "") : "Deterministic read, no model wording"))
        : "Read from the card, no model wording." + (n.status === "pending" ? (retryOf(n) !== null && n.note ? " " + n.note + " " + nextIn(retryOf(n)) : n.waited ? " " + n.note : " The Neuron's wording replaces it when it lands.") : "");
      const x = h("div", { class: "ft-v-x", id: xid }, h("div", null,
        caveat ? h("p", null, caveat) : null,
        rest ? h("p", null, typo(rest)) : null,
        st && st.chip ? h("p", { class: "ft-v-chip", id: "ftStateChip" }, st.chip) : null,
        meta.length ? h("dl", { class: "ft-v-dl", id: "ftStateMeta" }, meta.filter((m) => m[1]).map(([k, v]) => [h("dt", null, k), h("dd", null, v)])) : null,
        h("p", { class: "ft-v-src", id: "ftVerdictSrc" }, src),
        coverageLine(n.context) ? h("p", { class: "ft-v-src", id: "ftNeuronCov" }, coverageLine(n.context)) : null,
        ok && Array.isArray(n.refused) && n.refused.length ? h("p", { class: "ft-v-src" }, n.refused.length + " of the model's answers were refused (" + [...new Set(n.refused.map((r) => r && r.code).filter(Boolean))].join(", ") + ").") : null));
      const more = h("button", { class: "ft-more", type: "button", "aria-expanded": "false", "aria-controls": xid }, "More", glyph("chev"));
      more.addEventListener("click", () => { const o = more.getAttribute("aria-expanded") !== "true"; more.setAttribute("aria-expanded", String(o)); x.classList.toggle("is-open", o); });
      head.append(mid, more);
      verdictEl.append(head, x);
    } else {
      const status = typeof n.status === "string" ? n.status : "unavailable";
      const reason = n.why || (n.loading ? LOADING_READ : status === "pending" ? "Not published yet." : status === "quiet" ? "This card carries no reading to summarise." : "No read could be fetched for this name.");
      const st = ST(status === "pending" ? "pending" : status === "quiet" ? "quiet" : "unavailable", reason);
      mid.append(h("h2", { class: "ft-v-line is-empty", id: "ftVerdictT" }, n.loading ? "Loading the read" : "No read"));
      mid.append(h("div", { class: "ft-v-meta" }, UI.capsule(dirWord(tn), { tone: tn }), UI.stateButton(st, "Neuron")));
      head.append(mid);
      verdictEl.append(head);
    }
    const row = h("div", { class: "ft-ideas", role: "list", "aria-label": "Trade ideas" });
    if (entries.length) {
      entries.forEach((e, i) => row.append(e.kind === "engine" ? engineIdeaCard(e, card, i, eng) : legacyIdeaCard(e.idea, card, i)));
    } else if (n.screen) {
      row.append(screenIdea(n.screen));
    } else if (gone) {
      return;
    } else if (eng && eng.noTrade) {
      row.append(standAside(eng));
    } else if (!eng && !isIndex(card) && isDeep(card)) {
      row.append(h("article", { class: "ft-idea is-silent is-wide is-bare", role: "listitem" },
        mute(n.loading ? ST("pending", "The options engine did not price this card. Loading the Neuron's ideas.") : NA("The options engine did not price this card, and the Neuron published no idea."), "Ideas", 64)));
    }
    if (!row.childElementCount) return;
    row.classList.toggle("is-single", row.childElementCount === 1 && row.firstElementChild.classList.contains("is-wide"));
    if (eng && entries.length && entries.length < eng.structures.length) verdictEl.append(h("p", { class: "ft-note" }, "Showing the " + entries.length + " ranked first of " + eng.structures.length + " priced structures."));
    verdictEl.append(row);
    if (entries.some((e) => e.kind === "engine" && e.st)) {
      verdictEl.append(h("div", { class: "ft-ideas-k" }, legend([keyOf("--label-1", "ln", "At expiry"), dashKey("--accent", "Today"), keyOf("--accent", "dot", "Implied"), keyOf("--label-2", "dot", "Real world"), UI.calibTag()])));
    }
    const cut = () => {
      const max = row.scrollWidth - row.clientWidth;
      row.classList.toggle("is-cut-start", max > 1 && row.scrollLeft > 1);
      row.classList.toggle("is-cut-end", max > 1 && row.scrollLeft < max - 1);
    };
    row.addEventListener("scroll", cut, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(cut).observe(row);
    requestAnimationFrame(cut);
  }

  function mod(o) {
    const info = o.info && o.views && o.views.length > 1 ? () => { const d = o.info() || {}; return { ...d, sections: (d.sections || []).concat([{ title: "Coverage", lines: [coverageOf(o.views)] }]) }; } : o.info;
    const sec = UI.moduleCard({ id: o.id, title: o.title, state: o.st && o.st.state !== "ok" ? o.st : null, robustness: o.robustness, seg: o.seg || null,
      info, infoLabel: o.infoLabel || String(o.title).toLowerCase(), body: o.body, index: o.index || 0, enter: STATE.first });
    sec.classList.add("ft-m", "ft-lg" + o.span[1], "ft-md" + o.span[0]);
    const old = $(o.id);
    const had = !!(old && document.activeElement && old.contains(document.activeElement));
    if (old && (old.parentNode === gridEl || old.closest(".ft-sheet-b"))) old.replaceWith(sec); else gridEl.append(sec);
    if (had) { const b = sec.querySelector(".ui-seg-i[aria-selected=true]"); if (b) b.focus({ preventScroll: true }); }
    if (old && old.classList.contains("ls")) dress(o.id);
    return sec;
  }

  const PICKED = new Map();
  function viewer(label, all, first) {
    const list = all.filter((v) => !v.never);
    const box = h("div", { class: "ft-cbox" });
    const leg = h("div", { class: "ft-leg-row" });
    const kept = PICKED.has(label) ? list.findIndex((v) => v.label === PICKED.get(label) && v.st.state === "ok") : -1;
    let cur = kept >= 0 ? kept : first !== undefined && list[first] && list[first].st.state === "ok" ? first : list.findIndex((v) => v.st.state === "ok");
    if (cur < 0) cur = 0;
    let handle = null;
    const still = !STATE.first;
    const show = (i, user) => {
      cur = i;
      if (handle && handle.destroy) handle.destroy();
      handle = null;
      box.replaceChildren();
      leg.replaceChildren();
      const v = list[i];
      if (v.st.state !== "ok") { box.append(mute(v.st, v.name || v.label, v.h || 220)); return; }
      const host = h("div", { class: "ft-view" + (still && !user ? " is-still" : ""), "data-view": v.label });
      box.append(host);
      const r = v.draw(host) || {};
      handle = r.handle || null;
      if (r.legend && r.legend.length) leg.append(legend(r.legend));
    };
    const seg = list.length > 1 ? UI.segmented(label, list.map((v) => ({ label: v.label })), (i) => { PICKED.set(label, list[i].label); show(i, true); }, cur) : null;
    const go = (label) => { const i = list.findIndex((v) => v.label === label && v.st.state === "ok"); if (i >= 0 && i !== cur) { if (seg) seg.pick(i); show(i, true); } };
    return { seg, box, leg, go, start: () => show(cur), views: list };
  }

  const moneyPx = (v) => F.money(v, true);

  const curveOf = (e) => {
    const FQ = window.FlowsQuant;
    return e && e.smile && FQ && typeof FQ.smileGate === "function" ? FQ.smileGate(e.smile) : { state: "none", sound: false, why: "The curve check did not load." };
  };
  const drawable = (e) => { const g = curveOf(e); return g.sound || g.state === "flat"; };

  function worldsExpiry(eng, lead) {
    const ex = Array.isArray(eng.expiries) ? eng.expiries.filter((e) => e && e.smile && e.forward && drawable(e)) : [];
    if (!ex.length) return { list: ex, pick: -1 };
    let pick = lead ? ex.findIndex((e) => e.expiry === lead.expiry) : -1;
    if (pick < 0) {
      const pm = (STATE.card.panels || {}).pricedMove;
      const want = pm && num(pm.sessions) ? pm.sessions : 10;
      pick = ex.reduce((b, e, i) => (Math.abs((e.sessions || 0) - want) < Math.abs((ex[b].sessions || 0) - want) ? i : b), 0);
    }
    return { list: ex, pick };
  }

  const WORLD_CELLS = 40;
  function worldsData(eng, exp) {
    const FQ = window.FlowsQuant;
    if (!FQ || typeof FQ.sliceFromSummary !== "function") return { st: ST("unavailable", "The pricing module did not load, so the two distributions cannot be drawn on this page.") };
    const slice = FQ.sliceFromSummary(exp);
    if (!slice) return { st: ST("unavailable", "The " + exp.expiry + " expiry carries no fitted smile.") };
    const S = num(eng.spot);
    const pLaw = eng.pLaw ? FQ.lawAtSessions(eng.pLaw, { sessions: exp.sessions, forwardOverSpot: slice.F / S, S }) : null;
    const qCdf = (x) => FQ.riskNeutralCdf(slice, x);
    const pCdf = pLaw ? (x) => FQ.lawIntervalsProb(pLaw, [[0, x]]) : null;
    const pQ = (u) => { if (!pCdf) return null; let lo = S * 0.2, hi = S * 3; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (pCdf(m) < u) lo = m; else hi = m; } return (lo + hi) / 2; };
    const qQ = (u) => FQ.riskNeutralQuantile(slice, u);
    const ends = [qQ(0.004), qQ(0.996)].concat(pCdf ? [pQ(0.004), pQ(0.996)] : []).filter((v) => num(v) !== null);
    const lo = Math.min(...ends, S * 0.97), hi = Math.max(...ends, S * 1.03);
    const dx = (hi - lo) / WORLD_CELLS;
    const xs = [], q = [], p = [];
    let qa = qCdf(lo), pa = pCdf ? pCdf(lo) : null;
    for (let i = 0; i < WORLD_CELLS; i++) {
      const b = lo + (i + 1) * dx;
      const qb = qCdf(b), pb = pCdf ? pCdf(b) : null;
      xs.push(lo + (i + 0.5) * dx);
      q.push(Math.max(0, qb - qa) / dx);
      p.push(pCdf ? Math.max(0, pb - pa) / dx : null);
      qa = qb; pa = pb;
    }
    const band = (fn) => (fn ? [fn(0.1587), fn(0.8413)] : null);
    const qBand = band(qQ), pBand = pCdf ? band(pQ) : null;
    const lerp = (arr, x) => {
      const t = clamp((x - xs[0]) / dx, 0, xs.length - 1), i = Math.min(xs.length - 2, Math.floor(t));
      return arr[i] + (arr[i + 1] - arr[i]) * (t - i);
    };
    return { st: pCdf ? OK : ST("quiet", "The card carries no real-world law for this horizon, so only the implied distribution is drawn."), S, lo, hi, dx, xs, q, p, lerp, qCdf, pCdf, qBand, pBand, exp, F: slice.F };
  }

  function buildWorlds(card) {
    const eng = engineOf(card);
    const ideas = ideaEntries(card, STATE.neuron).filter((e) => e.kind === "engine" && e.st);
    const lead = ideas.length ? ideas[0].st : null;
    const title = "Two worlds";
    if (!eng && (isIndex(card) || !isDeep(card))) return;
    if (!eng) {
      const st = NA("The options engine did not price this card. The two distributions need its smile fit per expiry and its real-world GARCH law.");
      mod({ id: "m-worlds", title, span: [12, 8], st, body: [mute(st, title, 260)], index: 2,
        info: () => ({ title: "Two worlds", state: st.state, lead: st.reason }) });
      return;
    }
    const { list, pick } = worldsExpiry(eng, lead);
    if (pick < 0) {
      const st = ST("unavailable", "No expiry on this card has a curve that passed its checks.");
      mod({ id: "m-worlds", title, span: [12, 8], st, body: [mute(st, title, 260)], index: 2, info: () => ({ title, state: st.state, lead: st.reason }) });
      return;
    }
    const metricsBox = h("div");
    let curExp = list[pick];
    const keep = new Set([list[pick]]);
    for (const want of [7, 30, 90, 180]) {
      const c = list.filter((e) => !keep.has(e)).sort((a, b) => Math.abs((a.dte || 0) - want) - Math.abs((b.dte || 0) - want))[0];
      if (c && keep.size < 5) keep.add(c);
    }
    const shown = list.filter((e) => keep.has(e)).sort((a, b) => (a.dte || 0) - (b.dte || 0));
    const views = shown.map((e) => ({ label: (e.dte || "?") + "d", name: title + " " + e.expiry, st: OK, draw: (host) => { curExp = e; return drawWorlds(host, card, eng, e, lead, metricsBox); } }));
    const vw = viewer("Horizon", views, shown.indexOf(list[pick]));
    GLANCE.worlds = (iso) => { const e = shown.find((x) => x.expiry === iso); if (e && !PICKED.has("Horizon")) vw.go((e.dte || "?") + "d"); };
    mod({ id: "m-worlds", title, span: [12, 8], seg: vw.seg, views: vw.views, body: [metricsBox, vw.box, vw.leg], index: 2,
      info: () => {
        const e = curExp;
        const d = worldsData(eng, e);
        return {
          title: "Two worlds", asOf: eng.asOf || null,
          lead: "The market's price of the future against the future this name's own history implies, on one price axis at the " + e.expiry + " expiry (" + e.dte + " days, " + e.sessions + " sessions).",
          facts: [["Implied (Q)", (e.smile.method === "flat" ? "a lognormal density at the one volatility published for this expiry" : "the risk-neutral density of the fitted " + (e.smile.method || "smile").toUpperCase() + " smile") + ", forward " + F.px(e.forward.F)],
            ["Real world (P)", eng.pLaw ? "the engine's " + (eng.pLaw.model || "real-world").toUpperCase() + " law at " + e.sessions + " sessions, drift-neutral to the forward" : null],
            ["Implied 68% range", d.qBand ? F.px(d.qBand[0]) + " – " + F.px(d.qBand[1]) : null], ["Real-world 68% range", d.pBand ? F.px(d.pBand[0]) + " – " + F.px(d.pBand[1]) : null],
            ["Smile fit", e.smile ? "RMSE " + fx(e.smile.rmseIvPts, 3) + " vol pts" + SEP + e.smile.n + " strikes" : null], ["Law grade", eng.pLaw ? String(eng.pLaw.grade) + " of 3" : null],
            ["Horizons", shown.length < list.length ? shown.length + " of " + list.length + " fitted expiries: the lead idea's and those nearest one week, one month, three and six months" : null]],
          notes: ["Scrub the chart to read the probability of finishing below any price under each world, and the gap between them in points. Where the real world puts more weight than the market, the market is charging less than history implies; where it puts less, the market is charging more.",
            lead ? "Dashed rules are the lead idea's breakevens; the strip under the axis is where it makes (green) or loses (red) money at expiry." : null,
            d.xs ? "Both curves stand on the same " + d.xs.length + " price cells of $" + F.px(d.dx) + ": each cell's height is that world's exact probability of finishing inside it, differenced from its own distribution function and divided by the width, so the area under either curve between two prices is that world's probability and the two are drawn at one resolution. The line joins the cells; the scrubbed figures are read from the distribution functions themselves." : null],
        };
      } });
    vw.start();
  }

  function drawWorlds(host, card, eng, e, lead, metricsBox) {
    const d = worldsData(eng, e);
    if (!d.xs) { host.append(mute(d.st, "Two worlds", 260)); return {}; }
    const S = d.S;
    const half = (b) => (b ? (b[1] - b[0]) / 2 / S : null);
    const qm = half(d.qBand), pmv = half(d.pBand);
    const leadHere = lead && lead.expiry === e.expiry ? lead : null;
    const popQ = leadHere && leadHere.prob ? leadHere.prob.popQ : null, popP = leadHere && leadHere.prob ? leadHere.prob.popP : null;
    metricsBox.replaceChildren(mets([
      metric("Implied", qm === null ? DASH : "±" + F.pct(qm), { key: keyOf("--accent", "dot", ""), sub: day(e.expiry) + SEP + e.sessions + " sessions" }),
      metric("Real world", pmv === null ? DASH : "±" + F.pct(pmv), { key: keyOf("--label-2", "dot", ""), sub: eng.pLaw ? String(eng.pLaw.model || "law").toUpperCase() : null, state: pmv === null ? d.st : null }),
      metric("Premium", qm !== null && pmv ? F.pct(qm / pmv - 1, 0, true) : DASH, { tone: qm !== null && pmv ? (qm > pmv ? "short" : qm < pmv ? "long" : null) : null, sub: qm !== null && pmv ? (qm > pmv ? "Market wider" : qm < pmv ? "Market narrower" : "Level") : null }),
      metric("Lead PoP", num(popP) === null ? DASH : popText(popP), { sub: num(popQ) === null ? null : popText(popQ) + " implied", state: leadHere ? null : ST("quiet", lead ? "The lead idea expires " + lead.expiry + ", not at this horizon." : "No priced idea leads this card.") }),
    ], { min: 104 }));
    const handle = C.mount(host, (el, w, animate) => {
      const H = heightFor([220, 250, 270], w);
      const top = 34, bot = 44, left = 6, right = 6;
      const x = C.lin(d.lo, d.hi, left, w - right);
      const ymax = Math.max(...d.q, ...d.p.filter((v) => v !== null)) * 1.08 || 1;
      const base = H - bot;
      const y = C.lin(0, ymax, base, top);
      const svg = C.svgRoot(el, w, H, animate, card.ticker + " implied and real-world distributions at " + e.expiry);
      const accent = cssVar("--accent"), pInk = cssVar("--label-2");
      if (leadHere) {
        const pay = payoffPoints(leadHere, S);
        if (pay && pay.points.length > 1) {
          const P0 = pay.points;
          const at = (xv) => { for (let i = 1; i < P0.length; i++) if (xv <= P0[i][0]) { const a = P0[i - 1], b = P0[i]; return a[1] + (b[1] - a[1]) * (xv - a[0]) / ((b[0] - a[0]) || 1); } return P0[P0.length - 1][1]; };
          const sy = base + 8;
          const g = fadeG(700, svg);
          let runStart = d.lo, runSign = Math.sign(at(d.lo));
          const flush = (a, b, sg) => { if (b <= a) return; s("rect", { x: x(a), y: sy, width: Math.max(1, x(b) - x(a)), height: 4, rx: 2, fill: cssVar(sg > 0 ? "--up-mark" : sg < 0 ? "--down-mark" : "--label-3"), "fill-opacity": 0.85 }, g); };
          for (let i = 1; i <= 120; i++) {
            const xv = d.lo + (d.hi - d.lo) * i / 120;
            const sg = Math.sign(at(xv));
            if (sg !== runSign || i === 120) { flush(runStart, xv, runSign); runStart = xv; runSign = sg; }
          }
          for (const b of leadHere.breakevens || []) {
            if (num(b) === null || b < d.lo || b > d.hi) continue;
            s("line", { x1: x(b), x2: x(b), y1: top, y2: base, stroke: cssVar("--label-3"), "stroke-width": 1, "stroke-dasharray": "3 3" }, g);
            C.marker(g, "ring", x(b), sy + 2, cssVar("--label-1"), 4);
          }
        }
      }
      const path = (vals) => C.monoPath(d.xs.map((xv, i) => [x(xv), y(vals[i])]));
      const area = (vals) => path(vals) + `L${x(d.xs[d.xs.length - 1]).toFixed(1)} ${base}L${x(d.xs[0]).toFixed(1)} ${base}Z`;
      if (d.pCdf) s("path", { d: area(d.p), fill: C.vGrad(svg, pInk, 0.2, 0.03), class: "fade", style: { "--delay": "300ms" } }, svg);
      s("path", { d: area(d.q), fill: C.vGrad(svg, accent, 0.3, 0.04), class: "fade", style: { "--delay": "250ms" } }, svg);
      if (d.pCdf) s("path", { d: path(d.p), class: "ln draw ft-wp", stroke: pInk, "stroke-width": 1.5, pathLength: 1, style: { "--delay": "160ms" } }, svg);
      s("path", { d: path(d.q), class: "ln draw ft-wq", stroke: accent, pathLength: 1 }, svg);
      s("line", { x1: left, x2: w - right, y1: base, y2: base, class: "base" }, svg);
      const lg = fadeG(600, svg);
      for (const l of levelList(card)) {
        if (l.px < d.lo || l.px > d.hi) continue;
        const def = C.LEVELS[l.kind];
        C.marker(lg, def.shape, x(l.px), base - 6, cssVar(def.color), 3.4);
      }
      const sx = x(S);
      s("line", { x1: sx, x2: sx, y1: top - 10, y2: base, stroke: cssVar("--label-1"), "stroke-width": 1.25 }, svg);
      const st = F.px(S), pw = st.length * 6.4 + 12;
      const px0 = clamp(sx - pw / 2, 0, w - pw);
      s("rect", { x: px0, y: top - 28, width: pw, height: 18, rx: 9, fill: cssVar("--label-1") }, svg);
      s("text", { x: px0 + pw / 2, y: top - 15.5, text: st, "text-anchor": "middle", class: "tx-b tx-ink" }, svg);
      for (const t of C.niceTicks(d.lo, d.hi, w < 600 ? 4 : 6)) if (Math.abs(x(t) - sx) > 26) s("text", { x: x(t), y: H - 6, text: String(t), "text-anchor": "middle" }, svg);
      const fine = [];
      for (let k = 0; k <= 120; k++) fine.push(d.xs[0] + (d.xs[d.xs.length - 1] - d.xs[0]) * k / 120);
      C.scrub(el, svg, {
        xs: fine.map(x), top, bottom: base, label: "Implied against real-world distribution",
        onMove: (i) => {
          const xv = fine[i];
          const qc = d.qCdf(xv), pc = d.pCdf ? d.pCdf(xv) : null;
          const gap = pc === null ? null : pc - qc;
          return {
            dots: [{ x: x(xv), y: y(d.lerp(d.q, xv)), color: "--accent" }].concat(d.pCdf ? [{ x: x(xv), y: y(d.lerp(d.p, xv)), color: "--label-2" }] : []),
            parts: [C.part("Below " + F.px(xv), "k"), C.part("Q", "k"), h("b", null, ratioP(qc)), pc === null ? null : C.part("P", "k"), pc === null ? null : h("b", null, ratioP(pc)),
              gap === null ? null : C.part((gap > 0 ? "+" : gap < 0 ? MINUS : "") + Math.abs(gap * 100).toFixed(0) + " pts", null, Math.abs(gap) < 0.005 ? null : gap > 0 ? "long" : gap < 0 ? "short" : null)],
          };
        },
      });
    });
    return { handle, legend: [keyOf("--accent", "", "Implied"), d.pCdf ? keyOf("--label-2", "ln", "Real world") : null, d.pCdf ? UI.calibTag() : null, keyOf("--label-1", "ln", "Spot"),
      leadHere ? keyOf("--label-1", "ring", "Breakeven") : null, leadHere ? keyOf("--up-mark", "", "Profit") : null,
      ...Object.values(levelsOf(card)).filter((l) => LVL_KEY[l.kind] && l.px >= d.lo && l.px <= d.hi).map((l) => keyOf(...LVL_KEY[l.kind]))] };
  }

  const RAMP_OPACITY = [0.24, 0.43, 0.62, 0.81, 1];
  const RAMP_FACTORS = [1.5, 2, 3, 5, 10];
  function surfaceRamp(sf) {
    const cap = num(sf.scaleCap) !== null && sf.scaleCap > 0 ? sf.scaleCap : null;
    if (!cap) return null;
    const mags = [];
    for (const row of sf.grid) for (const v of row) if (num(v) !== null && v !== 0) mags.push(Math.abs(v));
    mags.sort((a, b) => a - b);
    if (!mags.length) return null;
    const at = (p) => mags[Math.min(mags.length - 1, Math.max(0, Math.round(p * (mags.length - 1))))];
    const top = Math.min(cap, at(0.98));
    if (!(top > 0)) return null;
    const bottom = Math.max(at(0.1), top / 1e4);
    const steps = RAMP_OPACITY.length;
    let factor = RAMP_FACTORS[RAMP_FACTORS.length - 1];
    if (top > bottom * 1.05) {
      const want = Math.pow(top / bottom, 1 / steps);
      factor = RAMP_FACTORS.reduce((a, b) => (Math.abs(Math.log(b) - Math.log(want)) < Math.abs(Math.log(a) - Math.log(want)) ? b : a));
    }
    const lg = Math.log(factor);
    return { cap, top, factor, floor: top / Math.pow(factor, steps - 1),
      shade: (v) => RAMP_OPACITY[clamp(steps - 1 - Math.floor(Math.log(top / Math.abs(v)) / lg + 1e-9), 0, steps - 1)] };
  }

  function gammaGrid(host, card, sf) {
    const lv = levelsOf(card);
    const cap = num(sf.scaleCap) !== null && sf.scaleCap > 0 ? sf.scaleCap : null;
    const ramp = surfaceRamp(sf);
    const order = sf.strikes.map((k, i) => i).reverse();
    const atS = num(sf.atSpot);
    const walls = { call: lv.call_wall ? lv.call_wall.px : null, put: lv.put_wall ? lv.put_wall.px : null };
    const label = card.ticker + " gamma by strike (rows) and expiry (columns); " + (ramp ? "shade steps by a factor of " + ramp.factor + " up to " + F.num(ramp.top) + " Γ" : "shade carries no magnitude") + (cap ? ", slashed cells are beyond the colour cap" : "") +
      "; hatched cells are short gamma, dotted cells were measured at exactly zero, and dashed outlines are strike and expiry pairs the feed did not return";
    return C.mount(host, (el, w, animate) => {
      const R = order.length, N = sf.expiries.length;
      const phone = w < 600;
      const left = phone ? 50 : 58, top = 20, bottom = 4, right = 2;
      const ch = phone ? 14 : 16;
      const cw = (w - left - right) / N;
      const H = top + R * ch + bottom;
      const svg = C.svgRoot(el, w, H, animate, label);
      const pid = "ftHatch" + Math.random().toString(36).slice(2, 8);
      const defs = s("defs", null, svg);
      const pat = s("pattern", { id: pid, width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
      s("line", { x1: 0, y1: 0, x2: 0, y2: 5, stroke: cssVar("--label-1"), "stroke-opacity": 0.35, "stroke-width": 1.4 }, pat);
      sf.expiries.forEach((e, c) => s("text", { x: left + c * cw + cw / 2, y: 12, text: day(e), "text-anchor": "middle", class: "tx-3 ft-gx" }, svg));
      const every = R > 18 ? 2 : 1;
      const pos = cssVar("--g-long"), neg = cssVar("--g-short");
      order.forEach((i, r) => {
        const k = sf.strikes[i];
        const yy = top + r * ch;
        const isSpot = atS !== null && Math.abs(k - atS) < 1e-9;
        const wall = walls.call !== null && Math.abs(k - walls.call) < 1e-9 ? "call" : walls.put !== null && Math.abs(k - walls.put) < 1e-9 ? "put" : null;
        if (r % every === 0 || isSpot || wall) s("text", { x: left - (wall ? 14 : 6), y: yy + ch / 2 + 3.5, text: K(k), "text-anchor": "end", class: "ft-gy" + (isSpot ? " tx-1 tx-b" : "") }, svg);
        if (wall) s("circle", { cx: left - 7, cy: yy + ch / 2, r: 3, fill: cssVar(wall === "call" ? "--lvl-call" : "--lvl-put"), class: "ft-gw is-" + wall }, svg);
        if (isSpot) s("rect", { x: left - 1, y: yy, width: w - left - right + 2, height: ch, rx: 3, fill: "none", stroke: cssVar("--label-1"), "stroke-width": 1, class: "ft-gs" }, svg);
        for (let c = 0; c < N; c++) {
          const v = sf.grid[i] ? sf.grid[i][c] : null;
          const xx = left + c * cw;
          const box = { x: xx + 1, y: yy + 1, width: Math.max(0, cw - 2), height: ch - 2, rx: 2.5 };
          if (v === null || v === undefined || num(v) === null) { s("rect", { ...box, x: xx + 1.5, y: yy + 1.5, width: Math.max(0, cw - 3), height: ch - 3, fill: "none", stroke: cssVar("--label-4"), "stroke-dasharray": "2 2", class: "ft-gv is-void" }, svg); continue; }
          if (v === 0) {
            s("rect", { ...box, fill: cssVar("--fill-4"), class: "ft-gv is-zero" }, svg);
            s("circle", { cx: xx + cw / 2, cy: yy + ch / 2, r: 1.6, fill: cssVar("--label-3"), class: "ft-gz" }, svg);
            continue;
          }
          const a = ramp ? ramp.shade(v) : 0.6;
          s("rect", { ...box, fill: v > 0 ? pos : neg, "fill-opacity": a.toFixed(3), class: "ft-gv " + (v > 0 ? "is-pos" : v < 0 ? "is-neg" : "is-zero") + " fade", style: { "--delay": c * 40 + "ms" } }, svg);
          if (v < 0) s("rect", { ...box, fill: "url(#" + pid + ")", class: "ft-gh" }, svg);
          if (cap && Math.abs(v) > cap) {
            const m = Math.min(cw, ch) - 6;
            const cx = xx + cw / 2, cy = yy + ch / 2;
            s("line", { x1: cx - m / 2, y1: cy + m / 2, x2: cx + m / 2, y2: cy - m / 2, stroke: cssVar("--label-1"), "stroke-width": 1.5, "stroke-linecap": "round", class: "ft-gc" }, svg);
          }
        }
      });
      const hl = s("rect", { class: "cell-hl", x: -99, y: -99, width: Math.max(0, cw - 1), height: ch - 1, rx: 3 }, svg);
      const readout = h("div", { class: "ui-readout", "aria-hidden": "true" });
      el.append(readout);
      el.tabIndex = 0;
      el.setAttribute("role", "group");
      el.setAttribute("aria-roledescription", "chart");
      el.setAttribute("aria-label", label + ". Use the arrow keys to move between cells.");
      let cur = [Math.max(0, order.findIndex((i) => atS !== null && Math.abs(sf.strikes[i] - atS) < 1e-9)), N - 1];
      const show = (r, c) => {
        cur = [r, c];
        const i = order[r], v = sf.grid[i] ? sf.grid[i][c] : null;
        hl.setAttribute("x", left + c * cw + 0.5);
        hl.setAttribute("y", top + r * ch + 0.5);
        readout.replaceChildren(C.part(day(sf.expiries[c]), "k"), h("b", null, K(sf.strikes[i])),
          num(v) === null ? C.part("not returned", "k") : v === 0 ? C.part("measured zero", "k") : C.part(F.num(v, true) + " Γ" + (cap && Math.abs(v) > cap ? " (off scale)" : ""), null, v > 0 ? "long" : v < 0 ? "short" : null));
        readout.classList.add("is-on");
        const rw = readout.offsetWidth;
        readout.style.left = clamp(left + c * cw + cw / 2 - rw / 2, 0, Math.max(0, w - rw)) + "px";
        readout.style.top = Math.max(0, top + r * ch - 32) + "px";
      };
      const hide = () => { readout.classList.remove("is-on"); hl.setAttribute("x", -99); };
      el.addEventListener("pointermove", (e) => {
        const b = svg.getBoundingClientRect();
        const c = Math.floor((e.clientX - b.left - left) / cw), r = Math.floor((e.clientY - b.top - top) / ch);
        if (c >= 0 && c < N && r >= 0 && r < R) show(r, c); else hide();
      });
      el.addEventListener("pointerleave", hide);
      el.addEventListener("blur", hide);
      el.addEventListener("keydown", (e) => {
        const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (!d) { if (e.key === "Escape") hide(); return; }
        e.preventDefault();
        show(clamp(cur[0] + d[0], 0, R - 1), clamp(cur[1] + d[1], 0, N - 1));
      });
    });
  }

  function hatchKey(color, label) {
    const k = keyOf(color, "", label);
    k.firstChild.classList.add("ft-hatch");
    return k;
  }
  function gridLegend(sf) {
    const r = surfaceRamp(sf);
    const ramp = r ? h("span", { class: "ui-key ft-ramp", role: "img", "aria-label": "Shade steps by a factor of " + r.factor + " from " + F.num(r.floor) + " up to " + F.num(r.top) + " Γ" },
      h("span", { class: "ft-ramp-s", "aria-hidden": "true" }, RAMP_OPACITY.map((o) => h("i", { style: { "--c": cssVar("--g-long"), opacity: String(o) } }))),
      F.num(r.floor) + " – " + F.num(r.top) + " Γ") : null;
    return [ramp, keyOf("--g-long", "", "Long γ"), hatchKey("--g-short", "Short γ"), keyOf("--label-3", "dot", "Zero"), keyOf("--label-4", "ring", "Not returned"), r ? keyOf("--label-1", "ln", "Off scale") : null];
  }
  function gridNotes(sf) {
    const cap = num(sf.scaleCap) !== null && sf.scaleCap > 0 ? sf.scaleCap : null;
    const ramp = surfaceRamp(sf);
    const voids = sf.grid.reduce((a, row) => a + row.filter((v) => num(v) === null).length, 0);
    const zeros = sf.grid.reduce((a, row) => a + row.filter((v) => v === 0).length, 0);
    const clipped = num(sf.clipped) || 0;
    return [
      ramp ? "Shade steps by a factor of " + ramp.factor + " from " + F.num(ramp.floor) + " up to " + F.num(ramp.top) + " Γ, darker for more gamma, in five steps read off the grid's own cells, so the bulk of the book is not washed out by its largest cell." : null,
      cap ? "Colour is capped at " + F.num(cap) + " Γ; " + (clipped ? clipped + (clipped === 1 ? " cell exceeds it (peak " + F.num(sf.peak) + " Γ) and is" : " cells exceed it (peak " + F.num(sf.peak) + " Γ) and are") + " drawn at full strength with a slash." : "no cell exceeds it.")
        : "This surface was published before the colour scale existed, so shade carries no magnitude here: a flat-looking grid is not a uniform book.",
      "Short-gamma cells are hatched as well as coloured, so sign survives without hue.",
      zeros ? zeros + (zeros === 1 ? " pair was" : " pairs were") + " measured at exactly zero, drawn with a dot: zero is neither long nor short." : null,
      voids ? voids + (voids === 1 ? " strike and expiry pair was" : " strike and expiry pairs were") + " not returned by the feed and " + (voids === 1 ? "is" : "are") + " drawn as a dashed outline, not as zero." : null,
      num(sf.strikesTotal) !== null && sf.strikesTotal > sf.strikesShown ? "The grid shows " + sf.strikesShown + " of " + sf.strikesTotal + " strikes, the band around spot." : null,
    ];
  }

  function tapePrem() {
    const p = STATE.tape && STATE.tape.prem;
    return p && p.status === "ok" && Array.isArray(p.t) && p.t.length > 1 ? p : null;
  }
  const tapeSub = (word, p) => (STATE.tapeLive ? word : "to " + F.time(p.t[p.t.length - 1]));

  function pathLegs(card) {
    const tp = tapePrem();
    if (tp) {
      const d = Array.isArray(tp.nd) ? tp.nd.map((v) => num(v)) : tp.t.map(() => null);
      const u = STATE.tape.units || {};
      return { src: "tape", times: tp.t.map((t) => F.time(t, false)), zone: " TRT", d, p: tp.net.map((v) => num(v)), calls: tp.ncp, puts: tp.npp, centroid: null, dUnit: str(u.nd), pUnit: str(u.net) };
    }
    const P = (card.panels || {}).path;
    if (!P || P.status !== "ok" || !Array.isArray(P.series)) return null;
    const ser = P.series.filter((r) => Array.isArray(r));
    const ck = UI.tickerGlance.model.pathClock(P);
    return { src: "card", times: ser.map((_, i) => { const t = ck.at(i, ser.length); return t !== null ? F.time(t, false) : i === 0 && ck.start !== null ? F.time(ck.start, false) : ""; }), zone: " TRT", d: ser.map((r) => num(r[0])), p: ser.map((r) => num(r[1])),
      centroid: num(P.centroid), dUnit: P.netDeltaUnit || null, pUnit: P.netPremiumUnit || null, panel: P };
  }

  function pathChart(host, card, L) {
    const hasP = L.p.some((v) => num(v) !== null && v !== 0);
    const mD = Math.max(...L.d.map((v) => Math.abs(num(v) || 0)), 0) || 1;
    const mP = Math.max(...L.p.map((v) => Math.abs(num(v) || 0)), 0) || 1;
    const label = card.ticker + " session path: cumulative net delta" + (L.dUnit ? " (" + L.dUnit + ")" : "") + (hasP ? " and cumulative net premium" + (L.pUnit ? " (" + L.pUnit + ")" : "") + ", each scaled to its own extreme" : "; no net premium leg, because the session carried none");
    const handle = C.mount(host, (el, w, animate) => {
      const H = heightFor([200, 220, 240], w);
      const left = 10, right = 10, top = 14, bot = 24;
      const n = L.d.length;
      const x = (i) => left + (n > 1 ? i / (n - 1) : 0.5) * (w - left - right);
      const norm = L.d.map((v) => (num(v) === null ? null : v / mD)).concat(hasP ? L.p.map((v) => (num(v) === null ? null : v / mP)) : []).filter((v) => v !== null);
      const flatPath = !norm.some((v) => v !== 0);
      const nLo = flatPath ? -1 : Math.min(0, ...norm), nHi = flatPath ? 1 : Math.max(0, ...norm), span = nHi - nLo;
      const yN = (u) => top + ((nHi - u) / span) * (H - top - bot);
      const mid = yN(0);
      const yD = (v) => yN(v / mD), yP = (v) => yN(v / mP);
      const svg = C.svgRoot(el, w, H, animate, label);
      s("line", { x1: left, x2: w - right, y1: mid, y2: mid, class: "base ft-pz" }, svg);
      if (num(L.centroid) !== null) {
        const cx = left + L.centroid * (w - left - right);
        s("line", { x1: cx, x2: cx, y1: top - 4, y2: H - bot, stroke: cssVar("--label-3"), "stroke-width": 1, "stroke-dasharray": "2 3", class: "ft-pc" }, svg);
      }
      const pts = (vals, y) => vals.map((v, i) => (num(v) === null ? null : [x(i), y(v)])).filter(Boolean);
      const dp = pts(L.d, yD);
      if (hasP) {
        const pp = pts(L.p, yP);
        s("path", { d: C.pathOf(pp), fill: "none", stroke: cssVar("--s-orange"), "stroke-width": 1.6, "stroke-dasharray": "5 3", class: "ln draw ft-pp", pathLength: 1, style: { "--delay": "120ms" } }, svg);
        const e = pp[pp.length - 1];
        if (e) s("rect", { x: e[0] - 3.5, y: e[1] - 3.5, width: 7, height: 7, fill: cssVar("--ground-base"), stroke: cssVar("--s-orange"), "stroke-width": 1.6, class: "ft-ppe" }, svg);
      }
      if (dp.length > 1) {
        s("path", { d: C.pathOf(dp), fill: "none", stroke: cssVar("--accent"), "stroke-width": 1.8, class: "ln draw ft-pd", pathLength: 1 }, svg);
        const e = dp[dp.length - 1];
        s("circle", { cx: e[0], cy: e[1], r: 3.5, fill: cssVar("--accent"), class: "ft-pde" }, svg);
      }
      const ticks = Math.min(5, n);
      for (let t = 0; t < ticks; t++) {
        const i = Math.round((t * (n - 1)) / Math.max(1, ticks - 1));
        s("text", { x: x(i), y: H - 6, text: String(L.times[i] || ""), "text-anchor": t === 0 ? "start" : t === ticks - 1 ? "end" : "middle" }, svg);
      }
      C.scrub(el, svg, { xs: L.d.map((_, i) => x(i)), top, bottom: H - bot, label,
        onMove: (i) => ({ dots: [num(L.d[i]) !== null ? { x: x(i), y: yD(L.d[i]), color: "--accent" } : null, hasP && num(L.p[i]) !== null ? { x: x(i), y: yP(L.p[i]), color: "--s-orange" } : null].filter(Boolean),
          parts: [C.part(L.times[i] ? L.times[i] + L.zone : "Step " + (i + 1) + " of " + L.d.length, "k"), C.part("Δ", "k"), h("b", { "data-tone": tone(L.d[i]) }, F.num(L.d[i], true)), hasP ? C.part("Premium", "k") : null, hasP ? h("b", { "data-tone": tone(L.p[i]) }, F.money(L.p[i], true)) : null] }) });
    });
    return { handle, legend: [keyOf("--accent", "ln", "Delta ±" + F.num(mD)), hasP ? keyOf("--s-orange", "ln", "Premium ±" + F.money(mP)) : null, num(L.centroid) !== null ? keyOf("--label-3", "ln", "Mean minute") : null] };
  }

  function pathNotes(card, L) {
    if (!L) return [];
    const P = L.panel;
    const hasP = L.p.some((v) => num(v) !== null && v !== 0);
    const out = [L.src === "tape" ? "Drawn from this session's " + (STATE.tapeLive ? "live prints" : "prints, read " + tapeSub("", tapePrem())) + "; the path signature below is the card's, from the session it describes." : null,
      "Each leg is scaled to its own extreme, so both reach full height: net delta in " + (L.dUnit || (L.src === "tape" ? "a unit the live feed does not state" : "the unit the card publishes")) + (hasP ? ", net premium in " + (L.pUnit || "dollars") + "." : "."),
      hasP ? null : "The session carried no net premium in either direction, so only the delta leg is drawn."];
    if (P && num(P.persistence) === null && !("persistence" in P)) out.push("This card was built before the path signature was published, so persistence, concentration and the mean minute are not stated, and no mean-minute rule is drawn.");
    else if (P) {
      if (num(P.concentration) !== null) out.push("The busiest 5% of minutes carried " + Math.round(P.concentration * 100) + "% of the delta moved, against the 5% a uniform session would put there.");
      if (num(P.persistence) !== null) out.push(Math.round(P.persistence * 100) + "% of minutes ran with the net direction, against 50% for no direction.");
      if (num(P.centroid) !== null) out.push("The delta-weighted mean minute sits " + Math.round(P.centroid * 100) + "% of the way through the session, drawn as the dotted rule.");
    }
    return out;
  }

  function pathFacts(card) {
    const P = (card.panels || {}).path;
    const pc = (v) => (num(v) === null ? DASH : Math.round(v * 100) + "%");
    if (!P || P.status !== "ok") return [];
    return [["Net delta", F.num(P.netDelta, true) + (P.netDeltaUnit ? SEP + P.netDeltaUnit : "")], ["Net premium", F.money(P.netPremium, true) + (P.netPremiumUnit ? SEP + P.netPremiumUnit : "")],
      ["Minutes", num(P.minutes) === null ? null : String(P.minutes)], ["Minutes with the direction", pc(P.persistence)], ["Busiest 5% of minutes", pc(P.concentration)], ["Weighted mean minute", pc(P.centroid)]];
  }

  function greekLegs(host, key, p) {
    const rows = (p.rows || []).filter((r) => isoOk(r.expiry));
    const name = key === "deltaExposure" ? "Delta" : key[0].toUpperCase() + key.slice(1);
    const label = name + " by expiry, the call and put legs as the feed signed them, in " + p.unit;
    return C.mount(host, (el, w, animate) => {
      const H = w < 600 ? 84 : 92;
      const left = 4, right = 4, top = 6, bot = 16;
      const vals = rows.flatMap((r) => [num(r.call), num(r.put)]).filter((v) => v !== null);
      const m = Math.max(...vals.map(Math.abs), 0) || 1;
      const y0 = top + (H - top - bot) / 2, k = (H - top - bot) / 2 / m;
      const svg = C.svgRoot(el, w, H, animate, label);
      const gw = (w - left - right) / Math.max(1, rows.length);
      const bw = clamp(gw * 0.3, 2, 14);
      rows.forEach((r, i) => {
        const cx = left + i * gw + gw / 2;
        [["call", -bw - 1, "--s-teal"], ["put", 1, "--s-purple"]].forEach(([leg, dx, col]) => {
          const v = num(r[leg]);
          if (v === null) return;
          const hgt = v === 0 ? 1 : Math.max(1, Math.abs(v) * k);
          const pol = v > 0 ? "is-pos" : v < 0 ? "is-neg" : "is-flat";
          s("rect", { x: cx + dx, y: pol === "is-pos" ? y0 - hgt : pol === "is-neg" ? y0 : y0 - 0.5, width: bw, height: hgt, rx: Math.min(2, bw / 3), fill: cssVar(col), class: "ft-gl is-" + leg + " " + pol }, svg);
        });
        if (rows.length <= 8 || i % 2 === 0) s("text", { x: cx, y: H - 3, text: (num(r.dte) !== null ? r.dte + "d" : day(r.expiry)), "text-anchor": "middle", class: "tx-3" }, svg);
      });
      s("line", { x1: left, x2: w - right, y1: y0, y2: y0, class: "base ft-glz" }, svg);
      C.scrub(el, svg, { xs: rows.map((_, i) => left + i * gw + gw / 2), top, bottom: H - bot, label,
        onMove: (i) => ({ parts: [C.part(day(rows[i].expiry) + SEP + rows[i].dte + "d", "k"), C.part("call", "k"), h("b", null, num(rows[i].call) === null ? DASH : F.num(rows[i].call, true)), C.part("put", "k"), h("b", null, num(rows[i].put) === null ? DASH : F.num(rows[i].put, true)),
          C.part("dealer " + (num(rows[i].dealer) === null ? DASH : F.num(rows[i].dealer, true)), null, num(rows[i].dealer) === null ? null : rows[i].dealer > 0 ? "long" : rows[i].dealer < 0 ? "short" : null)] }) });
    });
  }

  function greekLines(card) {
    const P = card.panels || {};
    const out = [];
    let conv = null;
    for (const [k, name] of [["vanna", "Vanna"], ["charm", "Charm"], ["deltaExposure", "Delta"]]) {
      const p = P[k];
      if (!p || p.status !== "ok") { out.push(name + ": " + reasonOf(panelSt(card, k, name.toLowerCase() + " ladder"))); continue; }
      const drawn = (p.rows || []).filter((r) => isoOk(r.expiry));
      const net = drawn.reduce((a, r) => (num(r.dealer) === null ? a : (a || 0) + r.dealer), null);
      out.push(name + " is in " + p.unit + ". Gross size " + F.num(p.grossAbs) + ", a size and never a direction. Dealer net, drawn (" + (p.dealerRule || "call − put") + "): " + (net === null ? DASH : F.num(net, true)) + " across " + drawn.length + " expiries.");
      conv = conv || p.signConvention;
    }
    if (conv) out.push(conv);
    return out;
  }

  function coverageOf(views) {
    const by = {};
    for (const v of views) (by[v.st.state] = by[v.st.state] || []).push(v.label);
    const drawn = (by.ok || []).length;
    const rest = Object.entries(by).filter(([k]) => k !== "ok").map(([k, l]) => l.length + " " + (UI.STATES[k] ? UI.STATES[k].word.toLowerCase() : k) + " (" + l.join(", ") + ")");
    return drawn + " of " + views.length + " views drawn" + (rest.length ? "; " + rest.join("; ") : "") + ".";
  }

  function strikeWindow(card, S) {
    const pm = (card.panels || {}).pricedMove || {};
    const m = num(pm.impliedMove) !== null ? pm.impliedMove : 0.05;
    const half = clamp(2.2 * m, 0.06, 0.2);
    let lo = S * (1 - half), hi = S * (1 + half);
    for (const l of Object.values(levelsOf(card))) if (Math.abs(l.px / S - 1) <= 0.16) { lo = Math.min(lo, l.px * 0.985); hi = Math.max(hi, l.px * 1.015); }
    return [lo, hi];
  }

  function unpack(series, n) {
    if (!series || !Array.isArray(series.x)) return new Array(n).fill(null);
    const k = num(series.s) === null ? 0 : series.s;
    const f = k >= 0 ? 10 ** k : 1 / 10 ** -k;
    return series.x.map((v) => (num(v) === null ? null : v * f));
  }
  function histAxis(hist) {
    if (!hist || !isoOk(hist.d0) || !Array.isArray(hist.dd)) return null;
    const t0 = Date.parse(hist.d0 + "T00:00:00Z");
    return hist.dd.map((d) => new Date(t0 + d * 864e5).toISOString().slice(0, 10));
  }

  function todayLines(card) {
    const reg = card.regime || {};
    const lv = levelsOf(card);
    const flip = lv.gamma_flip ? lv.gamma_flip.px : null;
    const side = reg.crossingSide || reg.flipSide || null;
    const knows = side === "long_below" || side === "short_below";
    const below = side === "long_below" ? "long" : "short", above = below === "long" ? "short" : "long";
    const amp = (x) => (x === "short" ? "hedging amplifies moves there" : "hedging damps them there");
    const sep = numOr(reg.crossingSeparation, reg.flipSeparation);
    const at = num(reg.spotGammaShare);
    return [
      (flip === null ? "The gamma added today does not change sign materially inside the drawn band, so no crossing is published here."
        : !knows ? "Today's flow ladder changes sign at " + F.px(flip) + "."
          : "Today's trading left dealers " + below + " gamma immediately below " + F.px(flip) + ", where " + amp(below) + ", and " + above + " immediately above it.") +
        (flip !== null && knows && num(sep) !== null ? " The thinner side carries " + Math.round(sep * 100) + "% of the ladder's peak, so this is a " + (sep < 0.15 ? "weak" : sep < 0.4 ? "moderate" : "strong") + " boundary." : ""),
      at !== null ? "Today's added gamma, summed up to spot, is " + Math.abs(at).toFixed(2) + " of this ladder's peak and " + (at < 0 ? "short" : at > 0 ? "long" : "flat") + ", " + (Math.abs(at) >= 0.5 ? "close to as strong as this ladder gets" : "well inside its range") + "; the standing book's net is the Dealer γ figure above."
        : "Where spot sits in the cumulative is not published on this card: spot lies outside the measured strike band, and the edge rung would report a confident extreme for a stock trading nowhere near the strikes on file.",
      num(reg.crossings) !== null && reg.crossings > 1 ? "The ladder crosses zero " + reg.crossings + " times; this is the one separating the most exposure." : null,
      flip !== null && !knows ? "This card was built before the side of that boundary was measured, so which way round it runs is not stated." : null,
      num(reg.bandMin) !== null && num(reg.bandMax) !== null ? "Measured over strikes " + F.px(reg.bandMin) + " – " + F.px(reg.bandMax) + " only, so this is the gamma added today inside that band, not the whole ladder." : null,
      "The at-spot reading is a share of this ladder's peak rather than a dollar figure, which is what makes it comparable across names.",
    ];
  }

  function buildGamma(card) {
    const P = card.panels || {};
    const S = spotOf(card);
    const lv = levelsOf(card);
    const reg = card.regime || {};
    const gl = reg.label === "short" ? "short" : reg.label === "long" ? "long" : null;
    const X = STATE.cardX || {};
    const vl = okOf(X.gexLevels);
    const gx = X.gex && (X.gex.status === "ok" || X.gex.status === "stale") ? X.gex : null;
    const prof = P.levels && P.levels.zeroGamma && P.levels.zeroGamma.profile && Array.isArray(P.levels.zeroGamma.profile.x) ? P.levels.zeroGamma.profile : null;
    const stT = panelSt(card, "gamma", "gamma ladder"), stS = panelSt(card, "surface", "gamma grid"), stC = panelSt(card, "calendar", "roll-off");
    const stB = prof ? OK : P.levels && P.levels.status === "ok" ? ST("unavailable", "This card predates the open-interest book profile, so the book cannot be drawn against spot; the flow view still reads.") : panelSt(card, "levels", "levels panel");
    const axis = histAxis(STATE.hist);
    const g1y = axis && STATE.hist.gex ? unpack(STATE.hist.gex.g, axis.length) : null;
    const stY = g1y && g1y.some((v) => v !== null) ? OK : STATE.hist && STATE.hist.status === "pending" ? ST("pending", STATE.hist.loading ? "Loading the one-year history." : "Publishes with tonight's run.") : NA("No one-year dealer-gamma history for this name.");
    const vendorMarks = vl ? [["flip", "gamma_flip"], ["callWall", "call_wall"], ["putWall", "put_wall"]].filter(([k]) => num(vl[k]) !== null).map(([k, kind]) => ({ x: vl[k], shape: "ring", color: C.LEVELS[kind].color, row: "base", r: 4.5 })) : [];
    const ourMarks = (withFlip) => [
      withFlip && lv.gamma_flip ? { x: lv.gamma_flip.px, shape: "dia", color: "--lvl-flip", rule: true } : null,
      lv.max_pain ? { x: lv.max_pain.px, shape: "dia", color: "--lvl-pain", row: "base", r: 3.6 } : null,
    ].filter(Boolean);
    const wallLabels = (xs) => ["call_wall", "put_wall"].map((k) => lv[k]).filter((l) => l && xs.some((x) => Math.abs(x - l.px) < 1e-6)).map((l) => ({ x: xs.find((x) => Math.abs(x - l.px) < 1e-6), text: K(l.px) }));
    const vendorKey = vendorMarks.length ? keyOf("--label-1", "ring", "Feed") : null;
    const views = [
      { label: "Book", st: stB, never: isIndex(card) && !prof, name: "Gamma book", draw: (host) => {
        const [lo, hi] = strikeWindow(card, S);
        const idx = prof.x.map((x, i) => i).filter((i) => prof.x[i] >= lo && prof.x[i] <= hi && num(prof.g[i]) !== null);
        const xs = idx.map((i) => prof.x[i]);
        return { handle: C.diverging(host, { x: xs, values: idx.map((i) => prof.g[i]), xType: "number", palette: "gamma", spot: S, height: [220, 250, 270],
          markers: ourMarks(true).concat(vendorMarks), label: card.ticker + " dealer book gamma per 1% if spot moved to each price", format: moneyPx, xFormat: (v) => K(v),
          readout: (i) => [C.part("If spot " + F.px(xs[i]), "k"), h("b", { "data-tone": prof.g[idx[i]] < 0 ? "short" : prof.g[idx[i]] > 0 ? "long" : "flat" }, moneyPx(prof.g[idx[i]]) + " per 1%"), C.part(F.pct(xs[i] / S - 1, 1, true), "k")] }),
          legend: [keyOf("--g-long", "", "Long γ"), keyOf("--g-short", "", "Short γ"), keyOf("--label-1", "ln", "Spot"), keyOf("--lvl-flip", "dia", "Flip"), lv.max_pain ? keyOf("--lvl-pain", "dia", "Max pain") : null, vendorKey] };
      } },
      { label: "Today", st: stT, name: "Gamma by strike", draw: (host) => {
        const [lo, hi] = strikeWindow(card, S);
        const bars = P.gamma.bars.filter((b) => num(b.k) !== null && num(b.g) !== null && b.k >= lo && b.k <= hi).sort((a, b) => a.k - b.k);
        if (!bars.length) { host.append(mute(ST("quiet", "No strike carried flow gamma inside the drawn window."), "Gamma by strike", 240)); return {}; }
        const xs = bars.map((b) => b.k);
        const disp = okOf(P.displacement);
        const cents = disp ? [num(disp.oiCentroid) !== null ? { x: disp.oiCentroid, shape: "ring", color: "--label-1", row: "base", r: 4.5 } : null, num(disp.volCentroid) !== null ? { x: disp.volCentroid, shape: "dot", color: "--label-1", row: "base", r: 3.5 } : null].filter(Boolean) : [];
        return { handle: C.diverging(host, { x: xs, values: bars.map((b) => b.g), xType: "number", palette: "gamma", spot: S, height: [220, 250, 270], domain: [lo, hi],
          markers: ourMarks(true).concat(cents), labels: wallLabels(xs), label: card.ticker + " gamma dealers added today, by strike", format: (v) => F.num(v, true) + " Γ", xFormat: (v) => K(v),
          readout: (i) => [C.part("Strike", "k"), h("b", null, K(xs[i])), C.part(F.num(bars[i].g, true) + " Γ", null, bars[i].g > 0 ? "long" : bars[i].g < 0 ? "short" : null), C.part(F.pct(xs[i] / S - 1, 1, true), "k")] }),
          legend: [keyOf("--g-long", "", "Long γ"), keyOf("--g-short", "", "Short γ"), keyOf("--label-1", "ln", "Spot"), keyOf("--lvl-flip", "dia", "Flip"), cents.length ? keyOf("--label-1", "ring", "Book centre") : null, cents.length ? keyOf("--label-1", "dot", "Today's centre") : null] };
      } },
      { label: "Grid", st: stS, name: "Gamma grid", draw: (host) => ({ handle: gammaGrid(host, card, P.surface), legend: gridLegend(P.surface) }) },
      { label: "Roll-off", st: stC, name: "Gamma roll-off", draw: (host) => {
        const sch = (P.calendar.schedule || []).filter((r) => num(r.share) !== null);
        return { handle: C.bars(host, { values: sch.map((r) => r.share), labels: sch.map((r) => r.days + "d"), cumulative: sch.map((r) => r.cumShare), color: "--s-blue", max: 1, height: [200, 220, 240],
          format: (v) => F.pct(v, 1), label: "Share of the gamma book expiring by expiry", readout: (i) => [C.part(day(sch[i].expiry) + SEP + sch[i].days + "d", "k"), h("b", null, F.pct(sch[i].share, 1)), C.part("cum " + F.pct(sch[i].cumShare, 0), "k")] }),
          legend: [keyOf("--s-blue", "", "Expiring"), keyOf("--label-1", "ln", "Cumulative")] };
      } },
      { label: "1Y", st: stY, never: isIndex(card) && stY.state !== "ok", name: "Dealer gamma, one year", draw: (host) => {
        const pts = axis.map((d, i) => [d, g1y[i]]);
        return { handle: C.diverging(host, { x: pts.map((p) => p[0]), values: pts.map((p) => p[1]), palette: "gamma", height: [200, 220, 240], maxWidth: 4, endLabel: true,
          format: (v) => F.num(v, true), label: card.ticker + " net dealer gamma over the last year", readout: (i) => [C.part(day(pts[i][0]), "k"), pts[i][1] === null ? C.part("no reading", "k") : h("b", { "data-tone": pts[i][1] < 0 ? "short" : pts[i][1] > 0 ? "long" : "flat" }, F.num(pts[i][1], true) + " Γ")] }),
          legend: [keyOf("--g-long", "", "Long"), keyOf("--g-short", "", "Short")] };
      } },
    ];
    const vw = viewer("Gamma view", views);
    const st = vwSt(vw);
    const dist = (k) => {
      const l = lv[k];
      if (!l || !S) return null;
      const pc = num(l.distPct) !== null ? l.distPct : l.px / S - 1;
      if (Math.abs(pc) < 1e-12) return "at spot";
      const atr = num(l.distAtr) !== null ? l.distAtr : atrOf(card) ? (l.px - S) / atrOf(card) : null;
      return F.pct(pc, 1, true) + (k === "gamma_flip" && atr !== null ? SEP + F.signed(atr, 2) + " ATR" : "");
    };
    const lvSt = (k, what) => (lv[k] ? null : ST(P.levels && P.levels.status === "ok" ? "quiet" : "unavailable", P.levels && P.levels.status === "ok" ? "The ladder resolved no " + what + " over the strikes read, which is not a distance of zero." : "The levels panel was not measured on this card, so there is no " + what + " to place."));
    const bookV = num(reg.bookGamma) !== null ? reg.bookGamma : num(reg.netGamma);
    const clash = num(reg.bookGamma) === null && bookV !== null && ((gl === "short" && bookV > 0) || (gl === "long" && bookV < 0));
    mod({ id: "m-gamma", title: "Gamma", span: [12, 7], st, seg: vw.seg, views: vw.views, index: 4, body: [
      mets([
        metric(UI.luxName ? "Dealer γ, strikes read" : "Dealer γ", clash ? (gl === "short" ? "Short" : "Long") : F.money(bookV, true), { tone: gl, unit: clash ? null : "/1%", sub: clash ? "today " + F.money(bookV, true) + "/1%" : gl ? (gl === "short" ? "Short" : "Long") + (reg.labelFrom === "book" ? SEP + "book" : SEP + "flow") + (gx && num(gx.persist) !== null && gx.regime === gl ? SEP + gx.persist + "d" : "") : null,
          state: bookV === null ? ST("unavailable", "No regime reading on the card.") : null }),
        metric("Flip", lv.gamma_flip ? F.px(lv.gamma_flip.px) : DASH, { key: keyOf("--lvl-flip", "dia", ""), sub: dist("gamma_flip"), state: lvSt("gamma_flip", "gamma flip"), id: "ftFlip" }),
        metric("Call wall", lv.call_wall ? F.px(lv.call_wall.px) : DASH, { key: keyOf("--lvl-call", "dot", ""), sub: dist("call_wall"), state: lvSt("call_wall", "call wall") }),
        metric("Put wall", lv.put_wall ? F.px(lv.put_wall.px) : DASH, { key: keyOf("--lvl-put", "dot", ""), sub: dist("put_wall"), state: lvSt("put_wall", "put wall") }),
        metric("Max pain", lv.max_pain ? F.px(lv.max_pain.px) : DASH, { key: keyOf("--lvl-pain", "dia", ""), sub: dist("max_pain"), state: lvSt("max_pain", "max pain") }),
      ], { min: 92 }), vw.box, vw.leg],
      info: () => ({
        title: "Gamma", state: st.state === "ok" ? null : st.state, asOf: (P.surface && P.surface.asOf) || null, lead: leadOf(P.levels),
        facts: [["Book γ per 1%", F.money(reg.bookGamma, true)], ["Added today per 1%", F.money(numOr(reg.flowGamma, reg.netGamma), true)], ["Regime", reg.label || null], ["Read from", reg.labelFrom || null],
          ["Zero crossings", num(reg.crossings) === null ? null : String(reg.crossings)], ["Strike band", num(reg.bandMin) === null ? null : F.px(reg.bandMin, 0) + " – " + F.px(reg.bandMax, 0)], ["ATR", F.px(atrOf(card))],
          ["1Y z of the daily series", gx && num(gx.z) !== null ? F.signed(gx.z, 2) : null], ["1Y percentile of the daily series", gx ? F.pct(gx.pct, 0) : null], ["Daily series per 1% as a share of ADV", gx ? F.pct(gx.adv, 1) : null], ["Sign flips in the daily series", gx && num(gx.flips) !== null ? String(gx.flips) : null],
          ["Daily series counts", gx ? "contracts expiring that day; the book above does not" : null],
          ...keyStats(card).filter(([k]) => /wall|pain|crossing|gamma|flip|strike/i.test(k)),
          ["Feed flip", vl && num(vl.flip) !== null ? F.px(vl.flip) + " (" + (vl.flipAgree ? "agrees" : "differs by " + fx(vl.flipGap, 2, true) + " ATR") + ")" : null],
          ["Feed call wall", vl && num(vl.callWall) !== null ? F.px(vl.callWall) + (vl.callWallAgree ? " (agrees)" : " (differs)") : null],
          ["Feed put wall", vl && num(vl.putWall) !== null ? F.px(vl.putWall) + (vl.putWallAgree ? " (agrees)" : " (differs)") : null],
          ["Nearby flips", vl && Array.isArray(vl.nearby) && vl.nearby.length ? vl.nearby.map((v) => F.px(v)).join(SEP) + (num(vl.ambiguity) !== null ? " (spread " + fx(vl.ambiguity, 2) + " ATR)" : "") : null]],
        sections: [
          { title: "Book", lines: [stB.state !== "ok" ? stB.reason : "The book view is the open-interest gamma book re-marked at each hypothetical spot: where it crosses zero is the flip.", P.levels && P.levels.book ? "Walls are read from the open-interest book: call wall " + F.px(P.levels.book.callWall) + ", put wall " + F.px(P.levels.book.putWall) + ", magnet " + F.px(P.levels.book.magnet) + "." : null] },
          { title: "Today", lines: stT.state === "ok" ? todayLines(card).concat([P.gamma && P.gamma.reads]) : [reasonOf(stT)] },
          { title: "Grid", lines: [leadOf(P.surface) || reasonOf(stS)].concat(stS.state === "ok" ? gridNotes(P.surface) : []) },
          { title: "Roll-off", lines: [leadOf(P.calendar) || reasonOf(stC)] },
          { title: "Displacement", lines: [leadOf(P.displacement) || reasonOf(panelSt(card, "displacement", "displacement read"))] },
          { title: "Feed levels", lines: [vl ? "The feed's own levels are drawn as rings; our flip is the book's strike-sum crossing, and the feed defines its put wall differently, so disagreement there is expected." : reasonOf(xSt(X.gexLevels, "feed level read"))] },
          { title: "One year", lines: [stY.state !== "ok" ? stY.reason : "Net dealer gamma per session over the last year; a gap is a session with no reading, not a zero."] },
        ],
        notes: ["Blue bars are where dealers are long gamma and hedge against the move; orange bars are short gamma, where hedging chases it. Gamma bars are linear: walls dominate, which is the truth; exact values come from scrubbing."],
      }) });
    vw.start();
  }

  function sigmaStep(k, unit) { return (k > 0 ? "+" : k < 0 ? MINUS : "") + Math.abs(k) + unit; }
  function hedgeGridChart(host, card, V) {
    const G = V.grid;
    const table = h("table", null, h("caption", null, "Dealer hedge flow over the next session, by spot and volatility move"));
    const rowsSorted = G.rows.map((r, i) => ({ ...r, i })).sort((a, b) => b.kS - a.kS);
    table.append(h("thead", null, h("tr", null, h("th", { scope: "col" }, "Spot"), G.cols.map((c) => h("th", { scope: "col" }, c.kV === 0 ? "IV " + F.pct(c.vol, 1) : sigmaStep(c.kV, " SD vol"))))));
    table.append(h("tbody", null, rowsSorted.map((r) => h("tr", null, h("th", { scope: "row" }, F.px(r.price)), G.cols.map((c, j) => { const cell = G.cells[r.i] && G.cells[r.i][j]; return cell ? h("td", null, F.money(cell.flow, true)) : h("td", { "data-empty": "unavailable" }, DASH); })))));
    host.append(h("div", { class: "visually-hidden" }, table));
    const sd = V.inputs && num(V.inputs.sigmaDaily) !== null ? V.inputs : null;
    if (sd) host.append(h("p", { class: "ft-note" }, "Next session. 1 SD = " + F.pct(sd.sigmaDaily, 2) + (num(sd.sigmaDollars) === null ? "" : " ($" + F.px(sd.sigmaDollars) + ")") + "."));
    const chart = h("div");
    host.append(chart);
    return C.mount(chart, (el, w, animate) => {
      const phone = w < 600;
      const left = phone ? 66 : 80, top = 30, gap = 4;
      const cw = (w - left - gap * (G.cols.length - 1)) / G.cols.length;
      const ch = phone ? 36 : 38;
      const H = top + rowsSorted.length * (ch + gap);
      const flat = G.cells.flat().filter(Boolean).map((c) => Math.abs(num(c.pctAdv) || 0));
      const maxA = Math.max(...flat, 1e-9);
      const svg = C.svgRoot(el, w, H, animate, "Dealer hedging flow by spot and volatility move");
      G.cols.forEach((c, j) => {
        const xx = left + j * (cw + gap) + cw / 2;
        s("text", { x: xx, y: 12, text: c.kV === 0 ? "IV " + F.pct(c.vol, 1) : sigmaStep(c.kV, " SD vol"), "text-anchor": "middle", class: c.kV === 0 ? "tx-1" : null }, svg);
        if (c.kV !== 0) s("text", { x: xx, y: 25, text: F.pct(c.vol, 1), "text-anchor": "middle", class: "tx-3" }, svg);
      });
      rowsSorted.forEach((r, ri) => {
        const yy = top + ri * (ch + gap);
        s("text", { x: 0, y: yy + ch / 2 - 2, text: F.px(r.price), class: r.kS === 0 ? "tx-1 tx-b" : "tx-1" }, svg);
        s("text", { x: 0, y: yy + ch / 2 + 11, text: r.kS === 0 ? "spot" : sigmaStep(r.kS, " SD"), class: "tx-3" }, svg);
        G.cols.forEach((c, j) => {
          const cell = G.cells[r.i] && G.cells[r.i][j];
          const xx = left + j * (cw + gap);
          if (!cell || num(cell.flow) === null) { s("rect", { x: xx, y: yy, width: cw, height: ch, rx: 9, fill: cssVar("--fill-4"), class: "is-absent" }, svg); s("text", { x: xx + cw / 2, y: yy + ch / 2 + 4, text: DASH, "text-anchor": "middle", class: "tx-3" }, svg); return; }
          const a = clamp(Math.abs(num(cell.pctAdv) || 0) / maxA, 0, 1);
          if (cell.flow === 0) s("rect", { x: xx + 0.5, y: yy + 0.5, width: cw - 1, height: ch - 1, rx: 8.5, fill: cssVar("--fill-4"), stroke: cssVar("--label-3"), "stroke-width": 1, class: "is-zero fade", style: { "--delay": (ri + j) * 45 + "ms" } }, svg);
          else s("rect", { x: xx, y: yy, width: cw, height: ch, rx: 9, fill: cssVar(cell.flow > 0 ? "--up-mark" : cell.flow < 0 ? "--down-mark" : "--label-3"), "fill-opacity": (0.12 + 0.6 * a).toFixed(3), class: "fade", style: { "--delay": (ri + j) * 45 + "ms" } }, svg);
          if (r.kS === 0 && c.kV === 0) s("rect", { x: xx + 0.75, y: yy + 0.75, width: cw - 1.5, height: ch - 1.5, rx: 8.5, fill: "none", stroke: cssVar("--label-1"), "stroke-width": 1.5 }, svg);
          s("text", { x: xx + cw / 2, y: yy + ch / 2 + 4.5, text: F.money(cell.flow, true), "text-anchor": "middle", class: "tx-1 tx-b", style: { "font-size": phone ? "12px" : "13px" } }, svg);
        });
      });
    });
  }

  function buildHedging(card) {
    const P = card.panels || {};
    const V = P.variation;
    const stV = panelSt(card, "variation", "hedging panel");
    const X = STATE.cardX || {};
    const gp = okOf(X.gexPath);
    const stClock = gp ? OK : xSt(X.gexPath, "session gamma clock");
    const gk = ["vanna", "charm", "deltaExposure"].map((k) => [k, P[k], panelSt(card, k, k === "deltaExposure" ? "delta ladder" : k + " ladder")]);
    const stG = UI.worst(gk.map((x) => x[2]));
    const stGrid = stV.state === "ok" && V.grid && Array.isArray(V.grid.cells) ? OK : stV.state === "ok" ? ST("unavailable", "No scenario grid: it needs the open-interest book.") : stV;
    const views = [
      { label: "Grid", st: stGrid, name: "Scenario grid", h: 240, draw: (host) => ({ handle: hedgeGridChart(host, card, V), legend: [keyOf("--up-mark", "", "Dealers buy"), keyOf("--down-mark", "", "Dealers sell"), keyOf("--label-1", "ring", "Spot, today's vol")] }) },
      { label: "Clock", st: stClock, never: offIndex(card, X.gexPath), name: "Session gamma clock", draw: (host) => {
        const m = gp.m || [];
        const series = [{ values: gp.g || [], color: "--s-blue", label: "Book", format: moneyPx }].concat(Array.isArray(gp.f) ? [{ values: gp.f, color: "--s-orange", label: "Flow", format: moneyPx }] : []);
        const t = (mm) => openTick(card.sessionDate, mm);
        return { handle: C.line(host, { x: m, xType: "number", series, zero: true, height: [200, 220, 240], yFormat: moneyPx, xFormat: t, gutter: 72, label: card.ticker + " dealer gamma per 1% through the session, Türkiye time",
          xTicks: [30, 150, 270, 360].map((v) => ({ v, label: t(v) })) }),
          legend: [keyOf("--s-blue", "ln", "Book"), Array.isArray(gp.f) ? keyOf("--s-orange", "ln", "Flow") : null] };
      } },
      { label: "Greeks", st: stG.state === "ok" ? OK : UI.partial(gk.map(([k, , st]) => ({ name: k, st }))), name: "Greeks by expiry", draw: (host) => {
        const handles = [];
        for (const [k, p, st] of gk) {
          const row = h("div", { class: "ft-greek" }, h("span", { class: "ft-greek-l" }, k === "deltaExposure" ? "Delta" : k[0].toUpperCase() + k.slice(1)));
          const gc = h("div", { class: "ft-greek-c" });
          row.append(gc);
          host.append(row);
          if (st.state !== "ok") { gc.append(mute(st, k, 64)); continue; }
          handles.push(greekLegs(gc, k, p));
        }
        return { handle: { destroy: () => handles.forEach((x) => x.destroy()) }, legend: [keyOf("--s-teal", "", "Call leg"), keyOf("--s-purple", "", "Put leg")] };
      } },
    ];
    const vw = viewer("Hedging view", views);
    const ch = stV.state === "ok" ? V.channels || {} : {};
    const silence = (chan) => {
      const x = (V && V.silences || []).find((q) => q.channel === chan || String(q.channel).startsWith(chan));
      return x ? ST(x.kind === "quiet" ? "quiet" : x.kind === "unreadable" ? "withheld" : x.kind === "pending" ? "pending" : "unavailable", cap(x.reason)) : ST(stV.state === "ok" ? "unavailable" : stV.state, stV.state === "ok" ? "No reading on this channel." : stV.reason);
    };
    const g1 = ch.gamma && num(ch.gamma.perSigma) !== null ? -ch.gamma.perSigma : null;
    const v1 = ch.vanna && num(ch.vanna.perSigma) !== null ? -ch.vanna.perSigma : null;
    const c1 = ch.charm && num(ch.charm.hedge) !== null ? ch.charm.hedge : null;
    const sh = stV.state === "ok" && V.variance && V.variance.shares ? V.variance.shares : null;
    const parts = sh ? [["Spot", sh.gamma, "--s-blue"], ["Vol", sh.vanna, "--s-purple"], ["Co-move", sh.cross, "--s-gray"]].filter((p) => num(p[1]) !== null) : [];
    const offsetting = parts.some((p) => p[1] < 0);
    const shares = parts.length ? h("div", { class: "ft-shares" },
      offsetting ? null : UI.split(parts.map((p) => ({ color: p[2], value: p[1] })), parts.map((p) => p[0] + " " + Math.round(p[1] * 100) + "%").join(", ")),
      legend(parts.map((p) => h("span", { class: "ui-key" }, h("i", { style: { "--c": cssVar(p[2]) }, "aria-hidden": "true" }), p[0], h("b", null, F.pct(p[1], 0, offsetting))))
        .concat(num(V.driftInSd) !== null ? [h("span", { class: "ui-key" }, glyph("clock"), "Drift", h("b", null, Math.abs(V.driftInSd).toFixed(2) + " SD"))] : []))) : null;
    const st = vwSt(vw);
    mod({ id: "m-hedge", title: "Hedging", span: [12, 5], st: stV.state === "ok" ? st : stV, robustness: stV.state === "ok" && V.robustness ? V.robustness.r : null, seg: vw.seg, views: vw.views, index: 5, body: [
      mets([
        metric("Overnight", F.money(c1, true), { key: glyph("clock"), tone: tone(c1), sub: ch.charm && num(ch.charm.pctAdv) !== null ? F.pct(Math.abs(ch.charm.pctAdv), 1) + " of a day" : null, state: c1 === null ? silence("charm") : null }),
        metric("Spot +1 SD", F.money(g1, true), { key: glyph("gamma"), tone: tone(g1), sub: ch.gamma ? (ch.gamma.source === "book" ? "book" : "today only") : null, state: g1 === null ? silence("gamma") : null }),
        metric("Vol +1 SD", F.money(v1, true), { key: glyph("vega"), tone: tone(v1), sub: ch.vanna && num(ch.vanna.perPoint) !== null ? F.money(Math.abs(ch.vanna.perPoint)) + " per pt" : null, state: v1 === null ? silence("vanna") : null }),
      ], { min: 96 }), vw.box, vw.leg, shares],
      info: () => {
        if (stV.state !== "ok") return { title: "Hedging", state: stV.state, lead: stV.reason };
        const I = V.inputs || {};
        return {
          title: "Dealer hedging flow", asOf: V.asOf || null, lead: leadOf(V),
          facts: [["Daily SD", F.pct(I.sigmaDaily, 2) + (I.sigmaSource ? SEP + I.sigmaSource : "")], ["1 SD in dollars", "$" + F.px(I.sigmaDollars)], ["Vol of vol", num(I.sigmaV) === null ? null : I.sigmaV.toFixed(2) + " pts"],
            ["Spot–vol correlation", num(I.rho) === null ? null : I.rho.toFixed(2)], ["Typical day (ADV)", F.money(I.adv)], ["Book γ per 1%", F.money(I.gammaBook, true)], ["Robustness", V.robustness ? V.robustness.r + " of 3" : null],
            ["Variance shares", sh ? parts.map((p) => p[0] + " " + F.pct(p[1], 0, true)).join(SEP) : null]],
          sections: [{ title: "Robustness", lines: [V.robustness && V.robustness.why] },
            { title: "Silences", lines: (V.silences || []).map((x) => (x.kind === "quiet" ? "Quiet" : x.kind === "pending" ? "Pending" : x.kind === "unreadable" ? "Unreadable" : "Unavailable") + " — " + x.reason) },
            { title: "Conventions", lines: [V.conventions ? (typeof V.conventions === "string" ? V.conventions : Object.values(V.conventions).filter((x) => typeof x === "string").join(" ")) : null, "Every figure is dealer-signed under the feed's convention: positive cells are shares dealers must buy to stay hedged, negative cells shares they must sell."] },
            { title: "Variance", lines: [offsetting ? "The channels offset: at least one share is below zero, so the shares are printed rather than scaled into a bar that would claim they are parts of a whole." : null] },
            { title: "Clock", lines: [gp ? "The open-interest book's gamma per 1% through the regular session (" + gp.minutes + " minutes), " + gp.flips + " sign changes, beside the gamma the day's flow added." : stClock.reason] },
            { title: "Greeks", lines: gk.map(([k, p, st2]) => (st2.state === "ok" ? leadOf(p) : null)).concat(greekLines(card)) }],
          notes: ["Rows move spot by whole daily sigmas, columns move implied volatility by one typical daily change; the centre is time alone, into the next session."],
        };
      } });
    vw.start();
  }

  const pts1 = (v) => (num(v) === null ? DASH : F.pts(v));
  const TENOR_TICKS = [[7, "1w"], [30, "1m"], [91, "3m"], [182, "6m"], [365, "1y"], [730, "2y"]];

  function coneChart(host, card, cone, rv) {
    const T = (cone.tenors || []).filter((t) => num(t.days) !== null && num(t.iv) !== null);
    const rvBy = new Map((rv && rv.status === "ok" ? rv.cone || [] : []).filter((r) => num(r.ivDays) !== null).map((r) => [r.ivDays, r]));
    const nn = (a) => a.filter((v) => num(v) !== null);
    const core = nn(T.flatMap((t) => [t.q1, t.q3, t.iv]).concat([...rvBy.values()].flatMap((r) => [r.p10, r.p90, r.now])));
    const c0 = Math.min(...core), c1 = Math.max(...core), r = Math.max(c1 - c0, 0.02) / 2;
    const lo = Math.max(Math.min(c0, ...nn(T.map((t) => t.min))), c0 - r), hi = Math.min(Math.max(c1, ...nn(T.map((t) => t.max))), c1 + r);
    const pad = (hi - lo) * 0.08 || 0.01, y0 = Math.max(0, lo - pad), y1 = hi + pad;
    return C.mount(host, (el, w, animate) => {
      const H = heightFor([280, 300, 320], w);
      const top = 16, bot = 24, left = 36, right = 12;
      const sx = (d) => Math.sqrt(d);
      const x = C.lin(sx(T[0].days), sx(T[T.length - 1].days), left + 10, w - right - 10);
      const y = C.lin(y0, y1, H - bot, top);
      const yc = (v) => y(clamp(v, y0, y1));
      const svg = C.svgRoot(el, w, H, animate, card.ticker + " implied volatility against its own year, by tenor, with the realized cone behind");
      for (const t of C.niceTicks(y0, y1, 3)) s("text", { x: 0, y: y(t) + 4, text: Math.round(t * 100) + "%" }, svg);
      s("line", { x1: left, x2: w - right, y1: H - bot, y2: H - bot, class: "base" }, svg);
      const rvPts = T.map((t) => [t, rvBy.get(t.days)]).filter(([, r]) => r && num(r.p10) !== null && num(r.p90) !== null);
      if (rvPts.length > 1) {
        const up = rvPts.map(([t, r]) => [x(sx(t.days)), y(r.p90)]), dn = rvPts.map(([t, r]) => [x(sx(t.days)), y(r.p10)]);
        s("path", { d: C.pathOf(up) + dn.slice().reverse().map((p) => "L" + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("") + "Z", fill: cssVar("--s-gray"), "fill-opacity": 0.14, class: "fade" }, svg);
        const nowPts = rvPts.filter(([, r]) => num(r.now) !== null).map(([t, r]) => [x(sx(t.days)), y(r.now)]);
        if (nowPts.length > 1) s("path", { d: C.monoPath(nowPts), class: "ln draw", stroke: cssVar("--s-gray"), "stroke-dasharray": null, pathLength: 1, style: { "--delay": "200ms" } }, svg);
      }
      const accent = cssVar("--accent");
      T.forEach((t, i) => {
        const cx = x(sx(t.days));
        const g = fadeG(i * 50, svg);
        if (num(t.min) !== null && num(t.max) !== null) s("rect", { x: cx - 1.5, y: yc(t.max), width: 3, height: Math.max(1, yc(t.min) - yc(t.max)), rx: 1.5, fill: cssVar("--fill-2") }, g);
        for (const [v, yy, d] of [[num(t.max) !== null && t.max > y1, top, 1], [num(t.min) !== null && t.min < y0, H - bot, -1]]) if (v) s("path", { d: "M" + (cx - 4) + " " + (yy + 4 * d) + "l4 " + -4 * d + "l4 " + 4 * d, class: "ft-off" }, g);
        if (num(t.q1) !== null && num(t.q3) !== null) s("rect", { x: cx - 6, y: y(t.q3), width: 12, height: Math.max(2, y(t.q1) - y(t.q3)), rx: 4, fill: cssVar("--fill-1") }, g);
        if (num(t.median) !== null) s("line", { x1: cx - 6, x2: cx + 6, y1: y(t.median), y2: y(t.median), stroke: cssVar("--label-2"), "stroke-width": 1.5 }, g);
        const dot = s("circle", { cx, cy: y(t.iv), r: 4.5, fill: t.lowSample ? "none" : accent, stroke: accent, "stroke-width": 1.5, class: "ring" }, g);
        if (t.lowSample) dot.setAttribute("stroke-width", "2");
      });
      const ivPath = T.map((t) => [x(sx(t.days)), y(t.iv)]);
      s("path", { d: C.monoPath(ivPath), class: "ln draw", stroke: accent, "stroke-opacity": 0.55, pathLength: 1 }, svg);
      for (const t of T) s("text", { x: x(sx(t.days)), y: H - 6, text: t.days < 30 ? t.days + "d" : t.days < 365 ? Math.round(t.days / 30) + "m" : "1y", "text-anchor": "middle" }, svg);
      C.scrub(el, svg, { xs: T.map((t) => x(sx(t.days))), top, bottom: H - bot, label: "Implied volatility cone",
        onMove: (i) => { const t = T[i], r = rvBy.get(t.days); return { dots: [{ x: x(sx(t.days)), y: y(t.iv), color: "--accent" }], parts: [C.part(t.days + "d", "k"), h("b", null, F.pct(t.iv)), C.part("pct " + (num(t.pct) === null ? DASH : Math.round(t.pct * 100)), "k"), C.part(F.pct(t.min, 0) + "–" + F.pct(t.max, 0), "k"), r && num(r.now) !== null ? C.part("RV " + F.pct(r.now), "k") : null] }; } });
    });
  }

  function smileSeries(card) {
    const eng = engineOf(card);
    const FQ = window.FlowsQuant;
    const ks = [];
    for (let i = -20; i <= 20; i++) ks.push(+Math.log1p(i * 0.0125).toFixed(5));
    if (eng && FQ && typeof FQ.sliceVolK === "function") {
      const ex = eng.expiries.filter((e) => e.smile && e.forward && curveOf(e).sound);
      const pick = [];
      for (const want of [14, 45, 120]) { const c = ex.filter((e) => !pick.includes(e)).sort((a, b) => Math.abs(a.dte - want) - Math.abs(b.dte - want))[0]; if (c) pick.push(c); }
      pick.sort((a, b) => a.dte - b.dte);
      const series = pick.map((e) => { const sl = FQ.sliceFromSummary(e); return { e, values: ks.map((k) => (sl ? FQ.sliceVolK(sl, k) : null)) }; });
      if (series.some((sr) => sr.values.some((v) => num(v) !== null))) return { x: ks, series, source: "engine" };
    }
    const sf = (card.panels || {}).ivSurface;
    if (!sf || sf.status !== "ok") return null;
    const within = (m) => Math.abs(m) <= 0.3 + 1e-9;
    const rows = sf.rows.map((m, r) => ({ m, r })).filter((o) => within(o.m)).sort((a, b) => a.m - b.m);
    const ex = sf.expiries.map((e, j) => ({ ...e, j })).filter((e) => e.days >= 7 && rows.filter((o) => num(sf.iv[o.r] && sf.iv[o.r][e.j]) !== null).length >= 4);
    const pick = [];
    for (const want of [14, 45, 120]) { const c = ex.filter((e) => !pick.includes(e)).sort((a, b) => Math.abs(a.days - want) - Math.abs(b.days - want))[0]; if (c) pick.push(c); }
    pick.sort((a, b) => a.days - b.days);
    if (!pick.length) return null;
    return { x: rows.map((o) => o.m), series: pick.map((e) => ({ e: { expiry: e.expiry, dte: e.days }, values: rows.map((o) => num(sf.iv[o.r][e.j])) })), source: "surface" };
  }

  function buildVol(card) {
    const P = card.panels || {};
    const pm = okOf(P.pricedMove) || {};
    const X = STATE.cardX || {};
    const cone = okOf(X.cone), rv = okOf(X.rv);
    const term = okOf(X.term), skew = okOf(X.skew);
    const vrp = okOf(X.vrp);
    const vc = okOf(P.volContext);
    const sk = okOf(P.skewTerm);
    const g = P.context && okOf(P.context.garch);
    const termRows = term ? term.expiries.filter((r) => num(r.dte) !== null && num(r.iv) !== null && r.dte > 0).map((r) => ({ d: r.dte, v: r.iv, e: r.expiry, f: num(r.fwd), ev: r.eventFirst || r.event, kink: r.kink, pct: r.pct }))
      : vc && vc.term && vc.term.status === "ok" ? vc.term.rows.filter((r) => num(r.dte) !== null && num(r.vol) !== null && r.dte > 0).map((r) => ({ d: r.dte, v: r.vol, e: r.expiry, f: null, m: r.impliedMovePerc }))
        : sk && Array.isArray(sk.points) ? sk.points.filter((p) => num(p.atmIv) !== null && p.days > 0).map((p) => ({ d: p.days, v: p.atmIv, e: p.expiry, f: null })) : [];
    termRows.sort((a, b) => a.d - b.d);
    const smile = smileSeries(card);
    const ivRows = vc && vc.ivRank && vc.ivRank.status === "ok" ? vc.ivRank.rows.filter((r) => isoOk(r.date) && num(r.vol) !== null).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];
    const sf = okOf(P.ivSurface);
    const views = [
      { label: "Cone", st: cone ? OK : xSt(X.cone, "implied-volatility cone"), name: "Volatility cone", draw: (host) => ({ handle: coneChart(host, card, cone, rv),
        legend: [keyOf("--accent", "dot", "Today"), keyOf("--fill-1", "", "Year's middle"), keyOf("--s-gray", "", "Realized cone")] }) },
      { label: "Term", st: termRows.length > 1 ? OK : term ? ST("quiet", "Fewer than two expiries carried an implied volatility.") : panelSt(card, "volContext", "term structure"), name: "Term structure", draw: (host) => {
        const fwd = termRows.some((r) => r.f !== null);
        const evRow = termRows.find((r) => r.ev);
        return { handle: C.line(host, { x: termRows.map((r) => r.d), xType: "number", xScale: "sqrt", xTicks: TENOR_TICKS.map(([v, l]) => ({ v, label: l })),
          series: [{ values: termRows.map((r) => r.v), color: "--accent", area: true, label: "IV", format: (v) => F.pct(v) }].concat(fwd ? [{ values: termRows.map((r) => r.f), color: "--s-purple", dash: true, label: "Forward", format: (v) => F.pct(v) }] : []),
          refs: num(pm.rv30) !== null ? [{ y: pm.rv30, color: "--s-gray", dash: true }] : [], markers: evRow ? [{ x: evRow.d, y: evRow.v, shape: "dia", color: "--lvl-flip", r: 4.5 }] : [],
          yFormat: (v) => F.pct(v, 0), height: [280, 300, 320], label: card.ticker + " implied volatility by days to expiry",
          readout: (i) => [C.part(day(termRows[i].e) + SEP + termRows[i].d + "d", "k"), h("b", null, F.pct(termRows[i].v)), termRows[i].f !== null ? C.part("fwd " + F.pct(termRows[i].f), "k") : null,
            num(termRows[i].m) !== null ? C.part("±" + F.pct(termRows[i].m) + " move", "k") : null, termRows[i].ev ? C.part("Earnings", null, "warn") : null] }),
          legend: [keyOf("--accent", "ln", "Implied"), fwd ? dashKey("--s-purple", "Forward") : null, num(pm.rv30) !== null ? dashKey("--s-gray", "Realized 30d") : null, evRow ? keyOf("--lvl-flip", "dia", "Earnings") : null] };
      } },
      { label: "Skew", st: skew && skew.series && Array.isArray(skew.series.d) ? OK : xSt(X.skew, "risk-reversal history"), name: "Skew", draw: (host) => {
        const S2 = skew.series;
        return { handle: C.line(host, { x: S2.d, series: [{ values: S2.rr25, color: "--accent", label: "RR25", format: (v) => pts1(v) }].concat(Array.isArray(S2.rr10) ? [{ values: S2.rr10, color: "--s-orange", label: "RR10", format: (v) => pts1(v) }] : []),
          zero: true, yFormat: (v) => pts1(v), height: [280, 300, 320], label: card.ticker + " 25 and 10 delta risk reversals (put volatility minus call volatility), " + skew.expiry }),
          legend: [keyOf("--accent", "ln", "25Δ"), Array.isArray(S2.rr10) ? keyOf("--s-orange", "ln", "10Δ") : null] };
      } },
      { label: "Smile", st: smile ? OK : panelSt(card, "ivSurface", "volatility surface"), name: "Smile", draw: (host) => {
        const cols = ["--s-teal", "--accent", "--s-purple"];
        const xl = (m) => (Math.abs(m) < 1e-9 ? "ATM" : sgn(m) + Math.round(Math.abs(Math.expm1(m)) * 100) + "%");
        return { handle: C.line(host, { x: smile.x, xType: "number", series: smile.series.map((sr, i) => ({ values: sr.values, color: cols[i], label: sr.e.dte + "d", format: (v) => F.pct(v) })),
          xTicks: [-0.2, -0.1, 0, 0.1, 0.2].map((p) => ({ v: Math.log1p(p), label: p === 0 ? "ATM" : sgn(p) + Math.round(Math.abs(p) * 100) + "%" })), yFormat: (v) => F.pct(v, 0), height: [280, 300, 320], label: card.ticker + " implied volatility smile by strike against the forward", xFormat: xl }),
          legend: smile.series.map((sr, i) => keyOf(cols[i], "ln", sr.e.dte + "d")) };
      } },
      { label: "Surface", st: sf ? OK : panelSt(card, "ivSurface", "volatility surface"), name: "Surface", draw: (host) => {
        const rows = sf.rows.map((m, r) => ({ m, r })).sort((a, b) => b.m - a.m);
        const xl = (m) => (Math.abs(m) < 1e-9 ? "ATM" : sgn(m) + Math.round(Math.abs(Math.expm1(m)) * 100) + "%");
        const ivs = sf.iv.flat().filter((v) => num(v) !== null && v > 0);
        const lo = ivs.length ? Math.min(...ivs) : 0, hi = ivs.length ? Math.max(...ivs) : 0.01;
        const floor = lo - Math.max(hi - lo, 0.005) * 0.08;
        const grid = rows.map((o) => (sf.iv[o.r] || []).map((v) => (num(v) !== null && v > 0 ? v - floor : null)));
        return { handle: C.heatmap(host, { rows: rows.map((o) => o.m), cols: sf.expiries.map((e) => e.days + "d"), grid, cap: hi - floor, palette: "gamma",
          rowFormat: xl, colFormat: String, highlightRow: rows.findIndex((o) => Math.abs(o.m) < 1e-9), format: (v) => F.pct(v + floor), cellH: 14,
          label: card.ticker + " implied volatility by moneyness and expiry, shaded from " + F.pct(lo) + " to " + F.pct(hi) }),
          legend: [h("span", { class: "ui-key ft-ramp", role: "img", "aria-label": "Shade from " + F.pct(lo) + " to " + F.pct(hi) + " implied volatility" },
            h("span", { class: "ft-ramp-s", "aria-hidden": "true" }, RAMP_OPACITY.map((a) => h("i", { style: { "--c": cssVar("--g-long"), opacity: String(a) } }))), F.pct(lo, 0) + " – " + F.pct(hi, 0) + " IV"),
            keyOf("--label-4", "void", "Not quoted")] };
      } },
      { label: "History", st: ivRows.length > 4 ? OK : vc && vc.ivRank ? stOf(vc.ivRank, "implied volatility history") : panelSt(card, "volContext", "implied volatility history"), name: "Volatility history", draw: (host) => {
        const gm = new Map(), em = new Map();
        if (g && Array.isArray(g.dates)) g.dates.forEach((d, i) => { if (Array.isArray(g.condVol) && num(g.condVol[i]) !== null) gm.set(d, g.condVol[i] / 100); if (Array.isArray(g.ewma) && num(g.ewma[i]) !== null) em.set(d, g.ewma[i] / 100); });
        const series = [{ values: ivRows.map((r) => r.vol), color: "--accent", label: "IV", format: (v) => F.pct(v) }];
        if (gm.size) series.push({ values: ivRows.map((r) => (gm.has(r.date) ? gm.get(r.date) : null)), color: "--label-2", label: "GARCH", format: (v) => F.pct(v) });
        if (em.size) series.push({ values: ivRows.map((r) => (em.has(r.date) ? em.get(r.date) : null)), color: "--s-gray", dash: true, label: "EWMA", format: (v) => F.pct(v) });
        const refs = [num(pm.rv30) !== null ? { y: pm.rv30, color: "--s-teal", dash: true } : null].filter(Boolean);
        return { handle: C.line(host, { x: ivRows.map((r) => r.date), series, refs, yFormat: (v) => F.pct(v, 0), height: [280, 300, 320], label: card.ticker + " implied volatility against the GARCH conditional volatility and its EWMA reference" }),
          legend: [keyOf("--accent", "ln", "Implied 30d"), gm.size ? keyOf("--label-2", "ln", "GARCH vol") : null, em.size ? dashKey("--s-gray", "EWMA(0.94)") : null, refs.length ? dashKey("--s-teal", "RV 30d " + F.pct(pm.rv30)) : null] };
      } },
    ];
    const vw = viewer("Volatility view", views);
    const st = vwSt(vw);
    const iv30 = cone ? cone.iv30 : num(pm.iv30);
    const vrpV = vrp && vrp.exAnte ? vrp.exAnte.vrp : num(pm.vrp);
    const rr = skew ? skew.rr25 : sk ? sk.skew : null;
    const slope = cone ? cone.slope30_90 : null;
    const rk = ivRankOf(card);
    const cut = P.ivSurface && P.ivSurface.coverage && P.ivSurface.coverage.truncated ? "The feed returned " + P.ivSurface.coverage.rowsReturned + " chain rows, the cap, so this surface may be an arbitrary subset of the book and far wings may be missing; " + P.ivSurface.coverage.filter + "." : null;
    mod({ id: "m-vol", title: "Volatility", span: [12, 6], st, seg: vw.seg, views: vw.views, index: 6, body: [
      mets([
        metric("IV 30d", F.pct(iv30), { sub: cone && num(cone.pct30) !== null ? "pct " + Math.round(cone.pct30 * 100) : num(pm.ivMomentum) !== null ? F.pts(pm.ivMomentum) + " pts 1d" : null, state: num(iv30) === null ? ST("unavailable", "No 30-day implied volatility on the card.") : null }),
        metric("IV rank", rk.v === null ? DASH : String(Math.round(rk.v * 100)), { sub: "of 100", state: rk.v === null ? rk.st : null }),
        metric("Premium", pts1(vrpV), { unit: "pts", tone: num(vrpV) === null ? null : vrpV > 0 ? "short" : vrpV < 0 ? "long" : null, sub: vrp && num(vrp.hitRate) !== null ? "won " + F.pct(vrp.hitRate, 0) : pm.richness ? pm.richness : null, state: num(vrpV) === null ? ST("unavailable", "No realized volatility to compare.") : null }),
        metric("Skew", pts1(rr), { unit: num(rr) === null ? null : "pts", sub: skew && num(skew.z) !== null ? "z " + F.signed(skew.z, 1) : sk && sk.skewBasis ? sk.skewBasis.days + "d put − call" : null,
          state: num(rr) === null ? ST(sk ? "quiet" : "unavailable", sk && sk.skewReason ? "The wing-to-wing skew is not published: " + sk.skewReason + "." : "No skew reading on the card.") : null }),
        metric("Term", slope === null ? DASH : F.pct(slope, 1, true), { sub: slope === null ? null : slope > 0 ? "Inverted" : slope < 0 ? "Contango" : "Flat", tone: slope === null ? null : slope > 0 ? "short" : null, state: slope === null ? xSt(X.cone, "term slope") : null }),
      ], { min: 88 }), vw.box, vw.leg],
      info: () => ({
        title: "Volatility", state: st.state === "ok" ? null : st.state, asOf: pm.asOf || null, lead: leadOf(vc) || leadOf(P.pricedMove),
        facts: [["IV 30d", F.pct(iv30)], ["RV 30d", F.pct(pm.rv30)], ["Premium (ex-ante)", vrp && vrp.exAnte ? pts1(vrp.exAnte.vrp) + " pts, z " + F.signed(vrp.exAnte.z, 2) : num(pm.vrp) !== null ? pts1(pm.vrp) + " pts" : null],
          ["Premium ex-event", vrp && vrp.exAnte ? pts1(vrp.exAnte.vrpExEvent) + " pts" : null], ["Seller won", vrp ? F.pct(vrp.hitRate, 0) + " of " + vrp.n + " overlapping windows" + (num(vrp.nEff) !== null && Array.isArray(vrp.hitCi) && num(vrp.hitCi[0]) !== null && num(vrp.hitCi[1]) !== null ? ", about " + vrp.nEff + " independent (80% range " + F.pct(vrp.hitCi[0], 0) + " to " + F.pct(vrp.hitCi[1], 0) + ")" : "") : null],
          ["Band", richnessBand(pm) || DASH], ["Cone view", cone ? (cone.view || DASH) + " (" + F.signed(cone.richCheap * 100, 1) + ")" : null], ["IV rank", rk.v === null ? null : Math.round(rk.v * 100) + " of 100: where today sits between its 1-year low and high"],
          ["RR25 (put − call)", skew ? pts1(skew.rr25) + " pts, z " + F.signed(skew.z, 2) + " (" + (skew.zBasis || "raw") + "), 5-day change " + pts1(skew.mom5) : null], ["RR10 (put − call)", skew && num(skew.rr10) !== null ? pts1(skew.rr10) + " pts" : null],
          ["Crash ratio", skew && num(skew.crash) !== null ? skew.crash.toFixed(2) + " (median " + (num(skew.crashMedian) === null ? DASH : skew.crashMedian.toFixed(2)) + ")" : null],
          ["Skew (put − call)", sk && num(sk.skew) !== null ? F.pts(sk.skew) + " pts" + SEP + (sk.skewBasis ? sk.skewBasis.days + "d" : "") : null], ["Term (far − near)", sk && num(sk.term) !== null ? F.pts(sk.term) + " pts" : null],
          ...(sk ? skewTermRead(sk).facts : []), ["Steepest cell", sf ? surfaceRead(sf).steepest : null],
          ["IV half-life", X.ivDyn && X.ivDyn.status === "ok" && num(X.ivDyn.halfLife) !== null ? X.ivDyn.halfLife.toFixed(1) + " sessions (" + X.ivDyn.view + ")" : null],
          ["Vol of vol", X.ivDyn && X.ivDyn.status === "ok" ? F.pct(X.ivDyn.volOfVolRel, 0) : null], ["Spot–vol correlation", X.ivDyn && X.ivDyn.status === "ok" && num(X.ivDyn.spotVolCorr) !== null ? X.ivDyn.spotVolCorr.toFixed(2) : null],
          ["Feed anomaly", X.anomaly && X.anomaly.status === "ok" ? X.anomaly.view + " (" + F.signed(X.anomaly.score, 1) + ")" + (X.anomaly.vote === -1 ? ", disagrees with ours" : X.anomaly.vote === 1 ? ", agrees" : "") : null],
          ["Feed character", X.character && X.character.status === "ok" ? X.character.character + ", Hurst " + fx(X.character.hurst, 2) : null],
          ...garchFacts(card)],
        sections: [{ title: "Cone", lines: [cone ? "Each tenor's dot is today's implied volatility; the bar is its year's range and the box its middle half. The grey band behind is the realized-volatility cone at the matching window (10th to 90th percentile over two years)." : reasonOf(views[0].st), freshNote(X.cone)] },
          { title: "Term", lines: [term && term.eventKink ? "The first expiry spanning the earnings day carries a premium of " + F.pts(term.eventKink.premium) + " percentile points over its neighbours." : null, term && term.eventMove && num(term.eventMove.sd) !== null ? "The implied earnings move is ±" + F.pct(term.eventMove.sd) + " (one sd)." : null, sk && sk.termReason] },
          { title: "Skew", lines: (sk ? skewTermRead(sk).lines : []).concat([sk && sk.relation, skew ? "The 25-delta risk reversal (put minus call) is read on the fixed " + skew.expiry + " expiry, so its maturity shrinks along the series; the z is maturity-adjusted." : reasonOf(views[2].st)]) },
          { title: "Surface", lines: [sf ? surfaceRead(sf).lead : reasonOf(views[4].st), cut] },
          { title: "Smile", lines: [smile ? (smile.source === "engine" ? "Smiles are the engine's own fitted curves per expiry." : "Smiles are the chain's measured points per expiry.") : reasonOf(views[3].st), P.ivSurface && P.ivSurface.ivBasis ? "IV basis: " + P.ivSurface.ivBasis : null,
            cut] },
          { title: "History", lines: ["Implied is the 30-day at-the-money volatility; beside it the GARCH conditional volatility for the same day and, dashed, an EWMA reference on the same returns.", vc && vc.note] },
          garchSection(card)],
      }) });
    vw.start();
  }

  function garchFacts(card) {
    const ctx = (card.panels || {}).context;
    const g = ctx && okOf(ctx.garch);
    if (!g) return [];
    const skewt = g.dist === "skewt";
    const pctv = (v) => (num(v) === null ? null : v.toFixed(1) + "%");
    const fixed = (v, dp) => (num(v) === null ? null : v.toFixed(dp));
    return [["GARCH vol last session", pctv(g.lastVol)], ["GARCH vol next session", skewt ? pctv(g.nextVol) : null], ["GARCH vol long run", pctv(g.longRunVol)],
      ["Tail shape ν", skewt ? fixed(g.nu, 1) : null], ["Skew λ", skewt && num(g.lambda) !== null ? F.signed(g.lambda, 2) : null],
      ["α + β", fixed(g.persistence, 3)], ["α", fixed(g.alpha, 3)], ["β", fixed(g.beta, 3)], ["ω", fixed(g.omega, 4)]];
  }
  function garchSection(card) {
    const ctx = (card.panels || {}).context;
    const g = ctx && ctx.garch;
    if (!g) return { title: "GARCH", lines: [reasonOf(panelSt(card, "context", "price context"))] };
    if (g.status !== "ok") return { title: "GARCH", lines: [cap(g.reason || "The volatility model was not fitted on this card.")] };
    const skewt = g.dist === "skewt";
    return { title: skewt ? "GARCH(1,1), Hansen skewed t" : "GARCH(1,1), fitted before the skewed t", lines: [
      skewt ? "The model fits this name's own daily returns with Hansen's skewed t density: ν is the tail shape and λ the skew, which a year of returns pins to about one decimal." : "This fit predates the skewed-t density, so no tail shape, skew or next-session figure is read from it.",
      "Fitted by " + (g.method || "maximum likelihood") + " on " + g.n + " daily returns, winsorised at " + (num(g.cap) !== null && num(g.robustSd) > 0 ? Math.round(g.cap / g.robustSd) : 6) + " robust standard deviations (" + (g.capped || 0) + " capped" + (g.masked ? ", " + g.masked + " masked" : "") + ").",
      skewt ? "The next-session cell is the recursion's own state one step ahead: the model's variance for tomorrow, not a price forecast." : null,
      "The dashed reference is the RiskMetrics EWMA at 0.94 on the same returns; where the two paths agree, the long-run cell is a measurement rather than an artefact of the fit.",
    ].concat(breaksOf(ctx)) };
  }

  const volPts = (v) => (num(v) === null ? DASH : F.signed(v * 100, 1));
  const vol1 = (v) => (num(v) === null ? DASH : (v * 100).toFixed(1) + "%");
  function surfaceRead(sf) {
    const rows = sf.rows || [], cols = sf.expiries || [], skM = sf.skew || [];
    let peak = null;
    for (let i = 0; i < rows.length; i++) for (let j = 0; j < cols.length; j++) {
      const v = num(Array.isArray(skM[i]) ? skM[i][j] : null);
      if (v !== null && (peak === null || Math.abs(v) > Math.abs(peak.s))) peak = { s: v, i, j };
    }
    const step = num(sf.step);
    const dp = step !== null && step < 0.01 ? 3 : 2;
    const band = (m) => { const t = Number(m).toFixed(dp); return /^-0\.?0*$/.test(t) ? t.slice(1) : t.replace(/^-/, MINUS); };
    const cell = peak ? band(rows[peak.i]) + " · " + String((cols[peak.j] && (cols[peak.j].expiry || cols[peak.j])) || DASH).slice(5) : null;
    const fresh = num(sf.fresh), placed = num(sf.placed);
    const plural = (n, a, b) => n + " " + (n === 1 ? a : b);
    const lead = peak === null ? "No cell on this surface carries a measured distance from its own expiry's at-the-money level, so the grid shows where this book is listed and nothing about how far off the level it is quoted."
      : peak.s === 0 ? "Every quote on this surface sits exactly on its own expiry's at-the-money level: a measured flat smile across " + plural(rows.length, "band", "bands") + " and " + plural(cols.length, "expiry", "expiries") + ", not an absence of readings."
        : "The steepest quote on this surface is " + volPts(peak.s) + " volatility points " + (peak.s > 0 ? "above" : "below") + " its own expiry's at-the-money level, at " + cell + "." +
          (fresh === null || placed === null ? " How many of these cells traded today is not published." : " " + fresh + " of " + placed + " placed cells are prints from today.");
    return { lead, steepest: peak ? volPts(peak.s) + " pts · " + cell : null };
  }
  function skewTermRead(sk) {
    const skew = num(sk.skew), sb = sk.skewBasis || null, term = num(sk.term), tb = sk.termBasis || null;
    const lines = [];
    lines.push(skew === null || !sb ? "The wing-to-wing skew is not published for this name. The reason it was withheld is stated below, verbatim, rather than replaced by a zero — a symmetric smile is a real and notable reading, and this is not one."
      : "Skew " + volPts(skew) + " volatility points at " + (num(sb.days) === null ? "an unstated tenor" : sb.days + " days") + " (" + sb.expiry + "): " + (skew > 0 ? "the put wing is bid over the call wing." : skew < 0 ? "the call wing is bid over the put wing." : "both wings are quoted at the same volatility."));
    lines.push(term === null || !tb ? "The term difference is not published for this name. The reason it was withheld is stated below, verbatim."
      : "Term " + volPts(term) + " volatility points from " + tb.nearDays + " days to " + tb.farDays + " days: " + (term < 0 ? "the front is bid over the back — " : term > 0 ? "the back is bid over the front — " : "front and back are quoted at the same level — ") +
        "at-the-money volatility " + vol1(tb.nearAtm) + " at " + tb.near + " against " + vol1(tb.farAtm) + " at " + tb.far + ".");
    if (skew === null && sk.skewReason) lines.push("The wing-to-wing skew is not published: " + String(sk.skewReason).replace(/\.$/, "") + ".");
    if (term === null && sk.termReason) lines.push("The term difference is not published: " + String(sk.termReason).replace(/\.$/, "") + ".");
    const silence = (key) => (key in sk ? (sk[key] === null ? "quiet" : "withheld") : "unavailable");
    const atm = num(sk.atmIv), band = num(sk.atmBand);
    const facts = [
      ["At-the-money level", atm !== null ? vol1(atm) + (sk.atmExpiry ? " at " + sk.atmExpiry : "") : DASH + " " + silence("atmIv") + ": " + (sk.atmReason || (silence("atmIv") === "withheld" ? "the at-the-money level on this card is not a number, so it is withheld rather than printed as one" : "this card's chain panel carries no at-the-money level and no reason for it"))],
      ["Moneyness band", band !== null ? "±" + band.toFixed(2) + " ln(K/S)" : DASH + " " + silence("atmBand") + ": the band a quote must sit inside to be counted at the money is this surface's own constant, and this card does not state it, so the level cannot be read against the window it was taken from"],
    ];
    return { lines, facts };
  }

  function buildFlow(card) {
    const P = card.panels || {};
    const X = STATE.cardX || {};
    const tp = tapePrem();
    const path = okOf(P.path);
    const legs = pathLegs(card);
    const stSession = legs && legs.d.some((v) => num(v) !== null) ? OK : panelSt(card, "path", "session flow");
    const fe = okOf(X.flowExpiry);
    const fs = okOf(X.flowStrike);
    const ag = okOf(P.aggressor);
    const axis = histAxis(STATE.hist);
    const npY = axis && STATE.hist.volume ? unpack(STATE.hist.volume.np, axis.length) : null;
    const pt = okOf(P.premiumTrack);
    const npOk = npY && npY.some((v) => v !== null);
    const S = spotOf(card);
    const views = [
      { label: "Session", st: stSession, name: "Session path", draw: (host) => pathChart(host, card, legs) },
      { label: "Tenor", st: fe ? OK : xSt(X.flowExpiry, "flow by expiry"), never: offIndex(card, X.flowExpiry), name: "Premium by expiry", draw: (host) => {
        const rows = fe.rows.filter((r) => isoOk(r.e));
        return { handle: C.diverging(host, { x: rows.map((r) => r.e), values: rows.map((r) => r.np), height: [200, 220, 240], format: moneyPx, label: card.ticker + " net premium by expiry",
          readout: (i) => [C.part(day(rows[i].e) + SEP + rows[i].dte + "d", "k"), h("b", { "data-tone": tone(rows[i].np) }, moneyPx(rows[i].np)), C.part("gross " + F.money(rows[i].gross), "k"), C.part("otm " + F.pct(rows[i].gross ? rows[i].otm / rows[i].gross : null, 0), "k")] }),
          legend: netKeys() };
      } },
      { label: "Strikes", st: fs || ag ? OK : xSt(X.flowStrike, "flow by strike"), never: !ag && offIndex(card, X.flowStrike), name: "Flow by strike", draw: (host) => {
        if (fs) {
          const L = fs.ladder.filter((r) => num(r.k) !== null && num(r.np) !== null).sort((a, b) => a.k - b.k);
          const xs = L.map((r) => r.k);
          const marks = [num(fs.centroid) !== null ? { x: fs.centroid, shape: "ring", color: "--label-1", row: "base", r: 4.5 } : null, num(fs.callWall) !== null ? { x: fs.callWall, shape: "dot", color: "--lvl-call", row: "base", r: 3.5 } : null, num(fs.putWall) !== null ? { x: fs.putWall, shape: "dot", color: "--lvl-put", row: "base", r: 3.5 } : null].filter(Boolean);
          return { handle: C.diverging(host, { x: xs, values: L.map((r) => r.np), xType: "number", spot: S, markers: marks, height: [200, 230, 250], format: moneyPx, xFormat: (v) => K(v), label: card.ticker + " net premium by strike",
            readout: (i) => [C.part("Strike", "k"), h("b", null, K(xs[i])), C.part(moneyPx(L[i].np), null, tone(L[i].np)), C.part("gross " + F.money(L[i].gross), "k")] }),
            legend: [...netKeys(), keyOf("--label-1", "ring", "Centroid"), keyOf("--lvl-call", "dot", "Call wall"), keyOf("--lvl-put", "dot", "Put wall")] };
        }
        const [lo, hi] = strikeWindow(card, S);
        const bars = ag.bars.filter((b) => num(b.k) !== null && num(b.net) !== null && b.k >= lo && b.k <= hi).sort((a, b) => a.k - b.k);
        return { handle: C.diverging(host, { x: bars.map((b) => b.k), values: bars.map((b) => b.net), xType: "number", spot: S, height: [200, 230, 250], xFormat: (v) => K(v), label: card.ticker + " aggressor net contracts by strike",
          readout: (i) => [C.part("Strike", "k"), h("b", null, K(bars[i].k)), C.part(F.num(bars[i].net, true) + " net", null, tone(bars[i].net)), C.part(F.num(bars[i].vol) + " traded", "k")] }),
          legend: [keyOf("--up-mark", "", "Call side"), keyOf("--down-mark", "", "Put side"), keyOf("--label-1", "ln", "Spot")] };
      } },
      { label: "Days", st: npOk || pt ? OK : panelSt(card, "premiumTrack", "premium history"), never: isIndex(card) && !pt && !npOk, name: "Premium by session", draw: (host) => {
        if (npOk) {
          return { handle: C.diverging(host, { x: axis, values: npY, height: [200, 220, 240], maxWidth: 4, endLabel: true, format: moneyPx, label: card.ticker + " net premium by session over the year",
            readout: (i) => [C.part(day(axis[i]), "k"), npY[i] === null ? C.part("no reading", "k") : h("b", { "data-tone": tone(npY[i]) }, moneyPx(npY[i]))] }),
            legend: [...netKeys(), keyOf("--label-4", "dot", "No reading")] };
        }
        const rows = pt.rows.filter((r) => isoOk(r.d)).sort((a, b) => (a.d < b.d ? -1 : 1));
        return { handle: C.diverging(host, { x: rows.map((r) => r.d), values: rows.map((r) => num(r.p)), height: [200, 220, 240], endLabel: true, format: moneyPx, label: card.ticker + " net premium by session" }),
          legend: [...netKeys(), keyOf("--label-4", "dot", "No reading")] };
      } },
    ];
    const vw = viewer("Flow view", views);
    const st = vwSt(vw);
    const net = tp ? tp.net[tp.net.length - 1] : path ? path.netPremium : null;
    const nd = tp && Array.isArray(tp.nd) ? tp.nd[tp.nd.length - 1] : path ? path.netDelta : null;
    const nope = okOf(X.nope);
    const agNet = ag && Array.isArray(ag.bars) ? ag.bars.reduce((a, b) => a + (num(b.net) || 0), 0) : null;
    const al = okOf(X.alerts);
    const ml = okOf(X.multiLeg);
    const meter = (label, v, c) => h("div", { class: "ft-meter" }, h("span", null, label), h("span", { class: "ui-meter" }, h("i", { style: { "--w": (clamp(num(v) || 0, 0, 1) * 100).toFixed(1) + "%", "--c": cssVar(c) } })), h("b", null, F.pct(v, 0)));
    const tileList = [
      offIndex(card, X.alerts) ? null : UI.tile({ title: "Alerts", value: al ? String(al.n) : DASH, unit: al ? F.money(al.prem) : null, state: al ? null : xSt(X.alerts, "alerts"),
        info: () => ({ title: "Flow alerts", lead: al ? al.n + " alerts on this name in the session, " + F.money(al.prem) + " of premium" + (al.complete ? "." : "; the read stopped before the open, so the count is a floor.") : null,
          facts: [[F.askLabel, al && al.sidedShare === undefined ? DASH + " (card written before the sided share)" : al && al.sidedShare === null ? DASH + " (no window states both sides)" : F.askSaid(al && { share: al.askShare, classified: al.sidedShare })], ["Sweeps", F.pct(al && al.sweepShare, 0)], ["Opening", F.pct(al && al.openingShare, 0)], ["Calls", F.pct(al && al.callShare, 0)], ["Urgency", al ? F.pct(al.urgency, 2) + " of ADV" : null]] }),
        body: al ? h("div", { class: "ft-meters" }, meter("Ask", al.sidedShare >= 0.495 ? al.askShare : null, "--up-mark"), meter("Sweep", al.sweepShare, "--s-orange"), meter("Open", al.openingShare, "--s-blue")) : null }),
      offIndex(card, X.multiLeg) ? null : UI.tile({ title: "Structures", value: ml ? String(ml.n) : DASH, unit: ml ? F.money(ml.grossPrem) : null, state: ml ? null : xSt(X.multiLeg, "multi-leg read"),
        info: () => ({ title: "Multi-leg structures", lead: ml ? ml.n + " multi-leg structures traded in the session" + (ml.truncated ? " (the read hit its page ceiling, so this is a floor)" : "") + "." : null,
          facts: ml ? [["Net premium", moneyPx(ml.netPrem)], ["Credit share", F.pct(ml.creditShare, 0)], ["Opening share", F.pct(ml.openingShare, 0)], ["Long / short", ml.long + " / " + ml.short],
            ...ml.byStrategy.slice(0, 6).map((b) => [String(b.s).replace(/_/g, " "), b.n + SEP + moneyPx(b.np)])] : [], notes: ["Net greeks on multi-leg rows are in the feed's own unit and are not converted."] }),
        body: ml ? h("div", { class: "ft-meters" }, meter("Credit", ml.creditShare, "--s-purple"), meter("Open", ml.openingShare, "--s-blue"), h("div", { class: "ui-tags" }, ml.byStrategy.slice(0, 2).map((b) => tag(String(b.s).replace(/_/g, " "))))) : null }),
    ].filter(Boolean);
    const tiles = tileList.length ? h("div", { class: "ui-tiles ft-tiles" }, tileList) : null;
    mod({ id: "m-flow", title: "Flow", span: [12, 6], st, seg: vw.seg, views: vw.views, index: 7, body: [
      mets([
        metric("Net premium", moneyPx(net), { tone: tone(net), sub: tp ? tapeSub("live", tp) : path && num(path.minutes) ? Math.round(path.minutes / 6) / 10 + "h session" : null, state: num(net) === null ? stSession : null }),
        metric("Net delta", F.num(nd, true), { tone: tone(nd), sub: tp ? tapeSub("live prints", tp) : "session", state: num(nd) === null ? stSession : null }),
        offIndex(card, X.nope) ? null : metric("NOPE", nope ? F.pct(nope.close, 1, true) : DASH, { tone: nope ? tone(nope.close) : null, sub: nope && num(nope.z) !== null ? "z " + F.signed(nope.z, 1) : nope ? "no history" : null, state: nope ? null : xSt(X.nope, "NOPE read") }),
        metric("Aggressor", F.num(agNet, true), { tone: tone(agNet), sub: agNet === null ? null : agNet < 0 ? "to puts" : "to calls", state: agNet === null ? panelSt(card, "aggressor", "aggressor ladder") : null }),
      ], { min: 96 }), vw.box, vw.leg, tiles],
      info: () => ({
        title: "Flow", state: st.state === "ok" ? null : st.state, asOf: (path && path.asOf) || null, lead: leadOf(P.path) || reasonOf(panelSt(card, "path", "session flow")),
        facts: pathFacts(card).concat([["NOPE", nope ? F.pct(nope.close, 2, true) + " (fill " + F.pct(nope.fill, 1) + (NOPE_SIGN[nope.divergence] ? ", sign " + NOPE_SIGN[nope.divergence] + " the session return" : "") + (num(nope.pct) !== null ? ", " + "percentile " + Math.round(nope.pct * 100) + " of its own history" : "") + ")" : null],
          ["Tenor", fe ? "premium-weighted " + fx(fe.convictionDte, 1) + " days, bucket " + fe.convictionBucket + ", OTM share " + F.pct(fe.otmShare, 0) : null],
          ["Centroid", fs ? F.px(fs.centroid) + " (" + F.signed(fs.centroidSigma, 2) + " SD from spot)" : null], ["Wall share", fs ? F.pct(fs.wallShare, 1) + " of in-band flow at the walls" : null]]),
        sections: [{ title: "Aggressor", lines: [leadOf(P.aggressor) || reasonOf(panelSt(card, "aggressor", "aggressor ladder")), P.aggressor && P.aggressor.relation] },
          { title: "Session", lines: [tp ? "Read from the " + (STATE.tapeLive ? "live " : "") + "prints at " + F.time(tp.readAt) + "." : null].concat(pathNotes(card, legs)) },
          { title: "Days", lines: [npY ? "Net premium per session over the year from the feed's options-volume history; a dot is a session with no reading, not a zero." : pt ? pt.unit : reasonOf(panelSt(card, "premiumTrack", "premium history"))] }],
      }) });
    vw.start();
  }

  function buildPositioning(card) {
    const X = STATE.cardX || {};
    if (offIndex(card, X.short) && (isIndex(card) || offIndex(card, X.insiders))) return;
    const sh = okOf(X.short);
    const si = sh && sh.interest && num(sh.interest.si) !== null ? sh.interest : null;
    const bo = sh && okOf(sh.borrow);
    const sv = sh && okOf(sh.volume);
    const ins = X.insiders && (X.insiders.status === "ok" || X.insiders.status === "quiet") ? X.insiders : null;
    const stShort = sh ? OK : xSt(X.short, "short interest read");
    const insRead = !!ins && ins.status === "ok" && num(ins.net90) !== null;
    const svPath = sv && Array.isArray(sv.path) ? sv.path.filter((p) => isoOk(p[0]) && num(p[1]) !== null) : [];
    const boPath = bo && Array.isArray(bo.path) ? bo.path.filter((p) => isoOk(p[0]) && num(p[1]) !== null) : [];
    const dots = ins && Array.isArray(ins.dots) ? ins.dots.filter((d) => isoOk(d[0]) && num(d[1]) !== null).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)) : [];
    const pct2 = (v) => F.pct(v, 2);
    const views = [
      { label: "Short vol", st: svPath.length > 2 ? OK : sh ? ST(sh.volume && sh.volume.status === "unavailable" ? "unavailable" : "quiet", sh.volume && sh.volume.why ? sh.volume.why : "No short-volume history on this name's dossier.") : stShort, name: "Short volume ratio", draw: (host) => ({
        handle: C.line(host, { x: svPath.map((p) => p[0]), series: [{ values: svPath.map((p) => p[1]), color: "--s-purple", area: true, format: (v) => F.pct(v, 1) }], refs: num(sv.mean60) !== null ? [{ y: sv.mean60, dash: true }] : [],
          yFormat: (v) => F.pct(v, 0), height: [160, 180, 190], label: card.ticker + " FINRA short-volume ratio, last " + svPath.length + " sessions" }),
        legend: [keyOf("--s-purple", "ln", "Short volume"), dashKey("--label-3", "60-day mean")] }) },
      { label: "Borrow", st: boPath.length > 1 ? OK : sh && sh.borrow ? xSt(sh.borrow, "borrow read") : stShort, name: "Borrow fee", draw: (host) => ({
        handle: C.line(host, { x: boPath.map((p) => p[0]), series: [{ values: boPath.map((p) => p[1]), color: "--s-orange", format: pct2 }], yFormat: pct2, height: [160, 180, 190], label: card.ticker + " borrow fee" }),
        legend: [keyOf("--s-orange", "ln", "Fee")] }) },
      { label: "Insiders", never: isIndex(card), st: dots.length ? OK : ins ? ST("quiet", "No insider purchase or sale in the last 90 days.") : xSt(X.insiders, "insider read"), name: "Insider trades", draw: (host) => ({
        handle: C.diverging(host, { x: dots.map((d) => day(d[0])), values: dots.map((d) => d[1]), height: [160, 180, 190], format: moneyPx, label: card.ticker + " insider purchases and sales, signed dollars, one bar per filing in date order",
          readout: (i) => [C.part(day(dots[i][0]), "k"), h("b", { "data-tone": tone(dots[i][1]) }, moneyPx(dots[i][1])), C.part(dots[i][2] === "P" ? "purchase" : "sale", "k"), dots[i][4] === 1 ? C.part("10b5-1 plan", "k") : null] }),
        legend: [keyOf("--up-mark", "", "Bought"), keyOf("--down-mark", "", "Sold")] }) },
    ];
    const vw = viewer("Positioning view", views);
    const st = vwSt(vw);
    mod({ id: "m-pos", title: "Positioning", span: [6, 6], st: sh || ins ? st : isIndex(card) ? stShort : UI.worst([stShort, xSt(X.insiders, "insider read")]), seg: vw.seg, views: vw.views, index: 8, body: [
      mets([
        metric("Short float", si ? F.pct(si.si, 1) : DASH, { sub: si && num(si.dtc) !== null ? si.dtc.toFixed(1) + "d to cover" : null, state: si ? (si.stale ? ST("stale", "The latest settlement (" + si.date + ") is older than 45 days.") : null) : sh ? ST("quiet", "No short-interest settlement on this name.") : stShort }),
        metric("Borrow", bo ? F.pct(bo.fee, 2) : DASH, { tone: bo && bo.htb ? "down" : null, sub: bo && num(bo.dFee5) !== null ? F.pts(bo.dFee5, 2) + " pts 5d" : null, state: bo ? null : sh && sh.borrow ? xSt(sh.borrow, "borrow read") : stShort }),
        metric("Short vol", sv ? F.pct(sv.ratio, 0) : DASH, { sub: sv && num(sv.z) !== null ? "z " + F.signed(sv.z, 1) : null, state: sv ? null : sh && sh.volume ? xSt(sh.volume, "short-volume read") : stShort }),
        isIndex(card) ? null : metric("Insiders 90d", insRead ? moneyPx(ins.net90) : DASH, { tone: insRead ? tone(ins.net90) : null, sub: insRead ? (ins.buyCount || 0) + " buy" + SEP + (ins.sellCount || 0) + " sell" : null,
          state: !ins ? xSt(X.insiders, "insider read") : insRead ? null : ST("quiet", "No insider purchase or sale in the last 90 days.") }),
      ], { min: 92 }), vw.box, vw.leg],
      info: () => ({
        title: "Positioning and ownership", asOf: si ? si.date : null, lead: sh ? "Short interest, borrow and short volume from FINRA and the feed, and insider Form 4 trades over the last 90 days." : stShort.reason,
        facts: [["Short interest", si ? F.pct(si.si, 2) + " of float (" + F.int(si.shares) + " shares, settled " + si.date + ", " + si.ageDays + " days old)" : null], ["Days to cover", si && num(si.dtc) !== null ? si.dtc.toFixed(2) : null],
          ["Borrow fee", bo ? F.pct(bo.fee, 2) + " a year" + (bo.htb ? ", hard to borrow" : "") : null], ["Rebate", bo ? F.pct(bo.rebate, 2) : null], ["Shares available", bo ? F.int(bo.avail) + (bo.availCensored ? " (the feed's cap)" : "") : null],
          ["Short-volume ratio", sv ? F.pct(sv.ratio, 1) + " (60-day mean " + F.pct(sv.mean60, 1) + ", z " + F.signed(sv.z, 2) + ")" : null],
          ["Squeeze pressure", sh && sh.squeeze && num(sh.squeeze.pressure) !== null ? F.signed(sh.squeeze.pressure, 2) + " sd across the deep names" : null],
          ["Insider net 90d", ins ? moneyPx(ins.net90) + " (" + moneyPx(ins.net90ExPlan) + " outside 10b5-1 plans)" : null], ["Distinct buyers", ins ? String(ins.buyers) : null],
          ["Cluster", ins ? (ins.cluster ? ins.clusterBuyers + " buyers from " + ins.clusterFrom : "none (" + (ins.clusterRule || "3 buyers inside 30 days") + ")") : null], ["Plan share of sales", ins ? F.pct(ins.planShare, 0) : null]],
        notes: [sv && sv.rule ? sv.rule + "." : "A 40–50% short-volume baseline is market making, not short interest.", sh && sh.squeeze && sh.squeeze.rule ? sh.squeeze.rule + "." : null],
      }) });
    vw.start();
  }

  function eventsChart(host, card, ev, cols) {
    const iD = 0, iW = 1, iE = 2, iM = 3;
    const rows = ev.filter((r) => Array.isArray(r) && isoOk(r[iD])).slice().sort((a, b) => (a[iD] < b[iD] ? -1 : 1));
    return C.mount(host, (el, w, animate) => {
      const H = heightFor([170, 190, 200], w);
      const top = 14, bot = 24, left = 4, right = 44;
      const n = rows.length;
      const band = (w - left - right) / Math.max(1, n);
      const xc = (i) => left + band * (i + 0.5);
      const vals = rows.flatMap((r) => [Math.abs(num(r[iM]) || 0), num(r[iE]) || 0]);
      const mx = Math.max(...vals, 0.01);
      const y = C.lin(0, mx * 1.1, H - bot, top);
      const svg = C.svgRoot(el, w, H, animate, card.ticker + " realized moves after each earnings report against the move the options priced");
      s("line", { x1: 0, x2: w - right, y1: H - bot, y2: H - bot, class: "base" }, svg);
      const bw = clamp(band * 0.5, 3, 16);
      rows.forEach((r, i) => {
        const m = num(r[iM]), em = num(r[iE]);
        if (m === null) s("circle", { cx: xc(i), cy: H - bot, r: 1.6, fill: cssVar("--label-4") }, svg);
        else s("rect", { x: xc(i) - bw / 2, y: y(Math.abs(m)), width: bw, height: Math.max(1.5, y(0) - y(Math.abs(m))), rx: Math.min(3, bw / 2), fill: cssVar(m > 0 ? "--up-mark" : m < 0 ? "--down-mark" : "--label-3"), class: "grow", style: { "--i": String(i * 3) } }, svg);
        if (em !== null) s("line", { x1: xc(i) - bw / 2 - 3, x2: xc(i) + bw / 2 + 3, y1: y(em), y2: y(em), stroke: cssVar("--accent-ink"), "stroke-width": 2, "stroke-linecap": "round", class: "fade" }, svg);
      });
      const med = num(STATE.cardX && STATE.cardX.earnings && STATE.cardX.earnings.medianAbsMove);
      if (med !== null) { s("line", { x1: 0, x2: w - right, y1: y(med), y2: y(med), class: "hair", "stroke-dasharray": "2 3" }, svg); s("text", { x: w - right + 6, y: y(med) + 4, text: F.pct(med, 1), class: "tx-3" }, svg); }
      const every = Math.max(1, Math.ceil(n / (w < 600 ? 4 : 7)));
      rows.forEach((r, i) => { if ((n - 1 - i) % every === 0) s("text", { x: xc(i), y: H - 6, text: String(r[iD]).slice(2, 4) === "" ? "" : F.day(r[iD]).split(" ")[0] + " ’" + String(r[iD]).slice(2, 4), "text-anchor": "middle" }, svg); });
      C.scrub(el, svg, { xs: rows.map((_, i) => xc(i)), top, bottom: H - bot, label: "Earnings moves",
        onMove: (i) => { const r = rows[i]; const m = num(r[iM]), em = num(r[iE]); return { parts: [C.part(r[iD] + (r[iW] ? SEP + String(r[iW]).replace("market", "") : ""), "k"), C.part("moved", "k"), h("b", { "data-tone": tone(m) }, F.pct(m, 1, true)), C.part("priced ±" + F.pct(em, 1), "k"), m !== null && em ? C.part("×" + (Math.abs(m) / em).toFixed(2), "k") : null] }; } });
    });
  }

  function buildEvents(card) {
    const X = STATE.cardX || {};
    if (isIndex(card)) return;
    const E = X.earnings && (X.earnings.status === "ok" || X.earnings.status === "thin") ? X.earnings : null;
    const stE = E ? OK : xSt(X.earnings, "earnings history");
    const next = E && E.next ? E.next : null;
    const term = okOf(X.term);
    const implied = E && E.impliedNext && num(E.impliedNext.em) !== null ? E.impliedNext.em : term && term.eventMove && num(term.eventMove.sd) !== null ? term.eventMove.sd : null;
    const cols = E && Array.isArray(E.eventCols) ? E.eventCols : [];
    const ev = E && Array.isArray(E.events) ? E.events : [];
    const cut = Array.isArray(X.shed) && X.shed.includes("earnings.events");
    const nOf = (k, n) => { if (num(n) !== null) return n; const i = cols.indexOf(k); return cut || i < 0 ? null : ev.filter((r) => Array.isArray(r) && num(r[i]) !== null).length; };
    const of = (share, n) => num(share) !== null && num(n) !== null && n > 0 ? Math.round(share * n) + " of " + n : null;
    const beatOf = E ? of(E.beat, E.n) : null, ls1dOf = E ? of(E.ls1dHit, nOf("long straddle 1d", E.ls1dN)) : null, ls1wOf = E ? of(E.ls1wHit, nOf("long straddle 1w", E.ls1wN)) : null;
    const box = h("div", { class: "ft-cbox" });
    const sec = mod({ id: "m-events", title: "Events", span: [12, 5], st: stE, index: 3, body: [
      mets([
        metric("Next report", next && isoOk(next.d) ? day(next.d) : DASH, { sub: next ? (num(next.sessions) !== null ? SESSIONS(next.sessions) : "") + (next.confirmed ? "" : SEP + "est.") : null, state: next ? null : E ? ST("quiet", "No upcoming report on the calendar.") : stE }),
        metric("Implied", implied === null ? DASH : "±" + F.pct(implied, 1), { key: keyOf("--accent-ink", "ln", ""), sub: implied === null ? EVENT_WHY_SHORT[term && term.silent ? term.silent.eventMove : ""] || "not on card" : null, state: implied === null ? ST("quiet", EVENT_WHY[term && term.silent ? term.silent.eventMove : ""] || "No implied earnings move: the report is not inside the listed expiries or the next five sessions.") : null }),
        metric("Realized", E && num(E.medianAbsMove) !== null ? "±" + F.pct(E.medianAbsMove, 1) : DASH, { sub: E && num(E.medianRatio) !== null ? "×" + E.medianRatio.toFixed(2) + " priced" : null, state: E ? null : stE }),
        metric("Beat", E && num(E.beat) !== null ? F.pct(E.beat, 0) : DASH, { sub: (beatOf ? beatOf + " " : "") + "moved > priced", state: E ? null : stE }),
        metric("Straddle", E && num(E.ls1dHit) !== null ? F.pct(E.ls1dHit, 0) : DASH, { sub: ls1dOf ? ls1dOf + " hit, 1d" : "1d hit rate", state: E && num(E.ls1dHit) !== null ? null : E ? ST("quiet", "The feed published no straddle values for these reports.") : stE }),
      ], { min: 84 }), box, legend([keyOf("--up-mark", "", "Up"), keyOf("--down-mark", "", "Down"), keyOf("--accent-ink", "ln", "Priced"), dashKey("--label-3", "Median")])],
      info: () => ({
        title: "Events", state: stE.state === "ok" ? null : stE.state, asOf: next && next.d ? "Next " + next.d : null,
        lead: E ? "The last " + ev.length + " reports: the bar is the move the day after, the tick the move the options priced beforehand." : stE.reason,
        facts: E ? [["Next", next ? next.d + " (" + (next.when || "time unknown") + ", " + (next.confirmed ? "confirmed" : "estimated from " + (next.source || "the calendar")) + ")" : null],
          ["Implied now", implied === null ? null : "±" + F.pct(implied, 2)], ["Today against history", num(E.ratioToday) !== null ? "×" + E.ratioToday.toFixed(2) + " of the median realized move" : null],
          ["Median ratio", num(E.medianRatio) !== null ? E.medianRatio.toFixed(2) : null], ["Beat share", F.pct(E.beat, 0) + (beatOf ? " (" + beatOf + " reports)" : "")], ["Median move", F.pct(E.medianAbsMove, 1)], ["Median priced", F.pct(E.medianExpected, 1)],
          ["Day-one drift", num(E.drift) !== null ? F.pct(E.drift, 2, true) + " (" + (E.drift > 0 ? "moves kept going" : "moves faded") + ")" : null], ["Run-up", num(E.runup) !== null ? F.pct(E.runup, 2, true) : null],
          ["Long straddle 1d / 1w", num(E.ls1dHit) !== null ? F.pct(E.ls1dHit, 0) + " / " + F.pct(E.ls1wHit, 0) + " profitable" + (ls1dOf ? " (" + ls1dOf + " / " + (ls1wOf || DASH) + " reports)" : "") : null], ["Feed cross-check", num(E.vendorRatio) !== null ? E.vendorRatio.toFixed(2) : null]] : [],
        sections: [{ title: "Rules", lines: E && E.rules ? Object.values(E.rules) : [] }, { title: "Term", lines: [term && term.eventExpiry ? "The first expiry after the report is " + term.eventExpiry + "." : null] }],
      }) });
    if (X.off) sec.querySelector(".ui-mod-t").append(tag(day(X.off)));
    if (!E || !ev.length) box.append(mute(E ? ST("quiet", "No past report with a priced move to compare against.") : stE, "Earnings history", 170));
    else eventsChart(box, card, ev, cols);
  }

  const TAPE_COLS = {
    contracts: "24px minmax(0,1fr) var(--mw, minmax(40px,80px)) 52px 56px", oi: "24px minmax(0,1fr) var(--mw, minmax(40px,72px)) 48px 56px",
    prints: "minmax(0,1fr) var(--mw, minmax(40px,90px)) 64px", alerts: "24px minmax(0,1fr) var(--mw, minmax(40px,72px)) 56px 44px",
  };
  const TAPE_HEADS = { contracts: ["Contract", "Volume", "Net"], oi: ["Contract", "OI", "Change"], alerts: ["Contract", "Premium", "Ask side"], prints: ["Print", "Premium"] };
  function tapeHead(kind) {
    const [a, b, c] = TAPE_HEADS[kind];
    return h("div", { class: "ft-lh", style: { "--cols": TAPE_COLS[kind] } }, kind === "prints" ? null : h("span", { class: "ft-lh-b" }),
      h("span", { class: "ft-lh-m" }, a), h("span", { class: "ft-lh-x" }), h("span", { class: "ft-lh-v" }, b), c ? h("span", { class: "ft-lh-v" }, c) : null);
  }
  function tapeRows(kind, card) {
    const P = card.panels || {};
    const S = spotOf(card);
    const X = STATE.cardX || {};
    if (kind === "contracts") {
      const tc = P.topContracts;
      const R = (tc.rows || []).filter((r) => num(r.vol) !== null);
      const mx = Math.max(...R.map((r) => r.vol), 1);
      return R.map((r, i) => UI.listRow({ badge: r.cp, badgeTone: r.cp === "C" ? "up" : "down", badgeLabel: r.cp === "C" ? "Call" : "Put", primary: K(r.k),
        secondary: day(r.expiry) + (num(r.iv) !== null ? SEP + F.pct(r.iv, 0) : ""), meter: r.vol / mx, index: i, value: F.num(r.vol),
        signed: num(r.aggr) === null ? UI.dash(ST("withheld", "The feed did not report which side took this contract's volume, so its aggressor net is withheld rather than zeroed."), "Aggressor net") : F.num(r.aggr, true), signedValue: r.aggr, cols: TAPE_COLS.contracts }));
    }
    if (kind === "oi") {
      const oi = P.oiDeltas;
      const life = new Map((X.contracts && Array.isArray(X.contracts.rows) ? X.contracts.rows : []).map((r) => [r.id, r]));
      const R = (oi.rows || []).filter(Boolean);
      const mx = Math.max(...R.map((r) => Math.abs(num(r.diff) || 0)), 1);
      return R.map((r, i) => {
        const lf = life.get(r.oc);
        const row = UI.listRow({ badge: r.cp, badgeTone: r.cp === "C" ? "up" : "down", badgeLabel: r.cp === "C" ? "Call" : "Put", primary: K(r.k),
          secondary: day(r.exp) + (num(r.oiUpDays) !== null ? SEP + r.oiUpDays + "d ↑OI" : "") + (num(r.volGtOiDays) !== null ? SEP + r.volGtOiDays + "d V>OI" : ""),
          meter: Math.abs(num(r.diff) || 0) / mx, meterColor: num(r.diff) !== null && r.diff < 0 ? "--down-mark" : "--label-2", index: i,
          value: num(r.currOi) === null ? UI.dash(ST("unavailable", "The feed published no open interest for this contract."), "Open interest") : F.num(r.currOi),
          signed: num(r.diff) === null ? UI.dash(ST("unavailable", "The feed published no prior clearing day's open interest for this contract, so its change is not stated rather than stated as zero."), "Change") : F.num(r.diff, true), signedValue: num(r.diff), cols: TAPE_COLS.oi });
        row.title = "Open interest " + (num(r.currOi) === null ? DASH : F.int(r.currOi)) + ", change " + (num(r.diff) === null ? DASH : F.int(r.diff, true)) + (num(r.ratio) !== null ? ", growth " + F.pct(r.ratio, 0, true) : "");
        if (lf && Array.isArray(lf.oi)) {
          const sp = h("span", { class: "ft-life", "aria-hidden": "true" });
          const meterEl = row.querySelector(".ui-meter");
          if (meterEl) meterEl.replaceWith(sp); else row.append(sp);
          requestAnimationFrame(() => C.sparkline(sp, lf.oi, { color: r.cp === "C" ? "--up" : "--down", height: 22 }));
          row.title += "; built over " + (lf.buildSessions || 0) + " sessions from " + (lf.buildStart || DASH) + ", " + F.pct(lf.askShareBuild, 0) + " of the building volume on the ask side";
        }
        return row;
      });
    }
    if (kind === "prints") {
      const dp = P.darkpool;
      const R = (dp.rows || []).filter((r) => num(r.prem) !== null);
      const live = R.filter((r) => r.canceled !== true);
      const mx = Math.max(...live.map((r) => r.prem), 1);
      return live.concat(R.filter((r) => r.canceled === true)).map((r, i) => {
        const hhmm = F.time(r.at, false);
        const quote = num(r.bid) !== null && num(r.ask) !== null ? F.px(r.bid) + " / " + F.px(r.ask) : DASH;
        const row = UI.listRow({ primary: F.px(r.px), secondary: hhmm + (S ? SEP + F.pct(r.px / S - 1, 2, true) : ""),
          meter: r.canceled === true ? 0 : r.prem / mx, index: i, value: F.money(r.prem), cols: TAPE_COLS.prints });
        row.dataset.time = hhmm;
        row.dataset.quote = quote;
        row.title = "Quote at the print: " + quote;
        row.classList.add("ft-print");
        if (r.canceled === true) { row.dataset.canceled = "true"; row.querySelector(".ui-row-m").append(tag("canceled", { tone: "down" })); }
        return row;
      });
    }
    if (kind === "alerts") {
      const al = X.alerts;
      const R = (al.dots || []).slice().sort((a, b) => b.p - a.p);
      const mx = Math.max(...R.map((r) => r.p), 1);
      const t = (mm) => openTick(card.sessionDate, mm);
      return R.map((r, i) => UI.listRow({ badge: r.cp, badgeTone: r.cp === "C" ? "up" : "down", badgeLabel: r.cp === "C" ? "Call" : "Put", primary: K(r.k),
        secondary: day(r.e) + SEP + t(r.m) + " TRT" + (r.sw ? SEP + "sweep" : "") + (r.op ? SEP + "opening" : ""), meter: r.p / mx, index: i, value: F.money(r.p),
        signed: F.pct(r.a, 0), signedValue: num(r.a) === null ? null : r.a - 0.5, cols: TAPE_COLS.alerts }));
    }
    return [];
  }

  function shelvesChart(host, card, dl) {
    const prof = (dl.profile || []).filter((p) => num(p.px) !== null).sort((a, b) => b.px - a.px);
    const S = spotOf(card);
    return C.mount(host, (el, w, animate) => {
      const rowH = 13, top = 6, left = 58, right = 56;
      const H = top + prof.length * rowH + 10;
      const mx = Math.max(...prof.map((p) => (num(p.dark) || 0) + (num(p.lit) || 0)), 1);
      const x = C.lin(0, mx, left, w - right);
      const svg = C.svgRoot(el, w, H, animate, card.ticker + " dark-pool and lit volume by price, within two ATR of spot");
      const top3 = new Set((dl.shelves || []).map((s2) => s2.px));
      prof.forEach((p, i) => {
        const yy = top + i * rowH;
        const dk = num(p.dark) || 0, lt = num(p.lit) || 0;
        s("rect", { x: left, y: yy + 2, width: Math.max(1, x(dk) - left), height: rowH - 4, rx: 2, fill: cssVar(top3.has(p.px) ? "--s-purple" : "--label-3"), class: "growx", style: { "--i": String(i) } }, svg);
        if (lt > 0) s("rect", { x: x(dk) + 1, y: yy + 2, width: Math.max(1, x(dk + lt) - x(dk) - 1), height: rowH - 4, rx: 2, fill: cssVar("--fill-2"), class: "growx", style: { "--i": String(i) } }, svg);
        if (i % 2 === 0 || top3.has(p.px)) s("text", { x: left - 6, y: yy + rowH / 2 + 3.5, text: F.px(p.px), "text-anchor": "end", class: top3.has(p.px) ? "tx-1 tx-b" : null }, svg);
        if (top3.has(p.px)) s("text", { x: x(dk + lt) + 6, y: yy + rowH / 2 + 3.5, text: F.num(dk), class: "tx-1" }, svg);
      });
      if (S !== null && prof.length > 1 && S <= prof[0].px && S >= prof[prof.length - 1].px) {
        let j = 0;
        while (j < prof.length - 1 && prof[j + 1].px > S) j++;
        const f = (prof[j].px - S) / ((prof[j].px - (prof[j + 1] || prof[j]).px) || 1);
        const sy = top + (j + f) * rowH + rowH / 2;
        s("line", { x1: left - 2, x2: w - right, y1: sy, y2: sy, stroke: cssVar("--label-1"), "stroke-width": 1, "stroke-dasharray": "2 3" }, svg);
        s("text", { x: w - right + 6, y: sy + 4, text: "spot", class: "tx-3" }, svg);
      }
      C.scrub(el, svg, { xs: prof.map((_, i) => top + i * rowH + rowH / 2), top: 0, bottom: H, label: "Dark-pool shelves",
        onMove: (i) => ({ noLine: true, x: w / 2, top: 0, parts: [C.part(F.px(prof[i].px), "k"), C.part("dark", "k"), h("b", null, F.num(prof[i].dark)), C.part("lit " + F.num(prof[i].lit), "k"), C.part(F.pct(prof[i].share, 0) + " dark", "k")] }) });
    });
  }

  function buildTape(card) {
    const P = card.panels || {};
    const X = STATE.cardX || {};
    const tc = P.topContracts, oi = P.oiDeltas, dp = P.darkpool;
    const dl = okOf(X.dpLevels);
    const al = X.alerts && X.alerts.status === "ok" && Array.isArray(X.alerts.dots) && X.alerts.dots.length ? X.alerts : null;
    const list = (kind, label) => (host) => { host.classList.add("ft-tape"); host.append(tapeHead(kind), UI.list(tapeRows(kind, card), { visible: 8, label })); return {}; };
    const views = [
      { label: "Contracts", st: panelSt(card, "topContracts", "contract list"), name: "Top contracts", h: 200, draw: list("contracts", "Top contracts") },
      { label: "OI", st: panelSt(card, "oiDeltas", "open-interest list"), name: "Open-interest changes", h: 200, draw: list("oi", "Open-interest changes") },
      { label: "Alerts", st: al ? OK : xSt(X.alerts, "alerts"), never: offIndex(card, X.alerts), name: "Flow alerts", h: 200, draw: list("alerts", "Flow alerts") },
      { label: "Prints", st: panelSt(card, "darkpool", "dark-pool prints"), name: "Dark-pool prints", h: 200, draw: list("prints", "Dark-pool prints") },
      { label: "Shelves", st: dl ? OK : xSt(X.dpLevels, "dark-pool price levels"), never: offIndex(card, X.dpLevels), name: "Dark-pool shelves", draw: (host) => ({ handle: shelvesChart(host, card, dl), legend: [keyOf("--s-purple", "", "Top shelves"), keyOf("--label-3", "", "Dark"), keyOf("--fill-2", "", "Lit")] }) },
    ];
    const vw = viewer("Print view", views);
    const st = vwSt(vw);
    const basis = tc && tc.oiBasis ? tc.oiBasis : null;
    const basisLine = (() => {
      if (!basis) return null;
      const ex = num(basis.exceeded), seen = num(basis.seen);
      if (basis.verdict === "falsified" && ex !== null && ex > 0 && seen) return "On " + ex + " of " + seen + " lines that traded at least " + basis.minVolume + " contracts, volume exceeded open interest, so the feed's open interest and today's volume are NOT describing the same span: the open interest is the prior clearing day's.";
      if (basis.verdict === "inconclusive" && ex === 0 && seen) return "INCONCLUSIVE: none of the " + seen + " heavy lines traded more than its open interest, which is not evidence that the two counts describe the same span.";
      if (basis.verdict === "no-data") return "Quiet — the basis of open interest against volume could not be checked: no line traded " + basis.minVolume + " contracts.";
      return "Unavailable — the basis check published a " + String(basis.verdict || "verdict") + " verdict without a count that supports it, so no reading is drawn from it.";
    })();
    mod({ id: "m-tape", title: "Prints", span: [12, 7], st, seg: vw.seg, views: vw.views, index: 9, body: [vw.box, vw.leg],
      info: () => ({
        title: "Prints", state: st.state === "ok" ? null : st.state,
        sections: [{ title: "Contracts", lines: [leadOf(tc) || reasonOf(views[0].st), tc && tc.relation, basisLine, "ΔOI counts the change in open interest the feed reports against the prior clearing day; the spacing of the two counts is unstated, so it is whatever span the feed clears on."] },
          { title: "Open interest", lines: [leadOf(oi) || reasonOf(views[1].st), oi && oi.note, oi && num(oi.shed) ? oi.rows.length + " kept of " + oi.seen + " lines." : null, "Streaks count the sessions open interest rose (↑OI) and volume beat open interest (V>OI), as the feed counts them; a missing counter is a dash, never a zero."] },
          views[2].never ? null : { title: "Alerts", lines: [al ? "The session's " + al.n + " flow alerts on this name, largest premium first; the right column is the share of each alert's premium the feed attributes to the ask side." : reasonOf(views[2].st)] },
          { title: "Prints", lines: [leadOf(dp) || reasonOf(views[3].st), dp && dp.note, dp && num(dp.shed) ? dp.rows.filter((r) => r.canceled !== true).length + " kept of " + dp.seen + " prints" + (num(dp.unpriced) ? ", +" + dp.unpriced + " unpriced print" + (dp.unpriced === 1 ? "" : "s") : "") + "." : null, dp && num(dp.canceled) ? dp.canceled + " canceled print" + (dp.canceled === 1 ? " is" : "s are") + " left out of the ranking and of the dollars; the largest are listed last, marked canceled." : null, "Each print shows its time, price, distance from the close and the quote at execution; a print missing either side of the quote shows a dash, never half a spread."] },
          views[4].never ? null : { title: "Shelves", lines: [dl ? "Dark and lit volume by price within " + dl.bandAtr + " ATR of spot; " + F.pct(dl.darkShare, 0) + " of the in-band volume printed dark. The purple rows are the three largest dark shelves." : reasonOf(views[4].st)] }],
      }) });
    vw.start();
  }

  function qualityOf(card) {
    const q = card.quality;
    if (!q) {
      if ((num(card.v) === null ? 1 : card.v) < 2) return { facts: [], lines: ["This card was built before the volatility and quality readings became gauges, so those two are shown as unavailable rather than redrawn under a meaning they did not have."] };
      return { facts: [], lines: ["The two quality readings behind the quality gauge, the out-of-the-money share of directional flow and the vega tilt, are not published on this card; they are shown as unmeasured, never as the best value a missing reading would otherwise earn."] };
    }
    const otm = num(q.otmShare), tilt = num(q.vegaTilt);
    return {
      facts: [["OTM share of directional flow", otm === null ? DASH : Math.round(otm * 100) + "%"], ["Vega flow per unit delta", tilt === null ? DASH : tilt.toFixed(2).replace("-", MINUS)]],
      lines: [otm === null && tilt === null ? "Neither quality reading is measurable: there was no directional delta flow to divide by, which is no directional view, never an infinite reading, so both are withheld rather than floored at their best value." : null,
        otm !== null ? Math.round(otm * 100) + "% of the directional delta flow traded out of the money. A high share is lottery tickets: cheap, convex and often written with no view; a low one is near-money exposure that had to be paid for." : null,
        tilt !== null ? "Each unit of gross delta flow came with " + tilt.toFixed(2).replace("-", MINUS) + " of gross vega flow. A high tilt is flow trading VOLATILITY rather than direction, the cleanest reason on the card to suppress a directional read." : null,
        "Both enter the score only through the quality gauge, ranked against the board rather than against a fixed cut."],
    };
  }

  function buildSignal(card) {
    const score = num(card.score);
    if (score === null && num(card.conviction) === null && FAMS.every(([k]) => famOf(card, k) === null)) {
      if (isIndex(card)) return;
      const st = ST("unavailable", "No score, agreement or family reading was published on this card.");
      mod({ id: "m-signal", title: "Signal", span: [12, 4], index: 10, st, body: [mute(st, "Signal", 200)], info: () => ({ title: "Signal", state: st.state, lead: st.reason }) });
      return;
    }
    const chg = changeFrom((card.panels || {}).scoreOverlay);
    const said = changeLines(chg);
    const math = convMath(card);
    const top = h("div", { class: "ft-sig" },
      C.gauge({ value: score, min: -100, max: 100, diverging: true, arc: 180, size: 132, stroke: 8, label: score === null ? "No score on this card" : "Score " + F.signed(score) + " of plus or minus 100" }),
      h("div", { class: "ft-sig-m" },
        metric("Agreement", num(card.conviction) === null ? DASH : String(card.conviction), { unit: num(card.conviction) === null ? null : "/100", state: num(card.conviction) === null ? ST("unavailable", "No agreement on this card.") : null }),
        chg.status === "ok" && chg.d1
          ? metric("Change", F.signed(chg.d1.v), { tone: tone(chg.d1.v), sub: SESSIONS(chg.d1.gap) + (chg.stale ? SEP + chg.stale + " old" : ""), id: "ftD1" })
          : metric("Change", DASH, { state: chg.status === "ok" ? ST("quiet", "Only one session in this window carries a score for this name, so there is no move to state — which is not a move of zero.") : ST(chg.status === "quiet" ? "quiet" : "unavailable", cap(chg.reason)), id: "ftD1" })));
    const ev = chg.status !== "ok" ? null : chg.cross ? { cleared: ["Cleared", "up"], faded: ["Faded", "down"], flipped: ["Flipped", chg.d1 && chg.d1.v > 0 ? "up" : chg.d1 && chg.d1.v < 0 ? "down" : null] }[chg.cross]
      : chg.crossKnown ? ["No crossing", null] : null;
    const evTag = h("div", { class: "ft-sig-ev", id: "ftCross", "data-cross": chg.status === "ok" ? chg.cross || (chg.crossKnown ? "none" : "unknown") : chg.status },
      ev ? tag(ev[0], { tone: ev[1] || undefined, glyph: ev[1] === "up" ? "up" : ev[1] === "down" ? "down" : null }) : UI.dash(ST(chg.status === "ok" ? (chg.band === null ? "unavailable" : "quiet") : chg.status === "quiet" ? "quiet" : "unavailable", said.lines[0] || said.lead), "Dead band"),
      chg.status === "ok" && chg.band !== null ? h("span", { class: "ft-sig-band" }, "band ±" + chg.band) : null);
    const box = h("div", { class: "ft-fams", role: "list" });
    FAMS.forEach(([k, lab, signed], i) => {
      const val = famOf(card, k);
      const row = h("div", { class: "ft-fam", role: "listitem", "data-fam": k }, h("span", { class: "ft-fam-l" }, lab));
      const tr = h("div", { class: "ft-fam-t" + (signed ? "" : " is-meter") });
      if (val !== null) {
        const pct = clamp(Math.abs(val), 0, 100) / 100;
        tr.append(signed ? h("span", { class: "ft-fam-f", style: { "--c": val > 0 ? "var(--up-mark)" : val < 0 ? "var(--down-mark)" : "var(--label-3)", left: val < 0 ? 50 - pct * 50 + "%" : "50%", width: pct * 50 + "%", "transform-origin": val < 0 ? "right" : "left", "--i": String(i) } })
          : h("span", { class: "ft-fam-f", style: { "--c": "var(--label-2)", left: "0", width: pct * 100 + "%", "--i": String(i) } }));
      }
      row.append(tr, val === null ? h("span", { class: "ft-fam-v", "data-tone": "silent" }, UI.dash(legacyFam(card, k) ? ST("withheld", T("legacy-vo")) : ST("quiet", "No " + lab.toLowerCase() + " reading entered this session's score."), lab))
        : h("span", { class: "ft-fam-v", "data-tone": signed ? tone(val) : null }, F.num(val, signed)));
      box.append(row);
    });
    mod({ id: "m-signal", title: "Signal", span: [12, 4], index: 10, st: score === null ? ST("unavailable", "No score was published on this card.") : null,
      body: [h("div", { class: "ft-sig-w" }, h("div", { class: "ft-sig-a" }, top, evTag), box)],
      info: () => ({ title: "Signal", lead: score === null ? null : "Score " + F.signed(score) + " with agreement " + card.conviction + ".",
        facts: famFacts(card).concat(convFacts(card)).concat(qualityOf(card).facts),
        sections: [{ title: "What changed", lines: [said.lead].concat(said.lines) }, { title: "Agreement", lines: [math] }, { title: "Quality", lines: qualityOf(card).lines }, { title: "Score history", lines: [leadOf((card.panels || {}).scoreOverlay)] }],
        notes: ["Flow, positioning and path are signed, from the centre.", "Volatility and quality are unsigned, from the left.", "Flow and path enter the score; quality scales it; volatility does not.", "A family with no reading shows its glyph, not a zero."] }) });
  }

  function feedSection(f, cov) {
    if (!f) return null;
    const title = cap(String(f.label || "market-wide list").replace(/^the /, ""));
    const cut = f.kind === "money" ? (f.orderedBy && /premium|dollar/.test(f.orderedBy) ? "The list is ranked by dollar size." : f.cutAt ? "The feed answered newest first; the list reaches back to " + F.time(f.cutAt) + "." : null)
      : num(f.cut) !== null ? "The last place in the list held " + F.int(f.cut, true) + " " + f.unit + "." : null;
    const reach = cov ? "The join reached " + cov.in + " of " + cov.of + " names carrying a card." : null;
    const voided = num(f.canceled) ? f.canceled + " canceled print" + (f.canceled === 1 ? " is" : "s are") + " left out of the list." : null;
    if (f.status !== "ok") return { title, lines: [(f.status === "quiet" ? "Not in this list — " : "Unavailable — ") + cap(f.reason || "not read"), f.status === "quiet" ? cut : null, f.status === "quiet" ? reach : null, f.status === "quiet" ? voided : null] };
    const val = f.kind === "money" ? F.money(f.value) : F.int(f.value, true) + " " + (Math.abs(f.value) === 1 ? f.unitOne || f.unit : f.unit);
    return { title, lines: ["Ranks " + f.rank + " of " + f.population + " (" + val + ").", f.sameSession ? "Dated the same session this card describes." : "Dated " + f.asOf + " — NOT the session this card describes.", cut, reach, voided] };
  }

  function buildContext(card) {
    const P = card.panels || {};
    const ctx = okOf(P.context) || {};
    const Cn = candlesOf(card);
    const S = spotOf(card);
    const yr = Cn.slice(-252);
    const body = [];
    if (yr.length) {
      const lo = Math.min(...yr.map((r) => numOr(r.l, r.c))), hi = Math.max(...yr.map((r) => numOr(r.h, r.c)));
      const pos = num(ctx.week52Pos) !== null ? ctx.week52Pos : hi > lo && S !== null ? (S - lo) / (hi - lo) : null;
      body.push(h("div", { class: "ft-range" },
        h("div", { class: "ui-metric-l" }, "52-week range"),
        h("div", { class: "ft-range-t", role: "img", "aria-label": pos === null ? "No position in the 52-week range" : "At " + Math.round(pos * 100) + "% of its 52-week range" }, pos === null ? null : h("span", { class: "ft-range-d", style: { left: clamp(pos, 0, 1) * 100 + "%" } })),
        h("div", { class: "ft-range-e" }, h("span", null, F.px(lo)), h("b", null, F.pct(pos, 0)), h("span", null, F.px(hi)))));
    }
    body.push(h("div", { class: "ft-rets" }, [["1W", ctx.r5], ["1M", ctx.r21], ["2M", ctx.r42]].map(([l, v]) => h("div", { class: "ft-ret" }, h("span", null, l), num(v) === null ? UI.dash(ST("unavailable", "No return over this window on the card."), l) : h("b", { "data-tone": tone(v) }, F.pct(v, 1, true))))));
    const cg = P.congress;
    const cgSt = panelSt(card, "congress", "congress disclosures");
    const mr = P.marketRank;
    const mrSt = panelSt(card, "marketRank", "market-wide standing");
    const feeds = mr && mr.status === "ok" ? mr.feeds || {} : {};
    const rankTxt = (f, l) => (f && f.status === "ok" && num(f.rank) !== null ? l + " " + f.rank + "/" + f.population : null);
    const lists = [rankTxt(feeds.oiChange, "OI"), rankTxt(feeds.darkpool, "DP")].filter(Boolean);
    body.push(h("div", { class: "ft-rows" },
      isIndex(card) && !(cg && cg.status === "ok") ? null : h("div", { class: "ft-crow" }, glyph("hall"), h("span", { class: "ft-crow-l" }, "Congress"),
        cg && cg.status === "ok" ? [num(cg.buys) ? h("b", { "data-tone": "up" }, cg.buys + " buy" + (cg.buys === 1 ? "" : "s")) : null, num(cg.sells) ? h("b", { "data-tone": "down" }, cg.sells + " sell" + (cg.sells === 1 ? "" : "s")) : null] : UI.stateButton(cgSt, "Congress")),
      h("div", { class: "ft-crow" }, glyph("list"), h("span", { class: "ft-crow-l" }, "Market lists"),
        lists.length ? h("b", null, lists.join(SEP)) : UI.stateButton(mrSt.state === "ok" ? ST("quiet", feeds.oiChange && feeds.oiChange.reason ? cap(feeds.oiChange.reason) : "In no market-wide list this run.") : mrSt, "Market lists")),
      isIndex(card) && !card.sector ? null : h("div", { class: "ft-crow" }, glyph("stack"), h("span", { class: "ft-crow-l" }, "Sector"), h("b", null, card.sector || DASH))));
    const sec = mod({ id: "m-context", title: "Context", span: isIndex(card) ? [12, 5] : [6, 6], index: 11, st: panelSt(card, "context", "price context"), body,
      info: () => ({ title: "Context", asOf: ctx.asOf || null, lead: leadOf(P.context),
        facts: (cg && cg.status === "ok" ? (cg.trades || []).map((t) => [t.member + SEP + day(t.txnDate), t.side + " " + (t.amountRange || "") + (t.chamber ? " (" + t.chamber + ")" : "")]) : []),
        sections: [{ title: "Congress", lines: [leadOf(cg) || reasonOf(cgSt), cg && num(cg.medianLagDays) !== null ? "Median disclosure lag " + cg.medianLagDays + " days." : null] },
          { title: "Market lists", lines: [leadOf(mr) || reasonOf(mrSt)].concat(mr && mr.notes ? Object.values(mr.notes).filter((x) => typeof x === "string") : []) },
          feedSection(feeds.oiChange, mr && mr.coverage && mr.coverage.oiChange), feedSection(feeds.darkpool, mr && mr.coverage && mr.coverage.darkpool),
          { title: "Window", lines: [num(ctx.dropped) === null || num(ctx.sessions) === null ? null : ctx.dropped === 0 ? "The price window is " + ctx.sessions + " consecutive closes, none dropped." : ctx.dropped + " session(s) dropped from the price window of " + ctx.sessions + "; points are joined in ORDER, not on a time axis."].concat(breaksOf(ctx)) }] }) });
    sec.classList.toggle("ft-snug", isIndex(card));
  }

  const MOVELAB = { host: null };

  function buildMoveLab(card) {
    if (isIndex(card) || !UI.defer || !$("ftMoveLab")) return;
    const host = MOVELAB.host || (MOVELAB.host = h("div", { class: "ft-ml is-slot" }, mute(ST("quiet", "The move lab loads when this module comes into view."), "Move lab", 140)));
    const raw = { card, cardX: STATE.cardX, spot: spotOf(card), closes: candlesOf(card).map((r) => [r.d, r.c]) };
    mod({ id: "m-movelab", title: "Move lab", span: [12, 12], st: OK, body: [host], index: 3 });
    UI.defer("movelab", { when: "visible", el: host, label: "The move lab" }).then(() => window.FlowsUI.moveLab && window.FlowsUI.moveLab.mount(host, raw));
  }

  const PRIVATE = { host: null };

  function buildPrivate(card) {
    if (isIndex(card) || !UI.defer || !$("ftPrivate")) return;
    if (UI.luxName && !(STATE.cardX && STATE.cardX.pm && STATE.cardX.pm.match)) return;
    const host = PRIVATE.host || (PRIVATE.host = h("div", { class: "is-slot" }, mute(ST("quiet", "The private-markets lens loads when this module comes into view."), "Private markets", 140)));
    const raw = { pm: STATE.cardX && STATE.cardX.pm ? STATE.cardX.pm : null, sector: typeof card.sector === "string" && card.sector ? card.sector : null };
    mod({ id: "m-private", title: "Private markets", span: [12, 12], st: OK, body: [host], index: 5 });
    UI.defer("private", { when: "visible", el: host, label: "The private-markets lens" }).then(() => { const f = window.FlowsUI.privateLens; if (f) f.mount(host, raw); });
  }

  const NETWORK = { host: null };

  function buildNetwork(card) {
    if (!UI.defer || !$("ftNetwork")) return;
    const X = STATE.cardX;
    if (UI.luxName && X && !X.loading && X.status !== "pending" && !(X.alerts && X.alerts.status === "ok" && Array.isArray(X.alerts.dots) && X.alerts.dots.length)) return;
    const host = NETWORK.host || (NETWORK.host = h("div", { class: "is-slot" }, mute(ST("quiet", "The flow network loads when this module comes into view."), "Flow network", 140)));
    const raw = { card, cardX: STATE.cardX, spot: spotOf(card) };
    mod({ id: "m-network", title: "Flow network", span: [12, 12], st: OK, body: [host], index: 4 });
    UI.defer("network", { when: "visible", el: host, label: "The flow network" }).then(() => { const f = window.FlowsUI.flowNet; if (f) f.ready.then(() => f.mount(host, raw)); });
  }

  const FIN = { host: null };

  function buildFinancials(card) {
    if (isIndex(card) || !UI.defer || !$("ftFin")) return;
    const host = FIN.host || (FIN.host = h("div", { class: "is-slot" }, mute(ST("quiet", "The financials load when this module comes into view."), "Financials", 140)));
    const raw = { ticker: card.ticker, cardX: STATE.cardX, spot: spotOf(card) };
    mod({ id: "m-fin", title: "Financials", span: [12, 12], st: OK, body: [host], index: 6,
      info: () => { const f = window.FlowsUI.financials; return f ? f.info(raw) : { title: "Financials", lead: "The financials load when this module comes into view." }; } });
    UI.defer("fin", { when: "visible", el: host, label: "The financials module" }).then(() => { const f = window.FlowsUI.financials; if (f) f.mount(host, raw); });
  }

  const VOLMAP = { host: null };

  function buildVolMap(card) {
    const engine = card.engine;
    if (!UI.defer || !$("ftVolMap") || !engine || !Array.isArray(engine.expiries) || !engine.expiries.length) return;
    const host = VOLMAP.host || (VOLMAP.host = h("div", { class: "is-slot" }, mute(ST("quiet", "The volatility map loads when this module comes into view."), "Volatility map", 140)));
    const lv = levelsOf(card), at = (k) => (lv[k] ? lv[k].px : null);
    const drawn = UI.luxName ? { ...card, engine: { ...engine, levels: { ...engine.levels, callWall: at("call_wall"), putWall: at("put_wall"), flip: at("gamma_flip"), maxPain: at("max_pain") } } } : card;
    const raw = { card: drawn, cardX: STATE.cardX && !STATE.cardX.off && typeof STATE.cardX.sessionDate === "string" ? STATE.cardX : null, expiry: () => (GLANCE.mount && typeof GLANCE.mount.expiry === "function" ? GLANCE.mount.expiry() : GLANCE.expiry) };
    mod({ id: "m-volmap", title: "Volatility map", span: [12, 12], st: OK, body: [host], index: 4, infoLabel: "the volatility map",
      info: () => { const f = window.FlowsUI.volMap; return f && f.info ? f.info() : { lead: "The volatility map loads when this module comes into view." }; } });
    UI.defer("volmap", { when: "visible", el: host, label: "The volatility map" }).then(() => { const f = window.FlowsUI.volMap; if (f) f.mount(host, raw); });
  }

  const VERDICT_HOME = { parent: verdictEl.parentNode, before: verdictEl.nextSibling };

  function parkVerdict() {
    if (verdictEl.parentNode !== VERDICT_HOME.parent && VERDICT_HOME.parent) VERDICT_HOME.parent.insertBefore(verdictEl, VERDICT_HOME.before);
  }

  function homeVerdict() {
    if (verdictEl.parentNode === VERDICT_HOME.parent) verdictEl.hidden = !!STATE.glance && !STATE.all;
  }

  function buildIdeas() {
    if (!STATE.glance) return;
    if (!verdictEl.querySelector(".ft-ideas")) { homeVerdict(); return; }
    verdictEl.hidden = false;
    mod({ id: "m-ideas", title: "Ideas", span: [12, 12], st: OK, body: [verdictEl], index: 0 });
  }

  function seatVerdict() {
    if (!STATE.glance || verdictEl.parentNode !== VERDICT_HOME.parent) return;
    if (!GLANCE.ready || !verdictEl.querySelector(".ft-ideas")) { homeVerdict(); return; }
    buildIdeas();
    const m = $("m-ideas");
    if (m && m.parentNode === gridEl && gridEl.firstElementChild !== m) gridEl.prepend(m);
    paintDock();
  }

  function renderModules(card) {
    showGrid();
    parkVerdict();
    for (const node of [...gridEl.children]) node.remove();
    const builders = [buildIdeas, buildWorlds, buildSignal, buildGamma, buildHedging, buildVol, buildFlow, buildTape, buildEvents, buildPositioning, buildContext, buildMoveLab, buildVolMap, buildNetwork, buildPrivate, buildFinancials];
    for (const b of builders) {
      try { b(card); } catch (e) { console.error("flows-ticker: " + b.name + " failed", e); }
    }
    for (const [x, ids] of [[STATE.cardX, ["gamma","hedge","vol","flow","pos","tape"]], [STATE.hist, ["gamma","flow"]]]) if (x.off && x.status !== "absent")
      for (const id of ids) { const t = document.querySelector("#m-" + id + " .ui-mod-t"); if (t && !t.textContent.includes(day(x.off))) t.append(tag(day(x.off))); }
    if (STATE.all && STATE.glance) for (const id of DRESSED) dress(id);
  }

  function paintAll() {
    const card = STATE.card;
    GLANCE.ready = false;
    closeSheet(true);
    setGlance(true);
    renderHero(card);
    renderVerdict(card, STATE.neuron);
    renderModules(card);
    renderGlance(card);
    paintFreshness(card);
    STATE.first = false;
  }

  const PANEL_MOD = {
    gamma: "m-gamma", surface: "m-gamma", levels: "m-gamma", calendar: "m-gamma", displacement: "m-gamma", variation: "m-hedge", vanna: "m-hedge", charm: "m-hedge", deltaExposure: "m-hedge",
    ivSurface: "m-vol", skewTerm: "m-vol", volContext: "m-vol", pricedMove: "m-vol", aggressor: "m-flow", path: "m-flow", premiumTrack: "m-flow",
    topContracts: "m-tape", oiDeltas: "m-tape", darkpool: "m-tape", congress: "m-context", marketRank: "m-context", context: "m-context", __score: "m-signal", __sessions: "m-signal", __stats: "ftHero",
    convexity: "m-gamma", volatility: "m-vol", tape: "m-flow", signal: "m-signal",
  };

  const LITE = [["Volatility", [["iv30", "IV 30d", "p"], ["ivp", "IV pct", "i"], ["ivRank", "IV rank", "i"], ["rv20", "RV 21d", "p"], ["vrp", "VRP", "v"], ["ts", "Term", "s"], ["im", "Move", "m"], ["dIv1w", "IV 1w", "v"]]],
    ["Dealers", [["gexAdv", "γ$ per 1% / ADV", "s", "Dealer gamma per 1% move (the feed's dollars, dealers long calls and short puts) as a share of 30-day average dollar volume, which is average share volume times the last close. Read it as the fraction of a normal day's dollar volume that dealers would trade to re-hedge a 1% move. Positive is long gamma, negative short."], ["gOi", "γ $ per 1%", "$", "Dealer gamma in dollars of delta change for a 1% move: gamma times open interest times 100 shares times spot squared times 0.01, dealers long calls and short puts."], ["gexRatio", "γ ratio (feed)", "x", "The feed's gamma ratio. The feed documents no unit for it, so compare it across names and do not read it as an amount."], ["dDelta", "Flow Δ / ADV", "t", "The feed's cumulative directional delta of the day's option flow over 30-day average share volume. The feed documents no unit for the delta, so compare it across names and do not read it as shares."]]],
    ["Flow", [["net", "Net premium", "$"], ["lean", "Lean", "s"], ["pcr", "P/C", "x"]]],
    ["Trend", [["rsi", "RSI", "i"], ["adx", "ADX", "i"], ["bb", "Band", "p"], ["atr", "ATR", "p"], ["sma50", "vs 50d", "s"], ["rvol", "RVOL", "x"], ["si", "Short float", "p"]]]];
  const liteV = (v, f) => (f === "p" ? F.pct(v, 1) : f === "s" ? F.pct(v, 1, true) : f === "t" ? F.pct(v, 2, true) : f === "v" ? volPts(v) + " pts" : f === "m" ? "±" + F.pct(v, 1) : f === "x" ? "×" + v.toFixed(2) : f === "$" ? moneyPx(v) : String(Math.round(v)));
  const LAB = Object.fromEntries(LITE.flatMap(([, l]) => l));
  const RANKS = ["iv30", "vrp", "ts", "gexAdv", "si"];

  function liteChips(card) {
    const u = card.u || {};
    const ik = num(u.ivp) === null ? "ivRank" : "ivp", il = ik === "ivp" ? "IV pct" : "IV rank", iv = num(u[ik]), g = num(numOr(u.gexAdv, u.gOi)), ed = num(u.ed), gate = card.gate && isoOk(card.gate.earnings) ? card.gate : null;
    const why = (t, lead) => () => ({ title: t, lead }), gs = g < 0 ? "short" : g > 0 ? "long" : null;
    return [
      UI.gaugeChip({ ring: iv === null ? null : iv / 100, color: "--s-blue", value: iv === null ? chipDash("unavailable") : String(Math.round(iv)), label: il, info: why(il, ik === "ivp" ? "Share of the past year's sessions with implied volatility below today's. The feed does not document which tenor it reads." : "Where implied volatility sits between its one-year low and high. The feed does not document which tenor it ranks.") }),
      UI.gaugeChip({ icon: "vega", color: "--s-blue", value: num(u.iv30) === null ? chipDash("unavailable") : F.pct(u.iv30, 0), label: "IV 30d", info: why("IV 30d", "Thirty-day implied volatility.") }),
      g === null && card.depth === "quote" ? null : UI.gaugeChip({ icon: "gamma", color: gs === "short" ? "--g-short-ink" : "--g-long-ink", value: g === null ? chipDash("unavailable") : gs ? (gs === "short" ? MINUS : "+") + "γ" : "Zero", label: "Dealer γ", tone: gs,
        info: why("Dealer gamma", g === null ? "No dealer-gamma reading." : "The sign of the feed's dealer gamma for " + card.ticker + ".") }),
      gate || ed !== null ? UI.gaugeChip({ icon: "cal", color: "--lvl-flip", value: gate ? day(gate.earnings) : ed + "d", label: "Earnings",
        info: why("Earnings", gate ? card.ticker + " reports " + gate.earnings + ", inside the earnings gate." : ed + " sessions to the next report.") }) : null,
      card.rank ? UI.gaugeChip({ icon: "levels", color: "--accent-soft", value: "#" + card.rank, label: "Size", info: why("Size", card.ticker + " is number " + card.rank + " by market cap of the " + (card.n || "") + " names screened.") }) : null,
    ].filter(Boolean);
  }

  function liteRanks(card) {
    const P = card.pct || {}, rows = RANKS.filter((k) => num(P[k]) !== null).map((k) => [k, LAB[k]]);
    const host = $("ftHc");
    host.replaceChildren();
    host.classList.add("is-ranks");
    heroEl.classList.toggle("is-silent", !rows.length);
    if (!rows.length) return;
    host.append(h("div", { class: "ft-hc-h" }, h("b", null, "Rank in the screen"), h("span", { class: "ft-sp" }),
      info("the ranks", () => ({ title: "Rank in the screen", lead: "Where " + card.ticker + " sits among the " + (card.n || "") + " names the nightly run screened; 100 is the highest reading.", facts: rows.map(([k, l]) => [l, P[k] + " of 100"]) }))),
    h("div", { class: "ft-hc-chart ft-ranks" }, rows.map(([k, l]) => h("div", { class: "ft-meter" }, h("span", null, l),
      h("span", { class: "ui-meter" }, h("i", { style: { "--w": clamp(P[k], 0, 100) + "%", "--c": cssVar("--s-blue") } })), h("b", null, String(P[k]))))));
  }

  function buildScreen(card) {
    const u = card.u || {};
    const groups = LITE.map(([g, l]) => [g, l.filter(([k]) => num(u[k]) !== null)]).filter(([, l]) => l.length);
    if (!groups.length) return;
    mod({ id: "m-screen", title: "Screen", span: [12, 12], index: 2,
      body: groups.map(([g, l]) => h("div", { class: "ft-scr" }, h("h3", null, g), mets(l.map(([k, lab, f, long]) => metric(lab, liteV(u[k], f), { tone: /[svt$]/.test(f) ? tone(u[k]) : null, info: long ? UI.infoButton(lab, () => ({ title: lab, lead: long }), { small: true }) : null })), { min: 96 }))),
      info: () => ({ title: "Screen", asOf: card.sessionDate, lead: card.depth === "quote" ? "One read of the feed's screener row for " + card.ticker + ", taken at " + F.time(card.generatedAt) + "." : "The nightly screen's row for " + card.ticker + ". No card was built for it this session, so this is its whole dossier.",
        facts: [["No card because", card.why === "gated" ? "the earnings gate" : "outside tonight's coverage"]] }) });
  }

  function buildLiteFlow(card) {
    const L = pathLegs(card);
    if (!L || !L.d.some((v) => num(v) !== null)) return;
    const view = h("div", { class: "ft-view" }), leg = h("div", { class: "ft-leg-row" });
    const p = L.p[L.p.length - 1], d = L.d[L.d.length - 1], tp = tapePrem();
    mod({ id: "m-flow", title: "Flow", span: [12, 6], index: 7, body: [mets([metric("Net premium", moneyPx(p), { tone: tone(p), sub: tapeSub("live", tp) }), metric("Net delta", F.num(d, true), { tone: tone(d), sub: tapeSub("live prints", tp) })], { min: 96 }), h("div", { class: "ft-cbox" }, view), leg],
      info: () => ({ title: "Flow", lead: "Session prints for " + card.ticker + ".", sections: [{ title: "Session", lines: pathNotes(card, L) }] }) });
    const r = pathChart(view, card, L);
    if (r.legend) leg.append(legend(r.legend));
  }

  const walled = () => Boolean(UI.luxName && document.querySelector('i[data-defer="wall"]'));

  async function showWall(o) {
    setGlance(false);
    gridEl.hidden = true;
    heroEl.hidden = true;
    pickerEl.hidden = false;
    pickerEl.replaceChildren(h("header", { class: "lw-h" }, h("div", { class: "lw-t", id: "ftPickerT", role: "heading", "aria-level": "1" }, o.title), h("p", { class: "lw-say" }, o.why || "Loading the names.")));
    try {
      await UI.defer("wall", { when: "now", el: pickerEl, label: "The names" });
      return await window.FlowsUI.luxWall.wall(pickerEl, o);
    } catch (e) { console.error("flows-ticker: the names failed", e); return false; }
  }

  function liteChart(card) {
    const host = $("ftGlanceChart"), ctl = $("ftGBarsCtl"), main = $("ftGMain");
    if (!$("ftBars") || !ctl) { host.closest(".ft-gchart").hidden = true; return; }
    if (BARS.host && BARS.host.isConnected) return;
    const box = BARS.host = h("div", { class: "lw-cdl" }, mute(ST("pending", "Loading the price chart."), "Price chart", 140));
    main.dataset.view = "bars";
    ctl.hidden = false;
    $("ftGChartT").textContent = "Price";
    host.removeAttribute("role");
    host.replaceChildren(box);
    const worn = sheet("bars");
    UI.defer("bars", { when: "now", el: box, label: "The price chart" }).then(() => worn).then(() => {
      if (BARS.host !== box || !box.isConnected) return;
      try { BARS.api = window.FlowsUI.bars.mount(box, { ticker: card.ticker, held: null, bar: ctl, levels: [], top: 26, onNone: (el) => UI.defer("wall", { when: "now", el, label: "The names" }).then(() => window.FlowsUI.luxWall.among(el, card.ticker)) }); }
      catch (e) { console.error("flows-ticker: chart mount failed", e); box.replaceChildren(mute(ST("unavailable", "The price chart could not be opened."), "Price chart", 140)); }
    });
  }

  function paintLiteGlance(card) {
    closeSheet(true);
    setGlance(true);
    frameEl.dataset.lite = "1";
    heroEl.hidden = false;
    heroEl.classList.remove("is-loading", "is-silent");
    $("ftHeroT").textContent = card.ticker;
    $("ftHeroSub").replaceChildren(...[heroName(card), kindTag(card)].filter(Boolean));
    heroIdentity(card, $("ftHeroSub"));
    $("ftHeroFlags").replaceChildren(...(behind(card) ? [staleChip(card, staleState(card)[0])] : []),
      info("this name", () => ({ title: card.ticker + (card.nm ? SEP + card.nm : ""), asOf: "Session " + card.sessionDate, lead: card.depth === "quote" ? "One read of the feed\u2019s screener row for this name." : "No option chain was read for this name this session.",
        facts: [["Sector", card.sector], ["Type", card.type], ["Size", card.rank ? "#" + card.rank + " of " + card.n : null], ["No card because", card.why === "gated" ? "the earnings gate" : card.why === "pending" ? "it publishes with tonight\u2019s run" : "outside this session\u2019s coverage"]] })));
    paintPrice(card, true);
    parkVerdict();
    gridEl.hidden = true;
    if (dockEl) dockEl.hidden = true;
    if (STATE.neuron && !STATE.neuron.loading) renderVerdict(card, STATE.neuron);
    paintFreshness(card);
    liteChart(card);
    paintSeat(card);
    STATE.first = false;
  }

  function paintSeat(card) {
    if (!walled()) return;
    UI.defer("wall", { when: "now", el: $("ftGlanceCards"), label: "The screen\u2019s row" }).then(() => {
      if (STATE.card === card) return window.FlowsUI.luxWall.lite(card, { strip: $("ftChips"), cards: $("ftGlanceCards") });
    }).catch((e) => console.error("flows-ticker: the screen's row failed", e));
  }

  function paintLite(card) {
    if (walled()) { paintLiteGlance(card); return; }
    closeSheet(true);
    setGlance(false);
    heroEl.hidden = false;
    heroEl.classList.remove("is-loading");
    $("ftHeroT").textContent = card.ticker;
    $("ftHeroSub").replaceChildren(...[heroName(card), kindTag(card)].filter(Boolean));
    heroIdentity(card, $("ftHeroSub"));
    $("ftHeroFlags").replaceChildren(...(behind(card) ? [staleChip(card, staleState(card)[0])] : []), tag(card.depth === "quote" ? "Quote" : "Screen", { glyph: card.depth === "quote" ? "search" : "list" }),
      info("this name", () => ({ title: card.ticker + (card.nm ? SEP + card.nm : ""), asOf: "Session " + card.sessionDate,
        facts: [["Sector", card.sector], ["Type", card.type], ["Size", card.rank ? "#" + card.rank + " of " + card.n : null]] })));
    paintPrice(card, true);
    $("ftChips").replaceChildren(UI.chips(liteChips(card), "Signal"));
    liteRanks(card);
    gridEl.hidden = false;
    parkVerdict();
    gridEl.replaceChildren();
    buildScreen(card);
    if (STATE.cardX && STATE.cardX.earnings) buildEvents(card);
    if (STATE.tape) buildLiteFlow(card);
    if (STATE.neuron && STATE.neuron.tier) renderVerdict(card, STATE.neuron);
    paintFreshness(card);
    if ($("ftResponse") && linkedResponse()) {
      const panel = $("ftGResponse");
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-labelledby", "ftGChartT");
      setView("response");
    }
    STATE.first = false;
  }

  async function getJSON(url, on) {
    const r = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
    if (r.status === 401) { location.replace("/flows/"); return null; }
    if (r.status === 503) { const b = await r.json().catch(() => null); if (b && b.status) return b; }
    if (!r.ok) throw new Error("HTTP " + r.status);
    if (on) on(r);
    return r.json();
  }
  const soft = (p) => p.then((v) => v, () => null);
  const api = (p, t) => "/api/flows/" + p + "?t=" + encodeURIComponent(t);

  function readTicker() {
    let raw = null;
    try { raw = new URL(location.href).searchParams.get("t"); } catch { raw = null; }
    const t = String(raw || "").trim().toUpperCase();
    return TICKER_RE.test(t) && !UI.fixture.refuses(t) ? t : null;
  }

  function boardRows(long, short) {
    const out = [];
    for (const [payload, side] of [[long, "long"], [short, "short"]]) {
      const rows = ((payload && payload.rows) || []).filter((r) => r && r.t);
      const knowsDeep = num(payload && payload.deep) !== null;
      for (const row of rows) out.push({ t: row.t, r: row.r, s: row.s, side, sector: str(row.sector), card: knowsDeep ? row.dp === 1 : null, of: rows.length });
    }
    return out;
  }
  const carded = (rows) => rows.filter((r) => r.card !== false);
  function pickerNote(all, shown, tail) {
    if (all.some((r) => r.card === null)) return "All " + NAMES(all.length) + " on today’s board. This board does not publish which of its rows the run went deep enough on to build a card for, so a name here may still open a page with no card. " + tail;
    if (all.length > shown.length) return "Today’s board ranks " + NAMES(all.length) + " and this run built a card for " + shown.length + " of them, which are the rows below. A card costs feed calls the run cannot spend on every name, so the rest are ranked without one and are not listed: such a page would have nothing on it. " + tail;
    return "All " + NAMES(all.length) + " on today’s board, every one of which carries a card. " + tail;
  }
  const DEPTH_G = { ...UI.depths, deep: ["list", "Deep read"] };
  const ROSTER_NOTE = "Every name with a dossier this session: focus names, funds and indexes first.";
  async function rosterRows() {
    const r = await soft(getJSON("/api/flows/roster"));
    const d = r && r.depth && typeof r.depth === "object" ? r.depth : {};
    const ord = Object.keys(DEPTH_G);
    const rows = Object.keys(d).filter((t) => TICKER_RE.test(t) && DEPTH_G[d[t]]).map((t) => ({ t, depth: d[t] }));
    return rows.length ? rows.sort((a, b) => ord.indexOf(a.depth) - ord.indexOf(b.depth) || (a.t < b.t ? -1 : 1)) : null;
  }
  async function namesFor() {
    const [long, short, roster] = await Promise.all([soft(getJSON("/api/flows/board?side=long")), soft(getJSON("/api/flows/board?side=short")), rosterRows()]);
    return { all: boardRows(long, short), roster };
  }

  function showPicker(rows, note, titled) {
    pickerEl.hidden = false;
    const list = rows.map((r, i) => (r.depth ? UI.listRow({ href: "/flows/ticker/?t=" + encodeURIComponent(r.t), badge: glyph(DEPTH_G[r.depth][0]), badgeLabel: DEPTH_G[r.depth][1], primary: r.t, secondary: DEPTH_G[r.depth][1], index: i, cols: "24px minmax(0,1fr)" })
      : UI.listRow({ href: "/flows/ticker/?t=" + encodeURIComponent(r.t), badge: r.side === "short" ? "S" : "L", badgeTone: r.side === "short" ? "down" : "up",
        badgeLabel: r.side === "short" ? "Bearish" : "Bullish", primary: r.t, secondary: [r.sector, num(r.r) === null ? null : "#" + r.r].filter(Boolean).join(SEP),
        signed: num(r.s) === null ? DASH : F.signed(r.s), signedValue: r.s, index: i, cols: "24px minmax(0,1fr) 56px" })));
    pickerEl.replaceChildren(
      h("header", { class: "ft-picker-h" }, titled ? h("h1", { class: "ui-title", id: "ftPickerT" }, "Choose a name") : h("h2", { class: "ft-picker-t", id: "ftPickerT" }, "Open instead"),
        h("span", { class: "ft-sp" }), info("these names", () => ({ title: "Names", lead: note }))),
      h("p", { class: "visually-hidden", id: "ftPickerNote" }, note),
      UI.list(list, { visible: 12, label: "Names with a card" }));
  }

  function silentHero(t, st, sub) {
    setGlance(false);
    heroEl.hidden = false;
    heroEl.classList.remove("is-loading");
    heroEl.classList.add("is-silent");
    $("ftHeroT").textContent = t;
    $("ftHeroSub").textContent = sub || "";
    $("ftHeroFlags").replaceChildren();
    $("ftPx").replaceChildren(mute(st, t, 180));
    $("ftChips").replaceChildren();
    $("ftHc").replaceChildren();
    $("ftLast").hidden = true;
  }

  function sayStatus(text, link) {
    statusEl.replaceChildren(document.createTextNode(text));
    if (link) statusEl.append(h("a", { href: link[0] }, link[1]));
  }

  const WHY = new Proxy({}, { get: (_, k) => { const n = document.querySelector('#ftCopy [data-k="wh-' + k + '"]'); return n ? [n.dataset.w, T("wh-" + k)] : undefined; } });
  async function absentCard(ticker, card) {
    const k = card.reason === "store" ? "store" : card.status === "pending" ? "pending" : card.why;
    const [w, text] = WHY[k] || WHY["not-covered"];
    if (walled()) { sayStatus(w + ". " + text); if (await showWall({ title: ticker, why: w + ". " + text, retry: k === "store" })) return; }
    silentHero(ticker, ST(k === "pending" ? "pending" : "unavailable", text, w));
    sayStatus(w + ". " + text);
    const { all, roster } = await namesFor();
    const rows = (roster || carded(all)).filter((r) => r.t !== ticker);
    if (rows.length) showPicker(rows, roster ? ROSTER_NOTE : pickerNote(all, carded(all), "These are the ones you can open today."), false);
  }

  async function noTicker() {
    if (walled()) { sayStatus("Choose a name."); if (await showWall({ title: "Choose a name" })) { sayStatus(""); return; } }
    setGlance(false);
    gridEl.hidden = true;
    heroEl.hidden = true;
    sayStatus("Choose a name.");
    const { all, roster } = await namesFor();
    const rows = carded(all);
    if (roster) { showPicker(roster, ROSTER_NOTE, true); sayStatus(""); return; }
    if (!rows.length) {
      const text = all.length ? "Today’s board ranks " + NAMES(all.length) + ", and this run built a card for none of them, so there is nothing to open here. The board itself is published." : "No board has been published yet, so there is no name to choose.";
      sayStatus(text);
      pickerEl.hidden = false;
      pickerEl.replaceChildren(h("header", { class: "ft-picker-h" }, h("h1", { class: "ui-title", id: "ftPickerT" }, "Choose a name")), mute(ST(all.length ? "quiet" : "pending", text), "Names", 200));
      return;
    }
    showPicker(rows, pickerNote(all, rows, "Each one opens its own dossier."), true);
    sayStatus("");
  }

  async function fetchTape(t, again = 3) {
    let ff = null;
    const tape = await soft(getJSON(api("tape", t), (r) => { ff = UI.freshFrom(r); }));
    if (!tape || tape.status) return;
    const m = UI.freshness.market(), state = ff ? ff.state : "live";
    if (state === "stale" && again && STATE.phase !== "rth") setTimeout(() => fetchTape(t, again - 1), 5000);
    if (tape.session < (m.open ? m.today : m.expected)) return;
    const before = STATE.tape && STATE.tape.prem ? STATE.tape.prem.readAt : null, was = STATE.tapeLive;
    STATE.tape = tape;
    glanceUpdate();
    STATE.tapeLive = state === "live" || state === "fresh";
    if ((!tape.prem || tape.prem.readAt !== before || STATE.tapeLive !== was) && STATE.card) flowOf(STATE.card);
  }
  const flowOf = (card) => (card.lite ? buildLiteFlow : buildFlow)(card);

  function awaitNeuron(t, card, i = 0, round = 0) {
    const settle = (s) => renderVerdict(card, { ...STATE.neuron, status: s || "unavailable" });
    if (STATE.card !== card) return;
    if (i > 6) {
      NN.strip = 0;
      const n = STATE.neuron || {};
      const last = round + 1 >= WAIT_ROUNDS;
      const tail = last ? WAITED_LAST : nextIn(WAIT_AGAIN_S);
      const done = n.status === "ok" ? { ...n, refreshing: false, waited: true, ...(refreshing(n) ? { note: WAITED_NEURON + " " + tail + " " + (n.note || "") } : {}) }
        : { ...n, status: "pending", refreshing: false, waited: true, note: WAITED_NEURON + " " + tail };
      STATE.neuron = done;
      renderVerdict(card, done);
      if (readPending(done)) awaitReading(t, card);
      if (!last) setTimeout(() => { if (STATE.card === card) awaitNeuron(t, card, 0, round + 1); }, WAIT_AGAIN_S * 1000);
      return;
    }
    NN.strip = 1;
    nnSync();
    setTimeout(() => soft(getJSON(api("summary", t))).then((nr) => {
      if (STATE.card !== card) return;
      const s = nr && nr.status;
      const again = s === "ok" ? refreshing(nr) : s === "pending" && retryOf(nr) === null;
      NN.strip = again ? 1 : 0;
      NN.spoke = s === "ok" && !again && !!nr.llm;
      if (!nr) { awaitNeuron(t, card, i + 1, round); return; }
      if (s === "ok") { STATE.neuron = nr; renderVerdict(card, nr); buildWorlds(card); if (refreshing(nr)) awaitNeuron(t, card, i + 1, round); else follow(t, card, round); }
      else if (s === "pending" && !again) { STATE.neuron = nr; renderVerdict(card, nr); follow(t, card, round); }
      else if (s !== "pending") settle(typeof s === "string" && s);
      else { const had = (STATE.neuron.context || {}).state; if (nr.context) STATE.neuron = nr; if (!had && (nr.context || {}).state) renderVerdict(card, nr); awaitNeuron(t, card, i + 1, round); }
      NN.spoke = false;
    }), 5000 + i * 3500);
  }

  function awaitReading(t, card, i = 0, round = 0) {
    if (STATE.card !== card) return;
    if (i === 0 && STATE.readWait === card) return;
    STATE.readWait = card;
    if (i > 9) {
      NN.rail = 0;
      const r = STATE.neuron && STATE.neuron.read;
      if (readIs(r, "generating") || (readIs(r, "ready") && refreshing(r))) {
        const last = round + 1 >= WAIT_ROUNDS;
        const tail = last ? WAITED_LAST : nextIn(WAIT_AGAIN_S);
        const sec = r.sections && typeof r.sections === "object" ? r.sections : {};
        const done = readIs(r, "ready") ? { ...r, refreshing: false, waited: true, note: tail + " " + r.note }
          : { ...r, status: "fallback", waited: true, note: ((sec.now || sec.identity) ? WAITED_READ : WAITED_ASSEMBLY) + " " + tail };
        STATE.neuron = { ...STATE.neuron, read: done };
        paintReading(done);
        nnSync();
        if (!last) setTimeout(() => { if (STATE.card === card) awaitReading(t, card, 0, round + 1); }, WAIT_AGAIN_S * 1000);
      }
      STATE.readWait = null;
      return;
    }
    NN.rail = 1;
    nnSync();
    setTimeout(() => soft(getJSON(api("summary", t))).then((nr) => {
      if (STATE.card !== card) return;
      const read = nr && nr.read;
      if (!readIs(read, "ready", "generating", "fallback", "absent", "unavailable")) { awaitReading(t, card, i + 1, round); return; }
      const again = read.status === "generating" || refreshing(read);
      NN.rail = again ? 1 : 0;
      NN.spokeRail = !again && read.status === "ready" && read.generated === true;
      STATE.neuron = { ...STATE.neuron, read };
      paintReading(read);
      NN.spokeRail = false;
      if (again) awaitReading(t, card, i + 1, round); else { STATE.readWait = null; follow(t, card, round); }
    }), 4000 + i * 2500);
  }

  const retryDue = (n) => {
    if (!n || typeof n !== "object") return null;
    const a = n.status === "pending" ? retryOf(n) : null, b = readPending(n) ? null : retryOf(n.read);
    return a === null ? b : b === null ? a : Math.min(a, b);
  };
  const ended = (n) => {
    const tell = (x) => ({ ...x, retryAfterS: null, waited: true, note: ((x.note || "") + " " + WAITED_LAST).trim() });
    const out = n.status === "pending" && retryOf(n) !== null ? tell(n) : { ...n };
    if (retryOf(n.read) !== null) out.read = tell(n.read);
    return out;
  };
  function follow(t, card, round = 0) {
    if (STATE.card !== card) return;
    const n = STATE.neuron;
    if (neuronPending(n)) { awaitNeuron(t, card, 0, round); return; }
    if (readPending(n)) awaitReading(t, card, 0, round);
    const sec = retryDue(n);
    if (sec === null || STATE.retry === card) return;
    STATE.retry = card;
    setTimeout(() => {
      if (STATE.retry === card) STATE.retry = null;
      if (STATE.card !== card) return;
      soft(getJSON(api("summary", t))).then((nr) => {
        if (STATE.card !== card) return;
        const last = round + 1 >= WAIT_ROUNDS;
        let next = nr && typeof nr.status === "string" ? nr : STATE.neuron;
        if (last && retryDue(next) !== null) next = ended(next);
        STATE.neuron = next;
        renderVerdict(card, next);
        if (next.status === "ok") buildWorlds(card);
        if (!last) follow(t, card, round + 1);
      });
    }, (sec + 2) * 1000);
  }

  function jumpToHash() {
    if (location.hash === "#ftGrid" && STATE.glance && !STATE.all) {
      closeSheet(true);
      STATE.all = true;
      showGrid();
      paintDock();
      requestAnimationFrame(enterGrid);
      return;
    }
    const m = /^#(?:panel-|ftg-|m-)?([A-Za-z_]\w*)$/.exec(String(location.hash || ""));
    if (!m) return;
    const id = PANEL_MOD[m[1]] || ($("m-" + m[1]) ? "m-" + m[1] : null);
    const target = id && $(id);
    if (!target) return;
    if (STATE.glance && !STATE.all && gridEl.contains(target)) {
      closeSheet(true);
      STATE.all = true;
      showGrid();
      paintDock();
    }
    target.setAttribute("tabindex", "-1");
    requestAnimationFrame(() => { target.scrollIntoView({ block: "start", behavior: "instant" }); try { target.focus({ preventScroll: true }); } catch { target.focus(); } });
  }

  function takeQuote(q) {
    if (!STATE.card) return;
    const was = !!liveQuote();
    STATE.quote = q && typeof q === "object" ? q : null;
    paintPrice(STATE.card, false);
    paintFreshness(STATE.card);
    if (!STATE.card.lite && was !== !!liveQuote()) glanceUpdate();
  }

  function liveLayer(t) {
    if (LIVE.asked || !UI.defer || !$("ftLive") || !STATE.card || STATE.card.lite || !UI.freshness.market().open) return;
    LIVE.asked = 1;
    UI.defer("live").then(() => { const L = window.FlowsUI.tickerLive; if (L) L.start({ t, LIVE, glance: () => GLANCE.mount, take: takeQuote, quote: () => STATE.quote }); });
  }

  function streamQuote(t) {
    const rt = UI.rt && UI.rt.connect({ topics: ["px", "fl", "gx", "tr", "nf", "gs"], focus: t });
    if (!rt) return;
    rt.on("px", () => {
      const q = UI.rt.quote(t);
      if (UI.luxName) UI.luxName.take(UI.rt.strips());
      if (!q) return;
      takeQuote(Object.assign({}, STATE.quote, Object.fromEntries(Object.entries(q).filter(([, v]) => v !== null))));
      liveLayer(t);
    });
  }

  function startLive(t) {
    streamQuote(t);
    if (UI.luxName && STATE.card) UI.luxName.follow((turned) => { paintPrice(STATE.card, false); if (turned) { if (STATE.card.lite) paintSeat(STATE.card); else glanceUpdate(); } }, STATE.card);
    if (typeof UI.heartbeat !== "function") return;
    const lite = !!(STATE.card && STATE.card.lite);
    STATE.hb = UI.heartbeat({
      ticker: t, page: "ticker", nightly: lite ? [] : ["card:" + t],
      onBeat: ({ body }) => {
        const was = STATE.phase;
        STATE.phase = body && body.phase ? body.phase.phase : null;
        STATE.lastClosed = body && body.phase ? body.phase.lastClosed : null;
        STATE.beats++;
        if (STATE.phase === "rth" ? STATE.beats % 3 === 0 : was === "rth") fetchTape(t);
        if (STATE.phase === "rth") liveLayer(t);
        if (UI.luxName) UI.luxName.beat();
      },
      onQuote: (q) => (LIVE.beat || takeQuote)(q),
      onChange: (changed) => {
        if (lite || !changed.includes("card:" + t)) return;
        Promise.all(["card", "summary", "card-x", "hist"].map((p) => soft(getJSON(api(p, t)))))
          .then(([card, neuron, cx, hist]) => {
            if (!card || !card.panels) return;
            STATE.card = card; STATE.neuron = neuron || (STATE.neuron && STATE.neuron.loading ? { status: "unavailable" } : STATE.neuron); STATE.cardX = joined(cx, card); STATE.hist = joined(hist, card);
            paintAll();
            follow(t, card);
          });
      },
    });
  }

  const DOSSIER_GRACE_MS = 250;

  function seatIdeas() {
    if (!STATE.glance || $("m-ideas") || (GLANCE.sheet && GLANCE.sheet.cur === "m-ideas") || !verdictEl.querySelector(".ft-ideas")) return;
    buildIdeas();
    const m = $("m-ideas");
    if (m && m.parentNode === gridEl) gridEl.prepend(m);
    paintDock();
  }

  function paintDossier(card) {
    if (card.lite) { paintLite(card); return; }
    const s = GLANCE.sheet, back = s && s.cur ? { id: s.cur, opener: s.opener } : null;
    const f = document.activeElement, dm = f && dockEl && dockEl.contains(f) ? f.dataset.mod : null;
    closeSheet(true);
    if (UI.luxName) renderChips(card, okOf((card.panels || {}).pricedMove) || {});
    renderModules(card);
    paintDock();
    glanceUpdate();
    if (back && $(back.id)) openSheet(back.id, back.opener);
    else if (dm) { const b = dockEl.querySelector('.ft-dock-b[data-mod="' + dm + '"]'); if (b) b.focus({ preventScroll: true }); }
  }

  async function start() {
    const ticker = readTicker();
    STATE.ticker = ticker;
    if (!ticker) { await noTicker(); return; }
    heroEl.classList.add("is-loading");
    $("ftHeroT").textContent = ticker;
    const landed = {};
    const [neuronP, cxP, histP] = ["summary", "card-x", "hist"].map((p) => soft(getJSON(api(p, ticker))).then((v) => { landed[p] = { v }; return v; }));
    let card;
    try { card = await getJSON(api("card", ticker)); } catch {
      const text = "This page could not be loaded. Reload to try again.";
      if (walled()) { sayStatus(text); if (await showWall({ title: ticker, why: "This page could not be loaded.", retry: true })) return; }
      silentHero(ticker, NA(text));
      sayStatus(text);
      return;
    }
    if (!card) return;
    if (card.status === "pending" && walled()) card = (await soft(UI.defer("wall", { when: "now", el: pickerEl, label: "The screen\u2019s row" }).then(() => window.FlowsUI.luxWall.seat(ticker)))) || card;
    if ((card.status && card.status !== "ok") || !(card.panels || card.lite)) { await absentCard(ticker, card); return; }
    fetchTape(ticker);
    paintFreshness(card);
    await Promise.race([Promise.all([cxP, histP]), new Promise((r) => setTimeout(r, DOSSIER_GRACE_MS))]);
    const waiting = { status: "pending", loading: true };
    const had = (p) => landed[p] !== undefined;
    STATE.card = card;
    STATE.neuron = had("summary") ? landed.summary.v || { status: "unavailable" } : waiting;
    STATE.cardX = had("card-x") ? joined(landed["card-x"].v, card) : waiting;
    STATE.hist = had("hist") ? joined(landed.hist.v, card) : waiting;
    document.title = card.ticker + " · Flows";
    if (card.lite) paintLite(card); else paintAll();
    sayStatus("");
    jumpToHash();
    const watch = (neuron) => {
      if (card.lite) return;
      if (STATE.neuron === neuron) follow(ticker, card);
      else if (neuronPending(neuron)) awaitNeuron(ticker, card);
      else if (readPending(neuron)) awaitReading(ticker, card);
    };
    if (had("summary")) watch(STATE.neuron);
    else neuronP.then((neuron) => {
      if (STATE.card !== card) return;
      STATE.neuron = neuron || { status: "unavailable" };
      if (card.lite) { if (STATE.neuron.tier) renderVerdict(card, STATE.neuron); return; }
      renderVerdict(card, STATE.neuron);
      buildWorlds(card);
      seatIdeas();
      watch(STATE.neuron);
    });
    if (!had("card-x") || !had("hist")) {
      Promise.all([cxP, histP]).then(([cx, hist]) => {
        if (STATE.card !== card) return;
        if (STATE.cardX === waiting) STATE.cardX = joined(cx, card);
        if (STATE.hist === waiting) STATE.hist = joined(hist, card);
        paintDossier(card);
      });
    }
    if (!card.lite) {
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
      idle(() => soft(getJSON("/api/flows/meta")).then((m) => {
        if (!m || !isoOk(m.sessionDate) || STATE.card !== card) return;
        STATE.meta = m;
        renderFlags(card);
      }), { timeout: 3000 });
    }
    startLive(ticker);
  }

  window.addEventListener("hashchange", jumpToHash);
  start();
})();
