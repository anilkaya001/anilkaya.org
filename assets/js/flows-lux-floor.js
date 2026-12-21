(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxFloor) return;
  const { F, isNum, DASH } = UI;
  const { ink, rgba, clamp } = L;
  const DEG = Math.PI / 180, COLS = 12, GAP = 0.6, FLOOR = 0.07, FULL = 0.4, SIDE = 0.42;
  const ROWS = [["stocks"], ["index", "funds"], ["other", "rest"], ["etf"]];
  const FONT = "\"Google Sans\", system-ui, sans-serif";
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round);

  function strip(M, measure, W, H, kit) {
    const list = M.tiles.map((t) => ({ t, v: kit.valueOf(t, measure) })).filter((q) => isNum(q.v) !== null && q.v !== 0).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    if (!list.length) return null;
    const top = Math.log(Math.abs(list[0].v)), low = Math.log(Math.abs(list[list.length - 1].v)), sMax = Math.max(1e-9, ...M.tiles.map((t) => isNum(t.share) || 0)), base = H - 6, room = H - 26, step = (W - 24) / list.length;
    const tiles = list.map((q, i) => {
      const hgt = room * (FLOOR + (1 - FLOOR) * (top > low ? (Math.log(Math.abs(q.v)) - low) / (top - low) : 1)), x = 12 + step * (i + 0.5), y = base - hgt;
      return { id: q.t.id, group: q.t.group, row: 0, col: i, label: q.t.label, x, z: 0, v: q.v, h: hgt, share: q.t.share, k: (isNum(q.t.share) || 0) / sMax, px: x, py: y, bx: x, by: base, pz: i, pw: step * 0.62, unit: step, room: step, box: [x - step / 2, y - 4, x + step / 2, base] };
    });
    return { W, H, phone: true, flat: true, view: { yaw: 0, pitch: 0 }, hmax: room, vMax: Math.exp(top), vMin: Math.exp(low), scale: "log", tiles, order: tiles, heads: [], lines: 1, measure, big: 1 };
  }

  function layout(M, measure, W, H, o, kit) {
    if (W < 640) return strip(M, measure, W, H, kit);
    const { valueOf, camera, fitBox, fitCam } = kit, by = new Map(M.groups.map((g) => [g.id, g]));
    const rows = ROWS.map((ids) => ids.map((id) => by.get(id)).filter(Boolean)).filter((r) => r.length);
    if (!rows.length) return null;
    const vals = M.tiles.map((t) => valueOf(t, measure)).filter((v) => isNum(v) !== null).map(Math.abs), pos = vals.filter((v) => v > 0);
    const vMax = pos.length ? Math.max(...pos) : 0, vMin = pos.length ? Math.min(...pos) : 0, scale = o.scale === "linear" ? "linear" : "log";
    const part = (v) => {
      if (isNum(v) === null || !(vMax > 0) || v === 0) return 0;
      const a = Math.abs(v);
      return scale === "linear" ? a / vMax : vMax > vMin ? FLOOR + (1 - FLOOR) * (Math.log(a) - Math.log(vMin)) / (Math.log(vMax) - Math.log(vMin)) : 1;
    };
    const base = { yaw: 0, pitch: 30 * DEG, dist: 120 }, margin = { l: 14, r: 14, t: 16, b: 4 }, xr = COLS / 2;
    const big = W >= 1500 ? 1.25 : 1, S = (W - margin.l - margin.r) / (COLS + 0.5), LAB = 45 * big + SIDE * 0.25 * S, sin = Math.sin(base.pitch), cos = Math.cos(base.pitch);
    const geo = (pz) => {
      const hm = Math.max(24 / S, (pz * sin - (LAB + 24 * big) / S) / cos), z = rows.map((_, i) => pz * ((rows.length - 1) / 2 - i));
      const far = z[0] + pz * 0.3, near = z[z.length - 1] - LAB / S / sin;
      return { pz, hm, z, far, near, pts: [[-xr, 0, near], [xr, 0, near], [xr, 0, far], [-xr, 0, far], [-xr, hm, z[0]], [xr, hm, z[0]]] };
    };
    let lo = 1, hi = 12;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2, b = fitBox(base, W, H, geo(mid).pts, margin);
      if (b.sh >= b.sw) lo = mid; else hi = mid;
    }
    const G = geo(lo), view = { yaw: isNum(o.yaw) === null ? base.yaw : o.yaw, pitch: isNum(o.pitch) === null ? base.pitch : o.pitch, dist: base.dist };
    const cam = fitCam(view, W, H, G.pts, margin), sMax = Math.max(1e-9, ...M.tiles.map((t) => isNum(t.share) || 0)), tiles = [], heads = [];
    rows.forEach((segs, ri) => {
      const n = segs.reduce((a, g) => a + g.tiles.length, 0), step = COLS / (n + (segs.length - 1) * GAP);
      let at = -xr;
      segs.forEach((g, k) => {
        heads.push({ id: g.id, ri, x: at + (k ? step * 0.1 : 0), end: at + step * g.tiles.length });
        g.tiles.forEach((t, i) => {
          const x = at + step * (i + 0.5), z = G.z[ri], v = valueOf(t, measure), hgt = part(v) * G.hm, b = cam(x, 0, z), top = cam(x, hgt, z), u = b.k * cam.params.scale;
          const half = Math.max(16, step * u * 0.4);
          tiles.push({ id: t.id, group: g.id, row: ri, col: i, label: t.label, x, z, v, h: hgt, share: t.share, k: (isNum(t.share) || 0) / sMax, px: top.x, py: top.y, bx: b.x, by: b.y, pz: b.z, pw: u * 0.17, unit: u, room: step * u, box: [b.x - half, Math.min(top.y, b.y - 20) - 6, b.x + half, b.y + 34 * big] });
        });
        at += step * g.tiles.length + step * GAP;
      });
    });
    return { W, H, phone: false, cam: cam.params, view, xr, z: G.z, near: G.near, far: G.far, hmax: G.hm, vMax, vMin, scale, tiles, order: tiles.slice().sort((a, b) => b.pz - a.pz), heads, lines: rows.length, measure, big, lab: LAB };
  }

  const glows = new Map();
  function glow(c) {
    const key = c.join();
    if (!glows.has(key)) {
      const cv = document.createElement("canvas"), g = cv.getContext("2d");
      cv.width = cv.height = 64;
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [at, a] of [[0, 1], [0.18, 0.55], [0.42, 0.2], [0.72, 0.05], [1, 0]]) r.addColorStop(at, rgba(c, a));
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      glows.set(key, cv);
    }
    return glows.get(key);
  }

  const lampOf = (t) => {
    const slate = ink("--s-gray");
    return !t || !t.lean || t.lean.cat === "level" ? slate : mix(slate, ink(t.lean.cat === "up" ? "--up" : "--down"), 0.35 + 0.65 * Math.sqrt(clamp(Math.abs(t.lean.ratio) / FULL, 0, 1)));
  };

  function flat(ctx, o) {
    const { SC, W, tileOf, sel, hover } = o, hotW = ink("--white-hot"), white = ink("--white"), on = sel || hover, out = { labels: [], dropped: [], cols: [] };
    ctx.strokeStyle = rgba(white, 0.16);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, SC.tiles[0].by + 0.5); ctx.lineTo(W, SC.tiles[0].by + 0.5); ctx.stroke();
    let edge = -99;
    for (const s of SC.tiles) {
      const c = lampOf(tileOf(s.id)), hot = mix(c, hotW, 0.66), k = 0.14 + 0.86 * Math.pow(clamp(s.k, 0, 1), 0.42), dim = on && on.id !== s.id ? 0.35 : 1, w = Math.max(3, s.pw), x = s.px - w / 2, Q = w * (1 + 1.6 * k);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = dim;
      const g = ctx.createLinearGradient(0, s.py, 0, s.by);
      g.addColorStop(0, rgba(c, 0.16 + 0.5 * k));
      g.addColorStop(1, rgba(c, 0.03));
      ctx.fillStyle = g;
      ctx.fillRect(x, s.py, w, s.by - s.py);
      ctx.globalAlpha = (0.2 + 0.7 * k) * dim;
      ctx.drawImage(glow(c), s.px - Q, s.py - Q * 0.7, Q * 2, Q * 1.4);
      ctx.globalAlpha = dim;
      ctx.fillStyle = rgba(hot, 0.45 + 0.55 * k);
      ctx.fillRect(x, s.py - 0.8, w, 1.8);
      ctx.restore();
      ctx.font = "400 11px " + FONT;
      const tw = ctx.measureText(s.label).width, tx = clamp(s.px, 10 + tw / 2, W - 10 - tw / 2);
      if ((on ? on.id === s.id : tx - tw / 2 > edge + 8) && out.labels.length < 5) {
        ctx.textAlign = "center";
        ctx.fillStyle = UI.cssVar(on ? "--label-1" : "--label-2");
        ctx.fillText(s.label, tx, s.py - 7);
        out.labels.push({ text: s.label, box: [tx - tw / 2, s.py - 17, tx + tw / 2, s.py - 5], prio: 1, own: s.id, tie: null });
        edge = tx + tw / 2;
      }
    }
    return out;
  }

  function paint(ctx, o) {
    if (o.SC.flat) return flat(ctx, o);
    const { SC, W, tileOf, sel, hover, text, sub } = o, cam = o.camera(SC.cam), big = SC.big, out = { labels: [], dropped: [], cols: [] };
    const white = ink("--white"), hotW = ink("--white-hot"), one = UI.cssVar("--label-1"), two = UI.cssVar("--label-2"), three = UI.cssVar("--label-3"), sq = Math.sin(SC.view.pitch);
    const on = sel || hover, isOn = (s) => on && on.id === s.id;
    const write = (str, x, y, font, fill, align, id) => {
      ctx.font = font;
      ctx.textAlign = align || "center";
      ctx.fillStyle = fill;
      ctx.fillText(str, x, y);
      const w = ctx.measureText(str).width, x0 = align === "left" ? x : x - w / 2;
      out.labels.push({ text: str, box: [x0, y - 10, x0 + w, y + 3], prio: 1, own: id || null, tie: null });
      return w;
    };
    const line = (a, b, style, w) => { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.strokeStyle = style; ctx.lineWidth = w || 1; ctx.stroke(); };
    ctx.textBaseline = "alphabetic";
    const A = cam(-SC.xr, 0, SC.far), B = cam(SC.xr, 0, SC.far), C = cam(SC.xr, 0, SC.near), D = cam(-SC.xr, 0, SC.near);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.closePath();
    const bed = ctx.createLinearGradient(A.x, A.y, C.x, C.y);
    bed.addColorStop(0, rgba(white, 0.07));
    bed.addColorStop(0.45, rgba(white, 0.02));
    bed.addColorStop(1, rgba(white, 0.012));
    ctx.fillStyle = bed;
    ctx.fill();
    const edge = ctx.createLinearGradient(A.x, 0, B.x, 0);
    edge.addColorStop(0, rgba(hotW, 0.55));
    edge.addColorStop(0.3, rgba(white, 0.14));
    edge.addColorStop(1, rgba(white, 0.05));
    line(A, B, edge);
    line(A, D, rgba(white, 0.14));
    line(B, C, rgba(white, 0.05));

    const f1 = "500 " + 12 * big + "px " + FONT, f2 = "400 " + 11 * big + "px " + FONT;
    SC.z.forEach((z, ri) => {
      const p = cam(0, 0, z), dz = (SC.lab - 9 * big) / (p.k * SC.cam.scale * sq), zf = Math.max(SC.near, z - dz), l = cam(-SC.xr, 0, zf), r = cam(SC.xr, 0, zf);
      const segs = SC.heads.filter((q) => q.ri === ri);
      line(cam(-SC.xr, 0, z), cam(SC.xr, 0, z), rgba(white, 0.07));
      segs.filter((q) => q.id !== "rest").forEach((q, i) => {
        const g = o.M.groups.find((x) => x.id === q.id), at = cam(q.x, 0, zf), y = at.y + 4, dim = on && on.group !== q.id;
        ctx.globalAlpha = dim ? 0.45 : 1;
        const w1 = write(g.label, at.x + (i ? 0 : 2), y, "500 " + 12 * big + "px " + FONT, one, "left"), w2 = write(sub(g), at.x + w1 + (i ? 8 : 10), y, f2, three, "left");
        const x0 = at.x + w1 + w2 + 20, x1 = segs[i + 1] && segs[i + 1].id !== "rest" ? cam(segs[i + 1].x, 0, zf).x - 12 : r.x;
        if (x1 > x0 + 8) line({ x: x0, y: at.y }, { x: x1, y: at.y }, rgba(white, 0.13));
        ctx.globalAlpha = 1;
      });
      void l;
    });

    const quad = (p, fill) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
    const ramp = (y0, y1, stops) => { const g = ctx.createLinearGradient(0, y0, 0, y1); for (const [at, css] of stops) g.addColorStop(at, css); return g; };
    for (const s of SC.order) {
      const t = tileOf(s.id), c = lampOf(t), hot = mix(c, hotW, 0.66), dim = on && !isOn(s) ? 0.3 : 1, k = 0.14 + 0.86 * Math.pow(clamp(s.k, 0, 1), 0.42), d = Math.min(SIDE, s.room / s.unit * 0.5) / 2;
      const P = (x, y, z) => cam(s.x + x * d, y, s.z + z * d), a0 = P(-1, 0, -1), b0 = P(1, 0, -1), c0 = P(1, 0, 1), d0 = P(-1, 0, 1);
      if (s.v === null) {
        ctx.beginPath();
        [a0, b0, c0, d0].forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.closePath();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = rgba(white, 0.3 * dim);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      const a1 = P(-1, s.h, -1), b1 = P(1, s.h, -1), c1 = P(1, s.h, 1), d1 = P(-1, s.h, 1);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const R = s.unit * (0.42 + 0.55 * s.k);
      ctx.globalAlpha = (0.1 + 0.42 * k) * dim;
      ctx.drawImage(glow(c), s.bx - R, s.by - R * sq, R * 2, R * 2 * sq);
      ctx.globalAlpha = dim;
      const wall = (q0, q1, q2, q3, m) => quad([q0, q1, q2, q3], ramp(q3.y, q0.y, [[0, rgba(c, (0.16 + 0.44 * k) * m)], [0.5, rgba(c, (0.07 + 0.15 * k) * m)], [1, rgba(c, 0.02 * m)]]));
      wall(d0, c0, c1, d1, 0.5);
      if (a0.x < d0.x - 0.5) wall(b0, c0, c1, b1, 0.6); else if (a0.x > d0.x + 0.5) wall(d0, a0, a1, d1, 0.9);
      wall(a0, b0, b1, a1, 1);
      quad([a1, b1, c1, d1], rgba(mix(c, hotW, 0.3), 0.14 + 0.5 * k));
      const Q = (b1.x - a1.x) * (0.62 + 0.5 * k);
      ctx.globalAlpha = (0.16 + 0.6 * k) * dim;
      ctx.drawImage(glow(c), s.px - Q, a1.y - Q * 0.46, Q * 2, Q * 0.92);
      ctx.globalAlpha = dim;
      line({ x: a1.x + 0.5, y: a1.y }, { x: a0.x + 0.5, y: a0.y }, ramp(a1.y, a0.y, [[0, rgba(hotW, 0.16 + 0.4 * k)], [1, rgba(white, 0.03)]]));
      line(a1, b1, rgba(hot, 0.45 + 0.55 * k), (isOn(s) ? 2.4 : 1.8) * big);
      ctx.restore();
    }
    for (const s of SC.tiles) {
      const t = tileOf(s.id), dim = on && !isOn(s), y = s.by + s.unit * SIDE * 0.5 * sq + 14.5 * big;
      let font = f1;
      for (const px of [12, 11, 10]) { font = "500 " + px * big + "px " + FONT; ctx.font = font; if (ctx.measureText(s.label).width <= s.room - 4) break; }
      ctx.globalAlpha = dim ? 0.45 : 1;
      write(s.label, s.bx, y, font, s.v === null ? three : one, "center", s.id);
      write(s.v === null ? DASH : text(s.v), s.bx, y + 13.5 * big, f2, isOn(s) ? one : s.v === null ? three : two, "center", s.id);
      ctx.globalAlpha = 1;
      void t;
    }
    if (on) {
      const s = SC.tiles.find((x) => x.id === on.id);
      if (s) {
        const [x0, y0, x1, y1] = [s.box[0], s.box[1] - 2, s.box[2], s.box[3]], q = 7;
        ctx.beginPath();
        for (const [x, y, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { ctx.moveTo(x + q * a, y); ctx.lineTo(x, y); ctx.lineTo(x, y + q * b); }
        ctx.strokeStyle = rgba(white, 0.75);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    void W;
    return out;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxFloor: Object.freeze({ layout, paint }) }));
  void F;
})();
