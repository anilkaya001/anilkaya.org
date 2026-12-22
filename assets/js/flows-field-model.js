(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.fieldModel) return;
  const F = UI.F;
  const real = (v) => typeof v === "number" && Number.isFinite(v);
  const list = (v) => (Array.isArray(v) ? v : []);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => a + (b - a) * t;
  const soft = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const absent = (n) => new Float64Array(n).fill(NaN);

  const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const DIGIT_AT = new Map([...DIGITS].map((c, i) => [c, i]));
  const KEEP = 5;
  const HUB_NAMES = Object.freeze(["SPX", "SPXW", "XSP", "NDX", "NDXP", "RUT", "RUTW", "MRUT", "DJX", "VIX", "VIXW", "SPY", "QQQ", "IWM", "DIA"]);
  const HUB_FUNDS = Object.freeze(["SPY", "QQQ", "IWM"]);

  function unpackInts(text, width) {
    if (typeof text !== "string" || text.length % width) return null;
    const out = new Array(text.length / width);
    for (let i = 0; i < out.length; i++) {
      let v = 0;
      for (let k = 0; k < width; k++) {
        const d = DIGIT_AT.get(text[i * width + k]);
        if (d === undefined) return null;
        v = v * 64 + d;
      }
      out[i] = v;
    }
    return out;
  }

  function unpackPairs(text, n) {
    if (typeof text !== "string") return null;
    const out = [];
    let p = 0;
    for (let i = 0; i < n; i++) {
      const c = DIGIT_AT.get(text[p++]);
      if (c === undefined) return null;
      const own = unpackInts(text.slice(p, p + c * 3), 3);
      if (own === null || own.length !== c) return null;
      p += c * 3;
      for (const v of own) out.push([i, Math.floor(v / 101), (v % 101) / 100]);
    }
    return p === text.length ? out : null;
  }

  function decode(p) {
    if (!p || typeof p !== "object" || p.v !== 1 || p.status !== "ok" || !Array.isArray(p.t) || !p.t.length || !p.shapes) return null;
    const n = p.t.length, spots = {};
    if ([p.s, p.g, p.r, p.bm, p.r2].some((c) => !Array.isArray(c) || c.length !== n)) return null;
    for (const name of ["wide", "tall"]) {
      const flat = unpackInts(p[name], 2), half = p.shapes[name];
      if (flat === null || flat.length !== n * 2 || !Array.isArray(half) || !(half[0] > 0) || !(half[1] > 0)) return null;
      const x = new Float64Array(n), y = new Float64Array(n);
      for (let i = 0; i < n; i++) { x[i] = (flat[i * 2] - 2048) / p.unit; y[i] = (flat[i * 2 + 1] - 2048) / p.unit; }
      spots[name] = { x, y, A: half[0], B: half[1] };
    }
    const pairs = unpackPairs(p.pairs, n);
    if (pairs === null) return null;
    const own = Array.from({ length: n }, () => []);
    for (const [a, b, r] of pairs) { if (b >= n) return null; own[a].push([b, r]); own[b].push([a, r]); }
    const at = new Map(p.t.map((t, i) => [t, i]));
    const members = list(p.groups).map(() => []);
    p.g.forEach((g, i) => { if (members[g]) members[g].push(i); });
    return {
      n, t: p.t, at, sec: p.s, group: p.g, r: Float64Array.from(p.r, (v) => v / 10), bm: p.bm, r2: p.r2,
      sectors: list(p.sectors), groups: list(p.groups).map((g, k) => ({ ...g, m: members[k] })), pairs,
      partners: own.map((l) => l.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, KEEP)),
      wide: spots.wide, tall: spots.tall, hub: p.hub, size: p.size, truth: p.truth, basis: p.basis, day: p.sessionDate, from: p.from,
    };
  }

  const LENSES = Object.freeze([
    { id: "move", label: "Move", kind: "sign", lo: -3, hi: 3, unit: "typical days", tiny: "typical days", key: "Move, in typical days", say: (v) => F.signed(v, 1), end: (v) => F.signed(v, 0) },
    { id: "flow", label: "Flow", kind: "sign", lo: -0.5, hi: 0.5, unit: "net share of option premium", tiny: "net share", key: "Net share of option premium", say: (v) => F.pct(v, 0, true), end: (v) => F.pct(v, 0, true) },
    { id: "vol", label: "Volatility", kind: "ice", lo: 0, hi: 100, unit: "percentile of the past year", tiny: "percentile", key: "Implied volatility, percentile of its year", say: (v) => F.int(v), end: (v) => F.int(v) },
    { id: "premium", label: "Premium", kind: "rich", lo: -30, hi: 30, unit: "points, implied less realised", tiny: "points", key: "Implied less realised, points", say: (v) => F.signed(v, 0), end: (v) => F.signed(v, 0) },
    { id: "dealers", label: "Dealers", kind: "gamma", lo: -0.05, hi: 0.05, unit: "dealer gamma to daily volume", tiny: "of volume", key: "Dealer gamma to daily volume", say: (v) => F.pct(v, 1, true), end: (v) => F.pct(v, 0, true) },
    { id: "reports", label: "Reports", kind: "ice", lo: 42, hi: 0, unit: "sessions to the next report", tiny: "sessions", key: "Sessions to the next report", say: (v) => F.int(v), end: (v) => F.int(v) },
  ].map(Object.freeze));
  const lensOf = (id) => LENSES.find((l) => l.id === id) || LENSES[0];
  const signedKind = (lens) => lens.kind !== "ice";

  function strengthOf(lens, v) {
    if (!real(v)) return NaN;
    return signedKind(lens) ? clamp(v / lens.hi, -1, 1) : clamp((v - lens.lo) / (lens.hi - lens.lo), 0, 1);
  }

  const glowOf = (lens, p) => (!real(p) ? 0 : signedKind(lens) ? Math.abs(p) ** 0.8 : p ** 1.4);

  function columns(field, uni) {
    const n = field.n, u = uni && uni.status === "ok" && Array.isArray(uni.t) ? uni : null;
    const row = u ? new Map(u.t.map((t, i) => [t, i])) : new Map();
    const col = (key) => {
      const out = absent(n), c = u && u.cols ? u.cols[key] : null, scale = u && u.units && Array.isArray(u.units[key]) ? u.units[key][1] : null;
      if (!Array.isArray(c) || !(scale > 0)) return out;
      for (let i = 0; i < n; i++) { const j = row.get(field.t[i]), v = j === undefined ? null : c[j]; if (real(v)) out[i] = v / scale; }
      return out;
    };
    const px = col("px"), chg = col("chg"), sig = col("sig"), cap = col("mcap"), vrp = col("vrp");
    return {
      day: u ? u.sessionDate : null, hz: u && Number.isInteger(u.hz) ? u.hz : null, ahead: u ? list(u.ahead) : [],
      px, chg, sig, cap, ivp: col("ivp"), vrp: vrp.map((v) => v * 100), tilt: col("tilt"), gex: col("gexAdv"), ed: col("ed"), rd: col("rd"), iv: col("iv30"),
    };
  }

  function liveRows(field, strips) {
    const n = field.n, out = { n: 0, day: null, readAt: null, on: new Uint8Array(n), px: absent(n), prev: absent(n), chg: absent(n), net: absent(n), prem: absent(n), hub: {} };
    if (!strips || strips.status !== "ok" || !strips.rows || !Array.isArray(strips.fields)) return out;
    const ix = (k) => strips.fields.indexOf(k), at = { px: ix("px"), prev: ix("prev"), chg: ix("chg"), net: ix("net"), cp: ix("cp"), pp: ix("pp") };
    const take = (row, k) => (at[k] >= 0 && real(row[at[k]]) ? row[at[k]] : NaN);
    out.day = strips.session || null;
    out.readAt = strips.fresh && strips.fresh.readAt ? strips.fresh.readAt : null;
    for (const [t, row] of Object.entries(strips.rows)) {
      if (!Array.isArray(row)) continue;
      const px = take(row, "px"), prev = take(row, "prev"), stated = take(row, "chg"), chg = real(stated) ? stated : px > 0 && prev > 0 ? px / prev - 1 : NaN;
      const cp = take(row, "cp"), pp = take(row, "pp"), prem = cp >= 0 && pp >= 0 ? cp + pp : NaN, net = take(row, "net");
      if (HUB_FUNDS.includes(t)) out.hub[t] = { px, prev, chg };
      const i = field.at.get(t);
      if (i === undefined || !(px > 0)) continue;
      out.on[i] = 1;
      out.n++;
      out.px[i] = px; out.prev[i] = prev; out.chg[i] = chg; out.net[i] = net; out.prem[i] = prem;
    }
    return out;
  }

  function measures(cols, live) {
    const n = cols.px.length, use = live.n > 0 && live.day !== null && (cols.day === null || live.day >= cols.day);
    const fresh = use && live.day !== cols.day, on = new Uint8Array(n), px = cols.px.slice(), chg = cols.chg.slice(), move = absent(n), flow = cols.tilt.slice(), prem = absent(n);
    const j = fresh ? F.elapsed(cols.day, cols.ahead, live.day) : 0, rep = absent(n);
    for (let i = 0; i < n; i++) {
      if (use && live.on[i]) {
        on[i] = 1;
        px[i] = live.px[i];
        if (real(live.chg[i])) chg[i] = live.chg[i];
        prem[i] = live.prem[i];
        if (live.prem[i] > 0 && real(live.net[i])) flow[i] = clamp(live.net[i] / live.prem[i], -1, 1);
      }
      if (cols.sig[i] > 0 && chg[i] > -1) move[i] = Math.log(1 + chg[i]) / cols.sig[i];
      if (real(cols.ed[i]) && j !== null && cols.ed[i] - j >= 0) rep[i] = cols.ed[i] - j;
    }
    return { n, day: use ? live.day : cols.day, night: cols.day, fresh, liveN: use ? live.n : 0, readAt: use ? live.readAt : null, on, px, chg, sig: cols.sig, cap: cols.cap, iv: cols.iv, hz: cols.hz, prem, net: live.net, move, flow, vol: cols.ivp, premium: cols.vrp, dealers: cols.gex, reports: rep };
  }

  function ranked(values) {
    const s = Float64Array.from(values.filter((v) => real(v))).sort();
    return (v) => {
      if (!real(v) || !s.length) return null;
      let lo = 0, hi = s.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid] <= v) lo = mid + 1; else hi = mid; }
      return lo / s.length;
    };
  }

  function middle(values) {
    const s = values.filter((v) => real(v)).sort((a, b) => a - b);
    return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null;
  }

  const LIVE_LENS = Object.freeze({ move: true, flow: true });
  const heldFor = (lens, m, i) => m.fresh && LIVE_LENS[lens.id] === true && !m.on[i];

  const WINDOWS_HELD = 180;
  function windowsOf(field, payload) {
    const day = payload && typeof payload.sessionDate === "string" ? payload.sessionDate : payload && typeof payload.session === "string" ? payload.session : null;
    const out = { day, rows: [], seen: payload && real(payload.seen) ? payload.seen : null, readAt: payload && payload.readAt ? payload.readAt : null, cap: payload && payload.cap > 0 ? payload.cap : WINDOWS_HELD, floor: null, full: false, off: [], dropped: 0 };
    if (!day || !payload || !Array.isArray(payload.rows)) return out;
    const kept = new Map();
    for (const r of payload.rows) {
      const split = F.askSplit(r), m = r ? F.axis(r.spanStart, day) : null, call = r && String(r.cp || "").toUpperCase().startsWith("C"), put = r && String(r.cp || "").toUpperCase().startsWith("P");
      if (!split || m === null || typeof r.t !== "string" || !(call || put)) { out.dropped++; continue; }
      const key = [r.oc || r.t + r.cp + r.k + r.exp, r.spanStart].join("|"), prev = kept.get(key), prem = split.ask + split.bid + split.none;
      if (prev && prev.p >= prem) continue;
      const i = field.at.get(r.t), hub = i === undefined && HUB_NAMES.includes(r.t);
      kept.set(key, {
        key, t: r.t, i: i === undefined ? -1 : i, hub, m: F.axis(r.spanStart, day) + (Date.parse(r.spanStart) % 60000) / 60000, p: prem,
        up: call ? split.ask : split.bid, dn: call ? split.bid : split.ask, cp: call ? "C" : "P", k: real(r.k) ? r.k : null, exp: typeof r.exp === "string" ? r.exp : null,
      });
    }
    out.full = kept.size >= out.cap || payload.shed > 0;
    out.rows = [...kept.values()].sort((a, b) => b.p - a.p || (a.key < b.key ? -1 : 1)).slice(0, out.cap).sort((a, b) => a.m - b.m || (a.key < b.key ? -1 : 1));
    out.floor = out.rows.length ? out.rows.reduce((a, r) => Math.min(a, r.p), Infinity) : null;
    out.off = [...new Set(out.rows.filter((r) => r.i < 0 && !r.hub).map((r) => r.t))].sort();
    return out;
  }

  function withSent(lead, sent, day) {
    const own = sent.filter((r) => r && typeof r.spanStart === "string"), last = own.reduce((a, r) => { const d = F.etDay(r.spanStart); return d && d > a ? d : a; }, ""), stored = lead && typeof lead === "object" ? lead.sessionDate || lead.session || null : null;
    if (!own.length || !last) return lead;
    const at = stored && stored >= last ? stored : last, rows = own.filter((r) => F.etDay(r.spanStart) === at);
    if (day && at < day) return lead;
    return stored === at ? { ...lead, rows: list(lead.rows).concat(rows) } : { sessionDate: at, rows, readAt: null };
  }

  const LEAN = 0.65;
  function leanOf(r) {
    const sided = r.up + r.dn;
    if (!(sided > 0) || sided < r.p * 0.5) return 0;
    return r.up / sided >= LEAN ? 1 : r.dn / sided >= LEAN ? -1 : 0;
  }

  function sessionOf(day, windows, series, readAt, length = 390) {
    const open = F.open(day);
    if (open === null) return null;
    const reads = [], use = series && series.session === day && Array.isArray(series.t) && series.base && series.cols && series.cols.px ? series : null;
    if (use) use.t.forEach((t, k) => { const m = F.axis(t, day); if (m !== null) reads.push({ m, k }); });
    const rows = windows && windows.day === day ? windows.rows : [], close = open + length;
    const last = readAt && F.etDay(readAt) === day ? F.axis(readAt, day) : null;
    const end = clamp(Math.max(last === null ? 0 : last, reads.length ? reads[reads.length - 1].m : 0, rows.length ? rows[rows.length - 1].m : 0), open, close);
    const n = rows.length, up = new Float64Array(n + 1), dn = new Float64Array(n + 1), all = new Float64Array(n + 1);
    rows.forEach((r, i) => { up[i + 1] = up[i] + r.up; dn[i + 1] = dn[i] + r.dn; all[i + 1] = all[i] + r.p; });
    const step = 5, bins = Array.from({ length: Math.ceil((close - open) / step) }, () => ({ up: 0, dn: 0, no: 0, n: 0 }));
    for (const r of rows) {
      const b = bins[clamp(Math.floor((r.m - open) / step), 0, bins.length - 1)];
      b.up += r.up; b.dn += r.dn; b.no += Math.max(0, r.p - r.up - r.dn); b.n++;
    }
    return { day, open, close, end, reads, series: use, rows, up, dn, all, bins, step };
  }

  function upTo(session, m) {
    let lo = 0, hi = session.rows.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (session.rows[mid].m <= m) lo = mid + 1; else hi = mid; }
    return lo;
  }

  function readAtMinute(session, m) {
    let k = -1;
    for (const r of session.reads) if (r.m <= m) k = r.k;
    return k;
  }

  function tally(session, m) {
    const k = upTo(session, m), up = session.up[k], dn = session.dn[k];
    return { n: k, all: session.all[k], up, dn, lean: up + dn > 0 ? up / (up + dn) : null };
  }

  function replayAt(field, m, session, minute, since) {
    const n = field.n, k = readAtMinute(session, minute), s = session.series, move = absent(n), chg = absent(n), px = absent(n), flow = absent(n), on = new Uint8Array(n), hub = {};
    const scale = s && s.scale ? s.scale : {}, first = session.reads.length ? session.reads[0].k : -1;
    const priceAt = (t, q) => { const base = s && s.base[t], c = s && s.cols.px[t]; return q >= 0 && base > 0 && Array.isArray(c) && real(c[q]) ? base + c[q] * (scale.px || 0) : NaN; };
    for (let i = 0; i < n; i++) {
      if (!m.on[i]) continue;
      on[i] = 1;
      const t = field.t[i], now = priceAt(t, k), from = since === "close" ? m.px[i] / (1 + m.chg[i]) : priceAt(t, first);
      px[i] = now;
      if (now > 0 && from > 0) { chg[i] = now / from - 1; if (m.sig[i] > 0) move[i] = Math.log(now / from) / m.sig[i]; }
      const net = s && s.cols.net && s.cols.net[t];
      if (k >= 0 && Array.isArray(net) && real(net[k]) && m.prem[i] > 0) flow[i] = clamp(net[k] * (scale.net || 0) / m.prem[i], -1, 1);
    }
    for (const t of HUB_FUNDS) { const now = priceAt(t, k), from = priceAt(t, first); if (now > 0 && from > 0) hub[t] = { px: now, chg: now / from - 1 }; }
    return { k, on, px, chg, move, flow, hub };
  }

  const FLARE_MIN = 26, EMBER_MIN = 70;
  function flaresAt(session, minute) {
    const out = [];
    for (let k = upTo(session, minute) - 1; k >= 0 && minute - session.rows[k].m < FLARE_MIN; k--) out.push({ r: session.rows[k], age: (minute - session.rows[k].m) / FLARE_MIN });
    return out;
  }

  function embersAt(field, session, minute) {
    const n = field.n, sum = new Float64Array(n + 1), up = new Float64Array(n + 1), dn = new Float64Array(n + 1), last = new Float64Array(n + 1).fill(-Infinity), stop = upTo(session, minute);
    for (let k = 0; k < stop; k++) {
      const r = session.rows[k], i = r.i >= 0 ? r.i : r.hub ? n : -1;
      if (i < 0) continue;
      sum[i] += r.p; up[i] += r.up; dn[i] += r.dn; last[i] = r.m;
    }
    const out = [];
    for (let i = 0; i <= n; i++) if (sum[i] > 0) out.push({ i, p: sum[i], lean: leanOf({ p: sum[i], up: up[i], dn: dn[i] }), heat: 0.35 + 0.65 * Math.exp(-(minute - last[i]) / EMBER_MIN) });
    return out;
  }

  const FLOW_TOP = 24, FLOW_GAP = 1.4;
  function flowRadii(prem, floor) {
    let top = 0;
    for (const p of prem) if (p > top) top = p;
    return Float64Array.from(prem, (p) => (p > 0 ? Math.max(floor, FLOW_TOP * Math.sqrt(p / top)) : floor));
  }

  function nudge(spot, rad, floor) {
    const n = rad.length, x = Float64Array.from(spot.x), y = Float64Array.from(spot.y), big = [];
    for (let i = 0; i < n; i++) if (rad[i] > floor) big.push(i);
    for (let pass = 0; pass < 90; pass++) {
      let moved = 0;
      for (const i of big) for (let j = 0; j < n; j++) {
        if (j === i || (rad[j] > floor && j < i)) continue;
        const need = rad[i] + rad[j] + FLOW_GAP, dx = x[i] - x[j], dy = y[i] - y[j], d2 = dx * dx + dy * dy;
        if (d2 >= (need - 0.05) * (need - 0.05)) continue;
        const d = Math.sqrt(d2) || 1e-3, ux = d2 > 0 ? dx / d : 1, uy = d2 > 0 ? dy / d : 0, push = need - d, wi = rad[j] / (rad[i] + rad[j]);
        x[i] += ux * push * wi; y[i] += uy * push * wi; x[j] -= ux * push * (1 - wi); y[j] -= uy * push * (1 - wi);
        moved++;
      }
      if (!moved) break;
    }
    return { x, y, A: spot.A, B: spot.B };
  }

  function rare(values, use) {
    const s = [];
    for (let i = 0; i < values.length; i++) if (use(i) && real(values[i])) s.push(Math.abs(values[i]));
    const rank = ranked(s);
    return (v) => (real(v) ? rank(Math.abs(v)) : 0) || 0;
  }

  function hush(spot, glow, reach = 36) {
    const lit = [], out = new Float32Array(glow.length).fill(1);
    for (let i = 0; i < glow.length; i++) if (glow[i] > 0.06) lit.push(i);
    for (const i of lit) {
      let crowd = 0;
      for (const j of lit) {
        if (j === i) continue;
        const dx = spot.x[i] - spot.x[j], dy = spot.y[i] - spot.y[j], d2 = dx * dx + dy * dy;
        if (d2 < reach * reach) { const w = 1 - Math.sqrt(d2) / reach; crowd += glow[j] * w * w; }
      }
      out[i] = 1 / (1 + 0.85 * crowd);
    }
    return out;
  }

  function fitView(spot, W, H, inset) {
    const w = Math.max(40, W - inset.l - inset.r), h = Math.max(40, H - inset.t - inset.b);
    return { s0: Math.min(w / (2 * spot.A), h / (2 * spot.B)), ox: inset.l + w / 2, oy: inset.t + h / 2, W, H, inset };
  }

  const ZOOM_MAX = 26, ZOOM_MIN = 0.72;
  function held(cam, spot) {
    const z = clamp(cam.z, ZOOM_MIN, ZOOM_MAX), slack = z < 1 ? 0.12 : 1.02;
    return { x: clamp(cam.x, -spot.A * slack, spot.A * slack), y: clamp(cam.y, -spot.B * slack, spot.B * slack), z };
  }

  function viewOf(fit, cam) {
    const s = fit.s0 * cam.z;
    return { ...fit, z: cam.z, x: cam.x, y: cam.y, s, k: fit.s0 * Math.sqrt(cam.z), toX: (x) => fit.ox + (x - cam.x) * s, toY: (y) => fit.oy + (y - cam.y) * s, planeX: (px) => cam.x + (px - fit.ox) / s, planeY: (py) => cam.y + (py - fit.oy) / s };
  }

  function flight(a, b, span) {
    const rho = 1.42, w0 = span / a.z, w1 = span / b.z, dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy), r2 = rho * rho;
    if (d < 1e-3 * Math.min(w0, w1)) {
      const S = Math.abs(Math.log(w1 / w0)) / rho;
      return { S, at: (t) => ({ x: a.x + dx * t, y: a.y + dy * t, z: span / (w0 * Math.exp(Math.log(w1 / w0) * t)) }) };
    }
    const b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d * d) / (2 * w0 * r2 * d), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d * d) / (2 * w1 * r2 * d);
    const r0 = Math.log(-b0 + Math.sqrt(b0 * b0 + 1)), r1 = Math.log(-b1 + Math.sqrt(b1 * b1 + 1)), S = (r1 - r0) / rho;
    return {
      S,
      at: (t) => {
        if (t >= 1) return { ...b };
        const s = t * S, u = w0 / r2 * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0)) / d, w = w0 * Math.cosh(r0) / Math.cosh(rho * s + r0);
        return { x: a.x + dx * u, y: a.y + dy * u, z: span / w };
      },
    };
  }

  function pick(view, spot, radii, min, px, py, slop) {
    let best = -1, near = Infinity;
    for (let i = 0; i < radii.length; i++) {
      const dx = view.toX(spot.x[i]) - px, dy = view.toY(spot.y[i]) - py, r = Math.max(min, radii[i] * view.k), d = Math.sqrt(dx * dx + dy * dy) - r;
      if (d < slop && d < near) { near = d; best = i; }
    }
    return best;
  }

  const HEADINGS = Object.freeze({ ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });
  function neighbour(spot, from, key, allowed) {
    const h = HEADINGS[key];
    if (!h) return -1;
    let best = -1, cost = Infinity;
    for (let j = 0; j < spot.x.length; j++) {
      if (j === from || (allowed && !allowed(j))) continue;
      const dx = spot.x[j] - spot.x[from], dy = spot.y[j] - spot.y[from], along = dx * h[0] + dy * h[1], across = Math.abs(dx * h[1] - dy * h[0]);
      if (along <= 0 || across > along * 1.2) continue;
      const c = along + across * 2.2;
      if (c < cost) { cost = c; best = j; }
    }
    return best;
  }

  const WORD_GAP = 11;
  function declutter(items, blocked, W, H, gap = 3, cap = Infinity) {
    const cell = 72, cols = Math.ceil(W / cell) + 2, grid = new Map(), out = [];
    const each = (r, fn) => {
      const x0 = Math.floor(r.x / cell), x1 = Math.floor((r.x + r.w) / cell), y0 = Math.floor(r.y / cell), y1 = Math.floor((r.y + r.h) / cell);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (fn(y * cols + x)) return true;
      return false;
    };
    const put = (r) => each(r, (c) => { const own = grid.get(c); if (own) own.push(r); else grid.set(c, [r]); return false; });
    const near = (r) => ({ x: r.x - WORD_GAP, y: r.y - gap, w: r.w + WORD_GAP * 2, h: r.h + gap * 2 }), touch = (r, o, it) => { const g = o.word && it.soft ? WORD_GAP : gap; return r.x < o.x + o.w + g && o.x < r.x + r.w + g && r.y < o.y + o.h + gap && o.y < r.y + r.h + gap; };
    const hits = (r, it, over) => each(near(r), (c) => (grid.get(c) || []).some((o) => (o.of === undefined || (o.of !== it.key && !over)) && touch(r, o, it)));
    const hidden = (r, it) => {
      const met = new Set();
      each(near(r), (c) => { for (const o of grid.get(c) || []) if (o.of !== undefined && o.of !== it.key && touch(r, o, it)) met.add(o); return false; });
      return [...met].reduce((a, o) => a + (Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x) + gap) * (Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y) + gap), 0);
    };
    for (const b of blocked) put(b);
    const seat = (it, over) => {
      let best = null, least = Infinity;
      for (let q = 0; q < it.at.length; q++) {
        const r = { x: it.at[q][0], y: it.at[q][1], w: it.w, h: it.h };
        if (r.x < 2 || r.y < 2 || r.x + r.w > W - 2 || r.y + r.h > H - 2 || hits(r, it, over)) continue;
        const cost = over ? hidden(r, it) : 0;
        if (cost < least) { least = cost; best = { ...it, ...r, side: q, hid: cost }; }
        if (least === 0) break;
      }
      if (!best) return false;
      put({ x: best.x, y: best.y, w: best.w, h: best.h, word: it.soft === true });
      out.push(best);
      return true;
    };
    let soft = 0;
    for (const it of items) if (!(it.soft && !it.must && soft >= cap) && (seat(it, it.over === true) || (it.must && seat(it, true))) && it.soft) soft++;
    return out;
  }

  function sectorSpots(field, spot, view, sizes, blocked, small) {
    const n = field.n, by = field.sectors.map(() => []), X = new Float64Array(n), Y = new Float64Array(n), R = new Float64Array(n), cell = 56, wide = Math.ceil(view.W / cell) + 1, tall = Math.ceil(view.H / cell) + 1, cells = Array.from({ length: wide * tall }, () => []);
    for (let i = 0; i < n; i++) {
      if (by[field.sec[i]]) by[field.sec[i]].push(i);
      X[i] = view.toX(spot.x[i]); Y[i] = view.toY(spot.y[i]); R[i] = Math.max(1.5, field.r[i] * view.k) + 3;
      cells[clamp(Math.floor(Y[i] / cell), 0, tall - 1) * wide + clamp(Math.floor(X[i] / cell), 0, wide - 1)].push(i);
    }
    const reach = 74 * Math.max(0.75, view.k), span = Math.max(reach, R.reduce((a, r) => Math.max(a, r), 0)), taken = blocked.slice();
    const cost = (x, y, w, h, s) => {
      let c = 0, own = 0, near = 0;
      const mx = x + w / 2, my = y + h / 2;
      for (const b of taken) { const u = Math.min(x + w, b.x + b.w) - Math.max(x, b.x), v = Math.min(y + h, b.y + b.h) - Math.max(y, b.y); if (u > -8 && v > -6) c += 1e5 + Math.max(0, u) * Math.max(0, v); }
      const x0 = clamp(Math.floor((x - span) / cell), 0, wide - 1), x1 = clamp(Math.floor((x + w + span) / cell), 0, wide - 1), y0 = clamp(Math.floor((y - span) / cell), 0, tall - 1), y1 = clamp(Math.floor((y + h + span) / cell), 0, tall - 1);
      for (let q = y0; q <= y1; q++) for (let p = x0; p <= x1; p++) for (const i of cells[q * wide + p]) {
        const dx = Math.max(0, Math.abs(X[i] - mx) - w / 2), dy = Math.max(0, Math.abs(Y[i] - my) - h / 2);
        if (dx < R[i] && dy < R[i]) c += (small ? 3 : 18) + R[i] * 2;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < reach) { const t = (1 - d / reach) * (1 + R[i] / 6); near += t; if (field.sec[i] === s) own += t; }
      }
      return c + (near > 0 ? 190 * (1 - own / near) : 110);
    };
    const order = by.map((own, s) => ({ own, s, price: own.length })).filter((q) => q.own.length);
    for (const q of order) { const xs = q.own.map((i) => X[i]).sort((a, b) => a - b), ys = q.own.map((i) => Y[i]).sort((a, b) => a - b); q.cx = xs[xs.length >> 1]; q.cy = ys[ys.length >> 1]; }
    const seat = ({ s, cx, cy }) => {
      const { w, h } = sizes[s], ox = cx - view.ox, oy = cy - view.oy, away = Math.sqrt(ox * ox + oy * oy) || 1;
      let best = null;
      const attempt = (dx, dy) => {
        const x = cx + dx - w / 2, y = cy + dy - h / 2;
        if (x < 10 || y < 10 || x + w > view.W - 10 || y + h > view.H - 10) return false;
        const far = Math.sqrt(dx * dx + dy * dy), price = far * (small ? 1.9 : 1.1 * Math.min(1, 0.9 / view.k)) - (far ? (dx * ox + dy * oy) / (away * far) * 26 : 0);
        if (best && price >= best.price) return false;
        const total = price + cost(x, y, w, h, s);
        if (best && total >= best.price) return false;
        best = { price: total, x, y, w, h, dx, dy };
        return true;
      };
      for (let ring = 0; ring <= 22; ring += ring < 6 ? 2 : 3) for (let turn = 0; turn < (ring ? 14 : 1); turn++) { const a = turn / 14 * Math.PI * 2; attempt(Math.cos(a) * ring * 13, Math.sin(a) * ring * 11); }
      for (let step = 24; best && step >= 5; step /= 2) for (let go = 0; go < 4; go++) { const { dx, dy } = best; let moved = false; for (let k = 0; k < 8; k++) moved = attempt(dx + Math.round(Math.cos(k * Math.PI / 4)) * step, dy + Math.round(Math.sin(k * Math.PI / 4)) * step * 0.6) || moved; if (!moved) break; }
      return best;
    };
    let least = Infinity, kept = [];
    const tried = new Set();
    for (let sweep = 0; sweep < 5; sweep++) {
      order.sort((a, b) => b.price - a.price || a.s - b.s);
      const turn = order.map((q) => q.s).join();
      if (tried.has(turn)) break;
      tried.add(turn);
      taken.length = blocked.length;
      const own = [];
      let total = 0, worst = 0;
      for (const q of order) { const best = seat(q); q.price = best ? best.price : 1e6; total += q.price; worst = Math.max(worst, q.price); if (best) { taken.push(best); own.push([q.s, best]); } }
      if (total + worst * 2 < least) { least = total + worst * 2; kept = own; }
    }
    return kept.map(([s, b]) => ({ s, x: view.planeX(b.x + b.w / 2), y: view.planeY(b.y + b.h / 2), w: b.w, h: b.h }));
  }

  const linkInk = (r, len) => (0.1 + 0.3 * r * r) * (0.15 + 0.85 / (1 + (len / 150) * (len / 150)));

  function frameOf(spot, own, trim, lo, hi) {
    const cut = (from) => { const s = own.map((i) => from[i]).sort((a, b) => a - b), k = Math.floor((s.length - 1) * trim); return [s[k], s[s.length - 1 - k]]; };
    if (!own.length) return null;
    const [x0, x1] = cut(spot.x), [y0, y1] = cut(spot.y), room = 1.44;
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: clamp(Math.min(spot.A * room / Math.max(x1 - x0, 1), spot.B * room / Math.max(y1 - y0, 1)), lo, hi) };
  }

  function standouts(lens, values, use, size, count) {
    const own = [], by = lens.hi > lens.lo ? 1 : -1, signed = signedKind(lens);
    for (let i = 0; i < values.length; i++) if (real(values[i]) && use(i) && (!signed || values[i] !== 0)) own.push(i);
    const pick = (list, way) => list.sort((a, b) => (values[b] - values[a]) * way || size[b] - size[a] || a - b).slice(0, count);
    return signed ? [pick(own.filter((i) => values[i] > 0), 1), pick(own.filter((i) => values[i] < 0), -1)] : [pick(own, by)];
  }

  function within(view, spot, box, radii = null) {
    const out = [];
    for (let i = 0; i < spot.x.length; i++) { const x = view.toX(spot.x[i]), y = view.toY(spot.y[i]), r = radii ? radii[i] * view.k : 0; if (x + r >= box.x && y + r >= box.y && x - r <= box.x + box.w && y - r <= box.y + box.h) out.push(i); }
    return out;
  }

  const RECORD = /^[A-Z][A-Z0-9.-]{0,9}$/;
  function readHash(text) {
    const p = new URLSearchParams(String(text || "").replace(/^#/, "")), num = (k) => { const v = p.get(k); return v !== null && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null; };
    const c = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(p.get("c") || ""), f = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(p.get("f") || ""), s = String(p.get("s") || "").toUpperCase();
    return {
      lens: LENSES.some((l) => l.id === p.get("lens")) ? p.get("lens") : null, z: num("z"), c: c ? [Number(c[1]), Number(c[2])] : null, s: RECORD.test(s) ? s : null,
      m: num("m"), v: p.get("v") === "list" ? "list" : null, f: f && Number(f[1]) < Number(f[2]) ? [Number(f[1]), Number(f[2])] : null, since: p.get("since") === "close" ? "close" : null,
    };
  }

  const short = (v, dp) => { const k = 10 ** dp; return String(Math.round(v * k) / k); };
  function writeHash(o) {
    const out = [];
    if (o.lens && o.lens !== "move") out.push("lens=" + o.lens);
    if (o.v === "list") out.push("v=list");
    if (real(o.z) && (Math.abs(o.z - 1) > 0.005 || (o.c && (Math.abs(o.c[0]) > 0.5 || Math.abs(o.c[1]) > 0.5)))) { out.push("z=" + short(o.z, 2)); if (o.c) out.push("c=" + short(o.c[0], 0) + "," + short(o.c[1], 0)); }
    if (o.s) out.push("s=" + o.s);
    if (real(o.m)) out.push("m=" + short(o.m, 0));
    if (o.f) out.push("f=" + short(o.f[0], 4) + "," + short(o.f[1], 4));
    if (o.since === "close") out.push("since=close");
    return out.length ? "#" + out.join("&") : "";
  }

  function find(field, names, text, limit = 8) {
    const q = String(text || "").trim().toUpperCase();
    if (!q) return [];
    const out = [];
    for (let i = 0; i < field.n; i++) {
      const t = field.t[i], nm = names ? String(names(t) || "").toUpperCase() : "";
      const rank = t === q ? 0 : t.startsWith(q) ? 1 : nm.startsWith(q) ? 2 : nm.includes(" " + q) ? 3 : -1;
      if (rank >= 0) out.push({ i, rank });
    }
    return out.sort((a, b) => a.rank - b.rank || field.r[b.i] - field.r[a.i] || a.i - b.i).slice(0, limit).map((x) => x.i);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, {
    fieldModel: Object.freeze({
      LENSES, LEAN, FLARE_MIN, EMBER_MIN, ZOOM_MAX, ZOOM_MIN, HUB_NAMES, HUB_FUNDS, lensOf, signedKind, strengthOf, glowOf, decode, unpackInts, unpackPairs, columns, liveRows, measures,
      ranked, middle, heldFor, windowsOf, withSent, leanOf, sessionOf, upTo, readAtMinute, tally, replayAt, flaresAt, embersAt, flowRadii, nudge, rare, hush, fitView, held, viewOf, flight, pick, neighbour, declutter, sectorSpots, linkInk, frameOf, standouts, within,
      readHash, writeHash, find, clamp, mix, soft, real,
    }),
  }));
})();
