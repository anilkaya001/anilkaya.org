(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const spot = (pc) => Math.min(1, Math.max(0, (pc - 5) / 90));

  K.parts.peek = (ctx) => {
    const lines = new Map();
    const top = h("div", { class: "sc-ph" }), more = h("div", { class: "sc-pm" }), list = h("div", { class: "sc-pl", tabindex: "0", role: "group", "aria-label": "Every measure" });
    const rest = h("div", { class: "sc-pl sc-rest", hidden: "" });
    const node = h("div", { class: "sc-pk" }, top, more, list, rest);
    let drawn = "";

    function build() {
      list.replaceChildren(...K.SCREEN_GROUPS.map(([g, name]) => {
        const items = K.MEASURES.filter((m) => m.g === g && K.columnOf(ctx.S, m.k).open).map((m) => {
          const line = { m, col: K.columnOf(ctx.S, m.k), set: h("i", { class: "md" }), dot: h("i", { class: "dt" }), span: h("i", { class: "rg", hidden: "" }), v: h("span", { class: "v" }), said: h("span", { class: "visually-hidden" }), w: "" };
          line.el = h("div", { class: "sc-p", role: "listitem", title: m.def }, h("span", { class: "n" }, m.label), h("span", { class: "tr", "aria-hidden": "true" }, line.span, line.set, line.dot), line.v, line.said);
          lines.set(m.k, line);
          return line.el;
        });
        return h("section", { class: "sc-pg" }, h("h3", { class: "sc-gt" }, name), h("div", { role: "list" }, ...items));
      }));
    }

    const near = (i) => {
      if (ctx.links === null) return ctx.linkState === "loading" ? h("p", { class: "sc-pn" }, "Loading related names\u2026") : null;
      const kin = ctx.links.near[i];
      if (!kin.length) return h("p", { class: "sc-pn" }, "No name moves with it beyond the market.");
      return h("div", { class: "sc-kin" }, h("h3", { class: "sc-gt" }, "Moves with"),
        h("div", { class: "sc-kl" }, ...kin.slice(0, 5).map(([j, r]) => {
          const b = h("button", { type: "button", class: "ui-tag sc-kb", title: (ctx.company(j) || ctx.S.t[j]) + ", correlation " + UI.F.px(r, 2) }, h("b", null, ctx.S.t[j]), h("span", null, UI.F.px(r, 2)));
          b.addEventListener("click", () => ctx.focus(j));
          return b;
        })),
        h("button", { type: "button", class: "sc-link", onclick: () => ctx.add([{ kind: "near", t: ctx.S.t[i] }]) }, `Show only names that move with ${ctx.S.t[i]}`));
    };

    function name(i) {
      const { S } = ctx, t = S.t[i], day = K.columnOf(S, "chg").cells[i], live = ctx.liveOf(t), lost = K.failing(S, ctx.run, i).map((j) => K.printFilter(ctx.filters()[j]));
      const tone = (v) => (v > 0 ? "up" : v < 0 ? "down" : null);
      top.replaceChildren(
        UI.asset ? UI.asset.mark(t, { size: 36 }) : h("span", { class: "ui-logo" }),
        h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, t), h("p", null, ctx.company(i) || ctx.sector(i) || "")),
        h("div", { class: "sc-pp" }, h("b", null, "$" + ctx.text("px", i)), h("span", { "data-tone": tone(day) }, ctx.text("chg", i))),
      );
      more.replaceChildren(...[
        live ? h("p", { class: "sc-pn sc-live" }, ctx.liveSaid().now ? h("i", { class: "sc-dot", "aria-hidden": "true" }) : null, ctx.liveSaid().now ? "Live " : "Latest ", h("b", null, "$" + UI.F.px(live.px)), " ", h("span", { "data-tone": tone(live.chg) }, live.chg === null ? "" : UI.F.pct(live.chg, 2, true)), h("small", null, ctx.liveSaid().said)) : null,
        lost.length ? h("p", { class: "sc-pn sc-lost" }, "Fails " + lost.join("; ")) : null,
        h("div", { class: "sc-do" }, h("a", { class: "fm-act sc-open", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, `Open ${t}`, UI.glyph("next")),
          ctx.peekShown() ? h("button", { type: "button", class: "fm-act sc-back", "aria-label": "Back to the set", title: "Back to the set", onclick: () => ctx.focus(-1) }, UI.glyph("x")) : null),
        near(i),
      ].filter(Boolean));
    }

    const WAY = (m, up) => (m.signed || m.shape !== "sym" ? (up ? "high" : "low") : up ? "high" : "low");
    function group(shape) {
      const { S, run } = ctx, held = new Set(ctx.filters().flatMap((f) => (f.k ? [f.k, ...(ctx.kin[f.k] || [])] : [])));
      const common = shape.map((p, at) => ({ p, m: S.cols[at].m })).filter(({ p, m }) => p && p.n >= 8 && Math.abs(p.z) >= 4 && Math.abs(p.median - 50) >= 12 && !held.has(m.k)).sort((a, b) => Math.abs(b.p.z) - Math.abs(a.p.z));
      const seen = new Set(), pick = [];
      for (const x of common) { if (seen.has(x.m.k)) continue; pick.push(x); for (const k of [x.m.k, ...(ctx.kin[x.m.k] || [])]) seen.add(k); if (pick.length === 4) break; }
      const screen = ctx.namedNow();
      top.replaceChildren(h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, screen ? screen.name : UI.F.int(run.n) + (run.n === 1 ? " name" : " names")),
        h("p", null, screen ? screen.why : `Where they sit among all ${UI.F.int(S.n)} names.`)));
      more.replaceChildren(...(pick.length ? [h("div", { class: "sc-same" }, h("h3", { class: "sc-gt" }, "Also true of them"), ...pick.map(({ p, m }) => {
        const b = h("button", { type: "button", class: "sc-sm", title: m.def }, h("span", null, m.label), h("b", null, WAY(m, p.median > 50)), h("em", null, `median ${nth(p.median)}`));
        b.addEventListener("click", () => { ctx.pin(m.k); ctx.reveal(m.k); });
        return b;
      }))] : []));
    }

    function screens() {
      top.replaceChildren(h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, "Screens"), h("p", null, "Each is a question in words. Open one, then change it.")));
      more.replaceChildren();
      rest.replaceChildren(...ctx.named().map((s) => {
        const b = h("button", { type: "button", class: "sc-scr" }, h("span", null, s.name, h("em", null, UI.F.int(s.n))), h("small", null, s.why), h("code", null, s.q));
        b.addEventListener("click", () => ctx.apply(s));
        return b;
      }));
    }

    function paint() {
      if (!ctx.run || !node.isConnected) return;
      if (!lines.size) build();
      const i = ctx.state.focus, shape = ctx.shape(), key = ctx.stamp + ":" + i + ":" + ctx.liveMark + ":" + ctx.nameMark + ":" + ctx.linkState;
      if (key === drawn) return;
      drawn = key;
      const of = i >= 0 ? "name" : ctx.filters().length ? "set" : "rest";
      node.dataset.of = of;
      list.hidden = of === "rest";
      rest.hidden = of !== "rest";
      if (of === "rest") { screens(); return; }
      if (i >= 0) name(i); else group(shape);
      const whole = ctx.run.n === ctx.S.n;
      for (const { m, col, set, dot, span, v, said, el } of lines.values()) {
        const p = shape[col.at], bound = ctx.boundOf(m.k), pc = i >= 0 ? col.pc[i] : 255, has = pc <= 100;
        set.hidden = whole || !p || p.median === null;
        if (!set.hidden) set.style.setProperty("--p", spot(p.median).toFixed(3));
        dot.hidden = !has;
        if (has) { dot.style.setProperty("--p", spot(pc).toFixed(3)); dot.toggleAttribute("data-far", pc <= 10 || pc >= 90); }
        span.hidden = !bound;
        if (bound) {
          let below = 0, upto = 0;
          for (const x of col.sorted) { if (x < bound.lo) below++; if (x <= bound.hi) upto++; }
          span.style.setProperty("--a", spot((100 * below) / col.n).toFixed(3));
          span.style.setProperty("--z", spot((100 * upto) / col.n).toFixed(3));
        }
        const text = i >= 0 ? (has ? ctx.text(m.k, i) : "\u2014") : p && p.median !== null ? nth(p.median) : "\u2014";
        if (v.textContent !== text) v.textContent = text;
        el.toggleAttribute("data-gone", i >= 0 && !has);
        el.title = i >= 0 && !has ? ctx.why(m.k, i) : m.def;
        said.textContent = i >= 0 ? (has ? `, ${nth(pc)} percentile` : ", " + ctx.why(m.k, i)) : " percentile, the median of the set";
      }
    }

    return { node, paint };
  };
})();
