import { median } from "./flows-stats.js";
import { clock } from "./flows-time.js";
import { compactDp, formatFixed, formatScaled } from "./flows-display-round.js";
import { earningsState, laterCandidate } from "./flows-horizon.js";
import { nextSession } from "./flows-calendar.js";

export const DAY_STORY = Object.freeze({
  v: 1,
  returnsMin: 60, flat: 0.35, notable: 1.5,
  sinceMin: 15, yearMin: 240, tideDays: 120, tideEdge: 0.1, agreeMin: 0.6, tideWeight: 0.2,
  stocks: 200, broad: 0.7, against: 0.55,
  volPoints: 0.5, volShare: 0.65,
  sectorStocks: 10, sectorShare: 0.2, sectorMove: 0.01,
  moverCap: 1e10, moverRatio: 4,
  reactions: 5, reactGap: 0.25,
  second: 0.55, headline: 0.45, textMin: 20, textMax: 700,
  aheadSessions: 5, leadCap: 1e10,
});

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
const WEEK = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
const finite = (v) => typeof v === "number" && Number.isFinite(v);
const whole = (v) => Number.isSafeInteger(v);
const obj = (v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const isDay = (d) => {
  const t = typeof d === "string" && DAY.test(d) ? Date.parse(d + "T00:00:00Z") : NaN;
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
};

export const daySaid = (d) => (isDay(d) ? MONTHS[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10)) : null);
export const weekdaySaid = (d) => (isDay(d) ? WEEK[new Date(d + "T00:00:00Z").getUTCDay()] : null);

const pct = (v, dp = 1) => formatFixed(100 * v, { dp, suffix: "%" });
const times = (v) => formatFixed(v, { dp: 1, suffix: "x" });
const money = (v) => formatScaled(v, compactDp, "$");
const moved = (v, up, down) => (v > 0 ? up : down) + " " + pct(Math.abs(v));
const wayOf = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

const INDEX_SAID = Object.freeze({ NDX: "Nasdaq 100", QQQ: "Nasdaq 100", SPX: "S&P 500", SPY: "S&P 500" });

function ledger(tide, session) {
  const cols = list(tide.cols), at = (k) => cols.indexOf(k);
  const d = at("d"), net = at("net"), close = at("close");
  if (d < 0 || net < 0) return [];
  return list(tide.days).filter((r) => Array.isArray(r) && isDay(r[d]) && r[d] <= session)
    .map((r) => ({ d: r[d], net: finite(r[net]) ? r[net] : null, close: close >= 0 && finite(r[close]) && r[close] > 0 ? r[close] : null }))
    .sort((a, b) => (a.d < b.d ? -1 : 1));
}

function sinceOf(rows, i, reaches) {
  for (let j = i - 1; j >= 0; j--) if (reaches(rows[j])) return { sessions: i - j, day: rows[j].d };
  return { sessions: i, day: null };
}

const sinceSaid = (what, hit) => (hit.day !== null
  ? hit.sessions >= DAY_STORY.sinceMin ? "its " + what + " since " + daySaid(hit.day) : null
  : hit.sessions >= DAY_STORY.yearMin ? "its " + what + " in a year" : hit.sessions >= DAY_STORY.sinceMin ? "its " + what + " in " + hit.sessions + " sessions" : null);

export function indexRead(tide, session) {
  const t = obj(tide), rows = ledger(t, session), i = rows.length - 1;
  const label = INDEX_SAID[obj(t.index).symbol] || null;
  if (!label || i < 1 || rows[i].d !== session) return null;
  const steps = [];
  for (let j = 1; j <= i; j++) {
    const a = rows[j - 1], b = rows[j];
    if (a.close !== null && b.close !== null && nextSession(a.d) === b.d) steps.push({ d: b.d, r: Math.log(b.close / a.close) });
  }
  const last = steps[steps.length - 1], before = steps.slice(0, -1).map((s) => s.r);
  if (!last || last.d !== session || before.length < DAY_STORY.returnsMin) return null;
  const mid = median(before), typical = 1.4826 * median(before.map((r) => Math.abs(r - mid)));
  if (!(typical > 0)) return null;
  const way = wayOf(last.r), k = steps.length - 1;
  const since = way === 0 ? null : sinceOf(steps, k, (s) => wayOf(s.r) === way && Math.abs(s.r) >= Math.abs(last.r));
  return { label, move: Math.exp(last.r) - 1, ratio: Math.abs(last.r) / typical, way, since: since ? sinceSaid(way > 0 ? "largest rise" : "largest fall", since) : null };
}

export function tideRead(tide, session, index) {
  const t = obj(tide), rows = ledger(t, session).filter((r) => r.net !== null), i = rows.length - 1;
  if (i < DAY_STORY.tideDays || rows[i].d !== session) return null;
  const net = rows[i].net, below = rows.slice(0, i).filter((r) => r.net < net).length / i;
  const edge = below <= DAY_STORY.tideEdge ? "low" : below >= 1 - DAY_STORY.tideEdge ? "high" : null;
  const hit = edge === "low" ? sinceOf(rows, i, (r) => r.net <= net) : edge === "high" ? sinceOf(rows, i, (r) => r.net >= net) : null;
  const same = obj(obj(t.followDay).sameSign), size = rows.slice(0, i).filter((r) => Math.abs(r.net) < Math.abs(net)).length / i;
  const against = Boolean(index) && index.ratio >= DAY_STORY.flat && net !== 0 && wayOf(net) !== index.way && size >= DAY_STORY.tideWeight &&
    finite(same.share) && same.share >= DAY_STORY.agreeMin;
  return { net, below, edge, since: hit ? sinceSaid(edge === "low" ? "lowest" : "highest", hit) : null, against, agree: finite(same.share) ? same.share : null };
}

export function stocksOf(universe, session) {
  const u = obj(universe);
  if (u.sessionDate !== session || !Array.isArray(u.t)) return null;
  const cols = obj(u.cols), units = obj(u.units);
  const at = (key, i) => {
    const col = cols[key], unit = units[key];
    if (!Array.isArray(col) || !Array.isArray(unit) || !finite(unit[1]) || unit[1] === 0) return null;
    return finite(col[i]) ? col[i] / unit[1] : null;
  };
  const names = list(u.sectors), sec = list(u.sec), late = obj(obj(u.rdBasis).unstated);
  const out = [];
  for (let i = 0; i < u.t.length; i++) {
    const t = u.t[i], cap = at("mcap", i), chg = at("chg", i);
    if (typeof t !== "string" || !TICKER.test(t) || !(cap > 0) || chg === null || chg <= -1) continue;
    const ed = at("ed", i), rd = at("rd", i);
    const row = { ed: whole(ed) ? ed : null, rd: whole(rd) ? rd : null, rdMax: whole(late[t]) ? late[t] : null, edMax: whole(ed) ? laterCandidate(u.edUnstated, u.edUnstatedThrough, t, ed) : null };
    out.push({ t, cap, chg, sig: at("sig", i), iv: at("iv30", i), ivBefore: at("iv30p", i), sector: whole(sec[i]) && typeof names[sec[i]] === "string" ? names[sec[i]] : null,
      state: earningsState(row, whole(u.hz) ? u.hz : 1, 0) });
  }
  return out;
}

export function breadthRead(stocks) {
  if (!stocks || stocks.length < DAY_STORY.stocks) return null;
  const up = stocks.filter((s) => s.chg > 0).length / stocks.length, down = stocks.filter((s) => s.chg < 0).length / stocks.length;
  return { up, down, n: stocks.length };
}

export function volRead(stocks) {
  const d = (stocks || []).filter((s) => s.iv > 0 && s.ivBefore > 0).map((s) => s.iv - s.ivBefore);
  if (d.length < DAY_STORY.stocks) return null;
  const mid = median(d), way = wayOf(mid), share = d.filter((v) => wayOf(v) === way).length / d.length;
  return way !== 0 && Math.abs(100 * mid) >= DAY_STORY.volPoints && share >= DAY_STORY.volShare ? { points: 100 * mid, way, share } : null;
}

export function sectorRead(regime, stocks, session) {
  const r = obj(regime);
  if (r.sessionDate !== session || !stocks) return null;
  const moves = new Map();
  for (const s of stocks) {
    if (s.sector === null) continue;
    const m = moves.get(s.sector) || { n: 0, cap: 0, sum: 0 };
    m.n += 1; m.cap += s.cap; m.sum += s.cap * s.chg;
    moves.set(s.sector, m);
  }
  const rows = list(obj(r.sectors).rows).filter((x) => x && x.status === "ok" && x.sameSession === true && finite(x.ncp) && finite(x.npp))
    .map((x) => ({ sector: x.sector, net: x.ncp - x.npp }));
  const total = rows.reduce((n, x) => n + Math.abs(x.net), 0), found = [];
  for (const { sector, net } of rows) {
    const m = moves.get(sector);
    if (!m || m.n < DAY_STORY.sectorStocks || Math.abs(net) < DAY_STORY.sectorShare * total) continue;
    const move = m.sum / m.cap;
    if (Math.abs(move) >= DAY_STORY.sectorMove && wayOf(net) !== 0 && wayOf(net) !== wayOf(move)) found.push({ sector, net, move, share: Math.abs(net) / total });
  }
  return found.sort((a, b) => b.share - a.share || (a.sector < b.sector ? -1 : 1))[0] || null;
}

const SET_APART = Object.freeze({ reaction: true, after: true, unstated: true });

export function moverRead(stocks) {
  const found = [];
  for (const s of stocks || []) {
    if (s.cap < DAY_STORY.moverCap || !(s.sig > 0) || s.state === null || SET_APART[s.state]) continue;
    const ratio = Math.abs(Math.log(1 + s.chg)) / s.sig;
    if (ratio >= DAY_STORY.moverRatio) found.push({ t: s.t, move: s.chg, ratio });
  }
  return found.sort((a, b) => b.ratio - a.ratio || (a.t < b.t ? -1 : 1))[0] || null;
}

export function reactRead(events, session) {
  const e = obj(events), r = obj(obj(e.earningsCalendar).reaction);
  if (e.sessionDate !== session || r.status !== "ok" || !whole(r.n) || r.n < DAY_STORY.reactions || !finite(r.medianRatio) || r.medianRatio <= 0) return null;
  return Math.abs(r.medianRatio - 1) >= DAY_STORY.reactGap ? { n: r.n, ratio: r.medianRatio } : null;
}

const RELEASES = Object.freeze([
  ["the Fed decision", "fomc", /^(?!.*minutes).*(?:rate decision|funds (?:target )?rate|FOMC (?:meeting|statement|announcement))/i],
  ["CPI inflation", "cpi", /./],
  ["the jobs report", "nfp", /./],
  ["PCE inflation", "pce", /price/i],
  ["GDP", "gdp", /./],
  ["producer prices", "ppi", /./],
  ["the Fed minutes", "fomc", /minutes/i],
  ["jobless claims", "claims", /./],
]);

export function aheadRead(events, session) {
  const e = obj(events);
  if (e.sessionDate !== session) return null;
  const days = [];
  for (let d = nextSession(session); d && days.length < DAY_STORY.aheadSessions; d = nextSession(d)) days.push(d);
  const due = list(obj(e.macro).rows).filter((m) => m && days.includes(m.day) && typeof m.event === "string" && clock(m.at) !== null);
  for (const day of days) {
    for (const [said, tag, re] of RELEASES) {
      const m = due.find((x) => x.day === day && x.tag === tag && re.test(x.event));
      if (m) return { release: said, day, at: m.at, next: day === days[0] };
    }
  }
  return null;
}

export function reportsRead(events, session) {
  const e = obj(events), cal = obj(e.earningsCalendar), first = nextSession(session);
  if (e.sessionDate !== session) return null;
  const day = list(cal.sessions).find((s) => s && s.date === first);
  const rows = [...list(obj(cal.tonight).rows), ...list(obj(day && day.premarket).rows)]
    .filter((r) => r && typeof r.t === "string" && TICKER.test(r.t));
  const names = new Map(rows.map((r) => [r.t, r]));
  const lead = [...names.values()].filter((r) => finite(r.em) && r.em > 0 && finite(r.mcap) && r.mcap >= DAY_STORY.leadCap)
    .sort((a, b) => b.mcap - a.mcap || (a.t < b.t ? -1 : 1))[0];
  return lead ? { n: names.size, t: lead.t, em: lead.em } : null;
}

export const DAY_SWITCH = "FLOWS_DAY_BRIEF";
export const dayOn = (env) => String((env && env[DAY_SWITCH]) ?? "").trim().toLowerCase() === "on";

export const DAY_SAYS = Object.freeze({
  tideNet: "Net option premium closed at {{tideNet}}.",
  tideEdge: "Net option premium closed at {{tideNet}}, {{tideSince}}.",
  tideAgainst: "Net option premium closed at {{tideNet}}, against the index; the two agree on {{agree}} of days.",
  sector: "{{sector}} carried {{sectorShare}} of the sectors' net premium, {{sectorSide}}, while its stocks {{sectorMove}}.",
  mover: "{{mover}} {{moverMove}} without an earnings report, {{moverRatio}} its usual day.",
  react: "{{reactN}} names reacted to reports and moved {{reactRatio}} what options priced at the median.",
  release: "Next is {{release}}, {{releaseWhen}}.",
  reports: "{{reportName}} reports before the next open, with {{reportMove}} priced.",
  reportsMany: "{{reportName}} leads {{reportN}} reports before the next open, with {{reportMove}} priced.",
});

export const DAY_HEADS = Object.freeze({
  tideEdge: "Option premium closed at {{tideSince}}",
  tideAgainst: "Option premium went against the index",
  sector: "{{sectorOwn}} option flow went the other way",
  mover: "{{mover}} moved without a report",
  react: "Reports moved more than options priced",
  reactLess: "Reports moved less than options priced",
  against: "The index {{indexWay}}, most stocks did not",
  record: "The {{index}} made {{indexSince}}",
  volWith: "Volatility {{volWay}} with the index",
  flat: "A quiet close",
  broad: "A broad {{indexKind}}",
});

const clamp = (v) => Math.max(0, Math.min(1, v));

export function dayStory(payloads, session) {
  if (!isDay(session)) return null;
  const p = obj(payloads), slots = {};
  const put = (k, v) => { if (typeof v === "string" && v !== "") slots[k] = v; };
  const index = indexRead(p.tide, session), stocks = stocksOf(p.universe, session), breadth = breadthRead(stocks);
  const tide = tideRead(p.tide, session, index), vol = volRead(stocks), sector = sectorRead(p.regime, stocks, session);
  const mover = moverRead(stocks), react = reactRead(p.events, session), release = aheadRead(p.events, session), reports = reportsRead(p.events, session);
  if (!index && !breadth) return null;
  const market = [], found = [], ahead = [];
  const add = (id, weight) => found.push({ id, weight: Math.round(1e6 * clamp(weight)) / 1e6 });
  const still = !index || index.ratio < DAY_STORY.flat;
  put("day", weekdaySaid(session));
  if (index) {
    put("index", index.label);
    put("indexMove", moved(index.move, "rose", "fell"));
    put("indexWay", index.move > 0 ? "rose" : "fell");
    put("indexKind", index.move > 0 ? "rise" : "fall");
    put("indexRatio", index.ratio >= DAY_STORY.notable ? times(index.ratio) : null);
    put("indexSince", index.since);
    market.push(still ? "flat" : index.since ? "record" : index.ratio >= DAY_STORY.notable ? "large" : "index");
  }
  if (breadth) {
    const way = breadth.up >= breadth.down ? 1 : -1, share = way > 0 ? breadth.up : breadth.down;
    if (share >= DAY_STORY.against) {
      put("breadthShare", pct(share, 0));
      put("breadthWay", way > 0 ? "rose" : "fell");
      put("breadthDir", way > 0 ? "up" : "down");
      market.push(!index ? "stocks" : !still && way !== index.way ? "against" : "breadth");
    }
  }
  if (vol) {
    put("volMove", formatFixed(Math.abs(vol.points), { dp: 1 }) + " points");
    put("volWay", vol.way > 0 ? "rose" : "fell");
    put("volDir", vol.way > 0 ? "up" : "down");
    market.push("vol");
  }
  if (tide) {
    put("tideNet", formatScaled(tide.net, compactDp, "$", true));
    put("tideSince", tide.since);
    put("agree", tide.agree === null ? null : pct(tide.agree, 0));
    if (tide.since) add("tideEdge", 0.7);
    else if (tide.against) add("tideAgainst", 0.4 + (tide.agree - 0.5));
  }
  if (sector) {
    put("sector", sector.sector);
    put("sectorOwn", sector.sector + (/s$/.test(sector.sector) ? "'" : "'s"));
    put("sectorShare", pct(sector.share, 0));
    put("sectorSide", sector.net > 0 ? "bullish" : "bearish");
    put("sectorMove", moved(sector.move, "rose", "fell"));
    add("sector", 0.4 + Math.min(0.3, (sector.share - DAY_STORY.sectorShare) + Math.abs(sector.move) * 4));
  }
  if (mover) {
    put("mover", mover.t);
    put("moverMove", moved(mover.move, "rose", "fell"));
    put("moverRatio", times(mover.ratio));
    add("mover", 0.45 + Math.min(0.3, (mover.ratio - DAY_STORY.moverRatio) * 0.06));
  }
  if (react) {
    put("reactN", formatFixed(react.n, { dp: 0 }));
    put("reactRatio", times(react.ratio));
    add("react", 0.34 + Math.min(0.26, Math.abs(react.ratio - 1) * 0.3));
  }
  if (release) {
    put("release", release.release);
    put("releaseWhen", weekdaySaid(new Date(Date.parse(release.at) + 3 * 3600000).toISOString().slice(0, 10)) + " at " + clock(release.at));
  }
  if (reports) {
    put("reportName", reports.t);
    put("reportN", formatFixed(reports.n, { dp: 0 }));
    put("reportMove", "\u00b1" + pct(reports.em));
  }
  const report = reports ? (reports.n > 1 ? "reportsMany" : "reports") : null;
  if (release && release.next) ahead.push("release");
  else if (report) ahead.push(report);
  else if (release) ahead.push("release");
  found.sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1));
  return { v: DAY_STORY.v, session, market, found, ahead, odd: Boolean(vol && !still && vol.way === index.way), slots };
}

const SLOT = /\{\{([A-Za-z0-9]+)\}\}/g;
const holds = (raw, slots) => [...raw.matchAll(SLOT)].every((m) => typeof slots[m[1]] === "string");

const OPENS = Object.freeze({
  flat: "The {{index}} closed {{day}} little changed",
  record: "The {{index}} {{indexMove}} on {{day}}, {{indexSince}}",
  large: "The {{index}} {{indexMove}} on {{day}}, {{indexRatio}} its usual day",
  index: "The {{index}} {{indexMove}} on {{day}}",
  stocks: "{{breadthShare}} of stocks {{breadthWay}} on {{day}}",
});

export function marketRaw(story, head = null) {
  const s = obj(story), m = list(s.market), first = m.find((id) => Object.hasOwn(OPENS, id));
  if (!first) return null;
  const open = first === "record" && head === "record" ? (typeof obj(s.slots).indexRatio === "string" ? "large" : "index") : first;
  const vol = m.includes("vol");
  if (m.includes("against")) return OPENS[open] + ", though {{breadthShare}} of stocks {{breadthWay}}" + (vol ? " and median implied volatility {{volWay}} {{volMove}}" : "") + ".";
  const parts = [m.includes("breadth") ? "{{breadthShare}} of stocks {{breadthDir}}" : null, vol ? "median implied volatility {{volDir}} {{volMove}}" : null].filter(Boolean);
  return OPENS[open] + (parts.length ? ", with " + parts.join(" and ") : "") + ".";
}

export function dayHead(story) {
  const s = obj(story), slots = obj(s.slots), m = list(s.market), top = list(s.found)[0] || null;
  const led = !top ? null : top.id === "react" && parseFloat(slots.reactRatio) < 1 ? "reactLess" : top.id;
  const order = [top && top.weight >= DAY_STORY.headline ? led : null, m.includes("against") ? "against" : null, m.includes("record") ? "record" : null,
    s.odd === true ? "volWith" : null, led, m.includes("flat") ? "flat" : null,
    !m.includes("flat") && m.includes("breadth") && parseFloat(slots.breadthShare) >= 100 * DAY_STORY.broad ? "broad" : null];
  const id = order.find((k) => k && Object.hasOwn(DAY_HEADS, k) && holds(DAY_HEADS[k], slots));
  return id ? { id, raw: DAY_HEADS[id] + "." } : null;
}

export function dayPoints(story) {
  const s = obj(story), slots = obj(s.slots), out = [], head = dayHead(s);
  if (head) out.push({ id: "head", raw: head.raw });
  const raw = marketRaw(s, head && head.id);
  if (raw && holds(raw, slots)) out.push({ id: "market", raw });
  const said = (id) => Object.hasOwn(DAY_SAYS, id) && holds(DAY_SAYS[id], slots);
  list(s.found).filter((f) => f && said(f.id)).slice(0, 2).forEach((f, i) => {
    const id = f.id === "tideEdge" && head && head.id === "tideEdge" ? "tideNet" : f.id;
    if (i === 0 || f.weight >= DAY_STORY.second) out.push({ id, raw: DAY_SAYS[id] });
  });
  const next = list(s.ahead).find(said);
  if (next) out.push({ id: next, raw: DAY_SAYS[next] });
  return out;
}

export const fillDay = (raw, slots) => raw.replace(SLOT, (_, k) => slots[k]).replace(/(^|[.!?] )([a-z])/g, (_, a, b) => a + b.toUpperCase());

export function dayText(story) {
  const points = dayPoints(story);
  return points.some((p) => p.id !== "head") ? fillDay(points.map((p) => p.raw).join(" "), obj(story).slots) : null;
}

export function dayBrief(payloads, session) {
  const story = dayStory(payloads, session), text = story ? dayText(story) : null;
  return text ? { ...story, text } : null;
}

export function storedDay(story) {
  const s = obj(story);
  if (s.v !== DAY_STORY.v || !isDay(s.session) || typeof s.text !== "string") return null;
  const text = s.text.trim();
  return text.length >= DAY_STORY.textMin && text.length <= DAY_STORY.textMax && !/[{}<>]/.test(text) ? { session: s.session, text } : null;
}
