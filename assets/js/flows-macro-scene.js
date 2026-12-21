(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || !UI.lux || UI.macroScene) return;
  const { h, F, clamp } = UI, LUX = UI.lux, { css, text, font, path, fin } = LUX;

  function columns(host, first) {
    let o = first, cur = -1, geo = null;
    const lying = (g, W, H, all, px) => {
      const gap = 7, foot = H - 16, row = (foot - gap * (o.groups.length - 1)) / all.length, left = 58, right = W - 54, hi = Math.max(1.1, ...all.map((i) => i.z)), lo = Math.min(-1.1, ...all.map((i) => i.z)), x = (z) => left + (z - lo) / (hi - lo) * (right - left), zero = x(0), bar = clamp(row * 0.5, 6, 16), spots = [];
      g.fillStyle = css("--lx-land-2", 0.022); g.fillRect(x(-1), 0, x(1) - x(-1), foot);
      for (const k of [-1, 0, 1]) { const X = Math.round(x(k)) + 0.5; g.strokeStyle = css(k ? "--sep" : "--sep-strong"); g.setLineDash(k ? [2, 5] : []); g.beginPath(); g.moveTo(X, 0); g.lineTo(X, foot); g.stroke(); g.setLineDash([]); text(g, k ? F.signed(k, 0) : "0", X, H - 2, { px, a: "center", halo: false }); }
      let y = 0, was = 0;
      all.forEach((it, i) => {
        if (it.gi !== was) { y += gap; was = it.gi; }
        const cy = y + row / 2, X = x(it.z), down = it.z < 0, hue = down ? "--lx-ember" : "--lx-jade", body = g.createLinearGradient(X, 0, zero, 0);
        body.addColorStop(0, css(hue, 0.9)); body.addColorStop(0.16, css(hue, 0.52)); body.addColorStop(1, css(down ? "--lx-ember-high" : "--lx-jade-high", 0.1));
        g.save(); g.globalCompositeOperation = "screen"; g.fillStyle = body; g.fillRect(Math.min(X, zero), cy - bar / 2, Math.max(1, Math.abs(zero - X)), bar);
        const glow = g.createRadialGradient(X, cy, 0, X, cy, bar * 1.3); glow.addColorStop(0, css(hue, 0.5)); glow.addColorStop(1, css(hue, 0)); g.fillStyle = glow; g.fillRect(X - bar * 1.3, cy - bar * 1.3, bar * 2.6, bar * 2.6); g.restore();
        g.fillStyle = css("--lx-ink", 0.96); g.fillRect(X - 0.8, cy - bar / 2, 1.6, bar);
        text(g, it.k, 0, cy + px * 0.36, { px, c: i === cur ? "--label-1" : "--label-2", halo: false });
        text(g, it.said, W, cy + px * 0.36, { px, w: 500, a: "right", c: down ? "--down" : "--up", halo: false });
        spots.push({ ...it, cx: X, Y: cy, y0: y, y1: y + row });
        y += row;
      });
      return { spots, W, H, lying: true };
    };
    const box = h("div", { class: "ms-box", role: "img", tabindex: "0" }), tip = h("div", { class: "lx-read", hidden: true }), live = h("p", { class: "visually-hidden", "aria-live": "polite" });
    host.replaceChildren(box, live);
    const cv = LUX.surface(box, "", (g, W, H) => {
      const px = LUX.size("--lx-1", 11), all = o.groups.flatMap((q, gi) => q.items.map((it) => ({ ...it, gi }))), n = all.length;
      if (!n) return;
      if (W < 470) { geo = lying(g, W, H, all, px); return; }
      const left = 26, right = W - 2, part = clamp(W * 0.018, 10, 26), slot = (right - left - part * (o.groups.length - 1)) / n, top = 24, foot = H - 40;
      const hi = Math.max(1.1, ...all.map((i) => i.z)), lo = Math.min(-1.1, ...all.map((i) => i.z)), y = (z) => top + (hi - z) / (hi - lo) * (foot - 20 - top), zero = y(0);
      g.fillStyle = css("--lx-land-2", 0.022); g.fillRect(left, y(1), right - left, y(-1) - y(1));
      for (let k = Math.ceil(lo); k <= Math.floor(hi); k++) {
        const Y = Math.round(y(k)) + 0.5;
        g.strokeStyle = css(k ? "--sep" : "--sep-strong"); g.lineWidth = 1; g.setLineDash(k ? [2, 5] : []); g.beginPath(); g.moveTo(left, Y); g.lineTo(right, Y); g.stroke(); g.setLineDash([]);
        text(g, k ? F.signed(k, 0) : "0", left - 7, Y + px * 0.34, { px, a: "right", halo: false });
      }
      const w = clamp(slot * 0.56, 8, 44), spots = [], tight = slot < 42;
      let x = left, was = 0, turn = 0;
      all.forEach((it, i) => {
        if (it.gi !== was) { x += part; was = it.gi; turn = 0; }
        const cx = x + slot / 2, Y = y(it.z), hue = it.z < 0 ? "--lx-ember" : "--lx-jade", high = it.z < 0 ? "--lx-ember-high" : "--lx-jade-high", dir = it.z < 0 ? 1 : -1;
        spots.push({ ...it, cx, Y, x0: x, x1: x + slot });
        const body = g.createLinearGradient(0, Y, 0, zero);
        body.addColorStop(0, css(hue, 0.9)); body.addColorStop(0.16, css(hue, 0.52)); body.addColorStop(1, css(high, 0.1));
        g.save();
        g.globalCompositeOperation = "screen";
        const halo = g.createLinearGradient(cx - w * 1.5, 0, cx + w * 1.5, 0);
        halo.addColorStop(0, css(hue, 0)); halo.addColorStop(0.5, css(hue, 0.13)); halo.addColorStop(1, css(hue, 0));
        g.fillStyle = halo; g.fillRect(cx - w * 1.5, Math.min(Y, zero), w * 3, Math.abs(zero - Y));
        g.fillStyle = body; g.fillRect(cx - w / 2, Math.min(Y, zero), w, Math.max(1, Math.abs(zero - Y)));
        const spark = g.createRadialGradient(cx, Y, 0, cx, Y, w * 0.9);
        spark.addColorStop(0, css(hue, 0.55)); spark.addColorStop(1, css(hue, 0));
        g.fillStyle = spark; g.fillRect(cx - w, Y - w, w * 2, w * 2);
        g.restore();
        g.fillStyle = css("--lx-ink", 0.96); g.fillRect(cx - w / 2, Y - 0.8, w, 1.6);
        text(g, it.said, cx, Y + (dir < 0 ? -7 : 15), { px: i === cur ? px + 1 : px, w: 500, a: "center", c: "--label-1" });
        text(g, it.k, cx, foot + 16 + (tight && turn++ % 2 ? 15 : 0), { px, a: "center", c: i === cur ? "--label-1" : "--label-2", halo: false });
        x += slot;
      });
      if (!tight) o.groups.forEach((q, gi) => {
        const own = spots.filter((s) => s.gi === gi), a = own[0].x0, b = own[own.length - 1].x1;
        text(g, q.k, (a + b) / 2, foot + 33, { px, a: "center", halo: false });
      });
      geo = { spots, W, H };
    });
    box.append(tip);
    const at = (i) => {
      cur = geo && geo.spots[i] ? i : -1;
      const s = cur < 0 ? null : geo.spots[cur];
      tip.hidden = !s;
      if (s) {
        tip.replaceChildren(h("span", null, s.name), h("b", null, s.said), h("span", null, "Typical days"), h("b", null, F.signed(s.z, 1)), h("span", null, "A typical day"), h("b", null, "\u00b1" + F.pct(s.day, 2)));
        const w = tip.offsetWidth || 140;
        tip.style.left = clamp(s.cx + 18 + w > geo.W ? s.cx - w - 18 : s.cx + 18, 0, geo.W - w) + "px";
        tip.style.top = geo.lying ? clamp(s.Y + 14, 0, geo.H - tip.offsetHeight) + "px" : "2px";
      }
      cv.ask();
    };
    box.addEventListener("pointermove", (e) => { if (!geo) return; const b = box.getBoundingClientRect(), X = e.clientX - b.left, Y = e.clientY - b.top, i = geo.spots.findIndex((s) => (geo.lying ? Y >= s.y0 && Y < s.y1 : X >= s.x0 && X < s.x1)); if (i !== cur) at(i); });
    box.addEventListener("pointerleave", () => at(-1));
    box.addEventListener("blur", () => at(-1));
    box.addEventListener("keydown", (e) => {
      const n = geo ? geo.spots.length : 0, to = { ArrowRight: Math.min(n - 1, cur + 1), ArrowLeft: Math.max(0, cur - 1), Home: 0, End: n - 1, Escape: -1 }[e.key];
      if (to === undefined || !n) return;
      e.preventDefault(); at(to);
      live.textContent = cur < 0 ? "" : tip.innerText.replace(/\s+/g, " ");
    });
    const said = () => box.setAttribute("aria-label", "Each market's change in its own typical days: " + o.groups.flatMap((q) => q.items).map((i) => i.name + " " + F.signed(i.z, 1)).join(", ") + ". Arrow keys read one.");
    said();
    return { set: (next) => { o = next; said(); cv.ask(); }, destroy: () => { cv.destroy(); host.replaceChildren(); } };
  }

  function curve(host, first) {
    let o = first;
    const box = h("div", { class: "ms-box", role: "img" });
    host.replaceChildren(box);
    const cv = LUX.surface(box, "", (g, W, H) => {
      const px = LUX.size("--lx-1", 11), left = 6, right = W - 62, top = 22, foot = H - 22, xs = o.pts.map((p) => Math.sqrt(p.y)), x0 = xs[0], x1 = xs[xs.length - 1], x = (i) => left + 14 + (xs[i] - x0) / (x1 - x0) * (right - left - 28);
      const vals = o.lines.flatMap((l) => l.v).filter(fin), lo = Math.min(...vals), hi = Math.max(...vals), y = (v) => foot - 8 - (v - lo) / (hi - lo || 1) * (foot - top - 20), line = (v) => v.map((q, i) => (fin(q) ? [x(i), y(q)] : null)).filter(Boolean);
      o.pts.forEach((p, i) => { g.fillStyle = css("--sep"); g.fillRect(Math.round(x(i)), top, 1, foot - top); text(g, p.k, x(i), H - 6, { px, a: "center", halo: false }); });
      const now = line(o.lines[0].v), old = line(o.lines[o.lines.length - 1].v);
      if (now.length > 1 && old.length > 1) {
        const area = path(now); area.lineTo(old[old.length - 1][0], old[old.length - 1][1]); for (const p of old.slice().reverse()) area.lineTo(p[0], p[1]); area.closePath();
        const q = g.createLinearGradient(0, top, 0, foot); q.addColorStop(0, css("--lx-ice", 0.24)); q.addColorStop(1, css("--lx-ice-high", 0.05)); g.fillStyle = q; g.fill(area);
      }
      const ends = [];
      o.lines.forEach((l, k) => {
        const pts = line(l.v);
        if (pts.length < 2) return;
        const p = path(pts);
        g.lineJoin = g.lineCap = "round";
        if (!k) { g.save(); g.filter = "blur(5px)"; g.strokeStyle = css("--lx-ice", 0.7); g.lineWidth = 5; g.stroke(p); g.restore(); }
        g.strokeStyle = css(k ? "--label-2" : "--lx-ink", k ? (k === 1 ? 0.75 : 0.5) : 1); g.lineWidth = k ? 1 : 1.8; g.setLineDash(k === 2 ? [3, 4] : []); g.stroke(p); g.setLineDash([]);
        ends.push({ k: l.k, y: pts[pts.length - 1][1], x: pts[pts.length - 1][0], main: !k });
      });
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
      for (const e of ends) text(g, e.k, e.x + 8, e.y + px * 0.35, { px, c: e.main ? "--label-1" : "--label-3", w: e.main ? 500 : 400, halo: false });
      now.forEach(([X, Y], i) => {
        g.fillStyle = css("--lx-white"); g.beginPath(); g.arc(X, Y, 2.6, 0, 7); g.fill();
        g.font = font(px, 500);
        const v = o.fmt(o.lines[0].v[i]), clash = i && X - now[i - 1][0] < g.measureText(v).width + 4 && i % 2, end = i === now.length - 1;
        if (!clash) text(g, v, X - (end ? 8 : 0), Y - (end ? 7 : 9), { px, w: 500, a: end ? "right" : i ? "center" : "left", c: "--label-1" });
      });
    });
    const said = () => box.setAttribute("aria-label", "The yield curve: " + o.pts.map((p, i) => p.k + " " + o.fmt(o.lines[0].v[i])).join(", ") + ", with " + o.lines.slice(1).map((l) => l.k).join(" and ") + " behind it.");
    said();
    return { set: (next) => { o = next; said(); cv.ask(); }, destroy: cv.destroy };
  }

  const strip = (host, v) => LUX.area(host, { v, top: 8, foot: 6, right: 6, hue: "--lx-ice", k: 0.26, stroke: 1.3 });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { macroScene: Object.freeze({ columns, curve, strip }) }));
})();
