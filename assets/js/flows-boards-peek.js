(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, M = UI && UI.boardsModel;
  if (!L || !T || !M || UI.boardPeek) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, beam, point, smooth, toneOf, hue, hot, f1 } = L;
  const { num, times } = M;
  const NAMES = [["F", "Flow", true], ["P", "Positioning", true], ["D", "Path", true], ["O", "Quality", false], ["V", "Volatility", false]];
  const KINDS = Object.freeze({ call_wall: "Call wall", put_wall: "Put wall", zero_gamma: "Flip", max_pain: "Max pain" });
  const cards = new Map();

  const card = (t) => {
    if (cards.has(t)) return cards.get(t);
    const run = fetch("/api/flows/card?t=" + encodeURIComponent(t), { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.status === 404 ? { status: "absent" } : r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status))))
      .catch(() => { cards.delete(t); return { status: "failed" }; });
    cards.set(t, run);
    return run;
  };

  function shape(c, r) {
    if (!c || c.status === "absent" || c.status === "pending" || c.status === "failed" || !c.panels) return null;
    const P = c.panels, own = (k) => (P[k] && P[k].status === "ok" ? P[k] : null), ctx = own("context"), lv = own("levels"), pm = own("pricedMove"), z = lv && lv.zeroGamma ? lv.zeroGamma : null;
    const rows = ctx && Array.isArray(ctx.candles) ? ctx.candles.filter((k) => Array.isArray(k) && num(k[4]) > 0) : [];
    const levels = (lv && Array.isArray(lv.levels) ? lv.levels : []).filter((q) => KINDS[q.kind] && num(q.px) > 0 && !(q.kind === "max_pain" && q.thin)).map((q) => ({ name: KINDS[q.kind], px: q.px, kind: q.kind }));
    const px = z && z.profile && Array.isArray(z.profile.x) && Array.isArray(z.profile.g) ? z.profile.x.map((x, i) => [num(x), num(z.profile.g[i])]).filter((q) => q[0] !== null && q[1] !== null) : [];
    return { days: rows.map((k) => k[0]), closes: rows.map((k) => k[4]), levels, book: px, say: ctx && ctx.lead ? ctx.lead.say : null, lo: pm ? num(pm.low) : null, hi: pm ? num(pm.high) : null, span: pm ? num(pm.horizonDays) || 30 : null, at: r.px };
  }

  function chart(host, m, r) {
    stage(host, (el, W, H) => {
      const small = W < 520, gut = small ? 78 : 92, bw = m.book.length > 4 ? (small ? 64 : 110) : 0, x1 = W - gut - bw, top = 8, base = H - 18, last = m.closes[m.closes.length - 1], now = num(r.px) === null ? last : r.px;
      const near = m.levels.filter((q) => Math.abs(q.px / now - 1) < 0.35), all = m.closes.concat(near.map((q) => q.px), [now, m.lo, m.hi]).filter((v) => num(v) !== null), lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * 0.04, y = (v) => top + (hi + pad - v) / (hi - lo + 2 * pad) * (base - top), n = m.closes.length, x = (i) => i / (n - 1) * (x1 - 8);
      const svg = svgIn(el, W, H, r.t + ", a year of closes with the levels dealers hold.");
      let month = "", lastX = -99;
      m.days.forEach((d, i) => { const q = String(d).slice(0, 7); if (q === month) return; const first = month === ""; month = q; if (first || x(i) - lastX < 58 || x(i) > x1 - 24) return; lastX = x(i); s("path", { class: "lx-hair", d: `M${Math.round(x(i)) + 0.5} ${top}V${base}` }, svg); s("text", { class: "lx-tx-3", x: f1(x(i)), y: H - 4, "text-anchor": "middle", text: F.day(d).split(" ")[0] }, svg); });
      const tags = [{ y: y(now), text: F.px(now, 2), one: true }].concat(near.map((q) => ({ y: y(q.px), text: q.name + " " + F.px(q.px, 2).replace(/\.00$/, ""), px: q.px })));
      for (const q of near) s("path", { class: "lx-ref", d: `M0 ${f1(y(q.px))}H${x1 + bw}` }, svg);
      if (bw) {
        const top2 = Math.max(...m.book.map((q) => Math.abs(q[1]))) || 1, x0 = x1 + 10, wide = bw - 16, step = Math.abs(y(m.book[1][0]) - y(m.book[0][0]));
        for (const [p, g] of m.book) { const gy = y(p); if (gy < top || gy > base) continue; const k = Math.abs(g) / top2; s("path", { d: `M${x0} ${f1(gy)}h${f1(Math.max(1, k * wide))}`, stroke: hue(g >= 0 ? "ice" : "amber"), "stroke-width": f1(Math.max(1, Math.min(4, step - 1))), "stroke-opacity": f1(0.3 + 0.7 * k), fill: "none" }, svg); }
        s("path", { class: "lx-rule-l", d: `M${x0 - 0.5} ${top}V${base}` }, svg);
      }
      const P = m.closes.map((v, i) => [x(i), y(v)]);
      beam(svg, smooth(P), { tone: "white", w: 1.4, k: 0.35 });
      if (m.lo !== null && m.hi !== null) s("path", { d: `M${f1(x1 - 1)} ${f1(y(m.hi))}h5V${f1(y(m.lo))}h-5`, fill: "none", stroke: hot("white"), "stroke-width": 1.2 }, svg);
      point(svg, x(n - 1), y(now), { tone: toneOf(r.chg) === "flat" ? "white" : toneOf(r.chg), r: 3, k: 1 });
      tags.sort((a, b) => a.y - b.y);
      for (let i = 1; i < tags.length; i++) if (tags[i].y - tags[i - 1].y < 13) tags[i].y = tags[i - 1].y + 13;
      const over = tags[tags.length - 1].y - base;
      if (over > 0) for (let i = tags.length - 1, lim = base; i >= 0; i--, lim -= 13) tags[i].y = Math.min(tags[i].y, lim);
      for (const q of tags) s("text", { class: q.one ? "lx-tx-1" : "lx-tx-2", x: x1 + bw + 6, y: f1(q.y + 3.5), text: q.text }, svg);
    });
  }

  function scores(host, r) {
    const v = r.hist.map(num);
    stage(host, (el, W, H) => {
      const svg = svgIn(el, W, H, r.t + ", score at each of the last " + v.length + " sessions."), mid = Math.round(H / 2) + 0.5, pitch = Math.max(3, Math.min(14, (W - 40) / v.length)), x0 = W - 34 - pitch * v.length, half = H / 2 - 12;
      s("path", { class: "lx-rule-l", d: `M0 ${mid}H${W - 30}` }, svg);
      for (const g of [50, -50]) s("path", { class: "lx-hair", d: `M0 ${Math.round(mid - g / 100 * half) + 0.5}H${W - 30}` }, svg);
      s("text", { class: "lx-tx-3", x: W - 24, y: f1(mid - half / 2 + 3.5), text: "+50" }, svg);
      s("text", { class: "lx-tx-3", x: W - 24, y: f1(mid + half / 2 + 3.5), text: "\u221250" }, svg);
      v.forEach((q, i) => { if (q === null) return; const k = Math.min(1, Math.abs(q) / 100), on = i === v.length - 1; s("path", { d: `M${f1(x0 + i * pitch + pitch / 2)} ${mid}v${f1(-q / 100 * half || -1)}`, stroke: on ? hot(toneOf(q)) : hue(toneOf(q)), "stroke-width": f1(Math.max(1.5, pitch * 0.55)), "stroke-opacity": f1(on ? 1 : 0.35 + 0.6 * k), fill: "none" }, svg); });
    });
  }

  function create(o) {
    let box = null, at = null, sheet = null, back = null, turn = 0;

    function fill(host, r, m, state) {
      const own = r.fam, rows = NAMES.map(([k, name, signed]) => ({ k: name, v: own ? num(own[k]) : null, signed, text: own && num(own[k]) !== null ? (signed ? F.signed(own[k]) : String(own[k])) : DASH }));
      const facts = h("div", { class: "bd-pk-f" }), pairs = [
        ["Last session", r.prev === null ? "not scored" : F.signed(Math.round(r.prev)), r.prev],
        r.run ? ["On this side", times(r.run, "session"), null] : null,
        m && m.lo !== null && m.hi !== null ? ["Implied, " + m.span + " days", F.px(m.lo, 2) + " to " + F.px(m.hi, 2), null] : null,
        r.report || r.ahead !== null ? ["Reports", [r.report ? F.day(r.report) : null, r.ahead === null ? null : r.ahead ? "in " + times(r.ahead, "session") : "today"].filter(Boolean).join(", "), null] : null,
        r.agree === null ? null : ["Agreement", String(Math.round(r.agree)), null],
      ].filter(Boolean);
      facts.replaceChildren(...pairs.map(([k, v, tone]) => h("span", null, h("i", null, k), h("b", { "data-tone": tone === null || toneOf(tone) === "flat" ? null : toneOf(tone) }, v))));
      const head = h("header", { class: "bd-pk-h" }, UI.asset ? UI.asset.mark(r.t, { size: 26 }) : null, h("h3", null, r.t), h("span", { class: "bd-pk-n" }, o.firm(r.t)), h("b", { class: "bd-pk-s", "data-tone": toneOf(r.s) }, r.s === null ? "not scored" : F.signed(Math.round(r.s))));
      const said = state === "failed" ? "The card could not be read." : m && m.say ? m.say : state === "wait" ? "" : "No card is built for this name tonight; the score history stands in.";
      const go = h("a", { class: "lx-btn", "data-kind": "main", href: o.href(r.t) }, "Open " + r.t);
      const plot = h("div", { class: "lx-plot bd-pk-c", "data-state": state === "wait" ? "wait" : null }), fam = h("div", { class: "bd-pk-d" }, h("span", { class: "bd-pk-k" }, "What pulls the score"), own ? L.fam(rows, "What pulls the score") : h("p", { class: "bd-pk-0" }, "No breakdown is stored for this name."), h("span", { class: "bd-pk-k is-next" }, "42 sessions"), h("div", { class: "lx-plot bd-pk-m" }));
      host.replaceChildren(h("div", { class: "bd-pk-l" }, head, h("p", { class: "bd-pk-t" }, said), facts, go), plot, fam);
      if (m && m.closes.length > 20) chart(plot, m, r); else if (state !== "wait") scores(plot, r);
      scores(fam.querySelector(".bd-pk-m"), r);
      if (!r.hist.some((v) => num(v) !== null)) fam.querySelector(".bd-pk-m").previousSibling.remove();
    }

    function place(anchor, dock) {
      box.style.height = dock ? dock.height + "px" : "";
      if (dock) { box.style.top = dock.top + "px"; return; }
      const root = o.root, foot = anchor.nextElementSibling ? null : root.querySelector(".bd-ax"), row = anchor.offsetTop + anchor.offsetParent.offsetTop * (anchor.offsetParent === root ? 0 : 1), tall = box.offsetHeight, top = row + anchor.offsetHeight + (foot ? foot.offsetHeight : 0), view = root.scrollTop + root.clientHeight;
      box.style.top = top + "px";
      if (top + tall > view) root.scrollTop = Math.min(row - 24, top + tall - root.clientHeight + 8);
    }

    function show(r, anchor, from, dock) {
      const mine = ++turn;
      at = r.t;
      if (from) back = from;
      const phone = o.phone();
      if (phone) {
        if (!sheet) sheet = L.sheet({ id: "bdPeek", title: "", onClose: () => { at = null; o.closed(); } });
        sheet.title.textContent = r.t + " " + o.firm(r.t);
        sheet.meta.textContent = r.chg === null ? "" : F.px(r.px, 2) + "  " + F.pct(r.chg, 2, true);
        sheet.body.classList.add("bd-pk", "is-sheet");
        sheet.open(from || undefined);
        fill(sheet.body, r, null, "wait");
      } else {
        if (!box) { box = h("section", { class: "bd-pk", role: "region" }); box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(true); } }); }
        box.setAttribute("aria-label", r.t + ", preview");
        if (box.parentElement !== o.root) o.root.append(box);
        fill(box, r, null, "wait");
        place(anchor, dock);
      }
      card(r.t).then((c) => {
        if (mine !== turn || at !== r.t) return;
        fill(phone ? sheet.body : box, r, shape(c, r), c && c.status === "failed" ? "failed" : "done");
      });
    }

    function close(focus) {
      turn++;
      const was = at;
      at = null;
      if (sheet && sheet.el.open) { sheet.close(); return; }
      if (box) box.remove();
      if (was) { const row = [...o.root.querySelectorAll(".lx-tr .lx-go")].find((g) => g.parentElement.querySelector(".lx-tk") && g.parentElement.querySelector(".lx-tk").textContent === was); o.closed(); if (focus && row) row.focus({ preventScroll: true }); else if (focus && back && back.isConnected) back.focus({ preventScroll: true }); }
    }

    function inline(host, r) {
      host.classList.add("bd-pk", "is-sheet");
      fill(host, r, null, "wait");
      card(r.t).then((c) => { if (host.isConnected) fill(host, r, shape(c, r), c && c.status === "failed" ? "failed" : "done"); });
    }

    return Object.freeze({ open: show, close, inline, get at() { return at; } });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { boardPeek: Object.freeze({ create, shape }) }));
})();
