import * as MEMBER from "../../server/member-store.js";
import * as STORE from "../../server/store.js";
import * as BOOKS from "../../server/books.js";
import * as ROUTE from "../../server/routes/flows-book.js";
import * as ME from "../../server/routes/flows-me.js";
import { KEY, memberSchemaSql } from "./member-world.mjs";
import { buildBook } from "./book-server.mjs";
import { NOW, docs } from "./book-page.mjs";

export async function exampleWorld() {
  const world = buildBook({ member: MEMBER, store: STORE, books: BOOKS, route: ROUTE, me: ME }, { schemaSql: memberSchemaSql(), docs: docs(), env: { MEMBER_STATE_KEY: KEY } });
  const held = { "me/books": (await world.send("GET", "/api/me/books")).json, "book/example": (await world.send("GET", "/api/flows/book/example")).json };
  return { now: NOW, api: (route) => held[route] || null };
}
