import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createDecipheriv, createECDH, createHmac } from "node:crypto";
import * as REAL from "../shared/flows-push.js";
import * as HUB from "../shared/flows-rt-hub.js";
import * as POST from "../shared/flows-push-post.js";
import * as FALL from "../shared/flows-fall.js";
import * as ROUTES from "../server/routes/flows-push.js";
import * as PAGES from "../shared/flows-pages.js";
import { flowsPageRows } from "../server/routes/flows-pages.js";
import { easternInstant } from "../shared/flows-freshness.js";
import { createFakeVendor, fetchFor, createFakeVendorSocket, createVirtualTimers, socketNews } from "./rt-fixtures.mjs";
import { loadMutated } from "./truth/mutants.mjs";

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const deep = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const FX = JSON.parse(readFileSync(new URL("./fixtures-push-rfc.json", import.meta.url), "utf8"));
const te = new TextEncoder();
const td = new TextDecoder();
const raw = (s) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();

function decrypt(body, uaPrivate, uaPublic, auth) {
  const b = Buffer.from(body);
  const salt = b.subarray(0, 16);
  const rs = b.readUInt32BE(16);
  const idlen = b[20];
  const keyid = b.subarray(21, 21 + idlen);
  const ct = b.subarray(21 + idlen);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(raw(uaPrivate));
  const secret = ecdh.computeSecret(keyid);
  const prkKey = hmac(raw(auth), secret);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\u0000"), raw(uaPublic), keyid, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\u0000"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\u0000"), Buffer.from([1])])).subarray(0, 12);
  const d = createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  let i = pt.length - 1;
  while (i >= 0 && pt[i] === 0) i--;
  if (i < 0 || pt[i] !== 2) throw new Error("no last-record delimiter");
  return { plain: pt.subarray(0, i), rs, idlen, keyid, salt, recordLen: ct.length };
}

async function senderOf(asPrivate, asPublic) {
  const pub = raw(asPublic);
  const jwk = { kty: "EC", crv: "P-256", x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)), d: asPrivate };
  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicKey = await crypto.subtle.importKey("raw", pub, { name: "ECDH", namedCurve: "P-256" }, true, []);
  return { privateKey, publicKey };
}

async function verifyToken(token, pubRaw) {
  const [h, b, s] = token.split(".");
  const key = await crypto.subtle.importKey("raw", raw(pubRaw), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const good = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw(s), te.encode(h + "." + b));
  return { good, head: JSON.parse(td.decode(raw(h))), body: JSON.parse(td.decode(raw(b))), sigLen: raw(s).length };
}

function freshUa() {
  const e = createECDH("prime256v1");
  e.generateKeys();
  return { priv: b64u(e.getPrivateKey()), pub: b64u(e.getPublicKey()), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
}

const T0 = Date.UTC(2026, 11, 8, 15, 4, 0);
const row = (o = {}) => ({ v: 1, id: "SYX101|c|2026-12-18", ts: T0, session: "2026-12-08", t: "SYX101", r: "c", e: "2026-12-18", s: 82.4, n: 6, pc: 123456700, ...o });

async function leafBattery(P) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const R = FX.rfc8291;

  const sender = await senderOf(R.asPrivate, R.asPublic);
  const body = await P.encrypt({ p256dh: R.uaPublic, auth: R.authSecret }, te.encode(R.plaintext), { salt: P.unb64u(R.salt), sender });
  want(P.b64u(body) === R.body, "RFC 8291: the worked example encrypts to the published body, byte for byte");
  want(P.b64u(body.subarray(0, 86)) === R.header && P.b64u(body.subarray(86)) === R.ciphertext, "with the published 86-octet header and ciphertext");

  const ua = freshUa();
  for (const text of ["", "x", "Ünïcödé ✓ 1,234.56", "a".repeat(2999)]) {
    const enc = await P.encrypt({ p256dh: ua.pub, auth: ua.auth }, te.encode(text));
    let out = null;
    try { out = decrypt(enc, ua.priv, ua.pub, ua.auth); } catch (e) { out = { error: String(e.message) }; }
    want(out && !out.error && td.decode(out.plain) === text, `ROUND TRIP: a message of ${text.length} characters opens with Node's own crypto (${out && out.error})`);
    want(out && out.rs === 4096 && out.idlen === 65 && out.keyid[0] === 4, "with a record size of 4096 and the sender's uncompressed key as the key id");
  }
  const twice = [await P.encrypt({ p256dh: ua.pub, auth: ua.auth }, te.encode("same")), await P.encrypt({ p256dh: ua.pub, auth: ua.auth }, te.encode("same"))];
  want(P.b64u(twice[0].subarray(0, 16)) !== P.b64u(twice[1].subarray(0, 16)) && P.b64u(twice[0].subarray(21, 86)) !== P.b64u(twice[1].subarray(21, 86)), "each message has its own salt and its own sender key");

  const X = FX.rfc8292;
  const rfcToken = await verifyToken(X.token, X.k);
  want(rfcToken.good && rfcToken.sigLen === 64, "RFC 8292: the published token verifies against its key, a 64-byte signature");
  want(JSON.stringify(rfcToken.head) === JSON.stringify(X.header) && JSON.stringify(rfcToken.body) === JSON.stringify(X.body), "with the published header and claims");
  want(P.b64u(P.concat([4], P.unb64u(X.x), P.unb64u(X.y))) === X.k, "and its key is the uncompressed point of the published coordinates");

  const made = await P.makeVapid();
  const vapid = await P.vapidOf(made);
  want(vapid && typeof vapid.pub === "string" && P.unb64u(vapid.pub).length === 65, "VAPID: a generated key is stored as a key with an uncompressed public point");
  want(await P.vapidOf({ ...made, v: 2 }) === null && await P.vapidOf({ v: 1, jwk: { ...made.jwk, crv: "P-384" } }) === null && await P.vapidOf({ v: 1, jwk: { ...made.jwk, d: "AA" } }) === null && await P.vapidOf(null) === null, "and a stored key of another version, curve or shape is refused");
  const token = await P.vapidToken(vapid, "https://fcm.googleapis.com", T0);
  const t = await verifyToken(token, vapid.pub);
  want(t.good && t.sigLen === 64 && t.head.alg === "ES256" && t.head.typ === "JWT", "the token verifies against the stored key as ES256");
  want(t.body.aud === "https://fcm.googleapis.com" && t.body.exp - Math.floor(T0 / 1000) > 0 && t.body.exp - Math.floor(T0 / 1000) <= 24 * 3600 && t.body.sub === "https://anilkaya.org/flows/about/", "with the push service's origin, an expiry within a day and the site as the contact, never a person's address");
  const cache = new Map();
  const a1 = await P.tokenFor(cache, vapid, "https://fcm.googleapis.com", T0);
  const a2 = await P.tokenFor(cache, vapid, "https://fcm.googleapis.com", T0 + 30 * 60000);
  const a3 = await P.tokenFor(cache, vapid, "https://fcm.googleapis.com", T0 + 61 * 60000);
  const other = await P.vapidOf(await P.makeVapid());
  const a4 = await P.tokenFor(cache, other, "https://fcm.googleapis.com", T0 + 62 * 60000);
  want(a1 === a2 && a2 !== a3 && a4 !== a3 && (await verifyToken(a4, other.pub)).good, "a token is reused for an hour at one push service and never across keys");

  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc123", p256dh: ua.pub, auth: ua.auth };
  const req = await P.pushRequest(sub, { v: 1, title: "x" }, vapid, { now: T0 });
  const auth = /^vapid t=([^,]+), k=(.+)$/.exec(req.init.headers.Authorization);
  want(req.url === sub.endpoint && req.init.method === "POST" && req.init.headers["Content-Encoding"] === "aes128gcm" && req.init.headers.TTL === "600" && req.init.headers.Urgency === "high", "REQUEST: a POST to the endpoint, aes128gcm, a ten-minute TTL, high urgency");
  want(auth && auth[2] === vapid.pub && (await verifyToken(auth[1], vapid.pub)).good, "with the vapid scheme's token and key");
  let opened = null;
  try { opened = JSON.parse(td.decode(decrypt(req.init.body, ua.priv, ua.pub, ua.auth).plain)); } catch { opened = null; }
  want(opened && opened.title === "x", "and a body the subscription opens");
  let over = null;
  try { await P.pushRequest(sub, { v: 1, title: "x".repeat(3100) }, vapid, { now: T0 }); } catch (e) { over = e; }
  want(over !== null, "a message over its limit is refused, never cut");

  const goodHosts = [
    "https://fcm.googleapis.com/fcm/send/eXaMpLe:APA91b",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAAABk",
    "https://web.push.apple.com/QGuQyavXutnMHU",
    "https://wns2-par02p.notify.windows.com/w/?token=BQYAAAD",
    "https://android.googleapis.com/gcm/send/abc",
    "https://api.push.apple.com/3/device/abc",
  ];
  const badHosts = [
    "http://fcm.googleapis.com/fcm/send/x", "https://user:pw@fcm.googleapis.com/fcm/send/x", "https://fcm.googleapis.com:8443/fcm/send/x",
    "https://fcm.googleapis.com.evil.example/x", "https://evilnotify.windows.com/w/?token=x", "https://notify.windows.com/w/", "https://127.0.0.1/x",
    "https://localhost/x", "https://[::1]/x", "https://example.com/push", "https://fcm.googleapis.com/fcm/send/x#frag", "https://FCM.googleapis.com/fcm/send/x",
    "https://fcm.googleapis.com/" + "a".repeat(1100), "javascript:alert(1)", "", null, 42,
  ];
  want(goodHosts.every((u) => P.endpointOf(u) === u), "ENDPOINTS: the browsers' push services are accepted, a query included");
  const leaked = badHosts.filter((u) => P.endpointOf(u) !== null);
  want(leaked.length === 0, "and plain http, credentials, a port, a lookalike, a bare or dotless suffix, an address, a fragment, a non-canonical form, an oversize or a non-string are refused (" + leaked.join(" ") + ")");
  deep(P.PUSH_HOSTS.exact.length + P.PUSH_HOSTS.suffix.length, 6, "six push-service host rules");

  want(P.subscriptionOf({ endpoint: goodHosts[0], keys: { p256dh: ua.pub, auth: ua.auth } }).endpoint === goodHosts[0], "SUBSCRIPTION: a browser's subscription is read");
  const errs = [
    [null, "not_object"], [[], "not_object"], [{ endpoint: "https://example.com/x", keys: { p256dh: ua.pub, auth: ua.auth } }, "endpoint"],
    [{ endpoint: goodHosts[0] }, "p256dh"], [{ endpoint: goodHosts[0], keys: { p256dh: ua.pub.slice(0, 40), auth: ua.auth } }, "p256dh"],
    [{ endpoint: goodHosts[0], keys: { p256dh: "A" + ua.pub.slice(1), auth: ua.auth } }, "p256dh"], [{ endpoint: goodHosts[0], keys: { p256dh: ua.pub, auth: "AAAA" } }, "auth"],
    [{ endpoint: goodHosts[0], keys: { p256dh: ua.pub, auth: ua.auth + "=" } }, "auth"],
  ];
  const wrongErr = errs.filter(([b, e]) => P.subscriptionOf(b).error !== e);
  want(wrongErr.length === 0, "and each malformed subscription is refused by its reason (" + wrongErr.map(([, e]) => e).join(",") + ")");
  const offCurve = P.b64u(P.concat([4], new Uint8Array(64).fill(7)));
  want(await P.subscriptionCheck({ p256dh: ua.pub }) === true && await P.subscriptionCheck({ p256dh: offCurve }) === false, "a key off the curve is refused when it is imported");

  const kept = P.storedSub({ u: "anilkaya", endpoint: goodHosts[0], p256dh: ua.pub, auth: ua.auth, at: 5 });
  want(kept && kept.u === "anilkaya" && kept.endpoint === goodHosts[0] && kept.at === 5 && P.storedSub({ endpoint: goodHosts[0], p256dh: ua.pub, auth: ua.auth }) === null && P.storedSub({ u: "x", endpoint: "https://example.com/p", p256dh: ua.pub, auth: ua.auth }) === null, "STORED: a kept device is read back by its member, endpoint and keys, and one without a member or off the allowlist is dropped");
  want(P.unb64u("") !== null && P.unb64u("AA") !== null && P.unb64u("AB") === null && P.unb64u("A") === null && P.unb64u("AA==") === null && P.unb64u("A+/A") === null, "BASE64URL: only the canonical unpadded url-safe form is read");

  const verdicts = [[201, "sent"], [202, "sent"], [404, "gone"], [410, "gone"], [429, "limited"], [500, "retry"], [503, "retry"], [400, "refused"], [401, "refused"], [403, "refused"], [413, "refused"], [null, "failed"], [undefined, "failed"]];
  const vwrong = verdicts.filter(([s, v]) => P.pushVerdict(s) !== v);
  want(vwrong.length === 0, "VERDICT: accepted is sent, 404 and 410 are gone, 429 limited, 5xx retry, other 4xx refused, no status failed (" + JSON.stringify(vwrong) + ")");

  const rows = [row(), row({ id: "B", t: "SYA202", r: "p", s: 76, ts: T0 - 9 * 60000 }), row({ id: "C", ts: T0 - 11 * 60000 }), row({ id: "D", ts: T0 + 2 * 60000 }), row({ id: "E", t: "bad name" })];
  const p1 = P.pushPick(rows, { sent: new Set(), now: T0 });
  want(JSON.stringify(p1.pick.map((x) => x.id)) === JSON.stringify(["B", "SYX101|c|2026-12-18"]) && p1.capped === 0, "PICK: only clusters that turned strong in the last ten minutes, oldest first, never one from the future or one that cannot be read (" + p1.pick.map((x) => x.id) + ")");
  want(P.pushPick(rows, { sent: new Set(["B"]), now: T0 }).pick.length === 1, "and never one already sent");
  const many = Array.from({ length: 50 }, (_, i) => row({ id: "M" + String(i).padStart(2, "0"), ts: T0 - i * 1000 }));
  const p2 = P.pushPick(many, { sent: new Set(), now: T0 });
  want(p2.pick.length === 40 && p2.capped === 10, "at most forty a session, the rest counted (" + p2.pick.length + "," + p2.capped + ")");
  const p3 = P.pushPick(many, { sent: new Set(Array.from({ length: 39 }, (_, i) => "Z" + i)), now: T0 });
  want(p3.pick.length === 1 && p3.capped === 49, "counting what the session has sent already");
  want(P.pushPick([row(), row()], { sent: new Set(), now: T0 }).pick.length === 1, "and one cluster once");

  const one = P.pushMessage([row()]);
  want(one && one.title === "SYX101 calls turned strong" && one.body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · 18:04 TRT", "MESSAGE: one cluster says its ticker, side, score, premium, prints, expiry and time in TRT (" + (one && one.body) + ")");
  want(one && one.url === "/flows/waterfall/#ck=SYX101%7Cc%7C2026-12-18" && one.tag === "fall:SYX101|c|2026-12-18" && one.ts === T0, "and opens that cluster on the Waterfall");
  want(P.pushMessage([row({ n: 1, pc: 4500000 })]).body.includes("$45.0K in 1 print ·"), "a single print is a print");
  const batch = P.pushMessage([row({ id: "A1", t: "SYA101", s: 71 }), row({ id: "A2", t: "SYA202", r: "p", s: 90, ts: T0 + 60000 }), row({ id: "A3", t: "SYA303", s: 75 }), row({ id: "A4", t: "SYA404", s: 80 }), row({ id: "A5", t: "SYA505", s: 72 }), row({ id: "A6", t: "SYA606", s: 73 })]);
  want(batch && batch.title === "6 clusters turned strong" && batch.body === "SYA202 puts 90 · SYA404 calls 80 · SYA303 calls 75 · SYA606 calls 73 and 2 more · 18:05 TRT" && batch.url === "/flows/waterfall/", "several clusters are one message, the strongest named first (" + (batch && batch.body) + ")");
  want(P.pushMessage([row({ fd: 1, fdw: "2026-12-15" })]).body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · FDA date before expiry · 18:04 TRT" && P.pushMessage([row({ fd: 2, fdw: "2026-10-01/2026-12-31" })]).body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · FDA window overlaps expiry · 18:04 TRT", "a cluster whose name the FDA calendar dates inside the option's life, or a window overlapping it, says so before the time");
  want(!/FDA/.test(P.pushMessage([row({ fd: 0 })]).body) && !/FDA/.test(P.pushMessage([row({ fd: 7 })]).body), "and one the calendar clears, or a code outside the three, says nothing of it");
  const fdaBatch = P.pushMessage([row({ id: "F1", t: "SYA101", s: 71, fd: 1 }), row({ id: "F2", t: "SYA202", r: "p", s: 90, ts: T0 + 60000, fd: 0 })]);
  want(fdaBatch && fdaBatch.body === "SYA202 puts 90 · SYA101 calls 71 (FDA) · 18:05 TRT", "and in a batch the name is marked (" + (fdaBatch && fdaBatch.body) + ")");
  const after = (o = {}) => row({ na: { ts: T0 + 12 * 60000, min: 35, h: "Acme wins a supply contract" }, ...o });
  want(P.newsAfter(after()) && !P.newsAfter(row()) && !P.newsAfter(after({ na: { ts: T0, min: 23, h: "x" } })) && !P.newsAfter(after({ na: { ts: T0 - 60000, min: 22, h: "x" } })) && !P.newsAfter(after({ na: { ts: T0 + 60000, min: -1, h: "x" } })) && !P.newsAfter(after({ t: "" })), "NEWS: a strong cluster's first headline counts only when it came after the cluster turned strong");
  const nn = P.newsPick([after(), after(), after({ id: "N2", ts: T0 - 60000, na: { ts: T0 + 5 * 60000, min: 9, h: "Earlier" } }), after({ id: "N3", ts: T0 - 30 * 60000, na: { ts: T0 - 15 * 60000, min: 20, h: "Old" } }), after({ id: "N4", na: { ts: T0 + 12 * 60000 + 2 * 60000, min: 50, h: "Ahead" } }), row({ id: "N5" })], { sent: new Set([after().id]), now: T0 + 12 * 60000 });
  want(JSON.stringify(nn.pick.map((x) => x.id)) === JSON.stringify(["N2", "SYX101|c|2026-12-18"]) && nn.capped === 0, "and is picked once, oldest headline first, only within ten minutes of it and never ahead, whatever strong clusters were already sent (" + nn.pick.map((x) => x.id) + ")");
  want(P.newsPick([after()], { sent: new Set([after().id + "|news"]), now: T0 + 12 * 60000 }).pick.length === 0, "never a headline already sent for that cluster");
  const fullNews = new Set(Array.from({ length: 20 }, (_, i) => "X" + i + "|news"));
  const fullStrong = new Set(Array.from({ length: 40 }, (_, i) => "Y" + i));
  want(P.newsPick([after()], { sent: fullNews, now: T0 + 12 * 60000 }).pick.length === 0 && P.newsPick([after()], { sent: fullStrong, now: T0 + 12 * 60000 }).pick.length === 1 && P.pushPick([row()], { sent: fullNews, now: T0 }).pick.length === 1, "twenty headline messages a session, counted apart from the strong ones");
  const nm = P.newsMessage([after()]);
  want(nm && nm.title === "SYX101 calls: a headline after the cluster" && nm.body === "Acme wins a supply contract · 12 min after it turned strong, 35 after the first print · 18:16 TRT", "a headline message names the cluster, gives the headline and how long after it turned strong and after its first print, in TRT (" + (nm && nm.body) + ")");
  want(nm && nm.tag === "fall:news:SYX101|c|2026-12-18" && nm.url === "/flows/waterfall/#ck=SYX101%7Cc%7C2026-12-18" && nm.ts === T0 + 12 * 60000, "opens the cluster and replaces only its own earlier message");
  const longH = "Acme " + "rises ".repeat(40);
  const nl = P.newsMessage([after({ na: { ts: T0 + 12 * 60000, min: 35, h: longH.trim() } })]);
  want(nl && nl.body.split(" · ")[0].length <= 120 && nl.body.split(" · ")[0].endsWith("\u2026") && !/rise\u2026|ris\u2026/.test(nl.body.split(" · ")[0].slice(-6).replace("rises\u2026", "")), "a long headline is cut at a word with an ellipsis (" + (nl && nl.body.slice(0, 40)) + ")");
  want(P.newsMessage([after({ na: { ts: T0 + 12 * 60000, min: 35, h: null } })]).body === "12 min after it turned strong, 35 after the first print · 18:16 TRT", "and with no headline text the message gives the times alone");
  const nb2 = P.newsMessage([after({ id: "B1", t: "SYA101" }), after({ id: "B2", t: "SYA202", r: "p", na: { ts: T0 + 14 * 60000, min: 40, h: "x" } })]);
  want(nb2 && nb2.title === "2 strong clusters drew a headline" && nb2.body === "SYA101 calls · SYA202 puts · 18:18 TRT" && nb2.url === "/flows/waterfall/", "several are one message (" + (nb2 && nb2.body) + ")");
  want(P.newsMessage([row()]) === null && P.newsMessage([]) === null, "and a cluster with no later headline makes none");
  const early = P.pushMessage([row({ na: { ts: T0 - 5 * 60000, min: 3, h: "Before" } })]);
  const more = P.pushMessage([row({ ox: 2, oxp: 340000000, oxf: 0, fd: 1, fdw: "2026-12-15" })]);
  const oneMore = P.pushMessage([row({ ox: 1, oxp: 90000000, oxf: 1 })]);
  want(more && more.body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · 2 more expiries flagged · FDA date before expiry · 18:04 TRT" && oneMore && oneMore.body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · at least 1 more expiry flagged · 18:04 TRT", "a cluster whose name and side also scored in other expiries says how many, as a floor where the book was full (" + (more && more.body) + " | " + (oneMore && oneMore.body) + ")");
  want(!/more expir/.test(P.pushMessage([row({ ox: 0, oxp: 0, oxf: 0 })]).body) && !/more expir/.test(P.pushMessage([row({ ox: null })]).body), "and none, or an unknown count, says nothing");
  const wave = P.pushMessage([row({ ox: 1, oxp: 90000000, oxf: 0, pk: 5, pf: 2, pn: ["SYA202", "SYB303"] })]);
  const apart = P.pushMessage([row({ pk: 4, pf: 0, pn: [] })]);
  const full = P.pushMessage([row({ ox: 0, oxp: 0, oxf: 1, pk: 4, pf: 0, pn: [] })]);
  const floorWave = P.pushMessage([row({ ox: 0, oxp: 0, oxf: 1, pk: 3, pf: 1, pn: ["SYA202"] })]);
  want(wave && wave.body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · 1 more expiry flagged · 2 of 5 peers flagged · 18:04 TRT" && apart && apart.body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · no peer of 4 flagged · 18:04 TRT", "a cluster says how many of its partners beyond the market are flagged on its side, or that none is (" + (wave && wave.body) + " | " + (apart && apart.body) + ")");
  want(full && !/peer/.test(full.body) && floorWave && /· at least 1 of 3 peers flagged ·/.test(floorWave.body), "once the book has refused a cluster, none is not said and a count is a floor (" + (floorWave && floorWave.body) + ")");
  want([{ pk: null, pf: null }, { pk: 0, pf: 0 }, { pk: 2, pf: 3 }, { pk: "4", pf: 0 }].every((o) => !/peer/.test(P.pushMessage([row(o)]).body)), "and no relations, no partner or a count it cannot read says nothing");
  want(early && early.body === "Score 82 · $1.23M in 6 prints · 18 Dec expiry · after a headline · 18:04 TRT" && !/after a headline/.test(P.pushMessage([after()]).body), "a cluster that turned strong after a headline on its name says so; one whose headline came later does not (" + (early && early.body) + ")");
  const newsTexts = [nm, nb2, early].map((m) => m.title + " " + m.body).join(" ");
  want(!/whale|tape|unusual|insider|informed|leak|ET\b|EST|EDT|UTC/i.test(newsTexts), "and none of them claims who traded or why");
  want(P.pushMessage([]) === null && P.pushMessage([row({ t: "" })]) === null, "nothing readable is no message");
  const texts = [one, batch, P.pushTestMessage(T0)].map((m) => m.title + " " + m.body).join(" ");
  want(!/whale|tape|unusual|insider|ET\b|EST|EDT|UTC/i.test(texts), "the words say the house's: no provider's name, no tape, no insider claim, only TRT");

  want(P.pushMode({}) === "off" && P.pushMode({ FLOWS_FALL_PUSH: " Owner " }) === "owner" && P.pushMode({ FLOWS_FALL_PUSH: "on" }) === "on" && P.pushMode({ FLOWS_FALL_PUSH: "yes" }) === "off", "SWITCH: on, owner, and anything else is off");
  const env = (push, fall) => ({ FLOWS_FALL_PUSH: push, FLOWS_FALL: fall });
  want(P.pushOpen(env("owner", "owner"), true) && !P.pushOpen(env("owner", "owner"), false) && !P.pushOpen(env("owner", "on"), false) && P.pushOpen(env("owner", "on"), true) && !P.pushOpen(env("owner", "off"), true) && !P.pushOpen(env("on", "owner"), false) && P.pushOpen(env("on", "on"), false) && !P.pushOpen(env("off", "on"), true), "a member may subscribe only where the switch and the Waterfall itself admit them");
  return bad;
}

deep(await leafBattery(REAL), [], "the push leaf encrypts to RFC 8291's worked example, signs RFC 8292 tokens, admits only the browsers' push services and picks and words each notification by its rules");

const DAY = "2026-09-30";
const PREV = "2026-09-29";
const NAME = "SYX101";
const SKEY = "sock-key-push-4b3a2c1d0e9f";
const T1 = easternInstant(DAY, 10 * 60);

const ot = (o = {}) => ({
  id: "p-1", underlying_symbol: NAME, executed_at: T1, nbbo_bid: "0.70", nbbo_ask: "0.80", size: 500, price: "0.80",
  option_symbol: NAME + "261009C00060000", created_at: T1 + 40, report_flags: ["intermarket_sweep"], tags: ["ask_side", "bullish"],
  expiry: "2026-10-09", option_type: "call", open_interest: 100, strike: "60.0000000000", premium: "40000.00", volume: 600,
  underlying_price: "50.00", implied_volatility: "0.60", delta: "0.20", theta: "-0.05", gamma: "0.03", vega: "0.02", rho: "0.001",
  ...o,
});

const ctxOf = () => FALL.fallContextOf({
  session: PREV, t: [NAME, "SYA202"], ed: [9, null], mcap: [10, null], units: { ed: ["sessions", 1], mcap: ["usd", 1e-8] },
});

function memoryStore({ failPut = null } = {}) {
  const map = new Map();
  return {
    map,
    get: async (k) => (map.has(k) ? JSON.parse(JSON.stringify(map.get(k))) : undefined),
    put: async (k, v) => { if (failPut && failPut(k)) throw new Error("storage refused"); map.set(k, JSON.parse(JSON.stringify(v))); },
    delete: async (k) => map.delete(k),
  };
}

const ROSTER = () => ({ clock: null, boards: { long: { rows: [] }, short: { rows: [] }, watch: { rows: [] } }, focus: null });

function rig(H, { start = T1, env = {}, store = memoryStore(), status = () => 201, post = null } = {}) {
  const state = { t: start };
  const vendor = createFakeVendor({ session: DAY, clock: () => state.t });
  const fake = createFakeVendorSocket({ clock: () => state.t });
  const timers = createVirtualTimers(() => state.t);
  const open = [];
  const sent = [];
  const pushFetch = async (url, init) => {
    sent.push({ url, init, at: state.t });
    return new Response(null, { status: status(url, sent.length) });
  };
  const hub = H.createHub({
    env: { FLOWS_RT_MODE: "on", FLOWS_RT_AUDIENCE: "owner", FLOWS_RT_UPSTREAM: "socket", UW_API_KEY: SKEY, UW_BASE: "http://uw.test", FLOWS_FALL: "on", FLOWS_FALL_WATCH: "always", FLOWS_FALL_PUSH: "owner", ...env },
    now: () => state.t, fetchImpl: fetchFor(vendor), connect: fake.connect, timers, random: () => 0.5, log: () => {}, pushSend: pushFetch, ...(post ? { makePost: post.createPushPost } : {}),
    host: { sockets: () => open.filter((x) => x.readyState === 1), wake() {}, store },
    loadRoster: async () => ROSTER(), loadFallContext: async () => ctxOf(),
  });
  const join = (topics = ["wf"]) => {
    const ws = {
      readyState: 1, att: null, sent: [], exp: Date.now() + 3600e3,
      send(text) { ws.sent.push(JSON.parse(text)); },
      close() { ws.readyState = 3; },
      serializeAttachment(a) { ws.att = JSON.parse(JSON.stringify(a)); },
      deserializeAttachment() { return ws.att; },
    };
    open.push(ws);
    hub.admit(ws, { u: "anilkaya", exp: ws.exp, uep: null, topics, f: null });
    return ws;
  };
  const settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const drain = async () => {
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      await new Promise((res) => setImmediate(res));
      if (!hub.push.busy && !hub.push.loading) return;
      await new Promise((res) => setTimeout(res, 2));
    }
    throw new Error("the mailroom did not settle within 20 s: " + JSON.stringify({ busy: hub.push.busy, loading: !!hub.push.loading, queued: hub.push.queue.length, t: state.t, subs: hub.push.subs && hub.push.subs.length }));
  };
  const run = async (seconds, stepMs = 250) => {
    for (let i = 0; i < seconds * 1000 / stepMs; i++) {
      await hub.tick();
      await settle();
      state.t += stepMs;
      timers.fire(state.t);
      await settle();
      await drain();
    }
  };
  const route = (method, path, u, body) => hub.pushRoute(new Request("https://pulse.internal" + path, {
    method, headers: body === undefined ? {} : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  }), path, u, state.t);
  return { hub, state, fake, join, run, drain, sent, route, store };
}

const opens = (req, ua) => {
  try { return JSON.parse(td.decode(decrypt(req.init.body, ua.priv, ua.pub, ua.auth).plain)); } catch { return null; }
};

async function hubBattery(H, P = null) {
  const mk = (o = {}) => rig(H, { ...o, post: P });
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const store = memoryStore();
  let code = 201;
  const r = mk({ store, status: () => code });
  const ua = freshUa();
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/dev-1", keys: { p256dh: ua.pub, auth: ua.auth } };
  const gres = await r.route("GET", "/push", "anilkaya");
  const g = await gres.json();
  want(gres.status === 200 && typeof g.key === "string" && g.n === 0 && store.map.has(REAL.PUSH_STORE.key), "GET: the object makes its signing key once and keeps it in its own storage");
  want((await r.route("GET", "/push", "member1")).status === 404, "a member the switch does not admit is not told it exists");
  want((await r.route("POST", "/push", "anilkaya", { ...sub, endpoint: "https://example.com/push/1" })).status === 400 && (await r.route("POST", "/push", "anilkaya", { endpoint: sub.endpoint, keys: { p256dh: ua.pub } })).status === 400, "SUBSCRIBE: an endpoint off the allowlist or a subscription without its keys is refused");
  const pres = await r.route("POST", "/push", "anilkaya", sub);
  const p = await pres.json();
  want(pres.status === 200 && p.n === 1 && Array.isArray(store.map.get(REAL.PUSH_STORE.subs)) && store.map.get(REAL.PUSH_STORE.subs).length === 1, "and the owner's device is kept");
  want((await (await r.route("POST", "/push", "anilkaya", sub)).json()).n === 1, "a second subscribe of the same device keeps one");

  r.join(["wf"]);
  await r.run(3);
  const at = r.state.t - 200;
  r.fake.push("option_trades", ot({ executed_at: at, created_at: at + 40 }));
  await r.run(2);
  want(r.sent.length === 1 && r.sent[0].url === sub.endpoint, `STRONG: the cluster that turns strong reaches the device once (${r.sent.length})`);
  const m1 = r.sent[0] ? opens(r.sent[0], ua) : null;
  want(m1 && m1.title === NAME + " calls turned strong" && m1.url === "/flows/waterfall/#ck=" + encodeURIComponent(NAME + "|c|2026-10-09") && m1.ts === at, "encrypted for that device, naming the cluster and opening it (" + JSON.stringify(m1 && m1.title) + ")");
  const authz = r.sent[0] ? /^vapid t=([^,]+), k=(.+)$/.exec(r.sent[0].init.headers.Authorization) : null;
  want(authz && authz[2] === g.key && (await verifyToken(authz[1], g.key)).good && r.sent[0].init.headers.Urgency === "high", "signed with the key the page was given");

  r.fake.push("option_trades", ot({ id: "p-2", executed_at: r.state.t - 100, created_at: r.state.t - 60 }));
  await r.run(2);
  want(r.sent.length === 1, `ONCE: a later print of the same cluster sends nothing more (${r.sent.length})`);
  const savedSent = store.map.get(REAL.PUSH_STORE.sent + DAY);
  want(Array.isArray(savedSent) && savedSent.includes(NAME + "|c|2026-10-09"), "and the session's sent list is kept before the send");

  code = 410;
  r.fake.push("option_trades", ot({ id: "p-3", option_symbol: NAME + "261009P00040000", option_type: "put", strike: "40.0000000000", tags: ["ask_side", "bearish"], delta: "-0.20", executed_at: r.state.t - 100, created_at: r.state.t - 60 }));
  await r.run(2);
  want(r.sent.length === 2 && (store.map.get(REAL.PUSH_STORE.subs) || []).length === 0, `GONE: a device the push service says is gone is dropped (${r.sent.length}, ${(store.map.get(REAL.PUSH_STORE.subs) || []).length})`);
  const st = r.hub.status().fall.push;
  want(st && st.messages === 2 && st.sent === 1 && st.gone === 1 && st.subs === 0, "the rail's status counts the messages and the verdicts (" + JSON.stringify(st && { m: st.messages, s: st.sent, g: st.gone, n: st.subs }) + ")");
  want(st && st.last && JSON.stringify(st.last.codes) === JSON.stringify({ 410: 1 }) && JSON.stringify(st.last.tally) === JSON.stringify({ gone: 1 }) && !JSON.stringify(st).includes(sub.endpoint), "and the last delivery's status codes, never a device's address (" + JSON.stringify(st && st.last) + ")");
  await r.run(65, 1000);

  code = 201;
  await r.route("POST", "/push", "anilkaya", sub);
  const r2 = mk({ store, start: r.state.t + 60000, status: () => 201 });
  const g2 = await (await r2.route("GET", "/push", "anilkaya")).json();
  want(g2.key === g.key && g2.n === 1, "RESTART: the signing key and the device are the ones kept (" + g2.n + ")");
  r2.join(["wf"]);
  await r2.run(5);
  want(r2.sent.length === 0, `and a restored cluster is never sent again (${r2.sent.length})`);
  r2.fake.push("option_trades", ot({ id: "p-5", executed_at: r2.state.t - 100, created_at: r2.state.t - 60 }));
  await r2.run(2);
  want(r2.sent.length === 0, `nor when a later print of it arrives after the restart (${r2.sent.length})`);
  r2.fake.push("option_trades", ot({ id: "p-4", option_symbol: NAME + "261002C00060000", expiry: "2026-10-02", executed_at: r2.state.t - 100, created_at: r2.state.t - 60 }));
  await r2.run(2);
  want(r2.sent.length === 1 && (opens(r2.sent[0], ua) || {}).title === NAME + " calls turned strong", `while a new one after the restart is (${r2.sent.length})`);

  const t1 = await r2.route("POST", "/push/test", "anilkaya");
  const tj = await t1.json();
  const t2 = await r2.route("POST", "/push/test", "anilkaya");
  want(t1.status === 200 && tj.tally && tj.tally.sent === 1 && (opens(r2.sent.at(-1), ua) || {}).tag === "fall:test", "TEST: the owner's test reaches their device");
  want(t2.status === 429 && Number(t2.headers.get("Retry-After")) > 0, "and a second within a minute is refused with its wait");

  const offStore = memoryStore();
  offStore.map.set(REAL.PUSH_STORE.subs, [{ u: "anilkaya", ...REAL.subscriptionOf(sub), at: 0 }]);
  const off = mk({ store: offStore, env: { FLOWS_FALL_PUSH: "off" } });
  want((await off.route("GET", "/push", "anilkaya")).status === 404, "OFF: with the switch off the routes say not found");
  off.join(["wf"]);
  await off.run(3);
  off.fake.push("option_trades", ot({ executed_at: off.state.t - 200, created_at: off.state.t - 160 }));
  await off.run(2);
  want(off.sent.length === 0 && off.hub.status().fall.push.messages === 0 && ![...off.store.map.keys()].some((k) => k.startsWith(REAL.PUSH_STORE.sent) || k === REAL.PUSH_STORE.key), "and nothing is sent, composed or kept, nor a signing key made, though a device from an earlier switch is stored");

  const bare = mk();
  bare.join(["wf"]);
  await bare.run(3);
  bare.fake.push("option_trades", ot({ executed_at: bare.state.t - 200, created_at: bare.state.t - 160 }));
  await bare.run(2);
  want(bare.sent.length === 0 && bare.hub.status().fall.push.messages === 0 && ![...bare.store.map.keys()].some((k) => k.startsWith(REAL.PUSH_STORE.sent)), "NO DEVICE: with no device turned on a strong cluster composes nothing and writes nothing");

  const lateStore = memoryStore();
  const before = mk({ store: lateStore, env: { FLOWS_FALL_PUSH: "off" } });
  before.join(["wf"]);
  await before.run(3);
  before.fake.push("option_trades", ot({ executed_at: before.state.t - 200, created_at: before.state.t - 160 }));
  await before.run(65, 1000);
  const after = mk({ store: lateStore, start: before.state.t + 30000 });
  await after.route("POST", "/push", "anilkaya", sub);
  after.join(["wf"]);
  await after.run(5);
  want(after.sent.length === 0, `TURNED ON LATER: a cluster that turned strong while notifications were off is not sent when a restart restores it (${after.sent.length})`);

  const mixed = memoryStore();
  const mua = freshUa();
  const memberSub = { u: "member1", endpoint: "https://fcm.googleapis.com/fcm/send/dev-2", p256dh: mua.pub, auth: mua.auth, at: 0 };
  const rm = mk({ store: mixed });
  await rm.route("POST", "/push", "anilkaya", sub);
  mixed.map.set(REAL.PUSH_STORE.subs, [...mixed.map.get(REAL.PUSH_STORE.subs), memberSub]);
  rm.hub.push.subs = null;
  rm.hub.push.vapid = null;
  rm.join(["wf"]);
  await rm.run(3);
  rm.fake.push("option_trades", ot({ executed_at: rm.state.t - 200, created_at: rm.state.t - 160 }));
  await rm.run(2);
  want(rm.sent.length === 1 && rm.sent[0].url === sub.endpoint, `OWNER ONLY: a member's device kept from an earlier switch receives nothing while the switch says owner (${rm.sent.map((x) => x.url.slice(-5)).join(",")})`);

  const refused = memoryStore({ failPut: (k) => k.startsWith(REAL.PUSH_STORE.sent) });
  const nr = mk({ store: refused });
  await nr.route("POST", "/push", "anilkaya", sub);
  nr.join(["wf"]);
  await nr.run(3);
  nr.fake.push("option_trades", ot({ executed_at: nr.state.t - 200, created_at: nr.state.t - 160 }));
  await nr.run(2);
  want(nr.sent.length === 0 && nr.hub.status().fall.push.lost === 1, "LOST: when the sent list cannot be kept nothing is sent, so a restart can never send it twice");

  const nstore = memoryStore();
  const nh = mk({ store: nstore });
  await nh.route("POST", "/push", "anilkaya", sub);
  nh.join(["wf"]);
  await nh.run(3);
  const sAt = nh.state.t - 200;
  nh.fake.push("option_trades", ot({ executed_at: sAt, created_at: sAt + 40 }));
  await nh.run(2);
  const isoOf = (ms) => new Date(ms).toISOString().slice(0, 19) + "Z";
  const hAt = Math.ceil((nh.state.t + 1000) / 1000) * 1000;
  nh.state.t = hAt;
  nh.fake.push("news", socketNews("Acme wins a supply contract", isoOf(hAt), [NAME]));
  await nh.run(8);
  const nmsg = nh.sent[1] ? opens(nh.sent[1], ua) : null;
  want(nh.sent.length === 2 && nmsg && nmsg.title === NAME + " calls: a headline after the cluster" && nmsg.body.startsWith("Acme wins a supply contract · ") && nmsg.tag === "fall:news:" + NAME + "|c|2026-10-09" && nmsg.url === "/flows/waterfall/#ck=" + encodeURIComponent(NAME + "|c|2026-10-09"), `NEWS: a headline on the name after its cluster turned strong reaches the device once more, within the Waterfall's five-second refresh (${nh.sent.length} ${JSON.stringify(nmsg && nmsg.body)})`);
  nh.fake.push("news", socketNews("A second headline", isoOf(nh.state.t), [NAME]));
  await nh.run(8);
  want(nh.sent.length === 2, `and a later headline sends nothing more (${nh.sent.length})`);
  const nsent = nstore.map.get(REAL.PUSH_STORE.sent + DAY);
  want(Array.isArray(nsent) && nsent.includes(NAME + "|c|2026-10-09") && nsent.includes(NAME + "|c|2026-10-09|news"), "and the session's sent list keeps it under its own key");
  return bad;
}

async function routeBattery(R) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  const asked = [];
  let reply = () => new Response(JSON.stringify({ v: 1, mode: "owner", key: "K", n: 0 }), { status: 200 });
  const ns = { idFromName: (n) => "id:" + n, get: (id, opts) => ({ fetch: async (req) => { asked.push({ id, hint: opts && opts.locationHint, url: req.url, method: req.method, user: req.headers.get("X-RT-User"), body: req.body ? await req.text() : null }); return reply(); } }) };
  const env = { FLOWS_RT_MODE: "on", FLOWS_RT_HINT: "enam", FLOWS_FALL: "owner", FLOWS_FALL_PUSH: "owner", PULSE: ns };
  const rows = R.flowsPushRows({ isOwner: (e, u) => u === "anilkaya" });
  const row = (id) => rows.find((x) => x.id === id);
  want(rows.map((x) => x.path).join() === "/api/flows/push,/api/flows/push/test,/flows/push-sw.js" && row("flows.push").auth === "flows" && row("flows.push-sw").auth === "none", "ROWS: the push routes behind the Flows session, the service worker open");
  const session = { username: "anilkaya" };
  const call = async (id, req, e = env, s = session) => {
    try { return await row(id).handler({ request: req, env: e, url: new URL(req.url), session: s }); } catch (error) { return error; }
  };
  const site = "https://anilkaya.org";
  const json = (method, body, headers = {}) => new Request(site + "/api/flows/push", { method, headers: { "Content-Type": "application/json", Origin: site, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const got = await call("flows.push", new Request(site + "/api/flows/push"));
  want(got instanceof Response && got.status === 200 && asked.at(-1).url === "https://pulse.internal/push" && asked.at(-1).method === "GET" && asked.at(-1).user === "anilkaya" && asked.at(-1).id === "id:pulse:1" && asked.at(-1).hint === "enam", "GET: forwarded to the one rail object as the signed-in member");
  const posted = await call("flows.push", json("POST", { endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "a", auth: "b" } }));
  want(posted instanceof Response && asked.at(-1).method === "POST" && JSON.parse(asked.at(-1).body).endpoint === "https://fcm.googleapis.com/fcm/send/x", "POST: the subscription is forwarded as sent");
  const cross = await call("flows.push", json("POST", {}, { Origin: "https://evil.example" }));
  want(cross && cross.code === "forbidden" && cross.status === 403, "a cross-origin write is refused");
  const plain = await call("flows.push", new Request(site + "/api/flows/push", { method: "POST", headers: { Origin: site, "Content-Type": "text/plain" }, body: "{}" }));
  want(plain && plain.status === 415, "a body that is not JSON is refused");
  const member = await call("flows.push", new Request(site + "/api/flows/push"), env, { username: "member1" });
  want(member && member.code === "push_off" && member.status === 404, "a member the switch does not admit gets not found");
  const before = asked.length;
  const offs = [{ ...env, FLOWS_FALL_PUSH: "off" }, { ...env, FLOWS_RT_MODE: "off" }, { ...env, PULSE: undefined }, { ...env, FLOWS_FALL: "off" }];
  const offed = [];
  for (const e of offs) offed.push(await call("flows.push", new Request(site + "/api/flows/push"), e));
  want(offed.every((x) => x && x.code === "push_off") && asked.length === before, "with the switch, the rail or the Waterfall off it is not found and nothing is asked");
  reply = () => new Response(JSON.stringify({ error: { code: "invalid_subscription", message: "x" } }), { status: 400 });
  const inv = await call("flows.push", json("POST", {}));
  want(inv && inv.code === "invalid_subscription" && inv.status === 400, "ERRORS: the object's refusal keeps its code");
  reply = () => new Response(JSON.stringify({ error: { code: "rate_limited", message: "x" } }), { status: 429, headers: { "Retry-After": "41" } });
  const lim = await call("flows.push-test", new Request(site + "/api/flows/push/test", { method: "POST", headers: { Origin: site } }));
  want(lim && lim.code === "rate_limited" && lim.status === 429 && lim.headers && new Headers(lim.headers).get("Retry-After") === "41", "and its wait");
  reply = () => new Response(JSON.stringify({ error: { code: "made_up", message: "x" } }), { status: 418 });
  const odd = await call("flows.push", new Request(site + "/api/flows/push"));
  reply = () => { throw new Error("down"); };
  const down = await call("flows.push", new Request(site + "/api/flows/push"));
  reply = () => new Response("not json", { status: 200 });
  const junk = await call("flows.push", new Request(site + "/api/flows/push"));
  want([odd, down, junk].every((x) => x && x.code === "push_unavailable" && x.status === 503), "an unknown code, an object that throws or a body that is not JSON is unavailable, never passed through");
  const assets = { fetch: async (req) => (new URL(req.url).pathname === "/assets/js/flows-push-sw.js" ? new Response("self.x=1;", { status: 200 }) : new Response("no", { status: 404 })) };
  const sw = await call("flows.push-sw", new Request(site + "/flows/push-sw.js"), { ...env, ASSETS: assets });
  want(sw instanceof Response && sw.status === 200 && sw.headers.get("Content-Type").startsWith("text/javascript") && sw.headers.get("Service-Worker-Allowed") === "/flows/" && (await sw.text()) === "self.x=1;", "WORKER: the service worker is served under /flows/ as JavaScript");
  const swOff = await call("flows.push-sw", new Request(site + "/flows/push-sw.js"), { ...env, FLOWS_FALL_PUSH: "off", ASSETS: assets });
  want(swOff && swOff.code === "not_found", "and not found with the switch off");
  return bad;
}

const SW_SOURCE = readFileSync(new URL("../assets/js/flows-push-sw.js", import.meta.url), "utf8");
const ORIGIN = "https://anilkaya.org";

async function swBattery(source) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  const world = (clients = []) => {
    const W = { on: {}, shown: [], skipped: 0, claimed: 0, focused: [], navigated: [], opened: [], waits: [] };
    const self = {
      location: { origin: ORIGIN },
      addEventListener: (type, fn) => { W.on[type] = fn; },
      skipWaiting: () => { W.skipped++; return Promise.resolve(); },
      registration: { showNotification: (title, options) => { W.shown.push({ title, options }); return Promise.resolve(); } },
      clients: {
        claim: () => { W.claimed++; return Promise.resolve(); },
        matchAll: async () => clients.map((url) => ({ url, focus: async () => { W.focused.push(url); }, navigate: async (to) => { W.navigated.push([url, to]); } })),
        openWindow: async (url) => { W.opened.push(url); },
      },
    };
    try {
      vm.runInNewContext(source, { self, URL, Date, Number, JSON, String, Object, Promise }, { timeout: 1000 });
    } catch (e) {
      bad.push("the service worker does not run: " + String(e && e.message));
    }
    W.fire = async (type, event) => {
      const fn = W.on[type];
      if (typeof fn !== "function") { bad.push("no " + type + " handler"); return; }
      const e = { waitUntil: (p) => { W.waits.push(p); }, ...event };
      fn(e);
      await Promise.all(W.waits.splice(0));
    };
    return W;
  };
  const pushOf = (value) => ({ data: value === undefined ? null : { json: () => (typeof value === "function" ? value() : value) } });
  {
    const W = world();
    await W.fire("install", {});
    await W.fire("activate", {});
    want(W.skipped === 1 && W.claimed === 1, "INSTALL: a new worker takes over at once and claims the open pages");
  }
  {
    const W = world();
    const m = { v: 1, title: "SYX101 calls turned strong", body: "Score 82 · $1.2M in 6 prints · 18 Dec expiry · 18:04 TRT", tag: "fall:SYX101|c|2026-12-18", ts: T0, url: "/flows/waterfall/#ck=SYX101%7Cc%7C2026-12-18" };
    await W.fire("push", pushOf(m));
    const n = W.shown[0];
    want(W.shown.length === 1 && n.title === m.title && n.options.body === m.body && n.options.tag === m.tag && n.options.renotify === true && n.options.timestamp === T0 && n.options.data.url === m.url, "PUSH: the message is shown as sent, tagged by its cluster, timed by the cluster and linked to it (" + JSON.stringify(n) + ")");
  }
  {
    const W = world();
    let waited = false;
    const fn = W.on.push;
    if (typeof fn === "function") {
      fn({ data: { json: () => ({ v: 1, title: "x", body: "y", tag: "t", ts: T0, url: "/flows/waterfall/" }) }, waitUntil: () => { waited = true; } });
    }
    want(waited, "WAIT: the push event is kept alive until the notification is shown");
  }
  {
    const W = world();
    await W.fire("push", pushOf(undefined));
    await W.fire("push", pushOf(() => { throw new SyntaxError("x"); }));
    await W.fire("push", pushOf({ v: 2, title: "Other", body: "b", url: "/flows/x/" }));
    const ok3 = W.shown.length === 3 && W.shown.every((n) => n.title === "Waterfall" && n.options.body === "A cluster turned strong." && n.options.data.url === "/flows/waterfall/" && n.options.tag === "fall");
    want(ok3, "UNREADABLE: an empty, malformed or other-version message is still shown, with the plain words and the Waterfall's address (" + JSON.stringify(W.shown.map((n) => [n.title, n.options.data.url])) + ")");
  }
  {
    const W = world();
    const long = "A".repeat(400);
    await W.fire("push", pushOf({ v: 1, title: long, body: long, tag: long, ts: T0, url: "https://evil.example/flows/waterfall/" }));
    await W.fire("push", pushOf({ v: 1, title: "t", body: "b", tag: "g", ts: T0, url: "//evil.example/flows/" }));
    await W.fire("push", pushOf({ v: 1, title: "t", body: "b", tag: "g", ts: T0, url: "/elsewhere/" }));
    const n = W.shown[0];
    want(n && n.title.length === 120 && n.options.body.length === 300 && n.options.tag.length === 120, "CLIPPED: a long title, body and tag are cut to their limits");
    want(W.shown.length === 3 && W.shown.every((x) => x.options.data.url === "/flows/waterfall/"), "CONFINED: a link off the site, protocol-relative, or outside /flows/ becomes the Waterfall's address (" + JSON.stringify(W.shown.map((x) => x.options.data.url)) + ")");
  }
  {
    const W = world([ORIGIN + "/flows/long/", ORIGIN + "/flows/waterfall/"]);
    let closed = 0;
    await W.fire("notificationclick", { notification: { close: () => { closed++; }, data: { url: "/flows/waterfall/#ck=SYX101%7Cc%7C2026-12-18" } } });
    want(closed === 1 && JSON.stringify(W.focused) === JSON.stringify([ORIGIN + "/flows/waterfall/"]) && JSON.stringify(W.navigated) === JSON.stringify([[ORIGIN + "/flows/waterfall/", ORIGIN + "/flows/waterfall/#ck=SYX101%7Cc%7C2026-12-18"]]) && W.opened.length === 0, "TAP: an open Waterfall is brought forward and moved to the cluster, and no second window opens (" + JSON.stringify(W) + ")");
  }
  {
    const W = world([ORIGIN + "/flows/long/"]);
    await W.fire("notificationclick", { notification: { close: () => {}, data: { url: "https://evil.example/" } } });
    want(JSON.stringify(W.opened) === JSON.stringify([ORIGIN + "/flows/waterfall/"]) && W.focused.length === 0, "TAP WITH NONE OPEN: the Waterfall opens in a new window, never an address off the site (" + JSON.stringify(W.opened) + ")");
  }
  return bad;
}

const MANIFEST_PATH = "assets/data/flows-app.webmanifest";
const MANIFEST_TEXT = readFileSync(new URL("../" + MANIFEST_PATH, import.meta.url), "utf8");
const LUX_CSS = readFileSync(new URL("../assets/css/flows-lux.css", import.meta.url), "utf8");
const CONTROL_SOURCE = readFileSync(new URL("../assets/js/flows-waterfall-push.js", import.meta.url), "utf8");
const fileAt = (p) => { try { return readFileSync(new URL(".." + p, import.meta.url)); } catch { return null; } };
const pngSize = (buf) => (buf && buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47 && buf.toString("ascii", 12, 16) === "IHDR" ? buf.readUInt32BE(16) + "x" + buf.readUInt32BE(20) : null);

const PAGE_PATHS = new Set(flowsPageRows({}).filter((r) => r.path.endsWith("/")).map((r) => r.path));
const APP_PAGES = [
  ["Home", (P) => P.overviewPage({ username: "u" })],
  ["the Waterfall", (P) => P.waterfallPage({ username: "u" })],
  ["the Waterfall with notifications", (P) => P.waterfallPage({ username: "u", push: true })],
  ["Market", (P) => P.marketPage({ username: "u" })],
  ["a name", (P) => P.tickerPage({ username: "u" })],
  ["the sign-in page", (P) => P.loginPage({})],
  ["About", (P) => P.aboutPage()],
];

function appBattery(P, text) {
  const bad = [];
  const want = (c, m) => { if (!c) bad.push(m); };
  let m = null;
  try { m = JSON.parse(text); } catch { return ["the app manifest is not JSON"]; }
  const inScope = (u) => typeof u === "string" && typeof m.scope === "string" && u.startsWith(m.scope);
  want(m.display === "standalone", "APP: the manifest opens standalone, which an iPhone needs before a page may receive a push");
  want(m.scope === "/flows/" && CONTROL_SOURCE.includes('const SCOPE = "' + m.scope + '";') && ROUTES.PUSH_SW_PATH.startsWith(m.scope), "its scope is the service worker's, /flows/, so the app and its worker cover the same pages");
  want(m.start_url === "/flows/" && m.id === "/flows/" && inScope(m.start_url), "it starts at Home and is one app for all of Flows");
  want(typeof m.short_name === "string" && m.short_name.length > 0 && m.short_name.length <= 12, "its short name fits under an iPhone icon whole");
  const icons = Array.isArray(m.icons) ? m.icons : [];
  const sizes = icons.map((ic) => ic && ic.sizes);
  want(sizes.includes("192x192") && sizes.includes("512x512"), "it lists the 192 and 512 px icons a browser asks for");
  want(icons.some((ic) => ic && ic.purpose === "maskable" && ic.sizes === "512x512"), "and a 512 px one a launcher may cut to its own shape");
  const cuts = Array.isArray(m.shortcuts) ? m.shortcuts : [];
  want(cuts.length >= 2 && cuts.length <= 4 && new Set(cuts.map((c) => c.url)).size === cuts.length, "it offers two to four shortcuts, each to its own page");
  for (const c of cuts) want(inScope(c.url) && c.url !== m.start_url && PAGE_PATHS.has(c.url) && typeof c.name === "string" && c.name.length <= 12, `shortcut ${c.name} opens a page of Flows (${c.url})`);
  for (const ic of [...icons, ...cuts.flatMap((c) => c.icons || [])]) want(ic && ic.type === "image/png" && pngSize(fileAt(ic.src)) === ic.sizes, `icon ${ic && ic.src} is a PNG of the size it states (${pngSize(fileAt(ic && ic.src))})`);
  for (const [name, of] of APP_PAGES) {
    const html = of(P);
    const man = [...html.matchAll(/<link rel="manifest" href="([^"?]+)\?v=\d+">/g)];
    const ico = [...html.matchAll(/<link rel="apple-touch-icon" href="([^"?]+)\?v=\d+">/g)];
    want(man.length === 1 && man[0][1] === "/" + MANIFEST_PATH, `HEAD: ${name} links this manifest once`);
    want(ico.length === 1 && pngSize(fileAt(ico[0][1])) === "180x180", `and ${name} a 180 px touch icon`);
    want(html.includes('<meta name="theme-color" content="' + m.theme_color + '">') && html.includes('<meta name="apple-mobile-web-app-title" content="' + m.short_name + '">'), `${name} states the manifest's colour and short name`);
    want(html.includes('<meta name="apple-mobile-web-app-capable" content="yes">') && html.includes('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">') && /name="viewport" content="[^"]*viewport-fit=cover/.test(html), `${name} draws under the phone's status bar, inside the safe areas`);
  }
  want(m.background_color === m.theme_color && LUX_CSS.includes("--ground-base: " + m.theme_color + ";"), "the app opens on the design's own ground colour");
  return bad;
}

deep(appBattery(PAGES, MANIFEST_TEXT), [], "Flows installs as one Home Screen app from any of its pages, with its own manifest, icons and shortcuts, the only way an iPhone receives its notifications");

{
  const MANIFEST_PLANTS = [
    { id: "app-in-a-browser-tab", from: '"display": "standalone"', to: '"display": "browser"' },
    { id: "app-over-the-whole-site", from: '"scope": "/flows/"', to: '"scope": "/"' },
    { id: "app-starting-outside-flows", from: '"start_url": "/flows/"', to: '"start_url": "/lab/"' },
    { id: "app-of-one-page", from: '"id": "/flows/"', to: '"id": "/flows/waterfall/"' },
    { id: "small-icon-pointing-at-the-large", from: '{ "src": "/assets/img/flows-icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" }', to: '{ "src": "/assets/img/flows-icon-512.png", "sizes": "192x192", "type": "image/png", "purpose": "any" }' },
    { id: "no-maskable-icon", from: '"purpose": "maskable"', to: '"purpose": "any"' },
    { id: "short-name-cut-under-the-icon", from: '"short_name": "Flows"', to: '"short_name": "Flows by the site"' },
    { id: "shortcut-to-no-page", from: '"url": "/flows/watch/"', to: '"url": "/flows/list/"' },
    { id: "another-ground", from: '"theme_color": "#07080b"', to: '"theme_color": "#07090e"' },
  ];
  const PAGE_PLANTS = [
    { id: "app-links-never", transforms: [['${APP_HEAD()}', ""]] },
    { id: "touch-icon-at-the-large-size", transforms: [['<link rel="apple-touch-icon" href="${v("/assets/img/flows-icon-180.png")}">', '<link rel="apple-touch-icon" href="${v("/assets/img/flows-icon-512.png")}">']] },
    { id: "status-bar-over-its-own-strip", transforms: [['content="black-translucent"', 'content="default"']] },
  ];
  let killed = 0;
  for (const p of MANIFEST_PLANTS) {
    eq(MANIFEST_TEXT.split(p.from).length, 2, `planted ${p.id}: its target is in the manifest once`);
    const caught = appBattery(PAGES, MANIFEST_TEXT.replace(p.from, p.to)).length > 0;
    ok(caught, `planted: ${p.id} is caught by the app battery`);
    if (caught) killed++;
  }
  for (const p of PAGE_PLANTS) {
    const mod = await loadMutated("shared/flows-pages.js", p.transforms);
    const caught = appBattery(mod, MANIFEST_TEXT).length > 0;
    ok(caught, `planted: ${p.id} is caught by the app battery`);
    if (caught) killed++;
  }
  eq(killed, MANIFEST_PLANTS.length + PAGE_PLANTS.length, "every planted wrong build of the app manifest and its links fails");
}

deep(await swBattery(SW_SOURCE), [], "the service worker shows each message as sent, kept to the site's own pages, and a tap brings the Waterfall forward on the cluster");

{
  const SW_PLANTS = [
    { id: "any-address-opened", from: "const target = (v) => (typeof v === \"string\" && v.startsWith(\"/flows/\") && !v.startsWith(\"//\") ? v : home);", to: "const target = (v) => (typeof v === \"string\" ? v : home);" },
    { id: "shown-without-waiting", from: "event.waitUntil(self.registration.showNotification(title, options));", to: "self.registration.showNotification(title, options);" },
    { id: "new-window-every-tap", from: "      for (const c of open) {", to: "      for (const c of []) {" },
    { id: "silent-replacement", from: "renotify: true,", to: "renotify: false," },
    { id: "unreadable-dropped", from: "    const title = (ok && text(d.title, 120)) || \"Waterfall\";", to: "    if (!ok) return;\n    const title = text(d.title, 120);" },
    { id: "no-takeover", from: "self.addEventListener(\"install\", () => { self.skipWaiting(); });", to: "self.addEventListener(\"install\", () => {});" },
  ];
  let killed = 0;
  for (const p of SW_PLANTS) {
    eq(SW_SOURCE.split(p.from).length, 2, `planted ${p.id}: its target is in the service worker once`);
    const caught = (await swBattery(SW_SOURCE.replace(p.from, p.to))).length > 0;
    ok(caught, `planted: ${p.id} is caught by the service worker battery`);
    if (caught) killed++;
  }
  eq(killed, SW_PLANTS.length, "every planted wrong build of the service worker fails");
}

deep(await hubBattery(HUB), [], "the rail object sends one encrypted, signed notification when a cluster turns strong, to the devices the switch admits, never twice across a restart, and drops a device that is gone");
deep(await routeBattery(ROUTES), [], "the Worker's push routes forward the signed-in member to the rail object and keep its refusals' codes");

const LEAF_PLANTS = [
  { id: "key-info-without-its-zero", transforms: [["te.encode(\"WebPush: info\\u0000\")", "te.encode(\"WebPush: info\")"]] },
  { id: "nonce-from-the-key-info", transforms: [["te.encode(\"Content-Encoding: nonce\\u0000\")", "te.encode(\"Content-Encoding: aes128gcm\\u0000\")"]] },
  { id: "no-record-delimiter", transforms: [["concat(plain, [2])", "concat(plain, [])"]] },
  { id: "record-size-little-endian", transforms: [["setUint32(rsAt, PUSH.rs)", "setUint32(rsAt, PUSH.rs, true)"]] },
  { id: "one-salt-for-every-message", transforms: [["const s = salt || crypto.getRandomValues(new Uint8Array(PUSH.saltBytes));", "const s = salt || new Uint8Array(PUSH.saltBytes);"]] },
  { id: "token-for-two-days", transforms: [["  jwtS: 12 * 60 * 60,", "  jwtS: 48 * 60 * 60,"]] },
  { id: "token-shared-across-keys", transforms: [["if (held && held.pub === vapid.pub && now - held.at", "if (held && now - held.at"]] },
  { id: "any-https-host", transforms: [["  return PUSH_HOSTS.exact.includes(h) || PUSH_HOSTS.suffix.some((s) => h.length > s.length && h.endsWith(s));", "  return true;"]] },
  { id: "suffix-without-its-dot", transforms: [["suffix: Object.freeze([\".notify.windows.com\", \".push.apple.com\"]),", "suffix: Object.freeze([\"notify.windows.com\", \"push.apple.com\"]),"]] },
  { id: "credentials-in-the-endpoint", transforms: [["if (u.protocol !== \"https:\" || u.username || u.password || u.port || u.hash) return null;", "if (u.protocol !== \"https:\" || u.port || u.hash) return null;"]] },
  { id: "gone-read-as-refused", transforms: [["  if (status === 404 || status === 410) return \"gone\";", ""]] },
  { id: "fda-pushed-for-a-cleared-cluster", transforms: [["const fdaOf = (a) => (a.fd === 1 || a.fd === 2 ? FDA_PUSH[a.fd] : null);", "const fdaOf = (a) => (a.fd === 1 || a.fd === 2 ? FDA_PUSH[a.fd] : a.fd === 0 ? \"FDA clear\" : null);"]] },
  { id: "fda-overlap-pushed-as-a-date", transforms: [["Object.freeze({ 1: \"FDA date before expiry\", 2: \"FDA window overlaps expiry\" });", "Object.freeze({ 1: \"FDA date before expiry\", 2: \"FDA date before expiry\" });"]] },
  { id: "fda-left-out-of-the-push", transforms: [["(fdaOf(a) ? fdaOf(a) + \" · \" : \"\") + (heardBefore", "(heardBefore"]] },
  { id: "peers-left-out-of-the-push", transforms: [["(peersOf(a) ? peersOf(a) + \" · \" : \"\") + ", ""]] },
  { id: "none-said-when-the-book-was-full", transforms: [["  return a.oxf === 1 ? null : \"no peer of \" + a.pk + \" flagged\";", "  return \"no peer of \" + a.pk + \" flagged\";"]] },
  { id: "peers-floor-unsaid", transforms: [["if (a.pf > 0) return (a.oxf === 1 ? \"at least \" : \"\") + a.pf", "if (a.pf > 0) return a.pf"]] },
  { id: "more-peers-flagged-than-known-pushed", transforms: [["|| a.pf < 0 || a.pf > a.pk) return null;", "|| a.pf < 0) return null;"]] },
  { id: "other-expiries-left-out-of-the-push", transforms: [["\" expiry · \" + (othersOf(a) ? othersOf(a) + \" · \" : \"\") + (peersOf(a)", "\" expiry · \" + (peersOf(a)"]] },
  { id: "other-expiries-floor-unsaid", transforms: [["(a.oxf === 1 ? \"at least \" : \"\") + a.ox", "a.ox"]] },
  { id: "headline-before-strong-pushed-as-after", transforms: [["Number.isSafeInteger(row.na.min) && row.na.min >= 0 && row.na.ts > row.ts;", "Number.isSafeInteger(row.na.min) && row.na.min >= 0;"]] },
  { id: "headline-pushed-twice", transforms: [["(sent instanceof Set && sent.has(r.id + PUSH.newsKey))", "(sent instanceof Set && sent.has(r.id + \"|elsewhere\"))"]] },
  { id: "headline-cap-counts-strong-messages", transforms: [["  const room = Math.max(0, cap - usedOf(sent, true));", "  const room = Math.max(0, cap - (sent instanceof Set ? sent.size : 0));"]] },
  { id: "stale-headline-pushed", transforms: [["    if (r.na.ts < now - PUSH.freshMs || r.na.ts > now + PUSH.aheadMs) continue;", "    if (r.na.ts > now + PUSH.aheadMs) continue;"]] },
  { id: "headline-shown-uncut", transforms: [["  if (h.length <= PUSH.headlineShown) return h;", "  return h;"]] },
  { id: "earlier-headline-left-unsaid", transforms: [["(heardBefore(a) ? \"after a headline · \" : \"\")", "\"\""]] },
  { id: "headline-minutes-from-the-first-print", transforms: [["minutesOf(a.na.ts - a.ts) + \" min after it turned strong", "a.na.min + \" min after it turned strong"]] },
  { id: "stale-cluster-pushed", transforms: [["    if (r.ts < now - PUSH.freshMs || r.ts > now + PUSH.aheadMs) continue;", "    if (r.ts > now + PUSH.aheadMs) continue;"]] },
  { id: "sent-cluster-pushed-again", transforms: [["if (!pushable(r) || (sent instanceof Set && sent.has(r.id))) continue;", "if (!pushable(r)) continue;"]] },
  { id: "no-session-cap", transforms: [["  out.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));\n  return { pick: out.slice(0, room), capped: Math.max(0, out.length - room) };", "  out.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));\n  return { pick: out, capped: 0 };"]] },
  { id: "time-in-utc", transforms: [["\"after a headline · \" : \"\") + clock(a.ts),", "\"after a headline · \" : \"\") + new Date(a.ts).toISOString().slice(11, 16) + \" UTC\","]] },
  { id: "owner-switch-open-to-members", transforms: [["  if (m === \"owner\" && owner !== true) return false;\n", ""]] },
];

const HUB_PLANTS = [
  { id: "restored-clusters-sent", target: "shared/flows-rt-hub.js", transforms: [["    if (out.rows.length > 0 && !meta.restored) this.post.queue(out.rows, session);", "    if (out.rows.length > 0) this.post.queue(out.rows, session);"]] },
  { id: "sent-list-not-kept", target: "shared/flows-push-post.js", transforms: [["      await store().put(PUSH_STORE.sent + session, [...kept].slice(-PUSH.sentMax));", "      void PUSH.sentMax;"]] },
  { id: "gone-device-kept", target: "shared/flows-push-post.js", transforms: [["      state.subs = state.subs.filter((x) => !gone.has(x.endpoint));\n", ""]] },
  { id: "every-device-sent", target: "shared/flows-push-post.js", transforms: [["    await deliverAll(message, admitted, now, PUSH_TOPICS.fall);", "    await deliverAll(message, () => true, now, PUSH_TOPICS.fall);"]] },
  { id: "signing-key-not-kept", target: "shared/flows-push-post.js", transforms: [["          await db.put(PUSH_STORE.key, made);\n", ""]] },
  { id: "kept-devices-dropped-on-reload", target: "shared/flows-push-post.js", transforms: [["        state.subs = (Array.isArray(subs) ? subs : []).map(storedSub).filter(Boolean);", "        state.subs = (Array.isArray(subs) ? subs : []).filter((x) => x && typeof x.u === \"string\" && !subscriptionOf(x).error);"]] },
  { id: "test-without-a-wait", target: "shared/flows-push-post.js", transforms: [["      if (Number.isFinite(last) && now - last < PUSH.testEveryMs) {", "      if (false) {"]] },
  { id: "route-open-to-members", target: "shared/flows-push-post.js", transforms: [["    if (!u || !admitted(u) || !db) return fail(404, \"push_off\", \"Not found\");", "    if (!u || !db) return fail(404, \"push_off\", \"Not found\");"]] },
  { id: "switch-off-still-sends", target: "shared/flows-push-post.js", transforms: [["  const on = () => pushMode(env) !== \"off\" && fallMode(env) !== \"off\" && !!store();", "  const on = () => fallMode(env) !== \"off\" && !!store();"]] },
  { id: "status-without-codes", target: "shared/flows-push-post.js", transforms: [["    state.last = { at: now, n: verdicts.length, tally, codes };", "    state.last = { at: now, n: verdicts.length, tally };"]] },
  { id: "written-for-no-device", target: "shared/flows-push-post.js", transforms: [["    if (!state.subs.some((x) => admitted(x.u) && (x.k & PUSH_TOPICS.fall) !== 0)) return;\n", ""]] },
  { id: "owner-read-from-another-list", target: "shared/flows-push-post.js", transforms: [["  const isOwner = (u) => typeof u === \"string\" && u.length > 0 && rtIsOwner(rtSwitches(env), u);", "  const isOwner = (u) => typeof u === \"string\" && u.length > 0;"]] },
];

const ROUTE_PLANTS = [
  { id: "rail-off-still-asked", transforms: [["  if (sw.mode !== \"on\" || !ns || typeof ns.idFromName !== \"function\"", "  if (!ns || typeof ns.idFromName !== \"function\""]] },
  { id: "cross-origin-write", transforms: [["    if (request.method === \"GET\") return forward(stub, u, \"GET\", \"/push\");\n    requireSameOrigin(request);\n", "    if (request.method === \"GET\") return forward(stub, u, \"GET\", \"/push\");\n"]] },
  { id: "member-taken-for-owner", transforms: [["    if (!u || !pushOpen(env, isOwner(env, u) === true)) throw HttpError.of(\"push_off\");", "    if (!u || !pushOpen(env, true)) throw HttpError.of(\"push_off\");"]] },
  { id: "unknown-code-passed", transforms: [["    if (Object.hasOwn(ERRORS, code)) throw", "    if (code) throw"]] },
  { id: "worker-without-its-scope", transforms: [[", \"Service-Worker-Allowed\": \"/flows/\"", ""]] },
  { id: "member-not-forwarded", transforms: [["    const headers = { \"X-RT-User\": u };", "    const headers = {};"]] },
];

{
  let killed = 0;
  for (const m of HUB_PLANTS) {
    const mod = await loadMutated(m.target, m.transforms);
    const caught = (await (m.target === "shared/flows-rt-hub.js" ? hubBattery(mod) : hubBattery(HUB, mod))).length > 0;
    ok(caught, `planted: ${m.id} is caught by the hub battery`);
    if (caught) killed++;
  }
  for (const m of ROUTE_PLANTS) {
    const mod = await loadMutated("server/routes/flows-push.js", m.transforms);
    const caught = (await routeBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the route battery`);
    if (caught) killed++;
  }
  eq(killed, HUB_PLANTS.length + ROUTE_PLANTS.length, "every planted wrong build of the hub and the routes fails");
}

{
  let killed = 0;
  for (const m of LEAF_PLANTS) {
    const mod = await loadMutated("shared/flows-push.js", m.transforms);
    const caught = (await leafBattery(mod)).length > 0;
    ok(caught, `planted: ${m.id} is caught by the leaf battery`);
    if (caught) killed++;
  }
  eq(killed, LEAF_PLANTS.length, "every planted wrong build of the leaf fails");
}

console.log(`flows-push: ${checks} checks passed`);
