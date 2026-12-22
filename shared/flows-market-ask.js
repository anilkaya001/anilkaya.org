import { parseReading } from "./flows-reading.js";
import { heldThemes } from "./flows-market-themes.js";
import { marketFallback, marketMenu } from "./flows-market-reading.js";

export const MARKET_ASK = Object.freeze({ maxTokens: 200, temperature: 0, reply: 1200, points: 2 });

const list = (v) => (Array.isArray(v) ? v : []);
const word = (v) => (typeof v === "string" ? v : v === null || v === undefined ? "none" : typeof v).slice(0, 60);

export function vetMarket(reply, dossier, { themes = null } = {}) {
  const held = themes || heldThemes(dossier), none = (why, detail = "") => ({ ok: false, reading: null, why, detail });
  if (!held.length) return none("theme", "nothing is held");
  if (typeof reply === "string" && reply.length > MARKET_ASK.reply) return none("long", reply.length + " characters");
  const said = typeof reply === "string" ? parseReading(reply) : reply;
  if (!said || typeof said !== "object" || Array.isArray(said)) return none("json");
  const menu = marketMenu(dossier, held), lead = menu.leads.find((x) => x.code === said.lead), points = list(said.points), odd = points.find((k) => !menu.points.some((x) => x.code === k));
  if (!lead) return none("lead", word(said.lead));
  if (points.length !== MARKET_ASK.points) return none("points", points.length + " chosen");
  if (odd !== undefined) return none("points", word(odd));
  if (new Set(points).size < points.length) return none("points", "the same one twice");
  if (lead.against.length ? !lead.against.some((x) => x.code === said.against) : said.against !== null) return none("against", word(said.against));
  const first = held.find((t) => t.code === lead.code);
  return { ok: true, reading: marketFallback(dossier, [first, ...held.filter((t) => t !== first)], { points, against: said.against }), why: null, detail: "" };
}

const RULES = [
  "You edit the market reading of an options terminal, for a reader who knows markets.",
  "The site has measured the session and written every sentence below. Each is true. You write none of your own: you choose which of them make the strongest argument about the whole market.",
  "LEAD: the pattern that says most about this session. A pattern that held on few past closes says more than a common one.",
  "POINTS: exactly two pieces of evidence, the more telling first. The site adds the lead's own proof by itself, so choose pieces from other parts of the market that bear on the lead.",
  "AGAINST: from the lead's own list, the objection that weighs most against it. Null only when that list is empty.",
  "Reply with one JSON object of codes and nothing else: {\"lead\":\"code\",\"points\":[\"code\",\"code\"],\"against\":\"code\"}.",
].join("\n");

const SESSION = Object.freeze({ night: "finished", close: "finished, read live at the close", mid: "still open" });

export function marketPrompt(dossier, held = heldThemes(dossier)) {
  const menu = marketMenu(dossier, held), lines = ["THE SESSION is " + (SESSION[dossier.slot] || SESSION.night) + ".", "", "LEADS (code | sentence)"];
  for (const x of menu.leads) lines.push("  " + x.code + " | " + x.text + (x.often ? " " + x.often : ""), ...(x.against.length ? x.against.map((a) => "    against it: " + a.code + " | " + a.text) : ["    against it: nothing"]));
  lines.push("", "POINTS (code | sentence)", ...menu.points.map((x) => "  " + x.code + " | " + x.text));
  return { messages: [{ role: "system", content: RULES }, { role: "user", content: lines.join("\n") }], schema: marketSchema(menu), opts: { maxTokens: MARKET_ASK.maxTokens, temperature: MARKET_ASK.temperature } };
}

function marketSchema(menu) {
  const against = [...new Set(menu.leads.flatMap((x) => x.against.map((a) => a.code)))].sort();
  return { name: "market_choice", schema: {
    type: "object", additionalProperties: false, required: ["lead", "points", "against"],
    properties: {
      lead: { type: "string", enum: menu.leads.map((x) => x.code) },
      points: { type: "array", items: { type: "string", enum: menu.points.map((x) => x.code) }, minItems: MARKET_ASK.points, maxItems: MARKET_ASK.points },
      against: against.length ? { anyOf: [{ type: "string", enum: against }, { type: "null" }] } : { type: "null" },
    },
  } };
}
