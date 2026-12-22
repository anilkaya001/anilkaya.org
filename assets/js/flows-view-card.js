(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || !UI.viewKit || UI.viewCard) return;
  const { F, h, s, DASH, MINUS } = UI, K = UI.viewKit, $ = (id) => document.getElementById(id);
  const usd = (v, signed) => (v < 0 ? MINUS : signed && v > 0 ? "+" : "") + (v !== 0 && Math.abs(v) < 0.5 ? "<$1" : "$" + F.int(Math.abs(v)));
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  const eighth = (v) => Math.round(v * 8) / 8;
  const same = (el, key) => { if (el.dataset.key === key) return true; el.dataset.key = key; return false; };

  const legWords = (l) => (l.qty > 0 ? "+" : MINUS) + Math.abs(l.qty) + " " + (l.type === "C" ? "call " : "put ") + F.strike(l.K);
  const legsSaid = (card) => card.legs.map(legWords).join(", ");
  const costSaid = (card) => (card.cost >= 0 ? "Costs " : "Pays ") + usd(Math.abs(card.cost));

  function spark(card, [a, b]) {
    const W = 72, H = 28, xs = [a, ...card.legs.map((l) => l.K), ...card.breakevens, b].filter((x) => x >= a && x <= b).sort((x, y) => x - y), ys = xs.map((x) => K.payAt(card, x));
    const hi = Math.max(...ys, 0), lo = Math.min(...ys, 0), y = (v) => eighth(3 + (hi - v) / (hi - lo || 1) * (H - 6)), x = (p) => eighth((p - a) / (b - a) * W);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "vw-spark", "aria-hidden": "true" });
    s("path", { d: `M0 ${y(0)}H${W}`, class: "vw-spark-0" }, svg);
    s("path", { d: "M" + xs.map((p, i) => x(p) + " " + y(ys[i])).join("L"), class: "vw-spark-1" }, svg);
    return svg;
  }

  function strip(name, line, fit) {
    const [a, b, c] = $("vwStrip").children;
    put(a, name); put(b, line); put(c, fit);
  }
  function figures(rows) {
    const box = $("vwFigs");
    while (box.childElementCount > rows.length) box.lastElementChild.remove();
    while (box.childElementCount < rows.length) box.append(h("div", null, h("dt"), h("dd", null, h("span"), h("small"))));
    rows.forEach(([label, value, tone, note], i) => {
      const el = box.children[i], [dt, dd] = el.children;
      put(dt, label); put(dd.firstElementChild, value); put(dd.lastElementChild, note || "");
      if (tone) { if (el.dataset.tone !== tone) el.dataset.tone = tone; } else if (el.dataset.tone) delete el.dataset.tone;
    });
  }
  function blank(why, hints = [], facts = []) {
    $("vwCard").dataset.empty = "";
    put($("vwTitle"), DASH); put($("vwFit").firstElementChild, DASH); put($("vwWhy"), why || "");
    $("vwGuide").replaceChildren(...hints.map((t) => h("li", null, t)));
    for (const id of ["vwLegs", "vwOthers", "vwStake"]) { delete $(id).dataset.key; $(id).replaceChildren(); }
    figures(facts);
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

  const gain = (g) => F.pct(Math.expm1(g), 1, true);
  let held = null, room = [0, 0];
  function stake(data, card, kl, cap) {
    held = data ? { data, card, kl, cap } : null;
    $("vwStakeBox").hidden = !data;
    if (data) curve();
  }
  function curve() {
    const box = $("vwStake"), [W, H] = room;
    if (!held || W < 120 || H < 28) { delete box.dataset.key; box.replaceChildren(); return; }
    const { data, card, kl, cap } = held, us = data.at, to = us[us.length - 1], vs = data.growth.map((v) => v / kl), low = Math.max(-0.45, Math.min(0, ...vs));
    if (same(box, [W, H, ...[kl * 1e7, card.share * 1e5, card.fit * 1e5, low * 1e3].map(Math.round)].join())) return;
    const slim = H < 56, w = slim ? Math.min(132, Math.round(W * 0.42)) : W, top = slim ? 5 : 17, foot = slim ? 5 : 18;
    const x = (u) => eighth(u / to * w), y = (v) => eighth(top + (1 - v) / (1 - low) * (H - top - foot)), at = Math.min(card.share, cap), tall = y(low), stakeSaid = F.pct(at, 0) + " of wealth";
    const svg = s("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "If your view holds, growth peaks at " + gain(card.growth) + " with " + F.pct(card.share, 0) + " of wealth at risk. All your view is worth: " + gain(kl) + "." });
    const points = [];
    for (let i = 0; i < us.length; i++) {
      if (vs[i] >= low) { points.push([us[i], vs[i]]); continue; }
      const k = (low - vs[i - 1]) / (vs[i] - vs[i - 1]);
      points.push([us[i - 1] + (us[i] - us[i - 1]) * k, low]);
      break;
    }
    const path = "M" + points.map(([u, v]) => x(u) + " " + y(v)).join("L"), end = x(points[points.length - 1][0]);
    s("path", { d: path + `L${end} ${y(0)}L0 ${y(0)}Z`, class: "vw-stake-a" }, svg);
    s("path", { d: `M0 ${y(1)}H${w}`, class: "vw-stake-c" }, svg);
    s("path", { d: `M0 ${y(0)}H${w}`, class: "vw-stake-0" }, svg);
    s("path", { d: `M${x(at)} ${y(card.fit)}V${tall}`, class: "vw-stake-c" }, svg);
    s("path", { d: path, class: "vw-stake-1" }, svg);
    s("circle", { cx: x(card.share), cy: y(card.fit), r: 3.5, class: "vw-stake-d" }, svg);
    if (slim) {
      s("text", { x: w + 14, y: H / 2 - 3, class: "vw-stake-n", text: "Growth peaks at " + gain(card.growth) }, svg);
      s("text", { x: w + 14, y: H / 2 + 11, class: "vw-stake-t", text: (card.share > cap ? "capped at " : "with ") + stakeSaid }, svg);
      box.replaceChildren(svg);
      return;
    }
    s("text", { x: 0, y: y(1) - 6, class: "vw-stake-t", text: "All your view is worth" }, svg);
    s("text", { x: W, y: y(1) - 6, class: "vw-stake-n", "text-anchor": "end", text: gain(kl) }, svg);
    const left = x(card.share) > W - 60;
    s("text", { x: x(card.share) + (left ? -9 : 9), y: y(card.fit) + 16, class: "vw-stake-n", "text-anchor": left ? "end" : "start", text: gain(card.growth) }, svg);
    s("text", { x: x(at), y: H - 3, class: "vw-stake-n", "text-anchor": "middle", text: (card.share > cap ? "capped at " : "") + stakeSaid }, svg);
    box.replaceChildren(svg);
  }
  new ResizeObserver(([e]) => { room = [Math.round(e.contentRect.width), Math.round(e.contentRect.height)]; curve(); }).observe($("vwStake"));

  function paint({ cards, pick, span, cap, href, kl, stakes, sketch, settled }) {
    const card = cards[pick], fit = F.pct(card.fit, 0), debit = card.cost >= 0, be = card.breakevens;
    delete $("vwCard").dataset.empty;
    put($("vwTitle"), card.name); put($("vwFit").firstElementChild, fit); put($("vwWhy"), "");
    if ($("vwGuide").firstChild) $("vwGuide").replaceChildren();
    strip(card.name, costSaid(card) + (sketch ? " on the curve" : ""), fit);
    const legs = $("vwLegs"), others = $("vwOthers"), lab = $("vwLab");
    if (!same(legs, card.legs.map((l) => l.qty + l.type + l.K + ":" + l.bid + ":" + l.ask).join("|")))
      legs.replaceChildren(...card.legs.map((l) => h("li", { "data-side": l.qty > 0 ? "buy" : "sell" }, h("i", { "aria-hidden": "true" }), h("b", null, legWords(l)), h("span", null, F.px(l.qty > 0 ? l.ask : l.bid)))));
    figures([
      [debit ? "Debit" : "Credit", usd(Math.abs(card.cost))],
      ["Worst loss", usd(card.worst, true), "down"],
      card.best === null ? ["Best gain", "No cap"] : ["Best gain", usd(card.best, true), "up"],
      [be.length > 1 ? "Breakevens" : "Breakeven", be.length ? be.map((b) => F.px(b)).join(", ") : DASH],
      ["Chance of profit", K.odds(card.chance.view), null, "market-implied " + K.odds(card.chance.market)],
      ["Growth-best stake", F.pct(Math.min(card.share, cap), 0), null, (card.share > cap ? "capped" : "arithmetic") + ", not advice"],
    ]);
    const rest = cards.map((c, i) => [c, i]).filter(([, i]) => i !== pick);
    if ((settled || !others.firstChild) && !same(others, rest.map(([c]) => c.name + legsSaid(c) + F.pct(c.fit, 0)).join("|") + span.join()))
      others.replaceChildren(...(rest.length ? [h("h3", null, "Next nearest"), ...rest.map(([c, i]) => h("button", { type: "button", class: "vw-other", "data-i": String(i) }, spark(c, span), h("span", null, h("b", null, c.name), h("small", null, c.legs.map((l) => legWords(l).replace(/ /g, "\u00a0")).join(", "))), h("strong", null, F.pct(c.fit, 0))))] : []));
    stake(stakes, card, kl, cap);
    lab.hidden = false;
    if (lab.getAttribute("href") !== href) lab.setAttribute("href", href);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { viewCard: Object.freeze({ paint, blank, strip, table, usd, put, legWords, legsSaid, costSaid }) }));
})();
