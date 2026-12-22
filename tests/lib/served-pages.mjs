import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { flowsPageRows } from "../../server/routes/flows-pages.js";
import { FLOWS_PAGES, designPageOf, designShell, notFoundPage } from "../../shared/flows-pages.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const shippedSwitches = () => Object.fromEntries([...readFileSync(path.join(ROOT, "wrangler.toml"), "utf8").matchAll(/^(FLOWS_[A-Z0-9_]+) = "([^"]*)"/gm)].map((m) => [m[1], m[2]]));

const SAID = Object.freeze({ text: "A first sentence. A second sentence.", generatedAt: "2026-12-21T21:45:00.000Z" });
export const SUMMARY = Object.freeze({ ...SAID, llm: true, model: "@cf/a/b" });
const ASKED = { "/flows/ticker/": "?t=NVDA", "/flows/strategy/": "?t=NVDA", "/flows/ledger/": "?v=books" };

export async function servedPages({ now = Date.UTC(2026, 11, 22, 15) } = {}) {
  const shipped = shippedSwitches(), open = { ...shipped };
  for (const k of Object.keys(open)) if (open[k] === "owner" || open[k] === "off") open[k] = "on";
  const said = (env, key, owner) => { const w = String(env[key] || "owner").trim().toLowerCase(); return w === "on" || (w === "owner" && owner === true); };
  const out = [];
  for (const [world, vars] of [["shipped", shipped], ["open", open]]) for (const who of ["member", "owner", "visitor"]) {
    const isOwner = () => who === "owner", owner = who === "owner", user = who === "visitor" ? null : { username: "reader" };
    const rows = flowsPageRows({
      currentFlowsUser: async () => user, readFlowsSummary: async () => SUMMARY, isOwner, now: () => now,
      scenesOn: (env) => said(env, "FLOWS_SCENES", owner), voldeskOn: (env) => said(env, "FLOWS_VOLDESK", owner),
      macroOn: (env) => said(env, "FLOWS_MACRO", owner), macroLiveOn: (env) => said(env, "FLOWS_MACRO_LIVE", owner),
    });
    for (const row of rows) {
      if (!row.path.endsWith("/")) continue;
      const url = new URL("https://example.test" + row.path + (ASKED[row.path] || ""));
      let res;
      try { res = await row.handler({ request: new Request(url), url, env: vars, session: null, ctx: {} }); } catch { continue; }
      if (res.status !== 200) continue;
      const html = await res.text();
      out.push({ page: designPageOf(html), path: row.path, who, world, html });
    }
    if (who === "visitor") {
      out.push({ page: designPageOf(notFoundPage()), path: "/flows/nowhere/", who, world, html: designShell(notFoundPage(), true) });
      out.push({ page: "login", path: "/flows/login", who, world, html: designShell(FLOWS_PAGES.loginPage({ error: "x" }), true) });
    }
  }
  return out;
}
