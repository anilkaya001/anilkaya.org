import { dayOf, envelope, fact, figure, fin, kept, money, nothing, ofYear, pct, price, put, shortDay, signOf, str, strikeOf } from "./flows-ask-kit.js";
import { askable, defOf, placed } from "./flows-define.js";
import { formatFixed } from "./flows-display-round.js";
import { levelsOf, nameLook, smileLook, volLook } from "./flows-ask-names.js";

const channel = (key, field, sign) => (card) => { const V = card.panels && card.panels.variation, c = V && V.status === "ok" && V.channels && V.channels[key], v = c ? fin(c[field]) : null; return v === null ? null : { v: sign * v, text: money(sign * v, true) }; };
const level = (k, show) => (card) => { const v = levelsOf(card)[k]; return v === undefined ? null : { v, text: show(v) }; };
const shown = (look, key) => (card, c, d) => { const out = look(card, { ticker: c.ticker }, d), f = out.view && out.view.figures.find((x) => x.k === key); return !f || fin(f.value) === null ? null : { v: f.value, text: f.unit === "pct" ? pct(f.value) : f.unit === "pts" ? formatFixed(f.value, { dp: 1, shift: 2, plus: true }) + " points" : f.unit === "money" ? money(f.value, true) : formatFixed(f.value, { dp: 1, plus: true }) }; };
const scored = (k) => (card) => { const v = fin(card[k]); return v === null ? null : { v, text: formatFixed(v, { dp: 0, plus: k === "score" }) }; };

const OWN = Object.freeze({
  gex: (card) => { const v = fin(card.panels.levels && card.panels.levels.zeroGamma && card.panels.levels.zeroGamma.atSpot); return v === null ? null : { v, text: money(v, true) + " per 1%" }; },
  flip: level("flip", price), callWall: level("call", strikeOf), putWall: level("put", strikeOf), pain: level("pain", strikeOf),
  vanna: channel("vanna", "perSigma", -1), charm: channel("charm", "hedge", 1), gammaSd: channel("gamma", "perSigma", -1),
  skew: shown(smileLook, "skew"), atm: shown(smileLook, "atm"), fly: shown(smileLook, "fly"), rv: shown(volLook, "rv"), vrp: shown(volLook, "vrp"), model: shown(volLook, "model"), px: (card, c, d) => { const o = nameLook(card, { ticker: c.ticker }, d); return o.view ? { v: o.view.px, text: price(o.view.px) } : null; }, days: shown(nameLook, "days"),
  score: scored("score"), agr: scored("conviction"),
  ivrank: (card) => { const v = fin(card.panels.pricedMove && card.panels.pricedMove.ivRank); return v === null ? null : { v: 100 * v, text: formatFixed(100 * v, { dp: 0 }) + " of 100", rail: 100 * v }; },
});

export function defineLook(card, { ticker: t = "", key = "" } = {}, { universe = null, strips = null, cardX = null, quotes = null, now = null, today = null } = {}) {
  const d = defOf(key);
  if (!d) return nothing("That word is not one the site defines.");
  const see = d.see && defOf(d.see) ? d.see : key, at = str(universe && universe.generatedAt) || str(card && card.generatedAt), day = dayOf(universe && universe.sessionDate) || dayOf(card && card.sessionDate), ready = Boolean(card && card.panels), own = t && ready && Object.hasOwn(OWN, see) ? OWN[see](card, { ticker: t }, { universe, strips, cardX, quotes, now, today }) : null, p = placed(see, universe, t || null), text = own ? own.text : p && p.said, v = own ? own.v : p && p.value;
  const measured = defOf(see), about = see === key ? d.title : measured.title, facts = [fact("define/" + key, d.title + ": " + d.what + " " + d.how, "define", at, t ? [t] : [])], has = text !== null && text !== undefined && text !== "";
  if (t && has) facts.push(fact("define/" + key + "/" + t, t + "'s " + about.toLowerCase() + " was " + text + " in the session of " + shortDay(day) + (p && !own && p.pct !== null ? ", above " + p.pct + "% of " + p.n + " names" : "") + ".", own ? "card" : "universe", at, [t], [put(t, "own", text, about.toLowerCase(), { v, side: signOf(v) })]));
  const place = p && p.dist && p.pct !== null ? { pct: p.pct, n: p.n, dist: p.dist, v: kept(p.value) } : null;
  return { facts, used: facts.length, view: envelope("define", d.title, { at, session: day, live: false, t: t || null, sub: null, open: [], key, what: d.what, how: d.how,
    figures: t && has ? [figure(t + ", " + about.toLowerCase(), text, "text", { k: Object.hasOwn(measured, "see") ? null : see, note: p && p.year !== null && p.year !== undefined && !own ? ofYear(p.year) : place ? "above " + place.pct + "% of " + place.n + " names" : null, rail: own ? own.rail ?? null : p && p.year !== null && p.year !== undefined ? p.year : place ? place.pct : null })] : [],
    place, next: askable(key, t || null), note: t && !has && ready ? "No figure of its own is stored for " + t + "." : null, line: d.what }) };
}
