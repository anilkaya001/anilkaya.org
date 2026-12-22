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

  const COLUMNS = [
    { id: "t", label: "Name", cls: "" }, { id: "sector", label: "Sector", cls: "l w" }, { id: "lens", label: null, cls: "" }, { id: "rank", label: "Among all names", cls: "w" },
    { id: "px", label: "Price", cls: "w" }, { id: "chg", label: "Change", cls: "" }, { id: "cap", label: "Market value", cls: "w" }, { id: "flag", label: "Flagged today", cls: "w" },
  ];

  function listPanel(host, on) {
    let sort = { id: "lens", down: true };
    const show = (o) => {
      const f = o.field, lens = o.lens, col = { t: (i) => f.t[i], sector: (i) => (f.sec[i] >= 0 ? f.sectors[f.sec[i]] : ""), lens: (i) => o.values[i], rank: (i) => o.values[i], px: (i) => o.px[i], chg: (i) => o.chg[i], cap: (i) => o.cap[i], flag: (i) => o.flagged[i] };
      const key = col[sort.id], text = sort.id === "t" || sort.id === "sector", rows = [], split = sort.id !== "t" && sort.id !== "sector" && sort.id !== "cap" && sort.id !== "flag";
      for (let i = 0; i < f.n; i++) if (o.inside(i)) rows.push(i);
      rows.sort((a, b) => {
        if (split && o.held[a] !== o.held[b]) return o.held[a] - o.held[b];
        const x = key(a), y = key(b);
        if (text) return (x < y ? -1 : x > y ? 1 : 0) * (sort.down ? 1 : -1) || a - b;
        const p = real(x), q = real(y);
        if (!p || !q) return p === q ? a - b : p ? -1 : 1;
        return (y - x) * (sort.down ? 1 : -1) || a - b;
      });
      const head = h("tr", null, COLUMNS.map((c) => h("th", { scope: "col", class: c.cls, "aria-sort": sort.id === c.id ? (sort.down === !text ? "descending" : "ascending") : null },
        h("button", { type: "button", onclick: () => { sort = { id: c.id, down: sort.id === c.id ? !sort.down : true }; show(o); const b = host.querySelector('th[aria-sort] button'); if (b) b.focus({ preventScroll: true }); } }, c.id === "lens" ? lens.label : c.label, sort.id === c.id ? h("span", { "aria-hidden": "true" }, sort.down ? " \u2193" : " \u2191") : null))));
      const line = (i) => {
        const v = o.values[i], said = real(v) ? lens.say(v) : DASH, pct = o.rank(v), t = f.t[i];
        return h("tr", { "data-i": i, "aria-selected": i === o.sel ? "true" : null },
          h("td", null, h("a", { class: "fld-nm", href: "/flows/ticker/?t=" + encodeURIComponent(t) }, mark(t, 26), h("span", null, h("b", null, t), h("small", null, nameOf(t) || (f.sec[i] >= 0 ? f.sectors[f.sec[i]] : ""))))),
          h("td", { class: "l w" }, f.sec[i] >= 0 ? f.sectors[f.sec[i]] : DASH),
          h("td", { "data-tone": lens.kind === "sign" && real(v) ? (said.startsWith(MINUS) ? "down" : said.startsWith("+") ? "up" : null) : null, class: real(v) ? null : "q", title: real(v) ? (o.held[i] ? "At the close of " + o.night : null) : o.why(i) }, said),
          h("td", { class: "w" }, pct === null ? DASH : h("span", { class: "fld-pct", title: "Above " + F.pct(pct, 0) + " of names", style: { "--p": F.pct(clamp(pct, 0.01, 0.99), 1), "--ink": o.css(lens, v) } })),
          h("td", { class: "w" }, real(o.px[i]) ? F.px(o.px[i]) : DASH),
          h("td", { "data-tone": o.chg[i] > 0 ? "up" : o.chg[i] < 0 ? "down" : null }, real(o.chg[i]) ? F.pct(o.chg[i], 2, true) : DASH),
          h("td", { class: "w" }, o.cap[i] > 0 ? F.money(o.cap[i], false, 1) : DASH),
          h("td", { class: "w" + (o.flagged[i] > 0 ? "" : " q"), title: o.flagged[i] > 0 ? null : "None among the day's largest windows" }, o.flagged[i] > 0 ? F.money(o.flagged[i], false, 1) : DASH));
      };
      const cut = split ? rows.findIndex((i) => o.held[i] === 1) : -1, part = (n, words) => h("tr", { class: "sub" }, h("th", { scope: "rowgroup", colspan: COLUMNS.length }, F.int(n) + words));
      const body = h("tbody", null, rows.flatMap((i, k) => (k === cut && cut > 0 ? [part(rows.length - cut, " names at the close of " + o.night), line(i)] : [line(i)])));
      body.addEventListener("click", (e) => { if (e.target.closest("a")) return; const tr = e.target.closest("tr"); if (tr) on.pick(Number(tr.dataset.i)); });
      host.replaceChildren(rows.length ? h("table", null, h("caption", { class: "visually-hidden" }, plural(rows.length, "name") + " by " + lens.label.toLowerCase()), h("thead", null, head), body) : h("p", { class: "fld-empty" }, "No name sits in this range."));
    };
    return { show, reset() { sort = { id: "lens", down: true }; } };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { fieldPanels: Object.freeze({ keyPanel, peekPanel, timePanel, topPanel, listPanel, placeOf, plural }) }));
})();
