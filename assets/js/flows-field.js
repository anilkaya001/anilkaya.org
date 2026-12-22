(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel, P = UI && UI.fieldPaint, N = UI && UI.fieldInk, B = UI && UI.fieldPanels;
  const $ = (id) => document.getElementById(id), root = $("fld");
  if (!UI || !M || !P || !N || !B || !root || UI.field) return;
  const { h, F } = UI, { real, clamp, mix, soft } = M;
  const DASH = "\u2014", COLS = "t,px,chg,mcap,sig,ivp,vrp,tilt,gexAdv,ed,rd,iv30", LIVE = "strips,strips:series,alerts", PLAY_S = 25, STEP_MS = 700;
  const plane = $("fldPlane"), cursor = $("fldCur"), status = $("fldStatus"), inkC = h("canvas", { class: "fld-c fld-ink", "aria-hidden": "true" });
  plane.insertBefore(inkC, cursor);
  const HALF = new Set((root.dataset.half || "").split(" ").filter(Boolean)), FORCED = matchMedia("(forced-colors: active)"), COARSE = matchMedia("(pointer: coarse)");
  const still = () => UI.reduced();
  const get = (url) => fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });

  const S = {
    field: null, cols: null, live: null, m: null, windows: null, session: null, series: null, uni: null,
    lens: "move", since: "read", view: "map", filter: null, sel: -1, hover: -1, figure: -1, goal: null, zGoal: 1, minute: null, playing: false,
    cam: { x: 0, y: 0, z: 1 }, fit: null, v: null, spot: null, shape: "", W: 0, H: 0, dpr: 1, min: 1.2, small: false, rects: [],
    look: null, sure: null, tops: new Set(), seq: 0, values: [], held: null, px: [], chg: [], rank: {}, links: [], ties: null, cloud: null, flares: [], embers: [], arrivals: [],
    sectorAt: [], sectorValue: [], groupBox: [], groupValue: [], hubSaid: null, stay: new Set(), placed: [], trace: -1, scope: null, scopeKey: "", paints: 0, ink: null, painter: null, faults: {},
  };

  const jobs = new Map();
  let raf = 0;
  const wake = () => { if (!raf && !document.hidden && S.view === "map" && S.field) raf = requestAnimationFrame(frame); };
  const run = (name, fn) => { jobs.set(name, fn); wake(); };
  function frame(now) {
    raf = 0;
    for (const [name, fn] of [...jobs]) if (!fn(now)) jobs.delete(name);
    paint(now);
    if (jobs.size) wake();
  }
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const glide = (name, ms, step, done) => {
    if (still() || !(ms > 0)) { jobs.delete(name); step(1); if (done) done(); wake(); return; }
    let t0 = null;
    run(name, (now) => { if (t0 === null) t0 = now; const k = clamp((now - t0) / ms, 0, 1); step(ease(k)); if (k >= 1 && done) done(); return k < 1; });
  };

  function readInk() {
    const probe = h("i", { hidden: true });
    root.append(probe);
    const css = (name) => { probe.style.color = "var(" + name + ")"; return getComputedStyle(probe).color; };
    const rgb = (name) => (css(name).match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map((v) => Number(v) / 255);
    const lerp = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
    const ground = rgb("--ground-base"), quiet = rgb("--sect-none"), white = rgb("--on-accent");
    const out = {
      ground, quiet, white, dim: lerp(ground, quiet, 0.62),
      up: [quiet, rgb("--up-mark"), rgb("--up"), rgb("--num-up-a")], down: [quiet, rgb("--down-mark"), rgb("--down"), rgb("--num-down-a")],
      cool: [quiet, rgb("--g-long"), rgb("--g-long-ink"), rgb("--accent-soft")], warm: [quiet, rgb("--g-short"), rgb("--g-short-ink"), lerp(rgb("--g-short-ink"), white, 0.5)],
      ice: [lerp(ground, quiet, 0.62), rgb("--seq-2"), rgb("--seq-3"), rgb("--seq-4"), rgb("--seq-5")], line: rgb("--accent-soft"), cloud: rgb("--seq-3"),
      l1: css("--label-1"), l2: css("--label-2"), l3: css("--label-3"), track: css("--fill-1"), coin: css("--on-accent"), accent: css("--accent-soft"), upInk: css("--num-up-b"), downInk: css("--num-down-b"), coolInk: css("--g-long-ink"), warmInk: css("--g-short-ink"),
      halo: "rgba(" + ground.map((v) => Math.round(v * 255)).join(",") + ",.82)", family: getComputedStyle(root).fontFamily || "sans-serif",
    };
    probe.remove();
    return out;
  }

  const SIGNED_AT = [0.04, 0.22, 0.55, 1], ICE_AT = [0, 0.3, 0.56, 0.8, 1];
  function along(stops, at, t, out, q) {
    let k = 0;
    while (k < at.length - 2 && t > at[k + 1]) k++;
    const f = clamp((t - at[k]) / (at[k + 1] - at[k]), 0, 1), a = stops[k], b = stops[k + 1];
    for (let c = 0; c < 3; c++) out[q + c] = a[c] + (b[c] - a[c]) * f;
  }
  function colour(lens, p, out, q) {
    const I = S.ink;
    if (!real(p)) { for (let c = 0; c < 3; c++) out[q + c] = I.dim[c]; return; }
    if (lens.kind === "ice") { along(I.ice, ICE_AT, p, out, q); return; }
    const cool = lens.kind === "gamma" ? p > 0 : p < 0;
    along(lens.kind === "sign" ? (p > 0 ? I.up : I.down) : cool ? I.cool : I.warm, SIGNED_AT, Math.abs(p), out, q);
  }
  const cssOf = (lens, v) => { const o = [0, 0, 0]; colour(lens, M.strengthOf(lens, v), o, 0); return "rgb(" + o.map((x) => Math.round(x * 255)).join(" ") + ")"; };
  S.cssOf = cssOf;
  S.font = (weight, px) => weight + " " + px + "px " + S.ink.family;

  const lensNow = () => M.lensOf(S.lens);
  const measureOf = (id) => S.m[id], swift = (lens) => lens.id === "move" || lens.id === "flow", older = (i) => S.m.fresh && !S.m.on[i];
  S.measure = (id, i) => (i < 0 ? NaN : (S.replay && (id === "move" || id === "flow") && S.replay.on[i] ? S.replay[id][i] : measureOf(id)[i]));
  S.shown = (i) => { const v = S.values[i]; return real(v) ? lensNow().say(v) : ""; };
  const inside = (i) => { if (!S.filter) return true; const q = B.placeOf(lensNow(), S.values[i]); return real(q) && q >= S.filter[0] - 1e-9 && q <= S.filter[1] + 1e-9; };

  function gather() {
    const f = S.field, lens = lensNow(), n = f.n, rep = S.minute === null || !S.session ? null : M.replayAt(f, S.m, S.session, S.minute, S.since), base = measureOf(S.lens), use = rep && (S.lens === "move" || S.lens === "flow");
    S.replay = rep;
    S.lensNow = lens;
    S.values = new Array(n);
    S.held = new Uint8Array(n);
    S.px = S.m.px.slice();
    S.chg = S.m.chg.slice();
    for (let i = 0; i < n; i++) {
      const own = use && rep.on[i];
      S.values[i] = own ? rep[S.lens][i] : base[i];
      S.held[i] = M.heldFor(lens, S.m, i) || (use && !rep.on[i]) ? 1 : 0;
      if (rep && rep.on[i]) { S.px[i] = rep.px[i]; S.chg[i] = rep.chg[i]; }
    }
    S.sectorValue = f.sectors.map((_, k) => M.middle(S.values.filter((v, i) => f.sec[i] === k && (S.m.fresh && use !== null && (S.lens === "move" || S.lens === "flow") ? !S.held[i] : true))));
    S.groupValue = f.groups.map((g) => M.middle(g.m.map((i) => (S.held[i] ? NaN : S.values[i]))));
    const count = (own) => own.filter((i) => inside(i)).length, all = f.sectors.map(() => []), brief = (v) => (v === null ? "" : S.lens === "move" && Math.abs(v) < 0.05 ? "flat" : lens.say(v));
    f.sec.forEach((s, i) => { if (all[s]) all[s].push(i); });
    S.sectorSaid = f.sectors.map((_, k) => (S.filter ? F.int(count(all[k])) + (count(all[k]) === 1 ? " name" : " names") : brief(S.sectorValue[k])));
    S.groupSaid = f.groups.map((g, k) => (S.filter ? count(g.m) + " of " + g.m.length : brief(S.groupValue[k])));
    const hub = rep ? rep.hub : S.live ? S.live.hub : {};
    const rows = M.HUB_FUNDS.map((t) => { const x = hub[t], chg = x && real(x.chg) ? x.chg : null; return chg === null ? null : { t, v: F.pct(chg, 2, true), up: chg }; }).filter(Boolean);
    S.hubSaid = rows.length ? (S.small ? rows.slice(0, 2) : rows) : [];
  }

  function flowSpot() {
    if (!S.flow || S.flow.shape !== S.shape) { const rad = M.flowRadii(S.m.prem, S.field.size.rMin); S.flow = { shape: S.shape, rad, spot: M.nudge(S.field[S.shape], rad, S.field.size.rMin) }; }
    return S.flow;
  }
  const byFlow = () => S.lens === "flow" && S.m !== null && S.m.liveN > 0;
  function stand() {
    const to = byFlow() ? flowSpot().spot : S.field[S.shape];
    if (to === S.spot) return;
    S.spot = to;
    graph();
  }

  function target() {
    const f = S.field, n = f.n, lens = lensNow(), hold = mix(0.26, 0.6, soft(2, 5, S.zGoal)), kin = S.sel >= 0 ? new Set([S.sel, ...f.partners[S.sel].map(([j]) => j)]) : null, live = byFlow(), rad = live ? flowSpot().rad : f.r, odd = M.rare(S.values.map((v) => M.strengthOf(lens, v)), (i) => S.held[i] !== 1);
    const t = { rgb: new Float32Array(n * 3), glow: new Float32Array(n), alpha: new Float32Array(n), rad: new Float32Array(n), ring: new Float32Array(n), halo: null };
    for (let i = 0; i < n; i++) {
      const p = M.strengthOf(lens, S.values[i]), has = real(p), held = S.held[i] === 1, size = has ? Math.abs(p) : 0;
      colour(lens, p, t.rgb, i * 3);
      if (held) for (let c = 0; c < 3; c++) t.rgb[i * 3 + c] = mix(S.ink.quiet[c], t.rgb[i * 3 + c], 0.55);
      let a = has ? 0.62 + 0.38 * soft(0.05, 0.5, size) : 0.4, g = M.glowOf(lens, p) * (held ? 0.18 : 0.22 + 0.78 * soft(0.5, 0.96, odd(p)));
      if (held) a *= 0.78;
      if (S.filter && !inside(i)) { a = 0.1; g = 0; }
      if (kin && !kin.has(i)) { a *= hold; g *= hold * 0.4; } else if (kin) a = Math.max(a, 0.85);
      t.alpha[i] = a;
      t.glow[i] = g;
      t.rad[i] = rad[i];
      t.ring[i] = held || !has || (live && !(S.m.prem[i] > 0)) ? 1 : 0;
    }
    t.halo = M.hush(S.spot, t.glow, 36 * Math.max(1, 0.9 / (S.fit ? S.fit.s0 : 0.9)));
    return t;
  }

  function restyle(ms) {
    if (!S.m) return;
    stand();
    gather();
    const to = S.sure = target();
    if (!S.look || !(ms > 0) || still()) { S.look = to; S.seq++; jobs.delete("look"); wake(); return; }
    const from = Object.fromEntries(Object.entries(S.look).map(([k, v]) => [k, v.slice()])), keys = Object.keys(to);
    glide("look", ms, (k) => { for (const key of keys) { const a = from[key], b = to[key], c = S.look[key]; for (let q = 0; q < b.length; q++) c[q] = a[q] + (b[q] - a[q]) * k; } S.seq++; });
  }

  function graph() {
    const f = S.field, bands = [[0.7, 1.01], [0.5, 0.7], [0, 0.5]];
    S.links = bands.map(([lo, hi]) => {
      const own = f.pairs.filter(([, , r]) => r >= lo && r < hi), seg = new Float32Array(own.length * 4), a = new Float32Array(own.length);
      own.forEach(([i, j, r], k) => { const x = S.spot.x[i], y = S.spot.y[i], u = S.spot.x[j], w = S.spot.y[j]; seg.set([x, y, u, w], k * 4); a[k] = M.linkInk(r, Math.hypot(u - x, w - y)); });
      return { n: own.length, seg, a, rgb: S.ink.line, w: 1, gain: 0 };
    });
    S.groupBox = f.groups.map((g) => {
      if (!g.m.length) return null;
      let x = 0, y0 = Infinity, y1 = -Infinity, r = 0;
      for (const i of g.m) { x += S.spot.x[i]; y0 = Math.min(y0, S.spot.y[i]); y1 = Math.max(y1, S.spot.y[i]); r = Math.max(r, f.r[i]); }
      return { x: x / g.m.length, y0, y1, r };
    });
    tie(0);
    fog();
  }

  function tie(ms) {
    const at = S.sel >= 0 ? S.sel : S.trace, firm = S.sel >= 0;
    jobs.delete("ties");
    if (at < 0) { S.ties = null; return; }
    const own = S.field.partners[at], a = Float32Array.from(own, ([, r]) => 0.35 + 0.6 * r), x = S.spot.x[at], y = S.spot.y[at];
    glide("ties", ms, (k) => {
      const seg = new Float32Array(own.length * 4);
      own.forEach(([j], q) => seg.set([x, y, mix(x, S.spot.x[j], k), mix(y, S.spot.y[j], k)], q * 4));
      S.ties = { n: own.length, seg, a, rgb: S.ink.line, w: firm ? 1.6 : 1.2, gain: firm ? 1 : 0.6 };
    });
  }

  let tracer = 0;
  function trace() {
    clearTimeout(tracer);
    if (S.trace >= 0 && S.trace !== S.hover) { S.trace = -1; if (S.sel < 0) tie(0); }
    if (S.hover >= 0 && S.sel < 0 && S.trace < 0) tracer = setTimeout(() => { if (S.hover < 0 || S.sel >= 0) return; S.trace = S.hover; tie(200); }, 120);
  }
  const point = (i) => { if (i !== S.hover) { S.hover = i; trace(); wake(); } };

  function dawn() {
    root.toggleAttribute("data-lit", true);
    if (still() || S.view !== "map") return;
    const to = S.sure, n = S.field.n, own = { ...to, alpha: new Float32Array(n), glow: new Float32Array(n) }, far = Float32Array.from(S.spot.x, (x, i) => 0.5 * Math.min(1, Math.hypot(x / S.spot.A, S.spot.y[i] / S.spot.B)));
    S.look = own;
    glide("look", 900, (k) => { for (let i = 0; i < n; i++) { const t = soft(far[i], far[i] + 0.5, k); own.alpha[i] = to.alpha[i] * t; own.glow[i] = to.glow[i] * t; } S.seq++; }, () => { S.look = to; S.seq++; });
  }

  function fog() {
    const f = S.field, w = new Float64Array(f.n);
    for (let i = 0; i < f.n; i++) if (S.m && S.m.prem[i] > 0) w[i] = S.m.prem[i];
    if (S.windows) for (const r of S.windows.rows) if (r.i >= 0 && !(S.m && S.m.prem[r.i] > 0)) w[r.i] += r.p;
    S.cloud = w.some((v) => v > 0) ? { ...P.cloudOf(S.spot, w.map((v) => Math.sqrt(v)), S.ink.cloud, S.shape === "tall" ? 120 : 180, S.shape === "tall" ? 180 : 120, 30), a: 0.34, fresh: ++S.seq } : null;
  }

  const far = () => root.dataset.level === undefined || root.dataset.level === "far";
  function boxes(ink = true) {
    const p = plane.getBoundingClientRect(), out = [], bar = document.querySelector(".fx-bar"), add = (el, pad = 0, side = pad) => { if (!el || !el.checkVisibility || !el.checkVisibility()) return; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; out.push({ x: r.left - p.left - side, y: r.top - p.top - pad, w: r.width + side * 2, h: r.height + pad * 2 }); };
    if (bar) { const r = bar.getBoundingClientRect(); out.push({ x: 0, y: r.top - p.top, w: p.width, h: Math.min(r.height, 58) }); }
    add(root.querySelector(".fld-head h1"), 4); add($("fldStamp")); add($("fldTools"), 4); add($("fldInfoBtn")); add($("fldSaid"), 6); add($("fldFind"), 6); add($("fldKey"), COARSE.matches ? 13 : 6, COARSE.matches ? 23 : 13); add(root.querySelector(".fld-zoom"), 4); add(root.querySelector(".fld-strip")); add($("fldTime"), 4); add($("fldSum"), 2); if (ink) { if (far()) add($("fldTop"), 4, 10); else add(root.querySelector(".fld-say"), 8, 10); } add($("fldPeek"), 6);
    if (S.W < 768) out.push({ x: 0, y: S.H - 50, w: S.W, h: 50 });
    return out;
  }

  const meets = (fit, r) => {
    const A = S.spot.A * fit.s0 + 5, C = S.spot.B * fit.s0 + 5, dx = (clamp(fit.ox, r.x, r.x + r.w) - fit.ox) / A, dy = (clamp(fit.oy, r.y, r.y + r.h) - fit.oy) / C;
    return dx * dx + dy * dy < 1;
  };
  function bestFit(rects) {
    const side = S.small ? 6 : 16, top = S.small ? 40 : 56, tries = [];
    const find = (l, r) => { let best = null; for (let t = top; t < S.H * 0.45; t += 8) for (let b = 8; b < S.H * 0.45; b += 8) { const f = M.fitView(S.spot, S.W, S.H, { l, r, t, b }); if ((best && f.s0 <= best.s0) || rects.some((q) => meets(f, q))) continue; best = f; } return best; };
    for (const [l, r] of [[side, side], [side, 0.26 * S.W]]) tries.push(find(l, r));
    const ok = tries.filter(Boolean).sort((a, b) => b.s0 - a.s0)[0];
    return ok || M.fitView(S.spot, S.W, S.H, { l: side, r: side, t: S.small ? 116 : 104, b: S.small ? 190 : 96 });
  }

  function column(fit, rects) {
    const el = $("fldTop"), rad = byFlow() ? flowSpot().rad : S.field.r, free = (at, own) => { const v = M.viewOf(at, { x: 0, y: 0, z: 1 }); return own.every((q) => M.within(v, S.spot, q, rad).length === 0); };
    let to = null;
    el.hidden = S.small || S.view !== "map" || S.sel >= 0 || !S.m;
    if (el.hidden) return fit;
    const p = plane.getBoundingClientRect(), r = el.getBoundingClientRect(), box = { x: r.left - p.left - 10, y: r.top - p.top - 4, w: r.width + 20, h: r.height + 8 };
    if (r.height > 40 && box.y + box.h < S.H - 116) {
      if (free(fit, [box])) to = fit;
      for (let by = 12; !to && by <= S.W * 0.1; by += 12) { const at = { ...fit, ox: fit.ox - by }; if (free(at, [...rects, box])) to = at; }
    }
    el.hidden = to === null;
    if (to) rects.push(box);
    return to || fit;
  }

  function refit(ms) {
    if (!S.spot) return;
    const rects = boxes(false), open = !$("fldPeek").hidden && !S.small, full = bestFit(open ? rects.slice(0, -1) : rects), beside = open ? bestFit(rects) : full, to = column(beside.s0 >= full.s0 * 0.78 ? beside : full, rects), from = S.fit;
    S.goal = to;
    S.rects = boxes();
    const settle = () => {
      const sizes = N.sectorSizes(S.inkX, S, S.small), v = M.viewOf({ ...to }, { x: 0, y: 0, z: 1 }), hx = S.field.hub * S.spot.A * v.s, hy = S.field.hub * S.spot.B * v.s;
      S.sectorAt = M.sectorSpots(S.field, S.spot, v, sizes, [...rects, { x: v.toX(0) - hx, y: v.toY(0) - hy, w: hx * 2, h: hy * 2 }], S.small);
    };
    if (!from || !(ms > 0) || from.W !== to.W || from.H !== to.H) { S.fit = to; S.v = M.viewOf(S.fit, S.cam); settle(); wake(); return; }
    settle();
    glide("fit", ms, (k) => { S.fit = { ...to, s0: mix(from.s0, to.s0, k), ox: mix(from.ox, to.ox, k), oy: mix(from.oy, to.oy, k) }; });
  }

  const coins = new Map();
  S.coin = (i) => {
    const t = S.field.t[i], v = UI.asset ? UI.asset.version(t) : 0;
    if (!v) return null;
    let c = coins.get(t);
    if (!c) {
      if (coins.size > 160) coins.clear();
      const img = new Image();
      c = { img, ok: false, full: UI.asset.framed(t) };
      coins.set(t, c);
      img.decoding = "async";
      img.onload = () => { c.ok = img.naturalWidth > 0; wake(); };
      img.src = "/flows/logo?t=" + encodeURIComponent(t) + "&v=" + v;
    }
    return c.ok ? c : null;
  };

  function measure() {
    const W = plane.clientWidth, H = plane.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!W || !H || !S.field) return false;
    const shape = W / H >= 1 ? "wide" : "tall", moved = W !== S.W || H !== S.H || dpr !== S.dpr;
    S.W = W; S.H = H; S.dpr = dpr; S.small = W < 860; S.min = S.small ? 1.05 : 1.35;
    for (const c of [S.painter.canvas, inkC]) { const w = Math.round(W * dpr), hh = Math.round(H * dpr); if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; } }
    if (shape !== S.shape) { S.shape = shape; S.spot = null; if (S.m) stand(); else S.spot = S.field[shape]; }
    return moved;
  }

  function painterFor(want) {
    if (S.painter) S.painter.drop();
    S.painter = P.make(plane, want, () => { S.painter = null; painterFor("2d"); measure(); wake(); });
    root.dataset.paint = S.painter ? S.painter.kind : "none";
    S.W = 0;
  }

  const areaR = (p) => 0.0056 * Math.sqrt(p) * (S.fit.s0 / 0.9) * (S.small ? 1.25 : 1) * Math.pow(S.cam.z, 0.3);
  const leanInk = (lean) => (lean > 0 ? S.ink.up[2] : lean < 0 ? S.ink.down[2] : S.ink.line);
  function discs(now) {
    const out = [], f = S.field, at = (i) => (i >= 0 && i < f.n ? [S.spot.x[i], S.spot.y[i]] : [0, 0]);
    const hub = f.hub, hx = hub * S.spot.A * S.v.s, hy = hub * S.spot.B * S.v.s;
    out.push({ x: 0, y: 0, r: Math.min(hx, hy) * 1.02, w: 1, rgb: S.ink.quiet, a: 0.4 });
    const core = Math.min(hx, hy) * 1.02;
    for (const e of S.embers) { const mid = e.i === f.n, [x, y] = at(mid ? -1 : e.i), r = areaR(e.p) * 1.9 + 6; out.push({ x, y, r: mid ? Math.max(core * 1.25, r) : r, w: 0, glow: true, rgb: leanInk(e.lean), a: (mid ? 0.2 : 0.6) * e.heat * (S.sel >= 0 && e.i !== S.sel ? 0.4 : 1) }); }
    S.flares = [];
    const flare = (r, age) => {
      const [x, y] = at(r.i), top = areaR(r.p) + 5, k = 1 - Math.pow(1 - age, 3), lean = M.leanOf(r), mid = r.i < 0, rad = mid ? Math.sqrt(core * core + top * top * 4 * k) : top * (0.35 + 0.65 * k);
      out.push({ x, y, r: rad, w: mid ? 2.2 : 1.6, rgb: leanInk(lean), a: Math.pow(1 - age, 1.4) });
      if (!mid) out.push({ x, y, r: rad * 1.7, w: 0, glow: true, rgb: leanInk(lean), a: 0.85 * Math.pow(1 - age, 2) });
      S.flares.push({ key: r.key, x, y, r: rad, age, lean, said: r.p >= S.loud ? r.t + " " + F.money(r.p, false, 1) : null });
    };
    if (S.minute !== null && S.session) for (const e of M.flaresAt(S.session, S.minute)) flare(e.r, e.age);
    for (const a of S.arrivals) flare(a.r, clamp((now - a.t0) / 1900, 0, 1));
    const ring = (i, pad, w, rgb, al) => { if (i >= 0) out.push({ x: S.spot.x[i], y: S.spot.y[i], r: Math.max(S.min, S.look.rad[i] * S.v.k) + pad, w, rgb, a: al }); };
    if (S.hover >= 0 && S.hover !== S.sel) ring(S.hover, 4, 1.25, S.ink.white, 0.75);
    if (S.sel >= 0) ring(S.sel, 5, 1.75, S.ink.white, 0.95);
    return out;
  }

  function paint(now) {
    if (!S.look || !S.fit || !S.painter) return;
    const v = S.v = M.viewOf(S.fit, S.cam), z = S.cam.z;
    const gains = [0.62 + 0.38 * soft(1.4, 3, z), soft(1.8, 4.2, z) * (0.9 - 0.4 * soft(5, 9, z)), soft(4.5, 8, z) * 0.35], calm = S.sel >= 0 ? 0.3 : S.filter ? 0.35 : 1;
    const span = 0.55 * Math.min(v.W, v.H), fade = soft(1.2, 3, z) / (span * span);
    S.links.forEach((l, k) => { l.gain = gains[k] * calm; l.fade = fade; });
    S.figure = -1;
    if (z > 4.2) {
      if (S.hover >= 0) S.figure = S.hover; else if (S.sel >= 0) S.figure = S.sel; else {
        let best = 110;
        for (let i = 0; i < S.field.n; i++) { const d = Math.hypot(v.toX(S.spot.x[i]) - v.ox, v.toY(S.spot.y[i]) - v.oy); if (d < best) { best = d; S.figure = i; } }
      }
    }
    S.painter.paint({ view: v, dpr: S.dpr, spot: S.spot, n: S.field.n, min: S.min, ...S.look, look: S.seq, links: S.links, ties: S.ties, discs: discs(now), nebula: S.cloud ? { ...S.cloud, a: S.cloud.a * (S.lens === "flow" ? 1.25 : 1) * calm * (1 - 0.62 * soft(1.6, 6, z)) } : null });
    S.placed = N.draw(S.inkX, S);
    S.paints++;
    seat();
    const level = z < 1.8 ? "far" : z < 5 ? "mid" : "near";
    if (root.dataset.level !== level) { root.dataset.level = level; S.rects = boxes(); wake(); }
    const whole = Math.abs(z - 1) < 0.02 && Math.abs(S.cam.x) < 1 && Math.abs(S.cam.y) < 1;
    if ($("fldAll").disabled !== whole) $("fldAll").disabled = whole;
    if ($("fldIn").disabled !== (z >= M.ZOOM_MAX - 0.01)) $("fldIn").disabled = z >= M.ZOOM_MAX - 0.01;
    if ($("fldOut").disabled !== (z <= M.ZOOM_MIN + 0.01)) $("fldOut").disabled = z <= M.ZOOM_MIN + 0.01;
  }

  function seat() {
    const i = S.sel >= 0 ? S.sel : S.rest;
    if (i === undefined || i < 0) { cursor.hidden = true; return; }
    const r = Math.max(COARSE.matches ? 22 : 12, S.look.rad[i] * S.v.k + 3), x = S.v.toX(S.spot.x[i]), y = S.v.toY(S.spot.y[i]);
    cursor.hidden = false;
    cursor.style.width = cursor.style.height = r * 2 + "px";
    cursor.style.transform = "translate(" + Math.round((x - r) * 2) / 2 + "px," + Math.round((y - r) * 2) / 2 + "px)";
  }

  const say = (i) => {
    const f = S.field, lens = lensNow(), v = S.values[i], nm = UI.asset ? UI.asset.name(f.t[i]) : null;
    return [f.t[i], nm, real(S.px[i]) ? F.px(S.px[i]) : null, real(S.chg[i]) ? F.pct(S.chg[i], 2, true) : null, real(v) ? lens.label + " " + lens.say(v) + " " + lens.unit : "no " + lens.label.toLowerCase() + " figure", f.sec[i] >= 0 ? f.sectors[f.sec[i]] : null].filter(Boolean).join(", ");
  };
  function label(i) {
    cursor.href = "/flows/ticker/?t=" + encodeURIComponent(S.field.t[i]);
    cursor.setAttribute("aria-label", say(i));
  }

  const spanUnits = () => Math.min(S.W, S.H * 1.5) / S.fit.s0;
  function fly(to, ms) {
    const from = { ...S.cam }, goal = M.held(to, S.spot), path = M.flight(from, goal, spanUnits());
    jobs.delete("coast");
    jobs.delete("wheel");
    S.zGoal = goal.z;
    glide("cam", ms === undefined ? clamp(240 * path.S + 180, 220, 1100) : ms, (k) => { S.cam = k >= 1 ? goal : path.at(k); }, keep);
  }
  const whole = () => fly({ x: 0, y: 0, z: 1 });
  function free() {
    const peek = $("fldPeek");
    if (peek.hidden) return { x: S.goal.ox, y: S.goal.oy };
    const p = plane.getBoundingClientRect(), r = peek.getBoundingClientRect();
    return S.small ? { x: S.W / 2, y: (r.top - p.top + 110) / 2 } : { x: Math.min(S.goal.ox, (r.left - p.left) / 2), y: S.goal.oy };
  }
  function reveal(i, z) {
    const at = free(), zoom = z || S.cam.z, s = S.goal.s0 * zoom;
    fly({ x: S.spot.x[i] + (S.goal.ox - at.x) / s, y: S.spot.y[i] + (S.goal.oy - at.y) / s, z: zoom });
  }
  function covered(i) {
    const x = S.v.toX(S.spot.x[i]), y = S.v.toY(S.spot.y[i]);
    return x < 30 || y < 70 || x > S.W - 30 || y > S.H - (S.small ? 160 : 110) || boxes().some((r) => x > r.x - 16 && x < r.x + r.w + 16 && y > r.y - 16 && y < r.y + r.h + 16);
  }

  function select(i, o = {}) {
    if (!S.field || i === S.sel) { if (i >= 0 && o.dive) reveal(i, Math.max(S.cam.z, 5.5)); return; }
    const was = S.sel;
    S.sel = i;
    S.hover = -1;
    S.trace = -1;
    tie(280);
    if (o.dive) S.zGoal = Math.max(S.cam.z, 5.5);
    restyle(260);
    peek();
    if (i >= 0) { label(i); status.textContent = say(i); }
    if (S.view === "map" && S.fit) {
      const wide = !S.small && S.cam.z < 1.35;
      if ((was < 0) !== (i < 0) && wide) refit(420); else S.rects = boxes();
      if (i >= 0) { if (o.dive) reveal(i, Math.max(S.cam.z, 5.5)); else if (!wide && covered(i)) reveal(i); else if (wide) S.pending = i; }
    } else if (S.view === "list") table();
    keep();
  }

  function why(id, i) {
    if (id === "move") return S.m.sig[i] > 0 ? "no price at this minute." : "no typical day: too little history.";
    if (id === "reports") return "no dated report.";
    if (id === "flow") return "no premium at this minute.";
    return "no figure for this name.";
  }

  function peek() {
    const host = $("fldPeek"), i = S.sel, f = S.field;
    root.toggleAttribute("data-peek", i >= 0);
    if (i < 0) { host.hidden = true; host.replaceChildren(); return; }
    const night = F.day(S.m.night || ""), rep = S.replay && S.replay.on[i];
    B.peekPanel(host, {
      t: f.t[i], lens: S.lens, px: S.px[i], chg: S.chg[i], place: f.sec[i] >= 0 ? f.sectors[f.sec[i]] : "",
      stamp: rep ? F.tick(S.minute) + " TRT" : S.m.on[i] && S.m.readAt ? F.time(S.m.readAt) : night + " close",
      value: (id) => S.measure(id, i), rank: (id) => S.rank[id](S.measure(id, i)), css: cssOf, why: (id) => why(id, i),
      partners: f.partners[i].map(([j, r]) => ({ i: j, t: f.t[j], r })),
      pick: (id) => { setLens(id); const b = host.querySelector('[data-lens="' + id + '"]'); if (b) b.focus({ preventScroll: true }); },
      go: (j) => { select(j); const x = host.querySelector(".fld-pk-h a"); if (x && document.activeElement === document.body) x.focus({ preventScroll: true }); },
      close: () => { select(-1); cursor.focus({ preventScroll: true }); },
    });
    host.hidden = false;
  }

  function headline() {
    const f = S.field, lens = lensNow(), vals = S.values, live = (S.lens === "move" || S.lens === "flow") && S.m.fresh;
    let use = [];
    for (let i = 0; i < f.n; i++) if (real(vals[i]) && !(live && S.held[i])) use.push(i);
    if (S.filter) {
      const own = []; for (let i = 0; i < f.n; i++) if (inside(i)) own.push(i);
      const by = f.sectors.map((name, k) => ({ name, n: own.filter((i) => f.sec[i] === k).length })).sort((a, b) => b.n - a.n)[0], ends = S.filter.map((q) => lens.say(lens.lo + (lens.hi - lens.lo) * q));
      return [F.int(own.length) + (own.length === 1 ? " name sits" : " names sit") + " from " + ends[0] + " to " + ends[1] + ".", own.length > 1 ? by.name + " holds the most, " + F.int(by.n) + "." : ""];
    }
    const first = S.minute !== null && S.session && S.session.reads.length ? S.session.reads[0] : null;
    if (!use.length) return [first ? "The first live read is at " + F.tick(first.m) + " TRT." : "No " + lens.label.toLowerCase() + " figure is stored yet.", ""];
    if (first && S.lens === "move" && S.since !== "close" && S.replay.k === first.k) return ["Moves count from this read, " + F.tick(first.m) + " TRT.", ""];
    const seen = S.scope ? use.filter((i) => S.scope.has(i)) : [], near = seen.length >= 3;
    if (near) use = seen;
    const n = use.length, who = (live ? " live names" : " names") + (near ? " in view" : ""), up = use.filter((i) => vals[i] > 0).length, dn = use.filter((i) => vals[i] < 0).length;
    let best = null;
    f.groups.forEach((g, k) => { const own = g.m.filter((i) => real(vals[i]) && !(live && S.held[i]) && (!near || S.scope.has(i))); if (own.length < 3) return; const v = M.middle(own.map((i) => vals[i])); if (v !== null && (!best || Math.abs(M.strengthOf(lens, v)) > Math.abs(M.strengthOf(lens, best.v)))) best = { k, v, g }; });
    const pack = best ? best.g.a + ", " + best.g.b + " and peers" : "";
    if (S.minute !== null && S.session && !S.replay.on.some((q) => q === 1)) { const t = M.tally(S.session, S.minute); return ["By " + F.tick(S.minute) + ", " + F.int(t.n) + (t.n === 1 ? " flagged window" : " flagged windows") + " carried " + F.money(t.all, false, 1) + ".", ""]; }
    if (S.lens === "move") return [(S.minute !== null ? "By " + F.tick(S.minute) + ", " : "") + F.int(up) + " of " + F.int(n) + who + (up === 1 ? " is up." : " are up."), best ? pack + " moved most: " + lens.say(best.v) + " typical days." : ""];
    if (S.lens === "flow") return ["Premium leans bullish in " + F.int(up) + " of " + F.int(n) + who + ".", best ? pack + " lean most: " + lens.say(best.v) + "." : ""];
    if (S.lens === "vol") return [(near ? "Half the names in view" : "Half of all names") + " sit below percentile " + F.int(M.middle(use.map((i) => vals[i]))) + ".", best ? pack + " are highest, at " + lens.say(best.v) + "." : ""];
    if (S.lens === "premium") return ["Implied sits below realised in " + F.int(dn) + " of " + F.int(n) + who + ".", best ? pack + " stand furthest apart: " + lens.say(best.v) + " points." : ""];
    if (S.lens === "dealers") return ["Dealers are short gamma in " + F.int(dn) + " of " + F.int(n) + who + ".", best ? pack + " stand out: " + lens.say(best.v) + "." : ""];
    const hz = S.m.hz, soon = hz ? use.filter((i) => vals[i] <= hz) : [], next = use.slice().sort((a, b) => vals[a] - vals[b] || f.r[b] - f.r[a])[0];
    return [hz ? F.int(soon.length) + (soon.length === 1 ? who.replace("names", "name") + " reports" : who + " report") + " within " + hz + " sessions." : F.int(n) + who + " have a dated report.", f.t[next] + " is next, in " + (vals[next] === 1 ? "one session." : F.int(vals[next]) + " sessions.")];
  }

  function words() {
    const [a, b] = headline(), live = S.m.fresh && S.m.liveN > 0, night = F.day(S.m.night || ""), quick = swift(lensNow());
    $("fldSaid").replaceChildren(a, b ? h("span", null, b) : "");
    $("fldStamp").textContent = S.minute !== null && S.session ? "Replay \u00b7 " + F.tick(S.minute) + " TRT" : live && quick ? F.int(S.m.liveN) + " live \u00b7 " + F.time(S.m.readAt) : F.int(S.field.n) + " names \u00b7 " + night + " close";
    $("fldStamp").title = $("fldStamp").textContent;
    const old = "Rings hold " + night + ".";
    if (!quick || !(live || S.minute !== null)) return ["At the close of " + night + (S.view === "list" && S.m.fresh ? ", ringed prices too." : ".")];
    if (S.minute === null) return [old];
    return S.lens === "move" ? [h("button", { type: "button", onclick: () => { S.since = S.since === "close" ? "read" : "close"; restyle(420); legend(); if (S.sel >= 0) peek(); keep(); const b = $("fldKeyN").querySelector("button"); if (b) b.focus({ preventScroll: true }); } }, S.since === "close" ? "Since the last close" : "Since the first read"), " " + old] : ["Net so far, over the day's premium. " + old];
  }

  let key = null, bar = null, list = null, seg = null, sides = null, strip = null, crown = null;
  function legend() {
    const note = words();
    const lens = lensNow(), use = (i) => S.held[i] !== 1 && inside(i);
    S.tops = new Set(M.standouts(lens, S.values, use, S.field.r, (M.signedKind(lens) ? 2 : 4) / (S.small ? 2 : 1)).flat());
    crown.paint({ field: S.field, lens, values: S.values, use });
    key.paint({ lens, values: S.values, filter: S.filter, css: cssOf, dpr: S.dpr, note, small: S.small });
  }

  function table(live) {
    const f = S.field, flagged = new Float64Array(f.n);
    if (S.windows) for (const r of S.windows.rows) if (r.i >= 0) flagged[r.i] += r.p;
    list.show({ field: f, lens: lensNow(), values: S.values, held: S.held, px: S.px, chg: S.chg, cap: S.m.cap, flagged, inside, sel: S.sel, night: F.day(S.m.night || ""), fresh: S.m.fresh, swift, older, measure: S.measure, rank: (id, v) => S.rank[id](v), css: cssOf, why }, live);
  }

  function setLens(id, o = {}) {
    if (!M.LENSES.some((l) => l.id === id) || (id === S.lens && !o.force)) return;
    S.lens = id;
    if (!o.keepFilter) S.filter = null;
    const k = M.LENSES.findIndex((l) => l.id === id);
    if (seg && seg.index() !== k) seg.pick(k);
    if (strip) strip(k);
    if (!S.m) return;
    if (list) list.reset();
    restyle(480);
    legend();
    if (S.goal && S.view === "map" && far() && !S.small && S.sel < 0) { if (column(S.goal, boxes(false)) !== S.goal) refit(420); else S.rects = boxes(); }
    if (S.sel >= 0) { peek(); label(S.sel); } else resting();
    if (S.view === "list") table();
    keep();
  }

  function resting() {
    const f = S.field;
    let best = -1, top = -1;
    for (let i = 0; i < f.n; i++) { const p = M.strengthOf(lensNow(), S.values[i]); if (S.held[i] || !real(p)) continue; const q = Math.abs(p) * (1 + Math.log(1 + f.r[i])); if (q > top) { top = q; best = i; } }
    S.rest = best;
    if (best >= 0 && S.sel < 0) label(best);
  }

  function setMinute(m, o = {}) {
    if (!S.session) return;
    const prev = S.minute === null ? null : M.readAtMinute(S.session, S.minute), to = m === null ? null : clamp(m, S.session.open, S.session.end), k = to === null ? null : M.readAtMinute(S.session, to), flip = (S.minute === null) !== (to === null);
    S.minute = to;
    S.embers = to === null ? (S.lens === "flow" ? S.embers : []) : M.embersAt(S.field, S.session, to);
    bar.paint({ minute: to, playing: S.playing, tally: M.tally(S.session, to === null ? S.session.end : to) });
    if (flip || prev !== k || o.force) { restyle(o.ms === undefined ? 360 : o.ms); legend(); if (S.sel >= 0) peek(); if (S.view === "list") table(); } else $("fldStamp").textContent = to === null ? $("fldStamp").textContent : "Replay \u00b7 " + F.tick(to) + " TRT";
    wake();
    if (!S.playing) keep();
  }

  function play(on) {
    if (!S.session) return;
    S.playing = on;
    jobs.delete("play");
    clearTimeout(S.timer);
    const span = S.session.close - S.session.open, finish = () => { S.playing = false; setMinute(S.session.end); };
    if (on) {
      if (S.view !== "map") setView("map");
      if (S.minute === null || S.minute >= S.session.end - 0.5) setMinute(S.session.open, { ms: 260 });
      if (still()) {
        const step = () => { if (!S.playing) return; const next = S.minute + 15; if (next >= S.session.end) { finish(); return; } setMinute(next); S.timer = setTimeout(step, STEP_MS); };
        S.timer = setTimeout(step, STEP_MS);
      } else {
        let last = null;
        run("play", (now) => {
          if (!S.playing) return false;
          const dt = last === null ? 0 : Math.min(100, now - last);
          last = now;
          const next = S.minute + dt / 1000 * span / PLAY_S;
          if (next >= S.session.end) { finish(); return false; }
          setMinute(next);
          return true;
        });
      }
    }
    setMinute(S.minute);
  }

  function setView(name) {
    const to = name === "list" || FORCED.matches ? "list" : "map";
    if (to === S.view && root.dataset.view === to) return;
    S.view = to;
    root.dataset.view = to;
    $("fldList").hidden = to !== "list";
    if (sides && sides.index() !== (to === "list" ? 1 : 0)) sides.pick(to === "list" ? 1 : 0);
    $("fldViewB").setAttribute("aria-pressed", String(to === "list"));
    if (S.m) legend();
    if (to === "list") { play(false); cancelAnimationFrame(raf); raf = 0; if (S.m) { table(); window.scrollTo(0, 0); } }
    else if (S.field) { measure(); refit(0); wake(); }
    keep();
  }

  function scope() {
    const own = S.view === "map" && S.v && S.m && S.cam.z >= 1.8 ? M.within(S.v, S.spot, { x: 0, y: 90, w: S.W, h: S.H - 190 }) : null, mark = own ? own.join() : "";
    if (mark === S.scopeKey) return;
    S.scopeKey = mark;
    S.scope = own ? new Set(own) : null;
    words();
  }

  let kept = 0;
  function keep() {
    clearTimeout(kept);
    kept = setTimeout(() => {
      scope();
      const z = S.cam.z, text = M.writeHash({ lens: S.lens, v: S.view, z, c: [S.cam.x, S.cam.y], s: S.sel >= 0 ? S.field.t[S.sel] : S.want || null, m: S.minute, f: S.filter ? S.filter.map((q) => Math.round(q * 1000) / 10) : null, since: S.since });
      const url = location.pathname + location.search + text;
      if (url !== location.pathname + location.search + location.hash) history.replaceState(null, "", url);
    }, 220);
  }

  function obey(first) {
    const o = M.readHash(location.hash);
    S.since = o.since === "close" ? "close" : "read";
    S.filter = o.f ? [clamp(o.f[0] / 100, 0, 1), clamp(o.f[1] / 100, 0, 1)] : null;
    if (o.lens && o.lens !== S.lens) setLens(o.lens, { keepFilter: true, force: true }); else if (!o.lens && !first) setLens("move", { keepFilter: true, force: true });
    if (!S.field) return;
    const i = o.s ? S.field.at.get(o.s) : undefined;
    S.want = o.s && i === undefined ? o.s : null;
    if (S.m) { restyle(first ? 0 : 260); legend(); }
    select(i === undefined ? -1 : i);
    if (o.z !== null) { const cam = M.held({ x: o.c ? o.c[0] : 0, y: o.c ? o.c[1] : 0, z: o.z }, S.spot); if (first) S.cam = cam; else fly(cam); } else if (!first) whole(); else if (i !== undefined && !o.c && S.small) reveal(i, 2.4);
    if (S.session && (o.m !== null || S.minute !== null)) setMinute(o.m, { ms: first ? 0 : 260 });
    setView(o.v === "list" ? "list" : "map");
    keep();
  }

  function pointers() {
    const down = new Map();
    let last = null, moved = 0, trail = [], tap = null, stay = null, deaf = 0;
    const spot = (e) => { const r = plane.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const over = (o, x, y) => x > o.x - 3 && y > o.y - 3 && x < o.x + o.w + 3 && y < o.y + o.h + 3;
    const aim = (x, y) => {
      const on = M.pick(S.v, S.spot, S.look.rad, S.min, x, y, 0.5);
      if (on >= 0) { stay = null; return { i: on, to: null }; }
      if (!stay || stay.cam !== S.cam || !over(stay, x, y)) { const o = S.placed.find((q) => (q.i >= 0 || q.kind === "sector" || q.kind === "group") && over(q, x, y)); stay = o ? { ...o, cam: S.cam } : null; }
      return stay ? { i: stay.i, to: stay.i < 0 ? stay : null } : { i: M.pick(S.v, S.spot, S.look.rad, S.min, x, y, COARSE.matches ? 22 : 9), to: null };
    };
    const enter = (o) => {
      const k = Number(o.key.slice(1)), f = S.field, group = o.kind === "group", own = group ? f.groups[k].m : f.sec.flatMap((q, i) => (q === k ? [i] : [])), to = M.frameOf(S.spot, own, group ? 0 : 0.1, group ? 3 : 1.9, group ? 7 : 4);
      if (to) fly(to);
    };
    const zoomAt = (x, y, k) => {
      const z = clamp(S.cam.z * k, M.ZOOM_MIN, M.ZOOM_MAX), px = S.v.planeX(x), py = S.v.planeY(y), s = S.fit.s0 * z;
      S.cam = M.held({ x: px - (x - S.fit.ox) / s, y: py - (y - S.fit.oy) / s, z }, S.spot);
      S.v = M.viewOf(S.fit, S.cam);
      S.zGoal = z;
      wake();
    };
    const spin = { left: 0, x: 0, y: 0 };
    const rest = () => { if (S.sel >= 0) restyle(200); keep(); };
    plane.addEventListener("wheel", (e) => {
      if (!S.v) return;
      e.preventDefault();
      jobs.delete("cam");
      const [x, y] = spot(e), dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 200 : 1);
      const by = -clamp(dy, -160, 160) * (e.ctrlKey ? 0.0095 : 0.0021);
      if (still()) { zoomAt(x, y, Math.exp(by)); rest(); return; }
      spin.left += by;
      spin.x = x;
      spin.y = y;
      if (jobs.has("wheel")) return;
      let at = null;
      run("wheel", (now) => {
        const dt = at === null ? 16 : Math.min(48, now - at), take = Math.abs(spin.left) < 0.002 ? spin.left : spin.left * (1 - Math.exp(-dt / 55));
        at = now;
        spin.left -= take;
        zoomAt(spin.x, spin.y, Math.exp(take));
        if (spin.left !== 0) return true;
        rest();
        return false;
      });
    }, { passive: false });
    plane.addEventListener("pointerdown", (e) => {
      if (!S.v || e.button) return;
      for (const name of ["coast", "cam", "wheel"]) jobs.delete(name);
      spin.left = 0;
      down.set(e.pointerId, spot(e));
      try { plane.setPointerCapture(e.pointerId); } catch (_) {}
      if (down.size === 1) { last = spot(e); moved = 0; trail = [[e.timeStamp, ...last]]; }
    });
    plane.addEventListener("pointermove", (e) => {
      if (!S.v) return;
      const p = spot(e);
      if (!down.has(e.pointerId)) {
        if (e.pointerType !== "mouse") return;
        const a = aim(p[0], p[1]);
        plane.toggleAttribute("data-over", a.i >= 0 || a.to !== null);
        point(a.i);
        return;
      }
      if (down.size === 2) {
        const [other] = [...down].filter(([id]) => id !== e.pointerId).map(([, q]) => q), q = down.get(e.pointerId), was = Math.hypot(q[0] - other[0], q[1] - other[1]), is = Math.hypot(p[0] - other[0], p[1] - other[1]), mx = (p[0] + other[0]) / 2, my = (p[1] + other[1]) / 2, ox = (q[0] + other[0]) / 2, oy = (q[1] + other[1]) / 2;
        down.set(e.pointerId, p);
        S.cam = M.held({ x: S.cam.x - (mx - ox) / S.v.s, y: S.cam.y - (my - oy) / S.v.s, z: S.cam.z }, S.spot);
        S.v = M.viewOf(S.fit, S.cam);
        if (was > 8) zoomAt(mx, my, is / was);
        moved = 99;
        return;
      }
      down.set(e.pointerId, p);
      const dx = p[0] - last[0], dy = p[1] - last[1];
      moved += Math.hypot(dx, dy);
      last = p;
      if (moved < 5) return;
      plane.setAttribute("data-drag", "");
      trail.push([e.timeStamp, ...p]);
      if (trail.length > 6) trail.shift();
      S.cam = M.held({ x: S.cam.x - dx / S.v.s, y: S.cam.y - dy / S.v.s, z: S.cam.z }, S.spot);
      S.v = M.viewOf(S.fit, S.cam);
      point(-1);
      wake();
    });
    const up = (e) => {
      if (!down.delete(e.pointerId)) return;
      plane.removeAttribute("data-drag");
      if (down.size) { last = [...down.values()][0]; trail = []; return; }
      if (moved >= 5) {
        const a = trail[0], b = trail[trail.length - 1], dt = a && b ? b[0] - a[0] : 0;
        if (dt > 0 && dt < 200 && e.timeStamp - b[0] < 60 && !still()) coast((b[1] - a[1]) / dt, (b[2] - a[2]) / dt);
        keep();
        return;
      }
      if (e.type === "pointercancel" || e.timeStamp < deaf) return;
      const p = spot(e), { i, to } = aim(p[0], p[1]), again = tap && e.timeStamp - tap.at < 320 && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) < 26;
      tap = again ? null : { at: e.timeStamp, p };
      if (again) {
        if (i >= 0) { select(i, { dive: true }); return; }
        const z = Math.min(M.ZOOM_MAX, S.cam.z * 2.4), s = S.fit.s0 * z;
        fly({ x: S.v.planeX(p[0]) - (p[0] - S.fit.ox) / s, y: S.v.planeY(p[1]) - (p[1] - S.fit.oy) / s, z });
        return;
      }
      if (i >= 0) { select(i); cursor.focus({ preventScroll: true }); } else if (to) { deaf = e.timeStamp + 360; tap = null; enter(to); } else if (S.sel >= 0) select(-1);
    };
    plane.addEventListener("pointerup", up);
    plane.addEventListener("pointercancel", up);
    plane.addEventListener("pointerleave", () => { if (down.size) return; stay = null; plane.removeAttribute("data-over"); point(-1); });
    const coast = (vx, vy) => {
      let at = null;
      run("coast", (now) => {
        const dt = at === null ? 16 : Math.min(48, now - at);
        at = now;
        const decay = Math.exp(-dt / 210);
        S.cam = M.held({ x: S.cam.x - vx * dt / (S.fit.s0 * S.cam.z), y: S.cam.y - vy * dt / (S.fit.s0 * S.cam.z), z: S.cam.z }, S.spot);
        vx *= decay;
        vy *= decay;
        if (Math.hypot(vx, vy) > 0.02) return true;
        keep();
        return false;
      });
    };
    const step = (k) => { if (S.fit) fly({ x: S.cam.x, y: S.cam.y, z: S.cam.z * k }); };
    $("fldIn").addEventListener("click", () => step(1.7));
    $("fldOut").addEventListener("click", () => step(1 / 1.7));
    $("fldAll").addEventListener("click", () => { whole(); cursor.focus({ preventScroll: true }); });
    cursor.addEventListener("click", (e) => { if (e.detail === 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); });
    cursor.addEventListener("dragstart", (e) => e.preventDefault());
  }

  function keys() {
    plane.addEventListener("keydown", (e) => {
      if (!S.v || e.altKey || e.metaKey || e.ctrlKey) return;
      const from = S.sel >= 0 ? S.sel : S.rest;
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        if (S.sel < 0) { select(from); return; }
        const j = M.neighbour(S.spot, from, e.key, (q) => inside(q));
        if (j >= 0) { select(j); if (covered(j)) reveal(j); }
      } else if (e.key === "+" || e.key === "=") { e.preventDefault(); if (from >= 0) reveal(from, Math.min(M.ZOOM_MAX, S.cam.z * 1.7)); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); fly({ x: S.cam.x, y: S.cam.y, z: S.cam.z / 1.7 }); }
      else if (e.key === "0" || e.key === "Home") { e.preventDefault(); whole(); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open], :popover-open")) return;
      const el = document.activeElement, typing = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (e.key === "Escape" && !typing && S.view === "map") {
        if (S.cam.z > 1.02 || Math.abs(S.cam.x) > 1 || Math.abs(S.cam.y) > 1) { e.preventDefault(); if (S.sel >= 0 && S.cam.z <= 1.35) select(-1); whole(); } else if (S.sel >= 0) { e.preventDefault(); select(-1); cursor.focus({ preventScroll: true }); }
      } else if (e.key === " " && !typing && (el === document.body || plane.contains(el)) && S.view === "map" && S.session) { e.preventDefault(); play(!S.playing); }
      else if (!typing && S.view === "map" && S.field && /^[a-z]$/i.test(e.key) && (el === document.body || root.contains(el))) { e.preventDefault(); root.setAttribute("data-find", ""); const q = $("fldQ"); q.focus({ preventScroll: true }); q.value = e.key; q.dispatchEvent(new Event("input")); }
    });
  }

  function finder() {
    const q = $("fldQ"), box = $("fldHits");
    let hits = [], at = 0;
    const close = () => { box.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); };
    const shut = () => { close(); q.value = ""; root.removeAttribute("data-find"); };
    const mark = () => { [...box.children].forEach((c, k) => { if (c.id) c.setAttribute("aria-selected", String(k === at)); }); if (hits.length) q.setAttribute("aria-activedescendant", "fldHit" + at); else q.removeAttribute("aria-activedescendant"); };
    const away = () => { const text = q.value.trim().toUpperCase(); if (/^[A-Z][A-Z0-9.-]{0,9}$/.test(text)) location.href = "/flows/ticker/?t=" + encodeURIComponent(text); };
    const go = (i) => { shut(); if (S.view === "map") { select(i, { dive: true }); cursor.focus({ preventScroll: true }); } else { select(i); const row = $("fldList").querySelector('tr[data-i="' + i + '"]'); if (row) row.scrollIntoView({ block: "center" }); } };
    q.addEventListener("input", () => {
      const text = q.value.trim().toUpperCase();
      hits = M.find(S.field, UI.asset ? UI.asset.name : null, text, S.small ? 5 : 7);
      at = 0;
      if (!text) { close(); return; }
      box.replaceChildren(...(hits.length ? hits.map((i, k) => h("li", { class: "fld-hit", role: "option", id: "fldHit" + k, "aria-selected": "false", onpointerdown: (e) => { e.preventDefault(); go(i); } }, UI.asset ? UI.asset.mark(S.field.t[i], { size: 22 }) : h("span"), h("b", null, S.field.t[i]), h("span", null, (UI.asset && UI.asset.name(S.field.t[i])) || (S.field.sec[i] >= 0 ? S.field.sectors[S.field.sec[i]] : ""))))
        : [h("li", { class: "fld-hit fld-none", role: "option", id: "fldHit0", "aria-selected": "true", onpointerdown: (e) => { e.preventDefault(); away(); } }, /^[A-Z][A-Z0-9.-]{0,9}$/.test(text) ? "Not on the field. Open " + text + " instead." : "No name matches.")]));
      box.hidden = false;
      q.setAttribute("aria-expanded", "true");
      mark();
    });
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (hits.length) { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; mark(); } }
      else if (e.key === "Enter") { e.preventDefault(); if (hits.length) go(hits[at]); else away(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut(); cursor.focus({ preventScroll: true }); }
    });
    q.addEventListener("blur", () => { close(); if (S.small && !q.value) root.removeAttribute("data-find"); });
  }

  const drawn = (d) => { const v = UI.s("svg", { class: "ui-g", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" }); UI.s("path", { d }, v); return v; };
  function controls() {
    const items = M.LENSES.map((l) => ({ label: l.label, title: l.unit }));
    seg = UI.segmented("Lens", items, null, M.LENSES.findIndex((l) => l.id === S.lens));
    const hear = () => setLens(M.LENSES[seg.index()].id);
    seg.addEventListener("click", hear);
    seg.addEventListener("keydown", hear);
    seg.classList.add("fld-seg");
    sides = UI.segmented("View", [{ label: "Map" }, { label: "List" }], null, 0);
    const turn = () => setView(sides.index() ? "list" : "map");
    sides.addEventListener("click", turn);
    sides.addEventListener("keydown", turn);
    sides.classList.add("fld-sides");
    const search = h("button", { type: "button", class: "fld-ib fld-sm", "aria-label": "Fly to a name", onclick: () => { root.setAttribute("data-find", ""); $("fldQ").focus(); } }, drawn("M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM12 11.2v1.6"));
    const view = h("button", { type: "button", class: "fld-ib fld-sm", id: "fldViewB", "aria-label": "Show as a list", "aria-pressed": "false", onclick: () => setView(S.view === "list" ? "map" : "list") }, drawn("M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4 6.5h.6M4 12h.6M4 17.5h.6"));
    $("fldTools").replaceChildren(seg, sides, search, view);

    const wheel = h("div", { class: "fld-strip", role: "tablist", "aria-label": "Lens" }), tabs = M.LENSES.map((l, k) => h("button", { type: "button", role: "tab", "aria-selected": String(l.id === S.lens), tabindex: l.id === S.lens ? "0" : "-1", onclick: () => setLens(l.id) }, l.label));
    wheel.append(...tabs);
    $("fldLens").replaceChildren(wheel);
    let quiet = 0, wait = 0;
    const centre = (k, smooth) => { const b = tabs[k]; quiet = performance.now() + (smooth ? 500 : 90); wheel.scrollTo({ left: b.offsetLeft - (wheel.clientWidth - b.offsetWidth) / 2, behavior: smooth && !still() ? "smooth" : "instant" }); };
    strip = (k) => { tabs.forEach((b, q) => { b.setAttribute("aria-selected", String(q === k)); b.tabIndex = q === k ? 0 : -1; }); if (wheel.clientWidth) centre(k, true); };
    wheel.addEventListener("scroll", () => {
      clearTimeout(wait);
      wait = setTimeout(() => {
        if (performance.now() < quiet) return;
        const mid = wheel.scrollLeft + wheel.clientWidth / 2;
        let best = 0;
        tabs.forEach((b, k) => { if (Math.abs(b.offsetLeft + b.offsetWidth / 2 - mid) < Math.abs(tabs[best].offsetLeft + tabs[best].offsetWidth / 2 - mid)) best = k; });
        if (M.LENSES[best].id !== S.lens) setLens(M.LENSES[best].id);
      }, 90);
    }, { passive: true });
    wheel.addEventListener("keydown", (e) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!by) return;
      e.preventDefault();
      const k = (M.LENSES.findIndex((l) => l.id === S.lens) + by + tabs.length) % tabs.length;
      setLens(M.LENSES[k].id);
      tabs[k].focus({ preventScroll: true });
    });
    requestAnimationFrame(() => { if (wheel.clientWidth) centre(M.LENSES.findIndex((l) => l.id === S.lens), false); });

    key = B.keyPanel($("fldKey"), (range) => { S.filter = range; restyle(120); legend(); if (S.view === "list") table(); keep(); });
    bar = B.timePanel({ play: () => play(!S.playing), now: () => { play(false); setMinute(null); $("fldPlay").focus({ preventScroll: true }); }, seek: (m) => { if (S.playing) play(false); setMinute(m, { ms: 160 }); } });
    list = B.listPanel($("fldList"), { pick: (i) => select(i === S.sel ? -1 : i), lens: setLens });
    crown = B.topPanel($("fldTop"), { pick: (i) => { select(i); cursor.focus({ preventScroll: true }); }, point });
    const dlg = $("fldInfoDlg");
    $("fldInfoBtn").addEventListener("click", () => { about(); dlg.showModal(); });
    $("fldInfoX").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  }

  function about() {
    const f = S.field, t = f && f.truth, say = t ? t[S.shape || "wide"] : null;
    $("fldInfoB").replaceChildren(...[
      h("p", null, "Each light is a name. Names whose daily moves track each other, beyond the market, sit close together. A line joins two such names."),
      say && real(say.near) ? h("p", null, F.pct(say.near, 0) + " of a name's closest partners are among its " + t.k + " nearest lights. By chance it would be " + F.pct(t.chance, 1) + ".") : null,
      h("p", null, "Area is market value. In Flow it is the session's option premium, for the names read live."),
      h("dl", null, [
        ["Move", "The move in the name's own typical days."], ["Flow", "Call premium less put premium, over all of it."], ["Volatility", "Implied volatility against its own past year."],
        ["Premium", "Implied volatility less the last 20 sessions' realised."], ["Dealers", "Dealer gamma per 1% move over daily dollar volume, on the feed's convention."], ["Reports", "Trading sessions to the next earnings report."],
      ].map(([a, b]) => [h("dt", null, a), h("dd", null, b)])),
      h("p", null, "A bar places a name among all names. A ring holds an older reading. In the replay, a flare is a flagged window, its area the premium. Index and index-fund windows flare at the centre."),
      S.windows && S.windows.rows.length ? h("p", null, S.windows.full ? "The replay holds the day's " + F.int(S.windows.rows.length) + " largest flagged windows, each " + F.money(S.windows.floor, false, 1) + " or more." : "The replay holds every flagged window read so far, " + F.int(S.windows.rows.length) + ".") : null,
      h("p", null, "Drag to pan, scroll or pinch to zoom, double-click to dive. Type a ticker to fly to it. Space plays the session."),
    ].filter(Boolean));
  }

  function wait(text, retry) {
    const box = $("fldWait");
    box.hidden = !text;
    if (!text) return;
    box.replaceChildren(h("p", null, text, retry ? h("br") : null, retry ? h("button", { type: "button", onclick: () => { wait("Placing every name\u2026"); load(); } }, "Try again") : null));
    status.textContent = text;
  }

  function join() {
    if (!S.field || !S.uni) return;
    S.cols = M.columns(S.field, S.uni);
    const env = S.env, body = (k) => (env && env.keys ? UI.liveBody(env, k) : null), strips = S.streamed || body("strips");
    S.live = M.liveRows(S.field, strips);
    S.m = M.measures(S.cols, S.live);
    S.flow = null;
    for (const l of M.LENSES) S.rank[l.id] = M.ranked(S.m.fresh && (l.id === "move" || l.id === "flow") ? S.m[l.id].filter((_, i) => S.m.on[i]) : S.m[l.id]);
    const alerts = body("alerts");
    S.series = body("strips:series");
    S.lead = alerts && Array.isArray(alerts.rows) && alerts.rows.length ? alerts : S.night;
    S.readAt = strips && strips.fresh ? strips.fresh.readAt : null;
    record();
  }

  function record() {
    const sent = UI.rt && typeof UI.rt.alerts === "function" && UI.rt.feeds("fl") ? UI.rt.alerts().rows || [] : [], windows = M.windowsOf(S.field, M.withSent(S.lead, sent, S.m.day)), day = windows.day || S.m.day, readAt = windows.readAt && S.readAt > windows.readAt ? S.readAt : windows.readAt || (sent.length ? S.readAt : null);
    S.windows = windows;
    S.session = day && windows.rows.length ? M.sessionOf(day, windows, S.series, readAt, HALF.has(day) ? 210 : 390) : null;
    const sorted = windows.rows.map((r) => r.p).sort((a, b) => b - a);
    S.loud = sorted.length ? sorted[Math.min(sorted.length - 1, S.small ? 14 : 34)] : Infinity;
    bar.load(S.session);
  }

  const clock = () => { if (S.session) bar.paint({ minute: S.minute, playing: S.playing, tally: M.tally(S.session, S.minute === null ? S.session.end : S.minute) }); };

  function show(first) {
    if (!S.m || !S.painter) return;
    root.dataset.state = "ok";
    measure();
    if (first) S.look = null;
    if (S.minute === null) S.embers = [];
    restyle(first ? 0 : 420);
    legend();
    resting();
    clock();
    fog();
    wait(null);
    const room = boxes(false).map((r) => [r.x, r.y, r.w, r.h].map(Math.round).join()).join("|");
    if (first || !S.fit || room !== S.room) { S.room = room; refit(0); }
    if (S.sel >= 0) peek();
    if (S.view === "list") table(!first);
    status.textContent = "The field: " + F.int(S.field.n) + " names. " + $("fldSaid").textContent;
    wake();
  }

  function mind(a, b) { return a && b && a.sessionDate && b.sessionDate && a.sessionDate !== b.sessionDate; }

  function load() {
    const fail = (name) => (e) => { S.faults[name] = String(e && e.message || e); return null; };
    const nightly = Promise.all([get("/api/flows/field").catch(fail("field")), get("/api/flows/universe?cols=" + COLS).catch(fail("universe"))]);
    const live = Promise.all([get("/api/flows/lk?k=" + LIVE).catch(fail("live")), get("/api/flows/flowalerts").catch(fail("night"))]);
    if (UI.asset) UI.asset.load().then(() => { wake(); if (S.m) legend(); if (S.sel >= 0) { peek(); label(S.sel); } if (S.view === "list" && S.m) table(true); });
    nightly.then(([field, uni]) => {
      const f = M.decode(field);
      if (!f) {
        root.dataset.state = "failed";
        wait(field && field.status === "pending" ? "The field is drawn after the first nightly run." : "The field could not be read.", !(field && field.status === "pending"));
        return;
      }
      S.field = f;
      S.uni = uni && uni.status === "ok" ? uni : { status: "none" };
      if (S.uni.status !== "ok") { root.dataset.state = "failed"; wait("The names' figures could not be read.", true); return; }
      if (mind(field, uni)) S.faults.days = field.sessionDate + " " + uni.sessionDate;
      if (!S.painter) painterFor(plane.dataset.paint || "auto");
      if (!S.painter) { root.dataset.state = "failed"; wait("This browser cannot draw the field.", false); return; }
      let done = false;
      const begin = () => { join(); show(true); if (!done) { done = true; obey(true); dawn(); } wake(); };
      let first = true;
      const soon = setTimeout(() => { first = false; begin(); }, 350);
      live.then(([env, night]) => { S.env = env; S.night = night; clearTimeout(soon); if (first) begin(); else { join(); show(false); if (M.readHash(location.hash).m !== null && S.minute === null) setMinute(M.readHash(location.hash).m, { ms: 0 }); } follow(); });
    });
  }

  let followed = false;
  function follow() {
    if (followed) return;
    followed = true;
    if (UI.rt && typeof UI.rt.connect === "function") {
      UI.rt.connect({ topics: ["px", "fl"], primary: ["px"] });
      let due = 0;
      UI.rt.on("px", () => { clearTimeout(due); due = setTimeout(() => { if (!UI.rt.feeds("px")) return; S.streamed = UI.rt.strips(); if (S.streamed && S.minute === null) { join(); show(false); } }, 900); });
      UI.rt.on("fl", () => {
        const had = new Set(S.windows ? S.windows.rows.map((r) => r.key) : []);
        record();
        const more = S.windows.rows.filter((r) => !had.has(r.key));
        clock();
        if (!more.length) return;
        fog();
        if (S.view === "list") table(true); else wake();
        arrive(more);
      });
    }
    if (UI.heartbeat) UI.heartbeat({ keys: ["strips", "alerts"], nightly: ["meta"], page: "field", onChange: (changed) => { if (changed.includes("meta")) { load(); return; } get("/api/flows/lk?k=" + LIVE).then((env) => { const old = new Set(S.windows ? S.windows.rows.map((r) => r.key) : []); S.env = env; if (S.minute !== null) { const m = S.minute; join(); setMinute(Math.min(m, S.session ? S.session.end : m), { force: true }); return; } join(); show(false); arrive(S.windows.rows.filter((r) => !old.has(r.key)).slice(-12)); }).catch(() => {}); } });
  }

  function arrive(rows) {
    if (!rows.length || S.minute !== null || still() || S.view !== "map") return;
    const now = performance.now();
    rows.slice(-12).forEach((r, k) => S.arrivals.push({ r, t0: now + k * 140 }));
    run("arrive", (t) => { S.arrivals = S.arrivals.filter((a) => t - a.t0 < 1900); return S.arrivals.length > 0; });
  }

  S.inkX = inkC.getContext("2d");
  S.ink = readInk();
  if (!S.inkX) { wait("This browser cannot draw the field.", false); return; }
  const hash = M.readHash(location.hash);
  if (hash.lens) S.lens = hash.lens;
  controls();
  pointers();
  keys();
  finder();
  new ResizeObserver(() => { if (!S.field || S.view !== "map" || !S.m) return; if (measure()) { bar.size(); legend(); refit(0); if (S.look) paint(performance.now()); } }).observe(plane);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { N.forget(); if (S.fit) refit(0); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (S.playing) play(false); } else wake(); });
  window.addEventListener("hashchange", () => obey(false));
  FORCED.addEventListener("change", () => setView(FORCED.matches ? "list" : "map"));
  load();

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, {
    field: Object.freeze({
      state: () => ({ lens: S.lens, view: S.view, sel: S.sel >= 0 ? S.field.t[S.sel] : null, figure: S.figure >= 0 ? S.field.t[S.figure] : null, minute: S.minute, playing: S.playing, cam: { ...S.cam }, filter: S.filter, paints: S.paints, moving: jobs.size, painter: S.painter ? S.painter.kind : null, shape: S.shape, faults: { ...S.faults } }),
      view: () => (S.v ? { s: S.v.s, k: S.v.k, x: S.v.x, y: S.v.y, z: S.v.z, ox: S.v.ox, oy: S.v.oy, W: S.W, H: S.H, s0: S.fit.s0 } : null),
      light: (t) => { const i = S.field ? S.field.at.get(t) : undefined; return i === undefined || !S.v ? null : { i, x: S.v.toX(S.spot.x[i]), y: S.v.toY(S.spot.y[i]), r: Math.max(S.min, S.look.rad[i] * S.v.k), rgb: Array.from(S.look.rgb.slice(i * 3, i * 3 + 3)), glow: S.look.glow[i], alpha: S.look.alpha[i], ring: S.look.ring[i], value: S.values[i] }; },
      labels: () => S.placed.slice(), boxes: () => boxes(), read: (x, y) => S.painter.read(x, y, S.dpr), repaint: (kind) => { painterFor(kind); measure(); refit(0); paint(performance.now()); return S.painter.kind; }, frame: () => paint(performance.now()),
    }),
  }));
})();
