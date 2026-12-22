(() => {
  "use strict";
  const UI = window.FlowsUI, kit = UI && UI.defineKit, bar = UI && UI.bar;
  if (!UI || !kit || !bar || UI.define) return;
  const { h, s, glyph, F, MID, clamp } = UI;
  const $ = (id) => document.getElementById(id);
  const ROOT = "#flowsMain, #fxPalA", ROW = "a, button, tr, [role=row], [data-ask-row], dl, .ui-metrics, .ftg-card, .hm-qrow";
  const FIGURE = /^[+\-\u2212\u00b1<>\u2265~]*(?:\$\d[\d,.]*\s?[KMBT]?|\d[\d,.]*\s?(?:%|x|\u00d7|pts|points|bp|d|s|h|\/1%|\/100)?)$/;
  const reads = new Map();

  const LEAVE = "svg, .ui-info, sup, .ftg-badges, .ft-claim-n, th, [role=columnheader], .hm-rk, .bd-rank, .mv-rk, .ln-l, .qb-i", ROWS = "a, li, tr, [role=row], .ui-row, section, article";
  const skip = (n) => n.matches("svg, .visually-hidden, [aria-hidden=true], [hidden], sup") || n.classList.contains("ui-roll-d");
  const plain = (el) => { let t = ""; for (const n of el.childNodes) t += n.nodeType === 3 ? n.data : n.nodeType === 1 && !skip(n) ? plain(n) : ""; return t; };
  const rolled = (el) => el.closest(".ui-roll") || el;
  const printed = (el) => { const said = el.classList.contains("ui-roll") && el.querySelector(".visually-hidden"); return (said ? said.textContent : plain(el)).replace(/\s+/g, " ").trim(); };
  const isFigure = (el) => { const t = printed(el); return t.length < 15 && FIGURE.test(t); };

  function figures(root, most) {
    const out = new Set(), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n && out.size < most; n = walk.nextNode()) {
      if (n.data.length > 24 || !/\d/.test(n.data)) continue;
      let el = rolled(n.parentElement);
      if (el.closest(LEAVE)) continue;
      for (let i = 0; i < 2 && el !== root && !isFigure(el); i++) el = el.parentElement;
      if (isFigure(el)) out.add(el);
    }
    return [...out];
  }

  const LETTER = /[A-Za-z\u03b3]/, UNIT = /^(?:pts?|points|ses\.?|bp|x|usd|trt|per 1%|now|then|ago|names?)$/i;
  const NOTE = /^(?:of \d|z [+\u2212-]?\d|\d[\d,]* (?:names?|books?|peers?|sessions?|windows?|reports?|quotes?)\b|\d+(?:st|nd|rd|th)\b)/;
  const spaced = (n) => (n.nodeType === 3 ? n.data : [...n.childNodes].map(spaced).join(" ")).replace(/\s+/g, " ").trim();
  const named = (el, text) => kit.keyOfLabel(text, (q) => Boolean(el.closest(q)));

  function labelNear(el) {
    const own = printed(el), self = FIGURE.test(own) ? null : named(el, own), none = (box, label) => ({ k: null, box, label });
    if (self) return { k: self, box: el.parentElement, label: own };
    for (let c = el, p = el.parentElement, i = 0; p && i < 4 && !p.matches(ROOT); c = p, p = p.parentElement, i++) {
      const kids = [...p.childNodes], at = kids.indexOf(c);
      for (const n of [...kids.slice(0, at).reverse(), ...kids.slice(at + 1)]) {
        const node = n.nodeType === 1, t = n.nodeType === 3 || (node && (n.matches(".ln-l") || !n.matches(LEAVE))) ? spaced(n) : "";
        if (!t || t.length > 45 || !LETTER.test(t) || UNIT.test(t) || NOTE.test(t) || FIGURE.test(t)) continue;
        const k = named(el, t) || (node && named(el, plain(n))) || (node && !figures(n, 1).length && [...n.children].map((q) => named(el, plain(q))).find(Boolean)) || null;
        if (k) return { k, box: p, label: t };
        if (!node || !figures(n, 1).length) return none(p, t);
      }
      const rest = plain(p).replace(own, "").trim(), k = rest.length < 46 ? named(el, rest) : null;
      if (k) return { k, box: p, label: rest };
      if (p.matches(ROWS)) return none(p, null);
    }
    return none(null, null);
  }

  function columnOf(el) {
    const cell = el.closest("td, [role=cell], [role=gridcell]");
    if (!cell) return null;
    const own = cell.dataset.col && kit.COLUMN_KEYS[cell.dataset.col];
    if (own) return { k: own, box: cell, label: cell.dataset.col };
    const lux = cell.dataset.k && cell.closest(".lx-table"), old = !lux && cell.tagName === "TD" && cell.closest("table"), row = old && old.tHead && old.tHead.rows[old.tHead.rows.length - 1], head = lux ? lux.querySelector('.lx-th > [data-k="' + cell.dataset.k + '"]') : row && row.cells[cell.cellIndex], label = head ? spaced(head) : "";
    return LETTER.test(label) ? { k: named(el, label), box: cell, label } : null;
  }

  const figureIn = (box, el) => (box === el || !box || isFigure(el) ? el : isFigure(box) ? box : figures(box, 1)[0] || box);

  function tickerOf(el) {
    const own = el.closest("[data-ticker], [data-flip]"), row = el.closest("a[href], tr, li, [role=row]"), link = row && (row.matches("a") ? row : row.querySelector('a[href*="/flows/ticker/?t="]'));
    if (own) return own.dataset.ticker || own.dataset.flip;
    try { const t = link && new URL(link.href, location.href).searchParams.get("t"); if (t) return t; } catch {}
    return bar.subject();
  }

  function read(from) {
    const el = rolled(from), own = el.closest("[data-ask]");
    if (own) return { by: "own", k: kit.keyOf(own.dataset.ask), box: own, label: null };
    const at = kit.PLACES.find(([q]) => el.closest(q));
    if (at) return { by: "place", k: at[1], box: el.closest(at[0]), label: at[0] };
    const col = columnOf(el);
    return col ? { by: "column", ...col } : { by: "near", ...labelNear(el) };
  }

  function resolve(from) {
    if (!(from instanceof Element) || !from.closest(ROOT) || (from.closest(LEAVE) && !from.closest("[data-ask]"))) return null;
    const { k, box, label } = read(from);
    if (!k) return null;
    const d = kit.DEFS[k], fig = figureIn(box, rolled(from));
    return { k, el: fig, label, t: k === "fundTide" && /^[A-Z]{2,5} net$/.test(label || "") ? label.slice(0, -4) : d.ask ? tickerOf(rolled(from)) : null };
  }

  function beside(hit, from) {
    const row = (from || hit.el).closest(ROW) || hit.el.parentElement, out = new Map([[hit.k, hit]]);
    if (row) for (const n of figures(row, 12)) { const x = out.size < 6 ? resolve(n) : null; if (x && !out.has(x.k)) out.set(x.k, x); }
    return [...out.values()];
  }

  function universe(k) {
    const d = kit.DEFS[k], cols = ["t", d.col, d.year].filter(Boolean).join(",");
    if (!d.col) return Promise.resolve(null);
    if (!reads.has(cols)) reads.set(cols, fetch("/api/flows/universe?cols=" + cols, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((b) => { if (!b) reads.delete(cols); return b; }));
    return reads.get(cols);
  }

  function strip(p, t) {
    const W = 320, H = 46, D = p.dist, n = D.counts.length, big = Math.max(...D.counts), step = W / n, at = (v) => clamp(((v - D.lo) / (D.hi - D.lo)) * W, 1.5, W - 1.5), svg = s("svg", { viewBox: "0 0 " + W + " " + H, class: "qd-s", role: "img", "aria-label": t && p.pct !== null ? t + " sits above " + p.pct + "% of " + p.n + " names" : "The spread across " + p.n + " names, median " + p.median });
    D.counts.forEach((c, i) => { const tall = Math.max(1.5, (c / big) * 32); if (c) s("rect", { x: i * step + 0.75, y: H - tall, width: step - 1.5, height: tall, rx: 1, class: p.value !== null && D.lo + (i + 0.5) * ((D.hi - D.lo) / n) <= p.value ? "is-under" : null }, svg); });
    const x = at(p.value === null ? D.median : p.value);
    s("line", { x1: x, x2: x, y1: p.value === null ? 12 : 8, y2: H, class: p.value === null ? "is-mid" : null }, svg);
    if (p.value !== null) s("circle", { cx: x, cy: 5, r: 3.5 }, svg);
    return svg;
  }

  const digits = (t) => String(t || "").replace(/[^\d.\u2212]/g, "");

  function place(host, hit, body) {
    const p = body ? kit.placed(hit.k, body, hit.t) : null, d = kit.DEFS[hit.k];
    if (!p || !p.dist) { host.remove(); return; }
    const day = typeof body.sessionDate === "string" ? " at the " + F.day(body.sessionDate) + " close" : "", among = p.pct + "% of " + F.int(p.n) + " names", moved = day && p.said !== null && digits(printed(hit.el)) !== digits(p.said);
    host.append(...[strip(p, hit.t), h("p", null, p.pct === null ? "The median of " + F.int(p.n) + " names is " + p.median + "." : moved ? p.said + day + ", above " + among + "." : "Above " + among + day + "."),
      p.year === null || p.pct === null ? null : h("i", { class: "qb-rail", "aria-hidden": "true" }, h("i", { style: { left: clamp(p.year, 0, 100) + "%" } })), p.year === null || p.pct === null ? null : h("p", null, "Above " + p.year + "% of its own year.")].filter(Boolean));
    host.dataset.k = d.col;
  }

  function body(hit, all) {
    const d = kit.DEFS[hit.k], q = kit.askable(hit.k, hit.t), said = printed(hit.el), host = h("div", { class: "qd-a" });
    universe(hit.k).then((b) => { if (host.isConnected || !host.childNodes.length) place(host, hit, b); });
    return h("div", { class: "qd" },
      h("p", { class: "qd-h" }, hit.t && UI.asset ? UI.asset.mark(hit.t, { size: 20 }) : null, hit.t ? h("span", null, hit.t) : null, said && said.length < 24 ? h("b", null, said) : null),
      h("p", { class: "ui-lead" }, d.what), h("p", null, d.how), d.col ? host : null,
      all.length > 1 ? h("div", { class: "qd-o", role: "group", "aria-label": "Other figures here" }, all.map((x) => h("button", { type: "button", "aria-pressed": String(x.k === hit.k), onclick: () => show(x, all) }, kit.DEFS[x.k].title))) : null,
      q ? h("button", { type: "button", class: "qd-q", onclick: () => { UI.closeInfo(); UI.shell.openPalette(q); } }, h("span", { class: "nn-app", "aria-hidden": "true" }, glyph("neuron-s")), h("span", null, q), glyph("next")) : null);
  }

  let back = null;
  function show(hit, all) {
    const el = hit.el, had = el.hasAttribute("aria-expanded"), first = !document.querySelector("#fxPop:popover-open");
    if (first) back = document.activeElement;
    el.dataset.ask = hit.k;
    UI.openInfo(el, { title: kit.DEFS[hit.k].title, node: body(hit, all) });
    if (!had) el.removeAttribute("aria-expanded");
    const pop = $("fxPop");
    if (!pop) return;
    pop.addEventListener("toggle", (e) => {
      if (e.newState !== "closed") return;
      if (!had) el.removeAttribute("aria-expanded");
      if (back && back.isConnected && (document.activeElement === document.body || pop.contains(document.activeElement))) back.focus({ preventScroll: true });
    }, { once: true });
  }

  const under = (x, y, target) => document.elementsFromPoint(x, y).find((n) => !n.matches(ROOT) && isFigure(rolled(n)) && resolve(n)) || (resolve(target) ? target : null);

  function at(el) {
    const hit = el && resolve(el);
    if (hit) show(hit, beside(hit, el));
    return Boolean(hit);
  }

  function from(el) {
    const hit = (isFigure(el) ? resolve(el) : null) || figures(el, 12).map(resolve).find(Boolean) || resolve(el);
    if (hit) show(hit, beside(hit, el));
    return Boolean(hit);
  }

  function light(on) {
    document.documentElement.classList.toggle("qb-alt", on);
    if (!on) return 0;
    const lit = [];
    for (const root of document.querySelectorAll(ROOT)) for (const el of figures(root, 600)) {
      const b = el.getBoundingClientRect();
      if (!b.width || b.bottom < 0 || b.top > window.innerHeight || el.closest("[inert]")) continue;
      const hit = resolve(el);
      if (hit) lit.push([el, hit.k]);
    }
    for (const [el, k] of lit) el.dataset.ask = k;
    return lit.length;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { define: Object.freeze({ at, from, light, figures, printed, read, resolve, under, key: (el) => { const x = resolve(el); return x ? x.k : null; } }) }));
})();
