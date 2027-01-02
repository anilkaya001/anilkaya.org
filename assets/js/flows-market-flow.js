(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, K = UI && UI.marketKit, M = UI && UI.marketModel;
  if (!L || !T || !K || !M) return;
  const { h, F, DASH } = UI;
  const { num, usdS, short, times } = M;
  const PIN = new Set(["SPY", "QQQ", "IWM", "DIA"]), YEAR = Math.sqrt(252);
  const usd = (v) => F.money(v), count = (v) => F.num(v);
  const REPORT = Object.freeze({ reaction: "in this move", after: "a session ago", unstated: "time not stated" }), PITCH = [24, 24];
  const kind = (cp) => (cp === "C" ? "calls" : cp === "P" ? "puts" : "contracts");

  function expiry(exp, from) {
    if (!M.isDay(exp)) return DASH;
    const far = M.isDay(from) && Date.parse(exp) - Date.parse(from) > 300 * 864e5;
    return F.day(exp) + (far ? " '" + exp.slice(2, 4) : "");
  }
  const contract = (r, from) => expiry(r.exp, from) + " " + F.strike(r.k) + (r.cp === "C" ? "C" : r.cp === "P" ? "P" : "");

  function windowsOf(D) {
    const A = M.okFeed(D.alerts);
    if (!A || !Array.isArray(A.rows)) return null;
    const id = T.numbered(), rows = A.rows.filter((r) => r && typeof r.t === "string" && num(r.prem) > 0).map((r) => {
      const sp = r.cp === "C" || r.cp === "P" ? F.askSplit(r) : null, up = sp ? (r.cp === "C" ? sp.ask : sp.bid) : 0, down = sp ? (r.cp === "C" ? sp.bid : sp.ask) : 0;
      return { k: id([r.t, r.oc || [r.cp, r.k, r.exp].join("/"), r.spanStart || r.rule || ""].join("|")), t: r.t, cp: r.cp, strike: r.k, exp: r.exp, what: contract(r, A.sessionDate), prem: r.prem, up, down, none: Math.max(0, r.prem - up - down), net: up - down, size: num(r.size), oi: num(r.oi), at: r.spanEnd || r.spanStart || null, opening: r.opening === true, sweep: r.sweep === true, iv: num(r.ivEnd) };
    });
    return { rows: rows.sort((a, b) => b.prem - a.prem), day: A.sessionDate, at: A.readAt || null, total: rows.reduce((s, r) => s + r.prem, 0) };
  }

  function namesOf(W) {
    const by = new Map();
    for (const r of W.rows) {
      const t = M.root(r.t), n = by.get(t) || { t, prem: 0, up: 0, down: 0, n: 0, size: 0, top: r };
      n.prem += r.prem; n.up += r.up; n.down += r.down; n.n += 1; n.size += r.size || 0;
      by.set(t, n);
    }
    return [...by.values()].map((n) => { const un = Math.max(0, n.prem - n.up - n.down), net = n.up - n.down; return { ...n, net, lean: net / n.prem, lo: (net - un) / n.prem, hi: (net + un) / n.prem, sided: (n.up + n.down) / n.prem }; }).sort((a, b) => b.prem - a.prem);
  }

  function reportsOf(u, day) {
    const own = u && Array.isArray(u.t) ? u : null, ed = own ? M.column(own, "ed") : [], rd = own ? M.column(own, "rd") : [], old = own && own.rdBasis && own.rdBasis.unstated ? own.rdBasis.unstated : {}, eu = own && own.edUnstated && typeof own.edUnstated === "object" ? own.edUnstated : {};
    const hz = own && F.horizon(own.hz) ? own.hz : null, j = hz === null ? null : F.elapsed(own.sessionDate, own.ahead || [], day), at = new Map(own ? own.t.map((t, i) => [t, i]) : []);
    const row = (t) => { const i = at.get(t); return i === undefined ? null : { ed: num(ed[i]), rd: num(rd[i]), rdMax: num(old[t]), edMax: F.later(eu, own.edUnstatedThrough, t, num(ed[i])) }; };
    return { hz, known: hz !== null && j !== null, of(t) { const r = row(t), state = r && j !== null ? F.earn(r, hz, j) : null; return { state, apart: Boolean(r && j !== null && F.earnIn(r, hz, j)), left: r && j !== null && r.ed !== null && r.ed > j ? r.ed - j : null }; } };
  }

  function daysOf(D) {
    const S = M.okFeed(D.strips), U = M.okFeed(D.universe), f = S && Array.isArray(S.fields) ? S.fields : [], i = (k) => f.indexOf(k), out = [];
    const live = Boolean(S && S.rows && i("chg") >= 0 && i("iv30p") >= 0), list = [];
    if (live) for (const [t, r] of Object.entries(S.rows)) if (Array.isArray(r)) list.push([t, num(r[i("chg")]), num(r[i("iv30p")]), i("px") < 0 ? null : num(r[i("px")]), i("net") < 0 ? null : num(r[i("net")])]);
    if (!list.length && U && Array.isArray(U.t)) { const px = M.column(U, "px"), chg = M.column(U, "chg"), iv = M.column(U, "iv30p"); U.t.forEach((t, q) => list.push([t, num(chg[q]), num(iv[q]), num(px[q]), null])); }
    const own = live && list.length, day = own ? M.dayOf(S) : U ? U.sessionDate : null, R = reportsOf(U, day);
    for (const [t, chg, iv, px, net] of list) if (!PIN.has(t) && chg !== null && iv > 0) out.push({ t, chg, iv, im: iv / YEAR, z: chg / (iv / YEAR), px, net, ...R.of(t) });
    if (!out.length) return null;
    out.sort((a, b) => a.apart - b.apart || Math.abs(b.z) - Math.abs(a.z) || (a.t < b.t ? -1 : 1));
    return { rows: out, clean: out.filter((r) => !r.apart).length, day, live: Boolean(own), hz: R.hz, known: R.known };
  }

  function storiesBy(J, measured, tidy) {
    if (!J || !Array.isArray(J.stories)) return null;
    const of = new Map(), size = (x) => (x.near === null ? -1 : Math.abs(x.near)), weight = (x) => (x.class === "major" ? 1 : 0), goes = (l) => l.near * l.after > 0 && l.after * l.day > 0;
    for (const x of J.stories) {
      if (!x || x.class !== "major" && x.class !== "real") continue;
      for (const t of Array.isArray(x.names) ? x.names : []) {
        const line = x.of === t ? measured(x) : null;
        if (x.of === t && !(line && goes(line))) continue;
        const y = { h: tidy(x.h), what: [x.word || "Headline", L.toldAt(x.from, J.session)].join(", "), said: line ? line.said : null, after: line ? num(line.after) : null, near: line ? num(line.near) : null, tone: line && L.litTone(line) !== "white" ? L.litTone(line) : "flat", wait: x.wait === true, weight: weight(x), from: Date.parse(x.from) }, had = of.get(t);
        if (!had || size(y) - size(had) > 0 || size(y) === size(had) && (y.weight - had.weight || y.from - had.from) > 0) of.set(t, y);
      }
    }
    return { of, day: J.session };
  }

  function addedOf(D) {
    const P = M.okFeed(D.pulse), own = P && P.oiChange && Array.isArray(P.oiChange.rows) ? P.oiChange.rows : null;
    if (!own) return null;
    const rows = own.filter((r) => r && num(r.diff) > 0 && (!M.isDay(r.exp) || !P.sessionDate || r.exp > P.sessionDate)).map((r) => ({ k: r.oc, t: r.t, cp: r.cp, what: contract(r, P.sessionDate), exp: r.exp, strike: r.k, diff: r.diff, was: num(r.prevOi), now: num(r.currOi), vol: num(r.vol), trades: num(r.trades), px: num(r.avgPx) }));
    return { rows: rows.sort((a, b) => b.diff - a.diff), day: P.sessionDate, gone: own.length - rows.length };
  }

  function netSaid(m) {
    if (!m || !m.total) return null;
    const top = m.layers[0].slice().sort((a, b) => b.v - a.v).find((n) => n.id !== "s:~");
    if (!top) return null;
    const names = new Map();
    for (const p of m.paths) if (p.ids[0] === top.id && p.ids[2] !== "n:~") names.set(p.ids[2], (names.get(p.ids[2]) || 0) + p.v);
    const lead = [...names].sort((a, b) => b[1] - a[1])[0], bull = top.bull / (top.v || 1), word = bull >= 0.6 ? "bullish" : bull <= 0.4 ? "bearish" : "mixed";
    return short((top.full || top.label).split(":")[0]) + " took " + F.pct(top.v / m.total, 0) + " of the sided premium, " + word + (lead && m.layers[0].length > 1 ? "; " + lead[0].slice(2) + " led it." : ".");
  }

  K.view("flow", (panel, kit) => {
    const { D } = kit, LX = window.FlowsUI;
    panel.querySelector("#mkNet").classList.add("is-lead");
    const host = h("div", { class: "mk-net" }), nbody = kit.body("Net");
    nbody.append(host);
    let beam = null;

    function paths() {
      const m = beam && beam.model();
      if (!m) return;
      const label = new Map(m.layers.flat().map((n) => [n.id, n.full || n.label])), last = m.layers[3][0] && m.layers[3][0].id.startsWith("o:bu") ? "Lean" : "Ends";
      const rows = m.paths.slice().sort((a, b) => b.v - a.v).map((p) => ({ k: p.key, a: label.get(p.ids[0]), b: label.get(p.ids[1]), c: label.get(p.ids[2]), d: label.get(p.ids[3]), v: p.v, tone: p.lean === "bull" ? 1 : p.lean === "bear" ? -1 : 0 }));
      kit.sheet("net", "Every path of the network", times(rows.length, "path") + ", " + usd(m.total), (box) => {
        const at = (key, t, min, fr, get) => ({ k: key, t, l: true, min, w: `minmax(${min}px, ${fr}fr)`, by: get, first: "asc", f(n, r) { T.put(n, get(r)); } });
        T.table(box, { label: "Paths of the flow network", scroll: true, sorts: true, key: (r) => r.k, cols: () => [
          { ...at("c", "Name", 70, 1, (r) => r.c), lead: true }, at("a", "Sector", 90, 1.2, (r) => r.a), at("b", "Side", 96, 1, (r) => r.b), at("d", last, 66, 0.8, (r) => r.d),
          { k: "v", t: "Premium", min: 70, by: (r) => r.v, f(n, r) { T.put(n, usd(r.v), r.tone ? L.toneOf(r.tone) : null); } },
          T.cell.text((r) => F.pct(r.v / m.total, 1), { k: "s", t: "Share", min: 48, by: (r) => r.v }),
        ] }).set(rows);
      });
    }

    function popOut() {
      const id = beam ? beam.selected() : null, link = LX.link, at = id && !id.endsWith(":~") ? id : null, node = at && beam.model() ? beam.model().layers.flat().find((n) => n.id === at) : null;
      if (at && at.startsWith("n:")) link.emit("market", { kind: "ticker", value: at.slice(2), source: "network" });
      else if (at && at.startsWith("s:") && node) link.emit("market", { kind: "sector", value: node.full || node.label, source: "network" });
      link.popout("/flows/network/");
    }

    const lean = (o = {}) => T.cell.range((r) => ({ v: r.lean, lo: r.lo, hi: r.hi }), { min: 62, w: "minmax(62px, 1fr)", half: 1, p: 1, said: "Bullish less bearish premium; the brackets hold premium with no stated side", ...o });
    const sided = (n, r) => { if (n.mkK === r.k) return; n.mkK = r.k; n.replaceChildren(h("span", { class: "mk-ct" }, r.what)); };
    const what = (w) => ({ k: "ct", t: "Contract", l: true, min: w > 440 ? 150 : 108, w: "minmax(108px, 1fr)", p: 0, f: sided });

    const big = kit.list(kit.body("Big"), {
      label: "Largest flagged names", key: (r) => r.t, href: (r) => kit.open(r.t), said: (r) => r.t + ", " + usd(r.prem) + " flagged in " + times(r.n, "window") + ". Open its page.", fill: PITCH,
      cols: (w, coarse) => [
        T.cell.name({ min: w > 440 ? 150 : 78, fr: 1.2, firm: w > 440 || coarse }),
        T.cell.text((r) => usd(r.prem), { k: "pr", t: "Flagged", min: 56, by: (r) => r.prem }),
        lean(),
        w > 440 ? T.cell.money((r) => r.net, { k: "net", t: "Net lean", min: 66, p: 3, said: "Bullish less bearish premium, by convention" }) : null,
        w > 440 ? T.cell.text((r) => count(r.size), { k: "sz", t: "Contracts", min: 58, p: 4, by: (r) => r.size }) : null,
        T.cell.text((r) => String(r.n), { k: "n", t: "Windows", min: 48, p: 2, by: (r) => r.n }),
      ],
    }, { title: "Flagged premium by name", word: "more names", few: 6 });

    const win = kit.list(kit.body("Win"), {
      label: "Largest flagged windows", key: (r) => r.k, href: (r) => kit.open(r.t), said: (r) => r.t + " " + r.what + ", " + usd(r.prem) + ". Open its page.", fill: PITCH,
      cols: (w) => [
        T.cell.name({ min: 78, fr: 0.7, firm: false }), what(w),
        T.cell.text((r) => usd(r.prem), { k: "pr", t: "Premium", min: 50, by: (r) => r.prem }),
        w > 440 ? T.cell.range((r) => ({ v: r.prem ? r.net / r.prem : null, lo: (r.net - r.none) / r.prem, hi: (r.net + r.none) / r.prem }), { min: 70, w: "minmax(70px, 0.8fr)", half: 1, p: 3 }) : null,
        w > 440 ? T.cell.text((r) => (r.size === null ? null : count(r.size)), { k: "sz", t: "Contracts", min: 58, p: 4 }) : null,
        T.cell.text((r) => (r.at ? F.time(r.at, false) : null), { k: "at", t: "TRT", min: 36, p: 2, by: (r) => r.at }),
      ],
    }, { title: "Flagged windows", word: "more windows", few: 6 });

    const told = { of: null, day: null, asked: false };
    function learn() {
      if (told.asked || !document.querySelector('i[data-defer="story"]')) return Promise.resolve(false);
      told.asked = true;
      return Promise.all([fetch("/api/flows/headlines", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)), UI.defer("story")]).then(([b]) => { const T1 = window.FlowsUI.story, got = T1 ? storiesBy(L.judged(b), L.measured, T1.tidy) : null; told.of = got && got.of; told.day = got && got.day; return Boolean(got && got.of.size); }).catch(() => { told.asked = false; return false; });
    }
    const teller = (r) => (told.of && told.of.get(r.t)) || null;

    let apart = "more names", seen = null;
    const days = kit.list(kit.body("Days"), {
      label: "Moves against the implied day", key: (r) => r.t, href: (r) => kit.open(r.t), said: (r) => r.t + ", " + F.px(Math.abs(r.z), 1) + " implied days. Open its page.", fill: PITCH,
      cols: (w, coarse) => [
        T.cell.name({ min: w > 440 ? 150 : 78, fr: 1.2, firm: w > 440 || coarse }),
        w > 440 ? T.cell.price((r) => r.px, { p: 4 }) : null,
        T.cell.day((r) => r.chg, { p: 0 }),
        T.cell.implied((r) => ({ v: r.chg, im: r.im }), { l: true, t: "Implied day", min: 64, w: "minmax(64px, 1fr)", p: 1 }),
        T.cell.text((r) => F.px(Math.abs(r.z), 1) + "\u00d7", { k: "zx", t: "", min: 34, p: 0, by: (r) => Math.abs(r.z) }),
        w > 440 ? T.cell.text((r) => REPORT[r.state] || (r.left === null ? null : times(r.left, "session")), { k: "rp", t: "Report in", min: 88, p: 3, by: (r) => (REPORT[r.state] ? 0 : r.left), first: "asc", said: "Trading sessions to the next report", why: (r) => (REPORT[r.state] || r.left !== null ? null : "No dated report") }) : null,
        ...(w > 800 && told.of && told.of.size && told.day === seen ? [
          { k: "hl", t: "Headline", l: true, min: 220, w: "minmax(220px, 1.7fr)", p: 4, said: "The headline with the largest step right after it, the way the day went", f(n, r) { const x = teller(r); if (!x) { if (n.firstChild) n.replaceChildren(); T.attr(n, "title", null); return; } if (n.textContent !== x.h) n.replaceChildren(h("span", { class: "mk-ct mk-hl" }, x.h)); T.attr(n, "title", x.what + ". " + x.h); } },
          { k: "ha", t: "After it", min: 52, p: 5, said: "Its own move after the headline", by: (r) => { const x = teller(r); return x && x.after !== null ? Math.abs(x.after) : null; }, f(n, r) { const x = teller(r); if (x) T.put(n, x.after === null ? null : F.pct(x.after, 1, true), x.tone); else if (n.firstChild) n.replaceChildren(); T.attr(n, "title", x ? x.said || (x.wait ? "Not measured yet." : "The stored prices do not measure it.") : null); } },
        ] : []),
      ],
      mark: (el, r) => T.attr(el, "data-apart", r.apart ? "1" : null),
    }, { title: "Moves against the implied day", word: () => apart, few: 6, learn });

    const oi = kit.list(kit.body("Oi"), {
      label: "Open interest added", key: (r) => r.k, href: (r) => kit.open(r.t), said: (r) => r.t + " " + r.what + ", " + count(r.diff) + " contracts added. Open its page.", fill: PITCH,
      cols: (w) => [
        T.cell.name({ min: 78, fr: 0.7, firm: false }), what(w),
        T.cell.text((r) => "+" + count(r.diff), { k: "df", t: "Added", min: 48, by: (r) => r.diff }),
        w > 440 ? T.cell.text((r) => (r.vol === null ? null : count(r.vol)), { k: "vl", t: "Volume", min: 48, p: 4 }) : null,
        w > 440 ? T.cell.text((r) => (r.px === null ? null : F.px(r.px, 2)), { k: "px", t: "Average price", min: 80, p: 5 }) : null,
        T.cell.text((r) => (r.now === null ? null : count(r.now)), { k: "nw", t: "Now open", min: 54, p: 2, by: (r) => r.now }),
      ],
    }, { title: "Open interest added", word: "more contracts", few: 6 });

    function network(st) {
      if (!beam && LX.netBeam) {
        beam = LX.netBeam.mount(host, { open: paths });
        const pop = h("button", { type: "button", class: "lx-ib mk-out", "aria-label": "Pop out the flow network", title: "Pop out", onclick: popOut }, UI.glyph("pop"));
        for (const e of ["pointerenter", "focus"]) pop.addEventListener(e, () => LX.link.ready(), { once: true });
        nbody.closest(".mk-pane").querySelector(".ui-mod-h").append(pop);
      }
      if (!beam) return;
      const A = M.okFeed(D.alerts);
      beam.take(A, A ? null : { state: M.unread(D.alerts) ? "failed" : "pending", reason: M.unread(D.alerts) ? "The flagged windows could not be read." : D.alerts === undefined ? "Reading the flagged windows." : "No window has been published yet." });
      if (st) beam.sectors(M.okFeed(D.universe));
      const net = beam.model();
      if (!net || !net.total) { if (D.alerts !== undefined && !kit.gone(nbody, "alerts", "The flagged windows")) kit.hush(nbody, "Nothing was flagged in this read"); return; }
      kit.back(nbody);
      kit.say("Net", netSaid(net) || "Flow network");
    }

    function flagged() {
      const W = windowsOf(D);
      if (!W || !W.rows.length) { for (const [id, what] of [["Big", "The names"], ["Win", "The windows"]]) if (!kit.gone(kit.body(id), "alerts", what)) kit.hush(kit.body(id), "Nothing to list"); return; }
      kit.back(kit.body("Big"));
      kit.back(kit.body("Win"));
      const names = namesOf(W), a = names[0], b = W.rows[0], when = F.day(W.day);
      kit.say("Big", a.t + " took " + F.pct(a.prem / W.total, 0) + " of " + usd(W.total) + " flagged.");
      kit.note("Big", when);
      kit.say("Win", "Largest: " + b.t + " $" + F.strike(b.strike) + " " + kind(b.cp) + ", " + usd(b.prem) + ".");
      kit.note("Win", b.at ? F.time(b.at) : "");
      big.set(names);
      win.set(W.rows);
    }

    function moved() {
      const m = daysOf(D);
      if (!m) { if (D.strips !== undefined && D.universe !== undefined) kit.gone(kit.body("Days"), M.unread(D.universe) ? "universe" : "strips", "The day's moves"); return; }
      kit.back(kit.body("Days"));
      seen = m.day;
      const a = m.rows[0], near = m.rows.length - m.clean;
      kit.say("Days", a.t + (a.chg >= 0 ? " rose " : " fell ") + F.px(Math.abs(a.z), 1) + " implied days.");
      kit.note("Days", F.int(m.clean || m.rows.length) + " names, " + F.day(m.day));
      apart = near && m.known ? "more, " + F.int(near) + " near a report" : "more names";
      days.set(m.rows);
    }

    function added() {
      const m = addedOf(D);
      if (!m || !m.rows.length) { if (!kit.gone(kit.body("Oi"), "pulse", "Open interest")) kit.hush(kit.body("Oi"), "No contract gained open interest"); return; }
      kit.back(kit.body("Oi"));
      const a = m.rows[0];
      kit.say("Oi", a.t + " $" + F.strike(a.strike) + " " + kind(a.cp) + " added " + count(a.diff) + " contracts.");
      kit.note("Oi", F.day(m.day) + " close");
      oi.set(m.rows);
    }

    return {
      paint(changed) {
        if (changed.has("alerts") || changed.has("universe") || !beam) network(changed.has("universe") || M.unread(D.universe));
        if (changed.has("alerts")) flagged();
        if (changed.has("strips") || changed.has("universe")) moved();
        if (changed.has("pulse")) added();
      },
    };
  });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { marketFlow: Object.freeze({ windowsOf, namesOf, daysOf, storiesBy, addedOf, netSaid, contract }) }));
})();
