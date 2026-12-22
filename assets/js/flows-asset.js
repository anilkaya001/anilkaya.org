(function () {
  "use strict";
  var UI = window.FlowsUI;
  if (!UI || UI.asset) return;

  var NAMES_URL = "/api/flows/names";
  var LOGO_URL = "/flows/logo";
  var TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
  var S = { flight: null, status: "idle", at: new Map(), waiting: [] };

  function index(body) {
    var out = new Map();
    if (!body || body.v !== 1 || !Array.isArray(body.t) || !Array.isArray(body.nm) || !Array.isArray(body.lg)) return out;
    if (body.nm.length !== body.t.length || body.lg.length !== body.t.length) return out;
    var fr = Array.isArray(body.fr) && body.fr.length === body.t.length ? body.fr : null;
    var sn = Array.isArray(body.sn) && body.sn.length === body.t.length ? body.sn : null;
    for (var i = 0; i < body.t.length; i++) {
      var t = body.t[i];
      if (typeof t !== "string" || !TICKER.test(t)) continue;
      var nm = typeof body.nm[i] === "string" && body.nm[i] ? body.nm[i] : null;
      var lg = Number.isInteger(body.lg[i]) && body.lg[i] > 0 ? body.lg[i] : 0;
      out.set(t, [nm, lg, lg > 0 && fr !== null && fr[i] === 1 ? 1 : 0, sn !== null && typeof sn[i] === "string" && sn[i] ? sn[i] : nm]);
    }
    return out;
  }

  function name(t) {
    var e = S.at.get(t);
    return e ? e[0] : null;
  }

  function short(t) {
    var e = S.at.get(t);
    return e ? e[3] : null;
  }

  function version(t) {
    var e = S.at.get(t);
    return e ? e[1] : 0;
  }

  function framed(t) {
    var e = S.at.get(t);
    return e ? e[2] === 1 : false;
  }

  function monogram(t) {
    var letters = String(t || "").replace(/[^A-Z0-9]/g, "");
    return letters.slice(0, 2) || "?";
  }

  function tint(t) {
    var h = 0x811c9dc5, text = String(t || "");
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h % 12;
  }

  function letters(el) {
    var m = document.createElement("span");
    m.className = "ui-logo-mono";
    m.textContent = monogram(el.dataset.t);
    return m;
  }

  function mono(el) {
    el.dataset.state = "mono";
    delete el.dataset.fit;
    delete el.dataset.wait;
    el.replaceChildren(letters(el));
  }

  function fill(el) {
    var t = el.dataset.t, v = version(t);
    if (!v) { if (el.dataset.state !== "mono") mono(el); return; }
    var fit = framed(t) ? "full" : null;
    if (el.dataset.state === "img" && el.dataset.v === String(v) && (el.dataset.fit || null) === fit) return;
    var img = document.createElement("img");
    var size = Number(el.dataset.size) || 24;
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.width = size;
    img.height = size;
    img.addEventListener("error", function () { mono(el); }, { once: true });
    img.src = LOGO_URL + "?t=" + encodeURIComponent(t) + "&v=" + v;
    el.dataset.state = "img";
    el.dataset.v = String(v);
    if (fit) el.dataset.fit = fit;
    else delete el.dataset.fit;
    delete el.dataset.wait;
    if (img.complete && img.naturalWidth > 0) { el.replaceChildren(img); return; }
    var under = letters(el), show = function () { if (img.parentNode !== el) return; delete el.dataset.wait; under.remove(); };
    el.dataset.wait = "1";
    img.addEventListener("load", function () { img.decode().then(show, show); }, { once: true });
    el.replaceChildren(under, img);
  }

  function mark(t, o) {
    var el = document.createElement("span");
    var ok = typeof t === "string" && TICKER.test(t);
    var size = o && o.size > 0 ? Math.round(o.size) : 24;
    el.className = "ui-logo";
    el.setAttribute("aria-hidden", "true");
    el.dataset.t = ok ? t : "";
    el.dataset.size = String(size);
    el.dataset.tint = String(tint(ok ? t : ""));
    el.style.setProperty("--logo", size + "px");
    fill(el);
    if (S.status === "idle" || S.status === "loading") S.waiting.push(el);
    return el;
  }

  function settle(status, body) {
    S.status = status;
    S.at = index(body);
    var waiting = S.waiting;
    S.waiting = [];
    for (var i = 0; i < waiting.length; i++) fill(waiting[i]);
    return api;
  }

  function load() {
    if (S.flight) return S.flight;
    S.status = "loading";
    S.flight = fetch(NAMES_URL, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (body) { return settle(body && body.status === "ok" ? "ok" : body ? "pending" : "unavailable", body); })
      .catch(function () { return settle("unavailable", null); });
    return S.flight;
  }

  var api = Object.freeze({
    load: load,
    name: name,
    short: short,
    version: version,
    has: function (t) { return version(t) > 0; },
    framed: framed,
    status: function () { return S.status; },
    rows: function () { return S.at; },
    plain: function () { var out = new Map(); S.at.forEach(function (e, t) { if (e[3]) out.set(t, e[3]); }); return out; },
    mark: mark,
    monogram: monogram,
    tint: tint,
  });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { asset: api }));
})();
