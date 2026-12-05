import { HttpError, fixtureRefused, redirect, tickerParam } from "../http.js";
import { FLOWS_PAGES, designShell, ffSlots, fireNav, ownerNav, macroNav, oracleShell, positioningNav, sideShell, snowShell } from "../../shared/flows-pages.js";
import { ROUTE_FLAGS, flagOn, modeOf as ffMode } from "../ff-health.js";
import { memberShell } from "../../shared/flows-member-shell.js";
import { modeOf } from "../../shared/flows-member-state.js";
import { EXPORT_PAGES, pageHold } from "../../shared/flows-export-build.js";
import { ledgerLiveOn } from "../../shared/flows-ledger-live.js";
import { positioningMode, positioningWord } from "../../shared/flows-pos-switch.js";
import { eventRiskOpen, eventRiskHalts } from "../../shared/flows-er-switch.js";
import { flowlabMode } from "../../shared/flows-flowlab.js";
import { flowlabShell } from "../../shared/flows-flowlab-shell.js";
import { floorFundsMode } from "../../shared/flows-floor-funds.js";
import { TICKER_RE } from "../../shared/flows-live.js";

const floorFundsOn = (env, owner) => {
  const mode = floorFundsMode(env);
  return mode === "on" || (mode === "owner" && owner === true);
};

const homeNet = (env, owner) => {
  const mode = String(env && env.FLOWS_HOME_NET || "").trim().toLowerCase();
  return mode === "on" || (mode === "owner" && owner === true);
};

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
export const dressed = (page, env, owner) => snowShell(designShell(page, designOn(env, owner)), snowOn(env));

const gateWord = (env, key) => String(env[key] || "owner").trim().toLowerCase();
const pageGateOpen = (mode, owner) => mode !== "off" && (mode === "on" || owner === true);

const atlasAccess = (env, owner, macroOn) => ({
  owner,
  hasMacro: macroOn(env, owner),
  hasFlowLab: flowlabMode(env, owner) === "on",
  hasMoves: pageGateOpen(gateWord(env, "FLOWS_MOVES"), owner),
  hasRotation: pageGateOpen(gateWord(env, "FLOWS_ROTATION"), owner),
  hasFlows2: pageGateOpen(gateWord(env, "FLOWS_2"), owner),
  hasLedger: pageGateOpen(gateWord(env, "FLOWS_LEDGER"), owner),
  hasPositioning: pageGateOpen(gateWord(env, "FLOWS_POSITIONING"), owner),
  hasFire: ffPageOpen(env, "fire"),
  hasWires: ffPageOpen(env, "wires"),
  hasInbox: ffPageOpen(env, "inbox"),
  hasResearch: researchOn(env, owner),
});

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

export const ffPageOpen = (env, part) => ffMode(env) !== "off" && flagOn(env, ROUTE_FLAGS[part]);

const ffPending = (page) => (username, summary, owner, scenes, env) => FLOWS_PAGES.ffPendingPage({ username, page, shadow: ffMode(env) === "shadow" });

const PAGES = Object.freeze([
  { slug: "", from: "overview", summary: true, render: (username, summary, owner, scenes, env) => FLOWS_PAGES.overviewPage({ username, summary, net: homeNet(env, owner) }) },
  { slug: "long", from: "long", render: (username) => FLOWS_PAGES.sidePage({ username, side: "long" }) },
  { slug: "short", from: "short", render: (username) => FLOWS_PAGES.sidePage({ username, side: "short" }) },
  { slug: "watch", from: "watch", render: (username) => FLOWS_PAGES.watchPage({ username }) },
  { slug: "market", render: (username, summary, owner, scenes, env, voldesk) => FLOWS_PAGES.marketPage({ username, owner, scenes, voldesk, funds: floorFundsOn(env, owner) }) },
  { slug: "network", render: (username) => FLOWS_PAGES.networkPage({ username }) },
  { slug: "now", render: (username) => FLOWS_PAGES.nowPage({ username }) },
  { slug: "desk", render: (username) => FLOWS_PAGES.deskPage({ username }) },
  { slug: "strategy", render: (username) => FLOWS_PAGES.strategyPage({ username }) },
  { slug: "ticker", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.tickerPage({ username, scenes, xcheck: voldesk, privateLens: gates.macroOn(env, owner), research: researchOn(env, owner) }) },
  { slug: "moves", gate: "FLOWS_MOVES", render: (username) => FLOWS_PAGES.movesPage({ username }) },
  { slug: "rotation", gate: "FLOWS_ROTATION", render: (username) => FLOWS_PAGES.rotationPage({ username }) },
  { slug: "2", gate: "FLOWS_2", render: (username) => FLOWS_PAGES.flows2Page({ username }) },
  { slug: "flowlab", flowlab: true, render: (username) => FLOWS_PAGES.flowlabPage({ username }) },
  { slug: "unusual", render: (username, summary, owner) => FLOWS_PAGES.unusualPage({ username, owner }) },
  { slug: "ledger", gate: "FLOWS_LEDGER", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.ledgerPage({ username, live: ledgerLiveOn(env, owner) }) },
  { slug: "macro", open: "macro", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.macroPage({ username, live: gates.macroLiveOn(env, owner) }) },
  { slug: "events", render: (username, summary, owner, scenes, env, voldesk, gates) => FLOWS_PAGES.eventsPage({ username, eventrisk: eventRiskOpen(env, owner), halts: eventRiskHalts(env), odds: gates.macroOn(env, owner) }) },
  { slug: "political", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.politicalPage({ username, layers: positioningMode(env, owner) }) },
  { slug: "positioning", gate: "FLOWS_POSITIONING", render: (username) => FLOWS_PAGES.positioningPage({ username }) },
  { slug: "status", ownerOnly: true, render: (username) => FLOWS_PAGES.statusPage({ username }) },
  { slug: "fire", ff: "fire", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.firePage({ username, shadow: ffMode(env) === "shadow", feed: eventRiskOpen(env, owner) }) },
  { slug: "inbox", ff: "inbox", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.inboxPage({ username, shadow: ffMode(env) === "shadow" }) },
  { slug: "digest", ff: "inbox", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.digestPage({ username, shadow: ffMode(env) === "shadow" }) },
  { slug: "wires", ff: "wires", render: (username, summary, owner, scenes, env) => FLOWS_PAGES.wiresPage({ username, shadow: ffMode(env) === "shadow" }) },
  { slug: "atlas", render: (username, summary, owner, scenes, env, _voldesk, gates) => FLOWS_PAGES.atlasPage({ username, access: atlasAccess(env, owner, gates.macroOn) }) },
]);

const PUBLIC_PAGES = Object.freeze([
  { slug: "about", render: (env) => FLOWS_PAGES.aboutPage({ positioning: positioningWord(env) === "on" }) },
  { slug: "glossary", render: () => FLOWS_PAGES.glossaryPage() },
]);

export const FLOWS_PAGE_SLUGS = Object.freeze(PAGES.map((page) => page.slug));

export const FLOWS_PUBLIC_SLUGS = Object.freeze(PUBLIC_PAGES.map((page) => page.slug));

export const FLOWS_GONE_SLUGS = Object.freeze(["ask", "track", "history"]);


const GET_HEAD = ["GET", "HEAD"];

const html = (body) => new Response(body, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });

const slashed = (slug) => "/flows/" + (slug === "" ? "" : slug + "/");

export function flowsPageRows(deps) {
  const { currentFlowsUser, readFlowsSummary, isOwner, scenesOn = () => false, voldeskOn = () => false, macroOn = () => false, macroLiveOn = () => false } = deps;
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
        if (session && page.open === "macro" && !macroOn(env, isOwner(env, session.username))) throw HttpError.of("not_found");
        if (session && page.ff && !ffPageOpen(env, page.ff)) throw HttpError.of("not_found");
        const summary = session && page.summary ? await readFlowsSummary(env, "board") : null;
        if (!session) return html(dressed(FLOWS_PAGES.loginPage(), env, false));
        const owner = isOwner(env, session.username);
        if (page.ownerOnly && !owner) throw HttpError.of("not_found");
        const slug = page.slug || "overview";
        const labOn = flowlabMode(env, owner) === "on";
        if (page.flowlab && !labOn) throw HttpError.of("not_found");
        const shown = memberShell(oracleShell(flowlabShell(page.render(session.username, summary, owner, scenesOn(env, session.username), env, voldeskOn(env, session.username), { macroOn, macroLiveOn }), slug, labOn), oracleMode(env, owner), slug), memberOptions(env, owner, slug));
        const shelled = macroOn(env, owner) ? macroNav(shown) : shown;
        const rendered = fireNav(shelled, ffPageOpen(env, "fire"), slug);
        const marked = ffSlots(rendered, { mark: ffPageOpen(env, "wires"), panel: ffPageOpen(env, "inbox"), slug });
        const railed = positioningNav(marked, positioningMode(env, owner), slug);
        return html(dressed(sideShell(owner ? ownerNav(railed) : railed, request.headers.get("Cookie")), env, owner));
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
        handler: ({ url }) => redirect(new URL("/flows/", url).toString(), 308),
      });
    }
  }

  return rows;
}
