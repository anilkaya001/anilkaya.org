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
  const LAG_KEEP = 64;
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
  const reachOf = (z) => (finite(z) && z >= 0.05 ? F.px(z, 1) + " typical moves out" : null);
  const distanceOf = (z) => (!finite(z) || z < 0 ? null : z === 0 ? "at the spot" : z < 0.05 ? "under 0.1 typical moves out" : reachOf(z));
  const rightWord = (r) => (r === "c" ? "Call" : r === "p" ? "Put" : DASH);

  const HASH_CK = /^([A-Z][A-Z0-9.-]{0,9})\|([cp])\|(\d{4}-\d{2}-\d{2})$/;

  const S = {
    data: null, filter: { level: "flag", right: "", t: "" }, view: "prints", aside: "notes",
    sel: null, frozen: false, hover: false, held: null, arrived: 0, born: new Map(), lag: [], segs: {}, off: false,
    noteSeen: new Set(), primed: false, announce: null, want: null, asked: null,
  };
  const status = $("wfStatus"), list = $("wfList"), empty = $("wfEmpty"), foot = $("wfFoot");
  const stage = $("wfStage"), detail = $("wfDetail"), clu = $("wfClusters"), fun = $("wfFunnel"), nns = $("wfNotes"), rec = $("wfRecord");
  const heldBox = $("wfHeld"), resume = $("wfResume"), freeze = $("wfFreeze") || { setAttribute() {}, addEventListener() {}, set textContent(v) {} }, find = $("wfFind");
  const nodes = new Map();

  const say = (text) => { if (status.textContent !== text) status.textContent = text; };

  function stamp(d) {
    const dot = document.querySelector("#wfStamp .wf-dot");
    const t = $("wfStampT");
    const fr = d && d.fresh;
    const state = !d ? (railOff() ? "held" : "pending") : fr && fr.state === "live" ? "live" : fr && fr.state === "closed" ? "closed" : fr && fr.state === "pending" ? "pending" : "held";
    dot.dataset.state = state;
    const session = d && d.meta && d.meta.session ? d.meta.session : null;
    const text = state === "live" ? "Live · " + clock(d.at) + " TRT"
      : state === "closed" ? (session ? "Market closed · session of " + F.day(session) : "Market closed")
      : state === "pending" ? "Connecting"
      : !d ? "The live rail is not open to this account"
      : "Not live · the prints channel is not connected" + (d && finite(d.at) ? " · last frame " + clock(d.at) + " TRT" : "");
    if (t.textContent !== text) t.textContent = text;
  }

  function strip(d) {
    const meta = d ? d.meta : null;
    const f = funnelOf(meta), lv = levelsOf(meta);
    const none = d ? "No print read yet." : waiting();
    const set = (id, v, title, why = none) => { const e = $(id), dash = v === DASH, want = dash ? v + " " + why : v; if (e.textContent !== want) { e.replaceChildren(v); if (dash) e.append(el("span", "visually-hidden", " " + why)); } e.title = dash ? why : title || ""; };
    set("wfRead", f ? F.int(f.read) : DASH, "Every print the rule read this session");
    set("wfPass", f ? F.int(f.rows[f.rows.length - 1].n) : DASH, "Prints that passed every gate, at any score");
    const flag = lv.flag && lv.strong ? { n: lv.flag.n + lv.strong.n, pc: lv.flag.pc + lv.strong.pc } : null;
    set("wfFlag", flag ? F.int(flag.n) + " · " + moneyOf(flag.pc) : DASH, "Scored " + FLAG_AT + " or more, with their premium");
    set("wfStrong", lv.strong ? F.int(lv.strong.n) + " · " + moneyOf(lv.strong.pc) : DASH, "Scored " + STRONG_AT + " or more, with their premium");
    const cl = meta && Array.isArray(meta.clusters) ? meta.clusters.filter((c) => c && c.n >= 2).length : null;
    set("wfClu", cl === null ? DASH : F.int(cl), "Names with two or more passing prints on one right and expiry, among the strongest shown");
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
    if (UI.asset && typeof UI.asset.mark === "function") ct.append(UI.asset.mark(row.t, { size: 22 }));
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
    const sub = el("span", "wf-sub2", clock(row.ts) + " · " + (Number.isSafeInteger(row.d) ? row.d + "d · " : "") + F.int(row.sz) + " × $" + F.px(row.px) + (row.sw ? " · Sweep" : "") + (row.fd === 1 || row.fd === 2 ? " · FDA" : ""));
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
    const d = S.frozen || S.hover ? S.held : S.data;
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
    const d = S.data;
    const total = all.length;
    const msg = emptyText(d, total);
    empty.hidden = !msg;
    if (msg && empty.textContent !== msg) empty.textContent = msg;
    const more = Math.max(0, total - shown.length);
    foot.replaceChildren();
    if (total) {
      foot.append(el("span", "", "Showing " + F.int(shown.length) + " of " + F.int(total) + " · newest first"));
      if (more) {
        const all = el("button", "wf-more", "Show all " + F.int(total));
        all.type = "button";
        all.addEventListener("click", openAll);
        foot.append(all);
      }
    }
  }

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

  function paintDetail() {
    const row = S.sel ? rowById(S.sel) : null;
    detail.replaceChildren();
    if (!row) {
      const old = $("wfCard").querySelector(".wf-ph .wf-go");
      if (old) old.remove();
      detail.append(el("p", "wf-hint", empty.hidden ? "Choose a print to see how the rule scored it." : empty.textContent));
      return;
    }
    const top = el("div", "wf-dh");
    if (UI.asset && typeof UI.asset.mark === "function") top.append(UI.asset.mark(row.t, { size: 32 }));
    const name = el("div", "wf-dn");
    name.append(el("b", "", row.t + " " + rightWord(row.r) + " " + F.strike(row.k)), el("span", "", F.day(row.e) + " · " + daysText(row.d) + " to expiry · " + clock(row.ts) + " TRT"));
    const sc = el("div", "wf-ds");
    sc.append(el("b", "", finite(row.s) ? String(row.s) : DASH), chip(row));
    top.append(name, sc);
    detail.append(top);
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
    const c = clusterOf(row);
    const nn = noteOf(row.ck);
    if (nn) {
      const box = el("div", "wf-dnn");
      box.setAttribute("role", "note");
      const hd = el("span", "wf-dnnh");
      hd.append(nmark(), el("b", "", "Neuron"), el("span", "wf-nnat", clock(nn.at).slice(0, 5) + " TRT"));
      box.append(hd, el("p", "wf-dnnt", nn.text), el("span", "wf-nnby", byText(nn)));
      detail.append(box);
    }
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
    const go = el("a", "wf-go", "Open " + row.t);
    go.href = "/flows/ticker/?t=" + encodeURIComponent(row.t);
    const hd = $("wfCard").querySelector(".wf-ph");
    const old = hd.querySelector(".wf-go");
    if (old) old.replaceWith(go); else hd.append(go);
  }

  function fitDetail() {
    for (const n of detail.querySelectorAll(".wf-notes .is-cluster")) {
      if (detail.scrollHeight <= detail.clientHeight + 0.5) break;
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
    const session = S.data && S.data.meta && typeof S.data.meta.session === "string" ? S.data.meta.session : null;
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

  function paintClusters() {
    const meta = S.data && S.data.meta;
    const rows = meta && Array.isArray(meta.clusters) ? meta.clusters.filter((c) => c && finite(c.s)) : null;
    clu.replaceChildren();
    if (!rows) { clu.append(el("p", "wf-hint", S.data ? "No cluster read yet." : waiting())); return; }
    if (!rows.length) { clu.append(el("p", "wf-hint", "No print has passed every gate yet this session.")); return; }
    const room = Math.max(1, Math.floor((clu.clientHeight + 0.5) / rowHeight(clu, "--wf-crow", 48)));
    for (const c of rows.slice(0, room)) {
      const b = el("button", "wf-cr");
      b.type = "button";
      const nm = el("span", "wf-cn");
      nm.append(el("b", "", c.t), el("span", "wf-side " + (c.r === "c" ? "is-up" : "is-down"), (c.r === "c" ? "▲ Call " : "▼ Put ") + F.day(c.e)));
      const fd = fdaChip(c);
      if (fd) nm.append(fd);
      const nw = newsChip(c);
      if (nw) nm.append(nw);
      const ox = othersChip(c);
      if (ox) nm.append(ox);
      const pr = peersChip(c);
      if (pr) nm.append(pr);
      const ag = againChip(c);
      if (ag) nm.append(ag);
      const sc = el("span", "wf-sc");
      const nn = noteOf(c.ck);
      if (nn) nm.prepend(nmark());
      sc.append(el("b", "wf-sv", String(c.s)), chip({ s: c.s }));
      const reach = reachOf(c.z);
      const line = el("span", "wf-cl", F.int(c.n) + (c.n === 1 ? " print" : " prints") + " · " + moneyOf(c.pc) + (reach ? " · " + reach : "") + " · " + F.int(c.ks) + (c.ks === 1 ? " strike" : " strikes") + " · " + clock(c.first).slice(0, 5) + (c.n > 1 ? "–" + clock(c.last).slice(0, 5) : "") + " TRT" + (c.na ? " · headline " + c.na.min + " min after" : ""));
      b.append(nm, sc, line);
      b.setAttribute("aria-label", c.t + " " + rightWord(c.r).toLowerCase() + " " + F.day(c.e) + ", " + c.n + " prints, " + moneyOf(c.pc) + ", cluster score " + c.s + (reach ? ", best strike " + reach : "") + ". " + headlineText(c) + (fdaText(c) ? " " + fdaText(c) : "") + (c.ox > 0 && othersText(c) ? " " + othersText(c) : "") + (peersText(c) ? " " + peersText(c) : "") + (nn ? " Neuron note: " + nn.text : ""));
      b.title = headlineText(c);
      b.addEventListener("click", () => openCluster(c.ck, c.t, c.r));
      clu.append(b);
    }
  }

  function openCluster(ck, t, r) {
    find.value = t;
    S.filter.t = t;
    S.filter.right = r;
    pickRight(r);
    const d = S.data;
    let best = null;
    for (const x of d && Array.isArray(d.rows) ? d.rows : []) if (x.ck === ck && keep(x, S.filter) && (!best || x.s > best.s || (x.s === best.s && x.pc > best.pc))) best = x;
    if (best) S.sel = best.id;
    if (best && !window.matchMedia("(min-width: 900px)").matches) show("detail");
    paint();
  }

  function noteItem(n) {
    const b = el("button", "wf-nn" + (n.by === "model" ? " is-model" : ""));
    b.type = "button";
    const h = el("span", "wf-nnh");
    h.append(nmark(), el("b", "", n.t), el("span", "wf-side " + (n.r === "c" ? "is-up" : "is-down"), (n.r === "c" ? "▲ Call " : "▼ Put ") + F.day(n.e)), el("span", "wf-nnat", clock(n.at).slice(0, 5) + " TRT"), el("b", "wf-nnsc", finite(n.s) ? String(n.s) : DASH));
    b.append(h, el("span", "wf-nnt", n.text));
    b.title = n.text + " " + byText(n) + ".";
    b.setAttribute("aria-label", "Neuron note on " + n.t + " " + rightWord(n.r).toLowerCase() + " " + F.day(n.e) + " at " + clock(n.at) + " TRT. " + n.text + " " + byText(n) + ".");
    b.addEventListener("click", () => openCluster(n.ck, n.t, n.r));
    return b;
  }

  function paintNotes() {
    const notes = notesOf(S.data && S.data.meta);
    nns.replaceChildren();
    if (!S.data) { nns.append(el("p", "wf-hint", waiting())); return; }
    if (!notes.length) { nns.append(el("p", "wf-hint", "No cluster has scored " + STRONG_AT + " yet this session. The Neuron writes a note on each one that does.")); return; }
    const each = rowHeight(nns, "--wf-nrow", 104);
    let room = Math.max(1, Math.floor((nns.clientHeight + 0.5) / each));
    if (notes.length > room) room = Math.max(1, Math.floor((nns.clientHeight - rowHeight(nns, "--wf-nmore", 24) + 0.5) / each));
    for (const n of notes.slice(0, room)) nns.append(noteItem(n));
    const rest = notes.length - Math.min(room, notes.length);
    if (rest > 0) nns.append(el("p", "wf-nmore", F.int(rest) + (rest === 1 ? " earlier note stays" : " earlier notes stay") + " on its cluster's prints."));
  }

  function paintFunnel() {
    const f = funnelOf(S.data && S.data.meta);
    fun.replaceChildren();
    if (!f) { fun.append(el("p", "wf-hint", S.data ? "No print read yet." : waiting())); return; }
    const top = Math.max(1, ...f.rows.map((r) => r.n));
    for (const r of f.rows) {
      const row = el("div", "wf-fr" + (r.k === "pass" ? " is-pass" : ""));
      const meter = el("span", "wf-fm");
      meter.setAttribute("aria-hidden", "true");
      const i = el("i");
      i.style.width = (r.n > 0 ? Math.max(1.5, (100 * r.n) / top) : 0) + "%";
      meter.append(i);
      row.append(el("span", "wf-fl", r.label), meter, el("span", "n", F.int(r.n)), el("span", "n wf-fs", r.share === null ? DASH : F.pct(r.share, r.share < 0.001 && r.n > 0 ? 2 : 1)));
      fun.append(row);
    }
    const lv = levelsOf(S.data.meta);
    const sum = el("p", "wf-fsum");
    sum.textContent = "Of " + F.int(f.read) + " prints read: " + (lv.watch ? F.int(lv.watch.n) : DASH) + " under " + FLAG_AT + ", " + (lv.flag ? F.int(lv.flag.n) : DASH) + " flagged, " + (lv.strong ? F.int(lv.strong.n) : DASH) + " strong. Every print is counted once.";
    fun.append(sum);
  }

  function record() {
    if (!rec.firstChild) rec.append(el("p", "wf-hint", "Reading the record."));
    UI.defer("fall-past", { when: "now" }).then(() => { if (window.FlowsUI.fallPast && typeof window.FlowsUI.fallPast.record === "function") window.FlowsUI.fallPast.record(rec); });
  }

  function paintHeld() {
    const holding = S.frozen || S.hover;
    heldBox.hidden = !holding || !S.arrived;
    if (!heldBox.hidden) resume.textContent = F.int(S.arrived) + (S.arrived === 1 ? " new print" : " new prints") + " · " + (S.frozen ? "Resume" : "Move away to show");
    freeze.setAttribute("aria-pressed", String(S.frozen));
    freeze.textContent = S.frozen ? "Resume" : "Freeze";
  }

  function markAsk() {
    const b = document.body;
    const row = S.sel ? rowById(S.sel) : null;
    const ck = row && typeof row.ck === "string" && HASH_CK.test(row.ck) ? row.ck : null;
    if (!b || ck === S.asked) return;
    S.asked = ck;
    if (!ck) { b.removeAttribute("data-ask-sel"); b.removeAttribute("data-ask-sel-label"); return; }
    b.setAttribute("data-ask-sel-label", row.t + " " + rightWord(row.r).toLowerCase() + "s · " + F.day(row.e));
    b.setAttribute("data-ask-sel", ck);
  }

  function paint() {
    stamp(S.data);
    strip(S.data);
    paintList();
    paintHeld();
    if (S.aside === "notes") paintNotes(); else if (S.aside === "clusters") paintClusters(); else if (S.aside === "funnel") paintFunnel();
    paintDetail();
    markAsk();
    const d = S.data;
    const a = S.announce && Date.now() < S.announce.until ? S.announce.text : null;
    say(a || (!d ? waiting() : (d.fresh && d.fresh.state === "live" ? "Live. " : "") + F.int(visibleRows().length) + " flagged prints shown."));
  }

  const LIVE_MS = 40 * 60000;
  const LIVE_POLL_MS = 55000;
  const L = { at: 0, body: null, key: null };
  const liveBox = $("wfLive"), liveAt = $("wfLiveAt"), liveX = $("wfLiveX"), liveMore = $("wfLiveMore"), liveT = $("wfLiveT");
  const briefSource = (d) => (d.by === "model" ? "Model wording" + (d.modelName ? ", " + d.modelName : "") + " · every figure and name printed by the site" : "Written by the site's rule · no model");
  const hhmm = (ms) => clock(ms).slice(0, 5);
  const liveSource = (n) => (n.llm ? "Model wording" + (n.modelName ? ", " + n.modelName : "") + " · every figure, name and side printed by the site" : "Written from the windows' own figures · no model");
  const liveNotes = (b) => (b && b.status === "ok" && Array.isArray(b.notes) ? b.notes.filter((n) => n && typeof n.text === "string" && n.text && finite(n.from) && finite(n.to) && finite(n.at)) : []);

  function paintLive() {
    if (!liveBox) return;
    const b = L.body;
    if (b && b.status === "off") { liveBox.hidden = true; return; }
    liveBox.hidden = false;
    const notes = liveNotes(b);
    const n = notes[0] || null;
    const fresh = n && Date.now() - n.at <= LIVE_MS;
    const brief = !fresh && b && b.debrief && typeof b.debrief.text === "string" && b.debrief.text && typeof b.debrief.session === "string" && (!b.session || b.debrief.session >= b.session) ? b.debrief : null;
    L.brief = brief;
    if (brief) {
      liveBox.dataset.state = "debrief";
      if (liveT && liveT.textContent !== "Neuron debrief") liveT.textContent = "Neuron debrief";
      const on = "Session of " + F.day(brief.session);
      if (liveAt.lastChild.textContent !== on) liveAt.lastChild.textContent = on;
      if (liveX.textContent !== brief.text) liveX.textContent = brief.text;
      liveX.title = briefSource(brief) + "." + (brief.record ? " " + brief.record : "");
      liveMore.disabled = false;
      liveMore.title = "";
      liveMore.textContent = "Debrief";
      L.key = "debrief|" + brief.session;
      return;
    }
    if (liveT && liveT.textContent !== "Neuron live read") liveT.textContent = "Neuron live read";
    const state = !b ? "pending" : b.status === "unavailable" ? "held" : !n ? "pending" : fresh ? (n.llm ? "live" : "rule") : "closed";
    liveBox.dataset.state = state;
    const at = liveAt.lastChild;
    const said = !b ? "Waiting for the first read" : b.status === "unavailable" ? "The reads could not be loaded" : !n ? "No read yet this session"
      : (fresh ? "Live · " : "Last read · ") + hhmm(n.from) + " to " + hhmm(n.to) + " TRT";
    if (at.textContent !== said) at.textContent = said;
    const text = n ? n.text : b && b.status === "unavailable" ? "The Neuron's reads could not be loaded. The prints below are unaffected." : "The Neuron reads the windows the feed flags every five minutes in the session and writes what it sees here.";
    if (liveX.textContent !== text) liveX.textContent = text;
    liveX.title = n ? liveSource(n) + "." : "";
    liveMore.disabled = notes.length < 1;
    liveMore.title = notes.length ? "" : "Opens once the Neuron has written a read";
    liveMore.textContent = notes.length ? "Reads · " + F.int(notes.length) : "Reads";
    const key = n ? n.to + "|" + n.at : null;
    if (key && L.key && key !== L.key && fresh) {
      liveBox.classList.remove("is-new");
      void liveBox.offsetWidth;
      liveBox.classList.add("is-new");
      S.announce = { text: "Neuron live read: " + n.text, until: Date.now() + 4000 };
    }
    L.key = key;
  }

  function liveRead(force) {
    if (!liveBox || (!force && (document.hidden || Date.now() - L.at < LIVE_POLL_MS))) return;
    L.at = Date.now();
    fetch("/api/flows/neuron-live", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : r.status === 404 ? { status: "off" } : null))
      .catch(() => null)
      .then((body) => { if (body) { L.body = body; paintLive(); } else if (!L.body) { L.body = { status: "unavailable" }; paintLive(); } });
  }

  function liveDialog() {
    const notes = liveNotes(L.body);
    const host = $("wfLiveList");
    host.replaceChildren();
    const head = $("wfLiveDlgT");
    if (head) head.textContent = L.brief ? "The Neuron's debrief and reads" : "The Neuron's reads this session";
    if (L.brief) {
      const d = L.brief;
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

  function setFrozen(on) {
    S.frozen = on;
    hold(on || S.hover);
    paint();
  }

  function take(change) {
    const next = UI.rt.waterfall();
    if (next && change && !change.snap && Array.isArray(change.rows)) {
      const at = Date.now();
      for (const r of change.rows) {
        if (!r || typeof r.id !== "string") continue;
        S.born.set(r.id, at);
        if (finite(change.at) && finite(r.ts)) S.lag.push(change.at - r.ts);
      }
      if (S.lag.length > LAG_KEEP) S.lag.splice(0, S.lag.length - LAG_KEEP);
    }
    if ((S.frozen || S.hover) && S.held && next && change && Array.isArray(change.rows)) S.arrived += change.rows.filter((r) => keep(r, S.filter)).length;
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
    if (S.want && next && next.rows && next.rows.some((r) => r.ck === S.want.ck)) {
      const w = S.want;
      S.want = null;
      openCluster(w.ck, w.t, w.r);
      return;
    }
    if (!S.sel && next && next.rows && next.rows.length) {
      const first = next.rows.find((r) => keep(r, S.filter));
      if (first && window.matchMedia("(min-width: 900px)").matches) S.sel = first.id;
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

  function show(view) {
    S.view = view;
    stage.dataset.view = view;
    const s = S.segs.panels;
    if (s && typeof s.pick === "function") s.pick(["prints", "session", "detail"].indexOf(view));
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
    const b = $("wfInfoB");
    if (!b.childElementCount) {
      const p = (t) => el("p", "", t);
      const ul = (items) => { const u = el("ul"); for (const t of items) u.append(el("li", "", t)); return u; };
      b.append(
        p("The rule reads each regular-session option print on the feed's all-names channel. It scores each print that passes every gate from 0 to 100. Flag from " + FLAG_AT + ", strong from " + STRONG_AT + ". Nothing here says who traded or why."),
        el("h3", "", "Gates, in order"),
        ul(FUNNEL.filter(([k]) => k !== "pass").map(([, t]) => t + ": not scored.")),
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
    seg($("wfTabs"), "The session", ["Neuron", "Clusters", "Gates", "Record"], 0, (i) => {
      S.aside = ["notes", "clusters", "funnel", "record"][i];
      nns.hidden = S.aside !== "notes";
      clu.hidden = S.aside !== "clusters";
      fun.hidden = S.aside !== "funnel";
      if (rec) rec.hidden = S.aside !== "record";
      if (S.aside === "record" && rec) record();
      paint();
    });
    S.segs.panels = seg($("wfSeg3"), "Panels", ["Prints", "Session", "Detail"], 0, (i) => { S.view = ["prints", "session", "detail"][i]; stage.dataset.view = S.view; paint(); });
    find.addEventListener("input", () => {
      const v = find.value.trim().toUpperCase();
      S.filter.t = /^[A-Z][A-Z0-9.-]{0,9}$/.test(v) ? v : "";
      paint();
    });
    freeze.addEventListener("click", () => setFrozen(!S.frozen));
    resume.addEventListener("click", () => { S.hover = false; setFrozen(false); });
    $("wfInfoBtn").addEventListener("click", info);
    if ($("wfPastBtn")) $("wfPastBtn").addEventListener("click", () => UI.defer("fall-past", { when: "now" }).then(() => { if (window.FlowsUI.fallPast) window.FlowsUI.fallPast.open(); }));
    if ($("wfPushBtn")) $("wfPushBtn").addEventListener("click", () => UI.defer("fall-push", { when: "now" }).then(() => { if (window.FlowsUI.fallPush) window.FlowsUI.fallPush.open(); }));
    if (liveMore) liveMore.addEventListener("click", liveDialog);
    if ($("wfLiveDlgX")) $("wfLiveDlgX").addEventListener("click", () => $("wfLiveDlg").close());
    $("wfInfoX").addEventListener("click", () => $("wfInfoDlg").close());
    list.addEventListener("click", (e) => {
      const b = e.target.closest(".wf-rb");
      if (!b) return;
      S.sel = b.dataset.id;
      if (!window.matchMedia("(min-width: 900px)").matches) show("detail");
      paint();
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
    const enter = () => { if (!S.hover) { S.hover = true; hold(true); paintHeld(); } };
    const leave = () => { if (S.hover) { S.hover = false; hold(S.frozen); paint(); } };
    list.addEventListener("pointerenter", enter);
    list.addEventListener("pointerleave", leave);
    list.addEventListener("focusin", enter);
    list.addEventListener("focusout", (e) => { if (!list.contains(e.relatedTarget)) leave(); });
    if (typeof ResizeObserver === "function") {
      let queued = false;
      const ro = new ResizeObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; paint(); }); });
      for (const node of [stage, list, clu, fun, nns, detail]) ro.observe(node);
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
  liveRead(true);
  repeatRead();
  if (!UI.rt || typeof UI.rt.connect !== "function") { paint(); return; }
  const rt = UI.rt.connect({ topics: ["wf"], primary: ["wf"] });
  if (rt && typeof rt.on === "function") rt.on("wf", take);
  paint();
})();
