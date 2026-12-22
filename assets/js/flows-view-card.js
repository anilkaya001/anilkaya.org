(() => {
  "use strict";
  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || !UI.viewKit || !UI.payoffScene || UI.viewCard) return;
  const { F, h, s, DASH } = UI, { beam, point, svgIn, f1, smooth } = L, K = UI.viewKit, { whole, mini, ticksOf } = UI.payoffScene, $ = (id) => document.getElementById(id);
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  const show = (el, on) => { if (el && el.hidden === on) el.hidden = !on; };
  const tone = (el, v) => { if (v) { if (el.dataset.tone !== v) el.dataset.tone = v; } else if (el.dataset.tone) delete el.dataset.tone; };
  const same = (el, key) => { if (el.dataset.key === key) return true; el.dataset.key = key; return false; };
  const dollars = (v) => whole(Math.abs(v)).replace(/^[+\u2212]/, "");
  const gain = (g) => { const v = Math.expm1(g); return F.pct(v, Math.abs(v) >= 1 ? 0 : 1, true); };

  const mark = (q) => (q > 0 ? "+" : q < 0 ? UI.MINUS : "");
  const legSaid = (l) => (l.qty > 0 ? "buy " : "sell ") + Math.abs(l.qty) + " " + F.strike(l.K) + (l.type === "C" ? " call" : " put");
  const legsSaid = (card) => card.legs.map(legSaid).join(", ");
  const costRow = (card) => [card.cost < 0 ? "Pays you" : "Costs", dollars(card.cost), null];

  function pairs(box, rows) {
    while (box.childElementCount > rows.length) box.lastElementChild.remove();
    while (box.childElementCount < rows.length) box.append(h("div", null, h("dt"), h("dd")));
    rows.forEach(([label, value, kind], i) => { const [dt, dd] = box.children[i].children; put(dt, label); put(dd, value); tone(dd, kind); });
  }
  function facts(card) {
    pairs($("vwFacts"), card ? [costRow(card), ["Most it makes", card.best === null ? "no cap" : whole(card.best), "up"], ["Most it loses", whole(card.worst), "down"], [card.breakevens.length > 1 ? "Breakevens" : "Breakeven", card.breakevens.length ? card.breakevens.map((b) => F.px(b)).join(", ") : DASH, null]] : []);
  }

  function blank({ why = "", hints = [], rows = [], href = null, retry = null, name = DASH } = {}) {
    $("vwCard").dataset.empty = "";
    put($("vwCardH"), K.RANKS[0]); trade(null, why);
    put($("vwTitle"), name); show($("vwFit"), false);
    const box = $("vwWhy"), said = [why, retry ? h("button", { type: "button", class: "ui-more", id: "vwRetry", onclick: retry }, "Retry") : null].filter(Boolean);
    box.replaceChildren(...said); show(box, said.length > 0);
    $("vwGuide").replaceChildren(...hints.map((t) => h("li", null, t)));
    for (const el of [$("vwLegs").tBodies[0], $("vwOthers"), $("vwStake")]) { delete el.dataset.key; el.replaceChildren(); }
    held = null;
    for (const id of ["vwLegs", "vwUsed", "vwStakeBox"]) show($(id), false);
    pairs($("vwFigs"), rows); show($("vwFigsH"), rows.length > 0);
    facts(null);
    show($("vwLab"), !!href);
    if (href) $("vwLab").setAttribute("href", href);
  }

  function legs(card) {
    const body = $("vwLegs").tBodies[0];
    show($("vwLegs"), true);
    if (same(body, card.legs.map((l) => [l.qty, l.type, l.K, l.bid, l.ask].join(":")).join("|"))) return;
    body.replaceChildren(...card.legs.map((l) => { const buy = l.qty > 0; return h("tr", null, h("th", { scope: "row" }, h("b", { "data-tone": buy ? "up" : "down" }, buy ? "Buy" : "Sell"), " " + Math.abs(l.qty) + " \u00d7 " + F.strike(l.K) + (l.type === "C" ? " call" : " put")), h("td", { class: buy ? null : "is-used" }, F.px(l.bid)), h("td", { class: buy ? "is-used" : null }, F.px(l.ask))); }));
  }

  let held = null;
  const box = $("vwStake");
  function stake(data, card) {
    held = data ? { data, card } : null;
    show($("vwStakeBox"), !!data);
    if (!data) return;
    const cap = card.full.share > card.share + 1e-9;
    put($("vwStakeV"), F.pct(card.share, 0) + " of wealth" + (cap ? ", the cap" : ""));
    put($("vwIf"), "If the market is right instead: " + gain(card.against) + ".");
    L.stage(box, curve);
  }
  function curve(el, W, H) {
    if (!held) return;
    const { data, card } = held, us = data.at, to = us[us.length - 1], top = card.full.growth, low = -Math.max(top * 0.5, Math.min(top * 1.1, -card.against * 1.15)), wide = W >= 200;
    const y0 = 16, y1 = H - 20, X = (u) => (u / to) * W, Y = (v) => y0 + (top - v) / (top - low) * (y1 - y0), cap = card.full.share > card.share + 1e-9;
    const svg = svgIn(el, W, H, "Growth of wealth by stake. At " + F.pct(card.share, 0) + ": " + gain(card.growth) + " if you are right, " + gain(card.against) + " if the market is right.");
    const box2 = L.clip(svg, 0, 0, W, y1), line = (vs) => { const out = []; for (let i = 0; i < us.length; i++) { out.push([X(us[i]), Y(vs[i])]); if (vs[i] < low * 1.6) break; } return smooth(out); };
    s("path", { class: "lx-rule-l", d: `M0 ${Math.round(Y(0)) + 0.5}H${W}` }, svg);
    s("path", { class: "lx-ref", d: `M${Math.round(X(card.share)) + 0.5} ${f1(Y(card.growth))}V${f1(Math.min(y1, Y(card.against)))}` }, svg);
    beam(svg, line(data.against), { tone: "ice", w: 1.3, k: 0.5, clip: box2 });
    beam(svg, line(data.growth), { tone: "white", w: 1.6, k: 0.7, clip: box2 });
    if (cap) point(svg, X(card.full.share), Y(top), { tone: "flat", r: 2, k: 0 });
    point(svg, X(card.share), Y(card.growth), { tone: "white", r: 3, k: 1 });
    point(svg, X(card.share), Math.min(y1, Y(card.against)), { tone: "ice", r: 2.4, k: 0.8 });
    const w = 46, x = X(card.share), y = Y(card.growth), under = !cap && Y(0) - y > 30;
    s("text", { class: "vw-tag", x: f1(under ? Math.min(W - w / 2, Math.max(w / 2, x)) : Math.max(w, x - 9)), y: f1(under ? y + 20 : y - (cap ? 4 : 8)), "text-anchor": under ? "middle" : "end", text: gain(card.growth) }, svg);
    if (cap && wide && gain(top) !== gain(card.growth)) s("text", { class: "lx-tx-3", x: f1(Math.min(W - 40, Math.max(x + 48, X(card.full.share)))), y: 10, "text-anchor": "middle", text: gain(top) + " at " + F.pct(card.full.share, 0) }, svg);
    const step = ticksOf(0, to, wide ? 4 : 3);
    for (const u of step) {
      const x = X(u), first = u === 0, last = x > W - 22;
      if (last) continue;
      s("path", { class: "lx-rule-m", d: `M${Math.min(W - 0.5, Math.round(x) + 0.5)} ${y1 + 1}v4` }, svg);
      s("text", { class: "lx-tx-3", x: f1(x), y: H - 3, "text-anchor": first ? "start" : "middle", text: F.pct(u, 0) }, svg);
    }
  }

  const brief = (legs) => legs.map((l, i) => {
    const alike = (j) => !!legs[j] && legs[j].type === l.type, side = (l.type === "C" ? " call" : " put") + (alike(i - 1) ? "s" : "");
    return mark(l.qty) + (Math.abs(l.qty) > 1 ? Math.abs(l.qty) + "\u00d7" : "") + F.strike(l.K) + (alike(i + 1) ? "" : side);
  }).join(", ");
  function others(cards, pick, span, spot) {
    const el = $("vwOthers"), rest = cards.map((c, i) => [c, i]).filter(([, i]) => i !== pick);
    if (!same(el, rest.map(([c, i]) => i + c.name + legsSaid(c)).join("|") + span.map(Math.round).join())) el.replaceChildren(...(rest.length ? [h("h3", null, pick ? "The others" : "Next nearest"), ...rest.map(([c, i]) => {
      const spark = h("span", { class: "vw-mini", "aria-hidden": "true" }), svg = svgIn(spark, 72, 32, "");
      mini(svg, K.payPoints(c, span[0], span[1]), 72, 32, { pu: c.best === null, spot });
      return h("button", { type: "button", class: "vw-other vw-cell", "data-i": String(i) }, spark, h("span", null, h("b", null, c.name), h("small", null, brief(c.legs))), h("span", { class: "vw-of" }, h("b"), h("small")));
    })] : []));
    el.querySelectorAll(".vw-of").forEach((of, k) => { const c = rest[k][0]; put(of.firstElementChild, F.pct(c.fit, 0)); put(of.lastElementChild, (c.cost < 0 ? "pays " : "costs ") + dollars(c.cost)); });
  }

  function squeeze(flow, box) {
    const rows = [...box.querySelectorAll(".vw-other")];
    if (!rows.length || same(flow, [$("vwLegs").rows.length, $("vwUsed").textContent.length > 62, box.dataset.key, innerWidth, innerHeight].join())) return;
    const list = [box.querySelector("h3"), ...rows];
    list.forEach((e) => show(e, true));
    for (let i = rows.length; i > 0 && flow.scrollHeight > flow.clientHeight + 1; i--) { show(list[i], false); if (i === 1) show(list[0], false); }
  }

  function trade(card, why = "") {
    const el = $("vwTrade");
    show(el, !!card || !!why);
    put(el.firstElementChild, card ? card.name : "");
    put(el.lastElementChild, card ? (card.cost < 0 ? "pays you " : "costs ") + dollars(card.cost) + ", fit " + F.pct(card.fit, 0) : why);
  }

  function paint({ cards, pick, span, spot, href, kl, stakes, own }) {
    const card = cards[pick], off = Math.abs(card.used - card.cost) >= 1 && F.pct(card.usedFit, 0) !== F.pct(card.fit, 0), fit = $("vwFit");
    delete $("vwCard").dataset.empty;
    put($("vwCardH"), K.RANKS[pick]); trade(card);
    put($("vwTitle"), card.name); show($("vwWhy"), false); show(fit, true);
    if ($("vwGuide").firstChild) $("vwGuide").replaceChildren();
    put(fit.firstElementChild, F.pct(card.fit, 0));
    put(fit.lastElementChild, "of the ideal's growth" + (own ? ", " + gain(card.growth) + " of " + gain(kl) : ""));
    legs(card);
    put($("vwUsed"), off ? (card.used < 0 ? "Quotes pay more than" : "Quotes are cheaper than") + " the curve; at its " + dollars(card.used) + " the fit is " + F.pct(card.usedFit, 0) + "." : "");
    show($("vwUsed"), off);
    pairs($("vwFigs"), []); show($("vwFigsH"), false);
    facts(card);
    stake(own ? stakes : null, card);
    others(cards, pick, span, spot);
    squeeze($("vwFlow"), $("vwOthers"));
    show($("vwLab"), true);
    if ($("vwLab").getAttribute("href") !== href) $("vwLab").setAttribute("href", href);
  }

  function table(host, heads, rows) {
    const key = heads.join("|") + rows.length;
    if (host.dataset.key !== key) {
      host.dataset.key = key;
      host.replaceChildren(h("table", null, h("thead", null, h("tr", null, heads.map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, rows.map((r) => h("tr", null, r.map((_, i) => h(i ? "td" : "th", i ? null : { scope: "row" })))))));
    }
    const cells = host.querySelectorAll("tbody > tr > *");
    rows.forEach((r, i) => r.forEach((c, j) => { const el = cells[i * r.length + j], [text, kind] = Array.isArray(c) ? c : [c, null]; put(el, text); tone(el, kind); }));
  }

  let info = null;
  function about(opener, count) {
    const T = (k) => { const el = $("vwCopy").querySelector(`[data-k="${k}"]`); return el ? el.textContent.replace("{n}", F.int(count)) : ""; }, say = (...ks) => h("ul", null, ks.map((k) => h("li", null, T(k))));
    if (!info) { info = L.sheet({ id: "vwAbout", title: "How to read this page" }); info.body.classList.add("vw-about"); }
    info.body.replaceChildren(h("h3", null, "The picture"), say("line", "light", "ring", "now", "end"), h("h3", null, "The model"), say("model", "shape", "direct"), h("h3", null, "Your hand"), say("hand", "mean", "keys"), h("h3", null, "The structure"), say("ideal", "near", "cost", "rank"), h("h3", null, "The stake"), say("stake", "fit", "if", "not"));
    info.open(opener);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { viewCard: Object.freeze({ paint, blank, table, about, put, show, tone, whole, gain, legsSaid }) }));
})();
