import { HttpError, fixtureRefused, redirect, tickerParam } from "../http.js";
import { ASSET_VERSION, FLOWS_PAGES, assetShell, barShell, designShell, ownerNav, macroNav, oracleShell, railNav, railShell, sheetShell, sideShell, snowShell, storyShell } from "../../shared/flows-pages.js";
import { ALONE } from "../../shared/flows-alone.js";
import { judgeOpen } from "../../shared/flows-judge-view.js";
import { memberShell } from "../../shared/flows-member-shell.js";
import { modeOf } from "../../shared/flows-member-state.js";
import { EXPORT_PAGES, pageHold } from "../../shared/flows-export-build.js";
import { ledgerLiveOn } from "../../shared/flows-ledger-live.js";
import { positioningMode, positioningWord } from "../../shared/flows-pos-switch.js";
import { eventRiskOpen, eventRiskHalts } from "../../shared/flows-er-switch.js";
import { flowlabMode } from "../../shared/flows-flowlab.js";
import { flowlabShell } from "../../shared/flows-flowlab-shell.js";
import { skyShell } from "../../shared/flows-sky-shell.js";
import { bookShell } from "../../shared/flows-book-shell.js";
import { standingShell } from "../../shared/flows-standing-shell.js";
import { floorFundsMode } from "../../shared/flows-floor-funds.js";
import { TICKER_RE } from "../../shared/flows-live.js";
import { barsMode } from "../../shared/flows-bars.js";
import { fallMode, fallOpen } from "../../shared/flows-fall.js";
import { marketMode } from "../../shared/flows-market-mount.js";
import { pushOpen } from "../../shared/flows-push.js";
import { speculateOn, speculationHeader } from "../../shared/flows-speculate.js";

const floorFundsOn = (env, owner) => {
  const mode = floorFundsMode(env);
  return mode === "on" || (mode === "owner" && owner === true);
};

export function askedName(params, cookie) {
  const asked = String((params && params.get("t")) || "").trim().toUpperCase();
  if (asked) return TICKER_RE.test(asked) ? asked : "";
  const kept = /(?:^|;\s*)fx_name=([A-Z][A-Z0-9.-]{0,9})(?:;|$)/.exec(String(cookie || ""));
  return kept ? kept[1] : "";
}

const homeNet = (env, owner) => {
  const mode = String(env && env.FLOWS_HOME_NET || "").trim().toLowerCase();
  return mode === "on" || (mode === "owner" && owner === true);
};

export const assetsOn = (env) => String(env && env.FLOWS_ASSETS || "").trim().toLowerCase() === "on";

const oracleMode = (env, owner) => {
  const mode = String(env && env.FLOWS_ORACLE || "").trim().toLowerCase();
  if (mode === "on") return "on";
  return mode === "owner" && owner === true ? "on" : "off";
};

const researchOn = (env, owner) => {
  const mode = modeOf(env?.FLOWS_RESEARCH ?? "owner");
  return mode === "on" || (mode === "owner" && owner === true);
};

export const designOn = (env, owner) => {
  const mode = String((env && env.FLOWS_DESIGN) || "").trim().toLowerCase();
  return mode === "2" || (mode === "owner" && owner === true);
};

export const snowOn = (env) => String((env && env.FLOWS_SNOW) || "").trim().toLowerCase() === "on";
export const sheetsOn = (env) => String((env && env.FLOWS_SHEETS) || "").trim().toLowerCase() === "built";
export const dressed = (page, env, owner) => sheetShell(snowShell(storyShell(designShell(page, designOn(env, owner)), judgeOpen(env, owner)), snowOn(env)), sheetsOn(env));

const gateWord = (env, key) => String(env[key] || "owner").trim().toLowerCase();
const pageGateOpen = (mode, owner) => mode !== "off" && (mode === "on" || owner === true);
const aloneOpen = (env, owner) => { const drawn = designOn(env, owner); return Object.fromEntries(ALONE.map((p) => [p.key, drawn && pageGateOpen(gateWord(env, p.gate), owner)])); };
const railOpen = (env, owner) => ({ ...aloneOpen(env, owner), positioning: positioningMode(env, owner), waterfall: fallOpen(env, owner) });

const atlasAccess = (env, owner, macroOn) => ({
  owner,
  hasMacro: macroOn(env, owner),
  hasFlowLab: flowlabMode(env, owner) === "on",
  hasMoves: pageGateOpen(gateWord(env, "FLOWS_MOVES"), owner),
  hasRotation: pageGateOpen(gateWord(env, "FLOWS_ROTATION"), owner),
  hasLedger: pageGateOpen(gateWord(env, "FLOWS_LEDGER"), owner),
  hasPositioning: pageGateOpen(gateWord(env, "FLOWS_POSITIONING"), owner),
  hasWaterfall: fallOpen(env, owner),
  ...aloneOpen(env, owner),
});

export const standingOn = (env, owner) => {
  const mode = modeOf(env && env.FLOWS_ASKS);
  return (mode === "on" || (mode === "owner" && owner === true)) && aloneOpen(env, owner).screen;
};

export const memberOptions = (env, owner, slug) => {
  const state = modeOf(env && env.FLOWS_MEMBER_STATE);
  const exports = modeOf(env && env.FLOWS_EXPORTS);
  const exportsOn = exports === "on" || (exports === "owner" && owner === true);
  return {
    slug,
    on: state === "on" || (state === "owner" && owner === true),
    exportOpen: exportsOn && EXPORT_PAGES.includes(slug) && pageHold(slug) === null,
    exportsOn,
  };
};

const PAGES = Object.freeze([
  { slug: "", from: "overview", summary: true, render: (username, summary, owner, scenes, env) => FLOWS_PAGES.overviewPage({ username, summary, net: homeNet(env, owner), design: designOn(env, owner), read: marketMode(env) !== "off" }) },
  { slug: "long", from: "long", render: (username) => FLOWS_PAGES.sidePage({ username, side: "long" }) },
  { slug: "short", from: "short", render: (username) => FLOWS_PAGES.sidePage({ username, side: "short" }) },
  { slug: "watch", from: "watch", render: (username) => FLOWS_PAGES.watchPage({ username }) },
  { slug: "market", render: (username, summary, owner, scenes, env, voldesk) => FLOWS_PAGES.marketPage({ username, owner, scenes, voldesk, funds: floorFundsOn(env, owner), field: aloneOpen(env, owner).field, read: marketMode(env) !== "off" }) },
  { slug: "network", render: (username) => FLOWS_PAGES.networkPage({ username }) },
  { slug: "now", render: (username) => FLOWS_PAGES.nowPage({ username }) },
  { slug: "desk", render: (username) => FLOWS_PAGES.deskPage({ username }) },
  { slug: "strategy", render: (username) => FLOWS_PAGES.strategyPage({ username }) },
  ...ALONE.map((p) => ({ slug: p.key, gate: p.gate, drawn: true, render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES[p.key + "Page"]({ username, ...(p.named ? { name: askedName(gates.asked, gates.cookie) } : {}) }) })),
  { slug: "ticker", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.tickerPage({ username, scenes, privateLens: gates.macroOn(env, owner), research: researchOn(env, owner), design: designOn(env, owner), bars: barsMode(env, owner) === "on", odds: barsMode(env, owner) === "on" && designOn(env, owner) }) },
  { slug: "moves", gate: "FLOWS_MOVES", render: (username) => FLOWS_PAGES.movesPage({ username }) },
  { slug: "rotation", gate: "FLOWS_ROTATION", render: (username) => FLOWS_PAGES.rotationPage({ username }) },
  { slug: "waterfall", gate: "FLOWS_FALL", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.waterfallPage({ username, push: pushOpen(env, owner) }) },
  { slug: "flowlab", flowlab: true, render: (username) => FLOWS_PAGES.flowlabPage({ username }) },
  { slug: "ledger", gate: "FLOWS_LEDGER", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.ledgerPage({ username, live: ledgerLiveOn(env, owner), books: gates.asked.get("v") === "books" }) },
  { slug: "macro", open: "macro", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.macroPage({ username, live: gates.macroLiveOn(env, owner) }) },
  { slug: "events", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.eventsPage({ username, eventrisk: eventRiskOpen(env, owner), halts: eventRiskHalts(env), odds: gates.macroOn(env, owner) }) },
  { slug: "political", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.politicalPage({ username }) },
  { slug: "positioning", gate: "FLOWS_POSITIONING", render: (username) => FLOWS_PAGES.positioningPage({ username }) },
  { slug: "status", ownerOnly: true, render: (username) => FLOWS_PAGES.statusPage({ username }) },
  { slug: "atlas", render: (username, summary, owner, scenes, env, _voldesk, gates) => FLOWS_PAGES.atlasPage({ username, access: atlasAccess(env, owner, gates.macroOn) }) },
]);

const PUBLIC_PAGES = Object.freeze([
  { slug: "about", render: (env) => FLOWS_PAGES.aboutPage({ positioning: positioningWord(env) === "on", waterfall: fallMode(env) === "on", ...Object.fromEntries(ALONE.map((p) => [p.key, designOn(env, false) && gateWord(env, p.gate) === "on"])) }) },
]);

export const FLOWS_PAGE_SLUGS = Object.freeze(PAGES.map((page) => page.slug));

export const barOpen = (env, username, owner, { scenesOn, voldeskOn, macroOn }) => {
  const drawn = designOn(env, owner), pages = PAGES.filter((page) => (!page.gate || pageGateOpen(gateWord(env, page.gate), owner)) && (!page.drawn || drawn) &&
    (page.open !== "macro" || macroOn(env, owner)) && (!page.flowlab || flowlabMode(env, owner) === "on") && (!page.ownerOnly || owner)).map((page) => page.slug || "overview");
  const risk = eventRiskOpen(env, owner);
  const parts = [
    ["about", String(env.FLOWS_FRONT_DOOR || "on").trim().toLowerCase() !== "off"],
    ["scenes", scenesOn(env, username)], ["voldesk", voldeskOn(env, username)],
    ["eventrisk", risk], ["halts", risk && eventRiskHalts(env)],
    ["design", drawn], ["research", researchOn(env, owner)],
  ];
  return pages.concat(parts.filter(([, on]) => on === true).map(([word]) => word));
};

export const FLOWS_PUBLIC_SLUGS = Object.freeze(PUBLIC_PAGES.map((page) => page.slug));

export const FLOWS_GONE = Object.freeze({ 2: "/flows/", ask: "/flows/", track: "/flows/", history: "/flows/", unusual: "/flows/", glossary: "/flows/about/" });

export const FLOWS_GONE_SLUGS = Object.freeze(Object.keys(FLOWS_GONE));


const GET_HEAD = ["GET", "HEAD"];

const html = (body, more) => new Response(body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", ...more } });

const slashed = (slug) => "/flows/" + (slug === "" ? "" : slug + "/");

export function flowsPageRows(deps) {
  const { currentFlowsUser, readFlowsSummary, isOwner, scenesOn = () => false, voldeskOn = () => false, macroOn = () => false, macroLiveOn = () => false, now = Date.now } = deps;
  const rows = [];

  rows.push({
    id: "flows.pages.root",
    path: "/flows",
    methods: GET_HEAD,
    auth: "none",
    handler: ({ url }) => redirect(new URL("/flows/", url).toString(), 308),
  });

  rows.push({
    id: "flows.pages.login",
    path: "/flows/login/",
    methods: GET_HEAD,
    auth: "none",
    handler: ({ env }) => html(dressed(FLOWS_PAGES.loginPage(), env, false)),
  });

  for (const page of PAGES) {
    const path = slashed(page.slug);
    rows.push({
      id: "flows.pages." + (page.slug === "" ? "overview" : page.slug),
      path,
      methods: GET_HEAD,
      auth: "none",
      handler: async ({ request, env, url }) => {
        if (page.from !== undefined && url.searchParams.has("t")) {
          const wanted = (url.searchParams.get("t") || "").trim();
          if (wanted) {
            return redirect(new URL(
              "/flows/ticker/?t=" + encodeURIComponent(wanted) +
              "&s=signal&from=" + page.from, url).toString(), 302);
          }
        }
        const session = await currentFlowsUser(request, env);
        if (session && page.gate) {
          const mode = gateWord(env, page.gate);
          if (!pageGateOpen(mode, mode !== "off" && mode !== "on" && isOwner(env, session.username))) throw HttpError.of("not_found");
        }
        if (session && page.drawn && !designOn(env, isOwner(env, session.username))) throw HttpError.of("not_found");
        if (session && page.open === "macro" && !macroOn(env, isOwner(env, session.username))) throw HttpError.of("not_found");
        const summary = session && page.summary ? await readFlowsSummary(env, "board") : null;
        if (!session) return html(dressed(FLOWS_PAGES.loginPage(), env, false));
        const owner = isOwner(env, session.username);
        if (page.ownerOnly && !owner) throw HttpError.of("not_found");
        const slug = page.slug || "overview";
        const labOn = flowlabMode(env, owner) === "on";
        if (page.flowlab && !labOn) throw HttpError.of("not_found");
        const cookie = request.headers.get("Cookie");
        const shown = memberShell(oracleShell(flowlabShell(page.render(session.username, summary, owner, scenesOn(env, session.username), env, voldeskOn(env, session.username), { macroOn, macroLiveOn, asked: url.searchParams, cookie }), slug, labOn), oracleMode(env, owner), slug), memberOptions(env, owner, slug));
        const shelled = macroOn(env, owner) ? macroNav(shown) : shown;
        const open = railOpen(env, owner), railed = assetShell(bookShell(railNav(shelled, open, slug), slug, open.book), assetsOn(env));
        const barred = standingShell(barShell(railed, barOpen(env, session.username, owner, { scenesOn, voldeskOn, macroOn })), standingOn(env, owner));
        return html(skyShell(railShell(dressed(sideShell(owner ? ownerNav(barred) : barred, cookie), env, owner), cookie), cookie, now()), speculateOn(env) && designOn(env, owner) ? { "Speculation-Rules": speculationHeader(ASSET_VERSION) } : null);
      },
    });
    if (page.slug !== "") {
      rows.push({
        id: "flows.pages." + page.slug + ".bare",
        path: "/flows/" + page.slug,
        methods: GET_HEAD,
        auth: "none",
        handler: ({ url }) => redirect(new URL(path, url).toString(), 308),
      });
    }
  }

  for (const page of PUBLIC_PAGES) {
    const path = slashed(page.slug);
    rows.push({
      id: "flows.pages." + page.slug,
      path,
      methods: GET_HEAD,
      auth: "none",
      handler: ({ env }) => {
        if (String(env.FLOWS_FRONT_DOOR || "on").trim().toLowerCase() === "off") throw HttpError.of("not_found");
        return html(dressed(page.render(env), env, false));
      },
    });
    rows.push({
      id: "flows.pages." + page.slug + ".bare",
      path: "/flows/" + page.slug,
      methods: GET_HEAD,
      auth: "none",
      handler: ({ url }) => redirect(new URL(path, url).toString(), 308),
    });
  }

  for (const path of [slashed("research"), "/flows/research"]) {
    rows.push({
      id: "flows.pages.research" + (path.endsWith("/") ? "" : ".bare"),
      path,
      methods: GET_HEAD,
      auth: "none",
      handler: ({ url }) => {
        const ticker = tickerParam(url);
        const target = new URL("/flows/ticker/", url);
        target.searchParams.set("t", TICKER_RE.test(ticker) && !fixtureRefused(url, ticker) ? ticker : "NVDA");
        target.searchParams.set("chart", "response");
        return redirect(target.toString(), 308);
      },
    });
  }

  for (const slug of FLOWS_GONE_SLUGS) {
    for (const path of [slashed(slug), "/flows/" + slug]) {
      rows.push({
        id: "flows.pages.gone." + slug + (path.endsWith("/") ? "" : ".bare"),
        path,
        methods: GET_HEAD,
        auth: "none",
        handler: ({ url }) => redirect(new URL(FLOWS_GONE[slug], url).toString(), 308),
      });
    }
  }

  return rows;
}
