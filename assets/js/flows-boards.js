(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, M = UI && UI.boardsModel;
  const root = document.getElementById("bd");
  if (!root || !L || !T || !M) return;
  const { h, s, F, DASH } = UI;
  const { stage, svgIn, clamp, toneOf, hue, hot, ink, rgba, f1, f3 } = L;
  const { num, usdS, times } = M;
  const $ = (id) => document.getElementById(id);
  const PHONE = matchMedia("(max-width: 899px)");
  const MINUS = "\u2212", BLANK = "\u2060";
  const FEEDS = Object.freeze({
    long: "board?side=long", short: "board?side=short", track: "scoretrack", uni: "universe?cols=t,sec,px,chg,iv30p,ivp,si,vrp,tilt,ed", stored: "lk?k=strips", watch: "board?side=watch", ideas: "ideas",
  });
  const OWN = Object.freeze({ series: "lk?k=strips:series", flags: "flowalerts" });
  const D = {}, S = { view: root.dataset.view in M.VIEWS ? root.dataset.view : "long", range: null, q: "", mine: null, ready: null, open: null, since: null, auto: "", rows: [], seen: 0, at: null, anchor: null, held: false };
  const LEAD = Object.freeze(["long", "short", "track"]), HOLD_MS = 1200, SORT_MS = 4000;
  let model = null, raf = 0, waited = 0, late = false, sorting = 0, unsorted = false;

  function read(path) {
    return fetch("/api/flows/" + path, { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => {
      if (r.status === 401) { location.replace("/flows/"); return null; }
      if (r.status === 404) return { status: "pending" };
      if (!r.ok) throw new Error("HTTP " + r.status);
      const at = Number(r.headers.get("X-Payload-Updated"));
      const ff = typeof UI.freshFrom === "function" ? UI.freshFrom(r) : null;
      return r.json().then((b) => { if (b && typeof b === "object") { if (at > 0) b.__updatedAt = at; if (ff) b.__ff = ff; } return b; });
    });
  }
  function land(key, body) {
    if (body === null || (M.unread(body) && M.ok(D[key]))) return;
    D[key] = body;
    if (!waited && LEAD.includes(key)) waited = setTimeout(() => { late = true; again(); }, HOLD_MS);
    if (!raf) raf = requestAnimationFrame(paint);
  }
  const take = (key) => read(FEEDS[key] || OWN[key]).catch((e) => ({ __unreadable: true, __reason: String(e && e.message) })).then((b) => land(key, b));

  const href = (t) => "/flows/ticker/?t=" + encodeURIComponent(t);
  const firm = (t) => T.firm(t), called = (t) => [UI.asset && UI.asset.name(t), firm(t)].filter(Boolean).join(" ");
  const centile = (v) => (v === null ? null : F.int(v * 100));

  const SHAPES = Object.freeze({
    "long call": "M1 12H16L33 2", "long put": "M1 2L18 12H33", "call debit spread": "M1 12H13L22 3H33", "bull call spread": "M1 12H13L22 3H33", "put debit spread": "M1 3H12L21 12H33", "bear put spread": "M1 3H12L21 12H33",
    "put credit spread": "M1 14H13L22 5H33", "bull put spread": "M1 14H13L22 5H33", "call credit spread": "M1 5H12L21 14H33", "bear call spread": "M1 5H12L21 14H33", "long straddle": "M1 2L17 13L33 2", "short straddle": "M1 14L17 3L33 14",
    "long strangle": "M1 2L12 12H22L33 2", "short strangle": "M1 14L12 4H22L33 14", "iron condor": "M1 13H7L12 4H22L27 13H33", "iron butterfly": "M1 13H9L17 3L25 13H33", "long butterfly": "M1 11H10L17 2L24 11H33", butterfly: "M1 11H10L17 2L24 11H33",
    "calendar spread": "M1 12C10 12 12 3 17 3S24 12 33 12", "diagonal spread": "M1 12C11 12 13 3 19 3S26 11 33 11", "risk reversal": "M1 14L13 8H21L33 2", collar: "M1 12H12L22 4H33", "covered call": "M1 14L21 4H33",
  });
  const DRIVERS = [["F", "Flow", true], ["P", "Positioning", true], ["D", "Path", true], ["O", "Quality", false], ["V", "Volatility", false]];

  const drivers = () => h("span", { class: "bd-drv" }, h("span", { class: "visually-hidden" }, "Drivers"), [..."FPDQV"].map((x) => h("i", { "aria-hidden": "true" }, x)));

  const wing = (n, r, c) => {
    const d = r.dr, fresh = r.isNew && r.run === null, key = r.t + "|" + d + "|" + fresh;
    if (n.bdK === key) return;
    n.bdK = key;
    n.replaceChildren(h("i", { class: "bd-mv" }, fresh ? "New" : d ? (d > 0 ? "\u25b2" : "\u25bc") + Math.abs(d) : BLANK));
    n.title = fresh ? "Not on this board at the last session" : d > 0 ? "Moved " + times(d, "place") + " up" : d < 0 ? "Moved " + times(-d, "place") + " down" : "";
  };

  const bare = (n, w, H, why) => { T.why(n, why); T.box(n, w, H, "none" + w + "|" + H, (svg) => s("path", { class: "lx-hair", d: `M0 ${Math.round(H / 2) + 0.5}H${w}` }, svg)); };
  function trail(n, r, c) {
    const v = r.hist, key = [c.w, c.h, v.join()].join("|");
    if (!v.some((x) => num(x) !== null)) { bare(n, c.w, c.h, "No scored session in 42"); return; }
    T.why(n, r.run ? times(r.run, "session") + " in a row on this side" : null);
    T.box(n, c.w, c.h, key, (svg) => {
      const pitch = Math.max(2, Math.floor((c.w - 1) / v.length)), mid = Math.round(c.h / 2) + 0.5, half = c.h / 2 - 3, x0 = c.w - pitch * v.length, by = { up: ["", "", ""], down: ["", "", ""] };
      s("path", { class: "lx-rule-l", d: `M0 ${mid}H${c.w}` }, svg);
      v.forEach((q, i) => {
        const y = num(q);
        if (y === null || y === 0) return;
        const k = Math.min(1, Math.abs(y) / 100), tone = toneOf(y), d = `M${x0 + i * pitch + 0.5} ${mid}v${f1(-Math.sign(y) * Math.max(1, k * half))}`;
        if (i === v.length - 1) s("path", { d, stroke: hot(tone), "stroke-width": 1.6, fill: "none" }, svg);
        else by[tone][k > 0.55 ? 2 : k > 0.25 ? 1 : 0] += d;
      });
      for (const tone of ["up", "down"]) by[tone].forEach((d, i) => { if (d) s("path", { d, stroke: hue(tone), "stroke-width": 1, "stroke-opacity": [0.38, 0.62, 0.95][i], fill: "none" }, svg); });
    });
  }

  function family(n, r, c) {
    const key = r.fam ? DRIVERS.map(([k]) => r.fam[k]).join() : "none";
    if (!r.fam) { bare(n, 66, c.h, "No breakdown for this name"); return; }
    T.why(n, DRIVERS.map(([k, name, signed]) => name + " " + (num(r.fam[k]) === null ? "not scored" : signed ? F.signed(r.fam[k]) : r.fam[k])).join(", "));
    T.box(n, 66, c.h, key + c.h, (svg) => {
      const mid = Math.round(c.h / 2) + 0.5, half = c.h / 2 - 2;
      s("path", { class: "lx-rule-l", d: `M0 ${mid}H66` }, svg);
      DRIVERS.forEach(([k, , signed], i) => {
        const v = num(r.fam[k]), x = 6 + i * 13.5;
        if (v === null) { s("circle", { cx: x, cy: mid, r: 1.2, fill: hue("flat") }, svg); return; }
        const m = clamp(Math.abs(v) / 100, 0, 1), tall = Math.max(1, m * half), up = !signed || v >= 0, tone = signed ? toneOf(v) : "white";
        s("path", { d: `M${x} ${mid}v${f1(up ? -tall : tall)}`, stroke: m > 0.6 ? hot(tone) : hue(tone), "stroke-width": 3, "stroke-opacity": f3(0.45 + 0.55 * m), fill: "none" }, svg);
      });
    });
  }

  function gamma(n, r) {
    const key = r.t + "|" + r.regime;
    if (n.bdK === key) return;
    n.bdK = key;
    n.replaceChildren(h("i", { class: "bd-g", "data-side": r.regime }, r.regime === "short" ? MINUS + "\u03b3" : r.regime === "long" ? "+\u03b3" : DASH));
    n.title = r.regime === "short" ? "Dealers short gamma: their hedges follow a move" : r.regime === "long" ? "Dealers long gamma: their hedges lean against a move" : "No dealer book for this name";
  }

  function idea(n, r) {
    const own = r.idea, d = own ? SHAPES[own.toLowerCase().replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim()] : null;
    if (n.bdK === (own || "none")) return;
    n.bdK = own || "none";
    n.title = own ? own.charAt(0).toUpperCase() + own.slice(1) : "";
    if (!d) { n.replaceChildren(own ? own : ""); return; }
    const svg = s("svg", { width: 34, height: 16, viewBox: "0 0 34 16", role: "img", "aria-label": own }), dir = /bull|call debit|long call|put credit|risk rev|covered/.test(own) ? "up" : /bear|put debit|long put|call credit/.test(own) ? "down" : "white";
    s("path", { class: "lx-hair", d: "M0 8.5H34" }, svg);
    s("path", { d, fill: "none", stroke: hot(dir), "stroke-width": 1.3, "stroke-linejoin": "round" }, svg);
    n.replaceChildren(svg);
  }

  const plain = (k, t, min, get, o = {}) => T.cell.text(get, { k, t, min, ...o });

  function columns(w, coarse) {
    const wide = w >= 1900, live = Boolean(model && model.live), flows = live || Boolean(model && model.flows), mine = S.view === "watch";
    if (w < 620) return [
      T.cell.name({ min: 96, size: 26 }),
      { k: "hs", t: "42 sessions", l: true, min: 88, w: "88px", p: 1, f: trail },
      T.cell.score((r) => r.s, { k: "s", t: "Score", min: 38 }),
      T.cell.day((r) => r.chg, { t: "Day", min: 58 }),
    ];
    return [
      { k: "i", t: "", min: 20, w: "20px", f: (n, r) => T.put(n, r.rank === null ? BLANK : String(r.rank)) },
      model && !model.moves ? null : { k: "mv", t: "", min: 30, w: "30px", p: 5, l: true, f: wing },
      T.cell.name({ min: 150, fr: wide ? 1.6 : 2 }),
      mine && window.FlowsUI.boardMine ? { k: "wh", t: news(), l: true, min: 230, w: "minmax(230px, 1.5fr)", p: 1, f(n, r) { const all = linesOf(r), one = all[0]; T.put(n, one ? one.text : null, one ? one.tone || "flat" : "flat"); T.why(n, all.map((q) => q.text).join(". ") || null); } } : null,
      wide ? plain("sec", "Sector", 104, (r) => (r.sector ? M.short(r.sector) : BLANK), { l: true, p: 12, by: (r) => r.sector, first: "asc" }) : null,
      T.cell.bar((r) => ({ v: r.s === null ? null : Math.abs(r.s) / 100, tone: r.side > 0 ? "up" : r.side < 0 ? "down" : "white", text: r.s === null ? null : F.signed(Math.round(r.s)), why: "Not scored tonight" }), { k: "s", t: "Score", min: 104, w: wide ? "150px" : "104px", room: 34, by: (r) => (r.s === null ? null : mine ? r.s : Math.abs(r.s)) }),
      { k: "hs", t: "42 sessions", l: true, min: 86, w: wide ? "130px" : "86px", p: 2, said: "The score at each of the last 42 sessions", f: trail },
      plain("rn", "Run", 30, (r) => (r.run === null ? null : String(r.run)), { p: 4, by: (r) => r.run, said: "Sessions in a row on this side", why: (r) => (r.run === null ? null : r.run === 1 ? "On this side for the first session" : times(r.run, "session") + " in a row on this side") }),
      { k: "fm", t: drivers(), l: true, min: 66, w: "66px", p: 3, said: "Drivers of the score: flow, positioning, path, quality, volatility", f: family },
      wide ? plain("ag", "Agree", 40, (r) => (r.agree === null ? null : String(Math.round(r.agree))), { p: 10, by: (r) => r.agree, said: "How far the measures agree, 0 to 100" }) : null,
      wide ? T.cell.spark((r) => ({ packed: r.spark, tone: toneOf(r.chg) }), { k: "sp", t: "Closes, 42 sessions", l: true, min: 150, w: "minmax(150px, 0.9fr)", p: 9 }) : null,
      { k: "px", t: "Last", min: 54, p: 1, by: (r) => r.px, f(n, r) { T.put(n, r.px === null ? null : F.px(r.px, 2)); T.attr(n, "data-held", r.lit || !live ? null : "1"); T.why(n, r.lit || !live ? null : "At the last close"); } },
      { k: "chg", t: "Day", min: 54, p: 0, by: (r) => r.chg, f(n, r) { T.put(n, r.chg === null ? null : F.pct(r.chg, 2, true), r.lit || !live ? toneOf(r.chg) : "flat"); T.attr(n, "data-held", r.lit || !live ? null : "1"); } },
      T.cell.implied((r) => (live && !r.lit ? { why: "No live price for this name" } : { v: r.chg, im: r.im }), { k: "z", t: "Implied day", l: true, min: 72, w: wide ? "110px" : "72px", p: 6 }),
      T.cell.money((r) => r.net, { k: "net", t: model && model.day && flows ? M.weekday(model.day).slice(0, 3) + " net" : "Net premium", min: 66, p: 1, said: "Net premium of the ranking session" }),
      flows ? T.cell.money((r) => r.today, { k: "td", t: "Today", min: 66, p: 4, said: "Net premium so far today, the feed's running total where it streams the name" }) : null,
      wide ? T.cell.range((r) => ({ v: r.share, why: "No premium share for this name" }), { k: "sh", t: "Of its premium", min: 96, w: "96px", half: 0.5, p: 9 }) : null,
      plain("hm", "Implied", 48, (r) => (r.hm === null ? null : "\u00b1" + F.pct(r.hm, 1)), { p: 6, by: (r) => r.hm, said: "The move options imply over " + ((model && model.horizon) || 10) + " sessions" }),
      { k: "g", t: "Dealers", min: 48, w: "48px", p: 5, said: "The sign of the dealers' gamma, on the feed's convention", by: (r) => (r.regime === "short" ? 1 : r.regime === "long" ? 0 : null), f: gamma },
      T.cell.share((r) => ({ v: r.ivr === null ? r.ivp : r.ivr, text: r.ivr === null && r.ivp === null ? undefined : centile(r.ivr === null ? r.ivp : r.ivr), why: "No year of implied volatility" }), { k: "iv", t: "IV rank", l: true, min: 70, w: wide ? "100px" : "70px", room: 28, p: 7 }),
      plain("si", "Short int.", 48, (r) => centile(r.si), { p: 8, by: (r) => r.si, said: "Short interest, percentile across every name" }),
      wide ? T.cell.share((r) => ({ v: r.w52, why: "No 52-week range for this name" }), { k: "yr", t: "In its year", l: true, min: 90, w: "90px", room: 30, p: 10 }) : null,
      plain("ed", "Report, ses.", 60, (r) => (r.ahead !== null ? (r.ahead ? String(r.ahead) : "today") : r.report && r.days >= 0 ? F.day(r.report) : null), { p: 4, by: (r) => (r.ahead !== null ? r.ahead : r.report && r.days >= 0 ? r.days * 5 / 7 : null), first: "asc", said: "Trading sessions to the next report", why: (r) => (r.ahead === null && !(r.report && r.days >= 0) ? "No dated report" : [r.report ? "Reports " + F.day(r.report) : null, r.ahead === null ? null : times(r.ahead, "trading session") + " away"].filter(Boolean).join(", ")) }),
      { k: "id", t: "Idea", l: true, min: 34, w: "34px", p: 8, f: idea },
    ];
  }

  const plotHost = $("bdField"), bodyHost = $("bdBody"), factHost = $("bdFacts"), tools = $("bdTools"), heroHead = $("bdHero").querySelector(".ui-mod-h");

  function readOut(nodes) {
    let line = heroHead.querySelector(":scope > .bd-read");
    if (!nodes) { if (line) line.remove(); delete heroHead.dataset.read; return; }
    if (!line) { line = h("p", { class: "bd-read" }); heroHead.append(line); }
    line.replaceChildren(...nodes.filter(Boolean));
    heroHead.dataset.read = "1";
  }
  const pair = (k, v, tone) => h("span", { class: "bd-rd" }, k ? h("i", null, k) : null, h("b", { "data-tone": tone && tone !== "flat" ? tone : null }, v));

  let pointAt = () => null, drawn = "";
  function field() {
    if (!model.scored.length) return;
    const key = [S.view, (S.range || []).join(), model.day, model.scored.length, D.track && D.track.generatedAt, D.uni && D.uni.generatedAt, S.view === "watch" ? (S.names || []).join() : ""].join("|");
    if (key === drawn) return;
    drawn = key;
    const m = model, side = M.VIEWS[S.view], mine = S.view === "watch" ? new Set(S.names || []) : null, all = m.scored.slice(), lim = Math.max(50, Math.ceil(Math.max(...all.map((r) => Math.abs(r.s))) / 10) * 10), top = Math.max(0.2, ...all.map((r) => Math.abs(r.share || 0)));
    stage(plotHost, (el, W, H) => {
      const foot = 17, pad = 14, mid = Math.round((H - foot) / 2) + 0.5, half = (H - foot) / 2 - 13, X = (v) => pad + (v + lim) / (2 * lim) * (W - 2 * pad), cell = (W - 2 * pad) / (2 * lim);
      const dpr = Math.min(3, window.devicePixelRatio || 1), cv = h("canvas", { class: "lx-cv bd-cv", width: Math.round(W * dpr), height: Math.round(H * dpr), "aria-hidden": "true" }), g = cv.getContext("2d");
      const under = svgIn(el, W, H, "");
      el.append(cv);
      const svg = svgIn(el, W, H, "Every scored name by its score, " + MINUS + lim + " to +" + lim + ", and its net premium as a share of its own premium.");
      for (let v = -Math.floor(lim / 20) * 20; v <= lim; v += W < 560 ? 40 : 20) { const px = Math.round(X(v)) + 0.5; s("path", { class: "lx-hair", d: `M${px} 6V${H - foot}` }, under); s("text", { class: "lx-tx-3", x: px, y: H - 4, "text-anchor": "middle", text: v === 0 ? "0" : F.signed(v) }, under); }
      s("path", { class: "lx-rule-l", d: `M${pad} ${mid}H${W - pad}` }, under);
      s("rect", { class: "lx-rule-b", x: f1(X(-m.band)), y: 6, width: f1(Math.max(2, X(m.band) - X(-m.band))), height: H - foot - 6 }, under);
      const far = side < 0, notes = [[14, "\u25b2 net " + (W < 560 ? "bought" : "premium bought, as a share of its own")], [H - foot - 5, "\u25bc net sold; " + (W < 560 ? "lines from the last score" : "lines lead from the last session's score")]];
      const kept = notes.map(([y, text]) => { s("text", { class: "bd-nm", x: far ? W - pad : pad, y, "text-anchor": far ? "end" : null, text }, svg); const w = 6 * text.length; return far ? [W - pad - w, y - 10, W - pad, y + 3] : [pad, y - 10, pad + w, y + 3]; });
      const by = new Map(), spots = [];
      for (const r of all) { const k = Math.round(r.s); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
      for (const [, list] of by) { list.sort((a, b) => (b.share || 0) - (a.share || 0)); const step = Math.min(4, Math.max(1.6, cell / list.length)); list.forEach((r, i) => spots.push({ r, x: X(r.s) + (i - (list.length - 1) / 2) * step })); }
      const lit = (r) => (mine ? mine.has(r.t) : r.side === side), inRange = (r) => !S.range || (r.s >= S.range[0] && r.s <= S.range[1]);
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const C = { up: ink("--up"), down: ink("--down"), upH: ink("--up-hot"), downH: ink("--down-hot"), flat: ink("--label-2") };
        for (const p of spots.sort((a, b) => (lit(a.r) ? 1 : 0) - (lit(b.r) ? 1 : 0))) {
          const v = p.r.share, on = lit(p.r) && inRange(p.r), k = v === null ? 0 : Math.sqrt(Math.min(1, Math.abs(v) / top)), tall = Math.max(2.5, k * half), dir = v === null || v === 0 ? 0 : Math.sign(v), tone = dir > 0 ? "up" : dir < 0 ? "down" : "flat", x = Math.round(p.x * dpr) / dpr;
          p.y = dir ? mid - dir * tall : mid; p.dir = dir; p.on = on; p.tone = tone;
          const y0 = dir ? mid : mid - 2.5, y1 = dir ? p.y : mid + 2.5, a = on ? 0.4 + 0.6 * k : 0.13 + 0.12 * k;
          if (on && dir) { g.strokeStyle = rgba(C[tone], 0.1 + 0.14 * k); g.lineWidth = 6; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
          g.strokeStyle = rgba(on && k > 0.6 ? C[tone + "H"] || C.flat : C[tone], a); g.lineWidth = on ? 1.6 : 1; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
          if (on) { g.fillStyle = rgba(C[tone + "H"] || C.flat, 0.95); g.beginPath(); g.arc(x, p.y, 1.9, 0, 6.2832); g.fill(); }
          if (on && p.r.crossed && num(p.r.prev) !== null) {
            const from = X(p.r.prev), fade = g.createLinearGradient(from, 0, x, 0), c = C[tone + "H"] || C.flat;
            fade.addColorStop(0, rgba(c, 0)); fade.addColorStop(1, rgba(c, 0.42));
            g.strokeStyle = fade; g.lineWidth = 1; g.beginPath(); g.moveTo(from, p.y); g.lineTo(x, p.y); g.stroke();
          }
        }
      }
      const boxes = kept.slice(), tip = (p) => (p.y === undefined ? mid : p.y), lits = spots.filter((p) => p.on), hit = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) || b[0] < 2 || b[2] > W - 2 || b[1] < -1 || b[3] > H - foot;
      const covers = (b) => lits.some((q) => q.x > b[0] && q.x < b[2] && tip(q) > b[1] - 1 && tip(q) < b[3] + 1), cuts = (b, p) => lits.some((q) => q !== p && q.x > b[0] + 1 && q.x < b[2] - 1 && Math.min(mid, tip(q)) < b[3] && Math.max(mid, tip(q)) > b[1]);
      const said2 = spots.filter((p) => p.on), rank = (p) => (mine ? 1 : 0) + Math.abs(p.r.s) / 100 + 1.4 * Math.abs(p.r.share || 0) + (Math.abs(p.r.s) <= 4 ? 0.9 : 0) + (p.r.rank !== null && p.r.rank < 4 ? 2 : 0);
      let left = mine ? 60 : Math.floor(W / (W < 560 ? 46 : 58));
      for (const p of said2.sort((a, b) => rank(b) - rank(a))) {
        if (left <= 0) break;
        const w = 7 * p.r.t.length + 2, up = p.dir >= 0, y0 = tip(p), box = (x, y) => [x - w / 2 - 2, y - 9, x + w / 2 + 2, y + 2], over = clamp(p.x, w / 2 + 2, W - w / 2 - 2);
        const ways = [0, 1, 2, 3].map((i) => [over, up ? y0 - 5 - 12 * i : y0 + 13 + 12 * i, i]);
        const way = (y) => (up ? [p.x - 1.5, y + 3, p.x + 1.5, y0 - 4] : [p.x - 1.5, y0 + 4, p.x + 1.5, y - 10]), clear = (b) => !boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
        const free = (list, loose) => list.find(([x, y, step]) => { const b = box(x, y); return !hit(b) && !covers(b) && (!step || clear(way(y))) && (loose || !cuts(b, p)); }), at = free(ways) || (mine ? free([0, 1, 2].flatMap((i) => [0, 8, -8].map((dx) => [clamp(over + dx, w / 2 + 2, W - w / 2 - 2), up ? mid + 13 + 12 * i : mid - 5 - 12 * i, 0]))) || free(ways, true) : null);
        if (!at) continue;
        const [x, y, step] = at;
        boxes.push(box(x, y));
        left -= 1;
        if (step) { boxes.push(way(y)); s("path", { class: "bd-lead", d: `M${f1(p.x)} ${f1(up ? y0 - 4 : y0 + 4)}V${f1(up ? y + 3 : y - 10)}` }, svg); }
        s("text", { class: "lx-tx-1", x: f1(x), y: f1(y), "text-anchor": "middle", text: p.r.t }, svg);
      }
      if (S.range) { const a = X(S.range[0]), b = X(S.range[1]); s("path", { class: "bd-edge", d: `M${f1(a)} 5V${H - foot}M${f1(b)} 5V${H - foot}` }, svg); }
      const sel = s("rect", { class: "bd-sel", x: 0, y: 5, width: 0, height: H - foot - 5 }, svg), ring = s("g", { "aria-hidden": "true" }, svg);
      const show = (p, aloud) => {
        ring.replaceChildren();
        if (!p) { readOut(null); return; }
        s("path", { d: `M${f1(p.x)} 5V${H - foot}`, class: "bd-hair" }, ring);
        s("circle", { cx: f1(p.x), cy: f1(p.y), r: 4.5, fill: "none", stroke: hot("white"), "stroke-width": 1.2 }, ring);
        const r = p.r;
        readOut([pair("", r.t), pair("score", F.signed(Math.round(r.s)), toneOf(r.s)), r.share === null ? null : pair("net premium", F.pct(r.share, 0, true) + " of its own", toneOf(r.share)), r.prev === null ? pair("last session", "not scored") : pair("last session", F.signed(Math.round(r.prev))), r.rank ? pair("rank", String(r.rank)) : null, PHONE.matches ? h("a", { class: "ui-more", href: href(r.t) }, "Open") : null]);
        if (aloud) UI.announce(r.t + ", score " + F.signed(Math.round(r.s)) + (r.share === null ? "" : ", net premium " + F.pct(r.share, 0, true) + " of its own"));
      };
      pointAt = (t) => { const p = t ? spots.find((q) => q.r.t === t) : null; show(p || null); return p; };

      if (el.bdCtl) el.bdCtl.abort();
      const ctl = new AbortController(), on = { signal: ctl.signal };
      el.bdCtl = ctl;
      el.tabIndex = 0;
      el.setAttribute("role", "group");
      el.setAttribute("aria-roledescription", "chart");
      el.setAttribute("aria-label", "Every scored name. Arrow keys read names, Shift with the arrows selects a range of scores, Enter opens a name.");
      const line = spots.slice().sort((a, b) => a.x - b.x), S0 = (x) => clamp((x - pad) / (W - 2 * pad) * 2 * lim - lim, -lim, lim), xOf = (e) => e.clientX - cv.getBoundingClientRect().left;
      const near = (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d = 30; for (const p of line) { const q = Math.abs(p.x - x) + 0.25 * Math.abs((p.y === undefined ? mid : p.y) - y); if (q < d) { d = q; best = p; } } return best; };
      let drag = null, at = line.findIndex((p) => p.r.t === S.at), anchor = S.anchor ? line.findIndex((p) => p.r.t === S.anchor) : -1;
      const select = (a, b) => { const lo = Math.round(Math.min(a, b)), hi = Math.round(Math.max(a, b)); S.range = hi - lo < 2 ? null : [lo, hi]; paintAll(); };
      el.addEventListener("pointerdown", (e) => { if (e.button) return; drag = { x: xOf(e), id: e.pointerId, moved: false }; }, on);
      el.addEventListener("pointermove", (e) => {
        if (drag && drag.id === e.pointerId) {
          const x = xOf(e);
          if (!drag.moved && Math.abs(x - drag.x) > 5) { drag.moved = true; try { el.setPointerCapture(e.pointerId); } catch (error) { void error; } }
          if (drag.moved) { const a = clamp(Math.min(x, drag.x), pad, W - pad), b = clamp(Math.max(x, drag.x), pad, W - pad); sel.setAttribute("x", f1(a)); sel.setAttribute("width", f1(b - a)); readOut([pair("score", F.signed(Math.round(S0(a))) + " to " + F.signed(Math.round(S0(b)))), pair("", times(all.filter((r) => r.s >= S0(a) && r.s <= S0(b)).length, "name"))]); return; }
        }
        if (e.pointerType !== "touch") show(near(e));
      }, on);
      const done = (e) => { const d = drag; drag = null; if (!d || d.id !== e.pointerId) return; if (d.moved && e.type === "pointerup") { readOut(null); select(S0(d.x), S0(xOf(e))); return; } if (e.type !== "pointerup") return; const p = near(e); if (e.pointerType === "touch") { show(p); return; } if (p) openAt(p.r.t); };
      el.addEventListener("pointerup", done, on);
      el.addEventListener("pointercancel", done, on);
      el.addEventListener("pointerleave", () => { if (!drag) show(null); }, on);
      el.addEventListener("blur", () => { if (S.held) return; at = anchor = -1; S.at = S.anchor = null; show(null); }, on);
      el.addEventListener("keydown", (e) => {
        const last = line.length - 1, to = e.key === "ArrowRight" ? Math.min(last, at < 0 ? 0 : at + 1) : e.key === "ArrowLeft" ? Math.max(0, at < 0 ? last : at - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
        if (e.key === "Escape") { S.anchor = null; if (S.range) { S.range = null; paintAll(); } else show(null); return; }
        if (e.key === "Enter" && at >= 0) { location.assign(href(line[at].r.t)); return; }
        if (to === null) return;
        e.preventDefault();
        const own = line[to].r;
        if (e.shiftKey) {
          const start = line[anchor >= 0 ? anchor : at >= 0 ? at : to].r;
          S.anchor = start.t; S.at = own.t; S.held = true;
          S.range = [Math.min(start.s, own.s), Math.max(start.s, own.s)];
          paintAll();
          el.focus({ preventScroll: true });
          S.held = false;
          UI.announce("Score " + F.signed(S.range[0]) + " to " + F.signed(S.range[1]));
          return;
        }
        anchor = -1;
        at = to;
        S.at = own.t; S.anchor = null;
        show(line[at], true);
      }, on);
    });
  }

  function paintFacts() {
    const rows = S.view === "watch" ? mineFacts() : M.facts(model, S.view);
    factHost.replaceChildren(...rows.map((f) => h("span", { class: "bd-fact", title: (f.v === null ? f.why : f.said) || null }, h("span", { class: "bd-fact-k" }, f.k), h("span", { class: "bd-fact-v" }, h("b", { "data-tone": f.tone !== undefined && f.tone !== null && toneOf(f.tone) !== "flat" ? toneOf(f.tone) : null }, f.v === null ? DASH : f.v), f.of ? h("i", null, " " + f.of) : null))));
  }

  const ways = {
    on: (r) => S.open === r.t,
    peek: (r) => { if (!PHONE.matches && plotHost.childElementCount) pointAt(r ? r.t : null); },
    pick(r, e) { if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return false; if (PHONE.matches) { peek(r.t); return true; } return false; },
    mark(el, r) { if (el.bdPeek) return; el.bdPeek = true; el.append(h("button", { type: "button", class: "bd-more", "aria-expanded": "false", "aria-label": "Look at " + r.t, onclick: (e) => { e.stopPropagation(); peek(r.t, e.currentTarget); } }, UI.glyph("chev"))); },
  };
  const KEPT = /(?:^|;\s*)fx_board=([a-z]+)\.(asc|desc)/.exec(document.cookie);
  const keepOrder = (key, first) => { document.cookie = "fx_board=" + (key ? key + "." + first : "") + "; Path=/flows; SameSite=Lax; Max-Age=" + (key ? 31536000 : 0); };
  const grid = T.table(bodyHost, {
    label: "Names", key: (r) => r.t, href: (r) => href(r.t), scroll: true, rove: true, sorts: true, sort: KEPT ? KEPT[1] : null, first: KEPT ? KEPT[2] : null, sorted: keepOrder, cols: columns, ...ways,
    said: (r) => [r.t, r.s === null ? "not scored" : "score " + F.signed(Math.round(r.s)), r.chg === null ? null : F.pct(r.chg, 2, true) + " today"].filter(Boolean).join(", ") + ". Open its page.",
  });

  const named = () => { bodyHost.dataset.named = "1"; };
  if (UI.asset) UI.asset.load().then(named, named); else named();

  let own = null, flagged = new Map(), visit = new Map();
  const isToday = (day) => day === F.trtDay(Date.now()), when = (day) => (!day ? null : isToday(day) ? "today" : "on " + M.weekday(day));
  const linesOf = (r) => { const B = window.FlowsUI.boardMine; return B ? B.changed(r, { flag: flagged.get(r.t) || null, visit: visit.get(r.t) || null, ahead: r.ahead, scored: when(model.day), traded: when(model.live ? model.liveDay : model.day) }) : []; };
  const news = () => (visit.size ? "Since your last visit" : "What changed");
  const strips = () => {
    const B = window.FlowsUI.boardMine;
    if (own || !B) return own;
    own = B.create({
      host: bodyHost, phone: () => PHONE.matches, href, firm, read: readOut, pair, lines: linesOf, paint: { history: trail, family, gamma, drivers }, ...ways,
      today: isToday, at: (i) => (D.series && D.series.t ? D.series.t[i] : null),
      head: news,
    });
    return own;
  };

  const few = () => S.view === "watch" && (S.names || []).length > 0 && S.names.length <= 16;
  const face = () => (few() && own ? own.grid : grid), panes = root.querySelector(".bd-panes"), hero = $("bdHero");
  function stand() {
    const last = PHONE.matches && S.view === "watch";
    if (last !== (panes.lastElementChild === hero)) { if (last) panes.append(hero); else $("bdLede").after(hero); }
    return last;
  }
  function paintRows() {
    const rows = S.rows = M.pick(model, S.view, { range: S.range, q: S.q, names: S.names, firm: called }), B = window.FlowsUI.boardMine;
    const keyless = few() && !unsorted && (D.series === undefined || D.stored === undefined);
    if (S.view === "watch" && rows.length && (!B || keyless)) {
      if (!B) UI.defer("bd-mine", { when: "now", label: "Your names" }).then(paintAll);
      if (keyless && !sorting) sorting = setTimeout(() => { unsorted = true; again(); }, SORT_MS);
      bodyHost.dataset.state = "wait"; reserve(); bodyHost.replaceChildren(); return;
    }
    if (bodyHost.dataset.state !== "ready") bodyHost.dataset.state = "ready";
    if (S.view === "watch" && B) { flagged = B.flags(D.flags, model.live ? model.liveDay : model.day); visit = B.since(S.since); }
    const listKey = S.view + "|" + (S.names || []).join();
    if (S.listed !== listKey) { S.listed = listKey; if (S.open) shut(); }
    const on = few() ? strips().grid.root : grid.root;
    if (on.parentElement !== bodyHost || bodyHost.firstElementChild !== on) { shut(); bodyHost.replaceChildren(on); }
    bodyHost.classList.toggle("is-strips", few());
    if (few()) {
      own.set(rows, B.paths(D.series, D.strips));
      settle(rows);
    } else grid.set(rows);
    const count = $("bdCount"), whole = S.view === "watch" ? (S.names || []).length : (S.view === "long" ? model.up : model.down).length;
    if (count) {
      count.hidden = !S.range && !S.q;
      count.replaceChildren(S.range ? h("span", null, "Score " + F.signed(S.range[0]) + " to " + F.signed(S.range[1])) : "", h("span", null, F.int(rows.length) + " of " + F.int(whole)), h("button", { type: "button", class: "bd-clear", "aria-label": "Show every name", onclick: () => { S.range = null; S.q = ""; if (search) search.value = ""; paintAll(); } }, UI.glyph("x")));
    }
    sync();
    let none = bodyHost.querySelector(":scope > .bd-none");
    if (rows.length) { if (none) none.remove(); return; }
    if (!none) bodyHost.append(none = h("p", { class: "bd-none", role: "status" }));
    none.textContent = S.range || S.q ? "No name on this board matches." : S.view === "watch" ? "Your list is empty." : "No name leans " + M.WORD[S.view] + " tonight.";
  }

  let search = null;
  function buildTools() {
    if (search) return;
    search = h("input", { type: "search", class: "bd-q", placeholder: "Find a name", autocomplete: "off", spellcheck: "false", "aria-label": "Find a name or a sector" });
    search.addEventListener("input", () => { S.q = search.value; paintRows(); });
    search.addEventListener("keydown", (e) => { if (e.key === "Escape" && search.value) { e.stopPropagation(); search.value = ""; S.q = ""; paintRows(); } });
    const menu = UI.exportMenu ? UI.exportMenu({ name: "flows-board", csv: exportSpec }) : null;
    if (menu) { const sum = menu.querySelector("summary"); sum.textContent = "Export"; }
    tools.replaceChildren(h("span", { class: "bd-count", id: "bdCount", role: "status", hidden: "" }), h("label", { class: "bd-find" }, UI.glyph("search"), search), document.querySelector('nav a[href="/flows/field/"]') ? h("a", { class: "bd-map", href: "/flows/field/", title: "Every name placed by how it moves with the others" }, "Field") : "", menu || "");
  }

  const exportSpec = () => ({
    name: "flows-" + (S.view === "watch" ? "mine" : S.view) + "-board", source: "anilkaya.org Flows board, derived scores and aggregates", asOf: model ? model.day : null, rows: model ? face().rows.map((row, index) => ({ row, index })) : [],
    cols: [
      { label: "Rank", get: (p) => p.row.rank }, { label: "Ticker", get: (p) => p.row.t }, { label: "Sector", get: (p) => p.row.sector },
      ...[["Score", "points", "s"], ["Score at the previous session", "points", "prev"], ["Agreement", "points", "agree"], ["Net premium", "USD", "net"], ["Priced move", "fraction", "hm"], ["52-week position", "fraction", "w52"], ["IV rank", "fraction", "ivr"]].map(([label, unit, k]) => ({ label, unit, get: (p) => num(p.row[k]) })),
      ...[["Volume surprise tilt", "ln ratio", "surpriseTilt"], ["Relative volume", "x", "relVolume"], ["Put/call volume", "ratio", "putCallRatio"]].map(([label, unit, k]) => ({ label, unit, get: (p) => (p.row.row ? num(p.row.row[k]) : null) })),
      { label: "Dealer gamma regime", get: (p) => p.row.regime },
    ],
  });

  const openAt = (t) => { const row = [...bodyHost.querySelectorAll(".lx-tr .lx-tk")].find((n) => n.textContent === t); if (row && !PHONE.matches) { row.scrollIntoView({ block: "center" }); peek(t, row.closest(".lx-tr").querySelector(".bd-more")); } else location.assign(href(t)); };

  let glance = null;
  const rowOf = (t) => { const own = [...bodyHost.querySelectorAll(".lx-tr .lx-tk")].find((n) => n.textContent === t); return own ? own.closest(".lx-tr") : null; };
  const keep = () => glance || (glance = window.FlowsUI.boardPeek.create({ root: bodyHost, phone: () => PHONE.matches, href, firm, closed: () => { S.open = null; face().paint(); sync(); } }));
  function peek(t, from) {
    if (S.open === t && !PHONE.matches) { shut(true); return; }
    if (!window.FlowsUI.boardPeek) { UI.defer("bd-peek", { when: "now", label: "The preview" }).then(() => peek(t, from)); return; }
    S.open = t;
    keep();
    face().paint();
    sync();
    const r = S.rows.find((q) => q.t === t) || model.scored.find((q) => q.t === t) || model.build(t), anchor = rowOf(t);
    if (anchor || PHONE.matches) glance.open(r, anchor, from, dock());
  }
  const dock = () => (few() && own && own.room() ? { top: own.foot(), height: own.room() } : null);
  function alone(r) {
    let host = bodyHost.querySelector(":scope > .bd-own");
    if (!r) { if (host) host.remove(); return; }
    if (host && host.dataset.t === r.t) return;
    const kit = window.FlowsUI.boardPeek;
    if (!kit) { UI.defer("bd-peek", { when: "now", label: "The preview" }).then(() => { if (S.view === "watch" && S.rows.length === 1) alone(S.rows[0]); }); return; }
    if (host) host.remove();
    bodyHost.append(host = h("section", { class: "bd-own", "data-t": r.t, "aria-label": r.t + ", a year of closes and the score" }));
    keep().inline(host, r);
  }
  function settle(rows) {
    const key = S.view + "|" + (S.names || []).join();
    alone(PHONE.matches && rows.length === 1 ? rows[0] : null);
    if (PHONE.matches || S.auto === key || S.open || !D.series || !own.room()) return;
    S.auto = key;
    const lead = bodyHost.querySelector(".lx-tb .lx-tk");
    if (lead) peek(lead.textContent);
  }
  const shut = (focus) => { if (glance) glance.close(focus); };
  const sync = () => { for (const b of bodyHost.querySelectorAll(".bd-more")) { const tk = b.parentElement.querySelector(".lx-tk"); b.setAttribute("aria-expanded", String(Boolean(tk && tk.textContent === S.open))); } };
  bodyHost.addEventListener("keydown", (e) => {
    const go = e.target instanceof Element ? e.target.closest(".lx-go") : null;
    if (e.key === "Escape" && S.open) { e.stopPropagation(); shut(true); return; }
    if (!go) return;
    const row = go.closest(".lx-tr"), t = row.querySelector(".lx-tk").textContent;
    if (e.key === " ") { e.preventDefault(); peek(t, row.querySelector(".bd-more")); }
  });
  bodyHost.addEventListener("focusin", (e) => { const go = e.target.closest(".lx-go"); if (!go || !S.open || PHONE.matches) return; const row = go.closest(".lx-tr"), t = row.querySelector(".lx-tk").textContent; if (t !== S.open) peek(t, row.querySelector(".bd-more")); });

  function mineFacts() {
    const rows = M.pick(model, "watch", { names: S.names }), one = rows.length === 1 ? rows[0] : null, side = one && one.side ? (one.side > 0 ? model.up : model.down).length : 0;
    if (one) return [
      { k: "Score", v: one.s === null ? null : F.signed(Math.round(one.s)), tone: one.s, of: one.prev === null ? null : "was " + F.signed(Math.round(one.prev)), why: "Not scored tonight" },
      { k: "Rank", v: one.rank === null ? null : F.int(one.rank), of: one.rank === null ? null : "of " + F.int(side) + " " + (one.side > 0 ? "bullish" : "bearish"), why: "Not on a board tonight" },
      { k: "Day", v: one.chg === null ? null : F.pct(one.chg, 2, true), tone: one.chg, of: one.z === null ? null : F.px(Math.abs(one.z), 1) + " implied days", why: "No price for this name" },
      { k: "Report", v: one.report ? F.day(one.report) : one.ahead === null ? null : times(one.ahead, "session"), of: one.report && one.ahead !== null ? "in " + times(one.ahead, "session") : null, why: "No dated report" },
    ];
    const scored = rows.filter((r) => r.s !== null), up = scored.filter((r) => r.side > 0).length, down = scored.filter((r) => r.side < 0).length, hz = model.hz, soon = hz === null ? null : rows.filter((r) => r.ahead !== null && r.ahead <= hz).length, live = rows.filter((r) => r.lit && r.chg !== null);
    return [
      { k: "Bullish", v: F.int(up), of: "of " + F.int(rows.length) }, { k: "Bearish", v: F.int(down), of: "of " + F.int(rows.length) },
      { k: "Median day", v: live.length ? F.pct(M.median(live.map((r) => r.chg)), 2, true) : null, tone: live.length ? M.median(live.map((r) => r.chg)) : null, why: "No live price for these names" },
      { k: "Reports ahead", v: soon === null ? null : F.int(soon), of: soon === null ? null : "of " + F.int(rows.length) + " in " + hz + " sessions", why: "No report window in this read" },
    ];
  }

  function mineSaid() {
    const rows = M.pick(model, "watch", { names: S.names }), crossed = rows.filter((r) => r.crossed);
    if (!rows.length) return "Your list is empty.";
    const who = S.ready ? S.ready + ": " : "";
    if (crossed.length === 1) return who + crossed[0].t + " turned " + (crossed[0].side > 0 ? "bullish" : "bearish") + " since the last session.";
    if (crossed.length) return who + F.int(crossed.length) + " of " + F.int(rows.length) + " names changed side since the last session.";
    return who + "no name changed side since the last session.";
  }

  function lists() {
    const lead = M.agreed(model), own = S.mine && S.mine.names && S.mine.names.length ? [{ key: "own", label: "My list", names: S.mine.names }] : [];
    return own.concat([{ key: "seven", ...M.READY.seven }, { key: "metals", ...M.READY.metals }, { key: "agreed", label: "Most agreed", brief: "Agreed", names: lead }]).filter((q) => q.names.length);
  }
  let chosen = null, segHost = null, player = null;
  function mine() {
    const all = lists(), want = all.find((q) => q.key === chosen) || all[0], small = PHONE.matches, kept = all.some((q) => q.key === "own"), brief = small && (kept || innerWidth < 386);
    S.names = want ? want.names : [];
    S.ready = want && want.key !== "own" ? want.label : null;
    if (!segHost) { segHost = h("div", { class: "bd-lists" }); }
    const key = all.map((q) => q.key + q.names.length).join() + (want ? want.key : "") + small + brief;
    if (segHost.dataset.k !== key) {
      segHost.dataset.k = key;
      const edit = document.getElementById("fxMember") ? h("button", { type: "button", class: "ui-more", "data-member-open": "list", "aria-haspopup": "dialog", "aria-label": kept ? "Edit my list" : "Start my list" }, kept ? (small ? "Edit" : "Edit my list") : "Start my list") : null;
      segHost.replaceChildren(...[UI.segmented("List", all.map((q) => ({ label: brief ? q.brief || q.label : q.label })), (i) => { chosen = all[i].key; paintAll(); }, Math.max(0, all.indexOf(want))), edit].filter(Boolean));
    }
    if (segHost.parentElement !== tools) tools.prepend(segHost);
    if (!document.getElementById("mnGroup")) return;
    if (!player) {
      const g = s("svg", { viewBox: "0 0 12 12", width: 12, height: 12, "aria-hidden": "true", focusable: "false" });
      s("path", { d: "M3 1.8v8.4L10 6z", fill: "currentColor" }, g);
      player = h("button", { type: "button", class: "bd-play", "data-minute": "", "aria-haspopup": "dialog" }, g, h("span", null, "Play"));
    }
    player.setAttribute("aria-label", "Play " + (S.ready || "my list"));
    if (segHost.lastElementChild !== player) segHost.append(player);
  }

  const told = () => { S.told = true; if (S.view !== "watch") return; if (model) again(); else reserve(); };
  function member() {
    if (!document.getElementById("fxMember") || S.asked) return;
    S.asked = true;
    setTimeout(() => { if (!S.told) told(); }, HOLD_MS);
    UI.defer("member", { when: "now", label: "Your list" }).then(() => {
      const kit = window.FlowsUI.memberKit;
      if (!kit) return;
      const adopt = () => { S.mine = { names: kit.S.names.slice() }; tally("watch", S.mine.names.length || null); if (chosen === null || chosen === "own" || !S.mine.names.length) chosen = S.mine.names.length ? "own" : chosen; told(); };
      kit.listeners.add(adopt);
      kit.ensure().then(adopt, told);
      kit.call("GET", "/api/me/since").then((r) => { if (r && r.ok && r.json) { S.since = r.json; if (S.view === "watch" && model) paintAll(); } }, () => null);
    }).catch(() => null);
  }

  function tally(key, n) {
    for (const slot of document.querySelectorAll('[data-rail-count="' + key + '"]')) { slot.textContent = n === null ? "" : F.int(n); slot.hidden = n === null; }
  }

  function meta() {
    const at = $("bdMeta");
    if (!model.day) { at.textContent = ""; return; }
    at.replaceChildren(h("time", { datetime: model.day }, M.weekday(model.day).slice(0, 3) + ", " + F.day(model.day)), " close" + (model.liveNow ? "; prices live" : model.live && F.time(model.liveAt) !== DASH ? "; prices at " + F.time(model.liveAt) : ""));
  }

  const measure = () => { const gap = PHONE.matches ? 0 : tools.offsetWidth + 14; if (heroHead.dataset.gap === String(gap)) return; heroHead.dataset.gap = gap; heroHead.style.setProperty("--tools", gap + "px"); };
  if (window.ResizeObserver) new ResizeObserver(measure).observe(tools);
  const edge = () => { bodyHost.classList.toggle("is-moved", bodyHost.scrollTop > 0); bodyHost.classList.toggle("has-more", !PHONE.matches && bodyHost.scrollTop + bodyHost.clientHeight < bodyHost.scrollHeight - 4); };
  function paintAll() {
    if (!fills()) { if (model) rest(); return; }
    if (S.view === "watch") mine(); else if (segHost) segHost.remove();
    const apart = stand();
    tools.classList.toggle("is-few", few());
    const said = S.view === "watch" ? mineSaid() : M.said(model, S.view);
    S.said = said || "Every scored name";
    $("bdLede").textContent = apart ? S.said : "";
    $("bdHeroT").textContent = apart ? "Your names among every scored name." : S.said;
    field();
    paintFacts();
    paintRows();
    measure();
    edge();
  }

  const listed = () => S.view !== "watch" || S.told || !document.getElementById("fxMember");
  const rest = () => { if (listed() || bodyHost.dataset.state !== "ready") silent(); };
  const reserve = () => { const n = S.view !== "watch" ? 0 : (S.names || []).length || (S.mine && S.mine.names.length) || M.READY.seven.names.length; bodyHost.style.setProperty("--names", n > 1 && n <= 16 ? n : 9); };
  const LABELS = Object.freeze({ long: ["Median score", "Net premium", "Premium against the score", "Dealers short gamma"], watch: ["Bullish", "Bearish", "Median day", "Reports ahead"] });
  function silent() {
    const wait = LEAD.some((k) => D[k] === undefined) || !listed(), bad = !wait && LEAD.some((k) => M.unread(D[k]));
    const text = wait ? "Every scored name" : bad ? "The boards could not be read." : "The boards publish after the next close.";
    $("bdHeroT").textContent = text;
    if (!wait) $("bdStatus").textContent = text;
    stand();
    drawn = "";
    stage(plotHost, (el, W, H) => {
      const svg = svgIn(el, W, H, ""), mid = Math.round((H - 17) / 2) + 0.5, X = (v) => 14 + (v + 90) / 180 * (W - 28);
      for (let v = -80; v <= 80; v += W < 560 ? 40 : 20) { const px = Math.round(X(v)) + 0.5; s("path", { class: "lx-hair", d: `M${px} 6V${H - 17}` }, svg); s("text", { class: "lx-tx-3", x: px, y: H - 4, "text-anchor": "middle", text: v === 0 ? "0" : F.signed(v) }, svg); }
      s("path", { class: "lx-rule-l", d: `M14 ${mid}H${W - 14}` }, svg);
    });
    factHost.replaceChildren(...(LABELS[S.view] || LABELS.long).map((k) => h("span", { class: "bd-fact" }, h("span", { class: "bd-fact-k" }, k), h("span", { class: "bd-fact-v" }, "\u2060"))));
    tools.replaceChildren(...(bad ? [h("button", { type: "button", class: "lx-btn", onclick: () => { for (const k of Object.keys(FEEDS)) { D[k] = undefined; take(k); } silent(); } }, "Try again")] : []));
    search = null;
    if (segHost) { segHost.remove(); segHost.dataset.k = ""; }
    bodyHost.dataset.state = wait ? "wait" : "none";
    reserve();
    bodyHost.replaceChildren();
  }

  let quiet = null, hush = 0;
  D.running = (t, day) => {
    const n = UI.rt && typeof UI.rt.netFlow === "function" ? UI.rt.netFlow(t) : null, f = n && n.fresh, end = f ? Date.parse(f.staleAt) : NaN, on = n ? F.etDay(n.at) : null;
    if (!f || (f.state !== "live" && f.state !== "fresh") || !(Date.now() < end) || num(n.net) === null || !on || !day || on <= day) return null;
    quiet = quiet === null ? end : Math.min(quiet, end);
    return Math.round(n.net);
  };
  const again = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const streams = () => Boolean(UI.rt && UI.rt.feeds("px"));
  const covered = () => { const own = streams() ? UI.rt.strips() : null; return Boolean(own && model && !model.scored.some((r) => !own.rows[r.t])); };

  const fills = () => Boolean(model && listed() && (late || LEAD.every((k) => D[k] !== undefined)) && (model.scored.length || (S.view === "watch" && M.ok(D.strips))));
  function paint() {
    raf = 0;
    quiet = null;
    D.strips = M.prices(streams() ? UI.rt.strips() : null, D.stored);
    if (D.strips && D.stored && D.stored.__ff) { const next = D.stored.__ff.nextAt(); if (next !== null) quiet = next; }
    model = M.collect(D);
    clearTimeout(hush);
    if (quiet !== null) hush = setTimeout(again, Math.max(250, quiet - Date.now() + 50));
    if (!fills()) { rest(); return; }
    buildTools();
    meta();
    tally("long", model.pool.long);
    tally("short", model.pool.short);
    paintAll();
    const b = M.ok(D[S.view === "short" ? "short" : "long"]) || M.ok(D.track);
    if (b) UI.freshness({ sessionDate: b.sessionDate, generatedAt: b.generatedAt, updatedAt: b.__updatedAt, source: "board" });
    if (model.liveAt) UI.freshness({ readAt: model.liveAt, live: true, source: "strips" });
    $("bdStatus").textContent = S.said;
  }

  const tabs = [...document.querySelectorAll("#bdTabs [role=tab]")];
  function show(view, push) {
    if (!(view in M.VIEWS)) return;
    const was = S.view;
    S.view = view;
    S.range = null;
    root.dataset.view = document.body.dataset.flowsPage = view;
    for (const t of tabs) { const on = t.dataset.view === view; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; if (on) { document.title = t.dataset.title; $("bdPanel").setAttribute("aria-labelledby", t.id); if (push) history.pushState({ board: view }, "", t.getAttribute("href")); } }
    for (const a of document.querySelectorAll('nav a[href^="/flows/"]')) { const path = a.getAttribute("href"); if (/^\/flows\/(?:long|short|watch)\/$/.test(path) && a.getAttribute("role") !== "tab") { if (path === "/flows/" + view + "/") a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); } }
    shut();
    if (view === "watch") { member(); mineReads(); }
    if (was !== view) { bodyHost.scrollTop = 0; scrollTo(0, 0); }
    if (model) paint();
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); if (t.dataset.view !== S.view) show(t.dataset.view, true); });
    t.addEventListener("keydown", (e) => {
      const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
      if (to === null) return;
      e.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      next.focus();
      show(next.dataset.view, true);
    });
  });
  addEventListener("popstate", () => { const m = /\/flows\/(long|short|watch)\//.exec(location.pathname); if (m) show(m[1]); });
  PHONE.addEventListener("change", () => { shut(); if (model) paintAll(); });

  function mineReads(again) { S.seen = Date.now(); UI.defer("bd-mine", { when: "now", label: "Your names" }); for (const key of Object.keys(OWN)) if (again || D[key] === undefined) take(key); }
  document.addEventListener("bd:hold", (e) => e.detail(S.view === "watch" ? { names: S.names || [], ready: S.ready, told: listed(), model, data: D } : null));
  if (location.search) history.replaceState(history.state, "", location.pathname + location.hash);
  silent();
  for (const key of Object.keys(FEEDS)) take(key);
  if (S.view === "watch") { member(); mineReads(); }
  stand();
  bodyHost.addEventListener("scroll", edge, { passive: true });

  if (typeof UI.heartbeat === "function") {
    UI.heartbeat({ keys: ["strips"], nightly: ["board"], page: S.view, onChange(changed) {
      const keys = Array.isArray(changed) ? changed.map(String) : [];
      if (keys.includes("live:strips") && !covered()) take("stored");
      if (S.view === "watch" && Date.now() - S.seen > 3e5) mineReads(true);
      if (keys.includes("board")) for (const k of Object.keys(FEEDS)) take(k);
    } });
  }
  const rail = UI.rt && UI.rt.connect({ topics: ["px", "nf"] });
  if (rail) {
    let due = 0, watch = 0;
    const listen = () => { clearTimeout(watch); watch = setTimeout(() => { if (streams()) { listen(); return; } take("stored"); again(); }, 21000); };
    rail.on("px", () => { listen(); again(); });
    rail.on("nf", () => { if (!due) due = setTimeout(() => { due = 0; again(); }, 1000); });
  }
})();
