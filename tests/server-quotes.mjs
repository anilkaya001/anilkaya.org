import assert from "node:assert/strict";
import { createRouter } from "../server/router.js";
import { HttpError, json } from "../server/http.js";
import { flowsReadRows } from "../server/routes/flows-read.js";
import * as QUOTES from "../shared/flows-quotes.js";
import { snapBody } from "../shared/flows-preclose.js";
import { parseSymbol } from "../shared/flows-quant-card.js";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0, planted = 0;
const ok = (c, m) => { if (!c) assert.fail(m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const thrown = async (fn) => { try { await fn(); } catch (e) { return e; } return null; };

const SESSION = "2026-12-18", READ = Date.parse("2026-12-18T20:38:05.675Z"), EXP = "2027-01-15";
const sym = (root, day, type, K) => root + day.slice(2, 4) + day.slice(5, 7) + day.slice(8, 10) + type + String(Math.round(K * 1000)).padStart(8, "0");
const chain = [];
for (const day of ["2026-12-24", EXP, "2027-02-19"]) for (const K of [90, 95, 97.5, 100, 105, 112.5]) for (const type of ["C", "P"]) {
  const v = Math.max(0.2, type === "C" ? 101 - K : K - 101) + 1;
  chain.push({ option_symbol: sym("SYA101", day, type, K), nbbo_bid: String(v), nbbo_ask: String(v + 0.1) });
}
chain.push({ option_symbol: sym("SYA1011", EXP, "C", 100), nbbo_bid: "9", nbbo_ask: "9.5" });
const snap = (over = {}) => ({ ...snapBody({ ticker: "SYA101", sessionDate: SESSION, at: READ, px: 101.3, rows: chain, fixture: true }), ...over });

const leaf = {
  read({ quotesOf, optionSymbol, optionRoot }) {
    const out = quotesOf(snap(), { ticker: "SYA101", expiry: EXP, allowFixture: true });
    eq([out.status, out.ticker, out.expiry, out.sessionDate, out.generatedAt, out.px, out.root], ["ok", "SYA101", EXP, SESSION, "2026-12-18T20:38:05.675Z", 101.3, "SYA101"], "the expiry asked, with its session and read time");
    const want = chain.map((r) => ({ r, p: parseSymbol(r.option_symbol) })).filter(({ p }) => p.ticker === "SYA101" && p.expiry === EXP)
      .map(({ r, p }) => [p.strike, p.type, Number(r.nbbo_bid), Number(r.nbbo_ask)]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1));
    eq(out.rows, want, "its rows by strike, calls before puts");
    ok(out.rows.length === 12 && out.rows.some((r) => r[0] === 97.5), "half strikes survive");
    ok(out.other === 1, "an adjusted root is counted and left out");
    eq(out.expiries, [["2026-12-24", 12], [EXP, 12], ["2027-02-19", 12]], "every expiry the snapshot holds");
    ok(quotesOf(snap(), { ticker: "SYA101", expiry: "2027-03-19", allowFixture: true }).status === "none", "an expiry it lacks is said");
    eq(quotesOf(null, { ticker: "SYA101", expiry: EXP }), { status: "absent", ticker: "SYA101", expiry: EXP, sessionDate: null }, "no snapshot");
    for (const [over, why] of [[{ v: 9 }, "version"], [{ ticker: "SYB202" }, "ticker"], [{ generatedAt: "2026-12-18T21:10:00Z" }, "after-close"], [{ generatedAt: "2026-12-18T15:10:00Z" }, "too-early"], [{ px: null }, "no-spot"], [{ q: [] }, "empty"], [{ sessionDate: null }, "time"]]) {
      const o = quotesOf(snap(over), { ticker: "SYA101", expiry: EXP, allowFixture: true });
      ok(o.status === "unusable" && o.why === why && !o.rows, `a snapshot is refused for ${why}: ${o.status} ${o.why}`);
    }
    ok(quotesOf(snap(), { ticker: "SYA101", expiry: EXP }).why === "fixture", "a fixture is refused off a test host");
    const early = quotesOf(snap({ sessionDate: "2026-12-24", generatedAt: "2026-12-24T17:40:00Z" }), { ticker: "SYA101", expiry: EXP, allowFixture: true });
    ok(early.status === "ok", "an early close is the session's own close");
    ok(optionRoot("BRK.B") === "BRKB" && optionSymbol("BRK.B", EXP, "P", 487.5) === "BRKB270115P00487500", "a class share's option symbol");
    for (const r of want) ok(parseSymbol(optionSymbol("SYA101", EXP, r[1], r[0])).strike === r[0], "a symbol reads back");
  },
};

const HOST = "https://flows.test";
function cacheFake() {
  const held = new Map();
  return { held, async match(k) { const h = held.get(k.url); return h ? new Response(h.body, { headers: h.headers }) : undefined; }, async put(k, r) { held.set(k.url, { body: await r.text(), headers: Object.fromEntries(r.headers) }); } };
}
async function drive(rowsOf, { row = snap(), prev = null, fail = false } = {}) {
  const cache = cacheFake(), reads = [], waits = [];
  globalThis.caches = { default: cache };
  const deps = {
    readServed: async (env, key) => {
      reads.push(key);
      if (fail) throw new HttpError(503, "store_unreadable", "gone");
      const held = key.startsWith("quotes-prev:") ? prev : row;
      return held === null ? null : { payload: typeof held === "string" ? held : JSON.stringify(held), updatedAt: READ - (held === prev ? 86400000 : 0), fresh: { klass: "nightly" } };
    },
    nightlyFreshHeaders: (s) => ({ "X-Fresh-Class": s.fresh.klass }), passthrough: (s) => json(JSON.parse(s.payload)), storeGone: () => new HttpError(503, "store_unreadable", "gone"),
  };
  const router = createRouter(rowsOf(deps));
  const ask = async (path, { method = "GET", member = true } = {}) => {
    const url = new URL(HOST + path), ctx = { waitUntil: (p) => waits.push(p) };
    const res = await router.handle({ request: new Request(url, { method }), env: {}, url, ctx }, { flows: async () => (member ? { u: "reader" } : null) });
    await Promise.all(waits);
    return res;
  };
  return { ask, reads, cache };
}

const route = {
  async answers({ flowsReadRows: rowsOf }) {
    const w = await drive(rowsOf), res = await w.ask("/api/flows/quotes?t=sya101&exp=" + EXP), body = await res.json();
    ok(res.status === 200 && body.status === "ok" && body.rows.length === 12 && res.headers.get("X-Payload-Updated") === String(READ) && res.headers.get("X-Fresh-Class") === "nightly", "one expiry with its write time and freshness");
    eq(w.reads, ["quotes:SYA101"], "one stored row is read");
    const again = await w.ask("/api/flows/quotes?t=SYA101&exp=" + EXP);
    eq(await again.json(), body, "the kept copy is the same answer");
    ok(again.headers.get("X-Fresh-Class") === "nightly" && w.reads.length === 1, "and costs no read");
    eq([...w.cache.held.values()][0].headers["cache-control"], "max-age=300", "kept five minutes");
    await w.ask("/api/flows/quotes?t=SYA101&exp=2027-02-19");
    ok(w.reads.length === 2 && w.cache.held.size === 2, "each expiry is its own copy");
  },
  async refuses({ flowsReadRows: rowsOf }) {
    const w = await drive(rowsOf);
    for (const day of ["2026-12-32", "20261218", "", "soon"]) {
      const e = await thrown(() => w.ask("/api/flows/quotes?t=SYA101&exp=" + EXP + "&session=" + day));
      ok(e && e.status === 400 && e.code === "invalid_session" && /session must be/.test(e.message), `a session that is not a day is refused: ${day || "empty"}`);
    }
    for (const [path, status, code] of [["?t=SYA101", 400, "invalid_expiry"], ["?t=SYA101&exp=2027-02-30", 400, "invalid_expiry"], ["?t=SYA101&exp=20270115", 400, "invalid_expiry"], ["?exp=" + EXP, 400, "invalid_ticker"], ["?t=%3Cb%3E&exp=" + EXP, 400, "invalid_ticker"]]) {
      const e = await thrown(() => w.ask("/api/flows/quotes" + path));
      ok(e && e.status === status && e.code === code, `${path} is ${code}: ${e && e.code}`);
    }
    ok(w.reads.length === 0, "a bad request reads nothing");
    const anon = await thrown(() => w.ask("/api/flows/quotes?t=SYA101&exp=" + EXP, { member: false })), post = await thrown(() => w.ask("/api/flows/quotes?t=SYA101&exp=" + EXP, { method: "POST" }));
    ok(anon.status === 401 && post.status === 405, "members only, and only to read");
  },
  async evening({ flowsReadRows: rowsOf }) {
    const EVE = "2026-12-21", at = (day, hour) => Date.parse(day + "T" + hour + ":00Z");
    const now = snap({ sessionDate: EVE, generatedAt: new Date(at(EVE, "20:40")).toISOString(), px: 109.9 }), before = snap();
    const path = "/api/flows/quotes?t=SYA101&exp=" + EXP, w = await drive(rowsOf, { row: now, prev: before });
    const held = await (await w.ask(path + "&session=" + SESSION)).json();
    ok(held.status === "ok" && held.sessionDate === SESSION && held.px === 101.3 && held.rows.length === 12, `the evening's reader gets the quotes of the card's own session: ${held.sessionDate}`);
    eq(w.reads, ["quotes:SYA101", "quotes-prev:SYA101"], "at two rows, by primary key");
    const same = await w.ask(path + "&session=" + SESSION);
    ok(w.reads.length === 2 && same.headers.get("X-Payload-Updated") === String(READ - 86400000), "kept with the write time of the row it came from");
    const fresh = await (await w.ask(path + "&session=" + EVE)).json();
    ok(fresh.sessionDate === EVE && fresh.px === 109.9 && w.reads.length === 3 && w.cache.held.size === 2, "a card of the new session gets the new quotes, at one row, as a copy of its own");
    const plain = await (await w.ask(path)).json();
    ok(plain.sessionDate === EVE && w.reads.length === 4, "and a reader who names no session gets the newest");
    for (const [title, prev] of [["no earlier copy", null], ["an earlier copy of a third session", snap({ sessionDate: "2026-12-17", generatedAt: "2026-12-17T20:40:00.000Z" })], ["an earlier copy that is broken", "{"]]) {
      const lone = await drive(rowsOf, { row: now, prev }), o = await (await lone.ask(path + "&session=" + SESSION)).json();
      ok(o.sessionDate === EVE && o.status === "ok", `${title}: the newest quotes are given under their own session, never under the one asked: ${o.sessionDate}`);
    }
  },
  async absences({ flowsReadRows: rowsOf }) {
    const none = await drive(rowsOf, { row: null }), a = await (await none.ask("/api/flows/quotes?t=SYB202&exp=" + EXP)).json();
    ok(a.status === "absent" && a.ticker === "SYB202" && none.cache.held.size === 0, "no snapshot is said and not kept");
    const bad = await drive(rowsOf, { row: "{" }), b = await (await bad.ask("/api/flows/quotes?t=SYA101&exp=" + EXP)).json();
    ok(b.status === "unreadable" && bad.cache.held.size === 0, "a broken row is said and not kept");
    const gone = await drive(rowsOf, { fail: true }), e = await thrown(() => gone.ask("/api/flows/quotes?t=SYA101&exp=" + EXP));
    ok(e && e.status === 503, "a store that cannot be read is an error, never an empty chain");
  },
};

for (const run of Object.values(leaf)) run(QUOTES);
for (const run of Object.values(route)) await run({ flowsReadRows });

const LEAF = "shared/flows-quotes.js", ROUTE = "server/routes/flows-read.js";
const WRONG = [
  ["another expiry's rows are served", LEAF, [["if (day === tag) rows.push(", "if (day >= tag) rows.push("]]],
  ["an adjusted root passes as the name's own", LEAF, [["if (sym.slice(0, from) !== root)", "if (!sym.startsWith(root))"]]],
  ["bid and offer change places", LEAF, [["rows.push([strike, type, row[1], row[2]]);", "rows.push([strike, type, row[2], row[1]]);"]]],
  ["a strike loses its half", LEAF, [["Number(sym.slice(from + 7)) / 1000", "Math.round(Number(sym.slice(from + 7)) / 1000)"]]],
  ["any snapshot is good enough", LEAF, [["if (!read.ok) return", "if (false) return"]]],
  ["a fixture reaches a member", LEAF, [["sessionClose(sessionDate) : NaN, allowFixture }", "sessionClose(sessionDate) : NaN, allowFixture: true }"]]],
  ["a symbol forgets its padding", LEAF, [['.padStart(8, "0")', '.padStart(7, "0")']]],
  ["the copy is shared between expiries", ROUTE, [['internalKey("quotes-of", ticker + "/" + expiry + "/" + (session || ""))', 'internalKey("quotes-of", ticker)']]],
  ["a date is not checked", ROUTE, [["if (!DAY.test(expiry) || !isRealDate(expiry))", "if (!DAY.test(expiry))"]]],
  ["the copy is shared between sessions", ROUTE, [['ticker + "/" + expiry + "/" + (session || "")', 'ticker + "/" + expiry']]],
  ["an evening's card is priced on the new session's quotes", ROUTE, [["(session === null || p.sessionDate === session ? null : quotesPrevKey(ticker))", "null"]]],
  ["the earlier copy is given whatever its session", ROUTE, [["if (body && instead(body) === null)", "if (body)"]]],
  ["the earlier copy carries the newer row's write time", ROUTE, [["{ stored = other; payload = body; }", "{ payload = body; }"]]],
  ["the second row is always read", ROUTE, [["(session === null || p.sessionDate === session ? null : quotesPrevKey(ticker))", "quotesPrevKey(ticker)"]]],
  ["a session is not checked", ROUTE, [["if (session !== null && (!DAY.test(session) || !isRealDate(session)))", "if (false)"]]],
  ["a broken row is kept", ROUTE, [["    if (!payload) return json(view(null, live));\n", ""]]],
  ["an absent row is an error", ROUTE, [["    if (stored === null) return null;\n", "    if (stored === null) throw storeGone();\n"]]],
  ["the card is read as well", ROUTE, [["    let [stored, live] = await Promise.all([readServed(env, name), beside === null ? null : beside(env)]);\n", "    await readServed(env, \"card\");\n    let [stored, live] = await Promise.all([readServed(env, name), beside === null ? null : beside(env)]);\n"]]],
];
let salt = 1;
for (const [title, file, transforms] of WRONG) {
  const mod = await loadMutated(file, transforms, { salt: salt++ }), held = checks;
  let caught = null;
  try { for (const run of Object.values(file === LEAF ? leaf : route)) await run(mod); } catch (e) { caught = e; }
  checks = held;
  assert.ok(caught, `the planted build passed: ${title}`);
  planted++;
}
console.log(`server-quotes: ${checks} checks, ${planted} planted wrong builds caught`);
