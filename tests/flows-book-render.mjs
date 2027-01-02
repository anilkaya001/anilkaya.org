import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as SCENES from "./lib/book-scenes.mjs";
import { browserFor } from "./lib/book-page.mjs";
import { watch } from "./lib/book-steps.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [part, parts] = (() => { const m = /^--part=(\d)\/(\d)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
const ONLY = process.env.BOOK_SCENE ? new RegExp(process.env.BOOK_SCENE) : null, PLANT = process.env.BOOK_PLANT ? new RegExp(process.env.BOOK_PLANT) : null;

const ALL = ["whole", "priced", "ends", "hedged", "bought", "typing", "shelves", "odd", "crowd", "race", "live", "still", "trouble", "ages", "attempt", "large", "late", "today", "phone", "sizes", "entries", "identity"];
const BOOK = "flows-book.js", FIELD = "flows-book-field.js", LIST = "flows-book-list.js", ENTRY = "flows-book-entry.js", STORE = "flows-book-store.js", SHEETS = "flows-book-sheets.js", PUT = "flows-book-put.js", CSS = "flows-book.css";
const FIGURES = { steps: ["figures"] }, ROWS = { steps: ["rows"] }, PICTURE = { steps: ["picture"] };
const PLANTS = [
  ["a sheet emptied by the one that closed before it", "whole", { steps: ["quick"] }, "flows-lux.js", [["() => { if (el.open) return; if (from && from.isConnected)", "() => { if (from && from.isConnected)"]]],
  ["a sheet that follows a place in the list", "identity", { only: [false], drop: false }, BOOK, [["opened = r.id; sheet.open", "opened = r.i; sheet.open"], ["const r = rows.find((x) => x.id === opened);", "const r = rows.find((x) => x.i === opened);"]]],
  ["an open card that stays with its place in the list", "identity", { only: [true], drop: false }, LIST, [["const idOf = (r) => r.id || String(r.key);", "const idOf = (r) => String(r.key);"]]],
  ["the two chances of profit changed over", "whole", ROWS, BOOK, [["own: w ? w.history : null, far: w ? w.far : false, opt: w ? w.options : null", "own: w && w.options !== null ? { p: w.options } : null, far: false, opt: w && w.history ? w.history.p : null"]]],
  ["shares of the loss line and not of the loss past it", "whole", ROWS, BOOK, [["tail: p ? p.es / tail.es : null", "tail: p ? p.es / tail.var : null"]]],
  ["yesterday's close where a live price is held", "whole", FIGURES, BOOK, [["if (!known(px) || !(px > 0)) continue;", "if (true) continue;"]]],
  ["a day too soon in the answer", "whole", FIGURES, BOOK, [["day: C.field.nodes[C.field.horizon].day, asOf", "day: C.field.nodes[C.field.horizon - 1].day, asOf"]]],
  ["the drivers in another order", "whole", FIGURES, BOOK, [["[\"names\", \"Names\"], [\"vol\", \"Volatility\"]", "[\"vol\", \"Names\"], [\"names\", \"Volatility\"]"]]],
  ["the picture's words from the wrong end", "whole", FIGURES, BOOK, [["`One path in twenty stands below ${q(0.05)}.`", "`One path in twenty stands below ${q(0.95)}.`"]]],
  ["a model's chance called the market's", "priced", {}, BOOK, [["const law = K.lawSaid(S.measure, S.names.length);", "const law = K.lawSaid(\"history\", S.names.length);"]]],
  ["the cost line upside down", "priced", {}, BOOK, [["S.cost !== null ? S.cost - S.value : null", "S.cost !== null ? S.value - S.cost : null"]]],
  ["the names in the address", "priced", {}, BOOK, [["const s = q.toString();", "q.set(\"t\", C.positions.map((p) => p.t).join()); const s = q.toString();"]]],
  ["the names in a question's address", "whole", { steps: [] }, BOOK, [["fetch(\"/api/flows/book/\" + what,", "fetch(\"/api/flows/book/\" + what + \"?t=\" + [].concat(t).join(),"]]],
  ["a logo asked for by name", "whole", { steps: [] }, LIST, [["src: logos[t] });", "src: \"/flows/logo?t=\" + t });"]]],
  ["a name written to the console", "whole", { steps: [] }, BOOK, [["C.pack = packs.all; go(); return;", "C.pack = packs.all; console.info(list.join()); go(); return;"]]],
  ["the past as it was worth and not as a change", "whole", PICTURE, BOOK, [["v: p.value - S.value })", "v: p.value - S.past[0].value })"]]],
  ["a date drawn a session early", "whole", PICTURE, FIELD, [["\"bk-day is-report\" : \"bk-day\", d: `M${f1(X(D.along[j]))} ", "\"bk-day is-report\" : \"bk-day\", d: `M${f1(X(D.along[Math.max(0, j - 1)]))} "]]],
  ["light with its losses above", "whole", PICTURE, FIELD, [["const away = (zero - r - 0.5) / rows", "const away = (r + 0.5 - zero) / rows"]]],
  ["a line's chance read from below", "whole", PICTURE, FIELD, [["text: K.share(l.p) }", "text: K.share(1 - l.p) }"]]],
  ["the light of another horizon", "whole", PICTURE, FIELD, [["last: box.last, cols, rows", "last: box.last * 0.8, cols, rows"]]],
  ["a cursor that reads the day before", "whole", { steps: ["cursor"] }, FIELD, [["day: D.dates[cursor.j], j: cursor.j, at }", "day: D.dates[cursor.j], j: Math.max(0, cursor.j - 1), at }"]]],
  ["headings that put nothing in order", "whole", { steps: ["order"] }, LIST, [["sorted: (key, first) => A.sortBy(key, first)", "sorted: () => {}"]]],
  ["moves of the market under another name's heading", "whole", { steps: ["moves"] }, BOOK, [["ask({ kind: \"grid\", id: run, driver: V.driver, shock: V.shock })", "ask({ kind: \"grid\", id: run, driver: null, shock: V.shock })"]]],
  ["an edit that goes to the end of the book", "whole", { steps: ["change"] }, BOOK, [["K.swapPosition(doc, at, editing, pos)", "K.putPosition(K.dropPosition(doc, at, editing).doc, pos)"]]],
  ["a page taller than its screen", "sizes", { list: [[1440, 820]] }, CSS, [[".bk { flex: 1; min-height: 0;", ".bk { flex: 1 0 1100px; min-height: 1100px;"]]],
  ["a second table after a phone's width", "sizes", { list: [[1440, 900]] }, LIST, [["if (o.rows.firstChild !== total) o.rows.replaceChildren(total, body);", "if (o.rows.firstChild !== total) { o.rows.replaceChildren(total, body); made = false; }"]]],
  ["an example that does not say so", "typing", { short: true }, BOOK, [["`An example from ${C.pack ? K.sayDay(C.pack.session) : \"the last session\"}. Type a position to start your own.`", "\"\""]]],
  ["an example that can be edited", "typing", { short: true }, BOOK, [["edit: mine() ?", "edit: true ?"]]],
  ["a date moved without a word", "typing", {}, ENTRY, [["return d.ok ? { state: \"ok\", pos: d.pos, took: d.took, unlisted: d.unlisted } : { state: \"date\", pos: r.pos, date: d };", "if (d.ok) return { state: \"ok\", pos: d.pos, took: d.took, unlisted: d.unlisted }; const near = K.resolvePosition(K.withDate(r.pos, d.spec, d.near[0]), days, asOf); return { state: \"ok\", pos: near.pos, took: [], unlisted: false };"]]],
  ["the expiry taken not said once kept", "typing", {}, ENTRY, [["${r.verb || \"added\"}.${took}`", "${r.verb || \"added\"}.`"]]],
  ["the price of a lot believed on the line", "typing", {}, ENTRY, [["mine !== asked || each === null ||", "true ||"]]],
  ["and in a pasted list", "typing", {}, SHEETS, [["good.forEach((r, i) => { r.each = each[i]; });", ""]]],
  ["rows that could not be read thrown away", "typing", {}, BOOK, [["unread = left;", "unread = [];"]]],
  ["a delete that leaves the account copy", "shelves", {}, STORE, [["if (S.canAccount || S.place === \"account\") {\n      const gone", "if (false) {\n      const gone"]]],
  ["the device's copy left behind", "shelves", {}, STORE, [["window.IEWTStorage.clearFlowsBooks(S.member);\n      S.place = \"account\"", "S.place = \"account\""]]],
  ["the account offered where there is no key", "shelves", {}, SHEETS, [["if (S.canAccount || S.place === \"account\") {", "if (true) {"]]],
  ["a removal by its place alone", "race", {}, BOOK, [["said1(K.dropPosition(doc, row.i, row.pos))", "({ ok: true, doc: { ...doc, books: doc.books.map((b, i) => (i === doc.at ? { n: b.n, p: b.p.filter((p, j) => j !== row.i) } : b)) } })"]]],
  ["an edit that leaves the reader in the list", "whole", { steps: ["change"] }, BOOK, [["sheet.close(() => entry.edit(row.i, text, row.pos.o === asOf()));", "sheet.close(); entry.edit(row.i, text, row.pos.o === asOf());"]]],
  ["an undo over another tab's work", "race", {}, BOOK, [["K.sameBooks({ ...doc, at: 0 }, { ...after, at: 0 }) ?", "true ?"]]],
  ["a live price that never reaches the book", "live", {}, BOOK, [["if (rt) rt.on(\"px\", tick);", ""]]],
  ["a held name asked of the live line", "live", {}, BOOK, [["now.rt.connect({ topics: [\"px\"] })", "now.rt.connect({ topics: [\"px\"], focus: C.positions[0].t })"]]],
  ["paths left behind by a large move", "live", {}, BOOK, [["Math.abs(C.sheet.value - ranFor) > DRIFT * D.sd; };", "false; };"]]],
  ["a picture that never stops fading in", "still", {}, FIELD, [["if (k < 1) raf = requestAnimationFrame(step); else was = null;", "raf = requestAnimationFrame(step);"]]],
  ["an expired leg not said", "odd", {}, BOOK, [["said: idle.has(i) ? K.IDLE_SHORT[idle.get(i)] : over ? K.IDLE_SHORT.expired : null", "said: null"]]],
  ["a withheld curve not mentioned", "odd", {}, SHEETS, [["const lines = [...marks.map((m) => K.MARK_WORDS[m]).filter(Boolean), ", "const lines = ["]]],
  ["a copy that cannot be opened taken for an empty one", "trouble", { only: ["unread"] }, STORE, [["unreadable: unreadable === true });", "unreadable: false });"], ["(held || unreadable) ? \"account\"", "held ? \"account\""]]],
  ["no page where a worker is refused", "trouble", { only: ["refused"], ms: 25000 }, BOOK, [["} catch { return here(); }\n    })();", "} catch { return () => {}; }\n    })();"]]],
  ["a dead worker left dead", "trouble", { only: ["lost"], ms: 25000 }, BOOK, [["desk = here(); if (held) ask(held); };", "};"]]],
  ["a sold leg priced as a bought one", "entries", {}, PUT, [["a + (l.side < 0 ? -1 : 1) * (l.qty || 1) * l.mid", "a + (l.qty || 1) * l.mid"]]],
  ["Strategy without its way into the Book", "entries", {}, "flows-strategy.js", [["put ? put.button(spec) : null, open]", "open]"]]],
  ["the price of a lot kept as the price of a share", "entries", {}, "flows-strategy.js", [["Math.round(shown.cost / LOT * 1e4) / 1e4", "shown.cost"]]],
  ["the Book's files loaded before a press", "entries", {}, PUT, [["window.FlowsUI = Object.freeze(Object.assign({}, UI, { bookPut:", "UI.defer(\"book-store\", { when: \"now\" });\n  window.FlowsUI = Object.freeze(Object.assign({}, UI, { bookPut:"]]],
  ["a range no longer said beside the worst twentieth", "whole", FIGURES, BOOK, [["ends = R && many ?", "ends = false ?"]]],
  ["the change named by the clock and not by its prices", "whole", FIGURES, BOOK, [["prices: C.prices, seen: C.at,", "prices: C.prices, seen: null,"]]],
  ["a figure of the paths to the dollar", "whole", FIGURES, BOOK, [["K.drawn(-T.es, true)), h(\"span\"", "K.usd(-T.es, true)), h(\"span\""]]],
  ["the other reading said to be this one", "whole", FIGURES, BOOK, [["twinFrames = O ? K.picture.framesOf(twinF, last) : null", "twinFrames = O ? field.frames() : null"]]],
  ["the other reading in this one's colour", "whole", FIGURES, BOOK, [["other: O ? { frames: twinFrames, done: f.done, tone: cold(O.measure) }", "other: O ? { frames: twinFrames, done: f.done, tone: cold(S.measure) }"]]],
  ["the other reading as tall as this one", "whole", FIGURES, FIELD, [["[d, b] = P.slicesOf([o, beside].filter(Boolean), o.at, { lo: o.lo, hi: o.hi, bins })", "[d, b] = [o, beside].filter(Boolean).map((one) => P.slicesOf([one], o.at, { lo: o.lo, hi: o.hi, bins })[0])"]]],
  ["a profit of part of the book called the whole's", "whole", ROWS, BOOK, [["of: S.priced && S.priced < S.held ? `${S.priced} of ${S.held}` : null", "of: null"]]],
  ["bars cut to make room for a word", "large", { sizes: [[1440, 900]] }, LIST, [["W = Math.max(16, c.w - ctx.tailRoom)", "W = Math.max(16, c.w - (off ? 84 : ctx.tailRoom))"]]],
  ["an offset said two ways", "large", { sizes: [[1440, 900]] }, SHEETS, [["K.tailSaid(r.tail)", "K.share(r.tail)"]]],
  ["a picture that shrinks when its range comes", "whole", { steps: ["steady"] }, BOOK, [["(C.trial || key in C.more ? \"\" : h(", "(key ? \"\" : h("]]],
  ["positions without a value counted as valued", "odd", {}, BOOK, [["valued = C.sheet ? C.sheet.rows.length : n;", "valued = n;"]]],
  ["a phone's dotted lines without a name", "phone", {}, FIELD, [["if (box.small) list.sort((a, b) =>", "if (box.small) return;\n      if (box.small) list.sort((a, b) =>"]]],
  ["a range rounded past its own figure", "whole", { steps: ["reading"] }, BOOK, [["K.rangeSaid(-R[0], -R[1])", "`${K.about(-R[0], true)} to ${K.about(-R[1], true)}`"]]],
  ["option prices said to rest on the history", "whole", { steps: ["reading"] }, BOOK, [["S.measure === \"options\" ? \"Past correlation allows \" : \"The history allows \"", "\"The history allows \""]]],
  ["a model's value printed like a market's", "whole", ROWS, LIST, [["[r.rough ? \"model\" : null, ", "["]]],
  ["a column where nothing moves", "whole", ROWS, LIST, [[".filter(([m]) => m !== 0 || (G && G.shock !== \"none\"))", ""]]],
  ["a loss drawn dimmer than a gain as likely", "whole", PICTURE, FIELD, [["for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (bright(c, m, bg) < least) lo = m; else hi = m; }", "lo = hi;"]]],
  ["days behind narrower than days ahead", "whole", PICTURE, FIELD, [["- 1 - i) * box.each;", "- 1 - i) * box.each * 0.6;"]]],
  ["a note laid over the axis", "priced", {}, FIELD, [["box.y0 + o)).find(clear);", "box.y0 + o)).find(clear) && Y(ticks.at[0]);"]]],
  ["no word of the days before", "whole", { steps: ["cursor"] }, BOOK, [["some: K.picture.someClose(frames, more.reach || null, at, c.v, down)", "some: null"]]],
  ["a picture that shrinks when its record comes", "whole", { steps: ["steady"] }, BOOK, [["record.hidden = false;\n    recordSaid", "record.hidden = !r;\n    recordSaid"]]],
  ["a record on a scale nobody is told of", "whole", { steps: ["record"] }, FIELD, [["Y = (v) => 1 + (hi - v) * per, mid = f1(Y(0));", "at = 1 + hi * per, Y = (v) => at - Math.sign(v) * Math.sqrt(Math.abs(v) / Math.max(1, ...far.map(Math.abs))) * (v > 0 ? at - 1 : H - 1 - at), mid = f1(Y(0));"]]],
  ["a day's loss against another day's line", "whole", { steps: ["record"] }, FIELD, [["of = (d, v) => v / (Math.abs(d.cut) || 1)", "of = (d, v) => v / (Math.abs(r.list[0].cut) || 1)"]]],
  ["one winning day that flattens every loss", "bought", {}, FIELD, [["hi = Math.min(4, Math.max(0, ...far))", "hi = Math.max(0, ...far)"]]],
  ["a bar cut with no sign of it", "bought", {}, FIELD, [["`7M${x} 4V1`", "\"1\""]]],
  ["a record that never shows a miss", "whole", { steps: ["record"] }, FIELD, [["out = all.filter(([d]) => d.got < d.cut);", "out = [];"]]],
  ["a bid printed as the ask", "whole", { steps: ["row"] }, SHEETS, [["q ? F.px(q[0], 2) : l.y", "q ? F.px(q[1], 2) : l.y"]]],
  ["prices past their time still used", "ages", { only: ["stale"] }, BOOK, [["[\"live\", \"fresh\", \"closed\"].includes(line.state(now))", "true"]]],
  ["one time said for every price", "ages", { only: ["weekend"] }, BOOK, [["return priced.length === names.length ?", "return true ?"]]],
  ["a price called live on a Saturday", "ages", { only: ["weekend"] }, BOOK, [["`${closes}, ${priced.length} of ${names.length} at ${at}`", "`Live ${at}`"]]],
  ["a late price without its own time", "ages", { only: ["late"] }, BOOK, [["lag: r.live && C.at - C.times[pos.t] > LAG_MS", "lag: false"]]],
  ["a page that waits for the next price to look again", "ages", { only: ["later"] }, BOOK, [["    wakeAt(line);\n    return moved;", "    return moved;"]]],
  ["a newer night missed while the page is open", "ages", { only: ["nightly"] }, BOOK, [["renew(body.keys && body.keys.meta ? body.keys.meta.session : null);", ""]]],
  ["the book without it read as the book with it", "attempt", {}, BOOK, [["K.drawnPair(-C.field.tail[k], -f.tail[k])", "K.drawnPair(-f.tail[k], -C.field.tail[k])"]]],
  ["a line left out and kept anyway", "attempt", {}, BOOK, [["() => { untry(); entry.focus(); });", "() => { entry.add(); });"]]],
  ["two things to press while a line is tried", "attempt", {}, ENTRY, [["!== \"ok\") return; add.hidden = o.tried();", "!== \"ok\") return; add.hidden = false;"]]],
  ["a face that arrives late leaves the columns its stand-in guessed", "late", {}, LIST, [["        if (lettering()) continue;\n", ""]]],
  ["millions cut at a tablet's width", "large", { sizes: [[1024, 768]] }, LIST, [["if (need > c.clientWidth && need > (room[slot] || 0)) {", "if (false) {"]]],
  ["a tablet's switch that changes nothing", "large", { sizes: [[1024, 768]] }, LIST, [["view(next) { view = next; paint(); },", "view(next) { view = next; },"]]],
  ["moves left out on a phone", "large", { sizes: [[390, 844]] }, LIST, [["movesOf(G).map(([m, j]) => {\n        const v = at.cells[j]", "movesOf(G).slice(0, 4).map(([m, j]) => {\n        const v = at.cells[j]"]]],
  ["an option on its last day with no word", "today", {}, LIST, [["w ? h(\"em\", { class: \"bk-watch\"", "false ? h(\"em\", { class: \"bk-watch\""]]],
  ["rows wider than the phone", "phone", {}, CSS, [[".bk-card summary { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto;", ".bk-card summary { display: grid; grid-template-columns: 28px 640px auto;"]]],
  ["a finger's room lost", "phone", {}, CSS, [[".bk-pick { min-height: 44px; }", ".bk-pick { min-height: 32px; }"]]],
  ["a ring cut by the sheet", "typing", {}, CSS, [[".bk-area:focus-visible { outline-offset: -2px; }", ".bk-area:focus-visible { outline-offset: 2px; }"]]],
  ["the most a book can make said to be the most it can lose", "ends", {}, BOOK, [["k: \"At expiry it can lose\", v: e.lose", "k: \"At expiry it can lose\", v: e.make"]]],
  ["the same of one position", "ends", {}, SHEETS, [["fact(\"It can lose\", ends.lose", "fact(\"It can lose\", ends.make"]]],
  ["the two ends laid over the moves of the market", "ends", {}, BOOK, [["if (said.length) line.hidden = head.scrollWidth > head.clientWidth || meta.scrollWidth > meta.clientWidth || tools.width > 0 && tools.left < box.right;", ""]]],
  ["the two ends left out on a phone", "ends", {}, BOOK, [["...(narrow.matches ? endsOf(S) : []),", ""]]],
  ["a range that does not say what it leaves out", "whole", FIGURES, BOOK, [["h(\"small\", { class: \"bk-past\" }, K.RANGE_ENDS)", "\"\""]]],
  ["a sign on one line and its amount on the next", "ends", {}, CSS, [[".bk-f b i { font-style: normal; white-space: nowrap; }", ".bk-f b i { font-style: normal; }"]]],
  ["a sentence that takes the picture's room", "ends", {}, CSS, [[".bk-lead .bk-past { display: none; }", ""]]],
  ["a heading that sorts by nothing", "trouble", { only: ["pack"] }, LIST, [["by: ctx.grid ? (r) =>", "by: true ? (r) =>"]]],
  ["a removed row held struck under the pointer", "identity", { only: [] }, BOOK, [["list.release();", ""]]],
  ["two equal positions under one name", "identity", { only: [] }, BOOK, [["id: id(JSON.stringify(pos)), i, pos", "id: JSON.stringify(pos), i, pos"]]],
  ["moves shown that stay with their place in the list", "identity", { only: [true], drop: false }, LIST, [["at = all.find((r) => idOf(r) === of) || sum", "at = all.find((r) => String(r.key) === of) || sum"], ["of = idOf(all.find((r) => String(r.key) === e.target.value) || sum);", "of = e.target.value;"]]],
];

const at = (file) => `/assets/${file.endsWith(".css") ? "css" : "js"}/${file}`;
function edited(file, edits) {
  let text = fs.readFileSync(path.join(ROOT, at(file)), "utf8");
  for (const [a, b] of edits) { assert.equal(text.split(a).length, 2, `planted build of ${file}: the text to change occurs ${text.split(a).length - 1} times (${a.slice(0, 80)})`); text = text.replace(a, () => b); }
  return text;
}

const jobs = [...ALL.filter((n) => !ONLY || ONLY.test(n)).map((n) => ({ scene: n })), ...PLANTS.filter(([n]) => (!ONLY || PLANT) && (!PLANT || PLANT.test(n))).map(([name, scene, o, file, edits]) => ({ name, scene, o, file, text: edited(file, edits) }))];
const mine = (PLANT ? jobs.filter((j) => j.name) : jobs).filter((j, i) => parts === 1 || (j.name ? i % (parts - 1) + 1 === part : part === 0));
const browser = await browserFor();
const wrong = [];
let held = 0, caught = 0;
try {
  for (const j of mine) {
    const L = watch(), from = Date.now();
    if (!j.name) {
      try { await SCENES[j.scene](L, browser); } catch (error) { L.bad.push(String(error.stack || error).replace(/\u001b\[\d+m/g, "").split("\n").filter((l, i) => i === 0 || l.includes("book-") || /^\s+- /.test(l)).slice(0, 24).map((l) => l.trim()).join(" ").slice(0, 2400)); }
      wrong.push(...L.bad.map((m) => `${j.scene}: ${m}`)); held += L.n;
    }
    else {
      let bad;
      try { await SCENES[j.scene](L, browser, { ...j.o, mutate: { [at(j.file)]: () => j.text } }); bad = L.bad; } catch (error) { bad = [...L.bad, String(error)]; }
      if (bad.length) caught++; else wrong.push(`planted and not caught: ${j.name}`);
      if (process.env.BOOK_SAY && bad.length) console.log(`caught | ${j.name} | ${bad[0].slice(0, 170)}`);
    }
    if (process.env.BOOK_SAY) console.log(`${j.name || j.scene}: ${Math.round((Date.now() - from) / 1000)} s, ${L.n}`);
  }
} finally { await browser.close(); }
assert.deepEqual(wrong, [], `${wrong.length} fail`);
console.log(`flows-book-render: ok (${held} assertions, ${caught} planted builds caught)`);
