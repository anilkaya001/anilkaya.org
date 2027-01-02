(() => {
  "use strict";
  const UI = window.FlowsUI, host = document.getElementById("bk");
  const K = UI && UI.bookKit, need = UI && [UI.lux, UI.luxTable, UI.bookStore, UI.bookField, UI.bookList, UI.bookEntry, UI.bookSheets];
  if (!K || !host || need.some((x) => !x)) return;
  const { h, F, DASH, glyph } = UI, L = UI.lux, store = UI.bookStore, $ = (id) => document.getElementById(id);
  const MONTH = 21, HORIZONS = [[5, "Week"], [10, "2 weeks", "2 wk"], [MONTH, "Month"]], SHORT = { history: "History", options: "Options" }, MEASURES = ["history", "options"], SHOCKS = [["down", "\u221220%"], ["none", "0"], ["up", "+20%"], ["moves", "With price"]];
  const MARK_MS = 1000, SOON_MS = 8000, AGAIN_MS = 60000, DRIFT = 0.2, LAG_MS = 60000, WAKE_MOST = 3600000, RETRY = "Try again";
  const known = (v) => typeof v === "number" && Number.isFinite(v);
  const tone = (v) => (known(v) && Math.abs(v) >= 0.5 ? L.toneOf(v) : null);

  const narrow = matchMedia("(max-width: 899px)");
  const V = { measure: "history", horizon: MONTH, driver: null, shock: "none", view: "figures" };
  const C = { mode: "loading", positions: [], of: [], pack: null, prices: {}, times: {}, at: null, quotes: new Map(), sheet: null, grid: null, field: null, last: false, more: {}, ran: null, trial: null, shape: null, why: null };
  let run = 0, unread = [];

  const packs = { all: null, names: new Set(), absent: new Map(), flight: Promise.resolve() };
  const byName = () => new Map((packs.all ? packs.all.names : []).map((n) => [n.t, n]));
  const listed = (t) => { if (!packs.names.has(t)) return undefined; const n = byName().get(t); return n ? [...n.ex.map((e) => e[0]), ...n.xt.map((e) => e[0])] : packs.absent.get(t) === "cover" ? null : []; };
  const asOf = () => F.etDay(Date.now());
  const names = () => { const A = UI.asset; return A && A.status() === "ok" ? { has: (t) => A.name(t) !== null } : null; };

  async function asks(what, t) {
    const res = await fetch("/api/flows/book/" + what, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ t }), signal: AbortSignal.timeout?.(20000) });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }
  const post = (list) => asks("pack", list);
  function quotesOf(t) {
    if (C.quotes.has(t)) return C.quotes.get(t);
    C.quotes.set(t, null);
    asks("quotes", t).then((got) => { C.quotes.set(t, got); paintList(); }, () => { setTimeout(() => { if (C.quotes.get(t) === null) C.quotes.delete(t); }, AGAIN_MS); });
    return null;
  }
  function keep(pack, list) {
    const at = byName();
    for (const n of pack.names) at.set(n.t, n);
    const same = packs.all && packs.all.session === pack.session && packs.all.dates.join() === pack.dates.join();
    packs.all = same ? { ...pack, names: [...at.values()], logos: { ...packs.all.logos, ...pack.logos } } : pack;
    if (!same) { packs.names = new Set(); packs.absent = new Map(); C.quotes.clear(); }
    for (const n of packs.all.names) packs.names.add(n.t);
    for (const t of list) packs.names.add(t);
    for (const [t, code] of pack.absent) packs.absent.set(t, code);
    return same;
  }
  async function renew(session) {
    if (!C.pack || !session || !(session > C.pack.session) || document.hidden) return;
    if (C.mode === "example") { flightE = null; show(); return; }
    const all = [...packs.names].slice(0, K.BOOK_LIMITS.names);
    try { const next = await post(all); if (!(next.session > C.pack.session)) return; keep(next, all); C.pack = packs.all; go(); } catch { return; }
  }
  const want = (list) => {
    const job = packs.flight.then(async () => {
      const miss = [...new Set(list)].filter((t) => !packs.names.has(t));
      if (!miss.length) return true;
      try {
        const before = [...packs.names], pack = await post(miss);
        if (keep(pack, miss) || !before.length) return true;
        const all = [...new Set([...before, ...miss])].slice(0, K.BOOK_LIMITS.names);
        keep(await post(all), all);
        return true;
      } catch { return false; }
    });
    packs.flight = job.catch(() => false);
    return job;
  };

  let desk = null, held = null;
  const asked = new Map();
  const answer = (m) => {
    if (m.kind === "price") { const done = asked.get(m.id); asked.delete(m.id); if (done) done(m.each); return; }
    if (m.id !== run) return;
    if (m.trial) { onTrial(m); return; }
    if (m.kind === "sheet") onSheet(m); else if (m.kind === "field") onField(m); else if (m.kind === "more") onMore(m); else if (m.kind === "grid") { C.grid = m.grid; paintList(); } else if (m.kind === "fault") onFault();
  };
  let pricing = 0;
  async function marksOf(positions) {
    if (!packs.all) return null;
    const id = "p" + ++pricing, back = new Promise((done) => { asked.set(id, done); setTimeout(() => { if (asked.delete(id)) done(null); }, 5000); });
    ask({ kind: "price", id, positions, now: Date.now(), prices: C.prices, pack: packs.all });
    if (sent !== packs.all) sent = null;
    return back;
  }
  async function eachOf(positions) {
    const marks = await marksOf(positions), spot = (t) => C.prices[t] || ((packs.all.names.find((n) => n.t === t) || {}).px || null);
    return marks && positions.map((p, i) => K.perShare(p, marks[i], spot(p.t)));
  }
  function openDesk() {
    if (desk) return desk;
    const src = $("bkWorker").dataset.src, here = async () => { await UI.defer("book-desk", { when: "now" }); const d = window.FlowsUI.bookDesk((m) => answer(m)); return (m) => d.handle(m); };
    desk = (async () => {
      if (typeof Worker !== "function") return here();
      try {
        const w = new Worker(src);
        w.onmessage = (e) => answer(e.data);
        w.onerror = (e) => { e.preventDefault(); w.terminate(); desk = here(); if (held) ask(held); };
        return (m) => w.postMessage(m);
      } catch { return here(); }
    })();
    desk.catch(() => { desk = null; onFault(); });
    return desk;
  }
  const ask = (m) => openDesk().then((send) => send(m));

  let ranAt = 0, ranFor = null, coming = [], sent = null, stale = 0;
  const strayed = () => { const D = C.field && C.field.drivers; return !!D && known(ranFor) && !!C.sheet && Math.abs(C.sheet.value - ranFor) > DRIFT * D.sd; };
  function freshen() {
    clearTimeout(stale);
    if (C.trial || document.hidden || !C.field) return;
    const past = Date.now() - ranAt, need = strayed() ? SOON_MS : AGAIN_MS;
    if (past >= need) start(); else if (need === SOON_MS) stale = setTimeout(freshen, need - past);
  }
  function start(mark) {
    if (!C.positions.length || !C.pack) return;
    if (!mark) { coming = C.positions; untry(true); }
    const m = { kind: mark ? "mark" : "run", id: mark ? run : ++run, positions: coming, now: Date.now(), prices: C.prices, seen: C.at, measure: V.measure, horizon: V.horizon, paths: Number($("bkWorker").dataset.paths) || undefined };
    if (mark) { ask(m); return; }
    ranAt = Date.now(); clearTimeout(stale); host.dataset.busy = "1";
    C.more = held && "record" in C.more && JSON.stringify(held.positions) === JSON.stringify(m.positions) ? { record: C.more.record } : {};
    held = { ...m, pack: C.pack };
    paintRecord();
    ask(sent === C.pack ? m : held); sent = C.pack;
  }

  function onSheet(m) {
    C.sheet = m.sheet; C.grid = m.grid; C.of = coming;
    if (m.turned) { start(); return; }
    if (!m.mark) { ranFor = m.sheet.value; C.ran = m.sheet; if (C.field && C.field.key !== keyOf()) { C.field = null; C.last = false; } }
    if (!m.sheet.rows.length) { C.field = null; host.dataset.busy = ""; }
    paintHead(); paintList(); paintRisk();
    drivers();
    if (!C.field) paintAnswer();
    if (!m.sheet.rows.length) hush("Nothing here can be valued yet.");
    if (m.mark) freshen();
  }
  const keyOf = () => [C.positions.length, V.measure, V.horizon, C.mode].join("|");
  function onField(m) {
    C.field = Object.assign(m.field, { key: keyOf() }); C.last = m.last;
    if (m.last) host.dataset.busy = "";
    host.dataset.state = C.mode;
    paintAnswer(); paintRisk(); paintField(); paintList();
    if (m.last) { $("bkStatus").textContent = K.plain(answers()[0]); entry.ready(); }
  }
  function onMore(m) {
    for (const k of ["reach", "record", "other", "range"]) if (k in m) C.more[k] = m[k];
    if ("record" in m) paintRecord(); else if (!C.trial) said(field.cursor());
  }
  function onFault() { host.dataset.busy = ""; C.why = "The paths could not be worked out."; hush(C.why, () => { sent = null; desk = null; start(); }); }

  async function tryLine(pos) {
    if (!held || !C.field || !C.last) return;
    C.trial = { pos, sheet: null, field: null };
    if (!(await want([pos.t])) || !C.trial) { C.trial = null; return; }
    if (packs.all !== C.pack) { const fresh = packs.all; C.pack = fresh; if (held.pack.session !== fresh.session || held.pack.dates.join() !== fresh.dates.join()) { start(); return; } }
    prices();
    ask({ ...held, kind: "run", trial: true, id: run, positions: [...held.positions, pos], prices: { ...held.prices, ...(C.prices[pos.t] && !held.prices[pos.t] ? { [pos.t]: C.prices[pos.t] } : {}) }, pack: C.pack });
    sent = C.pack;
    host.dataset.busy = "1";
  }
  function onTrial(m) {
    const T = C.trial;
    if (!T) return;
    if (m.kind === "fault") { untry(); return; }
    if (m.kind === "sheet") { if (m.sheet.rows.length !== C.ran.rows.length + 1) { untry(); entry.note(`${K.sayPosition(T.pos, asOf())} cannot be valued yet.`); return; } T.sheet = m.sheet; return; }
    if (m.kind !== "field") return;
    T.field = m.field; T.last = m.last;
    if (m.last) host.dataset.busy = "";
    host.dataset.trial = "1";
    entry.ready();
    paintAnswer(); paintField(); paintTrial();
    if (m.last) $("bkStatus").textContent = K.plain(tried());
  }
  function untry(quiet) {
    const had = C.trial && host.dataset.trial;
    if (C.trial && !quiet) ask({ kind: "untry" });
    C.trial = null;
    host.dataset.trial = "";
    entry.ready();
    if (!had || quiet) return;
    host.dataset.busy = "";
    paintAnswer(); paintField();
    freshen();
  }

  const field = UI.bookField.mount($("bkPlot"), { read: (c) => said(c && { j: c.j, v: c.amount }) });
  const sheets = UI.bookSheets, sheet = sheets.dialog();
  const list = UI.bookList.mount({ rows: $("bkRows"), grid: $("bkGridB"), open: openRow, detail: (r) => detail(r, true), shape });
  const entry = UI.bookEntry.mount({
    form: $("bkEntry"), asOf, known: names, listed, need: (t) => want([].concat(t)), paste: openPaste, session: () => (C.sheet && C.sheet.next ? C.sheet.clock.day : null),
    canTry: () => mine() && !!C.field && C.last, tried: () => host.dataset.trial === "1", trial: tryLine, untry: () => untry(), each: eachOf,
    async commit(pos, at) {
      const before = store.state().doc, r = await store.edit((doc) => (at === null ? putIn(doc, pos) : said1(K.swapPosition(doc, at, editing, pos))));
      if (!r.ok && !r.kept) return r;
      return { ok: true, verb: at === null ? "added" : "saved", held: r.kept ? r.said : null, undo: back(before) };
    },
  });
  const said1 = (r) => (r.ok ? r : { ...r, said: K.HOLD_WORDS[r.code] });
  const putIn = (doc, pos) => said1(K.putPosition(doc, pos));
  let editing = null;
  function back(before) {
    const after = store.state().doc;
    return () => store.edit((doc) => (K.sameBooks({ ...doc, at: 0 }, { ...after, at: 0 }) ? { ok: true, doc: before ? { ...before, at: Math.min(doc.at, before.books.length - 1) } : K.emptyBooks() } : said1({ ok: false, code: "moved" })));
  }

  $("bkTrialAdd").addEventListener("click", () => entry.add());
  $("bkTrialX").addEventListener("click", () => { untry(); entry.focus(); });

  const book = () => { const d = store.state().doc; return d ? d.books[d.at] : null; };
  const mine = () => C.mode === "book";

  function shape(kind) {
    if (C.shape === kind) return;
    C.shape = kind;
    host.dataset.shape = kind;
    $("bkGrid").hidden = kind !== "cards";
    tools();
  }

  const ROUGH = ["value", "day", "theta", "vega"], unitsOf = (r) => Object.fromEntries(ROUGH.map((k) => [k, r.rough && known(r[k]) ? K.unitOf(r[k]) : 1]));
  const widest = (rows) => Object.fromEntries(ROUGH.map((k) => [k, Math.max(1, ...rows.map((r) => unitsOf(r)[k]))]));
  function rowsNow() {
    const S = C.sheet;
    if (!S) return { rows: [], total: null };
    const asOfDay = S.clock.day, by = new Map(S.rows.map((r) => [r.i, r])), idle = new Map(S.idle.map((x) => [x.i, x.code])), tail = C.field && C.field.tail.es > 0 ? C.field.tail : null, some = S.rows.some((r) => r.live);
    const parts = new Map(tail ? tail.parts.map((p) => [p.i, p]) : []), wins = new Map(C.field ? C.field.wins.map((w) => [w.i, w]) : []), cells = new Map(C.grid ? C.grid.rows.map((g) => [g.i, g.v]) : []);
    const id = UI.luxTable.numbered();
    const rows = C.of.map((pos, i) => {
      const r = by.get(i) || {}, what = K.sayWhat(pos), p = parts.get(i), w = wins.get(i), over = !!r.ended && r.ended.length > 0 && !r.end && pos.f !== "shares" && r.legs.length === 0;
      return {
        ...r, key: i, id: id(JSON.stringify(pos)), i, pos, t: pos.t, f: pos.f, n: pos.n, what: what.text, many: what.many, when: K.sayWhen(pos, asOfDay), long: K.sayPosition(pos, asOfDay), idle: idle.get(i) || null, said: idle.has(i) ? K.IDLE_SHORT[idle.get(i)] : over ? K.IDLE_SHORT.expired : null, cells: cells.get(i) || null, tail: p ? p.es / tail.es : null, es: p ? p.es : null,
        units: unitsOf(r), stale: known(r.value) && !r.live && (some || r.old), at: r.live ? C.times[pos.t] || null : null, lag: r.live && C.at - C.times[pos.t] > LAG_MS,
        odds: over ? { settled: true } : r.end ? { end: r.end, own: w ? w.history : null, far: w ? w.far : false, opt: w ? w.options : null, paid: r.cost !== null } : null,
      };
    });
    const total = S.rows.length ? { key: "total", total: true, t: "Total", of: S.priced && S.priced < S.held ? `${S.priced} of ${S.held}` : null, what: "", when: "", n: null, f: null, said: null, units: widest(S.rows), value: S.value, profit: S.profit, dollars: S.greeks.dollars, market: S.greeks.market, theta: S.theta.sum, report: S.theta.report, vega: S.greeks.vega, day: S.day, cells: C.grid ? C.grid.total : null, tail: tail ? 1 : null, es: tail ? tail.es : null, odds: null, next: null, left: null } : null;
    return { rows, total };
  }

  const timeSaid = (ms) => F.when(ms, Date.now());
  function stampSaid(S) {
    const names = S.names, priced = names.filter((t) => C.prices[t] > 0), closes = S.since ? (S.since[0] === S.since[1] ? `Close ${F.day(S.since[0])}` : `Closes ${F.day(S.since[0])} to ${F.day(S.since[1])}`) : `Close ${F.day(S.session)}`;
    if (!priced.length || C.at === null) return closes;
    const at = timeSaid(C.at);
    return priced.length === names.length ? `Prices of ${at}` : `${closes}, ${priced.length} of ${names.length} at ${at}`;
  }
  function paintHead() {
    const S = C.sheet, own = mine(), has = S && S.rows.length > 0, units = has ? widest(S.rows) : null;
    $("bkName").textContent = own ? book().n : "Example";
    $("bkPick").dataset.kind = own ? "book" : "example";
    $("bkValue").textContent = has ? K.usdTo(S.value, units.value) : DASH;
    const day = $("bkDay");
    day.textContent = has && known(S.day) ? `${K.usdTo(S.day, units.day, true)} ${K.sayChange(S.change, asOf())}` : "";
    day.title = has && known(S.day) ? `From the close of ${K.sayDay(S.change.prior)}` : "";
    if (has && tone(S.day)) day.dataset.tone = tone(S.day); else day.removeAttribute("data-tone");
    $("bkStamp").textContent = has ? stampSaid(S) : "";
  }

  function partsNow() {
    const tail = C.field.tail;
    return tail.parts.map((p) => { const pos = C.of[p.i], w = K.sayWhat(pos); return { t: pos.t, what: w.text, brief: w.brief, many: w.many, share: tail.es > 0 ? p.es / tail.es : null }; });
  }
  const answers = () => K.answersOf({ measure: C.sheet.measure, loss: C.field.tail.var, often: C.field.tail.often, day: C.field.nodes[C.field.horizon].day, asOf: C.sheet.clock.day, parts: partsNow() });
  const tried = () => { const T = C.trial, f = T.field; return K.triedOf({ loss: f.tail.var, was: C.field.tail.var, day: f.nodes[f.horizon].day, asOf: T.sheet.clock.day }); };
  const whole = (t) => t.replace(/\b([A-Z][a-z]{2}) (\d)/g, "$1\u00a0$2");
  const inWords = (all) => all.map((s) => h("span", null, s.map((p) => (p.tone ? h("b", { "data-tone": p.tone }, p.text) : whole(p.text))), " "));
  function paintAnswer() {
    const el = $("bkAnswer");
    if (C.trial && C.trial.field) { const all = tried(); el.replaceChildren(...inWords(all)); el.title = K.plain(all); return; }
    if (!C.field || !C.sheet) { if (!el.querySelector(".bk-wait")) el.replaceChildren(h("span", { class: "bk-wait" }, "\u00a0")); return; }
    const said = answers();
    for (const one of said) {
      el.replaceChildren(...inWords(one));
      if (el.scrollWidth <= el.clientWidth) { if (one === said[0]) el.removeAttribute("title"); else el.title = K.plain(said[0]); return; }
    }
    el.title = K.plain(said[0]);
  }

  const shown2 = () => (C.trial && C.trial.field ? { f: C.trial.field, S: C.trial.sheet } : { f: C.field, S: C.sheet });
  function twin(f, S) {
    const at = f.nodes[f.horizon].at, q = (p) => K.drawn(K.picture.quantileAt(field.frames(), at, p), true);
    return [`On ${K.sayDay(f.nodes[f.horizon].day, S.clock.day)}, ${K.share(K.picture.chanceAt(f, field.frames(), at, 0).above)} of paths stand above today's value.`, `One path in twenty stands below ${q(0.05)}.`, `One in four stands below ${q(0.25)}.`, `Half stand below ${q(0.5)}.`, `One in four stands above ${q(0.75)}.`, `One in twenty stands above ${q(0.95)}.`].join(" ");
  }
  function paintField() {
    const { f, S } = shown2(), trial = f !== C.field;
    if (!f) return;
    host.dataset.quiet = "";
    const even = !trial && S.priced === S.held && S.cost !== null ? S.cost - S.value : null, n = S.horizon + 1 - S.next, base = trial ? K.picture.framesOf(C.field, C.field.nodes[C.field.horizon].at) : null;
    field.set({ field: f, end: S.horizon, along: S.along, open: S.next === 1, dates: S.days, past: S.past.map((p) => ({ day: p.day, v: p.value - S.value })), even, events: S.events, ghost: base, tone: S.measure === "options" ? "ice" : "white", now: "Now", said: () => twin(f, S), label: `Profit and loss of the book over ${n} sessions. Arrow keys read a chance.` });
    const law = K.lawSaid(S.measure, S.names.length);
    $("bkLaw").textContent = `${law}, ${f.done < f.size ? F.int(f.done) + " of " : ""}${F.int(f.size)} paths`;
    $("bkLaw").title = `From ${K.MEASURE_WORDS[S.measure].from}`;
    said(null);
    ahead();
  }
  function said(c) {
    const el = $("bkSaid"), { f, S } = shown2(), more = C.trial ? {} : C.more;
    paintSlice(c);
    if (!c || !S) { el.replaceChildren(); host.dataset.cursor = ""; return; }
    const at = S.along[c.j], frames = field.frames(), chance = K.picture.chanceAt(f, frames, at, c.v), down = chance.below <= chance.above;
    const w = K.chanceSaid({ measure: S.measure, ...chance, range: K.picture.rangeAt(f, frames, more.range || null, at, c.v), some: K.picture.someClose(frames, more.reach || null, at, c.v, down), amount: c.v, day: S.days[c.j], asOf: S.clock.day });
    host.dataset.cursor = "1";
    el.replaceChildren(h("b", { "data-tone": w.down ? "down" : "up" }, w.chance), h("span", null, w.words), w.range ? h("small", { title: "Nine in ten draws of the same past fall inside" }, w.range) : "", w.some ? h("small", { class: "bk-some" }, w.some) : "");
  }

  const dates = h("div", { class: "bk-dates" }), record = $("bkRecord"), recordSaid = $("bkRecordT"), recordPlot = $("bkRecordP");
  function ahead() {
    const S = C.sheet, all = K.datesAhead(S), most = narrow.matches ? 6 : 8, list = all.length > most ? all.slice(0, most - 1) : all;
    dates.hidden = !list.length;
    dates.replaceChildren(h("h3", null, "Dates ahead"), h("ol", null, list.map((e) => h("li", { "data-kind": e.kind }, h("time", { datetime: e.day }, K.sayDay(e.day, S.clock.day)), h("span", null, `${e.names.join(", ")} ${K.EVENT_WORDS[e.kind]}${K.isGuess(e) ? ", estimated" : ""}`))), all.length > list.length ? h("li", { class: "bk-later" }, `${all.length - list.length} later`) : null));
  }

  const gapSaid = (S) => { const g = S.theta.gap; return `to ${K.sayWeekday(S.theta.day)}${g > 1 ? `, ${g} days` : ""}`; };
  const endsOf = (S) => { const e = S && K.endsSaid(S.ends); return e ? [{ k: "At expiry it can lose", v: e.lose, tone: e.risk ? "down" : null, why: "Every position held to its expiry, every name at its worst price" }, { k: "At expiry it can make", v: e.make, tone: e.gain ? "up" : null, why: "Every position held to its expiry, every name at its best price" }] : []; };
  function paintEnds() {
    const line = $("bkEnds"), head = line.parentNode, meta = $("bkListM"), said = narrow.matches ? [] : endsOf(C.sheet);
    line.replaceChildren(...said.map((r) => h("span", { title: r.why }, r.k, " ", h("b", { "data-tone": r.tone }, r.v))));
    line.hidden = !said.length;
    const box = line.getBoundingClientRect(), tools = $("bkTools").getBoundingClientRect();
    if (said.length) line.hidden = head.scrollWidth > head.clientWidth || meta.scrollWidth > meta.clientWidth || tools.width > 0 && tools.left < box.right;
  }
  const DRIVERS = [["market", "Market"], ["sector", "Sectors"], ["names", "Names"], ["vol", "Volatility"], ["report", "Reports"]];
  function paintRisk() {
    const S = C.sheet, body = $("bkRiskB");
    if (!S || !S.rows.length) { body.replaceChildren(); $("bkRiskM").textContent = ""; return; }
    const G = S.greeks, D = C.field && C.field.drivers;
    $("bkRiskM").textContent = "No margin, no advice";
    const shares = D ? K.wholePercents(DRIVERS.map(([k]) => D.shares[k])) : null, bars = DRIVERS.map(([k, t], i) => ({ k, t, raw: D ? D.shares[k] : 0, whole: shares ? shares[i] : null })).filter((d) => !D || d.whole !== 0 || d.k === "market"), low = Math.min(0, ...bars.map((d) => d.raw)), high = Math.max(1, ...bars.map((d) => d.raw)), X = (v) => (v - low) / (high - low);
    body.replaceChildren(
      h("div", { class: "bk-part" },
        h("p", { class: "bk-lead" }, h("b", null, D ? `\u00b1 ${K.drawn(D.sd)}` : DASH), h("span", null, "one standard deviation, the next session")),
        h("div", { class: "bk-drv", role: "list", "aria-label": "Share of the next session's variance" }, bars.map((d) => h("div", { class: "bk-drv-r", role: "listitem" }, h("span", null, d.t), h("i", { "aria-hidden": "true", "data-off": d.raw < 0 ? "1" : null, style: { "--z": String(X(0)), "--a": String(X(Math.min(0, d.raw))), "--w": String(X(Math.max(0, d.raw)) - X(Math.min(0, d.raw))), "--k": String(Math.min(1, Math.abs(d.raw))) } }, h("em")), h("b", null, d.whole === null ? DASH : K.share(d.whole / 100)))))),
      h("div", { class: "bk-part bk-slice" }, worst, plot),
      narrow.matches ? "" : dates,
      L.facts(h("div", { class: "bk-greeks" }), [
        { k: "Delta", v: F.money(G.dollars, true), why: "Dollars gained if every name doubled, at today's delta" },
        S.market ? { k: `Delta as ${S.market}`, v: F.money(G.market, true), why: "The same, weighted by each name's beta at today's volatility" } : null,
        { k: "Gamma for 1%", v: F.money(S.market ? G.bendMarket : G.bend, true), why: "Change of delta when the market moves 1%" },
        { k: "Vega a point", v: K.usd(G.vega, true), why: "One point of volatility on every option" },
        { k: `Theta ${gapSaid(S)}`, v: K.usd(S.theta.sum, true), why: "Time alone, volatility held" },
        Math.abs(S.theta.report) >= 1 ? { k: "Reports until then", v: K.usd(S.theta.report, true), why: "What leaves the options with the report, if the price stands still" } : null,
        ...(narrow.matches ? endsOf(S) : []),
      ]),
      ...(narrow.matches ? [dates, record] : []));
  }
  const worst = h("p", { class: "bk-lead" }), plot = h("div", { class: "lx-plot" }), due = (key, cls) => (C.trial || key in C.more ? "" : h("small", { class: cls || null, "aria-hidden": "true" }, "\u00a0"));
  function paintSlice(c) {
    const { f, S } = shown2(), box = field.box();
    if (!f || !S || !box) { worst.replaceChildren(h("b", null, DASH), h("span", null, "the worst twentieth, on average")); plot.replaceChildren(); return; }
    const j = c ? c.j : S.horizon, at = S.along[j], T = K.picture.tailAt(f, field.frames(), at), R = C.trial ? null : K.picture.tailRange(field.frames(), C.more.range || null, at, T);
    const many = S.measure !== "options" || S.names.length > 1, ends = R && many ? K.rangeSaid(-R[0], -R[1]) : null, drawn = S.measure === "options" ? "Past correlation allows " : "The history allows ";
    const last = f.nodes[f.horizon].at, O = C.trial ? null : C.more.other || null, twinF = O ? { nodes: f.nodes, sorted: O.sorted } : null, twinFrames = O ? K.picture.framesOf(twinF, last) : null, cold = (m) => (m === "options" ? "ice" : "white");
    worst.replaceChildren(h("b", { "data-tone": tone(-T.es), title: ends && drawn + ends }, K.drawn(-T.es, true)), h("span", null, h("i", null, "the "), "worst twentieth, ", h("i", null, "on average, on "), K.sayDay(S.days[j], S.clock.day)), ...(ends ? [h("small", { title: `The stored days drawn again ${C.more.range.tables.length} times, in runs of ten: nine in ten draws fall inside. ${K.RANGE_ENDS}` }, h("i", null, drawn), ends), h("small", { class: "bk-past" }, K.RANGE_ENDS)] : many && R ? [h("small", null, K.SAME_RANGE), h("small", { class: "bk-past", "aria-hidden": "true" }, "\u00a0")] : many ? [due("range"), due("range", "bk-past")] : []), O ? h("small", { class: "bk-alt", "data-tone": cold(O.measure), title: `The same twentieth, ${K.MEASURE_WORDS[O.measure].said.toLowerCase()}: from ${K.MEASURE_WORDS[O.measure].from}` }, K.otherSaid(O.measure, K.picture.tailAt(twinF, twinFrames, at).es)) : due("other", "bk-alt"));
    const view = { frames: field.frames(), at, lo: box.lo, hi: box.hi, done: f.done, tail: T, tone: cold(S.measure), mark: c ? c.v : null, other: O ? { frames: twinFrames, done: f.done, tone: cold(O.measure) } : null }, was = C.trial && C.trial.field ? { frames: K.picture.framesOf(C.field, C.field.nodes[C.field.horizon].at), at, done: C.field.done } : null;
    UI.bookField.slice(plot, view);
    if (was) UI.bookField.slice($("bkTrialP"), { ...view, ghost: was });
  }

  function paintTrial() {
    const T = C.trial, B = C.ran, f = T.field, last = T.sheet.rows[T.sheet.rows.length - 1], day = K.sayDay(f.nodes[f.horizon].day, T.sheet.clock.day), money = (v) => K.usd(v, true);
    $("bkTrialT").textContent = K.sayPosition(T.pos, T.sheet.clock.day);
    const own = last.cost !== null ? K.sayCost(last.cost) : `${K.usd(last.value)} at the model's value`, sd = C.field.drivers && f.drivers ? K.drawnPair(C.field.drivers.sd, f.drivers.sd).map((t) => t.replace("+", "\u00b1 ")) : [DASH, DASH], pair = (k) => K.drawnPair(-C.field.tail[k], -f.tail[k]);
    const rows = [
      [`One time in twenty, ${day}`, ...pair("var")], ["That twentieth, on average", ...pair("es")], ["One standard deviation, a session", ...sd],
      B.market ? [`Delta as ${B.market}`, F.money(B.greeks.market, true), F.money(T.sheet.greeks.market, true)] : ["Delta", F.money(B.greeks.dollars, true), F.money(T.sheet.greeks.dollars, true)],
      ["Vega a point", money(B.greeks.vega), money(T.sheet.greeks.vega)], [`Theta ${gapSaid(B)}`, money(B.theta.sum), money(T.sheet.theta.sum)],
    ];
    $("bkTrialM").textContent = own;
    $("bkTrialB").replaceChildren(h("table", { class: "bk-ba" }, h("thead", null, h("tr", null, h("th", { scope: "col" }, h("span", { class: "visually-hidden" }, "Measure")), h("th", { scope: "col" }, "Now"), h("th", { scope: "col" }, "With it"))), h("tbody", null, rows.map(([k, a, b]) => h("tr", null, h("th", { scope: "row" }, k), h("td", null, a), h("td", null, h("b", null, b)))))));
    paintSlice(field.cursor());
  }

  function paintRecord() {
    const r = C.more.record;
    record.hidden = false;
    recordSaid.textContent = K.recordSaid(r);
    UI.bookField.record(recordPlot, r || null);
  }

  function paintList() {
    const { rows, total } = rowsNow(), S = store.state();
    list.set({ rows, total, logos: C.pack ? C.pack.logos : {}, market: C.sheet ? C.sheet.market : null, grid: C.grid, asOf: C.sheet ? C.sheet.clock.day : null, day: C.sheet ? K.sayChange(C.sheet.change, asOf()).replace(/^./, (a) => a.toUpperCase()) : null });
    const n = C.positions.length, valued = C.sheet ? C.sheet.rows.length : n;
    $("bkListM").textContent = !n ? "" : !mine() ? `An example from ${C.pack ? K.sayDay(C.pack.session) : "the last session"}. Type a position to start your own.` : `${n}${valued < n ? `, ${valued} valued` : ""}, ${S.place === "account" ? "in your account, encrypted" : "kept on this device"}`;
    paintEnds();
    if (sheet.kind === "row" && opened !== null) { const r = rows.find((x) => x.id === opened); if (r) sheet.swap(detail(r)); else sheet.close(); }
  }

  let bits = null;
  function tools() {
    if (!bits) {
      const shock = UI.segmented("Volatility", SHOCKS.map(([, label]) => ({ label })), (i) => { V.shock = SHOCKS[i][0]; regrid(); }, 1);
      const pick = h("select", { "aria-label": "What moves", onchange: () => { V.driver = pick.value || null; regrid(); } });
      const views = UI.segmented("Columns", [{ label: "Figures" }, { label: "If it moves" }], (i) => { V.view = i ? "moves" : "figures"; list.view(V.view); tools(); }, 0);
      bits = { shock, pick, views, moves: h("span", { class: "bk-moves", title: "The other names go with it by their past tie" }, h("label", { class: "bk-sel" }, h("span", null, "If"), pick, h("span", null, "moves")), h("span", { class: "bk-vol" }, "Volatility"), shock) };
    }
    if (C.shape === "cards") { $("bkTools").replaceChildren(); $("bkGridTools").replaceChildren(bits.moves); }
    else { $("bkGridTools").replaceChildren(); $("bkTools").replaceChildren(...(C.shape === "one" ? [bits.views] : []), ...(C.shape === "one" && V.view !== "moves" ? [] : [bits.moves])); }
    drivers();
    paintEnds();
  }
  function drivers() {
    if (!bits || !C.sheet) return;
    const names = [C.sheet.market, ...C.sheet.names.filter((t) => t !== C.sheet.market)].filter(Boolean), had = [...bits.pick.options].map((x) => x.value).join();
    if (names.join() !== had) bits.pick.replaceChildren(...names.map((t) => h("option", { value: t }, t)));
    if (V.driver && !names.includes(V.driver)) V.driver = null;
    bits.pick.value = V.driver || names[0] || "";
  }
  const regrid = () => { if (C.sheet && C.sheet.rows.length) ask({ kind: "grid", id: run, driver: V.driver, shock: V.shock }); };

  let opened = null;
  const detail = (r) => sheets.detail(r, { asOf: C.sheet.clock.day, market: C.sheet.market, gap: gapSaid(C.sheet), day: K.sayChange(C.sheet.change, asOf()), time: timeSaid, quotes: r.legs && r.legs.some((l) => l.y !== "S") ? K.quotesFor(quotesOf(r.t), { t: r.t, n: r.n, legs: r.legs }) : null, edit: mine() ? (row, text) => { editing = row.pos; sheet.close(() => entry.edit(row.i, text, row.pos.o === asOf())); } : null, remove: (row) => drop(row) });
  function openRow(r) { opened = r.id; sheet.open("row", r.long, detail(r), () => { opened = null; }); }
  async function drop(row) {
    const before = store.state().doc;
    sheet.close(() => { if (matchMedia("(pointer: fine)").matches) entry.focus(); });
    const r = await store.edit((doc) => said1(K.dropPosition(doc, row.i, row.pos)));
    list.release();
    if (r.ok || r.kept) entry.note(`${row.long} removed.`, back(before));
    else entry.note(r.said);
  }

  function openPaste(text) {
    sheet.open("paste", "Paste positions", sheets.paste({
      text: text || unread.join("\n"), asOf, known: names, listed, need: want, each: eachOf, held: () => (mine() ? C.positions : []),
      async add(list, replace, left) {
        const before = store.state().doc, r = await store.edit((doc) => { let next = replace ? { ...doc, books: doc.books.map((b, i) => (i === doc.at ? { n: b.n, p: [] } : b)) } : doc; for (const p of list) { const one = putIn(next, p); if (!one.ok) return one; next = one.doc; } return { ok: true, doc: next }; });
        if (!r.ok && !r.kept) return r;
        unread = left;
        sheet.close();
        entry.note(`${list.length === 1 ? K.sayPosition(list[0], asOf()) : list.length + " positions"} added.`, back(before));
        pasteWord();
        return { ok: true };
      },
    }));
  }
  const pasteWord = () => { $("bkPaste").textContent = unread.length ? `${unread.length} not read` : "Paste a list"; };

  function openBooks() {
    const S = store.state();
    if (S.place !== "device" && S.place !== "account") return;
    const doc = S.doc || K.emptyBooks(), find = (d, i, f) => { const j = K.bookNamed(d, doc.books[i].n); return j < 0 ? said1({ ok: false, code: "moved" }) : f(j); }, again = async (job) => { const r = await job; if (r.ok) openBooks(); return r; };
    if (S.unreadable) { sheet.open("books", "Your books", sheets.lost({ again: () => { sheet.close(); store.load(true); }, erase: () => store.erase().then(() => sheet.close()) })); return; }
    const node = sheets.books({
      S, doc,
      pick: async (i) => { if (i === doc.at) { sheet.close(); return { ok: true }; } const r = await store.edit((d) => find(d, i, (j) => ({ ok: true, doc: { ...d, at: j } }))); if (r.ok) sheet.close(); return r; },
      create: (name) => again(store.edit((d) => { const n = K.nameBook(d, name); return !n.ok ? said1(n) : d.books.length >= K.BOOK_DOC.BOOKS ? said1({ ok: false, code: "books" }) : { ok: true, doc: { at: d.books.length, books: [...d.books, { n: n.name, p: [] }] } }; })),
      rename: (i, name) => again(store.edit((d) => find(d, i, (k) => { const n = K.nameBook({ ...d, books: d.books.filter((b, j) => j !== k) }, name); return n.ok ? { ok: true, doc: { ...d, books: d.books.map((b, j) => (j === k ? { ...b, n: n.name } : b)) } } : said1(n); }))),
      drop: (i) => again(store.edit((d) => find(d, i, (k) => { const books = d.books.filter((b, j) => j !== k); return { ok: true, doc: books.length ? { at: Math.min(d.at > k ? d.at - 1 : d.at, books.length - 1), books } : K.emptyBooks() }; }))),
      move: (to) => again(store.move(to)), erase: () => again(store.erase()),
    });
    if (sheet.kind === "books") sheet.swap(node); else sheet.open("books", "Your books", node);
  }

  function hush(text, again) {
    host.dataset.quiet = "1";
    field.clear();
    record.hidden = true;
    $("bkPlot").replaceChildren(h("div", { class: "bk-hush" }, h("p", null, text), again ? h("button", { type: "button", class: "lx-btn", onclick: again }, RETRY) : null));
  }

  async function show() {
    const S = store.state(), b = S.doc ? S.doc.books[S.doc.at] : null, turn = ++shown;
    if (S.place === "idle") return;
    if (S.place === "failed" || S.place === "off") { set("failed", []); hush(store.SAID[S.reason] || "Your books did not load.", S.place === "off" ? null : () => store.load(true)); return; }
    if (S.unreadable) { set("failed", []); hush("The copy in your account could not be read.", openBooks); return; }
    if (b && b.p.length) {
      const list = [...new Set(b.p.map((p) => p.t))];
      set("book", b.p);
      const [got] = await Promise.all([want(list), firstPrices()]);
      if (turn !== shown) return;
      if (!got) { hush("The stored prices did not load.", show); return; }
      C.pack = packs.all; go(); return;
    }
    set("example", []);
    const [e] = await Promise.all([exampleNow(), firstPrices()]);
    if (turn !== shown) return;
    if (!e) { hush("The example did not load.", () => { flightE = null; show(); }); return; }
    if (e.status !== "ok") { hush("No example tonight. Type a position to begin."); return; }
    const read = K.openBooks(e.book);
    if (!read.ok) { hush("No example tonight. Type a position to begin."); return; }
    keep(e.pack, e.pack.names.map((n) => n.t));
    C.pack = packs.all; C.positions = read.doc.books[0].p; go();
  }
  let shown = 0, flightE = null;
  const exampleNow = () => { flightE = flightE || fetch("/api/flows/book/example", { credentials: "same-origin", headers: { Accept: "application/json" }, signal: AbortSignal.timeout?.(20000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null); return flightE; };
  function set(mode, positions) {
    if (C.mode !== mode || !positions.length) { run++; if (held) ask({ kind: "stop" }); C.sheet = C.grid = C.field = C.ran = null; C.more = {}; C.of = []; untry(true); record.hidden = true; }
    C.mode = mode; C.positions = positions;
    host.dataset.state = mode;
    host.dataset.quiet = "";
    paintHead(); paintList();
  }
  function go() {
    UI.freshness({ sessionDate: C.pack.session, source: "book" });
    prices();
    start();
    live();
  }

  const instant = (v) => { const n = typeof v === "number" ? v : Date.parse(v); return Number.isFinite(n) ? n : null; };
  const lineOf = (body, head) => {
    const f = body.fresh || {}, ff = body.__ff || null, get = (n) => (head ? head.get("X-Fresh-" + n) : null), until = instant(get("Live-Until")), stale = instant(get("Stale-At")), told = get("State");
    const state = ff ? (now) => ff.stateAt(now) : (now) => (told === "pending" || told === "stale" || told === null ? told || "stale" : until !== null && now < until ? "live" : stale !== null && now >= stale ? "stale" : told === "live" ? "fresh" : told);
    const next = ff && ff.nextAt ? (now) => ff.nextAt(now) : (now) => [until, stale].filter((t) => t !== null && t > now).sort((a, b) => a - b)[0] ?? null;
    return { body, state, next, readAt: f.readAt || get("Read-At"), session: f.session || body.session || get("Session") };
  };
  const usable = (line, now) => !!line && Array.isArray(line.body.fields) && !!line.body.rows && instant(line.readAt) !== null && ["live", "fresh", "closed"].includes(line.state(now)) && (!line.session || !C.pack || line.session >= C.pack.session);
  function prices() {
    const now = Date.now(), rt = window.FlowsUI.rt, T = rt && rt.strips ? rt.strips() : null, own = T && T.status === "ok" ? lineOf(T, null) : null, line = usable(own, now) ? own : usable(strips, now) ? strips : null, next = {}, times = {};
    let moved = false;
    if (line) {
      const { fields, rows } = line.body, at = fields.indexOf("px"), behind = fields.indexOf("qa"), read = instant(line.readAt);
      for (const t of [...new Set([...C.positions.map((p) => p.t), ...(C.trial ? [C.trial.pos.t] : [])]), C.pack.market]) {
        const row = rows[t], px = row && row[at], late = row && behind >= 0 && known(row[behind]) ? row[behind] * 1000 : 0;
        if (!known(px) || !(px > 0)) continue;
        next[t] = px;
        times[t] = read - late;
        if (C.prices[t] !== px) moved = true;
      }
    }
    if (Object.keys(next).length !== Object.keys(C.prices).length) moved = true;
    const held = C.positions.map((p) => times[p.t]).filter(known), at = held.length ? Math.max(...held) : null;
    if (at !== C.at) moved = true;
    C.prices = next; C.times = times; C.at = at;
    wakeAt(line);
    return moved;
  }
  let strips = null, wired = false, timer = 0, wake = 0;
  function wakeAt(line) {
    clearTimeout(wake);
    const at = line ? line.next(Date.now()) : null;
    if (at !== null) wake = setTimeout(tick, Math.min(WAKE_MOST, Math.max(MARK_MS, at - Date.now() + 250)));
  }
  function tick() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      if (prices() && !document.hidden && C.sheet) start(true);
    }, MARK_MS);
  }
  let first = null;
  const firstPrices = () => { first = first || Promise.race([readStrips(), new Promise((r) => { setTimeout(r, 2500); })]); return first; };
  async function readStrips() {
    try { const res = await fetch("/api/flows/lk?k=strips", { credentials: "same-origin", headers: { Accept: "application/json" }, cache: "no-store" }), body = res.ok ? await res.json() : null, one = body && (body.keys ? body.keys.strips : body.strips || body); if (one && one.status === "ok") { strips = lineOf(one, res.headers); tick(); } } catch { strips = null; }
  }
  function live() {
    if (wired) return;
    wired = true;
    UI.defer("book-live").then(() => {
      const now = window.FlowsUI;
      if (now.heartbeat) now.heartbeat({ keys: ["strips"], nightly: ["meta"], page: "other", onBeat: ({ body, changed }) => { if (body.phase && body.phase.phase === "rth" && (!strips || changed.includes("strips"))) readStrips(); renew(body.keys && body.keys.meta ? body.keys.meta.session : null); } });
      const rt = now.rt && now.rt.connect({ topics: ["px"] });
      if (rt) rt.on("px", tick);
    }).catch(() => {});
  }

  const fromHash = () => { const q = new URLSearchParams(location.hash.slice(1)), m = q.get("by"), n = Number(q.get("days")); return { measure: MEASURES.includes(m) ? m : "history", horizon: HORIZONS.some(([d]) => d === n) ? n : MONTH }; };
  const toHash = () => { const q = new URLSearchParams(); if (V.measure !== "history") q.set("by", V.measure); if (V.horizon !== MONTH) q.set("days", String(V.horizon)); const s = q.toString(); history.replaceState(history.state, "", s ? "#" + s : location.pathname + location.search); };
  Object.assign(V, fromHash());
  const label = (long, short) => (short ? h("span", null, h("span", { class: "bk-long" }, long), h("span", { class: "bk-short", "aria-hidden": "true" }, short)) : long);
  const measure = UI.segmented("Chances from", MEASURES.map((m) => ({ label: label(K.MEASURE_WORDS[m].label, SHORT[m]), title: `${K.MEASURE_WORDS[m].said}: from ${K.MEASURE_WORDS[m].from}` })), (i) => { V.measure = MEASURES[i]; toHash(); start(); }, MEASURES.indexOf(V.measure));
  const horizon = UI.segmented("How far ahead", HORIZONS.map(([d, long, short]) => ({ label: label(long, short), title: `${d} sessions` })), (i) => { V.horizon = HORIZONS[i][0]; toHash(); start(); }, HORIZONS.findIndex(([d]) => d === V.horizon));
  $("bkMeasure").append(measure); $("bkHorizon").append(horizon);
  const views = $("bkMeasure").parentNode, seat = () => { const at = [$("bkMeasure"), $("bkHorizon")]; if (narrow.matches) { $("bkUnder").replaceChildren(h("div", { class: "bk-both" }, at)); $("bkTools").before($("bkStamp")); } else { views.prepend(...at); $("bkUnder").replaceChildren(); $("bkUnder").before(record); $("bkWorth").append($("bkStamp")); } paintRisk(); if (C.field) paintSlice(field.cursor()); };
  narrow.addEventListener("change", seat);
  window.addEventListener("hashchange", () => { const n = fromHash(); if (n.measure === V.measure && n.horizon === V.horizon) return; Object.assign(V, n); measure.pick(MEASURES.indexOf(n.measure)); horizon.pick(HORIZONS.findIndex(([d]) => d === n.horizon)); start(); });

  $("bkInfo").dataset.info = UI.info(() => ({
    title: "How this is worked out", lead: "Past days of these names, drawn together, at today's volatility.",
    sections: [
      { title: "The two readings", lines: ["Own history: model-implied, the names' own days scaled to now.", "Option prices: market-implied for each name, tied together by their past."] },
      { title: "What an option is worth", lines: ["Black-76 on the stored forward and the fitted volatility at its strike.", "Never less than exercising it pays; after its expiry, that amount in cash.", "Volatility at a strike stays put, but moves with the price as it has before."] },
      { title: "Time", lines: ["Volatility runs in sessions. A closed day counts three tenths of one.", "The picture has one scale: a session behind is as wide as one ahead."] },
      { title: "The ranges", lines: [`The stored days are drawn again ${C.more.range ? C.more.range.tables.length : 40} times, in runs of ten.`, "Nine in ten of them lie inside, counted from their middle.", K.RANGE_ENDS] },
      { title: "The record", lines: ["Each past day's move is run through this book at today's sizes.", "A bar is that day against its own line, broken above four times it.", "Its line is drawn from the earlier days, under today's law. Prices alone move."] },
      { title: "These names", lines: C.sheet ? [...new Set(C.sheet.notes.map((n) => K.NOTE_WORDS[n.code](n)))].slice(0, 8) : [] },
      { title: "What it is not", lines: ["No margin figure and no advice. Nothing here is exercised early."] },
    ],
  }));
  $("bkPick").addEventListener("click", openBooks);
  $("bkPaste").addEventListener("click", () => openPaste(""));

  seat();
  let wide = 0;
  new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== wide) { wide = w; paintAnswer(); paintEnds(); } }).observe($("bkAnswer"));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { paintAnswer(); paintEnds(); });
  store.on(() => { show(); if (sheet.kind === "books") openBooks(); });
  tools();
  if (UI.asset) UI.asset.load();
  store.load().then(() => { if (!mine() && matchMedia("(pointer: fine)").matches) entry.focus(); });
})();
