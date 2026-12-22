(() => {
  "use strict";

  const NEEDS = 120;
  const WHY = Object.freeze({ SHOWN: 7, PHONE: 5, MOST: 0.5, OFFSET: 0.5, CADENCE_MS: 15 * 60 * 1000, SLACK_MS: 60 * 1000, LATE_MS: 45 * 60 * 1000, AGAIN_MS: 5 * 60 * 1000, RETRY_MS: 60 * 1000, REPORT_DAYS: 5 });
  const fin = (v) => typeof v === "number" && Number.isFinite(v);
  const SHORT = Object.freeze({
    semiconductors: "chips", technology: "tech", "financial services": "finance", "consumer cyclical": "consumer", "consumer defensive": "staples", "communication services": "media", healthcare: "health",
    industrials: "industry", "basic materials": "materials", "drug manufacturers": "drugs", "aerospace & defense": "defense", biotechnology: "biotech", "internet content & information": "internet",
    "medical devices": "devices", "oil & gas integrated": "oil & gas", "real estate": "property", "software": "software", "computer hardware": "hardware",
  });
  const soft = (label) => (typeof label !== "string" || !label ? null : /[A-Z]{2}/.test(label) ? label : label.toLowerCase());
  const nameOf = (s, id, short) => {
    const label = soft(s.label);
    if (id === "market") return "the market";
    if (id === "group") return !label ? "its group" : short ? SHORT[label] || label : label;
    if (id === "rest") return "beyond the market";
    return s.named ? s.named.toLowerCase() + " itself" : "its own";
  };

  function wordings(s) {
    const ps = s.parts.slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), all = ps.reduce((a, p) => a + Math.abs(p.v), 0), top = ps[0], next = ps[1];
    if (!(all > 0)) return ["no move to split", "no move"];
    if (s.parts.every((p) => p.sure === false)) return ["no part decided", "undecided"];
    if (top.sure === false) return ["largest part undecided", "undecided"];
    const along = ps.filter((p) => p.v * s.move > 0), offset = Boolean(next) && top.v * next.v < 0 && Math.abs(s.move) < WHY.OFFSET * Math.abs(top.v), most = !offset && (Math.abs(top.v) >= WHY.MOST * all || along.length < 2), lead = offset || most ? top : along[0];
    if (s.reacted && (lead.id === "own" || lead.id === "rest")) return [...(most ? ["mostly its own, after its report"] : []), "its own, after its report", "after its report", "its report"];
    const say = (id) => [nameOf(s, id, false), nameOf(s, id, true)], bare = (t) => t.replace(/^(the|its) /, ""), out = [], sure = along.filter((p) => p.sure !== false);
    if (offset) for (const k of [0, 1]) out.push(say(top.id)[k] + " against " + say(next.id)[k], bare(say(top.id)[k]) + " against " + bare(say(next.id)[k]), bare(say(top.id)[1]) + " vs " + bare(say(next.id)[1]));
    else if (most) for (const k of [0, 1]) out.push((top.id === "rest" ? "" : "mostly ") + say(top.id)[k]);
    else if (!sure.length) return ["what moved it is undecided", "undecided"];
    else if (along[0].sure === false || along[1].sure === false) return [0, 1].map((k) => "partly " + say(sure[0].id)[k]).concat(say(sure[0].id)[1]).sort((a, b) => b.length - a.length);
    else for (const k of [0, 1]) out.push(say(lead.id)[k] + " and " + say(along[1].id)[k], bare(say(lead.id)[k]) + " and " + bare(say(along[1].id)[k]));
    out.push(say(lead.id)[1]);
    return [...new Set(out)].sort((a, b) => b.length - a.length);
  }

  function waterfall(parts) {
    let at = 0;
    const steps = parts.map((p) => { const from = at; at += p.v; return [from, at, p.span || 0]; }), all = [0, ...steps.flatMap(([a, b, e]) => [a, b, b - e, b + e])], lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
    const place = (v) => (v - lo) / span;
    return { zero: place(0), steps: steps.map(([a, b, e]) => ({ a: place(Math.min(a, b)), b: place(Math.max(a, b)), end: place(b), lo: place(b - e), hi: place(b + e) })), total: { a: place(Math.min(0, at)), b: place(Math.max(0, at)) } };
  }

  const bp = (F, v, sign) => F.pct(v / 1e4, 2, sign !== false);
  const made = (s, F) => s.parts.map((p) => (p.id === "market" ? "Beta " + F.px(s.beta, 2) + " \u00d7 " + s.fund + " " + bp(F, s.market)
    : p.id === "group" ? F.px(s.loading, 2) + " \u00d7 the others\u2019 " + bp(F, s.mean) + " beyond the market"
      : !fin(s.times) ? null : F.px(Math.abs(s.times), 1) + " \u00d7 its usual day alone, " + F.pct(s.typical, 2)));

  function told(s, ticker, F) {
    const out = [], label = soft(s.label);
    if (s.missing === "few") out.push((s.priced ? "Only " + s.priced + " of its " + s.of : "None of its") + " " + (s.by === "group" ? "group" : label || "group") + " names " + (s.live ? (s.priced > 1 ? "are" : "is") + " priced now." : "closed on this day."));
    if (s.missing === null && !s.by && !s.named) out.push(ticker + " follows no group closely enough to split further.");
    if (s.by === "industry" || s.by === "sector") out.push("In no group, so " + (s.by === "industry" ? "its line of business" : "its sector") + " stands in.");
    if (s.unpriced) out.push("No price for " + F.day(s.unpriced) + ", so this is " + F.day(s.day) + ".");
    return out;
  }

  const LACK = Object.freeze({
    market: (t) => t + " is the market here: every other name is split against it.", absent: () => "Not in tonight\u2019s relations.", short: () => "Its split needs 120 sessions on record.", thin: () => "Tonight\u2019s split has too few sessions.",
    unreadable: () => "Tonight\u2019s relations could not be read.", pending: () => "The split appears after the next nightly run.", unsplit: () => "The split appears after the next nightly run.", unpriced: () => "No close for this session, so nothing to split.", failed: () => "The split could not be read.",
  });
  function lackOf(body, sessions) {
    if (!body) return "failed";
    if (body.split) return body.split.status === "ok" ? null : "unpriced";
    if (body.status === "ok") return "unsplit";
    return body.status === "absent" && fin(sessions) && sessions <= NEEDS ? "short" : Object.hasOwn(LACK, body.status) ? body.status : "failed";
  }

  function priced(report, F) {
    if (!report || (!report.when && report.move === null)) return null;
    const move = report.move === null ? null : "ptions priced \u00b1" + F.pct(report.move, 1) + ".";
    return report.when ? "Reported " + report.when + (move ? "; o" + move : ".") : "O" + move;
  }

  function due(s, now, open) {
    if (!open) return null;
    if (!s || !s.live) return WHY.AGAIN_MS;
    const at = Date.parse(s.readAt);
    return Number.isFinite(at) ? Math.max(WHY.RETRY_MS, at + WHY.CADENCE_MS + WHY.SLACK_MS - now) : WHY.AGAIN_MS;
  }

  const daysOn = (d, day) => (Date.parse(day) - Date.parse(d)) / 864e5;
  function nearReport(s, cardX) {
    const E = cardX && cardX.earnings;
    if (s.reacted || !cardX) return true;
    return [E && E.next && E.next.d, ...(E && Array.isArray(E.events) ? E.events.map((e) => (Array.isArray(e) ? e[0] : null)) : [])].some((d) => typeof d === "string" && daysOn(d, s.day) >= 0 && daysOn(d, s.day) <= WHY.REPORT_DAYS);
  }
  const beyondOne = (cell) => Boolean(cell) && !cell.was && Array.isArray(cell.jaws) && fin(cell.v) && Math.abs(cell.v) > cell.jaws[1];

  function lines(s, o) {
    const words = wordings(s), late = s.live && o.open && o.now - Date.parse(s.readAt) > WHY.CADENCE_MS + WHY.SLACK_MS, day = s.day === o.day ? null : o.short(s.day);
    const dated = day || (late ? o.clock(s.readAt) : null);
    if (dated) return words.map((w) => dated + ": " + w).concat(dated);
    return s.live ? words.map((w) => w + " \u00b7 " + o.clock(s.readAt)).concat(words) : words;
  }

  function standOf(facts) {
    const at = (k) => { const f = (facts || []).find((x) => Array.isArray(x) && x[0] === k); return f && f[1] ? String(f[1]) : null; }, year = at("Against the year"), one = at("Implied day");
    return [year ? "In its year, " + year + "." : null, one ? "One implied day is " + one + "." : null].filter(Boolean).join(" ") || null;
  }

  if (typeof document === "undefined") {
    globalThis.__WhyTest = Object.freeze({ WHY, wordings, waterfall, made, told, soft, nameOf, lackOf, priced, due, lines, standOf, nearReport, beyondOne, LACK });
    return;
  }

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, s: svgEl, F, tone, DASH } = UI;
  const holder = document.querySelector('i[data-defer="why"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  const styled = new Promise((done) => {
    if (!href || document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) { done(true); return; }
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(true), onerror: () => done(false) }));
  });
  const READS = new Map();
  const getJSON = (path) => fetch(path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => { if (!r.ok) throw new Error("status " + r.status); return r.json(); });
  function relations(ticker, again) {
    if (again || !READS.has(ticker)) READS.set(ticker, getJSON("/api/flows/relations?t=" + encodeURIComponent(ticker)).catch((e) => { READS.delete(ticker); throw e; }));
    return READS.get(ticker);
  }

  const wide = matchMedia("(min-width: 768px)");
  const pct = (v, sign) => bp(F, v, sign);

  function panel(s, ticker, ctx) {
    const fall = waterfall(s.parts), how = made(s, F), after = !s.reacted ? "" : ctx.report ? ", after the report of " + F.day(ctx.report.d) : ", after its report", own = (s.named ? s.named + " itself" : "Its own") + after, label = s.label || (s.by ? "Its group" : null);
    const name = (id) => (id === "market" ? "The market" : id === "group" ? label : id === "own" ? own : "Beyond the market" + after);
    const row = (p, i) => h("div", { class: "wy-row", "data-part": p.id }, h("dt", null, name(p.id)), h("dd", { class: "wy-fig" }, h("b", { "data-tone": p.sure === false ? null : tone(p.v) }, pct(p.v)), p.span === null ? null : h("span", null, "\u00b1 " + F.px(p.span / 100, 2))),
      h("dd", { class: "wy-track", "aria-hidden": "true", style: { "--z": String(fall.zero) } }, h("i", { "data-tone": tone(p.v), "data-sure": p.sure === false ? "0" : "1", style: { "--a": String(fall.steps[i].a), "--b": String(fall.steps[i].b) } }), p.span === null ? null : h("u", { style: { "--a": String(fall.steps[i].lo), "--b": String(fall.steps[i].hi) } })),
      ...((lines) => (lines.length ? [h("dd", { class: "wy-how" }, ...lines.flatMap((t, i) => (i ? [" ", h("span", null, t)] : [h("span", null, t)])))] : []))([p.id === "own" || p.id === "rest" ? priced(ctx.report, F) : null, how[i]].filter(Boolean)));
    const list = h("dl", { class: "wy-fall" }, s.parts.map(row), h("div", { class: "wy-row is-total" }, h("dt", null, ticker), h("dd", { class: "wy-fig" }, h("b", { "data-tone": tone(s.move) }, pct(s.move)), ctx.size ? h("span", null, ctx.size) : null),
      h("dd", { class: "wy-track", "aria-hidden": "true", style: { "--z": String(fall.zero) } }, h("i", { "data-tone": tone(s.move), "data-sure": "1", style: { "--a": String(fall.total.a), "--b": String(fall.total.b) } }))));
    const open = s.parts.some((p) => p.sure === false), says = told(s, ticker, F), late = s.live && ctx.open && Date.now() - Date.parse(s.readAt) > WHY.LATE_MS;
    if (ctx.stand) says.unshift(ctx.stand);
    if (late) says.unshift("No newer prices since " + F.time(s.readAt) + ".");
    const left = h("section", { class: "wy-c" }, list, open ? h("p", { class: "wy-key" }, h("i", { "aria-hidden": "true" }), "Hollow: the range holds zero, so the sign is not decided.") : null, says.length ? h("p", { class: "wy-say" }, says.join(" ")) : null);

    const usual = [["market", "the market", s.share.market], ["group", soft(label), s.share.group], ["own", s.named ? s.named.toLowerCase() : "its own", s.share.own]].filter((x) => x[0] !== "group" || s.by);
    const usually = h("div", { class: "wy-usual" }, h("h4", null, "What usually moves it"), h("span", { class: "wy-share", "aria-hidden": "true" }, usual.map((x) => h("i", { "data-part": x[0], style: { "--v": String(Math.max(0, x[2])) } }))),
      h("ul", null, usual.map((x) => h("li", null, h("i", { "data-part": x[0], "aria-hidden": "true" }), h("b", null, x[2] > 0 ? F.pct(x[2] / 100, 0) : "<1%"), " ", x[1]))));

    const mates = s.members.slice().sort((a, b) => Math.abs(b.beyond) - Math.abs(a.beyond) || (a.t < b.t ? -1 : 1)), most = wide.matches ? WHY.SHOWN : WHY.PHONE, top = Math.max(1, ...mates.map((m) => Math.abs(m.beyond)));
    const right = mates.length ? h("section", { class: "wy-c" }, h("header", { class: "wy-h" }, h("h4", null, label || "Its group"), h("span", null, s.priced + " of " + s.of + " others")),
      h("table", { class: "wy-tb" }, h("caption", { class: "visually-hidden" }, "The others in " + (soft(label) || "its group")), h("thead", null, h("tr", null, h("th", { scope: "col" }, "Name"), h("th", { scope: "col" }, "Day"), h("th", { scope: "col" }, "Beyond the market"))),
        h("tbody", null, mates.slice(0, most).map((m) => h("tr", null, h("th", { scope: "row" }, h("a", { href: "/flows/ticker/?t=" + encodeURIComponent(m.t) }, m.t)), h("td", null, pct(m.move)),
          h("td", null, h("span", { class: "wy-side", "aria-hidden": "true" }, h("i", { "data-tone": tone(m.beyond), style: { "--v": String(m.beyond / top) } })), h("b", { "data-tone": tone(m.beyond) }, pct(m.beyond))))))),
      mates.length > most ? h("p", { class: "wy-key" }, "The largest; " + (mates.length - most) + " more are in the mean.") : null,
      s.left.length ? h("p", { class: "wy-say" }, "Left out, on a report day: " + s.left.slice(0, 3).map((m) => m.t + " " + pct(m.move)).join(", ") + (s.left.length > 3 ? " and " + (s.left.length - 3) + " more" : "") + ".") : null) : null;

    (right || left).append(usually);
    const go = h("p", { class: "wy-go" }, h("a", { href: "/flows/moves/#view=own" }, "Every name on its own"), h("a", { href: "/flows/market/#view=relations" }, "All groups"), ctx.days ? h("button", { type: "button", onclick: () => { UI.closeInfo(); ctx.days(); } }, "Days like this") : null);
    return h("div", { class: "wy-pop", "data-one": right ? null : "1" }, left, right, go);
  }

  function reportOf(cardX, s) {
    if (!s.reacted) return null;
    const E = cardX && cardX.earnings, evs = E && Array.isArray(E.events) ? E.events : [], next = E && E.next && E.next.d <= s.day ? E.next : null, past = evs.filter((e) => Array.isArray(e) && e[0] <= s.day).sort((a, b) => (a[0] < b[0] ? 1 : -1))[0];
    if (!next && !past) return null;
    const row = next && (!past || next.d > past[0]) ? { d: next.d, when: next.when, move: null } : { d: past[0], when: past[1], move: fin(past[2]) && past[2] > 0 ? past[2] : null };
    if (daysOn(row.d, s.day) > WHY.REPORT_DAYS) return null;
    return { d: row.d, when: /post|amc/i.test(String(row.when)) ? "after the close" : /pre|bmo/i.test(String(row.when)) ? "before the open" : null, move: row.move };
  }

  function mount(raw) {
    const ticker = raw.card.ticker, api = { dead: false, body: null, state: null, lack: null, ticker };
    let timer = null, asked = 0, failed = false;
    const market = () => UI.freshness.market();
    const isOpen = () => { const m = market(); return Boolean(m.open); };
    const judge = raw.card.judge, heard = raw.tells ? UI.defer("story").then(() => window.FlowsUI.story.styled) : null;
    const cellDay = () => { const n = raw.card.lite ? null : window.FlowsUI.luxName && window.FlowsUI.luxName.now ? window.FlowsUI.luxName.now(raw.card) : null; return n ? n.session : raw.card.sessionDate; };

    function headline(node, s, cell) {
      const put = () => {
        const line = window.FlowsUI.story.beside(judge, { session: s.day, past: s.day === cellDay() && beyondOne(cell), report: nearReport(s, raw.cardX()), href: "#m-news" }), fall = node.querySelector(".wy-fall"), key = fall.nextElementSibling;
        if (!line) return;
        if (line.matches("a")) line.addEventListener("click", () => { UI.closeInfo(); if (location.hash === line.hash) dispatchEvent(new HashChangeEvent("hashchange")); });
        (key && key.matches(".wy-key") ? key : fall).after(line);
      };
      if (heard && window.FlowsUI.story) put(); else if (heard) heard.then(put, () => {});
      return node;
    }

    function paint() {
      const L = window.FlowsUI.luxName;
      if (api.dead || !L || !L.split) return;
      const s = api.body && api.body.split && api.body.split.status === "ok" ? api.body.split : null, lack = s ? null : lackOf(api.body, raw.sessions);
      api.state = s;
      api.lack = lack;
      const top = s ? Math.max(1, ...s.parts.map((p) => Math.abs(p.v))) : 1;
      L.split(ticker, s ? {
        marks: s.parts.map((p) => ({ v: p.v / top, sure: p.sure !== false, tone: tone(p.v) })),
        lines: lines(s, { now: Date.now(), open: isOpen(), day: cellDay(), clock: (t) => F.time(t, false), short: (d) => F.day(d) }),
        say: "Why " + ticker + " moved " + pct(s.move) + " on " + F.day(s.day) + (s.live ? " at " + F.time(s.readAt) : "") + ": " + s.parts.map((p) => nameOf(s, p.id, false) + " " + pct(p.v)).join(", "),
        info: (cell) => ({ title: "Why " + ticker + " moved", asOf: F.day(s.day) + (s.live ? ", " + F.time(s.readAt) : ", at the close"), node: headline(panel(s, ticker, { open: isOpen(), report: reportOf(raw.cardX(), s), days: raw.days || null, size: s.day === cellDay() && cell && !cell.was && /implied days/.test(cell.note) ? cell.note : null, stand: s.day === cellDay() && cell && !cell.was ? standOf(cell.facts) : null }), s, cell) }),
      } : { note: LACK[lack](ticker), retry: lack === "failed" ? () => load(true) : null });
    }

    function plan() {
      clearTimeout(timer);
      if (api.dead || document.hidden) return;
      const wait = failed ? WHY.RETRY_MS : due(api.state, Date.now(), isOpen());
      if (wait !== null && (failed || !api.lack || api.lack === "unpriced")) timer = setTimeout(() => load(true), wait);
    }

    function load(again) {
      asked = Date.now();
      return relations(ticker, again).then((body) => { if (api.dead) return; failed = false; api.body = body; paint(); plan(); }, () => { if (api.dead) return; failed = true; paint(); plan(); });
    }

    const back = () => { if (api.dead) return; if (document.hidden) { clearTimeout(timer); return; } const wait = due(api.state, Date.now(), isOpen()); if (failed || (wait !== null && Date.now() - asked >= Math.min(wait, WHY.AGAIN_MS) && (!api.state || !api.state.live || Date.now() - Date.parse(api.state.readAt) > WHY.CADENCE_MS + WHY.SLACK_MS))) load(true); else { paint(); plan(); } };
    api.update = paint;
    api.stop = () => { api.dead = true; clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
    document.addEventListener("visibilitychange", back);
    styled.then((ok) => { if (ok && !api.dead) load(false); });
    return api;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { tickerWhy: Object.freeze({ mount, relations, panel, ready: styled, wordings, waterfall, lackOf, due, lines, svg: svgEl, DASH }) }));
})();
