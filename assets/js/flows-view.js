(() => {
  "use strict";
  const UI = window.FlowsUI, V = window.FlowsQuant && window.FlowsQuant.view, $ = (id) => document.getElementById(id), root = $("vwMain");
  if (!UI || !UI.viewKit || !UI.viewStage || !UI.viewCard || !V || !root) return;
  const { F, h, clamp, DASH } = UI, K = UI.viewKit, C = UI.viewCard, { usd, put } = C;
  const FUNDS = Object.freeze(["SPY", "QQQ", "IWM", "GLD", "SLV", "GDX"]);
  const HOLD = 0.01, SLOW = 12, CREST = 0.94;
  const MS = Object.freeze({ RISE: 460, GLIDE: 640, WAIT: 240, SOFT: 85, QUICK: 55 });
  const canvas = $("vwCanvas"), plot = $("vwPlot"), stage = UI.viewStage.create(plot, canvas), grips = [...plot.querySelectorAll(".vw-h")];
  const st = {
    t: null, card: null, list: [], at: -1, law: null, search: null, sketch: false, quotes: null, why: null, base: null, market: null, site: null, report: null, eventDay: null,
    view: null, preset: null, asked: 0, out: null, pick: 0, tween: null, drag: null, touches: new Map(), pinch: null, dirty: false, deep: false, hover: null,
    axis: null, goal: null, edge: null, tall: null, wantTall: 0, scale: null, want: null, shown: 0, ideal: 0, mix: 1, mixAt: 0, old: null, slow: 0, crossed: [0, 0, 0], ready: false, user: false, fresh: true, zero: 0,
  };

  const get = async (path) => {
    const r = await fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { ok: r.ok, status: r.status, body };
  };
  const attr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };
  const q = encodeURIComponent, quotesPath = (t, e) => "/api/flows/quotes?t=" + q(t) + "&exp=" + e;

  function curves(card, now) {
    const e = card && card.engine, today = Date.parse(F.etDay(now)), out = [];
    for (const row of (e && Array.isArray(e.expiries) && e.expiries) || []) {
      const days = K.DAY.test(String(row.expiry)) ? Math.round((Date.parse(row.expiry) - today) / 864e5) : NaN;
      if (!(days >= 1) || !V.smileGate(row.smile).sound || V.lawFault(V.sliceFromSummary(row), row.smile.kq) !== null) continue;
      out.push({ row, expiry: row.expiry, days });
    }
    return out;
  }

  function fail(word, lead, retry) {
    st.ready = false;
    root.dataset.state = "off";
    $("vwCard").setAttribute("aria-busy", "false");
    grips.forEach((b) => { b.hidden = true; });
    const old = $("vwOff");
    if (old) old.remove();
    plot.append(h("div", { class: "vw-off", id: "vwOff" }, h("p", { class: "vw-off-t" }, word), h("p", null, lead),
      h("div", { class: "vw-acts" }, retry ? h("button", { type: "button", class: "vw-lab", onclick: retry }, "Retry") : null,
        st.t ? h("a", { class: retry ? "vw-btn" : "vw-lab", href: "/flows/strategy/?view=lab&t=" + q(st.t) }, "Open the lab") : null,
        !retry && st.t !== "SPY" ? h("a", { class: "vw-btn", href: "/flows/strategy/?t=SPY" }, "Draw SPY") : null)));
    C.blank("");
    put($("vwAt"), "");
    UI.announce(word + ". " + lead);
  }

  async function openName(t, { e = null, p = null, push = false } = {}) {
    const turn = ++st.asked;
    st.t = t;
    root.dataset.state = "loading";
    $("vwCard").setAttribute("aria-busy", "true");
    $("vwName").value = t;
    $("vwLogo").replaceChildren(UI.asset ? UI.asset.mark(t, { size: 24 }) : UI.glyph("search"));
    $("vwToLab").href = "/flows/strategy/?view=lab&t=" + q(t);
    let r;
    const early = e ? get(quotesPath(t, e)).catch(() => null) : null;
    try { r = await get("/api/flows/card?t=" + q(t)); } catch { r = null; }
    if (turn !== st.asked) return;
    if (!r || !r.ok) { fail("Unavailable", r && r.status === 401 ? "Sign in again to read " + t + "." : "The card of " + t + " could not be read.", () => openName(t, { e, p, push })); return; }
    const off = $("vwOff");
    if (off) off.remove();
    st.card = r.body;
    if (!r.body || !r.body.engine) { put($("vwPx"), ""); $("vwExps").replaceChildren(); fail("No curve for " + t, "Flows keeps fitted curves for the names it reads each night.", null); return; }
    st.list = curves(r.body, Date.now());
    if (!st.list.length) { $("vwExps").replaceChildren(); fail("No sound curve for " + t, "None of its expiries passed the curve checks.", null); return; }
    document.cookie = "fx_name=" + t + ";path=/flows;max-age=31536000;samesite=lax";
    const asked = e ? st.list.findIndex((x) => x.expiry === e) : -1, at = asked >= 0 ? asked : K.openingOf(st.list, V.isMonthly);
    st.law = null;
    chips();
    await openExpiry(at, { p: asked >= 0 ? p : null, turn, quotes: asked >= 0 ? early : null });
    if (turn === st.asked && push && st.ready) history.pushState(null, "", K.writeAddress({ t, e: st.list[st.at].expiry }));
  }

  const books = (rows, expiry) => rows.map(([k, type, bid, ask]) => ({ K: k, type, bid, ask, sym: V.optionSymbol(st.t, expiry, type, k) }));
  function sketched(law, expiry) {
    return V.sketchStrikes(law).map((k) => { for (const type of ["C", "P"]) if (k[type]) k[type].sym = V.optionSymbol(st.t, expiry, type, k.K); return k; });
  }
  async function openExpiry(i, { p = null, turn = ++st.asked, quotes = null, keep = null } = {}) {
    const x = st.list[i], e = st.card.engine, law = V.marketLaw(V.sliceFromSummary(x.row), x.row.smile.kq), first = !st.law;
    if (!law.ok) { fail("No sound curve for " + F.day(x.expiry), "Its density does not add up to one.", null); return; }
    let r = null;
    try { r = await (quotes || get(quotesPath(st.t, x.expiry))); } catch { r = null; }
    if (turn !== st.asked) return;
    const body = r && r.ok ? r.body : null, held = !!body && body.status === "ok" && body.sessionDate === st.card.sessionDate;
    let strikes = held ? V.quoteStrikes(law, books(body.rows, x.expiry)) : [];
    st.sketch = strikes.length < V.VIEW.STRIKES_MIN;
    if (st.sketch) strikes = sketched(law, x.expiry);
    st.old = first ? null : { law: st.law, view: { ...st.view }, tall: st.tall };
    Object.assign(st, { at: i, law, quotes: held ? body : null, why: held ? null : !body ? "failed" : body.status === "ok" ? "session" : body.status, search: V.createSearch(law, strikes), base: V.marketView(law), mix: UI.reduced() ? 1 : 0, mixAt: 0 });
    st.market = V.pricesOf(law, st.base);
    st.site = V.lawPrices(e.spot > 0 ? V.lawAtSessions(e.pLaw, { sessions: x.row.sessions, hSessions: x.row.hSessions, forwardOverSpot: law.F / e.spot, S: e.spot }) : null);
    const ev = e.event && K.DAY.test(String(e.event.date)) ? e.event : null;
    st.report = ev && ev.date <= x.expiry && ev.jq > 0 && V.presetView(law, "report", { jump: ev.jq }) ? ev : null;
    st.eventDay = ev ? ev.date : null;
    Object.assign(st, { view: { ...st.base }, tall: null, scale: first ? null : st.scale, out: null, pick: 0, crossed: [0, 0, 0] });
    paintHead(); chips(); paintAt();
    fitAxis(first);
    root.dataset.state = "ok";
    $("vwCard").setAttribute("aria-busy", "false");
    st.ready = true;
    grips.forEach((b) => { b.hidden = false; });
    const asked = p ? V.solveView(law, p) : keep ? (keep.preset && presetView(keep.preset)) || V.holdView(law, { c: law.m + keep.shift * law.sd, sL: keep.sL, sR: keep.sR }) : null, id = keep ? keep.preset : null;
    if (asked && keep) { st.view = asked; go(asked, id, 0); } else if (asked) go(asked, null, MS.WAIT); else go(presetView("site") || presetView("higher"), st.site ? "site" : "higher", MS.WAIT);
  }

  function presetView(id) {
    if (id === "report") return st.report ? V.presetView(st.law, "report", { jump: st.report.jq }) : null;
    if (id === "site") return st.site ? V.presetView(st.law, "site", { prices: st.site }) : null;
    return V.presetView(st.law, id);
  }
  function preset(id) {
    const to = st.ready ? presetView(id) : null;
    if (to) { mine(); go(to, id, 0); }
  }
  function mine() { st.user = true; attr(root, "data-user", ""); }
  function go(to, id, wait) {
    st.preset = id;
    st.pick = 0;
    presets();
    const still = ["c", "sL", "sR"].every((k) => Math.abs(st.view[k] - to[k]) < 1e-9);
    if (still || UI.reduced()) { st.view = { ...to }; st.tween = null; fitAxis(UI.reduced()); } else { st.tween = { from: { ...st.view }, to, t0: 0, wait }; fitAxis(false, to); }
    touch();
  }
  function presets() {
    const day = F.day(st.list[st.at].expiry), box = $("vwPresets");
    for (const b of box.children) {
      const id = b.dataset.p, on = id === st.preset, can = id === "report" ? !!st.report : id === "site" ? !!st.site : true;
      attr(b, "aria-pressed", String(on));
      if (b.disabled === can) b.disabled = !can;
      if (id === "report") {
        attr(b, "title", st.report ? "The " + F.day(st.report.date) + " report moves half as much again as options imply" : st.eventDay && st.eventDay > st.list[st.at].expiry ? "The next report, " + F.day(st.eventDay) + ", falls after " + day : "No report is priced before " + day);
      }
      if (id === "site") attr(b, "title", st.site ? "The real-world law on this name's card" : "This card carries no real-world law");
      if (on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: UI.reduced() ? "auto" : "smooth" });
    }
  }

  function chips() {
    const box = $("vwExps"), old = [...box.children];
    if (old.length === st.list.length && old.every((b, i) => b.dataset.e === st.list[i].expiry)) {
      old.forEach((b, i) => { b.setAttribute("aria-checked", String(i === st.at)); b.tabIndex = i === Math.max(0, st.at) ? 0 : -1; });
    } else {
      box.replaceChildren(...st.list.map((x, i) => h("button", { type: "button", class: "vw-exp", role: "radio", "aria-checked": String(i === st.at), tabindex: i === Math.max(0, st.at) ? "0" : "-1", "data-e": x.expiry }, h("b", null, F.day(x.expiry)), h("span", null, x.days + "d"))));
    }
    const on = box.children[st.at];
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  }
  function pickExpiry(i) {
    if (i === st.at || !st.list[i] || !st.ready) return;
    const law = st.law, v = st.tween ? st.tween.to : st.view;
    openExpiry(i, { keep: { shift: (v.c - law.m) / law.sd, sL: v.sL, sR: v.sR, preset: st.preset } }).then(() => { if (st.ready) history.pushState(null, "", address()); });
  }

  function paintHead() {
    const e = st.card.engine, at = e.quotes && e.quotes.at ? e.quotes.at : null;
    $("vwPx").replaceChildren(h("strong", null, F.px(e.spot)), h("span", null, at ? "at " + F.time(at) + ", " + F.day(st.card.sessionDate) : "close of " + F.day(st.card.sessionDate)));
  }
  function paintAt() {
    const el = $("vwAt");
    if (!st.sketch && st.quotes) { el.title = ""; put(el, "at stored quotes, " + F.time(st.quotes.generatedAt)); return; }
    el.title = { absent: "No quotes are stored for " + st.t + ".", session: "The stored quotes are of another session.", none: "No quotes are stored for this expiry.", failed: "The stored quotes could not be read." }[st.why] || "The stored quotes cannot be used.";
    put(el, "on the curve, before costs");
  }

  function drawn(v) {
    const law = st.law, x = (u) => law.F * Math.exp(v.c + V.warp(law.at(u) - law.m, v.sL, v.sR, law.bend));
    return [x(0.03), x(0.97)];
  }
  function fitAxis(now, toward = null) {
    const law = st.law, v = toward || st.view;
    if (!st.edge || st.edge.law !== law) st.edge = { law, a: law.F * Math.exp(Math.max(law.lo - 0.1 * law.sd, law.at(0.006))), b: law.F * Math.exp(Math.min(law.hi + 0.35 * law.sd, law.at(0.994))) };
    let { a, b } = st.edge;
    if (v) { const [x, y] = drawn(v); a = Math.min(a, x); b = Math.max(b, y); }
    const pad = (b - a) * 0.03;
    st.goal = [Math.max(0.01, a - pad), b + pad];
    if (now || !st.axis) st.axis = st.goal.slice();
  }

  let raf = 0, last = 0, rested = 0, turns = 0;
  function wake() { if (!raf && st.ready) raf = requestAnimationFrame(frame); }
  function touch(deep = false) { st.dirty = true; st.deep = deep; wake(); }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    let busy = false;
    if (st.mix < 1) {
      if (!st.mixAt) st.mixAt = now - 8;
      st.mix = K.glide(clamp((now - st.mixAt) / MS.RISE, 0, 1));
      if (now - st.mixAt >= MS.RISE) { st.mix = 1; st.old = null; }
      busy = true;
    }
    if (st.tween) {
      if (!st.tween.t0) st.tween.t0 = now - 8 + st.tween.wait;
      const k = clamp((now - st.tween.t0) / MS.GLIDE, 0, 1);
      st.view = K.blend(st.tween.from, st.tween.to, K.glide(k));
      if (k >= 1) { st.view = { ...st.tween.to }; st.tween = null; }
      st.dirty = true; busy = true;
    }
    if (st.dirty) { if (st.deep || !st.out || st.slow < SLOW || (turns++ & 1)) { think(); st.dirty = false; } else peaks(); busy = true; }
    busy = ease(dt) || busy;
    paint();
    if (busy || st.tween) wake();
    else if (!st.drag && !st.deep) touch(true);
    else { last = 0; rest(); }
  }

  function think() {
    const t0 = performance.now(), depth = st.deep ? V.VIEW.REST : st.slow > 9 ? { coarse: 8, starts: 2 } : undefined;
    const out = st.search.read(st.view, depth), ms = performance.now() - t0;
    if (!st.deep) { st.slow = st.slow ? st.slow * 0.8 + ms * 0.2 : ms; steady(out); }
    const kept = st.out && st.pick ? st.out.cards[st.pick] : null;
    out.rows = out.best ? [out.best, ...out.others] : [];
    out.cards = out.rows.map((m) => st.search.describe(m, st.view, out.kl));
    root.toggleAttribute("data-moving", !st.deep);
    if (kept) st.pick = Math.max(0, out.cards.findIndex((c) => c.name === kept.name));
    st.out = out;
    goals();
    paintCard();
  }
  function steady(out) {
    const was = st.out && st.out.rows && st.out.rows[0];
    if (!was || !out.best || st.pick) return;
    const same = was.shape === out.best.shape && was.a === out.best.a && was.b === out.best.b, now = same ? null : st.search.measure(was.shape, was.a, was.b);
    if (!now || !(now.mu > 0) || !(st.search.grow(now).growth >= out.best.growth - HOLD * out.kl)) return;
    out.best = now;
    out.others = out.others.filter((m) => m.shape !== now.shape && m.growth <= now.growth);
  }
  const card = () => (st.out && st.out.cards[st.pick]) || null;

  function goals() {
    const n = stage.count, S = stage.prices, c = card(), law = st.law;
    st.goalPay = new Float64Array(n + 1); st.goalIdeal = new Float64Array(n + 1);
    const ideal = st.out.kl > V.VIEW.SAME_KL, unit = c ? c.risk / c.share : 100;
    let hi = 0, lo = 0;
    for (let i = 0; i <= n; i++) {
      st.goalPay[i] = c ? K.payAt(c, S[i]) : 0;
      st.goalIdeal[i] = ideal ? (V.ratioAt(law, st.view, Math.log(S[i] / law.F)) - 1) * unit : 0;
      const v = c ? st.goalPay[i] : st.goalIdeal[i];
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    }
    if (!(hi > lo)) { hi = 1; lo = -1; }
    const span = hi - lo, L = stage.layout, room = L.payBot - L.payTop, floor = Math.min(lo, -0.24 * span) * 1.06;
    const under = (v, gap) => { const k = (L.crest + gap - L.payTop) / room; return (v - k * floor) / (1 - k); };
    let roof = Math.max(hi, 0.42 * span) * 1.1;
    if (c && c.best !== null) {
      let hump = 0;
      for (let i = 0; i <= n; i++) if (st.goalPay[i] > c.best * 0.999) hump = Math.max(hump, st.goalIdeal[i]);
      const over = under(hump, 12);
      roof = Math.max(roof, under(hi, 13), (hump - hi) / (over - floor) * room > 22 ? 0 : over);
    }
    st.want = { hi: roof, lo: floor };
    peaks();
  }
  function peaks() {
    const law = st.law, S = stage.prices;
    st.wantTall = 0;
    for (const f of [(x) => law.pdf(x), (x) => V.viewPdf(law, st.view, x)]) for (let i = 0; i <= stage.count; i += 2) st.wantTall = Math.max(st.wantTall, f(Math.log(S[i] / law.F)) / S[i]);
  }

  function ease(dt) {
    const still = UI.reduced(), soft = still ? 1 : 1 - Math.exp(-dt / MS.SOFT), quick = still ? 1 : 1 - Math.exp(-dt / MS.QUICK), n = stage.count;
    let moving = false;
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    if (!st.drag) for (const i of [0, 1]) {
      const d = st.goal[i] - st.axis[i];
      if (near(d, 0, (st.goal[1] - st.goal[0]) * 2e-4)) st.axis[i] = st.goal[i]; else { st.axis[i] += d * soft; moving = true; }
    }
    if (moving || stage.span[0] !== st.axis[0] || stage.span[1] !== st.axis[1]) { stage.range(st.axis[0], st.axis[1]); goals(); }
    if (!st.tall) st.tall = st.wantTall;
    if (near(st.tall, st.wantTall, st.wantTall * 2e-3)) st.tall = st.wantTall; else { st.tall = Math.max(st.tall + (st.wantTall - st.tall) * soft, st.wantTall * CREST); moving = true; }
    if (!st.scale) st.scale = { ...st.want };
    const reach = st.want.hi - st.want.lo;
    for (const e of ["hi", "lo"]) if (near(st.scale[e], st.want[e], reach * 2e-3)) st.scale[e] = st.want[e]; else { st.scale[e] += (st.want[e] - st.scale[e]) * quick; moving = true; }
    for (const [key, to] of [["shown", card() ? 1 : 0], ["ideal", st.out.kl > V.VIEW.SAME_KL ? 1 : 0]]) if (near(st[key], to, 0.01)) st[key] = to; else { st[key] += (to - st[key]) * quick; moving = true; }
    const L = stage.layout, y = levelY;
    for (let i = 0; i <= n; i++) {
      const a = clamp(y(st.goalPay[i]), L.payTop - 80, L.payBot + 80), b = clamp(y(st.goalIdeal[i]), L.payTop - 80, L.payBot + 80);
      if (st.fresh || near(stage.pay[i], a, 0.4)) stage.pay[i] = a; else { stage.pay[i] += (a - stage.pay[i]) * quick; moving = true; }
      if (st.fresh || near(stage.ideal[i], b, 0.4)) stage.ideal[i] = b; else { stage.ideal[i] += (b - stage.ideal[i]) * quick; moving = true; }
    }
    st.fresh = false;
    st.zero = y(0);
    const law = st.law, S = stage.prices, room = L.base - L.top, tall = room / st.tall, m = st.mix, o = m < 1 ? st.old : null, was = o ? (1 - m) * room / o.tall : 0;
    for (let i = 0; i <= n; i++) {
      const x = Math.log(S[i] / law.F);
      let a = Math.max(0, law.pdf(x)) / S[i] * tall * m, b = Math.max(0, V.viewPdf(law, st.view, x)) / S[i] * tall * m;
      if (o) { const z = Math.log(S[i] / o.law.F); a += Math.max(0, o.law.pdf(z)) / S[i] * was; b += Math.max(0, V.viewPdf(o.law, o.view, z)) / S[i] * was; }
      stage.market[i] = L.base - a;
      stage.yours[i] = L.base - b;
    }
    return moving;
  }
  function levelY(v) { const L = stage.layout, sc = st.scale; return L.payTop + (sc.hi - v) / (sc.hi - sc.lo) * (L.payBot - L.payTop); }

  function marksOf() {
    const e = st.card.engine, lv = e.levels || {}, out = [{ at: e.spot, label: F.px(e.spot), rank: 0, tone: "one", main: true }];
    if (lv.callWall > 0) out.push({ at: lv.callWall, label: "Call wall " + F.strike(lv.callWall), rank: 1, tone: "call" });
    if (lv.putWall > 0) out.push({ at: lv.putWall, label: "Put wall " + F.strike(lv.putWall), rank: 2, tone: "put" });
    out.push({ at: st.law.F, label: "Forward " + F.px(st.law.F), rank: 3, tone: "two" });
    return out;
  }
  function tagsOf(c) {
    if (!c) return [];
    const [a, b] = stage.span, out = [];
    for (const [value, over, tone] of [[c.worst, false, "down"], [c.best, true, "up"]]) {
      const at = value === null ? null : K.level(c, value, a, b);
      if (at) out.push({ text: usd(value, true), a: at[0], b: at[1], y: levelY(value), over, tone });
    }
    return out;
  }

  function words(p) {
    const d = K.compare(st.market, p), out = [];
    if (Math.abs(d.move) >= 5e-4) out.push(F.pct(Math.abs(d.move), 1) + (d.move > 0 ? " higher" : " lower"));
    if (Math.abs(d.width) >= 5e-3) out.push(F.pct(Math.abs(d.width), 0) + (d.width > 0 ? " wider" : " narrower"));
    if (d.lean) out.push(d.lean > 0 ? "leaning up" : "leaning down");
    return out.length ? "Your view: " + out.join(", ") : "The market's own view";
  }

  function paint() {
    const L = stage.layout, c = card(), prices = V.pricesOf(st.law, st.view);
    stage.draw({
      marks: marksOf(), tick: (p) => F.strike(Math.round(p * 1000) / 1000), say: (b) => F.px(b), zero: st.zero, shown: st.shown, ideal: st.ideal,
      evens: c ? K.evens(c) : [], legs: c ? K.corners(c).map((k) => ({ ...k, y: stage.at(stage.pay, stage.xOf(k.K)) })) : [], tags: tagsOf(c), hover: st.drag ? null : st.hover,
      quoted: [st.law.F * Math.exp(st.law.lo), st.law.F * Math.exp(st.law.hi)],
      own: st.market.map((p, i) => [p, clamp((Math.abs(stage.xOf(p) - stage.xOf(prices[i])) - 9) / 12, 0, 1) * st.mix]),
    });
    const [lo, hi] = stage.span;
    grips.forEach((b, i) => {
      const x = clamp(stage.xOf(prices[i]), 6, L.W - 6), y = clamp(stage.at(stage.yours, x), 8, L.base), own = F.px(prices[i]);
      b.style.transform = `translate(${x}px, ${y}px)`;
      put(b.lastElementChild, own);
      attr(b, "data-side", x < 40 ? "right" : x > L.W - 40 ? "left" : "");
      attr(b, "aria-valuemin", K.cents(lo)); attr(b, "aria-valuemax", K.cents(hi)); attr(b, "aria-valuenow", K.cents(prices[i]));
      attr(b, "aria-valuetext", own + ", the market's is " + F.px(st.market[i]));
    });
    const say = $("vwSay").children, reach = (p) => F.px(p[0]) + " to " + F.px(p[2]);
    put($("vwSum"), words(prices));
    put(say[0].lastElementChild, reach(st.market)); put(say[1].lastElementChild, reach(prices));
    paintRead();
  }

  function paintRead() {
    const el = $("vwRead"), on = st.hover !== null && !st.drag;
    $("vwSay").style.visibility = on ? "hidden" : "";
    if (el.hidden === on) el.hidden = !on;
    if (!on) return;
    const p = st.hover, x = Math.log(p / st.law.F), c = card(), v = c ? K.payAt(c, p) : null;
    el.replaceChildren(h("b", null, F.px(p)), h("span", null, "Below it: market-implied " + K.odds(st.law.cdf(x)) + ", yours " + K.odds(V.viewCdf(st.law, st.view, x))), v === null ? "" : h("span", { "data-tone": v > 0.5 ? "up" : v < -0.5 ? "down" : null }, usd(Math.round(v), true)));
  }

  const WHY = Object.freeze({
    same: ["Your view is the market's.", "Drag the curve to move it", "Drag an end to widen or lean it", "Scroll or pinch to widen both ends"],
    costs: ["After costs, nothing listed gains on this view.", "Move further from the market", "Or pick another expiry"],
    strikes: ["Too few strikes are quoted at this expiry.", "Pick another expiry"],
  });
  function implied() {
    const law = st.law, lv = st.card.engine.levels || {}, S = st.card.engine.spot, below = (p) => law.cdf(Math.log(p / law.F)), out = [["Market-implied by", F.day(st.list[st.at].expiry)], ["One standard deviation", "\u00b1" + F.pct(law.sd, 1)]];
    if (lv.callWall > 0) out.push(["Above the call wall, " + F.strike(lv.callWall), K.odds(1 - below(lv.callWall))]);
    if (lv.putWall > 0) out.push(["Below the put wall, " + F.strike(lv.putWall), K.odds(below(lv.putWall))]);
    out.push(["Up 10% or more", K.odds(1 - below(S * 1.1))], ["Down 10% or more", K.odds(below(S * 0.9))]);
    return out.map(([k, v]) => [k, v, null, null]);
  }
  const reason = () => (WHY[st.out && st.out.why] || [""])[0];
  const roomy = matchMedia("(min-width: 2000px) and (min-height: 1100px)");
  function outcomes(count) {
    const law = st.law, c = card(), [a, b] = st.goal, step = UI.viewStage.niceStep(b - a, count), rows = [];
    for (let p = Math.ceil(a / step) * step; p <= b + 1e-9; p += step) {
      const x = Math.log(p / law.F);
      rows.push([F.px(p), K.odds(law.cdf(x)), K.odds(V.viewCdf(law, st.view, x)), F.px(V.ratioAt(law, st.view, x)) + "\u00d7", c ? usd(Math.round(K.payAt(c, p)), true) : DASH]);
    }
    return [["Price", "Market below", "Yours below", "Ideal pays", "Structure"], rows];
  }
  function paintCard() {
    const c = card(), wide = $("vwIn");
    if (wide.hidden === roomy.matches) wide.hidden = !roomy.matches;
    if (roomy.matches) C.table($("vwIn"), ...outcomes(9));
    if (!c) { const [why, ...hints] = WHY[st.out.why] || [""]; C.blank(why, hints, st.out.why === "same" ? implied() : []); return; }
    C.paint({ cards: st.out.cards, pick: st.pick, span: st.goal, cap: V.VIEW.SHARE_CAP, href: K.labHref(st.t, st.list[st.at].expiry, c.legs), kl: st.out.kl, stakes: st.search.stakes(st.out.rows[st.pick]), sketch: st.sketch, settled: st.deep });
  }

  const address = () => K.writeAddress({ t: st.t, e: st.list[st.at].expiry, p: st.user ? V.pricesOf(st.law, st.tween ? st.tween.to : st.view) : null });
  function rest() {
    const c = card(), p = V.pricesOf(st.law, st.view), m = st.market, near = c ? c.name + ", " + C.legsSaid(c) + ", fit " + F.pct(c.fit, 0) + "." : reason();
    canvas.setAttribute("aria-label", "Market-implied: eight in ten outcomes from " + F.px(m[0]) + " to " + F.px(m[2]) + ". Your view: " + F.px(p[0]) + " to " + F.px(p[2]) + ". " + (c ? "Nearest structure: " : "") + near);
    const next = location.pathname + address();
    if (next !== location.pathname + location.search) history.replaceState(null, "", next);
    root.dataset.rest = String(++rested);
    if (st.user) UI.announce(near);
  }

  function move(view) {
    mine();
    st.preset = null; st.tween = null; st.pick = 0;
    st.view = V.holdView(st.law, view);
    presets();
    V.pricesOf(st.law, st.view).forEach((x, i) => {
      const side = Math.sign(Math.round((Math.log(x / st.market[i]) / st.law.sd) * 500));
      if (st.crossed[i] && side && side !== st.crossed[i] && navigator.vibrate) { try { navigator.vibrate(6); } catch {} }
      if (side) st.crossed[i] = side;
    });
    touch();
  }
  function moveHandle(i, price) {
    if (i === 1) { move({ ...st.view, c: Math.log(price / st.law.F) }); return; }
    const p = V.pricesOf(st.law, st.view);
    p[i] = i === 0 ? Math.min(price, p[1] * 0.9999) : Math.max(price, p[1] * 1.0001);
    const next = V.solveView(st.law, p, i === 0 ? 1 : -1);
    if (next) move(next);
  }
  const widen = (k) => move({ ...st.view, sL: st.view.sL * k, sR: st.view.sR * k });

  function nearest(x, y, reach) {
    let best = -1, least = reach;
    V.pricesOf(st.law, st.view).forEach((p, i) => { const hx = stage.xOf(p), d = Math.hypot(hx - x, (stage.at(stage.yours, hx) - y) * 0.6); if (d < least) { least = d; best = i; } });
    return best;
  }
  const local = (e) => { const r = plot.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const gap = () => { const [a, b] = [...st.touches.values()]; return Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])); };

  plot.addEventListener("pointerdown", (e) => {
    if (!st.ready || (e.pointerType === "mouse" && e.button !== 0)) return;
    const [x, y] = local(e), grip = e.target.closest(".vw-h");
    st.touches.set(e.pointerId, [x, y]);
    if (st.touches.size === 2) { st.pinch = { d: gap(), sL: st.view.sL, sR: st.view.sR }; st.drag = { i: -1 }; return; }
    const i = grip ? Number(grip.dataset.h) : nearest(x, y, e.pointerType === "touch" ? 34 : 24), own = Math.max(0, i);
    st.drag = { i: i < 0 ? 1 : i, id: e.pointerId, x, c: st.view.c, from: Math.log(stage.priceAt(x)), moved: false, dx: x - stage.xOf(V.pricesOf(st.law, st.view)[own]), whole: i < 0 || i === 1 };
    try { plot.setPointerCapture(e.pointerId); } catch {}
    root.dataset.drag = String(st.drag.i);
    root.dataset.input = "pointer";
    grips[st.drag.i].focus({ preventScroll: true });
    if (e.pointerType !== "touch") e.preventDefault();
  });
  plot.addEventListener("pointermove", (e) => {
    if (!st.ready) return;
    const [x, y] = local(e), W = stage.layout.W, d = st.drag;
    if (st.touches.has(e.pointerId)) st.touches.set(e.pointerId, [x, y]);
    if (st.pinch && st.touches.size === 2) { const k = gap() / st.pinch.d; move({ ...st.view, sL: st.pinch.sL * k, sR: st.pinch.sR * k }); return; }
    if (d && d.id === e.pointerId) {
      if (!d.moved && Math.abs(x - d.x) < 2) return;
      d.moved = true;
      if (d.whole) move({ ...st.view, c: d.c + Math.log(stage.priceAt(clamp(x, 1, W - 1))) - d.from }); else moveHandle(d.i, stage.priceAt(clamp(x - d.dx, 1, W - 1)));
      return;
    }
    if (e.pointerType === "mouse") look(e.target.closest(".vw-h") ? null : x);
  });
  function look(x) {
    const next = x === null || x < 0 || x > stage.layout.W ? null : stage.priceAt(x);
    if (next === st.hover) return;
    st.hover = next;
    if (raf === 0 && st.ready) paint();
  }
  function release(e) {
    const d = st.drag;
    st.touches.delete(e.pointerId);
    if (st.pinch && st.touches.size < 2) { st.pinch = null; st.drag = null; }
    if (st.drag && st.drag.id === e.pointerId) st.drag = null;
    if (st.drag) return;
    delete root.dataset.drag;
    if (!st.ready) return;
    if (d && !d.moved && d.i >= 0 && e.type === "pointerup" && e.pointerType === "touch") look(st.hover === null ? local(e)[0] : null); else if (d && e.pointerType === "touch") look(null);
    fitAxis(false);
    touch(true);
  }
  plot.addEventListener("pointerup", release);
  plot.addEventListener("pointercancel", release);
  plot.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") look(null); });
  let wheel = 0;
  plot.addEventListener("wheel", (e) => {
    const doc = document.scrollingElement;
    if (!st.ready || (!e.ctrlKey && doc && doc.scrollHeight > innerHeight + 4)) return;
    e.preventDefault();
    widen(Math.exp(clamp(e.deltaY, -60, 60) * 0.0022));
    clearTimeout(wheel);
    wheel = setTimeout(() => { fitAxis(false); touch(true); }, 160);
  }, { passive: false });
  plot.addEventListener("keydown", (e) => {
    const grip = e.target.closest(".vw-h");
    if (!grip || !st.ready || e.altKey || e.ctrlKey || e.metaKey) return;
    const i = Number(grip.dataset.h), k = e.shiftKey ? 5 : 1, dir = { ArrowRight: k, ArrowUp: k, ArrowLeft: -k, ArrowDown: -k, PageUp: 10, PageDown: -10 }[e.key];
    if (dir) moveHandle(i, V.pricesOf(st.law, st.view)[i] * Math.exp(dir * 0.02 * st.law.sd));
    else if (e.key === "Home") moveHandle(i, st.market[i]);
    else if (e.key === "+" || e.key === "=") widen(1.04);
    else if (e.key === "-" || e.key === "_") widen(1 / 1.04);
    else return;
    e.preventDefault();
    fitAxis(false);
  });

  addEventListener("keydown", () => { delete root.dataset.input; }, { capture: true, passive: true });

  $("vwPresets").addEventListener("click", (e) => { const b = e.target.closest("button[data-p]"); if (b) preset(b.dataset.p); });
  $("vwExps").addEventListener("click", (e) => { const b = e.target.closest("button[data-e]"); if (b) pickExpiry([...b.parentNode.children].indexOf(b)); });
  $("vwExps").addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...$("vwExps").children], at = all.indexOf(e.target);
    if (!step || at < 0) return;
    e.preventDefault();
    const to = (at + step + all.length) % all.length;
    all[to].focus();
    pickExpiry(to);
  });
  $("vwOthers").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-i]");
    if (!b) return;
    st.pick = Number(b.dataset.i);
    goals(); paintCard(); wake();
    const first = $("vwOthers").querySelector("button"), c = card();
    if (first) first.focus({ preventScroll: true });
    UI.announce(c.name + ", fit " + F.pct(c.fit, 0));
  });
  $("vwStrip").addEventListener("click", () => $("vwCard").scrollIntoView({ block: "start", behavior: UI.reduced() ? "auto" : "smooth" }));

  $("vwFind").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = $("vwName").value.trim().toUpperCase();
    if (!K.TICKER.test(t)) { UI.announce("That is not a symbol."); return; }
    $("vwName").blur();
    if (t !== st.t || !st.ready) { st.user = false; delete root.dataset.user; openName(t, { push: true }); }
  });
  let named = false;
  $("vwName").addEventListener("focus", async () => {
    $("vwName").select();
    if (named) return;
    named = true;
    const r = await get("/api/flows/universe?cols=t").catch(() => null), list = (r && r.ok && r.body && r.body.t) || [];
    $("vwNames").replaceChildren(...[...FUNDS, ...list.filter((t) => !FUNDS.includes(t))].map((t) => h("option", { value: t }, (UI.asset && UI.asset.name(t)) || t)));
  });
  $("vwName").addEventListener("change", () => { const t = $("vwName").value.trim().toUpperCase(); if (named && t !== st.t && [...$("vwNames").children].some((o) => o.value === t)) $("vwFind").requestSubmit(); });

  $("vwShare").addEventListener("click", async () => {
    if (!st.ready) return;
    mine();
    history.replaceState(null, "", location.pathname + address());
    const b = $("vwShare"), done = (word) => { put(b, word); UI.announce(word); setTimeout(() => put(b, "Copy link"), 1600); };
    try { await navigator.clipboard.writeText(location.href); done("Copied"); } catch { done("Copy failed"); }
  });
  $("vwTable").addEventListener("click", () => {
    if (!st.ready) return;
    C.table($("vwRows"), ...outcomes(13));
    $("vwDialog").showModal();
  });

  function size() {
    stage.resize({ head: $("vwTop").offsetHeight, foot: $("vwEnd").offsetHeight });
    st.fresh = true;
    if (st.axis) stage.range(st.axis[0], st.axis[1]);
    if (st.ready && st.out) { goals(); last = 0; wake(); }
  }
  const watch = new ResizeObserver(size);
  for (const el of [plot, $("vwTop"), $("vwEnd")]) watch.observe(el);
  const redraw = () => { stage.repaint(); wake(); };
  if (document.fonts) { document.fonts.ready.then(redraw); document.fonts.addEventListener("loadingdone", redraw); }
  for (const media of ["(forced-colors: active)", "(prefers-contrast: more)"]) matchMedia(media).addEventListener("change", redraw);
  addEventListener("popstate", () => { const a = K.readAddress(location.search); st.user = !!a.p; if (a.t) openName(a.t, a); });

  async function begin() {
    size();
    if (UI.asset) UI.asset.load();
    const a = K.readAddress(location.search), kept = root.dataset.t;
    if (a.p) mine();
    if (a.t) { openName(a.t, a); return; }
    if (kept && K.TICKER.test(kept)) { openName(kept); return; }
    const [ideas, long, short] = await Promise.all(["/api/flows/ideas", "/api/flows/board?side=long", "/api/flows/board?side=short"].map((p) => get(p).then((r) => (r.ok ? r.body : null)).catch(() => null)));
    openName(K.strongestOf(ideas, [long, short]) || "SPY");
  }

  const state = () => ({ t: st.t, ready: st.ready, sketch: st.sketch, why: st.why, preset: st.preset, user: st.user, view: st.view && { ...st.view }, prices: st.ready ? V.pricesOf(st.law, st.view) : null, market: st.market, cards: (st.out && st.out.cards) || [], kl: st.out ? st.out.kl : null, pick: st.pick, expiry: st.at >= 0 ? st.list[st.at].expiry : null, slow: st.slow, axis: st.axis, hover: st.hover, busy: raf !== 0, rest: rested });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { view: Object.freeze({ state, stage }) }));
  begin();
})();
