import { createDecipheriv, hkdfSync } from "node:crypto";
import { fakeD1 } from "./d1-fake.mjs";
import { UNDERSTOOD, REFUSED } from "./screen-phrases.mjs";
import { drawer, extrasOf, relationsOf, universeOf } from "./screen-world.mjs";
import { HttpError, apiError } from "../../server/http.js";

export const HOST = "https://flows.test";
export const KEY = "standing-questions-test-secret-0123456789-abcdef";
export const KEY_PREV = "standing-questions-old-secret-9876543210-fedcba";
export const ALICE = "member.alpha";
export const BOB = "member.bravo";
export const OWNER = "anilkaya";
const START = 1790000000000;
const DAY = 86400000;

const watch = () => {
  const bad = [];
  let n = 0;
  return { bad, count: () => n, must: (c, m) => { n++; if (!c) bad.push(m); }, same: (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${m} (${JSON.stringify(a)} is not ${JSON.stringify(b)})`); } };
};

export const dayAt = (i) => new Date(Date.UTC(2026, 7, 24) + i * DAY).toISOString().slice(0, 10);

const weekdays = (from, n) => {
  const out = [];
  for (let i = from; out.length < n; i++) if (![0, 6].includes(new Date(dayAt(i) + "T00:00:00Z").getUTCDay())) out.push(dayAt(i));
  return out;
};

export function universeWith(session, rows, extra = {}) {
  const t = rows.map((r) => r[0]);
  return {
    v: 1, sessionDate: session, generatedAt: session + "T21:45:00.000Z", status: "ok", n: t.length, t, sectors: ["Technology", "Energy"], sec: rows.map((r) => r[2] ?? 0),
    units: { ivp: ["pct100", 1], ed: ["sessions", 1] }, cols: { ivp: rows.map((r) => r[1]), ed: rows.map((r) => r[3] ?? 30) }, ...extra,
  };
}

const NAMES = Array.from({ length: 90 }, (_, i) => "SY" + String.fromCharCode(65 + (i % 26)) + String(100 + i));

export function leafBattery(L) {
  const w = watch(), { must, same } = w;
  for (const [text] of UNDERSTOOD) {
    const r = L.readRule(text);
    if (!r.ok) { must(r.code === "long", `RULE: ${JSON.stringify(text)} reads (${r.code})`); continue; }
    const again = L.readRule(r.q);
    must(again.ok && again.q === r.q && JSON.stringify(again.filters) === JSON.stringify(r.filters), `RULE: ${JSON.stringify(text)} prints a rule that reads back as itself (${r.q})`);
  }
  for (const [text] of REFUSED) if (!/^moves with /.test(text)) must(L.readRule(text).ok === false, `RULE: ${JSON.stringify(text)} is not kept in part`);
  const half = L.readRule("iv percentile under 10 and something odd");
  must(half.ok === false && half.code === "unread" && half.left.join().includes("something odd"), "RULE: a sentence read in part is refused with the words it lost");
  same([L.readRule("").code, L.readRule("   ").code, L.readRule(null).code], ["empty", "empty", "empty"], "RULE: nothing said is empty");
  const long = L.readRule("iv percentile between 1.1111 and 2.2222, up more than 1.2345 typical days, no report within 21 sessions, insiders buying, dealers short gamma, top 10% iv less realised, realised vs typical under 1.23456, market cap over 1.23456 billion");
  must(long.ok === false && long.code === "long", `RULE: a rule past ${L.STAND.rule} characters is refused (${long.code})`);

  for (const [text, q, cols] of [["moves with ALL, iv percentile under 10", "Moves with ALL, IV percentile under 10", "ivp"], ["Moves with IT", "Moves with IT", ""], ["moves with the NVDA", "Moves with NVDA", ""]]) {
    const r = L.readRule(text), again = r.ok ? L.readRule(r.q) : r, own = r.ok ? [{ q: r.q }] : [];
    same([r.ok && r.q, again.ok && again.q, L.needsLinks(own), L.columnsFor(own).join()], [q, q, true, cols], `RULE: a name that is also a word stays a name in the rule that is kept (${text})`);
  }
  same([L.columnsFor([{ q: "No report within 21 sessions" }]), L.columnsFor([{ q: "Report within 5 sessions" }])], [["ed", "rd"], ["ed"]], "COLUMNS: who has no date yet is told by the last report, so that column is asked for too");
  const skew = [{ q: "25-delta skew under 1 pts" }];
  same([L.needsLate(skew), L.columnsFor(skew), L.needsLate([{ q: "IV percentile under 10" }])], [true, [], false], "COLUMNS: a measure of the second table is asked of that table alone");

  const clean = L.normalizeAsks([{ q: "iv percentile under 10", name: "  Cheap\u202e <b>to</b>\n its year ", notify: true }, { q: "insiders buying" }], []);
  must(clean.ok && clean.asks[0].n === "Cheap b to /b its year" && clean.asks[0].p === 1 && clean.asks[1].n === "" && clean.asks[1].p === 0 && clean.asks[0].q === "IV percentile under 10", "KEEP: a name loses control marks and brackets, the rule is kept as printed");
  const refuse = (raw, code) => same(L.normalizeAsks(raw, []).code, code, `KEEP: ${code}`);
  refuse({}, "shape"); refuse([{ q: "insiders buying", extra: 1 }], "shape"); refuse([{ q: "insiders buying", notify: "yes" }], "shape"); refuse([{ q: "insiders buying", name: 4 }], "shape"); refuse([null], "shape");
  refuse([{ q: "insiders buying" }, { q: "insiders net buying" }], "twice"); refuse([{ q: "insiders buying", name: "x".repeat(33) }], "name"); refuse([{ q: "what is hot" }], "unread");
  refuse(Array.from({ length: 9 }, (_, i) => ({ q: `iv percentile under ${i + 1}` })), "many");
  must(L.normalizeAsks(Array.from({ length: 8 }, (_, i) => ({ q: `iv percentile under ${i + 1}` })), []).ok, "KEEP: eight questions stand");
  const state = [{ q: "IV percentile under 10", n: "a", p: 0, a: "2026-08-24", s: "2026-08-25", c: 1, m: [["SYA100", 1, 0]] }];
  const kept = L.normalizeAsks([{ q: "iv percentile < 10", name: "b", notify: true }, { q: "insiders buying" }], state);
  must(kept.ok && kept.asks[0].s === "2026-08-25" && kept.asks[0].m.length === 1 && kept.asks[0].n === "b" && kept.asks[0].p === 1 && kept.asks[1].s === null, "KEEP: renaming a question keeps its answers, a new one starts blank");

  const d = drawer(77), sessions = weekdays(0, 60);
  for (let round = 0; round < 60; round++) {
    const names = NAMES.slice(0, 30 + d.int(20)), stay = 0.55 + 0.4 * d.u(), on = new Map(names.map((t) => [t, d.chance(0.3)])), step = [1, 1, 1, 2, 7][round % 5];
    let ask = L.normalizeAsks([{ q: "iv percentile under 10", notify: true }], []).asks[0], look = null;
    const history = [];
    for (let i = 0; i < sessions.length; i += 1 + d.int(step)) {
      const s = sessions[i];
      for (const t of names) if (!d.chance(stay)) on.set(t, d.chance(0.3));
      const present = names.filter(() => !d.chance(0.02)), rows = d.chance(0.03) ? NAMES.map((t) => [t, 5]) : present.map((t) => [t, on.get(t) ? 5 : 50]);
      const world = L.openAnswers({ universe: universeWith(s, rows) }), before = ask, r = L.settleAsk(ask, world);
      ask = r.ask;
      history.push({ s, set: new Set(rows.filter((x) => x[1] < 10).map((x) => x[0])) });
      if (look === null) look = s;
      const truth = truthOf(history, look), said = L.viewAsk(ask);
      same(said.n, truth.n, `ANSWER ${round}/${i}: the count`);
      must(said.wide === (truth.n > 60), `ANSWER ${round}/${i}: more than sixty names is said to be wide`);
      if (truth.n <= 60) {
        same(said.names.slice().sort(), [...truth.names].sort(), `ANSWER ${round}/${i}: the names that match`);
        if (!truth.blind) {
          same(said.fresh.slice().sort(), truth.fresh, `ANSWER ${round}/${i}: the names new since ${look}`);
          same(said.gone.slice().sort(), truth.gone, `ANSWER ${round}/${i}: the names gone since ${look}`);
          same(L.arrivedAsk(before, ask).slice().sort(), truth.arrived, `ANSWER ${round}/${i}: the names that arrived tonight`);
        }
      } else same([said.names, said.fresh, said.gone], [[], [], []], "ANSWER: a wide answer lists nothing");
      const back = L.readDoc(JSON.parse(L.writeDoc([ask])));
      same(back, [ask], `ANSWER ${round}/${i}: the state survives its own store`);
      if (d.chance(0.2)) { ask = L.lookedAsk(ask, s); look = s; same([L.viewAsk(ask).fresh, L.viewAsk(ask).gone], [[], []], "LOOK: nothing is new once it has been seen"); }
    }
  }
  const once = L.normalizeAsks([{ q: "iv percentile under 10" }], []).asks[0], w1 = L.openAnswers({ universe: universeWith("2026-08-24", [["SYA100", 5]]) });
  const first = L.settleAsk(once, w1).ask;
  same([L.viewAsk(first).fresh, L.arrivedAsk(once, first), first.a], [[], [], "2026-08-24"], "FIRST: a question asked today has no news of itself");
  must(L.settleAsk(first, w1).ask === first && L.settleAsk(first, L.openAnswers({ universe: universeWith("2026-08-21", [["SYB101", 5]]) })).ask === first, "AGAIN: the same session or an older record changes nothing");
  must(L.lookedAsk(first, "2026-08-24") === first && L.lookedAsk({ ...first, a: "2026-08-21" }, "2026-08-25").a === "2026-08-21", "LOOK: only the session that was answered counts as seen");
  const lacks = L.settleAsk(first, L.openAnswers({ universe: { ...universeWith("2026-08-25", [["SYA100", 5]]), cols: {}, units: {} } }));
  must(lacks.ask === first && lacks.why === "absent", `ABSENT: a record without the measure answers nothing (${lacks.why})`);
  const moved = { ...first, q: "Volume under a rule from another year" }, broken = L.settleAsk(moved, L.openAnswers({ universe: universeWith("2026-08-25", [["SYA100", 5]]) }));
  must(broken.ask === moved && broken.why === "broken", `BROKEN: a rule that no longer reads is said and kept (${broken.why})`);
  must(L.openAnswers({ universe: null }) === null && L.openAnswers({ universe: { ...universeWith("nope", [["SYA100", 5]]) } }) === null, "RECORD: no record, no answer");
  const u = universeOf(5, 60, { sessionDate: "2026-08-24" }), rel = relationsOf(5, u), near = L.normalizeAsks([{ q: "moves with " + rel.t[0] }], []);
  must(near.ok && L.needsLinks(near.asks) && !L.needsLinks([once]), "LINKS: only a rule about partners reads the relations record");
  must(L.settleAsk(near.asks[0], L.openAnswers({ universe: u })).why === "absent" && L.settleAsk(near.asks[0], L.openAnswers({ universe: u, relations: rel })).moved, "LINKS: without that record it is not answered");

  const x2 = extrasOf(5, u), late = L.normalizeAsks([{ q: "25-delta skew under 1 pts" }], []).asks[0], met = x2.t.filter((t, i) => x2.cols.skew[i] !== null && x2.cols.skew[i] !== undefined && x2.cols.skew[i] / x2.units.skew[1] < 0.01 - 1e-9 && u.t.includes(t)).length;
  same([L.settleAsk(late, L.openAnswers({ universe: u })).why, L.settleAsk(late, L.openAnswers({ universe: u, extras: { ...x2, sessionDate: "2026-08-21" } })).why, L.settleAsk(late, L.openAnswers({ universe: u, extras: x2 })).ask.c], ["absent", "absent", met], "LATE: a measure of the second table is answered from that table, of that session, and otherwise said to be absent");
  must(met > 0 && met < u.t.length, `LATE: and the invented table has names on both sides (${met} of ${u.t.length})`);

  const doc = (x) => L.readDoc({ v: 1, asks: [x] }), good = { q: "IV percentile under 10", n: "", p: 0, a: "2026-08-24", s: "2026-08-25", c: 1, m: [["SYA100", 1, 0]] };
  must(doc(good) !== null, "STATE: a good state reads");
  for (const [k, v] of [["p", 2], ["a", "2026-08-26"], ["s", "2026-02-30"], ["c", -1], ["m", [["SYA100", 1, 9]]], ["m", [["SYA100", 1, 2]]], ["m", [["SYA100", 1, 0], ["SYA100", 2, 0]]], ["m", [["<b>", 1, 0]]], ["m", {}], ["q", ""], ["n", null]]) must(doc({ ...good, [k]: v }) === null, `STATE: ${k} ${JSON.stringify(v)} is refused`);
  must(L.readDoc({ v: 2, asks: [] }) === null && L.readDoc(null) === null && L.readDoc({ v: 1, asks: [good, good] }) === null, "STATE: another version, nothing, and one rule twice are refused");
  const fat = Array.from({ length: 8 }, (_, i) => ({ q: ("IV percentile under " + (i + 1)).padEnd(160, "x"), n: "\u00df".repeat(32), p: 1, a: "2026-08-24", s: "2026-08-25", c: 60, m: [...Array.from({ length: 60 }, (_, j) => ["SYNTHETIC" + String.fromCharCode(65 + (j % 26)), 999, 0]), ...Array.from({ length: 30 }, (_, j) => ["GONENAMES" + String.fromCharCode(65 + (j % 26)), 999, 7])] }));
  const text = L.writeDoc(fat);
  must(new TextEncoder().encode(text).length <= L.STAND.bytes && JSON.parse(text).asks.every((x) => x.m.filter((e) => e[2] === 0).length === 60), "STATE: a full state fits, giving up departed names and never a match");

  const ask = (q, names, n = "", c = 14) => ({ ask: { q, n, c }, names }), one = L.askMessage([ask("IV percentile under 10", ["GS", "C", "WFC"], "Cheap to its year")], "2026-12-21");
  same([one.title, one.body, one.url, one.tag], ["Cheap to its year: 3 new", "GS, C, WFC. 14 names match. At the Dec 21 close.", "/flows/screen/#q=IV%20percentile%20under%2010", "asks:2026-12-21"], "SAID: one question");
  const two = L.askMessage([ask("IV percentile under 10", ["GS", "C", "WFC", "AA", "BB", "CC"], "Cheap"), ask("Insiders net buying", []), ask("Dealers short gamma", ["TSLA"])], "2026-12-21");
  same([two.title, two.body, two.url], ["7 new names in 2 questions", "Cheap: GS, C, WFC, AA and 2 more. Dealers short gamma: TSLA. At the Dec 21 close.", "/flows/screen/"], "SAID: two questions in one message");
  must(L.askMessage([ask("Insiders net buying", [])], "2026-12-21") === null && L.askMessage([], "2026-12-21") === null, "SAID: nothing new, nothing sent");
  same(L.askMessage([ask("Insiders net buying", ["GS"], "", 1)], "2026-12-21").body, "GS. 1 name matches. At the Dec 21 close.", "SAID: one name");
  const cut = L.labelOf({ q: "IV percentile under 10, No report within 21 sessions, Dealers short gamma, Moved more than 2 typical days", n: "" });
  must(cut.length <= 60 && cut.endsWith("\u2026") && !/[\s,]\u2026$/.test(cut), `SAID: a long rule is cut at a word (${cut})`);
  for (const [k, v] of Object.entries(L.STAND_WHY)) for (const part of v.split(/(?<=\.)\s/)) must(part.split(/\s+/).length <= 14 && !/\b(vendor|tape|will|should|expect|unusual whales)\b/i.test(part), `COPY: ${k} is short and plain`);
  return w;
}

function truthOf(history, look) {
  const day = (s) => Date.parse(s) / DAY, last = history[history.length - 1], prev = history[history.length - 2] || null, names = [...last.set], blind = history.some((h) => h.set.size > 60);
  const streak = (t, upto) => {
    let start = null, seen = null;
    for (const h of history) {
      if (h.s > upto) break;
      if (!h.set.has(t)) continue;
      if (seen === null || day(h.s) - day(seen) > Math.max(7, gapAt(history, seen))) start = h.s;
      seen = h.s;
    }
    return { start, seen };
  };
  const fresh = names.filter((t) => streak(t, last.s).start > look);
  const gone = [...new Set(history.flatMap((h) => [...h.set]))].filter((t) => { const x = streak(t, last.s); return !last.set.has(t) && x.start <= look && x.seen >= look && day(last.s) - day(x.seen) <= 7; });
  const arrived = prev ? names.filter((t) => streak(t, last.s).start === last.s) : [];
  const tail = [...new Set(history.flatMap((h) => [...h.set]))].filter((t) => !last.set.has(t) && day(last.s) - day(streak(t, last.s).seen) <= 7);
  return { n: names.length, names, fresh: fresh.sort(), gone: gone.sort(), arrived: arrived.sort(), blind: blind || tail.length > 30 };
}

const gapAt = (history, seen) => {
  const i = history.findIndex((h) => h.s === seen);
  return i >= 0 && i + 1 < history.length ? (Date.parse(history[i + 1].s) - Date.parse(seen)) / DAY : 0;
};

export async function vaultBattery(C) {
  const w = watch(), { must, same } = w, V = C.VAULTS.asks, text = JSON.stringify({ v: 1, asks: [] }), iv = new Uint8Array(12).map((_, i) => i + 1);
  const sealed = await C.sealText(V, KEY, ALICE, 3, text, iv), raw = Buffer.from(sealed.ct, "base64url");
  same([sealed.ct.length, V.chars, raw.length, sealed.iv.length], [20480, 20480, V.bytes + 16, 16], "SEAL: every stored value has one length");
  const key = Buffer.from(hkdfSync("sha256", KEY, "flows-member-state/v1/salt", "flows-member-state/v1/asks|" + ALICE, 32));
  const open = createDecipheriv("aes-256-gcm", key, iv);
  open.setAAD(Buffer.from("flows-member-state/v1/asks|" + ALICE + "|3"));
  open.setAuthTag(raw.subarray(raw.length - 16));
  let plain = null;
  try { plain = Buffer.concat([open.update(raw.subarray(0, raw.length - 16)), open.final()]).toString("utf8"); } catch { plain = null; }
  must(plain !== null && plain.trimEnd() === text && plain.length === V.bytes, "SEAL: node:crypto opens it with the key, the member and the version the design states");
  same(await C.openText(V, KEY, ALICE, 3, sealed.iv, sealed.ct), text, "SEAL: and the site reads it back");
  const fails = async (f) => { try { await f(); return false; } catch { return true; } };
  must(await fails(() => C.openText(V, KEY, BOB, 3, sealed.iv, sealed.ct)), "SEAL: another member's name does not open it");
  must(await fails(() => C.openText(V, KEY, ALICE, 4, sealed.iv, sealed.ct)), "SEAL: nor another version");
  must(await fails(() => C.openText(V, KEY_PREV, ALICE, 3, sealed.iv, sealed.ct)), "SEAL: nor another key");
  must(await fails(() => C.open(KEY, ALICE, 3, sealed.iv, sealed.ct)), "SEAL: nor the watch list's own reader");
  must(await fails(() => C.sealText(V, KEY, ALICE, 3, "x".repeat(V.bytes + 1))) && await fails(() => C.sealText(V, KEY, ALICE, 3, "")), "SEAL: too much or nothing is refused");
  const a = await C.sealText(V, KEY, ALICE, 3, text), b = await C.sealText(V, KEY, ALICE, 3, text);
  must(a.iv !== b.iv && a.ct !== b.ct, "SEAL: a fresh nonce every time");
  return w;
}

const limiter = (limit) => { const seen = []; return { seen, async limit({ key }) { seen.push(key); return { success: seen.length <= limit }; } }; };

export function build(M, { payloads = {}, env: more = {}, owners = [OWNER], push = () => true, schemaSql }) {
  const f = fakeD1({ latencyMs: 0 }), reads = [], sent = [];
  const store = M.store.createMemberStore({ schemaSql });
  const flowsStore = {
    async read(env, key) { reads.push(key); return payloads[key] ? { payload: JSON.stringify(payloads[key]) } : null; },
    async metadata(env, keys) { reads.push("meta"); return Object.fromEntries(keys.map((k) => [k, payloads[k] ? { present: true, sessionDate: payloads[k].sessionDate, ...(payloads[k].written ? { generatedAt: payloads[k].written } : {}) } : { present: false }])); },
  };
  let at = START;
  const now = () => at;
  const rows = M.route.flowsAskRows({ gate: M.me.memberGate((env, u) => owners.includes(u)), book: M.asks.ASK_BOOK, store, flowsStore, pushReady: (env, u) => push(u), now });
  const env = { DB: f.D1, MEMBER_STATE_KEY: KEY, FLOWS_ASKS: "on", MEMBER_STATE_READ: limiter(120), MEMBER_STATE_WRITE: limiter(200), ...more };
  const world = { f, store, rows, env, reads, sent, payloads, flowsStore, tick: (ms = DAY) => { at += ms; } };
  world.call = async (method, path, { body, tag, member = ALICE, headers = {}, same = true, raw } = {}) => {
    const row = rows.find((r) => r.path === path && r.methods.includes(method)), url = HOST + path;
    if (!row) return { status: 404, json: null };
    const init = { method, headers: { ...(same ? { Origin: HOST, "Sec-Fetch-Site": "same-origin" } : {}), "Content-Type": "application/json", ...(tag === undefined ? {} : { "If-Match": tag }), ...headers } };
    if (method !== "GET") init.body = raw !== undefined ? raw : JSON.stringify(body);
    let res;
    try { res = await row.handler({ request: new Request(url, init), env: world.env, url: new URL(url), ctx: {}, session: member === null ? null : { username: member } }); } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      res = apiError(error.status, error.code, error.message, error.headers, error.details);
    }
    const text = await res.text();
    return { status: res.status, etag: res.headers.get("ETag"), text, json: text ? JSON.parse(text) : null };
  };
  world.fire = (send = async (member, message) => { sent.push({ member, message }); return true; }) => M.asks.askTick(world.env, at, { store, flowsStore, send });
  world.rowOf = (member) => f.db.prepare("SELECT * FROM member_asks WHERE member_id = ?").get(member) || null;
  return world;
}

const ROWS = [["SYA100", 5], ["SYB101", 8], ["SYC102", 40], ["SYD103", 70]];

export async function routeBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, make = (opts = {}) => build(M, { schemaSql, payloads: { universe: universeWith("2026-08-24", ROWS) }, ...opts }), P = "/api/me/asks";
  {
    const x = make(), empty = await x.call("GET", P);
    same([empty.status, empty.json.mode, empty.json.version, empty.json.asks, empty.etag, empty.json.max, x.reads], [200, "server", 0, [], '"q0"', 8, []], "LIST: a member with none reads an empty list and no record");
    const put = await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10", name: "Cheap", notify: true }] } });
    same([put.status, put.json.version, put.etag, put.json.asks[0].q, put.json.asks[0].n, put.json.asks[0].names, put.json.asks[0].fresh, put.json.asks[0].session, put.json.asks[0].notify], [200, 1, '"q1"', "IV percentile under 10", 2, ["SYA100", "SYB101"], [], "2026-08-24", true], "ASK: a question is answered as it is asked");
    const row = x.rowOf(ALICE);
    must(row && row.ver === 1 && row.session === "2026-08-24" && row.ct.length === 20480 && !JSON.stringify(row).includes("percentile") && !JSON.stringify(row).includes("SYA100"), "ASK: the row holds a session and a seal, never the rule or a name");
    x.payloads.universe = universeWith("2026-08-25", [["SYA100", 5], ["SYB101", 40], ["SYC102", 4], ["SYD103", 70]]);
    const writes = x.f.written(), next = await x.call("GET", P);
    same([next.json.asks[0].names, next.json.asks[0].fresh, next.json.asks[0].gone, next.json.asks[0].looked, next.json.version, x.f.written(), x.rowOf(ALICE).ver], [["SYA100", "SYC102"], ["SYC102"], ["SYB101"], "2026-08-24", 1, writes, 1], "NEXT NIGHT: a read says what is new and what left, and writes nothing");
    const wrong = await x.call("POST", P + "/looked", { body: { session: "2026-08-24" } });
    same([wrong.json.asks[0].fresh, wrong.json.version], [["SYC102"], 2], "LOOKED: an older session clears nothing, and tonight's answer is kept");
    const seen = await x.call("POST", P + "/looked", { body: { session: "2026-08-25" } });
    same([seen.status, seen.json.asks[0].fresh, seen.json.asks[0].gone, seen.json.version], [200, [], [], 3], "LOOKED: seen, nothing is new");
    const idle = x.f.written(), twice = await x.call("POST", P + "/looked", { body: { session: "2026-08-25" } });
    same([twice.json.version, x.f.written()], [3, idle], "LOOKED: twice writes once");
    same((await x.call("GET", P)).json.asks[0].fresh, [], "LOOKED: and stays seen");
    const other = await x.call("GET", P, { member: BOB });
    same([other.json.version, other.json.asks], [0, []], "APART: another member reads nothing of it");
  }
  {
    const x = make();
    await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10" }, { q: "iv percentile over 60" }] } });
    x.payloads.universe = universeWith("2026-08-25", [["SYA100", 5], ["SYB101", 90], ["SYC102", 4], ["SYD103", 70]]);
    const fresh = (r) => r.json.asks.map((a) => a.fresh), one = await x.call("POST", P + "/looked", { body: { session: "2026-08-25", q: "IV percentile under 10" } });
    same([fresh(one), fresh(await x.call("GET", P))], [[[], ["SYB101"]], [[], ["SYB101"]]], "LOOKED: one question opened leaves the news of the other");
    const odd = [];
    for (const body of [{ session: "2026-08-25", q: "" }, { session: "2026-08-25", q: 3 }, { session: "2026-08-25", q: "x".repeat(161) }, { session: "2026-08-25", all: true }, { q: "IV percentile under 10" }]) odd.push((await x.call("POST", P + "/looked", { body })).status);
    same(odd, [400, 400, 400, 400, 400], "LOOKED: and any other body is refused");
    same(fresh(await x.call("POST", P + "/looked", { body: { session: "2026-08-25" } })), [[], []], "LOOKED: without a question all are seen");
  }
  {
    const x = make();
    const bad = async (opts, status, code, m) => { const r = await x.call("PUT", P, opts); same([r.status, r.json.error.code], [status, code], m); return r; };
    await bad({ body: { asks: [] } }, 428, "precondition_required", "WRITE: without a version");
    await bad({ body: { asks: [] }, tag: '"w0"' }, 400, "invalid_precondition", "WRITE: with the watch list's version");
    await bad({ body: { asks: [] }, tag: 'W/"q0"' }, 400, "invalid_precondition", "WRITE: with a weak version");
    await bad({ body: { questions: [] }, tag: '"q0"' }, 400, "invalid_asks", "WRITE: another body");
    const part = await bad({ body: { asks: [{ q: "iv percentile under 10 and something odd" }] }, tag: '"q0"' }, 400, "invalid_asks", "WRITE: a rule read in part");
    must(part.json.why === "unread" && part.json.left.join().includes("something odd") && part.json.said === M.leaf.STAND_WHY.unread && part.json.at === 0, `WRITE: says which words it lost (${JSON.stringify(part.json)})`);
    same(x.rowOf(ALICE), null, "WRITE: and nothing is stored");
    const odd = await bad({ body: { asks: [{ q: "insiders buying" }, { q: "moves with SYZ999" }] }, tag: '"q0"' }, 400, "invalid_asks", "WRITE: a partner Flows does not cover");
    same([odd.json.why, odd.json.at, odd.json.left], ["stranger", 1, ["SYZ999"]], "WRITE: is named");
    await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "insiders buying" }] } });
    const stale = await bad({ body: { asks: [] }, tag: '"q0"' }, 412, "stale_version", "WRITE: a version that has moved on");
    must(stale.etag === '"q1"' && stale.json.version === 1, "WRITE: is told the version it has");
    same((await x.call("PUT", P, { body: { asks: [] }, tag: '"q1"' })).json.asks, [], "WRITE: the last question can go");
    must(x.rowOf(ALICE).ver === 2, "WRITE: and the version still counts");
    await bad({ body: { asks: [] }, tag: '"q2"', same: false }, 403, "forbidden", "WRITE: from another origin");
    await bad({ body: { asks: [] }, tag: '"q2"', headers: { Origin: "https://evil.test", "Sec-Fetch-Site": "cross-site" } }, 403, "forbidden", "WRITE: from a named other origin");
    await bad({ body: { asks: [] }, tag: '"q2"', member: null }, 401, "unauthorized", "WRITE: signed out");
  }
  {
    const x = make({ env: { MEMBER_STATE_KEY: "" } }), r = await x.call("GET", P);
    same([r.json.mode, r.json.reason, r.json.asks, r.json.notify], ["device-only", "key_absent", null, false], "NO KEY: the list stays on the device");
    same((await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "insiders buying" }] } })).json.error.code, "member_state_unavailable", "NO KEY: and the server refuses to store it");
    same(await x.fire(), { session: null, due: 0, answered: 0, raced: 0, unreadable: 0, messages: 0 }, "NO KEY: the nightly pass does nothing");
  }
  {
    const x = make();
    x.f.db.prepare("INSERT INTO member_state (member_id, wl_ver, device_only, updated_ms) VALUES (?, 1, 1, 1)").run(ALICE);
    same([(await x.call("GET", P)).json.reason, (await x.call("PUT", P, { tag: '"q0"', body: { asks: [] } })).json.error.code], ["member_choice", "member_state_unavailable"], "DEVICE ONLY: the member's choice for the list holds here");
  }
  {
    const off = make({ env: { FLOWS_ASKS: "off" } }), own = make({ env: { FLOWS_ASKS: "owner" } });
    same([(await off.call("GET", P)).json.error.code, off.env.MEMBER_STATE_READ.seen.length], ["asks_off", 0], "SWITCH: off is a 404 that spends no limiter");
    same([(await own.call("GET", P)).status, (await own.call("GET", P, { member: OWNER })).status], [403, 200], "SWITCH: owner admits the owner alone");
  }
  {
    const x = make();
    await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10" }] } });
    x.env.MEMBER_STATE_KEY = KEY_PREV;
    const r = await x.call("GET", P);
    same([r.json.unreadable, r.json.asks], [true, []], "UNREADABLE: a row under a lost key is said, not shown as empty");
    same((await x.call("PUT", P, { tag: '"q1"', body: { asks: [] } })).json.error.code, "unreadable_row", "UNREADABLE: and is not overwritten by accident");
    same((await x.call("PUT", P, { tag: '"q1"', body: { asks: [], replaceUnreadable: true } })).status, 200, "UNREADABLE: only on purpose");
    same((await x.call("PUT", P, { tag: '"q2"', body: { asks: [], replaceUnreadable: 1 } })).json.error.code, "invalid_asks", "UNREADABLE: and the flag is a boolean");
  }
  {
    const x = make();
    await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10" }] } });
    x.env.MEMBER_STATE_KEY_PREV = KEY;
    x.env.MEMBER_STATE_KEY = KEY_PREV;
    const before = x.rowOf(ALICE), swept = await x.store.housekeeping(x.env, START, [KEY_PREV, KEY]), after = x.rowOf(ALICE);
    must(swept.asks === 1 && after.kid !== before.kid && after.ver === before.ver, `ROTATION: the night's sweep reseals the questions under the new key (${JSON.stringify(swept)})`);
    x.env.MEMBER_STATE_KEY_PREV = undefined;
    same((await x.call("GET", P)).json.asks[0].names, ["SYA100", "SYB101"], "ROTATION: and they open without the old one");
    const gone = await x.store.remove(x.env, ALICE, START);
    must(gone.asks === 1 && x.rowOf(ALICE) === null, "DELETE: deleting the saved state deletes the questions");
  }
  {
    const x = make({ payloads: {} }), r = await x.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10" }] } });
    same([r.status, r.json.asks[0].session, r.json.asks[0].n, x.rowOf(ALICE).session], [200, null, null, null], "NO RECORD: a question is kept and waits, with no count");
    x.payloads.universe = universeWith("2026-08-24", ROWS);
    same((await x.fire()).answered, 1, "NO RECORD: the next pass answers it");
    same([x.rowOf(ALICE).session, x.sent], ["2026-08-24", []], "NO RECORD: without calling its first answer news");
  }
  return w;
}

export async function tickBattery(M, schemaSql) {
  const w = watch(), { must, same } = w, P = "/api/me/asks", x = build(M, { schemaSql, payloads: { universe: universeWith("2026-08-24", ROWS) } });
  const ask = (member, asks) => x.call("PUT", P, { member, tag: '"q0"', body: { asks } });
  await ask(ALICE, [{ q: "iv percentile < 10", name: "Cheap", notify: true }, { q: "iv percentile over 60", notify: true }]);
  await ask(BOB, [{ q: "iv percentile < 10" }]);
  await ask("member.c", [{ q: "insiders buying", notify: true }, { q: "iv percentile < 10", notify: true }]);
  same(await x.fire(), { session: "2026-08-24", due: 1, answered: 1, raced: 0, unreadable: 0, messages: 0 }, "WAITING: a question the record could not answer is tried once more");
  same(await x.fire(), { session: "2026-08-24", due: 0, answered: 0, raced: 0, unreadable: 0, messages: 0 }, "QUIET: and then the same session has nothing to do");
  x.reads.length = 0;
  await x.fire();
  same(x.reads, ["meta"], "QUIET: and reads only the record's date");
  x.payloads.universe = universeWith("2026-08-25", [["SYA100", 5], ["SYB101", 40], ["SYC102", 4], ["SYE104", 3], ["SYD103", 70]]);
  x.reads.length = 0;
  const first = await x.fire();
  same(first, { session: "2026-08-25", due: 3, answered: 3, raced: 0, unreadable: 0, messages: 2 }, "NIGHT: every member's questions are answered once");
  same(x.reads, ["meta", "universe"], "NIGHT: over one read of the record");
  same(x.sent.map((s) => [s.member, s.message.title, s.message.body]), [[ALICE, "Cheap: 2 new", "SYC102, SYE104. 3 names match. At the Aug 25 close."], ["member.c", "IV percentile under 10: 2 new", "SYC102, SYE104. 3 names match. At the Aug 25 close."]], "NIGHT: one message a member, only for what asked to be told");
  const again = await x.fire();
  same([again.due, again.answered, x.sent.length], [0, 0, 2], "NIGHT: the next firing is silent");
  const bob = await x.call("GET", P, { member: BOB });
  same([bob.json.asks[0].fresh, bob.json.asks[0].gone], [["SYC102", "SYE104"], ["SYB101"]], "NIGHT: who was not told still reads it as new");
  const c = await x.call("GET", P, { member: "member.c" });
  must(c.json.asks[0].why === "absent" && c.json.asks[0].said === M.leaf.STAND_WHY.absent && c.json.asks[1].n === 3, "NIGHT: a measure missing tonight is said for its own question alone");
  x.payloads.universe = universeWith("2026-08-26", [["SYA100", 5], ["SYB101", 6], ["SYC102", 4], ["SYE104", 3], ["SYD103", 70]]);
  x.f.db.prepare("UPDATE member_asks SET ct = ? WHERE member_id = ?").run("A".repeat(20480), BOB);
  x.sent.length = 0;
  const third = await x.fire();
  same([third.due, third.answered, third.unreadable, x.sent.length], [3, 2, 1, 0], "BACK: a name that left for a day and returned is not news, and one unreadable row stops nobody");
  x.payloads.universe = universeWith("2026-08-27", [["SYF105", 5]]);
  const race = x.store.putAsks;
  const racing = { ...x.store, putAsks: async (...a) => { x.f.db.prepare("UPDATE member_asks SET ver = ver + 1 WHERE member_id = ?").run(a[1]); return race(...a); } };
  const lost = await M.asks.askTick(x.env, START, { store: racing, flowsStore: x.flowsStore, send: async () => { x.sent.push(1); return true; } });
  same([lost.answered, lost.raced, x.sent.length], [0, 2, 0], "RACE: a question changed meanwhile is left for the next pass, and nothing is sent");
  const failing = build(M, { schemaSql, payloads: { universe: universeWith("2026-08-24", ROWS) } });
  await failing.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10", notify: true }] } });
  failing.payloads.universe = universeWith("2026-08-25", [["SYZ999", 5]]);
  const lostSend = await failing.fire(async () => false);
  same([lostSend.answered, lostSend.messages], [1, 0], "SEND: a message that did not go is not counted");
  const early = build(M, { schemaSql, payloads: { universe: { ...universeWith("2026-08-24", ROWS), written: new Date(START - 36e5).toISOString() } } }), whole = ["universe-x", "relations"];
  await early.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10", notify: true }] } });
  early.payloads.universe = { ...universeWith("2026-08-25", [["SYZ999", 5]]), written: new Date(START - 36e5).toISOString() };
  const waits = [await early.fire()];
  early.payloads[whole[0]] = { sessionDate: "2026-08-25" };
  early.payloads[whole[1]] = { sessionDate: "2026-08-24" };
  waits.push(await early.fire());
  same([waits.map((x) => [x.session, x.answered]), early.sent.length, early.reads.filter((k) => k !== "meta").length], [[[null, 0], [null, 0]], 0, 1], "PART OF A NIGHT: until the record's other two tables are of the same session nothing is answered, nothing is told and nothing more is read");
  early.payloads[whole[1]] = { sessionDate: "2026-08-25" };
  same([(await early.fire()).answered, early.sent.length], [1, 1], "PART OF A NIGHT: and then it is");
  const stuck = build(M, { schemaSql, payloads: { universe: { ...universeWith("2026-08-24", ROWS), written: new Date(START - 36e5).toISOString() } } });
  await stuck.call("PUT", P, { tag: '"q0"', body: { asks: [{ q: "iv percentile < 10", notify: true }] } });
  stuck.payloads.universe = { ...universeWith("2026-08-25", [["SYZ999", 5]]), written: new Date(START - 7 * 36e5).toISOString() };
  same([(await stuck.fire()).answered, stuck.sent.length], [1, 1], "PART OF A NIGHT: a table that never came is waited for six hours, not for ever");
  const none = build(M, { schemaSql, payloads: {} });
  same((await none.fire()).session, null, "RECORD: with no record there is no pass");
  return w;
}

export async function pushBattery(P, POST) {
  const w = watch(), { must, same } = w, now = 1766361600000;
  const kept = new Map(), sent = [], store = { get: async (k) => structuredClone(kept.get(k)), put: async (k, v) => { kept.set(k, structuredClone(v)); } };
  const env = { FLOWS_FALL: "on", FLOWS_FALL_PUSH: "on", FLOWS_RT_MODE: "on", FLOWS_RT_USERS: OWNER };
  const device = async (n) => {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    return { endpoint: "https://fcm.googleapis.com/fcm/send/" + n, keys: { p256dh: P.b64u(new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))), auth: P.b64u(new Uint8Array(16).fill(n.length)) } };
  };
  const make = () => POST.createPushPost({ env, store: () => store, clock: () => null, send: async (url) => { sent.push(url.split("/").pop()); return new Response(null, { status: 201 }); } });
  const post = make(), ask = async (target, method, u, body, on = post) => {
    const r = await on.route(new Request("https://pulse.internal" + target, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), target, u, now);
    return { status: r.status, json: await r.json() };
  };
  const old = await device("old"), both = await device("both-1"), only = await device("only-1"), theirs = await device("bob-1");
  kept.set(P.PUSH_STORE.subs, [{ u: ALICE, endpoint: old.endpoint, p256dh: old.keys.p256dh, auth: old.keys.auth, at: 1 }]);
  same((await ask("/push", "GET", ALICE)).json.asks, 0, "TOPIC: a device kept before questions existed is not signed up for them");
  await ask("/push", "POST", ALICE, { ...both, topics: { fall: true, asks: true } });
  await ask("/push", "POST", ALICE, { ...only, topics: { asks: true } });
  await ask("/push", "POST", BOB, { ...theirs, topics: { asks: true } });
  same([(await ask("/push", "GET", ALICE)).json.n, (await ask("/push", "GET", ALICE)).json.asks], [3, 2], "TOPIC: each device says what it wants");
  const message = { v: 1, title: "Cheap: 3 new", body: "GS, C, WFC. At the Dec 21 close.", tag: "asks:2026-12-21", url: "/flows/screen/#q=x" };
  const told = await ask("/push/asks", "POST", ALICE, message);
  same([told.status, told.json.tally, sent.sort()], [200, { sent: 2 }, ["both-1", "only-1"]], "SEND: only the member's devices that asked for questions are told");
  sent.length = 0;
  for (const [k, v] of [["title", ""], ["title", "x".repeat(200)], ["url", "https://evil.test/"], ["url", "/lab/"], ["tag", "fall:x"], ["v", 2], ["body", null]]) same((await ask("/push/asks", "POST", ALICE, { ...message, [k]: v })).status, 400, `SEND: ${k} ${JSON.stringify(v).slice(0, 20)} is refused`);
  same(sent, [], "SEND: and nothing leaves");
  same((await ask("/push", "POST", ALICE, { ...only, topics: { other: true } })).status, 400, "TOPIC: an unknown topic is refused");
  await ask("/push", "POST", ALICE, only);
  same([(await ask("/push", "GET", ALICE)).json.asks, kept.get(P.PUSH_STORE.subs).find((x) => x.endpoint === only.endpoint).k], [2, 3], "TOPIC: turning the Waterfall on keeps the questions");
  await ask("/push", "POST", ALICE, { ...only, topics: { fall: false, asks: false } });
  same((await ask("/push", "GET", ALICE)).json.n, 2, "TOPIC: a device that wants nothing is forgotten");
  const again = make();
  same((await ask("/push", "GET", ALICE, undefined, again)).json.asks, 1, "TOPIC: and the choice survives a restart");
  same((await ask("/push/asks", "GET", ALICE)).status, 405, "SEND: only by POST");
  env.FLOWS_FALL_PUSH = "owner";
  same((await ask("/push/asks", "POST", ALICE, message)).status, 404, "SWITCH: closed to members is closed here too");
  return w;
}
