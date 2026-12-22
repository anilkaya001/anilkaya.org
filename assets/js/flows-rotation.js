(() => {
  "use strict";

  const NORMS = Object.freeze([126, 63]), VELS = Object.freeze([10, 5, 21]), WEEK = 5, TAIL = 10, PATH = 40;
  const QUADS = Object.freeze(["Above its norm, gaining", "Above its norm, losing", "Below its norm, losing", "Below its norm, gaining"]);
  const known = (v) => typeof v === "number" && Number.isFinite(v);

  const pointOf = (gap, k, vel, warm) => (!gap || k < warm || k - vel < 0 || !known(gap[k]) || !known(gap[k - vel]) ? null : { x: gap[k], y: (gap[k] - gap[k - vel]) * WEEK / vel });
  const quadOf = (p) => (p.x >= 0 ? (p.y >= 0 ? 0 : 1) : p.y >= 0 ? 3 : 2);
  function stand(fund, k, norm, vel, warm) {
    const p = pointOf(fund.gap[norm], k, vel, warm);
    if (!p) return null;
    const q = quadOf(p), all = NORMS.flatMap((n) => VELS.map((v) => pointOf(fund.gap[n], k, v, warm))), held = all.filter((o) => o && quadOf(o) === q).length;
    return { ...p, q, held, of: all.length, firm: held === all.length };
  }
  function groups(dots, near) {
    const out = [];
    for (const d of dots) {
      const g = out.find((o) => Math.hypot(o.x - d.x, o.y - d.y) < near);
      if (g) { g.all.push(d); g.name += ", " + d.name; g.on = g.on || d.on; } else out.push({ ...d, all: [d] });
    }
    return out;
  }

  function usual(pts, share) {
    const rms = (k) => Math.sqrt(pts.reduce((a, p) => a + p[k] * p[k], 0) / pts.length) || 1, sx = rms("x"), sy = rms("y"), far = pts.map((p) => Math.hypot(p.x / sx, p.y / sy)).sort((a, b) => a - b), r = far[Math.max(0, Math.ceil(share * far.length) - 1)];
    return { rx: r * sx, ry: r * sy };
  }

  const pure = Object.freeze({ NORMS, VELS, QUADS, pointOf, quadOf, stand, groups, usual });
  if (typeof document === "undefined") { globalThis.__RotationTest = pure; return; }

  const U = window.FlowsUI, B = U && U.bench, root = document.getElementById("rt");
  if (!root) return;
  const status = document.getElementById("rtStatus");
  if (!B) { if (status) status.textContent = "This page needs the current design."; return; }
  const { h, s, F } = U, L = U.lux, T = U.luxTable, { put, why, box, cell } = T, { $ } = B, { beam, point, f1, f3, clamp } = L;
  const hash = () => new URLSearchParams(location.hash.replace(/^#/, "")), asked = hash();
  const S = {
    P: null, pending: true, bad: false, refocus: false, k: null,
    lens: asked.get("lens") === "flows" ? "flows" : "prices", norm: NORMS.includes(+asked.get("norm")) ? +asked.get("norm") : NORMS[0], vel: VELS.includes(+asked.get("speed")) ? +asked.get("speed") : VELS[0], pick: asked.get("t"), day: asked.get("d"),
  };
  const keep = () => { const D = lens(), q = new URLSearchParams(); if (S.lens !== "prices") q.set("lens", S.lens); if (S.norm !== NORMS[0]) q.set("norm", S.norm); if (S.vel !== VELS[0]) q.set("speed", S.vel); if (S.pick) q.set("t", S.pick); if (D && S.k !== null && S.k < D.days.length - 1) q.set("d", D.days[S.k]); history.replaceState(null, "", "#" + q); };
  const flows = () => S.lens === "flows";
  const lens = () => { const D = S.P ? (flows() ? S.P.flow : S.P) : null; return D && D.status === "ok" ? D : null; };
  const at = () => { const D = lens(); return D ? (S.k === null ? D.days.length - 1 : S.k) : 0; };
  const amount = (v, signed) => (flows() ? F.px(Math.abs(v), 1) + (signed ? "" : " typical days") : F.pct(Math.abs(v) / 100, 1));
  const gapSaid = (v) => (v > 0 ? "+" : v < 0 ? "\u2212" : "") + (flows() ? F.px(Math.abs(v), 2) : F.pct(Math.abs(v) / 100, 1));
  const speedSaid = (v) => F.signed(v, flows() ? 2 : 1);
  const MID = " \u00b7 ", ROOM = matchMedia("(min-width: 1200px)");

  function rowsOf() {
    const D = lens(), k = at();
    return D.funds.map((f) => ({ t: f.t, name: f.group, key: f.t, f, now: stand(f, k, S.norm, S.vel, D.warm) })).filter((r) => r.now).sort((a, b) => b.now.x - a.now.x);
  }
  const rowSaid = (r) => r.t + ": " + amount(r.now.x) + (r.now.x >= 0 ? " above" : " below") + " its norm, " + (r.now.y >= 0 ? "gaining" : "losing") + " " + (flows() ? F.px(Math.abs(r.now.y), 2) : F.px(Math.abs(r.now.y), 1)) + " a week; " + r.now.held + " of " + r.now.of + " windows agree";

  const USUAL = 0.9;
  function everStood() {
    const D = lens(), key = [S.lens, S.norm, S.vel, D.asOf].join("|");
    if (S.past && S.past.key === key) return S.past;
    const pts = [];
    for (const f of D.funds) for (let i = D.warm; i < D.days.length; i++) { const p = pointOf(f.gap[S.norm], i, S.vel, D.warm); if (p) pts.push({ t: f.t, x: p.x, y: p.y }); }
    const most = (k) => { const v = pts.map((p) => Math.abs(p[k])).sort((a, b) => a - b); return v.length ? v[Math.ceil(0.99 * v.length) - 1] : 0; };
    return (S.past = { key, pts, mx: most("x"), my: most("y"), ...(pts.length > 60 ? usual(pts, USUAL) : { rx: 0, ry: 0 }) });
  }

  function comet(g, pts, tone, on) {
    if (pts.length < 2) return;
    const d = B.curved(pts);
    for (const [part, a] of [[1, 0.1], [0.72, 0.14], [0.46, 0.2], [0.24, 0.3]]) s("path", { d, pathLength: 1, fill: "none", stroke: L.hue(tone), "stroke-width": on ? 2 : 1.6, "stroke-linecap": "butt", "stroke-opacity": a * (on ? 1.5 : 1), "stroke-dasharray": `0 ${f3(1 - part)} ${f3(part)} 1` }, g);
  }

  function drawPlane(el, W, H) {
    const D = lens(), k = at(), rows = rowsOf(), slim = W < 480, svg = L.svgIn(el, W, H, ""), g = s("g", null, svg), foot = 18, x0 = 2, x1 = W - 2, y0 = 4, y1 = H - foot;
    const path = (r, n) => { const out = []; for (let i = k - n; i <= k; i += WEEK) { const p = pointOf(r.f.gap[S.norm], i, S.vel, D.warm); if (p) out.push(p); } return out; };
    const tails = new Map(rows.map((r) => [r.t, path(r, TAIL)])), all = [...tails.values()].flat(), past = everStood(), mx = Math.max(flows() ? 1 : 4, past.mx, ...all.map((p) => Math.abs(p.x))) * 1.12, my = Math.max(flows() ? 0.2 : 1, past.my, ...all.map((p) => Math.abs(p.y))) * 1.12;
    const X = (v) => x0 + (v + mx) / (2 * mx) * (x1 - x0), Y = (v) => y0 + (my - v) / (2 * my) * (y1 - y0), zx = Math.round(X(0)) + 0.5, zy = Math.round(Y(0)) + 0.5;
    const wide = B.ticks(-mx, mx, slim ? 4 : 6);
    for (const v of wide.at) if (v) { const x = Math.round(X(v)) + 0.5; if (x < 20 || x > W - 20) continue; s("path", { class: "lx-hair", d: `M${x} ${y0}V${y1}` }, g); s("text", { class: "lx-tx-3", x, y: H - 4, "text-anchor": "middle", text: flows() ? F.signed(v, wide.by >= 1 ? 0 : 1) : F.pct(v / 100, 0, true) }, g); }
    let unit = " a week";
    const up = B.ticks(-my, my, 5), dp = up.by >= 1 ? 0 : up.by >= 0.1 ? 1 : 2;
    for (const v of up.at.slice().reverse()) if (v) { const y = Math.round(Y(v)) + 0.5; if (y < 32 || y > y1 - 22) continue; s("path", { class: "lx-hair", d: `M${x0} ${y}H${x1}` }, g); s("text", { class: "lx-tx-3", x: x0 + 2, y: y - 4, text: F.signed(v, dp) + unit }, g); unit = ""; }
    const dust = (own) => past.pts.filter((p) => own === (p.t === S.pick)).map((p) => [X(p.x), Y(p.y)]).filter(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1).map(([x, y]) => `M${f1(x)} ${f1(y)}h.01`).join("");
    s("path", { class: "rt-dust", d: dust(false) || null, "stroke-width": slim ? 1.6 : W > 900 ? 2.8 : 2.1 }, g);
    if (S.pick) s("path", { class: "rt-dust is-own", d: dust(true) || null, "stroke-width": slim ? 2 : W > 900 ? 3.2 : 2.6 }, g);
    if (past.rx) {
      const rx = X(past.rx) - X(0), ry = Y(0) - Y(past.ry), t = -0.72 * Math.PI / 2, lx = X(0) + rx * Math.cos(t), ly = Y(0) - ry * Math.sin(t);
      s("ellipse", { class: "rt-usual", cx: f1(X(0)), cy: f1(Y(0)), rx: f1(rx), ry: f1(ry), "clip-path": L.clip(svg, x0, y0, x1 - x0, y1 - y0) }, g);
      s("text", { class: "lx-tx-3", x: f1(lx + 6), y: f1(ly + 12), text: slim ? "9 in 10" : "9 sessions in 10" }, g);
    }
    s("path", { class: "rt-zero", d: `M${zx} ${y0}V${y1}M${x0} ${zy}H${x1}` }, g);
    s("text", { class: "lx-tx-3", x: zx, y: H - 4, "text-anchor": "middle", text: "its norm" }, g);
    for (const [q, x, y, a] of [[3, x0 + 2, y0 + 10, "start"], [0, x1 - 2, y0 + 10, "end"], [2, x0 + 2, y1 - 6, "start"], [1, x1 - 2, y1 - 6, "end"]]) s("text", { class: "lx-tx-2", x, y, "text-anchor": a, text: slim ? QUADS[q].replace(" its norm", "") : QUADS[q] }, g);
    const picked = rows.find((r) => r.t === S.pick);
    if (picked) {
      const long = path(picked, PATH), P = long.map((p) => [clamp(X(p.x), x0, x1), clamp(Y(p.y), y0, y1)]);
      beam(g, B.curved(P), { tone: "white", w: 1.4, k: 0.35, a: 0.8 });
      for (let i = P.length - 2; i >= 0; i--) s("circle", { class: "rt-week", cx: f1(P[i][0]), cy: f1(P[i][1]), r: 1.9 }, g);
    }
    const tone = (r) => L.toneOf(r.now.y);
    for (const r of rows) if (r !== picked) comet(g, tails.get(r.t).map((p) => [X(p.x), Y(p.y)]), tone(r), false);
    const dots = rows.map((r) => ({ r, name: r.t, x: X(r.now.x), y: Y(r.now.y), on: r === picked }));
    for (const d of dots.slice().sort((a, b) => a.on - b.on)) {
      const t = tone(d.r);
      if (d.r.now.firm) point(g, d.x, d.y, { tone: t, r: d.on ? 4.4 : 3.6, k: d.on ? 1 : 0.75 });
      else s("circle", { cx: f1(d.x), cy: f1(d.y), r: d.on ? 4.4 : 3.6, fill: "var(--lx-void)", stroke: L.hot(t), "stroke-width": 1.6 }, g);
      if (d.on) s("circle", { class: "po-ring", cx: f1(d.x), cy: f1(d.y), r: 9 }, g);
    }
    const taken = dots.map((d) => { const q = d.on ? 11 : 6; return [d.x - q, d.y - q, d.x + q, d.y + q]; }).concat([[zx - 24, y1 - 2, zx + 24, H]], picked ? path(picked, PATH).map((p) => [X(p.x) - 3, Y(p.y) - 3, X(p.x) + 3, Y(p.y) + 3]) : []), free = (b) => b[0] > x0 && b[2] < x1 && b[1] > y0 + 14 && b[3] < y1 - 16 && !taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    for (const d of groups(dots.slice().sort((a, b) => b.on - a.on), 9)) {
      const far = d.all.length === 1 && past.rx > 0 && Math.hypot(d.r.now.x / past.rx, d.r.now.y / past.ry) > 1, more = far ? " " + (flows() ? gapSaid(d.r.now.x) : F.pct(d.r.now.x / 100, 0, true)) : "", w = (d.name + more).length * (far ? 7.8 : 7.6), out = d.on ? 13 : 8, spots = [];
      for (const r of [0, 10, 20]) spots.push([d.x + out, d.y - 6 - r, "start"], [d.x + out, d.y - 6 + r, "start"], [d.x - out - w, d.y - 6 - r, "end"], [d.x - out - w, d.y - 6 + r, "end"], [d.x - w / 2, d.y - out - 13 - r, "middle"], [d.x - w / 2, d.y + out + r, "middle"]);
      const hit = spots.find(([x, y]) => free([x, y, x + w, y + 12]));
      if (!hit) continue;
      taken.push([hit[0], hit[1], hit[0] + w, hit[1] + 12]);
      const x = hit[2] === "start" ? hit[0] : hit[2] === "end" ? hit[0] + w : d.x;
      s("text", { class: d.on || far ? "bx-n1" : "lx-tx-1", x: f1(x), y: f1(hit[1] + 10), "text-anchor": hit[2], text: d.name + more }, g);
    }
    el.rtAt = (x, y) => { let best = null; for (const d of dots) { const q = Math.hypot(d.x - x, d.y - y); if (q < 24 && (!best || q < best.q)) best = { q, d }; } return best ? best.d.r : null; };
  }

  const bandCell = (o) => ({
    k: "b", t: "", min: 130, w: "minmax(130px, 1fr)", ...o,
    f(n, r, c) {
      const D = lens(), k = at();
      if (r.none) { box(n, c.w, c.h, "none" + r.none + c.w, (svg) => s("text", { class: "lx-tx-3", x: 0, y: f1(c.h / 2 + 4), text: r.none }, svg)); return; }
      why(n, rowSaid(r));
      box(n, c.w, c.h, [c.w, c.h, S.lens, S.norm, S.band, k, D.asOf].join("|"), (svg) => {
        const v = r.f.gap[S.norm].slice(D.warm), N = v.length, X = (i) => i / (N - 1) * (c.w - 8) + 1, y0 = c.h / 2, Y = (q) => y0 - q / S.band * (y0 - 3), pts = v.map((q, i) => [X(i), Y(q)]), line = L.pathOf(pts), under = line + `L${f1(X(N - 1))} ${f1(y0)}L${f1(X(0))} ${f1(y0)}Z`;
        s("path", { d: under, fill: L.hue("up"), "fill-opacity": 0.16, "clip-path": L.clip(svg, 0, 0, c.w, y0) }, svg);
        s("path", { d: under, fill: L.hue("down"), "fill-opacity": 0.16, "clip-path": L.clip(svg, 0, y0, c.w, y0) }, svg);
        s("path", { class: "lx-hair", d: `M0 ${Math.round(y0) + 0.5}H${c.w}` }, svg);
        s("path", { d: line, fill: "none", stroke: "var(--label-2)", "stroke-width": 1.2, "stroke-linejoin": "round" }, svg);
        const i = k - D.warm, e = pts[i];
        if (i < N - 1) s("path", { class: "lx-rule-r", d: `M${Math.round(e[0]) + 0.5} 0V${c.h}` }, svg);
        point(svg, e[0], e[1], { tone: L.toneOf(r.now.y), r: 2.4, k: 0.8 });
      });
    },
  });
  const cols = (w, coarse) => (w < 560 && B.tall(coarse) ? [
    B.under({ min: w < 300 ? 112 : 124, fr: 0.01, kept: true }), bandCell(w < 300 ? { min: 48, w: "minmax(48px, 1fr)" } : { min: 96, w: "minmax(96px, 1fr)" }),
    { k: "g", t: "Gap", min: 78, f(n, r) { if (r.none) return put(n, null); if (!n.rtA) { n.rtA = h("b"); n.rtB = h("small"); n.replaceChildren(n.rtA, n.rtB); n.classList.add("is-two"); } put(n.rtA, gapSaid(r.now.x)); put(n.rtB, speedSaid(r.now.y) + " a week", L.toneOf(r.now.y)); } },
  ] : [
    B.kept(cell.name({ min: 150, fr: 0.3 })), bandCell(),
    { k: "g", t: flows() ? "Gap, days" : "Gap", said: flows() ? "Typical days of option premium above or below its norm" : "Its price against the other funds, above or below its own norm", min: 56, by: (r) => (r.now ? r.now.x : null), f: (n, r) => put(n, r.now ? gapSaid(r.now.x) : null, r.now ? L.toneOf(r.now.x) : undefined) },
    { k: "y", t: "A week", said: "How far the gap moves in five sessions", min: 48, by: (r) => (r.now ? r.now.y : null), f: (n, r) => put(n, r.now ? speedSaid(r.now.y) : null, r.now ? L.toneOf(r.now.y) : undefined) },
    { k: "h", t: "Windows", said: "Norm and speed windows that put it in the same corner, of six", min: 52, p: 1, by: (r) => (r.now ? r.now.held : null), f: (n, r) => { put(n, r.now ? r.now.held + " of " + r.now.of : null); why(n, r.now ? (r.now.firm ? "Every window agrees: " : "The windows disagree; the most common is not certain: ") + QUADS[r.now.q].toLowerCase() : r.none); } },
  ]);
  function axis(host) {
    const D = lens();
    if (!D) return;
    const days = D.days.slice(D.warm);
    B.headScale(host, "b", D.asOf + S.lens, (svg, w) => { let held = days[0].slice(0, 7), end = -9; days.forEach((d, i) => { if (d.slice(0, 7) === held) return; held = d.slice(0, 7); const x = i / (days.length - 1) * (w - 8) + 1; if (x < end || x > w - 24) return; end = x + 34; s("text", { class: "lx-tx-3", x: f1(x), y: 11, text: F.day(d).slice(0, 3) }, svg); }); });
  }

  let plot = null, slide = null, when = null, bands = null, read = null, segs = null;
  function choose(t, said) {
    S.pick = t;
    keep();
    paint();
    if (said) { const r = rowsOf().find((x) => x.t === t); if (r) U.announce(rowSaid(r)); }
  }
  function controls() {
    if (segs) segs.remove();
    const wide = ROOM.matches, head = $("rtPl").querySelector(".ui-mod-h"), pick = (k, v) => { S[k] = v; if (k === "lens") S.k = null; keep(); paint(); };
    const speed = h("select", { class: "rt-sel", id: "rtVel", "aria-label": "Speed measured over", onchange: (e) => pick("vel", +e.target.value) }, VELS.map((v) => h("option", { value: v, selected: v === S.vel || null }, wide ? "speed over " + v + " days" : v + " days")));
    segs = h("div", { class: "rt-ctl" },
      U.segmented("Measured by", [{ label: "Prices" }, { label: "Flows", title: "Option premium, bought less sold" }], (i) => pick("lens", i ? "flows" : "prices"), flows() ? 1 : 0),
      U.segmented("Norm", [{ label: "Slow norm", title: "Half-life of 126 sessions" }, { label: wide ? "Fast norm" : "Fast", title: "Half-life of 63 sessions" }], (i) => pick("norm", NORMS[i]), NORMS.indexOf(S.norm)), speed);
    head.append(segs);
  }
  function lay() {
    const host = $("rtPlB");
    plot = h("div", { class: "lx-plot bx-fill ev-hero", tabindex: "0", role: "group" });
    slide = h("input", { type: "range", class: "rt-range", id: "rtDay", "aria-label": "Session shown", step: 1 });
    when = h("b", { class: "rt-when" });
    read = h("p", { class: "lx-meta rt-read" });
    host.replaceChildren(plot, read, h("div", { class: "rt-time" }, slide, when));
    const near = (e) => { const b = plot.getBoundingClientRect(); return plot.rtAt ? plot.rtAt(e.clientX - b.left, e.clientY - b.top) : null; };
    plot.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; const r = near(e); B.read(read, r ? rowSaid(r) : null); });
    plot.addEventListener("pointerleave", () => B.read(read, null));
    plot.addEventListener("click", (e) => { const r = near(e); if (r) choose(r.t, true); });
    plot.addEventListener("keydown", (e) => {
      const rows = rowsOf(), i = rows.findIndex((r) => r.t === S.pick), to = e.key === "ArrowRight" || e.key === "ArrowUp" ? i - 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? i + 1 : e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : null;
      if (to === null) return;
      e.preventDefault();
      choose(rows[clamp(to, 0, rows.length - 1)].t, true);
    });
    slide.addEventListener("input", () => { const D = lens(), v = +slide.value; S.k = v === D.days.length - 1 ? null : v; keep(); paint(); });
  }

  function sentence() {
    if (!S.P) return S.pending ? "" : S.bad ? "The stored closes could not be read just now." : "Too few funds hold a year of closes.";
    const D = lens();
    if (!D) return flows() ? "No year of option flow is stored for these funds yet." : "Too few funds hold a year of closes.";
    const rows = rowsOf(), a = rows[0], b = rows[rows.length - 1], last = at() === D.days.length - 1, go = (r) => (r.now.y >= 0 ? "gaining" : "losing"), lead = last ? "" : F.day(D.days[at()]) + ": ";
    if (flows()) return lead + a.t + " buying " + (last ? "runs " : "ran ") + F.px(a.now.x, 1) + " typical days above its norm; " + b.t + " " + F.px(Math.abs(b.now.x), 1) + " below.";
    return lead + a.t + (last ? " stands " : " stood ") + F.pct(a.now.x / 100, 0) + " above its norm, " + go(a) + "; " + b.t + " " + F.pct(Math.abs(b.now.x) / 100, 0) + " below, " + go(b) + ".";
  }
  function paint() {
    const D = lens(), again = !S.P && S.bad && !S.pending ? h("button", { type: "button", class: "ui-more", id: "rtRetry", onclick: retry }, "Retry") : null;
    B.say("rt", sentence(), again || (D ? [h("span", null, "Each against the other"), h("b", null, String(D.funds.length - 1)), h("span", null, "funds")] : null), !!again);
    $("rtMeta").textContent = S.P && S.P.asOf ? F.day(S.P.asOf) + " close" : "";
    if ((S.P || S.pending) && !segs) controls();
    if (segs && !S.P && !S.pending) { segs.remove(); segs = null; }
    if (!D) {
      plot = bands = null;
      for (const id of ["rtPlB", "rtBaB"]) { const n = $(id); if (S.pending) B.wait(n); else B.absent(n, S.P ? (flows() ? "The flow of these funds is not stored yet." : "Fewer than three funds hold 200 closes.") : "not read"); }
      return;
    }
    for (const id of ["rtPlB", "rtBaB"]) B.present($(id));
    if (!plot) lay();
    const rows = rowsOf(), k = at(), n = D.days.length;
    if (S.pick && !rows.some((r) => r.t === S.pick)) S.pick = null;
    S.band = Math.max(1, ...D.funds.flatMap((f) => f.gap[S.norm].slice(D.warm).map(Math.abs)));
    plot.setAttribute("aria-label", "Each fund by its gap from its norm, across, and the speed of that gap, up. " + rows.map(rowSaid).join(". ") + ". Arrow keys go through the funds.");
    L.stage(plot, drawPlane);
    slide.min = D.warm; slide.max = n - 1; slide.value = k;
    slide.setAttribute("aria-valuetext", F.day(D.days[k]));
    when.textContent = F.day(D.days[k]);
    const p = rows.find((r) => r.t === S.pick);
    B.rest(read, p ? rowSaid(p) + "; the line is its last eight weeks" : !ROOM.matches ? "dust: every session since " + F.day(D.days[D.warm]) + MID + "hollow: not certain" : "tails are two weeks" + MID + "hollow where the windows disagree" + MID + "dust: every fund, each session since " + F.day(D.days[D.warm]));
    if (!bands) bands = T.table($("rtBaB"), { label: "Each fund's gap from its own norm", key: (r) => r.key, get fill() { return B.flow() ? null : [28, 120]; }, sorts: true, cols, get scroll() { return B.flow(); }, said: (r) => (r.none ? r.t + ": " + r.none : rowSaid(r)), href: (r) => "/flows/ticker/?t=" + encodeURIComponent(r.t), on: (r) => r.t === S.pick, pick(r, e) { if (e.metaKey || e.ctrlKey || e.shiftKey || r.none) return false; choose(S.pick === r.t ? null : r.t, false); return true; }, fit: () => axis($("rtBaB")) });
    bands.set(rows.concat((D.absent || []).map((a) => ({ t: a.t, name: a.group, key: a.t, none: a.say || "Not stored." }))));
    B.rest($("rtBaM"), !ROOM.matches ? "one scale, since " + F.day(D.days[D.warm]) : (flows() ? "typical days of premium, " : "price against the others, ") + F.day(D.days[D.warm]) + " to " + F.day(D.days[n - 1]) + ", one scale");
  }

  async function load() {
    S.pending = true;
    S.bad = false;
    const r = await B.json("/api/flows/rotation");
    S.P = r.body && r.body.v === 2 ? r.body : null;
    S.bad = !r.body;
    S.pending = false;
    const D = lens(), i = D && S.day ? D.days.indexOf(S.day) : -1;
    if (D && i >= D.warm && i < D.days.length - 1) S.k = i;
    paint();
    status.textContent = S.P ? "Closes loaded." : sentence();
    if (S.refocus) { S.refocus = false; const to = $("rtRetry"); if (to) to.focus(); else { status.tabIndex = -1; status.focus(); } }
  }
  function retry() { if (S.pending) return; S.refocus = true; load(); }

  B.PHONE.addEventListener("change", paint);
  ROOM.addEventListener("change", () => { if (segs) controls(); paint(); });
  if (window.FlowsUI.asset) window.FlowsUI.asset.load();
  paint();
  load();
})();
