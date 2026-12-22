(() => {
  "use strict";

  if (globalThis.navigator?.userAgentData?.brands?.some?.((b) => b?.brand === "Chromium")) document.documentElement.dataset.refract = "1";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const MINUS = "−";

  const DASH = "—";

  const MID = "·";

  let uid = 0;
  const $ = (id) => document.getElementById(id);

  const isNum = (v) => {
    if (typeof v === "number") return Number.isFinite(v) ? v : null;
    if (typeof v !== "string") return null;
    if (v.trim() === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const NOISE = 1e-9;

  const SCALE_SUFFIX = ["", "K", "M", "B", "T"];

  const SHORT_DP = [0, 0, 1, 2, 2];

  function fixedHalfUp(a, dp, shift = 0) {
    const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(a));
    if (!m) throw new RangeError("fixedHalfUp needs a finite number that is not negative: " + a);
    const digits = m[1] + (m[2] || "");
    const keep = m[1].length + (m[3] ? Number(m[3]) : 0) + shift + dp;
    let n;
    if (keep < 0) n = 0n;
    else if (keep >= digits.length) n = BigInt(digits + "0".repeat(keep - digits.length));
    else n = BigInt(digits.slice(0, keep) || "0") + (digits.charCodeAt(keep) >= 53 ? 1n : 0n);
    const s = n.toString().padStart(dp + 1, "0");
    return dp ? s.slice(0, s.length - dp) + "." + s.slice(s.length - dp) : s;
  }

  const unitFloor = (dp) => (dp ? "0." + "0".repeat(dp - 1) + "1" : "1");

  const grouped = (s) => s.replace(/^\d+/, (d) => d.replace(/\B(?=(\d{3})+$)/g, ","));

  function formatFixed(v, o) {
    if (typeof v !== "number" || !Number.isFinite(v)) return DASH;
    const { dp = 2, shift = 0, prefix = "", suffix = "", plus = false, group = false } = o || {};
    const a = Math.abs(v);
    if (a < NOISE) return prefix + fixedHalfUp(0, dp) + suffix;
    const sign = v < 0 ? MINUS : v > 0 ? (plus ? "+" : "") : "";
    const s = fixedHalfUp(a, dp, shift);
    if (/^[0.]+$/.test(s)) return sign + "<" + prefix + unitFloor(dp) + suffix;
    return sign + prefix + (group ? grouped(s) : s) + suffix;
  }

  const compactDp = (n, i) => (i === 0 ? 0 : n >= 100 ? 0 : n >= 10 ? 1 : i === 1 ? 1 : 2);

  const shortDp = (n, i) => SHORT_DP[i];

  const fixedUnitDp = (dp) => (dp === undefined ? compactDp : (n, i) => (i === 0 ? 0 : dp));

  function formatScaled(v, dpFor, prefix = "", plus = false) {
    if (typeof v !== "number" || !Number.isFinite(v)) return DASH;
    const a = Math.abs(v);
    if (a < NOISE) return prefix + "0";
    const sign = v < 0 ? MINUS : v > 0 ? (plus ? "+" : "") : "";
    let i = 0;
    while (i < 4 && a >= 10 ** (3 * (i + 1))) i++;
    let s, dp;
    for (;;) {
      dp = dpFor(a / 10 ** (3 * i), i);
      s = fixedHalfUp(a, dp, -3 * i);
      const n = Number(s);
      if (n >= 1000 && i < 4) { i++; continue; }
      const d2 = dpFor(n, i);
      if (d2 < dp) { dp = d2; s = fixedHalfUp(a, d2, -3 * i); }
      break;
    }
    if (/^[0.]+$/.test(s)) return sign + "<" + prefix + unitFloor(dp);
    return sign + prefix + s + SCALE_SUFFIX[i];
  }

  const wholePercent = (v) => {
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    const n = Number(fixedHalfUp(Math.abs(v), 0, 2));
    return v < 0 ? -n : n;
  };

  const fmtSigned = (v, dp) => {
    const n = isNum(v);
    return n === null ? DASH : formatFixed(n, { dp: dp === undefined ? 0 : dp, plus: true });
  };

  const DAY = 864e5, off = (d) => new Date(d).getUTCDay() % 6 === 0;
  const due = (d) => { do d += DAY; while (off(d)); return d + DAY + 72e5; };

  function staleness(payload, now, opts) {
    const at = isNum(now) ?? Date.now();
    if (!payload || typeof payload !== "object") return { kind: "unknown", message: null };
    const ff = payload.__ff, server = ff && ff.stateAt ? ff.stateAt(at) : null;
    if (server && server !== "stale") return { kind: "fresh", message: null };
    const w = isNum(payload.__updatedAt), written = w > 0 ? w : null;
    let s = written && Math.floor((written - 72e6) / DAY) * DAY;
    while (s && off(s)) s -= DAY;
    if (written && at >= due(s)) {
      const h = Math.floor((at - written) / 36e5), d = Math.floor(h / 24);
      return { kind: "write", message: ((opts || {}).subject || "This page") + " was last written " + (d ? d + (d === 1 ? " day" : " days") : h + (h === 1 ? " hour" : " hours")) +
        " ago. The pipeline has not published since — check the Actions tab." };
    }
    const day = isoDay(payload.sessionDate) ? Date.parse(payload.sessionDate.slice(0, 10) + "T00:00:00Z") : NaN;
    let n = 0;
    for (let d = day; due(d) <= at && n < 60; d = due(d) - DAY - 72e5) n++;
    if (n || (day === day && server)) {
      return { kind: "session", message: "These numbers describe the " + payload.sessionDate + " session, " + (n ? n + " session" + (n === 1 ? "" : "s") + " behind" : "no longer current") +
        ". The pipeline is running but its data is not advancing." };
    }
    if (server) return { kind: "write", message: "The server marks this stale — check the Actions tab." };
    return written === null && day !== day ? { kind: "unknown", message: null } : { kind: "fresh", message: null };
  }

  const emptyState = (kind, text) => {
    const p = h("p", { class: "flows-empty" }, text);
    if (kind) p.dataset.empty = kind;
    return p;
  };

  function stripGeometry(count, width) {
    const n = Math.max(1, Math.floor(isNum(count) ?? 1)), w = Math.max(1, isNum(width) ?? 1), colW = w / n;
    return { count: n, width: w, colW, xEdge: (i) => i * colW, xMid: (i) => (i + 0.5) * colW };
  }

  function markerRuns(markers) {
    const byCls = new Map(), runs = [];
    for (const m of (Array.isArray(markers) ? markers : [])) {
      const i = isNum(m && m.i);
      if (i === null) continue;
      const cls = String((m && m.cls) || "");
      if (!byCls.has(cls)) byCls.set(cls, []);
      byCls.get(cls).push(i);
    }
    for (const [cls, list] of byCls) {
      list.sort((a, b) => a - b);
      let start = null, prev = null;
      for (const i of list) {
        if (start !== null && i === prev + 1) { prev = i; continue; }
        if (start !== null) runs.push({ cls, from: start, to: prev });
        start = prev = i;
      }
      if (start !== null) runs.push({ cls, from: start, to: prev });
    }
    return runs;
  }

  function scoreStrip(host, opts) {
    const o = opts || {};
    if (!host || !Array.isArray(o.values)) return null;
    const prefix = o.prefix || "fui";
    const pts = o.values.map((v) => isNum(v));
    const count = pts.length;
    const W = Math.max(24, Math.min(1600, Math.round(isNum(o.width) ?? host.clientWidth) || 240));
    const H = Math.max(12, Math.round(isNum(o.height) ?? 24));
    const g = stripGeometry(count || 1, W);
    const padY = 2.5, plotH = H - padY * 2;
    let lo = o.domain ? isNum(o.domain.lo) ?? 0 : 0, hi = o.domain ? isNum(o.domain.hi) ?? 0 : 0;
    const db = isNum(o.deadBand);
    if (db !== null) { lo = Math.min(lo, -db); hi = Math.max(hi, db); }
    for (const v of pts) if (v !== null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const y = (v) => padY + (1 - (v - lo) / (hi - lo)) * plotH;
    const svg = s("svg", { class: prefix + "-strip", viewBox: `0 0 ${W} ${H}`, width: W, height: H, preserveAspectRatio: "xMidYMid meet" });
    if (o.ariaLabel) { svg.setAttribute("role", "img"); svg.setAttribute("aria-label", o.ariaLabel); }
    else { svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false"); }
    for (const run of markerRuns(o.markers)) {
      if (run.from >= count) continue;
      s("rect", { class: run.cls || (prefix + "-wash"), x: g.xEdge(run.from).toFixed(2), y: 0,
        width: (g.colW * (Math.min(run.to, count - 1) - run.from + 1)).toFixed(2), height: H }, svg);
    }
    if (db !== null && db > 0) {
      const top = y(db);
      s("rect", { class: prefix + "-band", x: 0, y: top.toFixed(2), width: W, height: Math.max(0.5, y(-db) - top).toFixed(2) }, svg);
    }
    const zy = y(0).toFixed(2);
    s("line", { class: prefix + "-zero", x1: 0, x2: W, y1: zy, y2: zy }, svg);
    for (const r of (Array.isArray(o.rules) ? o.rules : [])) {
      const at = isNum(r && r.at);
      if (at === null || at < 0 || at > count) continue;
      const x = g.xEdge(at).toFixed(2);
      s("line", { class: (r && r.cls) || (prefix + "-rule"), x1: x, x2: x, y1: 0, y2: H }, svg);
    }
    for (let i = 0; i + 1 < count; i++) {
      if (pts[i] === null || pts[i + 1] === null) continue;
      s("line", { class: prefix + "-line", x1: g.xMid(i).toFixed(2), y1: y(pts[i]).toFixed(2),
        x2: g.xMid(i + 1).toFixed(2), y2: y(pts[i + 1]).toFixed(2) }, svg);
    }
    let lastMeasured = -1;
    for (let i = 0; i < count; i++) if (pts[i] !== null) lastMeasured = i;
    const r0 = Math.max(1.1, Math.min(1.6, g.colW / 2.4));
    for (let i = 0; i < count; i++) {
      if (pts[i] === null) continue;
      const edge = (i === 0 || pts[i - 1] === null) || (i === count - 1 || pts[i + 1] === null);
      if (!edge && i !== lastMeasured) continue;
      const isLast = i === lastMeasured;
      s("circle", { class: prefix + "-dot" + (isLast ? " is-last" + (pts[i] > 0 ? " is-pos" : pts[i] < 0 ? " is-neg" : " is-zero") : ""),
        cx: g.xMid(i).toFixed(2), cy: y(pts[i]).toFixed(2),
        r: isLast ? Math.max(r0, Math.min(2, g.colW / 2)).toFixed(2) : r0.toFixed(2) }, svg);
    }
    host.append(svg);
    return svg;
  }

  const fmtStamp = (v) => F.stamp(v);

  const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)");
  const WIDE = window.matchMedia("(min-width: 1025px)");
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const nextId = (p) => p + (++uid);
  const moving = () => !REDUCED.matches;

  const AH = { "aria-hidden": "true" };
  const onDoc = (t, f, o) => document.addEventListener(t, f, o);
  const RAF = (f) => requestAnimationFrame(f);
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === "class") n.className = v;
        else if (k === "text") n.textContent = v;
        else if (k === "style" && typeof v === "object") { for (const p in v) n.style.setProperty(p, v[p]); }
        else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const c of kids.flat(4)) {
      if (c == null || c === false) continue;
      n.append(c instanceof Node ? c : String(c));
    }
    return n;
  }

  function s(tag, attrs, parent) {
    const n = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null) continue;
        if (k === "text") n.textContent = v;
        else if (k === "style" && typeof v === "object") { for (const p in v) n.style.setProperty(p, v[p]); }
        else n.setAttribute(k, v);
      }
    }
    if (parent) parent.append(n);
    return n;
  }

  function glyph(name, cls) {
    const n = s("svg", { class: "ui-g" + (cls ? " " + cls : ""), ...AH, focusable: "false" });
    s("use", { href: "#g-" + name }, n);
    return n;
  }

  const varCache = new Map();
  const rootStyle = () => getComputedStyle(document.body || document.documentElement);
  const varOf = (cs, name) => cs.getPropertyValue(name).trim() || "#888";
  let varsWarm = false;
  function rootVars(rules, out) {
    for (const r of rules) {
      if (r.cssRules) rootVars(r.cssRules, out);
      if (r.selectorText === ":root" || r.selectorText === "html") for (const p of r.style) if (p.startsWith("--")) out.add(p);
    }
  }
  function warmVars() {
    varsWarm = true;
    const names = new Set();
    for (const sheet of document.styleSheets) { try { rootVars(sheet.cssRules, names); } catch {} }
    const cs = names.size ? rootStyle() : null;
    for (const n of names) varCache.set(n, varOf(cs, n));
  }
  function cssVar(name) {
    if (typeof name !== "string" || !name.startsWith("--")) return name;
    if (!varsWarm) warmVars();
    if (!varCache.has(name)) varCache.set(name, varOf(rootStyle(), name));
    return varCache.get(name);
  }
  const paint = (c) => cssVar(c || "--label-2");

  const sgn = (v) => (v < 0 ? MINUS : v > 0 ? "+" : "");
  const compact = (v, dp) => formatScaled(typeof v === "number" ? Math.abs(v) : v, fixedUnitDp(dp));
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const isoDay = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);
  const TRT_MS = 108e5;
  const TRT_TOP = Date.UTC(9999, 11, 31, 23, 59, 59, 999) - TRT_MS;
  const STAMP = /^((?!00)\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:(Z)|([+-])(\d{2})(?::?(\d{2}))?)$/;
  const two = (n) => (n < 10 ? "0" : "") + n;
  const dayAt = (d) => {
    const b = typeof d === "string" && /^(?!00)\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(d + "T00:00:00Z") : NaN;
    return Number.isFinite(b) && new Date(b).toISOString().slice(0, 10) === d ? b : null;
  };
  function instant(v) {
    let t = null;
    if (typeof v === "number") t = v;
    else if (typeof v === "string") {
      const m = STAMP.exec(v);
      if (m) {
        const y = +m[1], oh = +(m[10] || 0), om = +(m[11] || 0), o = m[9] ? (m[9] === "-" ? -1 : 1) * (oh * 60 + om) : 0;
        const u = Date.UTC(y, m[2] - 1, m[3]);
        if (m[4] < 24 && m[5] < 60 && (m[6] || 0) < 60 && oh < 24 && om < 60 && dayAt(m[1] + "-" + m[2] + "-" + m[3]) === u)
          t = Date.UTC(y, m[2] - 1, m[3], m[4], m[5], m[6] || 0, +((m[7] || "") + "00").slice(0, 3)) - o * 6e4;
      }
    } else if (typeof v === "object" && v !== null) {
      try { t = Date.prototype.getTime.call(v); } catch { t = null; }
    }
    t = typeof t === "number" && Number.isFinite(t) ? Math.floor(t) : 0;
    return t > 0 && t <= TRT_TOP ? t : null;
  }
  const trt = (v) => { const t = instant(v); return t === null ? null : new Date(t + TRT_MS); };
  const hhmm = (d) => two(d.getUTCHours()) + ":" + two(d.getUTCMinutes());
  const ymd = (d) => d.toISOString().slice(0, 10);
  const ET_PARTS = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  });

  const F = {
    px: (v, dp = 2) => formatFixed(v, { dp }),
    pct: (v, dp = 1, signed = false) => formatFixed(v, { dp, shift: 2, suffix: "%", plus: signed }),
    pts: (v, dp = 1) => formatFixed(v, { dp, shift: 2, plus: true }),
    num: (v, signed = false, dp) => formatScaled(v, fixedUnitDp(dp), "", signed),
    money: (v, signed = false, dp) => formatScaled(v, fixedUnitDp(dp), "$", signed),
    int: (v, signed = false) => formatFixed(v, { dp: 0, plus: signed, group: true }),
    signed: (v, dp = 0) => formatFixed(v, { dp, plus: true }),
    scaled: (v, dpFor, prefix, plus) => formatScaled(v, dpFor, prefix, plus),
    strike: (k) => (num(k) === null || !(k > 0) ? DASH : Number.isInteger(k) ? String(k) : fixedHalfUp(k, Math.abs(k * 10 - Math.round(k * 10)) < 1e-6 ? 1 : 2)),
    day: (d) => (isoDay(d) ? MON[+d.slice(5, 7) - 1] + " " + +d.slice(8, 10) : DASH),
    time: (v, zone) => { const d = trt(v); return d ? hhmm(d) + (zone === false ? "" : " TRT") : DASH; },
    stamp: (v) => { const d = trt(v); return d ? ymd(d) + " " + hhmm(d) + " TRT" : null; },
    trtDay: (v) => { const d = trt(v); return d ? ymd(d) : null; },
    etDay: (v) => { const t = instant(v); return t === null ? null : nyClock(new Date(t)).date; },
    when: (v, now) => {
      const d = trt(v), n = trt(now);
      if (!d) return null;
      const a = ymd(d), b = n ? ymd(n) : "", short = typeof document === "object" && document.body?.dataset?.lux && a.slice(0, 4) === b.slice(0, 4);
      return (a === b ? "" : (short ? F.day(a) : a) + " ") + hhmm(d) + " TRT";
    },
    axis: (v, day) => { const t = instant(v), b = dayAt(day); return t === null || b === null ? null : Math.floor((t + TRT_MS - b) / 6e4); },
    tick: (m) => { if (typeof m !== "number" || !Number.isFinite(m)) return null; const n = ((Math.floor(m) % 1440) + 1440) % 1440; return two(Math.floor(n / 60)) + ":" + two(n % 60); },
    open: (day) => (dayAt(day) === null ? null : 1470 - nyClock(new Date(day + "T12:00:00Z")).mins),
    compact,
    earn: (r, hz, j, back = 1) => {
      const w = Number.isInteger;
      if (!r || typeof r !== "object" || !w(hz) || hz < 1 || !w(j) || j < 0 || !w(back) || back < 0) return null;
      const at = (age) => (age === 0 ? "reaction" : age <= back ? "after" : "clear");
      const two = (x, y) => (x === y ? x : "unstated");
      const s = [];
      if (w(r.rd) && r.rd >= 0) s.push(at(r.rd + j));
      if (w(r.rdMax) && r.rdMax >= 0) s.push(two(at(r.rdMax + j), r.rdMax - 1 + j >= 0 ? at(r.rdMax - 1 + j) : "ahead"));
      if (w(r.ed) && r.ed >= 0 && r.ed <= j) {
        const late = w(r.edMax) ? (r.edMax > r.ed ? r.edMax : null) : r.ed === 0 ? 1 : null;
        const first = at(j - r.ed);
        s.push(late === null ? first : two(first, late <= j ? at(j - late) : "ahead"));
      }
      for (const k of ["reaction", "unstated", "after"]) if (s.includes(k)) return k;
      if (!w(r.ed) || r.ed < 0) return "undated";
      return r.ed - j >= 1 && r.ed - j <= hz ? "ahead" : "clear";
    },
    later: (map, through, t, ed) => {
      if (!Number.isInteger(ed) || ed < 0) return null;
      if (map && typeof map === "object" && Number.isInteger(map[t])) return map[t];
      return Number.isInteger(through) && ed <= through ? null : ed + 1;
    },
    earnIn: (r, hz, j, back) => { const e = F.earn(r, hz, j, back); return e === null ? null : e !== "clear" && e !== "undated"; },
    elapsed: (asOf, ahead, day, jmax = 2) => {
      if (!isoDay(asOf) || !isoDay(day) || !Array.isArray(ahead) || !Number.isInteger(jmax)) return null;
      if (day === asOf) return 0;
      const n = day < asOf ? 0 : ahead.indexOf(day) + 1;
      return n > 0 && n <= jmax ? n : null;
    },
    horizon: (hz) => {
      if (!Number.isInteger(hz) || hz < 1) return null;
      return { n: hz, apart: "Earnings within " + hz + " sessions: event not separated." };
    },
    askSplit: (r) => {
      const p = isNum(r && r.prem), side = (v) => { v = isNum(r && r[v]); return v !== null && v >= 0 ? v : null; }, x = side("askPrem"), y = side("bidPrem");
      if (p === null || p <= 0) return null;
      const a = x || 0, b = y || 0, k = a + b > p ? p / (a + b) : 1;
      return { ask: a * k, bid: b * k, none: Math.max(0, p - (a + b) * k), askStated: x !== null, bidStated: y !== null };
    },
    askShare: (rows) => {
      let a = 0, b = 0, p = 0, any = false;
      for (const r of [].concat(rows || [])) {
        const x = F.askSplit(r);
        if (!x) continue;
        p += x.ask + x.bid + x.none;
        if (x.askStated && x.bidStated) { a += x.ask; b += x.bid; any = true; }
      }
      if (!any) return { share: null, classified: null, side: null };
      const share = a + b ? a / (a + b) : null, classified = (a + b) / p, w = wholePercent;
      return { share, classified, side: share === null || w(classified) < 50 ? "thin" : w(share) >= 65 ? "ask" : w(share) <= 35 ? "bid" : "mixed" };
    },
    askSaid: (x) => (!x || x.classified === null ? DASH : x.share === null ? "none sided" : F.pct(x.share, 0) + " ask side " + MID + " " + F.pct(x.classified, 0) + " sided"),
    askLabel: "Ask-side share of the premium the feed sided",
  };
  const shortUsd = (n, signed) => formatScaled(n, shortDp, "$", signed);
  const exactUsd = (n, signed) => formatFixed(n, { dp: Math.abs(n) < 1000 ? 2 : 0, prefix: "$", plus: signed, group: true });
  const UNITS = {
    moneyCompact: (n, o) => (o.dp === "short" ? shortUsd(n, o.signed) : F.money(n, o.signed, o.dp)),
    money: (n, o) => exactUsd(n, o.signed),
    pct: (n, o) => F.pct(n, o.dp === undefined ? 1 : o.dp, o.signed),
    signed: (n, o) => F.signed(n, o.dp),
  };
  F.unit = (kind, v, o) => {
    const n = isNum(v);
    return n === null || !Object.prototype.hasOwnProperty.call(UNITS, kind) ? DASH : UNITS[kind](n, o || {});
  };
  F.unit.of = (kind, base) => (v, dp, signed) => {
    const o = { ...base };
    if (typeof dp === "number" && o.dp !== "short") o.dp = dp;
    if (typeof dp === "boolean") o.signed = dp;
    if (typeof signed === "boolean") o.signed = signed;
    return F.unit(kind, v, o);
  };
  const tone = (v, dead = 0) => (num(v) === null ? "flat" : v > dead ? "up" : v < -dead ? "down" : "flat");
  const dirGlyph = (t) => (t === "down" ? "down" : t === "up" ? "up" : "flat");
  const cap = (t) => (typeof t === "string" && t ? t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".") : t);

  const POP = { "aria-haspopup": "dialog", "aria-controls": "fxPop" };
  const STATES = Object.freeze({
    live: { g: "live", word: "Live" },
    fresh: { g: "clock", word: "Current session" },
    closed: { g: "closed", word: "Market closed" },
    stale: { g: "clock", word: "Stale" },
    pending: { g: "pending", word: "Pending" },
    quiet: { g: "quiet", word: "Quiet" },
    withheld: { g: "withheld", word: "Withheld" },
    unavailable: { g: "unavailable", word: "Unavailable" },
  });
  const ORDER = ["unavailable", "withheld", "pending", "stale", "quiet", "ok"];

  function stateOf(p, what) {
    if (!p || typeof p !== "object") return { state: "unavailable", reason: "The card carries no " + (what || "panel") + " for this name." };
    if (p.status === "ok") return { state: "ok", reason: null };
    const r = typeof p.reason === "string" && p.reason ? cap(p.reason) : null;
    if (p.status === "quiet") return { state: "quiet", reason: r || "Read, with nothing to report." };
    if (p.status === "withheld" || p.status === "unreadable") return { state: "withheld", reason: r || "Measured, but held back as unreliable." };
    if (p.status === "pending") return { state: "pending", reason: r || "Not computed yet." };
    if (p.status === "stale") return { state: "stale", reason: r || "Older than the last completed session." };
    return { state: "unavailable", reason: r || "The source did not deliver this panel." };
  }
  function worst(list) {
    let w = "ok", r = null;
    for (const st of list || []) {
      if (st && ORDER.indexOf(st.state) >= 0 && ORDER.indexOf(st.state) < ORDER.indexOf(w)) { w = st.state; r = st.reason; }
    }
    return { state: w, reason: r };
  }
  function partial(list) {
    const bad = (list || []).filter((x) => x.st && x.st.state !== "ok");
    if (!bad.length) return { state: "ok", reason: null };
    if (bad.length === list.length) return worst(list.map((x) => x.st));
    return {
      state: "quiet",
      reason: bad.map((x) => x.name + ": " + (STATES[x.st.state] || STATES.unavailable).word.toLowerCase() + ". " + (x.st.reason || "")).join(" "),
    };
  }

  const INFO = new Map();
  let anchor = null;
  function info(build) {
    const id = "i" + (++uid);
    INFO.set(id, typeof build === "function" ? build : () => build);
    if (INFO.size > 600) {
      const live = new Set([...document.querySelectorAll("[data-info]")].map((n) => n.dataset.info));
      for (const k of INFO.keys()) if (k !== id && !live.has(k)) INFO.delete(k);
    }
    return id;
  }
  function infoButton(label, build, o = {}) {
    return h("button", {
      class: "ui-info" + (o.small ? " ui-info--sm" : ""), type: "button",
      "aria-label": "About " + label, ...POP, "aria-expanded": "false", "data-info": info(build),
    }, glyph("info"));
  }
  function stateButton(st, label) {
    if (!st || st.state === "ok") return null;
    const def = STATES[st.state] || STATES.unavailable;
    return h("button", {
      class: "ui-state", type: "button", "data-state": st.state, title: def.word,
      "aria-label": def.word + (label ? ": " + label : ""), ...POP,
      "data-info": info(() => ({ title: label || def.word, state: st.state, lead: st.reason })),
    }, glyph(def.g));
  }
  function statePill(state) {
    const def = STATES[state];
    return def ? h("span", { class: "ui-pill", "data-state": state }, glyph(def.g), def.word) : null;
  }

  function ensurePop() {
    let pop = $("fxPop");
    if (pop) return pop;
    pop = h("div", { class: "ui-pop", id: "fxPop", popover: "manual", role: "dialog", "aria-modal": "false", "aria-labelledby": "fxPopT", tabindex: "-1" },
      h("div", { class: "ui-pop-h" },
        h("h3", { id: "fxPopT" }),
        h("button", { class: "ui-pop-x", type: "button", "aria-label": "Close", onclick: () => closeInfo() }, glyph("x"))),
      h("div", { id: "fxPopB" }));
    document.body.append(pop);
    pop.addEventListener("toggle", (e) => {
      if (e.newState !== "closed" || pop.matches(":popover-open")) return;
      const a = anchor;
      anchor = null;
      if (!a) return;
      a.setAttribute("aria-expanded", "false");
      setTimeout(() => { if (anchor !== a) a.style.removeProperty("anchor-name"); }, 400);
      const f = document.activeElement;
      const lost = !f || f === document.body || pop.contains(f);
      if (lost && a.isConnected) { try { a.focus({ preventScroll: true }); } catch { a.focus(); } }
    });
    return pop;
  }
  const POPS = !window.HTMLElement || "popover" in HTMLElement.prototype;
  const popOpen = () => { const p = POPS && $("fxPop"); return !!(p && p.matches(":popover-open")); };
  function fillPop(d) {
    const body = $("fxPopB");
    $("fxPopT").textContent = d.title || "";
    body.replaceChildren();
    const sub = h("div", { class: "ui-pop-sub" }, d.state ? statePill(d.state) : null, d.asOf ? h("span", { class: "ui-pill" }, glyph("cal"), d.asOf) : null);
    if (sub.childNodes.length) body.append(sub);
    if (d.lead) body.append(h("p", { class: "ui-lead" }, d.lead));
    const facts = (d.facts || []).filter((f) => f && f[1] !== null && f[1] !== undefined && f[1] !== "");
    if (facts.length) body.append(h("dl", null, facts.map(([k, v]) => [h("dt", null, k), h("dd", null, v)])));
    for (const sec of d.sections || []) {
      const lines = sec && Array.isArray(sec.lines) ? sec.lines.filter(Boolean) : [];
      if (!lines.length) continue;
      body.append(h("h4", null, sec.title));
      for (const l of lines) body.append(h("p", null, cap(l)));
    }
    for (const l of d.notes || []) if (l) body.append(h("p", null, cap(l)));
    if (d.node instanceof Node) body.append(d.node);
  }
  function openInfo(trigger, content) {
    const build = content !== undefined ? () => content : trigger && INFO.get(trigger.dataset.info);
    if (!build || !POPS) return;
    const d = build() || {};
    const pop = ensurePop();
    if (anchor && anchor !== trigger) { anchor.style.removeProperty("anchor-name"); anchor.setAttribute("aria-expanded", "false"); }
    anchor = trigger || null;
    if (trigger) {
      trigger.style.setProperty("anchor-name", "--ui-anchor");
      trigger.setAttribute("aria-expanded", "true");
    }
    fillPop(d);
    const at = trigger ? trigger.getBoundingClientRect() : null;
    pop.dataset.span = at && at.left + at.width / 2 < window.innerWidth / 2 ? "right" : "left";
    if (!popOpen()) { try { pop.showPopover(trigger ? { source: trigger } : undefined); } catch { return; } }
    pop.scrollTop = 0;
    try { pop.focus({ preventScroll: true }); } catch { pop.focus(); }
  }
  function closeInfo() {
    const pop = $("fxPop");
    if (pop && popOpen()) pop.hidePopover();
  }
  onDoc("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest("[data-info]") : null;
    if (!b || !INFO.has(b.dataset.info)) return;
    e.preventDefault();
    if (anchor === b && popOpen()) { closeInfo(); return; }
    openInfo(b);
  });
  onDoc("pointerdown", (e) => {
    if (!popOpen()) return;
    const pop = $("fxPop");
    const t = e.target instanceof Element ? e.target : null;
    if (t && t.closest("[data-info]")) return;
    const r = pop.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) closeInfo();
  }, true);
  onDoc("keydown", (e) => { if (e.key === "Escape" && popOpen()) { e.preventDefault(); closeInfo(); } });

  let liveNode = null;
  function announce(text) {
    if (!liveNode) {
      liveNode = $("fxLive") || h("div", { id: "fxLive", class: "visually-hidden", "aria-live": "polite" });
      if (!liveNode.isConnected) document.body.append(liveNode);
    }
    liveNode.textContent = text;
  }

  const ROLLS = new WeakMap();
  function roll(el, text, fromText, animate) {
    const t = String(text);
    clearTimeout(ROLLS.get(el));
    el.classList.add("ui-roll");
    el.replaceChildren(h("span", { class: "visually-hidden" }, t));
    const chars = [...t];
    const from = fromText ? [...String(fromText).padStart(chars.length, " ")].slice(-chars.length) : null;
    const go = animate === undefined ? moving() : animate && moving();
    const moves = [];
    let k = 0;
    chars.forEach((ch, i) => {
      if (/\d/.test(ch)) {
        const strip = h("span", { class: "ui-roll-s" });
        for (let d = 0; d < 10; d++) strip.append(h("span", null, d));
        const start = go && from && /\d/.test(from[i]) ? from[i] : go && !from ? String((+ch + 7) % 10) : ch;
        strip.style.setProperty("--d", start);
        strip.style.setProperty("--k", k++);
        el.append(h("span", { class: "ui-roll-d", ...AH }, strip));
        if (go && start !== ch) moves.push([strip, ch]);
      } else {
        el.append(h("span", { class: "ui-roll-c", ...AH }, ch));
      }
    });
    if (moves.length) {
      const land = (snap) => { for (const [strip, ch] of moves) { if (snap) strip.style.transition = "none"; strip.style.setProperty("--d", ch); } };
      RAF(() => RAF(() => land(false)));
      ROLLS.set(el, setTimeout(land, 1200 + 28 * k, true));
    }
    el.dataset.value = t;
    return el;
  }

  function metric(label, value, o = {}) {
    const v = h("span", { class: "ui-metric-v", "data-tone": o.tone || null });
    const silentState = o.state && o.state.state !== "ok" ? o.state : null;
    if (silentState) {
      v.dataset.tone = "silent";
      v.append(DASH, stateButton(silentState, label));
    } else {
      const val = h("span", { class: "ui-metric-n" });
      if (o.roll) roll(val, value, o.from, true); else val.textContent = value;
      v.append(val);
      if (o.unit) v.append(h("small", null, o.unit));
      if (o.delta !== undefined && o.delta !== null) v.append(h("span", { class: "ui-metric-d", "data-tone": o.deltaTone || tone(o.deltaValue) }, o.delta));
    }
    return h("div", { class: "ui-metric" + (o.hero ? " ui-metric--hero" : "") + (o.display ? " ui-metric--display" : ""), "data-metric": o.id || null },
      h("span", { class: "ui-metric-l" }, o.key || null, label, o.info || null),
      v,
      o.sub ? h("span", { class: "ui-metric-s" }, o.sub) : null);
  }
  function updateMetric(node, value, o = {}) {
    const val = node && node.querySelector(".ui-metric-n");
    if (!val) return;
    const before = val.dataset.value || val.textContent;
    if (String(value) !== before) roll(val, value, before, o.animate !== false);
    const v = node.querySelector(".ui-metric-v");
    if (o.tone) v.dataset.tone = o.tone;
    if (o.sub !== undefined) {
      let sub = node.querySelector(".ui-metric-s");
      if (!sub && o.sub) { sub = h("span", { class: "ui-metric-s" }); node.append(sub); }
      if (sub) sub.textContent = o.sub || "";
    }
  }
  function metrics(list, o = {}) {
    return h("div", { class: "ui-metrics", style: o.min ? { "--metric-min": o.min + "px" } : null }, list);
  }

  const RING = { cx: 13, cy: 13, r: 10.5, fill: "none" };
  function ringBase(size, stroke, style) {
    const n = s("svg", { width: size, height: size, viewBox: "0 0 26 26", class: "ui-gchip-g", ...AH, style });
    s("circle", { ...RING, class: "ui-ring-track", "stroke-width": stroke }, n);
    return n;
  }
  function ring(v01, o = {}) {
    const stroke = o.stroke || 3;
    const n = ringBase(o.size || 20, stroke, { "--ring-c": paint(o.color || "--label-1") });
    if (num(v01) !== null) {
      s("circle", {
        ...RING, class: "ui-ring-v", stroke: paint(o.color || "--label-1"), "stroke-width": stroke,
        "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": `${clamp(v01, 0, 1) * 100} 100`, transform: "rotate(-90 13 13)",
      }, n);
    }
    return n;
  }
  function divRing(v, o = {}) {
    const max = o.max || 100;
    const n = ringBase(o.size || 20, 3);
    s("line", { x1: 13, y1: 0.8, x2: 13, y2: 5.2, stroke: paint("--label-3"), "stroke-width": 1.2 }, n);
    if (num(v) !== null && v !== 0) {
      const a = clamp(Math.abs(v) / max, 0, 1) * 100;
      s("circle", {
        ...RING, class: "ui-ring-v", stroke: paint(v > 0 ? "--up-mark" : v < 0 ? "--down-mark" : "--label-3"), "stroke-width": 3,
        "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": `${a} 100`,
        transform: v < 0 ? "rotate(-90 13 13) scale(1 -1) translate(0 -26)" : "rotate(-90 13 13)",
      }, n);
    }
    return n;
  }
  function iconChip(name, color) {
    return h("span", { class: "ui-gchip-g ui-iconchip", style: { "--c": paint(color || "--accent-ink") } }, glyph(name));
  }
  function gaugeChip(o) {
    const g = o.g || (o.ring !== undefined ? ring(o.ring, { color: o.color }) : o.diverging !== undefined ? divRing(o.diverging, { max: o.max }) : iconChip(o.icon || "info", o.color));
    const attrs = { class: "ui-gchip", type: "button", ...POP };
    if (o.info) attrs["data-info"] = info(o.info);
    return h("button", attrs, g, h("span", { class: "ui-chip-v", "data-tone": o.tone || null }, o.value), h("span", { class: "ui-chip-l" }, o.label));
  }
  function chips(list, label) {
    return h("div", { class: "ui-chips-w" }, h("div", { class: "ui-chips", role: "group", "aria-label": label || null, style: { "--n": list.length } }, list));
  }

  function segmented(label, items, onPick, start = 0) {
    const wrap = h("div", { class: "ui-seg is-static", role: "tablist", "aria-label": label });
    const knob = h("span", { class: "ui-seg-knob", ...AH });
    wrap.append(knob);
    let current = start;
    const btns = items.map((it, i) => {
      const b = h("button", {
        class: "ui-seg-i", type: "button", role: "tab", "aria-selected": String(i === start),
        disabled: it.disabled || null, title: it.title || null,
      }, it.label);
      b.tabIndex = i === start ? 0 : -1;
      b.addEventListener("click", () => pick(i, true));
      b.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        let j = i;
        do { j = (j + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length; } while (items[j].disabled && j !== i);
        btns[j].focus();
        pick(j, true);
      });
      wrap.append(b);
      return b;
    });
    const place = () => {
      const b = btns[current], W = wrap.clientWidth;
      if (!b || !b.offsetWidth || !W) return;
      knob.style.width = (b.offsetWidth / W) * 100 + "%";
      knob.style.transform = `translateX(${(b.offsetLeft / b.offsetWidth) * 100}%)`;
    };
    function pick(i, user) {
      if (items[i] && items[i].disabled) return;
      current = i;
      btns.forEach((b, j) => { b.setAttribute("aria-selected", i === j); b.tabIndex = i === j ? 0 : -1; });
      place();
      if (user && typeof onPick === "function") {
        const run = () => onPick(i);
        if (document.startViewTransition && moving()) document.startViewTransition(run).ready.catch(() => {}); else run();
      }
    }
    const thaw = () => RAF(() => wrap.classList.remove("is-static"));
    RAF(() => { place(); thaw(); });
    if (window.ResizeObserver) new ResizeObserver(() => { wrap.classList.add("is-static"); place(); thaw(); }).observe(wrap);
    wrap.pick = (i) => pick(i, false);
    wrap.index = () => current;
    return wrap;
  }

  function tag(text, o = {}) {
    return h("span", { class: "ui-tag" + (o.accent ? " is-accent" : ""), "data-tone": o.tone || null }, o.glyph ? glyph(o.glyph) : null, text);
  }
  let calibRead = null;
  function calibTag(c, o) {
    const t = "Not yet calibrated";
    if (c && num(c.nEff) >= 100) return null;
    const el = h("button", { class: "ui-tag ui-calib", type: "button", ...POP, "aria-expanded": "false",
      "data-info": info({ title: t, lead: "Model probability, not yet checked against outcomes.", notes: ["It stays until 100 effectively independent outcomes are scored."] }) }, t);
    if (c === undefined && window.fetch) {
      calibRead = calibRead || fetch("/api/flows/calib", o).then((r) => (r && r.ok ? r.json() : null)).catch(() => null);
      calibRead.then((p) => { if (p && num(p.nEff) >= 100) el.remove(); }).catch(() => {});
    }
    return el;
  }
  function capsule(text, o = {}) {
    const t = o.tone || "flat";
    return h("span", { class: "ui-capsule", "data-tone": t, "aria-label": o.label || null }, o.glyph === false ? null : glyph(o.glyph || dirGlyph(t)), text);
  }
  function key(color, shape, label) {
    const i = h("i", { class: shape ? "is-" + shape : null, ...AH });
    i.style.setProperty("--c", paint(color));
    return h("span", { class: "ui-key" }, i, label);
  }
  function legend(keys) {
    return h("div", { class: "ui-legend" }, (keys || []).map((k) => (k instanceof Node ? k : key(k[0], k[1], k[2]))));
  }
  function robustness(n, label) {
    const r = clamp(Math.round(num(n) || 0), 0, 3);
    const d = h("span", { class: "ui-bars", role: "img", "aria-label": "Robustness " + r + " of 3" + (label ? ", " + label : ""), title: "Robustness " + r + " of 3" + (label ? " " + MID + " " + label : "") });
    for (let i = 0; i < 3; i++) d.append(h("i", { class: i < r ? "is-on" : null }));
    return d;
  }

  function silent(st, label, height) {
    const state = st && st.state ? st.state : "unavailable";
    const def = STATES[state] || STATES.unavailable;
    const word = (st && st.word) || def.word;
    return h("div", {
      class: "ui-silent", "data-state": state, role: "note", "aria-label": word + ": " + label,
      style: { "--silent-h": (height || 180) + "px" },
    },
    glyph(def.g),
    h("div", { class: "ui-silent-t" }, word),
    h("button", { type: "button", ...POP, "data-info": info(() => ({ title: label, state, lead: st && st.reason })) }, "Why"));
  }
  function dash(st, label) {
    return h("span", { class: "ui-dash" }, DASH, st ? stateButton(st, label) : null);
  }

  function listRow(o) {
    const attrs = { class: "ui-row", role: o.href ? null : "listitem", style: o.cols ? { "--cols": o.cols } : null };
    const tagName = o.href ? "a" : "div";
    if (o.href) attrs.href = o.href;
    const kids = [];
    if (o.badge !== undefined) kids.push(h("span", { class: "ui-badge", "data-tone": o.badgeTone || null, "aria-label": o.badgeLabel || null }, o.badge));
    kids.push(h("span", { class: "ui-row-m" }, h("b", null, o.primary), o.secondary ? h("span", null, o.secondary) : null));
    if (o.meter !== undefined && o.meter !== null) {
      const m = h("i", { style: { "--w": (clamp(o.meter, 0, 1) * 100).toFixed(1) + "%", "--i": o.index || 0 } });
      if (o.meterColor) m.style.setProperty("--c", paint(o.meterColor));
      kids.push(h("span", { class: "ui-meter", ...AH }, m));
    }
    if (o.value !== undefined) kids.push(h("span", { class: "ui-row-v", "data-tone": o.valueTone || null }, o.value));
    if (o.signed !== undefined) kids.push(h("span", { class: "ui-row-v", "data-tone": o.signedTone || tone(o.signedValue) }, o.signed));
    return h(tagName, attrs, kids);
  }
  function list(rows, o = {}) {
    const shown = o.visible || 5;
    const links = rows.some((r) => r.tagName === "A");
    const box = h("div", { class: "ui-list", role: links ? "group" : "list", "aria-label": o.label || null });
    rows.forEach((r, i) => { if (i >= shown) r.hidden = true; box.append(r); });
    if (rows.length <= shown) return box;
    const b = h("button", { class: "ui-disclose", type: "button", "aria-expanded": "false" }, h("span", null, "All " + rows.length), glyph("chev"));
    b.addEventListener("click", () => {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", open);
      rows.forEach((r, i) => { if (i >= shown) r.hidden = !open; });
      b.firstChild.textContent = open ? "Fewer" : "All " + rows.length;
    });
    return h("div", null, box, b);
  }

  function tile(o) {
    return h("div", { class: "ui-tile" },
      h("div", { class: "ui-tile-h" }, h("span", null, o.title), o.state && o.state.state !== "ok" ? stateButton(o.state, o.title) : o.info ? infoButton(o.title, o.info, { small: true }) : null),
      o.state && o.state.state !== "ok"
        ? h("div", { class: "ui-tile-v", "data-tone": "silent" }, DASH)
        : h("div", { class: "ui-tile-v", "data-tone": o.tone || null }, o.value, o.unit ? h("small", null, o.unit) : null),
      o.body || null);
  }
  function split(parts, label) {
    return h("div", { class: "ui-split", role: "img", "aria-label": label || null },
      parts.map((p, i) => h("i", { style: { "--c": paint(p.color), "--f": Math.max(0.02, Math.abs(num(p.value) || 0)), "animation-delay": i * 40 + "ms" } })));
  }

  function moduleCard(o) {
    const id = o.id || nextId("mod");
    const title = h("h2", { class: "ui-mod-t", id: id + "-t" }, o.title, o.robustness !== undefined && o.robustness !== null ? robustness(o.robustness) : null, stateButton(o.state, o.title));
    const head = h("header", { class: "ui-mod-h" }, title, h("span", { class: "ui-mod-sp" }), o.seg || null,
      o.info ? infoButton(o.infoLabel || String(o.title).toLowerCase(), o.info) : null);
    const card = h("section", {
      class: "ui-card ui-mod" + (o.enter === false ? "" : " ui-enter") + (o.span ? " ui-span-" + o.span : ""),
      id, "aria-labelledby": id + "-t", style: { "--i": o.index || 0 },
    }, head, o.body || null);
    if (o.enter !== false) setTimeout(() => card.classList.remove("ui-enter"), 1600 + 45 * (o.index || 0));
    return card;
  }

  function nyClock(d) {
    const p = Object.fromEntries(ET_PARTS.formatToParts(d).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, wd: p.weekday, mins: (+p.hour % 24) * 60 + +p.minute };
  }
  function localExpected(n) {
    if (n.wd !== "Sat" && n.wd !== "Sun" && n.mins >= 1260) return n.date;
    let t = Date.parse(n.date + "T12:00:00Z");
    do { t -= 864e5; } while ([0, 6].includes(new Date(t).getUTCDay()));
    return new Date(t).toISOString().slice(0, 10);
  }
  const T0 = Date.now();
  const SRV = { day: null, at: 0, ph: null, until: 0, next: 0, busy: 0, asked: 0, local: null, hbAt: 0 };
  function takeNow(b, hb) {
    if (!b) return;
    SRV.at = Date.now();
    if (hb) SRV.hbAt = SRV.at;
    if (isoDay(b.expected)) { SRV.day = b.expected.slice(0, 10); SRV.local = localExpected(nyClock(new Date())); }
    const t = b.phase ? Date.parse(b.phase.endsAt) : NaN;
    if (t > 0) { SRV.ph = b.phase.phase; SRV.until = t; SRV.next = Date.parse(b.phase.nextOpen) || 0; SRV.from = Date.parse(b.phase.open) || 0; SRV.to = Date.parse(b.phase.close) || 0; }
  }
  const pendingNow = () => Date.now() - SRV.hbAt < 39e4 || SRV.busy > 0 || (!SRV.at && Date.now() - T0 < 2e4 && !!window.FlowsUI.heartbeat);
  function watchNow(p, hb) {
    SRV.busy++;
    p.then((r) => r.ok && r.clone().json()).then((b) => takeNow(b, hb), () => {}).then(() => { SRV.busy--; paintFresh(); });
  }
  function confirmExpected() {
    const t = Date.now();
    if (!nativeFetch || GATE.on || pendingNow() || t - SRV.asked < 6e4 || t - SRV.at < 6e4) return;
    SRV.asked = t;
    watchNow(nativeFetch("/api/flows/now", { credentials: "same-origin" }));
  }
  function market(now) {
    const at = now || new Date(), n = nyClock(at);
    const weekday = !["Sat", "Sun"].includes(n.wd);
    const open = SRV.until > at ? SRV.ph === "rth" : weekday && n.mins >= 570 && n.mins < 960;
    const local = localExpected(n);
    if (SRV.day && local > SRV.day && local !== SRV.local) confirmExpected();
    return { open, weekday, today: n.date, expected: SRV.day || local, source: SRV.day ? "server" : "local" };
  }

  const FRESH = { sessionDate: null, primary: null, nightly: null, meta: false, generatedAt: null, updatedAt: null, readAt: null, readSkew: 0, readSource: null, transport: null, sources: new Map(), ffs: new Map(), roles: new Map(), explicit: false, settled: false, stamps: new Map(), beaten: [], beats: 0, beatAt: null, beatSource: null };
  const NAMES = { strips: "Live prices", news: "Headlines", flowalerts: "Flow alerts", "rt:px": "Streamed prices", "rt:fl": "Streamed flow alerts", "rt:gx": "Streamed gamma", "rt:mk": "Streamed market tide", "rt:nw": "Streamed headlines" };
  const named = (k) => { k = k.replace(/^(?:lk\?k=|live:)|\?.*/g, ""); return NAMES[k] || k[0].toUpperCase() + k.slice(1); };
  function freshAggregate(list, phase) {
    const s = (list || []).filter(Boolean).map((f) => (f.stateAt ? f.stateAt() : f)), has = (x) => s.includes(x);
    return !s.length ? "pending" : has("stale") ? "stale" : has("live") ? "live"
      : (phase && phase !== "rth") || s.every((x) => x === "closed") ? "closed" : has("fresh") ? "fresh" : s[0];
  }
  function freshAll(list) {
    let primary = 0, off = 0, stale = false, hard = false;
    for (const x of list || []) {
      if (!x) continue;
      const s = typeof x === "string" ? x : x.stateAt ? x.stateAt() : x.state;
      if (s === "stale") { stale = true; if (x.role !== "secondary") hard = true; }
      if (x.role === "primary") { primary++; if (s !== "live") off++; }
    }
    return hard ? "stale" : stale || !primary || off ? "fresh" : "live";
  }
  const entries = () => [...FRESH.ffs].map(([k, f]) => ({ k, f, state: f.stateAt(), role: FRESH.roles.get(k), primary: FRESH.roles.get(k) === "primary" }));
  const PRICES = /(?:^|[:=?])(?:strips|px)(?:$|&)/;
  const LIVE_S = { rt: 15, rtSlow: 30, rtNews: 75 };
  const span = (s) => (s < 60 ? Math.floor(s) + " s" : s < 3600 ? Math.floor(s / 60) + " min" : Math.floor(s / 3600) + " h");
  function readAge() {
    const t = Date.now(), ages = [];
    if (FRESH.readAt) ages.push(t + FRESH.readSkew - Date.parse(FRESH.readAt));
    for (const [k, f] of FRESH.ffs) if (PRICES.test(k) && f.readAt) ages.push(t + (f.skewMs || 0) - f.readAt);
    const a = Math.min(...ages.filter((x) => x < 2.7e6));
    return Number.isFinite(a) ? Math.max(0, a / 1000) : null;
  }
  function freshState() {
    const m = market(new Date());
    const S = FRESH.primary || FRESH.sessionDate || FRESH.nightly;
    const verdict = freshAll(entries().filter((e) => m.open || e.state !== "stale" || e.f.reason !== "missed-close"));
    let behind = !!S && S < m.expected;
    if (behind && m.source === "local") { confirmExpected(); behind = !pendingNow(); }
    let state;
    if (behind || verdict === "stale") state = "stale";
    else if (!S) state = FRESH.settled ? (m.open ? "fresh" : "closed") : "pending";
    else if (m.open) state = verdict === "live" ? "live" : "fresh";
    else state = "closed";
    return { state, market: m, S, behind };
  }
  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const PHW = { rth: ["Open", "closes"], pre: ["Pre-market", "opens"], post: ["After hours", "ends"] };
  const marketSaid = (open) => {
    const w = PHW[SRV.ph], d = trt(SRV.next);
    if (!open && SRV.ph === "closed" && d && SRV.next > Date.now()) return "Closed \u00b7 opens " + WEEK[d.getUTCDay()] + " " + F.time(SRV.next);
    return w && SRV.until > Date.now() && (SRV.ph === "rth") === open ? w[0] + " \u00b7 " + w[1] + " " + F.time(SRV.until) : open ? "Open" : "Closed";
  };
  function freshDetails() {
    const { state, market: m, S, behind: late } = freshState();
    const which = S === F.trtDay(Date.now()) ? "today\u2019s session." : "the last completed session, " + F.day(S) + ".";
    const out = [...FRESH.ffs].filter(([, f]) => f.stateAt() === "stale"), lapsed = [...new Set(out.map(([k]) => named(k)))];
    const sources = [...FRESH.sources.entries()];
    const behind = sources.filter(([, v]) => v !== S);
    const total = sources.length + FRESH.ffs.size, bad = behind.length + out.length;
    const t0 = Date.now(), all = entries();
    const slow = m.open ? all.filter((e) => e.state !== "live" && e.f.klass !== "nightly" && (e.f.liveUntil != null || /^rt/.test(e.f.klass || ""))).sort((a, b) => b.primary - a.primary) : [];
    const unlive = slow.length ? "Not live: " + slow.map((e) => {
      const w = LIVE_S[e.f.klass] || (e.f.liveUntil != null && e.f.readAt != null ? Math.round((e.f.liveUntil - e.f.readAt) / 1000) : 0);
      return named(e.k) + (e.f.reason === "vendor-lag" ? " behind the feed" : e.f.readAt != null ? " last read " + span(Math.max(0, (t0 + (e.f.skewMs || 0) - e.f.readAt) / 1000)) + " ago" : " not live") + (w ? " (live within " + w + " s)" : "");
    }).join("; ") + ". " : "";
    const age = state === "fresh" && m.open && !all.some((e) => e.primary) ? readAge() : null;
    const quiet = age !== null ? "Nothing on this page is a live stream, so it does not claim Live; the newest price was read " + span(age) + " ago. " : "";
    const lag = behind.length ? " " + bad + " of " + total + " payloads are older: " + behind.map(([k, v]) => named(k) + " " + F.day(v)).join(", ") + "." : "";
    const lead = state === "stale" ? (late ? `These readings are the ${F.day(S)} session; the last completed session is ${F.day(m.expected)}.`
      : "Past the server\u2019s stale line: " + lapsed.join(", ") + ".")
      : state === "live" ? "The market is open and the last price was read moments ago. " + unlive + (lag || "Everything else is the last completed session.")
        : !S ? (state === "pending" ? "No payload on this page has reported its session yet." : "No session is published yet.")
          : unlive + quiet + (m.open ? "The market is open. " : "The market is closed. ") + "These readings are " + which + lag;
    const facts = [
      ["Expected", S !== m.expected ? F.day(m.expected) : null],
      ["Market", marketSaid(m.open)],
      ["Built", FRESH.generatedAt ? F.when(FRESH.generatedAt, t0) : null],
      ["Written", FRESH.updatedAt ? F.when(FRESH.updatedAt, t0) : null],
      ["Price read", FRESH.readAt ? F.when(FRESH.readAt, t0) : null],
      ["Feed", FRESH.transport],
      ["Pulse", pulseSaid(state, late)],
      ["Payloads", total ? (bad ? total - bad + " of " + total + " current" : total + " current") : null],
      ...behind.map(([k, v]) => [named(k), F.day(v)]),
    ];
    return {
      title: "Freshness", state, asOf: S ? "Session " + F.day(S) : null, lead, facts,
      notes: ["Readings come from the dated post-close archive. During market hours only price is re-read live.", "Times are T\u00fcrkiye time (TRT, UTC+3, no daylight saving). Session dates are US exchange dates."],
    };
  }
  const BEATS = new Set(["live", "fresh", "closed"]);
  function pulseSaid(state, late) {
    if (state === "stale") return "Not breathing: " + (late ? "these readings are behind the last completed session." : "a source is past its stale line.");
    if (state === "pending") return "Not breathing: no source has reported its session yet.";
    if (FRESH.beatAt === null) return "Still: no new write has been read since this page opened.";
    return "Last beat " + F.time(FRESH.beatAt) + ": a new write of " + named(FRESH.beatSource) + " was read.";
  }
  function stampOf(o) {
    if (num(o.updatedAt) !== null && o.updatedAt > 0) return o.updatedAt;
    return o.ff && num(o.ff.updatedAt) !== null && o.ff.updatedAt > 0 ? o.ff.updatedAt : null;
  }
  function writeKey(o) {
    if (typeof o.key === "string" && o.key) return o.key;
    return !o.ff && typeof o.source === "string" && o.source ? o.source : null;
  }
  function advanced(src, stamp) {
    if (src === null || stamp === null) return false;
    const prev = FRESH.stamps.get(src);
    if (prev !== undefined && stamp <= prev) return false;
    FRESH.stamps.set(src, stamp);
    if (prev === undefined || FRESH.beaten.includes(stamp)) return false;
    FRESH.beaten.push(stamp);
    if (FRESH.beaten.length > 32) FRESH.beaten.shift();
    return true;
  }
  function pulse(src) {
    if (!BEATS.has(freshState().state)) return;
    FRESH.beats++;
    FRESH.beatAt = Date.now();
    FRESH.beatSource = src;
    const b = $("fxFresh");
    if (b) document.body.dataset.fxBeat = b.dataset.beat = FRESH.beats % 2 ? "a" : "b";
  }
  let paintT = 0;
  function schedulePaint(state, age) {
    clearTimeout(paintT);
    let wait = age !== null ? 5000 : null;
    if (state === "live" || state === "fresh") {
      const t = Date.now();
      for (const [k, f] of FRESH.ffs) {
        const n = FRESH.roles.get(k) === "primary" && typeof f.nextAt === "function" ? f.nextAt() : null;
        if (n > t && (wait === null || n - t + 50 < wait)) wait = n - t + 50;
      }
    }
    if (state === "live") wait ??= 5000;
    paintT = wait === null ? 0 : setTimeout(paintFresh, wait);
  }
  function paintFresh() {
    const b = $("fxFresh");
    if (!b) return;
    const { state, market: m, S, behind } = freshState();
    const def = STATES[state] || STATES.pending;
    const age = state === "fresh" && m.open ? readAge() : null;
    schedulePaint(state, age);
    const label = state === "live" ? "Live" : state === "stale" && !behind ? "Stale" : age !== null ? "Fresh " + MID + " " + span(age) : S ? (S === F.trtDay(Date.now()) ? "Today" : state === "closed" ? "Closed " + MID + " " + F.day(S) : F.day(S)) : state === "pending" ? "Session" : state === "closed" ? "Closed" : "Open";
    const feed = FRESH.transport || "";
    if (b.dataset.state === state && b.dataset.label === label && (b.dataset.feed || "") === feed) return;
    document.body.dataset.fxFresh = b.dataset.state = state;
    b.dataset.label = label;
    b.dataset.feed = feed;
    b.replaceChildren(glyph(def.g), h("span", { class: "fx-fresh-l", "data-short": label.split(" " + MID + " ").pop() }, label));
    b.setAttribute("aria-label", "Freshness: " + (age !== null ? label : def.word) + (S ? ", session " + S : "") + (feed ? ", feed " + feed : ""));
    if (feed) b.title = (age !== null ? label : def.word) + " · " + feed;
    else if (b.title) b.title = "";
  }
  function freshness(o = {}) {
    if (o.explicit !== false && !o.ff) FRESH.explicit = true;
    if (o.ff) {
      FRESH.ffs.set(o.source || "page", o.ff);
      if (o.role === "primary" || o.role === "secondary") FRESH.roles.set(o.source || "page", o.role);
      else FRESH.roles.delete(o.source || "page");
    }
    if (isoDay(o.sessionDate)) {
      const d = o.sessionDate.slice(0, 10);
      if (o.primary === true) FRESH.primary = d;
      if (!FRESH.sessionDate || d > FRESH.sessionDate) FRESH.sessionDate = d;
      FRESH.sources.set(o.source || "page", d);
    }
    if (typeof o.generatedAt === "string" && (!FRESH.generatedAt || o.generatedAt > FRESH.generatedAt)) FRESH.generatedAt = o.generatedAt;
    if (num(o.updatedAt) !== null && o.updatedAt > 0) FRESH.updatedAt = Math.max(FRESH.updatedAt || 0, o.updatedAt);
    if (typeof o.readAt === "string") { FRESH.readAt = o.readAt; FRESH.readSkew = (o.ff && o.ff.skewMs) || 0; FRESH.readSource = o.source || null; }
    FRESH.settled = true;
    const wrote = writeKey(o);
    const moved = advanced(wrote, stampOf(o));
    paintFresh();
    if (moved) pulse(wrote);
    return freshState().state;
  }
  freshness.drop = (source) => {
    const had = FRESH.ffs.delete(source);
    FRESH.roles.delete(source);
    FRESH.sources.delete(source);
    const claimed = Boolean(source) && FRESH.readSource === source;
    if (claimed) { FRESH.readAt = null; FRESH.readSource = null; }
    if (had || claimed) paintFresh();
    return had;
  };
  freshness.transport = (label) => {
    const next = typeof label === "string" && label ? label : null;
    if (FRESH.transport === next) return;
    FRESH.transport = next;
    paintFresh();
  };
  freshness.state = () => freshState().state;
  freshness.details = freshDetails;
  freshness.model = () => {
    const { state, market: m, S } = freshState(), t = Date.now();
    return {
      state, session: S, expected: m.expected, open: m.open, said: marketSaid(m.open), until: SRV.until, next: SRV.next, from: SRV.from, to: SRV.to, built: FRESH.generatedAt, feed: FRESH.transport,
      days: [...FRESH.sources].map(([k, d]) => [named(k), d]),
      reads: entries().map((e) => ({ name: named(e.k), state: e.state, primary: e.primary, klass: e.f.klass, age: e.f.readAt == null ? null : Math.max(0, (t + (e.f.skewMs || 0) - e.f.readAt) / 1000) })),
    };
  };
  freshness.market = market;
  freshness.pulse = () => ({ beats: FRESH.beats, beatAt: FRESH.beatAt, source: FRESH.beatSource });

  const nativeFetch = window.fetch ? window.fetch.bind(window) : null;
  const FIXTURE = (() => {
    const TOKEN = /"(SY[A-Z]\d{3}|GONE\d)"/, TICKER = /^(?:SY[A-Z]\d{3}|GONE\d)$/;
    let host = false;
    try { const n = location.hostname.toLowerCase(); host = n === "127.0.0.1" || n === "localhost" || /\.test$/.test(n); } catch {}
    const nameIn = (t) => { const m = TOKEN.exec(typeof t === "string" ? t : ""); return m ? m[1] : null; };
    const marked = (t) => {
      if (typeof t !== "string" || !/^\s*\{/.test(t) || !/"fixture"\s*:\s*true/.test(t)) return false;
      try { return JSON.parse(t).fixture === true; } catch { return false; }
    };
    const isTicker = (t) => TICKER.test(String(t));
    return Object.freeze({ host, nameIn, marked, isTicker, refuses: (t) => !host && isTicker(t), hit: { name: null, on: false } });
  })();
  const BODIES = new WeakMap();
  const bodyText = (res) => {
    let t = BODIES.get(res);
    if (!t) { t = res.clone().text(); BODIES.set(res, t); }
    return t;
  };
  function quarantine(name) {
    if (FIXTURE.hit.on) return;
    FIXTURE.hit.on = true;
    FIXTURE.hit.name = name;
    try { document.documentElement.setAttribute("data-fixture", name || "marked"); } catch {}
    const main = $("flowsMain");
    if (main) main.hidden = true;
    showGate("off", name ? "This page was sent test data (" + name + "), so nothing on it is shown." : "This page was sent a payload marked as test data, so nothing on it is shown.");
    try { console.error("flows: fixture data refused" + (name ? " (" + name + ")" : "")); } catch {}
  }
  function observe(url, res) {
    if (!res || !res.ok || FRESH.explicit) return;
    let path = "";
    try { path = new URL(url, location.href).pathname.replace(/^\/api\/flows\//, ""); } catch { return; }
    const upd = Number(res.headers.get("X-Payload-Updated")) || null;
    bodyText(res).then((t) => {
      if (FRESH.explicit) return;
      const sd = /"sessionDate"\s*:\s*"(\d{4}-\d{2}-\d{2})/.exec(t);
      const ga = /"generatedAt"\s*:\s*"([^"]+)"/.exec(t);
      const o = { explicit: false, source: path, updatedAt: upd };
      if (sd) o.sessionDate = sd[1];
      if (ga) o.generatedAt = ga[1];
      if (path === "live") {
        try { const j = JSON.parse(t); if (j && j.status === "ok" && typeof j.readAt === "string") o.readAt = j.readAt; } catch { return; }
      }
      freshness(o);
    }).catch(() => {});
  }
  function takeMeta(p) {
    FRESH.meta = true;
    p.then((r) => (r && r.ok ? r.clone().json() : null)).then((j) => {
      if (j && isoDay(j.sessionDate)) { FRESH.nightly = j.sessionDate.slice(0, 10); FRESH.settled = true; paintFresh(); }
    }).catch(() => {});
  }
  const GATE = { on: null };
  const gateAt = (v) => {
    let t = 0;
    try { if (v) sessionStorage.setItem("flows:gate", v); else t = +sessionStorage.getItem("flows:gate") || 0; } catch {}
    try {
      if (v) document.cookie = "flows_gate=" + v + "; Max-Age=600; Path=/flows; SameSite=Lax";
      else if (!t) t = +(/(?:^|; )flows_gate=(\d+)/.exec(document.cookie) || [0, 0])[1];
    } catch {}
    return t;
  };
  function showGate(kind, why) {
    GATE.on = kind;
    const bar = $("fxBar"), fresh = $("fxFresh"), old = $("fxGate");
    if (old) old.remove();
    if (fresh) fresh.hidden = !!kind;
    if (bar) bar.classList.toggle("is-gated", !!kind);
    if (!bar || !kind) return;
    const out = kind === "out", name = out ? "Signed out, sign in" : "Unavailable";
    const A = { class: "ui-fresh", id: "fxGate", "data-state": kind, "aria-label": name, title: name };
    const label = h("span", { class: "fx-fresh-l" }, out ? "Signed out " + MID + " sign in" : name);
    bar.append(out
      ? h("a", { ...A, href: "/flows/login/" }, glyph("stop"), label)
      : h("button", { ...A, type: "button", ...POP, "data-info": info({ title: name, state: "unavailable", lead: why }) }, glyph("unavailable"), label));
  }
  function gate(r) {
    if (r.status === 401) {
      if (GATE.on === "out") return;
      const t = Date.now();
      if (t - gateAt() < 6e5) { showGate("out"); return; }
      gateAt(t);
      location.replace("/flows/");
    } else if (r.status === 403 && !GATE.on) {
      const m = r.headers.get("cf-mitigated");
      if (m || !/json/.test(r.headers.get("content-type") || "")) showGate("off", "The network edge refused this page’s requests" + (m ? " (" + m + ")" : "") + ". The readings are unchanged; try again in a minute.");
    } else if (r.ok && GATE.on === "off" && !FIXTURE.hit.on) showGate(null);
  }
  const HANG = new Promise(() => {});
  const DEADLINE_MS = 20000;
  const BODY = ["json", "text", "blob", "arrayBuffer"];
  function earlyOf(input, method) {
    if (method !== "GET" || typeof input !== "string") return null;
    const el = $("fxEarly"), held = el && el.reads instanceof Map ? el.reads : null;
    const e = held ? held.get(input) : null;
    if (e) held.delete(input);
    return e || null;
  }
  function bounded(input, init) {
    const o = init || {};
    const own = typeof input === "string" || (typeof URL === "function" && input instanceof URL);
    const method = String(o.method || (input && input.method) || "GET").toUpperCase();
    const early = earlyOf(input, method);
    if (!own || method !== "GET" || o.signal || typeof AbortController !== "function") {
      if (!early) return { p: nativeFetch(input, o), stop() {} };
      if (o.signal && o.signal.aborted) early.c.abort(o.signal.reason);
      else if (o.signal) o.signal.addEventListener("abort", () => early.c.abort(o.signal.reason), { once: true });
      return { p: early.p, stop() {} };
    }
    const ms = Number(o.deadlineMs) > 0 ? Number(o.deadlineMs) : DEADLINE_MS;
    const ctl = early ? early.c : new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    const stop = () => clearTimeout(timer);
    const rest = { ...o, signal: ctl.signal };
    delete rest.deadlineMs;
    const p = (early ? early.p : nativeFetch(input, rest)).then((r) => {
      for (const k of BODY) {
        const f = r[k];
        if (typeof f === "function") r[k] = function () { return f.apply(r, arguments).finally(stop); };
      }
      return r;
    }, (e) => { stop(); throw e; });
    return { p, stop };
  }
  if (nativeFetch) {
    window.fetch = function (input, init) {
      const url = String((input && input.url) || input || "");
      if (url.indexOf("/api/flows/") < 0) return nativeFetch(input, init);
      if (GATE.on === "out" || FIXTURE.hit.on) return HANG;
      const { p, stop } = bounded(input, init);
      if (url.indexOf("/api/flows/meta") >= 0) takeMeta(p);
      if (url.indexOf("/api/flows/now") >= 0) watchNow(p, url.indexOf("?") > 0);
      p.then((r) => observe(url, r), () => {});
      return p.then(async (r) => {
        try { gate(r); } catch {}
        if (r.status === 401) { stop(); return HANG; }
        if (!FIXTURE.host && r.ok) {
          const t = await bodyText(r).catch(() => "");
          const name = FIXTURE.nameIn(t);
          if (name || FIXTURE.marked(t)) { stop(); quarantine(name); return HANG; }
        }
        return r;
      });
    };
  }

  const PAL = {};
  const PAL_G = { focus: ["star", "Focus"], fund: ["stack", "ETF"], index: ["market", "Index"], board: ["boards", "Board"], cross: ["layers", "Card"] };
  async function paletteRows() {
    if (PAL.loading) return PAL.loading;
    if (GATE.on === "out") return [];
    const get = (u) => (nativeFetch ? nativeFetch(u, { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null));
    PAL.loading = Promise.all(["board?side=long", "board?side=short", "board?side=watch", "scoretrack", "roster", "lk?k=strips"].map((k) => get("/api/flows/" + k)))
      .then((all) => {
        const [L, S, W, T, R, V] = all;
        if (!all.some(Boolean)) { PAL.loading = null; return []; }
        const by = new Map();
        const add = (r, side, session) => {
          if (!r || typeof r.t !== "string") return;
          const t = r.t.toUpperCase();
          if (FIXTURE.refuses(t)) return;
          if (!by.has(t)) by.set(t, { t, side, sector: r.sector || null, px: num(r.px), s: num(r.s), session });
        };
        for (const [p, side] of [[L, "Bullish"], [S, "Bearish"], [W, "Watch"]]) if (p && Array.isArray(p.rows)) for (const r of p.rows) add(r, side, p.sessionDate);
        if (T && Array.isArray(T.names)) for (const n of T.names) add({ t: n.t, s: n.last }, "Score", T.sessionDate);
        const D = (R && R.depth) || {};
        for (const t in D) add({ t }, null, R.sessionDate);
        const rows = [...by.values()];
        const now = V && V.rows && Array.isArray(V.fields) && V.session >= ((L && L.sessionDate) || "") ? V : null;
        const at = (r, k) => (now && now.rows[r.t] ? num(now.rows[r.t][now.fields.indexOf(k)]) : null);
        for (const r of rows) {
          r.d = PAL_G[D[r.t]];
          if (at(r, "px") !== null) { r.px = at(r, "px"); r.chg = at(r, "chg"); r.session = null; }
        }
        return rows;
      });
    return PAL.loading;
  }
  let paletteSource = null;
  let drawerSide = null, drawerClose = null;
  function ensurePalette() {
    let d = $("fxPal");
    if (d) return d;
    d = h("dialog", { class: "ui-pal", id: "fxPal", "aria-label": "Find a name" },
      h("div", { class: "ui-pal-in" }, glyph("search"),
        h("input", { id: "fxPalQ", type: "search", placeholder: "Ticker or sector", autocomplete: "off", spellcheck: "false", autocapitalize: "characters", role: "combobox", "aria-expanded": "true", "aria-controls": "fxPalL", "aria-autocomplete": "list" }),
        h("button", { class: "fx-iconbtn", type: "button", "aria-label": "Close", style: { "margin-left": "0" }, onclick: () => d.close() }, glyph("x"))),
      h("ul", { class: "ui-pal-list", id: "fxPalL", role: "listbox", "aria-label": "Names" }));
    document.body.append(d);
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
    return d;
  }
  function openPalette() {
    const d = ensurePalette();
    const q = $("fxPalQ"), L = $("fxPalL");
    const A = window.FlowsUI.asset, called = (t) => (A && A.short(t)) || "";
    if (A) q.placeholder = "Ticker, company or sector";
    let sel = 0, shown = [];
    const go = (t) => { d.close(); location.href = "/flows/ticker/?t=" + encodeURIComponent(t); };
    const render = (rows) => {
      const t = q.value.trim().toUpperCase();
      const rank = (r) => (!t ? 5 : r.t === t ? 0 : r.t.startsWith(t) ? 1 : r.t.includes(t) ? 2 : (" " + called(r.t).toUpperCase()).includes(" " + t) ? 3 : (r.sector || "").toUpperCase().includes(t) ? 4 : 9);
      shown = rows.map((r) => [rank(r), r]).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0] || !/,[FEI]/.test(a[1].d) - !/,[FEI]/.test(b[1].d) || Math.abs(b[1].s || 0) - Math.abs(a[1].s || 0)).map((x) => x[1]).slice(0, 40);
      if (t && /^[A-Z][A-Z0-9.\-]{0,9}$/.test(t) && !shown.some((r) => r.t === t)) shown.push({ t, px: null, s: null, open: true });
      sel = clamp(sel, 0, Math.max(0, shown.length - 1));
      L.replaceChildren(...shown.map((r, i) => {
        const opt = h("li", { class: "ui-pal-opt", role: "option", id: "fxPo" + i, "aria-selected": String(i === sel) },
          h("b", null, r.t),
          h("span", null, r.d ? glyph(r.d[0]) : null, r.open ? "Not screened, opens its quote" : [r.sector, r.side ? r.side + (r.s === null ? "" : " " + F.signed(r.s)) : r.d && r.d[1]].filter(Boolean).join(" " + MID + " ")),
          h("span", { class: "ui-pal-px" }, r.px === null ? "" : F.px(r.px)),
          h("span", { class: "ui-num", "data-tone": num(r.chg) === null ? null : tone(r.chg) }, num(r.chg) !== null ? F.pct(r.chg, 2, true) : r.px !== null && r.session ? WEEK[new Date(r.session + "T12:00Z").getUTCDay()] : ""),
          h("span", { class: "ui-pal-n" }, called(r.t)), A ? A.mark(r.t, { size: 24 }) : null);
        opt.addEventListener("click", () => go(r.t));
        opt.addEventListener("pointermove", () => { if (sel !== i) { sel = i; paintSel(); } });
        return opt;
      }));
      if (!shown.length) L.append(h("li", { class: "ui-pal-empty", role: "presentation" }, rows.length ? "No match" : loaded ? "No names" : "Loading names"));
      paintSel();
    };
    const paintSel = () => {
      [...L.children].forEach((n, i) => n.setAttribute && n.classList.contains("ui-pal-opt") && n.setAttribute("aria-selected", String(i === sel)));
      q.setAttribute("aria-activedescendant", shown.length ? "fxPo" + sel : "");
      const n = $("fxPo" + sel);
      if (n) n.scrollIntoView({ block: "nearest" });
    };
    let rows = [], loaded = false;
    q.oninput = () => { sel = 0; render(rows); };
    q.onkeydown = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); paintSel(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); paintSel(); }
      else if (e.key === "Enter" && shown[sel]) { e.preventDefault(); go(shown[sel].t); }
      else if (e.key === "Escape") { e.preventDefault(); d.close(); }
    };
    q.value = "";
    render(rows);
    if (!d.open) d.showModal();
    q.focus();
    Promise.resolve(paletteSource ? paletteSource() : paletteRows()).catch(() => []).then((r) => { rows = Array.isArray(r) ? r : []; loaded = true; if (d.open) render(rows); });
    if (A && A.status() !== "ok") A.load().then(() => { if (d.open) render(rows); });
  }
  function initShell() {
    const body = document.body;
    const bar = $("fxBar");
    if (!body || !bar) return;
    const side = $("fxSide");
    const btn = $("fxSideBtn");
    const scrim = $("fxScrim");
    const sideKeep = (v) => { try { if (v === undefined) { const m = /(?:^|; )fx_side=([01])/.exec(document.cookie); return m ? m[1] === "1" : null; } document.cookie = "fx_side=" + (v === null ? "; Max-Age=0" : +v + "; Max-Age=31536000") + "; Path=/flows; SameSite=Lax"; } catch (_) { } return null; };
    const rest = () => body.dataset.design === "2" && body.dataset.rail !== "pin";
    const wide = () => WIDE.matches && !rest();
    let sidePref = sideKeep();
    let peek = false;
    if (rest()) sidePref = null;
    const behind = ["fxBar", "flowsMain", "fxTabs", "askDock"].map($).filter(Boolean);
    const sideOn = () => sidePref ?? wide();
    const sidePaint = () => {
      const on = sideOn(), drawer = on && !wide(), modal = drawer && !peek;
      body.classList.toggle("has-side-open", drawer);
      body.classList.toggle("is-side-peek", drawer && peek);
      body.classList.toggle("is-side-collapsed", !on && wide());
      if (modal !== body.fxDrawer) for (const n of behind) n.inert = body.fxDrawer = modal;
      if (btn) btn.setAttribute("aria-expanded", on);
    };
    const sideSet = (on, kept) => { sidePref = on === wide() ? null : on; if (!on) peek = false; if (kept && !rest()) sideKeep(sidePref); sidePaint(); };
    const sideFocus = () => { const a = side.querySelector(".flows-rail a.is-on") || side.querySelector("a"); if (a) a.focus({ preventScroll: true }); };
    const closeDrawer = (focus, kept) => { if (wide() || !sideOn()) return; sideSet(false, kept); if (focus && btn) btn.focus(); };
    drawerClose = closeDrawer;
    if (btn && side) {
      drawerSide = (on, p) => { peek = Boolean(on && p); sideSet(Boolean(on), false); };
      btn.addEventListener("click", () => { const on = peek || !sideOn(); peek = false; sideSet(on, true); if (on && !wide()) setTimeout(sideFocus, 30); });
      if (scrim) scrim.addEventListener("click", () => closeDrawer(true, true));
      side.addEventListener("click", (e) => { if (rest() && !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.target.closest("a[href]")) closeDrawer(); });
      onDoc("keydown", (e) => { if (e.key === "Escape") closeDrawer(true, true); });
      WIDE.addEventListener("change", sidePaint);
      sidePaint();
      if (sidePref && !wide()) sideFocus();
    }

    const title = $("fxBarT");
    const heroes = [...document.querySelectorAll("[data-fx-hero]")];
    if (heroes.length && window.IntersectionObserver) {
      bar.classList.add("has-hero");
      const seen = new Map(), laid = new Map();
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          laid.set(e.target, e.boundingClientRect.height > 2);
          seen.set(e.target, e.isIntersecting && e.boundingClientRect.height > 2);
        }
        const visible = heroes.some((n) => seen.get(n));
        bar.classList.toggle("is-scrolled", !visible && heroes.some((n) => laid.get(n)));
      }, { rootMargin: `-${Math.round(bar.getBoundingClientRect().height || 56)}px 0px 0px 0px`, threshold: [0, 0.01] });
      heroes.forEach((n) => io.observe(n));
    } else bar.classList.remove("has-hero");
    const titleSrc = document.querySelector("[data-fx-title]");
    if (titleSrc && title && window.MutationObserver) {
      const sync = () => { const t = titleSrc.textContent.trim(); if (t) title.textContent = t; };
      new MutationObserver(sync).observe(titleSrc, { childList: true, characterData: true, subtree: true });
      sync();
    }

    const kbd = bar.querySelector(".fx-search kbd");
    if (kbd && !/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "")) kbd.textContent = "Ctrl K";
    onDoc("click", (e) => {
      const a = e.target instanceof Element ? e.target.closest("#fxSearch, [data-fx-search]") : null;
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button > 0) return;
      e.preventDefault();
      closeDrawer(false);
      openPalette();
    });
    onDoc("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && String(e.key).toLowerCase() === "k") { e.preventDefault(); closeDrawer(false); openPalette(); }
    });

    if (!POPS) {
      const why = "This browser is older than Flows supports, so explanations cannot open in it. A newer browser or device shows them.";
      bar.append(h("span", { class: "ui-fresh", id: "fxOld", "data-state": "old", title: why }, glyph("unavailable"), h("span", { class: "fx-fresh-l" }, "Old browser"), h("span", { class: "visually-hidden" }, why)));
    }
    const fresh = $("fxFresh");
    if (fresh) {
      fresh.setAttribute("aria-controls", "fxPop");
      fresh.addEventListener("click", (e) => {
        e.preventDefault();
        if (anchor === fresh && popOpen()) { closeInfo(); return; }
        const sky = window.FlowsUI.sky;
        openInfo(fresh, sky ? sky.session(freshness.model()) : freshDetails());
      });
      setTimeout(() => { if (!FRESH.meta && !FRESH.sessionDate && nativeFetch && !GATE.on) takeMeta(nativeFetch("/api/flows/meta", { credentials: "same-origin" })); }, 800);
      setTimeout(() => { FRESH.settled = true; paintFresh(); }, 6000);
      setInterval(paintFresh, 30000);
      paintFresh();
    }
  }

  const nnTimer = new WeakMap(), nnBusy = new Set();
  function nn(el, state, key) {
    if (el) {
      clearTimeout(nnTimer.get(el));
      el.dataset.nn = state;
      if (state === "spoke") nnTimer.set(el, setTimeout(() => { if (el.dataset.nn === "spoke") el.dataset.nn = "idle"; }, 1100));
    }
    if (key) {
      if (state === "think" || state === "refresh") nnBusy.add(key); else nnBusy.delete(key);
      document.documentElement.toggleAttribute("data-nn-busy", nnBusy.size > 0);
    }
    return state;
  }

  const shell = Object.freeze({
    init: initShell,
    openPalette,
    paletteSource: (fn) => { paletteSource = typeof fn === "function" ? fn : null; },
    title: (text) => { const t = $("fxBarT"); if (t && text) t.textContent = String(text); },
    closeSidebar: () => { if (drawerClose) drawerClose(false); },
    side: (on, p) => { if (drawerSide) drawerSide(on, p); },
  });

  const loadJs = (src, free) => new Promise((ok, no) => {
    const n = h("script", { src, onload: ok, onerror: () => { n.remove(); no(); } });
    n.async = !!free;
    document.head.append(n);
  });

  const queued = new Map();
  function defer(group, o = {}) {
    if (queued.has(group)) return queued.get(group);
    const srcs = [...document.querySelectorAll('i[data-defer="' + group + '"]')].map((i) => i.dataset.src), slot = o.el, name = o.label || group;
    let done, again;
    const ask = (text, label, fn) => {
      const q = h("p", { class: "ui-defer", role: "status" }, text, h("button", { type: "button", onclick: () => { slot.tabIndex = -1; slot.focus({ preventScroll: true }); q.remove(); again = 1; fn(); } }, label));
      slot.prepend(q);
    };
    const go = async () => {
      try { while (srcs.length) { await loadJs(srcs[0], o.free); srcs.shift(); } done(); if (again) announce(name + " loaded."); } catch { if (slot) { ask(name + " is unavailable: its script did not load.", "Retry", go); if (again) announce(name + " did not load."); } }
    };
    const start = () => (slot && navigator.connection && navigator.connection.saveData ? ask("Data Saver is on.", "Load " + name.toLowerCase(), go) : go());
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(start, { timeout: 1500 }) : setTimeout(start, 200));
    const see = () => {
      if (o.when === "now") return start();
      if (o.when !== "visible" || !slot) return idle();
      const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); idle(); } }, { rootMargin: "200px" });
      io.observe(slot);
    };
    queued.set(group, new Promise((r) => { done = r; }));
    if (document.readyState === "complete") see(); else addEventListener("load", see, { once: true });
    return queued.get(group);
  }

  const link = (() => {
    const q = [], me = document.currentScript && document.currentScript.src;
    let impl, asked, ready;
    const run = (f, d) => {
      if (impl) return f();
      if (!asked && me) { asked = 1; loadJs(me.replace("flows-ui.js", "flows-link.js")).catch(() => {}); }
      if (q.length < 64) q.push(f);
      return d;
    };
    const body = new Promise((r) => (ready = r));
    const api = {
      attach(i) { impl = i; delete api.attach; ready(); q.splice(0).forEach((f) => f()); },
      ready: () => (run(Object, 0), body),
      join(o, c) {
        let r, g;
        return run(() => { r = impl.join(o, c); if (g) r.leave(); return r; }, 0) || { leave() { g = 1; if (r) r.leave(); } };
      },
      cursor: (...a) => (a.length ? run(() => impl.cursor(...a), null) : impl ? impl.cursor() : null),
      describe: () => run(() => impl.describe(), { scene: null, mode: null, tau: null, clock: null, selection: {} }),
    };
    for (const m of ["emit", "context", "popout"]) api[m] = (...a) => run(() => impl[m](...a), false);
    return api;
  })();

  const keepSrc = document.currentScript && document.currentScript.src;
  if (keepSrc) onDoc("focusin", () => loadJs(keepSrc.replace("flows-ui.js", "flows-focus-keep.js")).catch(() => {}), { capture: true, once: true });

  window.FlowsUI = Object.freeze({
    MINUS, DASH, MID,
    isNum,
    fmtSigned, fmtStamp,
    emptyState,
    staleness,
    scoreStrip,
    h, s, glyph, cssVar, num, clamp, F, tone, cap, reduced: () => REDUCED.matches,
    STATES, stateOf, worst, partial,
    info, infoButton, stateButton, openInfo, closeInfo, announce,
    roll, metric, updateMetric, metrics,
    ring, divRing, iconChip, gaugeChip, chips,
    segmented, tag, calibTag, capsule, key, legend, robustness,
    silent, dash, listRow, list, tile, split, moduleCard,
    freshness, freshAggregate, freshAll, defer, nn, link, shell, depths: PAL_G,
    fixture: Object.freeze({ host: FIXTURE.host, nameIn: FIXTURE.nameIn, marked: FIXTURE.marked, isTicker: FIXTURE.isTicker, refuses: FIXTURE.refuses }),
  });

  if (document.readyState === "loading") onDoc("DOMContentLoaded", initShell, { once: true });
  else initShell();
})();
