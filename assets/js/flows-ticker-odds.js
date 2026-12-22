(() => {
  "use strict";

  const LINES = Object.freeze([0.05, 0.25, 0.5, 0.75, 0.95]);
  const LOOK = Object.freeze({ LAG: 2, WAIT: 250, GAIN: 1.7, LIGHT: 0.74, AFTER: 0.42, PAD: 0.05, SNAP: 4, OPEN: 420, GAP: 14, MARGIN: 0.25, RIDGE: 0.07 });
  const DAY = 86400;
  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const secs = (iso) => Date.parse(iso + "T00:00:00Z") / 1000;
  const isoOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);
  const weekOf = (iso) => Math.floor((secs(iso) / DAY + 3) / 7);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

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

  function timeAt(slots, u, start) {
    const j = clamp(Math.floor(u), 0, slots.length - 1), a = j ? slots[j - 1] : start;
    return a + (slots[j] - a) * clamp(u - j, 0, 1);
  }

  const tone = (v) => (v > 0 ? 1 - Math.exp(-LOOK.GAIN * v) : 0);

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
  const rangeSaid = (w) => (!w || (w.lo <= 0 && w.hi >= 100) ? "" : w.lo === w.hi ? "quotes " + w.lo : "quotes " + w.lo + " to " + w.hi);

  const pure = Object.freeze({ LINES, LOOK, slotsOf, slotAt, lastOf, timeAt, tone, place, nice, snap, pinIn, pinTo, words, rangeSaid, weekOf });
  if (typeof document === "undefined") { globalThis.__FlowsOddsTest = pure; return; }

  const UI = window.FlowsUI, FQ = window.FlowsQuant;
  if (!UI || !FQ || !FQ.odds) return;
  const { h, F } = UI, Q = FQ.odds, { share, rest } = words(F.pct);
  const SAY = Object.freeze({
    late: (n) => "The option curves are " + n + " sessions behind the price.",
    week: "No sound expiry falls after this week.",
    fail: "The field could not be drawn.",
  });

  async function attach(chart) {
    const { S, opts, plot, canvas, redo, paint, reach } = chart;
    const page = opts.state || {}, ticker = String(opts.ticker || "");
    let model = null, why = null, H = null, slots = [], start = 0, cut = -1, rep = -1, fan = [], rungs = [], film = null, ridge = null, broken = false;
    let base = null, bars = null, companion = "", behind = 0, late = null, dead = false, picked = null, pin = pinIn(location.hash), asked = false, bounds = null, since = null, grown = UI.reduced() ? 1 : null, t0 = 0;

    const waiting = () => !!(page.cardX && page.cardX.loading);
    await new Promise((done) => {
      const from = Date.now();
      (function look() { if (!waiting() || Date.now() - from > LOOK.WAIT) done(); else setTimeout(look, 40); })();
    });

    const day = (iso) => F.day(iso) || UI.DASH;
    const money = (v) => F.px(v, S.fr ? S.fr.dp : 2);
    const weekly = () => S.tf === "1w";
    const lastBar = () => isoOf(S.b.t[S.b.n - 1]);
    const reads = () => Q.readsOf(page.cardX);

    function build() {
      const card = page.card || {}, i = S.b.n - 1, at = Date.parse(S.raw.asOf) || Date.now(), own = ((card.panels || {}).context || {}).candles, r = reads();
      const now = lastOf(isoOf(S.b.t[i]), S.b.c[i], weekly() ? Q.lastSession(at) : null, Array.isArray(own) ? own[own.length - 1] : null);
      base = card; bars = S.raw; companion = JSON.stringify(r); film = null;
      behind = Q.sessionDays(String((card.engine || {}).asOf).slice(0, 10), now.day).length;
      model = Q.oddsModel(card, { smileGate: FQ.smileGate, ...r, now: { ...now, at } });
      if (!waiting() || late !== null) return;
      let left = 100;
      late = setInterval(() => {
        if (!dead && waiting() && --left) return;
        clearInterval(late); late = null;
        if (dead || waiting() || JSON.stringify(reads()) === companion) return;
        base = null;
        redo();
      }, 200);
    }

    function reason() {
      if (broken) return SAY.fail;
      if (behind >= LOOK.LAG && (model.ok || model.why === "moved")) return SAY.late(behind);
      return model.ok ? null : Q.reasons(model).why;
    }

    const within = (s, K) => Q.inside(model, s, K);
    const chanceAt = (s, K) => (within(s, K) ? Q.above(model, s, K) : null);
    const put = (p) => (p === null ? UI.DASH : share(p));

    function ahead() {
      if (!broken && (!model || base !== page.card || bars !== S.raw)) build();
      why = reason();
      const panel = picked || (typeof opts.expiry === "function" ? opts.expiry() : null);
      H = why ? null : Q.horizonOf(model, panel);
      const bar = lastBar();
      slots = H ? slotsOf(model.dates, Q.reachOf(model, H.s), bar, weekly()) : [];
      cut = H ? slotAt(slots, model.dates, H.s, bar, weekly()) : -1;
      if (H && cut < 0) { why = SAY.week; slots = []; }
      tell();
      if (why) return null;
      start = weekly() ? 0 : slots[0] - 1;
      const r = model.report;
      rep = r && r.inside ? slotAt(slots, model.dates, r.session, bar, weekly()) : -1;
      fan = LINES.map((p) => slots.map((s) => { const v = Q.quantile(model, s, 1 - p); return within(s, v) ? v : null; }));
      rungs = Q.rungs(model, H.s);
      film = null; ridge = null;
      if (panel && H.expiry !== panel && !picked) setTimeout(() => { if (!dead) send(H.expiry); }, 0);
      return { t: slots.map((s) => secs(model.dates[s])), fit, axis };
    }

    const send = (expiry) => document.dispatchEvent(new CustomEvent("ft:expiry", { bubbles: true, detail: { expiry, source: "odds" } }));
    function tell() {
      const on = !why && pin !== null && S.pick !== "0", said = {};
      if (on) for (const q of Q.datesOf(model)) said[q.expiry] = put(chanceAt(q.s, pin));
      document.dispatchEvent(new CustomEvent("ft:odds", { bubbles: true, detail: on ? { price: pin, said } : null }));
    }

    const pen = document.createElement("canvas").getContext("2d");
    const wide = (text) => { pen.font = S.font; return pen.measureText(text).width; };
    function axis() {
      const tags = S.levels.map((l) => wide(l.label + " " + F.px(l.px, 2))).concat(wide(F.px(S.b.c[S.b.n - 1], 2)) + 10, pin === null ? 0 : wide(F.px(pin, 2)) + 10);
      return Math.ceil(10 + Math.max(...tags) + 9 + wide("99%") + 1);
    }

    function fit(dom) {
      let lo = Infinity, hi = -Infinity;
      const a = Math.max(0, Math.floor(S.view.from) - S.b.n), z = Math.min(slots.length, Math.ceil(S.view.to) - S.b.n);
      for (let j = a; j < z; j++) for (const line of fan) { const v = line[j]; if (v === null) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
      if (!(hi > lo)) return dom;
      if (pin !== null && pin > lo * 0.7 && pin < hi * 1.4) { lo = Math.min(lo, pin); hi = Math.max(hi, pin); }
      const gap = (hi - lo) * LOOK.PAD;
      return [Math.min(dom ? dom[0] : lo - gap, lo - gap), Math.max(dom ? dom[1] : hi + gap, hi + gap)];
    }

    const Xs = (G, u) => G.X(G.n - 1 + u);

    function expose(G) {
      const [lo, hi] = G.fr.dom, tall = G.L.price.y1 - G.L.price.y0, rows = Math.ceil(clamp(tall * 0.8, 60, 720)), cols = Math.ceil(clamp((G.fr.px * slots.length) / 2, slots.length, 6 * slots.length));
      if (film && film.lo <= lo && film.hi >= hi && film.rows / (film.hi - film.lo) >= (0.7 * rows) / (hi - lo) && film.cols >= 0.6 * cols) return film;
      const more = (hi - lo) * LOOK.MARGIN, low = Math.max(1e-6, lo - more), top = hi + more, R = Math.ceil((rows * (top - low)) / (hi - lo));
      const prices = Float64Array.from({ length: R }, (_, r) => top - ((r + 0.5) * (top - low)) / R), P = new Float64Array(R), sheet = document.createElement("canvas"), g = sheet.getContext("2d");
      sheet.width = cols; sheet.height = R;
      const img = g.createImageData(cols, R), white = ink("--white"), far = Q.spreadAt(model, slots[slots.length - 1]);
      for (let c = 0; c < cols; c++) {
        Q.glow(model, timeAt(slots, ((c + 0.5) * slots.length) / cols, start), prices, P);
        for (let r = 0; r < R; r++) {
          const v = P[r] === P[r] ? tone(P[r] * far) * LOOK.LIGHT * 255 : 0, k = 4 * (r * cols + c);
          img.data[k] = white[0]; img.data[k + 1] = white[1]; img.data[k + 2] = white[2];
          img.data[k + 3] = Math.floor(v + (((c * 0.7548776662 + r * 0.5698402910) % 1) + 1) % 1);
        }
      }
      g.putImageData(img, 0, 0);
      return (film = { sheet, lo: low, hi: top, rows: R, cols });
    }
    function ink(token) { pen.fillStyle = UI.cssVar(token); pen.fillRect(0, 0, 1, 1); return pen.getImageData(0, 0, 1, 1).data; }

    function grow() {
      if (grown === 1) return 1;
      const now = performance.now();
      if (grown === null) { t0 = now; grown = 0; }
      const p = clamp((now - t0) / LOOK.OPEN, 0, 1);
      grown = 1 - Math.pow(1 - p, 3);
      if (p >= 1) grown = 1;
      else requestAnimationFrame(paint);
      return Math.max(0.02, grown);
    }

    function under(ctx, G) {
      const { L, C, X } = G, y0 = L.price.y0, y1 = L.price.y1, x0 = Xs(G, 0), x1 = Xs(G, slots.length), xc = Xs(G, cut + 1), upto = x0 + (x1 - x0) * grow();
      const f = expose(G), [lo, hi] = G.fr.dom, sy = ((f.hi - hi) / (f.hi - f.lo)) * f.rows, sh = ((hi - lo) / (f.hi - f.lo)) * f.rows;
      ctx.save();
      ctx.beginPath(); ctx.rect(L.x0, y0, Math.min(L.x1, upto) - L.x0, y1 - y0); ctx.clip();
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      const part = (a, b, alpha) => { if (b > a) { ctx.save(); ctx.beginPath(); ctx.rect(a, y0, b - a, y1 - y0); ctx.clip(); ctx.globalAlpha = alpha; ctx.drawImage(f.sheet, 0, sy, f.cols, sh, x0, y0, x1 - x0, y1 - y0); ctx.restore(); } };
      part(x0, xc, 1); part(xc, x1, LOOK.AFTER);
      ctx.lineWidth = 1; ctx.lineJoin = "round";
      const last = S.b.c[G.n - 1];
      LINES.forEach((_, k) => {
        ctx.globalAlpha = k === 2 ? 0.95 : k % 4 ? 0.6 : 0.42; ctx.strokeStyle = C.ink; ctx.beginPath();
        let on = fan[k][0] !== null;
        if (on) ctx.moveTo(x0, G.Y(last));
        for (let j = 0; j <= cut; j++) { const v = fan[k][j]; if (v === null) { on = false; continue; } const x = Xs(G, j + 1); if (on) ctx.lineTo(x, G.Y(v)); else ctx.moveTo(x, G.Y(v)); on = true; }
        ctx.stroke();
      });
      ctx.globalAlpha = 0.55; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(Math.round(xc) + 0.5, y0); ctx.lineTo(Math.round(xc) + 0.5, y1); ctx.stroke();
      if (rep >= 0) {
        const x = Math.round((Xs(G, rep) + Xs(G, rep + 1)) / 2) + 0.5;
        ctx.globalAlpha = 0.7; ctx.strokeStyle = UI.cssVar("--lvl-flip"); ctx.setLineDash([1, 3]); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); ctx.setLineDash([]);
      }
      if (pin !== null) { const y = Math.round(G.Y(pin)) + 0.5; if (y >= y0 && y <= y1) { ctx.globalAlpha = 0.9; ctx.strokeStyle = C.ink; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(L.x1, y); ctx.stroke(); } }
      ctx.restore();
    }

    function halo(ctx, G, text, x, y, color) {
      ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.strokeStyle = UI.cssVar("--lx-void"); ctx.globalAlpha = 0.55; ctx.strokeText(text, x, y); ctx.globalAlpha = 1; ctx.lineWidth = 1;
      ctx.fillStyle = color; ctx.fillText(text, x, y);
    }

    function filed() {
      const r = model.report, e = ((page.cardX || {}).term || {}).earnings, own = e && e.eventDay === r.date && e.date < r.date ? e.date : null;
      return { on: day(own || r.date), when: r.usual ? ", usually after close" : own ? ", after close" : "", est: r.confirmed ? "" : ", est.", after: !!own || !!r.usual };
    }

    function over(ctx, G, at) {
      const { L, C } = G, xc = Xs(G, cut + 1), x1 = Math.min(L.x1, Xs(G, slots.length));
      ctx.save();
      ctx.font = G.font; ctx.textBaseline = "middle";
      const title = "Finish at or above", when = day(H.expiry), read = plot.querySelector(".fb-read"), taken = read ? read.getBoundingClientRect().right - plot.getBoundingClientRect().left : 0;
      const w = wide(title + "  " + when), y = L.W - 1 - w > taken + 14 ? 8 : 22;
      ctx.textAlign = "right"; ctx.fillStyle = C.ink; ctx.fillText(when, L.W - 1, y); ctx.fillStyle = C.faint; ctx.fillText(title, L.W - 1 - wide(when) - 6, y);
      if (grown === 1 && xc <= L.x1 + 1 && xc > L.x0) {
        const parts = rungs.map((r) => [(r.last ? "Last quote " : "") + money(r.px), share(r.p)]), most = Math.max(...parts.map(([a, b]) => wide(a + "  " + b))), right = x1 - xc >= most + 10;
        const ys = place(rungs.map((r) => G.Y(r.px) - (right ? 0 : 8)), LOOK.GAP, L.price.y0 + 8, L.price.y1 - 8);
        rungs.forEach((r, i) => {
          const [a, b] = parts[i], wb = wide(b), wa = wide(a + "  "), x = right ? xc + 7 : xc - 6 - wa - wb;
          ctx.textAlign = "left";
          halo(ctx, G, a, x, ys[i], r.line === 0.5 && !r.last ? C.ink : C.soft); halo(ctx, G, b, x + wa, ys[i], C.ink);
        });
      }
      if (rep >= 0) {
        const { on, when: hour, est } = filed(), r = model.report, x = (Xs(G, rep) + Xs(G, rep + 1)) / 2, lines = ["Report " + on + est + hour].concat(r.step ? [] : "no separate move"), room = x + 6 + wide(lines[0]) < x1;
        if (x > L.x0 && x < L.x1) { ctx.textAlign = room ? "left" : "right"; lines.reverse().forEach((t, i) => halo(ctx, G, t, x + (room ? 6 : -6), L.price.y1 - 8 - 13 * i, i === lines.length - 1 ? UI.cssVar("--lvl-flip") : C.soft)); }
      }
      if (at !== null && at >= G.n && at - G.n < slots.length) shape(ctx, G, at);
      ctx.restore();
    }

    function shape(ctx, G, at) {
      const { L, C } = G, y0 = Math.ceil(L.price.y0), n = Math.floor(L.price.y1) - y0, s = slots[at - G.n], x = Math.round(G.X(at)) + 0.5;
      const key = [s, G.fr.dom[0], G.fr.dom[1], n].join();
      if (!ridge || ridge.key !== key) {
        const P = new Float64Array(n + 1);
        Q.glow(model, s, Float64Array.from({ length: n + 1 }, (_, r) => Math.max(1e-6, G.V(y0 + r))), P);
        ridge = { key, P, top: P.reduce((a, v) => (v > a ? v : a), 0) };
      }
      if (!(ridge.top > 0)) return;
      const most = clamp((L.x1 - L.x0) * LOOK.RIDGE, 20, 60), side = x + most < L.x1 ? 1 : -1, edge = (r) => x + side * most * ((ridge.P[r] === ridge.P[r] ? ridge.P[r] : 0) / ridge.top), c = S.cross.y === null ? 0 : clamp(Math.round(S.cross.y - y0), 0, n);
      const fill = (a, b, alpha) => { ctx.beginPath(); ctx.moveTo(x, y0 + a); for (let r = a; r <= b; r++) ctx.lineTo(edge(r), y0 + r); ctx.lineTo(x, y0 + b); ctx.closePath(); ctx.globalAlpha = alpha; ctx.fillStyle = C.ink; ctx.fill(); };
      fill(0, c, 0.5); fill(c, n, 0.12);
      ctx.globalAlpha = 0.9; ctx.strokeStyle = C.ink; ctx.beginPath(); for (let r = 0; r <= n; r++) if (r) ctx.lineTo(edge(r), y0 + r); else ctx.moveTo(edge(r), y0 + r); ctx.stroke(); ctx.globalAlpha = 1;
    }

    function tags(list, G) {
      for (const q of list) { q.p = put(chanceAt(H.s, q.px)); q.pin = pin !== null && q.px === pin; }
      const y = pin === null ? null : G.Y(pin);
      if (pin !== null && y >= G.L.price.y0 && y <= G.L.price.y1 && !list.some((q) => q.pin)) list.push({ y, px: pin, k: "", v: money(pin), c: G.C.ink, p: put(chanceAt(H.s, pin)), pin: true });
      return list;
    }
    const chance = (v) => "  " + put(chanceAt(H.s, v));
    const foot = (G) => { const x = Xs(G, cut + 1); return x > G.L.x0 && x <= G.L.x1 + 1 ? { x, text: day(H.expiry) } : null; };

    function ask() {
      if (asked || dead || !ticker) return;
      asked = true;
      fetch("/api/flows/odds?t=" + encodeURIComponent(ticker), { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then((b) => {
        if (dead || !b || b.v !== 1 || !Array.isArray(b.x)) return;
        const held = ((base || {}).engine || {}).quotes || {};
        bounds = b.at && Date.parse(b.at) === Date.parse(held.at) ? b : null;
        since = typeof b.since === "string" ? b.since : null;
        paint();
      }).catch(() => { asked = false; });
    }
    function rangeOf(s, K) {
      if (!bounds) return null;
      const q = Q.datesOf(model).find((x) => x.s === s), v = q ? Q.atRead(model, K) : null;
      return q && v !== null ? Q.wholeRange(Q.rangeAt(bounds, q.expiry, v, q.D)) : null;
    }

    function point(i) {
      const s = i === null ? H.s : slots[i - S.b.n];
      if (s === undefined || !S.G) return null;
      const L = S.L, y = S.cross && S.cross.i === i ? S.cross.y : null;
      const v = i === null ? pin : S.cross && fin(S.cross.v) ? S.cross.v : y === null ? null : y >= L.price.y0 && y <= L.price.y1 ? S.G.V(y) : null;
      const n = weekly() ? s : i === null ? cut + 1 : i - S.b.n + 1;
      return { s, iso: model.dates[s], n, v, p: v === null ? null : chanceAt(s, v), drawn: Q.drawn(model, s), here: v !== null && within(s, v) };
    }
    const span = (n) => n + (n === 1 ? " session" : " sessions");

    function read(at) {
      const own = at !== null && at >= S.b.n;
      if (!own && (at !== null || pin === null)) return null;
      ask();
      const m = point(own ? at : null);
      if (!m) return null;
      const bit = (text, cls) => h("span", { class: cls || "fb-ohlc" }, text), out = [bit(day(m.iso), "fb-t"), bit(span(m.n), "fb-ohlc fb-wide fb-soft")];
      if (m.p !== null) {
        const said = rangeSaid(rangeOf(m.s, m.v));
        out.push(h("b", { class: "fb-hot" }, money(m.v)), h("span", null, h("b", { class: "fb-hot" }, share(m.p)), said ? ", " + said : "", h("span", { class: "fb-soft" }, " finish at or above")), bit(rest(m.p) + " below", "fb-ohlc fb-wide fb-soft"));
      } else if (!m.drawn) out.push(bit("no sound curve on this date"));
      else if (m.v !== null) out.push(h("b", { class: "fb-hot" }, money(m.v)), bit("past the last quoted strike"));
      else { const j = own ? at - S.b.n : cut; if (fan[1][j] !== null && fan[3][j] !== null) out.push(h("span", null, "half within ", h("b", { class: "fb-hot" }, money(fan[3][j]) + " to " + money(fan[1][j])))); }
      if (own && at - S.b.n === rep) out.push(bit((weekly() ? "report week" : filed().after ? "after the report" : "report day") + (model.report.step ? "" : ", no separate move"), "fb-ohlc fb-soft"));
      if (!own) out.push(h("button", { class: "fb-x fb-unpin", type: "button", "aria-label": "Clear the pinned price", onclick: () => { setPin(null); canvas.focus(); } }, "×"));
      return out;
    }
    const spoken = (i) => { const m = point(i); return !m ? "" : day(m.iso) + ", " + span(m.n) + " ahead. " + (m.p !== null ? money(m.v) + ": " + share(m.p) + " finish at or above, " + rest(m.p) + " below." : !m.drawn ? "No sound curve on this date." : m.v !== null ? money(m.v) + " is past the last quoted strike." : ""); };

    function levels() {
      return S.levels.map((lv) => ({ label: lv.label, px: lv.px, p: chanceAt(H.s, lv.px) }));
    }

    function say() {
      const by = (line) => rungs.find((r) => r.line === line && !r.last), mid = by(0.5), a = by(0.75), b = by(0.25), lo = by(0.95), hi = by(0.05), said = levels().filter((l) => l.p !== null).map((l) => l.label + " " + money(l.px) + ", " + share(l.p));
      return "The market-implied field is read on " + day(H.expiry) + "." + (mid ? " Its middle is " + money(mid.px) + "." : "") + (a && b ? " Half of it lies between " + money(a.px) + " and " + money(b.px) + "." : "") +
        (lo && hi ? " Nine tenths lie between " + money(lo.px) + " and " + money(hi.px) + "." : "") + (said.length ? " Finish at or above: " + said.join("; ") + "." : "");
    }

    function table() {
      const row = (head, cells) => h("tr", null, h("th", { scope: "row" }, head), cells.map((c) => h("td", null, c))), heads = (list) => h("thead", null, h("tr", null, list.map((t) => h("th", { scope: "col" }, t))));
      const lv = levels(), out = lv.some((l) => l.p === null);
      return h("div", { class: "fb-far" }, h("h4", null, "Market-implied odds"),
        h("p", { class: "fb-none" }, "The price with this chance of a finish at or above it. A dash is past the last quoted strike."),
        h("table", { class: "fb-table", "data-t": "odds" }, heads(["Date", ...LINES.map(share)]), h("tbody", null, slots.map((s, j) => row(day(model.dates[s]), fan.map((line) => (line[j] === null ? UI.DASH : money(line[j]))))))),
        lv.length ? [h("h4", null, "Levels on " + day(H.expiry)), h("table", { class: "fb-table", "data-t": "levels" }, heads(["Level", "Price", "Finish at or above"]), h("tbody", null, lv.map((l) => row(l.label, [money(l.px), put(l.p)])))), out ? h("p", { class: "fb-none" }, "A dash is past the last quoted strike.") : null] : null,
        h("h4", null, "Bars"));
    }

    function setPin(v, quiet) {
      if (v === pin) return;
      pin = v;
      if (!quiet) { const to = pinTo(location.hash, v); try { history.replaceState(history.state, "", to || location.pathname + location.search); } catch (e) { void e; } }
      if (H) { tell(); if (!quiet) UI.announce(v === null ? "Pin cleared." : money(v) + " pinned. " + (chanceAt(H.s, v) === null ? "It is past the last quoted strike." : share(chanceAt(H.s, v)) + " finish at or above on " + day(H.expiry) + ".")); }
      if (S.far) redo();
    }

    function holds(p) {
      const G = S.G;
      return !!G && p.x >= G.now && p.x <= G.L.x1 && p.y >= G.L.price.y0 && p.y <= G.L.price.y1;
    }
    function tap(p) {
      const G = S.G, per = (G.fr.dom[1] - G.fr.dom[0]) / (G.L.price.y1 - G.L.price.y0);
      if (pin !== null && Math.abs(G.Y(pin) - p.y) <= (matchMedia("(pointer: coarse)").matches ? 14 : 6)) { setPin(null); return; }
      setPin(snap(G.V(p.y), per, S.levels));
    }

    function key(e) {
      const G = S.G, n = S.b.n, i = S.cross ? S.cross.i : null, inside = i !== null && i >= n, end = n + slots.length - 1;
      if (e.key === "Escape" && pin !== null) { setPin(null); return true; }
      const go = (j, v) => {
        S.cross = { i: j, y: v === null ? null : G.Y(v), v }; S.keyed = false;
        if (j + 1 > S.view.to) { S.home = false; S.view = { from: S.view.from + j + 1 - S.view.to, to: j + 1 }; }
        paint(); UI.announce(spoken(j));
        return true;
      };
      const [lo, hi] = G.fr.dom, mid = () => { const v = pin !== null ? pin : fan[2][Math.max(0, i - n)]; return fin(v) ? v : null; };
      const held = !inside ? null : fin(S.cross.v) ? S.cross.v : S.cross.y === null ? mid() : G.V(S.cross.y);
      if (!inside) {
        if ((e.key === "ArrowRight" && i === n - 1) || (e.key === "End" && i === n - 1)) return go(e.key === "End" ? n + cut : n, mid());
        return false;
      }
      if (e.key === "ArrowRight") return go(Math.min(end, i + (e.shiftKey ? 10 : 1)), held);
      if (e.key === "End") return go(end, held);
      if (e.key === "ArrowLeft" && i - (e.shiftKey ? 10 : 1) >= n) return go(i - (e.shiftKey ? 10 : 1), held);
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const step = nice((hi - lo) / 100) * (e.shiftKey ? 5 : 1);
        if (held === null) return true;
        return go(i, clamp(Math.round(1e4 * step * (Math.round(held / step) + (e.key === "ArrowUp" ? 1 : -1))) / 1e4, lo, hi));
      }
      if ((e.key === "Enter" || e.key === " ") && held !== null) { setPin(pin === held ? null : Math.round(held * 1e4) / 1e4); return true; }
      return false;
    }

    function about() {
      ask();
      if (!model) return { title: "Odds", lead: SAY.fail };
      const r = Q.reasons(model), { asOf, spot } = model.read, at = F.time(((base.engine || {}).quotes || {}).at), its = r.report && rep >= 0 && !why ? filed() : null;
      const list = (a) => a.map(day).join(", ");
      return {
        title: "Odds",
        lead: why || "Where option prices place each session's finish. Brighter is likelier. Between expiries it is interpolated. It is not a forecast.",
        sections: [
          { title: "Read", lines: ["Option prices of " + day(asOf) + (at === UI.DASH ? "" : ", " + at) + ", with the stock at " + money(spot) + "."].concat(money(spot) === money(model.spot) ? [] : "The curves are carried to the last price, " + money(model.spot) + ".") },
          { title: "Quotes", lines: ["The range beside a chance is what call and put spreads allow at bid and ask. No model is used."] },
          { title: "Curves used", lines: (r.used.length ? [list(r.used) + "."] : []).concat(r.joined.length ? "Joined from their neighbours: " + list(r.joined) + "." : []) },
          { title: "Left out", lines: r.left.map((q) => day(q.expiry) + ": " + q.why).concat(r.held.map((q) => day(q.from) + " to " + day(q.to) + ": " + q.why)) },
          { title: "Report", lines: its ? [its.on + its.est + its.when + (r.report.step ? ": its priced move, " + F.pct(r.report.move, 1) + ", is drawn as one step." : ": no separate move, because " + r.report.why + ".")] : [] },
          { title: "Record", lines: since ? ["These prices are kept each night since " + day(since) + "."] : [] },
        ].filter((s) => s.lines.length),
      };
    }

    const onExpiry = (e) => { const d = e.detail || {}; if (d.source !== "odds" && typeof d.expiry === "string") { picked = d.expiry; S.home = true; redo(); } };
    const onHash = () => setPin(pinIn(location.hash), true);
    document.addEventListener("ft:expiry", onExpiry);
    window.addEventListener("hashchange", onHash);

    const safe = (f, none) => (...a) => {
      if (broken && f !== ahead) return none;
      try { return f(...a); } catch (e) {
        console.error("flows-ticker-odds: the field failed", e);
        if (!broken) setTimeout(redo, 0);
        broken = true;
      }
      return none;
    };
    return Object.freeze({
      info: UI.infoButton("odds", about, { small: true }), why: () => why,
      ahead: safe(ahead, null), under: safe(under), over: safe(over), tags: safe(tags, []), foot: safe(foot, null), chance: safe(chance, ""), read: safe(read, null), say: safe(say, ""), table: safe(table, null), holds: safe(holds, false), tap: safe(tap), key: safe(key, false),
      state: () => ({ why, horizon: H && H.expiry, cut, slots: slots.slice(), pin, model, fan, rungs, rep, bounds, reach: reach(), film: film && { cols: film.cols, rows: film.rows } }),
      destroy: () => {
        dead = true;
        if (late !== null) clearInterval(late);
        document.removeEventListener("ft:expiry", onExpiry);
        window.removeEventListener("hashchange", onHash);
        document.dispatchEvent(new CustomEvent("ft:odds", { bubbles: true, detail: null }));
      },
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { odds: Object.freeze({ attach, pure }) }));
})();
