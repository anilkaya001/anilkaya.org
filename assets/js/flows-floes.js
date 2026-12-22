(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || !UI.lux || UI.floes) return;
  const { h, F, clamp } = UI, LUX = UI.lux, { css, heat } = LUX;
  const DASH = UI.DASH, MID = " " + UI.MID + " ", TAU = Math.PI * 2;
  const SMALL = 1000, WATER = 2.5, SHORE = 2.5, THICK = 5, FULL = 0.4, NAMES = 6, ROUNDS = 40, SETTLED = 0.0004, SETTLES = 5, RESTS = 1, KEPT = 0.7, SLIM = 5, LONG = 28;
  const CORNER = { p: 0.73621, q: 0.40879, m: 0.204396 };
  const isNum = (v) => typeof v === "number" && Number.isFinite(v);

  const areaOf = (P) => { let a = 0; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  const centreOf = (P) => {
    let a = 0, x = 0, y = 0;
    for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; }
    return Math.abs(a) < 1e-9 ? P[0].slice() : [x / (3 * a), y / (3 * a)];
  };
  const boxOf = (P) => P.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  function clip(P, a, b, c) {
    const out = [], n = P.length;
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c;
      if (u <= 0) out.push(p);
      if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    return out;
  }
  function edges(P) {
    const [cx, cy] = centreOf(P);
    return P.map((p, i) => {
      const q = P[(i + 1) % P.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      let a = (q[1] - p[1]) / L, b = -(q[0] - p[0]) / L;
      if (a * (p[0] - cx) + b * (p[1] - cy) < 0) { a = -a; b = -b; }
      return [a, b, a * p[0] + b * p[1]];
    });
  }
  const inset = (P, d) => { let out = P; for (const [a, b, c] of edges(P)) { out = clip(out, a, b, c - d); if (out.length < 3) return []; } return out; };
  const holds = (E, x, y, pad) => E.every(([a, b, c]) => a * x + b * y <= c - pad);
  function tidy(P, d) {
    const out = [];
    for (const p of P) { const l = out[out.length - 1]; if (l && Math.hypot(p[0] - l[0], p[1] - l[1]) < d) { l[0] = (l[0] + p[0]) / 2; l[1] = (l[1] + p[1]) / 2; } else out.push(p.slice()); }
    if (out.length > 3 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < d) out.pop();
    return out.length > 2 ? out : P;
  }

  function split(P, a, b, c, tag) {
    const out = [], n = P.length;
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c;
      if (u <= 0) out.push(u < 0 || v <= 0 ? p : [p[0], p[1], tag]);
      if (u < 0 && v > 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, tag]); }
      else if (u > 0 && v < 0) { const t = u / (u - v); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2]]); }
    }
    return out;
  }
  function power(S, w, region) {
    return S.map((p, i) => {
      let P = region.map((v) => [v[0], v[1], -1]);
      const pp = p[0] * p[0] + p[1] * p[1];
      for (let j = 0; j < S.length && P.length > 2; j++) {
        if (j === i) continue;
        const q = S[j];
        P = split(P, 2 * (q[0] - p[0]), 2 * (q[1] - p[1]), q[0] * q[0] + q[1] * q[1] - pp + w[i] - w[j], j);
      }
      return P.length > 2 ? P : [];
    });
  }
  function solve(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let k = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[k][i])) k = r;
      if (Math.abs(A[k][i]) < 1e-12) return null;
      [A[i], A[k]] = [A[k], A[i]]; [b[i], b[k]] = [b[k], b[i]];
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
    }
    for (let i = n - 1; i >= 0; i--) { let v = b[i]; for (let c = i + 1; c < n; c++) v -= A[i][c] * b[c]; b[i] = v / A[i][i]; }
    return b;
  }
  function weigh(S, T, region) {
    const n = S.length, w = new Array(n).fill(0), sizes = (C) => C.map((P) => (P.length > 2 ? areaOf(P) : 0));
    let C = power(S, w, region), got = sizes(C), gap = got.reduce((m, v, i) => m + Math.abs(v - T[i]), 0);
    const floor = 0.4 * Math.min(...got, ...T);
    if (!(floor > 0)) return { C, w, gap: Infinity };
    for (let r = 0; r < ROUNDS && gap > SETTLED * T.reduce((x, v) => x + v, 0); r++) {
      const H = Array.from({ length: n - 1 }, () => new Array(n - 1).fill(0));
      for (let i = 0; i < n; i++) C[i].forEach((p, e) => {
        const j = p[2];
        if (j < 0) return;
        const q = C[i][(e + 1) % C[i].length], k = Math.hypot(q[0] - p[0], q[1] - p[1]) / (2 * Math.hypot(S[i][0] - S[j][0], S[i][1] - S[j][1]));
        if (i < n - 1) { H[i][i] += k; if (j < n - 1) H[i][j] -= k; }
      });
      const step = solve(H, T.slice(0, n - 1).map((t, i) => t - got[i]));
      if (!step) break;
      let t = 1, moved = false;
      while (t > 1e-5) {
        const next = w.map((v, i) => v + (i < n - 1 ? step[i] * t : 0)), D = power(S, next, region), a = sizes(D), g = a.reduce((m, v, i) => m + Math.abs(v - T[i]), 0);
        if (Math.min(...a) > floor && g <= (1 - t / 2) * gap) { for (let i = 0; i < n; i++) w[i] = next[i]; C = D; got = a; gap = g; moved = true; break; }
        t /= 2;
      }
      if (!moved) break;
    }
    return { C, w, gap };
  }
  function squarify(shares, x, y, w, h2) {
    const out = [], A = w * h2;
    let i = 0;
    while (i < shares.length) {
      const side = Math.min(w, h2);
      let row = [], sum = 0, worst = Infinity;
      for (let j = i; j < shares.length; j++) {
        const a = Math.max(shares[j] * A, 1e-6), s = sum + a, all = row.concat(a), bad = all.reduce((m, r) => Math.max(m, (side * side * r) / (s * s), (s * s) / (side * side * r)), 0);
        if (bad > worst) break;
        row = all; sum = s; worst = bad;
      }
      const deep = sum / side;
      let at = 0;
      for (const a of row) { const len = a / deep; out.push(w >= h2 ? [x + deep / 2, y + at + len / 2] : [x + at + len / 2, y + deep / 2]); at += len; }
      if (w >= h2) { x += deep; w -= deep; } else { y += deep; h2 -= deep; }
      i += row.length;
    }
    return out;
  }
  const slimOf = (P) => { if (P.length < 3) return 0; const b = boxOf(P); return Math.max(b[2] - b[0], b[3] - b[1]) ** 2 / Math.max(areaOf(P), 1e-6); };
  function pack(region, values, seats) {
    const n = values.length, sum = values.reduce((a, v) => a + v, 0);
    if (n === 1) return [region];
    const A = areaOf(region), T = values.map((v) => Math.max(v / sum, 1e-6) * A), b = boxOf(region), mid = centreOf(region), E = edges(region);
    const S = squarify(values.map((v) => v / sum), b[0], b[1], b[2] - b[0], b[3] - b[1]).map((first, i) => {
      const [x, y] = (seats && seats[i]) || first;
      let k = 1;
      while (k > 0.05 && !holds(E, mid[0] + (x - mid[0]) * k, mid[1] + (y - mid[1]) * k, 0.5)) k *= 0.86;
      return [mid[0] + (x - mid[0]) * k + (i % 3) * 0.01, mid[1] + (y - mid[1]) * k + (i % 2) * 0.01];
    });
    let got = weigh(S, T, region);
    for (let r = 0, most = seats && seats.every(Boolean) ? RESTS : SETTLES; r < most || (r < LONG && got.C.some((P) => slimOf(P) > SLIM && areaOf(P) > 400)); r++) {
      const next = got.C.map((P, i) => (P.length > 2 ? centreOf(P) : S[i])), tried = weigh(next, T, region);
      if (!(tried.gap <= Math.max(got.gap, SETTLED * 4 * A))) break;
      for (let i = 0; i < n; i++) S[i] = next[i];
      got = tried;
    }
    return got.C;
  }

  function floe(P, r) {
    const p = new Path2D(), n = P.length;
    for (let i = 0; i < n; i++) {
      const V = P[i], A = P[(i + n - 1) % n], B = P[(i + 1) % n], la = Math.hypot(A[0] - V[0], A[1] - V[1]) || 1, lb = Math.hypot(B[0] - V[0], B[1] - V[1]) || 1, L = Math.min(r, la / 2, lb / 2);
      const ax = (A[0] - V[0]) / la * L, ay = (A[1] - V[1]) / la * L, bx = (B[0] - V[0]) / lb * L, by = (B[1] - V[1]) / lb * L;
      const X = (u, v) => V[0] + ax * u + bx * v, Y = (u, v) => V[1] + ay * u + by * v, { p: k, q, m } = CORNER;
      if (i) p.lineTo(X(1, 0), Y(1, 0)); else p.moveTo(X(1, 0), Y(1, 0));
      p.bezierCurveTo(X(k, 0), Y(k, 0), X(q, 0), Y(q, 0), X(m, m), Y(m, m));
      p.bezierCurveTo(X(0, q), Y(0, q), X(0, k), Y(0, k), X(0, 1), Y(0, 1));
    }
    p.closePath();
    return p;
  }

  const neat = (v) => { const e = 10 ** Math.floor(Math.log10(Math.max(v, 1))), m = v / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
  const leanOf = (net, sided) => (isNum(net) && isNum(sided) && sided > 0 ? clamp(net / sided, -1, 1) : null);
  function namesOf(t, measure) {
    const flagged = t.basis !== "session", x = t.sess;
    const all = flagged ? t.nameList.map((n) => ({ t: n.t, prem: n.prem, net: n.net, sided: n.up + n.down, vol: n.volN ? n.vol : null }))
      : x && x.tickers ? x.tickers.filter((r) => r.r && isNum(r.prem) && r.prem > 0).map((r) => ({ t: r.t, prem: r.prem, net: r.net, sided: r.gross, vol: r.vol })) : [];
    const many = flagged ? all.length : (x && x.names) || all.length;
    if (many < 2) return { rows: [], many };
    const of = (r) => (measure === "volume" ? r.vol : measure === "lean" ? (isNum(r.net) ? Math.abs(r.net) : null) : r.prem);
    const rows = all.filter((r) => isNum(of(r)) && of(r) > 0).sort((a, b) => b.prem - a.prem).map((r) => ({ ...r, v: of(r) }));
    return { rows, many };
  }

  function layout(M, measure, W, H, o = {}) {
    const val = (t) => { const v = window.FlowsUI.floor.valueOf(t, measure); return isNum(v) ? Math.abs(v) : 0; };
    const groups = M.groups.map((g) => { const tiles = g.tiles.filter((t) => val(t) > 0).sort((a, b) => val(b) - val(a)); return { id: g.id, tiles, v: tiles.reduce((a, t) => a + val(t), 0) }; }).filter((g) => g.v > 0).sort((a, b) => b.v - a.v);
    const total = groups.reduce((a, g) => a + g.v, 0), field = [[0, 0], [W, 0], [W, H], [0, H]], tiles = [], lost = [];
    const ring = (area, d) => area + 3.9 * Math.sqrt(area) * d + 4 * d * d, land = (g, c) => g.tiles.reduce((a, t) => a + ring(val(t) * c, WATER), 0);
    let lo = 0, hi = W * H / Math.max(total, 1e-9);
    for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2; if (groups.reduce((a, g) => a + ring(land(g, c), SHORE), 0) > W * H) hi = c; else lo = c; }
    const ids = groups.flatMap((g) => g.tiles.map((t) => t.id)), was = o.from, same = was && was.seats && was.basis === M.basis && was.measure === measure && ids.filter((id) => was.seats.has(id)).length >= ids.length * KEPT;
    const old = same ? was : null, held = (id) => { const p = old && old.seats.get(id); return p ? [p[0] * W / old.W, p[1] * H / old.H] : null; }, seats = new Map();
    const per = (lo + hi) / 2, limit = neat(SMALL / per), lands = groups.length ? pack(field, groups.map((g) => ring(land(g, per), SHORE)), groups.map((g) => held("land " + g.id))) : [];
    groups.forEach((g, gi) => {
      const land2 = inset(lands[gi], SHORE);
      if (land2.length < 3) return;
      seats.set("land " + g.id, centreOf(lands[gi]));
      const need = g.tiles.map((t) => ring(val(t) * per, WATER)), sat = g.tiles.map((t) => held(t.id));
      let cells = pack(land2, need, sat);
      if (g.tiles.length > 1) {
        const seen = cells.map((P) => { const q = P.length > 2 ? inset(P, WATER) : []; return q.length > 2 ? areaOf(q) : 0; });
        cells = pack(land2, need.map((v, i) => { const want = val(g.tiles[i]) * per; return want < 60 ? v : v + clamp(want - seen[i], -0.35 * want, 0.6 * want); }), sat);
      }
      g.tiles.forEach((t, i) => {
        const cell = cells[i], true_ = val(t) * per, P = cell && cell.length > 2 ? tidy(inset(cell, WATER), 3) : [];
        const base = { id: t.id, label: t.label, t, group: g.id, v: val(t), share: val(t) / total, area: true_, small: val(t) < limit, plates: [], cut: [], lean: t.lean ? t.lean.ratio : null };
        if (P.length < 3 || areaOf(P) < 6) { lost.push(base); return; }
        const [cx, cy] = centreOf(P), r = clamp(Math.sqrt(areaOf(P)) * 0.13, 2, 18), s = { ...base, poly: P, edge: edges(P), box: boxOf(P), pz: -cy, cx, cy, r };
        const nm = t.group === "rest" ? { rows: [], many: 0 } : namesOf(t, measure), keep = measure !== "premium" ? 0 : o.phone ? (true_ > 9000 ? 3 : 0) : true_ > 5200 ? NAMES : 0;
        const top = nm.rows.slice(0, keep), left = s.v - top.reduce((a, r2) => a + r2.v, 0);
        s.many = nm.many;
        s.lead = measure === "lean" && nm.many > 1 ? nm.rows.reduce((a, r2) => (isNum(r2.net) && (!a || Math.abs(r2.net) > Math.abs(a.net)) ? r2 : a), null) : null;
        if (top.length > 1 || (top.length && left > 0)) {
          const items = top.map((r2) => ({ name: r2.t, v: r2.v, prem: r2.prem, lean: leanOf(r2.net, r2.sided), row: r2 }));
          if (left > s.v * 0.004) {
            const x = t.basis === "session" ? t.sess : { net: t.net, gross: t.up + t.down };
            items.push({ name: null, v: left, more: nm.many - top.length, lean: leanOf(x.net - top.reduce((a, r2) => a + (r2.net || 0), 0), x.gross - top.reduce((a, r2) => a + (r2.sided || 0), 0)) });
          }
          items.sort((a, b) => b.v - a.v);
          const cut = pack(P, items.map((i2) => i2.v), items.map((i2) => held(t.id + " " + (i2.name || ""))));
          items.forEach((i2, k) => { if (cut[k].length > 2) seats.set(t.id + " " + (i2.name || ""), centreOf(cut[k])); });
          s.cut = items.map((it, k) => ({ ...it, poly: cut[k], edge: cut[k].length > 2 ? edges(cut[k]) : [] })).filter((p) => p.poly.length > 2);
        }
        seats.set(t.id, [cx, cy]);
        tiles.push(s);
      });
    });
    if (old && tiles.some((s) => s.area > 400 && slimOf(s.poly) > SLIM * 1.5)) return layout(M, measure, W, H, { ...o, from: null });
    const small = tiles.filter((s) => s.small).concat(lost).sort((a, b) => b.v - a.v);
    const at = (x, y) => { const s = tiles.find((q) => holds(q.edge, x, y, 0)); return s ? { tile: s, plate: s.plates.find((p) => holds(p.edge, x, y, 0)) || null } : null; };
    return { tiles, small, count: tiles.length + lost.length, seats, before: old && old.seats, total, per, limit, W, H, at, view: { yaw: 0, pitch: 0 }, scale: "linear", measure, basis: M.basis };
  }

  const strength = (r) => Math.pow(clamp(Math.abs(r) / FULL, 0, 1), 0.72);
  const tone = (r) => (r === null || !r ? ["--lx-ice", 0, 0.1] : [r > 0 ? "--lx-jade" : "--lx-ember", strength(r), 0.14 + 0.62 * strength(r)]);
  const glow = (g, P, r) => {
    const [cx, cy] = centreOf(P), R = P.reduce((m, p) => Math.max(m, Math.hypot(p[0] - cx, p[1] - cy)), 1), [c, t, a] = tone(r), q = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    q.addColorStop(0, heat(c, t * 0.3, a * 0.5)); q.addColorStop(0.4, heat(c, t * 0.4, a * 0.58)); q.addColorStop(0.75, heat(c, t * 0.72, a * 0.8)); q.addColorStop(1, heat(c, t, a));
    return q;
  };
  const shape = (P) => { const p = new Path2D(); P.forEach((v, i) => (i ? p.lineTo(v[0], v[1]) : p.moveTo(v[0], v[1]))); p.closePath(); return p; };

  function ice(g, s, o) {
    const p = floe(s.poly, s.r), b = s.box, unread = s.group === "rest";
    if (!unread && Math.abs(s.lean || 0) > 0.12) {
      const [c, t, a] = tone(s.lean), R = Math.max(b[2] - b[0], b[3] - b[1]) * 0.85, q = g.createRadialGradient(s.cx, s.cy, 0, s.cx, s.cy, R);
      q.addColorStop(0, heat(c, t, a * 0.4)); q.addColorStop(1, heat(c, 0, 0));
      g.save(); g.globalCompositeOperation = "screen"; g.fillStyle = q; g.fillRect(s.cx - R, s.cy - R, 2 * R, 2 * R); g.restore();
    }
    g.save();
    g.translate(0, Math.min(THICK, 1.5 + s.r * 0.3));
    g.fillStyle = css("--lx-sky-0", 0.55); g.fill(p);
    g.fillStyle = css("--lx-land-1", 0.16); g.fill(p);
    g.restore();
    const body = g.createLinearGradient(b[0], b[1], b[0] + (b[2] - b[0]) * 0.55, b[3]);
    body.addColorStop(0, css("--lx-land-0", unread ? 0.5 : 0.98)); body.addColorStop(1, css("--lx-sky-2", unread ? 0.72 : 0.98));
    g.fillStyle = body; g.fill(p);
    g.save();
    g.clip(p);
    if (!unread) {
      if (s.plates.length) for (const q of s.plates) { g.fillStyle = glow(g, q.poly, q.lean); g.fill(shape(q.poly)); }
      else { g.fillStyle = glow(g, s.poly, s.lean); g.fill(p); }
      const sheen = g.createLinearGradient(0, 0, o.W * 0.72, o.H);
      sheen.addColorStop(0, css("--lx-land-2", 0.11)); sheen.addColorStop(0.3, css("--lx-land-2", 0.03)); sheen.addColorStop(0.46, css("--lx-land-2", 0.085)); sheen.addColorStop(0.58, css("--lx-land-2", 0.02)); sheen.addColorStop(1, css("--lx-land-2", 0));
      g.fillStyle = sheen; g.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      g.lineJoin = "round";
      for (const q of s.plates) {
        const c = shape(q.poly);
        g.lineWidth = 2; g.strokeStyle = css("--lx-sky-0", 0.62); g.stroke(c);
        g.save(); g.translate(0.9, 0.9); g.lineWidth = 0.7; g.strokeStyle = css("--lx-land-2", 0.2); g.stroke(c); g.restore();
      }
      const w = clamp(s.r, 4, 14);
      g.lineWidth = w * 2; g.strokeStyle = css("--lx-land-2", 0.045); g.stroke(p);
      g.lineWidth = w; g.strokeStyle = css("--lx-land-2", 0.07); g.stroke(p);
    } else {
      g.strokeStyle = css("--lx-land-1", 0.13); g.lineWidth = 1;
      g.beginPath();
      for (let x = b[0] - (b[3] - b[1]); x < b[2]; x += 9) { g.moveTo(x, b[3]); g.lineTo(x + (b[3] - b[1]), b[1]); }
      g.stroke();
    }
    g.restore();
    const lit = clamp((o.reach - s.cx) / 220 + 0.5, 0, 1), rim = g.createLinearGradient(b[0], b[1], b[0] + (b[2] - b[0]) * 0.8, b[3]), k = unread ? 0.4 : 1;
    rim.addColorStop(0, css(lit > 0.5 ? o.light : "--lx-land-2", (lit > 0.5 ? 0.95 : 0.62) * k)); rim.addColorStop(0.3, css("--lx-land-2", 0.3 * k)); rim.addColorStop(1, css("--lx-land-2", 0.07 * k));
    g.lineWidth = 1; g.strokeStyle = rim; g.stroke(p);
    if (o.on === s.id) { g.lineWidth = 1.6; g.strokeStyle = css("--lx-white", 0.92); g.stroke(p); }
    else if (o.dim) { g.fillStyle = css("--lx-sky-0", 0.46); g.fill(p); }
    return p;
  }

  function seat(E, b, cx, cy, w, h2, pad) {
    const ok = (x, y) => holds(E, x - w / 2, y - h2 / 2, pad) && holds(E, x + w / 2, y - h2 / 2, pad) && holds(E, x - w / 2, y + h2 / 2, pad) && holds(E, x + w / 2, y + h2 / 2, pad);
    if (ok(cx, cy)) return [cx, cy];
    const dx = (b[2] - b[0]) / 14, dy = (b[3] - b[1]) / 14, tries = [];
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) if (i || j) tries.push([cx + i * dx, cy + j * dy, i * i + j * j]);
    tries.sort((a, c) => a[2] - c[2]);
    for (const [x, y] of tries) if (ok(x, y)) return [x, y];
    return null;
  }
  function room(g, P, E, sets, pad = 7) {
    const b = boxOf(P), [cx, cy] = centreOf(P);
    for (const lines of sets) {
      let w = 0, tall = 0;
      for (const l of lines) { g.font = LUX.font(l.px, l.w || 400); w = Math.max(w, g.measureText(l.s).width); tall += l.px * (l.lh || 1.24); }
      const at = seat(E, b, cx, cy, w, tall, lines.length > 1 ? pad : Math.min(pad, 3));
      if (at) return { lines, at, tall };
    }
    return null;
  }
  function write(g, P, E, sets, pad) {
    const got = room(g, P, E, sets, pad);
    if (!got) return false;
    let y = got.at[1] - got.tall / 2;
    for (const l of got.lines) { const hh = l.px * (l.lh || 1.24); LUX.text(g, l.s, got.at[0], y + hh / 2 + l.px * 0.35, { px: l.px, w: l.w, a: "center", c: l.c || "--label-1", k: l.k }); y += hh; }
    return true;
  }
  const pctOf = (v) => (v < 0.01 ? "<1%" : F.pct(v, 0));
  const amount = (measure, v) => (measure === "volume" ? F.num(v) : F.money(v));
  const figure = (measure, s) => (measure === "lean" ? F.money(s.lean < 0 ? -s.v : s.v, true) : amount(measure, s.v));
  function classSets(s, measure, extra) {
    const fig = figure(measure, s), share = pctOf(s.share), more = extra ? extra : share + " of the total";
    const n = (px, w, c, lh) => ({ s: s.label, px, w, c, lh }), f = (px, w, c) => ({ s: fig, px, w, c, lh: 1.12 });
    return [
      [n(15, 600, "--label-1", 1.5), f(44, 500), { s: extra ? share + MID + more : more, px: 12, k: 0.86, lh: 1.7 }],
      [n(15, 600, "--label-1", 1.4), f(28, 500), { s: extra ? share + MID + more : more, px: 12, k: 0.86, lh: 1.6 }],
      [n(13, 600), f(20, 500), { s: share, px: 11, k: 0.86, lh: 1.5 }],
      [n(12, 600), { s: fig + MID + share, px: 11, k: 0.86, lh: 1.4 }],
      [n(12, 600), { s: fig, px: 11, k: 0.86, lh: 1.3 }],
      [n(11, 500)],
    ];
  }
  const nameSets = (p, measure) => {
    const fig = amount(measure, p.v), l = isNum(p.lean) && Math.abs(p.lean) >= 0.2 ? F.pct(p.lean, 0, true) : "";
    const n = (px, w) => ({ s: p.name, px, w }), f = (px) => ({ s: fig, px, k: 0.86 }), out = [];
    if (l) out.push([n(20, 600), f(13), { s: l, px: 13, w: 500 }], [n(13, 600), f(11), { s: l, px: 11, w: 500 }]);
    out.push([n(20, 600), f(13)], [n(15, 600), f(12)], [n(12, 600), f(11)], [n(11, 500)]);
    return out;
  };
  const restSets = (s, p, measure) => classSets(s, measure, F.num(p.more) + " more names").slice(0, 5);
  const headSets = (s, p, measure) => {
    const all = s.label + " " + figure(measure, s), head = (str, px) => ({ s: str, px, w: 500, k: 0.86, lh: 1.8 });
    return nameSets(p, measure).filter((set) => set.length > 1).flatMap((set) => [[head(all + MID + pctOf(s.share), 12), ...set], [head(all, 11), ...set]]).concat([[head(s.label, 11), { s: p.name, px: 12, w: 600 }]]);
  };
  const moreSets = (p, measure) => {
    const n = F.num(p.more), f = (px) => ({ s: amount(measure, p.v), px, k: 0.8 }), t = (str, px) => ({ s: str, px, w: 500, k: 0.86 });
    return [[t(n + " more names", 13), f(12)], [t(n + " more", 12), f(11)], [t(n + " more", 11)]];
  };
  function name(g, s, measure) {
    const big = s.cut.reduce((a, p) => (areaOf(p.poly) > areaOf(a.poly) ? p : a)), own = big.name === s.label;
    s.host = own ? null : big;
    s.plates = own || room(g, big.poly, big.edge, big.name ? headSets(s, big, measure) : restSets(s, big, measure)) ? s.cut : [];
  }
  function labels(g, s, measure) {
    if (s.group === "rest") { write(g, s.poly, s.edge, [[{ s: s.label, px: 13, w: 500, c: "--label-2" }, { s: amount(measure, s.v), px: 20, w: 500, c: "--label-2" }, { s: pctOf(s.share) + MID + "names in no class", px: 11, lh: 1.5, c: "--label-3" }], ...classSets(s, measure, "").slice(2)]); return; }
    if (!s.plates.length) { write(g, s.poly, s.edge, classSets(s, measure, s.lead ? s.lead.t + " " + F.money(s.lead.net, true) : s.many > 1 ? F.num(s.many) + " names" : "")); return; }
    for (const p of s.plates) {
      if (p === s.host) write(g, p.poly, p.edge, p.name ? headSets(s, p, measure) : restSets(s, p, measure));
      else write(g, p.poly, p.edge, p.name ? nameSets(p, measure) : moreSets(p, measure), 5);
    }
  }

  function water(g, W, H, o) {
    const q = g.createLinearGradient(0, 0, W, 0), at = clamp(o.reach / W, 0, 1);
    q.addColorStop(0, heat(o.light, 0.3, 0.5)); q.addColorStop(clamp(at * 0.55, 0.001, 0.997), heat(o.light, 0, 0.42)); q.addColorStop(clamp(at * 0.9, 0.002, 0.998), css(o.light + "-deep", 0.34)); q.addColorStop(clamp(at + 0.14, 0.003, 0.999), css(o.light + "-deep", 0.05)); q.addColorStop(1, css("--lx-ice", 0.05));
    g.fillStyle = css("--lx-sky-0", 0.5); g.fillRect(0, 0, W, H);
    g.fillStyle = q; g.fillRect(0, 0, W, H);
  }
  function lightOf(el) {
    const style = document.body.style, reach = parseFloat(style.getPropertyValue("--wx-reach")) || 50, down = parseFloat(style.getPropertyValue("--wx-down")) || 0, up = parseFloat(style.getPropertyValue("--wx-up")) || 0;
    return { reach: reach / 100 * window.innerWidth - (el ? el.getBoundingClientRect().left : 0), light: down > 50 ? "--lx-ember" : up > 50 ? "--lx-jade" : "--lx-ice" };
  }

  function paint(canvas, g, SC, o = {}) {
    const { W, H } = SC, k = canvas.width / W, L = lightOf(canvas), on = o.sel || o.hover || null;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    water(g, W, H, L);
    const order = SC.tiles.slice().sort((a, b) => a.cy - b.cy), type = !document.fonts || document.fonts.status === "loaded" ? "own" : "stand-in";
    if (SC.type !== type) { SC.type = type; for (const s of order) if (s.cut.length) name(g, s, SC.measure); }
    for (const s of order) ice(g, s, { ...L, W, H, on, dim: Boolean(o.sel) && o.sel !== s.id });
    for (const s of order) if (!s.small) labels(g, s, SC.measure);
  }

  function lens(canvas, SC, o = {}) {
    const D = canvas.clientWidth, k = Math.min(2, window.devicePixelRatio || 1), g = canvas.getContext("2d"), R = D / 2 - 3, c = D / 2, items = SC.small;
    canvas.width = canvas.height = Math.round(D * k);
    g.setTransform(k, 0, 0, k, 0, 0);
    if (!items.length) return null;
    if (!SC.loupe || SC.loupe.D !== D) {
      const ring = Array.from({ length: 48 }, (_, i) => [c + Math.cos(i / 48 * TAU) * R, c + Math.sin(i / 48 * TAU) * R]);
      const cut = pack(ring, items.map((s) => s.v), items.map((s) => { const p = SC.before && SC.before.get("lens " + s.id); return p ? [p[0] * D, p[1] * D] : null; }));
      items.forEach((s, i) => { if (cut[i].length > 2) { const q = centreOf(cut[i]); SC.seats.set("lens " + s.id, [q[0] / D, q[1] / D]); } });
      SC.loupe = { D, cells: cut };
    }
    const cells = SC.loupe.cells, sum = items.reduce((a, s) => a + s.v, 0);
    const disc = new Path2D(); disc.arc(c, c, R, 0, TAU);
    g.save(); g.clip(disc);
    g.fillStyle = css("--lx-sky-0", 0.86); g.fillRect(0, 0, D, D);
    const L = { reach: -1e4, light: "--lx-ice" };
    const tiles = items.map((s, i) => { const P = cells[i].length > 2 ? tidy(inset(cells[i], 1.6), 3) : []; if (P.length < 3) return null; const [cx, cy] = centreOf(P); return { ...s, poly: P, edge: edges(P), box: boxOf(P), cx, cy, r: clamp(Math.sqrt(areaOf(P)) * 0.16, 2, 10), plates: [] }; }).filter(Boolean);
    for (const s of tiles) ice(g, s, { ...L, W: D, H: D, on: o.hover, dim: false });
    for (const s of tiles) write(g, s.poly, s.edge, classSets(s, SC.measure, "").slice(4), 3);
    const edge = g.createRadialGradient(c, c, R * 0.72, c, c, R);
    edge.addColorStop(0, css("--lx-sky-0", 0)); edge.addColorStop(0.8, css("--lx-sky-0", 0.24)); edge.addColorStop(1, css("--lx-sky-0", 0.72));
    g.fillStyle = edge; g.fillRect(0, 0, D, D);
    g.restore();
    const rim = g.createLinearGradient(c - R, c - R, c + R, c + R);
    rim.addColorStop(0, css("--lx-white", 0.9)); rim.addColorStop(0.35, css("--lx-land-2", 0.34)); rim.addColorStop(0.7, css("--lx-land-2", 0.12)); rim.addColorStop(1, css("--lx-land-2", 0.5));
    g.lineWidth = 2; g.strokeStyle = rim; g.stroke(disc);
    g.lineWidth = 1; g.strokeStyle = css("--lx-land-2", 0.16); g.beginPath(); g.arc(c, c, R - 4, 0, TAU); g.stroke();
    g.lineCap = "round"; g.lineWidth = 1.4; g.strokeStyle = css("--lx-white", 0.34); g.beginPath(); g.arc(c, c, R - 6, Math.PI * 1.08, Math.PI * 1.3); g.stroke();
    return { times: (Math.PI * R * R / sum) / SC.per, at: (x, y) => tiles.find((s) => holds(s.edge, x, y, 0)) || null, sum, most: items[0].share, drawn: tiles.length };
  }

  function sided(M, n) {
    const rows = new Map();
    for (const t of M.tiles) for (const r of namesOf(t, "premium").rows) if (isNum(r.net) && r.net && !rows.has(r.t)) rows.set(r.t, { t: r.t, net: r.net, prem: r.prem, lean: leanOf(r.net, r.sided) });
    if (M.basis === "session") for (const t of M.tiles) if (t.sess) for (const x of t.sess.tickers) if (x.r && isNum(x.net) && x.net && !rows.has(x.t)) rows.set(x.t, { t: x.t, net: x.net, prem: x.prem, lean: leanOf(x.net, x.gross) });
    const all = [...rows.values()].sort((a, b) => b.net - a.net);
    return { up: all.filter((r) => r.net > 0).slice(0, Math.ceil(n / 2)), down: all.filter((r) => r.net < 0).slice(-Math.floor(n / 2)) };
  }

  function side(host, SC, M, o) {
    const wrap = h("div", { class: "fo-side" }), room = host.clientHeight || 560, D = Math.min(host.clientWidth || 252, room > 900 ? 300 : 226), withLens = SC.small.length > 1 && room >= 470, free = room - 92 - 30 - (withLens ? D + 60 : 0), n = clamp(Math.floor((free + 6) / 24), 4, 40);
    const own = o.sel ? namesOf(o.sel, "premium").rows.filter((r) => isNum(r.net)).slice(0, n).map((r) => ({ t: r.t, net: r.net, prem: r.prem, lean: leanOf(r.net, r.sided) })) : null;
    const { up, down } = own ? { up: own, down: [] } : sided(M, n), most = Math.max(1, ...up.concat(down).map((r) => Math.abs(r.net)));
    const row = (r) => h("a", { class: "fo-row", href: "/flows/ticker/?t=" + encodeURIComponent(r.t), "data-tone": r.net > 0 ? "up" : "down", title: r.t + ": net " + F.money(r.net, true) + " of " + F.money(r.prem) + ", " + (r.lean === null ? "no side read" : F.pct(r.lean, 0, true) + " of the premium with a side") },
      h("b", null, r.t), h("span", { class: "fo-bar" }, h("i", { style: { width: (Math.abs(r.net) / most * 50).toFixed(1) + "%", [r.net > 0 ? "left" : "right"]: "50%" } })), h("span", { class: "fo-v" }, F.money(r.net, true)));
    const read = h("div", { class: "fo-read" });
    const head = own ? h("h3", { class: "fo-h" }, own.length ? "Largest names" : "No name inside is read", h("button", { type: "button", class: "mk-fl-x", onclick: () => o.pick(o.sel) }, "All classes"))
      : h("h3", { class: "fo-h" }, "Largest net premium", h("span", null, "by name"));
    wrap.append(read, head, h("div", { class: "fo-list" }, up.map(row), down.map(row)));
    let pickLens = null;
    if (withLens) {
      const cv = h("canvas", { class: "fo-lens", role: "img", style: { width: D + "px", height: D + "px" } }), cap = h("p", { class: "fo-cap" });
      wrap.append(h("div", { class: "fo-loupe" }, cv, cap));
      host.replaceChildren(wrap);
      const draw = (id) => lens(cv, SC, { hover: id });
      const got = draw(null);
      if (got) {
        cap.textContent = "Classes under " + amount(SC.measure, SC.limit) + (SC.measure === "volume" ? " contracts" : "") + ", drawn " + Math.round(got.times) + " times larger" + (got.drawn < SC.small.length ? "; " + (SC.small.length - got.drawn) + " more in the table" : "");
        cv.setAttribute("aria-label", "The " + SC.small.length + " smallest classes, drawn " + Math.round(got.times) + " times larger than the field: " + SC.small.slice(0, 6).map((s) => s.label + " " + figure(SC.measure, s)).join(", "));
        let last = null;
        pickLens = (ev) => { const r = cv.getBoundingClientRect(), s = got.at(ev.clientX - r.left, ev.clientY - r.top); const id = s ? s.id : null; if (id === last) return; last = id; draw(id); o.hover(s ? s.t : null); };
        cv.addEventListener("pointermove", pickLens);
        cv.addEventListener("pointerleave", () => { if (last) { last = null; draw(null); o.hover(null); } });
        cv.addEventListener("click", (ev) => { const r = cv.getBoundingClientRect(), s = got.at(ev.clientX - r.left, ev.clientY - r.top); if (s) o.pick(s.t); });
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (cv.isConnected) draw(last); });
      }
    } else host.replaceChildren(wrap);
    return read;
  }

  function readout(el, M, SC, t, plate, o) {
    if (!el) return;
    const bar = (k, v, tn) => h("span", { class: "fo-kv", "data-tone": tn || null }, h("span", null, k), h("b", null, v));
    if (!t) {
      const names = M.sweep && M.sweep.total ? M.sweep.total.n : null;
      el.replaceChildren(h("span", { class: "fo-k" }, SC.measure === "lean" ? "Net leans, signs ignored" : (M.basis === "session" ? "All option " : "All flagged ") + (SC.measure === "volume" ? "contracts" : "premium")), h("b", { class: "fo-f" }, amount(SC.measure, SC.total)),
        h("p", { class: "fo-kvs" }, names ? bar("Names", F.num(names)) : bar("Windows", F.num(M.count)), bar("Classes", String(SC.count)), o && o.stamp ? bar("Read", o.stamp) : null));
      return;
    }
    const at = plate && plate.name ? plate : null, s = SC.tiles.concat(SC.small).find((q) => q.id === t.id), lean = at ? at.lean : t.lean ? t.lean.ratio : null, cover = !at && t.lean && isNum(t.lean.cover) ? t.lean.cover : null;
    el.replaceChildren(h("span", { class: "fo-k" }, at ? at.name + MID + t.label : t.label + (t.sub && t.sub !== t.label ? MID + t.sub : "")), h("b", { class: "fo-f" }, at || s ? figure(SC.measure, at || s) : DASH),
      h("p", { class: "fo-kvs" }, bar("Share", s ? (at ? F.pct(at.v / SC.total, 1) : F.pct(s.share, 1)) : DASH), bar("Net lean", lean === null ? DASH : F.pct(lean, 1, true), lean === null ? null : lean > 0 ? "up" : "down"), cover !== null ? bar("Sided", F.pct(cover, 0)) : null));
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { floes: Object.freeze({ layout, paint, side, readout, lens, pack, areaOf }) }));
})();
