import fs from "node:fs";
import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { build, openPage, SEVEN, gate, turns, portrait, parted, places, shifts, cutRings } from "./lib/bench-world.mjs";
import { luxRead, readWith, luxFaults, settled } from "./lib/lux-audit.mjs";
import { audit, focusAudit } from "./lib/design2-audit.mjs";

const ONLY = process.env.BD_ONLY ? new RegExp(process.env.BD_ONLY) : null, MINUS = "\u2212", LIST = ["SYB107", "NVDA", "SYA101", "SYC113"];
const W = build({ seed: 4 }), T = W.truth, BAND = 1, names = [...T.name.values()];
const sideOf = (q) => (q.score === null || Math.abs(q.score) <= BAND ? 0 : Math.sign(q.score));
const onSide = (side) => names.filter((q) => sideOf(q) === side).sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
const signed = (v, dp = 0) => { const n = Math.round(Math.abs(v) * 10 ** dp); return (n && v < 0 ? MINUS : n && v > 0 ? "+" : "") + (n / 10 ** dp).toFixed(dp); };
const pct2 = (v) => { const n = Math.floor((Math.round(Math.abs(v) * 1e6) + 50) / 100); return (n && v < 0 ? MINUS : n && v > 0 ? "+" : "") + (n / 100).toFixed(2) + "%"; };
const close = (text, v) => { const m = /^([+\u2212]?)\$?([\d,]+)(?:\.(\d+))?([KMB]?)/.exec(String(text).trim()); if (!m) return false; const unit = { K: 1e3, M: 1e6, B: 1e9 }[m[4]] || 1, got = (m[1] === MINUS ? -1 : 1) * Number(m[2].replace(/,/g, "") + "." + (m[3] || "0")) * unit; return Math.abs(got - v) <= 0.5001 * unit / 10 ** (m[3] || "").length; };
const trt = (iso) => { const d = new Date(Date.parse(iso) + 3 * 36e5); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
const mineState = (list) => ({ member: "test", version: 3, maxNames: 200, mode: "server", reason: null, watchlist: list, unreadable: false });

const browser = await launch();
let checks = 0;
const settle = (page) => page.waitForFunction(() => document.querySelector("#bdBody").dataset.state === "ready" && document.querySelectorAll("#bdBody .lx-tb .lx-tr").length > 0, null, { timeout: 45000 });

const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].map((tr) => {
  const at = (k) => { const c = tr.querySelector('.lx-tc[data-k="' + k + '"]'); return c ? { text: c.innerText.replace(/\s+/g, " ").trim(), tone: c.dataset.tone || (c.querySelector("[data-tone]") || { dataset: {} }).dataset.tone || null, held: c.dataset.held || null } : null; };
  return { t: tr.querySelector(".lx-tk").textContent, h: tr.getBoundingClientRect().height, href: (tr.querySelector("a.lx-go") || {}).href || "", s: at("s"), px: at("px"), chg: at("chg"), net: at("net"), td: at("td"), ed: at("ed"), i: at("i"), mv: at("mv") };
}));

async function frame(page, t, v) {
  await page.waitForFunction(() => document.getElementById("bdMeta").textContent !== "", null, { timeout: 15000 }).catch(() => null);
  const g = await page.evaluate(() => ({ h1: [...document.querySelectorAll("h1")].map((n) => n.textContent), tabs: [...document.querySelectorAll("#bdTabs [role=tab]")].map((n) => [n.textContent, n.getAttribute("aria-selected"), n.getAttribute("href")]), sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth, title: document.getElementById("bdHeroT").textContent, meta: document.getElementById("bdMeta").textContent, facts: [...document.querySelectorAll(".bd-fact")].map((n) => n.innerText.replace(/\s+/g, " ").trim()) }));
  t(g.h1.join() === "Boards", "the page has one first heading", g.h1);
  t(g.tabs.map((x) => x[0]).join() === "Bullish,Bearish,Mine" && g.tabs.filter((x) => x[1] === "true").length === 1, "three views, one of them selected", g.tabs);
  t(g.sw <= g.iw && (v.size === "phone" || g.sh <= g.ih + 1), "the page keeps to one screen on a desk and never moves sideways", [g.sh, g.ih, g.sw]);
  t(g.meta === "Mon, Dec 7 close; prices live" || v.size === "phone", "the head names the ranking session and says the prices are live", g.meta);
  const counts = await page.evaluate(() => [...document.querySelectorAll("[data-rail-count]")].map((n) => [n.dataset.railCount, n.hidden ? null : n.textContent])), of = Object.fromEntries(counts);
  t(of.long === String(onSide(1).length) && of.short === String(onSide(-1).length), "the sidebar counts both sides as the page does", counts);
  t(g.facts.length === 4 && g.facts.every((f) => f.length > 4 && !/undefined|NaN|null/.test(f)), "four readings stand beside the field", g.facts);
}

const listed = (side) => async (page, t, v) => {
  const rows = await rowsOf(page), want = onSide(side), title = await page.locator("#bdHeroT").textContent(), live = (x) => T.live.get(x);
  t(title.startsWith(`${want.length} of ${names.filter((q) => q.score !== null).length} names lean ${side > 0 ? "bullish" : "bearish"}`), "the title counts the side", title);
  t(rows.length === want.length && new Set(rows.map((r) => r.t)).size === want.length, "every name of the side has one row", [rows.length, want.length]);
  t(rows.every((r, i) => sideOf(T.name.get(r.t)) === side && (!i || Math.abs(T.name.get(rows[i - 1].t).score) >= Math.abs(T.name.get(r.t).score))), "the rows run from the strongest score down");
  for (const r of rows.slice(0, 30)) {
    const q = T.name.get(r.t), l = live(r.t);
    t(r.s.text === signed(q.score), "a row prints its own score with its sign", [r.t, r.s.text, q.score]);
    t(r.chg.text === pct2(l ? l.chg : q.chg), "a row prints the live move, or the close's when nothing is live", [r.t, r.chg.text, l ? l.chg : q.chg]);
    if (r.px) t(r.px.text === (l ? l.px : q.px).toFixed(2) && Boolean(r.px.held) === !l && (!l || !r.chg.tone || r.chg.tone === (l.chg > 0 ? "up" : "down")), "a price that is not live is dimmed and has no colour", [r.t, r.px, r.chg.tone]);
    if (r.net && q.row) t(close(r.net.text, q.row.netPrem) && (r.net.tone === (q.row.netPrem > 0 ? "up" : "down")), "net premium is the ranking session's", [r.t, r.net.text, q.row.netPrem]);
    if (r.td) t(l ? close(r.td.text, l.net) : r.td.text === "\u2014", "today's net premium is live or a dash", [r.t, r.td.text]);
    t(r.href.endsWith("/flows/ticker/?t=" + r.t), "a row opens its name", r.href);
  }
  if (v.size !== "phone") t(rows.filter((r) => r.i.text === "1").length === 1 && rows[0].i.text === "1", "ranks start at one");
};

const drawnOn = (lit) => async (page, t) => {
  const g = await page.evaluate(() => {
    const host = document.getElementById("bdField"), svgs = [...host.querySelectorAll("svg")], cv = host.querySelector("canvas"), c = cv.getContext("2d"), k = cv.width / host.clientWidth;
    const word = (x) => /^[A-Z]/.test(x.textContent), text = [...host.querySelectorAll("text:not(.bd-nm)")].map((x) => ({ s: x.textContent, x: Number(x.getAttribute("x")), y: Number(x.getAttribute("y")), word: word(x), on: x.classList.contains("lx-tx-1") })), box = (x) => { const b = x.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height]; }, said = [...host.querySelectorAll(".bd-nm")].map((x) => ({ s: x.textContent, box: box(x) })), names = [...host.querySelectorAll("text:not(.bd-nm)")].filter(word).map((x) => ({ s: x.textContent, box: box(x) }));
    const mid = Number(/M\S+ (\S+)H/.exec(svgs[0].querySelector(".lx-rule-l").getAttribute("d"))[1]);
    return { W: host.clientWidth, H: host.clientHeight, text, said, names, mid, lit: (() => { const d = c.getImageData(0, 0, cv.width, cv.height).data, out = []; for (let x = 0; x < cv.width; x++) { let up = 0, down = 0; for (let y = 0; y < cv.height; y++) { const a = d[4 * (y * cv.width + x) + 3]; if (a > 90) { if (y / k < mid) up++; else down++; } } out.push([up / k, down / k]); } return out; })(), k };
  });
  const ticks = g.text.filter((x) => !x.word).map((x) => [Number(x.s.replace(MINUS, "-")), x.x]).sort((a, b) => a[0] - b[0]), lo = ticks[0], hi = ticks[ticks.length - 1], X = (v) => lo[1] + (v - lo[0]) / (hi[0] - lo[0]) * (hi[1] - lo[1]);
  t(ticks.length >= 4 && ticks.every(([v, x], i) => Math.abs(X(v) - x) < 1.1 && (!i || x > ticks[i - 1][1])) && ticks.some(([v]) => v === 0), "the field's scale is even, runs through zero and puts bullish on the right", ticks);
  const tags = g.text.filter((x) => x.word), edge = (x) => x < 40 || x > g.W - 40;
  t(tags.length >= 8 && tags.every((x) => T.name.has(x.s) && (edge(x.x) || Math.abs(X(T.name.get(x.s).score) - x.x) < 9)), "a name in the field stands at its own score", tags.filter((x) => !edge(x.x) && Math.abs(X(T.name.get(x.s).score) - x.x) >= 9));
  t(tags.every((a, i) => tags.every((b, j) => i >= j || Math.abs(a.y - b.y) >= 10 || Math.abs(a.x - b.x) >= 3.4 * (a.s.length + b.s.length) - 2)), "no name in the field stands on another");
  const meets = (a, b) => a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1;
  t(g.said.length === 2 && /^\u25b2 net (premium )?bought/.test(g.said[0].s) && g.said[0].box[3] < g.mid && /^\u25bc net sold; lines /.test(g.said[1].s) && g.said[1].box[1] > g.mid && g.said.every((a) => a.box[0] >= 0 && a.box[2] <= g.W), "the half above the line says bought and the half below says sold", g.said);
  t(g.said.every((a) => g.names.every((b) => !meets(a.box, b.box))), "no name in the field stands on what the two halves say", g.names.filter((b) => g.said.some((a) => meets(a.box, b.box))));
  const strong = names.filter((q) => q.score !== null && Math.abs(q.tilt) > 0.3 && names.filter((o) => o.score === q.score).length === 1 && Math.abs(q.score) < 80);
  t(strong.filter((q) => sideOf(q) === lit).length >= 2 && strong.every((q) => { const c = Math.round(X(q.score) * g.k), near = g.lit.slice(c - 2, c + 3), up = Math.max(...near.map((z) => z[0])), down = Math.max(...near.map((z) => z[1])); return sideOf(q) === lit ? (q.tilt > 0 ? up > 8 && up > down : down > 8 && down > up) : true; }), "light rises for premium bought and falls for premium sold", strong.length);
  return X;
};
const drawn = drawnOn(1);

async function dragged(page, t) {
  const X = await drawn(page, () => {}), box = await page.locator("#bdField").boundingBox();
  await page.mouse.move(box.x + X(20), box.y + 60); await page.mouse.down(); await page.mouse.move(box.x + X(32), box.y + 62, { steps: 4 }); await page.mouse.move(box.x + X(45), box.y + 62, { steps: 4 }); await page.mouse.up();
  const read = await page.locator("#bdCount").innerText(), m = /Score \+(\d+) to \+(\d+)\s+(\d+) of (\d+)/.exec(read.replace(/\s+/g, " "));
  t(Boolean(m) && Math.abs(Number(m[1]) - 20) <= 1 && Math.abs(Number(m[2]) - 45) <= 1, "a drag over the field selects its range of scores", read);
  if (!m) return;
  const want = onSide(1).filter((q) => q.score >= Number(m[1]) && q.score <= Number(m[2])).map((q) => q.t).sort(), rows = (await rowsOf(page)).map((r) => r.t).sort();
  t(rows.join() === want.join() && Number(m[3]) === want.length && Number(m[4]) === onSide(1).length, "the table holds the names of the range and nothing else", [rows.length, want.length]);
  await page.locator(".bd-clear").click();
  t((await rowsOf(page)).length === onSide(1).length && await page.locator("#bdCount").isHidden(), "clearing the range brings every name back");
}

async function keyed(page, t) {
  await page.locator("#bdField").focus();
  await page.keyboard.press("Home");
  const line = names.filter((q) => q.score !== null).sort((a, b) => a.score - b.score), low = line.filter((q) => q.score === line[0].score).map((q) => q.t);
  let read = await page.locator("#bdHero .bd-read").innerText();
  t(low.some((x) => read.startsWith(x)) && read.includes(signed(line[0].score)), "Home reads the lowest score aloud in the title's place", read);
  await page.keyboard.press("End");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  read = (await page.locator("#bdCount").innerText()).replace(/\s+/g, " ");
  const m = /Score \+(\d+) to \+(\d+)/.exec(read);
  t(Boolean(m) && Number(m[2]) === line[line.length - 1].score && Number(m[1]) === line[line.length - 5].score, "Shift with the arrows selects a range from the keyboard", read);
  await page.keyboard.press("Escape");
  t((await rowsOf(page)).length === onSide(1).length, "Escape lets the range go");
}

async function found(page, t) {
  await page.locator(".bd-q").fill("sya");
  const want = onSide(1).filter((q) => q.t.startsWith("SYA")).map((q) => q.t).sort();
  t((await rowsOf(page)).map((r) => r.t).sort().join() === want.join() && /\d+ of \d+/.test(await page.locator("#bdCount").innerText()), "typing narrows the list to the letters");
  await page.locator(".bd-q").press("Escape");
  t((await rowsOf(page)).length === onSide(1).length, "Escape empties the search");
  await page.locator(".bd-q").fill("zzzz");
  t((await page.locator("#bdBody .bd-none").innerText()) === "No name on this board matches.", "a search with no answer says so");
  await page.locator(".bd-q").press("Escape");
}

async function sorted(page, t) {
  const move = (r) => { const l = T.live.get(r.t); return l ? l.chg : T.name.get(r.t).chg; };
  await page.locator('.lx-th [data-k="chg"] button').click();
  let rows = await rowsOf(page);
  t(rows.every((r, i) => !i || move(rows[i - 1]) >= move(r) - 1e-9) && await page.locator('.lx-th [data-k="chg"]').getAttribute("aria-sort") === "descending", "a press on Day ranks by the day's move");
  await page.locator('.lx-th [data-k="chg"] button').click();
  rows = await rowsOf(page);
  t(rows.every((r, i) => !i || move(rows[i - 1]) <= move(r) + 1e-9) && await page.locator('.lx-th [data-k="chg"]').getAttribute("aria-sort") === "ascending", "a second press turns the order round");
  await page.reload();
  await settle(page);
  rows = await rowsOf(page);
  t(rows.every((r, i) => !i || move(rows[i - 1]) <= move(r) + 1e-9), "the chosen order is kept for the next visit");
  await page.locator('.lx-th [data-k="chg"] button').click();
  rows = await rowsOf(page);
  t(!/fx_board/.test(await page.evaluate(() => document.cookie)) && rows.every((r, i) => !i || Math.abs(T.name.get(rows[i - 1].t).score) >= Math.abs(T.name.get(r.t).score)), "a third press returns to the rank and forgets the order");
}

async function glimpsed(page, t, v) {
  const row = page.locator("#bdBody .lx-tb .lx-tr").filter({ has: page.locator(".lx-tk", { hasText: /^SYA101$/ }) }), before = v.seen.filter((x) => x.startsWith("card")).length;
  t(before === 0, "no card is read before a name is asked for", before);
  await row.locator(".bd-more").click();
  await page.waitForFunction(() => { const b = document.querySelector("#bdBody .bd-pk"); return b && /Implied, 30 days/.test(b.innerText); }, null, { timeout: 20000 }).catch(() => null);
  const card = W.card("SYA101"), q = T.name.get("SYA101"), g = await page.evaluate(() => { const b = document.querySelector("#bdBody .bd-pk"); return b ? { text: b.innerText.replace(/\s+/g, " "), h: b.getBoundingClientRect().height, view: document.getElementById("bdBody").getBoundingClientRect().bottom - b.getBoundingClientRect().bottom, link: b.querySelector("a.lx-btn").getAttribute("href"), labels: [...b.querySelectorAll(".bd-pk-c text")].map((n) => n.textContent) } : null; });
  t(Boolean(g), "the row's end opens a preview in place");
  if (!g) return;
  t(v.seen.filter((x) => x.startsWith("card")).join() === "card?t=SYA101", "one read, for that name alone", v.seen.filter((x) => x.startsWith("card")));
  t(g.text.includes(card.panels.context.lead.say) && g.text.includes("Last session " + signed(q.prev)) && g.text.includes(card.panels.pricedMove.low.toFixed(2) + " to " + card.panels.pricedMove.high.toFixed(2)), "the preview says the card's first sentence, the last score and the implied range", g.text.slice(0, 220));
  t(["Call wall", "Put wall", "Flip"].every((k) => g.labels.some((x) => x.startsWith(k + " "))) && !g.labels.some((x) => /Max pain/.test(x)), "the levels are named with their prices, and a thin one is left out", g.labels);
  t(g.view >= -1 && g.link === "/flows/ticker/?t=SYA101", "the preview fits the list and leads to the name", g.view);
  await page.keyboard.press("Escape");
  t(await page.locator("#bdBody .bd-pk").count() === 0 && await page.evaluate(() => Boolean(document.activeElement && document.activeElement.closest(".lx-tr") && document.activeElement.closest(".lx-tr").querySelector(".lx-tk").textContent === "SYA101")), "Escape closes it and focus returns to the row");
}

async function turned(page, t) {
  await page.locator("#bdT-short").click();
  await page.waitForFunction(() => /bearish/.test(document.getElementById("bdHeroT").textContent));
  t(new URL(page.url()).pathname === "/flows/short/" && await page.title() === "Flows \u2014 Bearish names", "a view has its own address and title", [page.url(), await page.title()]);
  await listed(-1)(page, t, { size: "desk" });
  await page.goBack();
  await page.waitForFunction(() => /bullish/.test(document.getElementById("bdHeroT").textContent));
  t(new URL(page.url()).pathname === "/flows/long/" && await page.locator("#bdT-long").getAttribute("aria-selected") === "true", "Back returns to the view before", page.url());
  await page.locator("#bdT-long").press("ArrowRight");
  t(new URL(page.url()).pathname === "/flows/short/" && await page.evaluate(() => document.activeElement.id === "bdT-short"), "the arrow keys walk the views");
}

async function exported(page, t) {
  await page.locator(".ui-exp summary").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator(".ui-exp-i", { hasText: /^CSV$/ }).click()]), lines = fs.readFileSync(await file.path(), "utf8").replace(/^\uFEFF/, "").trim().split("\r\n"), head = lines[0];
  t(/^Rank,Ticker,Sector,Score/.test(head) && !/last|price|day change|move,/i.test(head.replace(/Priced move/g, "")), "the file holds the site's own figures and no price of the feed", head);
  t(lines.length === onSide(1).length + 3 && lines[1].split(",")[1] === onSide(1).filter((q) => q.score === onSide(1)[0].score).map((q) => q.t).find((x) => x === lines[1].split(",")[1]), "the file holds every row of the view", lines.length);
}

const laws = (extra = []) => async (page, t) => {
  await settled(page, { tries: 8, gap: 250 });
  const read = await page.evaluate(luxRead, readWith()), base = await page.evaluate(audit), focus = await page.evaluate(focusAudit, 14), bad = luxFaults(read, base).filter((x) => !extra.some((re) => re.test(x))).concat(focus.bad.map((x) => "NO FOCUS RING: " + x));
  t(bad.length === 0, "the design's rules hold", bad.slice(0, 4));
  const cut = await cutRings(page, "#bd");
  t(cut.length === 0, "a focus ring is drawn whole inside its pane", cut.slice(0, 4));
};

const zOf = (x) => { const l = T.live.get(x); return l.chg / (l.iv30p / Math.sqrt(252)); };
const stripped = (list) => async (page, t) => {
  await page.waitForFunction((n) => document.querySelectorAll("#bdBody .bd-strips .lx-tb .lx-tr").length === n && document.querySelector("#bdBody .bd-strips .lx-tb svg"), list.length, { timeout: 30000 });
  const g = await page.evaluate(() => [...document.querySelectorAll("#bdBody .bd-strips .lx-tb .lx-tr")].map((tr) => {
    const c = (k) => tr.querySelector('.lx-tc[data-k="' + k + '"]'), svg = c("z").querySelector("svg"), dots = [...svg.querySelectorAll("circle")], ref = svg.querySelectorAll(".lx-ref"), line = [...svg.querySelectorAll("path")].find((p) => p.getAttribute("stroke-linejoin"));
    return { t: tr.querySelector(".lx-tk").textContent, px: c("px").innerText.replace(/\s+/g, " ").trim(), s: c("s").innerText.replace(/\s+/g, " ").trim(), net: c("td") ? c("td").querySelector(".lx-tv").textContent : null, news: c("wh") ? [...c("wh").querySelectorAll(".bd-ch")].map((n) => n.textContent) : [], H: svg.viewBox.baseVal.height, w: svg.viewBox.baseVal.width, end: dots.length ? [Number(dots[dots.length - 1].getAttribute("cx")), Number(dots[dots.length - 1].getAttribute("cy"))] : null, refs: [...ref].map((p) => Number(/M0 (\S+)H/.exec(p.getAttribute("d"))[1])), pen: line ? (line.getAttribute("d").match(/M/g) || []).length : 0 };
  }));
  t(g.map((r) => r.t).join() === list.slice().sort((a, b) => Math.abs(zOf(b)) - Math.abs(zOf(a))).join(), "strips run from the largest move in implied days", g.map((r) => r.t));
  const every = list.flatMap((x) => { const l = T.live.get(x), im = l.iv30p / Math.sqrt(252); return l.price.filter((p) => p !== null).map((p) => Math.abs((p / l.prev - 1) / im)); }), top = Math.max(1.25, ...every.map((v) => Math.ceil(v * 4 + 0.2) / 4));
  for (const r of g) {
    const l = T.live.get(r.t), q = T.name.get(r.t), im = l.iv30p / Math.sqrt(252), last = l.price.filter((p) => p !== null).pop(), mid = Math.round(r.H / 2) + 0.5, half = r.H / 2 - 6, y = (v) => mid - Math.max(-1, Math.min(1, v / top)) * half;
    t(r.px === l.px.toFixed(2) + " " + pct2(l.chg), "a strip prints the last price and the day", [r.t, r.px]);
    t(r.end && Math.abs(r.end[1] - y((last / l.prev - 1) / im)) < 0.7 && r.end[0] > r.w * 0.8, "a path ends at the day's move on the one scale all strips share", [r.t, r.end, y((last / l.prev - 1) / im)]);
    t(r.refs.length === 2 && r.refs.every((v) => Math.abs(Math.abs(v - mid) - half / top) < 1.1), "the dotted lines stand one implied day from the close", [r.refs, half / top]);
    if (r.net !== null) t(close(r.net, l.net), "the premium path ends at the strip's own net", [r.t, r.net, l.net]);
    t(q ? r.s.startsWith(q.score === null ? "\u2014" : signed(q.score)) : r.s.startsWith("\u2014"), "a strip prints tonight's score", [r.t, r.s]);
    if (r.news.length) t(r.news.every((x) => x.length > 4 && x.split(/\s+/).length <= 14 && !/undefined|NaN/.test(x)), "what changed is said in short sentences", r.news);
  }
};

async function plain(page, t) {
  const g = await page.evaluate(() => ({ text: document.getElementById("bdBody").innerText, made: document.querySelectorAll('img[src="x"]').length }));
  t(g.made === 0 && g.text.includes("<img src=x>"), "a company's name is text, whatever it holds");
}

async function crossed(page, t) {
  const row = page.locator('.bd-strips .lx-tb .lx-tr').first(), own = await row.locator(".lx-tk").textContent(), box = await row.locator('.lx-tc[data-k="z"]').boundingBox(), l = T.live.get(own), i = 9;
  const mins = (Date.parse(T.t[i]) - T.open) / 6e4, x = box.x + 1 + mins / 390 * (box.width - 9);
  await page.mouse.move(x, box.y + box.height / 2);
  const read = (await page.locator("#bdHero .bd-read").innerText()).replace(/\s+/g, " ");
  t(l.price[i] === null || (read.includes(trt(T.t[i]) + " TRT") && read.includes(own) && read.includes(l.price[i].toFixed(2)) && read.includes(pct2(l.price[i] / l.prev - 1))), "the crosshair reads the nearest stored minute", [read, l.price[i], trt(T.t[i])]);
  t(await page.locator(".bd-x").count() >= 1, "one line crosses every strip");
  await page.mouse.move(5, 5);
  t(await page.locator("#bdHero .bd-read").count() === 0, "leaving gives the title back");
  await row.locator(".lx-go").focus();
  await page.keyboard.press("ArrowLeft");
  const key = (await page.locator("#bdHero .bd-read").innerText()).replace(/\s+/g, " "), n = T.t.length - 1;
  t(key.includes(trt(T.t[n]) + " TRT") && key.includes(l.price[n].toFixed(2)), "the arrow keys read the same path", key);
}

async function switched(page, t) {
  const label = await page.locator(".bd-lists .ui-seg button").allInnerTexts();
  t(label[0] === "My list" && label.length === 4, "the member's list comes first, then the ready ones", label);
  await page.locator(".bd-lists .ui-seg button", { hasText: "Magnificent 7" }).click();
  await stripped(SEVEN.slice())(page, t);
  t((await page.locator("#bdHeroT").textContent()).startsWith("Magnificent 7: "), "a ready list is named in the title");
}

const MANY = names.filter((q) => q.score !== null && q.prev !== null).slice(0, 24).map((q) => q.t);
async function many(page, t) {
  await page.waitForFunction((n) => document.querySelectorAll('#bdBody .lx-tb .lx-tr .lx-tc[data-k="wh"]').length === n, MANY.length, { timeout: 30000 }).catch(() => null);
  const g = await page.evaluate(() => [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].map((r) => { const c = r.querySelector('.lx-tc[data-k="wh"]'); return { t: r.querySelector(".lx-tk").textContent, what: c && c.textContent, tone: c && c.dataset.tone, all: c && c.title }; }));
  t(g.length === MANY.length && g.every((r) => r.what && r.what.length > 4 && r.what !== "\u2014" && r.what.split(/\s+/).length <= 14 && r.all.startsWith(r.what)), "a list too long for strips still says what changed in each name", g.filter((r) => !r.what).slice(0, 4));
  const side = (v) => sideOf({ score: v }), turned = g.filter((r) => { const q = T.name.get(r.t); return side(q.score) && side(q.prev) !== side(q.score); });
  t(turned.length >= 3 && turned.every((r) => { const q = T.name.get(r.t); return new RegExp("^Turned " + (q.score > 0 ? "bullish" : "bearish") + " on [A-Z][a-z]+, ").test(r.what) && r.what.endsWith(", " + signed(q.prev) + " to " + signed(q.score)) && r.tone === (q.score > 0 ? "up" : "down"); }), "a name that crossed says from where to where", turned.slice(0, 3));
}
const cornered = async (page, t) => {
  const g = await page.evaluate(() => { const a = document.querySelector("#bdTools > .bd-map"), q = a && a.getBoundingClientRect(), row = document.getElementById("bdTools").getBoundingClientRect(), find = document.querySelector("#bdTools .bd-find").getBoundingClientRect(), hit = a && document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return a && { href: a.getAttribute("href"), text: a.textContent, count: document.querySelectorAll(".bd-map").length, inside: q.left >= row.left && q.right <= row.right + 1 && q.top >= row.top - 1 && q.bottom <= row.bottom + 1, level: Math.abs((q.top + q.bottom) / 2 - (find.top + find.bottom) / 2) <= 1, clear: q.left >= find.right, reach: hit === a, tall: q.height }; });
  t(Boolean(g) && g.href === "/flows/field/" && g.text === "Field" && g.count === 1 && g.inside && g.level && g.clear && g.reach && g.tall >= 24, "where the rail has the Field page, the board's tools lead to it", g);
};

async function visited(page, t) {
  await page.waitForFunction(() => /Since your last visit/.test(document.querySelector("#bdBody .lx-th").innerText), null, { timeout: 20000 });
  const lines = await page.evaluate(() => { const tr = [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].find((n) => n.querySelector(".lx-tk").textContent === "SYA101"); return [...tr.querySelectorAll(".bd-ch")].map((n) => n.textContent); });
  t(lines[0] === "Crossed to bullish, +44", "what the server says changed since the last visit leads its row", lines);
}

async function single(page, t, v) {
  await page.waitForFunction(() => /Implied, 30 days/.test(document.getElementById("bdBody").innerText), null, { timeout: 30000 });
  const g = await page.evaluate(() => { const own = document.querySelector("#bdBody .bd-pk, #bdBody .bd-own"), b = own.getBoundingClientRect(), body = document.getElementById("bdBody").getBoundingClientRect(); return { text: own.innerText.replace(/\s+/g, " "), share: b.height / body.height, facts: [...document.querySelectorAll(".bd-fact")].map((n) => n.innerText.replace(/\s+/g, " ").trim()), first: [...document.querySelector(".bd-panes").children].filter((n) => n.getBoundingClientRect().height > 0).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((n) => n.className) }; }), q = T.name.get("SYA101"), rank = onSide(sideOf(q)).findIndex((x) => x.score === q.score) + 1;
  t(g.text.includes("Open SYA101") && (v.size === "phone" || g.share > 0.4), "one name opens its own preview and fills the page", g.share);
  t(g.facts[0].includes(signed(q.score)) && g.facts[0].includes("was " + signed(q.prev)) && new RegExp("^Rank " + rank + " of").test(g.facts[1]), "the readings beside the field are that name's", g.facts);
  if (v.size === "phone") t(g.first[0] === "bd-lede" && /bd-tools|bd-list/.test(g.first[1]), "on a phone the answer comes first, then the name, then the field", g.first);
}

async function alone(page, t) {
  await stripped(SEVEN.slice())(page, t);
  t((await page.locator("#bdHeroT").textContent()).startsWith("Magnificent 7: "), "with no list the page opens on a ready one");
}

async function touched(page, t) {
  const rows = await rowsOf(page);
  t(rows.every((r) => r.h >= 44), "a row is a full touch target", Math.min(...rows.map((r) => r.h)));
  const first = await page.evaluate(() => { const r = document.querySelector("#bdBody .lx-tb .lx-tr").getBoundingClientRect(), bar = document.querySelector(".fx-tabs, .flows-tabbar, nav[data-tabbar]"); return { top: r.top, bar: bar ? bar.getBoundingClientRect().top : innerHeight, n: [...document.querySelectorAll("#bdBody .lx-tb .lx-tr")].filter((x) => x.getBoundingClientRect().bottom < innerHeight - 50).length }; });
  t(first.n >= 5, "five names stand on the first screen of a phone", first);
  await page.locator("#bdBody .lx-tb .lx-tr .lx-go").first().tap();
  await page.waitForFunction(() => { const d = document.querySelector("dialog[open]"); return d && /Open /.test(d.innerText); }, null, { timeout: 15000 }).catch(() => null);
  const d = await page.evaluate(() => { const x = document.querySelector("dialog[open]"); return x ? { b: x.getBoundingClientRect().bottom, h: innerHeight, text: x.innerText.replace(/\s+/g, " ").slice(0, 200) } : null; });
  t(Boolean(d) && Math.abs(d.b - d.h) < 2 && d.text.includes(rows[0].t), "a tap brings the preview up from the foot", d);
}

const quiet = (sentence, retry) => async (page, t) => {
  await page.waitForFunction((x) => document.getElementById("bdHeroT").textContent === x, sentence, { timeout: 20000 }).catch(() => null);
  const g = await page.evaluate(() => ({ title: document.getElementById("bdHeroT").textContent, ticks: document.querySelectorAll("#bdField .lx-hair").length, rows: document.querySelectorAll("#bdBody .lx-tr").length, retry: [...document.querySelectorAll("#bdTools button")].map((b) => b.textContent), digits: /\d/.test(document.getElementById("bdFacts").innerText) }));
  t(g.title === sentence && g.ticks > 3 && g.rows === 0 && !g.digits, "with nothing to show the page says why, once, and prints no figure", g);
  t(g.retry.join() === (retry ? "Try again" : ""), "a failed read can be asked for again", g.retry);
};

const arrived = async (page, t, v) => {
  await page.waitForFunction(() => document.querySelectorAll("#bdField .lx-hair").length > 3, null, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready);
  if (page.url().endsWith("/flows/watch/")) await page.waitForFunction((n) => document.getElementById("bdBody").style.getPropertyValue("--names") === String(n), LIST.length, { timeout: 20000 });
  const ids = ["bdHero", "bdField", "bdFacts", "bdPanel"], was = await places(page, ids);
  v.gate.go();
  await settle(page);
  await page.waitForTimeout(500);
  const now = await places(page, ids), moved = (await shifts(page)).filter((q) => q[0] >= 0.0005);
  t(JSON.stringify(now) === JSON.stringify(was), "the page keeps its places when the figures arrive", [was, now]);
  t(moved.length === 0, "nothing shifts on the way", moved);
};
const boardsFirst = () => { const boards = [], own = gate(/^me\//); return { boards, go: own.go, test: (key) => own.test(key) || /^(board\?side=(long|short)|scoretrack)$/.test(key), until: (key) => (own.test(key) ? own.until : new Promise((go) => { boards.push([key, go]); })) }; };
const owned = async (page, t, v) => {
  v.gate.go();
  await page.waitForFunction((n) => document.querySelectorAll("#bdBody .bd-strips .lx-tb .lx-tr").length === n, LIST.length, { timeout: 20000 }).catch(() => null);
  const own = await page.evaluate(() => [...document.querySelectorAll("#bdBody .lx-tb .lx-tk")].map((n) => n.textContent).sort());
  t(own.join() === LIST.slice().sort().join(), "the reader's own names stand once their list is read", own);
};
const whose = async (page, t, v) => {
  for (let i = 0; i < 200 && v.gate.boards.length < 3; i++) await page.waitForTimeout(50);
  for (const [key, go] of v.gate.boards) { const landed = page.waitForEvent("requestfinished", { predicate: (r) => r.url().endsWith(key), timeout: 20000 }).catch(() => null); go(); await landed; }
  t(v.gate.boards.length === 3, "the page asks for both boards and the scores", v.gate.boards.map((q) => q[0]));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 90)))));
  const held = await page.evaluate(() => [document.getElementById("bdHeroT").textContent, document.getElementById("bdBody").dataset.state]);
  t(held[0] === "Every scored name" && held[1] === "wait", "the page waits for the reader's own list before it shows a ready one", held);
  await owned(page, t, v);
};
const whoseTab = async (page, t, v) => {
  const now = () => page.evaluate(() => [document.getElementById("bdHeroT").textContent, document.querySelectorAll("#bdBody .lx-tb .lx-tr").length, document.querySelectorAll("#bdBody .bd-strips").length]), was = await now();
  await page.locator("#bdT-watch").click();
  await page.waitForTimeout(700);
  t((await now()).join() === was.join(), "a turn to the reader's list keeps the picture it leaves until that list is known", [was, await now()]);
  await owned(page, t, v);
};
const drawnOnce = async (page, t, v) => {
  await page.waitForFunction(() => document.getElementById("bdStatus").textContent !== "", null, { timeout: 20000 });
  await page.evaluate(() => {
    const body = document.getElementById("bdBody"), seen = (window.__orders = []);
    const read = () => { const k = [...body.querySelectorAll(".bd-strips .lx-tb .lx-tk")].map((n) => n.textContent).join(); if (k && seen[seen.length - 1] !== k) seen.push(k); };
    new MutationObserver(read).observe(body, { childList: true, subtree: true, characterData: true });
    read();
  });
  await page.waitForTimeout(1600);
  v.gate.go();
  await settle(page);
  await page.waitForTimeout(500);
  const orders = await page.evaluate(() => window.__orders), moved = (await shifts(page)).filter((q) => q[0] >= 0.0005 && /lx-tr/.test(q[1]));
  t(orders.length === 1, "the names are drawn once, in the order they keep", orders);
  t(moved.length === 0, "no name moves when its path lands", moved);
};
const pathsNever = async (page, t) => {
  await page.waitForFunction((n) => document.querySelectorAll("#bdBody .bd-strips .lx-tb .lx-tk").length === n, LIST.length, { timeout: 15000 }).catch(() => null);
  const own = await page.evaluate(() => [...document.querySelectorAll("#bdBody .bd-strips .lx-tb .lx-tk")].map((n) => n.textContent).sort().join());
  t(own === LIST.slice().sort().join(), "the names still stand when their paths never come", own);
};
const FIRST = new Map(), either = (id, back) => async (page, t, v) => {
  const order = await v.gate.release(page);
  await settle(page);
  await page.waitForTimeout(1200);
  const now = await portrait(page, "#bd");
  t(order.length >= 6 && now.marks.length > 6, "the page asked for its reads and drew", [order, now.marks.length]);
  if (!back) { FIRST.set(id, now); return; }
  const gap = parted(FIRST.get(id), now);
  t(gap === null, "the page ends the same whichever read lands last", gap);
};
const inTurn = (id, path, back, o = {}) => ({ id: "order-" + id + (back ? "-back" : ""), path, o: () => ({ ...o, hold: turns(back), wait: false }), steps: [either(id, back)] });
const later = (path, o = {}) => ({ path, o: () => ({ ...o, hold: gate(/^(?!me\/)/), wait: false }), steps: [arrived] });
const SINCE = { over: { "me/state": mineState(LIST), "me/since": { v: 1, state: "some", serverNow: W.now, lastVisitMs: W.now - 9e7, latestMs: W.now, session: W.last, base: null, missed: 1, status: "", groups: [{ id: "board", label: "Boards", lines: [{ t: "SYA101", rest: "crossed to bullish, +44" }], count: 1 }] } } };
const FAILS = { on: true }, mine = { over: { "me/state": mineState(LIST) } }, STEPS = [
  { id: "long", path: "/flows/long/", steps: [frame, laws(), listed(1), drawn, keyed, dragged, found, sorted] },
  { id: "long-peek", path: "/flows/long/", steps: [glimpsed, exported, turned] },
  { id: "long-wide", path: "/flows/long/", o: { size: "wide" }, steps: [frame, listed(1), drawn, laws()] },
  { id: "short-tablet", path: "/flows/short/", o: { size: "tablet" }, steps: [frame, laws(), listed(-1), drawnOn(-1)] },
  { id: "long-phone", path: "/flows/long/", o: { size: "phone" }, steps: [frame, listed(1), laws(), touched] },
  { id: "mine", path: "/flows/watch/", o: mine, steps: [stripped(LIST), frame, laws(), crossed, switched] },
  { id: "mine-wide", path: "/flows/watch/", o: { ...mine, size: "wide" }, steps: [stripped(LIST), plain, laws()] },
  { id: "mine-since", path: "/flows/watch/", o: SINCE, steps: [visited] },
  { id: "mine-many", path: "/flows/watch/", o: { over: { "me/state": mineState(MANY) } }, steps: [many, laws()] },
  ...["desk", "phone"].map((size) => ({ id: "corner-" + size, path: "/flows/long/", o: { size, patch: { "/assets/js/flows-boards.js": [["nav a[href=\"/flows/field/\"]", "nav a[href=\"/flows/market/\"]"]] } }, steps: [cornered] })),
  { id: "mine-one", path: "/flows/watch/", o: { over: { "me/state": mineState(["SYA101"]) } }, steps: [single, laws()] },
  { id: "mine-one-phone", path: "/flows/watch/", o: { over: { "me/state": mineState(["SYA101"]) }, size: "phone" }, steps: [single, laws()] },
  { id: "mine-ready", path: "/flows/watch/", o: { fail: /^me\// }, steps: [alone] },
  ...["desk", "phone"].map((size) => ({ id: "mine-paths-late-" + size, path: "/flows/watch/", o: () => ({ ...mine, size, hold: gate(/^lk\?k=strips/), wait: false }), steps: [drawnOnce] })),
  { id: "mine-paths-never", path: "/flows/watch/", o: { ...mine, hold: /^lk\?k=strips:series/, wait: false }, steps: [pathsNever] },
  { id: "mine-first", path: "/flows/watch/", o: () => ({ ...mine, hold: boardsFirst(), wait: false, patch: { "/assets/js/flows-boards.js": [["HOLD_MS = 1200", "HOLD_MS = 12000"]] } }), steps: [whose] },
  { id: "mine-turn", path: "/flows/long/", o: () => ({ ...mine, hold: gate(/^me\//), patch: { "/assets/js/flows-boards.js": [["HOLD_MS = 1200", "HOLD_MS = 12000"]] } }), steps: [whoseTab] },
  { id: "arrival", ...later("/flows/long/") },
  { id: "arrival-wide", ...later("/flows/short/", { size: "wide" }) },
  { id: "arrival-phone", ...later("/flows/long/", { size: "phone" }) },
  { id: "arrival-mine-phone", ...later("/flows/watch/", { size: "phone", over: { "me/state": mineState(LIST) } }) },
  ...[false, true].flatMap((back) => [inTurn("long", "/flows/long/", back, { size: "wide" }), inTurn("short", "/flows/short/", back), inTurn("mine", "/flows/watch/", back, mine), inTurn("mine-phone", "/flows/watch/", back, { ...mine, size: "phone" })]),
  { id: "loading", path: "/flows/long/", o: { hold: /^(board|scoretrack)/, wait: false }, steps: [quiet("Every scored name", false)] },
  { id: "pending", path: "/flows/long/", o: { over: { "board:long": null, "board:short": null, "board:watch": null, scoretrack: null }, wait: false }, steps: [quiet("The boards publish after the next close.", false)] },
  { id: "failed", path: "/flows/long/", o: { fail: { test: (k) => FAILS.on && /^(board|scoretrack)/.test(k) }, wait: false }, steps: [quiet("The boards could not be read.", true), async (page, t) => { FAILS.on = false; await page.locator("#bdTools button").click(); await settle(page); FAILS.on = true; t((await rowsOf(page)).length === onSide(1).length, "asking again fills the page"); }] },
];

async function run(job, patch) {
  const { wait, ...o } = (typeof job.o === "function" ? job.o() : job.o) || {}, v = await openPage(browser, W, job.path, patch ? { ...o, patch } : o), bad = [];
  v.gate = o.hold;
  v.size = o.size || "desk";
  const t = (ok, why, got) => { checks++; if (!ok && !bad.some((x) => x.startsWith(why))) bad.push(why + (got === undefined ? "" : ": " + JSON.stringify(got).slice(0, 300))); };
  try { if (wait !== false) await settle(v.page); for (const step of job.steps) await step(v.page, t, v); } catch (e) { bad.push("THREW " + String(e.message).split("\n")[0]); }
  if (v.errors.length) bad.push("PAGE ERROR " + v.errors[0]);
  await v.done();
  return bad;
}

const B = "/assets/js/flows-boards.js", MN = "/assets/js/flows-boards-mine.js", PK = "/assets/js/flows-boards-peek.js";
const PLANTED = [
  ["the field drawn from the wrong end", B, "X = (v) => pad + (v + lim) / (2 * lim) * (W - 2 * pad), cell", "X = (v) => pad + (lim - v) / (2 * lim) * (W - 2 * pad), cell", "/flows/long/", [drawn], /bullish on the right/],
  ["the two halves named the wrong way round", B, "notes = [[14, \"\\u25b2 net \"", "notes = [[H - foot - 5, \"\\u25b2 net \"", "/flows/long/", [drawn], /half above the line says bought/],
  ["light falls for premium bought", B, "y = dir ? mid - dir * tall : mid; p.dir", "y = dir ? mid + dir * tall : mid; p.dir", "/flows/long/", [drawn], /light rises/],
  ["a drag leaves the table alone", B, "S.range = hi - lo < 2 ? null : [lo, hi]; paintAll();", "S.range = hi - lo < 2 ? null : [lo, hi];", "/flows/long/", [dragged], /drag over the field/],
  ["a closing price in the colour of a live one", B, "r.lit || !live ? toneOf(r.chg) : \"flat\"); T.attr(n, \"data-held\", r.lit || !live ? null : \"1\"); } }", "toneOf(r.chg)); T.attr(n, \"data-held\", null); } }", "/flows/long/", [async (page, t) => { const rows = await rowsOf(page); t(rows.every((r) => T.live.has(r.t) || !r.chg.tone || r.chg.tone === "flat"), "a price that is not live is dimmed"); }], /not live is dimmed/],
  ["a view with no address of its own", B, 'if (push) history.pushState({ board: view }, "", t.getAttribute("href"));', "", "/flows/long/", [turned], /own address/],
  ["a card read before anyone asks", B, "  silent();\n  for (const key of Object.keys(FEEDS)) take(key);", "  silent();\n  fetch(\"/api/flows/card?t=NVDA\");\n  for (const key of Object.keys(FEEDS)) take(key);", "/flows/long/", [glimpsed], /no card is read before/],
  ["each strip on its own scale", MN, "y = (v) => mid - clamp(v / top, -1, 1) * half;", "y = (v) => mid - clamp(v / Math.max(...own.z.map((q) => Math.abs(q || 0))), -1, 1) * half;", "/flows/watch/", [stripped(LIST)], /one scale all strips share/, mine],
  ["a crosshair an hour late", MN, "if (i >= 0) { hold({ t: tk.textContent, i }); return; }", "if (i >= 0) { hold({ t: tk.textContent, i: Math.max(0, i - 4) }); return; }", "/flows/watch/", [stripped(LIST), crossed], /nearest stored minute/, mine],
  ["a range that forgets where it began", B, "const start = line[anchor >= 0 ? anchor : at >= 0 ? at : to].r;", "const start = line[at >= 0 ? at : to].r;", "/flows/long/", [keyed], /range from the keyboard/],
  ["a long list that keeps its news to itself", B, 'mine && window.FlowsUI.boardMine ? { k: "wh"', 'false ? { k: "wh"', "/flows/watch/", [many], /too long for strips/, { over: { "me/state": mineState(MANY) } }],
  ["a visit nobody hears about", MN, 'if (v.board) say("side", cap(v.board), toneOf(r.s));', 'if (v.boards) say("side", cap(v.boards), toneOf(r.s));', "/flows/watch/", [visited], /since the last visit/, SINCE],
  ["a tap that leaves the page", B, "if (PHONE.matches) { peek(r.t); return true; } return false; },", "return false; },", "/flows/long/", [touched], /tap brings the preview/, { size: "phone" }],
  ["strips in the order they were saved", MN, 'sorts: true, sort: "z"', "sorts: true", "/flows/watch/", [stripped(LIST)], /largest move/, mine],
  ["the thin level drawn like the rest", PK, "&& !(q.kind === \"max_pain\" && q.thin)", "", "/flows/long/", [glimpsed], /thin one is left out/],
  ["the field deaf to the premium that lands late", B, "D.uni && D.uni.generatedAt, ", "", "/flows/long/", [either("long", true)], /whichever read lands last/, () => ({ size: "wide", hold: turns(false), wait: false })],
  ["a ready list shown before the reader's own", B, 'S.view !== "watch" || S.told || !document.getElementById("fxMember")', "true", "/flows/watch/", [whose], /own list before it shows/, () => ({ ...mine, hold: boardsFirst(), wait: false })],
  ["a turn that draws a ready list first", B, 'S.view !== "watch" || S.told || !document.getElementById("fxMember")', "true", "/flows/long/", [whoseTab], /keeps the picture it leaves/, () => ({ ...mine, hold: gate(/^me\//) })],
  ["a waiting list taller than the names it will hold", "/assets/css/flows-lux-board.css", "var(--names, 9) * 146px + 28px", "var(--names, 9) * 146px + 260px", "/flows/watch/", [arrived], /keeps its places/, () => ({ ...mine, size: "phone", hold: gate(/^(?!me\/)/), wait: false })],
  ["a focus ring cut by the list's edge", "/assets/css/flows-lux-board.css", ".bd-body .lx-ts:focus-visible { outline-offset: 0; }", ".bd-body .lx-ts:focus-visible { outline-offset: 2px; }", "/flows/long/", [laws()], /ring is drawn whole/],
  ["names drawn before the paths they are sorted by", B, "const keyless = few() && !unsorted", "const keyless = false && !unsorted", "/flows/watch/", [drawnOnce], /drawn once/, () => ({ ...mine, hold: gate(/^lk\?k=strips/), wait: false })],
  ["names held forever for paths that never come", B, "if (keyless && !sorting) sorting = setTimeout(", "if (keyless && !sorting) sorting = 1 || setTimeout(", "/flows/watch/", [pathsNever], /still stand/, { ...mine, hold: /^lk\?k=strips:series/, wait: false }],
  ["a failed page with no way back", B, 'h("button", { type: "button", class: "lx-btn", onclick: () => { for (const k of Object.keys(FEEDS)) { D[k] = undefined; take(k); } silent(); } }, "Try again")', "", "/flows/long/", [quiet("The boards could not be read.", true)], /asked for again/, { fail: /^(board|scoretrack)/, wait: false }],
];

try {
  for (const job of STEPS) {
    if (ONLY && !ONLY.test(job.id)) continue;
    const at = Date.now(), bad = await run(job);
    console.log(`${bad.length ? "FAIL" : "ok"} ${job.id} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
    if (ONLY) bad.forEach((x) => console.log("  " + x));
    else assert.deepEqual(bad, [], job.id);
  }
  let caught = 0;
  for (const [name, file, from, to, path, steps, want, o] of PLANTED) {
    if (ONLY && !ONLY.test("planted " + name)) continue;
    const bad = await run({ path, steps, o }, { [file]: [[from, to]] });
    if (ONLY) console.log((bad.some((x) => want.test(x)) ? "caught " : "MISSED ") + name + "\n  " + bad.join("\n  "));
    else assert.ok(bad.some((x) => want.test(x)), "PLANTED WRONG BUILD NOT CAUGHT: " + name + " \u2014 " + JSON.stringify(bad));
    caught++;
  }
  console.log(`flows-boards-render: ${checks} checks, ${caught} planted wrong builds caught.`);
} finally { await browser.close(); }
