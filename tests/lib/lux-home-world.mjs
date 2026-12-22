import { readFileSync } from "node:fs";
import path from "node:path";
import { nightlyEmit } from "./nightly-emit.mjs";
import { openHome } from "./home-fixtures.mjs";
import { liveEntry, phaseView } from "../../shared/flows-live-worker.js";
import { phaseAt } from "../../shared/flows-freshness.js";
import { macroStrip } from "../../shared/flows-macro-strip.js";

export const MON = "2026-08-24", FRI = "2026-08-21", LIVE_NOW = Date.parse(MON + "T15:25:00.000Z");

const friday = (body) => JSON.parse(JSON.stringify(body)
  .replace(/"(sessionDate|session)":"2026-08-24"/g, `"$1":"${FRI}"`)
  .replace(/"(generatedAt|readAt|t)":"2026-08-24T/g, `"$1":"${FRI}T`));

export function luxHomeWorld({ off = [] } = {}) {
  const dir = nightlyEmit(), read = (k) => JSON.parse(readFileSync(path.join(dir, "-" + k + ".json"), "utf8"));
  const night = { "board?side=long": friday(read("board-long")), "board?side=short": friday(read("board-short")), "board?side=watch": friday(read("board-watch")) };
  for (const k of ["market", "pulse", "events", "scoretrack", "focus", "sector-premium", "universe"]) night[k] = friday(read(k));
  const track = night.scoretrack, still = track.names.filter((n) => n.lastAt === track.sessions.length - 1 && n.d1 && n.d1.cross !== "flipped").sort((a, b) => Math.abs(a.last) - Math.abs(b.last)).slice(0, 3);
  for (const n of still) { n.d1 = { ...n.d1, v: n.d1.v - n.last }; n.last = 0; }
  const ev = night.events;
  ev.history = { ...ev.history };
  ev.rows.slice(0, 12).forEach((r, i) => {
    const day = ev.earningsCalendar.sessions.find((s) => s.date === r.d), late = i % 2 === 1, part = day && day[late ? "afterhours" : "premarket"];
    if (i === 1) {
      ev.history[r.t] = { ...ev.history[r.t], status: "ok", mv: 0.0612 };
      for (const half of ["premarket", "afterhours"]) if (day && day[half]) day[half].rows = (day[half].rows || []).filter((q) => q.t !== r.t);
    }
    if (i === 1 || i % 3 === 2 || !part) return;
    part.rows = (part.rows || []).filter((q) => q.t !== r.t).concat({ t: r.t, d: r.d, when: late ? "postmarket" : "premarket", em: 0.031 + i * 0.0043 });
    if (i % 4 !== 1) ev.history[r.t] = { ...ev.history[r.t], status: "ok", mv: 0.022 + i * 0.003 };
  });
  night.news = read("news");
  night.flowalerts = read("flowalerts");
  const macro = read("macro");
  night["macro?part=strip"] = { v: macro.v, session: FRI, generatedAt: FRI + "T21:45:00.000Z", fixture: true, strip: macroStrip(macro) };
  const led = read("tide-daily"), at = led.cols.indexOf("d");
  night["tide-daily"] = { ...led, sessionDate: FRI, days: led.days.filter((r) => r[at] < MON) };
  const live = {};
  for (const k of ["breadth", "strips", "strips:series", "vol", "news", "alerts"]) live[k] = read("live-" + k);
  for (const t of off) delete live.strips.rows[t];
  const points = read("pulse").tide.points.filter((p) => Date.parse(p.t) <= LIVE_NOW - 180000);
  live.market = { v: 1, key: "live:market", session: MON, fresh: { ...live.breadth.fresh, readAt: MON + "T15:22:00.000Z", cadenceS: 300 }, tide: { status: "ok", date: MON, t: points.map((p) => p.t), ncp: points.map((p) => p.callPrem), npp: points.map((p) => p.putPrem), net: points.map((p) => p.callPrem - p.putPrem) },
    sectors: { status: "ok", reason: null, rows: Object.values(live.breadth.sectors.rows).map((r, i) => ({ etf: r.etf, chg: i === 3 ? -0.0002 : i === 7 ? null : Math.round((i - 4.5) * 31) / 1e4 })) } };
  return { night, live };
}

const reply = (route, body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

export async function openLuxHome(browser, world, { mode = null, patch = null, tweak = null, ...rest } = {}) {
  const held = tweak ? tweak(structuredClone(world)) : world;
  const onRoute = async (route, u) => {
    if (!u.pathname.startsWith("/api/flows/")) return false;
    if (mode === "hang") return true;
    if (mode === "fail") { await reply(route, { error: { code: "store", message: "x" } }, 503); return true; }
    if (mode === "pending") { await reply(route, { status: "pending" }); return true; }
    const name = u.pathname.slice("/api/flows/".length);
    if (name === "lk") {
      const keys = {};
      for (const k of String(u.searchParams.get("k") || "").split(",").filter(Boolean)) {
        const p = held.live[k], f = p && p.fresh;
        keys[k] = p ? { status: "ok", payload: p, updatedAt: Date.parse(f.readAt), fresh: liveEntry({ readAt: Date.parse(f.readAt), session: f.session || p.session, cadenceS: f.cadenceS, source: f.source }, Date.parse(f.readAt), LIVE_NOW) } : { status: "pending", fresh: { state: "pending", reason: "unpublished", klass: "market" } };
      }
      await reply(route, { serverNow: LIVE_NOW, phase: phaseView(phaseAt(LIVE_NOW, null)), keys });
      return true;
    }
    const own = Object.keys(held.night).find((k) => (name + u.search).startsWith(k));
    if (own) { await reply(route, held.night[own]); return true; }
    return false;
  };
  const w = await openHome(browser, { shell: true, design: true, rich: true, reduced: true, now: LIVE_NOW, onRoute, patch, ...rest });
  await w.page.waitForFunction(() => Boolean(document.getElementById("hmStage") && document.getElementById("hmStage").dataset.fit), null, { timeout: 30000 });
  return w;
}

export const drawn = async (page) => {
  await page.waitForFunction(() => document.querySelectorAll("#hmBullB .lx-tr").length > 2 && document.querySelector("#hmEventsB .lx-tr") && document.querySelector("#hmChgB svg") && document.querySelector("#hmLeanB svg") && document.querySelector("#hmWatchB svg"), null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector("#hmStrip .hx-m") && [...document.querySelectorAll('#hmBullB [data-k="px"]')].some((c) => !c.hasAttribute("data-old")), null, { timeout: 10000 }).catch(() => null);
};
