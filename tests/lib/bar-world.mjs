import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter } from "../../server/router.js";
import { flowsPageRows } from "../../server/routes/flows-pages.js";
import { projectUniverse, projectionColumns } from "../../shared/flows-cross.js";
import { closesOfCard } from "../../shared/flows-closes.js";
import { runTools } from "../../shared/flows-ask-tools.js";
import { launch } from "./browser.mjs";
import * as W from "./ask-world.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webp": "image/webp" };
export const HOST = "flows.example";
const letters = "ABCDEFGHIJ";
export const plain = (text) => String(text).replace(/SY([A-Z])(\d)(\d)(\d)/g, (_, l, a, b, c) => "Q" + l + letters[a] + letters[b] + letters[c]);
export const A = plain(W.A), B = plain(W.B);
const recast = (doc) => JSON.parse(plain(JSON.stringify(doc)));

export const U = recast(W.universe());
export const NAMES = { v: 1, status: "ok", sessionDate: W.DAY, generatedAt: W.BUILT, n: U.t.length, t: U.t, nm: U.t.map((t, i) => (t === A ? "Synthetic Works" : i % 9 === 3 ? null : ["Harbour", "Lantern", "Quarry", "Thistle", "Meridian", "Copper", "Willow", "Anvil"][i % 8] + " " + ["Devices", "Foods", "Energy", "Holdings"][i % 4] + " " + t.slice(-2))), lg: U.t.map(() => ""), d: U.t.map(() => W.DAY) };
const CARDS = new Map([[W.A, { card: W.card(), cardX: W.cardX() }], [W.B, { card: W.card(W.B, { S: 88.2, seed: 23 }), cardX: null }]]), RAW = W.universe();
const DATA = { universe: RAW, strips: null, alerts: W.alerts({ u: RAW }), relations: (t) => W.relations(t), events: W.events(), ledger: W.ledger(), market: W.market(), today: W.TODAY, now: W.NOW, cards: CARDS, boards: new Map([["long", W.board("long")], ["short", W.board("short")]]), neuron: null, waterfall: null };

export const CALLS = Object.freeze({
  flagged: { name: "flagged", ticker: "", right: "both" }, mine: { name: "flagged", ticker: W.A, right: "both" }, moves: { name: "moves", k: 2, side: "both" }, rank: { name: "rank", column: "iv30", order: "high", sector: null }, board: { name: "board", side: "up" }, reports: { name: "reports", days: 5 }, partners: { name: "relations", ticker: W.A }, events: { name: "events", ticker: "", days: 5 },
  ledger: { name: "ledger" }, tide: { name: "tide" }, sectors: { name: "sectors", sector: "Technology" }, name: { name: "name", ticker: W.A }, vol: { name: "vol", ticker: W.A }, smile: { name: "smile", ticker: W.A }, gamma: { name: "gamma", ticker: W.A }, odds: { name: "odds", ticker: W.A, price: 230, dir: "above" }, compare: { name: "compare", tickers: [W.A, W.B] }, move: { name: "move", ticker: W.A, sessions: 5 },
});
export const viewsOf = (...keys) => recast(runTools(keys.map((k) => CALLS[k]), DATA).views);
export const viewsLive = (...keys) => recast(runTools(keys.map((k) => CALLS[k]), { ...DATA, strips: W.strips(RAW) }).views);
export const answerOf = (views, o = {}) => ({ step: "answer", question: "q", answer: "The implied stands above most of its year.", llm: true, model: "@cf/zai-org/glm-4.7-flash", guard: { ok: true }, matched: true, facts: [{ id: "tool:x", say: A + " traded at 214.36.", at: W.BUILT }], tools: { by: "site", ran: views.map((v) => ({ name: v.kind === "screen" ? "rank" : v.kind === "partners" ? "relations" : v.kind, ticker: v.t || "", facts: 1 })), silences: [] }, views, spend: { neurons: 41 }, ...o });

export const STRIPS = recast(W.strips(RAW)), SESSION = { close: W.DAY, live: W.TODAY };

const ROW = (t, i) => ({ t, r: i + 1, s: 92 - 3 * i, cnv: 80 - i, px: 40 + 11.5 * i, chg: (i % 2 ? -1 : 1) * 0.0123 * (1 + i), purity: 0.02, sector: "Technology", gRegime: "long", gFlipDist: -0.1, netPrem: 1.2e7 - 1e6 * i, fam: { F: 10, P: 20, D: 30, V: 40, O: 50 }, edte: 20, ivr: 0.61, rvol: 1.4 });
export const BOARD = { side: "long", status: "ok", generatedAt: W.BUILT, sessionDate: W.DAY, universe: 264, enriched: 60, rows: U.t.slice(0, 14).map(ROW) };

const ON = { FLOWS_MOVES: "on", FLOWS_ROTATION: "on", FLOWS_FALL: "on", FLOWS_2: "on", FLOWS_FLOWLAB: "on", FLOWS_LEDGER: "on", FLOWS_POSITIONING: "on", FLOWS_RESEARCH: "off", FLOWS_EVENTRISK: "on", FLOWS_EVENTRISK_HALTS: "off", FLOWS_DESIGN: "2", FLOWS_FRONT_DOOR: "on", FLOWS_ASSETS: "on", FLOWS_HOME_NET: "off" };
const pages = createRouter(flowsPageRows({ currentFlowsUser: async () => ({ username: "anilkaya" }), readFlowsSummary: async () => null, isOwner: () => true, scenesOn: () => true, voldeskOn: () => true, macroOn: () => true, macroLiveOn: () => true }));

export async function serve({ ask = null, patch = {}, api = {} } = {}) {
  const S = { asks: [], reads: [], gate: null, release: () => {}, ask, patch, api, port: 0 };
  S.hold = (re) => { let go; S.gate = { re, p: new Promise((r) => { go = r; }) }; S.release = () => { S.gate = null; go(); }; };
  const send = (res, status, type, body, headers = {}) => { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...headers }); res.end(body); };
  const object = (res, doc, status = 200) => send(res, status, "application/json; charset=utf-8", JSON.stringify(doc));
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://" + HOST);
    try {
      if (url.pathname.startsWith("/assets/")) {
        if (S.gate && S.gate.re.test(url.pathname)) await S.gate.p;
        const file = path.join(ROOT, url.pathname);
        if (!file.startsWith(ROOT) || !existsSync(file)) return send(res, 404, "text/plain", "");
        const edits = S.patch[path.basename(file)];
        if (!edits) return send(res, 200, MIME[path.extname(file)] || "application/octet-stream", readFileSync(file));
        let src = readFileSync(file, "utf8");
        for (const [from, to] of edits) { if (src.split(from).length !== 2) throw new Error("a planted build targets text found " + (src.split(from).length - 1) + " times in " + path.basename(file) + ": " + from.slice(0, 70)); src = src.replace(from, () => to); }
        return send(res, 200, MIME[path.extname(file)], src);
      }
      if (url.pathname === "/api/flows/ask") {
        let text = "";
        for await (const part of req) text += part;
        const body = JSON.parse(text);
        S.asks.push(body);
        return S.ask ? await S.ask(body, res, { object, send, lines: () => { res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" }); return (o) => res.write(JSON.stringify(o) + "\n"); } }) : object(res, answerOf([]));
      }
      if (url.pathname.startsWith("/api/flows/")) {
        const key = url.pathname.slice("/api/flows/".length);
        S.reads.push(key + url.search);
        if (S.api[key]) return object(res, typeof S.api[key] === "function" ? S.api[key](url) : S.api[key]);
        if (key === "names") return object(res, NAMES);
        if (key === "universe") return object(res, url.searchParams.has("cols") ? projectUniverse(U, projectionColumns(url.searchParams.get("cols")) || []) : U);
        if (key === "closes") { const t = url.searchParams.get("t"), c = t === A ? closesOfCard(CARDS.get(W.A).card, { bars: 63 }) : null; return object(res, { v: 1, names: c ? { [t]: c } : {}, absent: {} }); }
        if (key === "board") return object(res, BOARD);
        return object(res, { status: "pending", rows: [] });
      }
      if (url.pathname.startsWith("/flows")) {
        const r = await pages.handle({ request: new Request("https://anilkaya.org" + req.url, { headers: { Cookie: req.headers.cookie || "" } }), url: new URL("https://anilkaya.org" + req.url), env: ON, ctx: {} });
        if (r) return send(res, r.status, "text/html; charset=utf-8", await r.text(), r.headers.get("Location") ? { Location: r.headers.get("Location").replace("https://anilkaya.org", "") } : {});
      }
      send(res, 404, "text/plain", "");
    } catch (error) {
      S.broke = error;
      if (!res.headersSent) send(res, 500, "text/plain", String(error.message)); else res.end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  S.port = server.address().port;
  S.url = (p) => "http://" + HOST + ":" + S.port + p;
  S.close = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });
  return S;
}

export const browserFor = () => launch({ args: ["--host-resolver-rules=MAP " + HOST + " 127.0.0.1"] });

export async function open(browser, S, { path: at = "/flows/long/", width = 1440, height = 900, touch = width < 768, context = {}, wait = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, reducedMotion: "reduce", ...context }), page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.setDefaultTimeout(S.wait || 20000);
  await page.goto(S.url(at), { waitUntil: "domcontentloaded" });
  if (wait) await page.waitForFunction(() => window.FlowsUI && window.FlowsUI.shell && document.readyState === "complete");
  return { ctx, page, errors, close: () => ctx.close() };
}
