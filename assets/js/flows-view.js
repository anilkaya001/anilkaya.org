(() => {
  "use strict";
  const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/, DAY = /^\d{4}-\d{2}-\d{2}$/;
  const FUNDS = Object.freeze(["SPY", "QQQ", "IWM", "GLD", "SLV", "GDX"]);

  function readAddress(search) {
    const q = new URLSearchParams(search || ""), t = String(q.get("t") || "").trim().toUpperCase(), e = String(q.get("e") || "");
    const p = String(q.get("p") || "").split(",").map((v) => (v.trim() === "" ? NaN : Number(v)));
    return { t: TICKER.test(t) ? t : null, e: DAY.test(e) ? e : null, p: p.length === 3 && p.every((v) => v > 0 && Number.isFinite(v)) && p[0] < p[1] && p[1] < p[2] ? p : null };
  }
  const cents = (p) => (Math.round(p * 100) / 100).toString();
  function writeAddress({ t, e = null, p = null }) {
    const q = ["t=" + encodeURIComponent(t)];
    if (e) q.push("e=" + e);
    if (p) q.push("p=" + p.map(cents).join(","));
    return "?" + q.join("&");
  }
  function openingOf(rows, monthly) {
    let best = -1, least = Infinity;
    rows.forEach((r, i) => { const d = Math.abs(r.days - 30) - (monthly(r.expiry) ? 9 : 0) + (r.days < 5 ? 40 : 0); if (d < least) { least = d; best = i; } });
    return best;
  }
  function strongestOf(ideas, boards) {
    const cnv = new Map();
    for (const b of boards) for (const r of (b && b.rows) || []) if (r && r.t) cnv.set(r.t, Math.max(cnv.get(r.t) || 0, Number(r.cnv) || 0));
    const rows = ((ideas && ideas.rows) || []).filter((r) => r && TICKER.test(String(r.t)));
    rows.sort((a, b) => (b.grade || 0) - (a.grade || 0) || (cnv.get(b.t) || 0) - (cnv.get(a.t) || 0) || (a.t < b.t ? -1 : 1));
    return rows.length ? rows[0].t : null;
  }
  const blend = (a, b, k) => ({ c: a.c + (b.c - a.c) * k, sL: Math.exp(Math.log(a.sL) + (Math.log(b.sL) - Math.log(a.sL)) * k), sR: Math.exp(Math.log(a.sR) + (Math.log(b.sR) - Math.log(a.sR)) * k) });
  const glide = (k) => 1 - Math.pow(1 - k, 3) * (1 + 1.6 * k * (1 - k));
  function labHref(t, expiry, legs) {
    return "/flows/strategy/?t=" + encodeURIComponent(t) + "&s=custom&expiry=" + expiry + "&basis=natural&legs=" + legs.map((l) => encodeURIComponent(l.sym) + "@" + l.qty).join(",");
  }

  const pure = { readAddress, writeAddress, openingOf, strongestOf, blend, glide, labHref };
  if (typeof document === "undefined") { globalThis.__FlowsViewTest = pure; return; }

  const UI = window.FlowsUI, V = window.FlowsQuant && window.FlowsQuant.view, $ = (id) => document.getElementById(id), root = $("vwMain");
  if (!UI || !UI.viewStage || !V || !root) return;
  const { F, h, s, clamp } = UI, DASH = UI.DASH, MINUS = UI.MINUS;
  const usd = (v, signed) => F.unit("money", v, { signed: !!signed });
  const canvas = $("vwCanvas"), plot = $("vwPlot"), stage = UI.viewStage.create(plot, canvas);
  const grips = [...plot.querySelectorAll(".vw-h")], names = ["10%", "middle", "90%"];
  const st = {
    t: null, card: null, list: [], at: -1, law: null, search: null, sketch: false, quotes: null, base: null, view: null, preset: null, asked: 0,
    out: null, pick: 0, tween: null, drag: null, touches: new Map(), pinch: null, dirty: false, deep: false, hover: null, seen: false,
    axis: null, tall: null, scale: null, shown: 0, ideal: 0, slow: 0, crossed: [0, 0, 0], ready: false, user: false,
  };

  const get = async (path) => {
    const r = await fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { ok: r.ok, status: r.status, body };
  };
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };

  function curves(card, now) {
    const e = card && card.engine, out = [];
    for (const row of (e && Array.isArray(e.expiries) && e.expiries) || []) {
      const close = V.closeUtcMs(row.expiry);
      if (!DAY.test(String(row.expiry)) || !(close > now) || !V.smileGate(row.smile).sound || V.lawFault(V.sliceFromSummary(row), row.smile.kq) !== null) continue;
      out.push({ row, expiry: row.expiry, days: Math.max(0, Math.round((close - now) / 864e5)) });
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
      h("div", { class: "vw-acts" }, retry ? h("button", { type: "button", class: "vw-btn", onclick: retry }, "Retry") : null,
        st.t ? h("a", { class: "vw-lab", href: "/flows/strategy/?view=lab&t=" + encodeURIComponent(st.t) }, "Open the lab") : null)));
    blank(lead);
    UI.announce(word + ". " + lead);
  }

  function blank(why) {
    put($("vwTitle"), DASH);
    put($("vwFit").firstElementChild, DASH);
    put($("vwWhy"), why || "");
    $("vwLegs").replaceChildren(); $("vwFigs").replaceChildren(); $("vwOthers").replaceChildren();
    $("vwLab").hidden = true;
    strip(DASH, why || "", DASH);
  }
  function strip(name, line, fit) {
    const [a, b, c] = $("vwStrip").children;
    put(a, name); put(b, line); put(c, fit);
  }

  async function openName(t, { e = null, p = null, push = false } = {}) {
    const turn = ++st.asked;
    st.t = t;
    root.dataset.state = "loading";
    $("vwCard").setAttribute("aria-busy", "true");
    $("vwName").value = t;
    $("vwLogo").replaceChildren(UI.asset ? UI.asset.mark(t, { size: 24 }) : UI.glyph("search"));
    $("vwToLab").href = "/flows/strategy/?view=lab&t=" + encodeURIComponent(t);
    let r;
    const early = e ? get("/api/flows/quotes?t=" + encodeURIComponent(t) + "&exp=" + e).catch(() => null) : null;
    try { r = await get("/api/flows/card?t=" + encodeURIComponent(t)); } catch { r = null; }
    if (turn !== st.asked) return;
    const again = () => openName(t, { e, p, push });
    if (!r || !r.ok) { fail("Unavailable", r && r.status === 401 ? "Sign in again to read " + t + "." : "The card of " + t + " could not be read.", again); return; }
    const off = $("vwOff");
    if (off) off.remove();
    st.card = r.body;
    if (!r.body || !r.body.engine) { put($("vwPx"), ""); $("vwExps").replaceChildren(); fail("No curve for " + t, "Flows keeps fitted curves for the names it reads each night.", null); return; }
    st.list = curves(r.body, Date.now());
    if (!st.list.length) { $("vwExps").replaceChildren(); fail("No sound curve for " + t, "None of its expiries passed the curve checks.", null); return; }
    document.cookie = "fx_name=" + t + ";path=/flows;max-age=31536000;samesite=lax";
    const asked = e ? st.list.findIndex((x) => x.expiry === e) : -1, at = asked >= 0 ? asked : openingOf(st.list, V.isMonthly);
    chips();
    await openExpiry(at, { p: asked >= 0 ? p : null, turn, quotes: asked >= 0 ? early : null });
    if (turn === st.asked && push) history.pushState(null, "", writeAddress({ t, e: st.list[st.at].expiry }));
  }

  async function openExpiry(i, { p = null, turn = ++st.asked, quotes = null, keep = null } = {}) {
    const x = st.list[i], e = st.card.engine, law = V.marketLaw(V.sliceFromSummary(x.row), x.row.smile.kq);
    if (!law.ok) { fail("No sound curve for " + F.day(x.expiry), "Its density does not add up to one.", null); return; }
    let q = null;
    try { q = await (quotes || get("/api/flows/quotes?t=" + encodeURIComponent(st.t) + "&exp=" + x.expiry)); } catch { q = null; }
    if (turn !== st.asked) return;
    const body = q && q.ok ? q.body : null, held = !!body && body.status === "ok" && body.sessionDate === st.card.sessionDate;
    let strikes = held ? V.quoteStrikes(law, body.rows.map(([K, type, bid, ask]) => ({ K, type, bid, ask, sym: V.optionSymbol(st.t, x.expiry, type, K) }))) : [];
    st.sketch = strikes.length < V.VIEW.STRIKES_MIN;
    if (st.sketch) strikes = V.sketchStrikes(law).map((k) => { for (const type of ["C", "P"]) if (k[type]) k[type].sym = V.optionSymbol(st.t, x.expiry, type, k.K); return k; });
    st.at = i; st.law = law; st.quotes = held ? body : null; st.why = held ? null : !q ? "failed" : !body ? "failed" : body.status === "ok" ? "session" : body.status;
    st.search = V.createSearch(law, strikes);
    st.base = V.marketView(law);
    st.market = V.pricesOf(law, st.base);
    const S = e.spot, bins = S > 0 ? V.lawAtSessions(e.pLaw, { sessions: x.row.sessions, hSessions: x.row.hSessions, forwardOverSpot: law.F / S, S }) : null;
    st.site = V.lawPrices(bins);
    const ev = e.event;
    st.report = ev && DAY.test(String(ev.date)) && ev.date <= x.expiry && ev.jq > 0 && V.presetView(law, "report", { jump: ev.jq }) ? ev : null;
    st.eventDay = ev && DAY.test(String(ev.date)) ? ev.date : null;
    paintHead(); chips(); presetState();
    fitAxis(true);
    const asked = p ? V.solveView(law, p) : null;
    st.view = { ...st.base };
    st.tall = null; st.scale = null; st.out = null; st.pick = 0;
    root.dataset.state = "ok";
    $("vwCard").setAttribute("aria-busy", "false");
    st.ready = true;
    grips.forEach((b) => { b.hidden = false; });
    if (asked) go(asked, null);
    else if (keep) go(V.holdView(law, { c: law.m + keep.shift * law.sd, sL: keep.sL, sR: keep.sR }), keep.preset);
    else preset(st.site ? "site" : "higher", false);
  }

  function presetView(id) {
    if (id === "report") return st.report ? V.presetView(st.law, "report", { jump: st.report.jq }) : null;
    if (id === "site") return st.site ? V.presetView(st.law, "site", { prices: st.site }) : null;
    return V.presetView(st.law, id);
  }
  function preset(id, user = true) {
    const to = st.ready ? presetView(id) : null;
    if (!to) return;
    if (user) st.user = true;
    go(to, id);
  }
  function go(to, id) {
    st.preset = id;
    presetState();
    st.pick = 0;
    if (UI.reduced()) { st.view = to; st.tween = null; fitAxis(true); } else { st.tween = { from: { ...st.view }, to, t0: 0, ms: 620 }; fitAxis(false, to); }
    touch();
  }
  function presetState() {
    const day = st.at >= 0 ? F.day(st.list[st.at].expiry) : "";
    for (const b of $("vwPresets").children) {
      const id = b.dataset.p;
      b.setAttribute("aria-pressed", String(id === st.preset));
      if (id === "report") {
        b.disabled = !st.report;
        b.title = st.report ? "The " + F.day(st.report.date) + " report moves half as much again as options imply" : st.eventDay && st.at >= 0 && st.eventDay > st.list[st.at].expiry ? "The next report, " + F.day(st.eventDay) + ", falls after " + day : "No report is priced before " + day;
      }
      if (id === "site") { b.disabled = !st.site; b.title = st.site ? "The real-world law on this name's card" : "This card carries no real-world law"; }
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
    if (i === st.at || !st.list[i]) return;
    const law = st.law, v = st.view, keep = law && v ? { shift: (v.c - law.m) / law.sd, sL: v.sL, sR: v.sR, preset: st.preset } : null;
    const named = keep && keep.preset ? { preset: keep.preset } : null;
    openExpiry(i, { keep: named ? null : keep }).then(() => {
      if (named && st.ready && presetView(named.preset)) preset(named.preset, false);
      history.pushState(null, "", address());
    });
  }

  function paintHead() {
    const e = st.card.engine, at = e.quotes && e.quotes.at ? e.quotes.at : null;
    $("vwPx").replaceChildren(h("strong", null, F.px(e.spot)), h("span", null, at ? "at " + F.time(at) + ", " + F.day(st.card.sessionDate) : "close of " + F.day(st.card.sessionDate)));
  }

  const drawn = (v) => {
    const law = st.law, x = (u) => law.F * Math.exp(v.c + V.warp(law.at(u) - law.m, v.sL, v.sR, law.bend));
    return [x(0.03), x(0.97)];
  };
  function fitAxis(now, toward = null) {
    const law = st.law;
    if (!st.edge || st.edge.law !== law) st.edge = { law, a: law.F * Math.exp(Math.max(law.lo - 0.1 * law.sd, law.at(0.006))), b: law.F * Math.exp(Math.min(law.hi + 0.35 * law.sd, law.at(0.994))) };
    let { a, b } = st.edge;
    const v = toward || st.view;
    if (v) { const [x, y] = drawn(v); a = Math.min(a, x); b = Math.max(b, y); }
    const pad = (b - a) * 0.015;
    st.goal = [Math.max(0.01, a - pad), b + pad];
    if (now || !st.axis) st.axis = st.goal.slice();
  }

  function touch(deep = false) {
    st.dirty = true; st.deep = deep;
    wake();
  }
  let raf = 0, last = 0, rested = 0;
  function wake() { if (!raf && st.ready) raf = requestAnimationFrame(frame); }

  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    let busy = false;
    if (st.tween) {
      if (!st.tween.t0) st.tween.t0 = now - 8;
      const k = clamp((now - st.tween.t0) / st.tween.ms, 0, 1);
      st.view = blend(st.tween.from, st.tween.to, glide(k));
      if (k >= 1) { st.view = { ...st.tween.to }; st.tween = null; }
      st.dirty = true; busy = true;
    }
    if (st.dirty) { think(); st.dirty = false; busy = true; }
    busy = ease(dt) || busy;
    paint();
    if (busy || st.tween) wake();
    else if (!st.drag && !st.deep) { st.deep = true; st.dirty = true; wake(); }
    else { last = 0; rest(); }
  }

  function think() {
    const t0 = performance.now(), depth = st.deep ? V.VIEW.REST : st.slow > 9 ? { coarse: 8, starts: 2 } : undefined;
    const out = st.search.read(st.view, depth), ms = performance.now() - t0;
    if (!st.deep) st.slow = st.slow ? st.slow * 0.8 + ms * 0.2 : ms;
    const kept = st.out && st.out.cards && st.pick ? st.out.cards[st.pick] : null;
    out.cards = out.best ? [out.best, ...out.others].map((m) => st.search.describe(m, st.view, out.kl)) : [];
    if (kept) st.pick = Math.max(0, out.cards.findIndex((c) => c.name === kept.name));
    st.out = out;
    goals();
    paintCard();
  }

  const lot = 100;
  const pay = (card, S) => card.legs.reduce((v, l) => v + l.qty * (l.type === "C" ? Math.max(S - l.K, 0) : Math.max(l.K - S, 0)), 0) * lot - card.cost;

  function goals() {
    const n = stage.count, S = stage.prices, card = st.out.cards[st.pick] || null, L = stage.layout;
    st.goalPay = new Float64Array(n + 1); st.goalIdeal = new Float64Array(n + 1);
    let hi = 0, lo = 0;
    const law = st.law, ideal = st.out.kl > V.VIEW.SAME_KL ? (S0) => V.ratioAt(law, st.view, Math.log(S0 / law.F)) - 1 : null;
    const unit = card ? card.risk / card.share : 100;
    for (let i = 0; i <= n; i++) {
      st.goalPay[i] = card ? pay(card, S[i]) : 0;
      st.goalIdeal[i] = ideal ? ideal(S[i]) * unit : 0;
      const v = card ? st.goalPay[i] : st.goalIdeal[i];
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    }
    if (!(hi > lo)) { hi = 1; lo = -1; }
    const span = hi - lo;
    hi = Math.max(hi, 0.42 * span); lo = Math.min(lo, -0.24 * span);
    st.want = { hi: hi * 1.08, lo: lo * 1.12 };
    st.wantTall = 0;
    for (const f of [(x) => law.pdf(x), (x) => V.viewPdf(law, st.view, x)]) for (let i = 0; i <= n; i += 2) st.wantTall = Math.max(st.wantTall, f(Math.log(S[i] / law.F)) / S[i]);
    st.L = L;
  }

  function ease(dt) {
    const k = UI.reduced() ? 1 : 1 - Math.exp(-dt / 85), quick = UI.reduced() ? 1 : 1 - Math.exp(-dt / 55), n = stage.count;
    let moving = false;
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    if (!st.drag) for (const i of [0, 1]) {
      const d = st.goal[i] - st.axis[i];
      if (near(d, 0, (st.goal[1] - st.goal[0]) * 2e-4)) st.axis[i] = st.goal[i]; else { st.axis[i] += d * k; moving = true; }
    }
    if (moving || stage.span[0] !== st.axis[0] || stage.span[1] !== st.axis[1]) { stage.range(st.axis[0], st.axis[1]); goals(); }
    if (!st.tall) st.tall = st.wantTall;
    if (near(st.tall, st.wantTall, st.wantTall * 2e-3)) st.tall = st.wantTall; else { st.tall += (st.wantTall - st.tall) * k; moving = true; }
    if (!st.scale) st.scale = { ...st.want };
    for (const e of ["hi", "lo"]) { const span = st.want.hi - st.want.lo; if (near(st.scale[e], st.want[e], span * 2e-3)) st.scale[e] = st.want[e]; else { st.scale[e] += (st.want[e] - st.scale[e]) * quick; moving = true; } }
    const show = st.out && st.out.cards.length ? 1 : 0, soft = st.out && st.out.kl > V.VIEW.SAME_KL ? 1 : 0;
    for (const [key, to] of [["shown", show], ["ideal", soft]]) { if (near(st[key], to, 0.01)) st[key] = to; else { st[key] += (to - st[key]) * quick; moving = true; } }
    const L = stage.layout, h0 = L.payBot - L.payTop, sc = st.scale, y = (v) => clamp(L.payTop + (sc.hi - v) / (sc.hi - sc.lo) * h0, L.payTop - 60, L.payBot + 60);
    if (st.payN !== n) { st.payN = n; st.fresh = true; }
    for (let i = 0; i <= n; i++) {
      const a = y(st.goalPay[i]), b = y(st.goalIdeal[i]);
      if (st.fresh || near(stage.pay[i], a, 0.4)) stage.pay[i] = a; else { stage.pay[i] += (a - stage.pay[i]) * quick; moving = true; }
      if (st.fresh || near(stage.ideal[i], b, 0.4)) stage.ideal[i] = b; else { stage.ideal[i] += (b - stage.ideal[i]) * quick; moving = true; }
    }
    st.fresh = false;
    st.zero = y(0);
    const law = st.law, S = stage.prices, tall = (L.base - L.top) / st.tall;
    for (let i = 0; i <= n; i++) {
      const x = Math.log(S[i] / law.F);
      stage.market[i] = L.base - Math.max(0, law.pdf(x)) / S[i] * tall;
      stage.yours[i] = L.base - Math.max(0, V.viewPdf(law, st.view, x)) / S[i] * tall;
    }
    return moving;
  }

  function marksOf() {
    const e = st.card.engine, lv = e.levels || {}, out = [{ at: e.spot, label: F.px(e.spot), rank: 0, tone: "one", main: true }];
    if (lv.callWall > 0) out.push({ at: lv.callWall, label: "Call wall " + F.strike(lv.callWall), rank: 1, tone: "up" });
    if (lv.putWall > 0) out.push({ at: lv.putWall, label: "Put wall " + F.strike(lv.putWall), rank: 2, tone: "down" });
    out.push({ at: st.law.F, label: "Forward " + F.px(st.law.F), rank: 3, tone: "two" });
    return out;
  }
  const heightAt = (ys, x) => { const L = stage.layout, k = clamp((x - L.x0) / (L.x1 - L.x0) * stage.count, 0, stage.count), i = Math.min(stage.count - 1, Math.floor(k)); return ys[i] + (ys[i + 1] - ys[i]) * (k - i); };

  function paint() {
    const L = stage.layout, card = st.out && st.out.cards[st.pick], prices = V.pricesOf(st.law, st.view), tags = [];
    if (card) {
      const worst = card.worst, atLeft = pay(card, stage.span[0]) <= worst + 1;
      const h0 = L.payBot - L.payTop, y = (v) => L.payTop + (st.scale.hi - v) / (st.scale.hi - st.scale.lo) * h0;
      tags.push({ text: usd(worst, true), y: clamp(y(worst) - 11, L.payTop + 8, L.payBot - 6), right: !atLeft, tone: "down" });
      if (card.best !== null) { const right = pay(card, stage.span[1]) >= card.best - 1; tags.push({ text: usd(card.best, true), y: clamp(y(card.best) - 11, L.payTop + 2, L.payBot), right: right || (atLeft && pay(card, stage.span[0]) < card.best - 1), tone: "up" }); }
    }
    stage.draw({
      marks: marksOf(), tick: (p) => F.strike(Math.round(p * 1000) / 1000), zero: st.zero, shown: st.shown, ideal: st.ideal, say: (b) => F.px(b),
      evens: card ? card.breakevens : [], legs: card ? card.legs : [], tags, hover: st.drag ? null : st.hover,
    });
    grips.forEach((b, i) => {
      const x = clamp(stage.xOf(prices[i]), L.x0 - 2, L.x1 + 2), y = clamp(heightAt(stage.yours, x), 6, L.base);
      b.style.transform = `translate(${Math.round(x * 10) / 10}px, ${Math.round(y * 10) / 10}px)`;
      put(b.lastElementChild, F.px(prices[i]));
      b.dataset.side = x < L.x0 + 34 ? "right" : x > L.x1 - 34 ? "left" : "";
      const span = stage.span;
      b.setAttribute("aria-valuemin", cents(span[0])); b.setAttribute("aria-valuemax", cents(span[1])); b.setAttribute("aria-valuenow", cents(prices[i]));
      b.setAttribute("aria-valuetext", F.px(prices[i]) + ", the market's is " + F.px(st.market[i]));
    });
    const say = $("vwSay").children, words = (p) => F.px(p[0]) + " to " + F.px(p[2]);
    put(say[0].lastElementChild, words(st.market)); put(say[1].lastElementChild, words(prices));
    paintRead();
  }

  function paintRead() {
    const el = $("vwRead");
    if (st.hover === null || st.drag) { if (!el.hidden) el.hidden = true; return; }
    const p = st.hover, x = Math.log(p / st.law.F), card = st.out && st.out.cards[st.pick], v = card ? pay(card, p) : null, L = stage.layout;
    const parts = [h("b", null, F.px(p)), h("span", null, "below: market " + F.pct(st.law.cdf(x), 0) + ", yours " + F.pct(V.viewCdf(st.law, st.view, x), 0))];
    if (v !== null) parts.push(h("span", { "data-tone": v > 0.5 ? "up" : v < -0.5 ? "down" : null }, usd(Math.round(v), true)));
    el.replaceChildren(...parts);
    el.hidden = false;
    const w = el.offsetWidth, at = clamp(stage.xOf(p) + 12, L.x0, L.x1 - w);
    el.style.transform = `translate(${Math.round(at + w > L.x1 - 1 && stage.xOf(p) - w - 12 > L.x0 ? stage.xOf(p) - w - 12 : at)}px, 0)`;
  }

  const WHY = { same: "Your view is the market's. Move the curve.", costs: "After costs, nothing listed gains on this view.", strikes: "Too few strikes are quoted at this expiry." };
  const legWords = (l) => (l.qty > 0 ? "+" : MINUS) + Math.abs(l.qty) + " " + (l.type === "C" ? "call " : "put ") + F.strike(l.K);

  function spark(card) {
    const [a, b] = stage.span, W = 84, H = 30, xs = [a, ...card.legs.map((l) => l.K), ...card.breakevens, b].filter((x) => x >= a && x <= b).sort((x, y) => x - y), ys = xs.map((x) => pay(card, x));
    const hi = Math.max(...ys, 0), lo = Math.min(...ys, 0), y = (v) => 2 + (hi - v) / (hi - lo || 1) * (H - 4), x = (p) => (p - a) / (b - a) * W;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "vw-spark", "aria-hidden": "true" });
    s("path", { d: `M0 ${y(0).toFixed(1)}H${W}`, class: "vw-spark-0" }, svg);
    s("path", { d: "M" + xs.map((p, i) => x(p).toFixed(1) + " " + y(ys[i]).toFixed(1)).join("L"), class: "vw-spark-1" }, svg);
    return svg;
  }

  function figure(label, value, tone, note) {
    return h("div", tone ? { "data-tone": tone } : null, h("dt", null, label), h("dd", null, value, note ? h("small", null, note) : null));
  }

  function paintCard() {
    const out = st.out, card = out.cards[st.pick];
    if (!card) { blank(WHY[out.why] || ""); return; }
    const fit = F.pct(card.fit, 0), cost = usd(Math.abs(card.cost)), debit = card.cost >= 0;
    put($("vwTitle"), card.name);
    put($("vwFit").firstElementChild, fit);
    put($("vwWhy"), "");
    strip(card.name, (debit ? "Costs " : "Pays ") + cost, fit + " fit");
    const legs = $("vwLegs"), key = card.legs.map((l) => l.qty + l.type + l.K + l.bid + l.ask).join("|");
    if (legs.dataset.key !== key) {
      legs.dataset.key = key;
      legs.replaceChildren(...card.legs.map((l) => h("li", { "data-side": l.qty > 0 ? "buy" : "sell" }, h("i", { "aria-hidden": "true" }), h("b", null, legWords(l)), h("span", null, F.px(l.qty > 0 ? l.ask : l.bid)))));
    }
    const be = card.breakevens, cap = V.VIEW.SHARE_CAP;
    $("vwFigs").replaceChildren(
      figure(debit ? "Debit" : "Credit", cost),
      figure("Worst loss", usd(Math.abs(card.worst)), "down"),
      figure("Best gain", card.best === null ? "No cap" : usd(card.best), "up"),
      figure(be.length > 1 ? "Breakevens" : "Breakeven", be.length ? be.map((b) => F.px(b)).join(" and ") : DASH),
      figure("Chance of profit", F.pct(card.chance.view, 0), null, "market " + F.pct(card.chance.market, 0)),
      figure("Best share at risk", F.pct(Math.min(card.share, cap), 0), null, card.share > cap ? "capped" : "of wealth"),
    );
    const rest = out.cards.map((c, i) => [c, i]).filter(([, i]) => i !== st.pick), box = $("vwOthers");
    const okey = rest.map(([c]) => c.name + c.legs.map((l) => l.qty + l.type + l.K).join("") + F.pct(c.fit, 0)).join("|") + stage.span.map((v) => v.toFixed(1)).join();
    if (box.dataset.key !== okey || box.childElementCount === 0) {
      box.dataset.key = okey;
      box.replaceChildren(...(rest.length ? [h("h3", null, "Also near"), ...rest.map(([c, i]) => h("button", { type: "button", class: "vw-other", "data-i": String(i) }, spark(c), h("span", null, h("b", null, c.name), h("small", null, c.legs.map(legWords).join(", "))), h("strong", null, F.pct(c.fit, 0))))] : []));
    }
    const lab = $("vwLab");
    lab.hidden = false;
    lab.href = labHref(st.t, st.list[st.at].expiry, card.legs);
  }

  function paintAt() {
    const el = $("vwAt"), day = F.day(st.card.sessionDate);
    if (st.quotes) { put(el, "At the stored quotes, " + F.time(st.quotes.generatedAt) + ", " + day + "."); return; }
    const why = { absent: "No quotes are stored for " + st.t + ".", session: "The stored quotes are of another session.", none: "No quotes are stored for this expiry.", failed: "The stored quotes could not be read." }[st.why] || "The stored quotes cannot be used.";
    put(el, why + " Priced on the curve itself, on round strikes. The lab has listed quotes.");
  }

  const address = () => writeAddress({ t: st.t, e: st.list[st.at].expiry, p: st.preset && !st.user ? null : V.pricesOf(st.law, st.view) });
  function rest() {
    const out = st.out, card = out && out.cards[st.pick], p = V.pricesOf(st.law, st.view), m = st.market;
    const words = "Market-implied: eight in ten outcomes from " + F.px(m[0]) + " to " + F.px(m[2]) + ". Your view: " + F.px(p[0]) + " to " + F.px(p[2]) + ". " +
      (card ? "Nearest structure: " + card.name + ", " + card.legs.map(legWords).join(", ") + ", fit " + F.pct(card.fit, 0) + "." : WHY[out && out.why] || "");
    canvas.setAttribute("aria-label", words);
    paintAt();
    const next = location.pathname + address();
    if (next !== location.pathname + location.search) history.replaceState(null, "", next);
    root.dataset.rest = String(++rested);
    if (st.user) UI.announce(card ? card.name + ", " + card.legs.map(legWords).join(", ") + ", fit " + F.pct(card.fit, 0) : WHY[out && out.why] || "");
  }

  function move(view) {
    st.user = true; st.preset = null; st.tween = null; st.pick = 0;
    st.view = V.holdView(st.law, view);
    presetState();
    const p = V.pricesOf(st.law, st.view);
    p.forEach((x, i) => {
      const side = Math.sign(Math.round((Math.log(x / st.market[i]) / st.law.sd) * 500));
      if (st.crossed[i] && side && side !== st.crossed[i] && navigator.vibrate) { try { navigator.vibrate(6); } catch {} }
      if (side) st.crossed[i] = side;
    });
    touch();
  }
  function moveHandle(i, price) {
    const p = V.pricesOf(st.law, st.view);
    if (i === 1) { move({ ...st.view, c: Math.log(price / st.law.F) }); return; }
    p[i] = i === 0 ? Math.min(price, p[1] * 0.9999) : Math.max(price, p[1] * 1.0001);
    const next = V.solveView(st.law, p, i === 0 ? 1 : -1);
    if (next) move(next);
  }
  const widen = (k) => move({ ...st.view, sL: st.view.sL * k, sR: st.view.sR * k });

  function nearest(x, y, reach) {
    let best = -1, least = reach;
    const p = V.pricesOf(st.law, st.view);
    p.forEach((q, i) => { const hx = stage.xOf(q), hy = heightAt(stage.yours, hx), d = Math.hypot(hx - x, (hy - y) * 0.6); if (d < least) { least = d; best = i; } });
    return best;
  }
  const local = (e) => { const r = plot.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  plot.addEventListener("pointerdown", (e) => {
    if (!st.ready || (e.pointerType === "mouse" && e.button !== 0)) return;
    const [x, y] = local(e), grip = e.target.closest(".vw-h");
    st.touches.set(e.pointerId, [x, y]);
    if (st.touches.size === 2) { const [a, b] = [...st.touches.values()]; st.pinch = { d: Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])), sL: st.view.sL, sR: st.view.sR }; st.drag = { i: -1 }; return; }
    const i = grip ? Number(grip.dataset.h) : nearest(x, y, e.pointerType === "touch" ? 34 : 24);
    st.drag = { i: i < 0 ? 1 : i, id: e.pointerId, x, c: st.view.c, from: Math.log(stage.priceAt(x)), moved: false, dx: i >= 0 ? x - stage.xOf(V.pricesOf(st.law, st.view)[i]) : 0, whole: i < 0 || i === 1 };
    try { plot.setPointerCapture(e.pointerId); } catch {}
    root.dataset.drag = String(st.drag.i);
    if (grip) grip.focus({ preventScroll: true }); else grips[st.drag.i].focus({ preventScroll: true });
    if (e.pointerType !== "touch") e.preventDefault();
  });
  plot.addEventListener("pointermove", (e) => {
    if (!st.ready) return;
    const [x, y] = local(e), L = stage.layout;
    if (st.touches.has(e.pointerId)) st.touches.set(e.pointerId, [x, y]);
    if (st.pinch && st.touches.size === 2) {
      const [a, b] = [...st.touches.values()], k = Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])) / st.pinch.d;
      move({ ...st.view, sL: st.pinch.sL * k, sR: st.pinch.sR * k });
      return;
    }
    const d = st.drag;
    if (d && d.id === e.pointerId) {
      if (!d.moved && Math.abs(x - d.x) < 2) return;
      d.moved = true;
      const at = clamp(x, L.x0, L.x1);
      if (d.whole) move({ ...st.view, c: d.c + Math.log(stage.priceAt(at)) - d.from }); else moveHandle(d.i, stage.priceAt(clamp(x - d.dx, L.x0, L.x1)));
      return;
    }
    if (e.pointerType === "mouse") { st.hover = x >= L.x0 && x <= L.x1 && !e.target.closest(".vw-h") ? stage.priceAt(x) : null; paint(); }
  });
  const release = (e) => {
    st.touches.delete(e.pointerId);
    if (st.pinch && st.touches.size < 2) { st.pinch = null; st.drag = null; }
    if (st.drag && st.drag.id === e.pointerId) st.drag = null;
    if (!st.drag) { delete root.dataset.drag; if (st.ready) { fitAxis(false); touch(true); } }
  };
  plot.addEventListener("pointerup", release);
  plot.addEventListener("pointercancel", release);
  plot.addEventListener("pointerleave", () => { if (st.hover !== null) { st.hover = null; if (st.ready) paint(); } });
  plot.addEventListener("wheel", (e) => {
    const doc = document.scrollingElement;
    if (!st.ready || (!e.ctrlKey && doc && doc.scrollHeight > innerHeight + 4)) return;
    e.preventDefault();
    widen(Math.exp(clamp(e.deltaY, -60, 60) * 0.0022));
    clearTimeout(st.wheel);
    st.wheel = setTimeout(() => { fitAxis(false); touch(true); }, 160);
  }, { passive: false });

  plot.addEventListener("keydown", (e) => {
    const grip = e.target.closest(".vw-h");
    if (!grip || !st.ready || e.altKey || e.ctrlKey || e.metaKey) return;
    const i = Number(grip.dataset.h), k = e.shiftKey ? 5 : 1, step = 0.02 * st.law.sd;
    const dir = { ArrowRight: k, ArrowUp: k, ArrowLeft: -k, ArrowDown: -k, PageUp: 10, PageDown: -10 }[e.key];
    if (dir) moveHandle(i, V.pricesOf(st.law, st.view)[i] * Math.exp(dir * step));
    else if (e.key === "Home") moveHandle(i, st.market[i]);
    else if (e.key === "+" || e.key === "=") widen(1.04);
    else if (e.key === "-" || e.key === "_") widen(1 / 1.04);
    else return;
    e.preventDefault();
    fitAxis(false);
  });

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
    const first = $("vwOthers").querySelector("button");
    if (first) first.focus({ preventScroll: true });
    UI.announce(st.out.cards[st.pick].name + ", fit " + F.pct(st.out.cards[st.pick].fit, 0));
  });
  $("vwFind").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = $("vwName").value.trim().toUpperCase();
    if (!TICKER.test(t)) { UI.announce("That is not a symbol."); return; }
    $("vwName").blur();
    if (t !== st.t || !st.ready) { st.user = false; openName(t, { push: true }); }
  });
  $("vwName").addEventListener("focus", async () => {
    $("vwName").select();
    if (st.names) return;
    st.names = true;
    const [r] = await Promise.all([get("/api/flows/universe?cols=t").catch(() => null), UI.asset ? UI.asset.load() : null]);
    const list = (r && r.ok && r.body && r.body.t) || [], all = [...FUNDS, ...list.filter((t) => !FUNDS.includes(t))];
    $("vwNames").replaceChildren(...all.map((t) => h("option", { value: t }, (UI.asset && UI.asset.name(t)) || t)));
  });
  $("vwName").addEventListener("change", () => { const t = $("vwName").value.trim().toUpperCase(); if (st.names && t !== st.t && [...$("vwNames").children].some((o) => o.value === t)) $("vwFind").requestSubmit(); });

  $("vwShare").addEventListener("click", async () => {
    st.user = true;
    history.replaceState(null, "", location.pathname + address());
    const b = $("vwShare"), done = (word) => { put(b, word); UI.announce(word); setTimeout(() => put(b, "Copy link"), 1600); };
    try { await navigator.clipboard.writeText(location.href); done("Copied"); } catch { done("Copy failed"); }
  });
  $("vwTable").addEventListener("click", () => {
    if (!st.ready) return;
    const law = st.law, card = st.out && st.out.cards[st.pick], rows = [], [a, b] = stage.span;
    for (let i = 0; i <= 12; i++) {
      const p = a + (b - a) * i / 12, x = Math.log(p / law.F), unit = V.ratioAt(law, st.view, x);
      rows.push(h("tr", null, h("th", { scope: "row" }, F.px(p)), h("td", null, F.pct(law.cdf(x), 0)), h("td", null, F.pct(V.viewCdf(law, st.view, x), 0)), h("td", null, F.px(unit) + "\u00d7"), h("td", null, card ? usd(Math.round(pay(card, p)), true) : DASH)));
    }
    $("vwRows").replaceChildren(h("table", null, h("thead", null, h("tr", null, ["Price", "Market below", "Yours below", "Ideal pays", card ? card.name : "Structure"].map((t) => h("th", { scope: "col" }, t)))), h("tbody", null, rows)));
    $("vwDialog").showModal();
  });

  function size() {
    stage.resize();
    st.fresh = true;
    if (st.axis) stage.range(st.axis[0], st.axis[1]);
    if (st.ready && st.out) { goals(); last = 0; wake(); }
  }
  new ResizeObserver(size).observe(plot);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (st.ready) wake(); });
  for (const q of ["(forced-colors: active)", "(prefers-contrast: more)"]) { const m = matchMedia(q); if (m.addEventListener) m.addEventListener("change", () => { stage.repaint(); if (st.ready) wake(); }); }
  addEventListener("popstate", () => { const a = readAddress(location.search); st.user = !!a.p; if (a.t) openName(a.t, a); });

  async function begin() {
    stage.resize();
    const a = readAddress(location.search);
    st.user = !!a.p;
    if (a.t) { openName(a.t, a); return; }
    const kept = root.dataset.t;
    if (kept && TICKER.test(kept)) { openName(kept); return; }
    const [ideas, long, short] = await Promise.all(["/api/flows/ideas", "/api/flows/board?side=long", "/api/flows/board?side=short"].map((p) => get(p).then((r) => (r.ok ? r.body : null)).catch(() => null)));
    openName(strongestOf(ideas, [long, short]) || "SPY");
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { view: Object.freeze({ state: () => ({ t: st.t, ready: st.ready, sketch: st.sketch, why: st.why || null, preset: st.preset, view: st.view && { ...st.view }, prices: st.ready ? V.pricesOf(st.law, st.view) : null, market: st.market || null, cards: (st.out && st.out.cards) || [], kl: st.out ? st.out.kl : null, pick: st.pick, expiry: st.at >= 0 ? st.list[st.at].expiry : null, slow: st.slow, axis: st.axis, busy: raf !== 0, rest: rested }), stage, pure }) }));
  begin();
})();
