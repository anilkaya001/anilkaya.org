(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.bookStore) return;
  const API = "/api/me/books";
  const SAID = Object.freeze({
    saved: "", failed: "Not saved. Try again.", moved: "Changed in another tab. Look again before you save.", ended: "Your session has ended. Sign in again.",
    blocked: "This browser does not keep data for the site.", unread: "Your account copy could not be read.", full: "The account copy is full.", off: "The Book is off.",
  });

  const S = { place: "idle", member: null, canAccount: false, reason: null, version: 0, doc: null, unreadable: false };
  const listeners = new Set();
  const tell = () => { for (const f of listeners) f(S); };
  const kit = () => window.FlowsUI.bookKit || window.FlowsUI.bookDoc || null;

  async function call(method, { body, version } = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (version !== undefined) headers["If-Match"] = `"b${version}"`;
    try {
      const res = await fetch(API, { method, credentials: "same-origin", cache: "no-store", headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout?.(15000) });
      let json = null;
      try { json = await res.json(); } catch { json = null; }
      return { ok: res.ok, status: res.status, json };
    } catch { return { ok: false, status: 0, json: null }; }
  }

  let ready = null;
  function parts() {
    if (ready) return ready;
    const have = () => window.IEWTStorage && kit();
    ready = (have() ? Promise.resolve() : UI.defer("book-store", { when: "now" })).then(() => { if (!have()) throw new Error("book-store"); });
    ready.catch(() => { ready = null; });
    return ready;
  }

  const opened = (raw) => { const read = raw === null || raw === undefined ? null : kit().openBooks(raw); return read && read.ok ? read.doc : null; };
  const onDevice = () => opened(window.IEWTStorage.flowsBooks(S.member));
  let unwatch = null;
  function watch() {
    if (unwatch || !window.IEWTStorage.onFlowsBooks) return;
    unwatch = window.IEWTStorage.onFlowsBooks(S.member, () => { if (S.place !== "device") return; S.doc = onDevice(); tell(); });
  }

  let reading = null;
  function load(force) {
    if (reading) return reading;
    if (!force && S.place !== "idle" && S.place !== "failed") return Promise.resolve(S);
    reading = (async () => {
      const [r] = await Promise.all([call("GET"), parts().catch(() => null)]);
      if (r.status === 404 || r.status === 403) { S.place = "off"; S.reason = "off"; tell(); return S; }
      if (!r.ok || !r.json || !window.IEWTStorage || !kit()) { S.place = "failed"; S.reason = r.status === 401 ? "ended" : "failed"; tell(); return S; }
      const { member, mode, version, books, unreadable, reason } = r.json;
      Object.assign(S, { member, version, canAccount: mode === "server", reason, unreadable: unreadable === true });
      const held = opened(books);
      S.place = mode === "server" && (held || unreadable) ? "account" : "device";
      if (S.place === "account" && books && !held) S.unreadable = true;
      S.doc = S.place === "account" ? held : onDevice();
      if (S.place === "device") watch();
      tell();
      return S;
    })().finally(() => { reading = null; });
    return reading;
  }

  function keepDevice(doc) {
    const store = window.IEWTStorage;
    if (doc === null) store.clearFlowsBooks(S.member); else store.setFlowsBooks(S.member, kit().packBooks(doc));
    return store.flowsBooksSaved(S.member);
  }

  async function putAccount(doc, extra = {}) {
    const r = await call("PUT", { version: S.version, body: { books: kit().packBooks(doc), ...extra } });
    if (r.ok) { S.version = r.json.version; S.unreadable = false; return { ok: true, said: SAID.saved }; }
    if (r.status === 412) { if (r.json && Number.isInteger(r.json.version)) S.version = r.json.version; return { ok: false, moved: true, said: SAID.moved }; }
    return { ok: false, said: r.status === 401 ? SAID.ended : r.json && r.json.why === "legs" ? SAID.full : r.json && r.json.error && r.json.error.code === "unreadable_row" ? SAID.unread : SAID.failed };
  }

  let queue = Promise.resolve();
  const inLine = (job) => { const next = queue.then(job); queue = next.catch(() => null); return next; };

  const edit = (change) => inLine(async () => {
    await load();
    if (S.place !== "device" && S.place !== "account") return { ok: false, said: SAID[S.reason] || SAID.failed };
    if (S.unreadable) return { ok: false, said: SAID.unread };
    const open = S.doc ? S.doc.books[S.doc.at].n : null;
    for (let left = 2; left > 0; left--) {
      const base = (S.place === "device" ? onDevice() : S.doc) || kit().emptyBooks(), own = open === null ? base.at : kit().bookNamed(base, open);
      if (own < 0) { S.doc = base; tell(); return { ok: false, said: SAID.moved }; }
      const next = change(own === base.at ? base : { ...base, at: own });
      if (!next || !next.ok) return { ok: false, code: next && next.code, said: (next && next.said) || SAID.failed };
      if (S.place === "device") {
        const ok = keepDevice(next.doc);
        S.doc = next.doc;
        tell();
        return ok ? { ok: true, said: SAID.saved } : { ok: false, kept: true, said: SAID.blocked };
      }
      const r = await putAccount(next.doc);
      if (r.ok) { S.doc = next.doc; tell(); return r; }
      if (!r.moved) return r;
      await load(true);
      if (S.place !== "account") return { ok: false, said: SAID.moved };
    }
    return { ok: false, said: SAID.moved };
  });

  const move = (to) => inLine(async () => {
    await load();
    if (to === S.place || (S.place !== "device" && S.place !== "account")) return { ok: to === S.place, said: "" };
    const doc = S.doc || kit().emptyBooks();
    if (to === "account") {
      if (!S.canAccount) return { ok: false, said: SAID.failed };
      const r = await putAccount(doc);
      if (!r.ok) return r;
      window.IEWTStorage.clearFlowsBooks(S.member);
      S.place = "account"; S.doc = doc;
      tell();
      return { ok: true, said: "" };
    }
    if (!keepDevice(doc)) { window.IEWTStorage.clearFlowsBooks(S.member); return { ok: false, said: SAID.blocked }; }
    const gone = await call("DELETE");
    if (!gone.ok) { window.IEWTStorage.clearFlowsBooks(S.member); return { ok: false, said: gone.status === 401 ? SAID.ended : SAID.failed }; }
    S.place = "device"; S.version = 0; S.doc = doc;
    watch(); tell();
    return { ok: true, said: "" };
  });

  const erase = () => inLine(async () => {
    await load();
    if (!S.member) return { ok: false, said: SAID[S.reason] || SAID.failed };
    if (S.canAccount || S.place === "account") {
      const gone = await call("DELETE");
      if (!gone.ok) return { ok: false, said: gone.status === 401 ? SAID.ended : SAID.failed };
    }
    window.IEWTStorage.clearFlowsBooks(S.member);
    Object.assign(S, { place: "device", version: 0, doc: null, unreadable: false });
    watch(); tell();
    return { ok: true, said: "" };
  });

  async function put({ t, legs, e = null, n = 1 }) {
    try { await parts(); } catch { return { ok: false, said: SAID.failed }; }
    const K = kit(), position = K.positionFrom({ t, legs, e, n });
    if (!position) return { ok: false, said: K.HOLD_WORDS.position };
    const r = await edit((doc) => { const next = K.putPosition(doc, position); return next.ok ? next : { ...next, said: K.HOLD_WORDS[next.code] }; });
    const book = S.doc && S.doc.books[S.doc.at];
    return r.ok ? { ok: true, said: `${K.sayPosition(position)} is in ${book ? book.n : "your book"}.`, position } : r;
  }

  const bookStore = Object.freeze({ state: () => S, load, edit, move, erase, put, on: (f) => { listeners.add(f); return () => listeners.delete(f); }, SAID });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookStore }));
})();
