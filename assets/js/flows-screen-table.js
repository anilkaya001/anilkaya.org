(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI, { f3 } = UI.lux;
  const CONTEXT = ["iv30", "ivp", "vrp", "tilt", "chg", "mcap", "ed", "gexAdv", "zd", "si", "spr", "ovr", "rvol", "rv20", "skew", "dIv1w", "ts", "im30", "erq", "rsi", "secDiv", "insd", "oi"];
  const WIDE = { who: 164, name: 92, nm: 168, some: 96, sec: 84, live: 126, m: 74 }, SPAN = { pts: 66, tpts: 62, bp: 62, cash: 66, usd: 64, count: 58 };
  const EXPLAIN = "Its line is the place among all names.";
  const OVER = 5, PAD = 22, NEAR = Object.freeze({ head: 40, lead: 128, least: 3 });

  K.parts.table = (ctx) => {
    const table = ctx.$("scT"), head = ctx.$("scHead"), body = ctx.$("scRows"), bar = head.parentElement;
    const pool = [], marks = new Map(), also = [], alsoHead = h("tr"), alsoRows = h("tbody"), alsoT = h("table", { class: "sc-t" }, h("thead", { class: "visually-hidden" }, alsoHead), alsoRows);
    const near = h("section", { class: "sc-near", "aria-labelledby": "scNearT", hidden: "" }, h("h2", { class: "sc-gt", id: "scNearT" }, document.createTextNode(""), h("small")), alsoT), main = table.parentElement, both = [table, alsoT];
    let cols = [], sig = "", rows = new Uint16Array(0), tall = 28, version = 0, still = 0, wide = 0, high = 0, seen = 0, tail = -1, phone = false;

    const markOf = (t) => {
      let m = marks.get(t);
      if (!m) { m = UI.asset ? UI.asset.mark(t, { size: phone ? 30 : 20 }) : h("span"); marks.set(t, m); }
      return m;
    };
    const dress = (k, v) => { for (const t of both) t.style.setProperty(k, v); };
    for (const t of both) t.toggleAttribute("data-bare", !UI.asset);
    const unnamed = () => !UI.asset || ["pending", "unavailable"].includes(UI.asset.status());

    const titleOf = (k) => (k === "chg" ? "Day, " + ctx.day() : k === "px" && ctx.onLive() ? "Last" : K.measureOf(k).head);
    const spanOf = (k, roomy) => Math.max(roomy ? WIDE.m : 0, SPAN[K.measureOf(k).kind] || 56, Math.ceil(titleOf(k).length * 5.5) + 10 + (ctx.state.sort.some((x) => x.k === k) ? 12 : 0));

    function choose() {
      const play = ctx.inPlay(), W = wide, live = ctx.liveCount() > 0;
      if (phone) {
        const own = (k) => K.measureOf(k) && k !== "chg" && K.columnOf(ctx.S, k).open, asked = ctx.state.sort[0].k === "mcap" ? ctx.filters().map((f) => f.k).filter(Boolean) : [], lead = [...asked, ctx.state.sort[0].k, ...play].find(own) || "mcap";
        const day = spanOf("chg", false) + 6, spare = Math.max(0, Math.floor((W - PAD - WIDE.who - 88 - day) / WIDE.m)), rest = [...new Set([...play, ...CONTEXT])].filter((k) => k !== lead && own(k)).slice(0, spare);
        return [{ id: "name", w: 0, grow: true }, { id: "m", k: lead, w: 88, play: true }, ...rest.map((k) => ({ id: "m", k, w: WIDE.m, play: play.includes(k) })), { id: "m", k: "chg", w: day }];
      }
      const [lead] = ctx.state.sort, idle = ctx.state.sort.length === 1 && lead.k === "mcap" && lead.d === -1 && !ctx.state.pins.includes("mcap") && !ctx.filters().some((f) => f.k === "mcap");
      const own = idle ? play.filter((k) => k !== "mcap") : play, rest = CONTEXT.filter((k) => !own.includes(k) && K.columnOf(ctx.S, k).open), first = rest.slice(0, 6), known = !unnamed();
      const sum = (list, roomy) => list.reduce((at, k) => at + spanOf(k, roomy), 0), bare = W - PAD - WIDE.name;
      const m = bare - sum([...own, ...first], true) >= (known ? WIDE.nm : 0), kept = new Set(), tail = [], wideOf = spanOf;
      let left = bare - sum(own, m);
      for (const k of new Set([lead.k, "chg", ...first])) { if (!first.includes(k)) continue; if (left - wideOf(k, m) < (known ? WIDE.some : 0)) break; kept.add(k); left -= wideOf(k, m); }
      tail.push(...first.filter((k) => kept.has(k)));
      const some = known && left >= WIDE.some, list = [{ id: "name", w: WIDE.name, grow: !some }];
      if (some) { const w = Math.min(WIDE.nm, left); list.push({ id: "nm", w, grow: true }); left -= w; }
      if (tail.length === first.length) {
        if (live && left > WIDE.live) { tail.push("live"); left -= WIDE.live; }
        if (left > WIDE.sec + 40 && !ctx.oneSector()) { list.push({ id: "sec", w: WIDE.sec }); left -= WIDE.sec; }
        for (const k of rest.slice(6)) { if (left - (W > 1000 ? 80 : 0) < wideOf(k, m)) break; tail.push(k); left -= wideOf(k, m); }
      }
      for (const k of own) list.push({ id: "m", k, w: wideOf(k, m), play: true });
      for (const k of tail) list.push(k === "live" ? { id: "live", w: WIDE.live } : { id: "m", k, w: wideOf(k, m) });
      return list;
    }

    const arrow = (d) => { const a = UI.s("svg", { class: "sc-arr", viewBox: "0 0 8 8", "aria-hidden": "true" }); a.append(UI.s("path", { d: d < 0 ? "M1 2.5h6L4 6.5z" : "M1 5.5h6L4 1.5z" })); return a; };

    function heading(c) {
      const { sort } = ctx.state, key = c.id === "m" ? c.k : c.id === "name" ? "t" : c.id, at = sort.findIndex((x) => x.k === key), on = at >= 0 ? sort[at] : null;
      const m = c.id === "m" ? K.measureOf(c.k) : null;
      const label = m ? titleOf(c.k) : c.id === "name" ? "Name" : c.id === "nm" ? "Company" : "Sector";
      const th = h("th", { role: "columnheader", scope: "col", class: "c-" + (m ? "m" : c.id), "data-play": c.play ? "" : null, "aria-sort": on && at === 0 ? (on.d < 0 ? "descending" : "ascending") : null });
      if (c.id === "live") {
        const { now, said, text } = ctx.liveSaid();
        th.append(h("span", { class: "sc-hb", title: text }, h("span", null, (now ? "Live, " : "Close, ") + said)));
        return th;
      }
      const b = h("button", { type: "button", class: "sc-hb", tabindex: "-1", "data-k": key, title: m ? `${m.label}, ${m.sub}. ${ctx.about(m)}${c.play ? " " + EXPLAIN : ""}` : null }, h("span", null, label), on ? arrow(on.d) : null, on && sort.length > 1 ? h("sup", null, String(at + 1)) : null);
      b.addEventListener("click", (e) => ctx.sortBy(key, e.shiftKey));
      th.append(b);
      if (m && ctx.state.pins.includes(c.k)) {
        const off = h("button", { type: "button", class: "sc-off", tabindex: "-1", "aria-label": `Remove the ${m.label} column`, title: "Remove the column" }, UI.glyph("x"));
        off.addEventListener("click", () => ctx.unpin(c.k));
        th.append(off);
      }
      return th;
    }

    function layout() {
      cols = choose();
      const next = cols.map((c) => c.id + (c.k || "") + (c.play ? "!" : "")).join() + JSON.stringify(ctx.state.sort) + ctx.state.pins + phone + ctx.liveSaid().said + ctx.day();
      if (next === sig) return;
      sig = next;
      version++;
      for (const t of both) t.toggleAttribute("data-two", cols.some((c) => c.id === "live"));
      const had = document.activeElement && head.contains(document.activeElement) ? document.activeElement.dataset.k : null;
      dress("--cols", cols.map((c) => (c.grow ? `minmax(${c.w}px,1fr)` : c.w + "px")).join(" "));
      dress("--min", (phone ? 0 : cols.reduce((a, c) => a + c.w, PAD)) + "px");
      head.replaceChildren(...cols.map(heading));
      const stops = [...head.querySelectorAll(".sc-hb[data-k]")], first = stops.find((b) => b.dataset.k === had) || stops[0];
      if (first) { first.tabIndex = 0; if (had) first.focus({ preventScroll: true }); }
      table.setAttribute("aria-colcount", String(cols.length));
      alsoHead.replaceChildren(...cols.map((c) => h("th", { scope: "col" }, c.id === "m" ? titleOf(c.k) : { name: "Name", nm: "Company", sec: "Sector", live: "Later price" }[c.id])));
      for (const tr of pool) { tr.replaceChildren(...cols.map(cell)); tr._v = -1; tr._stop = false; }
      for (const tr of also) { tr.replaceChildren(...cols.map(plain)); tr._v = -1; tr._i = -1; }
    }

    const text = () => document.createTextNode("");
    const cell = (c) => {
      const td = h("td", { role: "gridcell", class: "c-" + c.id, "data-k": c.k || null, "data-play": c.play ? "" : null, "data-book": c.k && K.measureOf(c.k).tone === "ls" ? "" : null });
      td._x = text();
      if (c.id === "name") {
        td.append(h("span", { class: "sc-mk" }), h("a", { class: "sc-tk", tabindex: "-1", href: "#" }, td._x));
        if (phone) td.append(h("span", { class: "sc-co" }, td._y = text()));
      } else if (c.id === "live") td.append(h("span", null, td._x), h("em", { "data-tone": "up" }, td._y = text()), h("em", { "data-tone": "down" }, td._z = text()), h("i", null, td._n = text()));
      else td.append(td._x);
      td._p = td._tone = "";
      return td;
    };
    const plain = (c) => { const td = cell(c); td.removeAttribute("role"); return td; };
    const put = (node, said) => { if (node.data !== said) node.data = said; };

    function fill(tr, i) {
      const { S } = ctx, t = S.t[i];
      tr._i = i;
      tr._v = version;
      for (let q = 0; q < cols.length; q++) {
        const c = cols[q], td = tr.children[q];
        if (td._tip) { td._tip = false; td.removeAttribute("title"); }
        if (c.id === "m") {
          const col = S.cols[K.MEASURE_AT[c.k]], v = col.cells[i], gone = v !== v, p = gone ? "0" : f3(col.rank[i]);
          put(td._x, gone ? "\u2014" : ctx.text(c.k, i));
          const tone = gone || !col.m.tone || !(c.play || c.k === "chg") ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
          if (td._tone !== tone) { td._tone = tone; td.dataset.tone = tone; }
          if (td._p !== p) { td._p = p; td.style.setProperty("--p", p); }
          if (gone !== (td._gone === true)) { td._gone = gone; td.toggleAttribute("data-gone", gone); if (gone) td.setAttribute("aria-label", ctx.why(c.k, i)); else td.removeAttribute("aria-label"); }
        } else if (c.id === "name") {
          const hold = td.firstChild;
          put(td._x, t);
          td.children[1].href = "/flows/ticker/?t=" + encodeURIComponent(t);
          if (marks.has(t) || !ctx.busy()) { const m = markOf(t); if (hold.firstChild !== m) hold.replaceChildren(m); tr._late = false; } else { hold.replaceChildren(); tr._late = true; }
          if (phone) put(td._y, ctx.company(i) || ctx.sector(i) || "");
        } else if (c.id === "nm") put(td._x, ctx.company(i) || "\u2014"); else if (c.id === "sec") put(td._x, ctx.sector(i) || "\u2014");
        else {
          const now = ctx.liveOf(t), moved = now && now.chg !== null ? UI.F.pct(now.chg, 2, true) : "";
          put(td._x, now ? UI.F.px(now.px) : "");
          put(td._y, now && now.chg >= 0 ? moved : "");
          put(td._z, now && now.chg < 0 ? moved : "");
          put(td._n, now ? "" : "\u2014");
        }
      }
    }

    const missed = (x) => `${K.printFilter(ctx.filters()[x.j])}: ${x.between ? `${UI.F.int(x.between)} ${x.between === 1 ? "name stands" : "names stand"} between` : "the next name out"}`;
    const linkOf = (tr) => tr.firstChild.children[1];
    function told() {
      const open = also.findIndex((tr) => tr._i >= 0 && tr._i === ctx.state.focus);
      also.forEach((tr, at) => { if (at === open) tr.setAttribute("aria-current", "true"); else tr.removeAttribute("aria-current"); if (tr._i >= 0) linkOf(tr).tabIndex = at === Math.max(0, open) ? 0 : -1; });
    }
    function short() {
      const lead = rows.length ? rows.length * tall : NEAR.lead, room = Math.floor((high - lead - NEAR.head) / tall), list = ctx.S && room >= NEAR.least ? ctx.nearly().slice(0, room) : [], on = list.length > 0;
      if (near.hidden === on) { near.hidden = !on; main.toggleAttribute("data-near", on); }
      if (on) {
        near.style.top = body.offsetTop + lead + "px";
        put(near.firstChild.firstChild, rows.length ? "Nearly in" : "Nearest");
        near.firstChild.lastChild.textContent = rows.length ? "one filter short, nearest first" : "one filter short";
      }
      while (also.length < list.length) { const tr = h("tr", null, ...cols.map(plain)); tr._i = -1; also.push(tr); alsoRows.append(tr); }
      also.forEach((tr, at) => {
        const x = list[at], key = x ? x.i + ":" + x.j + ":" + x.between + ":" + version : "";
        tr.hidden = !x;
        if (tr._key === key) return;
        tr._key = key;
        if (!x) { tr._i = -1; return; }
        const k = ctx.filters()[x.j].k, said = missed(x);
        fill(tr, x.i);
        for (const td of tr.children) { const at2 = td.dataset.k === k; td.toggleAttribute("data-miss", at2); if (at2) { td._tip = true; td.title = said; } }
        if (phone) { const td = tr.firstChild; put(td._y, `${K.measureOf(k).label} ${ctx.text(k, x.i)}`); td.lastChild.title = said; }
      });
      told();
    }

    const end = h("tr", { class: "sc-end", role: "presentation", "aria-hidden": "true" });
    const wanted = new Map(), free = [];
    function seat(tr, at) {
      if (tr._at !== at) { tr._at = at; tr.style.transform = `translateY(${at * tall}px)`; tr.setAttribute("aria-rowindex", String(at + 2)); }
      if (tr._v !== version) fill(tr, tr._i);
      const on = tr._i === ctx.state.focus, stop = on || (ctx.state.focus < 0 && at === 0);
      if (tr._stop !== stop) { tr._stop = stop; tr.firstChild.children[1].tabIndex = stop ? 0 : -1; }
      if (tr._on === on) return;
      tr._on = on;
      tr.setAttribute("aria-selected", String(on));
      if (on) { tr.id = "scR-" + tr._i; table.setAttribute("aria-activedescendant", tr.id); } else tr.removeAttribute("id");
    }
    function paint() {
      if (!ctx.S) return;
      const need = Math.min(rows.length, Math.ceil(high / tall) + OVER * 2), from = Math.max(0, Math.min(rows.length - need, Math.floor(seen / tall) - OVER));
      wanted.clear();
      free.length = 0;
      for (let q = from; q < from + need; q++) wanted.set(rows[q], q);
      if (!wanted.has(ctx.state.focus)) table.removeAttribute("aria-activedescendant");
      for (const tr of pool) {
        const at = tr._i >= 0 ? wanted.get(tr._i) : undefined;
        if (at === undefined) { free.push(tr); continue; }
        wanted.delete(tr._i);
        seat(tr, at);
      }
      for (const [i, at] of wanted) {
        let tr = free.pop();
        if (!tr) { tr = h("tr", { role: "row" }, ...cols.map(cell)); tr._at = -1; pool.push(tr); body.insertBefore(tr, end); }
        fill(tr, i);
        seat(tr, at);
        if (tr._off) { tr._off = false; tr.style.visibility = ""; }
      }
      for (const tr of free) {
        tr._i = -1;
        if (!tr._off) { tr._off = true; tr._at = -1; tr.style.visibility = "hidden"; tr.style.transform = ""; }
        if (tr._on) { tr._on = false; tr.setAttribute("aria-selected", "false"); tr.removeAttribute("id"); }
      }
      told();
    }

    function settle() {
      if (ctx.busy()) { rest(); return; }
      for (const tr of [...pool, ...also]) {
        if (!(tr._i >= 0)) continue;
        if (tr._late) { tr._late = false; tr.firstChild.firstChild.replaceChildren(markOf(ctx.S.t[tr._i])); }
      }
      if (body.contains(document.activeElement)) return;
      pool.sort((a, b) => (a._i < 0) - (b._i < 0) || a._at - b._at);
      let next = body.firstElementChild;
      for (const tr of pool) if (tr === next) next = next.nextElementSibling; else body.insertBefore(tr, next);
    }
    const rest = () => { clearTimeout(still); still = setTimeout(settle, 160); };

    function show(list, keep) {
      rows = list;
      layout();
      const deep = rows.length * tall, last = Math.max(0, deep - high);
      if (deep !== tail) { tail = deep; end.style.transform = `translateY(${deep - 1}px)`; table.setAttribute("aria-rowcount", String(rows.length + 1)); }
      if (!keep && seen) { seen = 0; body.scrollTop = 0; } else if (seen > last) seen = last;
      paint();
      short();
      rest();
    }

    const reveal = (at) => {
      const top = at * tall, deep = top + tall - high;
      if (top < seen) seen = top; else if (deep > seen) seen = deep; else return;
      body.scrollTop = seen;
    };
    const move = (at) => { if (!rows.length) return; const to = Math.max(0, Math.min(rows.length - 1, at)); ctx.focus(rows[to]); reveal(to); paint(); };

    body.addEventListener("scroll", () => { seen = body.scrollTop; if (bar.scrollLeft !== body.scrollLeft) bar.scrollLeft = alsoRows.scrollLeft = body.scrollLeft; paint(); rest(); }, { passive: true });
    bar.addEventListener("scroll", () => { if (body.scrollLeft !== bar.scrollLeft) body.scrollLeft = bar.scrollLeft; }, { passive: true });
    table.addEventListener("keydown", (e) => {
      if (e.target !== table) {
        if (e.target.closest("thead") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
          const stops = [...head.querySelectorAll(".sc-hb[data-k]")], to = stops[stops.indexOf(e.target) + (e.key === "ArrowRight" ? 1 : -1)];
          if (to) { e.preventDefault(); e.target.tabIndex = -1; to.tabIndex = 0; to.focus(); }
        }
        if (e.target.closest("thead") && e.key === "Delete" && ctx.state.pins.includes(e.target.dataset.k)) { e.preventDefault(); ctx.unpin(e.target.dataset.k); }
        return;
      }
      const at = rows.indexOf(ctx.state.focus), page = Math.max(1, Math.floor(high / tall) - 1);
      if (e.key === "ArrowDown" && at === rows.length - 1 && !near.hidden) { e.preventDefault(); pick(0); return; }
      const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? 0 : at - 1, PageDown: at + page, PageUp: at - page, Home: 0, End: rows.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); move(to); return; }
      if (e.key === "Enter" && at >= 0) { e.preventDefault(); location.href = "/flows/ticker/?t=" + encodeURIComponent(ctx.S.t[rows[at]]); }
      if (e.key === " ") { e.preventDefault(); if (at < 0) move(0); ctx.peek(true); }
      if (e.key === "Escape" && at >= 0) { e.preventDefault(); ctx.focus(-1); paint(); }
    });
    const pick = (at) => { const tr = also[at]; if (!tr || !(tr._i >= 0)) return; ctx.focus(tr._i); linkOf(tr).focus({ preventScroll: true }); };
    alsoRows.addEventListener("keydown", (e) => {
      const at = also.indexOf(e.target.closest("tr")), by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (by) { e.preventDefault(); if (at + by < 0 && rows.length) { table.focus({ preventScroll: true }); move(rows.length - 1); } else pick(at + by); }
      if (e.key === " ") { e.preventDefault(); ctx.focus(also[at]._i); ctx.peek(true); }
      if (e.key === "Escape") { e.preventDefault(); ctx.focus(-1); table.focus({ preventScroll: true }); }
    });
    for (const box of [body, alsoRows]) {
      box.addEventListener("click", (e) => {
        const tr = e.target.closest("tr");
        if (!tr || !(tr._i >= 0) || (e.target.closest("a") && !phone)) return;
        if (phone) e.preventDefault();
        if (!phone) (box === body ? table : linkOf(tr)).focus({ preventScroll: true });
        ctx.focus(ctx.peekShown() && ctx.state.focus === tr._i ? -1 : tr._i);
        paint();
        if (!ctx.peekShown()) ctx.peek(true);
      });
      box.addEventListener("dblclick", (e) => {
        const tr = e.target.closest("tr");
        if (tr && tr._i >= 0 && !phone) location.href = "/flows/ticker/?t=" + encodeURIComponent(ctx.S.t[tr._i]);
      });
      box.addEventListener("pointerover", (e) => {
        const td = e.target.closest("td"), tr = td && td.parentElement;
        if (!tr || !(tr._i >= 0)) return;
        const c = cols[[...tr.children].indexOf(td)], i = tr._i;
        const said = c.id === "nm" ? ctx.company(i) || "no company name on record" : c.id === "live" ? (ctx.liveOf(ctx.S.t[i]) ? "" : "not on the live roster") : td._gone ? ctx.why(c.k, i) : "";
        if (said) { td._tip = true; td.title = said; }
      });
    }
    body.append(end);
    main.append(near);
    new ResizeObserver(() => {
      const w = body.clientWidth, hh = body.clientHeight, small = ctx.phone();
      if (!w || (w === wide && hh === high && small === phone)) return;
      wide = w;
      high = hh;
      dress("--bar", body.offsetWidth - w + "px");
      main.style.setProperty("--at", body.offsetTop + "px");
      if (small !== phone) { phone = small; marks.clear(); sig = ""; }
      tall = parseFloat(getComputedStyle(table).getPropertyValue("--row")) || 28;
      table.style.setProperty("--rest", (phone ? 0 : Math.max(0, table.clientHeight - bar.offsetHeight - 6) % tall) + "px");
      tail = -1;
      for (const tr of pool) tr._at = -1;
      if (ctx.S) show(rows, true);
    }).observe(body);

    return {
      show, paint, step: (by) => move(rows.indexOf(ctx.state.focus) + by), layout: () => { sig = ""; show(rows, true); },
      refresh(list) { version++; if (list) rows = list; paint(); short(); },
      at: (i) => rows.indexOf(i),
      reveal: (i) => { const at = rows.indexOf(i); if (at >= 0) { reveal(at); paint(); } },
      columns: () => cols.filter((c) => c.id === "m").map((c) => c.k),
      count: () => rows.length,
    };
  };
})();
