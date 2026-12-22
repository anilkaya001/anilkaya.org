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
import { fetchImage, loadResize, listLogos, svgDensity } from "../scripts/flows-identity.mjs";
import * as FRAMING from "../scripts/flows-legs/logo-frame.mjs";
import { LOGO_SOURCES, LOGO_SOURCE_WHY, logoSourceOf } from "../scripts/flows-legs/logo-sources.mjs";
import { VENDOR_BASE_DEFAULT } from "../shared/flows-vendor-core.js";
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
const AVIF_MAJOR = pad(bytesOf(0, 0, 0, 28, "ftypavif", 0, 0, 0, 0, "avifmif1miaf"), 64);
const AVIF_COMPAT = pad(bytesOf(0, 0, 0, 28, "ftypmif1", 0, 0, 0, 0, "mif1avismiaf"), 64);
const AVIF_MINOR_ONLY = pad(bytesOf(0, 0, 0, 24, "ftypmif1", "avif", "mif1miaf"), 64);
const MP4 = pad(bytesOf(0, 0, 0, 24, "ftypmp42", 0, 0, 0, 0, "isommp42"), 64);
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
  rule("sniff: an AVIF file by its major or compatible brand", () => L.sniffImage(AVIF_MAJOR) === "image/avif" && L.sniffImage(AVIF_COMPAT) === "image/avif" && L.SOURCE_TYPES.includes("image/avif") && !L.LOGO_TYPES.includes("image/avif"));
  rule("sniff: an ISO media file that is not AVIF, and AVIF named only in the minor version, are not images", () => L.sniffImage(MP4) === null && L.sniffImage(AVIF_MINOR_ONLY) === null);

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
  rule("names: counts are the payload's own", () => same2(built.payload.counts, { named: 2, logos: 2, framed: 0, unnamed: 1, unread: 1 }));
  rule("names: the door's fields", () => built.payload.v === 1 && built.payload.status === "ok" && built.payload.sessionDate === SESSION && built.payload.generatedAt === new Date(NOW).toISOString());
  rule("names: over the budget is refused, never cut", () => L.buildNames({ at: NOW, session: SESSION, names: ["SYX101"], prior, budgetBytes: 40 }).ok === false && L.buildNames({ at: NOW, session: SESSION, names: ["SYX101"], prior, budgetBytes: 40 }).why === "budget");
  rule("names: no session, no payload", () => L.buildNames({ at: NOW, session: null, names: ["SYX101"], prior }).ok === false);
  rule("names: read back as written", () => { const ix = L.namesIndex(built.payload); return ix.size === 3 && same2(ix.get("SYX102"), { nm: "Brindle & Oake", lg: 22, d: TODAY, fr: 0 }) && same2(ix.get("SYX103"), { nm: null, lg: 0, d: 0, fr: 0 }); });
  {
    const framed = L.buildNames({ at: NOW, session: SESSION, names: ["SYX101", "SYX102", "SYX103"], updates: new Map([["SYX101", { nm: "A", lg: 7, d: TODAY, fr: 1 }], ["SYX102", { nm: "B", lg: 8, d: TODAY, fr: 0 }], ["SYX103", { nm: "C", lg: 0, d: TODAY, fr: 1 }]]) }).payload;
    rule("names: a framed logo is flagged in the list, one flag a name", () => same2(framed.fr, [1, 0, 0]) && framed.fr.length === framed.t.length && framed.counts.framed === 1);
    rule("names: a name with no logo is never flagged framed", () => framed.fr[2] === 0 && L.namesIndex(framed).get("SYX103").fr === 0);
    rule("names: the flag reads back", () => { const ix = L.namesIndex(framed); return ix.get("SYX101").fr === 1 && ix.get("SYX102").fr === 0; });
    rule("names: a list written before the flag, or with a ragged flag, reads as unframed", () => {
      const old = { ...framed }; delete old.fr;
      return [...L.namesIndex(old).values()].every((e) => e.fr === 0) && [...L.namesIndex({ ...framed, fr: [1] }).values()].every((e) => e.fr === 0) && L.namesIndex(old).get("SYX101").lg === 7;
    });
    rule("names: only the number one flags a frame", () => L.namesIndex({ ...framed, fr: ["1", true, 1] }).get("SYX101").fr === 0);
  }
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

function frameBattery(F) {
  const bad = [];
  const rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch { pass = false; } if (!pass) bad.push(name); };
  const raster = (w, h, paint) => {
    const d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = paint(x, y); const i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3]; }
    return d;
  };
  const inRect = (x, y, x0, y0, w, h) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
  const CLEAR = [0, 0, 0, 0], INK = [20, 22, 30, 255], LIGHT = [250, 250, 245, 255], PURPLE = [90, 40, 200, 255];
  const M = F.FRAME.margin, WM = F.FRAME.wideMargin;
  const sideFor = (long, m) => Math.max(long, Math.ceil(long / (1 - 2 * m)));

  const dark = F.logoFrame(raster(100, 50, (x, y) => (inRect(x, y, 30, 10, 40, 30) ? INK : CLEAR)), 100, 50);
  rule("frame: a dark mark on a clear ground is boxed to its ink", () => dark.kind === "clear" && same2(dark.box, [30, 10, 40, 30]));
  rule("frame: and set on a white tile", () => same2(dark.tile, [255, 255, 255]));
  rule("frame: in a square with the stated margin on its long side", () => dark.side === sideFor(40, M) && same2(dark.offset, [Math.floor((dark.side - 40) / 2), Math.floor((dark.side - 30) / 2)]));
  const light = F.logoFrame(raster(100, 50, (x, y) => (inRect(x, y, 30, 10, 40, 30) ? LIGHT : CLEAR)), 100, 50);
  rule("frame: a light mark on a clear ground is set on the dark tile", () => light.kind === "clear" && same2(light.tile, [...F.FRAME.dark]));
  const half = F.logoFrame(raster(100, 50, (x, y) => (inRect(x, y, 30, 10, 20, 30) ? LIGHT : inRect(x, y, 50, 10, 20, 30) ? INK : CLEAR)), 100, 50);
  rule("frame: a mark half light and half dark by its ink goes on the dark tile, at the line", () => Math.abs(half.light - 0.5) < 1e-9 && same2(half.tile, [...F.FRAME.dark]));
  const mostlyDark = F.logoFrame(raster(100, 50, (x, y) => (inRect(x, y, 30, 10, 19, 30) ? LIGHT : inRect(x, y, 49, 10, 21, 30) ? INK : CLEAR)), 100, 50);
  rule("frame: and just under the line on the white one", () => mostlyDark.light < 0.5 && same2(mostlyDark.tile, [255, 255, 255]));
  const flat = F.logoFrame(raster(80, 80, (x, y) => (inRect(x, y, 20, 25, 40, 30) ? LIGHT : PURPLE)), 80, 80);
  rule("frame: a mark on a flat ground is boxed to what differs from the ground", () => flat.kind === "flat" && same2(flat.box, [20, 25, 40, 30]));
  rule("frame: and keeps its own ground as the tile", () => same2(flat.tile, [90, 40, 200]));
  const rounded = F.logoFrame(raster(64, 64, (x, y) => { const cx = Math.min(x, 63 - x), cy = Math.min(y, 63 - y); if (cx + cy < 5) return CLEAR; return inRect(x, y, 22, 22, 20, 20) ? LIGHT : PURPLE; }), 64, 64);
  rule("frame: a tile with clear corners is a flat ground, not a clear one", () => rounded.kind === "flat" && same2(rounded.tile, [90, 40, 200]) && same2(rounded.box, [22, 22, 20, 20]));
  const touching = F.logoFrame(raster(40, 40, (x, y) => (x < 12 ? INK : CLEAR)), 40, 40);
  rule("frame: a mark that touches the edge is still on a clear ground when a third of the edge is clear", () => touching.kind === "clear" && same2(touching.box, [0, 0, 12, 40]));
  let s = 99;
  const noise = () => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * 256); };
  const photo = F.logoFrame(raster(60, 40, () => [noise(), noise(), noise(), 255]), 60, 40);
  rule("frame: a picture with no ground is cropped to its centred square", () => photo.kind === "busy" && same2(photo.box, [10, 0, 40, 40]) && photo.side === 40 && same2(photo.offset, [0, 0]) && photo.tile.length === 3);
  const wide = F.logoFrame(raster(320, 60, (x, y) => (inRect(x, y, 10, 10, 300, 40) ? INK : CLEAR)), 320, 60);
  rule("frame: a wide wordmark takes the narrow margin", () => wide.side === sideFor(300, WM) && wide.side < sideFor(300, M));
  const square = F.logoFrame(raster(60, 60, (x, y) => (inRect(x, y, 10, 10, 40, 40) ? INK : CLEAR)), 60, 60);
  rule("frame: the margin leaves the mark inside the box's own corner curve", () => { const m = (square.offset[0]) / square.side; return m >= 0.1 && m <= 0.12; });
  rule("frame: nothing on the ground is blank, never a stored square", () => F.logoFrame(raster(40, 40, () => CLEAR), 40, 40).kind === "blank" && F.logoFrame(raster(40, 40, () => PURPLE), 40, 40).kind === "blank");
  rule("frame: a source under the smallest edge is too small", () => F.logoFrame(raster(15, 15, () => INK), 15, 15).kind === "small" && F.logoFrame(raster(16, 16, (x) => (x < 8 ? INK : CLEAR)), 16, 16).kind === "clear");
  rule("frame: not a raster is null", () => F.logoFrame([1, 2, 3, 4], 1, 1) === null && F.logoFrame(new Uint8Array(12), 2, 2) === null && F.logoFrame(new Uint8Array(16), 0, 4) === null);
  rule("frame: contrast against white", () => Math.abs(F.contrastWithWhite(255, 255, 255) - 1) < 1e-9 && Math.abs(F.contrastWithWhite(0, 0, 0) - 21) < 1e-9 && Math.abs(F.luminance(255, 255, 255) - 1) < 1e-9);
  rule("frame: a faint fringe on a flat ground is not ink", () => { const f = F.logoFrame(raster(50, 50, (x, y) => (inRect(x, y, 15, 15, 20, 20) ? LIGHT : x === 2 ? [100, 50, 205, 255] : PURPLE)), 50, 50); return f.kind === "flat" && same2(f.box, [15, 15, 20, 20]); });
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
  {
    const sources = { SYX101: Object.freeze({ url: "https://own.example.com/a.png", why: "wrong" }), SYX103: Object.freeze({ url: "https://own.example.com/c.png", why: "missing" }) };
    const w = world({ resize: async () => ({ bytes: WEBP, type: "image/webp", w: 128, h: 128, framed: true }) });
    const out = await G.runIdentity({ ...w.deps, sources });
    const ix = L.namesIndex(lastNames(w));
    await rule("leg: the site's own source replaces the feed's logo for its name", async () => w.fetched.includes("https://own.example.com/a.png") && !w.fetched.includes("https://img.example.com/a.png") && ix.get("SYX101").lg > 0);
    await rule("leg: and gives a logo to a name the feed has none for", async () => w.fetched.includes("https://own.example.com/c.png") && ix.get("SYX103").lg > 0);
    await rule("leg: every other name keeps the feed's address", async () => w.fetched.includes("https://img.example.com/b.png") && w.fetched.includes("https://img.example.com/f.png"));
    await rule("leg: a framed logo is flagged in the list and counted", async () => ix.get("SYX101").fr === 1 && ix.get("SYX102").fr === 1 && out.framed === 4 && lastNames(w).counts.framed === 4 && /4 framed to fill their box/.test(G.identitySaid(out)));
    await rule("leg: the own sources are counted apart", async () => same2(out.own, { stored: 2 }) && /the site's own sources stored 2/.test(G.identitySaid(out)));
  }
  {
    const sources = { SYX101: Object.freeze({ url: "https://own.example.com/a.png", why: "wrong" }), SYX103: Object.freeze({ url: "https://own.example.com/c.png", why: "missing" }) };
    const held = L.buildNames({ at: NOW - 40 * 86400000, session: SESSION, names: ["SYX101", "SYX102", "SYX103"],
      updates: new Map([["SYX101", { nm: "Larkspur", lg: 77, d: TODAY - 40, fr: 1 }], ["SYX102", { nm: "Brindle", lg: 66, d: TODAY - 40, fr: 1 }], ["SYX103", { nm: "Pellam", lg: 88, d: TODAY - 40, fr: 1 }]]) }).payload;
    const w = world({
      readUniverse: async () => ({ sessionDate: SESSION, t: ["SYX101", "SYX102", "SYX103"] }), readRoster: async () => null, readNames: async () => held,
      fetchImage: async () => { throw new Error("socket closed"); },
    });
    await G.runIdentity({ ...w.deps, sources });
    const ix = L.namesIndex(lastNames(w));
    await rule("leg: a logo known to be wrong is dropped when its own source cannot be read, never kept", async () => ix.get("SYX101").lg === 0 && ix.get("SYX101").fr === 0);
    await rule("leg: a missing logo's own source that fails keeps the one it gave before, with its frame", async () => ix.get("SYX103").lg === 88 && ix.get("SYX103").fr === 1);
    await rule("leg: a feed logo that fails keeps the stored one with its frame", async () => ix.get("SYX102").lg === 66 && ix.get("SYX102").fr === 1);
  }
  {
    const w = world({ resize: async () => ({ bytes: WEBP, type: "image/webp", w: 128, h: 128 }) });
    await G.runIdentity(w.deps);
    await rule("leg: a logo the resizer did not frame is not flagged", async () => [...L.namesIndex(lastNames(w)).values()].every((e) => e.fr === 0));
    const blank = world({ resize: async () => ({ why: "blank" }) });
    const out = await G.runIdentity(blank.deps);
    await rule("leg: a resizer's named refusal is that name's reason", async () => out.logo.blank === 3 && out.stored === 0);
    const odd = world({ resize: async () => ({ why: "<b>no</b>" }) });
    const oddOut = await G.runIdentity(odd.deps);
    await rule("leg: and an unnamed or strange one is the resizer's", async () => oddOut.logo.resize === 3 && !("<b>no</b>" in oddOut.logo));
  }
  return bad;
}

same(leafBattery(LEAF), [], "the leaf passes every rule");
same(frameBattery(FRAMING), [], "the framing passes every rule");
same(await legBattery(LEG, LEAF), [], "the leg passes every rule");

{
  const src = readFileSync(path.join(ROOT, "assets/js/flows-asset.js"), "utf8");
  const made = [];
  const el = () => {
    const e = {
      dataset: {}, style: { setProperty() {} }, className: "", children: [], parentNode: null, on: {}, complete: false, naturalWidth: 0,
      setAttribute() {}, addEventListener(type, fn) { e.on[type] = fn; }, decode: async () => {},
      remove() { if (e.parentNode) e.parentNode.children = e.parentNode.children.filter((c) => c !== e); e.parentNode = null; },
      replaceChildren(...c) { for (const o of e.children) o.parentNode = null; e.children = c; for (const o of c) o.parentNode = e; },
    };
    made.push(e);
    return e;
  };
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
  const logo = early.children.find((c) => c.src);
  eq(logo && logo.src, "/flows/logo?t=SYX101&v=4242", "asked from the site's own route with the list's version");
  ok(logo.width === 40 && logo.height === 40 && logo.alt === "" && logo.loading === "lazy", "at the size asked, decorative, lazy");
  same([early.children.length, early.children[0].textContent, early.dataset.wait], [2, "SY", "1"], "THE LETTERS STAY under a logo until it can be drawn, so the box is never empty");
  logo.on.load();
  await new Promise((r) => setImmediate(r));
  same([early.children.length, early.children[0] === logo, early.dataset.wait], [1, true, undefined], "and leave once it is decoded");
  const lost = A.mark("SYX101", { size: 24 });
  lost.children.find((c) => c.src).on.error();
  same([lost.dataset.state, lost.children.length, lost.children[0].textContent, lost.dataset.wait], ["mono", 1, "SY", undefined], "a logo that cannot be loaded leaves the letters alone in the box");
  eq(A.mark("SYX102").dataset.state, "mono", "a name with no logo keeps its monogram");
  eq(A.mark("not a ticker").dataset.t, "", "a mark for something that is not a ticker asks for nothing");
  eq(A.mark("not a ticker").children[0].textContent, "?", "and shows a question mark");
  ok(!/innerHTML|insertAdjacentHTML|outerHTML/.test(src), "the helper writes text and attributes, never markup");
  ok(!/localStorage|sessionStorage|indexedDB/.test(src), "and keeps nothing in the browser's storage");
  eq(early.dataset.fit, undefined, "a logo the list does not flag as framed keeps the padded tile");
}

{
  const src = readFileSync(path.join(ROOT, "assets/js/flows-asset.js"), "utf8");
  const el = () => { const e = { dataset: {}, style: { setProperty() {} }, className: "", children: [], setAttribute() {}, addEventListener() {}, replaceChildren(...c) { e.children = c; } }; return e; };
  const framedList = LEAF.buildNames({ at: NOW, session: SESSION, names: ["SYX101", "SYX102", "SYX103"],
    updates: new Map([["SYX101", { nm: "Larkspur", lg: 4242, d: TODAY, fr: 1 }], ["SYX102", { nm: "Brindle", lg: 77, d: TODAY, fr: 0 }], ["SYX103", { nm: "Pellam", lg: 0, d: TODAY, fr: 1 }]]) }).payload;
  const boot = (answer) => {
    const ctx = vm.createContext({ window: { FlowsUI: Object.freeze({}) }, document: { createElement: el }, fetch: async () => ({ ok: true, json: async () => answer }), Math, String, Number, Array, Object, Map, Promise, encodeURIComponent });
    vm.runInContext(src, ctx);
    return ctx.window.FlowsUI.asset;
  };
  const A = boot(framedList);
  const before = A.mark("SYX101", { size: 24 });
  await A.load();
  ok(A.framed("SYX101") === true && A.framed("SYX102") === false && A.framed("SYX103") === false && A.framed("SYX999") === false, "THE PAGE READS THE FRAMED FLAG as the leaf does, and never for a name with no logo");
  eq(before.dataset.fit, "full", "a framed logo fills its box: the mark made before the list arrived is drawn full-bleed when it does");
  eq(A.mark("SYX102").dataset.fit, undefined, "an unframed logo keeps the padded tile until the pipeline frames it");
  eq(A.mark("SYX103").dataset.state, "mono", "and a name with no logo keeps its monogram, never a framed box");
  const old = { ...framedList };
  delete old.fr;
  const B = boot(old);
  await B.load();
  ok(B.framed("SYX101") === false && B.mark("SYX101").dataset.fit === undefined, "a list written before the flag draws every logo as it did");
  const C = boot({ ...framedList, fr: [1] });
  await C.load();
  ok(C.framed("SYX101") === false, "and a ragged flag list is read as no flags");
}

{
  const resize = loadResize();
  ok(typeof resize === "function", "THE RESIZER LOADS from the pinned development tree (tests/node_modules)");
  const sharp = createRequire(path.join(ROOT, "tests/package.json"))("sharp");
  const E = LEAF.LOGO_EDGE_PX;
  const pixels = async (bytes) => (await sharp(Buffer.from(bytes)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }));
  const at = (px, x, y) => { const i = (y * px.info.width + x) * 4; return [px.data[i], px.data[i + 1], px.data[i + 2], px.data[i + 3]]; };
  const near = (a, b, d = 6) => a.slice(0, 3).every((v, k) => Math.abs(v - b[k]) <= d);
  const svgOf = (body, w, h) => new Uint8Array(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`));
  const darkMark = svgOf('<rect x="30" y="20" width="240" height="40" fill="#141820"/>', 300, 80);
  const out = await resize(new Uint8Array(await sharp(Buffer.from(darkMark)).png().toBuffer()), "image/png");
  eq(out.type, "image/webp", "a logo is stored as WebP");
  eq(LEAF.sniffImage(out.bytes), "image/webp", "and the bytes are WebP");
  ok(out.w === E && out.h === E && out.framed === true && out.kind === "clear", `a wide dark mark on a clear ground comes out ${out.w} x ${out.h}, framed: every logo is a square that fills its box`);
  const px = await pixels(out.bytes);
  ok(near(at(px, 1, 1), [255, 255, 255]) && near(at(px, E - 2, E - 2), [255, 255, 255]) && at(px, 1, 1)[3] === 255, "on an opaque white tile to its corners");
  ok(near(at(px, E / 2, E / 2), [20, 24, 32], 12), "with the mark at its centre");
  const across = [];
  for (let x = 0; x < E; x++) if (!near(at(px, x, E / 2), [255, 255, 255], 40)) across.push(x);
  ok(across.length && across[0] >= Math.floor(E * FRAMING.FRAME.wideMargin) - 2 && across[0] <= Math.ceil(E * FRAMING.FRAME.wideMargin) + 2 && E - 1 - across[across.length - 1] <= Math.ceil(E * FRAMING.FRAME.wideMargin) + 2,
    `and the mark spans the box less the wide margin on each side (ink from ${across[0]} to ${across[across.length - 1]} of ${E})`);
  ok(LEAF.logoRow({ ticker: "SYX101", at: NOW, session: SESSION, type: out.type, w: out.w, h: out.h, bytes: out.bytes }).ok, "inside the stored size");
  const whiteMark = await resize(new Uint8Array(await sharp(Buffer.from(svgOf('<circle cx="40" cy="40" r="30" fill="#fbfbf6"/>', 80, 80))).png().toBuffer()), "image/png");
  ok(near(at(await pixels(whiteMark.bytes), 1, 1), [...FRAMING.FRAME.dark]), "a white mark on a clear ground is set on the dark tile, so it is never white on white");
  const tile = await resize(new Uint8Array(await sharp(Buffer.from(svgOf('<rect width="120" height="120" fill="#5a28c8"/><rect x="40" y="30" width="30" height="60" fill="#fff"/>', 120, 120))).png().toBuffer()), "image/png");
  const tpx = await pixels(tile.bytes);
  ok(tile.kind === "flat" && near(at(tpx, 1, 1), [90, 40, 200]) && near(at(tpx, E / 2, E / 2), [255, 255, 255], 20), "a mark on its own flat ground keeps that ground to the box's edge");
  const photo = new Uint8Array(await sharp({ create: { width: 90, height: 60, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 60 } } }).png().toBuffer());
  const shot = await resize(photo, "image/png");
  ok(shot.kind === "busy" && shot.w === E && shot.h === E, "a picture with no ground is cropped to its centred square and fills the box");
  const drawn = await resize(svgOf('<circle cx="4" cy="4" r="3" fill="#c81e1e"/>', 8, 8), "image/svg+xml");
  ok(drawn.type === "image/webp" && LEAF.sniffImage(drawn.bytes) === "image/webp" && drawn.w === E, "a drawing is stored as a picture, so no markup is ever served as a logo");
  ok(svgDensity(8, 8) > 72 * 32 && svgDensity(1024, 512) === 72 && svgDensity(0, 0) === 72, "and a small drawing is drawn large before it is read, never upscaled from a few pixels");
  const avif = new Uint8Array(await sharp(Buffer.from(darkMark)).avif().toBuffer());
  eq(LEAF.sniffImage(avif), "image/avif", "an AVIF image is known by its bytes");
  ok((await resize(avif, "image/avif")).framed === true, "and framed like any other");
  same(await resize(PIXEL, "image/png"), { why: "small" }, "a source under 16 px is too small to be a logo and says so");
  same(await resize(new Uint8Array(await sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()), "image/png"), { why: "blank" }, "and a blank one is blank, never a stored square");
  let threw = false;
  try { await resize(TEXT); } catch { threw = true; }
  ok(threw, "text is not an image to the resizer either");
  eq(loadResize(new URL("file:///nonexistent/package.json")), null, "where the library is not installed the loader says so with null");
}

{
  const keys = Object.keys(LOGO_SOURCES);
  ok(keys.length >= 54 && keys.every((t) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(t)), `THE SITE'S OWN LOGO SOURCES: ${keys.length} names, each a ticker`);
  same(keys, keys.slice().sort(), "listed in order, so a change is one reviewed line");
  ok(Object.isFrozen(LOGO_SOURCES) && keys.every((t) => Object.isFrozen(LOGO_SOURCES[t])), "and frozen");
  ok(keys.every((t) => LEAF.logoUrlOk(LOGO_SOURCES[t].url) === new URL(LOGO_SOURCES[t].url).href), "every source is an https address the leg would fetch");
  ok(keys.every((t) => LOGO_SOURCE_WHY.includes(LOGO_SOURCES[t].why)), "and says whether it replaces a wrong logo or gives a missing one");
  eq(new Set(keys.map((t) => LOGO_SOURCES[t].url)).size, keys.length, "no two names share a source");
  const feed = new URL(VENDOR_BASE_DEFAULT).hostname.split(".").slice(-2).join(".");
  ok(keys.every((t) => !new URL(LOGO_SOURCES[t].url).hostname.endsWith(feed)), "no source is the feed's own host");
  ok(keys.every((t) => !/^SY[A-Z]\d{3}$|^GONE\d$/.test(t)), "and none is a fixture name");
  ok(logoSourceOf("BNY") === LOGO_SOURCES.BNY && logoSourceOf("SYX101") === null && logoSourceOf("__proto__") === null && logoSourceOf(null) === null, "a lookup finds only a listed name");
  ok(keys.filter((t) => LOGO_SOURCES[t].why === "wrong").length >= 24 && keys.filter((t) => LOGO_SOURCES[t].why === "missing").length >= 30, "the audits of 2026-12-07 and 2026-12-08: 24 logos replaced and 30 given");
  same(["AMD", "CDNS", "CHTR", "DHT", "HL", "JPM", "MAR", "NEXT", "RF", "WYNN", "XYZ"].map((t) => LOGO_SOURCES[t] && LOGO_SOURCES[t].why), Array(11).fill("wrong"), "the eleven replaced on 2026-12-08: photographs, a banner, clipped wordmarks, a project's mark and a loyalty brand where the company's own mark belongs");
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
  ["names that left stay in the list", [["  const list = tickersOf(names);\n  const nm = [], lg = [], d = [], fr = [];", "  const list = tickersOf(names, [...prior.keys()]);\n  const nm = [], lg = [], d = [], fr = [];"]]],
  ["a name with no logo flagged framed", [["    fr.push(ver && e.fr === 1 ? 1 : 0);", "    fr.push(e && e.fr === 1 ? 1 : 0);"]]],
  ["a ragged frame list trusted", [["Array.isArray(payload.fr) && payload.fr.length === t.length ? payload.fr : null", "Array.isArray(payload.fr) ? payload.fr : null"]]],
  ["any truthy frame flag read as framed", [["fr !== null && fr[i] === 1 ? 1 : 0", "fr !== null && fr[i] ? 1 : 0"]]],
  ["AVIF not known", [["for (let at = 8; at + 4 <= end; at += 4) if (at !== 12 && (ascii(bytes, at, \"avif\") || ascii(bytes, at, \"avis\"))) return \"image/avif\";", "for (let at = 8; at + 4 <= end; at += 4) if (false) return \"image/avif\";"]]],
  ["AVIF read from the minor version", [["if (at !== 12 && (ascii(bytes, at, \"avif\")", "if ((ascii(bytes, at, \"avif\")"]]],
  ["any ISO media file is a picture", [["    return null;\n  }\n", "    return \"image/avif\";\n  }\n"]]],
];
for (const [title, transforms] of LEAF_PLANTS) {
  const mod = await loadMutated(LEAF_PATH, transforms, { salt: ++planted });
  ok(leafBattery(mod).length > 0, "PLANTED WRONG BUILD in the leaf, " + title + ": a rule fails");
}

const LEG_PATH = "scripts/flows-legs/identity.mjs";
const LEG_PLANTS = [
  ["a failed fetch drops the stored logo", [["        if (entry.lg === 0 && old && old.lg > 0 && entry.logo !== \"none\" && !entry.drop) { entry.lg = old.lg; entry.fr = old.fr === 1 ? 1 : 0; }\n", ""]]],
  ["a withdrawn logo is kept", [["old.lg > 0 && entry.logo !== \"none\" && !entry.drop) {", "old.lg > 0 && !entry.drop) {"]]],
  ["a logo known to be wrong is kept when its source fails", [["old.lg > 0 && entry.logo !== \"none\" && !entry.drop) {", "old.lg > 0 && entry.logo !== \"none\") {"]]],
  ["a kept logo loses its frame", [["entry.lg = old.lg; entry.fr = old.fr === 1 ? 1 : 0; }", "entry.lg = old.lg; entry.fr = 0; }"]]],
  ["the site's own sources ignored", [["  const own = logoSourceOf(ticker, sources);", "  const own = null;"]]],
  ["a wrong source never drops", [["entry.drop = own.why === \"wrong\";", "entry.drop = false;"]]],
  ["a framed logo not flagged", [["  entry.fr = got.framed ? 1 : 0;", "  entry.fr = 0;"]]],
  ["every logo flagged framed", [["  entry.fr = got.framed ? 1 : 0;", "  entry.fr = 1;"]]],
  ["a resizer's refusal hidden", [["{ why: out && typeof out.why === \"string\" && /^[a-z-]{1,24}$/.test(out.why) ? out.why : \"resize\" }", "{ why: \"resize\" }"]]],
  ["a resizer's reason taken as it comes", [["{ why: out && typeof out.why === \"string\" && /^[a-z-]{1,24}$/.test(out.why) ? out.why : \"resize\" }", "{ why: out && out.why ? out.why : \"resize\" }"]]],
  ["a refusal to publish invented data is swallowed", [["      } catch (error) {\n        if (error && error.fixtureLeak) throw error;\n        out.failed++;", "      } catch (error) {\n        out.failed++;"]]],
  ["the deadline is ignored", [["if (expired() || budget.calls + IDENTITY_CALLS_PER_NAME > IDENTITY_MAX_CALLS) { out.late++; continue; }", "if (budget.calls + IDENTITY_CALLS_PER_NAME > IDENTITY_MAX_CALLS) { out.late++; continue; }"]]],
  ["any address is fetched", [["own ? logoUrlOk(own.url) : logoUrlOk(field(info, \"logo\"))", "own ? own.url : field(info, \"logo\")"]]],
  ["what is not an image goes to the store", [["  if (kind === null || !SOURCE_TYPES.includes(kind)) return { why: \"not-image\" };\n", ""]]],
  ["live names' logos are retired", [["key.startsWith(LOGO_KIND + \":\") && !wanted.has(key)", "key.startsWith(LOGO_KIND + \":\")"]]],
  ["other products are retired", [["key.startsWith(LOGO_KIND + \":\") && !wanted.has(key)", "!wanted.has(key)"]]],
  ["the list is never published", [["    await publish(NAMES_KEY, built.payload);\n", ""]]],
  ["roster names are left out", [["const names = tickersOf(isObj(universe) ? universe.t : [], rosterNames(roster));", "const names = tickersOf(isObj(universe) ? universe.t : []);"]]],
  ["a held name is read anyway", [[": dueNames({ names, index: prior, today, cap });", ": { due: names.slice(0, Math.max(0, cap)), waiting: 0, never: 0 };"]]],
  ["the cap is ignored", [[": dueNames({ names, index: prior, today, cap });", ": dueNames({ names, index: prior, today });"]]],
  ["a resizer's output is trusted as the source's type", [["    return { bytes: out.bytes, type: out.type, w: out.w, h: out.h, framed: out.framed === true };", "    return { bytes: out.bytes, type: \"image/png\", w: out.w, h: out.h, framed: out.framed === true };"]]],
  ["a source over the limit is resized anyway", [["  if (got.bytes.length > LOGO_SOURCE_MAX_BYTES) return { why: \"source-large\" };\n", ""]]],
  ["a failed profile read fails the name", [["  try { profile = await uw(pathFor(\"profile\", { ticker })); } catch (error) { if (error && error.fixtureLeak) throw error; profile = null; }", "  profile = await uw(pathFor(\"profile\", { ticker }));"]]],
  ["an unreadable universe still runs", [["  if (!names.length) return { status: \"failed\", why: \"the stored universe could not be read\" };\n", ""]]],
  ["the read day is not recorded", [["const entry = { nm: name, src, lg: 0, d: epochDay(now()), logo: \"none\",", "const entry = { nm: name, src, lg: 0, d: 0, logo: \"none\","]]],
];
for (const [title, transforms] of LEG_PLANTS) {
  const mod = await loadMutated(LEG_PATH, transforms, { salt: ++planted });
  let failed;
  try { failed = (await legBattery(mod, LEAF)).length > 0; } catch { failed = true; }
  ok(failed, "PLANTED WRONG BUILD in the leg, " + title + ": a rule fails");
}

const FRAME_PATH = "scripts/flows-legs/logo-frame.mjs";
const FRAME_PLANTS = [
  ["no margin", [["const m = long / short >= F.wideAspect ? F.wideMargin : F.margin;", "const m = 0;"]]],
  ["the wide margin for every mark", [["const m = long / short >= F.wideAspect ? F.wideMargin : F.margin;", "const m = F.wideMargin;"]]],
  ["the tile always white", [["(ink.light >= F.lightShare ? F.dark : F.white).slice()", "F.white.slice()"]]],
  ["light and dark tiles swapped", [["(ink.light >= F.lightShare ? F.dark : F.white).slice()", "(ink.light >= F.lightShare ? F.white : F.dark).slice()"]]],
  ["a clear ground needs a clear edge all round", [["if (clear / ring.length >= F.clearShare)", "if (clear === ring.length)"]]],
  ["a flat ground never found", [["if (alike.length / ring.length >= F.solidShare) {", "if (false) {"]]],
  ["a picture cropped from its corner", [["box: [Math.floor((w - side) / 2), Math.floor((h - side) / 2), side, side]", "box: [0, 0, side, side]"]]],
  ["the box one pixel short", [["return { box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1]", "return { box: [x0, y0, x1 - x0, y1 - y0]"]]],
  ["the ground counted as ink", [["      if (ground.kind === \"flat\" && near(data, i, ground.colour, F.groundDistance)) continue;\n", ""]]],
  ["transparency counted as ink", [["      if (a < F.inkAlpha) continue;\n", ""]]],
  ["a blank square kept", [["  if (ink === null) return { kind: \"blank\" };", "  if (ink === null) return { kind: \"clear\", box: [0, 0, w, h], tile: F.white.slice(), side: Math.max(w, h), offset: [0, 0] };"]]],
  ["any size accepted", [["  if (Math.max(w, h) < F.minEdge) return { kind: \"small\" };\n", ""]]],
  ["light ink by the wrong side of the line", [["if (contrastWithWhite(data[i], data[i + 1], data[i + 2]) < F.lightInk) light += a;", "if (contrastWithWhite(data[i], data[i + 1], data[i + 2]) > F.lightInk) light += a;"]]],
  ["the mark set in a corner", [["offset: [Math.floor((side - bw) / 2), Math.floor((side - bh) / 2)], margin: m", "offset: [0, 0], margin: m"]]],
  ["a fringe near the ground counted as ink", [["groundDistance: 30,", "groundDistance: 2,"]]],
];
for (const [title, transforms] of FRAME_PLANTS) {
  const mod = await loadMutated(FRAME_PATH, transforms, { salt: ++planted });
  ok(frameBattery(mod).length > 0, "PLANTED WRONG BUILD in the framing, " + title + ": a rule fails");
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

console.log(`✓ flows-identity: ${checks} assertions, ${planted} planted wrong builds each failed — names and logos for every asset: a name rule that recases an all-capitals name and leaves a proper one alone, images known by their first bytes and never by what a server calls them, a logo stored only from an https address under 20 KiB as the type its bytes are, a list that drops a name that left and keeps a held one, a leg that keeps last week's logo when tonight's fetch fails, the site's own sources for the logos the feed gets wrong or lacks, and every logo framed as a square on its own ground that fills its box`);
