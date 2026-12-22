(() => {
  "use strict";

  function uniform(seed) {
    let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = seed >>> 0;
    const next = () => { const t = (a + b + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0; return (t >>> 0) / 4294967296; };
    for (let i = 0; i < 15; i++) next();
    return next;
  }

  function sample(n, seed) {
    const u = uniform(seed), x = [], y = [];
    for (let i = 0; i < n; i++) {
      const v = 0.8 + 4.6 * u(), e = Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
      x.push(v);
      y.push(2.1 + 0.62 * v + 0.62 * e);
    }
    return { x, y };
  }

  function ols(x, y) {
    const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
    let sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sxx += (x[i] - mx) ** 2; sxy += (x[i] - mx) * (y[i] - my); }
    const slope = sxy / sxx, start = my - slope * mx;
    let rss = 0;
    for (let i = 0; i < n; i++) rss += (y[i] - start - slope * x[i]) ** 2;
    return { n, mx, sxx, slope, start, s2: rss / (n - 2) };
  }

  function influence(x, y, i) {
    const all = ols(x, y), rest = ols(x.filter((v, j) => j !== i), y.filter((v, j) => j !== i));
    const h = 1 / all.n + (x[i] - all.mx) ** 2 / all.sxx, e = y[i] - all.start - all.slope * x[i];
    return { all, rest, leverage: h, mean: 2 / all.n, student: e / Math.sqrt(rest.s2 * (1 - h)), cook: (e * e * h) / (2 * all.s2 * (1 - h) ** 2), change: all.slope - rest.slope, residual: e };
  }

  if (typeof document === "undefined") { globalThis.__ReadFigureTest = { uniform, sample, ols, influence }; return; }

  const host = document.querySelector("[data-figure='leverage']");
  if (!host) return;
  const NS = "http://www.w3.org/2000/svg", N = 40, data = sample(N, 7), one = { x: 9.35, y: 3.1 };
  const X = [...data.x, one.x], Y = [...data.y, one.y], X0 = 0, X1 = 10.4, Y0 = Math.min(...data.y) - 0.35, Y1 = 8.4;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  const put = (tag, at, on = svg) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); on.append(e); return e; };
  const hand = document.createElement("div");
  hand.className = "lv-hand";
  hand.tabIndex = 0;
  hand.setAttribute("role", "slider");
  hand.setAttribute("aria-label", "The bright observation, moved with the arrow keys");
  host.prepend(svg, hand);
  const GLOW = 8, SOFT = 5;
  let W = 0, H = 0, parts = null;
  const px = (v) => ((v - X0) / (X1 - X0)) * W, py = (v) => H - ((v - Y0) / (Y1 - Y0)) * H;
  const said = (v, d = 2) => (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(d);

  function build() {
    W = host.clientWidth;
    H = Math.round(Math.max(280, Math.min(W * 0.5, window.innerHeight * 0.62)));
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.setAttribute("height", H);
    svg.replaceChildren();
    const soft = window.innerWidth < 2000 ? SOFT : SOFT * 1.6;
    const beam = (cls) => [...Array.from({ length: GLOW }, (_, k) => put("line", { class: "lv-glow " + cls, "stroke-width": (2 * soft * Math.sqrt(2 * Math.log(GLOW / (k + 0.5)))).toFixed(1) })), put("line", { class: "lv-line " + cls })];
    parts = { was: beam("is-was"), now: beam("is-now"), drop: beam("is-drop"), tags: [put("text", { class: "lv-tag is-was" }), put("text", { class: "lv-tag is-now", "text-anchor": "end" })] };
    for (let i = 0; i < N; i++) put("circle", { cx: px(X[i]).toFixed(1), cy: py(Y[i]).toFixed(1), r: 2.6, class: "lv-dot" });
    draw();
  }

  function line(pair, x1, y1, x2, y2) { for (const l of pair) { l.setAttribute("x1", x1); l.setAttribute("y1", y1); l.setAttribute("x2", x2); l.setAttribute("y2", y2); } }

  function draw() {
    X[N] = one.x; Y[N] = one.y;
    const r = influence(X, Y, N), at = (f, v) => py(f.start + f.slope * v);
    line(parts.was, 0, at(r.rest, X0), W, at(r.rest, X1));
    line(parts.now, 0, at(r.all, X0), W, at(r.all, X1));
    line(parts.drop, px(one.x), py(one.y), px(one.x), at(r.all, one.x));
    hand.style.left = px(one.x) + "px";
    hand.style.top = py(one.y) + "px";
    const phone = W < 700, tag = phone ? 5.9 : 6.6, high = phone ? 8.5 : 6.6;
    const [was, now] = parts.tags;
    was.textContent = "without it " + said(r.rest.slope);
    was.setAttribute("text-anchor", "end");
    was.setAttribute("x", px(high)); was.setAttribute("y", at(r.rest, high) - 16);
    now.textContent = "with it " + said(r.all.slope);
    now.setAttribute("text-anchor", "start");
    now.setAttribute("x", px(tag)); now.setAttribute("y", at(r.all, tag) + 26);
    const out = { without: said(r.rest.slope), with: said(r.all.slope), leverage: said(r.leverage), mean: said(r.mean), student: said(r.student, 1), cook: said(r.cook), change: said(r.change) };
    for (const o of document.querySelectorAll("[data-out]")) if (o.textContent !== out[o.dataset.out]) o.textContent = out[o.dataset.out];
    hand.setAttribute("aria-valuemin", X0); hand.setAttribute("aria-valuemax", X1); hand.setAttribute("aria-valuenow", one.x.toFixed(1));
    hand.setAttribute("aria-valuetext", `At ${said(one.x, 1)}, ${said(one.y, 1)} the slope is ${out.with} instead of ${out.without}.`);
  }

  const put2 = (x, y) => { one.x = Math.min(X1 - 0.3, Math.max(X0 + 0.3, x)); one.y = Math.min(Y1 - 0.4, Math.max(Y0 + 0.4, y)); draw(); };
  let held = null;
  hand.addEventListener("pointerdown", (e) => { if (e.button) return; const b = host.getBoundingClientRect(); held = { dx: e.clientX - b.left - px(one.x), dy: e.clientY - b.top - py(one.y) }; hand.setPointerCapture(e.pointerId); });
  hand.addEventListener("pointermove", (e) => { if (!held) return; const b = host.getBoundingClientRect(); put2(X0 + ((e.clientX - b.left - held.dx) / W) * (X1 - X0), Y0 + ((H - (e.clientY - b.top - held.dy)) / H) * (Y1 - Y0)); });
  hand.addEventListener("touchmove", (e) => { if (held) e.preventDefault(); }, { passive: false });
  for (const k of ["pointerup", "pointercancel"]) hand.addEventListener(k, () => { held = null; });
  hand.addEventListener("keydown", (e) => { const step = e.shiftKey ? 0.5 : 0.1, m = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key]; if (!m) return; e.preventDefault(); put2(one.x + m[0], one.y + m[1]); });
  build();
  if (window.ResizeObserver) { let w = W; new ResizeObserver(() => { if (host.clientWidth !== w) { w = host.clientWidth; build(); } }).observe(host); }
})();
