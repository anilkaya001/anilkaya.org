(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel, Q = UI && UI.fieldRead, P = UI && UI.fieldPaint, N = UI && UI.fieldInk, B = UI && UI.fieldPanels;
  const $ = (id) => document.getElementById(id), root = $("fld");
  if (!UI || !M || !Q || !P || !N || !B || !UI.lux || !root || UI.field) return;
  const { h, F } = UI, { real, clamp, mix, soft } = M, { READ, HELD } = Q;
  const COLS = "t,px,chg,mcap,sig,ivp,vrp,tilt,gexAdv,ed,rd,iv30", LIVE = "strips,strips:series,alerts", PLAY_S = 36, STEP_MS = 700, PULSE_MS = 900, PACKS = 3, FLARE_PX = 5, SIDE_HOT = 0.35, HUB_ROOM = 1.05;
  const plane = $("fldPlane"), cursor = $("fldCur"), status = $("fldStatus"), tabs = [...$("fldLens").querySelectorAll('[role="tab"]')], inkC = h("canvas", { class: "fld-c fld-ink", "aria-hidden": "true" });
  plane.insertBefore(inkC, cursor);
  const HALF = new Set((root.dataset.half || "").split(" ").filter(Boolean)), lengthOf = (day) => (HALF.has(day) ? 210 : 390), FORCED = matchMedia("(forced-colors: active)"), COARSE = matchMedia("(pointer: coarse)"), PHONE = matchMedia("(max-width: 899.98px)"), BRIEF = matchMedia("(max-width: 1199.98px)"), ROOMY = matchMedia("(min-width: 1200px) and (min-height: 1200px)");
  const still = () => UI.reduced(), set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const get = (url) => fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); });

  const S = {
    READ, field: null, uni: null, env: null, night: null, streamed: null, clock: null, cols: null, live: null, m: null, windows: null, session: null, series: null, lead: null,
    lens: "move", lensNow: M.lensOf("move"), view: "map", filter: null, sel: -1, group: -1, hover: -1, trace: -1, rest: -1, want: null, due: null, minute: null, mark: "now", playing: false, zGoal: 1,
    reads: new Map(), ranks: new Map(), R: null, packs: [], told: -1, packAt: [], sectorAt: [], hub: [], hubDay: "", tops: new Set(), stay: new Set(), placed: [],
    cam: { x: 0, y: 0, z: 1 }, fit: null, v: null, spot: null, shape: "", W: 0, H: 0, dpr: 1, min: 1.2, small: false, big: false, rects: [],
    look: null, sure: null, flow: null, seq: 0, ties: null, flares: [], embers: [], warm: [], arrivals: [], loud: Infinity, paints: 0, ink: null, inkX: null, sign: "", turn: 0, inks: 0, loudly: false, painter: null, faults: {},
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
    if (still() || S.view !== "map" || !(ms > 0)) { jobs.delete(name); step(1); if (done) done(); wake(); return; }
    let t0 = null;
    run(name, (now) => { if (t0 === null) t0 = now; const k = clamp((now - t0) / ms, 0, 1); step(ease(k)); if (k >= 1 && done) done(); return k < 1; });
  };

  function readInk() {
    const probe = h("i", { hidden: true });
    root.append(probe);
    const css = (name) => { probe.style.color = "var(" + name + ")"; return getComputedStyle(probe).color; };
    const rgb = (name) => (css(name).match(/[\d.]+/g) || [128, 128, 128]).slice(0, 3).map((v) => Number(v) / 255), lerp = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
    const ground = rgb("--lx-void"), ramp = (base, hot, mark) => [mark ? rgb(mark) : lerp(ground, rgb(base), 0.72), rgb(base), mark ? lerp(rgb(base), rgb(hot), SIDE_HOT) : rgb(hot)];
    const out = {
      quiet: rgb("--s-gray"), white: rgb("--white"), line: rgb("--ice-hot"), up: ramp("--up", "--up-hot", "--up-mark"), down: ramp("--down", "--down-hot", "--down-mark"), cool: ramp("--ice", "--ice-hot"), warm: ramp("--warn", "--amber-hot"),
      l1: css("--label-1"), l2: css("--label-2"), l3: css("--label-3"), coin: css("--on-accent"), upInk: css("--num-up-b"), downInk: css("--num-down-b"), coolInk: css("--ice-hot"), warmInk: css("--amber-hot"),
      halo: "rgba(" + ground.map((v) => F.int(v * 255)).join(",") + ",.86)", family: getComputedStyle(root).fontFamily || "sans-serif",
    };
    probe.remove();
    return out;
  }
  S.font = (weight, px) => weight + " " + px + "px " + S.ink.family;

  const rampOf = (lens, v) => (lens.kind === "sign" ? (v > 0 ? S.ink.up : S.ink.down) : lens.id === "reports" ? S.ink.warm : lens.kind === "ice" || v > 0 ? S.ink.cool : S.ink.warm);
  function tint(lens, v, out, q) {
    const heat = M.heatOf(lens, v, S.m.hz);
    if (!(heat > 0)) { for (let c = 0; c < 3; c++) out[q + c] = S.ink.quiet[c]; return 0; }
    const [a, b, d] = rampOf(lens, v), low = heat < 0.5, f = low ? heat * 2 : heat * 2 - 1, from = low ? a : b, to = low ? b : d;
    for (let c = 0; c < 3; c++) out[q + c] = from[c] + (to[c] - from[c]) * f;
    return heat;
  }
  const cssOf = (lens, v) => { const o = [0, 0, 0]; tint(lens, v, o, 0); return "rgb(" + o.map((x) => F.int(x * 255)).join(" ") + ")"; };

  const readingOf = (id) => { let r = S.reads.get(id); if (!r) { r = Q.reading(S.field, S.m, M.lensOf(id), S.session, S.minute); S.reads.set(id, r); } return r; };
  const rankOf = (id) => { let r = S.ranks.get(id); if (!r) { r = M.ranked(Array.from(readingOf(id).values)); S.ranks.set(id, r); } return r; };
  const stale = () => { S.reads.clear(); S.ranks.clear(); };
  const inside = (i) => !S.filter || (S.R.state[i] === READ && Q.inside(S.lensNow, S.filter, S.R.values[i]));
  const nightly = () => F.day(S.m.night || "");
  S.held = (i) => S.R.state[i] !== READ;
  S.shown = (i) => (S.R.state[i] === READ ? S.lensNow.say(S.R.values[i]) : S.R.state[i] === HELD ? S.lensNow.say(S.R.past[i]) + ", " + nightly() : "");

  function gather() {
    const R = S.R = readingOf(S.lens), lens = S.lensNow = R.lens;
    S.packs = S.filter ? [] : Q.standing(R, S.small ? 2 : PACKS).map((g) => ({ k: g.k, name: Q.pack(R, g), said: lens.say(g.v), part: Q.part(g, S.small), v: g.v }));
    S.told = S.filter ? -1 : Q.furthest(R);
    S.hub = Q.hubSaid(R);
    S.hubDay = R.live ? "" : F.day(S.m.day || "");
    S.tops = new Set(M.standouts(lens, R.values, (i) => R.state[i] === READ && inside(i), S.field.r, (M.signedKind(lens) ? 2 : 4) / (S.small ? 2 : 1)).flat());
  }

  const byFlow = () => S.lens === "flow" && S.m !== null && S.m.liveN > 0;
  function flowSpot() {
    if (!S.flow || S.flow.shape !== S.shape) { const rad = M.flowRadii(S.m.prem, S.field.size.rMin); S.flow = { shape: S.shape, rad, spot: M.nudge(S.field[S.shape], rad, S.field.size.rMin) }; }
    return S.flow;
  }
  function stand() {
    const to = byFlow() ? flowSpot().spot : S.field[S.shape];
    if (to === S.spot) return;
    S.spot = to;
    S.packAt = S.field.groups.map((g) => (g.m.length ? M.coreOf(to, g.m) : null));
    tie(0);
  }

  function target() {
    const f = S.field, n = f.n, R = S.R, lens = S.lensNow, far = mix(0.3, 0.62, soft(2, 5, S.zGoal)), kin = S.sel >= 0 ? new Set([S.sel, ...f.partners[S.sel].map(([j]) => j)]) : S.group >= 0 ? new Set(f.groups[S.group].m) : null, sized = byFlow(), rad = sized ? flowSpot().rad : f.r;
    const t = { rgb: new Float32Array(n * 3), glow: new Float32Array(n), alpha: new Float32Array(n), rad: new Float32Array(n), ring: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      const st = R.state[i], heat = tint(lens, st === READ ? R.values[i] : NaN, t.rgb, i * 3);
      let a = st === READ ? (heat > 0 ? 0.74 + 0.26 * heat : 0.5) : st === HELD ? 0.2 : 0.14, g = heat > 0 ? 0.22 + 0.78 * heat : 0;
      if (R.late) { a *= 0.5; g = 0; }
      if (S.filter) { if (inside(i)) a = Math.max(a, 0.8); else { a = 0.08; g = 0; } }
      if (kin) { if (kin.has(i)) a = Math.max(a, S.sel >= 0 ? 0.78 : 0); else { a *= far; g *= far * 0.4; } }
      t.alpha[i] = a;
      t.glow[i] = g;
      t.rad[i] = rad[i];
      t.ring[i] = st === READ && !(sized && !(S.m.prem[i] > 0)) ? 0 : 1;
    }
    return t;
  }

  function restyle(ms) {
    if (!S.m) return;
    stand();
    gather();
    const to = S.sure = target();
    if (!S.look || !(ms > 0) || still()) { S.look = to; S.seq++; jobs.delete("look"); wake(); return; }
    const from = Object.fromEntries(Object.entries(S.look).map(([k, v]) => [k, v.slice()])), keys = Object.keys(to), own = S.look = Object.fromEntries(Object.entries(from).map(([k, v]) => [k, v.slice()]));
    glide("look", ms, (k) => { for (const key of keys) { const a = from[key], b = to[key], c = own[key]; for (let q = 0; q < b.length; q++) c[q] = a[q] + (b[q] - a[q]) * k; } S.seq++; });
  }

  function tie(ms) {
    const at = S.sel >= 0 ? S.sel : S.trace, firm = S.sel >= 0;
    jobs.delete("ties");
    if (at < 0) { S.ties = null; return; }
    const own = S.field.partners[at], x = S.spot.x[at], y = S.spot.y[at], core = Math.min(S.field.hub * S.spot.A, S.field.hub * S.spot.B) * HUB_ROOM;
    glide("ties", ms, (k) => {
      const parts = own.flatMap(([j, r]) => M.behind(x, y, mix(x, S.spot.x[j], k), mix(y, S.spot.y[j], k), core).map((s) => [s, 0.35 + 0.6 * r]));
      S.ties = { n: parts.length, seg: Float32Array.from(parts.flatMap(([s]) => s)), a: Float32Array.from(parts, ([, a]) => a), rgb: S.ink.line, w: firm ? 1.5 : 1.1, gain: firm ? 0.9 : 0.55 };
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
    if (still() || S.view !== "map") return;
    const to = S.sure, n = S.field.n, own = { ...to, alpha: new Float32Array(n), glow: new Float32Array(n) }, far = Float32Array.from(S.spot.x, (x, i) => 0.5 * Math.min(1, Math.hypot(x / S.spot.A, S.spot.y[i] / S.spot.B)));
    S.look = own;
    glide("look", 900, (k) => { for (let i = 0; i < n; i++) { const t = soft(far[i], far[i] + 0.5, k); own.alpha[i] = to.alpha[i] * t; own.glow[i] = to.glow[i] * t; } S.seq++; }, () => { S.look = to; S.seq++; });
  }

  function boxes() {
    const p = plane.getBoundingClientRect(), out = [];
    for (const [el, pad] of [[$("fldZoom"), 4], [$("fldNotes"), 2], [$("fldIdea"), 2], [PHONE.matches ? $("fldTools") : null, 4]]) {
      if (!el || !el.checkVisibility || !el.checkVisibility()) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) out.push({ x: r.left - p.left - pad, y: r.top - p.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 });
    }
    return out;
  }
  function refit(ms) {
    if (!S.spot) return;
    S.turn++;
    const side = S.small ? 6 : 14, to = M.fitView(S.spot, S.W, S.H, { l: side, r: side, t: S.small ? 8 : S.big ? 40 : S.H > 640 ? 22 : 12, b: S.small ? 8 : 12 }), from = S.fit, v = M.viewOf({ ...to }, { x: 0, y: 0, z: 1 }), hx = S.field.hub * S.spot.A * v.s, hy = S.field.hub * S.spot.B * v.s;
    S.rects = boxes();
    S.sectorAt = M.sectorSpots(S.field, S.spot, v, N.sectorSizes(S.inkX, S), [...S.rects, { x: v.toX(0) - hx, y: v.toY(0) - hy, w: hx * 2, h: hy * 2 }], S.small);
    if (!from || !(ms > 0) || from.W !== to.W || from.H !== to.H) { S.fit = to; S.v = M.viewOf(S.fit, S.cam); wake(); return; }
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
      img.onload = () => { c.ok = img.naturalWidth > 0; S.turn++; wake(); };
      img.src = "/flows/logo?t=" + encodeURIComponent(t) + "&v=" + v;
    }
    return c.ok ? c : null;
  };

  function measure() {
    const W = plane.clientWidth, H = plane.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!W || !H || !S.field) return false;
    const shape = W / H >= 1.15 ? "wide" : "tall", moved = W !== S.W || H !== S.H || dpr !== S.dpr;
    S.W = W; S.H = H; S.dpr = dpr; S.small = PHONE.matches; S.big = W >= 1500; S.min = S.small ? 1.05 : 1.35;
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

  const areaR = (p) => 0.0056 * Math.sqrt(p) * (S.fit.s0 / 0.9) * (S.small ? 1.25 : 1) * Math.pow(S.cam.z, 0.3), flareR = (p) => Math.max(FLARE_PX, areaR(p));
  const leanInk = (lean) => (lean > 0 ? S.ink.up[1] : lean < 0 ? S.ink.down[1] : S.ink.line);
  function discs(now) {
    const out = [], f = S.field, core = Math.min(f.hub * S.spot.A * S.v.s, f.hub * S.spot.B * S.v.s) * 1.02;
    out.push({ x: 0, y: 0, r: core, w: 1, rgb: S.ink.quiet, a: 0.3 });
    for (const e of S.embers) { const mid = e.i === f.n, r = flareR(e.p) * 1.9 + 4; out.push({ x: mid ? 0 : S.spot.x[e.i], y: mid ? 0 : S.spot.y[e.i], r: mid ? Math.max(core * 1.25, r) : r, w: 0, glow: true, ember: true, rgb: leanInk(e.lean), a: (mid ? 0.22 : 0.66) * e.heat * (S.sel >= 0 && e.i !== S.sel ? 0.4 : 1) }); }
    const live = [...(S.minute !== null && S.session ? M.flaresAt(S.session, S.minute) : []), ...S.arrivals.filter((a) => now >= a.t0).map((a) => ({ r: a.r, age: clamp((now - a.t0) / 1900, 0, 1) }))], hub = M.ringOf(live.filter((e) => e.r.i < 0 && e.r.hub)), round = hub ? Math.sqrt(core * core + flareR(hub.p) ** 2) : 0;
    if (hub) out.push({ x: 0, y: 0, r: round, w: 2.2, rgb: leanInk(hub.lean), a: Math.pow(1 - hub.age, 1.4) });
    S.flares = live.filter((e) => e.r.i >= 0 || e.r.hub).map(({ r, age }) => {
      const mid = r.i < 0, x = mid ? 0 : S.spot.x[r.i], y = mid ? 0 : S.spot.y[r.i], lean = M.leanOf(r), rad = mid ? round : flareR(r.p) * (1 - 0.5 * Math.pow(1 - age, 3));
      if (!mid) out.push({ x, y, r: rad, w: 1.6, rgb: leanInk(lean), a: Math.pow(1 - age, 1.4) }, { x, y, r: rad * 1.8, w: 0, glow: true, rgb: leanInk(lean), a: 0.9 * Math.pow(1 - age, 2) });
      return { key: r.key, i: r.i, x, y, r: rad, age, lean, said: r.p >= S.loud ? r.t + " " + F.money(r.p, false, 1) : null };
    });
    const ring = (i, pad, w, al) => { if (i >= 0) out.push({ x: S.spot.x[i], y: S.spot.y[i], r: Math.max(S.min, S.look.rad[i] * S.v.k) + pad, w, rgb: S.ink.white, a: al }); };
    if (S.hover !== S.sel) ring(S.hover, 4, 1.25, 0.75);
    ring(S.sel, 5, 1.75, 0.95);
    S.warm = out.filter((d) => d.ember);
    return out;
  }

  const off = (el, is) => { if (el.disabled !== is) el.disabled = is; };
  function paint(now) {
    if (!S.look || !S.fit || !S.painter) return;
    const v = S.v = M.viewOf(S.fit, S.cam), z = S.cam.z;
    S.painter.paint({ view: v, dpr: S.dpr, spot: S.spot, n: S.field.n, min: S.min, ...S.look, look: S.seq, ties: S.ties, discs: discs(now) });
    const loud = S.flares.some((f) => f.said && f.age < 0.78), sign = [S.seq, S.mark, S.hover, S.sel, S.trace, S.turn, v.s, v.x, v.y, v.ox, v.oy, v.W, v.H].join();
    if (!S.playing || loud || S.loudly || sign !== S.sign) { S.placed = N.draw(S.inkX, S); S.sign = sign; S.inks++; }
    S.loudly = loud;
    S.paints++;
    seat();
    root.toggleAttribute("data-in", z > 1.02);
    off($("fldAll"), Math.abs(z - 1) < 0.02 && Math.abs(S.cam.x) < 1 && Math.abs(S.cam.y) < 1 && S.group < 0);
    off($("fldIn"), z >= M.ZOOM_MAX - 0.01);
    off($("fldOut"), z <= M.ZOOM_MIN + 0.01);
  }
  function seat() {
    const i = S.sel >= 0 ? S.sel : S.rest;
    if (i < 0) { cursor.hidden = true; return; }
    const r = Math.max(COARSE.matches ? 22 : 12, S.look.rad[i] * S.v.k + 3), x = S.v.toX(S.spot.x[i]), y = S.v.toY(S.spot.y[i]);
    cursor.hidden = false;
    cursor.style.width = cursor.style.height = r * 2 + "px";
    cursor.style.transform = "translate(" + Math.round((x - r) * 2) / 2 + "px," + Math.round((y - r) * 2) / 2 + "px)";
  }

  function readAs(i, lens) {
    const R = readingOf(lens.id), st = R.state[i];
    return st === READ ? { v: R.values[i], old: false, rank: rankOf(lens.id)(R.values[i]), note: "", unit: R.unit } : st === HELD ? { v: R.past[i], old: true, rank: null, note: "At the close of " + nightly(), unit: lens.unit } : { v: NaN, old: false, rank: null, note: why(lens.id, i), unit: lens.unit };
  }
  function why(id, i) {
    if (id === "move") return S.m.sig[i] > 0 ? (S.R && S.R.rep ? "No price at this minute." : "No price has been read.") : "Too little history for a typical day.";
    if (id === "reports") return "No dated report.";
    return id === "flow" ? "No premium has been read." : "No figure for this name.";
  }
  const bell = () => (S.m.day ? F.open(S.m.day) + lengthOf(S.m.day) : null);
  const whenOf = (i) => { const R = readingOf("move"); return R.priced[i] === READ ? (R.rep ? F.tick(R.at) + " TRT" : S.m.fresh ? (Q.rung(S.m, bell()) ? "after the close" : F.time(S.m.readAt)) : nightly() + " close") : R.priced[i] === HELD ? nightly() + " close" : ""; };
  const placeOf = (i) => (S.field.sec[i] >= 0 ? M.sectorName(S.field.sectors[S.field.sec[i]]) : "");
  function say(i) {
    const f = S.field, lens = S.lensNow, x = readAs(i, lens), R = readingOf("move"), name = UI.asset ? UI.asset.name(f.t[i]) : null;
    return [f.t[i], name, real(R.px[i]) ? F.px(R.px[i], 2) : null, real(R.chg[i]) ? F.pct(R.chg[i], 2, true) : null, whenOf(i), real(x.v) ? lens.label + " " + lens.say(x.v) + " " + x.unit + (x.old ? " at the close of " + nightly() : "") : "no " + lens.label.toLowerCase() + " figure", placeOf(i)].filter(Boolean).join(", ");
  }
  function label(i) { cursor.href = "/flows/ticker/?t=" + encodeURIComponent(S.field.t[i]); cursor.setAttribute("aria-label", say(i)); }

  const spanUnits = () => Math.min(S.W, S.H * 1.5) / S.fit.s0;
  function fly(to, ms) {
    const from = { ...S.cam }, goal = M.held(to, S.spot), path = M.flight(from, goal, spanUnits());
    jobs.delete("coast");
    jobs.delete("wheel");
    S.zGoal = goal.z;
    glide("cam", ms === undefined ? clamp(240 * path.S + 180, 220, 1100) : ms, (k) => { S.cam = k >= 1 ? goal : path.at(k); }, keep);
  }
  const ring = (k) => { S.group = k; restyle(260); notes(); }, leave = () => { if (S.group >= 0) ring(-1); };
  const dive = (k) => { const to = M.frameOf(S.spot, S.field.groups[k].m, 0, 3, 7); if (S.sel >= 0) select(-1); ring(k); if (to) fly(to); };
  const whole = () => { leave(); fly({ x: 0, y: 0, z: 1 }); };
  const reveal = (i, z) => fly({ x: S.spot.x[i], y: S.spot.y[i], z: z || S.cam.z });
  const covered = (i) => { const x = S.v.toX(S.spot.x[i]), y = S.v.toY(S.spot.y[i]); return x < 24 || y < 24 || x > S.W - 24 || y > S.H - 24; };

  let key = null, crown = null, chips = null, hand = null, bar = null, list = null, sides = null, dlg = null, wake2 = 0;
  function select(i, o = {}) {
    if (!S.field || i === S.sel) { if (i >= 0 && o.dive && S.view === "map") reveal(i, Math.max(S.cam.z, 5.5)); return; }
    S.sel = i;
    S.group = -1;
    S.hover = -1;
    S.trace = -1;
    tie(280);
    if (o.dive) S.zGoal = Math.max(S.cam.z, 5.5);
    restyle(260);
    peek();
    if (i >= 0) { S.want = null; notes(); label(i); } else resting();
    if (S.view === "map" && S.fit && i >= 0) { if (o.dive) reveal(i, Math.max(S.cam.z, 5.5)); else if (S.cam.z > 1.02 && covered(i)) reveal(i); }
    if (S.view === "list") table();
    keep();
  }
  function peek() {
    const i = S.sel, f = S.field;
    root.toggleAttribute("data-peek", i >= 0);
    $("fldPeek").hidden = i < 0;
    $("fldTop").hidden = i >= 0 && !ROOMY.matches;
    if (S.R) ranking();
    if (i < 0) { hand.paint(null); return; }
    const R = readingOf("move"), near = ([j, r], way) => ({ i: j, t: f.t[j], r: r * way });
    hand.paint({ t: f.t[i], lens: S.lens, unit: S.lensNow.label, at: (j) => ({ ...readAs(j, S.lensNow), lens: S.lensNow }), px: R.px[i], chg: R.chg[i], place: placeOf(i), stamp: whenOf(i), of: (lens) => readAs(i, lens), partners: f.partners[i].map((p) => near(p, 1)), against: f.against[i].map((p) => near(p, -1)), kin: Q.kinSaid(S.R, i), near: Q.company(f, S.spot, i), night: nightly() });
  }

  const sizeSaid = () => (byFlow() ? "Area is the session's option premium." : S.field.size && S.field.size.floor > 0 ? "Area is market value; the smallest light is " + F.money(S.field.size.floor, false, 0) + " or less." : "Area is market value.");
  const FIGURE = /((?<!\b[A-Z][a-z]{2} )(?<!\d)[+\u2212$]?\d+(?:[.,:]\d+)*%?(?: of \d+(?:,\d+)*)?(?: names)?|\b[A-Z][A-Z0-9.]{0,5}\b(?:, [A-Z][A-Z0-9.]{0,5}\b)?)/, rich = (text) => text.split(FIGURE).map((part, k) => (k % 2 ? h("b", null, part) : part)).filter(Boolean);
  function words() {
    if (!S.m || !S.R) return;
    clearTimeout(wake2);
    const R = S.R, now = Date.now(), [a, b] = Q.headline(R, S.filter, S.m.hz), st = Q.stamp(R, S.m, UI.rt && typeof UI.rt.feeds === "function" && UI.rt.feeds("px") ? S.clock : null, now, bell()), said = $("fldSaid"), stamp = $("fldStamp"), next = S.clock && st.kind === "live" ? S.clock.nextAt(now) : null;
    if (said.textContent !== a + (b ? " " + b : "")) said.replaceChildren(...rich(a), b ? h("span", null, " ", rich(b)) : "");
    if (!stamp.firstChild) stamp.append(h("span"), h("span", { class: "fld-rest" }));
    set(stamp.firstChild, st.text);
    const rest = Q.restSaid(R, S.view === "list");
    set(stamp.lastChild, rest ? ". " + rest : "");
    stamp.dataset.kind = st.kind;
    stamp.title = st.text;
    if (next) wake2 = setTimeout(words, Math.min(next - now + 250, 600000));
  }
  const ranking = () => { if (crown && !$("fldTop").hidden) crown.paint(S.R, inside, S.view === "list"); };
  let told = null;
  function notes() {
    const f = S.field, own = Q.troubles({ want: S.want, hub: S.small ? M.HUB_FUNDS.slice(0, 1) : M.HUB_FUNDS, map: S.faults.map, live: S.faults.live, placed: f && f.truth && f.truth.pairs === 0 ? "sector" : null, mapDay: f ? f.day : null, night: S.m ? S.m.night : null, windows: S.lead && S.lead.status === "ok" && S.windows ? S.windows.rows.length : null }), text = (S.group >= 0 && S.R && own.unshift({ id: "group", text: Q.groupSaid(S.R, S.group) }), own.map((o) => o.text).join(" "));
    if (text === told) return;
    told = text;
    const box = $("fldNotes");
    box.replaceChildren(...own.map((o) => h("span", { "data-id": o.id }, o.text, o.retry ? h("button", { type: "button", class: "ui-more", onclick: () => { delete S.faults[o.id]; notes(); load(); } }, "Try again") : null, o.open ? h("a", { class: "ui-more", href: "/flows/ticker/?t=" + encodeURIComponent(o.open) }, "Open " + o.open) : null)));
    box.hidden = !own.length;
    if (S.fit) refit(0);
  }
  function legend() {
    words();
    key.paint({ R: S.R, filter: S.filter, css: cssOf, dpr: S.dpr, size: sizeSaid(), hz: S.m.hz });
    ranking();
    chips.paint(S.R, inside);
    if (S.group >= 0) notes();
  }
  function table() {
    const R = readingOf("move");
    list.show({ field: S.field, lens: S.lensNow, of: readingOf, px: R.px, chg: R.chg, priced: R.priced, cap: S.m.cap, sig: S.m.sig, iv: S.m.iv, filter: S.filter, inside, sel: S.sel, night: nightly(), why, small: PHONE.matches });
  }
  function resting() {
    const f = S.field, R = S.R;
    let best = -1, top = -1;
    for (let i = 0; i < f.n; i++) { if (R.state[i] !== READ) continue; const q = (0.1 + M.heatOf(S.lensNow, R.values[i], S.m.hz)) * (1 + Math.log(1 + f.r[i])); if (q > top) { top = q; best = i; } }
    S.rest = best < 0 ? 0 : best;
    if (S.sel < 0) label(S.rest);
  }
  function redraw(ms) {
    restyle(ms);
    legend();
    if (S.sel >= 0) { peek(); label(S.sel); } else resting();
    if (S.view === "list") table();
  }

  function setLens(id, o = {}) {
    if (!M.LENSES.some((l) => l.id === id) || (id === S.lens && !o.force)) return;
    S.lens = id;
    if (!o.keepFilter) S.filter = null;
    tabs.forEach((b) => { const on = b.dataset.v === id; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
    if (!S.m) return;
    redraw(480);
    tell();
    keep();
  }

  const tell = (lead) => { status.textContent = (lead || S.R.key + ". ") + $("fldSaid").textContent + (told ? " " + told : ""); };

  const markOf = (m) => { if (m === null) return "now"; const r = M.readAtMinute(S.session, m); return r ? r.m + (m - r.m > Q.GAP_MIN ? "l" : "") : "no" + Math.floor(m); };
  const clock = () => { if (S.session) bar.paint({ minute: S.minute, playing: S.playing, said: Q.windowsSaid(S.session, S.windows, S.minute, BRIEF.matches), lean: Q.leanSaid(S.session, S.minute, BRIEF.matches), day: F.day(S.session.day) }); };
  function setMinute(m, o = {}) {
    if (!S.session) return;
    const to = m === null || m >= S.session.end - 0.01 ? null : Math.max(m, S.session.open), mark = markOf(to), turn = mark !== S.mark || o.force;
    S.minute = to;
    S.embers = to === null ? [] : M.embersAt(S.field, S.session, to);
    clock();
    if (turn) { S.mark = mark; stale(); redraw(o.ms === undefined ? 420 : o.ms); }
    wake();
    if (!S.playing) keep();
  }
  function play(on) {
    if (!S.session) return;
    S.playing = on;
    jobs.delete("play");
    clearTimeout(S.timer);
    const finish = () => { S.playing = false; setMinute(null); };
    if (on) {
      if (S.view !== "map") setView("map");
      if (S.minute === null) setMinute(S.session.open, { ms: 260 });
      if (still()) {
        const step = () => { if (!S.playing) return; const next = S.minute + 15; if (next >= S.session.end) { finish(); return; } setMinute(next); S.timer = setTimeout(step, STEP_MS); };
        S.timer = setTimeout(step, STEP_MS);
      } else {
        let last = null;
        const rate = 390 / PLAY_S;
        run("play", (now) => {
          if (!S.playing || S.minute === null) return false;
          const dt = last === null ? 0 : Math.min(100, now - last), next = S.minute + dt / 1000 * rate;
          last = now;
          if (next >= S.session.end) { finish(); return false; }
          setMinute(next);
          return true;
        });
      }
    }
    clock();
    if (!on) keep();
  }

  function setView(name) {
    const to = name === "list" || FORCED.matches ? "list" : "map";
    if (to === S.view && root.dataset.view === to) return;
    S.view = to;
    root.dataset.view = to;
    $("fldList").hidden = to !== "list";
    if (sides.index() !== (to === "list" ? 1 : 0)) sides.pick(to === "list" ? 1 : 0);
    $("fldViewB").setAttribute("aria-pressed", String(to === "list"));
    if (to === "list") { play(false); cancelAnimationFrame(raf); raf = 0; jobs.clear(); if (S.m) { S.look = S.sure; table(); words(); ranking(); } }
    else if (S.field && S.m) { measure(); redraw(0); refit(0); wake(); }
    keep();
  }

  let kept = 0;
  function keep() {
    clearTimeout(kept);
    kept = setTimeout(() => {
      const text = M.writeHash({ lens: S.lens, v: S.view, z: S.cam.z, c: [S.cam.x, S.cam.y], s: S.sel >= 0 ? S.field.t[S.sel] : S.want || null, m: S.minute === null ? S.due : S.minute, f: S.filter ? S.filter.map((q) => q * 100) : null }), url = location.pathname + location.search + text;
      if (url !== location.pathname + location.search + location.hash) history.replaceState(null, "", url);
    }, 220);
  }
  function obey(first) {
    const o = M.readHash(location.hash);
    S.filter = o.f ? [clamp(o.f[0] / 100, 0, 1), clamp(o.f[1] / 100, 0, 1)] : null;
    if ((o.lens || "move") !== S.lens) setLens(o.lens || "move", { keepFilter: true, force: true });
    if (!S.field || !S.m) return;
    const i = o.s ? S.field.at.get(o.s) : undefined;
    S.want = o.s && i === undefined ? o.s : null;
    notes();
    S.due = S.session ? null : o.m;
    if (S.session && (o.m !== null || S.minute !== null)) setMinute(o.m, { ms: first ? 0 : 260 });
    redraw(first ? 0 : 260);
    select(i === undefined ? -1 : i);
    if (o.z !== null) { const at = o.c || (i === undefined ? [0, 0] : [S.spot.x[i], S.spot.y[i]]), cam = M.held({ x: at[0], y: at[1], z: o.z }, S.spot); if (first) { S.cam = cam; S.zGoal = cam.z; } else fly(cam); } else if (!first) whole();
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
      if (o.kind === "group") { dive(o.k); return; }
      const to = M.frameOf(S.spot, S.field.sec.flatMap((q, i) => (q === o.k ? [i] : [])), 0.1, 1.9, 4);
      leave();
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
      if (i >= 0) { select(i); cursor.focus({ preventScroll: true }); } else if (to) { deaf = e.timeStamp + 360; tap = null; enter(to); } else if (S.sel >= 0) select(-1); else leave();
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
        if (j >= 0) select(j);
      } else if (e.key === "+" || e.key === "=") { e.preventDefault(); if (from >= 0) reveal(from, Math.min(M.ZOOM_MAX, S.cam.z * 1.7)); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); fly({ x: S.cam.x, y: S.cam.y, z: S.cam.z / 1.7 }); }
      else if (e.key === "0" || e.key === "Home") { e.preventDefault(); whole(); }
    });
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || document.querySelector("dialog[open], :popover-open")) return;
      const el = document.activeElement, typing = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)), away = S.cam.z > 1.02 || Math.abs(S.cam.x) > 1 || Math.abs(S.cam.y) > 1;
      if (e.key === "Escape" && !typing) {
        if (S.view === "map" && (away || S.group >= 0)) { e.preventDefault(); whole(); } else if (S.sel >= 0) { e.preventDefault(); select(-1); if (S.view === "map") cursor.focus({ preventScroll: true }); }
      } else if (e.key === " " && !typing && (el === document.body || plane.contains(el)) && S.view === "map" && S.session) { e.preventDefault(); play(!S.playing); }
      else if (!typing && S.field && /^[a-z]$/i.test(e.key) && (el === document.body || root.contains(el))) { e.preventDefault(); seek(e.key); }
    });
    const lens = $("fldLens");
    lens.addEventListener("click", (e) => { const b = e.target.closest('[role="tab"]'); if (b) setLens(b.dataset.v); });
    lens.addEventListener("keydown", (e) => {
      const at = tabs.indexOf(document.activeElement), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (at < 0 || to === undefined) return;
      e.preventDefault();
      const b = tabs[(to + tabs.length) % tabs.length];
      setLens(b.dataset.v);
      b.focus({ preventScroll: true });
      b.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  function seek(text) {
    root.setAttribute("data-find", "");
    const q = $("fldQ");
    q.focus({ preventScroll: true });
    if (text) { q.value = text; q.dispatchEvent(new Event("input")); }
  }
  function finder() {
    const q = $("fldQ"), box = $("fldHits"), TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
    let hits = [], at = 0;
    const close = () => { box.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); };
    const shut = () => { close(); q.value = ""; root.removeAttribute("data-find"); };
    const mark = () => { [...box.children].forEach((c, k) => { if (c.id) c.setAttribute("aria-selected", String(k === at)); }); if (box.children.length) q.setAttribute("aria-activedescendant", "fldHit" + at); };
    const away = () => { const text = q.value.trim().toUpperCase(); if (TICKER.test(text)) location.href = "/flows/ticker/?t=" + encodeURIComponent(text); };
    const go = (i) => { shut(); if (S.view === "map") { select(i, { dive: true }); cursor.focus({ preventScroll: true }); } else { select(i); list.find(S.field.t[i]); } };
    const hit = (kids, k, act) => h("li", { class: "fld-hit" + (kids.length ? "" : " fld-none"), role: "option", id: "fldHit" + k, "aria-selected": "false", onpointerdown: (e) => { e.preventDefault(); act(); } }, kids);
    q.addEventListener("input", () => {
      const text = q.value.trim().toUpperCase(), named = UI.asset ? UI.asset.name : null;
      hits = S.field ? M.find(S.field, named, text, S.small ? 5 : 7) : [];
      at = 0;
      if (!text) { close(); return; }
      const none = h("li", { class: "fld-hit fld-none", role: "option", id: "fldHit0", "aria-selected": "true", onpointerdown: (e) => { e.preventDefault(); away(); } }, TICKER.test(text) ? "Not on the field. Open " + text + " instead." : "No name matches.");
      box.replaceChildren(...(hits.length ? hits.map((i, k) => hit([UI.asset ? UI.asset.mark(S.field.t[i], { size: 22 }) : h("span"), h("b", null, S.field.t[i]), h("span", null, (named && named(S.field.t[i])) || placeOf(i))], k, () => go(i))) : [none]));
      box.hidden = false;
      q.setAttribute("aria-expanded", "true");
      mark();
    });
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (hits.length) { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; mark(); } }
      else if (e.key === "Enter") { e.preventDefault(); if (hits.length) go(hits[at]); else away(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); shut(); if (S.view === "map") cursor.focus({ preventScroll: true }); }
    });
    q.addEventListener("blur", () => { close(); if (!q.value) root.removeAttribute("data-find"); });
  }

  function controls() {
    sides = UI.segmented("View", [{ label: "Map" }, { label: "List" }], (k) => setView(k ? "list" : "map"), 0);
    $("fldTools").append(sides);
    $("fldSeek").addEventListener("click", () => seek(""));
    $("fldViewB").addEventListener("click", () => setView(S.view === "list" ? "map" : "list"));
    key = B.keyPanel($("fldKey"), { filter: (range) => { S.filter = range; redraw(120); keep(); }, about });
    crown = B.topPanel($("fldTop"), { pick: (i) => { select(i); if (S.view === "map") cursor.focus({ preventScroll: true }); }, point, group: (k) => { setView("map"); dive(k); cursor.focus({ preventScroll: true }); } });
    chips = B.chipsPanel($("fldChips"), { pick: (i) => { select(i); hand.focus(); } });
    hand = B.peekPanel($("fldPeek"), { lens: setLens, point, go: (i) => { select(i); hand.focus(); }, close: () => { select(-1); if (S.view === "map") cursor.focus({ preventScroll: true }); } });
    bar = B.timePanel({ play: () => play(!S.playing), now: () => { play(false); setMinute(null); $("fldPlay").focus({ preventScroll: true }); }, seek: (m) => { if (S.playing) play(false); setMinute(m, { ms: 160 }); } });
    list = B.listPanel($("fldList"), { pick: (i) => select(i === S.sel ? -1 : i) });
  }

  function about(opener) {
    if (!dlg) dlg = UI.lux.sheet({ id: "fldInfoDlg", title: "How to read the field", wide: true });
    const f = S.field, t = f && f.truth, own = t ? t[S.shape || "wide"] : null, p = (text) => h("p", { class: "fld-dp" }, text), head = (text) => h("h3", { class: "fld-dh" }, text), rows = (own_) => h("dl", { class: "fld-dl" }, own_.map(([a, b]) => [h("dt", null, a), h("dd", null, b)])), pc = (v) => F.pct(v, 0), n = f && f.night ? f.night[S.shape || "wide"] : null, w = S.windows;
    const col = (...kids) => h("div", null, kids.filter(Boolean));
    dlg.body.replaceChildren(h("div", { class: "fld-dg" }, col(
      head("Where a light stands"),
      p("Names whose daily moves track each other, beyond the market, sit close together. " + (t && t.apart > 0 ? "Names that move against each other are kept apart. " : "") + "Only a light's nearest neighbours say something; farther off, distance means nothing."),
      own && real(own.near) ? rows([
        [pc(own.near), "of a name's partners are among its " + t.k + " nearest lights. By sector alone it would be " + pc(t.sector) + ", by chance " + pc(t.chance) + "."],
        real(own.top) ? [pc(own.top), "for the " + t.largest + " largest names."] : null,
        real(own.home) ? [pc(own.home), "of names stand in their own sector's part."] : null,
        t.apart > 0 ? [F.int(own.met) + " of " + F.int(t.apart), "pairs that move against each other end close together."] : null,
        n && real(n.mid) ? [F.pct(n.mid, 1), "of the width is the median move of a light since " + F.day(f.night.from) + "."] : null,
      ].filter(Boolean)) : null,
      p("A line joins a name to its five closest partners."),
      head("The replay"),
      p("A flare is a flagged window, its area the premium, five pixels at least. Its glow fades over a quarter of an hour. Index and index-fund windows are one ring around the market."),
      w && w.rows.length ? p((w.full ? "It holds the day's " + F.int(w.rows.length) + " largest flagged windows, each " + F.money(w.floor, false, 1) + " or more." : "It holds every flagged window read so far, " + F.int(w.rows.length) + ".") + (w.off.length ? " " + Q.names(w.off.length) + " in them " + (w.off.length === 1 ? "is" : "are") + " not on the field: " + w.off.slice(0, 6).join(", ") + (w.off.length > 6 ? " and " + F.int(w.off.length - 6) + " more" : "") + "." : "")) : null,
    ), col(
      head("What the colour says"),
      rows([
        ["Move", "The move since the last close, in the name's own typical days."], ["Flow", "Calls bought less sold, minus puts bought less sold, over all premium. In a replay, over the whole day's."], ["Volatility", "Implied volatility against its own past year."],
        ["Vol premium", "Implied volatility less the last 21 sessions' realised. One large day in them can carry this figure."], ["Dealers", "Dealer gamma for a 1% move, over daily dollar volume, on the feed's convention."], ["Reports", "Trading sessions to the next earnings report" + (S.m && S.m.day ? ", from " + F.day(S.m.day) : "") + ". One more where its time is not stated."],
      ]),
      p("A light carries colour once it passes the line in the key. A group is named on the map when its median passes it too. The median is of its names read now: five of them, or half."),
      p("The mark under a figure in the hand is its place among the names read."),
      p(sizeSaid() + " A dim ring keeps an older figure, with its date."),
      head("Getting around"),
      p("Drag to pan, scroll or pinch to zoom, double-click to dive. Type a ticker to fly to it. Space plays the session."),
    )));
    dlg.open(opener);
  }

  function wait(text, retry) {
    const box = $("fldWait");
    box.hidden = !text;
    if (!text) return;
    box.replaceChildren(h("p", null, text, retry ? h("button", { type: "button", class: "ui-more", onclick: () => { wait("Placing every name\u2026"); load(); } }, "Try again") : null));
    status.textContent = text;
  }

  function join() {
    if (!S.field || !S.uni) return;
    S.cols = M.columns(S.field, S.uni);
    const env = S.env, body = (k) => (env && env.keys ? UI.liveBody(env, k) : null), strips = Q.newest(S.streamed, body("strips")), alerts = body("alerts"), fresh = strips && strips.fresh ? strips.fresh : null;
    S.clock = strips ? strips.__ff || (fresh ? UI.freshFrom(fresh, env ? { serverNow: env.serverNow, phase: env.phase } : null) : null) : null;
    S.live = M.liveRows(S.field, strips);
    S.m = M.measures(S.cols, S.live);
    S.flow = null;
    S.series = body("strips:series");
    S.lead = alerts && Array.isArray(alerts.rows) && alerts.rows.length ? alerts : S.night;
    S.readAt = fresh ? fresh.readAt : null;
    stale();
    record();
  }
  function record() {
    const sent = UI.rt && typeof UI.rt.alerts === "function" && UI.rt.feeds("fl") ? UI.rt.alerts().rows || [] : [], windows = M.windowsOf(S.field, M.withSent(S.lead, sent, S.m.day), S.m.day), day = windows.day || S.m.day, readAt = windows.readAt && S.readAt > windows.readAt ? S.readAt : windows.readAt || (sent.length ? S.readAt : null);
    S.windows = windows;
    S.session = day && windows.rows.length ? M.sessionOf(day, windows, S.series, readAt, lengthOf(day), S.m.same) : null;
    const sorted = windows.rows.map((r) => r.p).sort((a, b) => b - a);
    S.loud = sorted.length ? sorted[Math.min(sorted.length - 1, S.small ? 14 : 34)] : Infinity;
    bar.load(S.session);
  }

  function show(first) {
    if (!S.m || !S.painter) return;
    root.dataset.state = "ok";
    for (const id of ["fldKey", "fldChips"]) $(id).hidden = false;
    $("fldTop").hidden = S.sel >= 0 && !ROOMY.matches;
    measure();
    if (first) S.look = null;
    if (S.minute !== null && S.session) setMinute(S.minute, { ms: first ? 0 : 420, force: true }); else { S.minute = null; S.embers = []; redraw(first ? 0 : 420); clock(); }
    wait(null);
    notes();
    if (first || !S.fit) { measure(); refit(0); }
    wake();
  }

  function load() {
    const again = S.field !== null, bad = (id) => () => { S.faults[id] = "failed"; return null; }, good = (id, body) => { delete S.faults[id]; return body; };
    const nightly_ = Promise.all([get("/api/flows/field"), get("/api/flows/universe?cols=" + COLS)]).then((b) => good("map", b)).catch(bad("map")), live = get("/api/flows/lk?k=" + LIVE).then((b) => good("live", b)).catch(bad("live")).then((env) => {
      const al = env && env.keys ? UI.liveBody(env, "alerts") : null;
      return al && Array.isArray(al.rows) && al.rows.length ? [env, null] : get("/api/flows/flowalerts").catch(() => null).then((night) => [env, night]);
    });
    if (UI.asset && !again) UI.asset.load().then(() => { wake(); if (S.m) legend(); if (S.sel >= 0) { peek(); label(S.sel); } if (S.view === "list" && S.m) table(); });
    nightly_.then((both) => {
      const f = both ? M.decode(both[0]) : null, uni = both && both[1] && both[1].status === "ok" ? both[1] : null;
      if (!f || !uni) {
        if (again) { S.faults.map = "failed"; notes(); return; }
        const soon = both && both[0] && both[0].status === "pending";
        root.dataset.state = "failed";
        wait(soon ? "The field is drawn after the first nightly run." : "The field could not be read.", !soon);
        return;
      }
      const held = again && S.sel >= 0 ? S.field.t[S.sel] : null;
      S.field = f;
      S.uni = uni;
      S.spot = null;
      S.shape = "";
      if (again) { S.look = null; S.sel = held && f.at.has(held) ? f.at.get(held) : -1; S.hover = S.trace = S.group = -1; S.ties = null; }
      if (!S.painter) painterFor(plane.dataset.paint || "auto");
      if (!S.painter) { root.dataset.state = "failed"; wait("This browser cannot draw the field.", false); return; }
      let begun = again;
      const begin = () => { join(); show(true); if (!begun) { begun = true; obey(true); dawn(); } else if (S.sel >= 0) { tie(0); peek(); } tell("The field: " + Q.names(S.field.n) + ". "); wake(); };
      let first = true;
      const soon = setTimeout(() => { first = false; begin(); }, again ? 0 : 350);
      live.then(([env, night]) => {
        if (env) S.env = env;
        if (night || !S.night) S.night = night;
        clearTimeout(soon);
        if (first) begin(); else { const m = S.due; S.due = null; join(); show(false); if (m !== null && S.minute === null) setMinute(m, { ms: 0 }); else keep(); tell(); }
        follow();
      });
    });
  }

  let followed = false;
  const keysOf = () => new Set(S.windows ? S.windows.rows.map((r) => r.key) : []);
  function take(had) {
    if (!S.field || !S.uni) return;
    join();
    show(false);
    if (had) arrive(S.windows.rows.filter((r) => !had.has(r.key)));
  }
  function follow() {
    if (followed) return;
    followed = true;
    if (UI.rt && typeof UI.rt.connect === "function") {
      UI.rt.connect({ topics: ["px", "fl"], primary: ["px"] });
      UI.rt.on("px", Q.pace(() => { if (!UI.rt.feeds("px")) return; S.streamed = UI.rt.strips(); take(null); }, PULSE_MS));
      UI.rt.on("fl", Q.pace(() => { if (UI.rt.feeds("fl")) take(keysOf()); }, PULSE_MS));
    }
    if (UI.heartbeat) UI.heartbeat({ keys: ["strips", "alerts"], nightly: ["meta"], page: "field", onChange: (changed) => {
      if (changed.includes("meta")) { load(); return; }
      get("/api/flows/lk?k=" + LIVE).then((env) => { delete S.faults.live; const had = keysOf(); S.env = env; take(had); }).catch(() => { S.faults.live = "failed"; words(); notes(); });
    } });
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
  if (hash.lens) setLens(hash.lens, { force: true });
  controls();
  pointers();
  keys();
  finder();
  new ResizeObserver(() => { if (!S.field || S.view !== "map" || !S.m || !S.painter) return; if (measure()) { bar.size(); redraw(0); refit(0); if (S.look) paint(performance.now()); } }).observe(plane);
  new ResizeObserver(() => { if (S.m && S.R) { bar.size(); legend(); } }).observe($("fldTime"));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { N.forget(); if (S.fit) refit(0); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (S.playing) play(false); } else { words(); wake(); } });
  window.addEventListener("hashchange", () => obey(false));
  FORCED.addEventListener("change", () => setView(FORCED.matches ? "list" : "map"));
  load();

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, {
    field: Object.freeze({
      state: () => ({ lens: S.lens, view: S.view, sel: S.sel >= 0 ? S.field.t[S.sel] : null, minute: S.minute, playing: S.playing, cam: { ...S.cam }, filter: S.filter, paints: S.paints, inks: S.inks, moving: jobs.size, painter: S.painter ? S.painter.kind : null, shape: S.shape, faults: { ...S.faults }, session: S.session ? { open: S.session.open, close: S.session.close, end: S.session.end, stop: S.session.stop } : null }),
      view: () => (S.v ? { s: S.v.s, k: S.v.k, x: S.v.x, y: S.v.y, z: S.v.z, ox: S.v.ox, oy: S.v.oy, W: S.W, H: S.H, s0: S.fit.s0 } : null),
      light: (t) => { const i = S.field ? S.field.at.get(t) : undefined; return i === undefined || !S.v ? null : { i, x: S.v.toX(S.spot.x[i]), y: S.v.toY(S.spot.y[i]), r: Math.max(S.min, S.look.rad[i] * S.v.k), rgb: Array.from(S.look.rgb.slice(i * 3, i * 3 + 3)), glow: S.look.glow[i], alpha: S.look.alpha[i], ring: S.look.ring[i], value: S.R.values[i], state: S.R.state[i] }; },
      threads: () => { const t = S.ties, out = []; if (t) for (let k = 0; k < t.n; k++) out.push([S.v.toX(t.seg[k * 4]), S.v.toY(t.seg[k * 4 + 1]), S.v.toX(t.seg[k * 4 + 2]), S.v.toY(t.seg[k * 4 + 3])]); return out; }, labels: () => S.placed.slice(), flares: () => S.flares.slice(), embers: () => S.warm.map((e) => ({ x: S.v.toX(e.x), y: S.v.toY(e.y), r: e.r })), boxes: () => boxes(), read: (x, y) => S.painter.read(x, y, S.dpr), repaint: (kind) => { painterFor(kind); measure(); refit(0); paint(performance.now()); return S.painter.kind; }, frame: () => paint(performance.now()),
    }),
  }));
})();
