import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { flowsDocument } from "../../shared/flows-pages.js";
import { DIGEST_DESCRIPTION, DIGEST_SCRIPTS, DIGEST_STYLES, digestBody } from "../../shared/ff-pages-inbox.js";
import { CLIENT_DOUBLE } from "./ff-d-world.mjs";
import { calibrationView, houseView } from "../../server/ff-records.js";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MIME = { ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json" };
const glyph = (name) => `<svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-${name}"/></svg>`;
export const DASH = "—";
export const SIZES = [[1920, 1080], [1920, 940], [1440, 820], [1024, 768], [1024, 660], [390, 844], [390, 664]];

export const pageHtml = (shadow) => flowsDocument({ title: "Digest", description: DIGEST_DESCRIPTION, active: "digest", username: "test", chrome: false, styles: DIGEST_STYLES, scripts: DIGEST_SCRIPTS, body: digestBody(glyph, { shadow }) });

const TITLES = {
  "house-nightly": "House · Nightly", "house-live": "House · Live", "yours-nightly": "Yours · Nightly", "yours-live": "Yours · Live",
};

const sym = (i) => "SY" + String.fromCharCode(65 + (i % 26)) + String(100 + (i % 900)).padStart(3, "0");

export function hit(i, o = {}) {
  return {
    id: "h" + String(i).padStart(19, "0"),
    kind: o.kind || "yours",
    wire: { id: o.wire || "w-aaaaaaaaaaaaaaaa", title: o.title || "Wire", version: 1 },
    symbol: sym(i),
    session: "2026-11-13",
    sessionLabel: "close",
    at: { ms: 1, text: "00:30 TRT · close" },
    sentence: o.sentence === undefined ? sym(i) + " Net premium z crossed above 3.12 (>= 3.00) · close · 00:30 TRT" : o.sentence,
    key: "3.12",
    withdrawn: o.withdrawn || null,
  };
}

export function group(w, n, o = {}) {
  const grouped = n > 3;
  const hits = Array.from({ length: grouped ? 3 : n }, (_, i) => hit(w * 100 + i, { wire: "w-" + String(w).padStart(16, "b"), title: o.title || "Wire " + w, sentence: o.sentence, withdrawn: o.withdrawn }));
  return {
    wire: { id: "w-" + String(w).padStart(16, "b"), title: o.title || "Wire " + w },
    count: n,
    rarity: o.rarity || (w % 2 ? { v: 12, text: "1 in 12 sessions" } : { v: null, text: DASH, reason: "short_history", reasonText: "under 20 sessions of history" }),
    rarityRank: 0,
    grouped,
    hits,
    more: grouped ? n - 3 : 0,
  };
}

export function quadrant(id, groups = [], o = {}) {
  return {
    id,
    title: TITLES[id],
    complete: o.complete !== false,
    incomplete: o.complete === false ? { v: null, text: DASH, reason: "not_measured", reasonText: "the newest stored hits do not reach back past this session, so the list may be short" } : null,
    hits: groups,
    total: groups.reduce((s, g) => s + g.count, 0),
    receipts: o.receipts || { evaluated: 14, notEvaluated: 1, line: "14 evaluated, 1 not evaluated: run_late" },
    run: o.run === undefined ? { status: "ok", finishedAt: { ms: 1, text: "Fri 14 Nov · 00:41 TRT" }, names: { v: 812, text: "812" } } : o.run,
  };
}

export function digest(o = {}) {
  const q = o.quadrants || {};
  return {
    v: 1, serverNow: 1793000000000, latest: o.latest || "2026-11-13",
    digest: {
      v: 1, serverNow: 1793000000000, session: o.session || "2026-11-13",
      quadrants: ["house-nightly", "house-live", "yours-nightly", "yours-live"].map((id) => q[id] || quadrant(id, [], { receipts: o.receipts })),
      hygiene: { silent: o.silent || [] },
      complete: o.complete !== false,
    },
  };
}

export const EMPTY_RECEIPTS = { evaluated: 0, notEvaluated: 0, line: DASH + " no receipts for this session" };

export function busy() {
  const many = (base, n) => Array.from({ length: n }, (_, i) => group(base + i, (i % 5) + 1));
  return digest({
    quadrants: {
      "house-nightly": quadrant("house-nightly", many(1, 40)),
      "house-live": quadrant("house-live", many(60, 30)),
      "yours-nightly": quadrant("yours-nightly", many(120, 50).concat([group(199, 9, { title: "A wire title long enough that it cannot fit any column of this page at any width we test" })])),
      "yours-live": quadrant("yours-live", many(200, 30), { complete: false }),
    },
    silent: Array.from({ length: 20 }, (_, i) => ({ wire: { id: "w-" + i, title: "Quiet wire " + i }, sessions: 40, lastHit: { v: null, text: DASH, reason: "no_hits" }, text: "No hit in 30 or more sessions" })),
  });
}

export function house(o = {}) {
  const rec = (firings, sessions) => ({
    period: "all", firings: { v: firings, text: String(firings) }, sessions: { v: sessions, text: String(sessions) },
    calibration: { budget: { v: null, text: DASH, reason: "no_record", reasonText: "no record yet" } },
  });
  const wires = o.wires || [
    { id: "h-t01", title: "Opening flow surge", cadence: "nightly", following: true, record: rec(0, 9), rarity: { v: null, text: DASH, reason: "short_history", reasonText: "under 20 sessions of history" } },
    { id: "h-t02", title: "Implied vol jump", cadence: "nightly", following: true, record: rec(3, 36), rarity: { v: 12, text: "1 in 12 sessions" } },
    { id: "h-t03", title: "Flagged window size", cadence: "live", following: false, record: { v: null, text: DASH, reason: "no_record", reasonText: "no record yet" }, rarity: { v: null, text: DASH, reason: "short_history", reasonText: "under 20 sessions of history" } },
    { id: "h-t05", title: "Earnings ratio", cadence: "nightly", following: true, record: rec(1, 22), rarity: { v: 22, text: "1 in 22 sessions" } },
  ];
  return { v: 1, serverNow: 1793000000000, wires };
}

const NOW = 1793000000000;

const wireRow = (id, o = {}) => ({
  id, layer: "house", title: o.title || "House wire " + id, status: "armed", status_at: NOW - 86400000, current_version: 2, template: o.template || "T01",
  cadence: o.cadence || "nightly", control: o.control || "bh", exp_week: o.control === "fact" ? null : 0.28, sentence: "When a condition holds.", origin: null,
  ast_json: JSON.stringify({ v: 1, cadence: o.cadence || "nightly", scope: { kind: "universe" }, all: [], persist: 1 }), effective_session: "2026-12-07", created_at: NOW - 86400000, version_at: NOW - 86400000,
  off: o.off ? 1 : 0,
});

const recordRow = (o = {}) => ({
  period: "all", firings: o.firings ?? 0, sessions: o.sessions ?? 0, budget: o.budget ?? null, placebo: o.placebo ?? null, placebo_n: o.placeboN ?? null,
  confirmation: null, confirm_n: null, lat_p50_s: null, lat_p95_s: null, coverage: o.coverage ?? 1, null_reasons: JSON.stringify(o.reasons || {}), updated_at: NOW - 3600000,
});

export const MEASURED = Object.freeze([
  { id: "h-t01", o: { title: "Earnings run-up" }, rec: { firings: 1, sessions: 30, budget: 0.277, placebo: 0.2188, placeboN: 480 },
    state: "inside", measure: "Inside its budget: 0.22 a week measured on 480 shuffled sessions · budget 0.28 a week" },
  { id: "h-t02", o: { title: "Opening confirmed", control: "fact" }, rec: { firings: 12, sessions: 30, reasons: { budget: "fact_wire", placebo: "fact_wire" } },
    state: "fact", measure: "States a condition: no test and no budget" },
  { id: "h-t03", o: { title: "Short-dated aggression", control: "fact", cadence: "live", off: true }, rec: null, state: "none", measure: DASH + " no record yet", absent: "no_record" },
  { id: "h-t04", o: { title: "Hedge demand" }, rec: { firings: 0, sessions: 4, budget: 0.31, reasons: { placebo: "few_nights", delivery: "calibration_warming" } },
    state: "held", measure: "Held until its false-alarm rate has been measured · budget 0.31 a week" },
  { id: "h-t05", o: { title: "Vol break" }, rec: { firings: 1, sessions: 24, budget: 0.17, reasons: { placebo: "no_history" } },
    state: "record", measure: "Inside its budget on its own record · budget 0.17 a week" },
  { id: "h-t08", o: { title: "Sector surge" }, rec: { firings: 9, sessions: 30, budget: 0.28, placebo: 1.4, placeboN: 480, reasons: { delivery: "calibration_outside" } },
    state: "held", measure: "Held, outside its budget: 1.4 a week measured on 480 shuffled sessions · budget 0.28 a week" },
  { id: "h-t09", o: { title: "Its own record is outside" }, rec: { firings: 14, sessions: 26, budget: 0.2, reasons: { placebo: "no_history", delivery: "record_outside" } },
    state: "held", measure: "Held, its own record is outside its budget · budget 0.2 a week" },
  { id: "h-t10", o: { title: "Not covered yet" }, rec: { firings: 0, sessions: 2, reasons: { budget: "no_calibration", placebo: "no_calibration" } },
    state: "unmeasured", measure: DASH + " no calibration run has covered this wire yet", absent: "no_calibration" },
]);

export const MEASURED_LINE = "2 of 6 tested house wires inside their false-alarm budget · 3 held · 1 not measured";

const houseBody = (wires) => JSON.parse(JSON.stringify({ v: 1, serverNow: NOW, wires, calibration: calibrationView(wires.map((w) => w.measure)) }));

export function houseMeasured(pick = () => true) {
  return houseBody(MEASURED.filter(pick).map((m) => houseView(wireRow(m.id, m.o), m.rec === null ? null : recordRow(m.rec), NOW)));
}

export const manySpecs = (n = 9) => Array.from({ length: n }, (_, i) => MEASURED[i % MEASURED.length]);

export function houseMany(n = 9) {
  return houseBody(manySpecs(n).map((m, i) => houseView(
    wireRow("h-x" + String(i).padStart(2, "0"), { ...m.o, title: "House wire " + (i + 1) + (i === 4 ? " with a title long enough that no column of this page can hold it at any width" : ""), off: i === 2 }),
    m.rec === null ? null : recordRow({ ...m.rec, firings: i, sessions: 40 }), NOW,
  )));
}

export function calibrationLine(specs) {
  const tested = specs.filter((m) => (m.o.control || "bh") === "bh");
  const inside = tested.filter((m) => m.state === "inside" || m.state === "record").length;
  const held = tested.filter((m) => m.state === "held").length;
  const rest = tested.length - inside - held;
  return inside + " of " + tested.length + " tested house wire" + (tested.length === 1 ? "" : "s") + " inside " + (tested.length === 1 ? "its" : "their") + " false-alarm budget" +
    (held ? " · " + held + " held" : "") + (rest ? " · " + rest + " not measured" : "");
}

export async function mount(browser, w, h, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: "reduce", deviceScaleFactor: o.scale || 1, hasTouch: !!o.touch, isMobile: !!o.touch });
  ctx.setDefaultTimeout(o.timeout || 6000);
  const page = await ctx.newPage();
  const errors = [];
  const calls = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const shadow = o.shadow !== false;
  await page.route("**/*", async (r) => {
    const req = r.request();
    const u = new URL(req.url());
    const p = u.pathname;
    if (p.startsWith("/assets/")) {
      if (p === "/assets/js/flows-ff-client.js") return r.fulfill({ contentType: "text/javascript", body: CLIENT_DOUBLE });
      for (const f of o.files || []) if (p.endsWith(path.basename(f.path))) return r.fulfill({ contentType: MIME[path.extname(f.path)], body: f.body });
      const f = path.join(ROOT, p);
      if (!fs.existsSync(f)) return r.fulfill({ status: 200, contentType: MIME[path.extname(p)] || "text/plain", body: "" });
      return r.fulfill({ path: f, contentType: MIME[path.extname(f)] || "application/octet-stream" });
    }
    if (p.startsWith("/api/")) {
      calls.push({ method: req.method(), path: p, query: u.search });
      if (p === "/api/ff/digest") {
        const d = typeof o.digest === "function" ? o.digest(u) : o.digest;
        if (d && d.status) return json(r, d.body, d.status);
        return json(r, d || digest());
      }
      if (p === "/api/ff/house") {
        const d = typeof o.house === "function" ? o.house(u) : o.house;
        if (d && d.status) return json(r, d.body, d.status);
        return json(r, d || house());
      }
      return json(r, { error: { code: "not_found", message: "Not found" } }, 404);
    }
    return r.fulfill({ contentType: "text/html; charset=utf-8", body: o.html || pageHtml(shadow) });
  });
  await page.goto("https://example.test/flows/digest/" + (o.search || ""));
  await page.waitForFunction(() => !document.querySelector("#ffxDigest [aria-busy=true]"), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(o.settle === undefined ? 300 : o.settle);
  return { ctx, page, errors, calls };
}
