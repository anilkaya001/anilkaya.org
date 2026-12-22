import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { DEFS, LOCAL, PLACES } from "../shared/flows-define.js";
import { census } from "./lib/define-census.mjs";

const FILE = new URL("./fixtures-define-pages.json", import.meta.url), WRITE = process.argv.includes("--write");
const PAGES = ["overview", "long", "watch", "market", "network", "now", "events", "moves", "positioning", "ticker", "ledger", "flowlab", "macro"];
const SECTORS = /\b(?:technology|financial services|financials|healthcare|health care|consumer cyclical|cyclicals?|consumer defensive|defensives?|communications?(?: services)?|industrials|energy|utilities|real estate|basic materials|materials|index funds|other names|other|gold|silver|copper)\b/gi;
const plain = (s) => String(s || "").replace(/\bSY[A-Z]\w*|\bGONE\d\b/g, "T").replace(SECTORS, "S").replace(/\b(?!NOPE|RV|IV|DTE|TRT|EPS|FDA|USD|XNAS|XBOX|XISX|XPHL|XCBO)[A-Z]{3,5}\b/g, "T").replace(/[+\u2212-]?\$?\d[\d,.]*/g, "#").replace(/\s+/g, " ").trim().slice(0, 48);
const nameOf = (r) => (r.by === "column" ? "column " + plain(r.label) : r.by === "place" ? "place " + r.label : (r.by + " " + r.at.split(" ").slice(-1)[0] + " " + plain(r.label)).trim());

export function tableOf(rows) {
  const out = {};
  for (const r of rows) { const n = nameOf(r); (out[n] ??= new Set()).add(r.k); }
  return Object.fromEntries(Object.entries(out).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([n, s]) => [n, s.size === 1 ? [...s][0] : [...s].map(String).sort().join("|")]));
}

export function differences(page, got, want) {
  const out = [];
  for (const [n, k] of Object.entries(got)) if (!Object.hasOwn(want, n)) out.push(page + ": " + n + " is new here and is read as " + k + ": review it"); else if (want[n] !== k) out.push(page + ": " + n + " was " + want[n] + " and is read as " + k);
  for (const n of Object.keys(want)) if (!Object.hasOwn(got, n)) out.push(page + ": " + n + " is gone");
  return out;
}

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
let checks = 0;
try {
  const held = WRITE ? {} : JSON.parse(readFileSync(FILE, "utf8")), all = {}, lit = {}, only = process.env.ONLY ? process.env.ONLY.split(",") : PAGES;
  for (const id of only) {
    const { rows, errors } = await census(browser, id);
    assert.deepEqual(errors, [], id + " prints figures and throws nothing");
    all[id] = tableOf(rows);
    lit[id] = [rows.filter((r) => r.k).length, rows.length];
    checks += 2;
    if (!WRITE) assert.deepEqual(differences(id, all[id], held[id]), [], "EVERY FIGURE OF " + id.toUpperCase() + " IS LIT UNDER THE REVIEWED NAME, OR NOT LIT");
    for (const [n, k] of Object.entries(all[id])) assert.ok(k === null || Object.hasOwn(DEFS, k), id + ": " + n + " has one meaning (" + k + ")");
  }
  if (WRITE) { writeFileSync(FILE, JSON.stringify(all, null, 1) + "\n"); console.log("wrote the names of " + Object.keys(all).length + " pages: " + Object.entries(lit).map(([k, [a, b]]) => k + " " + a + " of " + b).join(", ")); process.exitCode = 0; }
  else {
    const M = "/assets/js/flows-bar-define.js", K = "/assets/js/flows-define.bundle.js";
    const PLANTS = [
      ["moves", "a label two boxes away", { [M]: [["if (!node || !figures(n, 1).length) return none(p, t);", ""]] }],
      ["market", "a column's name left unread", { [M]: [["return LETTER.test(label) ? { k: named(el, label), box: cell, label } : null;", "return null;"]] }],
      ["long", "a page's own words left out", { [M]: [["kit.keyOfLabel(text, (q) => Boolean(el.closest(q)))", "kit.keyOfLabel(text)"]] }],
      ["ticker", "a note read as the label", { [M]: [["|| NOTE.test(t)", ""]] }],
      ["moves", "a new figure nobody reviewed", { "/assets/js/flows-moves.js": [["\"Implied days\"", "\"Priced days\""]] }],
    ];
    const run = process.env.ONLY ? PLANTS.filter((x) => only.includes(x[0])) : PLANTS;
    for (const [id, what, patch] of run) {
      const { rows } = await census(browser, id, { patch }), bad = differences(id, tableOf(rows), held[id]);
      if (process.env.LIST) console.log("  " + what + " -> " + (bad[0] || "NOT CAUGHT").slice(0, 170));
      assert.ok(bad.length > 0, "PLANTED: " + what + " must fail on " + id);
      checks++;
    }
    console.log("\u2713 flows-define-pages: " + checks + " checks; " + Object.entries(lit).map(([k, [a, b]]) => k + " " + a + "/" + b).join(", ") + " figures lit, each under a reviewed name; " + run.length + " planted wrong builds fail");
  }
  assert.ok(PLACES.length > 0 && LOCAL.length > 0);
} finally { await browser.close(); }
