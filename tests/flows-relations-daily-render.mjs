import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./lib/browser.mjs";
import { openMarket, alertsFixture, universeFixture } from "./lib/market-fixtures.mjs";
import { buildRelations, relationsOf } from "../shared/flows-relations.js";
import { makeWorld } from "./lib/relations-world.mjs";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const REL = "/assets/js/flows-relations.js";
const SRC = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", REL), "utf8");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (d) => MON[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10));
const two = (hundredths) => (hundredths / 100).toFixed(2);
const grouped = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

const WORLD = makeWorld({ seed: 5, groups: [{ size: 24, load: 0.72 }, { size: 8, load: 0.72 }, { size: 6, load: 0.75 }, { size: 4, load: 0.8 }], singles: 40 });
for (const n of WORLD.input.names) if (/^SYG2/.test(n.t)) n.sector = Number(n.t.slice(-2)) % 2 ? "Sector 1" : "Sector 2";
const PAYLOAD = buildRelations(WORLD.input);
const QUIET = buildRelations(makeWorld({ seed: 11, singles: 44, marketVol: 0.02 }).input);
const THIN = buildRelations({ ...WORLD.input, market: null });
const T = PAYLOAD.t;
const B = PAYLOAD.basis;
const GROUPS = PAYLOAD.groups.map((g) => ({ members: g.m.map((i) => T[i]), r: g.r, sector: g.sec >= 0 ? PAYLOAD.sectors[g.sec] : null }));
const partners = (t) => { const flat = PAYLOAD.p[T.indexOf(t)], out = []; for (let k = 0; k < flat.length; k += 2) out.push([T[flat[k]], flat[k + 1]]); return out; };
const edges = (shown) => { const set = new Set(shown), out = new Map(); for (const t of shown) for (const [q, r] of partners(t)) if (set.has(q)) out.set([t, q].sort().join("|"), r); return out; };
const name = (g) => g.members.slice(0, 2).join(" · ") + (g.members.length > 2 ? " +" + (g.members.length - 2) : "");
const said = (g) => g.members.slice(0, 2).join(", ") + (g.members.length > 2 ? " and " + (g.members.length - 2) + " more" : "") + ": average " + two(g.r) + " over " + B.window + " sessions.";

assert.equal(PAYLOAD.status, "ok");
assert.deepEqual(GROUPS.map((g) => g.members.length), [24, 8, 6, 4], "the fixture world holds four groups, the first larger than the ring");
assert.ok(GROUPS[0].sector === "Sector 0" && GROUPS[2].sector === null && PAYLOAD.cross.length > 0 && PAYLOAD.pairs.length === 40, "one group is of mixed sectors and some held pairs cross sectors");
assert.ok(QUIET.status === "ok" && QUIET.groups.length === 0 && QUIET.pairs.length === 0 && THIN.status === "thin");

const read = (page) => page.evaluate(() => {
  const root = document.getElementById("mkRelations");
  const text = (sel) => { const el = root.querySelector(sel); return el ? el.textContent : null; };
  return {
    layer: [...root.querySelectorAll(".rl-bar > .rl-seg:first-child button")].map((b) => [b.dataset.l, b.textContent, b.getAttribute("aria-pressed")]),
    state: root.querySelector(".rl").dataset.state,
    stats: text(".rl-stats"), read: text(".rl-read"), note: text(".rl-note"), empty: text(".nm-empty"), emptyKind: (root.querySelector(".nm-empty") || { dataset: {} }).dataset.empty || null,
    none: text(".rl-none"), head: text(".rl-lh"), more: text(".rl-list > .nm-link"),
    nodes: [...root.querySelectorAll(".rl-node")].map((n) => ({ t: n.dataset.t, pressed: n.getAttribute("aria-pressed"), label: n.getAttribute("aria-label") })),
    chords: [...root.querySelectorAll(".rl-chord")].map((c) => ({ a: c.dataset.a, b: c.dataset.b, w: Number(c.getAttribute("stroke-width")), cls: c.getAttribute("class") })),
    rows: [...root.querySelectorAll(".rl-pair")].map((r) => ({ group: r.dataset.g || null, pressed: r.getAttribute("aria-pressed"), cells: [...r.children].map((c) => c.textContent), label: r.getAttribute("aria-label") })),
    sub: [...root.querySelectorAll(".rl-sub button")].map((b) => [b.dataset.v, b.getAttribute("aria-pressed")]),
    open: (() => { const a = root.querySelector(".rl-open"); return a ? [a.textContent, a.getAttribute("href")] : null; })(),
  };
});

const audit = (page) => page.evaluate(() => {
  const out = [];
  const root = document.getElementById("mkRelations"), mod = document.getElementById("mkRelationsCard").getBoundingClientRect();
  const doc = document.documentElement;
  if (doc.scrollHeight > innerHeight + 1) out.push("the page scrolls: " + doc.scrollHeight + " over " + innerHeight);
  if (doc.scrollWidth > innerWidth + 1) out.push("the page scrolls sideways");
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
  for (const el of root.querySelectorAll(".rl-node circle, .rl-pair, .rl-seg button, .rl-read, .rl-note, .rl-stats")) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.left < mod.left - 1 || r.right > mod.right + 1 || r.top < mod.top - 1 || r.bottom > mod.bottom + 1) out.push("outside the module: " + (el.className.baseVal || el.className || el.tagName) + " " + (el.textContent || "").slice(0, 24));
  }
  const ring = root.querySelector(".rl-ring");
  if (ring && shown(ring)) {
    const box = ring.getBoundingClientRect();
    const labels = [...root.querySelectorAll(".rl-node .rl-lb")].map((t) => [t.textContent, t.getBoundingClientRect()]);
    for (const [t, r] of labels) if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) out.push("a ring label is cut: " + t);
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) {
      const a = labels[i][1], b = labels[j][1];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push("ring labels overlap: " + labels[i][0] + " and " + labels[j][0]);
    }
  }
  for (const hit of root.querySelectorAll(".rl-hit")) { if (shown(hit) && hit.getBoundingClientRect().width < 43.5) out.push("a ring node's hit area is under 44 px"); }
  if (matchMedia("(pointer: coarse)").matches) for (const b of root.querySelectorAll(".rl-seg button, .rl-pair")) { if (shown(b) && b.getBoundingClientRect().height < 43.5) out.push("a touch target under 44 px: " + b.textContent.slice(0, 20)); }
  return out;
});

async function tab(page) {
  await page.click("#mkT-relations");
  await page.waitForSelector("#mkRelations .rl-bar", { timeout: 15000 });
}
const settled = (page, f, arg) => page.waitForFunction(f, arg, { timeout: 15000 }).then(() => true, () => false);

async function battery(browser, patch = null, parts = ["main", "states", "quiet"]) {
  const fails = [];
  fails.count = 0;
  const say = (cond, msg) => { fails.count++; if (!cond) fails.push(msg); };
  const opening = (o) => openMarket(browser, { patch, alerts: alertsFixture({ n: 220, seed: 5 }), universe: universeFixture(), ...o });

  if (parts.includes("main")) {
    const { context, page, errors } = await opening({ relations: PAYLOAD });
    try {
      await tab(page);
      say(await settled(page, () => document.querySelectorAll("#mkRelations .rl-node").length > 0), "the ring draws");
      let s = await read(page);
      say(JSON.stringify(s.layer) === JSON.stringify([["D", "Daily moves", "true"], ["A", "Flow: active", "false"], ["L", "Flow: lean", "false"], ["P", "Flow: beyond", "false"]]), "THE TAB OPENS ON DAILY MOVES, and the flow relations are named as flow: " + JSON.stringify(s.layer));
      say(s.state === "ok" && s.empty === null, "with a payload the view is drawn, not an empty state");
      say(s.stats === grouped(T.length) + " names · " + B.window + " sessions to " + day(B.to) + " · " + GROUPS.length + " groups", "the stats line gives names, the window with its last session, and the group count: " + s.stats);
      say(s.note === "Daily moves beyond the market. 5% false discovery rate over " + grouped(B.tested) + " pairs. Not a forecast.", "the note states the rate and the number of pairs tested: " + s.note);
      say(s.read === said(GROUPS[0]) + " The ring shows 18.", "the status names the open group, its average and how many the ring shows: " + s.read);
      say(JSON.stringify(s.nodes.map((n) => n.t)) === JSON.stringify(GROUPS[0].members.slice(0, 18)), "THE RING HOLDS THE GROUP'S 18 MOST CENTRAL NAMES, in the payload's order");
      const want = edges(GROUPS[0].members.slice(0, 18));
      const got = new Map(s.chords.map((c) => [[c.a, c.b].sort().join("|"), c.w]));
      say(got.size === want.size && [...want.keys()].every((k) => got.has(k)), "A LINE JOINS TWO NAMES ONLY WHEN ONE IS AMONG THE OTHER'S LISTED PARTNERS AND BOTH ARE ON THE RING: " + got.size + " drawn, " + want.size + " expected");
      say([...want].every(([k, r]) => Math.abs((got.get(k) || 0) - (1 + 3 * r / 100)) < 1e-9), "a line's width is 1 + 3 times the correlation");
      say(s.chords.every((c) => !/ off| on/.test(c.cls)), "with no name chosen no line is dimmed");
      say(s.head === GROUPS.length + " groups of " + GROUPS.reduce((n, g) => n + g.members.length, 0) + " names", "the list head counts groups and grouped names: " + s.head);
      say(s.rows.length === GROUPS.length && s.rows.every((r, k) => r.group === String(k) && JSON.stringify(r.cells) === JSON.stringify([name(GROUPS[k]), GROUPS[k].sector || "Mixed sectors", two(GROUPS[k].r), GROUPS[k].members.length + " names"])),
        "EACH GROUP ROW GIVES ITS TWO LEAD NAMES, ITS SECTOR OR MIXED, ITS AVERAGE AND ITS SIZE: " + JSON.stringify(s.rows.map((r) => r.cells)));
      say(s.rows[0].pressed === "true" && s.rows.slice(1).every((r) => r.pressed === "false") && s.rows[0].label === said(GROUPS[0]), "the open group's row is pressed and spoken as its sentence");
      say((await audit(page)).length === 0, "1440: " + (await audit(page)).join("; "));

      await page.click("#mkRelations .rl-grp[data-g='2']");
      s = await read(page);
      say(JSON.stringify(s.nodes.map((n) => n.t)) === JSON.stringify(GROUPS[2].members) && s.read === said(GROUPS[2]) && s.rows[2].pressed === "true", "choosing a group draws its members and says its sentence, with no ring note when all fit: " + s.read);

      const pick = GROUPS[2].members[1];
      await page.click(`#mkRelations .rl-node[data-t='${pick}'] .rl-hit`);
      s = await read(page);
      const near = partners(pick);
      say(s.read === pick + " (" + (WORLD.input.names.find((n) => n.t === pick).sector) + ") moves with " + near.map(([q, r]) => q + " " + two(r)).join(", ") + ". Open " + pick, "A CHOSEN NAME LISTS ITS PARTNERS, STRONGEST FIRST: " + s.read);
      say(s.open && s.open[0] === "Open " + pick && s.open[1] === "/flows/ticker/?t=" + pick, "with a link to its page");
      say(s.chords.length > 0 && s.chords.every((c) => (c.a === pick || c.b === pick ? / on$/.test(c.cls) : / off$/.test(c.cls))), "its lines are lit and the others dimmed");
      say(s.nodes.find((n) => n.t === pick).pressed === "true", "and its node is pressed");

      await page.click("#mkRelations .rl-grp[data-g='1']");
      s = await read(page);
      say(s.read === said(GROUPS[1]) && s.open === null && s.chords.every((c) => !/ off| on/.test(c.cls)), "CHOOSING ANOTHER GROUP LETS GO OF THE NAME: " + s.read);

      await page.focus(`#mkRelations .rl-node[data-t='${GROUPS[1].members[0]}']`);
      await page.keyboard.press("Enter");
      s = await read(page);
      say(s.nodes[0].pressed === "true" && s.read.startsWith(GROUPS[1].members[0] + " "), "a node is chosen from the keyboard");
      say(await page.evaluate((t) => document.activeElement && document.activeElement.dataset && document.activeElement.dataset.t === t, GROUPS[1].members[0]), "and focus stays on it after the redraw");

      await page.click("#mkRelations .rl-sub button[data-v='pairs']");
      s = await read(page);
      const rowsFor = (list) => list.map((p) => [T[p[0]] + " ↔ " + T[p[1]], two(p[2]), "[" + two(p[3]) + ", " + two(p[4]) + "]"]);
      say(s.head === "Strongest of " + grouped(B.held) + " held pairs", "the pairs list is headed by the count of held pairs: " + s.head);
      say(s.rows.length > 0 && s.rows.every((r, k) => r.cells[0] === rowsFor(PAYLOAD.pairs)[k][0] && r.cells[2] === rowsFor(PAYLOAD.pairs)[k][1] && r.cells[3] === rowsFor(PAYLOAD.pairs)[k][2]), "THE PAIRS LIST PRINTS EACH PAIR'S CORRELATION AND INTERVAL, strongest first: " + JSON.stringify(s.rows[0]));
      say(s.more === "Show all " + PAYLOAD.pairs.length, "and offers the rest: " + s.more);
      await page.click("#mkRelations .rl-list > .nm-link");
      const dlg = await page.evaluate(() => { const d = document.querySelector("#mkRelations dialog"); return { open: d.open, rows: d.querySelectorAll("tbody tr").length, head: [...d.querySelectorAll("thead th")].map((x) => x.textContent) }; });
      say(dlg.open && dlg.rows === PAYLOAD.pairs.length && dlg.head.join() === "Pair,Sectors,Correlation,95% interval,First half,Second half", "Show all opens every pair with both halves: " + JSON.stringify(dlg));
      await page.keyboard.press("Escape");
      say(await page.evaluate(() => !document.querySelector("#mkRelations dialog").open), "and Escape closes it");

      await page.click("#mkRelations .rl-sub button[data-v='cross']");
      s = await read(page);
      say(s.rows.length > 0 && s.rows.every((r) => / \/ /.test(r.cells[1])) && s.rows[0].cells[0] === T[PAYLOAD.cross[0][0]] + " ↔ " + T[PAYLOAD.cross[0][1]], "across sectors lists only pairs whose two sectors differ: " + JSON.stringify(s.rows[0]));

      await page.click("#mkRelations .rl-seg button[data-l='A']");
      say(await settled(page, () => document.querySelector("#mkRelations .rl-seg button[data-l='A']").getAttribute("aria-pressed") === "true" && document.querySelectorAll("#mkRelations .rl-chord").length === 0), "the flow relations are one press away and draw their own ring");
      await page.click("#mkRelations .rl-seg button[data-l='D']");
      s = await read(page);
      say(s.sub.find((x) => x[0] === "cross")[1] === "true" && s.nodes.length === GROUPS[1].members.length, "and coming back keeps the group and the list that were open");
      say(page.seen.filter((p) => p.startsWith("/api/flows/relations")).length === 1, "THE LAYER COSTS ONE REQUEST: " + page.seen.filter((p) => p.startsWith("/api/flows/relations")).length);
      say(errors.length === 0, "no page error: " + errors.join("; "));
    } catch (error) {
      fails.push("the main scenario threw: " + String(error.message).split("\n").slice(0, 12).join(" / "));
    } finally {
      await context.close();
    }
  }

  for (const [label, o, kind, text] of parts.includes("states") ? [
    ["pending", {}, "pending", "The nightly writes this after the close."],
    ["thin", { relations: THIN }, "quiet", "Not enough history tonight: " + THIN.reason],
    ["failed", { relationsStatus: 500 }, "unavailable", "Unavailable: HTTP 500"],
  ] : []) {
    const { context, page } = await opening(o);
    try {
      await tab(page);
      await settled(page, (t) => { const e = document.querySelector("#mkRelations .nm-empty"); return !!e && e.textContent === t; }, text);
      const s = await read(page);
      say(s.empty === text && s.emptyKind === kind && s.nodes.length === 0 && s.rows.length === 0, `A ${label.toUpperCase()} PAYLOAD IS ONE SENTENCE WITH ITS REASON, never an empty ring: ` + JSON.stringify([s.empty, s.emptyKind]));
      say(s.layer.length === 4 && s.layer[0][2] === "true", label + ": the layer switch stays, so the flow relations can still be read");
    } catch (error) {
      fails.push(label + " threw: " + String(error.message).split("\n")[0]);
    } finally {
      await context.close();
    }
  }

  if (parts.includes("quiet")) {
    const { context, page } = await opening({ relations: QUIET });
    try {
      await tab(page);
      await settled(page, () => /No group/.test((document.querySelector("#mkRelations .nm-empty") || {}).textContent || ""));
      let s = await read(page);
      say(s.empty === "No group tonight." && s.none === "No group tonight: no three names averaged 0.5 or more together." && s.rows.length === 0, "A NIGHT WITH NO GROUP SAYS SO, in the ring and in the list: " + JSON.stringify([s.empty, s.none]));
      say(s.stats === grouped(QUIET.t.length) + " names · " + QUIET.basis.window + " sessions to " + day(QUIET.basis.to) + " · 0 groups", "and still says what was read: " + s.stats);
      await page.click("#mkRelations .rl-sub button[data-v='pairs']");
      s = await read(page);
      say(s.none === "No pair is held tonight." && s.rows.length === 0, "and no held pair is said in words: " + s.none);
    } catch (error) {
      fails.push("the quiet night threw: " + String(error.message).split("\n")[0]);
    } finally {
      await context.close();
    }
  }
  return fails;
}

const browser = await launch();
const base = await battery(browser);
assert.deepEqual([...base], [], "the page passes its own battery");
checks += base.count;

for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
  const { context, page } = await openMarket(browser, { viewport: { width: w, height: h }, coarse: w < 500, relations: PAYLOAD, alerts: alertsFixture({ n: 220, seed: 5 }), universe: universeFixture() });
  await tab(page);
  await page.waitForSelector("#mkRelations .rl-node", { timeout: 15000 });
  await page.waitForTimeout(300);
  ok((await audit(page)).length === 0, `${w}x${h}, the ring: ` + (await audit(page)).join("; "));
  const shownNodes = await page.evaluate(() => document.querySelectorAll("#mkRelations .rl-node").length);
  ok(w < 500 ? shownNodes === 12 : shownNodes === 18, `${w}: the ring holds ${shownNodes} names, as many as its box has room for`);
  if (w < 900) {
    const before = await page.evaluate(() => getComputedStyle(document.querySelector("#mkRelations .rl-list")).display);
    await page.click("#mkRelations .rl-panes button[data-p='pairs']");
    const after = await page.evaluate(() => [getComputedStyle(document.querySelector("#mkRelations .rl-list")).display, getComputedStyle(document.querySelector("#mkRelations .rl-ring")).display, document.querySelector("#mkRelations .rl-panes button[data-p='pairs']").textContent]);
    ok(before === "none" && after[0] !== "none" && after[1] === "none" && after[2] === "List", `${w}: a narrow screen shows the ring or the list, behind a switch that says List`);
    ok((await audit(page)).length === 0, `${w}x${h}, the list: ` + (await audit(page)).join("; "));
    ok((await page.evaluate(() => document.querySelectorAll("#mkRelations .rl-grp").length)) >= 3, `${w}: the list shows its groups`);
  }
  await context.close();
}

const PLANTS = [
  ["a partner's correlation is read as a whole number", "out.push({ t: names[flat[k]], i: flat[k], r: flat[k + 1] / 100 });", "out.push({ t: names[flat[k]], i: flat[k], r: flat[k + 1] });"],
  ["a group's average is read as a whole number", "return { k, size: g.m.length, r: g.r / 100,", "return { k, size: g.m.length, r: g.r,"],
  ["the ring draws every member", "const shown = g.members.slice(0, ringRoom(w, hh)), set = new Set(shown);", "const shown = g.members, set = new Set(shown);"],
  ["a chosen name dims nothing", '(!dsel ? "" : e.a === dsel || e.b === dsel ? " on" : " off")', '""'],
  ["a thin payload is drawn as pending", 'return { status: "thin", reason: typeof p.reason === "string" ? p.reason : null };', 'return { status: "pending", reason: null };', "states"],
  ["partners are listed weakest first", "      return out;\n    };\n    const wide", "      return out.reverse();\n    };\n    const wide"],
  ["a new group keeps the old name", "onclick: () => { dgroup = g.k; dsel = null; paint(); }", "onclick: () => { dgroup = g.k; paint(); }"],
  ["the stats count pairs as names", 'stats.textContent = F.int(dm.names) + " names', 'stats.textContent = F.int(dm.tested) + " names'],
  ["a failed read loses its reason", '(dst.reason ? ": " + dst.reason : ".")', '"."', "states"],
  ["the window's last day is printed raw", '" sessions to " + F.day(dm.to) + " \\u00B7 " + dm.groups.length', '" sessions to " + dm.to + " \\u00B7 " + dm.groups.length'],
  ["a pair row prints the interval's low end twice", '"[" + F.px(p.lo, 2) + ", " + F.px(p.hi, 2) + "]"', '"[" + F.px(p.lo, 2) + ", " + F.px(p.lo, 2) + "]"'],
  ["across sectors lists every pair", "const all = dview === \"pairs\" ? dm.pairs : dm.cross, top = all.slice(0, cap);", "const all = dm.pairs, top = all.slice(0, cap);"],
  ["the tab opens on a flow relation", 'let layer = withDaily ? "D" : "A"', 'let layer = "A"'],
  ["a line's width ignores the correlation", '"stroke-width": String(1 + 3 * e.r)', '"stroke-width": "2"'],
];
for (const [name, from, to, part = "main"] of PLANTS) {
  ok(SRC.split(from).length === 2, `the planted build "${name}" still applies to the source exactly once`);
  let failed;
  try { failed = await battery(browser, { [REL]: [[from, to]] }, [part]); } catch (error) { failed = ["threw: " + String(error.message).split("\n")[0]]; }
  if (process.env.REL_SHOW) console.log("  " + name + " -> " + failed.length + ": " + (failed[0] || "").slice(0, 110));
  ok(failed.length > 0, `planted wrong build "${name}" is caught (${(failed[0] || "NOT CAUGHT").slice(0, 150)})`);
}

await browser.close();
const view = relationsOf(PAYLOAD, GROUPS[0].members[0]);
ok(view.status === "ok" && view.group.size === 24, "the same payload answers one name's view");
console.log(`flows-relations-daily-render: ${checks} checks, the daily layer of Relations from a payload the leaf built: the ring, the groups, the pairs, the states, three viewports and ${PLANTS.length} planted wrong builds`);
