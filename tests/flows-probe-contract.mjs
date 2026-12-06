import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCatalog, renderCatalog } from "../scripts/gen-feed-catalog.mjs";
import { spawnSync } from "node:child_process";
import * as probe from "../scripts/flows-probe.mjs";
import { createHash } from "node:crypto";
import { nightlySource, slice } from "./lib/source-scan.mjs";
import { digestSpec, diffDigests, formatDiff, main as diffMain, SpecError } from "../scripts/uw-spec-diff.mjs";
import { WIRE_RENAMES } from "../shared/flows-dossier-vendor.js";
import { OPS, opById, opsFor, pathFor, BUDGETS, PLAN, LICENCES, PLANS, LIMITERS } from "../shared/flows-vendor-ops.js";
import { PACKET_CLASSES, DOSSIER_OPS } from "../shared/flows-dossier.js";
import { SOURCES } from "../shared/flows-dossier-worker.js";
import { VENDOR_BASE_DEFAULT } from "../shared/flows-vendor-core.js";
import { LIVE_BUDGET } from "../shared/flows-live.js";
import { PREMARKET_NEWS } from "../shared/flows-live-worker.js";
import { FUNDS_FILL } from "../shared/flows-floor-funds-live.js";
import { RT_LIMITS } from "../shared/flows-rt.js";
import { RATE as NIGHTLY_RATE, CALL_COST } from "../scripts/flows-nightly/vendor-params.mjs";
import * as VD from "../shared/flows-voldesk.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.equal(a, b, msg); checks++; };
const deep = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };
const throwsLike = (fn, pattern, msg) => { assert.throws(fn, pattern, msg); checks++; };

const printedLabels = (lines) => lines.flatMap((l) => {
  const set = /^ {3}(?:fields|values) (.*?)  /.exec(l);
  const at = /^ {3}envelope .* rows \d+ at (.*)$/.exec(l);
  return set ? [set[1]] : at ? [at[1]] : [];
});
const DIGIT_RUN = /\d{4}/;

const KEY = "uwkey-7f3c9e1a-SECRET-4b2d-8e6f-0a1b2c3d4e5f";
const SESSION = "2026-09-22";
const list = probe.loadList();
const specDigest = digestSpec(fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8"));

{
  const byTier = { used: new Set(), planned: new Set(), 1: new Set(), 2: new Set() };
  const opTier = new Map();
  for (const p of list.probes) {
    byTier[p.tier].add(p.op);
    if (opTier.has(p.op)) eq(opTier.get(p.op), p.tier, `${p.op} carries one tier across its probes`);
    opTier.set(p.op, p.tier);
  }
  eq(byTier.used.size, 163, "every one of the 163 operations a production call site reads over REST is probed and labelled used: the sixteen the event-risk package reads (the quote moved up from Tier 2), the 36 macro and private-markets operations, the futures stats among them, the sixteen the Flow Lab reads of the eighteen it registered (the recent flows read and the exact stock levels were retired when the Flow Lab moved to the per-expiry totals and the off-exchange levels), the 38 labelled before, the 37 the nightly legs read that were still filed under Tiers 1 and 2, the unusual-activity leg's one, the four the extras leg reads (dividends, splits, interpolated implied volatility, ETF exposure) and the thirteen the volatility desk reads, the VIX term structure among them");
  eq(byTier["1"].size, 0, "no Tier 1 operation is left unread: the volatility desk reads the last one, and the VIX term structure is read again");
  eq(byTier["2"].size, 2, "Tier 2 holds only the two entitlement probes (order flow and volatility context), the quote having become a used read with the event-risk package and the futures stats with the macro package: the greeks and the trade-stance ranking moved to used with the volatility desk, the unusual congressional trades became a planned read with the positioning package, and Tier 3 is left out");
  eq(byTier.planned.size, 26, "the 26 operations the positioning package reads are probed as planned: their shapes are recorded, their fields are not yet held strict");
  for (const [op, names] of Object.entries(list.expect)) {
    eq(new Set(names).size, names.length, `${op}: the documented names are listed once each`);
  }
  ok(list.expect["/api/stock/{ticker}/greek-exposure/expiry"].includes("call_gex"),
     "the name that once differed from the spec, call_gex, is among the names the probe checks");

  const base = { id: "a", tier: "used", op: "/api/a", path: "/api/a" };
  throwsLike(() => probe.validateList({ version: 1, probes: [base, base] }), /duplicate id a/,
     "a duplicate id is refused");
  throwsLike(() => probe.validateList({ version: 1, probes: [{ ...base, tier: "3" }] }), /tier/,
     "a Tier 3 probe is refused; the list is trimmed to what is built on");
  throwsLike(() => probe.validateList({ version: 1, probes: [
    { ...base, id: "b", path: "/api/x/{s}", bind: { s: { from: "c", field: "f" } } },
    { ...base, id: "c" },
  ] }), /not an earlier probe/, "a probe cannot bind a value from a probe that runs after it");
  throwsLike(() => probe.validateList({ version: 1, probes: [
    base, { ...base, id: "b", bind: { s: { from: "a", field: "f" } } },
  ] }), /never uses it/, "a bound name must appear in the path it fills");
  throwsLike(() => probe.validateList({ version: 1, probes: [base], expect: { "/api/zzz": ["x"] } }),
     /no probe exercises/, "an expectation for an operation no probe calls is refused");
  throwsLike(() => probe.validateList({ version: 1, probes: [{ ...base, query: { n: 5 } }] }),
     /strings/, "query values are strings, so the URL is exactly what the list says");
  throwsLike(() => probe.validateList({ version: 1, probes: [base], liveOnly: ["/api/zzz"] }), /liveOnly/,
     "a live-only operation no probe calls is refused");
  throwsLike(() => probe.validateList({ version: 1, probes: [base], entitlement: ["/api/a"] }), /read by the code/,
     "an operation the code reads cannot be an entitlement question: its refusal is a failure");
  throwsLike(() => probe.validateList({ version: 1, probes: [{ ...base, tier: "2" }], entitlement: ["/api/a"], gated: { "/api/a": 403 } }),
     /both gated/, "an operation is either expected-gated or an open entitlement question, not both");
  throwsLike(() => probe.validateList({ version: 1, probes: [base], enums: { "/api/a": { f: ["x", "X"] } } }), /distinct/,
     "documented enum tokens are distinct regardless of case, since they are counted case-blind");
  throwsLike(() => probe.validateList({ version: 1, probes: [base], enums: { "/api/a": { f: ["a-b"] } } }), /distinct documented tokens/,
     "a documented token is one code of letters, digits and underscores, since a value is split on anything else");
  throwsLike(() => probe.validateList({ version: 1, probes: [{ ...base, tier: "2" }, { ...base, id: "b" }], entitlement: ["/api/a"] }),
     /read by the code/, "MIXED TIERS: one used probe of an operation is enough to refuse it as an entitlement question, whatever tier the last probe carries");
}

{
  const spec = new Set([...fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8")
    .matchAll(/^ {2}(\/api\/[^\s:]+):$/gm)].map((m) => m[1]));
  ok(spec.size > 200, `the committed spec's operations are read from docs/uw-openapi.yaml (${spec.size})`);
  const listOps = [...new Set(list.probes.map((p) => p.op))];
  deep(listOps.filter((op) => !spec.has(op)).sort(), [...list.liveOnly].sort(),
    "LIVE ONLY: every probed operation the committed spec lacks is named in liveOnly, and nothing else is");
  deep(list.liveOnly.slice().sort(), ["/api/market/daily-report", "/api/stock/{ticker}/interpolated-iv/distribution",
    "/api/stock/{ticker}/volatility/context", "/api/stock/{ticker}/volatility/option-sentiment",
    "/api/stock/{ticker}/volatility/term-structure/distribution", "/api/volatility/option-sentiment/top"],
    "the five live-only operations the nightly reads, and the volatility context the reading wants");

  const files = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "worker.js", "shared", "scripts", "server/flowlab.js", "server/routes/flows-bars.js"], { cwd: ROOT, encoding: "utf8" }).stdout
    .split("\n").filter((f) => /\.m?js$/.test(f))
    .filter((f) => !/fake|live-day\.mjs$|flows-ws-probe\.mjs$|ops-probe\.mjs$|launch-readiness\.mjs$/.test(f));
  ok(files.length > 40 && files.includes("worker.js") && files.includes("scripts/flows-pipeline.mjs") && files.includes("scripts/flows-probe.mjs"),
    `the production sources are scanned: worker.js, shared/ and scripts/ less the fakes, the socket probe and the two tools that read this site's own origin (${files.length} files)`);
  const OWN = /^\/api\/(flows|ff|rt|me|bootstrap|progress|stats|mastery|placement|v2|markets|auth)(\/|$)|^\/api\/?$/;
  const REGISTRY = "shared/flows-vendor-ops.js";
  const CATALOG = "shared/flows-feed-catalog.js";
  const literals = [];
  const refs = new Map();
  const bad = [];
  const literalsIn = (f, text) => {
    const found = [];
    text.split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/["'`](\/api\/[A-Za-z0-9_{}./:-]*)/g)) {
        const tok = m[1].split("?")[0].replace(/\/+$/, "");
        if (!OWN.test(tok)) found.push(`${f}:${i + 1} ${tok}`);
      }
    });
    return found;
  };
  const spellsPaths = (f) => f === REGISTRY || f === CATALOG;
  const strayPaths = (sources) => sources.flatMap(([f, text]) => (spellsPaths(f) ? [] : literalsIn(f, text)));
  ok(files.includes(CATALOG) && files.includes("shared/flows-feed-client.js") && files.includes("scripts/gen-feed-catalog.mjs"), "the feed catalog, its client and its generator are among the scanned sources");
  literals.push(...strayPaths(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])));
  for (const f of files) {
    if (spellsPaths(f)) continue;
    const text = fs.readFileSync(path.join(ROOT, f), "utf8");
    for (const m of text.matchAll(/\b(?:pathFor|opById)\(\s*"([^"]*)"/g)) bad.push([f, m[1]]);
    for (const m of text.matchAll(/\b(?:pathFor|opById)\(([^,)]*)/g)) {
      for (const q of m[1].matchAll(/"([a-z0-9-]+)"/g)) refs.set(q[1], [...(refs.get(q[1]) || []), f]);
    }
    for (const m of text.matchAll(/\bask\(\s*"([a-z0-9-]+)"/g)) {
      bad.push([f, m[1]]);
      refs.set(m[1], [...(refs.get(m[1]) || []), f]);
    }
    for (const m of text.matchAll(/\bsourceOf\(\s*"[^"]*"\s*,\s*"([^"]*)"/g)) {
      bad.push([f, m[1]]);
      refs.set(m[1], [...(refs.get(m[1]) || []), f]);
    }
  }
  deep(literals, [], "NO VENDOR PATH IS SPELLED OUTSIDE THE REGISTRY: no /api/ literal that names a feed operation remains in worker.js, shared/ or scripts/");
  const catalogText = fs.readFileSync(path.join(ROOT, CATALOG), "utf8");
  eq(catalogText, renderCatalog(buildCatalog(fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8"))),
    "THE ONE OTHER FILE THAT SPELLS FEED PATHS IS GENERATED: shared/flows-feed-catalog.js is byte for byte what scripts/gen-feed-catalog.mjs writes from the committed spec, so no path in it is written by hand");
  const catalogPaths = new Set(literalsIn(CATALOG, catalogText).map((hit) => hit.split(" ")[1]));
  ok(catalogPaths.size > 200 && [...catalogPaths].every((p) => spec.has(p)), `and every path it spells is a path of the committed spec (${catalogPaths.size})`);
  const stray = "const stray = \"/api/stock/{ticker}/greeks\";\n";
  const tree = files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]);
  for (const f of ["shared/flows-feed-client.js", "scripts/gen-feed-catalog.mjs", "scripts/feed-yaml.mjs", "scripts/feed-spec-refresh.mjs", "worker.js", "shared/flows-vendor-core.js"]) {
    const planted = tree.map(([name, text]) => [name, name === f ? text + stray : text]);
    ok(tree.some(([name]) => name === f), `${f} is among the scanned sources`);
    deep(strayPaths(planted), [`${f}:${tree.find(([name]) => name === f)[1].split("\n").length} /api/stock/{ticker}/greeks`], `PLANTED WRONG BUILD: a feed path written by hand in ${f} fails the scan of the whole tree, so the catalog's exemption is that one generated file and nothing beside it`);
  }
  for (const f of ["shared/flows-feed-catalog-extra.js", "shared/flows-feed-catalog.js.mjs", "scripts/flows-feed-catalog.js", "shared/sub/flows-feed-catalog.js", "shared/flows-vendor-ops-2.js", "server/flows-feed-catalog.js"]) {
    deep(strayPaths([...tree, [f, stray]]), [`${f}:1 /api/stock/{ticker}/greeks`], `PLANTED WRONG BUILD: a new file named ${f} is no home for a feed path; the exemption goes by the two files' whole names`);
  }
  ok(strayPaths([["shared/other.js", catalogText]]).length > 200, "PLANTED WRONG BUILD: the catalog's own paths in a file of any other name are every one a finding");
  const generated = renderCatalog(buildCatalog(fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8")));
  for (const edited of [catalogText + stray, catalogText.replace("\"path\":\"/api/alerts\"", "\"path\":\"/api/alerts-by-hand\"")]) {
    deep(strayPaths([[CATALOG, edited]]), [], "a path written into the catalog by hand is no finding of the scan, which does not read that file");
    ok(edited !== catalogText && edited !== generated, "PLANTED WRONG BUILD: a path written into the catalog by hand fails the byte comparison with what the generator writes, which is what holds that file");
  }
  const ids = new Set(OPS.map((e) => e.id));
  eq(ids.size, OPS.length, "every registry id is unique");
  deep(bad.filter(([, id]) => !ids.has(id)), [], "and every id a call site names is in the registry");
  const registered = new Set(OPS.map((e) => e.op));
  const restRegistered = new Set(OPS.filter((e) => e.envelope !== null).map((e) => e.op));
  const tierOf = new Map(list.probes.map((p) => [p.op, p.tier]));
  deep([...restRegistered].filter((op) => !["used", "planned"].includes(tierOf.get(op))), [], "USED IS TRUE: every registered operation has a probe labelled used, or planned for the positioning package's 26");
  deep(listOps.filter((op) => tierOf.get(op) === "used" && !restRegistered.has(op)), [],
    "and no operation is labelled used that the registry does not carry");
  eq(registered.size, 190, "190 operations are registered: the 163 read over REST in production, the 26 the positioning package plans and the halt channel's socket path");
  eq(OPS.length, 193, "one entry for each, the economy entry sharing the treasury yield's operation and the listings path carrying two for its active and delisted reads");
  const dossierIds = new Set([...Object.values(DOSSIER_OPS), ...SOURCES.map((s) => s.op)]);
  const read = new Set([...refs.keys(), ...dossierIds]);
  deep(OPS.filter((e) => !read.has(e.id)).map((e) => e.id), [], "READ IS TRUE: every registered id is named by a production call site or a dossier source");
  ok(refs.has("earnings-premarket") && refs.has("earnings-afterhours"),
    "including the two earnings calendars the events leg names");

  const specText = fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8");
  const blocks = new Map();
  const readsAllowed = (entry, block) => entry.reads === null || (Array.isArray(entry.reads) && new Set(entry.reads).size === entry.reads.length &&
    (entry.reads.length > 0 || block.includes("'#/components/schemas/Volatility Result'")));
  {
    const heads = [...specText.matchAll(/^ {2}(\/api\/[^\s:]+):$/gm)];
    heads.forEach((m, i) => blocks.set(m[1], specText.slice(m.index, i + 1 < heads.length ? heads[i + 1].index : specText.length)));
  }
  ok(OPS.filter((e) => e.reads && e.reads.length === 0).map((e) => e.id).join(",") === "vix-term,vol-character-top", "EMPTY READS: exactly the two operations whose spec response is a free-form Volatility Result carry an empty read list");
  ok(!readsAllowed({ reads: [] }, blocks.get(opById("greeks").op)), "an empty read list on an operation whose spec states a schema is refused");
  ok(!readsAllowed({ reads: [] }, ""), "an empty read list on an operation the spec lacks is refused");
  ok(readsAllowed({ reads: [] }, blocks.get(opById("vix-term").op)), "and accepted for a Volatility Result");
  ok(!readsAllowed({ reads: ["a", "a"] }, ""), "duplicate read names are refused");
  for (const e of OPS) {
    ok(e.path.startsWith("/api/") && e.method === "GET" && (e.envelope === "data" || (e.envelope === null && e.liveOnly === true && e.path.startsWith("/api/socket/"))), `${e.id}: a GET under /api/ with the data envelope`);
    ok(LICENCES.includes(e.licence) && PLANS.includes(e.plan) && Object.hasOwn(PACKET_CLASSES, e.klass), `${e.id}: licence, plan and freshness class come from the declared sets`);
    ok(e.limiter === null || LIMITERS.includes(e.limiter), `${e.id}: exactly one limiter class (${e.limiter})`);
    ok(e.maxBytes === null || (Number.isInteger(e.maxBytes) && e.maxBytes > 0), `${e.id}: a byte cap is a positive integer or absent`);
    ok(readsAllowed(e, blocks.get(e.op) || ""), `${e.id}: reads are absent or distinct names, or empty for a response the spec leaves unschemed`);
    const inSpec = blocks.has(e.op);
    if (e.envelope === null) { ok(inSpec, `${e.id}: the socket path is in the committed spec`); continue; }
    eq(e.liveOnly, !inSpec, `${e.id}: ${e.op} is liveOnly exactly when the committed spec lacks it`);
    if (inSpec) ok(specDigest.ops[`GET ${e.op}`] && (e.deprecated || !specDigest.ops[`GET ${e.op}`].deprecated), `${e.id}: ${e.op} is in the committed spec and not deprecated`);
    const tokens = (e.path.match(/\{[a-z_]+\}/g) || []);
    const opTokens = (e.op.match(/\{[a-z_]+\}/g) || []);
    ok(e.path === e.op || e.path.split("/").every((seg, i) => seg === e.op.split("/")[i] || /^\{[a-z_]+\}$/.test(e.op.split("/")[i])),
      `${e.id}: the call path only fixes template segments of its operation`);
    ok(tokens.every((t) => opTokens.includes(t)), `${e.id}: its path parameters are the operation's`);
  }
  const sharedOp = (entries) => {
    const by = new Map();
    for (const e of entries) by.set(e.op, [...(by.get(e.op) || []), e]);
    return [...by].filter(([, group]) => group.length > 1 && group.filter((e) => e.path === e.op).length > 1).map(([op]) => op);
  };
  deep(sharedOp(OPS), ["/api/companies/listings"], "TWO ENTRIES MAY SHARE ONE SPEC OPERATION only when all but one carry an op of their own (the treasury yield and the general economy entry), the listings path aside, whose active and delisted reads are two queries of one operation");
  deep(sharedOp([...OPS, { ...opById("economy"), id: "economy-again" }]).sort(), ["/api/companies/listings", "/api/economy/{indicator}"], "and a planted duplicate of the general entry with no op of its own is refused");
  ok(PLANS.includes("addon:private") && !PLANS.includes("addon:made-up"), "the private-markets add-on is a declared plan and an unknown plan is not");
  ok(OPS.filter((e) => e.plan === "addon:private").length === 9, "nine private-markets operations carry it");
  deep(list.liveOnly.filter((op) => registered.has(op)).sort(), OPS.filter((e) => e.liveOnly && e.envelope !== null).map((e) => e.op).sort(),
    "the probe list's liveOnly and the registry's agree on every registered operation; the volatility context is probed and not yet read");

  const onDemandFiles = new Set(["worker.js", "shared/flows-live-worker.js", "server/flowlab.js", "server/routes/flows-bars.js"]);
  const onDemand = new Set(dossierIds);
  for (const [id, where] of refs) if (where.some((f) => onDemandFiles.has(f))) onDemand.add(id);
  deep(OPS.filter((e) => e.limiter === "ondemand").map((e) => e.id).sort(), [...onDemand].sort(),
    "LIMITER OWNERSHIP: an operation the Worker serves on demand (its routes, the tape legs, the dossier) carries the on-demand limiter, and every operation only an engine reads carries none");
  deep(opsFor("feature"), [], "and no operation is yet gated by the feature limiter, which has no consumer");
  eq(opsFor("ondemand").length + opsFor(null).length, OPS.length, "opsFor partitions the registry by limiter");
  const engineOnly = OPS.filter((e) => e.limiter === null).map((e) => e.id);
  ok(engineOnly.length > 40 && engineOnly.includes("market-tide") && engineOnly.includes("sector-etfs") && !engineOnly.includes("screener-stocks"),
    "ENGINE OPERATIONS CARRY NO LIMITER: the Tier 1 pair is among them and the shared screener is not");

  for (const [id, params, old] of [
    ["stock-state", { ticker: "AAPL" }, "/api/stock/AAPL/stock-state"],
    ["info", { ticker: "BRK.B" }, "/api/stock/BRK.B/info"],
    ["ohlc-1d", { ticker: "SPY" }, "/api/stock/SPY/ohlc/1d"],
    ["option-contracts", { ticker: "NVDA" }, "/api/stock/NVDA/option-contracts"],
    ["greek-exposure-expiry", { ticker: "NVDA" }, "/api/stock/NVDA/greek-exposure/expiry"],
    ["spot-exposures", { ticker: "NVDA" }, "/api/stock/NVDA/spot-exposures"],
    ["spot-exposures-expiry-strike", { ticker: "NVDA" }, "/api/stock/NVDA/spot-exposures/expiry-strike"],
    ["rr-skew", { ticker: "NVDA" }, "/api/stock/NVDA/historical-risk-reversal-skew"],
    ["iv-dist", { ticker: "NVDA" }, "/api/stock/NVDA/interpolated-iv/distribution"],
    ["term-structure-dist", { ticker: "NVDA" }, "/api/stock/NVDA/volatility/term-structure/distribution"],
    ["vrp", { ticker: "NVDA" }, "/api/stock/NVDA/volatility/variance-risk-premium"],
    ["darkpool", { ticker: "NVDA" }, "/api/darkpool/NVDA"],
    ["darkpool-levels", { ticker: "NVDA" }, "/api/darkpool/NVDA/price-levels"],
    ["darkpool-recent", {}, "/api/darkpool/recent"],
    ["earnings", { ticker: "NVDA" }, "/api/earnings/NVDA"],
    ["earnings-premarket", {}, "/api/earnings/premarket"],
    ["earnings-afterhours", {}, "/api/earnings/afterhours"],
    ["shorts-volume", { ticker: "NVDA" }, "/api/shorts/NVDA/volume-and-ratio"],
    ["short-interest", { ticker: "NVDA" }, "/api/shorts/NVDA/interest-float/v2"],
    ["insider-flow", { ticker: "NVDA" }, "/api/insider/NVDA/ticker-flow"],
    ["ownership", { ticker: "NVDA" }, "/api/institution/NVDA/ownership"],
    ["profile", { ticker: "NVDA" }, "/api/companies/NVDA/profile"],
    ["earnings-estimates", { ticker: "NVDA" }, "/api/companies/NVDA/earnings-estimates"],
    ["contract-historic", { id: "NVDA261218C00200000" }, "/api/option-contract/NVDA261218C00200000/historic"],
    ["sector-tide", { sector: "Consumer Cyclical" }, "/api/market/Consumer%20Cyclical/sector-tide"],
    ["etf-tide", { ticker: "SPY" }, "/api/market/SPY/etf-tide"],
    ["etf-holdings", { ticker: "QQQ" }, "/api/etfs/QQQ/holdings"],
    ["etf-in-outflow", { ticker: "SPY" }, "/api/etfs/SPY/in-outflow"],
    ["group-flow-greek", { flow_group: "mag7" }, "/api/group-flow/mag7/greek-flow"],
    ["politician-holders", { ticker: "NVDA" }, "/api/politician-portfolios/holders/NVDA"],
    ["treasury-yield", {}, "/api/economy/treasury-yield"],
    ["screener-stocks", {}, "/api/screener/stocks"],
    ["short-screener", {}, "/api/short_screener"],
    ["flow-alerts", {}, "/api/option-trades/flow-alerts"],
    ["news", {}, "/api/news/headlines"],
    ["market-tide", {}, "/api/market/market-tide"],
  ]) eq(pathFor(id, params), old, `${id} builds the path the call sites spelled by hand`);
  throwsLike(() => pathFor("stock-state"), /ticker is missing/, "a path parameter that is not given is refused, not left as a template");
  throwsLike(() => pathFor("stock-state", { ticker: "" }), /ticker is missing/, "and so is an empty one");
  throwsLike(() => pathFor("no-such-op"), /not in the registry/, "an unknown id is refused");
  throwsLike(() => opById(undefined), /not in the registry/, "and so is no id at all");
  eq(pathFor("stock-state", { ticker: "A/B" }), "/api/stock/A%2FB/stock-state", "a value is encoded as one path segment");
  ok(Object.isFrozen(OPS) && OPS.every((e) => Object.isFrozen(e) && (e.reads === null || Object.isFrozen(e.reads))), "the registry is frozen");

  eq(Object.hasOwn(JSON.parse(fs.readFileSync(probe.LIST_PATH, "utf8")), "reads"), false, "the probe list file carries no reads of its own");
  const derived = {};
  const liveOps = new Set(list.probes.filter((p) => p.tier !== "planned").map((p) => p.op));
  for (const e of OPS) if (e.reads && e.reads.length && liveOps.has(e.op)) derived[e.op] = [...e.reads];
  deep(list.reads, derived, "THE PROBE DERIVES ITS STRICT READ LIST FROM THE REGISTRY: loadList returns exactly the registry's reads");
  eq(Object.keys(list.reads).length, 116, "for the 116 operations whose fields the code reads: the sixteen event-risk reads, the 37 macro and private-markets reads, the Flow Lab's reads (the per-strike and per-expiry flow and the off-exchange levels among them, the recent flows read and the exact stock levels retired), the five fund reads and the eleven volatility desk reads among them, the two unschemed volatility reads aside");
  deep(probe.SESSION_PROBE.path, pathFor("ohlc-1d", { ticker: "SPY" }), "and the session probe is the registry's daily candle for SPY");
  eq(probe.SESSION_PROBE.op, opById("ohlc-1d").op, "under the spec's operation");

  const wrangler = fs.readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  const limiterBlock = /\[\[ratelimits\]\]\s*name = "UW_ONDEMAND"\s*namespace_id = "\d+"\s*simple = \{ limit = (\d+), period = (\d+) \}/.exec(wrangler);
  ok(limiterBlock, "wrangler.toml declares UW_ONDEMAND");
  eq(BUDGETS.ondemand.binding, "UW_ONDEMAND", "BUDGETS names the on-demand binding");
  eq(BUDGETS.ondemand.limit, Number(limiterBlock[1]), "BUDGETS: the on-demand limit is wrangler.toml's");
  eq(BUDGETS.ondemand.periodS, Number(limiterBlock[2]), "and its period");
  eq(BUDGETS.nightly.minDelayMs, NIGHTLY_RATE.minDelayMs, "BUDGETS: the nightly's floor delay is the pipeline's");
  eq(BUDGETS.tier1.callsPerTick, LIVE_BUDGET.tier1Calls, "BUDGETS: Tier 1's calls a tick are the live registry's");
  eq(BUDGETS.funds.callsPerTick, LIVE_BUDGET.fundsCalls, "BUDGETS: the funds tick's calls are the live registry's");
  eq(BUDGETS.funds.fillMaxCalls, FUNDS_FILL.maxCalls, "BUDGETS: a reader's cold fill makes at most the funds module's two calls");
  eq(BUDGETS.funds.fillMarkerS, FUNDS_FILL.markerS, "and holds its outcome for the funds module's minute");
  eq(BUDGETS.tier2.paceMs, LIVE_BUDGET.tier2PaceMs, "BUDGETS: Tier 2's pace is the live registry's");
  eq(BUDGETS.tier2.perMinute, Math.floor(60000 / LIVE_BUDGET.tier2PaceMs), "and its calls a minute follow from the pace");
  eq(BUDGETS.tier2.maxCallsPerPass, LIVE_BUDGET.tier2MaxCalls, "BUDGETS: Tier 2's calls a pass are the live registry's");
  eq(BUDGETS.premarketNews.everyMin, PREMARKET_NEWS.everyMin, "BUDGETS: the pre-market news cadence is the Worker's");
  eq(BUDGETS.premarketNews.callsPerFiring, PREMARKET_NEWS.callsPerFiring, "and its calls a firing");
  eq(BUDGETS.premarketNews.maxFiringsPerDay, PREMARKET_NEWS.maxFiringsPerDay, "and its firings a day");
  eq(BUDGETS.voldesk.maxCalls, CALL_COST.voldesk, "BUDGETS: the Vol desk's calls a night are the pipeline's CALL_COST.voldesk");
  eq(BUDGETS.voldesk.maxCalls, VD.marketCalls(VD.VOLAUDIT_CAP).max, "and follow from 17 market calls and eight a name over the four funds and the rotation cap");
  eq(BUDGETS.voldesk.perName, VD.AUDIT_CALLS_PER_NAME, "BUDGETS: eight reads a name");
  eq(BUDGETS.voldesk.marketCalls, VD.MARKET_CALLS, "and seventeen market-level reads");
  eq(BUDGETS.voldesk.names, VD.FUND_TICKERS.length + VD.VOLAUDIT_CAP, "and the four funds plus the rotation cap of names");
  eq(BUDGETS.rail.perMinute, RT_LIMITS.callsPerMinute, "BUDGETS: the rail's calls a minute are the hub's");
  const flowlabServer = await import("../server/flowlab.js");
  const flowlabLeg = await import("../scripts/flows-legs/flowlab.mjs");
  deep({ ...BUDGETS.flowlab.memberCallsPerRead }, { ...flowlabServer.FLOWLAB_CALLS }, "BUDGETS: the Flow Lab's calls a member read are the server module's");
  eq(BUDGETS.flowlab.nightlyMax, flowlabLeg.NIGHTLY_MAX, "BUDGETS: the Flow Lab's nightly ceiling is the leg's");
  eq(Object.values(flowlabLeg.SECTION_COST).reduce((a, b) => a + b, 0) - flowlabLeg.SECTION_COST.analytics, 30, "and the sections it runs with the analytics switch off cost 30 calls, under the ceiling");
  ok(Object.hasOwn(PLAN, PLAN.selected) && PLAN.selected === "observed", "PLAN selects the observed key, whose per-minute line is the vendor's header value");
  eq(PLAN.observed.perMinute, 1000000, "x-uw-req-per-minute-remaining as measured on 2026-10-04");
  eq(PLAN.startup.perMinute, 500, "the Startup plan's documented minute line");
  eq(PLAN.startup.perDay, 80000, "and its day line");

  const entitled = list.entitlement;
  deep(entitled.slice().sort(), ["/api/option-trades", "/api/stock/{ticker}/volatility/context"],
    "ENTITLEMENT: the order-flow and volatility-context routes are asked, not assumed; the quote became a used read with the event-risk package and the futures stats with the macro package, the unusual congressional trades became a planned read, the lit-flow, strike-flow and stock price-level routes moved to used when the Flow Lab began to read them, and the trade-stance ranking when the volatility desk did");
  deep(list.probes.filter((p) => p.op === "/api/stock/{ticker}/flow-recent" || p.op === "/api/stock/{ticker}/stock-volume-price-levels").map((p) => p.id), [],
    "RETIRED: the per-name recent flow and the stock volume levels the Flow Lab stopped reading are not probed, since no code reads them");
  ok(!OPS.some((e) => e.op === "/api/stock/{ticker}/flow-recent" || e.op === "/api/stock/{ticker}/stock-volume-price-levels"), "and not registered; docs/vendor-coverage.md says why");
  const tickers = ["AAPL", "NVDA"];
  const expanded = probe.expandProbes(list, tickers);
  const asked = expanded.filter((p) => entitled.includes(p.op)).map((p) => p.id);
  deep(asked, ["option-trades:AAPL", "option-trades:NVDA", "volatility-context:AAPL", "volatility-context:NVDA"],
    "each per-name route is asked for AAPL and NVDA");
  ok(expanded.filter((p) => entitled.includes(p.op)).every((p) => p.entitlement && !p.gated),
    "and each carries the entitlement mark into its run");
  eq(expanded.length + 1, 302, "a weekly strict run is 301 list calls plus the session call: the 22 the event-risk reads added, the volatility desk's and the Flow Lab's probes beside the positioning package's planned ones, five of them per name for AAPL and NVDA, and the 36 macro and private-markets operations, each once");
  ok(list.enums["/api/option-trades"].report_flags.includes("intermarket_sweep") &&
     list.enums["/api/option-trades"].upstream_condition_detail.includes("isoi"),
    "the sweep question is asked of both encodings the spec documents: report_flags and the OPRA code isoi");
  deep(Object.keys(list.enums["/api/lit-flow/{ticker}"]), ["trade_code", "sale_cond_codes", "ext_hour_sold_codes", "trade_settlement"],
    "and every enum the spec documents on a lit print is counted");
}

{
  deep(probe.dateTokens(SESSION), {
    date: "2026-09-22", "next-session": "2026-09-23", weekly: "2026-09-25",
    monthly: "2026-10-16", monthly2: "2026-11-20", "gold-front": "GCZ6",
  }, "one session date yields the weekly, the two monthlies, the next session and the front gold contract");
  for (const [day, want, why] of [
    ["2026-10-05", "GCZ6", "in October the front gold contract is December's, the one the list named by hand"],
    ["2026-11-20", "GCZ6", "ten days before December's first notice day it is still December"],
    ["2026-11-25", "GCZ6", "five days before the first notice day (Monday 2026-11-30) it is still December"],
    ["2026-11-26", "GCG7", "four days before it, the probe rolls to February"],
    ["2026-12-29", "GCG7", "so the probe never asks for GCZ6 once it has expired around 2026-12-29"],
    ["2027-01-26", "GCJ7", "February's notice day (Friday 2027-01-29) is three days out, so April"],
    ["2027-06-30", "GCQ7", "June delivered, August is the front"],
    ["2029-07-10", "GCQ9", "the year digit is the year's last digit"],
  ]) eq(probe.goldFront(day), want, `GOLD ROLL ${day}: ${why}`);
  eq(probe.lastWeekdayOf(2027, 1), "2027-01-29", "the first notice day is the last weekday of the month before delivery");
  eq(probe.lastWeekdayOf(2026, 5), "2026-05-29", "a month ending on a Sunday steps back to its Friday");
  eq(probe.thirdFriday(2026, 10), "2026-10-16", "third Friday of a month starting on Thursday");
  eq(probe.thirdFriday(2026, 5), "2026-05-15", "third Friday of a month starting on Friday");
  eq(probe.thirdFriday(2025, 4), "2025-04-18", "third Friday of a month starting on Tuesday");
  eq(probe.monthlyAtLeast("2026-10-02", 14), "2026-10-16", "exactly fourteen days out still counts");
  eq(probe.monthlyAtLeast("2026-10-03", 14), "2026-11-20", "thirteen days out rolls to the next monthly");
  eq(probe.fridayAfter("2026-09-25"), "2026-10-02", "the weekly after a Friday session is the next Friday");
  eq(probe.nextWeekday("2026-09-25"), "2026-09-28", "the session after a Friday is the Monday");
  eq(probe.addDays(SESSION, -365), "2025-09-22", "a year back is calendar days, not sessions");

  const guess = (iso) => probe.sessionGuess(new Date(iso));
  eq(guess("2026-09-22T19:59:00Z"), "2026-09-21", "15:59 Eastern: today is not complete yet");
  eq(guess("2026-09-22T20:00:00Z"), "2026-09-22", "16:00 Eastern: today is complete");
  eq(guess("2026-09-23T02:00:00Z"), "2026-09-22", "22:00 Eastern is still the Eastern day, not the UTC one");
  eq(guess("2026-09-26T18:00:00Z"), "2026-09-25", "a Saturday reads Friday");
  eq(guess("2026-09-28T13:00:00Z"), "2026-09-25", "Monday before the open reads Friday");
  eq(guess("2026-12-15T20:30:00Z"), "2026-12-14", "15:30 EST in winter is before the close");
  eq(guess("2026-12-15T21:00:00Z"), "2026-12-15", "16:00 EST in winter is the close");

  const candles = [{ start_time: "2026-09-21T13:30:00Z" }, { start_time: "2026-09-22T13:30:00Z" }];
  eq(probe.sessionFromCandles(candles, new Date("2026-09-22T19:00:00Z")), "2026-09-21",
     "an intraday candle for today is not a complete session");
  eq(probe.sessionFromCandles(candles, new Date("2026-09-22T20:05:00Z")), "2026-09-22",
     "after the close today's candle is the session");
  eq(probe.sessionFromCandles([...candles].reverse(), new Date("2026-09-23T13:32:00Z")), "2026-09-22",
     "row order does not matter");
  eq(probe.sessionFromCandles([{ date: "2026-09-18" }], new Date("2026-09-23T13:32:00Z")), "2026-09-18",
     "a candle dated only by `date` is read like the pipeline reads it");
  eq(probe.sessionFromCandles([], new Date()), null, "no candles, no session");
}

{
  const tickers = ["AAPL", "NVDA"];
  const dates = probe.dateTokens(SESSION);
  const all = probe.expandProbes(list, tickers).map((p) => probe.finalizeProbe(p, dates));
  const url = (id) => {
    const p = all.find((x) => x.id === id);
    assert.ok(p, `probe ${id} exists`);
    return probe.buildUrl(probe.DEFAULT_BASE, p.path, p.query);
  };
  for (const p of all) {
    const left = (p.path + JSON.stringify(p.query)).match(/\{[A-Za-z0-9-]+\}/g) || [];
    deep(left, Object.keys(p.bind).map((n) => `{${n}}`),
         `${p.id}: every token is filled except the ones bound at run time`);
  }
  const perTicker = new Map();
  for (const p of all.filter((x) => x.ticker)) perTicker.set(p.base, (perTicker.get(p.base) || 0) + 1);
  ok([...perTicker.values()].every((n) => n === tickers.length), "every per-name probe runs once per ticker");
  eq(new Set(all.map((p) => p.id)).size, all.length, "expanded ids are unique");

  eq(url("spot-exposures-expiry-strike:AAPL"),
     "https://api.unusualwhales.com/api/stock/AAPL/spot-exposures/expiry-strike?expirations%5B%5D=2026-09-25" +
     "&expirations%5B%5D=2026-10-16&expirations%5B%5D=2026-11-20&date=2026-09-22&limit=500",
     "an array parameter is sent as repeated keys, as the pipeline sends it");
  ok(url("screener-tickers").includes("ticker=AAPL%2CNVDA"), "a batch probe carries the whole ticker list once");
  ok(url("insider-transactions").includes("start_date=2026-06-22&end_date=2026-09-22"), "a quarter back");
  ok(url("shorts-data:NVDA").endsWith("/api/shorts/NVDA/data?newer_than=2026-09-15"), "a week back");
  ok(url("etf-flow-spy").includes("start_date=2025-09-22"), "a year back");
  ok(url("earnings-premarket").includes("date=2026-09-23"), "premarket reads the next session");
  ok(url("multi-leg-session").includes("newer_than=2026-09-22T14%3A30%3A00Z"),
     "a timestamp token fills inside a longer string");
  ok(url("rr-skew-25:AAPL").includes("expiry=2026-10-16&delta=25") &&
     url("rr-skew-025:AAPL").includes("delta=0.25"), "both readings of the ambiguous delta are sent");
  eq(all.find((p) => p.id === "contract-historic:NVDA").bind.symbol.from, "option-contracts:NVDA",
     "a bound value comes from the same ticker's source probe");

  const picked = probe.selectProbes(probe.expandProbes(list, tickers), "contract-historic").map((p) => p.id);
  deep(picked, ["option-contracts:AAPL", "option-contracts:NVDA", "contract-historic:AAPL", "contract-historic:NVDA"],
       "a filtered probe pulls in the probe its bound value comes from, in list order");
  deep(probe.selectProbes(probe.expandProbes(list, tickers), " max-pain:nvda , sector-etfs").map((p) => p.id),
       ["max-pain:NVDA", "sector-etfs"], "the filter is case-blind, comma-separated and matches expanded ids");
  eq(probe.needsSession(probe.selectProbes(probe.expandProbes(list, tickers), "seasonality")), false,
     "an undated probe needs no session");
  eq(probe.needsSession(probe.selectProbes(probe.expandProbes(list, tickers), "greek-flow")), true,
     "a dated probe needs one");
}

{
  eq(probe.buildUrl("https://x.test", "/api/a", { a: "", b: null, c: undefined, d: "1", e: ["x", "", null, "y"], f: 0 }),
     "https://x.test/api/a?d=1&e=x&e=y&f=0", "empty values are skipped, zero is kept, arrays repeat");
  deep(probe.vendorHeaders("K"), { Authorization: "Bearer K", Accept: "application/json" },
       "the probe sends exactly the pipeline's two feed headers");

  const src = nightlySource();
  const baseLine = /const BASE_INFO = vendorBaseInfo\(process\.env\.(\w+)\);/.exec(src);
  ok(baseLine, "the pipeline still names its feed base URL once, through the feed core's allow-list");
  eq(baseLine[1], probe.BASE_ENV, "the probe honours the pipeline's base-URL override");
  eq(VENDOR_BASE_DEFAULT, probe.DEFAULT_BASE, "and the probe defaults to the core's feed host, which the pipeline uses for an unset base");
  const uwBody = slice(src, "async function uw(", "\n}\n");
  ok(uwBody.length > 0, "the pipeline's feed helper is still uw()");
  ok(/Authorization:\s*"Bearer "\s*\+\s*process\.env\.UW_API_KEY/.test(uwBody),
     "the pipeline authenticates with the same Bearer header the probe sends");
  ok(/Accept:\s*"application\/json"/.test(uwBody), "and asks for the same content type");
  ok(!/User-Agent/i.test(uwBody),
     "and sets no User-Agent, so the probe sets none either: the feed sees the runtime default from both");
  ok(/url\.searchParams\.append\(k, String\(item\)\)/.test(uwBody) &&
     /url\.searchParams\.set\(k, String\(v\)\)/.test(uwBody),
     "the pipeline builds arrays and scalars into the query the way buildUrl does");
}

{
  const redact = probe.makeRedactor(KEY);
  eq(redact(`x ${KEY} y ${KEY}`), `x ${probe.REDACTED} y ${probe.REDACTED}`, "every occurrence is redacted");
  eq(redact("Authorization: Bearer abc.def-123"), `Authorization: Bearer ${probe.REDACTED}`,
     "any bearer credential is redacted, the key or not");
  eq(probe.makeRedactor("")("abc"), "abc", "an empty secret redacts nothing and mangles nothing");
  const odd = 'k"e\\y/with?quote&0123456789';
  const r2 = probe.makeRedactor(odd);
  for (const form of [odd, JSON.stringify(odd).slice(1, -1), encodeURIComponent(odd)]) {
    ok(!r2(`<${form}>`).includes(form), `the ${form === odd ? "raw" : "escaped"} form of the key is redacted`);
  }

  const row = { pad: "x".repeat(670), echo: KEY, px: "187.25" };
  const analysed = probe.analyse({ id: "s", tier: "used", op: "/x", expect: null },
    { url: "https://x.test/s", status: 200, ms: 1, text: JSON.stringify({ data: [row] }) }, redact);
  ok(!("sample" in analysed) && probe.SAMPLE_CHARS === undefined, "no sample row is kept or printed: the log is public");
  const printed = probe.renderBlock(analysed).join("\n");
  ok(!printed.includes("187.25") && !printed.includes("xxxx") && !printed.includes(KEY.slice(0, 8)),
     "so neither a feed value nor the key reaches the block");
  eq(probe.vendorError({ rows: [{ px: "187.25" }], n: 3 }, "", redact), "body {rows:[1],n:num}",
     "an error body with no message is described by its shape, not printed");
}

{
  for (const [v, want] of [["1.25", true], ["-0.5", true], [".5", true], ["2.5e6", true], ["1e-3", true],
    [" 12 ", true], ["", false], ["1,000", false], ["NaN", false], ["Infinity", false], ["0x10", false],
    ["2026-09-22", false], [12, false]]) {
    eq(probe.isNumericString(v), want, `${JSON.stringify(v)} ${want ? "is" : "is not"} a numeric string`);
  }
  const rows = [
    { a: "1.25", b: 3, c: null, d: "2026-09-22", e: "2.5e6", f: "", g: true, h: { x: 1 }, i: [1] },
    { a: "abc", b: 4, c: "7" },
    { a: "-0.5", b: 5, c: 1 },
    { a: "3", b: 6 },
    { a: ".5", b: 7 },
    { a: "9", b: 8, late: 1 },
  ];
  const u = probe.unionKeys(rows);
  eq(u.sampled, 6, "every row is typed, up to the 500 a probe asks for, so a fill count means something");
  eq(probe.unionKeys(rows, 5).sampled, 5, "and the cap holds");
  deep(u.fields.map((f) => probe.formatField(f, u.objects)),
       ["a:str#|str", "b:num", "c:null|str#|num?(2/6)", "d:str?(1/6)", "e:str#?(1/6)", "f:str?(0/6)", "g:bool?(1/6)",
        "h:obj?(1/6)", "i:arr?(1/6)", "late:num?(1/6)"],
       "each key carries every JS type seen, str# for a number sent as a string, ? when some rows lack it, and " +
         "(n/m) when only n of m rows fill it: null, an empty string and an empty list are not filled");
  deep(probe.unionKeys(["A", "B", 3]).scalars, ["str", "num"], "scalar rows are typed as values");
}

{
  const cases = [
    [{ data: [{ a: 1 }], date: "2026-09-22" }, "data[]", 1, "{data:[1],date:str}"],
    [[{ a: 1 }, { a: 2 }], "[]", 2, "[2]"],
    [{ si: [{ x: 1 }] }, "si[]", 1, "{si:[1]}"],
    [{ chains: [{ x: 1 }], ticker: "AAPL" }, "chains[]", 1, "{chains:[1],ticker:str}"],
    [{ data: { latest: { v: 1, w: 2 }, history: [{ d: 1 }, { d: 2 }] } }, "data.history[]", 2,
     "{data:{latest:{2},history:[2]}}"],
    [{ data: { call_wall: "250", put_wall: "200" } }, "data", 1, "{data:{2}}"],
    [{ alert: { id: "x" }, has_more: false, trades: [{ p: 1 }] }, "trades[]", 1,
     "{alert:{id:str},has_more:bool,trades:[1]}"],
    [{ data: [] }, "data[]", 0, "{data:[0]}"],
    [{ call_wall: "250" }, "$", 1, "{1}"],
    [null, "none", 0, "null"],
  ];
  for (const [body, label, count, shape] of cases) {
    const located = probe.locateRows(body);
    eq(probe.rowsLabel(located), label, `${JSON.stringify(body)}: rows are found at ${label}`);
    eq(located.rows.length, count, `${JSON.stringify(body)}: ${count} rows`);
    eq(probe.envelopeShape(body, located), shape, `${JSON.stringify(body)}: envelope ${shape}`);
  }
  const labels = (body) => probe.fieldSets(body).map((s) => s.label);
  deep(labels({ data: { latest: { v: 1 }, history: [{ d: 1 }] } }), ["data.history[]", "data.latest"],
       "an object beside the rows is typed too, so {latest, history} shows both halves");
  deep(labels({ data: [{ group: "all", data: [{ t: 1, v: "2" }] }] }), ["data[]", "data[].data[]"],
       "rows nested inside rows are typed one level down");
  deep(labels({ alert: { id: "x" }, trades: [{ p: 1 }] }), ["trades[]", "alert"],
       "the flow-alert shape types its alert and its trades");

  const expect = ["call_gex", "put_gex", "expiry"];
  const body = { data: [{ call_gamma: "1.5", put_gex: "-2", expiry: "2026-10-16" }] };
  const analysed = probe.analyse({ id: "g", tier: "used", op: "/g", expect },
    { url: "https://x.test/g", status: 200, ms: 1, text: JSON.stringify(body) }, probe.makeRedactor(KEY));
  deep(analysed.spec.unseen, ["call_gex"], "a documented name the live rows do not carry is reported unseen");
  deep(analysed.spec.undocumented, ["call_gamma"], "and the name they carry instead is reported undocumented");
  eq(analysed.cls, "ok", "a body with rows is ok");
  const empty = probe.analyse({ id: "e", tier: "used", op: "/e", expect: null },
    { url: "https://x.test/e", status: 200, ms: 1, text: '{"data":[],"date":"2026-09-22"}' }, probe.makeRedactor(KEY));
  eq(empty.cls, "empty", "a 200 with no rows is empty, not ok");
  const half = probe.analyse({ id: "h", tier: "used", op: "/h", expect: null },
    { url: "https://x.test/h", status: 200, ms: 1, text: '{"data":{"latest":{"v":1},"history":[]}}' }, probe.makeRedactor(KEY));
  eq(half.cls, "ok", "an empty history beside a filled latest is not empty");
  const text = probe.analyse({ id: "t", tier: "used", op: "/t", expect: null },
    { url: "https://x.test/t", status: 200, ms: 1, text: "<html>" }, probe.makeRedactor(KEY));
  eq(text.cls, "empty", "a 200 that is not JSON counts as empty");

  const csv = "ticker,price,size\nAAPL,187.25,400\nNVDA,121.10,900\n";
  const csvResult = probe.analyse({ id: "c", tier: "2", op: "/c", expect: null },
    { url: "https://x.test/c", status: 200, ms: 1, bytes: csv.length, text: csv }, probe.makeRedactor(KEY));
  const csvBlock = probe.renderBlock(csvResult).join("\n");
  for (const value of ["AAPL", "187.25", "400", "121.10", "900", "ticker,price"]) {
    ok(!csvBlock.includes(value), `NOT JSON: a 200 CSV body's ${value} reaches no printed line`);
  }
  ok(csvBlock.includes(`body ${csv.length} B, not JSON: no part of it is printed`),
    "a 2xx body that does not parse is described by its size alone");
  const page = probe.analyse({ id: "p", tier: "2", op: "/p", expect: null },
    { url: "https://x.test/p", status: 502, ms: 1, text: "<html>Bad gateway</html>" }, probe.makeRedactor(KEY));
  ok(probe.renderBlock(page).join("\n").includes("error <html>Bad gateway</html>"),
    "while a non-2xx error page is still clipped into the block, since it is the feed's own error and not its data");

  const keyed = { data: { "187.50": 1200, "190.00": 800, as_of: "2026-09-22" } };
  const keyedResult = probe.analyse({ id: "k", tier: "2", op: "/k", expect: null },
    { url: "https://x.test/k", status: 200, ms: 1, text: JSON.stringify(keyed) }, probe.makeRedactor(KEY));
  const keyedBlock = probe.renderBlock(keyedResult).join("\n");
  ok(!keyedBlock.includes("187.50") && !keyedBlock.includes("190.00") && !keyedBlock.includes("1200"),
    "VALUE KEYS: a body keyed by price prints no price, as a field name or in the envelope");
  ok(keyedBlock.includes("<2 value-shaped keys>") && keyedBlock.includes("as_of:str"),
    "the value-shaped keys are counted and the named keys beside them still typed");
  const onlyValues = probe.analyse({ id: "v", tier: "2", op: "/v", expect: null },
    { url: "https://x.test/v", status: 200, ms: 1, text: JSON.stringify({ data: { "187.50": 1200 } }) }, probe.makeRedactor(KEY));
  eq(onlyValues.cls, "ok", "a body keyed by values alone still arrived: it is ok, not empty");
  ok(probe.renderBlock(onlyValues).includes("   spec not compared: the list holds no documented names for this operation"),
    "an operation with no expect list says the list holds none, not that the spec documents no shape");
  const leaky = [
    [{ data: { "2026-10-02": { close: "187.50" }, "2026-10-03": { close: "188.10" } } },
      "data.<2 value-shaped keys>", "a body keyed by date under data folds its rows into one set"],
    [{ "2026-10-02": [{ close: "1" }], meta: 1 }, "<value-shaped key>[]", "rows found under a date are located without naming it"],
    [{ data: { "2026-10-02": [{ close: "1" }] } }, "data.<value-shaped key>[]", "and so are rows under a date inside data"],
    [{ data: [{ close: "1", AAPL261016C00200000: { bid: "1.2" } }] }, "data[].<1 value-shaped key>",
      "an object under a contract inside a row is typed under a counted label"],
    [{ data: [{ close: "1", "2026-10-02": [{ bid: "1.2" }] }] }, "data[].<1 value-shaped key>[]",
      "rows under a date inside a row are typed under a counted label"],
    [{ data: [{ close: "1" }], "187.50": { size: 3 } }, "<1 value-shaped key>", "an envelope object under a price is typed under a counted label"],
  ];
  for (const [body, label, why] of leaky) {
    const result = probe.analyse({ id: "l", tier: "2", op: "/l", expect: ["close"] },
      { url: "https://x.test/l", status: 200, ms: 1, text: JSON.stringify(body) }, probe.makeRedactor(KEY));
    const printed = probe.renderBlock(result);
    ok(printedLabels(printed).includes(label), `LABELS: ${why} (${label})`);
    const leaked = printed.filter((l) => ["2026-10-02", "2026-10-03", "187.50", "188.10", "AAPL261016C00200000"].some((v) => l.includes(v)));
    deep(leaked, [], `LABELS: ${JSON.stringify(body)} prints no date, price or contract as a set or row label`);
    deep(printedLabels(printed).filter((l) => DIGIT_RUN.test(l)), [], `LABELS: no printed label of ${JSON.stringify(body)} has four digits in a row`);
  }
  deep(probe.fieldSets({ data: { AAPL: { close: "1" }, "2026-10-02": { close: "2" }, "2026-10-03": { close: "3" } }, x: { a: 1 } })
    .map((s) => s.label), ["data", "x", "data.AAPL", "data.<2 value-shaped keys>"],
    "a name-shaped key keeps its own set, and the value-shaped keys beside it share one counted set");
  const specOps = new Set([...fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8")
    .matchAll(/^ {2}(\/api\/[^\s:]+):$/gm)].map((m) => m[1]));
  deep(list.entitlement.filter((op) => specOps.has(op) && !list.expect[op]), [],
    "EXPECT: every entitlement operation the committed spec documents has its documented names listed, so a missing one is named UNSEEN");
  ok(list.expect["/api/lit-flow/{ticker}"].includes("nbbo_bid_quantity") && list.expect["/api/option-trades"].includes("report_flags"),
    "among them the NBBO sizes P2-35 asks about and the report flags C-26 asks about");
  ok(Object.keys(list.reads).every((op) => !list.entitlement.includes(op)),
    "and none of them is in reads: their drift is informational, never a strict failure");
  eq(probe.envelopeShape({ data: [{ a: 1 }], levels: { "187.50": 1, "190.00": 2 }, "2026-09-22": 3 }),
    "{data:[1],levels:{<2 value-shaped keys>},<1 value-shaped key>}",
    "the envelope collapses them the same way");
  eq(probe.vendorError({ errors: { "AAPL261016C00200000": "bad" }, rows: [] }, "", probe.makeRedactor(KEY)),
    "body {errors:{<1 value-shaped key>},rows:[0]}",
    "and so does an error body described by its shape, where a key with a run of four digits (a contract, a date) counts as a value");
  ok(["implied_move_365", "macd_12_26_9", "rv_1d_last_12q", "eps_growth_16q", "call_gex"].every(probe.isNameShaped) &&
     !["187.50", "AAPL261016C00200000", "2026-09-22", "x-y"].some(probe.isNameShaped),
    "the spec's own digit-bearing names stay names (none of its 945 property names has four digits in a row)");
}

{
  eq(probe.retryAfterMs("2", 1), 2000, "Retry-After in seconds is honoured");
  eq(probe.retryAfterMs("120", 1), probe.MAX_RETRY_AFTER_MS, "and capped");
  eq(probe.retryAfterMs(null, 1), 2000, "absent, the wait doubles per attempt");
  eq(probe.retryAfterMs(null, 2), 4000, "and doubles again");
  eq(probe.retryAfterMs("Wed, 21 Oct 2026 07:28:00 GMT", 1), 2000, "a date form falls back to the doubling");

  const wrapped = probe.wrapLabelled("   limits ", Array.from({ length: 12 }, (_, i) => `x-uw-counter-${i}=${i}`), 60);
  ok(wrapped.length > 1 && wrapped[0].startsWith("   limits x-uw-counter-0=0"), "a long row wraps");
  ok(wrapped.slice(1).every((l) => l.startsWith(" ".repeat("   limits ".length)) && !l.includes("limits")),
     "and its continuation lines are indented under the first token, not labelled again");
  eq(probe.wrapLabelled("   ok      14  ", [])[0], "   ok      14", "an empty row keeps its label and drops the gap");

  let t = 0;
  const pace = probe.makePacer(probe.MIN_GAP_MS, { now: () => t, sleep: async (ms) => { t += ms; } });
  const starts = [];
  await pace(); starts.push(t);
  await pace(); starts.push(t);
  t += 400;
  await pace(); starts.push(t);
  deep(starts, [0, 250, 650], "call starts are at least 250 ms apart, and a slow call is not charged twice");
}

function fakeHeaders(entries) {
  return new Headers(entries);
}

function fakeVendor({ clockStep = 40 } = {}) {
  const state = { t: 0, calls: [], sleeps: [], tideAttempts: 0 };
  const reply = (status, body, headers = {}) => ({
    status,
    headers: fakeHeaders({ "content-type": "application/json", ...headers }),
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  });
  state.fetch = async (url, init) => {
    state.calls.push({ url, at: state.t, headers: init.headers });
    state.t += clockStep;
    const u = new URL(url);
    const p = u.pathname;
    if (p === "/api/stock/SPY/ohlc/1d") {
      return reply(200, { data: [{ start_time: "2026-09-21T13:30:00Z" }, { start_time: "2026-09-22T13:30:00Z" }] });
    }
    if (p.endsWith("/greek-flow")) {
      return reply(200, { data: [{ timestamp: "2026-09-22T14:00:00Z", dir_delta_flow: "12.5", echo: KEY }] }, {
        "x-ratelimit-remaining": "117",
        "x-uw-daily-req-count": "42",
        "x-ratelimit-debug": "y".repeat(60) + KEY,
        "x-echo-auth": "Bearer " + KEY,
      });
    }
    if (p === "/api/stock/AAPL/option-contracts") {
      return reply(200, { data: [
        { option_symbol: "AAPL261016C00250000", open_interest: 10 },
        { option_symbol: "AAPL261016C00200000", open_interest: "90000" },
      ] });
    }
    if (p === "/api/stock/NVDA/option-contracts") return reply(200, { data: [] });
    if (p.startsWith("/api/option-contract/")) return reply(200, { chains: [{ date: "2026-09-22", iv: "0.31" }] });
    if (p === "/api/volatility/vix-term-structure") {
      return reply(403, { code: "volatility_scope_required", message: "needs the volatility add-on" });
    }
    if (p === "/api/market/daily-report") return reply(500, `Internal error while reading token ${KEY}`);
    if (p === "/api/market/fda-calendar") throw new TypeError("fetch failed");
    if (p === "/api/market/market-tide") {
      state.tideAttempts += 1;
      if (state.tideAttempts === 1) return reply(429, { message: "slow down" }, { "retry-after": "2" });
      return reply(200, { data: [{ net_call_premium: "1", date: SESSION }] });
    }
    return reply(404, { message: "no route" });
  };
  state.now = () => state.t;
  state.sleep = async (ms) => { state.sleeps.push(ms); state.t += ms; };
  return state;
}

const mini = probe.validateList({
  version: 1,
  probes: [
    { id: "flow", tier: "used", op: "/api/stock/{ticker}/greek-flow", path: "/api/stock/{t}/greek-flow", query: { date: "{date}" } },
    { id: "chain", tier: "used", op: "/api/stock/{ticker}/option-contracts", path: "/api/stock/{t}/option-contracts", query: { limit: "500" } },
    { id: "historic", tier: "2", op: "/api/option-contract/{id}/historic", path: "/api/option-contract/{symbol}/historic",
      query: { limit: "60" }, bind: { symbol: { from: "chain", field: "option_symbol", maxBy: "open_interest" } } },
    { id: "gated", tier: "1", op: "/api/volatility/vix-term-structure", path: "/api/volatility/vix-term-structure" },
    { id: "broken", tier: "1", op: "/api/market/daily-report", path: "/api/market/daily-report", query: { date: "{date}" } },
    { id: "offline", tier: "2", op: "/api/market/fda-calendar", path: "/api/market/fda-calendar" },
    { id: "limited", tier: "used", op: "/api/market/market-tide", path: "/api/market/market-tide", query: { date: "{date}" } },
  ],
  expect: {
    "/api/stock/{ticker}/greek-flow": ["timestamp", "dir_delta_flow", "call_gex"],
    "/api/stock/{ticker}/option-contracts": ["option_symbol", "open_interest"],
  },
});

for (const hostile of ["https://evil.example", "https://api.unusualwhales.com.evil.example", "https://user:pw@api.unusualwhales.com", "https://api.unusualwhales.com/x", "ftp://127.0.0.1", "http://127.0.0.2:9"]) {
  const vendor = fakeVendor();
  let refused = null;
  try {
    await probe.runProbe({ key: KEY, base: hostile, tickers: ["AAPL"], filter: "", list: mini },
      { fetch: vendor.fetch, log: () => {}, now: vendor.now, sleep: vendor.sleep, clock: () => new Date("2026-09-23T13:32:00Z") });
  } catch (error) {
    refused = error;
  }
  ok(refused instanceof probe.UsageError, `the probe refuses the base ${hostile} before any call`);
  eq(vendor.calls ? vendor.calls.length : 0, 0, `and sends the key nowhere for ${hostile}`);
}

{
  const vendorModule = new URL("../scripts/flows-nightly/vendor.mjs", import.meta.url).href;
  for (const [base, loads] of [["https://evil.example", false], ["https://user:pw@api.unusualwhales.com", false], ["http://127.0.0.1:9", true], ["https://vendor.test", true], ["", true]]) {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(vendorModule)})`],
      { env: { ...process.env, FLOWS_UW_BASE_URL: base }, encoding: "utf8" });
    ok((child.status === 0) === loads, `the nightly's feed client ${loads ? "loads" : "refuses to load"} with a feed base of ${JSON.stringify(base)}`);
  }
}

{
  const vendor = fakeVendor();
  const lines = [];
  const run = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL", "NVDA"], filter: "", list: mini },
    { fetch: vendor.fetch, log: (line) => lines.push(line), now: vendor.now, sleep: vendor.sleep,
      clock: () => new Date("2026-09-23T13:32:00Z") });
  const out = lines.join("\n");

  for (const line of lines) {
    assert.ok(!line.includes(KEY), `a printed line carries the key: ${line}`);
    assert.ok(!line.includes(KEY.slice(0, 12)), `a printed line carries part of the key: ${line}`);
  }
  checks++;
  ok(lines.length > 20, "and the run printed enough lines for that to mean something");
  ok(!/x-echo-auth=/.test(out), "a header that is not a rate-limit header never has its value printed");
  ok(out.includes("x-ratelimit-remaining=117") && out.includes("x-uw-daily-req-count=42"),
     "rate-limit headers are printed, including the feed's own x-uw- counters");
  ok(out.includes(`x-ratelimit-debug=${"y".repeat(60)}${probe.REDACTED}`),
     "a rate-limit header value is redacted before its 80-character clip, so the clip cannot cut the key in half");

  for (const call of vendor.calls) {
    deep(call.headers, { Authorization: "Bearer " + KEY, Accept: "application/json" },
         "every call sends the pipeline's auth and accept headers and nothing else");
  }
  const gaps = vendor.calls.slice(1).map((c, i) => c.at - vendor.calls[i].at);
  ok(gaps.every((g) => g >= probe.MIN_GAP_MS), `calls are at least 250 ms apart (${gaps.join(", ")})`);

  eq(run.session, SESSION, "the session is the latest complete SPY daily candle");
  eq(vendor.calls[0].url, "https://vendor.test/api/stock/SPY/ohlc/1d?timeframe=1M",
     "the session is resolved first, with the call the pipeline makes for it");
  ok(vendor.calls.some((c) => c.url === "https://vendor.test/api/stock/AAPL/greek-flow?date=2026-09-22"),
     "dated probes read that session");
  ok(vendor.calls.some((c) => c.url === "https://vendor.test/api/option-contract/AAPL261016C00200000/historic?limit=60"),
     "the bound contract is the largest open interest, even when the feed sends it as a string");

  const cls = Object.fromEntries(run.results.map((r) => [r.id, r.cls]));
  deep(cls, {
    "session:SPY": "ok", "flow:AAPL": "ok", "flow:NVDA": "ok", "chain:AAPL": "ok", "chain:NVDA": "empty",
    "historic:AAPL": "ok", "historic:NVDA": "skipped", gated: "4xx", broken: "5xx", offline: "network", limited: "ok",
  }, "each probe lands in its class");
  eq(run.results.find((r) => r.id === "limited").limited, 1, "a 429 is retried and counted");
  ok(vendor.sleeps.includes(2000), "after waiting the Retry-After the feed asked for");
  eq(run.code, 0, "an informational run with failures still exits 0");

  ok(out.includes("spec 1 of 3 documented names UNSEEN"), "a documented name the feed did not send is flagged");
  ok(/^ {3}drift +2 {2}flow:AAPL \(1 unseen\) {2}flow:NVDA \(1 unseen\)$/m.test(out),
     "and the summary names every probe that drifted");
  ok(/== chain:NVDA[^\n]*\n(?: {3}[^\n]*\n)*? {3}spec unchecked: no rows arrived/.test(out) &&
     !/chain:NVDA \(\d+ unseen\)/.test(out),
     "an empty answer is not drift: no rows is not evidence that a name was renamed");
  ok(/== chain:AAPL[^\n]*\n(?: {3}[^\n]*\n)*? {3}spec all 2 documented names seen/.test(out),
     "a probe whose names all arrived says so");
  ok(/^ {3}4xx +1 {2}gated 403 volatility_scope_required$/m.test(out), "a plan refusal is summarised with its code");
  ok(out.includes("code=volatility_scope_required"), "and its block prints the feed's code");
  ok(/^ {3}skipped +1 {2}historic:NVDA \(no option_symbol from chain:NVDA\)$/m.test(out),
     "an unresolvable binding is skipped with its reason, not called with a hole in the path");
  ok(out.includes("envelope {chains:[1]}  rows 1 at chains[]"), "rows under chains are found and counted");
  ok(out.includes("fields data[]  3 keys over 1 of 1 sampled") &&
     out.includes("timestamp:str  dir_delta_flow:str#  echo:str"), "the key union is printed with types");
  ok(!out.includes("   sample "), "no sample row is printed");
  for (const value of ["12.5", "2026-09-22T14:00:00Z", "AAPL261016C00200000", "0.31", "90000"]) {
    ok(!out.includes(value), `the feed value ${value} reaches no printed line`);
  }
  ok(out.includes("GET /api/option-contract/{symbol}/historic?limit=60"),
     "a path filled from a feed row is printed with its template name, not the contract the feed sent");
  const names = ["timestamp", "dir_delta_flow", "echo", "option_symbol", "open_interest", "date", "iv", "net_call_premium", "start_time"];
  const valueAfterName = new RegExp(`\\b(${names.join("|")})"?\\s*[:=]\\s*"?[-+.]?\\d`);
  deep(lines.filter((l) => !l.startsWith("   GET ") && valueAfterName.test(l)), [],
    "VALUE-FREE: no printed line has a digit-bearing value after a field name (the request line prints our own query, " +
      "and the one feed value it could carry, a bound contract, is checked above)");
  deep(printedLabels(lines).filter((l) => DIGIT_RUN.test(l)), [],
    "VALUE-FREE: no fields, values or rows-at label carries a run of four digits (a date, a price, a contract)");
  ok(/^== summary {2}session 2026-09-22 {2}10 calls {2}1 x 429/m.test(out), "the summary counts calls and 429s");
  for (const cls of ["ok", "empty", "4xx", "5xx"]) {
    ok(new RegExp(`^ {3}${cls} +\\d+`, "m").test(out), `the summary always shows the ${cls} row`);
  }
}

{
  const vendor = fakeVendor();
  const auth = async (url, init) => {
    await vendor.fetch(url, init);
    return { status: 401, headers: new Headers(), text: async () => JSON.stringify({ reason: "malformed_token" }) };
  };
  const lines = [];
  const run = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL"], filter: "", list: mini },
    { fetch: auth, log: (l) => lines.push(l), now: vendor.now, sleep: vendor.sleep,
      clock: () => new Date("2026-09-23T13:32:00Z") });
  eq(run.code, 1, "when every call fails the key is broken, and the probe exits 1");
  ok(lines.some((l) => l.includes("reason=malformed_token")), "and prints the feed's reason");
  eq(run.session, SESSION, "a failed session probe falls back to the Eastern calendar");

  const echoed = [];
  await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL"], filter: `gated,${KEY}`, date: SESSION, list: mini },
    { fetch: vendor.fetch, log: (l) => echoed.push(l), now: vendor.now, sleep: vendor.sleep });
  ok(echoed.length > 3 && echoed.every((l) => !l.includes(KEY)) && echoed[0].includes(probe.REDACTED),
     "the printer redacts every line as it leaves, so text that never passed a field-level redaction is covered too");

  const offline = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL"], filter: "flow", date: SESSION, list: mini },
    { fetch: async () => { throw new TypeError("fetch failed"); }, log: () => {}, now: vendor.now, sleep: vendor.sleep });
  eq(offline.code, 1, "a run where nothing answered exits 1");
}

{
  const vendor = fakeVendor();
  const lines = [];
  await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL"], filter: "gated", list: mini },
    { fetch: vendor.fetch, log: (l) => lines.push(l), now: vendor.now, sleep: vendor.sleep,
      clock: () => new Date("2026-09-23T13:32:00Z") });
  deep(vendor.calls.map((c) => new URL(c.url).pathname), ["/api/volatility/vix-term-structure"],
       "an undated selection spends no call on resolving the session");

  const dry = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL", "NVDA"], filter: "", dryRun: true, date: SESSION, list: mini },
    { fetch: async () => { throw new Error("a dry run called the feed"); }, log: (l) => lines.push(l) });
  eq(dry.code, 0, "a dry run exits 0");
  ok(lines.some((l) => l === "flow:NVDA  [used]  GET https://vendor.test/api/stock/NVDA/greek-flow?date=2026-09-22"),
     "a dry run prints every URL");
  ok(lines.some((l) => l.includes("{symbol} = option_symbol of the max-open_interest row of chain:AAPL")),
     "and says where each bound value will come from");
  ok(lines.every((l) => !l.includes(KEY)), "and never the key");

  await assert.rejects(probe.runProbe({ key: "", tickers: ["AAPL"], list: mini }, { log: () => {} }),
    probe.UsageError, "a live run without a key is a usage error, not a run of 401s");
  await assert.rejects(probe.runProbe({ key: KEY, dryRun: true, tickers: ["AAPL"], filter: "zzz", list: mini }, { log: () => {} }),
    /no probe matches/, "a filter that selects nothing is a usage error");
  checks += 2;
}

{
  const strictList = probe.validateList({ ...mini,
    reads: { "/api/stock/{ticker}/greek-flow": ["timestamp", "dir_delta_flow", "call_gex"],
      "/api/stock/{ticker}/option-contracts": ["option_symbol", "open_interest"] },
    gated: { "/api/volatility/vix-term-structure": 403 } });
  const vendor = fakeVendor();
  const lines = [];
  const run = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL", "NVDA"], filter: "", strict: true, list: strictList },
    { fetch: vendor.fetch, log: (l) => lines.push(l), now: vendor.now, sleep: vendor.sleep,
      clock: () => new Date("2026-09-23T13:32:00Z") });
  deep(run.strict.failures.slice().sort(), ["DRIFT flow:AAPL: call_gex did not arrive", "DRIFT flow:NVDA: call_gex did not arrive",
    "FAIL broken 500", "FAIL offline no response"],
  "STRICT (the weekly schedule): a field the code reads that did not arrive, a 5xx and an unanswered call are failures");
  ok(run.strict.notes.some((n) => n.startsWith("gated 403: gated, as expected")),
    "while the plan-gated VIX curve's 403 is expected and only noted");
  eq(run.code, 1, "so the strict run exits 1, which turns the scheduled workflow red and emails the owner");
  ok(lines.at(-1).startsWith("== exit 1: strict: 4 unexpected refusal(s)"), "and says why on its last line");
  ok(lines.every((l) => !l.includes(KEY)), "and never prints the key");

  const clean = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL", "NVDA"], filter: "chain,gated", strict: true,
      date: SESSION, list: strictList },
    { fetch: vendor.fetch, log: () => {}, now: vendor.now, sleep: vendor.sleep });
  ok(clean.code === 0 && clean.strict.failures.length === 0,
    "a strict run whose reads all arrived and whose only refusal is the expected one exits 0 — and an empty answer " +
      "(chain:NVDA) is not drift");
  const planned = probe.strictVerdict([{ id: "gated", op: "/api/volatility/vix-term-structure", cls: "ok", status: 200 }],
    strictList);
  ok(planned.failures.length === 0 && /the plan changed/.test(planned.notes[0]),
    "an expected-gated call that starts answering is noted as a plan change, not a failure");
  const heavy = probe.strictVerdict([{ id: "strikes:NVDA", op: "/api/stock/{ticker}/flow-per-strike-intraday", cls: "ok", status: 200, bytes: 4194305 }], strictList);
  ok(heavy.failures.length === 0 && heavy.notes.some((n) => n.startsWith("OVERSIZE strikes:NVDA: 4194305 bytes, over the 4194304 byte cap")),
    "A BODY OVER THE REGISTRY'S BYTE CAP IS NAMED IN THE STRICT NOTES: the page would refuse it as too large, so the Sunday run says which operation outgrew its cap");
  ok(probe.strictVerdict([{ id: "strikes:NVDA", op: "/api/stock/{ticker}/flow-per-strike-intraday", cls: "ok", status: 200, bytes: 4194304 }], strictList).notes.length === 0,
    "and a body at the cap is not");
  eq(probe.registryCap("/api/option-trades/exchange-breakdown/{date}"), 524288, "the cap is the registry's for that operation");
  eq(probe.registryCap("/api/market/market-tide"), null, "and an operation with no cap has none");
  const proving = probe.strictVerdict([{ id: "dividends:AAPL", op: "/api/companies/{ticker}/dividends", cls: "empty", status: 200 }], { ...strictList, proveRows: ["/api/companies/{ticker}/dividends"] });
  ok(proving.failures.length === 1 && /^UNPROVEN dividends:AAPL/.test(proving.failures[0]),
    "AN OPERATION THAT MUST ARRIVE WITH ROWS FAILS THE STRICT RUN WHEN IT ANSWERS EMPTY: the fields the code reads were not checked, which is not a pass");
  eq(probe.strictVerdict([{ id: "chain:NVDA", op: "/api/stock/{ticker}/option-contracts", cls: "empty", status: 200 }], { ...strictList, proveRows: ["/api/companies/{ticker}/dividends"] }).failures.length, 0,
    "while an empty answer from any other operation is still not drift");
  deep(list.proveRows, ["/api/companies/{ticker}/dividends", "/api/companies/{ticker}/splits", "/api/stock/{ticker}/interpolated-iv", "/api/etfs/{ticker}/exposure", "/api/etfs/{ticker}/info", "/api/etfs/{ticker}/weights", "/api/stock-directory/ticker-exchanges"],
    "the seven operations no weekly run has answered are the ones that must arrive with rows");
  throwsLike(() => probe.validateList({ version: 1, probes: [{ id: "a", tier: "2", op: "/api/a", path: "/api/a" }], proveRows: ["/api/a"] }), /must arrive with rows/,
    "and only an operation the code reads can be one");
  throwsLike(() => probe.validateList({ ...mini, reads: { "/api/zzz": ["x"] } }), /no probe exercises/,
    "a read list for an operation no probe calls is refused");
  throwsLike(() => probe.validateList({ ...mini, reads: { "/api/stock/{ticker}/greek-flow": ["a", "a"] } }), /distinct/,
    "and a read list with a name twice");
  throwsLike(() => probe.validateList({ ...mini, gated: { "/api/volatility/vix-term-structure": 200 } }), /4xx/,
    "an expected-gated status is a 4xx");

  const reads = list.reads;
  const L = await import("../shared/flows-live.js");
  const readsOf = (op) => new Set(reads[op] || []);
  const stripSources = L.STRIP_FIELDS.map(([, field]) => field).filter(Boolean);
  ok(stripSources.every((f) => readsOf("/api/screener/stocks").has(f)),
    `THE STRICT READ LIST covers every screener field the live strip reads (${stripSources.length} of them)`);
  ok(["timestamp", "net_call_premium", "net_put_premium", "net_volume"].every((f) =>
    readsOf("/api/market/market-tide").has(f) && readsOf("/api/market/{sector}/sector-tide").has(f) &&
    readsOf("/api/market/{ticker}/etf-tide").has(f) && readsOf("/api/net-flow/expiry").has(f)),
  "and every tide field Tier 1 and Tier 2 read");
  ok(["gamma_per_one_percent_move_oi", "gamma_per_one_percent_move_vol", "gamma_per_one_percent_move_dir", "price",
    "start_time"].every((f) => readsOf("/api/stock/{ticker}/spot-exposures").has(f)), "and the spot-gamma fields");
  const SEEN_OUTSIDE_SPEC = {
    "/api/market/sector-etfs": ["last"], "/api/market/{ticker}/etf-tide": ["underlying_price"],
    "/api/stock/{ticker}/spot-exposures": ["start_time"],
    "/api/stock/{ticker}/ohlc/{candle_size}": ["date"],
    "/api/option-trades/flow-alerts": ["start_time", "end_time", "iv_start", "iv_end"],
    "/api/etfs/{ticker}/holdings": ["type", "weight"],
    "/api/institution/{ticker}/ownership": ["units_changed"],
  };
  const UNSPECIFIED = ["/api/stock/{ticker}/options-pulse", "/api/stock/{sector}/tickers", "/api/alerts/query/grammar"];
  for (const op of UNSPECIFIED) {
    ok(!(list.expect || {})[op], `${op}: the committed spec declares no property names for it, so its reads are held by the fixtures and not by a spec list`);
  }
  for (const [op, names] of Object.entries(reads)) {
    if (UNSPECIFIED.includes(op)) continue;
    const documented = new Set(list.expect[op] || []);
    const undocumented = names.filter((n) => !documented.has(n));
    ok(undocumented.every((n) => (SEEN_OUTSIDE_SPEC[op] || []).includes(n)),
      `${op}: every name the code reads is one the spec documents, or one a probe run saw arrive (2026-09-23; units_changed in the 2026-10-04 weekly run, 37223455933) ` +
      `(${undocumented.join(", ") || "none outside the spec"})`);
  }
  deep(list.gated, { "/api/volatility/vix-term-structure": 403, "/api/politician-portfolios/holders/{ticker}": 422 },
    "EXPECTED REFUSALS are the two the 2026-09-23 probe recorded: the VIX curve needs the volatility add-on (403) and " +
      "politician holders is enterprise-only (422); the company profile and forward estimates answered 200 in the " +
      "2026-10-04 weekly run (37223455933), so they are no longer expected to refuse");
}

{
  const tape = probe.validateList({
    version: 1,
    probes: [
      { id: "trades", tier: "2", op: "/api/option-trades", path: "/api/option-trades", query: { ticker_symbol: "{t}", limit: "50" } },
      { id: "prints", tier: "2", op: "/api/lit-flow/{ticker}", path: "/api/lit-flow/{t}", query: { limit: "50" } },
      { id: "future", tier: "2", op: "/api/futures/{contract}/stats", path: "/api/futures/{gold-front}/stats" },
      { id: "tide", tier: "used", op: "/api/market/market-tide", path: "/api/market/market-tide" },
    ],
    entitlement: ["/api/option-trades", "/api/lit-flow/{ticker}", "/api/futures/{contract}/stats"],
    enums: {
      "/api/option-trades": { report_flags: ["intermarket_sweep", "odd_lot"], upstream_condition_detail: ["auto", "isoi", "slan"] },
      "/api/lit-flow/{ticker}": { trade_code: ["intermarket_sweep", "derivative_priced"] },
    },
  });
  const trades = Array.from({ length: 50 }, (_, i) => ({
    id: `9f1c${String(4000 + i)}-trade`, price: (3.17 + i / 100).toFixed(2), size: 41 + i, premium: String(13004 + i * 7),
    report_flags: i < 3 ? ["intermarket_sweep"] : i < 5 ? ["odd_lot", "cross_trade"] : [],
    upstream_condition_detail: i < 2 ? "slan,isoi" : i < 38 ? "auto" : i === 38 ? "slan isoi" : i === 39 ? "auto|isoi" : i < 45 ? "zzzq" : null,
  }));
  const prints = Array.from({ length: 50 }, (_, i) => ({
    tracking_id: 718843880 + i, price: String(211.37 + i), size: 100 + i,
    nbbo_bid_quantity: i < 48 ? 300 + i : null, nbbo_ask_quantity: i < 46 ? 500 + i : "",
    trade_code: i === 7 ? "intermarket_sweep" : null,
  }));
  let t = 0;
  const calls = [];
  const fetchTape = async (url) => {
    calls.push(url);
    t += 40;
    const p = new URL(url).pathname;
    const reply = (status, body) => ({ status, headers: new Headers({ "x-uw-daily-req-count": "57" }),
      text: async () => JSON.stringify(body) });
    if (p === "/api/option-trades") return reply(200, { data: trades });
    if (p === "/api/lit-flow/AAPL") return reply(200, { data: prints });
    if (p === "/api/lit-flow/NVDA") return reply(403, { code: "lit_flow_scope_required", message: "plan" });
    if (p.startsWith("/api/futures/")) return reply(403, { code: "futures_addon_required", message: "add-on" });
    return reply(200, { data: [{ net_call_premium: "1.5", timestamp: "2026-09-22T19:55:00Z" }] });
  };
  const lines = [];
  const run = await probe.runProbe(
    { key: KEY, base: "https://vendor.test", tickers: ["AAPL", "NVDA"], filter: "", strict: true, date: SESSION, list: tape },
    { fetch: fetchTape, log: (l) => lines.push(l), now: () => t, sleep: async (ms) => { t += ms; } });
  const out = lines.join("\n");
  eq(calls.length, 6, "two names for each per-name route, the future and the tide once");
  ok(out.includes("report_flags∋intermarket_sweep: 3/50") && out.includes("report_flags∋odd_lot: 2/50"),
    "ENUM TOKENS: a list field is counted per documented token, in the plan's own form report_flags∋intermarket_sweep: 3/50");
  ok(out.includes("report_flags undocumented: 2/50"), "a row carrying a token the spec does not document is counted, and the token is not printed");
  ok(!out.includes("cross_trade"), "so an undocumented token never appears");
  ok(out.includes("upstream_condition_detail∋isoi: 4/50") && out.includes("upstream_condition_detail∋auto: 37/50") &&
     out.includes("upstream_condition_detail∋slan: 3/50") && out.includes("upstream_condition_detail undocumented: 5/50"),
    "a compound OPRA code is split on any separator, comma, space or pipe, so slan,isoi, slan isoi and auto|isoi count once " +
      "for each code, and an unknown code is counted, not printed");
  ok(!out.includes("zzzq"), "the unknown code itself is not printed");
  ok(out.includes("tokens upstream_condition_detail  filled in 45 of 50 rows"), "the field's own fill is stated beside its tokens");
  ok(out.includes("trade_code∋intermarket_sweep: 1/50"), "the lit print's trade code is counted the same way");
  ok(out.includes("nbbo_bid_quantity:num|null(48/50)") && out.includes("nbbo_ask_quantity:num|str(46/50)"),
    "FILL RATES: how often a print carries the NBBO sizes is a count of rows, the question P2-35 needs answered");
  for (const value of ["3.17", "13004", "211.37", "718843880", "9f1c4000", "300", "1.5", "2026-09-22T19:55:00Z"]) {
    ok(!out.includes(value), `the feed value ${value} reaches no printed line`);
  }
  const names = ["id", "price", "size", "premium", "report_flags", "upstream_condition_detail", "tracking_id",
    "nbbo_bid_quantity", "nbbo_ask_quantity", "trade_code", "net_call_premium", "timestamp"];
  const valueAfterName = new RegExp(`\\b(${names.join("|")})"?\\s*[:=]\\s*"?[-+.]?\\d`);
  deep(lines.filter((l) => !l.startsWith("   GET ") && valueAfterName.test(l)), [],
    "VALUE-FREE: no digit-bearing value follows a field name; a count follows a documented token instead");
  deep(printedLabels(lines).filter((l) => DIGIT_RUN.test(l)), [],
    "VALUE-FREE: no fields, values or rows-at label carries a run of four digits");
  ok(/^ {3}entitled +3 {2}trades:AAPL 200 \(50 rows, [\d.]+ KB\)/m.test(out) &&
     /trades:NVDA 200 \(50 rows, [\d.]+ KB\)/.test(out) && /prints:AAPL 200 \(50 rows, [\d.]+ KB\)/.test(out),
    "the summary says which entitlement routes answered, with their row counts and sizes");
  ok(/^ {3}refused +2 {2}prints:NVDA 403 lit_flow_scope_required {2}future 403 futures_addon_required$/m.test(out),
    "and which refused, with the feed's code");
  deep(run.strict.failures, [], "STRICT: a refusal of an entitlement route is a finding, not a failure, so the weekly run stays green");
  ok(run.strict.notes.includes("future 403 futures_addon_required: refused, an entitlement or parameter answer; read the code"),
    "and it is noted as a refusal to read by its code, not asserted to be the plan: a parameter refusal answers 4xx too");
  ok(calls.some((u) => u.endsWith("/api/futures/GCZ6/stats")), "the gold contract is the front month of the session, December 2026 on 2026-09-22");
  const limited = probe.strictVerdict([{ id: "quote:AAPL", op: "/api/stock/{ticker}/quote", cls: "4xx", status: 429, limited: 3, entitlement: true }], tape);
  deep(limited, { failures: ["FAIL quote:AAPL 429 still rate-limited after 3 retries: no answer to read"], notes: [] },
    "RATE LIMIT: a 429 still refused after the retries is no answer to the entitlement question, so it fails rather than read as one");
  deep(probe.renderSummary([{ id: "quote:AAPL", cls: "4xx", status: 429, entitlement: true, limited: 3 }], { session: SESSION, elapsedMs: 1 })
    .filter((l) => l.trimStart().startsWith("refused")), ["   refused    0  "].map((l) => l.trimEnd()),
    "and the summary does not list it as refused");
  eq(run.code, 0, "the strict run exits 0");
  ok(lines.every((l) => !l.includes(KEY)), "and never prints the key");
  const hard = probe.strictVerdict([{ id: "prints:NVDA", op: "/api/lit-flow/{ticker}", cls: "5xx", status: 502, entitlement: true }], tape);
  deep(hard.failures, ["FAIL prints:NVDA 502"], "a 5xx from an entitlement route is still a failure: the feed broke, the plan did not answer");
  ok(out.includes("x-uw-daily-req-count counts every caller of the key") && out.includes(".mcp.json"),
    "THE ACCOUNTING says the daily counter includes every caller, an agent session's feed MCP server among them");
}

{
  const within = probe.tokenCounts([
    { c: "isoi_late" }, { c: "slan,isoi" }, { c: "auto" }, { c: "extended_hours_trade_late_or_out_of_sequence" },
  ], { c: ["isoi", "slan", "auto", "extended_hours_trade", "extended_hours_trade_late_or_out_of_sequence"] })[0];
  deep(within.counts, [["isoi", 1], ["slan", 1], ["auto", 1], ["extended_hours_trade", 0],
    ["extended_hours_trade_late_or_out_of_sequence", 1]], "exact tokens are counted per row");
  deep(within.within, [["isoi", 1]],
    "CONTAINS: a code inside an undocumented compound token is counted beside the exact count, and a documented longer token " +
      "is not read as containing a shorter one");
  ok(probe.formatTokens(within).includes("c∋*isoi*: 1/4") && probe.formatTokens(within).includes("c undocumented: 1/4"),
    "printed as c∋*isoi*, while the compound token itself is still only counted as undocumented");

  const symbol = "AAPL261016C00200000";
  const bindList = probe.validateList({
    version: 1,
    probes: [
      { id: "chain", tier: "used", op: "/api/stock/{ticker}/option-contracts", path: "/api/stock/{t}/option-contracts" },
      { id: "historic", tier: "used", op: "/api/option-contract/{id}/historic", path: "/api/option-contract/{symbol}/historic",
        bind: { symbol: { from: "chain", field: "option_symbol" } } },
    ],
  });
  let clock = 0;
  const fetchBound = async (url) => {
    clock += 10;
    const p = new URL(url).pathname;
    if (p.endsWith("/option-contracts")) {
      return { status: 200, headers: new Headers(), text: async () => JSON.stringify({ data: [{ option_symbol: symbol }] }) };
    }
    return { status: 422, headers: new Headers(),
      text: async () => JSON.stringify({ code: "bad_symbol", message: `contract ${symbol} (${encodeURIComponent(symbol)}) is not listed` }) };
  };
  const bound = [];
  await probe.runProbe({ key: KEY, base: "https://vendor.test", tickers: ["AAPL"], filter: "", date: SESSION, list: bindList },
    { fetch: fetchBound, log: (l) => bound.push(l), now: () => clock, sleep: async (ms) => { clock += ms; } });
  const boundOut = bound.join("\n");
  ok(!boundOut.includes(symbol) && boundOut.includes("message=contract {symbol} ({symbol}) is not listed"),
    "BOUND VALUES: a feed error that echoes the bound contract prints its template name instead, raw or URL-encoded");
}

{
  deep(probe.parseTickers(""), ["AAPL", "NVDA"], "no tickers means the default pair");
  deep(probe.parseTickers(" aapl, nvda ,AAPL"), ["AAPL", "NVDA"], "tickers are trimmed, uppercased and deduplicated");
  deep(probe.parseTickers("BRK.B spy"), ["BRK.B", "SPY"], "a class share and a space separator are accepted");
  throwsLike(() => probe.parseTickers("../etc"), probe.UsageError, "a path cannot pass as a ticker");
  throwsLike(() => probe.parseTickers("A,B,C,D,E,F,G,H,I,J,K"), /at most 10/, "the ticker list is bounded");
  deep(probe.parseArgs(["--dry-run", "--tickers", "spy", "--filter=skew", "--date", "2026-09-18"], {}),
       { dryRun: true, strict: false, tickers: ["SPY"], filter: "skew", date: "2026-09-18", list: probe.LIST_PATH },
       "flags parse in both spellings");
  deep(probe.parseArgs([], { FLOWS_PROBE_TICKERS: "tsla", FLOWS_PROBE_FILTER: "gex", FLOWS_PROBE_STRICT: "1" }),
       { dryRun: false, strict: true, tickers: ["TSLA"], filter: "gex", date: "", list: probe.LIST_PATH },
       "the workflow's inputs arrive through the environment, never through the shell, strict among them");
  eq(probe.parseArgs(["--strict"], {}).strict, true, "and --strict is the same switch by hand");
  throwsLike(() => probe.parseArgs(["--date", "2026-02-30"], {}), /YYYY-MM-DD/, "an impossible date is refused");
  throwsLike(() => probe.parseArgs(["--bogus"], {}), /unknown argument/, "an unknown flag is refused");
  throwsLike(() => probe.parseArgs(["--tickers"], {}), /needs a value/, "a flag without its value is refused");
}

{
  const script = path.join(ROOT, "scripts/flows-probe.mjs");
  const env = { ...process.env, UW_API_KEY: KEY, FLOWS_PROBE_TICKERS: "msft", FLOWS_PROBE_FILTER: "" };
  const dry = spawnSync(process.execPath, [script, "--dry-run", "--filter", "info,max-pain", "--date", SESSION],
    { cwd: ROOT, env, encoding: "utf8" });
  eq(dry.status, 0, `the CLI dry run exits 0 (${dry.stderr})`);
  ok(dry.stdout.includes("info:MSFT  [used]  GET https://api.unusualwhales.com/api/stock/MSFT/info"),
     "the CLI reads its tickers from the environment the workflow sets");
  ok(dry.stdout.includes("max-pain:MSFT") && !dry.stdout.includes("greek-flow"), "and filters");
  ok(!dry.stdout.includes(KEY) && !dry.stderr.includes(KEY), "and never prints the key it was given");

  const bare = { ...process.env };
  delete bare.UW_API_KEY;
  const live = spawnSync(process.execPath, [script], { cwd: ROOT, env: bare, encoding: "utf8" });
  eq(live.status, 2, "a live run without UW_API_KEY exits 2 before any call");
  ok(live.stderr.includes("UW_API_KEY is not set"), "and says why");
}

{
  const wf = fs.readFileSync(path.join(ROOT, ".github/workflows/flows-probe.yml"), "utf8");
  const on = wf.slice(wf.indexOf("\non:"), wf.indexOf("\npermissions:"));
  const crons = [...on.matchAll(/cron: "([^"]+)"/g)].map((m) => m[1]);
  deep(crons, ["23 14 * * 0"],
    "THE PROBE IS A WEEKLY MONITOR now (Sunday 14:23 UTC, off the hour GitHub drops most), not only a hand-run " +
      "measurement: 170 calls a week against a 100M-call plan, so feed drift turns a run red within a week");
  ok(/^\s*workflow_dispatch:/m.test(on) && !/push|pull_request/.test(on), "and it can still be dispatched by hand");
  ok(/FLOWS_PROBE_STRICT: \$\{\{ \(github\.event_name == 'schedule' \|\| inputs\.strict\) && '1' \|\| '' \}\}/.test(wf),
    "the scheduled run is always strict; a dispatched one is strict only when asked");
  ok(/tickers:[\s\S]*?default: "AAPL,NVDA"/.test(on), "tickers default to AAPL,NVDA");
  ok(/filter:[\s\S]*?required: false/.test(on), "the filter is optional");
  ok(/^permissions:\n {2}contents: read\n/m.test(wf), "the job can read the repository and nothing else");
  ok(/timeout-minutes: 20\b/.test(wf), "and is bounded at 20 minutes");
  const pipelineWf = fs.readFileSync(path.join(ROOT, ".github/workflows/flows-pipeline.yml"), "utf8");
  const usesOf = (text) => [...text.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  ok(usesOf(wf).length === 2 && usesOf(wf).every((u) => usesOf(pipelineWf).includes(u)) &&
     usesOf(wf).every((u) => /@[0-9a-f]{40}$/.test(u)) && /node-version: 22\b/.test(wf) &&
     /persist-credentials: false/.test(wf),
  "with the same SHA-pinned checkout and setup-node and Node major as flows-pipeline.yml, keeping no credential");
  ok(/UW_API_KEY: \$\{\{ secrets\.UW_API_KEY \}\}/.test(wf), "the key comes from the repository secret");
  ok(/FLOWS_PROBE_TICKERS: \$\{\{ inputs\.tickers \}\}/.test(wf) && /FLOWS_PROBE_FILTER: \$\{\{ inputs\.filter \}\}/.test(wf),
     "the inputs reach the script through the environment");
  const runs = [...wf.matchAll(/^\s*run: (.*)$/gm)].map((m) => m[1]);
  deep(runs, ["node scripts/flows-probe.mjs"],
       "and never through the shell: no ${{ }} is interpolated into a run line, so an input cannot inject a command");
}

{
  const op = ({ path, id, params = [], description = "", deprecated = false }) => [
    `  ${path}:`,
    "    get:",
    "      callbacks: {}",
    "      description: |",
    ...description.split("\n").map((l) => `        ${l}`),
    ...(deprecated ? ["      deprecated: true"] : []),
    `      operationId: ${id}`,
    "      parameters:",
    ...params.flatMap(([where, name, required]) => [
      "        - description: ''",
      `          in: ${where}`,
      `          name: ${name}`,
      `          required: ${required}`,
      "          schema:",
      "            type: string",
    ]),
    "      responses:",
    "        '200':",
    "          description: ''",
    "      summary: S",
    "      tags:",
    "        - stock",
  ];
  const emit = ({ info, changelog, ops }) => [
    "---", "components:", "  schemas: {}", "info:", "  description: |",
    "    Documentation for the feed API", "    ", "    ## Startup Tier", `    ${info}`, "    ",
    "    ## Changelog", "    ", ...changelog.flatMap((v) => [`    # ${v}`, "    - Changed a thing", "    "]),
    "  title: Feed Api", "  version: '1.0'", "openapi: 3.0.0", "paths:", ...ops.flatMap(op),
    "security:", "  - bearer: []", "tags: []", "",
  ].join("\n");
  const A = emit({
    info: "The Startup tier costs a fixed sum and allows 500 req/min.",
    changelog: ["2026.08.30", "2026.08.28"],
    ops: [
      { path: "/api/a/{ticker}", id: "Api.A.index", description: "Returns A for a ticker.\nAvailable on the Advanced API tier.",
        params: [["path", "ticker", true], ["query", "date", false], ["query", "limit", false]] },
      { path: "/api/b", id: "Api.B.index", description: "Returns B.", params: [["query", "x", true]] },
      { path: "/api/c", id: "Api.C.index", description: "Returns C.\nThe plan is not stated." },
      { path: "/api/old", id: "Api.Old.index", description: "(This endpoint has been deprecated, use V2 now) Returns old data." },
    ],
  });
  const B = emit({
    info: "The Startup tier costs a different sum and allows 500 req/min.",
    changelog: ["2026.09.12", "2026.08.30", "2026.08.28"],
    ops: [
      { path: "/api/a/{ticker}", id: "Api.A.index", description: "Returns A for a ticker.\nAvailable on the Advanced API tier, or with the `futures` add-on.",
        params: [["path", "ticker", true], ["query", "date", true], ["query", "page", false]] },
      { path: "/api/c", id: "Api.C.v2", description: "Returns C.\nThe plan is not stated.", deprecated: true },
      { path: "/api/d", id: "Api.D.index", description: "Returns D." },
      { path: "/api/old", id: "Api.Old.index", description: "(This endpoint has been deprecated, use V2 now) Returns old data." },
    ],
  });
  const a = digestSpec(A);
  const b = digestSpec(B);
  deep(Object.keys(a.ops).sort(), ["GET /api/a/{ticker}", "GET /api/b", "GET /api/c", "GET /api/old"], "SPEC DIFF: a digest has one entry for each operation under paths");
  deep(a.ops["GET /api/a/{ticker}"].params, { "path:ticker": true, "query:date": false, "query:limit": false }, "with its parameters and whether each is required");
  eq(a.ops["GET /api/a/{ticker}"].id, "Api.A.index", "its operation id");
  deep(a.ops["GET /api/a/{ticker}"].plan, ["Available on the Advanced API tier."], "and the sentences of its description that speak of a plan");
  deep(a.ops["GET /api/c"].plan, ["The plan is not stated."], "the word is what counts, not the claim");
  eq(a.ops["GET /api/old"].deprecated, true, "a description that says the endpoint is deprecated marks it deprecated");
  eq(b.ops["GET /api/c"].deprecated, true, "so does a deprecated: true line");
  eq(a.ops["GET /api/b"].deprecated, false, "and nothing else does");
  deep(a.changelog, ["2026.08.30", "2026.08.28"], "the changelog versions of the info description");
  deep(a.infoPlan, ["The Startup tier costs a fixed sum and allows 500 req/min."], "and its plan sentences");
  eq(a.sha256, createHash("sha256").update(A).digest("hex"), "the digest carries the sha256 of the document it read");
  const d = diffDigests(a, b);
  deep(d.added, ["GET /api/d"], "the diff names an added operation");
  deep(d.removed, ["GET /api/b"], "a removed one");
  deep(d.changed.map((c) => c.key), ["GET /api/a/{ticker}", "GET /api/c"], "and the operations that changed");
  const ca = d.changed[0];
  deep(ca.paramsAdded, ["query:page"], "a parameter added");
  deep(ca.paramsRemoved, ["query:limit"], "a parameter removed");
  deep(ca.requiredFlipped, ["query:date false->true"], "a parameter that became required");
  deep(ca.planAdded, ["Available on the Advanced API tier, or with the `futures` add-on."], "a plan sentence added");
  deep(ca.planRemoved, ["Available on the Advanced API tier."], "and the one it replaced");
  const cc = d.changed[1];
  deep([cc.deprecated, cc.id], [[false, true], ["Api.C.index", "Api.C.v2"]], "a new deprecation and a changed operation id");
  deep(d.infoAdded, ["The Startup tier costs a different sum and allows 500 req/min."], "a plan sentence of the info text added");
  deep(d.infoRemoved, ["The Startup tier costs a fixed sum and allows 500 req/min."], "and removed");
  deep(d.changelog, ["2026.09.12"], "a changelog entry the old document lacks");
  eq(d.empty, false, "the diff is not empty");
  const text = formatDiff(d, { from: "old.yaml", to: "new.yaml" });
  deep(text.slice(0, 5), ["uw-spec-diff  old.yaml -> new.yaml", "+ operation GET /api/d", "- operation GET /api/b", "~ GET /api/a/{ticker}", "    + parameter query:page"],
    "the report reads in a fixed order, one line to a finding");
  ok(text.includes("    required query:date false->true") && text.includes("    deprecated false -> true") && text.includes("+ changelog 2026.09.12"), "and says what changed in each");
  const same = diffDigests(a, digestSpec(A));
  eq(same.empty, true, "a document against itself differs in nothing");
  deep(formatDiff(same), ["uw-spec-diff  old -> new", "no difference in operations, parameters, deprecations, plan sentences or changelog"], "and says so");
  throwsLike(() => digestSpec(""), SpecError, "an empty document is refused");
  throwsLike(() => digestSpec("openapi: 3.0.0\ninfo:\n  title: x\n"), /no top-level paths/, "a document without paths is refused");
  throwsLike(() => digestSpec("paths:\n  x: y\n"), /no operation was found/, "and one whose layout the reader does not know");
  const io = (files) => {
    const out = [];
    const err = [];
    return { out, err, read: (f) => { if (!Object.hasOwn(files, f)) throw new Error("missing " + f); return files[f]; }, writeOut: (l) => out.push(l), writeErr: (l) => err.push(l) };
  };
  const run = (argv, files) => {
    const sink = io(files);
    const code = diffMain(argv, { read: sink.read, out: sink.writeOut, err: sink.writeErr });
    return { code, out: sink.out, err: sink.err };
  };
  const shown = run(["a.yaml", "b.yaml"], { "a.yaml": A, "b.yaml": B });
  eq(shown.code, 0, "the tool prints the report and exits 0 by default");
  ok(shown.out.length > 5 && shown.out[0] === "uw-spec-diff  a.yaml -> b.yaml", "naming the two files");
  eq(run(["a.yaml", "b.yaml", "--check"], { "a.yaml": A, "b.yaml": B }).code, 1, "with --check it exits 1 when the documents differ: the form a weekly drift step runs");
  eq(run(["a.yaml", "a.yaml", "--check"], { "a.yaml": A }).code, 0, "and 0 when they do not");
  eq(run(["a.yaml"], { "a.yaml": A }).code, 2, "one file is a usage error");
  eq(run(["a.yaml", "b.yaml"], { "a.yaml": A, "b.yaml": "not a spec" }).code, 2, "a document it cannot read is a usage error, never a quiet pass");
  eq(run(["a.yaml", "missing.yaml"], { "a.yaml": A }).code, 2, "so is a missing file");

  const real = specDigest;
  const specPaths = new Set([...fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8").matchAll(/^ {2}(\/api\/[^\s:]+):$/gm)].map((m) => m[1]));
  eq(Object.keys(real.ops).length, 218, "the committed spec digests to its 218 operations");
  eq(new Set(Object.keys(real.ops).map((k) => k.split(" ")[1])).size, 217, "over 217 paths");
  deep(Object.keys(real.ops).map((k) => k.split(" ")[1]).filter((p, i, all) => all.indexOf(p) === i).sort(), [...specPaths].sort(), "the same paths the regular-expression reading finds");
  eq(real.sha256, createHash("sha256").update(fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8")).digest("hex"), "and carries the file's sha256");
  deep(Object.keys(real.ops).filter((k) => real.ops[k].deprecated).sort(),
    ["GET /api/shorts/{ticker}/interest-float", "GET /api/stock/{ticker}/flow-alerts", "GET /api/stock/{ticker}/spot-exposures/{expiry}/strike"],
    "the operations whose descriptions say they are deprecated, none of them read by the code");
  eq(real.changelog[0], "2026.08.30", "the newest changelog entry the committed file carries");
  ok(real.infoPlan.some((s) => /500 req\/min/.test(s)), "and the Startup plan sentence the budget table quotes");
  eq(diffDigests(real, digestSpec(fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8"))).empty, true, "the committed spec against itself differs in nothing");
  const edited = fs.readFileSync(path.join(ROOT, "docs/uw-openapi.yaml"), "utf8").replace("  /api/stock/{ticker}/max-pain:\n", "  /api/stock/{ticker}/max-pain-v2:\n");
  const moved = diffDigests(real, digestSpec(edited));
  deep([moved.added, moved.removed], [["GET /api/stock/{ticker}/max-pain-v2"], ["GET /api/stock/{ticker}/max-pain"]], "a renamed path in the real document is one removal and one addition");
  const provenance = fs.readFileSync(path.join(ROOT, "docs/uw-openapi.md"), "utf8");
  ok(provenance.includes(real.sha256) && /217 paths, 218 operations/.test(provenance) && provenance.includes(real.changelog[0]) && /9c49af3/.test(provenance),
    "docs/uw-openapi.md records the committed file's commit, size, newest changelog entry and sha256: a refreshed file that leaves the record behind fails here");
}

{
  const field = (key, types, present = 5) => ({ key, types, present, filled: present });
  const result = (op, sets, spec, cls = "ok") => ({ cls, op, sets: sets.map(([label, fields, objects = 5]) => ({ label, union: { objects, fields } })), spec });
  const aapl = result("/api/x/{ticker}", [["data[]", [field("alpha", ["str#"]), field("beta", ["null", "str"], 3), field("AAPL", ["num"]), field("c2026_row", ["num"])]]],
    { unseen: ["gone", "old_name"], undocumented: ["extra", "AAPL", "Mixed", "new_name"] });
  const nvda = result("/api/x/{ticker}", [["data[]", [field("alpha", ["str"]), field("beta", ["str"])]], ["data.rows[]", [field("gamma", ["bool"])]]],
    { unseen: ["old_name"], undocumented: ["extra"] });
  const m = probe.shapeManifest([aapl, nvda, result("/api/y", [["data", [field("only", ["num"])]]], null), result("/api/z", [["data[]", [field("skip", ["num"])]]], { unseen: [], undocumented: [] }, "4xx")],
    null, { observed: "2026-10-04", run: "37223455933" });
  deep(Object.keys(m), ["observed", "ops", "run", "version"], "the manifest has a version, the day and run it was observed, and the operations");
  deep(Object.keys(m.ops), ["/api/x/{ticker}", "/api/y"], "only an operation that answered with rows is recorded");
  deep(m.ops["/api/x/{ticker}"].sets["data[]"], { alpha: "str|str#", beta: "null|str?" },
    "types are joined over the runs of one operation, sorted, with ? for a field absent from a sampled row; a ticker-shaped key and a date-shaped key never enter");
  deep(m.ops["/api/x/{ticker}"].sets["data.rows[]"], { gamma: "bool" }, "every row set is kept under its label");
  deep(m.ops["/api/x/{ticker}"].unseen, ["old_name"], "a documented name is unseen only if no run saw it");
  deep(m.ops["/api/x/{ticker}"].undocumented, ["extra", "new_name"], "an undocumented name joins over the runs, snake-case names only: a ticker, a mixed-case token and a date-shaped key never enter");
  deep(m.ops["/api/y"], { sets: { data: { only: "num" } } }, "an operation with no documented list records its shape alone");
  const prior = { version: 1, observed: "2026-09-23", run: "1", ops: { "/api/x/{ticker}": { sets: {}, renames: { old_name: "new_name" } }, "/api/kept": { sets: { "data[]": { k: "str" } } } } };
  const next = probe.shapeManifest([aapl, nvda], prior, { observed: "2026-10-11", run: "2" });
  deep(next.ops["/api/x/{ticker}"].renames, { old_name: "new_name" }, "a rename a person declared survives a new run");
  deep(next.ops["/api/kept"], prior.ops["/api/kept"], "and an operation a filtered run did not touch is kept");
  eq(next.observed, "2026-10-11", "the observation day follows the run");
  const text = probe.serializeShapes(next);
  ok(text.endsWith("}\n") && text === probe.serializeShapes(JSON.parse(text)), "the file is canonical: serialising what it holds gives it back");
  deep(probe.parseArgs(["--shapes", "out.json"], {}).shapes, "out.json", "the probe takes --shapes <file>");
  deep(probe.parseArgs(["--shapes=out.json"], {}).shapes, "out.json", "in both spellings");
  eq(probe.parseArgs([], {}).shapes, undefined, "and writes nothing without it");

  const written = [];
  const body = { data: [{ timestamp: "2026-09-22T14:00:00Z", dir_delta_flow: "12.5", call_gex: "0.5", cik: "0002012383" }] };
  const vendorFetch = async (url) => ({ status: 200, headers: new Headers(), text: async () => JSON.stringify(body), url: String(url) });
  const one = { version: 1, probes: [{ id: "flow", tier: "used", op: "/api/stock/{ticker}/greek-flow", path: "/api/stock/{t}/greek-flow", query: { date: "{date}" } }],
    expect: { "/api/stock/{ticker}/greek-flow": ["timestamp", "dir_delta_flow", "call_gex", "put_gex"] } };
  const lines = [];
  const ran = await probe.runProbe({ key: KEY, base: "https://vendor.test", tickers: ["AAPL"], filter: "", list: probe.validateList(one), shapes: "/tmp/shapes.json", date: SESSION },
    { fetch: vendorFetch, log: (l) => lines.push(l), now: () => 0, sleep: async () => {}, clock: () => new Date("2026-09-23T15:00:00Z"),
      readFile: () => { throw Object.assign(new Error("none"), { code: "ENOENT" }); }, writeFile: (file, content) => written.push([file, content]), env: { GITHUB_RUN_ID: "424242" } });
  eq(ran.code, 0, "a run that writes shapes exits as it always did");
  eq(written.length, 1, "one file written");
  eq(written[0][0], "/tmp/shapes.json", "to the path asked");
  const wrote = JSON.parse(written[0][1]);
  deep(wrote.ops["/api/stock/{ticker}/greek-flow"], {
    sets: { "data[]": { call_gex: "str#", cik: "str#", dir_delta_flow: "str#", timestamp: "str" } }, undocumented: ["cik"], unseen: ["put_gex"],
  }, "it holds the names, types and the spec's unseen and undocumented names");
  deep([wrote.observed, wrote.run], [SESSION, "424242"], "the session and the Actions run");
  ok(lines.some((l) => /shapes +wrote \/tmp\/shapes\.json \(1 operation\)/.test(l)), "and the log says so");
  const flat = written[0][1];
  for (const value of ["12.5", "0002012383", "2026-09-22T14:00:00Z", "0.5"]) ok(!flat.includes(value), `VALUE-FREE: the feed value ${value} is not in the manifest`);
  ok(!/\d{4}/.test(flat.replace(/"observed": "[^"]*"/, "").replace(/"run": "[^"]*"/, "")), "VALUE-FREE: no run of four digits anywhere but the day and the run it records");

  const committed = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/flows-probe-shapes.json"), "utf8"));
  eq(committed.version, 1, "THE COMMITTED SHAPE MANIFEST: version 1");
  ok(/^\d{4}-\d{2}-\d{2}$/.test(committed.observed) && /^\d+$/.test(committed.run), "with the day and the run it records");
  eq(probe.serializeShapes(committed), fs.readFileSync(path.join(ROOT, "scripts/flows-probe-shapes.json"), "utf8"), "and is in the form the probe writes");
  const SNAKE = /^[a-z][a-z0-9_]*$/;
  const ops = Object.keys(committed.ops);
  ok(ops.length > 60, `${ops.length} operations observed`);
  const valueShaped = [];
  for (const [opName, entry] of Object.entries(committed.ops)) {
    for (const [label, fields] of Object.entries(entry.sets)) {
      for (const [key, type] of Object.entries(fields)) {
        if (!SNAKE.test(key) || !/^(?:(?:arr|bool|null|num|obj|str|str#)(?:\|(?!$))?)+\??$/.test(type)) valueShaped.push(`${opName} ${label} ${key}:${type}`);
      }
    }
    for (const name of [...(entry.unseen || []), ...(entry.undocumented || [])]) if (!SNAKE.test(name)) valueShaped.push(`${opName} ${name}`);
  }
  deep(valueShaped, [], "it holds snake-case names and the probe's type tokens, nothing that is a value");
  ok(!/\d{4}/.test(JSON.stringify({ ...committed, observed: null, run: null })), "VALUE-FREE: no run of four digits anywhere but the day and the run it records");
  const registryOps = new Set(OPS.filter((e) => list.probes.some((p) => p.op === e.op && p.tier !== "planned")).map((e) => e.op));
  const unrecorded = [...registryOps].filter((o) => !committed.ops[o]).sort();
  deep(unrecorded, [
    "/api/alerts", "/api/alerts/configuration", "/api/alerts/filters", "/api/alerts/query/grammar",
    "/api/analytics/sliding", "/api/analytics/window", "/api/calendar/ipo", "/api/commodities/{name}",
    "/api/companies/listings", "/api/companies/{ticker}/dividends", "/api/companies/{ticker}/splits", "/api/crypto/whale-transactions",
    "/api/crypto/whales/recent", "/api/crypto/{pair}/ohlc/{candle_size}", "/api/crypto/{pair}/state", "/api/digital-currencies/history",
    "/api/digital-currencies/intraday", "/api/earnings/afterhours", "/api/earnings/premarket", "/api/etfs/{ticker}/exposure",
    "/api/etfs/{ticker}/info", "/api/etfs/{ticker}/weights", "/api/forex/history", "/api/forex/intraday",
    "/api/forex/rate", "/api/futures/contracts", "/api/futures/flow", "/api/futures/{contract}/candles",
    "/api/futures/{contract}/stats", "/api/futures/{contract}/trades", "/api/group-flow/{flow_group}/greek-flow/{expiry}", "/api/lit-flow/recent",
    "/api/lit-flow/{ticker}", "/api/market/correlations", "/api/market/movers", "/api/net-flow/expiry",
    "/api/option-contract/{id}/flow", "/api/option-contract/{id}/intraday", "/api/option-contract/{id}/volume-profile", "/api/option-trades/exchange-breakdown/{date}",
    "/api/option-trades/flow-alerts/{id}", "/api/option-trades/multi-leg/{id}/legs", "/api/option-trades/optionable-tickers", "/api/politician-portfolios/holders/{ticker}",
    "/api/potus/posts", "/api/potus/schedule", "/api/predictions/insiders", "/api/predictions/market/{asset_id}",
    "/api/predictions/market/{asset_id}/liquidity", "/api/predictions/market/{asset_id}/positions", "/api/predictions/smart-money", "/api/predictions/unusual",
    "/api/predictions/user/{user_id}", "/api/predictions/whales", "/api/private-markets/companies", "/api/private-markets/companies/{npm_ticker}",
    "/api/private-markets/companies/{npm_ticker}/funding", "/api/private-markets/companies/{npm_ticker}/investors", "/api/private-markets/companies/{npm_ticker}/management", "/api/private-markets/companies/{npm_ticker}/pricing",
    "/api/private-markets/investors", "/api/private-markets/investors/{name}", "/api/private-markets/search", "/api/seasonality/{month}/performers",
    "/api/seasonality/{ticker}/monthly", "/api/seasonality/{ticker}/year-month", "/api/stock-directory/ticker-exchanges", "/api/stock/{sector}/tickers",
    "/api/stock/{ticker}/atm-chains", "/api/stock/{ticker}/balance-sheets", "/api/stock/{ticker}/cash-flows", "/api/stock/{ticker}/earnings",
    "/api/stock/{ticker}/flow-per-strike-intraday", "/api/stock/{ticker}/greek-exposure/strike", "/api/stock/{ticker}/greek-exposure/strike-expiry", "/api/stock/{ticker}/greek-flow/{expiry}",
    "/api/stock/{ticker}/income-statements", "/api/stock/{ticker}/interpolated-iv", "/api/stock/{ticker}/oi-per-expiry", "/api/stock/{ticker}/option-stance",
    "/api/stock/{ticker}/option/stock-price-levels", "/api/stock/{ticker}/option/volume-oi-expiry", "/api/stock/{ticker}/options-pulse", "/api/stock/{ticker}/quote",
    "/api/stock/{ticker}/technical-indicator/{function}", "/api/stock/{ticker}/volatility/realized", "/api/stock/{ticker}/volatility/stats", "/api/volatility/character/top",
    "/api/volatility/vix-term-structure",
  ],
    "every operation the code reads has a recorded shape, bar the two earnings calendars and the net flow, which answered without rows on 2026-10-04, the one the plan refuses (422), the four the extras leg reads and the three fund reads that no weekly run has answered yet, the fifteen the Flow Lab reads, the eleven the volatility desk reads, the sixteen the event-risk package reads and the macro and private-markets operations: their reducers fail by name until the first Sunday probe records them");
  const own = committed.ops["/api/institution/{ticker}/ownership"];
  deep([own.unseen, own.undocumented], [["units_change"], ["cik", "units_changed"]], "the ownership route's wire name: units_changed arrives, the documented units_change does not (weekly run 37223455933)");
  deep(own.renames, { units_change: "units_changed" }, "declared as a rename of the spec's name");
  deep(Object.fromEntries(Object.entries(committed.ops).filter(([, e]) => e.renames).map(([o, e]) => [o, e.renames])), WIRE_RENAMES,
    "and the code's WIRE_RENAMES says the same, so the reducer, the manifest and the fixtures name one rename");
}

{
  const FIXTURES = fs.readdirSync(path.join(ROOT, "tests")).filter((f) => /^fixtures-.*\.json$/.test(f)).sort();
  const PHRASES = /verbatim|live probe|probe-report/i;
  const REGENERATED = ["fixtures-flows-legs-probe.json", "fixtures-flows-positioning.json", "fixtures-live-probe.json", "fixtures-vol-probe.json"];
  const LEGACY = [];
  const sourceOf = (file) => {
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", file), "utf8"));
    if (!doc || Array.isArray(doc) || typeof doc !== "object") return "";
    const fields = [doc.source, doc.provenance && doc.provenance.nature, doc.provenance && doc.provenance.source, doc.provenance && doc.provenance.generator];
    return fields.filter((v) => typeof v === "string").join(" ");
  };
  ok(FIXTURES.length >= 14, `the fixture sources are read from every tests/fixtures-*.json (${FIXTURES.length})`);
  deep(FIXTURES.filter((f) => !LEGACY.includes(f) && PHRASES.test(sourceOf(f))), [],
    "NO FIXTURE SAYS IT IS VENDOR DATA: no source field of a fixture calls its rows verbatim, from a live probe or from a probe report; new fixtures are synthetic and name their generator");
  deep(LEGACY.filter((f) => !REGENERATED.includes(f)), [],
    "the legacy list can only shrink: it may name only the four probe-derived fixtures of 2026-09-23, and no other fixture is ever added to it");
  eq(LEGACY.length, 0, "and it is empty: all four were regenerated as synthetic bodies by tests/gen-probe-fixtures.py");
  const probeShapes = createHash("sha256").update(fs.readFileSync(path.join(ROOT, "scripts/flows-probe-shapes.json"))).digest("hex");
  for (const f of REGENERATED) {
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", f), "utf8"));
    ok(FIXTURES.includes(f) && doc.provenance && doc.provenance.generator === "tests/gen-probe-fixtures.py", `${f} names its generator`);
    ok(/synthetic/.test(doc.provenance.nature) && /not vendor data/.test(doc.provenance.nature) && /not vendor data/.test(doc.source), `${f} says it is synthetic and not feed data`);
    eq(doc.provenance.shapesSha256, probeShapes, `${f} was built to this shape manifest: if scripts/flows-probe-shapes.json moved, run python3 tests/gen-probe-fixtures.py and read the diff`);
  }
  ok(PHRASES.test("Rows are the probe's printed first row, verbatim") && PHRASES.test("Unusual Whales live probe") && PHRASES.test("nl/probe-report.json") && !PHRASES.test("synthetic bodies built to the schema"),
    "the phrases catch the three spellings and spare a synthetic source");
  const dossier = JSON.parse(fs.readFileSync(path.join(ROOT, "tests/fixtures-dossier-vendor.json"), "utf8"));
  ok(/synthetic/.test(dossier.provenance.nature) && /not vendor data/.test(dossier.provenance.nature), "the dossier fixtures say they are synthetic");
  eq(dossier.provenance.generator, "tests/gen-dossier-fixtures.py", "and name the generator that wrote them");
  eq(dossier.provenance.shapesSha256, createHash("sha256").update(fs.readFileSync(path.join(ROOT, "scripts/flows-probe-shapes.json"))).digest("hex"),
    "THE FIXTURES WERE BUILT TO THIS SHAPE MANIFEST: scripts/flows-probe-shapes.json still hashes to the value the generator recorded; if it moved, run python3 tests/gen-dossier-fixtures.py and read the diff");
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/flows-probe-shapes.json"), "utf8"));
  const walk = (value, into) => {
    if (Array.isArray(value)) for (const v of value) walk(v, into);
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) { into.add(k); walk(v, into); }
    return into;
  };
  for (const [id, opName] of Object.entries(dossier.ops)) {
    const entry = manifest.ops[opName];
    ok(entry, `${opName}: the manifest has an observed shape`);
    const wire = new Set([...dossier.documented[opName].filter((n) => !(entry.unseen || []).includes(n)), ...(entry.undocumented || []), "data"]);
    const stray = [...walk(dossier.bodies[id], new Set())].filter((k) => !wire.has(k) && !/^\d+$/.test(k));
    deep(stray, [], `${opName}: every key of the fixture body is a name the wire carried (documented and seen, or observed beyond the documentation)`);
  }
  const holders = dossier.bodies.ownership.data;
  ok(holders.length > 0 && holders.every((h) => Object.hasOwn(h, "units_changed") && !Object.hasOwn(h, "units_change")), "the ownership fixture carries the wire's units_changed and not the spec's units_change");
  deep(dossier.renames, { "/api/institution/{ticker}/ownership": { units_change: "units_changed" } }, "and records the rename it applied");
}

{
  const { loadMutated } = await import("./truth/mutants.mjs");
  const here = JSON.stringify(new URL("../scripts/flows-probe.mjs", import.meta.url).href);
  const planted = (transforms, salt) => loadMutated("scripts/flows-probe.mjs", [
    ...transforms,
    ["new URL(\"./flows-probe-list.json\", import.meta.url)", `new URL("./flows-probe-list.json", ${here})`],
    ["new URL(\"./flows-probe-shapes.json\", import.meta.url)", `new URL("./flows-probe-shapes.json", ${here})`],
    ["fileURLToPath(import.meta.url) === process.argv[1]", "false"],
  ], { salt });
  const script = (statuses) => {
    const sleeps = [];
    let n = 0;
    const deps = {
      fetchImpl: async () => { const status = statuses[Math.min(n, statuses.length - 1)]; n++; return new Response(status === 200 ? "{\"data\":[{\"a\":1}]}" : "upstream connect error", { status }); },
      key: "k", pace: async () => {}, now: () => 0, sleep: async (ms) => { sleeps.push(ms); },
    };
    return { deps, sleeps, count: () => n };
  };
  const once = script([503, 200]);
  const healed = await probe.callVendor("https://vendor.test/x", once.deps);
  deep([healed.status, healed.again, once.count(), once.sleeps], [200, 1, 2, [probe.SERVER_RETRY_MS]],
    "THE WEEKLY PROBE OF 2026-11-08: a single 503 from the feed's edge is asked again once, after two seconds, and the answer is read");
  const down = script([503]);
  const dead = await probe.callVendor("https://vendor.test/x", down.deps);
  deep([dead.status, dead.again, down.count()], [503, 1, 2], "an operation that answers 5xx twice is still a 5xx, asked exactly twice");
  deep(probe.strictVerdict([{ id: "x", op: "/x", cls: "5xx", status: 503, again: 1 }], {}).failures, ["FAIL x 503"], "and the strict run still fails on it");
  const refused = script([422]);
  deep([(await probe.callVendor("https://vendor.test/x", refused.deps)).status, refused.count()], [422, 1], "a 4xx is an answer and is never asked again");
  const stubborn = await planted([["if (response.status >= 500 && again < MAX_SERVER_RETRIES) {", "if (false) {"]], checks);
  const one = script([503, 200]);
  eq((await stubborn.callVendor("https://vendor.test/x", one.deps)).status, 503, "PLANTED WRONG BUILD, a probe that never asks a 5xx again: one upstream reset fails the week, which the real probe reads past");
  const endless = await planted([["export const MAX_SERVER_RETRIES = 1;", "export const MAX_SERVER_RETRIES = 4;"]], checks + 1);
  const five = script([503]);
  await endless.callVendor("https://vendor.test/x", five.deps);
  ok(five.count() > 2, "PLANTED WRONG BUILD, a probe that keeps asking a failing operation: it spends more than two calls, which the real probe does not");

  const weekly = JSON.parse(fs.readFileSync(new URL("../scripts/flows-probe-list.json", import.meta.url), "utf8"));
  const used = weekly.probes.filter((p) => p.tier === "used");
  const of = (op) => used.filter((p) => p.op === op);
  ok(of("/api/etfs/{ticker}/info").length === 1 && of("/api/etfs/{ticker}/info")[0].path === "/api/etfs/SPY/info" &&
     of("/api/etfs/{ticker}/weights").length === 1 && of("/api/etfs/{ticker}/weights")[0].path === "/api/etfs/SPY/weights",
    "the fund routes are probed with a fund: a stock answers data null and empty lists, which proves no field the code reads");
  ok(of("/api/stock/{ticker}/option-chains").length === 1 && of("/api/stock/{ticker}/option-chains")[0].query.greeks === "true",
    "the option chain is probed only as the nightly reads it, with greeks=true: without it the feed sends bare symbol strings and no field can arrive");
  const eb = of("/api/option-trades/exchange-breakdown/{date}");
  ok(eb.length === 1 && eb[0].query.by_trade_code === "true" && Array.isArray(eb[0].query["ticker[]"]),
    "the exchange breakdown is probed as the Worker's venue read asks it, by trade code for one name, which is the only form that carries trade_code");
  ok(/pathFor\("option-chains", \{ ticker: t \}\), \{ greeks: true, \.\.\.day \}/.test(fs.readFileSync(new URL("../scripts/flows-legs/voldesk.mjs", import.meta.url), "utf8")),
    "and the nightly's audit asks for the chain with greeks=true");
}

console.log(`✓ flows-probe: ${checks} assertions — a registry that declares each vendor operation once, with no vendor path spelled ` +
  `anywhere else and the probe's strict read list derived from it, a spec reader whose diff names added, removed and changed ` +
  `operations, parameters, deprecations, plan sentences and changelog entries, a value-free shape manifest the dossier fixture ` +
  `generator is held to, no fixture that calls itself feed data, a probe list whose used label is true (every feed path a ` +
  `production call site names is probed as used, and nothing else is), the live-only operations named, the eight ` +
  `entitlement routes asked for AAPL and NVDA (a refusal a finding, not a failure), output that names keys, types, ` +
  `fill counts and documented enum tokens and never a feed value, every token filled from one session date (weekly, both monthlies, ` +
  `the next session, calendar look-backs) with the session itself read from SPY's daily candles the way the ` +
  `pipeline reads it, the pipeline's base URL, Bearer header, missing User-Agent and array encoding held in parity ` +
  `by reading the pipeline's own source, bound values taken from the largest open interest and skipped rather than ` +
  `guessed when absent and printed by their template name, rows found under data, si, chains, trades or a ` +
  `{latest, history} object, a key union typed over every row with numbers-as-strings marked, the spec's documented names diffed against what arrived so a ` +
  `renamed field like call_gex is named in the summary, calls paced 250 ms apart with a 429 retried on its ` +
  `Retry-After, exit 1 only when nothing answered — or, strict, on an unexpected refusal or a field the code reads ` +
  `that did not arrive — a weekly strict workflow whose inputs reach the script through the environment and never ` +
  `the shell, and the key absent from every printed line — raw, escaped, URL-encoded, ` +
  `echoed in a header, or cut in half by a clip`);
