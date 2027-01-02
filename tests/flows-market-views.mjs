import assert from "node:assert/strict";
import { build, answer, SECTORS, INDEXES } from "./lib/bench-world.mjs";
import { bootLux } from "./lib/lux-boot.mjs";
import { earningsState, earningsInside, HORIZON_SESSIONS } from "../shared/flows-horizon.js";
import { rankMoves } from "../shared/flows-moves0.js";

const KIT = (win) => { win.FlowsUI = Object.freeze({ ...win.FlowsUI, marketKit: Object.freeze({ view() {}, pair: () => null, trace() {}, open: (t) => "/flows/ticker/?t=" + t, phone: () => false }) }); };
const FILES = ["flows-lux-table.js", "flows-market-model.js", KIT, "flows-market-floor.js", "flows-market-sectors.js", "flows-market-vol.js", "flows-market-flow.js"];
const boot = (more = {}) => { const { UI } = bootLux([], { files: FILES, more }); return { M: UI.marketModel, S: UI.marketSectors, V: UI.marketVol, W: UI.marketFlow, Q: UI.floor, F: UI.F }; };
const get = (w, path) => answer(w, new URL("https://x.test/api/flows/" + path));
const feeds = (w) => ({ market: get(w, "market"), pulse: get(w, "pulse"), regime: get(w, "regime"), universe: get(w, "universe"), daily: get(w, "tide-daily"), alerts: get(w, "flowalerts"), voldesk: get(w, "voldesk"), live: w.live.market, breadth: w.live.breadth, vol: w.live.vol, strips: w.live.strips, series: w.live["strips:series"], funds: w.live.funds });
const near = (a, b, e = 1e-9) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= e * Math.max(1, Math.abs(b)));
const FORBIDDEN = /\b(?:will|should|shall|expect|likely|forecast|predict|target|tape|unusual|conviction)\b|\u2014|vendor/i, words = (s) => s.split(/\s+/).filter(Boolean).length;
const middle = (list) => { const v = list.filter((x) => x !== null).sort((a, b) => a - b); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null; };
const nth = (n) => n + (Math.floor(n / 10) % 10 === 1 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const YEAR = Math.sqrt(252), MINUS = "\u2212";
let checks = 0;

function judge({ M, S, V, W, Q, F }) {
  const bad = [], t = (ok, why) => { checks++; if (!ok && !bad.includes(why)) bad.push(why); }, plain = (line, why) => t(typeof line === "string" && words(line) <= 14 && !FORBIDDEN.test(line) && !/undefined|null|NaN/.test(line), why || "a sentence keeps to the house's words: " + line);
  for (let seed = 1; seed <= 8; seed++) {
    const w = build({ seed }), D = feeds(w), U = D.universe, all = [...w.truth.name.values()], col = (k) => all.map((q) => q[k]);

    const tide = M.tideNow(D), net = w.truth.tide.net, now = net[net.length - 1], past = w.truth.days.map((d) => d[3]), below = past.filter((v) => v < now).length;
    t(tide.net === now && tide.hi === Math.max(...net) && tide.lo === Math.min(...net) && tide.live === true && tide.day === w.session, "the tide is the live session's last reading, with its own high and low");
    t(tide.past.length === 252 && tide.prev.d === w.last && tide.prev.net === past[251] && near(tide.mid, middle(past)), "a live session is set against every stored day, the last one named");
    t(tide.stand.pct === Math.max(1, Math.min(99, Math.round(100 * below / 252))) && tide.stand.place === Math.min(below, 252 - below) + 1 && tide.stand.low === below < 252 - below, "a standing counts the days under it");
    const line = M.tideSaid(tide), place = Math.min(below, 252 - below) + 1;
    plain(line);
    t(line.endsWith(`${place === 1 ? "the most" : "the " + nth(place) + " most"} ${below < 252 - below ? "bearish" : "bullish"} of 253 sessions.`), "the sentence says the place among the year and today");
    const close = M.tideNow({ ...D, live: { ...D.live, session: w.last, tide: { ...D.live.tide, date: w.last } }, breadth: undefined, pulse: undefined });
    t(close.live === false && close.past.length === 251 && close.prev.d === w.truth.days[250][0], "at the close the day is not compared with itself");

    const strip = M.strip(D).cells, by = Object.fromEntries(strip.map((c) => [c.k, c]));
    t(strip.length === 8 && ["tide", "cap", "breadth", "pcr", "SPY", "QQQ", "IWM", "iv"].every((k, i) => strip[i].k === k), "the strip keeps its eight readings in their order");
    const bull = all.filter((q) => q.tilt > 0).length, bear = all.filter((q) => q.tilt < 0).length;
    t(by.breadth.left === `${bull} bought, ${bear} sold` && by.breadth.v === F.pct(bull / all.length, 0), "breadth counts names, over every name");
    for (const k of ["SPY", "QQQ", "IWM"]) { const q = w.truth.live.get(k); t(by[k].v === M.usdS(q.net) && by[k].left === F.px(q.px, 2) && by[k].right === F.pct(q.chg, 2, true) && by[k].inst[0] === "path" && by[k].inst[1].values.every((v, i) => v === q.path[i]) && q.net === q.path[q.path.length - 1], "an index fund prints its own live row and its own path"); }
    t(by.pcr.v === F.px(0.645, 2) && /under its year$/.test(by.pcr.left), "put to call is said against its year, on the right side");
    t(by.iv.left === nth(Math.round(middle(col("ivp")))) + " in its year", "the volatility cell gives the middle percentile");
    const flows = D.regime.fundFlows.byEtf, made = M.created(D);
    t(made.length === 3 && made.every((r) => { const q = flows[r.t]; return r.usd === q.changeUsd && r.sum === q.cum20Usd && r.z === q.z20 && r.n === q.n && r.day === q.date && r.net === w.truth.live.get(r.t).net; }), "a fund's shares carry their own day, their 20 sessions and their place, beside its own options");
    t(M.createdSaid(made) === "$6.02B of SPY was redeemed, $3.43B of IWM created." && made[1].usd === 0, "the largest two are said, redeemed for a fall and created for a rise, and a measured zero stays a zero");
    t(M.createdSaid(made.map((r) => ({ ...r, usd: 0 }))) === "No fund shares were created or redeemed." && M.createdSaid(made.map((r) => ({ ...r, usd: Math.abs(r.usd) }))) === "$6.02B of SPY was created, $3.43B of IWM." && M.created({ ...D, regime: undefined }).length === 0 && M.created({ ...D, regime: { ...D.regime, fundFlows: { status: "ok", byEtf: { SPY: { status: "failed" } } } } }).length === 0, "with nothing moved, or one side alone, or no read, it says no more than it has");
    for (const line of [M.createdSaid(made), M.createdSaid(made.map((r) => ({ ...r, usd: 0 })))]) plain(line);
    const lit = M.capTide({ ...D, breadth: { ...D.breadth, __ff: { stateAt: () => "live" } } }), held = M.capTide(D), closed = M.capTide({ ...D, breadth: { ...D.breadth, session: D.market.sessionDate } }), gone = M.capTide({ ...D, breadth: { ...D.breadth, cap: { ...D.breadth.cap, value: null, reason: "coverage" } } });
    t(lit.src === "live" && lit.value === 0.0052 && lit.day === w.session, "the cap-weighted tide is live while its key is live");
    t(held.src === "held" && held.value === 0.0052 && held.day === w.session && held.at === lit.at, "once the key rests, the running session's last reading still stands before an older close");
    t(closed.src === "nightly" && closed.value === 0.0139 && closed.day === w.last && gone.src === "nightly" && gone.value === 0.0139, "a session's own close replaces its last reading, and a withheld reading gives way to the close");
    const cell = (x) => M.strip(x).cells.find((c) => c.k === "cap");
    t(cell(D).right === F.time(held.at) && cell(D).day === null && cell({ ...D, breadth: undefined }).right === "close" && cell({ ...D, breadth: undefined }).day === M.weekday(w.last), "the cell says when it was read, or whose close it is", [cell(D).right, cell({ ...D, breadth: undefined }).day]);
    t(M.strip({}).cells.every((c) => c.none === "" || c.none) && M.strip({ market: { __unreadable: true } }).cells.find((c) => c.k === "breadth").none === "Could not be read" && M.strip({ market: { status: "pending" } }).cells.find((c) => c.k === "breadth").none === "Not published yet", "a cell with nothing to print gives its reason");

    const groups = M.sectorBreadth(U);
    for (const g of groups) {
      const own = all.filter((q) => q.sector === g.name), b = own.filter((q) => q.tilt > 0).length, d = own.filter((q) => q.tilt < 0).length;
      t(g.bought === b && g.sold === d && near(g.share, b / (b + d)) && near(g.day, middle(own.map((q) => q.chg))) && near(g.iv, middle(own.map((q) => q.iv30))), "a sector's breadth is its own names'");
    }
    t(groups.length > 3 && groups.every((g, i) => !i || groups[i - 1].share >= g.share), "sectors run from the most bought");
    plain(M.breadthSaid(D.market, groups));

    const model = S.rowsOf(D), index = model.rows.find((q) => q.funds);
    t(model.live && model.day === w.session && model.rows.length === 12, "eleven sectors and the index funds stand on one clock");
    for (const name of SECTORS) { const r = model.rows.find((q) => q.name === name), own = D.breadth.sectors.rows[name].net; t(r.last === own[own.length - 1] && r.net.length === own.length && r.mins[0] === 1050 && r.mins[1] === 1055, "a sector's line is the stored line, on the session's minutes"); const c = D.funds.sweep && D.funds.sweep.classes ? D.funds.sweep.classes["stock:" + name] : null; t(r.prem === (c ? c.cp + c.pp : null) && (r.prem ? near(r.size, r.last / r.prem) : r.size === null), "a tilt divides by the sector's own premium, or is absent"); }
    t(index.net.every((v, i) => near(v, INDEXES.reduce((a, k) => a + w.truth.live.get(k).path[i], 0), 1e-9)), "the index line sums the four funds at each read");
    const apart = { ...D, series: { ...D.series, cols: { ...D.series.cols, net: { ...D.series.cols.net, DIA: D.series.cols.net.DIA.map(() => null) } } } }, three = S.rowsOf(apart).rows.find((q) => q.funds);
    t(index.who === "SPY, QQQ, IWM and DIA" && three.who === "SPY, QQQ and IWM" && three.net.every((v, i) => near(v, ["SPY", "QQQ", "IWM"].reduce((a, k) => a + w.truth.live.get(k).path[i], 0), 1e-9)), "and is named for the funds it sums, no other");
    t(S.steps([1, 4, null, 9]).join() === "1,3,,5", "a step across a missing read is measured from the last one held");
    const ends = model.rows.filter((q) => !q.funds).map((q) => q.last), told = S.said(model.rows, "usd");
    plain(told);
    t(Math.max(...ends) > 0 && Math.min(...ends) < 0 ? told.includes(M.usdS(Math.min(...ends))) && told.includes(M.usdS(Math.max(...ends))) && told.indexOf("sold most") < told.indexOf("bought most") : told.startsWith("Every sector was " + (Math.min(...ends) >= 0 ? "bought" : "sold")), "the sector sentence names both ends");

    const sized = S.said(model.rows, "size"), tilts = model.rows.filter((q) => !q.funds && q.size !== null).sort((x, y) => y.size - x.size);
    if (tilts.length > 1) { const top = tilts[0].size, foot = tilts[tilts.length - 1].size; plain(sized); t(!/lean/.test(sized) && (top > 0 && foot < 0 ? sized.includes(F.pct(foot, 1, true)) && sized.includes(F.pct(top, 1, true)) && sized.indexOf(" sold most") > 0 && sized.indexOf(" sold most") < sized.indexOf("bought most") : sized.startsWith("Every sector was " + (foot >= 0 ? "bought" : "sold"))), "for their size a sector is still bought or sold, by its own share", sized); }

    const site = D.voldesk.site;
    t(V.moved(site) === "The Nasdaq-100 moved together more than its options imply." && V.moved({ ...site, implied: 0.7 }) === "The Nasdaq-100 moved together less than its options imply." && V.moved({ ...site, implied: site.realized21 }) === "The Nasdaq-100 moved together as its options imply." && V.moved({ implied: null, realized21: 0.5 }) === null, "correlation is said for the index it is measured on, implied against realised");
    plain(V.moved(site));

    const cloud = V.cloudOf(D), dear = all.filter((q) => q.iv30 > q.rv20).length, cheap = all.filter((q) => q.iv30 < q.rv20).length;
    t(cloud.rows.length === all.length && cloud.dear === dear && cloud.cheap === cheap && cloud.funds.length === 4, "every name with both volatilities is in the cloud, and the four funds");
    t(cloud.rows.every((r) => { const q = w.truth.name.get(r.t); return near(r.iv, q.iv30) && near(r.rv, q.rv20) && near(r.ratio, q.iv30 / q.rv20) && r.ed === q.ed; }) && near(cloud.iv, middle(col("iv30"))) && near(cloud.rv, middle(col("rv20"))), "a name stands at its implied and its realised volatility");
    plain(V.cloudSaid(cloud));
    t(V.cloudSaid(cloud).includes(`${cheap >= dear ? "below" : "above"} the last month's realised in ${Math.max(cheap, dear)} of ${all.length} names`), "the volatility sentence counts the larger side");
    const curves = V.curvesOf(D), spy = curves.find((c) => c.t === "SPY");
    t(curves.length === 4 && spy.now && spy.iv30 === D.vol.index.SPY.v30 && spy.was === D.voldesk.term.funds.SPY.iv30 && spy.pts.length === 9 && spy.before.length === 8 && near(spy.place, (spy.iv30 - 0.11) / 0.22), "a live curve keeps last night's beside it, and its place in the year");
    t(V.curvesOf({ ...D, vol: undefined }).every((c) => !c.now && c.before.length === 0 && c.iv30 === D.voldesk.term.funds[c.t].iv30), "with no live read the stored curve stands alone");
    plain(V.curveSaid(curves));
    const m3 = V.matrixOf(D, "3M"), y1 = V.matrixOf(D, "1Y"), cells = D.voldesk.matrix["3M"].cells, n = 7;
    let k = 0, same = true;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const v = cells[k++][0]; if (m3.v[i][j] !== v || m3.v[j][i] !== v) same = false; }
    t(same && m3.t.join() === D.voldesk.matrix.tickers.join() && m3.v.every((r, i) => r[i] === null), "a correlation stands on both sides of the diagonal, in the payload's order");
    const far = V.shifts(D);
    t(far.length === 21 && far.every((r, i) => !i || Math.abs(far[i - 1].now - far[i - 1].year) >= Math.abs(r.now - r.year)) && far.every((r) => r.now === m3.v[m3.t.indexOf(r.a)][m3.t.indexOf(r.b)] && r.year === y1.v[y1.t.indexOf(r.a)][y1.t.indexOf(r.b)]), "pairs run from the furthest from their year");

    floorOf(w, D, seed);
    const flow = W.windowsOf(D), raw = D.alerts.rows.filter((r) => r.prem > 0);
    t(flow.rows.length === raw.length && near(flow.total, raw.reduce((a, r) => a + r.prem, 0)) && flow.rows.every((r, i) => !i || flow.rows[i - 1].prem >= r.prem), "every flagged window is listed once, the largest first");
    for (const r of flow.rows) { const q = raw.find((x) => x.t === r.t && x.cp === r.cp && x.k === r.strike && x.exp === r.exp && x.prem === r.prem), call = q.cp === "C"; t(near(r.up, call ? q.askPrem : q.bidPrem) && near(r.down, call ? q.bidPrem : q.askPrem) && near(r.up + r.down + r.none, q.prem, 1e-6), "a call bought is bullish, a put bought bearish, and the rest has no side"); }
    const keys = flow.rows.map((r) => r.k), again = W.windowsOf({ ...D, alerts: { ...D.alerts, rows: [...D.alerts.rows].reverse() } }).rows.map((r) => r.k);
    t(new Set(keys).size === keys.length && [...again].sort().join() === [...keys].sort().join(), "a window keeps one name of its own, whatever order the read comes in");
    const names = W.namesOf(flow), root = (x) => (x === "SPXW" ? "SPX" : x);
    for (const q of names) { const own = raw.filter((r) => root(r.t) === q.t), prem = own.reduce((a, r) => a + r.prem, 0), up = own.reduce((a, r) => a + (r.cp === "C" ? r.askPrem : r.bidPrem), 0), down = own.reduce((a, r) => a + (r.cp === "C" ? r.bidPrem : r.askPrem), 0); t(q.n === own.length && near(q.prem, prem) && near(q.lean, (up - down) / prem, 1e-6) && near(q.lo, (up - down - (prem - up - down)) / prem, 1e-6) && near(q.hi, (up - down + (prem - up - down)) / prem, 1e-6), "a name's lean carries the range its unsided premium allows"); }
    t(!names.some((q) => q.t === "SPXW"), "weekly index contracts belong to their index");
    const days = W.daysOf(D);
    t(days.live && days.rows.length === w.truth.live.size - 4 && days.rows.every((r) => { const q = w.truth.live.get(r.t); return near(r.z, q.chg / (q.iv30p / YEAR), 1e-9); }) && days.rows.every((r, i) => !i || days.rows[i - 1].apart !== r.apart || Math.abs(days.rows[i - 1].z) >= Math.abs(r.z)), "implied days divide the move by the last close's one-day volatility");
    const at = new Map(U.t.map((x, i) => [x, i])), report = (x) => { const i = at.get(x); return { ed: U.cols.ed[i], rd: U.cols.rd ? U.cols.rd[i] : null }; };
    t(days.known && days.hz === HORIZON_SESSIONS && days.rows.every((r) => r.apart === (at.has(r.t) && earningsInside(report(r.t), HORIZON_SESSIONS, 1) === true) && r.state === (at.has(r.t) ? earningsState(report(r.t), HORIZON_SESSIONS, 1) : null)), "a name is set apart by the site's one rule, its report aged to the live session");
    t(days.clean === days.rows.filter((r) => !r.apart).length && days.rows.slice(0, days.clean).every((r) => !r.apart) && days.rows.some((r) => r.apart) && days.rows.filter((r) => r.state === "ahead").every((r) => r.left === report(r.t).ed - 1), "names near a report are ranked after the clean ones, with the sessions left");
    const one = days.rows.find((r) => at.has(r.t)).t, k1 = at.get(one), eds = U.cols.ed.slice(), rds = (U.cols.rd || U.t.map(() => null)).slice();
    eds[k1] = 1; rds[k1] = null;
    t(W.daysOf({ ...D, universe: { ...U, cols: { ...U.cols, ed: eds, rd: rds }, edUnstated: { [one]: 2 } } }).rows.find((r) => r.t === one).state === "unstated" && earningsState({ ed: 1, rd: null, edMax: 2 }, HORIZON_SESSIONS, 1) === "unstated", "a report with no stated time is neither before nor after the open");
    const night = W.daysOf({ ...D, strips: undefined }), flat = U.t.map((x, i) => ({ t: x, chg: U.cols.chg[i] / U.units.chg[1], iv30p: U.cols.iv30p[i] === null ? null : U.cols.iv30p[i] / U.units.iv30p[1], ...report(x) })).filter((r) => !INDEXES.includes(r.t));
    for (const [side, own] of [["up", (r) => r.z > 0], ["down", (r) => r.z < 0]]) { const want = rankMoves(flat, side), got = night.rows.filter(own); t(got.filter((r) => !r.apart).map((r) => r.t).join() === want.clean.map((r) => r.t).join() && got.filter((r) => r.apart).map((r) => r.t).join() === want.apart.map((r) => r.t).join(), "at the close the order is the leaf's, on both sides"); }
    t(night.live === false && night.day === U.sessionDate && W.daysOf({ ...D, universe: { ...U, hz: undefined } }).known === false && W.daysOf({ ...D, universe: { ...U, hz: undefined } }).rows.every((r) => !r.apart), "with no window in the payload nothing is set apart, and the page knows it");
    const added = W.addedOf(D), kept = D.pulse.oiChange.rows.filter((r) => r.exp > w.last);
    t(added.rows.length === kept.length && added.gone === 1 && added.rows.every((r) => r.now - r.was >= 0 && r.exp > w.last), "a contract that has expired is not new open interest");
  }
  function floorOf(w, D, seed) {
    const G = { SPY: "funds:SPY", QQQ: "funds:QQQ", IWM: "funds:IWM", DIA: "funds:DIA", SPX: "index:SPX", SPXW: "index:SPX", NDX: "index:NDX", NDXP: "index:NDX", RUT: "index:RUT", RUTW: "index:RUT", VIX: "index:VIX", VIXW: "index:VIX", GLD: "other:Commodities", SLV: "other:Commodities", CPER: "other:Commodities", GDX: "other:Commodities", COPX: "other:Commodities", XLK: "etf:XLK", XLE: "etf:XLE" };
    const sector = new Map(D.universe.t.map((x, i) => [x, D.universe.sectors[D.universe.sec[i]] || null])), idOf = (x) => G[x] || "stocks:" + (sector.get(x) || "No sector"), raw = D.alerts.rows.filter((r) => r.prem > 0), total = raw.reduce((a, r) => a + r.prem, 0), own = new Map();
    for (const r of raw) {
      const id = idOf(r.t), q = own.get(id) || { n: 0, prem: 0, up: 0, down: 0, vol: 0, names: new Map() }, call = r.cp === "C";
      q.n += 1; q.prem += r.prem; q.vol += r.size; q.up += call ? r.askPrem : r.bidPrem; q.down += call ? r.bidPrem : r.askPrem; q.names.set(r.t, (q.names.get(r.t) || 0) + r.prem);
      own.set(id, q);
    }
    const flat = Q.model(D.alerts, { universe: D.universe, funds: { nightly: D.market.funds, live: w.live.funds }, basis: "flagged" }), hot = flat.tiles.filter((q) => q.n);
    t(hot.length === own.size && near(flat.total, total) && hot.every((q) => { const e = own.get(q.id); return e && q.n === e.n && near(q.prem, e.prem) && near(q.vol, e.vol) && near(q.net, e.up - e.down, 1e-6) && near(q.share, e.prem / total); }), "a class on the floor is the sum of its own windows, its lean calls on the ask and puts on the bid less the rest");
    t(near(hot.reduce((a, q) => a + q.share, 0), 1) && flat.tiles.filter((q) => !q.n).every((q) => Q.valueOf(q, "premium") === null && q.share === null), "the shares of the floor make a whole, and a class with nothing flagged has no figure");
    t(hot.every((q) => { const e = own.get(q.id), un = e ? Math.max(0, e.prem - e.up - e.down) : 0, b = Q.boundsOf(q); return e && near(b[0], (e.up - e.down - un) / e.prem, 1e-6) && near(b[1], (e.up - e.down + un) / e.prem, 1e-6); }), "a lean carries the range its unsided premium leaves");
    t(hot.every((q) => own.has(q.id) && q.nameList.map((x) => x.t).join() === [...own.get(q.id).names].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]).join()), "a class lists its names from the largest");

    const block = w.live.funds, classes = { "stock:Technology": { n: 61, cp: 9e9, pp: 3e9, cv: 4e6, pv: 2e6, vols: 61, sided: 61, bu: 5e9, be: 3e9, top: [["SYA101", 4e9, 1e9, 3e9]] }, etfs: { n: 400, cp: 1e9, pp: 2e9, cv: 1e6, pv: 1e6, vols: 380, sided: 400, bu: 7e8, be: 1.6e9, top: [] } };
    const funds = Object.values(block.rows).filter((q) => q.cp !== undefined && q.cp !== null).reduce((a, q) => a + q.cp + q.pp, 0), market = funds + 15e9 + 4e9 + seed * 1e7, sweep = { session: block.session, classes, market: { cp: market * 0.6, pp: market * 0.4, cv: null, pv: null } };
    const full = Q.model(D.alerts, { universe: D.universe, funds: { nightly: D.market.funds, live: { ...block, sweep } }, basis: "session" }), at = (id) => full.tiles.find((q) => q.id === id);
    t(full.basis === "session" && full.funds.src === "live" && near(full.total, market, 1e-9), "the whole session is a share of the whole market");
    for (const k of ["SPY", "QQQ", "IWM", "XLK"]) { const q = block.rows[k], own2 = at((k === "XLK" ? "etf:" : "funds:") + k), un = Math.max(0, q.cp + q.pp - q.bu - q.be), net = q.bu - q.be, prem = q.cp + q.pp; t(near(own2.vals.premium, prem) && near(own2.vals.volume, q.cv + q.pv) && near(own2.vals.lean, net) && near(own2.share, prem / market) && near(own2.bounds[0], (net - un) / prem) && near(own2.bounds[1], (net + un) / prem), "a fund's session is its row"); }
    t(near(at("stocks:Technology").vals.premium, 12e9) && near(at("stocks:Technology").vals.lean, 2e9) && Boolean(at("rest:market")) && near(at("rest:market").vals.premium, market - funds - 15e9, 1e-6) && at("rest:market").vals.lean === null && near(full.tiles.reduce((a, q) => a + (q.share || 0), 0), 1, 1e-9), "what no class read stands as one block of its own, so the floor adds up to the market");
    const past = new Map(full.tiles.map((q, i) => [q.id, { ...q, share: q.share * (i % 2 ? 1.2 : 0.8), vals: { ...q.vals, premium: q.vals.premium === null ? null : q.vals.premium * (i % 2 ? 1.2 : 0.8) } }])), had = new Map([...past].map(([id, q]) => [id, q.vals.premium || 0])), held = [...had.values()].reduce((x, y) => x + y, 0);
    const desk = Q.bench(full, past, "premium", 900, 640, "linear"), up = desk.tiles.filter((q) => q.v > 0), tallest = up.reduce((x, q) => (q.h > x.h ? q : x)), least = Math.min(...up.map((q) => q.h));
    t(desk.kind === "bench" && up.every((q) => near(q.h, least, 1e-6) || near(q.h / q.v, tallest.h / tallest.v, 1e-6)) && tallest.v === Math.max(...up.map((q) => q.v)) && up.filter((q) => q.h > least * 1.0001).length >= 3, "a block on the desk's floor stands as tall as its premium, on one scale");
    t(desk.tiles.every((q) => q.box[1] >= -7 && q.box[3] <= 660 && q.box[0] >= -20 && q.box[2] <= 920), "and the floor keeps every block inside its own picture");
    const slab = Q.bench(full, past, "premium", 366, 150, "linear"), whole = slab.tiles.reduce((x, q) => x + q.v, 0), room = 366 - (slab.tiles.length - 1);
    t(slab.kind === "bands" && slab.tiles.every((q, i) => near(q.w, room * q.v / whole, 1e-6) && (!i || (q.v <= slab.tiles[i - 1].v && near(q.x, slab.tiles[i - 1].x + slab.tiles[i - 1].w + 1, 1e-6)))) && near(slab.tiles[slab.tiles.length - 1].x + slab.tiles[slab.tiles.length - 1].w, 366, 1e-6), "a phone's floor is one bar, each class as wide as its premium, the largest first");
    t(slab.tiles.every((q) => near(q.was, (had.get(q.id) || 0) / held, 1e-6)), "and the last session stands over it by its own shares");
    const tilt = Q.bench(full, past, "lean", 366, 150, "linear"), unit = Math.max(...tilt.tiles.map((q) => Math.abs(q.v)));
    t(tilt.kind === "leans" && tilt.tiles.every((q) => Math.sign(tilt.mid - q.py) === Math.sign(q.v) && near((tilt.mid - q.py) * unit, q.v * Math.max(...tilt.tiles.map((x) => Math.abs(tilt.mid - x.py))), 1e-6)), "a lean rises for bullish and falls for bearish, in proportion");

    const silent = Q.model(D.alerts, { universe: D.universe, funds: { nightly: null, live: { ...block, rows: { ...block.rows, SPY: { why: "no_row" }, XLK: { cp: null, pp: 5, cv: null, pv: 1, bu: null, be: null } } } }, basis: "session" }), spy2 = silent.tiles.find((q) => q.id === "funds:SPY"), xlk = silent.tiles.find((q) => q.id === "etf:XLK");
    t(Q.valueOf(spy2, "premium") === null && Q.whyNull(spy2, "premium") === "The feed returned no row for this fund this session." && Q.valueOf(xlk, "premium") === null && Q.valueOf(xlk, "lean") === null && /returned no side split/.test(Q.whyNull(xlk, "lean")), "a fund with no row, or half a row, has no figure and says why");
    const night = { ...D.market.funds, session: block.session, readAt: "2099-01-01T00:00:00.000Z" }, pick = (live, nightly, day) => Q.chooseFunds({ live, nightly }, day).block;
    t(pick(block, D.market.funds, block.session).src === "live" && pick(block, night, block.session).src === "nightly" && pick(null, D.market.funds, block.session).previous === true && pick({ ...block, rows: null }, null, block.session) === null, "the read of the day's own session stands, the later of two, and an older one says so");
    for (const measure of ["premium", "volume", "lean"]) for (const m of [flat, full]) { const line = Q.answer(m, measure); if (line !== null) plain(line, "the floor's sentence keeps to the house's words: " + line); }
    const lead = hot.filter((q) => q.sub !== "No sector").sort((a, b) => b.prem - a.prem).slice(0, 2);
    t(Q.answer(flat, "premium").includes(Q.fullOf(lead[0])) && Q.answer(flat, "premium").includes(Q.fullOf(lead[1])) && Q.answer(flat, "premium").includes(F.pct((lead[0].prem + lead[1].prem) / total, 0)), "the floor's sentence names the two largest classes and their share");
  }
  const a = (net, k = "x", name = "This week") => ({ k, name, net });
  for (const [rows, want] of [[[a(-5, "market"), a(-1), a(-2)], "Every book leans bearish."], [[a(5, "market"), a(1), a(2)], "Every book leans bullish."], [[a(-5, "market"), a(-1), a(-2), a(3, "z", "0DTE")], "Only 0DTE leans bullish."], [[a(-1), a(-2), a(3), a(4), a(5)], "2 of 5 books lean bearish."], [[a(-5, "market"), a(1)], null]]) t(M.booksSaid(rows) === want, "the books sentence counts the smaller side");
  t(M.standing([1, 2, 3, 4], 9).place === 1 && M.standing([1, 2, 3, 4], 9).low === false && M.standing([], 3) === null && M.standing([1], null) === null, "a standing needs a past and a figure");
  t(M.ticks(0, 10, 5).join() === "0,2,4,6,8,10" && M.ticks(-0.013, 0.021, 4).every((v) => near(v * 100, Math.round(v * 100), 1e-9)), "ticks land on round figures");
  t(M.hourTicks({ day: "2026-12-08", t: ["2026-12-08T14:30:00Z", "2026-12-08T15:40:00Z", "2026-12-08T18:05:00Z"] }).ticks.map((q) => q.label).join() === "18:00,19:00,20:00,21:00", "hours are said in TRT");
  const spread = M.spread([{ y: 10 }, { y: 11 }, { y: 12 }, { y: 90 }], 14, 0, 100).map((q) => q.y).sort((x, y) => x - y);
  t(spread.every((v, i) => !i || v - spread[i - 1] >= 13.9) && spread[0] >= 0 && spread[3] <= 100, "labels are spread apart inside their box");
  t(M.root("SPXW") === "SPX" && M.root("NVDA") === "NVDA", "an index root is its index");
  const day = "2026-08-24", utc = (m) => new Date(Date.parse(day + "T00:00:00-04:00") + m * 6e4).toISOString(), ramp = (from, to, end) => { const n = (to - from) / 5 + 1; return Array.from({ length: n }, (_, i) => Math.round(end * (i + 1) / n)); };
  const run = (to, date = day) => ({ status: "ok", session: date, tide: { status: "ok", date, t: ramp(570, to, 1).map((_, i) => utc(570 + 5 * i)), ncp: ramp(570, to, 7e6), npp: ramp(570, to, 2e6), net: ramp(570, to, 7e6).map((v, i) => v - ramp(570, to, 2e6)[i]) } });
  const night = (to, bare = 0) => { const c = ramp(450, to, 1e6), q = ramp(450, to, 4e6); return { v: 2, status: "ok", sessionDate: day, readAt: utc(1010), tide: { status: "ok", points: c.map((v, i) => ({ t: utc(450 + 5 * i), callPrem: i >= c.length - bare ? null : v, putPrem: i >= c.length - bare ? null : q[i] })) } }; };
  const netOf = (pulse, live) => { const q = M.tideNow({ pulse, live }); return [q.net, q.market.src].join(); };
  t(netOf(night(970), run(955)) === "-3000000,nightly", "of two tides of one session the one whose last reading is later stands");
  t(netOf(night(970), run(975)) === "5000000,live" && netOf(night(970), run(970)) === "5000000,live", "the live one when it runs later, and on a tie");
  t(netOf(night(970, 4), run(955)) === "5000000,live", "a nightly ends at its last net, not at its last stamp");
  t(netOf(night(930), run(975, "2026-08-21")).endsWith("nightly"), "a live tide of an older session never displaces the nightly");
  return bad;
}

const sound = judge(boot());
assert.deepEqual(sound, [], "the market's figures hold: " + sound.join("; "));
const MODEL = "flows-market-model.js", SECT = "flows-market-sectors.js", VOL = "flows-market-vol.js", FLOW = "flows-market-flow.js", FLOOR = "flows-market-floor.js";
const PLANTED = [
  ["a window named by its place in the read", { [FLOW]: [[".map((r) => {", ".map((r, i) => {"], ["r.spanStart || r.rule || \"\"].join(\"|\")), t: r.t", "r.spanStart || r.rule || \"\", i].join(\"|\")), t: r.t"]] }],
  ["a percentile from the wrong end", { [MODEL]: [["pct: Math.max(1, Math.min(99, Math.round(100 * (below + same) / n)))", "pct: Math.max(1, Math.min(99, Math.round(100 * above / n)))"]] }],
  ["a place that forgets itself", { [MODEL]: [["place: (low ? below : above) + 1", "place: (low ? below : above)"]] }],
  ["bearish and bullish swapped", { [MODEL]: [["(st.low ? low : high)", "(st.low ? high : low)"]] }],
  ["the day compared with itself", { [MODEL]: [["m.day === last.d ? days.slice(0, -1) : days", "m.day === last.d ? days : days"]] }],
  ["breadth over the priced names alone", { [MODEL]: [["v: F.pct(bull / all, 0), tone: null", "v: F.pct(bull / (all + 9), 0), tone: null"]] }],
  ["the live tide first, whatever it reaches", { [MODEL]: [["market = b !== null && (a === null || b > a) ? pv : lv;", "market = lv;"]] }],
  ["a tie given to the nightly", { [MODEL]: [["(a === null || b > a) ? pv : lv", "(a === null || b >= a) ? pv : lv"]] }],
  ["a tide that ends at its last stamp, net or none", { [MODEL]: [["i >= 0; i--) if (s.net[i] !== null) { const ms", "i >= 0; i--) { const ms"]] }],
  ["a stale live read shown as live", { [MODEL]: [["on = newer && state === \"live\", dated", "on = newer, dated"]] }],
  ["an older close before the running session's last reading", { [MODEL]: [["(on || dated === null || lb.session > dated)", "on"]] }],
  ["a session's last reading after its own close", { [MODEL]: [["lb.session > dated)", "lb.session >= dated)"]] }],
  ["the sector counted by every name", { [MODEL]: [["if (tilt[i] > 0) g.bought += 1; else if (tilt[i] < 0) g.sold += 1;", "g.bought += 1;"]] }],
  ["put to call on the wrong side of its year", { [MODEL]: [["(q.z < 0 ? \"under\" : \"over\")", "(q.z < 0 ? \"over\" : \"under\")"]] }],
  ["the books sentence counts the larger side", { [MODEL]: [["up.length <= down.length ? up : down", "up.length <= down.length ? down : up"]] }],
  ["a weekly root left on its own", { [MODEL]: [["SPXW: \"SPX\"", "SPXX: \"SPX\""]] }],
  ["the index line drops a fund", { [SECT]: [["for (const f of who) {", "for (const f of who.slice(0, 3)) {"]] }],
  ["the index row named for funds it does not hold", { [SECT]: [["who: listed(who),", "who: listed(FUNDS),"]] }],
  ["a step across a gap measured from zero", { [SECT]: [["return v - net[j]; return v;", "return v; return v;"]] }],
  ["the sector sentence with its ends swapped", { [SECT]: [["return full(down) + was(down) + \" sold\" + most(down) + put(down)", "return full(up) + was(up) + \" sold\" + most(up) + put(up)"]] }],
  ["shares created said to be redeemed", { [MODEL]: [["(r.usd > 0 ? \"created\" : \"redeemed\")", "(r.usd > 0 ? \"redeemed\" : \"created\")"]] }],
  ["a measured zero dropped as no read", { [MODEL]: [["}).filter((r) => r.usd !== null);", "}).filter((r) => r.usd);"]] }],
  ["a month's creations printed for the day's", { [MODEL]: [["usd: q ? num(q.changeUsd) : null", "usd: q ? num(q.cum20Usd) : null"]] }],
  ["correlation said the wrong way round", { [VOL]: [["(d > 0 ? \"more\" : \"less\")", "(d > 0 ? \"less\" : \"more\")"]] }],
  ["the floor's heights as logarithms", { [FLOOR]: [["scale === \"linear\" ? Math.abs(v) / hi :", "scale === \"straight\" ? Math.abs(v) / hi :"]] }],
  ["a phone's floor in equal parts", { [FLOOR]: [["const w = room * q.v / held,", "const w = room / list.length,"]] }],
  ["the last session measured against today's whole", { [FLOOR]: [["return v > 0 && before > 0 ? v / before : 0;", "return v > 0 && before > 0 ? v / sum : 0;"]] }],
  ["a bearish lean that rises", { [FLOOR]: [["py: mid - room * q.v / ((up + down) || 1)", "py: mid - room * Math.abs(q.v) / ((up + down) || 1)"]] }],
  ["implied and realised swapped", { [VOL]: [["dear: rows.filter((r) => r.iv > r.rv)", "dear: rows.filter((r) => r.iv < r.rv)"]] }],
  ["a correlation from the wrong pair", { [VOL]: [["at.set(i + \":\" + j, c[0]);", "at.set(i + \":\" + (j === 6 ? 6 : j + 1), c[0]);"]] }],
  ["pairs in the payload's order", { [VOL]: [["return out.sort((x, y) => Math.abs(y.now - y.year) - Math.abs(x.now - x.year));", "return out;"]] }],
  ["last night's curve printed as now", { [VOL]: [["iv30 = now && num(l.v30) ? l.v30 : f ? num(f.iv30) : null", "iv30 = f ? num(f.iv30) : null"]] }],
  ["the floor's calls and puts swapped", { [FLOOR]: [["up = r.cp === \"C\" ? sp.ask : r.cp === \"P\" ? sp.bid : 0", "up = r.cp === \"C\" ? sp.bid : r.cp === \"P\" ? sp.ask : 0"]] }],
  ["a floor share of the largest class", { [FLOOR]: [["t.share = total > 0 && t.n ? t.prem / total : null;", "t.share = total > 0 && t.n ? t.prem / Math.max(...list.map((x) => x.prem)) : null;"]] }],
  ["a weekly index root on a block of its own", { [FLOOR]: [["const rootOf = (t) => ROOT_ALIAS[t] || t;", "const rootOf = (t) => t;"]] }],
  ["a lean with no room for the unsided premium", { [FLOOR]: [["[(net - Math.max(0, prem - sided)) / prem, (net + Math.max(0, prem - sided)) / prem]", "[net / prem, net / prem]"]] }],
  ["the remainder dropped from the floor", { [FLOOR]: [["        list.push(rest);\n", ""]] }],
  ["half a row read as zeros", { [FLOOR]: [["const hasP = isNum(r.cp) && isNum(r.pp)", "const hasP = isNum(r.cp) || isNum(r.pp)"]] }],
  ["the older read of a session preferred", { [FLOOR]: [["String(b.readAt || \"\") < String(a.readAt || \"\") ? -1 : 1", "String(b.readAt || \"\") < String(a.readAt || \"\") ? 1 : -1"]] }],
  ["another session's funds passed off as today's", { [FLOOR]: [["previous: Boolean(session)", "previous: false"]] }],
  ["a put bought counted as bullish", { [FLOW]: [["(r.cp === \"C\" ? sp.ask : sp.bid)", "(sp.ask)"]] }],
  ["a lean with no range", { [FLOW]: [["lo: (net - un) / n.prem", "lo: net / n.prem"]] }],
  ["names near a report among the clean ones", { [FLOW]: [["a.apart - b.apart || Math.abs(b.z)", "Math.abs(b.z)"]] }],
  ["a report not aged to the live session", { [FLOW]: [["F.elapsed(own.sessionDate, own.ahead || [], day)", "0"]] }],
  ["the unstated reports left out", { [FLOW]: [["edMax: F.later(eu, own.edUnstatedThrough, t, num(ed[i]))", "edMax: null"]] }],
  ["implied days on the year's volatility", { [FLOW]: [["im: iv / YEAR, z: chg / (iv / YEAR)", "im: iv / YEAR, z: chg / iv"]] }],
  ["an expired contract kept as new", { [FLOW]: [["r.exp > P.sessionDate)", "true)"]] }],
];
for (const [name, more] of PLANTED) {
  let found;
  try { found = judge(boot(more)); } catch (error) { if (/mutant anchor/.test(error.message)) throw error; found = ["threw: " + error.message]; }
  assert.ok(found.length > 0, "the planted build must fail: " + name);
  console.log("  ✓ caught: " + name + " (" + found[0] + ")");
}
console.log(`flows-market-views: ${checks} checks over eight worlds, ${PLANTED.length} planted wrong builds caught.`);
