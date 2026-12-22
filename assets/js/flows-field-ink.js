(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel;
  if (!UI || !M || UI.fieldInk) return;
  const { real, soft, clamp, sectorName } = M, TAU = Math.PI * 2;

  const widths = new Map();
  function width(c, font, text) {
    const key = font + "|" + text;
    let w = widths.get(key);
    if (w === undefined) {
      if (widths.size > 6000) widths.clear();
      c.font = font;
      w = Math.ceil(c.measureText(text).width);
      widths.set(key, w);
    }
    return w;
  }

  const SHIFTS = [[0, 0], [12, 0], [-12, 0], [0, 9], [0, -9], [12, 9], [-12, 9], [12, -9], [-12, -9], [26, 0], [-26, 0], [0, 18], [0, -18], [26, 18], [-26, 18], [26, -18], [-26, -18], [0, 28], [0, -28], [48, 0], [-48, 0], [30, 30], [-30, 30], [30, -30], [-30, -30], [0, 42], [0, -42]], AIR = 8, RIM = [14, 8], ADRIFT = 1, GHOST = 0.6, FEW = 9;
  const levels = (z) => ({ far: 1 - soft(1.7, 2.6, z), near: soft(4.2, 6, z) });

  function toneInk(S, lens, v) {
    if (!real(v) || !M.signedKind(lens) || Math.abs(v) < lens.flat) return S.ink.l2;
    return lens.kind === "sign" ? (v > 0 ? S.ink.upInk : S.ink.downInk) : v > 0 ? S.ink.coolInk : S.ink.warmInk;
  }

  const sectorPx = (S) => (S.big ? 15 : S.small ? 11 : 13);
  const sectorSizes = (c, S) => S.field.sectors.map((name) => ({ w: width(c, S.font(400, sectorPx(S)), sectorName(name)), h: S.big ? 20 : S.small ? 15 : 17 }));

  function draw(c, S) {
    const v = S.v, { W, H } = v, { small, big } = S, lens = S.lensNow, L = levels(v.z), items = [], blocked = S.rects.map((r) => ({ ...r })), f = S.field, spot = S.spot, look = S.sure, rad = S.look.rad, READ = S.READ;
    c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    c.textBaseline = "alphabetic";
    c.lineJoin = "round";
    const say = (x, y, text, font, fill, alpha = 1, halo = 3) => {
      c.font = font;
      c.globalAlpha = alpha;
      if (halo) { c.lineWidth = halo; c.strokeStyle = S.ink.halo; c.strokeText(text, x, y); }
      c.fillStyle = fill;
      c.fillText(text, x, y);
      c.globalAlpha = 1;
    };
    const X = (i) => v.toX(spot.x[i]), Y = (i) => v.toY(spot.y[i]), R = (i) => Math.max(S.min, rad[i] * v.k), within = (i, pad) => { const x = X(i), y = Y(i); return x > -pad && y > -pad && x < W + pad && y < H + pad; };
    const kin = S.sel >= 0 ? new Set([S.sel, ...f.partners[S.sel].map(([j]) => j)]) : null, pack = !kin && S.group >= 0 ? new Set(f.groups[S.group].m) : null, quiet = (i) => ((kin && !kin.has(i)) || (pack && !pack.has(i)) ? 0.4 + 0.35 * soft(2, 5, v.z) : 1);

    const ticker = (i, soft_) => {
      const r = R(i), own = i === S.sel || i === S.hover, near = L.near > 0.5 || own, t = f.t[i], fs = near ? (big ? 14 : 13) : big ? 13 : small ? 11 : 12, head = S.font(500, fs), w0 = width(c, head, t), shown = near ? S.shown(i) : "", sub = S.font(400, fs - 1), w1 = shown ? width(c, sub, shown) : 0;
      const w = Math.max(w0, w1), h = shown ? fs * 2 + 5 : fs + 3, x = X(i), y = Y(i), g = r + (own ? 9 : 4), inner = !near && w0 + 6 < r * 2, strong = own || look.glow[i] > 0.02 || S.held(i) === false || (kin !== null && kin.has(i));
      return {
        key: "t" + i, kind: "name", i, text: t + (shown ? " " + shown : ""), w, h, soft: soft_ === true, must: own,
        at: inner ? [[x - w0 / 2, y - h / 2]] : [[x + g, y - h / 2], [x - g - w, y - h / 2], [x - w / 2, y + g], [x - w / 2, y - g - h], [x + g * 0.75, y + g * 0.5], [x + g * 0.75, y - g * 0.5 - h], [x - g * 0.75 - w, y + g * 0.5], [x - g * 0.75 - w, y - g * 0.5 - h]],
        paint: (o) => {
          say(o.x, o.y + fs - 1, t, head, own ? S.ink.l1 : look.glow[i] > 0.02 ? S.ink.l1 : S.ink.l2, quiet(i) * (strong ? 1 : 0.62));
          if (shown) say(o.x, o.y + fs * 2 + 1, shown, sub, S.R.state[i] === READ ? toneInk(S, lens, S.R.values[i]) : S.ink.l3, quiet(i));
        },
      };
    };

    {
      const x = v.toX(0), y = v.toY(0), reach = f.hub * spot.A * v.s, tight = Math.min(reach, f.hub * spot.B * v.s) < 46, head = S.font(400, big ? 15 : tight ? 11 : 12), line = S.font(500, big ? 17 : 12), lh = big ? 24 : tight ? 14 : 16, none = !S.hub.length, rows = none ? [{ t: "", said: "\u2014", v: 0 }] : tight ? [{ t: "", said: S.hub[0].said, v: S.hub[0].v }, S.hubDay ? { t: "", said: S.hubDay, v: 0 } : null].filter(Boolean) : S.hub, top = [tight && !none ? S.hub[0].t : S.hubDay && !none ? "Market, " + S.hubDay : "Market"], w = Math.max(width(c, head, top[0]), ...rows.map((r) => width(c, line, r.t + "  " + r.said))), h = lh * (rows.length + 1) + 2;
      if (x > -reach && y > -reach && x < W + reach && y < H + reach) items.push({ key: "hub", kind: "hub", text: [top[0], ...rows.map((r) => (r.t ? r.t + " " : "") + r.said)].join(" "), over: true, w, h, at: [[x - w / 2, y - h / 2]], paint: (o) => {
        const mid = o.x + w / 2, a = kin ? 0.45 : 1, tw = width(c, head, top[0]);
        say(mid - tw / 2, o.y + lh - 4, top[0], head, S.ink.l3, a);
        rows.forEach((r, k) => { const p = r.t ? width(c, line, r.t) + 7 : 0, q = width(c, line, r.said), at = mid - (p + q) / 2, yy = o.y + lh * (k + 2) - 4; if (p) say(at, yy, r.t, line, S.ink.l2, a); say(at + p, yy, r.said, line, r.v > 0 ? S.ink.upInk : r.v < 0 ? S.ink.downInk : S.ink.l2, a); });
      } });
    }

    if (S.sel >= 0) items.push(ticker(S.sel));
    if (S.hover >= 0 && S.hover !== S.sel) items.push(ticker(S.hover));
    const tied = S.sel >= 0 ? S.sel : S.trace;
    if (tied >= 0) for (const [j] of f.partners[tied]) if (within(j, 0) && j !== S.hover && j !== S.sel) {
      const it = ticker(j), hx = X(tied), hy = Y(tied), away = ([x, y]) => Math.hypot(x + it.w / 2 - hx, y + it.h / 2 - hy), far = Math.hypot(X(j) - hx, Y(j) - hy) > R(tied) + (small ? 30 : 16);
      items.push({ ...it, at: it.at.sort((a, b) => away(b) - away(a)), over: far, tax: (q) => (q < 4 ? 0 : 1e4), must: far });
    }

    for (const e of S.flares) {
      if (e.age > 0.62 || !e.said) continue;
      const head = S.font(500, small ? 11 : 12), w = width(c, head, e.said), x = v.toX(e.x), y = v.toY(e.y), g = e.r + 4;
      items.push({ key: "f" + e.key, kind: "flare", i: e.i, text: e.said, w, h: 14, at: [[x + g, y - 7], [x - g - w, y - 7], [x - w / 2, y - g - 14], [x - w / 2, y + g]], paint: (o) => { const a = 1 - soft(0.45, 0.62, e.age); say(o.x, o.y + 11.5, e.said, head, e.lean > 0 ? S.ink.upInk : e.lean < 0 ? S.ink.downInk : S.ink.l1, a, a < 1 ? 0 : 3); } });
    }

    const few = pack && pack.size <= FEW ? [...pack].filter((i) => i !== S.hover && within(i, 0)) : [];
    few.forEach((i) => items.push({ ...ticker(i), must: true }));
    const told = !kin && !pack && S.told >= 0 && S.told !== S.hover && within(S.told, 0) ? [S.told] : [], stars = [...told, ...(kin || L.near > 0.5 ? [] : Array.from(look.glow, (g, i) => [g * R(i), i]).filter(([q, i]) => q > 0.6 && i !== S.hover && !told.includes(i) && !few.includes(i) && within(i, 0)).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, 3).map(([, i]) => i))];
    stars.forEach((i, k) => items.push(k > told.length ? ticker(i) : { ...ticker(i), must: true }));

    if (L.near < 0.5) S.packs.forEach((p) => {
      const b = S.packAt[p.k], head = S.font(500, big ? 16 : small ? 12 : 13), sub = S.font(400, big ? 14 : 12), w1 = width(c, head, p.name), w2 = width(c, head, p.said), w3 = p.part ? width(c, sub, p.part) + 8 : 0, w = (small ? Math.max(w1, w2 + w3) : w1 + 7 + w2 + w3) + AIR * 2, x = v.toX(b.x), y = v.toY(b.y), x0 = v.toX(b.x0), x1 = v.toX(b.x1), y0 = v.toY(b.y0), y1 = v.toY(b.y1), h = big ? 20 : small ? 32 : 17, at0 = small ? 0 : w1 + 7, dy = small ? 15 : 0;
      if (x < 0 || x > W || y1 < 0 || y0 > H) return;
      const spots = [];
      for (const gap of [6, 14, 24, 36]) { for (const dx of [0, -w * 0.25, w * 0.25, -w * 0.5, w * 0.5]) spots.push([x - w / 2 + dx, y0 - gap - h], [x - w / 2 + dx, y1 + gap]); spots.push([x1 + gap, y - h / 2], [x0 - gap - w, y - h / 2]); }
      const at = spots.map(([a, q]) => [clamp(a, RIM[0], Math.max(RIM[0], W - w - RIM[0])), q]), away = ([a, q]) => Math.hypot(Math.max(0, x0 - a - w, a - x1), Math.max(0, y0 - q - h, q - y1));
      items.push({ key: "g" + p.k, kind: "group", k: p.k, text: p.name + " " + p.said + (p.part ? " " + p.part : ""), must: true, over: true, tax: (q) => Math.max(0, away(at[q]) - 6) ** 2 * ADRIFT, w, h, at, paint: (o) => {
        const a = kin || (pack && p.k !== S.group) ? 0.4 : 1;
        say(o.x + AIR, o.y + h - 5 - dy, p.name, head, S.ink.l1, a, 4);
        say(o.x + AIR + at0, o.y + h - 5, p.said, head, toneInk(S, lens, p.v), a, 4);
        if (p.part) say(o.x + AIR + at0 + w2 + 8, o.y + h - 5, p.part, sub, S.ink.l3, a, 4);
      } });
    });

    if (L.far > GHOST) for (const q of S.sectorAt) {
      const name = sectorName(f.sectors[q.s]), head = S.font(400, sectorPx(S)), pad = small ? 4 : 10, w = q.w + pad * 2, h = q.h, x = v.toX(q.x) - w / 2, y = v.toY(q.y) - h / 2;
      items.push({ key: "s" + q.s, kind: "sector", k: q.s, text: name, must: true, w, h, at: SHIFTS.map(([dx, dy]) => [x + dx, y + dy]), paint: (o) => say(o.x + pad, o.y + h - 5, name, head, S.ink.l3, L.far * (kin ? 0.5 : 1)) });
    }

    const ring = Math.min(f.hub * spot.A, f.hub * spot.B) * v.s * 0.94;
    blocked.push({ x: v.toX(0) - ring, y: v.toY(0) - ring, w: ring * 2, h: ring * 2, of: "hub" });
    for (let i = 0; i < f.n; i++) {
      const r = R(i);
      if (i !== S.sel && !(look.glow[i] > 0.02 && r > 1.6) && r < 6) continue;
      if (!within(i, 40)) continue;
      const q = i === S.sel ? r + 7 : r * 0.82;
      blocked.push({ x: X(i) - q, y: Y(i) - q, w: q * 2, h: q * 2, of: "t" + i, dear: 1 + 3 * look.glow[i], lit: look.glow[i] > 0.05 });
    }

    const room = small ? 9 : big ? 40 : 24, want = Math.min(small ? 30 : 220, Math.round(room * Math.pow(v.z, 1.5))), queue = [];
    if (!kin || v.z > 3) for (let i = 0; i < f.n; i++) {
      if (i === S.sel || i === S.hover || stars.includes(i) || few.includes(i) || (kin && kin.has(i)) || !within(i, 0) || look.alpha[i] < 0.1) continue;
      queue.push([look.glow[i] * 2.6 + Math.log(1 + R(i)) * 0.42 + soft(8, 17, R(i)) * 1.6 + (S.tops.has(i) ? 3 : 0) + (S.held(i) ? -0.9 : 0) + (S.stay.has(i) ? 0.12 : 0) + (pack && pack.has(i) ? 4 : 0), i]);
    }
    queue.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    queue.forEach(([, i], k) => { if (k < want * 3 || R(i) > 12) items.push(ticker(i, true)); });

    const placed = M.declutter(items, blocked, W, H, 3, want, ...RIM);
    S.stay = new Set(placed.filter((o) => o.kind === "name").map((o) => o.i));
    if (L.near > 0.02 && S.coin) for (let i = 0; i < f.n; i++) {
      const r = R(i);
      if (r < 15 || !within(i, r)) continue;
      const coin = S.coin(i);
      if (!coin) continue;
      const q = r * 0.54, x = X(i), y = Y(i), pad = coin.full ? 1.12 : 0.78;
      c.save();
      c.globalAlpha = L.near * (kin && !kin.has(i) ? 0.22 : S.held(i) ? 0.4 : 0.95);
      c.beginPath();
      c.arc(x, y, q, 0, TAU);
      c.fillStyle = S.ink.coin;
      c.fill();
      c.clip();
      c.drawImage(coin.img, x - q * pad, y - q * pad, q * pad * 2, q * pad * 2);
      c.restore();
    }
    for (const o of placed) o.paint(o);
    return placed.map(({ key, kind, i, k, text, x, y, w, h: hh }) => ({ key, kind, i: i === undefined ? -1 : i, k, text, x, y, w, h: hh }));
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { fieldInk: Object.freeze({ draw, sectorSizes, levels, toneInk, forget: () => widths.clear() }) }));
})();
