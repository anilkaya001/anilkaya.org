(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI) return;
  const { h, s, F, DASH } = UI;

  const WHY = {
    unread: "not read yet",
    shed: "left out of tonight's record to keep it within its size",
    empty: "the feed lists none for this name",
    failed: "the feed's answer could not be read",
    none: "not stated by the feed",
    price: "no last price is held",
    short: "fewer than four quarters are held",
    year: "no period a year earlier is held",
    rated: "no rating in the last 90 days",
  };
  const COPY = {
    pending: "The companion record for this name is not published yet.",
    fund: "Funds and indexes file no company statements, so there is nothing to draw.",
    absent: "No company filings are stored for this name.",
    lead: "Company filings, analysts' actions and holders as the feed reports them. Nothing here is modelled.",
    basis: "P/E, PEG, beta, the target and the 52-week range are the feed's own figures; it does not state their basis.",
    derived: "Margins are a period's profit over its revenue. Free cash flow is operating cash flow less capital spending.",
  };
  const SERIES = [["rev", "Revenue"], ["gp", "Gross profit"], ["oi", "Operating income"], ["ni", "Net income"], ["ebitda", "EBITDA"]];
  const MARGINS = [["gp", "Gross"], ["oi", "Operating"], ["ni", "Net"]];
  const GROUPS = { product: "by product", locations: "by region", segments: "by segment", revenue: "by line", rewards: "by reward", memberships: "by membership" };
  const READ = [["profile", "Profile"], ["financials", "Statements"], ["breakdown", "Segments"], ["analysts", "Analysts"], ["ownership", "Holders"]];
  const DAY_MS = 86400000;
  const SM = [160, 56], WIDE = [320, 72];

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const isDay = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const dayMs = (d) => (isDay(d) ? Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) : null);
  const dayY = (d) => (isDay(d) ? F.day(d) + ", " + d.slice(0, 4) : DASH);
  const monY = (d) => (isDay(d) ? F.day(d).split(" ")[0] + " '" + d.slice(2, 4) : DASH);
  const r2 = (x) => Math.round(x * 8) / 8;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1) + ".";
  const tidy = (t) => (t && t === t.toUpperCase() && /[A-Z]{4}/.test(t) ? t.toLowerCase().replace(/(^|[\s/&(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : t);
  const HOLDER = [[/\s*\/[a-z]{0,3}\/\s*$/i, ""], [/^Pital /, "Capital "], [/\bAmeri Corp\b/, "America Corp"], [/\bManagemen$/, "Management"], [/\b(Fmr|Ubs|Llp|Llc|Plc|Pnc|Lpl|Ltd|Etfs?|Tci|Ag|Lp)\b/g, (w) => (w === "Ltd" ? w : w.toUpperCase().replace(/S$/, w === "Etfs" ? "s" : "S"))], [/\bJpmorgan\b/, "JPMorgan"], [/ (Of|And|For|The)\b/g, (w) => w.toLowerCase()]];
  const holderName = (raw) => { const t = text(raw); return t === null ? null : HOLDER.reduce((a, [from, to]) => a.replace(from, to), tidy(t)).trim(); };
  const rows = (v) => (Array.isArray(v) ? v.filter((r) => r && typeof r === "object") : []);

  function sentence(t) {
    if (!t) return null;
    const cut = /[.!?](\s|$)/.exec(t.slice(40));
    const one = cut ? t.slice(0, 41 + cut.index) : t;
    if (one.length <= 240) return one;
    const at = one.lastIndexOf(" ", 236);
    return one.slice(0, at > 120 ? at : 236) + "…";
  }

  function segParts(raw) {
    const parts = raw.split(" / ").map((p) => {
      if (/\s/.test(p)) return p;
      const t = p.replace(/^[a-z][a-z-]*(?=[A-Z])/, "").replace(/Member$/, "").replace(/([a-z]{2,}s)and(?=[A-Z])/g, "$1And").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").trim();
      const whole = p.length < 40 ? t : t.replace(/ (\S+)$/, (all, w) => ("Member".startsWith(w) || "Segment".startsWith(w) ? "" : all));
      return whole.replace(/\bYou Tube\b/, "YouTube").replace(/\bI (Phone|Pad|Mac)\b/, "i$1").replace(/\b(And|Of|The|For|In)\b/g, (w) => w.toLowerCase());
    }).filter(Boolean);
    const kept = parts.filter((p) => !/^(operating |reportable |business )?segments?$/i.test(p));
    return kept.length ? kept : parts.length ? parts : [raw];
  }
  const segName = (raw) => segParts(raw).join(" · ");

  function cover(values, total) {
    if (!(total > 0) || !values.length || values.length > 12) return null;
    let best = null;
    for (let m = 1; m < 1 << values.length; m++) {
      let sum = 0, n = 0;
      for (let i = 0; i < values.length; i++) if (m >> i & 1) { sum += values[i]; n++; }
      if (Math.abs(sum / total - 1) <= 2e-4 && (!best || n > best.n)) best = { n, m };
    }
    return best && (best.n > 1 || values.length === 1) ? values.map((_, i) => i).filter((i) => best.m >> i & 1) : null;
  }

  function part(dx, id) {
    const p = dx && dx.parts && typeof dx.parts === "object" ? dx.parts[id] : null;
    if (!p || typeof p !== "object") return { x: null, why: WHY.unread, at: null };
    const at = num(p.at);
    if (p.shed) return { x: null, why: WHY.shed, at };
    const x = p.x && typeof p.x === "object" ? p.x : null;
    if (!x) return { x: null, why: WHY.unread, at };
    if (x.ok !== true) return { x: null, why: x.reason === "empty" ? WHY.empty : WHY.failed, at };
    return { x, why: null, at };
  }

  function yearAgo(list, i) {
    const t = dayMs(list[i].d);
    if (t === null) return null;
    return list.find((r) => { const u = dayMs(r.d); return u !== null && (t - u) / DAY_MS >= 350 && (t - u) / DAY_MS <= 380; }) || null;
  }

  function model(raw) {
    const cx = raw && raw.cardX;
    const spot = num(raw && raw.spot);
    const now = num(raw && raw.now) === null ? Date.now() : raw.now;
    if (!cx || typeof cx !== "object" || cx.loading || cx.status === "pending") return { state: "pending", line: COPY.pending };
    const dx = cx.dx && typeof cx.dx === "object" ? cx.dx : null;
    if (!dx || !dx.parts || typeof dx.parts !== "object") return { state: "quiet", line: raw && raw.fund ? COPY.fund : COPY.absent };
    const info = part(dx, "info"), prof = part(dx, "profile"), fin = part(dx, "financials"), brk = part(dx, "breakdown"), an = part(dx, "analysts"), own = part(dx, "ownership");
    const pick = (k) => { const a = prof.x ? num(prof.x[k]) : null; return a !== null ? a : info.x ? num(info.x[k]) : null; };
    const noId = prof.x || info.x ? null : prof.why === WHY.unread ? info.why : prof.why;
    const noProf = prof.x ? null : prof.why;

    const desc = (prof.x && text(prof.x.desc)) || (info.x && text(info.x.desc)) || null;
    const id = {
      why: noId,
      name: (prof.x && text(prof.x.name)) || (info.x && text(info.x.name)) || null,
      meta: [prof.x && text(prof.x.exchange), tidy((prof.x && text(prof.x.sector)) || (info.x && text(info.x.sector))), tidy(prof.x && text(prof.x.industry))].filter(Boolean),
      desc: sentence(desc),
    };

    const mcap = pick("mcap"), beta = pick("beta");
    const pe = prof.x ? num(prof.x.pe) : null, peg = prof.x ? num(prof.x.peg) : null;
    const target = prof.x && num(prof.x.target) !== null && prof.x.target > 0 ? prof.x.target : null;
    const lo = prof.x ? num(prof.x.lo52) : null, hi = prof.x ? num(prof.x.hi52) : null;
    const ranged = lo !== null && hi !== null && hi > lo;
    const val = {
      cells: [
        { k: "mcap", label: "Market cap", v: mcap === null || !(mcap > 0) ? null : F.money(mcap), why: noId || WHY.none },
        { k: "pe", label: "P/E", v: pe === null ? null : F.px(pe, 1) + "×", why: noProf || WHY.none },
        { k: "peg", label: "PEG", v: peg === null ? null : F.px(peg, 2), why: noProf || WHY.none },
        { k: "beta", label: "Beta", v: beta === null ? null : F.px(beta, 2), why: noId || WHY.none },
        { k: "target", label: "Analysts' target", v: target === null ? null : "$" + F.px(target, 2), why: noProf || WHY.none,
          gap: target === null || spot === null || !(spot > 0) ? null : target / spot - 1, sub: target !== null && (spot === null || !(spot > 0)) ? WHY.price : null },
      ],
      range: { lo, hi, last: spot, why: !ranged ? noProf || WHY.none : null, pos: ranged && spot !== null ? Math.min(1, Math.max(0, (spot - lo) / (hi - lo))) : null,
        out: ranged && spot !== null ? (spot > hi ? "above" : spot < lo ? "below" : null) : null },
    };

    const f = fin.x;
    const cur = f && /^[A-Z]{3}$/.test(text(f.currency) || "") ? text(f.currency) : null;
    const quarterly = !!f && rows(f.q && f.q.inc).length > 0;
    const side = f ? (quarterly ? f.q : f.a) || {} : {};
    const inc = rows(side.inc), bal = rows(side.bal), cf = rows(side.cf);
    const span = quarterly ? "quarter" : "year";
    const asc = inc.slice().reverse();
    const q = !f ? { why: fin.why } : !inc.length ? { why: WHY.empty } : {
      why: null, span, cur, end: inc[0].d, labels: asc.map((r) => monY(r.d)),
      series: SERIES.map(([k, label]) => {
        const ya = yearAgo(inc, 0);
        const a = num(inc[0][k]), b = ya ? num(ya[k]) : null;
        return { k, label, values: asc.map((r) => num(r[k])), latest: a, yoy: a !== null && b !== null && b > 0 ? a / b - 1 : null, yoyWhy: ya ? WHY.none : WHY.year };
      }),
      margins: MARGINS.map(([k, label]) => {
        const values = asc.map((r) => { const a = num(r[k]), b = num(r.rev); return a !== null && b !== null && b > 0 ? a / b : null; });
        return { k, label, values, latest: values[values.length - 1] };
      }),
    };

    const b0 = bal[0] || null;
    const balance = !f ? { why: fin.why } : !b0 ? { why: WHY.empty } : (() => {
      const cash = num(b0.cash), debt = num(b0.debt), eq = num(b0.eq);
      const scale = Math.max(0, ...[cash, debt, eq].filter((v) => v !== null).map(Math.abs));
      return { why: null, cur, date: b0.d, scale, rows: [["cash", "Cash", cash], ["debt", "Debt", debt], ["eq", "Equity", eq]].map(([k, label, v]) => ({ k, label, v, w: v === null || !(scale > 0) ? null : Math.abs(v) / scale })),
        net: cash !== null && debt !== null ? debt - cash : null };
    })();

    const cfAsc = cf.slice().reverse().map((r) => { const o = num(r.ocf), c = num(r.capex); return { d: r.d, ocf: o, capex: c === null ? null : Math.abs(c), fcf: o !== null && c !== null ? o - Math.abs(c) : null }; });
    const last4 = cfAsc.slice(-4);
    const whole = quarterly && last4.length === 4 && last4.every((r) => r.fcf !== null);
    const sum = (k) => last4.reduce((a, r) => a + r[k], 0);
    const flow = !f ? { why: fin.why } : !cfAsc.length ? { why: WHY.empty } : {
      why: null, cur, span, end: cfAsc[cfAsc.length - 1].d, labels: cfAsc.map((r) => monY(r.d)), values: cfAsc.map((r) => r.fcf),
      ttm: whole ? { ocf: sum("ocf"), capex: sum("capex"), fcf: sum("fcf") } : null,
      one: whole ? null : cfAsc[cfAsc.length - 1], ttmWhy: quarterly ? WHY.short : null,
    };

    const g = brk.x ? rows(brk.x.groups)[0] : null;
    const seg = !brk.x ? { why: brk.why } : !g || !(num(g.total) > 0) ? { why: WHY.empty } : (() => {
      const list = rows(g.rows).filter((r) => text(r.m) && num(r.v) !== null && r.v > 0).map((r) => { const parts = segParts(text(r.m)); return { parts, m: parts.join(" · "), raw: text(r.m), v: r.v }; });
      const at = quarterly && dayMs(brk.x.date) !== null ? inc.findIndex((r) => dayMs(r.d) !== null && Math.abs(dayMs(r.d) - dayMs(brk.x.date)) <= 20 * DAY_MS) : -1;
      const three = at < 0 ? null : num(inc[at].rev), four = at < 0 ? [] : inc.slice(at, at + 4).map((r) => num(r.rev)), twelve = four.length === 4 && !four.includes(null) ? four.reduce((a, v) => a + v, 0) : null;
      const values = list.map((r) => r.v), byQuarter = cover(values, three), byYear = byQuarter ? null : cover(values, twelve), split = byQuarter || byYear;
      const of = byYear ? twelve : byQuarter || (three > 0 && Math.max(0, ...values) <= three * 1.0002) ? three : null;
      for (const r of list) r.share = of === null || r.v > of * 1.0002 ? null : r.v / of;
      for (const a of list) a.up = list.filter((b) => b !== a && b.parts.length < a.parts.length && b.parts.every((x) => a.parts.includes(x))).sort((x, y) => y.parts.length - x.parts.length)[0] || null;
      const base = { why: list.length ? null : WHY.empty, cur, date: text(brk.x.date), label: GROUPS[g.g] || "by line", more: Math.max(0, (num(g.n) || 0) - list.length), of, span: byYear ? "year" : "quarter" };
      if (split || !list.some((r) => r.up)) return { ...base, tree: null, rows: split ? split.map((i) => list[i]) : list, also: split ? list.filter((_, i) => !split.includes(i)) : [], split: Boolean(split) };
      const tops = list.filter((r) => !r.up);
      const scale = Math.max(...tops.map((r) => r.v));
      return { ...base, rows: list, also: [], split: false, tree: tops.map((t) => ({ m: t.m, raw: t.raw, v: t.v, w: t.v / scale,
        kids: list.filter((r) => r.up === t).map((r) => ({ m: r.parts.filter((x) => !t.parts.includes(x)).join(" · ") || r.m, raw: r.raw, v: r.v, of: r.v / t.v })) })) };
    })();

    const epsAsc = f ? rows(f.eps).filter((r, i, all) => !isDay(r.rd) || all.findIndex((q) => q.rd === r.rd) === i).reverse().map((r) => { const rep = num(r.rep), est = num(r.est); return { d: r.d, rd: r.rd, rep, est, beat: rep !== null && est !== null ? Math.sign(rep - est) : null }; }) : [];
    const judged = epsAsc.filter((r) => r.beat !== null);
    const lastRep = judged[judged.length - 1] || null;
    const eps = !f ? { why: fin.why } : !epsAsc.length ? { why: WHY.empty } : {
      why: null, rows: epsAsc, labels: epsAsc.map((r) => monY(r.d)), n: judged.length, beats: judged.filter((r) => r.beat > 0).length, misses: judged.filter((r) => r.beat < 0).length, last: lastRep,
      next: epsAsc[epsAsc.length - 1].rep === null && epsAsc[epsAsc.length - 1].est !== null ? epsAsc[epsAsc.length - 1] : null,
    };

    const acts = an.x ? rows(an.x.rows) : [];
    const firms = new Map();
    for (const r of acts) { const t = Date.parse(r.ts); if (Number.isFinite(t) && now - t <= 90 * DAY_MS && text(r.firm) && !firms.has(r.firm)) firms.set(r.firm, r); }
    const rated = [...firms.values()].filter((r) => r.rec === "buy" || r.rec === "hold" || r.rec === "sell");
    const count = (k) => rated.filter((r) => r.rec === k).length;
    const analysts = !an.x ? { why: an.why } : !acts.length ? { why: WHY.empty } : {
      why: null, counts: rated.length ? { n: rated.length, buy: count("buy"), hold: count("hold"), sell: count("sell") } : null, countsWhy: WHY.rated,
      rows: acts.slice(0, 5).map((r) => ({ day: typeof r.ts === "string" ? r.ts.slice(0, 10) : null, firm: text(r.firm), target: num(r.target),
        verb: r.action === "upgraded" || r.action === "downgraded" ? r.action + (r.rec ? " to " + r.rec : "") : [r.action, r.rec].filter(Boolean).join(" ") })),
    };

    const so = own.x ? num(own.x.so) : null;
    const top = own.x ? rows(own.x.top).filter((r) => num(r.u) !== null) : [];
    const holders = !own.x ? { why: own.why } : !top.length ? { why: WHY.empty } : {
      why: null, date: text(own.x.reportDate), n: num(own.x.n), so,
      rows: top.slice(0, 6).map((r) => ({ n: holderName(r.n), u: r.u, share: so !== null && so > 0 ? r.u / so : null, dU: num(r.dU) })),
    };

    const read = READ.map(([k, label]) => { const p = part(dx, k); return p.at === null ? null : label + " " + F.day(F.trtDay(p.at)); }).filter(Boolean);
    const gone = [id.why, val.range.why, q.why, balance.why, flow.why, seg.why, eps.why, analysts.why, holders.why].concat(val.cells.map((c) => (c.v === null ? c.why : null)));
    if (gone.every((w) => w && w === gone[0])) return { state: "ok", all: gone[0], read };
    const late = [["q", q.span === "year" ? "Years" : "Quarters", q.why], ["bal", "Balance", balance.why], ["cf", "Cash flow", flow.why], ["seg", "Revenue by segment", seg.why], ["eps", "Earnings per share", eps.why], ["an", "Analysts", analysts.why], ["own", "Largest holders", holders.why]];
    const rest = [...new Set(late.map((b) => b[2]).filter(Boolean))].map((why) => { const of = late.filter((b) => b[2] === why); return { why, ids: of.map((b) => b[0]), titles: of.map((b) => b[1]) }; }).filter((g) => g.ids.length > 1);
    const apart = rest.flatMap((g) => g.ids);
    return { state: "ok", all: null, ticker: raw.ticker || null, cur, id, val, q, balance, flow, seg, eps, analysts, holders, read, rest, held: rest.length ? late.filter((b) => b[0] !== "q" && !apart.includes(b[0])).length : null };
  }

  const moneyOf = (cur) => (v, signed) => (v === null ? DASH : cur === "USD" ? F.money(v, !!signed) : F.num(v, !!signed) + (cur ? " " + cur : ""));
  const unit = (cur, once) => (cur || !UI.lux || once ? " · " + (cur || "currency not stated") : "");
  const perShare = (cur) => (v) => (v === null ? DASH : cur === "USD" ? (v < 0 ? UI.MINUS : "") + "$" + F.px(Math.abs(v), 2) : F.px(v, 2));
  const none = (why) => h("p", { class: "fin-na" }, h("span", { class: "fin-dash", "aria-hidden": "true" }, DASH), h("span", null, cap(why)));
  const block = (cls, title, period, why, body) => h("section", { class: "fin-b fin-" + cls, "data-b": cls, "data-state": why ? "none" : "ok" },
    h("header", { class: "fin-h" }, h("h3", null, title), period && !why ? h("span", { class: "fin-p" }, period) : null), why ? none(why) : body());
  const frame = (label, dim) => s("svg", { class: "fin-svg", viewBox: "0 0 " + dim[0] + " " + dim[1], role: "img", "aria-label": label, focusable: "false" });
  const tone = (v) => (v === null || v === 0 ? "flat" : v > 0 ? "up" : "down");

  function barsSvg(vals, label, dim = SM) {
    const svg = frame(label, dim), W = dim[0], H = dim[1];
    const xs = vals.filter((v) => v !== null);
    const top = Math.max(0, ...xs), bot = Math.min(0, ...xs), span = top - bot || 1;
    const n = vals.length, gap = 4, w = (W - gap * (n - 1)) / n, y0 = (top / span) * H;
    vals.forEach((v, i) => {
      const x = r2(i * (w + gap));
      if (v === null) { s("rect", { class: "fin-gap", x: x + 0.5, y: r2(Math.max(0.5, y0 - 8)), width: r2(w - 1), height: 7.5 }, svg); return; }
      const tall = Math.max(1, (Math.abs(v) / span) * H);
      s("rect", { class: "fin-bar" + (v < 0 ? " is-neg" : "") + (i === n - 1 ? " is-new" : ""), x, y: r2(v < 0 ? y0 : y0 - tall), width: r2(w), height: r2(tall), "data-v": v }, svg);
    });
    if (bot < 0) s("line", { class: "fin-zero", x1: 0, x2: W, y1: r2(y0), y2: r2(y0) }, svg);
    return svg;
  }

  function linesSvg(series, label, dim = SM) {
    const svg = frame(label, dim), W = dim[0], H = dim[1];
    const all = series.flatMap((x) => x.values).filter((v) => v !== null);
    if (!all.length) return svg;
    const hi = Math.max(...all, 0), lo = Math.min(...all, 0), span = hi - lo || 1, pad = 5;
    const n = series[0].values.length;
    const px = (i) => r2(n > 1 ? pad + (i / (n - 1)) * (W - 2 * pad) : W / 2);
    const py = (v) => r2(pad + ((hi - v) / span) * (H - 2 * pad));
    if (lo < 0) s("line", { class: "fin-zero", x1: 0, x2: W, y1: py(0), y2: py(0) }, svg);
    series.forEach((x, j) => {
      let d = "", pen = false, end = null;
      x.values.forEach((v, i) => { if (v === null) { pen = false; return; } d += (pen ? "L" : "M") + px(i) + " " + py(v); pen = true; end = [px(i), py(v)]; });
      if (d) s("path", { class: "fin-ln", "data-i": j, d }, svg);
      if (end) s("circle", { class: "fin-dot", "data-i": j, cx: end[0], cy: end[1], r: 2.6 }, svg);
    });
    return svg;
  }

  function pairsSvg(list, label, dim = WIDE) {
    const svg = frame(label, dim), W = dim[0], H = dim[1];
    const all = list.flatMap((r) => [r.rep, r.est]).filter((v) => v !== null);
    if (!all.length) return svg;
    const hi = Math.max(...all, 0), lo = Math.min(...all, 0), span = hi - lo || 1, pad = 7, step = W / list.length;
    const py = (v) => r2(pad + ((hi - v) / span) * (H - 2 * pad));
    if (lo < 0) s("line", { class: "fin-zero", x1: 0, x2: W, y1: py(0), y2: py(0) }, svg);
    list.forEach((r, i) => {
      const x = r2(step * (i + 0.5));
      if (r.rep !== null && r.est !== null) s("line", { class: "fin-stem", x1: x, x2: x, y1: py(r.est), y2: py(r.rep) }, svg);
      if (r.est !== null) s("circle", { class: "fin-est", cx: x, cy: py(r.est), r: 3 }, svg);
      if (r.rep !== null) s("circle", { class: "fin-rep", "data-tone": tone(r.beat), cx: x, cy: py(r.rep), r: 3.4 }, svg);
    });
    return svg;
  }

  const keyDot = (cls) => { const svg = s("svg", { class: "fin-keyi", viewBox: "0 0 10 10", focusable: "false" }); s("circle", { class: cls, cx: 5, cy: 5, r: 3.4 }, svg); return svg; };
  const ends = (labels) => h("div", { class: "fin-x", "aria-hidden": "true" }, h("span", null, labels[0]), labels.length > 1 ? h("span", null, labels[labels.length - 1]) : null);
  const delta = (v, suffix) => h("span", { class: "fin-d", "data-tone": tone(v) }, F.pct(v, 1, true) + (suffix ? " " + suffix : ""));

  function identity(m, ticker) {
    const mark = UI.asset && ticker ? UI.asset.mark(ticker, { size: 40 }) : null;
    return block("id", "Company", null, m.id.why, () => h("div", { class: "fin-idb" },
      h("div", { class: "fin-idh" }, mark, h("div", { class: "fin-idn" }, h("strong", null, m.id.name || ticker || DASH), m.id.meta.length ? h("span", null, m.id.meta.join(" · ")) : null)),
      m.id.desc ? h("p", { class: "fin-desc" }, m.id.desc) : null));
  }

  function valuation(m) {
    const r = m.val.range;
    const gone = m.val.cells.filter((c) => c.v === null).map((c) => c.why).concat(r.why ? [r.why] : []);
    if (gone.length === m.val.cells.length + 1 && gone.every((w) => w === gone[0])) return block("val", "Valuation", null, gone[0], null);
    const shared = gone.find((w, i) => gone.indexOf(w) !== i) || null;
    const cell = (c) => h("div", { class: "fin-k", "data-k": c.k }, h("span", { class: "fin-kl" }, c.label),
      h("span", { class: "fin-kv" }, c.v === null ? DASH : c.v),
      c.v === null ? (c.why === shared ? null : h("span", { class: "fin-ks" }, cap(c.why))) : c.gap !== undefined && c.gap !== null ? delta(c.gap, "vs last") : c.sub ? h("span", { class: "fin-ks" }, cap(c.sub)) : null);
    const range = h("div", { class: "fin-k fin-range", "data-k": "range" }, h("span", { class: "fin-kl" }, "52-week range"),
      r.why ? h("span", { class: "fin-kv" }, DASH) : h("div", { class: "fin-rg", role: "img", "aria-label": "52-week range from $" + F.px(r.lo, 2) + " to $" + F.px(r.hi, 2) + (r.last === null ? "" : ", last $" + F.px(r.last, 2)) },
        h("span", { class: "fin-rgn" }, "$" + F.px(r.lo, 2)),
        h("span", { class: "fin-rgt" }, r.pos === null ? null : h("i", { class: "fin-rgm", "data-out": r.out || null, style: { "--at": r2(r.pos * 100) + "%" } })),
        h("span", { class: "fin-rgn" }, "$" + F.px(r.hi, 2))),
      r.why ? (r.why === shared ? null : h("span", { class: "fin-ks" }, cap(r.why))) : h("span", { class: "fin-ks" }, r.last === null ? cap(WHY.price) : "Last $" + F.px(r.last, 2) + (r.out ? ", " + r.out + " the stored range" : "")));
    return h("section", { class: "fin-b fin-val", "data-b": "val" }, h("header", { class: "fin-h" }, h("h3", null, "Valuation")), h("div", { class: "fin-ks-row" }, m.val.cells.map(cell), range), shared ? none(shared) : null);
  }

  function quarters(m) {
    const q = m.q;
    return block("q", q.span === "year" ? "Years" : "Quarters", q.why ? null : (q.span === "year" ? "Year" : "Quarter") + " ended " + dayY(q.end) + unit(q.cur, true), q.why, () => {
      const money = moneyOf(q.cur);
      const tiles = q.series.map((x) => h("figure", { class: "fin-sm", "data-k": x.k },
        h("figcaption", null, h("span", { class: "fin-kl" }, x.label), h("span", { class: "fin-kv" }, money(x.latest)),
          x.latest === null ? h("span", { class: "fin-ks" }, cap(WHY.none)) : x.yoy === null ? h("span", { class: "fin-ks" }, cap(x.yoyWhy)) : delta(x.yoy, "on the year")),
        barsSvg(x.values, x.label + ", " + q.labels[0] + " to " + q.labels[q.labels.length - 1] + ": " + x.values.map((v) => money(v)).join(", ")), ends(q.labels)));
      const mg = h("figure", { class: "fin-sm fin-mg", "data-k": "margins" },
        h("figcaption", null, h("span", { class: "fin-kl" }, "Margins"),
          h("span", { class: "fin-mgl" }, q.margins.map((x, j) => h("span", { "data-i": j, "data-k": x.k }, h("i", { "aria-hidden": "true" }), x.label + " " + (x.latest === null ? DASH : F.pct(x.latest, 1)))))),
        linesSvg(q.margins, "Margins, " + q.labels[0] + " to " + q.labels[q.labels.length - 1] + ": " + q.margins.map((x) => x.label + " " + x.values.map((v) => (v === null ? DASH : F.pct(v, 1))).join(", ")).join("; ")), ends(q.labels));
      return h("div", { class: "fin-sms" }, tiles, mg);
    });
  }

  function balance(m) {
    const b = m.balance;
    return block("bal", "Balance", b.why ? null : dayY(b.date) + unit(b.cur), b.why, () => {
      const money = moneyOf(b.cur);
      return h("div", { class: "fin-col" },
        b.rows.map((r) => h("div", { class: "fin-hb", "data-k": r.k }, h("span", { class: "fin-hbl" }, r.label),
          h("span", { class: "fin-hbt" }, r.w === null ? null : h("i", { class: r.v < 0 ? "is-neg" : null, style: { "--w": r2(r.w * 100) + "%" } })),
          h("span", { class: "fin-hbv" }, r.v === null ? DASH : money(r.v)))),
        h("p", { class: "fin-tx", "data-k": "net" }, b.net === null ? [DASH, " ", cap(WHY.none)] : [b.net < 0 ? "Net cash " : "Net debt ", h("strong", null, money(Math.abs(b.net)))]));
    });
  }

  function cashflow(m) {
    const c = m.flow;
    const head = c.why ? null : (c.ttm ? "Four quarters to " : (c.span === "year" ? "Year" : "Quarter") + " ended ") + dayY(c.end) + unit(c.cur);
    return block("cf", "Cash flow", head, c.why, () => {
      const money = moneyOf(c.cur);
      const x = c.ttm || c.one;
      const cell = (k, label, v) => h("div", { class: "fin-k", "data-k": k }, h("span", { class: "fin-kl" }, label), h("span", { class: "fin-kv" }, v === null ? DASH : money(v)), v === null ? h("span", { class: "fin-ks" }, cap(WHY.none)) : null);
      return h("div", { class: "fin-col" },
        h("div", { class: "fin-ks-row fin-three" }, cell("ocf", "Operating", x.ocf), cell("capex", "Capital spending", x.capex), cell("fcf", "Free", x.fcf)),
        h("figure", { class: "fin-sm", "data-k": "fcf-q" }, h("figcaption", null, h("span", { class: "fin-kl" }, "Free cash flow by " + c.span)),
          barsSvg(c.values, "Free cash flow, " + c.labels[0] + " to " + c.labels[c.labels.length - 1] + ": " + c.values.map((v) => money(v)).join(", "), WIDE), ends(c.labels)),
        !c.ttm && c.ttmWhy ? h("p", { class: "fin-tx" }, "No trailing sum: " + c.ttmWhy + ".") : null);
    });
  }

  const unlisted = (n) => n + " more " + (n === 1 ? "line is" : "lines are") + " not listed.";

  function segments(m) {
    const g = m.seg;
    return block("seg", "Revenue " + (g.why ? "by segment" : g.label), g.why ? null : "Period ended " + dayY(g.date) + unit(g.cur), g.why, () => {
      const money = moneyOf(g.cur);
      if (g.tree) return h("div", { class: "fin-col", "data-k": "tree" },
        g.tree.map((t) => h("div", { class: "fin-seg-t" },
          h("div", { class: "fin-hb" }, h("span", { class: "fin-hbl", title: t.m + " (" + t.raw + ")" }, t.m), h("span", { class: "fin-hbt" }, h("i", { style: { "--w": r2(t.w * 100) + "%" } })), h("span", { class: "fin-hbv" }, money(t.v))),
          t.kids.length ? h("p", { class: "fin-kids" }, t.kids.map((k) => h("span", { title: k.raw }, k.m + " " + F.pct(k.of, 0)))) : null)),
        h("p", { class: "fin-tx" }, "Parts are a share of their segment." + (g.more > 0 ? " " + unlisted(g.more) : "")));
      const line = (r, i) => h("li", { "data-rest": i === null ? "" : null }, h("i", { "data-i": i === null ? "x" : i % 5, "aria-hidden": "true" }), h("span", { class: "fin-legn", title: r.raw !== r.m ? r.m + " (" + r.raw + ")" : r.m }, r.m), h("span", { class: "fin-legs" }, r.share === null ? "" : F.pct(r.share, 0)), h("span", { class: "fin-legv" }, money(r.v)));
      const note = g.split ? null : g.of === null ? "No revenue figure of the same period to take shares of." : "Shares of the quarter\u2019s revenue. Lines can overlap.";
      return h("div", { class: "fin-col" },
        g.split ? h("div", { class: "fin-stack", role: "img", "aria-label": "Revenue " + g.label + ": " + g.rows.map((r) => r.m + " " + F.pct(r.share, 0)).join(", ") },
          g.rows.map((r, i) => h("i", { "data-i": i % 5, style: { "flex-grow": String(r2(r.share * 1000)) } }))) : null,
        h("ul", { class: "fin-leg" }, g.rows.map((r, i) => line(r, g.split ? i : null))),
        g.also.length ? h("p", { class: "fin-tx", "data-k": "also" }, "The same revenue, filed another way") : null,
        g.also.length ? h("ul", { class: "fin-leg", "data-k": "alt" }, g.also.map((r) => line(r, null))) : null,
        note || g.more ? h("p", { class: "fin-tx", "data-k": "seg-note" }, [note, g.more ? unlisted(g.more) : null].filter(Boolean).join(" ")) : null);
    });
  }

  function earnings(m) {
    const e = m.eps;
    const per = perShare(m.cur);
    return block("eps", "Earnings per share", e.why ? null : "Reported against estimated" + (m.cur === "USD" || UI.lux ? "" : " · currency not stated"), e.why, () => h("div", { class: "fin-col" },
      h("div", { class: "fin-ks-row fin-three" },
        h("div", { class: "fin-k", "data-k": "beats" }, h("span", { class: "fin-kl" }, "Beat"), h("span", { class: "fin-kv" }, e.n ? e.beats + " of " + e.n : DASH), e.n ? null : h("span", { class: "fin-ks" }, cap(WHY.none))),
        h("div", { class: "fin-k", "data-k": "last" }, h("span", { class: "fin-kl" }, e.last ? "Reported " + monY(e.last.d) : "Reported"), h("span", { class: "fin-kv" }, e.last ? per(e.last.rep) : DASH),
          e.last ? h("span", { class: "fin-ks", "data-tone": tone(e.last.beat) }, "against " + per(e.last.est) + " estimated") : h("span", { class: "fin-ks" }, cap(WHY.none)))),
      h("figure", { class: "fin-sm", "data-k": "eps-q" },
        pairsSvg(e.rows, "Earnings per share, " + e.labels[0] + " to " + e.labels[e.labels.length - 1] + ": " + e.rows.map((r) => (r.rep === null ? "not reported" : per(r.rep)) + " against " + (r.est === null ? "no estimate" : per(r.est))).join(", ")),
        ends(e.labels)),
      h("p", { class: "fin-key", "aria-hidden": "true" }, h("span", null, keyDot("fin-rep"), "Reported"), h("span", null, keyDot("fin-est"), "Estimated")),
      e.next ? h("p", { class: "fin-tx", "data-k": "next" }, "Not reported yet, " + monY(e.next.d) + ": ", h("strong", null, per(e.next.est)), " estimated") : null));
  }

  function analystsBlock(m) {
    const a = m.analysts;
    return block("an", "Analysts", a.why ? null : "Latest actions", a.why, () => {
      const c = a.counts;
      return h("div", { class: "fin-col" },
        c ? h("div", { class: "fin-rec", "data-k": "counts" },
          h("div", { class: "fin-stack", role: "img", "aria-label": c.buy + " buy, " + c.hold + " hold, " + c.sell + " sell among " + c.n + " firms rated in the last 90 days" },
            [["buy", c.buy], ["hold", c.hold], ["sell", c.sell]].filter(([, n]) => n > 0).map(([k, n]) => h("i", { "data-rec": k, style: { "flex-grow": String(n) } }))),
          h("p", { class: "fin-tx fin-recl" }, [["buy", "Buy", c.buy], ["hold", "Hold", c.hold], ["sell", "Sell", c.sell]].map(([k, label, n]) => h("span", { "data-rec": k }, h("i", { "aria-hidden": "true" }), label + " " + n)), h("span", { class: "fin-ks" }, c.n + " firms, 90 days")))
          : h("p", { class: "fin-tx", "data-k": "counts" }, DASH + " " + cap(a.countsWhy)),
        h("table", { class: "fin-t" },
          h("thead", null, h("tr", null, h("th", { scope: "col" }, "Date"), h("th", { scope: "col" }, "Firm"), h("th", { scope: "col" }, "Action"), h("th", { scope: "col", class: "r" }, "Target"))),
          h("tbody", null, a.rows.map((r) => h("tr", null, h("td", null, r.day ? F.day(r.day) : DASH), h("td", { title: r.firm }, r.firm || DASH), h("td", { title: r.verb || null }, r.verb || DASH), h("td", { class: "r" }, r.target === null ? DASH : "$" + F.px(r.target, r.target % 1 ? 2 : 0)))))));
    });
  }

  function holdersBlock(m) {
    const o = m.holders;
    return block("own", "Largest holders", o.why ? null : (o.date ? "Reported " + dayY(o.date) : "Report date not stated"), o.why, () => h("div", { class: "fin-col" },
      h("table", { class: "fin-t" },
        h("thead", null, h("tr", null, h("th", { scope: "col" }, "Holder"), h("th", { scope: "col", class: "r" }, "Shares"), h("th", { scope: "col", class: "r" }, "Of shares out"), h("th", { scope: "col", class: "r" }, "Change"))),
        h("tbody", null, o.rows.map((r) => h("tr", null, h("td", { title: r.n }, r.n || DASH), h("td", { class: "r" }, F.num(r.u)), h("td", { class: "r" }, r.share === null ? DASH : F.pct(r.share, 1)),
          h("td", { class: "r", "data-tone": tone(r.dU) }, r.dU === null ? DASH : F.num(r.dU, true))))))));
  }

  function mount(host, raw) {
    const m = model(raw);
    host.classList.remove("is-slot");
    host.classList.add("fin-host");
    host.dataset.state = m.state;
    if (m.state !== "ok") { host.replaceChildren(UI.silent({ state: m.state, reason: m.line }, "Financials", 140)); return m; }
    if (m.all) { host.replaceChildren(h("div", { class: "fin" }, h("section", { class: "fin-b fin-all", "data-b": "all", "data-state": "none" }, none(m.all)))); return m; }
    const apart = m.rest.flatMap((g) => g.ids);
    const drawn = [["q", quarters], ["bal", balance], ["cf", cashflow], ["seg", segments], ["eps", earnings], ["an", analystsBlock], ["own", holdersBlock]].filter((b) => !apart.includes(b[0])).map((b) => b[1](m));
    host.replaceChildren(h("div", { class: "fin", "data-held": m.held }, identity(m, m.ticker), valuation(m), drawn,
      m.rest.map((g) => h("section", { class: "fin-b fin-all", "data-b": "rest", "data-state": "none" }, h("header", { class: "fin-h" }, h("h3", null, g.titles.join(" · "))), none(g.why)))));
    return m;
  }

  function info(raw) {
    const m = model(raw);
    return { title: "Financials", lead: m.state === "ok" ? COPY.lead : m.line,
      sections: m.state === "ok" ? [{ title: "Basis", lines: [COPY.basis, COPY.derived] }, { title: "Read", lines: [m.read.length ? m.read.join(" · ") + " (TRT)." : cap(WHY.unread)] }] : [] };
  }

  const holder = document.querySelector('i[data-defer="fin"][data-css]');
  const href = holder ? holder.getAttribute("data-css") : null;
  if (href && !document.querySelector('link[href="' + href + '"]')) {
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href }));
  }
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { financials: Object.freeze({ mount, model, info, segName, segParts, holderName, cover }) }));
})();
