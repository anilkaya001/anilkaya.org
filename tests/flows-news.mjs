import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as LEAF from "../shared/flows-news.js";
import { CALL_BUDGET } from "../scripts/flows-nightly/vendor-params.mjs";
import { DEEPEN } from "../shared/flows-deepen.js";
import { opById } from "../shared/flows-vendor-ops.js";
import { VENDOR_BASE_DEFAULT } from "../shared/flows-vendor-core.js";
import { loadMutated, ROOT } from "./truth/mutants.mjs";
import { WIRE_NAMES, mulberry, oracleNews, randomWire } from "./lib/news-oracle.mjs";

let checks = 0;
let said = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const T0 = Date.UTC(2026, 10, 30, 21, 0, 0);
const MIN = 60000;
const iso = (ms) => new Date(ms).toISOString();
const row = (i, over = {}) => ({
  created_at: iso(T0 - i * MIN), headline: "Headline " + i, source: "Wire", sentiment: null, is_major: false, tags: [], tickers: [], ...over,
});
const wire = (n, over = () => ({})) => ({ data: Array.from({ length: n }, (_, i) => row(i, over(i))) });
const heads = (s) => s.rows.map((r) => r.headline);
const OWN = new URL(VENDOR_BASE_DEFAULT).hostname.split(".").slice(-2)[0];
const OWN_SPELLINGS = [OWN, OWN.toUpperCase(), OWN.slice(0, 7) + " " + OWN.slice(7), OWN.slice(0, 7).toUpperCase() + "-" + OWN.slice(7) + " News"];
const same = (a, b) => { try { assert.deepEqual(a, b); return true; } catch { return false; } };

const PLAIN_KEYS = ["rows", "requested", "returned", "kept", "cap", "capped", "shed", "atVendorLimit", "unusable", "undatedKept", "undatedSeen",
  "newest", "oldest", "ordered", "orderedBy", "orderedDesc", "status", "reason"];
const ROW_KEYS = ["headline", "source", "createdAt", "createdAtMs", "major", "sentiment", "tickers", "tags"];

function referenceFields(raw) {
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const uniq = (list, f) => (Array.isArray(list) ? [...new Set(list.filter((t) => typeof t === "string" && t.trim()).map(f))] : []);
  if (!raw || typeof raw !== "object") return null;
  const headline = text(raw.headline);
  if (headline === null) return null;
  const createdAt = text(raw.created_at);
  const parsed = createdAt === null ? NaN : Date.parse(createdAt);
  const createdAtMs = Number.isFinite(parsed) ? parsed : null;
  return {
    headline, source: text(raw.source), createdAt, createdAtMs,
    major: raw.is_major === null || raw.is_major === undefined ? null : Boolean(raw.is_major),
    sentiment: text(raw.sentiment),
    tickers: uniq(raw.tickers, (t) => t.trim().toUpperCase()),
    tags: uniq(raw.tags, (t) => t.trim()),
  };
}

function referencePlain(raw, { cap = 60, requested = 100 } = {}) {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray(raw.data) ? raw.data : [];
  let unusable = 0, undatedSeen = 0;
  const shaped = [];
  for (const r of list) {
    const fields = referenceFields(r);
    if (fields === null) { unusable++; continue; }
    if (fields.createdAtMs === null) undatedSeen++;
    shaped.push(fields);
  }
  shaped.sort((a, b) => {
    if (a.createdAtMs === null && b.createdAtMs === null) return 0;
    if (a.createdAtMs === null) return 1;
    if (b.createdAtMs === null) return -1;
    return b.createdAtMs - a.createdAtMs;
  });
  const rows = shaped.slice(0, cap);
  const dated = rows.map((r) => r.createdAtMs).filter((ms) => ms !== null);
  return {
    rows,
    requested, returned: list.length, kept: rows.length,
    cap, capped: shaped.length > cap, shed: Math.max(0, shaped.length - cap),
    atVendorLimit: list.length >= requested,
    unusable,
    undatedKept: rows.filter((r) => r.createdAtMs === null).length,
    undatedSeen,
    newest: dated.length ? new Date(Math.max(...dated)).toISOString() : null,
    oldest: dated.length ? new Date(Math.min(...dated)).toISOString() : null,
    ordered: true, orderedBy: "createdAt", orderedDesc: true,
    status: rows.length ? "ok" : (list.length ? "unreadable" : "quiet"),
    reason: rows.length ? null
      : (list.length ? `the headlines feed returned ${list.length} row(s) and none carried a headline` : "the headlines feed was read and returned no rows"),
  };
}

const POOL = ["AAA", "BBB", "CCC", "DDD", "EEE", "FFF", "GGG", "HHH"];
const NAMES = new Set(["AAA", "CCC", "EEE"]);
const TIER_WORDS = ["newsroom, major or naming a screened name", "newsroom", "release wire, major or naming a screened name", "release wire", "law-firm notice on a release wire"];
const DESK = "Synthetic Desk";
const WIRE = "PR NewsWire";

function battery(L) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const shape = (...args) => { try { return L.shapeNews(...args); } catch (error) { out.push(`the shaper threw: ${error && error.message ? error.message : error}`); return { rows: [] }; } };
  const block = (work) => { try { work(); } catch (error) { out.push(`a block of the battery threw: ${error && error.message ? error.message : error}`); } };
  const tier = (over, names = NAMES) => { try { return L.newsTier({ headline: "Headline", source: DESK, major: false, tickers: [], ...over }, names); } catch (error) { return "threw " + error.message; } };

  block(() => {
    const rnd = mulberry(41);
    let agree = 0;
    const worlds = 160;
    for (let w = 0; w < worlds; w++) {
      const raw = { data: randomWire(rnd, { n: 5 + Math.floor(rnd() * 130), pool: POOL }) };
      const cap = 1 + Math.floor(rnd() * 70);
      const requested = 50 + Math.floor(rnd() * 100);
      if (same(shape(raw, { cap, requested }), referencePlain(raw, { cap, requested }))) agree++;
    }
    say(agree === worlds, `with neither a second read nor a list of names the shaper is the one it replaced, on ${worlds} random wires (${agree} agreed)`);
    say(same(Object.keys(shape(wire(3))), PLAIN_KEYS), "and its payload keeps the eighteen keys it had, in their order");
    say(same(shape(wire(100)), referencePlain(wire(100))), "at its defaults too: 60 kept of 100 asked for");
    say(same(shape({ data: [] }), referencePlain({ data: [] })) && same(shape(null), referencePlain(null)) && same(shape([row(1)]), referencePlain([row(1)])),
      "an empty answer, no answer and a bare array are read as before");
  });

  block(() => {
    say(same(L.NEWS_RELEASE_WIRES, WIRE_NAMES) && Object.isFrozen(L.NEWS_RELEASE_WIRES), "the release wires are the ten named ones, frozen");
    say(same(L.NEWS_TIERS, TIER_WORDS) && Object.isFrozen(L.NEWS_TIERS), "the five tiers are named, best first");
    say(tier({ major: true }) === 0 && tier({ tickers: ["CCC"] }) === 0, "a newsroom row that is major, or names a screened name, is the first tier");
    say(tier({}) === 1 && tier({ tickers: ["ZZZ"] }) === 1 && tier({ major: null }) === 1, "a newsroom row that is neither is the second");
    say(tier({ source: null }) === 1 && tier({ source: "" }) === 1 && tier({ source: 7 }) === 1, "a row with no source is not called a release");
    const spellings = ["PR NewsWire", "PRNewswire", "pr newswire", "Business Wire", "BusinessWire", "GlobeNewswire", "Globe Newswire", "ACCESS Newswire", "Accesswire", "Newsfile", "Newsfile Corp.", "EIN Presswire", "PRWeb", "Cision"];
    const wrong = spellings.filter((source) => tier({ source }) !== 3 || tier({ source, major: true }) !== 2 || tier({ source, tickers: ["AAA"] }) !== 2);
    say(wrong.length === 0, `every spelling of a release wire is a release: third tier when major or naming a screened name, fourth otherwise (${wrong.join(", ") || "all"})`);
    const rooms = ["Reuters", "Dow Jones Newswires", "Synthetic Wire Review", "MarketNews", "Precision Markets", "Benzinga", "The Newsfile Review"];
    const misread = rooms.filter((source) => tier({ source }) !== 1 || tier({ source, major: true }) !== 0);
    say(misread.length === 0, `a newsroom whose name only resembles a wire's is a newsroom (${misread.join(", ") || "all"})`);
    const notices = ["SHAREHOLDER ALERT: a reminder about Acme", "Acme class action deadline approaches", "Smith & Jones LLP reminds investors of Acme", "Investigation Notice: Acme Holdings",
      "Acme securities fraud claims filed", "Lead plaintiff deadline in Acme", "A law firm announces a filing", "The Law Offices of Smith announce", "Filed on behalf of shareholders of Acme", "Firm urges investors to act"];
    const kept = notices.filter((headline) => tier({ source: WIRE, headline }) !== 4 || tier({ source: WIRE, headline, major: true, tickers: ["AAA"] }) !== 4);
    say(kept.length === 0, `a law-firm notice on a release wire is the last tier, major or not, screened name or not (${kept.join(" | ") || "all"})`);
    say(notices.every((headline) => tier({ headline }) === 1 && tier({ headline, major: true }) === 0), "the same words from a newsroom demote nothing");
    const plain = ["Wellpoint raises guidance", "Regulator opens investigation of Acme", "Acme reclassifies its action plan", "Acme alerts customers to a recall", "Shellp Holdings reports"];
    const demoted = plain.filter((headline) => tier({ source: WIRE, headline }) !== 3);
    say(demoted.length === 0, `a release that only contains such letters, or an investigation that is news, is an ordinary release (${demoted.join(" | ") || "all"})`);
    say(tier({ major: 1 }) === 1 && tier({ major: "true" }) === 1 && tier({ source: WIRE, major: 1 }) === 3, "only the boolean true is the major flag");
    say(tier({ tickers: ["AAA"] }, null) === 1 && tier({ tickers: "AAA" }) === 1 && tier({ tickers: ["AAA"] }, ["AAA"]) === 1, "with no set of names a ticker proves nothing, and nothing throws");
    let odd = null;
    try { odd = [L.newsTier(null, NAMES), L.newsTier("row", NAMES), L.newsTier(undefined)]; } catch (error) { odd = error.message; }
    say(same(odd, [4, 4, 4]), "what is not a row is the last tier");
    say(L.newsSourceKey("PR NewsWire") === "prnewswire" && L.newsSourceKey(" Globe-Newswire, Inc. ") === "globenewswireinc" && L.newsSourceKey(null) === "", "a source is compared by its letters and digits alone, in lower case");
    const own = OWN_SPELLINGS.map((source) => L.newsFields(row(0, { source })).source);
    say(own.every((x) => x === "The feed"), `the provider's own newsroom is printed as the feed however it spells itself (${own.join(", ")})`);
    say(OWN_SPELLINGS.every((source) => L.newsRow(row(0, { source }), 0).source === "The feed"), "on the rail's row too");
    say(["Reuters", "Whale Watch Weekly", "Unusual Volume Desk", " NYT "].every((source) => L.newsFields(row(0, { source })).source === source.trim()) && L.newsFields(row(0, { source: "" })).source === null && L.newsFields(row(0, { source: 7 })).source === null,
      "every other source keeps its own name, and no source stays none");
  });

  block(() => {
    const general = wire(10, (i) => ({
      source: i === 2 || i === 8 || i === 9 ? DESK : WIRE,
      is_major: i === 9 || i === 5,
      tickers: i === 6 ? ["ccc"] : [],
      headline: i === 1 ? "SHAREHOLDER ALERT: Headline 1" : "Headline " + i,
    }));
    const s = shape(general, { cap: 6, names: NAMES });
    say(same(heads(s), ["Headline 0", "Headline 2", "Headline 5", "Headline 6", "Headline 8", "Headline 9"]),
      `under a cap of six the newsroom rows are kept first, then the releases that are major or name a screened name, then the newest release, and never the notice (${heads(s).join(", ")})`);
    say(same(s.tiers, [1, 2, 2, 1, 0]), `the payload counts the kept rows by tier (${JSON.stringify(s.tiers)})`);
    say(s.kept === 6 && s.shed === 4 && s.capped === true && s.keep === "tier-first", "four are shed, and the payload names the rule it kept by");
    say(same(s.sources, [[WIRE, 7], [DESK, 3]]), `and tallies every usable row by its source, kept or not (${JSON.stringify(s.sources)})`);
    say(!("majorRead" in s), "with no second read asked for, the payload claims none");
    const long = "Headline 7 " + "word ".repeat(80), cut = shape({ ...general, data: general.data.map((r, i) => (i === 7 ? { ...r, headline: long } : r)) }, { cap: 6, names: NAMES, rest: true }).rest;
    say(same(cut.map((r) => r[1]).sort(), ["Headline 3", "Headline 4", long.slice(0, 320), "SHAREHOLDER ALERT: Headline 1"]), "asked for them, the shed rows leave their words, the first 320 characters of each");
    say(same(Object.keys(s), [...PLAIN_KEYS.slice(0, 16), "keep", "tiers", "duplicates", "sources", "status", "reason"]), "the ranked payload adds four keys before the status and nothing else");
    say(s.rows.every((r) => same(Object.keys(r), ROW_KEYS)), "a kept row carries the same eight fields as ever");
    const ms = s.rows.map((r) => r.createdAtMs);
    say(ms.every((v, i) => i === 0 || ms[i - 1] >= v), "the kept rows are still newest first");
  });

  block(() => {
    const general = wire(12, (i) => ({ source: DESK, is_major: i % 2 === 1 }));
    const s = shape(general, { cap: 3, names: NAMES });
    say(same(heads(s), ["Headline 1", "Headline 3", "Headline 5"]) && same(s.tiers, [3, 0, 0, 0, 0]), `with more first-tier rows than the cap, the newest of them fill it (${heads(s).join(", ")})`);
    const flat = shape(wire(6, () => ({ source: WIRE })), { cap: 4, names: NAMES });
    say(same(heads(flat), ["Headline 0", "Headline 1", "Headline 2", "Headline 3"]) && same(flat.tiers, [0, 0, 0, 4, 0]), "with one tier the newest are kept, as before");
    const none = shape(wire(6, () => ({ source: WIRE })), { cap: 4, names: new Set() });
    say(same(heads(none), heads(flat)) && none.keep === "tier-first", "an empty set of names is still a ranking: the rule is stated");
  });

  block(() => {
    const general = wire(5, (i) => ({ source: i === 4 ? DESK : WIRE, created_at: i === 4 ? null : undefined }));
    const s = shape(general.data.map((r) => (r.created_at === undefined ? { ...r, created_at: new Date(T0 - Number(r.headline.slice(9)) * MIN).toISOString() } : r)), { cap: 3, names: NAMES });
    say(same(heads(s), ["Headline 0", "Headline 1", "Headline 4"]) && s.undatedKept === 1 && s.rows[2].createdAtMs === null,
      `a newsroom row with no timestamp is kept ahead of a release and still sorts last (${heads(s).join(", ")})`);
  });

  block(() => {
    const many = { data: Array.from({ length: 30 }, (_, i) => row(i, { source: i < 14 ? "Source " + String.fromCharCode(65 + i) : i < 20 ? null : "Source A" })) };
    const s = shape(many, { cap: 60, names: NAMES });
    say(s.sources.length === 12 && same(s.sources[0], ["Source A", 11]) && same(s.sources[1], [null, 6]) && same(s.sources[2], ["Source B", 1]) && same(s.sources[11], ["Source K", 1]),
      `the tally is the twelve largest sources, largest first and by name within a count, an unnamed source under null (${JSON.stringify(s.sources.slice(0, 3))})`);
  });

  block(() => {
    const general = wire(6, (i) => ({ source: i === 2 ? DESK : WIRE, is_major: i === 2 }));
    const major = { data: [row(2, { source: "Second read", is_major: true }), row(40, { source: DESK, is_major: true }), row(55, { source: WIRE, is_major: true })] };
    const s = shape(general, { cap: 5, majorRaw: major, names: null });
    say(same(heads(s), ["Headline 0", "Headline 1", "Headline 2", "Headline 40", "Headline 55"]),
      `rows of the major-only read join the newest read: a major newsroom row and a major release older than every other row are kept ahead of newer plain releases (${heads(s).join(", ")})`);
    say(s.duplicates === 1 && s.rows.filter((r) => r.headline === "Headline 2").length === 1, "a headline that arrives in both reads is one row, counted once as a duplicate");
    say(s.rows.find((r) => r.headline === "Headline 2").source === DESK, "and the copy kept is the first to arrive");
    say(s.majorRead && s.majorRead.returned === 3, "the payload says how many rows the major-only read returned");
    say(s.returned === 6 && s.atVendorLimit === false, "`returned` stays the newest read's own count");
    say(s.returned + s.majorRead.returned === s.unusable + s.duplicates + s.kept + s.shed, "and every arrival is accounted for: unusable, duplicate, kept or shed");
    say(same(s.tiers, [2, 0, 1, 2, 0]), `the tiers of the kept five are counted (${JSON.stringify(s.tiers)})`);
  });

  block(() => {
    const full = shape(wire(100), { cap: 60, requested: 100, majorRaw: wire(50, (i) => ({ headline: "Major " + i, is_major: true })) });
    say(full.returned === 100 && full.atVendorLimit === true, "the ceiling is a fact about the newest read: a hundred returned of a hundred asked for");
    const short = shape(wire(40, () => ({ source: WIRE })), { cap: 60, requested: 100, majorRaw: wire(100, (i) => ({ headline: "Major " + i, is_major: true, source: WIRE })) });
    say(short.returned === 40 && short.atVendorLimit === false, "and a short newest read is not at the ceiling however many rows the major-only read returned");
    say(short.kept === 60 && short.shed === 80 && same(short.tiers, [0, 0, 60, 0, 0]), "sixty major releases fill the cap there, and eighty rows are shed");
  });

  block(() => {
    const failed = shape(wire(6, (i) => ({ source: i === 5 ? DESK : WIRE })), { cap: 3, majorRaw: null, names: NAMES });
    say(failed.majorRead && failed.majorRead.returned === null, "a major-only read that failed is reported as null, never as a read that returned nothing");
    say(same(heads(failed), ["Headline 0", "Headline 1", "Headline 5"]) && failed.status === "ok", `and the newest read is still published, best tier first (${heads(failed).join(", ")})`);
    const empty = shape(wire(3), { cap: 3, majorRaw: { data: [] } });
    say(empty.majorRead.returned === 0, "a major-only read that answered with no rows is a zero");
  });

  block(() => {
    const quiet = shape({ data: [] }, { majorRaw: { data: [] }, names: NAMES });
    say(quiet.status === "quiet" && /returned no rows/.test(quiet.reason) && quiet.kept === 0 && same(quiet.tiers, [0, 0, 0, 0, 0]) && same(quiet.sources, []), "two empty reads are a quiet feed");
    const onlyMajor = shape({ data: [] }, { majorRaw: { data: [row(3, { is_major: true })] } });
    say(onlyMajor.status === "ok" && onlyMajor.kept === 1 && onlyMajor.reason === null, "rows from the major-only read alone are still published");
    const unreadable = shape({ data: [] }, { majorRaw: { data: [{ created_at: iso(T0) }, null] } });
    say(unreadable.status === "unreadable" && /returned 2 row\(s\) and none carried a headline/.test(unreadable.reason) && unreadable.unusable === 2,
      `rows that arrived in either read and none of which shaped are unreadable, with their count (${unreadable.reason})`);
  });

  block(() => {
    const rnd = mulberry(977);
    const worlds = 240;
    let ran = 0, order = 0, counts = 0, conserved = 0;
    let firstBad = null;
    for (let w = 0; w < worlds; w++) {
      const general = randomWire(rnd, { n: 4 + Math.floor(rnd() * 120), pool: POOL });
      const mode = w % 4;
      const major = mode === 3 ? null : mode === 2 ? undefined : randomWire(rnd, { n: Math.floor(rnd() * 80), pool: POOL, sharedWith: general, majorOnly: true, offset: 300 });
      const names = w % 3 === 0 ? null : NAMES;
      const cap = 1 + Math.floor(rnd() * 70);
      if (major === undefined && names === null) continue;
      ran++;
      const s = shape({ data: general }, { cap, requested: 100, ...(major === undefined ? {} : { majorRaw: major === null ? null : { data: major } }), names });
      const want = oracleNews(general, major === undefined ? null : major, names, cap);
      const okOrder = same(heads(s), want.headlines);
      const okCounts = s.kept === want.kept && s.shed === want.shed && same(s.tiers, want.tiers) && same(s.sources, want.sources) && s.unusable === want.unusable && s.duplicates === want.duplicates &&
        s.undatedSeen === want.undatedSeen && s.undatedKept === want.undatedKept && s.returned === want.returned && s.capped === (want.shed > 0) &&
        (major === undefined ? !("majorRead" in s) : Boolean(s.majorRead) && s.majorRead.returned === want.majorReturned);
      const okSum = s.returned + (want.majorReturned || 0) === s.unusable + s.duplicates + s.kept + s.shed;
      if (okOrder) order++;
      if (okCounts) counts++;
      if (okSum) conserved++;
      if (firstBad === null && !(okOrder && okCounts && okSum)) firstBad = `world ${w}, cap ${cap}: ${heads(s).slice(0, 4).join(" | ")} against ${want.headlines.slice(0, 4).join(" | ")}; tiers ${JSON.stringify(s.tiers)} against ${JSON.stringify(want.tiers)}`;
    }
    say(ran >= 150 && order === ran, `the kept rows and their order equal an independent selection on ${ran} random pairs of reads (${order} agreed${firstBad ? "; first: " + firstBad : ""})`);
    say(counts === ran, `so do the counts: kept, shed, tiers, sources, unusable, duplicates, undated and what each read returned (${counts} of ${ran})`);
    say(conserved === ran, `and every arrival is accounted for in each (${conserved} of ${ran})`);
  });

  block(() => {
    const dated = row(3);
    const undated = row(4, { created_at: null, headline: "h".repeat(200) });
    const f = L.newsFields(dated), u = L.newsFields(undated);
    say(L.newsKey(f) === L.newsRow(dated, 9).id && L.newsKey(u) === L.newsRow(undated, 9).id, "the duplicate key is the id the rail gives the same row, dated or not");
    say(L.newsKey(u) === "u|" + "h".repeat(80), "an undated row's key is its first eighty characters");
  });

  return out;
}

async function pairBattery(L) {
  const out = [];
  const say = (c, m) => { said++; if (!c) out.push(m); };
  const block = async (title, work) => { try { await work(); } catch (error) { out.push(`${title}: threw ${error && error.message ? error.message : error}`); } };
  await block("two reads", async () => {
    const calls = [];
    const got = await L.readNewsPair(async (extra) => { calls.push(extra); return { data: [calls.length] }; });
    say(calls.length === 2 && same(calls[0], {}) && calls[1] === L.NEWS_MAJOR_PARAMS, "the pair is two reads: the newest rows with no extra parameter, then the major-only parameters");
    say(same(L.NEWS_MAJOR_PARAMS, { major_only: "true" }) && Object.isFrozen(L.NEWS_MAJOR_PARAMS), "the second asks for major_only=true, a frozen constant");
    say(same(got, { raw: { data: [1] }, majorRaw: { data: [2] }, majorWhy: null }), "each answer comes back under its own name");
  });
  await block("a failed second read", async () => {
    let n = 0;
    const got = await L.readNewsPair(async () => { n++; if (n === 2) throw new Error("HTTP 422"); return { data: ["first"] }; });
    say(same(got, { raw: { data: ["first"] }, majorRaw: null, majorWhy: "HTTP 422" }), "a major-only read that throws costs the major rows alone: the newest read stands and the reason is kept");
    let m = 0;
    const text = await L.readNewsPair(async () => { m++; if (m === 2) throw "refused"; return 1; });
    say(text.majorRaw === null && text.majorWhy === "refused", "a thrown value that is not an error is still a reason");
  });
  await block("a failed first read", async () => {
    let n = 0, threw = null;
    try { await L.readNewsPair(async () => { n++; throw new Error("HTTP 503"); }); } catch (error) { threw = error.message; }
    say(threw === "HTTP 503" && n === 1, "a newest read that fails is the caller's failure, and the second read is never made");
  });
  await block("one after the other", async () => {
    const order = [];
    await L.readNewsPair(async (extra) => {
      order.push("start " + (extra === L.NEWS_MAJOR_PARAMS ? "major" : "newest"));
      await new Promise((r) => setTimeout(r, 5));
      order.push("end " + (extra === L.NEWS_MAJOR_PARAMS ? "major" : "newest"));
      return [];
    });
    say(same(order, ["start newest", "end newest", "start major", "end major"]), "the reads are made one after the other, never together");
  });
  return out;
}

const LEAF_PATH = "shared/flows-news.js";
const PLANTS = [
  ["a shed headline leaves too few of its words", [["export const NEWS_REST_CHARS = 320;", "export const NEWS_REST_CHARS = 240;"]]],
  ["a release ranks with the newsrooms", [["  if (!newsFromWire(row)) return about ? 0 : 1;", "  if (row) return about ? 0 : 1;"]]],
  ["a law-firm notice ranks as a release", [["  if (typeof row.headline === \"string\" && NEWS_NOTICE_RE.test(row.headline)) return 4;\n", ""]]],
  ["the notice words demote a newsroom row too", [["  if (!newsFromWire(row)) return about ? 0 : 1;\n  if (typeof row.headline === \"string\" && NEWS_NOTICE_RE.test(row.headline)) return 4;\n", "  if (typeof row.headline === \"string\" && NEWS_NOTICE_RE.test(row.headline)) return 4;\n  if (!newsFromWire(row)) return about ? 0 : 1;\n"]]],
  ["a major notice is spared", [["NEWS_NOTICE_RE.test(row.headline)) return 4;", "NEWS_NOTICE_RE.test(row.headline) && !about) return 4;"]]],
  ["a major newsroom row ranks with the plain ones", [["  if (!newsFromWire(row)) return about ? 0 : 1;", "  if (!newsFromWire(row)) return 1;"]]],
  ["a major release ranks with the plain ones", [["  return about ? 2 : 3;", "  return 3;"]]],
  ["a release about the screen outranks a plain newsroom row", [["  if (!newsFromWire(row)) return about ? 0 : 1;", "  if (!newsFromWire(row)) return about ? 0 : 2;"], ["  return about ? 2 : 3;", "  return about ? 1 : 3;"]]],
  ["the screened names are ignored", [["  return Boolean(names && typeof names.has === \"function\" && Array.isArray(row.tickers) && row.tickers.some((t) => names.has(t)));", "  return false;"]]],
  ["the major flag is ignored", [["  if (row.major === true) return true;\n", ""]]],
  ["any truthy flag counts as major", [["  if (row.major === true) return true;", "  if (row.major) return true;"]]],
  ["every row of a name counts, screened or not", [["row.tickers.some((t) => names.has(t))", "row.tickers.length > 0"]]],
  ["a source is compared with its spaces", [["source.toLowerCase().replace(/[^a-z0-9]+/g, \"\")", "source.toLowerCase()"]]],
  ["a source is compared in its own case", [["source.toLowerCase().replace(/[^a-z0-9]+/g, \"\")", "source.replace(/[^a-zA-Z0-9]+/g, \"\")"]]],
  ["a wire is missing from the list", [["\"globenewswire\", ", ""]]],
  ["a newsroom is on the list of wires", [["\"prweb\", \"cision\",", "\"prweb\", \"cision\", \"marketnews\","]]],
  ["a wire is matched by part of a name", [["NEWS_RELEASE_WIRES.includes(newsSourceKey(row.source))", "NEWS_RELEASE_WIRES.some((w) => newsSourceKey(row.source).includes(w))"]]],
  ["an investigation is always a notice", [["investigation notice|", "investigation|"]]],
  ["the notice words match inside other words", [["export const NEWS_NOTICE_RE = /\\b(", "export const NEWS_NOTICE_RE = /("], ["(investors|shareholders))\\b/i;", "(investors|shareholders))/i;"]]],
  ["the notice words are matched in their case", [["(investors|shareholders))\\b/i;", "(investors|shareholders))\\b/;"]]],
  ["the cap is applied before the tiers", [["    rows = shaped.slice().sort((a, b) => tierOf.get(a) - tierOf.get(b)).slice(0, cap).sort(newestFirst);", "    rows = shaped.slice(0, cap);"]]],
  ["the worst tier is kept first", [["sort((a, b) => tierOf.get(a) - tierOf.get(b))", "sort((a, b) => tierOf.get(b) - tierOf.get(a))"]]],
  ["the kept rows are left in tier order", [[".slice(0, cap).sort(newestFirst);\n    tiers =", ".slice(0, cap);\n    tiers ="]]],
  ["a headline in both reads is kept twice", [["      if (seen.has(key)) { duplicates++; continue; }\n", ""]]],
  ["a duplicate is dropped and never counted", [["if (seen.has(key)) { duplicates++; continue; }", "if (seen.has(key)) continue;"]]],
  ["the later copy of a duplicate replaces the first", [["      if (seen.has(key)) { duplicates++; continue; }\n      seen.add(key);\n", "      if (seen.has(key)) { duplicates++; shaped.splice(shaped.findIndex((r) => newsKey(r) === key), 1); }\n      seen.add(key);\n"]]],
  ["the major-only rows are never read", [["  for (const row of ranked ? wire.concat(majorWire) : wire) {", "  for (const row of wire) {"]]],
  ["the major-only rows are read first", [["ranked ? wire.concat(majorWire) : wire", "ranked ? majorWire.concat(wire) : wire"]]],
  ["`returned` counts both reads", [["requested, returned: wire.length, kept: rows.length,", "requested, returned: arrived, kept: rows.length,"]]],
  ["the ceiling is read off both reads", [["atVendorLimit: wire.length >= requested,", "atVendorLimit: arrived >= requested,"]]],
  ["a failed major-only read reported as zero rows", [["{ returned: majorRaw === null ? null : majorWire.length }", "{ returned: majorWire.length }"]]],
  ["a second read claimed when none was asked", [["...(majorRaw !== undefined ? { majorRead:", "...(ranked ? { majorRead:"]]],
  ["the tiers count every arrival, kept or not", [["tiers = NEWS_TIERS.map((_, t) => rows.filter((r) => tierOf.get(r) === t).length);", "tiers = NEWS_TIERS.map((_, t) => shaped.filter((r) => tierOf.get(r) === t).length);"]]],
  ["the sources are tallied from the kept rows alone", [["    for (const r of shaped) tally.set(r.source, (tally.get(r.source) || 0) + 1);", "    for (const r of rows) tally.set(r.source, (tally.get(r.source) || 0) + 1);"]]],
  ["the tally of sources is never cut", [[".slice(0, NEWS_SOURCES_KEPT);", ";"]]],
  ["the tally lists the smallest sources first", [["sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))", "sort((a, b) => a[1] - b[1] || String(a[0]).localeCompare(String(b[0])))"]]],
  ["the rule is named as something else", [["keep: \"tier-first\"", "keep: \"newest\""]]],
  ["rows of the major-only read alone called a quiet feed", [["status: rows.length ? \"ok\" : (arrived ? \"unreadable\" : \"quiet\"),", "status: wire.length ? (rows.length ? \"ok\" : \"unreadable\") : \"quiet\","]]],
  ["unreadable rows of the second read called a quiet feed", [["status: rows.length ? \"ok\" : (arrived ? \"unreadable\" : \"quiet\"),", "status: rows.length ? \"ok\" : (wire.length ? \"unreadable\" : \"quiet\"),"]]],
  ["the old shaper ranks too", [["  const ranked = majorRaw !== undefined || names !== null;", "  const ranked = true;"]]],
  ["a list of names alone does not rank", [["  const ranked = majorRaw !== undefined || names !== null;", "  const ranked = majorRaw !== undefined;"]]],
  ["the duplicate key forgets the time", [["export const newsKey = (row) => (row.createdAtMs === null ? \"u\" : row.createdAtMs) + \"|\" + row.headline.slice(0, 80);", "export const newsKey = (row) => row.headline.slice(0, 80);"]]],
  ["the provider's name printed as it came", [["    source: newsFromWire(row) ? newsSource(row.source) : said.outlet || newsSource(row.source),", "    source: text(row.source),"]]],
  ["the provider's name matched only in one spelling", [["newsSourceKey(source).includes(OWN_KEY)", "source === OWN_KEY"]]],
  ["every source called the feed", [["source !== null && newsSourceKey(source).includes(OWN_KEY) ? NEWS_OWN_SOURCE : source", "source !== null ? NEWS_OWN_SOURCE : source"]]],
  ["the duplicate key is the whole headline", [["+ \"|\" + row.headline.slice(0, 80);", "+ \"|\" + row.headline;"]]],
];
const PAIR_PLANTS = [
  ["a failed major-only read fails the pair", [["  try {\n    majorRaw = await read(NEWS_MAJOR_PARAMS);\n  } catch (error) {\n    majorWhy = String(error && error.message ? error.message : error);\n  }\n", "  majorRaw = await read(NEWS_MAJOR_PARAMS);\n"]]],
  ["a failed newest read swallowed", [["  const raw = await read({});", "  let raw = null;\n  try { raw = await read({}); } catch { raw = null; }"]]],
  ["the two reads made together", [["  const raw = await read({});\n  let majorRaw = null, majorWhy = null;\n  try {\n    majorRaw = await read(NEWS_MAJOR_PARAMS);", "  const both = [read({}), read(NEWS_MAJOR_PARAMS)];\n  const raw = await both[0];\n  let majorRaw = null, majorWhy = null;\n  try {\n    majorRaw = await both[1];"]]],
  ["the second read asks for the newest rows again", [["majorRaw = await read(NEWS_MAJOR_PARAMS);", "majorRaw = await read({});"]]],
  ["the reason of a failure dropped", [["majorWhy = String(error && error.message ? error.message : error);", "majorWhy = null;"]]],
  ["major_only sent as a boolean", [["Object.freeze({ major_only: \"true\" })", "Object.freeze({ major_only: true })"]]],
];

const SHOW = process.env.NEWS_SHOW === "1";
const failedBy = (title, failures) => {
  if (SHOW) console.log(`  ${title}: ${failures.length} failed; first: ${failures[0] || "none"}`);
  return failures.length > 0;
};

const stray = [];
process.on("unhandledRejection", (error) => { stray.push(String(error && error.message ? error.message : error)); });
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

eq(battery(LEAF), [], "the leaf passes its battery");
eq(await pairBattery(LEAF), [], "and the pair of reads passes its own");
const RULES = said;
eq(battery(await loadMutated(LEAF_PATH, [])), [], "an unchanged copy of the leaf, loaded the way a planted build is, passes: a planted build fails for its own change");
eq(await pairBattery(await loadMutated(LEAF_PATH, [])), [], "so does an unchanged copy under the pair's battery");
await settle();
eq(stray, [], "and neither leaves a promise that nobody awaited");

let planted = 0;
for (const [title, transforms] of PLANTS) {
  const M = await loadMutated(LEAF_PATH, transforms);
  ok(failedBy(title, battery(M)), `PLANTED, the shaper: ${title}; the battery fails it`);
  planted++;
}
for (const [title, transforms] of PAIR_PLANTS) {
  const M = await loadMutated(LEAF_PATH, transforms);
  ok(failedBy(title, await pairBattery(M)), `PLANTED, the pair of reads: ${title}; the battery fails it`);
  planted++;
}
await settle();

{
  const alerts = read("scripts/flows-nightly/sections/alerts.mjs");
  ok(alerts.includes("await readNewsPair((extra) => (DRY_RUN\n      ? fakeNewsHeadlines(tickers, { major: extra === NEWS_MAJOR_PARAMS })\n      : uw(pathFor(\"news\"), { limit: NEWS_VENDOR_LIMIT, ...extra })));"),
    "the nightly makes both reads through the pair, each at the page limit, and the dry run answers each from its own fixture");
  ok(alerts.includes("shapeNews(raw, { requested: NEWS_VENDOR_LIMIT, majorRaw, names })"), "and hands the shaper the second read and the names");
  ok(/await publishNews\(\{\s*sessionDate, generatedAt, tickers: \(payloads\.long\.rows \|\| \[\]\)\.map\(\(r\) => r\.t\),\s*names: new Set\(\(withTilt \|\| \[\]\)\.map\(\(w\) => w && w\.row && w\.row\.ticker\)\.filter\(Boolean\)\),\s*\}\);/.test(alerts),
    "the names are the tickers of the night's screened universe");
  const pass = read("shared/flows-live-pass.js");
  ok(pass.includes("shapeNews(newsRaw, { requested: NEWS_VENDOR_LIMIT, names: capList.names.length ? new Set(capList.names) : null, rest: true })"),
    "the live pass ranks its one read by tier, with the universe it already holds as the screened names, keeps the words of what it drops for the judge, and makes no second read");
  ok((pass.match(/pathFor\("news"\)/g) || []).length === 1, "one headlines read a pass, as before");
  const worker = read("shared/flows-live-worker.js");
  ok(worker.includes("shapeNews(raw, { cap: PREMARKET_NEWS.rows, requested: PREMARKET_NEWS.limit, names: NO_NAMES, rest: true })") && worker.includes("const NO_NAMES = new Set();"),
    "the pre-market pass ranks its one read by the same tiers, with no names, because it holds no universe, and keeps the words of what it drops for the judge");
  const op = opById("news");
  ok(op && op.path === "/api/news/headlines", "both reads are the one registered headlines operation");
  ok(CALL_BUDGET <= DEEPEN.baselineCalls, `the nightly's call model counts the extra read and still sits inside the rotation's baseline (${CALL_BUDGET} of ${DEEPEN.baselineCalls})`);
}

console.log(`flows-news: ${checks} checks, ${RULES} rules in two batteries, ${planted} planted wrong builds each failed`);
