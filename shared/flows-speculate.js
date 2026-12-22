export const SPECULATION_FILE = "/assets/data/flows-speculation.json";
export const SPECULATION_TYPE = "application/speculationrules+json";

export const PREPARED = Object.freeze([
  "/flows/", "/flows/long/", "/flows/short/", "/flows/watch/", "/flows/market/", "/flows/macro/", "/flows/events/",
  "/flows/moves/", "/flows/positioning/", "/flows/political/", "/flows/rotation/", "/flows/ledger/",
]);
export const NAMED = Object.freeze(["/flows/ticker/*"]);
export const SITE = Object.freeze(["/", "/lab/*", "/articles/*"]);
export const FETCHED = Object.freeze(["/flows/ticker/*", "/flows/strategy/*", "/flows/desk/*", "/flows/flowlab/*", "/flows/waterfall/*", ...SITE]);

const where = (paths) => ({ and: [{ href_matches: [...paths] }, { not: { selector_matches: "[target], [download]" } }] });

export const speculationRules = () => ({
  prerender: [
    { tag: "page", where: where(PREPARED), eagerness: "moderate" },
    { tag: "name", where: where(NAMED), eagerness: "conservative" },
  ],
  prefetch: [{ tag: "document", where: where(FETCHED), eagerness: "moderate" }],
});

export const speculationText = () => JSON.stringify(speculationRules(), null, 2) + "\n";
export const speculateOn = (env) => String((env && env.FLOWS_SPECULATE) || "").trim().toLowerCase() === "on";
export const siteAhead = (path) => SITE.some((p) => (p.endsWith("*") ? path.startsWith(p.slice(0, -1)) : path === p));
export const speculationHeader = (version) => `"${SPECULATION_FILE}?v=${version}"`;
