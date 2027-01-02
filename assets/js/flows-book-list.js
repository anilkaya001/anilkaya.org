(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.bookKit, T = UI && UI.luxTable, L = UI && UI.lux;
  if (!K || !T || !L || UI.bookList) return;
  const { h, s, F, DASH } = UI, { put, why, attr, box } = T, { f1, f3, hue, hot, toneOf } = L;
  const BOTH = 1180, CARDS = 640;
  const known = (v) => typeof v === "number" && Number.isFinite(v);

  const cellMoney = (v) => (Math.abs(v) < 0.5 ? "$0" : F.money(v, true, Math.abs(v) >= 1e4 && Math.abs(v) < 1e6 ? 0 : undefined));

  function mark(t, logos, size = 18) {
    const A = UI.asset || {}, el = h("span", { class: "ui-logo", "aria-hidden": "true", "data-size": size, "data-tint": A.tint ? A.tint(t) : 0 });
    el.style.setProperty("--logo", size + "px");
    const mono = () => { el.removeAttribute("data-state"); el.replaceChildren(h("span", { class: "ui-logo-mono" }, A.monogram ? A.monogram(t) : t.slice(0, 2))); };
    if (!logos[t]) { mono(); return el; }
    const img = h("img", { alt: "", width: size, height: size, src: logos[t] });
    img.addEventListener("error", mono, { once: true });
    el.dataset.state = "img";
    el.append(img);
    return el;
  }

  const idOf = (r) => r.id || String(r.key);
  const noteOf = (r) => (r.total || !known(r.value) ? "" : [r.rough ? "model" : null, r.stale ? K.sayDay(r.from) : r.lag ? F.when(r.at, Date.now()) : null].filter(Boolean).join(", "));
  const wordsOf = (r) => (r.when ? r.when + " " : "") + r.what + (r.said ? ", " + r.said : "");
  const chance = (c) => (c ? K.share(c.p) : null);
  const unit = (r, k) => (r.units && r.units[k]) || 1;

  const movesOf = (G) => (G ? G.moves : [-3, -2, -1, 0, 1, 2, 3]).map((m, j) => [m, j]).filter(([m]) => m !== 0 || (G && G.shock !== "none"));

  function columns(ctx) {
    const nameCol = {
      k: "t", t: "Position", l: true, lead: true, min: 248, w: "minmax(248px, 1.6fr)", by: (r) => r.t, first: "asc",
      f(n, r) {
        const w = K.watchFirst(r.watch), key = [r.key, r.t, r.what, r.when, !!ctx.logos[r.t], r.said, w && w.kind + w.day + w.by + (w.pays > 0)].join("|");
        if (n.lxN === key) return;
        n.lxN = key;
        const go = n.querySelector(".lx-go");
        n.replaceChildren(...[go, r.total ? null : mark(r.t, ctx.logos), h("b", { class: "lx-tk" }, r.t), h("small", { class: "lx-tf", title: r.long || null }, wordsOf(r)), w ? h("em", { class: "bk-watch", title: K.WATCH_WORDS[w.kind].long(w, ctx.asOf) }, K.WATCH_WORDS[w.kind].short(w, ctx.asOf)) : null].filter(Boolean));
      },
    };
    const text = (k, t, min, p, get, o = {}) => ({ k, t, min, p, by: o.by, said: o.said, f(n, r) { const v = get(r); put(n, v, o.tone ? toneOf(o.tone(r)) : undefined); why(n, v === null ? (r.idle ? K.IDLE_WORDS[r.idle] : o.none ? o.none(r) : null) : o.why ? o.why(r) : null); } });
    const qty = text("q", "Qty", 34, 0, (r) => (r.total ? "" : F.int(r.n, r.f !== "shares")), { by: (r) => r.n });
    qty.f = (n, r) => { put(n, r.total ? "\u2060" : F.int(r.n, r.f !== "shares")); };
    const tail = {
      k: "tail", t: "Share of the tail", said: "Each position's part of the average loss in the worst twentieth", min: 92, w: "minmax(92px, 1fr)", p: 1, by: (r) => (known(r.tail) ? r.tail : null),
      f(n, r, c) {
        if (!n.lxS) { n.lxS = h("span", { class: "lx-tv" }); n.append(n.lxS); n.classList.add("is-pair"); }
        const v = known(r.tail) ? r.tail : null, lead = ctx.tailTop, off = ctx.tailOff, W = Math.max(16, c.w - ctx.tailRoom), y = Math.round(c.h / 2) + 0.5, per = (W - 2) / (off + lead || 1), zero = off * per + 1, takes = v !== null && v < -0.0005, worded = takes && zero + 12 <= c.w - 6.4 * K.tailSaid(v).length, w = worded ? Math.ceil(zero + 4) : W;
        put(n.lxS, v === null ? null : r.total ? "100%" : worded || !takes ? K.tailSaid(v) : K.share(v));
        why(n, v === null ? (r.idle ? K.IDLE_WORDS[r.idle] : "Worked out with the paths") : `${K.drawn(-r.es, true)}${takes ? ", an offset" : ""}`);
        if (r.total) { whole(n, c); return; }
        box(n, w, c.h, v === null ? "none" : [w, c.h, v, lead, off].join("|"), (svg) => {
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}M${f1(zero - 0.5)} ${y - 4}V${y + 4}` }, svg);
          if (v === null) return;
          const at = zero + v * per, tone = toneOf(-v);
          s("path", { d: `M${f1(zero)} ${y}H${f1(at)}`, stroke: hue(tone), "stroke-width": 2, fill: "none" }, svg);
          s("path", { class: "lx-halo", d: `M${f1(at)} ${y - 5}V${y + 5}`, stroke: hue(tone), "stroke-width": 5, "stroke-opacity": 0.18, fill: "none" }, svg);
          s("path", { d: `M${f1(at)} ${y - 5}V${y + 5}`, stroke: hot(tone), "stroke-width": 1.8, fill: "none" }, svg);
        });
      },
    };
    function whole(n, c) {
      const w = Math.max(16, c.w - 46), y = Math.round(c.h / 2) + 0.5, sums = [];
      let sum = 0, lo = 0, hi = 1;
      for (const v of ctx.parts) { sum += v; sums.push(sum); lo = Math.min(lo, sum); hi = Math.max(hi, sum); }
      const X = (v) => (v - lo) / (hi - lo) * (w - 2) + 1;
      box(n, w, c.h, [w, c.h, ...sums].join("|"), (svg) => {
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}` }, svg);
        if (!sums.length) return;
        s("path", { d: `M${f1(X(0))} ${y}H${f1(X(1))}`, stroke: hue("down"), "stroke-width": 2, fill: "none" }, svg);
        s("path", { d: sums.slice(0, -1).map((v) => `M${f1(X(v))} ${y - 4}V${y + 4}`).join(""), stroke: hue("down"), "stroke-width": 1, fill: "none" }, svg);
        s("path", { d: `M${f1(X(1))} ${y - 7}V${y + 7}`, stroke: hot("down"), "stroke-width": 2, fill: "none" }, svg);
      });
    }
    const odds = {
      k: "odds", t: "Chance of profit", said: "At expiry: own history first, option prices second", min: 80, p: 2, by: (r) => (r.odds && r.odds.own ? r.odds.own.p : r.odds && r.odds.opt !== null ? r.odds.opt : null),
      f(n, r) {
        if (!n.lxO) { n.lxO = [h("span"), h("span", { class: "bk-ice" })]; n.append(...n.lxO); n.classList.add("bk-two"); }
        const o = r.odds;
        if (r.total) { n.classList.add("bk-key"); put(n.lxO[0], ctx.odds ? "own" : "\u2060"); put(n.lxO[1], ctx.odds ? "options" : "\u2060"); return; }
        put(n.lxO[0], o && o.settled ? "settled" : o && o.end ? chance(o.own) || (o.far ? null : "\u2026") : null);
        put(n.lxO[1], !o || !o.end ? "\u2060" : known(o.opt) ? K.share(o.opt) : null);
        why(n, o && o.settled ? "Every option in it has expired" : !o || !o.end ? "Shares have no expiry" : o.far ? "Past three years no path is drawn" : `Own history ${chance(o.own) || DASH}, option prices ${known(o.opt) ? K.share(o.opt) : DASH}, on ${K.sayDay(o.end)}${o.paid ? "" : ", counted from today's value"}`);
      },
    };
    const cash = (k, plus, of = k) => (r) => (known(r[k]) ? K.usdTo(r[k], unit(r, of), plus) : null);
    const priced = (r) => (r.total ? null : `${r.t} ${F.px(r.px, 2)}${r.live ? (r.at ? ` at ${F.when(r.at, Date.now())}` : "") : `, close of ${K.sayDay(r.from)}`}${r.rough ? ". A model value past the fitted expiries" : ""}`);
    const noted = (n, note) => {
      if (!n.lxV) { n.lxV = h("small", { class: "bk-model" }); n.lxW = h("span"); n.append(n.lxV, n.lxW); }
      if (n.lxV.textContent !== note) n.lxV.textContent = note;
      return n.lxW;
    };
    const value = {
      k: "value", t: "Value", min: 60, p: 0, by: (r) => r.value,
      f(n, r) { put(noted(n, noteOf(r)), cash("value")(r)); why(n, !known(r.value) ? (r.idle ? K.IDLE_WORDS[r.idle] : null) : priced(r)); },
    };
    const profit = {
      k: "profit", t: "Profit so far", min: 74, p: 1, by: (r) => r.profit,
      f(n, r) {
        const v = cash("profit", true, "value")(r), tone = v === null ? "flat" : toneOf(r.profit);
        put(noted(n, r.of || ""), v);
        attr(n, "data-tone", tone === "flat" ? null : tone);
        why(n, v === null ? (r.idle ? K.IDLE_WORDS[r.idle] : r.part ? "A leg expired before the stored closes" : "No entry price typed") : r.of ? "The rest have no entry price" : null);
      },
    };
    const figures = [
      nameCol, qty,
      value,
      profit,
      tail, odds,
      text("delta", "Delta", 66, 2, (r) => (known(r.dollars) ? F.money(r.dollars, true) : null), { by: (r) => r.dollars, said: "Dollars gained for a 100% rise of the name, at today's delta", why: (r) => (known(r.market) && ctx.market ? `${F.money(r.market, true)} as ${ctx.market}, by its beta` : null) }),
      text("theta", "Theta", 50, 3, cash("theta", true), { by: (r) => r.theta, said: "Time alone to the next session's close, volatility held", why: (r) => (known(r.report) && Math.abs(r.report) >= 1 ? `The report's part, ${K.usd(r.report, true)}, stands apart` : null) }),
      text("left", "Left", 32, 4, (r) => (r.total ? "\u2060" : known(r.left) ? r.left + "d" : null), { by: (r) => r.left, none: () => "Shares have no expiry" }),
      text("next", "Next date", 90, 5, (r) => (r.total ? "\u2060" : r.next ? K.sayNext(r.next, ctx.asOf) : null), { by: (r) => (r.next ? r.next.day : null), why: (r) => (r.next && K.isGuess(r.next) ? "Estimated: the company has not confirmed it" : null) }),
      { ...text("day", "Today", 70, 6, cash("day", true), { by: (r) => r.day, tone: (r) => r.day, said: "Since the close before, or since its entry when opened that day", none: (r) => (r.later ? "Opened after that session" : null) }), get t() { return ctx.day; } },
      text("vega", "Vega", 58, 7, cash("vega", true), { by: (r) => r.vega, said: "One point of volatility" }),
    ];
    const cells = (min) => movesOf(ctx.grid).map(([m, j]) => ({
      k: "m" + j, t: ctx.grid ? (m === 0 ? "0%" : F.pct(Math.expm1(m * ctx.grid.day), 1, true)) : "", by: ctx.grid ? (r) => (r.cells ? r.cells[j] : null) : null, first: "asc", said: m === 0 ? "No move" : `${Math.abs(m)} typical ${Math.abs(m) === 1 ? "day" : "days"} ${toneOf(m)}`, min, p: 0, w: `minmax(${min}px, 0.55fr)`,
      f(n, r) {
        const v = r.cells ? r.cells[j] : null;
        if (!n.lxS) { n.lxS = h("span", { class: "bk-cell" }); n.append(n.lxS); }
        put(n.lxS, known(v) ? cellMoney(v) : null, known(v) && Math.abs(v) >= 0.5 ? toneOf(v) : "flat");
        attr(n.lxS, "style", known(v) && !r.total && ctx.gridTop > 0 ? `--k:${f3(Math.min(1, Math.abs(v) / ctx.gridTop) ** 0.6)}` : null);
      },
    }));
    return { figures, cells };
  }

  function mount(o) {
    const ctx = { logos: {}, market: null, grid: null, gridTop: 0, tailTop: 1, tailOff: 0, tailRoom: 38, parts: [], odds: false, asOf: null, day: "Today" };
    let of = "total";
    const cols = columns(ctx);
    const total = h("div", { class: "bk-total" }), body = h("div", { class: "bk-scroll" }), cards = h("div", { class: "bk-cards" });
    const room = {}, MOVED = /^m\d$/, SELF = new Set(["t", "tail", "odds"]);
    const lettering = () => !!document.fonts && document.fonts.status === "loading";
    let view = "figures", rows = [], sum = null, width = 0, made = false, A = null, B = null;
    const wide = (cols) => cols.map((c) => { const need = room[MOVED.test(c.k) ? "m" : c.k]; return need > c.min ? { ...c, min: need, w: c.w && c.w.replace(/\d+px/, need + "px") } : c; });
    const list = (W) => wide(W >= BOTH ? [...cols.figures, ...cols.cells(44)] : view === "moves" ? [cols.figures[0], cols.figures[1], ...cols.cells(56)] : cols.figures);

    function build() {
      made = true;
      const base = { cols: list, key: idOf, scroll: true, mark: (el, r) => { attr(el, "data-idle", r.idle || null); } };
      A = T.table(body, { ...base, fit: () => widen(body), label: "Positions", pick: (r) => { o.open(r); return true; }, said: (r) => `${r.long}, details` });
      B = T.table(total, { ...base, fit: () => widen(total), label: "Total of the book, its headings put the positions in order", sorts: true, sorted: (key, first) => A.sortBy(key, first) });
      body.addEventListener("scroll", edges, { passive: true });
    }

    function widen(from) {
      const longest = new Map(), span = document.createRange();
      let more = false;
      for (const c of from.querySelectorAll(".lx-tb .lx-tc")) { const k = c.dataset.k, had = longest.get(k); if (!SELF.has(k) && (!had || c.textContent.length > had.textContent.length)) longest.set(k, c); }
      for (const [k, c] of longest) {
        const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), first = walk.nextNode(), slot = MOVED.test(k) ? "m" : k;
        if (!first) continue;
        let last = first;
        while (walk.nextNode()) last = walk.currentNode;
        span.setStart(first, 0); span.setEnd(last, last.length);
        const need = Math.ceil(span.getBoundingClientRect().width) + (slot === "m" ? 6 : 1);
        if (lettering()) continue;
        if (need > c.clientWidth && need > (room[slot] || 0)) { room[slot] = need; more = true; }
      }
      if (more) both(); else if (from === body) edges();
    }
    const both = () => { A.set(rows); B.set(sum ? [sum] : []); };
    if (document.fonts) document.fonts.addEventListener("loadingdone", () => { if (made) both(); });
    const edges = () => { attr(body, "data-more", body.scrollHeight - body.clientHeight - body.scrollTop > 2 ? "1" : null); };

    function sayCards() {
      const kept = new Map([...cards.children].map((el) => [el.dataset.key, el]));
      cards.replaceChildren(...rows.map((r) => {
        const had = kept.get(idOf(r)), el = had || h("details", { class: "bk-card", "data-key": idOf(r) }, h("summary", null), h("div", { class: "bk-card-b" }));
        if (!had) el.addEventListener("toggle", () => { if (el.open) el.lastChild.replaceChildren(o.detail(el.lxR, true)); });
        el.lxR = r;
        const tone = toneOf(r.profit), watch = K.watchFirst(r.watch);
        el.firstChild.replaceChildren(mark(r.t, ctx.logos, 28), h("span", { class: "bk-card-n" }, h("b", null, r.t, r.idle ? null : h("i", null, F.int(r.n, r.f !== "shares"))), h("small", null, wordsOf(r)), watch ? h("em", { class: "bk-watch" }, K.WATCH_WORDS[watch.kind].short(watch, ctx.asOf)) : null),
          h("span", { class: "bk-card-v" }, h("b", null, noteOf(r) ? h("small", { class: "bk-model" }, noteOf(r)) : null, known(r.value) ? K.usdTo(r.value, unit(r, "value")) : DASH), h("small", { "data-tone": known(r.profit) && tone !== "flat" ? tone : null }, known(r.profit) ? K.usdTo(r.profit, unit(r, "value"), true) : r.idle ? "" : "no entry price")));
        if (el.open) el.lastChild.replaceChildren(o.detail(r, true));
        return el;
      }));
    }

    function strip() {
      const G = ctx.grid;
      if (!G || !sum) { o.grid.replaceChildren(); return; }
      const all = [sum, ...rows.filter((r) => r.cells)], at = all.find((r) => idOf(r) === of) || sum, top = Math.max(1, ...at.cells.map(Math.abs));
      const pick = h("select", { "aria-label": "Whose profit and loss", onchange: (e) => { of = idOf(all.find((r) => String(r.key) === e.target.value) || sum); strip(); o.grid.querySelector("select").focus({ preventScroll: true }); } }, all.map((r) => h("option", { value: String(r.key), selected: r === at || null }, r.total ? "The whole book" : `${r.t} ${wordsOf(r)}`)));
      o.grid.replaceChildren(h("label", { class: "bk-sel bk-of" }, pick), h("ol", { class: "bk-moved" }, movesOf(G).map(([m, j]) => {
        const v = at.cells[j], tone = Math.abs(v) < 0.5 ? null : toneOf(v);
        return h("li", null, h("span", null, m === 0 ? "0%" : F.pct(Math.expm1(m * G.day), 1, true)), h("i", { "aria-hidden": "true", "data-tone": tone, style: { "--k": f3(Math.abs(v) / top) } }), h("b", { "data-tone": tone }, cellMoney(v)));
      })));
    }

    function paint() {
      if (!width) return;
      const small = width < CARDS;
      o.shape(small ? "cards" : width >= BOTH ? "both" : "one");
      if (small) {
        if (o.rows.firstChild !== cards) o.rows.replaceChildren(cards);
        sayCards();
        strip();
        return;
      }
      if (o.rows.firstChild !== total) o.rows.replaceChildren(total, body);
      if (!made) build();
      both();
    }

    let tall = 0;
    const size = () => { const w = o.rows.clientWidth, at = innerHeight; if (Math.abs(w - width) >= 1) { width = w; tall = at; paint(); } else if (at !== tall) { tall = at; if (made && width >= CARDS) edges(); } };
    if (window.ResizeObserver) new ResizeObserver(size).observe(o.rows);
    window.addEventListener("resize", size);
    width = o.rows.clientWidth;

    return Object.freeze({
      set(next) {
        rows = next.rows; sum = next.total; ctx.logos = next.logos || {}; ctx.market = next.market; ctx.grid = next.grid; ctx.asOf = next.asOf; ctx.day = next.day || "Today";
        const shares = ctx.parts = rows.map((r) => r.tail).filter(known);
        ctx.tailTop = Math.max(0.0001, ...shares); ctx.tailOff = Math.max(0, ...shares.map((v) => -v));
        if (ctx.tailOff < 0.0005) ctx.tailOff = 0;
        ctx.tailRoom = Math.max(38, ...shares.map((v) => 7.4 * K.share(v).length + 8));
        ctx.odds = rows.some((r) => r.odds && r.odds.end);
        ctx.gridTop = Math.max(0, ...rows.flatMap((r) => (r.cells || []).map(Math.abs)));
        if (!width) width = o.rows.clientWidth;
        paint();
      },
      view(next) { view = next; paint(); },
      release() { if (A) A.release(); },
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookList: Object.freeze({ mount, mark }) }));
})();
