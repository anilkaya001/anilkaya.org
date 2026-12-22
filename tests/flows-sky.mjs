import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { loadMutated } from "./truth/mutants.mjs";
import * as LEAF from "../shared/flows-sky.js";
import { skyShell } from "../shared/flows-sky-shell.js";
import { flowsSkyRows, SKY_ROW_CEILING } from "../server/routes/flows-sky.js";
import { designShell, FLOWS_PAGES } from "../shared/flows-pages.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLIENT = fs.readFileSync(path.join(ROOT, "assets/js/flows-sky.js"), "utf8");
let checks = 0;
const NOW = Date.parse("2026-12-21T20:15:00Z");

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dayBefore = (d, n) => new Date(Date.parse(d + "T00:00:00Z") - n * 86400000).toISOString().slice(0, 10);

function world(o = {}) {
  const r = rng(o.seed || 1), last = o.last || "2026-12-18", n = o.n === undefined ? 200 : o.n;
  const days = Array.from({ length: n }, (_, i) => [dayBefore(last, n - 1 - i), Math.round((r() - 0.48) * 9e8)]);
  if (o.nets) o.nets.forEach((v, i) => { days[i][1] = v; });
  const rows = {
    "tide-daily": { status: "ok", sessionDate: last, generatedAt: last + "T22:30:00Z", cols: o.cols || ["d", "net"], days: o.cols ? days.map((d) => o.cols.map((c) => (c === "d" ? d[0] : c === "net" ? d[1] : 7))) : days },
    market: { sessionDate: o.market || last, breadth: { bull: 440, bear: 357, flat: 3 }, vol: { ivRankMedian: 0.2852, ivRankQuoted: 797 } },
  };
  if (o.live) {
    const L = o.live;
    rows["live:market"] = { session: L.session || "2026-12-21", tide: { status: L.status || "ok", t: ["2026-12-21T14:30:00Z", "2026-12-21T20:15:00Z", "2026-12-21T20:20:00Z"], net: [L.first || 5e6, L.net, null] } };
    rows["live:strips"] = { session: L.strips || L.session || "2026-12-21", fields: L.fields || ["px", "net", "ivRank"], rows: Object.fromEntries(L.names.map(([net, rank], i) => ["SYN" + String(100 + i), (L.fields || ["px", "net", "ivRank"]).map((f) => (f === "net" ? net : f === "ivRank" ? rank : 10))])) };
  }
  return rows;
}
const names = (up, down, none = 0, rank = (i) => i % 100) => Array.from({ length: up + down + none }, (_, i) => [i < up ? 1e5 + i : i < up + down ? -1e5 - i : 0, rank(i)]);

function reference(rows) {
  const T = rows["tide-daily"], d = T.cols.indexOf("d"), net = T.cols.indexOf("net");
  const year = T.days.map((x) => ({ d: x[d], v: x[net] }));
  const live = rows["live:market"], now = live && live.tide.status === "ok" && live.session > T.sessionDate;
  const value = now ? live.tide.net.filter((v) => v !== null).pop() : year[year.length - 1].v;
  const list = now ? year.filter((x) => x.d !== live.session) : year;
  const sorted = list.map((x) => x.v).sort((a, b) => a - b);
  const lo = sorted.findIndex((v) => v >= value), first = lo < 0 ? sorted.length : lo, hi = sorted.findIndex((v) => v > value), after = hi < 0 ? sorted.length : hi;
  const rank = (first + after) / 2 / sorted.length;
  let up = 0, down = 0, iv = null, of = 0;
  if (now) {
    const S = rows["live:strips"], a = S.fields.indexOf("net"), b = S.fields.indexOf("ivRank"), list2 = S.session === live.session ? Object.values(S.rows) : [];
    up = list2.filter((x) => a >= 0 && x[a] > 0).length; down = list2.filter((x) => a >= 0 && x[a] < 0).length;
    const q = list2.map((x) => (b < 0 ? null : x[b])).filter((v) => typeof v === "number" && v >= 0 && v <= 100).sort((x, y) => x - y);
    of = q.length;
    iv = of ? (q[Math.floor((of - 1) / 2)] + q[Math.ceil((of - 1) / 2)]) / 2 : null;
  } else if (rows.market && rows.market.sessionDate === T.sessionDate) {
    up = rows.market.breadth.bull; down = rows.market.breadth.bear; iv = rows.market.vol.ivRankMedian * 100; of = rows.market.vol.ivRankQuoted;
  }
  const lean = 2 * rank - 1, with_ = value > 0 ? up : down;
  return { net: value, rank, tau: (value > 0 && lean > 0) || (value < 0 && lean < 0) ? lean : 0, share: value !== 0 && up + down >= 30 ? with_ / (up + down) : null, calm: of >= 30 ? iv : null, session: now ? live.session : T.sessionDate, of: list.length };
}

function judgeLeaf(M) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); }, near = (a, b, e = 6e-5) => (a === null || b === null ? a === b : Math.abs(a - b) <= e);
  const same = (rows, tag) => {
    const got = M.skyOf(rows), want = reference(rows);
    if (got.status !== "ok") { t(false, tag + ": a reading exists"); return got; }
    t(got.session === want.session && got.tide.net === want.net && got.tide.of === want.of, tag + ": one session's tide, and the days it is ranked among");
    t(near(got.tide.rank, want.rank) && near(got.tide.tau, want.tau, 1.2e-4), tag + ": the rank among the stored days, ties at their middle");
    t(near(got.reach ? got.reach.share : null, want.share), tag + ": the share of names on the tide's side");
    t(near(got.calm ? got.calm.rank : null, want.calm, 0.051), tag + ": the middle IV rank");
    return got;
  };
  const r = rng(77);
  for (let k = 0; k < 120; k++) {
    const live = k % 3 ? { net: Math.round((r() - 0.5) * 1.2e9), names: names(Math.floor(60 * r()), Math.floor(60 * r()), Math.floor(9 * r()), () => (r() < 0.1 ? null : Math.round(1000 * r()) / 10)) } : null;
    same(world({ seed: 100 + k, live, n: 60 + Math.floor(200 * r()), market: k % 7 === 0 ? "2026-12-17" : undefined, cols: k % 5 === 0 ? ["netCall", "net", "close", "d"] : undefined }), "a random world");
  }
  const L = same(world({ live: { net: -2.5e8, names: names(60, 66) } }), "a live session");
  t(L.basis === "live" && L.asOf === "2026-12-21T20:15:00Z", "a live reading carries the time of the reading it used");
  const N = same(world({}), "a finished session");
  t(N.basis === "nightly" && N.reach.of === 797 && N.calm.rank === 28.5, "with no live row the stored session stands, the whole universe behind it");
  t(same(world({ live: { net: 9e7, names: names(80, 20), session: "2026-12-17", strips: "2026-12-17" } }), "a live row older than the ledger").basis === "nightly", "an older live row never replaces a newer stored session");
  const T = M.skyOf(world({ live: { net: -2.5e8, names: names(60, 66), strips: "2026-12-18" } }));
  t(T.basis === "live" && T.reach === null && T.calm === null && T.reachWhy === "no-names" && T.calmWhy === "no-iv" && !/mixed|narrow|broad|calm|rough|unsettled/.test(T.said), "two sessions are never mixed: a part of another session goes dark and is not said");
  const few = M.skyOf(world({ live: { net: -2.5e8, names: names(14, 15) } })), enough = M.skyOf(world({ live: { net: -2.5e8, names: names(14, 16) } }));
  t(few.reach === null && enough.reach && enough.reach.k === 16 && enough.reach.of === 30, "thirty names are the least that are counted");
  t(M.skyOf(world({ n: 59 })).why === "no-year" && M.skyOf(world({ n: 60 })).status === "ok", "sixty stored sessions are the least that make a year");
  const up = Array.from({ length: 200 }, (_, i) => (i + 1) * 1e7);
  const weak = M.skyOf(world({ nets: up, live: { net: 1e7 + 1, names: names(70, 30) } }));
  t(weak.tide.rank < 0.02 && weak.tide.tau === 0 && weak.tide.word === "Level tide" && weak.reach.share === 0.7, "a tide on the bullish side is never called bearish because it ranks low");
  const zero = M.skyOf(world({ live: { net: 0, names: names(70, 30) } }));
  t(zero.tide.tau === 0 && zero.reach === null && zero.reachWhy === "no-side", "a tide of nothing has no side to lean with");
  t([[-0.8, "Heavy bearish tide"], [-0.79, "Bearish tide"], [-0.25, "Bearish tide"], [-0.24, "Level tide"], [0.24, "Level tide"], [0.25, "Bullish tide"], [0.8, "Heavy bullish tide"]].every(([v, w]) => M.tideWord(v) === w), "the tide's words change at a quarter and at four fifths, either side");
  t([[0.449, "narrow"], [0.45, "mixed"], [0.6, "mixed"], [0.601, "broad"]].every(([v, w]) => M.reachWord(v) === w), "the reach's words change under 45% and over 60%");
  t([[32.9, "calm"], [33, "unsettled"], [60, "unsettled"], [60.1, "rough"]].every(([v, w]) => M.calmWord(v) === w), "the ripple's words change under 33 and over 60");
  for (const junk of [null, {}, { "tide-daily": null }, { "tide-daily": { status: "pending" } }, { "tide-daily": { status: "ok", cols: ["d"], days: [] } }, { "tide-daily": { status: "ok", cols: ["d", "net"], days: [[1, 2], null, ["x", 4]] } }]) t(M.skyOf(junk).status === "unavailable" && M.lightOf(M.skyOf(junk)) === null && M.skyCookie(M.skyOf(junk)) === "", "no ledger is no reading, never a colour");
  const half = world({}); half.market.breadth = { bear: 357 };
  t(M.skyOf(half).reach === null, "one half of a count is not a share");
  const cookie = M.skyCookie(L), back = M.skyLight("a=1; fx_sky=" + cookie + "; b=2", NOW);
  t(back && back.session === "2026-12-21" && back.tau === Math.round(L.tide.tau * 100) && back.reach === Math.round(L.reach.share * 100) && back.calm === Math.round(L.calm.rank), "the cookie carries the three numbers and their day, whole");
  const part = M.skyLight("fx_sky=" + M.skyCookie(T), NOW);
  t(part && part.reach === null && part.calm === null && /--sky-x:0%/.test(M.skyStyle(part)) && /--sky-w:0$/.test(M.skyStyle(part)), "a dark part stays dark across the cookie");
  const at = (d) => Date.parse(d + "T12:00:00Z");
  t(M.skyLight("fx_sky=-58.52.28.20261218", at("2026-12-22")) !== null && M.skyLight("fx_sky=-58.52.28.20261218", at("2026-12-23")) === null, "a reading is kept four days and no longer");
  t(M.skyLight("fx_sky=-58.52.28.20261222", at("2026-12-21")) === null && M.skyLight("fx_sky=-58.52.28.20260230", at("2026-03-03")) === null, "a reading from tomorrow, or from a day no calendar has, is refused");
  for (const c of ["", "fx_sky=", "fx_sky=-58.52.28", "fx_sky=-158.52.28.20261221", "fx_sky=-58.101.28.20261221", "fx_sky=-58.52.128.20261221", "fx_sky=-58.52.28.20261341", "fx_sky=1.2.3.20260230", 'fx_sky="><i>.2.3.20261221', "xfx_sky=-58.52.28.20261221", "fx_sky=-58.52.28.202612211"]) t(M.skyLight(c, NOW) === null && M.skyStyle(M.skyLight(c, NOW)) === "", "a cookie that is not a reading draws no colour");
  t(M.skyStyle({ tau: -58, reach: 52, calm: 28 }) === "--sky-down:100%;--sky-up:0%;--sky-x:52%;--sky-t:-0.58;--sky-k:0.77;--sky-w:0.28", "the light of a bearish day, as the page's first paint has it");
  t(M.skyStyle({ tau: 100, reach: 80, calm: 90 }) === "--sky-down:0%;--sky-up:100%;--sky-x:80%;--sky-t:1;--sky-k:1;--sky-w:0.9" && /--sky-down:0%;--sky-up:0%/.test(M.skyStyle({ tau: 12, reach: 50, calm: 20 })), "colour begins past an eighth of the way and is full before a half");
  t(M.skySaid(null) === "" && M.skySaid({ tau: -58, reach: 52, calm: 28 }) === "Bearish tide, mixed, calm" && M.skySaid({ tau: 0, reach: null, calm: null }) === "Level tide" && M.skySaid({ tau: 80, reach: 61, calm: 61 }) === "Heavy bullish tide, broad, rough", "the first paint's words come from the same table");
  return bad;
}

const loadClient = (patch = []) => {
  let text = CLIENT;
  for (const [a, b] of patch) { assert.equal(text.split(a).length, 2, "anchor once: " + a.slice(0, 80)); text = text.replace(a, b); }
  const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(text, ctx);
  return ctx.__FlowsSkyTest;
};
const INK = { white: [223, 230, 245], up: [61, 220, 154], down: [255, 111, 102] }, HOT = { white: [255, 255, 255], up: [169, 242, 210], down: [255, 192, 186] };
const channel = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
const contrast = (bg) => { const label = [224, 230, 243].map((v, i) => 0.54 * v + 0.46 * bg[i]), a = lum(label), b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };

function judgeClient(P) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); };
  for (let v = -100; v <= 100; v += 4) t(Math.abs(P.hueOf(v / 100) * 100 - LEAF.hueOf(v)) <= 0.51 && Math.abs(P.powerOf(v / 100) - LEAF.powerOf(v)) <= 0.0051, "the page's copy of the light equals the leaf's");
  t(P.K.LOW === LEAF.SKY.CALM && P.K.HIGH === LEAF.SKY.ROUGH, "the marks on the ripple's rule are the thresholds of its words");
  t(P.mix(INK.white, INK.down, 0).every((v, i) => Math.abs(v - INK.white[i]) < 0.6) && P.mix(INK.white, INK.down, 1).every((v, i) => Math.abs(v - INK.down[i]) < 0.6), "a colour mixed at its ends is that colour");
  const lit = (tau, reach, calm) => { const side = tau < 0 ? "down" : "up", k = P.hueOf(tau); return { ink: P.mix(INK.white, INK[side], k), hot: P.mix(HOT.white, HOT[side], k), reach, calm, power: P.powerOf(tau) }; };
  const run = (light, wide, tall, clock) => { const W = wide / 2, H = Math.round(tall / 2), d = new Uint8ClampedArray(W * H * 4); P.paint(d, W, H, tall, wide, light, clock); return { d, W, H, a: (x, y) => d[(y * W + x) * 4 + 3] }; };
  for (const [wide, tall] of [[1440, 62], [1440, 98], [390, 58]]) for (const tau of [-1, 1, 0]) for (const clock of [0, 41.3, 977]) {
    const s = run(lit(tau, 1, 1), wide, tall, clock);
    let worst = 99, foot = 0;
    for (let y = 0; y < s.H; y++) for (let x = 0; x < s.W; x++) {
      const i = (y * s.W + x) * 4, a = s.d[i + 3] / 255, py = (y + 0.5) * tall / s.H;
      if (py >= 17) worst = Math.min(worst, contrast([7, 8, 11].map((g, c) => s.d[i + c] * a + g * (1 - a))));
      if (py > tall - 2) foot = Math.max(foot, s.d[i + 3]);
    }
    t(worst >= 4.5, "the quietest label keeps 4.5:1 over the brightest sky, at any hour");
    t(foot <= 1, "the band is black where it ends");
  }
  const half = run(lit(-0.6, 0.52, 0.3), 1440, 62, 7), row = (y, f) => Array.from({ length: half.W }, (_, x) => x).filter((x) => f(half.a(x, y)));
  const last = Math.max(...row(0, (a) => a > 2));
  t(last > 0.47 * half.W && last <= 0.53 * half.W, "the light ends where the share of names ends");
  t([0, 5, 10].every((y) => row(y, (a) => a > 1).every((x) => x <= 0.53 * half.W)), "past the share there is no light at any depth");
  const full = run(lit(-0.6, 0.52, null), 1440, 62, 7), at = (f, y = 0) => full.a(Math.round(f * full.W), y);
  t(at(0.05) > 40 && at(0.4) < 0.75 * at(0.05) && at(0.4) > 0.2 * at(0.05) && at(0.2) > 0.9 * at(0.05), "the light thins over a third of the band before it ends, so it never looks like a bar being filled");
  t(at(0.05, 3) > 0.45 * at(0.05) && at(0.05, 7) > 0.2 * at(0.05), "the light hangs into the band and is no line along its edge");
  const N = P.nightsOf([["Market", "2026-12-18"], ["Pulse", "2026-12-21"], ["Universe", "2026-12-18"], ["Regime", "2026-12-17"], ["Hist", "2026-12-16"], ["Meta", "2026-12-15"]], "2026-12-18", 2);
  t(JSON.stringify(N.on) === '[["2026-12-21",1],["2026-12-18",2]]', "a nightly read of the session that is due, or of a later one, is not late, and each day is counted apart, newest first");
  t(JSON.stringify(N.late) === '[["Regime","2026-12-17"],["Hist","2026-12-16"]]' && N.more === 1, "a read from before the session that is due is named, and those past the list are counted");
  const none = run(lit(-0.6, null, 0.3), 1440, 62, 7);
  t(none.d.every((v, i) => i % 4 !== 3 || v <= 1), "with no share of names the band is dark");
  const spread = (calm) => { const s = run(lit(-0.6, 1, calm), 1440, 62, 7), v = Array.from({ length: Math.floor((1 - P.K.EDGE) * s.W) }, (_, x) => s.a(x, 3)); return Math.max(...v) - Math.min(...v); };
  t(spread(null) <= 2 && spread(0.9) > spread(0.2) + 6 && spread(0.2) > 4, "the ripple grows with the IV rank, and with none there is no ripple");
  const moved = (calm) => { const a = run(lit(-0.6, 1, calm), 1440, 62, 7), b = run(lit(-0.6, 1, calm), 1440, 62, 19); let n = 0; for (let i = 3; i < a.d.length; i += 4) n += Math.abs(a.d[i] - b.d[i]); return n / (a.d.length / 4); };
  t(moved(null) < 0.4 && moved(0.8) > 1.2, "without an IV rank nothing moves");
  const far = (tau) => { const s = run(lit(tau, 1, 0.3), 1440, 62, 7); let n = 0; for (let i = 3; i < s.d.length; i += 4) n += s.d[i]; return n; };
  t(far(-1) > 1.2 * far(-0.5) && far(1) > 1.2 * far(0.5), "a tide further out in its year is brighter");
  return bad;
}

const page = (dressed) => dressed(FLOWS_PAGES.marketPage({ username: "SYA101" }));
async function judgeShell(shell) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); };
  const on = page((h) => designShell(h, true)), off = page((h) => h), cookie = "fx_sky=-58.52.28.20261221";
  t(shell(off, cookie, NOW) === off && shell(FLOWS_PAGES.aboutPage({}), cookie, NOW) === FLOWS_PAGES.aboutPage({}) && shell(null, cookie, NOW) === null, "a page outside the design, or signed out, is untouched");
  const out = shell(on, cookie, NOW), plain = shell(on, "", NOW);
  t(out.split('id="fxSky"').length === 2 && out.split('id="fxSkyB"').length === 2 && out.split('data-defer="sky"').length === 2 && shell(out, cookie, NOW) === out, "one band, one button and one script, once");
  t(out.indexOf('id="fxSky"') < out.indexOf("<header") && /id="fxSkyB"[^]*?<\/button>\s*<button type="button" class="ui-fresh"/.test(out), "the band lies under the page and the button stands beside the session's pill");
  t(out.split('data-sky="2026-12-21" style="--sky-down:100%;--sky-up:0%;--sky-x:52%;--sky-t:-0.58;--sky-k:0.77;--sky-w:0.28"').length === 3, "the first paint has the light on the band and on the button");
  t(!/data-sky=|--sky-x/.test(plain) && !/data-sky=/.test(shell(on, "fx_sky=-58.52.28.20261201", NOW)) && !/data-sky=/.test(shell(on, 'fx_sky="><script>.1.1.20261221', NOW)), "with no reading, an old one or a forged one the lamp is neutral");
  const home = designShell(FLOWS_PAGES.overviewPage({ username: "SYA101", design: true }), true), told = shell(home, cookie, NOW), quiet = shell(home, "", NOW), words = (h) => (/id="fxSkyL"([^>]*)><button[^>]*id="fxSkyW"[^>]*>([^<]*)<\/button>/.exec(h) || []).slice(1);
  t(!out.includes("fxSkyL") && words(told)[1] === "Bearish tide, mixed, calm" && /--sky-x:52%/.test(words(told)[0]), "Home's title line says the light in words at first paint, and no other page does");
  t(words(quiet)[0] === " hidden" && words(quiet)[1] === "" && (told.match(/class="lx-line-i"/g) || []).length === 3, "with no reading the line waits, hidden, and it has three rules");
  t(told.indexOf('class="hm-meta"') < told.indexOf('id="fxSkyL"') && told.indexOf('id="fxSkyL"') < told.indexOf('id="fxSearch"'), "it stands after the date and before the search");
  for (const [c, want] of [["fx_sky=85.71.61.20261221", "Heavy bullish tide, broad, rough"], ["fx_sky=0.x.45.20261221", "Level tide, unsettled"], ["fx_sky=-30.44.x.20261221", "Bearish tide, narrow"]]) t(words(shell(home, c, NOW))[1] === want, "the words are the table's for the numbers in the cookie");
  return bad;
}

async function judgeRoute(rowsOf) {
  const bad = [], t = (c, m) => { checks++; if (!c && !bad.includes(m)) bad.push(m); };
  const kept = new Map(), cache = { async match(k) { const r = kept.get(k.url || k); return r ? r.clone() : undefined; }, async put(k, r) { kept.set(k.url || k, r.clone()); } };
  globalThis.caches = { default: cache };
  const src = world({ live: { net: -2.5e8, names: names(60, 66) } });
  let trips = 0, broken = false, liveOut = false;
  const store = { async readMany(env, ids) { trips++; return broken ? null : new Map(ids.map((id) => [id, src[id] ? { payload: JSON.stringify(src[id]) } : null])); } };
  const readLiveRows = async (db, ids) => { trips++; if (liveOut) throw new Error("store"); return { rows: ids.filter((id) => src[id]).map((id) => ({ id, payload: JSON.stringify(src[id]) })), clock: null }; };
  const [row] = rowsOf({ store, readLiveRows, now: () => NOW }), waits = [], ask = () => row.handler({ env: { DB: {} }, ctx: { waitUntil: (p) => waits.push(p) } });
  t(row.path === "/api/flows/sky" && row.auth === "flows" && row.methods.join() === "GET" && row.id === "flows.sky" && SKY_ROW_CEILING === 5, "one GET row behind the Flows session, five rows read at most");
  const first = await ask(), body = await first.json();
  await Promise.all(waits);
  t(first.status === 200 && body.status === "ok" && body.basis === "live" && body.said === LEAF.skyOf(src).said && trips === 2, "the reading, in two trips");
  const again = await ask();
  t((await again.json()).said === body.said && trips === 2 && again.headers.get("X-Sky-Cache") === "hit", "a second reader inside the minute costs no trip");
  kept.clear(); liveOut = true; trips = 0;
  const night = await (await ask()).json();
  t(night.basis === "nightly" && kept.size === 0, "without the live rows the stored session answers, and that answer is not kept");
  broken = true;
  t(await ask().then(() => false, (e) => e.status === 503), "a store that cannot be read is a 503, never a neutral day");
  delete globalThis.caches;
  return bad;
}

const none = (bad, what) => { if (bad.length) throw new Error(what + " fails on the shipped build:\n- " + bad.join("\n- ")); };
none(judgeLeaf(LEAF), "the leaf");
none(judgeClient(loadClient()), "the painter");
none(await judgeShell(skyShell), "the shell");
none(await judgeRoute(flowsSkyRows), "the route");

const alive = [], F = "shared/flows-sky.js";
const LEAF_PLANTS = [
  [["return (below + same / 2) / values.length;", "return below / values.length;"]],
  [["const whole = pick.basis === \"live\" ? year.filter((q) => q.d !== pick.session) : year;", "const whole = year.slice(-126);"]],
  [["now.session > night.session) ? now : night", "now.session >= night.session) ? now : night"], ["(!night || ", "(true || !night || "]],
  [["const tau = side && side === Math.sign(lean)", "const tau = side"]].map(([a, b]) => ["tau = side && side === Math.sign(lean)", "tau = side"]),
  [["const names = pick.up + pick.down, k = side > 0 ? pick.up : pick.down;", "const names = pick.up + pick.down, k = pick.up;"]],
  [["const same = s && s.session === session &&", "const same = s &&"]].map(() => ["same = s && s.session === session &&", "same = s &&"]),
  [["names >= SKY.MIN_NAMES", "names > SKY.MIN_NAMES"]],
  [["days.length >= SKY.MIN_SESSIONS", "days.length > SKY.MIN_SESSIONS"]],
  [["(a < SKY.LEVEL)", "(a <= SKY.LEVEL)"]],
  [["(a >= SKY.HEAVY)", "(a > SKY.HEAVY)"]],
  [["share > SKY.BROAD", "share >= SKY.BROAD"]],
  [["rank < SKY.CALM", "rank <= SKY.CALM"]],
  [["{ rank: rank * 100, of }", "{ rank, of }"]],
  [["const same = m && m.sessionDate === session, b", "const same = m, b"]],
  [["age <= SKY.KEEP_DAYS", "age < 30"]],
  [["age >= 0 &&", ""]],
  [["reach > 100 || calm > 100", "false"]],
  [["light.calm === null ? \"\" : calmWord(light.calm)", "calmWord(light.calm)"]],
  [["tideWord(light.tau / 100)", "tideWord(light.tau)"]],
  [["const part = (v) => (v === null ? \"x\" : String(v));", "const part = (v) => String(v === null ? 0 : v);"], ["(light.reach === null ? 0 : light.reach) + \"%\"", "(light.reach || 50) + \"%\""]],
  [["both ? up : 0, down: both ? down : 0", "up || 0, down: down || 0"]],
  [["(light.tau < 0 ? hue : \"0%\"),\n    \"--sky-up:\" + (light.tau > 0 ? hue : \"0%\")", "(light.tau > 0 ? hue : \"0%\"),\n    \"--sky-up:\" + (light.tau < 0 ? hue : \"0%\")"]],
  [["s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2", "s[m]"]],
  [["new Date(at).toISOString().slice(0, 10) !== session", "false"]],
];
let salt = 1;
for (const plant of LEAF_PLANTS) if (!judgeLeaf(await loadMutated(F, plant, { salt: salt++ })).length) alive.push("leaf: " + JSON.stringify(plant[0]).slice(0, 120));
const CLIENT_PLANTS = [
  [["VEIL: 0.56,", "VEIL: 1.1,"]],
  [["TEXT_LUM: 0.0205", "TEXT_LUM: 0.04"]],
  [["light.reach === null ? 0 : 1 - soft(light.reach - K.EDGE, light.reach + 0.02, u)", "1"]],
  [["light.reach === null ? 0 : 1 - soft", "light.reach === null ? 1 : 1 - soft"]],
  [["1 - soft(light.reach - K.EDGE, light.reach + 0.02, u)", "1 - soft(light.reach - 0.02, light.reach + 0.2, u)"]],
  [["EDGE: 0.34", "EDGE: 0.05"]],
  [["LINE: 11, CORE: 0.4", "LINE: 3, CORE: 0.7"]],
  [["if (d >= due) on.set", "if (d === due) on.set"]],
  [["late = days.filter(([, d]) => d < due)", "late = days.filter(([, d]) => d !== due)"]],
  [["(a[0] < b[0] ? 1 : -1)", "(a[0] < b[0] ? -1 : 1)"]],
  [["more: Math.max(0, late.length - most)", "more: 0"]],
  [["amp = light.calm === null ? 0 : 0.34 + 0.62 * calm", "amp = 0.6"]],
  [["gain[i] = lit * light.power * (", "gain[i] = lit * ("]],
  [["end = 1 - soft(0.42, 0.98, py / tall)", "end = 1"]],
  [["HUE_FROM: 0.12", "HUE_FROM: 0"]],
  [["FLOOR: 0.45", "FLOOR: 0.2"]],
  [["LOW: 33", "LOW: 30"]],
];
for (const plant of CLIENT_PLANTS) if (!judgeClient(loadClient(plant)).length) alive.push("painter: " + plant[0][1].slice(0, 100));
const SHELL = "shared/flows-sky-shell.js";
for (const plant of [
  [["!html.includes(' data-lux=\"1\"') || ", ""]],
  [["|| html.includes('id=\"fxSky\"')", ""]],
  [[".replace(FRESH, () => button(own) + FRESH)", ".replace(FRESH, () => button(\"\") + FRESH)"]],
  [["const light = skyLight(cookie, now)", "const light = skyLight(cookie, now) || { tau: -50, reach: 50, calm: 30, session: \"2026-12-21\" }"]],
  [["${skySaid(light)}</button>", "</button>"]],
  [["${own || \" hidden\"}", "${own}"]],
  [[".replace(LEAD, (m) => m + line(own, light))", ""]],
]) if (!(await judgeShell((await loadMutated(SHELL, plant, { salt: salt++ })).skyShell)).length) alive.push("shell: " + plant[0][0].slice(0, 100));
for (const plant of [
  [["if (stored === null) throw HttpError.of(\"store_unreadable\");", "if (stored === null) return json(skyOf({}));"]],
  [["|| live === null) return json(body);", ") return json(body);"]],
  [["SKY_IDS.live.includes(r.id)", "false"]],
  [["if (hit) return", "if (false) return"]],
]) if (!(await judgeRoute((await loadMutated("server/routes/flows-sky.js", plant, { salt: salt++ })).flowsSkyRows)).length) alive.push("route: " + plant[0][0].slice(0, 100));
assert.deepEqual(alive, [], "planted wrong builds that passed");
console.log(`\u2713 flows-sky: ${checks} assertions \u2014 the light of the session from one session's three numbers, each word at its line, the cookie and its four days, the band's contrast and its reach, one minute's cache; ${LEAF_PLANTS.length + CLIENT_PLANTS.length + 11} planted wrong builds caught`);
