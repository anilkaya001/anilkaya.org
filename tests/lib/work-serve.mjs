import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRouter } from "../../server/router.js";
import { createFlowsStore } from "../../server/store.js";
import { flowsPageRows } from "../../server/routes/flows-pages.js";
import { flowsWorkRows } from "../../server/routes/flows-work.js";
import { ledgerReader } from "../../server/routes/flows-ledger.js";
import { workViews } from "../../server/work-views.js";
import { readQuestion } from "../../shared/flows-ask-read.js";
import { nameTable } from "../../shared/flows-ask-read-names.js";
import { defOf, keyOfWords } from "../../shared/flows-define.js";
import * as RT from "../../shared/flows-rt.js";
import { launch } from "./browser.mjs";
import * as W from "./ask-world.mjs";
import { FUNDS, filled } from "./work-world.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".webp": "image/webp" };
export const HOST = "flows.test", { A, B } = W;
const ON = { FLOWS_DESIGN: "2", FLOWS_WORK: "on", FLOWS_MOVES: "on", FLOWS_ASSETS: "on", FLOWS_LEDGER: "on" };
const pages = createRouter(flowsPageRows({ currentFlowsUser: async () => ({ username: "member" }), readFlowsSummary: async () => null, isOwner: () => false, scenesOn: () => true, voldeskOn: () => true, macroOn: () => true, macroLiveOn: () => false, readBoard: async () => null }));

function thinWeek() {
  const u = W.universe(), unit = u.units.ed[1];
  let near = 0;
  u.cols.ed = u.cols.ed.map((v, i) => (v !== null && v >= 0 && v <= 5 * unit && ++near > 3 ? (8 + (i % 12)) * unit : v));
  return u;
}

export async function serve({ patch = {}, model = null } = {}) {
  const { f, u } = filled({ patch: { universe: thinWeek() } }), listed = u.t.concat(FUNDS), table = nameTable({ t: listed, nm: listed.map((t) => (t === A ? "Synthetic Works" : null)) });
  const S = { patch, reads: [], posts: [], moved: new Map(), port: 0, hold: null, down: false, prices: null }, born = Date.now(), env = { DB: f.D1, FLOWS_WORK: "on" };
  const store = createFlowsStore({ ensureFlowsTables: async () => {} });
  const work = createRouter(flowsWorkRows({
    views: (e, codes, o) => workViews(e, codes, { ledgerReader, ...o }),
    store, isOwner: () => false, macroOn: () => true, openWords: () => "overview ticker market macro events ledger moves long short", askNames: async () => table, now: () => W.NOW,
    readAsked: async (_, text, subject) => ({ table, read: readQuestion(text, { table, subject, today: W.TODAY, keyOf: keyOfWords, titleOf: (k) => (defOf(k) || {}).title || null }) }), askLayout: model,
  }));
  const send = (res, status, type, body, headers = {}) => { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", ...headers }); res.end(body); }, object = (res, doc, status = 200) => send(res, status, "application/json; charset=utf-8", JSON.stringify(doc));
  const beat = () => { const at = (id) => f.db.prepare("SELECT updated_at, session FROM flows_live WHERE id = ?").get(id); return { serverNow: W.NOW, phase: { phase: "rth", session: W.TODAY, trading: true, endsAt: new Date(W.NOW + 36e5).toISOString() }, keys: Object.fromEntries(["strips", "market", "breadth", "alerts"].map((k) => { const r = at("live:" + k); return ["live:" + k, { state: "live", klass: "breadth", updatedAt: (r ? Number(r.updated_at) : 0) + (S.moved.get(k) || 0), session: W.TODAY, readAt: new Date(W.NOW - 60000).toISOString(), liveUntil: new Date(W.NOW + 9e5).toISOString(), staleAt: new Date(W.NOW + 36e5).toISOString() }]; })) }; };
  let frames = 0;
  const priced = () => {
    const now = W.NOW + Date.now() - born, cols = RT.RT_ROW_FIELDS.px, rows = Object.entries(S.prices).map(([t, [px, prev]]) => [t, now - 900, ...cols.slice(2).map((k) => ({ px, prev, chg: px / prev - 1, iv30: 0.3, qa: 1 }[k] ?? null))]);
    return RT.frame("px", { ep: 7100, sq: ++frames, at: now, snap: true, fresh: RT.streamEntry({ k: "px", readAt: now, vendorAt: now - 900, session: W.TODAY, now, updatedAt: now }), meta: { status: "ok", reason: null, rowDate: W.TODAY, asked: rows.length, returned: rows.length, ahead: { n: 0, maxS: 0 }, off: 0, cols, missing: [], prevFill: null }, rows });
  };
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://" + HOST + ":" + S.port);
    try {
      if (url.pathname.startsWith("/assets/")) {
        const file = path.join(ROOT, url.pathname);
        if (!file.startsWith(ROOT) || !existsSync(file)) return send(res, 404, "text/plain", "");
        const edits = S.patch[path.basename(file)];
        if (!edits) return send(res, 200, MIME[path.extname(file)] || "application/octet-stream", readFileSync(file));
        let src = readFileSync(file, "utf8");
        for (const [from, to] of edits) { const n = src.split(from).length - 1; if (n !== 1) { S.unplanted = "found " + n + " times in " + path.basename(file) + ": " + from.slice(0, 80); break; } src = src.replace(from, () => to); }
        return send(res, 200, MIME[path.extname(file)], src);
      }
      if (req.method === "POST") {
        let text = "";
        for await (const part of req) text += part;
        const entry = { path: url.pathname, body: JSON.parse(text) };
        S.posts.push(entry);
        if (S.hold) await S.hold;
        if (S.down) return object(res, { error: { code: "store_unreadable" } }, 503);
        const request = new Request(url.href, { method: "POST", headers: { "Content-Type": "application/json", Origin: url.origin }, body: text });
        const got = await work.handle({ request, env, url, ctx: {} }, { flows: async () => ({ username: "member" }) }).catch((e) => new Response(JSON.stringify({ error: { code: e.code } }), { status: e.status || 500 }));
        return send(res, got.status, "application/json", await got.text());
      }
      if (url.pathname.startsWith("/api/")) {
        S.reads.push(url.pathname + url.search);
        if (url.pathname === "/api/flows/names") return object(res, { v: 1, status: "ok", sessionDate: W.DAY, generatedAt: W.BUILT, n: listed.length, t: listed, nm: listed.map((t) => (t === A ? "Synthetic Works" : null)), lg: listed.map(() => null), d: listed.map(() => W.DAY) });
        if (url.pathname === "/api/flows/now") return object(res, beat());
        if (url.pathname === "/api/rt/snap" && S.prices) return send(res, 200, "application/json", JSON.stringify([priced()]), { "X-RT-Poll-Ms": "2000", "X-RT-Poll-Cap-Ms": "0" });
        if (url.pathname.startsWith("/api/rt/")) return object(res, { error: { code: "rt_off" } }, 404);
        return object(res, { status: "pending", rows: [] });
      }
      const r = await pages.handle({ request: new Request("https://anilkaya.org" + req.url, { headers: { Cookie: req.headers.cookie || "" } }), url: new URL("https://anilkaya.org" + req.url), env: ON, ctx: {} });
      if (r) return send(res, r.status, "text/html; charset=utf-8", await r.text(), r.headers.get("Location") ? { Location: r.headers.get("Location").replace("https://anilkaya.org", "") } : {});
      send(res, 404, "text/plain", "");
    } catch (e) { S.broke = String(e && e.stack || e).slice(0, 600); if (!res.headersSent) send(res, 500, "text/plain", ""); }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  S.port = server.address().port;
  S.url = (at) => "http://" + HOST + ":" + S.port + at;
  S.close = () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); });
  S.world = { f, u };
  return S;
}

export const browserFor = () => launch({ args: ["--host-resolver-rules=MAP " + HOST + " 127.0.0.1"] });

export async function open(browser, S, { hash = "", width = 1440, height = 900, context = {}, motion = "reduce" } = {}) {
  const touch = width < 768, ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch, reducedMotion: motion, ...context }), page = await ctx.newPage(), errors = [];
  await page.addInitScript((at) => { const R = Date, off = at - R.now(), D = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; window.Date = D; }, W.NOW);
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.setDefaultTimeout(20000);
  await page.goto(S.url("/flows/work/" + hash), { waitUntil: "domcontentloaded" });
  await settled(page);
  return { ctx, page, errors, close: () => ctx.close() };
}

export const settled = (page) => page.waitForFunction(() => { const w = window.FlowsUI && window.FlowsUI.work, s = w && w.stats(); return Boolean(s) && document.readyState === "complete" && s.panes.length > 0 && s.panes.every((p) => !p.stale) && window.FlowsUI.workSay; }).then(() => true, () => false);
export const stats = (page) => page.evaluate(() => window.FlowsUI.work.stats());
export const text = (page) => page.evaluate(() => window.FlowsUI.work.text());
export const boxes = (page) => page.evaluate(() => { const s = document.getElementById("wkStage").getBoundingClientRect(); return { w: s.width, h: s.height, scroll: [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth], panes: [...document.querySelectorAll(".wk-p:not([hidden])")].map((e) => { const r = e.getBoundingClientRect(); return { id: Number(e.dataset.id), code: e.querySelector(".wk-code").textContent, x: r.x - s.x, y: r.y - s.y, w: r.width, h: r.height, at: e.hasAttribute("data-at") }; }) }; });
