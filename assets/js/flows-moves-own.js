(() => {
  "use strict";

  const STEP = 0.25, CADENCE_MS = 15 * 60 * 1000, SLACK_MS = 60 * 1000, AGAIN_MS = 5 * 60 * 1000;
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const levelOf = (x) => (x.a >= 3 ? 3 : x.a >= 2 ? 2 : 0);

  function rowsOf(body, known, event) {
    return body.t.map((t, i) => {
      const z = num(body.z[i]), own = num(body.own[i]), chg = num(body.chg[i]), span = num(body.span[i]), k = known.get(t) || {};
      if (z === null || own === null || chg === null) return null;
      const m = z / 100;
      return { t, bp: { chg, own }, chg: chg / 1e4, own: own / 1e4, span: span === null ? null : span / 1e4, sure: span === null || Math.abs(own) > span, m, a: Math.abs(m), z: m, o2: num(body.o2[i]), o3: num(body.o3[i]), n: num(body.n[i]), iv: num(k.iv), sig: null, f2: null, f3: null, sector: k.sector || null, cap: k.cap || null, ed: num(k.ed), ...event(k) };
    }).filter(Boolean);
  }

  function rarity(x) {
    const level = levelOf(x), hits = level === 3 ? x.o3 : level === 2 ? x.o2 : null;
    if (!level || !Number.isInteger(hits) || hits < 0 || !(x.n >= hits)) return null;
    return { level, hits, short: hits ? "1 in " + Math.max(1, Math.round(x.n / hits)) : "none in " + x.n, text: level + " usual days or more on its own: " + (hits ? hits + " of its last " + x.n + " sessions" : "none of its last " + x.n + " sessions") };
  }
  const why = (x) => (x.a < 2 ? "No count is kept below 2 usual days." : "The count of days like it is not on record.");
  const whyShort = (x) => (x.a < 2 ? "under 2x" : "no count");

  function sig(x) {
    const level = levelOf(x), hits = level === 3 ? x.o3 : x.o2, out = { t: x.t, z: x.m, level: level || null, hits: null, p: null };
    if (x.event !== true && x.event !== false) return { ...out, state: "unplaced", level: null };
    if (x.event === true) return { ...out, state: "event", level: null };
    if (!level) return { ...out, state: "below", p: 1 };
    return Number.isInteger(hits) && hits >= 0 && x.n >= hits ? { ...out, state: "tested", hits, p: (hits + 1) / (x.n + 1) } : { ...out, state: "nocount" };
  }

  function usual(rows, reading) {
    const day = reading(rows.map((x) => x.m));
    if (!day) return null;
    const want = (key) => rows.reduce((a, x) => a + (x.n > 0 && Number.isInteger(x[key]) ? x[key] / x.n : 0), 0);
    return { ...day, two: { ...day.two, want: want("o2") }, three: { ...day.three, want: want("o3") } };
  }

  function curve(year) {
    if (!Array.isArray(year) || year.length < 6 || !year.every((v) => Number.isInteger(v) && v >= 0)) return null;
    const all = year.reduce((a, v) => a + v, 0), inner = year.slice(1, -1), edge = (inner.length * STEP) / 2;
    if (!all) return null;
    const at = (i) => (i >= 0 && i < inner.length ? inner[i] / all / STEP : 0);
    return (z) => { const u = (z + edge) / STEP - 0.5, i = Math.floor(u), t = u - i, s = 1 - t; return (at(i - 1) * s ** 3 + at(i) * (3 * t ** 3 - 6 * t * t + 4) + at(i + 1) * (3 * s ** 3 - 6 * s * s + 4) + at(i + 2) * t ** 3) / 6; };
  }

  const BELOW = "Below 2 usual days: not tested, but counted in the correction.";
  const LACK = Object.freeze({ pending: "The split of every name appears after the next nightly run.", unsplit: "The split of every name appears after the next nightly run.", thin: "Tonight\u2019s split has too few sessions.", unreadable: "The split of every name could not be read." });
  const lack = (body) => (body && body.status === "ok" && Array.isArray(body.t) ? null : LACK[body && Object.hasOwn(LACK, body.status) ? body.status : "unreadable"]);
  const due = (body, now, open) => { if (!open) return null; const at = body && body.live ? Date.parse(body.readAt) : NaN; return Number.isFinite(at) ? Math.max(SLACK_MS, at + CADENCE_MS + SLACK_MS - now) : AGAIN_MS; };

  const INFO = Object.freeze([
    "On its own: the move less its market part and its group part.",
    "The market part is the name\u2019s beta times SPY. The group part is its loading times the others\u2019 mean.",
    "A usual day is 1.48 times the middle distance from the middle day.",
    "The curve is every name\u2019s own days over the fitted year, not a bell.",
    "How often counts its own days that large, up or down.",
    "Grey: the range of its own part holds zero, so no sign is decided.",
    "A name whose group has too few prices is not split or drawn.",
  ]);

  const model = Object.freeze({ rowsOf, rarity, why, whyShort, sig, usual, curve, lack, due, INFO, BELOW });
  if (typeof document === "undefined") { globalThis.__MovesOwnTest = model; return; }
  const UI = window.FlowsUI;
  if (!UI || UI.movesOwn) return;
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { movesOwn: model }));
})();
