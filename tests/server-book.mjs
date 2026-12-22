import assert from "node:assert/strict";
import * as MEMBER from "../server/member-store.js";
import * as STORE from "../server/store.js";
import * as BOOKS from "../server/books.js";
import * as ROUTE from "../server/routes/flows-book.js";
import * as ME from "../server/routes/flows-me.js";
import * as QUOTES from "../shared/flows-book-quotes.js";
import * as SAY from "../shared/flows-book-say.js";
import * as LIVE from "../shared/flows-live-worker.js";
import * as HEALTH from "../scripts/flows-legs/health.mjs";
import { booksBattery, exampleBattery, packBattery, quotesBattery, rotationBattery, sealsBattery } from "./lib/book-server.mjs";
import { memberSchemaSql } from "./lib/member-world.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const REAL = { member: MEMBER, store: STORE, books: BOOKS, route: ROUTE, me: ME, quotes: QUOTES, say: SAY, live: LIVE, health: HEALTH }, schemaSql = memberSchemaSql(), quiet = console.error;
console.error = () => {};
let checks = 0;
for (const [name, battery] of [["books", booksBattery], ["rotation", rotationBattery], ["pack", packBattery], ["quotes", quotesBattery], ["seals", sealsBattery], ["example", exampleBattery]]) {
  const w = await battery(REAL, schemaSql);
  checks += w.count();
  assert.deepEqual(w.bad.slice(0, 10), [], `${name}: ${w.bad.length} of ${w.count()} fail`);
}

const FILES = { member: "server/member-store.js", store: "server/store.js", books: "server/books.js", route: "server/routes/flows-book.js", quotes: "shared/flows-book-quotes.js", say: "shared/flows-book-say.js", live: "shared/flows-live-worker.js", health: "scripts/flows-legs/health.mjs" };
const PLANTS = [
  ["member", booksBattery, "a write over a newer copy", [["updated_ms = excluded.updated_ms WHERE member_books.ver = ?5", "updated_ms = excluded.updated_ms WHERE ?5 >= 0"], ["WHERE ?5 = 0 OR EXISTS (SELECT 1 FROM member_books WHERE member_id = ?1)", "WHERE 1 OR EXISTS (SELECT 1 FROM member_books WHERE member_id = ?1)"]]],
  ["member", booksBattery, "books left behind by a delete", [["d.prepare(BOOKS_DELETE_SQL).bind(memberId), d.prepare(ASKS", "d.prepare(BOOKS_DELETE_SQL).bind(memberId + \"x\"), d.prepare(ASKS"]]],
  ["member", booksBattery, "a delete that deletes nothing", [["changes(await d.prepare(BOOKS_DELETE_SQL).bind(memberId).run())", "1"]]],
  ["member", booksBattery, "the old key's books never sealed again", [["FROM member_books WHERE kid <> ?1 LIMIT 50", "FROM member_books WHERE kid = ?1 LIMIT 50"]]],
  ["member", rotationBattery, "books left out of what is still under the old key", [["\"(SELECT count(*) FROM member_books WHERE kid <> ?1) AS books, \"", "\"0 AS books, \""]]],
  ["member", rotationBattery, "lists alone counted as what is left", [["remaining: left.lists + left.books + left.asks, books, asks, left }", "remaining: left.lists, books, asks, left: { ...left, books: 0 } }"]]],
  ["member", rotationBattery, "a question left under the old key and not counted", [["ASKS_SWEEP_SQL, ASKS_RESEAL_SQL);\n  const left = await leftUnder(d, kid);", "ASKS_SWEEP_SQL, ASKS_RESEAL_SQL);\n  const left = { ...(await leftUnder(d, kid)), asks: 0 };"], ["const ASKS_SWEEP_SQL = \"SELECT", "const ASKS_SWEEP_SQL = \"SELECT DISTINCT"], ["FROM member_asks WHERE kid <> ?1 LIMIT 50", "FROM member_asks WHERE kid = ?1 LIMIT 50"]]],
  ["member", rotationBattery, "a count made before the night's work", [["  const left = await leftUnder(d, kid);\n", ""], ["  const books = await sweepVault(d, kid, secrets, current, VAULTS.books, BOOKS_SWEEP_SQL, BOOKS_RESEAL_SQL);", "  const left = await leftUnder(d, kid);\n  const books = await sweepVault(d, kid, secrets, current, VAULTS.books, BOOKS_SWEEP_SQL, BOOKS_RESEAL_SQL);"]]],
  ["books", booksBattery, "books sealed as questions", [["sealText(VAULTS.books,", "sealText(VAULTS.asks,"]]],
  ["books", booksBattery, "a lost key shown as an empty book", [["return { doc: null, unreadable: true };", "return { doc: null, unreadable: false };"]]],
  ["books", booksBattery, "a book too large for its seal let through", [[".length <= VAULTS.books.bytes", ".length > 0"]]],
  ["route", booksBattery, "no version asked for", [["if (header === null || header === undefined) throw HttpError.of(\"precondition_required\");", "if (header === null || header === undefined) return 0;"]]],
  ["route", booksBattery, "another store's version accepted", [["/^\"b(0|", "/^\"[bq](0|"]]],
  ["route", booksBattery, "an unreadable copy written over", [["if (got.row && replaceUnreadable !== true && (await vault.openVault(env, got.row)).unreadable) throw", "if (false) throw"]]],
  ["route", booksBattery, "the device choice ignored", [["got.deviceOnly ? \"member_choice\" : null", "null"]]],
  ["route", booksBattery, "a document kept unread", [["if (!read.ok) throw HttpError.of(\"invalid_book\", undefined, undefined, { why: read.code });", "if (!read.ok) return view(id, { version: expected, doc: { at: 0, books: [] } });"]]],
  ["route", booksBattery, "books without a switch", [["limiter: \"MEMBER_STATE_READ\", flag: FLAG, write: false }), got", "limiter: \"MEMBER_STATE_READ\", flag: \"MEMBER_STATE_KEY\", write: false }), got"]]],
  ["route", booksBattery, "a write from anywhere", [["id = await gate(ctx, { limiter: \"MEMBER_STATE_WRITE\", flag: FLAG, write: true }), expected", "id = await gate(ctx, { limiter: \"MEMBER_STATE_WRITE\", flag: FLAG, write: false }), expected"]]],
  ["route", packBattery, "names in the log", [["code: \"store_unreadable\", names: names.length }", "code: \"store_unreadable\", names }"]]],
  ["route", packBattery, "a pack for anybody", [["  const pack = async (ctx) => {\n    await gate(ctx, { limiter: \"MEMBER_STATE_READ\", flag: FLAG, write: true });", "  const pack = async (ctx) => {"]]],
  ["route", packBattery, "a store that fails read as no names", [["if (!rows || !rows.length) {", "if (false) {"], ["return buildPack(names, rows);", "return buildPack(names, rows || []);"]]],
  ["route", quotesBattery, "a store that fails read as a name without quotes", [["if (trace.failed) {", "if (false) {"]]],
  ["route", quotesBattery, "a name in the quotes' log", [["{ route: \"/api/flows/book/quotes\", code: \"store_unreadable\" }", "{ route: \"/api/flows/book/quotes\", code: \"store_unreadable\", names }"]]],
  ["route", quotesBattery, "sizes taken with the names", [["Object.keys(body).join(\",\") === \"t\" ? readNames([body.t]) : null", "readNames([body.t])"]]],
  ["route", quotesBattery, "quotes for anybody", [["  const quotes = async (ctx) => {\n    await gate(ctx, { limiter: \"MEMBER_STATE_READ\", flag: FLAG, write: true });", "  const quotes = async (ctx) => {"]]],
  ["quotes", quotesBattery, "a position closed at the wrong side", [["close += w * r[w > 0 ? 0 : 1];", "close += w * r[w > 0 ? 1 : 0];"]]],
  ["quotes", quotesBattery, "a leg nobody quoted closed for nothing", [["if (!r) { close = null; break; }", "if (!r) continue;"]]],
  ["quotes", quotesBattery, "strikes read in cents", [["Math.round(leg.k * 1000)", "Math.round(leg.k * 100)"]]],
  ["quotes", quotesBattery, "a crossed quote kept", [[" && r[2] >= r[1]", ""]]],
  ["say", quotesBattery, "a cost called a gain", [["q.close > 0 ? `Closing there brings", "q.close !== 0 ? `Closing there brings"]]],
  ["health", sealsBattery, "the old key dropped while a book needs it", [["if (SEALED.every(([k]) => left[k] === 0))", "if (left.lists === 0)"]]],
  ["health", sealsBattery, "the old key dropped while a question needs it", [["if (SEALED.every(([k]) => left[k] === 0))", "if (left.lists + left.books === 0)"]]],
  ["live", sealsBattery, "the count told to every token", [["lab && sealsLeft ? sealsLeft(env) : null", "sealsLeft ? sealsLeft(env) : null"], ["  if (lab) {\n    body.labActiveAt = labActiveAt;", "  if (seals) body.sealsLeft = seals;\n  if (lab) {\n    body.labActiveAt = labActiveAt;"]]],
  ["store", packBattery, "whole cards read", [["THEN json_extract(payload, ${paths.map((p) => `'${p}'`).join(\", \")})", "THEN payload"]]],
  ["store", packBattery, "a trip a name", [["const statements = chunks(ids, NAME_LIST_CHUNK).map((g) => env.DB.prepare(partsSql(", "const statements = chunks(ids, 3).map((g) => env.DB.prepare(partsSql("]]],
  ["route", exampleBattery, "a card's first structure and not its first idea", [["card[1].find((x) => x && x.id === first)", "card[1][0]"]]],
  ["route", exampleBattery, "a short leg paid for", [["const cost = legs.reduce((a, l, i) => a + l.q * raw[i].mid, 0)", "const cost = legs.reduce((a, l, i) => a + Math.abs(l.q) * raw[i].mid, 0)"]]],
  ["route", exampleBattery, "five of one kind", [["const seen = new Set(), lead = found.filter((f) => !seen.has(f.family) && seen.add(f.family))", "const lead = found"]]],
  ["route", exampleBattery, "an example without its pack", [["pack: await packFor(env,", "pack: null && await packFor(env,"]]],
];
for (const [part, battery, name, edits] of PLANTS) {
  const mod = await loadMutated(FILES[part], edits);
  let bad;
  try { bad = (await battery({ ...REAL, [part]: mod }, schemaSql)).bad; } catch (error) { bad = ["threw " + error.message]; }
  assert.ok(bad.length > 0, "planted and not caught: " + name);
}
console.error = quiet;
console.log(`server-book: ok (${checks} assertions, ${PLANTS.length} planted builds caught)`);
