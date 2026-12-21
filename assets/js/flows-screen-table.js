(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.screenKit;
  if (!K) return;

  const { h } = UI;
  const CONTEXT = ["mcap", "iv30", "ivp", "vrp", "gexAdv", "tilt", "zd", "ed", "si", "rvol", "rv20", "dIv1w", "ts", "im30", "erq", "rsi", "secDiv", "ins3m"];
  const WIDE = { name: 88, nm: 132, sec: 92, px: 72, chg: 68, live: 112, m: 78 };
  const OVER = 5;

  K.parts.table = (ctx) => {
    const scroll = ctx.$("scScroll"), table = ctx.$("scT"), head = ctx.$("scHead"), body = ctx.$("scRows");
    const pool = [], marks = new Map();
    let cols = [], sig = "", rows = new Uint16Array(0), tall = 32, version = 0, still = 0, wide = 0, high = 0, phone = false;

    const markOf = (t) => {
      let m = marks.get(t);
      if (!m) { m = UI.asset ? UI.asset.mark(t, { size: phone ? 32 : 20 }) : h("span", { class: "ui-logo" }); marks.set(t, m); }
      return m;
    };

    function choose() {
      const play = ctx.inPlay(), W = wide, live = ctx.liveCount() > 0;
      if (phone) {
        const lead = play.find((k) => k !== "px" && k !== "chg") || "mcap";
        return [{ id: "name", w: "minmax(0,1fr)" }, { id: "m", k: lead, w: "88px", play: true }, { id: "m", k: "chg", w: "70px" }];
      }
      const list = [{ id: "name", w: WIDE.name + "px" }], measured = play.filter((k) => k !== "px" && k !== "chg");
      let left = W - WIDE.name - WIDE.px - WIDE.chg - measured.length * WIDE.m - 8;
      if (left > WIDE.nm) { list.push({ id: "nm", w: `minmax(${WIDE.nm}px,1fr)` }); left -= WIDE.nm; }
      if (left > WIDE.sec) { list.push({ id: "sec", w: WIDE.sec + "px" }); left -= WIDE.sec; }
      list.push({ id: "m", k: "px", w: WIDE.px + "px", play: play.includes("px") }, { id: "m", k: "chg", w: WIDE.chg + "px", play: play.includes("chg") });
      if (live && left > WIDE.live) { list.push({ id: "live", w: WIDE.live + "px" }); left -= WIDE.live; }
      for (const k of measured) list.push({ id: "m", k, w: WIDE.m + "px", play: true });
      const spare = left - (W > 900 ? 40 : 0);
      let more = Math.floor(spare / WIDE.m);
      for (const k of CONTEXT) {
        if (more <= 0) break;
        const c = K.columnOf(ctx.S, k);
        if (measured.includes(k) || !c.open) continue;
        list.push({ id: "m", k, w: WIDE.m + "px" });
        more--;
      }
      return list;
    }

    const arrow = (d) => { const a = UI.s("svg", { class: "sc-arr", viewBox: "0 0 8 8", "aria-hidden": "true" }); a.append(UI.s("path", { d: d < 0 ? "M1 2.5h6L4 6.5z" : "M1 5.5h6L4 1.5z" })); return a; };

    function heading(c) {
      const { sort } = ctx.state, key = c.id === "m" ? c.k : c.id === "name" ? "t" : c.id, at = sort.findIndex((x) => x.k === key), on = at >= 0 ? sort[at] : null;
      const m = c.id === "m" ? K.measureOf(c.k) : null;
      const label = m ? m.head : c.id === "name" ? "Name" : c.id === "nm" ? "Company" : c.id === "sec" ? "Sector" : "Live";
      const th = h("th", { role: "columnheader", scope: "col", class: "c-" + (m ? "m" : c.id), "data-play": c.play ? "" : null, "aria-sort": on && at === 0 ? (on.d < 0 ? "descending" : "ascending") : null });
      if (c.id === "live") { th.append(h("span", { class: "sc-hb", title: "Price and change of the running session, for names on the live roster" }, h("span", null, h("i", { class: "sc-dot", "aria-hidden": "true" }), "Live"), h("small", null, ctx.liveStamp()))); return th; }
      const b = h("button", { type: "button", class: "sc-hb", tabindex: "-1", "data-k": key, title: m ? m.def : null }, h("span", null, label, on ? arrow(on.d) : null, on && sort.length > 1 ? h("sup", null, String(at + 1)) : null), h("small", null, m ? ctx.unit(c.k) : ""));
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
      const next = cols.map((c) => c.id + (c.k || "") + (c.play ? "!" : "")).join() + JSON.stringify(ctx.state.sort) + ctx.state.pins + phone;
      if (next === sig) return;
      sig = next;
      version++;
      const had = document.activeElement && head.contains(document.activeElement) ? document.activeElement.dataset.k : null;
      table.style.setProperty("--cols", cols.map((c) => c.w).join(" "));
      head.replaceChildren(...cols.map(heading));
      const stops = [...head.querySelectorAll(".sc-hb[data-k]")], first = stops.find((b) => b.dataset.k === had) || stops[0];
      if (first) { first.tabIndex = 0; if (had) first.focus({ preventScroll: true }); }
      table.setAttribute("aria-colcount", String(cols.length));
      for (const tr of pool) { tr.replaceChildren(...cols.map(cell)); tr._i = -1; }
    }

    const cell = (c) => {
      const td = h("td", { role: "gridcell", class: "c-" + c.id, "data-k": c.k || null, "data-play": c.play ? "" : null });
      if (c.id === "name") td.append(h("span", { class: "sc-mk" }), h("a", { class: "sc-tk", tabindex: "-1", href: "#" }), phone ? h("span", { class: "sc-co" }) : "");
      if (c.id === "live") td.append(h("span"), h("em"));
      return td;
    };

    function fill(tr, i, at) {
      const { S } = ctx, t = S.t[i];
      if (tr._at !== at) { tr._at = at; tr.style.transform = `translateY(${at * tall}px)`; tr.setAttribute("aria-rowindex", String(at + 2)); }
      if (tr._i === i && tr._v === version) return;
      tr._i = i;
      tr._v = version;
      tr.id = "scR-" + i;
      for (let q = 0; q < cols.length; q++) {
        const c = cols[q], td = tr.children[q];
        if (c.id === "m") {
          const col = S.cols[K.MEASURE_AT[c.k]], v = col.cells[i], gone = v !== v;
          td.textContent = gone ? "\u2014" : ctx.bare(c.k, i);
          const tone = gone || !col.m.tone || !(c.play || c.k === "chg") ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
          if (td.dataset.tone !== tone) td.dataset.tone = tone;
          if (col.m.tone === "ls") td.dataset.book = "";
          td.title = gone ? ctx.why(c.k, i) : "";
          td.style.setProperty("--p", gone ? "0" : col.rank[i].toFixed(3));
        } else if (c.id === "name") {
          const a = td.children[1], hold = td.children[0], ready = marks.has(t) || !ctx.busy();
          a.textContent = t;
          a.href = "/flows/ticker/?t=" + encodeURIComponent(t);
          if (ready) { const m = markOf(t); if (hold.firstChild !== m) hold.replaceChildren(m); } else { hold.replaceChildren(); tr._late = true; }
          if (phone) td.children[2].textContent = ctx.company(i) || ctx.sector(i) || "";
        } else if (c.id === "nm") { const name = ctx.company(i) || ""; td.textContent = name; td.title = name; } else if (c.id === "sec") td.textContent = ctx.sector(i) || "\u2014";
        else {
          const q2 = ctx.liveOf(t), [px, chg] = td.children;
          px.textContent = q2 ? UI.F.px(q2.px) : "";
          chg.textContent = q2 && q2.chg !== null ? UI.F.pct(q2.chg, 2, true) : "";
          chg.dataset.tone = q2 && q2.chg > 0 ? "up" : q2 && q2.chg < 0 ? "down" : "";
        }
      }
    }

    function paint() {
      if (!ctx.S) return;
      const need = Math.min(rows.length, Math.ceil(high / tall) + OVER * 2);
      while (pool.length < need) { const tr = h("tr", { role: "row" }, ...cols.map(cell)); tr._i = -1; tr._at = -1; pool.push(tr); body.append(tr); }
      const size = pool.length, from = Math.max(0, Math.min(rows.length - need, Math.floor(scroll.scrollTop / tall) - OVER));
      for (let q = 0; q < size; q++) {
        const at = from + ((((q - from) % size) + size) % size), tr = pool[q], on = at < rows.length && at < from + need;
        if (tr.hidden === on) tr.hidden = !on;
        if (!on) { tr._i = -1; tr._at = -1; tr.removeAttribute("id"); continue; }
        fill(tr, rows[at], at);
        const picked = rows[at] === ctx.state.focus;
        if (tr._on !== picked) { tr._on = picked; tr.setAttribute("aria-selected", String(picked)); }
      }
      const active = ctx.state.focus >= 0 && ctx.$("scR-" + ctx.state.focus);
      if (active) table.setAttribute("aria-activedescendant", active.id); else table.removeAttribute("aria-activedescendant");
    }

    function settle() {
      for (const tr of pool) {
        if (!tr._late || tr._i < 0) continue;
        tr._late = false;
        tr.children[0].children[0].replaceChildren(markOf(ctx.S.t[tr._i]));
      }
    }

    function show(list, keep) {
      const top = keep ? scroll.scrollTop : 0;
      rows = list;
      layout();
      body.style.height = rows.length * tall + "px";
      table.setAttribute("aria-rowcount", String(rows.length + 1));
      if (!keep && scroll.scrollTop) scroll.scrollTop = 0; else if (keep && scroll.scrollTop !== top) scroll.scrollTop = top;
      paint();
      clearTimeout(still);
      still = setTimeout(settle, 140);
    }

    const reveal = (at) => {
      const top = at * tall, view = high - head.offsetHeight;
      if (top < scroll.scrollTop) scroll.scrollTop = top; else if (top + tall > scroll.scrollTop + view) scroll.scrollTop = top + tall - view;
    };
    const move = (at) => { if (!rows.length) return; const to = Math.max(0, Math.min(rows.length - 1, at)); ctx.focus(rows[to]); reveal(to); paint(); };

    scroll.addEventListener("scroll", () => { paint(); clearTimeout(still); still = setTimeout(settle, 140); }, { passive: true });
    table.addEventListener("keydown", (e) => {
      if (e.target !== table) {
        if (e.target.closest("thead") && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
          const stops = [...head.querySelectorAll(".sc-hb[data-k]")], to = stops[stops.indexOf(e.target) + (e.key === "ArrowRight" ? 1 : -1)];
          if (to) { e.preventDefault(); e.target.tabIndex = -1; to.tabIndex = 0; to.focus(); }
        }
        if (e.target.closest("thead") && e.key === "Delete" && ctx.state.pins.includes(e.target.dataset.k)) { e.preventDefault(); ctx.unpin(e.target.dataset.k); }
        return;
      }
      const at = rows.indexOf(ctx.state.focus), page = Math.max(1, Math.floor(high / tall) - 2);
      const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? 0 : at - 1, PageDown: at + page, PageUp: at - page, Home: 0, End: rows.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); move(to); return; }
      if (e.key === "Enter" && at >= 0) { e.preventDefault(); location.href = "/flows/ticker/?t=" + encodeURIComponent(ctx.S.t[rows[at]]); }
      if (e.key === " ") { e.preventDefault(); if (at < 0) move(0); ctx.peek(true); }
      if (e.key === "Escape" && at >= 0) { e.preventDefault(); ctx.focus(-1); paint(); }
    });
    body.addEventListener("click", (e) => {
      const tr = e.target.closest("tr");
      if (!tr || tr._i < 0 || (e.target.closest("a") && !phone)) return;
      if (phone) e.preventDefault();
      if (!phone) table.focus({ preventScroll: true });
      ctx.focus(!phone && ctx.state.focus === tr._i ? -1 : tr._i);
      paint();
      if (phone || !ctx.peekShown()) ctx.peek(phone);
    });
    body.addEventListener("dblclick", (e) => {
      const tr = e.target.closest("tr");
      if (tr && tr._i >= 0 && !phone) location.href = "/flows/ticker/?t=" + encodeURIComponent(ctx.S.t[tr._i]);
    });
    new ResizeObserver(() => {
      const w = scroll.clientWidth, hh = scroll.clientHeight, small = ctx.phone();
      if (!w || (w === wide && hh === high && small === phone)) return;
      wide = w;
      high = hh;
      if (small !== phone) { phone = small; marks.clear(); for (const tr of pool) tr._i = -1; sig = ""; }
      tall = phone ? 56 : 32;
      if (ctx.S) show(rows, true);
    }).observe(scroll);

    return {
      show, paint, layout: () => { sig = ""; show(rows, true); },
      refresh() { version++; paint(); },
      at: (i) => rows.indexOf(i),
      reveal: (i) => { const at = rows.indexOf(i); if (at >= 0) { reveal(at); paint(); } },
      columns: () => cols.filter((c) => c.id === "m").map((c) => c.k),
      count: () => rows.length,
    };
  };
})();
