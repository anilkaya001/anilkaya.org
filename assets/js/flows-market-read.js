(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.lux || !UI.marketArt || UI.marketRead) return;
  const { h, F, glyph } = UI, LX = UI.lux, ART = UI.marketArt;

  const PATH = "/api/flows/reading?market=1", AGAIN = 600000, LINGER = 110, REACH = 40;
  const MOST = Object.freeze({ any: 260, sectors: 280, rates: 150, five: 84, funds: 96, flagged: 84, groups: 90, calendar: 96 });
  const WEEK = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
  const DAY = /^\d{4}-\d{2}-\d{2}$/, TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/, ROOTS = new Set(["SPX", "SPXW", "NDX", "NDXP", "RUT", "RUTW", "VIX", "VIXW", "XSP"]);
  const list = (v) => (Array.isArray(v) ? v : []);
  const weekday = (d) => (typeof d === "string" && DAY.test(d) ? WEEK[new Date(d + "T12:00:00Z").getUTCDay()] : null);

  const VIEWS = Object.freeze({ breadth: "tide", funds: "tide", tide: "tide", vol: "volatility", sectors: "sectors", flagged: "flow" });
  const PAGES = Object.freeze({ boards: "/flows/long/", rates: "/flows/macro/", calendar: "/flows/events/", groups: "/flows/long/" });
  const NAMES = Object.freeze([
    [/^index\.spy/, "SPY"], [/^index\.(?:small|size)/, "IWM"], [/^index\./, "QQQ"], [/^dealers\./, "SPY"],
    [/^breadth\.lead/, "breadth.lead"], [/^groups\.lead/, "groups.lead"], [/^calendar\.report/, "calendar.report"],
  ]);

  function addressOf(id, facts) {
    const hit = NAMES.find(([re]) => re.test(id)), kind = id.split(".")[0];
    if (hit) {
      const f = hit[1].includes(".") ? facts && facts[hit[1]] : { v: hit[1] }, t = f && typeof f.v === "string" ? f.v.split(/, | and /)[0] : "";
      if (TICKER.test(t) && !ROOTS.has(t)) return "/flows/ticker/?t=" + encodeURIComponent(t);
    }
    return VIEWS[kind] ? "/flows/market/#view=" + VIEWS[kind] : PAGES[kind] || "/flows/market/";
  }

  const whenOf = (r, now = Date.now()) => { const d = weekday(r.session), day = d !== null && now - Date.parse(r.session + "T00:00:00Z") > 6 * 864e5 ? F.day(r.session) : d; return d === null ? "" : r.slot === "mid" ? day + ", " + F.time(r.generatedAt) : day + (day === d ? "\u2019s close" : ", at the close"); };
  const writtenBy = (r) => (r.by === "model" ? (r.modelName || "A model") + " chose what leads; the site wrote every sentence." : "Written from the figures; no model.");
  const whole = (t) => t.replace(/\b(Nasdaq|S&P) (?=\d)/g, "$1\u00a0").replace(/'/g, "\u2019");
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const LIMIT = /^(?:over |half is even|by size|above zero|below zero|0% is|a usual day is|a middling)/;
  const olderSaid = (r, f) => (f.session && f.session !== r.session && weekday(f.session) ? weekday(f.session) + "\u2019s close" : "");

  function yardstick(r, id, room = Infinity) {
    const f = r.facts[id];
    if (!f) return "";
    const old = olderSaid(r, f), tail = old ? " \u00b7 " + old : "", all = [f.label, f.note ? f.note[0].toUpperCase() + f.note.slice(1) : ""].filter(Boolean).join(". ");
    if (room === Infinity) return whole(cap(all) + tail + ".");
    const fits = (t) => ART.wide(t + tail) <= room, says = f.note && !LIMIT.test(f.note) ? [f.note, f.label] : [f.label, f.note];
    return whole(cap(([all, ...says].filter(Boolean).find(fits) || says[0]) + tail));
  }

  function marksOf(item) {
    let at = 0;
    return list(item.marks).filter((m) => Array.isArray(m) && m[0] >= at && m[1] > m[0] && m[1] <= item.text.length && (at = m[1]));
  }

  function prose(item, r) {
    const marks = marksOf(item), cut = Number.isInteger(item.cut) && item.cut > 0 && item.cut < item.text.length ? item.cut : item.text.length;
    const run = (from, to) => {
      const kids = [];
      let at = from;
      for (const [a, b, id] of marks) {
        if (a < from || b > to) continue;
        const f = r.facts[id], text = item.text.slice(a, b);
        kids.push(whole(item.text.slice(at, a)));
        kids.push(f ? h("a", { class: "mr-f" + (/\d/.test(text) ? " is-n" : ""), href: addressOf(id, r.facts), "data-f": id, "aria-description": [f.label, f.note, olderSaid(r, f)].filter(Boolean).join(", ") }, text) : text);
        at = b;
      }
      kids.push(whole(item.text.slice(at, to)));
      return kids;
    };
    return h("p", { class: "mr-x" }, run(0, cut), cut < item.text.length ? h("span", { class: "mr-2" }, run(cut, item.text.length)) : null);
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

  function figure(items, r, still) {
    const pic = picture(items, r);
    if (!pic) return null;
    const name = h("figcaption", { class: "mr-c" }, ART.said(pic.rest)), plot = h("a", { class: "mr-plot lx-plot", href: addressOf(pic.groups.get(pic.rest)[0], r.facts), tabindex: "-1", "aria-hidden": "true" });
    const el = h("figure", { class: "mr-g", "data-pic": pic.rest, "data-least": ART.least(pic.rest, pic.groups.get(pic.rest)) }, name, plot), now = { kind: pic.rest, id: null, drawn: null };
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
      name.textContent = id && !still ? yardstick(r, id, W || name.clientWidth || 280) : ART.said(kind);
      name.classList.toggle("is-on", Boolean(id) && !still);
      if (moved && own) own.set(paint); else lit();
    };
    return { el, plot, light, now, start() { own = LX.stage(plot, paint); } };
  }

  function wire(chips, fig, tell) {
    let timer = 0, held = null, now = null;
    const mark = (ids) => { for (const c of chips) c.classList.toggle("is-lit", ids.includes(c.dataset.f)); };
    const show = (id) => { clearTimeout(timer); if (now !== id) { now = id; if (fig) fig.light(id); tell(id); } mark(id ? [id] : []); };
    const leave = () => { clearTimeout(timer); timer = setTimeout(() => { const on = chips.find((c) => c === document.activeElement && c.matches(":focus-visible")); show(on ? on.dataset.f : null); }, LINGER); };
    for (const c of chips) {
      const id = c.dataset.f;
      c.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch") show(id); });
      c.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") leave(); });
      c.addEventListener("pointerdown", (e) => { held = e.pointerType === "touch" ? now : null; if (e.pointerType === "touch") c.dataset.touch = "1"; else delete c.dataset.touch; });
      c.addEventListener("focus", () => { if (!c.dataset.touch) show(id); });
      c.addEventListener("blur", () => { delete c.dataset.touch; leave(); });
      c.addEventListener("click", (e) => { if (c.dataset.touch && held !== id) { e.preventDefault(); show(id); } });
    }
    if (!fig) return;
    fig.plot.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch" || !fig.now.drawn) return;
      const box = fig.plot.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      let best = null, far = REACH;
      for (const m of fig.now.drawn.marks) { const d = Math.hypot(m.x - x, (m.y - y) * 0.7); if (d < far) { far = d; best = m; } }
      if (!best) { show(null); return; }
      if (!best.ids.includes(now)) show(best.ids[0]);
      mark(best.ids);
    });
    fig.plot.addEventListener("pointerleave", leave);
  }

  function block(items, r, { n = null, lead = null, cls = "", tag = "div", tell = null } = {}) {
    const fig = figure(items, r, tell !== null), own = !fig && !tell ? h("p", { class: "mr-c is-on" }) : null;
    const el = h(tag, { class: "mr-p" + (cls ? " " + cls : ""), "data-n": n }, lead ? h("p", { class: "mr-k" }, lead) : null, h("div", { class: "mr-s" }, items.map((x) => prose(x, r))), fig ? fig.el : own);
    wire([...el.querySelectorAll(".mr-f")], fig, tell || ((id) => { if (own) own.textContent = id ? yardstick(r, id, own.clientWidth || 280) : ""; }));
    return { el, start: () => { if (fig) fig.start(); } };
  }

  function rate(r) {
    const o = r.often;
    if (!o || typeof o.text !== "string") return null;
    const strip = o.k > 0 && o.on ? h("span", { class: "mr-yr", "aria-hidden": "true" }) : null;
    return { el: h("p", { class: "mr-o" }, strip, h("span", null, o.text)), start: () => { if (strip) LX.stage(strip, (host, W, H) => ART.often(host, W, H, o)); } };
  }

  const sourceOf = (r) => [r.older ? cap(r.older.said) + "." : "", r.note || "", writtenBy(r)].filter(Boolean).join(" ");
  const citedBy = (r) => [...new Set([...list(r.points), r.tension, ...list(r.watch)].filter(Boolean).flatMap((x) => marksOf(x).map((m) => m[2])))].filter((id) => r.facts[id]);
  const gapsOf = (r) => list(r.unknown).filter((u) => u && typeof u.text === "string");
  function yardsticks(r) {
    const gaps = gapsOf(r).length, rest = h("p", { "data-y": "", class: "is-on" }, sourceOf(r), gaps ? h("span", { class: "mr-gaps" }, gaps === 1 ? " One thing not known." : " " + gaps + " things not known.") : null);
    const lines = [rest, ...citedBy(r).map((id) => h("p", { "data-y": id }, yardstick(r, id)))];
    return { el: h("div", { class: "mr-y" }, lines), tell(id) { for (const p of lines) p.classList.toggle("is-on", p.dataset.y === (id || "")); } };
  }

  function argument(r, { column = false } = {}) {
    const foot = column ? yardsticks(r) : { el: h("p", { class: "mr-u is-foot" }, sourceOf(r)), tell: null }, tell = foot.tell;
    const often = rate(r), blocks = list(r.points).map((p, i) => block([p], r, { n: String(i + 1), tag: "li", tell }));
    const against = !r.tension ? null : r.tension.none ? { el: h("div", { class: "mr-p is-against is-none" }, h("p", { class: "mr-k" }, "Against it"), h("p", { class: "mr-x" }, r.tension.text)), start() {} } : block([r.tension], r, { lead: "Against it", cls: "is-against", tell });
    const watch = list(r.watch).length ? block(r.watch, r, { lead: "Watch", cls: "is-watch", tell }) : null, gaps = gapsOf(r);
    const missing = gaps.length ? h("div", { class: "mr-p is-gap" }, h("p", { class: "mr-k" }, "Not known"), h("div", { class: "mr-s" }, gaps.map((u) => h("p", { class: "mr-u" }, whole(u.text))))) : null;
    const said = r.behind ? h("p", { class: "mr-b" }, r.behind) : null;
    const el = h("div", { class: "mr-a" }, said, h("p", { class: "mr-t" }, whole(r.thesis.text)), often ? often.el : null, h("ol", { class: "mr-ps", role: "list" }, blocks.map((b) => b.el)), against ? against.el : null, watch ? watch.el : null, missing, column ? null : foot.el);
    return { el, foot: column ? foot.el : null, start() { for (const b of [often, ...blocks, against, watch]) if (b) b.start(); } };
  }

  const dressed = (() => {
    const own = document.getElementById("mrGroup"), href = own && own.dataset.css;
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return Promise.resolve(true);
    return new Promise((done) => { document.head.append(h("link", { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) })); });
  })();

  let asked = null, askedAt = 0, held = null, none = null;
  const users = new Set();
  const nightSaid = (r) => (weekday(r.night) ? "The night run after " + weekday(r.night) + " did not finish; its figures stand in." : null);
  const usable = (b) => (b && b.status === "ok" && b.reading && b.reading.thesis && typeof b.reading.thesis.text === "string" && b.reading.facts ? { ...b.reading, behind: b.behind && typeof b.behind.text === "string" ? b.behind.text : nightSaid(b.reading), facts: Object.assign(Object.create(null), b.reading.facts) } : null);
  function read(again = false) {
    if (asked && !again) return asked;
    askedAt = Date.now();
    asked = Promise.all([dressed, fetch(PATH, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((q) => (q.ok ? q.json() : null)).catch(() => null)]).then(([ready, b]) => {
      const next = ready ? usable(b) : null, key = (r) => (r ? [r.session, r.slot, r.generatedAt, r.by, r.behind, r.thesis.text].join("|") : null);
      none = next ? null : b && b.status === "pending" ? "pending" : "failed";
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
    const tile = host.closest(".hm-verdict"), box = h("section", { class: "mr", "data-place": "sheet", hidden: true, "aria-label": "Market reading" }), src = host.querySelector(":scope > .hm-verdict-src:not(.hm-night-src):not([hidden])");
    if (src) src.after(box); else host.prepend(box);
    const paint = (r) => {
      const a = argument(r);
      box.replaceChildren(h("header", { class: "mr-h" }, h("h3", null, "Market reading"), h("span", { class: "lx-meta" }, whenOf(r))), a.el);
      box.hidden = false;
      if (tile) tile.toggleAttribute("data-told", r.session === tile.dataset.brief);
      a.start();
    };
    users.add(paint);
    return read().then((r) => { if (!r) box.hidden = true; return r; });
  }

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
  const LESS = Object.freeze(["", "gaps", "gaps seconds", "gaps seconds later"]);
  const fittings = (points, all) => [
    ...Array.from({ length: all - points + 1 }, (_, i) => [all - i, 0]),
    ...Array.from({ length: points + 1 }, (_, i) => points - i).flatMap((n) => [[n, 1], [n, 2], [n, 3]]),
  ];
  function fit(box) {
    const a = box.querySelector(".mr-a"), foot = box.querySelector(".mr-y"), by = (q) => [...box.querySelectorAll(q)], own = by(".mr-ps .mr-g"), order = [...own, ...by(".is-against .mr-g"), ...by(".is-watch .mr-g")], plot = (g) => g.querySelector(".mr-plot"), least = (g) => Number(g.dataset.least);
    if (!a || box.clientHeight < 80) return;
    const H = box.clientHeight - (foot ? foot.offsetHeight + 12 : 0);
    for (const g of order) plot(g).style.height = least(g) + "px";
    let n = 0;
    for (const [some, less] of fittings(own.length, order.length)) {
      n = some;
      order.forEach((g, i) => { g.hidden = i >= some; });
      box.dataset.less = LESS[less];
      if (a.offsetHeight <= H) break;
    }
    box.toggleAttribute("data-over", a.offsetHeight > H);
    const shown = order.slice(0, n), more = share(H - a.offsetHeight, shown.map((g) => Math.max(0, (MOST[g.dataset.pic] || MOST.any) - least(g))));
    shown.forEach((g, i) => { plot(g).style.height = Math.floor(least(g) + more[i]) + "px"; });
  }

  const openings = (r) => list(r.points).map((p) => whole(Number.isInteger(p.cut) ? p.text.slice(0, p.cut) : p.text));
  function opened(host, r) {
    const line = host.querySelector(".mr-l"), room = parseFloat(getComputedStyle(host).minHeight) || 0;
    if (!line || r.behind) return;
    line.hidden = false;
    line.hidden = !openings(r).some((say) => { line.textContent = say; return host.offsetHeight <= room + 0.5; });
  }
  function column(host) {
    if (!host) return;
    const body = host.querySelector(".mk-body"), head = host.querySelector(".ui-mod-h"), meta = host.querySelector(".lx-meta"), wide = matchMedia("(min-width: 1200px) and (min-height: 760px)");
    const more = h("button", { class: "lx-ib mr-open", type: "button", "aria-label": "Open the market reading", "aria-haspopup": "dialog", title: "Open", onclick: (e) => openSheet(e.currentTarget) }, glyph("expand"));
    let r = null;
    const placed = (place) => { host.removeAttribute("data-state"); host.dataset.place = place; }, kept = (own) => { const n = own && !host.contains(document.activeElement) ? host.querySelector(".mr-open, .mr-row, .mr-none button") : null; if (n) n.focus({ preventScroll: true }); };
    const paint = () => {
      if (!r) return;
      const place = wide.matches ? "column" : "row", own = host.contains(document.activeElement);
      placed(place);
      if (meta) meta.textContent = whenOf(r);
      if (place === "row") {
        more.remove();
        body.replaceChildren(h("button", { class: "mr-row", type: "button", "aria-haspopup": "dialog", onclick: (e) => openSheet(e.currentTarget) }, h("span", { class: "mr-w" }, h("span", { class: "mr-t" }, whole(r.thesis.text)), h("span", { class: "mr-l" }, r.behind)), glyph("next")));
        opened(host, r);
      } else {
        const a = argument(r, { column: true }), box = h("div", { class: "mr", "data-place": "column" }, a.el, a.foot);
        if (head) head.append(more);
        body.replaceChildren(box);
        fit(box);
        a.start();
      }
      kept(own);
    };
    const retry = () => {
      host.dataset.state = "wait";
      read(true).then((got) => { if (!got) empty(); kept(!document.activeElement || document.activeElement === document.body); });
    };
    const empty = () => {
      placed(wide.matches ? "column" : "row");
      body.replaceChildren(h("div", { class: "mr-none" }, none === "failed" ? [h("p", null, "The reading did not load."), h("button", { class: "lx-btn", type: "button", onclick: retry }, "Retry")] : h("p", null, "The first reading comes with tonight\u2019s data.")));
    };
    users.add((next) => { r = next; paint(); });
    body.addEventListener("click", follow);
    wide.addEventListener("change", () => (r ? paint() : placed(wide.matches ? "column" : "row")));
    let last = "";
    if (window.ResizeObserver) new ResizeObserver(() => { const box = body.querySelector(".mr"), size = body.clientWidth + "x" + body.clientHeight; if (!r || size === last) return; last = size; if (box) fit(box); else opened(host, r); }).observe(body);
    return read().then((got) => { if (!got) empty(); return got; });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { marketRead: Object.freeze({ home, column, open: openSheet, pure: Object.freeze({ addressOf, whenOf, writtenBy, yardstick, marksOf, share, fittings, views: VIEWS, pages: PAGES }) }) }));
})();
