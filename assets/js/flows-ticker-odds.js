(() => {
  "use strict";

  const LINES = Object.freeze([0.05, 0.25, 0.5, 0.75, 0.95]);
  const LOOK = Object.freeze({ ROOMY: 420, PITCH: 14, WIDEST: 9, LEAST: 26, WEEKS: 14, HEAD: 34, LAG: 2, LIGHT: 0.68, EASE: 0.92, FAINT: 0.55, HATCH: 5, PAD: 0.05, SNAP: 4, OPEN: 420, WAIT: 250, DARK: 0.0005 });
  const DAY = 86400;
  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const secs = (iso) => Date.parse(iso + "T00:00:00Z") / 1000;
  const isoOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  const weekOf = (iso) => Math.floor((secs(iso) / DAY + 3) / 7);

  const past = (day, lastBar, weekly) => (weekly ? weekOf(day) <= weekOf(lastBar) : day <= lastBar);
  function slotsOf(dates, end, lastBar, weekly) {
    const out = [];
    for (let s = 1; s <= end; s++) {
      if (past(dates[s], lastBar, weekly) || (weekly && s < end && weekOf(dates[s + 1]) === weekOf(dates[s]))) continue;
      out.push(s);
    }
    return out;
  }
  const slotAt = (slots, dates, s, lastBar, weekly) => (!(s >= 1) || s >= dates.length || past(dates[s], lastBar, weekly) ? -1 : slots.findIndex((x) => x >= s));

  function lastOf(bar, px, session, own) {
    const day = session && weekOf(session) === weekOf(bar) ? session : bar;
    return Array.isArray(own) && String(own[0]) > day && fin(own[4]) ? { day: String(own[0]).slice(0, 10), px: own[4] } : { day, px };
  }

  function homeOf(n, slots, width, gutter, weekly) {
    const room = Math.max(80, width - gutter);
    const back = Math.min(n, Math.max(Math.round(1.5 * slots), weekly ? LOOK.WEEKS : Math.max(LOOK.LEAST, Math.ceil(room / LOOK.WIDEST) - slots)));
    return { from: n - back, to: n + slots + (gutter * (back + slots)) / room };
  }

  const glow = (p) => Math.pow(Math.max(0, 1 - Math.abs(2 * p - 1)), LOOK.EASE);

  function light(P, ramp, out) {
    for (let r = 0; r < P.length; r++) {
      const g = P[r] === P[r] ? glow(P[r]) : 0, c = Math.min(255, Math.max(0, Math.round(g * 255))) * 4;
      out[r * 4] = ramp[c]; out[r * 4 + 1] = ramp[c + 1]; out[r * 4 + 2] = ramp[c + 2];
      out[r * 4 + 3] = Math.round(255 * LOOK.LIGHT * g);
    }
    return out;
  }

  function place(ys, gap, lo, hi) {
    const n = ys.length, g = n > 1 ? Math.min(gap, Math.max(0, hi - lo) / (n - 1)) : gap, blocks = [], out = [];
    for (let i = 0; i < n; i++) {
      blocks.push([ys[i] - i * g, 1]);
      while (blocks.length > 1) {
        const b = blocks[blocks.length - 1], a = blocks[blocks.length - 2];
        if (a[0] / a[1] <= b[0] / b[1]) break;
        a[0] += b[0]; a[1] += b[1]; blocks.pop();
      }
    }
    for (const [sum, k] of blocks) { const at = Math.min(hi - (n - 1) * g, Math.max(lo, sum / k)); for (let j = 0; j < k; j++) out.push(at + out.length * g); }
    return out;
  }

  function profile(P) {
    const n = P.length - 1, W = new Float64Array(n);
    let top = 0;
    for (let r = 0; r < n; r++) { W[r] = Math.max(0, P[r + 1] - P[r]); if (W[r] > top) top = W[r]; }
    if (!(top > 0)) return null;
    for (let r = 0; r < n; r++) W[r] /= top;
    return W;
  }

  const RANK = Object.freeze({ pin: 0, edge: 1, mid: 2, level: 3, half: 4 });
  function ladder(items, gap, lo, hi, top, bottom) {
    const keep = items.filter((it) => it.y >= top - 1 && it.y <= bottom + 1);
    const most = Math.max(1, Math.floor((hi - lo) / gap) + 1);
    while (keep.length > most) {
      let worst = 0;
      keep.forEach((it, i) => { if (RANK[it.kind] >= RANK[keep[worst].kind]) worst = i; });
      keep.splice(worst, 1);
    }
    keep.sort((a, b) => a.y - b.y || a.p - b.p);
    place(keep.map((it) => it.y), gap, lo, hi).forEach((y, i) => { keep[i].at = y; });
    return keep;
  }

  function nice(step) {
    if (!(step > 0)) return 0.01;
    const mag = Math.pow(10, Math.floor(Math.log10(step))), r = step / mag;
    return Math.max(0.01, (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * mag);
  }

  function snap(v, per, levels) {
    const near = levels.filter((l) => Math.abs(l.px - v) <= LOOK.SNAP * per).sort((a, b) => Math.abs(a.px - v) - Math.abs(b.px - v))[0];
    if (near) return near.px;
    const step = nice(per);
    return Math.round(Math.round(v / step) * step * 1e4) / 1e4;
  }

  function pinIn(hash) {
    const part = String(hash || "").replace(/^#/, "").split(/[&;]/).find((x) => x.startsWith("pin="));
    const v = part && /^pin=\d{1,7}(\.\d{1,4})?$/.test(part) ? Number(part.slice(4)) : NaN;
    return v > 0 ? v : null;
  }
  function pinTo(hash, v) {
    const rest = String(hash || "").replace(/^#/, "").replace(/(^|[&;])pin=[^&;]*/g, "").replace(/^[&;]/, "");
    return !rest && v === null ? "" : "#" + rest + (v === null ? "" : (rest && (/^l=/.test(rest) ? ";" : "&")) + "pin=" + v);
  }

  function words(pct) {
    const share = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : pct(p, 0));
    return { share, rest: (p) => (p < 0.01 ? ">99%" : p > 0.99 ? "<1%" : pct(1 - parseInt(share(p), 10) / 100, 0)) };
  }

  const pure = Object.freeze({ LINES, LOOK, slotsOf, slotAt, lastOf, homeOf, glow, light, place, profile, ladder, nice, snap, pinIn, pinTo, words, weekOf });
  if (typeof document === "undefined") { globalThis.__FlowsOddsTest = pure; return; }

  const UI = window.FlowsUI, FQ = window.FlowsQuant;
  if (!UI || !FQ || !FQ.odds) return;
  const { h, F } = UI, Q = FQ.odds, { share, rest } = words(F.pct), AXIS = UI.bars.pure.GEO.AXIS;
  const holder = document.querySelector('i[data-defer="odds"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });
  const SAY = Object.freeze({
    size: "Daily and weekly sizes only.",
    late: (n) => "The option curves are " + n + " sessions behind the price.",
    week: "No sound expiry falls after this week.",
    fail: "The field could not be drawn.",
  });
  const TINT = Object.freeze({ call_wall: "--lvl-call", put_wall: "--lvl-put", max_pain: "--lvl-pain", gamma_flip: "--lvl-flip" });

  async function attach(chart) {
    const { S, plot, canvas, slot, note, opts, redo, paint, keep } = chart;
    const page = opts.state || {};
    let model = null, why = null, H = null, slots = [], fan = [], chosen = null, pin = pinIn(location.hash), pen = "", ramp = null, opened = false, base = null, late = null, dead = false, cols = null, rep = -1, rungs = [], broken = false, bars = null, behind = 0, film = null;

    const waiting = () => !!(page.cardX && page.cardX.loading);
    await Promise.all([styled, new Promise((done) => {
      const t0 = Date.now();
      (function look() { if (!waiting() || Date.now() - t0 > LOOK.WAIT) done(); else setTimeout(look, 60); })();
    })]).then(([ok]) => { if (!ok) throw new Error("flows-ticker-odds: its sheet did not load"); });

    const sheet = h("canvas", { class: "fo-light", "aria-hidden": "true" });
    const g = sheet.getContext("2d");
    canvas.before(sheet);
    plot.style.setProperty("--fo-r", AXIS + 6 + "px");
    const pick = h("select", { class: "fo-pick", "aria-label": "Expiry at the field's right edge", onchange: () => { choose(pick.value, "odds"); } });
    const head = h("div", { class: "fo-head", hidden: "" }, pick, h("span", { "aria-hidden": "true" }, "at or above"));
    plot.append(head);
    const strip = h("div", { class: "fo-strip", role: "group", hidden: "", onkeydown: (e) => { if (e.key === "Escape") { e.preventDefault(); setPin(null); canvas.focus(); } } });
    note.before(strip);
    const btn = h("button", { class: "ft-gbtn fo-btn", type: "button", "aria-pressed": "false", onclick: () => { if (btn.getAttribute("aria-disabled") === "true") { UI.openInfo(info); return; } S.dark = !S.dark; keep(); redo(); } }, "Odds");
    const info = UI.infoButton("odds", about, { small: true });
    if (slot) slot.replaceChildren(btn, info);
    const keys = h("span", { hidden: "" }, " Past the last bar the arrows read the field. Up and down move the price, Enter pins it.");
    const hint = document.getElementById(canvas.getAttribute("aria-describedby"));
    if (hint) hint.append(keys);

    const day = (iso) => F.day(iso) || UI.DASH;
    const money = (v) => F.px(v, S.fr ? S.fr.dp : 2);

    function filed() {
      const r = model.report, e = ((page.cardX || {}).term || {}).earnings, own = e && e.eventDay === r.date && e.date < r.date ? e.date : null;
      return { own, on: day(own || r.date), after: own ? ", after close" : "" };
    }

    const sized = () => !!S.b && S.b.unit === "day" && (S.tf === "1d" || S.tf === "1w");

    function build() {
      const card = page.card || {}, x = page.cardX || {}, i = S.b.n - 1, at = Date.parse(S.raw.asOf), own = ((card.panels || {}).context || {}).candles;
      const now = lastOf(isoOf(S.b.t[i]), S.b.c[i], S.tf === "1w" ? Q.lastSession(at) : null, Array.isArray(own) ? own[own.length - 1] : null);
      base = card; bars = S.raw;
      behind = Q.sessionDays(String((card.engine || {}).asOf).slice(0, 10), now.day).length;
      model = Q.oddsModel(card, { smileGate: FQ.smileGate, term: x.term || null, now: { ...now, at } });
      if (!waiting() || late !== null) return;
      let left = 100;
      late = setInterval(() => {
        if (!dead && waiting() && --left) return;
        clearInterval(late); late = null;
        if (dead || waiting()) return;
        if (!sized()) { model = null; return; }
        const was = JSON.stringify(model.report);
        build();
        if (JSON.stringify(model.report) !== was) redo();
      }, 200);
    }

    function reason() {
      if (broken) return SAY.fail;
      if (!sized()) return SAY.size;
      if (behind >= LOOK.LAG && (model.ok || model.why === "moved")) return SAY.late(behind);
      return model.ok ? null : Q.reasons(model).why;
    }

    function ahead() {
      if (!broken && sized() && (!model || base !== page.card || bars !== S.raw)) build();
      why = reason();
      H = why ? null : Q.horizonOf(model, chosen && chosen.own ? null : chosen && chosen.expiry);
      if (!why && chosen && chosen.own) H = model.knots.find((q) => q.expiry === chosen.expiry) || H;
      const lastBar = isoOf(S.b.t[S.b.n - 1]), r = H && model.report;
      slots = H ? slotsOf(model.dates, H.s, lastBar, S.tf === "1w") : [];
      rep = r && r.inside ? slotAt(slots, model.dates, r.session, lastBar, S.tf === "1w") : -1;
      if (H && !slots.length) why = SAY.week;
      const on = !why && !S.dark;
      fan = LINES.map((p) => slots.map((s) => Q.quantile(model, s, 1 - p)));
      film = null;
      btn.setAttribute("aria-pressed", String(on));
      if (why) { btn.setAttribute("aria-disabled", "true"); btn.title = why; }
      else { btn.removeAttribute("aria-disabled"); btn.title = on ? "Hide the market-implied field" : "Show the market-implied field"; }
      plot.parentNode.toggleAttribute("data-odds", on);
      if (on) plot.style.setProperty("--fo-g", gutter() + "px");
      sheet.hidden = head.hidden = keys.hidden = !on;
      pen = "";
      showStrip(on);
      if (!on) return null;
      pick.replaceChildren(...model.knots.map((q) => h("option", { value: q.expiry, selected: q.expiry === H.expiry || null }, day(q.expiry))));
      return { t: slots.map((s) => secs(model.dates[s])), gap: (span) => (gutter() * (span === undefined ? S.view.to - S.view.from : span)) / width(), home: () => homeOf(S.b.n, slots.length, width(), gutter(), S.tf === "1w"), fit };
    }

    const width = () => (S.L ? S.L.x1 - S.L.x0 : Math.max(200, plot.clientWidth - AXIS));
    const roomy = () => width() >= LOOK.ROOMY;
    function gutter() {
      const key = [H.expiry, S.tf, pin, roomy(), S.fr ? S.fr.dp : 2].join();
      if (cols && cols.key === key) return cols.all;
      const font = "11px " + (getComputedStyle(canvas).fontFamily || "sans-serif"), end = slots.length - 1;
      const prices = fan.map((f) => f[end]).concat(S.levels.map((l) => l.px), pin === null ? [] : pin).filter(fin);
      g.font = font;
      const wide = (list) => list.reduce((w, t) => Math.max(w, g.measureText(t).width), 0);
      cols = { key, price: Math.ceil(wide(prices.map(money))), name: roomy() ? Math.ceil(wide(S.levels.map((l) => l.label))) : 0, pct: Math.ceil(g.measureText("95%").width) };
      return (cols.all = 14 + (cols.name ? cols.name + 5 : 0) + cols.price + 8 + cols.pct + 6);
    }

    function fit(dom) {
      let lo = dom ? dom[0] : Infinity, hi = dom ? dom[1] : -Infinity;
      const a = Math.max(0, Math.floor(S.view.from) - S.b.n), z = Math.min(slots.length, Math.ceil(S.view.to) - S.b.n);
      let low = Infinity, high = -Infinity;
      for (let j = a; j < z; j++) { const u = fan[0][j], d = fan[4][j]; if (fin(u) && u > high) high = u; if (fin(d) && d < low) low = d; }
      if (high >= low) {
        if (pin !== null && pin > low * 0.7 && pin < high * 1.4) { low = Math.min(low, pin); high = Math.max(high, pin); }
        const pad = (high - low) * LOOK.PAD;
        lo = Math.min(lo, low - pad); hi = Math.max(hi, high + pad);
      }
      return hi > lo ? [lo, hi] : null;
    }

    function tint() {
      if (ramp) return ramp;
      const c = document.createElement("canvas"), k = c.getContext("2d", { willReadFrequently: true });
      c.width = 256; c.height = 1;
      const l = k.createLinearGradient(0, 0, 256, 0);
      [["--seq-2", 0], ["--seq-3", 0.34], ["--seq-4", 0.68], ["--accent-soft", 0.9], ["--seq-5", 1]].forEach(([name, at]) => l.addColorStop(at, UI.cssVar(name)));
      k.fillStyle = l; k.fillRect(0, 0, 256, 1);
      return (ramp = k.getImageData(0, 0, 256, 1).data);
    }

    const geo = (fr) => {
      const L = S.L, n = S.b.n, X = (i) => L.x0 + (i - S.view.from) * fr.px, now = X(n), end = X(n + slots.length);
      return { L, n, X, now, end, Y: (v) => L.price.y0 + ((fr.dom[1] - v) / (fr.dom[1] - fr.dom[0])) * (L.price.y1 - L.price.y0), V: (y) => fr.dom[1] - ((y - L.price.y0) / (L.price.y1 - L.price.y0)) * (fr.dom[1] - fr.dom[0]) };
    };

    function under(fr) {
      if (!S.far) return;
      if (fr && S.cross && fin(S.cross.v)) S.cross.y = geo(fr).Y(S.cross.v);
      const dpr = Math.min(3, window.devicePixelRatio || 1), L = S.L;
      const key = !fr ? "" : [S.view.from, S.view.to, fr.dom[0], fr.dom[1], L.W, L.H, L.price.y0, L.price.y1, dpr, H.expiry, S.tf, pin, S.b.n].join();
      if (key === pen && fr) return;
      pen = key;
      const W = Math.round(L.W * dpr), HH = Math.round(L.H * dpr);
      if (sheet.width !== W || sheet.height !== HH) { sheet.width = W; sheet.height = HH; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, L.W, L.H);
      if (!fr) return;
      const G = geo(fr);
      glowing(fr, G, dpr);
      rules(fr, G, 1 / dpr);
      steps(G);
      if (!opened) {
        opened = true;
        if (!UI.reduced() && sheet.animate) {
          const off = Math.max(0, L.W - G.now);
          sheet.animate([{ clipPath: "inset(0 " + off + "px 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: LOOK.OPEN, easing: "cubic-bezier(0.35, 0, 0.25, 1)" });
        }
      }
    }

    const cell = document.createElement("canvas"), k = cell.getContext("2d");
    function expose(dom, px) {
      if (!film) {
        const ends = slots.flatMap((s) => [Q.quantile(model, s, LOOK.DARK), Q.quantile(model, s, 1 - LOOK.DARK)]).filter(fin);
        film = { lo: Math.min(...ends), hi: Math.max(...ends), a: 0, b: 0, rows: 0, quoted: slots.map((s) => Q.quoted(model, s)) };
      }
      const a = Math.max(film.lo, dom[0]), b = Math.min(film.hi, dom[1]), per = px / (dom[1] - dom[0]);
      if (b > a && !(film.a <= a && film.b >= b && film.rows >= (film.b - film.a) * per)) {
        const low = Math.max(film.lo, a - (b - a) / 4), top = Math.min(film.hi, b + (b - a) / 4), rows = Math.ceil(1.25 * (top - low) * per);
        const prices = Float64Array.from({ length: rows }, (_, r) => top - ((r + 0.5) * (top - low)) / rows), P = new Float64Array(rows), img = k.createImageData(1, rows), shade = tint();
        cell.width = slots.length; cell.height = rows;
        slots.forEach((s, j) => { light(Q.column(model, s, prices, P), shade, img.data); k.putImageData(img, j, 0); });
        Object.assign(film, { a: low, b: top, rows });
      }
      return film;
    }

    function glowing(fr, G, dpr) {
      const { L, n, X, Y } = G, { a: low, b: top, rows, quoted } = expose(fr.dom, dpr * (L.price.y1 - L.price.y0)), gapPx = fr.px >= 5 ? Math.max(1, Math.round(fr.px * 0.16)) : 0;
      const outside = quoted.map((q, j) => {
        const a = q ? Y(q[1]) : L.price.y1, b = q ? Y(q[0]) : L.price.y0;
        return [j, Math.min(L.price.y1, Math.max(L.price.y0, a)), Math.max(L.price.y0, Math.min(L.price.y1, b))];
      });
      g.save();
      g.beginPath(); g.rect(L.x0, L.price.y0, L.x1 - L.x0, L.price.y1 - L.price.y0); g.clip();
      g.imageSmoothingEnabled = false;
      const box = (j) => { const a = Math.round(X(n + j) * dpr) / dpr, b = Math.round(X(n + j + 1) * dpr) / dpr; return [a, Math.max(1 / dpr, b - a - gapPx)]; };
      slots.forEach((_, j) => { const [x, w] = box(j); if (x < L.x1 && x + w > L.x0) g.drawImage(cell, j, 0, 1, rows, x, Y(top), w, Y(low) - Y(top)); });
      g.beginPath();
      for (const [j, a, b] of outside) {
        if (!fin(fan[0][j])) continue;
        const x = X(n + j), hi = Y(fan[0][j]), lo = Y(fan[4][j]);
        if (a > hi) g.rect(x, hi, fr.px, a - hi);
        if (b < lo) g.rect(x, b, fr.px, lo - b);
      }
      g.clip();
      const H0 = L.price.y1 - L.price.y0;
      g.fillStyle = g.strokeStyle = UI.cssVar("--seq-3");
      g.globalCompositeOperation = "destination-out"; g.globalAlpha = 1 - LOOK.FAINT;
      g.fillRect(G.now, L.price.y0, G.end - G.now, H0);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 0.55; g.lineWidth = 1; g.beginPath();
      for (let d = Math.floor(G.now) - H0; d < G.end; d += LOOK.HATCH) { g.moveTo(d, L.price.y1); g.lineTo(d + H0, L.price.y0); }
      g.stroke();
      g.restore();
    }

    function rules(fr, G, hair) {
      const { L, n, X, Y } = G, last = S.b.c[n - 1];
      const soft = UI.cssVar("--label-2"), ink = UI.cssVar("--label-1"), faint = UI.cssVar("--label-3");
      g.save();
      g.beginPath(); g.rect(L.x0, 0, L.x1 - L.x0, L.foot.y0); g.clip();
      const r = model.report;
      if (rep >= 0 && X(n + rep) <= L.x1) {
        const x = Math.round(X(n + rep)) + 0.5;
        g.strokeStyle = UI.cssVar("--s-orange"); g.globalAlpha = 0.75; g.lineWidth = hair; g.setLineDash(r.step ? [] : [2, 3]);
        g.beginPath(); g.moveTo(x, L.price.y0); g.lineTo(x, L.foot.y0); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      }
      for (const lv of S.levels) {
        const y = Math.round(Y(lv.px)) + 0.5;
        if (y < L.price.y0 || y > L.price.y1) continue;
        g.strokeStyle = UI.cssVar(TINT[lv.kind]); g.lineWidth = 1; g.setLineDash([6, 4]);
        g.beginPath(); g.moveTo(L.x0, y); g.lineTo(Math.min(G.end, L.x1), y); g.stroke(); g.setLineDash([]);
      }
      g.lineWidth = hair; g.lineJoin = "round";
      LINES.forEach((p, k) => {
        g.strokeStyle = k === 2 ? ink : soft; g.globalAlpha = k === 2 ? 0.95 : k === 1 || k === 3 ? 0.7 : 0.5;
        g.beginPath();
        let pen0 = true;
        if (fin(fan[k][0])) { g.moveTo(X(n - 0.5), Y(last)); pen0 = false; }
        fan[k].forEach((v, j) => { if (!fin(v)) { pen0 = true; return; } const x = X(n + j + 0.5), y = Y(v); if (pen0) g.moveTo(x, y); else g.lineTo(x, y); pen0 = false; });
        const tail = fan[k][slots.length - 1];
        if (fin(tail)) g.lineTo(G.end, Y(tail));
        g.stroke();
      });
      g.globalAlpha = 1;
      if (pin !== null) {
        const y = Math.round(Y(pin)) + 0.5;
        if (y >= L.price.y0 && y <= L.price.y1) { g.strokeStyle = UI.cssVar("--accent-soft"); g.lineWidth = 1; g.beginPath(); g.moveTo(X(n - 0.5), y); g.lineTo(G.end, y); g.stroke(); }
      }
      g.globalAlpha = 1; g.strokeStyle = UI.cssVar("--sep-strong"); g.lineWidth = 1;
      g.beginPath(); g.moveTo(Math.round(G.end) + 0.5, L.price.y0); g.lineTo(Math.round(G.end) + 0.5, L.foot.y0); g.stroke();
      g.fillStyle = faint;
      model.knots.forEach((q) => { const j = slots.indexOf(q.s); if (j >= 0) g.fillRect(Math.round(X(n + j + 0.5)) - 0.5, L.foot.y0 - 4, 1, 4); });
      g.restore();
    }

    function steps(G) {
      const { L, Y } = G, end = H.s;
      rungs = [];
      head.lastChild.hidden = G.end > L.x1;
      if (G.end > L.x1) return;
      const items = LINES.map((p, k) => ({ kind: k === 2 ? "mid" : k % 4 ? "half" : "edge", p, px: fan[k][slots.length - 1] })).filter((it) => fin(it.px));
      for (const lv of S.levels) { const p = Q.above(model, end, lv.px); if (p !== null) items.push({ kind: lv.px === pin ? "pin" : "level", p, px: lv.px, name: lv.label, tint: TINT[lv.kind] }); }
      if (pin !== null && !items.some((it) => it.kind === "pin")) { const p = Q.above(model, end, pin); if (p !== null) items.push({ kind: "pin", p, px: pin, tint: "--accent-soft" }); }
      for (const it of items) it.y = Y(it.px);
      rungs = ladder(items, LOOK.PITCH, L.price.y0 + LOOK.HEAD - 8, L.price.y1 - 2, L.price.y0, L.price.y1);
      const gut = gutter(), x1 = L.x1 - 6, xp = x1 - cols.pct - 8, x0 = L.x1 - gut + 14, from = Math.min(G.end, L.x1 - gut);
      g.save();
      g.font = S.font; g.textBaseline = "middle"; g.lineWidth = 1;
      const ink = UI.cssVar("--label-1"), soft = UI.cssVar("--label-2"), sep = UI.cssVar("--label-4");
      if (G.end > from + 1) { g.globalAlpha = 0.86; g.fillStyle = UI.cssVar("--surface-1"); g.fillRect(from, L.price.y0, gut, L.price.y1 - L.price.y0); }
      for (const it of rungs) {
        const color = it.tint ? UI.cssVar(it.tint) : null;
        g.strokeStyle = color || sep; g.globalAlpha = 0.7;
        g.beginPath(); g.moveTo(from + 1, it.y); g.lineTo(from + 4, it.y); g.lineTo(from + 11, it.at); g.stroke();
        g.globalAlpha = 1; g.textAlign = "right";
        g.fillStyle = color || (it.kind === "mid" ? ink : soft);
        g.fillText(share(it.p), x1, it.at);
        g.fillText(money(it.px), xp, it.at);
        if (cols.name && it.name) { g.textAlign = "left"; g.fillText(it.name, x0, it.at); }
      }
      g.restore();
    }

    function names(ctx, G) {
      const { L, n, X, Y } = G, r = model.report, x = Math.round(X(n + rep)) + 0.5;
      const put = (text, at, y, color) => { ctx.strokeText(text, at, y); ctx.fillStyle = UI.cssVar(color); ctx.fillText(text, at, y); };
      ctx.save();
      ctx.font = S.font; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.lineWidth = 3; ctx.strokeStyle = UI.cssVar("--surface-1");
      if (rep >= 0 && x <= L.x1) {
        const { on, after } = filed(), text = "Report " + on + (r.confirmed ? after : ", est."), right = x + 6 + ctx.measureText(text).width < Math.min(G.end, L.x1), at = x + (right ? 6 : -6);
        ctx.textAlign = right ? "left" : "right";
        put(text, at, L.vol.y1 - 8, "--s-orange");
        if (!r.step) put("no separate move", at, L.vol.y1 - 22, "--label-2");
      }
      if (!cols.name || G.end > L.x1) {
        let near = null;
        ctx.textAlign = "left";
        for (const lv of S.levels.slice().sort((a, b) => b.px - a.px)) {
          const y = Y(lv.px) - 7, at = near && y - near.y < 12 ? near.to + 8 : L.x0 + 4;
          if (y < L.price.y0 + 6 || y > L.price.y1) continue;
          put(lv.label, at, y, TINT[lv.kind]);
          near = { y, to: at + ctx.measureText(lv.label).width };
        }
      }
      ctx.restore();
    }

    function over(ctx, fr, at) {
      const G = geo(fr), { L, n, X, Y } = G, last = S.b.c[n - 1], soft = UI.cssVar("--accent-soft"), y = Y(last), x = X(n - 0.5);
      names(ctx, G);
      if (y >= L.price.y0 && y <= L.price.y1 && x >= L.x0 && x <= L.x1) {
        ctx.fillStyle = UI.cssVar("--surface-1"); ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill();
        ctx.fillStyle = soft; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill();
      }
      if (G.end <= L.x1 && fr.xTicks.every((t) => Math.abs(t.x - G.end) >= 44) && (at === null || Math.abs(X(at + 0.5) - G.end) > 70)) {
        ctx.font = S.font; ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillStyle = UI.cssVar("--label-1"); ctx.fillText(day(H.expiry), G.end, (L.foot.y0 + L.foot.y1) / 2 + 1);
      }
      if (at === null || at < n || S.cross.y === null) return;
      ridge(ctx, G, at);
      ctx.fillStyle = soft; ctx.beginPath(); ctx.arc(X(at + 0.5), S.cross.y, 3, 0, 7); ctx.fill();
    }

    function ridge(ctx, G, at) {
      const { L, X, V } = G, y0 = Math.ceil(L.price.y0), rows = Math.floor(L.price.y1) - y0, P = new Float64Array(rows + 1), x = Math.round(X(at + 0.5)) + 0.5;
      Q.column(model, slots[at - G.n], Float64Array.from({ length: rows + 1 }, (_, r) => V(y0 + r)), P);
      const W = profile(P), most = Math.min(46, Math.max(24, (L.x1 - L.x0) * 0.08)), side = x + most < G.end ? 1 : -1;
      if (!W) return;
      const cut = Math.min(rows, Math.max(0, Math.round(S.cross.y - y0))), edge = (r) => x + side * most * W[r], ice = UI.cssVar("--accent-soft");
      const fill = (a, b, alpha) => { ctx.beginPath(); ctx.moveTo(x, y0 + a); for (let r = a; r < b; r++) ctx.lineTo(edge(r), y0 + r + 0.5); ctx.lineTo(x, y0 + b); ctx.closePath(); ctx.globalAlpha = alpha; ctx.fillStyle = ice; ctx.fill(); };
      fill(0, cut, 0.62); fill(cut, rows, 0.16);
      ctx.globalAlpha = 0.9; ctx.strokeStyle = ice; ctx.lineWidth = 1; ctx.beginPath();
      for (let r = 0; r < rows; r++) if (r) ctx.lineTo(edge(r), y0 + r + 0.5); else ctx.moveTo(edge(r), y0 + r + 0.5);
      ctx.stroke(); ctx.globalAlpha = 1;
    }

    function point(i) {
      const s = slots[i - S.b.n];
      if (s === undefined || !S.fr) return null;
      const L = S.L, y = S.cross && S.cross.i === i ? S.cross.y : null;
      const v = y === null ? null : fin(S.cross.v) ? S.cross.v : y >= L.price.y0 && y <= L.price.y1 ? geo(S.fr).V(y) : null;
      const p = v === null ? null : Q.above(model, s, v), q = Q.quoted(model, s);
      return { s, iso: model.dates[s], n: i - S.b.n + 1, v, p, beyond: v !== null && (!q || v < q[0] || v > q[1]), drawn: Q.drawn(model, s) };
    }
    const span = (m) => (S.tf === "1w" ? m.s : m.n) + ((S.tf === "1w" ? m.s : m.n) === 1 ? " session" : " sessions");

    function read(i) {
      const m = point(i);
      if (!m) return [];
      const bit = (text, cls) => h("span", { class: cls || "fb-ohlc" }, text);
      const out = [bit(day(m.iso), "fb-t"), bit(span(m))];
      if (m.p !== null) out.push(h("b", { class: "fo-v" }, money(m.v)), h("span", null, h("b", { class: "fo-v" }, share(m.p)), " at or above"), bit(rest(m.p) + " below"));
      else if (m.drawn) { const j = i - S.b.n; out.push(h("span", null, "half within ", h("b", { class: "fo-v" }, money(fan[3][j]) + " to " + money(fan[1][j])))); }
      else out.push(bit("no curve here"));
      if (m.beyond) out.push(bit("beyond the quoted strikes", "fo-far"));
      if (i - S.b.n === rep) out.push(bit((S.tf === "1w" ? "report week" : filed().own ? "after the report" : "report day") + (model.report.step ? "" : ", no separate move"), "fo-day"));
      return out;
    }
    const spoken = (i) => { const m = point(i); return !m ? "" : day(m.iso) + ", " + span(m) + " ahead. " + (m.p === null ? "" : money(m.v) + ": " + share(m.p) + " at or above, " + rest(m.p) + " below" + (m.beyond ? ", beyond the quoted strikes" : "") + "."); };

    function say() {
      const e = slots.length - 1;
      if (!fin(fan[2][e])) return "The market-implied field runs to " + day(H.expiry) + ".";
      return "The market-implied field runs to " + day(H.expiry) + ". Its middle is " + money(fan[2][e]) + ". Half of it lies between " + money(fan[3][e]) + " and " + money(fan[1][e]) + ". Nine tenths lie between " + money(fan[4][e]) + " and " + money(fan[0][e]) + ".";
    }

    function table() {
      let far = false;
      const body = slots.map((s, j) => {
        const q = Q.quoted(model, s);
        return h("tr", null, h("th", { scope: "row" }, day(model.dates[s])), fan.map((line) => {
          const v = line[j], out = fin(v) && (!q || v < q[0] || v > q[1]);
          far = far || out;
          return h("td", null, fin(v) ? money(v) + (out ? "*" : "") : UI.DASH);
        }));
      });
      return h("div", { class: "fo-data" }, h("h4", null, "Market-implied odds to " + day(H.expiry)),
        h("p", { class: "fb-none" }, "The price with this chance of a finish at or above it." + (far ? " A star is beyond the quoted strikes." : "")),
        h("table", { class: "fb-table" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, "Date"), LINES.map((p) => h("th", { scope: "col" }, share(p))))), h("tbody", null, body)));
    }

    const edges = ({ target: l }) => { l.classList.toggle("is-cut-start", l.scrollLeft > 1); l.classList.toggle("is-cut-end", l.scrollLeft < l.scrollWidth - l.clientWidth - 1); };
    function showStrip(on) {
      const show = on && pin !== null;
      strip.hidden = !show;
      note.hidden = show;
      if (!show) { strip.replaceChildren(); return; }
      const cells = model.knots.map((q) => ({ q, p: Q.above(model, q.s, pin) }));
      strip.setAttribute("aria-label", "Market-implied chance of finishing at or above " + money(pin));
      strip.replaceChildren(h("div", { class: "fo-target" }, h("b", null, money(pin)), h("span", null, "at or above")),
        h("ol", { class: "fo-cells", onscroll: edges }, cells.map(({ q, p }) => h("li", { "data-on": q.expiry === H.expiry ? "" : null, style: { "--p": String(p) } }, h("b", null, share(p)), h("span", null, day(q.expiry))))),
        h("button", { class: "fb-x fo-clear", type: "button", "aria-label": "Clear the pinned price", onclick: () => { setPin(null); canvas.focus(); } }, "\u00d7"));
      const list = strip.querySelector("ol"), on1 = list.querySelector("[data-on]");
      list.style.setProperty("--n", Math.max(1, Math.floor((list.clientWidth + 2) / 41)));
      if (list.scrollWidth > list.clientWidth) list.tabIndex = 0;
      if (on1) list.scrollLeft = on1.offsetLeft + on1.offsetWidth - list.offsetLeft - list.clientWidth;
      edges({ target: list });
    }

    function setPin(v, quiet) {
      if (v === pin) return;
      pin = v;
      if (!quiet) { const to = pinTo(location.hash, v); try { history.replaceState(history.state, "", to || location.pathname + location.search); } catch (e) { void e; } }
      if (S.far) { showStrip(true); if (!quiet) UI.announce(v === null ? "Pin cleared." : money(v) + " pinned. " + share(Q.above(model, H.s, v)) + " at or above on " + day(H.expiry) + "."); }
      paint();
    }

    function choose(expiry, source) {
      chosen = { expiry, own: source === "odds" };
      if (source === "odds") document.dispatchEvent(new CustomEvent("ft:expiry", { bubbles: true, detail: { expiry, source: "odds" } }));
      redo();
    }

    function holds(p) {
      if (!S.fr || !S.far) return false;
      const G = geo(S.fr);
      return p.x >= G.now && p.x <= G.L.x1 && p.y >= G.L.price.y0 && p.y <= G.L.price.y1 && (p.x <= G.end || !!rungAt(p));
    }
    const rungAt = (p) => rungs.find((r) => Math.abs(r.at - p.y) <= LOOK.PITCH / 2) || null;
    function tap(p) {
      const G = geo(S.fr), per = (S.fr.dom[1] - S.fr.dom[0]) / (G.L.price.y1 - G.L.price.y0), rung = p.x > G.end ? rungAt(p) : null;
      if (rung) { const unit = Math.pow(10, S.fr.dp); setPin(rung.kind === "pin" ? null : Math.round(rung.px * unit) / unit); return; }
      if (pin !== null && Math.abs(G.Y(pin) - p.y) <= (matchMedia("(pointer: coarse)").matches ? 14 : 6)) { setPin(null); return; }
      const v = snap(G.V(p.y), per, S.levels);
      if (S.cross) S.cross.v = v;
      setPin(v);
    }

    function key(e) {
      const n = S.b.n, i = S.cross ? S.cross.i : null, inside = i !== null && i >= n, end = n + slots.length - 1;
      if (e.key === "Escape" && pin !== null) { setPin(null); return true; }
      const go = (j, v) => {
        S.cross = { i: j, y: v === null ? null : geo(S.fr).Y(v), v }; S.keyed = false;
        if (j + 1 > S.view.to) { S.view = { from: S.view.from + j + 1 - S.view.to, to: j + 1 }; }
        paint(); UI.announce(spoken(j));
        return true;
      };
      if (!S.fr) return false;
      const G = geo(S.fr), [lo, hi] = S.fr.dom, mid = () => { const v = pin !== null ? pin : fan[2][Math.max(0, i - n)]; return fin(v) ? v : null; };
      const held = !inside ? null : fin(S.cross.v) ? S.cross.v : S.cross.y === null ? mid() : G.V(S.cross.y);
      if (!inside) {
        if ((e.key === "ArrowRight" && i === n - 1) || (e.key === "End" && i === n - 1)) return go(e.key === "End" ? end : n, mid());
        return false;
      }
      if (e.key === "ArrowRight") return go(Math.min(end, i + (e.shiftKey ? 10 : 1)), held);
      if (e.key === "End") return go(end, held);
      if (e.key === "ArrowLeft" && i - (e.shiftKey ? 10 : 1) >= n) return go(i - (e.shiftKey ? 10 : 1), held);
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const step = nice((hi - lo) / 100) * (e.shiftKey ? 5 : 1);
        if (held === null) return true;
        return go(i, Math.min(hi, Math.max(lo, Math.round(1e4 * step * (Math.round(held / step) + (e.key === "ArrowUp" ? 1 : -1))) / 1e4)));
      }
      if ((e.key === "Enter" || e.key === " ") && held !== null) { setPin(pin === held ? null : Math.round(held * 1e4) / 1e4); return true; }
      return false;
    }

    function basis() {
      const { asOf, spot } = model.read, at = F.time(((base.engine || {}).quotes || {}).at);
      return (at === UI.DASH ? "It is set by option prices from " + day(asOf) : "It is set by option prices read " + day(asOf) + ", " + at + ", at " + money(spot)) + ". " +
        (money(spot) === money(model.spot) ? "" : "The curves are carried to the last price, " + money(model.spot) + ". ");
    }

    function about() {
      const r = model ? Q.reasons(model) : null, list = r ? r.used.map(day).join(", ") : "", its = r && r.report && rep >= 0 ? filed() : null;
      return {
        title: "Odds",
        lead: why || "Each column is the market-implied spread of finishing prices for one session. " + basis() + "It is not a forecast and gives no path.",
        sections: [
          { title: "Curves used", lines: list ? [list + "."] : [] },
          { title: "Left out", lines: r ? r.left.map((q) => day(q.expiry) + ": " + q.why).concat(r.held.map((q) => day(q.from) + " to " + day(q.to) + ": " + q.why)) : [] },
          { title: "Report", lines: its ? [its.on + its.after + (r.report.step ? ": its priced move is drawn as one step." : ": no separate move, because " + r.report.why + ".")] : [] },
        ],
      };
    }

    const onExpiry = (e) => { const d = e.detail || {}; if (d.source !== "odds" && typeof d.expiry === "string") choose(d.expiry, d.source); };
    const onHash = () => setPin(pinIn(location.hash), true);
    document.addEventListener("ft:expiry", onExpiry);
    window.addEventListener("hashchange", onHash);

    const safe = (f, none) => (...a) => {
      if (broken && f !== ahead) return none;
      try { return f(...a); } catch (e) {
        console.error("flows-ticker-odds: the field failed", e);
        if (!broken) setTimeout(redo, 0);
        broken = sheet.hidden = head.hidden = true;
      }
      return none;
    };
    return Object.freeze({
      ahead: safe(ahead, null), under: safe(under), over: safe(over), read: safe(read, []), say: safe(say, ""), table: safe(table, null), holds: safe(holds, false), tap: safe(tap), key: safe(key, false),
      state: () => ({ on: !!S.far, why, horizon: H && H.expiry, slots: slots.slice(), pin, model, fan }),
      destroy: () => {
        dead = true;
        if (late !== null) clearInterval(late);
        document.removeEventListener("ft:expiry", onExpiry);
        window.removeEventListener("hashchange", onHash);
        sheet.remove(); head.remove(); strip.remove();
      },
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { odds: Object.freeze({ attach, pure }) }));
})();
