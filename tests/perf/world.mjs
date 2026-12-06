import http from "node:http";
import http2 from "node:http2";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLOWS_COOKIE, sessionEpoch, signFlowsSession } from "../../shared/flows-auth.js";
import { memoClock } from "../../shared/flows-live-worker.js";
import { fakeD1 } from "../lib/d1-fake.mjs";
import { emitKeys } from "../lib/emit-keys.mjs";
import { FIXTURE_MEMBER, FIXTURE_OWNER } from "../lib/fixture-roster.mjs";
import { DRY_NOW, nightlyEmit } from "../lib/nightly-emit.mjs";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LAB_NOW = Date.parse(DRY_NOW) + 5 * 60000;
export const D1_TRIP_MS = 40;
export const BROTLI_QUALITY = 5;
export const COMPRESS_MIN_BYTES = 256;

const SECRET = "perf-lab-session-secret-abcdefghijklmnopqrstuvwxyz";
const INGEST_TOKEN = "perf-lab-ingest-token-abcdefghijklmnopqrstuvwxyz";
const LIVE_TOKEN = "perf-lab-live-token-abcdefghijklmnopqrstuvwxyz";

export const MIME = Object.freeze({
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".mp4": "video/mp4",
  ".vtt": "text/vtt; charset=utf-8", ".csv": "text/csv; charset=utf-8", ".xml": "application/xml",
});

const TEXTUAL = /^(text\/|application\/(json|javascript|xml|manifest\+json)|image\/svg\+xml)/;

export const compressible = (type) => TEXTUAL.test(String(type || "").toLowerCase());

export function assetPolicy(pathname) {
  if (/^\/assets\/(css|js|fonts)\//.test(pathname)) return "public, max-age=31536000, immutable";
  if (/^\/assets\/(img|data)\//.test(pathname) || pathname === "/assets/version.txt" || pathname === "/assets/fonts-version.txt") return "public, max-age=3600";
  return null;
}

export function staticFile(pathname, root = ROOT) {
  let clean;
  try { clean = decodeURIComponent(pathname); } catch { return null; }
  if (clean.includes("\0") || clean.split("/").includes("..")) return null;
  const tries = clean.endsWith("/") ? [clean + "index.html"] : [clean, clean + ".html", clean + "/index.html"];
  for (const candidate of tries) {
    const file = path.join(root, candidate);
    if (!file.startsWith(root + path.sep)) return null;
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

export function productionVars(root = ROOT) {
  const text = readFileSync(path.join(root, "wrangler.toml"), "utf8");
  const out = {};
  let inside = false;
  for (const line of text.split("\n")) {
    const head = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (head) { inside = head[1] === "vars"; continue; }
    if (!inside) continue;
    const pair = /^\s*([A-Z0-9_]+)\s*=\s*"([^"]*)"\s*$/.exec(line);
    if (pair) out[pair[1]] = pair[2];
  }
  return out;
}

const RealDate = Date;

export function shiftClock(base, origin = RealDate.now()) {
  const now = () => base + (RealDate.now() - origin);
  globalThis.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(now()); }
    static now() { return now(); }
  };
  memoClock(null, 0);
  return { base, origin, now, restore() { globalThis.Date = RealDate; memoClock(null, 0); } };
}

export const clockScript = (clock) => `(() => {
  const R = Date; const base = ${clock.base}; const origin = ${clock.origin};
  const now = () => base + (R.now() - origin);
  const D = class extends R { constructor(...a) { if (a.length) super(...a); else super(now()); } static now() { return now(); } };
  globalThis.Date = D;
})();`;

function quietLogs() {
  const real = { error: console.error, warn: console.warn };
  const lines = [];
  console.error = (line) => { lines.push(String(line)); };
  console.warn = (line) => { lines.push(String(line)); };
  return { lines, restore() { console.error = real.error; console.warn = real.warn; } };
}

export async function buildWorld({ now = LAB_NOW, d1TripMs = D1_TRIP_MS, emitDir = null, vars = {}, root = ROOT } = {}) {
  globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };
  const dir = emitDir || nightlyEmit();
  const clock = shiftClock(now);
  const logs = quietLogs();
  const realFetch = globalThis.fetch;
  const outbound = [];
  globalThis.fetch = async (input) => {
    outbound.push(String(typeof input === "string" ? input : input && input.url));
    return new Response("{}", { status: 503, headers: { "Content-Type": "application/json" } });
  };
  const f = fakeD1({ latencyMs: 0 });
  const assets = {
    async fetch(request) {
      const url = new URL(request.url);
      const file = staticFile(url.pathname, root);
      if (!file) {
        const missing = path.join(root, "404.html");
        return new Response(existsSync(missing) ? readFileSync(missing) : "not found", { status: 404, headers: { "Content-Type": MIME[".html"] } });
      }
      return new Response(readFileSync(file), { status: 200, headers: { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" } });
    },
  };
  const env = {
    ...productionVars(root), ...vars,
    DB: f.D1, ASSETS: assets, SESSION_SECRET: SECRET, FLOWS_PEPPER: "perf-lab-pepper",
    FLOWS_INGEST_TOKEN: INGEST_TOKEN, FLOWS_LIVE_TOKEN: LIVE_TOKEN, FLOWS_READ_MODE: "off", FLOWS_METER: "off",
    FLOWS_RT_USERS: FIXTURE_OWNER, UW_BASE: "https://feed.test",
    FLOWS_CREDENTIALS: JSON.stringify({ [FIXTURE_OWNER]: "x".repeat(43), [FIXTURE_MEMBER]: "y".repeat(43) }),
  };
  const worker = (await import("../../worker.js?perflab=" + process.pid + "-" + RealDate.now())).default;
  const background = [];
  const ctxOf = () => ({ waitUntil(p) { background.push(Promise.resolve(p).catch(() => null)); }, passThroughOnException() {} });
  const call = (request, as = env) => worker.fetch(request, as, ctxOf());
  const seeding = { ...env, FLOWS_LIVE_MODE: "actions" };

  const { keys, unknown } = emitKeys(dir);
  const order = [...keys.keys()].filter((k) => k !== "meta").sort((a, b) => Number(a.startsWith("live:")) - Number(b.startsWith("live:")) || a.localeCompare(b));
  if (keys.has("meta")) order.push("meta");
  const refused = [];
  let landed = 0;
  for (const key of order) {
    const live = key.startsWith("live:");
    const res = await call(new Request("http://127.0.0.1/api/flows/ingest?key=" + encodeURIComponent(key), {
      method: "POST",
      headers: { Authorization: "Bearer " + (live ? LIVE_TOKEN : INGEST_TOKEN), "Content-Type": "application/json" },
      body: JSON.stringify(keys.get(key)),
    }), seeding);
    const text = await res.text();
    if (res.status >= 200 && res.status < 300) landed++;
    else refused.push({ key, status: res.status, body: text.slice(0, 160) });
  }
  await Promise.all(background.splice(0));
  f.latency(d1TripMs);

  const cookies = {
    member: FLOWS_COOKIE + "=" + (await signFlowsSession(FIXTURE_MEMBER, SECRET, 6 * 3600, sessionEpoch(env))),
    owner: FLOWS_COOKIE + "=" + (await signFlowsSession(FIXTURE_OWNER, SECRET, 6 * 3600, sessionEpoch(env))),
  };
  const served = [];
  const mark = () => ({ trips: f.trips.length, served: served.length });
  const since = (m) => {
    const trips = f.trips.slice(m.trips);
    return {
      d1Trips: trips.length,
      d1RowsRead: trips.reduce((sum, t) => sum + (t.rows || 0), 0),
      d1RowsWritten: trips.reduce((sum, t) => sum + (t.written || 0), 0),
      served: served.slice(m.served),
    };
  };
  const close = () => {
    clock.restore();
    logs.restore();
    globalThis.fetch = realFetch;
  };
  return { f, env, worker, call, clock, cookies, emit: { dir, keys: keys.size, landed, refused, unknown }, outbound, logs, served, mark, since, close, d1TripMs, root };
}

const encodings = (request) => String(request.headers["accept-encoding"] || "").toLowerCase();

export function encode(body, type, accept, memo = null, memoKey = null) {
  if (!compressible(type) || body.length < COMPRESS_MIN_BYTES) return { body, encoding: null };
  const pick = /\bbr\b/.test(accept) ? "br" : /\bgzip\b/.test(accept) ? "gzip" : null;
  if (!pick) return { body, encoding: null };
  const key = memoKey ? pick + ":" + memoKey : null;
  if (memo && key && memo.has(key)) return { body: memo.get(key), encoding: pick };
  const packed = pick === "br"
    ? zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } })
    : zlib.gzipSync(body, { level: 6 });
  if (memo && key) memo.set(key, packed);
  return { body: packed, encoding: pick };
}

export function selfSigned(tmp = os.tmpdir()) {
  const dir = mkdtempSync(path.join(tmp, "flows-run-cert-"));
  try {
    execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=127.0.0.1",
      "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", path.join(dir, "key.pem"), "-out", path.join(dir, "cert.pem")], { stdio: "ignore" });
    const der = execFileSync("openssl", ["pkey", "-in", path.join(dir, "key.pem"), "-pubout", "-outform", "der"]);
    return { key: readFileSync(path.join(dir, "key.pem")), cert: readFileSync(path.join(dir, "cert.pem")), spki: createHash("sha256").update(der).digest("base64") };
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function serveWorld(world, { compress = true, cachePolicy = true, h2 = true } = {}) {
  const memo = new Map();
  const tls = h2 ? selfSigned() : null;
  const scheme = tls ? "https" : "http";
  const handler = async (req, res) => {
    const started = performance.now();
    const url = new URL(req.url, scheme + "://" + (req.headers.host || req.headers[":authority"] || "127.0.0.1"));
    const finish = (status, headers, body, type, memoKey = null) => {
      const packed = compress ? encode(body, type, encodings(req), memo, memoKey) : { body, encoding: null };
      const out = { ...headers, "Content-Length": String(packed.body.length), Vary: "Accept-Encoding" };
      if (packed.encoding) out["Content-Encoding"] = packed.encoding;
      res.writeHead(status, out);
      res.end(req.method === "HEAD" ? undefined : packed.body);
      world.served.push({ path: url.pathname, query: url.search, method: req.method, status, raw: body.length, wire: packed.body.length, encoding: packed.encoding, ms: performance.now() - started });
    };
    try {
      if (url.pathname.startsWith("/assets/")) {
        const file = staticFile(url.pathname, world.root);
        if (!file) return finish(404, { "Content-Type": MIME[".html"] }, Buffer.from("not found"), MIME[".html"]);
        const type = MIME[path.extname(file)] || "application/octet-stream";
        const headers = { "Content-Type": type };
        const policy = cachePolicy ? assetPolicy(url.pathname) : null;
        if (policy) headers["Cache-Control"] = policy;
        return finish(200, headers, readFileSync(file), type, file);
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (k.startsWith(":") || k === "host" || k === "connection" || k === "content-length" || k === "accept-encoding") continue;
        headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      }
      const init = { method: req.method, headers, redirect: "manual" };
      if (req.method !== "GET" && req.method !== "HEAD") init.body = Buffer.concat(chunks);
      const answer = await world.call(new Request(url.href, init));
      const body = Buffer.from(await answer.arrayBuffer());
      const out = {};
      for (const [k, v] of answer.headers) {
        if (k === "content-length" || k === "content-encoding" || k === "set-cookie" || k === "connection" || k === "keep-alive" || k === "transfer-encoding") continue;
        out[k] = v;
      }
      const cookies = typeof answer.headers.getSetCookie === "function" ? answer.headers.getSetCookie() : [];
      if (cookies.length) out["Set-Cookie"] = cookies;
      return finish(answer.status, out, body, answer.headers.get("content-type"));
    } catch (error) {
      return finish(500, { "Content-Type": "text/plain; charset=utf-8" }, Buffer.from("lab server: " + (error && error.stack ? error.stack : String(error))), "text/plain");
    }
  };
  const server = tls ? http2.createSecureServer({ key: tls.key, cert: tls.cert, allowHTTP1: true }, handler) : http.createServer(handler);
  const sessions = new Set();
  if (tls) server.on("session", (session) => { sessions.add(session); session.on("close", () => sessions.delete(session)); });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    origin: scheme + "://127.0.0.1:" + port,
    port,
    protocol: tls ? "h2" : "http/1.1",
    browserArgs: tls ? ["--ignore-certificate-errors-spki-list=" + tls.spki] : [],
    close: () => new Promise((resolve) => {
      for (const session of sessions) { try { session.destroy(); } catch {} }
      server.closeAllConnections?.();
      server.close(() => resolve());
    }),
  };
}
