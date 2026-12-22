(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel;
  if (!UI || !M || UI.fieldInk) return;
  const F = UI.F, { real, soft, clamp } = M, TAU = Math.PI * 2;
  const SHORT = Object.freeze({ "Communication Services": "Communication", "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive", "Basic Materials": "Materials", "Financial Services": "Financials" });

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

  const SHIFTS = [[0, 0], [12, 0], [-12, 0], [0, 9], [0, -9], [12, 9], [-12, 9], [12, -9], [-12, -9], [26, 0], [-26, 0], [0, 18], [0, -18], [26, 18], [-26, 18], [26, -18], [-26, -18]];
  const levels = (z) => ({ far: 1 - soft(1.7, 2.6, z), mid: soft(1.45, 2.1, z) * (1 - soft(8, 12, z)), near: soft(4.2, 6, z) });

  function toneInk(S, lens, v) {
    const p = M.strengthOf(lens, v);
    if (!real(p) || Math.abs(p) < 0.04 || !M.signedKind(lens)) return S.ink.l2;
    return lens.kind === "sign" ? (p > 0 ? S.ink.upInk : S.ink.downInk) : (lens.kind === "gamma" ? p > 0 : p < 0) ? S.ink.coolInk : S.ink.warmInk;
  }

  function sectorSizes(c, S, small) {
    const font = S.font(600, small ? 13 : S.W >= 2000 ? 22 : 17), sub = S.font(500, small ? 11.5 : S.W >= 2000 ? 15 : 13);
    return S.field.sectors.map((name) => ({ w: Math.max(width(c, font, small ? SHORT[name] || name : name), width(c, sub, "00 names")), h: small ? 29 : S.W >= 2000 ? 44 : 37 }));
  }

  function draw(c, S) {
    const v = S.v, { W, H } = v, small = S.small, big = W >= 2000, lens = S.lensNow, L = levels(v.z), items = [], blocked = S.rects.map((r) => ({ ...r })), f = S.field, spot = S.spot, look = S.sure, rad = S.look.rad;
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
    const X = (i) => v.toX(spot.x[i]), Y = (i) => v.toY(spot.y[i]), R = (i) => Math.max(S.min, rad[i] * v.k), inside = (i, pad) => { const x = X(i), y = Y(i); return x > -pad && y > -pad && x < W + pad && y < H + pad; };
    const kin = S.sel >= 0 ? new Set([S.sel, ...f.partners[S.sel].map(([j]) => j)]) : null;

    const tickerItem = (i, prio) => {
      const r = R(i), near = L.near > 0.5 || i === S.sel || i === S.hover, full = near && (!kin || kin.has(i) || i === S.hover), value = S.values[i], shown = S.shown(i);
      const fs = near ? (big ? 14 : 13) : small ? 11 : big ? 13 : 12, head = S.font(600, fs), line = S.font(500, fs - (near ? 1 : 0.5)), t = f.t[i], first = near ? "" : shown;
      const second = full ? [real(S.px[i]) ? F.px(S.px[i]) : "", real(S.chg[i]) ? F.pct(S.chg[i], 2, true) : ""].filter(Boolean).join("  ") : "";
      const w0 = width(c, head, t), w1 = first ? width(c, line, first) + 5 : 0, w2 = second ? width(c, line, second) : 0, w = Math.max(w0 + w1, w2), hgt = second ? fs * 2 + 5 : fs + 3, x = X(i), y = Y(i), card = i === S.figure && L.near > 0.02, g = r + (i === S.sel || i === S.hover ? 11 : 4), must = card || ((r > (small ? 9 : 12) || S.tops.has(i)) && !(kin && !kin.has(i)));
      const out = g + (small ? 13 : 16), lift = hgt / 2 + out * 0.62, wide = !must || card ? [] : [[x + out, y - lift - hgt / 2], [x + out, y + lift - hgt / 2], [x - out - w, y - lift - hgt / 2], [x - out - w, y + lift - hgt / 2], [x - w / 2, y - out - hgt], [x - w / 2, y + out], [x + out + 6, y - hgt / 2], [x - out - 6 - w, y - hgt / 2]];
      return {
        key: "t" + i, kind: "name", i, prio, w, h: hgt, near, must,
        at: card ? [[x - w / 2, y - ringOf(r) - 13 - hgt], [x - w / 2, y + ringOf(r) + 14]] : [[x + g, y - hgt / 2], [x - g - w, y - hgt / 2], [x - w / 2, y + g], [x - w / 2, y - g - hgt], [x + g * 0.75, y + g * 0.5], [x + g * 0.75, y - g * 0.5 - hgt], [x - g * 0.75 - w, y + g * 0.5], [x - g * 0.75 - w, y - g * 0.5 - hgt], ...wide],
        paint: (o) => {
          const own = card || i === S.sel || i === S.hover, old = S.held[i] === 1 && !own, dim = (kin && !kin.has(i) ? 0.35 : 1) * (old ? 0.72 : 1), strong = own || (!old && (near || look.glow[i] > 0.2));
          if (!card && o.side >= 8) {
            const ex = clamp(x, o.x + 3, o.x + w - 3), ey = clamp(y, o.y + 3, o.y + hgt - 2), len = Math.hypot(ex - x, ey - y) || 1, ux = (ex - x) / len, uy = (ey - y) / len;
            c.globalAlpha = dim * 0.8;
            c.lineWidth = 1;
            c.strokeStyle = strong ? S.ink.l2 : S.ink.l3;
            c.beginPath();
            c.moveTo(x + ux * (r + 1.5), y + uy * (r + 1.5));
            c.lineTo(ex - ux * 1.5, ey - uy * 1.5);
            c.stroke();
          }
          say(o.x, o.y + fs - 1, t, head, strong ? S.ink.l1 : S.ink.l2, dim);
          if (first) say(o.x + w0 + 5, o.y + fs - 1, first, line, toneInk(S, lens, value), dim);
          if (second) { const p = second.split("  "), a = p.length > 1 ? width(c, line, p[0]) + 6 : 0; if (a) say(o.x, o.y + fs * 2 + 2, p[0], line, S.ink.l2, dim); say(o.x + a, o.y + fs * 2 + 2, p[p.length - 1], line, p.length > 1 || !real(S.px[i]) ? (S.chg[i] > 0 ? S.ink.upInk : S.chg[i] < 0 ? S.ink.downInk : S.ink.l2) : S.ink.l2, dim); }
        },
      };
    };

    if (S.hubSaid) {
      const x = v.toX(0), y = v.toY(0), rx = f.hub * spot.A * v.s, alpha = kin ? 0.4 : 1, head = S.font(500, small ? 10.5 : big ? 14 : 12), line = S.font(600, small ? 11 : big ? 15 : 13), rows = S.hubSaid, lh = small ? 13.5 : big ? 19 : 16.5;
      const w = Math.max(width(c, head, "Market"), ...rows.map((r) => width(c, line, r.t + " " + r.v))), hgt = lh * (rows.length + 1) + 2;
      if (x > -rx && y > -rx && x < W + rx && y < H + rx) items.push({ key: "hub", kind: "hub", over: true, w, h: hgt, at: [[x - w / 2, y - hgt / 2]], paint: (o) => {
        const mid = o.x + w / 2, tw = width(c, head, "Market");
        say(mid - tw / 2, o.y + lh - 4, "Market", head, S.ink.l3, alpha);
        rows.forEach((r, k) => { const a = width(c, line, r.t), b = width(c, line, r.v), q = mid - (a + 6 + b) / 2, yy = o.y + lh * (k + 2) - 4; say(q, yy, r.t, line, S.ink.l2, alpha); say(q + a + 6, yy, r.v, line, r.up > 0 ? S.ink.upInk : r.up < 0 ? S.ink.downInk : S.ink.l2, alpha); });
      } });
    }

    if (S.sel >= 0) items.push(tickerItem(S.sel, 1e9));
    if (S.hover >= 0 && S.hover !== S.sel) items.push(tickerItem(S.hover, 1e8));
    if (kin) {
      const font = S.font(600, small ? 11 : 12);
      f.partners[S.sel].forEach(([j, r]) => {
        if (!inside(j, 0)) return;
        items.push(tickerItem(j, 1e7));
        const text = F.px(r, 2), w = width(c, font, text), x = (X(S.sel) + X(j)) / 2, y = (Y(S.sel) + Y(j)) / 2, len = Math.hypot(X(S.sel) - X(j), Y(S.sel) - Y(j));
        if (len > 74) items.push({ key: "r" + j, kind: "tie", w, h: 13, at: [[x - w / 2, y - 6.5], [x + 4, y - 15], [x - w - 4, y + 3]], paint: (o) => say(o.x, o.y + 11, text, font, S.ink.accent, 1, 4) });
      });
    }

    for (const e of S.flares) {
      if (e.age > 0.75 || !e.said) continue;
      const head = S.font(600, small ? 11 : 12), w = width(c, head, e.said), x = v.toX(e.x), y = v.toY(e.y), g = e.r + 4;
      items.push({ key: "f" + e.key, kind: "flare", i: e.i, w, h: 14, at: [[x + g, y - 7], [x - g - w, y - 7], [x - w / 2, y - g - 14], [x - w / 2, y + g]], paint: (o) => say(o.x, o.y + 11.5, e.said, head, e.lean > 0 ? S.ink.upInk : e.lean < 0 ? S.ink.downInk : S.ink.l1, 1 - soft(0.45, 0.75, e.age)) });
    }

    if (L.far > 0.02) for (const q of S.sectorAt) {
      const name = small ? SHORT[f.sectors[q.s]] || f.sectors[q.s] : f.sectors[q.s], fs = small ? 13 : big ? 22 : 17, head = S.font(600, fs), sub = S.font(500, small ? 11.5 : big ? 15 : 13), value = S.filter ? null : S.sectorValue[q.s], text = S.sectorSaid[q.s], { w, h } = q, x = v.toX(q.x) - w / 2, y = v.toY(q.y) - h / 2;
      items.push({ key: "s" + q.s, kind: "sector", must: true, w, h, at: SHIFTS.map(([dx, dy]) => [x + dx, y + dy]), paint: (o) => {
        const a = L.far * (kin ? 0.45 : 1), nw = width(c, head, name), left = v.toX(q.x) < W * 0.36, right = v.toX(q.x) > W * 0.64, sit = (tw) => (left ? o.x + w - tw : right ? o.x : o.x + (w - tw) / 2), tw = text ? width(c, sub, text) : 0;
        say(sit(nw), o.y + fs - 2, name, head, S.ink.l2, a);
        if (text) say(sit(tw), o.y + h - 5, text, sub, toneInk(S, lens, value), a);
      } });
    }

    if (L.mid > 0.02) {
      const head = S.font(600, small ? 11.5 : 13), sub = S.font(500, small ? 11 : 12);
      f.groups.forEach((g, k) => {
        const b = S.groupBox[k];
        if (!b || g.n < 3) return;
        const x = v.toX(b.x), y = v.toY(b.y0) - 9 - b.r * v.k, a = g.a + ", " + g.b, more = g.n > 2 ? ", " + (g.n - 2) + " more" : "", value = S.filter ? null : S.groupValue[k], text = S.groupSaid[k];
        if (x < -60 || y < -20 || x > W + 60 || y > H + 40) return;
        const w1 = width(c, head, a), w2 = width(c, sub, more), w3 = text ? width(c, sub, text) + 7 : 0, w = w1 + w2 + w3;
        items.push({ key: "g" + k, kind: "group", w, h: 15, at: [[x - w / 2, y - 15], [x - w / 2, v.toY(b.y1) + 9 + b.r * v.k]], paint: (o) => {
          const al = L.mid * (kin ? 0.4 : 0.95);
          say(o.x, o.y + 12, a, head, S.ink.l2, al);
          say(o.x + w1, o.y + 12, more, sub, S.ink.l3, al);
          if (text) say(o.x + w1 + w2 + 7, o.y + 12, text, sub, toneInk(S, lens, value), al);
        } });
      });
    }

    if (S.figure >= 0 && L.near > 0.02) {
      const g = ringOf(R(S.figure)), x = X(S.figure), y = Y(S.figure);
      if (S.figure !== S.sel && S.figure !== S.hover) items.unshift(tickerItem(S.figure, 1e9));
      blocked.push({ x: x - g - 42, y: y - g - 19, w: g * 2 + 84, h: g * 2 + 38, of: "t" + S.figure });
    }
    for (let i = 0; i < f.n; i++) {
      if (!(look.glow[i] * look.alpha[i] > 0.26) && !(R(i) > 7 && look.alpha[i] > 0.4)) continue;
      if (!inside(i, 40)) continue;
      const q = R(i) * 0.82;
      blocked.push({ x: X(i) - q, y: Y(i) - q, w: q * 2, h: q * 2, of: "t" + i });
    }

    const room = clamp((W * (H - 120)) / (small ? 21000 : 40000), 8, 90), want = Math.round(Math.min(260, room * Math.pow(v.z, 1.45))), queue = [];
    if (!kin || v.z > 3) for (let i = 0; i < f.n; i++) {
      if (i === S.sel || i === S.hover || (i === S.figure && L.near > 0.02) || (kin && kin.has(i)) || !inside(i, 0) || look.alpha[i] < 0.2) continue;
      const lit = look.glow[i] * look.alpha[i], r = R(i);
      queue.push([lit * 2.4 + Math.log(1 + r) * 0.42 + soft(8, 17, r) * 2.2 + (S.tops.has(i) ? 3 : 0) + (S.held[i] ? -0.5 : 0) + (S.stay.has(i) ? 0.12 : 0), i]);
    }
    queue.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    queue.forEach(([prio, i], k) => { if (k < want * 3 || R(i) > (small ? 9 : 12)) items.push({ ...tickerItem(i, prio), soft: true }); });

    let placed = M.declutter(items, blocked, W, H, 3, want);
    const got = new Set(placed.map((o) => o.key)), lost = new Set(items.filter((it) => it.soft && it.must && !got.has(it.key)));
    if (lost.size) placed = M.declutter([...items.filter((it) => !it.soft), ...lost, ...items.filter((it) => it.soft && !lost.has(it))], blocked, W, H, 3, want);
    S.stay = new Set(placed.filter((o) => o.kind === "name").map((o) => o.i));
    if (L.near > 0.02 && S.coin) for (let i = 0; i < f.n; i++) {
      const r = R(i);
      if (r < 15 || !inside(i, r)) continue;
      const coin = S.coin(i);
      if (!coin) continue;
      const q = r * 0.54, x = X(i), y = Y(i), pad = coin.full ? 1.12 : 0.78;
      if (S.rects.some((o) => x > o.x - q && x < o.x + o.w + q && y > o.y - q && y < o.y + o.h + q)) continue;
      c.save();
      c.globalAlpha = L.near * (kin && !kin.has(i) ? 0.22 : S.held[i] ? 0.72 : 0.95);
      c.beginPath();
      c.arc(x, y, q, 0, TAU);
      c.fillStyle = S.ink.coin;
      c.fill();
      c.clip();
      c.drawImage(coin.img, x - q * pad, y - q * pad, q * pad * 2, q * pad * 2);
      c.restore();
    }
    if (S.figure >= 0 && L.near > 0.02) figure(c, S, L.near, X(S.figure), Y(S.figure), R(S.figure));
    for (const o of placed) o.paint(o);
    return placed.map(({ key, kind, i, x, y, w, h: hh, hid }) => ({ key, kind, i: i === undefined ? -1 : i, x, y, w, h: hh, hid }));
  }

  const NAMES = Object.freeze({ move: "Move", flow: "Flow", vol: "Vol", premium: "Prem", dealers: "Gamma", reports: "Report" });
  const ringOf = (r) => Math.max(r + 11, 30);
  function figure(c, S, alpha, x, y, r) {
    const ring = ringOf(r), font = S.font(500, 10.5), w = 4, gap = 0.12, six = M.LENSES.length, span = TAU / six - gap;
    c.lineCap = "round";
    c.lineWidth = w;
    M.LENSES.forEach((lens, k) => {
      const v = S.measure(lens.id, S.figure), pct = S.rank[lens.id](v), from = -Math.PI / 2 + k * (TAU / six) + gap / 2, mid = from + span / 2, tx = x + Math.cos(mid) * (ring + 9), ty = y + Math.sin(mid) * (ring + 10), text = NAMES[lens.id], tw = width(c, font, text), lean = Math.cos(mid);
      c.font = font;
      c.globalAlpha = alpha * (lens.id === S.lensNow.id ? 1 : 0.9);
      c.fillStyle = lens.id === S.lensNow.id ? S.ink.l1 : S.ink.l3;
      c.fillText(text, lean > 0.3 ? tx : lean < -0.3 ? tx - tw : tx - tw / 2, ty + 3.5);
      c.globalAlpha = alpha * 0.9;
      c.strokeStyle = S.ink.track;
      c.beginPath();
      c.arc(x, y, ring, from, from + span);
      c.stroke();
      if (pct === null) return;
      c.strokeStyle = S.cssOf(lens, v);
      c.beginPath();
      c.arc(x, y, ring, from, from + Math.max(0.02, span * pct));
      c.stroke();
    });
    c.globalAlpha = 1;
    c.lineCap = "butt";
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { fieldInk: Object.freeze({ draw, sectorSizes, levels, toneInk, SHORT, forget: () => widths.clear() }) }));
})();
