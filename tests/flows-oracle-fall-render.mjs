import assert from "node:assert/strict";
import * as PAGES from "../shared/flows-pages.js";
import { BODY, open, waitOracle, settle, launch } from "./lib/oracle-world.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const FAKE_RT_FALL = `(() => {
  const U = window.FlowsUI;
  const fl = [];
  const wn = [];
  window.__fl = (c) => fl.forEach((f) => f(c));
  window.__flState = { state: "closed" };
  window.__wnState = { state: "live" };
  window.__wnRows = null;
  window.__connects = [];
  window.__closes = 0;
  window.__signals = [];
  document.addEventListener("oracle:signal", (e) => window.__signals.push(e.detail));
  window.__wn = (rows) => { window.__wnRows = rows; wn.forEach((f) => f({ rows })); };
  const rt = Object.freeze({
    on: (topic, fn) => { if (topic === "fl") fl.push(fn); return () => {}; },
    connect: (o) => {
      window.__connects.push(JSON.parse(JSON.stringify(o)));
      return { on: (t, fn) => { if (t === "wn") wn.push(fn); return () => {}; }, close: () => { window.__closes++; } };
    },
    fallAlerts: () => (window.__wnRows ? { rows: window.__wnRows.slice().sort((a, b) => b.ts - a.ts), meta: {}, fresh: window.__wnState } : null),
    fresh: (k) => (k === "wn" ? window.__wnState : window.__flState),
    quote: () => null,
  });
  window.FlowsUI = Object.freeze({ ...U, rt });
})();`;

const NOW = "2026-10-14T15:30:00Z";
const AT = Date.parse("2026-10-14T15:20:00Z");
const CK = "SYO001|c|2026-12-19";
const PK = "SYO002|p|2026-11-20";
const row = (o = {}) => ({ v: 1, id: CK, ts: AT, session: "2026-10-14", t: "SYO001", r: "c", e: "2026-12-19", s: 78, top: 74, n: 1, ct: 500, pc: 4000000, ks: 1, sw: 1, first: AT, last: AT, note: null, ...o });
const SAY = "1 call print on SYO001 for Dec 19 drew $40K, bought on the ask side. The Waterfall's rule scores the cluster 78 of 100.";
const NOTE = "One call print on SYO001 drew $40.0K, bought on the ask side; the prints alone do not show whether the buyer holds the stock.";

const docOf = () => PAGES.flowsDocument({ title: "Unusual", description: "x", active: "unusual", username: "test", body: BODY, chrome: false, scripts: ["/fx/fake-rt.js"] });
const pageOf = ({ link = true } = {}) => PAGES.oracleShell(link ? PAGES.railNav(docOf(), { waterfall: true }, "unusual") : docOf(), "on", "unusual");

const stateOf = (page) => page.evaluate(() => ({
  connects: window.__connects, signals: window.__signals.length, said: document.querySelector("#fxOracle [role=status]").textContent,
  host: document.getElementById("fxOracle").dataset.state, pill: (document.querySelector(".orc-pill-t") || {}).textContent || "",
  messages: window.FlowsUI.oracle.state().messages.filter((m) => m.kind === "fall").map((m) => ({ id: m.id, say: m.say, strength: m.strength, note: m.note })),
}));

const cardsOf = (page) => page.evaluate(() => [...document.querySelectorAll(".orc-sec[aria-label='Right now'] .orc-card[data-kind=fall]")].map((c) => ({
  kind: c.querySelector(".orc-kind").textContent, hl: c.querySelector(".orc-hl").textContent,
  note: c.querySelector(".orc-note") ? c.querySelector(".orc-note").textContent : null, noteHtml: c.querySelector(".orc-note") ? c.querySelector(".orc-note").innerHTML : "",
  by: c.querySelector(".orc-note-by") ? c.querySelector(".orc-note-by").textContent : null,
  facts: [...c.querySelectorAll(".orc-facts li")].map((li) => li.textContent), href: c.querySelector("a.orc-open").getAttribute("href"), link: c.querySelector("a.orc-open").textContent,
})));

async function battery(browser, mutate = {}) {
  const bad = [];
  const want = (c, m) => { if (!c && !bad.includes(m)) bad.push(m); };
  const w = await open(browser, { html: pageOf(), rtScript: FAKE_RT_FALL, time: NOW, mutate });
  try {
    await waitOracle(w.page);
    await settle(w.page, 400);
    const s0 = await stateOf(w.page);
    want(s0.connects.length === 1 && JSON.stringify(s0.connects[0]) === JSON.stringify({ topics: ["wn"], primary: [], quiet: true }), "join: the orb joins the strong clusters once, quietly, with no primary topic");
    await w.page.evaluate((r) => window.__wn(r), [row({ id: PK, t: "SYO002", r: "p", e: "2026-11-20", ts: AT - 5 * 60000, s: 92 })]);
    await settle(w.page, 300);
    const s1 = await stateOf(w.page);
    want(s1.signals === 0 && !s1.said.startsWith("Neuron:"), "history: a cluster that was already strong when the page opened is listed and not announced");
    want(s1.messages.length === 1 && s1.messages[0].strength === 3 && s1.host === "signal", "history: it is a signal of strength 3 at a score of 92");
    await w.page.evaluate((r) => window.__wn(r), [row({ id: PK, t: "SYO002", r: "p", e: "2026-11-20", ts: AT - 5 * 60000, s: 92 }), row()]);
    await settle(w.page, 300);
    const s2 = await stateOf(w.page);
    want(s2.signals === 1, "arrival: a newly strong cluster fires one signal");
    want(s2.said === "Neuron: " + SAY, "arrival: and is spoken once, in the rule's measured words");
    const m2 = s2.messages.find((m) => m.id === "fall:" + CK);
    want(m2 && m2.say === SAY && m2.strength === 1, "arrival: the message says what the rule measured, at strength 1 for a score of 78");
    await w.page.evaluate(() => window.FlowsUI.oracle.open());
    await settle(w.page, 500);
    let cards = await cardsOf(w.page);
    const c1 = cards.find((c) => c.hl === SAY);
    want(c1 && c1.kind === "Waterfall" && c1.note === null, "card: the card names the Waterfall and has no note before one is written");
    want(c1 && c1.href === "/flows/waterfall/#ck=" + encodeURIComponent(CK) && c1.link === "Open in the Waterfall", "card: its link opens the cluster on the Waterfall");
    want(c1 && JSON.stringify(c1.facts) === JSON.stringify(["Prints1", "Strikes1", "Score78 of 100"]), "card: the prints, strikes and score");
    await w.page.evaluate((r) => window.__wn(r), [row({ id: PK, t: "SYO002", r: "p", e: "2026-11-20", ts: AT - 5 * 60000, s: 92 }), row({ note: { by: "model", text: NOTE + " <b>x</b>", at: AT + 30000, k: 1 } })]);
    await settle(w.page, 300);
    const s3 = await stateOf(w.page);
    want(s3.signals === 1, "note: a note on a cluster already shown fires no new signal");
    cards = await cardsOf(w.page);
    const c2 = cards.find((c) => c.hl === SAY);
    want(c2 && c2.by === "Model wording · every figure printed by the site" && c2.note === c2.by + NOTE + " <b>x</b>" && !/<b>/.test(c2.noteHtml), "note: the card carries the Neuron's note, says whose wording it is, and prints it as text");
    await w.page.evaluate((r) => window.__wn(r), [row({ id: PK, t: "SYO002", r: "p", e: "2026-11-20", ts: AT - 5 * 60000, s: 92 }), row({ note: { by: "rule", text: NOTE, at: AT + 60000, k: 2 } })]);
    await settle(w.page, 300);
    cards = await cardsOf(w.page);
    const c3 = cards.find((c) => c.hl === SAY);
    want(c3 && c3.by === "Written from the rule's figures · no model", "note: a rule's note says no model wrote it");
  } finally {
    await w.close();
  }

  const bare = await open(browser, { html: pageOf({ link: false }), rtScript: FAKE_RT_FALL, time: NOW, mutate });
  try {
    await waitOracle(bare.page);
    await settle(bare.page, 400);
    want((await stateOf(bare.page)).connects.length === 0, "gate: a page with no Waterfall in its sidebar joins nothing");
  } finally {
    await bare.close();
  }

  const off = await open(browser, { html: pageOf(), rtScript: FAKE_RT_FALL, time: NOW, mutate, cookies: [{ name: "fn_oracle", value: "off", path: "/flows" }] });
  try {
    await waitOracle(off.page).catch(() => {});
    await settle(off.page, 400);
    want((await off.page.evaluate(() => window.__connects.length)) === 0, "gate: a reader who hid the Neuron joins nothing");
  } finally {
    await off.close();
  }
  return bad;
}

const PLANTS = [
  { id: "loud-subscription", file: "flows-oracle.js", from: "{ topics: [\"wn\"], primary: [], quiet: true }", to: "{ topics: [\"wn\"] }", why: "join" },
  { id: "history-announced", file: "flows-oracle.js", from: "if (held === undefined && S.fallPrimed) fresh.push(m);", to: "if (held === undefined) fresh.push(m);", why: "history" },
  { id: "note-announced-again", file: "flows-oracle.js", from: "if (held === undefined && S.fallPrimed) fresh.push(m);", to: "if (S.fallPrimed) fresh.push(m);", why: "note" },
  { id: "card-links-the-ticker", file: "flows-oracle.js", from: "var link = m.kind === \"fall\" && m.ck", to: "var link = false", why: "card" },
  { id: "note-left-off-the-card", file: "flows-oracle.js", from: "m.note ? h(\"p\", { class: \"orc-note\"", to: "false ? h(\"p\", { class: \"orc-note\"", why: "note" },
  { id: "every-note-the-model", file: "flows-oracle.js", from: "by: a.note.by === \"model\" ? \"model\" : \"rule\"", to: "by: \"model\"", why: "note" },
  { id: "joined-without-the-waterfall", file: "flows-oracle.js", from: "function fallOpen() { return !!document.querySelector('a[href=\"/flows/waterfall/\"]'); }", to: "function fallOpen() { return true; }", why: "gate" },
  { id: "joined-while-hidden", file: "flows-oracle.js", from: "if (S.fallRt || S.pref === \"off\" ||", to: "if (S.fallRt ||", why: "gate" },
  { id: "strength-flat", file: "flows-oracle.js", from: "strength: a.s >= 90 ? 3 : a.s >= 80 ? 2 : 1", to: "strength: 1", why: "history" },
  { id: "wording-of-another-kind", file: "flows-oracle-core.js", from: "\", bought on the ask side. The Waterfall's rule scores the cluster \"", to: "\", on the ask side. The Waterfall's rule scores the cluster \"", why: "arrival" },
];

const browser = await launch();
try {
  const good = await battery(browser);
  assert.deepEqual(good, [], "THE SHIPPED ORB catches a strong Waterfall cluster: it joins quietly where the Waterfall is open, lists what was already strong without announcing it, signals and speaks a new one once, links its card to the cluster, adds the Neuron's note with whose wording it is, and joins nothing where the Waterfall is closed or the Neuron hidden");
  checks++;
  for (const p of PLANTS) {
    const mutate = { [p.file]: (src) => {
      const n = src.split(p.from).length - 1;
      if (n !== 1) throw new Error(`planted build ${p.id} matched ${n} times`);
      return src.replace(p.from, () => p.to);
    } };
    const got = await battery(browser, mutate);
    ok(got.some((m) => m.startsWith(p.why + ":")), `PLANTED WRONG BUILD ${p.id} is caught by the ${p.why} probe (failed: ${got.join(" | ") || "none"})`);
  }
} finally {
  await browser.close();
}

console.log(`✓ flows-oracle-fall-render: ${checks} checks — the Neuron's orb on a Flows page with the Waterfall open: one quiet join of the strong clusters, a cluster already strong listed and not announced, a new one signalled and spoken once in the rule's measured words, its card linking to the cluster on the Waterfall with prints, strikes and score, the Neuron's note added with whose wording it is and printed as text, nothing joined where the Waterfall is closed or the Neuron hidden, and ${PLANTS.length} planted wrong builds that each fail`);
