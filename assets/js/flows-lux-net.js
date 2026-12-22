(() => {
  "use strict";

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || !UI.net || typeof UI.net.model !== "function" || UI.netBeam) return;
  const { h, F, cssVar } = UI;
  const { clamp, ink, rgba } = L;
  const probe = document.createElement("canvas").getContext("2d");
  const HOSTS = new WeakMap();
  const CAPS = { lean: ["Sector", "Side", "Name", "Lean"], dte: ["Sector", "Side", "Name", "Expiry"] };
  const SHORT = { "Consumer Discretionary": "Discretionary", "Communication Services": "Comms", "Information Technology": "Technology", "Consumer Staples": "Staples", "Basic Materials": "Materials", "Financial Services": "Financials", "Consumer Cyclical": "Cyclical", "Consumer Defensive": "Defensive" };
  const money = (v) => F.money(v);
  const share = (v) => F.pct(v, 0);
  const nameOf = (n, tight) => (tight && n.layer === 1 ? n.short : tight && n.id === "n:~" ? "Other" : n.layer === 0 ? SHORT[n.full || n.label] || n.label : n.layer === 1 ? n.label.replace(" \u00b7 ", ", ") : n.label);
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function place(M, W, H, vert, widthOf) {
    const A = vert ? H : W, C = vert ? W : H;
    const side = (l) => 8 * Math.ceil((Math.max(...l.map(widthOf)) + (W >= 900 ? 22 : 20)) / 8);
    const pad = vert ? { a0: 44, a1: 46, c0: 12, c1: 12 } : { a0: side(M.layers[0]), a1: side(M.layers[3]), c0: 24, c1: 16 };
    const room = C - pad.c0 - pad.c1, gap = vert ? 12 : 6;
    const need = M.layers.map((l, i) => l.map((n) => (vert ? widthOf(n) : i === 0 || i === 3 ? 28 : 16)));
    const slot = (n, i, j, k) => (!vert && (i === 1 || i === 2) ? n.v * k + need[i][j] : Math.max(n.v * k, need[i][j]));
    const tall = (k) => Math.max(...M.layers.map((l, i) => l.reduce((s, n, j) => s + slot(n, i, j, k), 0) + (l.length - 1) * gap));
    let lo = 0, hi = room / (M.total || 1);
    if (tall(0) > room) return null;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (tall(mid) <= room) lo = mid; else hi = mid; }
    const k = Math.min(lo, (vert ? 0.62 : 0.64) * room / (M.total || 1));
    const nodes = new Map();
    M.layers.forEach((l, i) => {
      const slots = l.map((n, j) => slot(n, i, j, k)), sum = slots.reduce((s, v) => s + v, 0);
      const g = l.length > 1 ? Math.min((room - sum) / (l.length - 1), vert ? 40 : i === 3 ? 56 : 34) : 0;
      let at = pad.c0 + (room - sum - g * (l.length - 1)) / 2;
      const a = pad.a0 + (A - pad.a0 - pad.a1) * i / 3;
      l.forEach((n, j) => {
        const w = Math.max(1.5, n.v * k), top = !vert && (i === 1 || i === 2) ? at + slots[j] - w : at + (slots[j] - w) / 2;
        nodes.set(n.id, { n, i, a, c0: top, c1: top + w, slot: [at, at + slots[j]] });
        at += slots[j] + g;
      });
    });
    const rays = M.paths.map((p) => ({ ids: p.ids, lean: p.lean, v: p.v, w: p.v * k, at: [0, 0, 0, 0] }));
    const mid = (id) => { const q = nodes.get(id); return (q.c0 + q.c1) / 2; };
    for (let i = 0; i < 4; i++) {
      const by = new Map();
      for (const r of rays) { const a = by.get(r.ids[i]) || []; a.push(r); by.set(r.ids[i], a); }
      for (const [id, list] of by) {
        const key = (r) => (i ? mid(r.ids[i - 1]) : mid(r.ids[i + 1])) + (i < 3 ? mid(r.ids[i + 1]) : mid(r.ids[i - 1]));
        list.sort((x, y) => key(x) - key(y));
        let at = nodes.get(id).c0;
        for (const r of list) { r.at[i] = at + r.w / 2; at += r.w; }
      }
    }
    return { nodes, rays, k, W, H, vert, pad };
  }

  function mount(host, opts = {}) {
    if (!host) return null;
    const was = HOSTS.get(host);
    if (was) was.destroy();
    const S = { rows: [], st: { state: "pending", reason: "Reading the flagged windows." }, session: null, cut: false };
    const U = { map: null, state: "wait" };
    let mode = "lean", M = null, G = null, W = 0, H = 0, sel = null, hot = null, raf = 0, dead = false, lit = false, full = null;
    const cv = h("canvas", { class: "lx-cv", role: "img" });
    const tags = h("div", { class: "nb-tags", role: "group", "aria-label": "Flow network nodes" });
    const caps = h("div", { class: "nb-caps", "aria-hidden": "true" });
    const box = h("div", { class: "nb" }, cv, caps, tags);
    host.replaceChildren(box);
    const head = host.closest(".ui-mod") && host.closest(".ui-mod").querySelector(":scope > .ui-mod-h");
    const meta = h("span", { class: "hm-count nb-meta", role: "status" });
    const seg = UI.segmented("Where the flow ends", [{ label: "Lean" }, { label: "Expiry" }], (i) => { mode = i ? "dte" : "lean"; sel = null; build(); tell(); }, 0);
    const segBox = h("div", { class: "hm-seg nb-seg" }, seg);
    const open = opts.open ? h("button", { type: "button", class: "lx-ib", "aria-label": "Open the flow network", "aria-haspopup": "dialog", title: "Open", onclick: opts.open }, UI.glyph("expand")) : null;
    if (head) {
      const sp = head.querySelector(".ui-mod-sp");
      if (sp) sp.before(meta); else head.append(meta);
      head.append(segBox);
      if (open) head.append(open);
    }
    const tell = () => { if (typeof opts.on === "function") opts.on(sel, mode); };
    const secFn = () => (U.state === "ok" ? (t) => (U.map.has(t) ? U.map.get(t) : null) : () => undefined);
    const font = (w) => w + " 12px " + (getComputedStyle(host).fontFamily || "sans-serif");
    const widthOf = (n) => {
      probe.font = font(500);
      const a = probe.measureText(nameOf(n, true)).width;
      probe.font = font(400);
      return Math.max(a, probe.measureText(money(n.v)).width) + 4;
    };

    function build() {
      if (dead) return;
      if (!S.rows.length) { quiet(S.st); return; }
      W = Math.floor(box.clientWidth);
      H = Math.floor(box.clientHeight);
      if (W < 60 || H < 60) return;
      const vert = W < 480;
      M = null;
      G = null;
      for (let n = vert ? 5 : 10; n >= 3 && !G; n--) {
        for (let g = Math.min(vert ? 4 : 9, n + 1); g >= 3 && !G; g--) {
          const m = UI.net.model(S.rows, { out: mode, names: n, groups: g, session: S.session, sectorOf: secFn(), unread: U.state === "fail" });
          if (!m.total) { quiet({ state: "quiet", reason: "No flagged premium has a stated side to route." }); return; }
          const p = place(m, W, H, vert, widthOf);
          if (p && (p.k * m.total >= (vert ? 0.34 : 0.44) * (vert ? W : H) || (n === 3 && g === 3))) { M = m; G = p; }
        }
      }
      if (!G) { quiet({ state: "quiet", reason: "There is no room to draw the network here." }); return; }
      if (sel && !G.nodes.has(sel)) sel = null;
      box.removeAttribute("data-empty");
      say();
      label();
      paint(!lit);
      lit = true;
    }

    function quiet(st) {
      M = null;
      G = null;
      box.dataset.empty = st.state;
      tags.replaceChildren(h("p", { class: "nb-none" }, st.reason || "Nothing flagged in this read."));
      caps.replaceChildren();
      meta.textContent = "";
      const c = cv.getContext("2d");
      if (c) c.clearRect(0, 0, cv.width, cv.height);
    }

    const byId = (id) => (G && G.nodes.get(id) ? G.nodes.get(id).n : null);
    function say() {
      const n = byId(hot || sel);
      meta.toggleAttribute("data-rest", !n);
      const parts = (...list) => meta.replaceChildren(...list.filter(Boolean).map((t) => h("span", null, t + " ")));
      if (!n) { parts(money(M.total) + " sided", "of " + money(M.flagged) + " flagged", S.cut && meta.parentNode.clientWidth > 300 && "\u00b7 " + S.rows.length + " largest windows"); return; }
      const flow = M.edges[n.layer ? n.layer - 1 : 0].filter((e) => (n.layer ? e.b : e.a) === n.id).sort((a, b) => b.v - a.v)[0];
      const other = flow ? byId(n.layer ? flow.a : flow.b) : null;
      parts(nameOf(n) + " " + money(n.v), share(n.share), other && "most " + (n.layer ? "from " : "to ") + nameOf(other));
    }

    function linked(id) {
      const on = new Set();
      for (const r of G.rays) if (r.ids.includes(id)) for (const x of r.ids) on.add(x);
      return on;
    }

    function label() {
      const { vert } = G, on = hot || sel ? linked(hot || sel) : null;
      caps.replaceChildren(...CAPS[mode].map((t, i) => {
        const a = G.pad.a0 + ((vert ? H : W) - G.pad.a0 - G.pad.a1) * i / 3;
        return h("span", { style: vert ? { top: a + "px", left: "0" } : { left: a + "px" }, "data-i": String(i) }, t);
      }));
      const focus = tags.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      tags.dataset.vert = vert ? "" : "no";
      tags.toggleAttribute("data-tight", !vert && W < 530);
      tags.replaceChildren(...[...G.nodes.values()].map((q) => {
        const { n, i } = q, mid = (q.c0 + q.c1) / 2, tone = n.lean === "bull" ? "up" : n.lean === "bear" ? "down" : null;
        const style = vert
          ? { left: mid + "px", top: (i === 0 ? q.a - 8 : i === 3 ? q.a + 8 : q.a - 8) + "px" }
          : i === 0 ? { right: W - q.a + 10 + "px", top: mid + "px" } : i === 3 ? { left: q.a + 10 + "px", top: mid + "px" } : { left: q.a + "px", top: q.c0 - 3 + "px" };
        return h("button", {
          type: "button", class: "nb-tag", "data-i": String(i), "data-id": n.id, "data-tone": tone, "data-off": on && !on.has(n.id) ? "" : null, style,
          tabindex: (focus || sel || G.first) === n.id ? "0" : "-1", "aria-pressed": String(sel === n.id),
          "aria-label": (n.full || n.label) + ", " + CAPS[mode][i].toLowerCase() + ", " + money(n.v) + ", " + share(n.share) + " of " + money(M.total),
          title: (n.full || n.label) + ": " + money(n.v) + ", " + share(n.share) + (n.members.length ? ". " + n.members.length + " folded in" : ""),
        }, h("b", null, nameOf(n, vert)), h("span", null, money(n.v)));
      }));
      const first = tags.querySelector('[tabindex="0"]') || tags.firstElementChild;
      if (first) first.tabIndex = 0;
      if (focus) { const f = tags.querySelector('[data-id="' + CSS.escape(focus) + '"]'); if (f) f.focus({ preventScroll: true }); }
      cv.setAttribute("aria-label", "Flagged option premium as light from sector to side, name and " + CAPS[mode][3].toLowerCase() + ". " +
        M.layers[3].map((n) => n.label + " " + money(n.v) + ", " + share(n.share)).join("; ") + ". Convention: calls on the ask and puts on the bid read bullish.");
    }

    function scene(cx, dpr) {
      const { vert, nodes, rays } = G, on = hot || sel;
      const white = ink("--white"), up = ink("--up"), down = ink("--down"), upH = ink("--up-hot"), downH = ink("--down-hot");
      const col = { bull: up, bear: down }, core = { bull: upH, bear: downH };
      const a = [0, 1, 2, 3].map((i) => G.pad.a0 + ((vert ? H : W) - G.pad.a0 - G.pad.a1) * i / 3);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, W, H);
      cx.globalCompositeOperation = "lighter";
      const xy = (u, v) => (vert ? [v, u] : [u, v]);
      const grad = (i, from, to, al) => {
        const p = xy(a[i], 0), q = xy(a[i + 1], 0), g = cx.createLinearGradient(p[0], p[1], q[0], q[1]);
        g.addColorStop(0, rgba(from, al * 0.8));
        g.addColorStop(0.5, rgba(from === to ? to : from.map((v, j) => Math.round((v + to[j]) / 2)), al * 0.62));
        g.addColorStop(1, rgba(to, al));
        return g;
      };
      const fills = {};
      for (const lean of ["bull", "bear"]) for (const dim of [0, 1]) for (let i = 0; i < 3; i++) {
        const s = dim ? 0.13 : 1;
        fills[lean + dim + i] = [grad(i, i ? col[lean] : white, col[lean], 0.3 * s), grad(i, i ? col[lean] : white, col[lean], 0.1 * s), grad(i, i ? core[lean] : white, core[lean], 0.075 * s)];
      }
      const ribbon = (i, r, f) => {
        const w = Math.max(r.w * f, f === 1 ? 0.7 : 0.4) / 2, m = (a[i] + a[i + 1]) / 2, y0 = r.at[i], y1 = r.at[i + 1];
        cx.beginPath();
        cx.moveTo(...xy(a[i], y0 - w));
        cx.bezierCurveTo(...xy(m, y0 - w), ...xy(m, y1 - w), ...xy(a[i + 1], y1 - w));
        cx.lineTo(...xy(a[i + 1], y1 + w));
        cx.bezierCurveTo(...xy(m, y1 + w), ...xy(m, y0 + w), ...xy(a[i], y0 + w));
        cx.closePath();
        cx.fill();
      };
      for (const r of rays) {
        const dim = on && !r.ids.includes(on) ? 1 : 0;
        for (let i = 0; i < 3; i++) {
          const f = fills[r.lean + dim + i];
          cx.fillStyle = f[r.w > 2.4 ? 1 : 0];
          ribbon(i, r, 1);
          if (r.w <= 2.4) continue;
          for (const q of [0.86, 0.7, 0.54]) ribbon(i, r, q);
          cx.fillStyle = f[2];
          for (const q of [0.4, 0.27, 0.15]) ribbon(i, r, q);
        }
      }
      if (!matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)").matches) {
        const sm = document.createElement("canvas"), q = 7;
        sm.width = Math.max(1, Math.round(W / q)); sm.height = Math.max(1, Math.round(H / q));
        const sx = sm.getContext("2d");
        sx.imageSmoothingQuality = "high";
        sx.drawImage(cx.canvas, 0, 0, sm.width, sm.height);
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = "high";
        cx.globalAlpha = 0.34;
        cx.drawImage(sm, 0, 0, W, H);
        cx.globalAlpha = 1;
      }
      cx.globalCompositeOperation = "source-over";
      cx.lineCap = "butt";
      const plate = cssVar("--sep"), jaw = cssVar("--label-3");
      const seen = on ? linked(on) : null;
      for (const i of [0, 1, 2, 3]) {
        const C = vert ? W : H;
        cx.strokeStyle = plate;
        cx.lineWidth = 1;
        cx.beginPath();
        cx.moveTo(...xy(Math.round(a[i]) + 0.5, vert ? 6 : 18));
        cx.lineTo(...xy(Math.round(a[i]) + 0.5, C - 6));
        cx.stroke();
      }
      for (const q of nodes.values()) {
        const x = Math.round(q.a) + 0.5, dim = seen && !seen.has(q.n.id), c = q.n.lean ? core[q.n.lean] : ink("--white-hot");
        for (const [w, al] of [[7, 0.06], [3.5, 0.16], [1.6, 1]]) {
          cx.strokeStyle = rgba(c, dim ? al * 0.25 : al);
          cx.lineWidth = w;
          cx.beginPath();
          cx.moveTo(...xy(x, q.c0));
          cx.lineTo(...xy(x, q.c1));
          cx.stroke();
        }
        cx.strokeStyle = jaw;
        cx.lineWidth = 1;
        cx.globalAlpha = dim ? 0.3 : 0.9;
        cx.beginPath();
        for (const c0 of [Math.round(q.c0) - 1.5, Math.round(q.c1) + 1.5]) { cx.moveTo(...xy(x - 4, c0)); cx.lineTo(...xy(x + 4, c0)); }
        cx.stroke();
        cx.globalAlpha = 1;
      }
    }

    function paint(sweep) {
      cancelAnimationFrame(raf);
      const dpr = Math.min(3, window.devicePixelRatio || 1), pw = Math.round(W * dpr), ph = Math.round(H * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      if (!full) full = document.createElement("canvas");
      full.width = pw; full.height = ph;
      const fx = full.getContext("2d"), cx = cv.getContext("2d");
      if (!fx || !cx) return;
      scene(fx, dpr);
      const flat = () => { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalCompositeOperation = "source-over"; cx.clearRect(0, 0, pw, ph); cx.drawImage(full, 0, 0); };
      if (!sweep || still() || document.hidden) { box.dataset.on = ""; flat(); return; }
      const t0 = performance.now(), D = 820, span = G.vert ? ph : pw;
      box.dataset.on = "";
      const step = (now) => {
        if (dead) return;
        const t = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - t, 3), front = e * (span * 1.25);
        flat();
        if (t < 1) {
          const g = G.vert ? cx.createLinearGradient(0, front - span * 0.25, 0, front) : cx.createLinearGradient(front - span * 0.25, 0, front, 0);
          g.addColorStop(0, cssVar("--white-hot"));
          g.addColorStop(1, "transparent");
          cx.globalCompositeOperation = "destination-in";
          cx.fillStyle = g;
          cx.fillRect(0, 0, pw, ph);
          cx.globalCompositeOperation = "source-over";
          raf = requestAnimationFrame(step);
        }
      };
      raf = requestAnimationFrame(step);
    }

    const look = (id) => { if (hot === id || !G) return; hot = id; say(); for (const b of tags.children) { const on = hot || sel ? linked(hot || sel) : null; b.toggleAttribute("data-off", Boolean(on && !on.has(b.dataset.id))); } paint(false); };
    tags.addEventListener("pointerover", (e) => { const b = e.target.closest(".nb-tag"); if (b && e.pointerType === "mouse") look(b.dataset.id); });
    tags.addEventListener("pointerleave", () => look(null));
    tags.addEventListener("focusin", (e) => { const b = e.target.closest(".nb-tag"); if (b && b.matches(":focus-visible")) look(b.dataset.id); });
    tags.addEventListener("focusout", (e) => { if (!tags.contains(e.relatedTarget)) look(null); });
    tags.addEventListener("click", (e) => {
      const b = e.target.closest(".nb-tag");
      if (!b || !G) return;
      sel = sel === b.dataset.id ? null : b.dataset.id;
      hot = null;
      say();
      label();
      paint(false);
      tell();
    });
    tags.addEventListener("keydown", (e) => {
      const b = e.target.closest(".nb-tag");
      if (!b || !G) return;
      if (e.key === "Escape") { if (sel || hot) { e.preventDefault(); sel = null; hot = null; say(); label(); paint(false); tell(); } return; }
      const q = G.nodes.get(b.dataset.id), vert = G.vert;
      const dir = { ArrowUp: vert ? [-1, 0] : [0, -1], ArrowDown: vert ? [1, 0] : [0, 1], ArrowLeft: vert ? [0, -1] : [-1, 0], ArrowRight: vert ? [0, 1] : [1, 0] }[e.key];
      if (!dir) return;
      e.preventDefault();
      const layer = M.layers[q.i + dir[0]];
      if (!layer) return;
      const mid = (id) => { const z = G.nodes.get(id); return (z.c0 + z.c1) / 2; };
      const to = dir[0] ? layer.reduce((x, y) => (!x || Math.abs(mid(y.id) - mid(q.n.id)) < Math.abs(mid(x.id) - mid(q.n.id)) ? y : x), null) : layer[layer.indexOf(q.n) + dir[1]];
      const next = to && tags.querySelector('[data-id="' + CSS.escape(to.id) + '"]');
      if (next) { b.tabIndex = -1; next.tabIndex = 0; next.focus(); }
    });

    let at = 0;
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => {
      if (Math.floor(box.clientWidth) === W && Math.floor(box.clientHeight) === H) return;
      cancelAnimationFrame(at);
      at = requestAnimationFrame(build);
    }) : null;
    if (ro) ro.observe(box);

    const api = {
      take(alerts, st) {
        const ok = Boolean(alerts && Array.isArray(alerts.rows));
        S.rows = ok ? alerts.rows : [];
        S.st = st || { state: "pending", reason: "Reading the flagged windows." };
        S.session = ok && typeof alerts.sessionDate === "string" ? alerts.sessionDate : null;
        S.cut = ok && alerts.shed > 0;
        if (U.state === "wait" && S.rows.length) return;
        build();
      },
      sectors(u) {
        if (u && u.status === "ok" && Array.isArray(u.t) && Array.isArray(u.sec) && Array.isArray(u.sectors)) {
          U.map = new Map(u.t.map((t, i) => [String(t).toUpperCase(), Number.isInteger(u.sec[i]) ? u.sectors[u.sec[i]] || null : null]));
          U.state = "ok";
        } else { U.map = new Map(); U.state = "fail"; }
        if (S.rows.length) build();
      },
      select(id) {
        if (!G || (id !== null && !G.nodes.has(id))) return false;
        if (sel !== id) { sel = id; hot = null; say(); label(); paint(false); }
        return true;
      },
      look: (id) => look(id !== null && G && G.nodes.has(id) ? id : null),
      model: () => M,
      scene: () => G,
      selected: () => sel,
      destroy() { dead = true; cancelAnimationFrame(raf); cancelAnimationFrame(at); if (ro) ro.disconnect(); HOSTS.delete(host); meta.remove(); segBox.remove(); if (open) open.remove(); host.replaceChildren(); },
    };
    HOSTS.set(host, api);
    quiet(S.st);
    return api;
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { netBeam: Object.freeze({ mount, of: (el) => HOSTS.get(el) || null }) }));
})();
