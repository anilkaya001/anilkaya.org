import { addSessions, covered, nextSession, previousSession } from "./flows-calendar.js";
import { wordSet } from "./flows-ask-read-words.js";

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAY_WORDS = Object.freeze({ mon: 1, tue: 2, tues: 2, weds: 3, thu: 4, thur: 4, thurs: 4, fri: 5, wed: 3, sat: 6, sun: 0 });
const LOOSE = wordSet("wed sat sun");
const DAY = 864e5;
const COUNT = Object.freeze({ a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 });
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const real = (y, m, d) => { const t = Date.UTC(y, m - 1, d), x = new Date(t); return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? iso(t) : null; };
const monthEnd = (y, m) => iso(Date.UTC(y, m, 0));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export const monthAt = (w) => { if (/^sept$/.test(w)) return 9; const i = MONTHS.findIndex((m) => m === w || (w.length === 3 && m.slice(0, 3) === w)); return i + 1; };

export function thirdFriday(y, m) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return iso(Date.UTC(y, m - 1, 1 + ((5 - first + 7) % 7) + 14));
}

const dayText = (d, today) => SHORT[Number(d.slice(5, 7)) - 1] + " " + Number(d.slice(8, 10)) + (Date.parse(d) - Date.parse(today) > 340 * DAY || d.slice(0, 4) !== today.slice(0, 4) && Date.parse(d) < Date.parse(today) - 300 * DAY ? " " + d.slice(0, 4) : "");
const fridayOf = (d) => { const at = Date.parse(d); return iso(at + (4 - (new Date(at).getUTCDay() + 6) % 7) * DAY); };
const weekdayText = (d, today) => cap(DAYS[new Date(d + "T00:00:00Z").getUTCDay()]).slice(0, 3) + " " + dayText(d, today);

const HOW = Object.freeze({ by: "by", before: "by", until: "by", till: "by", til: "by", thru: "by", through: "by", come: "by", on: "on", in: "in", during: "in", within: "in" });
const LEAD = wordSet("by before until till til thru through come on in during within at for the this next expiring expires exp expiry expiration dated of over coming around end late early mid from after into since");
const SOFT = wordSet("this next for at expiring expires exp expiry expiration dated around the late early mid into over");
const PAST = wordSet("moves movers mover gainers losers was were did moved fell rose dropped jumped rallied happened went closed reported gained lost sank had been yesterday");

export const pastTense = (words) => words.some((w) => PAST.has(w)) && !words.some((w) => /^(?:chance|chances|odds|probability|likelihood|will|expected|implied|next)$/.test(w));

export function whensIn(toks, today, taken = () => false) {
  if (typeof today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return [];
  const w = toks.map((t) => t.w), raw = toks.map((t) => t.raw.toLowerCase()), n = w.length, out = [], used = new Set();
  const Y = Number(today.slice(0, 4)), M = Number(today.slice(5, 7)), now = Date.parse(today + "T00:00:00Z"), wd = new Date(now).getUTCDay(), past = pastTense(w);
  const day = (d, text = null) => ({ kind: "day", from: d, to: d, aim: d, text: text || dayText(d, today), ...(d < today ? { past: true } : {}) });
  const month = (y, m, said) => ({ kind: "month", from: real(y, m, 1) < today ? today : real(y, m, 1), to: monthEnd(y, m), aim: thirdFriday(y, m) < today ? monthEnd(y, m) : thirdFriday(y, m), text: cap(MONTHS[m - 1]) + (said || y > Y + 1 || (y === Y + 1 && m >= M) ? " " + y : "") });
  const span = (from, to, text, kind = "span", aim = to) => ({ kind, from, to, aim, text });
  const weekday = (k) => DAYS.includes(w[k]) || Object.hasOwn(DAY_WORDS, w[k]);
  const dated = (k) => k + 1 < n && (/^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(raw[k]) || monthAt(w[k]) > 0 && /^\d{1,2}(?:st|nd|rd|th)?$/.test(w[k + 1])) || k < n && /^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(raw[k]);
  const add = (i, j, when) => {
    let a = i > 0 && weekday(i - 1) && !used.has(i - 1) && !taken(i - 1) && when.kind === "day" && w[i - 1] !== w[i] ? i - 1 : i, how = null;
    if (a < i) { i = a; when = { ...when, text: weekdayText(when.from, today) }; }
    while (a > 0 && !used.has(a - 1) && !taken(a - 1) && LEAD.has(w[a - 1]) && a > i - 4) { a--; if (HOW[w[a]] && how === null) how = HOW[w[a]]; }
    while (a < i && how === null && !SOFT.has(w[a]) && !HOW[w[a]]) a++;
    for (let k = a; k < j; k++) used.add(k);
    out.push({ i: a, j, when: { ...when, how: when.how !== undefined ? when.how : how } });
  };
  const free = (i, j) => { for (let k = i; k < j; k++) if (used.has(k) || taken(k)) return false; return j <= n; };
  const yearAt = (i) => { if (i >= n || !free(i, i + 1)) return 0; if (/^20\d\d$/.test(w[i])) return Number(w[i]); const m = /^['\u2019](\d\d)$/.exec(raw[i]); return m ? 2000 + Number(m[1]) : 0; };
  const near = (mo, d) => { const y = real(Y, mo, d); return y !== null && y < today && !past && now - Date.parse(y) > 20 * DAY ? Y + 1 : Y; };
  for (let i = 0; i < n; i++) {
    if (used.has(i) || taken(i)) continue;
    let m = /^(20\d\d)-(\d\d)-(\d\d)$/.exec(raw[i]);
    if (m) { const d = real(Number(m[1]), Number(m[2]), Number(m[3])); if (d) { add(i, i + 1, day(d)); continue; } }
    m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(raw[i]);
    if (m) {
      let mo = Number(m[1]), d = Number(m[2]);
      if (mo > 12 && d <= 12) [mo, d] = [d, mo];
      if (mo >= 1 && mo <= 12) { const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : near(mo, d), at = real(y, mo, d); if (at) { add(i, i + 1, day(at)); continue; } }
    }
    if (/^(?:the|this)$/.test(w[i]) && i > 0 && /^(?:end|ends|ending|finish|finishes|finishing|close|closes|closing)$/.test(w[i - 1]) && i + 1 < n && /^(?:year|month|week|quarter)$/.test(w[i + 1]) && free(i, i + 2)) { add(i, i + 2, { ...ends(w[i + 1]) }); continue; }
    if (w[i] === "end" && i + 2 < n && w[i + 1] === "of" && monthAt(w[i + 2]) && free(i, i + 3)) { const m2 = monthAt(w[i + 2]), y = yearAt(i + 3), yy = y || (monthEnd(Y, m2) < today ? Y + 1 : Y); add(i, i + (y ? 4 : 3), { ...month(yy, m2, y > 0), aim: monthEnd(yy, m2), text: "end of " + month(yy, m2, y > 0).text, how: "by" }); continue; }
    if (/^(?:summer|spring)$/.test(w[i]) && i > 0 && (LEAD.has(w[i - 1]) || w[i - 1] === "next")) { const m2 = w[i] === "summer" ? 6 : 3, yy = monthEnd(Y, m2 + 2) < today ? Y + 1 : Y, by = /^(?:by|before|until)$/.test(w[i - 1]); add(i, i + 1, by ? { ...span(real(yy, m2, 1), monthEnd(yy, m2), w[i], "month", thirdFriday(yy, m2)), how: "by" } : { ...span(real(yy, m2, 1) < today ? today : real(yy, m2, 1), monthEnd(yy, m2 + 2), w[i], "quarter", thirdFriday(yy, m2 + 1)) }); continue; }
    const mo = monthAt(w[i]);
    if (mo) {
      const nx = i + 1 < n ? /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w[i + 1]) : null, pv = i > 0 && free(i - 1, i) ? /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w[i - 1]) : null, pv2 = i > 1 && w[i - 1] === "of" && free(i - 2, i) ? /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w[i - 2]) : null;
      if (nx && free(i + 1, i + 2) && Number(nx[1]) >= 1 && Number(nx[1]) <= 31 && !/^['\u2019]/.test(raw[i + 1])) { const y = yearAt(i + 2), at = real(y || near(mo, Number(nx[1])), mo, Number(nx[1])); if (at) { add(i, i + (y ? 3 : 2), day(at)); continue; } }
      const back = pv ? [pv, i - 1] : pv2 ? [pv2, i - 2] : null;
      if (back && Number(back[0][1]) >= 1 && Number(back[0][1]) <= 31) { const y = yearAt(i + 1), at = real(y || near(mo, Number(back[0][1])), mo, Number(back[0][1])); if (at) { add(back[1], i + (y ? 2 : 1), day(at)); continue; } }
      const y = yearAt(i + 1), lead = i > 0 && LEAD.has(w[i - 1]), word = w[i] === "may" || w[i] === "march";
      if (word && !lead && !y && !(toks[i].cap && i > 0)) continue;
      add(i, i + (y ? 2 : 1), month(y || (monthEnd(Y, mo) < today && !past ? Y + 1 : Y), mo, y > 0));
      continue;
    }
    const at = (k, re) => i + k < n && free(i, i + k + 1) && re.test(w[i + k]);
    if (/^(?:0dte|0d|eod|tonight|intraday)$/.test(w[i]) || w[i] === "today" || w[i] === "todays") { add(i, i + (w[i] === "todays" && at(1, /^(?:close|session)$/) ? 2 : 1), { kind: "today", from: today, to: today, aim: today, text: "today", how: null, dte: /^0d/.test(w[i]) }); continue; }
    if (w[i] === "0" && at(1, /^dte$/) || w[i] === "this" && at(1, /^(?:session|afternoon|morning|evening)$/) || /^(?:the|into|at|by)$/.test(w[i]) && at(1, /^close$/) && /^(?:into|at|by)$/.test(w[i]) || /^(?:into|at|by)$/.test(w[i]) && at(1, /^the$/) && at(2, /^close$/)) { add(i, i + (at(1, /^the$/) ? 3 : 2), { kind: "today", from: today, to: today, aim: today, text: "today", how: null }); continue; }
    if (w[i] === "end" && at(1, /^of$/) && (at(2, /^(?:day|week|month|quarter|year)$/) || at(2, /^the$/) && at(3, /^(?:day|week|month|quarter|year)$/))) {
      const u = at(2, /^the$/) ? w[i + 3] : w[i + 2], j = i + (at(2, /^the$/) ? 4 : 3);
      add(i, j, ends(u)); continue;
    }
    if (/^(?:eow|eom|eoq|eoy)$/.test(w[i])) { add(i, i + 1, ends({ w: "week", m: "month", q: "quarter", y: "year" }[w[i][2]])); continue; }
    if (/^(?:month|year|quarter|week)$/.test(w[i]) && at(1, /^end$/)) { add(i, i + 2, ends(w[i])); continue; }
    if (/^(?:tomorrow|tmrw|tmr|tomorows)$/.test(w[i])) { const d = covered(today) ? nextSession(today) : iso(now + DAY); add(i, i + 1, { ...day(d, "tomorrow"), how: null }); continue; }
    if (w[i] === "yesterday") { const d = covered(today) ? previousSession(today) : iso(now - DAY); add(i, i + 1, { ...day(d, "yesterday"), how: null, past: true }); continue; }
    if (w[i] === "ytd" || w[i] === "year" && at(1, /^to$/) && at(2, /^date$/)) { add(i, i + (w[i] === "ytd" ? 1 : 3), { ...span(Y + "-01-01", today, "this year", "year"), how: null, past: true }); continue; }
    if (/^(?:past|previous)$/.test(w[i]) && at(1, /^(?:week|month|quarter|year)$/)) { const back = { week: 7, month: 30, quarter: 91, year: 365 }[w[i + 1]]; add(i, i + 2, { ...span(iso(now - back * DAY), today, "the past " + w[i + 1], w[i + 1]), how: null, past: true }); continue; }
    if (w[i] === "last" && at(1, /^year$/)) { add(i, i + 2, { ...span((Y - 1) + "-01-01", (Y - 1) + "-12-31", "last year", "year"), how: null, past: true }); continue; }
    if (w[i] === "last" && at(1, /^(?:week|month|session|night)$/)) {
      const u = w[i + 1], back = (wd + 6) % 7, from = u === "week" ? iso(now - (back + 7) * DAY) : u === "month" ? real(M === 1 ? Y - 1 : Y, M === 1 ? 12 : M - 1, 1) : covered(today) ? previousSession(today) : iso(now - DAY), to = u === "week" ? iso(now - (back + 3) * DAY) : u === "month" ? monthEnd(M === 1 ? Y - 1 : Y, M === 1 ? 12 : M - 1) : from;
      add(i, i + 2, { ...span(from, to, "last " + u, u === "week" || u === "month" ? u : "day"), how: null, past: true }); continue;
    }
    const wk = DAYS.indexOf(w[i]) >= 0 ? DAYS.indexOf(w[i]) : Object.hasOwn(DAY_WORDS, w[i]) && (!LOOSE.has(w[i]) || i > 0 && LEAD.has(w[i - 1])) ? DAY_WORDS[w[i]] : -1;
    if (wk >= 0 && dated(i + 1)) continue;
    if (wk >= 0) {
      const last = i > 0 && w[i - 1] === "last" && free(i - 1, i), next = i > 0 && w[i - 1] === "next" && free(i - 1, i), ahead = ((wk - wd + 7) % 7) || (past ? 0 : 7), week = (wd + 6) % 7;
      const d = last || past ? iso(now - (((wd - wk + 7) % 7) || (last ? 7 : 0)) * DAY) : next ? iso(now + (7 - week + ((wk + 6) % 7)) * DAY) : iso(now + ahead * DAY);
      if (last) used.add(i - 1);
      add(last ? i - 1 : i, i + 1, { ...day(d, weekdayText(d, today)), ...(last || past ? { past: true, how: null } : {}) });
      continue;
    }
    if (w[i] === "this" && at(1, /^(?:week|month|quarter|year)$/)) { add(i, i + 2, w[i + 1] === "week" ? { ...ends("week"), text: "this week", how: null } : { ...ends(w[i + 1]), text: "this " + w[i + 1], how: null }); continue; }
    if (w[i] === "next" && at(1, /^(?:week|month|quarter|year)$/)) {
      const u = w[i + 1], mon = now + ((8 - wd) % 7 || 7) * DAY, q = Math.floor((M - 1) / 3) + 1;
      add(i, i + 2, u === "week" ? { ...span(iso(mon), iso(mon + 4 * DAY), "next week", "week"), how: null } : u === "month" ? { ...month(M === 12 ? Y + 1 : Y, M === 12 ? 1 : M + 1), text: "next month", how: null } : u === "quarter" ? { ...quarter(q === 4 ? Y + 1 : Y, q === 4 ? 1 : q + 1), text: "next quarter", how: null } : { ...span((Y + 1) + "-01-01", (Y + 1) + "-12-31", "next year", "year"), how: null });
      continue;
    }
    m = /^(\d{1,3})(d|w|wk|m|mo|y|yr|dte)$/.exec(w[i]) || (/^\d{1,3}$/.test(w[i]) || Object.hasOwn(COUNT, w[i])) && at(1, /^(?:day|days|week|weeks|month|months|session|sessions|year|years|dte|of)$/) && [null, w[i], w[i + 1] === "of" && at(2, /^(?:days|weeks|months)$/) ? w[i + 2] : w[i + 1], w[i + 1] === "of" ? 3 : 2];
    if (m && m[2] !== "of") {
      const c = Number(m[1]) || COUNT[m[1]] || 0, u = m[2], lead = i > 0 && /^(?:in|within|next|coming|over|for|the)$/.test(w[i - 1]) || /^(?:dte|d|w|wk|m|mo|y|yr)$/.test(u), j = i + (m[3] || 1), out2 = at(j - i, /^(?:out|from|away|expiry|ahead)$/) ? 1 : 0;
      if (c > 0 && c < 800 && (lead || out2) && !(j < n && !/[,;?!.]/.test(toks[j - 1].stop || "") && /^(?:move|moves|expected|implied|high|low|average|change|return)$/.test(w[j]))) {
        const unit = /^(?:session)/.test(u) ? "session" : /^w/.test(u) ? "week" : /^m/.test(u) ? "month" : /^y/.test(u) ? "year" : "day", to = unit === "session" ? (covered(today) ? addSessions(today, c) : null) : iso(now + c * { day: 1, week: 7, month: 30, year: 365 }[unit] * DAY);
        if (to) { let a = i; while (a > 0 && a > i - 3 && /^(?:in|within|next|coming|over|for|the)$/.test(w[a - 1]) && free(a - 1, a)) a--; for (let k = a; k < i; k++) used.add(k); add(a, j + out2, { ...span(today, to, "in " + c + " " + unit + (c === 1 ? "" : "s"), "span", unit === "week" ? fridayOf(to) : to), n: c, unit, how: null }); continue; }
      }
    }
    m = /^q([1-4])$/.exec(w[i]);
    if (m) { const y = yearAt(i + 1), q = Number(m[1]), yy = y || (monthEnd(Y, q * 3) < today ? Y + 1 : Y); add(i, i + (y ? 2 : 1), { ...quarter(yy, q), text: "Q" + q + " " + yy }); continue; }
    if (/^(?:opex|monthlies)$/.test(w[i]) || /^(?:quad|triple)$/.test(w[i]) && at(1, /^witching$/) || w[i] === "monthly" && at(1, /^(?:expiry|expiration)$/)) { const f = thirdFriday(Y, M) >= today ? thirdFriday(Y, M) : thirdFriday(M === 12 ? Y + 1 : Y, M === 12 ? 1 : M + 1); add(i, i + (/^(?:opex|monthlies)$/.test(w[i]) ? 1 : 2), day(f)); continue; }
    if (/^(?:next|nearest|front|weekly)$/.test(w[i]) && at(1, /^(?:expiry|expiration|week|month)$/) || w[i] === "weeklies") { add(i, i + (w[i] === "weeklies" ? 1 : 2), { ...span(today, iso(now + 7 * DAY), "the next expiry", "week", iso(now + DAY)), how: null }); continue; }
    if (/^(?:christmas|xmas)$/.test(w[i])) { add(i, i + 1, day(real(Y, 12, 25) < today ? real(Y + 1, 12, 25) : real(Y, 12, 25))); continue; }
    if (/^20[2-4]\d$/.test(w[i]) && i > 0 && /^(?:in|by|before|until|during|end|for|of)$/.test(w[i - 1])) { const y = Number(w[i]); if (y >= Y) { const by = /^(?:by|before|until)$/.test(w[i - 1]) && y > Y; add(i, i + 1, by ? { ...span(today, y + "-01-31", String(y), "year", y + "-01-15"), how: "by" } : { ...span(y === Y ? today : y + "-01-01", y + "-12-31", String(y), "year") }); continue; } }
    m = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(w[i]);
    if (m && i > 0 && w[i - 1] === "the") { const d = Number(m[1]), a = real(Y, M, d), at2 = a && a >= today ? a : real(M === 12 ? Y + 1 : Y, M === 12 ? 1 : M + 1, d); if (at2) { add(i, i + 1, day(at2)); continue; } }
  }
  function quarter(y, q) { const from = real(y, q * 3 - 2, 1), to = monthEnd(y, q * 3); return { kind: "quarter", from: from < today ? today : from, to, aim: thirdFriday(y, q * 3) < today ? to : thirdFriday(y, q * 3), text: "Q" + q }; }
  function ends(u) {
    if (u === "day") return { kind: "today", from: today, to: today, aim: today, text: "today", how: null };
    if (u === "week") { const fri = iso(now + Math.max(0, 5 - wd) * DAY); return { ...span(today, wd === 0 || wd === 6 ? iso(now + ((5 - wd + 7) % 7) * DAY) : fri, "this week", "week"), how: null }; }
    if (u === "month") return { ...month(Y, M), text: "month end", how: "by" };
    if (u === "quarter") return { ...quarter(Y, Math.floor((M - 1) / 3) + 1), text: "quarter end", how: "by" };
    return { ...span(today, Y + "-12-31", "year end"), how: "by" };
  }
  return out.sort((a, b) => a.i - b.i);
}

export const whenSaid = (when, { bare = false, day = "by" } = {}) => {
  if (!when) return "";
  if (bare || when.kind === "today" || when.how === null && !/^(?:day|month|quarter|year)$/.test(when.kind) || when.past) return when.text;
  if (/^(?:tomorrow|yesterday|this |next |last |expiring )/.test(when.text)) return when.text;
  return (when.how || (when.kind === "day" ? day : "in")) + " " + when.text;
};

export function weekBefore(when, today) {
  const d = iso(Date.parse(when.from + "T00:00:00Z") - 7 * DAY);
  return { ...when, from: d, to: d, aim: d, text: weekdayText(d, today), past: true, how: null };
}

export function yearBefore(when, today) {
  const d = String(Number(when.from.slice(0, 4)) - 1) + when.from.slice(4);
  return { ...when, from: d, to: d, aim: d, text: dayText(d, today), past: true, how: null };
}

export function soFar(when, today) {
  if (!when || when.past || when.kind === "today") return when;
  const Y = today.slice(0, 4), M = Number(today.slice(5, 7)), t = Date.parse(today + "T00:00:00Z"), first = { week: iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY), month: today.slice(0, 8) + "01", quarter: Y + "-" + String(M - ((M - 1) % 3)).padStart(2, "0") + "-01", year: Y + "-01-01" }[(/^this (\w+)$/.exec(when.text) || [])[1]];
  return first ? { ...when, from: first, to: today, aim: today, past: true } : when;
}

export function expiryWindow(when, today) {
  if (!when || typeof today !== "string" || !when.aim || /^(?:day|today|week|month|report)$/.test(when.kind) || when.kind !== "span" && when.how !== "by") return when;
  const aim = Date.parse(when.aim), days = Math.max(1, Math.round((aim - Date.parse(today)) / DAY)), slack = Math.min(45, Math.max(3, Math.round(days * 0.25))), from = iso(aim - slack * DAY), after = iso(aim + slack * DAY);
  return { ...when, from: from < today ? today : from, to: when.how === "by" ? when.aim > when.to ? when.aim : when.to < after ? when.to : after : after };
}

export const dayWhen = (d, today, how = "by") => ({ kind: "day", from: d, to: d, aim: d, text: dayText(d, today), how });
