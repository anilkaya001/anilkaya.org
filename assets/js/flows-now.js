(() => {
  "use strict";

  const DASH = "\u2014", RECENT_MS = 15 * 6e4, ARRIVED_MS = 1400, LIVE_CAP = 400, SESSION_MIN = 390;
  const num = (v) => { const x = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN; return Number.isFinite(x) ? x : null; };
  const above = (v) => { const x = num(v); return x !== null && x > 0 ? x : null; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function instant(v) {
    const n = num(v);
    if (n !== null) return n > 0 ? (n < 1e12 ? n * 1000 : n) : null;
    const t = typeof v === "string" ? Date.parse(v) : NaN;
    return Number.isFinite(t) ? t : null;
  }

  const sideOf = (cp) => { const c = typeof cp === "string" ? cp.trim().charAt(0).toUpperCase() : ""; return c === "C" || c === "P" ? c : null; };
  const keyOf = (r) => [r.oc || [r.t, r.cp, r.k, r.exp].join("/"), r.spanStart].join("|");

  function shape(rows, F) {
    const at = new Map();
    rows.forEach((r, i) => {
      if (!r || typeof r !== "object" || typeof r.t !== "string" || !r.t.trim()) return;
      const cp = sideOf(r.cp), prem = above(r.prem), sp = cp && prem ? F.askSplit(r) : null, stated = Boolean(sp && sp.askStated && sp.bidStated);
      const ask = sp ? sp.ask : 0, bid = sp ? sp.bid : 0, up = cp === "C" ? ask : bid, down = cp === "C" ? bid : ask;
      const tag = stated ? F.askShare([r]) : null, word = !tag || tag.share === null ? null : tag.side === "thin" || tag.side === "mixed" ? tag.side : (cp === "C") === (tag.side === "ask") ? "bullish" : "bearish";
      const size = above(r.size), oi = num(r.oi), k = above(r.k), px = above(r.px);
      const w = {
        key: keyOf(r), i, t: r.t.trim().toUpperCase(), cp, k, exp: /^\d{4}-\d{2}-\d{2}/.test(r.exp || "") ? r.exp.slice(0, 10) : null, prem, up, down,
        none: prem === null ? 0 : Math.max(0, prem - up - down), net: up - down, stated, word, said: tag ? F.askSaid(tag) : null, share: tag ? tag.share : null,
        at: instant(r.spanStart), size, oi, of: size !== null && oi !== null ? (oi > 0 ? size / oi : Infinity) : null, px, away: k && px && cp ? (cp === "C" ? k / px - 1 : 1 - k / px) : null,
        iv: above(r.ivEnd) || above(r.ivStart), sweep: r.sweep === true, floor: r.floor === true,
      };
      const was = at.get(w.key);
      if (!was || (w.prem || 0) >= (was.prem || 0)) at.set(w.key, was ? { ...w, i: was.i } : w);
    });
    return [...at.values()];
  }

  const byPremium = (a, b) => (b.prem === null ? -1 : b.prem) - (a.prem === null ? -1 : a.prem) || a.i - b.i;
  const byTime = (a, b) => (b.at === null ? -1 : b.at) - (a.at === null ? -1 : a.at) || byPremium(a, b);
  function order(list, by, first) {
    const out = list.slice().sort(by === "new" ? byTime : byPremium);
    return first ? out.filter((r) => r.t === first).concat(out.filter((r) => r.t !== first)) : out;
  }

  function sums(list) {
    const s = { n: 0, all: 0, up: 0, down: 0, none: 0 };
    for (const r of list) if (r.prem !== null) { s.n += 1; s.all += r.prem; s.up += r.up; s.down += r.down; s.none += r.none; }
    return s;
  }

  function names(list) {
    const by = new Map();
    for (const r of list) {
      if (r.prem === null) continue;
      const n = by.get(r.t) || { t: r.t, prem: 0, up: 0, down: 0, none: 0, n: 0, top: r, last: null };
      n.prem += r.prem; n.up += r.up; n.down += r.down; n.none += r.none; n.n += 1;
      if (r.prem > n.top.prem) n.top = r;
      if (r.at !== null && (n.last === null || r.at > n.last)) n.last = r.at;
      by.set(r.t, n);
    }
    return [...by.values()].map((n) => ({ ...n, lean: (n.up - n.down) / n.prem, lo: (n.up - n.down - n.none) / n.prem, hi: (n.up - n.down + n.none) / n.prem }))
      .sort((a, b) => b.prem - a.prem || (a.t < b.t ? -1 : 1));
  }

  function balance(list, F) {
    const s = sums(list), m = F.money, lead = s.up >= s.down ? ["bullish", s.up, "bearish", s.down] : ["bearish", s.down, "bullish", s.up], open = s.none >= s.all * 0.005;
    return [[m(lead[1]), 1], [" " + lead[0] + " against "], [m(lead[3]), 1], [" " + lead[2] + (open ? "; " : ".")], ...(open ? [[m(s.none), 1], [" has no stated side."]] : [])];
  }
  function lately(list, now, F) {
    const last = Math.max(0, ...list.map((r) => r.at || 0));
    if (now - last > RECENT_MS || last > now + 6e4) return null;
    const near = list.filter((r) => r.at !== null && now - r.at <= RECENT_MS), s = sums(near);
    return [["Last 15 minutes: "], [near.length + (near.length === 1 ? " window" : " windows"), 1], [", " + F.money(s.all) + "."]];
  }

  const STEPS = [1, 2, 5, 10];
  function rungs(top, room) {
    const raw = top / room, p = 10 ** Math.floor(Math.log10(raw)), step = STEPS.find((k) => k * p >= raw * (1 - 1e-9)) * p, out = [];
    for (let v = step; v <= top * 1.0001; v += step) out.push(v);
    return out;
  }

  function running(list) {
    let sum = 0, since = null, side = 0;
    const steps = list.filter((r) => r.at !== null && r.prem !== null).sort((a, b) => a.at - b.at || a.i - b.i).map((r) => {
      sum += r.net;
      const now = sum > 0 ? 1 : sum < 0 ? -1 : 0;
      if (now !== side) { side = now; since = now ? r.at : null; }
      return { at: r.at, sum };
    });
    return { steps, sum, side, since };
  }

  function scene(list, W, H, day, F) {
    const lit = list.filter((r) => r.prem !== null && r.at !== null).map((r) => ({ r, m: F.axis(r.at, day) })).filter((q) => q.m !== null);
    if (!lit.length) return null;
    const open = F.open(day), mins = lit.map((q) => q.m), from = open === null ? Math.min(...mins) : Math.min(open, ...mins), to = Math.max(open === null ? from + 30 : open + SESSION_MIN, ...mins);
    const pad = { l: 14, r: W > 620 ? 96 : 14, t: 14, b: 20 }, low = H > 200 ? clamp(H * 0.25, 44, 150) : 0, gap = low ? 26 : 0, floor = H - pad.b - low - gap;
    const above = (r) => r.up + r.none / 2, below = (r) => r.down + r.none / 2, high = Math.max(1, ...lit.map(({ r }) => above(r))), deep = Math.max(1, ...lit.map(({ r }) => below(r))), room = floor - pad.t, mid = pad.t + clamp(high / (high + deep), 0.3, 0.7) * room, unit = Math.min((mid - pad.t) / high, (floor - mid) / deep), most = Math.max(...lit.map((q) => q.r.prem));
    const X = (m) => 52 + (m - from) / (to - from || 1) * (W - 52 - pad.r), Y = (v) => mid - v * unit;
    const marks = lit.map(({ r, m }) => {
      const hollow = r.word === null || r.word === "thin", up = r.net >= 0;
      return { r, x: X(m), y: hollow ? Y(above(r)) : up ? Y(above(r)) : Y(-below(r)), y0: Y(above(r)), y1: Y(r.up), y2: Y(-r.down), y3: Y(-below(r)), s: 1.4 + 2.8 * Math.sqrt(r.prem / most), k: hollow ? 0.5 : 0.35 + 0.65 * Math.abs(r.net / r.prem), tone: r.word === "bullish" ? "up" : r.word === "bearish" ? "down" : "white", hollow, up };
    }).sort((p, q) => p.r.prem - q.r.prem);
    const hours = [];
    for (let h = Math.ceil(from / 60) * 60; h <= to; h += 60) hours.push({ x: X(h), text: F.tick(h) });
    const step = Math.max(1, Math.ceil(46 / ((W - 52 - pad.r) / Math.max(1, (to - from) / 60)))), run = running(lit.map((q) => q.r)), sums = run.steps.map((q) => q.sum), hi = Math.max(0, ...sums), lo = Math.min(0, ...sums), B = (v) => H - pad.b - (v - lo) / (hi - lo || 1) * low;
    return { marks, pad, X, Y, B, from, to, mid, floor, low, run, line: low ? run.steps.map((q) => ({ x: X(F.axis(q.at, day)), y: B(q.sum), v: q.sum })) : [], hours: hours.filter((q, i) => i % step === 0), rungs: rungs(Math.max(high, deep), room > 180 ? 3 : 2).flatMap((v) => [{ y: Y(v), v }, { y: Y(-v), v: -v }]).filter((q) => q.y >= pad.t && q.y <= floor + 1) };
  }

  function labels(marks, W, wide, room = 6) {
    const out = [], at = [];
    for (const m of marks.slice().sort((p, q) => q.r.prem - p.r.prem)) {
      if (out.length >= room) break;
      if (out.some((o) => o.m.r.t === m.r.t)) continue;
      const w = wide(m.r.t), right = m.x + m.s + 6 + w < W - 8, x = right ? m.x + m.s + 6 : m.x - m.s - 6 - w, box = [x - 3, m.y - 8, x + w + 3, m.y + 8];
      if (at.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
      if (marks.some((q) => q !== m && q.x > box[0] - q.s && q.x < box[2] + q.s && Math.min(q.y0, q.y3) < box[3] && Math.max(q.y0, q.y3) > box[1])) continue;
      at.push(box);
      out.push({ m, x, y: m.y + 4 });
    }
    return out;
  }

  const pure = Object.freeze({ instant, keyOf, shape, order, sums, names, balance, lately, rungs, running, scene, labels });
  if (typeof document === "undefined") { globalThis.__FlowsNowTest = pure; return; }

  const UI = window.FlowsUI, $ = (id) => document.getElementById(id), host = $("pwHost");
  if (!host || !UI) return;
  const { h, s, F } = UI, L = UI.lux, T = UI.luxTable, OWNER = "now-popout";
  const at = { say: $("pwSay"), last: $("pwLast"), meta: $("pwMeta"), status: $("pwStatus"), sky: $("pwSky"), read: $("pwRead"), count: $("pwCount"), clear: $("pwClear"), seg: $("pwSeg"), more: $("pwMore"), names: $("pwNames"), nhost: $("pwNHost"), nmeta: $("pwNMeta"), nmore: $("pwNMore"), root: $("pw") };
  const popped = /(?:[#;=])w=[0-9a-f]{16}(?:;|$)/.test(location.hash || "");
  const S = { base: null, live: new Map(), list: [], day: null, by: "new", top: 0, want: null, lift: null, hot: null, G: null, since: 0, state: "pending", why: null, arrived: new Map() };
  const coarse = matchMedia("(pointer: coarse)");
  const probe = document.createElement("canvas").getContext("2d");
  const textWide = (text, size) => { probe.font = "500 " + (size || 11) + "px " + (getComputedStyle(document.body).fontFamily || "sans-serif"); return probe.measureText(text).width; };

  function expiry(exp) {
    if (!exp) return null;
    return F.day(exp) + (S.day && Date.parse(exp) - Date.parse(S.day) > 300 * 864e5 ? " \u2019" + exp.slice(2, 4) : "");
  }
  const contract = (r) => [expiry(r.exp), r.k === null ? DASH : F.strike(r.k) + (r.cp || "")].filter(Boolean).join(" ");
  const href = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
  const leanSaid = (r) => (r.word === null ? "no stated side" : r.word === "thin" ? "thinly sided" : r.word === "mixed" ? "mixed" : r.word + " by convention");
  const tagOf = (r) => (r.sweep ? "sweep" : r.floor ? "floor" : null);
  const said = (r) => r.t + " " + contract(r) + (tagOf(r) ? ", " + tagOf(r) : "") + ", " + (r.prem === null ? "no premium" : F.money(r.prem)) + ", " + leanSaid(r) + (r.at === null ? "" : ", " + F.time(r.at));
  const days = (r) => (r.exp && S.day ? Math.round((Date.parse(r.exp) - Date.parse(S.day)) / 864e5) : null);

  const cell = T ? T.cell : null;
  const what = (w) => ({
    k: "ct", t: "Contract", l: true, min: w > 520 ? 148 : 104, w: w > 520 ? "148px" : "minmax(104px, 1fr)", p: 0,
    f(n, r, c) {
      const tag = tagOf(r), text = contract(r), shown = tag && textWide(text, 13) + 8 + textWide(tag, 11) <= c.w, k = r.key + (shown ? "+" : "");
      if (n.pwK === k) return;
      n.pwK = k;
      n.replaceChildren(...[h("span", { class: "pw-ct" }, text), shown ? h("small", null, tag) : null].filter(Boolean));
    },
  });
  const SIGN = { bullish: ["\u25b2", "up"], bearish: ["\u25bc", "down"], mixed: ["\u25c6", null], thin: ["\u25c7", null] };
  const signOf = (r) => SIGN[r.word] || ["\u25c7", null];
  const money = { k: "pr", t: "Premium", min: 74, p: 0, by: (r) => r.prem, said: "Up is bullish and down bearish, by convention; an open mark has no stated side", f(n, r) { const [sign, tone] = signOf(r); T.put(n, r.prem === null ? null : sign + " " + F.money(r.prem), tone); T.why(n, r.prem === null ? "The window carries no premium" : "$" + F.int(r.prem) + ", " + leanSaid(r)); } };
  const amount = (v) => (v === null ? null : v < 1e5 ? F.int(v) : F.num(v));
  const none = (what) => (r) => (what(r) === null ? (r.px === null && r.oi !== null ? "An index has no share price here" : "The feed sent none for this window") : null);
  const columns = (w) => [
    cell.text((r) => (r.at === null ? null : F.time(r.at, false)), { k: "at", t: "TRT", l: true, min: 36, w: "36px", p: w < 300 ? 1 : 0, by: (r) => r.at, said: "Start of the window, T\u00fcrkiye time", why: (r) => (r.at === null ? "The window carries no start time" : null) }),
    cell.name({ min: w > 700 ? 168 : w < 326 ? 50 : 76, fr: w > 700 ? 1.6 : 0.7, firm: w > 700, mark: w >= 326 }),
    what(w),
    money,
    w > 520 ? cell.text((r) => (r.share === null ? null : r.share >= 0.5 ? F.pct(r.share, 0) + " ask" : F.pct(1 - r.share, 0) + " bid"), { k: "sd", t: "Side", min: 58, p: 1, by: (r) => r.share, why: (r) => r.said || "No premium split into ask and bid" }) : null,
    w > 520 ? cell.text((r) => amount(r.size), { k: "sz", t: "Contracts", min: 56, p: 2, by: (r) => r.size, why: (r) => (r.size === null ? "The feed sent no size for this window" : null) }) : null,
    w > 600 ? cell.text((r) => (r.of === null ? null : r.of === Infinity ? "new" : r.of < 0.05 ? "<0.1\u00d7" : F.px(r.of, 1) + "\u00d7"), { k: "of", t: "Of open", min: 50, p: 3, by: (r) => r.of, said: "Contracts in the window over the contracts open before the session", why: (r) => (r.of === null ? "The feed sent no open interest for this contract" : null) }) : null,
    w > 660 ? cell.text((r) => (days(r) === null ? null : F.int(days(r))), { k: "dy", t: "Days", min: 34, p: 4, by: days, first: "asc", said: "Calendar days to expiry", why: (r) => (days(r) === null ? "The window carries no expiry" : null) }) : null,
    w > 720 ? cell.text((r) => (r.away === null ? null : F.pct(Math.abs(r.away), 1) + (r.away >= 0 ? " out" : " in")), { k: "aw", t: "Strike", min: 68, p: 5, by: (r) => r.away, said: "Strike against the stock at the time of the window", why: none((r) => r.away) }) : null,
    w > 800 ? cell.text((r) => (r.px === null ? null : F.px(r.px, 2)), { k: "px", t: "Stock then", min: 60, p: 6, by: (r) => r.px, why: none((r) => r.px) }) : null,
    w > 880 ? cell.text((r) => (r.iv === null ? null : F.pct(r.iv, 1)), { k: "iv", t: "IV", min: 42, p: 7, by: (r) => r.iv, why: (r) => (r.iv === null ? "The feed sent no volatility for this window" : null) }) : null,
  ];

  function mark(el, r) {
    const born = S.arrived.get(r.key);
    if (born && performance.now() - born < ARRIVED_MS) el.dataset.in = "1"; else delete el.dataset.in;
  }
  const lit = (r) => S.want !== null && r.t === S.want;
  const press = (r) => { if (!popped) return false; pick(r.t, false); return true; };
  const table = T ? T.table(host, {
    label: "Flagged option windows", key: (r) => r.key, href: (r) => href(r.t), said: (r) => said(r) + (popped ? ". Shows it in the window that opened this one." : ". Opens its page."), pick: press, on: lit, mark, fill: [24, 28],
    peek(r) { if (!coarse.matches) aim(r && S.G ? S.G.marks.find((m) => m.r.key === r.key) || null : null); },
    cols: columns, fit(shown, total) { foot(at.more, total - shown, total - shown === 1 ? " more window" : " more windows"); counted(shown, total); },
  }) : null;
  const people = T ? T.table(at.nhost, {
    label: "Flagged premium by name", key: (r) => r.t, said: (r) => r.t + ", " + F.money(r.prem) + " flagged in " + r.n + (r.n === 1 ? " window" : " windows") + ". Brings its windows to the top.", pick(r) { pick(S.want === r.t ? null : r.t, true); return true; }, on: lit, fill: [24, 28],
    peek(r) { if (!coarse.matches) survey(r); },
    cols: (w) => [
      cell.name({ min: w > 440 ? 168 : 76, fr: w > 440 ? 1.2 : 0.7, firm: w > 440 }),
      cell.text((r) => F.money(r.prem), { k: "fl", t: "Flagged", min: 56, p: 0 }),
      w > 900 ? cell.text((r) => F.money(r.up), { k: "bu", t: "Bullish", min: 60, p: 4 }) : null,
      w > 900 ? cell.text((r) => F.money(r.down), { k: "bd", t: "Bearish", min: 60, p: 5 }) : null,
      w > 900 ? cell.text((r) => F.money(r.none), { k: "ns", t: "No side", min: 60, p: 6 }) : null,
      cell.range((r) => ({ v: r.lean, lo: r.lo, hi: r.hi }), { min: 62, w: "minmax(62px, 1fr)", half: 1, p: 1, said: "Bullish right, bearish left, by convention; brackets hold the premium with no side" }),
      cell.text((r) => String(r.n), { k: "n", t: "Windows", min: 48, p: 2 }),
      w > 900 ? { k: "bg", t: "Largest window", l: true, min: 150, w: "150px", p: 7, f(n, r) { T.put(n, contract(r.top)); } } : null,
      w > 900 ? cell.text((r) => (r.last === null ? null : F.time(r.last, false)), { k: "lt", t: "Newest", min: 44, p: 8, said: "Start of its newest window, T\u00fcrkiye time" }) : null,
    ], fit(shown, total) { foot(at.nmore, total - shown, total - shown === 1 ? " more name" : " more names"); },
  }) : null;

  function foot(el, n, word) {
    el.hidden = n <= 0;
    if (n > 0) el.textContent = "+" + F.int(n) + word;
  }
  function chosen() {
    const n = S.want === null ? 0 : S.list.filter(lit).length;
    at.clear.hidden = S.want === null;
    if (S.want !== null) at.clear.replaceChildren(h("b", null, S.want), n ? (n === 1 ? ", 1 window" : ", " + n + " windows") : ", none held", UI.glyph("x"));
  }
  at.clear.addEventListener("click", () => pick(null, true));
  function counted(shown, total) { at.count.textContent = shown < total ? F.int(shown) + " of " + F.int(total) : total === 1 ? "1 window" : F.int(total) + " windows"; }

  function carried() {
    const b = S.base, seen = b ? num(b.seen) : null, held = S.list.length - S.since;
    return seen !== null && seen > held ? held + " largest of " + (b.vendorTruncated === true || b.readTruncated === true ? "at least " : "") + F.int(seen) : null;
  }

  function sheet(title, meta, build) {
    const box = L.sheet({ title, meta, wide: true, onClose: () => box.el.remove() });
    const inner = h("div", { class: "pw-all" });
    box.body.append(inner);
    box.open(document.activeElement);
    build(inner);
  }
  at.more.addEventListener("click", () => sheet(F.int(S.list.length) + " flagged windows", carried() || "", (el) => T.table(el, {
    label: "Every flagged window", key: (r) => r.key, href: (r) => href(r.t), said, scroll: true, sorts: true, cols: columns,
  }).set(order(S.list, S.by, null))));
  at.nmore.addEventListener("click", () => sheet("Every flagged name", F.day(S.day), (el) => T.table(el, {
    label: "Every flagged name", key: (r) => r.t, href: (r) => href(r.t), said: (r) => r.t + ", " + F.money(r.prem) + ". Opens its page.", scroll: true, sorts: true,
    cols: () => [cell.name({ min: 110, fr: 1.4 }), cell.text((r) => F.money(r.prem), { k: "pr", t: "Flagged", min: 60, by: (r) => r.prem }), cell.range((r) => ({ v: r.lean, lo: r.lo, hi: r.hi }), { min: 70, half: 1 }), cell.text((r) => String(r.n), { k: "n", t: "Windows", min: 52, by: (r) => r.n })],
  }).set(names(S.list))));

  let over = null;
  const REST = ["Above the line bullish, below it bearish, by convention; length is premium.", "Above bullish, below bearish; length is premium.", "Above bullish, below bearish."];
  function drawSky(el, W, H) {
    const G = S.G = S.day && S.list.length ? scene(S.list, W, H, S.day, F) : null;
    over = null;
    if (S.why) el.replaceChildren(h("p", { class: "pw-none", "data-empty": S.state }, S.why));
    if (!G) return;
    const total = sums(S.list), svg = L.svgIn(el, W, H, S.list.length + " flagged windows by start time. Bullish premium stands above the line, " + F.money(total.up) + ", and bearish below it, " + F.money(total.down) + ". The list holds every one."), y = (v) => Math.round(v) + 0.5;
    for (const q of G.rungs) { s("path", { class: "lx-hair", d: "M0 " + y(q.y) + "H" + W }, svg); s("text", { class: "lx-tx-3", x: 14, y: L.f1(q.y + (q.v > 0 ? -4 : 11)), text: F.scaled(Math.abs(q.v), () => 0, "$") }, svg); }
    for (const q of G.hours) s("text", { class: "lx-tx-3", x: L.f1(clamp(q.x, 14, W - 22)), y: H - 5, "text-anchor": "middle", text: q.text }, svg);
    const here = F.axis(Date.now(), S.day);
    if (here !== null && here > G.from && here < G.to) s("path", { class: "lx-ref", d: "M" + y(G.X(here)) + " " + G.pad.t + "V" + (H - G.pad.b) }, svg);
    const dims = (m) => S.want !== null && !lit(m.r), stems = (part) => G.marks.filter((m) => !dims(m)).map(part).join(""), quiet = G.marks.filter(dims);
    if (quiet.length) s("path", { d: quiet.map((m) => "M" + L.f1(m.x) + " " + L.f1(m.y0) + "V" + L.f1(m.y3)).join(""), stroke: "var(--label-4)", "stroke-width": 1, "stroke-opacity": 0.5, fill: "none" }, svg);
    s("path", { d: stems((m) => (m.r.none > 0 ? "M" + L.f1(m.x) + " " + L.f1(m.y0) + "V" + L.f1(m.y1) + "M" + L.f1(m.x) + " " + L.f1(m.y2) + "V" + L.f1(m.y3) : "")), stroke: "var(--label-3)", "stroke-width": 1, fill: "none" }, svg);
    for (const [tone, a, b, has] of [["up", "y1", null, (r) => r.up > 0], ["down", null, "y2", (r) => r.down > 0]]) s("path", { d: stems((m) => (has(m.r) ? "M" + L.f1(m.x) + " " + L.f1(G.mid) + "V" + L.f1(m[a || b]) : "")), stroke: L.hue(tone), "stroke-width": 1.5, "stroke-opacity": 0.85, fill: "none" }, svg);
    s("path", { class: "lx-rule-m", d: "M0 " + y(G.mid) + "H" + W }, svg);
    const g = L.canvasIn(el, W, H);
    for (const m of G.marks) if (!dims(m)) { L.light(g, m.x, m.y, m.s, { tone: m.tone, k: m.k, hollow: m.hollow }); if (m.hollow) L.light(g, m.x, m.y3, m.s, { tone: m.tone, k: m.k, hollow: true }); }
    const top = L.svgIn(el, W, H, "");
    top.classList.add("pw-over");
    if (G.pad.r > 60) for (const [text, v, tone] of [["Bullish", total.up, "up"], ["Bearish", total.down, "down"]]) { const at = tone === "up" ? G.mid - 24 : G.mid + 18; s("text", { class: "lx-tx-" + tone, x: W - 14, y: L.f1(at), "text-anchor": "end", text }, top); s("text", { class: "lx-tx-2", x: W - 14, y: L.f1(at + 14), "text-anchor": "end", text: F.money(v) }, top); }
    if (G.line.length) {
      const end = G.line[G.line.length - 1], d = "M" + L.f1(G.X(G.from)) + " " + L.f1(G.B(0)) + G.line.map((q) => "H" + L.f1(q.x) + "V" + L.f1(q.y)).join(""), tone = L.toneOf(end.v);
      s("path", { class: "lx-hair", d: "M0 " + y(G.B(0)) + "H" + W }, top);
      s("path", { d: d + "V" + L.f1(G.B(0)) + "Z", fill: L.hue(tone), "fill-opacity": 0.12 }, top);
      L.beam(top, d, { tone: "white", w: 1.4, k: 0.5 });
      L.point(top, end.x, end.y, { tone, r: 2.4, k: 1 });
      const beside = W - end.x > 130, head = H - G.pad.b - G.low - 5, x = beside ? end.x + 10 : 20 + textWide("Running balance", 11), yy = beside ? clamp(end.y, H - G.pad.b - G.low + 12, H - G.pad.b - 6) : head;
      s("text", { class: "lx-tx-3", x: 14, y: L.f1(head), text: "Running balance" }, top);
      s("text", { class: "lx-tx-" + (tone === "flat" ? "2" : tone), x: L.f1(x), y: L.f1(yy), text: F.money(end.v, true) }, top);
    }
    for (const q of labels(S.want === null ? G.marks : G.marks.filter((m) => lit(m.r)), W - G.pad.r + 8, (t) => textWide(t, 11), W > 1600 ? 14 : W > 700 ? 9 : 4)) s("text", { class: "lx-tx-2", x: L.f1(q.x), y: L.f1(q.y), text: q.m.r.t }, top);
    over = s("g", null, top);
    aim(S.hot && G.marks.find((m) => m.r.key === S.hot) || null);
  }

  function aim(m) {
    S.hot = m ? m.r.key : null;
    at.read.replaceChildren(...(m ? [h("b", null, m.r.t), " " + contract(m.r) + ", " + F.money(m.r.prem) + ", " + leanSaid(m.r) + ", " + F.time(m.r.at)] : [REST[at.sky.clientWidth > 620 ? 0 : at.sky.clientWidth > 420 ? 1 : 2]]));
    at.read.toggleAttribute("data-on", Boolean(m));
    near(m ? m.r.t : null, m ? m.r.key : null);
    if (!over || !S.G) return;
    over.replaceChildren();
    if (!m) return;
    s("path", { class: "lx-ref", d: "M" + L.f1(m.x) + " " + S.G.pad.t + "V" + (at.sky.clientHeight - S.G.pad.b) }, over);
    s("circle", { class: "pw-ring", cx: L.f1(m.x), cy: L.f1(m.y), r: L.f1(m.s + 4) }, over);
  }
  function near(t, key) {
    const now = t === null ? null : t + "|" + (key || "");
    if (now === S.near || !table) return;
    S.near = now;
    for (const [list, same] of [[table, (r) => (key ? r.key === key : r.t === t)], [people, (r) => r.t === t]]) { const rows = list.rows; list.root.querySelectorAll(".lx-tb > .lx-tr").forEach((el, i) => T.attr(el, "data-near", t !== null && rows[i] && same(rows[i]) ? "1" : null)); }
  }
  function survey(r) {
    aim(null);
    if (!r || !over || !S.G) return;
    for (const m of S.G.marks) if (m.r.t === r.t) s("circle", { class: "pw-ring", cx: L.f1(m.x), cy: L.f1(m.y), r: L.f1(m.s + 3) }, over);
    at.read.replaceChildren(h("b", null, r.t), " " + F.money(r.prem) + " in " + r.n + (r.n === 1 ? " window" : " windows") + ", " + (r.lo > 0 ? "bullish by convention" : r.hi < 0 ? "bearish by convention" : "no clear side"));
    at.read.toggleAttribute("data-on", true);
    near(r.t, null);
  }
  const nearest = (e, reach) => {
    if (!S.G) return null;
    const b = at.sky.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best = null, d = reach * reach;
    for (const m of S.G.marks) { const lo = Math.min(m.y0, m.y3), hi = Math.max(m.y0, m.y3), dy = y < lo ? lo - y : y > hi ? y - hi : 0, q = (m.x - x) ** 2 * 4 + dy ** 2; if (q < d) { d = q; best = m; } }
    return best;
  };
  at.sky.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") aim(nearest(e, 40)); });
  at.sky.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") aim(null); });
  at.sky.addEventListener("click", (e) => {
    const m = nearest(e, coarse.matches ? 28 : 40);
    if (coarse.matches && (!m || S.hot !== m.r.key)) { aim(m); return; }
    if (!m) { pick(null, true); return; }
    if (popped) pick(m.r.t, true); else location.assign(href(m.r.t));
  });
  const stage = L ? L.stage(at.sky, drawSky) : null;

  function pick(t, lift) {
    if (t === S.want && lift === Boolean(S.lift)) return;
    const changed = t !== S.want;
    S.want = t;
    S.lift = lift ? t : null;
    paint();
    if (changed && t !== null && linked) K.emit(OWNER, { kind: "ticker", value: t, source: "now" });
  }

  const seg = UI.segmented("Order of the list", [{ label: "Newest" }, { label: "Largest" }], (i) => { S.by = i ? "large" : "new"; paint(); }, 0);
  at.seg.append(seg);

  function paint() {
    if (S.state !== "ok" || !table) return;
    const list = S.list, now = Date.now();
    S.top = Math.max(0, ...list.map((r) => r.prem || 0));
    table.set(order(list, S.by, S.lift));
    const who = names(list);
    people.set(S.lift ? who.filter((r) => r.t === S.lift).concat(who.filter((r) => r.t !== S.lift)) : who);
    chosen();
    at.nmeta.textContent = who.length === 1 ? "1 name" : who.length + " names";
    const words = (parts) => parts.map(([text, strong]) => (strong ? h("b", null, text) : text)), top = list.reduce((a, b) => ((b.prem || 0) > (a.prem || 0) ? b : a));
    at.say.replaceChildren(...words(balance(list, F)));
    const run = running(list), held = run.since !== null && Math.max(...run.steps.map((q) => q.at)) - run.since >= RECENT_MS ? [[run.side > 0 ? "Bullish" : "Bearish"], [" since "], [F.time(run.since, false), 1], [". "]] : [];
    at.last.replaceChildren(...words(held), ...words(lately(list, now, F) || (top.prem === null ? [] : [["Largest: "], [top.t + " " + contract(top), 1], [", " + F.money(top.prem) + "."]])));
    at.meta.textContent = [F.day(S.day), carried(), S.since ? "and " + S.since + " since" : null].filter(Boolean).join(" \u00b7 ");
    if (stage) stage.set(drawSky);
  }

  function gather() {
    const kept = S.base ? S.base.rows : [], day = S.base ? S.base.sessionDate : null, own = shape(kept, F);
    const live = shape([...S.live.values()], F), later = live.map((r) => (r.at === null ? null : F.etDay(r.at))).filter((d) => d && (!day || d > day)).sort().pop() || null;
    const held = new Map((later ? [] : own).map((r) => [r.key, r]));
    let since = 0;
    for (const r of live) {
      if ((later || day) !== (r.at === null ? null : F.etDay(r.at))) continue;
      const was = held.get(r.key);
      if (!was) since += 1;
      if (!was || (r.prem || 0) > (was.prem || 0)) held.set(r.key, was ? { ...r, i: was.i } : { ...r, i: 1e6 + r.i });
    }
    S.day = later || day || (own.length && own[0].at !== null ? F.etDay(Math.max(...own.map((r) => r.at || 0))) : null);
    S.since = since;
    S.list = [...held.values()];
  }

  function quiet(state, title, why) {
    S.state = state;
    S.list = [];
    at.root.dataset.state = state;
    at.say.replaceChildren(title);
    at.last.textContent = "";
    at.meta.textContent = "";
    at.count.textContent = "";
    at.status.textContent = title + " " + why;
    at.more.hidden = at.nmore.hidden = at.clear.hidden = true;
    if (table) { table.set([]); people.set([]); }
    S.G = null;
    S.why = why;
    at.sky.replaceChildren(h("p", { class: "pw-none", "data-empty": state }, why));
    at.read.textContent = "";
  }

  function show() {
    gather();
    if (!S.list.length) { quiet("empty", "Nothing is flagged in this read.", "A quiet market, not a failure."); return; }
    S.state = "ok";
    S.why = null;
    at.root.dataset.state = "ok";
    paint();
    const b = S.base || {}, last = Math.max(0, ...S.list.map((r) => r.at || 0)), far = last > 0 && F.trtDay(last) !== F.trtDay(b.readAt), when = F.when(b.readAt, far ? null : Date.now()), kept = carried();
    at.status.textContent = (S.list.length === 1 ? "1 flagged window" : S.list.length + " flagged windows") + (when ? " read " + when : "") + (when && far ? ", newest window from " + F.day(F.trtDay(last)) : "") + (S.by === "new" ? ", newest first." : ", largest premium first.") + (kept ? " The " + kept + "." : "");
  }

  function arrive(rows, whole) {
    const had = new Set(S.list.map((r) => r.key)), stamp = performance.now();
    let top = null;
    for (const row of rows) {
      if (!row || typeof row.t !== "string") continue;
      const k = keyOf(row), was = S.live.get(k);
      if (!was || (num(row.prem) || 0) >= (num(was.prem) || 0)) { S.live.delete(k); S.live.set(k, row); }
      if (!whole && !had.has(k) && !was) { S.arrived.set(k, stamp); if (!top || (num(row.prem) || 0) > (num(top.prem) || 0)) top = row; }
    }
    while (S.live.size > LIVE_CAP) S.live.delete(S.live.keys().next().value);
    if (S.state !== "ok" && !S.live.size) return;
    show();
    if (top && num(top.prem) >= 1e6) document.title = top.t + " " + F.money(num(top.prem)) + " \u00b7 Flagged now";
    setTimeout(() => { const old = performance.now() - ARRIVED_MS; for (const [k, t] of S.arrived) if (t <= old) S.arrived.delete(k); if (S.state === "ok" && table) table.paint(); }, ARRIVED_MS + 60);
  }

  function pull() {
    if (document.hidden) return Promise.resolve();
    return fetch("/api/flows/flowalerts", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((res) => {
      if (res.status === 401) { location.replace("/flows/"); return null; }
      if (!res.ok) throw Error("HTTP " + res.status);
      const ff = typeof UI.freshFrom === "function" ? UI.freshFrom(res) : null;
      return res.json().then((body) => ({ body, ff }));
    }).then((got) => {
      if (!got) return;
      const { body, ff } = got;
      if (!body || typeof body !== "object") throw Error("not a payload");
      UI.freshness({ ...(ff ? { ff } : {}), readAt: body.readAt, sessionDate: body.sessionDate, generatedAt: body.generatedAt, source: "live:alerts" });
      if (body.status === "pending") { quiet("pending", "Nothing is published yet.", "The windows arrive once the session has begun."); return; }
      if (!Array.isArray(body.rows)) throw Error("no rows in the answer");
      S.base = body;
      for (const [k, r] of S.live) { const t = instant(r.spanStart), read = instant(body.readAt); if (t !== null && read !== null && t < read - 6e5) S.live.delete(k); }
      show();
    }).catch((error) => { if (S.state === "ok") return; quiet("unavailable", "The windows could not be read.", (error && error.message ? error.message : "The request did not complete") + ". The page asks again by itself."); });
  }

  if (!L || !T) { quiet("unavailable", "This window needs the current design.", "Open it again from Home."); return; }
  at.read.textContent = "";

  const K = UI.link, linked = Boolean(K && typeof K.join === "function" && typeof K.emit === "function");
  if (linked) K.join(OWNER, {
    kinds: ["ticker"],
    on(sel) {
      if (!sel || sel.kind !== "ticker" || typeof sel.value !== "string" || !sel.value) return;
      S.want = sel.value;
      S.lift = sel.value;
      paint();
      const n = S.list.filter((r) => r.t === sel.value).length;
      at.status.textContent = sel.value + (n ? ": " + n + (n === 1 ? " window, first in the list." : " windows, first in the list.") : " has no window in this list.");
    },
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && S.want !== null && !document.querySelector("dialog[open], :popover-open")) pick(null, true); });

  if (UI.asset && typeof UI.asset.load === "function") UI.asset.load().catch(() => {});
  const rt = UI.rt && typeof UI.rt.connect === "function" ? UI.rt.connect({ topics: ["fl"] }) : null;
  if (rt && typeof rt.on === "function") rt.on("fl", (c) => { if (c && Array.isArray(c.rows) && c.rows.length) arrive(c.rows, c.snap === true); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(); });
  setInterval(() => { if (S.state === "ok") paint(); else pull(); }, 60000);
  pull().then(() => { if (typeof UI.heartbeat === "function") UI.heartbeat({ keys: ["alerts"], nightly: ["flowalerts"], page: "now", onChange: (changed) => { if (changed.some((k) => k === "live:alerts" || k === "flowalerts")) pull(); } }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (stage) stage.redraw(); });
})();
