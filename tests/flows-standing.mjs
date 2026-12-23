import assert from "node:assert/strict";
import * as LEAF from "../shared/flows-standing.js";
import * as CRYPTO from "../shared/flows-member-crypto.js";
import * as STORE from "../server/member-store.js";
import * as ASKS from "../server/asks.js";
import * as ROUTE from "../server/routes/flows-asks.js";
import * as ME from "../server/routes/flows-me.js";
import * as PUSH from "../shared/flows-push.js";
import * as POST from "../shared/flows-push-post.js";
import { memberSchemaSql } from "./lib/member-world.mjs";
import { leafBattery, pushBattery, routeBattery, tickBattery, vaultBattery } from "./lib/standing-battery.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const quiet = console.error;
const pushLeaf = async (P) => {
  const sub = { u: "a.b", endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: PUSH.b64u(new Uint8Array(65).fill(4)), auth: PUSH.b64u(new Uint8Array(16)) };
  const link = { v: 1, title: "a", body: "b", tag: "asks:2026-12-21", url: "https://evil.test/" }, bad = [];
  if (P.storedSub(sub).k !== P.PUSH_TOPICS.fall) bad.push("an old device wants the Waterfall alone");
  if (P.askPush(link) !== null) bad.push("a link leaves the site");
  return bad;
};
console.error = () => {};
assert.deepEqual(await pushLeaf(PUSH), []);
const schemaSql = memberSchemaSql(), REAL = { leaf: LEAF, store: STORE, asks: ASKS, route: ROUTE, me: ME };
let checks = 0;
for (const [name, w] of [["leaf", leafBattery(LEAF)], ["vault", await vaultBattery(CRYPTO)], ["route", await routeBattery(REAL, schemaSql)], ["tick", await tickBattery(REAL, schemaSql)], ["push", await pushBattery(PUSH, POST)]]) {
  checks += w.count();
  assert.deepEqual(w.bad.slice(0, 12), [], `${name}: ${w.bad.length} of ${w.count()} fail`);
}

const PLANTS = [
  ["leaf", "a rule kept in part", [['if (left.length) return { ok: false, code: "unread", left };', ""]]],
  ["leaf", "a returning name called new", [["e[2] + gap <= STAND.bridge + (e[2] === 0 ? gap : 0)", "e[2] === 0"]]],
  ["leaf", "a name bridged for ever", [["e && e[2] + gap <= STAND.bridge + (e[2] === 0 ? gap : 0)", "e"]]],
  ["leaf", "the day's gap counted as one", [["const gap = Math.max(1, daysFrom(ask.s, world.session))", "const gap = 1"]]],
  ["leaf", "the first answer as news", [["a: first ? world.session : ask.a", 'a: first ? "2026-08-01" : ask.a']]],
  ["leaf", "an older record answers again", [["ask.s >= world.session", "ask.s === world.session"]]],
  ["leaf", "a missing measure read as no filter", [["if (run.applied.slice(0, filters.length).some((x) => x !== true)) return null;", ""]]],
  ["leaf", "new counted from the look day itself", [["if (e < since) base.fresh.push(t);", "if (e <= since) base.fresh.push(t);"]]],
  ["leaf", "gone names that were not there at the look", [["else if (d <= since && e >= since)", "else if (d > 0)"]]],
  ["leaf", "a wide answer listed", [["if (names.length > STAND.names) return", "if (names.length > 9999) return"]]],
  ["leaf", "looked without the answer's session", [["session === ask.s && ask.a !== ask.s", "ask.a !== ask.s"]]],
  ["leaf", "matches shed to fit", [["[...m.filter((e) => e[2] === 0), ...m.filter((e) => e[2] > 0).sort(byAge).slice(0, most)]", "m.slice(0, most)"]]],
  ["leaf", "one rule twice", [['if (asks.some((a) => a.q === rule.q)) return bad("twice", i);', ""]]],
  ["leaf", "answers lost on a rename", [["(had.get(rule.q) || blank(rule.q, \"\", 0))", "blank(rule.q, \"\", 0)"]]],
  ["leaf", "a name that is a word passed over", [["const ANY = Object.freeze({ has: () => true });", "const ANY = null;"]]],
  ["leaf", "undated names lost with the column they need", [['      if (unreported(f)) out.add("rd");\n', ""]]],
  ["leaf", "the second table asked for as a column", [["else if (f.k && !measureOf(f.k).late) for", "else if (f.k) for"]]],
  ["leaf", "the second table left unread", [["openScreen((extras && Array.isArray(universe.t) && joinUniverse(universe, extras)) || universe)", "openScreen(universe)"]]],
  ["leaf", "a message for nothing", [["const list = items.filter((x) => x.names.length);", "const list = items;"]]],
  ["leaf", "brackets kept in a name", [["\\ufeff<>]", "\\ufeff]"]]],
  ["vault", "the member left out of the key", [["info: enc.encode(vault.label + memberId) }", "info: enc.encode(vault.label) }"]]],
  ["vault", "the version left out of the seal", [['return enc.encode(vault.label + memberId + "|" + version);', "return enc.encode(vault.label + memberId);"]]],
  ["vault", "the length of the text shown", [["const plain = new Uint8Array(vault.bytes).fill(0x20);", "const plain = new Uint8Array(body.length).fill(0x20);"]]],
  ["store", "a write over a newer one", [["updated_ms = excluded.updated_ms WHERE member_asks.ver = ?5", "updated_ms = excluded.updated_ms WHERE ?5 >= 0"]]],
  ["store", "questions left behind by a delete", [["DELETE FROM member_asks WHERE member_id = ?1", "DELETE FROM member_asks WHERE member_id = ?1 AND ver < 0"]]],
  ["store", "the old key's rows never resealed", [["SELECT member_id, kid, iv, ct, ver, session FROM member_asks WHERE kid <> ?1 LIMIT 50", "SELECT member_id, kid, iv, ct, ver, session FROM member_asks WHERE kid = ?1 LIMIT 50"]]],
  ["store", "every row due every time", [["WHERE session IS NULL OR session < ?1 ORDER", "WHERE session IS NULL OR session <= ?1 ORDER"]]],
  ["store", "a waiting question never due", [["WHERE session IS NULL OR session < ?1 ORDER", "WHERE session < ?1 ORDER"]]],
  ["asks", "news sent though not asked for", [["ask.p === 1 && settled[i].moved", "settled[i].moved"]]],
  ["asks", "sent before it is kept", [["if (!wrote || !wrote.ok) { out.raced++; continue; }", ""]]],
  ["asks", "one unreadable row stops the night", [["if (read.unreadable) { out.unreadable++; continue; }", "if (read.unreadable) { out.unreadable++; return out; }"]]],
  ["asks", "an unreadable row read as empty and overwritten", [["if (read.unreadable) { out.unreadable++; continue; }", ""]]],
  ["asks", "the record read for every firing", [["if (!rows.length) return out;", ""], ["const held = [];", "await answersFor(env, flowsStore, []);\n  const held = [];"]]],
  ["asks", "a night answered by half", [["return waited || BESIDE.every(", "return true || BESIDE.every("]]],
  ["asks", "a night waited for without end", [["now - written > ASKS_PATIENCE_MS", "false"]]],
  ["asks", "the switch ignored", [['modeOf(env[ASKS_SWITCH]) === "off" || ', ""], ["!secretUsable(env.MEMBER_STATE_KEY)", "false"]]],
  ["route", "a read that writes", [["    const opened = await openAsks(env, held.row);\n    return view(env, id, { version, reason, settled: await settledFor(env, opened.asks), unreadable: opened.unreadable });", "    const opened = await openAsks(env, held.row);\n    const settled = await settledFor(env, opened.asks);\n    if (held.row) await store.putAsks(env, id, { expected: version, ...(await sealAsks(env, id, version + 1, settled.map((x) => x.ask))), session: null, now: now() });\n    return view(env, id, { version, reason, settled, unreadable: opened.unreadable });"]]],
  ["route", "no version asked for", [['if (precondition.state === "missing") throw HttpError.of("precondition_required");', 'if (precondition.state === "missing") precondition.version = 0;']]],
  ["route", "the watch list's tag accepted", [['/^"q(0|', '/^"[qw](0|']]],
  ["route", "an unreadable row overwritten", [["if (opened.unreadable && replaceUnreadable !== true) throw", "if (false) throw"]]],
  ["route", "a lost key shown as no questions", [["unreadable: opened.unreadable });\n  };\n\n  const drop", "unreadable: false });\n  };\n\n  const drop"]]],
  ["route", "the device-only choice ignored", [['held.deviceOnly ? "member_choice" : null', "null"]]],
  ["route", "a waiting question marked answered", [["if (asks.some((x) => x.s === null)) return floor;", 'if (asks.some((x) => x.s === null)) return "2026-08-24";']]],
  ["route", "one question's look clears them all", [["(one && x.ask.q !== body.q ? x : {", "(false ? x : {"]]],
  ["route", "looked writes every time", [["if (settled.every((x, i) => x.ask === opened.asks[i])) return", "if (false) return"]]],
];
const PUSH_PLANTS = [
  ["post", "every device told of a question", [["(x) => x === u, now, PUSH_TOPICS.asks) });", "(x) => x === u, now) });"]]],
  ["post", "every member told of a question", [["(x) => x === u, now, PUSH_TOPICS.asks) });", "() => true, now, PUSH_TOPICS.asks) });"]]],
  ["post", "any message passed on", [["const message = askPush(await body());", "const message = await body();"]]],
  ["post", "a choice overwritten by the Waterfall's switch", [["topicsOf(sent, before ? before.k : 0)", "topicsOf(sent, 0)"]]],
  ["push", "old devices signed up for everything", [["x.k <= TOPIC_ALL ? x.k : PUSH_TOPICS.fall }", "x.k <= TOPIC_ALL ? x.k : TOPIC_ALL }"]]],
  ["push", "a link to anywhere", [['if (!value.url.startsWith("/flows/") || ', "if ("]]],
];
const FILES = { leaf: "shared/flows-standing.js", vault: "shared/flows-member-crypto.js", store: "server/member-store.js", asks: "server/asks.js", route: "server/routes/flows-asks.js" };
let killed = 0;
for (const [part, id, transforms] of process.env.QUICK ? PLANTS.slice(-10) : PLANTS) {
  const mod = await loadMutated(FILES[part], transforms);
  let bad = [];
  try {
    bad = part === "leaf" ? leafBattery(mod).bad : part === "vault" ? (await vaultBattery(mod)).bad
      : [...(await routeBattery({ ...REAL, [part]: mod }, schemaSql)).bad, ...(await tickBattery({ ...REAL, [part]: mod }, schemaSql)).bad];
  } catch (error) { bad = ["threw " + error.message]; }
  assert.ok(bad.length > 0, `planted: ${id} passes every check`);
  killed++;
}
for (const [part, id, transforms] of PUSH_PLANTS) {
  const mod = await loadMutated(part === "post" ? "shared/flows-push-post.js" : "shared/flows-push.js", transforms);
  let bad = [];
  try { bad = (part === "post" ? await pushBattery(PUSH, mod) : { bad: await pushLeaf(mod) }).bad; } catch (error) { bad = ["threw " + error.message]; }
  assert.ok(bad.length > 0, `planted: ${id} passes every check`);
  killed++;
}
console.error = quiet;
console.log(`✓ flows-standing: ${checks} assertions, ${killed} planted wrong builds caught`);
