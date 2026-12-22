(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.lux || !UI.marketArt || UI.marketRead) return;
  const { h, F, glyph } = UI, LX = UI.lux, ART = UI.marketArt;

  const PATH = "/api/flows/reading?market=1", AGAIN = 600000, LINGER = 110, REACH = 40;
  const WEEK = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
  const DAY = /^\d{4}-\d{2}-\d{2}$/, TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/, ROOTS = new Set(["SPX", "SPXW", "NDX", "NDXP", "RUT", "RUTW", "VIX", "VIXW", "XSP"]);
  const list = (v) => (Array.isArray(v) ? v : []);
  const weekday = (d) => (typeof d === "string" && DAY.test(d) ? WEEK[new Date(d + "T12:00:00Z").getUTCDay()] : null);

  const VIEWS = Object.freeze({ breadth: "tide", funds: "tide", tide: "tide", vol: "volatility", sectors: "sectors", flagged: "flow" });
  const PAGES = Object.freeze({ boards: "/flows/long/", rates: "/flows/macro/", calendar: "/flows/events/", groups: "/flows/long/" });
  const NAMES = Object.freeze([
    [/^index\.spy/, "SPY"], [/^index\.(?:small|size)/, "IWM"], [/^index\./, "QQQ"], [/^dealers\.qqq/, "QQQ"], [/^dealers\./, "SPY"],
    [/^breadth\.lead/, "breadth.lead"], [/^flagged\.lead/, "flagged.lead"], [/^groups\.lead/, "groups.lead"], [/^groups\.far/, "groups.far"], [/^calendar\.report/, "calendar.report"],
    [/^boards\.bull/, "boards.bull"], [/^boards\.bear/, "boards.bear"], [/^boards\.climb/, "boards.climb"],
  ]);

  function addressOf(id, facts) {
    const hit = NAMES.find(([re]) => re.test(id)), kind = id.split(".")[0];
    if (hit) {
      const f = hit[1].includes(".") ? facts && facts[hit[1]] : { v: hit[1] }, t = f && typeof f.v === "string" ? f.v.split(/, | and /)[0] : "";
      if (TICKER.test(t) && !ROOTS.has(t)) return "/flows/ticker/?t=" + encodeURIComponent(t);
    }
    return VIEWS[kind] ? "/flows/market/#view=" + VIEWS[kind] : id.startsWith("boards.bear") ? "/flows/short/" : PAGES[kind] || "/flows/market/";
  }

  const whenOf = (r, now = Date.now()) => { const d = weekday(r.session), day = d !== null && now - Date.parse(r.session + "T00:00:00Z") > 6 * 864e5 ? F.day(r.session) : d; return d === null ? "" : r.slot === "mid" ? day + ", " + F.time(r.generatedAt) : day + (day === d ? "\u2019s close" : ", at the close"); };
  const writtenBy = (r) => (r.by === "model" ? "Model wording" + (r.modelName ? ", " + r.modelName : "") + "; every figure printed by the site." : "Reading written from the figures; no model.");
  const whole = (t) => t.replace(/\b(Nasdaq|S&P) (?=\d)/g, "$1\u00a0");
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const LIMIT = /^(?:over |half is even|by size|above zero|below zero|0% is|a usual day is|a middling)/;
  const olderSaid = (r, f) => (f.session && f.session !== r.session && weekday(f.session) ? weekday(f.session) + "\u2019s close" : "");

  function yardstick(r, id, room) {
    const f = r.facts[id];
    if (!f) return "";
    const old = olderSaid(r, f), tail = old ? " \u00b7 " + old : "", all = [f.label, f.note].filter(Boolean).join(" \u00b7 ");
    const fits = (t) => ART.wide(t + tail) <= room, says = f.note && !LIMIT.test(f.note) ? [f.note, f.label] : [f.label, f.note];
    return cap(([all, ...says].filter(Boolean).find(fits) || says[0]) + tail);
  }

  function marksOf(item) {
    let at = 0;
    return list(item.marks).filter((m) => Array.isArray(m) && m[0] >= at && m[1] > m[0] && m[1] <= item.text.length && (at = m[1]));
  }

  function prose(item, r, lead) {
    const kids = lead ? [h("span", { class: "mr-k" }, lead), " "] : [];
    let at = 0;
    for (const [a, b, id] of marksOf(item)) {
      const f = r.facts[id], text = item.text.slice(a, b);
      kids.push(whole(item.text.slice(at, a)));
      kids.push(f ? h("a", { class: "mr-f" + (/\d/.test(text) ? " is-n" : ""), href: addressOf(id, r.facts), "data-f": id, "aria-description": [f.label, f.note, olderSaid(r, f)].filter(Boolean).join(", ") }, text) : text);
      at = b;
    }
    return h("p", { class: "mr-x" }, kids, whole(item.text.slice(at)));
  }

  function picture(items, r) {
    const ids = [...new Set(items.flatMap((x) => list(x.cites)))].filter((id) => r.facts[id]), wanted = items.map((x) => x.pic).find((p) => p && ART.holds(p, r.art));
    const rest = wanted || ids.map((id) => ART.kindOf(id, r.art)).find(Boolean) || null;
    if (!rest) return null;
    const groups = new Map();
    for (const id of ids) { const k = ART.kindOf(id, r.art, rest); if (k) groups.set(k, [...(groups.get(k) || []), id]); }
    if (!groups.has(rest)) return null;
    return { rest, groups, kind: (id) => ART.kindOf(id, r.art, rest) };
  }

  function figure(items, r) {
    const pic = picture(items, r);
    if (!pic) return null;
    const name = h("figcaption", { class: "mr-c" }, ART.said(pic.rest)), plot = h("a", { class: "mr-plot lx-plot", href: addressOf(pic.groups.get(pic.rest)[0], r.facts), tabindex: "-1", "aria-hidden": "true" });
    const el = h("figure", { class: "mr-g", "data-pic": pic.rest }, name, plot), now = { kind: pic.rest, id: null, drawn: null };
    let own = null, W = 0;
    const paint = (host, w, H) => {
      W = w;
      now.drawn = ART.draw(host, w, H, { kind: now.kind, art: r.art, facts: r.facts, ids: pic.groups.get(now.kind), slot: r.slot });
      lit();
    };
    const lit = () => {
      if (!now.drawn) return;
      let any = false;
      for (const g of now.drawn.svg.querySelectorAll(".mr-m")) { const on = now.id !== null && g.getAttribute("data-f").split(" ").includes(now.id); g.classList.toggle("is-lit", on); any = any || on; }
      now.drawn.svg.classList.toggle("has-lit", any);
    };
    const light = (id) => {
      const kind = (id && pic.kind(id)) || pic.rest, moved = kind !== now.kind;
      now.id = id;
      now.kind = kind;
      plot.href = addressOf(id || pic.groups.get(pic.rest)[0], r.facts);
      name.textContent = id ? yardstick(r, id, W || name.clientWidth || 280) : ART.said(pic.rest);
      name.classList.toggle("is-on", Boolean(id));
      if (moved && own) own.set(paint); else lit();
    };
    return { el, plot, light, now, start() { own = LX.stage(plot, paint); } };
  }

  function wire(block, fig, chips) {
    let timer = 0, held = null;
    const mark = (ids) => { for (const c of chips) c.classList.toggle("is-lit", ids.includes(c.dataset.f)); };
    const show = (id) => { clearTimeout(timer); if (fig.now.id !== id) fig.light(id); mark(id ? [id] : []); };
    const leave = () => { clearTimeout(timer); timer = setTimeout(() => { const on = chips.find((c) => c === document.activeElement && c.matches(":focus-visible")); show(on ? on.dataset.f : null); }, LINGER); };
    for (const c of chips) {
      const id = c.dataset.f;
      c.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") show(id); });
      c.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") leave(); });
      c.addEventListener("pointerdown", (e) => { held = e.pointerType === "touch" ? fig.now.id : null; if (e.pointerType === "touch") c.dataset.touch = "1"; else delete c.dataset.touch; });
      c.addEventListener("focus", () => { if (!c.dataset.touch) show(id); });
      c.addEventListener("blur", () => { delete c.dataset.touch; leave(); });
      c.addEventListener("click", (e) => { if (c.dataset.touch && held !== id) { e.preventDefault(); show(id); } });
    }
    fig.plot.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch" || !fig.now.drawn) return;
      const box = fig.plot.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      let best = null, far = REACH;
      for (const m of fig.now.drawn.marks) { const d = Math.hypot(m.x - x, (m.y - y) * 0.7); if (d < far) { far = d; best = m; } }
      if (!best) { show(null); return; }
      if (!best.ids.includes(fig.now.id)) show(best.ids[0]);
      mark(best.ids);
    });
    fig.plot.addEventListener("pointerleave", leave);
  }

  function block(items, r, { n = null, lead = null, cls = "", tag = "div" } = {}) {
    const texts = items.map((x, i) => prose(x, r, i ? null : lead)), fig = figure(items, r);
    const el = h(tag, { class: "mr-p" + (cls ? " " + cls : ""), "data-n": n }, h("div", { class: "mr-s" }, texts), fig ? fig.el : null);
    if (fig) wire(el, fig, [...el.querySelectorAll(".mr-f")]);
    return { el, start: () => { if (fig) fig.start(); } };
  }

  function argument(r) {
    const blocks = list(r.points).map((p, i) => block([p], r, { n: String(i + 1), tag: "li" })), lines = [];
    const against = r.tension && !r.tension.none ? block([r.tension], r, { lead: "Against it", cls: "is-against" }) : null, watch = list(r.watch).length ? block(r.watch, r, { lead: "Watch", cls: "is-watch" }) : null;
    if (r.tension && r.tension.none) lines.push(h("p", { class: "mr-u" }, r.tension.text));
    for (const [i, u] of list(r.unknown).entries()) lines.push(h("p", { class: "mr-u" }, i ? null : [h("span", { class: "mr-k" }, "Not known"), " "], u.title + ": " + u.reason + "."));
    const old = r.older ? cap(r.older.said) + ". " : "";
    const foot = h("p", { class: "mr-u is-foot" }, old + (r.note ? r.note + " " : "") + writtenBy(r));
    const el = h("div", { class: "mr-a" }, h("p", { class: "mr-t" }, whole(r.thesis.text)), h("ol", { class: "mr-ps", role: "list" }, blocks.map((b) => b.el)), against ? against.el : null, watch ? watch.el : null, h("div", { class: "mr-e" }, lines, foot));
    return { el, start() { for (const b of [...blocks, against, watch]) if (b) b.start(); } };
  }

  const dressed = (() => {
    const own = document.getElementById("mrGroup"), href = own && own.dataset.css;
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return Promise.resolve(true);
    return new Promise((done) => { document.head.append(h("link", { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) })); });
  })();

  let asked = null, askedAt = 0, held = null;
  const users = new Set();
  const usable = (b) => (b && b.status === "ok" && b.reading && b.reading.thesis && typeof b.reading.thesis.text === "string" && b.reading.facts ? { ...b.reading, facts: Object.assign(Object.create(null), b.reading.facts) } : null);
  function read(again = false) {
    if (asked && !again) return asked;
    askedAt = Date.now();
    asked = Promise.all([dressed, fetch(PATH, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((q) => (q.ok ? q.json() : null)).catch(() => null)]).then(([ready, b]) => {
      const next = ready ? usable(b) : null, key = (r) => (r ? [r.session, r.slot, r.generatedAt, r.by, r.thesis.text].join("|") : null);
      if (next && key(next) !== key(held)) { try { for (const u of users) u(next); held = next; } catch { return null; } }
      return held;
    });
    return asked;
  }
  const fresh = () => { if (document.visibilityState === "visible" && users.size && Date.now() - askedAt >= AGAIN) read(true); };
  document.addEventListener("visibilitychange", fresh);
  setInterval(fresh, AGAIN / 2);

  let page = null;
  function follow(e) {
    const a = e.target.closest("a[href]"), to = a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey ? new URL(a.href) : null;
    if (!to || to.pathname !== location.pathname) return;
    if (page) page.close();
    if (to.hash !== location.hash) addEventListener("hashchange", () => setTimeout(() => { const tab = document.querySelector("[role='tab'][aria-selected='true']"); if (tab) tab.focus({ preventScroll: true }); }), { once: true });
  }
  function openSheet(from) {
    if (!held) return;
    if (!page) { page = LX.sheet({ id: "mrSheet", title: "Market reading", wide: true }); page.body.addEventListener("click", follow); }
    page.meta.textContent = whenOf(held);
    const a = argument(held);
    page.body.replaceChildren(h("div", { class: "mr", "data-place": "sheet" }, a.el));
    page.open(from);
    a.start();
  }

  function home(host) {
    if (!host || host.querySelector(":scope > .mr")) return;
    const box = h("section", { class: "mr", "data-place": "sheet", hidden: true, "aria-label": "Market reading" }), src = host.querySelector(":scope > .hm-verdict-src:not(.hm-night-src):not([hidden])");
    if (src) src.after(box); else host.prepend(box);
    const paint = (r) => {
      const a = argument(r);
      box.replaceChildren(h("header", { class: "mr-h" }, h("h3", null, "Market reading"), h("span", { class: "lx-meta" }, whenOf(r))), a.el);
      box.hidden = false;
      a.start();
    };
    users.add(paint);
    return read().then((r) => { if (!r) box.hidden = true; return r; });
  }

  const LEAST = 44, MOST = Object.freeze({ five: 76, funds: 76, flagged: 76, corr: 60, groups: 76, calendar: 76 });
  function share(room, caps) {
    const out = caps.map(() => 0);
    let left = Math.max(0, room), open = caps.map((_, i) => i);
    while (left > 0.5 && open.length) {
      const each = left / open.length, full = open.filter((i) => caps[i] - out[i] <= each);
      for (const i of full.length ? full : open) { const add = full.length ? caps[i] - out[i] : each; out[i] += add; left -= add; }
      open = full.length ? open.filter((i) => !full.includes(i)) : [];
    }
    return out;
  }
  function fit(box) {
    const a = box.firstElementChild, end = box.querySelector(".mr-e"), by = (q) => [...box.querySelectorAll(q)];
    const order = [...by(".mr-ps .mr-g"), ...by(".is-against .mr-g"), ...by(".is-watch .mr-g")], plot = (g) => g.querySelector(".mr-plot"), H = box.clientHeight;
    if (!a || H < 80) return;
    for (const g of order) plot(g).style.height = LEAST + "px";
    const tries = [...order.map((_, i) => [order.length - i, false]), ...(order.length ? [[1, true]] : []), [0, false], [0, true]];
    let n = 0;
    for (const [some, short] of tries) {
      n = some;
      order.forEach((g, i) => { g.hidden = i >= some; });
      end.toggleAttribute("data-short", short);
      if (a.offsetHeight <= H) break;
    }
    box.toggleAttribute("data-over", a.offsetHeight > H);
    const shown = order.slice(0, n), more = share(H - a.offsetHeight, shown.map((g) => (MOST[g.dataset.pic] || 190) - LEAST));
    shown.forEach((g, i) => { plot(g).style.height = Math.floor(LEAST + more[i]) + "px"; });
  }

  function column(host) {
    if (!host) return;
    const body = host.querySelector(".mk-body"), meta = host.querySelector(".lx-meta"), wide = matchMedia("(min-width: 1200px) and (min-height: 760px)");
    let r = null;
    const paint = () => {
      if (!r) return;
      const was = host.dataset.place, place = wide.matches ? "column" : "row", own = body.contains(document.activeElement);
      host.removeAttribute("data-state");
      host.dataset.place = place;
      if (meta) meta.textContent = whenOf(r);
      if (place === "row") body.replaceChildren(h("button", { class: "mr-row", type: "button", "aria-haspopup": "dialog", onclick: (e) => openSheet(e.currentTarget) }, h("span", { class: "mr-t" }, whole(r.thesis.text)), glyph("next")));
      else {
        const a = argument(r), box = h("div", { class: "mr", "data-place": "column" }, a.el);
        body.replaceChildren(box);
        fit(box);
        a.start();
      }
      if (own && was !== place) body.querySelector(".mr-f, .mr-row").focus({ preventScroll: true });
    };
    users.add((next) => { r = next; paint(); });
    body.addEventListener("click", follow);
    wide.addEventListener("change", paint);
    let last = "";
    if (window.ResizeObserver) new ResizeObserver(() => { const box = body.querySelector(".mr"), size = body.clientWidth + "x" + body.clientHeight; if (box && size !== last) { last = size; fit(box); } }).observe(body);
    return read().then((got) => { if (!got) host.remove(); return got; });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { marketRead: Object.freeze({ home, column, open: openSheet, pure: Object.freeze({ addressOf, whenOf, writtenBy, yardstick, marksOf, share, views: VIEWS, pages: PAGES }) }) }));
})();
