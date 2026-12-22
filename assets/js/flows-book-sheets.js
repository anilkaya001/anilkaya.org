(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.bookKit, L = UI && UI.lux;
  if (!K || !L || UI.bookSheets) return;
  const { h, F, DASH } = UI;
  const known = (v) => typeof v === "number" && Number.isFinite(v);
  const tone = (v) => (known(v) && Math.abs(v) >= 0.5 ? L.toneOf(v) : null);
  const money = (v, plus) => (known(v) ? K.usd(v, plus) : DASH);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

  function dialog() {
    let box = null, after = null, kind = null;
    const made = () => {
      box = L.sheet({ id: "bkSheet", title: "", onClose: () => { box.body.replaceChildren(); kind = null; const f = after; after = null; if (f) f(); } });
      return box;
    };
    return Object.freeze({
      open(name, title, node, onClose) {
        const own = box || made();
        own.title.textContent = title; own.body.replaceChildren(node); own.body.scrollTop = 0; own.el.dataset.kind = kind = name; after = onClose || null;
        own.open();
        const first = own.body.querySelector("[autofocus]");
        if (first) first.focus();
      },
      close(then) { if (then && kind) { const had = after; after = () => { if (had) had(); then(); }; } else if (then) then(); if (box) box.close(); }, get kind() { return kind; }, swap(node) { const top = box.body.scrollTop; box.body.replaceChildren(node); box.body.scrollTop = top; },
    });
  }

  const twice = (label, sure, onYes, o = {}) => {
    let timer = 0;
    const b = h("button", { type: "button", class: "lx-btn", "data-kind": o.kind || "quiet", "aria-label": o.label || null }, label);
    b.addEventListener("click", () => {
      clearTimeout(timer);
      if (b.dataset.sure) { delete b.dataset.sure; b.textContent = label; onYes(); return; }
      b.dataset.sure = "1"; b.textContent = sure;
      timer = setTimeout(() => { delete b.dataset.sure; b.textContent = label; }, 5000);
    });
    return b;
  };

  const WHERE = Object.freeze({
    device: "Kept only in this browser. Clearing this site's data deletes it.",
    account: "Kept encrypted in your account. It opens on every device you sign in on.",
    names: "We send the names, never the sizes, to our server to fetch their figures.",
    never: "No position reaches our data feed, an AI model or a log.",
    restore: "Deleted data stays in the database restore history for up to 30 days.",
  });

  function books(o) {
    const { S, doc } = o, root = h("div", { class: "bk-books" }), said = h("p", { class: "bk-fault", role: "status" });
    const run = async (job) => { said.textContent = ""; const r = await job; if (r && !r.ok && r.said) said.textContent = r.said; return r; };
    const rows = doc.books.map((b, i) => {
      const here = i === doc.at, legs = b.p.reduce((s, p) => s + p.legs.length, 0);
      const row = h("div", { class: "bk-b", "data-on": here ? "1" : null });
      const pick = h("button", { type: "button", class: "bk-b-pick", "aria-pressed": String(here), onclick: () => run(o.pick(i)) }, h("b", null, b.n), h("small", null, b.p.length ? `${count(b.p.length, "position")}, ${count(legs, "leg")}` : "Empty"));
      const rename = h("button", { type: "button", class: "lx-btn", "data-kind": "quiet", "aria-label": `Rename ${b.n}`, onclick: () => {
        const field = h("input", { class: "bk-in", type: "text", maxlength: K.BOOK_DOC.NAME_CHARS, value: b.n, "aria-label": "Name of the book", autocomplete: "off", spellcheck: "false" });
        const form = h("form", { class: "bk-b bk-b-edit", onsubmit: (e) => { e.preventDefault(); run(o.rename(i, field.value)); } }, field, h("button", { type: "submit", class: "lx-btn" }, "Save"));
        row.replaceWith(form); field.focus(); field.select();
      } }, "Rename");
      row.append(pick, rename, twice("Delete", "Delete it?", () => run(o.drop(i)), { label: `Delete ${b.n}` }));
      return row;
    });
    const field = h("input", { class: "bk-in", type: "text", maxlength: K.BOOK_DOC.NAME_CHARS, placeholder: "Name of a new book", "aria-label": "Name of a new book", autocomplete: "off", spellcheck: "false" });
    const fresh = doc.books.length < K.BOOK_DOC.BOOKS ? h("form", { class: "bk-b bk-b-edit", onsubmit: (e) => { e.preventDefault(); run(o.create(field.value)); } }, field, h("button", { type: "submit", class: "lx-btn" }, "Create")) : null;
    const home = h("div", { class: "bk-home" }, h("h3", null, "Where it is kept"));
    if (S.canAccount || S.place === "account") {
      const seg = UI.segmented("Where the books are kept", [{ label: "This device" }, { label: "Your account" }], async (i) => { const r = await run(o.move(i ? "account" : "device")); if (r && !r.ok) seg.pick(S.place === "account" ? 1 : 0); }, S.place === "account" ? 1 : 0);
      home.append(seg);
    }
    home.append(h("p", null, WHERE[S.place === "account" ? "account" : "device"]), h("p", null, WHERE.names), h("p", null, WHERE.never), S.place === "account" ? h("p", null, WHERE.restore) : "", twice("Delete every book", "Delete all of them?", () => run(o.erase()), { kind: "risk" }));
    root.append(h("div", { class: "bk-bl" }, rows, fresh), said, home);
    return root;
  }

  function lost(o) {
    return h("div", { class: "bk-books" }, h("p", null, "The copy in your account could not be read."), h("p", null, "Nothing was changed. You can try again, or delete it and start over."), h("div", { class: "bk-acts" }, h("button", { type: "button", class: "lx-btn", "data-kind": "quiet", onclick: () => o.again() }, "Try again"), twice("Delete it", "Delete the account copy?", () => o.erase())));
  }

  function paste(o) {
    const area = h("textarea", { class: "bk-area", rows: 6, spellcheck: "false", autocomplete: "off", autocapitalize: "off", "aria-label": "Positions, one a line, or a table from a broker", placeholder: "One position a line, or a table copied from your broker.", autofocus: "" });
    const sum = h("p", { class: "bk-sum", role: "status" }), list = h("div", { class: "bk-pl" }), box = h("input", { type: "checkbox", id: "bkSwap" }), go = h("button", { type: "button", class: "lx-btn", "data-kind": "main", disabled: true }, "Add");
    const fixed = new Map();
    let timer = 0, turn = 0, rows = [];

    async function read() {
      const mine = ++turn, text = area.value, asOf = o.asOf(), known = o.known();
      const first = K.parseText(text, { asOf, known: null }), names = [...new Set(first.rows.filter((r) => r.ok).map((r) => r.pos.t))].filter((t) => o.listed(t) === undefined);
      if (names.length) { sum.textContent = "Reading the expiries."; await o.need(names); if (mine !== turn) return; }
      const parsed = known ? K.parseText(text, { asOf, known }) : first;
      rows = parsed.rows.map((r, i) => {
        const base = r.ok || r.code !== "cover" ? r : first.rows[i] && first.rows[i].ok ? { ...first.rows[i], line: r.line } : r;
        if (!base.ok) return { line: base.line, ok: false, why: base.why };
        const pos = fixed.get(base.line) || base.pos, days = o.listed(pos.t);
        if (days === null || days === undefined) return { line: base.line, ok: false, why: days === null ? `${pos.t} is not covered here.` : "The stored prices did not load." };
        const d = K.resolvePosition(pos, days, asOf);
        return d.ok ? { line: base.line, ok: true, pos: d.pos, took: d.took } : { line: base.line, ok: false, why: K.sayDate(d, asOf), pos, date: d };
      });
      paint();
      const good = rows.filter((r) => r.ok), each = good.some((r) => r.pos.e !== null && r.pos.f !== "shares") ? await o.each(good.map((r) => r.pos)) : null;
      if (mine !== turn || !each) return;
      good.forEach((r, i) => { r.each = each[i]; });
      if (each.some((e) => e !== null)) paint();
    }

    function paint() {
      const asOf = o.asOf(), good = rows.filter((r) => r.ok), bad = rows.filter((r) => !r.ok), room = K.takeWithin(box.checked ? [] : o.held(), good.map((r) => r.pos));
      sum.textContent = !rows.length ? "" : `${good.length} read${bad.length ? `, ${bad.length} not read` : ""}${room.over.length ? `, ${room.over.length} over the limit of ${K.BOOK_LIMITS.legs} legs or ${K.BOOK_LIMITS.names} names` : ""}.`;
      list.replaceChildren(
        ...(bad.length ? [h("h3", null, "Not read"), ...bad.map((r) => h("div", { class: "bk-p", "data-bad": "1" }, h("code", null, r.line), h("span", null, r.why, r.date ? UI.bookEntry.nearButtons(r, asOf, (pos) => { fixed.set(r.line, pos); read(); }) : "")))] : []),
        ...(good.length ? [bad.length ? h("h3", null, "Read") : null, ...good.map((r) => h("div", { class: "bk-p" }, h("b", null, K.sayPosition(r.pos, asOf)), h("span", null, K.sayCost(r.pos.e === null ? null : r.pos.e * r.pos.n * (r.pos.f === "shares" ? 1 : 100)), r.took.length ? " " + K.sayTook(r.took, asOf) : "", known(r.each) ? h("button", { type: "button", class: "bk-near", onclick: () => { fixed.set(r.line, { ...r.pos, e: r.each }); read(); } }, `${F.px(Math.abs(r.each), 2)} a share?`) : "")))].filter(Boolean) : []),
      );
      go.disabled = !room.taken.length;
      go.textContent = room.taken.length ? `Add ${count(room.taken.length, "position")}` : "Add";
    }

    area.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(read, 250); });
    box.addEventListener("change", paint);
    go.addEventListener("click", async () => {
      go.disabled = true;
      const room = K.takeWithin(box.checked ? [] : o.held(), rows.filter((r) => r.ok).map((r) => r.pos)), left = rows.filter((r) => !r.ok).map((r) => r.line).concat(room.over.map((p) => K.printPosition(p) || K.sayPosition(p)));
      const r = await o.add(room.taken, box.checked, left);
      if (!r.ok) { sum.textContent = r.said; go.disabled = false; }
    });
    if (o.text) { area.value = o.text; read(); }
    const held = o.held().length;
    return h("div", { class: "bk-paste" }, area, sum, list, h("div", { class: "bk-foot" }, held ? h("label", { class: "bk-check", for: "bkSwap" }, box, `Replace the ${count(held, "position")} here`) : null, go));
  }

  const saidLeg = (n, l, asOf) => `${F.int(n * l.q, true)} ${l.y === "S" ? "shares" : `${K.sayDay(l.x, asOf)} ${F.strike(l.k)} ${l.y === "C" ? "call" : "put"}`}`;

  function detail(r, o) {
    const root = h("div", { class: "bk-d" }), { pos } = r, asOf = o.asOf, units = r.units || {}, cash = (v, plus, of = "value") => (known(v) ? K.usdTo(v, units[of] || 1, plus) : DASH);
    const whole = (v) => (typeof v === "string" ? v.split(" ").flatMap((w, i) => [i ? " " : "", h("i", null, w)]) : v);
    const fact = (k, v, t, small) => h("div", { class: "bk-f" }, h("span", null, k), h("b", { "data-tone": t || null }, whole(v)), small ? h("small", null, small) : null);
    if (r.idle) root.append(h("p", { class: "bk-idle" }, K.IDLE_WORDS[r.idle] + " It is left out of every figure."));
    else {
      const ends = K.endsSaid(r.ends), when = r.end ? "at expiry" : null, odds = r.odds && r.odds.end, watch = (r.watch || []).map((w) => K.WATCH_WORDS[w.kind].long(w, asOf)), at = r.live ? (r.at ? "at " + o.time(r.at) : "") : `close of ${K.sayDay(r.from)}`;
      if (watch.length) root.append(h("ul", { class: "bk-watches" }, [...new Set(watch)].map((t) => h("li", null, t))));
      root.append(h("div", { class: "bk-fs" },
        fact(r.rough ? "Value, model" : "Value", cash(r.value), null, [h("span", { class: "bk-long" }, `${r.t} `), `${F.px(r.px, 2)}${at ? (r.live ? " " : ", ") + at : ""}`]),
        fact("Profit so far", cash(r.profit, true), tone(r.profit), r.part ? "a leg expired before the stored closes" : K.sayCost(r.cost)),
        fact(o.day.replace(/^./, (a) => a.toUpperCase()), cash(r.day, true, "day"), tone(r.day), r.fresh ? "since its entry" : r.later ? "opened since" : null),
        fact("Share of the tail", known(r.tail) ? K.tailSaid(r.tail) : DASH, null, known(r.es) ? K.drawn(-r.es, true) : null),
        r.odds && r.odds.settled ? fact("Chance of profit", "settled") : odds ? h("div", { class: "bk-f" }, h("span", null, `Profit on ${K.sayDay(r.odds.end)}`), h("b", null, r.odds.own ? K.share(r.odds.own.p) : DASH, " ", h("b", { "data-tone": "ice" }, known(r.odds.opt) ? K.share(r.odds.opt) : DASH)), h("small", null, r.odds.far ? "past three years no path is drawn" : "own history, options")) : null,
        fact("Delta", known(r.dollars) ? F.money(r.dollars, true) : DASH, null, known(r.market) && o.market ? `${F.money(r.market, true)} as ${o.market}` : null),
        fact("Gamma for 1%", known(r.bend) ? F.money(r.bend, true) : DASH, null, "change of delta"),
        fact("Vega", cash(r.vega, true, "vega"), null, "one point"),
        fact("Theta", cash(r.theta, true, "theta"), null, known(r.report) && Math.abs(r.report) >= 1 ? `the report apart, ${K.usd(r.report, true)}` : o.gap || null),
        ends ? fact("It can lose", ends.lose, ends.risk ? "down" : null, ends.kept ? `it makes ${ends.kept}` : when) : null,
        ends ? fact("It can make", ends.make, ends.gain ? "up" : null, ends.lost ? `it loses ${ends.lost}` : when) : null));
      const marks = [...new Set(r.legs.flatMap((l) => l.marks))], quoted = o.quotes || null;
      const cells = (l) => { const q = quoted ? quoted.of(l) : null; return quoted ? [h("td", { class: "bk-q-c" }, q ? F.px(q[0], 2) : l.y === "S" ? "" : DASH), h("td", { class: "bk-q-c" }, q ? F.px(q[1], 2) : l.y === "S" ? "" : DASH)] : []; };
      root.append(h("table", { class: "bk-legs" }, h("thead", null, h("tr", null, ["Leg", "Volatility", "Model", ...(quoted ? ["Bid", "Ask"] : []), "Value"].map((t) => h("th", { scope: "col" }, t)))),
        h("tbody", null, r.legs.map((l) => h("tr", null, h("th", { scope: "row" }, saidLeg(pos.n, l, asOf)), h("td", { "data-tone": "ice" }, l.iv === null ? "" : F.pct(l.iv, 1)), h("td", null, F.px(l.each, 2)), ...cells(l), h("td", null, cash(l.value)))),
          (r.ended || []).map((l) => h("tr", { class: "is-over" }, h("th", { scope: "row" }, saidLeg(pos.n, l, asOf)), h("td", null, "expired"), h("td", null, l.each === null ? DASH : F.px(l.each, 2)), ...(quoted ? [h("td"), h("td")] : []), h("td", null, l.each === null ? DASH : K.usd(pos.n * l.q * 100 * l.each)))))));
      const lines = [...marks.map((m) => K.MARK_WORDS[m]).filter(Boolean), quoted ? `Bid and ask of ${K.sayDay(quoted.day)}${quoted.at ? `, ${F.time(quoted.at)}` : ""}${quoted.px === null ? "" : `, ${r.t} at ${F.px(quoted.px, 2)}`}.` : null, K.closeSaid(quoted), r.legs.some((l) => l.floor) ? "Never less than exercising it pays." : null].filter(Boolean);
      if (lines.length) root.append(h("p", { class: "bk-marks" }, lines.join(" ")));
    }
    const text = K.printPosition(pos);
    if (o.edit) root.append(h("div", { class: "bk-acts" }, text ? h("button", { type: "button", class: "lx-btn", onclick: () => o.edit(r, text) }, "Edit") : null, h("button", { type: "button", class: "lx-btn", "data-kind": "risk", onclick: () => o.remove(r) }, "Remove")));
    return root;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookSheets: Object.freeze({ dialog, books, lost, paste, detail, WHERE }) }));
})();
