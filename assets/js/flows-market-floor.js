(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.floor) return;
  const { h, F, DASH } = UI;
  const LEAN_WHY = { none: "None of its premium carries a side, so no lean is read.", rest: "The feed reports this remainder only as a total, with no side." };
  const SWEEP_ETFS = "Other ETFs", SWEEP_INDICES = "Other indices", REST_LABEL = "The rest";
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
    { id: "rest", label: "The rest" },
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
  const FUND_OF = new Map(FUNDS.map((t) => [t, t]));
  const ETF_OF = new Map(SECTOR_ETFS.map(([t, s]) => [t, s]));
  const OTHER_OF = new Map();
  for (const [cls, list] of Object.entries(OTHER)) for (const t of list) OTHER_OF.set(t, cls);
  const INDEX_CLASS = "Index options";
  const INDEX_ROOTS = OTHER[INDEX_CLASS].filter((t) => !Object.prototype.hasOwnProperty.call(ROOT_ALIAS, t));
  const INDEX_NAME = { SPX: "S&P 500", NDX: "Nasdaq-100", RUT: "Russell 2000", VIX: "Volatility index", XSP: "Mini S&P 500", DJX: "Dow Jones" };
  const rootOf = (t) => ROOT_ALIAS[t] || t;
  const rootTickers = (r) => OTHER[INDEX_CLASS].filter((t) => rootOf(t) === r);
  const SHORT = { "Technology": "Tech", "Consumer Cyclical": "Cyclicals", "Communication Services": "Comms", "Financial Services": "Financials", "Consumer Defensive": "Defensives", "Basic Materials": "Materials", "Real Estate": "Real estate", "Healthcare": "Health care" };
  const FULL = { "Consumer Cyclical": "Cyclicals", "Communication Services": "Communications", "Financial Services": "Financials", "Consumer Defensive": "Defensives", "Basic Materials": "Materials", "Real Estate": "Real estate", "Healthcare": "Health care" };
  const STOCK_NONE = "No sector", STOCK_UNREAD = "Sector unread";
  const RESIDUAL = new Set([STOCK_NONE, STOCK_UNREAD]);
  const lastOf = (t) => (t.group === "stocks" && RESIDUAL.has(t.sub) ? 1 : 0);

  const isNum = (v) => typeof v === "number" && Number.isFinite(v);
  const moneyS = (v) => (isNum(v) ? F.money(v, true) : DASH);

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
        else if (key === "indices") t = ensure("index:" + SWEEP_INDICES, "index", SWEEP_INDICES, "smaller roots", INDEX_ROOTS.length, []);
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

  const classify = (t) => (FUND_OF.has(t) ? "funds" : ETF_OF.has(t) ? "etf" : OTHER_OF.get(t) === INDEX_CLASS ? "index" : OTHER_OF.has(t) ? "other" : "stocks");
  const fullOf = (t) => (t.group === "stocks" ? (FULL[t.sub] || t.sub) : t.group === "etf" ? t.label + " " + t.sub.toLowerCase() : t.label);
  const netOf = (t) => (t.basis === "session" ? t.vals.lean : t.n ? t.net : null);
  const boundsOf = (t) => (t.basis === "session" ? t.bounds : t.n ? leanBounds(t.net, t.prem, t.up + t.down) : null);

  function answer(M, measure, past, when) {
    const real = M.tiles.filter((t) => t.group !== "rest" && !RESIDUAL.has(t.sub)), of = (t) => valueOf(t, measure);
    const kind = M.basis === "session" ? "" : "flagged ";
    if (measure === "lean") {
      const ranked = real.filter((t) => isNum(of(t)) && of(t) !== 0).sort((a, b) => of(b) - of(a)), up = ranked[0], down = ranked[ranked.length - 1];
      if (!up) return null;
      if (of(up) <= 0 || of(down) >= 0) { const far = of(up) <= 0 ? down : up; return "Every class leans " + (of(up) <= 0 ? "bearish" : "bullish") + "; " + fullOf(far) + " most, " + moneyS(of(far)) + "."; }
      return fullOf(up) + " leans most bullish, " + moneyS(of(up)) + "; " + fullOf(down) + " most bearish, " + moneyS(of(down)) + ".";
    }
    const ranked = real.filter((t) => of(t) > 0).sort((a, b) => of(b) - of(a)), total = measure === "premium" ? M.total : M.tiles.reduce((a, t) => a + (of(t) || 0), 0);
    if (!ranked.length || !(total > 0)) return null;
    const lead = ranked.slice(0, 2), part = lead.reduce((a, t) => a + of(t), 0) / total;
    const then = measure === "premium" && past && when ? lead.map((t) => past.get(t.id)) : [];
    if (then.length === 2 && then.every((q) => q && isNum(q.share))) return lead.map(fullOf).join(" and ") + " took " + F.pct(part, 0) + " of premium, against " + F.pct(then[0].share + then[1].share, 0) + " on " + when + ".";
    return lead.map(fullOf).join(" and ") + " took " + F.pct(part, 0) + " of " + (measure === "premium" ? F.money(total) + " in " + kind + "premium." : F.num(total) + " " + kind + "contracts.");
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { floor: Object.freeze({ model, valueOf, chooseFunds, whyNull, classify, answer, netOf, boundsOf, fullOf }) }));

  const L = window.FlowsUI.lux, T = window.FlowsUI.luxTable, K = window.FlowsUI.marketKit;
  if (!L || !T || !K) return;
  const { ink, rgba } = L;
  const DEG = Math.PI / 180, COLS = 12, GAP = 0.6, FLOOR = 0.07, FULL_LEAN = 0.4, SIDE = 0.5, HEAD = 18, LOOSE = 6, LOW = 32, inset = (W) => (W < 480 ? 12 : 14);
  const ROWS = [["stocks"], ["index", "funds"], ["other", "rest"], ["etf"]];
  const FONT = "\"Google Sans\", system-ui, sans-serif";
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round);

  function camera(c) {
    const sp = Math.sin(c.pitch), cp = Math.cos(c.pitch);
    const f = (x, y, z) => { const Y = y * cp + z * sp, Z = z * cp - y * sp, k = c.dist / (c.dist + Z); return { x: c.cx + x * k * c.scale, y: c.cy - Y * k * c.scale, z: Z, k }; };
    f.at = c;
    return f;
  }
  function boxOf(pts, pitch, dist) {
    const unit = camera({ cx: 0, cy: 0, scale: 1, pitch, dist }), q = pts.map((p) => unit(p[0], p[1], p[2])), xs = q.map((p) => p.x), ys = q.map((p) => p.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }

  const ranker = (values, scale) => {
    const pos = values.filter((v) => isNum(v) && v !== 0).map(Math.abs), hi = pos.length ? Math.max(...pos) : 0, lo = pos.length ? Math.min(...pos) : 0;
    const part = (v) => (!isNum(v) || v === 0 || !(hi > 0) ? 0 : scale === "linear" ? Math.abs(v) / hi : hi > lo ? FLOOR + (1 - FLOOR) * (Math.log(Math.abs(v)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : 1);
    return { part, hi, lo };
  };

  const total = (M, measure) => (measure === "premium" ? M.total : M.tiles.reduce((a, t) => a + Math.max(0, valueOf(t, measure) || 0), 0));

  function bands(M, past, measure, W, H) {
    const list = M.tiles.map((t) => ({ t, v: valueOf(t, measure) })).filter((q) => q.v > 0).sort((a, b) => b.v - a.v), sum = total(M, measure);
    if (!list.length || !(sum > 0)) return null;
    const old = past ? [...past.values()] : [], before = old.reduce((a, t) => a + Math.max(0, valueOf(t, measure) || 0), 0), then = (t) => { const q = past && past.get(t.id), v = q ? valueOf(q, measure) : null; return v > 0 && before > 0 ? v / before : 0; };
    const gap = 1, room = W - gap * (list.length - 1), top = Math.max(1e-9, ...M.tiles.map((t) => t.share || 0)), held = list.reduce((a, q) => a + q.v, 0), was = list.reduce((a, q) => a + then(q.t), 0), y0 = 17, y1 = H - 62, thick = 25;
    let x = 0, u = 0;
    const tiles = list.map((q) => { const w = room * q.v / held, w0 = was > 0 ? room * then(q.t) / was : w, s = { id: q.t.id, group: q.t.group, label: q.t.label, v: q.v, part: q.v / sum, was: before > 0 ? then(q.t) : null, k: (q.t.share || 0) / top, x, w, u, w0, px: x + w / 2, box: [x, 0, x + w + gap, H] }; x += w + gap; u += w0 + gap; return s; });
    return { kind: "bands", W, H, y0, y1, thick, old: before > 0, tiles };
  }

  function leans(M, measure, W, H) {
    const list = M.tiles.map((t) => ({ t, v: valueOf(t, measure) })).filter((q) => isNum(q.v) && q.v !== 0).sort((a, b) => b.v - a.v);
    if (!list.length) return null;
    const up = Math.max(0, list[0].v), down = Math.max(0, -list[list.length - 1].v), top = Math.max(1e-9, ...M.tiles.map((t) => t.share || 0)), room = H - 44, mid = 22 + room * up / ((up + down) || 1), step = W / list.length;
    return { kind: "leans", W, H, mid, tiles: list.map((q, i) => { const px = step * (i + 0.5); return { id: q.t.id, group: q.t.group, label: q.t.label, v: q.v, k: (q.t.share || 0) / top, px, py: mid - room * q.v / ((up + down) || 1), pw: Math.max(3, step * 0.62), box: [px - step / 2, 0, px + step / 2, H] }; }) };
  }

  function bench(M, past, measure, W, H, scale) {
    const flat = () => (measure === "lean" ? leans(M, measure, W, H) : bands(M, past, measure, W, H));
    if (W < 640 || H < 320) return flat();
    const by = new Map(M.groups.map((g) => [g.id, g])), rows = ROWS.map((ids) => ids.map((id) => by.get(id)).filter(Boolean)).filter((r) => r.length);
    if (!rows.length) return null;
    const R = ranker(M.tiles.map((t) => valueOf(t, measure)), scale), pitch = 30 * DEG, dist = 120, m = { l: 2, r: 2, t: 16, b: 4 }, xr = COLS / 2, sin = Math.sin(pitch), cos = Math.cos(pitch);
    const S = (W - m.l - m.r) / (COLS + 0.5), LAB = 48 + SIDE * 0.25 * S, was = (t) => { const q = measure === "premium" && past && past.get(t.id); return q && q.share > 0 && M.total > 0 ? q.share * M.total : null; };
    const tops = rows.map((segs) => Math.max(0, ...segs.flatMap((g) => g.tiles.map((t) => Math.max(R.part(valueOf(t, measure)), R.part(was(t)))))));
    const geo = (T) => {
      const own = [0];
      for (let i = 1; i < rows.length; i++) own.push(own[i - 1] - ((LAB + HEAD) / S + T * tops[i] * cos) / sin - SIDE * 0.5);
      const back = own[0] + SIDE, front = own[own.length - 1] - LAB / S / sin, c = (back + front) / 2, z = own.map((v) => v - c), far = back - c, near = front - c;
      const b = boxOf([[-xr, 0, near], [xr, 0, near], [xr, 0, far], [-xr, 0, far], [-xr, T * tops[0], z[0]], [xr, T * tops[0], z[0]]], pitch, dist);
      return { z, far, near, b, sw: (W - m.l - m.r) / (b.x1 - b.x0), sh: (H - m.t - m.b) / (b.y1 - b.y0) };
    };
    let lo = 0, hi = 60;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2, g = geo(mid); if (g.sh >= g.sw) lo = mid; else hi = mid; }
    const G = geo(lo), at = Math.min(G.sw, G.sh), cam = camera({ cx: m.l + (W - m.l - m.r) / 2 - (G.b.x0 + G.b.x1) / 2 * at, cy: m.t + (H - m.t - m.b) / 2 - (G.b.y0 + G.b.y1) / 2 * at, scale: at, pitch, dist });
    const line = G.z.map((z) => Math.max(G.near, z - (LAB - 8) / (cam(0, 0, z).k * at * sin))), lid = SIDE / 2;
    const tall = lo * Math.min(1, ...G.z.slice(1).map((z, i) => { const foot = cam(0, 0, z + lid).y, high = foot - cam(0, lo * tops[i + 1], z + lid).y; return high < 1 ? 1 : (foot - cam(0, 0, line[i]).y - HEAD + LOOSE) / high; })), least = 2 / at;
    if (tall * at < LOW) return flat();
    const top = Math.max(1e-9, ...M.tiles.map((t) => t.share || 0)), tiles = [], heads = [];
    rows.forEach((segs, ri) => {
      const n = segs.reduce((a, g) => a + g.tiles.length, 0), step = COLS / (n + (segs.length - 1) * GAP);
      let x0 = -xr;
      segs.forEach((g, k) => {
        heads.push({ id: g.id, ri, x: x0 + (k ? step * 0.1 : 0) });
        g.tiles.forEach((t, i) => {
          const x = x0 + step * (i + 0.5), z = G.z[ri], v = valueOf(t, measure), h = isNum(v) && v !== 0 ? Math.max(least, R.part(v) * tall) : 0, then = was(t), b = cam(x, 0, z), q = cam(x, h, z), u = b.k * at, half = Math.max(16, step * u * 0.46);
          tiles.push({ id: t.id, group: g.id, label: t.label, x, z, v, h, was: then === null ? null : R.part(then) * tall, k: (t.share || 0) / top, px: q.x, py: q.y, bx: b.x, by: b.y, pz: b.z, unit: u, room: step * u, box: [b.x - half, Math.min(q.y, b.y - 20) - 6, b.x + half, b.y + 36] });
        });
        x0 += step * g.tiles.length + step * GAP;
      });
    });
    return { kind: "bench", W, H, cam, xr, z: G.z, line, near: G.near, far: G.far, sin, tiles, order: tiles.slice().sort((a, b) => b.pz - a.pz), heads };
  }
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { floor: Object.freeze({ ...window.FlowsUI.floor, bench }) }));

  const glows = new Map();
  function glow(c) {
    const key = c.join();
    if (!glows.has(key)) {
      const cv = document.createElement("canvas"), g = cv.getContext("2d");
      cv.width = cv.height = 64;
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [p, a] of [[0, 1], [0.18, 0.55], [0.42, 0.2], [0.72, 0.05], [1, 0]]) r.addColorStop(p, rgba(c, a));
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      glows.set(key, cv);
    }
    return glows.get(key);
  }
  const lampOf = (t) => { const slate = ink("--s-gray"); return !t || !t.lean || t.lean.cat === "level" ? slate : mix(slate, ink(t.lean.cat === "up" ? "--up" : "--down"), 0.35 + 0.65 * Math.sqrt(Math.min(1, Math.abs(t.lean.ratio) / FULL_LEAN))); };
  const lit = (k) => 0.14 + 0.86 * Math.pow(Math.min(1, Math.max(0, k)), 0.42);

  function tags(ctx, list, W, y, on) {
    let edge = -99;
    ctx.textAlign = "left";
    for (const q of list) {
      const w = Math.max(...q.text.map((x) => ctx.measureText(x).width)), at = Math.max(inset(W), Math.min(W - inset(W) - w, q.x - w / 2)), x = Math.max(at, edge + 8);
      if (x - at > 12 || x + w > W - 4) continue;
      q.text.forEach((x0, i) => { ctx.fillStyle = UI.cssVar(i ? "--label-3" : on && on !== q.id ? "--label-3" : "--label-1"); ctx.fillText(x0, x, y + 13 * i); });
      edge = x + w;
    }
  }

  function paintBands(ctx, SC, tileOf, on, say) {
    const hotW = ink("--white-hot"), white = ink("--white"), { y0, y1, thick, W } = SC, bar = 7, mid = (y0 + bar + y1) / 2, duo = SC.tiles.slice(0, 2), font = (w, n) => { ctx.font = w + " " + n + "px " + FONT; };
    const edge = (a, b, down) => ctx.bezierCurveTo(down ? a : b, mid, down ? b : a, mid, down ? b : a, down ? y1 : y0 + bar);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const s of SC.tiles) {
      const c = lampOf(tileOf(s.id)), hot = mix(c, hotW, 0.66), k = lit(s.k), dim = on && on !== s.id ? 0.3 : 1;
      ctx.globalAlpha = dim;
      if (SC.old) { ctx.fillStyle = rgba(white, 0.12 + 0.34 * k); ctx.fillRect(s.u, y0, Math.max(0.6, s.w0), bar); }
      ctx.beginPath();
      ctx.moveTo(s.u, y0 + bar); edge(s.u, s.x, true); ctx.lineTo(s.x + s.w, y1); edge(s.u + s.w0, s.x + s.w, false); ctx.closePath();
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, rgba(white, SC.old ? 0.035 : 0)); g.addColorStop(1, rgba(c, 0.08 + 0.3 * k));
      ctx.fillStyle = g;
      ctx.fill();
      const slab = ctx.createLinearGradient(0, y1, 0, y1 + thick);
      slab.addColorStop(0, rgba(c, 0.2 + 0.5 * k)); slab.addColorStop(1, rgba(c, 0.05 + 0.13 * k));
      ctx.fillStyle = slab;
      ctx.fillRect(s.x, y1, Math.max(0.6, s.w), thick);
      const Q = Math.min(s.w, 120) * 0.7 + 8;
      ctx.globalAlpha = (0.1 + 0.4 * k) * dim;
      ctx.drawImage(glow(c), s.px - Q, y1 - Q * 0.42, Q * 2, Q * 0.84);
      ctx.globalAlpha = dim;
      ctx.fillStyle = rgba(hot, 0.4 + 0.6 * k);
      ctx.fillRect(s.x, y1 - 0.8, Math.max(0.6, s.w), 1.8);
    }
    ctx.restore();
    if (SC.old && duo.length === 2 && !on) {
      const from = duo[1].u + duo[1].w0 + 0.5, to = duo[1].x + duo[1].w + 0.5, then = duo[0].was + duo[1].was, now = duo[0].part + duo[1].part;
      ctx.strokeStyle = rgba(hotW, 0.85);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(from, y0); ctx.lineTo(from, y0 + bar); edge(from, to, true); ctx.lineTo(to, y1 + thick); ctx.stroke();
      font(500, 12);
      const a = F.pct(then, 0), b = F.pct(now, 0), side = to + 8 + ctx.measureText(b).width < W ? 1 : -1;
      ctx.fillStyle = UI.cssVar("--label-2"); ctx.textAlign = "right"; ctx.fillText(a, from - 6, y0 - 5);
      ctx.fillStyle = UI.cssVar("--label-1"); ctx.textAlign = side > 0 ? "left" : "right"; ctx.fillText(b, to + 7 * side, y1 - 7);
    }
    font(400, 11);
    if (SC.old) { ctx.fillStyle = UI.cssVar("--label-3"); ctx.textAlign = "left"; ctx.fillText(say.when, inset(W), y0 - 5); }
    font(500, 12);
    const own = on && SC.tiles.find((s) => s.id === on), tag = (s) => ({ id: s.id, x: s.px, text: [s.label, s.part < 0.005 ? "<1%" : F.pct(s.part, 0)] });
    tags(ctx, (own ? [tag(own)] : SC.tiles.filter((s) => s.part >= 0.02).map(tag)), W, y1 + thick + 15, on);
  }

  function paintLeans(ctx, SC, tileOf, on, say) {
    const hotW = ink("--white-hot"), white = ink("--white");
    ctx.strokeStyle = rgba(white, 0.2);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, Math.round(SC.mid) + 0.5); ctx.lineTo(SC.W, Math.round(SC.mid) + 0.5); ctx.stroke();
    for (const s of SC.tiles) {
      const c = lampOf(tileOf(s.id)), hot = mix(c, hotW, 0.66), k = lit(s.k), dim = on && on !== s.id ? 0.3 : 1, x = s.px - s.pw / 2, y = Math.min(SC.mid, s.py), tall = Math.max(1, Math.abs(s.py - SC.mid));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = dim;
      const g = ctx.createLinearGradient(0, s.py, 0, SC.mid);
      g.addColorStop(0, rgba(c, 0.3 + 0.45 * k)); g.addColorStop(1, rgba(c, 0.05));
      ctx.fillStyle = g;
      ctx.fillRect(x, y, s.pw, tall);
      ctx.fillStyle = rgba(hot, 0.45 + 0.55 * k);
      ctx.fillRect(x, s.py - 0.9, s.pw, 1.8);
      ctx.restore();
    }
    ctx.font = "500 12px " + FONT;
    const all = SC.tiles, own = on && all.find((s) => s.id === on), pad = inset(SC.W), put = [], bars = all.map((s) => [s.px - s.pw / 2, Math.min(SC.mid, s.py), s.px + s.pw / 2, Math.max(SC.mid, s.py)]);
    ctx.textAlign = "left";
    for (const s of own ? [own] : all.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 10)) {
      const text = s.label + " " + say.value(s.v), w = ctx.measureText(text).width, up = s.v > 0, x = Math.max(pad, Math.min(SC.W - pad - w, s.px - (up ? s.pw / 2 : w - s.pw / 2))), y = up ? s.py - 7 : s.py + 15, b = [x - 6, y - 11, x + w + 6, y + 3];
      if (!own && put.concat(bars).some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      put.push(b);
      ctx.fillStyle = UI.cssVar(put.length < 3 ? "--label-1" : "--label-2");
      ctx.fillText(text, x, y);
    }
  }

  function paintBench(ctx, SC, M, tileOf, on, text) {
    if (SC.kind === "bands") return paintBands(ctx, SC, tileOf, on, text);
    if (SC.kind === "leans") return paintLeans(ctx, SC, tileOf, on, text);
    const cam = SC.cam, white = ink("--white"), hotW = ink("--white-hot"), one = UI.cssVar("--label-1"), two = UI.cssVar("--label-2"), three = UI.cssVar("--label-3"), group = on ? on.split(":")[0] : null;
    const write = (str, x, y, font, fill, align) => { ctx.font = font; ctx.textAlign = align || "center"; ctx.fillStyle = fill; ctx.fillText(str, x, y); return ctx.measureText(str).width; };
    const line = (a, b, style, w) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = style; ctx.lineWidth = w || 1; ctx.stroke(); };
    ctx.textBaseline = "alphabetic";
    const A = cam(-SC.xr, 0, SC.far), B = cam(SC.xr, 0, SC.far), C = cam(SC.xr, 0, SC.near), D = cam(-SC.xr, 0, SC.near);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.closePath();
    const bed = ctx.createLinearGradient(A.x, A.y, C.x, C.y), rim = ctx.createLinearGradient(A.x, 0, B.x, 0);
    for (const [p, a] of [[0, 0.07], [0.45, 0.02], [1, 0.012]]) bed.addColorStop(p, rgba(white, a));
    for (const [p, a] of [[0, 0.55], [0.3, 0.14], [1, 0.05]]) rim.addColorStop(p, rgba(p ? white : hotW, a));
    ctx.fillStyle = bed;
    ctx.fill();
    line(A, B, rim);
    line(A, D, rgba(white, 0.14));
    line(B, C, rgba(white, 0.05));
    const f1 = "500 12px " + FONT, f2 = "400 11px " + FONT;
    SC.z.forEach((z, ri) => {
      const zf = SC.line[ri], end = cam(SC.xr, 0, zf), segs = SC.heads.filter((q) => q.ri === ri && q.id !== "rest");
      line(cam(-SC.xr, 0, z), cam(SC.xr, 0, z), rgba(white, 0.07));
      segs.forEach((q, i) => {
        const g = M.groups.find((x) => x.id === q.id), a = cam(q.x, 0, zf);
        ctx.globalAlpha = group && group !== q.id ? 0.45 : 1;
        const w1 = write(g.label, a.x + 2, a.y + 4, f1, one, "left"), w2 = write(text.group(g), a.x + w1 + 10, a.y + 4, f2, three, "left");
        const x0 = a.x + w1 + w2 + 20, x1 = segs[i + 1] ? cam(segs[i + 1].x, 0, zf).x - 12 : end.x;
        if (x1 > x0 + 8) line({ x: x0, y: a.y }, { x: x1, y: a.y }, rgba(white, 0.13));
        ctx.globalAlpha = 1;
      });
    });
    const quad = (p, fill) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    const ramp = (y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); for (const [p, css] of stops) g.addColorStop(p, css); return g; };
    const ghosts = [];
    for (const s of SC.order) {
      const c = lampOf(tileOf(s.id)), hot = mix(c, hotW, 0.66), dim = on && on !== s.id ? 0.3 : 1, k = lit(s.k), d = Math.min(SIDE, s.room / s.unit * 0.52) / 2;
      const P = (x, y, z) => cam(s.x + x * d, y, s.z + z * d), a0 = P(-1, 0, -1), b0 = P(1, 0, -1), c0 = P(1, 0, 1), d0 = P(-1, 0, 1);
      if (s.v === null) {
        ctx.beginPath();
        [a0, b0, c0, d0].forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = rgba(white, 0.3 * dim);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      const a1 = P(-1, s.h, -1), b1 = P(1, s.h, -1), c1 = P(1, s.h, 1), d1 = P(-1, s.h, 1), Rr = s.unit * (0.42 + 0.55 * s.k), Q = (b1.x - a1.x) * (0.62 + 0.5 * k);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = (0.1 + 0.42 * k) * dim;
      ctx.drawImage(glow(c), s.bx - Rr, s.by - Rr * SC.sin, Rr * 2, Rr * 2 * SC.sin);
      ctx.globalAlpha = dim;
      const wall = (q0, q1, q2, q3, w) => quad([q0, q1, q2, q3], ramp(q3.y, q0.y, [[0, rgba(c, (0.16 + 0.44 * k) * w)], [0.5, rgba(c, (0.07 + 0.15 * k) * w)], [1, rgba(c, 0.02 * w)]]));
      wall(d0, c0, c1, d1, 0.5);
      if (a0.x < d0.x - 0.5) wall(b0, c0, c1, b1, 0.6); else if (a0.x > d0.x + 0.5) wall(d0, a0, a1, d1, 0.9);
      wall(a0, b0, b1, a1, 1);
      quad([a1, b1, c1, d1], rgba(mix(c, hotW, 0.3), 0.14 + 0.5 * k));
      ctx.globalAlpha = (0.16 + 0.6 * k) * dim;
      ctx.drawImage(glow(c), s.px - Q, a1.y - Q * 0.46, Q * 2, Q * 0.92);
      ctx.globalAlpha = dim;
      line({ x: a1.x + 0.5, y: a1.y }, { x: a0.x + 0.5, y: a0.y }, ramp(a1.y, a0.y, [[0, rgba(hotW, 0.16 + 0.4 * k)], [1, rgba(white, 0.03)]]));
      line(a1, b1, rgba(hot, 0.45 + 0.55 * k), on === s.id ? 2.6 : 1.8);
      ctx.restore();
      if (s.was !== null && Math.abs(P(0, s.was, -1).y - a1.y) > 5) {
        const p0 = P(-1.35, s.was, -1), p1 = P(1.35, s.was, -1), far = Math.abs(p0.y - a1.y) > 24;
        line(p0, p1, rgba(white, (far ? 0.8 : 0.45) * dim), 1);
        if (far) line({ x: s.px, y: p0.y + 1 }, { x: s.px, y: a1.y - (s.was > s.h ? 6 : -6) }, rgba(white, 0.22 * dim));
        if (far && !on) ghosts.push(p1);
      }
    }
    const taken = SC.tiles.filter((s) => s.v !== null).map((s) => { const half = Math.min(SIDE, s.room / s.unit * 0.52) / 2, x0 = cam(s.x - half, s.h, s.z - half), x1 = cam(s.x + half, 0, s.z + half); return [x0.x - 6, Math.min(x0.y, x1.y) - 8, x1.x + 6, x1.y + 4]; });
    ctx.font = f2;
    const long = ctx.measureText(text.when + "'s share").width;
    for (const p of ghosts) { const x = p.x + 7, y = p.y + 4; if (!taken.some((b) => x < b[2] && x + long > b[0] && y - 9 < b[3] && y + 2 > b[1])) write(text.when + "'s share", x, y, f2, three, "left"); }
    for (const s of SC.tiles) {
      const y = s.by + s.unit * SIDE * 0.5 * SC.sin + 14;
      ctx.font = f1;
      const font = ctx.measureText(s.label).width <= s.room - 4 ? f1 : "500 11px " + FONT;
      ctx.globalAlpha = on && on !== s.id ? 0.45 : 1;
      write(s.label, s.bx, y, font, s.v === null ? three : one);
      write(s.v === null ? DASH : text.value(s.v), s.bx, y + 13, f2, on === s.id ? one : s.v === null ? three : two);
      ctx.globalAlpha = 1;
    }
  }

  const HOLD_MS = 1200;
  const WEEK = { Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday" };

  K.view("floor", (panel, kit) => {
    const { D, M: base } = kit, S = { basis: "session", measure: "premium", scale: "linear", sel: null, over: null, picked: false }, body = kit.body("Floor");
    const plot = h("div", { class: "mk-plot mk-bench" }), cv = h("canvas", { class: "lx-cv", role: "img" }), foot = h("div", { class: "mk-fl-foot" }), side = h("div", { class: "mk-fl-side" });
    plot.append(cv, foot);
    body.append(plot, side);
    panel.querySelector(".mk-pane").classList.add("is-lead");
    const ctx = cv.getContext("2d");
    let model3 = null, SC = null, table = null, W = 0, H = 0, bases = null, past = null, when = null;

    const kind = () => MEASURES.find((q) => q.id === S.measure), money0 = (v) => (S.measure === "volume" ? F.num(v) : S.measure === "lean" ? moneyS(v) : F.money(v));
    const text = { value: money0, get when() { return when; }, group: (g) => (S.measure === "volume" ? (g.vol === null ? "" : F.num(g.vol)) : F.money(g.prem) + (g.share === null ? "" : "  " + (g.share < 0.005 ? "<1%" : F.pct(g.share, 0)))) };
    const tileOf = (id) => model3.tiles.find((t) => t.id === id);

    function draw() {
      const w = plot.clientWidth, hh = plot.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
      if (!model3 || w < 8 || hh < 8) return;
      if (w !== W || hh !== H || cv.width !== Math.round(w * dpr)) { W = w; H = hh; cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); SC = null; }
      if (!SC) SC = bench(model3, past, S.measure, w, hh - (foot.offsetHeight || 0), S.scale);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, hh);
      if (SC) paintBench(ctx, SC, model3, tileOf, S.over || S.sel, text);
    }

    function names(t) {
      const list = t.basis === "session" && t.sess ? t.sess.tickers.filter((x) => x.r && isNum(x.prem)).map((x) => ({ t: x.t, prem: x.prem, net: x.net, sided: x.gross })) : (t.nameList || []).map((x) => ({ t: x.t, prem: x.prem, net: x.net, sided: x.up + x.down }));
      return list.sort((a, b) => b.prem - a.prem).slice(0, 8);
    }
    let seats = 0;
    const seatsOf = () => ((side.clientWidth >= 420 || side.offsetLeft > plot.offsetLeft) && side.clientHeight > 200 && plot.clientHeight > 240 ? Math.floor((side.clientHeight - 26) / 25) : 0);
    function build() {
      top = Math.max(1e-9, ...model3.tiles.map((t) => t.share || 0));
      const of = (t) => valueOf(t, S.measure), out = [], all = [];
      const list = model3.tiles.filter((t) => isNum(of(t))).sort((a, b) => Math.abs(of(b)) - Math.abs(of(a))), own = (t, who) => who.length && !(who.length === 1 && who[0].t === t.label);
      let left = S.sel || S.chose || model3.basis === "session" ? 0 : (seats = seatsOf()) - list.length;
      for (const t of list) {
        const net = netOf(t), prem = valueOf(t, "premium"), who = names(t), b = boundsOf(t);
        const was = past && past.get(t.id);
        const row = { id: t.id, t, label: t.group === "etf" ? t.label : fullOf(t), small: t.group === "etf" || t.group === "index" ? t.sub : t.group === "rest" ? "only a total" : "", rest: t.group === "rest", was: was && isNum(was.share) ? was.share : null, prem, vol: valueOf(t, "volume"), share: t.share, rel: t.share === null ? null : t.share / top, net, lean: isNum(net) && prem > 0 ? net / prem : null, b, who: who.length === 1 && who[0].t === t.label ? "" : who.map((x) => x.t).join("  "), why: whyNull(t, "lean") };
        const kids = (own(t, who) ? who : []).map((x) => ({ id: t.id + "/" + x.t, child: x.t, prem: x.prem, vol: null, share: x.prem / model3.total, rel: x.prem / model3.total / top, net: x.net, lean: isNum(x.net) && x.prem > 0 ? x.net / x.prem : null, b: leanBounds(x.net, x.prem, x.sided), who: "" }));
        const shown = S.sel === t.id ? kids : left > 1 ? kids.slice(0, left) : [];
        if (S.sel !== t.id) left -= shown.length;
        out.push(row, ...shown);
        all.push(row, ...kids);
      }
      return { rows: out, all };
    }

    const label = (n, r, c) => {
      const small = r.small && (!r.rest || c.w > 128) ? r.small : "", key = (r.child || r.label) + "|" + small;
      if (n.mkL === key) return;
      n.mkL = key;
      n.title = r.rest ? "The feed gives this part only as a total, with no class and no side." : "";
      const go = n.querySelector(".lx-go"), A = window.FlowsUI.asset;
      if (r.child && A) A.load().catch(() => null);
      n.replaceChildren(...[go, r.child ? h("span", { class: "mk-ind", "aria-hidden": "true" }) : null, r.child && A ? A.mark(r.child, { size: 16 }) : null, h("b", { class: "lx-tk" + (r.child || r.rest ? " is-kid" : "") }, r.child || r.label), small ? h("small", { class: "lx-tf" }, small) : null].filter(Boolean));
    };
    let top = 1;
    const cols = (w, coarse) => [
      { k: "t", t: "Class", l: true, lead: true, min: coarse ? 108 : 104, w: `minmax(${coarse ? 108 : 104}px, 1fr)`, p: 0, f: label },
      T.cell.text((r) => (isNum(r.prem) ? F.money(r.prem) : null), { k: "pr", t: "Premium", min: 60, p: 0, by: (r) => r.prem }),
      T.cell.bar((r) => ({ v: r.rel, mark: r.was === null || r.was === undefined ? null : r.was / top, text: r.share === null ? null : r.share < 0.005 ? "<1%" : F.pct(r.share, 0), said: "Share of the premium" + (isNum(r.was) ? "; the tick is " + when + ", " + F.pct(r.was, 1) : "") }), { t: "Share", min: coarse ? 40 : 88, w: coarse ? "40px" : "minmax(88px, 1fr)", room: coarse ? 40 : 38, p: coarse ? 3 : 2, by: (r) => r.share }),
      when ? T.cell.text((r) => (isNum(r.was) && isNum(r.share) ? (Math.abs(r.share - r.was) < 0.0005 ? "0.0" : F.signed((r.share - r.was) * 100, 1)) : r.child ? "\u2060" : null), { k: "pv", t: "vs " + when.slice(0, 3), min: 46, p: 4, by: (r) => (isNum(r.was) && isNum(r.share) ? r.share - r.was : null), said: "Change in share since " + when + ", in points" }) : null,
      T.cell.range((r) => ({ v: r.lean, lo: r.b && r.b[0], hi: r.b && r.b[1], why: r.why }), { t: "Lean, \u00b150%", min: 92, w: "minmax(92px, 1.1fr)", p: 3, half: 0.5, said: "Bullish less bearish premium over all premium, by convention; the bracket allows for premium with no stated side" }),
      T.cell.text((r) => (isNum(r.lean) ? F.pct(r.lean, 0, true) : r.child ? "" : null), { k: "ln", t: w < 420 ? "Lean" : "", min: 40, p: 1, by: (r) => r.lean, tone: true }),
      T.cell.money((r) => r.net, { k: "nt", t: "Net lean", min: 66, p: 5, said: "Bullish less bearish premium, by convention. The tide's net is calls less puts." }),
      T.cell.text((r) => (isNum(r.vol) ? F.num(r.vol) : r.child ? "\u2060" : null), { k: "vl", t: "Contracts", min: 62, p: 6, by: (r) => r.vol }),
      { k: "wh", t: "Largest names", min: 190, w: "minmax(190px, 1.1fr)", l: true, p: 7, f(n, r, c) { const all = r.who ? r.who.split(/\s+/) : [], out = []; let left = c.w; for (const t of all) { left -= 8 * t.length + 8; if (left < 0) break; out.push(t); } T.put(n, out.length ? out.join("  ") : "\u2060"); T.why(n, all.length > out.length ? all.join(", ") : null); } },
    ];
    table = kit.list(side, {
      label: "Classes by premium, share and lean", cols, key: (r) => r.id, fill: [24, 30],
      href: (r) => (r.child ? kit.open(r.child) : null),
      said: (r) => (r.child ? r.child + ", premium " + F.money(r.prem) + ". Open its page." : r.label + ", premium " + (isNum(r.prem) ? F.money(r.prem) : "not read") + (r.share === null ? "" : ", " + F.pct(r.share, 0) + " of all") + (r.lean === null ? "" : ", lean " + F.pct(r.lean, 0, true)) + ". Show its names."),
      pick(r) { if (r.child) return false; S.sel = S.sel === r.id ? null : r.id; S.chose = true; refresh(); return true; },
      peek(r) { S.over = r && !r.child ? r.id : null; draw(); }, on: (r) => r.id === S.sel,
    }, { few: 12, word: "smaller", title: "Every class" });

    const scale = h("button", { type: "button", class: "ui-more", onclick: () => { S.scale = S.scale === "log" ? "linear" : "log"; SC = null; words(); draw(); } }), drawnAs = h("span");
    foot.append(h("span", { class: "mk-key", "data-tone": "down" }, "bearish"), h("span", { class: "mk-key", "data-tone": "up" }, "bullish, by convention"), h("span", { class: "ui-mod-sp" }), drawnAs, scale);
    const words = () => { const log = S.scale === "log"; drawnAs.textContent = log ? "Heights are logarithms" : "Heights in proportion"; scale.textContent = log ? "Draw in proportion" : "Use a log scale"; scale.title = log ? "" : "A log scale tells the small classes apart."; };
    words();

    const hit = (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; return SC ? [...(SC.order || SC.tiles)].reverse().find((s) => x >= s.box[0] && x <= s.box[2] && y >= s.box[1] && y <= s.box[3]) || null : null; };
    cv.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const s = hit(e), id = s ? s.id : null; if (id === S.over) return; S.over = id; cv.style.cursor = id ? "pointer" : ""; draw(); note(); });
    cv.addEventListener("pointerleave", () => { if (S.over) { S.over = null; draw(); note(); } });
    cv.addEventListener("click", (e) => { const s = hit(e); S.sel = s && S.sel !== s.id ? s.id : null; S.chose = true; refresh(); });

    function note() {
      const t = S.over || S.sel ? tileOf(S.over || S.sel) : null;
      if (!t) { kit.read("Floor", null); return; }
      const net = netOf(t), prem = valueOf(t, "premium"), vol = valueOf(t, "volume");
      kit.read("Floor", [h("b", { class: "mk-rd-t" }, fullOf(t)), isNum(prem) ? kit.pair("premium", F.money(prem)) : h("span", { class: "mk-rd" }, whyNull(t, S.measure)), t.share === null ? null : kit.pair("share", F.pct(t.share, 1)), isNum(net) ? kit.pair("net lean", moneyS(net), base.toneOf(net)) : null, isNum(vol) ? kit.pair("contracts", F.num(vol)) : null]);
    }

    function relist() { const b = build(); table.set(b.rows, b.all); }
    function refresh() { relist(); draw(); note(); }

    bases = kit.seg("Floor", "Which premium", BASES.map((b) => b.label), (i) => { S.basis = BASES[i].id; S.picked = true; remake(); address(); }, 1);
    kit.seg("Floor", "What the heights show", MEASURES.map((q) => q.label), (i) => { S.measure = MEASURES[i].id; SC = null; remake(); });
    const wanted = /basis=(session|flagged)/.exec(location.hash);
    if (wanted) { S.basis = wanted[1]; S.picked = true; bases.pick(S.basis === "flagged" ? 0 : 1); }
    const address = () => { try { history.replaceState(history.state, "", "#view=floor&basis=" + S.basis); } catch (error) { void error; } };

    function remake() {
      const alerts = base.okFeed(D.alerts), m = base.okFeed(D.market), live = base.okFeed(D.funds), on = document.getElementById("mk").dataset.funds === "on";
      const funds = on ? { nightly: m && m.funds ? m.funds : null, live } : null;
      const make = (basis) => model(alerts, { universe: base.okFeed(D.universe), funds, basis, today: base.dayOf(live) });
      model3 = make(S.basis);
      past = null; when = null;
      const night = funds && funds.nightly, f0 = model3.funds;
      if (model3.basis === "session" && f0 && f0.src === "live" && night && night.session && night.session < f0.session) {
        const then = model(null, { universe: base.okFeed(D.universe), funds: { nightly: night, live: null }, basis: "session", today: night.session });
        if (then.basis === "session") { past = new Map(then.tiles.map((t) => [t.id, t])); when = WEEK[base.weekday(night.session)] || null; }
      }
      if (!S.picked && S.basis === "session" && model3.basis !== "session") bases.pick(0);
      else if (!S.picked && model3.basis === "session") bases.pick(1);
      const has = model3.tiles.some((t) => isNum(valueOf(t, S.measure)));
      if (!has) {
        const wait = D.alerts === undefined || (on && D.funds === undefined);
        if (!wait) kit.hush(body, base.unread(D.alerts) ? "The flagged windows could not be read" : "No class has a figure yet", "alerts");
        return;
      }
      kit.back(body);
      if (S.sel && !tileOf(S.sel)) S.sel = null;
      const told = answer(model3, S.measure, past, when);
      kit.say("Floor", told, told && told.replace(/(?:, against|;) .*$/, ".").replace(/ of \S+ in (?=flagged )/, " of "));
      const sess = model3.basis === "session", f = model3.funds, day = sess ? f.session : model3.session, at = sess ? f.readAt : base.readAt(alerts) || (alerts && alerts.generatedAt);
      const stamp = (day ? F.day(day) : "") + (at && F.time(at) !== DASH ? ", " + F.time(at) : "");
      kit.note("Floor", S.measure === "lean" ? [stamp + "; every print with a stated side, not the feed's tide", stamp + "; every sided print", stamp] : stamp);
      cv.setAttribute("aria-label", "The trading floor: one block for each class, height by " + kind().noun + ". The table beside it holds the same figures.");
      SC = null;
      refresh();
    }
    if (window.ResizeObserver) new ResizeObserver(() => { if (plot.clientWidth !== W || plot.clientHeight !== H) draw(); if (model3 && model3.basis !== "session" && !S.chose && seatsOf() !== seats) relist(); }).observe(plot);
    kit.need("funds");
    const PARTS = ["alerts", "market", "funds", "universe"];
    let held = 0;
    return {
      paint(changed) {
        const late = !model3 && PARTS.some((k) => D[k] === undefined);
        if (late) { if (!held && PARTS.some((k) => D[k] !== undefined)) held = setTimeout(remake, HOLD_MS); return; }
        clearTimeout(held);
        if (!model3 || PARTS.some((k) => changed.has(k))) remake();
      },
      leave() { S.over = null; kit.read("Floor", null); },
    };
  });
})();
