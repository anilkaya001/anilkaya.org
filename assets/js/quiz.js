(() => {
  "use strict";

  const N = 1240;
  const LETTER = /(?<![A-Za-z\u00c0-\u024f\p{M}'’]|[A-Za-z]\.)(\d*)([b-zB-DF-HJ-Z](?![\u0302\u0304]?(?!\u0233)[A-Za-z\u00c0-\u024f])|[\u03b1-\u03c9](?![\u0302\u0304]?[A-Za-z]{2}))([\u0302\u0304]?)(?![\p{M}'’]|\/|\.[A-Za-z])/gu;
  const SMALL = { "\u1d40": ["up", "T"], "\u02b0": ["up", "h"], "\u1d62": ["lo", "i"], "\u209c": ["lo", "t"], "\u208b": ["lo", "\u2212"], "\u1e21": ["bar", "g"], "\u0233": ["bar", "y"] };
  function runs(text) {
    const src = String(text), out = [];
    let at = 0;
    const plain = (s) => {
      let from = 0;
      for (let i = 0; i < s.length; i++) {
        const c = SMALL[s[i]];
        if (!c) continue;
        if (i > from) out.push({ s: s.slice(from, i) });
        out.push({ s: s[i], as: c[0], c: c[1] });
        from = i + 1;
      }
      if (from < s.length) out.push({ s: s.slice(from) });
    };
    for (const m of src.matchAll(LETTER)) {
      if (m[1] && /[a-z]/.test(m[2]) && /^(s|n|t|r|d)$/.test(m[2]) && !/[=+\-−*/]\s*\d*[a-z]$/.test(src.slice(0, m.index + m[0].length))) continue;
      if ((m[2] === "S" && /^-(shape|curve)/.test(src.slice(m.index + m[0].length))) || (m[2] === "P" && src[m.index + m[0].length] === "(")) continue;
      plain(src.slice(at, m.index) + m[1]);
      out.push({ s: m[2] + m[3], as: "var", c: m[2], hat: m[3] });
      at = m.index + m[0].length;
    }
    plain(src.slice(at));
    return out;
  }

  function couple(olds, marks) {
    const by = new Map(marks.map((m, j) => [m.key, j])), out = [], left = [], met = new Set();
    olds.forEach((o, i) => { const j = by.get(o.key); if (j !== undefined) { out.push([i, j]); met.add(j); } else left.push(i); });
    const want = marks.map((m, j) => j).filter((j) => !met.has(j) && !marks[j].from), mid = (p) => p[0] + p[2];
    if (left.length && want.length) {
      left.sort((a, b) => mid(olds[a].p) - mid(olds[b].p) || a - b);
      want.sort((a, b) => mid(marks[a].p) - mid(marks[b].p) || a - b);
      const n = Math.min(Math.max(left.length, want.length), N - out.length);
      for (let i = 0; i < n; i++) { const j = want[Math.floor(i * want.length / n)]; out.push([left[Math.floor(i * left.length / n)], j]); met.add(j); }
    } else for (const i of left) out.push([i, -1]);
    marks.forEach((m, j) => { if (!met.has(j)) out.push([-1, j]); });
    return out.slice(0, N);
  }

  const MATH = /(?:[A-Za-z\u0370-\u03ff\u0302\u0304\u1d40\u1d62\u209c\u2080-\u2089\u00b2\u00b9\u207b()[\]|\u2032'⁄√Σ·.\d]+(?:\s*[=∝≠≈><≤≥]\s*))[A-Za-z\u0370-\u03ff\u0302\u0304\u1d40\u1d62\u209c\u2080-\u2089\u00b2\u00b9\u207b()[\]|\u2032'⁄√Σ·.\d]+(?:\s*[+\-−·*/]\s*[A-Za-z\u0370-\u03ff\u0302\u0304\u1d40\u1d62\u209c\u2080-\u2089\u00b2()[\]|\u2032'⁄√Σ·.\d]+)*/gu;
  function figure(prompt) {
    const seen = [...String(prompt).matchAll(MATH)].map((m) => m[0].replace(/[.,;]+$/, "").trim().replace(/^\((.*)\)$/, "$1").replace(/\s*([=∝≠≈><≤≥])\s*/g, " $1 ")).filter((m) => m.length <= 34 && !/[a-z]{4,}|^P\(/i.test(m) && (m.match(/[([]/g) || []).length === (m.match(/[)\]]/g) || []).length);
    return seen.sort((a, b) => b.length - a.length)[0] || "";
  }

  function first(text) {
    const s = String(text).trim(), cut = s.search(/(?<=[a-z0-9)\]’'%²⁾₁ᵢ][.!?])\s+(?=[A-ZΑ-Ω“"'β(])/u);
    return cut < 0 ? [s, ""] : [s.slice(0, cut), s.slice(cut).trim()];
  }

  if (typeof document === "undefined") { globalThis.__QuizTest = Object.freeze({ N, runs, figure, first, couple }); return; }
  const me = document.getElementById("quizFrame"), source = document.getElementById("quizArt");
  if (!me || !source || !source.art) return;
  const ART = source.art, { clamp } = ART;
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
  const TONE = { white: 0, up: 1, down: 2, ice: 3, amber: 4, flat: 5 };
  const SWIPE = 64;
  const stages = [];
  let accept = false;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  function typeset(host, text) {
    host.replaceChildren(...runs(text).map((r) => {
      if (!r.as) return r.s;
      if (r.as !== "var") { const n = el("span", r.as === "bar" ? "q-of q-mean" : "q-" + r.as); n.dataset.c = r.c; n.append(el("b", null, r.s)); return n; }
      const i = el("i", r.hat ? (r.hat === "\u0304" ? "q-mean" : "q-hat") : null, r.c);
      if (r.hat) i.append(el("b", null, r.hat));
      return i;
    }));
    return host;
  }

  const SVG = "http://www.w3.org/2000/svg", WORDS = new Set(["em", "strong", "b", "i", "code", "sub", "sup", "br", "p", "ul", "ol", "li", "pre", "table", "thead", "tbody", "tr", "th", "td"]), GONE = new Set(["script", "style", "template", "iframe", "object"]);
  const DRAWN = { svg: ["viewBox", "x", "y", "width", "height", "preserveAspectRatio"], g: ["transform"], use: ["href", "x", "y", "transform"], path: ["d", "transform"] };
  const SHAPE = /^[\w\s.,()+-]*$/, OUTLINE = /^m[\w-]*$/;
  function rich(host, html) {
    const made = document.createElement("template");
    made.innerHTML = html;
    const copy = (from, to) => {
      for (const n of from.childNodes) {
        if (n.nodeType === 3) { to.append(n.data); continue; }
        if (n.nodeType !== 1 || GONE.has(n.localName)) continue;
        let next = to;
        if (n.namespaceURI === SVG && DRAWN[n.localName]) {
          next = document.createElementNS(SVG, n.localName);
          for (const name of DRAWN[n.localName]) { const v = n.getAttribute(name); if (v !== null && (name === "href" ? v[0] === "#" && OUTLINE.test(v.slice(1)) : SHAPE.test(v))) next.setAttribute(name, v); }
          if (n.localName === "svg") { next.setAttribute("aria-hidden", "true"); next.setAttribute("focusable", "false"); }
        } else if (n.localName === "span" && n.classList.contains("mx")) {
          next = el("span", "mx");
          next.setAttribute("role", "img");
          next.setAttribute("aria-label", n.getAttribute("aria-label") || "");
          for (const name of ["width", "verticalAlign"]) if (/^-?[\d.]+em$/.test(n.style[name])) next.style[name] = n.style[name];
        } else if (n.localName === "div" && n.classList.contains("tablewrap")) next = el("div", "q-table");
        else if (WORDS.has(n.localName) && !(n.localName === "p" && !n.hasChildNodes())) {
          next = document.createElement(n.localName);
          if (n.localName === "th") next.scope = n.scope === "row" ? "row" : "col";
          if (/^t[hd]$/.test(n.localName)) next.className = [...n.classList].filter((c) => c === "is-right" || c === "is-center").join(" ");
          if (n.localName === "pre") next.tabIndex = 0;
        }
        if (next !== to) to.append(next);
        copy(n, next);
      }
    };
    host.replaceChildren();
    copy(made.content, host);
    for (const set of host.querySelectorAll(".mx")) {
      const next = set.nextSibling, last = set.previousSibling, close = next && next.nodeType === 3 && /^[.,;:!?)\]\u2019\u201d%]+/.exec(next.data), open = last && last.nodeType === 3 && /[(\[\u2018\u201c]+$/.exec(last.data);
      if (!close && !open) continue;
      const whole = el("span", "mx-end");
      set.before(whole);
      if (open) { last.data = last.data.slice(0, -open[0].length); whole.append(open[0]); }
      whole.append(set);
      if (close) { next.data = next.data.slice(close[0].length); whole.append(close[0]); }
    }
    return host;
  }
  function glyphs(list) {
    let home = document.getElementById("quizGlyphs");
    if (!home) { const cover = document.createElementNS(SVG, "svg"); home = document.createElementNS(SVG, "defs"); home.id = "quizGlyphs"; cover.setAttribute("class", "q-glyphs"); cover.setAttribute("aria-hidden", "true"); cover.append(home); document.body.append(cover); }
    for (const [id, d] of Object.entries(list || {})) {
      if (!OUTLINE.test(id) || !SHAPE.test(d) || document.getElementById(id)) continue;
      const path = document.createElementNS(SVG, "path");
      path.id = id;
      path.setAttribute("d", d);
      home.append(path);
    }
  }
  const part = (value, at) => (at === undefined ? value : Array.isArray(value) ? value[at] : undefined);
  function say(host, item, key, at) {
    const html = part(item[key + "Html"], at), text = part(item[key], at);
    return typeof html === "string" && html ? rich(host, html) : typeset(host, text === undefined || text === null ? "" : text);
  }
  function gap(host, item, key, node) {
    say(host, item, key);
    const texts = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let t = texts.nextNode(); t; t = texts.nextNode()) {
      const at = t.data.indexOf("___");
      if (at < 0) continue;
      const rest = t.splitText(at);
      rest.data = rest.data.slice(3);
      rest.before(node);
      return host;
    }
    host.append(" ", node);
    return host;
  }
  function tell(item, whole) {
    if (!item.explainHtml && !whole) return first(item.explain || "").filter(Boolean).map((t) => typeset(el("p"), t));
    const lead = say(el("p"), item, "explain");
    if (whole) return lead.hasChildNodes() ? [lead] : [];
    for (const n of lead.childNodes) {
      const at = n.nodeType === 3 ? n.data.search(/(?<=[^.\s]{2}[.!?])\s+(?=[A-Z\u0391-\u03a9\u201c"(])/u) : -1;
      if (at < 0) continue;
      const more = el("p");
      for (let k = n.splitText(at); k;) { const next = k.nextSibling; more.append(k); k = next; }
      more.firstChild.data = more.firstChild.data.trimStart();
      return [lead, more];
    }
    return [lead];
  }
  function reasons(item, taken, right) {
    const own = (at, kind, word) => {
      if (!Array.isArray(item.why) || typeof item.why[at] !== "string" || !item.why[at].trim()) return null;
      const p = say(el("p", "q-because is-" + kind), item, "why", at);
      p.prepend(el("span", "visually-hidden", word));
      return p;
    };
    return [taken === right ? null : own(taken, "taken", "Your answer: "), own(right, "right", "The right answer: ")].filter(Boolean);
  }
  function big(item, own) {
    const line = own || (item.promptHtml ? "" : figure(item.prompt)), host = el("p", "q-fig");
    host.setAttribute("aria-hidden", "true");
    if (line) return size(typeset(host, line), line);
    if (!item.promptHtml) return null;
    const wide = (n) => parseFloat(n.style.width) || 0, set = [...rich(el("div"), item.promptHtml).querySelectorAll(".mx:not(table .mx, pre .mx)")].filter((n) => wide(n) >= 3.6 && wide(n) <= 12.4).sort((a, b) => wide(b) - wide(a))[0];
    if (!set) return null;
    host.dataset.size = wide(set) > 10 ? "s" : wide(set) > 6.6 ? "m" : "l";
    host.classList.add("is-set");
    host.append(set);
    return host;
  }

  function bars(total, groups) {
    const host = el("div", "q-bars");
    host.setAttribute("aria-hidden", "true");
    const cells = Array.from({ length: total }, (_, i) => { const c = el("span", "q-bar"); if (groups && groups[i]) c.dataset.gap = "1"; c.append(el("i")); host.append(c); return c; });
    return { host, set(at, marks) { cells.forEach((c, i) => { c.dataset.on = marks[i] || (i === at ? "now" : ""); }); } };
  }

  const packed = (m, share) => [m.p[0], m.p[1], m.p[2], m.p[3], m.hw, m.k * share, m.e * share, TONE[m.tone]];
  const ease = (x) => { const t = clamp(x, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };

  let wanted = null;
  function ready() {
    if (window.Lab && window.Lab.sky && window.SKILL_CATALOG && window.TOPIC_META) return Promise.resolve();
    if (wanted) return wanted;
    const version = document.documentElement.dataset.assetVersion, tail = version ? "?v=" + version : "", need = [["course-catalog", window.TOPIC_META], ["skill-catalog", window.SKILL_CATALOG], ["lab-sky", window.Lab && window.Lab.sky]].filter((n) => !n[1]);
    wanted = need.reduce((before, [name]) => before.then(() => new Promise((done, fail) => { const n = document.createElement("script"); n.src = "/assets/js/" + name + ".js" + tail; n.onload = done; n.onerror = () => { n.remove(); wanted = null; fail(new Error(name)); }; document.head.append(n); })), Promise.resolve());
    return wanted;
  }

  function stage(film) {
    let cv = el("canvas", "q-cv");
    const tagHost = el("div", "q-tags"), you = el("i", "q-you");
    for (const n of [cv, tagHost, you]) n.setAttribute("aria-hidden", "true");
    film.prepend(cv, tagHost);
    film.append(you);
    const S = { marks: [], fil: null, until: 0, t0: 0, raf: 0, W: 0, H: 0, lamp: null, box: null, plate: null, spec: null, state: "ask", spot: null, seat: null, extra: null };

    function lamp() {
      const make = window.FlowsUI && window.FlowsUI.light;
      if (!S.lamp && make) {
        S.lamp = make(cv, { n: N, accept, keep: accept, lost: () => { S.lamp = null; if ((S.lost = (S.lost || 0) + 1) < 4) setTimeout(renew, 0); } });
        S.size = null;
      }
      if (!S.lamp) return null;
      if (!S.W) measure();
      if (S.size !== S.W + "x" + S.H) { S.size = S.W + "x" + S.H; S.lamp.resize(S.W, S.H, devicePixelRatio || 1); }
      return S.lamp;
    }

    function renew() {
      if (S.lamp) S.lamp.end();
      S.lamp = null;
      seen.unobserve(cv);
      const next = cv.cloneNode(false);
      cv.replaceWith(next);
      cv = next;
      seen.observe(cv);
      lay();
    }

    function measure() {
      const holder = film.querySelector(".q-pic:not(.q-pic--sky), .q-pic[data-draw]");
      if (holder) holder.style.cssText = "";
      const f = film.getBoundingClientRect();
      S.W = Math.round(f.width); S.H = Math.round(cv.getBoundingClientRect().height);
      if (!holder) { S.box = null; return; }
      const r = holder.getBoundingClientRect();
      if (!r.height) { S.box = null; return; }
      if (holder.dataset.free === undefined) holder.style.cssText = "flex:none;height:" + r.height.toFixed(2) + "px";
      const phone = S.W < 760 || (S.W < 1000 && innerHeight <= 480), foot = holder.dataset.foot === "0" ? 0 : phone ? 22 : 34;
      S.box = { x: r.left - f.left, y: r.top - f.top, w: r.width, h: Math.max(60, r.height - foot), foot: r.bottom - f.top - (phone ? 14 : 20), phone, wide: S.W > 2000, W: S.W, H: S.H };
    }

    function current(now) {
      if (!S.fil) return [];
      if (now >= S.until) return S.marks.map((m) => ({ key: m.key, p: m.p, st: packed(m, 1), heat: m.heat || 0 }));
      const out = [];
      for (const f of S.fil) {
        const p = ease((now - f.d) / f.dur), st = f.a.map((v, i) => (i === 7 ? (p < 0.5 ? f.a[7] : f.b[7]) : v + (f.b[i] - v) * p));
        const dx = (f.b[0] + f.b[2] - f.a[0] - f.a[2]) / 2, dy = (f.b[1] + f.b[3] - f.a[1] - f.a[3]) / 2, k = f.curl * Math.sin(Math.PI * p);
        st[0] -= dy * k; st[2] -= dy * k; st[1] += dx * k; st[3] += dx * k;
        if (st[5] + st[6] > 1e-3) out.push({ key: f.key, p: st.slice(0, 4), st, heat: f.ha + (f.hb - f.ha) * p });
      }
      return out;
    }

    const clock = () => performance.now();
    function beat(marks, cut) {
      const L = lamp();
      if (!L) return;
      const olds = cut ? [] : current((clock() - S.t0) / 1000), list = couple(olds, marks), outs = new Map(), ins = new Map();
      for (const [i, j] of list) { if (i >= 0) outs.set(i, (outs.get(i) || 0) + 1); if (j >= 0) ins.set(j, (ins.get(j) || 0) + 1); }
      S.fil = []; S.until = 0;
      list.forEach(([i, j], n) => {
        const m = j >= 0 ? marks[j] : null, o = i >= 0 ? olds[i] : null, share = m ? 1 / ins.get(j) : 1;
        let to = m ? packed(m, share) : null, from;
        if (o) { from = o.st.slice(); from[5] /= outs.get(i); from[6] /= outs.get(i); } else { const q = m.from || m.p; from = [q[0], q[1], q[2], q[3], m.hw, 0, 0, TONE[m.tone]]; }
        if (!to) { to = o.st.slice(); to[5] = to[6] = 0; }
        if (!L.live) for (const s of [from, to]) if (Math.hypot(s[2] - s[0], s[3] - s[1]) < 0.5) s[6] *= 0.4;
        const f = { key: m ? m.key : o.key, a: from, b: to, d: cut ? 0 : (m && m.d) || 0, dur: cut ? 0.001 : (m && m.dur) || 0.6, curl: cut ? 0 : (m && m.curl) || 0, ha: o ? o.heat : m.heat || 0, hb: m ? m.heat || 0 : 0 };
        S.until = Math.max(S.until, f.d + f.dur);
        S.fil.push(f);
        L.put(n, f.a, f.b, f.d, f.dur, f.curl, f.ha, f.hb);
      });
      L.rest(list.length);
      S.marks = marks;
      S.t0 = clock();
      if (cut) { L.draw(1e6, false); S.until = 0; } else if (!S.raf) S.raf = requestAnimationFrame(tick);
    }

    function tick() {
      S.raf = 0;
      if (!S.lamp) return;
      const now = (clock() - S.t0) / 1000, on = now < S.until;
      S.lamp.draw(on ? now : 1e6, on);
      if (on && !document.hidden) S.raf = requestAnimationFrame(tick);
    }

    function tags(list, cut) {
      for (const old of [...tagHost.children]) { if (cut) old.remove(); else { old.classList.remove("is-on"); setTimeout(() => old.remove(), 240); } }
      for (const t of (list || []).filter(Boolean)) {
        const n = el("span", "q-tag is-" + (t.align || "l") + (t.mid ? " is-mid" : "") + (t.up ? " is-up" : "") + (t.i ? " is-i" : "") + (t.hot ? " is-hot" : "") + (t.cls ? " is-" + t.cls : ""), t.text);
        if (t.sub) n.append(el("small", null, t.sub));
        if (t.tone) n.dataset.tone = t.tone;
        n.style.left = t.x.toFixed(1) + "px";
        n.style.top = t.y.toFixed(1) + "px";
        tagHost.append(n);
        if (cut || REDUCED.matches) n.classList.add("is-on");
        else { n.style.transitionDelay = (t.wait === undefined ? 320 : t.wait) + "ms"; requestAnimationFrame(() => n.classList.add("is-on")); }
      }
    }

    function put(x, y) { S.spot = [x, y]; you.classList.toggle("is-near", x < 44 || x > S.W - 44); you.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; }
    function fly(x, y, o = {}) {
      const from = S.spot, still = o.cut || REDUCED.matches || !from;
      you.dataset.on = "1";
      put(x, y);
      if (still || !you.animate) return Promise.resolve();
      const dx = x - from[0], dy = y - from[1], far = Math.hypot(dx, dy);
      if (far < 1) return Promise.resolve();
      const ms = o.ms || clamp(280 + far * 0.62, 320, 900), bow = (o.bow === undefined ? 0.16 : o.bow) * (dx < 0 ? -1 : 1), turn = Math.atan2(dy, dx), frames = [];
      for (let i = 0; i <= 24; i++) {
        const p = ease(i / 24), v = (ease(Math.min(1, i / 24 + 0.02)) - ease(Math.max(0, i / 24 - 0.02))) * far / 8, k = bow * Math.sin(Math.PI * p);
        frames.push({ transform: "translate(" + (from[0] + dx * p - dy * k).toFixed(1) + "px," + (from[1] + dy * p + dx * k).toFixed(1) + "px) rotate(" + turn.toFixed(3) + "rad) scale(" + (1 + Math.min(5, v)).toFixed(3) + "," + (1 - Math.min(0.35, v * 0.08)).toFixed(3) + ")", offset: i / 24 });
      }
      return you.animate(frames, { duration: ms, delay: o.wait || 0, fill: "backwards", easing: "linear" }).finished.catch(() => {});
    }
    function hide() { delete you.dataset.on; S.spot = null; S.seat = null; }

    const centre = (n) => { const f = film.getBoundingClientRect(), r = n.getBoundingClientRect(); return [r.left - f.left + r.width / 2, r.top - f.top + r.height / 2]; };

    function draw(o = {}) {
      measure();
      const L = lamp();
      if (L) { L.room[0] = S.box ? (S.box.x + S.box.w / 2) / S.W : 0.5; L.room[1] = S.box ? 1 - (S.box.y + S.box.h / 2) / S.H : 0.5; L.room[2] = 0.9; }
      if (!S.spec) return;
      if (!S.box) { S.plate = null; beat([], o.cut || REDUCED.matches); tags([], o.cut); return; }
      S.plate = typeof S.spec === "function" ? S.spec(S.box) : ART.plate(S.spec, S.box);
      const part = S.plate[S.state] || S.plate.ask;
      beat(S.extra ? [...part.marks, ...S.extra(S.plate, S.box)] : part.marks, o.cut || REDUCED.matches);
      tags(part.tags, o.cut);
    }

    function show(spec, o = {}) {
      lower();
      S.spec = spec; S.state = o.state || "ask"; S.extra = null; S.seat = null; S.where = null;
      draw(o);
      if (S.plate && S.plate.rest) fly(S.plate.rest[0], S.plate.rest[1], { cut: o.cut, ms: 900, bow: 0.22 });
      else if (!S.box) hide();
    }

    function sit(node) {
      if (node) { S.seat = node; const [x, y] = centre(node); fly(x, y, { bow: 0.1 }); }
      else if (S.seat && S.plate && S.plate.rest) { S.seat = null; fly(S.plate.rest[0], S.plate.rest[1]); }
      else if (S.seat) hide();
    }

    function verdict(right, o = {}) {
      if (!S.spec) return;
      S.seat = null;
      S.state = o.state || "done";
      const slip = (p) => (S.state === "ask" && p.slip ? p.slip : p);
      S.extra = right ? null : (p, b) => { const q = slip(p); return ART.strip("res", ART.curve(b.phone ? 12 : 18, (u) => [ART.lerp(q.off[0], q.foot[0], u), ART.lerp(q.off[1], q.foot[1], u)]), b.phone ? 0.7 : 0.9, 1, 0.16, "white", { d: 0.55, run: 0.35, dash: true }); };
      S.where = right ? (p) => p.on : (p) => slip(p).off;
      draw({ cut: o.cut });
      if (!S.plate) return;
      const to = S.where(S.plate);
      fly(to[0], to[1], { cut: o.cut, ms: 820, bow: 0.2 });
    }

    function fit() {
      if (!S.spec || !film.isConnected) return;
      const seat = S.seat;
      draw();
      if (seat && seat.isConnected) put(...centre(seat));
      else if (S.plate && S.spot) { const q = S.where ? S.where(S.plate) : S.plate.rest; if (q) fly(q[0], q[1], { ms: 600, bow: 0 }); }
    }

    function lay() {
      if (!film.isConnected) return;
      if (!S.spec) { draw({ cut: true }); if (S.sky && S.sky.burn) S.sky.burn(true); const p = S.sky && S.sky.id && S.sky.seat(S.sky.id); if (p) put(p[0], p[1]); return; }
      const seat = S.seat, form = film.querySelector(".q-live .q-ask");
      if (form) room(form);
      draw({ cut: true });
      if (seat && seat.isConnected) put(...centre(seat));
      else if (S.plate) { const q = S.where ? S.where(S.plate) : S.plate.rest; if (q && S.spot) put(q[0], q[1]); }
    }
    let wait = 0;
    const seen = new ResizeObserver(() => { const w = Math.round(film.getBoundingClientRect().width), h = Math.round(cv.getBoundingClientRect().height); if (w === S.W && h === S.H) return; clearTimeout(wait); wait = setTimeout(lay, 90); });
    seen.observe(cv);
    addEventListener("scroll", () => film.toggleAttribute("data-over", scrollY > 6), { passive: true });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && S.lamp && !S.raf) S.raf = requestAnimationFrame(tick); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (S.spec) lay(); });

    function lower() {
      S.turn = (S.turn || 0) + 1;
      if (S.sky) S.sky.made.end();
      S.sky = null;
    }

    async function sky(host, ask) {
      lower();
      const turn = S.turn, still = REDUCED.matches, here = () => S.turn === turn && host.isConnected, rest = (ms) => new Promise((done) => setTimeout(done, still ? 0 : ms));
      S.spec = S.extra = S.where = S.seat = S.plate = null;
      tags([], still);
      try { await ready(); } catch { if (here()) { beat([], still); hide(); } return null; }
      if (!here() || !(window.Lab && window.Lab.sky)) return null;
      const o = ask((course) => window.SKILL_CATALOG.filter((skill) => skill.courseId === course).map((skill) => skill.id));
      const inside = (W, H) => ({ x: W * 0.04, y: H * 0.03, w: W * 0.92, h: H * 0.88 });
      const made = window.Lab.sky(host, { kind: (W, H) => (W > H * 1.9 ? "wide" : "tall"), box: inside, free: inside, sized: () => { if (S.sky && S.sky.burn) S.sky.burn(true); } }), stars = o.stars || [], held = { progress: o.progress || {}, mastery: { ...(o.before || o.after || {}) }, today: o.today || "" };
      const seat = (id) => { const p = id && made.at(id); if (!p) return null; const f = film.getBoundingClientRect(), r = host.getBoundingClientRect(); return [r.left - f.left + p[0], r.top - f.top + p[1]]; };
      S.sky = { made, id: null, seat };
      measure();
      made.update(held);
      const home = (id) => window.SKILL_BY_ID && window.SKILL_BY_ID[id] && window.SKILL_BY_ID[id].courseId, one = stars.length > 0 && stars.every((id) => home(id) === home(stars[0]));
      if (one) made.choose(stars[0], true);
      const canvas = host.querySelector("canvas"), lit = Object.keys(held.mastery).filter((id) => held.mastery[id] && held.mastery[id].level > 0);
      host.dataset.lit = String(lit.length);
      const falls = still ? [] : lit.map((id, i) => { const q = seat(id); return q && ART.dot("s" + id, q[0], q[1], 1.7, 1.7, 0.6, "white", { d: 0.018 * (i % 28), dur: 0.95, curl: 0.14 }); }).filter(Boolean);
      beat(S.marks.length ? falls : [], still);
      if (!still && canvas && canvas.animate) canvas.animate([{ opacity: 0 }, { opacity: 0, offset: 0.42 }, { opacity: 1 }], { duration: 1700, easing: "ease-out" });
      const size = S.W > 2000 ? 2.4 : S.W < 760 ? 1.4 : 1.8, every = window.SKILL_CATALOG.map((skill) => skill.id).filter((id) => !one || home(id) === home(stars[0])), burn = (cut) => {
        beat(every.map((id) => {
          const q = seat(id), level = held.mastery[id] ? held.mastery[id].level : 0, near = o.route && o.route.includes(home(id));
          if (!q) return null;
          if (!level) return ART.dot("s" + id, q[0], q[1], size * 0.7, o.route && !near ? 0.08 : 0.2, 0.05, "white", { dur: 0.7 });
          const far = stars.length ? (stars.includes(id) ? 1.9 : 0.4) : o.route && !near ? 0.5 : 1;
          return ART.dot("s" + id, q[0], q[1], size * (far > 1 ? 1.2 : 1), 0.5 * far, (0.16 + 0.3 * Math.min(1, level / 5) ** 0.5) * far, "white", { dur: 0.7 });
        }).filter(Boolean), cut || still);
      };
      setTimeout(() => { if (here()) { S.sky.burn = burn; burn(); } }, still ? 0 : 1500);
      const land = (id, ms) => { const p = seat(id); S.sky.id = p ? id : null; if (!p) { hide(); return Promise.resolve(); } return fly(p[0], p[1], { ms, bow: 0.2, cut: still }); };
      await rest(1250);
      if (!here()) return made;
      if (o.route) made.path(o.route, still);
      if (stars.length && !one) made.find(stars);
      for (const id of stars) {
        await land(id, 700);
        if (!here()) return made;
        if (o.after && o.after[id]) { held.mastery = { ...held.mastery, [id]: o.after[id] }; made.update(held); if (S.sky.burn) burn(); }
        await rest(160);
        if (!here()) return made;
      }
      if (stars.length && !still) made.arrive({ lessons: [], stars });
      if (one) { const last = stars[stars.length - 1]; made.choose(last, true); made.update({ ...held, next: last }); if (S.sky.burn) burn(); delete you.dataset.on; }
      if (o.first) {
        await land(o.first, 1500);
        if (here()) { made.update({ ...held, next: o.first }); delete you.dataset.on; }
      }
      return made;
    }

    const api = Object.freeze({
      sky, show, sit, verdict, fit, lay, hide, fly, centre, tags,
      clear() { lower(); S.spec = null; S.extra = null; tags([]); beat([], false); hide(); },
      state: () => ({ marks: S.marks.length, lit: S.marks.filter((m) => m.e > 0.12).length, moving: S.raf !== 0, spot: S.spot, plate: S.plate, box: S.box, live: !!(S.lamp && S.lamp.live) }),
    });
    stages.push(renew);
    return api;
  }

  function fade(film) {
    const old = film.querySelector(".q-live .q-ask");
    if (!old || REDUCED.matches || !film.animate) return;
    const r = old.getBoundingClientRect(), host = el("div", "q-ghost");
    host.inert = true;
    host.setAttribute("aria-hidden", "true");
    for (const n of [old, ...old.querySelectorAll("*")]) {
      for (const name of ["id", "name", "for", "role", "tabindex", "aria-labelledby", "aria-describedby"]) n.removeAttribute(name);
      if (typeof n.className === "string") n.className = n.className.replace(/(?:^|\s)(?:is-new|(?:review|placement)-\S+)/g, "");
    }
    old.style.cssText = "width:" + r.width + "px;height:" + r.height + "px";
    host.append(old);
    film.append(host);
    film.dataset.turned = "";
    queueMicrotask(() => { const at = film.getBoundingClientRect(); old.style.left = (r.left - at.left) + "px"; old.style.top = (r.top - at.top) + "px"; });
    host.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: "linear", fill: "forwards" }).finished.catch(() => {}).then(() => host.remove());
  }

  function kept(film, note, text) {
    const short = text.length < 32, at = film.querySelector(".q-head .q-save");
    note.textContent = text;
    note.classList.toggle("is-said", short && Boolean(at));
    if (short && at) at.textContent = text.replace(/\.$/, "");
  }

  function hands(film, on) {
    const typing = (t) => t && t.matches && t.matches("input[type='text'], textarea, select");
    const pressing = (t) => t && t.closest && t.closest("button, a, summary");
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !film.isConnected || !on.live()) return;
      const t = e.target, k = e.key;
      if (k === "Enter" && !pressing(t)) { e.preventDefault(); on.go(); return; }
      if (typing(t)) return;
      const open = film.querySelector(".q-live :is(.q-input, .q-blank):not(:disabled)");
      if (open && k.length === 1 && k !== " " && !pressing(t)) { open.focus({ preventScroll: true }); return; }
      if (/^[1-9]$/.test(k)) { if (on.pick(Number(k) - 1)) e.preventDefault(); return; }
      if (k === "ArrowDown" || k === "ArrowUp") { if (on.walk(k === "ArrowDown" ? 1 : -1, t)) e.preventDefault(); return; }
      if (t && t.matches && t.matches("input[type='radio']")) return;
      if (k === "ArrowRight") { e.preventDefault(); on.go(); } else if (k === "ArrowLeft" && on.back) { e.preventDefault(); on.back(); }
    });
    let from = null;
    film.addEventListener("pointerdown", (e) => { from = e.pointerType === "touch" && e.isPrimary ? { x: e.clientX, y: e.clientY } : null; });
    film.addEventListener("pointercancel", () => { from = null; });
    film.addEventListener("pointerup", (e) => {
      const p = from;
      from = null;
      if (!p || !on.live()) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (dx < 0) on.go(); else if (on.back) on.back();
    });
  }

  function pick(form, n) {
    const inputs = [...form.querySelectorAll(".q-row input:not(:disabled)")], input = inputs[n];
    if (!input) return false;
    input.focus({ preventScroll: true });
    input.checked = input.type === "checkbox" ? !input.checked : true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function walk(form, step, target) {
    const inputs = [...form.querySelectorAll(".q-row input:not(:disabled)")];
    if (!inputs.length) return false;
    const at = inputs.indexOf(target);
    if (at >= 0 && target.type === "radio") return false;
    const next = at < 0 ? (step > 0 ? 0 : inputs.length - 1) : clamp(at + step, 0, inputs.length - 1);
    if (inputs[next].type === "radio") return pick(form, next);
    inputs[next].focus({ preventScroll: true });
    return true;
  }

  const STEPS = ["", "tight", "bare", "bare tight"];
  function lowest() {
    const ruler = el("i");
    ruler.style.cssText = "position:fixed;top:0;width:0;height:100svh;visibility:hidden";
    document.body.append(ruler);
    const high = ruler.getBoundingClientRect().height;
    ruler.remove();
    return high ? Math.min(high, innerHeight) : innerHeight;
  }
  function still(node) {
    const r = node.getBoundingClientRect(), y = new DOMMatrix(getComputedStyle(node).transform).m42;
    return { left: r.left, right: r.right, top: r.top - y, bottom: r.bottom - y, height: r.height };
  }
  function room(form) {
    const rows = [...form.querySelectorAll(".q-row")], last = rows[rows.length - 1] || form.querySelector(".q-write"), acts = form.querySelector(".q-acts"), pic = form.querySelector(".q-pic");
    if (pic) pic.style.cssText = "";
    form.style.removeProperty("--peek");
    delete form.dataset.room;
    if (!last || !acts || form.classList.contains("is-marked") || innerWidth >= 1000) return "";
    const high = lowest(), end = () => { const a = still(acts); return a.right <= still(last).left || getComputedStyle(acts).position !== "sticky" ? high - 8 : Math.min(a.top, high - a.height); };
    for (const step of STEPS) {
      if (step) form.dataset.room = step;
      if (still(last).bottom <= end() + 0.5) return step;
    }
    const line = end(), cut = rows.map((row) => { const r = still(row); return line - r.top - r.height / 2; }).filter((d) => d >= 0).pop();
    if (cut) form.style.setProperty("--peek", cut.toFixed(1) + "px");
    return "peek";
  }

  function size(node, text) { const n = [...String(text)].filter((c) => !/[\u0300-\u036f]/.test(c)).length; node.dataset.size = n > 21 ? "s" : n > 14 ? "m" : "l"; return node; }

  function reveal(node) {
    const box = node.getBoundingClientRect(), acts = document.querySelector(".q-acts"), room = innerHeight - (acts && getComputedStyle(acts).position === "sticky" ? acts.offsetHeight : 0);
    if (box.bottom > room) scrollBy({ top: Math.min(box.bottom - room + 12, box.top - 80), behavior: REDUCED.matches ? "auto" : "smooth" });
  }

  me.frame = Object.freeze({ stage, bars, typeset, say, gap, big, tell, reasons, glyphs, fade, kept, hands, pick, walk, reveal, room, art: ART, accept(v) { accept = v; stages.forEach((again) => again()); }, reduced: () => REDUCED.matches });
})();
