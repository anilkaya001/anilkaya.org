(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel;
  if (!UI || !M || UI.fieldPanels) return;
  const { h, s, F } = UI, { real, clamp } = M, DASH = "\u2014", MINUS = "\u2212";
  const mark = (t, size) => (UI.asset ? UI.asset.mark(t, { size }) : h("span"));
  const nameOf = (t) => (UI.asset ? UI.asset.name(t) : null);
  const plural = (n, one) => F.int(n) + " " + one + (n === 1 ? "" : "s");
  const at = (lens, q) => lens.lo + (lens.hi - lens.lo) * q;
  const placeOf = (lens, v) => (real(v) ? clamp((v - lens.lo) / (lens.hi - lens.lo), 0, 1) : NaN);

  function keyPanel(host, on) {
    const unit = h("span", { id: "fldKeyU" }), clear = h("button", { type: "button", hidden: true }, "Clear"), canvas = h("canvas", { "aria-hidden": "true" });
    const thumb = (label, id) => h("button", { type: "button", class: "fld-th", id, role: "slider", "aria-label": label, "aria-valuemin": "0", "aria-valuemax": "100" });
    const lo = thumb("Lowest kept", "fldLo"), hi = thumb("Highest kept", "fldHi"), box = h("div", { class: "fld-key-b" }, canvas, lo, hi), ends = h("div", { class: "fld-key-e", "aria-hidden": "true" }), note = h("p", { class: "fld-key-n", id: "fldKeyN" });
    host.replaceChildren(h("div", { class: "fld-key-h" }, unit, clear), box, ends, note);
    let lens = M.LENSES[0], range = [0, 1], drag = null;
    const tell = () => on(range[0] <= 0.001 && range[1] >= 0.999 ? null : range.slice());
    const seat = () => {
      [[lo, 0], [hi, 1]].forEach(([el, k]) => {
        el.style.left = range[k] * 100 + "%";
        el.setAttribute("aria-valuenow", F.int(range[k] * 100));
        el.setAttribute("aria-valuetext", lens.say(at(lens, range[k])) + " " + lens.unit);
      });
      const off = range[0] <= 0.001 && range[1] >= 0.999;
      clear.hidden = off;
      host.toggleAttribute("data-on", !off);
    };
    const spot = (e) => { const r = box.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    box.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const q = spot(e), grip = e.target === lo ? 0 : e.target === hi ? 1 : -1;
      drag = { from: q, grip, moved: false };
      box.setPointerCapture(e.pointerId);
      e.preventDefault();
      if (grip >= 0) (grip ? hi : lo).focus({ preventScroll: true });
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const q = spot(e);
      if (!drag.moved && Math.abs(q - drag.from) < 0.02) return;
      drag.moved = true;
      if (drag.grip < 0) range = [Math.min(drag.from, q), Math.max(drag.from, q)];
      else if (drag.grip === 0) range = [Math.min(q, range[1] - 0.02), range[1]];
      else range = [range[0], Math.max(q, range[0] + 0.02)];
      seat();
      tell();
    });
    const end = () => { drag = null; };
    box.addEventListener("pointerup", end);
    box.addEventListener("pointercancel", end);
    [lo, hi].forEach((el, k) => el.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: -0.025, ArrowDown: -0.025, ArrowRight: 0.025, ArrowUp: 0.025, PageDown: -0.1, PageUp: 0.1 }[e.key], to = e.key === "Home" ? (k ? range[0] + 0.02 : 0) : e.key === "End" ? (k ? 1 : range[1] - 0.02) : by === undefined ? null : range[k] + by;
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      range = k ? [range[0], clamp(to, range[0] + 0.02, 1)] : [clamp(to, 0, range[1] - 0.02), range[1]];
      seat();
      tell();
    }));
    clear.addEventListener("click", () => { range = [0, 1]; seat(); tell(); lo.focus({ preventScroll: true }); });
    return {
      paint(o) {
        lens = o.lens;
        range = o.filter ? o.filter.slice() : [0, 1];
        host.hidden = false;
        unit.textContent = lens.key;
        const mid = M.signedKind(lens) ? "0" : null;
        ends.replaceChildren(...[lens.end(lens.lo), o.small ? lens.tiny : mid, lens.end(lens.hi)].filter((x) => x !== null).map((x) => h("span", null, x)));
        note.replaceChildren(...(o.note || []));
        const W = box.clientWidth, H = box.clientHeight, n = Math.max(24, Math.round(W / 5)), bins = new Float64Array(n);
        for (const v of o.values) { const q = placeOf(lens, v); if (real(q)) bins[Math.min(n - 1, Math.floor(q * n))]++; }
        const top = Math.max(1, ...bins), c = canvas.getContext("2d"), w = W / n;
        canvas.width = Math.round(W * o.dpr);
        canvas.height = Math.round(H * o.dpr);
        c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
        c.clearRect(0, 0, W, H);
        for (let k = 0; k < n; k++) {
          const q = (k + 0.5) / n, y = Math.sqrt(bins[k] / top) * (H - 7), inside = q >= range[0] - 1e-6 && q <= range[1] + 1e-6;
          c.globalAlpha = inside ? 1 : 0.22;
          c.fillStyle = o.css(lens, at(lens, q));
          if (bins[k]) c.fillRect(k * w + 0.5, H - 4 - y, Math.max(1, w - 1), y);
          c.fillRect(k * w, H - 3, w + 0.5, 3);
        }
        seat();
      },
    };
  }

  function measureRow(o, lens) {
    const v = o.value(lens.id), pct = o.rank(lens.id), has = real(v), said = has ? lens.say(v) : DASH;
    return h("button", {
      type: "button", class: "fld-m", "aria-pressed": String(o.lens === lens.id), "data-lens": lens.id,
      title: has ? lens.label + ": " + said + " " + lens.unit + (pct === null ? "" : ". Above " + F.pct(pct, 0) + " of names.") : lens.label + ": " + o.why(lens.id),
      onclick: () => o.pick(lens.id),
    }, h("span", null, lens.label), h("i", { "data-none": pct === null, style: pct === null ? null : { "--p": F.pct(clamp(pct, 0.01, 0.99), 1), "--ink": o.css(lens, v) } }), h("b", { "data-tone": lens.kind === "sign" && has ? (said.startsWith(MINUS) ? "down" : said.startsWith("+") ? "up" : null) : null }, said));
  }

  function peekPanel(host, o) {
    const href = "/flows/ticker/?t=" + encodeURIComponent(o.t), company = nameOf(o.t), move = real(o.chg) ? F.pct(o.chg, 2, true) : null;
    host.replaceChildren(
      h("div", { class: "fld-pk-h" }, mark(o.t, 34), h("div", null, h("h2", null, h("a", { href }, o.t)), h("p", { title: company || "" }, company || o.place)), h("button", { type: "button", class: "fld-pk-x", "aria-label": "Close " + o.t, onclick: o.close }, h("span", { "aria-hidden": "true" }, "\u00d7"))),
      h("p", { class: "fld-pk-p" }, real(o.px) ? F.px(o.px) : DASH, move ? h("span", { "data-tone": o.chg > 0 ? "up" : o.chg < 0 ? "down" : null }, move) : null, h("small", null, o.stamp)),
      h("ul", { class: "fld-ms" }, M.LENSES.map((lens) => h("li", null, measureRow(o, lens)))),
      h("p", { class: "fld-pk-t" }, h("span", null, o.partners.length ? "Moves with" : "No partner clears the bar"), h("span", null, o.partners.length ? "beyond the market" : "")),
      o.partners.length ? h("ul", { class: "fld-ps" }, o.partners.map((p) => h("li", null, h("a", { class: "fld-p", href: "#s=" + encodeURIComponent(p.t), "aria-label": p.t + ", correlation " + F.px(p.r, 2), onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); o.go(p.i); } }, mark(p.t, 20), h("b", null, p.t), h("i", { style: { "--r": F.pct(p.r, 0) } }), h("span", null, F.px(p.r, 2)))))) : null,
      h("a", { class: "fld-open", href }, "Open " + o.t),
    );
  }

  function timePanel(on) {
    const el = (id) => document.getElementById(id), host = el("fldTime"), play = el("fldPlay"), clock = el("fldClock"), now = el("fldNow"), track = el("fldTrack"), bars = el("fldBars"), input = el("fldAt"), hours = el("fldHours"), sum = el("fldSum");
    let session = null;
    play.addEventListener("click", () => on.play());
    now.addEventListener("click", () => on.now());
    input.addEventListener("input", () => on.seek(session.open + Number(input.value)));
    input.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); on.play(); } });
    const drawBars = () => {
      const n = session.bins.length, top = Math.max(1, ...session.bins.map((b) => Math.max(b.up + b.no / 2, b.dn + b.no / 2))), layer = (cls) => {
        const g = s("g", { class: cls });
        session.bins.forEach((b, k) => {
          const u = b.up / top * 20, d = b.dn / top * 20, o = b.no / 2 / top * 20;
          if (o > 0) s("rect", { class: "n", x: k + 0.12, y: 20 - u - o, width: 0.76, height: o, }, g), s("rect", { class: "n", x: k + 0.12, y: 20 + d, width: 0.76, height: o }, g);
          if (u > 0) s("rect", { class: "u", x: k + 0.12, y: 20 - u, width: 0.76, height: u }, g);
          if (d > 0) s("rect", { class: "d", x: k + 0.12, y: 20, width: 0.76, height: d }, g);
        });
        return g;
      };
      const wrap = (cls) => { const v = s("svg", { viewBox: "0 0 " + n + " 40", preserveAspectRatio: "none", class: cls }); v.append(layer("")); s("line", { class: "z", x1: 0, x2: n, y1: 20, y2: 20 }, v); return v; };
      bars.replaceChildren(wrap("off"), wrap("on"));
      const span = session.close - session.open, W = track.clientWidth || 600, room = 46 / W * span, every = [60, 120, 180].find((k) => k / span * W > 52) || 195, ticks = [session.open];
      for (let m = Math.ceil(session.open / 60) * 60; m < session.close; m += 60) if ((m / 60 - Math.ceil(session.open / 60)) % (every / 60) === 0 && m - ticks[ticks.length - 1] >= room && session.close - m >= room) ticks.push(m);
      ticks.push(session.close);
      hours.replaceChildren(...ticks.map((m) => h("span", { style: { left: F.pct((m - session.open) / span, 3) } }, F.tick(m))));
    };
    const NARROW = matchMedia("(max-width: 859.98px)"), seat = () => { if (NARROW.matches === (sum.parentNode === host)) { if (NARROW.matches) host.before(sum); else host.append(sum); } };
    seat();
    return {
      load(x) { session = x; host.hidden = sum.hidden = !x; if (!x) return; input.max = String(Math.round(x.close - x.open)); drawBars(); },
      size() { seat(); if (session) drawBars(); },
      paint(o) {
        if (!session) return;
        const m = o.minute === null ? session.end : o.minute, span = session.close - session.open, q = F.pct((m - session.open) / span, 3), t = o.tally;
        track.style.setProperty("--at", q);
        input.value = String(Math.round(m - session.open));
        clock.textContent = F.tick(m) + " TRT";
        now.hidden = o.minute === null;
        play.toggleAttribute("data-on", o.playing);
        play.setAttribute("aria-label", o.playing ? "Pause" : "Replay the session");
        const money = F.money(t.all, false, 1), lean = t.lean === null ? "no side stated" : F.pct(t.lean, 0) + " bullish", count = t.n === 1 ? "one" : F.int(t.n), noun = t.n === 1 ? " window" : " windows";
        input.setAttribute("aria-valuetext", F.tick(m) + " TRT, " + (t.n ? money + " in " + count + " flagged" + noun + ", " + lean : "no window yet"));
        sum.replaceChildren(h("b", null, t.n ? [money + " in " + count, h("span", null, " flagged"), noun] : "No window yet"), t.n ? lean + " of sided premium" : "");
      },
    };
  }

  const ENDS = Object.freeze({ move: ["Up most", "Down most"], flow: ["Most bullish", "Most bearish"], vol: ["Highest"], premium: ["Implied above", "Implied below"], dealers: ["Long gamma", "Short gamma"], reports: ["Next to report"] });
  function topPanel(host, on) {
    let shown = "";
    const row = (o, i) => {
      const v = o.values[i], said = o.lens.say(v), t = o.field.t[i];
      return h("li", null, h("button", {
        type: "button", class: "fld-tp", "data-i": i, "aria-label": t + ", " + said + " " + o.lens.unit,
        onclick: () => on.pick(i), onpointerenter: () => on.point(i), onpointerleave: () => on.point(-1), onfocus: () => on.point(i), onblur: () => on.point(-1),
      }, mark(t, 22), h("b", null, t), h("span", null, nameOf(t) || ""), h("i", { "data-tone": o.lens.kind === "sign" ? (said.startsWith(MINUS) ? "down" : "up") : null }, said)));
    };
    return {
      paint(o) {
        const sets = M.standouts(o.lens, o.values, o.use, o.field.r, M.signedKind(o.lens) ? 5 : 10), key = o.lens.id + sets.map((own) => own.map((i) => i + o.lens.say(o.values[i])).join()).join("|") + (UI.asset ? UI.asset.status() : "");
        if (key === shown) return;
        shown = key;
        host.replaceChildren(...sets.flatMap((own, k) => (own.length ? [h("p", { class: "fld-tp-h" }, ENDS[o.lens.id][k]), h("ul", null, own.map((i) => row(o, i)))] : [])));
      },
    };
  }

  const TEXT = ["t", "sector"], HOVER = matchMedia("(hover: hover)"), LONG_PX = 1180;
  function listPanel(host, on) {
    let sort = { id: "lens", down: true }, field = null, heads = [], lines = [], seats = "", last = null, long = false;
    const caption = h("caption", { class: "visually-hidden" }), top = h("tr", { role: "row" }), body = h("tbody", { role: "rowgroup" }), sub = h("th", { role: "rowheader" }), part = h("tr", { role: "row", class: "sub" }, sub), none = h("p", { class: "fld-empty" }, "No name sits in this range.");
    const table = h("table", { role: "table" }, caption, h("thead", { role: "rowgroup" }, top), body);
    const flag = (el, name, v) => { if (v === null) el.removeAttribute(name); else el.setAttribute(name, v); };
    const lenses = () => (long ? M.LENSES : [last.lens]);
    const by = (id, lens) => {
      if (id === "lens" && long && lens !== last.lens) { on.lens(lens.id); return; }
      sort = { id, down: sort.id === id ? !sort.down : true };
      show(last);
    };
    const head = (id, label, cls, lens = null) => {
      const words = h("span", null, label), arrow = h("i", { "aria-hidden": "true" }), unit = h("small");
      return { id, lens, words, arrow, unit, el: h("th", { role: "columnheader", class: cls }, h("button", { type: "button", onclick: () => by(id, lens) }, words, arrow, unit)) };
    };
    const frame = () => {
      long = host.clientWidth >= LONG_PX;
      heads = [head("t", "Name", "l"), head("sector", "Sector", "l w s"), ...lenses().map((lens) => head("lens", lens.label, "m", lens)), head("px", "Price", "w"), head("chg", "Change", ""), head("cap", "Market value", "w x"), head("flag", "Flagged today", "w x")];
      top.replaceChildren(...heads.map((x) => x.el));
      sub.setAttribute("aria-colspan", heads.length);
      table.toggleAttribute("data-long", long);
      lines = [];
      seats = "";
    };
    const sorted = (o) => {
      const f = o.field, own = { t: (i) => f.t[i], sector: (i) => (f.sec[i] >= 0 ? f.sectors[f.sec[i]] : ""), lens: (i) => o.values[i], px: (i) => o.px[i], chg: (i) => o.chg[i], cap: (i) => o.cap[i], flag: (i) => o.flagged[i] }, key = own[sort.id], way = sort.down ? 1 : -1, rows = [];
      for (let i = 0; i < f.n; i++) if (o.inside(i)) rows.push(i);
      return rows.sort((a, b) => {
        if (o.parted && o.held[a] !== o.held[b]) return o.held[a] - o.held[b];
        const x = key(a), y = key(b), p = real(x), q = real(y);
        if (TEXT.includes(sort.id)) return (x < y ? -1 : x > y ? 1 : 0) * way || a - b;
        if (!p || !q) return p === q ? a - b : p ? -1 : 1;
        return (y - x) * way || a - b;
      });
    };
    const build = (i, f) => {
      const t = f.t[i], place = f.sec[i] >= 0 ? f.sectors[f.sec[i]] : DASH, small = h("small", null, place), cell = (cls) => h("td", { role: "cell", class: cls }), px = cell("w"), chg = cell(""), cap = cell("w x"), sent = cell("w x");
      const name = h("a", { class: "fld-nm", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, mark(t, 26), h("span", null, h("b", null, t), small));
      const own = lenses().map(() => { const bar = h("span", { class: "fld-pct" }), said = h("b"), el = cell("m"); el.append(bar, said); return { el, bar, said }; });
      const tr = h("tr", { role: "row", "data-i": i }, h("td", { role: "cell", class: "l" }, name), h("td", { role: "cell", class: "l w s" }, place), own.map((x) => x.el), px, chg, cap, sent);
      return { tr, own, name, small, px, chg, cap, sent, was: {} };
    };
    const write = (i, o) => {
      const r = lines[i] || (lines[i] = build(i, o.field)), older = o.older(i), company = nameOf(o.field.t[i]), since = "At the close of " + o.night;
      const news = (name, now) => !Object.is(r.was[name], now) && ((r.was[name] = now), true);
      const tone = (el, v, side) => flag(el, "data-tone", v ? (side > 0 ? "up" : side < 0 ? "down" : null) : "none");
      const money = (el, v, why) => { el.textContent = v > 0 ? F.money(v, false, 1) : DASH; tone(el, v > 0, 0); flag(el, "title", v > 0 ? null : why); };
      const moved = news("older", older);
      if (company && news("name", company)) { r.small.textContent = company; r.name.title = company; }
      if (moved) flag(r.name, "data-old", older ? "" : null);
      lenses().forEach((lens, k) => {
        const v = o.measure(lens.id, i), pct = o.rank(lens.id, v), c = r.own[k];
        if (!(news("lens" + k, lens.id) | news("value" + k, v) | news("pct" + k, pct) | moved)) return;
        const has = real(v), said = has ? lens.say(v) : DASH;
        c.said.textContent = said;
        tone(c.el, has, lens.kind !== "sign" ? 0 : said.startsWith(MINUS) ? -1 : said.startsWith("+") ? 1 : 0);
        flag(c.el, "title", has ? (older && o.swift(lens) ? since + ". " : "") + (pct === null ? "" : "Above " + F.pct(pct, 0) + " of names.") : "No " + lens.label.toLowerCase() + ": " + o.why(lens.id, i));
        flag(c.bar, "data-none", pct === null ? "" : null);
        if (pct !== null) { c.bar.style.setProperty("--p", F.pct(clamp(pct, 0.01, 0.99), 1)); c.bar.style.setProperty("--ink", o.css(lens, v)); }
      });
      if (news("px", o.px[i]) | moved) { r.px.textContent = real(o.px[i]) ? F.px(o.px[i]) : DASH; tone(r.px, real(o.px[i]), 0); flag(r.px, "title", !real(o.px[i]) ? "No price at this minute." : older ? since : null); }
      if (news("chg", o.chg[i]) | moved) { r.chg.textContent = real(o.chg[i]) ? F.pct(o.chg[i], 2, true) : DASH; tone(r.chg, real(o.chg[i]), o.chg[i]); flag(r.chg, "title", !real(o.chg[i]) ? "No price at this minute." : older ? since : null); }
      if (news("cap", o.cap[i])) money(r.cap, o.cap[i], "No market value is stored.");
      if (news("sent", o.flagged[i])) money(r.sent, o.flagged[i], "None among the day's largest windows.");
      if (news("sel", i === o.sel)) flag(r.tr, "aria-selected", i === o.sel ? "true" : null);
      return r.tr;
    };
    const busy = () => body.contains(document.activeElement) || (HOVER.matches && body.matches(":hover"));
    const show = (o, live) => {
      last = o;
      o.parted = sort.id === "lens" || sort.id === "px" || sort.id === "chg";
      if (o.field !== field || !heads.length) { field = o.field; frame(); }
      const rows = sorted(o), trs = rows.map((i) => write(i, o)), old = o.parted ? rows.filter((i) => o.held[i] === 1).length : 0, order = rows.join() + "|" + old;
      heads.forEach((x) => {
        const mine = sort.id === x.id && (x.lens === null || !long || x.lens === o.lens), up = sort.down === TEXT.includes(x.id);
        if (x.lens) { x.words.textContent = long ? x.lens.label : o.lens.label; x.unit.textContent = long ? x.lens.tiny + (o.fresh && !o.swift(x.lens) ? " \u00b7 " + o.night : "") : ""; }
        x.arrow.textContent = mine ? (up ? "\u2191" : "\u2193") : "";
        flag(x.el, "aria-sort", mine ? (up ? "ascending" : "descending") : null);
      });
      caption.textContent = plural(rows.length, "name") + " by " + o.lens.label.toLowerCase();
      sub.textContent = plural(old, "name") + " at the close of " + o.night;
      const want = rows.length ? table : none;
      if (host.firstChild !== want) host.replaceChildren(want);
      if (order === seats || (live && seats && busy())) return;
      seats = order;
      if (old) trs.splice(rows.length - old, 0, part);
      const at = document.activeElement, was = body.contains(at) ? lines[at.closest("tr").dataset.i] : null;
      body.replaceChildren(...trs);
      if (was) was.name.focus({ preventScroll: true });
    };
    new ResizeObserver(() => { if (last && host.clientWidth && long !== host.clientWidth >= LONG_PX) { frame(); show(last); } }).observe(host);
    body.addEventListener("click", (e) => { const tr = e.target.closest("a") ? null : e.target.closest("tr[data-i]"); if (tr) on.pick(Number(tr.dataset.i)); });
    return { show, reset() { sort = { id: "lens", down: true }; } };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { fieldPanels: Object.freeze({ keyPanel, peekPanel, timePanel, topPanel, listPanel, placeOf, plural }) }));
})();
