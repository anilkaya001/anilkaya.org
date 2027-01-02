(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, M = UI && UI.marketModel;
  const root = document.getElementById("mk");
  if (!root || !L || !M) return;
  const { h, s, F, DASH, MID } = UI;
  const $ = (id) => document.getElementById(id);
  const { rule, spark, spectrum, emission, f1 } = L;

  const NIGHT = Object.freeze({ market: "market", pulse: "pulse", regime: "regime", universe: "universe", daily: "tide-daily", alerts: "flowalerts", voldesk: "voldesk" });
  const LIVE = Object.freeze({ live: "market", breadth: "breadth", vol: "vol", strips: "strips", series: "strips:series", funds: "funds" });
  const FIRST_LIVE = Object.freeze(["live", "breadth", "vol", "strips", "series"]);
  const FIRST_NIGHT = Object.freeze(["alerts", "market", "pulse", "regime", "universe", "daily"]);
  const LK = "/api/flows/lk?k=";
  const D = {};

  const views = new Map(), makers = new Map(), stale = new Map(), asked = new Map();
  let view = "floor", raf = 0;
  const due = new Set();

  function read(path, soon) {
    return fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => {
      if (r.status === 401) { location.replace("/flows/"); return null; }
      if (soon && r.status === 404) return { status: "pending" };
      if (!r.ok) throw new Error("HTTP " + r.status);
      const at = Number(r.headers.get("X-Payload-Updated")), ff = typeof UI.freshFrom === "function" ? UI.freshFrom(r) : null;
      return r.json().then((body) => { if (body && typeof body === "object") { if (at > 0) body.__updatedAt = at; if (ff) body.__ff = ff; } return body; });
    });
  }
  const failed = (path, error) => ({ __unreadable: true, __path: path, __reason: error && error.message ? error.message : String(error) });

  function land(key, body) {
    if (body === null) return;
    if (M.unread(body) && M.okFeed(D[key])) return;
    if (key === "live" && M.behind(body, D.live)) return;
    D[key] = body;
    due.add(key);
    if (!raf) raf = requestAnimationFrame(paint);
  }

  const night = (key) => read("/api/flows/" + NIGHT[key], true).catch((e) => failed(NIGHT[key], e)).then((b) => land(key, b));

  function live(keys) {
    const ks = keys.map((k) => LIVE[k]);
    return read(LK + ks.join(","), true).then((env) => {
      if (env === null) return;
      if (ks.length === 1) { land(keys[0], env); return; }
      keys.forEach((k, i) => land(k, (env && env.keys ? UI.liveBody(env, ks[i]) : null) || { status: "pending" }));
    }).catch((e) => { for (const k of keys) land(k, failed(LIVE[k], e)); });
  }

  function need(key, again) {
    if (asked.has(key) && !again) return asked.get(key);
    const run = LIVE[key] ? live([key]) : night(key);
    asked.set(key, run);
    return run;
  }

  function retry() {
    const lost = Object.keys(D).filter((k) => M.unread(D[k])), air = lost.filter((k) => LIVE[k]);
    return Promise.all([...lost.filter((k) => NIGHT[k]).map((k) => need(k, true)), air.length ? live(air) : null]);
  }

  const strip = $("mkHero"), cells = new Map();

  const DRAW = {
    rug(el, o, tone, label) {
      const all = o.values.concat(o.v, o.band || [], o.zero ? [0] : []).filter((v) => M.num(v) !== null), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.02 || 1;
      rule(el, { lo: lo - pad, hi: hi + pad, v: o.v, tone, k: o.k, rug: o.values, band: o.band, refs: o.zero ? [{ v: 0, tall: 5 }] : o.ref !== undefined && o.ref !== null ? [{ v: o.ref, tall: 9 }] : [], tall: 15, rugTall: 10, label });
    },
    needle: (el, o, tone, label) => rule(el, { lo: -o.half, hi: o.half, v: o.v, from: 0, tone, k: 0.75, refs: o.ref === null ? [] : [{ v: o.ref, tall: 9 }], ticks: 40, major: 20, tall: 15, label }),
    crowd: (el, o, tone, label) => spectrum(el, o.values, { label }),
    emission: (el, o, tone, label) => emission(el, o.values, { lo: 0.1, hi: 2, log: true, v: o.v, label }),
    path: (el, o, tone, label) => spark(el, o.values, { tone, w: 1.3, k: 0.6, ref: o.ref, area: 0.14, n: o.n ? Math.max(o.n, o.values.length) : undefined, r: 2, top: 3, bottom: 2, right: 6, label }),
  };

  function cell(c) {
    const held = cells.get(c.k), kind = c.href ? "a" : "button";
    if (held && held.kind === kind) return held;
    const n = { kind, name: h("span", { class: "lx-st-n" }), v: h("b", { class: "lx-st-v" }), i: h("span", { class: "lx-plot lx-st-i" }), l: h("span", { class: "lx-st-l" }), r: h("span", { class: "lx-st-r" }) };
    n.el = h(kind, { class: "lx-st", "data-k": c.k, type: kind === "button" ? "button" : null }, h("span", { class: "lx-st-h" }, n.name, n.v), n.i, h("span", { class: "lx-st-f" }, n.l, n.r));
    if (kind === "button") {
      n.el.setAttribute("aria-haspopup", "dialog");
      n.el.setAttribute("aria-controls", "fxPop");
      n.el.dataset.info = UI.info(() => {
        const d = n.c;
        const go = d.go && d.go !== view ? h("button", { type: "button", class: "ui-more", onclick: () => { UI.closeInfo(); show(d.go, true); } }, "Open " + $("mkT-" + d.go).textContent) : null;
        return { title: d.title || d.name, lead: d.lead || d.none || null, facts: d.facts || [], notes: d.notes || [], node: go };
      });
    }
    cells.set(c.k, n);
    return n;
  }

  const said = (c) => c.said || (c.title || c.name) + ": " + (c.none === "" ? "not read yet" : c.none ? c.none : [c.v, c.left, c.right].filter(Boolean).join(", ") + (c.day ? ", from " + c.day : "")) + ".";

  const room = () => { for (const n of cells.values()) n.r.style.visibility = n.r.offsetTop > n.l.offsetTop + 6 ? "hidden" : ""; };
  function paintStrip() {
    const model = M.strip(D);
    let why = null;
    model.cells.forEach((c, i) => {
      const n = cell(c), waits = c.none === "";
      n.c = c;
      if (strip.children[i] !== n.el) { if (strip.children[i] && strip.children[i].classList.contains("is-wait")) strip.children[i].replaceWith(n.el); else strip.insertBefore(n.el, strip.children[i] || null); }
      if (c.href) n.el.href = c.href;
      n.el.setAttribute("aria-label", said(c));
      n.name.replaceChildren(h("span", null, c.name), c.sub ? h("i", null, c.sub) : "", c.day ? h("i", { title: "From the " + c.day + " session" }, c.day) : "");
      put(n.v, waits ? "" : c.none ? DASH : c.v, c.none ? null : c.tone);
      const quiet = c.none !== undefined && c.none !== null, again = quiet && c.none === why;
      why = quiet ? c.none : null;
      put(n.l, quiet ? (again ? "" : c.none) : c.left || "");
      put(n.r, quiet ? "" : c.right || "", c.rightTone || null);
      n.el.dataset.src = c.src || "";
      if (quiet) { if (!("rest" in n.i.dataset)) { n.i.dataset.rest = ""; n.i.replaceChildren(); n.key = null; } return; }
      delete n.i.dataset.rest;
      const key = JSON.stringify([c.inst[0], c.v, c.inst[1].v, (c.inst[1].values || []).length, M.lastOf(c.inst[1].values || [])]);
      if (n.key === key) return;
      n.key = key;
      DRAW[c.inst[0]](n.i, c.inst[1], c.tone && c.tone !== "flat" ? c.tone : "white", "");
    });
    room();
    return model;
  }

  function put(node, text, tone) {
    if (tone !== undefined) { if (tone && tone !== "flat") node.dataset.tone = tone; else delete node.dataset.tone; }
    const was = node.lxV;
    if (was === text) return;
    node.textContent = text;
    node.lxV = text;
    if (!was || !text || was === DASH || text === DASH || performance.now() - (node.lxAt || performance.now()) < 2500) { node.lxAt = node.lxAt || performance.now(); return; }
    node.lxAt = performance.now();
    node.dataset.chg = node.dataset.chg === "a" ? "b" : "a";
  }

  let newest = null;
  function paintHead() {
    const m = M.okFeed(D.market), u = M.okFeed(D.universe), n = m ? M.num(m.n) : null, meta = $("mkMeta"), status = $("mktStatus");
    const run = M.dayOf(M.okFeed(D.live)) || M.dayOf(M.okFeed(D.strips)), now = newest && run === newest && (!m || newest > m.sessionDate), late = now ? M.lateAt(M.okFeed(D.live) || M.okFeed(D.strips)) : null;
    meta.replaceChildren(...(newest ? [h("time", { datetime: newest }, M.weekday(newest) + ", " + F.day(newest)), now ? (late ? " to " + F.time(late) : " so far") : " close", n === null ? "" : " " + MID + " " + F.int(n) + " names"] : []));
    if (m) {
      UI.freshness({ sessionDate: m.sessionDate, generatedAt: m.generatedAt, updatedAt: m.__updatedAt, source: "market" });
      const verdict = typeof UI.staleness === "function" ? UI.staleness(m, Date.now(), { subject: "This market level" }) : null;
      document.body.classList.toggle("is-stale", Boolean(verdict && verdict.message));
      status.textContent = F.int(n) + " screened names, session of " + F.day(newest || m.sessionDate) + "." + (verdict && verdict.message ? " " + verdict.message : "");
    } else if (M.unread(D.market)) status.textContent = "The market level could not be read.";
    else if (D.market !== undefined) status.textContent = "No session has been measured yet.";
    if (u && u.sessionDate) root.dataset.close = u.sessionDate;
  }

  function paint() {
    raf = 0;
    const changed = new Set(due);
    due.clear();
    newest = paintStrip().newest;
    paintHead();
    for (const key of views.keys()) if (key !== view) stale.set(key, new Set([...(stale.get(key) || []), ...changed]));
    const api = views.get(view);
    if (api) api.paint(changed);
  }

  const sheets = new Map(), PHONE = matchMedia("(max-width: 899px)"), named = (rows) => rows.filter((r) => r.band === undefined).length;

  function list(host, opts, o = {}) {
    const T = UI.luxTable, inner = h("div", { class: "mk-list" }), more = h("button", { type: "button", class: "ui-more mk-more", hidden: "" }), own = { rows: [], all: false }, after = opts.fit;
    host.append(inner, more);
    opts.scroll = PHONE.matches;
    opts.fit = (shown) => {
      const rest = named(own.rows) - named(t.painted);
      more.hidden = rest <= 0 || !o.title;
      more.textContent = "+" + rest + " " + (typeof o.word === "function" ? o.word() : o.word || "more");
      if (after) after(shown, own.rows.length);
    };
    const t = T.table(inner, opts), fill = () => { opts.scroll = PHONE.matches; t.set(own.rows, { cap: PHONE.matches && !own.all ? o.few : null, all: own.every }); };
    PHONE.addEventListener("change", fill);
    more.addEventListener("click", () => {
      if (PHONE.matches) { own.all = true; fill(); return; }
      const { fit, fill: stretch, peek, on, ...rest } = opts;
      void fit; void stretch; void peek; void on;
      kit.sheet(o.title, o.title, named(own.rows) + " rows", (body) => {
        const whole = T.table(body, { ...rest, scroll: true });
        whole.set(own.rows);
        if (o.learn) o.learn().then((more) => { if (more && body.isConnected) whole.set(own.rows); });
      });
    });
    return { root: host, nodes: [inner, more], t, set(rows, all) { own.rows = rows; own.every = all || null; fill(); }, paint: () => t.paint() };
  }

  const over = (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
  function fit(el) {
    const all = el.mkSay;
    if (all) for (const text of all) { if (el.textContent !== text) el.textContent = text; if (!over(el)) break; }
    const cut = over(el), short = all && el.textContent !== all[0];
    if (cut || short) el.title = all ? all[0] : el.textContent;
    else if (el.title) el.removeAttribute("title");
    if (!el.classList.contains("lx-meta")) return;
    const way = el.querySelector("button");
    el.style.visibility = cut && !(way && way.offsetWidth) ? "hidden" : "";
  }
  let turn = 0;
  const refit = () => { room(); for (const el of root.querySelectorAll(".mk-panel:not([inert]) .ui-mod-h > :is(.ui-mod-t, .lx-meta)")) fit(el); };
  addEventListener("resize", () => { clearTimeout(turn); turn = setTimeout(refit, 160); });
  if (document.fonts) document.fonts.addEventListener("loadingdone", refit);
  const kit = {
    D, $, h, s, UI, L, F, M, MID, DASH, need, put,
    view(key, make) { makers.set(key, make); if (view === key) wake(key); },
    say(id, text, ...shorter) { const el = $("mk" + id + "T"); if (!el || !text) return; const all = [text, ...shorter.filter(Boolean)]; el.mkSay = all; fit(el); fit($("mk" + id + "M")); },
    note(id, ...nodes) { const el = $("mk" + id + "M"); if (!el) return; el.mkSay = Array.isArray(nodes[0]) ? nodes[0].filter(Boolean) : null; el.replaceChildren(...(el.mkSay ? [el.mkSay[0]] : nodes.filter((x) => x !== null && x !== undefined && x !== ""))); fit($("mk" + id + "T")); fit(el); },
    body: (id) => $("mk" + id + "B"),
    seg(id, label, items, pick, start) { const host = $("mk" + id + "S"), el = UI.segmented(label, items.map((x) => (typeof x === "string" ? { label: x } : x)), pick, start || 0); host.append(el); return el; },
    hush(host, reason, key) {
      const pane = host.closest(".mk-pane"), head = pane.querySelector(".ui-mod-h"), id = pane.id.slice(2), lost = Boolean(key && M.unread(D[key]));
      let again = head.querySelector(":scope > .mk-again");
      pane.dataset.state = "quiet";
      kit.read(id, null);
      kit.note(id);
      kit.say(id, reason + ".");
      if (!lost) { if (again) again.remove(); return; }
      if (again) return;
      again = h("button", { type: "button", class: "ui-more mk-again", onclick() { again.disabled = true; again.textContent = "Reading"; retry().then(() => { again.disabled = false; again.textContent = "Try again"; }); } }, "Try again");
      head.append(again);
    },
    back(host) {
      const pane = host.closest(".mk-pane"), again = pane.querySelector(":scope > .ui-mod-h > .mk-again");
      delete pane.dataset.state;
      if (again) again.remove();
    },
    gone(host, key, what) {
      const f = D[key];
      if (f === undefined) return true;
      if (M.okFeed(f)) return false;
      kit.hush(host, M.unread(f) ? what + " could not be read" : what + (/s$/.test(what) ? " are" : " is") + " not published yet", key);
      return true;
    },
    read(id, nodes) {
      const head = $("mk" + id + "T").parentElement;
      let line = head.querySelector(":scope > .mk-read");
      if (!nodes) { if (line) line.remove(); delete head.dataset.read; return; }
      if (!line) { line = h("p", { class: "mk-read" }); head.append(line); }
      line.replaceChildren(...nodes.filter(Boolean));
      head.dataset.read = "1";
    },
    pair: (k, v, tone) => h("span", { class: "mk-rd" }, k ? h("i", null, k) : null, h("b", { "data-tone": tone && tone !== "flat" ? tone : null }, v)),
    trace, list, phone: () => PHONE.matches,
    sheet(key, title, meta, fill) {
      if (!sheets.has(key)) sheets.set(key, L.sheet({ id: "mkSheet-" + key, title, wide: true }));
      const own = sheets.get(key);
      own.title.textContent = title;
      own.meta.textContent = meta || "";
      own.body.replaceChildren();
      own.open();
      fill(own.body);
    },
    open: (t) => "/flows/ticker/?t=" + encodeURIComponent(t),
  };

  function trace(host, svg, o) {
    const had = host.mkKey;
    if (host.mkTrace) host.mkTrace.abort();
    const ctl = new AbortController(), on = { signal: ctl.signal };
    host.mkTrace = ctl;
    const g = s("g", { class: "mk-xh", "aria-hidden": "true" }, svg), line = s("path", { class: "mk-xl", d: "" }, g), dots = s("g", null, g);
    g.style.display = "none";
    host.tabIndex = 0;
    host.setAttribute("role", "group");
    host.setAttribute("aria-roledescription", "chart");
    host.setAttribute("aria-label", o.label + " Use the arrow keys to read values.");
    let at = -1, frame = 0;
    const clear = () => { at = -1; host.mkKey = null; g.style.display = "none"; kit.read(o.id, null); if (o.off) o.off(); };
    const showAt = (i, aloud) => {
      if (i < 0 || i >= o.xs.length) return;
      at = i;
      host.mkKey = o.keys[i];
      const r = o.at(i);
      if (!r) return;
      g.style.display = "";
      line.setAttribute("d", `M${Math.round(o.xs[i]) + 0.5} ${o.top}V${o.bottom}`);
      dots.replaceChildren(...(r.dots || []).map((d) => s("circle", { cx: f1(d.x), cy: f1(d.y), r: 3, fill: L.hot(d.tone), class: "mk-xd" })));
      kit.read(o.id, r.parts);
      if (aloud) UI.announce(r.parts.map((p) => (p ? p.textContent : "")).join(" "));
    };
    const near = (e) => {
      const b = svg.getBoundingClientRect(), x = (e.clientX - b.left) * (svg.viewBox.baseVal.width / b.width), xs = o.xs;
      let lo = 0, hi = xs.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] < x) lo = m; else hi = m; }
      return Math.abs(xs[lo] - x) <= Math.abs(xs[hi] - x) ? lo : hi;
    };
    host.addEventListener("pointermove", (e) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => showAt(near(e))); }, on);
    host.addEventListener("pointerdown", (e) => showAt(near(e)), on);
    host.addEventListener("pointerleave", (e) => { cancelAnimationFrame(frame); if (e.pointerType !== "touch") clear(); }, on);
    host.addEventListener("blur", clear, on);
    host.addEventListener("keydown", (e) => {
      const last = o.xs.length - 1, to = e.key === "ArrowRight" ? Math.min(last, at < 0 ? last : at + 1) : e.key === "ArrowLeft" ? Math.max(0, at < 0 ? last : at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
      if (e.key === "Escape" && at >= 0) { e.stopPropagation(); clear(); return; }
      if (to === null) return;
      e.preventDefault();
      showAt(to, true);
    }, on);
    if (had !== undefined && had !== null) { const j = o.keys.indexOf(had); if (j < 0) clear(); else showAt(j); }
  }

  const tabs = [...document.querySelectorAll("#mkTabs [role=tab]")], stage = $("mkStage");
  const MOVED = new Map((root.dataset.moved || "").split(" ").map((x) => x.split(":")));

  function wake(key) {
    if (!makers.has(key)) return;
    if (!views.has(key)) { views.set(key, makers.get(key)($("mkP-" + key), kit)); stale.set(key, new Set(Object.keys(D))); }
    const changed = stale.get(key);
    stale.delete(key);
    if (changed) views.get(key).paint(changed);
  }

  function show(key, focus, quiet) {
    const tab = tabs.find((t) => t.dataset.tab === key) || tabs[0], was = view;
    view = tab.dataset.tab;
    stage.dataset.view = view;
    for (const t of tabs) { const on = t === tab; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; $("mkP-" + t.dataset.tab).hidden = !on; }
    if (was !== view && views.get(was) && views.get(was).leave) views.get(was).leave();
    if (focus) tab.focus();
    if (!quiet && was !== view) { try { history.replaceState(history.state, "", "#view=" + view); } catch (error) { void error; } }
    if (was !== view || !quiet) scrollTo(0, 0);
    UI.defer("mk-" + view, { when: "now", el: $("mkP-" + view), label: "The " + tab.textContent + " view" });
    wake(view);
    requestAnimationFrame(refit);
  }

  const warm = (key) => UI.defer("mk-" + key, { when: "now", label: key });
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => show(t.dataset.tab));
    t.addEventListener("pointerenter", () => warm(t.dataset.tab), { once: true });
    t.addEventListener("focus", () => warm(t.dataset.tab), { once: true });
    t.addEventListener("keydown", (e) => {
      const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
      if (to === null) return;
      e.preventDefault();
      show(tabs[(to + tabs.length) % tabs.length].dataset.tab, true);
    });
  });

  function wanted() {
    const m = /view=([a-z]+)/.exec(location.hash), word = m ? m[1] : "floor";
    if (word === "relations") {
      const field = document.querySelector('a[href="/flows/field/"]');
      if (field) { location.replace(field.href); return "floor"; }
    }
    return MOVED.get(word) || word;
  }

  Object.defineProperty(kit, "current", { get: () => view });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { marketKit: Object.freeze(kit) }));

  paintStrip();
  show(wanted(), false, true);
  addEventListener("hashchange", () => show(wanted(), false, true));
  if ($("mkRead")) UI.defer("market-read", { el: $("mkReadB"), label: "The reading" }).then(() => window.FlowsUI.marketRead.column($("mkRead")));

  for (const key of FIRST_NIGHT) need(key);
  const first = live(FIRST_LIVE);
  for (const key of FIRST_LIVE) asked.set(key, first);

  setInterval(() => { if (!document.hidden && (view === "floor" || view === "flow")) need("alerts", true); }, 60000);

  if (typeof UI.heartbeat === "function") {
    UI.heartbeat({ keys: ["market", "breadth", "strips", "funds"], nightly: ["pulse"], page: "market", onBeat: () => { if (newest) paintHead(); }, onChange(changed) {
      const keys = Array.isArray(changed) ? changed.map(String) : [], hit = Object.keys(LIVE).filter((k) => asked.has(k) && keys.some((c) => c === "live:" + LIVE[k]));
      if (hit.includes("strips") && !hit.includes("series")) hit.push("series");
      if (hit.length) live(hit.filter((k) => !(k === "live" && UI.rt && UI.rt.feeds("mk"))));
      if (keys.includes("pulse")) for (const k of FIRST_NIGHT) need(k, true);
    } });
  }
  const rail = UI.rt && UI.rt.connect({ topics: ["mk"] });
  if (rail) rail.on("mk", () => { const next = UI.rt.feeds("mk") ? UI.rt.market(M.okFeed(D.live)) : null; if (next && next !== D.live) land("live", next); });
})();
