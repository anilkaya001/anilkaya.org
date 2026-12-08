import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createDecipheriv, createECDH, createHmac } from "node:crypto";
import * as REAL from "../shared/flows-push.js";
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
  want(P.pushMessage([]) === null && P.pushMessage([row({ t: "" })]) === null, "nothing readable is no message");
  const texts = [one, batch, P.pushTestMessage(T0)].map((m) => m.title + " " + m.body).join(" ");
  want(!/whale|tape|unusual|insider|ET\b|EST|EDT|UTC/i.test(texts), "the words say the house's: no provider's name, no tape, no insider claim, only TRT");

  want(P.pushMode({}) === "off" && P.pushMode({ FLOWS_FALL_PUSH: " Owner " }) === "owner" && P.pushMode({ FLOWS_FALL_PUSH: "on" }) === "on" && P.pushMode({ FLOWS_FALL_PUSH: "yes" }) === "off", "SWITCH: on, owner, and anything else is off");
  const env = (push, fall) => ({ FLOWS_FALL_PUSH: push, FLOWS_FALL: fall });
  want(P.pushOpen(env("owner", "owner"), true) && !P.pushOpen(env("owner", "owner"), false) && !P.pushOpen(env("owner", "on"), false) && P.pushOpen(env("owner", "on"), true) && !P.pushOpen(env("owner", "off"), true) && !P.pushOpen(env("on", "owner"), false) && P.pushOpen(env("on", "on"), false) && !P.pushOpen(env("off", "on"), true), "a member may subscribe only where the switch and the Waterfall itself admit them");
  return bad;
}

deep(await leafBattery(REAL), [], "the push leaf encrypts to RFC 8291's worked example, signs RFC 8292 tokens, admits only the browsers' push services and picks and words each notification by its rules");

const LEAF_PLANTS = [
  { id: "key-info-without-its-zero", transforms: [["te.encode(\"WebPush: info\\u0000\")", "te.encode(\"WebPush: info\")"]] },
  { id: "nonce-from-the-key-info", transforms: [["te.encode(\"Content-Encoding: nonce\\u0000\")", "te.encode(\"Content-Encoding: aes128gcm\\u0000\")"]] },
  { id: "no-record-delimiter", transforms: [["concat(plain, [2])", "concat(plain, [])"]] },
  { id: "record-size-little-endian", transforms: [["setUint32(16, PUSH.rs)", "setUint32(16, PUSH.rs, true)"]] },
  { id: "one-salt-for-every-message", transforms: [["const s = salt || crypto.getRandomValues(new Uint8Array(16));", "const s = salt || new Uint8Array(16);"]] },
  { id: "token-for-two-days", transforms: [["  jwtS: 12 * 60 * 60,", "  jwtS: 48 * 60 * 60,"]] },
  { id: "token-shared-across-keys", transforms: [["if (held && held.pub === vapid.pub && now - held.at", "if (held && now - held.at"]] },
  { id: "any-https-host", transforms: [["  return PUSH_HOSTS.exact.includes(h) || PUSH_HOSTS.suffix.some((s) => h.length > s.length && h.endsWith(s));", "  return true;"]] },
  { id: "suffix-without-its-dot", transforms: [["suffix: Object.freeze([\".notify.windows.com\", \".push.apple.com\"]),", "suffix: Object.freeze([\"notify.windows.com\", \"push.apple.com\"]),"]] },
  { id: "credentials-in-the-endpoint", transforms: [["if (u.protocol !== \"https:\" || u.username || u.password || u.port || u.hash) return null;", "if (u.protocol !== \"https:\" || u.port || u.hash) return null;"]] },
  { id: "gone-read-as-refused", transforms: [["  if (status === 404 || status === 410) return \"gone\";", ""]] },
  { id: "stale-cluster-pushed", transforms: [["    if (r.ts < now - PUSH.freshMs || r.ts > now + PUSH.aheadMs) continue;", "    if (r.ts > now + PUSH.aheadMs) continue;"]] },
  { id: "sent-cluster-pushed-again", transforms: [["if (!pushable(r) || (sent instanceof Set && sent.has(r.id))) continue;", "if (!pushable(r)) continue;"]] },
  { id: "no-session-cap", transforms: [["  return { pick: out.slice(0, room), capped: Math.max(0, out.length - room) };", "  return { pick: out, capped: 0 };"]] },
  { id: "time-in-utc", transforms: [["\" expiry · \" + clock(a.ts),", "\" expiry · \" + new Date(a.ts).toISOString().slice(11, 16) + \" UTC\","]] },
  { id: "owner-switch-open-to-members", transforms: [["  if (m === \"owner\" && owner !== true) return false;\n", ""]] },
];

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
