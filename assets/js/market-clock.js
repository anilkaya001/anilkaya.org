(() => {
  "use strict";
  const page = typeof document !== "undefined", board = page && document.getElementById("marketBoard"), list = page && document.getElementById("dayRows");
  if (page && (!board || !list)) return;

  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul" }).format(0);
  } catch {
    if (board) board.remove();
    return;
  }

  const IST = "Europe/Istanbul";
  const MARKETS = [
    { city: "Tokyo",     tz: "Asia/Tokyo",       open: [9, 0],  close: [15, 30] },
    { city: "Shanghai",  tz: "Asia/Shanghai",    open: [9, 30], close: [15, 0] },
    { city: "Hong Kong", tz: "Asia/Hong_Kong",   open: [9, 30], close: [16, 0] },
    { city: "Mumbai",    tz: "Asia/Kolkata",     open: [9, 15], close: [15, 30] },
    { city: "İstanbul",  tz: "Europe/Istanbul",  open: [10, 0], close: [18, 0] },
    { city: "London",    tz: "Europe/London",    open: [8, 0],  close: [16, 30] },
    { city: "Frankfurt", tz: "Europe/Berlin",    open: [9, 0],  close: [17, 30] },
    { city: "New York",  tz: "America/New_York", open: [9, 30], close: [16, 0] },
  ];
  const TRADING = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  const DAYS = {
    "Tokyo": { known: "271231", shut: "261231 270101 270111 270211 270223 270322 270429 270503 270504 270505 270719 270811 270920 270923 271011 271103 271123 271231" },
    "Shanghai": { known: "271231", shut: "270101 270205 270208 270209 270210 270211 270212 270405 270503 270504 270505 270609 270915 271001 271004 271005 271006 271007" },
    "Hong Kong": { known: "271231", shut: "261225 270101 270208 270209 270326 270329 270405 270513 270609 270701 270916 271001 271008 271227", half: "261224 261231 270205 271224 271231", till: [12, 0] },
    "Mumbai": { known: "270228", shut: "261225 270126" },
    "İstanbul": { known: "271231", shut: "270101 270309 270310 270311 270423 270517 270518 270519 270715 270830 271029", half: "270308 271028", till: [12, 30] },
    "London": { known: "271231", shut: "261225 261228 270101 270326 270329 270503 270531 270830 271227 271228", half: "261224 261231 271224 271231", till: [12, 30] },
    "Frankfurt": { known: "271231", shut: "261224 261225 261231 270101 270326 270329 271224 271231", half: "261230 271230", till: [14, 0] },
    "New York": { known: "271231", shut: "261225 270101 270118 270215 270326 270531 270618 270705 270906 271125 271224", half: "261224 271126", till: [13, 0] },
  };
  const DAY_MS = 86400000;

  const partsFmt = new Map();
  function tzParts(tz, ms) {
    let fmt = partsFmt.get(tz);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: tz, hour12: false, weekday: "short",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit",
      });
      partsFmt.set(tz, fmt);
    }
    const o = {};
    for (const { type, value } of fmt.formatToParts(ms)) o[type] = value;
    return o;
  }

  function tzOffset(tz, ms) {
    const o = tzParts(tz, ms);
    return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour % 24, +o.minute, +o.second) - Math.floor(ms / 1000) * 1000;
  }

  function zonedToUtc(tz, y, mo, d, h, mi) {
    const wall = Date.UTC(y, mo - 1, d, h, mi, 0);
    let t = wall - tzOffset(tz, wall);
    t = wall - tzOffset(tz, t);
    return t;
  }

  const istHM = new Intl.DateTimeFormat("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: false });
  const istWeekday = new Intl.DateTimeFormat("en-GB", { timeZone: IST, weekday: "short" });

  function sessionOn(m, ms) {
    const local = tzParts(m.tz, ms), day = local.year.slice(2) + local.month + local.day, { known, shut, half = "", till } = DAYS[m.city];
    if (!TRADING.has(local.weekday) || shut.includes(day)) return null;
    const [h, min] = half.includes(day) ? till : m.close;
    return {
      openMs: zonedToUtc(m.tz, +local.year, +local.month, +local.day, m.open[0], m.open[1]),
      closeMs: zonedToUtc(m.tz, +local.year, +local.month, +local.day, h, min),
      sure: day <= known,
    };
  }

  function nextSession(m, nowMs) {
    for (let i = 0; i < 14; i++) {
      const s = sessionOn(m, nowMs + i * DAY_MS);
      if (s && nowMs < s.closeMs) return { ...s, isOpen: nowMs >= s.openMs };
    }
    return null;
  }

  function hoursMinutes(ms) {
    const total = Math.max(0, Math.round(ms / 60000));
    return total < 60 ? total + "m" : Math.floor(total / 60) + "h " + String(total % 60).padStart(2, "0") + "m";
  }

  const spell = (ms) => { const total = Math.max(1, Math.round(ms / 60000)), h = Math.floor(total / 60), m = total % 60; return (h ? h + " h" : "") + (h && m ? " " : "") + (m ? m + " min" : ""); };

  const wallShare = (ms) => { const o = tzParts(IST, ms); return ((+o.hour % 24) * 60 + +o.minute + +o.second / 60) / 1440; };

  const node = (tag, cls, parent) => { const el = document.createElement(tag); el.className = cls; if (parent) parent.append(el); return el; };
  if (typeof document === "undefined") { globalThis.__MarketClockTest = { MARKETS, nextSession, sentence }; return; }

  const rows = MARKETS.map((m) => {
    const row = node("li", "market", list), text = node("span", "market__text", row);
    node("span", "market__city", text).textContent = m.city;
    const status = node("span", "market__status", text), quote = node("span", "market__quote", text);
    quote.dataset.city = m.city;
    const bar = node("span", "market__bar", row), done = node("i", "market__done", bar);
    bar.setAttribute("aria-hidden", "true");
    return { m, row, status, bar, done };
  });

  const line = document.getElementById("dayLine"), said = document.getElementById("daySaid"), then = document.getElementById("dayThen"), clock = document.getElementById("dayClock");
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  const pct = (v) => (100 * v).toFixed(3) + "%";

  function sumLine(spans) {
    if (!line) return;
    const cuts = [...new Set([0, 1, ...spans.flatMap(([a, b]) => [a, b])])].filter((v) => v >= 0 && v <= 1).sort((a, b) => a - b), deepest = Math.max(1, ...cuts.map((c) => spans.filter(([a, b]) => a <= c && c < b).length));
    const parts = cuts.slice(1).map((b, i) => { const a = cuts[i], mid = (a + b) / 2, n = spans.filter(([p, q]) => p <= mid && mid < q).length; return { a, b, k: n / deepest }; });
    const text = JSON.stringify(parts);
    if (line.dataset.parts === text) return;
    line.dataset.parts = text;
    for (const old of [...line.querySelectorAll("i")]) old.remove();
    for (const p of parts) { const el = node("i", "", line); el.style.left = pct(p.a); el.style.width = pct(p.b - p.a); el.style.setProperty("--k", p.k.toFixed(3)); }
  }

  function sentence(states, now) {
    const open = states.filter((s) => s.next && s.next.isOpen), names = open.map((s) => s.m.city), shut = states.filter((s) => s.next && !s.next.isOpen);
    const next = shut.reduce((a, s) => (!a || s.next.openMs < a.next.openMs ? s : a), null), last = open.reduce((a, s) => (!a || s.next.closeMs < a.next.closeMs ? s : a), null);
    if (states.some((s) => !s.next || !s.next.sure)) return ["By the clock, " + (names.length ? names.length + " of " + states.length : "none") + (names.length > 1 ? " are open." : " is open."), ""];
    const first = !names.length ? "Every market is closed." : names.length === 1 ? "Only " + names[0] + " is open." : names.length + " of " + states.length + " markets are open.";
    if (last && (!next || last.next.closeMs < next.next.openMs)) return [first, (names.length === 1 ? "It" : last.m.city) + " closes in " + spell(last.next.closeMs - now) + "."];
    if (!next) return [first, ""];
    const far = next.next.openMs - now > 20 * 3600000;
    return [first, next.m.city + " opens " + (far ? new Intl.DateTimeFormat("en-GB", { timeZone: IST, weekday: "long" }).format(next.next.openMs) + " at " + istHM.format(next.next.openMs) : "in " + spell(next.next.openMs - now)) + "."];
  }

  function render() {
    const now = Date.now(), at = wallShare(now), spans = [], states = [];
    board.style.setProperty("--now", pct(at));
    put(clock, istHM.format(now));
    for (const c of rows) {
      const s = nextSession(c.m, now);
      states.push({ m: c.m, next: s });
      if (!s) {
        c.row.dataset.open = "false";
        put(c.status, "\u2014");
        continue;
      }
      const a = wallShare(s.openMs), b = a + (s.closeMs - s.openMs) / DAY_MS;
      spans.push([a, b]);
      c.row.style.setProperty("--a", pct(a));
      c.row.style.setProperty("--b", pct(b));
      c.row.dataset.side = a < 0.36 ? "after" : "before";
      if (s.isOpen) {
        c.row.dataset.open = "true";
        c.done.style.transform = "scaleX(" + ((now - s.openMs) / (s.closeMs - s.openMs)).toFixed(4) + ")";
        c.status.replaceChildren(Object.assign(document.createElement("b"), { textContent: "Open" }), " \u00b7 closes in " + hoursMinutes(s.closeMs - now));
      } else {
        const day = istWeekday.format(s.openMs), today = istWeekday.format(now);
        c.row.dataset.open = "false";
        c.status.replaceChildren(Object.assign(document.createElement("i"), { textContent: "opens " }), "in ", Object.assign(document.createElement("b"), { textContent: hoursMinutes(s.openMs - now) }), " \u00b7 " + (day === today ? "" : day + " ") + istHM.format(s.openMs));
      }
    }
    sumLine(spans);
    const [first, second] = sentence(states, now);
    put(said, first);
    put(then, second);
  }

  let timer = null;
  function start() {
    render();
    if (timer === null) timer = setInterval(render, 30000);
  }
  function stop() {
    if (timer !== null) { clearInterval(timer); timer = null; }
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  start();
  board.dataset.ready = "1";
})();
