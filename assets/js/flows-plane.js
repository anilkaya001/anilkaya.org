(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || !UI.lux || UI.plane) return;
  const { h, F, clamp } = UI, LUX = UI.lux, { css, text, font, fin } = LUX;
  const TAU = Math.PI * 2, LABELS = 44;

  function mount(host, o) {
    const down = o.side === "short", hue = down ? "--lx-ember" : "--lx-jade", off = down ? "--lx-jade" : "--lx-ember";
    const box = h("div", { class: "pn-box", role: "img" }), tip = h("div", { class: "lx-read", hidden: true });
    host.append(box);
    let rows = [], geo = null, on = null;
    const cv = LUX.surface(box, "", paint);
    box.append(tip);

    function layout(W, H) {
      const px = LUX.size("--lx-1", 11), left = 42, right = W - 14, top = Math.min(26, H * 0.09), bottom = H - 26, vals = rows.map((r) => Math.abs(r.net)), lo = Math.log10(Math.max(1e3, Math.min(...vals) * 0.8)), hi = Math.log10(Math.max(...vals) * 1.25);
      const x = (s) => left + Math.abs(s) / 100 * (right - left), y = (v) => bottom - (clamp(Math.log10(Math.max(1, Math.abs(v))), lo, hi) - lo) / (hi - lo || 1) * (bottom - top);
      return { W, H, px, left, right, top, bottom, lo, hi, x, y, pts: rows.map((r) => ({ ...r, X: x(r.s), Y: y(r.net) })) };
    }
    function paint(g, W, H) {
      if (rows.length < 2) return;
      geo = layout(W, H);
      const { px, left, right, top, bottom, lo, hi, x, y, pts } = geo;
      g.lineWidth = 1;
      for (let e = Math.ceil(lo); e <= Math.floor(hi); e++) {
        const Y = Math.round(y(10 ** e)) + 0.5;
        g.strokeStyle = css("--sep"); g.beginPath(); g.moveTo(left, Y); g.lineTo(right, Y); g.stroke();
        text(g, F.money(10 ** e).replace(/\.0+(?=[KMB])/, ""), left - 8, Y + px * 0.34, { px, a: "right", halo: false });
      }
      for (const s of [25, 50, 75, 100]) {
        const X = Math.round(x(s)) + 0.5;
        g.strokeStyle = css("--sep"); g.beginPath(); g.moveTo(X, top); g.lineTo(X, bottom); g.stroke();
        text(g, F.signed(down ? -s : s, 0), X, bottom + 16, { px, a: "center", halo: false });
      }
      text(g, "Score", left, bottom + 16, { px, halo: false });
      const dense = Math.min(1, Math.sqrt((right - left) * (bottom - top) / 14e4));
      g.save();
      g.globalCompositeOperation = "screen";
      for (const p of pts) {
        const k = (0.25 + 0.75 * p.conv) * dense, R = (20 + 34 * k) * dense, q = g.createRadialGradient(p.X, p.Y, 0, p.X, p.Y, R), c = p.with ? hue : off;
        q.addColorStop(0, css(c, 0.34 * k)); q.addColorStop(0.3, css(c, 0.10 * k)); q.addColorStop(1, css(c, 0));
        g.fillStyle = q; g.fillRect(p.X - R, p.Y - R, 2 * R, 2 * R);
      }
      g.restore();
      for (const p of pts) {
        const r = 1.6 + 1.8 * p.conv;
        if (p.with) { g.fillStyle = css(hue, 0.95); g.beginPath(); g.arc(p.X, p.Y, r + 0.9, 0, TAU); g.fill(); g.fillStyle = css("--lx-white", 0.35 + 0.65 * p.conv); g.beginPath(); g.arc(p.X, p.Y, r * 0.62, 0, TAU); g.fill(); }
        else { g.strokeStyle = css(off, 0.95); g.lineWidth = 1.4; g.beginPath(); g.arc(p.X, p.Y, r + 0.7, 0, TAU); g.stroke(); }
      }
      const used = pts.map((p) => [p.X - 4, p.Y - 4, p.X + 4, p.Y + 4]), free = (b) => b[0] >= left && b[2] <= W - 2 && b[1] >= 0 && b[3] <= bottom + 2 && !used.some((u) => u[0] < b[2] && b[0] < u[2] && u[1] < b[3] && b[1] < u[3]);
      g.font = font(px, 500);
      let n = 0;
      for (const p of pts.slice().sort((a, b) => Math.abs(b.s) + Math.log10(Math.abs(b.net) + 1) * 14 - Math.abs(a.s) - Math.log10(Math.abs(a.net) + 1) * 14)) {
        if (n >= LABELS) break;
        const w = g.measureText(p.t).width, hh = px;
        for (const [dx, dy] of [[8, 0], [-8 - w, 0], [-w / 2, -11], [-w / 2, 12], [7, -8], [7, 8], [-7 - w, -8], [-7 - w, 8]]) {
          const b = [p.X + dx - 1, p.Y + dy - hh / 2, p.X + dx + w + 1, p.Y + dy + hh / 2];
          if (!free(b)) continue;
          used.push(b); n++;
          text(g, p.t, p.X + dx, p.Y + dy + px * 0.35, { px, w: 500, c: n <= 12 ? "--label-1" : "--label-2" });
          break;
        }
      }
      const hot = on && pts.find((p) => p.t === on);
      if (hot) {
        g.strokeStyle = css("--label-1", 0.5); g.lineWidth = 1; g.setLineDash([3, 4]);
        g.beginPath(); g.moveTo(left, hot.Y); g.lineTo(hot.X, hot.Y); g.lineTo(hot.X, bottom); g.stroke(); g.setLineDash([]);
        g.strokeStyle = css("--lx-white"); g.lineWidth = 1.5; g.beginPath(); g.arc(hot.X, hot.Y, 8, 0, TAU); g.stroke();
      }
    }
    const show = (t, quiet) => {
      const p = geo && t ? geo.pts.find((q) => q.t === t) : null;
      on = p ? p.t : null;
      tip.hidden = !p;
      if (p) {
        tip.replaceChildren(h("span", null, p.t), h("b", null, F.signed(p.s, 0)), h("span", null, "Net premium"), h("b", null, F.money(p.net, true)), h("span", null, "Conviction"), h("b", null, p.cnv === null ? UI.DASH : String(p.cnv)));
        const w = tip.offsetWidth || 130, hh = tip.offsetHeight || 60;
        tip.style.left = clamp(p.X + 14 + w > geo.W ? p.X - w - 14 : p.X + 14, 2, Math.max(2, geo.W - w - 2)) + "px";
        tip.style.top = clamp(p.Y - hh - 10 < 0 ? p.Y + 12 : p.Y - hh - 10, 0, Math.max(0, geo.H - hh)) + "px";
      }
      box.style.cursor = p ? "pointer" : "";
      cv.ask();
      if (!quiet && o.onHover) o.onHover(on);
    };
    const near = (ev) => {
      if (!geo) return null;
      const r = box.getBoundingClientRect(), X = ev.clientX - r.left, Y = ev.clientY - r.top;
      let best = null, d = 24;
      for (const p of geo.pts) { const q = Math.hypot(p.X - X, p.Y - Y); if (q < d) { d = q; best = p; } }
      return best;
    };
    box.addEventListener("pointermove", (ev) => { const p = near(ev); if ((p && p.t) !== on) show(p ? p.t : null); });
    box.addEventListener("pointerleave", () => { if (on) show(null); });
    box.addEventListener("click", (ev) => { const p = near(ev); if (p && o.onPick) o.onPick(p.t); });
    return {
      take(list) {
        rows = list.filter((r) => fin(r.s) && fin(r.netPrem) && r.netPrem).map((r) => ({ t: String(r.t), s: r.s, net: r.netPrem, cnv: fin(r.cnv) ? Math.round(r.cnv) : null, conv: fin(r.cnv) ? clamp(r.cnv / 100, 0, 1) : 0.3, with: down ? r.netPrem < 0 : r.netPrem > 0 }));
        const against = rows.filter((r) => !r.with).length;
        box.setAttribute("aria-label", rows.length + " names by score across and net premium up, on a log scale. " + against + " carry net premium against the board's side. The table lists every figure.");
        cv.ask();
        return { n: rows.length, against };
      },
      at: (t) => { if (t !== on) show(t, true); },
      destroy: cv.destroy,
    };
  }

  function sectors(host, list, down) {
    const by = new Map();
    for (const r of list) { const k = typeof r.sector === "string" && r.sector.trim() ? r.sector.trim() : "No sector"; const e = by.get(k) || { k, n: 0, net: 0, marks: [] }; e.n++; e.net += fin(r.netPrem) ? r.netPrem : 0; e.marks.push(fin(r.s) ? Math.abs(r.s) / 100 : 0); by.set(k, e); }
    const rows = [...by.values()].sort((a, b) => b.n - a.n || Math.abs(b.net) - Math.abs(a.net)), most = Math.max(...rows.map((r) => r.n), 1);
    host.replaceChildren(h("h3", { class: "pn-h" }, "By sector", h("span", null, "a bar for each name, taller is a stronger score")), h("div", { class: "pn-rows" }, rows.map((r) => h("div", { class: "pn-row" }, h("span", { class: "pn-k", title: r.k }, LUX.sector(r.k)),
      h("span", { class: "pn-m", "data-down": down ? "1" : null, style: { "--n": String(most) }, role: "img", "aria-label": r.n + (r.n === 1 ? " name" : " names") }, r.marks.sort((a, b) => b - a).map((m) => h("i", { style: { height: Math.max(14, m * 100).toFixed(0) + "%", opacity: (0.35 + 0.65 * m).toFixed(2) } }))),
      h("span", { class: "pn-n" }, String(r.n)), h("span", { class: "pn-v", "data-tone": r.net > 0 ? "up" : r.net < 0 ? "down" : "flat" }, F.money(r.net, true))))));
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { plane: Object.freeze({ mount, sectors }) }));
})();
