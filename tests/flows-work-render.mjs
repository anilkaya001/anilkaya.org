import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { READY, WORK, readLayout, writeLayout } from "../shared/flows-work.js";
import * as W from "./lib/work-serve.mjs";

const PART = (() => { const m = /^--part=([123])\/3$/.exec(process.argv.find((a) => a.startsWith("--part")) || ""); return m ? Number(m[1]) : 0; })();
const ONLY = process.env.WORK_ONLY ? new RegExp(process.env.WORK_ONLY) : null, AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const { A, B } = W, SIZES = [[1440, 900], [2560, 1440], [1920, 1080], [1024, 768]], note = [];
let checks = 0;

const bench = (first) => {
  const fails = [], lose = (m) => { fails.push(m); if (first) throw new Error("caught"); };
  return { fails, ok: (c, m) => { checks++; if (!c) lose(m); }, eq: (a, b, m) => { checks++; let same = true; try { assert.deepEqual(a, b); } catch { same = false; } if (!same) lose(m + " (got " + JSON.stringify(a) + ", wanted " + JSON.stringify(b) + ")"); } };
};
const until = (page, f, arg) => page.waitForFunction(f, arg, { timeout: 8000 }).then(() => true, () => false);
const calm = (page) => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const mine = (codes) => codes.replace(/NVDA/g, A);
const still = (page) => page.evaluate(() => Promise.all(document.getElementById("wkStage").getAnimations({ subtree: true }).map((a) => a.finished.catch(() => null))).then(() => null));
const now = async (page) => { await W.settled(page); await calm(page); await still(page); return (await W.boxes(page)).panes; };
const line = async (page, text) => { await page.locator("#wkQ").click(); await page.keyboard.type(text); await page.keyboard.press("Enter"); };
const codes = (list) => list.map((p) => p.code);
const START = "#w=TIDE*2.4+A:" + A + ".PRICE*1.6+A:" + A + ".GEX+A:" + A + ".ODDS+BULL+B:" + B + ".PRICE";

function covered({ w, h, panes }) {
  let holes = 0, twice = 0;
  for (let y = 3; y < h; y += 7) for (let x = 3; x < w; x += 7) {
    if (!panes.some((p) => x >= p.x - 1.5 && x <= p.x + p.w + 1.5 && y >= p.y - 1.5 && y <= p.y + p.h + 1.5)) holes++;
    if (panes.filter((p) => x > p.x + 0.5 && x < p.x + p.w - 0.5 && y > p.y + 0.5 && y < p.y + p.h - 0.5).length > 1) twice++;
  }
  return { holes, twice, out: panes.filter((p) => p.x < -0.5 || p.y < -0.5 || p.x + p.w > w + 0.5 || p.y + p.h > h + 0.5).length };
}

async function shape(browser, S, t) {
  for (const [width, height] of SIZES) {
    const { page, errors, close } = await W.open(browser, S, { width, height });
    for (const l of READY) {
      await page.locator("#wkReady button", { hasText: l.title }).click();
      const list = await now(page), box = await W.boxes(page), got = covered(box), at = l.title + " at " + width + " by " + height;
      t.eq(got, { holes: 0, twice: 0, out: 0 }, at + ": the panes fill the stage, none over another, none outside");
      t.eq(box.scroll, [0, 0], at + ": the page does not scroll");
      const size = list.map((p) => p.w * p.h);
      t.ok(size[0] >= Math.max(...size) * 0.92, at + ": the pane that answers stands first and is the largest (" + codes(list).map((c, i) => c + " " + Math.round(size[i] / 1000)).join(", ") + ")");
      t.ok(await page.evaluate(() => document.querySelector("#wkReady [aria-pressed=true]") !== null), at + ": its button is pressed");
      const cut = await page.evaluate(() => [...document.querySelectorAll(".wk-p:not([hidden])")].flatMap((p) => { const b = p.getBoundingClientRect(); return [...p.querySelectorAll(".wk-code, .wk-at, .wk-f dd b, .wk-f dt, .wk-b li b, .wk-b text")].filter((n) => { const r = n.getBoundingClientRect(), c = getComputedStyle(n); return r.width > 0 && c.visibility !== "hidden" && n.checkVisibility() && (r.right > b.right + 1 || r.left < b.left - 1 || r.bottom > b.bottom + 1); }).map((n) => p.querySelector(".wk-code").textContent + ": " + n.textContent.slice(0, 30)); }));
      t.eq(cut, [], at + ": no code, time, figure or row is cut by its pane");
    }
    t.eq(errors, [], "no error at " + width + " by " + height);
    await close();
  }
}

const tangled = (page) => page.evaluate(() => [...document.querySelectorAll(".wk-p:not([hidden])")].flatMap((p) => {
  const code = p.querySelector(".wk-code").textContent, body = p.querySelector(".wk-b").getBoundingClientRect(), stage = document.getElementById("wkStage").getBoundingClientRect(), out = [];
  const box = (n) => { const r = n.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.top < stage.bottom && getComputedStyle(n).visibility !== "hidden" && n.checkVisibility() ? r : null; }, said = (n) => (n.textContent || n.className.baseVal || n.className).trim().slice(0, 24);
  const boxes = (q) => [...p.querySelectorAll(q)].filter((n) => !n.querySelector("li")).map((n) => [n, box(n)]).filter(([, r]) => r), rows = boxes(".wk-b li, .wk-b .qv-cap, .wk-b .qv-th, .wk-b tr"), marks = boxes(".wk-b .qv-c text");
  const over = (x, y) => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3;
  rows.forEach(([a, x], i) => { for (const [b, y] of rows.slice(i + 1)) if (!a.contains(b) && !b.contains(a) && over(x, y)) out.push(code + ": \"" + said(a) + "\" lies over \"" + said(b) + "\""); });
  for (const [a, x] of marks) for (const [b, y] of rows) if (over(x, y)) out.push(code + ": the chart's \"" + said(a) + "\" lies over \"" + said(b) + "\"");
  for (const [n, r] of boxes(".wk-b li, .wk-b .is-cmp tr")) if (r.top < body.bottom - 1 && r.bottom > body.bottom + 1) out.push(code + ": \"" + said(n) + "\" is cut at the foot");
  for (const [n, r] of boxes(".wk-b li > *, .wk-b .qv-th > *")) if (r.right > body.right + 1) out.push(code + ": \"" + said(n) + "\" runs past its side");
  for (const [n] of boxes(".wk-b .qv-nm b")) if (n.scrollWidth > n.clientWidth + 1) out.push(code + ": the name " + said(n) + " is cut");
  const figs = [...p.querySelectorAll(".wk-f > div")];
  if (figs.length && p.getBoundingClientRect().top < stage.bottom - 140 && !figs.some(box)) out.push(code + ": none of its " + figs.length + " figures is shown");
  const title = p.querySelector(".wk-t");
  const text = document.createRange(); text.selectNodeContents(title);
  if (text.getBoundingClientRect().width > title.getBoundingClientRect().width + 0.5) out.push(code + ": its title is cut");
  return out.slice(0, 3);
}));
const MADE = [["two names", "#w=VS." + A + "." + B + "*2.6+PAIR." + A + "." + B + "+A:" + A + ".PRICE*1.4+B:" + B + ".PRICE*1.4+A:" + A + ".VOL+B:" + B + ".VOL+A:" + A + ".FLOW+B:" + B + ".FLOW"], ["a sector", "#w=SECT.TECHNOLOGY*2+RANK.IVP.TECHNOLOGY+RANK.TILT.TECHNOLOGY+FLAG.TECHNOLOGY*1.4+RANK.CHG.TECHNOLOGY+EARN.TECHNOLOGY"], ["what is bought", "#w=FLAG*3+LEDG*1.2+TIDE*1.4+RANK.TILT+RANK.TILT.LOW+SECT"], ["a small comparison", "#w=A:" + A + ".PRICE*2.6+A:" + A + ".ODDS*1.4+A:" + A + ".GEX*1.4+VS." + A + "." + B + "+A:" + A + ".MOVE+CROSS"]];

async function filled(browser, S, t) {
  for (const [width, height] of [[1440, 900], [2560, 1440], [1024, 768]]) {
    const { page, errors, close } = await W.open(browser, S, { width, height }), at = (n) => n + " at " + width + " by " + height;
    for (const l of READY) { await page.locator("#wkReady button", { hasText: l.title }).click(); await now(page); t.eq(await tangled(page), [], at(l.title) + ": every pane holds its figures, no row lies over another, no title is cut"); }
    for (const [name, to] of MADE) { await page.evaluate((x) => { location.hash = x; }, to); await now(page); t.eq(await tangled(page), [], at(name) + ": every pane holds its figures, no row lies over another, no title is cut"); }
    await page.evaluate(() => { location.hash = "#w=ECON.FED*2.6+TIDE*1.4+SECT+BULL"; });
    const list = await now(page), area = list.map((p) => p.w * p.h), total = area.reduce((a, x) => a + x, 0);
    t.ok(await page.evaluate(() => Boolean(document.querySelector(".wk-p .wk-none"))), at("a silent pane") + " says why");
    t.ok(area[0] / total < 0.16, at("a silent pane") + " takes little room: " + Math.round((area[0] / total) * 100) + "%");
    t.eq(covered(await W.boxes(page)), { holes: 0, twice: 0, out: 0 }, at("a silent pane") + ": the others fill the stage");
    await page.evaluate((x) => { location.hash = x; }, "#w=TIDE*1.4+" + A + ".EARN*2.6+SECT+BULL");
    const told = await now(page), rooms = told.map((p) => p.w * p.h), report = told.findIndex((p) => p.code === A + " EARN");
    t.ok(report > 0 && rooms[report] / rooms.reduce((a, x) => a + x, 0) < 0.16, at("a report with no past one") + " takes little room: " + Math.round((rooms[report] / rooms.reduce((a, x) => a + x, 0)) * 100) + "%");
    t.eq(errors, [], "no error at " + width);
    await close();
  }
  const { page, close } = await W.open(browser, S, { hash: "#w=TIDE+SECT+BULL+ECON+LEDG+RATES+CROSS+MOVES+FLAG" });
  await now(page);
  const more = page.locator(".wk-more:not([hidden])").first();
  t.ok((await more.count()) === 1 && /^\d+ more$/.test(await more.textContent()), "rows with no room are counted in the pane's header");
  await more.click();
  t.eq([(await now(page)).length, await page.evaluate(() => document.querySelectorAll(".wk-p:not([hidden]) .wk-more:not([hidden])").length)], [1, 0], "a press shows the pane alone, with every row");
  await close();
}

async function keys(browser, S, t) {
  const { page, errors, close } = await W.open(browser, S, { hash: START });
  const press = async (k) => { await page.keyboard.press(k); return now(page); };
  let p = await press("3");
  t.ok(p[2].at, "3 goes to the third pane");
  p = await press("Enter");
  t.ok(p.length === 1 && p[0].w > 1300, "Enter leaves it alone on the stage");
  p = await press("Escape");
  t.ok(p.length === 6 && p[2].at, "Escape brings every pane back and keeps the place");
  const was = p[2].w * p[2].h;
  p = await press("+"); p = await press("+");
  t.ok(p[2].w * p[2].h > was * 1.15, "+ gives it more room");
  p = await press("-"); p = await press("-"); p = await press("-");
  t.ok(p[2].w * p[2].h < was, "- takes it back");
  t.eq(covered(await W.boxes(page)), { holes: 0, twice: 0, out: 0 }, "and the stage stays full");
  await press("1");
  const before = codes(await now(page));
  p = await press("Alt+ArrowRight");
  t.ok(codes(p)[0] !== before[0] && p.find((x) => x.code === before[0]).at, "Alt and an arrow move the pane, which keeps the focus: " + codes(p).join(" "));
  t.eq(codes(p), await page.evaluate(() => [...document.querySelectorAll("#wkStage > li")].map((e) => e.querySelector(".wk-code").textContent)), "the list is in reading order for a screen reader");
  const to = await press("ArrowDown");
  t.eq(to.filter((x) => x.at).length, 1, "an arrow goes to the pane beside, one at a time");
  await press("4");
  p = await press("Delete");
  t.eq(p.length, 5, "Delete closes the pane");
  t.eq(covered(await W.boxes(page)), { holes: 0, twice: 0, out: 0 }, "and the others take its room");
  await page.keyboard.press("t");
  t.eq(await page.evaluate(() => [document.activeElement.id, document.activeElement.value]), ["wkQ", "t"], "a letter starts the line");
  await page.keyboard.type("3 4 +");
  t.eq([(await now(page)).length, await page.inputValue("#wkQ")], [5, "t3 4 +"], "keys pressed in the line are words, not commands");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  await page.evaluate(() => document.querySelector(".wk-p").focus());
  await page.keyboard.press("Alt+t");
  t.ok(await until(page, () => document.querySelector(".wk-p .wk-b table")), "Alt T shows the pane as a table");
  t.eq(errors, [], "no error");
  await close();
}

async function drag(browser, S, t) {
  const { page, errors, close } = await W.open(browser, S, { hash: START, motion: "no-preference" });
  const from = await now(page), a = from[4], b = from[0];
  const moves = () => page.evaluate(() => { const seen = []; window.__mo = new MutationObserver((all) => { for (const m of all) seen.push((m.target.className || m.target.tagName) + "." + (m.attributeName || m.type)); }); window.__mo.observe(document.getElementById("wkMain"), { subtree: true, attributes: true, childList: true }); window.__seen = seen; });
  await page.mouse.move(a.x + 60, a.y + 128); const s = await page.evaluate(() => { const r = document.getElementById("wkStage").getBoundingClientRect(); return [r.x, r.y]; });
  await page.mouse.move(s[0] + a.x + 150, s[1] + a.y + 18); await page.mouse.down(); await page.mouse.move(s[0] + a.x + 170, s[1] + a.y + 24);
  await until(page, () => !document.querySelector("#wkMain .is-new"));
  await calm(page);
  await moves();
  for (let i = 1; i <= 20; i++) await page.mouse.move(s[0] + a.x + 170 + ((b.x + 200 - a.x - 170) * i) / 20, s[1] + a.y + 24 + ((b.y + 150 - a.y - 24) * i) / 20);
  await calm(page);
  const wrote = await page.evaluate(() => { window.__mo.disconnect(); return [...new Set(window.__seen)]; });
  t.ok(wrote.length > 0 && wrote.every((x) => /^(?:wk-p|wk-drop)\.(?:style|hidden)$/.test(x)), "a drag writes the held pane and the mark, and nothing else: " + wrote.join(" "));
  t.ok(await page.evaluate(() => document.querySelectorAll("[data-held]").length === 1 && !document.querySelector(".wk-drop").hidden), "the pane lifts and its place is marked");
  await page.mouse.up();
  let p = await now(page);
  t.eq(codes(p)[0], a.code, "dropped on the first pane it stands first");
  t.ok(await until(page, () => !document.querySelector("[data-held]") && document.querySelector(".wk-drop").hidden), "and is let go");
  t.eq(covered(await W.boxes(page)), { holes: 0, twice: 0, out: 0 }, "the stage is full again");
  const c = p[3], order = codes(p);
  await page.mouse.move(s[0] + c.x + 150, s[1] + c.y + 18); await page.mouse.down(); await page.mouse.move(s[0] + p[0].x + 200, s[1] + p[0].y + 120, { steps: 6 });
  await page.keyboard.press("Escape"); await page.mouse.up();
  t.eq(codes(await now(page)), order, "Escape puts a held pane back");
  await page.waitForTimeout(700);
  const frames = await page.evaluate(() => new Promise((ok) => { let n = 0; const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { n++; return raf(f); }; setTimeout(() => { window.requestAnimationFrame = raf; ok(n); }, 1200); }));
  t.eq(frames, 0, "at rest no frame is asked for");
  t.eq(errors, [], "no error");
  await close();
}

async function links(browser, S, t) {
  const { page, errors, close } = await W.open(browser, S, { hash: START });
  const row = page.locator(".wk-p[data-kind=screen] a.qv-nm").nth(1), name = await row.evaluate((e) => new URL(e.href).searchParams.get("t"));
  await row.click();
  let p = await now(page);
  t.eq(codes(p), ["TIDE", name + " PRICE", name + " GEX", name + " ODDS", "BULL", B + " PRICE"], "a name pressed in a list turns every pane marked A to it, and B stays");
  t.ok(page.url().includes("/flows/work/"), "the page is not left");
  t.eq(S.posts.at(-1).body.panes, [name + ".PRICE", name + ".GEX", name + ".ODDS"], "only the panes that changed are read");
  await line(page, A);
  p = await now(page);
  t.eq(codes(p).slice(1, 4), [A + " PRICE", A + " GEX", A + " ODDS"], "a name typed alone turns the letter");
  t.eq(await page.evaluate(() => [...document.querySelectorAll("#wkNames button")].map((b) => b.querySelector("i").textContent + b.querySelector(":scope > b").textContent)), ["A" + A, "B" + B], "each letter shows the name it follows");
  await page.evaluate(() => document.getElementById("wkQ").blur());
  const box = await page.locator(".wk-p[data-kind=gamma] .qv-c").first().boundingBox();
  await page.mouse.move(box.x + box.width * 0.42, box.y + box.height * 0.6); await calm(page); await page.mouse.down(); await page.mouse.up();
  p = await now(page);
  t.ok(new RegExp("^" + A + " ODDS \\d+(?:\\.\\d+)?$").test(codes(p)[3]), "a pressed strike travels to the odds: " + codes(p)[3]);
  t.eq(codes(p)[5], B + " PRICE", "and not to the other letter");
  const letter = () => page.evaluate(() => { const e = document.querySelectorAll(".wk-p")[5].querySelector(".wk-ch"); return [e.textContent, e.dataset.on, e.getAttribute("aria-label")]; });
  await page.locator(".wk-p").nth(5).locator(".wk-ch").click(); await now(page);
  t.ok((await letter())[0] === "C" && /Letter C/.test((await letter())[2]), "the letter turns when it is pressed and says itself in words");
  await line(page, "B: " + A);
  t.ok(await until(page, () => /follows|Letter|not/.test(document.getElementById("wkHeard").textContent) || document.getElementById("wkQ").value !== ""), "a letter with no pane is not renamed in silence");
  t.eq(errors, [], "no error");
  await close();
}

async function said(browser, S, t) {
  const { page, errors, close } = await W.open(browser, S, { hash: "#w=TIDE*2+SECT" });
  await line(page, A + " GEX");
  let p = await now(page);
  t.eq([codes(p), p[2].at], [["TIDE", "SECT", A + " GEX"], true], "a code adds its pane and goes to it");
  await line(page, "gex");
  t.ok(await until(page, () => /already here/.test(document.getElementById("wkHeard").textContent)) && (await now(page)).length === 3, "the same pane is not added twice, and that is said");
  const posts = S.posts.length;
  await line(page, A + " into earnings");
  await until(page, () => document.querySelectorAll("#wkHeard .qb-ch").length > 1);
  p = await now(page);
  t.ok(codes(p)[0] === A + " EARN" && p.length >= 5, "a sentence lays out the screen, the report first: " + codes(p).join(", "));
  t.eq(S.posts.slice(posts).map((x) => x.path), ["/api/flows/layout"], "in one request, its pictures with it");
  t.ok(await page.evaluate((a) => [...document.querySelectorAll("#wkHeard .qb-ch")].some((n) => n.textContent.includes(a)), A), "and shows what it understood");
  await page.evaluate((b) => window.FlowsUI.work.rename("A", b), B);
  t.ok(await until(page, () => !document.querySelector("#wkHeard .qb-ch")), "words that no longer say what the screen shows are taken away");
  await page.evaluate((a) => window.FlowsUI.work.rename("A", a), A); await now(page);
  const held = await W.text(page);
  await line(page, "tell me a joke");
  t.ok(await until(page, () => /No pane answers/.test(document.getElementById("wkHeard").textContent)), "a sentence no pane answers says so");
  t.eq([await W.text(page), await page.inputValue("#wkQ")], [held, "tell me a joke"], "the screen and the words stay");
  await page.fill("#wkQ", "");
  await line(page, "what does gamma flip mean");
  t.ok(await until(page, () => document.getElementById("fxPal").open && /gamma flip/.test(document.getElementById("fxPalQ").value)), "a question about a word opens the question box with it");
  await page.evaluate(() => document.getElementById("fxPal").close());
  await page.fill("#wkQ", "");
  for (const c of ["FLAG", "MOVES", "BULL", "BEAR", "ECON", "RATES", "CROSS"]) await line(page, c);
  t.ok(await until(page, () => /Nine panes are the most/.test(document.getElementById("wkHeard").textContent)), "a tenth pane is refused in words");
  t.ok((await now(page)).length === WORK.panes, "nine stand");
  t.eq(covered(await W.boxes(page)), { holes: 0, twice: 0, out: 0 }, "and still fill the stage");
  await page.evaluate(() => document.querySelector(".wk-p").focus());
  await page.keyboard.press("?");
  t.ok(await until(page, (a) => document.getElementById("fxPal").open && document.getElementById("fxPalQ").value.includes(a), A), "? asks about the pane, with its name");
  t.eq(errors, [], "no error");
  await close();
}

async function kept(browser, S, t) {
  const { ctx, page, errors, close } = await W.open(browser, S, { hash: START });
  const addr = () => page.evaluate(() => location.hash);
  t.eq(await addr(), START, "an address opens as it is written and stays as it is");
  await page.locator("#wkReady button", { hasText: "Volatility" }).click(); await now(page);
  t.ok((await addr()).startsWith("#w=RANK.RICH") && (await addr()).length <= 515, "the layout is in the address, as codes");
  await page.goBack(); await now(page);
  t.eq(await addr(), START, "Back returns the layout before");
  await page.reload({ waitUntil: "domcontentloaded" });
  t.eq([codes(await now(page)).length, await addr()], [6, START], "a reload keeps the screen");
  await page.locator("#wkKeep").click();
  t.ok(await until(page, () => document.activeElement && document.activeElement.matches("#wkSheet input")), "Saved opens on its name");
  await page.keyboard.type("Morning screen"); await page.keyboard.press("Enter");
  t.ok(await until(page, () => document.querySelectorAll(".wk-dlg-o").length === 1), "a layout is kept by name");
  const jar = (await ctx.cookies()).filter((c) => c.name === "fx_work");
  t.eq([jar.length, jar[0] && jar[0].path], [1, "/flows/work/"], "in a cookie of this page alone");
  t.eq(await page.evaluate(() => [localStorage, sessionStorage].flatMap((x) => Object.entries(x)).filter(([k, v]) => /wk|work|Morning/.test(k + v))), [], "and nowhere else");
  await page.keyboard.press("Escape");
  await page.locator("#wkReady button", { hasText: "Open" }).click(); await now(page);
  await page.locator("#wkKeep").click(); await page.locator(".wk-dlg-o").first().click();
  await now(page);
  t.eq(await addr(), START, "and opens again as it was kept");
  await page.locator("#wkKeep").click(); await page.locator("#wkSheet [aria-label^=Forget]").click();
  t.ok(await until(page, () => !document.querySelector(".wk-dlg-o") && !/fx_work=/.test(document.cookie)), "it can be forgotten");
  await page.keyboard.press("Escape");
  await page.evaluate((x) => { location.hash = x; }, "#w=TIDE+<img src=x onerror=alert(1)>+NOPE+A:" + A + ".PRICE*3.5+%00+" + "Z".repeat(600));
  let p = await now(page);
  t.eq(codes(p), ["TIDE", A + " PRICE"], "a hostile address opens only what is a pane");
  t.eq(await page.evaluate(() => document.querySelectorAll("#wkMain img[src=x], #wkMain script").length), 0, "and is never markup");
  await page.evaluate((a) => { location.hash = "#t=" + a; }, B);
  p = await now(page);
  t.ok(codes(p).every((c) => c.startsWith(B + " ")) && p.length === 7, "a name in the address opens the one-name screen");
  t.eq(errors, [], "no error");
  await close();
}

async function fresh(browser, S, t) {
  S.posts.length = 0; S.reads.length = 0;
  const { page, errors, close } = await W.open(browser, S, { hash: START });
  t.eq(S.posts.map((x) => x.body.panes.length), [6], "six panes are one request");
  await until(page, () => true); await page.waitForTimeout(300);
  const beats = () => S.reads.filter((x) => x.startsWith("/api/flows/now")).length, held = beats();
  t.ok(held === 1, "one heartbeat after it");
  const stood = (await W.boxes(page)).panes.map((p) => [p.code, p.x, p.y, p.w, p.h]);
  S.moved.set("market", 60000);
  const flip = (hidden) => page.evaluate((v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")); }, hidden);
  await flip(true);
  S.reads.length = 0; S.posts.length = 0;
  await page.waitForTimeout(1200);
  t.eq([S.reads.length, S.posts.length], [0, 0], "a hidden tab reads nothing");
  await flip(false);
  t.ok(await until(page, () => window.FlowsUI.work.stats().reads === 2), "shown again it asks once what has moved");
  await now(page);
  t.eq(S.posts.map((x) => x.body.panes), [["TIDE"]], "and reads only the pane whose row moved");
  t.eq((await W.boxes(page)).panes.map((p) => [p.code, p.x, p.y, p.w, p.h]), stood, "which stands where it stood, like the others");
  t.eq(await page.evaluate(() => window.FlowsUI.work.stats().panes.filter((x) => x.stale).length), 0, "nothing is left waiting");
  S.moved.clear();
  t.eq(errors, [], "no error");
  await close();
}

async function failed(browser, S, t) {
  S.down = true;
  const { page, close } = await W.open(browser, S, { hash: "#w=TIDE+SECT" });
  t.ok(await until(page, () => [...document.querySelectorAll(".wk-p")].every((e) => /could not be read/.test(e.textContent) && e.querySelector("[data-do=again]"))), "a store that is down is said in each pane, with a way to try again");
  S.down = false;
  await page.locator("[data-do=again]").first().click();
  t.ok(await until(page, () => document.querySelector(".wk-p").dataset.kind === "tide"), "and the pane comes back");
  await line(page, "SYZ999 PRICE");
  t.ok(await until(page, () => /SYZ999/.test(document.getElementById("wkMain").textContent)), "a name that is not read is named");
  await line(page, "ECON FED");
  t.ok(await until(page, () => [...document.querySelectorAll(".wk-none")].some((n) => /Fed/.test(n.textContent)) || document.querySelector("[data-kind=events]")), "an empty pane says why");
  t.ok(!/undefined|NaN|\[object|\bnull\b/.test(await page.evaluate(() => document.getElementById("wkMain").textContent)), "no figure is a word of the machine");
  await close();
  const far = await W.open(browser, S, { hash: "#w=A:" + A + ".ODDS.215.ABOVE.2027-09*2.4+TIDE+A:" + A + ".PRICE" }), first = async () => { const p = (await now(far.page))[0]; return p.w * p.h; }, small = await first();
  const none = await far.page.evaluate(() => document.querySelector(".wk-p .wk-b").textContent), offer = far.page.locator(".wk-p:first-child [data-do=offer]");
  t.ok(/^The stored curves of SYA101 end on [A-Z][a-z]{2} \d{1,2}\.Show [A-Z][a-z]{2} \d{1,2}$/.test(none), "a date with no curve is said, with the last one that has it: " + none);
  for (const [w, h] of [[1024, 768], [1440, 900]]) {
    await far.page.setViewportSize({ width: w, height: h }); await now(far.page);
    t.ok(await far.page.evaluate(() => { const b = document.querySelector(".wk-p .wk-b").getBoundingClientRect(), o = document.querySelector("[data-do=offer]").getBoundingClientRect(); return o.height >= 28 && o.top >= b.top - 0.5 && o.bottom <= b.bottom + 0.5 && o.right <= b.right + 0.5; }), w + ": the button stands whole in its pane");
  }
  await offer.click();
  t.ok(await until(far.page, () => document.querySelector(".wk-p").dataset.kind === "odds"), "one press draws that one");
  const large = await first();
  t.ok(large > small * 1.8, "and the pane that now answers takes the room: " + Math.round((large / small) * 100) / 100 + " times");
  t.ok(/ODDS\.215\.ABOVE\.2027-\d\d-\d\d/.test(await far.page.evaluate(() => location.hash)) && (await offer.count()) === 0, "the address says the date that is drawn");
  t.eq([covered(await W.boxes(far.page)), far.errors], [{ holes: 0, twice: 0, out: 0 }, []], "the stage is full and nothing failed");
  await far.close();
  const typed = await W.open(browser, S, { hash: "#w=TIDE+SECT" });
  await line(typed.page, "chance " + A + " closes above 240 by June 2028");
  t.ok(await until(typed.page, () => document.querySelector(".wk-p:first-child [data-do=offer]")), "a sentence whose date has no curve offers the last one that has");
  await now(typed.page);
  t.ok(await typed.page.evaluate(() => document.querySelector(".wk-p").getBoundingClientRect().height >= 120), "in a pane laid out with the button's room");
  await typed.close();
}

async function phone(browser, S, t) {
  for (const [width, height] of [[390, 844], [320, 640]]) {
    const { ctx, page, errors, close } = await W.open(browser, S, { width, height, hash: START });
    await now(page);
    const deck = () => page.evaluate(() => { const s = document.getElementById("wkStage"), r = s.getBoundingClientRect(), p = [...document.querySelectorAll(".wk-p")].slice(0, 2).map((e) => e.getBoundingClientRect()), q = document.getElementById("wkQ").getBoundingClientRect(), tab = document.querySelector(".fx-tab, .ui-tab, nav[class*=tab]"); return { stage: r.height, first: [p[0].top - r.top, p[0].height], next: r.bottom - p[1].top, line: [q.top, q.bottom], wide: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight - innerHeight, inside: innerHeight }; });
    const d = await deck();
    t.ok(Math.abs(d.first[0]) < 1 && Math.abs(d.first[1] - (d.stage - 46)) < 1.5, width + ": one pane fills the deck");
    t.ok(d.next > 40 && d.next < 52, width + ": the next one looks in from below (" + d.next + " px)");
    t.ok(d.line[1] < d.inside && d.line[1] > d.inside * 0.75, width + ": the line is at the thumb");
    t.eq([d.wide, d.tall], [0, 0], width + ": nothing runs off the screen");
    t.ok(await page.evaluate(() => { const b = document.querySelector("#wkReady button"), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return [-21, 21].every((k) => (document.elementFromPoint(x, y + k) || b.ownerDocument.body).closest("button") === b); }), width + ": the button of a layout is forty-four pixels under a thumb");
    const over = await page.evaluate(() => { const w = innerWidth; return [...document.querySelectorAll(".wk-p:first-child :is(b, text, dt, span)")].filter((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && n.checkVisibility() && (r.right > w || r.left < 0); }).length; });
    t.eq(over, 0, width + ": no figure is cut at its side");
    const cdp = await ctx.newCDPSession(page), at = (x, y) => [{ x, y }];
    await page.evaluate(() => { document.getElementById("wkStage").scrollTop = document.querySelectorAll(".wk-p")[1].offsetTop; }); await calm(page);
    const head = await page.locator(".wk-p").nth(1).locator(".wk-t").boundingBox(), y = head.y + 6, x0 = Math.min(head.x + 40, width - 90) + 40;
    const stroke = async (dx, dy) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(x0, y) }); for (let i = 1; i <= 6; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x0 + (dx * i) / 6, y + (dy * i) / 6) }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
    await stroke(-90, 2);
    const p = await now(page), t1 = p[1].code.split(" ")[0];
    t.ok(t1 !== A && codes(p).slice(1, 4).every((c) => c.startsWith(t1 + " ")) && codes(p)[5] === B + " PRICE", width + ": a swipe on the header turns the letter's name: " + codes(p).join(", "));
    await stroke(90, 2);
    t.eq(codes(await now(page))[1], A + " PRICE", width + ": and back");
    await page.evaluate((a) => { document.getElementById("wkStage").scrollTop = document.querySelectorAll(".wk-p")[2].offsetTop; location.hash = "#w=EARN+EVTS+A:" + a + ".GEX+FDA+TIDE"; }, A); await now(page); await calm(page);
    t.eq(await page.evaluate(() => [document.getElementById("wkStage").scrollTop, document.querySelector(".wk-p .wk-code").textContent]), [0, "EARN"], width + ": a new deck opens on its first pane");
    for (let i = 0; i < 5; i++) { await page.evaluate((k) => { document.getElementById("wkStage").scrollTop = document.querySelectorAll(".wk-p")[k].offsetTop; }, i); await calm(page); t.eq(await tangled(page), [], width + ": pane " + (i + 1) + " of the week is whole"); }
    await page.evaluate(() => { location.hash = "#w=SECT+TIDE"; }); await now(page);
    const left = page.locator(".wk-more:not([hidden])").first(), rows = () => page.evaluate(() => [...document.querySelectorAll(".wk-p:first-child .qv-rows li")].filter((n) => getComputedStyle(n).visibility !== "hidden").length);
    if (await left.count()) {
      const n = await rows(), says = Number((await left.textContent()).split(" ")[0]);
      await left.click(); await calm(page);
      t.eq([await rows(), await left.textContent()], [n + says, "Less"], width + ": the rows that had no room open under the pane");
      await left.click(); await calm(page);
      t.eq(await rows(), n, width + ": and close again");
    } else t.ok(width > 320, width + ": every sector fits");
    t.eq(errors, [], width + ": no error");
    await close();
  }
}

async function turning(browser, S, t) {
  const at = "#w=A:" + A + ".PRICE*2.4+A:" + A + ".ODDS+A:" + A + ".GEX+B:" + B + ".PRICE+TIDE";
  S.prices = { [A]: [219.875, 213.2] };
  const { page, errors, close } = await W.open(browser, S, { hash: at, motion: "no-preference" }), pane = (i) => ".wk-p:nth-child(" + i + ")";
  const lead = (i) => page.evaluate((q) => document.querySelector(q + " .wk-f .is-lead b").textContent.replace(/\s/g, ""), pane(i)), drawn = (i) => page.evaluate((q) => [...document.querySelectorAll(q + " .qv-c text")].map((n) => n.textContent), pane(i));
  t.ok(await until(page, () => /219\.88/.test(document.querySelector(".wk-f .is-lead b").textContent)), "a streamed price is the figure of its pane: " + await lead(1));
  await until(page, () => !document.querySelector("#wkMain .is-new")); await calm(page);
  const day = (100 * (219.875 - 213.2)) / 213.2, said = "+" + (Math.round(day * 100) / 100).toFixed(2) + "%";
  t.ok((await page.evaluate(() => document.getElementById("wkSum").textContent)).startsWith(A + " is at 219.88, " + said + " on the day"), "THE SENTENCE ABOVE SAYS THE SAME PRICE AND MOVE: " + await page.evaluate(() => document.getElementById("wkSum").textContent));
  t.ok((await page.locator(pane(1) + " .wk-f").innerText()).replace(/\s/g, "").includes(said), "and so does its day");
  t.ok((await drawn(1)).includes("219.88") && (await drawn(2)).includes("219.88 now") && (await drawn(3)).includes("219.88"), "its line, its curve and its gamma mark one price: " + (await drawn(2)).join(" "));
  const other = await lead(4), before = S.posts.length;
  await page.evaluate(() => { window.__seen = { quiet: 0, fresh: 0 }; new MutationObserver((all) => { window.__seen.quiet += all.length; }).observe(document.querySelector(".wk-p:nth-child(5)"), { subtree: true, attributes: true, childList: true, characterData: true }); new MutationObserver(() => { window.__seen.fresh += document.querySelectorAll("#wkMain .is-new").length; }).observe(document.getElementById("wkMain"), { subtree: true, attributes: true, attributeFilter: ["class"] }); });
  const spot = await page.locator(pane(3) + " .qv-c").boundingBox();
  await page.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2); await calm(page);
  S.prices = { [A]: [221.5, 213.2] };
  t.ok(await until(page, () => /221\.50/.test(document.querySelector(".wk-f .is-lead b").textContent)), "the next price follows");
  t.ok((await drawn(2)).includes("221.50 now") && !(await drawn(3)).includes("221.50"), "a chart under the pointer is not redrawn beneath it");
  await page.mouse.move(4, 4);
  t.ok(await until(page, () => [...document.querySelectorAll(".wk-p:nth-child(3) .qv-c text")].some((n) => n.textContent === "221.50")), "and is once the pointer has left");
  t.eq([await lead(4), S.posts.length - before, await page.evaluate(() => window.__seen)], [other, 0, { quiet: 0, fresh: 0 }], "another name's pane, a pane with no price and the store are left alone, and no entrance is played again");
  t.eq(errors, [], "no error");
  S.prices = null;
  await close();
}

async function heard(browser, S, t) {
  const { page, errors, close } = await W.open(browser, S, { hash: START });
  await now(page);
  const list = await page.evaluate(() => ({ tag: document.getElementById("wkStage").tagName, label: document.getElementById("wkStage").getAttribute("aria-label"), panes: [...document.querySelectorAll(".wk-p")].map((e) => [e.getAttribute("aria-label"), e.tabIndex]) }));
  t.ok(/^(?:OL|UL)$/.test(list.tag) && list.label, "the layout is a list with a name");
  t.ok(list.panes.every(([l], i) => l.includes("Pane " + (i + 1) + " of 6")) && list.panes[1][0].startsWith(A + " PRICE") && list.panes[1][0].includes("letter A"), "each pane says its code, place and letter: " + list.panes[1][0]);
  t.eq(list.panes.filter(([, i]) => i === 0).length, 1, "one stop of the Tab key on the stage");
  await page.evaluate(AXE);
  const bad = await page.evaluate(async () => (await window.axe.run(document.getElementById("wkMain"), { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"], rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.html.slice(0, 120)).join(" | ")));
  t.eq(bad, [], "the checker finds nothing");
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Escape");
    await page.evaluate((k) => window.FlowsUI.work.focus(k), i);
    await page.keyboard.press("Alt+t");
    t.ok(await until(page, (k) => { const e = document.querySelectorAll(".wk-p")[k]; return e.querySelector(".wk-b table") && e.querySelectorAll(".wk-b tr").length > 1; }, i), "pane " + (i + 1) + " has its table");
    await page.keyboard.press("Alt+t");
  }
  t.eq(errors, [], "no error");
  await close();
}

async function mended(browser, S, t) {
  {
    const { page, errors, close } = await W.open(browser, S, { hash: START });
    await now(page);
    S.down = true;
    await line(page, "A: " + B);
    await until(page, () => document.querySelectorAll(".wk-p .wk-none").length === 3);
    const left = await page.evaluate(() => [...document.querySelectorAll(".wk-p")].slice(1, 4).map((e) => [e.querySelector(".wk-code").textContent.split(" ")[0], e.querySelectorAll(".wk-f dd, .wk-b svg").length, e.querySelector(".wk-b").textContent]));
    t.eq(left, Array(3).fill([B, 0, "This pane could not be read.Try again"]), "when the read of a new name fails, no figure of the old one stands under it");
    S.down = false;
    await page.locator(".wk-p").nth(1).locator("[data-do=again]").click();
    t.ok(await until(page, (b) => document.querySelectorAll(".wk-p")[1].querySelector(".wk-f dd") && document.querySelectorAll(".wk-p")[1].getAttribute("aria-label").includes(b), B), "asked again, the pane is drawn");
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    t.ok(await until(page, () => !document.querySelector("[data-do=again]")), "and the next beat reads the two that were left");
    t.eq(errors, [], "no error");
    await close();
  }
  {
    const { page, close } = await W.open(browser, S, { hash: "#w=A:" + A + ".GEX*2+B:" + B + ".GEX+TIDE" });
    await now(page);
    await line(page, "A: " + B); await now(page);
    await page.locator("#wkReady button", { hasText: "Open" }).click(); await now(page);
    t.eq(await page.evaluate(() => document.querySelectorAll("#wkStage > li").length), 7, "two panes with one code are both gone when the layout is left");
    await close();
  }
  {
    const { ctx, page, close } = await W.open(browser, S, { hash: "#w=TIDE+SECT" }), kept = (p) => p.evaluate(() => { const m = /fx_work_last=([^;]*)/.exec(document.cookie); return m ? decodeURIComponent(m[1]) : null; });
    await now(page);
    t.eq(await kept(page), null, "a layout a link opened is not kept as the reader's own");
    await line(page, "BULL"); await now(page);
    t.eq(await kept(page), "TIDE+SECT+BULL", "once the reader changes it, it is");
    const other = await ctx.newPage();
    await other.goto(S.url("/flows/work/#w=LEDG"), { waitUntil: "domcontentloaded" }); await now(other);
    t.eq([await W.text(other), await kept(other)], ["LEDG", "TIDE+SECT+BULL"], "and the next link does not take its place");
    await close();
  }
  {
    const { page, close } = await W.open(browser, S, { hash: "#w=TIDE+SECT" });
    await now(page);
    await line(page, "synthetic works vol"); await now(page);
    t.eq(await W.text(page), "TIDE+SECT+A:" + A + ".VOL", "a name in words before a code adds its pane, as the ticker does");
    let free = null;
    S.hold = new Promise((ok) => { free = ok; });
    await line(page, A + " into earnings");
    await page.locator("#wkReady button", { hasText: "Volatility" }).click();
    await page.evaluate(() => { const q = document.getElementById("wkQ"); q.focus(); q.value = "SPY G"; });
    S.hold = null; free();
    await now(page); await page.waitForTimeout(300);
    t.ok((await W.text(page)).startsWith("RANK.RICH"), "a layout pressed while a sentence is read stays");
    t.eq(await page.inputValue("#wkQ"), "SPY G", "and what is typed since is not cleared");
    await page.evaluate((a) => { location.hash = "#w=A:" + a + ".PRICE*2+TIDE"; }, A); await now(page);
    await page.locator("#wkQ").fill("");
    await line(page, "SPX"); await now(page);
    t.eq([await W.text(page), await page.evaluate(() => document.getElementById("wkHeard").textContent)], ["A:SPY.PRICE*2+TIDE", "A now follows SPY, the fund for SPX."], "an index typed alone turns the letter to its fund, and says so");
    await page.locator("#wkReady button", { hasText: "Volatility" }).click(); await now(page);
    await page.emulateMedia({ forcedColors: "active" });
    t.eq(await page.evaluate(() => { const p = getComputedStyle(document.querySelector(".wk-p")), b = getComputedStyle(document.querySelector("#wkReady [aria-pressed=true]")); return [p.outlineStyle, b.outlineStyle]; }), ["solid", "solid"], "with forced colours each pane keeps its edge and the pressed layout its mark");
    t.eq(await page.evaluate(() => [...new Set([...document.querySelectorAll(".wk-b .lx-svg")].map((n) => getComputedStyle(n).forcedColorAdjust))]), ["none"], "and each figure keeps its own light on its own dark");
    await close();
  }
  {
    const { page, close } = await W.open(browser, S, { width: 768, height: 1024, hash: "#w=BULL*1.9+FLAG+A:" + A + ".FLOW+ECON+A:" + A + ".ODDS+A:" + A + ".EARN+MOVES*1.9+A:" + A + ".OI+A:" + A + ".GEX" });
    await now(page);
    t.eq(await page.evaluate(() => [document.getElementById("wkStage").dataset.scroll, [...document.querySelectorAll(".wk-p")].filter((e) => e.offsetWidth < 236).map((e) => e.offsetWidth)]), ["1", []], "a stage made taller for its panes has no column too narrow for a figure");
    await close();
  }
  {
    const { page, errors, close } = await W.open(browser, S, { width: 1280, height: 720, hash: "#w=" + ["PRICE*2", "VOL", "SMILE", "GEX", "ODDS", "MOVE", "EARN"].map((c) => "A:" + A + "." + c).join("+") + "+TIDE+FLAG" });
    const whole = () => page.evaluate(() => {
      const cut = [], thin = [], on = [];
      for (const e of document.querySelectorAll(".wk-p")) {
        const code = e.querySelector(".wk-code").textContent.split(" ").pop(), foot = e.querySelector(".wk-b").getBoundingClientRect().bottom;
        if (e.offsetWidth < 236) thin.push(code + " " + e.offsetWidth);
        for (const s of e.querySelectorAll(".wk-b svg.lx-svg")) {
          if (s.getBoundingClientRect().bottom > foot + 1.5) cut.push(code);
          const T = code === "MOVE" ? [...s.querySelectorAll("text")].map((n) => n.getBoundingClientRect()) : [];
          if (T.some((a, i) => T.slice(i + 1).some((c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 4))) on.push(code);
        }
      }
      return { cut, thin, on };
    });
    for (const [w, h] of [[1280, 720], [844, 390], [768, 1024]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300); await now(page); await calm(page);
      t.eq(await whole(), { cut: [], thin: [], on: [] }, w + " x " + h + ": nine panes keep their figures whole, wide enough and with no label on another");
    }
    const more = () => page.evaluate(() => { const s = document.getElementById("wkStage"); return [s.dataset.scroll, s.dataset.more]; });
    t.eq(await more(), ["1", "1"], "where nine need more room than there is, the stage scrolls and says there is more");
    await page.evaluate(() => { const s = document.getElementById("wkStage"); s.scrollTop = s.scrollHeight; });
    t.ok(await until(page, () => document.getElementById("wkStage").dataset.more === "0"), "until its end is reached");
    t.eq(errors, [], "no error at any size");
    await close();
  }
  {
    const { page, errors, close } = await W.open(browser, S, { width: 390, height: 844, hash: START });
    await now(page);
    const dots = page.locator(".wk-menu").first();
    t.ok(await dots.isVisible() && await page.evaluate(() => { const b = document.querySelector(".wk-menu"), r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return [[-21, 0], [21, 0], [0, -21], [0, 21]].every(([dx, dy]) => { const n = document.elementFromPoint(Math.min(innerWidth - 1, x + dx), y + dy); return n && n.closest("button") === b; }); }), "on a phone each pane has a menu, forty-four pixels to a thumb");
    if (await dots.isVisible()) await dots.click();
    t.eq(await page.evaluate(() => [...document.querySelectorAll("#wkSheet .wk-act")].map((b) => b.textContent)), ["As a table", "Ask about it", "Open its page", "Move it down", "Close the pane"], "with all that a pointer finds in the header");
    await page.locator("#wkSheet .wk-act", { hasText: "Close the pane" }).click(); await now(page);
    t.eq(codes((await W.boxes(page)).panes)[0], A + " PRICE", "and a pane can be closed there");
    await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(300); await now(page);
    t.ok(await page.evaluate(() => { const q = document.getElementById("wkSum"); return q.scrollHeight <= q.clientHeight + 2; }), "at 320 pixels the answer is whole");
    t.eq(errors, [], "no error on a phone");
    await close();
  }
}

const BATTERIES = { shape, filled, keys, drag, links, said, kept, fresh, failed, phone, heard, turning, mended };
const JS = "flows-work.js", SAY = "flows-work-say.js", CSS = "flows-lux-work.css", KIT = "flows-work-kit.bundle.js";
const PLANTS = [
  ["the panes keep a card's gap", "shape", JS, [["let out = K.tile(panes, { w, h: tall }, { gap: 1, was });", "let out = K.tile(panes, { w, h: tall }, { gap: 12, was });"]]],
  ["a pane is a pixel too tall", "shape", JS, [["css.height = r.h + \"px\";", "css.height = r.h + 9 + \"px\";"]]],
  ["the pressed layout is not marked", "shape", JS, [["b.setAttribute(\"aria-pressed\", String(b.dataset.id === id));", "b.setAttribute(\"aria-pressed\", \"false\");"]]],
  ["rows that do not fit are cut in half", "shape", JS, [["for (const n of cut) n.style.visibility = \"hidden\";", ""]]],
  ["a hidden figure hides the others", "filled", JS, [["[...p.figs.children].filter((n) => n.offsetParent), at", "[...p.figs.children], at"]]],
  ["a report with no past one keeps its room", "filled", JS, [["Boolean(view ? hollow(view) : silence && !failed)", "Boolean(!view && silence && !failed)"]]],
  ["a list runs over its chart", "filled", CSS, [["{ .wk .wk-p[data-short=\"1\"] .qv-pair.is-fl[data-few] > ol { display: none; } }", "{ .wk .wk-b .qv-pair.is-fl[data-few] { grid-template-rows: minmax(0, 1fr) auto; } }"]]],
  ["the last row of a comparison is cut in half", "filled", JS, [["\"li, p, .qv-stack, .is-cmp tbody tr\"", "\"li, p, .qv-stack\""]]],
  ["a silent pane keeps its room", "filled", JS, [["shape = p.quiet ? (p.offer ? \"offer\" : \"note\") : p.thin", "shape = p.thin"], ["weight = p.quiet || p.plain ? null : K", "weight = K"]]],
  ["rows with no room are left out in silence", "filled", JS, [["p.more.hidden = !p.cut && !p.grown;", "p.more.hidden = true;"]]],
  ["five days stand side by side whatever their names need", "filled", JS, [["Math.floor((p.body.clientWidth + gap) / (NAMED_W + gap))", "cal.children.length"]]],
  ["a title is cut", "filled", JS, [["return [...new Set([full, one, capital(less), capital(less.replace(SIGN, \"\")), \"\"])];", "return [full];"]]],
  ["Escape does not return", "keys", JS, [["if (k === \"Escape\" && S.alone) {", "if (false) {"]]],
  ["the pane is moved but the list is not", "keys", JS, [["  function reorder() {", "  function reorder() { if (stage.childElementCount === S.list.length) return;"]]],
  ["digits typed in the line move the focus", "keys", JS, [["if (e.defaultPrevented || typing(e.target) ||", "if (e.defaultPrevented ||"]]],
  ["a closed pane leaves its hole", "keys", JS, [["    drop(p);\n    S.mine = true;\n    S.guest = false;\n    S.list.splice(i, 1);", "    p.el.style.visibility = \"hidden\";"]]],
  ["a drag tiles on every move", "drag", JS, [["    d.p.el.style.transform = \"translate3d(\"", "    place(); d.p.el.style.transform = \"translate3d(\""]]],
  ["Escape drops the pane where it is", "drag", JS, [["e.preventDefault(); release(null, false); return; }", "e.preventDefault(); release(null, true); return; }"]]],
  ["a loop runs at rest", "drag", JS, [["  const paneAt = (n) =>", "  (function idle() { requestAnimationFrame(idle); })();\n  const paneAt = (n) =>"]]],
  ["a name pressed in a list leaves the page", "links", JS, [["if (t && send(p, \"ticker\", t)) e.preventDefault();", "if (t) return;"]]],
  ["every letter follows", "links", JS, [["const onChannel = (c) => S.list.filter((p) => p.link === c);", "const onChannel = (c) => S.list.filter((p) => p.link);"]]],
  ["a strike does not travel", "links", JS, [["if (got) send(p, got.kind, got.value);", ""]]],
  ["every pane is read again", "links", JS, [["    load(list.filter((p) => S.list.includes(p)));", "    load(S.list);"]]],
  ["a sentence is asked for twice", "said", SAY, [["W.open(panes, { push: true, given: body.views });", "W.open(panes, { push: true });"]]],
  ["a sentence nothing answers empties the screen", "said", SAY, [["if (!body.panes.length) { chips(body.row, { note: body.note }); return false; }", "if (!body.panes.length) { W.open([]); chips(body.row, { note: body.note }); return false; }"]]],
  ["the words of a sentence outlive its names", "said", SAY, [["addEventListener(\"fx:followed\"", "addEventListener(\"fx:never\""]]],
  ["a tenth pane is dropped in silence", "said", SAY, [["note(full ? \"Nine panes are the most. Close one first.\" : ", "note(full ? null : "]]],
  ["the address is not kept", "kept", JS, [["history[push ? \"pushState\" : \"replaceState\"](null, \"\", to);", ""]]],
  ["a layout cannot be left", "kept", JS, [["history[push ? \"pushState\" : \"replaceState\"](null, \"\", to);", "history.replaceState(null, \"\", to);"]]],
  ["a saved name reaches every page", "kept", SAY, [["\"=\" + text + \"; Path=/flows/work/;", "\"=\" + text + \"; Path=/flows/;"]]],
  ["the live rows are asked for by the wrong name", "fresh", JS, [["keys[\"live:\" + k] && keys[\"live:\" + k].updatedAt", "keys[k] && keys[k].updatedAt"]]],
  ["every pane is read when one row moves", "fresh", JS, [["(p.keys || []).some((k) => late.some(([id]) => id === k))", "true"]]],
  ["a failure is an empty pane", "failed", JS, [["\"This pane could not be read.\"", "\"\""]]],
  ["the date that has a curve is not offered", "failed", JS, [["p.offer ? h(\"button\"", "false ? h(\"button\""]]],
  ["a pane is laid out before its offer is known", "failed", JS, [["{ p.offer = offered(p, had.get(own(p))); told(", "{ told("]]],
  ["the pane that answers stays a note", "failed", JS, [["(wanted || (!S.mine && !S.settled))", "(!S.mine && !S.settled)"]]],
  ["the deck shows one pane and no next", "phone", CSS, [["height: calc(100% - 46px);", "height: 100%;"]]],
  ["the week's days shrink under the list", "phone", CSS, [[".wk .wk-b .qv-cal { flex: none; }", ""]]],
  ["a new deck opens where the last one stood", "phone", JS, [["if (NARROW.matches) { stage.scrollTop = 0; requestAnimationFrame(() => { stage.scrollTop = 0; }); }", ""]]],
  ["a swipe turns one pane and not its letter", "phone", JS, [["if (p.link) send(p, \"ticker\", next); else follow(", "follow("]]],
  ["the sentence above keeps the stored price", "turning", JS, [["    if (told) { lead(); if (!S.dims) dim(); }", ""]]],
  ["a curve says the stored price is now", "turning", "flows-bar-views.js", [["here = num(v.now) ?? num(v.spot), nowSaid", "here = num(v.spot), nowSaid"]]],
  ["every price plays the entrance again", "turning", JS, [["{ p.late = false; p.art.turn(p.view); }", "draw(p);"]]],
  ["a chart is pulled from under the pointer", "turning", JS, [["if (read(p)) p.late = true; else if", "if"]]],
  ["the panes have no names", "heard", JS, [["p.el.setAttribute(\"aria-label\", labelOf(p, i));", ""]]],
  ["the old name's figures stand under the new one", "mended", JS, [["if (got || !p.view || other) {", "if (got || !p.view) {"]]],
  ["a pane that failed is never read again", "mended", JS, [["night || p.failed || (p.keys", "night || (p.keys"]]],
  ["a twin stays behind on the stage", "mended", JS, [["for (const p of S.list) if (!next.includes(p)) drop(p);", "for (const p of old.values()) drop(p);"]]],
  ["a link takes the place of the reader's own layout", "mended", JS, [["    if (S.guest && !push) return;", ""]]],
  ["a name in words replaces the screen", "mended", SAY, [["    if (body.by === \"code\") return put(panes, body.views);", ""]]],
  ["a late sentence replaces the layout pressed since", "mended", SAY, [["    if (W.text() !== before) { note(null); return null; }", ""]]],
  ["an index is followed as if it were a name", "mended", SAY, [["fund = own ? K.standIn(own) : null", "fund = null"], [" && !K.standIn(t);", ";"]]],
  ["panes lose their edges in forced colours", "mended", CSS, [["  .wk-p { outline: 1px solid CanvasText; }", ""]]],
  ["a phone has no menu", "mended", CSS, [["  .wk .wk-menu { position: relative; display: grid;", "  .wk .wk-menu { position: relative; display: none;"]]],
  ["a low pane cuts its figure", "mended", JS, [["if (known === null && !tight && out && !clear(out.rects)) {", "if (false) {"]]],
  ["a taller stage keeps the narrow columns it had", "mended", JS, [["    return strict && !(out && roomy(out.rects)) ? K.tile(S.list.map(asTile), { w, h: tall }, { gap: 1 }) || out : out;", "    return out;"]]],
  ["a thumb finds two pixels less of the menu", "mended", CSS, [["margin: -6px -12px -6px -10px;", "margin: -6px -14px -6px -10px;"]]],
  ["a phone on its side has columns no figure fits", "mended", JS, [["(tight ? roomier(w, high, 8) : high)", "(tight && !low ? roomier(w, high, 8) : high)"]]],
  ["the expected moves stand on each other", "mended", "flows-bar-views.js", [["if (said.some(([c, r]) => Math.abs(c - at) < r + half + 6)) continue;", ""]]],
  ["the stage says there is more at its end", "mended", JS, [["  stage.addEventListener(\"scroll\", below, { passive: true });", ""]]],
  ["figures vanish in forced colours", "mended", CSS, [["  .wk .wk-b .lx-svg { forced-color-adjust: none; background: var(--ground-base); }", ""]]],
  ["the table is not drawn", "heard", JS, [["{ table: p.table, rows: 34, most: true, still }", "{ table: false, rows: 34, most: true, still }"]]],
];

const browser = await W.browserFor(), all = [];
const share = (i) => !PART || i % 3 === PART - 1;
for (const [i, [name, run]] of Object.entries(BATTERIES).entries()) {
  if (!share(i) || (ONLY && !ONLY.test(name))) continue;
  const S = await W.serve(), t = bench(false), at = performance.now();
  try { await run(browser, S, t); } catch (e) { t.fails.push(name + " stopped: " + String(e && e.message || e).slice(0, 300)); }
  if (S.broke) t.fails.push("the harness broke: " + S.broke);
  note.push(name + " " + ((performance.now() - at) / 1000).toFixed(1) + " s");
  for (const f of t.fails) console.log("FAIL " + name + ": " + f);
  all.push(...t.fails);
  await S.close();
}
let planted = 0;
for (const [i, [what, where, file, edits]] of PLANTS.entries()) {
  if (!share(i) || (ONLY && !ONLY.test(where)) || process.env.WORK_PLANTS === "0") continue;
  const S = await W.serve({ patch: { [file]: edits } }), held = checks, t = bench(true);
  let caught = false;
  try { await BATTERIES[where](browser, S, t); } catch { caught = true; }
  checks = held + 1;
  planted++;
  if (S.unplanted) { console.log("FAIL the planted build does not apply, " + what + ": " + S.unplanted); all.push(what); } else if (!caught) { console.log("FAIL a planted wrong build passes: " + what); all.push(what); }
  await S.close();
}
await browser.close();
assert.equal(all.length, 0, all.length + " failed");
void readLayout; void writeLayout; void mine;
console.log("flows-work-render" + (PART ? " part " + PART : "") + ": " + checks + " checks, " + planted + " planted wrong builds caught; " + note.join(", "));
