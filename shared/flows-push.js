import { compactDp, formatScaled } from "./flows-display-round.js";
import { fallOpen } from "./flows-fall.js";
import { clock } from "./flows-time.js";

const te = new TextEncoder();

export const PUSH = Object.freeze({
  v: 1,
  rs: 4096,
  saltBytes: 16,
  ttlS: 600,
  urgency: "high",
  jwtS: 12 * 60 * 60,
  jwtReuseS: 60 * 60,
  timeoutMs: 5000,
  subsPerMember: 8,
  subsMax: 32,
  sentMax: 600,
  perSession: 40,
  freshMs: 10 * 60 * 1000,
  aheadMs: 60 * 1000,
  endpointMax: 1024,
  plainMax: 3000,
  testEveryMs: 60 * 1000,
  namesShown: 4,
  newsPerSession: 20,
  newsKey: "|news",
  headlineShown: 120,
  contact: "https://anilkaya.org/flows/about/",
});

export const PUSH_SWITCH = "FLOWS_FALL_PUSH";

export const PUSH_STORE = Object.freeze({ key: "push:key", subs: "push:subs", sent: "push:sent:" });

export const PUSH_HOSTS = Object.freeze({
  exact: Object.freeze(["fcm.googleapis.com", "android.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"]),
  suffix: Object.freeze([".notify.windows.com", ".push.apple.com"]),
});

export const PUSH_VERDICTS = Object.freeze(["sent", "gone", "limited", "retry", "refused", "failed"]);

const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);

const word = (v) => String(v ?? "").trim().toLowerCase();

export function pushMode(env) {
  const v = word(env && env[PUSH_SWITCH]);
  return v === "on" ? "on" : v === "owner" ? "owner" : "off";
}

export function pushOpen(env, owner) {
  const m = pushMode(env);
  if (m === "off") return false;
  if (m === "owner" && owner !== true) return false;
  return fallOpen(env, owner === true);
}

export function concat(...parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function b64u(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unb64u(str) {
  if (typeof str !== "string" || !/^[A-Za-z0-9_-]*$/.test(str) || str.length % 4 === 1) return null;
  let bin;
  try { bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4)); } catch { return null; }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return b64u(out) === str ? out : null;
}

export function pushHostOk(host) {
  const h = typeof host === "string" ? host.toLowerCase() : "";
  if (!h) return false;
  return PUSH_HOSTS.exact.includes(h) || PUSH_HOSTS.suffix.some((s) => h.length > s.length && h.endsWith(s));
}

export function endpointOf(v) {
  if (typeof v !== "string" || !v || v.length > PUSH.endpointMax) return null;
  let u;
  try { u = new URL(v); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.hash) return null;
  if (!pushHostOk(u.hostname)) return null;
  return u.href === v ? v : null;
}

export function subscriptionOf(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "not_object" };
  const endpoint = endpointOf(body.endpoint);
  if (!endpoint) return { error: "endpoint" };
  const k = body.keys && typeof body.keys === "object" && !Array.isArray(body.keys) ? body.keys : null;
  const p = k ? unb64u(k.p256dh) : null;
  if (!p || p.length !== 65 || p[0] !== 4) return { error: "p256dh" };
  const a = k ? unb64u(k.auth) : null;
  if (!a || a.length !== 16) return { error: "auth" };
  return { endpoint, p256dh: k.p256dh, auth: k.auth };
}

export const PUSH_TOPICS = Object.freeze({ fall: 1, asks: 2 });

const TOPIC_ALL = PUSH_TOPICS.fall | PUSH_TOPICS.asks;

export function topicsOf(body, held = 0) {
  const t = body && body.topics;
  if (t === undefined) return held | PUSH_TOPICS.fall;
  if (!t || typeof t !== "object" || Array.isArray(t) || Object.keys(t).some((k) => !Object.hasOwn(PUSH_TOPICS, k) || typeof t[k] !== "boolean")) return null;
  let bits = held;
  for (const [k, on] of Object.entries(t)) bits = on ? bits | PUSH_TOPICS[k] : bits & ~PUSH_TOPICS[k];
  return bits;
}

export function storedSub(x) {
  if (!x || typeof x !== "object" || typeof x.u !== "string" || !x.u) return null;
  const sub = subscriptionOf({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } });
  if (sub.error) return null;
  return { u: x.u, ...sub, at: Number.isFinite(x.at) ? x.at : 0, k: Number.isInteger(x.k) && x.k > 0 && x.k <= TOPIC_ALL ? x.k : PUSH_TOPICS.fall };
}

const PUSH_TEXT = Object.freeze({ title: 160, body: 700, tag: 60, url: 700 });

export function askPush(value) {
  if (!value || typeof value !== "object" || value.v !== PUSH.v) return null;
  for (const [k, most] of Object.entries(PUSH_TEXT)) if (typeof value[k] !== "string" || !value[k] || value[k].length > most) return null;
  if (!value.url.startsWith("/flows/") || !/^asks:\d{4}-\d{2}-\d{2}$/.test(value.tag)) return null;
  return { v: PUSH.v, title: value.title, body: value.body, tag: value.tag, url: value.url };
}

export async function subscriptionCheck(sub) {
  const p = sub ? unb64u(sub.p256dh) : null;
  if (!p) return false;
  try {
    await crypto.subtle.importKey("raw", p, { name: "ECDH", namedCurve: "P-256" }, false, []);
    return true;
  } catch {
    return false;
  }
}

export async function makeVapid() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const j = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { v: PUSH.v, jwk: { kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d } };
}

const coord = (s) => {
  const b = unb64u(s);
  return b && b.length === 32 ? b : null;
};

export async function vapidOf(stored) {
  const j = stored && stored.v === PUSH.v && stored.jwk && typeof stored.jwk === "object" ? stored.jwk : null;
  if (!j || j.kty !== "EC" || j.crv !== "P-256") return null;
  const x = coord(j.x);
  const y = coord(j.y);
  if (!x || !y || !coord(j.d)) return null;
  try {
    const key = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: j.x, y: j.y, d: j.d, ext: false }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    return { key, pub: b64u(concat([4], x, y)) };
  } catch {
    return null;
  }
}

export async function vapidToken(vapid, aud, now) {
  const head = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(te.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + PUSH.jwtS, sub: PUSH.contact })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, vapid.key, te.encode(head + "." + body)));
  return head + "." + body + "." + b64u(sig);
}

export async function tokenFor(cache, vapid, aud, now) {
  const held = cache.get(aud);
  if (held && held.pub === vapid.pub && now - held.at < PUSH.jwtReuseS * 1000 && now >= held.at) return held.token;
  const token = await vapidToken(vapid, aud, now);
  cache.set(aud, { token, at: now, pub: vapid.pub });
  return token;
}

async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

export async function encrypt(sub, plain, { salt = null, sender = null } = {}) {
  const ua = unb64u(sub && sub.p256dh);
  const secret = unb64u(sub && sub.auth);
  if (!ua || ua.length !== 65 || !secret || secret.length !== 16) throw new Error("push: the subscription's keys are unreadable");
  if (!(plain instanceof Uint8Array) || plain.length + 17 > PUSH.rs) throw new Error("push: the message does not fit one record");
  const s = salt || crypto.getRandomValues(new Uint8Array(PUSH.saltBytes));
  if (s.length !== PUSH.saltBytes) throw new Error("push: the salt is not sixteen bytes");
  const pair = sender || await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, pair.privateKey, 256));
  const prkKey = await hmac(secret, ecdh);
  const ikm = await hmac(prkKey, concat(te.encode("WebPush: info\u0000"), ua, asPub, [1]));
  const prk = await hmac(s, ikm);
  const cek = (await hmac(prk, concat(te.encode("Content-Encoding: aes128gcm\u0000"), [1]))).slice(0, 16);
  const nonce = (await hmac(prk, concat(te.encode("Content-Encoding: nonce\u0000"), [1]))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(plain, [2])));
  const rsAt = PUSH.saltBytes;
  const idAt = rsAt + 4;
  const keyAt = idAt + 1;
  const head = new Uint8Array(keyAt + asPub.length);
  head.set(s, 0);
  new DataView(head.buffer).setUint32(rsAt, PUSH.rs);
  head[idAt] = asPub.length;
  head.set(asPub, keyAt);
  return concat(head, ct);
}

export async function pushRequest(sub, message, vapid, { now, cache = null, salt = null, sender = null } = {}) {
  const plain = te.encode(JSON.stringify(message));
  if (plain.length > PUSH.plainMax) throw new Error("push: the message is over its limit");
  const body = await encrypt(sub, plain, { salt, sender });
  const aud = new URL(sub.endpoint).origin;
  const token = cache ? await tokenFor(cache, vapid, aud, now) : await vapidToken(vapid, aud, now);
  return {
    url: sub.endpoint,
    init: {
      method: "POST",
      headers: {
        TTL: String(PUSH.ttlS),
        Urgency: PUSH.urgency,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        Authorization: "vapid t=" + token + ", k=" + vapid.pub,
      },
      body,
    },
  };
}

export function pushVerdict(status) {
  if (!Number.isInteger(status)) return "failed";
  if (status >= 200 && status < 300) return "sent";
  if (status === 404 || status === 410) return "gone";
  if (status === 429) return "limited";
  if (status >= 500) return "retry";
  return "refused";
}

const realDay = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;

export function pushable(row) {
  return !!row && typeof row.id === "string" && row.id.length > 0 && typeof row.t === "string" && /^[A-Z][A-Z0-9.]{0,9}$/.test(row.t) &&
    (row.r === "c" || row.r === "p") && realDay(row.e) && Number.isFinite(row.s) && Number.isFinite(row.pc) && row.pc >= 0 &&
    Number.isSafeInteger(row.n) && row.n >= 1 && Number.isFinite(row.ts) && row.ts > 0;
}

const isNewsKey = (k) => typeof k === "string" && k.endsWith(PUSH.newsKey);

const usedOf = (sent, news) => {
  let n = 0;
  if (sent instanceof Set) for (const k of sent) if (isNewsKey(k) === news) n++;
  return n;
};

export function pushPick(rows, { sent, now, cap = PUSH.perSession }) {
  const out = [];
  const room = Math.max(0, cap - usedOf(sent, false));
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!pushable(r) || (sent instanceof Set && sent.has(r.id))) continue;
    if (r.ts < now - PUSH.freshMs || r.ts > now + PUSH.aheadMs) continue;
    if (out.some((x) => x.id === r.id)) continue;
    out.push(r);
  }
  out.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { pick: out.slice(0, room), capped: Math.max(0, out.length - room) };
}

export function newsAfter(row) {
  return pushable(row) && !!row.na && Number.isFinite(row.na.ts) && Number.isSafeInteger(row.na.min) && row.na.min >= 0 && row.na.ts > row.ts;
}

export function newsPick(rows, { sent, now, cap = PUSH.newsPerSession }) {
  const out = [];
  const room = Math.max(0, cap - usedOf(sent, true));
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!newsAfter(r) || (sent instanceof Set && sent.has(r.id + PUSH.newsKey))) continue;
    if (r.na.ts < now - PUSH.freshMs || r.na.ts > now + PUSH.aheadMs) continue;
    if (out.some((x) => x.id === r.id)) continue;
    out.push(r);
  }
  out.sort((a, b) => a.na.ts - b.na.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { pick: out.slice(0, room), capped: Math.max(0, out.length - room) };
}

const sideOf = (r) => (r === "c" ? "calls" : "puts");

const moneyOf = (pc) => formatScaled(pc / 100, compactDp, "$");

const expiryOf = (e) => Number(e.slice(8, 10)) + " " + MONTHS[Number(e.slice(5, 7)) - 1];

const scoreOf = (s) => String(Math.round(s));

const FDA_PUSH = Object.freeze({ 1: "FDA date before expiry", 2: "FDA window overlaps expiry" });

const fdaOf = (a) => (a.fd === 1 || a.fd === 2 ? FDA_PUSH[a.fd] : null);

const heardBefore = (a) => !!a.na && Number.isFinite(a.na.ts) && a.na.ts <= a.ts;

const othersOf = (a) => (Number.isSafeInteger(a.ox) && a.ox > 0 ? (a.oxf === 1 ? "at least " : "") + a.ox + (a.ox === 1 ? " more expiry" : " more expiries") + " flagged" : null);

const peersOf = (a) => {
  if (!Number.isSafeInteger(a.pk) || a.pk < 1 || !Number.isSafeInteger(a.pf) || a.pf < 0 || a.pf > a.pk) return null;
  if (a.pf > 0) return (a.oxf === 1 ? "at least " : "") + a.pf + " of " + a.pk + " peers flagged";
  return a.oxf === 1 ? null : "no peer of " + a.pk + " flagged";
};

const minutesOf = (ms) => Math.max(0, Math.round(ms / 60000));

const shownHeadline = (h) => {
  if (typeof h !== "string" || !h) return null;
  if (h.length <= PUSH.headlineShown) return h;
  const cut = h.slice(0, PUSH.headlineShown - 1);
  const at = cut.lastIndexOf(" ");
  return (at > PUSH.headlineShown / 2 ? cut.slice(0, at) : cut).replace(/[\s.,;:]+$/, "") + "\u2026";
};

export function pushMessage(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter(pushable);
  if (!list.length) return null;
  const last = list.reduce((a, b) => (b.ts > a.ts ? b : a));
  if (list.length === 1) {
    const a = list[0];
    return {
      v: PUSH.v,
      title: a.t + " " + sideOf(a.r) + " turned strong",
      body: "Score " + scoreOf(a.s) + " · " + moneyOf(a.pc) + " in " + a.n + (a.n === 1 ? " print" : " prints") + " · " + expiryOf(a.e) + " expiry · " + (othersOf(a) ? othersOf(a) + " · " : "") + (peersOf(a) ? peersOf(a) + " · " : "") + (fdaOf(a) ? fdaOf(a) + " · " : "") + (heardBefore(a) ? "after a headline · " : "") + clock(a.ts),
      tag: "fall:" + a.id,
      url: "/flows/waterfall/#ck=" + encodeURIComponent(a.id),
      ts: a.ts,
    };
  }
  const ranked = list.slice().sort((a, b) => b.s - a.s || a.ts - b.ts);
  const shown = ranked.slice(0, PUSH.namesShown).map((a) => a.t + " " + sideOf(a.r) + " " + scoreOf(a.s) + (fdaOf(a) ? " (FDA)" : ""));
  const more = ranked.length - shown.length;
  return {
    v: PUSH.v,
    title: list.length + " clusters turned strong",
    body: shown.join(" · ") + (more > 0 ? " and " + more + " more" : "") + " · " + clock(last.ts),
    tag: "fall:batch:" + last.id,
    url: "/flows/waterfall/",
    ts: last.ts,
  };
}

export function newsMessage(rows) {
  const list = (Array.isArray(rows) ? rows : []).filter(newsAfter);
  if (!list.length) return null;
  const last = list.reduce((a, b) => (b.na.ts > a.na.ts ? b : a));
  if (list.length === 1) {
    const a = list[0];
    const h = shownHeadline(a.na.h);
    return {
      v: PUSH.v,
      title: a.t + " " + sideOf(a.r) + ": a headline after the cluster",
      body: (h ? h + " · " : "") + minutesOf(a.na.ts - a.ts) + " min after it turned strong, " + a.na.min + " after the first print · " + clock(a.na.ts),
      tag: "fall:news:" + a.id,
      url: "/flows/waterfall/#ck=" + encodeURIComponent(a.id),
      ts: a.na.ts,
    };
  }
  const ranked = list.slice().sort((a, b) => a.na.ts - b.na.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const shown = ranked.slice(0, PUSH.namesShown).map((a) => a.t + " " + sideOf(a.r));
  const more = ranked.length - shown.length;
  return {
    v: PUSH.v,
    title: list.length + " strong clusters drew a headline",
    body: shown.join(" · ") + (more > 0 ? " and " + more + " more" : "") + " · " + clock(last.na.ts),
    tag: "fall:news:batch:" + last.id,
    url: "/flows/waterfall/",
    ts: last.na.ts,
  };
}

export function pushTestMessage(now) {
  return { v: PUSH.v, title: "Waterfall notifications are on", body: "This device will be told when a cluster turns strong. Sent " + clock(now) + ".", tag: "fall:test", url: "/flows/waterfall/", ts: now };
}
