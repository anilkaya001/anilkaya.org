(() => {
  "use strict";

  const UI = window.FlowsUI, M = UI && UI.fieldModel;
  if (!UI || !M || UI.fieldRead) return;
  const { F } = UI, { real, clamp } = M;
  const NONE = 0, HELD = 1, READ = 2, ENOUGH = 5, PACK = 3, GAP_MIN = 20, NEAREST = 12;
  const absent = (n) => new Float64Array(n).fill(NaN);
  const names = (n) => F.int(n) + (n === 1 ? " name" : " names");

  const enough = (read, of) => read > 0 && (read >= ENOUGH || read * 2 >= of);

  function reading(field, m, lens, session, minute) {
    const n = field.n, live = M.swift(lens), rep = minute !== null && session && minute < session.end ? M.replayAt(field, m, session, minute) : null, older = m.fresh ? m.past : null;
    const values = absent(n), past = absent(n), state = new Uint8Array(n), px = absent(n), chg = absent(n), priced = new Uint8Array(n), nightly = live ? null : m[lens.id];
    for (let i = 0; i < n; i++) {
      const on = m.on[i] === 1, own = rep ? (on ? rep : null) : m.fresh ? (on ? m.now : null) : m.past, v = nightly ? nightly[i] : own ? own[lens.id][i] : NaN, p = live && older ? older[lens.id][i] : NaN;
      if (own && own.px[i] > 0) { px[i] = own.px[i]; chg[i] = own.chg[i]; priced[i] = READ; } else if (older && older.px[i] > 0) { px[i] = older.px[i]; chg[i] = older.chg[i]; priced[i] = HELD; }
      if (real(v)) { values[i] = v; state[i] = READ; } else if (real(p)) { past[i] = p; state[i] = HELD; }
    }
    const figure = (own) => { const at = own.filter((i) => state[i] === READ), v = M.middle(at.map((i) => values[i])); return { v, at, read: at.length, of: own.length, ok: v !== null && enough(at.length, own.length) }; };
    const members = field.sectors.map(() => []), count = { read: 0, held: 0, none: 0, up: 0, dn: 0, near: 0 };
    field.sec.forEach((s, i) => { if (members[s]) members[s].push(i); });
    for (let i = 0; i < n; i++) {
      if (state[i] !== READ) { count[state[i] === HELD ? "held" : "none"]++; continue; }
      count.read++;
      if (M.signedKind(lens)) count[Math.abs(values[i]) <= lens.near ? "near" : values[i] > 0 ? "up" : "dn"]++;
    }
    const at = rep ? rep.at : null, late = rep !== null && live && at !== null && minute - at > GAP_MIN;
    return { field, lens, live, rep, minute: rep ? minute : null, at, late, today: live && (m.fresh || rep !== null), day: live ? m.day : m.night, night: m.night, values, past, state, px, chg, priced, cap: m.cap, count, sectors: members.map(figure), groups: field.groups.map((g) => figure(g.m)), hub: rep ? rep.hub : m.hub };
  }

  const order = (lens) => (a, b) => (M.signedKind(lens) ? Math.abs(b.v) - Math.abs(a.v) : M.rising(lens) ? b.v - a.v : a.v - b.v) || b.read - a.read || a.k - b.k;
  const standing = (R, count) => R.groups.map((g, k) => ({ ...g, k })).filter((g) => g.ok && g.read >= PACK && (!M.signedKind(R.lens) || Math.abs(g.v) >= R.lens.flat)).sort(order(R.lens)).slice(0, count);
  const leads = (R, g, count = 2) => g.at.slice().sort((a, b) => (R.cap[b] || 0) - (R.cap[a] || 0) || a - b).slice(0, count).map((i) => R.field.t[i]);
  const part = (g) => (g.read < g.of ? F.int(g.read) + " of " + F.int(g.of) + " read" : "");
  const pack = (R, g) => { const own = leads(R, g); return own.join(g.of > 2 ? ", " : " and ") + (g.of > own.length ? " and peers" : ""); };

  function bounds(lens, filter) {
    const at = (q) => lens.lo + (lens.hi - lens.lo) * q, a = at(filter[0]), b = at(filter[1]), low = filter[0] <= 0.0005, high = filter[1] >= 0.9995, tail = lens.id === "reports" ? " sessions" : "";
    if (low && high) return "on the whole scale";
    if (M.rising(lens)) return low ? "at or below " + lens.say(b) : high ? "at or above " + lens.say(a) : "from " + lens.say(a) + " to " + lens.say(b);
    return low ? F.int(b) + tail + " away or more" : high ? "within " + F.int(a) + tail : "from " + F.int(b) + " to " + F.int(a) + tail + " away";
  }
  const placeOf = (lens, v) => (M.signedKind(lens) ? (M.strengthOf(lens, v) + 1) / 2 : M.strengthOf(lens, v));
  const inside = (lens, filter, v) => { if (!filter) return true; const q = placeOf(lens, v); return real(q) && q >= filter[0] - 1e-9 && q <= filter[1] + 1e-9; };

  function headline(R, filter, hz) {
    const { lens, field, count: c, values } = R, by = R.rep ? "By " + F.tick(R.at === null ? R.minute : R.at) + ", " : "", who = R.today ? " names read" : " names", night = F.day(R.night || "");
    if (filter) {
      let own = 0, old = 0;
      const per = field.sectors.map((name) => ({ name, n: 0 }));
      for (let i = 0; i < field.n; i++) {
        if (R.state[i] === READ && inside(lens, filter, values[i])) { own++; if (per[field.sec[i]]) per[field.sec[i]].n++; } else if (R.state[i] === HELD && inside(lens, filter, R.past[i])) old++;
      }
      per.sort((a, b) => b.n - a.n);
      return [by + F.int(own) + " of " + F.int(c.read) + who + (own === 1 ? " sits " : " sit ") + bounds(lens, filter) + ".", R.today && old ? F.int(old) + " more stood there on " + night + "." : own > 1 && per[0].n > per[1].n ? M.sectorName(per[0].name) + (M.sectorName(per[0].name).endsWith("s") ? " hold the most, " : " holds the most, ") + F.int(per[0].n) + "." : ""];
    }
    if (!c.read) return [R.rep ? "No price had been read by " + F.tick(R.minute) + "." : "No " + lens.label.toLowerCase() + " figure is stored yet.", ""];
    const top = standing(R, 1)[0], some = top ? part(top) : "", with_ = some ? ", " + some : "", lead = top ? pack(R, top) : "";
    if (lens.id === "move") return [by + F.int(c.up) + " of " + F.int(c.read) + who + (R.today ? (c.up === 1 ? " is up." : " are up.") : " closed up."), top ? lead + " moved furthest: " + lens.say(top.v) + " typical days" + with_ + "." : ""];
    if (lens.id === "flow") return [by + F.int(c.up) + " lean bullish, " + F.int(c.dn) + " bearish, " + F.int(c.near) + " near zero.", top ? lead + " lean furthest: " + lens.say(top.v) + with_ + "." : ""];
    if (lens.id === "vol") return ["Half the names sit at or below percentile " + F.int(M.middle(Array.from(values))) + ".", top ? lead + " stand highest, at " + lens.say(top.v) + "." : ""];
    if (lens.id === "premium") return ["Implied is below realised in " + F.int(c.dn) + " of " + F.int(c.read) + who + ".", top ? lead + " stand furthest apart: " + lens.say(top.v) + " points." : ""];
    if (lens.id === "dealers") return ["Dealers are short gamma in " + F.int(c.dn) + " of " + F.int(c.read) + who + ", on the feed's convention.", top ? lead + " stand furthest out: " + lens.say(top.v) + "." : ""];
    let first = Infinity, soon = 0;
    const next = [];
    for (let i = 0; i < field.n; i++) { if (R.state[i] !== READ) continue; const v = values[i]; if (hz && v <= hz) soon++; if (v < first) { first = v; next.length = 0; } if (v === first) next.push(i); }
    next.sort((a, b) => (R.cap[b] || 0) - (R.cap[a] || 0) || a - b);
    const when = first === 0 ? "this session." : first === 1 ? "in one session." : "in " + F.int(first) + " sessions.";
    return [hz ? names(soon) + (soon === 1 ? " reports" : " report") + " within " + hz + " sessions." : names(c.read) + " have a dated report.", next.length === 1 ? field.t[next[0]] + " is next, " + when : next.length === 2 ? next.map((i) => field.t[i]).join(" and ") + " are next, " + when : F.int(next.length) + " names are next, " + when];
  }

  function stamp(R, m, fresh, now) {
    if (R.rep) return { text: R.late ? "No read since " + F.tick(R.at) + " TRT" : R.at === null ? "Replay, before the first read" : "Replay, read at " + F.tick(R.at) + " TRT", kind: "replay" };
    if (!R.live || !m.fresh) return { text: names(R.count.read) + ", close of " + F.day((R.live ? m.day : m.night) || ""), kind: "night" };
    const state = fresh ? fresh.stateAt(now) : "stale", at = m.readAt;
    return state === "live" ? { text: names(R.count.read) + " live, " + F.time(at), kind: "live" } : { text: names(R.count.read) + " read at " + F.time(at) + ", " + F.day(m.day || ""), kind: "read" };
  }

  function rest(R) {
    const c = R.count, night = F.day(R.night || "");
    if (!R.today || (!c.held && !c.none)) return "";
    if (R.late) return "The lights are dim until the next read.";
    if (c.held) return names(c.held) + (c.held === 1 ? " keeps its figure of " : " keep their figures of ") + night + ", dim.";
    return names(c.none) + (c.none === 1 ? " has" : " have") + " no reading " + (R.rep && R.at !== null ? "during the session." : "yet.");
  }

  function windowsSaid(session, windows, minute, brief) {
    if (!session || !session.rows.length) return "";
    const all = session.rows.length, seen = real(windows.seen) && windows.seen > all ? windows.seen : null, cut = windows.full || seen !== null;
    if (minute !== null && minute < session.end) { const t = M.tally(session, minute); if (!t.n) return "No flagged window by " + F.tick(minute); return F.money(t.all, false, 1) + " by " + F.tick(minute) + ", in " + F.int(t.n) + (brief ? " of " : " of the day's ") + F.int(all) + (brief ? " windows" : cut ? " largest windows" : " flagged windows"); }
    const t = M.tally(session, session.end);
    return F.money(t.all, false, 1) + " in the " + F.int(all) + (seen !== null ? " largest of " + F.int(seen) + (brief ? " windows" : " flagged windows") : cut ? " largest flagged windows" : " flagged windows");
  }
  function leanSaid(session, minute) {
    if (!session) return "";
    const t = M.tally(session, minute === null ? session.end : minute);
    return t.lean === null ? "" : F.pct(t.lean, 0) + " bullish, by convention";
  }

  function troubles(o) {
    const out = [];
    if (o.map === "failed") out.push({ id: "map", text: "Tonight's map could not be read.", retry: true });
    if (o.live === "failed") out.push({ id: "live", text: "Live prices could not be read.", retry: true });
    if (o.placed === "sector") out.push({ id: "sector", text: "Placed by sector: tonight's relations are missing.", retry: false });
    if (o.mapDay && o.night && o.mapDay !== o.night) out.push({ id: "days", text: "The map is of " + F.day(o.mapDay) + ", the figures of " + F.day(o.night) + ".", retry: false });
    if (o.windows === 0) out.push({ id: "windows", text: "No flagged windows to replay.", retry: false });
    return out;
  }

  const readOf = (body) => { const t = body && body.fresh && body.fresh.readAt ? Date.parse(body.fresh.readAt) : NaN; return Number.isFinite(t) ? t : -Infinity; };
  const newest = (streamed, polled) => (!streamed || streamed.status !== "ok" ? polled : !polled || polled.status !== "ok" || readOf(streamed) > readOf(polled) ? streamed : polled);

  function pace(run, ms, later = (fn, wait) => setTimeout(fn, wait)) {
    let due = false;
    return () => { if (due) return; due = true; later(() => { due = false; run(); }, ms); };
  }

  function company(field, spot, i, k = NEAREST) {
    const own = field.partners[i].map(([j]) => j), near = new Set(M.nearestTo(spot, i, k)), by = own.filter((j) => near.has(j)).length;
    if (!own.length) return "No name moves with it closely.";
    if (!by) return own.length === 1 ? "Its one partner does not stand near it." : "None of its " + F.int(own.length) + " partners stands near it.";
    return F.int(by) + " of its " + F.int(own.length) + (own.length === 1 ? " partner is among its " : " partners are among its ") + F.int(k) + " nearest lights.";
  }

  function hubSaid(R) {
    return M.HUB_FUNDS.map((t) => { const x = R.hub[t], v = x && real(x.chg) ? x.chg : null; return v === null ? null : { t, v, said: F.pct(v, 2, true) }; }).filter(Boolean);
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, {
    fieldRead: Object.freeze({ NONE, HELD, READ, ENOUGH, PACK, GAP_MIN, NEAREST, enough, reading, standing, leads, part, pack, bounds, placeOf, inside, headline, stamp, rest, windowsSaid, leanSaid, troubles, newest, pace, company, hubSaid, names }),
  }));
})();
