import { NAME, SPOT, WALLS, worth, crossed, curveOf, payOf, after, state } from "./view-world.mjs";
import { VIEW, viewCdf, viewPdf } from "../../shared/flows-quant-view.js";
import { optionSymbol } from "../../shared/flows-quotes.js";
import { audit } from "./design2-audit.mjs";

export const MINUS = "\u2212", DASH = "\u2014";
const near = (a, b, tol) => Math.abs(a - b) <= tol;
export const px = (v) => v.toFixed(2), strike = (v) => String(Number(v.toFixed(2)));
export const odds = (v) => (v >= 0.995 && v < 1 ? ">99%" : v > 0 && v < 0.005 ? "<1%" : Math.round(v * 100) + "%");
export const past = (law, x) => (x < law.lo ? -1 : x > law.hi ? 1 : 0);
export function bounded(law, x, up = false) {
  const side = past(law, x);
  if (!side) return odds(up ? 1 - law.cdf(x) : law.cdf(x));
  const tail = Math.ceil(100 * (side < 0 ? law.cdf(law.lo) : 1 - law.cdf(law.hi)));
  return (side < 0) !== up ? "<" + tail + "%" : ">" + (100 - tail) + "%";
}
const grouped = (legs) => legs.reduce((all, l) => { const last = all.at(-1); if (last && last[0].type === l.type) last.push(l); else all.push([l]); return all; }, []).map((g) => g.map((l) => (l.qty > 0 ? "+" : MINUS) + (Math.abs(l.qty) > 1 ? Math.abs(l.qty) + "\u00d7" : "") + l.K).join(", ") + (g[0].type === "C" ? " call" : " put") + (g.length > 1 ? "s" : "")).join(", ");
export const money = (v, signed = true) => (signed ? (v < 0 ? MINUS : v > 0 ? "+" : "") : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const DAY = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const RANKS = ["Nearest structure", "Second nearest", "Third nearest"];

export const texts = (page) => page.evaluate(() => {
  const $ = (id) => document.getElementById(id), all = (sel) => [...document.querySelectorAll(sel)], vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden", t = (id) => (vis($(id)) ? $(id).textContent : null), root = $("vwMain");
  const pairs = (sel) => Object.fromEntries(all(sel + " > div").map((d) => [d.querySelector("dt").textContent, [d.querySelector("dd").textContent, d.querySelector("dd").dataset.tone || ""]]));
  return {
    state: root.dataset.state, bare: root.hasAttribute("data-bare"), sum: t("vwSum"), say: all("#vwSay > span").filter((e) => !e.hidden).map((e) => e.textContent.replace(/\s+/g, " ").trim()), top: t("vwStageT"), px: t("vwPx"), note: t("vwNote"),
    head: t("vwCardH"), title: t("vwTitle"), fit: t("vwFit"), why: t("vwWhy"), retry: vis($("vwRetry")), at: $("vwAt").textContent, used: t("vwUsed"), guide: all("#vwGuide li").map((l) => l.textContent),
    legs: vis($("vwLegs")) ? all("#vwLegs tbody tr").map((r) => [r.children[0].textContent, r.children[1].textContent, r.children[2].textContent, [...r.children].findIndex((c) => c.classList.contains("is-used"))]) : [],
    facts: pairs("#vwFacts"), figs: vis($("vwFigs")) ? pairs("#vwFigs") : {}, stake: vis($("vwStakeBox")) ? [t("vwStakeV"), t("vwIf")] : null, stakeText: all("#vwStake svg text").map((e) => e.textContent), stakeSaid: ($("vwStake").querySelector("svg") || document.body).getAttribute("aria-label"),
    others: all("#vwOthers .vw-other").map((b) => [b.querySelector("span > b").textContent, b.querySelector("span > small").textContent, b.querySelector(".vw-of b").textContent, b.querySelector(".vw-of small").textContent]), othersT: (document.querySelector("#vwOthers h3") || { textContent: null }).textContent,
    lab: vis($("vwLab")) ? $("vwLab").getAttribute("href") : null, chips: all("#vwExps button").map((b) => [b.dataset.e, b.getAttribute("aria-checked"), b.textContent]), on: all('#vwExps [aria-checked="true"]').map((b) => b.dataset.e).join(),
    pressed: all("#vwPresets [aria-pressed=true]").map((b) => b.dataset.p), shut: all("#vwPresets button").filter((b) => b.disabled).map((b) => b.dataset.p),
    grips: all(".vw-h").map((b) => ({ text: b.querySelector("b").textContent, now: Number(b.getAttribute("aria-valuenow")), said: b.getAttribute("aria-valuetext"), hidden: b.hidden })),
    rows: vis($("vwTable")) ? [all("#vwRows thead th").map((c) => c.textContent), ...all("#vwRows tbody tr").map((r) => [...r.children].map((c) => c.textContent))] : null, rowsN: t("vwTableN"),
    trade: vis($("vwTrade")) ? [...$("vwTrade").children].map((e) => e.textContent) : null, url: location.search, canvas: $("vwCanvas").getAttribute("aria-label"), drawn: vis($("vwCanvas")), off: t("vwOff"), busy: $("vwCard").getAttribute("aria-busy"),
  };
});

const warp = (z, sL, sR, d) => ((sL + sR) * z + (sR - sL) * (Math.sqrt(z * z + d * d) - d)) / 2;
function meanMove(law, v) {
  let a = 0, b = 0;
  const lo = law.at(1e-9), hi = law.at(1 - 1e-9), n = 20000;
  for (let i = 0; i < n; i++) { const x = lo + (hi - lo) * (i + 0.5) / n, q = law.pdf(x); a += q * Math.exp(v.c + warp(x - law.m, v.sL, v.sR, law.bend)); b += q * Math.exp(x); }
  return a / b - 1;
}
export function sentence(want, kind, day, slim = false) {
  const L = Math.log, up = (p) => L(p[2] / p[1]), low = (p) => L(p[1] / p[0]), move = meanMove(want.law, want.view), width = L(want.prices[2] / want.prices[0]) / L(want.market[2] / want.market[0]) - 1, lean = L((up(want.prices) / up(want.market)) / (low(want.prices) / low(want.market)));
  const wide = Math.abs(width) >= 5e-3 ? Math.round(Math.abs(width) * 100) + "% " + (width > 0 ? "wider" : "narrower") : "";
  if (kind === "market") return `What options price for ${DAY(day)}. Drag the curve to draw your view.`;
  if (kind === "site") return `Flows' model for ${DAY(day)} is ${wide ? wide + (slim ? ". " : " than the market's. ") : "as wide as the market's. "}Drag the curve to draw yours.`;
  const bits = [Math.abs(move) >= 5e-4 ? (Math.abs(move) * 100).toFixed(1) + "% " + (move > 0 ? "higher" : "lower") : "", wide].filter(Boolean), leans = Math.abs(lean) >= Math.log(1.06);
  if (!bits.length && !leans) return "Your view is the market's.";
  return "Your view: " + (bits.length ? bits.join(" and ") + " than the market's" : "") + (leans ? (bits.length ? ", " : "as wide as the market's, ") + (lean > 0 ? "leaning up" : "leaning down") : "") + ".";
}

export function turnsOf(legs, cost) {
  const ks = [0, ...new Set(legs.map((l) => l.K))].sort((a, b) => a - b), at = (S) => payOf(legs, S) * 100 - cost, out = [], ends = [...ks, ks[ks.length - 1] + 1000];
  for (let i = 1; i < ends.length; i++) { const a = at(ends[i - 1]), b = at(ends[i]); if ((a > 0) !== (b > 0) && a !== b) out.push(ends[i - 1] + (ends[i] - ends[i - 1]) * a / (a - b)); }
  const slope = at(ks[ks.length - 1] + 2) - at(ks[ks.length - 1] + 1);
  return { ks, at, turns: out, worst: Math.min(...ks.map(at)), best: slope > 1e-6 ? null : Math.max(...ks.map(at)) };
}
function chanceOf(cdf, F, { turns, at }) {
  const marks = [1e-6, ...turns, 1e7];
  let v = 0;
  for (let i = 1; i < marks.length; i++) if (at(Math.sqrt(marks[i - 1] * marks[i])) > 0) v += (i === marks.length - 1 ? 1 : cdf(Math.log(marks[i] / F))) - (i === 1 ? 0 : cdf(Math.log(marks[i - 1] / F)));
  return v;
}

export async function numbers(page, want, kind, label = kind, { pick = 0, slim = false } = {}) {
  const d = await texts(page), out = [], miss = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${label}: ${what} ${JSON.stringify(a)} against ${JSON.stringify(b)}`); };
  const close = (what, text, value, digits = 0) => { const v = Number(String(text).replace(MINUS, "-").replace(/[+%,$]/g, "")); if (!near(v, value, 0.5 * 10 ** -digits + 0.03)) out.push(`${label}: ${what} is printed ${text}, worked out ${value.toFixed(digits + 2)}`); };
  const { law, view } = want, day = want.row.expiry;
  miss("the sentence", d.sum, sentence(want, kind, day, slim));
  miss("the ranges", d.say.slice(0, kind === "market" ? 1 : 2), [`options ${px(want.market[0])} to ${px(want.market[2])}`, ...(kind === "market" ? [] : [(kind === "site" ? "model " : "you ") + px(want.prices[0]) + " to " + px(want.prices[2])])]);
  miss("the grips", d.grips.map((g) => g.text), want.prices.map(px));
  miss("the heading", d.top, "Price by " + DAY(day));
  if (kind === "market") { miss("a structure on the market's own view", [d.title, d.stake, d.others, d.legs, d.fit], ["Nothing to trade yet", null, [], [], null]); return out; }
  const ranked = want.cards.map((c) => ({ ...c, worth: worth(law, view, c.legs) })), card = ranked[pick], { legs } = card, w = card.worth, cost = crossed(legs) * 100, own = turnsOf(legs, cost);
  miss("the structure", [d.head, d.title], [RANKS[pick], card.name]);
  miss("the legs", d.legs, legs.map((l) => [(l.qty > 0 ? "Buy " : "Sell ") + Math.abs(l.qty) + " \u00d7 " + strike(l.K) + (l.type === "C" ? " call" : " put"), px(l.bid), px(l.ask), l.qty > 0 ? 2 : 1]));
  miss("the quotes' own time", d.at, "Dec 18 quotes, 23:38 TRT, before fees");
  miss("the money", d.facts, { [cost < 0 ? "Pays you" : "Costs"]: [money(cost, false), ""], "Most it makes": own.best === null ? ["no cap", "up"] : [money(own.best), "up"], "Most it loses": [money(own.worst), "down"], [own.turns.length > 1 ? "Breakevens" : "Breakeven"]: [own.turns.map(px).join(", "), ""] });
  const fit = /^(\d+%)of the ideal's growth(?:, ([+\u2212][\d.]+%) of ([+\u2212][\d.]+%))?$/.exec(d.fit || "");
  if (!fit) out.push(`${label}: the fit reads ${JSON.stringify(d.fit)}`);
  else {
    close("the fit, at the quotes printed", fit[1], w.fit * 100);
    if ((kind === "mine") !== Boolean(fit[2])) out.push(`${label}: ${fit[2] ? "a law that is not the reader's prints growth" : "the reader's view prints no growth"}`);
    if (fit[2]) { close("the growth, at the stake printed", fit[2], Math.expm1(w.growth) * 100, 1); close("the ideal's growth", fit[3], Math.expm1(w.kl) * 100, 1); }
  }
  const fair = Math.max(crossed(legs), curveOf(law, legs)), at = worth(law, view, legs, fair), said = /^Quotes (are cheaper|pay more) than the curve; at its (\$[\d,]+) the fit is (\d+%)\.$/.exec(d.used || "");
  if (fair * 100 - cost >= 1.5 && Math.abs(at.fit - w.fit) > 0.012) { if (!said) out.push(`${label}: the curve's own price moves the fit from ${(w.fit * 100).toFixed(1)} to ${(at.fit * 100).toFixed(1)} and nothing says so: ${JSON.stringify(d.used)}`); else { close("the curve's price", said[2], Math.abs(fair) * 100); close("the fit at the curve's price", said[3], at.fit * 100); if ((said[1] === "pay more") !== fair < 0) out.push(`${label}: quotes that ${fair < 0 ? "pay" : "cost"} are said to be ${said[1]}`); } }
  if (kind !== "mine") miss("a stake on a law that is not the reader's", d.stake, null);
  else if (!d.stake) out.push(`${label}: no stake is printed`);
  else {
    const stake = /^(\d+%) of wealth(, the cap)?$/.exec(d.stake[0]), against = /^If the market is right instead: ([+\u2212][\d.]+%)\.$/.exec(d.stake[1]);
    if (!stake || !against) out.push(`${label}: the stake reads ${JSON.stringify(d.stake)}`);
    else {
      close("the stake", stake[1], w.share * 100);
      if (Boolean(stake[2]) !== w.full > VIEW.SHARE_CAP + 1e-6) out.push(`${label}: the cap is ${stake[2] ? "said and not reached" : "reached and not said"}`);
      close("the same stake if the market is right", against[1], Math.expm1(w.against) * 100, 1);
      if (!d.stakeText.includes(fit && fit[2])) out.push(`${label}: the stake's picture does not say the growth ${fit && fit[2]}: ${d.stakeText}`);
      if (w.full > VIEW.SHARE_CAP + 0.004) { const top = d.stakeText.map((t) => /^([+\u2212][\d.]+%) at (\d+%)$/.exec(t)).find(Boolean); if (top) { close("the growth past the cap", top[1], Math.expm1(w.peak) * 100, 1); close("where it peaks", top[2], w.full * 100); } }
    }
  }
  const rest = ranked.map((c, i) => [c, i]).filter(([, i]) => i !== pick);
  miss("the runners-up", d.others.map((o) => [o[0], o[1], o[3]]), rest.map(([c]) => [c.name, grouped(c.legs), (crossed(c.legs) < 0 ? "pays " : "costs ") + money(crossed(c.legs) * 100, false)]));
  rest.forEach(([c], i) => d.others[i] && close(`the fit of ${c.name}`, d.others[i][2], c.worth.fit * 100));
  for (let i = 1; i < ranked.length; i++) if (ranked[i].worth.fit > ranked[i - 1].worth.fit + 1e-4 && (i > 1 || pick > 0)) out.push(`${label}: a runner-up with a better fit stands under a worse one`);
  const link = new URL(d.lab || "/", "https://example.test");
  miss("the way to Strategy", [link.pathname, link.searchParams.get("t"), link.searchParams.get("s"), link.searchParams.get("expiry"), link.searchParams.get("legs")], ["/flows/strategy/", NAME, "custom", day, legs.map((l) => optionSymbol(NAME, day, l.type, l.K) + "@" + l.qty).join(",")]);
  const seen = await page.evaluate(() => window.FlowsUI.view.stage.texts.filter((t) => t.id.startsWith("odds") || t.id === "breakeven" || t.id === "best" || t.id === "worst").map((t) => [t.id, t.text, t.x0])), span = await page.evaluate(() => (window.FlowsUI.view.stage.layout.phone ? null : window.FlowsUI.view.stage.span)), win = chanceOf((x) => viewCdf(law, view, x), law.F, own), theirs = chanceOf(law.cdf, law.F, own), big = (id) => (seen.find((t) => t[0] === id) || [])[1], about = own.turns.some((b) => past(law, Math.log(b / law.F))) ? "about " : "";
  close("the chance of profit", String(big("odds-up")).replace(/[<>]/, ""), win * 100); close("the chance of a loss", String(big("odds-down")).replace(/[<>]/, ""), (1 - win) * 100);
  const who = seen.filter((t) => t[0] === "odds-said").map((t) => t[1]).join("; ");
  if (!who.replace(/[;,] /g, " ").includes(`in profit ${kind === "site" ? "the model" : "your view"} options say ${about}${odds(theirs)}`) || !who.includes("at a loss")) out.push(`${label}: the chances are said as ${JSON.stringify(who)}, options say ${about}${odds(theirs)}`);
  for (const t of seen.filter((v) => v[0] === "breakeven")) if (!own.turns.some((b) => px(b) === t[1])) out.push(`${label}: ${t[1]} is marked as a breakeven`);
  for (const [id, v] of [["best", own.best], ["worst", own.worst]]) { const t = big(id); if (t && t !== (v === null ? "no cap" : money(v))) out.push(`${label}: the picture calls ${t} its ${id}`); if (!t && v !== null && span && own.ks.some((k) => k > span[0] && k < span[1] && Math.abs(own.at(k) - v) < 0.5)) out.push(`${label}: the picture shows ${money(v)} and does not name it`); }
  return out;
}

export async function edges(page, { law, view }, label) {
  const got = await page.evaluate(() => { const s = window.FlowsUI.view.stage; return { span: s.span, count: s.frame.count, texts: s.texts.filter((t) => t.id.startsWith("more-")).map((t) => [t.id, t.text]) }; }), out = [];
  for (const [side, tail] of [["left", viewCdf(law, view, Math.log(got.span[0] / law.F))], ["right", 1 - viewCdf(law, view, Math.log(got.span[1] / law.F))]]) {
    const n = got.count * tail, said = got.texts.filter((t) => t[0] === "more-" + side).map((t) => Number(/\d+/.exec(t[1])[0]));
    if (said.length > 1 || (n >= 1.5 && !said.length) || (said.length && Math.abs(said[0] - n) > 1.6)) out.push(`${label}: ${n.toFixed(1)} of ${got.count} outcomes lie past the ${side} edge and the picture says ${said.length ? said : "nothing"}`);
  }
  return out;
}

export async function picture(page, want, kind, label = kind, { live = null, pick = 0 } = {}) {
  const got = await page.evaluate(() => {
    const s = window.FlowsUI.view.stage, L = s.layout, at = [], sc = window.FlowsUI.view.state().scale, canvas = document.getElementById("vwCanvas"), g = canvas.getContext("2d"), k = canvas.width / L.W, dot = [], f = s.frame;
    for (let i = 1; i < 24; i++) { const x = L.W * i / 24; at.push([s.priceAt(x), L.base - s.at(s.market, x), L.base - s.at(s.yours, x), s.at(s.pay, x), s.at(s.ideal, x)]); }
    for (const c of f.set.cols) if (c.has > 1.6 && c.x > 12 && c.x < L.W - 12) { const p = g.getImageData(Math.round(c.x * k), Math.round((L.base - f.pitch / 2) * k), 1, 1).data; dot.push([s.priceAt(c.x), p[0], p[1], p[2], p[3]]); }
    const rules = [...document.querySelectorAll(".vw-lines path.lx-ref, .vw-lines path.vw-now")].filter((e) => e.getAttribute("visibility") !== "hidden").map((e) => Number(/^M([\d.]+)/.exec(e.getAttribute("d"))[1]));
    return { at, dot, span: s.span, L, sc, rules, texts: s.texts.map((t) => [t.id, t.text]), count: f.count, sum: f.set.cols.reduce((v, c) => v + c.has, 0) + f.set.below + f.set.above, W: L.W };
  });
  const out = [], { law, view } = want, F = law.F, q = (S) => law.pdf(Math.log(S / F)) / S, p = (S) => viewPdf(law, view, Math.log(S / F)) / S, top = got.at.reduce((v, [S, m]) => (q(S) > v[0] ? [q(S), m / q(S)] : v), [0, 0])[1], y = (v) => got.L.payTop + (got.sc.hi - v) / (got.sc.hi - got.sc.lo) * (got.L.payBot - got.L.payTop), hold = (v) => Math.min(got.L.payBot + 90, Math.max(got.L.payTop - 90, v));
  for (const [S, m, u] of got.at) { if (!near(m, q(S) * top, 2.4)) out.push(`${label}: the options' curve stands ${m.toFixed(1)} px at ${S.toFixed(2)}, its density says ${(q(S) * top).toFixed(1)}`); if (!near(u, p(S) * top, 2.4)) out.push(`${label}: the white curve stands ${u.toFixed(1)} px at ${S.toFixed(2)}, its density says ${(p(S) * top).toFixed(1)}`); }
  if (!near(got.sum, got.count, got.count * 4e-3 + 1)) out.push(`${label}: ${got.sum.toFixed(1)} lights stand for ${got.count} outcomes`);
  out.push(...await edges(page, want, label));
  const c = kind === "market" ? null : want.cards[pick];
  if (c) {
    const cost = crossed(c.legs) * 100, w = worth(law, view, c.legs), W = w.risk / w.share, lo = F * Math.exp(law.lo), hi = F * Math.exp(law.hi);
    for (const [S, , , a, b] of got.at) {
      const v = payOf(c.legs, S) * 100 - cost, u = (p(S) / q(S) - 1) * W;
      if (!near(a, hold(y(v)), 1.6)) out.push(`${label}: the payoff is drawn at ${a.toFixed(1)} px at ${S.toFixed(2)}, ${money(v)} stands at ${hold(y(v)).toFixed(1)}`);
      if (S > lo * 1.01 && S < hi * 0.99 && !near(b, hold(y(u)), 2.6)) out.push(`${label}: the ideal is drawn at ${b.toFixed(1)} px at ${S.toFixed(2)}, ${money(u)} stands at ${hold(y(u)).toFixed(1)}`);
    }
    if (!(y(w.low - cost) < got.L.payBot && y(w.low - cost) > got.L.payTop)) out.push(`${label}: the worst loss stands outside its picture`);
    for (const [S, r, g] of got.dot) { const v = payOf(c.legs, S) * 100 - cost; if (Math.abs(v) > 40 && (v > 0 ? !(g > r + 12) : !(r > g + 12))) out.push(`${label}: at ${S.toFixed(2)} the structure makes ${money(v)} and its light is ${r}, ${g}`); }
  } else for (const [S, r, , b] of got.dot) if (!(b > r + 8)) out.push(`${label}: with nothing to trade the light at ${S.toFixed(2)} is not the options' own`);
  const xOf = (P) => (P - got.span[0]) / (got.span[1] - got.span[0]) * got.W, said = got.texts.map((t) => t[1]);
  for (const [P, word] of [[WALLS.call, "Call wall 110"], [WALLS.put, "Put wall 92.5"], ...(live ? [[live, "last " + px(live)], [SPOT, px(SPOT) + " at the quotes"]] : [[SPOT, px(SPOT)]])]) if (!said.includes(word) || !got.rules.some((x) => near(x, xOf(P), 1))) out.push(`${label}: "${word}" does not stand at ${xOf(P).toFixed(0)} px: ${got.rules.map((x) => x.toFixed(0))}, ${said.filter((t) => /wall|last|quotes/.test(t))}`);
  return out;
}

export const clear = (page, label) => page.evaluate((name) => {
  const s = window.FlowsUI.view.stage, L = s.layout, all = s.texts, out = [], box = document.getElementById("vwPlot").getBoundingClientRect();
  const grips = [...document.querySelectorAll(".vw-h")].filter((b) => !b.hidden).map((b) => { const r = b.querySelector("b").getBoundingClientRect(); return { text: "the grip " + b.textContent, x0: r.left - box.left, x1: r.right - box.left, y0: r.top - box.top, y1: r.bottom - box.top }; });
  all.forEach((a, i) => {
    if (a.x0 < -1 || a.x1 > L.W + 1 || a.y0 < -2 || a.y1 > L.H + 2) out.push(`${name}: "${a.text}" leaves the picture`);
    for (const b of [...all.slice(i + 1), ...grips]) if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 2 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 3) out.push(`${name}: "${a.text}" lies on ${b.text}`);
    if (["best", "worst", "ideal", "dollar"].includes(a.id)) for (const [line, ys] of [["structure", s.pay], ["ideal", s.ideal]]) {
      const n = Math.ceil((a.x1 - a.x0) / 2), under = Array.from({ length: n }, (_, k) => s.at(ys, Math.min(L.W, Math.max(0, a.x0 + 2 * k)))).filter((y) => y > a.y0 + 3 && y < a.y1 - 3).length / n;
      if (under > 0.35 && line === "structure") out.push(`${name}: the ${line} runs through "${a.text}"`);
    }
  });
  if (!all.length) out.push(name + ": nothing is labelled");
  if (s.frame.ideal > 0.5 && !all.some((a) => a.id === "ideal")) out.push(name + ": the ideal's line has no name");
  const own = all.find((a) => a.id === "ideal"), [q0, q1] = s.frame.quoted.map((p) => s.xOf(p));
  if (s.frame.ideal > 0.5 && own) {
    const xs = Array.from({ length: Math.ceil(Math.min(q1, L.W) - Math.max(q0, 0)) }, (_, i) => Math.max(q0, 0) + i), away = Math.min(...xs.map((x) => { const y = s.at(s.ideal, x); return Math.hypot(Math.max(own.x0 - x, 0, x - own.x1), Math.max(own.y0 - y, 0, y - own.y1)); }));
    if (away > 26) out.push(`${name}: "${own.text}" stands ${Math.round(away)} px from the line it names`);
  }
  const cv = document.getElementById("vwCanvas"), k = cv.width / L.W, img = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data, one = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const solid = (css, over) => { one.fillStyle = "rgb(" + over.join() + ")"; one.fillRect(0, 0, 1, 1); one.fillStyle = css; one.fillRect(0, 0, 1, 1); return [...one.getImageData(0, 0, 1, 1).data].slice(0, 3); }, lum = (c) => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  for (const e of [...document.querySelectorAll(".vw-h > b"), ...document.querySelectorAll(".vw-svg .vw-texts text")]) {
    if (getComputedStyle(e).visibility === "hidden" || e.closest("[hidden]")) continue;
    const r = e.getBoundingClientRect(), css = getComputedStyle(e), ink = e.tagName === "B" ? css.color : css.fill, big = parseFloat(css.fontSize) >= 18.66, x0 = Math.max(0, Math.round((r.left - box.left) * k)), x1 = Math.min(cv.width, Math.round((r.right - box.left) * k)), y0 = Math.max(0, Math.round((r.top - box.top + 2) * k)), y1 = Math.min(cv.height, Math.round((r.bottom - box.top - 2) * k));
    let top = null, high = -1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = 4 * (y * cv.width + x), a = img[i + 3] / 255, c = [0, 1, 2].map((j) => img[i + j] * a + [16, 17, 22][j] * (1 - a)), v = lum(c); if (v > high) { high = v; top = c; } }
    if (!top) continue;
    const veil = e.tagName !== "B" && css.stroke !== "none" && css.paintOrder.startsWith("stroke") ? parseFloat(css.strokeOpacity) : 0, under = veil ? solid(css.stroke, top).map((v, j) => v * veil + top[j] * (1 - veil)) : top;
    const a = lum(solid(ink, under.map(Math.round))), b = lum(under), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < (big ? 3 : 4.5)) out.push(`${name}: "${e.textContent}" stands on a line, ${ratio.toFixed(2)}:1`);
  }
  return out;
}, label);

export async function fits(page, label, { scrolls = false } = {}) {
  const a = await page.evaluate(audit), out = [];
  if (a.h1 !== 1) out.push(`${label}: ${a.h1} h1`);
  if (a.sw > a.iw) out.push(`${label}: ${a.sw - a.iw} px of sideways scroll`);
  if (!scrolls && a.sh > a.ih) out.push(`${label}: the page scrolls ${a.sh - a.ih} px`);
  for (const c of a.clipped) out.push(`${label}: ${c}`);
  for (const c of a.cut) out.push(`${label}: ${c} is cut short`);
  for (const s of a.small) out.push(`${label}: small target ${s}`);
  out.push(...(await page.evaluate(() => {
    const bad = [], shown = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden", flow = document.getElementById("vwFlow"), rows = document.getElementById("vwRows");
    if (shown(flow) && flow.scrollHeight - flow.clientHeight > 1) bad.push(`the card hides ${flow.scrollHeight - flow.clientHeight} px`);
    if (shown(rows)) { if (rows.scrollHeight - rows.clientHeight > 1) bad.push(`the table hides ${rows.scrollHeight - rows.clientHeight} px`); if (rows.scrollWidth - rows.clientWidth > 1) bad.push(`the table's last column runs ${rows.scrollWidth - rows.clientWidth} px off`); }
    const kids = [...flow.children].filter((e) => shown(e) && e.id !== "vwFlow"), rects = kids.map((e) => e.getBoundingClientRect());
    rects.forEach((r, i) => { if (i && r.top < rects[i - 1].bottom - 1 && r.left < rects[i - 1].right && r.right > rects[i - 1].left) bad.push(`${kids[i].id || kids[i].className} lies on ${kids[i - 1].id || kids[i - 1].className}`); });
    return bad;
  })).map((m) => `${label}: ${m}`));
  return out;
}

export async function drag(page, h, dx, { steps = 8, from = null } = {}) {
  const [x, y] = from || await page.evaluate((k) => { const r = document.querySelector(`.vw-h[data-h="${k}"] i`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, h), was = await state(page);
  await page.mouse.move(x, y); await page.mouse.down();
  for (let k = 1; k <= steps; k++) await page.mouse.move(x + dx * k / steps, y);
  await page.waitForFunction(() => !window.FlowsUI.view.state().busy, null, { timeout: 15000 });
  const want = await page.evaluate(([px0, d]) => { const s = window.FlowsUI.view.stage, r = document.getElementById("vwPlot").getBoundingClientRect(); return [s.priceAt(px0 - r.x), s.priceAt(px0 - r.x + d)]; }, [x, dx]);
  await after(page, () => page.mouse.up());
  return { was, now: await state(page), want };
}
