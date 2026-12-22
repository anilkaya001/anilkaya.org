import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { bootUI } from "./lib/ui-boot.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { DAY, NOW, TOKEN, alertsOf, cutText, money, openWindow, peerOf, plant, split, trt, windowsOf } from "./lib/window-world.mjs";

let checks = 0, PLANTED = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const FILE = "assets/js/flows-now.js";
const HTML = PAGES.nowPage({ username: "test" });
const ROWS = windowsOf(120, 7);
const sum = (list, f) => list.reduce((a, r) => a + f(r), 0);
const newest = (list) => list.slice().sort((a, b) => Date.parse(b.spanStart) - Date.parse(a.spanStart));
const largest = (list) => list.slice().sort((a, b) => b.prem - a.prem);
const pct = (v) => Math.round(v * 100);
function wordOf(r) {
  const s = split(r);
  if (!s.stated) return null;
  const share = s.ask / (s.ask + s.bid);
  if (pct((s.ask + s.bid) / r.prem) < 50) return "thin";
  if (pct(share) < 65 && pct(share) > 35) return "mixed";
  return (r.cp === "C") === (pct(share) >= 65) ? "bullish" : "bearish";
}
const SAID = { bullish: "\u25b2", bearish: "\u25bc", mixed: "\u25c6", thin: "\u25c7", null: "\u25c7" };

{
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const F = bootUI().F;
  const load = (src) => { const ctx = { console, Intl }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx); return ctx.__FlowsNowTest; };
  const src = readFileSync(new URL("../" + FILE, import.meta.url), "utf8");
  const problems = (text) => {
    const N = load(text), bad = [], say = (cond, msg) => { if (!cond) bad.push(msg); };
    const list = N.shape(ROWS, F), s = N.sums(list);
    say(list.length === ROWS.length, "every window is shaped once");
    const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
    say(near(s.up, sum(ROWS, (r) => split(r).up)) && near(s.down, sum(ROWS, (r) => split(r).down)) && near(s.none, sum(ROWS, (r) => split(r).none)) && s.all === sum(ROWS, (r) => r.prem), "the premium that leans up, down and neither way is the independent split's");
    say(list.every((r, i) => (r.word === null ? null : r.word) === wordOf(ROWS[i])), "each window's word is the ask-share rule's");
    say(N.order(list, "new").map((r) => r.at).join() === newest(ROWS).map((r) => Date.parse(r.spanStart)).join(), "newest first is by the start of the window");
    say(N.order(list, "large").map((r) => r.prem).join() === largest(ROWS).map((r) => r.prem).join(), "largest first is by premium");
    const lift = N.order(list, "new", ROWS[5].t), own = list.filter((r) => r.t === ROWS[5].t).length;
    say(lift.slice(0, own).every((r) => r.t === ROWS[5].t) && lift.length === list.length, "a chosen name comes first and nothing is lost");
    const who = N.names(list), by = new Map(ROWS.map((r) => [r.t, 0]));
    for (const r of ROWS) by.set(r.t, by.get(r.t) + r.prem);
    say(who.length === by.size && who.every((n) => near(n.prem, by.get(n.t)) && n.lo <= n.lean + 1e-12 && n.lean <= n.hi + 1e-12) && who.every((n, i) => !i || who[i - 1].prem >= n.prem), "names are ranked by premium and each lean lies in its own bounds");
    const twice = N.shape([ROWS[3], { ...ROWS[3], prem: ROWS[3].prem + 5000 }], F);
    say(twice.length === 1 && twice[0].prem === ROWS[3].prem + 5000, "one window read twice is one row, with the larger premium");
    const told = N.balance(list, F).map((p) => p[0]).join(""), up = sum(ROWS, (r) => split(r).up), down = sum(ROWS, (r) => split(r).down);
    say(told === (up >= down ? money(up) + " bullish against " + money(down) + " bearish; " : money(down) + " bearish against " + money(up) + " bullish; ") + money(sum(ROWS, (r) => split(r).none)) + " has no stated side.", "the sentence is the three sums: " + told);
    const lately = N.lately(list, NOW, F), last = ROWS.filter((r) => NOW - Date.parse(r.spanStart) <= 9e5);
    say(lately && lately.map((p) => p[0]).join("") === "Last 15 minutes: " + last.length + (last.length === 1 ? " window, " : " windows, ") + money(sum(last, (r) => r.prem)) + ".", "the last quarter of an hour is counted from the clock");
    say(N.lately(list, NOW + 864e5, F) === null, "and is not said about an old session");
    const G = N.scene(list, 900, 260, DAY, F), at = new Map(G.marks.map((m) => [m.r.key, m]));
    say(G.marks.length === list.length, "every window is a pin");
    const t0 = Date.parse(DAY + "T13:30:00Z"), span = (r) => (r.at - t0) / 6e4, inner = 900 - 52 - 96;
    say(list.every((r) => Math.abs(at.get(r.key).x - (52 + span(r) / 390 * inner)) <= inner / 390 + 0.01), "across is the minute of the session");
    const pin = list.map((r, i) => ({ m: at.get(r.key), s: split(ROWS[i]), prem: ROWS[i].prem })), unit = (pin[0].m.y3 - pin[0].m.y0) / pin[0].prem;
    say(unit > 0 && pin.every((q) => near((q.m.y3 - q.m.y0) / q.prem, unit)), "a pin is as long as its premium, on one scale for every window");
    say(pin.every((q) => Math.abs(G.mid - q.m.y1 - q.s.up * unit) < 1e-6 && Math.abs(q.m.y2 - G.mid - q.s.down * unit) < 1e-6), "bullish premium stands above the line and bearish hangs below it");
    say(pin.every((q) => Math.abs(q.m.y1 - q.m.y0 - q.s.none / 2 * unit) < 1e-6 && Math.abs(q.m.y3 - q.m.y2 - q.s.none / 2 * unit) < 1e-6), "and premium with no side is laid half on each side of it");
    say(pin.every((q) => q.m.y0 >= G.pad.t - 1e-6 && q.m.y3 <= G.floor + 1e-6), "no pin leaves the field");
    const run = ROWS.map((r) => ({ at: Date.parse(r.spanStart), net: split(r).up - split(r).down })).sort((a, b) => a.at - b.at), held = [];
    let sofar = 0;
    for (const q of run) held.push({ at: q.at, sum: sofar += q.net });
    const side = Math.sign(sofar), turn = held.length - 1 - held.slice().reverse().findIndex((q) => Math.sign(q.sum) !== side);
    say(near(G.run.sum, up - down) && G.run.steps.length === ROWS.length && G.run.side === side, "the running balance ends at bullish less bearish");
    say(G.run.since === held[turn + 1 < held.length ? turn + 1 : 0].at, "and has leaned that way since its last turn: " + G.run.since + " " + held[turn + 1].at);
    say(G.line.length === ROWS.length && near(G.line[G.line.length - 1].v, up - down) && G.line.every((q, i) => !i || (q.v > G.line[i - 1].v) === (q.y < G.line[i - 1].y) || q.v === G.line[i - 1].v), "its line rises when a bullish window arrives and falls when a bearish one does");
    const tone = { bullish: "up", bearish: "down" };
    say(list.every((r) => at.get(r.key).tone === (tone[r.word] || "white") && at.get(r.key).hollow === (r.word === null || r.word === "thin")), "a pin has its window's colour, and a ring where no side is stated");
    const L = N.labels(G.marks, 900, (t) => t.length * 7, 8), box = L.map((q) => [q.x, q.y - 12, q.x + q.m.r.t.length * 7, q.y]);
    say(L.length > 2 && new Set(L.map((q) => q.m.r.t)).size === L.length && box.every((a, i) => box.every((b, j) => i === j || a[0] >= b[2] || a[2] <= b[0] || a[1] >= b[3] || a[3] <= b[1])), "labels name different names and none covers another");
    const pair = [["SYA101", 50, 9], ["SYB202", 56, 8]].map(([name, y, prem]) => ({ x: 100, y, y0: y, y3: y + 4, s: 2, r: { t: name, prem } })), one = N.labels(pair, 900, (s2) => s2.length * 7, 8);
    say(one.length === 1 && one[0].m.r.t === "SYA101", "two names at one place: the larger keeps the label");
    return bad;
  };
  eq(problems(src), [], "the pure half holds to independent sums, orders and places");
  const PLANTS = [
    ["a put read as a call", "up = cp === \"C\" ? ask : bid, down = cp === \"C\" ? bid : ask;", "up = ask, down = bid;"],
    ["the premium with no side counted as bullish", "s.up += r.up; s.down += r.down;", "s.up += r.up + r.none; s.down += r.down;"],
    ["the oldest first", "(b.at === null ? -1 : b.at) - (a.at === null ? -1 : a.at)", "(a.at === null ? -1 : a.at) - (b.at === null ? -1 : b.at)"],
    ["a repeated window counted twice", "return [...at.values()];", "return rows.map((r) => at.get(keyOf(r)));"],
    ["the smaller of two reads kept", "(w.prem || 0) >= (was.prem || 0)", "(w.prem || 0) <= (was.prem || 0)"],
    ["a quarter of an hour that is an hour", "RECENT_MS = 15 * 6e4", "RECENT_MS = 36e5"],
    ["pins placed by rank and not by time", "X = (m) => 52 + (m - from) / (to - from || 1)", "X = (m) => 52 + mins.filter((q) => q < m).length / mins.length"],
    ["bullish premium hung below the line", "Y = (v) => mid - v * unit", "Y = (v) => mid + v * unit"],
    ["a pin as long as the logarithm of its premium", "Y = (v) => mid - v * unit", "Y = (v) => mid - Math.sign(v) * Math.log1p(Math.abs(v)) * unit"],
    ["premium with no side laid above the line alone", "above = (r) => r.up + r.none / 2, below = (r) => r.down + r.none / 2", "above = (r) => r.up + r.none, below = (r) => r.down"],
    ["the running balance summed newest first", "sort((a, b) => a.at - b.at || a.i - b.i)", "sort((a, b) => b.at - a.at || a.i - b.i)"],
    ["the balance adds what has no side", "sum += r.net;", "sum += r.net + r.none;"],
    ["a turn that is never noticed", "if (now !== side) { side = now; since = now ? r.at : null; }", "if (since === null) { since = r.at; } side = now;"],
    ["a window with no side drawn as a full light", "const hollow = r.word === null || r.word === \"thin\"", "const hollow = false"],
    ["labels that cover each other", "if (at.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;", ""],
  ];
  for (const [name, from, to] of PLANTS) {
    ok(src.split(from).length === 2, "the plant's anchor occurs once: " + name);
    ok(problems(src.replace(from, () => to)).length > 0, "a planted wrong build is caught: " + name);
    PLANTED++;
  }
}

const browser = await launch();
const ready = (page) => page.waitForFunction(() => document.getElementById("pw") && document.getElementById("pw").dataset.state === "ok" && document.querySelector("#pwHost .lx-tb .lx-tr"), null, { timeout: 20000 }).then(() => page.waitForTimeout(350));
const seen = (page) => page.evaluate(() => {
  const text = (el) => (el ? el.textContent.trim() : null), cell = (r, k) => text(r.querySelector('.lx-tc[data-k="' + k + '"]')), who = (r) => (/SY[A-Z]\d{3}/.exec(cell(r, "t") || "") || [""])[0];
  return {
    say: text(document.getElementById("pwSay")), last: text(document.getElementById("pwLast")), meta: text(document.getElementById("pwMeta")), status: text(document.getElementById("pwStatus")), count: text(document.getElementById("pwCount")),
    more: document.getElementById("pwMore").hidden ? null : text(document.getElementById("pwMore")), clear: document.getElementById("pwClear").hidden ? null : text(document.getElementById("pwClear")),
    rows: [...document.querySelectorAll("#pwHost .lx-tb .lx-tr")].map((r) => ({ at: cell(r, "at"), nm: who(r), ct: cell(r, "ct"), pr: cell(r, "pr"), tone: getComputedStyle(r.querySelector('.lx-tc[data-k="pr"]')).color, href: (r.querySelector("a.lx-go") || { getAttribute: () => null }).getAttribute("href"), on: r.matches("[data-on], .is-on, [aria-selected=true]") })),
    names: [...document.querySelectorAll("#pwNHost .lx-tb .lx-tr")].map((r) => [who(r), cell(r, "fl"), cell(r, "bu"), cell(r, "bd"), cell(r, "ns")]), light: document.querySelectorAll("#pwSky canvas").length, title: document.title,
    page: [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth], h1: [...document.querySelectorAll("h1")].map((x) => x.textContent.trim()),
  };
});
const sameNames = (rows, want) => rows.map((r) => (r.nm || "").slice(0, 6)).join() === want.slice(0, rows.length).map((r) => r.t).join();

async function listProblems(opts = {}) {
  const bad = [], tag = (opts.size || [1440, 900]).join("x"), w = await openWindow(browser, "now", HTML, { alerts: alertsOf(ROWS), ...opts });
  try {
    await ready(w.page);
    const v = await seen(w.page), want = newest(ROWS);
    if (v.rows.length < 8) bad.push(tag + ": only " + v.rows.length + " rows");
    if (!sameNames(v.rows, want)) bad.push(tag + ": the rows are not the newest windows in order");
    v.rows.forEach((r, i) => {
      const q = want[i];
      if (r.at !== trt(Date.parse(q.spanStart))) bad.push(tag + ": row " + i + " says " + r.at + ", the window began " + trt(Date.parse(q.spanStart)) + " TRT");
      if (!r.pr.includes(money(q.prem))) bad.push(tag + ": row " + i + " says " + r.pr + " for " + money(q.prem));
      if (!r.ct.includes(String(q.k) + q.cp)) bad.push(tag + ": row " + i + " names another contract: " + r.ct);
      if (r.pr.charAt(0) !== SAID[wordOf(q)]) bad.push(tag + ": row " + i + " leans " + r.pr.charAt(0) + ", not " + SAID[wordOf(q)]);
      if (r.href !== "/flows/ticker/?t=" + q.t) bad.push(tag + ": row " + i + " leads to " + r.href);
    });
    const hues = new Map();
    v.rows.forEach((r, i) => { const w = wordOf(want[i]), key = w === "bullish" || w === "bearish" ? w : "none"; hues.set(key, (hues.get(key) || new Set()).add(r.tone)); });
    if ([...hues.values()].some((s) => s.size !== 1) || new Set([...hues.values()].map((s) => [...s][0])).size !== hues.size) bad.push(tag + ": a lean is not one colour of its own beside its sign: " + JSON.stringify([...hues].map(([k, s]) => [k, [...s]])));
    const lead = sum(ROWS, (r) => split(r).up) >= sum(ROWS, (r) => split(r).down) ? "Bullish" : "Bearish";
    if (!new RegExp("^" + lead + " since \\d\\d:\\d\\d\\. Last 15 minutes: ").test(v.last)) bad.push(tag + ": the aside does not say since when: " + v.last);
    if (v.count !== v.rows.length + " of " + ROWS.length) bad.push(tag + ": the count says " + v.count);
    if (v.more !== "+" + (ROWS.length - v.rows.length) + " more windows") bad.push(tag + ": the foot says " + v.more);
    if (!/has no stated side\.$/.test(v.say) || !v.say.includes(money(sum(ROWS, (r) => split(r).up)))) bad.push(tag + ": the sentence is " + v.say);
    if (!v.meta.includes("120 largest of at least 420")) bad.push(tag + ": the meta does not say the read was cut: " + v.meta);
    if (JSON.stringify(v.h1) !== '["Flagged now"]') bad.push(tag + ": headings " + v.h1.join("|"));
    if (v.page[1] > 1) bad.push(tag + ": the page scrolls sideways by " + v.page[1]);
    if (!opts.coarse && v.page[0] > 1) bad.push(tag + ": the page scrolls by " + v.page[0]);
    if (!v.light) bad.push(tag + ": no light was drawn");
    const tags = await w.page.evaluate(() => [...document.querySelectorAll('#pwHost .lx-tc[data-k="ct"] small')].map((n) => { const a = n.getBoundingClientRect(), b = n.closest(".lx-tc").getBoundingClientRect(); return [n.textContent, a.left >= b.left && a.right <= b.right + 0.5]; }));
    if (tags.some((q) => !q[1])) bad.push(tag + ": a sweep or floor mark runs out of its cell");
    const marked = want.slice(0, v.rows.length).filter((q) => q.sweep || q.floor).length;
    if ((opts.size || [1440])[0] >= 1000 && tags.length !== marked) bad.push(tag + ": " + tags.length + " of " + marked + " sweeps and floor trades are marked");
    const cut = await w.page.evaluate(cutText, "#pw");
    if (cut.length) bad.push(tag + ": cut text " + cut.slice(0, 4).join(" | "));
    if ((opts.size || [1440])[0] >= 2000) {
      const part = (n, f) => money(sum(ROWS.filter((r) => n.startsWith(r.t)), (r) => split(r)[f]));
      if (v.names.length < 10 || v.names.some(([n, , bu, bd, ns]) => bu !== part(n, "up") || bd !== part(n, "down") || ns !== part(n, "none"))) bad.push(tag + ": a larger screen does not split each name's premium by side: " + JSON.stringify(v.names[0]));
      if (v.rows.length < 40) bad.push(tag + ": a larger screen shows " + v.rows.length + " windows");
    }
    if (opts.coarse) { const small = await w.page.evaluate(() => [...document.querySelectorAll("#pwHost .lx-tb .lx-tr, #pwSeg [role=tab]")].filter((e) => { e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return b.height < 43.5 && [y - 21.5, y + 21.5].some((q) => { const at = document.elementFromPoint(x, q); return !at || !(e === at || e.contains(at)); }); }).length); if (small) bad.push(tag + ": " + small + " rows or tabs under 44 px"); }
    if (w.errors.length) bad.push(tag + ": page errors " + w.errors.join(" | "));
    if (opts.deep) {
      const joined = () => w.page.evaluate(() => ({ rings: document.querySelectorAll("#pwSky .pw-ring").length, read: document.getElementById("pwRead").textContent, rows: [...document.querySelectorAll("#pwHost .lx-tb .lx-tr")].map((r, i) => (r.hasAttribute("data-near") ? i : -1)).filter((i) => i >= 0), names: [...document.querySelectorAll("#pwNHost .lx-tb .lx-tr")].map((r, i) => (r.hasAttribute("data-near") ? i : -1)).filter((i) => i >= 0) }));
      const first = v.names[0][0].slice(0, 6), mine = ROWS.filter((r) => r.t === first), seat = v.names.findIndex((n) => n[0].startsWith(want[2].t));
      await w.page.hover("#pwNHost .lx-tb .lx-tr:nth-child(1)");
      const led = await joined();
      if (led.rings !== mine.length || !led.read.startsWith(first + " " + money(sum(mine, (r) => r.prem)) + " in " + mine.length + " window") || led.names.join() !== "0" || led.rows.join() !== want.slice(0, v.rows.length).map((r, i) => (r.t === first ? i : -1)).filter((i) => i >= 0).join()) bad.push(tag + ": a name pointed at does not light its own windows: " + JSON.stringify(led));
      await w.page.hover("#pwHost .lx-tb .lx-tr:nth-child(3)");
      const pin = await joined();
      if (pin.rings !== 1 || !pin.read.startsWith(want[2].t + " ") || !pin.read.includes(money(want[2].prem)) || pin.rows.join() !== "2" || (seat >= 0 && pin.names.join() !== String(seat))) bad.push(tag + ": a window pointed at does not light its own pin: " + JSON.stringify(pin));
      await w.page.mouse.move(2, 2);
      const gone = await joined();
      if (gone.rings || gone.rows.length || gone.names.length || !/^Above/.test(gone.read)) bad.push(tag + ": a light stays on after the pointer has left: " + JSON.stringify(gone));
      await w.page.click("#pwSeg [role=tab]:nth-of-type(2)");
      await w.page.waitForTimeout(250);
      if (!sameNames((await seen(w.page)).rows, largest(ROWS))) bad.push(tag + ": Largest does not put the largest first");
      await w.page.click("#pwMore");
      await w.page.waitForSelector("dialog[open] .lx-tb .lx-tr");
      const all = await w.page.evaluate(() => ({ n: document.querySelectorAll("dialog[open] .lx-tb .lx-tr").length, inert: document.querySelector("dialog[open]").matches(":modal") }));
      if (all.n !== ROWS.length || !all.inert) bad.push(tag + ": the sheet holds " + all.n + " of " + ROWS.length + " windows");
      await w.page.keyboard.press("Escape");
      await w.page.waitForTimeout(200);
      if (await w.page.evaluate(() => Boolean(document.querySelector("dialog[open]")) || document.activeElement.id !== "pwMore")) bad.push(tag + ": Escape does not close the sheet and return focus");
      const who = (await seen(w.page)).names, by = new Map();
      for (const r of ROWS) by.set(r.t, (by.get(r.t) || 0) + r.prem);
      const rank = [...by].sort((a, b) => b[1] - a[1]);
      if (who.length < 5 || who.some(([n, p], i) => !n.startsWith(rank[i][0]) || p !== money(rank[i][1]))) bad.push(tag + ": the names are not ranked by their flagged premium");
    }
  } finally { await w.context.close(); }
  return bad;
}

async function linkProblems(files = {}) {
  const bad = [], w = await openWindow(browser, "now", HTML, { alerts: alertsOf(ROWS), hash: "#l=w=" + TOKEN, files });
  try {
    await ready(w.page);
    const peer = await peerOf(w.context), T = newest(ROWS)[4].t, own = ROWS.filter((r) => r.t === T).length;
    let landed = false;
    for (let i = 0; i < 40 && !landed; i++) { await peer.send("A", { kind: "ticker", value: T, source: "peer" }); await w.page.waitForTimeout(200); landed = await w.page.evaluate((t) => !document.getElementById("pwClear").hidden && document.getElementById("pwClear").textContent.startsWith(t), T); }
    if (!landed) return ["a name chosen in the peer never reached the list"];
    const v = await seen(w.page), first = v.rows.slice(0, Math.min(own, v.rows.length));
    if (!first.every((r) => r.nm.startsWith(T)) || v.names[0][0].slice(0, 6) !== T) bad.push("the chosen name is not first in both lists");
    if (!v.clear.includes(own + (own === 1 ? " window" : " windows"))) bad.push("the chip says " + v.clear + " for " + own + " windows");
    await w.page.waitForTimeout(700);
    if ((await peer.got()).length) bad.push("the peer's own choice was sent back to it");
    const U = v.rows.find((r) => !r.nm.startsWith(T)).nm.slice(0, 6);
    await w.page.evaluate((t) => [...document.querySelectorAll("#pwHost .lx-tb .lx-tr")].find((r) => r.querySelector('.lx-tc[data-k="t"]').textContent.includes(t)).querySelector(".lx-go").click(), U);
    await w.page.waitForTimeout(900);
    const got = (await peer.got()).filter((m) => m && m.s);
    if (got.length !== 1 || !got[0].s.A || got[0].s.A.value !== U) bad.push("a row pressed in a popped window reached the peer as " + JSON.stringify(got).slice(0, 160));
    if (!w.page.url().includes("/flows/now/")) bad.push("a popped window left its own page");
    await w.page.keyboard.press("Escape");
    await w.page.waitForTimeout(200);
    if ((await seen(w.page)).clear !== null) bad.push("Escape does not clear the choice");
    if (w.errors.length) bad.push("page errors " + w.errors.join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

const STATES = [["a failed read", { status: 500 }, "unavailable", /could not be read.*HTTP 500/], ["a session not begun", { alerts: { status: "pending", rows: [] } }, "pending", /Nothing is published yet/], ["an empty read", { alerts: alertsOf([]) }, "empty", /Nothing is flagged.*quiet market/]];
async function stateProblems(files = {}) {
  const bad = [];
  for (const [name, opts, state, says] of STATES) {
    const w = await openWindow(browser, "now", HTML, { ...opts, files });
    try {
      const got = await w.page.waitForFunction((s) => document.getElementById("pw").dataset.state === s, state, { timeout: 8000 }).then(() => true).catch(() => false);
      await w.page.setViewportSize({ width: 1180, height: 760 });
      await w.page.waitForTimeout(250);
      const v = await seen(w.page), why = await w.page.evaluate(() => (document.querySelector("#pwSky .pw-none") || { textContent: "" }).textContent);
      if (!got || !says.test(v.status) || !why || v.rows.length || v.more) bad.push(name + " is said as: " + v.status + " / " + why);
      if (w.errors.length) bad.push(name + ": page errors " + w.errors.join(" | "));
    } finally { await w.context.close(); }
  }
  return bad;
}

async function railProblems(files = {}) {
  const bad = [], late = { ...ROWS[0], t: "SYA999", k: 555, cp: "C", oc: "SYA999|live", spanStart: new Date(NOW - 20000).toISOString(), prem: 4321000, askPrem: 4200000, bidPrem: 50000 };
  const frame = (sq, rows, more = {}) => JSON.stringify({ v: 1, k: "fl", ep: 1, sq, at: NOW + sq, fresh: { state: "live", readAt: new Date(NOW).toISOString() }, meta: {}, rows, ...more });
  const w = await openWindow(browser, "now", HTML, { alerts: alertsOf(ROWS), files, rail: (ws) => ws.send(JSON.stringify({ v: 1, k: "ctl", t: "hello", ep: 1, sq: 0, at: NOW, topics: ["fl"], meta: {}, rows: [] })) });
  try {
    await ready(w.page);
    for (let i = 0; i < 100 && !w.socket(); i++) await w.page.waitForTimeout(100);
    if (!w.socket()) return ["the page never opened the rail"];
    w.socket().send(frame(1, [{ ...ROWS[2], id: "a", ts: NOW - 9e4 }], { snap: true }));
    await w.page.waitForTimeout(600);
    w.socket().send(frame(2, [{ ...late, id: "b", ts: NOW - 2e4 }]));
    const came = await w.page.waitForFunction(() => /SYA999/.test((document.querySelector('#pwHost .lx-tb .lx-tr .lx-tc[data-k="t"]') || { textContent: "" }).textContent), null, { timeout: 8000 }).then(() => true).catch(() => false);
    const v = await seen(w.page);
    if (!came) bad.push("a print from the rail does not reach the top of the list");
    if (!v.count.endsWith("of " + (ROWS.length + 1))) bad.push("the count does not take the arrival once: " + v.count);
    if (!v.title.startsWith("SYA999 $4.32M")) bad.push("a large arrival does not reach the tab's title: " + v.title);
    if (!v.meta.includes("and 1 since")) bad.push("the meta does not count the arrival: " + v.meta);
    if (w.asked.filter((u) => u === "/api/flows/flowalerts").length !== 1) bad.push("an arrival made the page read the whole list again");
    if (w.errors.length) bad.push("page errors " + w.errors.join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

try {
  for (const opts of [{ size: [1440, 900], deep: true }, { size: [2560, 1440] }, { size: [1024, 768] }, { size: [420, 900] }, { size: [390, 844], coarse: true }]) eq(await listProblems(opts), [], "the list, the sentence and the fit hold at " + opts.size.join("x"));
  eq(await linkProblems(), [], "a choice travels between the windows once each way and never comes back");
  eq(await stateProblems(), [], "a failed, a pending and an empty read are each said with their reason");
  eq(await railProblems(), [], "a window that arrives is merged once, on top, with no second read");
  const PLANTS = [
    ["times in UTC", listProblems, [[FILE, 'cell.text((r) => (r.at === null ? null : F.time(r.at, false)), { k: "at"', 'cell.text((r) => (r.at === null ? null : new Date(r.at).toISOString().slice(11, 16)), { k: "at"']]],
    ["the foot counts what is shown", listProblems, [[FILE, 'foot(at.more, total - shown, total - shown === 1 ? " more window"', 'foot(at.more, shown, total - shown === 1 ? " more window"']]],
    ["the order switch does nothing", (f) => listProblems({ deep: true, files: f }), [[FILE, 'S.by = i ? "large" : "new";', 'S.by = "new";']]],
    ["a name pointed at lights every window", (f) => listProblems({ deep: true, files: f }), [[FILE, "for (const m of S.G.marks) if (m.r.t === r.t) s(", "for (const m of S.G.marks) s("]]],
    ["a window pointed at lights nothing", (f) => listProblems({ deep: true, files: f }), [[FILE, "S.G.marks.find((m) => m.r.key === r.key) || null : null); },", "null : null); },"]]],
    ["a mark that does not fit is printed", (f) => listProblems({ size: [390, 844], coarse: true, files: f }), [[FILE, 'shown = tag && textWide(text, 13) + 8 + textWide(tag, 11) <= c.w', 'shown = Boolean(tag)']]],
    ["the sign keeps the ink of the figure", listProblems, [["assets/css/flows-lux-own.css", '.lx-tb .lx-tc[data-k="pr"] { color: var(--tone, var(--label-1)); }', '.lx-tb .lx-tc[data-k="pr"] { color: var(--label-1); }']]],
    ["bullish and bearish change places by name", (f) => listProblems({ size: [2560, 1440], files: f }), [[FILE, 'cell.text((r) => F.money(r.up), { k: "bu"', 'cell.text((r) => F.money(r.down), { k: "bu"']]],
    ["sweeps are never marked", listProblems, [[FILE, 'r.sweep ? "sweep" : r.floor', 'r.floor']]],
    ["the cut read is not said", listProblems, [[FILE, 'return seen !== null && seen > held ?', 'return seen !== null && seen < held ?']]],
    ["the peer's choice is echoed", linkProblems, [[FILE, '      S.want = sel.value;\n', '      K.emit(OWNER, { kind: "ticker", value: sel.value, source: "now" });\n      S.want = sel.value;\n']]],
    ["a popped row leaves the page", linkProblems, [[FILE, 'const press = (r) => { if (!popped) return false;', 'const press = (r) => { if (popped) return false;']]],
    ["a failed read is called quiet", stateProblems, [[FILE, 'quiet("unavailable", "The windows could not be read."', 'quiet("empty", "Nothing is flagged in this read."']]],
    ["the reason is lost when the window is resized", stateProblems, [[FILE, '    if (S.why) el.replaceChildren(h("p", { class: "pw-none", "data-empty": S.state }, S.why));\n', '']]],
    ["the rail is not merged", railProblems, [[FILE, 'S.live.delete(k); S.live.set(k, row); }', 'S.live.delete(k); }']]],
    ["an arrival is counted twice", railProblems, [[FILE, 'if (!was || (r.prem || 0) > (was.prem || 0)) held.set(r.key, was ? { ...r, i: was.i } : { ...r, i: 1e6 + r.i });', 'held.set(was ? r.key + "+" : r.key, { ...r, i: 1e6 + r.i });']]],
  ];
  for (const [name, run, edits] of PLANTS) { const files = plant(edits), got = run === listProblems ? await listProblems({ files }) : await run(files).catch((e) => [String(e.message).slice(0, 80)]); ok(got.length > 0, "a planted wrong build is caught: " + name); PLANTED++; }
} finally { await browser.close(); }
console.log(`flows-now-render: ${checks} checks, ${PLANTED} planted wrong builds caught`);
