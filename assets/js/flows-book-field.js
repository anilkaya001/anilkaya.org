(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.bookKit, L = UI && UI.lux;
  if (!K || !L || UI.bookField) return;
  const { h, s } = UI;
  const { f1, beam, point, hue, ink, rgba } = L, P = K.picture;
  const MORPH = 320;
  const TEXT = 6.1, SIDE = 0.055, AXIS = 58, CORE = 3.4, LEVELS = 255, TURNS = 16, FULL = 0.98, UNDER = 0.86;
  const grain = (c, r) => { const f = 52.9829189 * ((0.06711056 * c + 0.00583715 * r) % 1); return f - Math.floor(f) - 0.5; };
  const axisMoney = (v, step) => { const unit = Math.abs(v) >= 1e6 ? 1e6 : Math.abs(v) >= 1e3 ? 1e3 : 1, u = step / unit; return UI.F.money(v, true, Number.isInteger(u) ? 0 : Number.isInteger(Math.round(u * 1e6) / 1e5) ? 1 : 2); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const ease = (t) => 1 - (1 - t) ** 3;

  const LINEAR = Float64Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  const bright = (c, a, bg) => { let y = 0; for (let i = 0; i < 3; i++) y += [0.2126, 0.7152, 0.0722][i] * LINEAR[Math.round(a * c[i] + (1 - a) * bg[i])]; return y; };
  const lamps = new Map();

  function lampOf(tone) {
    const cold = ink(tone === "ice" ? "--ice" : "--white"), hot = ink(tone === "ice" ? "--ice-hot" : "--white-hot"), sides = [[ink("--up"), ink("--up-hot")], [ink("--down"), ink("--down-hot")]], bg = mix(ink("--lx-void"), ink("--lx-pane"), UNDER), key = [tone, cold, hot, sides, bg].join();
    if (lamps.has(key)) return lamps.get(key);
    const colour = new Float32Array(2 * (TURNS + 1) * (LEVELS + 1) * 4);
    for (let l = 0; l <= LEVELS; l++) {
      const v = l / LEVELS, k = v ** CORE, all = [];
      let least = Infinity;
      for (let side = 0; side < 2; side++) for (let t = 0; t <= TURNS; t++) {
        const f = t / TURNS, turn = f * f * (3 - 2 * f), c = mix(mix(cold, sides[side][0], 0.92 * turn), mix(hot, sides[side][1], turn), k), y = bright(c, FULL * v, bg);
        all.push(c);
        if (y < least) least = y;
      }
      all.forEach((c, i) => {
        let lo = 0, hi = FULL * v;
        for (let n = 0; n < 12; n++) { const m = (lo + hi) / 2; if (bright(c, m, bg) < least) lo = m; else hi = m; }
        const o = 4 * (i * (LEVELS + 1) + l);
        colour[o] = c[0]; colour[o + 1] = c[1]; colour[o + 2] = c[2]; colour[o + 3] = 255 * (v > 0 ? hi : 0);
      });
    }
    lamps.set(key, colour);
    return colour;
  }

  function tint(light, cols, rows, zero, tone) {
    const cv = document.createElement("canvas"), lamp = lampOf(tone);
    cv.width = cols; cv.height = rows;
    const g = cv.getContext("2d"), img = g.createImageData(cols, rows), px = img.data;
    for (let r = 0; r < rows; r++) {
      const away = (zero - r - 0.5) / rows, turn = Math.round(Math.min(1, Math.abs(away) / SIDE) * TURNS), row = ((away > 0 ? 0 : TURNS + 1) + turn) * (LEVELS + 1);
      for (let c = 0, i = r * cols; c < cols; c++, i++) {
        if (light[i] < 0.004) continue;
        const o = 4 * i, q = 4 * (row + Math.min(LEVELS, Math.round(light[i] * LEVELS)));
        px[o] = lamp[q]; px[o + 1] = lamp[q + 1]; px[o + 2] = lamp[q + 2]; px[o + 3] = lamp[q + 3] + grain(c, r);
      }
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  function slice(host, o) {
    return L.stage(host, (el, W, H) => {
      if (H < 40) return;
      const svg = L.svgIn(el, W, H, ""), foot = 16, y0 = H - foot, tall = y0 - 8, bins = Math.max(60, Math.round(W / 2)), beside = o.ghost || o.other || null, [d, b] = P.slicesOf([o, beside].filter(Boolean), o.at, { lo: o.lo, hi: o.hi, bins });
      const X = (v) => (v - o.lo) / (o.hi - o.lo) * W, at = (i) => [(i + 0.5) / bins * W, y0 - d[i] * tall], pts = Array.from(d, (v, i) => at(i)), line = L.pathOf(pts), cut = X(-o.tail.var), zero = X(0);
      const area = (a, b) => { const p = pts.filter(([x]) => x >= a && x <= b); return p.length > 1 ? `M${f1(p[0][0])} ${y0}` + p.map(([x, y]) => `L${f1(x)} ${f1(y)}`).join("") + `L${f1(p[p.length - 1][0])} ${y0}Z` : ""; };
      const id = [L.nextId("sl"), L.nextId("sl"), L.nextId("sl")];
      s("path", { d: area(cut, zero), fill: L.fade(svg, "down", 0.3, 0.06, id[0]) }, svg);
      s("path", { d: area(zero, W), fill: L.fade(svg, "up", 0.3, 0.06, id[1]) }, svg);
      s("path", { d: area(0, cut), fill: L.fade(svg, "down", 0.9, 0.55, id[2]) }, svg);
      s("path", { class: "lx-rule-l", d: `M0 ${y0 + 0.5}H${W}` }, svg);
      s("path", { class: "bk-zero", d: `M${f1(zero)} ${y0 - tall}V${y0 + 3}` }, svg);
      if (b) s("path", { class: o.ghost ? "bk-ghost" : "bk-other", "data-tone": o.ghost ? null : o.other.tone, d: L.pathOf(Array.from(b, (v, i) => [(i + 0.5) / bins * W, y0 - v * tall])) }, svg);
      beam(svg, line, { tone: o.tone, w: 1.1, k: 0.35 });
      if (cut > 4) s("path", { class: "bk-cut", d: `M${f1(cut)} ${y0 - Math.min(tall, 26)}V${y0 + 3}` }, svg);
      if (o.mark !== null && o.mark > o.lo && o.mark < o.hi) s("path", { class: "bk-cross", d: `M${f1(X(o.mark))} 0V${y0}` }, svg);
      const ticks = P.ticksOf(o.lo, o.hi, Math.max(3, Math.floor(W / 64)));
      for (const v of ticks.at) { const x = X(v); if (x > 18 && x < W - 18) s("text", { class: v === 0 ? "lx-tx-2" : "lx-tx-3", x: f1(x), y: H - 3, "text-anchor": "middle", text: v === 0 ? "$0" : axisMoney(v, ticks.step) }, svg); }
    });
  }

  function record(host, r) {
    return L.stage(host, (el, W, H) => {
      const svg = L.svgIn(el, W, H, "");
      if (!r) { s("path", { class: "lx-hair", d: `M0 ${Math.round(H / 2) + 0.5}H${W}` }, svg); return; }
      const n = r.list.length, each = W / n, of = (d, v) => v / (Math.abs(d.cut) || 1), far = r.list.flatMap((d) => [of(d, d.got), of(d, d.cut)]), hi = Math.min(4, Math.max(0, ...far)), per = (H - 2) / (hi - Math.min(0, ...far) || 1), X = (i) => (i + 0.5) * each, Y = (v) => 1 + (hi - v) * per, mid = f1(Y(0));
      const bars = (list) => list.map(([d, i]) => { const x = f1(X(i)), v = of(d, d.got); return `M${x} ${mid}V` + (v > hi ? `7M${x} 4V1` : f1(Y(v))); }).join(""), all = r.list.map((d, i) => [d, i]), out = all.filter(([d]) => d.got < d.cut);
      s("path", { class: "bk-day-in", d: bars(all.filter(([d]) => d.got >= d.cut)), "stroke-width": f1(Math.max(1, Math.min(2, each * 0.5))) }, svg);
      s("path", { class: "bk-day-line", d: L.pathOf(all.map(([d, i]) => [X(i), Y(of(d, d.cut))])) }, svg);
      if (out.length) beam(svg, bars(out), { tone: "down", w: 1.6, k: 0.8, cap: "butt" });
    });
  }

  function mount(host, o = {}) {
    let D = null, box = null, frames = [], picture = null, was = null, raf = 0, cursor = null, pinned = false, stage = null, top = null, back = null, words = null;
    host.tabIndex = 0;
    host.setAttribute("role", "group");

    const X = (at) => box.x0 + at * box.each, Xp = (i) => box.x0 - (box.back + box.past.length - 1 - i) * box.each;
    const Y = (v) => box.y0 + (box.hi - v) / (box.hi - box.lo) * (box.y1 - box.y0), V = (y) => box.hi - (y - box.y0) / (box.y1 - box.y0) * (box.hi - box.lo);

    function measure(W, H) {
      const small = W < P.PICTURE.SMALL, last = D.along[D.end], edge = small ? 94 : 104, p0 = small ? 0 : AXIS, x1 = W - edge, back = D.open ? Math.max(0, 1 - D.along[0]) : 1;
      const past = D.past.slice(D.past.length - P.pastCount(last, D.past.length)), span = past.length ? back + past.length - 1 : 0, each = (x1 - p0) / (last + span), x0 = Math.round(x1 - last * each);
      const [lo, hi] = P.rangeOf(D.ghost ? [...frames, ...D.ghost] : frames, past.map((p) => p.v), [D.even]);
      box = { W, H, small, last, past, back, each: (x1 - x0) / last, p0, x0, x1, y0: 10, y1: H - 22, lo, hi };
    }

    function light() {
      const cols = Math.max(40, Math.round((box.x1 - box.x0) / 2)), rows = Math.max(40, Math.round((box.y1 - box.y0) / 2));
      return tint(P.lightOf(frames, { lo: box.lo, hi: box.hi, last: box.last, cols, rows, done: D.field.done }), cols, rows, rows * box.hi / (box.hi - box.lo), D.tone);
    }

    function lay(k) {
      const g = back.getContext("2d"), dpr = back.width / box.W, x = box.x0 * dpr, y = box.y0 * dpr, w = (box.x1 - box.x0) * dpr, hh = (box.y1 - box.y0) * dpr;
      g.clearRect(0, 0, back.width, back.height);
      g.imageSmoothingQuality = "high";
      if (was && k < 1) { g.globalAlpha = 1 - k; g.drawImage(was, x, y, w, hh); }
      g.globalAlpha = k;
      g.drawImage(picture, x, y, w, hh);
      g.globalAlpha = 1;
    }

    const lineAt = (p, of = frames) => { const pts = []; for (let i = 0; i <= P.PICTURE.STEPS; i++) { const at = (i / P.PICTURE.STEPS) ** 1.4 * box.last; pts.push([X(at), Y(P.quantileAt(of, at, p))]); } return L.pathOf(pts); };

    function dates(svg) {
      const n = D.end, first = D.open && n > 0 ? 1 : 0, every = Math.max(1, Math.ceil((box.small ? 46 : 54) / box.each)), said = (j) => (D.open && j === 0 ? "Today" : j === n || every > 1 || box.small ? K.sayDay(D.dates[j]) : K.sayWeekday(D.dates[j]).slice(0, 3) + " " + Number(D.dates[j].slice(8)));
      for (let j = n; j >= first; j -= every) if (j === n || X(D.along[j]) - box.x0 > 40) s("text", { class: j === n ? "lx-tx-2" : "lx-tx-3", x: f1(X(D.along[j])), y: box.H - 6, "text-anchor": "middle", text: said(j) }, svg);
      if (box.past.length && (Xp(0) < 40 ? Math.max(L_IN, Xp(0)) + 42 : Xp(0) + 22) < box.x0 - 24) s("text", { class: "lx-tx-3", x: f1(Math.max(L_IN, Xp(0))), y: box.H - 6, "text-anchor": Xp(0) < 40 ? "start" : "middle", text: K.sayDay(box.past[0].day) }, svg);
      s("text", { class: "lx-tx-1", x: f1(box.x0), y: box.H - 6, "text-anchor": "middle", text: D.now }, svg);
    }
    const L_IN = 14;

    function events(svg) {
      const inside = D.events.filter((e) => e.j <= D.end), days = [...new Set(inside.map((e) => e.j))];
      for (const j of days) s("path", { class: inside.some((e) => e.j === j && e.kind === "report") ? "bk-day is-report" : "bk-day", d: `M${f1(X(D.along[j]))} ${box.y0}V${box.y1 + 4}` }, svg);
      const by = new Map();
      for (const e of inside) { const key = e.j + e.kind + (e.sure === false); if (!by.has(key)) by.set(key, { ...e, names: [] }); by.get(key).names.push(e.t); }
      const list = [...by.values()].map((e) => { const text = `${e.names.length > 2 ? e.names.length : e.names.join(", ")} ${K.EVENT_WORDS[e.kind]}${e.names.length > 1 && e.kind === "report" ? "s" : ""}${K.isGuess(e) ? ", estimated" : ""}`; return { ...e, text: e.names.length > 1 && e.kind === "expiry" ? text.replace("expiry", "expiries") : text, x: X(D.along[e.j]) }; }).map((e) => ({ ...e, width: e.text.length * TEXT }));
      if (box.small) list.sort((a, b) => (b.kind === "report") - (a.kind === "report"));
      for (const w of P.placeWords(list, { from: box.x0 + 4, to: box.small ? box.x1 : box.x1 + 60, lanes: 3 })) if (w.lane !== null) s("text", { class: w.kind === "report" ? "lx-tx-2 bk-amber" : "lx-tx-3", x: f1(w.at), y: f1(box.y1 - 5 - w.lane * 14), "text-anchor": w.anchor, text: w.text }, svg);
    }

    function levels(svg) {
      const far = box.last, list = [], seen = new Set(), over = (v) => P.chanceAt(D.field, frames, far, v).above;
      for (const p of P.PICTURE.LINES) {
        const v = P.quantileAt(frames, far, p), text = UI.F.money(v, true);
        if (seen.has(text)) continue;
        seen.add(text);
        list.push({ y: Y(v), v, text, p: Math.max(over(v), 1 - p), edge: p < 0.06 || p > 0.94, mid: p === 0.5 });
      }
      if (box.lo < 0 && box.hi > 0 && !seen.has("$0")) list.push({ y: Y(0), v: 0, p: over(0), zero: true, text: "$0" });
      if (D.even !== null && D.even > box.lo && D.even < box.hi) list.push({ y: Y(D.even), v: D.even, p: over(D.even), even: true, text: "Cost" });
      const shown = box.small ? list.filter((l) => l.even || l.zero || l.mid || l.edge) : list;
      s("text", { class: "lx-tx-3", x: box.W - L_IN, y: box.y0 + 1, "text-anchor": "end", text: box.small ? "or more" : "at or above" }, svg);
      for (const l of P.spreadLabels(shown, P.PICTURE.LABEL, box.y0 + 14, box.y1 - 4)) {
        const x = box.x1 + 10;
        s("path", { class: "lx-hair", d: `M${f1(box.x1)} ${f1(l.y)}L${f1(x - 3)} ${f1(l.at)}` }, svg);
        s("text", { class: l.even ? "lx-tx-1" : l.v < 0 ? "lx-tx-down" : l.v > 0 ? "lx-tx-up" : "lx-tx-1", x: f1(x), y: f1(l.at + 4), text: l.text }, svg);
        s("text", { class: "lx-tx-2", x: box.W - L_IN, y: f1(l.at + 4), "text-anchor": "end", text: K.share(l.p) }, svg);
      }
    }

    function paint(el, W, H) {
      if (!D || W < 40 || H < 40) return;
      measure(W, H);
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      back = h("canvas", { class: "lx-cv", width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": "true" });
      el.append(back);
      picture = light();
      const svg = L.svgIn(el, W, H, ""), ticks = P.ticksOf(box.lo, box.hi, box.small ? 5 : 7);
      for (const v of ticks.at) {
        s("path", { class: v === 0 ? "bk-zero" : "lx-hair", d: `M${box.p0} ${f1(Y(v))}H${f1(box.x1)}` }, svg);
        if (!box.small && Y(v) > box.y0 + 8 && Y(v) < box.y1 - 2) s("text", { class: v === 0 ? "lx-tx-2" : "lx-tx-3", x: AXIS - 8, y: f1(Y(v) + 4), "text-anchor": "end", text: v === 0 ? "$0" : axisMoney(v, ticks.step) }, svg);
      }
      s("path", { class: "bk-now", d: `M${f1(box.x0)} ${box.y0}V${box.y1 + 4}` }, svg);
      events(svg);
      for (const p of P.PICTURE.LINES) if (p !== 0.5) s("path", { class: "bk-q", d: lineAt(p) }, svg);
      if (D.ghost) for (const p of [0.05, 0.5, 0.95]) s("path", { class: "bk-ghost", d: lineAt(p, D.ghost) }, svg);
      if (D.even !== null && D.even > box.lo && D.even < box.hi) s("path", { class: "lx-ref bk-even", d: `M${f1(box.x0)} ${f1(Y(D.even))}H${f1(box.x1)}` }, svg);
      s("path", { class: "bk-case", d: lineAt(0.5) }, svg);
      beam(svg, lineAt(0.5), { tone: "white", w: 1.5, k: 0.7 });
      const { past } = box;
      if (past.length > 1 && !box.small && box.x0 - box.p0 > 100) {
        const near = past.filter((q, i) => Xp(i) < box.p0 + 100).map((q) => Y(q.v)), clear = (y) => ticks.at.every((v) => Math.abs(Y(v) - y - 3) > 17) && near.every((q) => q < y - 14 || q > y + 20), at = P.PICTURE.NOTE.map((o) => (o < 0 ? box.y1 - 18 + o : box.y0 + o)).find(clear);
        if (at !== undefined) ["Past closes at", "today's volatility"].forEach((text, i) => s("text", { class: "lx-tx-3", x: box.p0, y: f1(at + 14 * i), text }, svg));
      }
      if (past.length) beam(svg, L.pathOf([...past.map((q, i) => [Xp(i), Y(q.v)]), [box.x0, Y(0)]]), { tone: "white", w: 1.3, k: 0.35 });
      point(svg, box.x0, Y(0), { tone: "white", r: 2.6, k: 1 });
      dates(svg);
      levels(svg);
      top = L.svgIn(el, W, H, "");
      words = h("p", { class: "visually-hidden" }, D.said());
      el.append(words);
      back.style.setProperty("--from", `${f1(box.x0 / W * 100)}%`);
      if (was && UI.reduced() === false) morph(); else lay(1);
      if (cursor) mark();
    }

    function morph() {
      const from = performance.now();
      cancelAnimationFrame(raf);
      const step = (now) => { const k = Math.min(1, (now - from) / MORPH); lay(ease(k)); if (k < 1) raf = requestAnimationFrame(step); else was = null; };
      raf = requestAnimationFrame(step);
    }

    function mark() {
      top.replaceChildren();
      if (!cursor) { if (o.read) o.read(null); return; }
      const at = D.along[cursor.j], x = X(at), y = Math.max(box.y0, Math.min(box.y1, Y(cursor.v))), c = P.chanceAt(D.field, frames, at, cursor.v), down = c.below <= c.above;
      const lo = down ? y : Math.max(box.y0, Y(P.quantileAt(frames, at, 0.998))), hi = down ? Math.min(box.y1, Y(P.quantileAt(frames, at, 0.002))) : y;
      s("path", { class: "bk-cross", d: `M${f1(box.x0)} ${f1(y)}H${f1(box.x1)}M${f1(x)} ${box.y0}V${box.y1 + 4}` }, top);
      if (hi - lo > 1) beam(top, `M${f1(x)} ${f1(lo)}V${f1(hi)}`, { tone: down ? "down" : "up", w: 2, k: 0.9, cap: "butt" });
      point(top, x, y, { tone: "white", r: 3, k: 1 });
      if (o.read) o.read({ ...c, amount: cursor.v, day: D.dates[cursor.j], j: cursor.j, at });
    }

    const snap = (v) => { const step = P.ticksOf(box.lo, box.hi, 60).step; return Math.round(v / step) * step; };
    function at(e) {
      const r = host.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < box.x0 - 6 || x > box.x1 + 30) return null;
      const to = (x - box.x0) / box.each; let j = 0;
      for (let i = 1; i <= D.end; i++) if (Math.abs(D.along[i] - to) < Math.abs(D.along[j] - to)) j = i;
      return { j, v: snap(Math.max(box.lo, Math.min(box.hi, V(y)))) };
    }
    const set = (next) => { if (!box || !D) return; const same = next && cursor && next.j === cursor.j && next.v === cursor.v; if (same || (!next && !cursor)) return; cursor = next; mark(); };

    let down = null;
    host.addEventListener("pointerdown", (e) => { if (!box || !D || e.button > 0) return; const c = at(e); if (!c) return; down = e.pointerId; pinned = true; if (e.pointerType !== "touch") host.setPointerCapture(e.pointerId); set(c); });
    host.addEventListener("pointermove", (e) => { if (!box || !D) return; if (down === e.pointerId || (!pinned && e.pointerType === "mouse")) { const c = at(e); if (c) set(c); else if (!pinned) set(null); } });
    const lift = (e) => { if (down === e.pointerId) down = null; };
    host.addEventListener("pointerup", lift);
    host.addEventListener("pointercancel", lift);
    host.addEventListener("pointerleave", (e) => { if (!pinned && e.pointerType === "mouse") set(null); });
    host.addEventListener("dblclick", () => { pinned = false; set(null); });
    document.addEventListener("pointerdown", (e) => { if (pinned && !host.contains(e.target)) { pinned = false; set(null); } });
    host.addEventListener("keydown", (e) => {
      if (!box || !D) return;
      if (e.key === "Escape") { if (!cursor) return; e.preventDefault(); pinned = false; set(null); return; }
      const step = P.ticksOf(box.lo, box.hi, 60).step * (e.shiftKey ? 5 : 1), c = cursor || { j: D.end, v: snap(P.quantileAt(frames, box.last, 0.05)) };
      const next = { ArrowLeft: { ...c, j: c.j - 1 }, ArrowRight: { ...c, j: c.j + 1 }, ArrowUp: { ...c, v: c.v + step }, ArrowDown: { ...c, v: c.v - step }, Home: { ...c, j: 0 }, End: { ...c, j: D.end }, Enter: c }[e.key];
      if (!next) return;
      e.preventDefault();
      pinned = true;
      set({ j: Math.max(0, Math.min(D.end, next.j)), v: Math.max(box.lo, Math.min(box.hi, next.v)) });
    });
    host.addEventListener("focus", () => { if (box && D && !cursor && host.matches(":focus-visible")) { pinned = true; set({ j: D.end, v: snap(P.quantileAt(frames, box.last, 0.05)) }); } });
    host.addEventListener("blur", () => { if (pinned && down === null) { pinned = false; set(null); } });

    return Object.freeze({
      set(next) {
        const first = !D;
        was = first || !picture ? null : picture;
        D = next;
        frames = P.framesOf(D.field, D.along[D.end]);
        if (cursor && cursor.j > D.end) cursor = null;
        host.setAttribute("aria-label", D.label);
        if (stage) stage.set(paint); else stage = L.stage(host, paint);
      },
      clear() { D = null; cursor = null; picture = was = null; host.replaceChildren(); if (o.read) o.read(null); },
      cursor: () => cursor, put: (c) => { pinned = !!c; set(c); }, box: () => box, frames: () => frames,
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookField: Object.freeze({ mount, slice, record }) }));
})();
