import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as PAGES from "../../shared/flows-pages.js";
import { buildField } from "../../shared/flows-field-layout.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".webp": "image/webp" };

export const NIGHT = "2026-12-18", DAY = "2026-12-21", NOW = Date.parse("2026-12-21T20:18:00Z"), OPEN = Date.parse("2026-12-21T14:30:00Z");
export const SECTOR_NAMES = Object.freeze([
  "Technology", "Consumer Cyclical", "Communication Services", "Industrials", "Healthcare", "Financial Services", "Consumer Defensive", "Energy", "Basic Materials", "Real Estate", "Utilities",
]);
const SHARE = [0.21, 0.13, 0.06, 0.13, 0.13, 0.1, 0.05, 0.06, 0.06, 0.04, 0.03];
const LETTER = "ABCDEFGHIJK", STRAY = 0.18, SPREAD = 0.28;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gauss = (R) => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function fieldWorld({ n = 850, seed = 20261221, live = true } = {}) {
  const R = rng(seed), names = [];
  SHARE.forEach((share, s) => {
    const count = s === SHARE.length - 1 ? n - 3 - names.length : Math.round((n - 3) * share);
    for (let k = 0; k < count; k++) names.push({ t: "SY" + LETTER[s] + (101 + k), sec: s });
  });
  for (let k = 0; k < 3; k++) names.push({ t: "SYZ" + (101 + k), sec: null });
  names.forEach((e) => { e.cap = Math.exp(Math.log(2.4e10) + 1.45 * gauss(R)); e.sig = clamp(Math.exp(Math.log(0.016) + 0.42 * gauss(R)), 0.004, 0.09); });
  names.slice().sort((a, b) => b.cap - a.cap).slice(0, 7).forEach((e, k) => { e.cap = 4.6e12 / (1 + k * 0.42); });
  const groups = [], bySector = SECTOR_NAMES.map((_, s) => names.filter((e) => e.sec === s));
  bySector.forEach((own, s) => {
    let at = 0;
    while (at < own.length * 0.62) {
      const size = Math.min(own.length - at, 3 + Math.floor(R() ** 2.2 * 34));
      if (size < 3) break;
      groups.push({ s, base: 0.46 + 0.4 * R(), m: own.slice(at, at + size) });
      at += size;
    }
  });
  groups.forEach((g, k) => { for (const e of g.m) e.g = k; });
  names.forEach((e) => { if (e.sec !== null && R() < STRAY) e.sec = Math.floor(R() * SECTOR_NAMES.length); });
  const at = new Map(names.map((e, i) => [e.t, i])), corr = new Map(), key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a);
  const pair = (a, b, r) => { if (a !== b) corr.set(key(a, b), Math.round(clamp(r, 0.3, 0.98) * 100)); };
  for (const g of groups) for (let i = 0; i < g.m.length; i++) for (let j = i + 1; j < g.m.length; j++) pair(at.get(g.m[i].t), at.get(g.m[j].t), g.base + SPREAD * gauss(R));
  bySector.forEach((own) => { for (let k = 0; k < own.length * 1.5; k++) { const a = own[Math.floor(R() * own.length)], b = own[Math.floor(R() * own.length)]; if (a.g !== undefined && a.g === b.g) continue; pair(at.get(a.t), at.get(b.t), 0.3 + 0.16 * R()); } });
  for (let k = 0; k < 40; k++) { const a = groups[Math.floor(R() * groups.length)], b = groups[Math.floor(R() * groups.length)]; if (a.s === b.s) continue; for (const x of a.m) for (const y of b.m) if (R() < 0.12) pair(at.get(x.t), at.get(y.t), 0.34 + 0.4 * R()); }
  const order = names.slice().sort((a, b) => b.cap - a.cap || (a.t < b.t ? -1 : 1)), gone = new Set(order.slice(40).filter((e, i) => i % 61 === 5).map((e) => e.t)), alone = new Set(names.filter((e, i) => i % 57 === 11).map((e) => e.t));
  const rel = names.filter((e) => !gone.has(e.t)).sort((a, b) => (a.t < b.t ? -1 : 1)), ri = new Map(rel.map((e, i) => [e.t, i])), own = rel.map(() => []);
  for (const [k, r] of corr) {
    const a = names[Math.floor(k / 4096)], b = names[k % 4096];
    if (gone.has(a.t) || gone.has(b.t) || alone.has(a.t) || alone.has(b.t)) continue;
    own[ri.get(a.t)].push([ri.get(b.t), r]);
    own[ri.get(b.t)].push([ri.get(a.t), r]);
  }
  const relSectors = SECTOR_NAMES.slice().sort(), kept = groups.map((g) => ({ ...g, m: g.m.filter((e) => ri.has(e.t) && !alone.has(e.t)) })).filter((g) => g.m.length >= 3).sort((a, b) => b.m.length - a.m.length);
  const relations = {
    v: 1, generatedAt: NIGHT + "T22:32:24.372Z", sessionDate: NIGHT, status: "ok", reason: null, basis: { market: "SPY", window: 126, names: rel.length }, fixture: true,
    t: rel.map((e) => e.t), sectors: relSectors, sec: rel.map((e) => (e.sec === null ? -1 : relSectors.indexOf(SECTOR_NAMES[e.sec]))), bm: rel.map(() => Math.round(100 * clamp(1 + 0.45 * gauss(R), 0.1, 3))), r2: rel.map(() => Math.round(100 * R() * 0.6)),
    n: rel.map(() => 126), g: rel.map((e) => kept.findIndex((g) => g.m.includes(e))), p: own.map((l) => l.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 5).flat()), a: against(R, rel, kept, ri, own),
    groups: kept.map((g) => ({ m: g.m.map((e) => ri.get(e.t)), r: Math.round(g.base * 100), sec: relSectors.indexOf(SECTOR_NAMES[g.s]) })), pairs: [], cross: [],
  };
  const units = {
    px: ["usd", 100], chg: ["fraction", 10000], mcap: ["usd", 1e-8], iv30: ["vol", 1000], ivp: ["pct100", 1], vrp: ["vol", 1000], gexAdv: ["fraction", 10000], sig: ["fraction", 100000], ed: ["sessions", 1], rd: ["sessions", 1], tilt: ["fraction", 100],
  };
  order.forEach((e) => { e.px = Math.exp(Math.log(90) + 0.9 * gauss(R)); e.fri = Math.exp(e.sig * (0.15 + 1.05 * gauss(R))) - 1; });
  const cell = (f, s) => (v) => (v === null ? null : Math.round(v * s)), col = (f, k) => order.map((e, i) => cell(null, units[k][1])(f(e, i)));
  const universe = {
    v: 1, generatedAt: NIGHT + "T22:32:24.372Z", sessionDate: NIGHT, status: "ok", n: order.length, fixture: true, t: order.map((e) => e.t), sectors: SECTOR_NAMES.slice(), sec: order.map((e) => (e.sec === null ? null : e.sec)), units,
    cols: {
      px: col((e) => e.px, "px"), chg: col((e) => e.fri, "chg"), mcap: col((e) => (e.sec === null && e.t === "SYZ102" ? null : e.cap), "mcap"), iv30: col(() => clamp(0.18 + 0.3 * R(), 0.1, 2), "iv30"), ivp: col(() => 100 * R() ** 2.1, "ivp"),
      vrp: col(() => -0.03 + 0.14 * gauss(R), "vrp"), gexAdv: col(() => 0.008 + 0.022 * gauss(R), "gexAdv"), sig: col((e, i) => (i % 97 === 13 ? null : e.sig), "sig"), ed: col((e, i) => (i % 41 === 7 ? null : 1 + Math.floor(62 * R())), "ed"),
      rd: col((e, i) => (i % 29 === 3 ? null : Math.floor(48 * R())), "rd"), tilt: col(() => clamp(0.02 + 0.2 * gauss(R), -1, 1), "tilt"),
    },
    hz: 21, through: "2027-01-21", ahead: ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-28"], edUnstated: {}, edUnstatedThrough: 2,
  };
  const listed = names.slice().sort((a, b) => (a.t < b.t ? -1 : 1)), nameList = { v: 1, status: "ok", generatedAt: "2026-12-20T15:27:07.540Z", sessionDate: NIGHT, n: listed.length, t: listed.map((e) => e.t), nm: listed.map((e) => "Sample " + (e.sec === null ? "Holding" : SECTOR_NAMES[e.sec].split(" ")[0]) + " " + e.t.slice(2)), lg: listed.map((e, i) => (i % 9 === 4 ? 0 : 1000 + i)), d: listed.map(() => 20801), fr: listed.map((e, i) => (i % 2 ? 1 : 0)) };
  if (!live) return { relations, universe, names: nameList, strips: null, series: null, alerts: null, night: flagged(R, order, NIGHT, Date.parse(NIGHT + "T14:30:00Z"), 300), roster: [] };

  const roster = order.filter((e, i) => !gone.has(e.t) && i % 9 !== 4).slice(0, 117), fields = ["px", "prev", "chg", "ncp", "npp", "net", "bull", "bear", "lean", "cv", "pv", "cvAsk", "pvAsk", "iv30", "ivRank", "im", "gOi", "gVol", "gDir", "pcr", "rvol", "vol", "cp", "pp", "cvBid", "pvBid", "iv30p", "qa"];
  const rows = {}, reads = Array.from({ length: 24 }, (_, k) => new Date(OPEN + (11 + 14.6 * k) * 60000).toISOString().slice(0, 19) + "Z"), base = {}, px = {}, net = {};
  const put = (t, prev, sig, prem) => {
    const steps = [], start = prev * Math.exp(sig * 0.3 * gauss(R));
    let p = start;
    for (let k = 0; k < reads.length; k++) { if (k) p *= Math.exp(sig * 0.21 * gauss(R)); steps.push(p); }
    base[t] = Number(start.toFixed(2));
    px[t] = steps.map((v, k) => (k ? Math.round((v - base[t]) * 100) : 0));
    const last = Number((base[t] + px[t][reads.length - 1] / 100).toFixed(2)), lean = clamp(0.16 * gauss(R), -0.9, 0.9), total = Math.round(prem), now = Math.round(total * lean);
    net[t] = reads.map((_, k) => Math.round(now * ((k + 1) / reads.length) ** (0.6 + R()) / 1000));
    const row = Object.fromEntries(fields.map((f) => [f, null]));
    Object.assign(row, { px: last, prev: Number(prev.toFixed(2)), chg: Number((last / Number(prev.toFixed(2)) - 1).toFixed(6)), net: now, cp: Math.round(total * 0.58), pp: total - Math.round(total * 0.58), iv30: 0.3, qa: 1 });
    rows[t] = fields.map((f) => row[f]);
  };
  for (const [t, prev, sig, prem] of [["SPY", 727.39, 0.006, 2e9], ["QQQ", 677.9, 0.009, 1.9e9], ["IWM", 266.81, 0.01, 4e8]]) put(t, prev, sig, prem);
  roster.forEach((e) => put(e.t, Number(e.px.toFixed(2)), e.sig, 7e6 * Math.exp(1.25 * gauss(R)) * (e.cap / 1e11) ** 0.35));
  const fresh = (readAt) => ({ v: 1, readAt, vendorAt: readAt.slice(0, 19) + "Z", source: "worker", cadenceS: 900, session: DAY, writer: "worker@tier2" });
  const strips = { v: 1, key: "live:strips", session: DAY, fields, fresh: fresh(reads[23]), status: "ok", reason: null, rows, missing: [], fixture: true };
  const series = { v: 1, key: "live:strips:series", session: DAY, fresh: fresh(reads[23]), scale: { px: 0.01, net: 1000, gex: 10000, iv: 0.0001 }, t: reads, base, cols: { px, net, gex: {}, iv: {} }, fixture: true };
  return { relations, universe, names: nameList, strips, series, alerts: { ...flagged(R, order, DAY, OPEN, 345), key: "live:alerts", session: DAY, fresh: fresh("2026-12-21T20:16:26.640Z"), readAt: "2026-12-21T20:16:26.640Z" }, night: flagged(R, order, NIGHT, Date.parse(NIGHT + "T14:30:00Z"), 300), roster: roster.map((e) => e.t) };
}

function against(R, rel, kept, ri, kin) {
  const own = rel.map(() => []), put = (i, j, r) => { if (i !== j && !kin[i].some((e) => e[0] === j) && !kin[j].some((e) => e[0] === i) && own[i].length < 3 && own[j].length < 3 && !own[i].some((e) => e[0] === j)) { own[i].push([j, r]); own[j].push([i, r]); } };
  for (let k = 0; k < kept.length; k++) { const a = kept[k], b = kept[(k + 1 + Math.floor(R() * (kept.length - 1))) % kept.length]; for (const x of a.m) put(ri.get(x.t), ri.get(b.m[Math.floor(R() * b.m.length)].t), -Math.round(30 + 25 * R())); }
  return own.map((l) => l.sort((a, b) => a[1] - b[1] || a[0] - b[0]).flat());
}

function flagged(R, order, day, open, span) {
  const rows = [], hub = ["SPX", "SPXW", "SPY", "QQQ", "IWM"];
  for (let k = 0; k < 180; k++) {
    const t = R() < 0.4 ? hub[Math.floor(R() * hub.length)] : k % 30 === 9 ? "SYQ90" + (k / 30 | 0) : order[Math.floor(R() ** 2 * Math.min(160, order.length))].t, prem = Math.round(1.26e6 * Math.exp(Math.abs(0.85 * gauss(R)))), ask = R(), cp = R() < 0.6 ? "C" : "P", at = new Date(open + Math.floor(R() * span * 60000)).toISOString();
    const sided = R() < 0.9 ? 1 : 0.3, row = { t, cp, k: 100 + Math.floor(R() * 60) * 5, exp: "2027-01-15", prem, askPrem: Math.round(prem * sided * (ask < 0.42 ? 0.04 : ask > 0.58 ? 0.97 : 0.5)), spanStart: at, spanEnd: at, size: 1000, sweep: R() < 0.1 };
    row.bidPrem = Math.round(prem * sided) - row.askPrem;
    row.oc = t + "270115" + cp + String(row.k * 1000).padStart(8, "0");
    if (k % 37 === 6) { row.askPrem = null; row.bidPrem = null; }
    rows.push(row);
  }
  return { v: 2, generatedAt: day + "T21:00:00.000Z", sessionDate: day, readAt: day + "T21:00:00.000Z", status: "ok", rows, seen: 640, cap: 180, fixture: true };
}

export function landed(world) {
  const at = new Map(world.universe.t.map((t, i) => [t, i])), { fields, rows } = world.strips, cols = structuredClone(world.universe.cols), k = (f) => fields.indexOf(f);
  for (const t of world.roster) { const j = at.get(t), row = rows[t]; cols.px[j] = Math.round(row[k("px")] * 100); cols.chg[j] = Math.round(row[k("chg")] * 10000); cols.tilt[j] = Math.round(row[k("net")] / (row[k("cp")] + row[k("pp")]) * 100); }
  return { ...world, universe: { ...world.universe, sessionDate: DAY, ahead: world.universe.ahead.slice(1), cols }, relations: { ...world.relations, sessionDate: DAY }, night: { ...world.alerts, session: undefined, fresh: undefined, sessionDate: DAY, readAt: DAY + "T22:30:00.000Z" } };
}

export function afterBell(record, count = 9) {
  const day = record.sessionDate, next = new Date(Date.parse(day + "T21:00:00Z"));
  return { ...record, rows: record.rows.map((r, i) => { if (i % 20 !== 3 || i / 20 >= count) return r; const at = new Date(next.getTime() + (4 + i / 14) * 60000).toISOString(); return { ...r, spanStart: at, spanEnd: at }; }) };
}

export const entry = (payload, at = NOW - 90000, state = "live") => ({ status: "ok", updatedAt: at, payload, fresh: { v: 1, state, klass: "tape", readAt: new Date(at).toISOString(), liveUntil: new Date(NOW + 600000).toISOString(), staleAt: new Date(NOW + 1800000).toISOString(), session: DAY, source: "worker", cadenceS: 900 } });

export function fieldRoutes(world, over = {}) {
  const live = { strips: world.strips, "strips:series": world.series, alerts: world.alerts };
  return {
    "/api/flows/field": () => buildField({ relations: world.relations, universe: world.universe }),
    "/api/flows/universe": () => { const { edUnstated, edUnstatedThrough, ...rest } = world.universe; return { ...rest, edUnstated, edUnstatedThrough }; },
    "/api/flows/names": () => world.names,
    "/api/flows/lk": (url) => ({ serverNow: NOW, phase: { phase: "rth", endsAt: "2026-12-21T21:00:00Z" }, keys: Object.fromEntries((url.searchParams.get("k") || "").split(",").map((k) => [k, live[k] ? entry(live[k]) : { status: "pending", updatedAt: 0, payload: null, fresh: { state: "pending" } }])) }),
    "/api/flows/flowalerts": () => world.night,
    "/api/flows/now": () => ({ serverNow: NOW, phase: { phase: "rth", endsAt: "2026-12-21T21:00:00Z" }, keys: {} }),
    ...over,
  };
}

const CLOCK = `(() => { const Real = Date, base = ${NOW}, origin = Real.now(); const now = () => base + (globalThis.__still ? 0 : Real.now() - origin); class D extends Real { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } } globalThis.Date = D; })();`;

export async function openField(browser, { world, over = {}, width = 1440, height = 900, hash = "", paint = "2d", motion = true, touch = false, dpr = 1, dress = (html) => html, serve = null, forced = "none", wait = true, asset = true, rail = null, init = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, reducedMotion: motion ? "no-preference" : "reduce", forcedColors: forced }), page = await context.newPage(), errors = [], asked = [];
  await page.addInitScript(CLOCK);
  if (init) await page.addInitScript(init);
  await page.routeWebSocket(/\/api\/rt\/ws/, rail || ((ws) => ws.close({ code: 4011, reason: "off" })));
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  const routes = fieldRoutes(world, over), plain = PAGES.FLOWS_PAGES.fieldPage({ username: "test" }), shell = (text) => PAGES.railShell(PAGES.designShell(asset ? PAGES.assetShell(text, true) : text, true), ""), html = dress(shell(plain).replace('id="fldPlane"', 'id="fldPlane" data-paint="' + paint + '"'));
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://example.test") return route.abort();
    if (url.pathname === "/flows/field/") return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
    if (url.pathname.startsWith("/assets/")) {
      const file = path.join(ROOT, url.pathname), own = serve && serve(url.pathname);
      if (own) return route.fulfill({ contentType: MIME[path.extname(file)] || "application/octet-stream", body: own });
      return fs.existsSync(file) ? route.fulfill({ contentType: MIME[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) }) : route.fulfill({ status: 404, body: "" });
    }
    asked.push(url.pathname + url.search);
    if (url.pathname === "/flows/logo") return route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#456"/></svg>' });
    const own = routes[url.pathname];
    if (!own) return route.fulfill({ status: 404, contentType: "application/json", body: '{"error":{"code":"rt_off"}}' });
    const body = await own(url, route);
    if (body === undefined) return undefined;
    if (typeof body === "number") return route.fulfill({ status: body, contentType: "application/json", body: '{"error":{"code":"store_unreadable"}}' });
    return route.fulfill({ contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto("https://example.test/flows/field/" + hash, { waitUntil: "load" });
  if (wait) await page.waitForFunction(() => document.getElementById("fld").dataset.state === "ok" && window.FlowsUI.field && window.FlowsUI.field.view(), null, { timeout: 30000 });
  if (wait) await page.waitForTimeout(400);
  if (wait) await page.waitForFunction(() => window.FlowsUI.field.state().moving === 0, null, { timeout: 15000 }).catch(() => {});
  return { page, context, errors, asked };
}
