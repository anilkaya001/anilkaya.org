(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const spot = (pc) => Math.min(1, Math.max(0, (pc - 5) / 90)).toFixed(3);
  const text = () => document.createTextNode("");
  const put = (node, said) => { if (node.data !== said) node.data = said; };
  const hide = (el, off) => { if (el.hidden !== off) el.hidden = off; };
  const place = (el, name, v) => { if (el[name] !== v) { el[name] = v; el.style.setProperty(name, v); } };

  K.parts.peek = (ctx) => {
    const lines = new Map();
    const top = h("div", { class: "sc-ph" }), more = h("div", { class: "sc-pm" }), list = h("div", { class: "sc-pl", tabindex: "0", role: "group", "aria-label": "Every measure" });
    const rest = h("div", { class: "sc-pl sc-rest", hidden: "" });
    const node = h("div", { class: "sc-pk" }, top, more, list, rest);
    let drawn = "", was = "";
    const set = { h: h("h2", { id: "scPkT" }, " "), p: h("p", null, " "), key: null };
    set.el = h("div", { class: "sc-pt" }, set.h, set.p);

    function build() {
      list.replaceChildren(...K.SCREEN_GROUPS.map(([g, name]) => {
        const items = K.MEASURES.filter((m) => m.g === g && K.columnOf(ctx.S, m.k).open).map((m) => {
          const line = { m, col: K.columnOf(ctx.S, m.k), set: h("i", { class: "md" }), dot: h("i", { class: "dt" }), span: h("i", { class: "rg", hidden: "" }), v: text(), said: text(), tip: m.def };
          line.el = h("div", { class: "sc-p", role: "listitem", title: m.def }, h("span", { class: "n" }, m.label), h("span", { class: "tr", "aria-hidden": "true" }, line.span, line.set, line.dot), h("span", { class: "v" }, line.v), h("span", { class: "visually-hidden" }, line.said));
          lines.set(m.k, line);
          return line.el;
        });
        return h("section", { class: "sc-pg" }, h("h3", { class: "sc-gt" }, name), h("div", { role: "list" }, ...items));
      }));
    }

    new ResizeObserver(() => {
      if (!lines.size || !list.clientHeight) return;
      const open = [...lines.values()].length, tall = ctx.phone() ? 28 : Math.max(19, Math.min(26, Math.floor((list.clientHeight - 210) / open)));
      if (list._tall !== tall) { list._tall = tall; list.style.setProperty("--lh", tall + "px"); }
    }).observe(list);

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
        UI.asset ? UI.asset.mark(t, { size: 36 }) : "",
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

    function none() {
      top.replaceChildren(h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, "0 names"), h("p", null, "What each filter leaves on its own:")));
      more.replaceChildren(h("div", { class: "sc-same" }, ...ctx.filters().map((f) => h("p", { class: "sc-sm" }, h("span", null, K.printFilter(f)), h("b", null, UI.F.int(ctx.alone(f)))))));
    }

    const WAY = (m, up) => (m.signed || m.shape !== "sym" ? (up ? "high" : "low") : up ? "high" : "low");
    function group(shape) {
      const { S, run } = ctx, held = new Set(ctx.filters().flatMap((f) => (f.k ? [f.k, ...(ctx.kin[f.k] || [])] : [])));
      const common = shape.map((p, at) => ({ p, m: S.cols[at].m })).filter(({ p, m }) => p && p.n >= 8 && Math.abs(p.z) >= 4 && Math.abs(p.median - 50) >= 12 && !held.has(m.k)).sort((a, b) => Math.abs(b.p.z) - Math.abs(a.p.z));
      const seen = new Set(), pick = [];
      for (const x of common) { if (seen.has(x.m.k)) continue; pick.push(x); for (const k of [x.m.k, ...(ctx.kin[x.m.k] || [])]) seen.add(k); if (pick.length === 4) break; }
      const screen = ctx.namedNow();
      if (!top.contains(set.h)) top.replaceChildren(set.el);
      put(set.h.firstChild, screen ? screen.name : UI.F.int(run.n) + (run.n === 1 ? " name" : " names"));
      put(set.p.firstChild, screen ? screen.why : `Where they sit among all ${UI.F.int(S.n)} names.`);
      const key = pick.map(({ p, m }) => m.k + ":" + p.median).join();
      if (key === set.key && (more.firstChild || !key)) return;
      set.key = key;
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
      const of = i >= 0 ? "name" : !ctx.filters().length ? "rest" : ctx.run.n ? "set" : "none";
      if (of !== was) { was = node.dataset.of = of; set.key = null; }
      hide(list, of === "rest" || of === "none");
      hide(rest, of !== "rest");
      if (of === "rest") { screens(); return; }
      if (of === "none") { none(); return; }
      if (i >= 0) name(i); else group(shape);
      const whole = ctx.run.n === ctx.S.n;
      for (const line of lines.values()) {
        const { m, col, el } = line, p = shape[col.at], bound = ctx.boundOf(m.k), pc = i >= 0 ? col.pc[i] : 255, has = pc <= 100, some = !whole && p && p.median !== null;
        hide(line.set, !some);
        if (some) place(line.set, "--p", spot(p.median));
        hide(line.dot, !has);
        if (has) place(line.dot, "--p", spot(pc));
        hide(line.span, !bound);
        if (bound) {
          let below = 0, upto = 0;
          for (const x of col.sorted) { if (x < bound.lo) below++; if (x <= bound.hi) upto++; }
          place(line.span, "--a", spot((100 * below) / col.n));
          place(line.span, "--z", spot((100 * upto) / col.n));
        }
        const gone = i >= 0 && !has, tip = gone ? ctx.why(m.k, i) : m.def;
        put(line.v, i >= 0 ? (has ? ctx.text(m.k, i) : "\u2014") : p && p.median !== null ? nth(p.median) : "\u2014");
        el.toggleAttribute("data-gone", gone);
        if (line.tip !== tip) el.title = line.tip = tip;
        put(line.said, i >= 0 ? (has ? `, ${nth(pc)} percentile` : ", " + tip) : " percentile, the median of the set");
      }
    }

    return { node, paint };
  };
})();
