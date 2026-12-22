import { HttpError, edgeCache, internalKey, json, keepAlive, readJSON } from "../http.js";
import { logFailure } from "../log.js";
import { BOOK_DOC, openBooks, packBooks, positionFrom, structureLegs } from "../../shared/flows-book-doc.js";
import { BOOK_PACK, PACK_PARTS, buildPack, packIds, readNames } from "../../shared/flows-book-pack.js";
import { shapeQuotes } from "../../shared/flows-book-quotes.js";
import { quotesKey } from "../../shared/flows-preclose.js";
import { secretUsable } from "../../shared/flows-member-crypto.js";

const FLAG = "FLOWS_BOOK";
export const BOOK_BODY_BYTES = 64 * 1024;
export const EXAMPLE = Object.freeze({ IDEAS: 5, EACH: 2000, MOST: 20, TTL_S: 300 });
export const BOOK_ROW_CEILING = 3 + 3 * (BOOK_PACK.NAMES_MAX + 1);
export const EXAMPLE_ROW_CEILING = 1 + BOOK_PACK.NAMES_MAX + 3 + 3 * (EXAMPLE.IDEAS + 1);
const TAG_RE = /^"b(0|[1-9][0-9]{0,14})"$/;

export const bookTag = (version) => `"b${version}"`;

function versionOf(header) {
  if (header === null || header === undefined) throw HttpError.of("precondition_required");
  const m = TAG_RE.exec(String(header).trim());
  if (!m) throw HttpError.of("invalid_precondition");
  return Number(m[1]);
}

const EXAMPLE_PARTS = Object.freeze({ "card:": Object.freeze(["$.engine.ideas", "$.engine.structures", "$.sessionDate"]) });

const parsed = (text) => { try { return JSON.parse(text); } catch { return null; } };

export function exampleFrom(ideas, rows, most = EXAMPLE.IDEAS) {
  const cards = new Map(rows.map((r) => [r.id.slice(5), parsed(r.part)])), found = [];
  for (const row of ideas && Array.isArray(ideas.rows) ? ideas.rows : []) {
    const card = cards.get(row.t), first = card && Array.isArray(card[0]) ? card[0][0] : null, s = card && Array.isArray(card[1]) ? card[1].find((x) => x && x.id === first) : null;
    if (!s || !Array.isArray(s.legs)) continue;
    const raw = s.legs.map((l) => ({ ...l, expiry: l.expiry || s.expiry })), legs = structureLegs(raw);
    if (!legs || !raw.every((l) => l.type !== "S" && typeof l.mid === "number" && l.mid > 0)) continue;
    const cost = legs.reduce((a, l, i) => a + l.q * raw[i].mid, 0), n = Math.min(EXAMPLE.MOST, Math.max(1, Math.round(EXAMPLE.EACH / Math.max(1, Math.abs(cost) * 100))));
    const position = positionFrom({ t: row.t, legs: raw, e: Math.round(cost * 100) / 100, n });
    if (position) found.push({ family: s.family, position });
  }
  const seen = new Set(), lead = found.filter((f) => !seen.has(f.family) && seen.add(f.family)), rest = found.filter((f) => !lead.includes(f));
  return [...lead, ...rest].slice(0, most).map((f) => f.position);
}

export function flowsBookRows({ gate, vault, store, flowsStore, now = Date.now }) {
  const held = async (env, id) => {
    const got = await store.readBooks(env, id);
    if (got === undefined) throw HttpError.of("store_unreadable");
    return got;
  };
  const onDevice = (env, got) => (!secretUsable(env.MEMBER_STATE_KEY) ? "key_absent" : got.deviceOnly ? "member_choice" : null);
  const view = (id, { version, reason = null, doc = null, unreadable = false }) => json({
    member: id, mode: reason === null ? "server" : "device-only", reason, version, unreadable, max: BOOK_DOC.BOOKS, books: doc === null ? null : packBooks(doc),
  }, 200, { ETag: bookTag(version) });
  const stale = (row) => { const version = row ? row.version : 0; return HttpError.of("stale_version", undefined, { ETag: bookTag(version) }, { version }); };

  const list = async (ctx) => {
    const id = await gate(ctx, { limiter: "MEMBER_STATE_READ", flag: FLAG, write: false }), got = await held(ctx.env, id), version = got.row ? got.row.version : 0, reason = onDevice(ctx.env, got);
    if (reason !== null) return view(id, { version, reason });
    return view(id, { version, ...(await vault.openVault(ctx.env, got.row)) });
  };

  const put = async (ctx) => {
    const { request, env } = ctx, id = await gate(ctx, { limiter: "MEMBER_STATE_WRITE", flag: FLAG, write: true }), expected = versionOf(request.headers.get("If-Match"));
    const { replaceUnreadable, ...body } = await readJSON(request, BOOK_BODY_BYTES);
    if ((replaceUnreadable !== undefined && typeof replaceUnreadable !== "boolean") || Object.keys(body).join(",") !== "books") throw HttpError.of("invalid_book");
    const read = openBooks(body.books);
    if (!read.ok) throw HttpError.of("invalid_book", undefined, undefined, { why: read.code });
    if (!vault.fitsVault(read.doc)) throw HttpError.of("invalid_book", undefined, undefined, { why: "legs" });
    const got = await held(env, id);
    if (onDevice(env, got) !== null) throw HttpError.of("member_state_unavailable", "The server does not store your books; they stay on this device");
    if ((got.row ? got.row.version : 0) !== expected) throw stale(got.row);
    if (got.row && replaceUnreadable !== true && (await vault.openVault(env, got.row)).unreadable) throw HttpError.of("unreadable_row");
    const wrote = await store.putBooks(env, id, { expected, ...(await vault.sealVault(env, id, expected + 1, read.doc)), now: now() });
    if (wrote === undefined) throw HttpError.of("store_unreadable");
    if (!wrote.ok) throw stale(wrote.row);
    return view(id, { version: wrote.row.version, doc: read.doc });
  };

  const remove = async (ctx) => {
    const id = await gate(ctx, { limiter: "MEMBER_STATE_WRITE", flag: FLAG, write: true }), gone = await store.removeBooks(ctx.env, id);
    if (gone === undefined) throw HttpError.of("store_unreadable");
    return json({ ok: true, deleted: gone }, 200, { ETag: bookTag(0) });
  };

  const packFor = async (env, names) => {
    const rows = await flowsStore.readParts(env, packIds(names), PACK_PARTS);
    if (!rows || !rows.length) { logFailure("warn", "book pack unread", { route: "/api/flows/book/pack", code: "store_unreadable", names: names.length }); throw HttpError.of("store_unreadable"); }
    return buildPack(names, rows);
  };

  const pack = async (ctx) => {
    await gate(ctx, { limiter: "MEMBER_STATE_READ", flag: FLAG, write: true });
    const body = await readJSON(ctx.request), names = Object.keys(body).join(",") === "t" ? readNames(body.t) : null;
    if (!names) throw HttpError.of("invalid_names");
    return json(await packFor(ctx.env, names));
  };

  const quotes = async (ctx) => {
    await gate(ctx, { limiter: "MEMBER_STATE_READ", flag: FLAG, write: true });
    const body = await readJSON(ctx.request), names = Object.keys(body).join(",") === "t" ? readNames([body.t]) : null;
    if (!names) throw HttpError.of("invalid_names");
    const trace = {}, stored = await flowsStore.read(ctx.env, quotesKey(names[0]), trace);
    if (trace.failed) { logFailure("warn", "book quotes unread", { route: "/api/flows/book/quotes", code: "store_unreadable" }); throw HttpError.of("store_unreadable"); }
    return json(shapeQuotes(names[0], stored ? parsed(stored.payload) : null));
  };

  const example = async (ctx) => {
    await gate(ctx, { limiter: "MEMBER_STATE_READ", flag: FLAG, write: false });
    const key = internalKey("book", "example"), hit = await edgeCache.get(key);
    if (hit) return json(await hit.json());
    const body = await exampleBody(ctx.env);
    if (body.status === "ok") keepAlive(ctx.ctx, edgeCache.put(key, new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `max-age=${EXAMPLE.TTL_S}` } })));
    return json(body);
  };

  const exampleBody = async (env) => {
    const stored = await flowsStore.read(env, "ideas"), ideas = stored ? parsed(stored.payload) : null, names = ideas && Array.isArray(ideas.rows) ? [...new Set(ideas.rows.map((r) => r.t))].slice(0, BOOK_PACK.NAMES_MAX) : [];
    const rows = names.length ? await flowsStore.readParts(env, names.map((t) => "card:" + t), EXAMPLE_PARTS) : [];
    const positions = exampleFrom(ideas, rows || []);
    if (!positions.length) return { status: "pending", session: null, book: null, pack: null };
    return { status: "ok", session: ideas.sessionDate || null, book: packBooks({ at: 0, books: [{ n: "Example", p: positions }] }), pack: await packFor(env, [...new Set(positions.map((p) => p.t))]) };
  };

  return [
    { id: "me.books", path: "/api/me/books", methods: ["GET", "PUT", "DELETE"], auth: "flows", handler: (ctx) => ({ GET: list, PUT: put, DELETE: remove })[ctx.request.method](ctx) },
    { id: "flows.book-pack", path: "/api/flows/book/pack", methods: ["POST"], auth: "flows", handler: pack },
    { id: "flows.book-quotes", path: "/api/flows/book/quotes", methods: ["POST"], auth: "flows", handler: quotes },
    { id: "flows.book-example", path: "/api/flows/book/example", methods: ["GET"], auth: "flows", handler: example },
  ];
}
