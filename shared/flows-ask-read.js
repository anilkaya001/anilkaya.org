import { EMPTY_TABLE, namesIn } from "./flows-ask-read-names.js";
import { COMMON, EVENT_SAID, GLUE, HORIZONS, MONTH_SESSIONS, wordSet, SECTOR_PARTS } from "./flows-ask-read-words.js";
import { marksIn, numbersIn, raresIn, tokenize } from "./flows-ask-read-toks.js";
import { soFar, weekBefore, whensIn, yearBefore } from "./flows-ask-read-when.js";
import { rowOf } from "./flows-ask-row.js";
import { addSessions, covered } from "./flows-calendar.js";

export const MARKET = "SPY";
const QUIET = wordSet("numbers comes out due anywhere lol lmao bro dude man mate yolo pls folk people folks date dates ahead upcoming coming soon scheduled happens happen happening done today's yet far big much many long kinds types please currently actually anything something thats theres stand stands number figure figures data info information update updates status detail situation picture question answer worth total side sides hows whose per each time day days session sessions trading trader traders investor investors compared next");
const NAMING = /^(?:on|for|of|in|about|is|are|does|did|do|will|can|could|vs|versus|compare)$/;
const STARTS = wordSet("what whats which who whos how hows is are where wheres will does do did when whens chance chances odds probability likelihood should can has have compare show tell give explain why are");
const PRONOUN = wordSet("it its they them their he she that this these those");
const FUTURE = wordSet("will gonna wont");
const WIDE_TERMS = wordSet("breadth pc pcPrem ivmed capTide bias tiltAll odteShare topFive tideHour netCalls netPuts odte");
const SOFT_TAGS = wordSet("all define wide new option price strike");
const THEME = Object.freeze({ oil: "Energy", "natural gas": "Energy", gold: "Basic Materials", silver: "Basic Materials", "gold miners": "Basic Materials", "junior gold miners": "Basic Materials", "silver miners": "Basic Materials", "copper miners": "Basic Materials" });
const VOL_KEYS = wordSet("dIv1d ivp vrp rv20 ts");
const WISHED = /^(?:buy|buys|buying|own|owning|sell|selling|hold|holding|invest|investing|trade|trades|trading|short|shorting|long|pick|picks|play|plays|setup|setups|idea|ideas|value|to|for)$/;
const SUPER = /(?:(?:^| )(?!interest)[a-z]+est|most|top|least|leaders?|heavily|heaviest|max|maximum|min|minimum|leading)$/;
const WILD = /^(?:crash|collapse|plunge|crater|tank|moon|soar|skyrocket|explode)/;
const LOOKED = /^(?:has|have|had|did|done|was|were|been|performed|performance|performing|returned|return|returns)$/;
const clean = (s) => String(s).replace(/\s+/g, " ").trim();
const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k);

function clausesOf(toks, items) {
  const cuts = [0], n = toks.length, content = (a, b) => items.some((x) => x.i >= a && x.j <= b && x.type !== "when");
  const named = (p) => items.find((x) => x.type === "name" && x.i === p), level = (a, b) => items.some((x) => x.type === "num" && x.i >= a && x.j <= b && /^(?:price|pct|span|pcts)$/.test(x.kind));
  for (let k = 1; k < n; k++) {
    const last = cuts[cuts.length - 1], before = toks[k - 1], w = toks[k].w, told = /^(?:what|whats|explain|define|meaning)$/.test(toks[last].w) && k - last >= 2;
    if (/[?;]|[.!](?!\d)/.test(before.stop) && (told || content(last, k))) { cuts.push(k); continue; }
    const link = /^(?:and|also|then|plus|but|or)$/.test(w), next = link ? k + 1 + (link && /^(?:also|then)$/.test(toks[k + 1] ? toks[k + 1].w : "") ? 1 : 0) : before.stop.includes(",") ? k : -1;
    if (next < 0 || next >= n || !(told || content(last, k))) continue;
    const start = STARTS.has(toks[next].w) && !(w === "or" && /^(?:is|are|do|does)$/.test(toks[next].w) === false && toks[next].w !== "what");
    const rest = n;
    if (start && content(next, rest) && (told || items.some((x) => x.i >= last && x.j <= k && x.type !== "name" && x.type !== "when"))) { cuts.push(next); continue; }
    if (named(next) && level(last, k) && level(next, rest)) cuts.push(next);
  }
  return cuts.map((a, i) => [a, i + 1 < cuts.length ? cuts[i + 1] : n]).filter(([a, b]) => b > a);
}

const BROAD = new Set(["event", "drug", "tide", "sectors", "moved", "board", "ledger", "notes", "market"]), OWN = new Set(["wall", "gamma", "iv", "smile", "flow", "report", "partners", "measure", "beta", "expected"]);
const VOLS = new Set(["iv30", "ivp", "rv20", "vrp", "ts", "dIv1d", "dIv1w"]), HINGE = /^(?:after|before|into|through|around|during|until|till|post|pre|on)$/, LINK = /^(?:and|also|plus|then)$/;

function topicOf(x) {
  if (x.type === "num") return /^(?:price|pct|span|pcts)$/.test(x.kind) ? { f: "level", level: true } : null;
  if (x.type !== "mark") return null;
  for (const [t, v] of x.tags) {
    if (BROAD.has(t)) return { f: t === "event" ? t + v : t, broad: true };
    if (OWN.has(t)) return { f: t === "iv" || t === "measure" && VOLS.has(v) ? "vol" : t === "measure" || t === "wall" ? t + v : t };
  }
  return null;
}

function topicCuts(toks, items, a, b) {
  const list = items.filter((x) => x.i >= a && x.j <= b), names = list.filter((x) => x.type === "name"), tops = list.map((x) => ({ x, t: topicOf(x) })).filter((x) => x.t).sort((p, q) => p.x.i - q.x.i), cuts = [a];
  if (tops.length < 2 || range(a, b).some((k) => /^(?:compare|vs|versus)$/.test(toks[k].w))) return [{ a, b, given: null }];
  const hinged = (x) => { let k = x.i - 1; while (k >= a && /^(?:the|its|their|next|this)$/.test(toks[k].w)) k--; return k >= a && HINGE.test(toks[k].w); };
  for (let k = 1; k < tops.length && cuts.length < 3; k++) {
    const p = tops[k - 1], q = tops[k];
    if (p.t.f === q.t.f || !names.length && !p.t.broad && !q.t.broad || q.t.level && !p.t.broad || /^(?:report|expected)$/.test(p.t.f) && /^(?:report|expected)$/.test(q.t.f) || hinged(p.x)) continue;
    let at = -1;
    for (let i = p.x.j; i <= q.x.i && at < 0; i++) at = toks[i - 1].stop.includes(",") ? i : i < q.x.i && LINK.test(toks[i].w) ? i + 1 : -1;
    if (at > cuts[cuts.length - 1] && at <= q.x.i) cuts.push(at);
  }
  const parts = cuts.map((from, i) => ({ a: from, b: i + 1 < cuts.length ? cuts[i + 1] : b })), own = (c) => names.filter((x) => x.i >= c.a && x.j <= c.b);
  return parts.map((c, i) => {
    if (parts.length === 1 || own(c).length || tops.some((x) => x.x.i >= c.a && x.x.j <= c.b && x.t.broad)) return { ...c, given: null };
    const from = parts.slice(0, i).reverse().concat(parts.slice(i + 1)).find((x) => own(x).length);
    return { ...c, given: from ? own(from) : null };
  }).map((c) => ({ ...c, group: parts.length > 1 ? a : null }));
}

const OWNED = /^(?:i|im|am|my|own|have|ive|hold|holding|bought|buying|sold|selling|short|long|about|around|avg|average|cost|basis|paid|entry|entered|got|in|at|of|is|for|was|@|the|a)$/;
function struckRanges(toks, a, b, marks, whens, hits, held) {
  const out = held.map((x) => { let i = x.i, j = x.j; const named = (k) => hits.some((h) => k >= h.i && k < h.j) || whens.some((w) => k >= w.i && k < w.j); while (i > a && OWNED.test(toks[i - 1].w) && !named(i - 1) && !/[,;?!]/.test(toks[i - 1].stop || "")) i--; if (j < b && /^(?:shares?|shs|contracts?|lots?)$/.test(toks[j].w)) j++; return [i, j, "held"]; }), has = (m, tag) => m.tags.some(([t]) => t === tag), supposed = range(a, b).find((k) => /^(?:do|does|mean|means|happen|happens)$/.test(toks[k].w) && k + 1 < b && /^(?:to|for)$/.test(toks[k + 1].w));
  if (supposed !== undefined && /^(?:what|how)$/.test(toks[a].w) && /^(?:would|will|could|might|does|do|did|can)$/.test(toks[a + 1] ? toks[a + 1].w : "") && supposed > a + 2) out.push([a, supposed + 1, "cond"]);
  for (const m of marks) {
    if (out.some(([x, y]) => m.i >= x && m.i < y)) continue;
    if (has(m, "cond")) {
      let e = m.j;
      while (e < b && !/[,;?]/.test(toks[e - 1].stop) && !(e > m.j + 1 && STARTS.has(toks[e].w) && !/^(?:is|are|does|do|did|has|have|can|will)$/.test(toks[e].w)) && !(m.i > a && whens.some((w) => w.i === e && w.j === b && /^(?:by|before)$/.test(toks[e].w)))) e++;
      const told = hits.some((h) => h.i >= m.j && h.j <= e) && !hits.some((h) => h.j <= m.i || h.i >= e), lead = range(a, m.i).every((k) => /^(?:and|so|but|what|whats|how|happens|happen|would|about)$/.test(toks[k].w)) ? a : m.i;
      out.push(told ? [lead, m.j, "cond"] : [m.i, e, "cond"]);
    } else if (has(m, "exc")) {
      let e = m.j;
      while (e < b && !/[,;?]/.test(toks[e - 1].stop) && !whens.some((w) => w.i === e)) e++;
      out.push([m.i, e, "exc"]);
    }
  }
  return out;
}

const sessionsTo = (today, to) => { if (!covered(today) || !covered(to)) return null; for (let k = 0; k <= 300; k++) if (addSessions(today, k) >= to) return k; return null; };

function frame(ctx, a, b, shared) {
  const { toks, today, subject, keyOf, titleOf } = ctx, inside = (x) => x.i >= a && x.j <= b;
  const allMarks = ctx.marks.filter(inside), struck = struckRanges(toks, a, b, allMarks, ctx.whens.filter(inside), ctx.hits.filter(inside), ctx.nums.filter((x) => inside(x) && x.kind === "held")), out = (x) => struck.some(([p, q]) => x.i >= p && x.j <= q);
  const marks = allMarks.filter((m) => !out(m)), whens = ctx.whens.filter((x) => inside(x) && !out(x)), nums = ctx.nums.filter((x) => inside(x) && !out(x) && x.kind !== "central"), middle = ctx.nums.find((x) => inside(x) && !out(x) && x.kind === "central") || null, hits = ctx.hits.filter((x) => inside(x) && !out(x)), lost = ctx.lost.filter((x) => inside(x) && !out(x));
  const used = new Set(), eat = (x) => { if (x) { for (let k = x.i; k < x.j; k++) used.add(k); if (x.lead !== undefined) used.add(x.lead); } }, tagsOf = (m) => m.tags.map(([t]) => t), of = (...tags) => marks.filter((m) => m.tags.some(([t]) => tags.includes(t))), is = (...tags) => of(...tags).length > 0, val = (m, tag) => (m.tags.find(([t]) => t === tag) || [])[1];
  const word = (k) => (k >= a && k < b ? toks[k].w : ""), use = (...tags) => of(...tags).forEach(eat), openNeg = (m) => m.i === a && /^(?:isnt|arent|wont|doesnt|didnt|dont|cant|couldnt|wouldnt|shouldnt|hasnt|havent|aint)$/.test(word(a));
  hits.forEach(eat); lost.forEach(eat);
  const negs = of("neg").filter((m) => !openNeg(m)), rawWhen = whens.filter((w) => !w.when.dte || true);
  const pronoun = range(a, b).some((k) => !used.has(k) && PRONOUN.has(toks[k].w) && !whens.some((w) => k >= w.i && k < w.j) && !struck.some(([p, q]) => k >= p && k < q));
  const name = (h) => ({ t: h.t, state: "read", i: h.i, j: h.j, ...(h.index ? { index: h.index } : {}), ...(h.alias ? { alias: h.alias } : {}), ...(h.word ? { word: h.word } : {}), ...(h.typo ? { typo: true } : {}), ...(h.rivals && h.rivals.length ? { rivals: h.rivals } : {}) });
  let names = [];
  for (const h of hits) if (!names.some((x) => x.t === h.t && x.index === h.index)) names.push(name(h));
  if (!names.length && !lost.length && shared.given) names = shared.given.map((h) => ({ ...name(h), i: undefined, j: undefined }));
  names = names.slice(0, 4);
  const theme = names.length === 1 && names[0].alias && Object.hasOwn(THEME, names[0].alias) && word(names[0].i - 1) === "in" && marks.some((m) => SUPER.test(m.text)) ? THEME[names[0].alias] : null;
  if (theme) names = [];
  const carried = shared.names.length ? shared.names.map((x) => ({ ...x, state: pronoun ? "read" : "assumed", i: undefined, j: undefined })) : subject ? [{ t: subject, state: "assumed" }] : [];
  const known = (k) => used.has(k) || GLUE.has(toks[k].w) || QUIET.has(toks[k].w) || COMMON.has(toks[k].w) || marks.some((m) => k >= m.i && k < m.j) || whens.some((w) => k >= w.i && k < w.j) || nums.some((x) => k >= x.i && k < x.j) || struck.some(([p, q]) => k >= p && k < q);
  const beside = (k) => k === a || NAMING.test(word(k - 1)) || marks.some((m) => m.j === k || m.i === k + 1), odd = !names.length && !pronoun && range(a, b).some((k) => /^[a-z]{2,}$/.test(toks[k].w) && (toks[k].w.length <= 5 || toks[k].cap) && !known(k) && beside(k)) || !names.length && !pronoun && b - a > 1 && /^(?:on|for|of|about|in)$/.test(word(b - 2)) && COMMON.has(word(b - 1)) && !GLUE.has(word(b - 1)) && !QUIET.has(word(b - 1)) && ctx.table.at.has(word(b - 1).toUpperCase()) && ![...marks, ...whens, ...nums].some((x) => b - 1 >= x.i && b - 1 < x.j);
  const one = (fallback = null) => names[0] || (odd ? null : carried[0] || (fallback ? { t: fallback, state: "assumed" } : null)), who1 = (fallback = null) => { const x = one(fallback); return x ? [x] : []; };
  const askOf = (kind, o = {}) => ({ kind, names: [], when: null, ...o });
  const date = (o = {}) => { const w = rawWhen.find((x) => !used.has(x.j - 1) && (!x.when.past || o.past) && !(x.when.dte && o.nodte)); if (w) { eat(w); return w.when; } return null; };
  const ahead = (w) => Boolean(today && w && w.kind === "day" && !w.past && w.how !== "by" && w.from > today && /^(?:Mon|Tue|Wed|Thu|Fri) /.test(w.text)), gone = () => { const w = date({ past: true, nodte: true }); return ahead(w) ? weekBefore(w, today) : w && today ? soFar(w, today) : w; };
  const today1 = () => { const w = whens.find((x) => x.when.kind === "today" && !x.when.dte && !used.has(x.j - 1)); if (w) { eat(w); return w.when; } return null; };
  const back1 = () => { const w = whens.find((x) => x.when.past && x.when.from === x.when.to && !used.has(x.j - 1)); if (w) { eat(w); return w.when; } return null; }, ago1 = () => { const w = whens.find((x) => ahead(x.when) && !used.has(x.j - 1)); if (w) { eat(w); return weekBefore(w.when, today); } return null; }, now1 = () => { const w = whens.find((x) => x.when.kind === "day" && x.when.from === today && x.when.to === today && !used.has(x.j - 1)); if (w) { eat(w); return { kind: "today", from: today, to: today, aim: today, text: "today", how: null }; } return null; }, day1 = () => now1() || back1() || today1() || ago1();
  const wide = is("wide", "gainers") || range(a, b).some((k) => /^(?:most|top)$/.test(toks[k].w));
  const sectorHit = names.length ? null : of("sector")[0] || null, sector = sectorHit ? val(sectorHit, "sector") : theme;
  const right = is("call") === is("put") ? null : is("call") ? "C" : "P";
  const priced = nums.filter((x) => /^(?:price|span|strike)$/.test(x.kind)), pcts = nums.filter((x) => /^(?:pct|pcts)$/.test(x.kind) && !/^(?:otm|itm|out|in)$/.test(/^(?:out|in)$/.test(word(x.j)) && word(x.j + 2) !== "money" && word(x.j + 1) !== "money" && word(x.j + 3) !== "money" ? "" : word(x.j))), future = range(a, b).some((k) => FUTURE.has(toks[k].w)) || /\bgoing to\b/.test(range(a, b).map(word).join(" ")) && is("up", "down"), past = /^(?:has|have|did|was|were|had)$/.test(word(a)) || is("cause");
  const asks = [], spare = new Set();
  const mine = !names.length && !lost.length && !odd && carried.length > 0 && !shared.names.length && !wide && !sector && !is("market", "sectors", "tide", "board", "moved", "gainers", "macro", "event", "drug", "ledger", "notes", "define", "day") && !marks.some((m) => SUPER.test(m.text) || tagsOf(m).includes("high") || tagsOf(m).includes("low")) && b - a <= 4 && !STARTS.has(word(a)) && !whens.some((w) => w.when.kind !== "today");
  if (mine && is("flow", "call", "put", "measure", "beta", "price", "report", "iv", "value", "gamma", "shortgamma", "smile", "partners", "expected")) names = [{ ...carried[0], state: "assumed" }];
  const nameless = !names.length && !lost.length;

  function strikeOf() {
    const osi = ctx.osi.find(inside);
    if (osi) { eat(osi); return { strike: osi.strike, right: osi.right, when: osi.when }; }
    const c = nums.find((x) => x.kind === "strike");
    if (c) return { num: c, strike: c.v, right: c.right };
    if (right === null || is("struct")) return null;
    const m = of(right === "C" ? "call" : "put")[0], p = priced.find((x) => x.kind === "price" && (x.j === m.i || x.j + 1 === m.i && /^(?:strike|dollar|dollars|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$/.test(word(x.j)) || m.j === x.i || m.j + 1 === x.i && /^(?:at|with|strike|struck|@)$/.test(word(m.j)) || whens.some((w) => x.j === w.i && w.j === m.i || m.j === w.i && w.j === x.i)));
    const far = p || is("above", "below", "chance", "finish", "touch") ? null : priced.find((x) => x.kind === "price" && x.j <= m.i && m.i - x.j <= 4 && of("strike").some((y) => y.i >= x.j && y.j <= m.i) && range(x.j, m.i).every((k) => /^(?:strike|dollar|dollars|the|on|for)$/.test(toks[k].w) || hits.some((h) => k >= h.i && k < h.j) || whens.some((w) => k >= w.i && k < w.j)));
    return p || far ? { num: p || far, mark: m, strike: (p || far).v, right } : null;
  }

  function contract() {
    const s = strikeOf(), twin = s && s.num ? nums.find((x) => x !== s.num && x.i > s.num.i && (x.kind === "strike" || x.kind === "price" && right !== null && of("call", "put").some((m) => m.i === x.j)) && range(s.num.j, x.i).some((k) => /^(?:or|and|vs|versus)$/.test(toks[k].w))) : null;
    if (!s || is("struct")) return false;
    const who = one();
    if (s.num) eat(s.num);
    use("call", "put", "option", "strike", "worthless", "inmoney", "price", "chance", "finish");
    of("define").forEach(eat);
    const when = s.when || date();
    const greek = of("greek")[0] || of("iv")[0], judged = is("value");
    if (greek) eat(greek); if (judged) use("value"); if (twin) eat(twin);
    use("iv");
    if (twin) marks.filter((m) => m.j === twin.i && tagsOf(m).includes("compare")).forEach(eat);
    for (const [strike, side] of twin ? [[s.strike, s.right], [twin.v, twin.right || s.right]] : [[s.strike, s.right]]) asks.push(askOf("contract", { names: who ? [who] : [], strike, right: side, when, ...(greek ? { greek: val(greek, "greek") || "iv" } : {}), ...(judged ? { judged: true } : {}), end: is("worthless") ? "worthless" : is("inmoney") ? "money" : null }));
    return true;
  }

  function level() {
    const before = (x, n = 3) => { for (let k = x.i - 1; k >= Math.max(a, x.i - n); k--) { const m = marks.find((y) => k >= y.i && k < y.j && y.tags.some(([t]) => /^(?:above|below|between|outside|within|either)$/.test(t))); if (m) return m; if (!GLUE.has(toks[k].w) && !/^(?:price|\$)$/.test(toks[k].w)) return null; } return null; };
    const after = (x) => marks.find((y) => y.i === x.j && y.tags.some(([t]) => /^(?:above|below|either|up|down)$/.test(t)));
    const flipped = negs.length % 2 === 1, turn = (d) => (d === null ? null : flipped ? (d === "above" ? "below" : "above") : d);
    const sideOf = (m) => (m ? (tagsOf(m).includes("above") ? "above" : tagsOf(m).includes("below") ? "below" : null) : null), prices = priced.filter((x) => x.kind === "price"), span = priced.find((x) => x.kind === "span"), up = of("up"), down = of("down"), eatNeg = () => negs.forEach(eat);
    const either = of("either")[0], within = of("within")[0], outside = of("outside")[0], between = of("between")[0];
    if (span || prices.length >= 2 && (between || outside || within || sideOf(before(prices[0])) && sideOf(before(prices[1])))) {
      const lo = span ? span.lo : Math.min(prices[0].v, prices[1].v), hi = span ? span.hi : Math.max(prices[0].v, prices[1].v);
      if (!(hi > lo)) return null;
      let far = Boolean(outside);
      if (!span) { const x = before(prices[0]), y = before(prices[1]), small = prices[0].v < prices[1].v ? sideOf(x) : sideOf(y); if (!between && !outside && !within && small === "below") far = true; eat(x); eat(y); eat(prices[0]); eat(prices[1]); } else eat(span);
      [between, outside, within].forEach(eat); eatNeg();
      return { range: { lo, hi, unit: "price", out: flipped ? !far : far } };
    }
    if (prices.length) {
      const x = prices.find((p) => before(p)) || prices[0], m = before(x) || after(x), side = sideOf(m) || x.side || null, toward = word(x.i - 1) === "to" || word(x.i - 1) === "at" && is("touch");
      const near = up.concat(down).find((y) => y.j === x.i || y.j + 1 === x.i && /^(?:a|by|another|about)$/.test(word(y.j)));
      if ((x.cash || x.points) && near && (side === null || /^(?:or|and) (?:more|higher|better|greater|up)$/.test(m.text)) && !toward) { eat(x); eat(near); eat(m); eatNeg(); return { add: (tagsOf(near).includes("up") ? 1 : -1) * x.v }; }
      if (near && !x.cash && side === null && !toward && x.v < 100) { eat(x); eat(near); eatNeg(); return { move: (tagsOf(near).includes("up") ? 1 : -1) * x.v / 100, dir: tagsOf(near).includes("up") ? "above" : "below", guess: "level" }; }
      eat(x); eat(m);
      const reach = is("touch") && !(side !== null && !of("touch").some((t) => t.i > (hits[0] ? hits[0].i : a) && t.j <= x.i && !/^(?:trade|trades) at$/.test(t.text))) || toward && (up.length || down.length || word(x.i - 1) === "to"), hold = is("stay") && side !== null;
      if (reach || hold) { of("touch", "stay").forEach(eat); up.concat(down).forEach(eat); }
      const never = negs.some((q) => q.text === "never");
      if (hold || never && side !== null) { eatNeg(); return { price: x.v, dir: turn(side), touch: true, stay: true }; }
      if (reach) { const y = prices[prices.indexOf(x) + 1], two = y && /^(?:or|and)$/.test(word(y.i - 1)) && y.i - x.j <= 2; if (two) eat(y); eatNeg(); return { price: x.v, dir: side, touch: true, ...(flipped ? { stay: true } : {}), ...(two ? { also: y.v } : {}) }; }
      if (side === null && is("stay") && !up.length && !down.length) { of("stay").forEach(eat); eatNeg(); return { price: x.v, dir: turn("above"), touch: true, stay: true, guess: "level" }; }
      if (side === null && (up.length || down.length) && up.length !== down.length) { up.concat(down).forEach(eat); eatNeg(); return { price: x.v, dir: turn(up.length ? "above" : "below") }; }
      up.concat(down).filter((q) => q.i < x.i).forEach(eat); eatNeg();
      return { price: x.v, dir: turn(side) };
    }
    if (pcts.length) {
      const x = pcts[0], m = before(x) || after(x), lost = Boolean(m) && /^los(?:es?|ing)$/.test(m.text), dirs = [up.length > 0, down.length > 0 || lost];
      if (x.kind === "pcts") { if (dirs[0] === dirs[1]) return null; eat(x); up.concat(down).forEach(eat); if (between) eat(between); return { range: dirs[0] ? { lo: x.lo, hi: x.hi, unit: "pct", out: false } : { lo: -x.hi, hi: -x.lo, unit: "pct", out: false } }; }
      const y = pcts[1], signed = (p) => p.sign || (/^(?:up|plus|higher)$/.test(word(p.i - 1)) ? 1 : /^(?:down|minus|lower)$/.test(word(p.i - 1)) ? -1 : 0), join = y && y.kind === "pct" && y.i - x.j <= 2 ? word(x.j) : "", ends = join === "to" || join === "or" || join === "and" && (between || outside) ? [signed(x) * x.v, signed(y) * y.v].sort((p, q) => p - q) : null;
      if (ends && ends[0] !== 0 && ends[1] !== 0 && ends[1] > ends[0] && (join !== "or" || ends[0] < 0 && ends[1] > 0)) { marks.filter((q) => q.i >= x.i && q.j <= y.j).concat([x, y, between, outside]).forEach(eat); range(x.i, y.j).forEach((k) => used.add(k)); up.concat(down).forEach(eat); eatNeg(); return { range: { lo: ends[0], hi: ends[1], unit: "pct", out: (Boolean(outside) || join === "or") !== flipped } }; }
      eat(x); eat(m); eatNeg();
      const two = either || word(x.i - 1) === "\u00b1" || dirs[0] && dirs[1] && !y || !dirs[0] && !dirs[1] && x.sign === 0, small = within || m && sideOf(m) === "below" && !dirs[0] && !dirs[1];
      if (word(x.i - 1) === "\u00b1") used.add(x.i - 1);
      if (within) eat(within); if (either) eat(either);
      if (small) { of("move").forEach(eat); return { range: { lo: -x.v, hi: x.v, unit: "pct", out: flipped } }; }
      if (two) { const sure = either || is("move") || word(x.i - 1) === "\u00b1" || dirs[0] && dirs[1]; of("move").forEach(eat); up.concat(down).forEach(eat); return { range: { lo: -x.v, hi: x.v, unit: "pct", out: !flipped }, ...(sure ? {} : { guess: "level" }) }; }
      const own = signed(x), rise = own ? own > 0 : dirs[0]; up.concat(down).forEach(eat); of("move").forEach(eat);
      const less = !lost && m && sideOf(m) === "below", dir = rise !== (flipped !== Boolean(less)) ? "above" : "below";
      return { move: (rise ? 1 : -1) * x.v, dir };
    }
    const last = whens.find((x) => x.when.text === "yesterday" && !used.has(x.j - 1)), edge = last && marks.find((y) => y.j <= last.i && last.i - y.j <= 1 && sideOf(y));
    if (edge) { const at = sideOf(edge); eat(edge); eat(last); range(edge.j, last.j).forEach((k) => used.add(k)); eatNeg(); return { move: 0, dir: turn(at) }; }
    const dbl = of("double")[0], half = of("halve")[0];
    const tri = of("triple")[0];
    if (dbl || tri || half) { eat(dbl || tri || half); eatNeg(); return { move: tri ? 2 : dbl ? 1 : -0.5, dir: turn(half && !dbl && !tri ? "below" : "above") }; }
    if (up.length !== down.length && (up.length === 0 || down.length === 0)) {
      const wild = !flipped && up.concat(down).some((m) => WILD.test(m.text)), rise = up.length > 0;
      up.concat(down).forEach(eat); eatNeg();
      return wild ? { move: rise ? 0.1 : -0.1, dir: rise ? "above" : "below", guess: "level" } : { move: 0, dir: turn(rise ? "above" : "below") };
    }
    return null;
  }

  function atWall() {
    const m = of("wall")[0], sides = of("above", "below").filter((x) => x.j <= m.i), side = sides.length ? (tagsOf(sides[sides.length - 1]).includes("above") ? "above" : "below") : null, flipped = negs.length % 2 === 1, wall = val(m, "wall"), hold = is("stay"), never = negs.some((q) => q.text === "never");
    eat(m); eat(sides[sides.length - 1]); of("touch", "stay").forEach(eat); negs.forEach(eat);
    const turn = (d) => (flipped && d ? (d === "above" ? "below" : "above") : d);
    if (hold) return { at: wall, dir: turn(side || (wall === "call" ? "below" : "above")), touch: true, stay: true };
    if (side && !is("touch")) return { at: wall, dir: turn(side), ...(never ? { touch: true, stay: true } : {}) };
    of("up", "down").forEach(eat);
    return { at: wall, dir: null, touch: true, ...(flipped ? { stay: true } : {}) };
  }

  function central() {
    if (!middle || names.length > 1 || is("report", "measure", "iv", "smile", "gamma")) return false;
    eat(middle); use("chance", "finish", "expected", "between", "define", "price", "option");
    asks.push(askOf("odds", { names: who1(MARKET), when: date(), verb: "finishes", verbSaid: is("finish"), central: middle.v }));
    return true;
  }

  const daily = (x) => [x.j, x.j + 1].find((k) => word(k) === "day" && !used.has(k) && (k === x.j || of("up", "down").some((m) => m.i === x.j)));

  function odds() {
    if (!names.length && !lost.length && sector || !is("chance") && (/^(?:did|was|were)$/.test(word(a)) || !future && priced.length + pcts.length > 0) && whens.some((x) => x.when.past && x.when.from === x.when.to) && whens.every((x) => x.when.past)) return false;
    const chance = is("chance"), sided = is("above", "below", "between", "outside", "within", "either"), walled = of("wall").some((m) => val(m, "wall") !== "all") && !priced.length && !pcts.length && (names.length > 0 || carried.length > 0) && !past && (chance || (future || is("finish") || whens.some((w) => !w.when.past && w.when.kind !== "today")) && (sided || is("touch", "stay"))), measured = is("measure", "iv", "gamma", "shortgamma", "smile", "sig") && !chance && !walled, group = is("wide") && !chance && !names.length;
    if (measured || group || is("moved") && !chance) return false;
    const price = priced.length > 0, pct = pcts.length > 0, market = !names.length && !lost.length && (is("market") || (chance || future) && !odd && !priced.length && !carried.length && (is("up") !== is("down") || pcts.length > 0) && !is("measure", "iv", "flow", "wide", "gamma", "report", "event", "macro") && !sector), who = names.length ? names : market ? [{ t: MARKET, state: "assumed" }] : carried.slice(0, 1);
    const up2 = is("up"), down2 = is("down"), only = names.length === 1 && priced.length === 1 && priced[0].kind === "price" && marks.length === 0 && range(a, b).every((k) => used.has(k) || GLUE.has(toks[k].w) || k === priced[0].i || whens.some((w) => k >= w.i && k < w.j));
    const level1 = price && (only || sided || is("touch", "stay", "finish", "up", "down") || chance || is("strike") || priced.some((x) => x.side || x.kind === "span" || word(x.i - 1) === "to")) || pct && (chance || sided || is("up", "down", "move", "double", "triple", "halve") || who.length);
    const tint = names.length > 0 && !past && !/^(?:is|are|was|were|did|do|does|how|hows|why|what|whats)$/.test(word(a)) && of("up", "down").some((m) => /^(?:green|red)$/.test(m.text)) && !is("measure", "iv", "flow", "wide"), overnight = names.length > 0 && (future || chance || is("finish")) && sided && whens.some((x) => x.when.text === "yesterday");
    const swing = names.length > 0 && !past && (future || chance || whens.some((x) => x.when.from > today)) && (of("either").some((m) => /^(?:up or down|down or up|higher or lower|lower or higher|green or red|red or green)$/.test(m.text)) || up2 && down2) && !is("measure", "iv", "flow", "wide", "report", "move");
    const ending = names.length > 0 && is("finish") && is("up", "down") && !past && !/^(?:how|hows|why|what|whats|where)$/.test(word(a)) && !is("measure", "iv", "flow", "wide");
    const toward = (future || chance) && is("up", "down", "double", "triple", "halve") && !past || tint || overnight || swing || ending;
    if (!level1 && !toward && !walled || past && !chance && !overnight) return false;
    if (chance && !price && !pct && is("report", "event", "macro", "drug") && !is("up", "down", "double", "triple", "halve")) return false;
    if (is("report") && !chance && !price && !pct) return false;
    const l = walled ? atWall() : swing && !price && !pct ? (use("either", "up", "down"), { move: 0, dir: null }) : level();
    if (!l) return false;
    use("chance", "finish", "strike", "price", "option", "market", "day"); of("define").forEach(eat);
    const report = of("report")[0]; let when = date();
    const edge = report ? /^(?:its|their|the|next|her|his)$/.test(word(report.i - 1)) ? word(report.i - 2) : word(report.i - 1) : "", near = /^(?:before|into|until|till|ahead|pre)$/.test(edge) || edge === "of" && word(report.i - 3) === "ahead";
    if (!when && report && (near || /^(?:after|on|over|through|by|post)$/.test(edge))) { eat(report); when = { kind: "report", from: today, to: null, aim: null, text: near ? "its report" : "after its report", how: near ? "before" : null }; range(Math.max(a, report.i - 3), report.i).filter((k) => /^(?:its|their|the|next|her|his|before|into|until|till|ahead|pre|of|after|on|over|through|by|post)$/.test(toks[k].w)).forEach((k) => used.add(k)); }
    if (!when && (tint || overnight || ending && !future && !chance)) when = { kind: "today", from: today, to: today, aim: today, text: "today", how: null, guess: true };
    const oneDay = pcts.length === 1 && l.price === undefined ? daily(pcts[0]) : undefined;
    if (oneDay !== undefined && !when && ctx.tomorrow) { used.add(oneDay); when = { ...ctx.tomorrow, guess: true }; } else if (oneDay !== undefined && when && when.kind !== "today" && when.kind !== "day") spare.add(oneDay);
    const verb = l.stay ? (l.dir ? "stays" : "never touches") : l.touch ? "touches" : "finishes", said = l.touch || is("finish"), { also, ...one } = l;
    for (const n of who.length ? who : [null]) for (const price of also === undefined ? [one.price] : [one.price, also]) asks.push(askOf("odds", { names: n ? [n] : [], when, verb, verbSaid: Boolean(said), ...one, ...(price === undefined ? {} : { price }) }));
    return true;
  }

  function structure() {
    if (!is("struct")) return false;
    if (!names.length) return false;
    const two = nums.filter((x) => x.kind === "price"), legs = nums.find((x) => /^(?:pair|span)$/.test(x.kind)) || (two.length === 2 ? { lo: two[0].v, hi: two[1].v } : null), m = of("struct").find((x) => /^(?:call |put |credit |debit )?spreads?$/.test(x.text)), way = m && (/^call/.test(m.text) ? "C" : /^put/.test(m.text) ? "P" : right);
    if (legs && m && way && !is("above", "below", "chance", "touch")) {
      if (legs.kind) eat(legs); else two.forEach(eat);
      use("price", "strike", "define", "call", "put");
      const when = date();
      for (const strike of [legs.lo, legs.hi]) asks.push(askOf("contract", { names: [names[0]], strike, right: way, when, end: null }));
      return true;
    }
    use("price", "strike", "define");
    asks.push(askOf("smile", { names: [names[0]], when: date(), door: "VIEW" }));
    return true;
  }

  const spanMark = () => {
    const n = nums.find((x) => x.kind === "count" && /^(?:day|days|session|sessions|week|weeks|month|months)$/.test(word(x.j))), spelled = marks.length && range(a, b).find((k) => /^(?:daily|weekly|monthly)$/.test(toks[k].w));
    if (n) { const per = /^w/.test(word(n.j)) ? 5 : /^m/.test(word(n.j)) ? MONTH_SESSIONS : 1; eat(n); used.add(n.j); return n.v * per; }
    if (spelled !== undefined && spelled !== false && spelled !== 0 || spelled === 0 && /^(?:daily|weekly|monthly)$/.test(word(0))) { used.add(spelled); return { daily: 1, weekly: 5, monthly: MONTH_SESSIONS }[toks[spelled].w]; }
    return null;
  };

  function horizon(any = false) {
    const near = (k) => (any ? Math.max(1, Math.min(63, k)) : HORIZONS.reduce((p, x) => (Math.abs(x - k) < Math.abs(p - k) ? x : p), HORIZONS[0]));
    const n = spanMark();
    if (n !== null) { const h = near(n); return { h, exact: h === n }; }
    const w = rawWhen.find((x) => !x.when.past);
    if (!w) return null;
    const k = w.when.n && !(w.when.unit === "day" && w.when.n > 5) && /^(?:session|day|week)$/.test(w.when.unit) ? w.when.n * (w.when.unit === "week" ? 5 : 1) : w.when.kind === "today" || w.when.text === "tomorrow" ? 1 : /week$/.test(w.when.text) ? 5 : /month$/.test(w.when.text) ? MONTH_SESSIONS : today ? sessionsTo(today, w.when.aim) : null, h = k === null ? 5 : near(k);
    if (h === k) { eat(w); return { h, exact: true }; }
    return { h, exact: false };
  }

  function expected() {
    const wide1 = names.length === 1 && !nums.length && !is("finish", "above", "below", "chance", "price") ? of("between").find((m) => /range/.test(m.text)) : null, dev = names.length === 1 && !is("chance") ? range(a, b).find((k) => /^(?:sd|sigma|deviation)$/.test(word(k)) && !used.has(k)) : undefined, e = is("expected") || Boolean(wide1) || dev !== undefined, rep = of("report")[0], r = Boolean(rep), through = r && names.length === 1 && /^(?:after|into|over|through|around|on)$/.test(word(rep.i - 1)) && !hits.some((h) => h.i === rep.i - 1) && !is("iv", "value", "flow", "measure", "gamma", "smile"), usual = r && names.length === 1 ? of("measure").find((m) => val(m, "measure") === "sig") : null;
    if (!e && !(is("move") && r && names.length === 1) && !through && !usual) return false;
    if (usual) eat(usual);
    if (!names.length && (wide || is("high", "low"))) return false;
    if (names.length > 1) return false;
    const past = !r || names.length !== 1 || is("chance") ? null : told(/^(?:last|latest|previous)$/).length ? "last" : is("high") && !is("value") && !e ? "most" : usual || told(/^(?:past|usual|usually|typically|normally|often|historically|historical|history)$/).length ? "usual" : null;
    if (past) { told(/^(?:last|latest|previous|past|usual|usually|typically|normally|often|historically|historical|history|reaction|react|reacted|did|do|does)$/).forEach((k) => used.add(k)); use("moved", "history", ...(past === "usual" ? ["up", "down"] : [])); }
    use("expected", "move", "iv", "define"); if (wide1) eat(wide1); if (e && names.length) use("up", "down"); if (dev !== undefined) { used.add(dev); if (word(dev - 1) === "standard") used.add(dev - 1); const lead = word(dev - 1) === "standard" ? dev - 2 : dev - 1; if (/^(?:1|one|a)$/.test(word(lead))) used.add(lead); }
    if (r) { use("report"); if (names.length) use("high", "low", "value", "price"); range(Math.max(a, rep.i - 3), rep.i).filter((k) => /^(?:after|into|over|through|around|on|it|they|when)$/.test(word(k)) && !hits.some((x) => k >= x.i && k < x.j)).forEach((k) => used.add(k)); }
    const h = r ? null : horizon(true);
    asks.push(askOf("move", { names: who1(MARKET), report: r, ...(past ? { past } : {}), h: r ? null : h ? h.h : 5, guess: past ? null : !r && !(h && h.exact) ? "h" : r && !e && !is("move") ? "topic" : null }));
    return true;
  }

  function orderNear(m) {
    const cand = marks.filter((x) => x !== m && !x.done && x.tags.some(([t]) => /^(?:low|high|value|gainers)$/.test(t)) && !(tagsOf(x).includes("above") && !/^top$/.test(x.text) ));
    const dist = (x) => (x.j <= m.i ? m.i - x.j : x.i - m.j + 1.5), x = cand.sort((p, q) => dist(p) - dist(q))[0];
    if (!x || dist(x) > 4) return null;
    x.done = true;
    const order = tagsOf(x).includes("low") ? "low" : "high";
    return { order, value: tagsOf(x).includes("value"), mark: x, sup: SUPER.test(x.text) };
  }

  const measureMarks = () => marks.filter((m) => m.tags.some(([t]) => /^(?:measure|iv|shortgamma)$/.test(t)) || tagsOf(m).includes("expected") && is("high", "low", "wide") || tagsOf(m).includes("gamma") && (is("wide") || is("high", "low")));

  function rank() {
    if (names.length || lost.length || is("ledger", "board", "tide", "define") && !is("high", "low", "measure") || wide && is("wall")) return false;
    let ms = measureMarks();
    if (ms.length === 1 && val(ms[0], "measure") === "sig" && nums.some((x) => x.kind === "count" && x.j === ms[0].i)) return false;
    if (!ms.length && is("mood") && is("flow") && is("wide")) { const mood = of("mood")[0], order = mood.text === "bearish" ? "low" : "high"; use("mood", "flow", "wide", "high", "option"); if (sectorHit) eat(sectorHit); asks.push(askOf("rank", { column: "tilt", order, value: false, sector })); return true; }
    const size = !ms.length && of("wide").find((m) => /^(?:companies|company|names|stocks)$/.test(m.text)), big = size && of("high", "low").find((m) => /^(?:largest|biggest|smallest)$/.test(m.text) && m.j === size.i);
    if (big) { eat(big); eat(size); if (sectorHit) eat(sectorHit); asks.push(askOf("rank", { column: "mcap", order: big.text === "smallest" ? "low" : "high", value: false, sector })); return true; }
    if (is("smile") && !ms.some((m) => tagsOf(m).includes("measure"))) return false;
    const spread = ms.length === 2 && tagsOf(ms[0]).includes("iv") && val(ms[1], "measure") === "rv20" ? marks.find((x) => x.i >= ms[0].j && x.j <= ms[1].i && tagsOf(x).some((t) => t === "above" || t === "below")) : null;
    if (spread) { ms.forEach(eat); eat(spread); use("wide", "high", "low"); if (sectorHit) eat(sectorHit); asks.push(askOf("rank", { column: "vrp", order: tagsOf(spread).includes("below") ? "low" : "high", value: false, sector })); return true; }
    const priceless = sector && is("value") && !ms.length && !is("option");
    if (priceless) { const near = of("value")[0], order = tagsOf(near).includes("low") ? "low" : "high"; eat(near); eat(sectorHit); use("wide", "high", "low"); asks.push(askOf("rank", { column: "iv30", order, value: true, sector, guess: "measure" })); return true; }
    const valued = is("value") && is("option", "call", "put") && !ms.length && (is("option") || wide), sided = valued && !is("option");
    if (valued && (wide || of("value").some((m) => SUPER.test(m.text)) || !/^(?:is|are|do|does)$/.test(word(a)))) ms = [of("option", "call", "put")[0]];
    const led = (m) => marks.some((x) => x.j === m.i && tagsOf(x).some((t) => /^(?:low|high|value)$/.test(t)));
    ms = ms.filter((m, i) => led(m) || !(tagsOf(m).includes("iv") && ms.some((y, k) => k !== i && tagsOf(y).includes("measure") && y.tags[0][1] === "ivp")));
    if (!ms.length) return false;
    const bound = marks.find((m) => tagsOf(m).some((t) => t === "above" || t === "below") && nums.some((x) => /^(?:price|pct|count)$/.test(x.kind) && x.i >= m.j && x.i - m.j <= 1)), end = bound ? (tagsOf(bound).includes("below") ? "low" : "high") : null;
    const predicate = !wide && !sector && !bound && !of("low", "high").some((m) => SUPER.test(m.text)) && (/^(?:is|are|do|does|how|hows|was|whats|what)$/.test(word(a)) || word(a) === "where" && !is("value", "up", "down")), level2 = ms.every((m) => tagsOf(m).some((t) => t === "iv" || t === "option") || tagsOf(m).includes("measure") && VOL_KEYS.has(val(m, "measure")));
    if (level2 && !wide && !sector && !bound && word(a) !== "where" && !(!predicate && ms.some((m) => tagsOf(m).includes("measure") && val(m, "measure") === "dIv1d")) && (predicate || !is("low", "high", "value"))) return false;
    if (ms.every((m) => (tagsOf(m).includes("gamma") && !tagsOf(m).includes("shortgamma")) || tagsOf(m).includes("shortgamma") && is("market")) && predicate && !is("wide")) return false;
    const shift = (m) => (tagsOf(m).includes("iv") ? marks.find((x) => !x.done && (x.j === m.i || x.i === m.j || x.i === m.j + 1 && GLUE.has(word(m.j)) || x.j === m.i - 1 && /^(?:in|of)$/.test(word(x.j))) && (tagsOf(x).some((t) => t === "up" || t === "down") && !tagsOf(x).some((t) => t === "high" || t === "low") || /^change/.test(x.text))) : null);
    const h = is("expected") && !is("measure") ? horizon() : null;
    const seen = new Set(), when = today1();
    for (const m of ms) {
      const tag = tagsOf(m), short = tag.includes("shortgamma"), column = tag.includes("measure") ? val(m, "measure") : short || tag.includes("gamma") ? "gexAdv" : "iv30", near = orderNear(m);
      const turn = shift(m);
      if (turn) {
        const week = whens.find((w) => w.when.kind === "week" && !used.has(w.j - 1)), dirOf = tagsOf(turn).includes("down") ? "low" : tagsOf(turn).includes("up") ? "high" : null, n = orderNear(m);
        eat(m); eat(turn); if (n) eat(n.mark); if (week) eat(week);
        asks.push(askOf("rank", { column: week ? "dIv1w" : "dIv1d", order: dirOf || (n ? n.order : "high"), value: false, sector }));
        continue;
      }
      if (seen.has(column)) { eat(m); continue; }
      seen.add(column);
      const same = ms.filter((x) => x === m || tagsOf(x).includes("measure") && tag.includes("measure") && val(x, "measure") === column).map((x) => x.text).join(" "), own = /oversold|put heavy|insiders? (?:selling|sellers|sales|dumping|unloading)|contango|crush|falling|down$/.test(same) ? "low" : /overbought|call heavy|inverted|backwardat|heavily|insiders? buying|squeeze|rising|up$|spike|jump|pop$|movers/.test(same) ? "high" : null;
      const order = short ? "low" : own || (near ? near.order : end || "high");
      eat(m); if (near) eat(near.mark);
      asks.push(askOf("rank", { column, order, value: Boolean(near && near.value && column === "iv30" && !tag.includes("expected")), sector, when: back1(), ...(sided ? { guess: "measure" } : {}), ...(tag.includes("expected") ? { move: h ? h.h : 5, guess: h && h.exact ? null : "h" } : {}) }));
      if (asks.length >= 2) break;
    }
    if (when) asks.forEach((q) => { q.when = when; });
    use("wide", "option", "iv"); if (sectorHit) eat(sectorHit);
    of("high", "low").filter((m) => m.done).forEach(eat);
    return true;
  }

  function typical() {
    const n = nums.find((x) => x.kind === "count" && /^(?:typical|standard|sigma|sigmas|sd|x|times)$/.test(word(x.j)));
    const sig = of("measure").find((m) => val(m, "measure") === "sig");
    if (n) { eat(n); used.add(n.j); }
    if (sig) { eat(sig); marks.filter((m) => m.j <= sig.i && sig.i - m.j <= 2 && tagsOf(m).includes("above")).forEach(eat); }
    return { k: n ? Math.max(1, Math.min(5, n.v)) : 2, guess: n ? null : "k" };
  }

  function moves() {
    if (names.length || lost.length || is("sectors") && !sector || is("iv", "smile", "gamma", "shortgamma", "expected", "ledger", "tide", "event", "report")) return false;
    if (of("measure").some((m) => !/^(?:sig|chg)$/.test(val(m, "measure")))) return false;
    if (!is("moved") && is("move") && !is("up", "down", "high", "low", "measure") && whens.some((x) => x.when.past) && word(a) === "moves") { use("move"); asks.push(askOf("moves", { side: "both", k: 2, guess: "k", when: gone() })); return true; }
    const plural = of("move").some((m) => m.text === "moves") && !is("chance") && !future;
    const counted = nums.some((x) => x.kind === "count" && /^(?:typical|standard|sigma|sigmas|sd)$/.test(word(x.j)));
    const sig = of("measure").some((m) => val(m, "measure") === "sig"), dirs = is("up") !== is("down") ? (is("up") ? "up" : "down") : "both", most = is("high") && !sig, crowd = (is("wide") || Boolean(sector) && !is("sectors")) && !is("option", "call", "put", "flow", "score", "mood", "measure") && marks.some((m) => /^(?:best|worst|strongest|weakest)$/.test(m.text)) && !range(a, b).some((k) => WISHED.test(word(k))), asked = crowd || is("moved") || is("gainers") || counted || Boolean(sector) && pcts.length > 0 && is("up", "down") || plural || sig && is("up", "down", "move") || is("up", "down") && (is("wide") || /^(?:what|which|who|whats)$/.test(word(a))) || is("measure") && of("measure").some((m) => val(m, "measure") === "chg");
    if (!asked) return false;
    const gain = of("gainers")[0], ends = new Set(of("gainers").map((m) => val(m, "gainers")));
    if (ends.size === 2 || crowd && is("high") && is("low")) { use("gainers", "wide", "high", "low"); if (sectorHit) eat(sectorHit); const when = day1(); for (const order of ["high", "low"]) asks.push(askOf("rank", { column: "chg", order, sector, when })); return true; }
    if (crowd || gain || pcts.length || most && dirs !== "both" || sector || of("measure").some((m) => val(m, "measure") === "chg")) {
      const order = gain ? val(gain, "gainers") : dirs === "down" ? "low" : is("low") && !is("high") ? "low" : "high";
      use("gainers", "up", "down", "moved", "high", "low", "wide", "move"); of("measure").filter((m) => val(m, "measure") === "chg").forEach(eat); if (sectorHit) eat(sectorHit);
      asks.push(askOf("rank", { column: "chg", order, sector, when: day1() }));
      return true;
    }
    const t = typical();
    use("moved", "up", "down", "move", "wide", "high", "market");
    const many = range(a, b).some((k) => toks[k].w === "how" && word(k + 1) === "many");
    asks.push(askOf("moves", { side: dirs, k: t.k, guess: t.guess, ...(many && t.guess === "k" ? { count: true } : {}), when: gone() }));
    return true;
  }

  function pair() {
    const list = names.length === 1 && is("compare") && pronoun && carried.length && carried[0].t !== names[0].t ? [carried[0], names[0]] : names.length === 1 && is("compare") && is("market") && names[0].t !== MARKET ? [names[0], { t: MARKET, state: "assumed" }] : names;
    if (list.length < 2) return false;
    const topic = is("beta") && list.length === 2 ? "beta" : is("gamma", "shortgamma") ? "gamma" : is("smile") ? "smile" : is("iv", "value") || of("measure").some((m) => VOL_KEYS.has(val(m, "measure"))) ? "vol" : is("expected") && !is("report") ? "vol" : is("report") ? "report" : is("flow", "call", "put") ? "flow" : is("partners") ? "partners" : null, by = topic ? null : of("measure").map((m) => val(m, "measure")).find((k) => /^(?:si|mcap|chg|tilt|sig)$/.test(k)) || (!topic && is("move") && !is("up", "down") && !nums.length ? "sig" : !topic && !is("moved", "up", "down") && !nums.length && told(/^(?:bigger|larger|smaller|biggest|largest|smallest)$/).length ? "mcap" : null), own = topic === "vol" ? of("measure").filter((m) => VOL_KEYS.has(val(m, "measure"))) : [], about = own.map((m) => val(m, "measure")).find((k) => k === "ivp" || k === "vrp") || (is("iv") && own.some((m) => val(m, "measure") === "rv20") ? "vrp" : null), judged = topic === "vol" && !about && is("value");
    use("compare", "price", "all", "wide", "high", "low", "lead"); of("measure").filter((m) => /^(?:si|mcap|chg|tilt|sig)$/.test(val(m, "measure"))).forEach(eat); if (!nums.length) use("above", "below"); if (list !== names) use("market"); if (!nums.length) use("between"); if (by === "mcap") told(/^(?:bigger|larger|smaller|biggest|largest|smallest)$/).forEach((k) => used.add(k));
    ({ gamma: () => use("gamma", "shortgamma"), smile: () => { use("smile", "steep"); }, vol: () => { use("iv", "value", "option", "expected", "move"); told(/^(?:bigger|larger|smaller)$/).forEach((k) => used.add(k)); if (!nums.length) use("up", "down"); own.filter((m) => val(m, "measure") === "iv30" || about && (val(m, "measure") === about || val(m, "measure") === "rv20")).forEach(eat); }, report: () => { use("report", "expected"); told(/^(?:first|sooner|soonest|earlier|earliest|later)$/).forEach((k) => used.add(k)); }, flow: () => use("flow", "call", "put", "option"), partners: () => use("partners", "move"), beta: () => { use("beta"); range(a, b).filter((k) => toks[k].w === "to").forEach((k) => used.add(k)); } }[topic] || (() => use("up", "down", "move", "moved")))();
    asks.push(askOf("compare", { names: list, topic, ...(by ? { by } : {}), ...(about ? { about } : {}), ...(judged ? { judged } : {}), right: topic === "flow" ? right : null, when: topic === "smile" ? date() : null }));
    return true;
  }

  function gamma() {
    if (!is("gamma", "shortgamma") || !names.length && wide && is("wall")) return false;
    const who = who1(MARKET), top = is("strike") && is("high") && !is("wall"), wall = of("wall")[0] || null; if (top) use("strike", "high");
    use("gamma", "shortgamma", "market"); if (is("wall") && !nums.length) use("above", "below", "touch", "stay", "price"); of("define").forEach(eat); of("high", "low").filter((m) => /^(?:long|short)/.test(m.text)).forEach(eat);
    asks.push(askOf("gamma", { names: who, ...(wall ? { level: val(wall, "wall") } : top ? { level: "peak" } : {}) }));
    return true;
  }

  function smile() {
    if (!is("smile") || !names.length && !carried.length && is("high", "low", "wide") || sector) return false;
    use("smile", "steep", "iv", "option", "market"); of("define").forEach(eat); if (names.length) use("call", "put");
    asks.push(askOf("smile", { names: who1(MARKET), when: date() }));
    return true;
  }

  function partners() {
    if (!is("partners") && names.length === 1 && names[0].alias && Object.hasOwn(THEME, names[0].alias) && is("moved") && /^(?:what|which|whats)$/.test(word(a))) use("moved");
    else if (!is("partners")) return false;
    const who = one();
    if (!who) return false;
    use("partners", "wide", "move", "high");
    asks.push(askOf("partners", { names: [who] }));
    return true;
  }

  function vol() {
    const ms = of("measure"), own = ms.filter((m) => VOL_KEYS.has(val(m, "measure"))), other = ms.find((m) => !VOL_KEYS.has(val(m, "measure")) || names.length > 0 && /^dIv1[dw]$/.test(val(m, "measure")));
    if (names.length && other && !(is("iv") && val(other, "measure") === "rvol" && /^unusual/.test(other.text))) {
      eat(other); use("define"); of("high", "low").forEach(eat);
      asks.push(askOf("figure", { names: [names[0]], column: val(other, "measure") }));
      return true;
    }
    if (!is("iv", "value") && !own.length) return false;
    const on = names.length === 1 && is("iv") && !own.length && !is("value", "high", "low", "compare") ? whens.find((w) => !w.when.past && !w.when.dte && !(w.when.kind === "today")) : null;
    if (on) { use("iv", "option", "define"); asks.push(askOf("smile", { names: [names[0]], when: date(), iv: true })); return true; }
    if (!names.length && is("value") && !is("iv", "option") && !own.length && !carried.length && !is("market")) return false;
    const judged = is("value") || is("high", "low") && !own.length;
    const bare = !is("iv", "option") && !own.length;
    use("iv", "value", "option", "market"); own.forEach(eat); of("high", "low", "compare", "above", "define").forEach((m) => { if (!tagsOf(m).includes("compare") || own.length || is("iv")) eat(m); });
    const keys = own.map((m) => val(m, "measure")), about = keys.includes("rv20") && is("iv") ? "vrp" : keys.find((k) => /^(?:ts|rv20|vrp|ivp)$/.test(k)) || null;
    asks.push(askOf("vol", { names: who1(MARKET), judged, ...(about ? { about } : {}), guess: bare ? "topic" : null }));
    return true;
  }

  function sectorFlow() {
    if (names.length || lost.length || !sector || right !== null || !is("flow") || is("measure", "iv", "high", "low", "mood") || of("flow").some((m) => !/^(?:flow|flows|net premium|positioning|options flow|option flow)$/.test(m.text))) return false;
    use("flow", "wide", "option", "market", "sectors"); eat(sectorHit);
    asks.push(askOf("sectors", { sector, when: gone() }));
    return true;
  }

  function flagged() {
    if (!is("flow") && !is("call", "put") && !(names.length && is("mood") && is("option")) || is("struct") && !names.length) return false;
    const which = right === null ? null : right === "C" ? "calls" : "puts";
    use("flow", "option", "wide", "high", "define"); if (names.length) use("mood"); if (which || is("call") && is("put") && !range(a, b).some((k) => toks[k].w === "ratio")) use("call", "put"); if (sectorHit) eat(sectorHit);
    const dte = whens.find((x) => x.when.dte && x.when.from === x.when.to && !used.has(x.j - 1)), due = dte || range(a, b).some((k) => /^expir/.test(toks[k].w) && (used.add(k), true));
    if (dte) eat(dte);
    const seen = dte ? { ...dte.when, text: "expiring today" } : due || which || is("call", "put") ? date({ past: true, nodte: true }) : gone(), when = seen && due && !seen.past && (dte || today && seen.from <= today) ? { ...seen, due: true, ...(dte ? {} : { text: "expiring " + seen.text }) } : seen;
    asks.push(askOf("flagged", { names: names.slice(0, 1), right: which, sector, when }));
    return true;
  }

  function reports() {
    if (!is("report")) return false;
    const rep = of("report")[0], hinge = rep.i - 1;
    use("report", "define"); if (is("wide")) use("wide"); if (names.length || carried.length) use("history"); if (/^(?:until|till|to)$/.test(word(hinge)) || names.length && /^(?:until|till)$/.test(word(hinge - 1))) { used.add(hinge); used.add(hinge - 1); } if (names.length && is("advice") && HINGE.test(word(hinge))) used.add(hinge);
    const who = one() || (/^(?:the|its|their|that|this)$/.test(word(/^(?:next|coming|upcoming)$/.test(word(hinge)) ? hinge - 1 : hinge)) ? carried[0] : null);
    if (who && (names.length || !wide && (pronoun || shared.names.length || mine))) { asks.push(askOf("report", { names: [who], when: date({ nodte: true }) })); return true; }
    const slot = of("slot")[0], night = !slot && range(a, b).some((k) => toks[k].w === "tonight");
    eat(slot); eat(sectorHit);
    asks.push(askOf("reports", { sector, time: slot ? val(slot, "slot") : night ? "amc" : null, when: date({ past: true, nodte: true }) }));
    return true;
  }

  function events() {
    const e = of("event")[0], macro = is("macro"), drug = is("drug");
    if (!e && !macro && !drug) return false;
    eat(e); use("macro", "drug", "define"); if (is("report") && e) use("report");
    asks.push(askOf("events", { event: e ? val(e, "event") : null, about: e || macro && !drug ? "macro" : drug && !macro ? "drug" : null, names: drug && names.length ? names.slice(0, 1) : [], when: date({ nodte: true }) }));
    return true;
  }

  function board() {
    const score = !is("board") && !names.length ? of("score")[0] : null, mood = !is("board") && !score && !names.length && is("mood") && !is("flow", "measure", "iv", "sectors", "tide") && !sector && (is("wide") || /^(?:what|whats|which|who|anything|top|most)$/.test(word(a)) && !is("market")) ? of("mood")[0] : null;
    if (!is("board") && !mood && !score || strong()) return false;
    if (names.length > 1 || names.length && of("board")[0].tags.every(([t, v]) => t !== "board" || v !== "both") && /names|stocks/.test(of("board")[0].text)) return false;
    if (mood) use("market");
    const v = score ? (val(score, "score") === "low" ? "down" : "up") : mood ? (mood.text === "bearish" ? "down" : "up") : val(of("board")[0], "board"), when = null;
    use("board", "new", "day", "define", "wide", "mood", "lead", "high", "score"); if (score) use("low"); if (names.length) use("price", "all");
    if (names.length) { asks.push(askOf("board", { names: [names[0]], side: v === "both" ? null : v, when })); return true; }
    for (const side of v === "both" ? ["up", "down"] : [v]) asks.push(askOf("board", { side, when }));
    return true;
  }

  function beta() {
    if (!is("beta") || names.length !== 1 || strong()) return false;
    use("beta", "define", "price", "all");
    asks.push(askOf("beta", { names: [names[0]] }));
    return true;
  }

  function crushed() {
    if (names.length !== 1 || !is("report") || !of("measure").some((m) => /crush/.test(m.text))) return false;
    use("report", "measure", "iv", "define"); range(a, b).filter((k) => /^(?:after|on|over|through|into|post|before)$/.test(word(k))).forEach((k) => used.add(k));
    asks.push(askOf("move", { names: [names[0]], report: true, h: null, guess: "topic" }));
    return true;
  }

  const ownOf = (key) => (subject && !WIDE_TERMS.has(key) ? [{ t: subject, state: "assumed" }] : []);

  function termOnly() {
    if (names.length || lost.length || is("cause", "advice", "report", "event", "macro", "drug")) return false;
    const text = range(a, b).map((k) => toks[k].w).join(" "), hit = keyOf(text), rest = hit ? range(a, b).filter((k) => !hit.words.includes(toks[k].w) && !GLUE.has(toks[k].w) && !QUIET.has(toks[k].w) && !whens.some((x) => k >= x.i && k < x.j)) : [];
    if (!hit || !nothing && (rest.length || !WIDE_TERMS.has(hit.key))) return false;
    if (nothing) of("wide").forEach((m) => range(m.i, m.j).forEach((k) => spare.add(k)));
    if (!rest.length) marks.forEach(eat); range(a, b).filter((k) => hit.words.includes(toks[k].w)).forEach((k) => used.add(k));
    asks.push(askOf("define", { key: hit.key, said: hit.title || hit.key, names: ownOf(hit.key), when: null }));
    return true;
  }

  const simple = (kind, tags, also, o = {}) => () => {
    if (names.length || lost.length || !is(...tags) || kind === "market" && subject && !is("market")) return false;
    const by = o.by ? o.by() : null;
    use(...tags, ...also, "define", "wide", "all", "price"); if (o.sector && sectorHit) eat(sectorHit);
    asks.push(askOf(kind, { ...(o.sector ? { sector } : {}), ...by, when: o.today ? today1() : kind === "tide" || kind === "sectors" ? gone() : date({ past: true, nodte: true }) }));
    return true;
  };
  const byPrice = () => (is("flow", "mood", "option", "call", "put") || sector || !is("up", "down", "gainers", "high", "low", "lead") && !of("sectors").some((m) => /perform|return/.test(m.text)) ? null : { by: "chg", order: is("down") && !is("up") || is("low") && !is("high") || of("gainers").length > 0 && of("gainers").every((m) => val(m, "gainers") === "low") ? "low" : "high" });

  function strong() { return range(a, b).some((k) => /^(?:mean|means|meaning|explain|explained|define|definition|stands?)$/.test(toks[k].w)); }

  function define() {
    if (!is("define") || is("cause")) return false;
    const gap = marks.find((m) => /^differences? between$/.test(m.text)), join = gap ? range(gap.j, b).find((k) => /^(?:and|vs|versus|or)$/.test(toks[k].w)) : undefined, both = join === undefined ? [] : [[gap.j, join], [join + 1, b]].map(([p, q]) => keyOf(range(p, q).map((k) => toks[k].w).join(" ")));
    if (both.length === 2 && both[0] && both[1] && both[0].key !== both[1].key) {
      use("define"); used.add(join); range(gap.j, b).forEach((k) => { if (both.some((x) => x.words.includes(toks[k].w))) used.add(k); }); marks.filter((m) => m.i >= gap.j && range(m.i, m.j).some((k) => used.has(k))).forEach(eat);
      for (const hit of both) asks.push(askOf("define", { key: hit.key, said: hit.title || hit.key, names: ownOf(hit.key) }));
      return true;
    }
    const text = range(a, b).filter((k) => !names.some((h) => h.i !== undefined && k >= h.i && k < h.j) && !whens.some((w) => k >= w.i && k < w.j)).map((k) => toks[k].w).join(" ");
    const hit = keyOf(text), key = hit && hit.key;
    if (!key) return false;
    const on = names[0] && names[0].i > a && /^(?:on|for|in|of|at)$/.test(word(names[0].i - 1)) ? names[0] : null, own = /^(?:iv30|ivp|ivrank|vrp|skew|px|gex|move\w*|impliedT|gammaT|report|erImplied|tide|odds|si|flip|callWall|putWall|pain)$/.test(hit.key);
    if (names.length && !strong() && own) return false;
    if (!names.length && !strong() && (shared.names.length && own || whens.length || /^(?:tide|px)$/.test(hit.key) || is("high", "low", "value", "wide"))) return false;
    if (names.length && !on && !strong()) return false;
    marks.forEach((m) => { if (hit.words.some((w) => m.text.split(" ").includes(w))) eat(m); }); use("define", "all");
    range(a, b).forEach((k) => { if (hit.words.includes(toks[k].w)) used.add(k); });
    asks.push(askOf("define", { key, said: hit.title || key, names: names.length ? [on || names[0]] : ownOf(key) }));
    return true;
  }

  function agenda() {
    if (names.length || lost.length || sector || is("chance", "report", "event", "macro", "drug", "iv", "up", "down", "flow", "measure", "gamma", "expected", "board")) return false;
    const ahead = whens.find((w) => !used.has(w.j - 1) && !w.when.past && !w.when.dte && w.when.kind !== "today"), list = told(/^(?:happening|happens|happen|going|coming|on|event|events|agenda|calendar|matters|watch|schedule|scheduled)$/), from = of("market").find((m) => /happening|going on/.test(m.text));
    if (!ahead || !list.length && !from) return false;
    list.forEach((k) => used.add(k)); told(/^(?:should|anything|something|there|for)$/).forEach((k) => used.add(k)); use("market", "define", "all", "day", "advice");
    const when = date({ nodte: true });
    asks.push(askOf("events", { event: null, about: "macro", names: [], when }), askOf("reports", { sector: null, time: null, when }));
    return true;
  }

  function plain() {
    if (!names.length && !((pronoun || is("day")) && carried.length && !is("market", "sectors") && !sector)) return false;
    if (!names.length && marks.some((m) => m.tags.some(([t]) => /^(?:advice|struct|high|low|above|below)$/.test(t)))) return false;
    const who = one(); if (!who) return false;
    const looked = is("up", "down") || range(a, b).some((k) => LOOKED.test(toks[k].w)), once = today ? whens.find((w) => !used.has(w.j - 1) && w.when.kind === "day" && !w.when.past && !w.when.dte && w.when.how !== "by" && !future && Date.parse(w.when.from) - Date.parse(today) > 240 * 864e5) : null, back = once ? { ...once, when: yearBefore(once.when, today) } : today ? whens.find((w) => !used.has(w.j - 1) && !w.when.dte && w.when.from && (w.when.past ? w.when.from <= today : looked && /^this (?:week|month|quarter|year)$/.test(w.when.text))) : null;
    const claim = priced.length > 0 || pcts.length > 0 || is("double", "triple", "halve"), day = back ? null : whens.find((w) => !w.when.past && w.when.kind !== "today" && !w.when.dte), asking = /^(?:how|hows|where|wheres|what|whats)$/.test(word(a));
    const calm = (m) => !tagsOf(m).includes("cause") && !(claim && tagsOf(m).some((t) => t === "up" || t === "down")) && !WILD.test(m.text);
    of("price", "all", "up", "down", "either", "move", "mood", "day", "define", "moved", "market", "new").filter(calm).forEach(eat); if (asking && !claim) use("finish", "stay"); use("history");
    const rest = range(a, b).some((k) => !used.has(k) && !GLUE.has(toks[k].w) && !QUIET.has(toks[k].w) && !(day && k >= day.i && k < day.j));
    if (day && !rest && !is("up", "down", "finish")) { const h = horizon(true); if (h && h.exact) { asks.push(askOf("move", { names: [who], report: false, h: h.h, guess: "topic" })); return true; } }
    if (back) eat(back);
    asks.push(askOf("name", { names: [who], when: back ? soFar(back.when, today) : today1() }));
    return true;
  }

  function sectorOnly() {
    if (names.length || lost.length || !sector) return false;
    eat(sectorHit); use("up", "down", "all", "day", "market", "sectors", "wide", "price", "define", "mood", "lead");
    asks.push(askOf("sectors", { sector, when: gone() }));
    return true;
  }

  const broken = negs.length > 0;
  let nothing = false;
  const last = () => { nothing = true; return termOnly(); };
  const told = (re) => range(a, b).filter((k) => !used.has(k) && re.test(word(k))), hours = () => !names.length && is("market") && !is("up", "down", "mood") && (told(/^(?:hours|holidays?)$/).length > 0 || /^(?:is|are|when|whens|what|whats|will|does)$/.test(word(a)) && told(/^(?:open|opens|close|closed|closes|closing|shut)$/).length > 0);
  const wholly = simple("market", ["market", "day"], ["mood", "up", "down", "new", "all", "move", "moved"]), market = () => { if (is("market") && /^(?:how|hows|did|where)$/.test(word(a))) told(/^(?:close|closed|end|ended|finish|finished)$/).forEach((k) => used.add(k)); const done = wholly(), q = done && asks[asks.length - 1]; if (q && today && q.when && !q.when.past) q.when = soFar(q.when, today); return done; };
  const steps = [hours, contract, structure, central, odds, termOnly, board, define, crushed, beta, expected, pair, moves, rank, simple("ledger", ["ledger"], ["flow", "call", "put", "high"], { today: true }), partners, gamma, smile, names.length && is("report") && !is("iv", "value", "measure") ? reports : () => false, vol, names.length ? () => false : events, reports, simple("tide", ["tide"], ["market", "flow"]), is("sectors") && !names.length && !sector ? simple("sectors", ["sectors"], ["high", "low", "market", "up", "down", "flow", "mood", "lead", "gainers", "option"], { sector: true, by: byPrice }) : () => false, sectorFlow, flagged, names.length ? events : () => false, simple("notes", ["notes"], ["day"]), simple("sectors", ["sectors"], ["high", "low", "market", "up", "down", "flow", "mood", "lead", "gainers"], { sector: true }), sectorOnly, agenda, market, plain, last];
  for (const step of steps) {
    const before = new Set(used), n = asks.length;
    if (broken && ![contract, structure, central, odds].includes(step)) continue;
    if (step()) break;
    used.clear(); before.forEach((k) => used.add(k)); marks.forEach((m) => { delete m.done; }); asks.length = n;
  }
  if (!asks.length) asks.push(askOf("none", {}));
  if (names.length && names[0].i === a + 1 && word(a) === "open") used.add(a);
  if (/^(?:rank|moves|board|flagged|reports|sectors)$/.test(asks[0].kind)) for (const x of nums) if (!used.has(x.i) && x.v <= 50 && Number.isInteger(x.v) && /^(?:top|best|worst|first|bottom|biggest|largest|highest|lowest|richest|cheapest)$/.test(word(x.i - 1)) || marks.some((m) => m.i === x.j && tagsOf(m).some((t) => /^(?:high|low|value)$/.test(t)))) { eat(x); marks.filter((m) => m.j === x.i && /^(?:top|bottom|best|worst)$/.test(m.text)).forEach(eat); }
  if (sectorHit && SECTOR_PARTS.has(sectorHit.text)) for (const q of asks) if (q.sector === sector) q.part = sectorHit.text;
  const none = asks[0].kind === "none";
  for (const n of none ? [] : names) if (n.i !== undefined && !asks.some((q) => q.names.some((x) => x.t === n.t))) for (const k of range(n.i, n.j)) used.delete(k);
  for (const m of marks) if (openNeg(m)) eat(m);
  spare.forEach((k) => used.delete(k));
  const small = (k) => GLUE.has(toks[k].w) || QUIET.has(toks[k].w), whole = new Set();
  for (const m of marks) if (range(m.i, m.j).every((k) => !used.has(k)) && (range(m.i, m.j).some((k) => !small(k)) || tagsOf(m).includes("advice")) && !m.tags.every(([t]) => SOFT_TAGS.has(t))) for (const k of range(m.i, m.j)) whole.add(k);
  for (const k of range(a, b)) if (!used.has(k) && !whole.has(k) && !struck.some(([p, q]) => k >= p && k < q) && small(k) && !spare.has(k)) used.add(k);
  if (none) for (const w of whens) for (const k of range(w.i, w.j)) { used.delete(k); whole.add(k); }
  else for (const w of whens) if (!used.has(w.j - 1) && w.when.kind === "today" && !w.when.dte) eat(w); else if (!used.has(w.j - 1)) for (const k of range(w.i, w.j)) { used.delete(k); whole.add(k); }
  if (!none) for (const m of marks) if (range(m.i, m.j).some((k) => !used.has(k) && !spare.has(k)) && m.tags.every(([t]) => SOFT_TAGS.has(t))) eat(m);
  if (none) for (const m of marks) if (m.tags.every(([t]) => SOFT_TAGS.has(t) || t === "strike") && !/premium|options?|price/.test(m.text)) eat(m);
  const unread = [];
  for (const k of range(a, b)) {
    const fixed = struck.find(([p, q]) => k >= p && k < q);
    if (used.has(k) && !fixed) continue;
    const last = unread[unread.length - 1], glued = last && last.j <= k && (last.fixed === fixed) && (fixed || range(last.j, k).every((x) => (GLUE.has(toks[x].w)) && !hits.some((h) => x >= h.i && x < h.j) && !whens.some((w) => x >= w.i && x < w.j)) && k - last.j <= 2 && !/[,;?]/.test(toks[k - 1].stop));
    if (glued) last.j = k + 1; else unread.push({ i: k, j: k + 1, fixed });
  }
  if (none && !unread.length && !lost.length && b > a) unread.push({ i: a, j: b, fixed: true });
  return { asks, lost, held: struck.some((x) => x[2] === "held"), unread: unread.map((u) => { let i = u.i; const whole = u.fixed; if (!whole) for (const m of marks) if (m.i < i && m.j > i) i = m.i; return { i, j: u.j, text: clean(ctx.text.slice(toks[i].a, toks[u.j - 1].b)) }; }) };
}

function implied(toks, nums, marks) {
  const out = marks.slice();
  for (const n of nums) {
    const lead = n.i > 0 && /^(?:implied|expected|priced)$/.test(toks[n.i - 1].w), unit = toks[n.j], move = toks[n.j + 1];
    if (!lead || n.kind !== "count" || !unit || !move || !/^(?:day|days|session|sessions|week|weeks|month|months)$/.test(unit.w) || !/^(?:move|moves|range)$/.test(move.w)) continue;
    for (let k = out.length - 1; k >= 0; k--) if (out[k].j > n.i - 1 && out[k].i < n.j + 2) out.splice(k, 1);
    out.push({ i: n.j + 1, j: n.j + 2, tags: [["expected", 1]], text: "implied move", lead: n.i - 1 });
  }
  return out.sort((a, b) => a.i - b.i);
}

const osiIn = (toks) => toks.flatMap((t, i) => { const m = /^(\d{2})(\d{2})(\d{2})([CP])(\d{8})$/i.exec(t.raw); return m ? [{ i, j: i + 1, strike: Number(m[5]) / 1000, right: m[4].toUpperCase(), day: "20" + m[1] + "-" + m[2] + "-" + m[3] }] : []; });

export function readQuestion(input, { table = EMPTY_TABLE, subject = null, today = null, keyOf = () => null, titleOf = (k) => k } = {}) {
  const { text, toks } = tokenize(input, table), osi = osiIn(toks), claimed = new Set(osi.map((x) => x.i)), taken = (i) => claimed.has(i), hold = (list) => list.forEach((x) => { for (let k = x.i; k < x.j; k++) claimed.add(k); });
  const { hits, lost } = namesIn(toks, table, subject, taken); hold(hits); hold(lost);
  hold(raresIn(toks, taken));
  const whens = whensIn(toks, today, taken); hold(whens);
  const nums = numbersIn(toks, taken); hold(nums);
  const marks = implied(toks, nums, marksIn(toks, taken));
  for (const x of osi) x.when = (whensIn([{ raw: x.day, w: x.day, a: 0, b: 10, cap: false, stop: "" }], today)[0] || { when: null }).when;
  const items = [...hits.map((x) => ({ ...x, type: "name" })), ...lost.map((x) => ({ ...x, type: "name" })), ...whens.map((x) => ({ ...x, type: "when" })), ...nums.map((x) => ({ ...x, type: "num" })), ...marks.filter((m) => !m.tags.every(([t]) => SOFT_TAGS.has(t))).map((x) => ({ ...x, type: "mark" })), ...osi.map((x) => ({ ...x, type: "num", kind: "strike" }))];
  const ctx = { text, toks, table, hits, lost, whens, nums, marks, osi, today, subject, keyOf, titleOf, tomorrow: (whensIn([{ raw: "tomorrow", w: "tomorrow", a: 0, b: 8, cap: false, stop: "" }], today)[0] || {}).when || null }, clauses = [], shared = { names: [] };
  for (const { a, b, given, group } of clausesOf(toks, items).slice(0, 3).flatMap(([a, b]) => topicCuts(toks, items, a, b)).slice(0, 3)) {
    const c = { ...frame(ctx, a, b, { ...shared, given }), group: group ?? null }, said = c.asks.flatMap((q) => q.names).filter((n) => n.state === "read");
    if (said.length) shared.names = said;
    clauses.push(c);
  }
  const dated = clauses.flatMap((c) => c.asks).filter((q) => q.kind === "odds" && q.when && !q.when.guess);
  if (dated.length) for (const c of clauses) for (const q of c.asks) if (q.kind === "odds" && !q.when) q.when = dated[dated.length - 1].when;
  clauses.forEach((c, i) => {
    const end = c.group === null ? null : clauses.filter((x) => x.group === c.group).pop(), when = end && end !== c ? (end.asks.find((q) => q.when) || {}).when : null;
    if (when) for (const q of c.asks) if (!q.when && /^(?:reports?|events|moves|tide|sectors|market)$/.test(q.kind)) q.when = when;
  });
  const told = clauses.filter((c) => c.held && c.asks.every((q) => q.kind === "name")), rest = clauses.filter((c) => !told.includes(c) && c.asks.some((q) => q.kind !== "none")), live = rest.length ? rest : clauses.filter((c) => c.asks.some((q) => q.kind !== "none")), parts = live.length ? live : clauses.slice(0, 1), idle = clauses.filter((c) => !parts.includes(c));
  if (parts.length) for (const c of idle) parts[parts.length - 1].unread.push(...c.unread);
  const asks = parts.flatMap((c) => c.asks.map((q, i) => ({ ...q, unread: i === c.asks.length - 1 ? c.unread : [], lost: i === 0 ? c.lost : [] }))).slice(0, 3);
  return Object.freeze({ text, today, ...rowOf(asks, { toks }) });
}
