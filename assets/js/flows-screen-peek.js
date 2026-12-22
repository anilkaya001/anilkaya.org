(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const { f3 } = UI.lux;
  const spot = (pc) => f3(Math.min(1, Math.max(0, pc / 100)));
  const text = () => document.createTextNode("");
  const put = (node, said) => { if (node.data !== said) node.data = said; };
  const tone = (v) => (v > 0 ? "up" : v < 0 ? "down" : null);
  const hide = (el, off) => { if (el.hidden !== off) el.hidden = off; };
  const place = (el, name, v) => { if (el[name] !== v) { el[name] = v; el.style.setProperty(name, v); } };
  const FAR = 12, MANY = 8, SURE = 4, ROOM = window.matchMedia("(min-width: 1700px)"), WIDE = window.matchMedia("(min-width: 2200px)");

  K.parts.peek = (ctx) => {
    const lines = new Map();
    const top = h("div", { class: "sc-ph" }), more = h("div", { class: "sc-pm" }), list = h("div", { class: "sc-pl", tabindex: "0", role: "group", "aria-label": "Every measure" });
    const rest = h("div", { class: "sc-pl sc-rest", hidden: "" });
    const node = h("div", { class: "sc-pk" }, top, more, list, rest);
    const kept = { head: null, body: null };
    let drawn = "", was = "";
    const word = h("p", { class: "sc-def", role: "listitem" });
    let told = null;
    function tell(line) {
      if (told) told.name.setAttribute("aria-expanded", "false");
      told = told === line ? null : line;
      if (!told) { word.remove(); return; }
      word.textContent = line.tip;
      line.el.after(word);
      line.name.setAttribute("aria-expanded", "true");
    }
    list.addEventListener("click", (e) => { const el = e.target.closest(".sc-p"), line = el && [...lines.values()].find((x) => x.el === el); if (line) tell(line); });
    const set = { h: h("h2", { id: "scPkT" }, " "), p: h("p", null, " "), key: null };
    set.el = h("div", { class: "sc-pt" }, set.h, set.p);

    function build() {
      lines.clear();
      told = null;
      list.replaceChildren(h("div", { class: "sc-pc" }, ...K.SCREEN_GROUPS.map(([g, name]) => {
        const open = K.MEASURES.filter((m) => m.g === g && K.columnOf(ctx.S, m.k).open), notes = [...new Set(open.map((m) => m.note).filter(Boolean))];
        if (!open.length) return null;
        const items = open.map((m) => {
          const line = { m, col: K.columnOf(ctx.S, m.k), set: h("i", { class: "md" }), dot: h("i", { class: "dt" }), span: h("i", { class: "rg", hidden: "" }), v: text(), said: text(), tip: ctx.about(m), name: h("button", { type: "button", class: "n", tabindex: "-1", "aria-expanded": "false" }, m.label) };
          line.el = h("div", { class: "sc-p", role: "listitem", title: line.tip }, line.name, h("span", { class: "tr", "aria-hidden": "true" }, line.span, line.set, line.dot), h("span", { class: "v" }, line.v), h("span", { class: "visually-hidden" }, line.said));
          lines.set(m.k, line);
          return line.el;
        });
        return h("section", { class: "sc-pg", "data-g": g }, h("h3", { class: "sc-gt" }, name), ["deal", "trade"].includes(g) && notes[0] ? h("p", null, notes[0]) : null, h("div", { role: "list" }, ...items));
      }).filter(Boolean)));
    }

    const kinOf = (i) => { const kin = ctx.links && ctx.links.near[i]; return kin && kin.length ? kin : null; };
    const near = (i) => {
      const kin = ctx.links && ctx.links.near[i];
      if (!kinOf(i)) return h("p", { class: "sc-pn sc-kin" }, kin ? "No name moves with it beyond the market." : ctx.linkState === "failed" ? "Related names did not load." : "Loading related names\u2026");
      return h("div", { class: "sc-kin" }, h("span", null, "Moves with"), ...kin.slice(0, ROOM.matches ? K.CLOSEST : 4).map(([j, r]) => {
        const b = h("button", { type: "button", class: "sc-kb", title: (ctx.company(j) || ctx.S.t[j]) + ", correlation " + UI.F.px(r, 2) }, h("b", null, ctx.S.t[j]), " " + UI.F.px(r, 2));
        b.addEventListener("click", () => ctx.focus(j));
        return b;
      }));
    };
    const later = (t) => {
      const { now, said } = ctx.liveSaid(), live = ctx.liveOf(t);
      if (!said || ctx.onLive()) return null;
      if (!live) return h("p", { class: "sc-pn sc-lv" }, now ? "No live price" : "No later price");
      return h("p", { class: "sc-pn sc-lv" }, (now ? "Live" : "Close") + " ", h("b", null, "$" + UI.F.px(live.px)), " ", h("span", { "data-tone": tone(live.chg) }, live.chg === null ? "" : UI.F.pct(live.chg, 2, true)), h("small", null, said));
    };

    function name(i) {
      const { S } = ctx, t = S.t[i], day = K.columnOf(S, "chg").cells[i], lost = K.failing(S, ctx.run, i).map((j) => K.printFilter(ctx.filters()[j]));
      const { now, said } = ctx.liveSaid(), head = JSON.stringify([t, ctx.company(i), ctx.sector(i), ctx.text("px", i), ctx.text("chg", i), ctx.day(), ctx.onLive(), now, said, ctx.liveOf(t)]), body = JSON.stringify([t, lost, ctx.linkState, ctx.nameMark, Boolean(kinOf(i)), ctx.peekShown(), ROOM.matches]);
      if (head !== kept.head) top.replaceChildren(
        UI.asset ? UI.asset.mark(t, { size: 28 }) : "",
        h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, t), h("p", null, [ctx.company(i), ctx.sector(i)].filter(Boolean).join(", "))),
        h("div", { class: "sc-pp" }, h("p", null, h("b", null, ctx.text("px", i) === "\u2014" ? "\u2014" : "$" + ctx.text("px", i)), h("span", { "data-tone": tone(day), title: "Day change, " + ctx.day() }, day === day ? ctx.text("chg", i) : "\u2014")), later(t) || ""),
      );
      if (body !== kept.body) more.replaceChildren(...[
        lost.length ? h("p", { class: "sc-pn sc-lost" }, "Fails " + lost.join("; ")) : null,
        near(i),
        h("div", { class: "sc-do" }, h("a", { class: "lx-btn", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, `Open ${t}`),
          kinOf(i) ? h("button", { type: "button", class: "sc-link", title: `Show only names that move with ${t}`, onclick: () => ctx.add([{ kind: "near", t }]) }, "Names that move with it") : null,
          ctx.peekShown() ? h("button", { type: "button", class: "sc-link", onclick: () => ctx.focus(-1) }, "Back to the set") : null),
      ].filter(Boolean));
      kept.head = head;
      kept.body = body;
    }

    function none() {
      top.replaceChildren(h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, "0 names"), h("p", null, "What each filter leaves on its own:")));
      more.replaceChildren(h("div", { class: "sc-same" }, ...ctx.filters().map((f, j) => h("p", { class: "sc-sm" }, h("span", null, K.printFilter(f)), h("b", null, UI.F.int(ctx.alone(j)))))));
    }

    function group(shape) {
      const { S, run } = ctx, taken = new Set(ctx.filters().flatMap((f) => (f.k ? [f.k, ...(ctx.kin[f.k] || [])] : [])));
      const common = shape.map((p, at) => ({ p, m: S.cols[at].m })).filter(({ p, m }) => p && p.n >= MANY && Math.abs(p.z) >= SURE && Math.abs(p.median - 50) >= FAR && !taken.has(m.k)).sort((a, b) => Math.abs(b.p.z) - Math.abs(a.p.z));
      const seen = new Set(), pick = [];
      for (const x of common) { if (seen.has(x.m.k)) continue; pick.push(x); for (const k of [x.m.k, ...(ctx.kin[x.m.k] || [])]) seen.add(k); if (pick.length === 3) break; }
      const screen = ctx.namedNow();
      if (!top.contains(set.h)) top.replaceChildren(set.el);
      put(set.h.firstChild, screen ? screen.name : UI.F.int(run.n) + (run.n === 1 ? " name" : " names"));
      put(set.p.firstChild, screen && !ctx.onLive() ? screen.why : ctx.among());
      const key = pick.map(({ p, m }) => [m.k, p.value, p.median].join(":")).join();
      if (key === set.key && more.firstChild) { hold(); return; }
      set.key = key;
      more.replaceChildren(h("div", { class: "sc-same" }, h("h3", null, pick.length ? "Where they stand apart" : "No other measure stands out."), ...pick.map(({ p, m }) => {
        const b = h("button", { type: "button", class: "sc-sm", title: ctx.about(m) }, h("span", null, m.label), h("b", null, ctx.middle(m.k)), h("em", null, ctx.place(p.median)));
        b.addEventListener("click", () => { ctx.pin(m.k); ctx.reveal(m.k); });
        return b;
      })));
      hold();
    }
    let held = 0;
    function hold() {
      const next = ctx.busy() ? Math.max(held, more.offsetHeight) : 0;
      if (next === held) return;
      held = next;
      more.style.minHeight = held ? held + "px" : "";
    }

    function screens() {
      top.replaceChildren(h("div", { class: "sc-pt" }, h("h2", { id: "scPkT" }, "Screens")));
      more.replaceChildren();
      rest.replaceChildren(...ctx.named().map((s) => {
        const b = h("button", { type: "button", class: "sc-scr", title: s.q, "data-gone": s.n === null ? "" : null }, h("span", null, s.name), h("em", null, s.n === null ? "\u2014" : UI.F.int(s.n)), h("small", null, s.why));
        b.addEventListener("click", () => ctx.apply(s));
        const lead = WIDE.matches ? ctx.leaders(s) : [];
        return lead.length ? h("div", { class: "sc-sc" }, b, h("p", { class: "sc-ld" }, ...lead.map((i) => h("button", { type: "button", class: "sc-kb", title: ctx.company(i), onclick: () => { ctx.apply(s); ctx.show(i); } }, h("b", null, ctx.S.t[i]))))) : b;
      }));
    }

    function paint() {
      if (!ctx.run || !node.isConnected) return;
      if (!lines.size) build();
      const i = ctx.state.focus, shape = ctx.shape(), key = [ctx.stamp, i, ctx.liveMark, ctx.nameMark, ctx.linkState].join(":");
      if (key === drawn) return;
      drawn = key;
      const of = i >= 0 ? "name" : !ctx.filters().length ? "rest" : ctx.run.n ? "set" : "none";
      if (of !== was) { was = node.dataset.of = of; set.key = kept.head = kept.body = null; }
      hide(list, of === "rest" || of === "none");
      hide(rest, of !== "rest");
      if (of === "rest") { screens(); return; }
      if (of === "none") { none(); return; }
      if (i >= 0) name(i); else group(shape);
      const whole = ctx.run.n === ctx.S.n;
      for (const line of lines.values()) {
        const { m, col, el } = line, p = shape[col.at], bound = ctx.boundOf(m.k), v = i >= 0 ? col.cells[i] : NaN, has = v === v, pc = has ? (100 * (col.mid[i] - 0.5)) / col.n : 0, some = !whole && p && p.median !== null;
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
        const lost = i >= 0 && !has, tip = (lost ? ctx.why(m.k, i) : i >= 0 ? ctx.place(pc) : p && p.median !== null ? ctx.place(p.median) : "no name in the set has a value") + ". " + ctx.about(m);
        put(line.v, i >= 0 ? (has ? ctx.text(m.k, i) : "\u2014") : p && p.median !== null ? ctx.middle(m.k) : "\u2014");
        el.toggleAttribute("data-gone", lost);
        if (i < 0 && ctx.busy()) continue;
        const full = tip[0].toUpperCase() + tip.slice(1);
        if (line.tip !== full) { el.title = line.tip = full; if (line === told) word.textContent = full; }
        put(line.said, i >= 0 ? (has ? ", " + ctx.place(pc) : ", " + ctx.why(m.k, i)) : p && p.median !== null ? ", the median of the set, " + ctx.place(p.median) : ", no name in the set has a value");
      }
    }

    WIDE.addEventListener("change", () => { drawn = ""; paint(); });
    return { node, paint, reset() { lines.clear(); drawn = ""; set.key = kept.head = kept.body = null; } };
  };
})();
