import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { COURSE_TOPICS, SITE_ORIGIN } from "../shared/course-seo.js";
import { MARKET_INDICES } from "../shared/markets.js";
import { applyMastery } from "../shared/mastery.js";
import { signSession } from "../shared/session.js";
import { signFlowsSession } from "../shared/flows-auth.js";
import { HOUSEKEEPING_CRON, SUMMARY_CRON } from "../shared/flows-live-worker.js";
import { REPO_ROOT, SESSION_SECRET, FLOWS_TEST_USER, startWorker } from "./worker-server.mjs";

const quotes = await (async () => {
  const state = { hits: 0, mode: "ok", delayMs: 0 };
  const bar = (day) => Date.UTC(2026, 8, day, 13, 30) / 1000;
  const chart = (symbol) => ({ chart: { result: [{
    meta: { currency: "USD", symbol, gmtoffset: -14400, regularMarketPrice: 105, chartPreviousClose: 90, regularMarketTime: Date.UTC(2026, 8, 25, 20, 0) / 1000 },
    timestamp: [21, 22, 23, 24, 25].map(bar),
    indicators: { quote: [{ close: [100, 101, 102, 103, 105] }] },
  }], error: null } });
  const stub = http.createServer((req, res) => {
    const symbol = /^\/v8\/finance\/chart\/([^?]+)/.exec(req.url);
    state.hits++;
    const answer = () => {
      if (!symbol || state.mode === "fail") { res.writeHead(503, { "Content-Type": "application/json" }); res.end("{}"); return; }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(chart(decodeURIComponent(symbol[1]))));
    };
    if (state.delayMs > 0) setTimeout(answer, state.delayMs); else answer();
  });
  await new Promise((resolve) => stub.listen(0, "127.0.0.1", resolve));
  return { state, base: `http://127.0.0.1:${stub.address().port}`, close: () => new Promise((resolve) => stub.close(resolve)) };
})();
const server = await startWorker({ extraVars: [`MARKET_QUOTE_ORIGIN:${quotes.base}`, "FLOWS_SPECULATE:on"] });
const base = server.baseURL;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const rawFetch = globalThis.fetch;
const LAB_MUTATION = /^\/api\/(?:progress|stats|placement|mastery|v2\/(?:progress|attempt|preferences|project))$/;
const LAB_WINDOW_MS = 61_000;
const LAB_PACED = 28;
const labSent = new Map();
globalThis.fetch = async (input, init = {}) => {
  const target = new URL(typeof input === "string" ? input : input.url);
  const method = String(init.method || "GET").toUpperCase();
  const key = new Headers(init.headers).get("cookie");
  if ((method === "PUT" || method === "DELETE") && key && target.origin === new URL(base).origin && LAB_MUTATION.test(target.pathname)) {
    for (;;) {
      const now = Date.now();
      const sent = (labSent.get(key) || []).filter((t) => now - t < LAB_WINDOW_MS);
      if (sent.length < LAB_PACED) { sent.push(now); labSent.set(key, sent); break; }
      labSent.set(key, sent);
      await sleep(sent[0] + LAB_WINDOW_MS - now + 25);
    }
  }
  return rawFetch(input, init);
};
async function pollUntil(probe, timeoutMs) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > until) return null;
    await sleep(100);
  }
}
const assetVersion = (await readFile(path.join(REPO_ROOT, "assets/version.txt"), "utf8")).trim();
const fontsVersion = (await readFile(path.join(REPO_ROOT, "assets/fonts-version.txt"), "utf8")).trim();
const TEST_SESSION_TTL_MS = 10 * 60 * 1000;
const securityHeaders = [
  "strict-transport-security", "x-content-type-options", "referrer-policy",
  "x-frame-options", "cross-origin-opener-policy", "permissions-policy",
  "x-permitted-cross-domain-policies",
];

const decode = (value) => String(value).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const attr = (html, selector, name = "content") => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tag = html.match(new RegExp(`<[^>]+${escaped}[^>]*>`, "i"));
  if (!tag) return null;
  const value = tag[0].match(new RegExp(`${name}="([^"]*)"`, "i"));
  return value ? decode(value[1]) : null;
};

function scriptNonce(response) {
  const policy = response.headers.get("content-security-policy") || "";
  const nonces = [...policy.matchAll(/'nonce-([^']*)'/g)];
  assert.equal(nonces.length, 1, `${response.url}: the HTML CSP carries exactly one nonce`);
  const holder = policy.split("; ").find((directive) => directive.includes(nonces[0][0]));
  assert.match(holder, /^script-src 'self' /, `${response.url}: the nonce is a script-src source`);
  assert.match(nonces[0][1], /^[A-Za-z0-9+\/]{22}==$/, `${response.url}: the nonce is the base64 of 16 bytes`);
  assert.equal(Buffer.from(nonces[0][1], "base64").length, 16, `${response.url}: the nonce decodes to 16 bytes`);
  return nonces[0][1];
}

function assertSecurity(response, html = false) {
  for (const name of securityHeaders) assert(response.headers.get(name), `${name} missing on ${response.url}`);
  assert.equal(!!response.headers.get("content-security-policy"), html, `CSP scope wrong on ${response.url}`);
  if (html) scriptNonce(response);
}

async function json(response, status) {
  assert.equal(response.status, status, `${response.url}: unexpected status`);
  assert.match(response.headers.get("content-type") || "", /^application\/json\b/, `${response.url}: expected JSON`);
  assert.equal(response.headers.get("cache-control"), "no-store", `${response.url}: API must not cache`);
  assertSecurity(response, false);
  return response.json();
}

async function learningJSON(response, status, generation) {
  assert.equal(
    response.headers.get("x-iewt-generation"),
    String(generation),
    `${response.url}: sync generation header`,
  );
  const body = await json(response, status);
  assert.equal(body.generation, generation, `${response.url}: sync generation body`);
  return body;
}

try {
  const root = await fetch(base + "/");
  assert.equal(root.status, 200);
  assert.equal(root.headers.get("cache-control"), "no-cache");
  assert.equal(root.headers.get("clear-site-data"), null, "one-time cache purge is retired");
  assertSecurity(root, true);
  assert.match(root.headers.get("content-security-policy") || "", /https:\/\/static\.cloudflareinsights\.com/, "CSP must allow Cloudflare Web Analytics");
  const again = await fetch(base + "/");
  await again.arrayBuffer();
  assert.notEqual(scriptNonce(again), scriptNonce(root), "every HTML response carries a fresh script-src nonce for the edge's injected scripts");
  const rootHtml = await root.text();
  assert.match(rootHtml, /In Econometrics We Trust/);
  assert.match(rootHtml, /id="marketBoard"/, "landing page must carry the market-clock mount point");
  assert.match(rootHtml, new RegExp(`market-clock\\.js\\?v=${assetVersion}`), "market-clock script must be versioned to the asset version");
  assert.match(rootHtml, /id="marketTicker"/, "landing page must carry the price-ticker mount point");
  assert.match(rootHtml, new RegExp(`market-ticker\\.js\\?v=${assetVersion}`), "market-ticker script must be versioned to the asset version");

  assert.match(rootHtml, /id="marketDisclaimer"/, "landing page must carry the data disclaimer");
  assert.match(rootHtml, /information and educational purposes only/i, "disclaimer must state informational purpose");
  assert.match(rootHtml, /investment, financial, legal, or tax advice/i, "disclaimer must decline to give advice");
  assert.match(rootHtml, /accept no liability/i, "disclaimer must waive liability");

  const markets = await fetch(base + "/api/markets");
  assert.equal(markets.status, 200, "/api/markets must be reachable");
  assert.match(markets.headers.get("content-type") || "", /^application\/json\b/, "/api/markets must be JSON");
  assert.equal(markets.headers.get("cache-control"), "public, max-age=300", "/api/markets must be browser-cacheable, not no-store");
  assertSecurity(markets, false);
  const marketBody = await markets.json();
  assert(Array.isArray(marketBody.quotes), "/api/markets must return a quotes array");
  assert(Number.isFinite(marketBody.updatedAt), "/api/markets must return an updatedAt timestamp");
  for (const quote of marketBody.quotes) {
    assert(typeof quote.label === "string" && Number.isFinite(quote.price) && Number.isFinite(quote.changePct) && typeof quote.currency === "string",
      "each quote must carry label/price/changePct/currency");
  }
  for (const quote of marketBody.quotes) {
    assert(Math.abs(quote.changePct - (105 / 103 - 1) * 100) < 1e-9,
      "the day change is against the previous session's close (103) from the same response, never chartPreviousClose (90), the close before the range");
    assert.equal(quote.prevClose, 103, "each quote carries the base its change was measured against");
    assert.equal(quote.prevDay, "2026-09-24", "and the session that base closed");
    assert.equal(quote.asOfDay, "2026-09-25", "and the session its own price belongs to");
    assert.equal(quote.asOf, Date.UTC(2026, 8, 25, 20, 0), "and its own instant, not the snapshot's fetch time");
  }
  assert.equal((await fetch(base + "/api/markets", { method: "POST" })).status, 405, "/api/markets is read-only");

  const indexCount = MARKET_INDICES.length;
  assert.equal(marketBody.quotes.length, indexCount,
    "A DATABASE WITH NO SNAPSHOT fetches inline: the first reader waits for every index and gets all of them");
  assert.equal(quotes.state.hits, indexCount, "one quote request per index");
  assert(Date.now() - marketBody.updatedAt < 60000, "stamped when the quotes were fetched");
  const fresh = await (await fetch(base + "/api/markets")).json();
  assert.equal(fresh.updatedAt, marketBody.updatedAt, "a fresh snapshot is served as stored");
  assert.equal(quotes.state.hits, indexCount, "with no quote request");

  const seedStale = (updatedAt) => server.d1(
    `UPDATE market_snapshot SET payload='${JSON.stringify({ quotes: [], updatedAt })}', updated_at=${updatedAt} WHERE id=1`);
  const readMarkets = async () => (await fetch(base + "/api/markets")).json();
  const landed = (staleAt) => pollUntil(async () => {
    const body = await readMarkets();
    return body.updatedAt !== staleAt ? body : null;
  }, 10000);

  const staleAt = Date.now() - 46 * 60 * 1000;
  await seedStale(staleAt);
  quotes.state.hits = 0;
  quotes.state.delayMs = 1500;
  const t0 = performance.now();
  const stale = await readMarkets();
  const waited = performance.now() - t0;
  assert.equal(stale.updatedAt, staleAt,
    "A STALE SNAPSHOT IS SERVED AT ONCE, as stored, with the updatedAt of the quotes it holds");
  assert(waited < 1200, `and the reader never waits for the refresh (${waited.toFixed(0)} ms against a 1500 ms quote answer)`);
  const refreshed = await landed(staleAt);
  assert(refreshed, "the refresh lands afterwards, in the background");
  assert.equal(refreshed.quotes.length, indexCount, "with every index");
  assert(refreshed.updatedAt > staleAt, "and a newer updatedAt");
  assert.equal(quotes.state.hits, indexCount,
    "from one refresh, although every poll read the stale row while it was in flight");

  const staleAgain = Date.now() - 50 * 60 * 1000;
  await seedStale(staleAgain);
  quotes.state.hits = 0;
  const pair = await Promise.all([readMarkets(), readMarkets()]);
  assert.deepEqual(pair.map((body) => body.updatedAt), [staleAgain, staleAgain],
    "TWO CONCURRENT STALE READS are both served the stored snapshot");
  assert(await landed(staleAgain), "and the refresh lands");
  assert.equal(quotes.state.hits, indexCount, "once: single-flight per isolate, never two refreshes at a time");

  const staleFailing = Date.now() - 47 * 60 * 1000;
  await seedStale(staleFailing);
  quotes.state.hits = 0;
  quotes.state.delayMs = 0;
  quotes.state.mode = "fail";
  assert.equal((await readMarkets()).updatedAt, staleFailing, "when the quote source fails the stored snapshot is served");
  assert(await pollUntil(async () =>
    !(await server.d1("SELECT updated_at FROM market_snapshot WHERE id=1")).includes(String(staleFailing)), 10000),
  "the failed attempt re-dates the row so readers stop retrying");
  assert.equal(quotes.state.hits, indexCount, "after one attempt");
  assert.equal((await readMarkets()).updatedAt, staleFailing,
    "while the snapshot keeps the updatedAt of the quotes it holds: a failed refresh never re-stamps old quotes as new");
  await sleep(300);
  assert.equal(quotes.state.hits, indexCount, "and the next reader triggers no new attempt");
  quotes.state.mode = "ok";

  const tick = async (cron, iso) => {
    const res = await fetch(base + `/cdn-cgi/handler/scheduled?cron=${encodeURIComponent(cron)}&time=${Date.parse(iso)}`);
    await res.text();
    return res.status;
  };
  const saturdayNoon = Date.parse("2026-09-26T12:00:00Z");
  await seedStale(saturdayNoon - 20 * 60 * 1000);
  quotes.state.hits = 0;
  assert.equal(await tick(HOUSEKEEPING_CRON, "2026-09-26T12:00:00Z"), 200, "the housekeeping cron fires through the real scheduled handler");
  await sleep(500);
  assert.equal(quotes.state.hits, 0, "OUTSIDE THE REFRESH WINDOW it leaves a 20-minute-old snapshot alone");
  await seedStale(saturdayNoon - 26 * 60 * 1000);
  await tick(HOUSEKEEPING_CRON, "2026-09-26T12:00:00Z");
  assert(await pollUntil(() => quotes.state.hits >= indexCount, 10000),
    "and refreshes a 26-minute-old one: older than its own 30-minute cadence can tolerate, so no reader meets one older than 45 minutes");
  await sleep(300);
  assert.equal(quotes.state.hits, indexCount, "with one request per index");
  await seedStale(Date.now());
  quotes.state.hits = 0;
  await tick(HOUSEKEEPING_CRON, "2026-09-23T14:00:00Z");
  assert(await pollUntil(() => quotes.state.hits >= indexCount, 10000), "INSIDE THE WINDOW every firing refreshes, whatever the age");
  await seedStale(saturdayNoon - 60 * 60 * 1000);
  quotes.state.hits = 0;
  assert.equal(await tick(SUMMARY_CRON, "2026-09-26T12:15:00Z"), 200, "the summary cron fires");
  await sleep(500);
  assert.equal(quotes.state.hits, 0, "and never touches the market snapshot: it is the housekeeping firing's job");

  const css = await fetch(base + `/assets/css/base.css?v=${assetVersion}`);
  assert.equal(css.headers.get("cache-control"), "public, max-age=31536000, immutable");
  const cssEtag = css.headers.get("etag");
  assertSecurity(css, false);
  const localCSS = await readFile(path.join(REPO_ROOT, "assets/css/base.css"), "utf8");
  assert.equal(await css.text(), localCSS, "response cloning changed CSS bytes");
  assert(cssEtag, "versioned asset ETag missing");
  const revalidatedCSS = await fetch(base + `/assets/css/base.css?v=${assetVersion}`, { headers: { "If-None-Match": cssEtag } });
  assert.equal(revalidatedCSS.status, 304);
  assert.equal(revalidatedCSS.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assertSecurity(revalidatedCSS, false);

  const unversioned = await fetch(base + "/assets/css/base.css");
  assert.equal(unversioned.status, 200);
  assert.equal(unversioned.headers.get("cache-control"), "public, max-age=31536000, immutable",
    "/assets/css|js|fonts/* is served asset-first and _headers matches by path, so the policy is immutable with or without ?v=; " +
    "that no static document emits an unversioned CSS/JS/font URL is proven in tests/contracts.mjs (every CSS/JS reference must carry ?v=<assets/version.txt>, " +
    "every woff2 reference ?v=<assets/fonts-version.txt>), and Worker-rendered Flows pages go through v() in shared/flows-pages.js");
  assertSecurity(unversioned, false);
  for (const asset of [`/assets/js/site.js?v=${assetVersion}`, `/assets/fonts/GoogleSans-italic-latin.woff2?v=${fontsVersion}`, "/assets/img/og.png"]) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200, `${asset}: missing`);
    assertSecurity(response, false);
  }
  const font = await fetch(base + `/assets/fonts/GoogleSans-latin.woff2?v=${fontsVersion}`);
  assert.equal(font.status, 200);
  assert.equal(font.headers.get("cache-control"), "public, max-age=31536000, immutable",
    "a woff2 URL carries the fonts token, so an asset bump leaves it, and the year-long cache behind it, untouched");
  assert.equal((await font.arrayBuffer()).byteLength, (await readFile(path.join(REPO_ROOT, "assets/fonts/GoogleSans-latin.woff2"))).byteLength,
    "response cloning changed font bytes");
  for (const [token, file] of [["/assets/version.txt", assetVersion], ["/assets/fonts-version.txt", fontsVersion]]) {
    const response = await fetch(base + token);
    assert.equal(response.status, 200, `${token}: missing from the static bundle`);
    assert.match(response.headers.get("content-type") || "", /^text\/plain\b/, `${token}: served as text`);
    assert.equal(response.headers.get("cache-control"), "public, max-age=3600",
      `${token}: a version token is never immutable, whichever tree it versions`);
    assert.equal((await response.text()).trim(), file, `${token}: the served token differs from the committed one`);
    assertSecurity(response, false);
  }
  const rules = await fetch(base + `/assets/data/flows-speculation.json?v=${assetVersion}`);
  assert.equal(rules.status, 200, "the page preparation rules are in the static bundle");
  assert.equal(rules.headers.get("content-type"), "application/speculationrules+json", "a browser reads preparation rules only under their own type, which _headers sets");
  assert.equal(rules.headers.get("cache-control"), "public, max-age=3600");
  assertSecurity(rules, false);
  for (const page of ["/", "/lab/", "/lab/ordinary-least-squares/", "/lab/review/", "/articles/"]) assert.equal((await fetch(base + page)).headers.get("speculation-rules"), `"/assets/data/flows-speculation.json?v=${assetVersion}"`, `${page}: the site's own pages say which documents a browser may fetch ahead`);
  const missing = await fetch(base + "/definitely-missing");
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get("speculation-rules"), null, "a missing address says nothing about what comes next");
  assertSecurity(missing, true);
  const missingVersioned = await fetch(base + `/definitely-missing.js?v=${assetVersion}`);
  assert.equal(missingVersioned.status, 404);
  assert.notEqual(missingVersioned.headers.get("cache-control"), "public, max-age=31536000, immutable");
  for (const missingAsset of [`/assets/js/definitely-missing.js?v=${assetVersion}`, "/assets/css/definitely-missing.css", `/assets/fonts/definitely-missing.woff2?v=${fontsVersion}`]) {
    const response = await fetch(base + missingAsset);
    assert.equal(response.status, 404, `${missingAsset}: must be a 404`);
    assertSecurity(response, false);
    assert.match(response.headers.get("content-type") || "", /text\/html/, `${missingAsset}: the asset layer answers with its 404 page, not the Worker`);
    assert.equal(response.headers.get("cache-control"), "public, max-age=31536000, immutable",
      `${missingAsset}: asset-first, so the asset layer answers a missing file with 404.html under the path's _headers policy and no CSP; ` +
      "DEPLOY.md §9 bumps assets/version.txt, and assets/fonts-version.txt when a font was involved, on the first forward deploy after a rollback so a URL that once 404'd is never referenced again");
  }
  for (const privatePath of ["/.wrangler/cache/cf.json", "/articles/_template/", "/CNAME"]) {
    assert.equal((await fetch(base + privatePath)).status, 404, `${privatePath} must not be a public asset`);
  }

  const robots = await fetch(base + "/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get("content-type") || "", /^text\/plain\b/);
  assert.equal((await robots.text()).trim(), "User-agent: *\nAllow: /\n\nSitemap: https://anilkaya.org/sitemap.xml");

  const sitemapResponse = await fetch(base + "/sitemap.xml");
  assert.equal(sitemapResponse.status, 200);
  assert.match(sitemapResponse.headers.get("content-type") || "", /xml/i);

  const sitemapVersioned = await fetch(base + "/sitemap.xml?v=9");
  assert.notEqual(sitemapVersioned.headers.get("cache-control"), "public, max-age=31536000, immutable", "only /assets/ paths may be cached immutably");
  const sitemap = await sitemapResponse.text();
  const sitemapURLs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(sitemapURLs, [
    SITE_ORIGIN + "/", SITE_ORIGIN + "/lab/", ...COURSE_TOPICS.map((topic) => SITE_ORIGIN + topic.path),
    SITE_ORIGIN + "/lab/projects/macro-forecasting-desk/",
    SITE_ORIGIN + "/lab/projects/fx-volatility-risk/",
    SITE_ORIGIN + "/lab/projects/factor-pricing-lab/",
    SITE_ORIGIN + "/lab/placement/",
    SITE_ORIGIN + "/lab/review/",
  ]);
  for (const canonicalURL of sitemapURLs) {
    const path = new URL(canonicalURL).pathname;
    const response = await fetch(base + path, { headers: { Cookie: "cachefix=1" } });
    assert.equal(response.status, 200, `${path}: sitemap URL must return 200`);
    const html = await response.text();
    assert.equal(attr(html, 'rel="canonical"', "href"), canonicalURL, `${path}: sitemap URL must self-canonicalize`);
    assert(!/content="[^"]*noindex/i.test(html), `${path}: sitemap URL must not be noindex`);
  }

  const articles = await fetch(base + "/articles/", { headers: { Cookie: "cachefix=1" } });
  assert.equal(articles.status, 200);
  const articlesHTML = await articles.text();
  assert.equal(attr(articlesHTML, 'name="robots"'), "noindex,follow");
  assert.equal(attr(articlesHTML, 'rel="canonical"', "href"), SITE_ORIGIN + "/articles/");
  assert(!sitemap.includes("/articles/"), "noindexed Articles placeholder must not be in sitemap");

  for (const unknown of ["/lab/not-a-course", "/lab/not-a-course/"]) {
    const response = await fetch(base + unknown);
    assert.equal(response.status, 404, `${unknown}: unknown clean slug must be a 404`);
    const html = await response.text();
    assert.equal(attr(html, 'name="robots"'), "noindex", `${unknown}: 404 must be noindex`);
    assert.equal(attr(html, 'rel="canonical"', "href"), null, `${unknown}: 404 must not canonicalize`);
    const head = await fetch(base + unknown, { method: "HEAD" });
    assert.equal(head.status, 404, `${unknown}: HEAD status`);
    assert.equal(await head.text(), "", `${unknown}: HEAD body must be empty`);
  }

  for (const topic of COURSE_TOPICS) {
    for (const method of ["GET", "HEAD"]) {
      const response = await fetch(base + `/lab/course?m=${topic.id}`, { method, redirect: "manual" });
      assert.equal(response.status, 308, `${topic.id} ${method}: legacy course redirect`);
      assert.equal(response.headers.get("location"), base + topic.path);
      if (method === "HEAD") assert.equal(await response.text(), "", `${topic.id}: HEAD redirect body must be empty`);
    }
  }

  for (const legacy of [
    "/lab/course.html?m=ols", "/lab/course/?m=ols",
    "/lab/lesson?m=ols", "/lab/lesson.html?m=ols", "/lab/lesson/?m=ols",
  ]) {
    const response = await fetch(base + legacy, { redirect: "manual" });
    assert.equal(response.status, 308, `${legacy}: expected permanent canonical redirect`);
    assert.equal(response.headers.get("location"), base + "/lab/ordinary-least-squares/");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assertSecurity(response, false);
  }

  for (const missingTopic of ["/lab/course", "/lab/course?m=unknown", "/lab/course?m=constructor", "/lab/lesson?m=unknown"]) {
    const response = await fetch(base + missingTopic, { redirect: "manual" });
    assert.equal(response.status, 308, `${missingTopic}: generic course shell must not be indexable`);
    assert.equal(response.headers.get("location"), base + "/lab/");
  }

  for (const topic of COURSE_TOPICS) {
    const noSlash = await fetch(base + topic.path.slice(0, -1), { redirect: "manual" });
    assert.equal(noSlash.status, 308, `${topic.id}: missing-slash URL must canonicalize`);
    assert.equal(noSlash.headers.get("location"), base + topic.path);

    const response = await fetch(base + topic.path + "?utm_source=regression", { headers: { Cookie: "cachefix=1" } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-cache");
    assert.equal(response.headers.get("etag"), null, `${topic.id}: backing ETag leaked after rewrite`);
    assertSecurity(response, true);
    const html = await response.text();
    const pageText = decode(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ");
    assert.equal(decode(html.match(/<title>([^<]+)<\/title>/)?.[1]), topic.pageTitle, `${topic.id}: title`);
    assert.equal(attr(html, 'name="description"'), topic.description, `${topic.id}: description`);
    assert.equal(attr(html, 'rel="canonical"', "href"), SITE_ORIGIN + topic.path, `${topic.id}: canonical`);
    assert.equal(attr(html, 'property="og:url"'), SITE_ORIGIN + topic.path, `${topic.id}: og:url`);
    assert.equal(attr(html, 'property="og:site_name"'), "Anıl Kaya", `${topic.id}: site name`);
    assert.equal(attr(html, 'property="og:image"'), SITE_ORIGIN + topic.image, `${topic.id}: image`);
    assert.equal(attr(html, 'name="twitter:image"'), SITE_ORIGIN + topic.image, `${topic.id}: Twitter image`);
    assert.match(html, new RegExp(`<h1>${topic.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/&/g, "&amp;")}</h1>`), `${topic.id}: raw HTML H1`);

    assert.match(html, new RegExp(`<link[^>]+rel="preload"[^>]+crossorigin="anonymous"[^>]+href="/assets/data/courses/${topic.id}/manifest\\.json\\?v=${assetVersion}"`), `${topic.id}: manifest preload missing, mis-versioned, or not CORS-matched`);
    const courseManifest = JSON.parse(await readFile(path.join(REPO_ROOT, `assets/data/courses/${topic.id}/manifest.json`), "utf8"));
    const firstModuleHref = `/assets/data/courses/${topic.id}/${courseManifest.modules[0].id}.json?v=${assetVersion}`;
    const field = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
    const preloads = [...html.matchAll(/<link\b[^>]*\srel="preload"[^>]*>/g)].map(([tag]) => ({
      as: field(tag, "as"), crossorigin: field(tag, "crossorigin"), href: field(tag, "href"),
    })).filter((link) => link.href && link.href.startsWith("/assets/data/courses/"));
    assert.deepEqual(preloads, [
      { as: "fetch", crossorigin: "anonymous", href: `/assets/data/courses/${topic.id}/manifest.json?v=${assetVersion}` },
      { as: "fetch", crossorigin: "anonymous", href: firstModuleHref },
    ], `${topic.id}: the head must preload the manifest and the first module exactly as lab-course.js fetches them`);
    const firstModule = await fetch(base + firstModuleHref);
    assert.equal(firstModule.status, 200, `${topic.id}: preloaded first module is missing`);
    assert.equal((await firstModule.json()).module.id, courseManifest.modules[0].id, `${topic.id}: preloaded first module is not the manifest's first module`);
    for (const module of topic.modules) assert(pageText.includes(module.title), `${topic.id}: missing crawlable module ${module.title}`);
    for (const related of COURSE_TOPICS.filter((item) => item.id !== topic.id)) {
      assert(html.includes(`href="${related.path}"`), `${topic.id}: missing related link to ${related.id}`);
    }
    const script = html.match(/<script id="courseStructuredData" type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    assert(script, `${topic.id}: structured data missing`);
    const structured = JSON.parse(script);
    assert.deepEqual(structured["@graph"].map((entry) => entry["@type"]), ["Course", "BreadcrumbList"]);
    assert.equal(structured["@graph"][0]["@id"], SITE_ORIGIN + topic.path);
    assert.equal(structured["@graph"][0].url, SITE_ORIGIN + topic.path);
    assert.equal(structured["@graph"][0].educationalLevel, topic.level, `${topic.id}: education level`);
    assert.equal(structured["@graph"][0].provider["@id"], SITE_ORIGIN + "/#person", `${topic.id}: provider ID`);
    assert.equal(structured["@graph"][0].provider.url, SITE_ORIGIN + "/", `${topic.id}: provider URL`);
    assert.deepEqual(
      structured["@graph"][1].itemListElement.map((item) => item.item),
      [SITE_ORIGIN + "/", SITE_ORIGIN + "/lab/", SITE_ORIGIN + topic.path],
      `${topic.id}: breadcrumb URLs`,
    );

    const head = await fetch(base + topic.path, { method: "HEAD", headers: { Cookie: "cachefix=1" } });
    assert.equal(head.status, 200, `${topic.id}: HEAD status`);
    assert.equal(await head.text(), "", `${topic.id}: HEAD body must be empty`);
  }

  const conditionalCourse = await fetch(base + COURSE_TOPICS[0].path, { headers: { "If-None-Match": '"backing-asset-validator"', Cookie: "cachefix=1" } });
  assert.equal(conditionalCourse.status, 200, "rewritten metadata must not use the backing asset validator");
  assert.equal(conditionalCourse.headers.get("etag"), null);
  assert.match(await conditionalCourse.text(), /<title>Ordinary Least Squares — Econometrics Lab<\/title>/);

  assert.deepEqual(await json(await fetch(base + "/api/me", { headers: { Cookie: "session=%" } }), 200), { user: null });
  assert.deepEqual(await json(await fetch(base + "/api/bootstrap", { headers: { Cookie: "session=%" } }), 200), { user: null });
  assert.deepEqual(await json(await fetch(base + "/api/v2/bootstrap", { headers: { Cookie: "session=%" } }), 200), { user: null });
  const method = await fetch(base + "/api/me", { method: "POST" });
  const methodBody = await json(method, 405);
  assert.equal(method.headers.get("allow"), "GET");
  assert.equal(methodBody.error.code, "method_not_allowed");
  const bootstrapMethod = await fetch(base + "/api/bootstrap", { method: "POST" });
  assert.equal((await json(bootstrapMethod, 405)).error.code, "method_not_allowed");
  assert.equal(bootstrapMethod.headers.get("allow"), "GET");
  const academyBootstrapMethod = await fetch(base + "/api/v2/bootstrap", { method: "POST" });
  assert.equal((await json(academyBootstrapMethod, 405)).error.code, "method_not_allowed");
  assert.equal(academyBootstrapMethod.headers.get("allow"), "GET");
  assert.equal((await json(await fetch(base + "/api/v2/progress", { method: "PUT" }), 401)).error.code, "unauthorized");
  const academyProgressMethod = await fetch(base + "/api/v2/progress");
  assert.equal((await json(academyProgressMethod, 405)).error.code, "method_not_allowed");
  assert.equal(academyProgressMethod.headers.get("allow"), "PUT");
  assert.equal((await json(await fetch(base + "/api/progress"), 401)).error.code, "unauthorized");
  assert.equal((await json(await fetch(base + "/api/mastery"), 401)).error.code, "unauthorized");
  assert.equal((await json(await fetch(base + "/api/placement"), 401)).error.code, "unauthorized");
  const progressMethod = await fetch(base + "/api/progress", { method: "POST" });
  assert.equal((await json(progressMethod, 405)).error.code, "method_not_allowed");
  assert.equal(progressMethod.headers.get("allow"), "GET, PUT, DELETE");
  const statsMethod = await fetch(base + "/api/stats", { method: "DELETE" });
  assert.equal((await json(statsMethod, 405)).error.code, "method_not_allowed");
  assert.equal(statsMethod.headers.get("allow"), "GET, PUT");
  const masteryMethod = await fetch(base + "/api/mastery", { method: "DELETE" });
  assert.equal((await json(masteryMethod, 405)).error.code, "method_not_allowed");
  assert.equal(masteryMethod.headers.get("allow"), "GET, PUT");
  const placementMethod = await fetch(base + "/api/placement", { method: "POST" });
  assert.equal((await json(placementMethod, 405)).error.code, "method_not_allowed");
  assert.equal(placementMethod.headers.get("allow"), "GET, PUT, DELETE");
  assert.equal((await json(await fetch(base + "/api/progress", { method: "DELETE" }), 401)).error.code, "unauthorized");
  assert.equal((await json(await fetch(base + "/api/not-a-route"), 404)).error.code, "not_found");

  const authStart = await fetch(base + "/auth/google", { redirect: "manual" });
  assert.equal(authStart.status, 302);
  assert.equal(authStart.headers.get("cache-control"), "no-store");
  assert.match(authStart.headers.get("location") || "", /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);
  assert.match(authStart.headers.get("set-cookie") || "", /oauth_state=/);
  assertSecurity(authStart, false);
  const badCallback = await fetch(base + "/auth/callback?code=x&state=wrong", { redirect: "manual" });
  assert.equal(badCallback.status, 302);
  assert.equal(badCallback.headers.get("location"), base + "/lab/?auth=error");

  const logoutGet = await fetch(base + "/auth/logout", { redirect: "manual" });
  assert.equal((await json(logoutGet, 405)).error.code, "method_not_allowed");
  assert.equal(logoutGet.headers.get("allow"), "POST");

  const session = await signSession({ sub: "g_test", email: "test@example.com", name: "Test", exp: Date.now() + TEST_SESSION_TTL_MS }, SESSION_SECRET);
  const authWithoutGeneration = {
    Cookie: `session=${session}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Origin: base,
    "Sec-Fetch-Site": "same-origin",
    "X-IEWT-Owner": "g_test",
  };
  const auth = { ...authWithoutGeneration, "X-IEWT-Generation": "0" };
  const crossOriginLogout = await json(await fetch(base + "/auth/logout", {
    method: "POST",
    headers: { ...auth, Origin: "https://attacker.example", "Sec-Fetch-Site": "cross-site" },
  }), 403);
  assert.equal(crossOriginLogout.error.code, "forbidden", "cross-site sign-out must be rejected");
  const staleOwnerLogout = await json(await fetch(base + "/auth/logout", {
    method: "POST",
    headers: { ...auth, "X-IEWT-Owner": "g_other" },
  }), 409);
  assert.equal(staleOwnerLogout.error.code, "account_changed", "stale tabs must not sign out a new account");
  const logout = await fetch(base + "/auth/logout", { method: "POST", headers: auth });
  assert.deepEqual(await json(logout, 200), { ok: true });
  assert.match(logout.headers.get("set-cookie") || "", /session=;.*Max-Age=0/, "sign-out must clear the session cookie");

  await server.d1("DROP TABLE learning_sync");
  await server.d1("DROP TABLE mastery_attempts");
  await server.d1("DROP TABLE mastery");
  await server.d1("DROP TABLE placement");
  const emptyBootstrap = await learningJSON(await fetch(base + "/api/bootstrap", {
    headers: { Cookie: `session=${session}`, Accept: "application/json" },
  }), 200, 0);
  assert.deepEqual(emptyBootstrap, {
    user: { id: "g_test", email: "test@example.com", name: "Test" },
    progress: {},
    stats: { points: 0, streak: 0, last: null },
    mastery: {},
    placement: null,
    generation: 0,
  }, "bootstrap must hydrate every sanitized learning domain in one response");
  for (const headers of [
    { Cookie: `session=${session}`, Accept: "application/json" },
    { Cookie: `session=${session}`, Accept: "application/json", "X-IEWT-Owner": "g_test" },
  ]) {
    assert.deepEqual(
      await learningJSON(await fetch(base + "/api/progress", { headers }), 200, 0),
      { progress: {}, generation: 0 },
      "progress reads must allow an absent or matching owner",
    );
    assert.deepEqual(
      await learningJSON(await fetch(base + "/api/stats", { headers }), 200, 0),
      { stats: { points: 0, streak: 0, last: null }, generation: 0 },
      "stats reads must allow an absent or matching owner",
    );
    assert.deepEqual(
      await learningJSON(await fetch(base + "/api/mastery", { headers }), 200, 0),
      { mastery: {}, generation: 0 },
      "mastery reads must allow an absent or matching owner",
    );
    assert.deepEqual(
      await learningJSON(await fetch(base + "/api/placement", { headers }), 200, 0),
      { placement: null, generation: 0 },
      "placement reads must allow an absent or matching owner",
    );
  }
  for (const apiPath of ["/api/bootstrap", "/api/v2/bootstrap", "/api/progress", "/api/stats", "/api/mastery", "/api/placement"]) {
    const denied = await json(await fetch(base + apiPath, {
      headers: { Cookie: `session=${session}`, Accept: "application/json", "X-IEWT-Owner": "g_other" },
    }), 409);
    assert.equal(denied.error.code, "account_changed", `${apiPath}: mismatched read owner must be rejected`);
  }
  const missingOwnerAuth = {
    Cookie: `session=${session}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Origin: base,
    "Sec-Fetch-Site": "same-origin",
  };
  const mismatchedOwnerAuth = { ...auth, "X-IEWT-Owner": "g_other" };
  for (const [label, headers] of [["missing", missingOwnerAuth], ["mismatched", mismatchedOwnerAuth]]) {
    for (const [apiPath, init] of [
      ["/api/progress", { method: "PUT", headers, body: JSON.stringify({ model: "ols", done: [0] }) }],
      ["/api/stats", { method: "PUT", headers, body: JSON.stringify({ streak: 1, last: "2026-07-12" }) }],
      ["/api/mastery", { method: "PUT", headers, body: JSON.stringify({ itemId: "ols:ols-line-04", attemptId: "owner-check", correct: true, hinted: false, day: "2026-07-14" }) }],
      ["/api/placement", { method: "PUT", headers, body: JSON.stringify({ band: "foundation", score: 3, total: 15, completedDay: "2026-07-14", recommendedTopic: "ols" }) }],
      ["/api/v2/progress", { method: "PUT", headers, body: JSON.stringify({ courseId: "ols", stageId: "ols-line-01", complete: true }) }],
      ["/api/progress", { method: "DELETE", headers }],
    ]) {
      const denied = await json(await fetch(base + apiPath, init), 409);
      assert.equal(denied.error.code, "account_changed", `${apiPath}: ${label} owner must be rejected`);
    }
  }
  const crossOriginAuth = { ...auth, Origin: "https://attacker.example" };
  for (const [apiPath, init] of [
    ["/api/progress", { method: "PUT", headers: crossOriginAuth, body: JSON.stringify({ model: "ols", done: [0] }) }],
    ["/api/stats", { method: "PUT", headers: crossOriginAuth, body: JSON.stringify({ streak: 1, last: "2026-07-12" }) }],
    ["/api/mastery", { method: "PUT", headers: crossOriginAuth, body: JSON.stringify({ itemId: "ols:ols-line-04", attemptId: "origin-check", correct: true, hinted: false, day: "2026-07-14" }) }],
    ["/api/placement", { method: "PUT", headers: crossOriginAuth, body: JSON.stringify({ band: "foundation", score: 3, total: 15, completedDay: "2026-07-14", recommendedTopic: "ols" }) }],
    ["/api/v2/progress", { method: "PUT", headers: crossOriginAuth, body: JSON.stringify({ courseId: "ols", stageId: "ols-line-01", complete: true }) }],
    ["/api/progress", { method: "DELETE", headers: crossOriginAuth }],
  ]) {
    const denied = await json(await fetch(base + apiPath, init), 403);
    assert.equal(denied.error.code, "forbidden", `${apiPath}: cross-origin mutation must be denied`);
  }
  const fetchMetadataDenied = await json(await fetch(base + "/api/progress", {
    method: "DELETE",
    headers: { Cookie: `session=${session}`, "Sec-Fetch-Site": "cross-site" },
  }), 403);
  assert.equal(fetchMetadataDenied.error.code, "forbidden", "Sec-Fetch-Site must independently block cross-site mutations");

  for (const [label, generationHeaders] of [
    ["missing", authWithoutGeneration],
    ["malformed", { ...authWithoutGeneration, "X-IEWT-Generation": "00" }],
    ["mismatched", { ...authWithoutGeneration, "X-IEWT-Generation": "1" }],
  ]) {
    for (const [apiPath, body] of [
      ["/api/progress", { model: "ols", done: [0] }],
      ["/api/stats", { streak: 1, last: "2026-07-12" }],
      ["/api/mastery", { itemId: "ols:ols-line-04", attemptId: "generation-check", correct: true, hinted: false, day: "2026-07-14" }],
      ["/api/placement", { band: "foundation", score: 3, total: 15, completedDay: "2026-07-14", recommendedTopic: "ols" }],
      ["/api/v2/progress", { courseId: "ols", stageId: "ols-line-01", complete: true }],
    ]) {
      const response = await fetch(base + apiPath, {
        method: "PUT", headers: generationHeaders, body: JSON.stringify(body),
      });
      const denied = await json(response, 409);
      assert.equal(denied.error.code, "reset_required", `${apiPath}: ${label} generation must refresh state`);
      assert.equal(response.headers.get("x-iewt-generation"), "0", `${apiPath}: ${label} reset fence must return the current generation`);
    }
  }

  const putProgress = (done) => fetch(base + "/api/progress", { method: "PUT", headers: auth, body: JSON.stringify({ model: "ols", done }) });
  for (const response of await Promise.all([putProgress([0, 2]), putProgress([1, 3])])) {
    await learningJSON(response, 200, 0);
  }
  const progress = await learningJSON(
    await fetch(base + "/api/progress", { headers: { Cookie: `session=${session}` } }),
    200,
    0,
  );
  assert.deepEqual(progress.progress.ols.done, [0, 1, 2, 3], "concurrent snapshots must union");

  const badModel = await json(await fetch(base + "/api/progress", {
    method: "PUT", headers: auth, body: JSON.stringify({ model: "constructor", done: [0] }),
  }), 400);
  assert.equal(badModel.error.code, "invalid_progress");
  assert.equal((await json(await fetch(base + "/api/progress", {
    method: "PUT", headers: { ...auth, "Content-Type": "text/plain" }, body: "{}",
  }), 415)).error.code, "unsupported_media_type");
  assert.equal((await json(await fetch(base + "/api/progress", {
    method: "PUT", headers: { ...auth, "Content-Type": "text/application/json-evil" }, body: "{}",
  }), 415)).error.code, "unsupported_media_type");
  assert.equal((await json(await fetch(base + "/api/progress", {
    method: "PUT", headers: auth, body: "{" ,
  }), 400)).error.code, "invalid_json");
  assert.equal((await json(await fetch(base + "/api/progress", {
    method: "PUT", headers: auth, body: JSON.stringify({ model: "ols", done: [], padding: "x".repeat(17000) }),
  }), 413)).error.code, "payload_too_large");

  const initialStats = await json(await fetch(base + "/api/stats", { headers: { Cookie: `session=${session}` } }), 200);
  assert.equal(initialStats.stats.points, 40, "points must derive from four unique stages");
  const savedStats = await json(await fetch(base + "/api/stats", {
    method: "PUT", headers: auth, body: JSON.stringify({ points: 999999, streak: 3, last: "2026-7-12" }),
  }), 200);
  assert.deepEqual(savedStats.stats, { points: 40, streak: 3, last: "2026-07-12" }, "client points must not be trusted");
  const staleStats = await json(await fetch(base + "/api/stats", {
    method: "PUT", headers: auth, body: JSON.stringify({ streak: 99, last: "2026-07-11" }),
  }), 200);
  assert.deepEqual(staleStats.stats, { points: 40, streak: 3, last: "2026-07-12" }, "older writes must not regress stats");
  assert.equal((await json(await fetch(base + "/api/stats", {
    method: "PUT", headers: auth, body: JSON.stringify({ streak: 100000, last: "9999-12-31" }),
  }), 400)).error.code, "invalid_stats", "far-future activity must be rejected");

  const putPlacement = (value, headers = auth) => fetch(base + "/api/placement", {
    method: "PUT", headers, body: JSON.stringify(value),
  });
  const appliedPlacement = {
    band: "applied", score: 9, total: 15, completedDay: "2026-07-14", recommendedTopic: "did",
  };
  const savedPlacement = await learningJSON(await putPlacement({
    ...appliedPlacement, responses: ["must never be stored"], weakestTopic: "did",
  }), 200, 0);
  assert.deepEqual(savedPlacement.placement, appliedPlacement, "placement API must persist only the five-field summary");
  const olderPlacement = await learningJSON(await putPlacement({
    band: "foundation", score: 3, total: 15, completedDay: "2026-07-13", recommendedTopic: "ols",
  }), 200, 0);
  assert.deepEqual(olderPlacement.placement, appliedPlacement, "an older placement must not replace a newer checkpoint");
  for (const invalid of [
    { ...appliedPlacement, total: 14 },
    { ...appliedPlacement, band: "advanced" },
    { ...appliedPlacement, recommendedTopic: "constructor" },
    { ...appliedPlacement, completedDay: "9999-12-31" },
  ]) {
    assert.equal((await json(await putPlacement(invalid), 400)).error.code, "invalid_placement", "invalid placement summary was accepted");
  }
  assert.deepEqual(await learningJSON(await fetch(base + "/api/placement", {
    method: "DELETE", headers: auth,
  }), 200, 0), { ok: true, placement: null, generation: 0 }, "placement clear response drifted");
  assert.deepEqual(await learningJSON(await fetch(base + "/api/placement", {
    headers: { Cookie: `session=${session}`, "X-IEWT-Owner": "g_test" },
  }), 200, 0), { placement: null, generation: 0 }, "placement clear did not persist");
  const advancedPlacement = {
    band: "advanced", score: 13, total: 15, completedDay: "2026-07-15", recommendedTopic: "gmm",
  };
  assert.deepEqual((await learningJSON(await putPlacement(advancedPlacement), 200, 0)).placement, advancedPlacement);

  const masteryAttempt = (attemptId, correct, hinted = false, itemId = "ols:ols-line-04", headers = auth, day = "2026-07-14") =>
    fetch(base + "/api/mastery", {
      method: "PUT", headers,
      body: JSON.stringify({ itemId, attemptId, correct, hinted, day }),
    });
  const firstMastery = await learningJSON(await masteryAttempt("attempt-1", false), 200, 0);
  assert.deepEqual(firstMastery.record, {
    level: 0, dueDay: "2026-07-15", attempts: 1, correct: 0,
    lastResult: false, lastAttemptId: "attempt-1", updatedAt: firstMastery.record.updatedAt,
  }, "incorrect review must reset mastery and schedule tomorrow");
  assert.equal(firstMastery.duplicate, false);
  const retryMastery = await learningJSON(await masteryAttempt("attempt-1", false), 200, 0);
  assert.equal(retryMastery.duplicate, true, "a retried attempt must be identified as a duplicate");
  assert.equal(retryMastery.record.attempts, 1, "a retried attempt must not increment counters");
  assert.equal((await json(await masteryAttempt("attempt-1", true), 409)).error.code, "attempt_conflict", "attempt ids must not be reusable for different data");
  const secondMastery = await learningJSON(await masteryAttempt("attempt-2", true), 200, 0);
  assert.equal(secondMastery.record.level, 1);
  assert.equal(secondMastery.record.dueDay, "2026-07-15");
  assert.equal(secondMastery.record.attempts, 2);
  assert.equal(secondMastery.record.correct, 1);
  const thirdMastery = await learningJSON(await masteryAttempt("attempt-3", true), 200, 0);
  assert.equal(thirdMastery.record.level, 2);
  assert.equal(thirdMastery.record.dueDay, "2026-07-17", "level two must use the three-day interval");
  const hintedMastery = await learningJSON(await masteryAttempt("attempt-4", true, true), 200, 0);
  assert.equal(hintedMastery.record.level, 1, "hinted recall must cap mastery at level one");
  assert.equal(hintedMastery.record.dueDay, "2026-07-15");
  const masterySnapshot = await learningJSON(await fetch(base + "/api/mastery", {
    headers: { Cookie: `session=${session}`, "X-IEWT-Owner": "g_test" },
  }), 200, 0);
  assert.deepEqual(masterySnapshot.mastery["ols:ols-line-04"], hintedMastery.record);
  const hydrated = await learningJSON(await fetch(base + "/api/bootstrap", {
    headers: { Cookie: `session=${session}`, "X-IEWT-Owner": "g_test" },
  }), 200, 0);
  assert.deepEqual(hydrated, {
    user: { id: "g_test", email: "test@example.com", name: "Test" },
    progress: { ols: { done: [0, 1, 2, 3] } },
    stats: { points: 40, streak: 3, last: "2026-07-12" },
    mastery: { "ols:ols-line-04": hintedMastery.record },
    placement: advancedPlacement,
    generation: 0,
  }, "bootstrap must preserve granular API sanitization and generation semantics");
  assert.equal((await json(await masteryAttempt("unknown-item", true, false, "constructor"), 400)).error.code, "invalid_mastery_attempt");

  let parityRecord = null;
  const paritySteps = [
    { day: "2025-01-01", correct: true, hinted: false },
    { day: "2025-01-02", correct: true, hinted: false },
    { day: "2025-01-05", correct: true, hinted: false },
    { day: "2025-01-12", correct: true, hinted: false },
    { day: "2025-02-02", correct: true, hinted: false },
    { day: "2025-04-03", correct: true, hinted: false },
    { day: "2025-06-02", correct: true, hinted: true },
    { day: "2025-06-03", correct: false, hinted: false },
  ];
  for (const [index, step] of paritySteps.entries()) {
    const attemptId = `parity-${index + 1}`;
    const payload = await learningJSON(
      await masteryAttempt(attemptId, step.correct, step.hinted, "ols:ols-line-05", auth, step.day),
      200,
      0,
    );
    const expected = applyMastery(parityRecord, {
      ...step,
      attemptId,
      today: step.day,
      updatedAt: payload.record.updatedAt,
    });
    assert.deepEqual(payload.record, expected, `Worker mastery transition ${index + 1} drifted from the shared scheduler`);
    parityRecord = payload.record;
  }

  const concurrentMastery = await Promise.all([
    masteryAttempt("attempt-concurrent", true, false, "ols:ols-math-03"),
    masteryAttempt("attempt-concurrent", true, false, "ols:ols-math-03"),
  ]);
  const concurrentPayloads = await Promise.all(concurrentMastery.map((response) => learningJSON(response, 200, 0)));
  assert.deepEqual(concurrentPayloads.map((payload) => payload.duplicate).sort(), [false, true], "concurrent retry was applied more than once");
  assert(concurrentPayloads.every((payload) => payload.record.attempts === 1), "concurrent retry incremented mastery twice");

  const academyPut = (apiPath, body, headers = auth) => fetch(base + apiPath, {
    method: "PUT", headers, body: JSON.stringify(body),
  });
  const stableStage = { courseId: "ols", stageId: "ols-line-01", complete: true };
  const stableSaved = await learningJSON(await academyPut("/api/v2/progress", stableStage), 200, 0);
  assert.deepEqual(stableSaved.done, ["ols-line-01"]);
  const stableRetry = await learningJSON(await academyPut("/api/v2/progress", stableStage), 200, 0);
  assert.deepEqual(stableRetry.done, ["ols-line-01"], "stable completion retry must be idempotent");
  assert.equal((await json(await academyPut("/api/v2/progress", {
    courseId: "ols", stageId: "not-a-stage", complete: true,
  }), 400)).error.code, "invalid_progress");

  const skillId = "foundations.probability-models";
  const skillAttempt = (attemptId, correct, hinted, day) => academyPut("/api/v2/attempt", {
    attemptId, skillId, itemId: `${skillId}:v1`, correct, hinted, day,
  });
  const skillClean = await learningJSON(await skillAttempt("skill-clean", true, false, "2026-07-14"), 200, 0);
  assert.equal(skillClean.duplicate, false);
  assert.deepEqual({ level: skillClean.record.level, dueDay: skillClean.record.dueDay, attempts: skillClean.record.attempts }, {
    level: 1, dueDay: "2026-07-15", attempts: 1,
  });
  const skillDuplicate = await learningJSON(await skillAttempt("skill-clean", true, false, "2026-07-14"), 200, 0);
  assert.equal(skillDuplicate.duplicate, true);
  assert.equal(skillDuplicate.record.attempts, 1, "duplicate skill attempt incremented counters");
  assert.equal((await json(await skillAttempt("skill-clean", false, false, "2026-07-14"), 409)).error.code, "attempt_conflict");
  const skillHinted = await learningJSON(await skillAttempt("skill-hinted", true, true, "2026-07-15"), 200, 0);
  assert.deepEqual({ level: skillHinted.record.level, dueDay: skillHinted.record.dueDay }, { level: 1, dueDay: "2026-07-16" });
  const skillWrong = await learningJSON(await skillAttempt("skill-wrong", false, false, "2026-07-15"), 200, 0);
  assert.deepEqual({ level: skillWrong.record.level, dueDay: skillWrong.record.dueDay }, { level: 0, dueDay: "2026-07-16" });

  const orderSteps = [
    { day: "2026-03-01", correct: true, hinted: false },
    { day: "2026-03-02", correct: true, hinted: false },
    { day: "2026-03-05", correct: true, hinted: false },
  ];
  const orderItem = "ols:ols-math-04";
  let orderRecord = null;
  for (const [index, step] of orderSteps.entries()) {
    orderRecord = (await learningJSON(await masteryAttempt(`order-${index + 1}`, step.correct, step.hinted, orderItem, auth, step.day), 200, 0)).record;
  }
  assert(orderRecord.level >= 2, "an in-order correct streak should raise the review level");
  const beforeStale = { level: orderRecord.level, dueDay: orderRecord.dueDay, attempts: orderRecord.attempts, correct: orderRecord.correct };
  const staleMastery = (await learningJSON(await masteryAttempt("order-stale", false, false, orderItem, auth, "2026-01-01"), 200, 0)).record;
  assert.equal(staleMastery.level, beforeStale.level, "a stale wrong attempt must not rewind the mastery level");
  assert.equal(staleMastery.dueDay, beforeStale.dueDay, "a stale wrong attempt must not rewind the due day");
  assert.equal(staleMastery.correct, beforeStale.correct, "a stale wrong attempt must not change the correct count");
  assert.equal(staleMastery.attempts, beforeStale.attempts + 1, "a stale attempt must still record its counter");
  assert.equal(staleMastery.lastResult, false, "the stale attempt is still the latest recorded result");
  assert.equal(staleMastery.lastAttemptId, "order-stale");
  const resumeMastery = (await learningJSON(await masteryAttempt("order-resume", false, false, orderItem, auth, "2026-03-20"), 200, 0)).record;
  assert.equal(resumeMastery.level, 0, "an in-order wrong attempt must still reset the level");
  assert.equal(resumeMastery.dueDay, "2026-03-21", "an in-order wrong attempt schedules tomorrow");

  const orderSkill = "ols.least-squares-geometry";
  const orderSkillAttempt = (attemptId, correct, hinted, day) => academyPut("/api/v2/attempt", {
    attemptId, skillId: orderSkill, itemId: `${orderSkill}:v1`, correct, hinted, day,
  });
  let orderSkillRecord = null;
  for (const [index, step] of orderSteps.entries()) {
    orderSkillRecord = (await learningJSON(await orderSkillAttempt(`skill-order-${index + 1}`, step.correct, step.hinted, step.day), 200, 0)).record;
  }
  assert(orderSkillRecord.level >= 2, "an in-order skill streak should raise the level");
  const beforeStaleSkill = { level: orderSkillRecord.level, dueDay: orderSkillRecord.dueDay, attempts: orderSkillRecord.attempts };
  const staleSkill = (await learningJSON(await orderSkillAttempt("skill-order-stale", false, false, "2026-01-01"), 200, 0)).record;
  assert.equal(staleSkill.level, beforeStaleSkill.level, "a stale skill attempt must not rewind the level");
  assert.equal(staleSkill.dueDay, beforeStaleSkill.dueDay, "a stale skill attempt must not rewind the due day");
  assert.equal(staleSkill.attempts, beforeStaleSkill.attempts + 1, "a stale skill attempt must still record its counter");

  const preferences = { activePathId: "time-series", sessionMinutes: 45, weeklyGoalMinutes: 300 };
  assert.deepEqual((await learningJSON(await academyPut("/api/v2/preferences", preferences), 200, 0)).preferences, preferences);
  assert.equal((await json(await academyPut("/api/v2/preferences", {
    activePathId: "unknown", sessionMinutes: 45, weeklyGoalMinutes: 300,
  }), 400)).error.code, "invalid_preferences");

  const projectId = "macro-forecasting-desk";
  const projectBodies = ["inspect-vintage", "transform-series"].map((taskId) => ({
    projectId, mode: "guided", completedTaskIds: [taskId],
  }));
  for (const response of await Promise.all(projectBodies.map((body) => academyPut("/api/v2/project", body)))) {
    await learningJSON(response, 200, 0);
  }
  const projectSaved = await learningJSON(await academyPut("/api/v2/project", {
    projectId, mode: "unguided", completedTaskIds: ["fit-benchmark"],
  }), 200, 0);
  assert.deepEqual(projectSaved.project, {
    mode: "unguided", done: ["fit-benchmark", "inspect-vintage", "transform-series"],
  }, "concurrent project task updates must union atomically");
  assert.equal((await json(await academyPut("/api/v2/project", {
    projectId, mode: "guided", completedTaskIds: ["not-a-task"],
  }), 400)).error.code, "invalid_project");

  const academyHydrated = await learningJSON(await fetch(base + "/api/v2/bootstrap", {
    headers: { Cookie: `session=${session}`, "X-IEWT-Owner": "g_test" },
  }), 200, 0);
  assert.deepEqual(academyHydrated.stableProgress.ols.done, ["ols-line-01", "ols-line-02", "ols-line-03", "ols-line-04"],
    "legacy index completion was not projected through the stable manifest");
  assert.deepEqual(academyHydrated.skillMastery[skillId], skillWrong.record);
  assert.deepEqual(academyHydrated.preferences, preferences);
  assert.deepEqual(academyHydrated.projects[projectId], projectSaved.project);
  assert.deepEqual(academyHydrated.progress, hydrated.progress, "v2 bootstrap drifted from the legacy compatibility snapshot");

  await server.d1("UPDATE stats SET points=999999 WHERE user_id='g_test'");
  const repairedPoints = await json(await fetch(base + "/api/stats", { headers: { Cookie: `session=${session}` } }), 200);
  assert.equal(repairedPoints.stats.points, 40, "legacy or forged stored points must be recomputed exactly");

  const streakSession = await signSession({ sub: "g_streak", exp: Date.now() + TEST_SESSION_TTL_MS }, SESSION_SECRET);
  const streakAuth = {
    Cookie: `session=${streakSession}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Origin: base,
    "Sec-Fetch-Site": "same-origin",
    "X-IEWT-Owner": "g_streak",
    "X-IEWT-Generation": "0",
  };
  await json(await fetch(base + "/api/stats", {
    method: "PUT", headers: streakAuth, body: JSON.stringify({ streak: 10, last: "2026-07-11" }),
  }), 200);
  const continued = await json(await fetch(base + "/api/stats", {
    method: "PUT", headers: streakAuth, body: JSON.stringify({ streak: 1, last: "2026-07-12" }),
  }), 200);
  assert.deepEqual(continued.stats, { points: 0, streak: 11, last: "2026-07-12" }, "next-day stale client must not regress a known streak");

  await server.d1("INSERT INTO stats (user_id, points, streak, last, updated_at) VALUES ('g_legacy_future', 123, 77, '9999-12-31', 1)");
  const legacyFutureSession = await signSession({ sub: "g_legacy_future", exp: Date.now() + TEST_SESSION_TTL_MS }, SESSION_SECRET);
  const legacyFuture = await learningJSON(await fetch(base + "/api/bootstrap", {
    headers: { Cookie: `session=${legacyFutureSession}` },
  }), 200, 0);
  assert.deepEqual(legacyFuture.stats, { points: 0, streak: 0, last: null }, "legacy future-dated streak must be repaired atomically");

  const other = await signSession({ sub: "g_other", exp: Date.now() + TEST_SESSION_TTL_MS }, SESSION_SECRET);
  const otherAuth = {
    Cookie: `session=${other}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    Origin: base,
    "Sec-Fetch-Site": "same-origin",
    "X-IEWT-Owner": "g_other",
    "X-IEWT-Generation": "0",
  };
  await json(await fetch(base + "/api/progress", {
    method: "PUT", headers: otherAuth, body: JSON.stringify({ model: "ols", done: [0] }),
  }), 200);
  await json(await fetch(base + "/api/stats", {
    method: "PUT", headers: otherAuth, body: JSON.stringify({ streak: 7, last: "2026-07-12" }),
  }), 200);
  await learningJSON(await masteryAttempt("other-attempt", true, false, "ols:ols-line-04", otherAuth), 200, 0);
  const otherPlacement = {
    band: "foundation", score: 4, total: 15, completedDay: "2026-07-14", recommendedTopic: "ols",
  };
  assert.deepEqual((await learningJSON(await putPlacement(otherPlacement, otherAuth), 200, 0)).placement, otherPlacement);

  const resetHeaders = {
    Cookie: `session=${session}`,
    Origin: base,
    "Sec-Fetch-Site": "same-origin",
    "X-IEWT-Owner": "g_test",
    Accept: "application/json",
  };
  const reset = await learningJSON(await fetch(base + "/api/progress", {
    method: "DELETE",
    headers: resetHeaders,
  }), 200, 1);
  assert.deepEqual(reset, {
    ok: true,
    progress: {},
    stats: { points: 0, streak: 0, last: null },
    mastery: {},
    stableProgress: {},
    skillMastery: {},
    projects: {},
    placement: null,
    generation: 1,
  }, "reset response must expose the deterministic empty state");

  for (const [apiPath, body] of [
    ["/api/progress", { model: "ols", done: [8] }],
    ["/api/stats", { streak: 99, last: "2026-07-13" }],
    ["/api/mastery", { itemId: "ols:ols-line-04", attemptId: "stale-attempt", correct: true, hinted: false, day: "2026-07-14" }],
    ["/api/placement", { band: "applied", score: 9, total: 15, completedDay: "2026-07-15", recommendedTopic: "did" }],
    ["/api/v2/progress", { courseId: "ols", stageId: "ols-line-05", complete: true }],
    ["/api/v2/attempt", { attemptId: "stale-skill", skillId: "foundations.probability-models", itemId: "foundations.probability-models:v1", correct: true, hinted: false, day: "2026-07-15" }],
    ["/api/v2/preferences", { activePathId: "causal", sessionMinutes: 10, weeklyGoalMinutes: 60 }],
    ["/api/v2/project", { projectId: "macro-forecasting-desk", mode: "guided", completedTaskIds: ["inspect-vintage"] }],
  ]) {
    const staleWrite = await learningJSON(await fetch(base + apiPath, {
      method: "PUT", headers: auth, body: JSON.stringify(body),
    }), 409, 1);
    assert.equal(staleWrite.error.code, "reset_required", `${apiPath}: a pre-reset write must be fenced out`);
  }

  const academyAfterReset = await learningJSON(await fetch(base + "/api/v2/bootstrap", {
    headers: { Cookie: `session=${session}`, "X-IEWT-Owner": "g_test" },
  }), 200, 1);
  assert.deepEqual(academyAfterReset.stableProgress, {}, "reset retained stable-id completion");
  assert.deepEqual(academyAfterReset.skillMastery, {}, "reset retained conceptual mastery");
  assert.deepEqual(academyAfterReset.projects, {}, "reset retained capstone task progress");
  assert.deepEqual(academyAfterReset.preferences, preferences, "reset must preserve learning preferences");
  assert.deepEqual({ progress: academyAfterReset.progress, mastery: academyAfterReset.mastery, placement: academyAfterReset.placement }, {
    progress: {}, mastery: {}, placement: null,
  }, "v2 bootstrap retained legacy learning state after reset");

  assert.deepEqual(
    await learningJSON(await fetch(base + "/api/progress", { headers: { Cookie: `session=${session}` } }), 200, 1),
    { progress: {}, generation: 1 },
    "reset must delete every progress row and stale writes must not restore it",
  );
  assert.deepEqual(
    await learningJSON(await fetch(base + "/api/stats", { headers: { Cookie: `session=${session}` } }), 200, 1),
    { stats: { points: 0, streak: 0, last: null }, generation: 1 },
    "reset must atomically zero stats and stale writes must not restore them",
  );
  assert.deepEqual(
    await learningJSON(await fetch(base + "/api/mastery", { headers: { Cookie: `session=${session}` } }), 200, 1),
    { mastery: {}, generation: 1 },
    "reset must atomically delete mastery and its retry ledger",
  );
  assert.deepEqual(
    await learningJSON(await fetch(base + "/api/placement", { headers: { Cookie: `session=${session}` } }), 200, 1),
    { placement: null, generation: 1 },
    "reset must atomically delete placement and stale writes must not restore it",
  );

  const generationOneAuth = { ...authWithoutGeneration, "X-IEWT-Generation": "1" };
  const reusedAfterReset = await learningJSON(
    await masteryAttempt("attempt-1", true, false, "ols:ols-line-04", generationOneAuth),
    200,
    1,
  );
  assert.equal(reusedAfterReset.duplicate, false, "reset did not clear the mastery retry ledger");
  assert.equal(reusedAfterReset.record.attempts, 1, "post-reset mastery inherited deleted counters");
  await learningJSON(await fetch(base + "/api/progress", {
    method: "PUT",
    headers: generationOneAuth,
    body: JSON.stringify({ model: "ols", done: [4] }),
  }), 200, 1);
  const secondReset = await learningJSON(await fetch(base + "/api/progress", {
    method: "DELETE", headers: resetHeaders,
  }), 200, 2);
  assert.equal(secondReset.generation, 2, "each reset must advance the barrier exactly once");
  const staleGenerationOne = await learningJSON(await fetch(base + "/api/progress", {
    method: "PUT",
    headers: generationOneAuth,
    body: JSON.stringify({ model: "ols", done: [9] }),
  }), 409, 2);
  assert.equal(staleGenerationOne.error.code, "reset_required", "every prior generation must remain fenced out");
  assert.deepEqual(
    await learningJSON(await fetch(base + "/api/progress", { headers: { Cookie: `session=${session}` } }), 200, 2),
    { progress: {}, generation: 2 },
    "the second reset must win over both accepted older work and delayed writes",
  );

  const isolated = await learningJSON(
    await fetch(base + "/api/progress", { headers: { Cookie: `session=${other}` } }),
    200,
    0,
  );
  assert.deepEqual(isolated.progress.ols.done, [0], "reset must not affect another user's progress");
  const isolatedStats = await learningJSON(
    await fetch(base + "/api/stats", { headers: { Cookie: `session=${other}` } }),
    200,
    0,
  );
  assert.deepEqual(isolatedStats.stats, { points: 5, streak: 7, last: "2026-07-12" }, "reset must not affect another user's stats");
  const isolatedMastery = await learningJSON(
    await fetch(base + "/api/mastery", { headers: { Cookie: `session=${other}` } }), 200, 0,
  );
  assert.equal(isolatedMastery.mastery["ols:ols-line-04"].attempts, 1, "reset must not affect another user's mastery");
  const isolatedPlacement = await learningJSON(
    await fetch(base + "/api/placement", { headers: { Cookie: `session=${other}` } }), 200, 0,
  );
  assert.deepEqual(isolatedPlacement.placement, otherPlacement, "reset must not affect another user's placement");
  const expired = await signSession({ sub: "g_expired", exp: Date.now() - 1 }, SESSION_SECRET);
  assert.equal((await json(await fetch(base + "/api/progress", { headers: { Cookie: `session=${expired}` } }), 401)).error.code, "unauthorized");

  const lab = await fetch(base + "/api/me");
  assert.equal(lab.headers.get("x-server-now"), null, "a Lab API response carries no Flows clock header");
  assert.equal(lab.headers.get("x-fresh-state"), null, "and no freshness state");
  const flowsToken = await signFlowsSession(FLOWS_TEST_USER, SESSION_SECRET, 600, "1");
  for (const [route, cookie] of [["/api/flows/board", ""], ["/api/flows/lk?k=market", "flows_session=" + flowsToken],
    ["/api/flows/now?k=market,breadth&n=board:long", "flows_session=" + flowsToken]]) {
    const r = await fetch(base + route, { headers: cookie ? { Cookie: cookie } : {} });
    assert.match(r.headers.get("x-server-now") || "", /^\d{13}$/, `${route}: every Flows API response carries X-Server-Now`);
    assert.equal(r.headers.get("cache-control"), "no-store", `${route}: and stays no-store`);
    assertSecurity(r, false);
  }
  const pendingLive = await fetch(base + "/api/flows/lk?k=market", { headers: { Cookie: "flows_session=" + flowsToken } });
  assert.equal(pendingLive.status, 200, "an unpublished live key is a 200 pending, not an error");
  assert.equal(pendingLive.headers.get("x-fresh-state"), "pending", "and says pending in its freshness header");
  assert.equal((await pendingLive.json()).status, "pending");

  const flood = await signSession({ sub: "g_flood", exp: Date.now() + TEST_SESSION_TTL_MS }, SESSION_SECRET);
  const floodHeaders = {
    Cookie: `session=${flood}`, "Content-Type": "application/json", Accept: "application/json",
    Origin: base, "Sec-Fetch-Site": "same-origin", "X-IEWT-Owner": "g_flood", "X-IEWT-Generation": "0",
  };
  const floodBody = JSON.stringify({ activePathId: "complete-core", sessionMinutes: 20, weeklyGoalMinutes: 120 });
  let accepted = 0;
  let limited = null;
  for (let i = 0; i < 60 && !limited; i++) {
    const r = await rawFetch(base + "/api/v2/preferences", { method: "PUT", headers: floodHeaders, body: floodBody });
    if (r.status === 200) accepted++;
    else limited = r;
  }
  assert(limited, "the real LAB_WRITE binding refuses a Lab mutation within 60 in a minute");
  assert(accepted >= 30 && accepted < 60, `at least the first 30 Lab mutations in a minute are accepted (a window boundary can admit more): ${accepted}`);
  const limitedBody = await json(limited, 429);
  assert.equal(limitedBody.error.code, "rate_limited", "the first refused Lab mutation is a JSON 429");
  assert.equal(limited.headers.get("retry-after"), "60", "and says when to try again");
  assertSecurity(limited, false);
  const floodRead = await rawFetch(base + "/api/progress", { headers: { Cookie: `session=${flood}`, Accept: "application/json" } });
  assert.equal(floodRead.status, 200, "a limited account can still read");
  const bystander = await signSession({ sub: "g_bystander", exp: Date.now() + TEST_SESSION_TTL_MS }, SESSION_SECRET);
  const bystanderPut = await rawFetch(base + "/api/v2/preferences", {
    method: "PUT", body: floodBody,
    headers: { ...floodHeaders, Cookie: `session=${bystander}`, "X-IEWT-Owner": "g_bystander" },
  });
  assert.equal(bystanderPut.status, 200, "another account is not limited by this account's flood");

  console.log("✓ worker: routing, metadata, headers, API validation, D1 union, mastery and placement isolation, generation-fenced reset, derived points, the market snapshot served stale-while-revalidate, and the Flows clock headers kept off the Lab APIs");
} finally {
  await server.stop();
  await quotes.close();
}
