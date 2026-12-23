(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.standing) return;
  const { h, glyph } = UI;
  const API = "/api/me/asks";
  const PAGE = "/flows/screen/";
  const COOKIE = "fn_asks";
  const YEAR = 31536000;
  const MOST_COLS = 12;
  const SAID = Object.freeze({
    device: "Kept on this device.",
    failed: "Not saved. Try again.",
    moved: "Changed in another tab. Open it again.",
    ended: "Your session has ended. Sign in again.",
    unread: "Your questions could not be read.",
    blocked: "This browser does not keep data for the site.",
    denied: "Notifications are blocked in the browser's settings.",
    none: "This browser cannot show notifications from a page.",
    home: "Add Flows to the Home Screen first.",
  });

  const S = { mode: "idle", reason: null, member: null, version: 0, max: 8, names: 60, notify: false, session: null, asks: [], doc: [], unreadable: false, busy: false };
  const listeners = new Set();
  const tell = () => { for (const f of listeners) f(S.asks); };
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  const href = (q) => PAGE + "#q=" + encodeURIComponent(q);

  async function call(method, url, { body, version } = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (version !== undefined) headers["If-Match"] = '"q' + version + '"';
    try {
      const res = await fetch(url, { method, credentials: "same-origin", cache: "no-store", headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout?.(15000) });
      let json = null;
      try { json = await res.json(); } catch { json = null; }
      return { ok: res.ok, status: res.status, json };
    } catch {
      return { ok: false, status: 0, json: null };
    }
  }

  function mark(n) {
    const flag = n > 0 ? COOKIE + "=" + n + "; Path=/flows; Max-Age=" + YEAR + "; SameSite=Lax" : COOKIE + "=; Path=/flows; Max-Age=0; SameSite=Lax";
    try { document.cookie = location.protocol === "https:" ? flag + "; Secure" : flag; } catch { return; }
  }

  const marked = () => /(?:^|;\s*)fn_asks=[1-9]/.test(document.cookie || "");

  let dressed = null;
  function dress() {
    const held = document.querySelector('i[data-defer="standing"][data-css]'), href = held && held.dataset.css;
    if (dressed || !href || document.querySelector('link[href="' + href + '"]')) return dressed || Promise.resolve();
    dressed = new Promise((ok) => { document.head.append(h("link", { rel: "stylesheet", href, onload: ok, onerror: ok })); });
    return dressed;
  }

  let kit = null;
  function device() {
    if (kit) return kit;
    const store = () => window.IEWTStorage, engine = () => window.FlowsUI.screenKit && window.FlowsUI.screenKit.standing;
    kit = Promise.all([store() ? null : UI.defer("standing-store"), engine() ? null : UI.defer("standing-kit")]).then(() => { if (!store() || !engine()) throw new Error("standing"); return engine(); });
    kit.catch(() => { kit = null; });
    return kit;
  }

  const show = (asks) => { S.asks = asks; S.session = asks.reduce((a, x) => (x.session && (!a || x.session > a) ? x.session : a), null); mark(asks.length); tell(); };

  async function answer(K, doc) {
    if (!doc.length) return { doc, seen: [] };
    const cols = K.columnsFor(doc), links = K.needsLinks(doc), late = K.needsLate(doc);
    const list = [...new Set(["t", ...cols])];
    const [uni, ext, rel] = await Promise.all([call("GET", "/api/flows/universe" + (list.length <= MOST_COLS ? "?cols=" + list.join(",") : "")), late ? call("GET", "/api/flows/universe-x") : null, links ? call("GET", "/api/flows/relations") : null]);
    const world = uni.ok ? K.openAnswers({ universe: uni.json, extras: ext && ext.ok ? ext.json : null, relations: rel && rel.ok ? rel.json : null }) : null;
    const settled = doc.map((x) => K.settleAsk(x, world));
    return { doc: settled.map((x) => x.ask), seen: settled, world };
  }

  function keepDevice(doc) {
    const store = window.IEWTStorage;
    if (!doc.length) { store.clearFlowsAsks(S.member); return true; }
    store.setFlowsAsks(S.member, { v: 1, asks: doc });
    return store.flowsAsksSaved(S.member);
  }

  async function openDevice() {
    const K = await device();
    const held = K.readDoc(window.IEWTStorage.flowsAsks(S.member)) || [];
    const got = await answer(K, held);
    S.doc = got.doc;
    if (got.seen.some((x) => x.moved)) keepDevice(S.doc);
    show(got.doc.map((x, i) => { const why = got.seen[i] ? got.seen[i].why : null; return { ...K.viewAsk(x, why), said: why ? K.STAND_WHY[why] : null }; }));
  }

  let reading = null;
  function load(force) {
    if (reading) return reading;
    if (!force && S.mode !== "idle" && S.mode !== "failed") return Promise.resolve(S);
    reading = (async () => {
      const r = await call("GET", API);
      if (r.status === 404 || r.status === 403) { S.mode = "off"; show([]); return S; }
      if (!r.ok || !r.json) { S.mode = "failed"; S.reason = r.status === 401 ? "ended" : "failed"; tell(); return S; }
      Object.assign(S, { mode: r.json.mode === "server" ? "server" : "device", reason: r.json.reason, member: r.json.member, version: r.json.version, max: r.json.max, names: r.json.names, notify: r.json.notify === true, unreadable: r.json.unreadable === true });
      if (S.mode === "server") await seat(r.json.asks || []);
      else await openDevice().then(() => take(r.json.asks || [])).catch(() => { S.mode = "failed"; S.reason = "blocked"; tell(); });
      return S;
    })().finally(() => { reading = null; });
    return reading;
  }

  const sent = (x) => ({ q: x.q, name: x.name, notify: x.notify });

  async function editDevice(change) {
    const K = await device(), checked = K.normalizeAsks(change(S.asks.map(sent)), S.doc);
    if (!checked.ok) return { ok: false, said: K.STAND_WHY[checked.code] };
    const got = await answer(K, checked.asks), odd = got.world ? got.doc.findIndex((x) => x.s === null && K.strangerIn(x, got.world)) : -1;
    if (odd >= 0) return { ok: false, said: K.STAND_WHY.stranger };
    const saved = keepDevice(got.doc);
    S.doc = got.doc;
    show(got.doc.map((x, i) => { const why = got.seen[i] ? got.seen[i].why : null; return { ...K.viewAsk(x, why), said: why ? K.STAND_WHY[why] : null }; }));
    return saved ? { ok: true, said: SAID.device } : { ok: false, said: SAID.blocked };
  }

  async function editServer(change) {
    for (let left = 2; left > 0; left--) {
      const r = await call("PUT", API, { version: S.version, body: { asks: change(S.asks.map(sent)) } });
      if (r.ok) { S.version = r.json.version; show(r.json.asks || []); return { ok: true, said: "" }; }
      if (r.status === 412) { await load(true); continue; }
      return { ok: false, said: r.json && r.json.said ? r.json.said : r.status === 401 ? SAID.ended : r.json && r.json.error && r.json.error.code === "unreadable_row" ? SAID.unread : SAID.failed };
    }
    return { ok: false, said: SAID.moved };
  }

  let queue = Promise.resolve();
  const edit = (change) => {
    const next = queue.then(async () => {
      await load();
      if (S.mode !== "server" && S.mode !== "device") return { ok: false, said: SAID[S.reason] || SAID.failed };
      return S.mode === "server" ? editServer(change) : editDevice(change);
    });
    queue = next.catch(() => null);
    return next;
  };

  async function take(left) {
    if (!left.length) return;
    const have = new Set(S.asks.map((x) => x.q)), more = left.filter((x) => !have.has(x.q)).map(sent), r = more.length ? await editDevice((list) => [...list, ...more].slice(0, S.max)) : { ok: true };
    if (r.ok) await call("DELETE", API);
  }

  async function seat(asks) {
    const was = marked();
    show(asks);
    if (asks.length || S.unreadable || !was) return;
    const K = await device().catch(() => null), held = K ? K.readDoc(window.IEWTStorage.flowsAsks(S.member)) || [] : [];
    if (!held.length) return;
    const r = await editServer(() => held.map((x) => ({ q: x.q, name: x.n, notify: x.p === 1 })));
    if (r.ok) window.IEWTStorage.clearFlowsAsks(S.member);
  }

  const keep = (q, { name = "" } = {}) => edit((list) => (list.some((x) => x.q === q) ? list : [...list, { q, name, notify: false }]));
  const drop = (q) => edit((list) => list.filter((x) => x.q !== q));
  const rename = (q, name) => edit((list) => list.map((x) => (x.q === q ? { ...x, name } : x)));

  async function look(q) {
    const one = typeof q === "string";
    if (!S.session || !S.asks.some((x) => (!one || x.q === q) && (x.fresh.length || x.gone.length))) return;
    if (S.mode === "server") {
      const r = await call("POST", API + "/looked", { body: { session: S.session, ...(one ? { q } : {}) } });
      if (r.ok && r.json) { S.version = r.json.version; show(r.json.asks || []); }
      return;
    }
    if (S.mode !== "device") return;
    const K = await device();
    S.doc = S.doc.map((x) => (one && x.q !== q ? x : K.lookedAsk(x, S.session)));
    keepDevice(S.doc);
    show(S.doc.map((x, i) => ({ ...K.viewAsk(x, S.asks[i] ? S.asks[i].why : null), said: S.asks[i] ? S.asks[i].said : null })));
  }

  const unb64 = (str) => Uint8Array.from(atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4)), (c) => c.charCodeAt(0));

  async function push(on) {
    if (!("serviceWorker" in navigator) || typeof window.PushManager !== "function" || typeof window.Notification !== "function") return { ok: false, said: navigator.standalone === false ? SAID.home : SAID.none };
    try {
      if (on && Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") return { ok: false, said: SAID.denied };
      const info = await call("GET", "/api/flows/push");
      if (!info.ok || typeof info.json.key !== "string") return { ok: false, said: SAID.failed };
      const reg = await navigator.serviceWorker.register("/flows/push-sw.js", { scope: "/flows/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || (on ? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(info.json.key) }) : null);
      if (!sub) return { ok: true, said: "" };
      const r = await call("POST", "/api/flows/push", { body: { ...sub.toJSON(), topics: { asks: on } } });
      return r.ok ? { ok: true, said: "" } : { ok: false, said: SAID.failed };
    } catch {
      return { ok: false, said: SAID.failed };
    }
  }

  async function notify(q, on) {
    if (!S.notify) return { ok: false, said: SAID.failed };
    if (on) { const asked = await push(true); if (!asked.ok) return asked; }
    const r = await edit((list) => list.map((x) => (x.q === q ? { ...x, notify: on } : x)));
    if (r.ok && !on && !S.asks.some((x) => x.notify)) await push(false);
    return r;
  }

  const listed = (names) => names.slice(0, 3).join(", ") + (names.length > 3 ? " and " + (names.length - 3) + " more" : "");
  const reads = (x) => (x.said ? x.said : x.session === null ? "Answered after the next close." : x.wide ? plural(x.n, "name", "names") + ", too many to compare" : plural(x.n, "name", "names"));
  const news = () => S.asks.filter((x) => x.fresh.length);

  function line() {
    const list = news();
    if (!list.length) return null;
    const first = list.reduce((a, x) => (x.fresh.length > a.fresh.length ? x : a));
    return { q: first.q, href: href(first.q), label: first.label, text: first.fresh.length + " new: " + listed(first.fresh), more: list.length - 1 };
  }

  function rowOf(x, said) {
    const fresh = x.fresh.length, gone = x.gone.length;
    const tools = h("div", { class: "sq-tools", role: "group", "aria-label": x.label, hidden: true });
    const more = h("button", { type: "button", class: "lx-ib sq-more", "aria-expanded": "false", "aria-label": "Edit " + x.label, title: "Edit", onclick: () => {
      const open = tools.hidden;
      tools.hidden = !open;
      more.setAttribute("aria-expanded", String(open));
      if (open) tools.querySelector("input, button").focus();
    } }, glyph("sliders") || "\u22ef");
    const field = h("input", { type: "text", class: "sq-name", maxlength: "32", value: x.name, placeholder: "Name", "aria-label": "Name of this question", autocomplete: "off", spellcheck: "false" });
    const act = async (run, button) => {
      if (button) button.disabled = true;
      const r = await run();
      if (button) button.disabled = false;
      said(r.said || "");
      return r.ok;
    };
    const save = h("button", { type: "button", class: "ui-more", onclick: () => act(() => rename(x.q, field.value.trim()), save) }, "Rename");
    const bell = S.notify ? h("button", { type: "button", class: "ui-more", "aria-pressed": String(x.notify), onclick: () => act(() => notify(x.q, !x.notify), bell) }, x.notify ? "Telling me" : "Tell me") : null;
    const stop = h("button", { type: "button", class: "ui-more", onclick: () => act(() => drop(x.q), stop) }, "Stop asking");
    field.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); save.click(); } });
    tools.append(field, save, ...(bell ? [bell] : []), stop);
    return h("li", { class: "sq-r", "data-new": fresh ? "1" : null },
      h("a", { class: "sq-a", href: href(x.q), title: x.name ? x.q : null },
        h("b", null, x.label),
        h("span", { class: "sq-n" }, reads(x)),
        fresh ? h("span", { class: "sq-f" }, h("i", { "aria-hidden": "true" }), fresh + " new: " + listed(x.fresh)) : gone ? h("span", { class: "sq-n" }, gone + " left: " + listed(x.gone)) : null),
      more, tools);
  }

  function mount(host, { empty = "" } = {}) {
    const status = h("p", { class: "sq-s", role: "status" }), list = h("ul", { class: "sq" });
    const said = (text) => { status.textContent = text; };
    const paint = () => {
      const failed = S.mode === "failed" ? SAID[S.reason] || SAID.failed : S.unreadable ? SAID.unread : "";
      list.replaceChildren(...S.asks.map((x) => rowOf(x, said)));
      list.hidden = !S.asks.length;
      if (failed) said(failed);
      else if (!S.asks.length) said(S.mode === "idle" ? "" : empty);
      host.dataset.state = S.mode === "failed" ? "failed" : S.asks.length ? "some" : "none";
    };
    host.replaceChildren(list, status);
    dress();
    listeners.add(paint);
    paint();
    load();
    return { paint, stop: () => listeners.delete(paint) };
  }

  const standing = Object.freeze({
    load, keep, drop, rename, notify, look, news, line, mount, href, marked,
    state: () => ({ mode: S.mode, reason: S.reason, max: S.max, asks: S.asks, session: S.session, notify: S.notify, unreadable: S.unreadable }),
    has: (q) => S.asks.some((x) => x.q === q),
    on: (f) => { listeners.add(f); return () => listeners.delete(f); },
  });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { standing }));
})();
