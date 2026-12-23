(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit, root = document.getElementById("sc");
  if (!K || !root) return;

  const $ = (id) => document.getElementById(id);
  const { h, F } = UI;
  const COOKIE = "fx_screen", KEEP = 900, STAYS = 6000, SMALL = window.matchMedia("(max-width: 899.98px)"), TOUCH = window.matchMedia("(pointer: coarse)"), TIGHT = window.matchMedia("(max-width: 379.98px)");
  const LEAD = 9, FIRST = [{ k: "mcap", d: -1 }], AXES = Object.freeze({ x: "ivp", y: "vrp" }), OPEN_MS = 2000, KEY_MS = 1000;
  const FIELDS = { t: "Ticker", nm: "Company", sec: "Sector" };
  const QUIET = { now: false, said: "", text: "" };
  const firm = (t) => (UI.luxTable ? UI.luxTable.firm(t) : null) || (UI.asset ? UI.asset.name(t) : null) || null;
  const MOVES = new Set(["chg", "zd", "mv"]);

  const state = { filters: [], draft: [], sort: FIRST.slice(), pins: [], focus: -1, x: AXES.x, y: AXES.y, map: false, on: "close" };
  const texts = new Map(), named = new Map();
  let held = null, dragging = false, late = 0, frame = 0, order = null, ordered = "", live = null, universe = null, sheet = null, tickers = null, shaped = null, shapedAt = -1, beside = $("scSide").offsetWidth > 0, waiting = null, relations = null, names = null;
  let extras = { state: "idle", x: null };
  const before = { state: "idle", S: null, day: null, wait: null };

  const ctx = {
    $, root, state, S: null, run: null, links: null, linkState: "idle", stamp: 0, nameMark: 0, liveMark: 0, kin: K.KIN, lit: null,
    phone: () => SMALL.matches,
    peekShown: () => beside,
    busy: () => dragging,
    filters: () => shown,
    boundOf(k) { if (frame) compute(); const at = shown.findIndex((f) => f.k === k); return at < 0 || !ctx.run.applied[at] ? null : ctx.run.bounds[at]; },
    company: (i) => firm(ctx.S.t[i]),
    sector: (i) => (ctx.S.sec[i] === K.NO_SECTOR ? null : K.sectorShort(ctx.S.sectors[ctx.S.sec[i]])),
    text: (k, i) => cached(texts, k, i, whole),
    said: (k, v) => K.printValue(v, k),
    pair: (k, a, b) => { const { per } = K.measureOf(k); return a === b ? K.printValue(a / per, k) : K.printRange(k, a / per, b / per); },
    tick: (k, c) => K.printValue(c / K.measureOf(k).per, k).replace(/ (?:pts|bp|sessions?|days?|typical days?|usual days?)$/, ""),
    place: (pc) => `above ${Math.min(99, Math.round(pc))}% of names`,
    about: (m) => [m.def, m.note].filter(Boolean).join(" "),
    waitingFor: (k) => K.measureOf(k).late && ["idle", "loading"].includes(extras.state),
    why, rangeText, lostOn: (k) => lostOn(k), brush, begin, commit, revert, drop, sortBy, pin, unpin, focus, peek, add, toggleSector, inPlay, reveal, namedNow, apply,
    named: () => K.NAMED_SCREENS.map((s) => ({ ...s, n: sizeOf(s), why: whyOf(s) })), leaders,
    shape() { if (shapedAt !== ctx.stamp) { shapedAt = ctx.stamp; shaped = K.profileOf(ctx.S, ctx.run.pass, ctx.run.rows, ctx.run.n); } return shaped; },
    middle(k) { const c = K.columnOf(ctx.S, k); return printed(k, ctx.shape()[c.at].value / K.measureOf(k).per); },
    onLive: () => state.on === "live" && Boolean(live),
    among: () => (ctx.onLive() ? `Medians among ${F.int(ctx.S.n)} live names. Prices are live, the rest is of ${F.day(universe.sessionDate)}.` : `Medians of the set, among all ${F.int(ctx.S.n)} names.`),
    day: () => (state.on === "live" && live ? "live" : universe ? F.day(universe.sessionDate) : ""),
    liveOf: (t) => (live && live.rows.get(t)) || null,
    liveCount: () => { if (!live || state.on === "live") return 0; let n = 0; for (const t of live.rows.keys()) if (ctx.S.at.has(t) && K.holds(ctx.run.pass, ctx.S.at.get(t))) n++; return n; },
    liveSaid: () => live || QUIET,
    alone: (j) => K.aloneIn(ctx.S, ctx.run, j),
    order: () => K.rowsOf(order, ctx.run.pass),
    nearly: () => K.nearlyIn(ctx.S, ctx.run, shown, order),
    oneSector: () => shown.some((f) => f.kind === "sector" && f.in && f.in.length === 1),
    glow(k, bin) { const next = k === null ? null : k + ":" + bin; if ((ctx.lit && ctx.lit.id) === next) return; ctx.lit = next && { id: next, col: K.columnOf(ctx.S, k), bin }; if (scatter) scatter.paint(); },
  };
  let shown = [], waits = [];

  function cached(store, k, i, make) {
    let list = store.get(k);
    if (!list) { list = new Array(ctx.S.n); store.set(k, list); }
    return list[i] || (list[i] = make(k, i));
  }
  const share = (v, dp, plus) => (plus ? F.signed(v, dp) : F.px(v, dp)) + "%";
  function printed(k, v) {
    const { kind, dp, signed } = K.measureOf(k);
    if (kind === "usd") return F.px(v, dp);
    if (kind === "cap") return v > 0 ? F.money(v) : "<$50M";
    if (kind === "cash") return F.money(v, true);
    if (kind === "count") return F.num(v);
    if (kind === "pct" || kind === "vol" || kind === "adv") return share(v, dp, signed);
    if (kind === "pts" || kind === "tpts") return F.signed(v, dp) + " pts";
    if (kind === "bp") return F.signed(v, dp) + " bp";
    if (kind === "advx") return F.signed(v, dp) + "\u00d7";
    if (kind === "x" || kind === "rx") return F.px(v, dp) + "\u00d7";
    if (kind === "tday" || kind === "uday") return signed ? F.signed(v, dp) : F.px(v, dp);
    return F.int(v);
  }
  const gone = () => (state.on === "live" && live ? live.gone : 0);
  function whole(k, i) { const v = K.columnOf(ctx.S, k).cells[i] / K.measureOf(k).per; return k === "ed" ? due(i, v) : printed(k, v); }
  function due(i, v) {
    const at = gone(), late = v + at <= universe.hz ? F.later(universe.edUnstated, universe.edUnstatedThrough, ctx.S.t[i], v + at) : null, day = Array.isArray(universe.ahead) && v >= 1 ? universe.ahead[v + at - 1] : null;
    if (late !== null && late - at > v) return `${F.int(v)} or ${F.int(late - at)}`;
    return day ? `${F.int(v)}, ${F.day(day)}` : F.int(v);
  }
  function why(k, i) {
    if (k === "ed") { const last = K.columnOf(ctx.S, "rd").cells[i]; return last === last ? `no next date yet, reported ${F.int(last)} sessions ago` : "no report date"; }
    if (k === "rd") return "no dated report on record";
    const m = K.measureOf(k), from = (m.from || []).find((x) => !(K.columnOf(ctx.S, x).cells[i] === K.columnOf(ctx.S, x).cells[i]));
    if (m.late) return "its card holds none tonight";
    if (MOVES.has(k) && from !== "sig" && ctx.onLive()) return "no live change";
    if (from === "sig" || k === "sig" || k === "f2" || k === "f3") return "too little price history";
    return "the feed gave no value";
  }

  const lostOn = (k) => { const at = shown.findIndex((f) => f.k === k); return at < 0 || !ctx.run.bounds[at] ? 0 : K.valueless(ctx.S, ctx.run, at, k); };
  function rangeText(k) {
    const at = shown.findIndex((f) => f.k === k), f = shown[at], b = ctx.run.bounds[at], { per } = K.measureOf(k);
    if (!f || !b) return "";
    const lost = lostOn(k), tail = lost ? `, ${F.int(lost)} blank` : "";
    if (f.kind === "top") return `${f.side === "bottom" ? "bottom" : "top"} ${f.n || F.px(f.p, f.p % 1 ? 1 : 0) + "%"}, ${f.side === "bottom" ? "to" : "from"} ${K.printValue((f.side === "bottom" ? b.hi : b.lo) / per, k)}${tail}`;
    if (f.lo !== null && f.hi !== null) return K.printRange(k, f.lo, f.hi) + tail;
    return (f.lo !== null ? `${f.loOpen ? "over" : "from"} ${K.printValue(f.lo, k)}` : `${f.hiOpen ? "under" : "to"} ${K.printValue(f.hi, k)}`) + tail;
  }

  function inPlay() {
    const out = [];
    for (const f of shown) if (f.k && !out.includes(f.k)) out.push(f.k);
    for (const { k } of state.sort) if (K.measureOf(k) && !out.includes(k)) out.push(k);
    for (const k of state.pins) if (!out.includes(k)) out.push(k);
    return out.filter((k) => K.columnOf(ctx.S, k).open);
  }

  const rail = K.parts.rail(ctx), table = K.parts.table(ctx), pane = K.parts.peek(ctx);
  let scatter = null;

  let sortTexts;
  function compute() {
    if (!ctx.S) return;
    shown = placed(state.draft);
    ctx.run = K.runScreen(ctx.S, shown, ctx.run || K.makeRun(ctx.S), ctx.links);
    ctx.stamp++;
    const key = JSON.stringify(state.sort) + ctx.nameMark;
    if (key !== ordered) { ordered = key; order = K.orderOf(ctx.S, state.sort, sortTexts); }
  }

  function paint(keep) {
    if (!ctx.S) return;
    compute();
    rail.paint();
    table.show(K.rowsOf(order, ctx.run.pass), keep);
    count();
    chips();
    voice();
    pane.paint();
    if (scatter) scatter.paint();
    sinceSoon();
    waits.forEach((f) => f());
    waits = [];
  }
  const ask = (keep) => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; paint(keep); }); };

  const put = (el, text) => { if (!el.firstChild) el.append(text); else if (el.firstChild.data !== text) el.firstChild.data = text; };
  function count() {
    const n = ctx.run.n, all = ctx.S.n, [b, s] = $("scCount").children, text = F.int(n), what = ctx.onLive() ? "live names" : "names";
    put(b, text);
    const rest = n === all && !shown.length ? what : `of ${F.int(all)} ${what}`;
    keepShow();
    put(s, TIGHT.matches ? rest.replace(/^(of .*) names$/, "$1") : rest);
    if (sheet === "rail") $("scSheetC").textContent = `${text} ${rest}`;
    const none = $("scNone"), was = none.contains(document.activeElement);
    if (none.hidden !== n > 0) none.hidden = n > 0;
    if (!n) empty(none); else if (was) $("scT").focus({ preventScroll: true });
    clearTimeout(late);
    late = setTimeout(() => { $("scStatus").textContent = `${text} ${rest}${shown.length ? " pass" : ""}.`; }, 700);
  }

  function empty(none) {
    none.dataset.state = "none";
    const best = shown.map((f, j) => [f, ctx.run.without[j]]).sort((a, b) => b[1] - a[1])[0], one = best && best[1];
    const text = one ? `Without \u201c${chipText(best[0])}\u201d, ${F.int(one)} ${one === 1 ? "does" : "do"}` : "Clear every filter";
    if (none.lastElementChild && none.lastElementChild.textContent === text) return;
    none.replaceChildren(h("p", null, h("b", null, "No name passes every filter.")), h("button", { type: "button", class: "lx-btn", onclick: one ? () => remove(K.filterId(best[0])) : clear }, text));
  }

  const sinceBox = $("scSince");
  let sinceTimer = 0, sinceKey = "", change = null;
  const priorDay = () => F.day(before.day);
  function readBefore() {
    if (before.wait) return before.wait;
    before.state = "loading";
    before.wait = fetch("/api/flows/universe-prev", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((u) => {
      const S = u && u.status === "ok" && u.sessionDate < universe.sessionDate ? K.openScreen(u) : null;
      before.state = S ? "ok" : "none";
      if (S) { before.S = S; before.day = u.sessionDate; }
    });
    return before.wait;
  }
  const compared = (filters) => (before.S && filters.length ? K.compareScreens(closeS, before.S, filters) : null);
  function changeText(c) {
    if (c.why === "near") return `Names that move together have no read of ${priorDay()}`;
    if (c.why) return `${K.measureOf(c.f.k).label} was not kept on ${priorDay()}`;
    const tail = c.blind.length ? `, ${F.int(c.blind.length)} unknown` : "";
    return c.came.length || c.left.length ? `${F.int(c.came.length)}\u00a0came\u00a0in, ${F.int(c.left.length)}\u00a0left since\u00a0${priorDay().replace(" ", "\u00a0")}${tail}` : `No change since ${priorDay()}${tail}`;
  }
  function sinceShow() {
    change = ctx.onLive() ? null : compared(shown);
    sinceBox.hidden = !change;
    if (!change) return;
    put(sinceBox, changeText(change));
    sinceBox.dataset.kind = change.why || !(change.came.length + change.left.length + change.blind.length) ? "note" : "list";
  }
  function sinceSoon() {
    const key = JSON.stringify(shown) + state.on + (closeS ? closeS.cols.length : 0) + before.state;
    if (key === sinceKey || dragging) return;
    sinceKey = key;
    clearTimeout(sinceTimer);
    if (before.state === "ok") { sinceShow(); return; }
    sinceBox.hidden = true;
    if (!shown.length || ctx.onLive() || before.state === "none") return;
    sinceTimer = setTimeout(() => readBefore().then(() => { sinceKey = ""; sinceSoon(); }), namedNow() ? 0 : OPEN_MS);
  }
  const STANDS = Boolean(document.querySelector('i[data-defer="standing"]')), keepBox = STANDS ? h("button", { type: "button", class: "sc-act", id: "scKeep", "aria-pressed": "false", disabled: true, title: "Ask again after every close" }, UI.glyph("bell"), h("span", null, "Keep asking")) : null;
  const standing = () => window.FlowsUI.standing || null, ruleNow = () => (ctx.run && shown.length && ctx.run.applied.every(Boolean) ? K.printQuery(shown) : "");
  let told = "", shelf = null, keeping = false;
  function keepShow() {
    if (!keepBox) return;
    const q = ruleNow(), A = standing(), row = q && A ? A.state().asks.find((x) => x.q === q) : null;
    keepBox.disabled = !q || keeping;
    keepBox.setAttribute("aria-pressed", String(Boolean(row)));
    put(keepBox.lastElementChild, row ? "Asking" : "Keep asking");
    if (!row || !row.fresh.length || told === q || dragging) return;
    told = q;
    note(`${F.int(row.fresh.length)} new since you last looked: ${row.fresh.slice(0, 6).join(", ")}${row.fresh.length > 6 ? ` and ${F.int(row.fresh.length - 6)} more` : ""}.`);
    A.look(q);
  }
  if (keepBox) {
    $("scMeas").before(keepBox);
    keepBox.addEventListener("click", () => {
      const q = ruleNow();
      if (!q || keeping) return;
      keeping = keepBox.disabled = true;
      UI.defer("standing", { when: "now" }).then(async () => {
        const A = standing();
        if (!A) return "Standing questions did not load. Try again.";
        await A.load();
        const had = A.has(q), r = await (had ? A.drop(q) : A.keep(q));
        return !r.ok ? r.said : had ? "No longer asked." : ["Asked again after every close.", r.said].filter(Boolean).join(" ");
      }).catch(() => "Not saved. Try again.").then((text) => { keeping = false; keepShow(); answer(text); });
    });
    UI.defer("standing").then(() => { const A = standing(); if (A) { A.on(() => { if (ctx.S) keepShow(); }); A.load(); } });
  }
  const shelved = () => {
    const A = STANDS && standing(), host = h("div", { class: "sc-stand" });
    if (shelf) shelf.stop();
    shelf = null;
    if (!A || !A.state().asks.length) return [];
    shelf = A.mount(host);
    host.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest("a")) UI.closeInfo(); });
    return [h("h4", null, "Standing"), host, h("h4", null, "Ready to use")];
  };
  sinceBox.addEventListener("click", (e) => {
    if (!change || sinceBox.dataset.kind === "note") return;
    const part = (title, list, note) => (list.length ? [h("h4", null, title), h("div", { class: "sc-who" }, ...list.map((t) => (ctx.S.at.has(t) ? h("button", { type: "button", onclick: () => { UI.closeInfo(); show(ctx.S.at.get(t)); } }, t) : h("span", null, t)))), note ? h("p", { class: "sc-pn" }, note) : null] : []);
    UI.openInfo(e.currentTarget, { title: `Since ${priorDay()}`, node: h("div", { class: "sc-menu" }, ...[...part("Came in", change.came), ...part("Left", change.left), ...part("Unknown", change.blind, "A measure of the question had no value on one of the nights.")].filter(Boolean)) });
  });

  let chipped = "", laid = "", known = [], newest = null;
  const strip = $("scChips"), wipe = h("button", { type: "button", class: "sc-link sc-clear", hidden: "", onclick: () => clear() }, "Clear");
  strip.after(wipe);
  const edges = () => { const x = strip.scrollLeft, end = strip.scrollWidth - strip.clientWidth, more = (x > 1 ? "l" : "") + (x < end - 1 ? "r" : ""); if ((strip.dataset.more || "") === more) return; if (more) strip.dataset.more = more; else delete strip.dataset.more; };
  strip.addEventListener("scroll", edges, { passive: true });
  strip.addEventListener("wheel", (e) => { if (strip.scrollWidth <= strip.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); strip.scrollLeft += e.deltaY; }, { passive: false });
  new ResizeObserver(edges).observe(strip);
  const undated = (j) => (ctx.run.applied[j] && K.unreported(shown[j]) ? K.valueless(ctx.S, ctx.run, j, "ed") : 0);
  const more = (j) => [ctx.run.applied[j] && ctx.run.without[j] > ctx.run.n ? "+" + F.int(ctx.run.without[j] - ctx.run.n) : "", undated(j) ? F.int(undated(j)) + " undated" : ""].filter(Boolean).join(", ");
  function chipText(f, j = shown.indexOf(f)) {
    const text = K.printFilter(f);
    if (f.kind === "near") {
      if (!ctx.links || !ctx.S.at.has(f.t)) return text;
      const i = ctx.S.at.get(f.t), few = Math.min(K.CLOSEST, ctx.links.near[i].length), close = few ? `its ${few === 1 ? "closest" : ["", "", "two", "three", "four", "five"][few] + " closest"}` : "";
      return ctx.links.group[i] >= 0 ? `In ${f.t}\u2019s group${close ? ", or among " + close : ""}` : close ? `Among ${f.t}\u2019s ${close.slice(4)}` : `Nothing moves with ${f.t}`;
    }
    if (f.kind === "top" && j >= 0 && ctx.run && ctx.run.applied[j]) {
      const c = K.columnOf(ctx.S, f.k), wanted = Math.min(c.n, f.n || Math.max(1, Math.ceil((f.p / 100) * c.n - 1e-9))), got = ctx.alone(j);
      if (got > wanted) return `${text}, ${F.int(got)} with ties`;
    }
    return MOVES.has(f.k) ? `${text}, ${ctx.day()}` : text;
  }
  function chips() {
    const box = strip, draft = new Set(state.draft.map(K.filterId)), ids = shown.map(K.filterId), said = shown.map((f, j) => chipText(f, j));
    const key = JSON.stringify([said, [...draft], shown.map((f, j) => more(j)), ctx.run.applied, ctx.stampNamed]);
    if (key === chipped) return;
    chipped = key;
    const lay = JSON.stringify([ids, [...draft], ctx.run.applied]);
    if (lay === laid && shown.length) {
      shown.forEach((f, j) => { const el = box.children[j]; put(el.firstChild, said[j]); put(el.firstChild.lastChild, more(j)); el.lastChild.setAttribute("aria-label", `Remove ${said[j]}`); });
      if (draft.size) seek(ids);
      return;
    }
    laid = lay;
    const on = document.activeElement, chip = box.contains(on) && on.closest(".sc-chip"), was = on === wipe || box.contains(on) ? { part: on.matches(".sc-cx") ? ".sc-cx" : ".sc-ct", id: chip && chip.dataset.id, at: chip ? [...box.children].indexOf(chip) : 0 } : null;
    const back = () => {
      if (!was) return;
      const all = [...box.querySelectorAll(".sc-chip")], to = all.find((c) => c.dataset.id === was.id) || all[Math.min(was.at, all.length - 1)];
      const none = () => (TOUCH.matches ? [...box.querySelectorAll("button")].find((b) => b.offsetWidth) || $("scT") : $("scQ"));
      (to ? to.querySelector(was.part) : none()).focus({ preventScroll: true });
    };
    if (known.length) newest = ids.findLast((id) => !known.includes(id)) || newest;
    known = ids;
    wipe.hidden = !shown.length;
    requestAnimationFrame(edges);
    if (!shown.length) { box.dataset.kind = "named"; box.replaceChildren(h("p", { class: "sc-hint" }, "Drag across any histogram, or type the question above."), ...K.NAMED_SCREENS.map(pill)); back(); return; }
    box.dataset.kind = "chips";
    box.replaceChildren(...shown.map((f, j) => {
      const text = said[j], on = ctx.run.applied[j], now = () => shown.find((x) => K.filterId(x) === ids[j]) || f;
      const say = h("button", { type: "button", class: "sc-ct", title: on ? "Change this filter in words" : off(f), onclick: () => edit(now()) }, text, h("small", { title: "More names pass without this filter" }, document.createTextNode(more(j))));
      const x = h("button", { type: "button", class: "sc-cx", "aria-label": `Remove ${text}`, onclick: () => remove(ids[j]) }, UI.glyph("x"));
      return h("span", { class: "sc-chip", "data-id": ids[j], "data-draft": draft.has(ids[j]) ? "" : null, "data-off": on ? null : "" }, say, x);
    }));
    seek(ids);
    back();
  }
  function seek(ids) {
    const j = newest === null ? -1 : ids.indexOf(newest);
    if (j < 0) { newest = null; return; }
    const far = strip.children[j].getBoundingClientRect().right - strip.getBoundingClientRect().right;
    if (far > 0) strip.scrollLeft += far + 32;
  }
  function off(f) {
    if (f.kind === "near") return ctx.linkState === "loading" ? "Related names are loading." : !ctx.S.at.has(f.t) ? `${f.t} has no live price, so its filter is not applied.` : "Related names did not load, so their filter is not applied.";
    const m = K.measureOf(f.k);
    if (ctx.waitingFor(f.k)) return `${m.label} is loading.`;
    return `${m.label} ${m.late && extras.state === "failed" ? "did not load" : "was not published tonight"}, so its filter is not applied.`;
  }

  function read(q, strict) { return K.parseQuery(q, { tickers, strict: strict === true }); }
  let editing = null, spot = 0;
  function placed(list) {
    const held2 = state.filters.length, next = K.mergeFilters(state.filters, list);
    return editing && next.length > held2 ? [...next.slice(0, spot), ...next.slice(held2), ...next.slice(spot, held2)] : next;
  }
  function sizeOf(s) {
    if (!named.has(s.id)) { const run = K.runScreen(ctx.S, read(s.q).filters); named.set(s.id, run.applied.every(Boolean) ? run.n : null); }
    return named.get(s.id);
  }
  function leaders(s) {
    const run = K.runScreen(ctx.S, read(s.q).filters);
    return run.applied.every(Boolean) ? [...K.rowsOf(K.orderOf(ctx.S, parseSort(s.sort), sortTexts), run.pass).subarray(0, LEAD)] : [];
  }
  const sizeText = (s) => { const n = sizeOf(s); return n === null ? "\u2014" : F.int(n); };
  function whyOf(s) {
    if (sizeOf(s) !== null) return s.why;
    const f = read(s.q).filters.find((x) => x.k && !K.columnOf(ctx.S, x.k).open);
    return off(f).replace(", so its filter is not applied", "");
  }
  const pill = (s) => h("span", { class: "sc-hold" }, h("button", { type: "button", class: "sc-pill", title: whyOf(s), onclick: () => apply(s) }, s.name, h("small", null, sizeText(s))));
  function apply(s) {
    state.filters = read(s.q).filters;
    state.sort = parseSort(s.sort);
    state.draft = [];
    state.pins = [];
    state.focus = -1;
    editing = null;
    setWords("");
    commit();
    const lead = state.filters.find((f) => f.k);
    if (lead) reveal(lead.k);
  }
  function namedNow() {
    if (!ctx.run.applied.every(Boolean)) return null;
    const q = K.printQuery(shown);
    return K.NAMED_SCREENS.find((s) => K.printQuery(read(s.q).filters) === q) || null;
  }

  function begin() { held = state.filters; dragging = true; if (state.draft.length) settleDraft(); }
  function brush(k, lo, hi) {
    const at = state.filters.findIndex((f) => f.k === k), f = lo === null && hi === null ? null : { kind: "range", k, lo, hi, loOpen: false, hiOpen: false };
    const next = state.filters.slice();
    if (f && at >= 0) next[at] = f; else if (f) next.push(f); else if (at >= 0) next.splice(at, 1);
    state.filters = next;
    ask(false);
  }
  function rested() { dragging = false; held = null; if (waiting) { const next = waiting; waiting = null; next(); } }
  function commit(keys) { rested(); write(true, keys === true); ask(false); }
  function revert() { if (held) state.filters = held; rested(); write(false); ask(false); }
  function drop(k) { remove(k); }
  function remove(id) {
    if (state.draft.length) settleDraft();
    editing = null;
    state.filters = state.filters.filter((f) => K.filterId(f) !== id);
    commit();
  }
  function clear() { state.filters = []; state.draft = []; state.pins = []; state.sort = FIRST.slice(); editing = null; setWords(""); commit(); }
  function add(list) { state.filters = K.mergeFilters(state.filters, list); commit(); }
  function edit(f) {
    const id = K.filterId(f);
    if (state.draft.length) settleDraft();
    spot = Math.max(0, state.filters.findIndex((x) => K.filterId(x) === id));
    editing = f;
    state.filters = state.filters.filter((x) => K.filterId(x) !== id);
    setWords(K.printFilter(f));
    typed();
    const q = $("scQ");
    q.focus();
    q.select();
  }
  function toggleSector(name) {
    const f = state.filters.find((x) => x.kind === "sector"), all = ctx.S.sectors, now = !f ? [] : f.in ? f.in.slice() : all.filter((s) => !f.out.includes(s));
    const next = now.includes(name) ? now.filter((s) => s !== name) : [...now, name];
    state.filters = state.filters.filter((x) => x.kind !== "sector");
    if (next.length && next.length < all.length) state.filters.push(next.length > all.length - 4 ? { kind: "sector", out: all.filter((s) => !next.includes(s)) } : { kind: "sector", in: all.filter((s) => next.includes(s)) });
    commit();
  }

  function sortBy(k, multi) {
    const at = state.sort.findIndex((x) => x.k === k), m = K.measureOf(k), first = m ? m.first : 1, now = at >= 0 ? state.sort[at].d : 0;
    const next = { k, d: now ? -now : first };
    if (multi && state.sort.length) state.sort = at >= 0 ? state.sort.map((x, j) => (j === at ? next : x)) : [...state.sort, next].slice(0, 4);
    else state.sort = [at === 0 && state.sort.length === 1 ? next : { k, d: at === 0 ? now : first }];
    if (m && !["px", "chg"].includes(k) && !state.pins.includes(k)) state.pins = [...state.pins, k].slice(-8);
    commit();
  }
  function pin(k) { if (!state.pins.includes(k)) { state.pins = [...state.pins, k].slice(-8); commit(); } }
  function unpin(k) { state.pins = state.pins.filter((x) => x !== k); state.sort = state.sort.filter((x) => x.k !== k); if (!state.sort.length) state.sort = FIRST.slice(); commit(); }
  function reveal(k) { rail.reveal(k); }

  function focus(i) {
    state.focus = i;
    if (i >= 0) related();
    pane.paint();
    table.paint();
    if (scatter) scatter.paint();
  }

  let heard = null, noted = "", fades = 0;
  const setWords = (text) => { $("scQ").value = text; $("scQx").hidden = !text; shut(); say(null); };
  function say(got) { heard = got; noted = ""; voice(); }
  function note(text) { heard = null; noted = text; voice(); UI.announce(text); }
  function answer(text) {
    note(text);
    $("scSaid").dataset.kind = "over";
    clearTimeout(fades);
    fades = setTimeout(() => { if (noted === text) $("scSaid").dataset.kind = "past"; }, STAYS);
  }
  function voice() {
    const box = $("scSaid"), left = heard && heard.left[0], dead = ctx.run && !left && !noted ? shown.findIndex((f, j) => !ctx.run.applied[j]) : -1, f = dead >= 0 ? shown[dead] : null;
    const again = f && (f.kind === "near" ? ctx.linkState === "failed" && ctx.S.at.has(f.t) : K.measureOf(f.k).late && extras.state === "failed") ? () => { if (f.kind === "near") { ctx.linkState = "idle"; related(); } else { extras.state = "idle"; readExtras(); } ask(true); } : null;
    const text = left ? (left.open ? left.say || "" : `\u201c${left.word || left.text}\u201d is not understood. ${left.say || ""}`.trim()) : heard && heard.notes.length ? heard.notes.join(" ") : noted || (f ? off(f) : "");
    const key = text + Boolean(again);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.dataset.kind = left ? (left.open ? "open" : "bad") : f && again ? "bad" : "";
    box.replaceChildren(...[text, again ? h("button", { type: "button", class: "sc-link", onclick: again }, "Retry") : null].filter(Boolean));
  }
  const unfinished = (q, got) => ({ ...got, left: got.left.map((l) => (l.end >= q.trimEnd().length ? { ...l, open: true } : l)) });
  function typed() {
    const q = $("scQ").value, loose = read(q), raw = loose.left.every((l) => l.end >= q.trimEnd().length) ? loose : read(q, true), got = unfinished(q, raw);
    $("scQx").hidden = !q;
    state.draft = got.filters;
    offer(q, got);
    say(options.length && raw.left.length === 1 && !raw.left[0].open ? { left: [], notes: raw.notes } : got);
    ask(false);
    return got;
  }
  function settleDraft() {
    const got = read($("scQ").value, true);
    state.filters = placed(got.filters);
    editing = null;
    const rank = got.filters.find((f) => f.kind === "top");
    if (got.sort) state.sort = got.sort; else if (rank && isFirst()) state.sort = [{ k: rank.k, d: rank.side === "bottom" ? 1 : -1 }];
    state.draft = [];
    const rest = got.left.map((l) => l.text).join(", ");
    $("scQ").value = rest;
    $("scQx").hidden = !rest;
    say(rest ? { left: got.left.map((l) => ({ ...l, text: l.word || l.text, open: false })), notes: [] } : got);
    return got;
  }

  let options = [], picked = -1;
  const list = $("scSug");
  function shut() { options = []; picked = -1; list.hidden = true; list.replaceChildren(); const q = $("scQ"); q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); }
  function called(words) {
    const want = words.trim().toLowerCase(), out = [];
    if (!ctx.S || !UI.asset || want.length < 3) return out;
    for (let i = 0; i < ctx.S.n && out.length < 3; i++) { const name = ctx.company(i); if (name && (name + "|" + UI.asset.name(ctx.S.t[i])).toLowerCase().split("|").some((x) => x.startsWith(want))) out.push({ text: ctx.S.t[i], hint: name, go: i }); }
    return out;
  }
  function offer(q, got) {
    const tail = K.tailOf(q, got), out = [], only = q.trim();
    const row = ctx.S ? ctx.S.at.get((tail.text || only).trim().toUpperCase()) : undefined, asked = tail.text || (row !== undefined ? only : "");
    if (row !== undefined && (tail.text || !only.includes(" "))) out.push({ text: ctx.S.t[row], hint: ctx.company(row) || "", go: row });
    for (const x of called(tail.text || (got.left.length ? only : ""))) if (x.go !== row) out.push(x);
    if (tail.text && asked && ctx.S) {
      const last = got.left[got.left.length - 1], bare = K.suggest(tail.text, 6);
      const whole2 = last && last.open && bare.length === 1 && bare[0].k ? bare[0].k : null, m = whole2 && K.columnOf(ctx.S, whole2);
      if (m && m.open) {
        const at = (p) => m.sorted[Math.min(m.n - 1, Math.max(0, Math.round(p * (m.n - 1))))] / m.m.per, low = m.m.label;
        for (const [text, hint] of [[`${low} under ${K.printValue(at(0.1), m.k)}`, "the lowest tenth"], [`${low} over ${K.printValue(at(0.9), m.k)}`, "the highest tenth"], [`Top 10% ${low[1] === low[1].toLowerCase() ? low[0].toLowerCase() + low.slice(1) : low}`, "by rank"]]) out.push({ text, hint });
      } else for (const s of bare) {
        const col = s.k ? K.columnOf(ctx.S, s.k) : null;
        if (col && !col.open) continue;
        out.push({ text: s.text, hint: s.k ? K.measureOf(s.k).sub : s.kind === "sector" ? "sector" : "", more: Boolean(s.k) });
      }
    }
    unfold(out.map((o) => ({ ...o, at: tail.at })));
  }
  const teach = () => { if (ctx.S && !$("scQ").value && list.hidden) unfold(K.NAMED_SCREENS.map((s) => ({ text: s.q, hint: s.name, at: 0 }))); };
  function unfold(out) {
    if (!out.length) { shut(); return; }
    options = out;
    picked = -1;
    list.hidden = false;
    list.replaceChildren(...options.map((o, j) => {
      const li = h("li", { class: "ui-exp-i", role: "option", id: "scO" + j, "aria-selected": "false" }, h("span", null, o.text), h("small", null, o.go !== undefined ? (o.hint ? o.hint + ", show it" : "show it") : o.hint));
      li.addEventListener("pointerdown", (e) => { e.preventDefault(); take(j); });
      return li;
    }));
    $("scQ").setAttribute("aria-expanded", "true");
  }
  function choose(j) {
    picked = j;
    [...list.children].forEach((li, at) => li.setAttribute("aria-selected", String(at === j)));
    const q = $("scQ");
    if (j < 0) q.removeAttribute("aria-activedescendant"); else { q.setAttribute("aria-activedescendant", "scO" + j); list.children[j].scrollIntoView({ block: "nearest" }); }
  }
  function take(j) {
    const o = options[j], q = $("scQ");
    if (o.go !== undefined) { if (putBack()) commit(); show(o.go); return; }
    q.value = q.value.slice(0, o.at) + o.text + (o.more ? " " : "");
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
    typed();
    if (!o.more) shut();
  }
  function putBack() { const f = editing; if (f) state.filters = placed([f]); editing = null; state.draft = []; setWords(""); return Boolean(f); }
  function show(i) { ask(true); waits.push(() => { focus(i); table.reveal(i); if (!beside) peek(true); }); }

  $("scQ").addEventListener("input", typed);
  $("scQ").addEventListener("click", teach);
  $("scQ").addEventListener("focus", () => { if ($("scQ").value) typed(); });
  $("scQ").addEventListener("blur", () => { shut(); if ($("scQ").value && state.draft.length) { settleDraft(); commit(); } else if (editing) { editing = null; commit(); } });
  $("scQ").addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && options.length) { e.preventDefault(); choose((picked + 1) % options.length); return; }
    if (e.key === "ArrowUp" && options.length) { e.preventDefault(); choose(picked <= 0 ? options.length - 1 : picked - 1); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); $("scT").focus(); return; }
    if (e.key === "Enter") {
      e.preventDefault();
      if (picked >= 0) { take(picked); return; }
      if (options.length && options[0].go !== undefined && !state.draft.length) { take(0); return; }
      shut();
      if ($("scQ").value.trim()) { const got = settleDraft(), last = got.filters.filter((f) => f.k).pop(); commit(); if (last) reveal(last.k); }
      return;
    }
    if (e.key === "Escape") { if (!list.hidden) { e.preventDefault(); shut(); return; } if ($("scQ").value || editing) { e.preventDefault(); if (putBack()) commit(); else ask(false); } }
  });
  $("scQx").addEventListener("pointerdown", (e) => e.preventDefault());
  strip.addEventListener("pointerdown", (e) => { if (state.draft.length && e.target.closest(".sc-cx")) e.preventDefault(); });
  $("scQx").addEventListener("click", () => { const was = editing; editing = null; state.draft = []; setWords(""); if (was) commit(); else ask(false); $("scQ").focus(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest("input, textarea, select, [contenteditable]")) return;
    e.preventDefault();
    $("scQ").focus();
    teach();
  }, true);

  const parseSort = (text) => String(text || "").split(",").map((x) => x.split(":")).filter(([k, d]) => (K.measureOf(k) || Object.hasOwn(FIELDS, k)) && (d === "1" || d === "-1")).slice(0, 4).map(([k, d]) => ({ k, d: Number(d) }));
  const isFirst = () => state.sort.length === 1 && state.sort[0].k === "mcap" && state.sort[0].d === -1;
  const enc = (s) => encodeURIComponent(s).replace(/%20/g, "+").replace(/%2C/g, ",").replace(/%3A/g, ":").replace(/%24/g, "$");
  function address() {
    const out = [], q = K.printQuery(state.filters);
    if (q) out.push("q=" + enc(q));
    if (!isFirst()) out.push("sort=" + state.sort.map((x) => x.k + ":" + x.d).join(","));
    if (state.pins.length) out.push("cols=" + state.pins.join(","));
    if (state.x !== AXES.x || state.y !== AXES.y) out.push("x=" + state.x, "y=" + state.y);
    if (state.map) out.push("map=1");
    if (state.on === "live") out.push("on=live");
    return out.join("&");
  }
  let wrote = null, pressed = 0, layer = 0, skipping = false, overdue = 0;
  const owed = [], place = (next) => location.pathname + location.search + (next ? "#" + next : "");
  function track(push, url) {
    if (!skipping) history[push ? "pushState" : "replaceState"](null, "", url);
    else if (push || !owed.length) owed.push([push, url]);
    else owed[owed.length - 1][1] = url;
  }
  function settle() { clearTimeout(overdue); skipping = false; for (const [push, url] of owed.splice(0)) track(push, url); }
  function stepBack() {
    if (skipping) { owed.pop(); return; }
    skipping = true;
    history.back();
    overdue = setTimeout(settle, 3000);
  }
  function write(push, keys) {
    const next = address();
    if (next === wrote) return;
    if (push) {
      const now = Date.now(), again = (keys && now - pressed < KEY_MS) || layer > 0;
      pressed = keys ? now : 0;
      track(!again, place(next));
      if (layer) layer = 2;
      wrote = next;
      keep(next);
    } else if (!dragging) { track(false, place(next)); wrote = next; }
  }
  function keep(text) { try { document.cookie = COOKIE + "=" + (text && text.length <= KEEP ? encodeURIComponent(text) + "; Max-Age=31536000" : "; Max-Age=0") + "; Path=/flows; SameSite=Lax"; } catch (_) { return; } }
  function kept() { const m = /(?:^|;\s*)fx_screen=([^;]*)/.exec(document.cookie || ""); try { return m ? decodeURIComponent(m[1]) : ""; } catch (_) { return ""; } }
  function restore(text) {
    const p = new URLSearchParams(text), got = read(p.get("q") || "", true), sort = parseSort(p.get("sort"));
    state.filters = got.filters;
    state.sort = sort.length ? sort : FIRST.slice();
    state.pins = String(p.get("cols") || "").split(",").filter((k, j, a) => K.measureOf(k) && a.indexOf(k) === j).slice(0, 8);
    const x = p.get("x"), y = p.get("y"), both = Boolean(K.measureOf(x) && K.measureOf(y) && x !== y);
    state.x = both ? x : AXES.x;
    state.y = both ? y : AXES.y;
    state.map = p.get("map") === "1";
    state.on = p.get("on") === "live" ? "live" : "close";
    state.draft = [];
    $("scQ").value = got.left.map((l) => l.text).join(", ");
    $("scQx").hidden = !$("scQ").value;
    say(got.left.length ? { left: got.left.map((l) => ({ ...l, open: false })), notes: [] } : null);
    wrote = address();
  }
  const fromHash = () => { restore(location.hash.slice(1)); lateSoon(); seatMap(); seatPrices(); ask(false); };
  window.addEventListener("popstate", () => {
    if (skipping) { settle(); return; }
    if (layer) {
      const moved2 = layer === 2;
      layer = 0;
      if ($("scSheet").open) $("scSheet").close();
      if (moved2) track(true, place(wrote));
      return;
    }
    fromHash();
  });
  window.addEventListener("pagehide", () => { if (!ctx.S) return; try { history.replaceState({ sc: { top: $("scRows").scrollTop, t: state.focus >= 0 ? ctx.S.t[state.focus] : null } }, ""); } catch (_) { return; } });

  let drawing = false;
  function seatMap() {
    const map = $("scMapP"), side = $("scSide"), main = $("scMain"), on = beside || state.map;
    if (beside && map.parentElement !== side) side.prepend(map);
    if (!beside && map.parentElement !== main) main.prepend(map);
    map.hidden = !on;
    $("scMap").setAttribute("aria-pressed", String(state.map));
    if (!on || !ctx.S) { if (scatter) scatter.close(); return; }
    if (scatter) { scatter.open(); return; }
    if (drawing) return;
    drawing = true;
    UI.defer("screen-map", { when: "now", el: map, label: "the scatter" }).then(() => { if (!K.parts.scatter) return; scatter = K.parts.scatter(ctx); if (beside || state.map) scatter.open(); });
  }
  $("scMap").addEventListener("click", () => { state.map = !state.map; write(true); seatMap(); ask(true); });
  Object.assign(ctx, { ask, write, axes(x, y) { state.x = x; state.y = y; write(true); ask(true); }, both(keys, list2) { state.filters = K.mergeFilters(state.filters.filter((f) => !keys.includes(f.k)), list2); commit(); }, show: (i) => table.reveal(i), begun: () => begin() });

  function openSheet(kind, title) {
    const d = $("scSheet"), body = $("scSheetB");
    sheet = kind;
    d.dataset.kind = kind;
    $("scSheetT").textContent = title;
    $("scSheetT").hidden = !title;
    $("scSheetC").textContent = "";
    d.setAttribute("aria-labelledby", kind === "rail" ? "scSheetT" : "scPkT");
    if (kind === "rail") { body.replaceChildren($("scIdx"), $("scMs")); count(); } else body.replaceChildren(pane.node);
    if (!d.open) {
      if (SMALL.matches && !layer) { track(true, skipping ? place(wrote) : location.href); layer = 1; }
      d.showModal();
      d.focus({ preventScroll: true });
    }
    if (kind !== "rail") pane.paint();
  }
  function grab(d) {
    let from = null;
    d.addEventListener("pointerdown", (e) => {
      if (!SMALL.matches || e.button > 0 || !e.target.closest(".sc-sh, .sc-ph") || e.target.closest("button, a")) return;
      from = { id: e.pointerId, y: e.clientY, t: e.timeStamp };
      d.setPointerCapture(e.pointerId);
    });
    d.addEventListener("pointermove", (e) => {
      if (!from || e.pointerId !== from.id) return;
      d.toggleAttribute("data-held", true);
      d.style.translate = `0 ${Math.max(0, e.clientY - from.y)}px`;
    });
    const end = (e) => {
      if (!from || e.pointerId !== from.id) return;
      const far = e.clientY - from.y, fast = far / Math.max(1, e.timeStamp - from.t);
      from = null;
      d.removeAttribute("data-held");
      d.style.translate = "";
      if (e.type === "pointerup" && (far > 140 || (far > 30 && fast > 0.6))) d.close();
    };
    d.addEventListener("pointerup", end);
    d.addEventListener("pointercancel", end);
  }
  grab($("scSheet"));
  $("scSheet").addEventListener("keydown", (e) => {
    if (sheet !== "peek" || e.target !== e.currentTarget) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); table.step(e.key === "ArrowDown" ? 1 : -1); }
    if (e.key === " ") { e.preventDefault(); $("scSheet").close(); }
  });
  $("scSheet").addEventListener("close", () => {
    if (sheet === "rail") $("scRail").append($("scIdx"), $("scMs"));
    sheet = null;
    if (layer === 1) stepBack();
    layer = 0;
    seat();
  });
  $("scSheetX").addEventListener("click", () => $("scSheet").close());
  let began = null;
  $("scSheet").addEventListener("pointerdown", (e) => { began = e.target; });
  $("scSheet").addEventListener("click", (e) => { if (e.target === e.currentTarget && began === e.target) e.currentTarget.close(); });
  $("scMeas").addEventListener("click", () => openSheet("rail", "Measures"));
  $("scCount").addEventListener("click", () => { if (!ctx.S) return; if (state.focus >= 0) focus(-1); if (!beside) openSheet("peek", ""); });
  function peek(force) {
    if (!force || beside || !ctx.S) return;
    openSheet("peek", "");
  }
  function seat() { if (beside && !sheet) { const a = $("scPeek"); if (!a.contains(pane.node)) a.replaceChildren(pane.node); if (ctx.S) pane.paint(); } }
  new ResizeObserver(() => {
    const on = $("scSide").offsetWidth > 0;
    if (on === beside) return;
    beside = on;
    if (on && sheet === "peek") $("scSheet").close();
    seat();
    seatMap();
  }).observe($("scSide"));

  const row = (title, sub, end, on) => { const b = h("button", { type: "button", class: "ui-exp-i sc-row" }, h("span", null, h("b", null, title), sub ? h("small", null, sub) : null), end === null ? null : h("em", null, end)); b.addEventListener("click", () => { UI.closeInfo(); on(); }); return b; };
  let twice = null, recount = () => undefined;
  window.addEventListener("pointerdown", (e) => { const b = e.target instanceof Element ? e.target.closest(".sc-act, .sc-named") : null; twice = b && b.getAttribute("aria-expanded") === "true" ? b : null; }, true);
  const menu = (id, title, list) => $(id).addEventListener("click", (e) => { if (ctx.S && twice !== e.currentTarget) UI.openInfo(e.currentTarget, { title, node: h("div", { class: "sc-menu", "data-of": id }, ...list()) }); twice = null; });
  menu("scNamed", "Screens", () => {
    const rows = K.NAMED_SCREENS.map((s) => [s, row(s.name, whyOf(s), sizeText(s), () => apply(s))]);
    recount = () => { for (const [s, el] of rows) if (el.isConnected) { el.lastElementChild.textContent = sizeText(s); el.querySelector("small").textContent = whyOf(s); } };
    readBefore().then(() => { if (!before.S) return; for (const [s, el] of rows) { const c = ctx.onLive() ? null : compared(read(s.q).filters); if (c && el.isConnected && !c.why) el.querySelector("small").after(h("small", null, changeText(c))); } });
    return [...shelved(), ...rows.map((r) => r[1])];
  });
  menu("scSort", "Sort by", () => {
    const now = state.sort[0], play = inPlay(), line = (m) => row(m.label, m.sub, now.k === m.k ? (now.d < 0 ? "high first" : "low first") : null, () => sortBy(m.k, false));
    const part = (name, list) => (list.length ? [h("h4", null, name), ...list.map(line)] : []);
    return [...part("In play", play.map(K.measureOf)), ...K.SCREEN_GROUPS.flatMap(([g, name]) => part(name, K.MEASURES.filter((m) => m.g === g && !play.includes(m.k) && K.columnOf(ctx.S, m.k).open)))];
  });
  const dealers = K.MEASURES.filter((m) => m.g === "deal" && m.note);
  $("fxTitle").after(UI.infoButton("the Screener", () => ({ title: "How to read it", sections: [
    { title: "Filters", lines: ["The plus counts the names a filter alone keeps out.", "Press its words to change it."] },
    { title: "Histograms", lines: ["Grey is every name. The white part passes every other filter.", "Bar height follows the square root. The end bars hold all beyond.", "The outlined bar counts names with no value."] },
    { title: "Scatter", lines: ["A light is a name, sized by market value.", "Drag across it to set both limits."] },
    { title: "Table and quick look", lines: ["The line under a figure is its place among all names.", "Nearly in holds names one filter short, within 10% of names.", "The light is the name, the bar is the set\u2019s median.", "Press a line of the quick look to read what it measures.", "Shift-click a second heading to sort by both."] },
    { title: "Dealers", lines: [...new Set(dealers.map((m) => m.note))].map((x, j) => (j ? "Delta and vanna: " + x[0].toLowerCase() + x.slice(1) : x)) },
    { title: "Words", lines: ["Ranges, ranks, sectors and names, joined with commas.", "A word it does not know refuses its whole clause."] },
    { title: "Keys", lines: ["Slash types, arrows move, Enter opens, Space peeks."] },
    { title: "Left out", lines: K.NOT_OFFERED.map(([name, reason]) => `${name}: ${reason}.`) },
  ] }), { small: true }));
  const copied = (text, done) => Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => { $("scCopy").toggleAttribute("data-done", true); setTimeout(() => $("scCopy").removeAttribute("data-done"), 1200); return done; }, () => "The browser refused to copy.").then(note);
  const OWN = ["zd", "f2", "f3"];
  function file(rows) {
    UI.defer("screen-file", { when: "now" }).then(() => {
      const cols = OWN.filter((k) => K.columnOf(ctx.S, k).open).map(K.measureOf);
      window.FlowsUI.exportCsv({ name: "flows-screen", asOf: universe.sessionDate, source: "Screener, " + (K.printQuery(shown) || "every name") + (ctx.onLive() ? ", live prices" : ""), rows,
        cols: [{ label: "Ticker", get: (i) => ctx.S.t[i] }, ...cols.map((m) => ({ label: m.label, unit: m.sub, get: (i) => { const v = K.columnOf(ctx.S, m.k).cells[i]; return v === v ? v / m.per : null; } }))] });
      answer(`A file of ${F.int(rows.length)} ${rows.length === 1 ? "ticker" : "tickers"} is saved.`);
    });
  }
  function mine(tickers2) {
    answer("Adding to My list\u2026");
    UI.defer("member", { when: "now", label: "Your list" }).then(async () => {
      const kit = window.FlowsUI.memberKit;
      if (!kit || !(await kit.ensure())) return "My list did not open. Try again.";
      const have = kit.S.names, fresh = tickers2.filter((t) => !have.includes(t)), room = kit.S.max - have.length;
      if (!fresh.length) return `Every one of the ${F.int(tickers2.length)} is in My list.`;
      if (fresh.length > room) return `My list has room for ${F.int(Math.max(0, room))} more. This screen holds ${F.int(fresh.length)}.`;
      const got = await kit.change((names2) => kit.model.union(names2, fresh));
      return got.ok ? `${F.int(fresh.length)} added to My list.` : got.text;
    }).then(answer);
  }
  menu("scCopy", "Export", () => {
    const rows = [...K.rowsOf(order, ctx.run.pass)], list2 = rows.map((i) => ctx.S.t[i]), many = `${F.int(rows.length)} ${rows.length === 1 ? "ticker" : "tickers"}`;
    return [
      row("Copy a link to this screen", "Filters, sort and columns travel in the address.", null, () => copied(location.href, "The link is copied.")),
      row(`Copy the ${many}`, "In the table\u2019s order, separated by commas.", null, () => copied(list2.join(", "), "The tickers are copied.")),
      row("Copy the question in words", K.printQuery(shown) || "No filter is set.", null, () => copied(K.printQuery(shown), "The words are copied.")),
      $("fxMember") ? row("Add these to My list", "It holds 200 names.", null, () => mine(list2)) : null,
      row("Save a file", `The ${many}, with the site\u2019s own measures.`, null, () => file(rows)),
    ].filter(Boolean);
  });

  function wait(text, again) {
    root.dataset.state = again ? "failed" : "pending";
    $("scNone").hidden = false;
    $("scNone").dataset.state = "none";
    $("scNone").replaceChildren(h("p", null, h("b", null, text)));
    if (again) $("scNone").append(h("button", { type: "button", class: "lx-btn", onclick: () => { $("scNone").dataset.state = "loading"; $("scNone").replaceChildren(h("p", null, "Loading the nightly universe\u2026")); root.dataset.state = "loading"; load(); } }, "Retry"));
    $("scStatus").textContent = text;
  }

  let closeS = null;
  const joined = () => (extras.x ? K.joinUniverse(universe, extras.x) : universe);
  function seatScreen(S) {
    if (dragging) { waiting = () => seatScreen(S); return; }
    const t = ctx.S && state.focus >= 0 ? ctx.S.t[state.focus] : null;
    ctx.S = S;
    ctx.run = K.makeRun(S);
    ctx.lit = null;
    ctx.links = relations ? K.linkScreen(S, relations) : null;
    ctx.stampNamed = (ctx.stampNamed || 0) + 1;
    for (const store of [texts, named]) store.clear();
    shapedAt = -1;
    ordered = "";
    sinceKey = "";
    sortTexts = names ? K.withNames(S, S.t.map(firm)) : S.text;
    state.focus = t && S.at.has(t) ? S.at.get(t) : -1;
    compute();
    rail.open();
    pane.reset();
    if (scatter) scatter.reset();
    table.refresh(K.rowsOf(order, ctx.run.pass));
    recount();
  }

  const switches = () => [...root.querySelectorAll(".sc-on")];
  function seatPrices() {
    const want = state.on === "live" && live ? "live" : "close";
    for (const box of switches()) {
      box.hidden = !live;
      for (const b of box.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.on === want));
    }
    const next = want === "live" ? K.openScreen(K.liveUniverse(joined(), live.rows, live.gone)) : closeS;
    if (!next || next === ctx.S) return;
    seatScreen(next);
    stamp();
  }
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-on]");
    if (!b || !b.closest(".sc-on") || state.on === b.dataset.on) return;
    state.on = b.dataset.on;
    write(true);
    seatPrices();
    ask(false);
  });

  let lapse = 0;
  function setLive(body, ff) {
    const was = live, state2 = ff ? ff.stateAt() : "stale";
    live = null;
    clearTimeout(lapse);
    const f = body && body.status === "ok" && state2 !== "stale" && state2 !== "pending" && Array.isArray(body.fields) && body.rows ? body.fields : null, px = f ? f.indexOf("px") : -1, chg = f ? f.indexOf("chg") : -1;
    if (px >= 0 && typeof body.session === "string" && body.session > universe.sessionDate) {
      const rows = new Map(), now = state2 !== "closed", read2 = body.fresh && body.fresh.readAt, day = F.day(body.session);
      for (const [t, r] of Object.entries(body.rows)) if (tickers.has(t) && r[px] > 0) rows.set(t, { px: r[px], chg: Number.isFinite(r[chg]) ? r[chg] : null });
      const passed = Array.isArray(universe.ahead) ? universe.ahead.indexOf(body.session) + 1 : 0;
      if (rows.size) live = { rows, now, gone: passed, session: body.session, said: now && read2 ? F.time(read2) : day, text: now ? `The running session of ${day}, for names on the live roster.` : `The session of ${day}, newer than the nightly run.` };
      if (live && ff.staleAt) lapse = setTimeout(() => setLive(null), Math.min(2e9, Math.max(0, ff.staleAt - ff.skewMs - Date.now())));
    }
    if (!live && !was) { if (state.on === "live" && body !== undefined) { state.on = "close"; write(false); note("No live prices now. This is the close."); } return; }
    const over = !live && state.on === "live";
    if (over) { state.on = "close"; write(false); note("Live prices stopped. This is the close."); }
    ctx.liveMark++;
    seatPrices();
    if (over || state.on === "live") ask(true); else { table.layout(); pane.paint(); }
  }

  function stamp() {
    const day = F.day(universe.sessionDate), read2 = universe.generatedAt ? F.time(universe.generatedAt) : "", on = ctx.onLive();
    put($("scStamp"), on ? `Live, ${live.said}` : `${day} close`);
    $("scStamp").title = on ? `${live.text} Every other measure is of the ${day} close.` : read2 ? `The nightly run read this at ${read2}.` : "";
  }

  function readExtras() {
    if (extras.state !== "idle") return;
    extras = { state: "loading", x: null };
    rail.late();
    fetch("/api/flows/universe-x", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((x) => {
      const u = K.joinUniverse(universe, x);
      extras = { state: u ? "ok" : "none", x: u ? x : null };
      if (!u) { rail.late(); ask(true); return; }
      closeS = K.extendScreen(closeS, u);
      if (state.on === "live" && live) seatPrices(); else seatScreen(closeS);
      ask(true);
    }, () => { extras = { state: "failed", x: null }; rail.late(); ask(true); });
  }
  const wantsLate = () => [...state.filters.map((f) => f.k), ...state.sort.map((s) => s.k), ...state.pins, state.x, state.y].some((k) => { const m = K.measureOf(k); return Boolean(m && m.late); });
  function lateSoon() { if (wantsLate()) readExtras(); }

  function begun(u) {
    universe = u;
    closeS = K.openScreen(u);
    if (!closeS) { wait("The nightly universe holds no names."); return; }
    tickers = closeS.at;
    root.dataset.state = "ok";
    const words = $("scQ").value;
    ctx.S = closeS;
    ctx.run = K.makeRun(closeS);
    sortTexts = closeS.text;
    restore(location.hash.length > 1 ? location.hash.slice(1) : kept());
    lateSoon();
    if (words.trim()) { $("scQ").value = words; typed(); }
    if (location.hash.length <= 1 && wrote) history.replaceState(null, "", place(wrote));
    compute();
    rail.open();
    stamp();
    seat();
    if (state.filters.some((f) => f.kind === "near")) related();
    paint(false);
    const was = history.state && history.state.sc;
    if (was) { if (ctx.S.at.has(was.t)) focus(ctx.S.at.get(was.t)); $("scRows").scrollTop = was.top; }
    seatMap();
    if (UI.freshness) UI.freshness({ sessionDate: u.sessionDate, generatedAt: u.generatedAt, source: "universe", primary: true });
    if (UI.asset) UI.asset.load().then(() => { names = true; ctx.nameMark++; sortTexts = K.withNames(ctx.S, ctx.S.t.map(firm)); table.refresh(); table.layout(); ask(true); });
    const later = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 300);
    if (state.on === "live") watch();
    later(() => { readExtras(); related(); watch(); });
  }

  function related() {
    if (ctx.linkState !== "idle") return;
    ctx.linkState = "loading";
    fetch("/api/flows/relations", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((rel) => {
      ctx.links = K.linkScreen(ctx.S, rel);
      relations = ctx.links ? rel : null;
      ctx.linkState = ctx.links ? "ok" : "failed";
      chipped = laid = "";
      ask(true);
    });
  }

  let watched = false;
  function watch() {
    if (watched) return;
    watched = true;
    UI.defer("screen-live", { when: "now" }).then(() => {
      const kit = window.FlowsUI;
      if (!kit.freshFrom || !kit.heartbeat) return;
      const get = () => fetch("/api/flows/lk?k=strips", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json().then((body) => setLive(body, kit.freshFrom(r))) : setLive(null))).catch(() => null);
      get().then(() => kit.heartbeat({ keys: ["strips"], page: "other", onChange: get }));
    });
  }

  function load() {
    fetch("/api/flows/universe", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => { if (!r.ok) throw Error(String(r.status)); return r.json(); })
      .then((u) => ({ u }), () => ({ u: null }))
      .then(({ u }) => {
        if (!u) wait("The nightly universe did not load.", true);
        else if (u.status === "pending") wait("The nightly universe has not been written yet.");
        else if (u.status !== "ok") wait("The nightly universe holds no names.");
        else begun(u);
      });
  }

  window.matchMedia("(forced-colors: active)").addEventListener("change", () => { rail.recolor(); if (scatter) scatter.recolor(); });
  load();
})();
