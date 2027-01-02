import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { launch } from "./lib/browser.mjs";
import { bootLux } from "./lib/lux-boot.mjs";
import * as PAGES from "../shared/flows-pages.js";
import { DAY, NAMES, NOW, TOKEN, alertsOf, cutText, money, openWindow, peerOf, plant, split, windowsOf } from "./lib/window-world.mjs";

let checks = 0, PLANTED = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const FILE = "assets/js/flows-popout.js", BEAM = "assets/js/flows-lux-net.js", OWN = "assets/css/flows-lux-own.css";
const HTML = PAGES.networkPage({ username: "test" });
const SIDELESS = "SYB950";
const ROWS = windowsOf(120, 7).map((r, i, all) => (i === 3 ? { ...r, t: SIDELESS, oc: SIDELESS + "|" + r.oc, askPrem: null, bidPrem: null } : r));
const SECTOR = new Map(NAMES);
const near = (a, b) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const sum = (list, f) => list.reduce((a, r) => a + f(r), 0);
const whole = (v) => Math.round(v * 100) + "%";
const SIDES = { Ca: "Calls, ask side", Cb: "Calls, bid side", Pa: "Puts, ask side", Pb: "Puts, bid side" };
const bucket = (r) => { const d = (Date.parse(r.exp) - Date.parse(DAY)) / 864e5; return d <= 0 ? "0DTE" : d <= 7 ? "1\u20137 days" : d <= 31 ? "8\u201331 days" : "32+ days"; };

function pathsOf(rows, byExpiry) {
  const at = new Map();
  for (const r of rows) {
    const s = split(r);
    for (const [k, v] of [["a", s.ask], ["b", s.bid]]) {
      if (!(v > 0)) continue;
      const side = SIDES[r.cp + k], end = byExpiry ? bucket(r) : "", key = [r.t, side, end].join("|"), q = at.get(key) || { t: r.t, side, end, v: 0, tone: (r.cp === "C") === (k === "a") ? 1 : -1 };
      q.v += v;
      at.set(key, q);
    }
  }
  return [...at.values()].sort((a, b) => b.v - a.v);
}
const PATHS = pathsOf(ROWS), SIDED = sum(PATHS, (p) => p.v), FLAGGED = sum(ROWS, (r) => r.prem), UP = sum(ROWS, (r) => split(r).up), DOWN = sum(ROWS, (r) => split(r).down);
function groupBy(list, f) { const m = new Map(); for (const p of list) m.set(f(p), (m.get(f(p)) || 0) + p.v); return [...m].sort((a, b) => b[1] - a[1]); }
const SENTENCE = (() => {
  const [sec, v] = groupBy(PATHS, (p) => SECTOR.get(p.t))[0], own = PATHS.filter((p) => SECTOR.get(p.t) === sec), bull = sum(own.filter((p) => p.tone > 0), (p) => p.v) / v;
  return sec + " took " + whole(v / SIDED) + " of the sided premium, " + (bull >= 0.6 ? "bullish" : bull <= 0.4 ? "bearish" : "mixed") + "; " + groupBy(own, (p) => p.t)[0][0] + " led it.";
})();
const RANGE = "Bullish " + whole(UP / FLAGGED) + " to " + whole(1 - DOWN / FLAGGED) + " of all flagged.";

{
  const UI = bootLux([], { files: ["flows-net.js"] }).UI, F = UI.F, src = readFileSync(new URL("../" + FILE, import.meta.url), "utf8");
  const load = (text) => { const box = vm.createContext({ console, Intl }); box.globalThis = box; vm.runInContext(text, box); return box.__FlowsPopoutTest; };
  const build = (own, over = {}) => UI.net.model(own, { out: "lean", names: 24, groups: 14, session: DAY, sectorOf: (t) => SECTOR.get(t) || null, ...over });
  const problems = (text) => {
    const P = load(text), bad = [], say = (cond, msg) => { if (!cond) bad.push(msg); };
    const list = P.ways(ROWS, build), key = (p) => p.t + "|" + p.side, ref = new Map(PATHS.map((p) => [key(p), p]));
    say(list.length === PATHS.length && list.every((p) => ref.has(key(p)) && near(p.v, ref.get(key(p)).v)), "every path is one name on one side, at the independent sum");
    say(list.every((p) => p.tone === ref.get(key(p)).tone && p.sector === SECTOR.get(p.t)), "a path has its convention's lean and its name's sector");
    say(list.every((p, i) => !i || list[i - 1].v >= p.v), "the largest path is first");
    const dte = P.ways(ROWS, (own) => build(own, { out: "dte" })), by = new Map(pathsOf(ROWS, true).map((p) => [p.t + "|" + p.side + "|" + p.end, p.v]));
    say(dte.length === by.size && dte.every((p) => near(p.v, by.get(p.t + "|" + p.side + "|" + p.end) || 0)), "by expiry each path ends at the days its contracts have left");
    const small = build(ROWS, { names: 5, groups: 4 });
    say(small.layers.flat().every((n) => near(sum(P.through(list, n.id, small.layers), (p) => p.v), n.v)), "the paths listed for a node add to the node, its folded names and sectors included");
    say(P.through(list, null, small.layers).length === list.length, "with nothing chosen every path is listed");
    const told = P.answer(build(ROWS), F).map((q) => q[0]).join("");
    say(told === SENTENCE, "the sentence is the largest sector, its share, its lean and its largest name: " + told + " against " + SENTENCE);
    const t = PATHS[0].t, own = P.held(ROWS, t, F), want = ROWS.filter((r) => r.t === t).sort((a, b) => b.prem - a.prem);
    say(own.length === want.length && own.every((w, i) => w.prem === want[i].prem && w.at === Date.parse(want[i].spanStart)), "a chosen name lists its own windows, the largest first");
    return bad;
  };
  eq(problems(src), [], "the pure half holds to independent sums");
  const PLANTS = [
    ["bearish paths read as bullish", "ENDS = { bull: 1, bear: -1 }", "ENDS = { bull: 1, bear: 1 }"],
    ["the smallest path first", "return out.sort((a, b) => b.v - a.v || (a.key", "return out.sort((a, b) => a.v - b.v || (a.key"],
    ["Other names lists every path", "return list.filter((p) => !seen.has(p.ids[at]));", "return list;"],
    ["a sector lists the paths of a side", 'layer = "sin".indexOf(id.charAt(0))', 'layer = "isn".indexOf(id.charAt(0))'],
    ["a node chosen lists nothing less", "if (id === null) return list;", "return list;"],
    ["the smallest sector leads the sentence", ".sort((a, b) => b.v - a.v)[0] : null;\n    if (!top)", ".sort((a, b) => a.v - b.v)[0] : null;\n    if (!top)"],
    ["the smallest name leads it", "[...by].sort((a, b) => b[1] - a[1])[0]", "[...by].sort((a, b) => a[1] - b[1])[0]"],
    ["every sector is bullish", 'bull >= 0.6 ? "bullish"', 'bull >= 0 ? "bullish"'],
    ["a name lists every window", 'typeof r.t !== "string" || r.t.trim().toUpperCase() !== t) continue;', 'typeof r.t !== "string") continue;'],
  ];
  for (const [name, from, to] of PLANTS) {
    ok(src.split(from).length === 2, "the plant's anchor occurs once: " + name);
    ok(problems(src.replace(from, () => to)).length > 0, "a planted wrong build is caught: " + name);
    PLANTED++;
  }
}

const browser = await launch();
const ready = (page) => page.waitForFunction(() => document.getElementById("pn") && document.getElementById("pn").dataset.state === "ok" && document.querySelector("#pnNetHost .nb-tag") && document.querySelector("#pnHost .lx-tb .lx-tr"), null, { timeout: 20000 }).then(() => page.waitForTimeout(400));
const seen = (page) => page.evaluate(() => {
  const text = (el) => (el ? el.textContent.trim() : null), $ = (id) => document.getElementById(id), cell = (r, k) => text(r.querySelector('.lx-tc[data-k="' + k + '"]')), who = (r) => (/SY[A-Z]\d{3}/.exec(cell(r, "t") || "") || [""])[0];
  const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, shown = (el) => !el.hidden && el.getClientRects().length > 0;
  const net = window.FlowsUI && window.FlowsUI.popout && window.FlowsUI.popout.net(), G = net && net.scene(), M = net && net.model(), cv = document.querySelector("#pnNetHost canvas");
  let ink = 0;
  if (cv && cv.width) { const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 164) if (d[i] > 40) ink++; }
  return {
    say: text($("pnSay")), last: text($("pnLast")), meta: text($("pnMeta")), status: text($("pnStatus")), count: text($("pnCount")), more: shown($("pnMore")) ? text($("pnMore")) : null, clear: shown($("pnClear")) ? text($("pnClear")) : null,
    rows: [...document.querySelectorAll("#pnHost .lx-tb .lx-tr")].map((r) => ({ t: who(r), side: cell(r, "sd"), v: cell(r, "v"), end: cell(r, "en"), sector: cell(r, "sc"), tone: (r.querySelector('.lx-tc[data-k="v"]') || { dataset: {} }).dataset.tone || null, href: (r.querySelector("a.lx-go") || { getAttribute: () => null }).getAttribute("href") })),
    wins: shown($("pnWins")) ? [text($("pnWinCount")), document.querySelectorAll("#pnWinHost .lx-tb .lx-tr").length] : null,
    tags: [...document.querySelectorAll("#pnNetHost .nb-tag")].map((b) => ({ id: b.dataset.id, i: Number(b.dataset.i), text: text(b), box: box(b), on: b.getAttribute("aria-pressed") === "true" })),
    host: box(document.querySelector("#pnNetHost")), ink, caps: [...document.querySelectorAll("#pnNetHost .nb-caps span")].map(text),
    nodes: G ? [...G.nodes.values()].map((q) => ({ id: q.n.id, v: q.n.v, w: q.c1 - q.c0, rays: G.rays.filter((r) => r.ids[q.i] === q.n.id).reduce((a, r) => a + r.w, 0) })) : [], k: G ? G.k : 0, layers: M ? M.layers.map((l) => l.reduce((a, n) => a + n.v, 0)) : [], label: cv ? cv.getAttribute("aria-label") : null,
    page: [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth], h1: [...document.querySelectorAll("h1")].map((x) => x.textContent.trim()),
  };
});
const mark = (p) => (p.tone > 0 ? "\u25b2 " : "\u25bc ") + money(p.v);
const wrongRows = (rows, want) => rows.findIndex((r, i) => !want[i] || r.t !== want[i].t || r.side !== want[i].side || r.v !== mark(want[i]) || r.tone !== (want[i].tone > 0 ? "up" : "down") || (want[i].end && r.end !== null && r.end !== want[i].end));

function pictureProblems(v, tag, total) {
  const bad = [];
  if (v.layers.length !== 4 || v.layers.some((s) => !near(s, total))) bad.push(tag + ": the four layers carry " + v.layers.map(Math.round).join(", ") + " and the sided premium is " + Math.round(total));
  for (const q of v.nodes) if (Math.abs(q.w - Math.max(1.5, q.v * v.k)) > 0.02 || Math.abs(q.rays - q.v * v.k) > 0.02) { bad.push(tag + ": " + q.id + " is " + q.w.toFixed(2) + " px of light with rays of " + q.rays.toFixed(2) + " for " + money(q.v)); break; }
  for (const t of v.tags) { const n = v.nodes.find((q) => q.id === t.id); if (!n || !t.text.endsWith(money(n.v))) { bad.push(tag + ": the label " + t.text + " is not its node's premium"); break; } }
  const out = v.tags.filter((t) => t.box[0] < v.host[0] - 5 || t.box[2] > v.host[2] + 5 || t.box[1] < v.host[1] - 5 || t.box[3] > v.host[3] + 5);
  if (out.length) bad.push(tag + ": labels leave the picture: " + out.map((t) => t.text).join(" | "));
  const over = [];
  v.tags.forEach((a, i) => v.tags.forEach((b, j) => { if (j > i && a.box[0] < b.box[2] - 5 && a.box[2] - 5 > b.box[0] && a.box[1] < b.box[3] - 4 && a.box[3] - 4 > b.box[1]) over.push(a.text + " / " + b.text); }));
  if (over.length) bad.push(tag + ": labels cover each other: " + over.slice(0, 3).join(" | "));
  if (v.ink < 200) bad.push(tag + ": the canvas holds no light (" + v.ink + ")");
  if (!/^Flagged option premium as light/.test(v.label || "")) bad.push(tag + ": the canvas is not described");
  return bad;
}

const LEAD = PATHS[0].t, LONE = ROWS.map((r) => (r.t === LEAD ? { ...r, cp: "C", askPrem: r.prem, bidPrem: 0 } : r));
const EXPS = [DAY, "2026-10-16", "2026-11-06", "2027-01-15"], BUSY = [...ROWS].map((r) => r.t).sort((a, b) => ROWS.filter((r) => r.t === b).length - ROWS.filter((r) => r.t === a).length)[0];
const LONG = ROWS.map((r, i) => { if (r.t !== BUSY) return r; const j = ROWS.slice(0, i).filter((x) => x.t === BUSY).length, exp = EXPS[j % 4], cp = Math.floor(j / 4) % 2 ? "P" : "C"; return { ...r, exp, cp, oc: r.t + "|" + exp + cp + r.k + "|" + j }; });
const lists = (page) => page.evaluate(() => {
  const held = (id) => {
    const host = document.getElementById(id), box = host.getBoundingClientRect(), rows = [...host.querySelectorAll(".lx-tb .lx-tr")];
    return { rows: rows.length, cut: rows.filter((r) => { const b = r.getBoundingClientRect(); return b.height < 1 || b.bottom > box.bottom + 1.5; }).length };
  };
  const net = document.querySelector("#pn .px-net").getBoundingClientRect();
  const more = document.getElementById("pnWinMore");
  const cols = [...document.querySelectorAll("#pnHost .lx-th .lx-tc")].filter((c) => c.getClientRects().length).map((c) => Math.round(c.getBoundingClientRect().right)).join(" ");
  return { paths: held("pnHost"), wins: held("pnWinHost"), cols, more: more && !more.hidden ? Number((more.textContent.match(/\d+/) || [])[0]) : 0, net: [net.left, net.top, net.width, net.height].map(Math.round).join(" ") };
});
const spilled = (page) => page.evaluate(() => {
  const card = document.getElementById("pnList"), end = card.getBoundingClientRect().bottom;
  let most = 0;
  for (const el of card.querySelectorAll("*")) {
    if (!el.getClientRects().length) continue;
    let up = el.parentElement;
    while (up !== card && getComputedStyle(up).overflowY === "visible") up = up.parentElement;
    if (up === card) most = Math.max(most, el.getBoundingClientRect().bottom - end);
  }
  return Math.round(most);
});
const sheared = (page) => page.evaluate(() => {
  const body = document.getElementById("pnBody"), css = getComputedStyle(body), box = body.getBoundingClientRect(), right = box.left + body.clientWidth;
  if (css.overflowX === "visible") return ["the lists are not a scroller"];
  const drawn = (el) => el.getClientRects().length > 0, cut = [...body.querySelectorAll(".pw-host, .lx-ts, .lx-go")].filter((el) => drawn(el) && (el.getBoundingClientRect().left < box.left - 0.5 || el.getBoundingClientRect().right > right + 0.5));
  const last = document.getElementById("pnWinMore"), out = cut.length ? [cut.length + " edges of the lists are cut"] : [];
  if (drawn(last)) { body.scrollTop = body.scrollHeight; if (last.getBoundingClientRect().bottom + 4 > body.getBoundingClientRect().bottom + 0.5) out.push("the ring of the last link is cut"); body.scrollTop = 0; }
  return css.scrollbarGutter === "stable" ? out : [...out, "a scrollbar that arrives moves the columns"];
});
const pinned = (page) => page.evaluate(() => {
  const body = document.getElementById("pnBody"), cap = document.getElementById("pnWinCap"), head = document.querySelector("#pnWinHost .lx-th"), out = [];
  if (!cap.getClientRects().length) return ["the windows have no heading of their own"];
  const whole = () => { const k = cap.getBoundingClientRect(), b = body.getBoundingClientRect(); return k.top >= b.top - 0.5 && k.bottom <= b.bottom + 0.5 && [3, k.height / 2, k.height - 3].every((y) => { const hit = document.elementFromPoint(k.left + 40, k.top + y); return !!hit && cap.contains(hit); }); };
  if (!whole()) out.push("the windows heading is out of sight at rest");
  if (!/^rgb\(/.test(getComputedStyle(cap).backgroundColor)) out.push("rows show through the windows heading");
  body.scrollTop += head.getBoundingClientRect().top - body.getBoundingClientRect().top - 3;
  if (!whole()) out.push("the windows heading is covered as its rows pass");
  body.scrollTop = 0;
  return out;
});
const tabbed = (page) => page.evaluate(() => {
  const body = document.getElementById("pnBody"), cap = document.getElementById("pnWinCap");
  let lost = 0;
  for (const go of document.querySelectorAll("#pnHost .lx-tb .lx-go")) {
    go.focus();
    const a = go.closest(".lx-tr").getBoundingClientRect(), k = cap.getBoundingClientRect(), b = body.getBoundingClientRect();
    if (a.top < b.top - 0.5 || a.bottom > b.bottom + 0.5 || (a.bottom > k.top + 0.5 && a.top < k.bottom - 0.5)) lost++;
  }
  document.activeElement.blur();
  body.scrollTop = 0;
  return lost ? [lost + " paths taken by the keyboard stay out of sight"] : [];
});
const reached = (page, id) => page.evaluate((x) => {
  const row = [...document.querySelectorAll("#" + x + " .lx-tb .lx-tr")].pop();
  if (!row) return false;
  for (let el = row.parentElement; el && el !== document.body; el = el.parentElement) {
    const over = getComputedStyle(el).overflowY, a = row.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (over === "auto" || over === "scroll") break;
    if ((over === "hidden" || over === "clip") && (a.bottom > b.bottom + 0.5 || a.top < b.top - 0.5)) return false;
  }
  row.scrollIntoView({ block: "center" });
  const b = row.getBoundingClientRect(), at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return !!at && row.contains(at);
}, id);

async function chosenProblems(opts, alerts = ROWS) {
  const bad = [], tag = opts.size.join("x") + (opts.coarse ? " touch" : ""), w = await openWindow(browser, "network", HTML, { alerts: alertsOf(alerts), ...opts });
  try {
    await ready(w.page);
    if (opts.expiry) { await w.page.click("#pnNet [role=tab]:nth-of-type(2)"); await w.page.waitForTimeout(400); }
    const paths = pathsOf(alerts, opts.expiry), count = (t) => paths.filter((p) => p.t === t).length, held = (t) => alerts.filter((r) => r.t === t).length;
    const names = await w.page.evaluate(() => [...document.querySelectorAll('#pnNetHost .nb-tag[data-id^="n:SY"]')].map((x) => x.dataset.id.slice(2)));
    const busiest = [...names].sort((a, b) => held(b) - held(a))[0];
    const first = [...new Set([LEAD, ...names.filter((t) => count(t) > count(LEAD)).slice(0, 1), busiest])], order = [...first, names.find((t) => t !== first[first.length - 1])], before = await lists(w.page);
    const full = opts.coarse || opts.size[0] < 1100, tall = await w.page.evaluate(() => document.documentElement.scrollHeight);
    if (before.paths.cut) bad.push(tag + ": the list cuts " + before.paths.cut + " rows before a name is chosen");
    if (opts.coarse && opts.size[0] < 768 && before.paths.rows !== 12) bad.push(tag + ": a phone lists " + before.paths.rows + " paths, not 12");
    for (const t of order) {
      const at = tag + " " + t, own = count(t), windows = held(t);
      await w.page.evaluate((x) => document.querySelector('#pnNetHost .nb-tag[data-id="n:' + x + '"]').click(), t);
      await w.page.waitForTimeout(300);
      const top = await w.page.evaluate(() => [document.getElementById("pnBody").scrollTop, document.getElementById("pnClear").getClientRects().length > 0]);
      if (top[0] !== 0 || !top[1]) bad.push(at + ": the card stays scrolled " + top[0] + " px past its heading");
      if (!(opts.coarse && opts.size[0] < 768)) bad.push(...[...(await pinned(w.page)), ...(await tabbed(w.page))].map((why) => at + ": " + why));
      bad.push(...(await sheared(w.page)).map((why) => at + ": " + why));
      const inner = await w.page.evaluate(() => document.getElementById("pnBody").scrollHeight - document.getElementById("pnBody").clientHeight);
      if (opts.coarse && opts.size[0] < 768 && inner > 1) bad.push(at + ": a phone's card scrolls " + inner + " px inside the scrolling page");
      const after = await lists(w.page), past = await spilled(w.page), grown = (await w.page.evaluate(() => document.documentElement.scrollHeight)) - tall;
      if (past > 1) bad.push(at + ": the lists run " + past + " px past their card");
      if (opts.size[0] >= 768 && grown > 1) bad.push(at + ": choosing a name makes the page " + grown + " px longer");
      if (after.paths.rows !== own || after.paths.cut) bad.push(at + ": " + own + " paths, " + after.paths.rows + " listed and " + after.paths.cut + " cut");
      if (after.cols !== before.cols) bad.push(at + ": choosing a name moved the columns from " + before.cols + " to " + after.cols);
      if (after.wins.rows < Math.min(full ? 12 : 4, windows) || after.wins.cut || after.wins.rows + after.more !== windows) bad.push(at + ": " + windows + " windows, " + after.wins.rows + " listed, " + after.wins.cut + " cut and " + after.more + " said to be elsewhere");
      if (!(await reached(w.page, "pnHost")) || !(await reached(w.page, "pnWinHost"))) bad.push(at + ": the last row of a list cannot be brought into view");
      await w.page.evaluate(() => window.scrollTo(0, 0));
      if ((await lists(w.page)).net !== before.net) bad.push(at + ": choosing a name moved the picture");
    }
    if (w.errors.length) bad.push(tag + ": " + w.errors[0]);
  } finally { await w.context.close(); }
  return bad;
}
const HELD = [{ size: [1440, 900] }, { size: [2560, 1440] }, { size: [1024, 768] }, { size: [768, 1024], coarse: true }, { size: [1024, 768], coarse: true }, { size: [390, 844], coarse: true }, { size: [390, 844] }, { size: [1180, 820], coarse: true }, { size: [1133, 744], coarse: true }];
const TALL = [{ size: [1440, 900] }, { size: [1280, 650] }, { size: [1180, 820], coarse: true }, { size: [390, 844], coarse: true }];

async function pageProblems(opts = {}) {
  const bad = [], tag = (opts.size || [1440, 900]).join("x"), w = await openWindow(browser, "network", HTML, { alerts: alertsOf(ROWS), ...opts });
  try {
    await ready(w.page);
    const v = await seen(w.page), at = wrongRows(v.rows, PATHS);
    if (v.rows.length < 4) bad.push(tag + ": only " + v.rows.length + " paths");
    if (at >= 0) bad.push(tag + ": path " + at + " says " + JSON.stringify(v.rows[at]).slice(0, 160) + " for " + JSON.stringify(PATHS[at]).slice(0, 120));
    if (v.rows.some((r) => r.href !== "/flows/ticker/?t=" + r.t)) bad.push(tag + ": a path does not lead to its name");
    if (v.rows.some((r) => r.sector !== null && r.sector !== SECTOR.get(r.t))) bad.push(tag + ": a path names another sector");
    if (v.count !== v.rows.length + " of " + PATHS.length || v.more !== "+" + (PATHS.length - v.rows.length) + " more paths") bad.push(tag + ": the count says " + v.count + " and the foot " + v.more);
    if (v.say !== SENTENCE || v.last !== RANGE) bad.push(tag + ": the answer is " + v.say + " " + v.last);
    if (!v.meta.includes(ROWS.length + " windows") || !v.meta.includes(new Set(ROWS.map((r) => r.t)).size + " names")) bad.push(tag + ": the meta says " + v.meta);
    bad.push(...pictureProblems(v, tag, SIDED));
    if (JSON.stringify(v.h1) !== '["Flow network"]') bad.push(tag + ": headings " + v.h1.join("|"));
    if (v.page[1] > 1 || (!opts.coarse && v.page[0] > 1)) bad.push(tag + ": the page scrolls by " + v.page.join(", "));
    const cut = await w.page.evaluate(cutText, "#pn");
    if (cut.length) bad.push(tag + ": cut text " + cut.slice(0, 4).join(" | "));
    if (opts.coarse) { const small = await w.page.evaluate(() => [...document.querySelectorAll("#pnHost .lx-tb .lx-tr, #pnNet [role=tab], #pnNetHost .nb-tag")].filter((e) => { e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return b.height < 43.5 && [y - 21.5, y + 21.5].some((q) => { const at2 = document.elementFromPoint(x, q); return !at2 || !(e === at2 || e.contains(at2)); }); }).map((e) => e.textContent.trim().slice(0, 24))); if (small.length) bad.push(tag + ": under 44 px: " + small.slice(0, 4).join(" | ")); }
    if (opts.deep) {
      const own = v.tags.find((t) => t.i === 2 && /^n:SYA/.test(t.id)), T = own.id.slice(2), mine = PATHS.filter((p) => p.t === T), windows = ROWS.filter((r) => r.t === T).length;
      await w.page.evaluate((id) => document.querySelector('#pnNetHost .nb-tag[data-id="' + id + '"]').click(), own.id);
      await w.page.waitForTimeout(300);
      const s = await seen(w.page);
      if (s.rows.length !== mine.length || wrongRows(s.rows, mine) >= 0) bad.push(tag + ": a chosen name does not list its own paths alone");
      const tall = await w.page.evaluate(() => document.getElementById("pnHost").getBoundingClientRect().height);
      if (Math.abs(tall - (24 + 28 * mine.length)) > 0.5) bad.push(tag + ": the box of " + mine.length + " paths stands " + tall + " px, not one row for each");
      if (!s.clear || !s.clear.startsWith(T + ", " + money(sum(mine, (p) => p.v)))) bad.push(tag + ": the chip says " + s.clear);
      if (!s.wins || !s.wins[1] || !s.wins[0].endsWith(String(windows))) bad.push(tag + ": its windows are " + JSON.stringify(s.wins) + " of " + windows);
      await w.page.click("#pnClear");
      await w.page.waitForTimeout(300);
      const back = await seen(w.page);
      if (back.clear !== null || back.wins || back.rows.length !== v.rows.length || back.tags.some((t) => t.on)) bad.push(tag + ": the chip does not clear the choice");
      await w.page.click("#pnNet [role=tab]:nth-of-type(2)");
      await w.page.waitForTimeout(400);
      const dte = await seen(w.page), wants = pathsOf(ROWS, true), ends = new Set(ROWS.map(bucket));
      if (wrongRows(dte.rows, wants) >= 0 || dte.rows.some((r) => !ends.has(r.end)) || dte.caps[3] !== "Expiry") bad.push(tag + ": the expiry view lists " + JSON.stringify(dte.rows[Math.max(0, wrongRows(dte.rows, wants))]).slice(0, 160));
      bad.push(...pictureProblems(dte, tag + " by expiry", SIDED));
      await w.page.click("#pnNet [role=tab]:nth-of-type(1)");
      await w.page.waitForTimeout(300);
      await w.page.click("#pnMore");
      await w.page.waitForSelector("dialog[open] .lx-tb .lx-tr");
      const all = await w.page.evaluate(() => [document.querySelectorAll("dialog[open] .lx-tb .lx-tr").length, document.querySelector("dialog[open]").matches(":modal")]);
      if (all[0] !== PATHS.length || !all[1]) bad.push(tag + ": the sheet holds " + all[0] + " of " + PATHS.length + " paths");
      await w.page.keyboard.press("Escape");
      await w.page.waitForTimeout(200);
      if (await w.page.evaluate(() => Boolean(document.querySelector("dialog[open]")) || document.activeElement.id !== "pnMore")) bad.push(tag + ": Escape does not close the sheet and return focus");
    }
    if (w.errors.length) bad.push(tag + ": page errors " + w.errors.join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

async function linkProblems(files = {}) {
  const bad = [], w = await openWindow(browser, "network", HTML, { alerts: alertsOf(ROWS), hash: "#l=w=" + TOKEN, files });
  try {
    await ready(w.page);
    const peer = await peerOf(w.context), v = await seen(w.page), T = v.tags.filter((t) => t.i === 2 && /^n:SYA/.test(t.id))[1].id.slice(2), chosen = (t) => w.page.evaluate((x) => { const c = document.getElementById("pnClear"); return !c.hidden && c.textContent.startsWith(x); }, t);
    let landed = false;
    for (let i = 0; i < 40 && !landed; i++) { await peer.send("A", { kind: "ticker", value: T, source: "peer" }); await w.page.waitForTimeout(200); landed = await chosen(T); }
    if (!landed) return ["a name chosen in the peer never reached the network"];
    if (!(await seen(w.page)).rows.every((r) => r.t === T)) bad.push("the peer's name does not lead the list");
    await w.page.waitForTimeout(700);
    if ((await peer.got()).length) bad.push("the peer's own choice was sent back to it");
    const sector = groupBy(PATHS, (p) => SECTOR.get(p.t))[1][0];
    await peer.send("A", { kind: "sector", value: sector, source: "peer" });
    await w.page.waitForTimeout(500);
    const s = await seen(w.page);
    if (!(await chosen(sector)) || !s.rows.every((r) => SECTOR.get(r.t) === sector)) bad.push("the peer's sector is not shown: " + s.clear);
    const U = s.rows.find((r) => r.t !== T).t;
    await w.page.evaluate((t) => [...document.querySelectorAll("#pnHost .lx-tr")].find((r) => { const c = r.querySelector('.lx-tc[data-k="t"]'); return c && c.textContent.includes(t); }).querySelector(".lx-go").click(), U);
    await w.page.waitForTimeout(900);
    const got = (await peer.got()).filter((m) => m && m.s);
    if (got.length !== 1 || !got[0].s.A || got[0].s.A.kind !== "ticker" || got[0].s.A.value !== U) bad.push("a path pressed in a popped window reached the peer as " + JSON.stringify(got).slice(0, 160));
    if (!w.page.url().includes("/flows/network/")) bad.push("a popped window left its own page");
    if (w.errors.length) bad.push("page errors " + w.errors.join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

const STATES = [["a failed read", { status: 500 }, "unavailable", /could not be read.*HTTP 500/], ["a session not begun", { alerts: { status: "pending", rows: [] } }, "pending", /Nothing is published yet/], ["an empty read", { alerts: alertsOf([]) }, "empty", /Nothing is flagged.*quiet market/], ["a read with no stated side", { alerts: alertsOf(ROWS.slice(0, 9).map((r) => ({ ...r, askPrem: null, bidPrem: null }))) }, "quiet", /No flagged premium has a stated side/]];
async function stateProblems(files = {}) {
  const bad = [];
  for (const [name, opts, state, says] of STATES) {
    const w = await openWindow(browser, "network", HTML, { ...opts, files });
    try {
      const got = await w.page.waitForFunction((s) => document.getElementById("pn").dataset.state === s, state, { timeout: 9000 }).then(() => true).catch(() => false);
      await w.page.setViewportSize({ width: 1180, height: 760 });
      await w.page.waitForTimeout(350);
      const v = await seen(w.page), why = await w.page.evaluate(() => (document.querySelector("#pnNetHost :is(.nb-none, .pw-none)") || { textContent: "" }).textContent);
      if (!got || !says.test(v.status) || !why || v.rows.length || v.more) bad.push(name + " is said as: " + v.status + " / " + why);
      if (w.errors.length) bad.push(name + ": page errors " + w.errors.join(" | "));
    } finally { await w.context.close(); }
  }
  const w = await openWindow(browser, "network", HTML, { size: [2560, 1440], alerts: alertsOf(ROWS), universe: { status: "pending" }, files });
  try {
    await ready(w.page);
    const v = await seen(w.page), first = v.tags.filter((t) => t.i === 0);
    if (first.length !== 1 || !first[0].text.startsWith("Sector unread") || !v.rows.length || v.rows.some((r) => r.sector !== "Sector unread")) bad.push("sectors that were not read are named: " + first.map((t) => t.text).join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

async function keptProblems(files = {}) {
  const bad = [], more = { ...LONG.find((r) => r.t === BUSY), k: 555, oc: BUSY + "|live", spanStart: new Date(NOW - 20000).toISOString(), prem: 90e6, askPrem: 88e6, bidPrem: 1e6, id: "b", ts: NOW - 2e4 };
  const w = await openWindow(browser, "network", HTML, { size: [1180, 820], coarse: true, alerts: alertsOf(LONG), files, rail: (ws) => {
    ws.send(JSON.stringify({ v: 1, k: "ctl", t: "hello", ep: 1, sq: 0, at: NOW, topics: ["fl"], meta: {}, rows: [] }));
    setTimeout(() => ws.send(JSON.stringify({ v: 1, k: "fl", ep: 1, sq: 1, at: NOW, snap: true, fresh: { state: "live", readAt: new Date(NOW).toISOString() }, meta: {}, rows: [{ ...LONG[2], id: "a", ts: NOW - 9e4 }] })), 300);
  } });
  try {
    await ready(w.page);
    await w.page.click('#pnNetHost .nb-tag[data-id="n:' + BUSY + '"]');
    await w.page.waitForTimeout(600);
    const held = await w.page.evaluate(() => { const b = document.getElementById("pnBody"); b.scrollTop = 200; return b.scrollTop; });
    w.socket().send(JSON.stringify({ v: 1, k: "fl", ep: 1, sq: 2, at: NOW + 1, fresh: { state: "live", readAt: new Date(NOW).toISOString() }, meta: {}, rows: [more] }));
    const came = await w.page.waitForFunction((n) => document.getElementById("pnMeta").textContent.includes(n + " windows"), LONG.length + 1, { timeout: 12000 }).then(() => true).catch(() => false);
    await w.page.waitForTimeout(600);
    const after = await w.page.evaluate(() => document.getElementById("pnBody").scrollTop);
    if (!came) bad.push("the new window never arrived");
    if (held < 100 || Math.abs(after - held) > 1) bad.push("a new window moves the reader from " + held + " to " + after + " px");
    if (w.errors.length) bad.push("page errors " + w.errors.join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

async function railProblems(files = {}) {
  const bad = [], late = { ...ROWS[0], t: "SYA101", k: 555, cp: "C", oc: "SYA101|live", spanStart: new Date(NOW - 20000).toISOString(), prem: 90e6, askPrem: 88e6, bidPrem: 1e6 };
  const w = await openWindow(browser, "network", HTML, { alerts: alertsOf(ROWS), files, rail: (ws) => {
    const send = (o) => ws.send(JSON.stringify(o));
    send({ v: 1, k: "ctl", t: "hello", ep: 1, sq: 0, at: NOW, topics: ["fl"], meta: {}, rows: [] });
    setTimeout(() => send({ v: 1, k: "fl", ep: 1, sq: 1, at: NOW, snap: true, fresh: { state: "live", readAt: new Date(NOW).toISOString() }, meta: {}, rows: [{ ...ROWS[2], id: "a", ts: NOW - 9e4 }] }), 300);
    setTimeout(() => send({ v: 1, k: "fl", ep: 1, sq: 2, at: NOW + 1, fresh: { state: "live", readAt: new Date(NOW).toISOString() }, meta: {}, rows: [{ ...late, id: "b", ts: NOW - 2e4 }] }), 1500);
  } });
  try {
    await ready(w.page);
    const came = await w.page.waitForFunction((n) => document.getElementById("pnMeta").textContent.includes(n + " windows"), ROWS.length + 1, { timeout: 12000 }).then(() => true).catch(() => false);
    await w.page.waitForTimeout(300);
    const v = await seen(w.page), want = pathsOf(ROWS.concat(late));
    if (!came) bad.push("a window from the rail is not merged once: " + v.meta);
    if (wrongRows(v.rows, want) >= 0 || v.rows[0].t !== "SYA101") bad.push("the arrival does not reach its path: " + JSON.stringify(v.rows[0]).slice(0, 140));
    bad.push(...pictureProblems(v, "with an arrival", sum(want, (p) => p.v)));
    if (w.asked.filter((u) => u === "/api/flows/flowalerts").length !== 1) bad.push("an arrival made the page read the whole list again");
    if (w.errors.length) bad.push("page errors " + w.errors.join(" | "));
  } finally { await w.context.close(); }
  return bad;
}

try {
  for (const opts of [{ size: [1440, 900], deep: true }, { size: [2560, 1440] }, { size: [1024, 768] }, { size: [420, 900] }, { size: [390, 844], coarse: true }]) eq(await pageProblems(opts), [], "the picture, the paths and the fit hold at " + opts.size.join("x"));
  for (const opts of HELD) eq(await chosenProblems(opts), [], "a chosen name's paths and windows are listed whole");
  for (const opts of [HELD[0], HELD[5]]) eq(await chosenProblems(opts, LONE), [], "and stay whole when a second name has more paths than the first");
  for (const opts of TALL) eq(await chosenProblems({ ...opts, expiry: true }, LONG), [], "sixteen paths by expiry neither spill the card nor hide the windows");
  eq(await keptProblems(), [], "a new window leaves the reader where they are in a chosen name's lists");
  eq(await linkProblems(), [], "a choice travels between the windows once each way and never comes back");
  eq(await stateProblems(), [], "a failed, a pending, an empty and an unsided read, and unread sectors, are each said with their reason");
  eq(await railProblems(), [], "a window that arrives is merged once and lights its own path, with no second read");
  const PLANTS = [
    ["the foot counts what is shown", pageProblems, [[FILE, 'at.more.textContent = "+" + F.int(n)', 'at.more.textContent = "+" + F.int(shown)']]],
    ["a flagged name with no stated side is not counted", pageProblems, [[FILE, "names = new Set(S.rows.filter((r) => r && typeof r.t", "names = new Set(S.rows.filter((r) => r && (r.askPrem || r.bidPrem) && typeof r.t"]]],
    ["bearish premium printed with a rise", pageProblems, [[FILE, 'r.tone < 0 ? "\\u25bc " : "")', 'r.tone < 0 ? "\\u25b2 " : "")']]],
    ["a chosen name leaves every path", (f) => pageProblems({ deep: true, files: f }), [[FILE, "own = through(S.ways, S.node, m.layers)", "own = through(S.ways, null, m.layers)"]]],
    ["the path box is not told its row count", (f) => chosenProblems({ size: [1440, 900], files: f }, LONE), [[FILE, ', count: (n) => at.box.style.setProperty("--n", String(n))', ""]]],
    ["a sortable heading is given a plain one's room", (f) => chosenProblems({ size: [390, 844], coarse: true, files: f }), [[OWN, "height: calc(24px + var(--px-row) * var(--n)); }", "height: calc(18px + var(--px-row) * var(--n)); }"]]],
    ["a phone's list is a row short", (f) => chosenProblems({ size: [390, 844], coarse: true, files: f }), [[OWN, "height: calc(24px + 44px * 12); }", "height: calc(18px + 44px * 12); }"]]],
    ["a touch row is given a mouse row's room", (f) => chosenProblems({ size: [768, 1024], coarse: true, files: f }), [[OWN, "--px-row: 44px;", "--px-row: 28px;"]]],
    ["a narrow layout squeezes the windows out", (f) => chosenProblems({ size: [1024, 768], files: f }), [[OWN, ".px-list[data-own] .px-wins { flex: 1 0 auto; }", ".px-list[data-own] .px-wins { }"], [OWN, "flex-basis: calc(24px + var(--px-row) * var(--w)); }", "}"]]],
    ["a touch desk squeezes the windows out", (f) => chosenProblems({ size: [1180, 820], coarse: true, files: f }), [[OWN, "@media (max-width: 1099.98px), (pointer: coarse) {", "@media (max-width: 1099.98px) {"]]],
    ["a short desk keeps no windows under a long path list", (f) => chosenProblems({ size: [1280, 650], expiry: true, files: f }, LONG), [[OWN, "flex: 1 0 calc(24px + var(--px-row) * min(var(--w), 4)); }", "flex: 1 1 0; }"]]],
    ["a long path list spills out of its card", (f) => chosenProblems({ size: [1180, 820], coarse: true, expiry: true, files: f }, LONG), [[OWN, ".px-list[data-own] > .px-body { overflow: hidden auto;", ".px-list[data-own] > .px-body {"]]],
    ["a phone's card catches the page scroll", (f) => chosenProblems({ size: [390, 844], coarse: true, files: f }), [[OWN, "margin-bottom: 10px; }", "margin-bottom: 0; }"]]],
    ["a new window scrolls the reader back to the top", keptProblems, [[FILE, "if (S.node !== topped) { topped = S.node; at.body.scrollTop = 0; }", "at.body.scrollTop = 0;"]]],
    ["the scroller shears the rows' highlight", (f) => chosenProblems({ size: [1440, 900], files: f }), [[OWN, "min-height: 0; margin: 0 -10px -4px; padding: 0 10px 4px; }", "min-height: 0; }"]]],
    ["the last link's ring is cut", (f) => chosenProblems({ size: [1280, 650], expiry: true, files: f }, LONG), [[OWN, "margin: 0 -10px -4px; padding: 0 10px 4px; }", "margin: 0 -10px; padding: 0 10px; }"]]],
    ["a scrollbar that arrives moves the columns", (f) => chosenProblems({ size: [1440, 900], files: f }), [[OWN, "scrollbar-gutter: stable; ", ""]]],
    ["the windows heading waits below the fold", (f) => chosenProblems({ size: [1024, 768], coarse: true, files: f }), [[OWN, ".px-list[data-own] .px-cap { position: sticky;", ".px-list[data-own] .px-cap { position: static;"]]],
    ["the windows table paints over its heading", (f) => chosenProblems({ size: [1024, 768], coarse: true, files: f }), [[OWN, "bottom: -4px; z-index: 3; }", "bottom: -4px; z-index: 2; }"]]],
    ["rows show through the windows heading", (f) => chosenProblems({ size: [1024, 768], coarse: true, files: f }), [[OWN, "linear-gradient(var(--lx-pane), var(--lx-pane)), var(--ground-base);", "linear-gradient(var(--lx-pane), var(--lx-pane));"]]],
    ["a choice brings a scrollbar's room and moves the columns", (f) => chosenProblems({ size: [1440, 900], files: f }), [[OWN, "scrollbar-gutter: stable; ", ""], [OWN, "scroll-padding-block: 31px; }", "scroll-padding-block: 31px; scrollbar-gutter: stable; }"]]],
    ["a path taken by the keyboard hides under the heading", (f) => chosenProblems({ size: [1280, 650], expiry: true, files: f }, LONG), [[OWN, " scroll-padding-block: 31px;", ""]]],
    ["a new choice leaves the card scrolled", (f) => chosenProblems({ size: [1180, 820], coarse: true, expiry: true, files: f }, LONG), [[FILE, "if (S.node !== topped) { topped = S.node; at.body.scrollTop = 0; }", ""]]],
    ["a narrow layout cannot scroll its lists", (f) => chosenProblems({ size: [1024, 768], files: f }), [[OWN, ".px-list[data-own] > .px-body { overflow: hidden auto;", ".px-list[data-own] > .px-body { overflow: hidden;"]]],
    ["the expiry switch does not reach the list", (f) => pageProblems({ deep: true, files: f }), [[FILE, "if (turned) paint(); else rows();", "rows();"]]],
    ["light that is not the premium", pageProblems, [[BEAM, "v: p.v, w: p.v * k, at:", "v: p.v, w: Math.sqrt(p.v * M.total) * k * 0.4, at:"]]],
    ["labels that cover each other", pageProblems, [[BEAM, 'top: q.c0 - 3 + "px" };', 'top: q.c0 * 0.08 + 40 + "px" };']]],
    ["the peer's choice is echoed", linkProblems, [[FILE, 'choose("n:" + sel.value, false); return; }', 'choose("n:" + sel.value, true); return; }']]],
    ["a popped path leaves the page", linkProblems, [[FILE, "pick(r) { if (!popped) return false;", "pick(r) { if (popped) return false;"]]],
    ["the peer's sector is ignored", linkProblems, [[FILE, "if (n) choose(n.id, false);", ""]]],
    ["a failed read is called quiet", stateProblems, [[FILE, 'quiet("unavailable", "The network could not be read."', 'quiet("empty", "Nothing is flagged in this read."']]],
    ["unread sectors are called no sector", stateProblems, [[FILE, "else S.unread = true;", "else S.sectors = new Map();"]]],
    ["the rail is not merged", railProblems, [[FILE, "S.live.delete(k); S.live.set(k, r); }", "S.live.delete(k); }"]]],
  ];
  for (const [name, run, edits] of PLANTS) { const files = plant(edits), got = run === pageProblems ? await pageProblems({ files }) : await run(files).catch((e) => [String(e.message).slice(0, 80)]); ok(got.length > 0, "a planted wrong build is caught: " + name); PLANTED++; }
} finally { await browser.close(); }
console.log(`flows-popout-render: ${checks} checks, ${PLANTED} planted wrong builds caught`);
