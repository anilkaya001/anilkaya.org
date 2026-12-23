import { fakeD1 } from "./d1-fake.mjs";
import { ALICE, BOB, HOST, KEY, KEY_PREV, OWNER, clock, everything, limiter } from "./member-world.mjs";
import { HttpError, apiError } from "../../server/http.js";
import { flatLaw, gaussPool, option, recordOf, shares, surface, tied } from "./book-world.mjs";
import { storedWorld } from "./book-stored.mjs";
import { emptyBooks, packBooks } from "../../shared/flows-book-doc.js";
import { VAULTS, seal, sealText } from "../../shared/flows-member-crypto.js";

const PATH = "/api/me/books", X = "2027-01-15";
const watch = () => {
  const bad = []; let n = 0;
  return { bad, count: () => n, must: (c, m) => { n++; if (!c) bad.push(m); }, same: (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${m} (${JSON.stringify(a)} is not ${JSON.stringify(b)})`.slice(0, 400)); } };
};

export function records() {
  const m = gaussPool(260, "m"), rec = (t, px, b, i, more = {}) => recordOf({ t, px, r: tied(m, 0.4 + i / 10, "x" + i).map((z) => 0.02 * z), b, r2: 0.4, g: flatLaw(0.02), v: [-0.6, 1.2, 0.9, 0.4], ex: surface(px, 0.4), xt: [["2027-03-19", 0.42]], ...more });
  return [recordOf({ t: "SPY", px: 700, sec: null, r: m.map((z) => 0.009 * z), b: 1, r2: 1, g: flatLaw(0.009), ex: surface(700, 0.15) }), { ...rec("SYB101", 140, 1.8, 1), u: 1.12 }, rec("SYB102", 60, 1.1, 2, { ev: { d: "2027-01-13", w: "premarket", s: "stated", r: "2027-01-13", ok: true, j: 0.06, m: [], p: [] } }), rec("SYB103", 240, 0.8, 3)];
}

const leg = (side, type, k, mid, expiry = X) => ({ sym: "x", side, qty: 1, type, k, mid, expiry });
export const IDEAS = [{ t: "SYB101", id: "put-debit-spread" }, { t: "SYB102", id: "put-debit-spread" }, { t: "SYB909", id: "single-call" }, { t: "SYB103", id: "single-call" }];
const CARDS = {
  SYB101: { ideas: ["S2", "S1"], structures: [{ id: "S1", family: "single-call", expiry: X, legs: [leg(1, "C", 140, 6)] }, { id: "S2", family: "put-debit-spread", expiry: X, legs: [leg(1, "P", 140, 6.2), leg(-1, "P", 130, 2.15)] }] },
  SYB102: { ideas: ["S1"], structures: [{ id: "S1", family: "put-debit-spread", expiry: X, legs: [leg("long", "P", 60, 3), leg("short", "P", 55, 1)] }] },
  SYB103: { ideas: ["S1"], structures: [{ id: "S1", family: "single-call", expiry: X, legs: [leg(1, "C", 250, 11.5)] }] },
};

export const storedDocs = (more = {}) => ({ ...storedWorld(records(), { ideas: IDEAS, covered: ["SYB909"], logos: { SYB101: "UklGRg==" }, cards: CARDS }), ...more });

export function buildBook(M, { docs = storedDocs(), env: more = {}, owners = [OWNER], schemaSql, read = 120, write = 60 } = {}) {
  const f = fakeD1({ latencyMs: 0 }), now = clock(), kept = [];
  for (const [id, doc] of Object.entries(docs)) f.put(id, doc);
  const store = M.member.createMemberStore({ schemaSql }), flowsStore = M.store.createFlowsStore({ ensureFlowsTables: async () => {} });
  const rows = M.route.flowsBookRows({ gate: M.me.memberGate((env, u) => owners.includes(u)), vault: M.books.BOOK_VAULT, store, flowsStore, now });
  const limits = { read: limiter(read), write: limiter(write) };
  const env = { DB: f.D1, MEMBER_STATE_KEY: KEY, FLOWS_BOOK: "on", MEMBER_STATE_READ: limits.read, MEMBER_STATE_WRITE: limits.write, ...more };
  const world = { f, store, rows, env, limits, now, kept };
  world.send = async (method, path, { body, raw, tag, member = ALICE, same = true, headers = {} } = {}) => {
    const row = rows.find((r) => r.path === path), url = HOST + path;
    if (!row || !row.methods.includes(method)) return { status: 405, json: null };
    const init = { method, headers: { ...(same ? { Origin: HOST, "Sec-Fetch-Site": "same-origin" } : {}), "Content-Type": "application/json", ...(tag === undefined ? {} : { "If-Match": tag }), ...headers } };
    if (raw !== undefined || body !== undefined) init.body = raw !== undefined ? raw : JSON.stringify(body);
    let res;
    try { res = await row.handler({ request: new Request(url, init), env, url: new URL(url), ctx: { waitUntil: (p) => kept.push(p) }, session: member === null ? null : { username: member } }); } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      res = apiError(error.status, error.code, error.message, error.headers, error.details);
    }
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, json: text ? JSON.parse(text) : null };
  };
  world.rowOf = (member) => f.db.prepare("SELECT * FROM member_books WHERE member_id = ?").get(member) || null;
  return world;
}

const book = (...p) => ({ at: 0, books: [{ n: "Book", p }] });
const HELD = [option("SYB101", 10, "C", 150, X, 3.45), shares("SYB103", -200, 412.3)];

export async function booksBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, make = (opts = {}) => buildBook(M, { schemaSql, docs: {}, ...opts }), sent = packBooks(book(...HELD));
  const code = (r) => [r.status, r.json && r.json.error && r.json.error.code];
  {
    const x = make(), none = await x.send("GET", PATH);
    same([none.status, none.json, none.headers.get("ETag")], [200, { member: ALICE, mode: "server", reason: null, version: 0, unreadable: false, max: 5, books: null }, '"b0"'], "A reader with no account copy is told so");
    const put = await x.send("PUT", PATH, { tag: '"b0"', body: { books: sent } });
    same([put.status, put.json.version, put.headers.get("ETag"), put.json.books], [200, 1, '"b1"', sent], "A book is kept and read back as it was sent");
    const row = x.rowOf(ALICE), all = everything(x.f);
    must(row.ct.length === 65536 && row.ver === 1 && !/SYB101|SYB103|412\.3|"Book"/.test(all), "The row holds one length of sealed text and nothing it says");
    const small = make(); await small.send("PUT", PATH, { tag: '"b0"', body: { books: packBooks(emptyBooks()) } });
    must(small.rowOf(ALICE).ct.length === row.ct.length, "An empty book takes the same room as a full one");
    same((await x.send("GET", PATH)).json.books, sent, "The next read opens it");
    same([(await x.send("GET", PATH, { member: BOB })).json.books, (await x.send("GET", PATH, { member: BOB })).json.version], [null, 0], "Another member reads nothing of it");
    const more = await x.send("PUT", PATH, { tag: '"b1"', body: { books: packBooks({ at: 1, books: [{ n: "Book", p: HELD }, { n: "Hedges", p: [] }] }) } });
    same([more.json.version, more.json.books.at, more.json.books.books.length], [2, 1, 2], "A second book is added");
    const late = await x.send("PUT", PATH, { tag: '"b1"', body: { books: sent } });
    same([...code(late), late.headers.get("ETag"), late.json.version], [412, "stale_version", '"b2"', 2], "A write over a newer copy is refused and told its version");
    const held = x.rowOf(ALICE), raced = await x.store.putBooks(x.env, ALICE, { expected: 1, kid: held.kid, iv: held.iv, ct: held.ct, now: 1 }), ghost = await x.store.putBooks(x.env, BOB, { expected: 3, kid: held.kid, iv: held.iv, ct: held.ct, now: 1 });
    same([raced.ok, raced.row.version, x.rowOf(ALICE).ver, ghost.ok, ghost.row], [false, 2, 2, false, null], "Two writes at once: the store itself keeps the first");
    const gone = await x.send("DELETE", PATH);
    same([gone.status, gone.json, x.rowOf(ALICE), (await x.send("GET", PATH)).json.books], [200, { ok: true, deleted: 1 }, null, null], "Deleted is deleted");
    same((await x.send("DELETE", PATH)).json.deleted, 0, "Twice deletes nothing");
    const back = await x.send("PUT", PATH, { tag: '"b2"', body: { books: sent } });
    same(code(back), [412, "stale_version"], "An old copy does not bring a deleted book back");
    must(x.rowOf(ALICE) === null, "And nothing is written");
  }
  {
    const x = make(), no = async (opts, status, name, m) => same(code(await x.send("PUT", PATH, opts)), [status, name], m), ok = { books: sent };
    await no({ body: ok }, 428, "precondition_required", "Without a version");
    await no({ body: ok, tag: 'W/"b0"' }, 400, "invalid_precondition", "With a weak version");
    await no({ body: ok, tag: '"q0"' }, 400, "invalid_precondition", "With the questions' version");
    await no({ body: { book: sent }, tag: '"b0"' }, 400, "invalid_book", "With another body");
    await no({ body: { books: sent, more: 1 }, tag: '"b0"' }, 400, "invalid_book", "With a body that says more");
    await no({ body: { books: { ...sent, v: 2 } }, tag: '"b0"' }, 400, "invalid_book", "With another version of the document");
    await no({ body: { books: { v: 1, at: 0, books: [{ n: "Book", p: [["<b>", 0, 1, null, [[1, "C", 1, 270115]]]] }] } }, tag: '"b0"' }, 400, "invalid_book", "With a position that is not one");
    await no({ body: ok, tag: '"b0"', same: false }, 403, "forbidden", "From no origin");
    await no({ body: ok, tag: '"b0"', headers: { Origin: "https://evil.test", "Sec-Fetch-Site": "cross-site" } }, 403, "forbidden", "From another origin");
    await no({ body: ok, tag: '"b0"', member: null }, 401, "unauthorized", "Signed out");
    await no({ raw: "[]", tag: '"b0"' }, 400, "invalid_json", "With a list");
    await no({ raw: JSON.stringify({ books: { ...sent, pad: "x".repeat(66000) } }), tag: '"b0"' }, 413, "payload_too_large", "With more than a book can be");
    const wide = { at: 0, books: "ABCDE".split("").map((n) => ({ n, p: Array.from({ length: 200 }, (_, i) => option("SYB101", 100000 + i, "C", 1234.25 + i, X, 123.456789)) })) };
    const over = await x.send("PUT", PATH, { tag: '"b0"', body: { books: packBooks(wide) } });
    same([...code(over), over.json.why], [400, "invalid_book", "legs"], "With more than the seal holds");
    must(x.rowOf(ALICE) === null, "None of these is stored");
    const most = { at: 0, books: "ABCDE".split("").map((n) => ({ n, p: Array.from({ length: 200 }, (_, i) => option("SYB101", 10, "C", 100 + i, X, 3.45)) })) }, full = await x.send("PUT", PATH, { tag: '"b0"', body: { books: packBooks(most) } });
    same([full.status, full.json.books], [200, packBooks(most)], "Five books of two hundred plain legs are held");
  }
  {
    const x = make({ env: { MEMBER_STATE_KEY: "" } }), r = await x.send("GET", PATH);
    same([r.json.mode, r.json.reason, r.json.books], ["device-only", "key_absent", null], "With no key the account copy is not offered");
    same(code(await x.send("PUT", PATH, { tag: '"b0"', body: { books: sent } })), [503, "member_state_unavailable"], "And is not stored");
    const y = make(); y.f.db.prepare("INSERT INTO member_state (member_id, wl_ver, device_only, updated_ms) VALUES (?, 1, 1, 1)").run(ALICE);
    same([(await y.send("GET", PATH)).json.reason, ...code(await y.send("PUT", PATH, { tag: '"b0"', body: { books: sent } }))], ["member_choice", 503, "member_state_unavailable"], "Nor where the reader keeps everything on the device");
  }
  {
    const off = make({ env: { FLOWS_BOOK: "off" } }), own = make({ env: { FLOWS_BOOK: "owner" } }), odd = make({ env: { FLOWS_BOOK: "yes" } });
    same([code(await off.send("GET", PATH)), off.limits.read.calls.length], [[404, "book_off"], 0], "Off is a 404 that spends nothing");
    same([(await own.send("GET", PATH)).status, (await own.send("GET", PATH, { member: OWNER })).status], [403, 200], "Owner admits the owner alone");
    must((await odd.send("GET", PATH)).status !== 200, "A word it does not know opens nothing");
    const busy = make({ read: 1 }); await busy.send("GET", PATH);
    const slow = await busy.send("GET", PATH);
    same([...code(slow), slow.headers.get("Retry-After")], [429, "rate_limited", "60"], "Past the limit a read waits");
  }
  {
    const x = make(); await x.send("PUT", PATH, { tag: '"b0"', body: { books: sent } });
    x.env.MEMBER_STATE_KEY = KEY_PREV;
    const r = await x.send("GET", PATH);
    same([r.json.unreadable, r.json.books, r.json.version], [true, null, 1], "A row under a lost key is said, not shown as empty");
    same(code(await x.send("PUT", PATH, { tag: '"b1"', body: { books: sent } })), [409, "unreadable_row"], "And is not written over by accident");
    same((await x.send("PUT", PATH, { tag: '"b1"', body: { books: sent, replaceUnreadable: true } })).status, 200, "Only on purpose");
    same(code(await x.send("PUT", PATH, { tag: '"b2"', body: { books: sent, replaceUnreadable: 1 } })), [400, "invalid_book"], "Which is a yes or a no");
  }
  {
    const x = make(); await x.send("PUT", PATH, { tag: '"b0"', body: { books: sent } });
    const before = x.rowOf(ALICE); x.env.MEMBER_STATE_KEY_PREV = KEY; x.env.MEMBER_STATE_KEY = KEY_PREV;
    const swept = await x.store.housekeeping(x.env, x.now(), [KEY_PREV, KEY]), after = x.rowOf(ALICE);
    must(swept.books === 1 && after.kid !== before.kid && after.ver === before.ver, `The night's sweep seals it under the new key (${JSON.stringify(swept)})`);
    x.env.MEMBER_STATE_KEY_PREV = undefined;
    same((await x.send("GET", PATH)).json.books, sent, "And it opens without the old one");
    const removed = await x.store.remove(x.env, ALICE, x.now());
    must(removed.books === 1 && x.rowOf(ALICE) === null, "Deleting the saved state deletes the books");
  }
  {
    const x = make(); x.f.fail(/member_books/);
    must((await x.send("GET", PATH).catch(() => ({ status: 500 }))).status >= 500, "A store that fails is an error and not an empty book");
  }
  return w;
}

export async function rotationBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, sent = packBooks(book(...HELD));
  {
    const x = buildBook(M, { schemaSql, docs: {}, write: 1000 }), many = Array.from({ length: 120 }, (_, i) => "reader" + String(i).padStart(3, "0")), ring = [KEY_PREV, KEY], list = await seal(KEY, ALICE, 1, ["SYA001", "SYA002"]);
    for (const member of many) await x.send("PUT", PATH, { tag: '"b0"', body: { books: sent }, member });
    x.f.db.prepare("INSERT INTO member_state (member_id, wl_kid, wl_iv, wl_ct, wl_ver, updated_ms) VALUES (?, ?, ?, ?, 1, 1)").run(ALICE, list.kid, list.iv, list.ct);
    await x.store.putAsks(x.env, ALICE, { expected: 0, ...(await sealText(VAULTS.asks, KEY, ALICE, 1, '{"v":1,"asks":[]}')), session: null, now: 1 });
    same(await x.store.sealsLeft(x.env, [KEY]), null, "With one key there is nothing left to count");
    x.env.MEMBER_STATE_KEY = KEY_PREV; x.env.MEMBER_STATE_KEY_PREV = KEY;
    same(await x.store.sealsLeft(x.env, ring), { lists: 1, books: 120, asks: 1 }, "The day the key changes, every list, every book and every question is under the old one");
    const nights = [];
    for (let i = 0; i < 3; i++) { const s = await x.store.housekeeping(x.env, x.now(), ring); nights.push([s.resealed, s.books, s.asks, s.remaining, s.left]); }
    same(nights, [[1, 50, 1, 70, { lists: 0, books: 70, asks: 0 }], [0, 50, 0, 20, { lists: 0, books: 20, asks: 0 }], [0, 20, 0, 0, { lists: 0, books: 0, asks: 0 }]], "Each night seals fifty again and says how many are left, of all three");
    same(await x.store.sealsLeft(x.env, ring), { lists: 0, books: 0, asks: 0 }, "Until none is");
    x.env.MEMBER_STATE_KEY_PREV = undefined;
    const open = await Promise.all(many.map((member) => x.send("GET", PATH, { member })));
    must(open.every((r) => r.json.unreadable === false && JSON.stringify(r.json.books) === JSON.stringify(sent)), "Then the old key can go, and every book still opens");
  }
  return w;
}

export async function packBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, P = "/api/flows/book/pack", code = (r) => [r.status, r.json && r.json.error && r.json.error.code];
  const x = buildBook(M, { schemaSql }), logs = [], keep = { error: console.error, warn: console.warn, log: console.log };
  for (const k of Object.keys(keep)) console[k] = (...a) => { logs.push(a.map(String).join(" ")); };
  try {
    const from = x.f.trips.length, r = await x.send("POST", P, { body: { t: ["SYB101", "syb102", "SYB909", "SYB000"] } });
    same([r.status, r.json.status, r.json.names.map((n) => n.t), r.json.absent, Object.keys(r.json.logos)], [200, "ok", ["SPY", "SYB101", "SYB102"], [["SYB909", "card"], ["SYB000", "cover"]], ["SYB101"]], "The pack holds the names asked for, the market, and says what it lacks");
    same([x.f.since(from).length, x.f.since(from)[0].kind, x.f.since(from)[0].sqls.length], [1, "batch", 1], "Read in one trip");
    must(x.f.since(from)[0].sqls.every((s) => !/SYB|SPY/.test(s) && /json_extract/.test(s) && /WHERE id IN/.test(s)) && x.f.rowsRead(from) <= 3 + 3 * 5, "By primary key, parts only, with no name in the statement");
    const a = r.json.names[1];
    must(a.px === 140 && a.ex.length === 4 && a.ex[0][4] === "sound" && a.b === 1.8 && a.c.length === r.json.dates.length && r.json.names[2].ev.d === "2027-01-13", "Each with its price, its smiles, its tie and its report");
    same(r.json.names.map((n) => n.u), [null, 1.12, null], "And how high its volatility stood the session before, where that is stored");
    const many = await x.send("POST", P, { body: { t: Array.from({ length: 40 }, (_, i) => "SYC" + (100 + i)) } });
    same([many.status, many.json.absent.length, x.f.since(from)[1].sqls.length], [200, 40, 2], "Forty names take one trip of two statements");
    for (const [m, body] of Object.entries({ "no list": {}, "an empty list": { t: [] }, "forty-one": { t: Array.from({ length: 41 }, (_, i) => "SYC" + (100 + i)) }, "a word": { t: "SYB101" }, "a path": { t: ["../universe"] }, "a number": { t: [7] }, "more than it needs": { t: ["SYB101"], q: 1 } })) same(code(await x.send("POST", P, { body })), [400, "invalid_names"], "Refused: " + m);
    same(code(await x.send("POST", P, { body: { t: ["SYB101"] }, same: false })), [403, "forbidden"], "Refused: from no origin");
    same(code(await x.send("POST", P, { body: { t: ["SYB101"] }, member: null })), [401, "unauthorized"], "Refused: signed out");
    same((await x.send("GET", P)).status, 405, "The names are never asked for by address");
    x.f.fail(/flows_payload/);
    same(code(await x.send("POST", P, { body: { t: ["SYB101", "SYB102"] } })), [503, "store_unreadable"], "A store that fails is said");
    must(logs.length === 1 && /book pack unread/.test(logs[0]) && /"names":2/.test(logs[0]), `One line is logged, with a count: ${logs.join(" | ")}`);
    must(!logs.some((l) => /SYB|SYC|SPY/.test(l)), "And no name");
  } finally { Object.assign(console, keep); }
  const off = buildBook(M, { schemaSql, env: { FLOWS_BOOK: "off" } });
  same(code(await off.send("POST", P, { body: { t: ["SYB101"] } })), [404, "book_off"], "Off is off");
  return w;
}

export async function quotesBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, P = "/api/flows/book/quotes", code = (r) => [r.status, r.json && r.json.error && r.json.error.code], doc = (t, more = {}) => ({ v: 1, ticker: t, sessionDate: "2026-12-18", generatedAt: "2026-12-18T20:41:00Z", px: 139.9, q: [["SYB101270115C00145000", 5.05, 5.35], ["SYB101270115C00150000", 0, 0.4], ["SYB101270115C00155000", 0.5, 0.4], ["SYB101270115C00160000", null, 1], [7, 1, 2]], ...more });
  const x = buildBook(M, { schemaSql, docs: { ...storedDocs(), "quotes:SYB101": doc("SYB101"), "quotes:SYB102": doc("SYB101"), "quotes:SYB103": doc("SYB103", { q: [] }) } }), logs = [], keep = { error: console.error, warn: console.warn, log: console.log };
  for (const k of Object.keys(keep)) console[k] = (...a) => { logs.push(a.map(String).join(" ")); };
  try {
    const from = x.f.trips.length, r = await x.send("POST", P, { body: { t: "syb101" } });
    same([r.status, r.json], [200, { status: "ok", t: "SYB101", day: "2026-12-18", at: "2026-12-18T20:41:00Z", px: 139.9, q: [["SYB101270115C00145000", 5.05, 5.35], ["SYB101270115C00150000", 0, 0.4]] }], "The stored bids and asks of one name, those that are quotes");
    same([x.f.since(from).length, x.f.rowsRead(from)], [1, 1], "Read in one trip and one row");
    must(!x.f.since(from).some((t) => (t.sqls || []).some((s) => /SYB/.test(s))), "With no name in the statement");
    same([(await x.send("POST", P, { body: { t: "SYB102" } })).json, (await x.send("POST", P, { body: { t: "SYB103" } })).json, (await x.send("POST", P, { body: { t: "SYB000" } })).json], ["SYB102", "SYB103", "SYB000"].map((t) => ({ status: "absent", t })), "Another name's quotes, no quotes and no row all say there are none");
    for (const [m, body] of Object.entries({ "no name": {}, "a list": { t: ["SYB101"] }, "a path": { t: "../universe" }, "a number": { t: 7 }, "a size beside it": { t: "SYB101", n: 10 } })) same(code(await x.send("POST", P, { body })), [400, "invalid_names"], "Refused: " + m);
    same([code(await x.send("POST", P, { body: { t: "SYB101" }, same: false })), code(await x.send("POST", P, { body: { t: "SYB101" }, member: null })), (await x.send("GET", P)).status], [[403, "forbidden"], [401, "unauthorized"], 405], "Nor from no origin, signed out or by address");
    x.f.fail(/flows_payload/);
    same(code(await x.send("POST", P, { body: { t: "SYB101" } })), [503, "store_unreadable"], "A store that fails is said, and is not a name without quotes");
    const line = logs.filter((l) => /book quotes unread/.test(l));
    must(line.length === 1 && !logs.some((l) => /SYB/.test(l)), `One line is logged, and no name (${logs.join(" | ")})`);
  } finally { Object.assign(console, keep); }
  same(code(await buildBook(M, { schemaSql, env: { FLOWS_BOOK: "off" } }).send("POST", P, { body: { t: "SYB101" } })), [404, "book_off"], "Off is off");

  const { symbolOf, shapeQuotes, quotesFor } = M.quotes, o = (q, y, k, day = X) => ({ q, y, k, x: day }), got = shapeQuotes("SYB101", doc("SYB101", { q: [["SYB101270115C00145000", 5, 5.4], ["SYB101270115C00155000", 2, 2.2], ["SYB101270115P00012500", 0, 0.05], ["SYB101270115C00150000", 0.5, 0.4]] }));
  same([symbolOf("SYB101", o(1, "C", 145)), symbolOf("SYB101", o(1, "P", 12.5)), symbolOf("SYB.B", o(1, "C", 1234.125, "2027-03-05"))], ["SYB101270115C00145000", "SYB101270115P00012500", "SYBB270305C01234125"], "A leg is found by the exchange's own symbol");
  const spread = [o(1, "C", 145), o(-1, "C", 155)], cover = [{ q: 1, y: "S", k: null, x: null }, o(-1, "C", 145)];
  same([2, -2].map((n) => { const v = quotesFor(got, { t: "SYB101", n, legs: spread }); return [Math.round(v.close), Math.round(v.spread)]; }), [[560, 60], [-680, 60]], "Closing sells at the bid and buys at the ask, whichever way the position stands");
  same([quotesFor(got, { t: "SYB101", n: 1, legs: spread }).of(spread[1]), Math.round(quotesFor(got, { t: "SYB101", n: 100, legs: cover }).close)], [[2, 2.2], 100 * 139.9 - 100 * 100 * 5.4], "Shares go at the price read with the quotes");
  const half = quotesFor(got, { t: "SYB101", n: 1, legs: [o(1, "C", 145), o(1, "C", 150)] });
  same([half.of(o(1, "C", 145)), half.of(o(1, "C", 150)), half.close, half.spread], [[5, 5.4], null, null, null], "A leg nobody quoted leaves the whole without a closing price");
  same([quotesFor(got, { t: "SYB101", n: 1, legs: [o(1, "C", 200)] }), quotesFor({ status: "absent" }, { t: "SYB101", n: 1, legs: spread }), quotesFor(null, { t: "SYB101", n: 1, legs: spread })], [null, null, null], "And with none there is nothing to show");
  same([[560, 60], [-680, 60], [0, 10], [null, null]].map(([close, s]) => M.say.closeSaid(close === undefined ? null : { close, spread: s })).concat(M.say.closeSaid(null)), ["Closing there brings $560, $60 under the middle.", "Closing there costs $680, $60 over the middle.", "Closing there brings nothing.", null, null], "What closing there does is said in one sentence");
  return w;
}

export async function sealsBattery(M) {
  const w = watch(), { must, same } = w, of = (left) => M.health.sealCheck({ payload: { key: "clock", ...(left === undefined ? {} : { sealsLeft: left }) }, status: 200 });
  same(of({ lists: 0, books: 70, asks: 0 }), { warning: "WARNING: 0 lists, 70 books and 0 sets of questions are still sealed under the old member key; keep MEMBER_STATE_KEY_PREV until all read 0." }, "While a book is under the old key the nightly says to keep it");
  same(of({ lists: 0, books: 0, asks: 2 }), { warning: "WARNING: 0 lists, 0 books and 2 sets of questions are still sealed under the old member key; keep MEMBER_STATE_KEY_PREV until all read 0." }, "And while a question is");
  same([of({ lists: 1, books: 1, asks: 1 }).warning, of({ lists: 0, books: 0, asks: 0 })], ["WARNING: 1 list, 1 book and 1 set of questions are still sealed under the old member key; keep MEMBER_STATE_KEY_PREV until all read 0.", { note: "member key: every list, book and set of questions is under the new key; MEMBER_STATE_KEY_PREV can be deleted" }], "And only when all are gone that it can be deleted");
  same([of(undefined), of(null), of({ lists: null, books: 3, asks: 0 }), of({ lists: 0, books: 0 }), M.health.sealCheck(null), M.health.sealCheck({ failed: true, payload: { sealsLeft: { lists: 0, books: 0, asks: 0 } } })], [{}, {}, {}, {}, {}, {}], "A count it could not read is never a count of none");
  const f = fakeD1({ latencyMs: 0 }), asked = [], sealsLeft = async () => { asked.push(1); return { lists: 2, books: 5, asks: 1 }; }, body = (v) => v;
  const nightly = await M.live.serveIngestClock({ DB: f.D1 }, { json: body, lab: true, sealsLeft }), live = await M.live.serveIngestClock({ DB: f.D1 }, { json: body, lab: false, sealsLeft }), one = await M.live.serveIngestClock({ DB: f.D1 }, { json: body, lab: true, sealsLeft: async () => null });
  same([nightly.sealsLeft, "sealsLeft" in live, "sealsLeft" in one, asked.length], [{ lists: 2, books: 5, asks: 1 }, false, false, 1], "The nightly's read of the clock carries it, the live token's does not, and one key says nothing");
  must(M.health.sealCheck({ payload: nightly }).warning.includes("2 lists, 5 books and 1 set of questions"), "And what it carries is what the check reads");
  return w;
}

export async function exampleBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, P = "/api/flows/book/example";
  const x = buildBook(M, { schemaSql }), r = await x.send("GET", P);
  same([r.status, r.json.status, r.json.session], [200, "ok", "2026-12-18"], "The example is the night's");
  same(r.json.book.books[0].p, [["SYB101", 2, 5, 4.05, [[1, "P", 140, 270115], [-1, "P", 130, 270115]]], ["SYB103", 0, 2, 11.5, [[1, "C", 250, 270115]]], ["SYB102", 2, 10, 2, [[1, "P", 60, 270115], [-1, "P", 55, 270115]]]], "Each name's first structure, one of each family first, sized alike, at its middle price");
  same([r.json.book.books[0].n, r.json.pack.names.map((n) => n.t)], ["Example", ["SPY", "SYB101", "SYB103", "SYB102"]], "Named as an example, with its own pack");
  must(!JSON.stringify(r.json).includes("SYB909"), "A name without a card is left out");
  const none = buildBook(M, { schemaSql, docs: {} }), empty = await none.send("GET", P);
  same(empty.json, { status: "pending", session: null, book: null, pack: null }, "Before the first night there is none, and it says so");
  same((await buildBook(M, { schemaSql, env: { FLOWS_BOOK: "off" } }).send("GET", P)).status, 404, "Off is off");
  return w;
}

export { HOST };
