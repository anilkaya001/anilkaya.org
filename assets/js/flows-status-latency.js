(() => {
  "use strict";

  const UI = window.FlowsUI;
  const kit = UI && UI.statusKit;
  if (!kit) return;
  const {
    h, DASH, num, whole, count, viaWord, trt, clock, clockSec, span, ago, share, bytes, median, chip, stateChip, table, facts, fill, unread, lagOf, lagReason,
    engineCards, okBody, whyOf, BASIS, TOPIC_NAME, state,
  } = kit;
  const { s, lux: L, luxTable: T } = UI;
  if (!L || !T) return;
  const $ = (id) => document.getElementById(id);
  const mark = (tag, attrs, ...kids) => { const el = s(tag, attrs); el.append(...kids.filter(Boolean)); return el; };
  const FEEDS = ["px", "fl", "gx", "mk", "nw"];
  const VENDOR_SOCKET_NOTE = "Flagged alerts on the feed's own socket ran 5.9 s p50 and 7.1 s p95 on Oct 5.";

  function rangeBar(lag, win, name) {
    const W = 220;
    const live = win ? num(win.liveMs) : null;
    const stale = win ? num(win.staleMs) : null;
    const top = Math.max(num(lag.p95) ?? 0, (live ?? 0) * 1.2, 1);
    const x = (v) => 6 + (Math.min(Math.max(v, 0), top) / top) * (W - 12);
    const label = name + ": p50 " + span(lag.p50) + ", p95 " + span(lag.p95) + (live === null ? "" : ", live window " + span(live)) +
      (stale !== null && stale <= top ? ", stale line " + span(stale) : "");
    const svg = mark("svg", { class: "lt-bar", viewBox: "0 0 " + W + " 40", role: "img", "aria-label": label },
      mark("rect", { class: "lt-track", x: 6, y: 14, width: W - 12, height: 8, rx: 4 }),
      mark("rect", { class: "lt-range", x: x(lag.p50), y: 14, width: Math.max(2, x(lag.p95) - x(lag.p50)), height: 8, rx: 4 }),
      live !== null ? mark("line", { class: "lt-live", x1: x(live), x2: x(live), y1: 6, y2: 30 }) : null,
      stale !== null && stale <= top ? mark("line", { class: "lt-stale", x1: x(stale), x2: x(stale), y1: 6, y2: 30 }) : null,
      mark("circle", { class: "lt-p50", cx: x(lag.p50), cy: 18, r: 4.5 }),
      mark("circle", { class: "lt-p95", cx: x(lag.p95), cy: 18, r: 4.5 }),
      mark("text", { class: "lt-ax", x: 6, y: 39 }, document.createTextNode("0")),
      mark("text", { class: "lt-ax", x: W - 6, y: 39, "text-anchor": "end" }, document.createTextNode(span(top))));
    return svg;
  }

  function feedCard(k, rail, now) {
    const body = rail.body || {};
    const t = body.topics && body.topics[k] ? body.topics[k] : {};
    const lag = lagOf(k, t);
    const has = lag && num(lag.p50) !== null;
    const up = body.upstream && body.upstream.topics && body.upstream.topics[k] ? body.upstream.topics[k] : null;
    const via = up && up.via ? up.via : null;
    const win = t.window && typeof t.window === "object" ? t.window : null;
    const time = t.time && typeof t.time === "object" ? t.time : null;
    const watched = time && num(time.demandedMs) > 0 ? num(time.demandedMs) : null;
    const rows = [
      ["Measured as", BASIS[k]],
      ["Via", via ? viaWord(via) : DASH + " the upstream did not say"],
    ];
    if (k === "px") rows.push(["Quote age p95", t.rowLagMs && num(t.rowLagMs.p95) !== null ? span(t.rowLagMs.p95) + ", " + count(t.rowLagMs.n, "row") : DASH + " no row age yet"]);
    const rtt = t.rttMs && typeof t.rttMs === "object" ? t.rttMs : null;
    rows.push(["Poll round trip", via === "socket" ? "socket: no poll" : rtt && num(rtt.p50) !== null ? "p50 " + span(rtt.p50) + ", p95 " + span(rtt.p95) : DASH + " no poll in this epoch"]);
    rows.push(["Live share of watched time", watched === null ? DASH + " not watched in this epoch"
      : share(time.liveMs, watched) + " of " + span(watched) + " (feed lag " + share(time.vendorLagMs, watched) + ", ours " + share(time.oursMs, watched) + ")"]);
    rows.push(["Line", win ? "live window " + span(win.liveMs) + ", stale at " + span(win.staleMs) : DASH + " the rail sent no window"]);
    return h("article", { class: "lt-card", "data-topic": k },
      h("div", { class: "lt-card-h" }, h("h3", null, TOPIC_NAME[k]), stateChip(t.fresh && t.fresh.state)),
      has ? h("p", { class: "lt-fig" }, "p50 ", h("b", null, span(lag.p50)), " · p95 ", h("b", null, span(lag.p95)), " · ", count(lag.n, "sample"))
        : h("p", { class: "lt-fig lt-none" }, DASH + " " + lagReason(rail, k)),
      has ? rangeBar(lag, win, TOPIC_NAME[k]) : null,
      facts(rows));
  }

  function paintFeeds(now) {
    const host = $("stFeeds");
    const rail = state().D.rail;
    if (!rail || !rail.ok) {
      unread(host, "The real-time rail", rail ? rail.reason : "no read yet");
      return;
    }
    const idle = !(rail.body && rail.body.running);
    fill(host,
      idle ? h("p", { class: "lt-idle", role: "status" }, "Rail idle: no one is watching, so nothing is polled. Its latency figures live in memory and are reset when the last viewer leaves, so an idle rail shows none.") : null,
      h("div", { class: "lt-feeds" }, ...FEEDS.map((k) => feedCard(k, rail, now)),
        h("article", { class: "lt-card", "data-topic": "prints" },
          h("div", { class: "lt-card-h" }, h("h3", null, "Option prints"), chip("withheld", "no feed")),
          h("p", { class: "lt-fig lt-none" }, DASH + " The rail carries no feed of single option prints; it is not built."))),
      h("p", { class: "st-foot" }, "Behind the feed's own stamp. The feed's pipeline before it stamps a row is upstream of these figures. " + VENDOR_SOCKET_NOTE));
    const el = $("stFeedsAsof");
    if (el) el.textContent = rail.finished ? "read " + clockSec(rail.finished) : "";
  }

  const FLOOR = 0.6, known = (list) => list.filter((v) => v !== null);
  const LAST = { G: null, over: null };
  function passesOf() {
    const series = state().D.series, b = series && series.ok ? series.body || {} : null, lag = b && b.lag && typeof b.lag === "object" ? b.lag : null, t = b && Array.isArray(b.t) ? b.t : [];
    if (!lag || b.status === "pending" || !t.length) return null;
    const at = (key, i) => num((lag[key] || [])[i]);
    return t.map((iso, i) => ({ at: Date.parse(iso), mid: at("p50", i), slow: at("p90", i), top: at("max", i) })).filter((p) => Number.isFinite(p.at));
  }
  const liveLine = () => { const ops = okBody("ops"), f = ops && Array.isArray(ops.live) ? ops.live.find((l) => l.key === "live:strips") : null; return f ? num(f.liveS) : null; };
  const agesSaid = (p) => "typically " + (p.mid === null ? "not measured" : span(p.mid * 1000)) + ", nine in ten under " + (p.slow === null ? "no reading" : span(p.slow * 1000)) + ", the oldest " + (p.top === null ? "not measured" : span(p.top * 1000));

  function scene(list, W, H, line) {
    const wide = W > 620, pad = { l: 14, r: wide ? 118 : 14, t: 16, b: 20 }, seen = known(list.flatMap((p) => [p.mid, p.slow, p.top])), hi = Math.max(line === null ? 0 : line * 1.5, ...seen.map((v) => v * 1.6), 10), a = Math.log(FLOOR), b = Math.log(hi);
    const from = Math.min(...list.map((p) => p.at)), to = Math.max(...list.map((p) => p.at)), X = (t) => 58 + (t - from) / (to - from || 1) * (W - pad.r - 58), Y = (v) => pad.t + (b - Math.log(Math.max(FLOOR, v))) / (b - a) * (H - pad.t - pad.b);
    return { pad, wide, X, Y, hi, from, to, marks: list.map((p) => ({ p, x: X(p.at), mid: p.mid === null ? null : Y(p.mid), slow: p.slow === null ? null : Y(p.slow), top: p.top === null ? null : Y(p.top) })), rungs: [[1, "1 s"], [10, "10 s"], [60, "1 min"], [600, "10 min"]].filter(([v]) => v < hi).map(([v, text]) => ({ y: Y(v), text })) };
  }

  function backwards(d) {
    const n = d.match(/-?\d+(?:\.\d+)?/g), pts = [];
    for (let i = 0; i < n.length; i += 2) pts.push(n[i] + " " + n[i + 1]);
    pts.reverse();
    if (!d.includes("C")) return "L" + pts.join("L");
    let out = "L" + pts[0];
    for (let i = 1; i < pts.length; i += 3) out += "C" + pts.slice(i, i + 3).join(" ");
    return out;
  }

  function drawPasses(el, W, H) {
    const list = passesOf(), line = liveLine();
    LAST.G = LAST.over = null;
    if (!list || !list.length) return;
    const G = scene(list, W, H, line), svg = L.svgIn(el, W, H, "How old a price was on each of " + count(list.length, "pass", "passes") + " of the session, on a log scale. The last: " + agesSaid(list[list.length - 1]) + ". Details holds every pass."), last = G.marks[G.marks.length - 1];
    for (const r of G.rungs) { s("path", { class: "lx-hair", d: "M0 " + L.f1(r.y) + "H" + W }, svg); s("text", { class: "lx-tx-3", x: G.pad.l, y: L.f1(r.y - 4), text: r.text }, svg); }
    if (line !== null) { const y = Y0(G.Y(line)); s("path", { class: "lx-ref", d: "M0 " + y + "H" + W, style: "stroke: var(--label-2)" }, svg); s("text", { class: "lx-tx-2", x: W - 14, y: y - 5, "text-anchor": "end", text: "live up to " + span(line * 1000) }, svg); }
    for (let t = Math.ceil(G.from / 36e5) * 36e5, step = (G.to - G.from) / 36e5 > (W > 520 ? 12 : 4) ? 72e5 : 36e5; t <= G.to; t += step) if (G.X(t) > 40 && G.X(t) < W - 20) s("text", { class: "lx-tx-3", x: L.f1(G.X(t)), y: H - 5, "text-anchor": "middle", text: clock(t).slice(0, 5) }, svg);
    const both = G.marks.filter((m) => m.mid !== null && m.slow !== null);
    if (both.length > 1) s("path", { d: L.smooth(both.map((m) => [m.x, m.slow])) + backwards(L.smooth(both.map((m) => [m.x, m.mid]))) + "Z", fill: "var(--white)", "fill-opacity": 0.09 }, svg);
    for (const m of G.marks) if (m.top !== null && (m.slow !== null || m.mid !== null)) { s("path", { d: "M" + L.f1(m.x) + " " + L.f1(m.slow === null ? m.mid : m.slow) + "V" + L.f1(m.top), stroke: "var(--label-4)", "stroke-width": 1, fill: "none" }, svg); L.point(svg, m.x, m.top, { r: 1.7, k: line !== null && m.p.top > line ? 1 : 0.2, tone: line !== null && m.p.top > line ? "amber" : "flat" }); }
    const slow = L.runs(G.marks.map((m) => (m.slow === null ? null : [m.x, m.slow]))).filter((r) => r.length > 1).map(L.smooth).join(""), mid = L.runs(G.marks.map((m) => (m.mid === null ? null : [m.x, m.mid]))).filter((r) => r.length > 1).map(L.smooth).join("");
    if (slow) s("path", { d: slow, fill: "none", stroke: "var(--label-3)", "stroke-width": 1.1 }, svg);
    if (mid) L.beam(svg, mid, { tone: "white", w: 1.8, k: 0.8 });
    if (last.mid !== null) L.point(svg, last.x, last.mid, { tone: "white", r: 2.4, k: 1 });
    if (G.wide) {
      const ends = [["the oldest", last.top, last.p.top, "lx-tx-2"], ["nine in ten", last.slow, last.p.slow, "lx-tx-2"], ["typical", last.mid, last.p.mid, "lx-tx-1"]].filter((e) => e[1] !== null).map((e) => ({ y: e[1], text: e[0] + " " + span(e[2] * 1000), cls: e[3] })).sort((p, q) => p.y - q.y);
      for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);
      for (const e of ends) s("text", { class: e.cls, x: L.f1(last.x + 12), y: L.f1(Math.min(e.y + 4, H - 24)), text: e.text }, svg);
    }
    LAST.over = s("g", null, svg);
    LAST.G = G;
    LAST.H = H;
  }
  const Y0 = (y) => Math.round(y) + 0.5;
  const REST = "Light is the typical price; the pins are the single oldest.";
  function aim(m) {
    const read = $("stSessionRead");
    if (!read) return;
    read.toggleAttribute("data-on", Boolean(m));
    read.textContent = m ? clock(m.p.at) + ": " + agesSaid(m.p) + "." : REST;
    if (!LAST.over) return;
    LAST.over.replaceChildren();
    if (m) s("path", { class: "lx-ref", d: "M" + L.f1(m.x) + " 0V" + (LAST.H - 20) }, LAST.over);
  }
  const plot = L.stage($("stSession"), drawPasses);
  const near = (e) => { const G = LAST.G; if (!G) return null; const x = e.clientX - $("stSession").getBoundingClientRect().left; return G.marks.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)); };
  $("stSession").addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") aim(near(e)); });
  $("stSession").addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") aim(null); });
  $("stSession").addEventListener("click", (e) => aim(near(e)));

  let drawn = null;
  function paintSession() {
    const series = state().D.series, b = series && series.ok ? series.body || {} : null, list = passesOf(), none = $("stSessionNone"), line = liveLine(), key = list ? JSON.stringify([list, line]) : null;
    none.hidden = Boolean(list);
    if (!list) none.textContent = !series || !series.ok ? DASH + " The price ages were not read: " + (series ? series.reason : "no read yet") + "." : DASH + " No pass is recorded yet: " + (b.status === "pending" ? "the series has not been published" : "its ages are empty") + ".";
    fill($("stSessionTbl"), list ? table("Price age by pass", ["Pass", "Typical", "Nine in ten under", "Oldest"], list.map((p) => [clock(p.at).slice(0, 5), ...[p.mid, p.slow, p.top].map((v) => (v === null ? DASH : span(v * 1000)))])) : h("p", { class: "st-miss" }, DASH + " no pass was read"),
      list ? h("p", { class: "st-foot" }, "The age of the quotes in each Tier 2 pass, as the feed stamps them. The rail's own lag is held in memory and is not recorded.") : null);
    if (key === drawn) return;
    drawn = key;
    plot.set(drawPasses);
    aim(null);
  }

  const SCALE = [1, 3600], place = (v, w) => 1 + (Math.log(Math.min(SCALE[1], Math.max(SCALE[0], v))) - Math.log(SCALE[0])) / (Math.log(SCALE[1]) - Math.log(SCALE[0])) * (w - 3);
  const ruler = (get, o) => ({ k: "ru", l: true, min: 96, w: "minmax(96px, 1.7fr)", p: 0, ...o, f(n, r, c) {
    const d = get(r) || {}, key = [c.w, c.h, d.v, d.hi, d.live, d.stale].join("|"), y = Math.round(c.h / 2) + 0.5;
    T.attr(n, "title", d.said || null);
    if (n.ruK === key) return;
    n.ruK = key;
    const svg = s("svg", { class: "lx-mk", width: c.w, height: c.h, viewBox: `0 0 ${c.w} ${c.h}`, "aria-hidden": "true", focusable: "false" });
    s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}` + [1, 10, 60, 600, 3600].map((v) => "M" + Y0(place(v, c.w)) + " " + (y - 2) + "V" + y).join("") }, svg);
    for (const [v, tall] of [[d.live, 5], [d.stale, 8]]) if (num(v) !== null) s("path", { class: "lx-rule-r", d: "M" + Y0(place(v, c.w)) + " " + (y - tall) + "V" + (y + 2) }, svg);
    if (num(d.v) !== null) {
      const tone = num(d.stale) !== null && d.v >= d.stale ? "down" : num(d.live) !== null && d.v > d.live ? "amber" : "white", a = place(d.v, c.w), b = num(d.hi) === null ? null : place(d.hi, c.w);
      if (b !== null) L.beam(svg, "M" + L.f1(a) + " " + y + "H" + L.f1(Math.max(a + 1, b)), { tone, w: 1.8, k: 0.5, cap: "butt" });
      L.beam(svg, "M" + L.f1(a) + " " + (y - 6) + "V" + y, { tone, w: 2, k: 0.9, cap: "butt" });
    }
    n.replaceChildren(svg);
  } });
  const nameOf = (key) => (kit.panels.feedName ? kit.panels.feedName(key) : key);
  const first = (o) => ({ k: "nm", l: true, lead: true, min: 104, w: "minmax(104px, 1fr)", p: 0, f(n, r) { T.put(n, r.name); T.attr(n, "title", r.id); }, ...o });
  const listOf = (id, label, cols) => { const el = $(id), foot = $(id + "More"), t = T.table(el, { label, key: (r) => r.id, cols, fill: [24, 30], fit(shown, total) { if (!foot) return; foot.hidden = total <= shown; if (total > shown) foot.textContent = "+" + (total - shown) + " more"; } }); return { set(rows) { el.style.setProperty("--n", String(rows.length)); t.set(rows); } }; };
  const stored = listOf("lStored", "Stored feeds, the nearest to late first", () => [first({ t: "Feed" }),
    ruler((r) => ({ v: r.age, live: r.live, stale: r.stale, said: r.name + " is " + (r.age === null ? "not stored" : span(r.age * 1000) + " old; live up to " + span(r.live * 1000) + ", late after " + span(r.stale * 1000)) }), { t: "Age, from 1 s to 1 h", said: "One log scale for every feed. The short mark ends its live window, the tall one is where it is late." }),
    T.cell.text((r) => (r.age === null ? null : span(r.age * 1000)), { k: "ag", t: "Now", min: 48, p: 0, why: (r) => (r.age === null ? "No row is stored" : null) }), T.cell.text((r) => (r.stale === null ? null : span(r.stale * 1000)), { k: "la", t: "Late after", min: 58, p: 1 }),
    T.cell.text((r) => (r.behind === null ? null : span(r.behind * 1000)), { k: "be", t: "Read behind", min: 70, p: 2, said: "How far behind the feed's own stamp the row was when it was read", why: (r) => (r.behind === null ? "The feed puts no stamp on this one" : null) })]);
  const topics = listOf("lFeeds", "The rail, topic by topic", () => [first({ t: "Topic" }), ruler((r) => ({ v: r.p50, hi: r.p95, live: r.live, stale: r.stale, said: r.said }), { t: "Lag, from 1 s to 1 h", said: "From the typical lag to the slowest twentieth, on the scale of the stored feeds" }),
    T.cell.text((r) => (r.p50 === null ? null : span(r.p50 * 1000)), { k: "p5", t: "Typical", min: 48, p: 0, why: (r) => r.said }), T.cell.text((r) => (r.p95 === null ? null : span(r.p95 * 1000)), { k: "p9", t: "Slow", min: 48, p: 1, said: "Nineteen in twenty were faster", why: (r) => r.said })]);

  const READ_NAME = { rail: "Rail status", ops: "Engines and limits", opsAi: "Model outcomes", cover: "Stored payloads", hb: "Heartbeat", series: "Price ages", meta: "Run record", ready: "Readiness", ai: "Model spend" };
  const readsMore = $("lReadsMore"), readsTable = T.table($("lReads"), { label: "This page's own reads, the slowest first", key: (r) => r.id, fill: [24, 30],
    cols: () => [{ k: "nm", t: "Read", l: true, lead: true, min: 104, w: "minmax(104px, 1fr)", p: 0, f(n, r) { T.put(n, r.name); T.attr(n, "title", r.path); } }, T.cell.bar((r) => ({ v: r.share, text: span(r.ms) }), { k: "ms", t: "Took", min: 96, w: "minmax(96px, 1fr)", p: 0, room: 50 }), T.cell.text((r) => r.at, { k: "at", t: "Finished", min: 62, p: 1 })],
    fit(shown, total) { readsMore.hidden = total <= shown; if (total > shown) readsMore.textContent = "+" + (total - shown) + " more"; } });
  function sumReads() {
    const last = new Map();
    for (const t of state().trips) last.set(t.key, t);
    const rows = [...last.values()].sort((a, b) => b.ms - a.ms), most = Math.max(1, ...rows.map((t) => t.ms));
    $("lReadsMeta").textContent = rows.length ? "the last answer of each" : "";
    $("lReadsCard").style.setProperty("--n", String(rows.length));
    readsTable.set(rows.map((t) => ({ id: t.key, name: READ_NAME[t.key] || t.key, path: t.path, ms: t.ms, share: t.ms / most, at: clockSec(t.at).replace(" TRT", "") })));
  }

  function sumFeeds() {
    const rail = state().D.rail, none = $("lFeedsNone"), body = rail && rail.ok ? rail.body || {} : null;
    const rows = body && body.running ? FEEDS.map((k) => { const t = (body.topics && body.topics[k]) || {}, lag = lagOf(k, t) || {}, win = t.window || {}, sec = (v) => (num(v) === null ? null : num(v) / 1000); return { id: k, name: TOPIC_NAME[k], p50: sec(lag.p50), p95: sec(lag.p95), live: sec(win.liveMs), stale: sec(win.staleMs), said: num(lag.p50) === null ? lagReason(rail, k) : BASIS[k] }; }) : [];
    none.hidden = rows.length > 0;
    none.textContent = rows.length ? "" : !rail ? "The rail has not been read yet." : rail.off ? "The real-time rail is switched off. Pages read the stored feeds instead." : !rail.ok ? DASH + " The real-time rail was not read: " + rail.reason + "." : "No one is watching, so the rail reads nothing and holds no lag.";
    $("lFeedsCard").toggleAttribute("data-none", !rows.length);
    topics.set(rows);
  }

  function sumStored() {
    const ops = state().D.ops, none = $("lStoredNone"), live = ops && ops.ok ? ops.body.live : null, had = Array.isArray(live);
    none.hidden = had;
    if (!had) none.textContent = DASH + " The stored feeds were not read: " + (!ops ? "no read yet" : !ops.ok ? ops.reason : ops.body.why ? "the store could not be read" : "the answer carried none") + ".";
    const near = (r) => (r.age === null ? Infinity : r.stale ? r.age / r.stale : 0);
    stored.set(had ? live.map((l) => ({ id: l.key, name: nameOf(l.key), age: l.present === false ? null : num(l.ageS), live: num(l.liveS), stale: num(l.staleS), behind: num(l.behindS) })).sort((a, b) => near(b) - near(a) || (a.name < b.name ? -1 : 1)) : []);
    const late = had ? live.filter((l) => l.present === false || l.state === "stale").length : 0;
    $("lStoredMeta").textContent = !had ? "" : late ? late + " of " + live.length + " late or missing" : "all " + live.length + " on time";
  }

  function sumTiming(now) {
    const S = state(), rail = S.D.rail, hb = okBody("hb"), run = hb && hb.run ? hb.run : null, sock = rail && rail.ok && rail.body && rail.body.upstream ? rail.body.upstream.socket : null, trips = S.trips, off = S.offsets.length ? median(S.offsets) : null;
    const pair = (name, value, why) => h("div", null, h("dt", null, name), h("dd", { title: why || null }, value));
    fill($("lTime"),
      pair("Last Tier 2 pass", run ? span(run.durationMs) + ", " + count(run.calls, "call") + (num(run.failedCalls) > 0 ? ", " + whole(run.failedCalls) + " failed" : "") : DASH, run ? null : "The heartbeat " + (hb ? "carries no pass yet" : "was not read: " + whyOf("hb"))),
      pair("Feed socket", !rail || !rail.ok ? DASH : sock ? (sock.connected ? "connected, " + count(sock.messages, "message") : sock.connecting ? "connecting" : "not connected") : "none, it polls", !rail || !rail.ok ? "The rail " + (rail && rail.off ? "is switched off" : "was not read") : null),
      pair("This page's reads", trips.length ? span(median(trips.map((x) => x.ms))) + " each" : DASH, "The median over " + trips.length + " reads"),
      pair("Clock, site less browser", off === null ? DASH : (off > 0 ? "+" : off < 0 ? "\u2212" : "") + span(Math.abs(off)), "An estimate from " + S.offsets.length + " reads"));
  }

  function told() {
    const ops = okBody("ops"), live = ops && Array.isArray(ops.live) ? ops.live : null, list = passesOf();
    if (!live) return null;
    const late = live.filter((l) => l.present === false || l.state === "stale"), typical = list ? median(list.map((p) => p.mid).filter((v) => v !== null)) : null;
    const head = late.length ? [[late.length + " of " + live.length, 1], [" stored feeds " + (late.length === 1 ? "is" : "are") + " late"]] : [["All " + live.length, 1], [" stored feeds are on time"]];
    return [...head, ...(typical === null ? [] : [["; a price is typically "], [(typical < 1 ? "under 1 s" : span(typical * 1000)).replace(/ (?=\S+$)/, "\u00a0"), 1], [" old"]]), ["."]];
  }

  function paintStored(now) {
    const host = $("stStored");
    const ops = state().D.ops;
    if (!ops || !ops.ok) { unread(host, "The stored feeds", ops ? ops.reason : "no read yet"); return; }
    const live = ops.body.live;
    if (!Array.isArray(live)) { unread(host, "The stored feeds", ops.body.why ? "the store could not be read" : "the answer carried none"); return; }
    const rows = live.map((l) => (l.present === false
      ? [l.key, DASH, DASH, DASH, DASH, DASH, DASH, "no row"]
      : [l.key, (l.writer || DASH) + (l.source ? " (" + l.source + ")" : ""), trt(l.readAt, now, true), span((l.ageS ?? NaN) * 1000),
        l.behindS === null ? "unstamped" : span(l.behindS * 1000), span(l.liveS * 1000), span(l.staleS * 1000), l.state + (l.reason ? ", " + l.reason : "")]));
    fill(host, table("Stored feeds", ["Key", "Writer", "Read at", "Age now", "Behind the feed at read", "Live line", "Stale line", "State"], rows, true),
      h("p", { class: "st-foot" }, "Behind the feed at read is the read instant minus the feed's own stamp inside the row; a row the feed did not stamp is unstamped."));
  }

  function paintTiming(now) {
    const host = $("stTiming");
    fill(host, h("div", { class: "st-engs" }, ...engineCards(true, now)));
  }

  const memo = { finished: null, messages: null, at: null, rate: null };
  function paintSocket(now) {
    const host = $("stSocket");
    const rail = state().D.rail;
    if (!rail || !rail.ok) { unread(host, "The real-time rail", rail ? rail.reason : "no read yet"); return; }
    const up = (rail.body && rail.body.upstream) || {};
    const sock = up.socket && typeof up.socket === "object" ? up.socket : null;
    if (!sock) {
      fill(host, h("p", { class: "st-miss" }, DASH + " The rail polls the feed over REST" + (up.kind ? " (upstream " + up.kind + ")" : "") + "; no feed socket is configured, so there is nothing to report."));
      return;
    }
    if (memo.finished !== rail.finished) {
      if (memo.messages !== null && num(sock.messages) !== null && rail.finished > memo.at) {
        memo.rate = { perS: (sock.messages - memo.messages) / ((rail.finished - memo.at) / 1000), over: (rail.finished - memo.at) / 1000 };
      }
      memo.finished = rail.finished; memo.messages = num(sock.messages); memo.at = rail.finished;
    }
    const refused = sock.refused && typeof sock.refused === "object" ? Object.entries(sock.refused) : [];
    const err = sock.lastError && typeof sock.lastError === "object" ? sock.lastError : null;
    fill(host, facts([
      ["Connection", sock.connected ? "connected" : sock.connecting ? "connecting" : "not connected"],
      ["Since", sock.since ? trt(sock.since, now, true) : DASH],
      ["Hours window", sock.hours ? String(sock.hours) : DASH],
      ["Channels", whole(sock.channels) + " wanted, " + whole(sock.joined) + " joined, " + whole(sock.acked) + " acknowledged, " + refused.length + " refused"],
      ["Refused", refused.length ? refused.map(([k, v]) => k + " (" + v + ")").join(", ") : "none"],
      ["Messages", whole(sock.messages) + ", " + bytes(sock.bytes)],
      ["Messages a second", memo.rate ? memo.rate.perS.toFixed(1) + " between the last two reads, " + memo.rate.over.toFixed(0) + " s apart" : DASH + " needs two reads of the rail"],
      ["Reconnects", whole(sock.reconnects) + ", " + count(sock.failures, "failure")],
      ["Last error", err ? [err.code, err.message, err.at ? trt(err.at, now) : null].filter(Boolean).join(", ") || "recorded" : "none"],
      ["Last message", sock.lastMsgAt ? ago(sock.lastMsgAt, now) : DASH + " none in this epoch"],
    ]), h("p", { class: "st-foot" }, "Messages a second is the change between this read and the one before it, not a rate the Worker measured."));
  }

  function paintBrowser(now) {
    const host = $("stBrowser");
    const S = state();
    if (!S.trips.length) { fill(host, h("p", { class: "st-miss" }, DASH + " No read of this page has finished yet.")); return; }
    const by = new Map();
    for (const t of S.trips) { if (!by.has(t.path)) by.set(t.path, []); by.get(t.path).push(t.ms); }
    const rows = [...by.entries()].map(([path, list]) => [path, span(list[list.length - 1]), span(median(list)), whole(list.length)]);
    const off = S.offsets.length ? median(S.offsets) : null;
    fill(host,
      facts([
        ["Round trip, all reads", "last " + span(S.trips[S.trips.length - 1].ms) + ", median " + span(median(S.trips.map((t) => t.ms))) + " over " + S.trips.length + " reads"],
        ["Worker clock against this browser", off === null ? DASH + " no read carried the Worker's clock" : (off >= 0 ? "+" : "−") + span(Math.abs(off)) + ", an estimate from " + S.offsets.length + " reads"],
      ]),
      table("This page's own reads", ["Route", "Last", "Median", "Reads"], rows, true),
      h("p", { class: "st-foot" }, "Measured by this page from the request to the end of the body. The clock offset is the Worker's clock minus the midpoint of the round trip, so it carries half a round trip of doubt."));
  }

  function latency(now) {
    sumFeeds(now);
    sumStored(now);
    sumTiming(now);
    sumReads();
    paintFeeds(now);
    paintSession(now);
    paintStored(now);
    paintTiming(now);
    paintSocket(now);
    paintBrowser(now);
    for (const [id, key] of [["stFeeds", "rail"], ["stSessionTbl", "series"], ["stStored", "ops"], ["stTiming", "ops"], ["stSocket", "rail"], ["stBrowser", "rail"]]) {
      const el = $(id + "Asof");
      const r = state().D[key];
      if (el) el.textContent = r && r.finished ? "read " + clockSec(r.finished) : "";
    }
  }

  kit.attach({ latency, latencyTold: told });
})();
