import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as LEAF from "../shared/flows-identity.js";
import * as LEG from "../scripts/flows-legs/identity.mjs";
import { FAKE_IDENTITY_NAMES, FAKE_PIXEL_PNG, fakeIdentityDeps } from "../scripts/flows-legs/identity-fake.mjs";
import { fetchImage, loadResize, listLogos } from "../scripts/flows-identity.mjs";
import { clearTaint } from "../scripts/flows-legs/taint.mjs";
import { loadMutated } from "./truth/mutants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
let planted = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.equal(a, b, m); checks++; };
const same = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };

const ch = (code) => String.fromCharCode(code);
const bytesOf = (...parts) => {
  const out = [];
  for (const p of parts) {
    if (typeof p === "string") for (let i = 0; i < p.length; i++) out.push(p.charCodeAt(i) & 255);
    else if (typeof p === "number") out.push(p);
    else out.push(...p);
  }
  return new Uint8Array(out);
};
const pad = (bytes, n) => { const out = new Uint8Array(Math.max(n, bytes.length)); out.set(bytes); return out; };
const PIXEL = LEAF.fromBase64(FAKE_PIXEL_PNG);
const JPEG = pad(bytesOf(0xff, 0xd8, 0xff, 0xe0, "JFIF"), 64);
const WEBP = pad(bytesOf("RIFF", 36, 0, 0, 0, "WEBPVP8 "), 64);
const WAVE = pad(bytesOf("RIFF", 36, 0, 0, 0, "WAVEfmt "), 64);
const GIF = pad(bytesOf("GIF89a"), 64);
const SVG = bytesOf('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8"/></svg>');
const SVG_PROLOG = bytesOf('<?xml version="1.0" encoding="UTF-8"?>\n<!-- drawn -->\n<svg viewBox="0 0 8 8"></svg>');
const SVG_BOM = bytesOf(0xef, 0xbb, 0xbf, "  <svg viewBox='0 0 8 8'></svg>");
const TEXT = bytesOf("this is a page of text and nothing else at all");
const HTML = bytesOf("<!doctype html><html><body><svg></svg></body></html>");
const SESSION = "2026-08-24";
const NOW = Date.parse("2026-08-24T22:00:00Z");
const TODAY = LEAF.epochDay(NOW);

let seed = 0x1234abcd;
const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const randomBytes = (n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = Math.floor(rnd() * 256); return b; };
const fnvBig = (bytes) => { let h = 0x811c9dc5n; for (const b of bytes) { h ^= BigInt(b); h = (h * 0x01000193n) & 0xffffffffn; } return Number(h % 2147483646n) + 1; };

function leafBattery(L) {
  const bad = [];
  const rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };

  rule("sniff: png, jpeg, webp, gif", () => L.sniffImage(PIXEL) === "image/png" && L.sniffImage(JPEG) === "image/jpeg" && L.sniffImage(WEBP) === "image/webp" && L.sniffImage(GIF) === "image/gif");
  rule("sniff: svg in three openings", () => [SVG, SVG_PROLOG, SVG_BOM].every((b) => L.sniffImage(b) === "image/svg+xml"));
  rule("sniff: text, a page and a sound file are not images", () => L.sniffImage(TEXT) === null && L.sniffImage(HTML) === null && L.sniffImage(WAVE) === null);
  rule("sniff: too short or not bytes", () => L.sniffImage(PIXEL.slice(0, 8)) === null && L.sniffImage("x".repeat(40)) === null && L.sniffImage(null) === null);

  rule("name: trimmed and single-spaced", () => L.cleanName("  Larkspur   Tooling\tInc ") === "Larkspur Tooling Inc");
  rule("name: control, bidi and zero-width characters are gone", () => {
    const dirty = "Lark" + ch(0x200b) + "spur" + ch(0x202e) + " Tool" + ch(0x0007) + "ing" + ch(0xfeff);
    const out = L.cleanName(dirty);
    return out !== null && ![0x200b, 0x202e, 0x0007, 0xfeff].some((c) => out.includes(ch(c))) && out.replace(/ /g, "") === "LarkspurTooling";
  });
  rule("name: angle brackets are gone", () => { const out = L.cleanName("Oake <b>Marine</b>"); return out !== null && !/[<>]/.test(out); });
  rule("name: nothing nameable is null", () => L.cleanName(" - . , ") === null && L.cleanName("") === null && L.cleanName(null) === null && L.cleanName(42) === null);
  rule("name: capped at a word and never over", () => {
    const long = "Brindle and Oake Holdings of the Northern and Southern Tarn Marine Tooling Company Limited";
    const out = L.cleanName(long);
    return out.length <= L.NAME_MAX_CHARS && long.startsWith(out) && !/\s$/.test(out) && long[out.length] === " ";
  });
  rule("name: cleaning twice changes nothing", () => { const once = L.cleanName("  Pellam   Marine Corp "); return L.cleanName(once) === once; });

  const titles = [
    ["LARKSPUR TOOLING", "Larkspur Tooling"], ["BRINDLE & OAKE HLDGS", "Brindle & Oake Hldgs"], ["PELLAM MARINE CORP", "Pellam Marine Corp"],
    ["MCALLORY'S OF TARN", "McAllory's of Tarn"], ["QUILLON 3X SEMI ETF", "Quillon 3X Semi ETF"], ["ISHARES TARN 2000 ETF", "iShares Tarn 2000 ETF"],
    ["THE OAKE CO", "The Oake Co"], ["VANECK QUILL MINERS ETF", "VanEck Quill Miners ETF"], ["ARDEN-HOLT-WEIR INC", "Arden-Holt-Weir Inc"],
    ["QXZ HOLDINGS", "QXZ Holdings"], ["U.S. TARN & CO", "U.S. Tarn & Co"], ["SPDR TARN TRUST", "SPDR Tarn Trust"], ["OF TARN AND WEIR", "Of Tarn and Weir"],
  ];
  for (const [raw, want] of titles) rule("title: " + raw, () => L.titleName(raw) === want);
  rule("title: a name already in mixed case is left as it is", () => L.titleName("iShares Tarn Fund") === "iShares Tarn Fund" && L.titleName("Larkspur Tooling Inc") === "Larkspur Tooling Inc");

  rule("display: a properly cased profile name wins", () => same2(L.displayName({ profile: "Larkspur Tooling Inc", info: "LARKSPUR TOOLING" }), { name: "Larkspur Tooling Inc", src: "profile" }));
  rule("display: an all-capitals profile name is recased", () => same2(L.displayName({ profile: "PELLAM MARINE CORP", info: "PELLAM" }), { name: "Pellam Marine Corp", src: "profile" }));
  rule("display: the info name stands in", () => same2(L.displayName({ profile: null, info: "QUILLON 3X SEMI ETF" }), { name: "Quillon 3X Semi ETF", src: "info" }));
  rule("display: neither is null, never a guess", () => same2(L.displayName({ profile: null, info: null }), { name: null, src: null }) && same2(L.displayName({}), { name: null, src: null }));

  rule("url: https with a plain host passes", () => L.logoUrlOk("https://img.example.com/logos/a.png") === "https://img.example.com/logos/a.png");
  rule("url: plain http is refused", () => L.logoUrlOk("http://img.example.com/a.png") === null);
  rule("url: credentials and ports are refused", () => L.logoUrlOk("https://user:pw@img.example.com/a.png") === null && L.logoUrlOk("https://img.example.com:8443/a.png") === null);
  rule("url: addresses and local names are refused", () => ["https://10.0.0.8/a.png", "https://127.0.0.1/a.png", "https://localhost/a.png", "https://box.local/a.png", "https://svc.internal/a.png", "https://x.test/a.png", "https://[::1]/a.png"].every((u) => L.logoUrlOk(u) === null));
  rule("url: not a url, not a string, too long", () => L.logoUrlOk("logos/a.png") === null && L.logoUrlOk(null) === null && L.logoUrlOk("https://img.example.com/" + "a".repeat(L.LOGO_URL_MAX_CHARS)) === null);

  rule("version: a positive 31-bit integer equal to an independent sum", () => {
    for (let i = 0; i < 200; i++) {
      const b = randomBytes(1 + Math.floor(rnd() * 300));
      const v = L.logoVersion(b);
      if (!Number.isInteger(v) || v < 1 || v > 2147483647 || v !== fnvBig(b)) return false;
    }
    return true;
  });
  rule("version: one changed byte is another version", () => { const b = randomBytes(64), c = b.slice(); c[10] ^= 1; return L.logoVersion(b) !== L.logoVersion(c) && L.logoVersion(b) === L.logoVersion(b.slice()); });

  rule("base64: equal to the platform's for every length", () => {
    for (let n = 0; n <= 40; n++) { const b = randomBytes(n); if (L.toBase64(b) !== Buffer.from(b).toString("base64")) return false; }
    for (let i = 0; i < 60; i++) { const b = randomBytes(Math.floor(rnd() * 4000)); if (L.toBase64(b) !== Buffer.from(b).toString("base64")) return false; }
    return true;
  });
  rule("base64: decoding is the inverse", () => {
    for (let n = 0; n <= 40; n++) { const b = randomBytes(n); const back = L.fromBase64(Buffer.from(b).toString("base64")); if (back === null || Buffer.compare(Buffer.from(back), Buffer.from(b)) !== 0) return false; }
    return true;
  });
  rule("base64: a broken string is null", () => L.fromBase64("QUJ") === null && L.fromBase64("QU=D") === null && L.fromBase64("QUJD*A==") === null && L.fromBase64(12) === null);

  const made = L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", w: 1, h: 1, bytes: PIXEL });
  rule("row: a logo row carries what the door requires", () => made.ok === true && made.row.v === 1 && made.row.ticker === "SYX101" && made.row.sessionDate === SESSION &&
    made.row.generatedAt === new Date(NOW).toISOString() && made.row.type === "image/png" && made.row.n === PIXEL.length && made.row.ver === fnvBig(PIXEL) && made.row.b64 === FAKE_PIXEL_PNG && made.row.fixture === undefined);
  rule("row: a dry run's row says so", () => L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", bytes: PIXEL, fixture: true }).row.fixture === true);
  rule("row: a bad ticker, no bytes, no session", () => L.logoRow({ ticker: "syx", at: NOW, session: SESSION, type: "image/png", bytes: PIXEL }).why === "ticker" &&
    L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", bytes: new Uint8Array(0) }).why === "empty" &&
    L.logoRow({ ticker: "SYX101", at: NOW, session: "today", type: "image/png", bytes: PIXEL }).why === "session");
  rule("row: over the stored size is refused", () => L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", bytes: pad(PIXEL, L.LOGO_STORED_MAX_BYTES + 1) }).why === "large" &&
    L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", bytes: pad(PIXEL, L.LOGO_STORED_MAX_BYTES) }).ok === true);
  rule("row: the bytes must be the type they claim", () => L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/png", bytes: JPEG }).why === "type" &&
    L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/svg+xml", bytes: SVG }).why === "type" && L.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: "image/gif", bytes: GIF }).why === "type");
  rule("row: read back whole", () => { const got = L.logoOf(made.row, "SYX101"); return got !== null && got.type === "image/png" && got.ver === made.row.ver && Buffer.compare(Buffer.from(got.bytes), Buffer.from(PIXEL)) === 0; });
  rule("row: another name's row is not this name's logo", () => L.logoOf(made.row, "SYX102") === null);
  rule("row: a changed byte count, version or type is refused", () => L.logoOf({ ...made.row, n: made.row.n + 1 }, "SYX101") === null && L.logoOf({ ...made.row, ver: made.row.ver + 1 }, "SYX101") === null &&
    L.logoOf({ ...made.row, type: "image/webp" }, "SYX101") === null && L.logoOf({ ...made.row, v: 2 }, "SYX101") === null);
  rule("row: bytes that are not the stated image are refused", () => { const t = L.toBase64(TEXT); return L.logoOf({ ...made.row, b64: t, n: TEXT.length, ver: L.logoVersion(TEXT) }, "SYX101") === null; });
  rule("row: not a row", () => L.logoOf(null, "SYX101") === null && L.logoOf([], "SYX101") === null && L.logoOf({ ...made.row, b64: 7 }, "SYX101") === null);

  const prior = new Map([["SYX101", { nm: "Larkspur Tooling", lg: 11, d: TODAY - 3 }], ["SYX102", { nm: "Old Name", lg: 0, d: TODAY - 40 }], ["SYX999", { nm: "Gone", lg: 5, d: TODAY - 2 }]]);
  const updates = new Map([["SYX102", { nm: "Brindle & Oake", lg: 22, d: TODAY }]]);
  const built = L.buildNames({ at: NOW, session: SESSION, names: ["SYX103", "SYX101", "SYX102", "SYX101", "bad name"], prior, updates });
  rule("names: sorted, unique, parallel", () => built.ok === true && same2(built.payload.t, ["SYX101", "SYX102", "SYX103"]) && built.payload.n === 3 &&
    [built.payload.nm, built.payload.lg, built.payload.d].every((a) => a.length === 3));
  rule("names: a new read replaces the held one", () => same2(built.payload.nm, ["Larkspur Tooling", "Brindle & Oake", null]) && same2(built.payload.lg, [11, 22, 0]) && same2(built.payload.d, [TODAY - 3, TODAY, 0]));
  rule("names: a name that left the list leaves the payload", () => !built.payload.t.includes("SYX999"));
  rule("names: counts are the payload's own", () => same2(built.payload.counts, { named: 2, logos: 2, unnamed: 1, unread: 1 }));
  rule("names: the door's fields", () => built.payload.v === 1 && built.payload.status === "ok" && built.payload.sessionDate === SESSION && built.payload.generatedAt === new Date(NOW).toISOString());
  rule("names: over the budget is refused, never cut", () => L.buildNames({ at: NOW, session: SESSION, names: ["SYX101"], prior, budgetBytes: 40 }).ok === false && L.buildNames({ at: NOW, session: SESSION, names: ["SYX101"], prior, budgetBytes: 40 }).why === "budget");
  rule("names: no session, no payload", () => L.buildNames({ at: NOW, session: null, names: ["SYX101"], prior }).ok === false);
  rule("names: read back as written", () => { const ix = L.namesIndex(built.payload); return ix.size === 3 && same2(ix.get("SYX102"), { nm: "Brindle & Oake", lg: 22, d: TODAY }) && same2(ix.get("SYX103"), { nm: null, lg: 0, d: 0 }); });
  rule("names: a ragged or foreign payload reads as empty", () => L.namesIndex({ ...built.payload, nm: ["x"] }).size === 0 && L.namesIndex({ ...built.payload, v: 2 }).size === 0 && L.namesIndex(null).size === 0 && L.namesIndex({ v: 1, t: "SYX101" }).size === 0);
  rule("names: a row that is not a ticker is skipped", () => { const ix = L.namesIndex({ v: 1, t: ["SYX101", "not ok"], nm: ["A", "B"], lg: [1, 2], d: [3, 4] }); return ix.size === 1 && ix.has("SYX101"); });

  const index = new Map([["A", { nm: "a", lg: 5, d: TODAY - 1 }], ["B", { nm: "b", lg: 0, d: TODAY - 8 }], ["C", { nm: "c", lg: 9, d: TODAY - 31 }], ["D", { nm: "d", lg: 0, d: TODAY - 3 }], ["F", { nm: "f", lg: 9, d: TODAY - 45 }]]);
  const plan = L.dueNames({ names: ["F", "E", "D", "C", "B", "A", "G"], index, today: TODAY });
  rule("due: never read first, then no logo for a week, then a month old, oldest first", () => same2(plan.due, ["E", "G", "B", "F", "C"]) && plan.never === 2 && plan.waiting === 0);
  rule("due: a fresh name and a recent miss wait", () => !plan.due.includes("A") && !plan.due.includes("D"));
  rule("due: the cap leaves the rest waiting", () => { const p = L.dueNames({ names: ["F", "E", "D", "C", "B", "A", "G"], index, today: TODAY, cap: 2 }); return same2(p.due, ["E", "G"]) && p.waiting === 3; });
  rule("due: at exactly the line", () => same2(L.dueNames({ names: ["X", "Y"], index: new Map([["X", { nm: "x", lg: 1, d: TODAY - 30 }], ["Y", { nm: "y", lg: 0, d: TODAY - 7 }]]), today: TODAY }).due, ["Y", "X"]) &&
    L.dueNames({ names: ["X", "Y"], index: new Map([["X", { nm: "x", lg: 1, d: TODAY - 29 }], ["Y", { nm: "y", lg: 0, d: TODAY - 6 }]]), today: TODAY }).due.length === 0);

  rule("monogram and tint", () => L.monogram("NVDA") === "NV" && L.monogram("BRK.B") === "BR" && L.monogram("X") === "X" && L.monogram("") === "?" && [...FAKE_IDENTITY_NAMES].every((t) => Number.isInteger(L.tintOf(t)) && L.tintOf(t) >= 0 && L.tintOf(t) < 12));
  return bad;
}

function same2(a, b) {
  try { assert.deepEqual(a, b); return true; } catch { return false; }
}

const world = (over = {}) => {
  const published = [];
  const retired = [];
  let at = NOW;
  const issuers = {
    SYX101: { full_name: "LARKSPUR TOOLING", name: "Larkspur Tooling Inc", logo: "https://img.example.com/a.png" },
    SYX102: { full_name: "BRINDLE & OAKE HLDGS", name: null, logo: "https://img.example.com/b.png" },
    SYX103: { full_name: "PELLAM MARINE CORP", name: null, logo: null },
    SYX104: { full_name: "QUILLON 3X SEMI ETF", name: null, logo: "http://img.example.com/d.png" },
    SYX105: { full_name: null, name: null, logo: "https://img.example.com/e.txt" },
    SYX106: { full_name: "ARDEN-HOLT-WEIR INC", name: "Arden-Holt-Weir Inc", logo: "https://img.example.com/f.png" },
  };
  const calls = [];
  const fetched = [];
  const deps = {
    now: () => at,
    readUniverse: async () => ({ sessionDate: SESSION, t: ["SYX101", "SYX102", "SYX103", "SYX104", "SYX105"] }),
    readRoster: async () => ({ depth: { SYX106: "fund", SYX101: "board" } }),
    readNames: async () => null,
    listLogos: async () => new Map([["logo:SYX101", null], ["logo:GONE1", null], ["logo:GONE2", null], ["card:GONE1", null]]),
    uw: async (p) => {
      at += 250;
      calls.push(p);
      const t = p.split("/")[3];
      const it = issuers[t];
      if (!it) { const e = new Error("404"); e.status = 404; throw e; }
      if (p.endsWith("/info")) return { full_name: it.full_name, logo: it.logo };
      if (it.name === null) { const e = new Error("404"); e.status = 404; throw e; }
      return { name: it.name };
    },
    fetchImage: async (url) => { at += 100; fetched.push(url); return url.endsWith(".txt") ? { bytes: TEXT } : { bytes: PIXEL }; },
    resize: null,
    publish: async (key, body) => { published.push([key, JSON.parse(JSON.stringify(body))]); },
    retire: async (key) => { retired.push(key); return { ok: true }; },
    ...over,
  };
  return { deps, published, retired, calls, fetched, issuers, advance: (ms) => { at += ms; } };
};

async function legBattery(G, L) {
  const bad = [];
  const rule = async (name, fn) => { let pass = false; try { pass = (await fn()) === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const lastNames = (w) => { const all = w.published.filter(([k]) => k === "names"); return all.length ? all[all.length - 1][1] : null; };
  const logos = (w) => w.published.filter(([k]) => k.startsWith("logo:"));

  {
    const w = world();
    const out = await G.runIdentity(w.deps);
    await rule("leg: every name of the universe and the roster is read once", async () => out.status === "read" && out.names === 6 && out.todo === 6 && out.calls === 12 && new Set(w.calls.filter((p) => p.endsWith("/info"))).size === 6);
    await rule("leg: names by their source", async () => out.named === 5 && same2(out.src, { info: 3, profile: 2 }));
    await rule("leg: a logo is stored only from an https address that answers with an image", async () => out.stored === 3 && same2(out.logo, { stored: 3, none: 1, "bad-url": 1, "not-image": 1 }) && same2(logos(w).map(([k]) => k).sort(), ["logo:SYX101", "logo:SYX102", "logo:SYX106"]));
    await rule("leg: the plain-http address is never fetched", async () => w.fetched.every((u) => u.startsWith("https://")) && w.fetched.length === 4);
    await rule("leg: each stored row is a logo the Worker can read", async () => logos(w).every(([k, row]) => { const got = L.logoOf(row, k.slice(5)); return got !== null && got.type === "image/png" && row.sessionDate === SESSION; }));
    await rule("leg: the list is published last and names what was stored", async () => {
      const p = lastNames(w);
      const ix = L.namesIndex(p);
      return w.published[w.published.length - 1][0] === "names" && p.n === 6 && ix.get("SYX101").nm === "Larkspur Tooling Inc" && ix.get("SYX102").nm === "Brindle & Oake Hldgs" &&
        ix.get("SYX105").nm === null && ix.get("SYX101").lg === L.logoVersion(PIXEL) && ix.get("SYX103").lg === 0 && ix.get("SYX104").lg === 0 && [...ix.values()].every((e) => e.d === TODAY);
    });
    await rule("leg: only a stale logo of a name that left is retired", async () => same2(w.retired, ["logo:GONE1", "logo:GONE2"]) && out.retired === 2);
    await rule("leg: done", async () => out.done === true && out.failed === 0 && out.late === 0);
    await rule("leg: the line it prints", async () => { const s = G.identitySaid(out); return /6 of 6 name\(s\) read/.test(s) && /3 logo\(s\) stored/.test(s) && /no resizer was loaded/.test(s) && /2 retired/.test(s); });
  }
  {
    const held = L.buildNames({ at: NOW - 86400000, session: SESSION, names: ["SYX101", "SYX102", "SYX103", "SYX104", "SYX105", "SYX106"],
      updates: new Map(["SYX101", "SYX102", "SYX103", "SYX104", "SYX106"].map((t) => [t, { nm: "Held " + t, lg: t === "SYX103" ? 0 : 7, d: TODAY - 1 }])) }).payload;
    const w = world({ readNames: async () => held });
    const out = await G.runIdentity(w.deps);
    await rule("leg: a name read yesterday is held, a name never read is due", async () => out.todo === 1 && out.held === 5 && same2(w.calls.map((p) => p.split("/")[3]), ["SYX105", "SYX105"]));
    await rule("leg: held names stay in the list as they were", async () => { const ix = L.namesIndex(lastNames(w)); return ix.get("SYX102").nm === "Held SYX102" && ix.get("SYX102").lg === 7 && ix.get("SYX102").d === TODAY - 1; });
    const all = world({ readNames: async () => held });
    const forced = await G.runIdentity({ ...all.deps, all: true });
    await rule("leg: asked for all, every name is read again", async () => forced.todo === 6 && forced.calls === 12);
  }
  {
    const held = L.buildNames({ at: NOW - 40 * 86400000, session: SESSION, names: ["SYX101", "SYX103"],
      updates: new Map([["SYX101", { nm: "Larkspur", lg: 77, d: TODAY - 40 }], ["SYX103", { nm: "Pellam", lg: 88, d: TODAY - 40 }]]) }).payload;
    const w = world({
      readUniverse: async () => ({ sessionDate: SESSION, t: ["SYX101", "SYX103"] }), readRoster: async () => null, readNames: async () => held,
      fetchImage: async () => { throw new Error("socket closed"); },
    });
    const out = await G.runIdentity(w.deps);
    const ix = L.namesIndex(lastNames(w));
    await rule("leg: a logo that could not be fetched tonight keeps the stored one", async () => out.logo.fetch === 1 && ix.get("SYX101").lg === 77 && ix.get("SYX101").d === TODAY);
    await rule("leg: a name the feed now gives no logo for has none", async () => ix.get("SYX103").lg === 0);
  }
  {
    const w = world();
    let n = 0;
    const out = await G.runIdentity({ ...w.deps, lanes: 1, deadline: NOW + 1, now: () => NOW + (n++ > 3 ? 10 : 0) });
    await rule("leg: past the deadline no more names are read, and the list is still published", async () => out.late > 0 && out.todo - out.late < 6 && lastNames(w) !== null && out.done === false);
  }
  {
    const w = world();
    const out = await G.runIdentity({ ...w.deps, cap: 2 });
    await rule("leg: the cap leaves the rest for the next run", async () => out.todo === 2 && out.waiting === 4 && out.calls === 4);
  }
  {
    const leak = Object.assign(new Error("fixture"), { fixtureLeak: true });
    const w = world({ publish: async (key) => { if (key.startsWith("logo:")) throw leak; } });
    let thrown = null;
    try { await G.runIdentity(w.deps); } catch (e) { thrown = e; }
    await rule("leg: a refusal to publish invented data stops the run", async () => thrown === leak);
  }
  {
    const w = world({ publish: async (key, body) => { if (key === "logo:SYX102") throw new Error("HTTP 503"); w.published.push([key, body]); } });
    const out = await G.runIdentity(w.deps);
    await rule("leg: one name's failed write costs that name only", async () => out.failed === 1 && out.stored === 2 && /HTTP 503/.test(out.first[0]) && L.namesIndex(lastNames(w)).get("SYX101").lg > 0);
  }
  {
    const w = world({ resize: async () => ({ bytes: WEBP, type: "image/webp", w: 96, h: 64 }) });
    const out = await G.runIdentity(w.deps);
    await rule("leg: with a resizer every stored logo is what the resizer returned", async () => out.stored === 3 && out.resizer === true && logos(w).every(([, row]) => row.type === "image/webp" && row.w === 96 && row.h === 64));
    const liar = world({ resize: async () => ({ bytes: TEXT, type: "image/webp", w: 1, h: 1 }) });
    const lied = await G.runIdentity(liar.deps);
    await rule("leg: a resizer that returns something else stores nothing", async () => lied.stored === 0 && lied.logo.type === 3);
    const broken = world({ resize: async () => { throw new Error("bad image"); } });
    const brokenOut = await G.runIdentity(broken.deps);
    await rule("leg: a resizer that throws is that name's reason", async () => brokenOut.stored === 0 && brokenOut.logo.resize === 3);
  }
  {
    const big = pad(PIXEL, L.LOGO_STORED_MAX_BYTES + 10);
    const answers = { a: { bytes: SVG }, b: { bytes: big }, f: { bytes: pad(PIXEL, L.LOGO_SOURCE_MAX_BYTES + 1) } };
    const w = world({ fetchImage: async (url) => answers[url.slice(-5, -4)] || { bytes: TEXT } });
    const out = await G.runIdentity(w.deps);
    await rule("leg: with no resizer a drawing and an oversized image are left out and say why", async () => out.stored === 0 && out.logo["no-resizer"] === 2 && out.logo["source-large"] === 1);
  }
  {
    const w = world({ readUniverse: async () => null, readRoster: async () => null });
    const out = await G.runIdentity(w.deps);
    await rule("leg: with no stored universe nothing is read or written", async () => out.status === "failed" && w.calls.length === 0 && w.published.length === 0 && /FAILED/.test(G.identitySaid(out)));
  }
  return bad;
}

same(leafBattery(LEAF), [], "the leaf passes every rule");
same(await legBattery(LEG, LEAF), [], "the leg passes every rule");

{
  const src = readFileSync(path.join(ROOT, "assets/js/flows-asset.js"), "utf8");
  const made = [];
  const el = () => { const e = { dataset: {}, style: { setProperty() {} }, className: "", children: [], setAttribute() {}, addEventListener() {}, replaceChildren(...c) { e.children = c; } }; made.push(e); return e; };
  let answer = null;
  const ctx = vm.createContext({
    window: { FlowsUI: Object.freeze({ kept: 1 }) },
    document: { createElement: el },
    fetch: async () => ({ ok: answer !== null, json: async () => answer }),
    Math, String, Number, Array, Object, Map, Promise, encodeURIComponent,
  });
  vm.runInContext(src, ctx);
  const A = ctx.window.FlowsUI.asset;
  ok(A && ctx.window.FlowsUI.kept === 1 && Object.isFrozen(ctx.window.FlowsUI) && Object.isFrozen(A), "THE PAGE HELPER adds FlowsUI.asset to the kernel it found and freezes both");
  for (let i = 0; i < 300; i++) {
    const t = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => "ABCDEFGHIJKLMNOPQRSTUVWXYZ.-0123456789"[Math.floor(rnd() * 38)]).join("");
    eq(A.monogram(t), LEAF.monogram(t), "the page's monogram is the leaf's, " + t);
    eq(A.tint(t), LEAF.tintOf(t), "the page's tint is the leaf's, " + t);
  }
  const early = A.mark("SYX101", { size: 40 });
  eq(early.dataset.state, "mono", "before the list arrives a mark is a monogram in a reserved box");
  eq(early.children[0].textContent, "SY", "of the ticker's first two letters");
  const payload = LEAF.buildNames({ at: NOW, session: SESSION, names: ["SYX101", "SYX102", "SYX103"],
    updates: new Map([["SYX101", { nm: "Larkspur <b>Tooling</b>", lg: 4242, d: TODAY }], ["SYX102", { nm: null, lg: 0, d: TODAY }]]) }).payload;
  answer = payload;
  const api = await A.load();
  ok(api === A && A.status() === "ok", "the list loads once and the helper says so");
  ok((await A.load()) === A, "a second load is the first");
  const ix = LEAF.namesIndex(payload);
  for (const t of ["SYX101", "SYX102", "SYX103", "SYX999"]) {
    eq(A.name(t), ix.has(t) ? ix.get(t).nm : null, "the page reads the list as the leaf does: name of " + t);
    eq(A.version(t), ix.has(t) ? ix.get(t).lg : 0, "and logo version of " + t);
    eq(A.has(t), ix.has(t) && ix.get(t).lg > 0, "and whether it has one, " + t);
  }
  eq(early.dataset.state, "img", "the mark made before the list arrived becomes the image when it does");
  eq(early.children[0].src, "/flows/logo?t=SYX101&v=4242", "asked from the site's own route with the list's version");
  ok(early.children[0].width === 40 && early.children[0].height === 40 && early.children[0].alt === "" && early.children[0].loading === "lazy", "at the size asked, decorative, lazy");
  eq(A.mark("SYX102").dataset.state, "mono", "a name with no logo keeps its monogram");
  eq(A.mark("not a ticker").dataset.t, "", "a mark for something that is not a ticker asks for nothing");
  eq(A.mark("not a ticker").children[0].textContent, "?", "and shows a question mark");
  ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), "the helper writes text and attributes, never markup");
  ok(!/localStorage|sessionStorage|indexedDB/.test(src), "and keeps nothing in the browser's storage");
}

{
  const resize = loadResize();
  ok(typeof resize === "function", "THE RESIZER LOADS from the pinned development tree (tests/node_modules)");
  const sharp = createRequire(path.join(ROOT, "tests/package.json"))("sharp");
  const wide = new Uint8Array(await sharp({ create: { width: 640, height: 320, channels: 4, background: { r: 30, g: 90, b: 200, alpha: 1 } } }).png().toBuffer());
  const out = await resize(wide);
  eq(out.type, "image/webp", "a logo is stored as WebP");
  eq(LEAF.sniffImage(out.bytes), "image/webp", "and the bytes are WebP");
  ok(out.w === LEAF.LOGO_EDGE_PX && out.h === LEAF.LOGO_EDGE_PX / 2, `a 640 x 320 image comes out ${out.w} x ${out.h}: the longest side is ${LEAF.LOGO_EDGE_PX} px and the shape is kept`);
  ok(LEAF.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: out.type, w: out.w, h: out.h, bytes: out.bytes }).ok, "inside the stored size");
  const small = await resize(PIXEL);
  ok(small.w === 1 && small.h === 1, "a small image is never enlarged");
  const drawn = await resize(SVG);
  ok(drawn.type === "image/webp" && LEAF.sniffImage(drawn.bytes) === "image/webp", "a drawing is stored as a picture, so no markup is ever served as a logo");
  let threw = false;
  try { await resize(TEXT); } catch { threw = true; }
  ok(threw, "text is not an image to the resizer either");
  eq(loadResize(new URL("file:///nonexistent/package.json")), null, "where the library is not installed the loader says so with null");
}

{
  const reply = (status, bytes, length) => async () => ({ ok: status === 200, status, headers: { get: (k) => (k === "content-length" && length !== undefined ? String(length) : null) }, arrayBuffer: async () => bytes.buffer });
  same(await fetchImage("https://img.example.com/a.png", 1000, reply(404, PIXEL)), { why: "http-404" }, "a missing image is its status");
  same(await fetchImage("https://img.example.com/a.png", 10, reply(200, PIXEL, 9999)), { why: "source-large" }, "an image that declares itself too large is not read");
  same(await fetchImage("https://img.example.com/a.png", 10, reply(200, PIXEL)), { why: "source-large" }, "nor kept when it turns out too large");
  const got = await fetchImage("https://img.example.com/a.png", 1000, reply(200, PIXEL));
  ok(got.bytes instanceof Uint8Array && got.bytes.length === PIXEL.length, "an image that answers is its bytes");
  const listed = await listLogos(async (kinds) => ({ keys: { "logo:SYX101": { sessionDate: SESSION }, "logo:SYX102": null }, kinds }));
  same([...listed.keys()], ["logo:SYX101", "logo:SYX102"], "the stored logos are listed by key");
  same([...(await listLogos(async () => ({ keys: null, failed: true }))).keys()], [], "and an unreadable listing is an empty one, so nothing is retired on it");
}

{
  clearTaint();
  const deps = fakeIdentityDeps();
  const published = [];
  const out = await LEG.runIdentity({ ...deps, publish: async (k, b) => { published.push([k, b]); }, retire: async () => ({ ok: true }) });
  ok(out.status === "read" && out.stored === 3 && out.named === 5, "the dry run's own world reads six invented names and stores three logos");
  ok(published.every(([, b]) => b.fixture === true), "and every payload it would publish is stamped as invented");
  clearTaint();
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts/flows-identity.mjs"), "--dry-run"], { cwd: ROOT, encoding: "utf8" });
  eq(run.status, 0, "the entry script's dry run exits 0: " + String(run.stderr).slice(0, 200));
  ok(/identity: 6 of 6 name\(s\) read/.test(run.stdout), "and prints the leg's line");
  const refused = spawnSync(process.execPath, [path.join(ROOT, "scripts/flows-identity.mjs")], { cwd: ROOT, encoding: "utf8", env: { PATH: process.env.PATH } });
  ok(refused.status === 1 && /missing required environment variables: UW_API_KEY, FLOWS_INGEST_TOKEN/.test(refused.stderr), "without its credentials the real run stops before any call");
}

const LEAF_PATH = "shared/flows-identity.js";
const LEAF_PLANTS = [
  ["plain http accepted", [["url.protocol !== \"https:\" || ", ""]]],
  ["credentials and ports accepted", [[" || url.username || url.password || url.port", ""]]],
  ["an address accepted as a host", [["  if (/^[\\d.]+$/.test(host) || host.includes(\":\") || host.startsWith(\"[\")) return null;\n", ""]]],
  ["a local name accepted", [["host === \"localhost\" || host.endsWith(\".local\") || host.endsWith(\".internal\") || host.endsWith(\".test\")", "false"]]],
  ["no ceiling on a stored logo", [["  if (bytes.length > LOGO_STORED_MAX_BYTES) return { ok: false, why: \"large\" };\n", ""]]],
  ["bytes stored under a type they are not", [["  if (!LOGO_TYPES.includes(type) || sniffImage(bytes) !== type) return { ok: false, why: \"type\" };\n", "  if (!SOURCE_TYPES.includes(type)) return { ok: false, why: \"type\" };\n"]]],
  ["another name's row served", [["row.v !== IDENTITY_VERSION || row.ticker !== ticker || ", "row.v !== IDENTITY_VERSION || "]]],
  ["bytes served under a type they are not", [[" || bytes.length !== row.n || sniffImage(bytes) !== row.type) return null;", " || bytes.length !== row.n) return null;"]]],
  ["a row's version never checked", [["  if (!isInt(row.ver) || row.ver !== logoVersion(bytes)) return null;\n", ""]]],
  ["a row's byte count never checked", [["bytes.length === 0 || bytes.length !== row.n || ", "bytes.length === 0 || "]]],
  ["the held name beats the new read", [["const e = updates.get(t) || prior.get(t) || null;", "const e = prior.get(t) || updates.get(t) || null;"]]],
  ["the oldest are read before the never read", [["[...fresh.sort(byAge), ...retry.sort(byAge), ...old.sort(byAge)]", "[...old.sort(byAge), ...retry.sort(byAge), ...fresh.sort(byAge)]"]]],
  ["a missing logo is never tried again", [["    else if (e.lg === 0 && today - e.d >= retryDays) retry.push([t, e.d]);\n", ""]]],
  ["a name is never refreshed", [["    else if (today - e.d >= refreshDays) old.push([t, e.d]);\n", ""]]],
  ["a properly cased name is recased", [["  if (/\\p{Ll}/u.test(name)) return name;\n", ""]]],
  ["unseen characters kept in a name", [[".replace(UNSEEN, \" \")", ""]]],
  ["angle brackets kept in a name", [[".replace(/[<>]/g, \" \")", ""]]],
  ["a name of any length", [["  if (text.length > NAME_MAX_CHARS) {", "  if (false) {"]]],
  ["any RIFF file is a picture", [["if (ascii(bytes, 0, \"RIFF\") && ascii(bytes, 8, \"WEBP\")) return \"image/webp\";", "if (ascii(bytes, 0, \"RIFF\")) return \"image/webp\";"]]],
  ["a page that mentions svg is a drawing", [["  if (/^<svg[\\s>]/i.test(text)) return \"image/svg+xml\";", "  if (/<svg[\\s>]/i.test(text)) return \"image/svg+xml\";"]]],
  ["base64 of any length decoded", [["typeof text !== \"string\" || text.length % 4 !== 0 || ", "typeof text !== \"string\" || "]]],
  ["a list over its budget published", [["  if (bytes > budgetBytes) return { ok: false, why: \"budget\", bytes };\n", ""]]],
  ["a list with no session published", [["  if (typeof session !== \"string\" || !DAY.test(session)) return { ok: false, why: \"session\", bytes: 0 };", ""]]],
  ["a version outside 31 bits", [["  return (h % 2147483646) + 1;", "  return h;"]]],
  ["small words capitalised mid-name", [["  if (SMALL_WORDS.has(bare) && !first) return lead + bare.toLowerCase() + poss + tail;\n", ""]]],
  ["fund houses lose their casing", [["  if (Object.hasOwn(HOUSE_CASING, bare)) return lead + HOUSE_CASING[bare] + poss + tail;\n", ""]]],
  ["short tickers-in-names lowered", [["  if (bare.length <= 3 && !PLAIN_SHORT.has(bare) && !SMALL_WORDS.has(bare) && !bare.includes(\"-\")) return lead + bare + poss + tail;\n", ""]]],
  ["an all-capitals profile name passed through", [["  if (fromProfile !== null) return { name: titleName(fromProfile), src: \"profile\" };", "  if (fromProfile !== null) return { name: fromProfile, src: \"profile\" };"]]],
  ["names that left stay in the list", [["  const list = tickersOf(names);\n  const nm = [], lg = [], d = [];", "  const list = tickersOf(names, [...prior.keys()]);\n  const nm = [], lg = [], d = [];"]]],
];
for (const [title, transforms] of LEAF_PLANTS) {
  const mod = await loadMutated(LEAF_PATH, transforms, { salt: ++planted });
  ok(leafBattery(mod).length > 0, "PLANTED WRONG BUILD in the leaf, " + title + ": a rule fails");
}

const LEG_PATH = "scripts/flows-legs/identity.mjs";
const LEG_PLANTS = [
  ["a failed fetch drops the stored logo", [["        if (entry.lg === 0 && old && old.lg > 0 && entry.logo !== \"none\") entry.lg = old.lg;\n", ""]]],
  ["a withdrawn logo is kept", [["old.lg > 0 && entry.logo !== \"none\") entry.lg = old.lg;", "old.lg > 0) entry.lg = old.lg;"]]],
  ["a refusal to publish invented data is swallowed", [["      } catch (error) {\n        if (error && error.fixtureLeak) throw error;\n        out.failed++;", "      } catch (error) {\n        out.failed++;"]]],
  ["the deadline is ignored", [["if (expired() || budget.calls + IDENTITY_CALLS_PER_NAME > IDENTITY_MAX_CALLS) { out.late++; continue; }", "if (budget.calls + IDENTITY_CALLS_PER_NAME > IDENTITY_MAX_CALLS) { out.late++; continue; }"]]],
  ["any address is fetched", [["  const url = logoUrlOk(field(info, \"logo\"));", "  const url = field(info, \"logo\");"]]],
  ["what is not an image goes to the store", [["  if (kind === null || !SOURCE_TYPES.includes(kind)) return { why: \"not-image\" };\n", ""]]],
  ["live names' logos are retired", [["key.startsWith(LOGO_KIND + \":\") && !wanted.has(key)", "key.startsWith(LOGO_KIND + \":\")"]]],
  ["other products are retired", [["key.startsWith(LOGO_KIND + \":\") && !wanted.has(key)", "!wanted.has(key)"]]],
  ["the list is never published", [["    await publish(NAMES_KEY, built.payload);\n", ""]]],
  ["roster names are left out", [["const names = tickersOf(isObj(universe) ? universe.t : [], rosterNames(roster));", "const names = tickersOf(isObj(universe) ? universe.t : []);"]]],
  ["a held name is read anyway", [[": dueNames({ names, index: prior, today, cap });", ": { due: names.slice(0, Math.max(0, cap)), waiting: 0, never: 0 };"]]],
  ["the cap is ignored", [[": dueNames({ names, index: prior, today, cap });", ": dueNames({ names, index: prior, today });"]]],
  ["a resizer's output is trusted as the source's type", [["    return { bytes: out.bytes, type: out.type, w: out.w, h: out.h };", "    return { bytes: out.bytes, type: \"image/png\", w: out.w, h: out.h };"]]],
  ["a source over the limit is resized anyway", [["  if (got.bytes.length > LOGO_SOURCE_MAX_BYTES) return { why: \"source-large\" };\n", ""]]],
  ["a failed profile read fails the name", [["  try { profile = await uw(pathFor(\"profile\", { ticker })); } catch (error) { if (error && error.fixtureLeak) throw error; profile = null; }", "  profile = await uw(pathFor(\"profile\", { ticker }));"]]],
  ["an unreadable universe still runs", [["  if (!names.length) return { status: \"failed\", why: \"the stored universe could not be read\" };\n", ""]]],
  ["the read day is not recorded", [["const entry = { nm: name, src, lg: 0, d: epochDay(now()), logo: \"none\" };", "const entry = { nm: name, src, lg: 0, d: 0, logo: \"none\" };"]]],
];
for (const [title, transforms] of LEG_PLANTS) {
  const mod = await loadMutated(LEG_PATH, transforms, { salt: ++planted });
  let failed;
  try { failed = (await legBattery(mod, LEAF)).length > 0; } catch { failed = true; }
  ok(failed, "PLANTED WRONG BUILD in the leg, " + title + ": a rule fails");
}

{
  const yml = readFileSync(path.join(ROOT, ".github/workflows/flows-identity.yml"), "utf8");
  ok(/cron: "40 9 \* \* 0"/.test(yml) && /workflow_dispatch:/.test(yml), "THE WORKFLOW runs weekly and on request");
  ok(/concurrency:\n {2}group: flows-identity\n {2}cancel-in-progress: false/.test(yml), "one run at a time, and a waiting one is never cancelled");
  ok(/^permissions:\n {2}contents: read$/m.test(yml) && !/write/.test(yml), "it holds a read-only token");
  ok(/run: node scripts\/flows-identity\.mjs --dry-run/.test(yml), "it proves itself on fixtures before it reads");
  ok(/working-directory: tests\n\s+run: npm ci --no-audit --no-fund/.test(yml), "the image library comes from the pinned lockfile, not from a version typed in the workflow");
  ok(yml.indexOf("npm ci") < yml.indexOf("UW_API_KEY"), "and is installed in a step that holds no credential");
  ok(!/uses: [^\n]*@v\d/.test(yml) && (yml.match(/uses: [^\n]*@[0-9a-f]{40}/g) || []).length === 2, "every action is pinned to a commit");
  ok(/timeout-minutes: 70/.test(yml), "bounded at 70 minutes");
  const nightly = readFileSync(path.join(ROOT, ".github/workflows/flows-pipeline.yml"), "utf8");
  ok(/for wf in [^;]*flows-identity\.yml[^;]*; do/.test(nightly), "and the weekly keepalive keeps its schedule enabled");
}

console.log(`✓ flows-identity: ${checks} assertions, ${planted} planted wrong builds each failed — names and logos for every asset: a name rule that recases an all-capitals name and leaves a proper one alone, images known by their first bytes and never by what a server calls them, a logo stored only from an https address under 20 KiB as the type its bytes are, a list that drops a name that left and keeps a held one, and a leg that keeps last week's logo when tonight's fetch fails`);
