(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.fallPush) return;
  const $ = (id) => document.getElementById(id);
  const API = "/api/flows/push";
  const SW = "/flows/push-sw.js";
  const SCOPE = "/flows/";
  const SAID = Object.freeze({
    reading: "Reading this device.",
    unsupported: "This browser cannot show notifications from a page.",
    home: "On an iPhone, use Share, then Add to Home Screen. Open the Waterfall from there to turn notifications on.",
    denied: "Notifications are blocked for this site in the browser's settings.",
    off: "Off on this device.",
    on: "On for this device.",
    turning: "Turning on.",
    stopping: "Turning off.",
    unavailable: "Notifications cannot be reached right now.",
    closed: "Notifications are not open for this site right now.",
    failOn: "Could not turn on. Try again.",
    failOff: "Could not turn off. Try again.",
    failTest: "The test was not sent. Try again.",
    refused: "The browser did not give this device a push address.",
    sent: "A test was sent to this device.",
    later: "A test was sent a moment ago. Try again in a minute.",
  });

  const b64u = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const unb64u = (str) => {
    const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const supported = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && typeof window.PushManager === "function" && typeof window.Notification === "function";
  const homeScreen = () => typeof navigator !== "undefined" && navigator.standalone === false;

  const state = { view: "reading", key: null, n: null, busy: false, note: null };

  function render() {
    const msg = $("wfPushMsg");
    if (!msg) return;
    let line = SAID[state.view] || SAID.unavailable;
    if (state.view === "on" && Number.isSafeInteger(state.n) && state.n > 1) line += " " + (state.n - 1) + (state.n === 2 ? " other device also receives them." : " other devices also receive them.");
    if (state.note) line += " " + state.note;
    msg.textContent = line;
    const show = (id, on) => { const b = $(id); if (b) { b.hidden = !on; b.disabled = state.busy; } };
    const on = state.view === "on" || state.view === "sent" || state.view === "later";
    show("wfPushOn", state.view === "off" || state.view === "refused");
    show("wfPushRetry", state.view === "unavailable");
    show("wfPushOff", on);
    show("wfPushTest", on);
  }

  const set = (view, note = null) => { state.view = view; state.note = note; render(); };

  async function api(method, path, body) {
    const init = { method, credentials: "same-origin", headers: { Accept: "application/json" } };
    if (body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const res = await fetch(path, init);
    let value = null;
    try { value = await res.json(); } catch { value = null; }
    return { status: res.status, ok: res.ok, value };
  }

  async function registration() {
    const reg = await navigator.serviceWorker.register(SW, { scope: SCOPE });
    return reg;
  }

  async function current() {
    const reg = await navigator.serviceWorker.getRegistration(SCOPE);
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
    return { reg, sub };
  }

  const sameKey = (sub) => {
    const k = sub && sub.options && sub.options.applicationServerKey;
    return !!k && !!state.key && b64u(k) === state.key;
  };

  async function refresh() {
    if (!supported()) return set(homeScreen() ? "home" : "unsupported");
    set("reading");
    let r;
    try { r = await api("GET", API); } catch { r = null; }
    if (r && r.status === 404) return set("closed");
    if (!r || !r.ok || !r.value || typeof r.value.key !== "string") return set("unavailable");
    state.key = r.value.key;
    state.n = Number.isSafeInteger(r.value.n) ? r.value.n : null;
    if (Notification.permission === "denied") return set("denied");
    let sub = null;
    try { ({ sub } = await current()); } catch { sub = null; }
    if (!sub || Notification.permission !== "granted") return set("off");
    if (!sameKey(sub)) return set("off");
    try {
      const again = await api("POST", API, sub.toJSON());
      if (again.ok && again.value && Number.isSafeInteger(again.value.n)) state.n = again.value.n;
    } catch {
      return set("unavailable");
    }
    return set("on");
  }

  async function enable() {
    if (state.busy || !state.key) return;
    state.busy = true;
    set("turning");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { state.busy = false; return set(permission === "denied" ? "denied" : "off"); }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && !sameKey(sub)) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(state.key) });
      let r = null;
      try { r = await api("POST", API, sub.toJSON()); } catch { r = null; }
      state.busy = false;
      if (!r || !r.ok) return r && r.status === 400 ? set("refused") : set("off", SAID.failOn);
      state.n = Number.isSafeInteger(r.value && r.value.n) ? r.value.n : state.n;
      return set("on");
    } catch {
      state.busy = false;
      return set("refused");
    }
  }

  async function disable() {
    if (state.busy) return;
    state.busy = true;
    set("stopping");
    try {
      const { sub } = await current();
      if (sub) {
        const r = await api("DELETE", API, { endpoint: sub.endpoint });
        if (!r.ok) throw new Error(String(r.status));
        await sub.unsubscribe();
      }
      state.busy = false;
      return set("off");
    } catch {
      state.busy = false;
      return set("on", SAID.failOff);
    }
  }

  async function test() {
    if (state.busy) return;
    state.busy = true;
    state.note = null;
    render();
    let r = null;
    try { r = await api("POST", API + "/test"); } catch { r = null; }
    state.busy = false;
    if (r && r.status === 429) return set("later");
    return r && r.ok ? set("sent") : set("on", SAID.failTest);
  }

  let wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    const on = (id, fn) => { const b = $(id); if (b) b.addEventListener("click", fn); };
    on("wfPushOn", enable);
    on("wfPushOff", disable);
    on("wfPushTest", test);
    on("wfPushRetry", () => { const x = $("wfPushX"); if (x) x.focus(); refresh(); });
    on("wfPushX", () => { const d = $("wfPushDlg"); if (d && d.open) d.close(); });
  }

  function open() {
    const d = $("wfPushDlg");
    if (!d) return;
    wire();
    if (!d.open) d.showModal();
    refresh();
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { fallPush: Object.freeze({ open, said: SAID }) }));
})();
