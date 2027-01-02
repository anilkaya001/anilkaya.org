(() => {
  "use strict";

  const NEAR = 0.8, GAP_KEYS = { tier1: "live:market", tier2: "live:breadth" };
  const FEEDS = { market: "Market tide", focus: "Focus quotes", breadth: "Breadth", strips: "Quotes", "strips:series": "Quote series", vol: "Volatility", movers: "Movers", changes: "Day changes", alerts: "Flagged windows", "alerts:head": "Largest windows", news: "News", funds: "Funds", heartbeat: "Tier 2 heartbeat" };
  const STORED = { "board:long": "Bullish board", "board:short": "Bearish board", "board:watch": "Watchlist", pulse: "Tide", flowalerts: "Flagged windows", meta: "Run record", scoretrack: "Score track", "sector-premium": "Sector premium", "tide-daily": "Daily tide", "rotation-flow": "Rotation flow", "oracle-top": "Neuron ranking", "oracle-norm": "Neuron norms", deepen: "Deep reads", plan: "Night plan", eventrisk: "Event risk", "er-sectors": "Event sectors", unusual: "Unusual screen", record: "Track record", calib: "Calibration", political: "Political filings", "sector:trix": "Sector momentum", events: "Events calendar", brief: "The brief" };
  const TOPICS = { px: "Rail prices", fl: "Rail windows", gx: "Rail gamma", mk: "Rail tide", nw: "Rail news" };
  const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
  const STAGES = { "deepen-plan": "Deep read plan", "deepen-ledger": "Deep read ledger", "tide-daily": "Daily tide", scoretrack: "Score track", "sector-trix": "Sector momentum", "vol-leg": "Volatility", "vol-flow": "Vol and flow", voldesk: "Vol desk", preclose: "Pre-close quotes", "cross-cards": "Cross-section cards", "pm-names": "Private names", "pm-sectors": "Private sectors", "card-x": "Card detail", eventrisk: "Event risk", flowlab: "Flow Lab", "oracle-publish": "Neuron records", "live-dry": "Live, dry run" };
  const titled = (key) => { if (Object.hasOwn(STAGES, key)) return STAGES[key]; const s = String(key).replace(/^live:/, "").replace(/[-_:]+/g, " ").replace(/([a-z])(\d)/g, "$1 $2").trim(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : String(key); };
  const over = (a, b) => (num(a) === null || !(num(b) > 0) ? null : num(a) / num(b));

  function measures(D, now) {
    const list = [], body = (k) => (D[k] && D[k].ok ? D[k].body : null), ops = body("ops"), cover = body("cover"), rail = body("rail");
    const add = (id, name, kind, v, at, of, unit) => { if (v !== null) list.push({ id, name, kind, v, at, of, unit }); };
    const later = D.ops && Number.isFinite(D.ops.finished) ? Math.max(0, now - D.ops.finished) : 0;
    const feeds = ops && Array.isArray(ops.live) ? ops.live : [];
    for (const f of feeds) if (f && f.present && f.state !== "closed" && num(f.ageS) !== null) { const age = num(f.ageS) * 1000 + later, line = num(f.staleS) * 1000; add(f.key, FEEDS[f.key.slice(5)] || titled(f.key), "age", over(age, line), age, line, "ms"); }
    const day = ops && ops.ledger && Array.isArray(ops.ledger.days) ? ops.ledger.days[0] : null, lineOf = (key) => { const f = feeds.find((x) => x.key === key); return f && num(f.staleS) !== null ? num(f.staleS) * 1000 : null; };
    if (day) {
      add("gap:tier1", "Tier 1", "longest gap", over(day.tier1 && day.tier1.okGapMs, lineOf(GAP_KEYS.tier1)), day.tier1 && num(day.tier1.okGapMs), lineOf(GAP_KEYS.tier1), "ms");
      add("gap:tier2", "Tier 2", "longest gap", over(day.tier2 && day.tier2.gapMs, lineOf(GAP_KEYS.tier2)), day.tier2 && num(day.tier2.gapMs), lineOf(GAP_KEYS.tier2), "ms");
    }
    const reading = ops && ops.vendor ? ops.vendor.reading : null, line = ops && ops.lines ? ops.lines["uw.day"] : null;
    if (reading && reading.window && now >= reading.window.start && now < reading.window.end && line) add("feed:day", "Feed calls", "today", over(reading.daily, line.cap), num(reading.daily), num(line.cap), "n");
    const ai = body("ai") || (ops ? ops.ai : null);
    if (ai && ai.spend && ai.cap) {
      add("ai:neurons", "Model neurons", "today", over(ai.spend.neurons, ai.cap.neurons), num(ai.spend.neurons), num(ai.cap.neurons), "n");
      add("ai:calls", "Model calls", "today", over(ai.spend.calls, ai.cap.calls), num(ai.spend.calls), num(ai.cap.calls), "n");
    }
    for (const k of cover && cover.coverage && Array.isArray(cover.coverage.keys) ? cover.coverage.keys : []) if (k.present) add("size:" + k.key, STORED[k.key] || titled(k.key), "size", over(k.bytes, k.capBytes), num(k.bytes), num(k.capBytes), "b");
    if (rail && rail.running) {
      for (const [k, t] of Object.entries(rail.topics || {})) { const lag = t && t.demanded ? t.itemLagMs || t.lagMs : null; if (lag && t.window) add("rail:" + k, TOPICS[k] || titled(k), "lag", over(lag.p50, t.window.staleMs), num(lag.p50), num(t.window.staleMs), "ms"); }
      if (rail.calls) add("rail:calls", "Rail calls", "a minute", over(rail.calls.minuteTotal, rail.calls.perMinute), num(rail.calls.minuteTotal), num(rail.calls.perMinute), "n");
      if (rail.sockets) add("rail:sockets", "Rail sockets", "now", over(rail.sockets.n, rail.sockets.max), num(rail.sockets.n), num(rail.sockets.max), "n");
    }
    return list.sort((a, b) => b.v - a.v || (a.id < b.id ? -1 : 1));
  }

  const lineOf = (text) => { const t = String(text).replace(/^\s*(?:WARNING|FAIL(?:URE|ED)?|NOTE)\s*:\s*/i, "").replace(/\s*\[[^\]]*\]/g, ""), at = t.indexOf(": "); const own = (x) => x.charAt(0).toUpperCase() + x.slice(1) + (/[.!?]$/.test(x) ? "" : "."); return at > 0 && at < 40 ? [t.charAt(0).toUpperCase() + t.slice(1, at), own(t.slice(at + 2))] : ["Nightly", own(t)]; };
  const joined = (list, n = 4) => list.slice(0, n).join(", ") + (list.length > n ? " and " + (list.length - n) + " more" : "");

  function needs(D, names, badOf, F) {
    const out = [], body = (k) => (D[k] && D[k].ok ? D[k].body : null), bad = (id, name, text) => out.push({ id, tone: "bad", name, text }), near = (id, name, text) => out.push({ id, tone: "near", name, text });
    for (const k of Object.keys(D)) { const why = badOf(k); if (why) bad("read:" + k, "The " + names[k], "was not read: " + why + "."); }
    const ready = body("ready"), ops = body("ops"), rail = body("rail"), meta = body("meta"), cover = body("cover");
    const blockers = ready && Array.isArray(ready.blockers) ? ready.blockers : [];
    for (const b of blockers) bad("block:" + (b && b.code), titled((b && b.code) || "readiness"), String((b && b.sentence) || (b && b.code) || "no sentence was sent"));
    if (D.rail && D.rail.off && !blockers.some((b) => b && b.code === "rail")) near("rail:off", "Rail", "The real-time rail is switched off.");
    if (rail && rail.degraded) bad("rail:degraded", "Rail", "Degraded: " + rail.degraded.reason + ", " + (rail.degraded.k || []).join(" ") + ".");
    const missing = ops && Array.isArray(ops.live) ? ops.live.filter((f) => f && f.present === false).map((f) => FEEDS[f.key.slice(5)] || titled(f.key)) : [];
    if (missing.length) bad("feeds:missing", "Never written", joined(missing) + ".");
    const dispatch = ops && ops.clock ? ops.clock.dispatchWhy : null;
    if (typeof dispatch === "string" && (dispatch.startsWith("refused") || dispatch === "no-token")) bad("dispatch", "GitHub", dispatch === "no-token" ? "No dispatch token is set." : "GitHub refused the last dispatch (" + dispatch + ").");
    const judge = ops ? ops.judge : null;
    if (judge && judge.status === "stale") bad("judge", "Judge of headlines", (judge.wait === null ? "No firing for an hour" : "No answer for an hour") + ", so its marks left the pages.");
    const stale = ops && ops.ledger && ops.ledger.days && ops.ledger.days[0] ? ops.ledger.days[0].stale : null;
    if (stale && stale.key) near("stale:key", FEEDS[String(stale.key).slice(5)] || titled(stale.key), "Ran " + Math.round(num(stale.overS) / 60) + " min past its stale line on " + stale.ticks + (stale.ticks === 1 ? " tick" : " ticks") + " today.");
    if (meta && meta.generatedAt) {
      const hl = meta.health || {}, first = Array.isArray(hl.first) ? hl.first : [], failures = num(hl.failures) || 0;
      first.forEach((t, i) => { const [name, text] = lineOf(t); (i < failures ? bad : near)("night:" + i, name, text); });
      const hidden = failures + (num(hl.warnings) || 0) - first.length;
      if (hidden > 0) near("night:rest", "Nightly", hidden + " more " + (hidden === 1 ? "line is" : "lines are") + " in the run's own log.");
      for (const s of Array.isArray(meta.stages) ? meta.stages : []) if (s && s.status && s.status !== "ok" && s.status !== "skipped") bad("stage:" + s.id, "Stage " + s.id, s.status + (s.why ? ", " + s.why : "") + ".");
      if (num(meta.cardsFailed) > 0 && !first.some((t) => /card/i.test(t))) near("night:cards", "Cards", meta.cardsFailed + " failed to build.");
    }
    const keys = cover && cover.coverage && Array.isArray(cover.coverage.keys) ? cover.coverage.keys : [], session = meta && meta.sessionDate ? meta.sessionDate : null;
    const behind = keys.filter((k) => k.present && k.session && session && k.session < session), absent = keys.filter((k) => !k.present);
    if (behind.length) near("keys:behind", "Behind the nightly", joined(behind.map((k) => STORED[k.key] || titled(k.key))) + ".");
    if (absent.length) near("keys:absent", "Not stored", joined(absent.map((k) => STORED[k.key] || titled(k.key))) + ".");
    const renewal = ops && ops.plan ? ops.plan.renewal : null;
    if (renewal && renewal.state && renewal.state !== "current" && renewal.state !== "ok") near("plan", "Workers plan", renewal.state === "due" ? "Renews on " + F.day(renewal.renews) + "." : renewal.state === "free" ? "The site is on the free plan." : "Paid through " + F.day(renewal.through) + "; nobody has confirmed the renewal.");
    return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "bad" ? -1 : 1));
  }

  function verdict(list, wants, pct) {
    const bad = wants.filter((w) => w.tone === "bad").length + list.filter((m) => m.v >= 1).length, near = wants.length - wants.filter((w) => w.tone === "bad").length + list.filter((m) => m.v >= NEAR && m.v < 1).length, top = list[0];
    const count = (n, one, many) => (n === 1 ? "One " + one : n + " " + many);
    const head = bad ? [[count(bad, "thing needs", "things need") + " you", 1], near ? ["; " + (near === 1 ? "one is" : near + " are") + " worth a look."] : ["."]] : near ? [["Nothing is failing", 1], ["; " + (near === 1 ? "one thing is" : near + " things are") + " worth a look."]] : [["Everything is within its limits", 1], ["."]];
    if (!top) return { bad, near, parts: head };
    return { bad, near, parts: [...head, [" Nearest a limit: "], [top.name, 1], [", " + top.kind + ", at "], [pct(top.v), 1], ["."]] };
  }

  const pure = Object.freeze({ measures, needs, verdict, titled, NEAR });
  if (typeof document === "undefined") { globalThis.__FlowsStatusTest = pure; return; }

  const UI = window.FlowsUI, kit = UI && UI.statusKit, $ = (id) => document.getElementById(id);
  if (!kit || !UI.luxTable || !UI.lux || !$("swHost")) return;
  const { h, F } = UI, T = UI.luxTable, L = UI.lux, { span, bytes, whole, trt } = kit;
  const said = (m, v) => (v === null ? kit.DASH : m.unit === "ms" ? span(v) : m.unit === "b" ? bytes(v) : v >= 1e6 ? F.num(v) : whole(v));
  const at = { say: $("stSay"), needs: $("swNeeds"), more: $("swMore"), meta: $("swMeta"), strip: $("swStrip"), facts: $("swFacts"), nmore: $("swNightMore"), nmeta: $("swNightMeta"), night: $("hNight"), days: $("swDays") };

  const gauge = T.cell.bar((m) => ({ v: Math.min(1, m.v / 1.2), mark: 1 / 1.2, text: F.pct(m.v, m.v < 0.095 ? 1 : 0), tone: m.v >= 1 ? "down" : m.v >= NEAR ? "amber" : null, said: F.pct(m.v, 1) + " of its limit" }), { k: "sh", t: "Share of its limit", l: true, min: 120, w: "minmax(120px, 1.8fr)", p: 0, room: 44, by: (m) => m.v });
  const columns = (w) => {
    const g = Math.min(120, Math.max(72, w - 210)), n = Math.min(124, w - g - 86);
    return [
      { k: "nm", t: "Measure", l: true, lead: true, min: n, w: "minmax(" + n + "px, 1.1fr)", p: 0, by: (m) => m.name, first: "asc", f(c, m) { if (c.swK === m.id) return; c.swK = m.id; c.replaceChildren(h("b", null, m.name), h("small", null, m.kind)); } },
      { ...gauge, min: g, w: "minmax(" + g + "px, 1.8fr)" },
      T.cell.text((m) => said(m, m.at), { k: "at", t: "Now", min: 62, p: 0, by: (m) => m.at }),
      T.cell.text((m) => said(m, m.of), { k: "of", t: "Limit", min: 62, p: 2, by: (m) => m.of }),
    ];
  };
  let all = [];
  const list = T.table($("swHost"), { label: "Every measure against its own limit, the nearest first", key: (m) => m.id, cols: columns, fill: [24, 28],
    fit() {
      const seen = new Set(list.painted.map((m) => m.id)), rest = all.filter((m) => !seen.has(m.id));
      at.more.hidden = !rest.length;
      if (rest.length) at.more.textContent = "+" + F.int(rest.length) + " more, each under " + F.pct(Math.ceil(rest[0].v * 100) / 100, 0) + " of its limit";
    } });
  at.more.addEventListener("click", () => {
    const box = L.sheet({ title: "Every measure", meta: F.int(all.length) + " against their own limits", wide: true, onClose: () => box.el.remove() }), inner = h("div", { class: "pw-all sw-all" });
    box.body.append(inner);
    box.open(at.more);
    T.table(inner, { label: "Every measure against its own limit", key: (m) => m.id, cols: columns, scroll: true, sorts: true }).set(all);
  });

  const stages = T.table($("hNight"), { label: "Nightly stages, the longest first", key: (s) => s.id, fill: [22, 26],
    cols: () => [
      T.cell.text((s) => titled(s.id), { k: "nm", t: "Stage", l: true, min: 96, w: "minmax(96px, 1fr)", p: 0 }),
      T.cell.bar((s) => ({ v: s.share, text: span(s.ms), why: "The run recorded no time for this stage" }), { k: "tm", t: "Time", min: 120, w: "minmax(120px, 1.6fr)", p: 0, room: 52 }),
      T.cell.text((s) => whole(s.calls), { k: "cl", t: "Calls", min: 50, p: 1 }),
    ],
    fit(shown, total) { at.nmore.hidden = total <= shown; if (total > shown) at.nmore.textContent = "+" + F.int(total - shown) + " more stages"; } });

  function paintNight(now) {
    const r = kit.state().D.meta, m = r && r.ok ? r.body : null;
    if (!m || !m.generatedAt) {
      at.nmeta.textContent = "";
      at.strip.replaceChildren();
      kit.fill(at.facts, h("span", { class: "st-miss" }, kit.DASH + " " + (m ? "No run has been published yet." : "The run record was not read: " + (r ? r.reason : "no read yet") + ".")));
      stages.set([]);
      return;
    }
    const all2 = (Array.isArray(m.stages) ? m.stages : []).filter((s) => s && num(s.ms) !== null), total = all2.reduce((a, s) => a + num(s.ms), 0), longest = Math.max(...all2.map((s) => num(s.ms)), 1), wide = at.strip.clientWidth, rate = Math.max(...all2.map((s) => (num(s.calls) || 0) / Math.max(1000, num(s.ms))), 1e-9);
    const landed = (m.sessionDate ? F.day(m.sessionDate) + ", " : "") + kit.landedSaid(now), ran = total ? ", ran " + span(total) : "";
    if (at.nmeta.textContent !== landed + ran) at.nmeta.replaceChildren(landed, h("span", { class: "sw-ran" }, ran));
    kit.fill(at.strip, ...all2.map((s) => h("i", { style: { "--w": String(num(s.ms)), "--b": String(Math.round((0.2 + 0.8 * Math.sqrt((num(s.calls) || 0) / Math.max(1000, num(s.ms)) / rate)) * 100) / 100) }, "data-s": s.status === "ok" || s.status === "skipped" ? null : "bad", title: titled(s.id) + ", " + span(s.ms) + ", " + whole(s.calls) + " calls" }, num(s.ms) / total * wide > String(s.id).length * 6.4 + 4 ? h("span", null, titled(s.id)) : null)));
    const cards = kit.cardsOf(m), fact = (v, word, bad) => h("span", { "data-s": bad ? "bad" : null }, h("b", null, v), " " + word);
    kit.fill(at.facts, fact(whole(m.universe), "names"), fact(cards.total === null ? kit.DASH : whole(cards.total), "cards"), fact(whole(m.cardsFailed), "failed", num(m.cardsFailed) > 0), fact(whole(m.apiCalls), "feed calls"));
    stages.set(all2.slice().sort((a, b) => num(b.ms) - num(a.ms)).map((s) => ({ id: String(s.id), ms: num(s.ms), share: num(s.ms) / longest, calls: s.calls })));
  }

  const DAY_ROWS = [["Tier 1 writes", (d) => d.tier1 && d.tier1.ok, whole], ["Focus writes", (d) => d.focus && d.focus.ok, whole], ["Tier 2 passes", (d) => d.tier2 && d.tier2.passes, whole], ["Longest gap", (d) => d.tier1 && d.tier1.okGapMs, span, 1], ["Failed reads", (d) => (d.tier1 ? (num(d.tier1.fail) || 0) + (num(d.focus && d.focus.fail) || 0) + (num(d.tier2 && d.tier2.failedCalls) || 0) : null), whole, 1], ["Feed calls by the close", (d) => d.vendor && d.vendor.dailyMax, F.num]];
  const days = T.table(at.days, { label: "The last sessions, engine by engine", key: (r) => r.name, fill: [24, 34],
    cols: (w) => [
      T.cell.text((r) => r.name, { k: "nm", t: "Engine", l: true, min: 132, w: "minmax(132px, 1fr)", p: 0, why: (r) => (r.name === "Feed calls by the close" ? "The feed's own counter at the last live tick; the night's run comes after it" : null) }),
      { k: "dy", t: "Sessions", l: true, min: Math.min(90, Math.max(48, w - 212)), w: "minmax(" + Math.min(90, Math.max(48, w - 212)) + "px, 1fr)", p: 0, f(n, r) { if (n.swK === r.sig) return; n.swK = r.sig; n.replaceChildren(h("i", { class: "sw-days", "aria-hidden": "true" }, ...r.list.map((x, i) => h("i", { style: { "--h": String(x.v === null ? 0 : Math.round((x.v / r.top) * 100) / 100) }, "data-on": i === r.list.length - 1 ? "" : null, "data-none": x.v === null ? "" : null, title: x.day + ", " + r.say(x.v) })))); } },
      T.cell.text((r) => r.say(r.last), { k: "nw", t: "Today", min: 56, p: 0 }),
      T.cell.text((r) => r.say(r.mid), { k: "md", t: "Median", min: 56, p: 1, said: "Median of the earlier sessions shown" }),
    ] });
  function paintDays() {
    const r = kit.state().D.ops, held = r && r.ok && r.body.ledger && Array.isArray(r.body.ledger.days) ? r.body.ledger.days.slice(0, 7).reverse() : [];
    $("swDaysMeta").textContent = held.length ? F.day(held[0].day) + " to " + F.day(held[held.length - 1].day) : r && !r.ok ? "not read: " + r.reason : "no session is recorded yet";
    days.set(held.length ? DAY_ROWS.map(([name, get, say]) => { const got = held.map((d) => ({ day: F.day(d.day), v: num(get(d)) })), v = got.map((x) => x.v); return { name, say: (x) => (x === null ? kit.DASH : say(x)), list: got, top: Math.max(1e-9, ...v.filter((x) => x !== null)), last: v[v.length - 1], mid: kit.median(v.slice(0, -1).filter((x) => x !== null)), sig: v.join() }; }) : []);
  }

  let wants = [], saidNow = "";
  function say(now) {
    const D = kit.state().D;
    wants = needs(D, kit.names, kit.badOf, F);
    all = measures(D, now);
    const view = kit.state().tab, own = kit.panels[view + "Told"], told = view === "health" || !own ? verdict(all, wants, (v) => F.pct(v, 0)).parts : own(now);
    const parts = !Object.keys(D).length || (view !== "health" && !own) ? [["Reading\u2026"]] : told || [["This view could not be read."]], next = parts.map((p) => p[0]).join("");
    if (next === saidNow) return;
    saidNow = next;
    at.say.replaceChildren(...parts.map(([t, strong]) => (strong ? h("b", null, t) : t)));
  }
  function paint(now) {
    kit.fill(at.needs, ...wants.map((w) => h("li", { "data-s": w.tone }, h("b", null, w.name), " ", h("span", null, w.text))));
    at.needs.hidden = !wants.length;
    at.meta.textContent = all.length ? all.length + " measures" : "";
    list.set(all);
    paintNight(now);
    paintDays();
  }
  kit.attach({ health: paint, say, titled, feedName: (key) => FEEDS[String(key).replace(/^live:/, "")] || titled(key), keyName: (key) => STORED[key] || titled(key) });
})();
