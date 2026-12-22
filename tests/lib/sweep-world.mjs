import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SPECS, NOW, mount, dropEmit } from "./page-world.mjs";
import { createRouter } from "../../server/router.js";
import { flowsPageRows, FLOWS_GONE } from "../../server/routes/flows-pages.js";
import * as D2W from "./design2-world.mjs";
import * as MW from "./macro-world.mjs";
import * as RF from "./rotation-fixture.mjs";
import * as MRW from "./member-render-world.mjs";
import { rotationBody } from "../../server/routes/flows-rotation.js";
import { project } from "../../server/routes/flows-macro.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const OWNER = "anilkaya";
export { NOW, mount, dropEmit, FLOWS_GONE };

const vars = (() => {
  const text = readFileSync(path.join(ROOT, "wrangler.toml"), "utf8");
  const block = text.slice(text.indexOf("[vars]") + 6).split(/\n\[/)[0];
  const out = {};
  for (const line of block.split("\n")) {
    const m = /^([A-Z][A-Z0-9_]*)\s*=\s*"([^"]*)"/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
})();
export const SHIPPED = { ...vars, FLOWS_SNOW: "off", FLOWS_RT_MODE: "off", FLOWS_SHEETS: "" };
if (SHIPPED.FLOWS_DESIGN !== "2") throw new Error("the sweeps read the design every member gets, and wrangler.toml ships FLOWS_DESIGN=" + SHIPPED.FLOWS_DESIGN);

const macroOn = (e, owner) => e.FLOWS_MACRO === "on" || (e.FLOWS_MACRO === "owner" && owner === true);
const table = createRouter(flowsPageRows({
  currentFlowsUser: async (request) => {
    const who = request.headers.get("X-Test-User");
    return who ? { username: who } : null;
  },
  readFlowsSummary: async () => null,
  isOwner: (e, username) => username === OWNER,
  macroOn,
}));
export const PUBLIC = /^\/flows\/(login|about|glossary)\/?$/;

export async function htmlAt(env, pathname, search) {
  const url = new URL(pathname + search, "https://anilkaya.test");
  const res = await table.handle({
    request: new Request(url, { headers: PUBLIC.test(pathname) ? {} : { "X-Test-User": OWNER } }),
    url,
    env,
    ctx: {},
  });
  return res ? { status: res.status, text: await res.text() } : null;
}

const strategy = D2W.strategyWorld(NOW, { ticker: "NVDA", asOf: "2026-08-24" });
const desk = D2W.deskWorld();
const macroBody = MW.macroPayload("ok");
const macroLive = MW.liveBodies(macroBody, "ok");
const rotation = (() => {
  const series = RF.rotationSeries({ drift: { GLD: 0.002, COPX: -0.002 } });
  const cards = new Map(Object.entries(series).map(([t, s]) => [t, RF.rotationCard(s)]));
  return rotationBody(cards, RF.rotationFlow({ tilt: { GLD: 0.04, COPX: -0.04 } }));
})();
export const extra = (r, u) => {
  const a = strategy(r, u) || desk(r, u);
  if (a) return a;
  if (r === "macro") return project(macroBody, u.searchParams.get("part"), u.searchParams.get("sector"));
  if (r === "macro/now") {
    const part = u.searchParams.get("part");
    return part === "fx" ? macroLive.fx(u.searchParams.get("pair")) : macroLive[part] || null;
  }
  if (r === "rotation") return rotation;
  return null;
};
export const memberUniverse = ["NVDA", "AAPL", "MSFT", "TSLA", "SPY", "QQQ", "AMZN", "META", "GOOGL", "AMD"];


export const SETTLED = () => new Promise((done) => {
  const count = () => document.getElementsByTagName("*").length + ":" + document.body.innerText.length;
  let last = count();
  let still = 0;
  const tick = () => {
    const now = count();
    if (now === last) still++;
    else { last = now; still = 0; }
    if (still >= 12) done(true);
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

export const FREEZE = "*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; } html { scroll-behavior: auto !important; }";


export const specs = SPECS.filter((s) => !Object.keys(FLOWS_GONE).includes(s.id));

export function memberPage(raw) {
  const me = MRW.fakeMe({ member: OWNER, universe: memberUniverse });
  return new Proxy(raw, {
    get(target, key) {
      if (key === "route") {
        return (pattern, handler) => target.route(pattern, (route, request) => {
          if (new URL(request.url()).pathname.startsWith("/api/me/")) return MRW.handleMe(route, me);
          return handler(route, request);
        });
      }
      const value = target[key];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

