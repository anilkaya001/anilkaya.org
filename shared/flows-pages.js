export const ASSET_VERSION = "544";

import { RELEASE } from "./flows-release.js";
import { flowsV2AtlasBody } from "./flows-v2-atlas.js";
import { RESET_SAID } from "./flows-ai.js";
import { clock as trtClock, stamp as trtStamp } from "./flows-time.js";
import { etDayOf, isSession, shiftDay } from "./flows-quant-time.js";
import { lastCompletedSession, phaseAt } from "./flows-freshness.js";
import { ledgerBody, LEDGER_DESCRIPTION, LEDGER_STYLES, LEDGER_SCRIPTS } from "./flows-page-ledger.js";
import { positioningBody, POSITIONING_DESCRIPTION, POSITIONING_STYLES, POSITIONING_SCRIPTS } from "./flows-page-positioning.js";
import { HORIZON_SESSIONS } from "./flows-horizon.js";
import { macroBody, MACRO_DESCRIPTION, MACRO_STYLES, MACRO_SCRIPTS, MACRO_DEFER } from "./flows-page-macro.js";
import { COPY as VD_COPY } from "./flows-voldesk-copy.js";
import { flowlabBody, FLOWLAB_DESCRIPTION, FLOWLAB_STYLES, FLOWLAB_SCRIPTS } from "./flows-page-flowlab.js";
import { NIGHT_GROUPS, changeTag, nightChip, nightSaid } from "./flows-neuron-night.js";

export const CALENDAR_BACK_DAYS = 14;
export const CALENDAR_SESSIONS = 60;

export function sessionCalendar(now = Date.now()) {
  const today = Number.isFinite(now) ? etDayOf(now) : null;
  if (!today) return [];
  const out = [];
  for (let d = shiftDay(today, -CALENDAR_BACK_DAYS); d && out.length < CALENDAR_SESSIONS; d = shiftDay(d, 1)) if (isSession(d)) out.push(d);
  return out;
}

export const PAST_SESSIONS = 60;

export function pastSessions(now = Date.now()) {
  const today = Number.isFinite(now) ? etDayOf(now) : null;
  if (!today) return [];
  const out = [];
  for (let d = shiftDay(today, -1), guard = 0; d && out.length < PAST_SESSIONS && guard < 200; d = shiftDay(d, -1), guard++) if (isSession(d)) out.push(d);
  return out.reverse();
}

export const FONTS_VERSION = "428";

const v = (path) => `${path}?v=${ASSET_VERSION}`;

const reads = (...paths) => paths.map((path) => "/api/flows/" + path);
export const FIRST_READS = Object.freeze({
  overview: reads("board?side=long", "board?side=short", "lk?k=market,vol,breadth,strips,strips:series,focus", "board?side=watch", "market", "flowalerts", "events", "scoretrack",
    "universe?cols=t,sec,chg,iv30p,ed,rd", "sector-premium", "news", "pulse", "regime", "focus"),
  home: reads("board?side=long", "board?side=short", "lk?k=market,vol,breadth,strips,strips:series,focus", "board?side=watch", "market", "flowalerts", "events", "scoretrack",
    "universe?cols=t,sec,chg,iv30p,ed,rd,tilt", "sector-premium", "news", "pulse", "tide-daily", "macro?part=strip", "focus"),
  long: reads("board?side=long", "ideas"),
  short: reads("board?side=short", "ideas"),
  watch: reads("board?side=watch", "scoretrack"),
  market: reads("flowalerts", "market", "sectors", "movers", "pulse", "board?side=long", "board?side=short", "regime", "universe", "lk?k=market,breadth,vol,strips"),
  moves: reads("universe?cols=t,sec,chg,iv30p,sig,f2,f3,ed,rd,mcap"),
  ticker: reads("card?t={t}", "summary?t={t}", "card-x?t={t}", "hist?t={t}"),
});
const early = (key) => (FIRST_READS[key] ? `<script id="fxEarly" src="${v("/assets/js/flows-early.js")}" data-reads="${FIRST_READS[key].join(" ")}"></script>\n` : "");

const APP_HEAD = () => `<link rel="manifest" href="${v("/assets/data/flows-app.webmanifest")}">
<link rel="apple-touch-icon" href="${v("/assets/img/flows-icon-180.png")}">
<meta name="apple-mobile-web-app-title" content="Flows">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
`;

const head = (title, description, styles = [], first = "") => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#07080b">
<meta name="color-scheme" content="dark">
<meta name="robots" content="noindex, nofollow">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
${APP_HEAD()}${early(first)}<link rel="preload" href="/assets/fonts/GoogleSans-latin.woff2?v=${FONTS_VERSION}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${v("/assets/css/base.css")}">
<link rel="stylesheet" href="${v("/assets/css/flows.css")}">
${styles.map((href) => `<link rel="stylesheet" href="${v(String(href))}">`).join("\n")}
</head>`;

const GLYPHS = {
  info: '<circle cx="12" cy="12" r="9.25"/><path d="M12 11v5.5"/><circle cx="12" cy="7.6" r="1.2" fill="currentColor" stroke="none"/>',
  live: '<circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="8.5" opacity=".35"/>',
  closed: '<path d="M19.6 14.7A8.2 8.2 0 0 1 9.3 4.4a8.2 8.2 0 1 0 10.3 10.3z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  pending: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="2.3 3.05"/>',
  quiet: '<circle cx="12" cy="12" r="9"/><path d="M8.2 12h7.6"/>',
  withheld: '<path d="M3 12s3.3-6 9-6c1.6 0 3 .4 4.2 1.1M21 12s-3.3 6-9 6c-1.7 0-3.1-.5-4.3-1.2"/><path d="M9.9 14.1a3 3 0 0 1 4.2-4.2"/><path d="M4.5 19.5 19.5 4.5"/>',
  unavailable: '<circle cx="12" cy="12" r="9"/><path d="M5.7 18.3 18.3 5.7"/>',
  up: '<path d="M12 4.5 21 19H3z" fill="currentColor" stroke="none"/>',
  down: '<path d="M12 19.5 3 5h18z" fill="currentColor" stroke="none"/>',
  flat: '<rect x="4" y="10" width="16" height="4" rx="2" fill="currentColor" stroke="none"/>',
  gamma: '<path d="M5 7c2.5 0 3.6 1.9 5 5.5L12 17l2-4.5C15.4 9 16.5 7 19 7"/><path d="M12 17c-1 1.4-1.1 3.1 0 3.4 1.1-.3 1-2 0-3.4"/>',
  vega: '<path d="M6 7l6 11c3.5-3 5.5-7 5.5-11"/>',
  expand: '<path d="M14 4h6v6M20 4l-6.5 6.5M10 20H4v-6M4 20l6.5-6.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 20 20"/>',
  star: '<path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7z"/>',
  neuron: '<path d="M4.8 19V7.34C4.8 6.72 4.8 5.96 5.28 5.48C5.76 5 6.52 5 7.14 5C7.19 5 8.76 5 10.16 7.59C10.82 8.81 11.57 10.85 12 12C12.43 13.15 13.18 15.19 13.84 16.41C15.24 19 16.81 19 16.86 19C17.48 19 18.24 19 18.72 18.52C19.2 18.04 19.2 17.28 19.2 16.66V5"/>',
  "neuron-s": '<path d="M4.8 19V7.34C4.8 6.72 4.8 5.96 5.28 5.48C5.76 5 6.52 5 7.14 5C7.19 5 8.76 5 10.16 7.59C10.82 8.81 11.57 10.85 12 12C12.43 13.15 13.18 15.19 13.84 16.41C15.24 19 16.81 19 16.86 19C17.48 19 18.24 19 18.72 18.52C19.2 18.04 19.2 17.28 19.2 16.66V5"/>',
  calc: '<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 8h7M8.5 12h2M13.5 12h2M8.5 16h2M13.5 16h2"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  stop: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="3.2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  hall: '<path d="M4 20h16M5.5 17h13M7 10.5V17M10.3 10.5V17M13.7 10.5V17M17 10.5V17M3.8 9.5 12 4.5l8.2 5z"/>',
  list: '<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="4.8" cy="7" r="1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="17" r="1" fill="currentColor" stroke="none"/>',
  stack: '<rect x="4" y="9" width="16" height="11" rx="2.8"/><path d="M6.5 6h11M9 3.2h6"/>',
  wave: '<path d="M3 12.5c2.3-5.3 4.7-5.3 7 0s4.7 5.3 7 0c1.2-2.7 2.5-3.5 4-3"/>',
  quad: '<path d="M12 3.5v17M3.5 12h17"/><circle cx="16.5" cy="7.5" r="1.6"/><path d="M6.5 17.5c1.2-3.6 3.4-6 7.4-8.4"/>',
  levels: '<path d="M4 7h16M4 12h9M4 17h16"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6z"/>',
  uncovered: '<path d="M12 3.5 19 6v5.5c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6z"/><path d="M4 4l16 16"/>',
  home: '<path d="M4 10.4 12 4l8 6.4V19a1.2 1.2 0 0 1-1.2 1.2H14.5v-5.4h-5v5.4H5.2A1.2 1.2 0 0 1 4 19z"/>',
  long: '<path d="M4 17l5.2-5.2 3.6 3.6L20 8.2"/><path d="M15 8h5v5"/>',
  short: '<path d="M4 7l5.2 5.2 3.6-3.6L20 15.8"/><path d="M15 16h5v-5"/>',
  market: '<path d="M5 19.5v-5M10 19.5V9M15 19.5v-7.5M20 19.5V5.5"/>',
  unusual: '<path d="M13.2 3 5.5 13.4h6L10.8 21l7.7-10.4h-6z"/>',
  flask: '<path d="M9.5 3.5h5M10.5 3.5v5.6L5.4 17.6A2 2 0 0 0 7.1 20.5h9.8a2 2 0 0 0 1.7-2.9l-5.1-8.5V3.5"/><path d="M7.6 14.5h8.8"/>',
  layers: '<path d="M12 4 3.5 8.4 12 12.8l8.5-4.4z"/><path d="M3.5 12.4 12 16.8l8.5-4.4"/><path d="M3.5 16.2 12 20.6l8.5-4.4"/>',
  bubble: '<path d="M6 5h12a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 18 17h-6.2l-4.3 3.4V17H6a2.5 2.5 0 0 1-2.5-2.5v-7A2.5 2.5 0 0 1 6 5z"/>',
  track: '<path d="M3 13h3.2l2.3-6 3.4 11 3.2-8.5 1.9 3.5H21"/>',
  sidebar: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M9.5 5v14"/>',
  boards: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  bars: '<path d="M6 18v-3M12 18v-7M18 18V7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="3.8" ry="9"/><path d="M3 12h18"/>',
  fire: '<path d="M12 4.5c.75 3.6 4.8 5.55 4.8 9.75a4.8 4.8 0 0 1-9.6 0c0-2.25 1.2-3.3 2.1-4.8.75 1.05 1.5 1.35 1.95 1.35C11.55 9.6 11.85 7.8 12 4.5z"/>',
  bell: '<path d="M6.2 16.8V11a5.8 5.8 0 0 1 11.6 0v5.8l1.7 1.7H4.5z"/><path d="M10 20.6a2.2 2.2 0 0 0 4 0"/>',
};

const SPRITE = `<svg class="ui-sprite" aria-hidden="true" focusable="false" width="0" height="0">${
  Object.entries(GLYPHS).map(([k, d]) => `<symbol id="g-${k}" viewBox="0 0 24 24">${d}</symbol>`).join("")}</svg>`;

const glyph = (name) => `<svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-${name}"/></svg>`;

const RAMP = (axis, channel) => {
  const to = axis === "x" ? 'x2="1" y2="0"' : 'x2="0" y2="1"';
  const at = (n) => (channel === "r" ? `rgb(${n},0,0)` : `rgb(0,${n},0)`);
  return `<linearGradient id="${axis}" x1="0" y1="0" ${to}><stop offset="0" stop-color="${at(40)}"/><stop offset=".22" stop-color="${at(128)}"/><stop offset=".78" stop-color="${at(128)}"/><stop offset="1" stop-color="${at(216)}"/></linearGradient>`;
};

export const lensMap = () => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs>${RAMP("x", "r")}${RAMP("y", "g")}</defs>` +
  '<rect width="100" height="100" fill="url(#x)"/><rect width="100" height="100" fill="url(#y)" style="mix-blend-mode:screen"/></svg>');

const LENS = `<svg class="ui-sprite" aria-hidden="true" focusable="false" width="0" height="0"><filter id="fx-lens" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feImage href="${lensMap()}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;

const initials = (username) => {
  const name = String(username || "").trim();
  if (!name) return "—";
  const parts = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const said = parts.length >= 2
    ? parts[0].slice(0, 1) + parts[1].slice(0, 1)
    : name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2);
  return escapeHTML(said.toUpperCase() || "—");
};

const sitePill = () => `
<header class="topbar">
  <a class="topbar__brand" href="/" aria-label="Home">&#949;</a>
  <nav class="pill" aria-label="Primary">
    <a href="/">Home</a>
    <a href="/articles/">Articles</a>
    <a href="/lab/"><span class="lab-full">Econometrics&nbsp;Lab</span><span class="lab-short">Lab</span></a>
    <a href="/flows/" class="is-active" aria-current="page">Flows</a>
  </nav>
</header>`;

export const FLOWS_NAV = [
  { group: "Today", id: "railToday", items: [
    { key: "overview", href: "/flows/", label: "Home", glyph: "home", title: "Today" },
    { key: "watch", href: "/flows/watch/", label: "Watchlist", glyph: "star", count: true },
    { key: "waterfall", href: "/flows/waterfall/", label: "Waterfall", glyph: "unusual", switched: true },
  ] },
  { group: "Boards", id: "railBoards", items: [
    { key: "long", href: "/flows/long/", label: "Bullish", glyph: "long", count: true },
    { key: "short", href: "/flows/short/", label: "Bearish", glyph: "short", count: true },
  ] },
  { group: "Market", id: "railMarket", items: [
    { key: "market", href: "/flows/market/", label: "Market", glyph: "market" },
    { key: "moves", href: "/flows/moves/", label: "Moves", glyph: "wave" },
    { key: "rotation", href: "/flows/rotation/", label: "Rotation", glyph: "quad" },
    { key: "flowlab", href: "/flows/flowlab/", label: "Flow Lab", glyph: "flask", ownerOnly: true },
    { key: "ledger", href: "/flows/ledger/", label: "Ledger", glyph: "levels" },
    { key: "macro", href: "/flows/macro/", label: "Macro", glyph: "globe", gate: "macro" },
    { key: "events", href: "/flows/events/", label: "Events", glyph: "cal", count: true },
    { key: "political", href: "/flows/political/", label: "Political", glyph: "hall" },
    { key: "positioning", href: "/flows/positioning/", label: "Positioning", glyph: "stack", switched: true },
  ] },
  { group: "Tools", id: "railTools", items: [
    { key: "strategy", href: "/flows/strategy/", label: "Strategy", glyph: "flask" },
    { key: "desk", href: "/flows/desk/", label: "Premium desk", glyph: "layers" },
  ] },
];

const RAIL_END = `
  </nav>
  <div class="fx-side-f">`;

const groupKeys = (id) => FLOWS_NAV.find((g) => g.id === id).items.map((it) => it.key);

export const FLOWS_TABS = Object.freeze([
  { href: "/flows/", label: "Home", glyph: "home", keys: ["overview"] },
  { href: "/flows/long/", label: "Boards", glyph: "boards", group: "railBoards", keys: groupKeys("railBoards") },
  { href: "/flows/ticker/", label: "Search", glyph: "search", keys: ["ticker"], search: true },
  { href: "/flows/market/", label: "Market", glyph: "market", group: "railMarket", keys: groupKeys("railMarket") },
].map((tab) => Object.freeze({ ...tab, keys: Object.freeze(tab.keys) })));

const TABS = FLOWS_TABS;

const railItem = (active) => (it) => {
  if ((it.ownerOnly || it.switched || it.gate) && it.key !== active) return "";
  const on = it.key === active;
  const badge = it.count ? `<span class="rail-count" data-rail-count="${it.key}" hidden></span>` : "";
  return `<a href="${it.href}"${on ? ' class="is-on" aria-current="page"' : ""}>` +
    `${glyph(it.glyph)}<span class="rail-label">${it.label}</span>${badge}</a>`;
};

const railGroup = (g, active) => `
    <p class="rail-group" id="${g.id}">${g.group}</p>
    <div class="rail-items" role="group" aria-labelledby="${g.id}">
      ${g.items.map(railItem(active)).filter(Boolean).join("\n      ")}
    </div>`;

const BRAND_GLYPH = '<svg class="ff-glyph" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle class="ff-halo" cx="8" cy="8" r="6.5"/><path class="ff-core" d="M8 2.2c.5 2.4 3.2 3.7 3.2 6.5a3.2 3.2 0 0 1-6.4 0c0-1.5.8-2.2 1.4-3.2.5.7 1 .9 1.3.9C7.7 5.6 7.9 4.4 8 2.2z"/></svg>';
const BRAND_WORD = 'Fire &amp; Forget<sup>&#8482;</sup>';
const BRAND_MEMBER = "/flows/about/";
const BRAND_OWNER = "/flows/status/#view=coverage";
const BRAND_NAME = "Fire and Forget, the nightly and live pipeline that keeps every name current";

export function brandMark(href) {
  if (!href) return `<span class="ff-brand">${BRAND_GLYPH}<span class="ff-word">${BRAND_WORD}</span></span>`;
  const to = href === BRAND_OWNER ? "Open data coverage" : "Read about it";
  return `<a class="ff-brand" href="${href}" aria-label="Fire &amp; Forget. ${BRAND_NAME}. ${to}">${BRAND_GLYPH}<span class="ff-word">${BRAND_WORD}</span></a>`;
}

const BRAND_LINK = brandMark(BRAND_MEMBER);

const MACRO_ITEM = FLOWS_NAV.flatMap((g) => g.items).find((it) => it.key === "macro");

export function macroNav(html) {
  const text = String(html);
  if (text.includes('href="/flows/macro/"')) return text;
  const at = text.indexOf('<a href="/flows/ledger/"');
  if (at < 0) return text;
  const end = text.indexOf("</a>", at);
  if (end < 0) return text;
  return text.slice(0, end + 4) + "\n      " + railItem("")({ ...MACRO_ITEM, gate: undefined }) + text.slice(end + 4);
}

export function ownerNav(html) {
  let text = String(html);
  if (text.includes(BRAND_LINK)) text = text.replace(BRAND_LINK, () => brandMark(BRAND_OWNER));
  return text;
}

const sidebar = (active, username) => {
  const who = escapeHTML(String(username || ""));
  return `
<aside class="fx-side" id="fxSide" aria-label="Sidebar">
  <div class="fx-side-h">
    <a class="fx-mark" href="/" aria-label="anilkaya.org">&#949;</a>
    <span class="fx-side-t">Flows</span>
  </div>
  <nav class="flows-rail" aria-label="Flows">${FLOWS_NAV.filter((g) => !g.only || g.only === active).map((g) => railGroup(g, active)).join("")}${RAIL_END}
    <nav class="fx-site" aria-label="Site">
      <a href="/">Home</a><a href="/articles/">Articles</a><a href="/lab/">Lab</a><a href="/flows/" aria-current="true">Flows</a>
    </nav>
    <nav class="fx-site" aria-label="About Flows">
      <a href="/flows/atlas/">All pages</a><a href="/flows/2/">Flows 2</a><a href="/flows/about/">About</a>
    </nav>
    ${brandMark(active === "status" ? BRAND_OWNER : BRAND_MEMBER)}
    <div class="fx-who">
      <span class="fx-avatar" aria-hidden="true">${initials(username)}</span>
      <span class="fx-who-n" title="Signed in as ${who}">${who}</span>
      <form method="POST" action="/flows/logout" class="fx-out">
        <button type="submit" class="flows-signout">Sign out</button>
      </form>
    </div>
  </div>
</aside>
<div class="fx-scrim" id="fxScrim"></div>`;
};

const toolbar = (title, active, hero, lead = "") => `
<header class="topbar fx-bar${hero ? " has-hero" : ""}" id="fxBar">
  <button type="button" class="fx-iconbtn" id="fxSideBtn" aria-controls="fxSide"
          aria-expanded="false" aria-label="Sidebar">${glyph("sidebar")}</button>
  <span class="fx-bar-t" id="fxBarT" aria-hidden="true">${title}</span>${lead}
  <span class="fx-bar-sp"></span>
  <a class="fx-search" id="fxSearch" href="/flows/ticker/" aria-haspopup="dialog" aria-label="Search"
     aria-keyshortcuts="Meta+K Control+K">${glyph("search")}<span class="fx-search-l">Search</span><kbd>&#8984;K</kbd></a>${dockTab(active)}
  <button type="button" class="ui-fresh" id="fxFresh" data-state="pending"
          aria-haspopup="dialog" aria-label="Freshness">${glyph("pending")}<span class="fx-fresh-l">Session</span></button>
</header>`;

const tabbar = (active) => `
<nav class="fx-tabs" id="fxTabs" aria-label="Sections">${TABS.map((t) => `
  <a href="${t.href}"${t.search ? " data-fx-search" : ""}${t.keys.includes(active) ? ' aria-current="true"' : ""}>${glyph(t.glyph)}<span>${t.label}</span></a>`).join("")}
  ${active === "ask"
    ? `<a href="/flows/ask/" aria-current="true">${glyph("neuron")}<span>Ask</span></a>`
    : `<button type="button" id="fxTabAsk" class="fx-tab-ask" aria-controls="askDockPanel" aria-expanded="false">${glyph("neuron")}<span>Ask</span></button>`}
</nav>`;

const dockTab = (active) => (active === "ask" ? "" : `
  <button type="button" class="ak-dock-tab" id="askDockTab"
          aria-expanded="false" aria-controls="askDockPanel"
          aria-keyshortcuts="?" title="Ask about what has been published — press ? to open">${glyph("neuron")}<span class="ak-dock-tab-l">Ask</span><span class="ak-dock-tab-k" aria-hidden="true">?</span></button>`);

const dock = (active) => (active === "ask" ? "" : `
<aside class="ak-dock" id="askDock" data-src="${v("/assets/js/flows-ask.js")}" data-css="${v("/assets/css/flows-ask.css")} ${v("/assets/css/flows-nn.css")}">
  <div class="ak-dock-scrim" hidden></div>
  <div class="ak-dock-panel" id="askDockPanel" role="complementary"
       aria-label="Ask about the published readings" hidden tabindex="-1">
    <div class="ak-dock-head nn-host" id="askDockHead" data-nn="off">
      <i class="nn-edge is-line" aria-hidden="true"><i></i><i></i><i></i><i></i></i>
      <p class="ak-dock-title">${glyph("neuron")}Ask</p>
      <button type="button" class="ak-dock-close" aria-label="Close the assistant">${glyph("x")}</button>
    </div>
    <p class="visually-hidden" id="askStatus" role="status"></p>
    <div id="askApp" data-mode="dock"></div>
  </div>
</aside>
<i class="nn-host nn-veil" id="nnScreen" data-nn="off" aria-hidden="true"><i class="nn-edge"><i></i><i></i><i></i><i></i></i></i>
<script src="${v("/assets/js/flows-dock.js")}" defer></script>`);

export function modelName(id) {
  if (typeof id !== "string" || !id) return "a language model";
  if (!id.startsWith("@cf/")) return id;
  const words = id.split("/").pop().split("-")
    .filter((w) => !/^(fp8|fp16|int8|int4|awq|fast|instruct|it|chat|hf|\d{4})$/i.test(w));
  return words.map((w) => MODEL_BRANDS[w.toLowerCase()] || (/^\d/.test(w) || /^(gpt|oss)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

const MODEL_BRANDS = Object.freeze({ deepseek: "DeepSeek", glm: "GLM", qwen: "Qwen", llama: "Llama", gemma: "Gemma", mistral: "Mistral", kimi: "Kimi" });

export function neuronProvenance(summary) {
  if (summary.llm) {
    return "Wording by " + escapeHTML(modelName(summary.model)) + "; figures measured by the pipeline.";
  }
  const guard = typeof summary.guard === "string" ? summary.guard : "";

  if (guard === "invented") return "Deterministic reading. A model\u2019s wording named an unsupported figure and was refused.";
  if (guard === "forecast") return "Deterministic reading. A model\u2019s wording claimed what happens next and was refused.";
  if (guard === "mislabeled") return "Deterministic reading. A model\u2019s wording put a price next to the name of a level it does not belong to and was refused.";
  if (guard === "unsafe") return "Deterministic reading. A model\u2019s wording carried markup or a link, or ran past its length limit, and was refused.";
  if (guard === "ideas:unparsable") return "Deterministic reading: the model\u2019s reply could not be parsed.";
  if (guard === "summary:empty") return "Deterministic reading: the model returned ideas without a summary.";
  if (guard.startsWith("unreachable:reparse:")) {
    const why = guard.slice("unreachable:reparse:".length);
    return "Deterministic reading: the model\u2019s reply carried no usable summary, and asking it again " +
      (why === "allowance" ? "found the day\u2019s free model allowance spent, resetting " + RESET_SAID
        : why === "budget" ? "found the day\u2019s model budget for this site spent, resetting " + RESET_SAID
        : why === "capacity" ? "found no capacity"
          : why === "plan" ? "found the configured model not available on this plan"
            : "failed") + ".";
  }
  if (guard.startsWith("unreachable:")) {
    const why = guard.slice("unreachable:".length);
    const said = why === "allowance" || why === "3036"
      ? "the day\u2019s free model allowance is spent, resetting " + RESET_SAID
      : why === "budget" ? "the day\u2019s model budget for this site is spent, resetting " + RESET_SAID
      : why === "capacity" || why === "3040" ? "the model had no capacity, and nothing was spent"
        : why === "plan" || why === "5035" ? "the configured model is not available on this plan"
          : why === "empty" ? "the model answered with nothing"
            : why === "length" ? "the model spent its whole answer budget before writing any text"
              : "the model did not answer";
    return "Deterministic reading: " + said + ".";
  }
  return "Deterministic reading. No model was asked.";
}

export function nightShown(summary, now = Date.now()) {
  const n = summary && summary.night;
  return Boolean(n && n.status === "ok" && Array.isArray(n.picks) && n.picks.length && Number.isSafeInteger(n.lead) &&
    n.lead >= 0 && n.lead < n.picks.length && Number.isFinite(n.until) && now < n.until);
}

const splitLead = (text) => {
  const t = String(text || "").trim();
  const cut = /^(.+?[.!?])(\s+[A-Z(\u2212+\-\d])/.exec(t);
  return cut ? [cut[1], t.slice(cut[1].length).trim()] : [t, ""];
};

function nightList(night) {
  return NIGHT_GROUPS.map(([side, label]) => {
    const items = night.picks.filter((p) => p.side === side);
    if (!items.length) return "";
    return `<h3 class="hm-night-g">${label}</h3><ol class="hm-night">${items.map((p) => {
      const tag = changeTag(p);
      return `<li class="hm-night-i" data-side="${side}" data-why="${p.why === "climber" ? "climber" : "leader"}"><div class="hm-night-h"><a class="hm-night-t" href="/flows/ticker/?t=${encodeURIComponent(p.t)}">${escapeHTML(p.t)}</a><span class="hm-night-k">Rank ${Number(p.r)}</span>${tag ? `<span class="hm-night-c" data-tone="${tag.tone}">${tag.text}</span>` : ""}</div><p class="hm-night-x">${escapeHTML(p.text)}</p></li>`;
    }).join("")}</ol>`;
  }).join("");
}

function nightParts(summary, { headline, rest, src, at }) {
  const night = summary.night;
  const lead = night.picks[night.lead];
  const [head, more] = splitLead(lead.text);
  const said = nightSaid(night, trtClock);
  const tpl = `<template id="hmSummaryTpl" data-llm="${summary.llm ? "1" : "0"}"><h2 class="hm-verdict-line">${escapeHTML(headline)}</h2><span class="hm-verdict-rest">${escapeHTML(rest)}</span><p class="hm-verdict-src">${src}</p>${at ? `<time datetime="${escapeHTML(at)}">${escapeHTML(trtStamp(at) || "")}</time>` : ""}</template>`;
  return {
    attrs: ` data-night="on" data-night-until="${Number(night.until)}" data-night-key="${escapeHTML(String(night.session) + "|" + String(night.built))}"`,
    llm: lead.llm === true, head, more,
    chip: `<span class="hm-live is-night" title="${escapeHTML(said)}"><i aria-hidden="true"></i><span>${escapeHTML(nightChip(night))}</span></span>`,
    list: nightList(night),
    src: `<p class="hm-verdict-src hm-night-src">${escapeHTML(said)}</p>`,
    tpl,
  };
}

function neuronVerdict(summary) {
  const mode = !summary || typeof summary.text !== "string" || !summary.text.trim() ? "off" : summary.llm ? "idle" : "plain";
  const glyphTile = `<span class="hm-verdict-g nn-orb nn-mirror is-44" aria-hidden="true"><i></i><i></i><i></i>${glyph("neuron")}</span>`;
  if (!summary || typeof summary.text !== "string" || !summary.text.trim()) {
    return `
  <section class="ui-card hm-verdict nn-host is-pending" id="hmVerdict" data-page="now" data-nn="off" aria-labelledby="hmVerdictT">
    <div class="hm-verdict-h">
      ${glyphTile}
      <div class="hm-verdict-b">
        <h2 class="hm-verdict-line" id="hmVerdictT">No summary yet</h2>
        <div class="hm-verdict-meta"><span class="hm-verdict-by">Neuron</span>
          <span class="ui-state hm-mark" data-state="quiet" title="Quiet" aria-label="Quiet: the written summary for this session has not been generated yet.">${glyph("quiet")}</span></div>
      </div>
    </div>
    <button type="button" class="hm-ask" aria-controls="askDockPanel">${glyph("neuron")}<span>Ask Neuron</span></button>
  </section>`;
  }
  const text = String(summary.text).trim();
  const cut = /^(.+?[.!?])(\s+[A-Z(\u2212+\-\d])/.exec(text);
  const headline = cut ? cut[1] : text;
  const rest = cut ? text.slice(cut[1].length).trim() : "";
  const at = typeof summary.generatedAt === "string" && summary.generatedAt ? summary.generatedAt : null;
  const when = at
    ? `<time datetime="${escapeHTML(at)}">${escapeHTML(trtStamp(at) || "")}</time>`
    : "";
  const night = nightShown(summary) ? nightParts(summary, { headline, rest, src: neuronProvenance(summary), at }) : null;
  const llm = night ? night.llm : summary.llm;
  return `
  <section class="ui-card hm-verdict nn-host${llm ? " is-llm" : ""}" id="hmVerdict" data-page="now" data-nn="${night ? (llm ? "idle" : "plain") : mode}"${night ? night.attrs : ""} aria-labelledby="hmVerdictT">${llm ? '<i class="nn-edge" aria-hidden="true"><i></i><i></i><i></i><i></i></i>' : ""}
    <div class="hm-verdict-h">
      ${glyphTile}
      <div class="hm-verdict-b">
        <h2 class="hm-verdict-line" id="hmVerdictT">${escapeHTML(night ? night.head : headline)}</h2>
        <div class="hm-verdict-meta"><span class="hm-verdict-by${llm ? " nn-word" : ""}">Neuron</span>${night ? night.chip : when}</div>
      </div>
      <button class="hm-more" type="button" id="hmNeuronMore" aria-expanded="false" aria-controls="hmNeuronX"><span>More</span>${glyph("chev")}</button>
    </div>
    <div class="hm-verdict-x" id="hmNeuronX" hidden>
      ${night ? (night.more ? `<p class="hm-verdict-rest">${escapeHTML(night.more)}</p>` : "") + night.list + night.src + night.tpl
    : `${rest ? `<p class="hm-verdict-rest">${escapeHTML(rest)}</p>` : ""}
      <p class="hm-verdict-src"${summary.llm && summary.model ? ` title="${escapeHTML(summary.model)}"` : ""}>${neuronProvenance(summary)}</p>`}
    </div>
    <button type="button" class="hm-ask" aria-controls="askDockPanel">${glyph("neuron")}<span>Ask Neuron</span></button>
  </section>`;
}

const pageHead = (title, active) => `
  <header class="flows-head${active === "ticker" ? " flows-head--quiet" : ""}"${active === "ticker" ? "" : " data-fx-hero"}>
    <h1 id="fxTitle">${title}</h1>${["long", "short", "watch"].includes(active) ? '\n    <p class="bd-meta" id="bdMeta"></p>' : ""}
  </header>`;

const UI_SCRIPT = `<script src="${v("/assets/js/flows-ui.js")}" defer></script>`;
const CHART_SCRIPT = `<script src="${v("/assets/js/flows-chart.js")}" defer></script>`;
const UI_CHART_SCRIPTS = `${UI_SCRIPT}\n${CHART_SCRIPT}`;

const shell = (title, active, username, body, { chrome = true, bar = "" } = {}) => {
  const lead = chrome ? pageHead(title, active) : "";
  return `
<body class="flows-body has-rail" data-flows-page="${active}" data-fx-fresh="pending">
${SPRITE}
${LENS}
<a class="flows-skip" href="#flowsMain">Skip to content</a>
${sidebar(active, username)}
${toolbar(title, active, /data-fx-hero/.test(lead + body), bar)}
<main class="flows-main" id="flowsMain" tabindex="-1">
${lead}
${body}
</main>
${tabbar(active)}
${dock(active)}`;
};

export function loginPage({ error = "", name = "" } = {}) {

  const message = error
    ? `<p class="flows-alert" role="alert">${escapeHTML(error)}</p>`
    : "";
  const kept = name ? ` value="${escapeHTML(String(name).slice(0, 64))}"` : "";
  const focus = name ? " autofocus" : "";
  return `${head("Flows — Sign in", "Restricted options-flow intelligence.")}
<body class="flows-body">
<a class="flows-skip" href="#authMain">Skip to content</a>
${sitePill()}
<main class="flows-auth" id="authMain" tabindex="-1">
  <div class="flows-auth__card">
    <span class="fx-mark" aria-hidden="true">&#949;</span>
    <h1>Flows</h1>
    ${message}${name ? "<style>@supports selector(:user-invalid){.flows-auth__card:has(:user-invalid,:user-valid) .flows-alert{display:none}}</style>" : ""}
    <form method="POST" action="/flows/login" class="flows-form">
      <label for="u">Username</label>
      <input id="u" name="username" type="text"${kept} autocomplete="username"
             autocapitalize="none" autocorrect="off" spellcheck="false" required>
      <label for="p">Password</label>
      <input id="p" name="password" type="password" autocomplete="current-password"${focus} required>
      <button type="submit" class="flows-submit">Sign in</button>
    </form>
    <p class="flows-auth__lede">By invitation. <a href="/flows/about/" style="display:inline-flex;align-items:center;min-height:24px">What Flows is</a></p>
  </div>
</main>
<script src="${v("/assets/js/nav.js")}" defer></script>
</body>
</html>`;
}

const DOOR = Object.freeze({ vol: 24, rho: -0.55, day: 45, move: 7 });
const doorCanvas = `<canvas class="fx-door" aria-hidden="true" data-vol="${DOOR.vol / 100}" data-rho="${DOOR.rho}" data-day="${DOOR.day}" data-move="${DOOR.move / 100}"></canvas>`;
const doorStill = `<button type="button" class="fx-still" id="fxStill" aria-pressed="false" aria-label="Pause motion" title="Pause motion" hidden><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path class="is-pause" d="M5.5 3.5v9M10.5 3.5v9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path class="is-play" d="M5.5 3.6v8.8L12 8z" fill="currentColor"/></svg></button>`;
const DOOR_FOOT = `<footer class="fx-door-f"><p>Model surface: volatility ${DOOR.vol}%, skew \u2212${Math.abs(DOOR.rho)}, a report on day ${DOOR.day}. Not market data.</p>${doorStill}</footer>`;

const doorSlide = (key, label, value, min, max, step, scale, unit) => `
      <div class="fx-door-s"><label for="fxDoor${key}">${label}</label><output id="fxDoor${key}V" for="fxDoor${key}">${String(value).replace("-", "\u2212")}${unit}</output>
        <input id="fxDoor${key}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-door="${key}" data-scale="${scale}" data-unit="${unit}"></div>`;

const doorHero = () => `
  <div class="fx-door-hero">
    ${doorCanvas}
    <header class="fx-door-h">
      <h1>Flows</h1>
      <p class="fx-doc-lede">What the options market did, what it implies, and how old each figure is.</p>
      <p class="fx-doc-actions"><a class="flows-submit" href="/flows/login/">Sign in</a></p>
    </header>
    <div class="fx-door-ctl" role="group" aria-labelledby="aModel">
      <h2 id="aModel">Options price a spread, not a point</h2>
      <p>The bright line at the back is today. Each line toward you is a later date.</p>${doorSlide("vol", "Volatility", DOOR.vol, 10, 90, 1, 100, "%")}${doorSlide("rho", "Skew", DOOR.rho, -0.85, 0.3, 0.05, 1, "")}${doorSlide("move", "Report on day " + DOOR.day, DOOR.move, 0, 20, 1, 100, "%")}
      <p class="fx-door-said" id="fxDoorSaid" role="status"></p>
      <p class="fx-door-c">A model surface, not market data.${doorStill}</p>
    </div>
  </div>`;

const doc = (title, description, body) => `${head(title, description, ["/assets/css/flows-public.css"])}
<body class="flows-body">
<a class="flows-skip" href="#docMain">Skip to content</a>
${sitePill()}
<main class="fx-doc" id="docMain" tabindex="-1">
${body}
</main>
<script src="${v("/assets/js/nav.js")}" defer></script>
</body>
</html>`;

export function aboutPage({ positioning = false, waterfall = false } = {}) {
  return doc("Flows — About", "What Flows is: options-flow research for US equities, what it promises about its figures, and what it is not.", `
${doorHero()}
  <p class="fx-doc-release" id="fxRelease">${brandMark(null)} <span><strong>Release ${RELEASE}.</strong> The middle number counts visual and feature updates; the last counts performance and data updates.</span></p>
  <section aria-labelledby="aFilm">
    <h2 id="aFilm">The walkthrough</h2>
    <figure class="fx-film">
      <video controls preload="none" playsinline poster="/assets/img/flows-walkthrough-v2.jpg" width="1920" height="1080">
        <source src="/flows/about/film.mp4" type="video/mp4">
        <track kind="captions" srclang="en" label="English" src="/assets/img/flows-walkthrough-v2.vtt" default>
      </video>
      <figcaption>A short walkthrough of real pages rendered from sample data. Figures are invented.</figcaption>
    </figure>
  </section>
  <section aria-labelledby="aWhat">
    <h2 id="aWhat">What it does</h2>
    <ul>
      <li><strong>Home.</strong> The session on one screen: the tide, the leaders on each side, what the feed flagged, what changed and who reports next.</li>${waterfall ? `
      <li><strong>Waterfall.</strong> Option prints scored the moment they print, by a stated rule: bought on the ask side, out of the money, inside sixty days, larger than the open interest, on a single stock with no earnings report before it expires. A flag is a shape in the prints, not a claim about who traded or why. When a cluster of flags reaches the strong line, the Neuron writes a short note on it; the site prints every figure in it, and the note says whether a model or the rule worded it.</li>` : ""}
      <li><strong>Boards.</strong> The names whose option flow leans bullish or bearish for the session, and the names that nearly qualified (the Watchlist).</li>
      <li><strong>Market.</strong> The session tide, breadth, sectors, index ETFs, expiries and volatility, with the market-wide feeds.</li>
      <li><strong>Moves.</strong> Every name's move today against its own typical day and against the day its options implied, with how often a move that size has happened in the last year, and each sector&#39;s median move beside the list of names.</li>
      <li><strong>Rotation.</strong> Twelve funds placed by price against each other: how far each sits from its own norm and how fast that gap is moving, from stored daily closes. A state is named only when every window agrees.</li>
      <li><strong>Flows 2.</strong> The first view of the next design: the whole session on one screen, from the same stored figures the other pages read.</li>
      <li><strong>Flow Lab.</strong> The contracts behind a name's flow: a screener ranked by the site's own ratios, strike and Greek flow, price ladders, routing, lit prints and group flow, each with its unit or a dash and the reason.</li>
      <li><strong>Ledger.</strong> The flagged option premium booked as a closed ledger: takers on one side, liquidity providers on the other, so every row and column sums to zero. It sets each sector's share against its market-cap share, with the bounds it can prove.</li>
      <li><strong>Macro.</strong> Rates, currencies, commodities, crypto and futures on one screen, with prediction-market odds beside each scheduled release and seasonality shown with its intervals. A figure the feed does not carry is a dash with its reason.</li>
      <li><strong>Events.</strong> Earnings, economic prints and FDA dates for the coming sessions, with the move each report is priced for.</li>
      <li><strong>Political.</strong> Stocks that members of Congress disclosed buying or selling, in the dollar ranges the filings give, with how late each filing arrives.</li>${positioning ? `
      <li><strong>Positioning.</strong> How a fixed set of 13F filers moved their book between sectors, what insiders did by sector, and where failures to deliver and short-sale volume sit.</li>` : ""}
      <li><strong>Ticker.</strong> One name's dossier: price against the priced move, the dealer book, volatility, flow and positioning, and a written reading of how they fit together.</li>
      <li><strong>Strategy, Premium desk and Ask.</strong> Option structures priced on the name's own smile, and questions answered from what has been published.</li>
      <li><strong>All pages.</strong> Find each Flows tool available to your account.</li>
    </ul>
  </section>
  <section aria-labelledby="aKeys">
    <h2 id="aKeys">Keyboard</h2>
    <ul>
      <li><kbd>Ctrl</kbd> <kbd>K</kbd> (<kbd>&#8984;</kbd> <kbd>K</kbd> on a Mac) opens the search for a name.</li>
      <li><kbd>?</kbd> opens Ask, and <kbd>Esc</kbd> closes whatever is open.</li>
      <li>Tabs and switches take the arrow keys, <kbd>Home</kbd> and <kbd>End</kbd>.</li>
    </ul>
  </section>
  <section aria-labelledby="aKeep">
    <h2 id="aKeep">What it promises</h2>
    <ul>
      <li>Every figure carries its source and its age. A figure that was not measured is shown as withheld, never as zero.</li>
      <li>Written readings are labelled as model wording or as a deterministic template. The model is asked to explain figures it was given; a sentence that adds a figure, a forecast or advice is refused.</li>
      <li>Priced structures are the output of a model, shown with the assumptions behind them. They are not recommendations.</li>
    </ul>
  </section>
  <section aria-labelledby="aFire">
    <h2 id="aFire">Fire &amp; Forget&#8482;</h2>
    <p>Fire &amp; Forget is the name for the part of Flows that runs without anyone choosing tickers. A nightly run reads the options market for the whole universe, a rotation gives each name a full card within a bounded number of nights, and a live pass keeps the session's prices and alerts current.</p>
    <p>It promises that the work is scheduled, bounded and checked, and that a name it could not read is shown as withheld with the reason. It does not promise that every name is fresh at every moment, that the feed is never late, or that any figure is right.</p>
  </section>
  <section aria-labelledby="aNot">
    <h2 id="aNot">What it is not</h2>
    <ul>
      <li>Not investment advice, a recommendation or an offer, and not a broker. It does not know your circumstances.</li>
      <li>Not a forecast. Options can lose their whole value, and a reading of past flow does not say what happens next.</li>
      <li>Not real time unless a page says so. Feed data can be late, revised or wrong.</li>
    </ul>
  </section>
  <section aria-labelledby="aAccess">
    <h2 id="aAccess">Access</h2>
    <p>Access is by assigned credential. To ask for one, use the contact links on the <a href="/">home page</a>.</p>
    <p class="fx-doc-actions"><a class="flows-submit" href="/flows/login/">Sign in</a></p>
  </section>`);
}

export function notFoundPage() {
  return doc("Flows — Not found", "There is no Flows page at this address.", `
  <header class="fx-doc-h">
    <span class="fx-mark" aria-hidden="true">&#949;</span>
    <h1>Not found</h1>
    <p class="fx-doc-lede">There is no Flows page at this address. It may have moved, been removed, or be open to the owner only.</p>
  </header>
  <p class="fx-doc-actions"><a href="/flows/">Flows home</a> <a href="/flows/about/">About Flows</a></p>`);
}

const homeBig = (id) => `<p class="hm-big" id="${id}N"><b class="hm-big-v ui-num" data-tone="silent">\u2014</b><span class="hm-big-c">not read yet</span></p>`;

const homeModule = (id, title, bodyId, { span = "", sub = "", seg = "", body = "", big = false, page = "", nofit = false } = {}) => `
    <section class="ui-card ui-mod hm-mod${span ? " ui-span-" + span : ""}" id="${id}"${page ? ` data-page="${page}"` : ""} aria-labelledby="${id}T">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="${id}T">${title}</h2><span class="ui-mod-sp"></span>${sub}${seg}</header>
      ${big ? homeBig(id) : ""}
      ${body || `<div class="hm-body" id="${bodyId}"${nofit ? " data-nofit" : ""}></div>`}
    </section>`;

const homeNetModule = (net) => net ? `
    <section class="ui-card ui-mod hm-mod fn-card" id="hmNet" data-page="flow" aria-labelledby="hmNetT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="hmNetT">Flow network</h2><span class="ui-mod-sp"></span></header>
      ${homeBig("hmNet")}
      <div class="fn-host is-slot" id="hmNetHost"></div>
      <i hidden data-defer="home-net" data-src="${v("/assets/js/flows-net.js")}"></i>
      <i hidden data-defer="home-netmap" data-src="${v("/assets/js/flows-net-map.js")}"></i>
    </section>` : "";

const HOME_PAGES = [["now", "Now"], ["flow", "Flow"], ["names", "Names"], ["glance", "Glance"]];

const HOME_LEAD = `
  <div class="fx-bar-lead hm-head" id="hmHead">
    <h1 id="fxTitle">Session</h1>
    <p class="hm-meta"><time id="ccMetaDate"></time><span id="hmStale"></span><span id="ccMetaScreened" hidden></span></p>
  </div>`;

const homeKpi = (key, id, label) => `
      <button type="button" class="hm-kpi" id="${id}" data-kpi="${key}" data-empty="pending" aria-haspopup="dialog" aria-controls="fxPop"><span class="hm-kpi-l"><span class="hm-kpi-k">${label}</span></span><b class="hm-kpi-v" data-tone="silent">\u2014</b></button>`;

const homeTo = (title, href, said) => (href ? `<a class="hx-to" href="${href}" title="${said}">${title}${glyph("next")}</a>` : `<button type="button" class="hx-to" title="${said}" aria-haspopup="dialog">${title}${glyph("next")}</button>`);

const homeMeta = (id, title) => `<button type="button" class="lx-meta" id="${id}M" data-bare aria-label="About ${title}" aria-haspopup="dialog" aria-controls="fxPop">${glyph("info")}</button>`;

const homePane = (id, title, { page, kind, to = "", said, code = "", near = "", act = "" }) => `
    <section class="ui-card ui-mod hx is-${kind}" id="${id}" data-page="${page}" aria-labelledby="${id}T">
      <header class="ui-mod-h"${code ? ` data-code="${code}"` : ""}><h2 class="ui-mod-t" id="${id}T">${homeTo(title, to, said)}</h2>${near}${homeMeta(id, title)}<span class="ui-mod-sp"></span>${act}</header>
      <div class="hx-b" id="${id}B"></div>
    </section>`;

const homeTide = `
    <section class="ui-card ui-mod hx" id="hmHero" data-page="now" data-tide="session" aria-labelledby="hmHeroT">
      <header class="ui-mod-h" data-code="TIDE"><h2 class="ui-mod-t" id="hmHeroT">${homeTo("Market tide", "/flows/market/#view=tide", "Open the market tide")}</h2>${homeMeta("hmHero", "Market tide")}<span class="hx-read" id="hmHeroR"></span><span class="ui-mod-sp"></span><div class="hx-seg" id="hmTideSeg"></div><span class="hx-when" id="hmTideState"></span></header>
      <div class="hx-hero-h"><b class="hx-fig" id="hmTideV" data-tone="silent">\u2014</b><div class="hx-f" id="hmTideF"></div></div>
      <div class="hx-hero-c"><div class="lx-plot hx-scrub" id="hmTide"></div><div class="lx-plot hx-scrub" id="hmTideD"></div></div>
    </section>`;

const homeBeams = (net) => net ? `
    <section class="ui-card ui-mod hx" id="hmNet" data-page="flow" aria-labelledby="hmNetT">
      <header class="ui-mod-h" data-code="NET"><h2 class="ui-mod-t" id="hmNetT">${homeTo("Flow network", "/flows/market/#view=network", "Open the flow network")}</h2><span class="ui-mod-sp"></span></header>
      <div class="fn-host" id="hmNetHost"></div>
      <i hidden data-defer="home-net" data-src="${v("/assets/js/flows-net.js")}"></i>
      <i hidden data-defer="home-netbeam" data-src="${v("/assets/js/flows-lux-net.js")}"></i>
    </section>` : "";

const HOME_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const daysInWords = (text, year) => String(text).replace(/\b(20\d\d)-(\d\d)-(\d\d)\b/g, (iso, y, m, d) => (HOME_MONTHS[m - 1] ? HOME_MONTHS[m - 1] + " " + Number(d) + (y === year ? "" : ", " + y) : iso));
const homeWord = (now) => { const p = phaseAt(now); return p && (p.phase === "rth" || lastCompletedSession(now) === p.day) ? "Today" : "Last session"; };

function neuronBento(summary, year) {
  const has = Boolean(summary && typeof summary.text === "string" && summary.text.trim());
  const orb = `<span class="hm-verdict-g nn-orb nn-mirror is-44" aria-hidden="true"><i></i><i></i><i></i>${glyph("neuron")}</span>`;
  if (!has) {
    return `
    <section class="ui-card hm-verdict nn-host is-pending" id="hmVerdict" data-page="now" data-nn="off" aria-labelledby="hmVerdictT">
      <div class="hm-verdict-h">
        ${orb}
        <div class="hm-verdict-b">
          <div class="hm-verdict-text"><h2 class="hm-verdict-line" id="hmVerdictT">No summary yet</h2></div>
          <div class="hm-verdict-meta"><span class="hm-verdict-by">Neuron</span>
            <span class="ui-state hm-mark" data-state="quiet" title="Quiet" aria-label="Quiet: the written summary for this session has not been generated yet.">${glyph("quiet")}</span></div>
        </div>
      </div>
    </section>`;
  }
  const text = daysInWords(String(summary.text).trim(), year);
  const cut = /^(.+?[.!?])(\s+[A-Z(\u2212+\-\d])/.exec(text);
  const headline = cut ? cut[1] : text;
  const rest = cut ? text.slice(cut[1].length).trim() : "";
  const at = typeof summary.generatedAt === "string" && summary.generatedAt ? summary.generatedAt : null;
  const when = at ? `<time datetime="${escapeHTML(at)}">${escapeHTML(daysInWords(trtStamp(at) || "", year))}</time>` : "";
  const night = nightShown(summary) ? nightParts(summary, { headline, rest, src: neuronProvenance(summary), at }) : null;
  const llm = night ? night.llm : summary.llm;
  const said = night ? night.more : rest;
  const lead = said && (night ? night.head : headline).length <= 64;
  return `
    <section class="ui-card hm-verdict nn-host${llm ? " is-llm" : ""}" id="hmVerdict" data-page="now" data-nn="${llm ? "idle" : "plain"}"${night ? night.attrs : ""}${lead ? " data-lead" : ""} aria-labelledby="hmVerdictT">${llm ? '<i class="nn-edge" aria-hidden="true"><i></i><i></i><i></i><i></i></i>' : ""}
      <div class="hm-verdict-h">
        ${orb}
        <div class="hm-verdict-b">
          <div class="hm-verdict-text"><h2 class="hm-verdict-line" id="hmVerdictT">${escapeHTML(night ? night.head : headline)}</h2>${said ? ` <span class="hm-verdict-rest">${escapeHTML(said)}</span>` : ""}</div>
          <div class="hm-verdict-meta"><span class="hm-verdict-by${llm ? " nn-word" : ""}">Neuron</span>${night ? night.chip : when}</div>
        </div>
        <button class="hm-more" type="button" id="hmNeuronMore" aria-expanded="false" aria-controls="hmNeuronX" aria-haspopup="dialog" aria-label="More from the Neuron">${glyph("next")}</button>
      </div>
      <div class="hm-verdict-x" id="hmNeuronX" hidden>
        ${night ? night.list + night.src + night.tpl : `<p class="hm-verdict-src"${summary.llm && summary.model ? ` title="${escapeHTML(summary.model)}"` : ""}>${neuronProvenance(summary)}</p>`}
      </div>
    </section>`;
}

function homeBento({ username, summary, net, now }) {
  const word = homeWord(now);
  return `${head("Flows \u2014 Home", "The market in one screen: the tide, the regime, both leaders, what changed and what reports next, every module at once.", ["/assets/css/flows-nn.css"], "home")}
${shell(word, "overview", username, `
  <div class="hm" id="hm" data-bento>
  <p class="visually-hidden" id="flowsStatus" role="status">Loading the latest session\u2026</p>
  <p class="visually-hidden" id="flowsStale" role="status" hidden></p>
  <nav class="hx-strip" id="hmStrip" aria-label="Markets"></nav>
  <div class="hm-pager" id="hmPager" role="group" aria-label="Home pages" hidden>${HOME_PAGES.map(([k, t], i) => `<button type="button" data-page="${k}"${i === 0 ? ' aria-current="true"' : ""}>${t}</button>`).join("")}</div>
  <div class="hm-stage" id="hmStage" data-page="now" data-bento${net ? " data-net" : ""}>${homeTide}
    <div class="hm-kpis" id="hmKpis" data-page="now" role="group" aria-label="Session readings">${homeKpi("bias", "hmKpiBias", "Flow bias")}${homeKpi("breadth", "hmKpiBreadth", "Breadth")}${homeKpi("pc", "hmKpiPc", "Put/Call")}
    </div>
${neuronBento(summary, etDayOf(now).slice(0, 4))}
    <i hidden data-defer="nn-orb" data-src="${v("/assets/js/flows-nn-orb.js")}"></i>${homePane("hmNews", "Headlines", { page: "now", kind: "l", said: "Open every headline" })}${homeBeams(net)}${homePane("hmBull", "Bullish", { page: "names", kind: "t", code: "BULL", to: "/flows/long/", said: "Open the bullish board" })}${homePane("hmBear", "Bearish", { page: "names", kind: "t", code: "BEAR", to: "/flows/short/", said: "Open the bearish board" })}${homePane("hmLeaders", "Leaders", { page: "names", kind: "t", said: "Open every leader" })}${homePane("hmLean", "Sectors", { page: "flow", kind: "p", code: "SECT", to: "/flows/market/#view=sectors", said: "Open the sector tides", act: '<div class="hx-seg" id="hmLeanS"></div>' })}${homePane("hmMetals", "Metals", { page: "glance", kind: "l", code: "ROT", to: "/flows/rotation/", said: "Open the rotation of the metal funds" })}${homePane("hmVol", "Volatility", { page: "glance", kind: "p", code: "VOL", to: "/flows/market/#view=voldesk", said: "Open the volatility desk" })}${homePane("hmChg", "What changed", { page: "glance", kind: "p", said: "Open every name that changed side" })}${homePane("hmEvents", "Reporting", { page: "glance", kind: "t", code: "EARN", to: "/flows/events/", said: "Open the calendar of reports" })}${homePane("hmWatch", "Nearly in", { page: "glance", kind: "l", code: "WATCH", to: "/flows/watch/", said: "Open the watch board" })}
  </div>
  </div>
`, { chrome: false, bar: HOME_LEAD.replace(">Session<", `>${word}<`) })}
${UI_SCRIPT}
<script src="${v("/assets/js/flows-fresh.js")}" defer></script>
<script src="${v("/assets/js/flows-rt.js")}" defer></script>
<script src="${v("/assets/js/flows-overview.js")}" defer></script>
</body>
</html>`;
}

export function overviewPage({ username = "", summary = null, net = false, design = false, now = Date.now() } = {}) {
  if (design === true) return homeBento({ username, summary, net, now });
  return `${head("Flows \u2014 Home", "The market in one screen: the tide, the regime, both leaders, what changed and what reports next, every module at once.", net ? ["/assets/css/flows-home.css", "/assets/css/flows-nn.css", "/assets/css/flows-net.css", "/assets/css/flows-net-map.css"] : ["/assets/css/flows-home.css", "/assets/css/flows-nn.css"], "overview")}
${shell("Session", "overview", username, `
  <div class="hm" id="hm">
  <header class="flows-head hm-head" data-fx-hero>
    <h1 id="fxTitle">Session</h1>
    <p class="hm-meta"><time id="ccMetaDate"></time><span id="hmStale"></span><span id="ccMetaScreened" hidden></span></p>
  </header>
  <p class="visually-hidden" id="flowsStatus" role="status">Loading the latest session\u2026</p>
  <p class="visually-hidden" id="flowsStale" role="status" hidden></p>
  <div class="hm-pager" id="hmPager" role="group" aria-label="Home pages" hidden>${HOME_PAGES.map(([k, t], i) => `<button type="button" data-page="${k}"${i === 0 ? ' aria-current="true"' : ""}>${t}</button>`).join("")}</div>
  <div class="hm-stage" id="hmStage" data-page="now"${net ? " data-net" : ""}>
    <section class="ui-card hm-hero" id="hmHero" data-page="now" aria-labelledby="hmHeroT"><div class="hm-hero-in">
      <div class="hm-hero-id">
        <div class="hm-hero-k"><h2 class="hm-hero-t" id="hmHeroT">Market tide</h2><span id="hmTideState"></span></div>
        <div class="hm-hero-v" id="hmTideV" data-tone="silent">\u2014</div>
        <div class="hm-hero-sub"><div class="hm-hero-cap" id="hmTideCap"></div><p class="hm-cw" id="hmTideCw" hidden></p></div>
        <div class="hm-hero-legs" id="hmTideLegs"></div>
      </div>
      <div class="hm-hero-chart" id="hmTide"></div>
      <div class="hm-hero-chips" id="ccVerdict" role="group" aria-label="Session readings"></div>
    </div></section>
${neuronVerdict(summary)}
    <i hidden data-defer="nn-orb" data-src="${v("/assets/js/flows-nn-orb.js")}"></i>
${homeNetModule(net)}
${homeModule("hmAlerts", "Alerts", "ccAlerts", { page: "flow", big: true, sub: `<a class="hm-count" href="/flows/now/" id="ccAlertsSub"></a>` })}
${homeModule("hmLean", "Sectors", "ccLean", { page: net ? "glance" : "flow", big: true, nofit: true, sub: `<span class="hm-count" id="ccLeanSub"></span>`, seg: `<div class="hm-seg" id="ccLeanSeg"></div>` })}
${homeModule("hmBull", "Bullish", "ccBull", { page: "names", big: true, sub: `<a class="hm-count cc-bull" href="/flows/long/" id="ccBullSub" hidden></a>` })}
${homeModule("hmBear", "Bearish", "ccBear", { page: "names", big: true, sub: `<a class="hm-count cc-bear" href="/flows/short/" id="ccBearSub" hidden></a>` })}
${homeModule("hmWatch", "Nearly in", "ccWatch", { page: "glance", big: true, sub: `<a class="hm-count" href="/flows/watch/" id="ccWatchSub"></a>` })}
${homeModule("hmLeaders", "Leaders", "ccLeaders", { page: "glance", big: true, sub: `<span class="hm-when" id="ccLeadersWhen"></span>`, seg: `<div class="hm-seg" id="ccLeadSeg"></div>` })}
${homeModule("hmMetals", "Metals", "ccMetals", { page: "glance", sub: `<span class="hm-when" id="ccMetalsWhen"></span>` })}
${homeModule("hmChg", "What changed", "ccChg", { page: "glance", sub: `<span class="hm-count" id="ccChgSub"></span>`,
    body: `<div class="hm-body" id="ccChg"><div id="ccChgStats"></div><div class="hm-spine" id="spinePlot" data-more></div><div id="ccChgNote" data-more></div><div id="ccChgList" data-more></div></div>` })}
${homeModule("hmVol", "Volatility", "ccVol", { page: "glance", sub: `<a class="hm-count" href="/flows/market/#mkVolCard">Curve on Market</a>` })}
${homeModule("hmEvents", "Reporting", "ccEvents", { page: "glance", big: true, sub: `<a class="hm-count" href="/flows/events/" id="ccEventsSub"></a>` })}
${homeModule("hmNews", "Headlines", "ccNews", { page: "glance", sub: `<span class="hm-count" id="ccNewsSub"></span>` })}
  </div>
  </div>

  <i hidden data-defer="home-below" data-src="${v("/assets/js/flows-overview-below.js")}"></i>
`, { chrome: false })}
${UI_CHART_SCRIPTS}
<script src="${v("/assets/js/flows-fresh.js")}" defer></script>
<script src="${v("/assets/js/flows-rt.js")}" defer></script>
<script src="${v("/assets/js/flows-overview.js")}" defer></script>
</body>
</html>`;
}

const SECTOR_GLYPHS = {
  tech: '<rect x="7" y="7" width="10" height="10" rx="2.2"/><path d="M10 3.5v3M14 3.5v3M10 17.5v3M14 17.5v3M3.5 10h3M3.5 14h3M17.5 10h3M17.5 14h3"/>',
  health: '<path d="M9.6 4h4.8v5.6H20v4.8h-5.6V20H9.6v-5.6H4V9.6h5.6z"/>',
  fin: '<path d="M4 20h16M5.5 17h13M7 10.5V17M10.3 10.5V17M13.7 10.5V17M17 10.5V17M3.8 9.5 12 4.5l8.2 5z"/>',
  disc: '<path d="M5.6 8.5h12.8l-1.1 11.5H6.7z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  staples: '<path d="M4 9.5h16l-1.9 10H5.9z"/><path d="M8.5 9.5 11 4.5M15.5 9.5 13 4.5"/>',
  ind: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M6 18l2.1-2.1M15.9 8.1 18 6"/>',
  energy: '<path d="M12 3.5c1 3.4 5 5.2 5 9.8a5 5 0 0 1-10 0c0-2.5 1.3-3.9 2.5-5.2.3 1.5 1 2.5 2.1 3C11.4 8.6 11 6.2 12 3.5z"/>',
  mat: '<path d="M12 3.8 19.2 7.7v8.6L12 20.2l-7.2-3.9V7.7z"/><path d="M4.8 7.7 12 11.6l7.2-3.9M12 11.6v8.6"/>',
  re: '<path d="M4 10.4 12 4l8 6.4V19a1.2 1.2 0 0 1-1.2 1.2H14.5v-5.4h-5v5.4H5.2A1.2 1.2 0 0 1 4 19z"/>',
  util: '<path d="M9 3.5v4.5M15 3.5v4.5M6.5 8h11v3a5.5 5.5 0 0 1-11 0z"/><path d="M12 16.5v4"/>',
  comm: '<circle cx="12" cy="12" r="1.8"/><path d="M8.6 8.6a4.8 4.8 0 0 0 0 6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M5.7 5.7a8.9 8.9 0 0 0 0 12.6M18.3 5.7a8.9 8.9 0 0 1 0 12.6"/>',
  none: '<circle cx="12" cy="12" r="3"/>',
};

const SECTOR_SPRITE = `<svg class="ui-sprite" aria-hidden="true" focusable="false" width="0" height="0">${
  Object.entries(SECTOR_GLYPHS).map(([k, d]) => `<symbol id="g-sec-${k}" viewBox="0 0 24 24">${d}</symbol>`).join("")}</svg>`;

const BOARD_SIDES = [
  { key: "long", href: "/flows/long/", label: "Bullish", glyph: "long" },
  { key: "short", href: "/flows/short/", label: "Bearish", glyph: "short" },
  { key: "watch", href: "/flows/watch/", label: "Watch", glyph: "star" },
];

const boardBody = (key, { status, body, label }) => `
  <nav class="bd-sides" aria-label="Boards">${BOARD_SIDES.map((b) =>
    `<a href="${b.href}"${b.key === key ? ' aria-current="page"' : ""}>${glyph(b.glyph)}<span>${b.label}</span></a>`).join("")}</nav>
  <div class="bd-hero" id="bdHero"><div class="ui-chips-w bd-hero-sk" aria-hidden="true"><div class="ui-chips"><span class="ui-gchip"><span class="ui-gchip-g"></span><span class="ui-chip-v">\u00a0</span><span class="ui-chip-l">\u00a0</span></span></div></div></div>
  <section class="ui-card ui-mod bd-mod" id="bdMod" aria-labelledby="bdModT">
    ${SECTOR_SPRITE}
    <p class="visually-hidden" id="${status}" role="status">Loading the latest session\u2026</p>
    <header class="ui-mod-h"><h2 class="ui-mod-t" id="bdModT">${key === "watch" ? "Near the edge" : "Names"}</h2><span class="ui-mod-sp"></span></header>
    <div class="bd-tools" id="bdTools"></div>
    <div class="bd-table" id="bdTable" data-board="${key === "watch" ? "watch" : "side"}" role="table" aria-label="${label}" aria-describedby="${status}">
      <div class="bd-head" role="rowgroup"><div class="bd-row bd-hrow" role="row" id="bdHead"></div></div>
      <div class="bd-body" role="rowgroup" id="${body}" aria-busy="true"></div>
    </div>
    ${key === "watch" ? "" : '<div class="bd-map" id="bdMap" hidden></div>'}
    <div class="bd-empty" id="bdEmpty" hidden></div>
  </section>
`;

export function sidePage({ username = "", side = "long" } = {}) {
  const bear = side === "short";
  const title = bear ? "Bearish candidates" : "Bullish candidates";
  const lede = bear
    ? "Names leaning bearish this session, ranked by score."
    : "Names leaning bullish this session, ranked by score.";
  return `${head("Flows \u2014 " + title, lede, ["/assets/css/flows-boards.css"], bear ? "short" : "long")}
${shell(bear ? "Bearish" : "Bullish", bear ? "short" : "long", username,
    boardBody(bear ? "short" : "long", { status: "flowsStatus", body: "flowsBody", label: "Ranked candidates" }))}
${UI_CHART_SCRIPTS}
<script src="${v("/assets/js/flows-rt.js")}" defer></script>
<script src="${v("/assets/js/flows-export.js")}" defer></script>
<script src="${v("/assets/js/flows-board.js")}" defer></script>
</body>
</html>`;
}

export function deskPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Premium desk",
    description: "Option sales across your names, priced by the engine and ranked on a frontier.",
    active: "desk", username, chart: true, chrome: false,
    styles: ["/assets/css/flows-tools.css", "/assets/css/flows-desk.css"],
    scripts: ["/assets/js/flows-quant.bundle.js", "/assets/js/flows-export.js", "/assets/js/flows-desk.js"],
    body: `
  <div class="tl dk" id="dkMain">
    <div class="dk-top">
      <header class="flows-head dk-head1"><h1 id="fxTitle">Premium desk</h1></header>
      <div class="dk-tabs" role="tablist" aria-label="Desk views" id="dkTabs">
        <button type="button" role="tab" id="dkT-frontier" aria-controls="dkP-frontier" aria-selected="true" data-tab="frontier">Frontier</button>
        <button type="button" role="tab" id="dkT-lines" aria-controls="dkP-lines" aria-selected="false" tabindex="-1" data-tab="lines">Lines</button>
        <button type="button" role="tab" id="dkT-smile" aria-controls="dkP-smile" aria-selected="false" tabindex="-1" data-tab="smile" hidden>Smile</button>
        <button type="button" role="tab" id="dkT-plan" aria-controls="dkP-plan" aria-selected="false" tabindex="-1" data-tab="plan" hidden>Plan</button>
      </div>
    </div>
    <section class="ui-card dk-bar" aria-label="Desk controls">
      <div class="dk-row1">
        <form class="tl-find dk-find" id="deskEntry" role="search" autocomplete="off">
          <label class="visually-hidden" for="deskInput">Add symbols</label>
          ${glyph("search")}
          <input id="deskInput" name="tickers" type="text" inputmode="latin" autocapitalize="characters" autocorrect="off"
                 spellcheck="false" placeholder="Add symbols" enterkeyhint="go">
          <button type="submit" class="desk-add">Add</button>
        </form>
        <div class="tl-stripw dk-chipw"><div class="dk-chips" id="deskList" role="group" aria-label="Watchlist"></div></div>
        <div class="dk-acts">
          <label class="dk-all" title="Show every symbol in the list"><input type="checkbox" id="deskAll"><span>All symbols</span></label>
          <button type="button" class="dk-pill" id="deskRefresh">Refresh</button>
          <button type="button" class="dk-pill" id="deskClear">Remove all</button>
          <button type="button" class="dk-pill dk-filter-btn" id="dkFilterBtn" aria-haspopup="dialog">Filters</button>
        </div>
      </div>
      <div class="dk-row2" id="dkFilters"></div>
      <p class="dk-note visually-hidden" id="deskStatus" role="status">Add a symbol to begin.</p>
    </section>
    <div class="dk-stage dk-grid" id="dkGrid" data-view="frontier">
      <div class="dk-panel" role="tabpanel" id="dkP-frontier" aria-labelledby="dkT-frontier" data-panel="frontier"></div>
      <div class="dk-panel" role="tabpanel" id="dkP-lines" aria-labelledby="dkT-lines" data-panel="lines" inert></div>
      <div class="dk-panel" role="tabpanel" id="dkP-smile" aria-labelledby="dkT-smile" data-panel="smile" inert></div>
      <div class="dk-panel" role="tabpanel" id="dkP-plan" aria-labelledby="dkT-plan" data-panel="plan" inert></div>
    </div>
    <dialog class="dk-sc-dialog" id="dkFilterDlg" aria-labelledby="dkFilterT"><div class="dk-sc-body"><h2 id="dkFilterT">Filters</h2><div class="dk-filter-slot" id="dkFilterSlot"></div><div class="dk-sc-act"><span></span><button type="button" class="dk-pill dk-pill-main" id="dkFilterDone">Done</button></div></div></dialog>
    <p class="visually-hidden" id="deskFoot" role="note"></p>
  </div>
  <div id="dkCopy" hidden>
      <p data-k="bp">Cash. Puts are sized cash-secured, the whole strike reserved, so this under-counts what a margin account could write. Covered calls are sized as a buy-write: 100 shares bought at the spot price for every contract, so shares you already hold are not counted. Write 25000, 25,000 or 25k; a comma marks thousands only and cents stop at two decimals. Held in this page&#39;s address so a reload keeps it, which means a link you share carries it too.</p>
      <p data-k="bp-bad">That is not a balance this desk can read. Write 25000, 25,000 or 25k; a comma marks thousands only, so 25,5k is refused rather than guessed, and cents stop at two decimals, so 1.005 is refused rather than rounded.</p>
      <p data-k="cc-size">Sized as a buy-write: 100 shares bought at the spot price for every contract, so shares you already hold are not counted.</p>
      <p data-k="frontier">Every line on the list that has an engine reading, as a point: return on cash up, risk across. Return on cash is the time value the bid pays over the collateral, for the life of the contract, not annualised. Each expiry has its own frontier, which joins the lines of that expiry no other line of it beats on both, so a point below it pays less for the same risk. A longer expiry pays more because it ties the cash up for longer. It follows the tenor window above.</p>
      <p data-k="unplotted">Not plotted, for want of an engine reading: {n}.</p>
      <p data-k="frontier-x">The return axis is linear from zero: twice as high is twice the return. In-the-money value is not counted, because it is handed back on assignment; a bid under the in-the-money value plots below zero. Net delta is the position&#39;s exposure to the stock, from the short option&#39;s forward delta on its own implied volatility: the put&#39;s delta, and for a covered call one minus the call&#39;s delta, because the shares add one. Win % (implied) is the risk-neutral chance the position ends in profit, on the card&#39;s smile shape levelled to the same volatility; it is not a forecast. A point pinned to the top edge pays more than the axis shows.</p>
      <p data-k="engine">Each line is priced by the same engine as the strategy lab, on the nightly card&#39;s smile shape re-levelled to this contract&#39;s own implied volatility, inverted from its mid (for an in-the-money strike, from the out-of-the-money quote at the same strike), or on a flat slice at that volatility where the card lists no smile near the expiry. The rate and dividend yield are the card&#39;s, the constant 4% where it measured no rate. The real-world figures use the GARCH law the name&#39;s card publishes, and are an em dash where no card carries one, or where an earnings report falls inside the expiry and the card holds no report move to weigh it.</p>
      <p data-k="premium">Premium is what the bid pays today; the mid is not a price anyone must trade at. Where a strike is in the money, part of the premium is intrinsic value that assignment returns rather than keeps, and the annualised figure counts only the time value.</p>
      <p data-k="annualized">Time value over the collateral, scaled by 365 over the days to expiry: a convention for comparing tenors, not a return anyone earns. A premium grows with the square root of time, not in proportion to it, so annualising a line of one to three days mostly ranks shortness. The per-week figure in a line&#39;s disclosure is the same yield scaled to seven days. Every line assumes the option is held to expiry: an in-the-money call whose time value is below a dividend paid before expiry, or a deep in-the-money put whose time value is below the interest on its strike, is likely to be assigned early, and its annualised figure then overstates what is earned.</p>
      <p data-k="cushion">Distance from spot to breakeven in units of the move a volatility prices over the line&#39;s remaining life. Not a probability. A line&#39;s disclosure states the volatility its cushion is measured in, inverted from the mid at the forward the chain&#39;s own put-call parity places for that expiry (else the card&#39;s implied carry, else the interest rate alone), and the one delta, win % and EV use, inverted from the mid at the card&#39;s forward with its dividend yield. The two forwards agree where the card sees what the chain sees; a name with a dividend the card lacks, or one that is costly to borrow, can differ by well over a hair, and the line&#39;s Forward fact says which forward the cushion used.</p>
      <p data-k="t-ann">Time-value yield, annualised: the bid less any intrinsic value, over the collateral, scaled by 365 over the days to expiry.</p>
      <p data-k="t-ann-sc">Time value ÷ collateral, annualised on 365 days. A ratio, not a cash yield.</p>
      <p data-k="t-pq">Chance the position ends in profit under the risk-neutral density of the card&#39;s smile shape levelled to this contract&#39;s implied volatility, or flat at it where the card lists no smile near the expiry. Not a forecast.</p>
      <p data-k="t-pp">Chance the position ends in profit under the real-world law this name&#39;s card publishes.</p>
      <p data-k="t-ev">Expected profit per contract sold into the bid, under the real-world law: the card&#39;s published volatility model with the forward as drift. Not a forecast.</p>
      <p data-k="ev-rank">Lines follow the Rank by menu, not always EV; the top may be negative.</p>
      <p data-k="why-q">The engine bundle did not load.</p>
      <p data-k="why-fit">No implied volatility inverts from this contract&#39;s mid.</p>
      <p data-k="why-eng">The engine could not price this line.</p>
      <p data-k="int-below">The bid is below the option&#39;s intrinsic value, so none of the premium is time value: a seller who hits it hands the difference to a buyer who exercises.</p>
      <p data-k="law-none">this name&#39;s card publishes no real-world law</p>
      <p data-k="law-card">no card is published for {sym}, so there is no real-world law</p>
      <p data-k="nrf">No real-world figure: {why}</p>
      <p data-k="carry">Priced at r {r} ({how}), dividend yield {q} (the card&#39;s implied yield, zero where it holds none).</p>
      <p data-k="carry-div">The shares are credited {d} a share of dividends to expiry.</p>
      <p data-k="rm-constant">the constant fallback, not measured</p>
      <p data-k="rm-fallback">the constant fallback, not measured</p>
      <p data-k="rm-parity">measured from put-call parity on {x}</p>
      <p data-k="rm-treasury">the 3-month Treasury yield</p>
      <p data-k="rm-given">a rate supplied by the caller</p>
      <p data-k="fit-shape">The card&#39;s smile shape for the {from} expiry, re-levelled to this contract&#39;s volatility.</p>
      <p data-k="fit-flat">Flat at this contract&#39;s volatility: the card lists no smile near this expiry.</p>
      <p data-k="fit-via">Its volatility is read from the out-of-the-money {side} at this strike, as the lab does.</p>
      <p data-k="c-liq.not-tight">The spread is over 5% of the mid or open interest is under 500, so liquidity grades 2.</p>
      <p data-k="c-liq.spread">The spread is wider than the engine allows for this price (10% of the mid from $1, 15% from 30 cents, 5 cents below), so liquidity does not grade.</p>
      <p data-k="c-liq.oi">Open interest on the short leg is under 250, so liquidity does not grade.</p>
      <p data-k="c-liq.one-sided">The short leg has no two-sided quote, so liquidity does not grade.</p>
      <p data-k="c-liq.slippage">Selling into the bid gives up more than a fifth of the most this position can make.</p>
      <p data-k="c-edge.small">The real-world expected value is under twice the cost of trading, so the edge is small against friction.</p>
      <p data-k="c-edge.none">No edge can be computed without a real-world figure.</p>
      <p data-k="c-edge.sign-flips">The edge changes sign between the real-world laws tried.</p>
      <p data-k="c-model.none">This name&#39;s card publishes no real-world law.</p>
      <p data-k="c-card.stale">The card is older than the session it should describe, which caps the grade.</p>
      <p data-k="c-risk.undefined">A short option&#39;s loss is not fenced by a spread, so the engine caps its grade at 2.</p>
      <p data-k="c-event.smooth-slice">An earnings report falls inside this expiry and the smile is a smooth curve, not a mixture that separates the report&#39;s jump.</p>
      <p data-k="c-event.few-moves">Only three to five past report moves are on record to weigh the event.</p>
      <p data-k="c-event.q-equals-p">Fewer than three past report moves are on record, so the real-world view of the event cannot be told from the implied one.</p>
      <p data-k="int-in">Includes {i} of intrinsic value, which assignment returns rather than keeps; the time value is {t}.</p>
      <p data-k="basis-rebased">{sym} priced against {spot}, the underlying the quotes imply; last regular print {print}{note}.</p>
      <p data-k="basis-mismatch">{sym}: these quotes do not agree with the price ({print}), so nothing is ranked.</p>
      <p data-k="sm-aria">Implied volatility surface for {t}: {e} expiries by {r} moneyness bands. At-the-money implied volatility by expiry — {l}. Shade is each contract&#39;s implied volatility against its own expiry&#39;s at-the-money quote. Every volatility here is the feed&#39;s last-transaction figure.</p>
      <p data-k="sm-rows">Rows are log-moneyness, ln(strike ÷ spot), in bands {w}% wide; columns are expiries, nearest first.</p>
      <p data-k="sm-atm">At the money, on the feed&#39;s last-transaction volatility: {l}.</p>
      <p data-k="sm-units">Volatility units resolved once for the whole chain: {b}.</p>
      <p data-k="fr-aria">Return on cash, time value over collateral, not annualised, against {x} for {n} lines</p>
      <p data-k="fr-key">Frontier. Use the arrow keys to step through the lines.</p>
      <p data-k="fr-none">No line carries both a risk reading and a yield.</p>
      <p data-k="rank-bp">Enter a buying power to rank by time value collectible.</p>
      <p data-k="sym-bad">That is not a symbol this desk can price.</p>
      <p data-k="y-cc">of stock bought with the option (100 shares, a buy-write)</p>
      <p data-k="y-csp">of cash reserved (cash-secured)</p>
      <p data-k="f-gross">on the whole premium, intrinsic value included</p>
      <p data-k="f-week">of time value, scaled to seven days</p>
      <p data-k="f-vol">inverted from the mid, for delta, win % and EV</p>
      <p data-k="f-vol-c">on the row, for the cushion</p>
      <p data-k="smile">Each cell is one quoted contract&#39;s implied volatility, the feed&#39;s last-transaction figure, shaded by how far it sits above or below its own expiry&#39;s at-the-money level, so a seller can see where the smile pays for the risk.</p>
      <p data-k="sm-shade">The shade is that volatility against its own expiry&#39;s at-the-money quote — hatched below it, plain above — so the smile is readable without the term structure swamping it. The strip beneath the grid, read left to right, is the term structure.</p>
      <p data-k="sm-num">The number in a cell is the feed&#39;s implied volatility for that contract&#39;s last transaction. It is not the volatility the lines above use for delta, win % and EV, which is inverted from each contract&#39;s mid, so a cell and the same contract&#39;s line need not agree.</p>
      <p data-k="sm-narrow">The columns are too narrow at this width to print a volatility inside each cell, so every cell carries its own in a tooltip instead. It is the feed&#39;s last-transaction volatility, not the one inverted from the mid that the lines above use.</p>
      <p data-k="sm-nolevel">Those columns carry their quoted volatilities and no shade, and the term-structure line does not bridge them.</p>
      <p data-k="sc-frontier">Every call on the list that has an engine reading, as a point: return on cash up, delta across. Return on cash is the time value over the collateral for the life of the contract, not annualised. The time value is the bid less any in-the-money value; collateral is what the stated convention asks for one contract. Each expiry has its own frontier, which joins the calls of that expiry no other call of it beats on both, so a point below it pays less for the same risk. Contracts sold and buying power change the dollars in the list, never the points.</p>
      <p data-k="sc-frontier-x">Net delta is the position&#39;s exposure to the stock: minus the call&#39;s forward delta for an uncovered call, drawn as a magnitude, or one minus it under Shares held, where the shares add one. Win % (implied) is the risk-neutral chance the call expires worth less than the strike plus the bid collected; it is not a forecast. The return axis is linear from zero: twice as high is twice the return. A point pinned to the top edge pays more than the axis shows.</p>
      <p data-k="sc-premium">Premium is what the bid pays on the contracts sold: a call sold into the bid, 100 shares a contract. The mid is not used for any figure here. Where a strike is in the money, part of the premium is intrinsic value that assignment takes back. The Premium ÷ collateral figure counts the whole bid, intrinsic value included; the annualised ratio counts only the time value.</p>
      <p data-k="sc-contracts">100 options sold is read as 100 contracts of 100 shares, 10,000 shares in all. To mean 100 option-shares, enter 1.</p>
      <p data-k="sc-delta">Delta-adjusted collateral = 100 shares × spot × the larger of {h} × the call&#39;s delta (read as 0.05 where it is smaller) and {f}. The first term is the delta-equivalent stock position times a stress rate; the second is a floor so a call with almost no delta still ties up capital. It is a convention, not your broker&#39;s number.</p>
      <p data-k="sc-regt">Reg-T style collateral = 100 shares × the larger of 20% of spot less the amount the strike is above spot, and 10% of spot. It leaves out the option&#39;s own value, which the premium you receive pays for.</p>
      <p data-k="sc-shares">Shares held: the collateral is the shares, 100 a contract at spot, and the line is priced as a covered call. The desk cannot see what you hold; the shares are assumed, not bought.</p>
      <p data-k="sc-leaves-out">Left out: your broker&#39;s own rates and per-contract minimums, portfolio margin, broad-index options and leveraged funds, commissions, taxes, the margin a short stock position needs after assignment, and any netting across lines. Each line is sized alone.</p>
      <p data-k="sc-assign">An American-style call can be assigned before expiry, most often just before an ex-dividend date when the dividend is more than the time value left. The engine prices every line as European. Uncovered, assignment sells 100 shares a contract at the strike and leaves you short stock; covered, the shares are called away.</p>
      <p data-k="sc-early">Time value {tv} is below the {div} of dividends the card expects before expiry, so early assignment is a live possibility. The card&#39;s yield is an implied carry and can include more than dividends.</p>
      <p data-k="sc-itm-deep">Deep in the money, a short call behaves like short stock and is most often assigned near expiry or before an ex-dividend date.</p>
      <p data-k="sc-slice">The server ranks every eligible call on this chain under the three collateral conventions and sends the top 25 of each in five expiry windows; the lists below re-rank those. The cut is exact for annualised time value over collateral and for any tenor filter; the other orders rank the rows sent.</p>
      <p data-k="sc-no-delta">No delta: the engine could not price this call. Reg-T style collateral needs no delta.</p>
      <p data-k="sc-no-delta-all">No delta could be read for these lines, so delta-adjusted collateral is withheld; the Reg-T style needs no delta.</p>
      <p data-k="sc-nobad">Contracts must be a whole number from 1 to 100,000.</p>
      <p data-k="sc-uncovered">Uncovered: loss has no cap.</p>
      <p data-k="sc-loading">Loading the short-call view…</p>
      <p data-k="sc-bp-ask">Enter a balance to see how many fit.</p>
      <p data-k="sc-why-no-spot">No usable price for the underlying, so nothing is sized.</p>
      <p data-k="sc-why-no-bid">No quotable bid, so there is no premium.</p>
      <p data-k="sc-why-bad-delta">The engine returned a delta outside zero to one, so delta-adjusted collateral is withheld.</p>
      <p data-k="sc-why-no-collateral">The convention asks for no collateral here, so no ratio is formed.</p>
      <p data-k="sc-why-bad-terms">The haircut or floor is outside its allowed range.</p>
      <p data-k="sc-fr-aria">Return on cash, time value over collateral, not annualised, against {x} for {n} calls. Collateral convention: {conv}.</p>
      <p data-k="sc-plan">{bp} buying power · {a} of {m} lines affordable · best single deployment: {n}× {t} {k} call expiring {e} earns {c} of time value, ties up {d} of collateral under {conv} and leaves {i} idle. Best means the line that earns the most time value within your buying power — not annualised and not risk-adjusted — and counts at most {N} contracts.</p>
      <p data-k="t-ratio">Premium ÷ collateral: one contract's bid over the collateral the stated convention asks for it, in-the-money value included. Not a return anyone earns until the call expires out of the money; the annualised figure counts only time value.</p>
      <p data-k="t-pc">Premium ÷ collateral: what one contract's bid pays over the collateral it ties up, gross. A put reserves its strike × 100 in cash; a covered call holds 100 shares at the price shown. In-the-money value is counted and the premium is not netted off the collateral. The annualised figure counts only time value.</p>
      <p data-k="t-pc-itm">Premium ÷ collateral: most of this premium is in-the-money value that assignment returns, not income, so the figure is muted. It counts the whole bid over the collateral; the annualised figure counts only time value.</p>
      <p data-k="t-prem">The bid on one contract (100 shares), in dollars and cents. The mid is not used.</p>
      <p data-k="pc-no-bid">No quotable bid, so there is no premium and no ratio.</p>
      <p data-k="pc-no-strike">No strike, so a put has no cash to reserve and no ratio.</p>
      <p data-k="pc-no-spot">No usable price for the underlying, so a covered call has no collateral and no ratio.</p>
      <p data-k="pc-no-collateral">The collateral comes to nothing here, so no ratio is formed.</p>
      <p data-k="pc-itm">{x} of the premium is in-the-money value, not time value</p>
      <p data-k="pc-csp">gross of the premium: the cash reserved is the strike × 100</p>
      <p data-k="pc-cc">gross of the premium: the collateral is 100 shares at the price shown</p>
      <p data-k="sc-conv-delta">the collateral is a delta-adjusted model figure, not a broker requirement</p>
      <p data-k="sc-conv-regt">the Reg-T style collateral is the requirement net of the premium received, so this ratio reads higher than a gross one</p>
      <p data-k="sc-conv-shares">the collateral is 100 shares at the price shown, assumed held</p>
      <p data-k="t-collat">What the stated convention asks for the contracts shown. See the information button for the formula.</p>
      <p data-k="sm-last">This feed&#39;s implied volatility is the LAST TRANSACTION&#39;s, not a quote.</p>
      <p data-k="sm-fresh">every cell on this surface is a print from today.</p>
      <p data-k="sm-aged">so their volatility is of unknown age. Those cells are drawn with a broken border and NONE of them set an expiry&#39;s level — a stale cell is one marked number, but a stale level would tilt a whole column&#39;s smile with no marker on any cell it moved.</p>
      <p data-k="sm-built">Built from every contract with a two-sided quote, before the liquidity gates that decide the lines above and regardless of the Sell toggle — those gates fall hardest on the wings, and a smile with its tails cut off is a different smile.</p>
      <p data-k="sm-cut">This chain is larger than the desk fetches, so the surface is taken over a partial chain.</p>
      <p data-k="sm-quoted">Quoted volatilities, and differences between quoted volatilities on the same expiry. Nothing here is fitted, interpolated or repriced.</p>
      <p data-k="sm-crowd">contracts fall in this row of this column; the one shown is the print this surface prefers — today&#39;s first, then nearest the row&#39;s centre. The cell is never an average of quotes.</p>
      <p data-k="sm-untraded">This contract has NOT traded today, so its implied volatility is the last transaction&#39;s — of unknown age. It is drawn but it did not set this expiry&#39;s level.</p>
      <p data-k="sm-novol">The feed reported no volume for this contract, so the age of its implied volatility is unknown. It did not set this expiry&#39;s level.</p>
      <p data-k="f-uni">{p} of {least}{s} quoted contracts are sellable</p>
      <p data-k="f-gate">The rest fail a gate: {list} — each counted once, under the first gate it failed.</p>
      <p data-k="f-unc">{who} {is} outside those two numbers: {that} did not say how many contracts were screened or how many are sellable, and a count this page never received is not a count of nought.</p>
      <p data-k="f-slice">This list is a slice: {parts} — {n} {lines} below the cut {is} not on this list, and re-sorting the ones that are cannot bring them back — so changing the ranking refetches {names} rather than reordering what is already here.</p>
      <p data-k="f-part">{sym} shows its top {kept} of {sell} sellable lines, ranked by {by}</p>
      <p data-k="f-cut">{who} {has} more contracts than this desk fetches, so {its} ranking is taken over a partial chain.</p>
      <p data-k="plan">{bp} buying power · {a} of {m} lines affordable · best single deployment: {n}× {t} {k} {w} expiring {e} earns {c} of time value over the line&#39;s life, deploying {d} and leaving {i} idle ({y} of time value on capital committed). Best means the line that earns the most time value in dollars within your buying power — not annualised and not risk-adjusted, so it favours the longest tenor; the list ranks by {by}.</p>
      <p data-k="plan-itm">Of the cash in, {x} is the option&#39;s in-the-money value at today&#39;s price, not income; the time value is {t}.</p>
      <p data-k="plan-no">{bp} does not cover a single contract here.</p>
      <p data-k="plan-min">The cheapest line ties up {c}.</p>
      <p data-k="plan-tv0">{a} lines fit inside {bp}, but none has time value left at these quotes, so none earns anything.</p>
      <p data-k="bp-ask">Enter a balance to size every line.</p>
      <p data-k="e-win">No line on the desk expires inside this window.</p>
      <p data-k="e-sel">Select a symbol to see its lines.</p>
      <p data-k="e-none">No sellable line for the selected symbols at these quotes.</p>
      <p data-k="e-add">Add a symbol to see its option sales.</p>
      <p data-k="col-none">This line has no quotable collateral or premium to size against.</p>
      <p data-k="col-no">One contract ties up {c}, which is more than {b}. Nothing to collect here.</p>
      <p data-k="col-ok">{n} contract{s} at {p} each. Deploys {d} of {b}, leaving {i} idle — a return of {y} in time value on the capital actually committed, the figure the Earns column shows in dollars.</p>
      <p data-k="col-itm">Cash in {g}: {t} time value and {x} in-the-money value at today&#39;s price, which is not income.</p>
      <p data-k="col-tv-none">This line carries no time value figure, so it is not sized rather than sized on its whole premium.</p>
      <p data-k="t-link">Open {t} on the analysis page. Cards are built only for the names on today&#39;s board; if this one is not among them the page says so.</p>
      <p data-k="lab-a">Open the {t} {k} {w} expiring {e} in the strategy lab</p>
      <p data-k="rp-label">Earnings report against the expiry</p>
      <p data-k="rp-short">Report {d} · {c}</p>
      <p data-k="rp-inside">inside the expiry</p>
      <p data-k="rp-outside">not inside the expiry</p>
      <p data-k="rp-fund">not inside the expiry (a fund reports none)</p>
      <p data-k="rp-unknown">not known: {why}</p>
      <p data-k="rq-inside">inside it</p>
      <p data-k="rq-outside">not inside it</p>
      <p data-k="rq-unknown">not known</p>
      <p data-k="rq-one">its one line</p>
      <p data-k="rq-allunk">inside the expiry? Not known</p>
      <p data-k="rq-every">every line</p>
      <p data-k="rw-unread">the feed&#39;s company read did not answer</p>
      <p data-k="rw-nodate">the feed lists no next report date</p>
      <p data-k="rw-past">the last report date, {md}, has passed and no next one is listed</p>
      <p data-k="rw-printed">the {md} report comes before the next sale and no next date is listed</p>
      <p data-k="rw-sale">{md} is the sale day and the feed gives no time of day</p>
      <p data-k="rw-expiry">{md} is the expiry day and the feed gives no time of day</p>
      <p data-k="rw-unstated">the line was not checked against the report date</p>
      <p data-k="rs-inside">{sym}&#39;s next report, {md}, is inside the expiry ({exp}): this line outlives it, so the cushion on it is a diffusion number priced against a jump.</p>
      <p data-k="rs-outside">{sym}&#39;s next report, {md}, is not inside the expiry ({exp}): it comes after this line expires.</p>
      <p data-k="rs-fund">{sym} is a fund ({issue}) and reports no earnings, so no report is inside the expiry ({exp}).</p>
      <p data-k="rs-unknown">Whether {sym}&#39;s next report is inside the expiry ({exp}) is not known: {why}. Treat the cushion with that in mind.</p>
      <p data-k="rb-unknown">{who}: report inside the expiry? Not known — {why}.</p>
      <p data-k="rb-fund">{who}: no earnings report — a fund ({issue}) reports none, so no report is inside the expiry.</p>
      <p data-k="rb-dated">{who} reports {md}: {parts}.</p>
      <p data-k="rb-dated0">{who} reports {md}; no line is listed to place it against.</p>
      <p data-k="stale-q">Quotes are older than this desk will call a price, so treat the list as a record of the market rather than one you can trade.</p>
      <p data-k="stale-r">Refresh requotes it.</p>
      <p data-k="kept-throttled">{who} is shown from the copy kept at {at}: the rate limit refused a fresh read, so Refresh returns the same copy until it lifts.</p>
      <p data-k="kept-other">{who} is shown from the copy kept at {at}: a fresh read could not be made just now. Refresh asks again.</p>
      <p data-k="fwd-parity">{f}, the chain&#39;s own put-call parity over {n} strikes. The cushion&#39;s volatility is inverted at it.</p>
      <p data-k="fwd-carry">{f}, from the card&#39;s implied carry: the chain placed no parity forward for this expiry.</p>
      <p data-k="fwd-rate">the interest rate alone: the chain placed no parity forward for this expiry and the card holds no usable carry.</p>
      <p data-k="fwd-none">this payload did not name a forward for this expiry.</p>
      <p data-k="fwd-engine">The engine prices delta, win % and EV on {g} (the card&#39;s carry), {d} from it.</p>
      <p data-k="fwd-delta">At this strike the gap between the two forwards moves the delta by {x}; the line is priced on the card&#39;s forward, not the chain&#39;s.</p>
      <p data-k="fwd-engine-same">The engine prices delta, win % and EV on {g} (the card&#39;s carry).</p>
      <p data-k="fwd-par">{f} ± {e}: the chain&#39;s own put-call parity over {n} strikes. Delta, win % and EV are priced on it.</p>
      <p data-k="fwd-blend">{f} ± {e}: the chain&#39;s put-call parity over {n} strikes, weighed against the card&#39;s carry ({c}). Delta, win % and EV are priced on it.</p>
      <p data-k="fwd-carry2">{f} ± {e}, the card&#39;s carry: {why}. Delta, win % and EV are priced on it. A borrow fee or a dividend the card lacks would not show.</p>
      <p data-k="fwd-rate2">{f} ± {e}, the interest rate alone: {why}, and the card holds no carry. Delta, win % and EV are priced on it. A borrow fee or a dividend would not show.</p>
      <p data-k="fwd-veto">Not confirmed: the options&#39; own pairs sit far from the card&#39;s {f}, too few to price on and too far to ignore, so delta and win % are withheld.</p>
      <p data-k="fwd-below">Options imply a forward {x} bp below carry: likely a borrow cost or a dividend the card lacks.</p>
      <p data-k="fwd-above">Options imply a forward {x} bp above carry: the card&#39;s dividend may be too high.</p>
      <p data-k="fwd-why-0">no clean call-put pair near the money</p>
      <p data-k="fwd-why-few">only {n} clean pair(s), and three are needed</p>
      <p data-k="band-pm">The forward is uncertain at this expiry, so delta carries a 95% band of ± {d} and win % of ± {w}.</p>
      <p data-k="band-dash">Forward uncertain at this expiry (± {x}): delta and win % are not shown.</p>
      <p data-k="band-veto">Forward uncertain at this expiry: the options market disagrees with the card&#39;s forward and cannot settle it, so delta and win % are not shown.</p>
      <p data-k="range-in">The neighbouring quotes allow {lo} to {hi}.</p>
      <p data-k="range-out">Model Win % sits outside the {lo} to {hi} range implied by neighbouring quotes; treat it with caution.</p>
      <p data-k="range-none">no usable neighbouring quotes</p>
      <p data-k="range-ee">withheld: the chain shows early-exercise pricing, which the call-side range does not allow for</p>
      <p data-k="fwd-ee">The chain shows early-exercise pricing: parity falls as the strike rises. The forward is moved away from the carry, call volatility is read from the matching put, and the error is widened.</p>
      <p data-k="sc-cut">Ranked from {n} eligible calls; {m} sent. Top {k} exact for annualised time value over collateral; other orders rank sent rows only.</p>
      <p data-k="sc-cut-brief">Ranked from {n} eligible calls; {m} sent.</p>
      <p data-k="sc-cut-partial">Partial chain: first {n} contracts read (page limit); ranking covers these only and is not exact.</p>
      <p data-k="sc-cut-budget">Partial chain: the site&#39;s market-data budget ran out after {n} contracts; ranking covers these only and is not exact.</p>
      <p data-k="sc-why-fwd">The forward is too uncertain at this expiry to size the delta.</p>
      <p data-k="ev-measure">Expected profit per contract sold into the bid, per share times 100, under the real-world law: the card&#39;s published volatility model with the forward as drift. Not a forecast.</p>
      <p data-k="ev-cell">Expected profit on the contracts sold into the bid: {c} each. Real-world law, not a forecast.</p>
      <p data-k="ev-implied">On the market&#39;s own pricing the same sale is worth {x} a contract: the bid against the smile&#39;s value, which is the half-spread given up by selling into the bid, plus any fit error.</p>
      <p data-k="sm-ex">Contracts on this expiry outlive the next earnings report — the level here is priced against a jump, not a diffusion.</p>
      <p data-k="sm-ex0">No earnings report falls before this expiry.</p>
      <p data-k="sm-exu">Whether this expiry outlives the next earnings report is not determined: no contract on it survived the sale gates, so nothing on this column was dated.</p>
      <p data-k="sm-exn">Whether this expiry outlives the next earnings report is not known, so the column is not marked either way.</p>
      <p data-k="sm-lv0">{e} has no at-the-money level: {r}.</p>
      <p data-k="sm-lv">{e} at the money: {v}% feed volatility, from the {k} {w} — {m} from spot and traded today.</p>
      <p data-k="sm-past">Past the shade cap of {c} vol points, so the shade understates it. Marked with a slash.</p>
      <p data-k="sm-c1">One contract shares a row with another; the cell shows one quoted contract and is never an average of two.</p>
      <p data-k="sm-cn">{n} contracts share a row with another; each cell shows one quoted contract and is never an average of two.</p>
      <p data-k="sm-cap">The shade is capped at {c} vol points; {n} cell{s} past it and {is} marked with a slash.</p>
      <p data-k="iv-old">this contract has not traded today, so its implied volatility is the last transaction&#39;s, of unknown age</p>
      <p data-k="no-cap">a cash-secured put has no upside cap; its best case is keeping the premium</p>
      <p data-k="e-gate">Nothing on {who} clears the liquidity gates right now. {n} quoted contracts were screened{list}.</p>
      <p data-k="unaged1">one symbol&#39;s quote age was not stated by the route</p>
      <p data-k="unagedN">{n} symbols&#39; quote ages were not stated by the route</p>
      <p data-k="full">The desk holds {n} symbols; each one is a live lookup. {dropped}Remove one to add another.</p>
      <p data-k="refuse">Selling options has unbounded loss on the call side and equity-sized loss on the put side. This is a screen, not advice.</p>
  </div>
  <i hidden data-defer="desk-calls" data-src="${v("/assets/js/flows-desk-calls.js")}"></i>`,
  });
}

export function watchPage({ username = "" } = {}) {
  const lede = "Scored names that did not clear the band on either side, " +
    "ranked by how close they came. Nothing here is a candidate.";
  return `${head("Flows \u2014 Watch", lede, ["/assets/css/flows-boards.css"], "watch")}
${shell("Watchlist", "watch", username,
    boardBody("watch", { status: "watchStatus", body: "watchBody", label: "Names inside the dead band" }))}
${UI_CHART_SCRIPTS}
<script src="${v("/assets/js/flows-rt.js")}" defer></script>
<script src="${v("/assets/js/flows-export.js")}" defer></script>
<script src="${v("/assets/js/flows-board.js")}" defer></script>
</body>
</html>`;
}

const marketModule = (id, title, bodyId, { sub = "", seg = "", body = "", short = "" } = {}) => `
    <section class="ui-card ui-mod mk-mod" id="${id}" aria-labelledby="${id}T"${short ? ` data-short="${short}"` : ""}>
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="${id}T">${title}</h2><span class="ui-mod-sp"></span>${sub}${seg}</header>
      ${body || `<div class="mk-body" id="${bodyId}"></div>`}
    </section>`;

const dossier = (t) => `<a class="mk-dossier" href="/flows/ticker/?t=${t}">Dossier</a>`;

const INDEX_NAV = `<nav class="fx-index" id="fxIndex" aria-label="On this page" hidden></nav>`;

const MARKET_TABS = (scenes, voldesk = false) => [
  ["floor", "Floor"], ["session", "Session"], ["tide", "Tide"], ["sectors", "Sectors"], ["indices", "Indices"], ...(voldesk ? [["voldesk", VD_COPY["title.tab"]]] : []), ["network", "Network"],
  ["extremes", "Extremes"], ...(scenes ? [["relations", "Relations"]] : []), ["prints", "Prints"], ["context", "Context"],
];

export function marketPage({ username = "", owner = false, scenes = false, voldesk = false, funds = false } = {}) {
  const tabs = MARKET_TABS(scenes, voldesk);
  const panel = (key, body) => `
    <div class="mk-panel" role="tabpanel" id="mkP-${key}" aria-labelledby="mkT-${key}" data-panel="${key}"${key === "floor" ? "" : " inert"}>${body}
    </div>`;
  return `${head("Flows \u2014 Market", "The market in one screen: the session tide, breadth, sectors, index ETFs, the flow network, extremes, relations and the market-wide feeds, each a tab.", ["/assets/css/flows-market.css", "/assets/css/flows-net-map.css", "/assets/css/flows-popout.css"], "market")}
${shell("Market", "market", username, `
  <div class="mk" id="mk"${funds ? ' data-funds="on"' : ""}>
  <div class="mk-top">
  <header class="flows-head mk-head" data-fx-hero>
    <h1 id="fxTitle">Market</h1>
    <p class="mk-meta" id="mkMeta"></p><span id="mkStalePill"></span>
  </header>
  <p class="visually-hidden" id="mktStatus" role="status">Loading the session\u2026</p>
  <p class="visually-hidden" id="mktStale" role="status" hidden></p>
  <p class="visually-hidden" id="mkPulseStamp"></p>
  <div class="mk-tabs${voldesk ? " mk-dn" : ""}" role="tablist" aria-label="Market views" id="mkTabs">${tabs.map(([k, t], i) => `<button type="button" role="tab" id="mkT-${k}" aria-controls="mkP-${k}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${k}">${t}</button>`).join("")}</div>
  </div>
  <section class="mk-hero" id="mkHero" aria-label="The market at a glance"></section>
  <div class="mk-sub" id="mkSub" role="tablist" aria-label="Modules in this view" hidden></div>
  <div class="mk-stage" id="mkStage" data-view="floor">
${panel("floor", `
${marketModule("mkFloorCard", "Trading floor", "mkFloor", { sub: `<span class="mk-fl-sub" id="mkFloorSub">Funds, sector ETFs, other classes</span>`, seg: `<div class="mk-segc" id="mkFloorSeg"></div>` })}`)}
${panel("session", `
${marketModule("mkRiverCard", "Session", "mkRiver", { sub: `<span class="mk-rv-sub" id="mkRiverSub">Flow by sector lane and minute</span>` })}`)}
${panel("tide", `
${marketModule("mkTideCard", "Tide", "mkTide", { seg: `<div class="mk-segc" id="mkTideSeg"></div>`, body: `<div class="mk-body"><div id="mkTideLegs"></div><div id="mkTide"></div></div>` })}
${marketModule("mkBreadthCard", "Breadth", "", { body: `<div class="mk-body"><div id="mktTilt"></div><div id="mktBreadth"></div></div>` })}
${marketModule("mkTapeCard", "Prints", "mktTape")}`)}
${panel("sectors", `
${marketModule("mkSecTidesCard", "Sector net tides", "mkSecTides", { short: "Net tides" })}
${marketModule("mkSectorsCard", "Momentum", "mktSectors")}
${marketModule("mkGroupsCard", "Groups", "mkGroups")}`)}
${panel("indices", `
${["SPY", "QQQ", "IWM"].map((t) => marketModule("mkEtf" + t + "Card", t, "mkEtf" + t, { sub: dossier(t) })).join("")}
${marketModule("mkExpiryCard", "Expiry", "mkExpiry")}
${marketModule("mkVolCard", "Volatility", "mkVol")}`)}${voldesk ? panel("voldesk", `
${marketModule("mkVdTermCard", VD_COPY["title.term"], "mkVdTerm", { short: "Term", seg: `<div class="mk-segc" id="mkVdTermSeg"></div>` })}
${marketModule("mkVdIvrvCard", VD_COPY["title.ivrv"], "mkVdIvrv", { short: "Implied" })}
${marketModule("mkVdCorrCard", VD_COPY["title.matrix"], "mkVdCorr", { short: "Correlation", seg: `<div class="mk-segc" id="mkVdCorrSeg"></div>` })}
${marketModule("mkVdCharCard", VD_COPY["title.character"], "mkVdChar", { short: "Character" })}`) : ""}
${panel("network", `
${marketModule("mkNetCard", "Flow network", "mkNet", { sub: `<button type="button" class="mk-pop" id="mkNetPop" aria-label="Pop out the flow network into its own window" hidden>Pop out</button>`, seg: `<div class="mk-segc" id="mkNetSeg"></div>` })}`)}
${panel("extremes", `
${marketModule("mkMoversCard", "Extremes", "mktMovers", { seg: `<div class="mk-segc mk-seg-phone" id="mkMoversSeg"></div>`,
    body: `<div class="mk-body" id="mktMovers" data-lens="ivdays"></div>` })}
${scenes ? marketModule("mkSkylineCard", "Move skyline", "mkSkyline") : ""}`)}${scenes ? panel("relations", `
${marketModule("mkRelationsCard", "Relations", "mkRelations")}`) : ""}
${panel("prints", `
${marketModule("mkOiCard", "Open interest", "mkOi", { short: "Open int" })}
${marketModule("mkDarkCard", "Dark pool", "mkDark")}
${marketModule("mkImpactCard", "Net impact", "mkImpact")}
${marketModule("mkVolumeCard", "Volume", "mkVolume", { seg: `<div class="mk-segc" id="mkVolumeSeg"></div>` })}`)}
${panel("context", `
${marketModule("mkAgainstCard", "Against the prints", "mktAgainst", { short: "Against" })}
${marketModule("mkAdvCard", "Advancers", "mkAdv", { short: "Adv/Dec" })}
${marketModule("mkRadarCard", "Radar", "mkRadar", { seg: `<div class="mk-segc" id="mkRadarSeg"></div>` })}
${marketModule("mkInsidersCard", "Insiders", "mkInsiders")}
${marketModule("mkSeasonCard", "Seasonality", "mkSeason", { short: "Season", seg: `<div class="mk-segc" id="mkSeasonSeg"></div>` })}`)}
  </div>
  </div>
  <i hidden data-defer="floor" data-src="${v("/assets/js/flows-market-floor.js")}"></i>
  <i hidden data-defer="river" data-src="${v("/assets/js/flows-market-river.js")}"></i>
  <i hidden data-defer="market-below" data-src="${v("/assets/js/flows-market-below.js")}"></i>
  <i hidden data-defer="net" data-src="${v("/assets/js/flows-net.js")}"></i>
  <i hidden data-defer="netmap" data-src="${v("/assets/js/flows-net-map.js")}"></i>${voldesk ? `
  <i hidden data-defer="voldesk" data-src="${v("/assets/js/flows-voldesk.js")}" data-css="${v("/assets/css/flows-voldesk.css")}"></i>` : ""}${scenes ? `
  <i hidden data-defer="skyline" data-src="${v("/assets/js/flows-skyline.js")}"></i>
  <i hidden data-defer="relations" data-src="${v("/assets/js/flows-relations.js")}"></i>` : ""}
  <p class="visually-hidden" id="mkPulseFoot"></p>
  <p class="visually-hidden" id="mktFoot"></p>
`, { chrome: false })}
${UI_CHART_SCRIPTS}
<script src="${v("/assets/js/flows-fresh.js")}" defer></script>
<script src="${v("/assets/js/flows-rt.js")}" defer></script>
<script src="${v("/assets/js/flows-market.js")}" defer></script>
</body>
</html>`;
}

export function networkPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Flow network",
    description: "The day's flagged option premium routed from side to sector to name to lean, in its own window, sharing its selection with the page that opened it.",
    active: "network", username, chart: false, chrome: false,
    styles: ["/assets/css/flows-net-map.css", "/assets/css/flows-popout.css"],
    scripts: ["/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-popout.js"],
    body: `
  <div class="pn" id="pn">
    <header class="flows-head pn-head" data-fx-hero>
      <h1 id="fxTitle">Flow network</h1>
      <a class="mk-pop" href="/flows/market/#view=network">Back to Market</a>
    </header>
    <p class="visually-hidden" id="pnStatus" role="status">Loading the flow network\u2026</p>
    <section class="ui-card ui-mod pn-mod" id="pnNet" aria-labelledby="pnNetT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="pnNetT">Flagged premium</h2><span class="ui-mod-sp"></span></header>
      <div class="pn-host" id="pnNetHost"></div>
    </section>
  </div>
  <i hidden data-defer="net" data-src="${v("/assets/js/flows-net.js")}"></i>
  <i hidden data-defer="netmap" data-src="${v("/assets/js/flows-net-map.js")}"></i>`,
  });
}

export function nowPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Flagged now",
    description: "The session's flagged option windows, largest premium first, in their own window, sharing the selected ticker with the page that opened it.",
    active: "now", username, chart: false, chrome: false,
    styles: ["/assets/css/flows-popout.css", "/assets/css/flows-now.css"],
    scripts: ["/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-now.js"],
    body: `
  <div class="pn pw" id="pw">
    <header class="flows-head pn-head" data-fx-hero>
      <h1 id="fxTitle">Flagged now</h1>
      <a class="mk-pop" href="/flows/">Back to Home</a>
    </header>
    <p class="visually-hidden" id="pwStatus" role="status">Loading the flagged windows\u2026</p>
    <section class="ui-card ui-mod pn-mod" id="pwList" aria-labelledby="pwListT">
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="pwListT">Largest premium first</h2><span class="ui-mod-sp"></span><span class="pw-count" id="pwCount" title="Reading the flagged windows">\u2014</span></header>
      <div class="pw-host" id="pwHost"></div>
    </section>
  </div>`,
  });
}

const FEEDS_CSS = ["/assets/css/flows-feeds.css"];

const feedModule = (id, title, body, { span = "", seg = "", tab = "", free = false } = {}) => `
    <section class="ui-card ui-mod ui-enter fd-mod${span ? " ui-span-" + span : ""}" id="${id}" aria-labelledby="${id}T"${tab ? ` data-tab="${tab}"` : ""}${free ? " data-free" : ""}>
      <header class="ui-mod-h"><h2 class="ui-mod-t" id="${id}T">${title}</h2><span class="ui-mod-sp"></span>${seg}</header>
      ${body}
    </section>`;

const feedTabs = (tabs) => `
  <div class="fd-tabs" role="tablist" aria-label="Views" id="fdTabs">${tabs.map(([k, t, id], i) => `<button type="button" role="tab" id="fdT-${k}" aria-controls="${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${k}">${t}</button>`).join("")}</div>`;

const feedHead = (key, title, meta = "") => `
  <header class="flows-head fd-head" data-fx-hero>
    <div class="fd-head-t"><h1 id="fxTitle">${title}</h1><span class="fd-about-slot" id="${key}AboutSlot"></span></div>
    <p class="fd-meta" id="${key}Meta">${meta}</p>
  </header>`;

const ER_CHIP = `<span class="er-chip" title="The Risk, New issues, Policy and Halts views"><svg class="ui-g er-vg" aria-hidden="true" focusable="false"><use href="#g-live"/></svg>Event risk</span>`;

const ER_TABS = Object.freeze([["week", "Week", "evWeekCard"], ["earn", "Earnings", "evEarnCard"], ["risk", "Risk", "erRiskCard"], ["macro", "Macro", "evMacroCard"], ["fda", "FDA", "evFdaCard"], ["issues", "New issues", "erIssuesCard"], ["policy", "Policy", "erPolicyCard"], ["halts", "Halts", "erHaltsCard"], ["react", "Reaction", "evReactCard"]]);

const erSkeleton = (n, what) => `<p class="er-load" data-er-load>${what}</p>${Array.from({ length: n }, () => `<div class="er-sk" aria-hidden="true"><i></i><i></i><i></i></div>`).join("")}`;

export function eventsPage({ username = "", eventrisk = false, halts = false, odds = false } = {}) {
  return `${head("Flows — Events", "What reports next, what is priced into it, and what else is on the calendar.", FEEDS_CSS)}
${shell("Events", "events", username, `${feedHead("ev", "Events", eventrisk ? ER_CHIP : "")}
  <p class="visually-hidden" id="evStatus" role="status">Loading the calendar…</p>
  <div class="fd-about" id="evAbout" hidden>
    <p>What the screened universe reports next, what the option market is charging for it,
    and what else is scheduled: economic prints and FDA dates.</p>
    <p>Gated: the board was FORBIDDEN from scoring a name that reports inside the gate window.
    It is not a low score. There is no score under it at all.</p>
    <p>Every day count is measured from the run&#39;s own session date; every price is the last
    completed session&#39;s close. Nothing here is a forecast.</p>
  </div>
  <div class="fd-chips" id="evChips"></div>
${feedTabs(eventrisk ? ER_TABS : [["week", "Week", "evWeekCard"], ["earn", "Earnings", "evEarnCard"], ["macro", "Macro", "evMacroCard"], ["fda", "FDA", "evFdaCard"], ["react", "Reaction", "evReactCard"]])}
  <div class="fd-stage" id="fdStage" data-view="week">
${feedModule("evWeekCard", "Week ahead", `<div class="fd-body" id="evWeek"></div>`, { tab: "week" })}
${feedModule("evEarnCard", "Earnings", `<div class="fd-body" id="evEarn"></div>`, { tab: "earn" })}${eventrisk ? feedModule("erRiskCard", "Report risk", `<div class="fd-body er-body" id="erRisk">${erSkeleton(1, "Loading the event-risk read.")}</div>`, { tab: "risk" }) : ""}
${feedModule("evMacroCard", "Macro", `<div class="fd-body" id="evMacro"></div>`, { tab: "macro" }).replace('id="evMacroCard"', odds ? 'id="evMacroCard" data-odds="on"' : 'id="evMacroCard"')}
${feedModule("evFdaCard", "FDA", `<div class="fd-body" id="evFda"></div>`, { tab: "fda" })}${eventrisk ? `
${feedModule("erIssuesCard", "New issues", `<div class="fd-body er-body" id="erIssues">${erSkeleton(1, "Loading the event-risk read.")}</div>`, { tab: "issues" })}
${feedModule("erPolicyCard", "Policy calendar", `<div class="fd-body er-body" id="erPolicy">${erSkeleton(1, "Loading the event-risk read.")}</div>`, { tab: "policy" })}
${feedModule("erHaltsCard", "Halts", `<div class="fd-body er-body" id="erHalts">${erSkeleton(1, "Loading the event-risk read.")}</div>`, { tab: "halts" })}` : ""}
${feedModule("evReactCard", "Reaction", `<div class="fd-body" id="evReact"></div>`, { tab: "react" })}
  </div>
`, { chrome: false })}${eventrisk ? `
<dialog class="er-sheet" id="erDrill" aria-labelledby="erDrillT"><div class="er-sheet-in"><header><h2 id="erDrillT">Detail</h2><button type="button" class="er-x" data-er-close>Close</button></header><div class="er-sheet-b" id="erDrillB"></div></div></dialog>
${halts ? `<i hidden data-defer="er" data-src="${v("/assets/js/flows-rt.js")}"></i>
` : ""}<i hidden data-defer="er" data-src="${v("/assets/js/flows-er.js")}" data-css="${v("/assets/css/flows-er.css")}" id="erDefer" data-halts="${halts ? "on" : "off"}"></i>` : ""}
${UI_SCRIPT}
<script src="${v("/assets/js/flows-feed-os.js")}" defer></script>
<script src="${v("/assets/js/flows-events.js")}" defer></script>
</body>
</html>`;
}

export function movesPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Moves",
    description: "Every name's move today against its own typical day and its options-implied day, with earnings names ringed and no error rate claimed.",
    active: "moves", first: "moves",
    username,
    chrome: false,
    styles: ["/assets/css/flows-moves.css"],
    scripts: ["/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-moves.js"],
    body: `
  <p class="visually-hidden" id="mvStatus" role="status">Loading the universe\u2026</p>
  <div class="mv" id="mv">
    <div class="mv-title" data-fx-hero>
      <h1 id="fxTitle">Large moves</h1>
      <div class="mv-stamp" id="mvStamp"></div>
      <button type="button" class="mv-ibtn" id="mvInfoBtn" aria-label="How to read this page" aria-haspopup="dialog">${glyph("info")}</button>
    </div>
    <p class="mv-note" id="mvNote" hidden></p>
    <div class="mv-seg5" role="tablist" aria-label="Panels" id="mvSeg5">
      <button type="button" role="tab" aria-selected="true" aria-controls="mvMain" data-v="field">Field</button><button type="button" role="tab" aria-selected="false" aria-controls="mvLists" data-v="lists">Lists</button><button type="button" role="tab" aria-selected="false" aria-controls="mvRail" data-v="detail">Detail</button>
    </div>
    <div class="mv-stage" id="mvStage" data-view="field">
      <section class="mv-panel" id="mvMain" aria-label="Every name, this snapshot">
        <div class="mv-ph">
          <div class="mv-seg" role="group" aria-label="Direction" id="mvDir"><button type="button" data-dir="up" aria-pressed="false">\u25b2 Up</button><button type="button" data-dir="down" aria-pressed="false">\u25bc Down</button></div>
          <button type="button" class="mv-tog" id="mvEarn" aria-pressed="false">Earnings soon</button>
          <label class="mv-sel"><span class="visually-hidden">Sector</span><select id="mvSector" aria-label="Sector"><option value="">All sectors</option></select></label>
          <button type="button" class="link" id="mvClear">Clear</button>
          <div class="r"><span class="mv-count" id="mvCount"></span><button type="button" class="mv-tog" id="mvFreeze" aria-pressed="false">Freeze</button></div>
        </div>
        <div class="mv-plot" id="mvPlot"></div>
        <div class="mv-foot"><div class="mv-lg" id="mvLegend"></div><span class="mv-fnote" id="mvFnote"></span></div>
      </section>
      <section class="mv-panel mv-lists" id="mvLists" aria-label="Largest moves">
        <div class="mv-lh"><div class="mv-seg" role="group" aria-label="List" id="mvListSeg"><button type="button" data-lv="names" aria-pressed="true">Names</button><button type="button" data-lv="sectors" aria-pressed="false">Sectors</button></div></div>
        <div class="mv-box mv-box-now">
          <div class="mv-bh"><h2 id="mvNowH">Large now, IV-days</h2><span class="note" id="mvNowNote"></span><button type="button" class="link" id="mvMore" aria-haspopup="dialog">Show more</button></div>
          <div class="mv-listbox" id="mvNow" role="group" aria-label="Largest moves in IV-days"></div>
        </div>
        <div class="mv-box mv-box-apart">
          <div class="mv-bh"><h2 id="mvApartH">Earnings within ${HORIZON_SESSIONS} sessions</h2><span class="note" id="mvApartNote"></span></div>
          <div class="mv-listbox" id="mvApart" role="group" aria-label="Largest moves among names reporting within ${HORIZON_SESSIONS} sessions"></div>
        </div>
        <div class="mv-box mv-box-sec" id="mvSecBox" hidden>
          <div class="mv-bh"><h2>Sectors</h2><span class="note" id="mvSecNote"></span><button type="button" class="link" id="mvSecMore" aria-haspopup="dialog">Show all</button></div>
          <p class="mv-sline">Each sector&#39;s median move, and its names beyond 2 IV-days.</p>
          <div class="mv-sh" aria-hidden="true"><span>Sector</span><span>Median</span><span>Beyond 2</span></div>
          <div class="mv-listbox" id="mvSec" role="group" aria-label="Sectors by median move in IV-days"></div>
        </div>
      </section>
      <section class="mv-panel mv-rail" id="mvRail" aria-label="Selected name"></section>
    </div>
  </div>
  <dialog class="mv-dlg" id="mvMoreDlg" aria-labelledby="mvMoreT"><div class="dg"><h2 id="mvMoreT"></h2><p id="mvMoreP"></p><div class="mv-grid3" id="mvMoreG"></div><div class="x"><button type="button" class="link" id="mvMoreX">Close</button></div></div></dialog>
  <dialog class="mv-dlg" id="mvSecDlg" aria-labelledby="mvSecT"><div class="dg"><h2 id="mvSecT"></h2><p id="mvSecP"></p><div class="mv-secg" id="mvSecG"></div><div class="x"><button type="button" class="link" id="mvSecX">Close</button></div></div></dialog>
  <dialog class="mv-dlg" id="mvInfoDlg" aria-labelledby="mvInfoT"><div class="dg"><h2 id="mvInfoT">How to read this page</h2><div class="body" id="mvInfoB"></div><div class="x"><button type="button" class="link" id="mvInfoX">Close</button></div></div></dialog>
`,
  });
}

export function flows2Page({ username = "" } = {}) {
  return flowsDocument({
    title: "Flows 2",
    description: "The session on one screen: whole-session premium, the tide, volatility, sectors, alerts, movers, the brief, ideas and what reports next; and a Levels view of each board name against its dealer crossing.",
    active: "flows2",
    username,
    chrome: false,
    styles: ["/assets/css/flows2.css"],
    scripts: ["/assets/js/flows2.js"],
    body: `
  <p class="visually-hidden" id="f2Status" role="status">Loading the session\u2026</p>
  <div class="f2" id="f2">
    <div class="f2-title" data-fx-hero>
      <h1 id="fxTitle">Now</h1>
      <div class="f2-stamp" id="f2Stamp"></div>
      <div class="f2-views" role="tablist" aria-label="View" id="f2Views"><button type="button" role="tab" aria-selected="true" data-view="now">Now</button><button type="button" role="tab" aria-selected="false" data-view="levels">Levels</button></div>
    </div>
    <div class="f2-seg" role="tablist" aria-label="Panels" id="f2Seg">
      <button type="button" role="tab" aria-selected="true" data-v="a">Session</button><button type="button" role="tab" aria-selected="false" data-v="b">Flow</button><button type="button" role="tab" aria-selected="false" data-v="c">Ahead</button>
    </div>
    <div class="f2-grid" id="f2Grid" data-view="a">
      <section class="f2-pane" data-a="hero" aria-labelledby="f2heroT"><div class="f2-ph"><h2 id="f2heroT">Session premium</h2><span class="f2-ps" id="f2heroS">Every option dollar the feed reports for the session</span></div><div class="f2-pb" id="f2hero"></div></section>
      <section class="f2-pane" data-a="tide" aria-labelledby="f2tideT"><div class="f2-ph"><h2 id="f2tideT">Tide</h2><span class="f2-ps" id="f2tideS">The feed's running net call premium less net put premium</span></div><div class="f2-pb" id="f2tide"></div></section>
      <section class="f2-pane" data-a="vol" aria-labelledby="f2volT"><div class="f2-ph"><h2 id="f2volT">Volatility</h2><span class="f2-ps" id="f2volS">Implied volatility across the screened names</span></div><div class="f2-pb" id="f2vol"></div></section>
      <section class="f2-pane" data-a="map" aria-labelledby="f2mapT"><div class="f2-ph"><h2 id="f2mapT">Sectors</h2><span class="f2-ps" id="f2mapS">Net option premium by sector</span></div><div class="f2-pb" id="f2map"></div></section>
      <section class="f2-pane" data-a="sig" aria-labelledby="f2sigT"><div class="f2-ph"><h2 id="f2sigT">Alerts</h2><span class="f2-ps" id="f2sigS">An alert is a short window of trading the feed flagged as unusual</span></div><div class="f2-pb" id="f2sig"></div></section>
      <section class="f2-pane" data-a="mov" aria-labelledby="f2movT"><div class="f2-ph"><h2 id="f2movT">Movers</h2><span class="f2-ps" id="f2movS">Largest price changes among screened names</span></div><div class="f2-pb" id="f2mov"></div></section>
      <section class="f2-pane" data-a="brief" aria-labelledby="f2briefT"><div class="f2-ph"><h2 id="f2briefT">Brief</h2><span class="f2-ps" id="f2briefS">What the session measured</span></div><div class="f2-pb" id="f2brief"></div></section>
      <section class="f2-pane" data-a="news" aria-labelledby="f2newsT"><div class="f2-ph"><h2 id="f2newsT">Ideas</h2><span class="f2-ps" id="f2newsS">The engine's lead structure by name</span><span class="f2-tabs" id="f2NewsTabs" role="group" aria-label="Ideas or news"><button type="button" data-p="ideas" aria-pressed="true">Ideas</button><button type="button" data-p="news" aria-pressed="false">News</button></span></div><div class="f2-pb" id="f2ideas"></div><div class="f2-pb" id="f2news" hidden></div></section>
      <section class="f2-pane" data-a="next" aria-labelledby="f2nextT"><div class="f2-ph"><h2 id="f2nextT">Reporting next</h2><span class="f2-ps" id="f2nextS">Earnings ahead</span></div><div class="f2-pb" id="f2next"></div></section>
    </div>
    <div class="f2-lv" id="f2Lv" hidden>
      <section class="f2-pane" data-a="lmap" aria-labelledby="f2lmapT"><div class="f2-ph"><h2 id="f2lmapT">Crossing map</h2><span class="f2-ps">Each board name: its strike-sum crossing against price, by score</span></div><div class="f2-pb" id="f2lmap"></div></section>
      <section class="f2-pane" data-a="lst" aria-labelledby="f2lstT"><div class="f2-ph"><h2 id="f2lstT">Dealer gamma</h2><span class="f2-ps">On the feed's convention: dealers long calls, short puts</span></div><div class="f2-pb" id="f2lst"></div></section>
      <section class="f2-pane" data-a="lnear" aria-labelledby="f2lnearT"><div class="f2-ph"><h2 id="f2lnearT">Closest to the crossing</h2><span class="f2-ps">Smallest distance first</span></div><div class="f2-pb" id="f2lnear"></div></section>
      <section class="f2-pane" data-a="lshort" aria-labelledby="f2lshortT"><div class="f2-ph"><h2 id="f2lshortT">Short gamma, widest move</h2><span class="f2-ps">Dealers short gamma, by implied move</span></div><div class="f2-pb" id="f2lshort"></div></section>
    </div>
  </div>
`,
  });
}

export function rotationPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Rotation",
    description: "Each fund's price, or its option flow, against the other funds: how far it sits from its own norm and how fast that gap is moving.",
    active: "rotation",
    username,
    chrome: false,
    styles: ["/assets/css/flows-rotation.css"],
    scripts: ["/assets/js/flows-rotation.js"],
    body: `
  <p class="visually-hidden" id="rtStatus" role="status">Loading the stored closes\u2026</p>
  <div class="rt" id="rt">
    <div class="rt-title" data-fx-hero>
      <h1 id="fxTitle">Rotation</h1>
      <div class="rt-stamp" id="rtStamp"></div>
      <div class="rt-chips"><span class="rt-chip">Funds vs each other \u00b7 not a forecast</span></div>
      <button type="button" class="rt-ibtn" id="rtInfoBtn" aria-label="How to read this page" aria-haspopup="dialog">${glyph("info")}</button>
    </div>
    <div class="rt-seg3" role="tablist" aria-label="Panels" id="rtSeg3">
      <button type="button" role="tab" aria-selected="true" aria-controls="rtMain" data-v="plane">Plane</button><button type="button" role="tab" aria-selected="false" aria-controls="rtList" data-v="funds">Funds</button><button type="button" role="tab" aria-selected="false" aria-controls="rtCard" data-v="detail">Detail</button>
    </div>
    <div class="rt-stage" id="rtStage" data-view="plane">
      <section class="rt-panel rt-main" id="rtMain" aria-label="The plane">
        <div class="rt-ph">
          <div class="rt-ctl"><span id="rtLensL">Lens</span><div class="rt-seg" role="group" aria-labelledby="rtLensL" id="rtLens"><button type="button" data-lens="prices" aria-pressed="true">Prices</button><button type="button" data-lens="flows" aria-pressed="false" disabled title="Flows: loading the stored flow">Flows</button></div></div>
          <div class="rt-ctl"><span id="rtNormL">Norm</span><div class="rt-seg" role="group" aria-labelledby="rtNormL" id="rtNorm"></div></div>
          <div class="rt-ctl"><span id="rtVelL">Velocity</span><div class="rt-seg" role="group" aria-labelledby="rtVelL" id="rtVel"></div></div>
          <div class="rt-ctl rt-wk"><span id="rtWkL">Week</span><button type="button" class="rt-step" id="rtPrev" aria-label="Earlier week">\u2039</button><input type="range" id="rtWeek" min="0" max="0" value="0" aria-labelledby="rtWkL"><button type="button" class="rt-step" id="rtNext" aria-label="Later week">\u203a</button><span class="rt-wkt" id="rtWkT"></span></div>
        </div>
        <div class="rt-plot" id="rtPlot"></div>
        <div class="rt-foot" id="rtFoot"></div>
      </section>
      <section class="rt-panel rt-list" id="rtList" aria-label="Funds"></section>
      <section class="rt-panel rt-card" id="rtCard" aria-label="Selected fund" aria-live="polite"></section>
    </div>
  </div>
  <dialog class="rt-dlg" id="rtInfoDlg" aria-labelledby="rtInfoT"><div class="dg"><h2 id="rtInfoT">How to read this page</h2><div class="body" id="rtInfoB"></div><div class="x"><button type="button" class="link" id="rtInfoX">Close</button></div></div></dialog>
`,
  });
}

export function waterfallPage({ username = "", push = false } = {}) {
  const bell = push === true;
  return flowsDocument({
    title: "Waterfall",
    description: "Option prints with the shape of informed buying, scored by a stated rule the moment they print.",
    active: "waterfall",
    username,
    chrome: false,
    styles: ["/assets/css/flows-waterfall.css"],
    scripts: ["/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-waterfall.js"],
    body: `
  <p class="visually-hidden" id="wfStatus" role="status">Connecting to the prints…</p>
  <div class="wf" id="wf">
    <div class="wf-title" data-fx-hero>
      <h1 id="fxTitle">Waterfall</h1>
      <span class="wf-sub">Option prints scored as they print</span>
      <div class="wf-stamp" id="wfStamp"><span class="wf-dot" data-state="pending" aria-hidden="true"></span><span id="wfStampT">Connecting</span></div>
    </div>
    <dl class="wf-strip" id="wfStrip">
      <div class="wf-k"><dt><span class="wf-kl">Prints read</span><span class="wf-ks" aria-hidden="true">Read</span></dt><dd id="wfRead">—</dd></div>
      <div class="wf-k"><dt><span class="wf-kl">Passed every gate</span><span class="wf-ks" aria-hidden="true">Passed</span></dt><dd id="wfPass">—</dd></div>
      <div class="wf-k"><dt><span class="wf-kl">Flagged</span><span class="wf-ks" aria-hidden="true">Flagged</span></dt><dd id="wfFlag">—</dd></div>
      <div class="wf-k"><dt><span class="wf-kl">Strong</span><span class="wf-ks" aria-hidden="true">Strong</span></dt><dd id="wfStrong">—</dd></div>
      <div class="wf-k"><dt><span class="wf-kl">Clusters</span><span class="wf-ks" aria-hidden="true">Clusters</span></dt><dd id="wfClu">—</dd></div>
      <div class="wf-k"><dt><span class="wf-kl">Behind the print</span><span class="wf-ks" aria-hidden="true">Behind</span></dt><dd id="wfLag">—</dd></div>
    </dl>
    <div class="wf-seg3" id="wfSeg3"></div>
    <div class="wf-stage" id="wfStage" data-view="prints">
      <section class="ui-card ui-mod wf-main" id="wfMain" aria-labelledby="wfMainT">
        <header class="ui-mod-h wf-ph">
          <h2 class="ui-mod-t" id="wfMainT">Prints</h2>
          <div class="wf-ctl" id="wfLevel"></div>
          <div class="wf-ctl" id="wfRight"></div>
          <label class="wf-find"><span class="visually-hidden">Show one ticker</span><input id="wfFind" type="search" placeholder="Ticker" autocomplete="off" spellcheck="false" maxlength="10" inputmode="text"></label>
        </header>
        <section class="wf-live" id="wfLive" data-state="pending" aria-labelledby="wfLiveT">
          <span class="wf-live-g" aria-hidden="true">${glyph("neuron")}</span>
          <div class="wf-live-b">
            <div class="wf-live-h"><h3 class="wf-live-t" id="wfLiveT">Neuron live read</h3><span class="wf-live-at" id="wfLiveAt"><i aria-hidden="true"></i><span>Waiting for the first read</span></span></div>
            <p class="wf-live-x" id="wfLiveX">The Neuron reads the windows the feed flags every five minutes in the session and writes what it sees here.</p>
          </div>
          <button type="button" class="wf-btn wf-live-more" id="wfLiveMore" aria-haspopup="dialog" disabled>Reads</button>
        </section>
        <div class="wf-held" id="wfHeld" hidden><button type="button" class="wf-held-b" id="wfResume"></button></div>
        <div class="wf-cols" aria-hidden="true"><span>Time</span><span>Contract</span><span class="n">Premium</span><span class="n">Size</span><span class="n">Vol ÷ OI</span><span>Score</span></div>
        <ol class="wf-list" id="wfList" aria-labelledby="wfMainT"></ol>
        <div class="wf-empty" id="wfEmpty" hidden></div>
        <div class="wf-footrow"><div class="wf-foot" id="wfFoot"></div><div class="wf-tools">
      <button type="button" class="wf-ibtn" id="wfPastBtn" aria-label="Past sessions" aria-haspopup="dialog" title="Past sessions">${glyph("cal")}</button>${bell ? `
      <button type="button" class="wf-ibtn" id="wfPushBtn" aria-label="Notifications" aria-haspopup="dialog" title="Notifications">${glyph("bell")}</button>` : ""}
      <button type="button" class="wf-ibtn" id="wfInfoBtn" aria-label="How a print is scored" aria-haspopup="dialog" title="How a print is scored">${glyph("info")}</button>
        </div></div>
      </section>
      <section class="ui-card ui-mod wf-aside" id="wfAside" aria-labelledby="wfAsideT">
        <header class="ui-mod-h wf-ph"><h2 class="ui-mod-t visually-hidden" id="wfAsideT">The session</h2><div class="wf-ctl" id="wfTabs"></div></header>
        <div class="wf-nns" id="wfNotes"></div>
        <div class="wf-clu" id="wfClusters" hidden></div>
        <div class="wf-fun" id="wfFunnel" hidden></div>
        <div class="wf-rec" id="wfRecord" hidden></div>
      </section>
      <section class="ui-card ui-mod wf-card" id="wfCard" aria-labelledby="wfCardT">
        <header class="ui-mod-h wf-ph"><h2 class="ui-mod-t" id="wfCardT">The print</h2></header>
        <div class="wf-detail" id="wfDetail" aria-live="polite"></div>
      </section>
    </div>
  </div>
  <dialog class="wf-dlg" id="wfInfoDlg" aria-labelledby="wfInfoT"><div class="dg"><h2 id="wfInfoT">How a print is scored</h2><div class="body" id="wfInfoB"></div><div class="x"><button type="button" class="link" id="wfInfoX">Close</button></div></div></dialog>
  <dialog class="wf-dlg" id="wfLiveDlg" aria-labelledby="wfLiveDlgT"><div class="dg"><h2 id="wfLiveDlgT">The Neuron's reads this session</h2><ol class="wf-lives" id="wfLiveList"></ol><div class="x"><button type="button" class="link" id="wfLiveDlgX">Close</button></div></div></dialog>
  <dialog class="wf-dlg wf-past" id="wfPastDlg" aria-labelledby="wfPastT"><div class="dg"><h2 id="wfPastT">Past sessions</h2><div class="wf-pb" id="wfPastB"><p class="wf-pmsg" role="status">Reading the kept sessions…</p></div><div class="x"><button type="button" class="link" id="wfPastCsv" disabled>Download CSV</button><button type="button" class="link" id="wfPastX">Close</button></div></div></dialog>
  <i hidden data-defer="fall-past" data-src="${v("/assets/js/flows-export.js")}" data-css="${v("/assets/css/flows-waterfall-past.css")}"></i>
  <i hidden data-defer="fall-past" data-src="${v("/assets/js/flows-waterfall-past.js")}"></i>${bell ? `
  <dialog class="wf-dlg wf-push" id="wfPushDlg" aria-labelledby="wfPushT"><div class="dg"><h2 id="wfPushT">Notifications</h2><div class="body"><p class="wf-pmsg" id="wfPushMsg" role="status">Reading this device.</p><p>When a cluster turns strong in the session, this device is told its ticker, side, score, premium and time in TRT. The message is encrypted for this device and passes through its browser's push service.</p></div><div class="x"><button type="button" class="link" id="wfPushRetry" hidden>Try again</button><button type="button" class="link" id="wfPushOn" hidden>Turn on</button><button type="button" class="link" id="wfPushOff" hidden>Turn off</button><button type="button" class="link" id="wfPushTest" hidden>Send a test</button><button type="button" class="link" id="wfPushX">Close</button></div></div></dialog>
  <i hidden data-defer="fall-push" data-src="${v("/assets/js/flows-waterfall-push.js")}"></i>` : ""}
`,
  });
}

export function flowlabPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Flow Lab",
    description: FLOWLAB_DESCRIPTION,
    active: "flowlab",
    username,
    chrome: false,
    styles: FLOWLAB_STYLES,
    scripts: FLOWLAB_SCRIPTS,
    body: flowlabBody(glyph),
  });
}

export function ledgerPage({ username = "", live = false } = {}) {
  const deferred = live ? `<i hidden data-defer="ledger-live" data-src="${v("/assets/js/flows-rt.js")}" data-css="${v("/assets/css/flows-sfc-live.css")}"></i>
  <i hidden data-defer="ledger-live" data-src="${v("/assets/js/flows-ledger.bundle.js")}"></i>
  <i hidden data-defer="ledger-live" data-src="${v("/assets/js/flows-sfc-live.js")}"></i>` : "";
  return flowsDocument({
    title: "Premium ledger",
    description: LEDGER_DESCRIPTION,
    active: "ledger",
    username,
    chrome: false,
    styles: LEDGER_STYLES,
    scripts: LEDGER_SCRIPTS,
    body: ledgerBody(glyph, deferred),
  });
}

export function macroPage({ username = "", live = false } = {}) {
  return flowsDocument({
    title: "Macro",
    description: MACRO_DESCRIPTION,
    active: "macro",
    username,
    chrome: false,
    chart: true,
    styles: MACRO_STYLES,
    scripts: MACRO_SCRIPTS,
    body: macroBody(glyph, { live }) + `
  <i hidden data-defer="macro-charts" data-src="${v(MACRO_DEFER)}"></i>`,
  });
}

export function positioningPage({ username = "", now = Date.now() } = {}) {
  return flowsDocument({
    title: "Positioning",
    description: POSITIONING_DESCRIPTION,
    active: "positioning",
    username,
    chrome: false,
    styles: POSITIONING_STYLES,
    scripts: POSITIONING_SCRIPTS,
    body: positioningBody(glyph, sessionCalendar(now)),
  });
}

export function unusualPage({ username = "", owner = false } = {}) {
  return `${head("Flows — Unusual activity", "Windows of option activity the feed flagged, and contracts carrying volume far above their own open interest.", [...FEEDS_CSS, "/assets/css/flows-net.css"])}
${shell("Unusual", "unusual", username, `${feedHead("ua", "Unusual")}
  <p class="visually-hidden" id="uaStatus" role="status">Loading the feed…</p>
  <div class="fd-about" id="uaAbout" hidden>
    <p class="flows-lede">The timeline is the feed&#39;s own flow alerts: windows of activity the
    feed&#39;s rules flagged, each carrying a stated span, a size, a premium and the feed&#39;s
    sweep flag. A window aggregates its executions and the selection is the feed&#39;s, not the
    market&#39;s, so a window is not a trade. Beneath it sit contracts whose volume counter stands
    far above the open interest beside it. A counter, not a trade: the feed reports a total for
    each strike with no size, no time and no execution price, and this endpoint carries no as-of
    date, so the counter is stamped with when it was read and nothing more. Nothing here says who
    traded, or why.</p>
    <p>A dash where a feed flag belongs means the feed did not carry that flag on the window,
    which is not the same fact as the flag being off.</p>
  </div>
  <div class="fd-chips" id="uaChips"></div>
  <div class="fd-filters" id="uaFilters" role="group" aria-label="Narrow the page"></div>
  <p class="visually-hidden" id="uaFilterNote" role="status"></p>
${feedTabs([["network", "Network", "uaNetCard"], ["timeline", "Timeline", "uaTimelineCard"], ["names", "Names", "uaNamesCard"], ["urgency", "Urgency", "uaUrgencyCard"], ["voi", "Vol/OI", "uaFeedCard"], ["surprise", "Surprise", "uaSurpriseCard"]])}
  <div class="fd-stage" id="fdStage" data-view="network">
  <section class="ui-card ui-mod ui-enter fn-card fd-mod" id="uaNetCard" aria-labelledby="uaNetCardT" data-tab="network" data-free>
    <header class="ui-mod-h"><h2 class="ui-mod-t" id="uaNetCardT">Flow network</h2><span class="ui-mod-sp"></span></header>
    <div class="fn-host is-slot" id="uaNet"></div>
    <i hidden data-defer="net" data-src="${v("/assets/js/flows-net.js")}"></i>
    <i hidden data-defer="netmap" data-src="${v("/assets/js/flows-net-map.js")}" data-css="${v("/assets/css/flows-net-map.css")}"></i>
  </section>
${feedModule("uaTimelineCard", "Timeline", `<div class="fd-body" id="uaTimeline"></div>`, { tab: "timeline" })}
${feedModule("uaNamesCard", "Names", `<div class="fd-body" id="uaNames"></div>`, { tab: "names" })}
${feedModule("uaUrgencyCard", "Urgency", `<div class="fd-body" id="uaUrgency"></div>`, { tab: "urgency" })}
${feedModule("uaFeedCard", "Volume over OI", `<div class="fd-body" id="uaFeed"></div>`, { tab: "voi" })}
${feedModule("uaSurpriseCard", "Surprise", `<div class="fd-body" id="uaSurprise"></div>`, { tab: "surprise" })}
  </div>
  <i hidden data-defer="flow-below" data-src="${v("/assets/js/flows-unusual-below.js")}"></i>
`, { chrome: false })}
${UI_CHART_SCRIPTS}
<script src="${v("/assets/js/flows-fresh.js")}" defer></script>
<script src="${v("/assets/js/flows-rt.js")}" defer></script>
<script src="${v("/assets/js/flows-feed-os.js")}" defer></script>
<script src="${v("/assets/js/flows-unusual.js")}" defer></script>
</body>
</html>`;
}

export function tickerPage({ username = "", scenes = false, privateLens = false, research = false, design = false, bars = false, now = Date.now() } = {}) {
  return flowsDocument({
    title: "Ticker",
    description: "One name's options dossier: price against the priced move, the Neuron verdict with priced structures, and the dealer book, volatility, flow and positioning behind it.",
    active: "ticker", chart: true, first: "ticker",
    username,
    chrome: false,
    styles: ["/assets/css/flows-ticker.css", "/assets/css/flows-nn.css", "/assets/css/flows-index.css"],
    scripts: ["/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-quant-read.bundle.js", "/assets/js/flows-ticker-glance.js", "/assets/js/flows-ticker.js", "/assets/js/flows-index.js"],
    body: `
  <i hidden data-defer="nn-orb" data-src="${v("/assets/js/flows-nn-orb.js")}"></i>
  <i hidden id="ftCal" data-sessions="${sessionCalendar(now).join(",")}" data-past="${pastSessions(now).join(",")}"></i>
  <div class="visually-hidden ft-status" id="ftStatus" role="status">Loading the name…</div>
  <div class="ft-glance" id="ftGlance" data-glance="off">
  <section class="ft-hero is-loading" id="ftHero" data-fx-hero aria-labelledby="ftHeroT"><div class="ft-hero-in">
    <div class="ft-id">
      <div class="ft-name"><h1 class="ft-t" id="ftHeroT" data-fx-title></h1><span class="ft-sub" id="ftHeroSub"></span><span class="ft-flags" id="ftHeroFlags"></span></div>
      <div class="ft-px" id="ftPx"></div>
      <div class="ft-last" id="ftLast" hidden></div>
      <span class="ft-asof" id="ftAsOf"></span>
      <div class="ft-chips" id="ftChips"></div>
    </div>
    <div class="ft-hc" id="ftHc"></div>
  </div></section>
  <section class="ft-strip nn-host" data-nn="off" id="ftStrip" aria-label="Neuron verdict" hidden></section>
  <div class="ft-gmain" id="ftGMain">
    <section class="ft-gchart" aria-labelledby="ftGChartT">
      <div class="ft-gchart-h"><h2 id="ftGChartT">Price, levels and the month ahead</h2><span id="ftGTabs"></span><span class="ft-sp"></span>${bars ? `<span class="ft-gbars-ctl" id="ftGBarsCtl" hidden></span>` : ""}<span id="ftGRange"></span><span id="ftGReset"></span></div>
      <div class="ft-glance-chart" id="ftGlanceChart" role="tabpanel"></div>
      <div class="ft-gsurf" id="ftGSurf" role="tabpanel" hidden></div>${research ? `
      <div class="ft-response" id="ftGResponse" role="tabpanel" aria-labelledby="ftTabResponse" hidden></div>` : ""}
    </section>
    <section class="ft-rail nn-host" data-nn="off" id="ftReadRail" aria-labelledby="ftReadRailT" hidden></section>
  </div>
  <div class="ft-glance-cards" id="ftGlanceCards"></div>
  <nav class="ft-dock" id="ftDock" aria-label="Open in place"></nav>
  </div>
  <section class="ui-card ft-verdict nn-host" data-nn="off" id="ftVerdict" aria-labelledby="ftVerdictT" hidden></section>
  ${INDEX_NAV}
  <h2 class="ft-dive" id="ftDive" hidden>Dive</h2>
  <div class="ft-grid" id="ftGrid" hidden></div>
  <section class="ft-picker" id="ftPicker" aria-labelledby="ftPickerT" hidden></section>
  <div id="ftCopy" hidden>
    <p data-k="fc-unread">The run did not request this read for the name.</p>
    <p data-k="fc-failed">The feed call failed, so nothing was measured.</p>
    <p data-k="fc-refused">The feed refused the call for this plan.</p>
    <p data-k="fc-malformed">The feed answered with a body that is not the confirmed shape.</p>
    <p data-k="fc-empty">The feed answered with no rows: measured and empty.</p>
    <p data-k="fc-not-session">The feed dated these rows to a different session.</p>
    <p data-k="fc-short-history">Fewer sessions of history than the statistic needs.</p>
    <p data-k="fc-deadline">The run passed its deadline before reaching this name.</p>
    <p data-k="fc-shed">Dropped to keep the payload under its byte cap.</p>
    <p data-k="fc-outside-band">No level fell inside the band around spot.</p>
    <p data-k="fc-no-contracts">No contract gained open interest to follow.</p>
    <p data-k="fc-truncated">The read hit the feed&#39;s row ceiling before reaching the session open.</p>
    <p data-k="fc-not_read">This run did not spend the call for this name.</p>
    <p data-k="fc-absent">The feed row did not carry this field.</p>
    <p data-k="fc-too_few">Not enough observations for the statistic.</p>
    <p data-k="fc-plan_gated">The feed refused the route for this plan.</p>
    <p data-k="fc-unreadable">The read failed or came back malformed.</p>
    <p data-k="fc-stale">The value is older than its freshness limit.</p>
    <p data-k="wh-unknown" data-w="Unknown">No listed security answers to this symbol.</p>
    <p data-k="wh-gated" data-w="Gated">It reports inside the earnings gate, so this session built no card.</p>
    <p data-k="wh-retired" data-w="Retired">Its card aged out of coverage.</p>
    <p data-k="wh-not-covered" data-w="Not covered">Outside this session&#39;s coverage, and not in the nightly screen.</p>
    <p data-k="wh-store" data-w="Unavailable">The store could not be read. Reload to try again.</p>
    <p data-k="wh-throttled" data-w="Throttled">Too many market data reads in the last minute. Try again shortly.</p>
    <p data-k="wh-pending" data-w="Pending">Publishes with tonight&#39;s run.</p>
    <p data-k="legacy-vo">This card was built before the volatility and quality readings became gauges, so they are withheld rather than redrawn under a meaning they did not have.</p>
  </div>
  <i hidden data-defer="movelab" data-src="${v("/assets/js/flows-ticker-movelab.js")}" id="ftMoveLab"></i>
  <i hidden data-defer="network" data-src="${v("/assets/js/flows-ticker-network.js")}" data-css="${v("/assets/css/flows-ticker-network.css")}" id="ftNetwork"></i>
  <i hidden data-defer="volmap" data-src="${v("/assets/js/flows-ticker-volmap.js")}" data-css="${v("/assets/css/flows-ticker-volmap.css")}" id="ftVolMap"></i>
  <i hidden data-defer="live" data-src="${v("/assets/js/flows-ticker-live.js")}" id="ftLive"></i>${bars ? `
  <i hidden data-defer="bars" data-src="${v("/assets/js/flows-bars-ind.js")}" data-css="${v("/assets/css/flows-bars.css")}"></i>
  <i hidden data-defer="bars" data-src="${v("/assets/js/flows-bars.js")}" id="ftBars"></i>` : ""}${research ? `
  <i hidden data-defer="response" data-src="${v("/assets/js/flows-research-model.bundle.js")}" data-css="${v("/assets/css/flows-ticker-response.css")}"></i>
  <i hidden data-defer="response" data-src="${v("/assets/js/flows-ticker-response.js")}" id="ftResponse"></i>` : ""}${privateLens ? `
  <i hidden data-defer="private" data-src="${v("/assets/js/flows-ticker-private.js")}" data-css="${v("/assets/css/flows-ticker-private.css")}" id="ftPrivate"></i>` : ""}${scenes ? `
  <i hidden data-defer="surface" data-src="${v("/assets/js/flows-quant-lsv.bundle.js")}"></i>
  <i hidden data-defer="surface" data-src="${v("/assets/js/flows-ticker-surface.js")}" id="ftSurface"></i>` : ""}${design ? `
  <i hidden data-defer="fin" data-src="${v("/assets/js/flows-ticker-fin.js")}" data-css="${v("/assets/css/flows-ticker-fin.css")}" id="ftFin"></i>` : ""}
`,
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

export function politicalPage({ username = "", layers = false } = {}) {
  return flowsDocument({
    title: "Political",
    description: "The stocks politicians disclosed buying and selling, with the range each filing stated, how many people filed, and the delay since the trade.",
    active: "political",
    username,
    chrome: false,
    styles: ["/assets/css/flows-political.css"],
    scripts: ["/assets/js/flows-political.js"],
    body: `
  <p class="visually-hidden" id="plStatus" role="status">Loading the disclosure window\u2026</p>
  <div class="pl" id="pl">
    <div class="pl-title" data-fx-hero>
      <h1 id="fxTitle">Political</h1>
      <div class="pl-stamp" id="plStamp"></div>
      <div class="pl-chips" id="plChips"><span class="pl-chip warn">Ranges, not amounts</span><span class="pl-chip mut opt"><span class="l">Not advice \u00b7 not positions</span><span class="s">Not advice</span></span><span class="pl-chip mut" title="The feed carries no party per filing, so no party split is shown or inferred.">No party in feed</span>${layers ? '<a class="pl-chip" id="plPosChip" href="/flows/positioning/">Positioning</a>' : ""}</div>
      <button type="button" class="pl-ibtn" id="plInfoBtn" aria-label="How to read this page" aria-haspopup="dialog">${glyph("info")}</button>
    </div>
    <p class="pl-note" id="plNote" hidden></p>
    <div class="pl-seg5" role="tablist" aria-label="Panels" id="plSeg5">
      <button type="button" role="tab" aria-selected="true" aria-controls="plMain" data-v="stocks">Stocks</button><button type="button" role="tab" aria-selected="false" aria-controls="plFeed" data-v="feed">Filings</button><button type="button" role="tab" aria-selected="false" aria-controls="plRail" data-v="detail">Detail</button>
    </div>
    <div class="pl-stage" id="plStage" data-view="stocks">
      <section class="pl-panel" id="plMain" aria-label="Stocks by disclosed net position">
        <div class="pl-ph">
          <div class="pl-seg" role="tablist" aria-label="Show stocks that are" id="plTabs"></div>
          <div class="r">
            <div class="pl-seg sm" role="group" aria-label="View" id="plViewSeg"><button type="button" data-view="map" aria-pressed="true">Map</button><button type="button" data-view="list" aria-pressed="false">List</button></div>
            <div class="pl-seg sm" role="group" aria-label="Tile size" id="plSizeSeg"><button type="button" data-size="usd" aria-pressed="true">Dollars</button><button type="button" data-size="fil" aria-pressed="false">Filers</button></div>${layers ? '<div class="pl-seg sm" role="group" aria-label="Layer" id="plLayerSeg"><button type="button" data-layer="none" aria-pressed="true">None</button><button type="button" data-layer="late" aria-pressed="false">Late</button><button type="button" data-layer="unusual" aria-pressed="false">Unusual</button><button type="button" data-layer="money" aria-pressed="false">Money</button></div>' : ""}
          </div>
        </div>
        <div class="pl-map" id="plMap" role="group" aria-label="Treemap of stocks. Arrow keys move, Enter opens the ticker page."></div>
        <div class="pl-listview" id="plListView">
          <div class="pl-bh pl-cols"><span aria-hidden="true">#</span><span aria-hidden="true">Stock</span><span aria-hidden="true" id="plAxis">Net, \u221a scale, low to high</span><button type="button" class="r" data-sort="net" aria-pressed="true">Net est.</button><button type="button" class="r" data-sort="filers" aria-pressed="false">Filers</button><span class="r hide-m hide-s" aria-hidden="true" style="text-align:right">B/S</span><button type="button" class="hide-m" data-sort="lag" aria-pressed="false">Still blind</button><span class="hide-m hide-s" aria-hidden="true">Flows card</span></div>
          <div class="pl-listbox" id="plList" role="listbox" aria-label="Stocks"></div>
        </div>
        <button type="button" class="pl-selbar" id="plSelbar" aria-label="Open detail for the selected stock"></button>
        <div class="pl-foot"><div class="pl-lg" id="plLegend"></div><span class="pl-fnote" id="plFnote"></span><span class="pl-acts"><button type="button" class="link q" id="plFundBtn" aria-pressed="false"></button><button type="button" class="link" id="plAllBtn" aria-haspopup="dialog"></button></span></div>
      </section>
      <section class="pl-panel" id="plFeed" aria-label="Newest filings">
        <div class="pl-ph"><h2>Newest filings, all stocks</h2><span class="note" id="plFeedNote"></span></div>
        <div class="pl-listbox" id="plFeedList" role="group" aria-label="Newest filings that name a stock"></div>
        <div class="pl-foot"><span class="pl-fnote" id="plFeedFoot"></span><span class="pl-acts"><button type="button" class="link" id="plFeedAll" aria-haspopup="dialog"></button></span></div>
      </section>
      <section class="pl-panel pl-rail" id="plRail" aria-label="Selected stock"></section>
    </div>
  </div>
  <dialog class="pl-dlg" id="plAllDlg" aria-labelledby="plAllT"><div class="dg"><h2 id="plAllT">All stocks</h2><p id="plAllP"></p><div class="pl-grid3" id="plAllG"></div><div class="x"><button type="button" class="link" id="plAllX">Close</button></div></div></dialog>
  <dialog class="pl-dlg" id="plFeedDlg" aria-labelledby="plFeedT"><div class="dg"><h2 id="plFeedT">All filings</h2><p id="plFeedP"></p><ul class="pl-tl" id="plFeedL"></ul><div class="x"><button type="button" class="link" id="plFeedX">Close</button></div></div></dialog>
  <dialog class="pl-dlg" id="plInfoDlg" aria-labelledby="plInfoT"><div class="dg"><h2 id="plInfoT">How to read this page</h2><div class="body" id="plInfoB"></div><div class="x"><button type="button" class="link" id="plInfoX">Close</button></div></div></dialog>
`,
  });
}
export function strategyPage({ username = "" } = {}) {
  return flowsDocument({
    title: "Strategy",
    description: "Price any listed option structure on the smile, with the same engine as the server.",
    active: "strategy", username, chrome: false, chart: true,
    styles: ["/assets/css/flows-tools.css"],
    scripts: ["/assets/js/flows-quant.bundle.js", "/assets/js/flows-strategy.js"],
    body: `
  <div class="tl" id="sgMain">
    <header class="tl-hero" id="sgHero" data-fx-hero>
      <div class="tl-id">
        <h1 class="tl-t"><span id="sgTitle" data-fx-title>Strategy</span><span class="tl-sub" id="sgSub"></span></h1>
        <div class="tl-px" id="sgPx"></div>
      </div>
      <form class="tl-find" id="sgEntry" role="search" autocomplete="off" action="/flows/strategy/" method="get">
        <label class="visually-hidden" for="sgTicker">Symbol</label>
        ${glyph("search")}
        <input id="sgTicker" name="t" type="text" inputmode="latin" autocapitalize="characters" autocorrect="off"
               spellcheck="false" placeholder="Symbol" enterkeyhint="go">
        <button type="submit" class="sg-load">Load</button>
      </form>
    </header>
    <p class="visually-hidden" id="sgStatus" role="status">Enter a symbol to begin.</p>
    <section class="ui-card tl-build" id="sgPick" aria-labelledby="sgPickH" hidden>
      <h2 class="visually-hidden" id="sgPickH">Structure and expiry</h2>
    </section>
    <div class="ui-grid tl-grid" id="sgGrid"></div>
  </div>
  <section id="sgRefusePanel" hidden aria-labelledby="sgRefuseH">
    <h2 id="sgRefuseH">What this page will not tell you</h2>
    <dl class="sg-refuse">
      <dt>Buying power reduction</dt>
      <dd>Refused. It is a broker&#39;s number, not the market&#39;s: the same short put reduces buying power by
        different amounts at two brokers on the same afternoon, and by different amounts again in a
        portfolio-margin account. Nothing in the feed&#39;s specification mentions buying power, margin or
        collateral anywhere in its 28,755 lines. The capital shown here is the maximum loss of a defined-risk
        position, or the exchange&#39;s Reg-T minimum formula for an uncovered one, and it is labelled as such.</dd>
      <dt>Conditional value at risk</dt>
      <dd>Published only under the real-world law. A tail expectation is an average over a distribution; this page
        takes it over the GARCH law the name&#39;s card publishes, at expiry, and prints nothing when no card
        carries one. It never takes a tail over the risk-neutral density, which prices risk rather than
        forecasting it.</dd>
      <dt>Beta-weighted delta</dt>
      <dd>Published, with its terms stated. It is not delta times beta. It is delta &#215; beta &#215; (this
        stock&#39;s price &#247; the index&#39;s price), so it needs a reference index and that index&#39;s live
        price, and it is a different number against a different index. When either is missing the reading is an
        em dash, never a zero.</dd>
      <dt>A share leg</dt>
      <dd>Offered. A covered call and a collar carry 100 shares per lot, valued at spot, so their payoff and their
        capital include the stock.</dd>
    </dl>
    <p>The expiry line is model-free. At expiry an option is worth its intrinsic value, so the solid line is
      arithmetic on the strikes, the premiums and the underlying: no volatility, no interest rate, no dividend
      and no distribution. The maximum profit, the maximum loss and the breakevens are read off that line and are
      exact to the quotes they were built from. A position with unbounded loss reports unbounded rather than a
      large number, because there is no number there to report.</p>
    <p>The today line re-prices every leg on this expiry&#39;s fitted smile with Black-76 against a put-call parity
      forward, so the dividend is implied by the book rather than assumed, and the rate is the card&#39;s. It
      holds the smile sticky in moneyness as spot moves. It is least accurate where the smile is extrapolated,
      beyond the last quoted strike, and it is only as good as the fit grade beside it.</p>
    <p>Options can lose their entire premium, and a short call&#39;s loss has no upper bound. This is a
      calculator, not advice.</p>
  </section>
  <div id="sgCopy" hidden>
      <p data-k="ctx-dash">An em dash for beta means the feed has none, never a beta of zero.</p>
      <p data-k="ctx-earn">A contract that outlives an earnings report is a different trade at the same premium.</p>
      <p data-k="about">Pick a name and a structure; the engine chooses each strike by delta on this expiry&#39;s fitted smile and prices the position exactly as the server does. Drag a strike and everything re-prices in the page.</p>
      <p data-k="struct">Twenty-two structures from the engine&#39;s catalogue. Each chooses its expiry inside its own window of days to expiry and its strikes by forward delta on the fitted smile, snapped to a listed, two-sided strike.</p>
      <p data-k="struct-risk">A tile marked with the slashed shield sells an option no other leg of it covers. Its capital is the exchange&#39;s Reg-T formula rather than a maximum loss, its grade is capped at 2, and a short call among its legs can lose without limit.</p>
      <p data-k="struct-picks">Numbered tiles are the engine&#39;s own ranking on this expiry, by expected value under the real-world law per dollar of capital, among structures graded at least 1.</p>
      <p data-k="struct-nopick">The engine ranked nothing on this expiry, so no tile is numbered.</p>
      <p data-k="exp">Each chip is one listed expiry, with its calendar days to expiry from the session and a bar for how many contracts it lists. Chips inside the structure&#39;s window are underlined. The book is read one expiry at a time.</p>
      <p data-k="exp-oi">The list came from open interest rather than the session&#39;s activity, so no expiry carries its contract count.</p>
      <p data-k="payoff">Profit and loss per lot against the underlying. The white line is the payoff at expiry; the blue line is the position&#39;s value today on the fitted smile.</p>
      <p data-k="payoff-exact">The expiry line is model-free and it is exact: at expiry an option is worth its intrinsic value, so nothing on that line needs a volatility, a rate or a distribution. Profit is above the zero rule and loss below it; the sign is carried by position, never by colour alone, and the green columns mark where the position ends in profit.</p>
      <p data-k="payoff-today">The today line re-prices every leg on the fitted smile with Black-76 against a put-call parity forward, holding the smile sticky in moneyness as spot moves. It is least accurate where the smile is extrapolated, beyond the last quoted strike.</p>
      <p data-k="payoff-pu">The position is net long calls, so its profit rises without limit as the underlying rises. There is no number there, so none is printed.</p>
      <p data-k="payoff-lu">The position is net short calls. A share has no upper bound, so neither does this loss, which is why it is reported as unbounded and not as a large number.</p>
      <p data-k="payoff-put">A share cannot trade below zero, so this loss is bounded: the &#39;unlimited downside&#39; often said of a naked short put is not what the arithmetic says.</p>
      <p data-k="payoff-drag">Drag a strike handle, or focus it and use the arrow keys, to move a leg to the next listed strike with a two-sided quote. Everything on the page re-prices in the browser, with the same engine code the server runs.</p>
      <p data-k="odds">The chance the position ends in profit at expiry, under the market&#39;s own risk-neutral density read off the smile (implied) and under the real-world law simulated from this name&#39;s GARCH model (real world). The gap between them is the edge the position carries if the model is right.</p>
      <p data-k="odds-ev">Discounted expectation of the payoff under each law, less the position&#39;s cost at the chosen basis, per lot. Under the implied density a position bought at its model value is worth zero by construction, so a negative implied EV is the spread you pay to trade.</p>
      <p data-k="odds-grade">The weakest of five parts: the smile fit, the legs&#39; liquidity, the real-world model, whether the edge keeps its sign under three laws, and how an earnings date inside the expiry is handled.</p>
      <p data-k="greeks">Dollar greeks of the whole position per lot, from Black-Scholes at each leg&#39;s own smile volatility with the carry the parity forward implies. Theta and charm are per calendar day.</p>
      <p data-k="greeks-bw">Withheld. It needs the position delta, this name&#39;s beta and a live price for the reference index, and at least one of those is absent. It is NOT delta times beta, so there is no cheaper version of it to print instead.</p>
      <p data-k="greeks-ror">Expected value under the real-world law divided by the capital the position ties up: the engine&#39;s own ranking key.</p>
      <p data-k="scen">Profit and loss per lot if spot moves by a multiple of the expiry&#39;s at-the-money sigma, at four points in time, with implied volatility shifted in parallel by the control above.</p>
      <p data-k="scen-method">Every cell re-prices every leg on the fitted smile, sticky in moneyness, at the chosen basis. The ringed cell is today at spot with volatility unchanged, which equals the today line at spot.</p>
      <p data-k="legs">One row per leg. Buy and Sell switch a leg&#39;s side, the stepper sets how many contracts, and editing any of these turns the structure into a custom position.</p>
      <p data-k="legs-mid">Halfway between bid and ask; no one is obliged to trade there</p>
      <p data-k="legs-fill">Mid plus a quarter of the spread, the engine&#39;s execution assumption</p>
      <p data-k="legs-nat">The ask on every buy and the bid on every sell: what crossing the spread costs</p>
      <p data-k="no-legs">No listed strikes on {d} reach the deltas a {s} is built from.</p>
      <p data-k="why-jade">These strikes no longer make a jade lizard: the credit does not cover the call spread&#39;s width, so the position carries upside risk the structure exists to remove.</p>
      <p data-k="why-quote">A leg has no two-sided quote on the book the engine read, so the position has no mid to price from.</p>
      <p data-k="ctx">every reading on this page is measured from. Re-loading the symbol re-reads it; picking another expiry does not, because a second read per pick would spend a shared feed quota to re-learn a number the page already holds and can date.</p>
      <p data-k="exp-q">{n} of {m} contracts read at {d} carry a two-sided quote. Strike handles snap only to those.</p>
      <p data-k="exp-cut">{w} of this expiry is CUT OFF: the provider caps a page at {n} contracts and this page reads {p} of them per side, so strikes beyond those are not listed here at all.</p>
      <p data-k="exp-off">the provider returned belonged to a different expiry or option type and were dropped, so treat the strike list as incomplete.</p>
      <p data-k="no-back">No listed expiry sits in a {s}&#39;s back-month window behind {d}.</p>
      <p data-k="st-fail">Nothing below was read — this is the request failing, not the market being quiet.</p>
      <p data-k="st-list">the expiry list did not come back, so there is nothing to pick from. The price above was read; this one request was not.</p>
      <p data-k="st-none">was read and lists no option expiries. That is a reading about the name, not a failure of this page.</p>
      <p data-k="st-book">Nothing is priced because nothing was read, which is not the same as this expiry being empty.</p>
      <p data-k="no-q">The engine bundle did not load, so nothing on the smile can be computed in this page.</p>
      <p data-k="no-fit">No smile could be fitted to this expiry&#39;s quotes, so no leg can be priced on it.</p>
      <p data-k="bad-read">did not come back. Nothing here is computed from a partial position.</p>
      <p data-k="bad-gone">is no longer listed at that expiry. The contract was read for and is not in the book, so remove the leg.</p>
      <p data-k="bad-quote">A position with one unpriced leg has an unknown cost, not a smaller one.</p>
      <p data-k="law-none">no card with a GARCH law is published for {t} this session, so there is no real-world distribution to take a probability over</p>
      <p data-k="pts">Profit and loss at expiry at each turning point; between two rows it is a straight line.</p>
      <p data-k="bad-sym">That is not a symbol this page accepts: one to ten characters, starting with a letter.</p>
      <p data-k="empty">No symbol yet. Enter one above and the lab reads its option book, fits the smile and prices the structure you pick on it.</p>
      <p data-k="legs-link">A link to this page carries the legs as contracts with signed quantities and never their prices: a quote is a fact about a moment, and a link opened tomorrow re-reads the book.</p>
  </div>`,
  });
}

export const FLOWS_SPRITE = SPRITE;

export function statusPage({ username = "" } = {}) {
  const wait = `<p class="st-miss">Reading…</p>`;
  const later = `<p class="st-miss">Loads when this tab opens.</p>`;
  const dlg = (id, title, parts) => `
    <dialog class="st-dlg" id="${id}Dlg" aria-labelledby="${id}DT">
      <header class="st-dh"><h2 id="${id}DT">${title}</h2><button type="button" class="st-x" data-close>Close</button></header>
      <div class="st-db">${parts.map(([pid, ptitle]) => `
        <section class="st-dsec" aria-labelledby="${pid}T"><h3 id="${pid}T">${ptitle}<span class="st-asof" id="${pid}Asof"></span></h3><div id="${pid}">${later}</div></section>`).join("")}
      </div>
    </dialog>`;
  const card = (id, title, short, body, parts, host = id) => `
    <section class="ui-card st-card" id="${id}Card" data-short="${short}" aria-labelledby="${id}T">
      <header class="st-ch"><h2 id="${id}T">${title}</h2><span class="st-asof" id="${host}Asof"></span>${parts.length ? `<button type="button" class="st-more" data-dlg="${id}Dlg" aria-haspopup="dialog" aria-label="Details, ${title}">Details</button>` : ""}</header>
      <div class="st-cb" id="${host}">${wait}</div>
    </section>${parts.length ? dlg(id, title, parts) : ""}`;
  const tile = (id, label) => `
    <div class="st-tile" id="${id}"><span class="st-tile-l">${label}</span><span class="st-tile-v">—</span><span class="st-tile-s">Reading…</span></div>`;
  const panel = (view, hidden, cards) => `
  <div class="st-panel" id="stPanel-${view}" role="tabpanel" aria-labelledby="stTab-${view}" data-view="${view}"${hidden ? " hidden" : ""}>
    <div class="st-grid st-grid-${view}">${cards}
    </div>
  </div>`;
  return flowsDocument({
    title: "Status",
    description: "Owner view of site health, capacity against the plan, feed latency and data coverage, read from routes the site already serves.",
    active: "status", chrome: false, username,
    styles: ["/assets/css/flows-status.css"],
    scripts: ["/assets/js/flows-status.js"],
    body: `
  <div id="stMain" class="st">
  <header class="st-title" data-fx-hero>
    <h1 id="fxTitle">Status</h1>
    ${brandMark(null)}
    <p class="st-stamp" id="stMeta"></p>
    <div class="st-act"><p class="st-note" id="stNote" role="status">Reading the status…</p><button type="button" class="st-again" id="stAgain">Read again</button></div>
  </header>
  <div class="st-ready"><p id="stReady" role="status">Reading readiness…</p><button type="button" class="st-more" id="stWhy" data-dlg="stReadyDlg" aria-haspopup="dialog" hidden>Blockers</button></div>
  <dialog class="st-dlg" id="stReadyDlg" aria-labelledby="stReadyDT"><header class="st-dh"><h2 id="stReadyDT">Readiness blockers</h2><button type="button" class="st-x" data-close>Close</button></header><div class="st-db" id="stReadyBody"></div></dialog>
  <div class="st-tiles" id="stTiles" role="group" aria-label="Headline figures">${tile("stTilePx", "Prices")}${tile("stTileFl", "Flagged alerts")}${tile("stTileUw", "Feed calls today")}${tile("stTileAi", "Model neurons today")}
  </div>
  <div class="st-tabs" id="stTabs"></div>
  <div class="st-sub" id="stSub"></div>
  <div class="st-stage">${panel("health", false, `
${card("hEng", "Engines", "Engines", wait, [["stEng", "Engine detail"]])}
${card("hRail", "Real-time rail", "Rail", wait, [["stRail", "Rail detail"]])}
${card("hNight", "Nightly run", "Nightly", wait, [["stNight", "Nightly stage ledger"]])}
${card("hSw", "Switches", "Switches", wait, [["stSw", "All switches"]])}`)}${panel("capacity", true, `
${card("cVendor", "Feed API", "Feed", later, [["stConsumers", "Feed calls by consumer"], ["stMix", "Nightly calls by operation"]])}
${card("cAi", "Model day", "Model", later, [["stAi", "Model spend by model"], ["stOutcomes", "Model outcomes"]])}
${card("cPlat", "Platform meters", "Platform", later, [["stMeters", "All meters"]])}
${card("cLimits", "Limits enforced", "Limits", later, [["stLimits", "Limits enforced today"], ["stPlan", "Plan lines and sources"]])}`)}${panel("latency", true, `
${card("lFeeds", "Feed latency now", "Feeds", later, [["stFeeds", "Feed latency, per topic"]])}
${card("lSession", "Through the session", "Session", later, [["stSessionTbl", "Quote age, every pass"]], "stSession")}
${card("lStored", "Stored feeds", "Stored", later, [["stStored", "Stored feeds"]])}
${card("lTime", "Timing and socket", "Timing", later, [["stTiming", "Engines' timing"], ["stSocket", "Socket upstream"], ["stBrowser", "This browser"]])}`)}${panel("coverage", true, `
${card("kStore", "Payload store", "Store", later, [["stCover", "Every stored key"]])}
${card("kNight", "Nightly coverage", "Coverage", later, [])}
${card("kDeep", "Deepening rotation", "Rotation", later, [["stDeep", "Deepening rotation"]])}`)}
  </div>
  <i hidden data-defer="status-panels" data-src="${v("/assets/js/flows-chart.js")}"></i>
  <i hidden data-defer="status-panels" data-src="${v("/assets/js/flows-status-latency.js")}"></i>
  <i hidden data-defer="status-panels" data-src="${v("/assets/js/flows-status-capacity.js")}"></i>
  <i hidden data-defer="status-panels" data-src="${v("/assets/js/flows-status-coverage.js")}"></i>
  </div>`,
  });
}

export function flowsDocument({
  title = "Flows", description = "", active = "", username = "", body = "", scripts = [], styles = [], chrome = true, chart = false, first = "",
} = {}) {
  const t = escapeHTML(String(title));
  return `${head("Flows — " + t, escapeHTML(String(description)), styles, first)}
${shell(t, String(active), username, String(body), { chrome })}
${chart ? UI_CHART_SCRIPTS : UI_SCRIPT}
${scripts.map((src) => `<script src="${v(String(src))}" defer></script>`).join("\n")}
</body>
</html>`;
}

export function atlasPage({ username = "", access = {} } = {}) {
  return flowsDocument({
    title: "All pages",
    description: "Find current market, options, and research tools in Flows.",
    active: "atlas",
    username,
    chrome: false,
    styles: ["/assets/css/flows-v2-atlas.css"],
    body: flowsV2AtlasBody(access),
  });
}

const ORACLE_MODES = Object.freeze(["on", "quiet"]);

const SIDE_BODY = '<body class="flows-body has-rail"';

export function sideShell(html, cookie) {
  const text = String(html);
  const kept = /(?:^|;\s*)fx_side=([01])\s*(?:;|$)/.exec(String(cookie || ""));
  if (!kept || text.split(SIDE_BODY).length !== 2) return text;
  return text.replace(SIDE_BODY, () => '<body class="flows-body has-rail ' + (kept[1] === "1" ? "has-side-open" : "is-side-collapsed") + '"');
}

const RAIL_PINNED = /(?:^|;\s*)fn_rail=pin\s*(?:;|$)/;
const RAIL_TITLE = '<span class="fx-side-t">Flows</span>';
const RAIL_PIN = '<button type="button" class="fx-pin" id="fxPin" aria-pressed="false" aria-label="Keep the navigation open" title="Keep the navigation open"><svg class="ui-g" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9.2 4h5.6l-.9 5.6 3.4 3.5v1.7H6.7v-1.7l3.4-3.5z"/><path d="M12 14.8v5.7"/></svg></button>';

export function railShell(html, cookie) {
  if (typeof html !== "string" || !html.includes(' data-design="2"') || html.includes('id="fxPin"') || html.split(RAIL_TITLE).length !== 2) return html;
  const pinned = RAIL_PINNED.test(String(cookie || ""));
  const out = html.replace(RAIL_TITLE, () => RAIL_TITLE + (pinned ? RAIL_PIN.replace('aria-pressed="false"', 'aria-pressed="true"') : RAIL_PIN));
  return pinned ? out.replace(' data-design="2"', () => ' data-design="2" data-rail="pin"') : out;
}

const DESIGN_BODY = /<body class="flows-body[^"]*"/;
const DESIGN_SHEET = `<link rel="stylesheet" href="${v("/assets/css/flows-d2.css")}">\n<link rel="stylesheet" href="${v("/assets/css/flows-g2.css")}">\n<link rel="stylesheet" href="${v("/assets/css/flows-glass.css")}">\n<link rel="stylesheet" href="${v("/assets/css/flows-lux-glass.css")}">\n<link rel="stylesheet" href="${v("/assets/css/flows-lux.css")}">\n`;
const LUX_CSS = Object.freeze({
  home: `<link rel="stylesheet" href="${v("/assets/css/flows-lux-home.css")}">\n`,
  name: `<link rel="stylesheet" href="${v("/assets/css/flows-lux-name.css")}">\n`,
  market: `<link rel="stylesheet" href="${v("/assets/css/flows-lux-market.css")}">\n`,
  board: `<link rel="stylesheet" href="${v("/assets/css/flows-lux-board.css")}">\n`,
  macro: `<link rel="stylesheet" href="${v("/assets/css/flows-lux-macro.css")}">\n`,
  tools: `<link rel="stylesheet" href="${v("/assets/css/flows-lux-tools.css")}">\n`,
});
const LUX_SHEETS = Object.freeze({
  overview: LUX_CSS.home, ticker: LUX_CSS.name, market: LUX_CSS.market, long: LUX_CSS.board, short: LUX_CSS.board, watch: LUX_CSS.board,
  macro: LUX_CSS.macro, rotation: LUX_CSS.macro, positioning: LUX_CSS.macro, events: LUX_CSS.macro, political: LUX_CSS.macro,
  moves: LUX_CSS.tools, flowlab: LUX_CSS.tools, ledger: LUX_CSS.tools, waterfall: LUX_CSS.tools, desk: LUX_CSS.tools, strategy: LUX_CSS.tools,
  flows2: LUX_CSS.tools, now: LUX_CSS.tools, network: LUX_CSS.tools, status: LUX_CSS.tools, atlas: LUX_CSS.tools,
});
const LUX_SCRIPT = `<script src="${v("/assets/js/flows-lux.js")}" defer></script>\n<script src="${v("/assets/js/flows-lux-table.js")}" defer></script>`;
const LUX_HOME = `\n<script src="${v("/assets/js/flows-lux-home.js")}" defer></script>`;
const FLOOR_MAP = `<i hidden data-defer="floor"`;
const LUX_FLOOR = `<i hidden data-defer="floor" data-src="${v("/assets/js/flows-lux-floor.js")}"></i>\n  `;
const LUX_NAME = `\n<script src="${v("/assets/js/flows-lux-name.js")}" defer></script>`;
const LUX_MARKET = `\n<script src="${v("/assets/js/flows-lux-market.js")}" defer></script>`;
const LUX_BOARD = `\n<script src="${v("/assets/js/flows-lux-board.js")}" defer></script>`;
const LUX_MACRO = `\n<script src="${v("/assets/js/flows-lux-macro.js")}" defer></script>`;
const LUX_PAGE = Object.freeze({ overview: LUX_HOME, ticker: LUX_NAME, market: LUX_MARKET, macro: LUX_MACRO, long: LUX_BOARD, short: LUX_BOARD, watch: LUX_BOARD });

export const DESIGN_PAGES = Object.freeze([
  "flows2", "overview", "long", "short", "watch", "market", "events", "moves", "rotation", "political", "positioning", "ledger",
  "macro", "flowlab", "ticker", "status", "atlas", "network", "now", "strategy", "desk", "waterfall", "login", "doc",
]);

export function designPageOf(html) {
  const text = String(html);
  const shell = / data-flows-page="([a-z0-9-]*)"/.exec(text);
  if (shell) return shell[1];
  if (text.includes('<main class="flows-auth"')) return "login";
  if (text.includes('<main class="fx-doc"')) return "doc";
  return "";
}

const DESIGN_OPEN = /<body class="flows-body[^>]*>/;
const DESIGN_GROUND = `<canvas class="fx-ground" id="fxGround" aria-hidden="true" data-src="${v("/assets/js/flows-glass.js")}"></canvas>`;
const DOOR_SHEET = `<link rel="stylesheet" href="${v("/assets/css/flows-door.css")}">\n</head>`;
const DOOR_BOOT = `<script src="${v("/assets/js/flows-door.js")}" defer></script>\n</body>`;
const DESIGN_BOOT = `<script src="${v("/assets/js/flows-glass.js")}" defer></script>\n</body>`;

export function designOpen(html) {
  const page = designPageOf(html);
  return page === "login" || (page === "doc" && !String(html).includes("<section"));
}

export function designShell(html, on) {
  if (on !== true || typeof html !== "string" || html.includes(' data-design="2"')) return html;
  if (html.split("</head>").length !== 2 || !DESIGN_BODY.test(html) || !DESIGN_PAGES.includes(designPageOf(html))) return html;
  const marked = html.replace("</head>", () => DESIGN_SHEET + (LUX_SHEETS[designPageOf(html)] || "") + "</head>").replace(DESIGN_BODY, (m) => m + ' data-design="2" data-lux="1"').replace(UI_SCRIPT, () => UI_SCRIPT + "\n" + LUX_SCRIPT + (LUX_PAGE[designPageOf(html)] || ""))
    .replace(FLOOR_MAP, () => LUX_FLOOR + FLOOR_MAP)
    .replace('id="ftGlance" data-glance="off"', 'id="ftGlance" data-glance="on"');
  if (marked.split("</body>").length !== 2 || !DESIGN_OPEN.test(marked)) return marked;
  const open = designOpen(html), door = open || html.includes('class="fx-door"');
  const lit = marked.replace(DESIGN_OPEN, (m) => m + "\n" + DESIGN_GROUND + (open ? "\n" + doorCanvas : "")).replace("</body>", () => (open ? DOOR_FOOT + "\n" : "") + DESIGN_BOOT);
  return door ? lit.replace("</head>", () => DOOR_SHEET).replace("</body>", () => DOOR_BOOT) : lit;
}

const SNOW_GLYPH = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M8 1.5v13M2.4 4.75l11.2 6.5M13.6 4.75 2.4 11.25M8 3.9 6.5 2.6M8 3.9l1.5-1.3M8 12.1l-1.5 1.3M8 12.1l1.5 1.3"/></svg>';
const SNOW_CANVAS = `<canvas class="fx-snow" id="fxSnow" aria-hidden="true" data-src="${v("/assets/js/flows-snow-worker.js")}"></canvas>`;
const SNOW_BOOT = `<script src="${v("/assets/js/flows-snow.js")}" defer></script>\n</body>`;
const SNOW_BUTTON = `<button type="button" class="fx-snow-b" id="fxSnowB" aria-pressed="true" aria-label="Snow" title="Snow" hidden>${SNOW_GLYPH}</button>`;
const SNOW_BRAND = /(<(a|span) class="ff-brand"[^]*?<\/\2>)(\s*<div class="fx-who">)/;
const SNOW_OPEN = /<body class="flows-body[^>]*>/;

export function snowShell(html, on) {
  if (on !== true || typeof html !== "string" || !html.includes(' data-design="2"') || html.includes('id="fxSnow"') || html.split("</body>").length !== 2) return html;
  return html
    .replace(SNOW_OPEN, (m) => m + "\n" + SNOW_CANVAS)
    .replace(SNOW_BRAND, (m, brand, tag, who) => `<div class="fx-brand-r">${brand}${SNOW_BUTTON}</div>${who}`)
    .replace("</body>", () => SNOW_BOOT);
}

export function oracleShell(html, mode, slug) {
  if (typeof html !== "string" || !ORACLE_MODES.includes(mode) || !html.includes('id="fxBar"')) return html;
  const page = escapeHTML(String(slug || "overview"));
  const hostEl = `<div id="fxOracle" class="orc" hidden data-state="calm" data-page="${page}" data-oracle="${mode}"></div>`;
  const slot = `<i hidden data-defer="oracle" data-src="${v("/assets/js/flows-oracle-core.js")}" data-css="${v("/assets/css/flows-oracle.css")} ${v("/assets/css/flows-nn.css")}"></i>${html.includes('data-defer="nn-orb"') ? "" : `
<i hidden data-defer="nn-orb" data-src="${v("/assets/js/flows-nn-orb.js")}"></i>`}
<i hidden data-defer="oracle" data-src="${v("/assets/js/flows-oracle.js")}"></i>
<script src="${v("/assets/js/flows-oracle-boot.js")}" defer></script>`;
  const close = "\n</header>";
  const barEnd = html.indexOf(close, html.indexOf('id="fxBar"'));
  let out = barEnd === -1
    ? html.replace("</body>", () => hostEl + "\n" + slot + "\n</body>")
    : (html.slice(0, barEnd + close.length) + "\n" + hostEl + html.slice(barEnd + close.length)).replace("</body>", () => slot + "\n</body>");
  const end = out.indexOf(close, out.indexOf('id="fxBar"'));
  if (end !== -1 && !out.includes('id="orcSlot"')) out = out.slice(0, end) + '\n  <span class="orc-slot" id="orcSlot" aria-hidden="true"></span>' + out.slice(end);
  if (page === "overview") {
    out = out.replace('<p class="visually-hidden" id="flowsStatus"', () => '<div class="orc-strip" id="orcHome" data-state="idle" style="min-height:40px"></div>\n  <p class="visually-hidden" id="flowsStatus"');
  }
  if (page === "unusual") {
    out = out.replace('<section class="ui-card ui-mod ui-enter fn-card" id="uaNetCard"', () => '<div class="orc-band" id="orcBand" style="min-height:40px"></div>\n  <section class="ui-card ui-mod ui-enter fn-card" id="uaNetCard"');
  }
  return out;
}

const ASSET_SCRIPT = `<script src="${v("/assets/js/flows-asset.js")}" defer></script>`;

export function assetShell(html, on) {
  if (typeof html !== "string" || on !== true || !html.includes(UI_SCRIPT) || html.includes(ASSET_SCRIPT)) return html;
  return html.replace(UI_SCRIPT, () => UI_SCRIPT + "\n" + ASSET_SCRIPT);
}

const POSITIONING_NAV_ANCHOR = '\n    </div>\n    <p class="rail-group" id="railTools">';
const POSITIONING_NAV_ITEM = `<a href="/flows/positioning/" data-pos-nav>${glyph("stack")}<span class="rail-label">Positioning</span></a>`;

export function positioningNav(html, on, slug) {
  if (typeof html !== "string" || on !== true || slug === "positioning") return html;
  if (html.includes("data-pos-nav") || !html.includes(POSITIONING_NAV_ANCHOR)) return html;
  return html.replace(POSITIONING_NAV_ANCHOR, () => "\n      " + POSITIONING_NAV_ITEM + POSITIONING_NAV_ANCHOR);
}

const FALL_NAV_ANCHOR = '\n    </div>\n    <p class="rail-group" id="railBoards">';
const FALL_NAV_ITEM = `<a href="/flows/waterfall/" data-fall-nav>${glyph("unusual")}<span class="rail-label">Waterfall</span></a>`;

export function fallNav(html, on, slug) {
  if (typeof html !== "string" || on !== true || slug === "waterfall") return html;
  if (html.includes("data-fall-nav") || !html.includes(FALL_NAV_ANCHOR)) return html;
  return html.replace(FALL_NAV_ANCHOR, () => "\n      " + FALL_NAV_ITEM + FALL_NAV_ANCHOR);
}

export const FLOWS_PAGES = {
  atlasPage,
  loginPage, aboutPage, overviewPage, sidePage, watchPage, marketPage, networkPage, nowPage, deskPage,
  politicalPage, positioningPage,
  tickerPage, unusualPage, movesPage, rotationPage, flows2Page, flowlabPage, ledgerPage, macroPage, statusPage, eventsPage, strategyPage, waterfallPage, ASSET_VERSION,
};

