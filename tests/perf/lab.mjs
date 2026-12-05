import { writeFileSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { launch } from "../lib/browser.mjs";
import { buildWorld, serveWorld, D1_TRIP_MS, LAB_NOW, ROOT } from "./world.mjs";
import { PROFILES, measurePage, referenceMs } from "./measure.mjs";
import { PAGES } from "./pages.mjs";
import { summarise, table } from "./report.mjs";

const args = process.argv.slice(2);
const valueOf = (flag, fallback) => { const i = args.indexOf(flag); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const listOf = (flag, fallback) => valueOf(flag, fallback).split(",").map((s) => s.trim()).filter(Boolean);
const wanted = valueOf("--pages", "all");
const pages = wanted === "all" ? PAGES : PAGES.filter((p) => wanted.split(",").includes(p.id));
const profiles = listOf("--profiles", "desk,phone");
const modes = listOf("--modes", "warm,cold");
const runs = Number(valueOf("--runs", "3"));
const out = valueOf("--out", null);
const md = valueOf("--md", null);
const label = valueOf("--label", "");
for (const p of profiles) if (!PROFILES[p]) { console.error(`lab: no profile named ${p}`); process.exit(2); }
if (!pages.length || !(runs >= 1)) { console.error("lab: nothing to measure"); process.exit(2); }

const started = Date.now();
const world = await buildWorld({ emitDir: process.env.FLOWS_EMIT_DIR || null });
if (world.emit.refused.length) {
  console.error(`lab: ${world.emit.refused.length} emitted key(s) were refused by the Worker's own door, so the world is not the one the nightly writes:`);
  for (const r of world.emit.refused.slice(0, 8)) console.error(`  ${r.key}: ${r.status} ${r.body}`);
  process.exit(1);
}
const server = await serveWorld(world);
const browser = await launch({ args: server.browserArgs });
const commit = (() => { try { return execFileSync("git", ["-C", ROOT, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return null; } })();
const result = {
  label, commit, at: new Date(started).toISOString(), node: process.version, chromium: browser.version(), runs,
  model: { protocol: server.protocol, d1TripMs: D1_TRIP_MS, clock: new Date(LAB_NOW).toISOString(), emitKeys: world.emit.keys, feed: "stubbed unavailable", reading: "deterministic" },
  profiles: {}, rows: [],
};
try {
  for (const name of profiles) {
    const profile = PROFILES[name];
    result.profiles[name] = { ...profile, referenceMs: Math.round((await referenceMs(browser, profile)) * 10) / 10 };
    for (const mode of modes) {
      for (const page of pages) {
        const cookie = page.as ? world.cookies[page.as] : null;
        const shots = [];
        for (let i = 0; i < runs; i++) {
          const onMark = () => {
            const m = world.mark();
            return { read: () => { const s = world.since(m); const mine = s.served.filter((r) => !r.path.startsWith("/assets/")); return { d1Trips: s.d1Trips, d1RowsRead: s.d1RowsRead, d1RowsWritten: s.d1RowsWritten, workerMs: mine.reduce((a, r) => a + r.ms, 0), served: mine.length }; } };
          };
          try {
            shots.push(await measurePage(browser, { origin: server.origin, url: page.url, cookie, profile, mode, clock: world.clock, onMark }));
          } catch (error) {
            shots.push(null);
            console.error(`  ${page.id} ${name} ${mode} run ${i + 1}: ${String(error.message).split("\n")[0]}`);
          }
        }
        const s = summarise(shots);
        result.rows.push({ key: `${page.id}|${name}|${mode}`, id: page.id, url: page.url, profile: name, mode, feed: Boolean(page.feed), s });
        console.log(`${name.padEnd(5)} ${mode.padEnd(4)} ${page.id.padEnd(12)} ${String(s.requests).padStart(3)} req ${(s.bytes / 1024).toFixed(0).padStart(5)} KB  api ${String(s.apiCalls).padStart(2)}  trips ${String(Math.round(s.d1Trips ?? 0)).padStart(3)}  fcp ${String(Math.round(s.timings.fcp.med ?? 0)).padStart(5)}  data ${String(Math.round(s.timings.apiDone.med ?? 0)).padStart(5)}  quiet ${String(Math.round(s.timings.domQuiet.med ?? 0)).padStart(5)}  blocked ${String(Math.round(s.timings.tbt.med ?? 0)).padStart(4)}${s.errors.length ? "  errors " + s.errors.length : ""}${s.stable ? "" : "  unstable"}`);
      }
    }
  }
} finally {
  await browser.close();
  await server.close();
  world.close();
}
result.seconds = Math.round((Date.now() - started) / 1000);
if (out) writeFileSync(path.resolve(out), JSON.stringify(result, null, 1) + "\n");
if (md) {
  const parts = [];
  for (const name of profiles) for (const mode of modes) {
    const rows = result.rows.filter((r) => r.profile === name && r.mode === mode);
    parts.push(`### ${PROFILES[name].label}, ${mode === "warm" ? "assets cached" : "empty cache"}\n\n${table(rows)}\n`);
  }
  writeFileSync(path.resolve(md), parts.join("\n"));
}
console.log(`lab: ${result.rows.length} row(s) in ${result.seconds} s${out ? ", written to " + out : ""}`);
