(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable, M = UI && UI.boardsModel;
  if (!L || !T || !M || UI.boardMine) return;
  const { h, s, F, DASH } = UI;
  const { smooth, runs, halo, toneOf, hue, hot, f1, clamp } = L;
  const { num, usdS, times } = M;
  const SESSION = 390, MOST = 16, HOUR = 60;

  const eastern = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" });
  const openOf = (day) => (M.isDay(day) ? F.axis(day + (Number(eastern.format(new Date(day + "T14:30:00Z"))) === 10 ? "T13:30:00Z" : "T14:30:00Z"), day) : null);

  function paths(series, strips) {
    const own = M.ok(series), live = M.ok(strips), day = own && M.isDay(own.session) ? own.session : null, open = openOf(day);
    if (!own || open === null || !Array.isArray(own.t) || !own.cols || !own.base) return { day: null, mins: [], open: 0, at: () => null };
    const f = live && Array.isArray(live.fields) ? live.fields : [], same = Boolean(live && live.session === day), scale = own.scale || {}, mins = own.t.map((x) => F.axis(x, day));
    const cell = (t, k) => { const r = same && live.rows ? live.rows[t] : null, i = f.indexOf(k); return Array.isArray(r) && i >= 0 ? num(r[i]) : null; };
    const held = new Map();
    const at = (t) => {
      if (held.has(t)) return held.get(t);
      const px = own.cols.px && own.cols.px[t], net = own.cols.net && own.cols.net[t], base = num(own.base[t]), prev = cell(t, "prev"), iv = cell(t, "iv30p"), im = iv !== null && iv > 0 ? iv / Math.sqrt(252) : null;
      let out = null;
      if (Array.isArray(px) && base !== null && prev !== null && prev > 0) {
        const price = px.map((v) => (num(v) === null ? null : base + v * (scale.px || 0.01))), move = price.map((v) => (v === null ? null : v / prev - 1));
        out = { t, prev, im, price, move, z: move.map((v) => (v === null || im === null ? null : v / im)), net: Array.isArray(net) ? net.map((v) => (num(v) === null ? null : v * (scale.net || 1000))) : [] };
      }
      held.set(t, out);
      return out;
    };
    return { day, mins, open, at };
  }

  function flags(feed, day) {
    const own = M.ok(feed), by = new Map();
    if (!own || !Array.isArray(own.rows) || (own.session || own.sessionDate) !== day) return by;
    for (const r of own.rows) {
      if (!r || typeof r.t !== "string" || !(num(r.prem) > 0)) continue;
      const q = by.get(r.t) || { n: 0, total: 0, top: null };
      q.n += 1;
      q.total += r.prem;
      if (!q.top || r.prem > q.top.prem) q.top = r;
      by.set(r.t, q);
    }
    return by;
  }

  function since(body) {
    const by = new Map();
    if (!body || !Array.isArray(body.groups) || body.state !== "some") return by;
    for (const g of body.groups) for (const l of (g && !g.error && Array.isArray(g.lines) ? g.lines : [])) {
      if (!l || typeof l.t !== "string" || typeof l.rest !== "string" || !l.rest) continue;
      if (!by.has(l.t)) by.set(l.t, {});
      const own = by.get(l.t), k = g.id === "soon" ? "entering" : g.id;
      if (!own[k]) own[k] = l.rest;
    }
    return by;
  }

  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  function changed(r, x = {}) {
    const out = [], say = (id, text, tone) => out.push({ id, text, tone: tone || null }), v = x.visit || {}, now = r.s === null ? null : Math.round(r.s), was = num(r.prev) === null ? null : Math.round(r.prev), scored = x.scored ? " " + x.scored : "", traded = x.traded ? " " + x.traded : "";
    if (v.board) say("side", cap(v.board), toneOf(r.s));
    else if (now !== null && r.crossed) say("side", was === null ? "New to the boards" + scored + ", " + F.signed(now) : "Turned " + (r.side > 0 ? "bullish" : "bearish") + scored + ", " + F.signed(was) + " to " + F.signed(now), toneOf(r.s));
    else if (now !== null && was !== null && Math.abs(now - was) >= 10) say("score", "Score " + (now > was ? "up " : "down ") + Math.abs(now - was) + " to " + F.signed(now) + scored, toneOf(now - was));
    if (r.z !== null && r.z !== undefined && Math.abs(r.z) >= 1) say("move", "Moved " + F.px(Math.abs(r.z), 1) + " of its implied day", toneOf(r.z));
    else if (v.moves) say("move", cap(v.moves.replace(/\s*\u00b7\s*/g, ", ")));
    if (x.flag) {
      const q = x.flag, top = q.top;
      say("flag", (q.n === 1 ? "One flagged window" : q.n + " flagged windows") + traded + ", " + F.money(q.total));
      if (num(top.k) !== null && (top.cp === "C" || top.cp === "P")) say("top", "Largest " + F.money(top.prem) + " in " + F.px(top.k, 2).replace(/\.00$/, "") + (top.cp === "C" ? " calls" : " puts") + (top.spanStart ? " at " + F.time(top.spanStart) : ""));
    }
    if (r.today !== null && r.net !== null && Math.sign(r.today) === -Math.sign(r.net) && Math.min(Math.abs(r.today), Math.abs(r.net)) >= 1e6) say("net", "Net premium " + usdS(r.today) + " after " + usdS(r.net), toneOf(r.today));
    if (v.entering) say("report", cap(v.entering.replace(/\s*\u00b7.*$/, "")));
    else if (x.ahead !== null && x.ahead !== undefined && x.ahead >= 0 && x.ahead <= 5) say("report", (x.ahead === 0 ? "Reports today" : "Reports in " + times(x.ahead, "session")) + (r.report ? ", " + F.day(r.report) : ""));
    if (r.flip !== null && Math.abs(r.flip) <= 0.01) say("flip", F.pct(Math.abs(r.flip), 1) + (r.flip > 0 ? " below" : " above") + " the dealers' flip");
    if (!out.length) say("none", now !== null ? (was === null ? "Score " + F.signed(now) : "Steady at " + F.signed(now)) : num(r.z) === null ? "Not scored tonight" : "Moved " + F.px(Math.abs(r.z), 1) + " of its implied day");
    return out;
  }

  const pure = Object.freeze({ paths, flags, since, changed, openOf, MOST });

  function create(o) {
    let P = paths(null, null), top = 1.25, big = 1, count = 0, look = null, lines = null, foot = null;
    const phone = () => o.phone();
    const X = (w) => (m) => 1 + clamp((m - P.open) / SESSION, 0, 1) * (w - 9);
    const bend = (v) => Math.sign(v) * Math.sqrt(Math.min(1, Math.abs(v)));

    function picture(svg, w, H, values, y, tone, first) {
      const x = X(w), mid = Math.round(H / 2) + 0.5, by = { up: ["", "", ""], down: ["", "", ""] };
      for (let m = Math.ceil((P.open + 1) / HOUR) * HOUR; m < P.open + SESSION; m += HOUR) s("path", { class: "lx-hair", d: `M${Math.round(x(m)) + 0.5} 0V${H}` }, svg);
      s("path", { class: "lx-rule-l", d: `M0 ${mid}H${w}` }, svg);
      if (first) first(svg);
      const pts = [];
      values.forEach((v, i) => {
        if (i && P.mins[i] - P.mins[i - 1] > 32) pts.push(null);
        if (v === null || P.mins[i] === null) { pts.push(null); return; }
        const px = x(P.mins[i]), py = y(v), k = Math.min(1, Math.abs(py - mid) / (H / 2));
        pts.push([px, py]);
        if (v) by[v > 0 ? "up" : "down"][k > 0.55 ? 2 : k > 0.22 ? 1 : 0] += `M${Math.round(px) + 0.5} ${mid}V${f1(py)}`;
      });
      for (const side of ["up", "down"]) by[side].forEach((d, i) => { if (d) s("path", { d, stroke: hue(side), "stroke-width": 1, "stroke-opacity": [0.3, 0.5, 0.8][i], fill: "none" }, svg); });
      const parts = runs(pts).filter((q) => q.length), d = parts.filter((q) => q.length > 1).map(smooth).join(""), end = parts.length ? parts[parts.length - 1][parts[parts.length - 1].length - 1] : null;
      if (d) { halo(svg, d, { tone: "white", w: 1.2, k: 0.3 }); s("path", { d, fill: "none", stroke: hot("white"), "stroke-width": 1.2, "stroke-linejoin": "round" }, svg); }
      if (end) { s("circle", { class: "lx-halo", cx: f1(end[0]), cy: f1(end[1]), r: 5, fill: hue(tone), "fill-opacity": 0.24 }, svg); s("circle", { cx: f1(end[0]), cy: f1(end[1]), r: 2.1, fill: hot(tone) }, svg); }
    }

    function price(n, w, H, r) {
      const own = P.at(r.t), key = [w, H, r.t, top, own ? own.z.map((v) => (v === null ? "" : Math.round(v * 1e3))).join() : "none"].join("|");
      T.why(n, own && own.im !== null ? null : own ? "No implied volatility to scale this path" : "No price path for this name today");
      T.box(n, w, H, key, (svg) => {
        const mid = Math.round(H / 2) + 0.5, half = H / 2 - 6, y = (v) => mid - clamp(v / top, -1, 1) * half;
        if (!own || own.im === null) { s("path", { class: "lx-hair", d: `M0 ${mid}H${w}` }, svg); s("text", { class: "lx-tx-3", x: 0, y: f1(mid - 6), text: DASH }, svg); return; }
        const last = own.z.filter((v) => v !== null).pop();
        picture(svg, w, H, own.z, y, toneOf(last), () => {
          for (const g of [1, -1]) s("path", { class: "lx-ref", d: `M0 ${Math.round(y(g)) + 0.5}H${w}` }, svg);
        });
      });
    }

    const net = (n, r, c) => {
      const own = P.at(r.t), list = own ? own.net.filter((v) => v !== null) : [], v = list.length ? list[list.length - 1] : null, room = 62, w = Math.max(0, c.w - room);
      if (!n.lxS) { n.lxS = h("span", { class: "lx-tv" }); n.append(n.lxS); n.classList.add("is-pair"); }
      T.put(n.lxS, v === null ? null : F.money(v, true), toneOf(v));
      T.why(n, v === null ? "No premium path for this name today" : null);
      T.box(n, w, c.h, [w, c.h, r.t, big, own ? own.net.join() : ""].join("|"), (svg) => {
        const mid = Math.round(c.h / 2) + 0.5, half = c.h / 2 - 6;
        if (v === null) { s("path", { class: "lx-hair", d: `M0 ${mid}H${w}` }, svg); return; }
        picture(svg, w, c.h, own.net, (q) => mid - bend(q / big) * half, toneOf(v));
      });
    };

    const stack = (n, a, b, tone, whyNot) => {
      if (!n.bdA) { n.bdA = h("b"); n.bdB = h("i"); n.classList.add("bd-two"); n.append(n.bdA, n.bdB); }
      T.put(n.bdA, a, tone[0]);
      n.bdB.hidden = b === null;
      if (b !== null) T.put(n.bdB, b, tone[1]);
      T.why(n, whyNot || null);
    };
    const quote = (n, r) => stack(n, r.px === null ? null : F.px(r.px, 2), r.chg === null ? null : F.pct(r.chg, 2, true), ["flat", toneOf(r.chg)], r.px === null ? "No price for this name" : null);
    const score = (n, r) => stack(n, r.s === null ? null : F.signed(Math.round(r.s)), r.s === null ? null : r.prev === null ? "new" : "was " + F.signed(Math.round(r.prev)), [toneOf(r.s), "flat"], r.s === null ? "Not scored tonight" : null);

    function news(n, r, c, most) {
      const list = o.lines(r).slice(0, most), key = list.map((q) => q.text).join("|");
      if (n.bdK === key) return;
      n.bdK = key;
      n.replaceChildren(...list.map((q, i) => h("span", { class: "bd-ch", "data-lead": i || q.id === "none" ? null : "1", "data-tone": i || !q.tone || q.tone === "flat" ? null : q.tone }, q.text)));
      n.title = o.lines(r).map((q) => q.text).join(". ") + ".";
    }

    const NAME = T.cell.name({ size: 24 });
    function small(n, r, c) {
      const go = n.querySelector(".lx-go");
      if (n.bdT !== r.t) {
        n.bdT = r.t;
        const names = h("span", { class: "bd-ph-n" }), quoteAt = h("span", { class: "bd-ph-q" }), pathAt = h("span", { class: "bd-ph-p" }), scoreAt = h("span", { class: "bd-ph-s" }), histAt = h("span", { class: "bd-ph-h" }), saysAt = h("span", { class: "bd-ph-w" });
        n.replaceChildren(go, names, quoteAt, pathAt, h("span", { class: "bd-ph-e" }, scoreAt, histAt), saysAt);
        n.bdP = { names, quoteAt, pathAt, scoreAt, histAt, saysAt };
      }
      const q = n.bdP, w = Math.max(80, c.w - 104);
      NAME.f(q.names, r, c);
      if (!q.quoteAt.childElementCount) q.quoteAt.append(h("b"), h("i"));
      T.put(q.quoteAt.firstChild, r.px === null ? null : F.px(r.px, 2));
      T.put(q.quoteAt.lastChild, r.chg === null ? "\u2060" : F.pct(r.chg, 2, true), toneOf(r.chg));
      price(q.pathAt, w, 54, r);
      if (!q.scoreAt.childElementCount) q.scoreAt.append(h("i", null, "Score "), h("b"));
      T.put(q.scoreAt.lastChild, r.s === null ? null : F.signed(Math.round(r.s)), toneOf(r.s));
      o.paint.history(q.histAt, r, { w: 88, h: 34 });
      news(q.saysAt, r, c, 2);
    }

    const columns = (w) => {
      const wide = w >= 1900, today = o.today(P.day), said = "Price " + (today ? "today" : P.day ? "on " + M.weekday(P.day) : "that day") + "; dotted, one implied day";
      if (w < 620) return [{ k: "t", t: said, l: true, lead: true, min: 200, w: "minmax(0, 1fr)", f: small }];
      return [
        { ...T.cell.name({ min: wide ? 190 : 150, size: 28 }), w: wide ? "220px" : w < 1100 ? "128px" : "176px", min: w < 1100 ? 128 : 150 },
        { k: "px", t: "Last", min: 66, w: "66px", p: 0, by: (r) => r.chg, said: "Sorts by the day's change", f: quote },
        { k: "z", t: said, l: true, min: 220, w: "minmax(220px, 1.7fr)", p: 0, by: (r) => (r.z === null ? null : Math.abs(r.z)), said: "Each path on the same scale: 1 is the move options implied for one day", f: (n, r, c) => price(n, c.w, c.h, r) },
        { k: "td", t: "Net premium " + (today ? "today" : "that day"), l: true, min: 150, w: "minmax(150px, 0.9fr)", p: 3, by: (r) => { const own = P.at(r.t), list = own ? own.net.filter((v) => v !== null) : []; return list.length ? list[list.length - 1] : null; }, said: "Calls less puts, summed since the open, on one square-root scale", f: net },
        { k: "s", t: "Score", min: 56, w: "56px", p: 1, by: (r) => r.s, f: score },
        { k: "hs", t: "42 sessions", l: true, min: 88, w: wide ? "168px" : "88px", p: 2, said: "The score at each of the last 42 sessions", f: o.paint.history },
        { k: "fm", t: "F P D O V", l: true, min: 66, w: "66px", p: 5, said: "Flow, positioning, path, quality, volatility", f: o.paint.family },
        wide ? { k: "g", t: "To flip", min: 84, w: "84px", p: 6, said: "Dealer gamma, and how far price is from where their book turns", by: (r) => r.flip, f: o.paint.gamma } : null,
        wide ? T.cell.share((r) => ({ v: r.ivr === null ? r.ivp : r.ivr, text: r.ivr === null && r.ivp === null ? undefined : String(Math.round((r.ivr === null ? r.ivp : r.ivr) * 100)), why: "No year of implied volatility" }), { k: "iv", t: "IV rank", l: true, min: 100, w: "100px", room: 28, p: 7 }) : null,
        { k: "wh", t: o.head(), l: true, min: 226, w: "minmax(226px, 1.05fr)", p: 0, f: (n, r, c) => news(n, r, c, clamp(Math.floor((c.h - 8) / 18), 1, 4)) },
      ];
    };

    const room = (n) => { const left = o.host.clientHeight - 54 - 104 * n; return !phone() && n > 0 && left >= 240 ? Math.min(460, left - 4) : 0; };
    const grid = T.table(o.host, {
      label: "Your names", key: (r) => r.t, href: (r) => o.href(r.t), scroll: true, sorts: true, sort: "z", fill: { 0: 52, get 1() { return room(count) ? 104 : 200; } }, spare: 28, cols: columns,
      said: (r) => [r.t, r.s === null ? "not scored" : "score " + F.signed(Math.round(r.s)), r.chg === null ? null : F.pct(r.chg, 2, true) + " today"].concat(o.lines(r).slice(0, 2).map((q) => q.text)).filter(Boolean).join(", ") + ". Open its page.",
      on: o.on, peek: o.peek, pick: o.pick, mark: o.mark, fit: () => axis(),
    });
    grid.root.classList.add("bd-strips");

    const colAt = (k) => grid.root.querySelector('.lx-th > [data-k="' + k + '"]');
    function axis() {
      const cell = colAt("z"), rows = grid.root.querySelector(".lx-tb");
      if (phone() || !cell || !P.day || !rows.childElementCount) { if (foot) foot.remove(); foot = null; return; }
      const w = cell.clientWidth, second = colAt("td"), key = [w, cell.offsetLeft, second ? second.offsetLeft + ":" + second.clientWidth : "", P.day, P.open].join("|");
      if (!foot) foot = h("div", { class: "bd-ax", "aria-hidden": "true" });
      if (foot.parentElement !== grid.root) grid.root.append(foot);
      if (foot.dataset.k === key) return;
      foot.dataset.k = key;
      const mark = (own, room, step) => { const x = X(own.clientWidth - room), out = []; for (let m = Math.ceil((P.open + 1) / HOUR) * HOUR; m < P.open + SESSION; m += HOUR * step) out.push(h("span", { style: "left:" + f1(own.offsetLeft + x(m)) + "px" }, F.tick ? F.tick(m) : String(Math.floor(m / 60) % 24).padStart(2, "0") + ":00")); return out; };
      foot.replaceChildren(...mark(cell, 0, w > 380 ? 1 : 2), ...(second && second.clientWidth > 210 ? mark(second, 62, 2) : []));
    }

    function hold(at) {
      if (!lines) { lines = [h("i", { class: "bd-x", "aria-hidden": "true" }), h("i", { class: "bd-x", "aria-hidden": "true" })]; }
      if (!at) { for (const n of lines) n.remove(); if (look) o.read(null); look = null; return; }
      const tb = grid.root.querySelector(".lx-tb"), m = P.mins[at.i];
      [["z", 0], ["td", 62]].forEach(([k, room], j) => {
        const cell = colAt(k);
        if (!cell || m === null) { lines[j].remove(); return; }
        if (lines[j].parentElement !== grid.root) grid.root.append(lines[j]);
        lines[j].style.cssText = "left:" + f1(cell.offsetLeft + X(cell.clientWidth - room)(m)) + "px;top:" + tb.offsetTop + "px;height:" + tb.offsetHeight + "px";
      });
      const own = P.at(at.t), v = own ? { px: own.price[at.i], chg: own.move[at.i], z: own.z[at.i], net: num(own.net[at.i]) } : null;
      look = at;
      if (!v || v.px === null) { o.read([o.pair("", at.t), o.pair("", F.tick ? F.tick(m) + " TRT" : "")]); return; }
      o.read([o.pair("", F.time(o.at(at.i))), o.pair("", at.t), o.pair("price", F.px(v.px, 2)), o.pair("day", F.pct(v.chg, 2, true), toneOf(v.chg)), v.z === null ? null : o.pair("implied days", (v.z < 0 ? "\u2212" : "+") + F.px(Math.abs(v.z), 2)), v.net === null ? null : o.pair("net premium", usdS(v.net), toneOf(v.net))]);
      if (at.aloud) UI.announce(at.t + " at " + F.time(o.at(at.i)) + ", " + F.px(v.px, 2) + ", " + F.pct(v.chg, 2, true));
    }

    const nearest = (m) => { let best = -1, d = 1e9; P.mins.forEach((q, i) => { if (q !== null && Math.abs(q - m) < d) { d = Math.abs(q - m); best = i; } }); return best; };
    grid.root.addEventListener("pointermove", (e) => {
      if (phone() || e.pointerType === "touch") return;
      const row = e.target instanceof Element ? e.target.closest(".lx-tb > .lx-tr") : null, tk = row && row.querySelector(".lx-tk");
      if (!tk) { hold(null); return; }
      for (const [k, room] of [["z", 0], ["td", 62]]) {
        const cell = colAt(k), b = cell && cell.getBoundingClientRect();
        if (!b || e.clientX < b.left || e.clientX > b.right - room) continue;
        const i = nearest(P.open + (e.clientX - b.left - 1) / (b.width - room - 9) * SESSION);
        if (i >= 0) { hold({ t: tk.textContent, i }); return; }
      }
      hold(null);
    });
    grid.root.addEventListener("pointerleave", () => hold(null));
    grid.root.addEventListener("focusout", () => hold(null));
    grid.root.addEventListener("keydown", (e) => {
      const go = e.target instanceof Element ? e.target.closest(".lx-go") : null;
      if (!go || (e.key !== "ArrowLeft" && e.key !== "ArrowRight") || !P.mins.length) return;
      e.preventDefault();
      const t = go.closest(".lx-tr").querySelector(".lx-tk").textContent, last = P.mins.length - 1, from = look && look.t === t ? look.i : e.key === "ArrowLeft" ? last + 1 : -1;
      hold({ t, i: clamp(from + (e.key === "ArrowLeft" ? -1 : 1), 0, last), aloud: true });
    });

    return Object.freeze({
      grid, room: () => room(count), foot: () => grid.root.offsetTop + grid.root.offsetHeight,
      set(rows, next) {
        P = next;
        const own = rows.map((r) => P.at(r.t)).filter(Boolean), zs = own.flatMap((q) => q.z).filter((v) => v !== null).map(Math.abs), ns = own.flatMap((q) => q.net).filter((v) => v !== null).map(Math.abs);
        top = Math.max(1.25, ...zs.map((v) => Math.ceil(v * 4 + 0.2) / 4));
        big = Math.max(1, ...ns);
        count = rows.length;
        grid.set(phone() ? T.sortRows(rows, (r) => (r.z === null ? null : Math.abs(r.z)), "desc") : rows);
        axis();
      },
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { boardMine: Object.freeze({ create, ...pure }) }));
})();
