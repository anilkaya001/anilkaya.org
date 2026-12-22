(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit, root = document.getElementById("sc");
  if (!K || !root) return;

  const $ = (id) => document.getElementById(id);
  const { h, F } = UI;
  const COOKIE = "fx_screen", KEEP = 900, SMALL = window.matchMedia("(max-width: 767.98px)"), TOUCH = window.matchMedia("(pointer: coarse)"), TIGHT = window.matchMedia("(max-width: 379.98px)");
  const UNIT = { usd: "$", cap: "$", pct: "%", vol: "% a year", pts: "vol pts", tpts: "points", bp: "bp", adv: "% of volume", advx: "\u00d7 volume", x: "\u00d7", rx: "\u00d7", pctl: "of 100", idx: "of 100", sess: "sessions", days: "days", tday: "typical days" };
  const FIRST = [{ k: "mcap", d: -1 }];
  const FIELDS = { t: "Ticker", nm: "Company", sec: "Sector" };
  const QUIET = { now: false, said: "", text: "" };

  const state = { filters: [], draft: [], sort: FIRST.slice(), pins: [], focus: -1, x: "vrp", y: "ivp", map: false, screen: null };
  const texts = new Map(), plain = new Map();
  let held = null, dragging = false, late = 0, frame = 0, order = null, ordered = "", live = null, universe = null, sheet = null, tickers = null, shaped = null, shapedAt = -1, beside = $("scPeek").offsetWidth > 0;

  const ctx = {
    $, root, state, S: null, run: null, links: null, linkState: "idle", stamp: 0, nameMark: 0, liveMark: 0, kin: K.KIN,
    phone: () => SMALL.matches,
    peekShown: () => beside,
    busy: () => dragging,
    filters: () => shown,
    boundOf(k) { const at = shown.findIndex((f) => f.k === k); return at < 0 || !ctx.run.applied[at] ? null : ctx.run.bounds[at]; },
    company: (i) => (UI.asset ? UI.asset.name(ctx.S.t[i]) : null),
    sector: (i) => (ctx.S.sec[i] === K.NO_SECTOR ? null : K.sectorShort(ctx.S.sectors[ctx.S.sec[i]])),
    unit: (k) => UNIT[K.measureOf(k).kind],
    text: (k, i) => cached(texts, k, i, whole),
    bare: (k, i) => cached(plain, k, i, figure),
    said: (k, v) => K.printValue(v, k),
    pair: (k, a, b) => { const { per } = K.measureOf(k); return a === b ? K.printValue(a / per, k) : K.printRange(k, a / per, b / per); },
    tick: (k, c) => K.printValue(c / K.measureOf(k).per, k).replace(/ (?:pts|bp|sessions?|days?|typical days?)$/, ""),
    why, rangeText, brush, begin, commit, revert, drop, sortBy, pin, unpin, focus, peek, add, toggleSector, inPlay, reveal, namedNow, apply,
    named: () => K.NAMED_SCREENS.map((s) => ({ ...s, n: sizeOf(s) })),
    shape() { if (shapedAt !== ctx.stamp) { shapedAt = ctx.stamp; shaped = K.profileOf(ctx.S, ctx.run.rows, ctx.run.n); } return shaped; },
    middle(k) { const c = K.columnOf(ctx.S, k); return printed(k, K.middleOf(c, ctx.run.rows, ctx.run.n, ctx.shape()[c.at]) / K.measureOf(k).per); },
    liveOf: (t) => (live && live.rows.get(t)) || null,
    liveCount: () => { if (!live) return 0; let n = 0; for (const i of live.at) if (K.holds(ctx.run.pass, i)) n++; return n; },
    liveSaid: () => live || QUIET,
    alone: (f) => K.runScreen(ctx.S, [f], undefined, ctx.links).n,
    oneSector: () => shown.some((f) => f.kind === "sector" && f.in && f.in.length === 1),
  };
  let shown = [], waits = [];

  function cached(store, k, i, make) {
    let list = store.get(k);
    if (!list) { list = new Array(ctx.S.n); store.set(k, list); }
    return list[i] || (list[i] = make(k, i));
  }
  const share = (v, dp, plus) => F.pct(v / 100, dp, plus);
  function printed(k, v) {
    const { kind, dp, signed } = K.measureOf(k);
    if (kind === "usd") return F.px(v, dp);
    if (kind === "cap") return v > 0 ? F.money(v) : "<$50M";
    if (kind === "pct" || kind === "vol" || kind === "adv") return share(v, dp, signed);
    if (kind === "pts" || kind === "tpts") return F.signed(v, dp) + " pts";
    if (kind === "bp") return F.signed(v, dp) + " bp";
    if (kind === "advx") return F.signed(v, dp) + "\u00d7";
    if (kind === "x" || kind === "rx") return F.px(v, dp) + "\u00d7";
    if (kind === "tday") return signed ? F.signed(v, dp) : F.px(v, dp);
    return F.int(v);
  }
  function whole(k, i) { const v = K.columnOf(ctx.S, k).cells[i] / K.measureOf(k).per; return k === "ed" ? due(i, v) : printed(k, v); }
  function figure(k, i) { return whole(k, i).replace(/^([+\u2212]?)\$/, "$1").replace(/(?:%|\u00d7| pts| bp)$/, ""); }
  function due(i, v) {
    const later = universe.edUnstated && universe.edUnstated[ctx.S.t[i]], day = Array.isArray(universe.ahead) && v >= 1 ? universe.ahead[v - 1] : null;
    if (later > v) return `${F.int(v)} or ${F.int(later)}`;
    return day ? `${F.int(v)}, ${F.day(day)}` : F.int(v);
  }
  function why(k, i) {
    if (k === "ed") return "no report date";
    if (k === "rd") return "no report with a stated hour";
    const m = K.measureOf(k), from = (m.from || []).find((x) => !(K.columnOf(ctx.S, x).cells[i] === K.columnOf(ctx.S, x).cells[i]));
    if (from === "sig" || k === "sig" || k === "f2" || k === "f3") return "too little price history";
    return "the feed gave no value";
  }

  function rangeText(k) {
    const at = shown.findIndex((f) => f.k === k), f = shown[at], b = ctx.run.bounds[at], { per } = K.measureOf(k);
    if (!f || !b) return "";
    if (f.kind === "top") return `${f.side === "bottom" ? "bottom" : "top"} ${f.n || F.px(f.p, f.p % 1 ? 1 : 0) + "%"}, ${f.side === "bottom" ? "to" : "from"} ${K.printValue((f.side === "bottom" ? b.hi : b.lo) / per, k)}`;
    if (f.lo !== null && f.hi !== null) return K.printRange(k, f.lo, f.hi);
    return f.lo !== null ? `${f.loOpen ? "over" : "from"} ${K.printValue(f.lo, k)}` : `${f.hiOpen ? "under" : "to"} ${K.printValue(f.hi, k)}`;
  }

  function inPlay() {
    const out = [];
    for (const f of shown) if (f.k && !out.includes(f.k)) out.push(f.k);
    for (const { k } of state.sort) if (K.measureOf(k) && !out.includes(k)) out.push(k);
    for (const k of state.pins) if (!out.includes(k)) out.push(k);
    return out.filter((k) => K.columnOf(ctx.S, k).open);
  }

  const rail = K.parts.rail(ctx), table = K.parts.table(ctx), pane = K.parts.peek(ctx);

  function compute() {
    if (!ctx.S) return;
    shown = K.mergeFilters(state.filters, state.draft);
    ctx.run = K.runScreen(ctx.S, shown, ctx.run || K.makeRun(ctx.S), ctx.links);
    ctx.stamp++;
    const key = JSON.stringify(state.sort) + ctx.nameMark;
    if (key !== ordered) { ordered = key; order = K.orderOf(ctx.S, state.sort, sortTexts); }
  }
  let sortTexts;

  function paint(keep) {
    if (!ctx.S) return;
    compute();
    rail.paint();
    table.show(K.rowsOf(order, ctx.run.pass), keep);
    count();
    chips();
    pane.paint();
    if (scatter) scatter.paint();
    waits.forEach((f) => f());
    waits = [];
  }
  const ask = (keep) => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; paint(keep); }); };

  const put = (el, text) => { if (el.firstChild.data !== text) el.firstChild.data = text; };
  function count() {
    const n = ctx.run.n, all = ctx.S.n, [b, s] = $("scCount").children, text = F.int(n);
    put(b, text);
    const rest = n === all && !shown.length ? "names" : `of ${F.int(all)} names`;
    put(s, TIGHT.matches ? rest.replace(/^(of .*) names$/, "$1") : rest);
    if (sheet === "rail") $("scSheetC").textContent = `${text} ${rest}`;
    const none = $("scNone"), was = none.contains(document.activeElement);
    if (none.hidden !== n > 0) none.hidden = n > 0;
    if (!n) empty(none); else if (was) $("scT").focus({ preventScroll: true });
    clearTimeout(late);
    late = setTimeout(() => { $("scStatus").textContent = `${text} ${rest}${shown.length ? " pass" : ""}.`; }, 700);
  }

  function empty(none) {
    const best = shown.map((f, j) => [f, ctx.run.without[j]]).sort((a, b) => b[1] - a[1])[0], one = best && best[1];
    const text = one ? `Without \u201c${K.printFilter(best[0])}\u201d, ${F.int(one)} ${one === 1 ? "does" : "do"}` : "Clear every filter";
    if (none.lastElementChild && none.lastElementChild.textContent === text) return;
    none.replaceChildren(h("p", null, h("b", null, "No name passes every filter.")), h("button", { type: "button", class: "fm-act", onclick: one ? () => remove(K.filterId(best[0])) : clear }, text));
  }

  let chipped = "", laid = "", known = [];
  const strip = $("scChips"), wipe = h("button", { type: "button", class: "sc-link sc-clear", hidden: "", onclick: () => clear() }, "Clear");
  strip.after(wipe);
  const edges = () => { const x = strip.scrollLeft, end = strip.scrollWidth - strip.clientWidth, more = (x > 1 ? "l" : "") + (x < end - 1 ? "r" : ""); if ((strip.dataset.more || "") === more) return; if (more) strip.dataset.more = more; else delete strip.dataset.more; };
  strip.addEventListener("scroll", edges, { passive: true });
  strip.addEventListener("wheel", (e) => { if (strip.scrollWidth <= strip.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); strip.scrollLeft += e.deltaY; }, { passive: false });
  new ResizeObserver(edges).observe(strip);
  const more = (j) => (ctx.run.applied[j] && ctx.run.without[j] > ctx.run.n ? "+" + F.int(ctx.run.without[j] - ctx.run.n) : "");
  function chips() {
    const box = strip, draft = new Set(state.draft.map(K.filterId)), ids = shown.map(K.filterId);
    const key = JSON.stringify([shown, [...draft], shown.map((f, j) => more(j)), ctx.run.applied]);
    if (key === chipped) return;
    chipped = key;
    const lay = JSON.stringify([ids, [...draft], ctx.run.applied]);
    if (lay === laid && shown.length) {
      shown.forEach((f, j) => { const el = box.children[j], text = K.printFilter(f); put(el.firstChild, text); put(el.firstChild.lastChild, more(j)); el.lastChild.setAttribute("aria-label", `Remove ${text}`); });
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
    const fresh = known.length ? ids.findIndex((id) => !known.includes(id)) : -1;
    known = ids;
    wipe.hidden = !shown.length;
    requestAnimationFrame(edges);
    if (!shown.length) { box.dataset.kind = "named"; box.replaceChildren(h("p", { class: "sc-hint" }, "Drag across any histogram, or type the question above."), ...K.NAMED_SCREENS.map(pill)); back(); return; }
    box.dataset.kind = "chips";
    box.replaceChildren(...shown.map((f, j) => {
      const text = K.printFilter(f), on = ctx.run.applied[j], now = () => shown.find((x) => K.filterId(x) === ids[j]) || f;
      const say = h("button", { type: "button", class: "sc-ct", title: on ? "Change this filter in words" : off(f), onclick: () => edit(now()) }, text, h("small", { title: "More names pass without this filter" }, document.createTextNode(more(j))));
      const x = h("button", { type: "button", class: "sc-cx", "aria-label": `Remove ${text}`, onclick: () => remove(ids[j]) }, UI.glyph("x"));
      return h("span", { class: "ui-tag sc-chip", "data-id": ids[j], "data-draft": draft.has(ids[j]) ? "" : null, "data-off": on ? null : "" }, say, x);
    }));
    if (fresh >= 0) { const far = box.children[fresh].getBoundingClientRect().right - box.getBoundingClientRect().right; if (far > 0) box.scrollLeft += far + 32; }
    back();
  }
  const off = (f) => (f.kind === "near" ? (ctx.linkState === "loading" ? "Related names are loading." : "Related names did not load, so this filter is not applied.") : "This measure was not published tonight, so the filter is not applied.");

  const named = new Map();
  function read(q, strict) { return K.parseQuery(q, { tickers, strict: strict === true }); }
  let editing = null;
  function sizeOf(s) {
    if (!named.has(s.id)) named.set(s.id, K.runScreen(ctx.S, read(s.q).filters).n);
    return named.get(s.id);
  }
  const pill = (s) => h("span", { class: "sc-hold" }, h("button", { type: "button", class: "ui-tag sc-pill", title: s.why, onclick: () => apply(s) }, s.name, h("small", null, F.int(sizeOf(s)))));
  function apply(s) {
    state.filters = read(s.q).filters;
    state.sort = parseSort(s.sort);
    state.draft = [];
    state.focus = -1;
    setWords("");
    commit();
    const lead = state.filters.find((f) => f.k);
    if (lead) reveal(lead.k);
  }
  function namedNow() {
    const q = K.printQuery(shown);
    return K.NAMED_SCREENS.find((s) => K.printQuery(read(s.q).filters) === q) || null;
  }

  function begin() { held = state.filters; dragging = true; if (state.draft.length) settleDraft(); }
  function brush(k, lo, hi) {
    const at = state.filters.findIndex((f) => f.k === k), f = lo === null && hi === null ? null : { kind: "range", k, lo, hi, loOpen: false, hiOpen: false };
    const next = state.filters.slice();
    if (f && at >= 0) next[at] = f; else if (f) next.push(f); else if (at >= 0) next.splice(at, 1);
    state.filters = next;
    write(false);
    ask(false);
  }
  function commit(quiet) { dragging = false; held = null; write(true, quiet); ask(false); }
  function revert() { if (held) state.filters = held; held = null; dragging = false; write(false); ask(false); }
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

  const setWords = (text) => { $("scQ").value = text; $("scQx").hidden = !text; shut(); say(null); };
  function say(got) {
    const box = $("scSaid"), left = got && got.left[0];
    box.dataset.kind = left ? (left.open ? "open" : "bad") : "";
    const text = left ? (left.open ? left.say || "" : `\u201c${left.text}\u201d is not understood. ${left.say || ""}`.trim()) : got ? got.notes.join(" ") : "";
    if (box.textContent !== text) box.textContent = text;
  }
  function typed() {
    const q = $("scQ").value, loose = read(q), got = loose.left.every((l) => l.end >= q.trimEnd().length) ? loose : read(q, true);
    $("scQx").hidden = !q;
    state.draft = got.filters;
    offer(q, got);
    say(options.length && got.left.length === 1 && !got.left[0].open ? { left: [], notes: got.notes } : got);
    ask(false);
    return got;
  }
  function settleDraft() {
    const got = read($("scQ").value, true);
    editing = null;
    state.filters = K.mergeFilters(state.filters, got.filters);
    if (got.sort) state.sort = got.sort;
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
  function offer(q, got) {
    const tail = K.tailOf(q, got), out = [];
    const named = ctx.S && !tail.text ? ctx.S.at.get(q.trim().toUpperCase()) : undefined;
    if (named !== undefined) out.push({ text: ctx.S.t[named], hint: ctx.company(named) || "", go: named });
    if (tail.text && ctx.S) {
      const up = tail.text.trim().toUpperCase(), row = ctx.S.at.get(up);
      if (row !== undefined) out.push({ text: up, hint: ctx.company(row) || "", go: row });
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
    if (o.go !== undefined) { state.draft = []; setWords(""); show(o.go); return; }
    q.value = q.value.slice(0, o.at) + o.text + (o.more ? " " : "");
    q.focus();
    q.setSelectionRange(q.value.length, q.value.length);
    typed();
    if (!o.more) shut();
  }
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
    if (e.key === "Escape") { if (!list.hidden) { e.preventDefault(); shut(); return; } if ($("scQ").value || editing) { e.preventDefault(); const f = editing; editing = null; state.draft = []; setWords(""); if (f) add([f]); else ask(false); } }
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
  });

  const parseSort = (text) => String(text || "").split(",").map((x) => x.split(":")).filter(([k, d]) => (K.measureOf(k) || Object.hasOwn(FIELDS, k)) && (d === "1" || d === "-1")).slice(0, 4).map(([k, d]) => ({ k, d: Number(d) }));
  const isFirst = () => state.sort.length === 1 && state.sort[0].k === "mcap" && state.sort[0].d === -1;
  const enc = (s) => encodeURIComponent(s).replace(/%20/g, "+").replace(/%2C/g, ",").replace(/%3A/g, ":").replace(/%24/g, "$");
  function address() {
    const out = [], q = K.printQuery(state.filters);
    if (q) out.push("q=" + enc(q));
    if (!isFirst()) out.push("sort=" + state.sort.map((x) => x.k + ":" + x.d).join(","));
    if (state.pins.length) out.push("cols=" + state.pins.join(","));
    if (state.map) out.push("x=" + state.x, "y=" + state.y);
    return out.join("&");
  }
  let wrote = null;
  function write(push) {
    const next = address();
    if (next === wrote) return;
    const url = location.pathname + location.search + (next ? "#" + next : "");
    if (push) { history.pushState(null, "", url); wrote = next; keep(next); } else if (!dragging) { history.replaceState(null, "", url); wrote = next; }
  }
  function keep(text) { try { document.cookie = COOKIE + "=" + (text && text.length <= KEEP ? encodeURIComponent(text) + "; Max-Age=31536000" : "; Max-Age=0") + "; Path=/flows; SameSite=Lax"; } catch (_) { return; } }
  function kept() { const m = /(?:^|;\s*)fx_screen=([^;]*)/.exec(document.cookie || ""); try { return m ? decodeURIComponent(m[1]) : ""; } catch (_) { return ""; } }
  function restore(text) {
    const p = new URLSearchParams(text), got = read(p.get("q") || "", true), sort = parseSort(p.get("sort"));
    state.filters = got.filters;
    state.sort = sort.length ? sort : FIRST.slice();
    state.pins = String(p.get("cols") || "").split(",").filter((k, j, a) => K.measureOf(k) && a.indexOf(k) === j).slice(0, 8);
    const x = p.get("x"), y = p.get("y");
    state.map = Boolean(K.measureOf(x) && K.measureOf(y));
    if (state.map) { state.x = x; state.y = y; }
    state.draft = [];
    $("scQ").value = got.left.map((l) => l.text).join(", ");
    $("scQx").hidden = !$("scQ").value;
    say(got.left.length ? got : null);
    wrote = address();
  }
  const fromHash = () => { restore(location.hash.slice(1)); toggleMap(state.map, true); ask(false); };
  window.addEventListener("popstate", fromHash);
  window.addEventListener("pagehide", () => { if (!ctx.S) return; try { history.replaceState({ sc: { top: $("scRows").scrollTop, t: state.focus >= 0 ? ctx.S.t[state.focus] : null } }, ""); } catch (_) { return; } });

  let scatter = null;
  function toggleMap(on, quiet) {
    state.map = on;
    $("scMap").setAttribute("aria-pressed", String(on));
    $("scMapP").hidden = !on;
    root.toggleAttribute("data-map", on);
    if (!quiet) write(true);
    if (!on) { if (scatter) scatter.close(); return; }
    if (scatter) { scatter.open(); return; }
    UI.defer("screen-map", { when: "now", el: $("scMapP"), label: "the scatter" }).then(() => { if (!K.parts.scatter) return; scatter = K.parts.scatter(ctx); if (state.map && ctx.S) scatter.open(); });
  }
  $("scMap").addEventListener("click", () => { toggleMap(!state.map); ask(true); });
  Object.assign(ctx, { ask, write, toggleMap, axes(x, y) { state.x = x; state.y = y; write(true); ask(true); }, both(keys, list2) { state.filters = K.mergeFilters(state.filters.filter((f) => !keys.includes(f.k)), list2); commit(); }, show: (i) => table.reveal(i) });

  function openSheet(kind, title) {
    const d = $("scSheet"), body = $("scSheetB");
    sheet = kind;
    d.dataset.kind = kind;
    $("scSheetT").textContent = title;
    $("scSheetT").hidden = !title;
    $("scSheetC").textContent = "";
    d.setAttribute("aria-labelledby", kind === "rail" ? "scSheetT" : "scPkT");
    if (kind === "rail") { body.replaceChildren($("scIdx"), $("scMs")); count(); } else body.replaceChildren(pane.node);
    if (!d.open) { d.showModal(); d.focus({ preventScroll: true }); }
    if (kind !== "rail") pane.paint();
  }
  function grab(d) {
    let from = null;
    d.addEventListener("pointerdown", (e) => {
      if (!SMALL.matches || e.button > 0 || !e.target.closest(".sc-gr, .sc-sh, .sc-ph") || e.target.closest("button, a")) return;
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
    seat();
  });
  $("scSheetX").addEventListener("click", () => $("scSheet").close());
  $("scSheet").addEventListener("click", (e) => { if (e.target === $("scSheet")) $("scSheet").close(); });
  $("scMeas").addEventListener("click", () => openSheet("rail", "Measures"));
  function peek(force) {
    if (!force || beside || !ctx.S) return;
    openSheet("peek", "");
  }
  function seat() { if (beside && !sheet) { const a = $("scPeek"); if (!a.contains(pane.node)) a.replaceChildren(pane.node); if (ctx.S) pane.paint(); } }
  new ResizeObserver(() => {
    const on = $("scPeek").offsetWidth > 0;
    if (on === beside) return;
    beside = on;
    if (on && sheet === "peek") $("scSheet").close();
    seat();
  }).observe($("scPeek"));

  const row = (title, sub, end, on) => { const b = h("button", { type: "button", class: "ui-exp-i sc-row" }, h("span", null, h("b", null, title), sub ? h("small", null, sub) : null), end === null ? null : h("em", null, end)); b.addEventListener("click", () => { UI.closeInfo(); on(); }); return b; };
  let twice = null;
  window.addEventListener("pointerdown", (e) => { const b = e.target instanceof Element ? e.target.closest(".sc-act") : null; twice = b && b.getAttribute("aria-expanded") === "true" ? b : null; }, true);
  const menu = (id, title, list) => $(id).addEventListener("click", (e) => { if (ctx.S && twice !== e.currentTarget) UI.openInfo(e.currentTarget, { title, node: h("div", { class: "sc-menu" }, ...list()) }); twice = null; });
  menu("scNamed", "Screens", () => K.NAMED_SCREENS.map((s) => row(s.name, s.why, F.int(sizeOf(s)), () => apply(s))));
  menu("scSort", "Sort by", () => {
    const now = state.sort[0], play = inPlay(), line = (m) => row(m.label, m.sub, now.k === m.k ? (now.d < 0 ? "high first" : "low first") : null, () => sortBy(m.k, false));
    const part = (name, list) => (list.length ? [h("h4", null, name), ...list.map(line)] : []);
    return [...part("In play", play.map(K.measureOf)), ...K.SCREEN_GROUPS.flatMap(([g, name]) => part(name, K.MEASURES.filter((m) => m.g === g && !play.includes(m.k) && K.columnOf(ctx.S, m.k).open)))];
  });
  $("fxTitle").after(UI.infoButton("the Screener", () => ({ title: "How to read it", sections: [
    { title: "Histograms", lines: ["Grey bars are every name; blue bars pass every other filter.", "Bar height follows the square root, so small groups stay visible.", "The end bars also hold values past the printed range.", "The outlined bar at the right counts names with no value."] },
    { title: "Table", lines: ["The line under a figure is its percentile among all names.", "Shift-click a second heading to sort by both."] },
    { title: "Quick look", lines: ["Each track runs from the 5th to the 95th percentile.", "The blue mark is the set's median; the diamond is the name."] },
    { title: "Words", lines: ["Ranges, ranks, sectors and names, joined with commas.", "Words it does not know are named, never guessed."] },
    { title: "Keys", lines: ["Slash types, arrows move, Enter opens, Space peeks."] },
    { title: "Left out", lines: K.NOT_OFFERED.map(([name, reason]) => `${name}: ${reason}.`) },
  ] }), { small: true }));
  const copied = (text, done) => Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => { $("scCopy").toggleAttribute("data-done", true); setTimeout(() => $("scCopy").removeAttribute("data-done"), 1200); return done; }, () => "The browser refused to copy.").then((text2) => { UI.announce(text2); $("scSaid").dataset.kind = ""; $("scSaid").textContent = text2; });
  menu("scCopy", "Copy", () => {
    const names = [...K.rowsOf(order, ctx.run.pass)].map((i) => ctx.S.t[i]);
    return [
      row("A link to this screen", "Filters, sort and columns travel in the address.", null, () => copied(location.href, "The link is copied.")),
      row(`The ${F.int(names.length)} ${names.length === 1 ? "ticker" : "tickers"}`, "In the table's order, separated by commas.", null, () => copied(names.join(", "), "The tickers are copied.")),
      row("The question in words", K.printQuery(shown) || "No filter is set.", null, () => copied(K.printQuery(shown), "The words are copied.")),
    ];
  });

  function wait(text, again) {
    root.dataset.state = again ? "failed" : "pending";
    $("scNone").hidden = false;
    $("scNone").replaceChildren(h("p", null, h("b", null, text)));
    if (again) $("scNone").append(h("button", { type: "button", class: "fm-act", onclick: () => { $("scNone").replaceChildren(h("p", null, "Loading the nightly universe\u2026")); root.dataset.state = "loading"; load(); } }, "Retry"));
    $("scStatus").textContent = text;
  }

  let lapse = 0;
  function setLive(body, ff) {
    const was = live, state = ff ? ff.stateAt() : "stale";
    live = null;
    clearTimeout(lapse);
    const f = body && body.status === "ok" && state !== "stale" && state !== "pending" && Array.isArray(body.fields) && body.rows ? body.fields : null, px = f ? f.indexOf("px") : -1, chg = f ? f.indexOf("chg") : -1;
    if (px >= 0 && typeof body.session === "string" && body.session > universe.sessionDate) {
      const rows = new Map(), at = [], now = state !== "closed", read2 = body.fresh && body.fresh.readAt, day = F.day(body.session);
      for (const [t, r] of Object.entries(body.rows)) if (ctx.S.at.has(t) && r[px] > 0) { rows.set(t, { px: r[px], chg: Number.isFinite(r[chg]) ? r[chg] : null }); at.push(ctx.S.at.get(t)); }
      if (rows.size) live = { rows, at, now, said: now && read2 ? F.time(read2) : day, text: now ? `The running session of ${day}, for names on the live roster.` : `The session of ${day}, newer than the nightly run.` };
      if (live && ff.staleAt) lapse = setTimeout(() => setLive(null), Math.min(2e9, Math.max(0, ff.staleAt - ff.skewMs - Date.now())));
    }
    if (live || was) { ctx.liveMark++; table.layout(); pane.paint(); }
  }

  function stamp() {
    const day = F.day(universe.sessionDate), read2 = universe.generatedAt ? F.time(universe.generatedAt) : "";
    $("scStamp").replaceChildren(h("span", null, h("span", { class: "o" }, "Close of "), h("b", null, day)), read2 ? h("span", { class: "r" }, ` \u00b7 read ${read2}`) : "");
    $("scStamp").title = read2 ? `The nightly run read this at ${read2}.` : "";
  }

  function begun(u) {
    universe = u;
    ctx.S = K.openScreen(u);
    if (!ctx.S) { wait("The nightly universe holds no names."); return; }
    tickers = ctx.S.at;
    sortTexts = ctx.S.text;
    root.dataset.state = "ok";
    rail.open();
    const words = $("scQ").value;
    restore(location.hash.length > 1 ? location.hash.slice(1) : kept());
    if (words.trim()) { $("scQ").value = words; typed(); }
    if (location.hash.length <= 1 && wrote) history.replaceState(null, "", location.pathname + location.search + "#" + wrote);
    stamp();
    seat();
    if (state.filters.some((f) => f.kind === "near")) related();
    paint(false);
    const was = history.state && history.state.sc;
    if (was) { if (ctx.S.at.has(was.t)) focus(ctx.S.at.get(was.t)); $("scRows").scrollTop = was.top; }
    if (state.map) toggleMap(true, true);
    if (UI.freshness) UI.freshness({ sessionDate: u.sessionDate, generatedAt: u.generatedAt, source: "universe", primary: true });
    if (UI.asset) UI.asset.load().then(() => { ctx.nameMark++; sortTexts = K.withNames(ctx.S, ctx.S.t.map((t) => UI.asset.name(t))); table.refresh(); table.layout(); ask(true); });
    const later = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 300);
    later(() => { related(); watch(); });
  }

  function related() {
    if (ctx.linkState !== "idle") return;
    ctx.linkState = "loading";
    fetch("/api/flows/relations", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((rel) => {
      ctx.links = K.linkScreen(ctx.S, rel);
      ctx.linkState = ctx.links ? "ok" : "failed";
      chipped = laid = "";
      ask(true);
    });
  }

  function watch() {
    UI.defer("screen-live", { when: "now" }).then(() => {
      const kit = window.FlowsUI;
      if (!kit.freshFrom || !kit.heartbeat) return;
      const get = () => fetch("/api/flows/lk?k=strips", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json().then((body) => setLive(body, kit.freshFrom(r))) : null)).catch(() => null);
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
