(() => {
  "use strict";

  const GAP = 12, TIGHT = 8, SMALL = 320, ROOM = 36, HOLD_MS = 2500, ASK_MS = 1500, FLASH_MS = 1000, STILL_MS = 2000, MOVE_MS = 320, EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const known = (v) => typeof v === "number" && Number.isFinite(v);

  function fitColumns(all, width, gap = GAP) {
    const cols = all.filter(Boolean), least = (c) => c.lo || c.min || 0, order = cols.map((c, i) => i).sort((a, b) => (cols[a].p || 0) - (cols[b].p || 0) || a - b);
    const keep = new Set();
    let used = -gap;
    for (const i of order) {
      const need = (cols[i].min || 0) + gap;
      if ((cols[i].p || 0) > 0 && used + need > width) break;
      used += need;
      keep.add(i);
    }
    const kept = cols.filter((c, i) => keep.has(i)), over = kept.reduce((a, c) => a + (c.min || 0) + gap, -gap) - width, give = kept.reduce((a, c) => a + (c.min || 0) - least(c), 0);
    if (over <= 0 || give <= 0) return kept;
    return kept.map((c) => {
      if (!c.lo) return c;
      const min = Math.floor(c.min - (c.min - c.lo) * Math.min(1, over / give));
      return { ...c, min, w: c.w ? c.w.replace(c.min + "px", min + "px") : c.w };
    });
  }

  const rowsThatFit = (height, head, row, n) => clamp(Math.floor((height - head + 1) / row), 1, Math.max(1, n));
  const rowHeight = (height, head, n, lo, hi) => (n > 0 ? clamp(Math.floor((height - head) / Math.max(1, Math.min(n, Math.floor((height - head + 1) / lo)))), lo, hi) : lo);

  function grouped(list, key) {
    let group = null;
    return list.map((r) => {
      const k = key(r);
      if (r.band !== undefined) { group = k; return k; }
      return group === null ? k : group + "\u0000" + k;
    });
  }

  function sortRows(rows, get, first) {
    const up = first === "asc" ? 1 : -1, tag = rows.map((r, i) => [r, get(r), i]);
    const none = (v) => v === null || v === undefined || (typeof v === "number" && !Number.isFinite(v));
    tag.sort((a, b) => {
      const x = none(a[1]), y = none(b[1]);
      if (x || y) return x && y ? a[2] - b[2] : x ? 1 : -1;
      const d = typeof a[1] === "string" ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[1] - b[1];
      return d ? d * up : a[2] - b[2];
    });
    return tag.map((t) => t[0]);
  }

  function holdOrder(held, keys, stays, read, opens = () => false) {
    const have = new Set(keys), out = held.filter((k) => have.has(k) || stays(k)), put = new Set(out);
    const at = read >= 0 ? out.indexOf(held[read]) : -1, floor = at >= 0 ? at : out.length - 1;
    let last = -1;
    for (const k of keys) {
      if (put.has(k)) { last = out.indexOf(k); continue; }
      let to = last + 1;
      if (opens(k)) while (to < out.length && !opens(out[to])) to++;
      if (to <= floor) continue;
      out.splice(to, 0, k);
      last = to;
      put.add(k);
    }
    return out;
  }

  const numbered = () => { const seen = new Map(); return (text) => { const n = seen.get(text) || 0; seen.set(text, n + 1); return text + "#" + n; }; };

  function impliedDay(w, v, im, lim = 2) {
    if (!known(v) || !known(im) || im <= 0) return null;
    const c = (w - 1) / 2, u = c / lim, z = v / im;
    return { z, c, lo: c - u, hi: c + u, at: clamp(c + z * u, 1, w - 2), past: Math.abs(z) > lim };
  }

  function impliedPast(w, im, past, top) {
    if (!known(im) || !known(top) || top <= 0) return null;
    const c = (w - 1) / 2, x = (q) => clamp(q / top, 0, 1) * (c - 1);
    return { c, im: x(im), past: known(past) ? x(Math.abs(past)) : null, over: im > top };
  }

  function rangeMark(w, v, lo, hi, half) {
    if (!known(v) || !known(half) || half <= 0) return null;
    const c = (w - 1) / 2, x = (q) => clamp(c + q / half * (c - 1), 1, w - 2);
    return { c, at: x(v), lo: known(lo) && known(hi) ? x(lo) : null, hi: known(lo) && known(hi) ? x(hi) : null, over: Math.abs(v) > half };
  }

  const PLAIN = /[\s,]+(?:Class [A-C]\b.*|(?:American )?Depositary (?:Shares?|Receipts?).*|Common (?:Stock|Shares?|Units?).*|Ordinary Shares?.*|Registered Shares?.*|N\.?V\.?|S\.?A\.?|S\.?E\.?|A\/S|A\.?G\.?|PLC|plc|L\.?P\.?|Inc\.?|Incorporated|Corp\.?|Corporation|Co\.?|Company|Companies|Ltd\.?|Limited|Holdings?|Group|International|Technolog(?:y|ies)|Laboratories|Semiconductors?)$/;
  function plainName(name) {
    let n = String(name || "").trim().replace(/^The\s+(?=\S)/, "");
    for (let i = 0; i < 5; i++) {
      const cut = n.replace(PLAIN, "").replace(/(?:[\s,&-]|\sand)+$/i, "");
      if (cut === n || cut.length < 3) break;
      n = cut;
    }
    return n;
  }

  const pure = Object.freeze({ fitColumns, rowsThatFit, rowHeight, sortRows, holdOrder, grouped, numbered, impliedDay, impliedPast, rangeMark, plainName });
  if (typeof document === "undefined") { globalThis.__LuxTableTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.luxTable) return;
  const { h, s, F, isNum, DASH, fmtSigned } = UI;
  const { smooth, runs, halo, unpack, toneOf, hue, hot, f1 } = L;
  const COARSE = matchMedia("(pointer: coarse)"), CALM = matchMedia("(prefers-reduced-motion: reduce)");
  const LEFT = "Left the list; held while you read", SHIFTED = "Left this group; held while you read";
  const BARE = /^(?:Shift|Control|Alt|Meta|CapsLock)$/, VIEW = /^(?:Escape|\[|\]|\/)$/, WORK = /^(?:Enter| |Arrow(?:Up|Down|Left|Right)|Home|End|Delete|Backspace)$/, PRESS = "a, button, input, select, textarea, label, summary";
  let acted = { at: -Infinity, node: null, key: null }, keyed = false;
  function act(e) {
    if (!e.isTrusted || (e.type === "click" && (e.ctrlKey || e.metaKey || e.shiftKey))) return;
    let key = null;
    if (e.type === "keydown") {
      key = e.key;
      const mod = e.ctrlKey || e.metaKey || e.altKey;
      if (!mod && !BARE.test(key)) keyed = true;
      if (!VIEW.test(key) && (mod || !WORK.test(key) || e.target === document.body)) return;
    }
    acted = { at: performance.now(), node: e.target, key, left: e.target instanceof Element && e.target.closest(".lx-tr[data-gone]") !== null };
  }
  for (const type of ["click", "input", "keydown", "popstate"]) addEventListener(type, act, true);
  for (const type of ["pointerdown", "pointermove"]) addEventListener(type, (e) => { if (e.isTrusted && (type === "pointerdown" || e.pointerType === "mouse")) keyed = false; }, { capture: true, passive: true });

  function attr(node, name, value) {
    const v = value === null || value === undefined || value === "" ? null : String(value);
    if (node.getAttribute(name) === v) return;
    if (v === null) node.removeAttribute(name);
    else node.setAttribute(name, v);
  }

  let turn = 0;
  function put(node, value, tone) {
    const t = value === null || value === undefined || value === "" ? DASH : String(value), was = node.lxV;
    if (tone !== undefined) attr(node, "data-tone", tone === "flat" ? null : tone);
    if (was === t) return;
    const at = performance.now(), held = at - (node.lxAt || at);
    node.textContent = t;
    node.lxV = t;
    node.lxAt = at;
    if (was === undefined || was === DASH || t === DASH || held < HOLD_MS) return;
    turn ^= 1;
    node.dataset.chg = turn ? "a" : "b";
    clearTimeout(node.lxT);
    node.lxT = setTimeout(() => { delete node.dataset.chg; }, CALM.matches ? STILL_MS : FLASH_MS);
  }

  const why = (node, text) => attr(node, "title", text);

  function table(host, o) {
    const body = h("div", { class: "lx-tb", role: "rowgroup" }), head = h("div", { class: "lx-tr lx-th", role: "row" });
    const root = h("div", { class: "lx-table", role: "table", "aria-label": o.label || null }, h("div", { class: "lx-tg", role: "rowgroup" }, head), body);
    host.append(root);
    const made = new Map(), order = { key: o.sort || null, first: o.first || null }, since = o.note || h("span", { class: "lx-since", "aria-live": "polite" });
    let rows = [], every = null, cols = [], sig = "", said = "", raf = 0, painted = [], last = null, held = null, over = false, born = null, sized = null, lost = null, idle = null, waiting = 0, limit = null, freed = -Infinity;
    const may = () => (typeof o.hold === "function" ? o.hold() : o.hold) !== false;
    const still = () => may() && born !== null && performance.now() - born > HOLD_MS && (over || (keyed && Boolean(body.querySelector(":focus-visible"))));
    const gone = (m) => Boolean(lost && lost.has(m.id));

    function asked() {
      const t = acted.node instanceof Element ? acted.node : null;
      if (performance.now() - freed < ASK_MS) return true;
      if (performance.now() - acted.at >= ASK_MS) return false;
      if (!t || !body.contains(t) || (acted.key !== null && VIEW.test(acted.key))) return true;
      return acted.key === null && !acted.left && t.closest(PRESS) !== null;
    }

    const heads = () => cols.map((c) => {
      const cls = "lx-tc" + (c.l ? " is-l" : ""), sorts = o.sorts && c.by;
      const mark = sorts && order.key === c.k ? (order.first === "asc" ? "ascending" : "descending") : null;
      return h("span", { class: cls, role: "columnheader", "data-k": c.k, "aria-sort": mark, "aria-label": c.t || null, title: c.said || null },
        sorts ? h("button", { type: "button", class: "lx-ts", onclick: () => press(c) }, c.t) : c.t);
    });

    function press(c) {
      const first = c.first || "desc";
      if (order.key !== c.k) { order.key = c.k; order.first = first; }
      else if (order.first === first) order.first = first === "desc" ? "asc" : "desc";
      else { order.key = null; order.first = null; }
      held = null;
      paint();
      const again = head.querySelector('[data-k="' + c.k + '"] button');
      if (again) again.focus();
      if (o.sorted) o.sorted(order.key, order.first);
    }

    function sorted() {
      const c = order.key && cols.concat(o.cols).find((x) => x && x.k === order.key && x.by);
      return c ? sortRows(rows, c.by, order.first || c.first || "desc") : rows;
    }

    function reading() {
      let at = -1;
      [...body.children].forEach((el, i) => { if (el.matches(":hover") || (keyed && el.querySelector(":focus-visible"))) at = i; });
      return at;
    }

    function inOrder() {
      const now = sorted(), keys = grouped(now, o.key), hold = held && still(), at = new Map(now.map((r, i) => [keys[i], r])), more = new Map();
      if (hold && every) grouped(every, o.key).forEach((k, i) => { if (!at.has(k)) more.set(k, every[i]); });
      const has = (k) => at.has(k) || more.has(k), same = hold ? held.filter(has).length : 0;
      if (!hold || !same || same * 2 < held.length - (lost ? lost.size : 0)) { held = keys; lost = null; idle = null; waiting = 0; return [now, keys, null]; }
      const row = (k) => at.get(k) || more.get(k) || made.get(k).r;
      held = holdOrder(held, keys, (k) => at.has(k) || made.has(k), reading(), (k) => row(k).band !== undefined);
      const seq = held.map(row);
      const have = new Set(seq.map(o.key)), there = new Set(now.concat(every || []).map(o.key));
      lost = new Map(held.filter((k) => !has(k)).map((k) => [k, there.has(o.key(made.get(k).r)) ? SHIFTED : LEFT]));
      idle = new Set(held.filter((k) => more.has(k)));
      waiting = now.filter((r) => r.band === undefined && !have.has(o.key(r))).length;
      return [seq, held, new Map(keys.map((k, i) => [k, i]))];
    }

    function build(r) {
      if (r.band !== undefined) {
        const el = h("div", { class: "lx-band", role: "row" }, h("span", { role: "cell", class: "lx-band-c" }, h("b"), h("span")));
        return { el, cells: null, r };
      }
      const cells = cols.map((c) => h("span", { class: "lx-tc" + (c.l ? " is-l" : ""), role: "cell", "data-k": c.k }));
      const el = h("div", { class: "lx-tr", role: "row" }, cells), m = { el, cells, r };
      const lead = cells[Math.max(0, cols.findIndex((c) => c.lead))];
      if (lead) lead.dataset.lead = "";
      const to = o.href ? o.href(r) : null;
      if (to || o.pick) {
        const go = h(to ? "a" : "button", { class: "lx-go", href: to, type: to ? null : "button" });
        if (o.pick) go.addEventListener("click", (e) => { if ((to || !gone(m)) && o.pick(m.r, e) === true) e.preventDefault(); });
        go.addEventListener("keydown", (e) => step(e, go));
        lead.append(go);
        m.go = go;
      }
      if (o.peek) {
        const show = () => o.peek(gone(m) ? null : m.r, el), off = () => o.peek(null, el);
        el.addEventListener("pointerenter", show);
        el.addEventListener("pointerleave", off);
        el.addEventListener("focusin", show);
        el.addEventListener("focusout", off);
      }
      return m;
    }

    function step(e, from) {
      const all = [...body.querySelectorAll(".lx-go")], i = all.indexOf(from);
      const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
      if (to === null || !all[to]) return;
      e.preventDefault();
      all[to].focus();
    }

    function rove(at) {
      if (!o.rove) return;
      const all = [...body.children], own = at || all.find((el) => el.contains(document.activeElement)) || all.find((el) => el.lxOn) || all[0];
      for (const el of all) {
        const on = el === own, set = el.querySelectorAll("a, button");
        if (el.lxOn === on && el.lxC === set.length) continue;
        el.lxOn = on;
        el.lxC = set.length;
        for (const b of set) b.tabIndex = on ? 0 : -1;
      }
    }

    function places(want) {
      if (CALM.matches || !made.size) return null;
      const at = new Map(want.filter((k) => made.has(k)).map((k, i) => [made.get(k).el, i]));
      let last = -1, moved = at.size !== want.length || at.size !== made.size;
      for (const el of body.children) if (at.has(el)) { if (at.get(el) < last) moved = true; last = at.get(el); }
      return moved ? new Map([...made].map(([k, m]) => [k, m.el.offsetTop])) : null;
    }

    function glide(want, from, reach) {
      for (const k of want) {
        const m = made.get(k), was = from.get(k);
        if (was === undefined) continue;
        const d = Math.max(-reach, Math.min(reach, was - m.el.offsetTop));
        if (d) m.el.animate([{ translate: "0 " + d + "px" }, { translate: "0 0" }], { duration: MOVE_MS, easing: EASE });
      }
    }

    function paint() {
      const W = root.clientWidth;
      if (!W) { last = null; return; }
      const coarse = COARSE.matches, tight = W < SMALL, next = fitColumns(typeof o.cols === "function" ? o.cols(W, coarse) : o.cols, W, tight ? TIGHT : GAP);
      root.classList.toggle("is-tight", tight);
      const key = next.map((c) => c.k + ":" + (c.w || c.min) + ":" + (c.t || "")).join("|"), mark = key + (order.key || "") + (order.first || "");
      const fresh = key !== sig;
      if (fresh) {
        sig = key;
        cols = next;
        root.style.setProperty("--cols", cols.map((c) => c.w || c.min + "px").join(" "));
      }
      if (mark !== said) {
        said = mark;
        head.replaceChildren(...heads());
        if (!o.note) head.children[Math.max(0, cols.findIndex((c) => c.lead))].append(since);
      }
      const [seq, ids, place] = inOrder(), hh = head.offsetHeight, cut = Math.min(o.most || Infinity, limit || Infinity);
      last = seq;
      if (o.count) o.count(Math.min(cut, seq.length));
      const H = host.clientHeight, fill = rows.length && !coarse ? o.fill : null, view = innerWidth + "x" + innerHeight;
      if (fill) {
        if (!(lost && sized === view)) {
          root.style.setProperty("--lx-row", rowHeight(H - (o.spare || 0), hh, Math.min(seq.length, cut), fill[0], fill[1]) + "px");
          sized = view;
        }
      } else if (sized !== null) {
        root.style.removeProperty("--lx-row");
        sized = null;
      }
      const rh = parseFloat(getComputedStyle(root).getPropertyValue("--lx-row")) || 26;
      let n = Math.min(cut, o.scroll ? seq.length : rowsThatFit(H, hh, rh, seq.length));
      while (n > 1 && n < seq.length && seq[n - 1].band !== undefined) n--;
      const list = seq.slice(0, n), shown = ids.slice(0, n);
      const wide = new Map([...head.children].map((c) => [c.dataset.k, c.clientWidth]));
      if (fresh) {
        for (const m of made.values()) m.el.remove();
        made.clear();
      }
      const keep = new Set(shown), from = places(shown);
      for (const [k, m] of made) if (!keep.has(k)) { m.el.remove(); made.delete(k); }
      list.forEach((r, i) => {
        const k = shown[i];
        let m = made.get(k);
        if (!m) made.set(k, m = build(r));
        m.id = k;
        m.r = r;
        if (m.cells) {
          const reason = (lost && lost.get(k)) || null, at = place ? place.get(k) : i;
          cols.forEach((c, j) => c.f(m.cells[j], r, { i: reason || at === undefined ? -1 : at, above: i ? list[i - 1] : null, w: wide.get(c.k) || 0, h: rh, coarse }));
          if (m.go && o.said) attr(m.go, "aria-label", o.said(r));
          if (o.on) attr(m.el, "data-on", o.on(r) ? "1" : null);
          if (o.mark) o.mark(m.el, r, i);
          attr(m.el, "data-gone", reason ? "1" : null);
          attr(m.el, "aria-description", reason);
          if (reason !== (m.reason || null)) { attr(m.el, "title", reason); m.reason = reason; }
          if (m.go && m.go.tagName === "BUTTON") attr(m.go, "aria-disabled", reason ? "true" : null);
        } else {
          put(m.el.firstChild.firstChild, r.band);
          put(m.el.firstChild.lastChild, r.note || "\u2060");
        }
        if (body.children[i] !== m.el) body.insertBefore(m.el, body.children[i] || null);
      });
      settle([...body.querySelectorAll(".lx-tf")], () => wide.get("t") || 0);
      if (from) glide(shown, from, H);
      rove();
      painted = lost ? list.filter((r, i) => !lost.has(shown[i]) && !idle.has(shown[i])) : list;
      const word = waiting ? F.int(waiting) + " new" : "";
      if (since.textContent !== word) since.textContent = word;
      if (!o.note && since.parentNode) {
        since.parentNode.classList.remove("is-cramped");
        if (word && since.scrollWidth > since.clientWidth) since.parentNode.classList.add("is-cramped");
      }
      if (born === null && painted.length) born = performance.now();
      if (o.fit) o.fit(painted.length, rows.length);
    }

    const ask = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
    if (window.ResizeObserver) new ResizeObserver(ask).observe(host);
    if (document.fonts) {
      const lettered = () => { set = 1; ask(); };
      if (document.fonts.status === "loading") document.fonts.ready.then(lettered);
      else if (!document.fonts.check("400 13px " + getComputedStyle(document.body).fontFamily)) document.fonts.addEventListener("loadingdone", lettered, { once: true });
    }
    COARSE.addEventListener("change", ask);
    body.addEventListener("pointerenter", (e) => { over = e.pointerType === "mouse"; });
    body.addEventListener("pointerleave", () => { if (over) { over = false; ask(); } });
    body.addEventListener("focusout", ask);
    body.addEventListener("focusin", (e) => { const row = e.target instanceof Element ? e.target.closest(".lx-tr") : null; if (row && row.parentNode === body) rove(row); });
    return Object.freeze({
      root, set(next, how = {}) {
        if (asked()) held = null;
        rows = Array.isArray(next) ? next : [];
        every = Array.isArray(how.all) ? how.all : null;
        limit = how.cap > 0 ? how.cap : null;
        paint();
      }, release() { held = null; freed = performance.now(); }, paint, ask,
      get shown() { return painted.length; }, get painted() { return painted; }, get rows() { return last || sorted(); }, get live() { return sorted(); }, order: () => ({ ...order }),
      sortBy(k, first) { order.key = k; order.first = first || null; held = null; paint(); },
    });
  }

  const box = (node, w, hh, key, draw) => {
    if (node.lxK === key) return;
    node.lxK = key;
    const svg = s("svg", { class: "lx-mk", width: w, height: hh, viewBox: `0 0 ${w} ${hh}`, "aria-hidden": "true", focusable: "false" });
    draw(svg);
    const held = node.querySelector(":scope > .lx-mk");
    if (held) held.replaceWith(svg);
    else node.append(svg);
  };

  const listed = new Set();
  let asking = false, set = 0;
  const assets = () => window.FlowsUI.asset || null;
  const firm = (t) => { const a = assets(), n = (a && (a.short ? a.short(t) : plainName(a.name(t)))) || ""; return n.toUpperCase() === t ? "" : n; };
  const firmSaid = (t, name) => { const n = name ? plainName(name) : firm(t); return n.toUpperCase() === t ? "" : n; };
  function names() {
    if (asking || !assets()) return;
    asking = true;
    assets().load().then(() => {
      const late = [...listed].filter((n) => n.isConnected);
      for (const n of late) n.lxF = firm(n.dataset.t);
      settle(late, (n) => n.parentNode.clientWidth);
      listed.clear();
    }).catch(() => {});
  }

  let held = null;
  const ruler = () => held || (held = document.createRange()), LONE = /^(?:Advanced|American|Applied|Bank|Canadian|Core|Digital|Direct|Eastern|Federal|First|General|Global|International|Johnson|Live|National|New|Northern|Royal|Southern|Space|Standard|Super|Texas|Union|United|Universal|Western|World)$/;
  const shorter = (text) => text.split(" ").slice(0, -1).join(" ").replace(/(?:\s+(?:of|and|the|&|de))+$/i, "");

  function settle(nodes, width) {
    const due = nodes.filter((n) => n.lxF !== undefined).map((n) => [n, n.lxF + "|" + width(n) + "|" + set]).filter(([n, at]) => n.lxS !== at), long = [];
    for (const [n, at] of due) {
      n.lxS = at;
      if (n.textContent !== n.lxF) n.textContent = n.lxF;
      if (plainName(n.lxF) !== n.lxF) long.push(n);
    }
    const over = (list) => { const cut = list.map((n) => { const r = ruler(); r.selectNodeContents(n); return r.getBoundingClientRect().width > n.getBoundingClientRect().width + 0.05; }); return list.filter((_, i) => cut[i]); };
    for (const n of over(long)) n.textContent = plainName(n.lxF);
    let open = due.map(([n]) => n).filter((n) => n.textContent.includes(" "));
    for (let pass = 0; pass < 5 && open.length; pass++) {
      open = over(open).filter((n) => n.textContent.includes(" ") && !LONE.test(shorter(n.textContent)));
      for (const n of open) n.textContent = shorter(n.textContent);
    }
  }

  function name(node, r, c, o = {}) {
    if (node.lxN === r.t) return;
    node.lxN = r.t;
    const go = node.querySelector(".lx-go"), mark = o.mark !== false && assets() ? assets().mark(r.t, { size: o.size || 18 }) : null;
    const small = o.firm === false ? null : h("small", { class: "lx-tf", "data-t": r.t }, firmSaid(r.t, r.name));
    node.replaceChildren(...[go, mark, h("b", { class: "lx-tk" }, r.t), small].filter(Boolean));
    if (small) small.lxF = small.textContent;
    if (small && !small.textContent) listed.add(small);
    if (mark || small) names();
  }

  const cell = {
    rank: () => ({ k: "i", t: "", min: 18, w: "18px", f: (n, r, c) => put(n, c.i < 0 ? null : String(r.r || c.i + 1)) }),
    name: (o = {}) => ({ k: "t", t: "Name", l: true, lead: true, min: o.min || 64, w: `minmax(${o.min || 64}px, ${o.fr || 1}fr)`, by: (r) => r.t, first: "asc", f: (n, r, c) => name(n, r, c, o) }),
    price: (get = (r) => r.px, o = {}) => ({ k: "px", t: "Last", min: 56, by: (r) => isNum(get(r)), ...o, f: (n, r) => put(n, get(r) === null ? null : F.px(get(r), 2)) }),
    day: (get = (r) => r.chg, o = {}) => ({ k: "chg", t: "Day", min: 54, by: (r) => isNum(get(r)), ...o, f: (n, r) => { const v = isNum(get(r)); put(n, v === null ? null : F.pct(v, 2, true), toneOf(v)); } }),
    money: (get, o = {}) => ({ k: "net", t: "Net premium", min: 72, by: (r) => isNum(get(r)), ...o, f: (n, r) => { const v = isNum(get(r)); put(n, v === null ? null : F.money(v, true), toneOf(v)); } }),
    text: (get, o = {}) => ({ k: "x", t: "", min: 40, ...o, f: (n, r) => { put(n, get(r), o.tone ? toneOf(o.by(r)) : undefined); if (o.why) why(n, o.why(r)); } }),
    score: (get = (r) => r.s, o = {}) => ({ k: "s", t: "Score", min: 40, by: (r) => isNum(get(r)), ...o, f: (n, r) => { const v = isNum(get(r)); put(n, v === null ? null : fmtSigned(Math.round(v)), o.sided ? null : toneOf(v)); } }),

    spark: (get, o = {}) => ({
      k: "sp", t: "42 sessions", min: 72, w: `minmax(72px, ${o.fr || 1.4}fr)`, ...o,
      f(n, r, c) {
        const d = get(r) || {}, vs = (d.values || (d.packed ? unpack(d.packed) : [])).map(isNum), known = vs.filter((v) => v !== null);
        const key = [c.w, c.h, d.packed || vs.join(), d.ref, d.tone].join("|");
        if (known.length < 2) { n.lxK = null; put(n, null); why(n, o.none || "No closes for this name"); return; }
        if (n.lxV === DASH) { n.textContent = ""; n.lxV = undefined; why(n, null); }
        box(n, c.w, c.h, key, (svg) => {
          const all = known.concat(isNum(d.ref) === null ? [] : [d.ref]), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
          const X = (i) => 1 + i / (vs.length - 1) * (c.w - 8), Y = (v) => 5 + (hi - v) / span * (c.h - 10), parts = runs(vs.map((v, i) => (v === null ? null : [X(i), Y(v)]))), last = parts[parts.length - 1], e = last[last.length - 1], path = parts.filter((r) => r.length > 1).map(smooth).join("");
          if (isNum(d.ref) !== null) s("path", { class: "lx-ref", d: "M0 " + f1(Y(d.ref)) + "H" + c.w }, svg);
          halo(svg, path, { tone: "white", w: 1.1, k: 0.25 });
          s("path", { d: path, fill: "none", stroke: hot("white"), "stroke-width": 1.1, "stroke-linejoin": "round" }, svg);
          s("circle", { class: "lx-halo", cx: f1(e[0]), cy: f1(e[1]), r: 4, fill: hue(d.tone || "white"), "fill-opacity": 0.22 }, svg);
          s("circle", { cx: f1(e[0]), cy: f1(e[1]), r: 1.8, fill: hot(d.tone || "white") }, svg);
        });
      },
    }),

    share: (get, o = {}) => ({
      k: "sh", t: "", min: 76, w: "minmax(76px, 0.7fr)", ...o, by: o.by || ((r) => isNum((get(r) || {}).v)),
      f(n, r, c) {
        const d = get(r) || {}, v = isNum(d.v), say = d.text === undefined ? (v === null ? null : F.pct(v, 0)) : d.text;
        if (!n.lxS) { n.lxS = h("span", { class: "lx-tv" }); n.append(n.lxS); n.classList.add("is-pair"); }
        put(n.lxS, v === null ? null : say);
        why(n, v === null ? d.why || "Not on this row" : d.said);
        const w = Math.max(16, c.w - Math.max(ROOM, o.room || 0)), y = Math.round(c.h / 2) + 0.5;
        box(n, w, c.h, v === null ? "none" : [w, c.h, v, d.mark].join("|"), (svg) => {
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${w}M0.5 ${y - 3}V${y}M${w - 0.5} ${y - 3}V${y}` }, svg);
          if (v === null) return;
          const at = clamp(v, 0, 1) * (w - 2) + 1;
          s("path", { d: `M0 ${y}H${f1(at)}`, stroke: hue("white"), "stroke-opacity": 0.55, "stroke-width": 1.4, fill: "none" }, svg);
          if (known(d.mark)) s("path", { class: "lx-rule-r", d: `M${f1(clamp(d.mark, 0, 1) * (w - 2) + 1)} ${y - 5}V${y}` }, svg);
          s("path", { class: "lx-halo", d: `M${f1(at)} ${y - 6}V${y}`, stroke: hue("white"), "stroke-width": 5, "stroke-opacity": 0.16, fill: "none" }, svg);
          s("path", { d: `M${f1(at)} ${y - 6}V${y}`, stroke: hot("white"), "stroke-width": 1.8, fill: "none" }, svg);
        });
      },
    }),

    bar: (get, o = {}) => ({
      k: "br", t: "", min: 76, w: "minmax(76px, 0.8fr)", ...o, by: o.by || ((r) => isNum((get(r) || {}).v)),
      f(n, r, c) {
        const d = get(r) || {}, v = isNum(d.v), y = Math.round(c.h / 2) + 0.5, w = Math.max(0, c.w - Math.max(ROOM, o.room || 0));
        if (!n.lxS) { n.lxS = h("span", { class: "lx-tv" }); n.append(n.lxS); n.classList.add("is-pair"); }
        put(n.lxS, d.text === undefined ? (v === null ? null : F.pct(v, 0)) : d.text);
        why(n, v === null ? d.why || "Not on this row" : d.said);
        box(n, w, c.h, [w, c.h, v, d.mark, d.tone].join("|"), (svg) => {
          if (w < 12) return;
          s("path", { class: "lx-hair", d: `M0 ${y}H${w}` }, svg);
          if (v === null) return;
          const k = Math.min(1, Math.abs(v)), end = Math.max(1.5, k * w), tone = d.tone || "white";
          if (known(d.mark)) s("path", { class: "lx-rule-r", d: `M${f1(clamp(d.mark, 0, 1) * (w - 1) + 0.5)} ${y - 5}V${y + 5}` }, svg);
          halo(svg, `M0 ${y}H${f1(end)}`, { tone, w: 1.8, k: 0.25 + 0.75 * k, cap: "butt" });
          s("path", { d: `M0 ${y}H${f1(end)}`, stroke: hot(tone), "stroke-width": 2, "stroke-opacity": f1(0.45 + 0.55 * k), fill: "none" }, svg);
        });
      },
    }),

    implied: (get, o = {}) => ({
      k: "z", t: "Implied day", said: "Today's move inside the one-day move options implied", min: 72, w: "minmax(72px, 0.8fr)", ...o,
      by: o.by || ((r) => { const d = get(r) || {}; return known(d.v) && known(d.im) && d.im > 0 ? Math.abs(d.v / d.im) : null; }),
      f(n, r, c) {
        const d = get(r) || {}, m = impliedDay(c.w, d.v, d.im, o.lim), y = Math.round(c.h / 2) + 0.5;
        why(n, m ? "Moved " + F.px(Math.abs(m.z), 1) + " of its " + (o.unit || "one-day implied move") : d.why || "No implied volatility for this name");
        box(n, c.w, c.h, m ? [c.w, c.h, d.v, d.im].join("|") : "none" + c.w, (svg) => {
          if (!m) { s("text", { class: "lx-tx-3", x: c.w, y: f1(y + 3.5), "text-anchor": "end", text: DASH }, svg); return; }
          const tone = toneOf(d.v), base = Math.round(m.c) + 0.5;
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}M${base} ${y - 3}V${y + 3}` }, svg);
          s("path", { d: `M${f1(m.lo + 3)} ${y - 5}h-3v10h3M${f1(m.hi - 3)} ${y - 5}h3v10h-3`, fill: "none", stroke: "var(--label-2)", "stroke-width": 1 }, svg);
          s("path", { d: `M${base} ${y}H${f1(m.at)}`, stroke: hue(tone), "stroke-width": 1.6, fill: "none" }, svg);
          s("path", { class: "lx-halo", d: `M${f1(m.at)} ${y - 5}V${y + 5}`, stroke: hue(tone), "stroke-width": 6, "stroke-opacity": 0.2, fill: "none" }, svg);
          s("path", { d: `M${f1(m.at)} ${y - 5}V${y + 5}`, stroke: hot(tone), "stroke-width": 2, fill: "none" }, svg);
          if (m.past) s("path", { d: d.v > 0 ? `M${c.w - 4} ${y - 3}l3 3l-3 3` : `M4 ${y - 3}l-3 3l3 3`, fill: "none", stroke: hot(tone), "stroke-width": 1.2 }, svg);
        });
      },
    }),

    range: (get, o = {}) => ({
      k: "rg", t: "Lean", l: true, min: 84, w: "minmax(84px, 1fr)", by: (r) => isNum((get(r) || {}).v), ...o,
      f(n, r, c) {
        const d = get(r) || {}, v = isNum(d.v), half = o.half || 1, m = v === null ? null : rangeMark(c.w, v, d.lo, d.hi, half), y = Math.round(c.h / 2) + 0.5;
        why(n, m ? d.said || (known(d.lo) && known(d.hi) ? "Between " + F.pct(d.lo, 0, true) + " and " + F.pct(d.hi, 0, true) : null) : d.why || "Not on this row");
        box(n, c.w, c.h, m ? [c.w, c.h, v, d.lo, d.hi].join("|") : "none" + c.w, (svg) => {
          if (!m) { s("text", { class: "lx-tx-3", x: c.w, y: f1(y + 3.5), "text-anchor": "end", text: DASH }, svg); return; }
          const tone = o.tone || toneOf(v), base = Math.round(m.c) + 0.5;
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}M${base} ${y - 3}V${y + 3}` }, svg);
          if (m.lo !== null) s("path", { d: `M${f1(m.lo + 3)} ${y - 5}h-3v10h3M${f1(m.hi - 3)} ${y - 5}h3v10h-3`, fill: "none", stroke: "var(--label-3)", "stroke-width": 1 }, svg);
          s("path", { d: `M${base} ${y}H${f1(m.at)}`, stroke: hue(tone), "stroke-width": 1.6, fill: "none" }, svg);
          s("path", { class: "lx-halo", d: `M${f1(m.at)} ${y - 5}V${y + 5}`, stroke: hue(tone), "stroke-width": 6, "stroke-opacity": 0.2, fill: "none" }, svg);
          s("path", { d: `M${f1(m.at)} ${y - 5}V${y + 5}`, stroke: hot(tone), "stroke-width": 2, fill: "none" }, svg);
        });
      },
    }),

    rug: (get, o = {}) => ({
      k: "rg", t: "Low to high", min: 84, w: "minmax(84px, 0.8fr)", ...o,
      by: o.by || ((r) => { const d = get(r) || {}, vs = (d.values || []).filter(known); return L.shareBelow(vs, vs[vs.length - 1]); }),
      f(n, r, c) {
        const d = get(r) || {}, vs = (d.values || []).filter(known), v = isNum(d.v) !== null ? d.v : vs.length ? vs[vs.length - 1] : null, off = vs.length < 3 || v === null;
        why(n, off ? d.why || "No history to place it in" : "At or above " + F.pct(L.shareBelow(vs, v), 0) + " of its " + vs.length + " " + (o.of || "closes"));
        box(n, c.w, c.h, off ? "none" + c.w : [c.w, c.h, v, vs.length, vs[0], vs[vs.length - 1]].join("|"), (svg) => {
          const up = clamp(Math.round(c.h * 0.36), 7, 12), y = Math.round((c.h + up) / 2) + 0.5;
          if (off) { s("text", { class: "lx-tx-3", x: c.w, y: f1(c.h / 2 + 4), "text-anchor": "end", text: DASH }, svg); return; }
          const lo = Math.min(...vs, v), hi = Math.max(...vs, v), X = (q) => 1 + (q - lo) / ((hi - lo) || 1) * (c.w - 3), by = ["", "", "", ""];
          for (const [px, k] of L.rugBins(vs, X)) by[Math.min(4, k) - 1] += "M" + (px + 0.5) + " " + y + "v" + -up;
          by.forEach((p, i) => { if (p) s("path", { class: "lx-rug", "data-n": i + 1, d: p }, svg); });
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}` }, svg);
          const at = Math.round(X(v)) + 0.5, line = `M${at} ${y}v${-up - 3}`;
          s("path", { class: "lx-halo", d: line, stroke: hue("white"), "stroke-width": 6, "stroke-opacity": 0.2, fill: "none" }, svg);
          s("path", { d: line, stroke: hot("white"), "stroke-width": 2, fill: "none" }, svg);
        });
      },
    }),

    report: (get, top, o = {}) => ({
      k: "im", t: "Implied, past", said: "The report move options imply, with the median past move inside", min: 84, w: "minmax(84px, 1.4fr)", ...o,
      f(n, r, c) {
        const d = get(r) || {}, m = impliedPast(c.w, d.im, d.past, top()), y = Math.round(c.h / 2) + 0.5;
        why(n, m ? "Options imply " + F.pct(d.im, 1) + " either way" + (m.past === null ? "" : "; the median past move was " + F.pct(Math.abs(d.past), 1)) : "No implied move for this report");
        box(n, c.w, c.h, m ? [c.w, c.h, d.im, d.past, top()].join("|") : "none" + c.w, (svg) => {
          s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}` }, svg);
          if (!m) return;
          if (m.past !== null) s("rect", { x: f1(m.c - m.past), y: y - 2, width: f1(Math.max(1, 2 * m.past)), height: 4, fill: hue("white"), "fill-opacity": 0.4 }, svg);
          s("path", { d: `M${f1(m.c - m.im + 3)} ${y - 5}h-3v10h3M${f1(m.c + m.im - 3)} ${y - 5}h3v10h-3`, fill: "none", stroke: hot("white"), "stroke-width": 1.2 }, svg);
          s("path", { class: "lx-rule-r", d: `M${Math.round(m.c) + 0.5} ${y - 2}V${y + 2}` }, svg);
        });
      },
    }),
  };

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxTable: Object.freeze({ table, cell: Object.freeze(cell), put, why, attr, box, firm, ...pure }) }));
})();
