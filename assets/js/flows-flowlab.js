(() => {
  "use strict";

  const UI = window.FlowsUI;
  const root = document.getElementById("flMain");
  if (!UI || !root || !UI.lux || !UI.luxTable || !UI.labScene) return;
  const { h, s, DASH, F } = UI, { hue, hot, beam, f1, f3, rule, fig, median } = UI.lux, { table: luxTable, cell, put, box } = UI.luxTable, SCENE = UI.labScene;
  const $ = (id) => document.getElementById(id);
  let COPY = {};
  try { COPY = JSON.parse($("flCopy").textContent); } catch { COPY = {}; }
  const STATES = COPY.states || {}, CHIPS = COPY.chips || {}, MAP = COPY.stateMap || {}, WHY = COPY.why || {}, LAB = COPY.labels || {}, NOTES = COPY.notes || {};
  const CLASSES = COPY.classes || {}, WHYS = COPY.whys || {}, ERRS = COPY.errors || {}, SAY = COPY.say || {}, FACT = COPY.facts || {}, HEAD = COPY.heads || {}, OLD = COPY.oldViews || {}, VENUE = COPY.venues || {};
  const VIEWS = (COPY.tabs || []).map((t) => t.id);
  const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/, OSI_RE = /^[A-Z][A-Z0-9]{0,5}\d{6}[CP]\d{8}$/, DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const RANK_KEYS = ["premium", "voi", "nameShare", "askLo", "sweepShare"];
  const GROUP_NAMES = ["airline", "bank", "basic materials", "china", "communication services", "consumer cyclical", "consumer defensive", "crypto", "cyber", "energy",
    "financial services", "gas", "gold", "healthcare", "industrials", "mag7", "oil", "real estate", "refiners", "reit", "semi", "silver", "technology", "uranium", "utilities"];
  const MINUTE = 60000, NARROW = matchMedia("(max-width: 899px)");
  const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m));
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const money = (cents, signed) => (num(cents) === null ? DASH : F.money(cents / 100, signed === true));
  const pct0 = (v) => (num(v) === null ? DASH : F.pct(v, 0));
  const times = (v) => (num(v) === null ? DASH : v >= 100 ? F.int(v) + "×" : F.px(v, v >= 10 ? 1 : 2) + "×");
  const GROUP_SAID = { mag7: "Mag 7", reit: "REIT" };
  const titleCase = (g) => GROUP_SAID[g] || g.replace(/\b\w/g, (c) => c.toUpperCase());
  const nowMs = () => Date.now();
  const tell = (text, vars) => String(text || "").split(/(\{\w+\})/).filter(Boolean).map((q) => (/^\{\w+\}$/.test(q) ? h("b", null, vars[q.slice(1, -1)]) : q));

  const S = { tab: "screen", t: "", auto: "", c: "", preset: "premium", expiry: null, basis: "dir", otm: false, group: "", seq: 0, loaded: {}, sorted: "premium" };
  const DATA = {}, ALL = {}, LISTS = {};
  let field = null, litField = null, strikeScene = null;

  function rankValue(row, key) {
    return key === "premium" ? row.premC : row.ratios[key];
  }

  function rank(rows, key) {
    const k = RANK_KEYS.indexOf(key) >= 0 ? key : "premium";
    const have = [];
    const lack = [];
    for (const r of rows) {
      const v = rankValue(r, k);
      (typeof v === "number" && Number.isFinite(v) ? have : lack).push(r);
    }
    const byPrem = (a, b) => (b.premC - a.premC) || (a.c < b.c ? -1 : a.c > b.c ? 1 : 0);
    have.sort((a, b) => (rankValue(b, k) - rankValue(a, k)) || byPrem(a, b));
    lack.sort(byPrem);
    return { rows: have.concat(lack), unranked: lack.length };
  }

  const chipEl = (code) => h("span", { class: "ds-st", "data-s": MAP[code] || "quiet", "data-code": code }, h("i", { "aria-hidden": "true" }), CHIPS[code] || code);
  const stateBlock = (code, vars) => h("div", { class: "fl-state", "data-code": code, role: "status" }, chipEl(code), h("span", { class: "fl-state-t" }, fill(STATES[code] || "", vars)));
  const emptyBlock = (text) => h("div", { class: "fl-state", "data-code": "ask", role: "status" }, h("span", { class: "fl-state-t" }, text));
  const topBlock = (code, text) => h("p", { class: "fl-state-top", "data-code": code }, text);
  const waitBlock = (text) => h("p", { class: "fl-wait", role: "status" }, text || STATES.loading);
  const stateOfPart = (p) => {
    if (!p) return null;
    if (p.read && CLASSES[p.read.class]) return CLASSES[p.read.class];
    if (!p.why) return null;
    return WHYS[p.why] || "unshaped";
  };
  const dayWord = (d) => (DAY_RE.test(d || "") ? F.day(d) : DASH);
  const varsOf = (p) => ({ status: p && p.read && num(p.read.status) !== null ? p.read.status : DASH, date: p ? dayWord(p.date) : DASH });
  const partBlock = (p) => stateBlock(stateOfPart(p) || "failed", varsOf(p));
  const stateText = (p) => fill(STATES[stateOfPart(p) || "failed"] || "", varsOf(p));
  const sessionOf = (b) => dayWord(b && typeof b.sessionDate === "string" ? b.sessionDate : b && typeof b.session === "string" ? b.session : null);
  const reasonText = (code) => {
    const st = CLASSES[code] || ERRS[code] || WHYS[code];
    return st && STATES[st] ? " " + STATES[st] : "";
  };

  const bodyOf = (id) => $(id + "B");
  function slotOf(id) {
    const b = bodyOf(id);
    let q = b.querySelector(":scope > .fl-slot");
    if (!q) { q = h("div", { class: "fl-slot" }); b.prepend(q); }
    return q;
  }
  function say(id, node) {
    slotOf(id).replaceChildren(...(node ? [node] : []));
    bodyOf(id).toggleAttribute("data-off", !!node);
    const all = $(id + "M");
    if (all && node) all.hidden = true;
    if (node) note(id, "");
  }
  function note(id, parts) {
    const n = $(id + "N");
    if (n) n.replaceChildren(...(Array.isArray(parts) ? parts : [parts]).filter((x) => x !== null && x !== undefined && x !== ""));
  }
  const meta = (id, text) => { const el = $(id + "S"); if (el && el.textContent !== text) el.textContent = text; };

  function banners(id, rec) {
    if (!rec || !rec.body) return;
    const at = rec.body.asOf ? F.time(rec.body.asOf) : rec.body.generatedAt ? F.time(rec.body.generatedAt) : DASH;
    const top = [];
    if (rec.throttled) top.push(topBlock("throttled", fill(STATES.throttled, { TRT: at })));
    else if (rec.stale) top.push(topBlock("kept", fill(STATES.kept, { TRT: at }) + reasonText(rec.stale)));
    if (rec.held) top.push(rec.held === "quiet" ? topBlock("stored", fill(STATES.stored, { date: sessionOf(rec.body) })) : topBlock("earlier", fill(STATES.earlier, { date: sessionOf(rec.body) }) + reasonText(rec.held)));
    if (top.length) slotOf(id).replaceChildren(...top);
  }

  const alone = (view, on) => $("flP-" + view).toggleAttribute("data-alone", on);

  function stampOf(body, extra) {
    const parts = [];
    if (extra) parts.push(extra);
    if (body && (body.asOf || body.generatedAt)) parts.push("read " + F.when(body.asOf || body.generatedAt, nowMs()));
    if (body && body.closed && body.session) parts.push(dayWord(body.session) + " session");
    return parts.join(", ");
  }

  function why(res) {
    if (!res) return "failed";
    if (res.error) return res.error;
    const b = res.body;
    if (!b || !b.why) return null;
    return stateOfPart(b);
  }

  const blockOf = (rec) => stateBlock(why(rec) || "failed", varsOf(rec && (rec.error ? rec : rec.body)));

  async function get(path, refresh) {
    const url = path + (refresh ? (path.includes("?") ? "&" : "?") + "refresh=1" : "");
    let r;
    try {
      r = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
    } catch {
      return { error: "network", body: null };
    }
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    if (r.ok && body) {
      const throttled = r.headers.get("X-Fresh-Throttled") === "1";
      const stale = r.headers.get("X-Fresh-State") === "stale" ? r.headers.get("X-Fresh-Reason") : null;
      return { body, throttled, stale, held: r.headers.get("X-Flowlab-Held") };
    }
    const code = body && body.error && body.error.code;
    const read = body && body.read && typeof body.read === "object" ? body.read : null;
    if (read && CLASSES[read.class]) return { error: CLASSES[read.class], read, body: null };
    if (code && ERRS[code]) return { error: ERRS[code], read, body: null };
    if (r.status === 429) return { error: "rate_limited", body: null };
    if (r.status === 504) return { error: "timeout", body: null };
    return { error: "failed", read, body: null };
  }

  const nightlyKey = (k) => "nightly:" + k;
  async function nightly(k, refresh) {
    const key = nightlyKey(k);
    if (!DATA[key] || refresh) DATA[key] = await get("/api/flows/flowlab/nightly?k=" + k, refresh === true);
    return DATA[key];
  }
  const pending = (rec) => rec && rec.body && rec.body.status === "pending";

  function lead(view, nodes, facts) {
    if (S.tab !== view) return;
    $("flSay").replaceChildren(...nodes);
    $("flFacts").replaceChildren(...(facts || []).filter(Boolean).map((q) => h("div", { class: "fl-fact" }, h("dt", null, q[0]), h("dd", null, q[1]))));
  }

  const ROOM = () => (NARROW.matches ? 44 : 0);
  function list(id, o) {
    let q = LISTS[id];
    if (!q) {
      const host = h("div", { class: "fl-host" });
      bodyOf(id).append(host);
      q = LISTS[id] = { host, rows: [], o };
      q.table = luxTable(host, { ...o, fit: (shown, total) => { q.shown = shown; more(id, shown, total); if (o.fit) o.fit(shown, total); } });
    }
    return q;
  }
  function fillList(id, rows, most) {
    const q = LISTS[id];
    q.rows = rows;
    q.host.style.height = ROOM() ? 24 + ROOM() * Math.min(rows.length, most || 8) + "px" : "";
    q.table.set(rows);
    ALL[id] = (host) => luxTable(host, { ...q.o, fit: undefined, fill: undefined, most: undefined, scroll: true }).set(rows);
  }
  function more(id, shown, total) {
    const b = $(id + "M");
    if (!b) return;
    b.hidden = !(total > shown);
    b.textContent = fill(HEAD.all, { n: F.int(total) });
  }

  const yearAway = (e, from) => Date.parse(e) - Date.parse(from || new Date(nowMs()).toISOString().slice(0, 10)) > 300 * 86400000;
  const dayOf = (e) => F.day(e) + (yearAway(e) ? " " + e.slice(0, 4) : "");
  const labelOf = (r) => r.t + " " + dayOf(r.e) + " " + F.strike(r.k) + " " + (r.cp === "c" ? "call" : "put");
  const shortOf = (r) => dayOf(r.e) + " " + F.strike(r.k) + (r.cp === "c" ? "C" : "P");
  const opens = (r) => num(r.oi) !== null && num(r.vol) !== null && r.vol > r.oi;
  const leanKind = (r) => (r.ratios.lean === 1 ? "up" : r.ratios.lean === -1 ? "down" : r.ratios.lean === 0 ? "open" : "none");
  const kindsOf = (r) => [["sweep", "sweeps"], ["floor", "floor"], ["multi", "legs"], ["cross", "cross"]].filter((q) => (r.flags || {})[q[0]]).map((q) => q[1]).join(", ");

  function openContract(c) {
    if (!OSI_RE.test(c)) return;
    S.c = c;
    writeHash();
    const D = window.FlowsUI && window.FlowsUI.drill;
    if (D && typeof D.open === "function") D.open({ c });
  }

  const slim = (node, cls) => { if (!node.flV) { node.flV = h("span", { class: "lx-tv" }); node.append(node.flV); node.classList.add("is-pair", cls); } return node.flV; };

  function ratioCell(n, r, c) {
    const x = r.ratios, fresh = x.voi === null && num(r.oi) === 0;
    n.title = x.voi === null ? (fresh ? HEAD.newSaid : STATES["no-oi"]) : x.voi > 1 ? HEAD.pastSaid : HEAD.withinSaid;
    if (c.w < 84) { put(n, x.voi === null ? DASH : times(x.voi)); return; }
    put(slim(n, "is-ratio"), x.voi === null ? DASH : times(x.voi));
    const w = Math.max(20, c.w - 50), y = Math.round(c.h / 2) + 0.5, X = SCENE.scaleOf({ lo: 0.03, hi: 1000, log: true }, 1, w - 1), one = Math.round(X(1)) + 0.5;
    box(n, w, c.h, [w, c.h, x.voi].join("|"), (svg) => {
      s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}` }, svg);
      s("path", { class: "lx-rule-r", d: `M${one} ${y - 5}V${y + 5}` }, svg);
      if (x.voi === null) return;
      const at = X(x.voi);
      s("path", { d: `M${one} ${y}H${f1(at)}`, stroke: hue(x.voi > 1 ? "white" : "flat"), "stroke-width": 1.8, fill: "none" }, svg);
      s("path", { d: `M${f1(at)} ${y - 4}V${y + 4}`, stroke: hot(x.voi > 1 ? "white" : "flat"), "stroke-width": 1.8, fill: "none" }, svg);
    });
  }

  function askText(x) {
    if (x.askLo === null || x.askHi === null) return null;
    const lo = Math.floor(x.askLo * 100 + 1e-9);
    const hi = Math.ceil(x.askHi * 100 - 1e-9);
    return { lo, hi, text: lo === hi ? lo + "%" : lo + "–" + hi + "%" };
  }

  function leanMark(g, x, y, lean) {
    if (lean === 1 || lean === -1) s("path", { class: "pt " + (lean === 1 ? "up" : "dn"), d: SCENE.triangle(x, y, 4, lean), fill: hot(lean === 1 ? "up" : "down") }, g);
    else if (lean === 0) s("path", { class: "pt hol", d: `M${f1(x)} ${f1(y - 4)}l4 4l-4 4l-4 -4z` }, g);
  }

  function askCell(n, r, c) {
    const x = r.ratios, a = askText(x);
    n.dataset.lean = String(x.lean);
    if (!a) {
      n.title = WHY[x.askWhy] || WHY.noSides || "";
      put(slim(n, "is-ask"), DASH);
      box(n, 1, 1, "none", () => {});
      return;
    }
    const word = x.lean === 1 ? LAB.up : x.lean === -1 ? LAB.down : STATES["lean-undecided"];
    n.title = word + (num(x.stated) === null ? "" : " " + fill(NOTES.sided || "", { pct: pct0(x.stated) }));
    put(slim(n, "is-ask"), a.text);
    const w = Math.max(28, c.w - 62), y = Math.round(c.h / 2) + 0.5, X = (v) => 13 + (v / 100) * (w - 14);
    box(n, w, c.h, [w, c.h, a.lo, a.hi, x.lean].join("|"), (svg) => {
      leanMark(svg, 5, y - 0.5, x.lean);
      s("path", { class: "lx-rule-l", d: `M13 ${y}H${w}` }, svg);
      s("path", { class: "lx-rule-r", d: `M${Math.round(X(50)) + 0.5} ${y - 4}V${y + 4}` }, svg);
      s("path", { d: `M${f1(X(a.lo))} ${y}H${f1(Math.max(X(a.lo) + 2, X(a.hi)))}`, stroke: hue(x.lean === 1 ? "up" : x.lean === -1 ? "down" : "white"), "stroke-width": 3, "stroke-opacity": x.lean ? 0.95 : 0.6, fill: "none" }, svg);
    });
  }

  const contractCols = (W, coarse) => [
    W >= 720 ? cell.rank() : null,
    { ...cell.name({ min: 58, fr: 0.5, firm: W >= 1080, mark: W >= 322 }), min: W < 322 ? 52 : W < 460 ? 76 : 80, w: W >= 1080 ? "minmax(120px, 0.7fr)" : W < 322 ? "minmax(52px, 0.4fr)" : W < 460 ? "minmax(76px, 0.4fr)" : "minmax(80px, 0.4fr)" },
    { k: "c", t: "Contract", l: true, min: 92, lo: 84, w: "minmax(92px, 0.6fr)", by: (r) => r.e + String(r.k).padStart(9, "0"), first: "asc", f: (n, r) => { put(n, shortOf(r)); n.title = labelOf(r); } },
    { k: "prem", t: "Premium", min: 60, lo: 50, by: (r) => num(r.premC), f: (n, r) => put(n, money(r.premC)) },
    { k: "voi", t: W < 460 ? "Over open" : "Volume over open", said: "Volume over open interest; the tick is one", min: W < 460 ? 58 : 116, lo: W < 460 ? 50 : 0, w: W < 460 ? "58px" : "minmax(116px, 0.9fr)", p: W < 300 ? 1 : 0, by: (r) => num(r.ratios.voi), f: ratioCell },
    { k: "ask", t: LAB.askShare, said: "Share of volume bought on the ask, as a range", min: 128, w: "minmax(128px, 0.9fr)", p: 1, by: (r) => num(r.ratios.askLo), f: askCell },
    { k: "vol", t: LAB.volume, min: 54, p: 3, by: (r) => num(r.vol), f: (n, r) => put(n, num(r.vol) === null ? null : F.num(r.vol)) },
    { k: "oi", t: LAB.openInterest, min: 72, p: 4, by: (r) => num(r.oi), f: (n, r) => put(n, num(r.oi) === null ? null : F.num(r.oi)) },
    { k: "name", t: "Of its name", said: "Share of its name's option volume", min: 64, p: 2, by: (r) => num(r.ratios.nameShare), f: (n, r) => put(n, num(r.ratios.nameShare) === null ? null : F.pct(r.ratios.nameShare, 1)) },
    { k: "sweep", t: "Sweeps", min: 46, p: 5, by: (r) => num(r.ratios.sweepShare), f: (n, r) => put(n, num(r.ratios.sweepShare) === null ? null : pct0(r.ratios.sweepShare)) },
    { k: "kind", t: "Also", l: true, said: "Kinds of trade in its volume", min: 148, p: 6, f: (n, r) => put(n, kindsOf(r) || null) },
    { k: "fill", t: LAB.lastFill, min: 50, p: 7, by: (r) => num(r.lastFill), f: (n, r) => put(n, num(r.lastFill) === null ? null : F.time(r.lastFill, false)) },
  ];

  const screenKey = () => "screen:" + S.preset + ":" + (S.t || "*");
  function screenView() {
    const live = DATA[screenKey()], held = DATA[nightlyKey("screen")];
    if (live && !why(live)) return { rec: live, rows: rank(live.body.x.rows, "premium").rows, n: live.body.x.n };
    const kept = held && held.body && held.body.presets && held.body.presets[S.preset];
    const rows = kept && Array.isArray(kept.rows) ? kept.rows.filter((r) => !S.t || r.t === S.t) : [];
    if (rows.length) return { rec: held, rows: rank(rows, "premium").rows, n: rows.length, stored: true, live };
    return { rec: live || null, rows: null };
  }

  function twinOf(r, rows) {
    return rows.find((q) => q.c !== r.c && q.t === r.t && q.e === r.e && q.vol === r.vol) || null;
  }

  function screenFacts(rows) {
    const past = rows.filter(opens), ratios = rows.map((r) => r.ratios.voi).filter((v) => num(v) !== null), up = rows.filter((r) => r.ratios.lean === 1).length, down = rows.filter((r) => r.ratios.lean === -1).length;
    return [
      [FACT.past, F.int(past.length) + " of " + F.int(rows.length)], [FACT.pastPrem, money(past.reduce((a, r) => a + r.premC, 0))],
      [FACT.median, times(median(ratios))], [FACT.lean, F.int(up) + " up, " + F.int(down) + " down"],
      [FACT.packages, F.int(rows.filter((r) => (r.flags || {}).multi).length) + " of " + F.int(rows.length)],
    ];
  }

  function paintScreen() {
    const v = screenView(), id = "flScreen", live = DATA[screenKey()];
    if (!v.rows) {
      if (!live) { waitScreen(); return; }
      say("flScatter", blockOf(live));
      say(id, blockOf(live));
      say("flPick", emptyBlock(HEAD.wait));
      pickTools(null);
      meta("flScatter", "");
      meta(id, why(live) === "quiet" ? "none" : DASH);
      lead("screen", [why(live) === "quiet" ? SAY.screenNone : fill(STATES[why(live)] || "", varsOf(live.error ? live : live.body))], []);
      return;
    }
    for (const q of ["flScatter", id, "flPick"]) say(q, null);
    const rows = v.rows, top = rows[0];
    if (!rows.some((r) => r.c === S.c)) S.c = "";
    S.sel = rows.some((r) => r.c === S.sel) ? S.sel : S.c || top.c;
    S.auto = S.t || top.t;
    meta(id, String(v.n));
    S.stamp = stampOf(v.stored ? null : v.rec.body, v.stored ? fill("stored {date} session", { date: sessionOf(v.rec.body) }) : "");
    meta("flScatter", fieldMeta());
    const q = list(id, {
      label: "Contracts by premium", cols: contractCols, key: (r) => r.c, sorts: true, on: (r) => r.c === S.sel,
      said: (r) => labelOf(r) + ", " + money(r.premC) + ", " + times(r.ratios.voi) + " its open interest",
      pick: (r) => { if (S.sel === r.c || NARROW.matches) openContract(r.c); else select(r.c); }, peek: (r) => { if (field) field.look(r ? r.c : null); },
      mark: (el, r) => el.setAttribute("data-c", r.c),
    });
    fillList(id, rows, 10);
    q.table.ask();
    const parts = [STATES["min-volume"], " ", COPY.convention || ""];
    if (v.stored && live && why(live)) slotOf(id).replaceChildren(topBlock("stored", why(live) === "quiet" ? fill(STATES.stored, { date: sessionOf(v.rec.body) }) : fill(STATES.earlier, { date: sessionOf(v.rec.body) }) + " " + fill(STATES[why(live)] || "", varsOf(live.error ? live : live.body))));
    else if (!v.stored) banners(id, v.rec);
    note(id, parts);
    lead("screen", num(top.oi) === 0 ? tell(SAY.screenNew, { contract: labelOf(top), prem: money(top.premC) }) : tell(SAY.screen, { contract: labelOf(top), prem: money(top.premC), ratio: times(top.ratios.voi) }), screenFacts(rows));
    paintField(rows);
    paintPick(rows);
  }

  const fieldMeta = () => (NARROW.matches ? HEAD.fieldShort : HEAD.field) + (S.stamp && !NARROW.matches ? "; " + S.stamp : "");

  function paintField(rows) {
    const drawn = rows.filter((r) => r.premC > 0 && (num(r.ratios.voi) !== null && r.ratios.voi > 0)), fresh = rows.filter((r) => r.premC > 0 && num(r.oi) === 0 && r.vol > 0);
    const xs = SCENE.logEnds(drawn.map((r) => r.ratios.voi).concat(1, fresh.length ? Math.max(...drawn.map((r) => r.ratios.voi), 1) * 3 : 1), 0.12), ys = SCENE.logEnds(rows.map((r) => r.premC), 0.06), top = Math.max(1, ...rows.map((r) => r.vol || 0));
    if (!field) field = SCENE.cloud($("flField"), { pick: (id) => { if (S.sel === id) openContract(id); else select(id); }, read: readField });
    if (!xs || !ys) { field.set(null); return; }
    field.select(S.sel);
    const items = drawn.map((r) => ({ r, x: r.ratios.voi })).concat(fresh.map((r) => ({ r, x: xs.hi }))).sort((a, b) => b.r.premC - a.r.premC)
      .map(({ r, x }) => ({ id: r.c, x, y: r.premC, size: (r.vol || 0) / top, kind: leanKind(r), a: r.t, b: " " + shortOf(r) + " " + money(r.premC) }));
    const past = rows.filter(opens).length, yt = SCENE.logTicks(ys, [1, 2, 5]), xt = SCENE.logTicks(xs, [1]);
    field.set({
      items, x: { ...xs, ticks: xt.map((v) => ({ v, text: v < 1 ? F.px(v, v < 0.1 ? 2 : 1) + "×" : F.int(v) + "×" })).concat(fresh.length ? [{ v: xs.hi, text: "new", keep: true }] : []) }, y: { ...ys, ticks: (yt.length > 5 ? SCENE.logTicks(ys, [1, 5]) : yt).map((v) => ({ v, text: money(v) })) },
      guide: { v: 1, left: F.int(rows.length - past) + " " + HEAD.within, right: F.int(past) + " " + HEAD.past },
    });
  }

  const rowOf = (c) => (LISTS.flScreen ? LISTS.flScreen.rows.find((r) => r.c === c) : null) || null;
  function readField(id) {
    const r = id ? rowOf(id) : null, m = $("flScatterS");
    m.classList.toggle("is-read", !!r);
    meta("flScatter", r ? labelOf(r) + "  " + money(r.premC) + ", " + times(r.ratios.voi) + " open, " + F.num(r.vol) + " traded" : fieldMeta());
  }

  function select(c) {
    S.sel = c;
    if (field) field.select(c);
    if (LISTS.flScreen) { LISTS.flScreen.table.paint(); paintPick(LISTS.flScreen.rows); }
  }

  function pickTools(r) {
    $("flPrints").hidden = !r;
    $("flToStrikes").hidden = !r;
  }

  function paintPick(rows) {
    const r = rows.find((q) => q.c === S.sel) || rows[0], x = r.ratios, body = bodyOf("flPick"), asset = window.FlowsUI.asset;
    pickTools(r);
    $("flPickT").replaceChildren(...[asset ? asset.mark(r.t, { size: 20 }) : null, r.t, " ", h("span", { class: "fl-pick-c" }, dayOf(r.e) + " " + F.strike(r.k) + " " + (r.cp === "c" ? "call" : "put"))].filter(Boolean));
    meta("flPick", "");
    const logs = (list) => list.filter((v) => num(v) !== null && v > 0).map(Math.log10), lp = logs(rows.map((q) => q.premC)), lv = logs(rows.map((q) => q.ratios.voi)), a = askText(x), twin = twinOf(r, rows);
    const line = (k, v, opts, text, tone) => {
      const plot = h("div", { class: "lx-plot fl-rule" }), row = h("div", { class: "fl-meter" }, h("span", { class: "fl-meter-k" }, k), plot, h("b", { "data-tone": tone || null }, text));
      requestAnimationFrame(() => { if (plot.isConnected) rule(plot, opts); });
      return row;
    };
    const lo = Math.min(-0.5, ...lv), hi = Math.max(0.5, ...lv);
    const voi = num(x.voi) === null || x.voi <= 0 ? null : Math.log10(x.voi);
    const meters = [
      line(LAB.ratio, voi, { lo, hi, v: voi, rug: lv, refs: [{ v: 0, tall: 13 }], tone: "white", label: LAB.ratio }, times(x.voi)),
      line(LAB.askShare, null, { lo: 0, hi: 1, band: a ? [x.askLo, x.askHi] : null, v: null, refs: [{ v: 0.5, tall: 13 }], label: LAB.askShare }, a ? (x.lean === 1 ? "\u25b2 " : x.lean === -1 ? "\u25bc " : "") + a.text : DASH, x.lean === 1 ? "up" : x.lean === -1 ? "down" : null),
      line(LAB.nameShare, null, { lo: 0, hi: Math.max(0.02, ...rows.map((q) => num(q.ratios.nameShare) || 0)), v: num(x.nameShare), rug: rows.map((q) => q.ratios.nameShare), tone: "white", label: LAB.nameShare }, num(x.nameShare) === null ? DASH : F.pct(x.nameShare, 1)),
      line(LAB.sweeps, null, { lo: 0, hi: 1, v: num(x.sweepShare), rug: rows.map((q) => q.ratios.sweepShare), tone: "white", label: LAB.sweeps }, pct0(x.sweepShare)),
    ];
    const words = [num(r.oi) === 0 ? HEAD.newSaid : opens(r) ? HEAD.pastSaid : HEAD.withinSaid, twin ? fill(HEAD.twinSaid, { contract: F.strike(twin.k) + " " + (twin.cp === "c" ? "call" : "put"), n: F.int(r.vol) }) : null].filter(Boolean);
    const pairs = [[LAB.volume, F.int(r.vol)], [LAB.openInterest, num(r.oi) === null ? DASH : F.int(r.oi)], ["Expires in", F.int(Math.max(0, Math.round((Date.parse(r.e) - Date.parse(sessionDay())) / 86400000))) + " days"], [LAB.lastFill, num(r.lastFill) === null ? DASH : F.time(r.lastFill)], [kindsOf(r) ? "Also in" : null, kindsOf(r)]].filter((q) => q[0]);
    const wrap = h("div", { class: "fl-pickin" },
      h("div", { class: "fl-pick-top" }, fig(money(r.premC), { size: "l" }), h("span", { class: "lx-pair" }, h("b", null, F.int(rows.indexOf(r) + 1) + " of " + F.int(rows.length)), " by premium"), h("div", { class: "lx-plot fl-rule is-top" })),
      h("div", { class: "fl-meters" }, ...meters), h("dl", { class: "fl-pairs" }, ...pairs.map((q) => h("div", null, h("dt", null, q[0]), h("dd", null, q[1])))), h("p", { class: "fl-words" }, words.join(" ")));
    body.replaceChildren(wrap);
    const crown = wrap.querySelector(".is-top");
    requestAnimationFrame(() => { if (crown.isConnected && lp.length) rule(crown, { lo: Math.min(...lp) - 0.02, hi: Math.max(...lp) + 0.02, v: Math.log10(r.premC), rug: lp, tone: "white", label: "Premium among the contracts listed" }); });
  }

  const sessionDay = () => { const v = screenView(), b = v.rec && v.rec.body; return (b && (b.session || b.sessionDate)) || new Date(nowMs()).toISOString().slice(0, 10); };

  function waitScreen() {
    if (LISTS.flScreen && LISTS.flScreen.rows.length) return;
    for (const id of ["flScatter", "flScreen", "flPick"]) say(id, waitBlock());
    meta("flScreen", "");
    lead("screen", [STATES.loading], []);
  }

  async function loadScreen(refresh) {
    const key = screenKey();
    const seq = ++S.seq;
    if (!DATA[key]) {
      if (DATA[nightlyKey("screen")]) paintScreen();
      else { waitScreen(); nightly("screen").then(() => { if (!DATA[key] && screenKey() === key) paintScreen(); }); }
    }
    const path = "/api/flows/flowlab/screen?preset=" + encodeURIComponent(S.preset) + (S.t ? "&t=" + encodeURIComponent(S.t) : "");
    const res = await get(path, refresh);
    DATA[key] = res;
    if (why(res)) await nightly("screen");
    if (seq === S.seq || screenKey() === key) paintScreen();
  }

  async function nameOf() {
    if (S.t) return S.t;
    if (S.auto) return S.auto;
    await nightly("screen");
    const v = screenView();
    if (!v.rows) { DATA[screenKey()] = DATA[screenKey()] || await get("/api/flows/flowlab/screen?preset=" + encodeURIComponent(S.preset)); }
    const w = screenView();
    S.auto = w.rows && w.rows.length ? w.rows[0].t : "";
    return S.auto;
  }

  const signOf = (net, ok) => (net === null ? null : !ok ? "und" : net > 0 ? "up" : net < 0 ? "down" : "flat");
  const sidedLine = (share, key) => (num(share) === null ? null : h("span", null, fill(NOTES[key || "sided"] || "", { pct: pct0(share) })));
  const spaced = (...parts) => parts.filter((q) => q !== null && q !== undefined && q !== "").flatMap((q, i) => (i ? [" ", q] : [q]));

  function strikeCellText(map, r, c) {
    const v = map.cells[r] && map.cells[r][c];
    if (num(v) === null) return "no reading";
    const u = num(map.unknown[r][c]) === null ? 0 : map.unknown[r][c];
    const range = u ? ", " + F.num(v - u, true) + " to " + F.num(v + u, true) : "";
    return F.num(v, true) + " contracts" + range + (map.decided[r][c] === true ? "" : ", undecided");
  }

  function railText(q) {
    return q.net === null ? WHY[q.why] || WHY.noSides : F.num(q.net, true) + " contracts on the day" + (q.unknown ? ", " + F.num(q.lo, true) + " to " + F.num(q.hi, true) : "") + (q.decided ? "" : ", undecided");
  }

  function strikeLead(T, rail) {
    const st = rail ? rail.strikes.filter((q) => q.net !== null) : [], clear = st.filter((q) => q.decided && q.net !== 0).sort((a, b) => Math.abs(b.net) - Math.abs(a.net)), rec = DATA["recent:" + T], ex = rec && !why(rec) ? rec.body.x : null;
    const gross = ex ? ex.rows.map((r) => ({ e: r.e, c: (num(r.callC) || 0) + (num(r.putC) || 0) })).sort((a, b) => b.c - a.c) : [];
    lead("strikes", !st.length ? [h("b", null, T), " has no trade to map by strike."] : clear.length ? tell(SAY.strikes, { T, k: F.strike(clear[0].k), net: F.num(clear[0].net, true) }) : tell(SAY.strikesOpen, { T }), [
      st.length ? [FACT.clear, F.int(clear.length) + " of " + F.int(st.length)] : null, rail && num(rail.sidedShare) !== null ? [FACT.sided, pct0(rail.sidedShare)] : null,
      gross.length ? [FACT.premium, money(gross.reduce((a, q) => a + q.c, 0))] : null, gross.length ? [FACT.expiry, F.day(gross[0].e)] : null,
    ]);
  }

  function paintStrikes(T) {
    const rec = DATA["strikes:" + T];
    if (!rec) return;
    const st = why(rec);
    if (st) {
      say("flStrikes", blockOf(rec));
      say("flStrikeRail", blockOf(rec));
      meta("flStrikes", T);
      strikeLead(T, null);
      return;
    }
    const x = rec.body.x, map = x.map && x.map.ok === true ? x.map.x : null, rail = x.rail && x.rail.ok === true ? x.rail.x : null;
    say("flStrikes", map ? null : partBlock(x.map));
    say("flStrikeRail", rail ? null : partBlock(x.rail));
    bodyOf("flStrikes").toggleAttribute("data-bare", !map);
    S.mapStamp = T + ", " + stampOf(rec.body);
    meta("flStrikes", S.mapStamp);
    if (!strikeScene) {
      strikeScene = SCENE.strikes($("flMap"), $("flRailPlot"), {
        words: { rail: LAB.net + " of the day" },
        read: (a) => {
          const m = $("flStrikesS"), d = S.strikes;
          m.classList.toggle("is-read", !!a);
          if (!a || !d) { meta("flStrikes", S.mapStamp); return; }
          const q = d.rail ? d.rail.strikes.find((r) => r.k === a.k) : null;
          meta("flStrikes", F.strike(a.k) + (a.j !== undefined && a.i !== undefined ? " at " + F.time(d.map.buckets[a.j], false) + "  " + strikeCellText(d.map, a.i, a.j) : q ? "  " + railText(q) : ""));
        },
      });
    }
    S.strikes = { map, rail };
    strikeScene.set({ map, rail, asOf: Date.parse(rec.body.asOf), center: num(x.center) });
    banners("flStrikes", rec);
    if (map) note("flStrikes", spaced(h("span", null, NOTES.strikeMap), h("span", null, NOTES.strikeCell), h("span", null, Date.parse(rec.body.asOf) < map.buckets[map.buckets.length - 1] ? NOTES.strikeLater : NOTES.strikeVoid)));
    else note("flStrikes", "");
    const src = rail ? rail.strikes : map ? map.strikes.map((k, i) => ({ k, net: map.cum[i], lo: map.cum[i] - map.cumUnknown[i], hi: map.cum[i] + map.cumUnknown[i], vol: null, sided: null })) : [];
    ALL.flStrikes = (host) => luxTable(host, { label: "Strikes", scroll: true, key: (r) => String(r.k), sorts: true, cols: [
      { k: "k", t: "Strike", l: true, min: 60, by: (r) => r.k, f: (n, r) => put(n, F.strike(r.k)) },
      ...[["net", LAB.net], ["lo", "Low"], ["hi", "High"]].map(([k, t]) => ({ k, t, min: 70, w: "minmax(70px, 1fr)", by: (r) => num(r[k]), f: (n, r) => { put(n, num(r[k]) === null ? null : F.num(r[k], true)); n.title = r.net === null ? WHY[r.why] || "" : ""; } })),
      { k: "sd", t: FACT.sided, min: 70, w: "minmax(70px, 1fr)", f: (n, r) => put(n, r.vol > 0 ? pct0(r.sided / r.vol) : null) },
    ] }).set(src);
    more("flStrikes", 0, src.length);
    strikeLead(T, rail);
  }

  async function loadStrikes(refresh) {
    const T = await nameOf();
    if (S.tab !== "strikes") return;
    if (!T) {
      for (const id of ["flStrikes", "flStrikeRail", "flRecent", "flGreeks", "flLadder"]) say(id, emptyBlock(STATES["choose-ticker"]));
      lead("strikes", [SAY.strikesNone], []);
      return;
    }
    for (const [id, key] of [["flStrikes", "strikes:"], ["flStrikeRail", "strikes:"], ["flRecent", "recent:"], ["flGreeks", "recent:"], ["flLadder", "levels:"]]) if (!DATA[key + T]) say(id, waitBlock());
    if (!DATA["strikes:" + T]) lead("strikes", [h("b", null, T), ". " + STATES.loading], []);
    const base = "/api/flows/flowlab/name?t=" + encodeURIComponent(T) + "&view=";
    await Promise.all([
      get(base + "strikes", refresh).then((r) => { DATA["strikes:" + T] = r; paintStrikes(T); }),
      loadExpiries(T, base, refresh),
      get(base + "levels", refresh).then((r) => { DATA["levels:" + T] = r; paintLadder(T); }),
    ]);
    if (S.tab === "strikes") alone("strikes", ["strikes:", "recent:", "levels:"].every((k) => why(DATA[k + T]) === "quiet"));
  }

  function chooseExpiry(x, day) {
    if (S.expiry && x.rows.some((r) => r.e === S.expiry && (!day || r.e >= day))) return S.expiry;
    const open = day ? x.rows.filter((r) => r.e >= day) : x.rows;
    let best = null;
    for (const r of open.length ? open : x.rows) {
      const size = (num(r.callC) || 0) + (num(r.putC) || 0);
      if (best === null || size > best.size || (size === best.size && r.e < best.e)) best = { size, e: r.e };
    }
    return best ? best.e : null;
  }

  function netCell(n, r, c) {
    n.classList.add("c-net");
    if (num(r.netC) === null) {
      n.dataset.dir = "none";
      n.title = WHY[r.why] || WHY.noSides;
      put(slim(n, "is-net"), DASH);
      box(n, 1, 1, "none", () => {});
      return;
    }
    const exact = r.loC === r.hiC;
    const dir = exact && r.netC === 0 ? "flat" : signOf(r.netC, r.decided === true);
    const word = dir === "up" ? LAB.up : dir === "down" ? LAB.down : dir === "flat" ? LAB.flat : CHIPS["net-undecided"];
    n.dataset.dir = dir;
    n.title = (word + ". " + (exact ? "" : money(r.loC, true) + " to " + money(r.hiC, true) + ". ") + (num(r.sidedShare) === null ? "" : fill(NOTES.sidedPremium || "", { pct: pct0(r.sidedShare) }))).trim();
    put(slim(n, "is-net"), exact || c.w < 132 ? money(r.netC, true) : money(r.netC, true) + " ± " + money(r.unknownC));
    box(n, 10, c.h, dir + c.h, (svg) => leanMark(svg, 5, c.h / 2, dir === "up" ? 1 : dir === "down" ? -1 : dir === "und" ? 0 : null));
  }

  function pooledShare(rows) {
    let sided = 0;
    let total = 0;
    for (const r of rows) {
      if (num(r.sidedC) === null || num(r.callC) === null || num(r.putC) === null) continue;
      sided += r.sidedC;
      total += r.callC + r.putC;
    }
    return total > 0 ? sided / total : null;
  }

  function paintRecent(T) {
    const rec = DATA["recent:" + T];
    if (!rec) return;
    const st = why(rec);
    meta("flRecent", st ? "" : stampOf(rec.body));
    if (st) { say("flRecent", blockOf(rec)); return; }
    say("flRecent", null);
    const x = rec.body.x, rows = x.rows.slice().sort((a, b) => (a.e < b.e ? -1 : 1));
    S.expiry = chooseExpiry(x, rec.body.session);
    list("flRecent", {
      label: "Premium by expiry", key: (r) => r.e, sorts: true, fill: [24, 40], on: (r) => r.e === S.expiry, mark: (el, r) => el.setAttribute("data-e", r.e), said: (r) => dayOf(r.e) + ", calls " + money(r.callC) + ", puts " + money(r.putC),
      pick: (r) => { S.expiry = r.e; writeHash(); paintRecent(T); loadGreek(T, false); },
      cols: (W) => [
        { k: "e", t: LAB.expiry, l: true, lead: true, min: 52, w: "minmax(52px, 0.6fr)", by: (r) => r.e, first: "asc", f: (n, r) => { if (!n.flT) { n.flT = h("span", { class: "fl-lead-t" }); n.append(n.flT); } put(n.flT, dayOf(r.e)); } },
        { k: "calls", t: LAB.calls, min: 56, by: (r) => num(r.callC), f: (n, r) => put(n, money(r.callC)) },
        { k: "puts", t: LAB.puts, min: 56, by: (r) => num(r.putC), f: (n, r) => put(n, money(r.putC)) },
        { k: "net", t: LAB.net, min: W >= 360 ? 148 : 78, w: W >= 360 ? "minmax(148px, 1.4fr)" : "minmax(78px, 1fr)", by: (r) => num(r.netC), f: netCell },
        { k: "sd", t: FACT.sided, min: 62, p: 2, by: (r) => num(r.sidedShare), f: (n, r) => put(n, pct0(r.sidedShare)) },
      ],
    });
    fillList("flRecent", rows, 6);
    banners("flRecent", rec);
    note("flRecent", spaced(x.prior ? h("span", null, fill(NOTES.priorSession, { date: dayWord(x.date) })) : null, h("span", null, NOTES.premiumNet), sidedLine(pooledShare(rows), "sidedPremium")));
    const held = DATA["strikes:" + T];
    if (held && !why(held)) strikeLead(T, held.body.x.rail && held.body.x.rail.ok === true ? held.body.x.rail.x : null);
  }

  const greekTitle = () => { $("flGreeksT").textContent = "Greek flow" + (S.expiry ? ", " + dayOf(S.expiry) : ""); };

  function paintGreek(T) {
    const rec = DATA["greek:" + T + ":" + S.expiry];
    if (!rec) return;
    const st = why(rec);
    greekTitle();
    if (st) { say("flGreeks", blockOf(rec)); return; }
    say("flGreeks", null);
    const x = rec.body.x, dKey = S.basis === "tot" ? "totDelta" : S.otm ? "otmDirDelta" : "dirDelta", vKey = S.basis === "tot" ? "totVega" : S.otm ? "otmDirVega" : "dirVega";
    let host = bodyOf("flGreeks").querySelector(":scope > .fl-plot");
    if (!host) { host = h("div", { class: "fl-plot lx-plot" }); bodyOf("flGreeks").append(host); }
    SCENE.flow(host, { t: x.t, signs: x.signs, label: "Delta flow and vega flow through the session, relative shape only", lines: [
      { name: "delta", tone: "white", v: x.rel[dKey], none: "Delta flow is flat or empty." }, { name: "vega", tone: "ice", dash: "4 3", v: x.rel[vKey], none: "Vega flow is flat or empty." },
    ] });
    banners("flGreeks", rec);
    note("flGreeks", spaced(h("span", null, STATES["no-unit"]), h("span", null, NOTES.greekSigns), x.early > 0 ? h("span", null, NOTES.greekOpen) : null));
  }

  async function loadGreek(T, refresh) {
    if (!T || !S.expiry) return;
    const key = "greek:" + T + ":" + S.expiry;
    if (!DATA[key]) say("flGreeks", waitBlock());
    DATA[key] = await get("/api/flows/flowlab/name?t=" + encodeURIComponent(T) + "&view=greek&exp=" + encodeURIComponent(S.expiry), refresh);
    paintGreek(T);
  }

  async function loadExpiries(T, base, refresh) {
    const key = "recent:" + T;
    DATA[key] = await get(base + "recent", refresh);
    paintRecent(T);
    if (!why(DATA[key]) && S.expiry) { await loadGreek(T, refresh); return; }
    greekTitle();
    if (why(DATA[key]) === "quiet") { say("flGreeks", emptyBlock(NOTES.greekNone)); return; }
    say("flGreeks", blockOf(DATA[key]));
    note("flGreeks", h("span", null, NOTES.greekNeeds));
  }

  function halfLine(label, read) {
    if (!read) return null;
    return h("span", { "data-half": label }, label + ": " + stateText(read));
  }

  function paintLadder(T) {
    const rec = DATA["levels:" + T];
    if (!rec) return;
    const st = why(rec);
    meta("flLadder", st ? "" : stampOf(rec.body));
    if (st) { say("flLadder", blockOf(rec)); return; }
    say("flLadder", null);
    const x = rec.body.x;
    let host = bodyOf("flLadder").querySelector(":scope > .fl-plot");
    if (!host) { host = h("div", { class: "fl-plot lx-plot" }); bodyOf("flLadder").append(host); }
    SCENE.ladder(host, { bins: x.bins, w: x.w, spot: num(x.spot), dp: x.w % 100 ? 2 : 0, label: "Option volume and stock volume by price, side by side", words: { puts: LAB.puts, calls: LAB.calls, lit: LAB.lit, off: LAB.offExchange } });
    banners("flLadder", rec);
    const reads = x.reads || {};
    const notes = [halfLine("Option levels", reads.options), halfLine("Stock levels", reads.stock),
      x.offShare === null ? null : h("span", null, "Off exchange " + F.pct(x.offShare, 0) + " of shares."),
      h("span", null, "Bins of " + F.px(x.w / 100, 2) + "."),
      x.widened ? h("span", null, fill(NOTES.widened, { w: F.px(x.w / 100, 2) })) : null];
    note("flLadder", spaced(...notes));
    ALL.flLadder = (box2) => luxTable(box2, { label: "Volume by price", scroll: true, key: (b) => String(b.lo), cols: [
      { k: "lo", t: "Price", l: true, min: 60, f: (n, b) => put(n, F.px(b.lo / 100, 2)) },
      ...[["call", LAB.calls], ["put", LAB.puts], ["lit", LAB.lit], ["off", LAB.offExchange]].map(([k, t]) => ({ k, t, min: 66, w: "minmax(66px, 1fr)", f: (n, b) => put(n, num(b[k]) === null ? null : F.num(b[k])) })),
    ] }).set(x.bins.slice().reverse());
    more("flLadder", 0, x.bins.length);
  }

  const shareCol = (k, x, p) => ({ k, t: x, said: VENUE[x] || x, min: 40, w: "minmax(40px, 1fr)", p, f: (n, r) => { const v = r.at.get(x); n.style.setProperty("--k", v ? f1(Math.sqrt(v) * 100) + "%" : "0%"); n.classList.add("fl-heat"); put(n, v ? F.pct(v, 0).replace("%", "") : null); } });

  function paintVenues(rec) {
    const names = rec.body.tickers.slice().sort((a, b) => b.total - a.total), total = new Map();
    for (const t of names) for (const e of t.exchanges) total.set(e.x, (total.get(e.x) || 0) + e.contracts);
    const venues = [...total.entries()].sort((a, b) => b[1] - a[1]).map((q) => q[0]);
    const rows = names.map((t) => ({ t: t.t, total: t.total, hhi: num(t.hhi), n: t.exchanges.length, top: t.exchanges.slice().sort((a, b) => b.contracts - a.contracts)[0], at: new Map(t.exchanges.map((e) => [e.x, t.total > 0 ? e.contracts / t.total : 0])) }));
    $("flRouteT").textContent = "Where each name trades";
    meta("flRoute", rec.held ? "share of its contracts, %" : stampOf(rec.body, "share of its contracts, %"));
    list("flRoute", {
      label: "Names by exchange", key: (r) => r.t, sorts: true, fill: [24, 32], pick: (r) => setTicker(r.t, true), mark: (el, r) => el.setAttribute("data-t", r.t), said: (r) => r.t + ", " + F.int(r.n) + " exchanges",
      cols: (W) => [cell.name({ min: 82, firm: false }), { k: "total", t: LAB.contracts, min: 58, by: (r) => r.total, f: (n, r) => put(n, F.num(r.total)) },
        cell.share((r) => ({ v: r.hhi, text: r.hhi === null ? null : F.px(r.hhi, 2), said: COPY.glossary ? COPY.glossary.routing : "" }), { k: "hhi", t: LAB.concentration, min: 88, w: "minmax(88px, 1.4fr)", p: 1 }),
        ...venues.map((x, i) => shareCol("x" + x, x, 2 + i)), W < 460 ? { k: "top", t: "Largest", min: 74, p: 1, f: (n, r) => put(n, r.top ? r.top.x + " " + pct0(r.at.get(r.top.x)) : null) } : null],
    });
    say("flRoute", null);
    fillList("flRoute", rows, 12);
    banners("flRoute", rec);
    note("flRoute", COPY.glossary ? COPY.glossary.routing : "");
    const single = rows.filter((r) => r.n === 1).sort((a, b) => b.total - a.total), spread = rows.filter((r) => r.hhi !== null).sort((a, b) => a.hhi - b.hhi)[0];
    lead("routing", !spread ? [STATES.quiet] : single.length ? tell(SAY.routing, { A: single[0].t, B: spread.t, n: F.int(spread.n) }) : tell(SAY.routingAll, { B: spread.t, n: F.int(spread.n), all: F.int(rows.length) }),
      [[FACT.names, F.int(rows.length)], [FACT.contracts, F.num(rows.reduce((a, r) => a + r.total, 0))], [FACT.single, F.int(single.length)], [FACT.top, venues[0] ? VENUE[venues[0]] || venues[0] : DASH]]);
  }

  function paintRoute(rec) {
    const t = rec.body.x.tickers[0], rows = t.exchanges.slice().sort((a, b) => b.contracts - a.contracts).map((e) => ({ ...e, share: t.total > 0 ? e.contracts / t.total : null, calls: e.callTrades + e.putTrades > 0 ? e.callTrades / (e.callTrades + e.putTrades) : null }));
    $("flRouteT").textContent = t.t + " by exchange";
    meta("flRoute", stampOf(rec.body));
    say("flRoute", null);
    list("flRoute", {
      label: "Contracts by exchange", key: (r) => r.x, sorts: true, fill: [28, 34], mark: (el, r) => el.setAttribute("data-x", r.x),
      cols: () => [{ k: "x", t: "Exchange", l: true, min: 112, w: "minmax(112px, 0.8fr)", f: (n, r) => { put(n, VENUE[r.x] || r.x); n.title = r.x; } }, cell.share((r) => ({ v: r.share }), { k: "share", t: "Share of contracts", min: 120, w: "minmax(120px, 3fr)" }), { k: "n", t: LAB.contracts, min: 62, by: (r) => r.contracts, f: (n, r) => put(n, F.num(r.contracts)) },
        { k: "prem", t: LAB.premium, min: 62, p: 1, by: (r) => r.premC, f: (n, r) => put(n, money(r.premC)) }, { k: "tr", t: LAB.trades, min: 54, p: 3, by: (r) => r.trades, f: (n, r) => put(n, F.num(r.trades)) }, cell.share((r) => ({ v: r.calls, mark: 0.5 }), { k: "calls", t: "Calls, of trades", min: 96, p: 2, w: "minmax(96px, 1fr)" })],
    });
    fillList("flRoute", rows, 12);
    banners("flRoute", rec);
    note("flRoute", COPY.glossary ? COPY.glossary.routing : "");
    lead("routing", rows.length === 1 ? tell(SAY.routingOnly, { T: t.t, x: VENUE[rows[0].x] || rows[0].x }) : tell(SAY.routingOne, { T: t.t, n: F.int(rows.length), x: VENUE[rows[0].x] || rows[0].x, pct: pct0(rows[0].share) }), [[FACT.contracts, F.num(t.total)], [LAB.concentration, num(t.hhi) === null ? DASH : F.px(t.hhi, 2)], [FACT.top, VENUE[rows[0].x] || rows[0].x]]);
    if (!Array.isArray(t.top) || !t.top.length) { say("flCodes", stateBlock("quiet")); return; }
    say("flCodes", null);
    list("flCodes", { label: "Trade codes", key: (r) => r.code, mark: (el, r) => el.setAttribute("data-code", r.code), cols: () => [{ k: "code", t: "Code", l: true, min: 90, w: "minmax(90px, 1.4fr)", f: (n, r) => put(n, r.code) }, { k: "n", t: LAB.contracts, min: 62, f: (n, r) => put(n, F.num(r.contracts)) }, cell.share((r) => ({ v: r.share }), { k: "share", t: "Share", min: 90, w: "minmax(90px, 1fr)" })] });
    fillList("flCodes", t.top, 10);
    note("flCodes", fill(NOTES.codes, { T: t.t }));
  }

  function resetList(id) {
    const q = LISTS[id];
    if (q) { q.host.remove(); delete LISTS[id]; delete ALL[id]; }
  }

  async function loadRouting(refresh) {
    resetList("flRoute");
    root.toggleAttribute("data-one", !!S.t);
    if (S.t) {
      const key = "v:" + S.t;
      if (!DATA[key]) { say("flRoute", waitBlock()); say("flCodes", waitBlock()); }
      DATA[key] = await get("/api/flows/flowlab/venues?t=" + encodeURIComponent(S.t), refresh);
      const rec = DATA[key], st = why(rec), t = st ? null : rec.body.x.tickers[0];
      if (!t) {
        say("flRoute", blockOf(rec));
        say("flCodes", blockOf(rec));
        lead("routing", [h("b", null, S.t), ". " + fill(STATES[st || "quiet"], varsOf(rec.error ? rec : rec.body))], []);
        return;
      }
      paintRoute(rec);
      return;
    }
    say("flCodes", emptyBlock(STATES["choose-ticker-codes"]));
    if (!DATA[nightlyKey("venues")]) { say("flRoute", waitBlock()); lead("routing", [STATES.loading], []); }
    const rec = await nightly("venues", refresh);
    const st = why(rec);
    if (st || !(rec.body && Array.isArray(rec.body.tickers))) { const code = st || (pending(rec) ? "loading" : "unshaped"); say("flRoute", st ? blockOf(rec) : stateBlock(code)); lead("routing", [fill(STATES[code] || "", varsOf(rec.error ? rec : rec.body))], []); return; }
    paintVenues(rec);
  }

  const litCols = (one) => (W) => [
    { k: "at", t: "Time", l: true, min: 42, by: (r) => r.at, f: (n, r) => put(n, F.time(r.at, false)) }, one ? null : cell.name({ min: W < 350 ? 50 : 76, firm: W >= 640, mark: W >= 350 }),
    { k: "prem", t: LAB.premium, min: 62, by: (r) => r.premC, f: (n, r) => put(n, money(r.premC)) }, { k: "px", t: "Price", min: 62, p: 1, by: (r) => r.px, f: (n, r) => put(n, F.px(r.px / 100, 2)) },
    { k: "size", t: "Shares", min: 54, p: 1, by: (r) => r.size, f: (n, r) => put(n, F.num(r.size)) }, { k: "venue", t: "Venue", min: 56, p: 2, w: one ? "minmax(56px, 1fr)" : "minmax(56px, 0.5fr)", f: (n, r) => put(n, (r.venue || DASH) + (r.canceled ? ", " + (COPY.drill ? COPY.drill.cancelled.toLowerCase() : "canceled") : "")) },
  ];
  const litKey = (r) => r.t + ":" + r.at + ":" + r.size + ":" + r.px;
  const litMark = (el, r) => el.toggleAttribute("data-off", !!r.canceled);

  function paintLitField(rows) {
    const t0 = Math.min(...rows.map((r) => r.at)), t1 = Math.max(...rows.map((r) => r.at)), pad = Math.max(5 * MINUTE, (t1 - t0) * 0.03), ys = SCENE.logEnds(rows.map((r) => r.premC), 0.06), top = Math.max(1, ...rows.map((r) => r.premC)), W = $("flLitPlot").clientWidth || 900;
    if (!litField) litField = SCENE.cloud($("flLitPlot"), { pick: (id) => setTicker(id.split(":")[0], true), read: (id) => { const r = id ? LISTS.flLitMarket.rows.find((q) => litKey(q) === id) : null; $("flLitFieldS").classList.toggle("is-read", !!r); meta("flLitField", r ? r.t + "  " + money(r.premC) + " at " + F.time(r.at) + ", " + F.int(r.size) + " shares at " + F.px(r.px / 100, 2) : S.litStamp); } });
    const yt = SCENE.logTicks(ys, [1, 2, 5]);
    litField.set({
      items: rows.slice().sort((a, b) => b.premC - a.premC).map((r) => ({ id: litKey(r), x: r.at, y: r.premC, size: r.premC / top, kind: r.canceled ? "none" : "dot", a: r.t, b: " " + money(r.premC) })),
      x: { lo: t0 - pad, hi: t1 + pad, ticks: SCENE.timeTicks(t0 - pad, t1 + pad, W).map((v) => ({ v, text: F.time(v, false) })) }, y: { ...ys, ticks: (yt.length > 5 ? SCENE.logTicks(ys, [1, 5]) : yt).map((v) => ({ v, text: money(v) })) },
    });
  }

  async function loadLit(refresh) {
    if (!DATA.litMarket) { say("flLitField", waitBlock()); say("flLitMarket", waitBlock()); lead("lit", [STATES.loading], []); }
    const mk = DATA.litMarket = await get("/api/flows/flowlab/lit", refresh);
    const st = why(mk);
    let near = S.t;
    if (st) {
      say("flLitField", blockOf(mk));
      say("flLitMarket", blockOf(mk));
      meta("flLitMarket", "");
      meta("flLitField", "");
      lead("lit", [st === "quiet" ? SAY.litNone : fill(STATES[st] || "", varsOf(mk.error ? mk : mk.body))], []);
    } else {
      const x = mk.body.x, live = x.list.filter((r) => !r.canceled), top = live.slice().sort((a, b) => b.premC - a.premC)[0] || x.list[0];
      say("flLitField", null);
      say("flLitMarket", null);
      S.litStamp = "each a trade over $500K, by time and size; " + stampOf(mk.body);
      meta("flLitField", S.litStamp);
      list("flLitMarket", { label: LAB.litMarket, key: litKey, sorts: true, cols: litCols(false), mark: litMark, pick: (r) => setTicker(r.t, true), said: (r) => r.t + " " + money(r.premC), peek: (r) => { if (litField) litField.look(r ? litKey(r) : null); } });
      fillList("flLitMarket", x.list, 8);
      const below = num(x.below) || 0;
      note("flLitMarket", spaced(h("span", null, fill(NOTES.litMarket, { n: F.num(x.n) })), below ? h("span", null, fill(NOTES.litBelow, { n: F.num(below) })) : null));
      banners("flLitMarket", mk);
      paintLitField(x.list);
      const value = live.reduce((a, r) => a + r.premC, 0), same = live.filter((r) => r.t === top.t).reduce((a, r) => a + r.premC, 0);
      lead("lit", tell(SAY.lit, { T: top.t, prem: money(top.premC), TRT: F.time(top.at) }), [[FACT.prints, F.int(x.list.length)], [FACT.value, money(value)], [FACT.share, value > 0 ? pct0(same / value) : DASH], [FACT.names, F.int(new Set(live.map((r) => r.t)).size)]]);
      near = near || top.t;
    }
    if (!near) { alone("lit", st === "quiet"); say("flLitTicker", emptyBlock(STATES["choose-ticker"])); return; }
    const key = "lit:" + near;
    if (!DATA[key]) say("flLitTicker", waitBlock());
    DATA[key] = await get("/api/flows/flowlab/name?t=" + encodeURIComponent(near) + "&view=lit", refresh);
    const one = DATA[key], st2 = why(one);
    meta("flLitTicker", near);
    alone("lit", st === "quiet" && st2 === "quiet");
    if (st2) { say("flLitTicker", blockOf(one)); return; }
    say("flLitTicker", null);
    list("flLitTicker", { label: LAB.litTicker, key: litKey, sorts: true, cols: litCols(true), mark: litMark });
    fillList("flLitTicker", one.body.x.list, 8);
    banners("flLitTicker", one);
  }

  const groupState = (status) => (status === "ok" ? null : WHYS[status] || (STATES[status] ? status : "unshaped"));

  function signedCell(max) {
    return (n, r, c) => {
      const v = r.net;
      put(slim(n, "is-net"), v === null ? DASH : money(v, true));
      const w = Math.max(24, c.w - 72), y = Math.round(c.h / 2) + 0.5, mid = Math.round(w / 2) + 0.5, at = v === null ? mid : mid + (v / max()) * (w / 2 - 2);
      box(n, w, c.h, [w, c.h, v, max()].join("|"), (svg) => {
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}M${mid} ${y - 5}V${y + 5}` }, svg);
        if (v !== null && v !== 0) beam(svg, `M${mid} ${y}H${f1(at)}`, { tone: "white", w: 2.4, k: Math.abs(v) / max(), cap: "butt" });
      });
    };
  }

  function halfCell(n, r, c) {
    const v = r.bars ? r.bars.map((q) => num(q.d)) : [], top = Math.max(0, ...v.filter((q) => q !== null).map(Math.abs));
    box(n, c.w, c.h, r.g + "|" + c.w + "|" + c.h + "|" + v.join(), (svg) => {
      const y = Math.round(c.h / 2) + 0.5, cw = c.w / Math.max(1, v.length || 13);
      s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}` }, svg);
      if (top > 0) v.forEach((q, i) => { if (q) s("path", { d: `M${f1((i + 0.5) * cw)} ${y}V${f1(y - (q / top) * (c.h / 2 - 3))}`, stroke: hue("white"), "stroke-opacity": f3(0.3 + 0.6 * Math.abs(q) / top), "stroke-width": f1(Math.min(5, cw * 0.4)), fill: "none" }, svg); });
    });
  }

  function groupLine(rec) {
    const b = rec.body;
    if (rec.held) return b.expiry ? (LAB.expiry || "Expiry") + " " + dayOf(b.expiry) : "";
    return (b.source === "read" ? fill(NOTES.groupRead, { TRT: b.asOf ? F.time(b.asOf) : DASH }) : fill(NOTES.groupSession, { date: sessionOf(b) })) + (b.expiry ? " " + (LAB.expiry || "Expiry") + " " + dayOf(b.expiry) + "." : "");
  }

  async function loadGroups(refresh) {
    if (!DATA[nightlyKey("groups")]) { say("flGroups", waitBlock(STATES["reading-groups"])); say("flGroup", waitBlock()); lead("groups", [STATES["reading-groups"]], []); }
    const rec = await nightly("groups", refresh);
    const st = why(rec);
    const groups = rec.body && rec.body.groups && typeof rec.body.groups === "object" ? rec.body.groups : null;
    if (st || !groups) { const code = st || (pending(rec) ? "loading" : "unshaped"); say("flGroups", st ? blockOf(rec) : stateBlock(code)); alone("groups", true); lead("groups", [fill(STATES[code] || "", varsOf(rec.error ? rec : rec.body))], []); return; }
    say("flGroups", null);
    const rows = GROUP_NAMES.map((g) => {
      const e = groups[g], state = e ? groupState(e.status) : "failed";
      return { g, name: titleCase(g), state, net: state ? null : e.callC - e.putC, callC: state ? null : e.callC, putC: state ? null : e.putC, bars: state ? null : e.bars };
    }).sort((a, b) => (a.net === null ? 1 : b.net === null ? -1 : b.net - a.net));
    const read = rows.filter((r) => r.net !== null), max = () => Math.max(1, ...read.map((r) => Math.abs(r.net)));
    meta("flGroups", groupLine(rec));
    list("flGroups", {
      label: "Flow groups by net premium", key: (r) => r.g, sorts: true, fill: [24, 48], on: (r) => r.g === S.group, mark: (el, r) => el.setAttribute("data-g", r.g),
      said: (r) => r.name + ", " + (r.state ? CHIPS[r.state] || r.state : (LAB.netCallPut || "Net call minus put premium") + " " + money(r.net, true)), pick: (r) => { S.group = r.g; LISTS.flGroups.table.paint(); paintGroup(rec); if (NARROW.matches) openGroup(r.g); },
      cols: (W) => [
        { k: "g", t: "Group", l: true, lead: true, min: 152, w: "minmax(152px, 0.8fr)", by: (r) => r.name, first: "asc", f: (n, r) => { if (!n.flT) { n.flT = h("span", { class: "fl-lead-t" }); n.append(n.flT); } put(n.flT, r.name); n.title = r.state ? STATES[r.state] || "" : ""; } },
        { k: "net", t: W >= 560 ? LAB.netCallPut : LAB.net, min: W >= 560 ? 220 : 120, w: W >= 560 ? "minmax(220px, 2.4fr)" : "minmax(120px, 1.4fr)", by: (r) => r.net, f: (n, r, c) => { if (r.state) { n.lxK = null; n.flV = null; n.classList.remove("is-pair", "is-net"); if (!n.querySelector(".ds-st")) n.replaceChildren(chipEl(r.state)); return; } if (n.querySelector(".ds-st")) n.replaceChildren(); signedCell(max)(n, r, c); } },
        { k: "calls", t: LAB.calls, min: 66, p: 2, by: (r) => r.callC, f: (n, r) => put(n, r.callC === null ? null : money(r.callC, true)) }, { k: "puts", t: LAB.puts, min: 66, p: 2, by: (r) => r.putC, f: (n, r) => put(n, r.putC === null ? null : money(r.putC, true)) },
        { k: "half", t: LAB.halfHours, said: NOTES.groupSpark, min: 110, p: 1, w: "minmax(110px, 1fr)", f: halfCell },
      ],
    });
    fillList("flGroups", rows, 10);
    banners("flGroups", rec);
    note("flGroups", spaced(h("span", null, NOTES.groupNet), h("span", null, NOTES.groupSided), h("span", null, NOTES.groupAll)));
    if (!read.length) { say("flGroups", stateBlock(rows[0].state)); alone("groups", true); lead("groups", [SAY.groupsNone], []); return; }
    alone("groups", false);
    if (!read.some((r) => r.g === S.group)) S.group = read[0].g;
    LISTS.flGroups.table.paint();
    paintGroup(rec);
    const a = read[0], b = read[read.length - 1];
    lead("groups", tell(SAY.groups, { A: a.name, a: money(a.net, true), B: b.name, b: money(b.net, true) }), [[FACT.groups, F.int(read.length) + " of " + F.int(rows.length)], [FACT.up, F.int(read.filter((r) => r.net > 0).length)], [FACT.down, F.int(read.filter((r) => r.net < 0).length)]]);
  }

  function paintGroup(rec) {
    const e = rec.body.groups[S.group];
    $("flGroupT").textContent = titleCase(S.group);
    if (!e || groupState(e.status)) { say("flGroup", stateBlock(e ? groupState(e.status) : "failed")); return; }
    say("flGroup", null);
    meta("flGroup", "by half hour, relative shape");
    const a = h("div", { class: "fl-plot lx-plot" }), b = h("div", { class: "fl-plot lx-plot" });
    bodyOf("flGroup").replaceChildren(h("div", { class: "fl-slot" }), h("div", { class: "fl-half" }, h("h3", null, LAB.delta), a), h("div", { class: "fl-half" }, h("h3", null, LAB.vega), b),
      h("div", { class: "fl-half-foot" }, h("span", { class: "lx-pair" }, h("b", null, money(e.callC, true)), " calls"), h("span", { class: "lx-pair" }, h("b", null, money(e.putC, true)), " puts"), h("button", { type: "button", class: "ui-more", id: "flMinutes", "aria-haspopup": "dialog", onclick: () => openGroup(S.group) }, "Minute by minute")));
    SCENE.halves(a, e.bars, "d", titleCase(S.group) + " delta flow by half hour, relative");
    SCENE.halves(b, e.bars, "v", titleCase(S.group) + " vega flow by half hour, relative");
    note("flGroup", NOTES.groupSpark);
  }

  async function openGroup(g) {
    const rec = await nightly("groups", false);
    const exp = rec.body && rec.body.expiry;
    const dlg = $("flAll");
    $("flAllT").textContent = titleCase(g);
    $("flAllB").replaceChildren(waitBlock());
    if (dlg.showModal && !dlg.open) dlg.showModal();
    if (!exp) { $("flAllB").replaceChildren(why(rec) ? blockOf(rec) : stateBlock("unshaped")); return; }
    const live = await get("/api/flows/flowlab/group?g=" + encodeURIComponent(g) + "&exp=" + encodeURIComponent(exp), false);
    const st = why(live);
    if (st) { $("flAllB").replaceChildren(blockOf(live)); return; }
    const x = live.body.x;
    const host = h("div", { class: "fl-plot lx-plot fl-tall" });
    const lines = [x.rel.dirDelta ? { name: "delta", tone: "white", v: x.rel.dirDelta } : null, x.rel.dirVega ? { name: "vega", tone: "ice", dash: "4 3", v: x.rel.dirVega } : null].filter(Boolean);
    const named = lines.map((q) => q.name + " flow").join(" and ") || "flow";
    $("flAllB").replaceChildren(host, h("p", { class: "fl-note" }, NOTES.groupNet.replace(/\.$/, "") + ": " + money(x.net.callC - x.net.putC, true) + ". " + NOTES.groupSided + " " + NOTES.groupSpark));
    if (lines.length) SCENE.flow(host, { t: x.t, lines, label: titleCase(g) + " " + named + ", relative shape only" });
    else host.replaceWith(stateBlock("quiet"));
  }

  const LOADERS = { screen: loadScreen, strikes: loadStrikes, routing: loadRouting, lit: loadLit, groups: loadGroups };

  function writeHash() {
    const q = new URLSearchParams();
    q.set("view", S.tab);
    if (S.t) q.set("t", S.t);
    if (S.c) q.set("c", S.c);
    if (S.preset !== "premium") q.set("p", S.preset);
    if (S.expiry && S.tab === "strikes") q.set("e", S.expiry);
    try { window.history.replaceState(null, "", window.location.pathname + window.location.search + "#" + q.toString()); } catch { S.hashBlocked = true; }
  }

  function readHash() {
    const q = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const v = OLD[q.get("view")] || q.get("view");
    if (VIEWS.indexOf(v) >= 0) S.tab = v;
    const t = (q.get("t") || "").toUpperCase();
    if (TICKER_RE.test(t)) S.t = t;
    const c = q.get("c") || "";
    S.c = OSI_RE.test(c) ? c : "";
    const p = q.get("p");
    if (p && COPY.presets && Object.prototype.hasOwnProperty.call(COPY.presets, p)) S.preset = p;
    const e = q.get("e");
    if (e && DAY_RE.test(e)) S.expiry = e;
  }

  function setTab(view, user) {
    S.tab = view;
    root.dataset.view = view;
    $("flStage").setAttribute("data-view", view);
    for (const p of document.querySelectorAll(".fl-panel")) {
      const on = p.getAttribute("data-view") === view;
      if (on) { p.setAttribute("data-on", ""); p.removeAttribute("inert"); } else { p.removeAttribute("data-on"); p.setAttribute("inert", ""); }
    }
    for (const b of document.querySelectorAll("#flTabs .fl-tab")) {
      const on = b.getAttribute("data-view") === view;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    if (user) writeHash();
    S.loaded[view + ":" + S.t] = true;
    LOADERS[view](false).then(done);
  }

  function done() {
    $("flStatus").textContent = "";
  }

  function setTicker(t, user) {
    const v = String(t || "").trim().toUpperCase();
    if (v && !TICKER_RE.test(v)) { $("flStatus").textContent = "Unknown ticker"; $("flT").setAttribute("aria-invalid", "true"); return false; }
    $("flT").removeAttribute("aria-invalid");
    S.t = v;
    S.auto = "";
    S.sel = "";
    $("flT").value = v;
    $("flClear").hidden = !v;
    S.expiry = null;
    S.loaded = {};
    for (const k of Object.keys(DATA)) if (/^(strikes|recent|greek|levels|lit|v):/.test(k)) delete DATA[k];
    if (LISTS.flScreen) LISTS.flScreen.rows = [];
    if (user) writeHash();
    setTab(S.tab, false);
    return true;
  }

  function showAll(id) {
    const make = ALL[id];
    if (!make) return;
    const dlg = $("flAll"), host = h("div", { class: "tl-scroll fl-all" });
    $("flAllT").textContent = $(id + "T").textContent;
    $("flAllB").replaceChildren(host);
    if (dlg.showModal && !dlg.open) dlg.showModal();
    make(host);
  }

  function keyTabs(box2, onPick) {
    box2.addEventListener("keydown", (e) => {
      const tabs = [...box2.querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (i + 1) % tabs.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
      if (to < 0) return;
      e.preventDefault();
      tabs[to].focus();
      onPick(tabs[to]);
    });
  }

  function wire() {
    for (const b of document.querySelectorAll("#flTabs .fl-tab")) b.addEventListener("click", () => setTab(b.getAttribute("data-view"), true));
    keyTabs($("flTabs"), (b) => setTab(b.getAttribute("data-view"), true));
    $("flTk").addEventListener("submit", (e) => { e.preventDefault(); setTicker($("flT").value, true); });
    $("flT").addEventListener("change", () => { if (TICKER_RE.test($("flT").value.trim().toUpperCase()) && document.querySelector('#flTL option[value="' + $("flT").value.trim().toUpperCase() + '"]')) setTicker($("flT").value, true); });
    $("flClear").addEventListener("click", () => setTicker("", true));
    $("flRefresh").addEventListener("click", () => {
      for (const k of Object.keys(DATA)) if (k !== nightlyKey("screen")) delete DATA[k];
      LOADERS[S.tab](true).then(done);
    });
    $("flInfo").addEventListener("click", () => { const d = $("flInfoDlg"); if (d.showModal && !d.open) d.showModal(); });
    $("flPrints").addEventListener("click", () => openContract(S.sel));
    $("flToStrikes").addEventListener("click", () => { const r = rowOf(S.sel); if (!r) return; S.tab = "strikes"; setTicker(r.t, true); });
    document.addEventListener("click", (e) => {
      const all = e.target.closest ? e.target.closest("[data-all]") : null;
      if (all) { showAll(all.getAttribute("data-all")); return; }
      const close = e.target.closest ? e.target.closest("[data-close]") : null;
      if (close) { const d = close.closest("dialog"); if (d) d.close(); return; }
      if (e.target && e.target.tagName === "DIALOG" && e.target.open && e.target.classList.contains("fl-dlg")) e.target.close();
    });
    const pick = $("flPreset");
    pick.value = S.preset;
    pick.addEventListener("change", () => {
      S.preset = pick.value;
      S.sel = "";
      if (LISTS.flScreen) LISTS.flScreen.rows = [];
      writeHash();
      loadScreen(false).then(done);
    });
    $("flBasis").append(UI.segmented("Basis", [{ label: LAB.directional }, { label: LAB.total }], (i) => { S.basis = i ? "tot" : "dir"; $("flOtm").disabled = S.basis === "tot"; paintGreek(S.t || S.auto); }));
    $("flOtm").addEventListener("click", () => { S.otm = !S.otm; $("flOtm").setAttribute("aria-pressed", String(S.otm)); paintGreek(S.t || S.auto); });
    NARROW.addEventListener("change", () => { for (const id of Object.keys(LISTS)) { const q = LISTS[id]; q.host.style.height = ROOM() ? 24 + ROOM() * Math.min(q.rows.length, 8) + "px" : ""; q.table.ask(); } });
    window.addEventListener("hashchange", () => {
      const before = S.tab + S.t;
      readHash();
      if (S.tab + S.t !== before) { $("flT").value = S.t; $("flClear").hidden = !S.t; setTab(S.tab, false); }
    });
  }

  async function names() {
    const rec = await get("/api/flows/universe?cols=t", false);
    const all = rec.body && Array.isArray(rec.body.t) ? rec.body.t : [];
    $("flTL").replaceChildren(...all.slice(0, 1200).map((t) => h("option", { value: t })));
  }

  readHash();
  $("flT").value = S.t;
  $("flClear").hidden = !S.t;
  wire();
  names();
  setTab(S.tab, false);
  if (S.c && window.FlowsUI.drill) window.FlowsUI.drill.open({ c: S.c });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { flowlab: Object.freeze({ rank, labelOf, state: S, setTicker, setTab, twinOf }) }));
})();
