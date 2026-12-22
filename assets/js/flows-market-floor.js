(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.floor) return;
  const { h, F, clamp } = UI;
  const DASH = UI.DASH, MID = " " + UI.MID + " ";
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const WHITE = [255, 255, 255], BLACK = [0, 0, 0];
  const FONT = "\"Google Sans\", system-ui, sans-serif";
  const PITCH_X = 1, PITCH_Z = 1.9, PITCH_Z_PHONE = 1.45, PHONE_COLS = 6, PED = 0.88, PIL = 0.58, STRIPE = 0.06;
  const HMAX = 2.1, HMAX_PHONE = 1.5, DENSE_PITCH = 14 * Math.PI / 180, DENSE_H = 0.38;
  const LEAN_FULL = 0.4, LEAN_TINT = 0.3, H_FLOOR = 0.06;
  const LEAN_WHY = { none: "None of its premium carries a side, so no lean is read.", rest: "The feed reports this remainder only as a total, with no side." };
  const SCALES = [{ id: "log", label: "Log scale" }, { id: "linear", label: "Linear scale" }];
  const SWEEP_ETFS = "Other ETFs", SWEEP_INDICES = "Other indices", REST_LABEL = "Not read";
  const SIDE_HITS = 12;
  const MEASURES = [
    { id: "premium", label: "Premium", noun: "flagged premium", nounS: "whole-session premium" },
    { id: "volume", label: "Volume", noun: "flagged contracts", nounS: "whole-session contracts" },
    { id: "lean", label: "Net lean", noun: "net lean in premium", nounS: "net lean in whole-session premium" },
  ];
  const BASES = [
    { id: "flagged", label: "Flagged", word: "Flagged windows" },
    { id: "session", label: "Session", word: "Whole session" },
  ];
  const GROUPS = [
    { id: "funds", label: "Index funds" },
    { id: "index", label: "Index options" },
    { id: "other", label: "Other funds" },
    { id: "stocks", label: "Stocks by sector" },
    { id: "etf", label: "Sector ETFs" },
    { id: "rest", label: "Not read" },
  ];
  const FUNDS = ["SPY", "QQQ", "IWM", "DIA"];
  const SECTOR_ETFS = [["XLK", "Tech"], ["XLC", "Comms"], ["XLY", "Cyclicals"], ["XLF", "Financials"], ["XLV", "Health care"], ["XLI", "Industrials"], ["XLP", "Staples"], ["XLE", "Energy"], ["XLB", "Materials"], ["XLU", "Utilities"], ["XLRE", "Real estate"]];
  const OTHER = {
    Bonds: ["TLT", "IEF", "SHY", "TLH", "HYG", "LQD", "AGG", "BND", "JNK", "TBT", "TMF"],
    Commodities: ["GLD", "SLV", "USO", "UNG", "GDX", "GDXJ", "COPX", "DBC", "PDBC", "IAU", "PPLT", "CPER", "URA", "SIL"],
    "Index options": ["SPX", "SPXW", "NDX", "NDXP", "RUT", "RUTW", "VIX", "VIXW", "XSP", "DJX", "MRUT"],
    Volatility: ["VXX", "UVXY", "SVXY", "VIXY", "SVIX", "UVIX"],
    Crypto: ["IBIT", "BITO", "ETHA", "FBTC", "GBTC", "ETHE", "ARKB", "BITX"],
    International: ["EEM", "EFA", "FXI", "EWZ", "KWEB", "EWJ", "INDA", "EWY", "EWT", "VWO", "MCHI", "EWG"],
  };
  const ROOT_ALIAS = { SPXW: "SPX", NDXP: "NDX", RUTW: "RUT", VIXW: "VIX", MRUT: "RUT" };
  const FUND_WHY = {
    no_row: "The feed returned no row for this fund this session.",
    stale: "The feed's row is for an earlier session.",
    not_listed: "This ticker is not in the feed's directory.",
    over_cap: "Not read tonight: the fallback read cap was reached.",
    refused: "The feed refused this read.",
    failed: "The read failed; it will be tried again.",
    limited: "Not read yet: the site's read limit was reached; it will be tried again.",
    not_read: "Not read this session.",
    off: "Whole-session activity is switched off.",
  };
  const SRC_WORD = { screener: "the feed's screener row", "sector-etfs": "the feed's sector fund row", "options-volume": "the feed's per-fund volume", sweep: "the feed's screener, swept by premium", total: "the feed's own market total less every class read" };
  const FUND_OF = new Map(FUNDS.map((t) => [t, t]));
  const ETF_OF = new Map(SECTOR_ETFS.map(([t, s]) => [t, s]));
  const OTHER_OF = new Map();
  for (const [cls, list] of Object.entries(OTHER)) for (const t of list) OTHER_OF.set(t, cls);
  const INDEX_CLASS = "Index options";
  const INDEX_ROOTS = OTHER[INDEX_CLASS].filter((t) => !Object.prototype.hasOwnProperty.call(ROOT_ALIAS, t));
  const INDEX_NAME = { SPX: "S&P 500", NDX: "Nasdaq-100", RUT: "Russell 2000", VIX: "Volatility index", XSP: "Mini S&P 500", DJX: "Dow Jones" };
  const rootOf = (t) => ROOT_ALIAS[t] || t;
  const rootTickers = (r) => OTHER[INDEX_CLASS].filter((t) => rootOf(t) === r);
  const nameOf = (t) => (t.group === "etf" && t.sub ? t.label + " " + UI.MID + " " + t.sub : t.label);
  const SHORT = { "Technology": "Tech", "Consumer Cyclical": "Cyclicals", "Communication Services": "Comms", "Financial Services": "Financials", "Consumer Defensive": "Defensives", "Basic Materials": "Materials", "Real Estate": "Real estate", "Healthcare": "Health care" };
  if (typeof document !== "undefined" && document.body && document.body.dataset.lux === "1") Object.assign(SHORT, { "Technology": "Technology", "Healthcare": "Healthcare" });
  const STOCK_NONE = "No sector", STOCK_UNREAD = "Sector unread";
  const RESIDUAL = new Set([STOCK_NONE, STOCK_UNREAD]);
  const lastOf = (t) => (t.group === "stocks" && RESIDUAL.has(t.sub) ? 1 : 0);
  const LEAN_WORD = { up: "bullish by convention", down: "bearish by convention", level: "level" };
  const FLOORS = new WeakMap();

  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rgb = (c) => "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")";
  const rgba = (c, a) => "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")";
  const money = (v) => F.money(v);
  const moneyS = (v) => (isNum(v) ? F.money(v, true) : DASH);

  function parseColor(c) {
    const t = String(c || "").trim();
    let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
    if (m) {
      const x = m[1].length === 3 ? m[1].split("").map((d) => d + d).join("") : m[1];
      return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)];
    }
    m = /^rgba?\(([^)]+)\)/i.exec(t);
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      if (p.length >= 3 && p.slice(0, 3).every(Number.isFinite)) return p.slice(0, 3);
    }
    return [136, 136, 136];
  }

  const leanWhyOf = (prem, sided) => (!isNum(prem) || !(prem > 0) ? null : !isNum(sided) || !(sided > 0) ? "none" : null);
  const leanOf = (net, prem, sided) => {
    if (!isNum(net) || !isNum(sided) || !(sided > 0)) return null;
    const r = net / sided;
    return { ratio: r, cover: isNum(prem) && prem > 0 ? Math.min(1, sided / prem) : null, cat: r > 0 ? "up" : r < 0 ? "down" : "level" };
  };
  const leanBounds = (net, prem, sided) => (isNum(net) && isNum(prem) && prem > 0 && isNum(sided) && sided >= 0 ? [(net - Math.max(0, prem - sided)) / prem, (net + Math.max(0, prem - sided)) / prem] : null);
  function sweepSess(c, label) {
    const prem = c.cp + c.pp, sided = c.bu + c.be;
    const vol = c.vols ? c.cv + c.pv : null;
    return { tickers: (c.top || []).map(([t, p, net, sided]) => ({ t, r: { sweep: true }, prem: p, vol: null, net: isNum(net) ? net : null, gross: isNum(sided) ? sided : null })), read: 1, of: 1, names: c.n, prem, premN: 1,
      vol: vol === null ? 0 : vol, volN: vol === null ? 0 : 1, volPart: c.vols && c.vols < c.n ? c.vols : null, net: c.sided ? c.bu - c.be : 0, gross: sided, netN: c.sided ? 1 : 0,
      lnet: c.bu - c.be, lprem: prem, lsided: sided, lN: c.sided ? 1 : 0, src: ["sweep"], alias: [], whys: [], partial: [], sweep: label || true };
  }

  function valueOf(t, measure) {
    if (t.basis === "session") return t.vals[measure];
    if (measure === "volume") return t.volN ? t.vol : null;
    return t.n ? (measure === "lean" ? t.net : t.prem) : null;
  }
  function whyNull(t, measure) {
    if (t.basis === "session") {
      if (t.sess && t.sess.whys.length && !t.sess.read) return FUND_WHY[t.sess.whys[0][1]];
      if (t.sess && !t.sess.read && t.sess.alias.length) return "Counted under " + t.sess.alias[0][1] + ".";
      if (t.sess && t.sess.rest && measure !== "premium") return measure === "volume" ? "No remainder can be counted from the feed's volume total." : LEAN_WHY.rest;
      return "The feed returned no " + (measure === "volume" ? "contract count" : measure === "lean" ? "side split" : "premium") + " for this class.";
    }
    if (!t.n) return "No window of this class was flagged this session.";
    return measure === "volume" ? "The flagged windows of this class carried no contract count." : "No value.";
  }

  const readAtOf = (f) => (f && f.fresh && typeof f.fresh.readAt === "string" ? f.fresh.readAt : f && typeof f.readAt === "string" ? f.readAt : null);

  const sweepOf = (b) => (b && b.sweep && typeof b.sweep === "object" && b.sweep.session === b.session && b.sweep.classes ? b.sweep : null);
  function chooseFunds(f, session) {
    if (!f) return { block: null, why: "off" };
    const usable = (b) => Boolean(b) && typeof b === "object" && !b.__unreadable && Boolean(b.rows) && typeof b.rows === "object" && typeof b.session === "string";
    const n = f.nightly && typeof f.nightly === "object" && !f.nightly.__unreadable ? f.nightly : null;
    const nOk = usable(n) && (n.status === "ok" || n.status === "partial");
    const lOk = usable(f.live);
    const cands = [];
    if (lOk) cands.push({ src: "live", session: f.live.session, readAt: readAtOf(f.live), rows: f.live.rows, meta: nOk && n.meta ? n.meta : {}, dir: nOk ? n.dir || null : null, fallback: Boolean(f.live.fallback), sweep: sweepOf(f.live) });
    if (nOk) cands.push({ src: "nightly", session: n.session, readAt: n.readAt || null, rows: n.rows, meta: n.meta || {}, dir: n.dir || null, sweep: sweepOf(n) });
    if (!cands.length) return { block: null, why: n && n.status === "off" ? "off" : n && n.status === "unavailable" ? "unavailable" : "absent" };
    const newest = (a, b) => (a.session !== b.session ? (a.session > b.session ? -1 : 1) : String(b.readAt || "") < String(a.readAt || "") ? -1 : 1);
    const same = session ? cands.filter((c) => c.session === session).sort(newest) : [];
    if (same.length) return { block: { ...same[0], previous: false }, why: null };
    return { block: { ...cands.slice().sort(newest)[0], previous: Boolean(session) }, why: null };
  }

  function rowState(block, t) {
    if (Object.prototype.hasOwnProperty.call(ROOT_ALIAS, t)) return { t, alias: ROOT_ALIAS[t] };
    const r = block.rows[t];
    if (!r || typeof r !== "object") return { t, why: "no_row" };
    if (typeof r.alias === "string") return { t, alias: r.alias };
    if (r.why) return { t, why: FUND_WHY[r.why] ? r.why : "no_row" };
    return { t, r };
  }

  function sessOf(tickers, block) {
    const out = { tickers: [], read: 0, of: 0, prem: 0, premN: 0, vol: 0, volN: 0, net: 0, gross: 0, netN: 0, lnet: 0, lprem: 0, lsided: 0, lN: 0, src: [], alias: [], whys: [], partial: [] };
    for (const t of tickers) {
      const st = rowState(block, t);
      out.tickers.push(st);
      if (st.alias) { out.alias.push([t, st.alias]); continue; }
      out.of++;
      if (st.why) { out.whys.push([t, st.why]); continue; }
      const r = st.r;
      out.read++;
      if (r.src && !out.src.includes(r.src)) out.src.push(r.src);
      const hasP = isNum(r.cp) && isNum(r.pp), hasV = isNum(r.cv) && isNum(r.pv), hasL = isNum(r.bu) && isNum(r.be);
      st.prem = hasP ? r.cp + r.pp : null;
      st.vol = hasV ? r.cv + r.pv : null;
      st.net = hasL ? r.bu - r.be : null;
      st.gross = hasL ? r.bu + r.be : null;
      if (hasP) { out.prem += st.prem; out.premN++; }
      if (hasV) { out.vol += st.vol; out.volN++; }
      if (hasL) { out.net += st.net; out.gross += st.gross; out.netN++; }
      if (hasL && hasP) { out.lnet += st.net; out.lprem += st.prem; out.lsided += st.gross; out.lN++; }
      if (!hasP || !hasV || !hasL) out.partial.push(t);
    }
    return out;
  }

  function model(alerts, o = {}) {
    const rows = alerts && Array.isArray(alerts.rows) ? alerts.rows : [];
    const u = o.universe;
    const uniOk = Boolean(u && u.status === "ok" && Array.isArray(u.t) && Array.isArray(u.sec) && Array.isArray(u.sectors));
    const secOf = new Map();
    if (uniOk) u.t.forEach((t, i) => secOf.set(String(t).toUpperCase(), Number.isInteger(u.sec[i]) ? u.sectors[u.sec[i]] || null : null));
    const session = alerts && typeof alerts.sessionDate === "string" ? alerts.sessionDate.slice(0, 10) : null;
    const fundsOn = Boolean(o.funds);
    const chosen = fundsOn ? chooseFunds(o.funds, session || (typeof o.today === "string" ? o.today : null)) : null;
    const block = chosen ? chosen.block : null;
    const basis = fundsOn && o.basis === "session" && block ? "session" : "flagged";
    const tiles = new Map();
    const ensure = (id, group, label, sub, order, tickers) => {
      let t = tiles.get(id);
      if (!t) { t = { id, group, label, sub, order, tickers: tickers || [], n: 0, prem: 0, up: 0, down: 0, nx: 0, vol: 0, volN: 0, names: new Map() }; tiles.set(id, t); }
      return t;
    };
    const otherSub = () => "Other fund class";
    const indexTile = (r) => ensure("index:" + r, "index", r, INDEX_NAME[r] || "Index option root", Math.max(0, INDEX_ROOTS.indexOf(r)), rootTickers(r));
    FUNDS.forEach((f, i) => ensure("funds:" + f, "funds", f, "Index fund", i, [f]));
    SECTOR_ETFS.forEach(([f, s], i) => ensure("etf:" + f, "etf", f, s, i, [f]));
    if (fundsOn) INDEX_ROOTS.forEach(indexTile);
    if (fundsOn) for (const cls of Object.keys(OTHER)) if (cls !== INDEX_CLASS) ensure("other:" + cls, "other", cls, otherSub(cls), 0, OTHER[cls]);
    let dropped = 0;
    const windows = [];
    rows.forEach((r, i) => {
      if (!r || typeof r.t !== "string" || !isNum(r.prem) || !(r.prem > 0)) { dropped++; return; }
      const T = r.t.toUpperCase();
      let tile;
      if (FUND_OF.has(T)) tile = tiles.get("funds:" + T);
      else if (ETF_OF.has(T)) tile = tiles.get("etf:" + T);
      else if (OTHER_OF.get(T) === INDEX_CLASS) tile = indexTile(rootOf(T));
      else if (OTHER_OF.has(T)) tile = ensure("other:" + OTHER_OF.get(T), "other", OTHER_OF.get(T), otherSub(OTHER_OF.get(T)), 0, OTHER[OTHER_OF.get(T)]);
      else {
        const sec = !uniOk ? STOCK_UNREAD : secOf.get(T) || STOCK_NONE;
        tile = ensure("stocks:" + sec, "stocks", SHORT[sec] || sec, sec, 0);
      }
      const sp = UI.F.askSplit(r), up = r.cp === "C" ? sp.ask : r.cp === "P" ? sp.bid : 0, down = r.cp === "C" ? sp.bid : r.cp === "P" ? sp.ask : 0, nx = r.prem - up - down;
      const size = isNum(r.size) && r.size >= 0 ? r.size : null;
      windows.push({ i, t: T, tile: tile.id, prem: r.prem, size });
      tile.n++; tile.prem += r.prem; tile.up += up; tile.down += down; tile.nx += nx;
      if (size !== null) { tile.vol += size; tile.volN++; }
      const nm = tile.names.get(T) || { t: T, n: 0, prem: 0, up: 0, down: 0, nx: 0, vol: 0, volN: 0 };
      nm.n++; nm.prem += r.prem; nm.up += up; nm.down += down; nm.nx += nx;
      if (size !== null) { nm.vol += size; nm.volN++; }
      tile.names.set(T, nm);
    });
    const total = windows.reduce((a, w) => a + w.prem, 0);
    const sweep = basis === "session" && block ? block.sweep || null : null;
    if (sweep) {
      for (const key of Object.keys(sweep.classes)) {
        const c = sweep.classes[key];
        let t = null;
        if (key.startsWith("stock:")) { const sec = key.slice(6); t = ensure("stocks:" + sec, "stocks", SHORT[sec] || sec, sec, 0); }
        else if (key === "etfs") t = ensure("other:" + SWEEP_ETFS, "other", SWEEP_ETFS, "ETFs outside the fund table", 0, []);
        else if (key === "indices") t = ensure("index:" + SWEEP_INDICES, "index", SWEEP_INDICES, "Index roots outside the fund table", INDEX_ROOTS.length, []);
        if (t) t.sw = c;
      }
    }
    const list = [...tiles.values()];
    for (const t of list) {
      t.net = t.up - t.down;
      t.basis = "flagged";
      t.lean = leanOf(t.net, t.prem, t.up + t.down);
      t.leanWhy = t.n ? leanWhyOf(t.prem, t.up + t.down) : null;
      t.share = total > 0 && t.n ? t.prem / total : null;
      t.nameList = [...t.names.values()].map((x) => ({ ...x, net: x.up - x.down, lean: leanOf(x.up - x.down, x.prem, x.up + x.down) })).sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1));
      t.top = t.nameList.slice(0, 3);
      t.sess = t.sw ? sweepSess(t.sw, t.label) : block && t.group !== "stocks" && t.tickers.length ? sessOf(t.tickers, block) : null;
    }
    let rest = null, over = null;
    const market = sweep && sweep.market ? sweep.market.cp + sweep.market.pp : null;
    if (basis === "session" && market !== null) {
      const drawn = list.reduce((a, t) => a + (t.sess && t.sess.premN ? t.sess.prem : 0), 0);
      const vols = list.every((t) => !t.sess || !t.sess.premN || (t.sess.volN && !t.sess.volPart));
      const mv = isNum(sweep.market.cv) && isNum(sweep.market.pv) ? sweep.market.cv + sweep.market.pv : null;
      const drawnV = list.reduce((a, t) => a + (t.sess && t.sess.volN ? t.sess.vol : 0), 0);
      const left = market - drawn;
      if (left < -0.005 * market) over = -left;
      else if (left > 0) {
        rest = ensure("rest:market", "rest", REST_LABEL, "Names and funds no class read", 0, []);
        list.push(rest);
        Object.assign(rest, { basis: "flagged", net: 0, lean: null, leanWhy: null, share: null, nameList: [], top: [] });
        const volOk = vols && mv !== null && mv - drawnV >= -0.005 * mv;
        rest.sess = { tickers: [], read: 1, of: 1, names: null, prem: left, premN: 1, vol: volOk ? Math.max(0, mv - drawnV) : 0, volN: volOk ? 1 : 0, net: 0, gross: 0, netN: 0, lnet: 0, lprem: left, lsided: 0, lN: 0, src: ["total"], alias: [], whys: [], partial: [], rest: true };
      }
    }
    let sessTotal = 0;
    if (basis === "session") {
      for (const t of list) if (t.sess) sessTotal += t.sess.premN ? t.sess.prem : 0;
      if (market !== null && over === null) sessTotal = market;
      for (const t of list) {
        if (!t.sess) continue;
        const s = t.sess;
        t.basis = "session";
        t.vals = { premium: s.premN ? s.prem : null, volume: s.volN ? s.vol : null, lean: s.netN ? s.net : null };
        t.lean = s.lN ? leanOf(s.lnet, s.lprem, s.lsided) : null;
        t.leanWhy = s.rest ? "rest" : s.premN ? leanWhyOf(s.lprem, s.lN ? s.lsided : 0) : null;
        t.bounds = s.lN ? leanBounds(s.lnet, s.lprem, s.lsided) : null;
        t.share = sessTotal > 0 && s.premN ? s.prem / sessTotal : null;
        t.top = s.tickers.filter((x) => x.r && isNum(x.prem)).sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1)).slice(0, 3).map((x) => ({ t: x.t, prem: x.prem }));
        t.vals.lean = s.rest ? null : t.vals.lean;
      }
    }
    const groups = GROUPS.map((g) => {
      const ts = list.filter((t) => t.group === g.id && (basis !== "session" || t.sess));
      if (g.id === "other" || g.id === "stocks") ts.sort((a, b) => lastOf(a) - lastOf(b) || b.prem - a.prem || (a.label < b.label ? -1 : 1));
      else ts.sort((a, b) => a.order - b.order);
      if (basis === "session" && (g.id === "other" || g.id === "stocks")) ts.sort((a, b) => lastOf(a) - lastOf(b) || (b.vals.premium === null ? -1 : b.vals.premium) - (a.vals.premium === null ? -1 : a.vals.premium) || (a.label < b.label ? -1 : 1));
      if (basis === "session") {
        const prem = ts.reduce((a, t) => a + (t.sess && t.sess.premN ? t.sess.prem : 0), 0);
        const n = ts.reduce((a, t) => a + (t.sess ? (t.sess.premN ? 1 : 0) : 0), 0);
        const volN = ts.reduce((a, t) => a + (t.sess ? t.sess.volN : 0), 0);
        return { ...g, tiles: ts, n, prem, vol: volN ? ts.reduce((a, t) => a + (t.sess ? t.sess.vol : 0), 0) : null, share: sessTotal > 0 && n ? prem / sessTotal : null };
      }
      const prem = ts.reduce((a, t) => a + t.prem, 0), n = ts.reduce((a, t) => a + t.n, 0);
      const volN = ts.reduce((a, t) => a + t.volN, 0);
      return { ...g, tiles: ts, n, prem, vol: volN ? ts.reduce((a, t) => a + t.vol, 0) : null, share: total > 0 && n ? prem / total : null };
    }).filter((g) => g.tiles.length);
    const ordered = groups.flatMap((g) => g.tiles);
    const count = basis === "session" ? ordered.filter((t) => t.sess && t.sess.read).length : windows.length;
    return { session, windows, tiles: ordered, groups, total: basis === "session" ? sessTotal : total, flaggedTotal: total, dropped, uniOk, count, basis, fundsOn, funds: block, fundsWhy: chosen ? chosen.why : null,
      sweep, market, over, rest: rest ? rest.sess.prem : null, drawn: basis === "session" ? list.reduce((a, t) => a + (t.sess && t.sess.premN && !t.sess.rest ? t.sess.prem : 0), 0) : null };
  }

  function camera({ cx, cy, scale, yaw, pitch, dist }) {
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const f = (x, y, z) => {
      const X = x * cyw + z * syw;
      let Z = -x * syw + z * cyw;
      const Y = y * cp + Z * sp;
      Z = Z * cp - y * sp;
      const k = dist / (dist + Z);
      return { x: cx + X * k * scale, y: cy - Y * k * scale, z: Z, k };
    };
    f.params = { cx, cy, scale, yaw, pitch, dist };
    return f;
  }
  function fitBox(view, w, hh, pts, m) {
    const unit = camera({ cx: 0, cy: 0, scale: 1, yaw: view.yaw, pitch: view.pitch, dist: view.dist });
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { const q = unit(p[0], p[1], p[2]); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    return { x0, x1, y0, y1, sw: (w - m.l - m.r) / Math.max(x1 - x0, 1e-6), sh: (hh - m.t - m.b) / Math.max(y1 - y0, 1e-6) };
  }
  function fitCam(view, w, hh, pts, m) {
    const b = fitBox(view, w, hh, pts, m);
    const scale = Math.min(b.sw, b.sh);
    return camera({ cx: m.l + (w - m.l - m.r) / 2 - ((b.x0 + b.x1) / 2) * scale, cy: m.t + (hh - m.t - m.b) / 2 - ((b.y0 + b.y1) / 2) * scale, scale, yaw: view.yaw, pitch: view.pitch, dist: view.dist });
  }
  const STRETCH_MAX = 1.9, HEAD_ROOM = 0.35;
  function stretchOf(base, lines, pz, xr, hmax, w, hh, m) {
    const slack = (k) => {
      const zk = (lines * pz * k) / 2;
      const b = fitBox({ yaw: base.yaw, pitch: base.pitch, dist: base.dist * k }, w, hh,
        [[-xr - 0.3, 0, -zk], [xr + 0.3, 0, -zk], [xr + 0.3, 0, zk], [-xr - 0.3, 0, zk], [-xr, hmax * HEAD_ROOM, zk], [xr, hmax * HEAD_ROOM, zk]], m);
      return b.sh / b.sw;
    };
    if (!(slack(1) > 1)) return 1;
    if (slack(STRETCH_MAX) >= 1) return STRETCH_MAX;
    let lo = 1, hi = STRETCH_MAX;
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (slack(mid) >= 1) lo = mid; else hi = mid; }
    return lo;
  }
  const SEG_GAP = 0.6, MERGE = [["funds", "index"]];
  const xsOf = (ln, o) => {
    const S = ln.segs.length, span = ln.tiles.length - 1 + S * SEG_GAP;
    return ln.tiles.map((t, c) => c + ln.segs.filter((b) => c >= b).length * SEG_GAP - span / 2 + o);
  };
  const widthOf = (ln) => ln.tiles.length + ln.segs.length * SEG_GAP + 2 * Math.abs(ln.ox || 0);
  function hidden(far, fo, near, no, hOf) {
    const xa = xsOf(far, fo), xb = xsOf(near, no);
    let sum = 0;
    far.tiles.forEach((a, i) => near.tiles.forEach((b, j) => { sum += (0.05 + hOf(a)) * hOf(b) * Math.max(0, 1 - Math.abs(xa[i] - xb[j]) / PIL); }));
    return sum;
  }
  function brick(ln, by, hOf) {
    const cost = (o) => (ln.ri < by.ri ? hidden(ln, o, by, by.ox, hOf) : hidden(by, by.ox, ln, o, hOf));
    let best = 0, bc = cost(0);
    for (const o of [by.ox > 0 ? -0.5 : 0.5, by.ox > 0 ? 0.5 : -0.5]) { const c = cost(o); if (c < bc - 1e-9) { best = o; bc = c; } }
    return best;
  }
  function stagger(lines, hOf) {
    const widest = Math.max(...lines.map((l) => l.tiles.length + l.segs.length * SEG_GAP)), pivot = lines.findIndex((l) => l.tiles.length + l.segs.length * SEG_GAP === widest);
    lines[pivot].ox = 0;
    for (let i = pivot - 1; i >= 0; i--) lines[i].ox = brick(lines[i], lines[i + 1], hOf);
    for (let i = pivot + 1; i < lines.length; i++) lines[i].ox = brick(lines[i], lines[i - 1], hOf);
    return Math.max(...lines.map(widthOf));
  }
  const fogOf = (z, near, far, floor) => clamp(1 - ((z - near) / Math.max(far - near, 1e-6)) * (1 - floor), floor, 1);
  const DEFAULT_VIEW = { desk: { yaw: 6 * DEG, pitch: 43 * DEG, dist: 7.5 }, phone: { yaw: 5 * DEG, pitch: 50 * DEG, dist: 11 } };

  function layout(M, measure, W, H, o = {}) {
    const phone = Boolean(o.phone);
    const rows = M.groups;
    if (!rows.length) return null;
    const cap = phone ? PHONE_COLS : 99, pz0 = phone ? PITCH_Z_PHONE : PITCH_Z;
    const vals0 = M.tiles.map((t) => valueOf(t, "premium")).filter(isNum).map(Math.abs).filter((v) => v > 0);
    const p0 = vals0.length ? Math.min(...vals0) : 0, p1 = vals0.length ? Math.max(...vals0) : 0;
    const hOf = (t) => { const v = valueOf(t, "premium"); return !isNum(v) || !(Math.abs(v) > 0) || !(p1 > 0) ? 0 : p1 > p0 ? H_FLOOR + ((1 - H_FLOOR) * (Math.log(Math.abs(v)) - Math.log(p0))) / (Math.log(p1) - Math.log(p0)) : 1; };
    const units = [], byId = new Map(rows.map((g) => [g.id, g])), merged = new Set();
    for (const g of rows) {
      if (merged.has(g.id)) continue;
      const pair = phone ? null : MERGE.find((m) => m[0] === g.id && byId.has(m[1]));
      if (pair) {
        const g2 = byId.get(pair[1]);
        merged.add(g2.id);
        units.push([{ g, gs: [g, g2], tiles: [...g.tiles, ...g2.tiles], segs: [g.tiles.length], first: true }]);
        continue;
      }
      const u = [];
      for (let i = 0; i < g.tiles.length; i += cap) u.push({ g, gs: [g], tiles: g.tiles.slice(i, i + cap), segs: [], first: i === 0 });
      units.push(u);
    }
    const tallest = (u) => Math.max(0, ...u.flatMap((l) => l.tiles.map(hOf)));
    const lines = units.map((u, i) => ({ u, top: tallest(u), i })).sort((a, b) => b.top - a.top || a.i - b.i).flatMap((x) => x.u).map((l, ri) => ({ ...l, ri }));
    const cols = stagger(lines, hOf);
    const xr = (cols * PITCH_X) / 2;
    const dense = lines.length >= 5;
    const base0 = phone ? DEFAULT_VIEW.phone : DEFAULT_VIEW.desk;
    const base = dense ? { ...base0, pitch: base0.pitch + DENSE_PITCH } : base0;
    const hmax = (phone ? HMAX_PHONE : HMAX) * (dense ? (W >= 1400 || phone ? DENSE_H : DENSE_H * 0.7) : 1);
    const margin = phone ? { l: 6, r: 6, t: 24, b: 30 } : { l: 128, r: 12, t: 56, b: 40 };
    const stretch = o.stretch === false ? 1 : stretchOf(base, lines.length, pz0, xr, hmax, W, H, margin);
    const pz = pz0 * stretch, zr = (lines.length * pz) / 2;
    const view = { yaw: isNum(o.yaw) ? o.yaw : base.yaw, pitch: isNum(o.pitch) ? o.pitch : base.pitch, dist: base.dist * stretch };
    const vals = M.tiles.map((t) => valueOf(t, measure)).filter(isNum).map(Math.abs);
    const vMax = vals.length ? Math.max(...vals) : 0;
    const pos = vals.filter((v) => v > 0), vMin = pos.length ? Math.min(...pos) : 0;
    const scale = o.scale === "linear" ? "linear" : "log";
    const heightOf = (v) => {
      if (!isNum(v) || !(vMax > 0) || !(Math.abs(v) > 0)) return 0;
      const a = Math.abs(v);
      if (scale === "linear") return (a / vMax) * hmax;
      if (!(vMax > vMin)) return hmax;
      return hmax * (H_FLOOR + ((1 - H_FLOOR) * (Math.log(a) - Math.log(vMin))) / (Math.log(vMax) - Math.log(vMin)));
    };
    const shares = M.tiles.map((t) => t.share).filter(isNum);
    const sMax = shares.length ? Math.max(...shares) : 0;
    const lineZ = (ri) => zr - pz * (ri + 0.5);
    const floorPts = [[-xr - 0.3, 0, -zr], [xr + 0.3, 0, -zr], [xr + 0.3, 0, zr], [-xr - 0.3, 0, zr]];
    const rise = (t) => heightOf(valueOf(t, measure));
    const tops = lines.flatMap((ln) => { const top = Math.max(hmax * HEAD_ROOM, ...ln.tiles.map(rise)); return [[-xr, top, lineZ(ln.ri)], [xr, top, lineZ(ln.ri)]]; });
    const cam = fitCam(view, W, H, floorPts.concat(tops), margin);
    const zs = floorPts.map((p) => cam(p[0], p[1], p[2]).z);
    const near = Math.min(...zs), far = Math.max(...zs);
    const tiles = [];
    for (const ln of lines) {
      const lx = xsOf(ln, ln.ox);
      ln.tiles.forEach((t, c) => {
        const x = lx[c] * PITCH_X, z = lineZ(ln.ri);
        const v = valueOf(t, measure);
        const hgt = heightOf(v);
        const lean = t.lean ? t.lean.cat : null;
        const cap = t.basis === "flagged" && t.sess && !t.n ? "Session " + (t.sess.premN ? money(t.sess.prem) : DASH) : null;
        const s = { id: t.id, group: ln.g.id, row: ln.ri, col: c, label: t.label, sub2: t.group === "etf" && t.sub ? t.sub : null, x, z, v, h: hgt, lean, share: t.share, stripe: isNum(t.share) && sMax > 0 ? t.share / sMax : null, cap };
        const ped = [[x - PED / 2, 0, z - PED / 2], [x + PED / 2, 0, z - PED / 2], [x + PED / 2, 0, z + PED / 2], [x - PED / 2, 0, z + PED / 2]];
        const c0 = cam(x, 0, z), top = cam(x, hgt, z);
        const proj = ped.map((p) => cam(p[0], p[1], p[2]));
        const half = (PIL / 2) * top.k * cam.params.scale;
        const xs = proj.map((q) => q.x).concat([top.x - half, top.x + half]);
        const ys = proj.map((q) => q.y).concat([top.y - half * 0.6]);
        Object.assign(s, { ped, px: top.x, py: top.y, bx: c0.x, by: c0.y, pz: c0.z, pw: PIL * c0.k * cam.params.scale, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
        tiles.push(s);
      });
    }
    const order = tiles.slice().sort((a, b) => b.pz - a.pz);
    const heads = lines.filter((l) => l.first).flatMap((l) => l.gs.map((g, k) => ({ id: g.id, ri: l.ri, k, of: l.gs.length, p: cam(-xr, 0, lineZ(l.ri) + (phone ? PED / 2 + 0.12 : 0)) })));
    return { W, H, phone, cam: cam.params, view, xr, zr, pz, hmax, vMax, vMin, scale, hFloor: H_FLOOR, sMax, near, far, stretch, margin, tiles, order, heads, lines: lines.length, measure, floor: floorPts.map((p) => cam(p[0], p[1], p[2])), rowQuads: lines.map((l) => [[-xr - 0.2, 0, lineZ(l.ri) + pz / 2 - 0.06], [xr + 0.2, 0, lineZ(l.ri) + pz / 2 - 0.06], [xr + 0.2, 0, lineZ(l.ri) - pz / 2 + 0.06], [-xr - 0.2, 0, lineZ(l.ri) - pz / 2 + 0.06]]) };
  }

  const mk = (w, hh) => { const cv = document.createElement("canvas"); cv.width = w; cv.height = hh; return cv; };
  function glowSprite(c, a0, a1) {
    const S = 64, cv = mk(S, S), g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, rgba(c, a0));
    gr.addColorStop(0.45, rgba(c, a1));
    gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    return cv;
  }

  const behind = (cols, own, z, box) => cols.some((c) => c.id !== own && c.z < z && c.box[0] < box[2] && box[0] < c.box[2] && c.box[1] < box[3] && box[1] < c.box[3]);
  function labeler(ctx, w, hh, out, cols) {
    const q = [];
    const hit = (a, b) => a[0] < b[2] + 3 && b[0] < a[2] + 3 && a[1] < b[3] + 2 && b[1] < a[3] + 2;
    return {
      add(text, x, y, align, prio, color, font, own) { q.push({ text, x, y, align, prio, color, font, own }); },
      free(box, over) {
        return q.every((it) => {
          if (!(it.prio > over)) return true;
          ctx.font = it.font;
          const tw = ctx.measureText(it.text).width, th = parseFloat((/([\d.]+)px/.exec(it.font) || [0, 11])[1]);
          const x0 = clamp(it.align === "center" ? it.x - tw / 2 : it.align === "right" ? it.x - tw : it.x, 3, Math.max(3, w - tw - 3));
          return ((it.own && it.own.alts) || [0]).every((dy) => { const yy = clamp(it.y + dy - th, 2, hh - th - 2); return !hit([x0, yy, x0 + tw, yy + th + 2], box); });
        });
      },
      flush(halo) {
        const kept = [];
        q.sort((a, b) => b.prio - a.prio);
        for (const it of q) {
          ctx.font = it.font;
          const tw = ctx.measureText(it.text).width, th = parseFloat((/([\d.]+)px/.exec(it.font) || [0, 11])[1]);
          let x0 = it.align === "center" ? it.x - tw / 2 : it.align === "right" ? it.x - tw : it.x;
          x0 = clamp(x0, 3, Math.max(3, w - tw - 3));
          const tie = it.own && it.own.tie;
          if (it.own && it.own.needs && !kept.some((k) => k.tie === tie)) { out.dropped.push(it.text); continue; }
          let box = null, y0 = 0;
          for (const dy of (it.own && it.own.alts) || [0]) {
            const yy = clamp(it.y + dy - th, 2, hh - th - 2), b = [x0, yy, x0 + tw, yy + th + 2];
            if (kept.some((k) => !(tie && k.tie === tie) && hit(k.box, b))) continue;
            if (it.own && it.own.id && behind(cols, it.own.id, it.own.z, b)) continue;
            box = b; y0 = yy;
            break;
          }
          if (!box) { out.dropped.push(it.text); continue; }
          kept.push({ box, tie });
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          ctx.lineJoin = "round";
          ctx.lineWidth = 3;
          ctx.strokeStyle = halo;
          ctx.strokeText(it.text, x0, y0 + th);
          ctx.fillStyle = it.color;
          ctx.fillText(it.text, x0, y0 + th);
          out.labels.push({ text: it.text, box, prio: it.prio, own: it.own && it.own.id, tie: tie || null });
        }
      },
    };
  }

  const ICE = UI.floes && document.body.dataset.lux === "1" ? UI.floes : null;

  function mount(host, opts = {}) {
    if (!host) return null;
    const prev = FLOORS.get(host);
    if (prev) prev.destroy();
    const RM = window.matchMedia("(prefers-reduced-motion: reduce)");
    const S = { alerts: null, st: { state: "pending", reason: "Reading the flagged windows." }, universe: opts.universe, funds: opts.funds || null };
    const fromHash = () => { const m = /basis=(flagged|session)/.exec(location.hash); return m ? m[1] : null; };
    let M = null, SC = null, W = 0, H = 0, dpr = 1, sel = null, hover = null, paints = 0, dead = false, measure = "premium", yaw = null, pitch = null, wide = false, LAB = { labels: [], dropped: [] };
    let basis = fromHash() || "session";
    let scaleId = /scale=linear/.test(location.hash) ? "linear" : "log";
    let TOK = null, SHADOW = null;
    const glows = new Map();
    const tokens = () => {
      const cs = getComputedStyle(host);
      const get = (k, d) => cs.getPropertyValue(k).trim() || d;
      TOK = {
        up: parseColor(get("--up-mark", "#24ae56")), down: parseColor(get("--down-mark", "#e54c4a")), blue: parseColor(get("--accent", "#4ea2ff")), slate: parseColor(get("--label-3", "#8a93a6")),
        strong: get("--label-1", "#f5f5f7"), body: get("--label-2", "#b4b9c6"), faint: get("--label-3", "#8a93a6"), surface: parseColor(get("--surface-2", "#131722")), halo: get("--surface-1", "#0d1017"),
      };
      glows.clear();
    };
    const colorOf = (s) => {
      const t = M.tiles.find((x) => x.id === s.id);
      if (!t || !t.lean || t.lean.cat === "level") return TOK.slate;
      return mix(TOK.slate, t.lean.cat === "up" ? TOK.up : TOK.down, LEAN_TINT + (1 - LEAN_TINT) * Math.sqrt(clamp(Math.abs(t.lean.ratio) / LEAN_FULL, 0, 1)));
    };
    const glowFor = (c) => { const k = rgb(c); if (!glows.has(k)) glows.set(k, glowSprite(c, 0.7, 0.22)); return glows.get(k); };

    const canvas = h("canvas", { class: "mk-fl-c", role: "img", "aria-label": "The trading floor" });
    const hits = h("div", { class: "mk-fl-hits" });
    const stage = h("div", { class: "mk-fl-stage" }, canvas, hits);
    const side = h("div", { class: "mk-fl-side", hidden: "" });
    const read = h("p", { class: "mk-fl-read", role: "status", "aria-live": "polite", "aria-atomic": "true" });
    const legend = h("p", { class: "mk-fl-leg" },
      h("span", { class: "mk-fl-k", "data-k": "down" }, "Bearish"), h("span", { class: "mk-fl-k", "data-k": "ramp", "aria-hidden": "true" }), h("span", { class: "mk-fl-k", "data-k": "up" }, "Bullish"), h("span", { class: "mk-fl-conv" }, "by convention, a stronger tint for a larger lead"), h("span", { class: "mk-fl-heights" }));
    const scaleBtn = h("button", { type: "button", class: "mk-fl-tb mk-fl-sc" });
    const note = h("p", { class: "mk-fl-note" });
    const fullNote = h("p", { class: "mk-fl-fn" });
    const empty = h("p", { class: "mk-fl-empty" });
    const tables = h("div", { class: "mk-fl-tables", hidden: "" });
    const dlg = h("dialog", { class: "nm-dlg mk-fl-dlg", "aria-labelledby": "mkFloorDlgT" });
    const tableBtn = h("button", { type: "button", class: "mk-fl-tb", "aria-haspopup": "dialog" }, "Tables: the classes and their names");
    const recentre = h("button", { type: "button", class: "mk-fl-tb mk-fl-rc" }, "Recentre");
    const details = h("div", { class: "mk-fl-d" }, tableBtn, recentre);
    const main = h("div", { class: "mk-fl-main" }, stage, side);
    const wrap = h("div", { class: "mk-fl", "data-state": "pending" }, read, main, empty, legend, note, details, tables, dlg);
    host.replaceChildren(wrap);
    const segHost = (host.closest(".mk-mod") && host.closest(".mk-mod").querySelector(".mk-segc")) || null;
    const subEl = host.closest(".mk-mod") ? host.closest(".mk-mod").querySelector("#mkFloorSub") : null;
    const seg = UI.segmented("Height", MEASURES.map((m) => ({ label: m.label })), (i) => { measure = MEASURES[i].id; relayout(); }, 0);
    let basisSeg = null, basisKey = "";
    const segBox = segHost || h("div", { class: "mk-segc" });
    if (!segHost) wrap.insertBefore(segBox, wrap.firstChild);
    const mountSegs = () => {
      for (const c of [...segBox.children]) if (c !== seg && c !== basisSeg) c.remove();
      if (basisSeg && basisSeg.parentNode !== segBox) segBox.prepend(basisSeg);
      if (seg.parentNode !== segBox) segBox.append(seg);
    };
    mountSegs();
    const setHash = () => {
      try {
        const keep = /view=([a-z]+)/.exec(location.hash);
        if (keep && keep[1] !== "floor") return;
        history.replaceState(null, "", "#view=floor&basis=" + basis + (scaleId === "linear" ? "&scale=linear" : ""));
      } catch (error) { void error; }
    };
    const paintBasis = () => {
      if (!M || !M.fundsOn) { basisSeg = null; basisKey = ""; mountSegs(); return; }
      const off = !M.funds;
      const items = BASES.map((b) => ({ label: b.label, disabled: b.id === "session" && off, title: b.id === "session" && off ? (M.fundsWhy === "off" ? FUND_WHY.off : "Whole-session activity was not read tonight.") : null }));
      const at = BASES.findIndex((b) => b.id === M.basis), key = JSON.stringify(items);
      if (basisSeg && key === basisKey) { basisSeg.pick(at); return; }
      basisKey = key;
      basisSeg = UI.segmented("Basis", items, (i) => { basis = BASES[i].id; setHash(); rebuild(); }, at);
      mountSegs();
    };
    tableBtn.addEventListener("click", () => {
      const close = h("button", { type: "button", class: "nm-link", onclick: () => dlg.close() }, "Close");
      tables.hidden = false;
      dlg.replaceChildren(h("div", { class: "nm-dg" }, h("h3", { id: "mkFloorDlgT" }, "The floor's classes and names"), h("p", { class: "mk-fl-fn" }, fullNote.textContent), h("div", { class: "nm-dtw" }, tables), h("div", { class: "nm-dx" }, close)));
      if (typeof dlg.showModal === "function") dlg.showModal();
    });
    dlg.addEventListener("close", () => { tables.hidden = true; wrap.insertBefore(tables, dlg); });
    const ctx = canvas.getContext("2d");
    const meas = () => MEASURES.find((m) => m.id === measure);
    const tileOf = (id) => M && M.tiles.find((t) => t.id === id);
    const groupOf = (t) => M.groups.find((g) => g.id === t.group);

    const volText = (t) => (t.volN ? "volume " + F.num(t.vol) + " contracts" + (t.volN < t.n ? " from " + t.volN + " of " + t.n + " windows" : "") : "volume " + DASH + " (no contract count carried)");
    const sp = (v) => (v > 0 ? "+" : "") + F.pct(v, 1);
    const leanWord = (t) => (t.lean ? LEAN_WORD[t.lean.cat] + ", " + sp(t.lean.ratio) + " of the premium with a side" + (isNum(t.lean.cover) ? " (" + F.pct(t.lean.cover, 0) + " sided)" : "") : DASH + (t.leanWhy ? " " + LEAN_WHY[t.leanWhy] : ""));
    const boundText = (t) => (t.bounds && t.lean && t.lean.cover !== null && t.lean.cover < 1 ? "if the rest went either way, " + sp(t.bounds[0]) + " to " + sp(t.bounds[1]) + " of all its premium" : "");
    const shortLean = (t) => (t.lean ? LEAN_WORD[t.lean.cat] + " " + sp(t.lean.ratio) : DASH + (t.leanWhy === "rest" ? " no side reported" : t.leanWhy ? " no side carried" : ""));
    const leanText = (t) => (t.n ? "net lean " + moneyS(t.net) + ", " + leanWord(t) : "");
    const topText = (t) => (t.top.length ? "top names " + t.top.map((x) => x.t + " " + money(x.prem)).join(", ") : "no names");
    const stampText = () => {
      if (!M.fundsOn) return "";
      if (M.basis === "flagged") return "Flagged windows";
      if (!M.funds) return "";
      const at = M.funds.readAt, on = ICE && at ? F.trtDay(at) : null, said = on ? (on === M.funds.session ? "" : F.day(on) + " ") + F.time(at) : at ? F.when(at, Date.now()) : null, read = said ? MID + "read " + said : "";
      return (M.funds.previous ? "Previous session" : "Session") + MID + (ICE ? F.day(M.funds.session) : M.funds.session) + read;
    };
    const srcText = (x) => x.src.map((k) => SRC_WORD[k] || k).join(" and ");
    const metaText = (t) => {
      const m = M.funds && t.tickers.length === 1 && M.funds.meta ? M.funds.meta[t.tickers[0]] : null;
      if (!m) return "";
      const bits = [];
      if (m.issuer) bits.push(m.issuer);
      if (isNum(m.n)) bits.push(F.num(m.n) + " holdings");
      if (Array.isArray(m.sec) && m.sec.length) bits.push("top sectors " + m.sec.map((x) => x[0] + " " + F.pct(x[1], 0)).join(", "));
      if (Array.isArray(m.ctry) && m.ctry.length) bits.push("top countries " + m.ctry.map((x) => x[0] + " " + F.pct(x[1], 0)).join(", "));
      if (m.flow && isNum(m.flow.sh)) bits.push((m.flow.sh >= 0 ? "net creations " + F.num(m.flow.sh) : "net redemptions " + F.num(-m.flow.sh)) + " shares on " + m.flow.d);
      return bits.join(MID);
    };
    const missBit = (x) => (x.of > 1 ? x.read + " of " + x.of + " funds read" + (x.whys.length ? ", missing " + x.whys.map((w) => w[0]).join(", ") : "") : "");
    const aliasBit = (x) => x.alias.map((a) => a[0] + " counted under " + a[1]).join(", ");
    const sessionSentence = (t) => {
      const x = t.sess, g = groupOf(t);
      const head = t.label + (t.sub && t.sub !== t.label ? " (" + t.sub + ")" : "") + MID + g.label + MID + stampText();
      if (!x || !x.read) return [head, DASH + " " + whyNull(t, "premium"), aliasBit(x || { alias: [] })].filter(Boolean).join(MID);
      return [head,
        x.premN ? money(x.prem) + " premium" + (isNum(t.share) ? " (" + F.pct(t.share, 1) + (M.market !== null && M.over === null ? " of the market's premium)" : " of the floor's premium)") : "") : "premium " + DASH,
        x.names ? F.num(x.names) + " names" : "",
        x.volN ? F.num(x.vol) + " contracts" + (x.volPart ? " from " + F.num(x.volPart) + " of " + F.num(x.names) + " names" : "") : "volume " + DASH + (x.rest ? " " + whyNull(t, "volume") : ""),
        x.netN ? "net lean " + moneyS(x.net) + ", " + leanWord(t) : x.rest ? DASH + " " + LEAN_WHY.rest : "net lean " + DASH,
        boundText(t),
        srcText(x), missBit(x), aliasBit(x),
        x.partial.length ? x.partial.join(", ") + (x.partial.length > 1 ? " lack" : " lacks") + " a figure" : "",
        t.tickers.length > 1 && t.top.length ? "top funds " + t.top.map((y) => y.t + " " + money(y.prem)).join(", ") : "",
        metaText(t)].filter(Boolean).join(MID);
    };
    const flaggedSentence = (t) => {
      const g = groupOf(t);
      const cap = M.fundsOn && t.sess && !t.n ? MID + "Session " + (t.sess.premN ? money(t.sess.prem) : DASH + " " + whyNull({ ...t, basis: "session" }, "premium")) : "";
      if (!t.n) return t.label + MID + g.label + MID + DASH + " no flagged window this session" + cap + (M.fundsOn ? MID + stampText() : "");
      return t.label + (t.sub && t.sub !== t.label ? " (" + t.sub + ")" : "") + MID + g.label + MID + money(t.prem) + " flagged" + (isNum(t.share) ? " (" + F.pct(t.share, 1) + " of all)" : "") + MID + volText(t) + MID + leanText(t) + MID + topText(t) + (M.fundsOn ? MID + stampText() : "");
    };
    const tileSentence = (t) => (t.basis === "session" ? sessionSentence(t) : flaggedSentence(t));
    const shortSentence = (t) => {
      if (t.basis === "session") {
        const x = t.sess;
        return x && x.read ? t.label + MID + (x.premN ? money(x.prem) : DASH) + MID + (x.volN ? F.num(x.vol) + " contracts" : "volume " + DASH) + MID + shortLean(t) : t.label + MID + DASH + " " + whyNull(t, "premium");
      }
      return t.n ? t.label + MID + money(t.prem) + (isNum(t.share) ? " (" + F.pct(t.share, 0) + ")" : "") + MID + (t.volN ? F.num(t.vol) + " contracts" : "volume " + DASH) + MID + shortLean(t) : t.label + MID + DASH + " no flagged window" + (M.fundsOn && t.sess ? MID + "Session " + (t.sess.premN ? money(t.sess.prem) : DASH) : "");
    };
    const groupSentence = (g) => {
      if (M.basis === "session") return g.label + MID + (g.n ? money(g.prem) + " in the session" + (isNum(g.share) ? " (" + F.pct(g.share, 1) + (M.market !== null && M.over === null ? " of the market's premium)" : " of the floor's premium)") : "") + MID + (g.vol === null ? "volume " + DASH : "volume " + F.num(g.vol) + " contracts") : DASH + " nothing read");
      return g.label + MID + (g.n ? money(g.prem) + " flagged" + (isNum(g.share) ? " (" + F.pct(g.share, 1) + " of all)" : "") + MID + (g.vol === null ? "volume " + DASH : "volume " + F.num(g.vol) + " contracts") : DASH + " no flagged window");
    };
    const topGroup = () => M.groups.filter((g) => g.n && g.id !== "rest").sort((a, b) => b.prem - a.prem)[0];
    const leader = () => M.tiles.filter((t) => t.group !== "rest" && isNum(valueOf(t, measure))).sort((a, b) => Math.abs(valueOf(b, measure)) - Math.abs(valueOf(a, measure)) || (a.id < b.id ? -1 : 1))[0] || null;
    const sentence = () => {
      if (!M || !M.count) return "";
      const t = hover || sel;
      if (t) return W < 640 ? shortSentence(t) : tileSentence(t);
      const best = topGroup();
      const l = leader();
      if (W < 640 && M.fundsOn && M.basis === "session" && M.funds) {
        return (M.funds.previous ? "Previous session" : "Session") + MID + (ICE ? F.day(M.funds.session) : M.funds.session) + (M.funds.fallback ? MID + "sector funds only" : "") + ". " + (best ? "Most premium: " + best.label + MID + money(best.prem) + "." : "");
      }
      const fl = W < 640 && M.basis !== "session" ? " flagged" : "";
      const rc = M.basis === "session" && M.rest && M.market > 0 ? " " + money(M.rest) + " (" + F.pct(M.rest / M.market, 0) + ") is in names no class read." : "";
      const top = l ? "Largest class: " + l.label + MID + (measure === "volume" ? F.num(valueOf(l, measure)) + " contracts" + fl : measure === "lean" ? "net lean " + moneyS(valueOf(l, measure)) : money(valueOf(l, measure)) + fl) + "." : "";
      return W < 640 && top ? top : (best ? "Most premium: " + groupSentence(best) + ". " : "") + (W < 640 ? "" : top + rc);
    };
    let plate = null, readEl = null;
    const paintRead = () => {
      const s = sentence();
      if (read.textContent !== s) read.textContent = s;
      if (ICE && SC && M) ICE.readout(readEl, M, SC, hover || sel, hover ? plate : null, { stamp: M.funds && M.basis === "session" && M.funds.readAt ? F.time(M.funds.readAt) : null });
    };

    const iceSaid = () => {
      const l = leader();
      return SC.count + " classes as sheets of ice, " + (measure === "volume" ? F.num(SC.total) + " contracts" : money(SC.total) + (measure === "lean" ? " of net lean, signs ignored," : "")) + " in all. Area is " + (M.basis === "session" ? meas().nounS : meas().noun) + (l ? "; the largest is " + l.label : "") + ". " + (measure === "premium" ? "Cracks mark the largest names. " : "") + "The tables list every class.";
    };
    function describe() {
      if (M && M.basis === "session") {
        const bestS = topGroup();
        const lS = leader();
        return M.tiles.length + " classes on " + M.groups.length + " rows, " + M.count + " with a whole-session figure, " + money(M.total) + " of premium on the floor. " + (bestS ? bestS.label + " draws the most, " + money(bestS.prem) + ". " : "") + "Pillar height is " + meas().nounS + ", one scale" + (lS ? ", the largest class " + lS.label : "") + ". " + stampText() + ". The tables list every class and its funds.";
      }
      if (!M || !M.count) return "The floor has no flagged windows to draw.";
      const best = topGroup();
      const l = leader();
      return M.tiles.length + " classes on " + M.groups.length + " rows, " + M.count + " flagged windows, " + money(M.total) + ". " + (best ? best.label + " draws the most premium, " + money(best.prem) + ". " : "") + "Pillar height is " + meas().noun + ", one scale" + (l ? ", the tallest " + l.label : "") + ". The tables list every class and its names.";
    }

    function paintSessionTables() {
      const th = (t, c) => h("th", { scope: "col", class: c || null }, t);
      const cell = (txt, why) => h("td", { class: "c-num", title: why || null }, txt);
      const premOf = (t) => (t.vals.premium === null ? -1 : t.vals.premium);
      const ranked = M.tiles.slice().sort((a, b) => premOf(b) - premOf(a) || (a.id < b.id ? -1 : 1));
      const classes = h("table", { class: "mk-tbl mk-fl-t" }, h("caption", null, "Classes ranked by whole-session premium, with volume in contracts and lean by convention"),
        h("thead", null, h("tr", null, th("Class"), th("Group"), th("Premium", "c-num"), th("Share", "c-num"), th("Volume", "c-num"), th("Net lean", "c-num"), th("Read", "c-num"))),
        h("tbody", null, ranked.map((t) => h("tr", { "data-id": t.id }, h("th", { scope: "row" }, nameOf(t)), h("td", null, groupOf(t).label),
          cell(t.vals.premium === null ? DASH : money(t.vals.premium), t.vals.premium === null ? whyNull(t, "premium") : null), cell(isNum(t.share) ? F.pct(t.share, 1) : DASH),
          cell(t.vals.volume === null ? DASH : F.num(t.vals.volume), t.vals.volume === null ? whyNull(t, "volume") : null),
          cell(t.vals.lean === null ? DASH : moneyS(t.vals.lean), t.vals.lean === null ? (t.leanWhy ? LEAN_WHY[t.leanWhy] : whyNull(t, "lean")) : null), cell(!t.sess ? DASH : t.sess.rest ? DASH : t.sess.names ? F.num(t.sess.names) + " names" : t.sess.read + " of " + t.sess.of + " funds")))));
      const funds = M.tiles.flatMap((t) => (t.sess ? t.sess.tickers.filter((x) => !x.alias).map((x) => ({ ...x, cls: t })) : []));
      const readF = funds.filter((x) => x.r).sort((a, b) => (isNum(b.prem) ? b.prem : -1) - (isNum(a.prem) ? a.prem : -1) || (a.t < b.t ? -1 : 1)).slice(0, 40);
      const gone = funds.filter((x) => !x.r);
      const flagOf = (x) => { const nm = x.cls.names.get(x.t); return nm ? money(nm.prem) : DASH; };
      const fundT = h("table", { class: "mk-tbl mk-fl-t" }, h("caption", null, "The names with the most whole-session premium, beside their flagged premium"),
        h("thead", null, h("tr", null, th("Name"), th("Class"), th("Premium", "c-num"), th("Volume", "c-num"), th("Net lean", "c-num"), th("Flagged", "c-num"))),
        h("tbody", null, readF.concat(gone).map((x) => h("tr", { "data-t": x.t }, h("th", { scope: "row" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(x.t) }, x.t)), h("td", null, x.cls.label),
          x.r ? cell(isNum(x.prem) ? money(x.prem) : DASH) : cell(DASH, FUND_WHY[x.why]), x.r ? cell(isNum(x.vol) ? F.num(x.vol) : DASH) : cell(DASH, FUND_WHY[x.why]),
          x.r ? cell(isNum(x.net) ? moneyS(x.net) : DASH) : cell(DASH, FUND_WHY[x.why]), cell(flagOf(x))))));
      tables.replaceChildren(classes, fundT);
    }

    function paintTables() {
      if (!M) { tables.replaceChildren(); return; }
      if (M.basis === "session") { paintSessionTables(); return; }
      const th = (t, c) => h("th", { scope: "col", class: c || null }, t);
      const cell = (txt, why) => h("td", { class: "c-num", title: why || null }, txt);
      const ranked = M.tiles.slice().sort((a, b) => b.prem - a.prem || (a.id < b.id ? -1 : 1));
      const classes = h("table", { class: "mk-tbl mk-fl-t" }, h("caption", null, "Classes ranked by flagged premium, with volume in contracts and lean by convention"),
        h("thead", null, h("tr", null, th("Class"), th("Group"), th("Premium", "c-num"), th("Share", "c-num"), th("Volume", "c-num"), th("Net lean", "c-num"), th("Windows", "c-num"))),
        h("tbody", null, ranked.map((t) => h("tr", { "data-id": t.id }, h("th", { scope: "row" }, nameOf(t)), h("td", null, groupOf(t).label),
          cell(t.n ? money(t.prem) : DASH, t.n ? null : whyNull(t, "premium")), cell(isNum(t.share) ? F.pct(t.share, 1) : DASH), cell(t.volN ? F.num(t.vol) : DASH, t.volN ? null : whyNull(t, "volume")),
          cell(t.n ? moneyS(t.net) : DASH, t.n ? null : whyNull(t, "lean")), cell(String(t.n))))));
      const names = M.tiles.flatMap((t) => t.nameList.map((x) => ({ ...x, cls: t }))).sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1)).slice(0, 40);
      const nameT = h("table", { class: "mk-tbl mk-fl-t" }, h("caption", null, "The " + names.length + " names with the most flagged premium"),
        h("thead", null, h("tr", null, th("Name"), th("Class"), th("Premium", "c-num"), th("Volume", "c-num"), th("Lean"))),
        h("tbody", null, names.map((x) => h("tr", { "data-t": x.t }, h("th", { scope: "row" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(x.t) }, x.t)), h("td", null, nameOf(x.cls)), cell(money(x.prem)), cell(x.volN ? F.num(x.vol) : DASH),
          h("td", { "data-lean": x.lean ? x.lean.cat : "none", title: x.lean ? null : LEAN_WHY[leanWhyOf(x.prem, x.up + x.down)] || null }, x.lean ? LEAN_WORD[x.lean.cat] : DASH)))));
      tables.replaceChildren(classes, nameT);
    }

    function paintSessionSide(rowsFit) {
      const rowsN = Math.max(3, rowsFit);
      if (sel) {
        const g = groupOf(sel);
        side.append(h("div", { class: "mk-fl-sh" }, h("h3", null, sel.label), h("button", { type: "button", class: "mk-fl-x", onclick: () => select(null) }, "Back to classes")), h("p", { class: "mk-fl-ss" }, g.label + MID + (sel.vals.premium === null ? DASH : money(sel.vals.premium)) + MID + stampText()));
        const rowsAll = sel.sess ? sel.sess.tickers : [];
        if (sel.sess && sel.sess.rest) { side.append(h("p", { class: "mk-fl-sn" }, "The feed's own market total for the session, less every class drawn: names and funds below the sweep's reach. " + LEAN_WHY.rest)); return; }
        if (!rowsAll.length) { side.append(h("p", { class: "mk-fl-sn" }, whyNull(sel, "premium"))); return; }
        side.append(h("div", { class: "mk-fl-lh", role: "none" }, h("span", null, sel.sess && sel.sess.names ? "Name" : "Fund"), h("span", null, "Session"), h("span", null, "Flagged")));
        const list = h("ol", { class: "mk-fl-list" });
        const flagOf = (t) => { const nm = sel.names.get(t); return nm ? money(nm.prem) : DASH; };
        rowsAll.slice(0, rowsN).forEach((x) => {
          if (x.alias) { list.append(h("li", { "data-lean": "none" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(x.t) }, x.t), h("span", { class: "mk-fl-v" }, "Counted under " + x.alias), h("span", { class: "mk-fl-p" }, flagOf(x.t)))); return; }
          if (!x.r) { list.append(h("li", { "data-lean": "none" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(x.t) }, x.t), h("span", { class: "mk-fl-v", title: FUND_WHY[x.why] }, DASH), h("span", { class: "mk-fl-p" }, flagOf(x.t)))); return; }
          const v = measure === "volume" ? x.vol : measure === "lean" ? x.net : x.prem;
          const ln = isNum(x.gross) && x.gross > 0 && isNum(x.net) ? leanOf(x.net, x.prem, x.gross) : null;
          list.append(h("li", { "data-lean": ln ? ln.cat : "none" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(x.t) }, x.t), h("span", { class: "mk-fl-v" }, !isNum(v) ? DASH : measure === "volume" ? F.num(v) : measure === "lean" ? moneyS(v) : money(v)), h("span", { class: "mk-fl-p" }, flagOf(x.t))));
        });
        side.append(list);
        if (rowsAll.length > rowsN) side.append(h("p", { class: "mk-fl-sn" }, "+" + (rowsAll.length - rowsN) + " more in the tables"));
        if (sel.sess && sel.sess.names && sel.sess.names > rowsAll.length) side.append(h("p", { class: "mk-fl-sn" }, "The largest " + rowsAll.length + " of " + F.num(sel.sess.names) + " names."));
        const miss = sel.sess ? missBit(sel.sess) : "";
        if (miss) side.append(h("p", { class: "mk-fl-sn" }, miss + "."));
        const meta = metaText(sel);
        if (meta) side.append(h("p", { class: "mk-fl-sn" }, meta + "."));
        return;
      }
      side.append(h("div", { class: "mk-fl-sh" }, h("h3", null, "Classes by session " + (measure === "volume" ? "volume" : measure === "lean" ? "net lean" : "premium"))));
      const rank = M.tiles.filter((t) => isNum(valueOf(t, measure))).sort((a, b) => (a.group === "rest") - (b.group === "rest") || Math.abs(valueOf(b, measure)) - Math.abs(valueOf(a, measure)) || (a.id < b.id ? -1 : 1));
      const ordered = rank.concat(M.tiles.filter((t) => !isNum(valueOf(t, measure))));
      const rowsR = Math.max(3, rowsFit - 1);
      side.append(h("div", { class: "mk-fl-lh", role: "none" }, h("span", null, "Class"), h("span", null, meas().label), h("span", { title: "Share of premium" }, measure === "premium" ? "Share" : "Prem. %")));
      const list = h("ol", { class: "mk-fl-list" });
      ordered.slice(0, rowsR).forEach((t) => {
        const v = valueOf(t, measure);
        list.append(h("li", { "data-lean": t.lean ? t.lean.cat : "none" }, h("button", { type: "button", class: "mk-fl-pick", "data-id": t.id, onclick: () => select(t) }, nameOf(t)), h("span", { class: "mk-fl-v", title: isNum(v) ? null : whyNull(t, measure) }, !isNum(v) ? DASH : measure === "volume" ? F.num(v) : measure === "lean" ? moneyS(v) : money(v)), h("span", { class: "mk-fl-p" }, isNum(t.share) ? F.pct(t.share, 0) : DASH)));
      });
      side.append(list);
      const left = M.tiles.length - Math.min(rowsR, ordered.length);
      if (left > 0) side.append(h("p", { class: "mk-fl-sn" }, "+" + left + " more in the tables"));
    }

    function paintSide(rowsFit) {
      if (ICE && M && SC && wide) {
        side.hidden = false;
        readEl = ICE.side(side, SC, M, { sel, hover: (t) => { hover = t; plate = null; paint(); paintRead(); }, pick: (t) => select(sel && sel.id === t.id ? null : t) });
        paintRead();
        return;
      }
      readEl = null;
      side.replaceChildren();
      if (!M || !wide) { side.hidden = true; return; }
      side.hidden = false;
      if (M.basis === "session") { paintSessionSide(rowsFit); return; }
      const rowsN = Math.max(3, rowsFit);
      if (sel) {
        const g = groupOf(sel);
        side.append(h("div", { class: "mk-fl-sh" }, h("h3", null, sel.label), h("button", { type: "button", class: "mk-fl-x", onclick: () => select(null) }, "Back to classes")), h("p", { class: "mk-fl-ss" }, g.label + MID + (sel.n ? money(sel.prem) : DASH)));
        if (!sel.n) { side.append(h("p", { class: "mk-fl-sn" }, "No window of this class was flagged this session.")); return; }
        const list = h("ol", { class: "mk-fl-list" });
        sel.nameList.slice(0, rowsN).forEach((x) => list.append(h("li", { "data-lean": x.lean ? x.lean.cat : "none" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(x.t) }, x.t), h("span", { class: "mk-fl-v" }, money(x.prem)), h("span", { class: "mk-fl-p" }, F.pct(x.prem / sel.prem, 0)))));
        side.append(list);
        if (sel.nameList.length > rowsN) side.append(h("p", { class: "mk-fl-sn" }, "+" + (sel.nameList.length - rowsN) + " more in the tables"));
        return;
      }
      side.append(h("div", { class: "mk-fl-sh" }, h("h3", null, "Classes by " + (measure === "volume" ? "volume" : measure === "lean" ? "net lean" : "premium"))));
      const rank = M.tiles.filter((t) => isNum(valueOf(t, measure))).sort((a, b) => Math.abs(valueOf(b, measure)) - Math.abs(valueOf(a, measure)) || (a.id < b.id ? -1 : 1));
      const rows = rank.concat(M.tiles.filter((t) => !isNum(valueOf(t, measure))));
      const rowsR = Math.max(3, rowsFit - 1);
      side.append(h("div", { class: "mk-fl-lh", role: "none" }, h("span", null, "Class"), h("span", null, meas().label), h("span", { title: "Share of premium" }, measure === "premium" ? "Share" : "Prem. %")));
      const list = h("ol", { class: "mk-fl-list" });
      rows.slice(0, rowsR).forEach((t) => {
        const v = valueOf(t, measure);
        list.append(h("li", { "data-lean": t.lean ? t.lean.cat : "none" }, h("button", { type: "button", class: "mk-fl-pick", "data-id": t.id, onclick: () => select(t) }, nameOf(t)), h("span", { class: "mk-fl-v", title: isNum(v) ? null : whyNull(t, measure) }, !isNum(v) ? (t.n ? DASH : "none flagged") : measure === "volume" ? F.num(v) : measure === "lean" ? moneyS(v) : money(v)), h("span", { class: "mk-fl-p" }, isNum(t.share) ? F.pct(t.share, 0) : DASH)));
      });
      side.append(list);
      const left = rows.length - Math.min(rowsR, rows.length);
      if (left > 0) side.append(h("p", { class: "mk-fl-sn" }, "+" + left + " more in the tables"));
    }

    function size() {
      W = Math.max(200, Math.floor(stage.clientWidth));
      H = Math.max(160, Math.floor(stage.clientHeight));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
    }

    const poly = (cam, pts) => { ctx.beginPath(); pts.forEach((p, i) => { const q = cam(p[0], p[1], p[2]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.closePath(); };
    const polyQ = (qs) => { ctx.beginPath(); qs.forEach((q, i) => { if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.closePath(); };
    const LDIR = [-0.55, 0.62, -0.56];

    function pillar(cam, s, c, al, hot) {
      const x0 = s.x - PIL / 2, x1 = s.x + PIL / 2, z0 = s.z - PIL / 2, z1 = s.z + PIL / 2, hh = s.h;
      const faces = [
        { n: [0, 0, -1], v: [[x0, 0, z0], [x1, 0, z0], [x1, hh, z0], [x0, hh, z0]] },
        { n: [0, 0, 1], v: [[x1, 0, z1], [x0, 0, z1], [x0, hh, z1], [x1, hh, z1]] },
        { n: [-1, 0, 0], v: [[x0, 0, z1], [x0, 0, z0], [x0, hh, z0], [x0, hh, z1]] },
        { n: [1, 0, 0], v: [[x1, 0, z0], [x1, 0, z1], [x1, hh, z1], [x1, hh, z0]] },
      ];
      for (const f of faces) { const q = f.v.map((p) => cam(p[0], p[1], p[2])); f.q = q; f.zc = (q[0].z + q[1].z + q[2].z + q[3].z) / 4; f.d = f.n[0] * LDIR[0] + f.n[2] * LDIR[2]; }
      faces.sort((a, b) => b.zc - a.zc);
      const rim = mix(c, WHITE, 0.6);
      for (const f of faces) {
        const shade = clamp(0.64 + 0.5 * f.d, 0.3, 1);
        const fc = mix(c, BLACK, 1 - shade);
        const gr = ctx.createLinearGradient(0, f.q[3].y, 0, f.q[0].y);
        gr.addColorStop(0, rgba(mix(fc, WHITE, 0.16), 0.9 * al));
        gr.addColorStop(1, rgba(mix(fc, BLACK, 0.35), 0.62 * al));
        polyQ(f.q);
        ctx.fillStyle = gr;
        ctx.fill();
        if (f.d > 0.2 && hh > 0.12) {
          const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
          const bl = lerp(f.q[0], f.q[1], 0.14), br = lerp(f.q[0], f.q[1], 0.3), tl = lerp(f.q[3], f.q[2], 0.14), tr = lerp(f.q[3], f.q[2], 0.3);
          const sp = ctx.createLinearGradient(0, bl.y, 0, tl.y);
          sp.addColorStop(0, rgba(WHITE, 0));
          sp.addColorStop(0.35, rgba(WHITE, 0.34 * al));
          sp.addColorStop(1, rgba(WHITE, 0.08 * al));
          polyQ([bl, br, tr, tl]);
          ctx.fillStyle = sp;
          ctx.fill();
        }
        polyQ(f.q);
        ctx.strokeStyle = rgba(rim, 0.5 * al);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      const top = [[x0, hh, z0], [x1, hh, z0], [x1, hh, z1], [x0, hh, z1]].map((p) => cam(p[0], p[1], p[2]));
      polyQ(top);
      const tg = ctx.createLinearGradient(top[0].x, top[0].y, top[2].x, top[2].y);
      tg.addColorStop(0, rgba(mix(c, WHITE, 0.62), al));
      tg.addColorStop(1, rgba(mix(c, WHITE, 0.22), al));
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = rgba(rim, (hot ? 1 : 0.85) * al);
      ctx.lineWidth = hot ? 1.6 : 1;
      ctx.stroke();
    }

    function paint() {
      if (dead || !ctx) return;
      paints++;
      if (ICE) { if (SC) ICE.paint(canvas, ctx, SC, { sel: sel && sel.id, hover: hover && hover.id }); return; }
      if (!TOK) tokens();
      if (!SHADOW) SHADOW = glowSprite(BLACK, 1, 0.5);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!SC) return;
      const cols = [];
      LAB = { labels: [], dropped: [], cols };
      const lab = labeler(ctx, W, H, LAB, cols);
      const cam = camera(SC.cam);
      for (const s of SC.tiles) if (s.v !== null && s.h > 0) {
        const box = [1e9, 1e9, -1e9, -1e9];
        for (let k = 0; k < 8; k++) {
          const p = cam(s.x + (k & 1 ? PIL : -PIL) / 2, k & 2 ? s.h : 0, s.z + (k & 4 ? PIL : -PIL) / 2);
          box[0] = Math.min(box[0], p.x); box[1] = Math.min(box[1], p.y); box[2] = Math.max(box[2], p.x); box[3] = Math.max(box[3], p.y);
        }
        cols.push({ id: s.id, z: s.pz, box });
      }
      const phone = SC.phone;
      const fl = SC.floor;
      const ctr = cam(0, 0, 0);
      const R = Math.max(W, H) * 0.62;
      polyQ(fl);
      const pool = ctx.createRadialGradient(ctr.x, ctr.y, 0, ctr.x, ctr.y, R);
      pool.addColorStop(0, rgba(mix(TOK.surface, TOK.blue, 0.22), 1));
      pool.addColorStop(0.55, rgba(mix(TOK.surface, TOK.blue, 0.07), 1));
      pool.addColorStop(1, rgba(TOK.surface, 1));
      ctx.fillStyle = pool;
      ctx.fill();
      ctx.strokeStyle = rgba(mix(TOK.blue, WHITE, 0.3), 0.3);
      ctx.lineWidth = 1;
      ctx.stroke();
      for (const rq of SC.rowQuads) {
        poly(cam, rq);
        ctx.fillStyle = rgba(TOK.blue, 0.05);
        ctx.fill();
        ctx.strokeStyle = rgba(TOK.blue, 0.16);
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      const gx0 = -SC.xr - 0.3, gx1 = SC.xr + 0.3, gz0 = -SC.zr, gz1 = SC.zr;
      ctx.lineWidth = 0.7;
      for (let x = Math.ceil(gx0 * 2) / 2; x <= gx1 + 1e-9; x += 0.5) {
        const a = cam(x, 0, gz0), b = cam(x, 0, gz1);
        ctx.strokeStyle = rgba(mix(TOK.blue, WHITE, 0.35), 0.2 * fogOf((a.z + b.z) / 2, SC.near, SC.far, 0.35) * (Math.abs(x % 1) < 1e-6 ? 1 : 0.55));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let z = gz0; z <= gz1 + 1e-9; z += 0.5) {
        const a = cam(gx0, 0, z), b = cam(gx1, 0, z);
        ctx.strokeStyle = rgba(mix(TOK.blue, WHITE, 0.35), 0.22 * fogOf((a.z + b.z) / 2, SC.near, SC.far, 0.35) * (Math.abs(z % 1.5) < 1e-6 ? 1 : 0.55));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      const dim = Boolean(sel || hover);
      const hotOf = (s) => (sel && sel.id === s.id) || (hover && hover.id === s.id);
      for (const s of SC.order) {
        const t = tileOf(s.id), c = colorOf(s), hot = hotOf(s), fog = fogOf(s.pz, SC.near, SC.far, 0.55), al = fog * (dim && !hot ? 0.45 : 1);
        const sh = s.stripe === null ? 0 : s.stripe;
        poly(cam, s.ped);
        ctx.globalAlpha = al;
        ctx.fillStyle = rgb(mix(TOK.surface, c, s.v === null ? 0.06 : 0.14 + 0.22 * sh));
        ctx.fill();
        if (s.v === null) {
          ctx.strokeStyle = rgb(TOK.slate);
          ctx.globalAlpha = 0.55 * al;
          ctx.lineWidth = 0.9;
          ctx.setLineDash([3, 3]);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = rgb(mix(c, WHITE, 0.3));
          ctx.globalAlpha = (hot ? 0.95 : 0.5) * al;
          ctx.lineWidth = hot ? 1.6 : 1;
          ctx.stroke();
        }
        if (s.v !== null) {
          const gr = s.pw * (1.9 + 1.6 * sh);
          ctx.globalAlpha = al * (0.28 + 0.4 * sh);
          ctx.drawImage(glowFor(c), s.bx - gr, s.by - gr * 0.55, gr * 2, gr * 1.1);
          if (s.h > 0) {
            const q = cam(s.x + 0.1 + s.h * 0.35, 0, s.z + 0.12 + s.h * 0.3), rx = s.pw * (1.1 + s.h * 0.5), ry = rx * 0.42;
            ctx.globalAlpha = 0.42 * al;
            ctx.drawImage(SHADOW, q.x - rx, q.y - ry, rx * 2, ry * 2);
          }
          ctx.globalAlpha = 1;
          pillar(cam, s, c, al, hot);
          if (s.stripe !== null) {
            const zf = s.z - PED / 2 + 0.05, x0 = s.x - PED / 2 + 0.06, len = (PED - 0.12) * s.stripe;
            poly(cam, [[x0, 0, zf], [x0 + len, 0, zf], [x0 + len, 0, zf + STRIPE], [x0, 0, zf + STRIPE]]);
            ctx.globalAlpha = 0.95 * al;
            ctx.fillStyle = TOK.strong;
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
        void t;
      }
      ctx.globalAlpha = 1;
      const u = phone ? 1 : clamp(Math.floor(W / 70) / 20, 1, 1.45);
      const tf = "600 " + (phone ? 9 : 11 * u) + "px " + FONT, vf = "600 " + (phone ? 9.5 : 11 * u) + "px " + FONT, sf = "500 " + (phone ? 8.5 : 10 * u) + "px " + FONT;
      const ranked = SC.tiles.filter((s) => s.v !== null).sort((a, b) => b.h - a.h);
      const topSet = new Set(ranked.slice(0, phone ? 3 : 7).map((s) => s.id));
      ctx.font = tf;
      const lineOf = new Map();
      for (const s of SC.tiles) { if (!lineOf.has(s.row)) lineOf.set(s.row, []); lineOf.get(s.row).push(s); }
      const level = new Map();
      const step = phone ? 11 : 14 * u, lh = phone ? 11 : 13 * u, sl = phone ? 10 : 12 * u;
      const extraOf = (s) => (s.sub2 ? sl : 0) + (s.cap ? lh + 3 : 0);
      const faces = SC.tiles.map((s) => { const q = s.ped.map((p) => cam(p[0], p[1], p[2])); return { id: s.id, box: [Math.min(...q.map((v) => v.x)) + 1, Math.min(...q.map((v) => v.y)) + 1, Math.max(...q.map((v) => v.x)) - 1, Math.max(...q.map((v) => v.y)) - 1] }; });
      const onFace = (id, b) => faces.some((f) => f.id !== id && f.box[0] < b[2] && b[0] < f.box[2] && f.box[1] < b[3] && b[1] < f.box[3]);
      const valTop = (s) => (s.v !== null && (topSet.has(s.id) || hotOf(s)) ? s.py - 6 - (phone ? 9.5 : 11 * u) - 3 : s.py);
      const placed = [], band = SC.pz / 2 - 0.06, subFont = new Map(), headFont = new Map(), subStep = new Map();
      const tfPx = phone ? 9 : 11 * u, SHRINK = phone ? [1, 0.9, 0.82, 0.74] : [1, 0.9, 0.82, 0.74, 0.66];
      const firstOf = (list) => (list.some((x) => x.group === "etf" || x.group === "stocks") ? 0 : 1);
      for (const list of [...lineOf.entries()].sort((a, b) => firstOf(a[1]) - firstOf(b[1]) || a[0] - b[0]).map((e) => e[1])) {
        list.sort((a, b) => a.col - b.col);
        let subPx = phone ? 8.5 : 10 * u;
        if (list.some((x) => x.sub2) && list.length > 1) {
          let pitchPx = Infinity;
          for (let i = 1; i < list.length; i++) { const zf = list[i].z - PED / 2; pitchPx = Math.min(pitchPx, Math.abs(cam(list[i].x, 0, zf).x - cam(list[i - 1].x, 0, zf).x)); }
          ctx.font = "500 10px " + FONT;
          const widest = Math.max(...list.filter((x) => x.sub2).map((x) => ctx.measureText(x.sub2).width));
          subPx = clamp(Math.floor((10 * (pitchPx - 7)) / Math.max(widest, 1) * 2) / 2, phone ? 7.5 : 8, phone ? 8.5 : 10 * u);
        }
        let pick = null;
        for (const f of SHRINK) {
          const mark = placed.length, got = [];
          const subK = Math.max(7, Math.round(subPx * f * 2) / 2);
          const hf2 = "600 " + Math.round(tfPx * f * 2) / 2 + "px " + FONT, sf2 = "500 " + subK + "px " + FONT;
          const slK = Math.max(sl * f, subK + 2.5), lhK = lh * f, stepK = step * f;
          for (const s of list) {
            ctx.font = hf2;
            const hw = ctx.measureText(s.label).width, cw = s.cap ? ctx.measureText(s.cap.slice(8)).width : 0;
            ctx.font = sf2;
            const sw = s.sub2 ? ctx.measureText(s.sub2).width : 0;
            const fr = cam(s.x, 0, s.z - PED / 2 - 0.06), bk = cam(s.x, s.h, s.z + PED / 2), fx = fr.x, vt = valTop(s);
            const top = cam(s.x, 0, s.z + band).y, tall = s.h > 0 && bk.y < top;
            const half = Math.abs(cam(s.x + PED / 2, 0, s.z - PED / 2).x - cam(s.x - PED / 2, 0, s.z - PED / 2).x) / 2, slide = half * 0.7;
            let at = null;
            out: for (const withCap of s.cap ? [true, false] : [false]) {
              const w = Math.max(hw, sw, withCap ? cw : 0) + 6, ex = (s.sub2 ? slK : 0) + (withCap ? lhK + 3 : 0);
              const below = fr.y + (phone ? 10 : 14 * u) * f, above = Math.min(bk.y, vt) - 4 - ex, face = (fr.y + Math.min(bk.y, s.py)) / 2 + 4 - ex / 2;
              for (const [y, up, onPil, mode] of [[below, 0, 0, 0], [below + stepK, 0, 0, 1], [below + 2 * stepK, 0, 0, 1], [above, 1, 0, 2], [face, 0, s.h > 0 ? 1 : 0, 3], [below + 3 * stepK, 0, 0, 1], [above - stepK, 1, 0, 2]]) for (const k of [0, 1, -1, 2, -2, 3, -3]) {
                const x = fx + (k * slide) / 3, b = [x - w / 2, y - 10 * u * f, x + w / 2, y + 3 + ex], tw = Math.min(w / 2, half * 0.5);
                const cy = (b[1] + b[3]) / 2, near = faces.filter((q) => q.id !== s.id && q.box[0] < b[2] + 4 && b[0] - 4 < q.box[2]);
                if (cy > fr.y && cy - fr.y >= Math.min(Infinity, ...near.filter((q) => q.box[1] >= fr.y).map((q) => q.box[1])) - cy) continue;
                if (!(tall && up) && cy < bk.y && bk.y - cy >= cy - Math.max(-Infinity, ...near.filter((q) => q.box[3] <= bk.y).map((q) => q.box[3]))) continue;
                const strip = b[1] > fr.y + 2 ? [x - tw, fr.y + 1, x + tw, b[1]] : b[3] < bk.y - 2 ? [x - tw, b[3], x + tw, bk.y - 1] : null;
                if ((strip && (behind(cols, s.id, s.pz, strip) || onFace(s.id, strip))) || x < w / 2 + 3 || x > W - w / 2 - 3 || b[1] < 4 || b[3] > H - 4 || placed.some((p) => p.b[0] < b[2] + 4 && b[0] < p.b[2] + 4 && p.b[1] < b[3] + 3 && b[1] < p.b[3] + 3) || behind(cols, s.id, s.pz, b) || (!onPil && onFace(s.id, b))) continue;
                at = [x, y, withCap, mode, mode === 1 ? [fr.y + 1, b[1] - 1] : mode === 2 ? [b[3] + 1, bk.y - 1] : null];
                placed.push({ b });
                break out;
              }
            }
            if (at) got.push([s.id, at]);
          }
          if (!pick || got.length > pick.got.length) pick = { got, hf2, sf2, slK, boxes: placed.slice(mark) };
          placed.length = mark;
          if (got.length === list.length) break;
        }
        placed.push(...pick.boxes);
        for (const [id, at] of pick.got) { level.set(id, at); headFont.set(id, pick.hf2); subFont.set(id, pick.sf2); subStep.set(id, pick.slK); }
      }
      ctx.save();
      ctx.lineWidth = 1;
      for (const s of SC.tiles) {
        const at = level.get(s.id);
        if (!at || !at[4] || !(at[4][1] - at[4][0] > 2)) continue;
        ctx.strokeStyle = rgba(parseColor(TOK.faint), 0.55);
        ctx.beginPath(); ctx.moveTo(Math.round(at[0]) + 0.5, at[4][0]); ctx.lineTo(Math.round(at[0]) + 0.5, at[4][1]); ctx.stroke();
      }
      ctx.restore();
      for (const s of SC.tiles) {
        const hot = hotOf(s), at = level.get(s.id);
        const lx = at ? at[0] : 0, ly = at ? at[1] : 0;
        const slK = subStep.get(s.id) || sl, hfK = headFont.get(s.id) || tf;
        if (at) lab.add(s.label, lx, ly, "center", hot ? 30 : 25, s.v === null ? TOK.faint : TOK.body, hfK, { id: s.id, z: s.pz, tie: s.id });
        if (at && s.sub2) lab.add(s.sub2, lx, ly + slK, "center", hot ? 29.5 : 24.5, TOK.faint, subFont.get(s.id) || sf, { id: s.id, z: s.pz, tie: s.id, needs: true });
        if (at && at[2] && s.cap) lab.add(s.cap.slice(8), lx, ly + (s.sub2 ? slK : 0) + (slK / sl) * (phone ? 14 : 16 * u), "center", 7, TOK.faint, hfK, { id: s.id, z: s.pz, tie: s.id, needs: true });
        if (s.v !== null && (topSet.has(s.id) || hot)) {
          const t = tileOf(s.id), val = measure === "volume" ? F.num(s.v) : measure === "lean" ? moneyS(s.v) : money(s.v);
          lab.add(val, s.px, s.py - 6, "center", hot ? 29 : 8 + s.h / (SC.hmax || 1), TOK.strong, vf, { id: s.id, z: s.pz, alts: [0, -13 * u, -26 * u] });
          void t;
        }
      }
      const hf = "600 " + (phone ? 9.5 : 12) + "px " + FONT, hs = (phone ? 9.5 : 11) + "px " + FONT;
      SC.heads.forEach((hd) => {
        const g = M.groups.find((x) => x.id === hd.id);
        const none = M.basis === "session" ? "none read" : "none flagged";
        const head = phone ? g.label + MID + (g.n ? money(g.prem) + MID + F.pct(g.share, 0) : none) : g.label;
        if (phone) {
          ctx.font = hf;
          const fits = (txt) => { const w = ctx.measureText(txt).width, b = [8, hd.p.y - 11, 8 + w, hd.p.y + 3]; return !onFace(null, b) && !cols.some((c) => c.box[0] < b[2] && b[0] < c.box[2] && c.box[1] < b[3] && b[1] < c.box[3]); };
          const txt = [head, g.label].find(fits);
          if (txt) lab.add(txt, 8, hd.p.y, "left", 20, TOK.strong, hf);
        }
        else {
          const sub = g.n ? money(g.prem) + MID + F.pct(g.share, 0) : DASH + " " + none;
          const multi = hd.of > 1;
          ctx.font = hf;
          const hw = ctx.measureText(head).width;
          ctx.font = hs;
          const sw = ctx.measureText(sub).width, span = multi ? hw + 6 + sw : Math.max(hw, sw);
          const y = multi ? hd.p.y + 4 + (hd.k - (hd.of - 1) / 2) * 17 : hd.p.y - 2;
          const near = SC.tiles.reduce((m, s) => (s.row === hd.ri ? Math.min(m, s.box[0]) : m), Infinity) - 12 - span;
          const box = [near, y - 12, near + span, y + (multi ? 4 : 17)];
          const x = near > 14 && lab.free(box, 19) && !onFace(null, box) && !cols.some((c) => c.box[0] < box[2] && box[0] < c.box[2] && c.box[1] < box[3] && box[1] < c.box[3]) ? near : 14;
          lab.add(head, x, y, "left", 20, TOK.strong, hf, { tie: "row:" + hd.id });
          lab.add(sub, multi ? x + hw + 6 : x, multi ? y : hd.p.y + 13, "left", 19, TOK.body, hs, { tie: "row:" + hd.id, needs: true });
        }
      });
      lab.flush(TOK.halo);
    }

    function placeHits() {
      hits.replaceChildren();
      if (!SC) return;
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const lead = leader();
      const focusId = sel ? sel.id : lead ? lead.id : SC.tiles[0].id;
      SC.tiles.slice().sort((a, b) => b.pz - a.pz).forEach((s, k) => {
        const t = tileOf(s.id), minD = coarse ? 44 : 24;
        const w = Math.max(minD, s.box[2] - s.box[0]), hh = Math.max(minD, s.box[3] - s.box[1]);
        const cx = (s.box[0] + s.box[2]) / 2, cy = (s.box[1] + s.box[3]) / 2;
        const b = h("button", { type: "button", class: "mk-fl-hit", "data-id": s.id, "data-label": s.label, "aria-label": tileSentence(t), "aria-pressed": String(Boolean(sel && sel.id === s.id)), tabindex: s.id === focusId ? "0" : "-1",
          style: { left: (cx - w / 2).toFixed(1) + "px", top: (cy - hh / 2).toFixed(1) + "px", width: w.toFixed(1) + "px", height: hh.toFixed(1) + "px", zIndex: String(k + 1) } });
        b.__t = t;
        hits.append(b);
      });
    }

    function relayout() {
      if (!M) return;
      size();
      wide = wrap.clientWidth >= 860;
      SC = ICE ? ICE.layout(M, measure, W, H, { phone: W < 640, from: SC }) : layout(M, measure, W, H, { phone: W < 640, yaw, pitch, scale: scaleId });
      canvas.setAttribute("aria-label", ICE ? iceSaid() : describe());
      if (ICE) {
        legend.querySelector(".mk-fl-heights").textContent = W < 640 ? "Area is " + (measure === "volume" ? "contracts" : measure === "lean" ? "net lean" : "premium") : measure === "lean" ? "Area is net lean in dollars. Light is the same as a share, by convention." : "Area is " + (M.basis === "session" ? meas().nounS : meas().noun) + ". Light is net lean, by convention.";
        paint(); placeHits(); paintSide(0); paintRead();
        return;
      }
      const noun = M.basis === "session" ? meas().nounS : meas().noun, fmt = (v) => (measure === "volume" ? F.num(v) + " contracts" : money(v));
      legend.querySelector(".mk-fl-heights").textContent = "Height: " + (SC.scale === "log" && SC.vMax > SC.vMin && SC.vMin > 0 ? noun + ", from " + fmt(SC.vMin) + " to " + fmt(SC.vMax) + ", squeezed to show small classes. Heights rank, not ratios" : noun + ", in proportion") + "." + (M.basis !== "session" && M.fundsOn ? " Under a dashed tile: its whole-session premium, not flagged." : "");
      scaleBtn.textContent = SC.scale === "log" ? "Use a linear scale" : "Use a log scale";
      if (!scaleBtn.isConnected) legend.append(scaleBtn);
      paint();
      placeHits();
      paintRead();
      paintSide(Math.floor((stage.clientHeight - 74) / 31));
    }

    function render() {
      if (!M) return;
      const sessionOk = M.basis === "session" && M.count > 0;
      wrap.dataset.state = sessionOk ? "ok" : !S.st || S.st.state !== "ok" ? S.st.state : M.count ? "ok" : "quiet";
      const live = wrap.dataset.state === "ok";
      if (subEl && M.fundsOn) subEl.textContent = M.basis === "session" ? stampText() : "Flagged windows" + (M.session ? MID + (ICE ? F.day(M.session) : M.session) : "");
      empty.hidden = live;
      main.hidden = !live;
      details.hidden = !live;
      legend.hidden = !live;
      seg.hidden = !live;
      if (basisSeg) basisSeg.hidden = !live;
      if (!live) {
        empty.textContent = S.st.state === "pending" ? "Pending: flagged windows not published." : S.st.state === "unavailable" ? "Unavailable: " + (S.st.reason || "the flagged windows could not be read.") : "No flagged window this session. A quiet reading, not a forecast.";
        read.textContent = "";
        note.textContent = "";
        canvas.setAttribute("aria-label", empty.textContent);
        SC = null;
        return;
      }
      const fundsNote = !M.fundsOn ? "" : M.funds ? [M.funds.previous ? (ICE ? "These are the previous session's figures, " + F.day(M.funds.session) + "." : "These figures are from the previous session (" + M.funds.session + "), not today's.") : "", M.funds.fallback ? "Only the sector fund row could be read; each other fund says why." : ""].filter(Boolean).join(" ")
        : M.fundsWhy === "off" ? FUND_WHY.off : M.fundsWhy === "unavailable" ? "Whole-session activity was not read tonight." : "Whole-session activity has not been published yet.";
      const closing = M.basis !== "session" ? "" : !M.sweep ? "Stocks are not drawn: the market sweep was not read for this session." : M.over !== null ? "The classes read add to " + money(M.over) + " more than the feed's own market total, so no remainder is drawn." : M.market === null ? "The feed's own market total was not read, so the floor cannot say what it leaves out." : "Every dollar: the classes drawn hold " + money(M.drawn) + " of the market's " + money(M.market) + (M.rest ? "; the other " + money(M.rest) + " is in names no class read." : ".");
      const whole = Boolean(ICE && M.sweep) && M.over === null && M.market !== null;
      note.textContent = [M.basis === "session" ? (whole ? "" : closing) : M.uniOk ? "" : "The universe has not published, so stocks are not split by sector.", fundsNote].filter(Boolean).join(" ");
      note.dataset.plain = String(Boolean(ICE) && !note.textContent);
      if (ICE) fullNote.textContent = ["Each sheet of ice is one class. Its area is the measure you chose, on one scale.", "Cracks mark the largest names. Light is net lean, as a share of premium with a side.", "Calls on the ask side and puts on the bid side read bullish, by convention.", "Classes too small for the field stand under the lens.", M.basis === "session" ? "The hatched sheet is premium in names no class read." : "Session and flagged figures are never added together.", M.dropped ? M.dropped + " rows without a premium are not drawn." : ""].filter(Boolean).join(" ");
      else if (M.basis === "session") fullNote.textContent = "One pillar for each index fund, index option root, sector ETF and other fund class, the ETFs and index roots outside those tables, every stock by its sector, and a last pillar for what no class read, so the floor adds to the feed's own market total for the session. The classes come from one sweep of every name the feed screens, ordered by premium. Height is the measure chosen above: by default the log of it, scaled from the smallest pillar to the largest so small classes stay visible; the linear scale keeps heights in proportion. A contract's size differs by product, so the volume heights count contracts and do not compare notionals. Colour is lean by convention: calls bought on the ask side and puts on the bid side read bullish, the reverse bearish. The lean is the net of the premium that carries a side, as a share of it, and the tint grows with it; slate only where no premium carries a side. The readout gives the share of premium that carries a side and the range of the lean if the rest went either way. The white stripe at each base is the class's share of the market's premium. Session figures are never added to flagged premium or drawn on its scale.";
      else fullNote.textContent = "One pillar for each class: the index option roots, the four index funds, the eleven sector ETFs, any other fund class that was flagged, and single stocks grouped by sector. Height is the measure chosen above on one scale across every class. Colour is lean by convention: calls on the ask side and puts on the bid side read bullish, the reverse bearish; the lean is the net of the premium that carries a side, as a share of it, the tint grows with it, and slate means no premium carried a side. Height is by default the log of the measure, scaled from the smallest pillar to the largest so small classes stay visible; the linear scale keeps heights in proportion. The white stripe at each base is the class's share of all flagged premium, the longest being the largest. A dashed tile had no flagged window." + (M.dropped ? " " + M.dropped + " rows without a premium are not drawn." : "") + (M.fundsOn ? " A fund with no flagged window also prints its whole-session premium under its name. Flagged and session figures are never added together or drawn on one scale." : "");
      relayout();
      paintTables();
    }

    function select(t) {
      const prev = sel, inSide = side.contains(document.activeElement);
      sel = t;
      hover = null;
      paint();
      placeHits();
      paintRead();
      paintSide(Math.floor((stage.clientHeight - 74) / 31));
      if (t) { const b = hits.querySelector('.mk-fl-hit[data-id="' + CSS.escape(t.id) + '"]'); if (b && document.activeElement && hits.contains(document.activeElement)) b.focus(); }
      if (inSide) { const b = side.querySelector(t ? ".mk-fl-x" : prev ? '.mk-fl-pick[data-id="' + CSS.escape(prev.id) + '"]' : ".mk-fl-pick") || side.querySelector(".mk-fl-pick"); if (b) b.focus({ preventScroll: true }); }
    }

    let drag = null, moved = false;
    stage.addEventListener("pointerdown", (ev) => {
      if (ICE || ev.button > 0 || !SC) return;
      drag = { x: ev.clientX, y: ev.clientY, yaw: SC.view.yaw, pitch: SC.view.pitch, id: ev.pointerId };
      moved = false;
    });
    stage.addEventListener("pointermove", (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) { moved = true; try { stage.setPointerCapture(ev.pointerId); } catch (error) { void error; } }
      yaw = clamp(drag.yaw + dx * 0.25 * DEG, -40 * DEG, 40 * DEG);
      pitch = clamp(drag.pitch + dy * 0.2 * DEG, 18 * DEG, 62 * DEG);
      relayoutLight();
    });
    const endDrag = (ev) => { if (drag && ev.pointerId === drag.id) { drag = null; setTimeout(() => { moved = false; }, 0); } };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    scaleBtn.addEventListener("click", () => { scaleId = scaleId === "log" ? "linear" : "log"; setHash(); relayout(); });
    function relayoutLight() {
      SC = layout(M, measure, W, H, { phone: W < 640, yaw, pitch, scale: scaleId });
      paint();
      placeHits();
    }
    const orbit = (dy, dp) => {
      if (ICE || !SC) return;
      yaw = clamp((yaw === null ? SC.view.yaw : yaw) + dy * DEG, -40 * DEG, 40 * DEG);
      pitch = clamp((pitch === null ? SC.view.pitch : pitch) + dp * DEG, 18 * DEG, 62 * DEG);
      relayoutLight();
    };
    const reset = () => { yaw = null; pitch = null; if (!ICE && M && SC) { relayoutLight(); } };
    recentre.addEventListener("click", reset);

    const plateAt = (ev) => { const r = canvas.getBoundingClientRect(); return SC.at(ev.clientX - r.left, ev.clientY - r.top); };
    if (ICE) {
      recentre.remove();
      tableBtn.textContent = "Table";
      tableBtn.setAttribute("aria-label", "Tables: the classes and their names");
      hits.addEventListener("pointermove", (ev) => {
        if (!SC || ev.pointerType === "touch") return;
        const got = plateAt(ev), t = got ? tileOf(got.tile.id) : null, p2 = got ? got.plate : null;
        if ((t && t.id) === (hover && hover.id) && (p2 && p2.name) === (plate && plate.name)) return;
        const moved2 = (t && t.id) !== (hover && hover.id);
        hover = t; plate = p2;
        if (moved2) paint();
        paintRead();
      });
    }
    const pickAt = (ev, b) => {
      if (ICE && SC && (ev.detail > 0 || ev.pointerType)) { const got = plateAt(ev); return got ? tileOf(got.tile.id) : b ? b.__t : null; }
      if (!SC || !(ev.detail > 0 || ev.pointerType)) return b ? b.__t : null;
      const r = canvas.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
      const own = SC.tiles.filter((s) => x >= s.box[0] && x <= s.box[2] && y >= s.box[1] && y <= s.box[3]).sort((a, c) => a.pz - c.pz)[0];
      return own ? tileOf(own.id) : b ? b.__t : null;
    };
    hits.addEventListener("pointerover", (ev) => { const b = ev.target.closest && ev.target.closest(".mk-fl-hit"); if (!b || drag) return; const t = pickAt(ev, b); if (!t || (hover && hover.id === t.id)) return; hover = t; paint(); paintRead(); });
    hits.addEventListener("pointerout", (ev) => { if (ev.relatedTarget && hits.contains(ev.relatedTarget)) return; if (!hover) return; hover = null; paint(); paintRead(); });
    hits.addEventListener("click", (ev) => { if (moved) return; const b = ev.target.closest && ev.target.closest(".mk-fl-hit"); if (!b) return; const t = pickAt(ev, b); select(sel && sel.id === t.id ? null : t); const again = hits.querySelector('.mk-fl-hit[data-id="' + CSS.escape(t.id) + '"]'); if (again) again.focus(); });
    let quiet = false;
    hits.addEventListener("focusin", (ev) => { if (quiet) return; const b = ev.target.closest && ev.target.closest(".mk-fl-hit"); if (!b || sel === b.__t) return; hover = b.__t; paint(); paintRead(); });
    hits.addEventListener("focusout", (ev) => { if (ev.relatedTarget && hits.contains(ev.relatedTarget)) return; if (hover) { hover = null; paint(); paintRead(); } });
    hits.addEventListener("keydown", (ev) => {
      const el = ev.target.closest && ev.target.closest(".mk-fl-hit");
      if (!el || !SC) return;
      if (ev.shiftKey && /^Arrow/.test(ev.key)) { ev.preventDefault(); orbit(ev.key === "ArrowLeft" ? -4 : ev.key === "ArrowRight" ? 4 : 0, ev.key === "ArrowUp" ? -3 : ev.key === "ArrowDown" ? 3 : 0); return; }
      if (ev.key === "r" || ev.key === "R" || ev.key === "0") { ev.preventDefault(); reset(); return; }
      const list = M.tiles.map((t) => hits.querySelector('.mk-fl-hit[data-id="' + CSS.escape(t.id) + '"]')).filter(Boolean);
      const i = list.indexOf(el);
      let to = null;
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") to = list[i + 1];
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") to = list[i - 1];
      else if (ev.key === "Home") to = list[0];
      else if (ev.key === "End") to = list[list.length - 1];
      else if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); select(sel && sel.id === el.__t.id ? null : el.__t); const again = hits.querySelector('.mk-fl-hit[data-id="' + CSS.escape(el.__t.id) + '"]'); if (again) again.focus(); return; }
      else if (ev.key === "Escape") { select(null); const f = hits.querySelector(".mk-fl-hit"); void f; ev.preventDefault(); return; }
      else return;
      if (!to) return;
      ev.preventDefault();
      hits.querySelectorAll(".mk-fl-hit").forEach((b) => { b.tabIndex = -1; });
      to.tabIndex = 0;
      quiet = false;
      to.focus();
    });

    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (M && !dead && SC && stage.clientWidth && (stage.clientWidth !== W || stage.clientHeight !== H)) relayout(); }) : null;
    if (ro) ro.observe(stage);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (M && !dead && SC) paint(); });
    const onTheme = () => { TOK = null; if (M && !dead && SC) paint(); };
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", onTheme);

    const today = () => { const mk = UI.freshness && typeof UI.freshness.market === "function" ? UI.freshness.market() : null; return mk && mk.open && typeof mk.today === "string" ? mk.today : null; };
    const build = () => model(S.alerts, { universe: S.universe, funds: S.funds, basis, today: today() });
    const rebuild = (keep) => {
      const id = keep && sel ? sel.id : null, a = document.activeElement, k = a && wrap.contains(a) ? [".mk-fl-hit", ".mk-fl-pick", ".mk-fl-x"].find((c) => a.matches(c)) : null;
      const q = k && k + (a.dataset.id ? '[data-id="' + CSS.escape(a.dataset.id) + '"]' : "");
      M = build();
      sel = id && M.tiles.find((t) => t.id === id) || null;
      hover = null;
      paintBasis();
      render();
      const b = q && wrap.querySelector(q);
      if (b) b.focus({ preventScroll: true });
    };
    const api = {
      take(alerts, st) {
        S.alerts = alerts && Array.isArray(alerts.rows) ? alerts : null;
        S.st = st || (S.alerts ? { state: "ok" } : { state: "pending", reason: "Reading the flagged windows." });
        rebuild(true);
      },
      update(o) {
        if (o.universe !== undefined) S.universe = o.universe;
        if (o.funds !== undefined) S.funds = o.funds;
        if (S.alerts || S.st.state !== "pending" || S.funds) rebuild(true);
      },
      basis: () => (M ? M.basis : basis),
      setBasis(id) { if (!BASES.some((b) => b.id === id)) return; basis = id; setHash(); rebuild(); },
      model: () => M,
      scene: () => SC,
      labels: () => LAB,
      paints: () => paints,
      measure_: () => measure,
      reduced: () => RM.matches,
      orbit,
      measure(n) { const t0 = performance.now(); for (let i = 0; i < n; i++) paint(); return (performance.now() - t0) / n; },
      destroy() { dead = true; if (ro) ro.disconnect(); if (mq.removeEventListener) mq.removeEventListener("change", onTheme); FLOORS.delete(host); },
    };
    FLOORS.set(host, api);
    if (opts.alerts) api.take(opts.alerts, opts.st);
    else if (S.funds) rebuild();
    return api;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { floor: Object.freeze({ model, layout, mount, of: (host) => FLOORS.get(host) || null, valueOf, chooseFunds, whyNull, classify: (t) => (FUND_OF.has(t) ? "funds" : ETF_OF.has(t) ? "etf" : OTHER_OF.get(t) === INDEX_CLASS ? "index" : OTHER_OF.has(t) ? "other" : "stocks") }) }));
})();
