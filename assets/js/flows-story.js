(() => {
  "use strict";

  const MIN = 60000, SESSION = 390, HALF_HOUR = 30 * MIN;
  const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
  const tidy = (text) => String(text).replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/(?:\s+(?:https?:\/\/|www\.)\S*)+$/i, "").replace(/\s+[-\u2013\u2014|:]+$/, "").trim() || String(text).trim();
  const toldSaid = (n) => (n > 2 ? "told " + n + " times" : n === 2 ? "told twice" : "");
  const bellOf = (iso) => Math.floor(Date.parse(iso) / HALF_HOUR) * HALF_HOUR;

  function stepOf(span) {
    for (const v of [25, 50, 100, 200, 500, 1000, 2000, 5000]) if (span / v <= 5) return v;
    return 10000;
  }

  function scaleOf(path, levels) {
    const all = path.bp.map(num).concat(levels).filter((v) => v !== null).concat(0), lo = Math.min(...all), hi = Math.max(...all), span = Math.max(80, hi - lo), mid = (lo + hi) / 2, pad = span * 0.1;
    const a = Math.min(lo, mid - span / 2) - pad, b = Math.max(hi, mid + span / 2) + pad, step = stepOf(b - a), ticks = [];
    for (let k = Math.ceil(a / step); k * step <= b; k++) ticks.push(k * step + 0);
    return { lo: a, hi: b, step, ticks };
  }

  function seats(xs, widths, W, gap = 8) {
    const out = [];
    let end = -Infinity;
    xs.forEach((x, i) => {
      const w = widths[i], at = Math.max(0, Math.min(W - w, x - w / 2));
      out.push(at >= end + gap ? at : null);
      if (out[i] !== null) end = at + w;
    });
    return out;
  }

  const inDay = (story, path) => { const t = Date.parse(story.from), a = Date.parse(path.from); return t <= a + path.m[path.m.length - 1] * MIN; };
  const best = (heads, moved) => { const i = moved ? heads.findIndex((x) => x.id === moved.id) : -1; return i >= 0 ? i : Math.max(0, heads.findIndex((x) => x.line)); };
  const reasonOf = (story, path, bell) => {
    if (story.wait) return "Not measured yet.";
    const k = path ? path.bp.findIndex((v) => num(v) !== null) : -1, told = Date.parse(story.from);
    if (k < 0) return "The stored prices do not measure it.";
    if (told < bell) return "The day\u2019s first price came too late to measure it.";
    return told < Date.parse(path.from) + Math.round(path.m[k] * 60) * 1000 ? "No price of the day was stored before it." : "The move came on both sides of it.";
  };
  const heavy = (x) => x.class === "major" || x.class === "real";
  const coneAt = (path, level, minutes, way) => (num(path.usual) === null ? null : ((1 + level / 10000) * Math.exp(way * Math.log1p(path.usual / 10000) * Math.sqrt(Math.max(0, minutes) / SESSION)) - 1) * 10000);
  const beheld = (J, measured) => (J.moved && measured(J.moved) ? J.moved : J.heads.find((x) => heavy(x) && !x.line) || null);
  const workings = (path) => {
    const own = path ? path.bp.map(num).filter((v) => v !== null).pop() : undefined, whole = path ? num(path.whole) : null;
    return own === undefined || whole === null ? null : { at: Date.parse(path.from) + Math.round(path.m[path.m.length - 1] * 60) * 1000, whole: whole / 10000, own: own / 10000, market: (1 + whole / 10000) / (1 + own / 10000) - 1, usual: num(path.usual) === null ? null : path.usual / 10000 };
  };
  const pure = Object.freeze({ tidy, toldSaid, bellOf, stepOf, scaleOf, seats, inDay, best, reasonOf, coneAt, beheld, workings });
  if (typeof document === "undefined") { globalThis.__StoryTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux;
  if (!L || UI.story) return;
  const { h, s, F, DASH } = UI, { stage, svgIn, beam, point, pathOf, toneOf, fade, clip, facts, nextId, clamp, f1, judged, measured, toldAt, readAt, splitOf, afterShare, litTone, split } = L;
  const src = document.querySelector('i[data-defer="story"][data-css]');
  const styled = new Promise((done) => {
    if (!src) { done(); return; }
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = src.dataset.css; l.onload = l.onerror = () => done();
    document.head.append(l);
  });
  const signed = (bp) => F.pct(bp / 10000, 2, true), clock = (iso) => F.time(iso, false);
  const ringsAt = (session, path) => { const o = session ? F.open(session) : null; return o === null ? bellOf(path.from) : Date.parse(session + "T00:00:00+03:00") + o * MIN; };
  const kindSaid = (x) => x.word || "Headline";
  const quiet = (x) => [x.word, toldSaid(x.n)].filter(Boolean).join(", ");

  function lineOf(x, path) {
    const m = measured(x), box = h("span", { class: "hl-l" });
    if (!m) return null;
    const pic = path && inDay(x, path) ? h("span", { class: "hl-p lx-plot" }) : null;
    box.append(...[pic, h("span", { class: "hl-s" }, m.said)].filter(Boolean));
    if (pic) requestAnimationFrame(() => { if (pic.isConnected) split(pic, { path, at: x.from, line: m }); });
    return box;
  }

  function beside(block, o = {}) {
    const J = judged(block, o.session || null);
    if (!J) return null;
    const x = beheld(J, measured);
    if (!x) return J.none && o.past === true && !o.report ? h("p", { class: "hl-none" }, J.none.said) : null;
    return h(o.href ? "a" : "div", { class: "hl", "data-class": x.class, href: o.href ? o.href + "=" + encodeURIComponent(x.id) : null }, h("p", { class: "hl-k" }, h("b", null, kindSaid(x)), h("time", { datetime: x.from }, toldAt(x.from, J.session)), toldSaid(x.n) ? h("span", null, toldSaid(x.n)) : null), h("p", { class: "hl-h" }, tidy(x.h)), lineOf(x, J.path));
  }

  function plot(host, S, o) {
    return stage(host, (el, W, H) => {
      const { path, heads } = S, here = heads.filter((x) => inDay(x, path)), on = S.on === null ? null : heads[S.on], cut = on && inDay(on, path) ? splitOf(path, on.from) : null, m = on ? measured(on) : null, tone = litTone(m);
      const bell = ringsAt(S.block.session, path), from = (Date.parse(path.from) - bell) / MIN, last = path.m[path.m.length - 1], span = Math.max(path.span || SESSION, from + last), dawn = Boolean(cut) && Date.parse(on.from) < bell, seat = !cut ? null : dawn ? [-from, 0] : cut.node, level = seat ? seat[1] : null;
      const born = !cut ? null : dawn ? -from : cut.since, cone = (t, way) => coneAt(path, level, dawn ? SESSION : t - born, way), far = !m || level === null ? null : cone(last, m.after < 0 ? -1 : 1);
      const sc = scaleOf(path, far === null ? [] : [far]), right = 46, top = 40, base = H - 22, x = (m) => (from + m) / span * (W - right), y = (v) => top + (sc.hi - v) / (sc.hi - sc.lo) * (base - top);
      const svg = svgIn(el, W, H, S.ticker + " on its own through the session, with its headlines."), pts = path.m.map((m, i) => [m, num(path.bp[i])]).filter((q) => q[1] !== null), draw = (list) => pathOf(list.map(([m, v]) => [x(m), y(v)]));
      for (const v of sc.ticks) {
        s("path", { class: v === 0 ? "lx-rule-l" : "lx-hair", d: `M0 ${Math.round(y(v)) + 0.5}H${W - right}` }, svg);
        s("text", { class: "lx-tx-3", x: W, y: f1(y(v) + 4), "text-anchor": "end", text: v === 0 ? "0" : F.pct(v / 10000, sc.step < 100 ? 2 : 0, true) }, svg);
      }
      const hour = 60 * MIN, wide = (W - right) / (span / 60) < 52 ? 2 : 1;
      for (let t = Math.ceil(bell / hour) * hour, i = 0; t <= bell + span * MIN; t += hour, i++) if (i % wide === 0) { const px = x((t - Date.parse(path.from)) / MIN); if (px < W - right - 14) s("text", { class: "lx-tx-3", x: f1(px), y: H - 5, "text-anchor": px < 16 ? "start" : "middle", text: clock(t) }, svg); }
      if (far !== null) {
        const steps = dawn ? [0, 1] : Array.from({ length: 25 }, (_, i) => (i / 24) ** 2), edge = (way) => steps.map((q) => born + q * (last - born)).map((t) => [x(t), y(cone(t, way))]), up = edge(1), down = edge(-1), g = s("g", { "clip-path": clip(svg, 0, top, W - right, base - top) }, svg);
        s("path", { class: "hl-usual", d: pathOf([...up, ...down.reverse()]) + "Z" }, g);
        for (const e of [up, edge(-1)]) s("path", { class: "hl-edge", d: pathOf(e) }, g);
      }
      if (cut) {
        if (cut.before.length > 1) s("path", { class: "lx-split-b", d: draw(cut.before) }, svg);
        if (cut.after.length > 1) {
          const k = m ? 0.35 + 0.65 * afterShare(m) : 0.4, ends = cut.after.filter((q) => !dawn || q[0] > seat[0]), rising = m && m.after > 0;
          s("path", { class: "hl-lit", fill: fade(svg, tone, rising ? 0.26 * k : 0, rising ? 0 : 0.26 * k, nextId("hl")), d: draw([...ends, [ends[ends.length - 1][0], level], [ends[0][0], level]]) + "Z" }, svg);
          beam(svg, draw(cut.after), { tone, w: 1.8, k });
        }
      } else beam(svg, draw(pts), { tone: "white", w: 1.4, k: 0.35 });
      const end = pts[pts.length - 1], place = here.map((q) => clamp((Date.parse(q.from) - Date.parse(path.from)) / MIN, -from, last)).map((v) => x(v)), order = here.map((_, i) => i).sort((a, b) => place[a] - place[b]);
      const words = order.map((i) => kindSaid(here[i])), wides = words.map((w) => w.length * 6.4 + 4), first = on ? order.findIndex((i) => here[i] === on) : -1, rest = order.map((_, i) => i).filter((i) => i !== first), kept = seats(rest.map((i) => place[order[i]]), rest.map((i) => wides[i]), W - right);
      const broad = first < 0 ? 0 : Math.max(wides[first], 58), post = first < 0 ? 0 : clamp(place[order[first]] - broad / 2, 0, W - right - broad);
      order.forEach((i, n) => {
        const q = here[i], lit = q === on, px = place[i], node = splitOf(path, q.from), py = y(node ? node.node[1] : 0);
        s("path", { class: lit ? "hl-at" : "lx-hair", d: `M${Math.round(px) + 0.5} ${lit ? 32 : 24}V${base}` }, svg);
        if (!lit && px >= x(pts[0][0])) point(svg, px, py, { tone: "white", r: 2, k: q.class === "major" ? 0.8 : 0.25 });
        const seat = lit ? post : kept[rest.indexOf(n)], clash = !lit && on && seat !== null && Math.abs(px - place[here.indexOf(on)]) < (wides[n] + 64) / 2;
        if (seat === null || clash) return;
        s("text", { class: lit ? "lx-tx-1" : "lx-tx-3", x: f1(seat), y: 11, text: words[n] }, svg);
        if (lit) s("text", { class: "lx-tx-2", x: f1(seat), y: 26, text: Date.parse(q.from) < bell ? "before the bell" : F.time(q.from) }, svg);
      });
      if (pts[0][0] === 0 && x(0) > 6) s("path", { class: "hl-gap", d: `M0 ${f1(y(0))}L${f1(x(0))} ${f1(y(pts[0][1]))}` }, svg);
      if (m) for (const [a, b, said, v, hued] of [[x(-from), post - 8, "Before it", m.before, toneOf(m.before)], [post + broad + 8, x(last), "After it", m.after, tone]]) {
        if (num(v) === null || b - a < 66) continue;
        const text = s("text", { class: "lx-tx-3", x: f1((a + b) / 2), y: 33, "text-anchor": "middle", text: b - a < 140 ? "" : said }, svg);
        s("tspan", { class: "hl-v", dx: b - a < 140 ? 0 : 6, "data-tone": hued, text: F.pct(v, 1, true) }, text);
      }
      if (cut) point(svg, x(seat[0]), y(level), { tone: "white", r: 3, k: 1 });
      point(svg, x(end[0]), y(end[1]), { tone: cut ? tone : "white", r: 2.4, k: 0.9 });
      if (W - right - x(end[0]) > 48) s("text", { class: "lx-tx-1", x: f1(x(end[0]) + 8), y: f1(y(end[1]) + 4), text: signed(end[1]) }, svg);

      const g = s("g", { "aria-hidden": "true" }, svg);
      const say = (i) => F.time(readAt(path, pts[i][0])) + ": " + signed(pts[i][1]) + " on its own.";
      const read = (i) => { g.replaceChildren(); if (i === null) { o.say(null); return; } const [mm, v] = pts[i]; s("path", { class: "lx-rule-r", d: `M${Math.round(x(mm)) + 0.5} ${top - 8}V${base}` }, g); point(g, x(mm), y(v), { tone: "white", r: 2.4, k: 0.8 }); o.say(say(i)); };
      const spot = (e) => { const r = svg.getBoundingClientRect(); return (e.clientX - r.left) * W / r.width; };
      let at = null;
      const go = (i) => { if (i === at) return; at = i; if (i === null) svg.removeAttribute("data-esc"); else svg.dataset.esc = "first"; read(i); };
      const near = (e) => { const px = spot(e); let b = 0; pts.forEach((q, i) => { if (Math.abs(x(q[0]) - px) < Math.abs(x(pts[b][0]) - px)) b = i; }); go(b); };
      svg.addEventListener("pointermove", near);
      svg.addEventListener("pointerdown", near);
      svg.addEventListener("pointerleave", () => go(null));
      svg.addEventListener("blur", () => go(null));
      svg.tabIndex = 0;
      svg.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0, n = pts.length - 1;
        if (!d && e.key !== "Home" && e.key !== "End" && (e.key !== "Escape" || at === null)) return;
        e.preventDefault();
        if (e.key === "Escape") { e.stopPropagation(); go(null); return; }
        go(e.key === "Home" ? 0 : e.key === "End" || at === null ? n : clamp(at + d * (e.shiftKey ? 10 : 1), 0, n));
        UI.announce(say(at));
      });
      svg.addEventListener("click", (e) => { const px = spot(e); let b = -1; place.forEach((q, i) => { if (Math.abs(q - px) < 22 && (b < 0 || Math.abs(q - px) < Math.abs(place[b] - px))) b = i; }); if (b >= 0) o.pick(heads.indexOf(here[b])); });
    });
  }

  function sheet(host, raw) {
    const S = { ticker: raw.ticker, on: null, id: raw.pick || null, heads: [], path: null, block: raw.judge || null, past: null, lost: false };
    const say = h("p", { class: "ls-say hl-say" }), pic = h("div", { class: "lx-plot hl-plot" }), key = h("p", { class: "ls-key hl-key" }), list = h("div", { class: "hl-list" }), work = h("div", { class: "hl-f" }), left = h("section", { class: "hl-c" }, pic, key), root = h("div", { class: "hl-b" }, left, list);
    const word = (whole) => {
      const J = judged(S.block), x = S.on === null ? null : S.heads[S.on], m = x ? measured(x) : null;
      if (m) return (whole || !S.path ? kindSaid(x) + ", " + toldAt(x.from, J.session) + ". " : "") + m.said;
      if (x) return kindSaid(x) + ", " + toldAt(x.from, J.session) + ". " + reasonOf(x, S.path, S.path ? ringsAt(J.session, S.path) : null);
      return J && J.none ? J.none.said : J ? "No headline of the session is matched to it." : S.lost ? "The headlines could not be read." : S.block && S.block.status !== "pending" ? "No fresh reading of the day\u2019s headlines." : "The day\u2019s headlines are not judged yet.";
    };
    const tell = (t) => { say.textContent = t || word(); say.toggleAttribute("data-on", Boolean(t)); };
    const pick = (i, focus) => { S.id = S.heads[i].id; paint(); if (focus) { const b = list.querySelector('[data-i="' + i + '"]'); if (b) b.focus({ preventScroll: true }); } UI.announce(word(true)); };

    function row(x, i) {
      const live = i !== null, inside = [h("time", { class: "hl-t", datetime: x.from }, live ? clock(x.from) : F.day(x.day), live && F.trtDay(x.from) !== S.block.session ? h("span", null, F.day(F.trtDay(x.from))) : null), h("span", { class: "hl-w" }, h("span", { class: "hl-h" }, tidy(x.h)), h("span", { class: "hl-q" }, quiet(x) ? h("span", { class: "hl-kd" }, quiet(x)) : null, measured(x) || !live && x.line ? h("span", { class: "hl-s" }, (measured(x) || x.line).said) : null))];
      if (!live) return h("li", { "data-class": x.class }, h("div", { class: "hl-i" }, inside));
      return h("li", { "data-class": x.class }, h("button", { type: "button", class: "hl-i", "data-i": String(i), "aria-pressed": String(S.on === i), onclick: () => pick(i, true) }, inside));
    }

    function paint() {
      const J = judged(S.block);
      S.heads = J ? J.heads : [];
      S.path = J ? J.path : null;
      const held = S.heads.findIndex((x) => x.id === S.id), sum = workings(S.path);
      S.on = held >= 0 ? held : S.heads.length ? best(S.heads, J.moved) : null;
      const old = (S.past || []).filter((x) => !S.heads.some((y) => y.id === x.id)), today = S.heads.length ? h("ul", { class: "hl-ul" }, S.heads.map((x, i) => row(x, i))) : null;
      if (sum) facts(work, [{ k: "Day to " + clock(sum.at), v: F.pct(sum.whole, 2, true), tone: toneOf(sum.whole) }, { k: "Market\u2019s part", v: F.pct(sum.market, 2, true) }, { k: "On its own", v: F.pct(sum.own, 2, true), tone: toneOf(sum.own) }, sum.usual === null ? null : { k: "Its usual day", v: "\u00b1" + F.pct(sum.usual, 1) }]);
      list.replaceChildren(...[sum ? work : null, today ? h("h3", { class: "hl-g" }, F.day(J.session)) : null, today, old.length ? h("h3", { class: "hl-g" }, today ? "Before that" : "Thirty days") : null, old.length ? h("ul", { class: "hl-ul" }, old.map((x) => row(x, null))) : null,
        !today && !old.length && S.past ? h("p", { class: "ls-none" }, J ? "No earlier headline is stored for it." : "No headline is stored for it.") : null].filter(Boolean));
      left.hidden = !S.path;
      root.toggleAttribute("data-bare", !S.path);
      tell(null);
      if (S.path) { const x = S.on === null ? null : S.heads[S.on]; key.textContent = "Its move since " + (S.path.close ? F.day(S.path.close) + "\u2019s close" : "the last close") + ", the market\u2019s part taken out." + (!x || !measured(x) ? "" : Date.parse(x.from) < ringsAt(J.session, S.path) ? (S.path.usual ? " The band is its usual day." : "") : S.path.usual ? " The cone is its usual move over the same time." : ""); plot(pic, S, { say: tell, pick: (i) => pick(i) }); }
    }

    host.replaceChildren(say, root);
    paint();
    fetch("/api/flows/headlines?t=" + encodeURIComponent(raw.ticker), { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then((body) => {
      if (!body || !Array.isArray(body.heads)) { S.lost = !S.block; paint(); return; }
      S.past = body.heads;
      if (judged(body.judge)) S.block = body.judge;
      paint();
    }).catch(() => { S.lost = !S.block; paint(); });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { story: Object.freeze({ ...pure, ringsAt, styled, beside, sheet }) }));
})();
