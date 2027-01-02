(() => {
  "use strict";

  const UI = window.FlowsUI;
  const kit = UI && UI.statusKit;
  if (!kit) return;
  const {
    h, DASH, num, whole, count, trt, clockSec, span, usd, median, table, facts, fill, unread, okBody, whyOf, state, vendorReading, vendorTurn, vendorWindow, capOf, sameDay, dayOf, landing, landedSaid, everyOf, paintAi,
  } = kit;
  const { s, F, lux: L, luxTable: T } = UI;
  if (!L || !T) return;
  const $ = (id) => document.getElementById(id);
  const BAND = { low: 0.8, high: 0.85 };
  const FREE_NEURONS_USD_PER_1000 = 0.011;

  const inVendorDay = (ms, now) => {
    const w = vendorWindow();
    if (!w) return sameDay(new Date(ms), new Date(now));
    return now < w.end ? ms >= w.start && ms < w.end : ms >= w.end && ms <= now;
  };
  const pct = (used, cap) => (num(used) === null || !(num(cap) > 0) ? null : used / cap);
  const pctText = (p) => (p === null ? DASH : F.pct(p, Math.abs(p) < 0.1 ? 1 : 0));

  function gauge(used, cap, marks) {
    const p = pct(used, cap);
    const track = h("div", { class: "lt-gauge", role: "img", "aria-label": p === null ? "No cap, no gauge" : pctText(p) + " of the cap" });
    if (p === null) return track;
    track.append(h("span", { class: "lt-band", style: { "--a": BAND.low * 100 + "%", "--b": (BAND.high - BAND.low) * 100 + "%" } }));
    track.append(h("span", { class: "lt-fill" + (p >= 1 ? " is-full" : p >= BAND.high ? " is-high" : ""), style: { "--w": Math.min(1, p) * 100 + "%" } }));
    for (const m of marks || []) track.append(h("span", { class: "lt-mark", title: m.label, style: { "--x": Math.min(1, m.at / cap) * 100 + "%" } }));
    return track;
  }

  function meter(name, used, cap, o) {
    const p = pct(used, cap);
    const lines = [];
    if (o.note) lines.push(o.note);
    return h("article", { class: "lt-meter" },
      h("div", { class: "lt-meter-h" }, h("h3", null, name), h("span", { class: "lt-meter-v" }, h("b", null, num(used) === null ? DASH : o.format(used)),
        cap === null || cap === undefined ? " of " + DASH + " no cap listed" : " of " + o.format(cap), " ", h("span", { class: "lt-unit" }, o.unit), " · ", h("b", null, pctText(p)))),
      num(used) === null ? h("p", { class: "lt-none" }, DASH + " " + (o.unread || "not read")) : gauge(used, cap, o.marks),
      ...(p !== null ? [h("p", { class: "lt-band-note" }, "Marks: your target band " + BAND.low * 100 + " to " + BAND.high * 100 + "%, not enforced." +
        ((o.marks || []).length ? " " + o.marks.map((m) => m.label).join("; ") + "." : ""))] : []),
      ...lines.map((t) => h("p", { class: "lt-src" }, t)),
      h("p", { class: "lt-src" }, o.source));
  }

  const capFromText = (l) => (l.capFrom || "plan") + (l.capSource && l.capSource !== l.source ? " from " + l.capSource : "");
  const VIA_SAID = { page: "read from the published page", snippet: "read from a quoted snippet", recall: "recalled, not re-read", unverified: "not verified", inferred: "inferred", observed: "observed on the key", repo: "set in this repository" };
  const SOURCE_SAID = { "uw.dashboard": "the feed's dashboard", "uw.working": "the working budget", cf: "Cloudflare's documentation", uw: "the feed's specification", gh: "GitHub's documentation", repo: "this repository", owner: "the owner's record", programme: "the working budget" };
  const FROM_SAID = { plan: "the plan's figure", advisory: "the working line until the plan is known", owner: "the owner's own line" };
  const sourceSaid = (id) => { const s = String(id || ""); return SOURCE_SAID[s] || SOURCE_SAID[s.split(".")[0]] || (/^[A-Z][A-Z0-9_]+$/.test(s) ? "the owner's setting " + s : "the plan table"); };
  const planSaid = (p) => (p === "unknown" ? "plan not recorded" : p + " plan");
  const lineText = (l, full) => (!l ? DASH + " the plan table has no line" : (l.cap === null ? "no cap listed" : whole(l.cap)) + " per " + l.per + " (" + planSaid(l.plan) + ", " +
    (FROM_SAID[l.capFrom] || FROM_SAID.plan) + (full && l.capSource && l.capSource !== l.source ? " from " + sourceSaid(l.capSource) : "") + "; " + sourceSaid(l.source) + ", " + (VIA_SAID[l.via] || "source not stated") + ")");

  function paintMeters(now) {
    const host = $("stMeters");
    const S = state();
    const ops = okBody("ops");
    if (!ops) { unread(host, "The ops view", S.D.ops ? S.D.ops.reason : "no read yet"); return; }
    const lines = ops.lines || {};
    const cards = [];
    const reading = vendorReading(now);
    const uw = lines["uw.day"];
    cards.push(meter("Feed calls today, whole key", reading && reading.today ? reading.daily : null, uw ? uw.cap : null, {
      format: whole, unit: "calls",
      unread: reading ? "the last counter was read " + trt(reading.at, now) + ", before today" : "no Tier 1 or focus tick has recorded the feed's counter header yet",
      source: "The feed's own count of every call on the key, MCP sessions and probes included" + (reading ? ", read " + trt(reading.at, now, true) : "") + ". Cap: " + lineText(uw, true) +
        ". " + vendorTurn(now).replace(/^the/, "The") + ".",
    }));
    const rail = okBody("rail");
    const calls = rail && rail.calls ? rail.calls : null;
    cards.push(meter("Feed calls, rail, last minute", calls ? calls.minuteTotal : null, calls ? calls.perMinute : null, {
      format: whole, unit: "calls a minute", unread: rail ? "the rail sent no call count" : "the rail was not read: " + whyOf("rail"),
      source: "The rail's own enforced ceiling; past it a topic is degraded with reason budget. Key-wide per minute: " + DASH + " not measured, the feed's per-minute header never decrements. Feed ceiling: " + lineText(lines["uw.min"], true) + ".",
    }));
    const cap = capOf();
    const aiBody = okBody("ai");
    const spend = aiBody && aiBody.spend ? aiBody.spend : ops.ai ? ops.ai.spend : null;
    const neurons = spend && num(spend.neurons) !== null ? spend.neurons : null;
    cards.push(meter("Workers AI neurons", neurons, cap ? cap.neurons : null, {
      format: whole, unit: "neurons today",
      unread: !spend ? "the model day was not read" : "a model on the day has no configured rate, so the total is not worked",
      marks: cap ? [{ at: cap.allowanceNeurons, label: "free allowance " + whole(cap.allowanceNeurons) }, { at: cap.readsStopAt, label: "readings stop at " + whole(cap.readsStopAt) }] : [],
      source: "The site's cap, the one every model call is refused at; the free allowance only starts billing. Plan line: " + lineText(lines["ai.neurons"]) + ".",
    }));
    cards.push(meter("Workers AI calls", spend ? spend.calls : null, cap ? cap.calls : null, {
      format: whole, unit: "calls today", unread: "the model day was not read",
      source: "Refused at the cap before the model is reached. Plan line: " + lineText(lines["ai.calls"]) + ".",
    }));
    const over = neurons === null ? null : Math.max(0, neurons - (cap ? cap.allowanceNeurons : 10000));
    const dollars = over === null ? null : (over / 1000) * FREE_NEURONS_USD_PER_1000;
    const usdLine = lines["ai.usd"];
    cards.push(meter("Workers AI beyond the allowance", dollars, usdLine ? usdLine.cap : null, {
      format: usd, unit: "dollars today", unread: "the neurons were not worked",
      source: "Neurons past the free allowance at $0.011 per 1,000. Plan line: " + lineText(usdLine) + ".",
    }));
    for (const [id, name, what] of [["d1.read", "D1 rows read", "D1 counts rows per account"], ["d1.write", "D1 rows written", "D1 counts rows per account"]]) {
      cards.push(meter(name, null, lines[id] ? lines[id].cap : null, {
        format: whole, unit: "rows", unread: "Not measured on the site: " + what + ", and reading it back needs Cloudflare's analytics token, which is not set",
        source: "Plan line: " + lineText(lines[id]) + ".",
      }));
    }
    for (const [id, name, unit] of [["do.req", "Durable Object requests", "requests"], ["do.gbs", "Durable Object duration", "GB-s"]]) {
      cards.push(meter(name, null, lines[id] ? lines[id].cap : null, {
        format: whole, unit, unread: "Not measured on the site: the rail keeps no per-window record that survives it (the window recorder is not built)",
        source: "Plan line: " + lineText(lines[id]) + ".",
      }));
    }
    cards.push(meter("Workers requests", null, lines["cf.req"] ? lines["cf.req"].cap : null, {
      format: whole, unit: "requests", unread: "Not measured on the site: reading it back needs Cloudflare's analytics token, which is not set",
      source: "Plan line: " + lineText(lines["cf.req"]) + ".",
    }));
    const renewal = ops.plan && ops.plan.renewal ? ops.plan.renewal : null;
    fill(host, h("div", { class: "lt-meters" }, ...cards),
      renewal ? h("p", { class: "st-foot" }, "Workers " + renewal.workers + " plan, paid through " + dayOf(renewal.through) + ", renews " + dayOf(renewal.renews) +
        (renewal.daysLeft === null ? "" : " (" + count(renewal.daysLeft, "day") + " left)") + (renewal.recorded ? "" : "; the date is the repository's, not one the owner recorded") + ".") : null);
  }

  function consumers(ops, now) {
    const own = ops.vendor ? ops.vendor.own : null;
    const reading = vendorReading(now);
    const meta = okBody("meta");
    const ran = landing(), nightlyToday = ran ? inVendorDay(ran.at === null ? ran.began : ran.at, now) : false;
    const rail = okBody("rail");
    const railHour = rail && rail.topics ? Object.values(rail.topics).reduce((a, t) => a + (num(t && t.calls && t.calls.hour) ?? 0), 0) : null;
    const rows = [
      ["Nightly run", meta && meta.generatedAt ? (nightlyToday ? num(meta.apiCalls) : null) : null, meta && meta.generatedAt ? (nightlyToday ? "attempts including retries, session " + dayOf(meta.sessionDate) : "the last run " + landedSaid(now) + ", in an earlier day of the feed") : "the nightly record was not read"],
      ["Tier 1 (Worker)", own ? own.tier1 : null, own ? (own.tier1 === null ? "the ledger column is not written yet" : "two reads a tick, counted at the tick") : "no ledger day"],
      ["Focus (Worker)", own ? own.focus : null, own ? (own.focus === null ? "the ledger column is not written yet" : "one read a tick") : "no ledger day"],
      ["Tier 2 (Actions)", own ? own.tier2 : null, own ? "logical reads; retries inside the pipeline's client are not counted" : "no ledger day"],
    ];
    const known = rows.filter((r) => num(r[1]) !== null).reduce((a, r) => a + r[1], 0);
    const complete = rows.slice(1).every((r) => num(r[1]) !== null);
    const total = reading && reading.today ? reading.daily : null;
    const elsewhere = !!own && own.current === false;
    const residual = total !== null && complete && !elsewhere ? total - known : null;
    rows.push(["Everything else on the key", residual, residual === null
      ? (total === null ? "the feed's count was not read today" : elsewhere ? "the engines' counts are for the feed day before this one, so the remainder is not worked" : "an engine's count is missing, so the remainder is not worked")
      : "on-demand reads, pre-market news, MCP sessions and probes; valid only inside one feed day" + (residual < 0 ? "; negative means a count above is wrong or the day boundary moved" : "")]);
    return { rows, total, reading, railHour };
  }

  function paintConsumers(now) {
    const host = $("stConsumers");
    const S = state();
    const ops = okBody("ops");
    if (!ops) { unread(host, "The ops view", S.D.ops ? S.D.ops.reason : "no read yet"); return; }
    const { rows, total, reading, railHour } = consumers(ops, now);
    const max = Math.max(1, ...rows.map((r) => num(r[1]) ?? 0));
    const list = h("ul", { class: "lt-bars" }, ...rows.map((r) => h("li", null,
      h("span", { class: "lt-bars-n" }, r[0]),
      h("span", { class: "lt-bars-t", "aria-hidden": "true" }, num(r[1]) === null ? null : h("span", { class: "lt-bars-f", style: { "--w": Math.max(0, r[1]) / max * 100 + "%" } })),
      h("b", null, num(r[1]) === null ? DASH : whole(r[1])))));
    fill(host, list,
      table("Feed calls by consumer", ["Consumer", "Calls today", "Basis"], rows.map((r) => [r[0], num(r[1]) === null ? DASH : whole(r[1]), r[2]]), true),
      h("p", { class: "st-foot" }, (railHour === null ? "The rail's calls in the last hour were not read (" + ((S.D.rail && S.D.rail.reason) || "not read") + "); it" : "The rail made " + whole(railHour) + " calls in the last hour; it") + " keeps no day total, so it is not in the sum. " +
        (total === null ? "The feed's own count was not read, so there is no remainder." : "The feed's count was " + whole(total) + ", read " + trt(reading.at, now, true) + ".")));
  }

  function paintLimits() {
    const host = $("stLimits");
    const ops = okBody("ops");
    if (!ops || !Array.isArray(ops.limits)) { unread(host, "The enforced limits", ops ? "the answer carried none" : (state().D.ops ? state().D.ops.reason : "no read yet")); return; }
    const per = (s) => (s === null ? DASH : s === 60 ? "minute" : s === 86400 ? "day" : s + " s");
    fill(host,
      table("Limits enforced today", ["Limit", "Scope", "Value", "Per", "What happens past it"], ops.limits.map((l) => [l.name, l.scope, l.limit === null ? DASH + " set by the platform" : whole(l.limit), per(l.periodS), l.effect]), true),
      h("p", { class: "st-foot" }, "Not enforced yet: a daily feed line and a daily D1 line. Nothing here sheds work at 80 or 85%; those marks on the meters are the owner's band, not a governor."));
  }

  function paintOutcomes() {
    const host = $("stOutcomes");
    const S = state();
    const r = S.D.opsAi;
    if (!r) { fill(host, h("p", { class: "st-miss" }, "Reading…")); return; }
    if (!r.ok) { unread(host, "The outcome block", r.reason); return; }
    const block = r.body && r.body.ai ? r.body.ai.block : null;
    if (!block) { unread(host, "The outcome block", "the store could not be read"); return; }
    const sum = (o, names) => names.reduce((a, k) => a + (o[k] || 0), 0);
    const rows = Object.entries(block.surfaces || {}).map(([k, v]) => [k, whole(v.calls), whole(v.reached), whole(v.outcomes.clean || 0), whole(v.outcomes.trimmed || 0),
      whole(sum(v.outcomes, ["refused", "unparsable", "overlong", "empty", "length"])), whole(sum(v.outcomes, ["allowance", "capacity", "plan", "unreachable"])),
      whole(sum(v.outcomes, ["budget", "class", "user"])), v.refusalRate === null ? DASH : Math.round(v.refusalRate * 1000) / 10 + "%", span(v.msAvg), span(v.msMax)]);
    const models = Object.entries(block.models || {}).map(([k, v]) => [k, whole(v.calls), whole(v.reached), v.refusalRate === null ? DASH : Math.round(v.refusalRate * 1000) / 10 + "%", span(v.msAvg), span(v.msMax)]);
    const recent = (block.recent || []).slice(0, 50).map((x) => [trt(x.at, Date.now(), true), x.surface, x.model, x.reason, x.culprit || DASH]);
    const heads = ["Surface", "Calls", "Reached", "Clean", "Trimmed", "Wording failures", "Transport", "Not asked", "Refusal rate", "Mean time", "Longest"];
    fill(host,
      rows.length ? table("Model outcomes by surface", heads, rows) : h("p", { class: "st-miss" }, "No model call has been recorded on " + (block.today || "today") + "."),
      models.length ? table("Model outcomes by model", ["Model", "Calls", "Reached", "Refusal rate", "Mean time", "Longest"], models) : null,
      recent.length ? table("The latest refusals", ["Time", "Surface", "Model", "Reason", "Culprit"], recent, true) : null,
      h("p", { class: "st-foot" }, "Reached is a call that got as far as the model. A wording failure is a reply the checks refused; transport is a refusal by the platform; not asked is a call the site's own cap or class turned away. The culprit is the offending token as text."));
  }

  function paintPlan() {
    const host = $("stPlan");
    const ops = okBody("ops");
    if (!ops || !ops.lines) { unread(host, "The plan lines", ops ? "the answer carried none" : (state().D.ops ? state().D.ops.reason : "no read yet")); return; }
    const rows = Object.entries(ops.lines).map(([id, l]) => [id, l.unit, l.cap === null ? DASH : whole(l.cap), l.per, l.plan, l.via, l.source, capFromText(l)]);
    const plan = ops.plan || {};
    fill(host,
      facts([["Workers plan", (plan.workers || DASH) + (plan.workersExplicit ? "" : " (default; no plan is recorded)")], ["Feed plan", (plan.uw || DASH) + (plan.uwExplicit ? "" : " (not recorded; the working line is advisory)")]]),
      h("details", { class: "lt-details" }, h("summary", null, "Every line, with the page it was read from"),
        table("Plan lines", ["Line", "Unit", "Cap", "Per", "Plan", "How it is known", "Source", "Cap from"], rows, true)));
  }

  function mixOf(meta) {
    const v = meta && meta.vendor;
    return v && Array.isArray(v.mix) && v.mix.length ? v.mix.filter((m) => m && typeof m.op === "string" && num(m.n) !== null) : null;
  }

  function paintMix(now) {
    const host = $("stMix");
    const meta = okBody("meta");
    if (!meta) { unread(host, "The nightly record", whyOf("meta")); return; }
    const mix = mixOf(meta);
    if (!mix) { unread(host, "The call mix", meta.generatedAt ? "the last run recorded none: " + (meta.vendor ? "its record predates the mix" : "it made no feed call") : "no run has been published yet"); return; }
    const total = num(meta.vendor.n), rest = restOf(mix, total);
    fill(host,
      table("Nightly calls by operation", ["Operation", "Attempts", "Share", "Not 2xx"], [...mix.map((m) => [m.op, whole(m.n), total ? pctText(m.n / total) : DASH, whole(m.bad)]), ...(rest ? [["Every other operation", whole(rest.n), pctText(rest.n / total), num(meta.vendor.bad) === null ? DASH : whole(rest.bad(meta.vendor.bad))]] : [])], true),
      h("p", { class: "st-foot" }, "The run that " + landedSaid(now) + ", counted per attempt, retries included. The run names its most-called operations and counts the rest together."));
  }

  const OPERATIONS = { "contract-historic": "Contract history", "rr-skew": "Risk reversals", "option-contracts": "Option contracts", "multi-leg": "Multi-leg trades", "ohlc-1d": "Daily bars", "iv-rank": "IV rank", "flow-per-strike": "Flow by strike", "stock-state": "Quotes", "spot-exposures-expiry-strike": "Gamma by strike", "spot-exposures": "Gamma in the session", "oi-change": "Open interest", "max-pain": "Max pain", darkpool: "Off-exchange prints", profile: "Company profile", info: "Company facts", "greek-exposure": "Dealer greeks", "volatility-term-structure": "Term structure", other: "Other reads" };
  const CALLERS = { "Nightly run": "Nightly run", "Tier 1 (Worker)": "Tier 1", "Focus (Worker)": "Focus", "Tier 2 (Actions)": "Tier 2", "Everything else on the key": "Everything else" };
  const SURFACES = { board: "Market brief", neuron: "The Neuron", ask: "Ask", read: "Readings", fall: "Waterfall notes", now: "Live note", night: "Night notes" };
  const LIMITS = { UW_ONDEMAND: ["On demand, all members", "Kept copy"], MEMBER_VENDOR: ["On demand, one member", "Kept copy"], AI_ASK: ["Questions, one member", "Refused"], LAB_WRITE: ["Lab writes, one user", "Sent later"], "Rail feed calls": ["Feed calls, the rail", "That topic slows"], "Tier 2 calls": ["Feed calls, one Tier 2 pass", "Pass ends early"], "Model neurons": ["Model neurons", "Written by rule"], "Model calls": ["Model calls", "Written by rule"], "Model readings": ["Neurons for readings", "Written by rule"], "D1 daily quota": ["Store, a day", "Last good copy"] };
  const PLATFORM = [["d1.read", "Store rows read"], ["d1.write", "Store rows written"], ["do.req", "Rail object requests"], ["cf.req", "Site requests"]];
  const named = (map, key) => map[key] || (kit.panels.titled ? kit.panels.titled(key) : String(key));

  function restOf(mix, total) {
    const n = total === null ? 0 : total - mix.reduce((a, m) => a + num(m.n), 0);
    return n > 0 ? { n, bad: (all) => Math.max(0, all - mix.reduce((a, m) => a + (num(m.bad) || 0), 0)) } : null;
  }

  function pace(stages) {
    const list = (Array.isArray(stages) ? stages : []).filter((s) => s && num(s.ms) > 0);
    let at = 0;
    return list.map((s) => { const ms = num(s.ms), from = at; at += ms; return { id: String(s.id), ms, from, calls: num(s.calls) || 0, rate: (num(s.calls) || 0) / Math.max(1000, ms) * 6e4 }; });
  }

  const steps = (lo, hi) => { const raw = (hi - lo) / 3, p = 10 ** Math.floor(Math.log10(raw)), q = [1, 2, 5, 10].find((k) => k * p >= raw) * p, out = []; for (let v = Math.ceil(lo / q) * q; v <= hi; v += q) out.push(v); return out; };
  const textWide = (text) => text.length * 6.1;

  function drawLoad(el, W, H) {
    const meta = okBody("meta"), ops = okBody("ops"), list = pace(meta && meta.stages), line = ops && ops.lines && ops.lines["uw.min"] ? num(ops.lines["uw.min"].cap) : null;
    if (!list.length) { el.replaceChildren(h("p", { class: "pw-none" }, meta ? "The run recorded no stages." : "The run's record was not read.")); return; }
    const total = list[list.length - 1].from + list[list.length - 1].ms, peak = list.reduce((a, b) => (b.rate > a.rate ? b : a)), l = landing(), end = l && l.at !== null ? l.at : null, start = end === null ? null : end - total;
    const pad = { l: 14, r: 14, t: 22, b: 20 }, top = Math.max(peak.rate, line || 0, 1) * 1.08, X = (t) => pad.l + t / total * (W - pad.l - pad.r), Y = (r) => H - pad.b - r / top * (H - pad.t - pad.b), base = H - pad.b;
    const svg = L.svgIn(el, W, H, "The nightly run's average feed calls a minute, stage by stage. The most is " + whole(peak.rate) + " a minute in " + named({}, peak.id) + ". The table in Details holds every stage.");
    for (const v of steps(0, top)) if (v > 0 && v !== line) { s("path", { class: "lx-hair", d: "M0 " + L.f1(Y(v)) + "H" + W }, svg); s("text", { class: "lx-tx-3", x: W - pad.r, y: L.f1(Y(v) - 4), "text-anchor": "end", text: whole(v) }, svg); }
    let edge = "M" + L.f1(X(0)) + " " + base;
    for (const q of list) edge += "V" + L.f1(Y(q.rate)) + "H" + L.f1(X(q.from + q.ms));
    s("path", { d: edge + "V" + base + "Z", fill: L.fade(svg, "white", 0.2, 0.02, L.nextId("ld")) }, svg);
    s("path", { d: edge + "V" + base, fill: "none", stroke: "var(--label-3)", "stroke-width": 1, "stroke-opacity": 0.55 }, svg);
    for (const q of list) if (q.calls > 0 && X(q.ms) - X(0) > 1.5) L.beam(svg, "M" + L.f1(X(q.from)) + " " + L.f1(Y(q.rate)) + "H" + L.f1(X(q.from + q.ms)), { tone: "white", w: 1.6, k: q.rate / peak.rate, cap: "butt" });
    const bars = list.map((q) => [X(q.from), Y(q.rate), X(q.from + q.ms), base]), put = [], meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], clear = (box) => !put.some((b) => meets(box, b)) && box[2] < W - 6;
    if (line !== null) {
      const y = Y(line), low = bars.filter((b) => b[1] > y + 8 || b[1] < y - 24).sort((a, b) => (b[1] > y) - (a[1] > y) || b[2] - b[0] - (a[2] - a[0]))[0] || [pad.l, y, W, base], text = [whole(line) + " a minute, the working line", whole(line) + " a minute"].find((v) => textWide(v) + 10 < low[2] - low[0]) || whole(line), w = textWide(text), x = low[0] + 6;
      s("path", { class: "lx-ref", d: "M0 " + L.f1(y) + "H" + W, style: "stroke: var(--label-2)" }, svg);
      s("text", { class: "lx-tx-2", x: L.f1(x), y: L.f1(y - 5), text }, svg);
      put.push([x - 4, y - 18, x + w + 4, y + 2]);
    }
    for (const q of list.slice().sort((a, b) => b.calls - a.calls)) {
      const wide = X(q.ms) - X(0), name = named({}, q.id), x = X(q.from) + 6, y = Y(q.rate) + 15, rate = whole(q.rate);
      if (!(q.calls > 0)) continue;
      if (wide >= textWide(name) + 12 && y <= base - 16) {
        const over = line !== null && Y(line) > y - 14 && Y(line) < y + 18 ? Y(line) + 16 : y;
        s("text", { class: "lx-tx-1", x: L.f1(x), y: L.f1(over), text: name }, svg);
        if (over + 14 < base - 2) s("text", { class: "lx-tx-2", x: L.f1(x), y: L.f1(over + 14), text: rate + (wide > textWide(rate + " a minute") + 12 ? " a minute" : "") }, svg);
        put.push([x - 4, over - 12, x + textWide(name) + 4, over + 18]);
        continue;
      }
      const w = textWide(name + " " + rate), a = X(q.from), box = [a - 3, Y(q.rate) - 18, a + w + 3, Y(q.rate) - 3];
      if (wide < 4 || !clear(box) || bars.some((b) => b[1] < Y(q.rate) - 1 && meets(box, b))) continue;
      const t = s("text", { class: "lx-tx-1", x: L.f1(a), y: L.f1(Y(q.rate) - 6) }, svg);
      t.append(name + " ", s("tspan", { class: "lx-tx-2", text: rate }));
      put.push(box);
    }
    const every = everyOf(total, W);
    if (start !== null) for (let t = Math.ceil(start / every) * every; t <= end; t += every) { const x = X(t - start); if (x > 24 && x < W - 24) s("text", { class: "lx-tx-3", x: L.f1(x), y: H - 5, "text-anchor": "middle", text: F.time(t, false) }, svg); }
  }

  function drawDays(el, W, H) {
    const now = Date.now(), ops = okBody("ops"), days = (ops && ops.ledger && Array.isArray(ops.ledger.days) ? ops.ledger.days : []).slice(0, 7).map((d, i) => { const r = i === 0 ? vendorReading(now) : null; return { day: d.day, v: r && r.today ? num(r.daily) : num(d && d.vendor && d.vendor.dailyMax), now: i === 0 }; }).reverse(), has = days.filter((d) => d.v !== null);
    if (!has.length) { el.replaceChildren(h("p", { class: "pw-none" }, "No session has a count of the key.")); return; }
    const top = Math.max(...has.map((d) => d.v)) * 1.06, pad = { t: 24, b: 24 }, base = H - pad.b, X = (i) => 60 + (i + 0.5) / days.length * (W - 74), Y = (v) => base - v / top * (base - pad.t), mid = median(has.filter((d) => !d.now).map((d) => d.v));
    const svg = L.svgIn(el, W, H, "Feed calls on the whole key by the close of each session, oldest first. " + days.map((d) => dayOf(d.day) + " " + (d.v === null ? "not counted" : whole(d.v))).join(", ") + ".");
    s("path", { class: "lx-hair", d: "M0 " + L.f1(base) + "H" + W }, svg);
    if (mid !== null) { s("path", { class: "lx-ref", d: "M0 " + L.f1(Y(mid)) + "H" + W }, svg); s("text", { class: "lx-tx-3", x: 14, y: L.f1(Y(mid) - 5), text: "median" }, svg); }
    days.forEach((d, i) => {
      const x = X(i);
      s("text", { class: d.now ? "lx-tx-1" : "lx-tx-3", x: L.f1(x), y: H - 7, "text-anchor": "middle", text: d.now ? "Today" : dayOf(d.day) }, svg);
      if (d.v === null) { s("text", { class: "lx-tx-3", x: L.f1(x), y: base - 6, "text-anchor": "middle", text: DASH }, svg); return; }
      L.beam(svg, "M" + L.f1(x) + " " + base + "V" + L.f1(Y(d.v)), { tone: "white", w: d.now ? 2.4 : 1.6, k: d.now ? 1 : 0.35 });
      L.point(svg, x, Y(d.v), { tone: "white", r: d.now ? 3 : 2, k: d.now ? 1 : 0.5 });
      s("text", { class: d.now ? "lx-tx-1" : "lx-tx-2", x: L.f1(x), y: L.f1(Y(d.v) - 10), "text-anchor": "middle", text: whole(d.v) }, svg);
    });
  }

  const listOf = (id, label, cols, more) => {
    const el = $(id);
    if (!el) return null;
    const foot = $(id + "More");
    let all = [];
    const t = T.table(el, { label, key: (r) => r.id, cols, fill: [24, 28], count: (n) => el.style.setProperty("--n", String(n)), fit() { const seen = new Set(t.painted.map((r) => r.id)), n = all.filter((r) => r.band === undefined && !seen.has(r.id)).length; if (!foot) return; foot.hidden = n === 0; if (n) foot.textContent = "+" + n + " " + more + (n === 1 ? "" : "s"); } });
    return { set(rows) { all = rows; t.set(rows); }, clear() { all = []; t.set([]); } };
  };
  const lead = (o) => ({ k: "nm", l: true, lead: true, min: 108, w: "minmax(108px, 1.1fr)", p: 0, f(n, r) { T.put(n, r.name); T.why(n, r.why || null); }, ...o });
  const callers = listOf("cCallers", "Feed calls today by caller", () => [lead({ t: "Today, by caller" }), T.cell.bar((r) => ({ v: r.share, text: r.n === null ? null : whole(r.n), why: r.why }), { k: "n", t: "Calls", min: 104, w: "minmax(104px, 1fr)", p: 0, room: 52 })], "stage");
  const mixed = listOf("cOps", "The night's feed calls by operation", () => [lead({ t: "The night, by operation" }), T.cell.bar((r) => ({ v: r.share, text: whole(r.n) }), { k: "n", t: "Calls", min: 104, w: "minmax(104px, 1fr)", p: 0, room: 52 }), T.cell.text((r) => (r.code !== undefined ? r.code : r.bad === null ? null : whole(r.bad)), { k: "bd", t: "Refused", min: 46, p: 1, said: "Attempts that did not come back with an answer" })], "operation");
  const spoken = listOf("cSurf", "Model calls today by surface", () => [lead({ t: "Written today" }), T.cell.bar((r) => ({ v: r.share, text: whole(r.n) }), { k: "n", t: "Calls", min: 84, w: "minmax(84px, 1fr)", p: 0, room: 36 }), T.cell.text((r) => r.mean, { k: "mn", t: "Typical", min: 48, p: 0 }), T.cell.text((r) => r.long, { k: "lg", t: "Longest", min: 48, p: 2 }), T.cell.text((r) => r.bad, { k: "bd", t: "Refused", min: 46, p: 1, said: "Replies the wording checks turned away" })], "surface");
  const limits = listOf("cLimits", "Every limit the site keeps or pays by", () => [lead({ t: "Limit", w: "minmax(150px, 1.5fr)", min: 150 }), T.cell.text((r) => r.cap, { k: "cp", t: "Allowed", min: 92, w: "minmax(92px, 1fr)", p: 0, why: (r) => r.why || null }), T.cell.text((r) => r.past, { k: "ps", t: "Past it", min: 96, w: "minmax(96px, 0.9fr)", p: 1 })], "limit");

  const quietPane = (id, on) => { const el = $(id); if (el) el.toggleAttribute("data-none", on); };

  function sumVendor(now) {
    const host = $("cVendor"), ops = okBody("ops");
    quietPane("cVendorCard", !ops);
    if (!ops) { unread(host, "The ops view", state().D.ops ? state().D.ops.reason : "no read yet"); callers.clear(); mixed.clear(); $("cVendorMeta").textContent = ""; return; }
    const line = (ops.lines || {})["uw.day"], reading = vendorReading(now), today = reading && reading.today ? num(reading.daily) : null, cap = line ? num(line.cap) : null, share = pct(today, cap);
    const past = (ops.ledger && Array.isArray(ops.ledger.days) ? ops.ledger.days.slice(1) : []).map((d) => num(d && d.vendor && d.vendor.dailyMax)).filter((v) => v !== null), rail = okBody("rail"), calls = rail && rail.calls ? rail.calls : null, counted = Boolean(calls && num(calls.minuteTotal) !== null && num(calls.perMinute) !== null);
    const fact = (v, word, title) => h("span", { class: "lx-pair", title: title || null }, h("b", null, v), " " + word);
    fill(host, h("p", { class: "lx-lead sw-lead" }, L.fig(today === null ? DASH : whole(today), { size: "l" }), h("span", { class: "lx-lead-k" }, today === null ? (reading ? "last counted " + trt(reading.at, now) + ", in an earlier day of the feed" : "no engine has read the feed's counter yet") : "calls today, " + pctText(share) + " of the day's " + (cap === null ? DASH : whole(cap))),
      h("span", { class: "lx-lead-r sw-facts" }, past.length ? fact(whole(median(past)), "median session", "The median of the counter at the close over the " + past.length + " sessions before") : null, fact(counted ? whole(calls.minuteTotal) + " of " + whole(calls.perMinute) : DASH, "rail, this minute", counted ? null : rail ? "The rail sent no call count" : "The rail was not read: " + whyOf("rail")))));
    $("cVendorMeta").textContent = "the whole key" + (reading && today !== null ? ", read " + trt(reading.at, now) : "");
    const split = consumers(ops, now), rows = split.rows.filter((r) => r[0] !== "Nightly run" || num(r[1]) !== null), top = Math.max(1, ...rows.map((r) => num(r[1]) || 0));
    const meta = okBody("meta"), run = pace(meta && meta.stages).filter((q) => q.calls > 0).sort((a, b) => b.calls - a.calls), longest = Math.max(1, ...run.map((q) => q.calls));
    callers.set([...rows.map((r) => ({ id: r[0], name: CALLERS[r[0]] || r[0], n: num(r[1]), share: num(r[1]) === null ? null : Math.max(0, r[1]) / top, why: r[2] })), ...(run.length ? [{ id: "~night", band: "The night, by stage" }, ...run.map((q) => ({ id: "s:" + q.id, name: named({}, q.id), n: q.calls, share: q.calls / longest, why: "At " + whole(q.rate) + " a minute for " + span(q.ms) }))] : [])]);
    const mix = mixOf(meta) || [], all = meta && meta.vendor ? num(meta.vendor.n) : null, rest = restOf(mix, all), lost = meta && meta.vendor && Array.isArray(meta.vendor.fails) ? meta.vendor.fails.filter((f) => f && num(f.bad) > 0) : [], worst = Math.max(1, ...lost.map((f) => num(f.bad))), most = Math.max(1, ...mix.map((m) => num(m.n)), rest ? rest.n : 0), bad = meta && meta.vendor ? num(meta.vendor.bad) : null;
    mixed.set([...mix.map((m) => ({ id: m.op, name: named(OPERATIONS, m.op), n: num(m.n), share: num(m.n) / most, bad: num(m.bad) })), ...(rest ? [{ id: "~", name: "Every other", n: rest.n, share: rest.n / most, bad: bad === null ? null : rest.bad(bad) }] : []), ...(lost.length ? [{ id: "~lost", band: "Not answered", note: "with the feed's code" }, ...lost.map((f) => ({ id: "f:" + f.op, name: named(OPERATIONS, f.op), n: num(f.bad), share: num(f.bad) / worst, code: Object.keys(f.codes || {}).join(" ") || null, why: whole(f.bad) + " of " + whole(f.n) + " calls" }))] : [])]);
    const drawn = [meta && meta.generatedAt, JSON.stringify(landing()), ops.lines && ops.lines["uw.min"] ? ops.lines["uw.min"].cap : null].join("|");
    if (plot && plotted !== drawn) { plotted = drawn; plot.set(drawLoad); }
    const by = JSON.stringify([today, (ops.ledger && ops.ledger.days || []).map((d) => d && d.vendor && d.vendor.dailyMax)]);
    if (days && daily !== by) { daily = by; days.set(drawDays); }
  }

  function gaugeRow(id, name, used, cap, o) {
    const known = num(used) !== null, share = pct(used, cap), host = h("div", { class: "lx-plot sw-rule" }), key = [used, cap, JSON.stringify(o.refs || [])].join("|");
    const row = h("div", { class: "sw-gauge", id }, h("p", { class: "lx-lead" }, L.fig(known ? whole(used) : DASH, { size: "m" }), h("span", { class: "lx-lead-k" }, known ? name : name + ": " + o.unread), h("span", { class: "lx-lead-r" }, "of ", h("b", null, cap === null || cap === undefined ? DASH : whole(cap)), known ? ", " + pctText(share) : "")), host);
    return { row, key, draw() { if (num(cap) > 0) L.rule(host, { lo: 0, hi: num(cap), v: known ? num(used) : null, from: 0, tone: share !== null && share >= 1 ? "down" : share !== null && share >= BAND.low ? "amber" : "white", k: 0.4 + 0.6 * Math.min(1, share || 0), refs: o.refs || [], ends: ["0", whole(cap)], label: name + ": " + (known ? whole(used) + " of " + whole(cap) : "not known") }); } };
  }

  let gauged = "";
  function sumAi() {
    const host = $("cAi"), cap = capOf(), aiBody = okBody("ai"), ops = okBody("ops"), spend = aiBody && aiBody.spend ? aiBody.spend : ops && ops.ai ? ops.ai.spend : null;
    quietPane("cAiCard", !spend);
    if (!spend) { gauged = ""; unread(host, "The model day", state().D.ai && !state().D.ai.ok ? state().D.ai.reason : "no read yet"); spoken.clear(); $("cAiMeta").textContent = ""; return; }
    const neurons = num(spend.neurons), over = neurons === null ? null : Math.max(0, neurons - (cap ? cap.allowanceNeurons : 10000)), block = okBody("opsAi") && okBody("opsAi").ai ? okBody("opsAi").ai.block : null;
    $("cAiMeta").textContent = dayOf(spend.day) + ", turns over at 03:00 TRT";
    const rows = [gaugeRow("cNeurons", "neurons today", neurons, cap ? cap.neurons : null, { unread: "a model has no rate, so the total is not worked", refs: cap ? [{ v: cap.allowanceNeurons, text: "billed from " + whole(cap.allowanceNeurons) }, { v: cap.readsStopAt, text: "readings stop at " + whole(cap.readsStopAt) }] : [] }), gaugeRow("cCalls", "calls today", spend.calls, cap ? cap.calls : null, { unread: "not read" })], key = rows.map((r) => r.key).join("/") + "/" + over;
    if (key !== gauged || !host.querySelector(".sw-gauge")) {
      gauged = key;
      host.replaceChildren(...rows.map((r) => r.row), ...(over > 0 ? [h("p", { class: "st-line" }, whole(over) + " neurons past the free allowance, about " + usd((over / 1000) * FREE_NEURONS_USD_PER_1000) + " today.")] : []));
      for (const r of rows) r.draw();
    }
    const said = block && block.surfaces ? Object.entries(block.surfaces).filter(([, v]) => num(v.calls) > 0).sort((a, b) => b[1].calls - a[1].calls) : [], most = Math.max(1, ...said.map(([, v]) => v.calls));
    spoken.set(said.map(([k, v]) => ({ id: k, name: named(SURFACES, k), n: v.calls, share: v.calls / most, mean: span(v.msAvg), long: span(v.msMax), bad: v.refusalRate === null || v.refusalRate === undefined ? null : whole(Math.round(v.calls * v.refusalRate)) })));
    $("cSurfNone").hidden = said.length > 0;
    $("cSurfNone").textContent = block ? "No model call is recorded today." : "The model's calls were not read: " + (state().D.opsAi ? state().D.opsAi.reason || "the store could not be read" : "no read yet") + ".";
  }

  function sumLimits() {
    const host = $("cLimitsNone"), ops = okBody("ops"), had = ops && Array.isArray(ops.limits);
    quietPane("cLimitsCard", !had);
    host.hidden = Boolean(had);
    if (!had) { unread(host, "The enforced limits", ops ? "the answer carried none" : (state().D.ops ? state().D.ops.reason : "no read yet")); limits.clear(); return; }
    const per = (x) => (x === null ? " a pass" : x === 60 ? " a minute" : x === 86400 ? " a day" : " in " + x + " s"), lines = ops.lines || {};
    const kept = ops.limits.map((l) => { const [name, past] = LIMITS[l.name] || [named({}, l.name), DASH]; return { id: l.name, name, cap: l.limit === null ? "Set by the platform" : whole(l.limit) + per(l.periodS), past, why: l.effect }; });
    const paid = PLATFORM.filter(([id]) => lines[id]).map(([id, name]) => ({ id, name, cap: lines[id].cap === null ? null : F.num(lines[id].cap, 0) + " a " + lines[id].per, past: lines[id].over ? "Billed" : "Refused", why: "The platform does not report what is used to the site" }));
    limits.set([{ id: "b1", band: "Kept by the site" }, ...kept, ...(paid.length ? [{ id: "b2", band: "Included in the plan", note: "use is on the platform's own dashboard" }, ...paid] : [])]);
  }

  function told(now) {
    const ops = okBody("ops"), reading = ops ? vendorReading(now) : null, cap = capOf(), spend = okBody("ai") && okBody("ai").spend ? okBody("ai").spend : ops && ops.ai ? ops.ai.spend : null, line = ops && ops.lines ? ops.lines["uw.day"] : null;
    if (!ops) return null;
    const first = reading && reading.today ? [[whole(reading.daily), 1], [" feed calls today, "], [pctText(pct(reading.daily, line ? line.cap : null)), 1], [" of the day's line"]] : [["The feed's calls were not counted today"]];
    return [...first, ...(spend && num(spend.neurons) !== null && cap ? [["; "], [whole(spend.neurons), 1], [" of " + whole(cap.neurons) + " neurons spent"]] : []), ["."]];
  }

  let plotted = "", daily = "";
  const plot = $("cLoad") ? L.stage($("cLoad"), drawLoad) : null, days = $("cDays") ? L.stage($("cDays"), drawDays) : null;

  function capacity(now) {
    paintAi(state().D.ai, now);
    sumVendor(now);
    sumAi();
    sumLimits();
    paintMeters(now);
    paintConsumers(now);
    paintMix(now);
    paintLimits();
    paintOutcomes();
    paintPlan();
    for (const [id, key] of [["stMeters", "ops"], ["stConsumers", "ops"], ["stMix", "meta"], ["stLimits", "ops"], ["stOutcomes", "opsAi"], ["stPlan", "ops"], ["stAi", "ai"]]) {
      const el = $(id + "Asof");
      const r = state().D[key];
      if (el) el.textContent = r && r.finished ? "read " + clockSec(r.finished) : "";
    }
  }

  kit.attach({ capacity, capacityTold: told });
})();
