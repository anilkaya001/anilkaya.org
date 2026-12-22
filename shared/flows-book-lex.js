import { FIXTURE_TICKER_RE } from "./flows-fixture-names.js";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary|r)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAY_RE = "(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?)";

const words = (role, value, list) => list.split(" ").map((w) => [w, { role, value }]);

export const LEXICON = new Map([
  ...words("act", 1, "long buy bought bto"),
  ...words("act", -1, "short sell sold sto wrote write"),
  ...words("shut", 0, "btc stc close closing closed"),
  ...words("type", "C", "c call calls"),
  ...words("type", "P", "p put puts"),
  ...words("cash", -1, "cr credit credits received"),
  ...words("cash", 1, "db dr debit debits paid"),
  ...words("lots", 1, "contract contracts lot lots ct cts"),
  ...words("stock", 1, "share shares sh shs stock stk equity"),
  ...words("mark", 1, "at for @"),
  ...words("kind", "vertical", "spread spreads vertical verticals vert"),
  ...words("kind", "straddle", "straddle straddles"),
  ...words("kind", "strangle", "strangle strangles"),
  ...words("kind", "butterfly", "butterfly butterflies fly flies bfly"),
  ...words("kind", "condor", "condor condors"),
  ...words("kind", "iron condor", "ic ics"),
  ...words("kind", "calendar", "calendar calendars cal"),
  ...words("kind", "diagonal", "diagonal diagonals diag"),
  ...words("kind", "risk reversal", "reversal reversals rr"),
  ...words("kind", "collar", "collar collars"),
  ...words("kind", "synthetic", "synthetic synthetics synth"),
  ...words("kind", "covered call", "cc buywrite"),
  ...words("kind", "cash put", "csp csps"),
  ...words("flag", "iron", "iron"),
  ...words("flag", "covered", "covered"),
  ...words("flag", "protective", "protective married"),
  ...words("flag", "ratio", "ratio"),
  ...words("bias", 1, "bull bullish"),
  ...words("bias", -1, "bear bearish"),
  ...words("ord", 0, "st nd rd th"),
  ...words("noise", 0, "option options opt opts exp expiry expires expiring expiration strike strikes open opening each ea avg average cost entry price limit lmt mid weekly weeklies weeklys monthly monthlies usd naked cash secured risk standard"),
  ...words("small", 0, "the of a an to on in and with my per"),
]);

export const TICKER_RE = /^(?:[A-Z]{1,5}(?:\.[A-Z])?)$/;

export const isTickerShape = (t) => TICKER_RE.test(t) || FIXTURE_TICKER_RE.test(t);

export function cleanText(input) {
  return String(input ?? "").slice(0, 4000).normalize("NFKC")
    .replace(/[\u2212\u2010-\u2015\uFE58\uFE63\uFF0D]/g, "-").replace(/[\u00D7\u2715]/g, "x")
    .replace(/[\u2018\u2019\u02BC\u0060\u00B4]/g, "'").replace(/[\u201C\u201D]/g, "\"")
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim();
}

export function readNumber(text) {
  const m = /^\(?([+-])?\s?[$€£]?\s?([+-])?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+|\d+,\d{1,2})\s?([+-])?\)?$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const raw = m[3], v = Number(/^\d+,\d{1,2}$/.test(raw) ? raw.replace(",", ".") : raw.replace(/,/g, ""));
  if (!Number.isFinite(v)) return null;
  const neg = [m[1], m[2], m[4]].filter((s) => s === "-").length + (/^\(.*\)$/.test(String(text).trim()) ? 1 : 0);
  return neg % 2 ? -v : v;
}

const monthOf = (w) => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1;
const okDay = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= (m === 2 ? 29 : [4, 6, 9, 11].includes(m) ? 30 : 31);

function yearAfter(rest, yy, natural) {
  let m = /^\s?'(\d\d)(?!\d)/.exec(rest) || /^[-/](\d\d)(?![\d/.])/.exec(rest);
  if (m) return { y: 2000 + Number(m[1]), n: m[0].length };
  m = /^[\s,-]*(20\d\d)(?![\d.])/.exec(rest);
  if (m) return { y: Number(m[1]), n: m[0].length };
  m = /^,?\s(\d\d)(?=\s+\$?\d)/.exec(rest);
  if (m && Number(m[1]) >= yy && Number(m[1]) <= yy + 5) return { y: 2000 + Number(m[1]), n: m[0].length };
  m = /^,?\s(\d\d)$/.exec(rest);
  if (m && 2000 + Number(m[1]) === natural) return { y: natural, n: m[0].length };
  return null;
}

const typeNext = (rest) => /^\s?(?:c|p|calls?|puts?)(?![a-z])(?:\s?[@$]?\s?(\d+(?:\.\d+)?))?/i.exec(rest);

const ANOTHER_DATE = new RegExp(`(?:^|[^a-z])${MONTH_RE}(?![a-z])|20\\d\\d-\\d|\\d/\\d`, "i");

function monthDate(s, at, first, named) {
  const { yy, day } = at;
  const naturalOf = (m, d) => (`${2000 + yy}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` >= day ? 2000 + yy : 2001 + yy);
  let m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?[\\s-]?${MONTH_RE}(?![a-z])\\.?`, "i").exec(s);
  if (m && okDay(monthOf(m[2]), Number(m[1]))) {
    const mo = monthOf(m[2]), d = Number(m[1]), rest = s.slice(m[0].length);
    const glued = /^(\d\d)(?!\d)/.exec(rest), y = glued ? { y: 2000 + Number(glued[1]), n: 2 } : yearAfter(rest, yy, naturalOf(mo, d));
    const next = /^[\s-]?(\d{1,2})\s+\$?\d/.exec(rest), counts = !y && ((first && (/^[\s-]?\d{1,2}(?![\d.])/.test(rest) || ANOTHER_DATE.test(rest))) || (named && next !== null && okDay(mo, Number(next[1]))));
    if (y || (!counts && !/^\d/.test(rest))) return { n: m[0].length + (y ? y.n : 0), spec: y ? { y: y.y, m: mo, d } : { m: mo, d } };
  }
  m = new RegExp(`^${MONTH_RE}(?![a-z])\\.?`, "i").exec(s);
  if (!m) return null;
  const mo = monthOf(m[1]), rest = s.slice(m[0].length), n0 = m[0].length;
  let y = /^[\s-]?(20\d\d)(?![\d.]|-\d)/.exec(rest) || /^\s?'(\d\d)(?!\d)/.exec(rest);
  if (y) return { n: n0 + y[0].length, spec: { y: y[1].length === 4 ? Number(y[1]) : 2000 + Number(y[1]), m: mo } };
  const dd = /^([\s-]?)(\d{1,2})(st|nd|rd|th)?(?![\d.x]|\/\s?\$?\d|,\d{3})/i.exec(rest);
  if (!dd || !okDay(mo, Number(dd[2]))) return { n: n0, spec: { m: mo }, bare: m[1] };
  const d = Number(dd[2]), after = rest.slice(dd[0].length), n1 = n0 + dd[0].length;
  y = yearAfter(after, yy, naturalOf(mo, d));
  if (y) return { n: n1 + y.n, spec: { y: y.y, m: mo, d } };
  const t = dd[3] ? null : typeNext(after), next = t && t[1] !== undefined ? Number(t[1]) : null;
  const or = t && !(next !== null && next > d) ? { k: d, spec: { m: mo } } : null;
  const alt = !dd[3] && d >= yy && d <= yy + 5 ? { y: 2000 + d, m: mo } : null;
  const spec = alt ? { any: dd[1] === " " ? [{ m: mo, d }, alt] : [alt, { m: mo, d }] } : { m: mo, d };
  return { n: n1, spec, or: dd[1] === "" && alt ? null : or };
}

function slashDate(parts, yy) {
  if (parts.some((p) => p.type || !Number.isInteger(p.k)) || parts.length > 3) return null;
  const [a, b, c] = parts.map((p) => p.k);
  let y;
  if (parts.length === 3) {
    y = c < 100 ? 2000 + c : c;
    if (y < 2000 + yy - 1 || y > 2000 + yy + 5) return null;
  }
  const spec = okDay(a, b) ? { m: a, d: b } : okDay(b, a) ? { m: b, d: a } : null;
  return spec && y ? { y, ...spec } : spec;
}

const LIST_RE = /^\$?\d+(?:\.\d+)?\s?(?:c|p)?(?:\s?\/\s?\$?\d+(?:\.\d+)?\s?(?:c|p)?(?![a-z0-9.])){1,3}/i;
const DASH_RE = /^\$?\d+(?:\.\d+)?(?:c|p)?(?:-\$?\d+(?:\.\d+)?(?:c|p)?){1,3}(?![\w.-])/i;
const PART_RE = /\$?(\d+(?:\.\d+)?)\s?(c|p)?/gi;
const partsOf = (text) => [...text.matchAll(PART_RE)].map((m) => ({ k: Number(m[1]), type: m[2] ? m[2].toUpperCase() : null }));

const symbolToken = (root, ymd, type, k) => (okDay(Number(ymd.slice(2, 4)), Number(ymd.slice(4))) ? { t: "osi", root, ymd, type, k } : { t: "broken" });

const RULES = [
  [/^\.?-?[A-Z]{1,5}\d\s{0,5}\d{6}[CP]\d{8}(?!\w)/i, () => ({ t: "adjusted" })],
  [/^\.?(SY[A-Z]\d{3}|[A-Z]{1,6})\s{0,5}(\d{6})([CP])(\d{8})(?!\w)/i, (m) => symbolToken(m[1], m[2], m[3], Number(m[4]) / 1000)],
  [/^\.?(SY[A-Z]\d{3}|[A-Z]{1,6})(\d{6})([CP])(\d{1,5}(?:\.\d{1,3})?)(?![\w.])/i, (m) => symbolToken(m[1], m[2], m[3], Number(m[4]))],
  [/^(20\d\d)([-/.])(\d{1,2})\2(\d{1,2})(?!\d)/, (m) => (okDay(Number(m[3]), Number(m[4])) ? { t: "date", spec: { y: Number(m[1]), m: Number(m[3]), d: Number(m[4]) } } : null)],
  [/^(?:20)?(\d\d)(\d\d)(\d\d)(?![\w.])/, (m, at) => (okDay(Number(m[2]), Number(m[3])) && Number(m[1]) >= at.yy - 1 && Number(m[1]) <= at.yy + 5 ? { t: "date", spec: { y: 2000 + Number(m[1]), m: Number(m[2]), d: Number(m[3]) } } : null)],
  [/^(\d{1,2})-(\d{1,2})-(20\d\d|\d\d)(?![\w-])/, (m, at) => { const spec = slashDate([{ k: Number(m[1]) }, { k: Number(m[2]) }, { k: Number(m[3]) }], at.yy); return spec ? { t: "date", spec } : null; }],
  [/^(\d{1,3})\s?dte(?!\w)/i, (m) => ({ t: "date", spec: { dte: Number(m[1]) } })],
  [new RegExp(`^${DAY_RE}(?![a-z])\\.?`, "i"), (m) => ({ t: "date", spec: { wd: DAYS.indexOf(m[1].slice(0, 3).toLowerCase()) }, bare: m[1] })],
  [/^(\d)x(\d)(?![\w.])/i, (m) => ({ t: "ratio", a: Number(m[1]), b: Number(m[2]) })],
  [/^x\s?(\d{1,7})(?![\w.])/i, (m) => ({ t: "times", v: Number(m[1]), sign: 0 })],
  [/^([+-])?\s?(\d{1,3}(?:,\d{3})+|\d{1,7})\s?x(?![a-z0-9])/i, (m) => ({ t: "times", v: Number(m[2].replace(/,/g, "")), sign: m[1] === "-" ? -1 : m[1] === "+" ? 1 : 0, bare: "x" })],
  [LIST_RE, (m, at) => { const parts = partsOf(m[0]); return { t: "list", parts, date: slashDate(parts, at.yy) }; }],
  [DASH_RE, (m) => { const parts = partsOf(m[0]); return parts.every((p) => p.k > 31 || p.type) ? { t: "list", parts, date: null } : null; }],
  [/^([+-])?\s?(\()?\s?([+-])?([$€£])?\s?([+-])?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+,\d{1,2}(?!\d|,\d|\.\d|\s?dte)|\d+(?:\.\d+)?|\.\d+)(?:\s?\))?/, (m) => {
    const v = readNumber(m[6]);
    if (v === null) return null;
    const minus = [m[1], m[3], m[5]].filter((s) => s === "-").length + (m[2] ? 1 : 0), plus = [m[1], m[3], m[5]].includes("+");
    return { t: "num", v, sign: minus ? (minus % 2 ? -1 : 1) : plus ? 1 : 0, money: !!m[4], whole: Number.isInteger(v) && !/\./.test(m[6]) };
  }],
  [/^([+-])(?=\s?\.?[A-Z])/i, (m) => ({ t: "sign", v: m[1] === "-" ? -1 : 1 })],
  [/^@/, () => ({ t: "word", role: "mark", value: 1 })],
  [/^buy[-/ ]?write(?![a-z])/i, () => ({ t: "word", role: "kind", value: "covered call" })],
  [/^SY[A-Z]\d{3}(?!\d)/i, (m) => ({ t: "word", role: null, name: m[0].toUpperCase() })],
  [/^([A-Z]{2,4})[./-]([A-C])(?![A-Z0-9])/i, (m) => ({ t: "word", role: null, name: (m[1] + "." + m[2]).toUpperCase() })],
  [/^[a-z]+/i, (m) => {
    const known = LEXICON.get(m[0].toLowerCase()) || null;
    return { t: "word", role: known ? known.role : null, value: known ? known.value : null, name: m[0].toUpperCase() };
  }],
];

const SKIP_RE = /^[\s,;:|"')[\]#*]+/;

export function lex(text, at) {
  const out = [];
  let s = text, i = 0;
  const drop = (n) => { s = s.slice(n); i += n; };
  while (s.length) {
    const gap = SKIP_RE.exec(s), last = out[out.length - 1];
    if (gap) { drop(gap[0].length); continue; }
    if (s[0] === "(" && !/^\(\s?[+-]?\s?[$€£]?\s?[+-]?[\d.]/.test(s)) { drop(1); continue; }
    if (last && last.end === i && /[A-Z0-9]$/i.test(last.raw) && /^[-/](?=[A-Z0-9$])/i.test(s)) { drop(1); continue; }
    const opens = !last || (out.length === 1 && last.role === "act"), date = monthDate(s, at, opens, out.length > 0 && out.every((t) => t.t === "word"));
    let hit = date ? { n: date.n, tok: { t: "date", spec: date.spec, or: date.or || null, bare: date.bare || null } } : null;
    for (let r = 0; !hit && r < RULES.length; r++) {
      const m = RULES[r][0].exec(s);
      const tok = m && m[0].length ? RULES[r][1](m, at) : null;
      if (tok) hit = { n: m[0].length, tok };
    }
    if (!hit) return { tokens: out, bad: s.split(/\s/)[0].slice(0, 16) };
    out.push({ ...hit.tok, raw: s.slice(0, hit.n).trim(), i, end: i + hit.n, glued: !!last && last.end === i });
    drop(hit.n);
  }
  return { tokens: out, bad: null };
}
