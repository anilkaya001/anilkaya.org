(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel, Q = UI && UI.fieldRead, T = UI && UI.luxTable;
  if (!UI || !M || !Q || !T || UI.fieldPanels) return;
  const { h, s, F } = UI, { real, clamp } = M, { put, attr, why, cell } = T, DASH = "\u2014", MINUS = "\u2212", KIN = 22;
  const mark = (t, size) => (UI.asset ? UI.asset.mark(t, { size }) : h("span"));
  const nameOf = (t) => (UI.asset ? UI.asset.name(t) : null);
  const at = (lens, q) => lens.lo + (lens.hi - lens.lo) * q;
  const toneOf = (lens, said) => (lens.kind !== "sign" ? null : said.startsWith(MINUS) ? "down" : said.startsWith("+") ? "up" : null);
  const ticker = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);

  const PAST = Object.freeze({ move: ["Past one typical day", "Inside it"], flow: ["A tenth or more on one side", "Less"], vol: ["Upper half of its year", "Lower half"], premium: ["20 points or more apart", "Closer"], dealers: ["3% of volume or more", "Less"], reports: ["", "Later"] });

  function keyPanel(host, on) {
    const title = h("h2", { class: "ui-mod-t", id: "fldKeyT" }), clear = h("button", { type: "button", class: "ui-more", hidden: true }, "Clear"), info = h("button", { type: "button", class: "lx-ib", id: "fldInfoBtn", "aria-label": "How to read the field", "aria-haspopup": "dialog", onclick: () => on.about(info) }, UI.glyph("info")), canvas = h("canvas", { "aria-hidden": "true" });
    const thumb = (label, id) => h("button", { type: "button", class: "fld-th", id, role: "slider", "aria-label": label, "aria-valuemin": "0", "aria-valuemax": "100" });
    const lo = thumb("Lowest kept", "fldLo"), hi = thumb("Highest kept", "fldHi"), box = h("div", { class: "fld-key-b" }, canvas, lo, hi), ends = [0, 1, 2].map(() => h("span", { "aria-hidden": "true" })), kinds = ["lit", "quiet", "held"].map((k) => { const text = h("span"), n = h("b"); return { k, text, n, el: h("li", null, h("i", { "data-k": k, "aria-hidden": "true" }), text, n) }; }), note = h("p", { class: "fld-key-n" });
    host.replaceChildren(h("header", { class: "ui-mod-h" }, title, h("span", { class: "ui-mod-sp" }), info), box, h("div", { class: "fld-key-e" }, ends[0], ends[1], clear, ends[2]), h("ul", { class: "fld-key-k" }, kinds.map((x) => x.el)), note);
    let lens = M.LENSES[0], unit = "", range = [0, 1], drag = null;
    const whole = () => range[0] <= 0.001 && range[1] >= 0.999, tell = () => on.filter(whole() ? null : range.slice());
    const seat = () => {
      [[lo, 0], [hi, 1]].forEach(([el, k]) => { el.style.left = range[k] * 100 + "%"; attr(el, "aria-valuenow", F.int(range[k] * 100)); attr(el, "aria-valuetext", lens.say(at(lens, range[k])) + " " + unit); });
      clear.hidden = whole();
      host.toggleAttribute("data-on", !whole());
    };
    const spot = (e) => { const r = box.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    box.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const grip = e.target === lo ? 0 : e.target === hi ? 1 : -1;
      drag = { from: spot(e), grip, moved: false };
      box.setPointerCapture(e.pointerId);
      e.preventDefault();
      if (grip >= 0) (grip ? hi : lo).focus({ preventScroll: true });
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const q = spot(e);
      if (!drag.moved && Math.abs(q - drag.from) < 0.02) return;
      drag.moved = true;
      range = drag.grip < 0 ? [Math.min(drag.from, q), Math.max(drag.from, q)] : drag.grip === 0 ? [Math.min(q, range[1] - 0.02), range[1]] : [range[0], Math.max(q, range[0] + 0.02)];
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
        const R = o.R;
        lens = R.lens;
        unit = R.unit;
        range = o.filter ? o.filter.slice() : [0, 1];
        put(title, R.key);
        put(ends[0], lens.end(lens.lo));
        ends[1].textContent = M.signedKind(lens) ? "0" : "\u2060";
        put(ends[2], lens.end(lens.hi));
        host.style.setProperty("--k0", o.css(lens, M.signedKind(lens) ? lens.lo : lens.hi));
        host.style.setProperty("--k1", o.css(lens, lens.hi));
        let lit = 0;
        for (let i = 0; i < R.values.length; i++) if (R.state[i] === Q.READ && M.heatOf(lens, R.values[i], o.hz) > 0) lit++;
        const held = R.count.held > 0, rest = R.count.held + R.count.none, rows = [[PAST[lens.id][0] || (o.hz ? "Within " + o.hz + " sessions" : "Within the horizon"), lit], [PAST[lens.id][1], R.count.read - lit], [held ? "Figure of " + F.day(R.night || "") + (R.count.none ? ", or none" : "") : R.rep && R.live ? "No reading at this minute" : "No figure stored", rest]];
        kinds.forEach((x, k) => { x.text.textContent = rows[k][0]; put(x.n, F.int(rows[k][1])); x.el.hidden = k === 2 && !rest; });
        note.textContent = "Near lights move together. " + o.size;
        const W = box.clientWidth, H = box.clientHeight, n = Math.max(24, Math.round(W / 5)), bins = new Float64Array(n);
        for (let i = 0; i < R.values.length; i++) if (R.state[i] === Q.READ) bins[Math.min(n - 1, Math.floor(Q.placeOf(lens, R.values[i]) * n))]++;
        const top = Math.max(1, ...bins), c = canvas.getContext("2d"), w = W / n;
        canvas.width = Math.round(W * o.dpr);
        canvas.height = Math.round(H * o.dpr);
        c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
        c.clearRect(0, 0, W, H);
        for (let k = 0; k < n; k++) {
          const q = (k + 0.5) / n, y = Math.sqrt(bins[k] / top) * (H - 8), inside = q >= range[0] - 1e-6 && q <= range[1] + 1e-6;
          c.globalAlpha = inside ? 1 : 0.2;
          c.fillStyle = o.css(lens, at(lens, q));
          if (bins[k]) c.fillRect(k * w + 0.5, H - 5 - y, Math.max(1, w - 1.5), y);
          c.fillRect(k * w, H - 2, w + 0.5, 2);
        }
        seat();
      },
    };
  }

  const ENDS = Object.freeze({ move: ["Up most", "Down most"], flow: ["Most bullish", "Most bearish"], premium: ["Implied above realised", "Implied below realised"], dealers: ["Long gamma", "Short gamma"] });
  const ONE = Object.freeze({ vol: ["Highest", "percentile of its year"], reports: ["Next to report", "in sessions"] });
  const row = (R, i) => ({ i, t: R.field.t[i], v: R.values[i] });

  function topPanel(host, on) {
    const title = h("h2", { class: "ui-mod-t", id: "fldTopT" }, "Furthest out"), meta = h("span", { class: "lx-meta" }), since = h("span", { class: "lx-since", "aria-live": "polite" }), body = h("div", { class: "fld-top-b" }), kin = h("div", { class: "fld-top-b", hidden: true });
    host.replaceChildren(h("header", { class: "ui-mod-h" }, title, meta, since), body, kin);
    let lens = M.LENSES[0], unit = "", made = null, held = null;
    const groups = () => held || (held = T.table(kin, {
      label: "Groups of names that move together", key: (r) => "g" + r.k, fill: [24, 30], note: since,
      cols: [{ k: "g", t: "", l: true, lead: true, min: 96, w: "minmax(96px, 1fr)", f: (n, r) => { if (n.fldN !== r.name) { n.fldN = r.name; n.replaceChildren(...[n.querySelector(".lx-go"), h("b", { class: "lx-tk" }, r.name.replace(" and peers", ""))].filter(Boolean)); } } }, cell.text((r) => r.part, { k: "n", min: 58, p: 1 }), { k: "v", t: "", min: 46, f: (n, r) => { const said = lens.say(r.v); put(n, said, toneOf(lens, said) || "flat"); } }],
      said: (r) => r.name + ", " + r.part + ", median " + lens.say(r.v) + " " + unit, pick: (r) => { on.group(r.k); return true; },
    }));
    const list = () => made || (made = T.table(body, {
      label: "Names furthest out", key: (r) => (r.band === undefined ? r.t : "b" + r.band), fill: [24, 30], note: since,
      cols: [cell.name({ size: 18, min: 58 }), { k: "v", t: "", min: 52, f: (n, r) => { const said = lens.say(r.v); put(n, said, toneOf(lens, said) || "flat"); } }],
      said: (r) => r.t + ", " + lens.say(r.v) + " " + unit, pick: (r) => { on.pick(r.i); return true; }, peek: (r) => on.point(r && r.band === undefined ? r.i : -1),
    }));
    return {
      paint(R, inside, asList) {
        lens = R.lens;
        unit = R.unit;
        const packs = asList ? Q.listed(R) : [], apart = packs.length > 2;
        body.hidden = apart;
        kin.hidden = !apart;
        if (apart) {
          title.textContent = "Groups";
          put(meta, "median, " + unit);
          groups().set(packs.map((g) => ({ k: g.k, v: g.v, name: Q.pack(R, g), part: Q.part(g, true) || F.int(g.of) + " names" })));
          return;
        }
        const signed = M.signedKind(lens), tall = body.clientHeight || 300, step = tall > 640 ? 30 : 24, most = clamp(Math.floor(tall / step) - (signed ? 2 : 0), 4, 40), both = M.standouts(lens, R.values, (i) => R.state[i] === Q.READ && inside(i), R.field.r, most), first = signed ? Math.min(both[0].length, Math.max(most >> 1, most - both[1].length)) : most, sets = signed ? [both[0].slice(0, first), both[1].slice(0, most - first)] : both;
        title.textContent = signed ? "Furthest out" : ONE[lens.id][0];
        put(meta, signed ? unit : ONE[lens.id][1]);
        list().set(sets.flatMap((own, k) => (own.length ? [...(signed ? [{ band: ENDS[lens.id][k] }] : []), ...own.map((i) => row(R, i))] : [])));
      },
    };
  }

  function chipsPanel(host, on) {
    const made = new Map();
    return {
      paint(R, inside) {
        const lens = R.lens, signed = M.signedKind(lens), sets = M.standouts(lens, R.values, (i) => R.state[i] === Q.READ && inside(i), R.field.r, signed ? 4 : 8), own = signed ? sets[0].flatMap((i, k) => [i, sets[1][k]]).concat(sets[1].slice(sets[0].length)).filter((i) => i !== undefined) : sets[0];
        host.replaceChildren(...own.map((i) => {
          let el = made.get(i);
          if (!el) { const v = h("span"); made.set(i, el = h("button", { type: "button", class: "fld-chip", onclick: () => on.pick(i) }, h("b", null, R.field.t[i]), v)); el.lxB = v; }
          const said = lens.say(R.values[i]);
          put(el.lxB, said, toneOf(lens, said) || "flat");
          return el;
        }));
      },
    };
  }

  function kinTable(host, on, o) {
    let now = o;
    const said = (r) => (r.r < 0 ? MINUS : "") + F.px(Math.abs(r.r), 2), own = T.table(host, {
      label: "Names " + o.t + " moves with", key: (r) => (r.band === undefined ? r.t : "band"), fill: [KIN, 28],
      cols: () => [{ ...cell.name({ size: 18, min: 58 }), t: now.partners.length ? "Moves with" : "Moves against" }, { k: "r", t: "Corr.", min: 38, said: "Correlation of daily moves, beyond the market", f: (n, r) => put(n, said(r)) }, { k: now.lens, t: now.unit, min: Math.max(46, now.unit.length * 6), f: (n, r) => { const x = now.at(r.i), has = real(x.v), text = has ? x.lens.say(x.v) : null; put(n, text, has && !x.old ? toneOf(x.lens, text) || "flat" : "flat"); attr(n, "data-old", x.old ? "1" : null); why(n, x.note || null); } }],
      said: (r) => r.t + ", correlation " + said(r), pick: (r) => { on.go(r.i); return true; }, peek: (r) => on.point(r && r.band === undefined ? r.i : -1),
    });
    return (next) => {
      now = next;
      const room = Math.floor((host.clientHeight - 18) / KIN);
      let a = next.partners.length, b = next.against.length;
      while (a + b + (a && b ? 1 : 0) > room && (a > 2 || b > 1)) { if (b > 1 && b >= a - 2) b--; else if (a > 2) a--; else b--; }
      const band = next.partners.length && next.against.length ? [{ band: "Moves against" }] : [];
      own.set([...next.partners.slice(0, a), ...band, ...next.against.slice(0, b)], { all: [...next.partners, ...band, ...next.against] });
    };
  }

  function peekPanel(host, on) {
    let made = null;
    const build = (o) => {
      const t = o.t, link = h("a", { href: ticker(t) }, t), firm = h("p", { class: "fld-pk-n" }, h("span")), px = h("b", { class: "fld-pk-px" }), day = h("span", { class: "fld-pk-d" }), when = h("small"), near = h("p", { class: "fld-pk-s" }, h("span", { class: "fld-pk-k" }), h("span", { class: "fld-pk-c" }), h("span")), more = o.partners.length || o.against.length ? h("div", { class: "fld-kin-t" }) : null;
      const measures = M.LENSES.map((lens) => {
        const v = h("b"), bar = h("i"), el = h("button", { type: "button", class: "fld-m", "data-lens": lens.id, onclick: () => on.lens(lens.id) }, h("span", null, lens.label), bar, v);
        return { lens, v, bar, el };
      });
      const kin = (rows, sign) => h("ul", { class: "fld-ps" }, rows.map((p) => h("li", null, h("a", { class: "fld-p", href: "#s=" + encodeURIComponent(p.t), "aria-label": p.t + ", correlation " + (p.r < 0 ? MINUS : "") + F.px(Math.abs(p.r), 2), onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); on.go(p.i); }, onpointerenter: () => on.point(p.i), onpointerleave: () => on.point(-1) }, h("b", null, p.t), h("span", null, sign + F.px(Math.abs(p.r), 2))))));
      const kins = h("div", { class: "fld-kin" }, o.partners.length ? kin(o.partners, "") : null, o.against.length ? kin(o.against, MINUS) : null);
      host.replaceChildren(
        h("header", { class: "ui-mod-h fld-pk-h" }, mark(t, 22), h("h2", { class: "ui-mod-t", id: "fldPeekT" }, link), firm, h("span", { class: "ui-mod-sp" }), h("a", { class: "ui-more fld-open", href: ticker(t), "aria-label": "Open " + t }, "Open"), h("button", { type: "button", class: "lx-x", "aria-label": "Let go of " + t, onclick: on.close }, UI.glyph("x"))),
        h("p", { class: "fld-pk-p" }, px, day, when),
        h("ul", { class: "fld-ms" }, measures.map((m) => h("li", null, m.el))),
        kins,
        ...[more, near].filter(Boolean),
      );
      return { t, kins, firm, px, day, when, near, measures, kin: more ? kinTable(more, on, o) : null };
    };
    return {
      paint(o) {
        if (!o) { made = null; host.replaceChildren(); return; }
        if (!made || made.t !== o.t) made = build(o);
        const m = made, moved = real(o.chg) ? F.pct(o.chg, 2, true) : null;
        m.firm.firstChild.textContent = nameOf(o.t) || o.place;
        attr(m.firm, "title", m.firm.textContent || null);
        put(m.px, real(o.px) ? F.px(o.px, 2) : DASH);
        put(m.day, moved || DASH, real(o.chg) ? (o.chg > 0 ? "up" : o.chg < 0 ? "down" : "flat") : "flat");
        m.when.textContent = o.stamp;
        const told = [o.kin, o.near, [...o.partners, ...o.against].some((p) => o.at(p.i).old) ? "Figures in grey are of " + o.night + "." : ""];
        [...m.near.children].forEach((el, k) => { const text = told[k] ? told[k] + " " : ""; if (el.textContent !== text) el.textContent = text; });
        if (m.kins) m.kins.toggleAttribute("data-more", m.kins.scrollWidth > m.kins.clientWidth + 1);
        if (m.kin) m.kin(o);
        for (const x of m.measures) {
          const { v, old, rank, note, unit } = o.of(x.lens), has = real(v), said = has ? x.lens.say(v) : DASH;
          put(x.v, said, old ? "flat" : toneOf(x.lens, said) || "flat");
          attr(x.el, "data-old", old ? "1" : null);
          attr(x.el, "aria-pressed", String(o.lens === x.lens.id));
          why(x.el, x.lens.label + ": " + said + (has ? " " + unit : "") + (note ? ". " + note : rank === null ? "" : ". Above " + F.pct(rank, 0) + " of names."));
          attr(x.bar, "data-none", rank === null || old ? "1" : null);
          x.bar.style.setProperty("--p", F.pct(rank === null ? 0 : clamp(rank, 0.01, 0.99), 1));
        }
      },
      focus() { const b = host.querySelector(".fld-pk-h a"); if (b) b.focus({ preventScroll: true }); },
    };
  }

  function timePanel(on) {
    const el = (id) => document.getElementById(id), host = el("fldTime"), play = el("fldPlay"), clock = el("fldClock"), now = el("fldNow"), day = el("fldDay"), track = el("fldTrack"), bars = el("fldBars"), input = el("fldAt"), hours = el("fldHours"), sum = el("fldSum"), lean = el("fldLean");
    let session = null;
    play.addEventListener("click", () => on.play());
    now.addEventListener("click", () => on.now());
    input.addEventListener("input", () => on.seek(session.open + Number(input.value)));
    input.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); on.play(); } });
    const drawBars = () => {
      const n = session.bins.length, top = Math.max(1, ...session.bins.map((b) => Math.max(b.up + b.no / 2, b.dn + b.no / 2))), wrap = (cls) => {
        const v = s("svg", { viewBox: "0 0 " + n + " 40", preserveAspectRatio: "none", class: cls });
        session.bins.forEach((b, k) => {
          const u = Math.sqrt(b.up / top) * 19, d = Math.sqrt(b.dn / top) * 19, o = b.up + b.dn > 0 ? 0 : Math.sqrt(b.no / 2 / top) * 19;
          if (o > 0) s("rect", { class: "n", x: k + 0.16, y: 20 - o, width: 0.68, height: o * 2 }, v);
          if (u > 0) s("rect", { class: "u", x: k + 0.16, y: 20 - u, width: 0.68, height: u }, v);
          if (d > 0) s("rect", { class: "d", x: k + 0.16, y: 20, width: 0.68, height: d }, v);
        });
        s("line", { class: "z", x1: 0, x2: n, y1: 20, y2: 20 }, v);
        return v;
      };
      const span = session.stop - session.open, X = (m) => F.pct((m - session.open) / span, 3), late = session.stop > session.close + 0.5;
      bars.replaceChildren(wrap("off"), wrap("on"), ...session.reads.map((r) => h("i", { class: "fld-read", style: { left: X(r.m) } })), late ? h("i", { class: "fld-bell", style: { left: X(session.close) } }) : "");
      const W = track.clientWidth || 600, room = 46 / W * span, every = [60, 120, 180].find((k) => k / span * W > 52) || 195, ticks = [session.open], end = late ? session.close : session.stop;
      for (let m = Math.ceil(session.open / 60) * 60; m < end; m += 60) if ((m / 60 - Math.ceil(session.open / 60)) % (every / 60) === 0 && m - ticks[ticks.length - 1] >= room && end - m >= room) ticks.push(m);
      ticks.push(end);
      hours.replaceChildren(...ticks.map((m) => h("span", { style: { left: X(m) } }, F.tick(m))));
    };
    return {
      load(x) { session = x; host.hidden = !x; if (!x) return; input.max = String(Math.round(x.stop - x.open)); drawBars(); },
      size() { if (session) drawBars(); },
      paint(o) {
        if (!session) return;
        const m = o.minute === null ? session.end : o.minute, span = session.stop - session.open, at = o.minute === null && session.end >= session.close ? "Close" : F.tick(m) + " TRT";
        track.style.setProperty("--at", F.pct((m - session.open) / span, 3));
        track.style.setProperty("--lit", F.pct(m >= session.end ? 1 : (m - session.open) / span, 3));
        input.value = String(Math.round(m - session.open));
        clock.textContent = at;
        now.hidden = o.minute === null;
        day.hidden = o.minute !== null;
        day.textContent = o.day;
        play.toggleAttribute("data-on", o.playing);
        attr(play, "aria-label", o.playing ? "Pause" : "Replay the session");
        sum.textContent = o.said;
        lean.textContent = o.lean;
        attr(input, "aria-valuetext", at + ", " + o.said + (o.lean ? ", " + o.lean : ""));
      },
    };
  }

  function listPanel(host, on) {
    const title = h("h2", { class: "ui-mod-t", id: "fldListT" }, "Every name"), meta = h("span", { class: "lx-meta" }), body = h("div", { class: "fld-list-b" }), none = h("p", { class: "fld-empty", hidden: true }, "No name sits in this range.");
    host.replaceChildren(h("header", { class: "ui-mod-h" }, title, meta), body, none);
    let o = null, made = null, was = "";
    const edge = () => { body.toggleAttribute("data-moved", body.scrollTop > 1); body.toggleAttribute("data-more", body.scrollHeight - body.scrollTop - body.clientHeight > 24); };
    body.addEventListener("scroll", edge, { passive: true });
    const lensCol = (lens, p) => ({
      k: lens.id, t: lens.label, min: Math.max(54, lens.label.length * 7), p, by: (r) => { const R = o.of(lens.id); return R.state[r.i] === Q.READ ? R.values[r.i] : null; },
      f: (n, r) => {
        const R = o.of(lens.id), st = R.state[r.i], v = st === Q.READ ? R.values[r.i] : R.past[r.i], said = real(v) ? lens.say(v) : null;
        put(n, said, st === Q.READ && said ? toneOf(lens, said) || "flat" : "flat");
        attr(n, "data-now", lens.id === o.lens.id ? "1" : null);
        why(n, st === Q.HELD ? "At the close of " + o.night : said === null ? o.why(lens.id, r.i) : null);
      },
    });
    const cols = () => {
      const price = cell.price((r) => (real(o.px[r.i]) ? o.px[r.i] : null), { p: 3, min: 62 }), day = cell.day((r) => (real(o.chg[r.i]) ? o.chg[r.i] : null), { p: 1, by: (r) => (o.priced[r.i] === Q.READ ? o.chg[r.i] : null) }), old = day.f;
      day.f = (n, r, c) => { old(n, r, c); if (o.priced[r.i] !== Q.READ) { attr(n, "data-tone", null); why(n, real(o.chg[r.i]) ? "At the close of " + o.night : "No price at this minute."); } else why(n, null); };
      const own = [cell.name({ size: 20, min: 92, fr: 1.4 }), cell.text((r) => r.place, { k: "place", t: "Sector", l: true, min: 104, p: 5, by: (r) => r.place, first: "asc" }), lensCol(o.lens, 0), price, day, ...M.LENSES.filter((l) => l.id !== o.lens.id).map((l, k) => lensCol(l, k < 2 ? 2 : 4)), { k: "cap", t: "Market value", min: 84, p: 5, by: (r) => (o.cap[r.i] > 0 ? o.cap[r.i] : null), f: (n, r) => put(n, o.cap[r.i] > 0 ? F.money(o.cap[r.i], false, 1) : null) }];
      const more = (k, t, col, dp) => ({ k, t, min: 72, by: (r) => (real(col[r.i]) ? col[r.i] : null), f: (n, r) => put(n, real(col[r.i]) ? F.pct(col[r.i], dp) : null) });
      return body.clientWidth > 1500 ? [...own.slice(0, -1), more("sig", "Typical day", o.sig, 2), more("iv", "Implied vol", o.iv, 0), ...own.slice(-1)].map((c) => (c.lead ? c : { ...c, w: `minmax(${c.min}px, 0.5fr)` })) : own;
    };
    return {
      show(next) {
        o = next;
        if (!made) made = T.table(body, { label: "Every name on the field", key: (r) => r.t, scroll: true, sorts: true, cols, said: (r) => r.t + ", " + (nameOf(r.t) || r.place), pick: (r) => { on.pick(r.i); return true; }, on: (r) => r.i === o.sel, mark: (el, r) => attr(el, "data-old", o.of(o.lens.id).state[r.i] === Q.READ ? null : "1") });
        const lens = o.lens, R = o.of(lens.id), rows = [], key = lens.id + (o.filter ? o.filter.join() : "");
        for (let i = 0; i < o.field.n; i++) if (o.inside(i)) rows.push({ i, t: o.field.t[i], place: o.field.sec[i] >= 0 ? M.sectorName(o.field.sectors[o.field.sec[i]]) : "" });
        const v = (r) => (R.state[r.i] === Q.READ ? R.values[r.i] : NaN), way = M.rising(lens) ? 1 : -1;
        rows.sort((a, b) => { const x = v(a), y = v(b), p = real(x), q = real(y); return p && q ? (y - x) * way || o.cap[b.i] - o.cap[a.i] || a.i - b.i : p === q ? (o.cap[b.i] || 0) - (o.cap[a.i] || 0) || a.i - b.i : p ? -1 : 1; });
        none.hidden = rows.length > 0;
        body.hidden = !rows.length;
        const old = rows.filter((r) => R.state[r.i] === Q.HELD).length;
        put(meta, Q.names(rows.length) + " by " + R.unit + (old && !o.small ? "; " + F.int(old) + " of them at the close of " + o.night : ""));
        if (key !== was) { was = key; made.sortBy(null, null); body.scrollTop = 0; }
        made.set(rows);
        edge();
      },
      size() { if (made) made.ask(); },
      find(t) { const go = [...body.querySelectorAll(".lx-tr")].find((r) => { const k = r.querySelector(".lx-tk"); return k && k.textContent === t; }); if (go) { go.scrollIntoView({ block: "center" }); const b = go.querySelector(".lx-go"); if (b) b.focus({ preventScroll: true }); } },
    };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { fieldPanels: Object.freeze({ keyPanel, topPanel, chipsPanel, peekPanel, timePanel, listPanel }) }));
})();
