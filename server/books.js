import { logFailure } from "./log.js";
import { openBooks, packBooks } from "../shared/flows-book-doc.js";
import { VAULTS, openText, pickSecret, sealText } from "../shared/flows-member-crypto.js";

const secretsOf = (env) => [env.MEMBER_STATE_KEY, env.MEMBER_STATE_KEY_PREV];

export async function openVault(env, row) {
  if (row === null) return { doc: null, unreadable: false };
  try {
    const secret = await pickSecret(secretsOf(env), row.kid);
    if (secret === null) throw new Error("kid");
    const read = openBooks(JSON.parse(await openText(VAULTS.books, secret, row.memberId, row.version, row.iv, row.ct)));
    if (!read.ok) throw new Error(read.code);
    return { doc: read.doc, unreadable: false };
  } catch {
    logFailure("error", "books unreadable", { route: "/api/me/books", code: "unreadable" });
    return { doc: null, unreadable: true };
  }
}

export const sealVault = (env, memberId, version, doc) => sealText(VAULTS.books, env.MEMBER_STATE_KEY, memberId, version, JSON.stringify(packBooks(doc)));

export const fitsVault = (doc) => new TextEncoder().encode(JSON.stringify(packBooks(doc))).length <= VAULTS.books.bytes;

export const BOOK_VAULT = Object.freeze({ openVault, sealVault, fitsVault });
