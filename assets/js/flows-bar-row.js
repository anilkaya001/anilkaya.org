(() => {
  "use strict";
  const UI = window.FlowsUI, bar = UI && UI.bar, kit = UI && UI.barKit, R = UI && UI.readKit;
  if (!UI || !bar || !kit || !R || UI.barRow) return;
  const { h } = UI, $ = (id) => document.getElementById(id);
  const dlg = $("fxPal"), head = $("fxPalN"), body = $("fxPalB");
  if (!dlg || !head || !body) return;

  const COARSE = window.matchMedia("(pointer: coarse)"), NARROW = window.matchMedia("(max-width: 767.98px)"), KINDS = { name: "Name", verb: "How", side: "Level", date: "Date", contract: "Contract", horizon: "Over", topic: "Topic", order: "Order", measure: "Measure", scope: "Where", right: "Calls or puts", k: "Size", board: "Board", time: "Before or after", wall: "Level", greek: "Greek" };
  const S = { row: null, live: true, table: null, from: null, menu: null, chip: null, change: null };
  const list = h("div", { class: "qb-chips" }), host = h("div", { class: "qb-cr", id: "fxPalR", role: "group", "aria-label": "Read as", hidden: true }, list);
  head.after(host);

  const define = () => window.FlowsUI.defineKit || null;
  const table = () => { const x = bar.names(); if (S.from !== x) { S.from = x; S.table = R.nameTable({ t: x.t, nm: x.nm }); } return S.table; };
  const today = () => { const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); return p.slice(0, 10); };
  const read = (text, day) => { const D = define(); return R.rowOut(R.readQuestion(text, { table: table(), subject: bar.subject(), today: day || today(), keyOf: D && D.keyOfWords || (() => null), titleOf: (k) => (D && D.defOf(k) || {}).title || null })); };

  const keyed = (i, c, n) => i + ":" + c.k + ":" + n;
  const choices = (i, c) => (S.live || !S.row.asks[i] ? [] : R.optionsOf(S.row.asks[i], c, { today: S.row.today }));
  const open = (i, c) => !S.live && c.state !== "unread" && Boolean(S.row.asks[i]) && (c.k === "name" || c.k === "side" && R.levelNow(S.row.asks[i]) !== null || c.k === "contract" || choices(i, c).length > 0);

  function node(i, c, n) {
    const press = open(i, c), mark = c.k === "name" && c.state !== "unread" && c.state !== "open" && UI.asset ? UI.asset.mark(c.text.replace(/^on /, ""), { size: 16 }) : null;
    if (c.state === "unread") return h("span", { class: "qb-ch", "data-s": "unread", "data-key": keyed(i, c, n) }, h("s", null, c.text), h("span", { class: "visually-hidden" }, ", not read"));
    return h(press ? "button" : "span", { class: "qb-ch", type: press ? "button" : null, "data-s": c.state, "data-k": c.k, "data-key": keyed(i, c, n), "aria-haspopup": press ? "dialog" : null, "aria-expanded": press ? "false" : null, title: c.note || null, onclick: press ? (e) => { e.stopPropagation(); toggle(e.currentTarget, i, c); } : null },
      mark, h("span", null, c.text), c.state === "assumed" ? h("span", { class: "visually-hidden" }, ", assumed") : null, c.note ? h("small", null, c.note) : null);
  }

  function paint(row, { live = false } = {}) {
    const held = list.contains(document.activeElement) ? document.activeElement.dataset.key : null, was = S.menu ? S.chip.dataset.key : null;
    S.row = row;
    S.live = live;
    host.dataset.live = live ? "1" : "0";
    const clauses = row ? row.clauses.filter((c) => c.chips.length) : [], unread = clauses.some((c) => c.chips.some((x) => x.k === "unread"));
    host.hidden = clauses.length === 0;
    const first = NARROW.matches && unread, struck = [], word = () => h("small", { class: "qb-cw" }, "not read");
    const next = clauses.map((c) => { const i = row.clauses.indexOf(c), seen = {}; return h("span", { class: "qb-cl", "data-by": c.by || null }, c.by ? h("small", { class: "qb-cw" }, "also read") : null, c.chips.map((x) => { const n = seen[x.k] = (seen[x.k] ?? -1) + 1, el = node(i, x, n); if (first && x.k === "unread") { struck.push(el); return null; } return el; })); });
    list.replaceChildren(...(first ? [h("span", { class: "qb-cl" }, word(), struck)] : []), ...next.filter((el) => el.querySelector(".qb-ch")), ...(unread && !first ? [word()] : []));
    if (held) { const at = list.querySelector('[data-key="' + held + '"]'); if (at) at.focus({ preventScroll: true }); }
    if (was) { const at = list.querySelector('button[data-key="' + was + '"]'); if (at) { S.chip = at; at.setAttribute("aria-expanded", "true"); } else shut(); }
  }

  const clear = () => { shut(); S.row = null; host.hidden = true; list.replaceChildren(); };

  function shut(back) {
    if (!S.menu) return;
    const chip = S.chip;
    S.menu.remove();
    S.menu = S.chip = null;
    if (chip) { chip.setAttribute("aria-expanded", "false"); if (back && chip.isConnected) chip.focus({ preventScroll: true }); }
  }

  function apply(i, set) {
    const asks = R.edited(S.row.asks.map((q) => ({ ...q, unread: [], lost: [] })), i, set), text = R.sayOf(asks), key = S.chip ? S.chip.dataset.key : null;
    shut();
    if (!text) return;
    const next = read(text, S.row.today);
    paint(next);
    const at = key && list.querySelector('[data-key="' + key + '"]');
    if (at && at.focus) at.focus({ preventScroll: true });
    if (S.change) S.change(text, next);
  }

  const named = (q, c, t) => ({ names: q.names.length ? q.names.map((x, k) => (k === (c.at || 0) ? { t, state: "read" } : x)) : [{ t, state: "read" }] });

  function others(i, c) {
    const x = bar.names(), q = S.row.asks[i], have = new Set(q.names.map((n) => n.t).concat(choices(i, c).map((o) => o.text))), struck = (S.row.clauses[i] ? S.row.clauses[i].chips : []).filter((k) => k.k === "unread").flatMap((k) => k.text.toUpperCase().match(/[A-Z]{2,5}/g) || []);
    return [...new Set(struck.concat(bar.recents()))].filter((t) => x.at.has(t) && !have.has(t)).slice(0, 5).map((t) => ({ text: t, on: false, nm: x.nm[x.at.get(t)] || "", set: named(q, c, t) }));
  }

  const nearest = () => { for (const [i, c] of (S.row && !S.live ? S.row.clauses : []).entries()) for (const x of c.chips) if (x.k === "date" && x.near) { const o = choices(i, x).find((y) => y.set.when && y.set.when.from === x.near); if (o) return { day: x.near, take: () => apply(i, o.set) }; } return null; };

  function toggle(chip, i, c) {
    if (S.chip === chip) { shut(true); return; }
    shut();
    const q = S.row.asks[i], opts = c.k === "name" ? choices(i, c).concat(others(i, c)) : choices(i, c), level = c.k === "side" || c.k === "contract" ? R.levelNow(q) : null, notes = new Map((c.dates || []).map((d, k) => [k, d.n]));
    const items = h("ul", { role: "listbox", "aria-label": KINDS[c.k] || "Choices" }, opts.map((o, k) => h("li", { role: "presentation" }, h("button", { type: "button", role: "option", tabindex: "-1", "aria-selected": String(o.on), onclick: () => apply(i, o.set) }, c.k === "name" && UI.asset ? UI.asset.mark(o.text, { size: 20 }) : null, h("span", null, o.text), o.nm ? h("small", null, o.nm) : notes.has(k) ? h("small", null, notes.get(k) === 0 ? "today" : notes.get(k) + (notes.get(k) === 1 ? " session" : " sessions")) : null))));
    const field = level ? h("form", { class: "qb-lv", onsubmit: (e) => { e.preventDefault(); const v = Number(String(num.value).replace(/[$,%\s]/g, "")), set = v > 0 && v < 1e6 ? R.levelled(q, v) : null; if (set) apply(i, set); else num.setAttribute("aria-invalid", "true"); } }) : null;
    const num = level ? h("input", { type: "text", inputmode: "decimal", value: String(level.v), "aria-label": level.unit === "%" ? "Percent" : "Price", autocomplete: "off", maxlength: "10" }) : null;
    if (field) field.append(h("span", { "aria-hidden": "true" }, level.unit), num, h("button", { type: "submit" }, "Set"));
    const find = c.k === "name" ? h("input", { type: "text", class: "qb-nf", placeholder: "Another name", "aria-label": "Another name", autocomplete: "off", spellcheck: "false", maxlength: "40", oninput: () => seek() }) : null, rest = items.cloneNode ? [...items.children] : [];
    const seek = () => {
      const text = find.value.trim(), rows = text ? kit.rankBar(text, { index: bar.names(), codes: [], recent: [], subject: null, page: "", picked: false }).rows.filter((r) => r.kind === "name" && !r.open).slice(0, 5) : [];
      items.replaceChildren(...(text ? rows.map((r) => h("li", { role: "presentation" }, h("button", { type: "button", role: "option", tabindex: "-1", "aria-selected": "false", onclick: () => apply(i, named(q, c, r.t)) }, UI.asset ? UI.asset.mark(r.t, { size: 20 }) : null, h("span", null, r.t), h("small", null, r.nm || "")))) : rest));
    };
    const menu = h("div", { class: "qb-mn", role: "dialog", "aria-label": KINDS[c.k] || "Change" }, field, find, items);
    host.append(menu);
    S.menu = menu;
    S.chip = chip;
    chip.setAttribute("aria-expanded", "true");
    const a = chip.getBoundingClientRect(), b = host.getBoundingClientRect(), w = menu.offsetWidth;
    menu.style.setProperty("--x", Math.round(Math.max(8, Math.min(a.left - b.left, b.width - w - 8))) + "px");
    menu.addEventListener("keydown", (e) => {
      const at = [...items.querySelectorAll("button")], k = at.indexOf(document.activeElement);
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut(true); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const to = at[Math.max(0, Math.min(at.length - 1, k + (e.key === "ArrowDown" ? 1 : -1)))]; if (to) to.focus(); }
      else if (e.key === "Enter" && document.activeElement === find) { e.preventDefault(); if (at[0]) at[0].click(); }
      else if (e.key === "Tab") { e.preventDefault(); shut(true); }
    });
    const first = find || (level && !COARSE.matches ? num : null) || items.querySelector('[aria-selected="true"]') || items.querySelector("button");
    if (first) { first.focus({ preventScroll: true }); if (first === num) num.select(); }
  }

  list.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const all = [...list.querySelectorAll("button")], k = all.indexOf(document.activeElement);
    if (k < 0) return;
    e.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, k + (e.key === "ArrowRight" ? 1 : -1)))].focus();
  });
  dlg.addEventListener("pointerdown", (e) => { if (S.menu && !S.menu.contains(e.target) && !(S.chip && S.chip.contains(e.target))) shut(); }, true);
  dlg.addEventListener("cancel", (e) => { if (S.menu) { e.preventDefault(); e.stopImmediatePropagation(); shut(true); } }, true);
  dlg.addEventListener("close", () => shut());

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { barRow: Object.freeze({ read, paint, clear, settle: R.settle, nearest, onchange: (f) => { S.change = f; }, menu: () => Boolean(S.menu), row: () => S.row }) }));
})();
