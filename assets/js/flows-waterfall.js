(() => {
  "use strict";
  const DASH = "—";
  const FLAG_AT = 55;
  const STRONG_AT = 70;
  const TRT_MS = 108e5;
  const COMPONENTS = Object.freeze([
    { key: "open", label: "Opening size", short: "Open", w: 0.3, pts: 30 },
    { key: "lever", label: "Leverage", short: "Lever", w: 0.25, pts: 25 },
    { key: "urge", label: "Urgency", short: "Urge", w: 0.15, pts: 15 },
    { key: "reach", label: "Reach", short: "Reach", w: 0.2, pts: 20 },
    { key: "crowd", label: "Crowding", short: "Crowd", w: 0.1, pts: 10 },
  ]);
  const FUNNEL = Object.freeze([
    ["unshaped", "Not a print the rule can read"],
    ["other-day", "From another session"],
    ["leg", "Spread leg, cross, canceled or excluded"],
    ["adjusted", "Adjusted contract"],
    ["extended", "Outside the regular session"],
    ["fund", "Fund or index"],
    ["small", "Premium under $25,000"],
    ["not-bought", "Not bought on the ask side"],
    ["not-otm", "Not out of the money"],
    ["tenor", "Not 1 to 60 days to expiry"],
    ["seasoned", "Volume not above open interest"],
    ["report", "Earnings report before expiry"],
    ["duplicate", "Seen before"],
    ["pass", "Passed every gate"],
  ]);
  const LAG_KEEP = 64, REACH_MS = 180;
  const NEW_MS = 6000;

  const two = (n) => (n < 10 ? "0" : "") + n;
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  const clock = (ms) => {
    if (!finite(ms) || ms <= 0) return DASH;
    const d = new Date(ms + TRT_MS);
    return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + ":" + two(d.getUTCSeconds());
  };
  const levelOf = (s) => (!finite(s) ? null : s >= STRONG_AT ? "strong" : s >= FLAG_AT ? "flag" : "watch");
  const partsOf = (row) => {
    const c = row && Array.isArray(row.c) ? row.c : [];
    let wsum = 0;
    COMPONENTS.forEach((k, i) => { if (finite(c[i])) wsum += k.pts; });
    return COMPONENTS.map((k, i) => {
      const v = finite(c[i]) ? c[i] : null;
      const w = k.pts;
      return { key: k.key, label: k.label, w: k.w, value: v, weight: v === null || !(wsum > 0) ? null : w / wsum, points: v === null || !(wsum > 0) ? null : (w * v) / wsum };
    });
  };
  const keep = (row, f) => {
    if (!row || !finite(row.s)) return false;
    if (f.level !== "pass" && row.s < (f.level === "strong" ? STRONG_AT : FLAG_AT)) return false;
    if (f.right && row.r !== f.right) return false;
    if (f.t && row.t !== f.t) return false;
    return true;
  };
  const funnelOf = (meta) => {
    const fun = meta && meta.funnel && typeof meta.funnel === "object" ? meta.funnel : null;
    if (!fun) return null;
    let read = 0;
    const rows = FUNNEL.map(([k, label]) => {
      const n = Number.isSafeInteger(fun[k]) && fun[k] >= 0 ? fun[k] : 0;
      read += n;
      return { k, label, n };
    });
    return { read, rows: rows.map((r) => ({ ...r, share: read > 0 ? r.n / read : null })) };
  };
  const levelsOf = (meta) => {
    const lv = meta && meta.levels && typeof meta.levels === "object" ? meta.levels : null;
    const one = (k) => (lv && lv[k] && Number.isSafeInteger(lv[k].n) && Number.isSafeInteger(lv[k].pc) ? { n: lv[k].n, pc: lv[k].pc } : null);
    return { watch: one("watch"), flag: one("flag"), strong: one("strong") };
  };
  const median = (xs) => {
    const v = xs.filter(finite).slice().sort((a, b) => a - b);
    if (!v.length) return null;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };
  const ratioWith = (F) => (num, den) => {
    if (!finite(num) || !finite(den) || den <= 0) return DASH;
    const r = num / den;
    return (r >= 10 ? F.int(r) : F.px(r, 1)) + "×";
  };
  const lagWith = (F) => (ms) => {
    if (!finite(ms)) return DASH;
    if (ms < 100) return "under 0.1 s";
    if (ms < 60000) return F.px(ms / 1000, ms < 10000 ? 1 : 0) + " s";
    return F.int(ms / 60000) + " min";
  };
  const daysText = (d) => (Number.isSafeInteger(d) && d >= 0 ? d + (d === 1 ? " day" : " days") : DASH);

  if (typeof document === "undefined") {
    globalThis.__WaterfallTest = { FLAG_AT, STRONG_AT, COMPONENTS, FUNNEL, clock, levelOf, partsOf, keep, funnelOf, levelsOf, median, ratioWith, lagWith, daysText };
    return;
  }

  const UI = window.FlowsUI;
  const F = UI.F;
  const ratioText = ratioWith(F);
  const lagText = lagWith(F);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
  };
  const NS = "http://www.w3.org/2000/svg";
  const moneyOf = (cents) => (finite(cents) ? F.money(cents / 100) : DASH);
  const movesOf = (z) => (finite(z) && z >= 0.05 ? F.px(z, 1) + " typical moves" : null);
  const reachOf = (z) => (movesOf(z) === null ? null : movesOf(z) + " out");
  const distanceOf = (z) => (!finite(z) || z < 0 ? null : z === 0 ? "at the spot" : z < 0.05 ? "<0.1 typical moves" : movesOf(z));
  const rightWord = (r) => (r === "c" ? "Call" : r === "p" ? "Put" : DASH);

  const HASH_CK = /^([A-Z][A-Z0-9.-]{0,9})\|([cp])\|(\d{4}-\d{2}-\d{2})$/;

  const LIVE_DAY = "live";
  const S = {
    data: null, days: null, daysWhy: null, docs: new Map(), day: null, auto: null, filter: { level: "flag", right: "", t: "" }, view: null, ck: null,
    sel: null, hover: false, held: null, arrived: 0, born: new Map(), lag: [], segs: {}, off: false,
    noteSeen: new Set(), primed: false, announce: null, want: null, asked: null,
  };
  const status = $("wfStatus"), list = $("wfList"), empty = $("wfEmpty"), foot = $("wfFoot"), root = $("wf"), prints = $("wfPrints"), heads = prints && prints.querySelector(".wf-cols");
  const detail = $("wfDetail"), clu = $("wfClusters"), fun = $("wfFunnel"), nns = $("wfNotes"), rec = $("wfRecord");
  const heldBox = $("wfHeld"), resume = $("wfResume"), find = $("wfFind"), dayList = $("wfDays"), sayLine = $("wfSay");
  const L = UI.lux || null, T = UI.luxTable || null, SCENE = UI.fallScene || null;
  const NARROW = window.matchMedia("(max-width: 899px)"), WIDE = window.matchMedia("(min-width: 2000px) and (min-height: 1100px)");
  const nodes = new Map();

  const say = (text) => { if (status.textContent !== text) status.textContent = text; };

  function stamp(d, src) {
    const dot = document.querySelector("#wfStamp .wf-dot");
    const t = $("wfStampT");
    const fr = d && d.fresh;
    const state = !d ? (railOff() ? "held" : "pending") : fr && fr.state === "live" ? "live" : fr && fr.state === "closed" ? "closed" : fr && fr.state === "pending" ? "pending" : "held";
    const kept = src.kind === "kept";
    dot.dataset.state = kept ? "kept" : state;
    const session = d && d.meta && d.meta.session ? d.meta.session : null;
    const lag = state === "live" ? median(S.lag) : null;
    const text = kept ? "Stored session"
      : state === "live" ? "Live · " + clock(d.at) + " TRT"
      : state === "closed" ? (session ? "Market closed · session of " + F.day(session) : "Market closed")
      : state === "pending" ? "Connecting"
      : !d ? "The live rail is not open to this account"
      : "Not live · the prints channel is not connected" + (d && finite(d.at) ? " · last frame " + clock(d.at) + " TRT" : "");
    if (t.textContent !== text) t.textContent = text;
    $("wfStamp").title = kept && !d ? waiting() : lag === null ? "" : lagText(lag) + " behind the print";
  }

  function strip(d, src) {
    const kept = src.kind === "kept";
    const f = funnelOf(src), lv = levelsOf(src);
    const none = kept ? "This session's gates were not kept." : d ? "No print read yet." : waiting();
    const set = (id, v, title, why = none) => { const e = $(id), dash = v === DASH, want = dash ? v + " " + why : v; if (e.textContent !== want) { e.replaceChildren(v); if (dash) e.append(el("span", "visually-hidden", " " + why)); } e.title = dash ? why : title || ""; };
    set("wfRead", f ? F.int(f.read) : DASH, "Every print the rule read this session");
    const flag = lv.flag && lv.strong ? { n: lv.flag.n + lv.strong.n, pc: lv.flag.pc + lv.strong.pc } : null;
    const all = flag && lv.watch ? lv.watch.pc + flag.pc : null;
    set("wfPass", f ? F.int(f.rows[f.rows.length - 1].n) + (all === null ? "" : " · " + moneyOf(all)) : DASH, "Prints that passed every gate, at any score");
    set("wfFlag", flag ? F.int(flag.n) + " · " + moneyOf(flag.pc) : DASH, "Scored " + FLAG_AT + " or more, with their premium");
    set("wfStrong", lv.strong ? F.int(lv.strong.n) + " · " + moneyOf(lv.strong.pc) : DASH, "Scored " + STRONG_AT + " or more, with their premium");
    const cl = kept ? src.n : src.kind === "live" ? src.clusters.filter((c) => c.s >= STRONG_AT).length : null;
    set("wfClu", finite(cl) ? F.int(cl) : DASH, "Names with their passing prints on one right and expiry, scored " + STRONG_AT + " or more together");
    const m = median(S.lag);
    set("wfLag", m === null ? DASH : lagText(m), "Median over the last " + S.lag.length + " prints: the hub's send time less the print's own time", d ? "Timed only on prints that arrive while this page is open." : waiting());
  }

  function bar(row) {
    const b = el("span", "wf-bar");
    b.setAttribute("aria-hidden", "true");
    for (const p of partsOf(row)) {
      const i = el("i", "wf-seg is-" + p.key);
      i.style.width = (p.points === null ? 0 : Math.max(0, Math.min(100, p.points))) + "%";
      b.append(i);
    }
    return b;
  }

  function chip(row) {
    const lv = levelOf(row.s);
    const c = el("span", "wf-lv is-" + (lv || "none"), lv === "strong" ? "Strong" : lv === "flag" ? "Flag" : lv === "watch" ? "Watch" : DASH);
    c.title = lv === "strong" ? "Scored " + STRONG_AT + " or more by the rule" : lv === "flag" ? "Scored " + FLAG_AT + " to " + (STRONG_AT - 1) + " by the rule" : "";
    return c;
  }

  function fdaSpan(x) {
    const w = typeof x.fdw === "string" && /^\d{4}-\d{2}-\d{2}(\/\d{4}-\d{2}-\d{2})?$/.test(x.fdw) ? x.fdw.split("/") : null;
    return w ? (w.length === 1 ? F.day(w[0]) : F.day(w[0]) + " to " + F.day(w[1])) : null;
  }

  function fdaText(x) {
    const span = fdaSpan(x);
    if (x.fd === 1) return "The FDA calendar dates a drug catalyst for " + x.t + " within this expiry's life" + (span ? " (" + (span.indexOf(" to ") === -1 ? "dated " : "dated within ") + span + ")" : "") + ".";
    if (x.fd === 2) return "The FDA calendar's window for a drug catalyst for " + x.t + (span ? ", " + span + "," : "") + " overlaps this expiry's life; the calendar does not say whether it falls before the expiry or after.";
    return null;
  }

  function fdaChip(x) {
    const text = fdaText(x);
    if (!text) return null;
    const c = el("span", "wf-sw is-fda", "FDA");
    c.title = text;
    return c;
  }

  function labelOf(row) {
    const bits = [clock(row.ts) + " TRT", row.t, rightWord(row.r).toLowerCase() + " " + F.strike(row.k), F.day(row.e), daysText(row.d) + " to expiry",
      moneyOf(row.pc) + " premium", F.int(row.sz) + " contracts", "score " + (finite(row.s) ? row.s : DASH)];
    if (levelOf(row.s) === "strong") bits.push("strong");
    if (row.sw) bits.push("a sweep");
    if (row.fd === 1) bits.push("an FDA catalyst dated within its life");
    if (row.fd === 2) bits.push("an FDA window overlapping its life");
    return bits.join(", ");
  }

  function rowEl(row) {
    const li = el("li", "wf-r");
    li.dataset.id = row.id;
    const b = el("button", "wf-rb");
    b.type = "button";
    b.dataset.id = row.id;
    b.setAttribute("aria-label", labelOf(row));
    b.tabIndex = -1;
    const ct = el("span", "wf-ct");
    if (UI.asset && typeof UI.asset.mark === "function") ct.append(UI.asset.mark(row.t, { size: 18 }));
    ct.append(el("b", "wf-t", row.t));
    const side = el("span", "wf-side " + (row.r === "c" ? "is-up" : "is-down"));
    side.append(el("span", "wf-tri", row.r === "c" ? "▲" : "▼"), document.createTextNode(rightWord(row.r)));
    side.title = row.r === "c" ? "A bought call: bullish by convention" : "A bought put: bearish by convention";
    ct.append(side, el("span", "wf-strike", F.strike(row.k)), el("span", "wf-e", F.day(row.e)), el("span", "wf-d", "· " + (Number.isSafeInteger(row.d) ? row.d + "d" : DASH)));
    if (row.sw) { const sw = el("span", "wf-sw", "Sweep"); sw.title = "Filled across exchanges in one order"; ct.append(sw); }
    const fd = fdaChip(row);
    if (fd) ct.append(fd);
    const sc = el("span", "wf-sc");
    sc.append(bar(row), el("b", "wf-sv", finite(row.s) ? String(row.s) : DASH), chip(row));
    const at = clock(row.ts), sub = el("span", "wf-sub2", at.slice(0, 5));
    sub.append(el("span", "wf-ss", at.slice(5)), " · " + (Number.isSafeInteger(row.d) ? row.d + "d · " : "") + F.int(row.sz) + " × $" + F.px(row.px) + (row.sw ? " · Sweep" : "") + (row.fd === 1 || row.fd === 2 ? " · FDA" : ""));
    sub.setAttribute("aria-hidden", "true");
    b.append(el("span", "wf-tm", clock(row.ts)), ct, el("span", "wf-pm n", moneyOf(row.pc)),
      el("span", "wf-sz n", F.int(row.sz) + " × $" + F.px(row.px)), el("span", "wf-vo n", ratioText(row.vol, row.oi)), sc, sub);
    li.append(b);
    return li;
  }

  function rowHeight(host, name, fallback) {
    const v = parseFloat(getComputedStyle(host).getPropertyValue(name));
    return v > 8 ? v : fallback;
  }

  function visibleRows() {
    const d = S.hover ? S.held : S.data;
    const rows = d && Array.isArray(d.rows) ? d.rows : [];
    return rows.filter((r) => keep(r, S.filter));
  }

  function paintList() {
    const all = visibleRows();
    const room = Math.max(1, Math.floor((list.clientHeight + 0.5) / rowHeight(list, "--wf-row", 40)));
    const shown = all.slice(0, room);
    const want = new Set(shown.map((r) => r.id));
    for (const [id, node] of nodes) if (!want.has(id)) { node.remove(); nodes.delete(id); }
    let before = list.firstChild;
    const now = Date.now();
    for (const r of shown) {
      let node = nodes.get(r.id);
      if (!node) {
        node = rowEl(r);
        nodes.set(r.id, node);
      }
      const born = S.born.get(r.id);
      node.classList.toggle("is-new", born !== undefined && now - born < NEW_MS);
      node.classList.toggle("is-sel", S.sel === r.id);
      if (node !== before) list.insertBefore(node, before);
      before = node.nextSibling;
    }
    roving();
    const total = all.length;
    prints.classList.toggle("is-none", !total);
    note(emptyText(S.data, total));
    footer(shown.length, total, "newest first", openAll);
  }

  function note(msg) {
    empty.hidden = !msg;
    if (msg && empty.textContent !== msg) empty.textContent = msg;
  }

  const footSaid = el("span", ""), footAll = el("button", "ui-more wf-more");
  let footRun = null;
  footAll.type = "button";
  footAll.addEventListener("click", (e) => { if (footRun) footRun(e); });

  function footer(shown, total, order, all, more) {
    const kids = [];
    if (total) {
      footRun = all;
      wordAs(footSaid, "Showing " + F.int(shown) + " of " + F.int(total) + " · " + order);
      kids.push(footSaid);
      if (total > shown) { wordAs(footAll, "All " + F.int(total)); kids.push(footAll); }
      if (more) kids.push(more);
    }
    if (kids.length !== foot.childElementCount || kids.some((k, i) => foot.children[i] !== k)) foot.replaceChildren(...kids);
  }

  function wordAs(node, text) { if (node.textContent !== text) node.textContent = text; }

  function waiting() {
    return !UI.rt ? "The live rail is not on this page." : railOff() ? "The live rail is not open to this account." : "Connecting to the prints.";
  }

  function emptyText(d, total) {
    if (total) return "";
    if (!UI.rt || !d) return waiting();
    const f = funnelOf(d.meta);
    const fr = d.fresh || {};
    if (S.filter.t || S.filter.right || S.filter.level !== "flag") return "No print matches these filters yet.";
    if (fr.state === "closed" && !(d.rows && d.rows.length)) return "The market is closed. No flags are stored for this session.";
    if (f && f.read) {
      const n = f.rows[f.rows.length - 1].n;
      return n ? "No print has scored " + FLAG_AT + " yet. " + F.int(n) + " passed every gate." : "No print has passed every gate yet. " + F.int(f.read) + " prints read.";
    }
    return "No print read yet this session.";
  }

  function roving() {
    const btns = [...list.querySelectorAll(".wf-rb")];
    if (!btns.length) return;
    const on = btns.find((b) => b.dataset.id === S.sel) || btns.find((b) => b === document.activeElement) || btns[0];
    for (const b of btns) b.tabIndex = b === on ? 0 : -1;
  }

  function rowById(id) {
    const pools = [S.held, S.data];
    for (const d of pools) if (d && Array.isArray(d.rows)) { const r = d.rows.find((x) => x.id === id); if (r) return r; }
    return null;
  }

  function notesOf(meta) {
    const all = meta && Array.isArray(meta.notes) ? meta.notes : [];
    return all.filter((n) => n && typeof n.ck === "string" && typeof n.text === "string" && n.text && finite(n.at) && (n.by === "model" || n.by === "rule"));
  }

  function noteOf(ck) {
    const src = source();
    if (src.kind === "kept") { const c = src.clusters.find((q) => q.ck === ck); return c && c.note && typeof c.note.text === "string" && c.note.text ? c.note : null; }
    return notesOf(S.data && S.data.meta).find((n) => n.ck === ck) || null;
  }

  function nmark() {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "ui-g wf-nm");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS(NS, "use");
    use.setAttribute("href", "#g-neuron-s");
    svg.append(use);
    return svg;
  }

  const byText = (n) => (n.by === "model" ? "Model wording" + (n.model ? ", " + n.model : "") + " · every figure printed by the site" : "Written from the rule's figures · no model");

  function clusterOf(row) {
    const meta = S.data && S.data.meta;
    const list = meta && Array.isArray(meta.clusters) ? meta.clusters : [];
    return row ? list.find((c) => c.ck === row.ck) || null : null;
  }

  function factLine(label, value, why) {
    const p = el("span", "wf-fact");
    p.append(el("i", "", label), document.createTextNode(" " + (value === null ? DASH : value)));
    if (value === null && why) p.title = why;
    return p;
  }

  function compRow(p, row) {
    const r = el("div", "wf-comp");
    const why = {
      open: finite(row.sz) && finite(row.oi) ? F.int(row.sz) + " contracts against " + F.int(row.oi) + " open: " + ratioText(row.sz, Math.max(row.oi, 1)) + ", full at 8×" : "Size against open interest",
      lever: finite(row.om) ? "Ω " + row.om + ": |Δ| × spot ÷ price, from 5 to 100 on a log scale" : "No delta or spot with the print, so left out",
      urge: (row.tr === "A" ? "Paid the ask or more (0.6)" : "Paid above the midpoint (0.3)") + (row.sw ? ", a sweep (+0.4)" : ""),
      reach: p.value === null ? "No market value in the nightly universe, so left out" : "Premium against market value, from 10⁻⁸ to 10⁻⁴ on a log scale",
      crowd: finite(row.vol) && finite(row.oi) ? "Volume " + F.int(row.vol) + " against open interest " + F.int(row.oi) + ": " + ratioText(row.vol, Math.max(row.oi, 1)) + ", full at 16×" : "Volume against open interest",
    }[p.key];
    const meter = el("span", "wf-cm");
    meter.setAttribute("aria-hidden", "true");
    const fill = el("i", "wf-seg is-" + p.key);
    fill.style.width = (p.value === null ? 0 : p.value) + "%";
    meter.append(fill);
    r.title = why;
    const ch = el("b", "wf-ch");
    const short = el("span", "wf-chs", COMPONENTS.find((k) => k.key === p.key).short);
    short.setAttribute("aria-hidden", "true");
    ch.append(el("span", "wf-chl", p.label), short);
    r.append(ch, el("span", "wf-cw", p.weight === null ? "out" : F.pct(p.weight, 0)), meter, el("span", "wf-cv", p.value === null ? DASH : String(p.value)), el("span", "wf-cy", why));
    return r;
  }

  function paintDetail(src, view) {
    if (view === "prints") { printDetail(); return; }
    clusterDetail(src);
  }

  function title(t, mark, meta, go, act) {
    const head = $("wfCardH");
    const key = [t, mark, meta, go, act && act[0]].join("|");
    if (head.dataset.key === key) return;
    head.dataset.key = key;
    const h2 = $("wfCardT");
    h2.textContent = t;
    const bits = [];
    if (mark && UI.asset && typeof UI.asset.mark === "function") bits.push(UI.asset.mark(mark, { size: 20 }));
    bits.push(h2);
    if (meta) bits.push(el("span", "lx-meta", meta));
    if (go) {
      const a = el("a", "ui-more", "Open"), side = el("span", "wf-go");
      a.href = "/flows/ticker/?t=" + encodeURIComponent(go);
      a.title = "Open " + go;
      if (act) {
        const b = el("button", "ui-more", act[0]);
        b.type = "button";
        b.title = act[1];
        b.addEventListener("click", act[2]);
        side.append(b);
      }
      side.append(a);
      bits.push(side);
    }
    head.replaceChildren(...bits);
  }

  function lead(score, right, left) {
    const box = el("div", "wf-dl");
    const n = el("span", "wf-ds");
    n.append(L ? L.fig(finite(score) ? String(score) : DASH, { size: "l" }) : el("b", "", finite(score) ? String(score) : DASH), el("span", "lx-pair", left));
    const rule = el("span", "wf-dr lx-plot");
    box.append(n, rule, el("span", "wf-dp", right));
    if (L) queueMicrotask(() => { if (rule.isConnected) L.rule(rule, { lo: 0, hi: 100, v: score, k: 0.9, tall: 14, ticks: 20, major: 5, refs: [{ v: FLAG_AT, text: "" }, { v: STRONG_AT, text: "" }], label: "Score " + score + " of 100; flagged from " + FLAG_AT + ", strong from " + STRONG_AT }); });
    return box;
  }

  function pairs(rows) {
    const box = el("dl", "wf-figs");
    for (const [k, v, why, none] of rows) {
      if (v === undefined) continue;
      const row = el("div", "wf-fig" + (v === null ? " is-none" : ""));
      row.append(el("dt", "", k), el("dd", "", v === null ? DASH + (none ? " " + none : "") : v));
      if (why) row.title = why;
      box.append(row);
    }
    return box;
  }

  const sentences = (t) => String(t || "").split(/(?<=[.!?])\s+(?=[A-Z0-9])/).filter(Boolean);
  function fitText(node, text, more) {
    const all = sentences(text);
    const cut = node.parentElement;
    let n = all.length;
    node.textContent = text;
    while (n > 1 && cut.scrollHeight > cut.clientHeight + 1) node.textContent = all.slice(0, --n).join(" ");
    if (more) more.hidden = n === all.length;
  }

  const HOURS = Object.freeze([[0, "By the close"], [1, "Next close"], [5, "Fifth close"]]);
  function outcome(c, doc) {
    const done = doc && Array.isArray(doc.outH) ? doc.outH : null;
    if (!done) return null;
    const box = el("div", "wf-out");
    box.append(el("span", "wf-out-t", "Since strong, the flagged way"));
    if (!c.out) { box.append(el("span", "wf-out-n", done.length ? "Not measured: no price or typical move." : "Measured from tonight's closes.")); return box; }
    for (const [k, label] of HOURS) {
      const v = done.includes(k) && finite(c.out[k]) ? c.out[k] : null, b = done.includes(k) && c.outB && finite(c.outB[k]) ? c.outB[k] : null;
      const cell = el("span", "lx-cell");
      const fig = el("b", "", v === null ? DASH : F.signed(v, 2) + "×");
      if (v !== null && L) fig.dataset.tone = L.toneOf(v);
      cell.title = v === null ? "This close is not in yet" : F.signed(v, 2) + " typical moves" + (b === null ? "" : "; " + F.signed(b, 2) + " beyond the market");
      cell.append(el("span", "", label), fig);
      box.append(cell);
    }
    return box;
  }

  function clusterDetail(src) {
    const c = src.clusters.find((q) => q.ck === S.ck) || null, seen = c && noteOf(c.ck);
    const key = [src.kind, src.session, src.doc ? 1 : src.doc === null ? 2 : 0, c && [c.ck, c.s, c.n, c.pc, c.ss, c.ox, c.pf, c.na ? 1 : 0, seen ? seen.text : ""], R.index ? 1 : 0, src.clusters.length ? 1 : 0, detail.clientWidth, detail.clientHeight].join("|");
    if (detail.dataset.key === key) return;
    detail.dataset.key = key;
    detail.replaceChildren();
    if (!c) {
      title("The cluster", null, null, null);
      detail.append(el("p", "wf-hint", src.clusters.length ? "Choose a cluster to read it." : src.doc === undefined ? "" : "No cluster to read."));
      return;
    }
    title(c.t + " " + (c.r === "c" ? "calls" : "puts"), c.t, F.day(c.e) + (finite(c.bk) && c.bk > 0 ? " · $" + F.strike(c.bk) : ""), c.t, src.kind === "live" && S.data.rows && S.data.rows.some((r) => r.ck === c.ck) ? ["Prints", "The prints of this cluster", () => openCluster(c.ck, c.t, c.r)] : null);
    const nn = seen;
    detail.append(lead(c.s, moneyOf(c.pc), finite(c.ss) ? "strong " + clock(c.ss).slice(0, 5) + " TRT" : "not strong yet"));
    const before = Number.isSafeInteger(c.nb) ? (c.nb === 0 ? "none" : F.int(c.nb)) : null;
    const after = c.na && finite(c.na.ts) ? c.na.min + " min" : finite(c.na) ? c.na + " min" : c.nau === 1 ? null : "none";
    detail.append(pairs([
      ["Prints", F.int(c.n) + (finite(c.ks) ? " at " + F.int(c.ks) + (c.ks === 1 ? " strike" : " strikes") : "")],
      ["Contracts", finite(c.ct) ? F.int(c.ct) : null],
      ["Sweeps", finite(c.sw) ? (c.sw === 0 ? "none" : F.int(c.sw)) : null],
      ["Distance", distanceOf(c.z), c.z === null ? "No typical move for this name in the nightly universe" : "From the price to the best print's strike", "no typical day"],
      ["IV vs 30-day", finite(c.ivg) ? F.signed(c.ivg, 1) + " pts" : null, "The best print's volatility less the name's 30-day level"],
      ["IV percentile", finite(c.ivp) ? F.int(c.ivp) : src.clusters.some((q) => finite(q.ivp)) ? null : undefined, "Where the 30-day level stood in the past year", "not known"],
      ["Stock then", !finite(c.ss) ? undefined : finite(c.ssp) ? "$" + F.px(c.ssp) : null, "The stock's price when the cluster turned strong"],
      ["First print", clock(c.first).slice(0, 5) + " TRT"],
      ["Headlines before", before, "In the two hours before the first print"],
      ["Headline after", after, "Minutes from the first print to the first headline after it", "not read"],
      ["Other expiries", Number.isSafeInteger(c.ox) ? (c.ox === 0 ? "none" : (c.oxf === 1 ? "≥" : "") + F.int(c.ox) + " · " + moneyOf(c.oxp)) : undefined, othersText(c)],
      ["Peers flagged", Number.isSafeInteger(c.pk) && c.pk > 0 && Number.isSafeInteger(c.pf) ? F.int(c.pf) + " of " + F.int(c.pk) : undefined, peersText(c)],
    ]));
    const out = outcome(c, src.doc), again = repeatText(c), past = el("div", "wf-notes");
    if (out) detail.append(out);
    if (again) past.append(el("p", "", again));
    if (again) detail.append(past);
    if (nn) {
      const box = el("div", "wf-note");
      box.setAttribute("role", "note");
      const text = el("p", "wf-dnnt"), more = el("button", "ui-more", "Whole note");
      more.type = "button";
      more.hidden = true;
      more.addEventListener("click", () => textSheet(c.t + " " + (c.r === "c" ? "calls" : "puts"), [nn.text], byText(nn)));
      const by = el("div", "wf-note-by");
      by.append(nmark(), el("span", "", nn.by === "model" ? "Neuron" : "Rule"), el("small", "", finite(c.ss) ? "written " + clock(c.ss).slice(0, 5) + " TRT, as it turned strong" : "written as it turned strong"), more);
      by.title = byText(nn);
      box.append(by, text);
      detail.append(box);
      fitText(text, nn.text, more);
      if (again && text.textContent.includes(" also strong in ")) { past.remove(); fitText(text, nn.text, more); }
    }
  }

  function textSheet(head, paragraphs, source) {
    const dlg = el("dialog", "wf-dlg wf-text"), box = el("div", "dg"), body = el("div", "body"), x = el("div", "x"), close = el("button", "link", "Close"), h2 = el("h2", "", head);
    h2.id = "wfTextT";
    dlg.setAttribute("aria-labelledby", "wfTextT");
    for (const t of paragraphs) if (t) body.append(el("p", "", t));
    if (source) body.append(el("p", "wf-lvby", source));
    close.type = "button";
    close.addEventListener("click", () => dlg.close());
    x.append(close);
    box.append(h2, body, x);
    dlg.append(box);
    dlg.addEventListener("close", () => dlg.remove());
    document.querySelector(".flows-main").append(dlg);
    dlg.showModal();
  }

  function printDetail() {
    const row = S.sel ? rowById(S.sel) : null, c = row ? clusterOf(row) : null;
    const key = "p" + JSON.stringify(row ? [row, c, partsOf(row), c && [headlineText(c), repeatText(c)], fdaText(row), detail.clientWidth, detail.clientHeight, document.fonts && document.fonts.status] : [empty.hidden, empty.textContent]);
    if (detail.dataset.key === key) return;
    detail.dataset.key = key;
    detail.replaceChildren();
    if (!row) {
      title("The print", null, null, null);
      detail.append(el("p", "wf-hint", empty.hidden ? "Choose a print to see how the rule scored it." : empty.textContent));
      return;
    }
    title(row.t + " " + rightWord(row.r) + " " + F.strike(row.k), row.t, F.day(row.e) + " · " + clock(row.ts) + " TRT", row.t, c ? ["Cluster", "The cluster this print is part of", () => pickCluster(row.ck, false)] : null);
    detail.append(lead(row.s, moneyOf(row.pc), levelOf(row.s) === "strong" ? "strong" : "flagged"));
    const facts = el("p", "wf-facts");
    facts.append(
      factLine("Size", F.int(row.sz) + " × $" + F.px(row.px)),
      factLine("Premium", moneyOf(row.pc)),
      factLine("Spot", finite(row.sp) ? "$" + F.px(row.sp) : DASH),
      factLine("Distance", distanceOf(row.z), "No typical move or spot for this name in the nightly universe"),
      factLine("IV", finite(row.iv) ? F.pct(row.iv, 1) : DASH),
      factLine("IV vs 30-day", finite(row.ivg) ? F.signed(row.ivg, 1) + " pts" : null, "No 30-day IV for this name at the last close, or no IV with the print"),
      factLine("IV percentile", finite(row.ivp) ? F.int(row.ivp) : null, "No IV percentile for this name in the nightly universe"),
      factLine("Δ", finite(row.dl) ? F.px(row.dl, 2) : DASH),
      factLine("OI", finite(row.oi) ? F.int(row.oi) : DASH),
      factLine("Volume", finite(row.vol) ? F.int(row.vol) : DASH),
    );
    detail.append(facts);
    const comps = el("div", "wf-comps");
    comps.setAttribute("aria-label", "How the score is built");
    for (const p of partsOf(row)) comps.append(compRow(p, row));
    detail.append(comps);
    const notes = el("div", "wf-notes");
    const note = (t) => { const n = el("p", "", t); n.title = t; return n; };
    if (c) {
      notes.append(clusterLine("Cluster: " + F.int(c.n) + (c.n === 1 ? " print" : " prints") + ", " + moneyOf(c.pc) + ", " + F.int(c.ks) + (c.ks === 1 ? " strike" : " strikes") + ", score " + c.s + ", " + (c.last > c.first ? clock(c.first) + " to " + clock(c.last) : "at " + clock(c.first)) + " TRT." + (othersText(c) ? " " + othersText(c) : "") + (peersText(c) ? " " + peersText(c) : "")));
      notes.append(note(headlineText(c)));
      const again = repeatText(c);
      if (again) notes.append(note(again));
    }
    notes.append(note(row.rk ? "No earnings report dated before this expiry in the nightly universe." : "No report date for this name in the nightly universe, so one before expiry is not ruled out."));
    const fda = fdaText(row);
    if (fda) notes.append(note(fda));
    detail.append(notes);
    fitDetail();
  }

  function fitDetail() {
    if (NARROW.matches) return;
    const lines = [...detail.querySelectorAll(".wf-notes p")], order = [...lines.filter((n) => n.classList.contains("is-cluster")), ...lines.filter((n) => !n.classList.contains("is-cluster")).reverse()];
    for (const n of order) {
      const box = n.parentElement;
      if (detail.scrollHeight <= detail.clientHeight + 0.5 && box.scrollHeight <= box.clientHeight + 0.5) break;
      n.hidden = true;
    }
  }

  function clusterLine(t) {
    const n = el("p", "is-cluster", t);
    n.title = t;
    return n;
  }

  function headlineText(c) {
    const before = Number.isSafeInteger(c.nb) ? c.nb : null;
    const after = c.na && finite(c.na.ts) ? c.na : null;
    const b = before === null ? "Headlines before the first print were not read." : before === 0 ? "No headline in the two hours before the first print." : before + (before === 1 ? " headline" : " headlines") + " in the two hours before the first print.";
    const a = after ? " First headline after it: " + after.min + " min later, " + JSON.stringify(String(after.h || "")) + "." : c.nau === 1 ? " Headlines after it were not read." : " No headline after it yet.";
    const late = newsLate(c);
    return b + a + (late === null ? "" : " It came " + late + " min after the cluster turned strong.");
  }

  function newsLate(c) {
    const after = c && c.na && finite(c.na.ts) ? c.na : null;
    return after && finite(c.ss) && after.ts > c.ss ? Math.max(0, Math.round((after.ts - c.ss) / 60000)) : null;
  }

  function othersText(c) {
    if (!c || !Number.isSafeInteger(c.ox) || c.ox < 0 || !Number.isSafeInteger(c.oxp) || c.oxp < 0) return null;
    const side = c.r === "c" ? "calls" : "puts";
    const floor = c.oxf === 1 ? "at least " : "";
    if (c.ox === 0) return floor ? null : "No other expiry of " + c.t + " " + side + " has scored " + FLAG_AT + " or more.";
    return (floor ? "At least " : "") + F.int(c.ox) + (c.ox === 1 ? " other expiry" : " other expiries") + " of " + c.t + " " + side + " also scored " + FLAG_AT + " or more, " + floor + moneyOf(c.oxp) + " of premium.";
  }

  const PEER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;

  function peersText(c) {
    const list = c && Array.isArray(c.pn) ? c.pn : null;
    if (!c || !Number.isSafeInteger(c.pk) || c.pk < 1 || !Number.isSafeInteger(c.pf) || c.pf < 0 || c.pf > c.pk || !list || list.length !== c.pf || !list.every((q) => typeof q === "string" && PEER_RE.test(q))) return null;
    const side = c.r === "c" ? "calls" : "puts";
    const one = "The name that moves most with " + c.t + " beyond the market";
    const all = "the " + F.int(c.pk) + " names that move most with " + c.t + " beyond the market";
    if (c.pf === 0) return c.oxf === 1 ? null : c.pk === 1 ? one + " has no " + side + " scored " + FLAG_AT + " or more." : "None of " + all + " has " + side + " scored " + FLAG_AT + " or more.";
    if (c.pk === 1) return one + ", " + list[0] + ", also has " + side + " scored " + FLAG_AT + " or more.";
    return (c.oxf === 1 ? "At least " : "") + F.int(c.pf) + " of " + all + " also " + (c.pf === 1 ? "has " : "have ") + side + " scored " + FLAG_AT + " or more: " + list.join(", ") + ".";
  }

  function peersChip(c) {
    const said = peersText(c);
    if (!said || !(c.pf > 0)) return null;
    const n = el("span", "wf-sw is-peer", (c.oxf === 1 ? "\u2265" : "") + c.pf + "/" + c.pk + " peers");
    n.title = said;
    return n;
  }

  function othersChip(c) {
    if (!c || !Number.isSafeInteger(c.ox) || c.ox < 1) return null;
    const n = el("span", "wf-sw is-more", "+" + c.ox + " exp");
    n.title = othersText(c);
    return n;
  }

  function newsChip(c) {
    const late = newsLate(c);
    if (late === null) return null;
    const n = el("span", "wf-sw is-news", "News");
    n.title = "A headline on " + c.t + " came " + late + " min after this cluster turned strong, " + c.na.min + " min after its first print.";
    return n;
  }

  const REPEAT = Object.freeze({ v: 1, sessions: 20, daysSaid: 5 });
  const REPEAT_TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
  const R = { index: null, asked: false };

  function repeatValid(raw) {
    if (!raw || typeof raw !== "object" || raw.v !== REPEAT.v || !Array.isArray(raw.sessions) || !Array.isArray(raw.cut)) return null;
    const { sessions, cut } = raw;
    if (sessions.length > REPEAT.sessions || cut.length !== sessions.length) return null;
    for (let i = 0; i < sessions.length; i++) {
      if (typeof sessions[i] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(sessions[i]) || (i > 0 && !(sessions[i] < sessions[i - 1])) || (cut[i] !== 0 && cut[i] !== 1)) return null;
    }
    if (!raw.names || typeof raw.names !== "object" || Array.isArray(raw.names)) return null;
    const names = {};
    for (const [t, list] of Object.entries(raw.names)) {
      if (!REPEAT_TICKER.test(t) || !Array.isArray(list)) return null;
      let last = -1;
      for (const e of list) {
        if (!Array.isArray(e) || e.length !== 2 || !Number.isSafeInteger(e[0]) || e[0] <= last || e[0] >= sessions.length || ![1, 2, 3].includes(e[1])) return null;
        last = e[0];
      }
      names[t] = list.map((e) => [e[0], e[1]]);
    }
    return { v: raw.v, sessions: [...sessions], cut: [...cut], names };
  }

  function repeatOf(c) {
    const session = source().session;
    const index = R.index;
    if (!index || !c || typeof c.t !== "string" || (c.r !== "c" && c.r !== "p") || !session || !/^\d{4}-\d{2}-\d{2}$/.test(session)) return null;
    const before = [];
    index.sessions.forEach((s, i) => { if (s < session) before.push(i); });
    if (!before.length) return null;
    const bit = c.r === "c" ? 1 : 2;
    const at = new Map(Array.isArray(index.names[c.t]) ? index.names[c.t] : []);
    const days = [];
    let other = 0;
    for (const i of before) {
      const b = at.get(i) || 0;
      if (b & bit) days.push(index.sessions[i]);
      else if (b & (3 ^ bit)) other++;
    }
    const cut = before.reduce((n, i) => n + (index.cut[i] === 1 ? 1 : 0), 0);
    return { n: days.length, of: before.length, days, other, cut };
  }

  function repeatText(c) {
    const rep = repeatOf(c);
    if (!rep) return null;
    const side = c.r === "c" ? "calls" : "puts";
    const otherSide = c.r === "c" ? "puts" : "calls";
    const kept = rep.of === 1 ? "the kept session before this one" : "the " + rep.of + " kept sessions before this one";
    if (rep.n === 0) {
      if (rep.cut > 0) return null;
      const also = rep.other > 0 ? (rep.of === 1 ? "; its " + otherSide + " were" : "; its " + otherSide + " were, in " + rep.other + " of them") : "";
      return c.t + " " + side + " were not strong in " + kept + also + ".";
    }
    const shown = rep.days.slice(0, REPEAT.daysSaid).map((d) => F.day(d)).join(", ");
    const more = rep.days.length > REPEAT.daysSaid ? " and " + (rep.days.length - REPEAT.daysSaid) + " more" : "";
    if (rep.of === 1) return c.t + " " + side + " were also strong in " + kept + ", " + shown + ".";
    return c.t + " " + side + " were also strong in " + (rep.cut > 0 ? "at least " : "") + rep.n + " of " + kept + ": " + shown + more + ".";
  }

  function againChip(c) {
    const rep = repeatOf(c);
    if (!rep || rep.n < 1) return null;
    const n = el("span", "wf-sw is-again", "Again " + (rep.cut > 0 ? "\u2265" : "") + rep.n + "/" + rep.of);
    n.title = repeatText(c);
    return n;
  }

  function repeatRead() {
    if (R.asked) return;
    R.asked = true;
    fetch("/api/flows/fall-repeat", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((body) => { const index = repeatValid(body); if (index) { R.index = index; paint(); } });
  }

  const tagList = (c) => [fdaChip(c), newsChip(c), othersChip(c), peersChip(c), againChip(c)].filter(Boolean);
  const clusterSaid = (c) => {
    const reach = reachOf(c.z), nn = noteOf(c.ck);
    return c.t + " " + rightWord(c.r).toLowerCase() + " " + F.day(c.e) + ", " + c.n + " prints, " + moneyOf(c.pc) + ", cluster score " + c.s + (reach ? ", best strike " + reach : "") + ". " + headlineText(c) + (fdaText(c) ? " " + fdaText(c) : "") + (c.ox > 0 && othersText(c) ? " " + othersText(c) : "") + (peersText(c) ? " " + peersText(c) : "") + (nn ? " Neuron note: " + nn.text : "");
  };
  const lastOf = (doc) => { const d = doc && Array.isArray(doc.outH) ? doc.outH : []; return d.includes(5) ? 5 : d.includes(1) ? 1 : d.includes(0) ? 0 : null; };

  function clusterCols(horizon, all) {
    const { cell, put, why } = T, end = horizon === null ? null : HOURS.find(([k]) => k === horizon);
    const num = (k, t, min, p, get, show, o = {}) => ({ k, t, min, p, by: (r) => (finite(get(r)) ? get(r) : null), f: (n, r) => put(n, finite(get(r)) ? show(get(r)) : null), ...o });
    return [
      { k: "i", t: "", min: 18, w: "18px", p: 5, f: (n, r, c) => put(n, String(c.i + 1)) },
      cell.name({ min: 62, firm: all === true || WIDE.matches }),
      { k: "side", t: "Side", l: true, min: 44, f: (n, r) => put(n, r.r === "c" ? "▲ Call" : "▼ Put", r.r === "c" ? "up" : "down") },
      { k: "e", t: "Expiry", min: 44, p: 1, by: (r) => r.e, first: "asc", f: (n, r) => put(n, F.day(r.e)) },
      num("bk", "Strike", 48, 7, (r) => (r.bk > 0 ? r.bk : null), (v) => F.strike(v), { said: "The best print's strike" }),
      num("n", "Prints", 36, 4, (r) => r.n, (v) => F.int(v)),
      num("pc", "Premium", 54, 0, (r) => r.pc, (v) => moneyOf(v)),
      num("z", "Out", 40, 6, (r) => r.z, (v) => F.px(v, 1) + "×", { said: "How far out the best strike is, in typical moves" }),
      num("ss", "Strong at", 48, 3, (r) => r.ss, (v) => clock(v).slice(0, 5), { first: "asc", said: "When it turned strong, TRT" }),
      end ? num("o" + horizon, end[1], 62, 2, (r) => (r.out ? r.out[horizon] : null), (v) => F.signed(v, 2) + "×", {
        said: "Typical moves since strong, the flagged way",
        f: (n, r) => { const v = r.out && finite(r.out[horizon]) ? r.out[horizon] : null; put(n, v === null ? null : F.signed(v, 2) + "×", L.toneOf(v)); why(n, v === null ? "No price or typical move for this name" : null); },
      }) : null,
      { ...cell.share((r) => ({ v: finite(r.s) ? r.s / 100 : null, mark: STRONG_AT / 100, text: String(r.s), said: "Score " + r.s + " of 100, strong from " + STRONG_AT }), { by: (r) => r.s }), k: "sc", t: "Score", p: 0, min: 84 },
      { k: "tags", t: "Also", l: true, min: 130, p: 8, w: "minmax(130px, 1fr)", f: (n, r) => { const key = r.ck + "|" + [r.fd, r.ox, r.pf, r.na ? r.na.min : "", R.index ? 1 : 0].join(); if (n.lxK === key) return; n.lxK = key; n.replaceChildren(...tagList(r)); } },
    ].filter(Boolean);
  }

  const made = { clusters: null, sig: "" };
  const clustersShown = (src) => src.clusters.filter((c) => (!S.filter.right || c.r === S.filter.right) && (!S.filter.t || c.t === S.filter.t));

  function clustersEmpty(src, rows) {
    if (rows.length) return "";
    if (src.clusters.length) return "No cluster matches these filters.";
    if (src.kind === "live") return "No print has passed every gate yet this session.";
    if (src.kind !== "kept") return emptyText(S.data, 0);
    return src.doc === undefined ? "Reading " + F.day(src.session) + "." : src.doc === null ? F.day(src.session) + " could not be read." : src.doc.status === "ok" ? "No cluster scored strong in this session." : "The Waterfall kept no record of this session.";
  }

  function paintClusters(src) {
    const rows = clustersShown(src), horizon = lastOf(src.doc), sig = String(horizon);
    note(clustersEmpty(src, rows));
    if (src.kind === "kept" && src.doc === null && !empty.querySelector("button")) empty.append(" ", retry(() => { S.docs.delete(src.session); readDoc(src.session); paint(); }));
    clu.hidden = !rows.length;
    clu.style.height = NARROW.matches && rows.length ? 24 + rowHeight(clu, "--wf-crow", 44) * Math.min(rows.length, S.more ? rows.length : 8) + "px" : "";
    if (!T) {
      clu.replaceChildren(...rows.map((c) => el("p", "wf-cr", c.t + " " + rightWord(c.r) + " " + F.day(c.e) + " · " + moneyOf(c.pc) + " · " + c.s)));
      return;
    }
    if (!made.clusters || made.sig !== sig + WIDE.matches) {
      clu.replaceChildren();
      made.sig = sig + WIDE.matches;
      made.clusters = T.table(clu, {
        label: "Strong clusters", fill: WIDE.matches ? [26, 34] : [24, 30], cols: clusterCols(horizon), key: (r) => r.ck, sorts: true, said: clusterSaid, on: (r) => r.ck === S.ck,
        pick: (r) => pickCluster(r.ck, true), peek: (r) => { if (scene) scene.select(r ? r.ck : S.ck); },
        fit: (shown, total) => footer(shown, total, S.cut > 0 ? F.int(S.cut) + " weaker not kept" : "strongest first" + (horizon === null || NARROW.matches ? "" : ", moves in typical days"), allClusters, S.csv),
      });
    }
    made.clusters.set(rows);
    if (!rows.length) foot.replaceChildren();
  }

  function allClusters() {
    if (NARROW.matches) { S.more = true; paint(); return; }
    const src = source(), dlg = el("dialog", "wf-dlg wf-every"), box = el("div", "dg"), h2 = el("h2", "", "Strong clusters, " + (src.kind === "live" ? "so far" : F.day(src.session))), host = el("div", "wf-every-t"), x = el("div", "x"), close = el("button", "link", "Close");
    h2.id = "wfEveryT";
    dlg.setAttribute("aria-labelledby", "wfEveryT");
    close.type = "button";
    close.addEventListener("click", () => dlg.close());
    x.append(close);
    box.append(h2, host, x);
    dlg.append(box);
    dlg.addEventListener("close", () => dlg.remove());
    document.querySelector(".flows-main").append(dlg);
    dlg.showModal();
    T.table(host, { label: "Every strong cluster", cols: clusterCols(lastOf(src.doc), true), key: (r) => r.ck, sorts: true, scroll: true, said: clusterSaid, pick: (r) => { dlg.close(); pickCluster(r.ck, true); } }).set(clustersShown(src));
  }

  function pickCluster(ck, open) {
    S.ck = ck;
    if (viewOf(source()) !== "clusters") S.view = "clusters";
    paint();
    if (open && NARROW.matches) openCard();
  }

  function openCard() {
    const dlg = $("wfCardDlg"), card = $("wfCard");
    if (!dlg || dlg.open) return;
    $("wfCardIn").append(card);
    dlg.showModal();
    paintDetail(source(), viewOf(source()));
  }

  function openCluster(ck, t, r) {
    find.value = t;
    S.filter.t = t;
    S.filter.right = r;
    pickRight(r);
    S.view = "prints";
    const d = S.data;
    let best = null;
    for (const x of d && Array.isArray(d.rows) ? d.rows : []) if (x.ck === ck && keep(x, S.filter) && (!best || x.s > best.s || (x.s === best.s && x.pc > best.pc))) best = x;
    if (best) S.sel = best.id;
    paint();
    if (best && NARROW.matches) openCard();
  }

  function noteItem(n) {
    const b = el("button", "wf-nn" + (n.by === "model" ? " is-model" : ""));
    b.type = "button";
    const h = el("span", "wf-nnh");
    h.append(nmark(), el("b", "", n.t), el("span", "wf-side " + (n.r === "c" ? "is-up" : "is-down"), (n.r === "c" ? "▲ Call " : "▼ Put ") + F.day(n.e)), el("span", "wf-nnat", clock(n.at).slice(0, 5) + " TRT"), el("b", "wf-nnsc", finite(n.s) ? String(n.s) : DASH));
    b.append(h, el("span", "wf-nnt", n.text));
    b.title = n.text + " " + byText(n) + ".";
    b.setAttribute("aria-label", "Neuron note on " + n.t + " " + rightWord(n.r).toLowerCase() + " " + F.day(n.e) + " at " + clock(n.at) + " TRT. " + n.text + " " + byText(n) + ".");
    b.addEventListener("click", () => pickCluster(n.ck, true));
    return b;
  }

  function paintNotes(src) {
    const notes = src.kind === "live" ? notesOf(S.data && S.data.meta) : [];
    nns.hidden = !notes.length;
    nns.replaceChildren();
    if (!notes.length) return;
    const each = rowHeight(nns, "--wf-nrow", 56);
    const room = NARROW.matches ? 3 : Math.max(1, Math.floor((nns.clientHeight + 0.5) / each));
    for (const n of notes.slice(0, room)) nns.append(noteItem(n));
  }

  function paintFunnel(src) {
    const f = funnelOf(src), body = fun.tBodies[0];
    body.replaceChildren();
    if (!f) return;
    for (const r of f.rows) {
      const row = el("tr", "wf-fr" + (r.k === "pass" ? " is-pass" : "")), head = el("th", "wf-fl", r.label);
      head.scope = "row";
      row.append(head, el("td", "n", F.int(r.n)), el("td", "wf-fs", r.share === null ? DASH : F.pct(r.share, r.share < 0.001 && r.n > 0 ? 2 : 1)));
      body.append(row);
    }
  }

  function record() {
    if (!rec || !UI.defer) return;
    UI.defer("fall-past", { when: "idle" }).then(() => {
      const past = window.FlowsUI.fallPast;
      if (!past) return;
      if (typeof past.record === "function") past.record(rec, $("wfRecM"));
      if (typeof past.csv === "function") {
        const b = el("button", "ui-more", "CSV");
        b.type = "button";
        b.title = "Download this session's clusters";
        b.addEventListener("click", () => { const src = source(); if (src.kind === "kept" && src.doc) window.FlowsUI.fallPast.csv(src.doc); });
        S.csvB = b;
        paint();
      }
    });
  }

  function paintHeld() {
    heldBox.hidden = !S.hover || !S.arrived || prints.hidden;
    if (heldBox.hidden) return;
    const low = !heads.getClientRects().length;
    heldBox.classList.toggle("is-low", low);
    if (!low) heldBox.style.setProperty("--wf-ht", prints.offsetTop + "px");
    wordAs(resume, F.int(S.arrived) + (S.arrived === 1 ? " new print" : " new prints") + " · Show");
  }

  function markAsk(src, view) {
    const b = document.body;
    const row = view === "prints" ? (S.sel ? rowById(S.sel) : null) : src.kind === "live" ? src.clusters.find((c) => c.ck === S.ck) || null : null;
    const ck = row && typeof row.ck === "string" && HASH_CK.test(row.ck) ? row.ck : null;
    if (!b || ck === S.asked) return;
    S.asked = ck;
    if (!ck) { b.removeAttribute("data-ask-sel"); b.removeAttribute("data-ask-sel-label"); return; }
    b.setAttribute("data-ask-sel-label", row.t + " " + rightWord(row.r).toLowerCase() + "s · " + F.day(row.e));
    b.setAttribute("data-ask-sel", ck);
  }

  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const liveMeta = () => { const f = S.data ? funnelOf(S.data.meta) : null; return f && f.read > 0 ? S.data.meta : null; };
  const held = { from: null, clusters: [] };
  function clustersOf(from) {
    if (held.from === from) return held.clusters;
    const rows = from && Array.isArray(from.clusters) ? from.clusters : [];
    held.from = from;
    held.clusters = rows.filter((c) => c && finite(c.s)).map((c) => (typeof c.ck === "string" ? c : { ...c, ck: c.id }));
    return held.clusters;
  }

  function source() {
    const meta = liveMeta();
    if (meta && (S.day === null || S.day === LIVE_DAY)) return { kind: "live", session: typeof meta.session === "string" ? meta.session : null, funnel: meta.funnel, levels: meta.levels, clusters: clustersOf(meta), doc: null };
    const row = (S.days || []).find((d) => d.session === S.day) || (S.days || [])[0] || null;
    if (!row) return { kind: "none", session: null, funnel: null, levels: null, clusters: [], doc: null };
    const doc = S.docs.get(row.session), ok = doc && doc.status === "ok" ? doc : null;
    return { kind: "kept", session: row.session, n: row.n, funnel: row.funnel || (ok && ok.funnel) || null, levels: row.levels || (ok && ok.levels) || null, clusters: ok ? clustersOf(ok) : [], doc };
  }

  function viewOf(src) {
    if (src.kind !== "live") return src.kind === "kept" ? "clusters" : "prints";
    if (S.auto === null) S.auto = S.data.rows && S.data.rows.some((r) => keep(r, S.filter)) ? "prints" : "clusters";
    return S.view || S.auto;
  }

  const WHYS = Object.freeze({ 404: "They are closed for this account.", 503: "The store did not answer.", shape: "The answer was unreadable." });
  const whyOf = (e) => { const m = e && e.message; return WHYS[m] || (/^\d+$/.test(m) ? "HTTP " + m + "." : "No connection."); };
  function get(url) {
    return fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json().catch(() => Promise.reject(new Error("shape"))) : Promise.reject(new Error(String(r.status)))));
  }

  function readDays() {
    get("/api/flows/fall-days").then((b) => { S.days = b && Array.isArray(b.days) ? b.days.filter((d) => d && DAY_RE.test(d.session)).slice(0, 8) : []; S.daysWhy = null; }, (e) => { S.days = []; S.daysWhy = "The stored sessions could not be read. " + whyOf(e); })
      .then(() => { wantDoc(); paint(); });
  }

  function wantDoc() {
    const src = source();
    if (src.kind === "kept" && !S.docs.has(src.session)) readDoc(src.session);
  }

  const reading = new Set();
  function readDoc(day) {
    if (reading.has(day)) return;
    reading.add(day);
    get("/api/flows/fall-day?d=" + encodeURIComponent(day)).then((doc) => { S.docs.set(day, doc && typeof doc === "object" ? doc : null); }, () => { S.docs.set(day, null); }).then(() => { reading.delete(day); paint(); });
  }

  function pickDay(day) {
    S.day = day;
    S.ck = null;
    S.more = false;
    wantDoc();
    paint();
  }

  function retry(run) {
    const b = el("button", "ui-more", "Retry");
    b.type = "button";
    b.addEventListener("click", () => { S.refocus = true; run(); });
    return b;
  }

  function refocus() {
    if (!S.refocus || S.days === null || reading.size) return;
    S.refocus = false;
    if (document.activeElement && document.activeElement !== document.body) return;
    const to = root.querySelector(".wf-say .ui-more, .wf-empty:not([hidden]) .ui-more") || dayList.querySelector('[aria-current="true"]');
    if (to) to.focus({ preventScroll: true });
  }

  const cascadeOf = (o) => (SCENE && o ? SCENE.cascade(o.funnel, o.levels) : null);

  function sentence(src) {
    const f = funnelOf(src), lv = levelsOf(src), b = (t) => el("b", "", t);
    if (src.kind === "none") return S.days === null ? ["Reading the last session."] : S.daysWhy ? [S.daysWhy + " ", retry(() => { S.days = null; readDays(); paint(); })] : [waiting()];
    if (!f) return ["Session of " + F.day(src.session) + ": the gates were not kept."];
    const passed = F.int(f.rows[f.rows.length - 1].n), made = src.kind === "kept" ? src.n : src.clusters.filter((c) => c.s >= STRONG_AT).length;
    const rest = !lv.strong || !finite(made) ? [" passed every gate."] : [" passed and ", b((made ? F.int(made) : "no") + (made === 1 || !made ? " cluster" : " clusters")), " scored strong."];
    return src.kind === "live" ? [b(F.num(f.read)), " prints read so far; ", b(passed), ...rest] : ["Of " + F.num(f.read) + " prints on ", b(F.day(src.session)), ", ", b(passed), ...rest];
  }

  function paintLead(src) {
    const bits = sentence(src), text = bits.map((x) => (typeof x === "string" ? x : x.textContent)).join("");
    if (sayLine.textContent !== text) sayLine.replaceChildren(...bits);
    const live = liveMeta(), days = (S.days || []).slice().reverse();
    const all = days.map((d) => ({ day: d.session, label: F.day(d.session), c: cascadeOf(d), n: d.n, strong: levelsOf(d).strong })).concat(live ? [{ day: LIVE_DAY, label: "Live", c: cascadeOf(live), n: clustersOf(live).filter((c) => c.s >= STRONG_AT).length, strong: levelsOf(live).strong }] : []);
    const at = src.kind === "live" ? LIVE_DAY : src.session, key = JSON.stringify([at, all.map((d) => [d.day, d.n, d.c && Math.round(200 * Math.log10(1 + d.c.read))])]);
    if (dayList.dataset.key === key) return;
    dayList.dataset.key = key;
    dayList.hidden = $("wfDaysK").hidden = all.length < 2;
    const had = dayList.contains(document.activeElement), top = all.reduce((m, d) => Math.max(m, d.c ? d.c.read : 0), 1);
    dayList.replaceChildren(...all.map((d) => {
      const li = el("li"), b = el("button", "wf-day"), pic = el("span", "wf-day-p lx-plot"), on = d.day === at;
      b.type = "button";
      b.dataset.day = d.day;
      b.tabIndex = on ? 0 : -1;
      if (on) b.setAttribute("aria-current", "true");
      b.setAttribute("aria-label", d.label + (d.c ? ": " + F.int(d.c.read) + " prints read" : "") + (finite(d.n) ? ", " + F.int(d.n) + " strong clusters" : ""));
      b.append(pic, el("span", "wf-day-t", d.label), el("span", "wf-day-n", finite(d.n) ? F.int(d.n) : DASH));
      li.append(b);
      if (SCENE && d.c) requestAnimationFrame(() => { if (pic.isConnected) SCENE.mini(pic, d.c, top); });
      return li;
    }));
    const on = dayList.querySelector('[aria-current="true"]');
    if (on) dayList.scrollLeft = on.offsetLeft - dayList.clientWidth + on.offsetWidth + 40;
    if (had && on) on.focus({ preventScroll: true });
  }

  let scene = null;
  const META = { gates: $("wfHeroM").textContent, field: $("wfFieldM").textContent };
  function readScene(x) {
    const g = $("wfHeroM"), f = $("wfFieldM");
    g.textContent = x && !x.field ? x.v : META.gates;
    f.textContent = x && x.field ? x.v : META.field;
    f.parentElement.classList.toggle("is-read", !!(x && x.field));
    $("wfHeroT").textContent = x && !x.field ? x.k : "Gates";
    if (x && document.activeElement === $("wfScene")) $("wfSceneSaid").textContent = (x.k ? x.k + ": " : "") + x.v;
  }

  function paintScene(src) {
    if (!SCENE) return;
    const by = (r) => src.clusters.filter((c) => c.r === r && c.s >= STRONG_AT), sum = (list) => list.reduce((n, c) => n + (finite(c.pc) ? c.pc : 0), 0), calls = by("c"), puts = by("p");
    const sides = calls.length + puts.length ? ["▲ " + F.int(calls.length) + " " + moneyOf(sum(calls)), "▼ " + F.int(puts.length) + " " + moneyOf(sum(puts))] : ["", ""];
    [...$("wfSides").children].forEach((n, i) => { if (n.textContent !== sides[i]) n.textContent = sides[i]; });
    if (!scene) scene = SCENE.scene($("wfScene"), { read: readScene, pick: (ck) => pickCluster(ck, true) });
    const none = src.kind === "live" ? "No cluster has scored " + STRONG_AT + " yet." : src.kind === "none" ? "" : src.doc === undefined ? "" : src.doc === null ? "The clusters could not be read." : "No cluster scored strong.";
    scene.set({ day: src.session, cascade: cascadeOf(src), clusters: src.clusters.filter((c) => c.s >= STRONG_AT), none });
    scene.select(viewOf(src) === "clusters" ? S.ck : null);
  }

  function paintMain(src, view) {
    const live = src.kind === "live";
    $("wfView").hidden = !live;
    $("wfLevel").hidden = view !== "prints" || src.kind === "none";
    prints.hidden = view !== "prints" || src.kind === "none";
    clu.hidden = view === "prints";
    const h2 = $("wfMainT");
    h2.textContent = view === "prints" ? "Prints" : "Strong clusters";
    h2.classList.toggle("visually-hidden", live);
    if (live && S.segs.view && typeof S.segs.view.pick === "function") S.segs.view.pick(view === "prints" ? 1 : 0);
    S.csv = src.kind === "kept" && src.clusters.length ? S.csvB || null : null;
    S.cut = src.doc && finite(src.doc.cut) ? src.doc.cut : 0;
    if (view === "prints") paintList(); else paintClusters(src);
  }

  function choose(src, view) {
    if (view !== "clusters") return;
    if (S.want && src.clusters.some((c) => c.ck === S.want.ck)) { S.ck = S.want.ck; S.want = null; }
    if (!src.clusters.some((c) => c.ck === S.ck)) { const c = clustersShown(src)[0]; S.ck = c && !NARROW.matches ? c.ck : null; }
  }

  function paint() {
    const src = source(), view = viewOf(src);
    root.dataset.source = src.kind === "none" && S.days === null ? "wait" : src.kind;
    choose(src, view);
    stamp(S.data, src);
    strip(S.data, src);
    paintLead(src);
    paintScene(src);
    paintFunnel(src);
    paintMain(src, view);
    paintHeld();
    paintLive(src);
    paintNotes(src);
    paintDetail(src, view);
    markAsk(src, view);
    refocus();
    const a = S.announce && Date.now() < S.announce.until ? S.announce.text : null;
    say(a || (src.kind === "kept" ? "Session of " + F.day(src.session) + ", " + F.int(src.n) + " strong clusters." : !S.data ? waiting() : (S.data.fresh && S.data.fresh.state === "live" ? "Live. " : "") + F.int(visibleRows().length) + " flagged prints shown."));
  }

  const LIVE_MS = 40 * 60000;
  const LIVE_POLL_MS = 55000;
  const R5 = { at: 0, body: null, key: null };
  const liveBox = $("wfLive"), liveAt = $("wfLiveAt"), liveX = $("wfLiveX"), liveMore = $("wfLiveMore"), liveT = $("wfLiveT");
  const briefSource = (d) => (d.by === "model" ? "Model wording" + (d.modelName ? ", " + d.modelName : "") + " · every figure and name printed by the site" : "Written by the site's rule · no model");
  const hhmm = (ms) => clock(ms).slice(0, 5);
  const liveSource = (n) => (n.llm ? "Model wording" + (n.modelName ? ", " + n.modelName : "") + " · every figure, name and side printed by the site" : "Written from the windows' own figures · no model");
  const liveNotes = (b) => (b && b.status === "ok" && Array.isArray(b.notes) ? b.notes.filter((n) => n && typeof n.text === "string" && n.text && finite(n.from) && finite(n.to) && finite(n.at)) : []);

  function keptBrief(src) {
    const d = src.doc && src.doc.debrief;
    return d && typeof d.text === "string" && d.text ? { ...d, session: src.session } : null;
  }

  function liveText(text) {
    if (liveX.dataset.key === text + liveX.parentElement.clientHeight + liveX.clientWidth) return;
    fitText(liveX, text, null);
    liveX.dataset.key = text + liveX.parentElement.clientHeight + liveX.clientWidth;
  }

  function paintLive(src = source()) {
    if (!liveBox) return;
    const b = R5.body, kept = src.kind === "kept";
    if ((b && b.status === "off" && !kept) || (kept && src.doc !== undefined && !keptBrief(src))) { liveBox.hidden = true; return; }
    liveBox.hidden = false;
    const notes = kept ? [] : liveNotes(b);
    const n = notes[0] || null;
    const fresh = n && Date.now() - n.at <= LIVE_MS;
    const brief = kept ? keptBrief(src) : !fresh && b && b.debrief && typeof b.debrief.text === "string" && b.debrief.text && typeof b.debrief.session === "string" && (!b.session || b.debrief.session >= b.session) ? b.debrief : null;
    R5.brief = brief;
    if (kept && !brief) {
      liveBox.dataset.state = "pending";
      liveT.textContent = "Neuron debrief";
      liveAt.lastChild.textContent = "";
      liveText("Reading the debrief.");
      liveMore.disabled = true;
      return;
    }
    if (brief) {
      liveBox.dataset.state = "debrief";
      if (liveT && liveT.textContent !== "Neuron debrief") liveT.textContent = "Neuron debrief";
      const on = kept && brief.session === src.session ? "" : F.day(brief.session);
      if (liveAt.lastChild.textContent !== on) liveAt.lastChild.textContent = on;
      liveText(brief.text);
      liveX.title = briefSource(brief) + "." + (brief.record ? " " + brief.record : "");
      liveMore.disabled = false;
      liveMore.title = "";
      liveMore.textContent = "Whole debrief";
      R5.key = "debrief|" + brief.session;
      return;
    }
    if (liveT && liveT.textContent !== "Neuron live read") liveT.textContent = "Neuron live read";
    const state = !b ? "pending" : b.status === "unavailable" ? "held" : !n ? "pending" : fresh ? (n.llm ? "live" : "rule") : "closed";
    liveBox.dataset.state = state;
    const at = liveAt.lastChild;
    const said = !b ? "Waiting" : b.status === "unavailable" ? "Not loaded" : !n ? "No read yet"
      : (fresh ? "Live · " : "Last read · ") + hhmm(n.from) + " to " + hhmm(n.to) + " TRT";
    if (at.textContent !== said) at.textContent = said;
    const text = n ? n.text : b && b.status === "unavailable" ? "The Neuron's reads could not be loaded. The prints are unaffected." : "The Neuron reads the flagged windows every five minutes in the session.";
    liveText(text);
    liveX.title = n ? liveSource(n) + "." : "";
    liveMore.disabled = notes.length < 1;
    liveMore.title = notes.length ? "" : "Opens once the Neuron has written a read";
    liveMore.textContent = notes.length ? "Reads · " + F.int(notes.length) : "Reads";
    const key = n ? n.to + "|" + n.at : null;
    if (key && R5.key && key !== R5.key && fresh) {
      liveBox.classList.remove("is-new");
      void liveBox.offsetWidth;
      liveBox.classList.add("is-new");
      S.announce = { text: "Neuron live read: " + n.text, until: Date.now() + 4000 };
    }
    R5.key = key;
  }

  function liveRead(force) {
    if (!liveBox || (!force && (document.hidden || Date.now() - R5.at < LIVE_POLL_MS))) return;
    R5.at = Date.now();
    fetch("/api/flows/neuron-live", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : r.status === 404 ? { status: "off" } : null))
      .catch(() => null)
      .then((body) => { if (body) { R5.body = body; paintLive(); } else if (!R5.body) { R5.body = { status: "unavailable" }; paintLive(); } });
  }

  function liveDialog() {
    const notes = liveNotes(R5.body);
    const host = $("wfLiveList");
    host.replaceChildren();
    const head = $("wfLiveDlgT");
    if (head) head.textContent = R5.brief ? "The Neuron's debrief and reads" : "The Neuron's reads this session";
    if (R5.brief) {
      const d = R5.brief;
      const li = el("li", "wf-lv1 is-debrief" + (d.by === "model" ? " is-model" : ""));
      const hd = el("div", "wf-lvh");
      hd.append(el("b", "", "Debrief · session of " + F.day(d.session)));
      li.append(hd, el("p", "wf-lvt", d.text));
      if (d.record) li.append(el("p", "wf-lvt", d.record));
      li.append(el("p", "wf-lvby", briefSource(d)));
      host.append(li);
    }
    for (const n of notes) {
      const li = el("li", "wf-lv1" + (n.llm ? " is-model" : ""));
      const h = el("div", "wf-lvh");
      h.append(el("b", "", hhmm(n.from) + " to " + hhmm(n.to) + " TRT"), el("span", "wf-lvn", F.int(n.n) + (n.n === 1 ? " window" : " windows")));
      li.append(h, el("p", "wf-lvt", n.text), el("p", "wf-lvby", liveSource(n)));
      host.append(li);
    }
    $("wfLiveDlg").showModal();
  }

  function hold(on) {
    if (on && !S.held) { S.held = S.data; S.arrived = 0; }
    if (!on) { S.held = null; S.arrived = 0; }
  }

  function take(change) {
    const next = UI.rt.waterfall();
    if (next && change && !change.snap && Array.isArray(change.rows)) {
      const at = Date.now();
      if (scene && change.rows.length && source().kind === "live") scene.drop(change.rows.length);
      for (const r of change.rows) {
        if (!r || typeof r.id !== "string") continue;
        S.born.set(r.id, at);
        if (finite(change.at) && finite(r.ts)) S.lag.push(change.at - r.ts);
      }
      if (S.lag.length > LAG_KEEP) S.lag.splice(0, S.lag.length - LAG_KEEP);
    }
    if (S.hover && S.held && next && change && Array.isArray(change.rows)) S.arrived += change.rows.filter((r) => keep(r, S.filter)).length;
    S.data = next;
    const fresh = [];
    for (const n of notesOf(next && next.meta)) {
      const key = n.ck + "@" + n.at;
      if (S.noteSeen.has(key)) continue;
      S.noteSeen.add(key);
      if (S.primed) fresh.push(n);
    }
    if (next) S.primed = true;
    if (fresh.length) {
      const n = fresh.sort((a, b) => b.at - a.at)[0];
      S.announce = { text: "Neuron note on " + n.t + " " + rightWord(n.r).toLowerCase() + " " + F.day(n.e) + ". " + n.text, until: Date.now() + 6000 };
    }
    if (S.want && next && next.meta && Array.isArray(next.meta.clusters) && next.meta.clusters.some((c) => c && c.ck === S.want.ck)) {
      const w = S.want;
      S.want = null;
      S.day = LIVE_DAY;
      pickCluster(w.ck, true);
      return;
    }
    if (S.want && next && next.rows && next.rows.some((r) => r.ck === S.want.ck)) {
      const w = S.want;
      S.want = null;
      openCluster(w.ck, w.t, w.r);
      return;
    }
    if (!S.sel && next && next.rows && next.rows.length) {
      const first = next.rows.find((r) => keep(r, S.filter));
      if (first && !NARROW.matches) S.sel = first.id;
    }
    paint();
  }

  function hashCluster() {
    let v = null;
    try { v = new URLSearchParams(location.hash.slice(1)).get("ck"); } catch (e) { v = null; }
    const m = typeof v === "string" ? HASH_CK.exec(v) : null;
    return m ? { ck: v, t: m[1], r: m[2] } : null;
  }

  function pickRight(r) {
    const s = S.segs.right;
    if (s && typeof s.pick === "function") s.pick(r === "c" ? 1 : r === "p" ? 2 : 0);
  }

  const railOff = () => !!(UI.rt && typeof UI.rt.transport === "function" && UI.rt.transport() === "off");

  function openAll() {
    const dlg = el("dialog", "wf-dlg wf-all");
    dlg.setAttribute("aria-labelledby", "wfAllT");
    const box = el("div", "dg");
    box.append(el("h2", "", "Flagged prints today"));
    box.firstChild.id = "wfAllT";
    const ol = el("ol", "wf-list is-all");
    for (const r of visibleRows()) ol.append(rowEl(r));
    for (const b of ol.querySelectorAll(".wf-rb")) b.tabIndex = 0;
    ol.addEventListener("click", (e) => {
      const b = e.target.closest(".wf-rb");
      if (!b) return;
      S.sel = b.dataset.id;
      dlg.close();
      paint();
      if (NARROW.matches) openCard();
    });
    const x = el("div", "x");
    const close = el("button", "link", "Close");
    close.type = "button";
    close.addEventListener("click", () => dlg.close());
    x.append(close);
    box.append(ol, x);
    dlg.append(box);
    dlg.addEventListener("close", () => dlg.remove());
    document.querySelector(".flows-main").append(dlg);
    dlg.showModal();
  }

  function info() {
    const b = $("wfInfoB"), src = source(), gates = funnelOf(src);
    b.replaceChildren();
    {
      const p = (t) => el("p", "", t);
      const table = (rows) => { const u = el("ul", "wf-gates"); for (const [k, v] of rows) { const li = el("li"); li.append(el("span", "", k)); if (v !== null) li.append(el("b", "", v)); u.append(li); } return u; };
      const ul = (items) => { const u = el("ul"); for (const t of items) u.append(el("li", "", t)); return u; };
      b.append(
        p("The rule reads each regular-session option print on the feed's all-names channel. It scores each print that passes every gate from 0 to 100. Flag from " + FLAG_AT + ", strong from " + STRONG_AT + ". Nothing here says who traded or why."),
        el("h3", "", gates ? "Where every print stopped" + (src.session ? ", " + F.day(src.session) : "") : "Gates, in order"),
        table(FUNNEL.filter(([k]) => k !== "pass").map(([k, t]) => [t, gates ? F.int(gates.rows.find((r) => r.k === k).n) : null])),
        el("h3", "", "Components"),
        ul([
          "Opening size, weight 30%: size against open interest, log2(1 + size ÷ OI) over log2(9), full at 8×.",
          "Leverage, weight 25%: Ω = |Δ| × spot ÷ price, ln(Ω ÷ 5) over ln(20), full at 100.",
          "Urgency, weight 15%: 0.6 for paying the ask or more, 0.3 for paying above the midpoint, plus 0.4 for a sweep, at most 1.",
          "Reach, weight 20%: premium against the company's market value, log10(share ÷ 10⁻⁸) over 4, full at 10⁻⁴.",
          "Crowding, weight 10%: volume against open interest, log2(vol ÷ OI) over 4, full at 16×.",
        ]),
        p("The score is 100 times the weighted mean of the components the print can supply. A component it cannot supply, such as reach for a name with no market value, is left out and the other weights are scaled up."),
        p("A cluster is the session's passing prints on one name, right and expiry. Its score is the best print's plus 4 for every doubling of the count, at most 100. Headlines are counted in the two hours before a cluster's first print, and the first one after it is named."),
        el("h3", "", "Against the name's own past"),
        p("Each print is set against the name's nightly record. The score does not use it. Distance says how far the strike is from the price, in the name's typical moves. IV vs 30-day says how high the print's volatility is against the name's usual."),
        p("Distance is how far the strike sits from the stock price in the name's typical move over the sessions left: |ln(strike ÷ spot)| ÷ (typical daily move × √sessions), the typical daily move being 1.4826 × the median absolute deviation of the past year's daily log returns. IV vs 30-day is the print's implied volatility less the name's 30-day implied volatility at the last close, in points; the IV percentile is where that 30-day level stood in the past year. A name the nightly universe does not carry shows a dash."),
        el("h3", "", "The record"),
        p("The record shows what the stock did after each strong cluster. A move counts when it went the way the buyers bet: up for calls bought, down for puts bought. It is read at that session's close, the next close and the fifth."),
        p("Each kept strong cluster is measured from the stock's price when it turned strong to that session's close, the next close and the fifth: the log move over the name's typical daily move times the root of the time left, the rest of that session and the sessions after. The ranges are 95%, clustered by session, because one market day moves many names together."),
        p("Beyond the market takes the market's own move out of each move. Each move first loses its beta times the market fund's move over the same time (beta and R squared from the nightly's fit to SPY over 126 sessions) and is scaled by the part of the typical move the market does not explain: the typical move times the root of one less R squared, with R squared held at nine in ten at most. Raw is the move as it was. Under ten sessions the record is a sketch."),
        p("Calls bought are bullish and puts bought bearish by convention. Rule fall-v1."),
      );
    }
    $("wfInfoDlg").showModal();
  }

  function seg(host, label, items, start, on) {
    const s = UI.segmented(label, items.map((t) => ({ label: t })), on, start);
    host.replaceChildren(s);
    return s;
  }

  function wire() {
    S.segs.level = seg($("wfLevel"), "Level", ["Flag " + FLAG_AT + "+", "Strong " + STRONG_AT + "+"], 0, (i) => { S.filter.level = ["flag", "strong"][i]; paint(); });
    S.segs.right = seg($("wfRight"), "Side", ["Both", "Calls", "Puts"], 0, (i) => { S.filter.right = ["", "c", "p"][i]; paint(); });
    S.segs.view = seg($("wfView"), "Show", ["Clusters", "Prints"], 1, (i) => { const v = ["clusters", "prints"][i]; if (viewOf(source()) === v) return; S.view = v; paint(); });
    find.addEventListener("input", () => {
      const v = find.value.trim().toUpperCase();
      S.filter.t = /^[A-Z][A-Z0-9.-]{0,9}$/.test(v) ? v : "";
      paint();
    });
    let lapse = 0;
    const release = () => { clearTimeout(lapse); if (S.hover) { S.hover = false; hold(false); paint(); } };
    resume.addEventListener("click", (e) => {
      const keys = e.detail === 0;
      release();
      const first = keys && list.querySelector(".wf-rb");
      if (first) { first.focus(); roving(); }
    });
    dayList.addEventListener("click", (e) => { const b = e.target.closest(".wf-day"); if (b) pickDay(b.dataset.day); });
    dayList.addEventListener("keydown", (e) => {
      const all = [...dayList.querySelectorAll(".wf-day")], i = all.indexOf(document.activeElement);
      const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
      if (i < 0 || to === null || !all[to]) return;
      e.preventDefault();
      all[to].focus();
      pickDay(all[to].dataset.day);
    });
    $("wfCardX").addEventListener("click", () => $("wfCardDlg").close());
    $("wfCardDlg").addEventListener("close", () => { root.insertBefore($("wfCard"), $("wfAside")); });
    $("wfInfoBtn").addEventListener("click", info);
    if ($("wfPushBtn")) $("wfPushBtn").addEventListener("click", () => UI.defer("fall-push", { when: "now" }).then(() => { if (window.FlowsUI.fallPush) window.FlowsUI.fallPush.open(); }));
    if (liveMore) liveMore.addEventListener("click", liveDialog);
    if ($("wfLiveDlgX")) $("wfLiveDlgX").addEventListener("click", () => $("wfLiveDlg").close());
    $("wfInfoX").addEventListener("click", () => $("wfInfoDlg").close());
    list.addEventListener("click", (e) => {
      const b = e.target.closest(".wf-rb");
      if (!b) return;
      S.sel = b.dataset.id;
      paint();
      if (NARROW.matches) openCard();
    });
    list.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
      const btns = [...list.querySelectorAll(".wf-rb")];
      const at = btns.indexOf(document.activeElement);
      if (at < 0) return;
      e.preventDefault();
      const to = e.key === "Home" ? 0 : e.key === "End" ? btns.length - 1 : Math.max(0, Math.min(btns.length - 1, at + (e.key === "ArrowDown" ? 1 : -1)));
      for (const b of btns) b.tabIndex = -1;
      btns[to].tabIndex = 0;
      btns[to].focus();
    });
    const enter = () => { if (prints.hidden) return; clearTimeout(lapse); if (!S.hover) { S.hover = true; hold(true); paintHeld(); } };
    const reach = [list, heldBox, foot];
    const within = (node) => Boolean(node) && reach.some((part) => part.contains(node));
    for (const node of reach) {
      node.addEventListener("pointerenter", enter);
      node.addEventListener("pointerleave", () => { clearTimeout(lapse); lapse = setTimeout(release, REACH_MS); });
      node.addEventListener("focusin", enter);
      node.addEventListener("focusout", (e) => { if (!within(e.relatedTarget)) release(); });
    }
    if (typeof ResizeObserver === "function") {
      let queued = false;
      const ro = new ResizeObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; paint(); }); });
      for (const node of [root, list, nns, detail, liveBox]) if (node) ro.observe(node);
    }
    setInterval(() => {
      if (document.hidden) return;
      liveRead(false);
      const off = railOff();
      if (off !== S.off) { S.off = off; paint(); }
      const now = Date.now();
      let any = false;
      for (const [id, t] of S.born) { if (now - t >= NEW_MS) S.born.delete(id); else any = true; }
      for (const node of list.querySelectorAll(".wf-r.is-new")) { const t = S.born.get(node.dataset.id); if (t === undefined) node.classList.remove("is-new"); }
      if (!any && S.born.size > 200) S.born.clear();
    }, 1000);
  }

  S.want = hashCluster();
  window.addEventListener("hashchange", () => {
    S.want = hashCluster();
    if (S.data) take(null);
  });
  wire();
  readDays();
  liveRead(true);
  repeatRead();
  record();
  if (!UI.rt || typeof UI.rt.connect !== "function") { paint(); return; }
  const rt = UI.rt.connect({ topics: ["wf"], primary: ["wf"] });
  if (rt && typeof rt.on === "function") rt.on("wf", take);
  paint();
})();
