import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { ROOT, NAME, OTHER, DAYS, GONE, LIVE, SESSION, SPOT, WALLS, card, quotes, quoteRows, strips, truth, worth, crossed, payOf, world, settled, after, state, thin, thinLaw, HEAVY } from "./lib/view-world.mjs";
import { texts, numbers, picture, edges, clear, fits, drag, sentence, px, odds, bounded, money, MINUS, DASH } from "./lib/view-checks.mjs";
import { VIEW, presetView, viewCdf, ratioAt, pricesOf } from "../shared/flows-quant-view.js";
import { focusAudit } from "./lib/design2-audit.mjs";

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const PARTS = [["open"], ["hand"], ["sad"], ["fit"]], one = /--part=(\d)\/(\d)(?=\s|$)/.exec(process.argv.join(" ")), some = /--only=([\w,]+)/.exec(process.argv.join(" "));
if (one) assert.ok(Number(one[2]) === PARTS.length && one[1] >= 1 && one[1] <= PARTS.length, `the parts are 1/${PARTS.length} to ${PARTS.length}/${PARTS.length}`);
const RUNS = some ? some[1].split(",") : one ? PARTS[one[1] - 1] : PARTS.flat(), runs = (name) => RUNS.includes(name);
const flag = (name) => { const a = process.argv.find((v) => v.startsWith("--" + name + "=")); return new RegExp(a ? a.slice(name.length + 3) : "."); };
let checks = 0, planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const clean = (faults, m) => { assert.deepEqual(faults, [], m); checks++; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const press = (page, id) => after(page, () => page.click(`#vwPresets [data-p="${id}"]`)), expiry = (page, day) => after(page, () => page.click(`#vwExps [data-e="${day}"]`));

const W = await world();
const VIEWJS = "assets/js/flows-view.js", KIT = "assets/js/flows-view-kit.js", STAGE = "assets/js/flows-view-stage.js", CARD = "assets/js/flows-view-card.js", CSS = "assets/css/flows-lux-view.css", LEAF = "assets/js/flows-quant-view.bundle.js";
const served = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const swap = (file, pairs) => { let s = served(file); for (const [a, b] of pairs) { const n = s.split(a).length - 1; assert.equal(n, 1, `PLANT: ${JSON.stringify(a.slice(0, 80))} is in ${file} ${n} times`); s = s.replace(a, () => b); } return { ["/" + file]: s }; };
const leaf = (body) => ({ ["/" + LEAF]: served(LEAF) + `;(() => { const was = FlowsQuant.view, make = was.createSearch, next = { ...was }; next.createSearch = (...a) => { const s = make(...a), out = { ...s }; ${body} return out; }; FlowsQuant.view = next; })();` });
async function plants(rows) {
  const missed = [];
  for (const [name, files, judge, o = {}] of rows.filter(([n]) => flag("plant").test(n))) {
    const m = await W.open({ ...o, files, settle: false });
    let faults;
    try { await settled(m.page); faults = await judge(m); } catch (e) { const why = String(e.message).split("\n")[0]; if (/^page\.click: Timeout/.test(why)) throw new Error(`${name}: the page could not be pressed, so nothing was judged`); faults = [why]; }
    if (faults.length) planted++; else missed.push(name);
    if (process.env.PLANTS) console.log(`  ${name}: ${faults.length ? faults[0].slice(0, 200) : "NOT CAUGHT"}`);
    await m.ctx.close();
  }
  clean(missed, "EVERY PLANTED WRONG BUILD fails its check");
}

function impliedBy(law) {
  const at = (S) => Math.log(S / law.F), low = law.cdf(law.lo) > 0.16, high = 1 - law.cdf(law.hi) > 0.16, half = ((high ? law.hi : law.at(0.84)) - (low ? law.lo : law.at(0.16))) / 2;
  return {
    "Two in three outcomes, within": ["\u00b1" + (half * 100).toFixed(1) + "%" + (low || high ? " or more" : ""), ""], [`Above the call wall, ${WALLS.call}`]: [bounded(law, at(WALLS.call), true), ""], [`Below the put wall, ${WALLS.put}`]: [bounded(law, at(WALLS.put)), ""],
    ["Up 10%, above " + px(SPOT * 1.1)]: [bounded(law, at(SPOT * 1.1), true), ""], ["Down 10%, below " + px(SPOT * 0.9)]: [bounded(law, at(SPOT * 0.9)), ""],
  };
}
async function few(page) {
  const d = await texts(page), law = thinLaw(), want = impliedBy(law), out = [], ends = [law.lo, law.hi].map((x) => px(law.F * Math.exp(x)));
  if (JSON.stringify(d.figs) !== JSON.stringify(want)) out.push(`the card says ${JSON.stringify(d.figs)}, not ${JSON.stringify(want)}`);
  if (!d.say[0].includes(`under ${ends[0]} to over ${ends[1]}`)) out.push(`the legend says "${d.say[0]}"`);
  for (const [p, a] of (d.rows || []).slice(1)) if (a !== bounded(law, Math.log(Number(p) / law.F))) out.push(`at ${p} the table says ${a}, not ${bounded(law, Math.log(Number(p) / law.F))}`);
  if (d.rows && !["<", ">"].every((c) => d.rows.slice(1).some((r) => r[1][0] === c))) out.push("no row of the table lies past the quotes on one of the sides");
  return out;
}

if (runs("open")) {
  const live = { lk: () => strips() };
  const m = await W.open({ search: "" });
  const reads = m.asked.filter((a) => !/^(names|meta|now)\b/.test(a));
  eq([reads.slice(0, 3).sort(), reads.slice(3).sort()], [["board?side=long", "board?side=short", "ideas"], ["card?t=" + NAME, "lk?k=strips", `quotes?t=${NAME}&exp=${DAYS.month}&session=2026-12-18`]], "with no name it opens on the strongest idea of the night, reading its card, one expiry's quotes of the card's own session and the live price, once each");
  const want = truth(DAYS.month), d = await texts(m.page);
  eq(d.chips.map((c) => c[0]), Object.values(DAYS).filter((x) => !GONE.includes(x)), "CHIPS: an expiry of today and a kinked curve are not offered");
  eq([d.on, d.chips.map((c) => c[2])], [DAYS.month, ["Dec 3113d", "Jan 1528d", "Feb 1963d"]], "it opens on the monthly expiry nearest thirty days, each chip with the days its curve was drawn with, counted from the quotes");
  eq([d.pressed, d.shut, d.bare], [["site"], ["report"], true], "the site's own model stands first, and no report falls before this expiry");
  clean(await numbers(m.page, want, "site"), "OPENING: it is called the model and never the reader's view, with no direction, no growth and no stake; every figure is worked at the quotes printed");
  clean(await picture(m.page, want, "site"), "PICTURE: both curves stand at their densities, the payoff and the ideal at what they pay, each light in the colour of what the structure makes there, the walls at the prices of the name's own page");
  clean(await clear(m.page, "site"), "LABELS: none lies on another, on a grip or under the payoff, and none leaves the picture");
  eq([d.px, d.rowsN, d.rows[0]], ["100.40Dec 18, 23:38 TRT", "chance below, and what it pays", ["Price", "Options", "Model", "Ideal", "Structure"]], "the price has its day and time in TRT, and the table says what it holds");
  const c0 = want.cards[0], cost = crossed(c0.legs) * 100;
  clean(d.rows.slice(1).filter(([p, a, b, r, z]) => { const S = Number(p), x = Math.log(S / want.law.F); return a !== bounded(want.law, x) || b !== odds(viewCdf(want.law, want.view, x)) || !near(Number(r.replace("\u00d7", "")), ratioAt(want.law, want.view, x), 0.0051) || z !== money(payOf(c0.legs, S) * 100 - cost); }), "TABLE: every row from the laws and the legs");
  eq([d.url, (await state(m.page)).user], [`?t=${NAME}&e=${DAYS.month}`, false], "ADDRESS: name and expiry, and no prices until the reader acts");
  ok((await m.ctx.cookies()).some((c) => c.name === "fx_name" && c.value === NAME && c.path === "/flows"), "the name is kept in a first-party cookie for the next visit");
  for (const id of ["market", "higher", "lower", "quiet", "wild"]) {
    await press(m.page, id);
    const t = truth(DAYS.month, id), kind = id === "market" ? "market" : "mine";
    clean([...await numbers(m.page, t, kind, id), ...await picture(m.page, t, kind, id), ...await clear(m.page, id)], `PRESET ${id}: its words, figures and picture`);
    eq((await texts(m.page)).pressed, [id], `PRESET ${id}: is the one pressed`);
    if (id !== "market") continue;
    const e = await texts(m.page);
    eq([e.why, e.guide.length, e.figs], ["Your view is the market's.", 3, impliedBy(t.law)], "with the market's own view it says how to draw and what options imply, at the same walls");
  }
  await press(m.page, "site");
  await after(m.page, () => m.page.click("#vwOthers button"));
  clean(await numbers(m.page, want, "site", "second", { pick: 1 }), "RUNNER-UP: a press puts it in the card under its own place, with its own legs, money and chances, and the winner among the others");
  clean(await picture(m.page, want, "site", "second", { pick: 1 }), "and in the picture");
  const link = (await texts(m.page)).url;
  ok(new URLSearchParams(link).get("s") === want.cards[1].shape, "ADDRESS: the structure picked goes with it");
  await expiry(m.page, DAYS.late);
  clean([...await numbers(m.page, truth(DAYS.late), "site", "Feb 19"), ...await clear(m.page, "Feb 19")], "EXPIRY: another expiry keeps the model and asks its own quotes");
  await press(m.page, "report");
  clean([...await numbers(m.page, truth(DAYS.late, "report"), "mine", "report"), ...await picture(m.page, truth(DAYS.late, "report"), "mine", "report")], "PRESET report: the report's implied variance, half as much again");
  eq(await m.page.getAttribute('#vwPresets [data-p="report"]', "title"), "The Feb 3 reaction moves half as much again as options imply", "and it names the day of the reaction, not of the report");
  ok(m.asked.filter((a) => a.startsWith("card")).length === 1 && m.asked.filter((a) => a.startsWith("quotes")).length === 2, "READS: one card and one read an expiry");
  clean(m.errors, "no page error");
  await m.ctx.close();

  const n = await W.open({ search: link, api: live }), e = await texts(n.page);
  eq([e.title, e.head, e.on], [want.cards[1].name, "Second nearest", DAYS.month], "SHARED ADDRESS: opens on the structure that was picked");
  eq(e.px, "103.15Dec 21, 18:05 TRT", "LIVE: a price of a later session is the price now, with its own day and time");
  clean(await picture(n.page, want, "site", "live", { live: LIVE.px, pick: 1 }), "it stands on the picture beside the price at the quotes, which the curve and the trade keep");
  await expiry(n.page, DAYS.late);
  eq((await texts(n.page)).px, "103.15Dec 21, 18:05 TRT", "and it stays when another expiry is pressed");
  await n.ctx.close();
  let answer = null;
  const slow = { lk: () => new Promise((r) => { answer = () => r(strips()); }) }, lands = async (m) => { await expiry(m.page, DAYS.late); answer(); await m.page.waitForTimeout(400); const x = (await texts(m.page)).px; return x === "103.15Dec 21, 18:05 TRT" ? [] : [`the live price came after the press and the page shows ${x}`]; }, y = await W.open({ api: slow });
  clean(await lands(y), "a live price that answers after another expiry was pressed is still shown");
  await y.ctx.close();

  const p = [90.5, 104, 121.25], g = await W.open({ search: `?t=${NAME}&e=2026-12-18&p=${p}` }), gone = await texts(g.page);
  eq([gone.note, gone.on, gone.grips.map((x) => x.text), gone.url], ["Dec 18 has passed. Shown for Jan 15.", DAYS.month, p.map(px), `?t=${NAME}&e=2026-12-18&p=${p}`], "PAST EXPIRY: a shared view keeps its three prices, one line says what happened, and the address is left alone");
  ok((await state(g.page)).user && /^Your view/.test(gone.sum), "and it is the reader's view");
  await press(g.page, "lower");
  const moved = await texts(g.page);
  eq([moved.note, new URLSearchParams(moved.url).get("e")], [null, DAYS.month], "until the reader acts");
  await g.ctx.close();

  const ring = (page) => page.evaluate(() => { const c = getComputedStyle(document.querySelector('.vw-h[data-h="1"] > i')); return c.animationName === "none" ? null : [c.animationName, c.animationIterationCount]; }), again = async (m) => { const seen = [await ring(m.page)]; await m.page.reload(); await settled(m.page); seen.push(await ring(m.page)); return seen; };
  const first = await W.open({ motion: "no-preference" });
  eq(await again(first), [["vw-ring", "2"], null], "A FIRST VISIT: the middle grip rings twice, so it shows what can be taken hold of, and never again");
  await first.ctx.close();
  const calm = await W.open();
  eq(await ring(calm.page), null, "nor at all for a reader who asked for less motion");
  await calm.ctx.close();

  const roomy = async (page, rest = 0.3) => page.evaluate((least) => { const s = window.FlowsUI.view.state(), [a, b] = window.FlowsUI.view.stage.span, ends = [Math.min(s.prices[0], s.market[0]), Math.max(s.prices[2], s.market[2])], share = (ends[1] - ends[0]) / (b - a); return share >= least && ends[0] > a && ends[1] < b ? [] : [`eight in ten outcomes take ${Math.round(100 * share)}% of the picture's width`]; }, rest);
  const fat = { api: { card: () => card(HEAVY), quotes: () => ({ status: "absent", ticker: NAME, rows: [], expiries: [] }) } }, tail = await W.open(fat);
  for (const id of ["market", "higher", "wild", "site"]) { await press(tail.page, id); clean([...await roomy(tail.page), ...await clear(tail.page, `a heavy tail, ${id}`)], `A HEAVY TAIL, ${id}: eight in ten outcomes still take a third of the picture, and what lies past its edges is counted there`); }
  await tail.ctx.close();
  const lone = await W.open({ api: thin() });
  clean(await few(lone.page), "FEW STRIKES: past the last one that is quoted the page says what the quotes bound and nothing finer, in the card, the legend and the table");
  clean(await clear(lone.page, "few strikes"), "FEW STRIKES: and the ideal's name stands at the short piece of line that is drawn");
  const dotted = (page) => page.evaluate(() => {
    const s = window.FlowsUI.view.stage, L = s.layout, cv = document.getElementById("vwCanvas"), g = cv.getContext("2d"), k = cv.width / L.W, [a, b] = s.frame.quoted.map((p) => s.xOf(p)), out = [];
    const share = (x0, x1) => { let lit = 0, n = 0; for (let x = Math.ceil(x0); x < x1; x++) { const y = s.at(s.ideal, x); if (y < L.payTop + 3 || y > L.payBot - 3) continue; n++; const d = g.getImageData(Math.round(x * k), Math.round((y - 1.5) * k), 1, Math.round(3 * k)).data; let most = 0; for (let i = 3; i < d.length; i += 4) most = Math.max(most, d[i]); if (most > 70) lit++; } return n > 40 ? lit / n : null; };
    const [low, mid, high] = [share(6, a - 6), share(a + 6, b - 6), share(b + 6, L.W - 6)];
    if (!(mid > 0.85)) out.push(`between the quotes the ideal is drawn on ${mid} of its way`);
    if (low === null && high === null) out.push("the ideal has no end in the picture");
    for (const [side, v] of [["below", low], ["above", high]]) if (v !== null && !(v > 0.08 && v < 0.75)) out.push(`${side} the quotes the ideal is drawn on ${v.toFixed(2)} of its way, neither dotted nor left out`);
    let steps = 0;
    for (const [side, x, to] of [["below", a, -1], ["above", b, 1]]) {
      const from = s.at(s.ideal, x - to * 1.5), flat = s.at(s.ideal, x + to * 3), y0 = Math.max(Math.min(from, flat) + 3, L.payTop), y1 = Math.min(Math.max(from, flat) - 3, L.payBot);
      if (!(y1 - y0 > 14)) continue;
      let lit = 0, all = 0;
      for (let y = Math.ceil(y0); y < y1; y++) { all++; const d = g.getImageData(Math.round((x - 4) * k), Math.round(y * k), Math.round(8 * k), 1).data; let most = 0; for (let i = 3; i < d.length; i += 4) most = Math.max(most, d[i]); if (most > 70) lit++; }
      steps++;
      if (!(lit / all > 0.08 && lit / all < 0.85)) out.push(`${side} the quotes the ideal steps ${Math.round(y1 - y0)} px and the step is drawn on ${(lit / all).toFixed(2)} of its way`);
    }
    if (!steps) out.push("the ideal takes no step that could be judged");
    return out;
  });
  clean(await dotted(lone.page), "FEW STRIKES: past the quotes the ideal goes on dotted, at the one amount it pays there, and the step to it is dotted too");
  await lone.ctx.close();

  const rich = await W.open({ api: { quotes: (u) => quotes(u.searchParams.get("exp"), { off: 0.04 }) } });
  await press(rich.page, "higher");
  clean(await numbers(rich.page, truth(DAYS.month, "higher", { rows: quoteRows(DAYS.month, { off: 0.04 }) }), "mine", "dear quotes"), "DEAR QUOTES: the same holds where the quotes stand above the curve");
  await rich.ctx.close();

  const judge = (kind, id, o) => async (m) => { if (id) await press(m.page, id); const t = truth(DAYS.month, id || "site"); return [...await numbers(m.page, t, kind, "plant", o), ...await picture(m.page, t, kind, "plant", o), ...await clear(m.page, "plant")]; }, site = judge("site"), mine = (id) => judge("mine", id);
  await plants([
    ["the fit is worked at the dearer price and not at the quotes printed", leaf("out.describe = (...b) => { const d = s.describe(...b); return { ...d, fit: d.usedFit }; };"), site],
    ["a fit over the ideal's is printed as 100%", leaf("out.describe = (...b) => { const d = s.describe(...b); return { ...d, fit: Math.min(1, d.fit) }; };"), site],
    ["the growth of a larger stake stands beside the capped one", leaf("out.describe = (...b) => { const d = s.describe(...b); return { ...d, growth: d.full.growth }; };"), mine("lower")],
    ["lights past an edge are not counted where the options' curve is in the way", swap(STAGE, [["[over(yours), ...[0, 14, 28, 42, 56].map((d) => both - d)].map((y) => ({ y }))", "[over(yours)].map((y) => ({ y }))"]]), judge("mine", "higher")],
    ["a runner-up names another strike", swap(CARD, [["F.strike(l.K) + (alike(i + 1) ? \"\" : side)", "F.strike(l.K + (i ? 5 : 0)) + (alike(i + 1) ? \"\" : side)"]]), site],
    ["a runner-up calls its puts calls", swap(CARD, [["(l.type === \"C\" ? \" call\" : \" put\") + (alike(i - 1)", "\" call\" + (alike(i - 1)"]]), judge("mine", "lower")],
    ["the runners-up stand in the order of another price", leaf("out.read = (...b) => { const r = s.read(...b); return { ...r, others: r.others.slice().reverse() }; };"), site],
    ["the model is called the reader's view", swap(VIEWJS, [['st.preset === "site" ? "site" : "mine");', '"mine");']]), site],
    ["a stake is offered on the model", { ...swap(VIEWJS, [["stakes: own ? st.search.stakes(st.out.rows[st.pick]) : null, own }", "stakes: st.search.stakes(st.out.rows[st.pick]), own }"]]), ...swap(CARD, [["stake(own ? stakes : null, card);", "stake(stakes, card);"]]) }, site],
    ["the walls are those of the engine and not of the name's page", swap(VIEWJS, [["(Array.isArray(lv) ? lv : [])", '[{ kind: "call_wall", px: e.levels.callWall }, { kind: "put_wall", px: e.levels.putWall }]']]), site],
    ["the runner-up is printed as the winner", swap(VIEWJS, [["const card = () => (st.out && st.out.cards[st.pick]) || null;", "const card = () => (st.out && (st.out.cards[1] || st.out.cards[0])) || null;"], ["pick: st.pick, span: st.goal", "pick: Math.min(1, st.out.cards.length - 1), span: st.goal"]]), site],
    ["a bought leg shows its bid as the price used", swap(CARD, [['h("td", { class: buy ? null : "is-used" }, F.px(l.bid)), h("td", { class: buy ? "is-used" : null }, F.px(l.ask))', 'h("td", { class: buy ? "is-used" : null }, F.px(l.bid)), h("td", { class: buy ? null : "is-used" }, F.px(l.ask))']]), site],
    ["the two chances are swapped", swap(VIEWJS, [["const w = c.chance.view,", "const w = c.chance.market,"]]), site],
    ["the market's loss is the reader's gain", swap(CARD, [['"If the market is right instead: " + gain(card.against)', '"If the market is right instead: " + gain(card.growth)']]), mine("higher")],
    ["the cap is reached and not said", swap(CARD, [['(cap ? ", the cap" : "")', '""']]), mine("higher")],
    ["nothing says what the curve's own price makes of the fit", swap(CARD, [["show($(\"vwUsed\"), off);", "show($(\"vwUsed\"), false);"]]), site],
    ["the payoff is drawn at half its height", swap(VIEWJS, [["const a = clamp(y(st.goalPay[i]),", "const a = clamp(y(st.goalPay[i] / 2),"]]), site],
    ["the ideal is drawn upside down", swap(VIEWJS, [["b = clamp(y(st.goalIdeal[i]),", "b = clamp(y(-st.goalIdeal[i]),"]]), site],
    ["the two curves are swapped", swap(VIEWJS, [["stage.market[i] = L.base - a / S[i] * k;", "stage.market[i] = L.base - b / S[i] * k;"], ["stage.yours[i] = L.base - b / S[i] * k;", "stage.yours[i] = L.base - a / S[i] * k;"]]), site],
    ["the lights that gain are red", swap(STAGE, [['v > 0 ? "up" : "down", k = v === null', 'v > 0 ? "down" : "up", k = v === null']]), site],
    ["the lights are the options' and not the view's", swap(STAGE, [["top = Math.ceil(c.has - 0.04);", "top = Math.ceil(c.had - 0.04);"], ["g.globalAlpha = k * clamp(c.has - r, 0, 1);", "g.globalAlpha = k * clamp(c.had - r, 0, 1) * 0;"]]), site],
    ["a chance past the quotes is printed as if it were priced", swap(KIT, [["x < law.lo ? most(law.left) : x > law.hi ? least(1 - law.right) : odds(law.cdf(x))", "odds(law.cdf(x))"]]), (m) => few(m.page), { api: thin() }],
    ["a heavy tail takes the picture's width", swap(VIEWJS, [["    a = Math.max(a, low - wide); b = Math.min(b, high + wide);\n", ""]]), async (m) => { await press(m.page, "market"); return roomy(m.page); }, fat],
    ["the ideal's name stands where its line is not drawn", swap(STAGE, [["const x = a + (b - a) * u,", "const x = u * L.W,"]]), (m) => clear(m.page, "plant"), { api: thin() }],
    ["the ideal stops in mid air at the last quote", swap(STAGE, [["for (const [a, b] of [[0, i0], [i1, n]]) if (b - a > 1)", "for (const [a, b] of []) if (b - a > 1)"]]), (m) => dotted(m.page), { api: thin() }],
    ["the ideal's dotted end floats beside the line it belongs to", swap(STAGE, [["for (const [a, b] of [[0, i0], [i1, n]]) if (b - a > 1)", "for (const [a, b] of [[0, i0 - 1], [i1 + 1, n]]) if (b - a > 1)"]]), (m) => dotted(m.page), { api: thin() }],
    ["past the quotes the ideal is drawn as if it were quoted", swap(STAGE, [["g.setLineDash([0.5, 4.5]);", ""]]), (m) => dotted(m.page), { api: thin() }],
    ["two in three are placed past the quotes", swap(KIT, [["const low = law.left > 0.16, high = law.right > 0.16;", "const low = false, high = false;"]]), (m) => few(m.page), { api: thin() }],
    ["a figure stands on another", swap(STAGE, [["const row = lanes.findIndex((r) => r.every(([a, b]) => left + w + 6 < a || left - 6 > b));", "const row = 0;"]]), (m) => clear(m.page, "plant"), { api: live, width: 390, height: 844, touch: true }],
    ["the time of the quotes is not theirs", swap(VIEWJS, [["F.time(body.generatedAt)", "F.time(Date.now())"]]), site],
    ["the chips count their days from today", swap(VIEWJS, [["(Number.isInteger(x.row.dte) ? x.row.dte : x.days)", "x.days"]]), async (m) => ((await texts(m.page)).chips[1][2] === "Jan 1528d" ? [] : ["the chip counts from today"])],
    ["a kinked curve is offered", swap(VIEWJS, [["!V.smileGate(row.smile).sound || ", ""]]), async (m) => (await texts(m.page)).chips.map((x) => x[0]).filter((x) => GONE.includes(x))],
    ["an expiry of today is offered", swap(VIEWJS, [["if (!(days >= 1) ||", "if (!(days >= 0) ||"]]), async (m) => (await texts(m.page)).chips.map((x) => x[0]).filter((x) => GONE.includes(x))],
    ["the live price has no day", swap(VIEWJS, [["l ? F.day(l.session) + \", \" + F.time(l.at)", "l ? F.time(l.at)"]]), async (m) => ((await texts(m.page)).px === "103.15Dec 21, 18:05 TRT" ? [] : ["no day"]), { api: live }],
    ["the live price is lost when an expiry is pressed", swap(VIEWJS, [["st.priced = Date.now();", "st.priced = Date.now(); const turn = st.asked;"], ["if (own !== st.opened || !s.ok) return;", "if (turn !== st.asked || !s.ok) return;"]]), lands, { api: slow }],
    ["a view past its expiry is dropped", swap(VIEWJS, [["openExpiry(at, { p, turn });", "openExpiry(at, { p: asked < 0 ? null : p, turn });"]]), async (m) => ((await texts(m.page)).grips[1].text === "104.00" ? [] : ["the shared prices are gone"]), { search: `?t=${NAME}&e=2026-12-18&p=90.5,104,121.25` }],
    ["a view past its expiry rewrites its address", swap(VIEWJS, [["if (!st.dead && !st.bent && next !== location.pathname + location.search)", "if (next !== location.pathname + location.search)"]]), async (m) => ((await texts(m.page)).url.includes("e=2026-12-18") ? [] : ["the address was rewritten"]), { search: `?t=${NAME}&e=2026-12-18&p=90.5,104,121.25` }],
    ["the grip rings at every visit", swap(VIEWJS, [["if (!/(?:^|; )fx_name=/.test(document.cookie)) root.dataset.first", "root.dataset.first"]]), async (m) => ((await again(m))[1] ? ["it rings again"] : []), { motion: "no-preference" }],
    ["the market's own curve is called a view", swap(VIEWJS, [['const kind = () => (st.preset === "market" ? "market" : ', "const kind = () => ("]]), judge("market", "market")],
  ]);
}

if (runs("hand")) {
  const handles = async (page) => {
    const out = [], miss = (m) => out.push(m), mid = await drag(page, 1, 90);
    if (!near(mid.now.prices[1], mid.was.prices[1] * mid.want[1] / mid.want[0], 0.03)) miss(`the middle grip went to ${mid.now.prices[1]}, the pointer to ${mid.want[1]}`);
    if (!near(mid.now.view.sL, mid.was.view.sL, 1e-9) || !near(mid.now.view.sR, mid.was.view.sR, 1e-9)) miss("moving the curve changed its width");
    if (mid.now.preset !== null || (await texts(page)).pressed.length) miss("a preset stays pressed after a drag");
    const low = await drag(page, 0, -40);
    if (!near(low.now.prices[0], low.want[1], 0.05)) miss(`the 10% grip went to ${low.now.prices[0]}, the pointer to ${low.want[1]}`);
    if (!near(low.now.prices[1], low.was.prices[1], 0.02) || !near(low.now.prices[2], low.was.prices[2], 0.02)) miss(`the 10% grip moved the others: ${low.was.prices} to ${low.now.prices}`);
    const high = await drag(page, 2, 40);
    if (!near(high.now.prices[2], high.want[1], 0.05)) miss(`the 90% grip went to ${high.now.prices[2]}, the pointer to ${high.want[1]}`);
    if (!near(high.now.prices[0], high.was.prices[0], 0.02) || !near(high.now.prices[1], high.was.prices[1], 0.02)) miss(`the 90% grip moved the others: ${high.was.prices} to ${high.now.prices}`);
    const box = await page.evaluate(() => { const r = document.getElementById("vwPlot").getBoundingClientRect(), s = window.FlowsUI.view.stage; return [r.x + s.layout.W * 0.86, r.y + s.layout.top + 30]; }), whole = await drag(page, 1, -70, { from: box });
    if (!near(Math.log(whole.now.prices[1] / whole.was.prices[1]), Math.log(whole.want[1] / whole.want[0]), 2e-3) || !near(whole.now.view.sR, whole.was.view.sR, 1e-9)) miss("a drag away from the grips does not move the whole curve");
    const q = new URLSearchParams((await texts(page)).url), p = (q.get("p") || "").split(",").map(Number);
    if (q.get("t") !== NAME || q.get("e") !== DAYS.month || p.length !== 3 || p.some((v, i) => !near(v, whole.now.prices[i], 0.0051))) miss(`the address holds ${q} after the drags`);
    return out;
  };
  const keyed = async (page) => {
    const out = [], miss = (m) => out.push(m), half = truth(DAYS.month).law.half, step = Math.exp(0.02 * half), money0 = (p) => px(p);
    await page.focus('.vw-h[data-h="1"]');
    let was = await state(page);
    const key = async (k) => { await after(page, () => page.keyboard.press(k)); const now = await state(page), pair = [was, now]; was = now; return pair; };
    let [a, b] = await key("ArrowRight");
    if (!near(b.prices[1] / a.prices[1], step, 1e-6)) miss(`one arrow moves the middle by ${b.prices[1] / a.prices[1]}, not ${step}`);
    (await texts(page)).grips.forEach((g, i) => { if (g.now !== Math.round(b.prices[i] * 100) / 100 || g.said !== money0(b.prices[i]) + ", the market's is " + money0(b.market[i])) miss(`grip ${i} says ${g.now}, "${g.said}"`); });
    [a, b] = await key("Shift+ArrowLeft");
    if (!near(b.prices[1] / a.prices[1], step ** -5, 1e-6)) miss("Shift and an arrow is not five steps back");
    [a, b] = await key("PageUp");
    if (!near(b.prices[1] / a.prices[1], step ** 10, 1e-6)) miss("Page Up is not ten steps");
    [a, b] = await key("+");
    if (!near(b.view.sL / a.view.sL, 1.04, 1e-6) || !near(b.view.sR / a.view.sR, 1.04, 1e-6)) miss("plus does not widen both ends by 4%");
    const said = /([\d.]+)% (?:higher|lower)/.exec((await texts(page)).sum);
    [a, b] = await key("-");
    if (!near(b.view.sL * 1.04, a.view.sL, 1e-6)) miss("minus does not undo plus");
    const back = /([\d.]+)% (?:higher|lower)/.exec((await texts(page)).sum);
    if (!said || !back || said[0] !== back[0]) miss(`widening moved the mean from ${back && back[0]} to ${said && said[0]}`);
    await page.focus('.vw-h[data-h="0"]');
    [a, b] = await key("ArrowLeft");
    if (!near(b.prices[0] / a.prices[0], 1 / step, 2e-4) || !near(b.prices[2], a.prices[2], 0.01)) miss("an arrow on the 10% grip does not move it alone");
    [a, b] = await key("Home");
    if (!near(b.prices[0], b.market[0], 0.01)) miss("Home does not return a grip to the market's own price");
    const spoken = await page.evaluate(() => [...document.querySelectorAll('[role="status"], [aria-live]')].map((e) => e.textContent).join("|"));
    if (!spoken.includes(b.cards[0].name)) miss("the nearest structure is not announced after a key");
    return out;
  };
  const stirs = async (page) => {
    await page.evaluate(() => { window.__stirs = []; new MutationObserver((l) => window.__stirs.push(...l.map((m) => m.attributeName + " of " + (m.target.id || m.target.className)))).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden", "inert", "class", "open", "data-on", "aria-hidden", "aria-selected", "data-bare"] }); });
    await drag(page, 1, 50, { steps: 10 });
    const seen = await page.evaluate(() => window.__stirs);
    return [...new Set(seen)].filter((m) => seen.filter((x) => x === m).length > 2).map((m) => "a drag keeps writing " + m);
  };
  const towers = (page) => page.evaluate(() => new Promise((done) => {
    const s = window.FlowsUI.view.stage, L = s.layout, plot = document.getElementById("vwPlot"), real = performance.now.bind(performance);
    let late = 0, most = 0, n = 0;
    performance.now = () => real() + 40 * late++;
    const tick = () => {
      most = Math.max(most, (L.top - Math.min(...s.yours)) / (L.base - L.top));
      if (n < 24) for (let k = 0; k < 4; k++) plot.dispatchEvent(new WheelEvent("wheel", { deltaY: n % 6 < 3 ? -60 : 60, bubbles: true, cancelable: true }));
      if (++n < 28) requestAnimationFrame(tick); else { performance.now = real; done(most > 0.08 ? [`the curve stands ${Math.round(most * 100)}% above its place while the search is slow`] : []); }
    };
    requestAnimationFrame(tick);
  }));

  const beside = async (page) => {
    const [x, y] = await page.evaluate(() => { const r = document.querySelector('.vw-h[data-h="1"] i').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), out = [];
    await page.mouse.move(x, y); await page.mouse.down();
    for (const dx of [70, 140]) {
      for (let k = 1; k <= 5; k++) await page.mouse.move(x + dx - 70 + 14 * k, y);
      await page.waitForFunction(() => !window.FlowsUI.view.state().busy, null, { timeout: 15000 });
      const d = await texts(page), rest = (await state(page)).cards.slice(1).map((c) => [c.name, Math.round(c.fit * 100) + "%", (c.cost < 0 ? "pays " : "costs ") + money(c.cost, false)]), shown = d.others.map((o) => [o[0], o[2], o[3]]);
      if (JSON.stringify(shown) !== JSON.stringify(rest)) out.push(`the curve is held ${dx} px away and the runners-up read ${JSON.stringify(shown)}, not ${JSON.stringify(rest)}`);
      if (d.others.some((o) => parseInt(o[2], 10) > parseInt(d.fit, 10))) out.push(`a runner-up fits ${d.others.map((o) => o[2])} under a winner of ${parseInt(d.fit, 10)}%`);
    }
    await page.mouse.up();
    return out;
  }, near0 = await W.open();
  clean(await beside(near0.page), "HELD: while the curve is in the hand the runners-up are those of the view it holds, never the last one's");
  await near0.ctx.close();

  const m = await W.open();
  clean(await handles(m.page), "POINTER: the middle grip moves the curve, an end moves alone, the curve can be taken anywhere, and the address follows");
  clean(await stirs(m.page), "and a drag writes nothing the page's ground listens for");
  const s = await state(m.page), now0 = truth(DAYS.month, s.view);
  clean(await numbers(m.page, now0, "mine", "drawn"), "A DRAWN VIEW: its words, figures and stake are worked out like a preset's");
  await expiry(m.page, DAYS.late);
  const law = truth(DAYS.late).law, was = truth(DAYS.month).law, now = await state(m.page), part = (l, v) => pricesOf(l, v).map((p) => Math.log(p / l.F) / l.half);
  ok(near(now.view.sL, s.view.sL, 1e-6) && near(now.view.sR, s.view.sR, 1e-6) && Math.sign(part(law, now.view)[1] - part(law, truth(DAYS.late, "market").view)[1]) === Math.sign(part(was, s.view)[1] - part(was, truth(DAYS.month, "market").view)[1]), "EXPIRY: a drawn view is carried over with its shape");
  clean(await numbers(m.page, truth(DAYS.late, now.view), "mine", "carried"), "and worked out anew at the other expiry's quotes");
  const shared = await texts(m.page), n = await W.open({ search: shared.url }), there = await texts(n.page);
  eq([there.grips.map((g) => g.text), there.title, there.fit, there.legs, there.stake, there.sum], [shared.grips.map((g) => g.text), shared.title, shared.fit, shared.legs, shared.stake, shared.sum], "SHARED ADDRESS: opens on the same three prices, the same structure and the same words");
  await n.ctx.close();
  const reads = m.asked.length;
  await after(m.page, () => m.page.goBack());
  eq([(await state(m.page)).expiry, m.asked.slice(reads).filter((a) => a.startsWith("quotes")).length], [DAYS.month, 0], "BACK returns to the expiry before, and no quotes are asked for twice");
  for (const day of [DAYS.late, DAYS.month, DAYS.late]) await expiry(m.page, day);
  eq(m.asked.filter((a) => a.startsWith("quotes")).length, 2, "READS: six presses over two expiries make two");
  clean(m.errors, "no page error through all of it");
  await m.ctx.close();

  const k = await W.open();
  clean(await keyed(k.page), "KEYBOARD: arrows, Shift, Page keys, plus, minus and Home work each grip, widening keeps the mean, and the answer is spoken");
  clean((await k.page.evaluate(focusAudit, 40)).bad, "every control shows its focus");
  await k.page.focus(`#vwExps [data-e="${DAYS.month}"]`);
  await after(k.page, () => k.page.keyboard.press("ArrowRight"));
  eq([(await texts(k.page)).on, await k.page.evaluate(() => document.activeElement.dataset.e)], [DAYS.late, DAYS.late], "an arrow walks the expiries and takes the focus along");
  await k.page.click("#vwShare");
  await k.page.waitForFunction(() => document.getElementById("vwShare").textContent === "Copied");
  const copied = await k.page.evaluate(() => navigator.clipboard.readText());
  ok(copied === "https://example.test/flows/draw/" + (await texts(k.page)).url && /[?&]p=/.test(copied), "COPY LINK: puts the address with the three prices on the clipboard");
  await k.ctx.close();

  const v = await W.open({ motion: "no-preference" });
  await press(v.page, "higher");
  const flat = (await state(v.page)).view, mean = (await texts(v.page)).sum;
  await after(v.page, async () => { const b = await v.page.locator("#vwPlot").boundingBox(); await v.page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.4); await v.page.mouse.wheel(0, 60); });
  const w = (await state(v.page)).view, wide = (await texts(v.page)).sum;
  ok(near(w.sL / flat.sL, 1.1411, 1e-3) && near(w.sR / flat.sR, 1.1411, 1e-3) && /[\d.]+% higher/.exec(mean)[0] === /[\d.]+% higher/.exec(wide)[0], `WHEEL: 60 px widens both ends alike by 14% and leaves the mean (${mean} ${wide})`);
  await v.page.mouse.move(5, 5);
  const idle = await v.page.evaluate(async () => { let c = 0; const on = CanvasRenderingContext2D.prototype, is = on.clearRect; on.clearRect = function (...a) { c++; return is.apply(this, a); }; await new Promise((r) => setTimeout(r, 700)); on.clearRect = is; return [c, window.FlowsUI.view.state().busy]; });
  eq(idle, [0, false], "AT REST: nothing is drawn");
  const box = await v.page.locator("#vwPlot").boundingBox();
  await v.page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.8);
  const h = await v.page.evaluate(() => [document.getElementById("vwRead").textContent, window.FlowsUI.view.state().hover]), sv = await state(v.page), lawM = truth(DAYS.month).law, x = Math.log(h[1] / lawM.F), c = sv.cards[0];
  eq(h[0], px(h[1]) + "below it: options " + bounded(lawM, x) + ", you " + odds(viewCdf(lawM, sv.view, x)) + "pays " + money(payOf(c.legs, h[1]) * 100 - c.cost), "HOVER: the price, both chances below it and what the structure pays, in the ranges' place");
  await v.page.click("#vwInfo");
  ok(await v.page.evaluate(() => { const d = document.getElementById("vwAbout"); return d.open && d.querySelectorAll("li").length > 10 && !/\{n\}/.test(d.textContent) && d.contains(document.activeElement); }), "HOW TO READ: opens with its focus inside");
  await v.page.keyboard.press("Escape");
  ok(await v.page.evaluate(() => !document.getElementById("vwAbout").open && document.activeElement.id === "vwInfo"), "and gives it back");
  clean(v.errors, "nor a page error here");
  await v.ctx.close();
  const slow = await W.open();
  clean(await towers(slow.page), "SLOW SEARCH: the curve keeps its place in the frames that skip the search");
  await slow.ctx.close();

  const silent = await W.open({ api: { quotes: (u) => (u.searchParams.get("exp") === DAYS.late ? new Promise(() => {}) : undefined) } });
  const instant = async (page) => { await page.click(`#vwExps [data-e="${DAYS.late}"]`); await page.waitForTimeout(700); const d = await texts(page), t = truth(DAYS.late); return d.on === DAYS.late && d.busy === "true" && d.top === "Price by Feb 19" && d.why === "Reading the quotes." && !d.legs.length && JSON.stringify(d.grips.map((g) => g.text)) === JSON.stringify(t.prices.map(px)) ? [] : [`with the quotes still out the page shows ${JSON.stringify([d.on, d.busy, d.top, d.why, d.grips.map((g) => g.text)])}`]; };
  clean(await instant(silent.page), "A PRESS ON AN EXPIRY draws its curve at once; only the structure waits, and says so");
  await silent.ctx.close();

  const thumb = await W.open({ width: 390, height: 844, touch: true, dpr: 2 }), cdp = await thumb.ctx.newCDPSession(thumb.page), at = await thumb.page.evaluate(() => { const r = document.querySelector('.vw-h[data-h="1"] i').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), before = await state(thumb.page);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([tx, ty], id) => ({ x: tx, y: ty, id })) });
  await after(thumb.page, async () => { await touch("touchStart", [at]); for (let i = 1; i <= 8; i++) await touch("touchMove", [[at[0] + 6 * i, at[1]]]); await touch("touchEnd", []); });
  const mid = await state(thumb.page);
  ok(mid.prices[1] > before.prices[1] * 1.02 && mid.user, "PHONE: a thumb on the middle grip moves the curve");
  await after(thumb.page, async () => { await touch("touchStart", [[120, at[1]], [260, at[1]]]); for (let i = 1; i <= 6; i++) await touch("touchMove", [[120 - 8 * i, at[1]], [260 + 8 * i, at[1]]]); await touch("touchEnd", []); });
  ok((await state(thumb.page)).view.sL > mid.view.sL * 1.2, "PHONE: a pinch widens it");
  await thumb.ctx.close();
  const held = async (page, ctx) => {
    const by = await ctx.newCDPSession(page), send = (type, pts) => by.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([tx, ty], id) => ({ x: tx, y: ty, id })) }), pull = async ([x0, y0], dx) => { await send("touchStart", [[x0, y0]]); for (let i = 1; i <= 10; i++) { await send("touchMove", [[x0 + dx * i / 10, y0 - 12 * i]]); await page.waitForTimeout(16); } await send("touchEnd", []); await page.waitForTimeout(500); return page.evaluate(() => scrollY); };
    const grip = await page.evaluate(() => { const r = document.querySelector('.vw-h[data-h="2"] i').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), on = await pull(grip, 40), off = await page.evaluate(() => { scrollTo(0, 0); const r = document.getElementById("vwPlot").getBoundingClientRect(); return [r.x + 24, r.y + r.height * 0.5]; }), away = await pull(off, 0);
    return [...(on === 0 ? [] : [`the page scrolled ${on} px while a grip was held`]), ...(away > 40 ? [] : [`a thumb moving up beside the curve scrolls the page ${away} px`])];
  }, palm = await W.open({ width: 390, height: 844, touch: true, dpr: 2 });
  clean(await held(palm.page, palm.ctx), "PHONE: the page holds still while a grip is held, and scrolls from anywhere else on the picture");
  await palm.ctx.close();

  const by = (f) => (m) => f(m.page), sent = async (page) => { await press(page, "lower"); const q = new URLSearchParams((await texts(page)).url); return q.get("p") && q.get("e") ? [] : ["the address loses the view"]; };
  await plants([
    ["the last view's runners-up stand under the held one", swap(CARD, [["if (!same(el, rest.map(", "if (el.firstChild) return;\n    if (!same(el, rest.map("]]), by(beside)],
    ["the page scrolls under a held grip", swap(CSS, [["background: none; color: var(--label-1); cursor: ew-resize; touch-action: none; }", "background: none; color: var(--label-1); cursor: ew-resize; touch-action: pan-y; }"]]), (m) => held(m.page, m.ctx), { width: 390, height: 844, touch: true, dpr: 2 }],
    ["an end drags the whole curve", swap(VIEWJS, [["whole: i < 0 || i === 1 };", "whole: true };"]]), by(handles)],
    ["the 10% grip moves the 90% price", swap(VIEWJS, [["const i = grip ? Number(grip.dataset.h)", "const i = grip ? 2 - Number(grip.dataset.h)"]]), by(handles)],
    ["a drag is not written to the address", swap(VIEWJS, [["p: st.user ? V.pricesOf", "p: st.user && st.preset ? V.pricesOf"]]), by(handles)],
    ["a preset is not written to the address", swap(VIEWJS, [["if (to) { mine(); act(); go(to, id, 0); }", "if (to) { act(); go(to, id, 0); }"]]), by(sent)],
    ["a frame keeps writing what the ground listens for", swap(CARD, [["const show = (el, on) => { if (el && el.hidden === on) el.hidden = !on; };", "const show = (el, on) => { if (el) el.hidden = !on; };"]]), by(stirs)],
    ["Page Up moves one step", swap(VIEWJS, [["PageUp: 10, PageDown: -10", "PageUp: 1, PageDown: -1"]]), by(keyed)],
    ["Home goes to the last price", swap(VIEWJS, [["moveHandle(i, st.market[i]);", "moveHandle(i, st.card.engine.spot);"]]), by(keyed)],
    ["a grip does not say the market's price", swap(VIEWJS, [["own + \", the market's is \" + F.px(st.market[i])", "own"]]), by(keyed)],
    ["widening moves the mean", swap(VIEWJS, [["const widen = (k) => move(V.widenView(st.law, st.view, k));", "const widen = (k) => move({ ...st.view, sL: st.view.sL * k, sR: st.view.sR * k });"]]), by(keyed)],
    ["a slow frame lets the curve leave the picture", swap(VIEWJS, [["think(); st.dirty = false; } else peaks(); busy = true; }", "think(); st.dirty = false; } busy = true; }"], ["st.tall = Math.max(st.tall + (st.wantTall - st.tall) * soft, st.wantTall * CREST);", "st.tall = st.tall + (st.wantTall - st.tall) * soft * 0.2;"]]), by(towers)],
    ["an expiry waits for its quotes", swap(VIEWJS, [["    act();\n    openExpiry(i, { keep: { view: st.tween ? st.tween.to : st.view, preset: st.preset } });", "    get(\"/api/flows/quotes?t=\" + q(st.t) + \"&exp=\" + st.list[i].expiry).then(() => openExpiry(i, { keep: { view: st.view, preset: st.preset } }));"]]), by(instant), { api: { quotes: (u) => (u.searchParams.get("exp") === DAYS.late ? new Promise(() => {}) : undefined) } }],
    ["an answer is asked for again at every press", swap(VIEWJS, [["if (body) books.set(key, r);", ""]]), async (p) => { for (const day of [DAYS.late, DAYS.month, DAYS.late]) await expiry(p.page, day); return p.asked.filter((a) => a.startsWith("quotes")).length === 2 ? [] : ["the same quotes were read again"]; }],
  ]);
}

if (runs("sad")) {
  const reasons = async (page, why, o = {}) => {
    const d = await texts(page), t = truth(DAYS.month), out = [], want = [DASH, why, null, [], null, [], {}, null, Boolean(o.retry), "/flows/strategy/?t=" + NAME];
    const got = [d.title, d.why, d.fit, d.legs, d.stake, d.others, d.facts, d.used, d.retry, d.lab];
    if (JSON.stringify(got) !== JSON.stringify(want)) out.push(`the card shows ${JSON.stringify(got)} against ${JSON.stringify(want)}`);
    if (d.at !== "" || Object.keys(d.figs).length !== 5) out.push(`it says "${d.at}" of quotes it has not, and ${Object.keys(d.figs).length} of what options imply`);
    if (JSON.stringify(d.grips.map((g) => g.text)) !== JSON.stringify(t.prices.map(px)) || !d.drawn) out.push("the curves are not drawn");
    const said = await page.evaluate(() => window.FlowsUI.view.stage.texts.map((x) => x.id));
    if (said.some((id) => /odds|breakeven|best|worst/.test(id))) out.push("the picture still prices a structure");
    const s = await page.evaluate(() => { const g = window.FlowsUI.view.stage; return [g.frame.shown, g.frame.ideal]; });
    if (s[0] !== 0 || s[1] !== 1) out.push(`the picture shows ${s[0] ? "a payoff" : "no payoff"} and ${s[1] ? "the ideal" : "no ideal"}`);
    return out;
  };
  const NO = [
    ["none stored for the name", `No quotes are stored for ${NAME}.`, { quotes: () => ({ status: "absent", ticker: NAME, rows: [], expiries: [] }) }],
    ["none stored for the expiry", "No quotes are stored for Jan 15.", { quotes: () => ({ status: "none", ticker: NAME, sessionDate: "2026-12-18", rows: [], expiries: [] }) }],
    ["of another session", "The stored quotes are of another session.", { quotes: (u) => ({ ...quotes(u.searchParams.get("exp")), sessionDate: "2026-12-17" }) }],
    ["that failed their checks", `The stored quotes for ${NAME} failed their checks.`, { quotes: () => ({ status: "unusable", ticker: NAME, sessionDate: "2026-12-18", why: "late" }) }],
    ["of too few strikes", "Too few strikes are quoted at this expiry.", { quotes: (u) => quotes(u.searchParams.get("exp"), { only: [100, 105] }) }],
  ];
  for (const [name, why, api] of NO) {
    const m = await W.open({ api });
    clean((await reasons(m.page, why)).filter((f) => name !== "of too few strikes" || !/of quotes it has not/.test(f)), `QUOTES ${name}: no structure, no price and no fit are made up; the card says why, says what options imply and leads to Strategy`);
    clean([...await fits(m.page, name), ...await clear(m.page, name)], "and it still stands as a page");
    clean(m.errors, "with no page error");
    await m.ctx.close();
  }
  let fails = 1;
  const down = await W.open({ api: { quotes: () => (fails-- > 0 ? { status: 503, body: { error: { code: "store_quota" } } } : undefined) } });
  clean(await reasons(down.page, "The quotes could not be read.Retry", { retry: true }), "QUOTES THAT FAILED say so and offer a second try");
  await after(down.page, () => down.page.click("#vwRetry"));
  clean(await numbers(down.page, truth(DAYS.month), "site"), "RETRY: which prices the structure");
  await down.ctx.close();

  const ghost = (page) => page.evaluate(() => { const g = document.querySelector(".vw-ghost"), r = g.getBoundingClientRect(), p = document.getElementById("vwPlot").getBoundingClientRect(); return getComputedStyle(g).display !== "none" && r.width > p.width * 0.98 && r.top >= p.top && r.bottom <= p.bottom; });
  const empty = async (page, asked) => {
    const d = await texts(page), out = [], miss = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`while ${OTHER} is read, ${what} ${JSON.stringify(a)}`); };
    miss("the sentence reads", d.sum, "Reading " + OTHER + "."); miss("the last price stands", d.px, ""); miss("the last trade stands", [d.title, d.fit, d.legs, d.facts, d.stake, d.others, d.used], [DASH, null, [], {}, null, [], null]);
    miss("the last table stands", d.rows, [[]]); miss("the last curve stands", d.drawn, false); miss("the last expiries stand", d.chips, []); miss("a grip can be taken", d.grips.map((g) => g.hidden), [true, true, true]); miss("the heading names the last expiry", d.top, "Price by expiry"); miss("the picture is an empty pane", await ghost(page), true);
    await page.mouse.move(400, 400); await page.mouse.down(); await page.mouse.move(520, 400, { steps: 4 }); await page.mouse.up();
    const after2 = await texts(page);
    miss("the address reads", d.url, "?t=" + OTHER); if (after2.url !== d.url) out.push(`a drag wrote ${after2.url}`);
    if (asked && !asked.some((a) => a === "card?t=" + OTHER)) out.push("the next name is not read");
    return out;
  };
  let let2 = null;
  const held = { card: (u) => (u.searchParams.get("t") === OTHER ? new Promise((r) => { let2 = () => r(card({ ticker: OTHER })); }) : undefined) }, next = async (page, name = OTHER) => { await page.fill("#vwName", name.toLowerCase()); await page.keyboard.press("Enter"); await page.waitForTimeout(400); };
  const m = await W.open({ api: held });
  await press(m.page, "higher");
  await next(m.page);
  clean(await empty(m.page, m.asked), "THE NEXT NAME: nothing of the last one stands under its logo while it is read, and nothing can be dragged");
  let2();
  await m.page.waitForFunction((t) => window.FlowsUI.view.state().t === t && window.FlowsUI.view.state().ready && window.FlowsUI.view.state().rest > 0 && !window.FlowsUI.view.state().busy, OTHER);
  const o = await texts(m.page);
  eq([o.state, o.url, o.pressed, await ghost(m.page)], ["ok", `?t=${OTHER}&e=${DAYS.month}`, ["site"], false], "SEARCH: a typed name opens, in capitals, on the model, and the address follows");
  await m.ctx.close();

  const broke = async (page) => { await next(page); await page.waitForFunction(() => document.getElementById("vwMain").dataset.state === "off"); const d = await texts(page); return d.sum === `${OTHER} could not be read.` && d.off.includes("Its card did not answer.") && d.title === null && d.rows === null && !d.drawn && d.px === "" && d.url === "?t=" + OTHER ? [] : [`after a failed read the page shows ${JSON.stringify([d.sum, d.off, d.title, d.px, d.url])}`]; };
  let bad = true;
  const after500 = { card: (u) => (u.searchParams.get("t") === OTHER && bad ? { status: 500, body: {} } : undefined) }, f = await W.open({ api: after500 });
  clean(await broke(f.page), "A FAILED READ after a good name leaves nothing of the good name");
  bad = false;
  await f.page.click("#vwOff button");
  await f.page.waitForFunction(() => window.FlowsUI.view.state().ready);
  eq([(await texts(f.page)).state, await f.page.locator("#vwOff").count()], ["ok", 0], "and Retry reads it again");
  await f.ctx.close();

  const roll = (page) => page.evaluate(() => [...document.querySelectorAll("#vwOff .vw-names a")].map((a) => [new URLSearchParams(a.search).get("t"), (a.querySelector("i") || { textContent: "" }).textContent, a.tabIndex]));
  const lost = await W.open({ search: "?t=ZZZ", api: { universe: () => ({ status: 503, body: {} }) } });
  eq((await roll(lost.page)).map((r) => r[0]).join(), "SPY,QQQ,NVDA,AAPL,TSLA,MSFT,AMZN,META", "A NAME WITHOUT A CARD on a night whose names cannot be read offers eight that always have one");
  await lost.ctx.close();
  const dated = (page) => page.evaluate(() => { const p = document.querySelector("#vwOff .vw-names-t"), all = [...document.querySelectorAll("#vwOff .vw-names a")], bottom = Math.max(...all.map((a) => a.getBoundingClientRect().bottom)); return [...(p && p.textContent === "Largest first, with each name's move on Dec 18." ? [] : [`the moves stand under ${JSON.stringify(p && p.textContent)}`]), ...(bottom <= innerHeight ? [] : [`the last row ends ${Math.round(bottom - innerHeight)} px under the window`]), ...((gap) => (gap <= 40 ? [] : [`${Math.round(gap)} px of nothing stand under the sentence`]))(document.getElementById("vwOff").getBoundingClientRect().top - document.getElementById("vwSum").getBoundingClientRect().bottom)]; });
  const nights = Array.from({ length: 900 }, (_, i) => `SY${String.fromCharCode(65 + i % 26)}${100 + i}`), full = { universe: () => ({ status: "ok", sessionDate: SESSION, t: nights, units: { chg: ["fraction", 1e4], mcap: ["usd", 1e-8] }, cols: { chg: nights.map((_, i) => i % 700 - 300), mcap: nights.map((_, i) => 9000 - i) } }) };
  for (const o of [{}, { width: 1024, height: 768 }]) {
    const whole = await W.open({ search: "?t=ZZZ", api: full, ...o });
    await whole.page.waitForFunction(() => document.querySelectorAll("#vwOff .vw-names a").length > 100);
    clean([...await dated(whole.page), ...await fits(whole.page, "a full night")], `A NAME WITHOUT A CARD at ${o.width || 1440} px: a full night's names fill the window and no more, under a line that says what the moves are and of which day`);
    await whole.ctx.close();
  }
  const undated = await W.open({ search: "?t=ZZZ", api: { universe: () => ({ ...full.universe(), sessionDate: null }) } });
  await undated.page.waitForFunction(() => document.querySelectorAll("#vwOff .vw-names a").length > 100);
  eq((await roll(undated.page)).filter((r) => r[1]).length, 0, "and moves whose day is not known are not shown");
  await undated.ctx.close();
  const far = await W.open({ search: "?t=ZZZ" }), z = await texts(far.page);
  eq([z.state, z.sum, z.title, z.off.startsWith("Flows keeps fitted curves for the names it reads each night."), await far.page.locator('#vwOff a[href="/flows/strategy/?t=ZZZ"]').count(), await roll(far.page)], ["off", "No curve for ZZZ.", null, true, 1, [["SYB202", "+2.75%", 0], [NAME, MINUS + "0.41%", -1]]], "A NAME WITHOUT A CARD says so, leads to Strategy and offers the night's names, the largest first, in one stop of the Tab key");
  await far.page.focus("#vwOff .vw-names a");
  await far.page.keyboard.press("ArrowRight");
  eq([await far.page.evaluate(() => document.activeElement.textContent), (await roll(far.page)).map((r) => r[2])], [NAME + MINUS + "0.41%", [-1, 0]], "through which the arrows walk");
  clean(await fits(far.page, "off"), "and stands as a page");
  await next(far.page, NAME);
  await settled(far.page);
  eq((await texts(far.page)).state, "ok", "from which another name can be typed");
  await far.ctx.close();
  const undo = async (m) => { await press(m.page, "lower"); const was = await texts(m.page); await next(m.page, "ZZZ"); await settled(m.page); const lost = await texts(m.page); await m.page.goBack(); await m.page.waitForFunction(() => window.FlowsUI.view.state().ready, null, { timeout: 4000 }); await settled(m.page); const is = await texts(m.page); return [...(lost.state === "off" && lost.url === "?t=ZZZ" ? [] : [`a name without a card stands at ${lost.url}`]), ...(JSON.stringify([is.url, is.sum, is.title]) === JSON.stringify([was.url, was.sum, was.title]) ? [] : [`Back shows ${is.sum} at ${is.url}, not ${was.sum} at ${was.url}`])]; };
  const step = await W.open();
  clean(await undo(step), "A NAME WITHOUT A CARD has its own address, and Back returns to the view that was drawn before it");
  await step.ctx.close();
  const kinked = await W.open({ api: { card: () => card({ kinked: true }) } }), q = await texts(kinked.page);
  eq([q.state, q.sum, q.grips.every((g) => g.hidden)], ["off", `No sound curve for ${NAME}.`, true], "UNSOUND CURVES: a name with none says so and draws nothing");
  await kinked.ctx.close();
  const FAR = `?t=${NAME}&e=${DAYS.month}&p=99,100,900`, LIMITS = "The link's prices are past what this page can draw; shown at its limits.", palm2 = { width: 390, height: 844, touch: true, dpr: 2 };
  const bent = async (page) => { const d = await texts(page), out = []; if (d.note !== LIMITS) out.push(`a link to 99, 100 and 900 is drawn at ${d.grips.map((g) => g.text)} and the page says ${JSON.stringify(d.note)}`); if (d.url !== FAR) out.push(`its address became ${d.url}`); return out; }, link = await W.open({ search: FAR });
  clean(await bent(link.page), "A LINK PAST THE PICTURE: prices no curve here can reach are drawn at its limits, one line says so, and the address is left alone");
  await press(link.page, "higher");
  const fine = await texts(link.page), held2 = await W.open({ search: fine.url });
  eq([fine.note, fine.url.includes("900"), (await texts(held2.page)).note], [null, false, null], "until the reader acts; and a link the page wrote itself carries no such line");
  await link.ctx.close(); await held2.ctx.close();
  const mute = async (page) => { const d = await texts(page); return d.trade && d.trade[0] === "" && d.trade[1] === `No quotes are stored for ${NAME}.` ? [] : [`the first screen says ${JSON.stringify(d.trade)}`]; }, small = await W.open({ ...palm2, api: NO[0][2] });
  clean([...await mute(small.page), ...await fits(small.page, "390x844 without quotes", { scrolls: true })], "PHONE WITHOUT QUOTES: the reason stands on the first screen, where the trade would");
  await small.ctx.close();
  const moving = () => { let k = 0; return () => strips({ px: 103.15 + k++, at: `2026-12-21T15:${String(5 + k).padStart(2, "0")}:00.000Z` }); }, back = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const again = async (page) => {
    const was = (await texts(page)).px, now = await page.evaluate(() => Date.now()), out = [];
    await page.clock.setFixedTime(new Date(now + 6e4)); await back(page); await page.waitForTimeout(250);
    if ((await texts(page)).px !== was) out.push("a price a minute old was read again");
    await page.clock.setFixedTime(new Date(now + 6 * 6e4)); await back(page); await page.waitForTimeout(400);
    const d = await texts(page), said = await page.evaluate(() => window.FlowsUI.view.stage.texts.map((t) => t.text));
    if (!d.px.startsWith("104.15") || !said.includes("last 104.15")) out.push(`six minutes later the page still says ${d.px}, ${said.find((t) => /^last/.test(t))}`);
    return out;
  }, open2 = await W.open({ api: { lk: moving() } });
  clean(await again(open2.page), "THE LAST PRICE is read again when the reader comes back to the page after five minutes, in the title and in the picture");
  await open2.ctx.close();
  const poor = await W.open({ api: { quotes: (u) => quotes(u.searchParams.get("exp"), { off: 0, wide: 60 }) } }), p = await texts(poor.page);
  eq([p.title, p.why, p.fit, p.stake], [DASH, "At these quotes nothing listed gains on this view.", null, null], "WIDE QUOTES: where nothing pays for its costs no structure is named");
  await poor.ctx.close();
  const plain = await W.open({ api: { card: () => card({ law: false }) } }), b = await texts(plain.page);
  eq([b.pressed, b.shut.sort(), b.sum], [["market"], ["report", "site"], "What options price for Jan 15. Drag the curve to draw your view."], "NO STORED LAW: opens on what options price, never on a direction, and the model cannot be pressed");
  await plain.ctx.close();

  const why = (say, o) => async (x) => reasons(x.page, say, o), none = NO[0][2], other = NO[2][2], fifty = { quotes: () => ({ status: 503, body: {} }) };
  await plants([
    ["quotes of another session are used", swap(VIEWJS, [["body.status === \"ok\" && body.sessionDate === st.card.sessionDate;", "body.status === \"ok\";"]]), why(NO[2][1]), { api: other }],
    ["a name without quotes is priced on made-up ones", swap(VIEWJS, [["const strikes = held ?", "if (body && !held) body.rows = [90, 95, 100, 105, 110].flatMap((k) => [[k, \"C\", 2, 2], [k, \"P\", 2, 2]]);\n    const strikes = body ?"], ["st.why = !body ? \"failed\" : body.status === \"ok\" ? (held ? null : \"session\") : body.status;", "st.why = null;"]]), why(NO[0][1]), { api: none }],
    ["a failed read is called an absence", swap(VIEWJS, [["st.why = !body ? \"failed\"", "st.why = !body ? \"absent\""]]), why("The quotes could not be read.Retry", { retry: true }), { api: fifty }],
    ["quotes that failed their checks read as a failed read", swap(VIEWJS, [["}[st.why] || { why: \"The quotes could not be read.\", retry: again };", "}[st.why === \"unusable\" ? \"\" : st.why] || { why: \"The quotes could not be read.\", retry: again };"]]), why(NO[3][1]), { api: NO[3][2] }],
    ["no second try is offered", swap(VIEWJS, [["{ why: \"The quotes could not be read.\", retry: again }", "{ why: \"The quotes could not be read.\" }"]]), why("The quotes could not be read.Retry", { retry: true }), { api: fifty }],
    ["the card says the time of quotes it does not use", swap(VIEWJS, [["put($(\"vwAt\"), held ? ", "put($(\"vwAt\"), body && body.generatedAt ? "]]), why(NO[2][1]), { api: other }],
    ["the last name's table stands under the next one", swap(VIEWJS, [["delete $(\"vwRows\").dataset.key; $(\"vwRows\").replaceChildren();", ""]]), async (x) => { await next(x.page); return empty(x.page); }, { api: held }],
    ["the pane is empty while a name is read", swap(CSS, [[".vw:is([data-state=\"next\"], [data-state=\"loading\"]) .vw-ghost { display: block; }", ""]]), async (x) => { await next(x.page); return empty(x.page); }, { api: held }],
    ["a phone without a trade gives no reason on its first screen", swap(CARD, [["trade(null, why);", "trade(null);"]]), (x) => mute(x.page), { ...palm2, api: none }],
    ["a link past the picture is redrawn without a word", swap(VIEWJS, [["st.bent ? \"The link's prices are past what this page can draw; shown at its limits.\" : \"\"", "\"\""]]), (x) => bent(x.page), { search: FAR }],
    ["and its address is rewritten", swap(VIEWJS, [["if (!st.dead && !st.bent && next", "if (!st.dead && next"]]), (x) => bent(x.page), { search: FAR }],
    ["a name that fails leaves no way back", swap(VIEWJS, [["    if (push && asks !== location.search) history.pushState(null, \"\", asks);\n", ""]]), (x) => undo(x)],
    ["the names' moves carry no day", swap(VIEWJS, [["    if (on) put(said, \"Largest first, with each name's move on \" + F.day(on) + \".\");\n", ""]]), async (x) => { await x.page.waitForFunction(() => document.querySelectorAll("#vwOff .vw-names a").length > 100); return dated(x.page); }, { search: "?t=ZZZ", api: full }],
    ["an empty band stands over the names of a small desk", swap(CSS, [["  .vw[data-state=\"off\"] .vw-lead { min-height: 0; }\n", ""]]), async (x) => { await x.page.waitForFunction(() => document.querySelectorAll("#vwOff .vw-names a").length > 100); return dated(x.page); }, { search: "?t=ZZZ", api: full, width: 1024, height: 768 }],
    ["the names run on under the window", swap(VIEWJS, [["getBoundingClientRect().top - 16) / 24)", "getBoundingClientRect().top + 60) / 24)"]]), async (x) => { await x.page.waitForFunction(() => document.querySelectorAll("#vwOff .vw-names a").length > 100); return dated(x.page); }, { search: "?t=ZZZ", api: full }],
    ["the last price is never read again", swap(VIEWJS, [["if (!document.hidden && st.ready && Date.now() - st.priced > MS.PRICE) price(st.opened);", ""]]), (x) => again(x.page), { api: { lk: moving() } }],
    ["the last name's curve stands under the next one", swap(CSS, [[".vw:is([data-state=\"next\"], [data-state=\"off\"], [data-state=\"loading\"]) :is(#vwCanvas,", ".vw:is([data-state=\"off\"], [data-state=\"loading\"]) :is(#vwCanvas,"]]), async (x) => { await next(x.page); return empty(x.page); }, { api: held }],
    ["the last name's trade stands under the next one", swap(VIEWJS, [["    note(null);\n    C.blank();", "    note(null);"]]), async (x) => { await next(x.page); return empty(x.page); }, { api: held }],
    ["the last curve can be dragged under the next name", swap(VIEWJS, [["st.ready = false; st.at = -1;", ""], ["$(\"vwPx\").replaceChildren(); $(\"vwExps\").replaceChildren();", "$(\"vwPx\").replaceChildren();"]]), async (x) => { await next(x.page); return empty(x.page); }, { api: held }],
    ["a failed read leaves the last name's figures", swap(VIEWJS, [["    clear(st.t || \"the name\");\n    root.dataset.state = \"off\";", "    root.dataset.state = \"off\";"], ["if (t !== st.t || !st.ready) { clear(t); root.toggleAttribute(\"data-bare\", !p); }", ""]]), async (x) => broke(x.page), { api: { card: (u) => (u.searchParams.get("t") === OTHER ? { status: 500, body: {} } : undefined) } }],
    ["a page with no stored law opens on a direction", swap(VIEWJS, [["const id = st.site ? \"site\" : \"market\";", "const id = st.site ? \"site\" : \"higher\";"]]), async (x) => ((await texts(x.page)).pressed[0] === "market" ? [] : ["it opens on a direction nobody took"]), { api: { card: () => card({ law: false }) } }],
  ]);
}

if (runs("fit")) {
  const sizes = (rows) => rows.filter(([w, h]) => flag("size").test(`${w}x${h}`)), height = (page) => page.evaluate(() => document.getElementById("vwPlot").clientHeight);
  const longest = (page) => page.evaluate(() => {
    const r = document.querySelector("#vwOthers .vw-other"), v = document.getElementById("vwStakeV"), out = [];
    if (r) { r.querySelector("span > b").textContent = "Long call, call debit spread"; r.querySelector("span > small").textContent = "+430, +480, \u2212550 calls"; for (const e of r.querySelectorAll("b, small")) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || e.getBoundingClientRect().bottom > r.getBoundingClientRect().bottom) out.push(`"${e.textContent}" is cut`); } else out.push("no runner-up to read");
    if (v.getClientRects().length && v.offsetHeight > 26) out.push(`"${v.textContent}" breaks in its middle`);
    return out;
  });
  const legend = (page) => page.evaluate(() => { const e = document.getElementById("vwSay"), r = e.getBoundingClientRect(), out = []; for (const x of e.children) { const q = x.getBoundingClientRect(); if (x.textContent && x.getClientRects().length && q.right > r.right + 0.5) out.push(`"${x.textContent.trim()}" is cut ${Math.round(q.right - r.right)} px short`); } return out; });
  const beside = async (page) => { const [on, n, link] = await page.evaluate(() => { const vis = (id) => document.getElementById(id).getClientRects().length > 0; return [vis("vwTable"), document.querySelectorAll("#vwRows tbody tr").length, vis("vwAll")]; }); return on && n >= 3 && !link ? [] : [`the table ${on ? `has ${n} rows` : "is not there"}${link ? " and a link stands for it" : ""}`]; };
  const lean = async (width, height, o = {}) => { const m = await W.open({ width, height, ...o, api: thin() }), out = [...await legend(m.page), ...await fits(m.page, "few strikes", { scrolls: Boolean(o.touch) }), ...await clear(m.page, "few strikes")]; await m.ctx.close(); return out; };
  for (const [w, h] of sizes([[2560, 1440], [1920, 1080], [1440, 900], [1024, 768]])) {
    const m = await W.open({ width: w, height: h, api: { lk: () => strips() } });
    clean([...await fits(m.page, `${w}x${h}`), ...await clear(m.page, `${w}x${h}`)], `${w}x${h}: one screen, nothing clipped, no small target, the card and its table show all of themselves`);
    const tall = [await height(m.page)];
    for (const id of ["quiet", "wild", "lower", "market"]) { await press(m.page, id); tall.push(await height(m.page)); clean([...await fits(m.page, `${w}x${h} ${id}`), ...await clear(m.page, `${w}x${h} ${id}`), ...(h >= 880 ? await beside(m.page) : [])], `${w}x${h}: and with the ${id} view${h >= 880 ? ", the table beside it" : ""}`); }
    eq(tall.filter((x) => x !== tall[0]), [], `${w}x${h}: THE PICTURE KEEPS ONE HEIGHT whatever the view, so nothing moves under the hand`);
    clean(await lean(w, h), `${w}x${h}: a name with few quoted strikes stands as whole, its longer legend in one piece`);
    await press(m.page, "wild");
    clean([...await longest(m.page), ...await fits(m.page, `${w}x${h} longest`)], `${w}x${h}: the longest runner-up is read whole`);
    if (w === 2560) ok(await m.page.locator("#vwTable").isVisible() && await m.page.locator("#vwRows tbody tr").count() >= 10, "2560x1440: the table stands beside every view");
    await m.ctx.close();
  }
  const column = (page) => page.evaluate(() => ({ cards: ["vwCard", "vwTable", "vwAll"].filter((id) => document.getElementById(id).getClientRects().length > 0).join(), rows: document.querySelectorAll("#vwRows tbody tr").length, stake: document.querySelector(".vw-stake-p").clientHeight, more: [...document.querySelectorAll("#vwOthers .vw-other")].filter((e) => e.getClientRects().length).length }));
  const laptop = async (m, { more = 0, rows = 3 } = {}) => {
    const was = await column(m.page), out = [];
    if (was.cards !== "vwCard,vwTable,vwAll" || was.rows < 3) out.push(`it opens with ${was.cards} and ${was.rows} rows`);
    for (const id of ["higher", "quiet", "wild", "lower"]) {
      await press(m.page, id);
      const is = await column(m.page);
      if (is.cards !== was.cards || is.rows < rows) out.push(`the ${id} view turns ${was.cards} into ${is.cards} with ${is.rows} rows`);
      if (!(is.stake >= 72 && is.stake <= 100)) out.push(`the ${id} view's stake is ${is.stake} px tall`);
      if (is.more < more) out.push(`the ${id} view names ${is.more} runners-up`);
      out.push(...await fits(m.page, id), ...await clear(m.page, id));
    }
    return out;
  };
  for (const [w, h] of sizes([[1440, 820], [1366, 768], [1280, 720]])) { const m = await W.open({ width: w, height: h, api: { lk: () => strips() } }); clean(await laptop(m, { more: h >= 820 ? 1 : 0, rows: h >= 760 ? 3 : 2 }), `LAPTOP ${w}x${h}: the first touch leaves the column as it was, card, table and link, with a stake of one height and nothing cut`); await m.ctx.close(); }
  const leaves = async (m) => { await press(m.page, "quiet"); return m.page.evaluate(() => {
    const s = window.FlowsUI.view.stage, L = s.layout, cv = document.getElementById("vwCanvas"), g = cv.getContext("2d"), k = cv.width / L.W, Y = L.foot - 3, out = [];
    let ends = 0;
    for (let x = 3; x < L.W - 3; x++) {
      const a = s.at(s.ideal, x) - Y, b = s.at(s.ideal, x + 1) - Y;
      if (a * b > 0 || a === b) continue;
      ends++;
      const d = g.getImageData(Math.round((x - 4) * k), Math.round((L.foot - 5.5) * k), Math.round(9 * k), Math.round(5 * k)).data; let most = 0; for (let i = 3; i < d.length; i += 4) most = Math.max(most, d[i]);
      if (!(most > 60)) out.push(`the ideal leaves the picture at ${Math.round(x)} px and its line stops above the axis`);
    }
    return ends ? out : ["the ideal never leaves the picture, so nothing was judged"];
  }); };
  for (const o of [{}, { width: 390, height: 844, touch: true, dpr: 2 }]) if (sizes([[o.width || 1440, o.height || 900]]).length) { const m = await W.open(o); clean(await leaves(m), `${o.width || 1440} px: a line that runs out of the picture runs to its edge`); await m.ctx.close(); }
  const lowest = async (m) => { const out = []; for (const id of ["quiet", "wild"]) { await press(m.page, id); out.push(...await fits(m.page, `1440x880 ${id}`), ...await beside(m.page)); } return out; };
  for (const [w, h] of sizes([[1440, 880]])) { const m = await W.open({ width: w, height: h }); clean(await lowest(m), `${w}x${h}: the lowest desk that keeps the table shows four legs, the runners-up and every row whole`); await m.ctx.close(); }
  const oneRow = (page) => page.evaluate(() => { const t = document.querySelector(".vw-title"), px = document.getElementById("vwPx"), was = px.innerHTML; px.replaceChildren(Object.assign(document.createElement("strong"), { textContent: "289.88" }), Object.assign(document.createElement("span"), { textContent: "Dec 21, 23:16 TRT" })); const tops = [...t.children].filter((e) => e.getClientRects().length && e.tagName !== "H1").map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.className, r.top + r.height / 2]; }); px.innerHTML = was; const mid = tops[0][1]; return tops.filter(([, y]) => Math.abs(y - mid) > 12).map(([id]) => `${id} falls to a row of its own`); });
  for (const [w, h] of sizes([[390, 844], [360, 640], [320, 568]])) {
    const m = await W.open({ width: w, height: h, touch: true, dpr: 2 });
    clean([...await fits(m.page, `${w}x${h}`, { scrolls: true }), ...await clear(m.page, `${w}x${h}`)], `PHONE ${w}x${h}: no sideways scroll, nothing clipped or cut short`);
    const seen = await m.page.evaluate(() => { const bar = document.getElementById("fxTabs"), low = bar && bar.getClientRects().length ? bar.getBoundingClientRect().top : innerHeight, up = (id) => document.getElementById(id).getBoundingClientRect().bottom <= low + 0.5; return { trade: up("vwTrade"), plot: up("vwPlot"), exps: up("vwExps"), presets: up("vwPresets"), low: [...document.querySelectorAll("#vwExps button, #vwPresets button, #vwOthers button, #vwLab, #vwInfo, #vwShare, #vwFind")].filter((e) => { const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return (r.height < 44 || r.width < 44) && getComputedStyle(e, "::after").content === "none"; }).map((e) => e.id || e.textContent) }; });
    if (h >= 844) eq(seen, { trade: true, plot: true, exps: true, presets: true, low: [] }, `PHONE ${w}x${h}: the structure's name, cost and fit, both curves, the expiries and the presets are all above the tab bar, each target 44 px tall`);
    const d = await texts(m.page), t = truth(DAYS.month), c = t.cards[0], fit = worth(t.law, t.view, c.legs).fit;
    ok(d.trade && d.trade[0] === c.name && d.trade[1].startsWith("costs " + money(crossed(c.legs) * 100, false) + ", fit ") && near(Number(/fit (\d+)%$/.exec(d.trade[1])[1]), fit * 100, 0.55), `PHONE ${w}x${h}: the first screen names the trade: ${d.trade}`);
    clean(await numbers(m.page, t, "site", `${w}x${h}`, { slim: true }), `PHONE ${w}x${h}: and every figure is the one a desk prints`);
    clean(await oneRow(m.page), `PHONE ${w}x${h}: the name, its price with a live time and the info stand in one row`);
    clean(await longest(m.page), `PHONE ${w}x${h}: the longest runner-up is read whole`);
    clean(await lean(w, h, { touch: true, dpr: 2 }), `PHONE ${w}x${h}: a name with few quoted strikes stands as whole, its longer legend in one piece`);
    clean(await edges(m.page, t, `${w}x${h}`), `PHONE ${w}x${h}: the outcomes past each edge are counted there`);
    for (const id of ["quiet", "wild", "lower"]) { await press(m.page, id); clean([...await longest(m.page), ...await fits(m.page, `${w}x${h} ${id}`, { scrolls: true }), ...await clear(m.page, `${w}x${h} ${id}`), ...await edges(m.page, truth(DAYS.month, id), `${w}x${h} ${id}`)], `PHONE ${w}x${h}: and with the ${id} view`); }
    await press(m.page, "market");
    eq((await texts(m.page)).guide, ["Drag the curve to move it.", "Drag an end to widen or lean it.", "Pinch to widen both ends."], `PHONE ${w}x${h}: the guide names what a thumb can do, not a wheel`);
    await m.ctx.close();
  }
  const still = await W.open({ height: 820 });
  const jump = await still.page.evaluate(() => new Promise((done) => { document.querySelector('[data-p="higher"]').click(); requestAnimationFrame(() => requestAnimationFrame(() => done(window.FlowsUI.view.state().view.c))); }));
  ok(near(jump, presetView(truth(DAYS.month).law, "higher").c, 1e-9), "REDUCED MOTION: a preset is there on the next frame");
  await still.page.click("#vwAll");
  const sheet = await still.page.evaluate(() => { const d = document.getElementById("vwPrices"); return [d.open, d.querySelector("table").rows.length, d.textContent.includes("Jan 15: chance below, and what it pays")]; });
  ok(sheet[0] && sheet[1] >= 6 && sheet[2], "TABLE: the picture has its twin in figures behind one press, and says what it holds");
  await still.page.keyboard.press("Escape");
  await still.page.evaluate(AXE);
  clean(await still.page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"], runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] } })).violations.map((v) => v.id + ": " + v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", "))), "AXE finds nothing on the page");
  const canvas = (await texts(still.page)).canvas, th = truth(DAYS.month, "higher");
  ok(canvas.includes(px(th.market[0])) && canvas.includes(th.cards[0].name) && canvas.includes(sentence(th, "mine", DAYS.month)), "the canvas has a sentence for a screen reader");
  await still.ctx.close();
  const plain = await W.open({ forced: "active" });
  const ink = await plain.page.evaluate(() => { const s = window.FlowsUI.view.stage, L = s.layout, c = document.getElementById("vwCanvas"), k = c.width / L.W, x = L.W * 0.4, p = c.getContext("2d").getImageData(Math.round(x * k), Math.round(s.at(s.yours, x) * k) - 2, 1, 5).data, best = [0, 1, 2, 3, 4].reduce((v, i) => (p[4 * i + 3] > p[4 * v + 3] ? i : v), 0) * 4; return [p[best + 3], Math.max(p[best], p[best + 1], p[best + 2]), getComputedStyle(document.querySelector('.vw-exp[aria-checked="true"]')).outlineStyle]; });
  ok(ink[0] > 200 && ink[1] > 150 && ink[2] === "solid", `FORCED COLOURS: your curve is a plain line and the chosen expiry is marked (${ink})`);
  await plain.ctx.close();

  const sunk = async (page) => { await press(page, "higher"); return page.evaluate(() => { const s = window.FlowsUI.view.stage, L = s.layout; let low = 0; for (let x = L.W * 0.12; x < L.W * 0.9; x += 4) low = Math.max(low, s.at(s.ideal, x) - L.payBot); return low > 0.5 ? [`the ideal runs ${low.toFixed(1)} px under its picture`] : []; }); };
  const deep = await W.open();
  clean(await sunk(deep.page), "THE IDEAL'S LOSSES stand inside the picture");
  await deep.ctx.close();

  const resized = async (page) => {
    await page.evaluate(() => { const c = document.getElementById("vwCanvas"), lit = () => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 64) if (d[i] > 8) n++; return n; }; window.lit = []; new ResizeObserver(() => window.lit.push(lit())).observe(document.getElementById("vwPlot")); });
    await page.waitForFunction(() => window.lit.length === 1);
    await page.setViewportSize({ width: 1300, height: 820 });
    await page.waitForFunction(() => window.lit.length > 1);
    const seen = await page.evaluate(() => window.lit.slice(1));
    return seen.some((n) => n < 500) ? [`in the step that changed its size the picture held ${Math.min(...seen)} lit points`] : [];
  };
  const broken = async (page) => {
    await press(page, "higher");
    return page.evaluate(() => {
      const s = window.FlowsUI.view.stage, L = s.layout, c = document.getElementById("vwCanvas"), k = c.width / L.W, o = s.frame, x = L.W * 0.36, out = [];
      for (const [name, ys, least, most] of [["the options' curve", s.market, 120, 0], ["your curve", s.yours, 235, 0.3]]) {
        const y = s.at(ys, x), q = { x0: x - 20, x1: x + 20, y0: y - 7, y1: y + 6 }, hot = (labels) => { s.draw({ ...o, labels }); const d = c.getContext("2d").getImageData(Math.round(q.x0 * k), Math.round(q.y0 * k), Math.round(40 * k), Math.round(13 * k)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if ((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) * d[i + 3] / 255 > least) n++; return n; };
        const whole = hot([]), cut = hot([q]);
        if (!(whole > 20)) out.push(`${name} is not where it should be: ${whole} bright points`);
        if (cut > whole * most) out.push(`${name} runs through a grip's price: ${cut} of ${whole} bright points`);
      }
      s.draw(o);
      return out;
    });
  }, gap = await W.open();
  clean(await broken(gap.page), "A CURVE IS BROKEN UNDER A GRIP'S PRICE, so the figure is read on the ground and not on the line");
  await gap.ctx.close();

  const wider = await W.open();
  clean(await resized(wider.page), "A CHANGED SIZE is drawn in the same step, so no empty picture is ever shown");
  clean(await fits(wider.page, "1300x820"), "and the page still stands as one screen");
  await wider.ctx.close();

  const small = { width: 1024, height: 768 }, phone = { width: 390, height: 844, touch: true, dpr: 2 }, stand = (o, id) => async (m) => { if (id) await press(m.page, id); return [...await fits(m.page, "plant", o), ...await clear(m.page, "plant")]; };
  await plants([
    ["the page scrolls on a desk", swap(CSS, [["height: 100vh; height: 100dvh; min-height: 680px; overflow: hidden;", "height: 108dvh; min-height: 680px; overflow: hidden;"]]), stand()],
    ["the legend is measured before its words are in it", swap(VIEWJS, [["    if (box.dataset.fit !== fit) {", "    if (false) {"]]), (m) => legend(m.page), { api: thin() }],
    ["the table's last column runs off", swap(VIEWJS, [["const heads = [\"Price\", \"Options\", kind() === \"site\" ? \"Model\" : \"You\", \"Ideal\"];", "const heads = [\"Price\", \"Options, below\", kind() === \"site\" ? \"The model, below\" : \"You, below\", \"Ideal pays\"];"]]), stand(), small],
    ["the table's words are cut short", swap(VIEWJS, [["const headed = () => \"chance below, and \"", "const headed = () => \"the chance of a price below each one, and \""]]), stand({ scrolls: true }), { ...phone, width: 320, height: 568 }],
    ["the presets run off a phone", swap(CSS, [[".vw #vwTop > .vw-presets { order: 3; margin: 0 -14px -8px; padding: 0 6px; }", ".vw #vwTop > .vw-presets { order: 3; margin: 0; overflow: visible; }"]]), stand({ scrolls: true }), phone],
    ["the table leaves when the reader takes the curve", swap(CSS, [["grid-row: 4; margin-bottom: 12px; }\n  .vw > .vw-table, .vw:not([data-bare]) > .vw-table { display: flex; }\n", "grid-row: 4; margin-bottom: 12px; }\n"]]), async (m) => { await press(m.page, "higher"); return beside(m.page); }],
    ["a long runner-up is cut on a small desk", swap(CSS, [[".vw-other b { display: block; color: var(--label-1); font-weight: 500; }", ".vw-other b { display: block; overflow: hidden; color: var(--label-1); font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }"]]), async (m) => { await press(m.page, "wild"); return longest(m.page); }, { width: 1024, height: 768 }],
    ["the first touch takes the table from a laptop", swap(CSS, [["  .vw > .vw-table, .vw:not([data-bare]) > .vw-table { display: flex; }\n  .vw[data-bare] #vwAll { display: inline-flex; }\n", ""]]), (m) => laptop(m, { more: 1 }), { height: 820 }],
    ["a laptop's stake pushes the runners-up out", swap(CSS, [["  .vw-stake-p { flex: none; height: 96px; }\n", "  .vw-stake-p { flex: none; height: 190px; }\n"]]), (m) => laptop(m, { more: 1 }), { height: 820 }],
    ["a short table keeps a single price", swap(VIEWJS, [["K.pricesAt(P.ticksOf, a, b, count, st.card.engine.spot)", "P.ticksOf(a, b, count)"]]), (m) => laptop(m), { width: 1366, height: 768 }],
    ["a laptop's card is cut at its foot", swap(CARD, [["    squeeze($(\"vwFlow\"), $(\"vwOthers\"));\n", ""]]), (m) => laptop(m, { rows: 2 }), { width: 1280, height: 720 }],
    ["the ideal's line stops above the axis", swap(STAGE, [["tall = L.foot - y0;", "tall = L.payBot - y0 + 6;"]]), leaves],
    ["a small window cuts the table's last row", swap(VIEWJS, [["rows.length)), 24, 48)", "rows.length)), 48, 48)"]]), (m) => laptop(m, { rows: 2 }), { width: 1280, height: 720 }],
    ["the stake takes the table's room", swap(CSS, [["height: clamp(120px, 14vh, 216px);", "height: 380px;"]]), async (m) => { await press(m.page, "quiet"); return [...await fits(m.page, "plant"), ...await beside(m.page)]; }],
    ["the best of a narrow structure is not named", swap(STAGE, [["        for (const t of o.tags) {\n", "        for (const t of o.tags) {\n          if (!t.open && xOf(t.b) - xOf(t.a) < 120) continue;\n"]]), async (m) => { await press(m.page, "quiet"); return numbers(m.page, truth(DAYS.month, "quiet"), "mine"); }, { api: { lk: () => strips() } }],
    ["the card is cut at 1024 by 768", swap(CSS, [[".vw-stake { flex: 1 1 0; display: flex; flex-direction: column; min-height: 168px; }", ".vw-stake { flex: none; display: flex; flex-direction: column; min-height: 420px; }"]]), stand({}, "quiet"), small],
    ["a grip's price on a phone hides the count at its edge", swap(STAGE, [["[over(yours), ...[0, 14, 28, 42, 56].map((d) => both - d)].map((y) => ({ y }))", "[over(yours)].map((y) => ({ y }))"]]), async (m) => { const out = await edges(m.page, truth(DAYS.month), "plant"); for (const id of ["quiet", "wild", "lower"]) { await press(m.page, id); out.push(...await edges(m.page, truth(DAYS.month, id), id)); } return out; }, phone],
    ["a long runner-up is cut on a phone", swap(CSS, [[".vw-other small { display: block; color", ".vw-other small { display: block; overflow: hidden; white-space: nowrap; color"], [".vw-other b { display: block; color", ".vw-other b { display: block; overflow: hidden; white-space: nowrap; color"]]), (m) => longest(m.page), { ...phone, width: 360, height: 640 }],
    ["the way to copy the link falls to a second row on the smallest phone", swap(CSS, [["  .vw #vwShare { display: none; }\n", ""]]), (m) => oneRow(m.page), { ...phone, width: 320, height: 568 }],
    ["a phone is told to scroll", swap(VIEWJS, [["matchMedia(\"(pointer: coarse)\").matches ? \"Pinch to widen both ends.\" : \"Scroll or pinch to widen both ends.\"", "\"Scroll or pinch to widen both ends.\""]]), async (m) => { await press(m.page, "market"); return (await texts(m.page)).guide.filter((x) => /scroll/i.test(x)); }, phone],
    ["a phone does not name the trade first", swap(CSS, [[".vw-trade:not([hidden]) { display: flex;", ".vw-trade:not([hidden]) { display: none;"]]), async (m) => ((await texts(m.page)).trade ? [] : ["no trade is named"]), phone],
    ["a changed size leaves the picture empty until the next frame", swap(VIEWJS, [["goals(); paintCard(); ease(0); paint(); last = 0; wake();", "goals(); paintCard(); last = 0; wake();"]]), (m) => resized(m.page)],
    ["a grip's price stands on the options' curve", swap(STAGE, [["past(market, o.labels, () => {", "past(market, [], () => {"]]), (m) => broken(m.page)],
    ["a grip's price stands on your curve", swap(STAGE, [["past(yours, o.labels,", "past(yours, [],"]]), (m) => broken(m.page)],
    ["the four figures push the picture down", swap(CSS, [["  .vw-lead { flex-wrap: wrap; align-content: flex-start; min-height: 67px; }", "  .vw-lead { flex-wrap: wrap; }"]]), async (m) => { const a = await height(m.page); await press(m.page, "market"); const b = await height(m.page); return a === b ? [] : [`the picture is ${a} px tall with a trade and ${b} px without`]; }, small],
    ["the ideal's losses fall out of the picture", swap(VIEWJS, [["floor = Math.min(lo, Math.max(deep, 2 * lo));", "floor = lo;"]]), (m) => sunk(m.page)],
  ]);
}

await W.browser.close();
console.log(`flows-view-render ${RUNS.join(", ")}: ${checks} checks passed, ${planted} planted wrong builds caught`);
