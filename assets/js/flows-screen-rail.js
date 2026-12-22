(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const GONE = 10, HEAD = 2, EDGE = 2.5, APART = 36, ROOMY = 180;
  const { clamp, f3 } = UI.lux;

  K.parts.rail = (ctx) => {
    const box = ctx.$("scMs"), index = ctx.$("scIdx"), rows = new Map(), near = new Set();
    let ink = null, live = -1, group = null;

    const inks = () => {
      const at = getComputedStyle(ctx.root), of = (name) => at.getPropertyValue(name).trim();
      return { all: of("--sc-all"), lit: of("--sc-lit"), out: of("--sc-out") };
    };

    for (const el of box.querySelectorAll(".sc-m")) {
      const q = (s) => el.querySelector(s), k = el.dataset.k;
      const r = { k, el, m: K.measureOf(k), col: null, name: q(".sc-mn"), unit: q(".sc-mu"), host: q(".sc-h"), canvas: q("canvas"), sel: q(".sc-sel"), ticks: q(".sc-x"), lo: q('[data-side="lo"]'), hi: q('[data-side="hi"]'), w: 0, h: 0, drawn: "", said: "" };
      r.sub = r.unit.textContent;
      rows.set(k, r);
      wire(r);
    }

    const watcher = new IntersectionObserver((list) => {
      for (const e of list) {
        const r = rows.get(e.target.dataset.k);
        if (e.isIntersecting) { near.add(r); r.drawn = ""; draw(r); } else near.delete(r);
      }
    }, { root: null, rootMargin: "120px 0px" });
    const sizes = new ResizeObserver((list) => {
      for (const e of list) {
        const r = rows.get(e.target.parentElement.dataset.k), w = Math.round(e.contentRect.width), hh = Math.round(e.contentRect.height);
        if (w === r.w && hh === r.h) continue;
        r.w = w;
        r.h = hh;
        r.drawn = "";
        if (r.col && w) { ticks(r); draw(r); }
      }
    });

    const bars = (g, r, w, tall, peak, part, tone) => {
      const bins = r.col.axis.count, gap = w >= ROOMY ? 1 : 0;
      g.fillStyle = tone;
      for (let b = 0; b < bins; b++) {
        const all = r.col.all[b], v = part ? part(b) : all;
        if (!v) continue;
        const x0 = Math.round((b * w) / bins), x1 = Math.round(((b + 1) * w) / bins), whole = Math.max(1.5, Math.sqrt(all / peak) * tall), hgt = part ? Math.max(1, (whole * v) / all) : whole;
        g.fillRect(x0, r1(tall - hgt) + HEAD, Math.max(1, x1 - x0 - gap), r1(hgt));
      }
    };
    const r1 = (v) => Math.round(v * 2) / 2;

    function draw(r) {
      if (!r.col || !r.w || !ctx.run || !near.has(r)) return;
      const { counts } = ctx.run, base = r.col.at * K.STRIDE, bins = r.col.axis.count, bound = ctx.boundOf(r.k);
      const mark = ctx.stamp + ":" + r.w;
      if (mark === r.drawn) return;
      r.drawn = mark;
      if (!ink) ink = inks();
      const dpr = Math.min(3, window.devicePixelRatio || 1), c = r.canvas, g = c.getContext("2d"), W = Math.round(r.w * dpr), H = Math.round(r.h * dpr);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, r.w, r.h);
      const w = r.w - GONE, tall = r.h - HEAD, gone = r.col.missing, peak = Math.max(r.col.peak, gone > r.col.peak ? 0 : gone);
      bars(g, r, w, tall, peak, null, ink.all);
      if (bound) {
        const a = K.placeOf(r.col.axis, bound.lo - 0.5) * bins, z = K.placeOf(r.col.axis, bound.hi + 0.5) * bins;
        const within = (b) => b + 0.5 > a && b + 0.5 < z;
        bars(g, r, w, tall, peak, (b) => (within(b) ? 0 : counts[base + b]), ink.out);
        bars(g, r, w, tall, peak, (b) => (within(b) ? counts[base + b] : 0), ink.lit);
      } else if (ctx.run.n < ctx.S.n) bars(g, r, w, tall, peak, (b) => counts[base + b], ink.lit);
      if (gone) {
        const full = r1(Math.max(2, Math.min(1, Math.sqrt(gone / peak)) * tall)), part = counts[base + K.ABSENT], lit = r1(Math.max(1, (full * part) / gone));
        g.strokeStyle = ink.out;
        g.lineWidth = 1;
        g.strokeRect(r.w - 5.5, HEAD + tall - full + 0.5, 5, full - 0.5);
        if (part) { g.fillStyle = ink.out; g.fillRect(r.w - 6, HEAD + tall - lit, 6, lit); }
      }
    }

    function ticks(r) {
      const list = K.ticksOf(r.col.axis, r.m, APART / Math.max(APART, r.w - GONE));
      r.ticks.replaceChildren(...list.map((t) => {
        const s = h("span", { "data-end": t.p < 0.06 ? "l" : t.p > 0.94 ? "r" : null }, ctx.tick(r.k, t.c));
        s.style.setProperty("--p", f3(t.p));
        return s;
      }));
    }

    function limits(r) {
      const bound = ctx.boundOf(r.k), on = Boolean(bound), a = on ? K.placeOf(r.col.axis, bound.lo - 0.5) : 0, z = on ? K.placeOf(r.col.axis, bound.hi + 0.5) : 1;
      const lost = on ? ctx.lostOn(r.k) : 0, said = on ? ctx.rangeText(r.k) : r.sub, key = said + "|" + a + "|" + z + "|" + on;
      if (key === r.said) return;
      r.said = key;
      r.el.removeAttribute("data-read");
      r.el.toggleAttribute("data-on", on);
      r.el.toggleAttribute("data-long", on && said.length > (ctx.phone() ? 18 : 24));
      r.unit.textContent = said;
      r.unit.title = lost ? `${UI.F.int(lost)} ${lost === 1 ? "name has" : "names have"} no value, so ${lost === 1 ? "it" : "they"} cannot pass.` : "";
      r.host.style.setProperty("--a", f3(a));
      r.host.style.setProperty("--z", f3(z));
      r.sel.hidden = !on;
      const { m, col } = r, least = col.sorted[0] / m.per, most = col.sorted[col.n - 1] / m.per;
      for (const [node, v, end, none] of [[r.lo, on && bound.lo > -Infinity ? bound.lo / m.per : null, least, "no lower limit"], [r.hi, on && bound.hi < Infinity ? bound.hi / m.per : null, most, "no upper limit"]]) {
        node.setAttribute("aria-valuenow", String(v === null ? end : clamp(v, least, most)));
        node.setAttribute("aria-valuetext", (v === null ? none : ctx.said(r.k, v)) + (lost ? `, ${UI.F.int(lost)} ${lost === 1 ? "name has" : "names have"} no value` : ""));
      }
    }

    function paint() {
      for (const r of rows.values()) {
        if (!r.col) continue;
        limits(r);
        r.el.toggleAttribute("data-sort", ctx.state.sort[0] && ctx.state.sort[0].k === r.k);
      }
      for (const r of near) draw(r);
      const set = new Set(ctx.filters().map((f) => (f.kind === "sector" ? "sector" : f.k ? K.measureOf(f.k).g : null)));
      for (const b of index.children) b.toggleAttribute("data-on", set.has(b.dataset.g));
      sectors();
    }

    const secs = [...box.querySelectorAll(".sc-sec")];
    function sectors() {
      const { S, run } = ctx, f = ctx.filters().find((x) => x.kind === "sector"), top = Math.max(1, ...S.sectorAll);
      for (const b of secs) {
        const at = S.sectors.indexOf(b.dataset.s), n = at < 0 ? 0 : run.sectors[at], on = Boolean(f) && (f.in ? f.in.includes(b.dataset.s) : !f.out.includes(b.dataset.s));
        if (b.hidden !== at < 0) b.hidden = at < 0;
        if (b.getAttribute("aria-pressed") !== String(on)) b.setAttribute("aria-pressed", String(on));
        b.toggleAttribute("data-off", Boolean(f) && !on);
        const c = b.lastElementChild, text = UI.F.int(n), p = f3(n / top), q = f3(at < 0 ? 0 : S.sectorAll[at] / top);
        if (!c.firstChild) c.append(text); else if (c.firstChild.data !== text) c.firstChild.data = text;
        if (b._p !== p) { b._p = p; b.style.setProperty("--p", p); }
        if (b._q !== q) { b._q = q; b.style.setProperty("--q", q); }
      }
    }
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".sc-sec");
      if (b && ctx.S) ctx.toggleSector(b.dataset.s, e.altKey);
    });

    function wire(r) {
      let drag = null;
      const place = (e) => { const at = r.host.getBoundingClientRect(); return clamp((e.clientX - at.left) / Math.max(1, at.width - GONE), 0, 1); };
      const past = (e) => { const at = r.host.getBoundingClientRect(); return e.clientX > at.right - GONE + 2; };
      const value = (p, side) => { const edge = EDGE / (r.w - GONE); return (p <= edge && side === "lo") || (p >= 1 - edge && side === "hi") ? null : K.inside(r.col, K.snapAt(r.col.axis, p, r.w - GONE, side), side); };
      const apply = (a, z) => {
        let lo = value(Math.min(a, z), "lo"), hi = value(Math.max(a, z), "hi");
        if (lo !== null && hi !== null && lo > hi) hi = lo;
        ctx.brush(r.k, lo === null ? null : lo / r.m.per, hi === null ? null : hi / r.m.per);
      };
      r.host.addEventListener("pointerdown", (e) => {
        if (!r.col || e.button > 0 || drag) return;
        const p = place(e), bound = ctx.boundOf(r.k), wide = r.w - GONE, reach = (e.pointerType === "touch" ? 24 : 7) / wide;
        const a = bound ? K.placeOf(r.col.axis, bound.lo - 0.5) : null, z = bound ? K.placeOf(r.col.axis, bound.hi + 0.5) : null;
        let way = "new";
        if (bound || e.pointerType === "touch") {
          const la = bound ? a : 0, lz = bound ? z : 1, da = Math.abs(p - la), dz = Math.abs(p - lz);
          if (Math.min(da, dz) <= reach) way = da < dz || (da === dz && p < la) ? "lo" : "hi";
          else if (bound && p > la && p < lz && !(a === 0 && z === 1)) way = "move";
        }
        drag = { id: e.pointerId, way, from: p, a: bound ? a : 0, z: bound ? z : 1, x: e.clientX, y: e.clientY, begun: false };
        r.host.setPointerCapture(e.pointerId);
        if (e.pointerType !== "touch") e.preventDefault();
      });
      const step = (e) => {
        const p = place(e), { way, from, a, z } = drag;
        if (way === "new") apply(from, p);
        else if (way === "lo") apply(p, z);
        else if (way === "hi") apply(a, p);
        else { const d = clamp(p - from, a === 0 ? 0 : -a, z === 1 ? 0 : 1 - z); apply(a === 0 ? 0 : a + d, z === 1 ? 1 : z + d); }
      };
      r.host.addEventListener("pointermove", (e) => {
        if (!drag || e.pointerId !== drag.id) { if (r.col && e.pointerType === "mouse") { if (past(e) && r.col.missing) none(r); else read(r, place(e)); } return; }
        if (!drag.begun) {
          if (Math.abs(e.clientX - drag.x) < Math.max(3, e.pointerType === "touch" ? Math.abs(e.clientY - drag.y) : 0)) return;
          drag.begun = true;
          r.el.setAttribute("data-drag", "");
          ctx.glow(null);
          ctx.begin();
        }
        step(e);
      });
      const end = (e, keep) => {
        if (!drag || e.pointerId !== drag.id) return;
        const begun = drag.begun;
        drag = null;
        r.el.removeAttribute("data-drag");
        if (begun) { if (keep) ctx.commit(); else ctx.revert(); }
      };
      r.host.addEventListener("pointerup", (e) => end(e, true));
      r.host.addEventListener("pointercancel", (e) => end(e, false));
      r.host.addEventListener("lostpointercapture", (e) => end(e, true));
      r.host.addEventListener("dblclick", () => { if (r.col) ctx.drop(r.k); });
      r.host.addEventListener("pointerleave", () => { ctx.glow(null); r.said = ""; if (r.col) limits(r); });
      r.name.addEventListener("click", (e) => { if (r.col) ctx.sortBy(r.k, e.shiftKey); });
      for (const node of [r.lo, r.hi]) {
        node.addEventListener("keydown", (e) => {
          if (!r.col) return;
          const side = node.dataset.side, bound = ctx.boundOf(r.k), { axis } = r.col, sign = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
          const lo = bound && bound.lo > -Infinity ? bound.lo : null, hi = bound && bound.hi < Infinity ? bound.hi : null;
          const put = (a, z) => { ctx.brush(r.k, a === null ? null : a / r.m.per, z === null ? null : z / r.m.per); ctx.commit(true); };
          if (e.key === "Escape" || e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); if (side === "lo") put(null, hi); else put(lo, null); return; }
          if (e.key === "Home" || e.key === "End") { e.preventDefault(); if (side === "lo") put(e.key === "Home" ? null : hi, hi); else put(lo, e.key === "End" ? null : lo); return; }
          if (!sign) return;
          e.preventDefault();
          const first = r.col.sorted[0], last = r.col.sorted[r.col.n - 1], now = side === "lo" ? (lo === null ? first : lo) : hi === null ? last : hi;
          const step = K.stepAt(axis, K.placeOf(axis, now), r.w - GONE) * (e.shiftKey ? 5 : 1), next = K.inside(r.col, Math.round((now + sign * step) / step) * step, side);
          if (side === "lo") put(next <= first ? null : hi === null ? next : Math.min(next, hi), hi);
          else put(lo, next >= last ? null : lo === null ? next : Math.max(next, lo));
        });
        node.addEventListener("focus", () => rove(r));
      }
      r.name.addEventListener("focus", () => rove(r));
    }

    function tell(r, text) {
      if (r.unit.textContent === text) return;
      r.unit.textContent = text;
      r.el.setAttribute("data-read", "");
      r.said = "";
    }
    function read(r, p) {
      const { axis } = r.col, b = clamp(Math.floor(p * axis.count), 0, axis.count - 1), base = r.col.at * K.STRIDE;
      const lo = b === 0 ? r.col.sorted[0] : axis.starts[b], hi = b === axis.count - 1 ? r.col.sorted[r.col.n - 1] : axis.starts[b + 1] - 1;
      const text = `${UI.F.int(ctx.run.counts[base + b])} of ${UI.F.int(r.col.all[b])} at ${ctx.pair(r.k, lo, Math.max(lo, hi))}`;
      tell(r, text);
      ctx.glow(r.k, b);
    }
    function none(r) {
      const n = r.col.missing, at = ctx.filters().findIndex((f) => f.k === r.k), pass = at >= 0 && ctx.boundOf(r.k) ? K.valueless(ctx.S, ctx.run, at, r.k) : ctx.run.counts[r.col.at * K.STRIDE + K.ABSENT];
      const text = `${UI.F.int(n)} ${n === 1 ? "name has" : "names have"} no value` + (ctx.run.n < ctx.S.n ? `, ${UI.F.int(pass)} of them ${at >= 0 ? "pass the rest" : "pass"}` : "");
      tell(r, text);
      ctx.glow(null);
    }

    const open = () => [...rows.values()].filter((r) => r.col);
    function rove(r) {
      const list = open(), at = list.indexOf(r);
      if (at < 0 || at === live) return;
      live = at;
      for (const x of list) for (const node of [x.name, x.lo, x.hi]) node.tabIndex = x === r ? 0 : -1;
    }
    box.addEventListener("keydown", (e) => {
      const name = e.target.closest(".sc-mn, .sc-sec");
      if (!name || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
      const stops = [...secs.filter((b) => !b.hidden), ...open().map((r) => r.name)], at = stops.indexOf(name) + (e.key === "ArrowDown" ? 1 : -1);
      if (!stops[at]) return;
      e.preventDefault();
      stops[at].focus();
      stops[at].scrollIntoView({ block: "nearest" });
    });

    index.addEventListener("click", (e) => {
      const b = e.target.closest(".sc-gi");
      if (!b) return;
      const g = ctx.$("scG-" + b.dataset.g);
      box.scrollTo({ top: g.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop, behavior: UI.reduced() ? "auto" : "smooth" });
    });
    const groups = [...box.querySelectorAll(".sc-g")];
    function bare() {
      for (const g of groups) {
        const rows2 = [...g.querySelectorAll(".sc-m")], none2 = rows2.length > 0 && rows2.every((el) => el.hidden), tab = index.querySelector(`[data-g="${g.dataset.g}"]`);
        g.hidden = none2;
        if (tab) tab.hidden = none2;
      }
    }
    const spy = () => {
      const top = box.scrollTop + 8, end = box.scrollTop + box.clientHeight >= box.scrollHeight - 2;
      let now = null;
      const base = box.getBoundingClientRect().top - box.scrollTop, all = groups.filter((g) => !g.hidden);
      for (const g of all) if (g.getBoundingClientRect().top - base <= top) now = g.dataset.g;
      if (end && box.scrollHeight > box.clientHeight + 2) now = all[all.length - 1].dataset.g;
      if (now === group) return;
      group = now;
      for (const b of index.children) { if (b.dataset.g === now) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); }
    };
    box.addEventListener("scroll", spy, { passive: true });

    return {
      paint,
      open() {
        for (const r of rows.values()) {
          const col = K.columnOf(ctx.S, r.k), wait = !col.open && ctx.waitingFor(r.k);
          r.el.hidden = !col.open && !wait;
          if (r.m.late) r.el.dataset.late = wait ? "wait" : "";
          r.col = col.open ? col : null;
          r.said = r.drawn = "";
          if (!r.col) continue;
          for (const node of [r.lo, r.hi]) {
            node.removeAttribute("aria-disabled");
            node.setAttribute("aria-valuemin", String(col.sorted[0] / r.m.per));
            node.setAttribute("aria-valuemax", String(col.sorted[col.n - 1] / r.m.per));
          }
          if (r.w) ticks(r);
          watcher.observe(r.el);
          sizes.observe(r.host);
        }
        bare();
        for (const b of secs) b.tabIndex = 0;
        const list = open();
        live = -1;
        if (list.length) rove(list[0]);
      },
      late() {
        for (const r of rows.values()) if (r.m.late && !r.col) { const wait = ctx.waitingFor(r.k); r.el.dataset.late = wait ? "wait" : ""; r.el.hidden = !wait; }
        bare();
      },
      recolor() { ink = null; for (const r of rows.values()) r.drawn = ""; for (const r of near) draw(r); },
      reveal(k) {
        const r = rows.get(k);
        if (!r || !r.col) return;
        r.el.scrollIntoView({ block: "nearest", behavior: UI.reduced() ? "auto" : "smooth" });
      },
    };
  };
})();
