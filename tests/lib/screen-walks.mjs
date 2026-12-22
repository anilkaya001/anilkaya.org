import fs from "node:fs";
import path from "node:path";
import { boot, Ev } from "./page-dom.mjs";
import { ORIGIN, ROOT, freshHeaders, pageHTML, worldOf } from "./screen-page.mjs";
import { LEAN, LIVE, OPEN, TRUTH, WORDY, WORLD, cellText, filtersOf, findingsOf, middleText, namesOf, outUndated, place, said, sinceText } from "./screen-scenarios.mjs";
import { answer, compareBy, nearly, placeIn } from "./screen-oracle.mjs";
import { drawer } from "./screen-world.mjs";
import { printFilter, printQuery } from "../../shared/flows-screen-query.js";
import { NAMED_SCREENS } from "../../shared/flows-screen-named.js";
import { MEASURES } from "../../shared/flows-screen-measures.js";
import { openScreen } from "../../shared/flows-screen.js";

const U = TRUTH.u, N = U.n, CAP = [{ k: "mcap", d: -1 }], DASH = "\u2014";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const reads = new Map();
const source = (f) => { if (!reads.has(f)) { const p = path.join(ROOT, f); reads.set(f, fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null); } return reads.get(f); };

export const patience = { ms: 6000 };
let open = null;
export const failedSoFar = () => (open ? open.bad : []);
export const closeAll = () => { for (const p of pages.splice(0)) p.end(); };
const pages = [];
process.on("unhandledRejection", (e) => { const p = pages.at(-1); if (!p) throw e; p.errors.push(String((e && e.stack) || e)); });
const book = () => {
  const bad = [], count = { n: 0 }, must = (c, m) => { count.n++; if (!c) bad.push(m); return Boolean(c); };
  const same = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); return must(x === y, `${m}: ${String(x).slice(0, 220)} is not ${String(y).slice(0, 220)}`); };
  return (open = { bad, count, must, same });
};

export async function openPage({ files = {} } = {}, { size = [1440, 900], hash = "", cookie = "", answers = {}, touch = false, env = {}, world = WORLD, settle = true, plot = [440, 380] } = {}) {
  const phone = size[0] < 900, desk = size[0] >= 1200, seen = {};
  const layout = (e) => {
    if (e.closest("#fxPop")) return [500, 400, 300, 300];
    if (e.closest("#scSide") && !desk) return [0, 0, 0, 0];
    if (e.closest("#scRail") && phone) return [0, 0, 0, 0];
    if (e.id === "scRows") return [330, 160, phone ? size[0] : desk ? size[0] - 820 : 700, phone ? 560 : 700];
    if (e.classList.contains("sc-plot") || e.id === "scMapC") return [990, 120, ...plot];
    if (e.classList.contains("sc-h")) return [180, 200, 130, 26];
    return [0, 0, 100, 24];
  };
  const body = (b, headers) => () => ({ body: b, headers });
  const table = {
    "/api/flows/universe": body(world.u), "/api/flows/universe-x": body(world.x), "/api/flows/universe-prev": body(world.prev), "/api/flows/names": body(world.names), "/api/flows/relations": body(world.rel),
    "/api/flows/lk": () => ({ body: world.strips, headers: freshHeaders("live") }), "/api/flows/now": () => ({ body: { serverNow: Date.now(), phase: { phase: "closed", endsAt: null }, keys: {} } }),
    "/api/flows/meta": body({ status: "ok", sessionDate: world.u.sessionDate, generatedAt: world.u.generatedAt }), ...answers,
  };
  const p = boot({
    html: await pageHTML(env), url: `${ORIGIN}/flows/screen/${hash ? "#" + hash : ""}`, size, touch, cookie, layout, styles: { "--row": phone ? "52px" : "28px" },
    files: (f) => (Object.hasOwn(files, f) ? files[f] : source(f)),
    answers: async (u) => { const at = u.pathname; seen[at] = (seen[at] || 0) + 1; return table[at] ? table[at](u, seen[at]) : { status: 404, body: {} }; },
  });
  pages.push(p);
  p.txt = (s) => { const e = p.$(s); return e ? e.textContent : null; };
  p.count = () => p.txt("#scCount").replace(/\s+/g, " ").trim();
  p.hash = () => { try { return decodeURIComponent(p.location.hash.replace(/\+/g, " ")); } catch { return p.location.hash; } };
  p.chips = () => p.$$(".sc-chip").map((c) => ({ text: c.querySelector(".sc-ct").firstChild.data, more: c.querySelector("small").textContent, draft: c.hasAttribute("data-draft"), off: c.hasAttribute("data-off") }));
  p.said = () => p.txt("#scSaid");
  p.words = () => p.$("#scQ").value;
  p.since = () => (p.$("#scSince").hidden ? null : p.txt("#scSince"));
  p.heads = () => p.$$("#scHead th").map((t) => { const b = t.querySelector("[data-k]"); return b ? b.dataset.k : "live"; });
  p.head = (k) => { const b = p.$(`#scHead [data-k="${k}"]`); return b ? b.firstChild.textContent : null; };
  p.rows = () => p.$$("#scRows tr").filter((r) => r._i >= 0).sort((a, b) => a._at - b._at).map((r) => ({ t: r.querySelector(".sc-tk").textContent, cells: Object.fromEntries(r.children.filter((c) => c.dataset.k).map((c) => [c.dataset.k, c.textContent])), p: Object.fromEntries(r.children.filter((c) => c.dataset.k).map((c) => [c.dataset.k, Number(c.style.getPropertyValue("--p"))])), tone: Object.fromEntries(r.children.filter((c) => c.dataset.k).map((c) => [c.dataset.k, c.dataset.tone || ""])), nm: (r.querySelector(".c-nm, .sc-co") || { textContent: "" }).textContent }));
  p.names = (n = 12) => p.rows().slice(0, n).map((r) => r.t);
  p.peek = () => p.txt("#scPkT");
  p.type = (t) => { const q = p.$("#scQ"); q.focus(); q.value = t; q.dispatchEvent(new Ev("input", { bubbles: true })); };
  p.key = (key, s = "#scQ", o = {}) => (p.$(s) || p.doc.body).dispatchEvent(new Ev("keydown", { key, bubbles: true, ...o }));
  p.press = (s) => { const e = typeof s === "string" ? p.$(s) : s; if (!e) throw new Error("nothing at " + s); const r = e.getBoundingClientRect(); e.dispatchEvent(new Ev("pointerdown", { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); e.click(); };
  p.item = (words) => p.$$("#fxPop .sc-row").find((r) => r.querySelector("b").textContent === words || r.textContent.includes(words));
  p.until = async (f, m, b) => { for (let at = Date.now(); Date.now() - at < patience.ms; await wait(6)) { let ok = false; try { ok = f(); } catch { ok = false; } if (ok) return true; } b.bad.push("never came: " + m); return false; };
  p.still = async () => { for (let at = Date.now(), calm = 0; calm < 3 && Date.now() - at < patience.ms; await wait(3)) calm = p.idle() ? calm + 1 : 0; };
  p.go = async (text, b) => { p.location.hash = "q=" + encodeURIComponent(text); await p.until(() => p.count() === counted(text), `the count of ${text}`, b); };
  p.asks = (at) => p.asked.filter((x) => x.split("?")[0] === "/api/flows/" + at).length;
  if (settle) for (let at = Date.now(); Date.now() - at < patience.ms; await wait(6)) if (p.$("#sc").dataset.state !== "loading" && p.asks("lk") && p.$$('.sc-m[data-late="wait"]').length === 0 && p.asked.filter((x) => /relations/.test(x)).length) break;
  await wait(30);
  return p;
}
const counted = (text, truth = TRUTH) => { const f = filtersOf(text); return f.length ? `${namesOf(text, CAP, truth).length} of ${truth.u.n} names` : `${truth.u.n} names`; };
const spoken = (p) => { const bad = []; for (const e of p.$$("#sc *, #fxPop *")) for (const c of e.childNodes) if (c.nodeType === 3 && /\b(?:null|undefined|NaN)\b|\[object/.test(c.data)) bad.push(e.className + ": " + c.data.slice(0, 40)); return bad; };
const finish = (b, p) => { b.same(p.errors.map((x) => String(x).split("\n").slice(0, 2).join(" ").slice(0, 160)), [], "no error"); b.same(spoken(p), [], "no null, undefined or NaN is written"); p.end(); return b; };
const J = (body, status = 200, headers = {}) => ({ status, body, headers });

async function rest(o) {
  const b = book(), p = await openPage(o, { size: [2560, 1440] }), want = namesOf("");
  b.same([p.count(), p.hash(), p.since(), p.chips()], [`${N} names`, "", null, []], "at rest every name is counted and nothing else is said");
  b.same(p.names(20), want.slice(0, 20), "the largest names lead");
  b.must(p.rows().length < 60, `only the rows near the view are written: ${p.rows().length}`);
  for (const r of p.rows().slice(0, 14)) {
    const i = U.t.indexOf(r.t), v = TRUTH.cells.chg[i];
    for (const [k, text] of Object.entries(r.cells)) b.same(text, cellText(k, TRUTH.cells[k][i]), `${r.t} prints its ${k}`);
    for (const [k, at] of Object.entries(r.p)) if (TRUTH.cells[k][i] !== null) b.must(Math.abs(at - placeIn(TRUTH.cells[k], TRUTH.cells[k][i])) < 0.00051, `${r.t}'s ${k} line is its place, not ${at}`);
    b.same(r.tone.chg, v > 0 ? "up" : v < 0 ? "down" : "", `${r.t}'s day has the tone of its sign`);
  }
  b.same(p.heads().filter((k) => !["nm", "sec", "live"].includes(k)).slice(0, 7), ["t", "iv30", "ivp", "vrp", "tilt", "chg", "mcap"], "the columns lead with volatility, then the tilt, the day and the size");
  b.same(p.head("chg"), "Day, Aug 24", "the day's column names its session");
  b.same(p.$$(".sc-m").filter((m) => !m.hidden).map((m) => m.dataset.k), OPEN.map((m) => m.k), "the rail shows every measure the two tables hold, group by group");
  b.same(p.$$('.sc-m [role="slider"]').filter((t) => !t.closest(".sc-m").hidden).map((t) => [t.getAttribute("aria-label"), t.getAttribute("aria-valuetext")]), OPEN.flatMap((m) => [[`${m.label}, from`, "no lower limit"], [`${m.label}, to`, "no upper limit"]]), "each histogram is two sliders with names and words");
  b.same(p.$$("#scPeek .sc-scr").map((x) => [x.querySelector("span").textContent, x.querySelector("em").textContent, x.title]), NAMED_SCREENS.map((s) => [s.name, String(namesOf(s.q).length), s.q]), "the pane lists the named screens with their counts");
  b.same(p.$$("#scPeek .sc-rest .sc-ld").map((x) => x.children.map((y) => y.textContent)), NAMED_SCREENS.map((s) => namesOf(s.q, s.sort.split(",").map((x) => ({ k: x.split(":")[0], d: Number(x.split(":")[1]) }))).slice(0, 9)).filter((x) => x.length), "a wide pane names who leads each screen, in the screen's own order");
  b.same([p.asks("universe-prev"), p.asks("universe-x"), p.asks("universe"), p.asks("relations")], [0, 1, 1, 1], "the night before is not read, and the other tables once each");
  b.must(/names, IV percentile along the foot and IV less realised up the side/.test(p.$("#scMapC").getAttribute("aria-label") || ""), "the scatter stands at rest, with nothing pressed");
  await wait(2300);
  b.same(p.asks("universe-prev"), 0, "and the night before is still not read after a rest");
  return finish(b, p);
}

async function words(o) {
  const b = book(), p = await openPage(o), text = "IV percentile under 40, No report within 21 sessions, Energy or Technology or Utilities", undated = outUndated(text);
  p.key("/", "body");
  b.same([p.doc.activeElement.id, p.$$("#scSug li").map((l) => l.firstChild.textContent)], ["scQ", NAMED_SCREENS.map((s) => s.q)], "the slash key goes to the words, and an empty box offers the named screens' own");
  p.type("iv percentile under 40, no report in 21, energy or tech or utilities");
  await p.still();
  b.same([p.chips().map((c) => [c.text, c.draft]), p.count(), p.hash()], [filtersOf(text).map((f) => [printFilter(f), true]), counted(text), ""], "words show as drafts, the count previews them and the address waits");
  p.key("Enter");
  await p.still();
  b.same([p.words(), p.chips().map((c) => [c.text, c.draft]), p.hash()], ["", filtersOf(text).map((f) => [printFilter(f), false]), "#q=" + text], "Enter keeps them");
  b.must(p.heads().includes("mcap"), `the column the list is sorted by is always there: ${p.heads()}`);
  b.must(undated > 0 && p.chips()[1].more.endsWith(`, ${undated} undated`), `the chip says how many of the names it leaves out have no date: ${p.chips()[1].more}, for ${undated}`);
  const others = answer(TRUTH, filtersOf(text)).others.map((x) => x.length), n = namesOf(text).length;
  p.chips().forEach((c, i) => b.must(c.more.startsWith(others[i] > n ? `+${others[i] - n}` : ""), `the chip says how many more pass without it: ${c.more}, for ${others[i] - n}`));
  p.type("banana, si over 2");
  p.key("Enter");
  await p.still();
  b.same([p.words(), p.said(), p.chips().length, p.count()], ["banana", "\u201cbanana\u201d is not understood.", 4, counted(text + ", short interest over 2%")], "what it does not know is named and left in the box, and the rest applies");
  p.key("Escape");
  for (const [odd, say] of [["volatility under 30", "Say 30-day IV or realised volatility."], ["volume over 2x", "Say relative volume or option volume."], ["not dealers short gamma", "Not works with sectors only, such as not tech."]]) {
    p.type(odd);
    await p.still();
    b.same(p.chips().filter((c) => c.draft), [], `${odd}: a clause it cannot read whole sets nothing while it is typed`);
    p.key("Enter");
    await p.still();
    b.must(p.chips().length === 4 && p.said().startsWith("\u201c") && p.said().endsWith(say) && p.words() === odd, `nor after Enter, and it says so: ${p.said()}, ${p.words()}`);
    for (let i = 0; i < 2 && p.words(); i++) p.key("Escape");
  }
  p.type("iv p");
  await p.still();
  b.must(p.$$("#scSug li").some((l) => /IV percentile/i.test(l.textContent)) && p.said() === "", `an unfinished word is completed and not called unknown: ${p.said()}`);
  p.key("Escape");
  p.key("Escape");
  const firm = WORLD.names.nm.find((x) => /^Quill /.test(x)).slice(0, 8), called = U.t.filter((t, i) => WORLD.names.nm[i].startsWith(firm));
  p.type(firm.toLowerCase());
  await p.still();
  b.same(p.$$("#scSug li").map((l) => l.firstChild.textContent), called.slice(0, 3), "a company is found by its name");
  p.key("Enter");
  await p.until(() => p.peek() === called[0], "the quick look of a typed company", b);
  p.press('.sc-chip[data-id="ivp"] .sc-ct');
  await p.still();
  b.same([p.words(), p.chips().filter((c) => c.draft).length], ["IV percentile under 40", 1], "a chip opens in words to be changed");
  for (let i = 0; i < 2 && p.words(); i++) p.key("Escape");
  await p.still();
  b.must(p.chips().some((c) => c.text === "IV percentile under 40" && !c.draft) && p.words() === "", "Escape gives up the change and the chip stands as it stood");
  p.press(".sc-clear");
  await p.still();
  b.same([p.count(), p.doc.activeElement.id, p.hash()], [`${N} names`, "scQ", ""], "Clear removes every filter and leaves the box ready");
  p.type("rsi over 50");
  p.key("Enter");
  await p.still();
  p.$(".sc-chip .sc-cx").focus();
  p.press(".sc-chip .sc-cx");
  await p.still();
  b.same([p.count(), p.doc.activeElement.id], [`${N} names`, "scQ"], "the last filter's cross gives the focus to the box");
  p.type("change over 900%");
  p.key("Enter");
  await p.still();
  b.same(p.count(), `0 of ${N} names`, "a filter no name passes");
  p.$("#scNone button").focus();
  p.press("#scNone button");
  await p.still();
  b.same([p.count(), p.doc.activeElement.id], [`${N} names`, "scT"], "the way back offered in its place gives the focus to the names");
  p.type("bottom 10 by iv percentile");
  p.key("Enter");
  await p.still();
  const tied = namesOf("Bottom 10 by IV percentile").length;
  b.same([p.count(), p.chips()[0].text], [`${tied} of ${N} names`, tied > 10 ? `Bottom 10 by IV percentile, ${tied} with ties` : "Bottom 10 by IV percentile"], "a rank that ends in a tie says how many it holds");
  b.same([p.hash().split("&")[1], p.names(8)], ["sort=ivp:1", namesOf("Bottom 10 by IV percentile", [{ k: "ivp", d: 1 }]).slice(0, 8)], "and its names stand in the order it ranks them by");
  p.press(".sc-clear");
  p.press('#scHead [data-k="vrp"]');
  p.type("top 5 gainers");
  p.key("Enter");
  await p.still();
  b.same(p.names(5), namesOf(p.chips()[0].text.replace(/, .*$/, ""), [{ k: "vrp", d: -1 }]).slice(0, 5), "an order the reader chose stays");
  p.press(".sc-clear");
  await p.still();
  const amber = [], kind = () => p.$("#scSaid").dataset.kind;
  for (const q of ["short interest over 5%, energy or tech", "top 5 losers, no report in 21", "moved more than 2 typical days"]) for (let i = 1; i <= q.length; i++) { p.type(q.slice(0, i)); if (kind() === "bad") amber.push(q.slice(0, i)); }
  b.same(amber, [], "no part of a right sentence is called wrong while it is being typed");
  p.type("short interest ov, energy");
  b.same([kind(), p.said().startsWith("\u201cov\u201d is not understood.") || p.said().startsWith("\u201cshort interest ov\u201d is not understood.")], ["bad", true], "a word left unfinished behind the next one is named");
  return finish(b, p);
}

async function doors(o) {
  const b = book(), text = "IV percentile under 60, Energy or Technology";
  let release = null;
  const early = await openPage(o, { settle: false, answers: { "/api/flows/universe": () => new Promise((done) => { release = () => done(J(WORLD.u)); }) } });
  early.type("iv percentile under 60, energy or tech");
  await early.until(() => release, "the question for the universe", b);
  release();
  await early.until(() => early.count() === counted(text), "the names of words typed while the page loaded", b);
  b.same([early.words(), early.chips().map((c) => c.draft)], ["iv percentile under 60, energy or tech", [true, true]], "they stand in the box, still to be entered");
  finish(b, early);
  const p = await openPage(o, { hash: "q=" + encodeURIComponent(text) });
  const whole = async (m) => { await p.still(); const now = printQuery(filtersOf(p.chips().filter((c) => !c.draft).map((c) => c.text).join(", "))); b.same([p.hash(), p.count()], [now ? "#q=" + now : "", counted(now)], m); };
  const stood = p.history.length;
  p.press(".sc-chip .sc-ct");
  await p.still();
  b.same(p.chips().map((c) => [c.text, c.draft]), [["IV percentile under 60", true], ["Energy or Technology", false]], "a filter opened to be changed keeps its place among the others");
  for (let i = 0; i < 2 && p.words(); i++) p.key("Escape");
  await p.still();
  b.same([p.chips().map((c) => c.text), p.hash(), p.history.length], [["IV percentile under 60", "Energy or Technology"], "#q=" + text, stood], "Escape puts it back where it stood, and the address never moved");
  const other = U.t[40];
  p.press(".sc-chip .sc-ct");
  p.type(other);
  p.key("Enter");
  await whole("a name looked at while a filter was open to be changed");
  b.same([p.peek(), p.chips().map((c) => c.text), p.hash(), p.history.length], [other, ["IV percentile under 60", "Energy or Technology"], "#q=" + text, stood], "the name is shown and the filter stands where it stood");
  p.press(".sc-chip .sc-ct");
  p.type("iv percentile under 50");
  p.key("Enter");
  await whole("a filter changed in words");
  b.same(p.chips().map((c) => c.text), ["IV percentile under 50", "Energy or Technology"], "a changed filter stands where it stood");
  p.press(".sc-chip .sc-ct");
  p.type("");
  p.$("#scT").focus();
  await whole("a chip emptied and left: the address and the count say what the screen shows");
  b.same(p.chips().length, 1, "and the filter is gone");
  await p.go(text, b);
  p.type("rsi over 50");
  p.press("#scQx");
  await whole("the cross in the box drops the words");
  b.same([p.words(), p.chips().length], ["", 2], "and nothing of them is kept");
  p.type("rsi over 50");
  await p.still();
  p.press('.sc-chip[data-id="ivp"] .sc-cx');
  await whole("a chip's cross works at the first press, with words still in the box");
  b.same(p.chips().map((c) => c.text), ["Energy or Technology", "RSI over 50"], "and the words are kept");
  p.type("price over 20");
  p.$("#scT").focus();
  await whole("words left behind become filters");
  b.same(p.chips().length, 3, "one more");
  for (const k of ["rsi", "erq", "si"]) p.press(`.sc-m[data-k="${k}"] .sc-mn`);
  await p.still();
  b.must(/sort=si:-1&cols=rsi,erq,si/.test(p.hash()), `measures sorted by are pinned as columns: ${p.hash()}`);
  p.press("#scNamed");
  p.press(p.item(NAMED_SCREENS[2].name));
  await p.still();
  b.must(!/cols=/.test(p.hash()) && p.chips().length > 1, "a named screen starts with its own columns");
  p.press('.sc-m[data-k="rsi"] .sc-mn');
  await p.still();
  b.must(/cols=rsi/.test(p.hash()), "a measure can be added to it");
  p.press(".sc-clear");
  await p.still();
  b.same(p.hash(), "", "and Clear leaves no filter, no sort and no column behind");
  p.win.navigator.clipboard.writeText = () => Promise.reject(new Error("no"));
  p.press("#scCopy");
  p.press(p.item("Copy a link"));
  await p.until(() => /refused to copy/.test(p.said()), "the word that the browser refused to copy", b);
  b.must(!p.$("#scCopy").hasAttribute("data-done"), "and the button does not say it is done");
  finish(b, p);
  const w = await openPage(o, { world: WORDY });
  b.must(WORDY.like.length > 3, "the test world holds names that are words");
  for (const t of WORDY.like.slice(0, 5)) {
    w.type(t.toLowerCase());
    await w.still();
    w.key("Enter");
    await w.until(() => w.peek() === t, `the quick look of ${t}`, b);
  }
  finish(b, w);
  const link = await openPage(o, { world: WORDY, hash: `q=Moves+with+${WORDY.like[0]}` });
  b.same([link.chips().length, link.words(), link.hash(), link.chips()[0] && link.chips()[0].off], [1, "", `#q=Moves with ${WORDY.like[0]}`, false], "a link that names one is read whole");
  finish(b, link);
  const odd = await openPage(o, { hash: "x=sma50&y=ivp" });
  b.same([odd.$("#scAxX").value, odd.$("#scAxY").value], ["ivp", "vrp"], "a link to a measure not published tonight opens the two the picture starts with");
  finish(b, odd);
  const down = await openPage(o, { size: [1024, 768], settle: false, answers: { "/api/flows/universe": () => J({}, 503) } });
  await down.until(() => down.$("#sc").dataset.state === "failed", "the failed state", b);
  down.press("#scMap");
  down.press("#scSort");
  down.press("#scCount");
  await down.still();
  return finish(b, down);
}

async function address(o) {
  const b = book(), text = "Healthcare or Energy, IV percentile under 70", sort = [{ k: "si", d: -1 }, { k: "mcap", d: 1 }];
  const p = await openPage(o, { size: [1920, 1080], hash: "q=Energy+or+Healthcare,+IV+percentile+under+70&sort=si:-1,mcap:1&cols=si,rvol&x=si&y=ivp" });
  b.same([p.count(), p.names(10)], [counted(text), namesOf(text, sort).slice(0, 10)], "an address opens its filters and its sort");
  b.must(["si", "rvol"].every((k) => p.heads().includes(k)), "its columns");
  b.same([p.$("#scAxX").value, p.$("#scAxY").value], ["si", "ivp"], "and its scatter");
  p.press(".sc-chip .sc-cx");
  await p.still();
  p.press('#scHead [data-k="chg"]');
  await p.still();
  p.history.back();
  await p.until(() => /sort=si:-1,mcap:1/.test(p.hash()), "one step back", b);
  await p.still();
  b.same(p.names(10), namesOf("IV percentile under 70", sort).slice(0, 10), "Back undoes the sort alone");
  p.history.back();
  await p.until(() => p.count() === counted(text), "the first screen after Back", b);
  p.history.forward();
  await p.until(() => p.count() === counted("IV percentile under 70"), "the next one after Forward", b);
  b.must(/fx_screen=/.test(p.jar()) && /IV\+percentile/.test(decodeURIComponent(p.jar())), "a cookie holds the last screen");
  b.must(p.wrote.every((c) => /; Path=\/flows;/.test(c)), "kept under /flows alone");
  const jar = p.jar();
  finish(b, p);
  const later = await openPage(o, { cookie: jar });
  b.must(later.chips().length > 0 && later.hash().includes("IV percentile"), "a bare visit opens the last screen and writes its address");
  finish(b, later);
  const direct = await openPage(o, { cookie: jar, hash: "q=Utilities" });
  b.same(direct.count(), counted("Utilities"), "an address wins over the cookie");
  finish(b, direct);
  const odd = await openPage(o, { hash: "q=%E0%A4%A,over+nine&sort=__proto__:1,constructor:-1&cols=toString,si,si&x=hasOwnProperty&y=ivp&on=maybe", cookie: "fx_screen=%E0%A4%A" });
  b.same(odd.count(), `${N} names`, "a broken address and a broken cookie open the page at rest");
  finish(b, odd);
  return b;
}

async function sorting(o) {
  const b = book(), p = await openPage(o, { size: [1920, 1080] }), same = async (sort, m) => { await p.still(); b.same(p.names(20), namesOf("", sort).slice(0, 20), m); };
  p.press('#scHead [data-k="ivp"]');
  await same([{ k: "ivp", d: -1 }], "a header sorts, high first, ties by size, absent last");
  p.press('#scHead [data-k="ivp"]');
  await same([{ k: "ivp", d: 1 }], "again turns it round");
  p.press('#scHead [data-k="t"]');
  p.$('#scHead [data-k="vrp"]').dispatchEvent(new Ev("click", { bubbles: true, shiftKey: true }));
  await same([{ k: "t", d: 1 }, { k: "vrp", d: -1 }], "shift adds a second key");
  p.press('.sc-m[data-k="erq"] .sc-mn');
  await same([{ k: "erq", d: -1 }], "a measure's name sorts by it");
  b.must(p.heads().includes("erq") && p.hash() === "#sort=erq:-1&cols=ivp,vrp,erq", `and adds its column: ${p.hash()}`);
  p.press('.sc-m[data-k="spr"] .sc-mn');
  await same([{ k: "spr", d: 1 }], "the option spread sorts from the tightest");
  p.press(p.$$("#scHead th").find((t) => t.querySelector('[data-k="erq"]')).querySelector(".sc-off"));
  await p.still();
  b.same(p.hash(), "#sort=spr:1&cols=ivp,vrp,spr", "a column's cross takes it away");
  return finish(b, p);
}

async function brush(o) {
  const b = book(), p = await openPage(o), host = p.$('.sc-m[data-k="atr"] .sc-h'), at = (x, type = "pointermove", more = {}, k = "atr") => p.$(`.sc-m[data-k="${k}"] .sc-h`).dispatchEvent(new Ev(type, { bubbles: true, pointerType: "mouse", clientX: 180 + x, clientY: 210, ...more })), first = [p.hash(), p.history.length];
  at(40, "pointerdown");
  at(41);
  at(41, "pointerup");
  await p.still();
  b.same(p.chips(), [], "a press without a drag sets nothing");
  at(42, "pointerdown");
  at(60);
  at(72);
  b.same(p.count(), `${N} names`, "a move waits for the next frame");
  await p.still();
  const text = p.chips().map((c) => c.text).join(", "), names = namesOf(text), none = TRUTH.cells.atr.filter((v) => v === null).length;
  b.must(p.chips().length === 1 && names.length > 0 && names.length < N, `a drag across a histogram makes one filter that cuts the set: ${text}`);
  b.same([p.count(), p.names(12)], [counted(text), names.slice(0, 12)], "the count and the table answer while the button is still down");
  b.same(p.txt('.sc-m[data-k="atr"] .sc-mu'), text.replace(/^True range /, "") + (none ? `, ${none} blank` : ""), "the row prints the range its chip prints and how many names it cannot place");
  b.same([p.hash(), p.history.length], first, "the address waits for the release");
  at(72, "pointerup");
  await p.still();
  b.same([p.hash(), p.history.length], ["#q=" + printQuery(filtersOf(text)), first[1] + 1], "the release writes the words as one step of history");
  at(73, "pointerdown");
  at(96);
  at(96, "pointerup");
  await p.still();
  const [wide] = filtersOf(p.chips()[0].text), [held] = filtersOf(text);
  b.must(wide.lo === held.lo && wide.hi > held.hi, `the upper limit is drawn alone: ${p.chips()[0].text}`);
  at(43, "pointerdown");
  at(30);
  at(30, "pointerup");
  await p.still();
  const kept = p.chips()[0].text, [low] = filtersOf(kept);
  b.must(low.lo < held.lo && low.hi === wide.hi, `and so is the lower: ${kept}`);
  at(1, "pointerdown", {}, "chg");
  at(60, "pointermove", {}, "chg");
  at(60, "pointerup", {}, "chg");
  await p.still();
  const [, edge] = filtersOf(p.chips().map((c) => c.text.replace(/, Aug 24$/, "")).join(", "));
  b.must(edge && edge.k === "chg" && edge.lo === null && edge.hi !== null, `a drag from the edge has no lower limit: ${p.chips().map((c) => c.text)}`);
  p.press('.sc-chip[data-id="chg"] .sc-cx');
  await p.still();
  at(110, "pointerdown");
  at(80);
  at(80, "pointercancel");
  await p.still();
  b.same(p.chips().map((c) => c.text), [kept], "a cancelled drag puts the old limits back");
  const lo = p.$('.sc-m[data-k="rsi"] [data-side="lo"]'), was = p.history.length;
  for (let i = 0; i < 5; i++) lo.dispatchEvent(new Ev("keydown", { key: "ArrowRight", bubbles: true }));
  await p.still();
  b.same([p.history.length - was, p.chips().length, /RSI/.test(p.hash()), /RSI/.test(decodeURIComponent(p.jar()))], [1, 2, true, true], "five presses of an arrow are one step of history, in the address and the next visit");
  b.same(p.count(), counted(p.chips().map((c) => c.text).join(", ")), "and the count is right");
  const once = p.chips()[1].text;
  p.key("Escape", '.sc-m[data-k="rsi"] [data-side="lo"]');
  await p.still();
  for (let i = 0; i < 5; i++) { p.key("ArrowRight", '.sc-m[data-k="rsi"] [data-side="lo"]'); await p.still(); }
  b.same(p.chips()[1].text, once, "five presses inside one frame go as far as five that are spaced");
  at(128, "pointermove");
  host.dispatchEvent(new Ev("dblclick", { bubbles: true }));
  await p.still();
  b.same(p.chips().length, 1, "a double click clears a histogram's filter");
  for (const [k, per, from, to, side] of [["ivp", 1, 100, 119.9, "lo"], ["atr", 10, 20, 0.1, "hi"]]) {
    for (let i = 0; i < 2; i++) { at(from, "pointerdown", {}, k); at(to, "pointermove", {}, k); at(to, "pointerup", {}, k); await p.still(); }
    const far = p.chips().map((c) => filtersOf(c.text)[0]).find((f) => f.k === k), all = TRUTH.cells[k].filter((v) => v !== null), end = (side === "lo" ? Math.max(...all) : Math.min(...all)) / per;
    b.same(far && [far.lo, far.hi], side === "lo" ? [end, null] : [null, end], `a limit drawn to the end of its track stops at the last name, and never at a figure no name can have: ${p.chips().map((c) => c.text)}`);
    p.$(`.sc-m[data-k="${k}"] .sc-h`).dispatchEvent(new Ev("dblclick", { bubbles: true }));
    await p.still();
  }
  const gone = p.$('.sc-m[data-k="rd"] .sc-h');
  gone.dispatchEvent(new Ev("pointermove", { bubbles: true, pointerType: "mouse", clientX: 180 + 126, clientY: 210 }));
  b.must(p.txt('.sc-m[data-k="rd"] .sc-mu').startsWith(`${TRUTH.cells.rd.filter((v) => v === null).length} names have no value, `), `the outlined bar reads the names without a value: ${p.txt('.sc-m[data-k="rd"] .sc-mu')}`);
  return finish(b, p);
}

async function keys(o) {
  const b = book(), p = await openPage(o), k = "rsi", of = (side) => p.$(`.sc-m[data-k="${k}"] [data-side="${side}"]`), press = async (side, key, more) => { of(side).focus(); p.key(key, `.sc-m[data-k="${k}"] [data-side="${side}"]`, more); await p.still(); }, f = () => (p.chips()[0] ? filtersOf(p.chips()[0].text)[0] : null), now = (side) => Number(of(side).getAttribute("aria-valuenow"));
  of("lo").focus();
  const stops = p.$$('.sc-m [tabindex="0"]').filter((x) => !x.closest(".sc-m").hidden);
  b.same(stops.map((x) => x.closest(".sc-m").dataset.k), [k, k, k], "one measure at a time holds the tab stops: its name and its two limits");
  const held = TRUTH.cells.rsi.filter((v) => v !== null), ends = [Math.min(...held), Math.max(...held)];
  for (const [side, key, back, at] of [["hi", "ArrowLeft", "ArrowRight", ends[1]], ["lo", "ArrowRight", "ArrowLeft", ends[0]]]) {
    await press(side, key);
    const v = f() && (side === "hi" ? f().hi : f().lo);
    b.must(v !== null && (side === "hi" ? v < at : v > at) && namesOf(p.chips()[0].text).length < held.length, `the first press on a free limit leaves a name out: ${p.chips()[0] && p.chips()[0].text}`);
    await press(side, back);
    b.same(p.chips(), [], "and the press back frees it again");
  }
  for (let i = 0; i < 3; i++) await press("lo", "ArrowRight");
  const one = f().lo;
  b.must(f().hi === null && one > 0 && now("lo") === one, `the slider says the limit it stands on: ${now("lo")}, ${one}`);
  await press("lo", "ArrowRight");
  const step = f().lo - one;
  await press("lo", "ArrowRight", { shiftKey: true });
  b.must(step > 0 && f().lo === 5 * step * Math.round((one + 6 * step) / (5 * step)) && now("lo") === f().lo, `with shift a press goes five times as far, to a round figure: ${one}, ${step}, ${f().lo}`);
  const lo = f().lo;
  await press("hi", "PageDown");
  b.must(f().lo === lo && f().hi > lo && now("hi") === f().hi, `the other slider sets the other limit: ${p.chips()[0].text}`);
  await press("hi", "End");
  b.same([f().lo, f().hi], [lo, null], "End lifts it");
  await press("lo", "Home");
  b.same(p.chips(), [], "Home lifts the lower one, and with it the filter");
  await press("lo", "ArrowRight");
  await press("lo", "Escape");
  b.same(p.chips(), [], "and so does Escape");
  for (const [side, key, end] of [["lo", "PageUp", ends[1]], ["hi", "PageDown", ends[0]]]) {
    for (let i = 0; i < 40; i++) p.key(key, `.sc-m[data-k="${k}"] [data-side="${side}"]`);
    await p.still();
    b.must((side === "lo" ? f().lo : f().hi) === end && namesOf(p.chips()[0].text).length > 0, `a limit stops at the last name and never passes it: ${p.chips()[0].text}, for ${end}`);
    await press(side, "Escape");
  }
  for (const s of ["Energy", "Utilities"]) p.press(`.sc-sec[data-s="${s}"]`);
  await p.still();
  b.same([p.count(), p.$$('.sc-sec[aria-pressed="true"]').map((x) => x.dataset.s).sort()], [counted("Energy or Utilities"), ["Energy", "Utilities"]], "two sectors add, and stand pressed");
  return finish(b, p);
}

async function bars(o) {
  const b = book(), S = openScreen(U), text = "IV percentile from 20 to 60, Energy or Technology or Healthcare", p = await openPage(o), pass = new Set(answer(TRUTH, filtersOf(text)).pass), others = new Set(answer(TRUTH, filtersOf("Energy or Technology or Healthcare")).pass);
  const ink = (k) => p.$(`.sc-m[data-k="${k}"] canvas`).getContext("2d").log, shown = OPEN.filter((m) => !m.late), col = (k) => S.cols.find((c) => c.k === k), root = (v) => Math.round(v * 2) / 2;
  const tall = Math.max(...ink("ivp").map((r) => r.h)), foot = ink("ivp")[0].y + ink("ivp")[0].h;
  b.must(tall > 15, `the tallest bar fills its box: ${tall}`);
  const whole = (c, v, from) => Math.max(1.5, Math.sqrt(v / from) * tall), peak = (c) => Math.max(c.peak, c.missing > c.peak ? 0 : c.missing);
  for (const m of shown) {
    const c = col(m.k), want = [...c.all].filter((v) => v), got = ink(m.k).filter((r) => r.tone === "--sc-all");
    b.same(got.map((r) => r.h), want.map((v) => root(whole(c, v, peak(c)))), `${m.k}: one bar for each bin that holds a name, by the root of its count`);
    b.must(got.every((r) => r.y + r.h === foot), `${m.k}: every bar stands on the line`);
    b.same(got.map((r) => r.w), [...c.all].map((v, q) => (v ? Math.round(((q + 1) * 120) / c.axis.count) - Math.round((q * 120) / c.axis.count) : 0)).filter(Boolean), `${m.k}: on a desk every histogram is one shape, without gaps`);
  }
  await p.go(text, b);
  await p.still();
  const [lim] = filtersOf(text), row = p.$('.sc-m[data-k="ivp"]');
  b.same([row.querySelector(".sc-mu").textContent, row.hasAttribute("data-on"), row.hasAttribute("data-long")], ["20 to 60, 4 blank", true, false], "a limited histogram says its limits, how many names it cannot place, and keeps its scale");
  for (const m of shown) {
    const c = col(m.k), own = m.k === "ivp", held = new Array(c.axis.count).fill(0), wrong = [];
    (own ? others : pass).forEach((i) => { if (c.bin[i] < c.axis.count) held[c.bin[i]]++; });
    held.forEach((v, q) => {
      const from = q ? c.axis.starts[q] : -Infinity, to = q < c.axis.count - 1 ? c.axis.starts[q + 1] - 1 : Infinity, within = !own || (from >= lim.lo && to <= lim.hi), beyond = own && (to < lim.lo || from > lim.hi);
      if (!v || (!within && !beyond)) return;
      const x = Math.round((q * 120) / c.axis.count), got = ink(m.k).filter((r) => r.x === x && r.tone === (within ? "--sc-lit" : "--sc-out")).map((r) => r.h), want = root(Math.max(1, (whole(c, c.all[q], peak(c)) * v) / c.all[q]));
      if (got.length !== 1 || got[0] !== want) wrong.push(`bin ${q} ${within ? "inside" : "outside"}: ${got} is not ${want}`);
    });
    b.same(wrong, [], `${m.k}: the names that pass are lit as their part of the bar, and those this limit alone keeps out are told apart`);
  }
  return finish(b, p);
}

async function table(o) {
  const b = book(), p = await openPage(o), want = namesOf(""), tall = 28, box = p.$("#scRows"), inOrder = () => { const l = p.$$("#scRows tr").filter((r) => r._i >= 0).map((r) => Number(r.getAttribute("aria-rowindex"))); return l.every((v, i) => !i || v > l[i - 1]); };
  const told = () => { const n = p.doc.getElementById(p.$("#scT").getAttribute("aria-activedescendant") || "none"); return n ? [n.getAttribute("aria-selected"), n.querySelector(".sc-tk").textContent] : null; };
  const roll = async (y) => { box.scrollTop = y; box.dispatchEvent(new Ev("scroll")); await p.still(); };
  p.$("#scT").focus();
  for (let i = 0; i < 3; i++) p.key("ArrowDown", "#scT");
  await p.still();
  b.same([told(), p.peek()], [["true", want[2]], want[2]], "the arrows move a row at a time, a screen reader is told which, and the quick look follows");
  p.key("End", "#scT");
  await p.still();
  b.same([p.rows().slice(-3).map((r) => r.t), told()], [want.slice(-3), ["true", want.at(-1)]], "End reaches the last row");
  b.same(p.$("#scRows .sc-end").style.transform, `translateY(${want.length * tall - 1}px)`, "the list is as long as its names");
  await roll(1800);
  const at = p.$$("#scRows tr").filter((r) => r._i >= 0).map((r) => r._at).sort((x, y) => x - y);
  b.must(at[0] * tall <= 1800 && at.at(-1) * tall >= 1800 + 700 - tall && p.rows().length < 60, `a scroll fills the view with the rows it needs: ${at[0]} to ${at.at(-1)}`);
  b.same(p.rows().map((r) => r.t), want.slice(at[0], at[0] + at.length), "and they are the right ones");
  await p.until(inOrder, "the rows after a scroll in the order read aloud", b);
  await roll(2120);
  await p.until(inOrder, "and after the next", b);
  p.key("Escape", "#scT");
  await p.still();
  b.same([told(), p.peek()], [null, "Screens"], "Escape lets the row go");
  p.key("Home", "#scT");
  p.key("Enter", "#scT");
  b.same(p.left, ["/flows/ticker/?t=" + want[0]], "Enter opens the name's page");
  return finish(b, p);
}

async function look(o) {
  const b = book(), filter = "Technology or Energy or Healthcare, IV percentile under 80", p = await openPage(o, { hash: "q=" + encodeURIComponent(filter) }), want = namesOf(filter), { sets } = answer(TRUTH, filtersOf(filter));
  const lines = () => p.$$("#scPeek .sc-pl:not(.sc-rest) .sc-p").map((x) => ({ n: x.querySelector(".n").textContent, v: x.querySelector(".v").textContent, dot: x.querySelector(".dt").hidden ? null : Number(x.querySelector(".dt").style.getPropertyValue("--p")), set: x.querySelector(".md").hidden ? null : Number(x.querySelector(".md").style.getPropertyValue("--p")), said: x.querySelector(".visually-hidden").textContent, tip: x.title }));
  const pass = answer(TRUTH, filtersOf(filter)).pass, group = lines();
  b.same(group.map((l) => [l.n, l.v, l.said]), OPEN.map((m) => { const [v, at] = middleText(m.k, pass); return [m.label, v, `, the median of the set, ${place(at)}`]; }), "for a set each line reads the median of its names and where it stands");
  b.must(group.every((l, i) => Math.abs(l.set - middleText(OPEN[i].k, pass)[1]) < 0.0011 && l.dot === null), "and marks it on the track");
  for (const text of ["market cap under 2B", "IV percentile under 20"]) {
    await p.go(text, b);
    await p.still();
    b.same(p.$$("#scPeek .sc-same .sc-sm").map((x) => x.children.map((y) => y.textContent).join(" ")), findingsOf(text), `what else is true of ${text}, the value first and its place in words`);
  }
  await p.go(filter, b);
  p.$("#scT").focus();
  for (let i = 0; i < 4; i++) p.key("ArrowDown", "#scT");
  await p.still();
  const t = want[3], i = U.t.indexOf(t);
  b.same(p.peek(), t, "the row in focus fills the pane");
  lines().forEach((l, at) => {
    const { k } = OPEN[at], v = TRUTH.cells[k][i];
    b.same(l.v, cellText(k, v), `${t}'s ${k}`);
    if (v === null) b.must(l.dot === null && l.said.length > 8, `${k} is a dash with its reason: ${l.said}`); else b.must(Math.abs(l.dot - placeIn(TRUTH.cells[k], v)) < 0.0011 && l.said === ", " + place(placeIn(TRUTH.cells[k], v)), `${k}'s light stands at its place: ${l.dot}, ${l.said}`);
  });
  b.must(lines().some((l, at) => OPEN[at].note && l.tip.includes(OPEN[at].note)), "a line whose measure rests on a convention carries it");
  b.same(p.$$("#scPeek .sc-pg").filter((x) => x.querySelector("p")).map((x) => [x.dataset.g, x.querySelector("p").textContent]), ["deal", "trade"].map((g) => [g, OPEN.find((m) => m.g === g && m.note).note]), "the pane says in words whose convention the dealer figures follow, and when the spreads were read");
  const undated = want.findIndex((x, q) => q > 3 && TRUTH.cells.ed[U.t.indexOf(x)] === null), last = TRUTH.cells.rd[U.t.indexOf(want[undated])];
  for (let q = 3; q < undated; q++) p.key("ArrowDown", "#scT");
  await p.still();
  const line = lines()[OPEN.findIndex((m) => m.k === "ed")];
  b.same([p.peek(), line.v, line.said], [want[undated], DASH, last === null ? ", no report date" : `, no next date yet, reported ${last} sessions ago`], "a missing next report says what is known");
  const out = U.t.find((x) => !want.includes(x));
  p.type(out);
  await p.still();
  p.key("Enter");
  await p.until(() => p.peek() === out, "a name outside the set", b);
  b.same(p.txt("#scPeek .sc-lost"), "Fails " + filtersOf(filter).filter((_, q) => !sets[q].has(U.t.indexOf(out))).map(printFilter).join("; "), "a name outside the set says which filters it fails");
  finish(b, p);
  const said2 = namesOf("").slice(0, 3), called2 = WORLD.names.t.map((x, q) => (x === said2[0] ? `${x} Corporation` : x === said2[1] ? "" : WORLD.names.nm[q]));
  const firms = await openPage(o, { size: [2560, 1440], world: { ...WORLD, names: { ...WORLD.names, nm: called2, sn: called2.map((x) => x.replace(/ Corporation$/, "")) } } }), first = firms.rows().slice(0, 3);
  b.same(first.map((r) => [r.t, r.nm]).slice(0, 2), [[said2[0], `${said2[0]} Corporation`], [said2[1], DASH]], "a company that shares its ticker's letters keeps its name, and one with no name on record is a dash");
  b.must(first[2].nm.length > 3 && first[2].nm !== DASH, `the others print as they did: ${first[2].nm}`);
  finish(b, firms);
  const lean = await openPage(o, { world: LEAN.world, hash: "q=Energy" });
  b.same(lean.$$("#scPeek .sc-same .sc-sm").map((x) => x.children.map((y) => y.textContent).join(" ")), findingsOf("Energy", LEAN.truth), "the three strongest are told, and none that repeats another");
  return finish(b, lean);
}

async function hands(o) {
  const b = book(), slow = { "/api/flows/lk": () => new Promise((done) => setTimeout(() => done({ body: WORLD.strips, headers: freshHeaders("live") }), 900)) };
  const p = await openPage(o, { hash: "q=" + encodeURIComponent("IV percentile under 60"), answers: slow, settle: false });
  await p.until(() => p.rows().length > 3 && !p.$$(".sc-m[data-late=\"wait\"]").length, "the names", b);
  p.$("#scT").focus();
  p.key("ArrowDown", "#scT");
  await p.until(() => p.$$("#scPeek .sc-kb").length || /No name moves/.test(p.txt("#scPeek .sc-pm")), "the related names", b);
  const link = p.$("#scPeek .sc-do a"), price = p.txt("#scPeek .sc-pp");
  link.focus();
  await p.until(() => p.txt("#scPeek .sc-pp") !== price, "the live price beside the close", b);
  b.same([p.$("#scPeek .sc-do a") === link, p.doc.activeElement === link], [true, true], "a live price that lands leaves the buttons where they are, and the keyboard on them");
  p.press('#scHead [data-k="ivp"]');
  await p.still();
  b.same([p.$("#scPeek .sc-do a") === link, p.names(1)[0] !== link.textContent.replace("Open ", "")], [true, true], "and so does another order of the list");
  return finish(b, p);
}

async function since(o) {
  const b = book(), text = "IV percentile under 40, Up at least 0.5%", want = sinceText(text), p = await openPage(o), named = NAMED_SCREENS.find((s) => s.id === "cheap");
  p.type(text);
  p.key("Enter");
  const began = Date.now();
  await wait(900);
  b.same([p.asks("universe-prev"), p.since()], [0, null], "a screen just opened does not ask for the night before");
  await p.until(() => p.since(), "the line under the count", b);
  b.must(Date.now() - began >= 1900, "it waits for two seconds of the same question");
  b.same([p.since(), p.asks("universe-prev")], [want.line, 1], "then says who came and who left, from one read");
  p.press("#scSince");
  const listed = {};
  let under = "";
  for (const e of p.$("#fxPop .sc-menu").children) if (e.localName === "h4") under = e.textContent; else if (e.classList.contains("sc-who")) listed[under] = e.children.map((x) => x.textContent);
  b.same(listed, Object.fromEntries([["Came in", want.came], ["Left", want.left], ["Unknown", want.blind]].filter((x) => x[1].length)), "a press names them");
  b.must(want.came.length > 1 && want.left.length > 1 && want.blind.length > 0, "the two nights differ in every way there is");
  p.press("#fxPop .sc-who button");
  await p.until(() => p.peek() === want.came[0], "the quick look of a name that came in", b);
  p.press("#scNamed");
  await p.until(() => p.$$("#fxPop .sc-row small").length > NAMED_SCREENS.length, "the changes in the menu", b);
  for (const s of NAMED_SCREENS) { const c = sinceText(s.q), row = p.item(s.name); b.same(row.querySelectorAll("small").map((x) => x.textContent), [s.why, ...(c.why ? [] : [c.line])], `${s.name}: its reason and the same line in the menu`); }
  p.press(p.item(named.why));
  await p.until(() => p.since() === sinceText(named.q).line, "the named screen's own line, at once", b);
  finish(b, p);
  for (const [q, line] of [["Option spread under 10%", "Option spread was not kept on Aug 21"], [`Moves with ${WORLD.rel.t[3]}`, "Names that move together have no read of Aug 21"]]) {
    const s = await openPage(o, { hash: "q=" + encodeURIComponent(q) });
    await s.until(() => s.since(), `a word on ${q}`, b);
    b.same(s.since(), line, "a measure missing on either night says so, and no change is made up");
    finish(b, s);
  }
  for (const [why, got] of [["was not kept", () => J({}, 404)], ["is the same night", () => J({ ...WORLD.prev, sessionDate: U.sessionDate })]]) {
    const s = await openPage(o, { hash: "q=" + encodeURIComponent(named.q), answers: { "/api/flows/universe-prev": got } });
    await s.until(() => s.asks("universe-prev"), "the question for the night before", b);
    await wait(80);
    b.same(s.since(), null, `a night before that ${why} leaves nothing to say`);
    finish(b, s);
  }
  return b;
}

async function extras(o) {
  const b = book(), X = "/api/flows/universe-x", text = "Option spread under 8%, Energy or Technology", hash = "q=" + encodeURIComponent(text), only = counted("Energy or Technology"), LATE = MEASURES.filter((m) => m.late).map((m) => m.k).sort();
  const late = (p) => p.$$(".sc-m[data-late]").map((m) => [m.dataset.k, m.hidden]).sort();
  let release = null;
  const slow = await openPage(o, { hash, settle: false, answers: { [X]: () => new Promise((done) => { release = () => done(J(WORLD.x)); }) } });
  await slow.until(() => release, "the question for the second table", b);
  await slow.still();
  b.same([slow.count(), slow.chips().map((c) => c.off), slow.said()], [only, [true, false], "Option spread is loading."], "a measure still on its way is struck out and says it is loading");
  b.same(late(slow), LATE.map((k) => [k, false]), "its room is kept in the rail");
  const tight = NAMED_SCREENS.find((s) => s.id === "tight"), told = () => slow.item(tight.name).lastElementChild.textContent;
  slow.press("#scNamed");
  await slow.still();
  b.same(told(), DASH, "a named screen that needs it has no count yet");
  release();
  await slow.until(() => slow.count() === counted(text), "the names once it has come", b);
  b.same([slow.chips().map((c) => c.off), slow.said(), told()], [[false, false], "", String(namesOf(tight.q).length)], "then the filter applies, the word goes and the open menu counts it");
  finish(b, slow);
  const fell = await openPage(o, { hash, settle: false, answers: { [X]: (u, n) => (n === 1 ? J({}, 503) : J(WORLD.x)) } });
  await fell.until(() => /did not load/.test(fell.said()), "the word that it did not load", b);
  b.same([fell.count(), fell.said(), late(fell).map((x) => x[1])], [only, "Option spread did not load, so its filter is not applied.Retry", LATE.map(() => true)], "a table that failed says what that costs, and its histograms are away");
  fell.press("#scSaid .sc-link");
  await fell.until(() => fell.count() === counted(text), "the names after Retry", b);
  b.same(late(fell).map((x) => x[1]), LATE.map(() => false), "and the histograms are back");
  finish(b, fell);
  const other = await openPage(o, { hash, settle: false, answers: { [X]: () => J({ ...WORLD.x, sessionDate: "2026-08-21" }) } });
  await other.until(() => other.said(), "the word on a table of another night", b);
  await wait(60);
  b.same([other.count(), /was not published tonight/.test(other.said())], [only, true], "a table of another night is never joined to this one");
  finish(b, other);
  const none = await openPage(o, { size: [1920, 1080], answers: { [X]: () => J({ status: "pending" }) } }), part = none.$$(".sc-g").filter((g) => g.querySelectorAll(".sc-m").length), bare = part.filter((g) => g.querySelectorAll(".sc-m").every((m) => m.hidden)).map((g) => g.dataset.g), item = () => none.$$("#scPeek .sc-scr").find((x) => x.querySelector("span").textContent === tight.name);
  b.must(bare.length > 0, "on a night without the second table some group of the rail has no measure");
  b.same([part.filter((g) => g.hidden).map((g) => g.dataset.g), none.$$(".sc-gi").filter((x) => x.hidden).map((x) => x.dataset.g)], [bare, bare], "its heading and its tab are away with it, and no other's");
  b.same(item().children.map((x) => x.textContent), [tight.name, DASH, "Option spread was not published tonight."], "a screen that cannot be counted gives the reason in place of its sentence");
  none.press(item());
  await none.still();
  const kept = tight.q.split(", ").filter((x) => !/spread/.test(x)).join(", "), left = namesOf(kept).length;
  b.same([none.count(), none.peek(), none.said(), none.chips().filter((c) => c.off).map((c) => c.text)], [`${left} of ${N} names`, `${left} names`, "Option spread was not published tonight, so its filter is not applied.", [filtersOf(tight.q).filter((f) => f.k === "spr").map(printFilter)[0]]], "opened all the same it says which filter is off, and the set does not carry the screen's name");
  finish(b, none);
  const p = await openPage(o), want = namesOf(tight.q, [{ k: "spr", d: 1 }]);
  p.press(p.$$("#scPeek .sc-scr").find((x) => x.querySelector("span").textContent === tight.name));
  await p.still();
  b.same([p.count(), p.names(12), p.peek()], [counted(tight.q), want.slice(0, 12), tight.name], "cheap to its year and tight, from the tightest");
  for (const r of p.rows().slice(0, 6)) b.same(r.cells.spr, said("spr", TRUTH.cells.spr[U.t.indexOf(r.t)]), `${r.t}'s spread`);
  return finish(b, p);
}

async function live(o) {
  const b = book(), size = [1920, 1080], text = "Up at least 0.5%", K = (body, state, more = {}) => J(body, 200, { ...freshHeaders(state), ...more }), LK = "/api/flows/lk";
  const box = (p) => { const g = p.$("#scG-price .sc-on"); return g.hidden ? null : g.querySelectorAll("button").map((x) => [x.textContent, x.getAttribute("aria-pressed")]); };
  const p = await openPage(o, { size });
  await p.until(() => box(p), "the switch of prices", b);
  b.same([box(p), /^Aug 24 close/.test(p.txt("#scStamp"))], [[["Close", "true"], ["Live", "false"]], true], "a page opens on the close, and offers the live prices");
  const list = namesOf(""), away = list.findIndex((t) => !Object.hasOwn(WORLD.strips.rows, t));
  p.$("#scT").focus();
  for (let i = 0; i <= away; i++) p.key("ArrowDown", "#scT");
  await p.still();
  b.must(p.peek() === list[away] && /No live price$/.test(p.txt("#scPeek .sc-pp")), `a name off the live roster says so: ${p.txt("#scPeek .sc-pp")}`);
  p.key("Escape", "#scT");
  await p.go(text, b);
  b.same(p.chips()[0].text, text + ", Aug 24", "a filter on the day names its session");
  p.press('#scG-price .sc-on [data-on="live"]');
  await p.still();
  const want = namesOf(text, CAP, LIVE);
  b.same([p.count(), p.chips()[0].text, p.hash(), p.since()], [`${want.length} of ${LIVE.u.n} live names`, text + ", live", `#q=${text}&on=live`, null], "on Live only names with a live quote can pass, and the count, the filter and the address say so");
  b.same([p.txt("#scStamp"), p.head("chg"), p.names(12)], ["Live, 21:41 TRT", "Day, live", want.slice(0, 12)], "the stamp and the column say live, and the names are the live ones");
  b.same(p.txt("#scPeek .sc-pt p"), `Medians among ${LIVE.u.n} live names. Prices are live, the rest is of Aug 24.`, "the set says which part of it is live");
  b.must(/Every other measure is of the Aug 24 close\.$/.test(p.$("#scStamp").title), `and so does the stamp: ${p.$("#scStamp").title}`);
  for (const r of p.rows().slice(0, 8)) b.same(r.cells.chg, said("chg", LIVE.cells.chg[LIVE.u.t.indexOf(r.t)]), `${r.t}'s live change`);
  p.press('#scG-price .sc-on [data-on="close"]');
  await p.still();
  b.same([p.count(), p.hash()], [counted(text), "#q=" + text], "on the close nothing has changed");
  finish(b, p);
  const turned = await openPage(o, { size, hash: "sort=ivp:-1" });
  await turned.until(() => box(turned), "the switch of prices", b);
  turned.press('#scG-price .sc-on [data-on="live"]');
  await turned.still();
  b.same([turned.count(), turned.names(10)], [`${LIVE.u.n} live names`, namesOf("", [{ k: "ivp", d: -1 }], LIVE).slice(0, 10)], "a list in another order goes live whole");
  finish(b, turned);
  const shut = await openPage(o, { size, hash: "on=live", answers: { [LK]: () => K(WORLD.strips, "closed") } });
  await shut.until(() => /live names/.test(shut.count()), "the later session's prices", b);
  b.must(!/TRT/.test(shut.txt("#scStamp")), `a closed session is not given a running clock: ${shut.txt("#scStamp")}`);
  finish(b, shut);
  let n = 0;
  const ends = await openPage(o, { size, hash: "q=Up+at+least+0.5%25&on=live", settle: false, answers: { [LK]: () => (n++ ? K({ status: "pending" }, "pending") : K(WORLD.strips, "live", { "X-Fresh-Stale-At": new Date(Date.now() + 1200).toISOString() })) } });
  await ends.until(() => /live names/.test(ends.count()), "the live names of a link", b);
  await ends.until(() => /This is the close\./.test(ends.said()), "the word that live prices stopped", b);
  await ends.still();
  b.same([ends.count(), box(ends), ends.hash()], [counted(text), null, "#q=" + text], "the close is in their place, the switch is away and the address no longer says live");
  finish(b, ends);
  for (const [why, body, state] of [["stale", WORLD.strips, "stale"], ["of the nightly's own session", { ...WORLD.strips, session: U.sessionDate }, "live"], ["pending", { status: "pending" }, "pending"]]) {
    const s = await openPage(o, { size, hash: "on=live", answers: { [LK]: () => K(body, state) } });
    await s.until(() => /No live prices now\. This is the close\./.test(s.said()), `the word on a ${why} row`, b);
    b.same([box(s), s.count(), s.heads().includes("live")], [null, `${N} names`, false], `a ${why} row makes no switch, no column and no live name`);
    finish(b, s);
  }
  return b;
}

async function states(o) {
  const b = book(), UNI = "/api/flows/universe", REL = "/api/flows/relations", probe = WORLD.rel.t[3], only = counted("Energy");
  const none = (p) => [p.$("#sc").dataset.state, p.txt("#scNone").replace(/\s+/g, " ").trim(), p.$("#scNone").hidden];
  const at = async (answers, extra = {}) => { const p = await openPage(o, { answers, settle: false, ...extra }); await p.until(() => p.$("#sc").dataset.state !== "loading", "an answer", b); await wait(60); return p; };
  let p = await at({ [UNI]: () => J({ status: "pending" }) });
  b.same(none(p), ["pending", "The nightly universe has not been written yet.", false], "a night not written yet says so");
  finish(b, p);
  p = await at({ [UNI]: (u, n) => (n === 1 ? J({}, 503) : J(WORLD.u)) });
  b.same(none(p), ["failed", "The nightly universe did not load.Retry", false], "a failed read says so and offers another");
  p.press("#scNone button");
  await p.until(() => p.count() === `${N} names`, "the names after Retry", b);
  finish(b, p);
  p = await at({ [REL]: (u, n) => (n === 1 ? J({}, 503) : J(WORLD.rel)) }, { hash: `q=Moves+with+${probe},+Energy` });
  await p.until(() => /Related names did not load/.test(p.said()), "the word that related names did not load", b);
  b.same([p.chips().map((c) => c.off), p.count()], [[true, false], only], "a filter whose data did not load is struck out and cuts nothing");
  p.press("#scSaid .sc-link");
  await p.until(() => p.count() === counted(`Moves with ${probe}, Energy`), "the names after Retry", b);
  b.must(/group|closest/.test(p.chips()[0].text) && p.chips()[0].text.includes(probe), `the filter says what it keeps: ${p.chips()[0].text}`);
  finish(b, p);
  p = await openPage(o, { hash: "q=ADX+over+20,+Energy" });
  b.same([p.chips()[0].off, p.said(), p.count()], [true, "ADX was not published tonight, so its filter is not applied.", only], "a measure the run shed is struck out with its reason");
  finish(b, p);
  const empty = "IV percentile under 5, Energy, Up more than 6%, Short interest over 25%", ans = answer(TRUTH, filtersOf(empty)), best = Math.max(...ans.others.map((x) => x.length));
  p = await openPage(o, { hash: "q=" + encodeURIComponent(empty) });
  b.must(ans.pass.length === 0 && none(p)[1].startsWith("No name passes every filter.") && none(p)[1].endsWith(best ? `, ${best} ${best === 1 ? "does" : "do"}` : "Clear every filter"), `an empty set names the filter that costs most: ${none(p)[1]}`);
  b.same(p.$$("#scPeek .sc-sm b").map((x) => Number(x.textContent)), ans.sets.map((x) => x.size), "and the pane says what each leaves alone");
  finish(b, p);
  const bad = '<img src=x onerror="window.__hit=1">';
  p = await openPage(o, { world: { ...WORLD, names: { ...WORLD.names, nm: WORLD.names.nm.map(() => bad) } }, size: [1920, 1080] });
  await p.until(() => p.rows()[0].nm.includes("<img"), "the hostile names", b);
  p.type(bad);
  p.key("Enter");
  await p.still();
  b.same(p.$$("#sc img").filter((x) => x.getAttribute("src") === "x").length, 0, "a company's name and typed markup are written as text");
  return finish(b, p);
}

async function menus(o) {
  const b = book(), sort = [{ k: "si", d: -1 }], p = await openPage(o, { hash: "q=Energy&sort=si:-1", env: { FLOWS_MEMBER_STATE: "on" } }), list = namesOf("Energy", sort);
  p.press("#scNamed");
  b.same(p.$$("#fxPop .sc-row").map((r) => [r.querySelector("b").textContent, r.querySelector("em").textContent]), NAMED_SCREENS.map((s) => [s.name, String(namesOf(s.q).length)]), "Screens lists each named screen with its count");
  p.press(p.item(NAMED_SCREENS[5].name));
  await p.still();
  b.same([p.count(), p.chips().map((c) => c.text)], [counted(NAMED_SCREENS[5].q), filtersOf(NAMED_SCREENS[5].q).map(printFilter)], "the one picked opens with its words as filters");
  p.history.back();
  await p.until(() => p.count() === counted("Energy"), "the screen before it", b);
  for (const [item, text, say] of [["Copy a link", () => p.location.href, "The link is copied."], ["separated by commas", () => list.join(", "), "The tickers are copied."], ["Copy the question", () => "Energy", "The words are copied."]]) {
    p.press("#scCopy");
    p.press(p.item(item));
    await p.until(() => p.said() === say, say, b);
    b.same(p.win._clip, text(), item);
  }
  p.press("#scCopy");
  b.same(p.$$("#fxPop .sc-row").map((r) => r.querySelector("b").textContent).slice(-2), ["Add these to My list", "Save a file"], "a set can be kept in My list or saved");
  p.press(p.item("Save a file"));
  await p.until(() => p.saved.length, "a saved file", b);
  const file = p.saved.length ? (await p.saved[0].text()).replace(/^\ufeff/, "").split("\r\n") : [""];
  b.must(/^Ticker,/.test(file[0]) && !/Price|Close|\bIV\b|Market cap/i.test(file[0]), `it holds the tickers and the site's own measures alone: ${file[0]}`);
  b.same(file.slice(1, 1 + list.length).map((l) => l.split(",")[0]), list, "in the table's order");
  p.press(".sc-id .ui-info");
  b.must(p.txt("#fxPop").includes("Grey is every name") && p.txt("#fxPop").includes("dealers long calls, short puts"), "the info says how to read it, and which convention a dealer figure rests on");
  return finish(b, p);
}

const tick = () => new Promise((done) => setTimeout(done, 0));

async function phone(o) {
  const b = book(), p = await openPage(o, { size: [390, 844], touch: true }), sheet = () => p.$("#scSheet").open === true;
  b.same(p.heads(), ["t", "mcap", "chg"], "a row holds the name, the sort measure and the change");
  p.press("#scSort");
  p.press(p.$$("#fxPop .sc-row").find((r) => r.querySelector("b").textContent === "Price"));
  await p.still();
  b.same([p.heads(), p.names(1)[0]], [["t", "px", "chg"], namesOf("", [{ k: "px", d: -1 }])[0]], "sorted by price, a row shows the price");
  await p.go("IV percentile under 20", b);
  b.same(p.heads(), ["t", "ivp", "chg"], "a row shows the measure that was asked about");
  const long = p.history.length;
  p.press("#scMeas");
  b.must(sheet() && p.$("#scSheet").contains(p.$("#scMs")) && p.$("#scSheet .sc-on"), "Measures opens a sheet with the histograms and the switch of prices");
  p.press('#scSheet .sc-sec[data-s="Energy"]');
  await p.still();
  const both = "IV percentile under 20, Energy";
  b.same([p.count(), p.txt("#scSheetC")], [counted(both), counted(both)], "a filter set in it cuts the set, and the sheet says the count");
  p.press('#scSheet .sc-sec[data-s="Utilities"]');
  await p.still();
  p.history.back();
  await p.until(() => !sheet(), "Back closing the sheet", b);
  await p.still();
  b.same([p.count(), p.history.length - long, p.left], [counted("IV percentile under 20, Energy or Utilities"), 1, []], "Back closes it, keeps what was set in it as one step, and stays on the page");
  b.must(p.$("#scRail").contains(p.$("#scMs")), "and the histograms go home");
  const stood = [p.hash(), p.history.length];
  for (const twice of [false, true]) {
    p.press("#scMeas");
    p.press("#scSheetX");
    await tick();
    p.press("#scMeas");
    if (twice) { p.press("#scSheetX"); await tick(); }
    await p.still();
    if (!twice) { b.must(sheet(), "a sheet opened on the heels of the last one stands"); p.press("#scSheetX"); }
    await p.still();
    b.same([sheet(), p.hash(), p.history.length - 1, p.count(), p.left], [false, stood[0], stood[1], counted("IV percentile under 20, Energy or Utilities"), []], "and closing it takes one step of history back, never a filter");
  }
  p.press("#scRows tr .c-m");
  await p.still();
  b.must(sheet() && p.txt("#scSheetC") === "", "a tap on a row opens its quick look, with no count over the price");
  const line = () => p.$$("#scSheet .sc-p").find((x) => x.querySelector(".n").textContent === "Front slope"), told2 = () => p.$$("#scSheet .sc-def").map((x) => x.textContent), slope = MEASURES.find((m) => m.k === "fs");
  p.press(line());
  b.must(told2().length === 1 && told2()[0].includes(slope.def) && told2()[0] === line().title && line().nextElementSibling.className === "sc-def", `a press on a line says under it what it measures, where nothing can hover: ${told2()}`);
  p.press(p.$$("#scSheet .sc-p")[0]);
  b.must(told2().length === 1 && !told2()[0].includes(slope.def), "another line takes its place");
  p.press(p.$$("#scSheet .sc-p")[0]);
  b.same(told2(), [], "and a second press folds it away");
  const veil = p.$("#scSheet"), press = (from, to) => { from.dispatchEvent(new Ev("pointerdown", { bubbles: true, clientX: 9, clientY: 9 })); to.dispatchEvent(new Ev("click", { bubbles: true })); };
  press(p.$("#scSheet .sc-pp"), veil);
  await p.still();
  b.must(sheet(), "a press that began on the quick look and ended beside it leaves it open");
  press(veil, veil);
  await p.until(() => !sheet(), "a press beside the sheet closing it", b);
  await wait(40);
  p.press("#scRows tr .c-m");
  await p.still();
  p.press("#scSheetX");
  await p.until(() => !sheet(), "the cross closing the sheet", b);
  await wait(40);
  b.same([p.count(), p.left], [counted("IV percentile under 20, Energy or Utilities"), []], "and the screen is as it was");
  p.press("#scCount");
  await p.still();
  b.must(sheet() && p.$$("#scSheet .sc-p").length > 30, "the count opens the medians of the set where the pane is away");
  finish(b, p);
  const cut = await openPage(o, { size: [390, 844], touch: true, hash: "q=IV+percentile+under+60" });
  cut.$(".sc-chip .sc-cx").focus();
  cut.press(".sc-chip .sc-cx");
  await cut.still();
  b.must(cut.chips().length === 0 && cut.doc.activeElement.id !== "scQ", "removing a filter opens no keyboard");
  finish(b, cut);
  const slate = await openPage(o, { size: [1024, 768] }), asked = namesOf("")[7];
  slate.type(asked);
  await slate.still();
  slate.key("Enter");
  await slate.until(() => slate.$("#scSheet").open === true && slate.peek() === asked, "a typed name opening its quick look where no pane stands beside the names", b);
  finish(b, slate);
  const wide = await openPage(o, { size: [640, 960], touch: true, hash: "q=IV+percentile+under+60" });
  b.must(wide.heads().length > 4 && wide.heads()[1] === "ivp", `a wider phone shows as many measures as it has room for: ${wide.heads()}`);
  finish(b, wide);
  const row = await openPage(o, { hash: "q=IV+percentile+under+60" }), nth = 6;
  row.press(row.$$("#scRows tr").find((r) => r._at === nth).children[2]);
  await row.still();
  const t = row.peek();
  row.$("#scRows").scrollTop = 84;
  row.win.dispatchEvent(new Ev("pagehide"));
  b.same(row.history.state, { sc: { top: 84, t } }, "leaving the page keeps the row in focus and the place in the list");
  return finish(b, row);
}

async function nearby(o) {
  const b = book(), tall = 28, high = 700, near = (q) => nearly(TRUTH, filtersOf(q), CAP), rows = (p) => p.$$(".sc-near tbody tr").filter((r) => !r.hidden), names = (p) => rows(p).map((r) => r.querySelector(".sc-tk").textContent);
  const stands = (x) => (x.between ? `${x.between} ${x.between === 1 ? "name stands" : "names stand"} between` : "the next name out"), told = (q, room) => near(q).slice(0, room).map((x) => U.t[x.i]), roomOf = (lead, h2 = high, row = tall) => Math.floor((h2 - lead - 40) / row);
  const text = "IV percentile 20 to 25, RSI 40 to 60", f = filtersOf(text), n = namesOf(text), want = near(text), p = await openPage(o, { hash: "q=" + encodeURIComponent(text) }), room = roomOf(n.length * tall);
  await p.still();
  b.must(n.length > 5 && want.length > room && new Set(want.slice(0, room).map((x) => x.j)).size === 2, `the world holds a short list, and more names just outside it than there is room for: ${n.length}, ${want.length} for ${room}`);
  b.same([p.count(), p.names(99), names(p)], [counted(text), n, told(text, room)], "under a short list stand the names one filter short, nearest first, and neither the count nor the list holds them");
  b.same([p.txt(".sc-near h2"), p.$(".sc-near").style.top], ["Nearly inone filter short, nearest first", `${160 + n.length * tall}px`], "under their own name, right below the last one that passes");
  rows(p).forEach((r, at) => {
    const x = want[at], k = f[x.j].k, cells = r.children.filter((c) => c.dataset.k);
    b.same(cells.filter((c) => c.hasAttribute("data-miss")).map((c) => [c.dataset.k, c.textContent, c.title]), [[k, cellText(k, TRUTH.cells[k][x.i]), `${printFilter(f[x.j])}: ${stands(x)}`]], `${U.t[x.i]} says which figure misses, and by how many names`);
    b.same(cells.map((c) => c.textContent), cells.map((c) => cellText(c.dataset.k, TRUTH.cells[c.dataset.k][x.i])), "and prints the figures of the row it is");
  });
  const lit = p.$("#scMapC").getContext("2d").marks.filter((m) => m.kind === "light" && m.a > 0.5).length;
  b.same(lit, answer(TRUTH, f).pass.filter((i) => TRUTH.cells.vrp[i] !== null).length, "the scatter lights the names that pass alone");
  p.press("#scCopy");
  p.press(p.item("separated by commas"));
  await p.until(() => p.said() === "The tickers are copied.", "the copy", b);
  b.same(p.win._clip, n.join(", "), "and only they are copied");
  p.$("#scT").focus();
  p.key("End", "#scT");
  p.key("ArrowDown", "#scT");
  await p.still();
  b.same([p.peek(), p.doc.activeElement.textContent, p.txt("#scPeek .sc-lost")], [names(p)[0], names(p)[0], "Fails " + printFilter(f[want[0].j])], "the arrow goes on from the last name into them, and the quick look says what the name fails");
  const on = (key) => p.doc.activeElement.dispatchEvent(new Ev("keydown", { key, bubbles: true }));
  on("ArrowDown");
  await p.still();
  b.same([p.peek(), rows(p).map((r) => r.getAttribute("aria-current")).indexOf("true"), rows(p).filter((r) => r.querySelector("a").tabIndex === 0).length], [names(p)[1], 1, 1], "on through them, with one stop for the Tab key");
  on("ArrowUp");
  on("ArrowUp");
  await p.still();
  b.same([p.peek(), p.doc.activeElement.id], [n.at(-1), "scT"], "and back into the list");
  p.press(rows(p)[3].children[2]);
  await p.still();
  b.same([p.peek(), rows(p)[3].hasAttribute("aria-current")], [names(p)[3], true], "a press opens its quick look");
  for (const q of ["IV percentile under 60", "Energy", "Top 5 by market cap", "Insiders over $1M", "Energy, RSI over 95"]) {
    await p.go(q, b);
    await p.still();
    const own = namesOf(q).length, fits = roomOf(own ? own * tall : 128), list = fits >= 3 ? told(q, fits) : [];
    b.same([names(p), p.$(".sc-near").hidden], [list, !list.length], `${q}: ${own} pass, ${near(q).length} nearly`);
  }
  b.must(!p.$("#scNone").hidden && p.$(".sc-main").hasAttribute("data-near") && rows(p).length > 1 && p.txt("#" + p.$(".sc-near").getAttribute("aria-labelledby")) === "Nearestone filter short", "when no name passes the nearest stand under the message, however far, and are called that");
  finish(b, p);
  const ask = "Report within 5 sessions, IV percentile under 50", hand = await openPage(o, { size: [390, 844], touch: true, hash: "q=" + encodeURIComponent(ask) }), g = filtersOf(ask), close = near(ask).slice(0, roomOf(namesOf(ask).length * 52, 560, 52));
  await hand.still();
  b.same(rows(hand).map((r) => r.querySelector(".sc-co").textContent), close.map((x) => { const k = g[x.j].k; return `${MEASURES.find((m) => m.k === k).label} ${cellText(k, TRUTH.cells[k][x.i])}`; }), "on a phone the second line says what misses");
  hand.press(rows(hand)[0].children[1]);
  await hand.still();
  b.must(hand.$("#scSheet").open === true && hand.peek() === names(hand)[0], "and a tap opens its quick look");
  return finish(b, hand);
}

const PHRASES = ["iv percentile under 20", "rsi over 60", "tech", "energy or utilities", "not healthcare", "no report in 21", "report within 5 sessions", "top 10 by market cap", "bottom 5% iv rank", "price 20 to 60", "si over 2, tech", "option spread under 10%", "moves with " + U.t[5], "banana", "iv percentile under 1, rsi over 90", "delta over 2%", "up more than 1 typical day", "ivp", U.t[9], "insiders buying over $1m", "ivp 10-30; financials"];

async function wander(o) {
  const b = book(), met = { near: 0, none: 0, live: 0 };
  for (const seed of [212, 7, 41]) {
    const d = drawer(seed), hand = seed === 41, p = await openPage(o, { size: hand ? [390, 844] : [1440, 900], touch: hand }), log = [];
    const on = (el, key, more = {}) => el.dispatchEvent(new Ev("keydown", { key, bubbles: true, ...more })), some = (s) => { const l = p.$$(s).filter((e) => !e.hidden && !e.closest("[hidden]")); return l.length ? d.pick(l) : null; }, hit = (s) => { const e = some(s); if (e) p.press(e); return e && (e.getAttribute("aria-label") || e.textContent).slice(0, 40); };
    const enter = () => on(p.$("#scQ"), "Enter"), away = () => { on(p.$("#scQ"), "Escape"); on(p.$("#scQ"), "Escape"); };
    const ways = {
      say: () => { const q = d.pick(PHRASES); p.type(q); if (d.chance(0.6)) enter(); else if (d.chance(0.5)) away(); else p.$("#scT").focus(); return q; },
      change: () => { const was = hit(".sc-chip .sc-ct"); if (!was) return ""; if (d.chance(0.6)) p.type(d.pick(PHRASES)); if (d.chance(0.6)) enter(); else away(); return was; },
      drop: () => hit(".sc-chip .sc-cx"), sector: () => hit(".sc-sec"), named: () => hit(".sc-pill"), measure: () => hit(".sc-m .sc-mn"), prices: () => hit(".sc-on button"), clear: () => hit(".sc-clear"), row: () => hit("#scRows tr .c-m"), near: () => hit(".sc-near tbody tr .c-m"), partner: () => hit("#scPeek .sc-kb"), link: () => hit(".sc-do .sc-link"), line: () => hit(".sc-pk .sc-p"),
      order: () => { const e = some("#scHead [data-k]"); if (e) e.dispatchEvent(new Ev("click", { bubbles: true, shiftKey: d.chance(0.3) })); return e && e.dataset.k; },
      slide: () => { const e = some('.sc-m [role="slider"]'), k = d.pick(["ArrowRight", "ArrowLeft", "Home", "End", "PageUp", "PageDown"]); for (let i = 0; e && i < 6; i++) on(e, k); return e && e.getAttribute("aria-label") + " " + k; },
      walk: () => { p.$("#scT").focus(); for (let i = 0; i < 3; i++) on(p.doc.activeElement, d.pick(["ArrowDown", "ArrowDown", "End", "ArrowUp", "Escape"])); return ""; },
      back: () => { p.history.back(); return ""; }, forward: () => { p.history.forward(); return ""; }, shut: () => { if (p.$("#scSheet").open) p.press("#scSheetX"); return ""; },
    };
    for (let s = 0; s < 30; s++) {
      const way = d.pick(Object.keys(ways));
      log.push(`${way} ${ways[way]() || ""}`.trim());
      await p.still();
      if (p.$$(".sc-chip[data-draft]").length) continue;
      const h = new URLSearchParams(p.location.hash.slice(1)), live2 = h.get("on") === "live", truth = live2 ? LIVE : TRUTH, all = filtersOf(h.get("q") || ""), f = all.filter((x) => x.kind !== "near" || truth.u.t.includes(x.t)), sort = (h.get("sort") || "mcap:-1").split(",").map((x) => ({ k: x.split(":")[0], d: Number(x.split(":")[1]) }));
      if (sort.some((x) => x.k === "nm")) continue;
      const pass = answer(truth, f).pass.sort((x, y) => compareBy(truth, sort, x, y)).map((i) => truth.u.t[i]), what = live2 ? "live names" : "names", room = Math.floor(((hand ? 560 : 700) - (pass.length ? pass.length * (hand ? 52 : 28) : 128) - 40) / (hand ? 52 : 28)), close = f.length && room >= 3 ? nearly(truth, f, sort).slice(0, room).map((x) => truth.u.t[x.i]) : [];
      met.near += close.length > 0; met.none += !pass.length; met.live += live2;
      const got = [p.count(), p.chips().length, p.names(6), p.$(".sc-near").hidden ? [] : p.$$(".sc-near tbody tr").filter((r) => !r.hidden).map((r) => r.querySelector(".sc-tk").textContent)];
      if (!b.same(got, [`${all.length ? `${pass.length} of ${truth.u.n}` : truth.u.n} ${what}`, all.length, pass.slice(0, 6), close], `the address, the count, the list and those nearly in it agree, walk ${seed}, step ${s}, ${p.hash()} after ${log.slice(-4).join(" > ")}`)) break;
    }
    finish(b, p);
  }
  b.must(met.near > 5 && met.none > 1 && met.live > 3, `the walks met short lists, empty ones and live prices: ${JSON.stringify(met)}`);
  return b;
}

async function hostile(o) {
  const b = book(), bad = '<img src=x onerror="window.__hit=1">\u202egnp', p = await openPage(o, { world: { ...WORLD, names: { ...WORLD.names, nm: WORLD.names.nm.map(() => bad) } } });
  p.$("#scT").focus();
  p.key("ArrowDown", "#scT");
  await p.still();
  b.must(p.rows()[0].nm.includes("<img src=x"), `a company's name is printed as it came: ${p.rows()[0].nm}`);
  b.same([p.$$("#sc img").filter((x) => x.src === "x").length, p.$("#scPeek .sc-pt p").textContent.includes("<img src=x")], [0, true], "and never read as markup");
  return finish(b, p);
}

async function lights(o) {
  const go2 = async (p, text) => { p.location.hash = "q=" + encodeURIComponent(text); await p.until(() => / of 800 names/.test(p.count()), `the count of ${text}`, b); await p.still(); };
  const b = book(), many = worldOf({ seed: 29, n: 800 }), marks = (p) => p.$("#scMapC").getContext("2d").marks, over = (l, [w, h]) => l.reduce((c, m) => c + m.a * Math.PI * m.r * m.r, 0) / (w * h);
  for (const plot of [[440, 330], [372, 300], [720, 520]]) {
    const p = await openPage(o, { world: many, plot }), all = marks(p).filter((m) => m.kind === "light"), cover = over(all, plot);
    b.must(all.length > 700 && cover < 0.26, `at rest ${all.length} lights on ${plot.join(" by ")} stay apart: laid side by side they would cover ${cover.toFixed(2)} of it`);
    b.must(cover > 0.05 && Math.min(...all.map((m) => m.r)) > 1.8, "and none is too faint to see");
    const [least, most] = [Math.min(...all.map((m) => m.r)), Math.max(...all.map((m) => m.r))];
    b.must(most > 2.2 * least, `the largest company still outshines the smallest: ${most.toFixed(1)} to ${least.toFixed(1)}`);
    await go2(p, "IV percentile under 10");
    const band = marks(p).find((m) => m.kind === "line" && m.tone === "--sc-hand"), held = marks(p).filter((m) => m.kind === "light" && m.a > 0.2);
    if (!b.must(band, "the limit is a line across the picture")) { finish(b, p); return b; }
    const part = over(held, [band.at[0] - 50, plot[1] - 46]);
    b.must(held.length > 40 && part < 0.75, `${held.length} names in a band ${(band.at[0] - 50).toFixed(0)} wide stay apart as well: ${part.toFixed(2)}`);
    finish(b, p);
  }
  const few = await openPage(o), word = () => / Rank correlation /.test(few.$("#scMapC").getAttribute("aria-label"));
  for (const text of ["Top 10 by market cap", "Top 60 by market cap"]) {
    await few.go(text, b);
    await few.still();
    const n = answer(TRUTH, filtersOf(text)).pass.filter((i) => TRUTH.cells.vrp[i] !== null && TRUTH.cells.ivp[i] !== null).length;
    b.same([word(), few.$("#scMapC").getContext("2d").said.some((x) => /rank correlation/.test(x))], [n >= 20, n >= 20], `a rank correlation is told of ${n} names only when there are twenty`);
  }
  finish(b, few);
  const p = await openPage(o, { size: [1440, 900] }), hand = () => marks(p).filter((m) => m.kind === "line" && m.tone === "--sc-hand").map((m) => (m.at[0] === m.at[2] ? "across" : "up")).sort().join(" ");
  for (const [text, want] of [["IV percentile under 60", "across"], ["IV percentile 20 to 60", "across across"], ["IV less realised over 0 pts", "up"], ["IV percentile over 20, IV less realised \u221220 to 10 pts", "across up up"], ["RSI over 50", ""]]) {
    await p.go(text, b);
    await p.still();
    b.same([hand(), marks(p).some((m) => m.kind === "box")], [want, false], `${text}: a line for each limit that was set, and none for the ends of the picture`);
  }
  await p.go("IV percentile under 60", b);
  await p.still();
  const draw = (x, y, type) => p.$("#scMapC").dispatchEvent(new Ev(type, { bubbles: true, pointerType: "mouse", clientX: 990 + x, clientY: 120 + y }));
  draw(44, 120, "pointerdown");
  draw(51, 260, "pointermove");
  draw(51, 260, "pointerup");
  await p.still();
  const thin = p.chips().map((c) => filtersOf(c.text)[0]).find((f) => f.k === "ivp"), least = Math.min(...TRUTH.cells.ivp.filter((v) => v !== null));
  b.same(thin && [thin.lo, thin.hi], [null, least], `a box drawn along the edge of the picture asks for the first name there, and no figure below it: ${p.chips().map((c) => c.text)}`);
  await p.go("IV percentile under 60", b);
  await p.still();
  const lit = marks(p).filter((m) => m.kind === "light" && m.a > 0.5), dim = marks(p).filter((m) => m.kind === "light" && m.a <= 0.2), pass = answer(TRUTH, filtersOf("IV percentile under 60")).pass.filter((i) => TRUTH.cells.vrp[i] !== null);
  b.same([lit.length, dim.length > 20], [pass.length, true], "the names that pass are lit and the others are dim");
  return finish(b, p);
}

export const WALKS = Object.freeze({ hostile, rest, words, doors, address, sorting, brush, keys, bars, table, look, lights, since, extras, live, states, menus, phone, nearby, hands, wander });
