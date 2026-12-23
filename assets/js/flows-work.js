(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.workKit, V = UI && UI.barViews, root = document.getElementById("wkMain");
  if (!root || !K || !V || UI.work) return;
  const { h, glyph, F, num } = UI, $ = (id) => document.getElementById(id);
  const stage = $("wkStage"), sum = $("wkSum"), names = $("wkNames"), ready = $("wkReady");
  const MOVE_MS = 320, EASE = "cubic-bezier(0.2, 0.9, 0.2, 1)", DRAG_PX = 6, SWIPE_PX = 44, LATE_MS = 15000, LIT_MS = 12 * 60000, HELD_MS = 60 * 60000, LIVE = ["strips", "market", "breadth", "alerts"], LAST = "fx_work_last";
  const NARROW = window.matchMedia("(max-width: 767.98px)"), SHORT = window.matchMedia("(min-width: 768px) and (max-height: 559.98px)"), CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
  const BIG = ["SPY", "QQQ", "NVDA", "AAPL", "MSFT", "AMD", "TSLA", "META", "AMZN", "GOOGL", "IWM"];
  const S = { list: [], seq: 0, at: null, alone: null, text: null, rows: {}, w: 0, h: 0, seen: null, wide: 0, tall: 0, guest: false, dims: 0, focus: null, room: null, drag: null, due: new Set(), wants: null, links: new Map(), reads: 0, marks: [] };

  const bare = (p) => ({ link: p.link, call: p.call, w: p.w });
  const own = (p) => K.codeOfPane({ link: null, call: p.call, w: null });
  const spoken = (code) => String(code || "").replace(/\./g, " ").replace(/_/g, ".");
  const nameOf = (p) => K.nameIn(p.call);
  const paneOf = (id) => S.list.find((p) => p.id === id) || null;
  const onChannel = (c) => S.list.filter((p) => p.link === c);
  const heldBy = (c) => { const p = onChannel(c)[0]; return p ? nameOf(p) : null; };
  const channels = () => K.CHANNELS.filter((c) => heldBy(c));
  const subject = () => { const p = paneOf(S.at); return (p && nameOf(p)) || heldBy("A") || (S.list.map(nameOf).find(Boolean) || null); };
  const capital = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

  function titled(v, t) {
    if (v.kind === "compare" || v.kind === "pair") return v.kind === "pair" ? "Day by day" : "Side by side";
    return capital(t && v.title.startsWith(t) ? v.title.slice(t.length).replace(/^[,\s]+/, "") : v.title);
  }
  const SIGN = /^(?:positive|negative) /i;
  const LESS = /^(?:Moves|Highest|Largest|Lowest|Smallest|Most|Implied) /;
  function shorter(full) {
    const one = full.split(", ")[0], less = one.replace(LESS, "");
    return [...new Set([full, one, capital(less), capital(less.replace(SIGN, "")), ""])];
  }
  const ageOf = (v) => { const at = Date.parse(v.at); return Number.isFinite(at) ? Date.now() - at : Infinity; };
  const lit = (v) => Boolean(v.live) && ageOf(v) < LIT_MS;
  const whenOf = (v) => ((v.live || v.running) && ageOf(v) < HELD_MS ? F.time(v.at) : v.session ? F.day(v.session) : v.at ? F.time(v.at) : "");

  const QUOTED = new Set(["odds", "contract"]);
  const stamp = (v) => (v.kind === "compare" && v.base ? [F.day(v.base)] : [v.base && QUOTED.has(v.kind) ? h("span", { class: "wk-of" }, F.day(v.base) + " quotes") : null, lit(v) ? h("i", { class: "wk-live", "aria-hidden": "true" }) : null, whenOf(v)].filter(Boolean));

  const act = (name, what, label, key) => h("button", { type: "button", "data-do": what, "aria-label": label, title: label + (key ? " (" + key + ")" : "") }, glyph(name));

  function make(p) {
    p.id = ++S.seq;
    p.letter = h("button", { type: "button", class: "wk-ch", "data-do": "link" });
    p.code = h("b", { class: "wk-code" });
    p.title = h("span", { class: "wk-t" });
    p.when = h("span", { class: "wk-at" });
    p.more = h("button", { type: "button", class: "wk-more", "data-do": "more", hidden: true });
    p.page = h("a", { class: "wk-go", "aria-label": "Open its page", title: "Open its page" }, UI.glyph("pop"));
    p.flip = act("list", "table", "As a table", "Alt T");
    p.solo = act("expand", "alone", "This pane alone", "Enter");
    p.menu = h("button", { type: "button", class: "wk-menu", "data-do": "menu", "aria-haspopup": "dialog" }, h("i", { "aria-hidden": "true" }));
    p.head = h("header", { class: "wk-h" }, p.letter, p.code, p.title, p.more, p.when, p.menu,
      h("span", { class: "wk-do" }, p.flip, act("neuron-s", "ask", "Ask about this pane", "?"), p.page, p.solo, act("x", "close", "Close the pane", "Delete")));
    p.figs = h("dl", { class: "qb-vf wk-f" });
    p.body = h("div", { class: "wk-b" });
    p.el = h("li", { class: "wk-p", id: "wkP" + p.id, tabindex: "-1", "aria-busy": "true", "data-id": String(p.id) }, p.head, p.figs, p.body);
    p.view = null; p.open = null; p.silence = null; p.table = false; p.art = null; p.rect = null; p.stale = true; p.quiet = p.thin = p.grown = false; p.cut = 0;
    return p;
  }

  const labelOf = (p, i) => spoken(own(p)) + (p.view ? ", " + titled(p.view, nameOf(p)) : "") + ". Pane " + (i + 1) + " of " + S.list.length + (p.link ? ", letter " + p.link : "") + "." + (p.view && p.view.line ? " " + p.view.line : p.silence ? " " + p.silence : "");

  function heading(p) {
    const v = p.view, t = nameOf(p), i = S.list.indexOf(p);
    p.code.textContent = spoken(own(p));
    p.when.replaceChildren(...(v ? stamp(v) : []));
    p.letter.hidden = !t;
    p.letter.textContent = p.link || "";
    p.letter.dataset.on = p.link ? "1" : "0";
    p.letter.setAttribute("aria-label", p.link ? "Letter " + p.link + ", follows " + t + ". Change the letter" : "Not linked. Give it a letter");
    p.code.title = p.link ? "Change the name" : "";
    p.letter.title = p.link ? "Panes marked " + p.link + " follow one name" : "Not linked";
    p.page.hidden = !p.open;
    if (p.open) p.page.href = p.open;
    p.el.setAttribute("aria-label", labelOf(p, i));
    p.el.dataset.kind = v ? v.kind : "none";
    p.el.dataset.shape = K.shapeOf(p.call);
    p.el.toggleAttribute("data-first", i === 0);
    p.flip.setAttribute("aria-pressed", String(p.table));
    p.menu.setAttribute("aria-label", "What to do with " + spoken(own(p)));
    named(p);
  }

  const RANGE = document.createRange(), whole = (el) => { RANGE.selectNodeContents(el); return RANGE.getBoundingClientRect().width <= el.getBoundingClientRect().width + 0.05; };
  function named(p) {
    const full = p.view ? titled(p.view, nameOf(p)) : "";
    p.title.title = full;
    for (const said of shorter(full)) { p.title.textContent = said; if (!said || whole(p.title)) break; }
  }

  const COUNTED = ".qv-cal, .is-sec, .is-fda, .is-cr, .is-led, .is-cmp", GROW = 14, GROW_WIDE = 26, WIDE = 700, THIN = 5;
  function fit(p) {
    p.cut = 0;
    if (!p.table) {
      const end = p.body.getBoundingClientRect().bottom + 0.5, cut = [];
      for (const n of p.body.querySelectorAll("li, p, .qv-stack, .is-cmp tbody tr")) if (!n.querySelector("li") && n.offsetParent && n.getBoundingClientRect().bottom > end) cut.push(n);
      for (const n of cut) n.style.visibility = "hidden";
      for (const day of p.body.querySelectorAll(".qv-cal > li")) { const rows = [...day.querySelectorAll("li")]; if (rows.length && rows.every((n) => cut.includes(n))) day.style.visibility = "hidden"; }
      p.cut = cut.filter((n) => /^(?:LI|TR)$/.test(n.tagName) && n.closest(COUNTED) && !n.matches(".qv-cal > li")).length;
    }
    p.more.hidden = !p.cut && !p.grown;
    if (!p.more.hidden) {
      p.more.textContent = p.grown ? "Less" : p.cut + " more";
      p.more.title = p.grown ? "Back to one screen" : NARROW.matches ? "Show every row" : "Show this pane alone";
    }
    if (p.view) named(p);
  }

  const DAY_W = 330, NAMED_W = 176;
  function columns(p) {
    const cal = p.body.querySelector(":scope > .qv-cal");
    if (!cal || p.table || NARROW.matches) return;
    const seen = () => [...cal.children].filter((n) => n.offsetParent).length, set = (n) => { cal.style.gridTemplateColumns = "repeat(" + n + ", minmax(0, 1fr))"; };
    if (!cal.matches(".is-ev")) {
      const gap = parseFloat(getComputedStyle(cal).columnGap) || 0, room = Math.max(1, Math.floor((p.body.clientWidth + gap) / (NAMED_W + gap)));
      cal.toggleAttribute("data-tight", room < cal.children.length);
      set(Math.min(room, seen()));
      return;
    }
    const days = seen(), end = p.body.getBoundingClientRect().bottom + 0.5, most = Math.max(1, Math.min(3, days, Math.floor(p.body.clientWidth / DAY_W)));
    for (let n = 1; n <= most; n++) { set(n); if (p.body.lastElementChild.getBoundingClientRect().bottom <= end) break; }
  }

  function largest(p) {
    const v = p.view, list = p.body.querySelector(".is-later");
    if (!list || p.table) return;
    const end = p.body.getBoundingClientRect().bottom + 0.5, n = [...list.children].filter((li) => li.getBoundingClientRect().bottom <= end).length;
    if (!n || n >= list.children.length) return;
    const keep = new Set(v.later.slice().sort((a, b) => (num(b[2]) || 0) - (num(a[2]) || 0)).slice(0, n));
    [...list.children].forEach((li, i) => { if (!keep.has(v.later[i])) li.remove(); });
  }

  function stretch(p) {
    if (p.table || NARROW.matches) return;
    const box = p.body, pair = box.querySelector(":scope > .qv-pair"), tail = pair ? pair.querySelector(":scope > ol.qv-rows, :scope > div > ol.qv-rows") : box.lastElementChild;
    if (!tail || !tail.offsetParent || !box.querySelector(".qv-rows")) return;
    const base = parseFloat(getComputedStyle(box).getPropertyValue("--qv-h")) || 24, low = () => tail.getBoundingClientRect().bottom, was = low(), free = box.getBoundingClientRect().bottom - was;
    if (free < 4) return;
    box.style.setProperty("--qv-h", base + 10 + "px");
    const lines = (low() - was) / 10, more = lines > 0 ? Math.min(Math.floor(free / lines), box.clientWidth < WIDE ? GROW : GROW_WIDE) : 0;
    if (more > 0) box.style.setProperty("--qv-h", base + more + "px"); else box.style.removeProperty("--qv-h");
  }

  function draw(p, still = false) {
    p.late = false;
    if (p.art) { p.art.destroy(); p.art = null; }
    trim(p);
    p.body.replaceChildren();
    p.body.style.removeProperty("--qv-h");
    const v = p.view;
    if (v) {
      try {
        p.art = V.draw(v, p.body, { table: p.table, rows: 34, most: true, still });
        columns(p);
        largest(p);
        stretch(p);
        fit(p);
      } catch (e) { p.art = null; p.body.replaceChildren(h("p", { class: "wk-none" }, "This pane could not be drawn.")); if (window.reportError) window.reportError(e); }
    } else if (p.silence) p.body.append(h("p", { class: "wk-none" }, p.silence), p.failed ? h("button", { type: "button", class: "ui-more", "data-do": "again", "aria-label": "Try again: " + spoken(own(p)) }, "Try again") : p.offer ? h("button", { type: "button", class: "ui-more", "data-do": "offer" }, "Show " + F.day(p.offer)) : "");
    tabs(p, p.id === S.at);
  }

  function figures(p) {
    p.figs.replaceChildren(...(p.view ? V.figures(p.view) : []));
    p.figs.hidden = !p.figs.childElementCount;
    trim(p);
  }

  function refigure(p, was) {
    const now = p.view.figures, seats = [...p.figs.children];
    if (now.length !== was.length || seats.length !== now.length) { figures(p); return; }
    now.forEach((f, i) => { if (f !== was[i]) seats[i].replaceWith(V.figures(p.view, { only: new Set([f.k]), skip: seats[i].matches(".is-lead") ? -1 : now.length })[0]); });
    trim(p);
  }

  function trim(p) {
    for (const n of p.figs.children) n.hidden = false;
    const all = [...p.figs.children].filter((n) => n.offsetParent), at = all.map((n) => n.offsetTop), rows = at.slice().sort((a, b) => a - b).filter((y, i, q) => !i || y - q[i - 1] > 6), pair = NARROW.matches && rows.length > 1 && at.filter((y) => Math.abs(y - rows[1]) <= 6).length > 1, last = rows[pair ? 1 : 0];
    if (last !== undefined) all.forEach((n, i) => { n.hidden = at[i] > last + 6; });
    p.figs.dataset.notes = all.some((n) => !n.hidden && n.querySelector(".is-note")) ? "1" : "0";
  }

  const paint = (p, still = false) => { p.el.toggleAttribute("data-stale", p.stale && Boolean(p.view)); p.el.setAttribute("aria-busy", String(p.stale && !p.view && !p.silence)); heading(p); figures(p); draw(p, still); };

  const SKIPPED = new WeakSet();
  function tabs(p, on) {
    for (const n of p.el.querySelectorAll("a[href], .qv-c, .qv-tw, .wk-b button")) {
      if (on) { if (SKIPPED.delete(n)) n.tabIndex = 0; } else if (n.closest(".wk-b")) { n.tabIndex = -1; SKIPPED.add(n); }
    }
  }

  function boxes() {
    const low = SHORT.matches && !S.alone;
    if (!low) stage.style.height = "";
    const w = Math.floor(stage.clientWidth), high = low ? LOW_STAGE : Math.floor(stage.clientHeight);
    S.wide = w; S.tall = high;
    stage.dataset.scroll = "0";
    if (w < 8 || high < 8 || !S.list.length) return null;
    if (S.alone) return S.list.map((p) => ({ id: p.id, x: 0, y: 0, w, h: high, off: p.id !== S.alone }));
    if (NARROW.matches) return S.list.map((p) => ({ id: p.id, deck: true }));
    const tight = low || high < ROOMY, key = [w, high, low, ...S.list.map((p) => { const t = asTile(p); return t.shape + t.weight + "/" + leastOf(p); })].join(" "), known = S.room && S.room.key === key ? S.room.tall : null;
    let tall = known ?? (tight ? roomier(w, high, 8) : high), out = laid(w, tall, tight || tall > high);
    if (known === null && !tight && out && !clear(out.rects)) { tall = roomier(w, high, 9); out = laid(w, tall, true); }
    S.room = { key, tall };
    if (low) { stage.style.height = tall + "px"; S.tall = tall; }
    stage.dataset.scroll = !low && tall > high ? "1" : "0";
    S.w = w; S.h = tall;
    return out ? out.rects : null;
  }
  function laid(w, tall, strict) {
    const same = S.w && S.list.every((p) => p.rect) ? new Map(S.list.map((p) => [p.id, { x: (p.rect.x * w) / S.w, y: (p.rect.y * tall) / S.h, w: (p.rect.w * w) / S.w, h: (p.rect.h * tall) / S.h }])) : null;
    const held = S.w ? new Map(S.list.filter((p) => p.rect).map((p) => [p.id, p.rect])) : null;
    const panes = S.list.map(asTile), was = S.w === w && S.h === tall ? held : same, lead = panes[0].weight >= Math.max(...panes.map((p) => p.weight));
    let out = K.tile(panes, { w, h: tall }, { gap: 1, was });
    for (let k = 0; k < 3 && lead && out && !leads(out.rects); k++) { panes[0].weight = Math.min(K.WORK.most, panes[0].weight * 1.25); for (const p of panes.slice(1)) p.weight *= 0.8; out = K.tile(panes, { w, h: tall }, { gap: 1, was }); }
    return strict && !(out && roomy(out.rects)) ? K.tile(S.list.map(asTile), { w, h: tall }, { gap: 1 }) || out : out;
  }
  const ROOMY = 480, LOW_STAGE = 640, LEAST_H = 176, LEAST_W = 236, SLIM_W = 200, LEAST_ROWS = 140, ROWS = new Set(["rank", "board", "moves", "sectors", "ledger", "relations", "cross", "reports", "events"]);
  const leastOf = (p) => (p.quiet ? 0 : p.thin || p.plain || ROWS.has(p.call.name) ? LEAST_ROWS : LEAST_H);
  const clear = (rects) => rects.every((r, i) => r.w >= SLIM_W && r.h >= leastOf(S.list[i]));
  const roomy = (rects) => rects.every((r, i) => r.w >= LEAST_W && r.h >= leastOf(S.list[i]));
  function roomier(w, high, from) {
    const panes = S.list.map(asTile);
    for (let k = from, n = 0; n < 8; n++) {
      const tall = Math.round((high * k) / 8), out = K.tile(panes, { w, h: tall }, { gap: 1 }), need = out ? Math.max(...out.rects.map((r, i) => leastOf(S.list[i]) / r.h)) : 1, thin = !out || out.rects.some((r) => r.w < LEAST_W);
      if (need <= 1 && !thin) return tall;
      k = Math.min(k + 3, Math.max(k + (thin ? 2 : 1), Math.ceil(k * need)));
    }
    return high * 3;
  }
  function asTile(p) {
    const own = K.shapeOf(p.call), shape = p.quiet ? (p.offer ? "offer" : "note") : p.thin ? "text" : own, weight = p.quiet || p.plain ? null : K.weightOf({ shape: own, weight: p.w }) * (p.thin ? 0.6 : 1);
    return { id: p.id, shape, weight: K.weightOf({ shape, weight }) };
  }
  const plain = (v) => Boolean(v) && ((v.kind === "name" && !(v.closes || []).length) || (v.kind === "vol" && !(v.tenors || []).length) || (v.kind === "compare" && (v.series || []).filter((c) => Array.isArray(c) && c.length > 1).length < 2));
  const hollow = (v) => v.kind === "move" && !(v.rows || []).length && !(v.past || []).length;
  const linesOf = (v) => (plain(v) ? 0 : v.kind === "screen" || v.kind === "partners" ? (v.rows || []).length : v.kind === "flagged" ? (v.rows || []).length * 2 : v.kind === "reports" ? (v.days || []).reduce((a, d) => a + d.n, 0) + (v.later || []).length : Infinity);
  const offered = (p, got) => (got && !got.view && got.read && K.followed(p.call, "expiry", got.read.exp) ? got.read.exp : null);
  function told(p, { view = p.view, silence = p.silence, failed = p.failed } = {}) {
    const quiet = Boolean(view ? hollow(view) : silence && !failed), flat = plain(view), thin = Boolean(view) && linesOf(view) <= THIN && K.shapeOf(p.call) !== "text", turned = quiet !== p.quiet || thin !== p.thin || flat !== Boolean(p.plain);
    p.quiet = quiet;
    p.thin = thin;
    p.plain = flat;
    p.el.toggleAttribute("data-quiet", quiet);
    return turned;
  }
  const leads = (r) => r.every((q) => q.w * q.h <= r[0].w * r[0].h * 1.08);

  function place({ moving = false, fresh = false } = {}) {
    if (fresh) for (const p of S.list) p.rect = null;
    const rects = boxes();
    if (!rects) return;
    const slow = moving && !CALM.matches && !NARROW.matches, was = slow ? new Map(S.list.map((p) => [p.id, p.shown])) : null;
    root.dataset.alone = S.alone ? "1" : "0";
    for (const r of rects) {
      const p = paneOf(r.id), css = p.el.style;
      p.el.toggleAttribute("inert", r.off === true);
      p.el.hidden = r.off === true;
      if (r.deck) { css.left = css.top = css.width = ""; css.height = p.grown ? css.height : ""; p.el.dataset.low = p.el.dataset.short = p.el.dataset.tall = "0"; p.shown = null; continue; }
      if (r.off) continue;
      css.left = r.x + "px"; css.top = r.y + "px"; css.width = r.w + "px"; css.height = r.h + "px";
      p.el.dataset.low = r.h < 236 ? "1" : "0";
      p.el.dataset.short = r.h < 316 ? "1" : "0";
      p.el.dataset.tall = r.h >= 460 && r.h > r.w * 0.86 ? "1" : "0";
      p.el.dataset.stack = r.h >= 480 && r.w < 1100 ? "1" : "0";
      if (!S.alone) p.rect = r;
      const before = p.shown;
      p.shown = r;
      p.sized = !before || before.w !== r.w || before.h !== r.h;
      if (slow && was.get(p.id)) glide(p, was.get(p.id), r);
      else if (slow && !CALM.matches) p.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOVE_MS, easing: "ease-out" });
    }
    below();
  }
  function below() { stage.dataset.more = stage.dataset.scroll === "1" && stage.scrollHeight - stage.clientHeight - stage.scrollTop > 8 ? "1" : "0"; }
  stage.addEventListener("scroll", below, { passive: true });

  function glide(p, a, b) {
    if (a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h) return;
    p.el.animate([
      { transform: "translate(" + (a.x - b.x) + "px," + (a.y - b.y) + "px)", clipPath: "inset(0 " + Math.max(0, b.w - a.w) + "px " + Math.max(0, b.h - a.h) + "px 0)" },
      { transform: "none", clipPath: "inset(0 0 0 0)" },
    ], { duration: MOVE_MS, easing: EASE });
  }

  const leading = () => (S.alone ? paneOf(S.alone) : S.list[0]);
  function lead() {
    const p = leading(), line = p && p.view ? p.view.line : p ? p.silence : null;
    root.dataset.state = p && p.view ? "ok" : p && p.silence ? "quiet" : "loading";
    if (!S.list.length) { sum.textContent = "Type a code to add the first pane."; return; }
    if (!line) return;
    const parts = line.match(/[^.!?]*(?:\.\d[^.!?]*)*[.!?]+(?:\s|$)|.+$/g) || [line], fits = () => (NARROW.matches ? sum.scrollHeight <= sum.clientHeight + 2 : sum.scrollWidth <= sum.clientWidth + 1);
    delete sum.dataset.long;
    for (let n = parts.length; n > 0; n--) {
      say(parts.slice(0, n).join("").trim());
      if (fits()) break;
      if (n === 1) sum.dataset.long = "1";
    }
    sum.title = line;
  }

  const FIGURE = /([+\u2212\u00b1]?\$?\d[\d,]*(?:\.\d+)?(?:%|\u00d7|[KMBT]\b)?)/;
  function say(line) {
    sum.replaceChildren(...line.split(FIGURE).filter(Boolean).map((x, i, all) => (FIGURE.test(x) && !/^\d{1,2}$/.test(x) && !/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) $/.test(all[i - 1] || "") ? h("b", { "data-tone": x[0] === "+" ? "up" : x[0] === "\u2212" ? "down" : null }, x) : document.createTextNode(x))));
  }

  function naming() {
    names.replaceChildren(...channels().map((c) => {
      const t = heldBy(c);
      return h("button", { type: "button", class: "wk-name", "data-ch": c, "aria-label": "Letter " + c + " follows " + t + ". Change the name", title: "Panes marked " + c + " follow " + t }, h("i", { "aria-hidden": "true" }, c), UI.asset ? UI.asset.mark(t, { size: 20 }) : null, h("b", null, t));
    }));
    const now = K.readyFor(S.list.map(bare)), one = !now && S.list.length ? K.readyLayout("name", { name: heldBy("A") }) : null, id = now ? now.id : one && K.writeLayout(one) === S.text ? "name" : null;
    for (const b of ready.children) b.setAttribute("aria-pressed", String(b.dataset.id === id));
    if (id === S.ready) return;
    S.ready = id;
    const rail = ready.parentNode, on = ready.querySelector("[aria-pressed=true]");
    if (rail.scrollWidth > rail.clientWidth + 1) rail.scrollLeft = on ? on.offsetLeft - (rail.clientWidth - on.offsetWidth) / 2 : 0;
  }

  function address(push) {
    const text = K.writeLayout(S.list.map(bare));
    if (text === S.text) return;
    S.text = text;
    const to = K.workHref(S.list.map(bare));
    history[push ? "pushState" : "replaceState"](null, "", to);
    if (S.guest && !push) return;
    S.guest = false;
    document.cookie = LAST + "=" + encodeURIComponent(text) + "; Path=/flows/work/; Max-Age=31536000; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
  }

  function join() {
    if (!UI.link) return;
    for (const [id, m] of S.links) { const p = paneOf(id); if (!p || p.link !== m.c) { m.leave(); S.links.delete(id); } }
    for (const c of channels()) {
      const had = UI.link.describe().selection || {}, t = heldBy(c);
      if (had[c] && had[c].value !== t) UI.link.emit("wk", { kind: "ticker", value: t, source: "layout" });
    }
    for (const p of S.list) {
      if (!p.link || S.links.has(p.id)) continue;
      const got = UI.link.join("wk" + p.id, { channel: p.link, kinds: ["ticker", "strike", "expiry"], on: (s) => { if (paneOf(p.id)) follow(p, s); } });
      S.links.set(p.id, { c: p.link, leave: () => got.leave() });
    }
  }

  function follow(p, s) {
    const next = K.followed(p.call, s.kind, s.value);
    if (!next || K.codeOfCall(next) === K.codeOfCall(p.call)) return;
    p.call = next;
    p.stale = true;
    p.grown = false;
    if (NARROW.matches) p.el.style.height = "";
    S.due.add(p);
    if (S.due.size === 1) queueMicrotask(settle);
  }

  function settle() {
    const list = [...S.due].filter((p) => S.list.includes(p));
    S.due.clear();
    if (!list.length) return;
    for (const p of list) if (S.list.some((q) => q !== p && q.link === p.link && own(q) === own(p) && S.list.indexOf(q) < S.list.indexOf(p))) twin(p);
    for (const p of list) if (S.list.includes(p)) { heading(p); p.el.toggleAttribute("data-stale", Boolean(p.view)); }
    S.guest = false;
    address(false);
    naming();
    dispatchEvent(new Event("fx:followed"));
    refocus();
    load(list.filter((p) => S.list.includes(p)));
  }

  function twin(p) {
    const i = S.list.indexOf(p);
    drop(p);
    S.list.splice(i, 1);
    if (S.at === p.id) { S.at = S.list.length ? S.list[Math.min(i, S.list.length - 1)].id : null; mark(); }
    if (S.alone === p.id) S.alone = null;
    place({ moving: true });
    redraw();
  }

  const heldName = (t) => !UI.asset || UI.asset.status() !== "ready" || UI.asset.rows().has(t);

  function send(p, kind, value) {
    const c = p && p.link ? p.link : "A", from = p && p.link ? "wk" + p.id : "wk";
    if (!heldBy(c)) return false;
    if (kind === "ticker") {
      const fund = K.standIn(value);
      if (fund) { UI.announce(value + " is read through " + fund + "."); value = fund; } else if (!heldName(value)) return false;
    }
    if (UI.link) {
      if (from === "wk" && !S.hub) S.hub = UI.link.join("wk", { channel: "A", kinds: ["time"], on: () => {} });
      if (from !== "wk" || c === "A") UI.link.emit(from, { kind, value, source: p ? spoken(own(p)) : "line" });
    }
    if (p && p.link) follow(p, { kind, value });
    if (!UI.link || (from === "wk" && c !== "A")) for (const q of onChannel(c)) if (q !== p) follow(q, { kind, value });
    return true;
  }

  function rename(c, t) {
    for (const q of onChannel(c)) follow(q, { kind: "ticker", value: t });
  }

  async function load(list) {
    const asked = new Map(list.map((p) => [p, own(p)])), codes = [...new Set(asked.values())];
    if (!codes.length) return true;
    S.reads++;
    const mark = performance.now(), ctl = new AbortController(), guard = setTimeout(() => ctl.abort(), LATE_MS);
    let body = null, code = 0;
    try {
      const r = await fetch("/api/flows/views", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ panes: codes }), signal: ctl.signal });
      code = r.status;
      body = r.ok ? await r.json() : null;
    } catch { body = null; }
    clearTimeout(guard);
    land(body, codes, asked, code, mark);
    return Boolean(body);
  }

  function land(body, codes, asked, code, mark) {
    const at = performance.now(), by = new Map((body && Array.isArray(body.panes) ? body.panes : []).map((x, i) => [codes[i], x]));
    if (body && body.rows) Object.assign(S.rows, body.rows);
    let turned = false;
    const again = new Set([...asked].filter(([p, c]) => p.view && p.shows === c).map(([p]) => p));
    for (const [p, c] of asked) {
      if (!S.list.includes(p) || own(p) !== c) continue;
      const got = by.get(c), other = Boolean(p.view) && p.shows !== c;
      p.shows = c;
      p.stale = false;
      p.failed = !got;
      if (got || !p.view || other) {
        p.view = got ? got.view : null;
        p.open = got && typeof got.open === "string" && got.open.startsWith("/flows/") ? got.open : null;
        p.silence = got ? got.silence : code === 401 ? "Your session has ended. Sign in again." : "This pane could not be read.";
        p.offer = offered(p, got);
        p.keys = got && Array.isArray(got.rows) ? got.rows : p.keys || [];
      }
      turned = told(p) || turned;
    }
    const wanted = turned && [...asked.keys()].includes(S.wants);
    S.wants = null;
    if (turned && !S.alone && (wanted || (!S.mine && !S.settled))) { place({ moving: true, fresh: !S.mine }); for (const p of S.list) if (!asked.has(p) && p.sized && (p.view || p.silence)) { p.sized = false; paint(p); } }
    for (const [p, c] of asked) if (S.list.includes(p) && own(p) === c) { p.sized = false; paint(p, again.has(p)); if (p.grown) grow(p); }
    S.settled = S.settled || S.list.every((p) => !p.stale);
    lead();
    const done = performance.now();
    S.marks.push({ panes: codes.length, read: Math.round(at - mark), drawn: done - at });
    if (S.marks.length > 40) S.marks.shift();
    wake();
    rail();
    tick();
    dim();
  }

  function dim() {
    clearTimeout(S.dims);
    S.dims = 0;
    let next = Infinity;
    for (const p of S.list) {
      if (!p.view || !p.view.live) continue;
      const left = LIT_MS - ageOf(p.view);
      if (left > 0) next = Math.min(next, left); else if (p.when.querySelector(".wk-live")) heading(p);
    }
    if (next < Infinity) S.dims = setTimeout(dim, next + 100);
  }

  function reorder() {
    for (const p of S.list) if (p.el.parentNode !== stage || stage.children[S.list.indexOf(p)] !== p.el) stage.insertBefore(p.el, stage.children[S.list.indexOf(p)] || null);
  }

  const plainOf = (code) => K.codeOfPane({ ...K.paneOfCode(code), link: null, w: null });

  function redraw() { for (const p of S.list) if (!p.el.hidden && (p.sized || NARROW.matches)) { p.sized = false; if (p.view || p.silence) draw(p); } }

  function changed({ push = false, moving = true, fresh = false, read = [], given = null } = {}) {
    reorder();
    place({ moving, fresh });
    for (const p of S.list) heading(p);
    redraw();
    address(push);
    naming();
    join();
    lead();
    if (!read.length) return;
    const had = given ? new Map(given.panes.map((x) => [plainOf(x.code), x])) : null, mine = had ? read.filter((p) => had.has(own(p))) : [], rest = read.filter((p) => !mine.includes(p));
    if (mine.length) land({ panes: mine.map((p) => had.get(own(p))), rows: given.rows }, mine.map(own), new Map(mine.map((p) => [p, own(p)])), 200, performance.now());
    if (rest.length) load(rest);
  }

  function open(panes, { push = false, moving = true, given = null, guest = false } = {}) {
    S.guest = guest;
    const old = new Map(S.list.map((p) => [own(p), p])), next = panes.slice(0, K.WORK.panes).map((q) => {
      const had = old.get(K.codeOfPane({ link: null, call: q.call, w: null }));
      if (had) { old.delete(own(had)); Object.assign(had, { link: q.link, w: q.w }); return had; }
      return make({ link: q.link, call: q.call, w: q.w });
    });
    for (const p of S.list) if (!next.includes(p)) drop(p);
    S.alone = null;
    S.list = next;
    if (!paneOf(S.at)) S.at = next[0] ? next[0].id : null;
    S.mine = S.settled = false;
    mark();
    const read = next.filter((p) => p.stale || p.failed), had = given && Array.isArray(given.panes) ? new Map(given.panes.map((x) => [plainOf(x.code), x])) : null;
    if (had) for (const p of read) if (had.has(own(p))) { p.offer = offered(p, had.get(own(p))); told(p, { ...had.get(own(p)), failed: false }); }
    changed({ push, moving: moving && S.w > 0, fresh: true, read, given: had && had.size ? given : null });
    if (NARROW.matches) { stage.scrollTop = 0; requestAnimationFrame(() => { stage.scrollTop = 0; }); }
  }

  function more(p) {
    if (!NARROW.matches) { alone(p); return; }
    p.grown = !p.grown;
    grow(p);
    p.more.focus({ preventScroll: true });
  }

  function grow(p) {
    p.el.style.height = "";
    draw(p);
    if (!p.grown) return;
    const need = Math.max(...[...p.body.querySelectorAll("li, p, tr, .qv-stack, .qv-c")].map((n) => n.getBoundingClientRect().bottom)) - p.body.getBoundingClientRect().bottom;
    if (need > 0) { p.el.style.height = p.el.offsetHeight + Math.ceil(need) + "px"; draw(p); }
  }

  function drop(p) {
    if (p.art) p.art.destroy();
    const m = S.links.get(p.id);
    if (m) { m.leave(); S.links.delete(p.id); }
    p.el.remove();
  }

  function add(q, given = null) {
    const code = K.codeOfPane({ link: null, call: q.call, w: null }), had = S.list.find((p) => own(p) === code);
    if (had) { focus(had); return { had: true }; }
    if (S.list.length >= K.WORK.panes) return { full: true };
    const t = K.nameIn(q.call), holds = t ? K.CHANNELS.find((c) => heldBy(c) === t) : null, free = t ? K.CHANNELS.find((c) => !heldBy(c)) : null;
    if (q.link && heldBy(q.link) && heldBy(q.link) !== t) rename(q.link, t);
    const p = make({ call: q.call, w: q.w, link: t ? q.link || holds || free || null : null });
    S.alone = null;
    S.mine = true;
    S.guest = false;
    S.list.push(p);
    changed({ read: [p], given });
    focus(p);
    return { added: p };
  }

  function close(p) {
    const i = S.list.indexOf(p);
    if (i < 0) return;
    if (S.alone === p.id) S.alone = null;
    drop(p);
    S.mine = true;
    S.guest = false;
    S.list.splice(i, 1);
    const next = S.list[Math.min(i, S.list.length - 1)] || null;
    S.at = next ? next.id : null;
    changed();
    if (next) focus(next);
  }

  function mark() { for (const p of S.list) { const on = p.id === S.at; p.el.tabIndex = on ? 0 : -1; p.el.toggleAttribute("data-at", on); tabs(p, on); } }

  function focus(p, { show = true } = {}) {
    S.at = p.id;
    mark();
    if (!p.el.contains(document.activeElement)) p.el.focus({ preventScroll: !NARROW.matches });
    if (show && NARROW.matches) p.el.scrollIntoView({ block: "start", behavior: CALM.matches ? "auto" : "smooth" });
    else if (show && stage.dataset.scroll === "1") p.el.scrollIntoView({ block: "nearest" });
  }

  function alone(p) {
    S.alone = S.alone === p.id ? null : p.id;
    if (NARROW.matches) { S.alone = null; return; }
    place({ moving: true });
    for (const q of S.list) q.sized = q.sized || !S.alone;
    redraw();
    heading(p);
    lead();
    p.solo.setAttribute("aria-label", S.alone ? "Back to every pane" : "This pane alone");
    focus(p);
    UI.announce(S.alone ? spoken(own(p)) + " alone." : "Every pane.");
  }

  function weigh(p, steps) {
    const w = K.enlarged(p.w === null ? K.weightOf({ shape: K.shapeOf(p.call), weight: null }) : p.w, steps);
    p.w = K.tenths(w);
    S.mine = true;
    S.guest = false;
    changed();
  }

  function shift(p, to) {
    const ids = K.reordered(S.list.map((q) => q.id), p.id, to);
    S.list = ids.map(paneOf);
    S.mine = true;
    S.guest = false;
    changed();
    focus(p);
    UI.announce(spoken(own(p)) + ", place " + (S.list.indexOf(p) + 1) + " of " + S.list.length + ".");
  }

  function letter(p) {
    const t = nameOf(p);
    if (!t) return;
    const all = [null, ...K.CHANNELS], next = all[(all.indexOf(p.link) + 1) % all.length], held = next ? heldBy(next) : null;
    p.link = next;
    S.guest = false;
    if (held && held !== t) { p.call = K.followed(p.call, "ticker", held) || p.call; p.stale = true; }
    changed({ moving: false, read: p.stale ? [p] : [] });
    heading(p);
  }

  function table(p) {
    if (!p.view) return;
    p.table = !p.table;
    heading(p);
    draw(p);
  }

  function menu(p) {
    const say = window.FlowsUI.workSay, i = S.list.indexOf(p), row = (text, act) => h("li", null, h("button", { type: "button", class: "wk-act", onclick: () => { say.shut(); act(); } }, text));
    if (!say) return;
    say.sheet(spoken(own(p)), [h("ul", { class: "wk-dlg-l" },
      p.view ? row(p.table ? "As a picture" : "As a table", () => table(p)) : null, row("Ask about it", () => ask(p)), p.open ? row("Open its page", () => { location.href = p.open; }) : null, nameOf(p) ? row(p.link ? "Letter " + p.link + ", change it" : "Give it a letter", () => letter(p)) : null,
      i > 0 ? row("Move it up", () => shift(p, i - 1)) : null, i < S.list.length - 1 ? row("Move it down", () => shift(p, i + 1)) : null, row("Close the pane", () => close(p)))], p.menu);
  }

  function ask(p) {
    const t = nameOf(p), about = p.view ? titled(p.view, t) : spoken(own(p));
    S.at = p.id;
    if (UI.shell) UI.shell.openPalette((t ? t + " " : "") + about.toLowerCase() + ": ");
  }

  function wake() {
    if (S.beat || !UI.heartbeat) return;
    S.beat = UI.heartbeat({
      page: "work", keys: LIVE, nightly: ["meta"],
      onBeat: ({ body, changed: moved }) => {
        const keys = (body && body.keys) || {}, late = LIVE.map((k) => ["live:" + k, keys["live:" + k] && keys["live:" + k].updatedAt]).filter(([id, at]) => at && S.rows[id] && at !== S.rows[id]), night = moved.includes("meta") || S.owed === true;
        const due = S.list.filter((p) => night || p.failed || (p.keys || []).some((k) => late.some(([id]) => id === k)));
        const seen = () => { S.owed = false; for (const [id, at] of late) S.rows[id] = at; };
        if (!due.length) { seen(); return; }
        load(due).then((ok) => { if (ok) seen(); else S.owed = night; });
      },
    });
    rail();
  }

  function rail() {
    if (!UI.rt || S.rail || !S.list.some((p) => K.TURNING.includes(p.call.name))) return;
    S.focus = heldBy("A");
    S.rail = UI.rt.connect({ topics: ["px"], focus: S.focus || undefined, primary: ["px"] });
    if (S.rail) S.rail.on("px", tick);
  }
  function refocus() {
    if (!S.rail || heldBy("A") === S.focus) return;
    const was = S.rail;
    S.rail = null;
    rail();
    was.close();
  }
  function priced(t) {
    const q = UI.rt.quote(t);
    return q ? { px: q.price, chg: num(q.prevClose) > 0 ? q.price / q.prevClose - 1 : num(q.changePct), at: q.readAt } : null;
  }
  const HOVER = matchMedia("(hover: hover)"), read = (p) => (HOVER.matches && p.body.matches(":hover")) || p.body.contains(document.activeElement);
  function tick() {
    if (!S.rail || document.hidden || !UI.rt.feeds("px")) return;
    let told = false;
    for (const p of S.list) {
      const next = K.turned(p.view, priced);
      if (next === p.view && !p.late) continue;
      if (next !== p.view) { const was = p.view.figures; p.view = next; heading(p); refigure(p, was); told = told || p === leading(); }
      if (!p.art || p.table) continue;
      if (read(p)) p.late = true; else if (p.art.turn) { p.late = false; p.art.turn(p.view); } else draw(p, true);
    }
    if (told) { lead(); if (!S.dims) dim(); }
  }

  const marker = h("i", { class: "wk-drop", "aria-hidden": "true", hidden: true });
  slabOf().append(marker);
  function slabOf() { return stage.parentNode; }

  function grab(e, p) {
    if (e.button !== 0 || S.alone || NARROW.matches || e.pointerType === "touch" || e.target.closest("button, a")) return;
    S.drag = { p, id: e.pointerId, x: e.clientX, y: e.clientY, on: false, to: null, box: null, raf: 0, at: null };
  }
  function drag(e) {
    const d = S.drag;
    if (!d || e.pointerId !== d.id) return;
    d.at = [e.clientX, e.clientY];
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_PX) return;
      d.on = true;
      d.box = stage.getBoundingClientRect();
      stage.setPointerCapture(d.id);
      root.dataset.drag = "1";
      d.p.el.dataset.held = "1";
    }
    if (!d.raf) d.raf = requestAnimationFrame(move);
  }
  function move() {
    const d = S.drag;
    if (!d) return;
    d.raf = 0;
    const [x, y] = d.at, px = x - d.box.left, py = y - d.box.top;
    d.p.el.style.transform = "translate3d(" + Math.round(x - d.x) + "px," + Math.round(y - d.y) + "px,0)";
    const over = S.list.find((q) => q.rect && px >= q.rect.x && px < q.rect.x + q.rect.w && py >= q.rect.y && py < q.rect.y + q.rect.h), to = over && over !== d.p ? over : null;
    if (to === d.to) return;
    d.to = to;
    marker.hidden = !to;
    if (to) { marker.style.transform = "translate(" + to.rect.x + "px," + to.rect.y + "px)"; marker.style.width = to.rect.w + "px"; marker.style.height = to.rect.h + "px"; }
  }
  function release(e, keep = true) {
    const d = S.drag;
    if (!d || (e && e.pointerId !== undefined && e.pointerId !== d.id)) return;
    S.drag = null;
    if (d.raf) cancelAnimationFrame(d.raf);
    if (!d.on) return;
    const r = d.p.rect, dx = d.at[0] - d.x, dy = d.at[1] - d.y;
    delete root.dataset.drag;
    delete d.p.el.dataset.held;
    d.p.el.style.transform = "";
    marker.hidden = true;
    d.p.shown = { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h };
    if (keep && d.to) shift(d.p, S.list.indexOf(d.to));
    else { place({ moving: true }); }
  }

  const cycle = () => { const kept = [...S.list.map(nameOf).filter(Boolean), ...BIG]; return [...new Set([...(S.seen || []), ...kept])]; };
  function swipe(p, way) {
    const t = nameOf(p);
    if (!t) return;
    S.seen = S.seen || cycle();
    const all = S.seen.includes(t) ? S.seen : [t, ...S.seen], next = all[(all.indexOf(t) + way + all.length) % all.length];
    if (p.link) send(p, "ticker", next); else follow(p, { kind: "ticker", value: next });
    UI.announce(next);
  }
  let touch = null;
  function thumb(e) {
    const p = paneAt(e.target);
    if (!NARROW.matches || !p || e.touches.length !== 1 || !e.target.closest(".wk-h, .wk-f") || e.target.closest("button")) { touch = null; return; }
    touch = { p, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, way: 0 };
  }
  function thumbing(e) {
    if (!touch) return;
    const dx = e.touches[0].clientX - touch.x, dy = e.touches[0].clientY - touch.y;
    if (!touch.way && Math.hypot(dx, dy) > 8) touch.way = Math.abs(dx) > Math.abs(dy) * 1.4 ? 1 : -1;
    if (touch.way !== 1) return;
    touch.dx = dx;
    touch.p.el.style.setProperty("--dx", Math.round(Math.sign(dx) * Math.min(90, Math.abs(dx) * 0.6)) + "px");
    touch.p.el.dataset.swipe = "1";
  }
  function thumbed() {
    const t = touch;
    touch = null;
    if (!t) return;
    t.p.el.style.removeProperty("--dx");
    delete t.p.el.dataset.swipe;
    if (t.way === 1 && Math.abs(t.dx) > SWIPE_PX) swipe(t.p, t.dx < 0 ? 1 : -1);
  }

  const paneAt = (n) => { const li = n && n.closest ? n.closest(".wk-p") : null; return li ? paneOf(Number(li.dataset.id)) : null; };

  function pressed(e) {
    const p = paneAt(e.target);
    if (!p) return;
    const b = e.target.closest("[data-do]");
    if (b) {
      const what = b.dataset.do;
      e.preventDefault();
      if (what === "table") table(p); else if (what === "ask") ask(p); else if (what === "alone") alone(p); else if (what === "more") more(p); else if (what === "close") close(p); else if (what === "link") letter(p); else if (what === "menu") menu(p);
      else if (what === "offer") { S.wants = p; follow(p, { kind: "expiry", value: p.offer }); }
      else if (what === "again") { p.silence = null; p.stale = true; draw(p); load([p]); }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a.qv-nm");
    if (a) {
      const t = new URL(a.href, location.href).searchParams.get("t");
      if (t && send(p, "ticker", t)) e.preventDefault();
      return;
    }
    if (e.target.closest(".wk-code") && p.link && window.FlowsUI.workSay) { window.FlowsUI.workSay.start(p.link + ": ", true); return; }
    const chart = e.target.closest(".qv-c");
    if (chart) strike(p, chart._scrubAt);
  }

  function strike(p, i) {
    const got = p.view && Number.isInteger(i) && i >= 0 ? K.pressed(p.view, i) : null;
    if (got) send(p, got.kind, got.value);
  }

  const typing = (t) => t && (t.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const WAY = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
  function keys(e) {
    if (e.defaultPrevented || typing(e.target) || e.ctrlKey || e.metaKey || document.querySelector("dialog[open]")) return;
    const p = paneAt(document.activeElement) || null, on = p && document.activeElement === p.el, k = e.key;
    if (e.altKey) {
      if (!p) return;
      if (WAY[k]) { e.preventDefault(); const to = K.beside(S.list.map((q) => q.rect).filter(Boolean), p.id, WAY[k]); if (to !== null && !S.alone && !NARROW.matches) shift(p, S.list.indexOf(paneOf(to))); else if (NARROW.matches) shift(p, S.list.indexOf(p) + (k === "ArrowUp" || k === "ArrowLeft" ? -1 : 1)); return; }
      if (e.code === "KeyT") { e.preventDefault(); table(p); } else if (e.code === "KeyL") { e.preventDefault(); letter(p); }
      return;
    }
    if (/^[1-9]$/.test(k)) { const q = S.list[Number(k) - 1]; if (q && !S.alone) { e.preventDefault(); focus(q); } return; }
    if (k === "Escape" && S.drag && S.drag.on) { e.preventDefault(); release(null, false); return; }
    if (k === "Escape" && S.alone) { e.preventDefault(); alone(paneOf(S.alone)); return; }
    if (p && k === "?") { e.preventDefault(); e.stopPropagation(); ask(p); return; }
    if (on && WAY[k] && !S.alone && !NARROW.matches) { const to = K.beside(S.list.map((q) => q.rect).filter(Boolean), p.id, WAY[k]); if (to !== null) { e.preventDefault(); focus(paneOf(to)); } return; }
    if (on && NARROW.matches && (k === "ArrowDown" || k === "ArrowUp")) { const q = S.list[S.list.indexOf(p) + (k === "ArrowDown" ? 1 : -1)]; if (q) { e.preventDefault(); focus(q); } return; }
    if (p && (k === "+" || k === "=" || k === "-" || k === "_") && !S.alone) { e.preventDefault(); weigh(p, k === "+" || k === "=" ? 1 : -1); return; }
    if (on && k === "Enter") { e.preventDefault(); alone(p); return; }
    if (on && (k === "Delete" || k === "Backspace")) { e.preventDefault(); close(p); return; }
    const chart = document.activeElement && document.activeElement.closest ? document.activeElement.closest(".qv-c") : null;
    if (chart && p && k === "Enter") { e.preventDefault(); strike(p, chart._scrubAt); return; }
    if (/^[a-z$]$/i.test(k) && !e.shiftKey === !/[A-Z]/.test(k) && window.FlowsUI.workSay) { e.preventDefault(); window.FlowsUI.workSay.start(k); }
  }

  function fromAddress() {
    const raw = location.hash.replace(/^#/, "");
    if (/^w=/.test(raw)) { const got = K.readLayout(raw.slice(2)); S.lost = got.dropped; if (got.panes.length) return got.panes; }
    const one = /^t=(.+)$/.exec(raw), t = one ? K.tickerOf(decode(one[1])) : null;
    return t && !UI.fixture.refuses(t) ? K.readyLayout("name", { name: t }) : null;
  }
  const decode = (x) => { try { return decodeURIComponent(x); } catch { return ""; } };
  function kept() {
    const m = new RegExp("(?:^|;\\s*)" + LAST + "=([^;]*)").exec(document.cookie), got = m ? K.readLayout(decode(m[1])) : null;
    return got && got.panes.length ? got.panes : null;
  }

  stage.addEventListener("click", pressed);
  stage.addEventListener("pointerdown", (e) => { const p = paneAt(e.target); if (!p) return; if (S.at !== p.id) { S.at = p.id; mark(); } if (e.target.closest(".wk-h")) grab(e, p); });
  stage.addEventListener("pointermove", drag);
  stage.addEventListener("pointerup", (e) => release(e));
  stage.addEventListener("pointercancel", (e) => release(e, false));
  stage.addEventListener("dblclick", (e) => { const p = paneAt(e.target); if (p && e.target.closest(".wk-h") && !e.target.closest("button, a")) alone(p); });
  stage.addEventListener("focusin", (e) => { const p = paneAt(e.target); if (p && S.at !== p.id) { S.at = p.id; mark(); } });
  stage.addEventListener("touchstart", thumb, { passive: true });
  stage.addEventListener("touchmove", thumbing, { passive: true });
  stage.addEventListener("touchend", thumbed);
  stage.addEventListener("touchcancel", thumbed);
  document.addEventListener("keydown", keys, true);
  ready.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) open(K.readyLayout(b.dataset.id, { name: b.dataset.id === "name" ? subject() || "NVDA" : null }), { push: true }); });
  addEventListener("popstate", () => { const next = fromAddress(); if (next && K.writeLayout(next) !== S.text) open(next); });
  addEventListener("hashchange", () => { const next = fromAddress(); if (next && K.writeLayout(next) !== S.text) open(next, { guest: true }); });

  let sized = 0;
  const resize = () => { sized = 0; const was = S.list.map((p) => p.shown); place(); if (NARROW.matches || S.list.some((p, i) => p.shown !== was[i])) redraw(); lead(); };
  new ResizeObserver(() => { const w = Math.floor(stage.clientWidth), tall = Math.floor(stage.clientHeight); if ((w !== S.wide || tall !== S.tall) && !sized) sized = requestAnimationFrame(resize); }).observe(stage);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => lead());

  const api = Object.freeze({
    add, open, close, focus: (i) => { if (S.list[i]) focus(S.list[i]); }, rename, subject, channels: () => channels().map((c) => [c, heldBy(c)]), layout: () => S.list.map(bare), text: () => S.text,
    at: () => { const p = paneOf(S.at); return p ? { link: p.link, name: nameOf(p), code: own(p) } : null; }, lost: () => S.lost || 0,
    stats: () => ({ reads: S.reads, marks: S.marks.slice(), panes: S.list.map((p) => ({ code: own(p), link: p.link, rect: p.shown, kind: p.view ? p.view.kind : null, silence: p.silence, cut: p.cut || 0, quiet: p.quiet, thin: p.thin, stale: p.stale })) }),
  });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { work: api }));

  const given = fromAddress();
  open(given || kept() || K.readyLayout("open"), { moving: false, guest: Boolean(given) });
})();
