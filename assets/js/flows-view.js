(() => {
  "use strict";
  const UI = window.FlowsUI, V = window.FlowsQuant && window.FlowsQuant.view, $ = (id) => document.getElementById(id), root = $("vwMain");
  if (!UI || !UI.viewKit || !UI.viewStage || !UI.viewCard || !V || !root) return;
  const { F, h, clamp, DASH } = UI, K = UI.viewKit, C = UI.viewCard, P = UI.payoffScene, { put, show } = C;
  const FUNDS = Object.freeze(["SPY", "QQQ", "IWM", "DIA", "GLD", "SLV", "GDX"]);
  const KNOWN = Object.freeze(["SPY", "QQQ", "NVDA", "AAPL", "TSLA", "MSFT", "AMZN", "META"]);
  const HOLD = 0.01, SLOW = 12, CREST = 0.94, BENT = 5e-3;
  const MS = Object.freeze({ RISE: 460, GLIDE: 640, WAIT: 240, SOFT: 85, QUICK: 55, PRICE: 3e5 });
  const canvas = $("vwCanvas"), plot = $("vwPlot"), stage = UI.viewStage.create(plot, canvas), grips = [...plot.querySelectorAll(".vw-h")], books = new Map();
  const st = {
    t: null, opened: 0, card: null, list: [], at: -1, law: null, search: null, quotes: null, why: null, base: null, market: null, site: null, report: null, live: null, priced: 0, dead: null, bent: false,
    view: null, preset: null, asked: 0, out: null, pick: 0, tween: null, drag: null, touches: new Map(), pinch: null, dirty: false, deep: false, hover: null, table: false,
    axis: null, goal: null, edge: null, tall: null, wantTall: 0, scale: null, want: null, shown: 0, ideal: 0, mix: 1, mixAt: 0, old: null, wish: null, slow: 0, crossed: [0, 0, 0], ready: false, user: false, fresh: true, zero: 0, odds: null, split: null, count: 0,
  };

  const get = async (path) => {
    const r = await fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    return { ok: r.ok, status: r.status, body };
  };
  const attr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };
  const q = encodeURIComponent, day = () => F.day(st.list[st.at].expiry);
  const card = () => (st.out && st.out.cards[st.pick]) || null;

  function curves(body, now) {
    const e = body && body.engine, today = Date.parse(F.etDay(now)), out = [];
    for (const row of (e && Array.isArray(e.expiries) && e.expiries) || []) {
      const days = K.DAY.test(String(row.expiry)) ? Math.round((Date.parse(row.expiry) - today) / 864e5) : NaN;
      if (!(days >= 1) || !V.smileGate(row.smile).sound || V.lawFault(V.sliceFromSummary(row), row.smile.kq) !== null) continue;
      out.push({ row, expiry: row.expiry, days });
    }
    return out;
  }

  function note(text) { put($("vwNote"), text || ""); show($("vwNote"), !!text); }
  function clear(t) {
    root.dataset.state = "next";
    st.ready = false; st.at = -1; st.out = null; st.tween = null; st.hover = null; st.live = null;
    $("vwCard").setAttribute("aria-busy", "true");
    $("vwPx").replaceChildren(); $("vwExps").replaceChildren(); put($("vwAt"), ""); put($("vwStageT"), "Price by expiry");
    delete $("vwRows").dataset.key; $("vwRows").replaceChildren(); put($("vwTableN"), "");
    put($("vwSum"), "Reading " + t + ".");
    note(null);
    C.blank();
    grips.forEach((b) => { b.hidden = true; });
    const off = $("vwOff");
    if (off) off.remove();
  }
  function fail(word, lead, retry) {
    clear(st.t || "the name");
    root.dataset.state = "off";
    $("vwCard").setAttribute("aria-busy", "false");
    put($("vwSum"), word + ".");
    const names = retry ? null : h("nav", { class: "vw-names", "aria-label": "Names to draw" }, KNOWN.filter((t) => t !== st.t).map((t) => nameLink({ t, chg: null }))), said = names && h("p", { class: "vw-names-t" });
    $("vwNote").before(h("div", { class: "vw-off", id: "vwOff" }, h("p", null, lead), h("div", { class: "vw-acts" }, retry ? h("button", { type: "button", class: "lx-btn", onclick: retry }, "Retry") : null,
      st.t ? h("a", { class: "lx-btn", href: K.strategyHref(st.t) }, "Open " + st.t + " in Strategy") : null), said, names));
    if (names) roll(names, said);
    UI.announce(word + ". " + lead);
  }
  const nameLink = ({ t, chg }) => h("a", { href: "/flows/draw/?t=" + q(t), tabindex: "-1" }, h("b", null, t), chg === null ? null : h("i", { "data-tone": UI.lux.toneOf(chg) }, F.pct(chg, 2, true)));
  async function roll(box, said) {
    const tall = slim.matches, across = () => getComputedStyle(box).gridTemplateColumns.split(" ").length, stop = (i) => { const all = [...box.children], on = all[clamp(i, 0, all.length - 1)]; all.forEach((a) => { a.tabIndex = a === on ? 0 : -1; }); return on; };
    stop(0);
    box.addEventListener("keydown", (e) => { const at = [...box.children].indexOf(document.activeElement), step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across(), ArrowUp: -across() }[e.key]; if (!step || at < 0) return; e.preventDefault(); stop(at + step).focus(); });
    const r = await get("/api/flows/universe?cols=t,chg,mcap").catch(() => null), all = K.rollOf(r && r.ok ? r.body : null).filter((x) => x.t !== st.t);
    if (!all.length || !box.isConnected) return;
    const on = r.body.sessionDate;
    if (on) put(said, "Largest first, with each name's move on " + F.day(on) + ".");
    const room = tall ? 20 : Math.max(2, Math.floor((innerHeight - box.getBoundingClientRect().top - 16) / 24));
    box.replaceChildren(...all.slice(0, room * across()).map((x) => nameLink(on ? x : { ...x, chg: null })));
    stop(0);
  }

  async function openName(t, { e = null, p = null, s = null, push = false } = {}) {
    const turn = ++st.asked, own = ++st.opened, asks = K.writeAddress({ t, e, p, s });
    if (push && asks !== location.search) history.pushState(null, "", asks);
    if (t !== st.t || !st.ready) { clear(t); root.toggleAttribute("data-bare", !p); }
    st.t = t; st.dead = null; st.bent = false; st.wish = s;
    $("vwName").value = t;
    $("vwLogo").replaceChildren(UI.asset ? UI.asset.mark(t, { size: 20 }) : UI.glyph("search"));
    let r;
    try { r = await get("/api/flows/card?t=" + q(t)); } catch { r = null; }
    if (turn !== st.asked) return;
    if (!r || !r.ok) { fail(t + " could not be read", r && r.status === 401 ? "Sign in again to read it." : "Its card did not answer.", () => openName(t, { e, p, s, push })); return; }
    st.card = r.body;
    if (!r.body || !r.body.engine) { fail("No curve for " + t, "Flows keeps fitted curves for the names it reads each night.", null); return; }
    st.list = curves(r.body, Date.now());
    if (!st.list.length) { fail("No sound curve for " + t, "None of its expiries passed the curve checks.", null); return; }
    document.cookie = "fx_name=" + t + ";path=/flows;max-age=31536000;samesite=lax";
    price(own);
    const asked = e ? st.list.findIndex((x) => x.expiry === e) : -1, at = asked >= 0 ? asked : K.openingOf(st.list, V.isMonthly);
    if (e && asked < 0) st.dead = e;
    openExpiry(at, { p, turn });
  }

  function price(own) {
    st.priced = Date.now();
    get("/api/flows/lk?k=strips").then((s) => { if (own !== st.opened || !s.ok) return; st.live = K.liveOf(s.body, st.t, st.card.sessionDate); paintHead(); wake(); }).catch(() => {});
  }

  function openExpiry(i, { p = null, turn = ++st.asked, keep = null } = {}) {
    const x = st.list[i], e = st.card.engine, law = V.marketLaw(V.sliceFromSummary(x.row), x.row.smile.kq), first = !st.ready;
    if (!law.ok) { fail("No sound curve for " + F.day(x.expiry), "Its density does not add up to one.", null); return; }
    st.old = first ? null : { law: st.law, view: { ...st.view } };
    Object.assign(st, { at: i, law, quotes: null, why: "reading", search: V.createSearch(law, []), base: V.marketView(law), mix: first || UI.reduced() ? 1 : 0, mixAt: 0, out: null, pick: 0, crossed: [0, 0, 0] });
    st.market = V.pricesOf(law, st.base);
    st.site = V.lawPrices(e.spot > 0 ? V.lawAtSessions(e.pLaw, { sessions: x.row.sessions, hSessions: x.row.hSessions, forwardOverSpot: law.F / e.spot, S: e.spot }) : null);
    const ev = e.event && K.DAY.test(String(e.event.date)) ? e.event : null;
    st.event = ev ? ev.date : null;
    st.report = ev && ev.date <= x.expiry && ev.jq > 0 && V.presetView(law, "report", { jump: ev.jq }) ? ev : null;
    const to = chosen(law, keep, p);
    if (to.asked) { mine(); st.bent = V.pricesOf(law, to.view).some((x, j) => Math.abs(x - p[j]) > Math.max(0.006, x * BENT)); }
    st.view = first ? { ...st.base } : to.view;
    $("vwCard").setAttribute("aria-busy", "true");
    if (first) { st.scale = null; st.tall = null; st.split = null; }
    st.count = 0;
    st.ready = true;
    chips(); paintHead(); presets();
    note([st.dead ? (st.dead < F.etDay(Date.now()) ? F.day(st.dead) + " has passed." : "No sound curve for " + F.day(st.dead) + ".") + " Shown for " + day() + "." : "", st.bent ? "The link's prices are past what this page can draw; shown at its limits." : ""].filter(Boolean).join(" "));
    fitAxis(first);
    root.dataset.state = "ok";
    grips.forEach((b) => { b.hidden = false; });
    go(to.view, to.id, first ? MS.WAIT : 0);
    trade(x.expiry, turn);
  }

  function chosen(law, keep, p) {
    const kept = keep && keep.preset && presetView(keep.preset) ? keep.preset : null, asked = !keep && p ? V.solveView(law, p) : null;
    if (keep && (kept || st.user)) return { id: kept, view: kept ? presetView(kept) : V.carryView(st.old.law, law, keep.view) };
    if (asked) return { id: twin(p), view: asked, asked: true };
    const id = st.site ? "site" : "market";
    return { id, view: presetView(id) };
  }

  async function trade(expiry, turn) {
    const key = [st.t, expiry, st.card.sessionDate].join();
    let r = books.get(key);
    if (!r) { try { r = await get("/api/flows/quotes?t=" + q(st.t) + "&exp=" + expiry + "&session=" + st.card.sessionDate); } catch { r = null; } }
    if (turn !== st.asked) return;
    const body = r && r.ok ? r.body : null, held = !!body && body.status === "ok" && body.sessionDate === st.card.sessionDate;
    if (body) books.set(key, r);
    const strikes = held ? V.quoteStrikes(st.law, body.rows.map(([k, type, bid, ask]) => ({ K: k, type, bid, ask, sym: V.optionSymbol(st.t, expiry, type, k) }))) : [];
    st.quotes = held ? body : null;
    st.why = !body ? "failed" : body.status === "ok" ? (held ? null : "session") : body.status;
    st.search = V.createSearch(st.law, strikes.length < V.VIEW.STRIKES_MIN ? [] : strikes);
    st.out = null;
    $("vwCard").setAttribute("aria-busy", "false");
    put($("vwAt"), held ? F.day(body.sessionDate) + " quotes, " + F.time(body.generatedAt) + ", before fees" : "");
    touch(true);
  }

  function presetView(id) {
    if (id === "report") return st.report ? V.presetView(st.law, "report", { jump: st.report.jq }) : null;
    if (id === "site") return st.site ? V.presetView(st.law, "site", { prices: st.site }) : null;
    return id ? V.presetView(st.law, id) : null;
  }
  const twin = (p) => [...$("vwPresets").children].map((b) => b.dataset.p).find((id) => { const v = presetView(id); return v && V.pricesOf(st.law, v).every((x, i) => K.cents(x) === K.cents(p[i])); }) || null;
  function preset(id) {
    const to = st.ready ? presetView(id) : null;
    if (to) { mine(); act(); go(to, id, 0); }
  }
  function mine() { st.user = true; attr(root, "data-user", ""); }
  function act() { st.dead = null; st.bent = false; st.wish = null; note(null); }
  function go(to, id, wait) {
    st.preset = id;
    st.pick = 0;
    presets();
    const still = ["c", "sL", "sR"].every((k) => Math.abs(st.view[k] - to[k]) < 1e-9);
    if (still || UI.reduced()) { st.view = { ...to }; st.tween = null; fitAxis(UI.reduced()); } else { st.tween = { from: { ...st.view }, to, t0: 0, wait }; fitAxis(false, to); }
    touch();
  }
  function presets() {
    const box = $("vwPresets");
    for (const b of box.children) {
      const id = b.dataset.p, on = id === st.preset, can = id === "report" ? !!st.report : id === "site" ? !!st.site : true;
      attr(b, "aria-pressed", String(on));
      if (b.disabled === can) b.disabled = !can;
      if (id === "report") attr(b, "title", st.report ? "The " + F.day(st.report.date) + " reaction moves half as much again as options imply" : st.event ? "The next reaction, " + F.day(st.event) + ", falls after " + day() : "No report is priced before " + day());
      if (id === "site") attr(b, "title", st.site ? "Flows' own model of this name's daily moves" : "This card carries no model of its moves");
      if (on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: b.offsetLeft - box.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: UI.reduced() ? "auto" : "smooth" });
    }
  }

  function chips() {
    const box = $("vwExps"), old = [...box.children];
    if (old.length === st.list.length && old.every((b, i) => b.dataset.e === st.list[i].expiry)) {
      old.forEach((b, i) => { b.setAttribute("aria-checked", String(i === st.at)); b.tabIndex = i === st.at ? 0 : -1; });
    } else {
      const ev = st.card.engine.event, first = ev && K.DAY.test(String(ev.date)) ? st.list.findIndex((x) => x.expiry >= ev.date) : -1;
      box.replaceChildren(...st.list.map((x, i) => h("button", { type: "button", class: "vw-exp vw-cell", role: "radio", "aria-checked": String(i === st.at), tabindex: i === st.at ? "0" : "-1", "data-e": x.expiry, title: i === first ? "The first expiry after the " + F.day(ev.date) + " reaction" : null }, h("b", null, F.day(x.expiry)), h("span", null, (Number.isInteger(x.row.dte) ? x.row.dte : x.days) + "d"), i === first ? h("i", { class: "vw-rep" }) : null)));
    }
    const on = box.children[st.at];
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
    more(box);
  }
  function more(box) {
    const left = box.scrollLeft > 2, right = box.scrollLeft + box.clientWidth < box.scrollWidth - 2;
    attr(box, "data-more", left ? (right ? "both" : "left") : right ? "right" : "");
  }
  function pickExpiry(i) {
    if (i === st.at || !st.list[i] || !st.ready) return;
    act();
    openExpiry(i, { keep: { view: st.tween ? st.tween.to : st.view, preset: st.preset } });
    history.pushState(null, "", address());
  }

  function paintHead() {
    const e = st.card.engine, at = e.quotes && e.quotes.at, l = st.live;
    $("vwPx").replaceChildren(h("strong", null, F.px(l ? l.px : e.spot)), h("span", null, l ? F.day(l.session) + ", " + F.time(l.at) : F.day(st.card.sessionDate) + (at ? ", " + F.time(at) : " close")));
    if (st.at >= 0) put($("vwStageT"), "Price by " + day());
  }

  function drawn(v) {
    const law = st.law, x = (u) => law.F * Math.exp(v.c + V.warp(law.at(u) - law.m, v.sL, v.sR, law.bend));
    return [x(0.02), x(0.98)];
  }
  function fitAxis(now, toward = null) {
    const law = st.law, v = toward || st.view;
    if (!st.edge || st.edge.law !== law) st.edge = { law, a: law.F * Math.exp(Math.max(law.lo - 0.1 * law.half, law.at(0.008))), b: law.F * Math.exp(Math.min(law.hi + 0.35 * law.half, law.at(0.992))) };
    let { a, b } = st.edge;
    if (v) { const [x, y] = drawn(v); a = Math.min(a, x); b = Math.max(b, y); }
    const p = v ? V.pricesOf(law, v) : st.market, low = Math.min(p[0], st.market[0]), high = Math.max(p[2], st.market[2]), wide = high - low;
    a = Math.max(a, low - wide); b = Math.min(b, high + wide);
    const pad = (b - a) * 0.03;
    st.goal = [Math.max(0.01, a - pad), b + pad];
    if (now || !st.axis) st.axis = st.goal.slice();
  }

  const slim = matchMedia("(max-width: 899.98px)");
  let raf = 0, last = 0, rested = 0, turns = 0;
  function wake() { if (!raf && st.ready) raf = requestAnimationFrame(frame); }
  function touch(deep = false) { st.dirty = true; st.deep = deep; wake(); }

  function frame(now) {
    raf = 0;
    if (!st.ready) return;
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
    if (st.dirty || !st.out) { if (st.deep || !st.out || st.slow < SLOW || (turns++ & 1)) { think(); st.dirty = false; } else peaks(); busy = true; }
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
    if (kept) st.pick = Math.max(0, out.cards.findIndex((c) => c.name === kept.name));
    if (st.wish && !st.tween && out.cards.length) { st.pick = Math.max(0, out.cards.findIndex((c) => c.shape === st.wish)); st.wish = null; }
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

  function goals() {
    const n = stage.count, S = stage.prices, c = card(), law = st.law, L = stage.layout;
    st.goalPay = new Float64Array(n + 1); st.goalIdeal = new Float64Array(n + 1);
    const ideal = st.out.kl > V.VIEW.SAME_KL, unit = c ? c.risk / c.share : 1;
    let hi = 0, lo = 0, top = 0, deep = 0;
    for (let i = 0; i <= n; i++) {
      const v = st.goalPay[i] = c ? K.payAt(c, S[i]) : 0;
      if (ideal) { const u = st.goalIdeal[i] = (V.ratioAt(law, st.view, Math.log(S[i] / law.F)) - 1) * unit; top = Math.max(top, u); deep = Math.min(deep, u); }
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    }
    if (!c) { hi = ideal ? clamp(top, 0.5, 3) : 1; lo = -1; }
    const cap = c && c.best === null && lo < 0 ? Math.min(hi, -lo * P.CAP) : hi, roof = Math.max(cap, Math.min(top, 1.35 * cap), 0.3 * -lo), room = Math.max(40, L.payBot - L.payTop), floor = Math.min(lo, Math.max(deep, 2 * lo));
    st.want = { hi: roof * (1 + 14 / room) + (roof - floor) * (16 / room), lo: floor - (roof - floor) * (10 / room) };
    st.big = Math.max(-lo, cap, 1);
    st.dollars = c ? P.ticksOf(st.want.lo, st.want.hi, clamp(Math.floor(room / 44), 2, 5)).filter((v) => v !== 0) : ideal ? P.ticksOf(0, st.want.hi + 1, 3).map((v) => v - 1) : [];
    st.odds = null;
    if (c) {
      const w = c.chance.view, win = K.odds(w), k = parseInt(win, 10), side = P.sides(P.split(K.payPoints(c, S[0], S[n])), S[0], S[n]), whose = st.preset === "site" ? "the model" : "your view", past = c.breakevens.some((b) => Math.log(b / law.F) < law.lo || Math.log(b / law.F) > law.hi);
      st.odds = [{ side, tone: "up", text: win, said: "in profit, " + whose + "; options say " + (past ? "about " : "") + K.odds(c.chance.market) }, { side: side === "left" ? "right" : "left", tone: "down", text: win[0] === ">" || k === 0 || k === 100 ? K.odds(1 - w) : 100 - k + "%", said: "at a loss" }];
    }
    peaks();
  }
  function peaks() {
    const law = st.law, S = stage.prices, L = stage.layout, top = [(x) => law.pdf(x), (x) => V.viewPdf(law, st.view, x)].map((f) => { let v = 0; for (let i = 0; i <= stage.count; i += 2) v = Math.max(v, f(Math.log(S[i] / law.F)) / S[i]); return v; });
    st.wantTall = Math.max(...top);
    if (st.count && st.user) return;
    let crest = 0;
    const [a, b] = st.goal, full = K.layout(L.W, L.H);
    for (let i = 0; i <= 80; i++) { const S = a + (b - a) * i / 80; crest = Math.max(crest, law.pdf(Math.log(S / law.F)) / S); }
    st.count = K.countFor((full.base - full.top) * L.W / (b - a) / crest);
  }

  function ease(dt) {
    const still = UI.reduced(), soft = still ? 1 : 1 - Math.exp(-dt / MS.SOFT), quick = still ? 1 : 1 - Math.exp(-dt / MS.QUICK);
    let moving = false;
    const near = (a, b, tol) => Math.abs(a - b) <= tol;
    if (!st.drag) for (const i of [0, 1]) {
      const d = st.goal[i] - st.axis[i];
      if (near(d, 0, (st.goal[1] - st.goal[0]) * 2e-4)) st.axis[i] = st.goal[i]; else { st.axis[i] += d * soft; moving = true; }
    }
    if (stage.span[0] !== st.axis[0] || stage.span[1] !== st.axis[1]) { stage.range(st.axis[0], st.axis[1]); goals(); }
    if (!st.tall) st.tall = st.wantTall;
    if (near(st.tall, st.wantTall, st.wantTall * 2e-3)) st.tall = st.wantTall; else { st.tall = Math.max(st.tall + (st.wantTall - st.tall) * soft, st.wantTall * CREST); moving = true; }
    if (!st.scale) st.scale = { ...st.want };
    const open = st.out.kl > V.VIEW.SAME_KL ? 1 : 0;
    if (st.split === null || near(st.split, open, 0.004)) st.split = open; else { st.split += (open - st.split) * soft; moving = true; }
    stage.split(st.split);
    const reach = st.want.hi - st.want.lo, n = stage.count;
    for (const e of ["hi", "lo"]) if (near(st.scale[e], st.want[e], reach * 2e-3)) st.scale[e] = st.want[e]; else { st.scale[e] += (st.want[e] - st.scale[e]) * quick; moving = true; }
    for (const [key, to] of [["shown", card() ? 1 : 0], ["ideal", st.out.kl > V.VIEW.SAME_KL ? 1 : 0]]) if (near(st[key], to, 0.01)) st[key] = to; else { st[key] += (to - st[key]) * quick; moving = true; }
    const L = stage.layout, y = levelY;
    for (let i = 0; i <= n; i++) {
      const a = clamp(y(st.goalPay[i]), L.payTop - 90, L.payBot + 90), b = clamp(y(st.goalIdeal[i]), L.payTop - 90, L.payBot + 90);
      if (st.fresh || near(stage.pay[i], a, 0.4)) stage.pay[i] = a; else { stage.pay[i] += (a - stage.pay[i]) * quick; moving = true; }
      if (st.fresh || near(stage.ideal[i], b, 0.4)) stage.ideal[i] = b; else { stage.ideal[i] += (b - stage.ideal[i]) * quick; moving = true; }
    }
    st.fresh = false;
    st.zero = y(0);
    const law = st.law, S = stage.prices, k = (L.base - L.top) / st.tall, m = st.mix, o = m < 1 ? st.old : null;
    for (let i = 0; i <= n; i++) {
      const x = Math.log(S[i] / law.F);
      let a = Math.max(0, law.pdf(x)) * m, b = Math.max(0, V.viewPdf(law, st.view, x)) * m;
      if (o) { const z = Math.log(S[i] / o.law.F); a += Math.max(0, o.law.pdf(z)) * (1 - m); b += Math.max(0, V.viewPdf(o.law, o.view, z)) * (1 - m); }
      stage.market[i] = L.base - a / S[i] * k;
      stage.yours[i] = L.base - b / S[i] * k;
    }
    return moving;
  }
  function levelY(v) { const L = stage.layout, sc = st.scale; return L.payTop + (sc.hi - v) / (sc.hi - sc.lo) * (L.payBot - L.payTop); }

  function flagsOf() {
    const phone = stage.layout.phone, e = st.card.engine, lv = st.card.panels && st.card.panels.levels && st.card.panels.levels.levels, out = [], l = st.live;
    if (l) out.push({ at: l.px, text: "last " + F.px(l.px), now: true, rank: 0, id: "now" });
    out.push(l ? { at: e.spot, text: phone ? "quotes " + F.px(e.spot) : F.px(e.spot) + " at the quotes", soft: true, rank: 1, id: "spot" } : { at: e.spot, text: F.px(e.spot), now: true, rank: 0, id: "spot" });
    for (const [kind, word] of [["call_wall", "Call wall "], ["put_wall", "Put wall "]]) { const w = (Array.isArray(lv) ? lv : []).find((x) => x && x.kind === kind); if (w && w.px > 0) out.push({ at: w.px, text: word + F.strike(w.px), rank: 2, soft: true, id: kind }); }
    return out;
  }
  function tagsOf(c) {
    const [a, b] = stage.span, out = [];
    for (const [value, id] of [[c.best, "best"], [c.worst, "worst"]]) { const at = value === null ? null : K.level(c, value, a, b); if (at) out.push({ text: P.whole(value), value, a: at[0], b: at[1], id, tone: UI.lux.toneOf(value) }); }
    if (c.best === null) { const pts = K.payPoints(c, a, b), top = st.want.hi, i = pts.findIndex((q, k) => k && q[1] >= top && pts[k - 1][1] < top), out1 = i < 0 ? b : pts[i - 1][0] + (top - pts[i - 1][1]) / (pts[i][1] - pts[i - 1][1]) * (pts[i][0] - pts[i - 1][0]); out.push({ text: "no cap", value: Math.min(top, K.payAt(c, out1)), a: out1, b: out1, id: "best", tone: "up", open: true, right: stage.layout.W - stage.xOf(out1) > 70 }); }
    return out;
  }

  const kind = () => (st.preset === "market" ? "market" : st.preset === "site" ? "site" : "mine");
  function words(prices) {
    const d = K.compare(st.market, prices, V.moveOf(st.law, st.view)), parts = K.sentence(kind(), d, day(), slim.matches), el = $("vwSum"), key = parts.map((p) => p[0]).join("");
    if (el.textContent !== key) el.replaceChildren(...parts.map(([t, on]) => (on ? h("b", null, t) : t)));
    return key;
  }

  function paint() {
    const L = stage.layout, c = card(), law = st.law, prices = V.pricesOf(law, st.view), m = st.mix, o = m < 1 ? st.old : null, [lo, hi] = stage.span, room = L.base - L.top, keep = [], labels = [], said = stage.chances(st.odds);
    const flags = flagsOf(), main = flags.find((f) => f.now), wall = main ? stage.xOf(main.at) : null;
    const both = (f, g) => (x) => { const S = stage.priceAt(x); return o ? m * f(Math.log(S / law.F)) + (1 - m) * g(Math.log(S / o.law.F)) : f(Math.log(S / law.F)); };
    grips.forEach((b, i) => {
      const x = clamp(stage.xOf(prices[i]), 6, L.W - 6), y = clamp(stage.at(stage.yours, x), 8, L.base), own = F.px(prices[i]), w = stage.wide(own, "m");
      const mid = { x0: x - w / 2, x1: x + w / 2, y0: y - 24, y1: y - 11 }, east = { x0: x + 8, x1: x + 8 + w, y0: y - 19, y1: y - 6 }, west = { x0: x - 8 - w, x1: x - 8, y0: y - 19, y1: y - 6 }, side = i === 1 ? [["", mid], ["right", east], ["left", west]].map(([id, q]) => [stage.toll(q, wall, said), id]).reduce((a, b) => (b[0] < a[0] ? b : a))[1] : (i === 0) !== (x < w + 12) && !(i === 2 && x > L.W - w - 12) ? "left" : "right";
      b.style.transform = `translate(${x}px, ${y}px)`;
      put(b.lastElementChild, own);
      attr(b, "data-side", side);
      labels.push(side === "" ? mid : side === "left" ? west : east);
      keep.push(side === "" ? mid : side === "left" ? { x0: x - w - 12, x1: x, y0: y - 20, y1: y - 2 } : { x0: x, x1: x + w + 12, y0: y - 20, y1: y - 2 });
      attr(b, "aria-valuemin", K.cents(lo)); attr(b, "aria-valuemax", K.cents(hi)); attr(b, "aria-valuenow", K.cents(prices[i]));
      attr(b, "aria-valuetext", own + ", the market's is " + F.px(st.market[i]));
    });
    stage.draw({
      count: st.count, pitch: Math.sqrt(room * (L.W / (hi - lo)) / (st.count * st.tall)), unit: c ? P.whole : (v) => K.times(v + 1), mine: both((x) => V.viewCdf(law, st.view, x), (x) => V.viewCdf(o.law, o.view, x)), market: both(law.cdf, (x) => o.law.cdf(x)),
      flags, zero: st.zero, shown: st.shown, ideal: st.ideal, own: kind() === "market" && !st.tween && !st.drag ? 0 : 1, idle: kind() === "market" ? "ice" : "white", value: (S) => (c ? K.payAt(c, S) : 0), big: st.big, levelY,
      evens: c ? c.breakevens.map((b) => ({ at: b, up: K.payAt(c, b * 1.0002) > K.payAt(c, b * 0.9998) })) : [], tags: c ? tagsOf(c) : [], dollars: st.dollars, odds: st.odds, hover: st.drag ? null : st.hover, keep, labels,
      quoted: [law.F * Math.exp(law.lo), law.F * Math.exp(law.hi)],
    });
    const box = $("vwSay"), say = box.children, priced = K.reachSaid(st.market, law), asked = K.reachSaid(prices), fit = [L.W, priced.length, asked.length, kind()].join();
    words(prices);
    put(say[0].lastElementChild, priced); put(say[1].lastElementChild, asked); put(say[1].querySelector("em"), kind() === "site" ? "model" : "you");
    show(say[1], kind() !== "market");
    if (box.dataset.fit !== fit) { box.dataset.fit = fit; for (const note of ["eight in ten outcomes", "8 in 10", ""]) { put(say[2], note); if (box.scrollWidth <= box.clientWidth) break; } }
    paintRead();
  }

  function paintRead() {
    const el = $("vwRead"), on = st.hover !== null && !st.drag;
    show(el, on); show($("vwSay"), !on);
    if (!on) return;
    const p = st.hover, x = Math.log(p / st.law.F), c = card(), v = c ? K.payAt(c, p) : null;
    el.replaceChildren(h("b", null, F.px(p)), h("span", null, "below it: options " + K.belowSaid(st.law, x) + (kind() === "market" ? "" : ", " + (kind() === "site" ? "model " : "you ") + K.odds(V.viewCdf(st.law, st.view, x)))), v === null ? "" : h("span", null, "pays ", h("b", { "data-tone": UI.lux.toneOf(v) }, P.whole(v))));
  }

  const WHY = Object.freeze({
    same: { why: "Your view is the market's.", hints: ["Drag the curve to move it.", "Drag an end to widen or lean it.", matchMedia("(pointer: coarse)").matches ? "Pinch to widen both ends." : "Scroll or pinch to widen both ends."] },
    costs: { why: "At these quotes nothing listed gains on this view.", hints: ["Move further from the market.", "Or pick another expiry."] },
    strikes: { why: "Too few strikes are quoted at this expiry.", hints: ["Pick another expiry."] },
  });
  function reason() {
    const why = st.out && st.out.why;
    if (why === "same" && kind() === "market" && !st.user) return { ...WHY.same, why: "" };
    if (why !== "strikes" || st.why === null) return WHY[why] || {};
    if (st.why === "reading") return { why: "Reading the quotes." };
    const again = () => { books.clear(); st.why = "reading"; $("vwCard").setAttribute("aria-busy", "true"); st.out = null; touch(); trade(st.list[st.at].expiry, ++st.asked); };
    return {
      absent: { why: "No quotes are stored for " + st.t + "." }, none: { why: "No quotes are stored for " + day() + ".", hints: ["Pick another expiry."] },
      session: { why: "The stored quotes are of another session." }, unusable: { why: "The stored quotes for " + st.t + " failed their checks." },
    }[st.why] || { why: "The quotes could not be read.", retry: again };
  }
  function implied() {
    const law = st.law, S = st.card.engine.spot, at = (p) => Math.log(p / law.F), below = (p) => K.belowSaid(law, at(p)), above = (p) => K.aboveSaid(law, at(p)), out = [["Two in three outcomes, within", K.middleSaid(law)]];
    for (const f of flagsOf()) if (f.id === "call_wall") out.push(["Above the call wall, " + F.strike(f.at), above(f.at)]); else if (f.id === "put_wall") out.push(["Below the put wall, " + F.strike(f.at), below(f.at)]);
    out.push(["Up 10%, above " + F.px(S * 1.1), above(S * 1.1)], ["Down 10%, below " + F.px(S * 0.9), below(S * 0.9)]);
    return out;
  }
  function outcomes(count) {
    const law = st.law, c = card(), [a, b] = st.goal, ps = K.pricesAt(P.ticksOf, a, b, count, st.card.engine.spot), rows = ps.map((p) => {
      const x = Math.log(p / law.F), v = c ? K.payAt(c, p) : null;
      return [F.strike(p), K.belowSaid(law, x), K.odds(V.viewCdf(law, st.view, x)), F.px(V.ratioAt(law, st.view, x)) + "\u00d7", v === null ? DASH : [P.whole(v), UI.lux.toneOf(v)]];
    });
    if (kind() === "market") return [["Price", "Below", "Above"], rows.map((r, i) => [r[0], r[1], K.aboveSaid(law, Math.log(ps[i] / law.F))])];
    const heads = ["Price", "Options", kind() === "site" ? "Model" : "You", "Ideal"];
    return c ? [[...heads, "Structure"], rows] : [heads, rows.map((r) => r.slice(0, 4))];
  }
  const headed = () => "chance below, and " + (kind() === "market" ? "above" : card() ? "what it pays" : "ideal pay");
  function paintCard() {
    const c = card(), own = kind() === "mine", reading = !c && st.out.why === "strikes" && st.why === "reading";
    if (!reading) root.toggleAttribute("data-bare", !(c && own));
    st.table = $("vwTable").offsetParent !== null;
    if (c) C.paint({ cards: st.out.cards, pick: st.pick, span: st.goal, spot: st.card.engine.spot, href: K.strategyHref(st.t, st.list[st.at].expiry, c.legs), kl: st.out.kl, stakes: own ? st.search.stakes(st.out.rows[st.pick]) : null, own });
    else C.blank({ ...reason(), name: st.out.why === "same" ? "Nothing to trade yet" : DASH, rows: reading ? [] : implied(), href: K.strategyHref(st.t) });
    tables();
  }
  function tables() {
    put($("vwTableN"), headed());
    if (st.table) {
      const tall = slim.matches ? 0 : $("vwRows").clientHeight - 24, [heads, rows] = outcomes(slim.matches ? 9 : clamp(Math.floor(tall / (tall < 112 ? 24 : 28)), 2, 40));
      C.table($("vwRows"), heads, rows);
      $("vwRows").style.setProperty("--row", (slim.matches ? 36 : clamp(Math.floor(tall / Math.max(1, rows.length)), 24, 48)) + "px");
    }
    if (prices && prices.el.open) C.table(prices.body.firstElementChild, ...outcomes(12));
  }

  const address = () => K.writeAddress({ t: st.t, e: st.list[st.at].expiry, p: st.user ? V.pricesOf(st.law, st.tween ? st.tween.to : st.view) : null, s: st.wish || (st.pick && card() ? card().shape : null) });
  function rest() {
    const c = card(), p = V.pricesOf(st.law, st.view), said = words(p), near = c ? c.name + ", " + C.legsSaid(c) + ", fit " + F.pct(c.fit, 0) + "." : reason().why || "";
    canvas.setAttribute("aria-label", "Options price eight in ten outcomes from " + K.reachSaid(st.market, st.law) + ". " + said + " " + F.px(p[0]) + " to " + F.px(p[2]) + ". " + (c ? K.RANKS[st.pick] + ": " : "") + near);
    const next = location.pathname + address();
    if (!st.dead && !st.bent && next !== location.pathname + location.search) history.replaceState(null, "", next);
    root.dataset.rest = String(++rested);
    if (st.user && near) UI.announce(near);
  }

  function move(view) {
    mine(); act();
    st.preset = null; st.tween = null; st.pick = 0;
    st.view = V.holdView(st.law, view);
    presets();
    V.pricesOf(st.law, st.view).forEach((x, i) => {
      const side = Math.sign(Math.round((Math.log(x / st.market[i]) / st.law.half) * 500));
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
    if (st.touches.size === 2) { st.pinch = { d: gap(), view: { ...st.view } }; st.drag = { i: -1 }; return; }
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
    if (st.pinch && st.touches.size === 2) { move(V.widenView(st.law, st.pinch.view, gap() / st.pinch.d)); return; }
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
    if (raf === 0 && st.ready && st.out) paint();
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
  const widen = (k) => move(V.widenView(st.law, st.view, k));
  plot.addEventListener("wheel", (e) => {
    const doc = document.scrollingElement;
    if (!st.ready || (!e.ctrlKey && doc && doc.scrollHeight > innerHeight + 4)) return;
    e.preventDefault();
    widen(Math.exp(clamp(e.deltaY, -60, 60) * 0.0022));
    clearTimeout(wheel);
    wheel = setTimeout(() => { if (st.ready) { fitAxis(false); touch(true); } }, 160);
  }, { passive: false });
  plot.addEventListener("keydown", (e) => {
    const grip = e.target.closest(".vw-h");
    if (!grip || !st.ready || e.altKey || e.ctrlKey || e.metaKey) return;
    const i = Number(grip.dataset.h), k = e.shiftKey ? 5 : 1, dir = { ArrowRight: k, ArrowUp: k, ArrowLeft: -k, ArrowDown: -k, PageUp: 10, PageDown: -10 }[e.key];
    if (dir) moveHandle(i, V.pricesOf(st.law, st.view)[i] * Math.exp(dir * 0.02 * st.law.half));
    else if (e.key === "Home") moveHandle(i, st.market[i]);
    else if (e.key === "+" || e.key === "=") widen(1.04);
    else if (e.key === "-" || e.key === "_") widen(1 / 1.04);
    else return;
    e.preventDefault();
    fitAxis(false);
  });
  addEventListener("keydown", () => { delete root.dataset.input; }, { capture: true, passive: true });

  for (const id of ["vwExps", "vwPresets"]) $(id).addEventListener("scroll", () => more($(id)), { passive: true });
  $("vwPresets").addEventListener("click", (e) => { const b = e.target.closest("button[data-p]"); if (b) preset(b.dataset.p); });
  $("vwExps").addEventListener("click", (e) => { const b = e.target.closest("button[data-e]"); if (b) pickExpiry([...b.parentNode.children].indexOf(b)); });
  $("vwExps").addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...$("vwExps").children], at = all.indexOf(e.target.closest("button"));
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
    const said = location.origin + location.pathname + address(), b = $("vwShare"), done = (word) => { put(b, word); UI.announce(word); setTimeout(() => put(b, "Copy link"), 1600); };
    try { await navigator.clipboard.writeText(said); done("Copied"); } catch { done("Copy failed"); }
  });
  $("vwInfo").addEventListener("click", () => C.about($("vwInfo"), st.count || 1000));
  let prices = null;
  $("vwAll").addEventListener("click", () => {
    if (!st.ready || !st.out) return;
    if (!prices) { prices = UI.lux.sheet({ id: "vwPrices", title: "At each price" }); prices.body.append(h("div", { class: "vw-rows" })); }
    put(prices.meta, st.t + ", " + day() + ": " + headed());
    prices.open($("vwAll"));
    C.table(prices.body.firstElementChild, ...outcomes(12));
  });

  function size() {
    stage.resize();
    st.fresh = true; st.count = 0;
    if (st.axis) stage.range(st.axis[0], st.axis[1]);
    for (const id of ["vwExps", "vwPresets"]) more($(id));
    if (st.ready && st.out) { goals(); paintCard(); ease(0); paint(); last = 0; wake(); }
  }
  new ResizeObserver(size).observe(plot);
  const place = () => { const f = $("vwFacts"); if (slim.matches) $("vwWhy").before(f); else $("vwSum").parentNode.append(f); };
  slim.addEventListener("change", place);
  place();
  const redraw = () => { stage.repaint(); wake(); };
  if (document.fonts) { document.fonts.ready.then(redraw); document.fonts.addEventListener("loadingdone", redraw); }
  for (const media of ["(forced-colors: active)", "(prefers-contrast: more)"]) matchMedia(media).addEventListener("change", redraw);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && st.ready && Date.now() - st.priced > MS.PRICE) price(st.opened); });
  addEventListener("popstate", () => { const a = K.readAddress(location.search); st.user = !!a.p; if (!a.p) delete root.dataset.user; if (a.t) openName(a.t, a); });

  async function begin() {
    size();
    if (UI.asset) UI.asset.load();
    const a = K.readAddress(location.search), kept = root.dataset.t;
    if (!/(?:^|; )fx_name=/.test(document.cookie)) root.dataset.first = "";
    if (a.t) { openName(a.t, a); return; }
    if (kept && K.TICKER.test(kept)) { openName(kept); return; }
    const [ideas, long, short] = await Promise.all(["/api/flows/ideas", "/api/flows/board?side=long", "/api/flows/board?side=short"].map((p) => get(p).then((r) => (r.ok ? r.body : null)).catch(() => null)));
    openName(K.strongestOf(ideas, [long, short]) || "SPY");
  }

  const state = () => ({ t: st.t, ready: st.ready, why: st.why, preset: st.preset, user: st.user, dead: st.dead, live: st.live, view: st.view && { ...st.view }, prices: st.ready ? V.pricesOf(st.law, st.view) : null, market: st.ready ? st.market : null, cards: (st.out && st.out.cards) || [], kl: st.out ? st.out.kl : null, pick: st.pick, expiry: st.at >= 0 && st.list[st.at] ? st.list[st.at].expiry : null, slow: st.slow, axis: st.axis, scale: st.scale, hover: st.hover, busy: raf !== 0, rest: rested });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { view: Object.freeze({ state, stage }) }));
  begin();
})();
