(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || !UI.viewKit || UI.viewCard) return;
  const { F, h, s, DASH, MINUS } = UI, K = UI.viewKit, $ = (id) => document.getElementById(id);
  const usd = (v, signed) => F.unit("money", v, { signed: !!signed });
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  const same = (el, key) => { if (el.dataset.key === key) return true; el.dataset.key = key; return false; };

  const legWords = (l) => (l.qty > 0 ? "+" : MINUS) + Math.abs(l.qty) + " " + (l.type === "C" ? "call " : "put ") + F.strike(l.K);
  const legsSaid = (card) => card.legs.map(legWords).join(", ");
  const costSaid = (card) => (card.cost >= 0 ? "Costs " : "Pays ") + usd(Math.abs(card.cost));

  function spark(card, [a, b]) {
    const W = 72, H = 28, xs = [a, ...card.legs.map((l) => l.K), ...card.breakevens, b].filter((x) => x >= a && x <= b).sort((x, y) => x - y), ys = xs.map((x) => K.payAt(card, x));
    const hi = Math.max(...ys, 0), lo = Math.min(...ys, 0), y = (v) => Math.round((3 + (hi - v) / (hi - lo || 1) * (H - 6)) * 10) / 10, x = (p) => Math.round((p - a) / (b - a) * W * 10) / 10;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "vw-spark", "aria-hidden": "true" });
    s("path", { d: `M0 ${y(0)}H${W}`, class: "vw-spark-0" }, svg);
    s("path", { d: "M" + xs.map((p, i) => x(p) + " " + y(ys[i])).join("L"), class: "vw-spark-1" }, svg);
    return svg;
  }

  function strip(name, line, fit) {
    const [a, b, c] = $("vwStrip").children;
    put(a, name); put(b, line); put(c, fit);
  }
  function blank(why, hints = []) {
    $("vwCard").dataset.empty = "";
    put($("vwTitle"), DASH); put($("vwFit").firstElementChild, DASH); put($("vwWhy"), why || "");
    $("vwGuide").replaceChildren(...hints.map((t) => h("li", null, t)));
    for (const id of ["vwLegs", "vwFigs", "vwOthers", "vwStake"]) { delete $(id).dataset.key; $(id).replaceChildren(); }
    $("vwLab").hidden = true; $("vwStakeBox").hidden = true;
    strip(why || DASH, hints[0] || "", "");
  }
  function table(host, heads, rows) {
    const key = heads.join("|") + rows.length;
    if (host.dataset.key !== key) {
      host.dataset.key = key;
      host.replaceChildren(h("table", null, h("thead", null, h("tr", null, heads.map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, rows.map((r) => h("tr", null, r.map((_, i) => h(i ? "td" : "th", i ? null : { scope: "row" })))))));
    }
    const cells = host.querySelectorAll("tbody > tr > *");
    rows.forEach((r, i) => r.forEach((c, j) => put(cells[i * r.length + j], c)));
  }

  let held = null;
  function stake(data, card, kl, cap) {
    held = data ? { data, card, kl, cap } : null;
    $("vwStakeBox").hidden = !data;
    if (data) curve();
  }
  function curve() {
    const box = $("vwStake"), W = box.clientWidth, H = box.clientHeight;
    if (!held || W < 120 || H < 48) { delete box.dataset.key; box.replaceChildren(); return; }
    const { data, card, kl, cap } = held, us = data.at, to = us[us.length - 1], vs = data.growth.map((v) => v / kl), low = Math.max(-0.45, Math.min(0, ...vs));
    if (same(box, [W, H, kl.toFixed(7), card.share.toFixed(5), card.fit.toFixed(5), low.toFixed(3)].join())) return;
    const r = (v) => Math.round(v * 10) / 10, x = (u) => r(u / to * W), y = (v) => r(17 + (1 - v) / (1 - low) * (H - 35)), at = Math.min(card.share, cap), tall = y(low);
    const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Growth peaks at " + F.pct(card.fit, 0) + " of what your view is worth, with " + F.pct(card.share, 0) + " of wealth at risk." });
    const points = [];
    for (let i = 0; i < us.length; i++) {
      if (vs[i] >= low) { points.push([us[i], vs[i]]); continue; }
      const k = (low - vs[i - 1]) / (vs[i] - vs[i - 1]);
      points.push([us[i - 1] + (us[i] - us[i - 1]) * k, low]);
      break;
    }
    const path = "M" + points.map(([u, v]) => x(u) + " " + y(v)).join("L"), end = x(points[points.length - 1][0]);
    s("path", { d: path + `L${end} ${y(0)}L0 ${y(0)}Z`, class: "vw-stake-a" }, svg);
    s("path", { d: `M0 ${y(1)}H${W}`, class: "vw-stake-c" }, svg);
    s("path", { d: `M0 ${y(0)}H${W}`, class: "vw-stake-0" }, svg);
    s("path", { d: `M${x(at)} ${y(card.fit)}V${tall}`, class: "vw-stake-c" }, svg);
    s("path", { d: path, class: "vw-stake-1" }, svg);
    s("circle", { cx: x(card.share), cy: y(card.fit), r: 3.5, class: "vw-stake-d" }, svg);
    s("text", { x: 0, y: y(1) - 6, class: "vw-stake-t", text: "All your view is worth" }, svg);
    s("text", { x: x(at), y: H - 3, class: "vw-stake-n", "text-anchor": "middle", text: (card.share > cap ? "capped at " : "") + F.pct(at, 0) + " of wealth" }, svg);
    box.replaceChildren(svg);
  }
  if (window.ResizeObserver) new ResizeObserver(curve).observe($("vwStake"));

  const figure = (label, value, tone, note) => h("div", tone ? { "data-tone": tone } : null, h("dt", null, label), h("dd", null, value, note ? h("small", null, note) : null));

  function paint({ cards, pick, span, cap, href, kl, stakes, settled }) {
    const card = cards[pick], fit = F.pct(card.fit, 0), debit = card.cost >= 0, be = card.breakevens;
    delete $("vwCard").dataset.empty;
    put($("vwTitle"), card.name); put($("vwFit").firstElementChild, fit); put($("vwWhy"), "");
    if ($("vwGuide").firstChild) $("vwGuide").replaceChildren();
    strip(card.name, costSaid(card), fit + " fit");
    const legs = $("vwLegs"), figs = $("vwFigs"), others = $("vwOthers"), lab = $("vwLab");
    if (!same(legs, card.legs.map((l) => l.qty + l.type + l.K + ":" + l.bid + ":" + l.ask).join("|")))
      legs.replaceChildren(...card.legs.map((l) => h("li", { "data-side": l.qty > 0 ? "buy" : "sell" }, h("i", { "aria-hidden": "true" }), h("b", null, legWords(l)), h("span", null, F.px(l.qty > 0 ? l.ask : l.bid)))));
    const share = Math.min(card.share, cap), chance = [F.pct(card.chance.view, 0), F.pct(card.chance.market, 0)];
    if (!same(figs, [card.cost, card.worst, card.best, be.join(), chance.join(), F.pct(share, 0)].join("|"))) figs.replaceChildren(
      figure(debit ? "Debit" : "Credit", usd(Math.abs(card.cost))),
      figure("Worst loss", usd(card.worst, true), "down"),
      figure("Best gain", card.best === null ? "No cap" : usd(card.best, true), card.best === null ? null : "up"),
      figure(be.length > 1 ? "Breakevens" : "Breakeven", be.length ? be.map((b) => F.px(b)).join(", ") : DASH),
      figure("Chance of profit", chance[0], null, "market-implied " + chance[1]),
      figure("Growth-best stake", F.pct(share, 0), null, card.share > cap ? "capped" : "of wealth"),
    );
    const rest = cards.map((c, i) => [c, i]).filter(([, i]) => i !== pick);
    if (settled && !same(others, rest.map(([c]) => c.name + legsSaid(c) + F.pct(c.fit, 0)).join("|") + span.map((v) => Math.round(v * 10)).join()))
      others.replaceChildren(...(rest.length ? [h("h3", null, "Also near"), ...rest.map(([c, i]) => h("button", { type: "button", class: "vw-other", "data-i": String(i) }, spark(c, span), h("span", null, h("b", null, c.name), h("small", null, legsSaid(c))), h("strong", null, F.pct(c.fit, 0))))] : []));
    stake(stakes, card, kl, cap);
    lab.hidden = false;
    if (lab.getAttribute("href") !== href) lab.setAttribute("href", href);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { viewCard: Object.freeze({ paint, blank, strip, table, usd, put, legWords, legsSaid, costSaid }) }));
})();
