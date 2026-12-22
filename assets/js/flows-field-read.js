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
      if (M.signedKind(lens)) count[Math.abs(values[i]) <= (rep ? 0 : lens.near) ? "near" : values[i] > 0 ? "up" : "dn"]++;
    }
    const at = rep ? rep.at : null, words = rep && lens.far ? lens.far : lens, late = rep !== null && live && at !== null && minute - at > GAP_MIN;
    return { field, lens, key: words.key, unit: words.unit, live, rep, hz: m.hz, open: m.open, minute: rep ? minute : null, at, late, today: live && (m.fresh || rep !== null), day: live ? m.day : m.night, night: m.night, values, past, state, px, chg, priced, cap: m.cap, count, sectors: members.map(figure), groups: field.groups.map((g) => figure(g.m)), hub: rep ? rep.hub : m.hub };
  }

  const order = (lens) => (a, b) => (M.signedKind(lens) ? Math.abs(b.v) - Math.abs(a.v) : M.rising(lens) ? b.v - a.v : a.v - b.v) || b.read - a.read || a.k - b.k;
  const judged = (R) => R.groups.map((g, k) => ({ ...g, k })).filter((g) => g.ok && g.read >= PACK);
  const past = (R, v) => M.heatOf(R.lens, v, R.hz) > 0;
  const groupSaid = (R, k) => { const g = { ...R.groups[k], k }, name = pack(R, g); return g.ok && g.read >= PACK ? name + ": median " + R.lens.say(g.v) + ", " + (part(g) || F.int(g.of) + " names") + "." : name + ": too few are read for a median."; };
  const listed = (R) => judged(R).sort(order(R.lens));
  const standing = (R, count) => listed(R).filter((g) => past(R, g.v)).slice(0, count);
  const leads = (R, g, count = 2) => g.at.slice().sort((a, b) => (R.cap[b] || 0) - (R.cap[a] || 0) || a - b).slice(0, count).map((i) => R.field.t[i]);
  const part = (g, brief) => (g.read < g.of ? F.int(g.read) + " of " + F.int(g.of) + (brief ? "" : " read") : "");
  const pack = (R, g) => { const own = leads(R, g); return own.join(g.of > 2 ? ", " : " and ") + (g.of > own.length ? " and peers" : ""); };

  function bounds(lens, filter) {
    const at = (q) => lens.lo + (lens.hi - lens.lo) * q, a = at(filter[0]), b = at(filter[1]), low = filter[0] <= 0.0005, high = filter[1] >= 0.9995, tail = lens.id === "reports" ? " sessions" : "";
    if (low && high) return "on the whole scale";
    if (M.rising(lens)) return low ? "at or below " + lens.say(b) : high ? "at or above " + lens.say(a) : "from " + lens.say(a) + " to " + lens.say(b);
    return low ? F.int(b) + tail + " away or more" : high ? "within " + F.int(a) + tail : "from " + F.int(b) + " to " + F.int(a) + tail + " away";
  }
  const placeOf = (lens, v) => (M.signedKind(lens) ? (M.strengthOf(lens, v) + 1) / 2 : M.strengthOf(lens, v));
  const inside = (lens, filter, v) => { if (!filter) return true; const q = placeOf(lens, v); return real(q) && q >= filter[0] - 1e-9 && q <= filter[1] + 1e-9; };

  const QUIET = Object.freeze({ flow: "leans a tenth to one side", vol: "stands in the upper half of its year", premium: "stands 20 points apart", dealers: "stands past 3% of volume" });
  const furthest = (R) => (R.lens.id !== "move" || standing(R, 1).length || !R.values.some((v) => past(R, v)) ? -1 : utmost(R));
  const utmost = (R) => R.values.reduce((a, v, i) => { const gap = a < 0 ? 1 : Math.abs(v) - Math.abs(R.values[a]) || (R.cap[i] || 0) - (R.cap[a] || 0); return R.state[i] === READ && gap > 0 ? i : a; }, -1);
  function quiet(R) {
    const { lens } = R, n = judged(R).length, whole = R.today ? " read" : "";
    if (lens.id !== "move") return n ? (n === 1 ? "The one group" + whole + " does not reach the line." : "Of " + F.int(n) + " groups" + whole + ", none " + QUIET[lens.id] + ".") : "";
    const over = R.values.filter((v) => past(R, v)).length, far = utmost(R), who = R.field.t[far], said = lens.say(R.values[far]);
    return over === 0 ? "No name passed a typical day." : over === 1 ? who + " alone passed a typical day: " + said + "." : F.int(over) + " passed a typical day; " + who + " went furthest, " + said + ".";
  }

  function kin(R, i) {
    const own = R.field.partners[i].map(([j]) => j), at = own.filter((j) => R.state[j] === READ);
    return { of: own.length, read: at.length, v: own.length > 1 && at.length * 2 >= own.length ? M.middle(at.map((j) => R.values[j])) : null };
  }
  function kinSaid(R, i) {
    const { of, read, v } = kin(R, i);
    if (of < 2) return "";
    if (v === null) return read ? F.int(read) + " of its " + F.int(of) + " partners " + (read === 1 ? "is" : "are") + " read, too few for a median." : "None of its partners has a figure now.";
    return "Its partners' median is " + R.lens.say(v) + (read < of ? ", " + F.int(read) + " of " + F.int(of) + " read." : ".");
  }

  function nextUp(R) {
    const { field, values } = R, bySize = (a, b) => (R.cap[b] || 0) - (R.cap[a] || 0) || a - b, when = (k) => (k === 0 ? "this session" : k === 1 ? "in one session" : "in " + F.int(k) + " sessions");
    let first = Infinity;
    const next = [];
    for (let i = 0; i < field.n; i++) { if (R.state[i] !== READ) continue; const v = values[i]; if (v < first) { first = v; next.length = 0; } if (v === first) next.push(i); }
    const sure = next.filter((i) => !R.open[i]).sort(bySize), loose = next.filter((i) => R.open[i]).sort(bySize), called = (own) => (own.length === 1 ? field.t[own[0]] + " is next, " : own.length === 2 ? own.map((i) => field.t[i]).join(" and ") + " are next, " : F.int(own.length) + " names are next, ");
    if (!sure.length) return called(loose) + when(first) + " or the one after.";
    return called(sure) + when(first) + (loose.length ? "; " + (loose.length === 1 ? field.t[loose[0]] : F.int(loose.length) + " more") + " then or a session later." : ".");
  }

  function headline(R, filter, hz) {
    const { lens, field, count: c, values } = R, by = R.rep && R.live ? "By " + F.tick(R.at === null ? R.minute : R.at) + ", " : "", who = R.today ? " names read" : " names", night = F.day(R.night || "");
    if (filter) {
      let own = 0, old = 0;
      const per = field.sectors.map((name) => ({ name, n: 0 }));
      for (let i = 0; i < field.n; i++) {
        if (R.state[i] === READ && inside(lens, filter, values[i])) { own++; if (per[field.sec[i]]) per[field.sec[i]].n++; } else if (R.state[i] === HELD && inside(lens, filter, R.past[i])) old++;
      }
      per.sort((a, b) => b.n - a.n);
      const far = R.key !== lens.key;
      return [by + F.int(own) + " of " + F.int(c.read) + (far ? "" : who) + (own === 1 ? " sits " : " sit ") + bounds(lens, filter) + (far ? " of the day's premium." : "."), R.today && old ? F.int(old) + " more stood there on " + night + "." : own > 1 && per[0].n > per[1].n ? M.sectorName(per[0].name) + (M.sectorName(per[0].name).endsWith("s") ? " hold the most, " : " holds the most, ") + F.int(per[0].n) + "." : ""];
    }
    if (!c.read) return [R.rep ? "No price had been read by " + F.tick(R.minute) + "." : "No " + lens.label.toLowerCase() + " figure is stored yet.", ""];
    const top = standing(R, 1)[0], some = top ? part(top) : "", with_ = some ? ", " + some : "", lead = top ? pack(R, top) : "";
    const others = top ? "" : quiet(R);
    if (lens.id === "move") return [by + F.int(c.up) + " of " + F.int(c.read) + who + (R.today ? (c.up === 1 ? " is up." : " are up.") : " closed up."), top ? lead + " moved furthest: " + lens.say(top.v) + " typical days" + with_ + "." : others];
    if (lens.id === "flow" && R.rep) { const far = values.filter((v) => past(R, v)).length; return [by + F.int(c.up) + " of " + F.int(c.read) + " names are net bullish, " + F.int(c.dn) + " net bearish.", top ? lead + ": " + lens.say(top.v) + " of the day's premium" + with_ + "." : (far ? F.int(far) : "None") + (far > 1 ? " have" : " has") + " reached a tenth of the day's premium."]; }
    if (lens.id === "flow") return [F.int(c.up) + " lean bullish, " + F.int(c.dn) + " bearish, " + F.int(c.near) + " near zero.", top ? lead + " lean furthest: " + lens.say(top.v) + with_ + "." : others];
    if (lens.id === "vol") return ["Half the names sit at or below percentile " + F.int(M.middle(Array.from(values))) + ".", top ? lead + " stand highest, at " + lens.say(top.v) + "." : others];
    if (lens.id === "premium") return ["Implied is below realised in " + F.int(c.dn) + " of " + F.int(c.read) + who + ".", top ? lead + " stand furthest apart: " + lens.say(top.v) + " points." : others];
    if (lens.id === "dealers") return ["Dealers are short gamma in " + F.int(c.dn) + " of " + F.int(c.read) + who + ", on the feed's convention.", top ? lead + " stand furthest out: " + lens.say(top.v) + "." : others];
    const soon = hz ? values.filter((v) => v <= hz).length : 0;
    return [hz ? names(soon) + (soon === 1 ? " reports" : " report") + " within " + hz + " sessions." : names(c.read) + " have a dated report.", nextUp(R)];
  }

  const rung = (m, close) => close !== null && Boolean(m.fresh) && F.axis(m.readAt, m.day) >= close;
  function stamp(R, m, fresh, now, close = null) {
    if (R.lens.id === "reports") return { text: names(R.count.read) + ", counted from " + F.day(m.day || ""), kind: "night" };
    if (R.rep && R.live) return { text: "Replay of " + F.day(R.rep.day || m.day || "") + ", " + (R.late ? "no read since " + F.tick(R.at) + " TRT" : R.at === null ? "before the first read" : "read at " + F.tick(R.at) + " TRT"), kind: "replay" };
    if (!R.live || !m.fresh) return { text: names(R.count.read) + ", close of " + F.day((R.live ? m.day : m.night) || ""), kind: "night" };
    const state = fresh ? fresh.stateAt(now) : "stale", at = m.readAt;
    if (state === "live") return { text: names(R.count.read) + " live, " + F.time(at), kind: "live" };
    return rung(m, close) ? { text: names(R.count.read) + " read after the close of " + F.day(m.day || ""), kind: "read" } : { text: names(R.count.read) + " read at " + F.time(at) + ", " + F.day(m.day || ""), kind: "read" };
  }

  function windowsSaid(session, windows, minute, brief) {
    if (!session || !session.rows.length) return "";
    const all = session.rows.length, seen = real(windows.seen) && windows.seen > all ? windows.seen : null, cut = windows.full || seen !== null;
    if (minute !== null && minute < session.end) { const t = M.tally(session, minute); if (!t.n) return "No flagged window by " + F.tick(minute); return F.money(t.all, false, 1) + (brief ? " in " : " by " + F.tick(minute) + ", in ") + F.int(t.n) + (brief ? " of the " : " of the day's ") + F.int(all) + (cut ? " largest windows" : " flagged windows"); }
    const t = M.tally(session, session.end);
    return F.money(t.all, false, 1) + " in the " + F.int(all) + (seen !== null ? " largest of " + F.int(seen) + (brief ? " windows" : " flagged windows") : cut ? " largest flagged windows" : " flagged windows");
  }
  function leanSaid(session, minute, brief) {
    if (!session) return "";
    const t = M.tally(session, minute === null ? session.end : minute), sided = t.all > 0 ? (t.up + t.dn) / t.all : 0;
    return t.lean === null ? "" : F.pct(t.lean, 0) + " bullish" + (sided > 0.995 ? ", by convention" : (brief ? "" : " by convention") + ", of the " + F.pct(sided, 0) + " with a side");
  }

  function troubles(o) {
    const out = [];
    if (o.want) out.push({ id: "want", text: o.want + ((o.hub || []).includes(o.want) ? " is read with the market, in the middle." : M.HUB_NAMES.includes(o.want) ? " has no light; its windows flare in the middle." : " has no light on this map."), retry: false, open: o.want });
    if (o.map === "failed") out.push({ id: "map", text: "Tonight's map could not be read.", retry: true });
    if (o.live === "failed") out.push({ id: "live", text: "Live prices could not be read.", retry: true });
    if (o.placed === "sector") out.push({ id: "sector", text: "Placed by sector: tonight's relations are missing.", retry: false });
    if (o.mapDay && o.night && o.mapDay !== o.night) out.push({ id: "days", text: "The map is of " + F.day(o.mapDay) + ", the figures of " + F.day(o.night) + ".", retry: false });
    if (o.windows === 0) out.push({ id: "windows", text: "No flagged windows to replay.", retry: false });
    return out;
  }

  function restSaid(R, asList) {
    const { held, none } = R.count;
    if (!R.today) return "";
    return asList ? (held ? F.int(held) + " in grey, of " + F.day(R.night || "") : "") : held + none && !R.late ? F.int(held + none) + " others dim" : "";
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
    fieldRead: Object.freeze({ NONE, HELD, READ, ENOUGH, PACK, GAP_MIN, NEAREST, enough, reading, judged, past, listed, groupSaid, rung, standing, leads, part, pack, bounds, placeOf, inside, headline, stamp, furthest, kin, kinSaid, restSaid, windowsSaid, leanSaid, troubles, newest, pace, company, hubSaid, names }),
  }));
})();
