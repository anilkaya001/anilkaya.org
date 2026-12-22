import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { launch } from "./lib/browser.mjs";
import { ROOT, SIZES, openPos, payload } from "./lib/pos-world.mjs";

const require = createRequire(import.meta.url);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const MINUS = "−";
const pts = (v, plus) => {
  const c = Math.round(Math.abs(v) * 100);
  const body = Math.floor(c / 100) + "." + String(c % 100).padStart(2, "0");
  if (c === 0) return body;
  return (v < 0 ? MINUS : plus ? "+" : "") + body;
};

const TABS = ["rotation", "filings", "insiders", "short"];

async function fit(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const stage = document.getElementById("fdStage").getBoundingClientRect();
    const out = [];
    for (const m of document.querySelectorAll(".pos-mod")) {
      if (m.hasAttribute("inert") || getComputedStyle(m).visibility === "hidden") continue;
      const b = m.getBoundingClientRect();
      if (b.width === 0) continue;
      if (b.bottom > stage.bottom + 1 || b.right > stage.right + 1) out.push("module leaves stage " + m.id);
      for (const c of m.querySelectorAll(".pos-body *")) {
        const r = c.getBoundingClientRect();
        if (r.width && r.height && (r.bottom > b.bottom + 1 || r.right > b.right + 1) && !c.closest("[hidden]")) out.push("clipped " + (c.className || c.tagName) + " in " + m.id);
      }
      const body = m.querySelector(".pos-body");
      if (body && (body.scrollHeight > body.clientHeight + 1 || body.scrollWidth > body.clientWidth + 1)) out.push("inner scroll in " + m.id);
    }
    return { page: de.scrollHeight - innerHeight, side: de.scrollWidth - innerWidth, problems: out.slice(0, 6) };
  });
}

async function view(page, name) {
  await page.evaluate((n) => { location.hash = "view=" + n; }, name);
  const tab = page.locator("#fdT-" + name);
  if (await tab.count()) await tab.click();
  await page.waitForTimeout(250);
}

const frames = (page, n = 2) => page.evaluate((k) => new Promise((done) => { let left = k; const step = () => (--left <= 0 ? done() : requestAnimationFrame(step)); requestAnimationFrame(step); }), n);
const closed = async (page) => { await page.waitForFunction(() => !document.getElementById("posDrill").open, null, { timeout: 5000 }); await frames(page, 2); };
const settled = (page, sign) => page.evaluate((src) => new Promise((done) => {
  const read = new Function("return " + src)();
  let last = null, same = 0;
  const step = () => { const now = JSON.stringify(read()); same = now === last ? same + 1 : 0; last = now; if (same >= 4) done(); else requestAnimationFrame(step); };
  requestAnimationFrame(step);
}), sign);
const SHOWN = "() => [...document.querySelectorAll('.pos-tops')].map((b) => [[...b.querySelectorAll('.pos-trow:not(.pos-thead):not([hidden])')].length, b.nextElementSibling.textContent])";

const sources = fs.readFileSync(path.join(ROOT, "assets/js/flows-pos.js"), "utf8");

const browser = await launch();
try {
  const P = payload();
  for (const [w, h] of SIZES) {
    const { ctx, page, errors } = await openPos(browser, w, h);
    ok((await page.locator("#pos[data-ready]").count()) === 1, `${w}x${h}: the page paints`);
    for (const tab of TABS) {
      await view(page, tab);
      const f = await fit(page);
      eq([f.page <= 0, f.side <= 0, f.problems], [true, true, []], `${w}x${h} ${tab}: no page scroll, no sideways scroll, nothing clipped or scrolling inside a module ${JSON.stringify(f)}`);
    }
    const focusable = await page.evaluate(() => [...document.querySelectorAll("#fdStage [inert] button, #fdStage [inert] a")].filter((e) => e.offsetParent !== null && getComputedStyle(e.closest("[inert]")).visibility !== "hidden").length);
    eq(focusable, 0, `${w}x${h}: nothing in an inactive view can be reached`);
    eq(errors, [], `${w}x${h}: no page error`);
    await ctx.close();
  }

  {
    const { ctx, page, asked } = await openPos(browser, 1440, 820);
    await view(page, "rotation");
    const hero = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#posHero .pos-kpi")].map((k) => [k.dataset.id, [k.querySelector(".v").textContent, k.querySelector(".s").textContent]])));
    eq(hero.filers[0], `${P.rotation.filers.compared} of ${P.rotation.filers.tracked}`, "the filers cell is compared of tracked");
    const live = P.rotation.sectors.filter((s) => s.n > 0 && s.dW !== null);
    const big = live.slice().sort((a, b) => (Math.abs(b.dW) - Math.abs(a.dW)) || (a.s < b.s ? -1 : 1))[0];
    eq(hero.rotation[0], `${big.s} ${pts(big.dW, true)}`, "the rotation cell names the sector that moved most, from an independent sort");
    let b = 0, s = 0;
    for (const x of P.insiders.sectors) { b += x.buyers; s += x.sellers; }
    const net = (b - s) / (b + s);
    ok(hero.insiders[0].replace(/[+−]/g, "") === pts(Math.abs(net)), `the insider cell is the net of buyers and sellers (${hero.insiders[0]})`);
    const heavy = P.shorts.ftd.sectors.reduce((a, x) => a + (x.heavy || 0), 0);
    eq(hero.fails[0], heavy + (heavy === 1 ? " name" : " names"), "the failures cell counts the heavy names");
    eq(hero.rotation[1], "Change in mean book weight, pp", "THE ROTATION CELL SAYS ITS FIGURE IS A CHANGE AND ITS UNIT");
    eq(hero.fails[1], "Failures at least 0.5% of average daily volume", "THE HEAVY FAILS CELL NAMES THE DENOMINATOR AS ONE AVERAGE DAY, NOT THE 30-DAY TOTAL");
    const head = await page.evaluate(() => { const s = document.querySelectorAll(".pos-rot-head span")[4]; return [s.textContent, s.title]; });
    eq(head, ["Change, pp", "Percentage points of book weight"], "THE CHANGE COLUMN CARRIES ITS UNIT AND A TITLE");

    const rows = await page.evaluate(() => [...document.querySelectorAll("#posRot .pos-row")].map((r) => ({ s: r.dataset.s, chg: r.querySelector(".chg").textContent, fil: r.querySelector(".fil").textContent, now: r.querySelector(".now") ? r.querySelector(".now").textContent : null, plus: r.querySelector("svg rect.p") ? r.querySelector("svg rect.p").getAttribute("width") : null, minus: r.querySelector("svg rect.m") ? r.querySelector("svg rect.m").getAttribute("width") : null })));
    eq(rows.length, 11, "eleven sector rows");
    const axis = (() => { let max = 0; for (const x of P.rotation.sectors) if (x.dW !== null && Math.abs(x.dW) > max) max = Math.abs(x.dW); return Math.max(0.5, Math.ceil(max * 2 - 1e-9) / 2); })();
    for (const r of rows) {
      const src = P.rotation.sectors.find((x) => x.s === r.s);
      if (!src || src.dW === null || !src.n) {
        eq([r.chg, r.plus, r.minus], ["—", null, null], `${r.s}: no compared filer is a dash and no bar, never a zero`);
        continue;
      }
      ok(r.chg.endsWith(pts(src.dW, true)), `${r.s}: change prints ${pts(src.dW, true)} (${r.chg})`);
      const want = (Math.abs(src.dW) / axis) * 50;
      const got = Number(String(src.dW >= 0 ? r.plus : r.minus).replace("%", ""));
      ok(Math.abs(got - want) < 0.01, `${r.s}: bar width ${got} against ${want.toFixed(3)} on a shared axis of ${axis}`);
      eq(r.fil, String(src.n), `${r.s}: filer count`);
    }
    const sum = P.rotation.sectors.reduce((a, x) => a + (x.wNow || 0), 0);
    ok(Math.abs(sum - 100) < 0.051, "the printed current weights foot to 100");

    const text = await page.evaluate(() => document.body.innerText);
    ok(!/\btape\b/i.test(text) && !/vendor|unusual whales/i.test(text), "no barred word in the visible copy");
    ok(!/\b(EST|EDT|ET|UTC|GMT)\b/.test(text), "no other zone is named");
    await view(page, "filings");
    const chip = page.locator("#posFilCardB .pos-cp").first();
    ok((await chip.count()) > 0, "filings carry change chips");
    const label = await chip.getAttribute("data-t");
    await chip.click();
    await page.waitForSelector("#posDrill[open]");
    await page.waitForTimeout(300);
    ok(asked.some((a) => a.includes("/api/flows/positioning?t=" + label)), "a chip asks for its name's section");
    const dr = await page.locator("#posDrillB").innerText();
    ok(/failures to deliver|Failures/i.test(dr) || dr.length > 20, "the drill body has content");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
    eq(await page.evaluate(() => document.querySelector("#posDrill").open), false, "Escape closes the drill sheet");
    eq(await page.evaluate(() => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.t : null), label, "and focus returns to the chip that opened it");
    await page.click("#posInfo");
    await page.waitForSelector("#posInfoDlg[open]");
    await page.keyboard.press("Escape");
    eq(await page.evaluate(() => document.activeElement && document.activeElement.id), "posInfo", "the info dialog returns focus to its button");
    await ctx.close();
  }

  {
    const { ctx, page } = await openPos(browser, 1440, 820, { body: { status: "pending" } });
    const text = await page.evaluate(() => document.querySelector("#pos").innerText);
    ok(/first positioning read lands after tonight/i.test(text), "a payload not yet built says so");
    eq(await page.evaluate(() => [...document.querySelectorAll("#posHero .pos-kpi .v")].map((v) => v.textContent.split(".")[0])), ["—", "—", "—", "—"], "and every hero figure is a dash with its reason, never a zero");
    await ctx.close();
  }
  {
    const { ctx, page } = await openPos(browser, 1440, 820, { status: 500, body: {}, ready: false });
    const text = await page.evaluate(() => document.querySelector("#pos").innerText);
    ok(/did not answer/i.test(text), "a failed read says the feed did not answer");
    await ctx.close();
  }
  {
    const odd = payload();
    odd.rotation.sectors[0].dW = null;
    odd.rotation.sectors[0].wNow = null;
    odd.insiders.sectors[1].days = odd.insiders.sectors[1].days.map((d) => [d[0], null, null]);
    const { ctx, page } = await openPos(browser, 1440, 820, { body: odd });
    const first = await page.evaluate(() => document.querySelector("#posRot .pos-row .chg").textContent);
    eq(first, "—", "a sector with no change prints a dash");
    await view(page, "insiders");
    const cells = await page.evaluate(() => [...document.querySelectorAll(".pos-heatg .pos-hc[data-t=\"x\"]")].length);
    ok(cells > 0, "unread insider days are drawn as unread, not as quiet");
    await ctx.close();
  }

  {
    const KEY = "Breadth tick: positions raised less cut, over positions held.";
    const nob = payload();
    const withBreadth = nob.rotation.sectors.filter((s) => s.n > 0 && s.dW !== null && typeof s.breadth === "number");
    ok(withBreadth.length >= 2, "the fixture has sectors with a breadth to print");
    const blank = withBreadth[0].s;
    withBreadth[0].breadth = null;
    for (const [w, h] of [[1440, 820], [1024, 768], [390, 844]]) {
      const { ctx, page } = await openPos(browser, w, h, { body: nob });
      await view(page, "rotation");
      const g = await page.evaluate(() => ({
        head: [...document.querySelectorAll(".pos-rot-head span")].filter((e) => e.textContent === "Breadth").map((e) => e.title),
        foot: (document.querySelector("#posRotCardB .pos-foot") || {}).textContent || "",
        bars: [...document.querySelectorAll("#posRot .pos-row")].map((r) => ({ s: r.dataset.s, brd: r.querySelector(".brd").textContent, title: r.querySelector(".bar").title })),
      }));
      eq(g.head.length, 1, `${w}: one Breadth header`);
      ok(/raised less cut/.test(g.head[0]) && /100%/.test(g.head[0]), `${w}: the Breadth header says what it measures and its range (${g.head[0]})`);
      ok(g.foot.includes(KEY), `${w}: the foot carries the key sentence for the tick (${g.foot})`);
      for (const r of g.bars) {
        if (r.brd === "—") eq(r.title, "", `${w} ${r.s}: no breadth, no bar title`);
        else eq(r.title, KEY, `${w} ${r.s}: the bar title is the key sentence`);
      }
      ok(g.bars.some((r) => r.s === blank && r.brd === "—" && r.title === ""), `${w}: a sector with a null breadth is a dash with no tick title`);
      ok(g.bars.some((r) => r.title === KEY), `${w}: at least one tick carries the key`);
      const f = await fit(page);
      eq([f.page <= 0, f.side <= 0, f.problems], [true, true, []], `${w}: the longer foot overflows nothing ${JSON.stringify(f)}`);
      const foot = await page.evaluate(() => { const f = document.querySelector("#posRotCardB .pos-foot"); const m = document.getElementById("posRotCard").getBoundingClientRect(); const r = f.getBoundingClientRect(); return { inside: r.bottom <= m.bottom + 1, scroll: f.scrollHeight - f.clientHeight }; });
      eq([foot.inside, foot.scroll <= 1], [true, true], `${w}: the foot sits inside the Rotation card, uncut`);
      await ctx.close();
    }
  }

  {
    const { ctx, page } = await openPos(browser, 1440, 820);
    await view(page, "insiders");
    await page.focus(".pos-heatg");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    const a = await page.evaluate(() => (document.activeElement && (document.activeElement.getAttribute("aria-label") || document.activeElement.textContent)) || "");
    ok(a.length > 0, "the heat strip answers the arrow keys with a spoken cell");
    await ctx.close();
  }

  const cssSrc = fs.readFileSync(path.join(ROOT, "assets/css/flows-pos.css"), "utf8");
  ok(!/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/.test(cssSrc), "THE SHEET HOLDS TOKENS ONLY: no colour literal in flows-pos.css");

  const trtOf = (iso) => { const d = new Date(Date.parse(iso) + 3 * 3600e3); return String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0"); };
  const gappy = () => { const b = payload(); b.insiders.sectors[1].days = b.insiders.sectors[1].days.map((d, i) => (i < 3 ? [d[0], null, null] : d)); b.filings.rows[0].top[0].dv = null; return b; };
  const scenario = async (o = {}) => {
    const out = {};
    const { ctx, page } = await openPos(browser, 1440, 820, o);
    out.stamp = await page.evaluate(() => document.getElementById("posStamp").textContent);
    out.info = await page.evaluate(() => document.getElementById("posInfoB").textContent);
    await view(page, "insiders");
    out.heatX = await page.evaluate(() => document.querySelectorAll(".pos-heatg .pos-hc[data-t=\"x\"]").length);
    await view(page, "rotation");
    out.chg = await page.evaluate(() => [...document.querySelectorAll("#posRot .pos-row")].map((r) => [r.dataset.s, r.querySelector(".chg").textContent]));
    out.heroSubs = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#posHero .pos-kpi")].map((k) => [k.dataset.id, k.querySelector(".s").textContent])));
    out.rotHead = await page.evaluate(() => { const x = document.querySelectorAll(".pos-rot-head span")[4]; return [x.textContent, x.title]; });
    out.brdTitles = await page.evaluate(() => [...document.querySelectorAll("#posRot .pos-row .bar")].map((b) => b.title));
    out.rotFoot = await page.evaluate(() => (document.querySelector("#posRotCardB .pos-foot") || {}).textContent || "");
    await view(page, "filings");
    out.hfFoot = await page.evaluate(() => { const f = document.querySelector("#posFilCardB .pos-foot"); return f ? f.textContent : null; });
    out.chips = await page.evaluate(() => [...document.querySelectorAll("#posFilCardB .pos-cp")].map((c) => ({ t: c.dataset.t, text: c.textContent, title: c.title, label: c.getAttribute("aria-label") })));
    out.chevLines = null;
    const chev = page.locator("#posFilCardB .pos-chev").first();
    if (await chev.count()) {
      await chev.evaluate((e) => e.click());
      await page.waitForSelector("#posDrill[open] #posDrillB .pos-dsec");
      out.chevLines = await page.evaluate(() => [...document.querySelectorAll("#posDrillB .pos-dline")].map((l) => l.textContent).filter((t) => /shares/.test(t)));
      await page.keyboard.press("Escape");
      await closed(page);
    }
    const chip = page.locator("#posFilCardB .pos-cp").first();
    const label = await chip.getAttribute("data-t");
    await chip.click();
    await page.waitForSelector("#posDrill[open] #posDrillB .pos-dsec");
    out.drillText = await page.evaluate(() => document.querySelector("#posDrillB").innerText);
    await page.keyboard.press("Escape");
    await closed(page);
    out.focus = await page.evaluate(() => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.t : null));
    out.label = label;
    await view(page, "short");
    out.volHead = await page.evaluate(() => ({ title: document.querySelector("#posVolPane h3").textContent, cols: [...document.querySelectorAll("#posVolPane .pos-thead span")].map((x) => x.textContent) }));
    out.legend = await page.evaluate(() => [...document.querySelectorAll(".pos-leg span")].map((x) => x.textContent));
    out.ftdHead = await page.evaluate(() => { const c = [...document.querySelectorAll("#posFtdPane .pos-thead span")]; return { cols: c.map((x) => x.textContent), title: c[4] ? c[4].title : null }; });
    out.ftdFoot = await page.evaluate(() => (document.querySelector("#posFtdPane .pos-foot") || {}).textContent || "");
    await ctx.close();
    return out;
  };
  const six = P.shorts.venues.mix.length > 6 ? 7 : P.shorts.venues.mix.length;
  const clean = await scenario({ body: gappy() });
  ok(clean.stamp.includes(trtOf(P.generatedAt) + " TRT") && !/\bUTC\b|\bET\b/.test(clean.stamp), `THE STAMP IS TÜRKİYE TIME: ${clean.stamp} for ${P.generatedAt}`);
  ok(!/vendor|tape|unusual whales/i.test(clean.info), "the info dialog names no provider and never says vendor");
  ok(clean.heatX > 0, `a missing insider date is drawn unread (${clean.heatX} cells), never as a quiet one`);
  const dRows = clean.chg.filter((r) => r[1] !== "—");
  ok(dRows.length > 3 && dRows.every((r) => /^[▲▼◆] /.test(r[1])), "every printed rotation change carries a triangle beside its sign, so colour is never the only channel");
  const GB = gappy();
  const noPrice = new Set(GB.filings.rows.flatMap((r) => (r.top || []).filter((c) => c.dv === null || c.dv === undefined).map((c) => c.t)));
  const priced = new Set(GB.filings.rows.flatMap((r) => (r.top || []).filter((c) => c.dv !== null && c.dv !== undefined).map((c) => c.t)));
  ok(noPrice.size > 0 && priced.size > 0, "the fixture has changes with a price and changes without one");
  for (const c of clean.chips) {
    if (c.title.startsWith("No price on the report date")) ok(/ sh$/.test(c.text) && !c.text.includes("$"), `a change with no price is in shares and carries no dollar sign: ${c.text}`);
    else ok(c.text.includes("$") && !/ sh$/.test(c.text), `a priced change is in dollars: ${c.text}`);
  }
  eq(clean.focus, clean.label, "closing the drill returns focus to the chip");
  eq(clean.legend.length, six, "the venue legend lists the six largest venues and Other venues, none dropped");
  eq(clean.volHead, { title: "Short-sale volume \u00b7 to " + P.shorts.venues.asOf, cols: ["Name", "Sector", "Latest", "10 days", "Venues"] }, "THE SHORT-SALE VOLUME PANE NAMES ITS DAY AND HEADS THE COLUMN AS EACH NAME'S LATEST DAY, NOT TODAY");
  const HF_FOOT = "HF: hedge fund, as the feed tags it. ▲ raised, ▼ cut; dollars at the report-date price, else shares.";
  eq(clean.hfFoot, HF_FOOT, "THE FILINGS CARD DEFINES THE HF BADGE AND THE ARROWS WHERE A KEYBOARD OR TOUCH READER CAN SEE IT");
  for (const c of clean.chips) {
    const up = c.text.startsWith("\u25b2");
    ok(GB.filings.rows.some((r) => (r.top || []).some((x) => x.t === c.t && (x.du > 0) === up)), `the chip ${c.text} matches a fixture change of that sign`);
    ok(Boolean(c.label) && c.label === (up ? "Raised " : "Cut ") + c.text.slice(1).trim(), `THE CHIP NAMES ITS DIRECTION IN WORDS FOR A SCREEN READER: ${c.label}`);
  }
  ok(clean.chips.length > 0, "the clean world has chips to label");
  const firstTop = GB.filings.rows[0].top;
  ok(Array.isArray(clean.chevLines) && clean.chevLines.length === firstTop.length, "the filer dialog lists every largest change of the first filer");
  clean.chevLines.forEach((l, i) => {
    ok(firstTop[i].du > 0 ? /\u25b2 raised /.test(l) : /\u25bc cut /.test(l), `THE FILER DIALOG SAYS RAISED OR CUT IN WORDS BESIDE THE ARROW: ${l}`);
    ok(l.startsWith(firstTop[i].t + " "), `the filer dialog line leads with its ticker: ${l}`);
  });
  ok(/\d+ purchases and \d+ sales over \d+ filing dates\.\s*$/m.test(clean.drillText) && !/no unit/i.test(clean.drillText), "THE INSIDER COUNTS CARRY NO PASTED DOLLAR CAVEAT");
  eq(clean.ftdHead.cols[4], "Of avg. day", "THE FAILURES COLUMN NAMES ITS DENOMINATOR AS ONE AVERAGE DAY");
  ok(/average daily volume/.test(clean.ftdHead.title || ""), `and its header title says what it is divided by (${clean.ftdHead.title})`);
  ok((clean.ftdHead.title || "").endsWith("Over 100% means more shares failed than trade on an average day."), "THE FAILURES HEADER TITLE SAYS WHAT A FIGURE OVER 100% MEANS");
  ok(!/Over 100%/.test(clean.ftdFoot), "and the foot leaves it out, so a phone keeps room for a whole row");
  ok("Over 100% means more shares failed than trade on an average day.".split(" ").length <= 14, "that clause is at most fourteen words");
  {
    const noHf = payload();
    for (const r of noHf.filings.rows) r.hf = false;
    const { ctx, page } = await openPos(browser, 1440, 820, { body: noHf });
    await view(page, "filings");
    eq(await page.locator("#posFilCardB .pos-foot").textContent(), "\u25b2 raised, \u25bc cut; dollars at the report-date price, else shares.", "with no badge drawn the filings card prints the arrow key and no legend for the badge");
    await ctx.close();
  }
  const insProbe = async (o = {}) => {
    const bad = [];
    const need = (c, m) => { if (!c && bad.length < 6) bad.push(m); };
    const read = (page) => page.evaluate(() => ({ n: document.querySelector(".pos-hrow") ? document.querySelectorAll(".pos-hrow")[0].querySelectorAll(".pos-hc").length : null, foot: (document.querySelector("#posInsCardB .pos-foot") || {}).textContent || "" }));
    const { ctx, page } = await openPos(browser, 1440, 820, o);
    await view(page, "insiders");
    const total = P.insiders.window.sessions;
    const w1 = await read(page);
    need(w1.n === total && !w1.foot.includes("strip shows"), "at 1440 the strip shows the whole window and the footer does not say it is cut: " + JSON.stringify(w1));
    need(w1.foot.startsWith("Window " + P.insiders.window.from + " to " + P.insiders.window.to + " \u00b7 " + total + " sessions"), "the footer still states the window");
    for (const [w, h] of [[1024, 768], [820, 768]]) {
      const before = w1.n;
      await page.setViewportSize({ width: w, height: h });
      await page.waitForFunction((n) => document.querySelectorAll(".pos-hrow")[0].querySelectorAll(".pos-hc").length !== n, before, { timeout: 5000 }).catch(() => {});
      await page.waitForFunction(() => { const f = document.querySelector("#posInsCardB .pos-foot"); const n = document.querySelectorAll(".pos-hrow")[0].querySelectorAll(".pos-hc").length; return f && f.textContent.includes("strip shows last " + n); }, null, { timeout: 5000 }).catch(() => {});
      const r = await read(page);
      need(r.n !== null && r.n < total && r.foot.includes("60 sessions, strip shows last " + r.n + " \u00b7"), w + ": a strip cut to " + r.n + " of " + total + " says so in the footer, and the number follows the redraw: " + r.foot.slice(0, 90));
      w1.n = r.n;
    }
    await ctx.close();
    return bad;
  };
  eq(await insProbe(), [], "THE INSIDERS FOOTER SAYS THE STRIP SHOWS FEWER SESSIONS THAN THE WINDOW ONLY WHEN IT DOES, AND FOLLOWS A RESIZE");

  const INS_KEY = "Green: more buyers than sellers. Red: more sellers. Deeper is lopsided. Hatched: no row.";
  const insReadProbe = async (o = {}) => {
    const bad = [];
    const need = (c, m) => { if (!c && bad.length < 6) bad.push(m); };
    {
      const { ctx, page } = await openPos(browser, 1440, 820, { ...o, body: GB });
      await view(page, "insiders");
      const foot = await page.evaluate(() => (document.querySelector("#posInsCardB .pos-foot") || {}).textContent || "");
      need(foot.includes(INS_KEY) && foot.startsWith("Window " + P.insiders.window.from + " to " + P.insiders.window.to) && foot.endsWith(INS_KEY), "the foot carries the colour key after the window line: " + foot.slice(-120));
      const n = await page.evaluate(() => document.querySelectorAll(".pos-hrow")[0].querySelectorAll(".pos-hc").length);
      const want = (si, ci) => { const sec = GB.insiders.sectors[si]; const d = sec.days[sec.days.length - n + ci]; return sec.s + ", " + d[0] + ": " + (d[1] === null ? "no row" : d[1] + " buyers, " + d[2] + " sellers"); };
      const cell = (ri, ci) => page.locator(".pos-hrow").nth(ri).locator(".pos-hc").nth(ci);
      need((await cell(2, 5).getAttribute("title")) === want(2, 5), "a cell carries its own reading as its title");
      need((await cell(1, 0).getAttribute("title")) === want(1, 0) && want(1, 0).endsWith("no row"), "an unread cell says no row in its title");
      await cell(2, 5).click();
      const a = await page.evaluate(() => { const sub = document.querySelector("#posInsCardB .pos-sub"); const cur = [...document.querySelectorAll(".pos-hc[data-cur]")]; const r = sub ? sub.getBoundingClientRect() : { height: 0 }; return { cur: cur.length, text: sub ? sub.textContent : "", h: r.height, title: cur[0] ? cur[0].title : null }; });
      need(a.cur === 1 && a.title === want(2, 5), "a click selects exactly the cell it hit");
      need(a.text === want(2, 5) && a.h > 0, "the reading line is visible and names the clicked cell: " + a.text + " " + a.h);
      await cell(0, 3).click();
      const b = await page.evaluate(() => ({ cur: document.querySelectorAll(".pos-hc[data-cur]").length, text: (document.querySelector("#posInsCardB .pos-sub") || {}).textContent || "" }));
      need(b.cur === 1 && b.text === want(0, 3), "a second click moves the selection and the reading");
      await ctx.close();
    }
    {
      const { ctx, page } = await openPos(browser, 390, 844, { ...o, body: GB });
      await view(page, "insiders");
      const ph = await page.evaluate(() => ({ foot: (document.querySelector("#posInsCardB .pos-foot") || {}).textContent || "", sub: document.querySelector("#posInsCardB .pos-sub") ? document.querySelector("#posInsCardB .pos-sub").offsetParent !== null : null }));
      need(ph.sub === false, "on a phone with no strip the reading line is hidden");
      need(!ph.foot.includes("Green:"), "on a phone the foot prints no colour key for a strip that is not there");
      await ctx.close();
    }
    return bad;
  };
  eq(await insReadProbe(), [], "THE INSIDERS STRIP HAS A COLOUR KEY, A TITLE ON EVERY CELL AND A VISIBLE READING THAT A CLICK MOVES, AND NONE OF IT ON A PHONE");

  const cutRead = (page) => page.evaluate(() => {
    const one = (id) => { const pane = document.getElementById(id); const rows = [...pane.querySelectorAll(".pos-trow:not(.pos-thead)")]; return { total: rows.length, shown: rows.filter((r) => !r.hidden).length, foot: pane.querySelector(".pos-foot").textContent }; };
    return { ftd: one("posFtdPane"), vol: one("posVolPane") };
  });
  const SENT = { ftd: "Failures to deliver are published with a lag of about two weeks.", vol: "Short-sale volume is not short interest; a market maker's hedge is a short sale." };
  const cutProbe = async (o = {}) => {
    const bad = [];
    const need = (c, m) => { if (!c && bad.length < 6) bad.push(m); };
    const prefix = (k, r) => "Showing " + r.shown + " of the top " + r.total + ". ";
    {
      const { ctx, page } = await openPos(browser, 1440, 820, o);
      await view(page, "short");
      const a = await cutRead(page);
      for (const [k, tot] of [["ftd", P.shorts.ftd.top.length], ["vol", P.shorts.venues.top.length]]) {
        need(a[k].total === tot && a[k].shown < tot && a[k].shown >= 1, k + ": rows are cut at 1440x820 (" + a[k].shown + " of " + a[k].total + ")");
        need(a[k].foot.startsWith(prefix(k, a[k])) && a[k].foot.includes(SENT[k]), k + ": the foot says how many rows show and keeps its sentence: " + a[k].foot.slice(0, 80));
        need((a[k].foot.match(/Showing /g) || []).length === 1, k + ": one count line only");
      }
      await page.setViewportSize({ width: 1920, height: 1080 });
      await settled(page, SHOWN);
      const b = await cutRead(page);
      for (const k of ["ftd", "vol"]) {
        need(b[k].shown > a[k].shown, k + ": more rows show at 1920x1080");
        need(b[k].foot.startsWith(prefix(k, b[k])) && (b[k].foot.match(/Showing /g) || []).length === 1, k + ": the count follows the redraw and is not stacked: " + b[k].foot.slice(0, 90));
      }
      await ctx.close();
    }
    const slice = (n) => { const x = payload(); x.shorts.ftd.top = x.shorts.ftd.top.slice(0, n); x.shorts.venues.top = x.shorts.venues.top.slice(0, n); return x; };
    {
      const { ctx, page } = await openPos(browser, 1440, 820, { ...o, body: slice(12) });
      await view(page, "short");
      const a = await cutRead(page);
      await page.setViewportSize({ width: 1920, height: 1080 });
      await settled(page, SHOWN);
      const b = await cutRead(page);
      for (const k of ["ftd", "vol"]) {
        need(a[k].shown < 12 && a[k].foot.startsWith("Showing "), k + ": twelve rows are cut at 1440x820");
        need(b[k].shown === 12 && !b[k].foot.includes("Showing") && b[k].foot === a[k].foot.replace(/^Showing \d+ of the top \d+\. /, ""), k + ": once every row shows the foot is its own sentence again: " + b[k].foot.slice(0, 80));
      }
      await ctx.close();
    }
    {
      const probe = await openPos(browser, 1440, 1080, { ...o, body: slice(12) });
      await view(probe.page, "short");
      await settled(probe.page, SHOWN);
      const reach = await probe.page.evaluate(() => {
        const foot = document.querySelector("#posVolPane .pos-foot");
        const width = (txt) => { const m = document.createElement("span"); m.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:" + getComputedStyle(foot).font; m.textContent = txt; foot.parentNode.append(m); const w = m.getBoundingClientRect().width; m.remove(); return w; };
        const base = foot.textContent;
        return [width(base), width("Showing 11 of the top 12. " + base)];
      });
      await probe.ctx.close();
      const squeeze = Math.ceil((reach[0] + reach[1]) / 2);
      need(reach[1] - reach[0] > 40, "the count line makes the foot wider than its sentence (" + reach.join(" to ") + ")");
      const narrow = cssSrc + "\n#posVolPane .pos-foot, #posFtdPane .pos-foot { max-width: " + squeeze + "px; }\n";
      const at = async (h, from) => {
        const r = await openPos(browser, 1440, h, { ...o, css: narrow, body: slice(12) });
        await view(r.page, "short");
        await settled(r.page, SHOWN);
        if (from) return r;
        const got = (await cutRead(r.page)).vol;
        await r.ctx.close();
        return got;
      };
      let lo = 820, hi = 1500;
      need((await at(lo)).shown < 12 && (await at(hi)).shown === 12, "twelve rows are cut at 1440x820 and all show at 1440x1500 with the narrow foot");
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if ((await at(mid)).shown === 12) hi = mid; else lo = mid; }
      const r = await at(hi - 150, true);
      const before = (await cutRead(r.page)).vol;
      need(before.shown < 12 && before.foot.startsWith("Showing "), "the narrow foot is cut and carries the count line two lines tall: " + before.foot.slice(0, 50));
      await r.page.setViewportSize({ width: 1440, height: hi });
      await settled(r.page, SHOWN);
      let after = (await cutRead(r.page)).vol;
      for (let i = 0; i < 40 && after.shown !== 12; i++) {
        await r.page.waitForTimeout(100);
        after = (await cutRead(r.page)).vol;
      }
      need(after.shown === 12 && !after.foot.includes("Showing"), "a resize to the least height that holds every row shows every row, measured with the plain foot: " + after.shown + " of 12, " + after.foot.slice(0, 50));
      await r.ctx.close();
    }
    {
      const { ctx, page } = await openPos(browser, 1440, 820, { ...o, body: slice(3) });
      await view(page, "short");
      const a = await cutRead(page);
      for (const k of ["ftd", "vol"]) need(a[k].shown === 3 && !a[k].foot.includes("Showing") && a[k].foot.includes(SENT[k]), k + ": three rows all show and the foot has no count line");
      await ctx.close();
    }
    return bad;
  };
  eq(await cutProbe(), [], "A SHORT-SIDE TABLE THAT HIDES ROWS SAYS HOW MANY OF THE TOP IT SHOWS, FOLLOWS A RESIZE AND LEAVES NO STALE COUNT");

  {
    const behind = async (session, now) => {
      const { ctx, page } = await openPos(browser, 1440, 820, { body: payload({ sessionDate: session }), now });
      const t = await page.evaluate(() => ({ text: document.getElementById("posStamp").textContent, stale: document.getElementById("posStamp").dataset.stale || null }));
      await ctx.close();
      return t;
    };
    const holiday = await behind("2026-11-25", "2026-11-28T03:30:00Z");
    eq(holiday.stale, null, "A PAYLOAD FROM THE WEDNESDAY BEFORE THANKSGIVING READ ON THE FRIDAY IS ONE SESSION BEHIND AND NOT STALE: " + holiday.text);
    const old = await behind("2026-11-20", "2026-11-28T03:30:00Z");
    eq([old.stale, old.text], ["1", "From the 2026-11-20 session"], "a payload four sessions behind is stale and names its session");
  }

  {
    const { ctx, page } = await openPos(browser, 1440, 820, { drillFail: true });
    await view(page, "filings");
    await page.locator("#posFilCardB .pos-cp").first().click();
    await page.waitForSelector("#posDrill[open]");
    await page.waitForSelector("#posDrillB button");
    const msg = await page.locator("#posDrillB").innerText();
    ok(/did not answer/i.test(msg) && /Retry/.test(msg), "a failed drill read says the feed did not answer and offers Retry");
    await page.locator("#posDrillB button").click();
    await page.waitForTimeout(400);
    const after = await page.locator("#posDrillB").innerText();
    ok(!/did not answer/i.test(after) && after.length > 20, "Retry asks again and the drill fills");
    await ctx.close();
  }

  for (const [w, h] of SIZES) {
    const { ctx, page } = await openPos(browser, w, h);
    for (const tab of TABS) {
      await view(page, tab);
      const text = await page.evaluate(() => document.querySelector("#pos").innerText);
      ok(!/\b(EST|EDT|ET|UTC|GMT)\b/.test(text), `${w}x${h} ${tab}: no zone but Türkiye time is named`);
      ok(!/\bnull\b|\bundefined\b|\bNaN\b|\[object/.test(text), `${w}x${h} ${tab}: no stray null, NaN or object in the text`);
      const btn = page.locator(".pos-mod:not([inert]) .fd-all:visible").first();
      if (await btn.count()) {
        await btn.click();
        await page.waitForSelector(".fd-dlg[open]");
        const g = await page.evaluate(() => {
          const d = document.querySelector(".fd-dlg[open]").getBoundingClientRect();
          const de = document.documentElement;
          return { in: d.left >= -1 && d.top >= -1 && d.right <= innerWidth + 1 && d.bottom <= innerHeight + 1, page: de.scrollHeight - innerHeight, side: de.scrollWidth - innerWidth, text: document.querySelector(".fd-dlg[open]").innerText };
        });
        eq([g.in, g.page <= 0, g.side <= 0], [true, true, true], `${w}x${h} ${tab}: the Show all dialog stays inside the screen and moves nothing`);
        ok(!/\b(EST|EDT|ET|UTC|GMT)\b/.test(g.text) && !/vendor|tape/i.test(g.text), `${w}x${h} ${tab}: and its copy is clean`);
        await page.keyboard.press("Escape");
      }
    }
    await ctx.close();
  }

  for (const w of [390, 1440]) {
    const { ctx, page } = await openPos(browser, w, w === 390 ? 844 : 820);
    await page.evaluate(AXE);
    for (const tab of TABS) {
      await view(page, tab);
      const n = await page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "rule", values: ["color-contrast", "button-name", "aria-valid-attr-value", "aria-required-children", "aria-required-parent", "label", "tabindex", "svg-img-alt", "heading-order", "link-name"] }, resultTypes: ["violations"] })).violations.map((v) => v.id + ":" + v.nodes.length));
      eq(n, [], `axe finds no violation in ${tab} at ${w}`);
    }
    await ctx.close();
  }

  {
    const { ctx, page } = await openPos(browser, 1440, 820, { context: { forcedColors: "active", reducedMotion: "reduce" } });
    await view(page, "rotation");
    const fills = await page.evaluate(() => [...document.querySelectorAll("#posRot svg rect.p, #posRot svg rect.m")].map((r) => getComputedStyle(r).fill));
    ok(fills.length > 0 && new Set(fills).size === 1, `forced colours draw every bar in one system colour: ${[...new Set(fills)]}`);
    await view(page, "insiders");
    const cell = await page.evaluate(() => { const c = document.querySelector(".pos-hc[data-t]"); return getComputedStyle(c).outlineStyle; });
    ok(cell !== "none", "and a heat cell keeps an outline of its own");
    const moving = await page.evaluate(() => [...document.querySelectorAll("#pos *")].filter((e) => { const cs = getComputedStyle(e); return parseFloat(cs.transitionDuration) > 0 || parseFloat(cs.animationDuration) > 0; }).map((e) => e.tagName + "." + e.className + ":" + getComputedStyle(e).transitionDuration + "/" + getComputedStyle(e).animationName));
    eq(moving, [], "under reduced motion nothing on the page transitions or animates");
    await ctx.close();
  }

  const Q = payload();
  Q.rotation.sectors[0].dW = null;
  Q.rotation.sectors[0].wNow = null;
  const planted = [
    ["the minus drawn as a hyphen", [["const MINUS = \"−\";", "const MINUS = \"-\";"]]],
    ["a missing change drawn as zero", [["chg.textContent = has ? shape(s.dW) + \" \" + fmtPts(s.dW, true) : DASH;", "chg.textContent = has ? shape(s.dW) + \" \" + fmtPts(s.dW, true) : \"0.00\";"]]],
    ["each bar on its own axis", [["const w = (Math.abs(s.dW) / axis) * 50;", "const w = (Math.abs(s.dW) / (Math.abs(s.dW) || 1)) * 50;"]]],
    ["the axis ignoring a fall", [["if (num(s.dW) !== null && Math.abs(s.dW) > max) max = Math.abs(s.dW);", "if (num(s.dW) !== null && s.dW > max) max = s.dW;"]]],
    ["the hero naming the smallest move", [["(Math.abs(b.dW) - Math.abs(a.dW)) || cmp(a.s, b.s)", "(Math.abs(a.dW) - Math.abs(b.dW)) || cmp(a.s, b.s)"]]],
    ["the failures cell counting every name", [["(num(x.heavy) || 0)", "(num(x.n) || 0)"]]],
  ];
  for (const [title, transforms] of planted) {
    let src = sources;
    for (const [from, to] of transforms) {
      assert.equal(src.split(from).length - 1, 1, "plant target occurs once: " + title);
      src = src.replace(from, to);
    }
    const { ctx, page } = await openPos(browser, 1440, 820, { js: src, body: Q });
    const got = await page.evaluate(() => ({
      hero: Object.fromEntries([...document.querySelectorAll("#posHero .pos-kpi")].map((k) => [k.dataset.id, k.querySelector(".v").textContent])),
      rows: [...document.querySelectorAll("#posRot .pos-row")].map((r) => ({ s: r.dataset.s, chg: r.querySelector(".chg").textContent, plus: r.querySelector("svg rect.p") && r.querySelector("svg rect.p").getAttribute("width"), minus: r.querySelector("svg rect.m") && r.querySelector("svg rect.m").getAttribute("width") })),
    }));
    const live = Q.rotation.sectors.filter((s) => s.n > 0 && s.dW !== null);
    const big = live.slice().sort((a, b) => (Math.abs(b.dW) - Math.abs(a.dW)) || (a.s < b.s ? -1 : 1))[0];
    let b = 0, s = 0;
    void b; void s;
    const axis = (() => { let max = 0; for (const x of Q.rotation.sectors) if (x.dW !== null && Math.abs(x.dW) > max) max = Math.abs(x.dW); return Math.max(0.5, Math.ceil(max * 2 - 1e-9) / 2); })();
    const heavy = Q.shorts.ftd.sectors.reduce((a, x) => a + (x.heavy || 0), 0);
    let bad = got.hero.rotation !== `${big.s} ${pts(big.dW, true)}` || got.hero.fails !== heavy + (heavy === 1 ? " name" : " names");
    for (const r of got.rows) {
      const src2 = Q.rotation.sectors.find((x) => x.s === r.s);
      if (!src2 || src2.dW === null || !src2.n) { if (r.chg !== "—") bad = true; continue; }
      if (!r.chg.endsWith(pts(src2.dW, true))) bad = true;
      const want = (Math.abs(src2.dW) / axis) * 50;
      const have = Number(String(src2.dW >= 0 ? r.plus : r.minus).replace("%", ""));
      if (!(Math.abs(have - want) < 0.01)) bad = true;
    }
    ok(bad, "PLANTED WRONG BUILD FAILS: " + title);
    await ctx.close();
  }
  const plantedMore = [
    ["colour as the only sign channel", { js: [["chg.textContent = has ? shape(s.dW) + \" \" + fmtPts(s.dW, true) : DASH;", "chg.textContent = has ? fmtPts(s.dW, true) : DASH;"]] }],
    ["a missing insider date drawn as a neutral cell", { js: [["if (b === null || s === null) return \"x\";", "if (b === null || s === null) return \"z\";"]] }],
    ["a UTC stamp", { js: [["const built = UI.F.stamp ? UI.F.stamp(Date.parse(p.generatedAt)) : null;", "const built = new Date(p.generatedAt).toISOString().slice(11, 16) + \" UTC\";"]] }],
    ["the word vendor in the info dialog", { html: [["from public filings the feed collects.", "from public filings the vendor collects."]] }],
    ["the drill not returning focus", { js: [["if (f && f.isConnected) f.focus();", "if (f && f.isConnected && document.activeElement) document.activeElement.blur();"]] }],
    ["a Filings chip in shares with a dollar sign", { js: [["shares(Math.abs(c.du)) + \" sh\";", "\"$\" + shares(Math.abs(c.du)) + \" sh\";"]] }],
    ["the venue legend dropping small segments", { js: [["...(other > 0 ? [[\"Other venues\", other]] : [])", ""]] }],
    ["the volume column headed Today", { js: [["\"Latest\", \"10 days\"", "\"Today\", \"10 days\""]] }],
    ["no date in the volume pane title", { js: [["(v && v.names ? \" \u00b7 to \" + dayText(v.asOf) : \"\")", "\"\""]] }],
    ["no HF legend", { js: [["(f.rows.some((r) => r.hf) ? \"HF: hedge fund, as the feed tags it. \" : \"\")", "\"\""]] }],
    ["no arrow key in the foot", { js: [[" + FOOT.filings);", " + \"\");"]] }],
    ["the filings key promising dollars alone", { js: [["dollars at the report-date price, else shares.\",\n    heat", "dollars at the report-date price.\",\n    heat"]] }],
    ["a chip without an aria-label", { js: [["\"aria-label\": (c.du > 0 ? \"Raised \" : \"Cut \") + c.t + \" \" + label, ", ""]] }],
    ["the filer dialog with bare arrows", { js: [["(c.du > 0 ? \"\u25b2 raised \" : \"\u25bc cut \")", "(c.du > 0 ? \"\u25b2 \" : \"\u25bc \")"]] }],
    ["the unit caveat pasted on the insider counts", { js: [["\" filing dates.\"));", "\" filing dates. \" + WHY.unit));"]] }],
    ["the failures column headed Of volume", { js: [["\"Of avg. day\", \"Notional\"]", "\"Of volume\", \"Notional\"]"]] }],
    ["the failures column header with no title", { js: [["t === \"Of avg. day\" ? { title: \"Failed shares over 30-day average daily volume. \" + FOOT.ftdOver } : null", "null"]] }],
    ["no clause on figures over 100 percent", { js: [["{ title: \"Failed shares over 30-day average daily volume. \" + FOOT.ftdOver }", "{ title: \"Failed shares over 30-day average daily volume\" }"]] }],
    ["the clause back in the foot", { js: [["FOOT.ftd));", "FOOT.ftd + \" \" + FOOT.ftdOver));"]] }],
    ["the hero failures sub on the 30-day total", { js: [["\"Failures at least 0.5% of average daily volume\", null);", "\"Failures at least 0.5% of 30-day volume\", null);"]] }],
    ["the hero rotation sub on points", { js: [["\"Change in mean book weight, pp\"", "\"Mean book weight, points\""]] }],
    ["the rotation header without its unit", { html: [["<span title=\"Percentage points of book weight\">Change, pp</span>", "<span>Change</span>"]] }],
    ["the heat reading left visually hidden", { probe: "ins", js: [["el(\"p\", \"pos-sub\", \"\", { \"aria-live\": \"polite\" })", "el(\"p\", \"visually-hidden\", \"\", { \"aria-live\": \"polite\" })"]] }],
    ["a heat cell without a title", { probe: "ins", js: [[" c.title = c.dataset.say;", ""]] }],
    ["a click that selects nothing", { probe: "ins", js: [["heat.addEventListener(\"click\", (ev) => {", "heat.addEventListener(\"clickx\", (ev) => {"]] }],
    ["the heat key missing", { probe: "ins", js: [["(heat.clientWidth ? \" \" + FOOT.heat : \"\")", "\"\""]] }],
    ["the heat key printed on a phone", { probe: "ins", js: [["(heat.clientWidth ? \" \" + FOOT.heat : \"\")", "\" \" + FOOT.heat"]] }],
    ["the cut count never written", { probe: "cut", js: [["note.textContent = (n < rows.length ? FOOT.showing.replace(\"{n}\", n).replace(\"{m}\", rows.length) + \" \" : \"\") + base;", "note.textContent = base;"]] }],
    ["the cut count naming the total", { probe: "cut", js: [[".replace(\"{n}\", n)", ".replace(\"{n}\", rows.length)"]] }],
    ["the cut measured with the last count still in the foot", { probe: "cut", js: [["      note.textContent = base;\n      let n", "      let n"]] }],
    ["the cut count stacked on each redraw", { probe: "cut", js: [["const base = note.dataset.base || (note.dataset.base = note.textContent);", "const base = note.textContent;"]] }],
    ["the cut strip not said in the footer", { js: [["      foot(body, note(shown, total));\n", ""]] }],
    ["the footer always says the strip is cut", { js: [["(shown < total ? \", strip shows last \" + shown : \"\")", "\", strip shows last \" + shown"]] }],
    ["the stage scrolling", { css: ".pos-hero { min-height: 1000px; }\n" }],
    ["the breadth tick without a title", { js: [["    bar.title = has && num(s.breadth) !== null ? FOOT.breadth : \"\";\n", ""]] }],
    ["the breadth key missing from the foot", { js: [["FOOT.rotation + \" \" + FOOT.breadth : FOOT.rotation + \" \" + FOOT.breadth", "FOOT.rotation : FOOT.rotation"]] }],
    ["stale counted in weekdays", { js: [["return list.filter((d) => d > session && d <= expected).length;", "let n = 0; for (let t = Date.parse(session + \"T00:00:00Z\") + 864e5; t <= Date.parse(expected + \"T00:00:00Z\"); t += 864e5) { const w = new Date(t).getUTCDay(); if (w !== 0 && w !== 6) n++; } return n;"]] }],
  ];
  for (const [title, kind] of plantedMore) {
    let js = sources, css, html;
    for (const [from, to] of kind.js || []) { assert.equal(js.split(from).length - 1, 1, "plant target occurs once: " + title); js = js.replace(from, to); }
    if (kind.css) css = cssSrc + kind.css;
    if (kind.html) { html = (await import("./lib/pos-world.mjs")).html(); for (const [from, to] of kind.html) { assert.equal(html.split(from).length - 1, 1, "plant target occurs once: " + title); html = html.replace(from, to); } }
    let bad = false;
    if (title === "the stage scrolling") {
      const { ctx, page } = await openPos(browser, 1024, 768, { css });
      for (const tab of TABS) { await view(page, tab); const f = await fit(page); if (f.page > 0 || f.problems.length) bad = true; }
      await ctx.close();
    } else if (title === "the cut strip not said in the footer" || title === "the footer always says the strip is cut") {
      bad = (await insProbe({ js })).length > 0;
    } else if (kind.probe === "ins") {
      bad = (await insReadProbe({ js })).length > 0;
    } else if (kind.probe === "cut") {
      bad = (await cutProbe({ js })).length > 0;
    } else if (title === "stale counted in weekdays") {
      const { ctx, page } = await openPos(browser, 1440, 820, { js, body: payload({ sessionDate: "2026-11-25" }), now: "2026-11-28T03:30:00Z" });
      if (await page.evaluate(() => Boolean(document.getElementById("posStamp").dataset.stale))) bad = true;
      await ctx.close();
    } else {
      const o = await scenario({ js, html, body: gappy() });
      if (!o.stamp.includes(trtOf(P.generatedAt) + " TRT") || /vendor/i.test(o.info) || o.heatX === 0) bad = true;
      if (!o.chg.filter((r) => r[1] !== "—").every((r) => /^[▲▼◆] /.test(r[1]))) bad = true;
      if (o.focus !== o.label) bad = true;
      if (!o.brdTitles.some((t) => t === "Breadth tick: positions raised less cut, over positions held.") || !o.rotFoot.includes("Breadth tick: positions raised less cut, over positions held.")) bad = true;
      if (o.legend.length !== six) bad = true;
      if (o.volHead.cols[2] !== "Latest" || !/ \u00b7 to \d{4}-\d{2}-\d{2}$/.test(o.volHead.title)) bad = true;
      if (o.hfFoot !== HF_FOOT) bad = true;
      for (const c of o.chips) if (!c.label || c.label !== (c.text.startsWith("\u25b2") ? "Raised " : "Cut ") + c.text.slice(1).trim()) bad = true;
      if (!o.chevLines || o.chevLines.some((l) => !/\u25b2 raised |\u25bc cut /.test(l))) bad = true;
      if (!/filing dates\.\s*$/m.test(o.drillText) || /no unit/i.test(o.drillText)) bad = true;
      if (o.ftdHead.cols[4] !== "Of avg. day" || !/average daily volume/.test(o.ftdHead.title || "")) bad = true;
      if (!(o.ftdHead.title || "").endsWith("Over 100% means more shares failed than trade on an average day.") || /Over 100%/.test(o.ftdFoot)) bad = true;
      if (o.heroSubs.fails !== "Failures at least 0.5% of average daily volume" || o.heroSubs.rotation !== "Change in mean book weight, pp") bad = true;
      if (o.rotHead[0] !== "Change, pp" || o.rotHead[1] !== "Percentage points of book weight") bad = true;
      for (const c of o.chips) if (c.title.startsWith("No price on the report date") ? c.text.includes("$") : !c.text.includes("$")) bad = true;
    }
    ok(bad, "PLANTED WRONG BUILD FAILS: " + title);
  }
} finally {
  await browser.close();
}

console.log(`✓ flows-pos-render: ${checks} assertions — the Positioning page at 1920x1080, 1440x820, 1024x768 and 390x844 in all four views with no page scroll, sideways scroll or clipped content, the hero and every rotation bar against independent computations from the payload, dashes for missing figures, the pending and failed states, the drill sheet and info dialog with focus returned, the heat strip by keyboard, no barred word or other zone, the stale stamp counted in sessions across a holiday, the drill Retry, the Show all dialogs at four sizes, only Türkiye time, axe at 390 and 1440, forced colours, reduced motion, a sheet of tokens only, and planted wrong builds, among them the unit, key, label, reading and count-line ones, that each fail`);
