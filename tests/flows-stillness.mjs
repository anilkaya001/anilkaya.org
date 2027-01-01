import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import { openShell, pageOf, ROUTES } from "./lib/shell-world.mjs";

const LUX = "/assets/css/flows-lux.css";
const FIGURES = '  font-feature-settings: "tnum";\n';
const RESERVE = '.flows-body[data-lux="1"] .fx-bar #fxFresh { min-width: 124px; justify-content: flex-end; }';
const PHONE_RESERVE = '.flows-body[data-lux="1"] .fx-bar #fxFresh { min-width: 70px; }';
const DOT_RESERVE = '.flows-body[data-lux="1"] .fx-bar #fxFresh { min-width: 44px; }';
const HEADED = [["ticker", "/flows/ticker/?t=NVDA"], ["market", "/flows/market/"], ["home", "/flows/"], ["board", "/flows/long/"]];
const LABELS = [
  ["live", "Live"], ["stale", "Stale"], ["fresh", "Fresh · 5 s"], ["fresh", "Fresh · 58 s"], ["fresh", "Fresh · 12 min"], ["fresh", "Fresh · 23 h"],
  ["fresh", "Today"], ["closed", "Closed · May 28"], ["closed", "Closed · Sep 30"], ["open", "May 28"],
];

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

const swapped = (cap) => {
  const nodes = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n && nodes.length < cap; n = walk.nextNode()) if (/\d/.test(n.textContent) && n.parentElement && !n.parentElement.closest("script, style, template, noscript")) nodes.push(n);
  const out = [], width = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().width; };
  let measured = 0;
  for (const n of nodes) {
    const was = n.textContent;
    n.textContent = was.replace(/\d/g, "1");
    const a = width(n);
    n.textContent = was.replace(/\d/g, "8");
    const b = width(n);
    n.textContent = was;
    if (!a && !b) continue;
    measured++;
    if (Math.abs(a - b) > 0.6) {
      const el = n.parentElement;
      out.push(el.tagName.toLowerCase() + "." + (el.getAttribute("class") || "").split(" ")[0] + " " + was.trim().slice(0, 24) + " " + (b - a).toFixed(1));
    }
  }
  return { measured, out };
};

const header = (labels) => {
  const bar = document.getElementById("fxBar"), chip = document.getElementById("fxFresh"), text = chip.querySelector(".fx-fresh-l");
  const half = (v) => Math.round(v * 2) / 2;
  const rest = () => JSON.stringify([...bar.children].filter((e) => e !== chip && e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.className, half(r.x), half(r.width)]; }));
  const set = ([state, label]) => { chip.dataset.state = state; text.textContent = label; text.setAttribute("data-short", label.split(" · ").pop()); };
  set(labels[0]);
  const base = rest(), moved = [];
  for (const l of labels) {
    set(l);
    const now = rest();
    if (now !== base) moved.push(l[1] + " " + now);
  }
  return { base, moved, width: chip.getBoundingClientRect().width };
};

const ROOM = { m: 72, k: 48, t: 72 };
const TABLET = "(max-width: 599.98px), (min-width: 900px) and (max-width: 1199.98px) {\n  .flows-body[data-lux=\"1\"] .fx-bar #fxFresh";
const PHONE_ONLY = "(max-width: 599.98px) {\n  .flows-body[data-lux=\"1\"] .fx-bar #fxFresh";
const browser = await launch();

const withShell = async (url, opts, fn) => {
  const { ctx, page, errors } = await openShell(browser, url, opts);
  try { return await fn(page, errors); } finally { await ctx.close(); }
};

const served = async () => {
  const pages = [], refused = [];
  for (const r of ROUTES) {
    if (r.id === "login") continue;
    const got = await pageOf(r.url, { user: "member.alpha" }).catch(() => null);
    if (got && got.status === 200) pages.push(r);
    else refused.push(r.id);
  }
  return { pages, refused };
};
const SERVED = await served();

const figureFailures = async (patch, list = SERVED.pages) => {
  const bad = [];
  let pages = 0, measured = 0;
  for (const r of list) {
    await withShell(r.url, { patch }, async (page) => {
      if (!(await page.evaluate(() => document.body.dataset.lux === "1"))) return;
      pages++;
      await page.evaluate(() => document.fonts.ready);
      const got = await page.evaluate(swapped, 600);
      measured += got.measured;
      for (const f of got.out.slice(0, 3)) bad.push(r.id + " " + f);
    });
  }
  return { pages, measured, bad };
};

const roomFailures = async (patch, sizes) => {
  const bad = [];
  for (const size of sizes) {
    for (const [name, url] of HEADED) {
      await withShell(url, { size, patch }, async (page) => {
        await page.evaluate(() => document.fonts.ready);
        const got = await page.evaluate(header, LABELS);
        if (got.width > ROOM[size]) bad.push(name + " " + size + " " + got.width);
      });
    }
  }
  return bad;
};

const headerFailures = async (patch, sizes) => {
  const bad = [];
  let pages = 0;
  for (const size of sizes) {
    for (const [name, url] of HEADED) {
      await withShell(url, { size, patch }, async (page) => {
        await page.evaluate(() => document.fonts.ready);
        const got = await page.evaluate(header, LABELS);
        pages++;
        for (const f of got.moved.slice(0, 1)) bad.push(name + " " + size + " " + f);
      });
    }
  }
  return { pages, bad };
};

{
  ok(JSON.stringify(SERVED.refused) === JSON.stringify(["work", "status"]), "only the owner's two pages are refused to a member: " + SERVED.refused.join(", "));
  const f = await figureFailures(null);
  ok(f.pages >= 12, `the figure check reads ${f.pages} pages of the design`);
  ok(f.measured >= 200, `and measures ${f.measured} pieces of text with a digit`);
  ok(f.bad.length === 0, "a figure keeps its width when its digits change: " + f.bad.slice(0, 6).join(" | "));
  const h = await headerFailures(null, ["d", "w", "m", "t"]);
  ok(h.pages === 16, `the header check reads ${h.pages} headers`);
  ok(h.bad.length === 0, "no neighbour of the freshness pill moves, whatever it says: " + h.bad.slice(0, 3).join(" | "));
  const r = await roomFailures(null, ["m", "k", "t"]);
  ok(r.length === 0, "and where the words are short the reserve is only as wide as the words, or the dot, need: " + r.slice(0, 3).join(" | "));
}

{
  const plain = { [LUX]: [[FIGURES, ""]] };
  ok((await figureFailures(plain, SERVED.pages.filter((r) => r.id === "ticker" || r.id === "market"))).bad.length > 0, "a face without tabular figures lets digits change a width");
  ok((await headerFailures({ [LUX]: [[RESERVE, ""]] }, ["d"])).bad.length > 0, "a pill without its reserve moves its neighbours on a desk");
  ok((await roomFailures({ [LUX]: [[PHONE_RESERVE, ""]] }, ["m"])).length > 0, "a phone does not keep the desk's reserve");
  ok((await roomFailures({ [LUX]: [[DOT_RESERVE, ""]] }, ["k"])).length > 0, "and a narrow phone keeps only its dot's");
  ok((await roomFailures({ [LUX]: [[TABLET, PHONE_ONLY]] }, ["t"])).length > 0, "a small desk with short words does not keep the wide reserve");
}

await browser.close();
console.log(`flows-stillness: ${checks} checks passed`);
