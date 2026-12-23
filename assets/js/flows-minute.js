(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.lux || !UI.light || !UI.minuteArt || !UI.minuteModel || UI.minute) return;
  const { h, s, F, glyph, light, minuteModel: MODEL, minuteArt: ART, lux: { f1 } } = UI;
  const { TONE, STRIDE } = light;
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
  const HOLD_MS = 220, SWIPE = 72, SLIP = 10, LATE_MS = 2600, EYE_MS = 6000;
  const API = "/api/flows/";
  const S = { dlg: null, on: false };

  const ask = async (path) => {
    try { const r = await fetch(path, { headers: { Accept: "application/json" } }); return r.ok ? await r.json() : null; } catch { return null; }
  };
  const get = (path) => ask(API + path);
  const payload = (j) => (j && typeof j === "object" && j.payload && typeof j.payload === "object" ? j.payload : j);

  async function read() {
    const [me, live, alerts, strips, vol, ledger, universe, events, spy] = await Promise.all([ask("/api/me/state"), get("lk?k=market"), get("flowalerts"), get("lk?k=strips"), get("lk?k=vol"), get("tide-daily"), get("universe?cols=chg,iv30p,rd,t"), get("events"), get("card?t=SPY")]);
    const p = { live: payload(live), alerts: payload(alerts), strips: payload(strips), vol: payload(vol), ledger, universe, events, spy, pulse: null, card: null, list: me && Array.isArray(me.watchlist) ? me.watchlist.filter((t) => typeof t === "string") : [] };
    if (!MODEL.tideOf(p.live, null) || (universe && p.live && universe.sessionDate > p.live.session)) p.pulse = payload(await get("pulse"));
    let m = MODEL.model(p, Date.now());
    if (m.one) {
      p.card = m.one === "SPY" ? spy : await Promise.race([get("card?t=" + encodeURIComponent(m.one)), new Promise((r) => setTimeout(r, LATE_MS, null))]);
      if (p.card) m = MODEL.model(p, Date.now());
    }
    return m;
  }

  const icon = {
    pause: "M6 4.2v9.6M12 4.2v9.6", play: "M6 4l8 5-8 5z", close: "M4.5 4.5l9 9M13.5 4.5l-9 9", text: "M3.5 5h11M3.5 9h11M3.5 13h7", again: "M14 9a5 5 0 1 1-1.6-3.7M14 3v3h-3",
  };
  const mark = (d, fill) => {
    const g = s("svg", { viewBox: "0 0 18 18", width: 18, height: 18, "aria-hidden": "true", focusable: "false" });
    s("path", { d, fill: fill ? "currentColor" : "none", stroke: fill ? "none" : "currentColor", "stroke-width": 1.5, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
    return g;
  };

  function button(cls, label, node, run) {
    const b = h("button", { type: "button", class: "mn-b " + cls, "aria-label": label, title: label }, node);
    b.addEventListener("click", (e) => { e.stopPropagation(); run(); });
    return b;
  }

  function build() {
    const el = {};
    el.cv = h("canvas", { class: "mn-cv", "aria-hidden": "true" });
    el.tags = h("div", { class: "mn-tags", "aria-hidden": "true" });
    el.bars = h("div", { class: "mn-bars", role: "group", "aria-label": "Pictures" });
    el.day = h("p", { class: "mn-day" });
    el.pause = button("is-pause", "Pause", mark(icon.pause), () => toggle());
    el.read = button("is-text", "Read as text", mark(icon.text), () => texts(!S.text));
    el.close = button("is-close", "Close", mark(icon.close), () => close());
    el.eye = h("p", { class: "mn-eye" });
    el.fig = h("p", { class: "mn-fig" });
    el.say = h("p", { class: "mn-line" });
    el.note = h("p", { class: "mn-note" });
    el.words = h("div", { class: "mn-say" }, el.eye, el.fig, el.say, el.note);
    el.go = h("a", { class: "mn-go", href: "/flows/", hidden: true });
    el.text = h("div", { class: "mn-text", hidden: true, tabindex: "-1", role: "region", "aria-label": "The story as text" });
    el.pause.hidden = el.read.hidden = true;
    el.finger = h("p", { class: "mn-read", hidden: true });
    el.near = h("p", { class: "mn-near", hidden: true, "aria-hidden": "true" });
    el.live = h("p", { class: "ui-sr", role: "status" });
    el.more = h("div", { class: "mn-more", hidden: true });
    el.last = h("div", { class: "mn-last", hidden: true },
      h("a", { class: "mn-ask", href: S.story.ask.href }, S.story.ask.text),
      button("mn-again", "Play again", h("span", null, "Play again"), () => go(0)), el.more);
    el.dlg = h("dialog", { class: "mn", tabindex: "-1", autofocus: "", "aria-label": S.story.title }, el.cv, el.tags, el.words, el.finger, el.near, el.last, el.go, el.text, h("div", { class: "mn-top" }, el.bars, h("div", { class: "mn-row" }, el.day, h("div", { class: "mn-ctl" }, el.read, el.pause, el.close))), el.live);
    document.body.append(el.dlg);
    el.dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
    el.dlg.addEventListener("keydown", keys);
    el.dlg.addEventListener("contextmenu", (e) => { if (S.press || S.held) e.preventDefault(); });
    el.dlg.addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href]"); if (a && !e.defaultPrevented && !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && here(a.href)) { e.preventDefault(); leave(a.href); } });
    for (const [type, f] of [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", cancel]]) el.dlg.addEventListener(type, f);
    return el;
  }

  function room() {
    const W = S.el.dlg.clientWidth, H = S.el.dlg.clientHeight, phone = W < 700, low = H < 520;
    const mx = phone ? 24 : Math.round(Math.max(56, W * 0.055)), top = low ? 64 : phone ? (H < 640 ? 68 : 78) : Math.round(Math.max(84, H * 0.1));
    S.c = { W, H, phone, mx, top, split: !phone && low, unit: phone ? 3.4 : W > 2000 ? 6 : 4.6 };
    S.el.dlg.style.setProperty("--mn-x", mx + "px");
    S.el.dlg.style.setProperty("--mn-y", top + "px");
  }

  function frame() {
    room();
    S.light.resize(S.c.W, S.c.H, window.devicePixelRatio || 1);
    level();
    place();
  }

  function level() {
    S.level = 0;
    const one = S.m.scenes.filter((sc) => sc.level);
    if (!one.length) return;
    const was = S.el.words.hidden, now = S.sc;
    S.el.words.hidden = false;
    for (const sc of one) { fill(sc); S.level = Math.max(S.level, S.el.words.getBoundingClientRect().bottom); }
    if (now && now.figure) fill(now);
    S.el.words.hidden = was;
  }

  function place() {
    const { W, H, phone, mx, top, split } = S.c, words = S.el.words.hidden ? 0 : S.sc && S.sc.level ? S.level + (W >= 2000 ? 22 : phone ? 0 : 6) : S.el.words.getBoundingClientRect().bottom;
    const least = split ? top : top + (phone ? 158 : Math.round(clampN(H * 0.24, 170, 330))), y = split ? top : Math.max(least, words + (phone ? 20 : 18)), bottom = H - (phone ? 86 : 104);
    S.c.pic = { x: split ? mx + W * 0.34 : mx, y, w: split ? W - 2 * mx - W * 0.34 : W - 2 * mx, h: Math.max(80, bottom - y - 22), foot: bottom };
    S.light.room[0] = 0.5; S.light.room[1] = 1 - (y + S.c.pic.h * 0.5) / H; S.light.room[2] = 1;
  }
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

  const packState = (m, share) => [m.p[0], m.p[1], m.p[2], m.p[3], m.hw, m.k * share, m.e * share, TONE[m.tone]];
  const easeAt = (x) => { const t = clampN(x, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };

  function current(now) {
    if (!S.fil) return [];
    if (now >= S.until) return S.marks.map((m) => ({ key: m.key, p: m.p, st: packState(m, 1), heat: m.heat || 0 }));
    const out = [];
    for (const f of S.fil) {
      const p = easeAt((now - f.d) / f.dur), st = f.a.map((v, i) => (i === 7 ? (p < 0.5 ? f.a[7] : f.b[7]) : v + (f.b[i] - v) * p));
      const dx = (f.b[0] + f.b[2] - f.a[0] - f.a[2]) / 2, dy = (f.b[1] + f.b[3] - f.a[1] - f.a[3]) / 2, k = f.curl * Math.sin(Math.PI * p);
      st[0] -= dy * k; st[2] -= dy * k; st[1] += dx * k; st[3] += dx * k;
      if (st[5] + st[6] > 1e-3) out.push({ key: f.key, p: st.slice(0, 4), st, heat: f.ha + (f.hb - f.ha) * p });
    }
    return out;
  }

  function beat(b, instant) {
    const now = (S.t - S.beatAt) / 1000, olds = b.fresh || instant === "cut" ? [] : current(now), pairs = ART.couple(olds, b.marks, b);
    const outs = new Map(), ins = new Map();
    for (const [i, j] of pairs) { if (i >= 0) outs.set(i, (outs.get(i) || 0) + 1); if (j >= 0) ins.set(j, (ins.get(j) || 0) + 1); }
    S.fil = [];
    let until = 0;
    pairs.forEach(([i, j], n) => {
      const m = j >= 0 ? b.marks[j] : null, o = i >= 0 ? olds[i] : null, share = m ? 1 / ins.get(j) : 1;
      let to = m ? packState(m, share) : null, from;
      if (o) { from = o.st.slice(); from[5] /= outs.get(i); from[6] /= outs.get(i); }
      else { const q = m.from || m.p; from = [q[0], q[1], q[2], q[3], m.hw, 0, 0, TONE[m.tone]]; }
      if (!to) { to = o.st.slice(); if (b.out) b.out(o.p, o.key).forEach((v, f) => { to[f] = v; }); to[5] = to[6] = 0; }
      const f = { key: m ? m.key : o.key, a: from, b: to, d: instant ? 0 : m && m.d !== undefined ? m.d : 0, dur: instant ? 0.001 : (m && m.dur) || b.dur || 1, curl: instant ? 0 : (m && m.curl) || 0, ha: o ? o.heat : m.heat || 0, hb: m ? m.heat || 0 : 0 };
      until = Math.max(until, f.d + f.dur);
      S.fil.push(f);
      S.light.put(n, f.a, f.b, f.d, f.dur, f.curl, f.ha, f.hb);
    });
    S.light.rest(pairs.length);
    S.marks = b.marks;
    S.until = until;
    S.beatAt = S.t;
    S.moving = true;
    tags(b.tags || [], instant);
  }

  function tags(list, instant) {
    const stay = new Set();
    for (const t of list) if (t && t.stay) { const own = [...S.el.tags.children].find((e) => !e.dataset.gone && e.dataset.stay === t.stay + "|" + t.text + "|" + f1(t.x) + "|" + f1(t.y)); if (own) { stay.add(own); stay.add(t); } }
    for (const old of [...S.el.tags.children]) { if (stay.has(old)) continue; old.dataset.gone = "1"; old.classList.remove("is-on"); setTimeout(() => old.remove(), 260); }
    for (const t of list.filter((x) => x && !stay.has(x))) {
      const el = h("span", { "data-stay": t.stay ? t.stay + "|" + t.text + "|" + f1(t.x) + "|" + f1(t.y) : null, class: "mn-tag is-" + (t.align || "l") + (t.mid ? " is-mid" : "") + (t.up ? " is-up" : "") + (t.hot ? " is-hot" : "") + (t.fig ? " is-fig" : "") + (t.name ? " is-name" : "") + (t.slim ? " is-slim" : ""), "data-tone": t.tone || null, "data-rest": t.rest ? "1" : null });
      if (t.name || t.names) for (const n of t.names || [t.name]) { if (UI.asset) el.append(UI.asset.mark(n, { size: S.c.phone ? 20 : 24 })); if (t.name) el.append(h("b", null, n)); }
      if (t.more) el.append(h("i", null, "+" + t.more));
      if (t.legend) for (const [tone, text] of t.legend) el.append(h("span", { class: "mn-key", "data-tone": tone }, text));
      if (t.text) el.append(t.text);
      el.style.left = f1(t.x) + "px";
      el.style.top = f1(t.y) + "px";
      S.el.tags.append(el);
      const wait = instant || REDUCED.matches ? 0 : t.wait === undefined ? 260 : t.wait;
      if (!wait) el.classList.add("is-on"); else { el.style.transitionDelay = wait + "ms"; requestAnimationFrame(() => { if (!el.dataset.gone) el.classList.add("is-on"); }); }
    }
  }

  const tied = (t) => t.replace(/\u2212(?=[$\d])/g, "\u2212\u2060");
  const plainName = (n) => (n ? String(n).replace(/[,\s]+(class [a-c]\b.*|(new )?common (stock|shares).*|ordinary shares.*|american depositary.*|depositary.*)$/i, "").trim() : null);

  function fill(sc) {
    const el = S.el;
    el.eye.replaceChildren(...(sc.t && UI.asset ? [sc.t === S.m.t ? "" : UI.asset.mark(sc.t, { size: 24 }), h("span", null, plainName(UI.asset.name(sc.t)) || sc.t)] : [sc.kind]));
    el.fig.textContent = S.story.figure(sc.figure);
    el.fig.dataset.tone = sc.tone;
    el.say.textContent = tied(sc.say);
    el.note.textContent = tied([sc.note, sc.hint].filter(Boolean).join(" "));
  }

  function wordsFor(sc) {
    const el = S.el;
    if (!sc.figure) { el.words.dataset.on = "0"; return; }
    fill(sc);
    el.words.dataset.on = "0";
    el.words.dataset.said = "0";
    void el.words.offsetWidth;
    el.words.dataset.on = "1";
    el.go.textContent = "Open " + sc.place;
    el.go.href = sc.href;
    el.go.hidden = false;
    el.live.textContent = sc.kind + ": " + S.story.figure(sc.figure) + ". " + sc.say;
  }

  function bars() {
    S.el.bars.replaceChildren(...S.m.scenes.map((sc, i) => { const b = h("button", { type: "button", class: "mn-bar", "aria-label": (i + 1) + " of " + S.m.scenes.length + ", " + sc.kind }, h("i")); b.addEventListener("click", (e) => { e.stopPropagation(); go(i); }); return b; }));
    S.fills = [...S.el.bars.querySelectorAll("i")];
  }

  const scenes = () => [...S.m.scenes, { id: "end", kind: "End" }];

  function go(i) {
    const list = scenes(), n = clampN(i, 0, list.length - 1), sc = list[n], last = sc.id === "end";
    S.i = n; S.sc = sc;
    S.el.last.hidden = !last; S.el.go.hidden = last; S.el.words.hidden = last;
    unread();
    if (!last) wordsFor(sc);
    if (last) more();
    place();
    S.plate = S.story.plates[sc.id](sc, S.c, S.spot);
    if (S.plate.spot) S.spot = S.plate.spot;
    S.base = S.t; S.n = 0;
    S.el.dlg.dataset.scene = sc.id;
    S.fills.forEach((f, k) => { f.style.transform = "scaleX(" + (k < n ? 1 : 0) + ")"; S.el.bars.children[k].setAttribute("aria-current", k === n ? "true" : "false"); });
    S.said = false;
    if (REDUCED.matches || !S.light.live) { still(); return; }
    if (S.paused && !S.seeks) { still(); settle(); return; }
    step();
    wake();
  }

  function still() {
    const all = S.plate.beats, b = all[all.length - 1];
    S.n = all.length;
    beat(b, "cut");
    S.el.words.dataset.on = S.el.words.dataset.said = "1";
    S.light.draw(1e6, false);
    S.moving = false;
  }

  function settle() {
    const all = S.plate.beats, count = all[0].count, T = S.plate.T;
    S.base = S.t - Math.max(Math.min(T - 3500, all[all.length - 1].at + 1600), count ? count.ms + 61 : 0, S.plate.say || 0);
    S.said = S.counted = true;
    if (S.fills[S.i]) S.fills[S.i].style.transform = "scaleX(" + Math.min(1, (S.t - S.base) / T) + ")";
  }

  function step() {
    const at = S.t - S.base;
    while (S.n < S.plate.beats.length && S.plate.beats[S.n].at <= at) { const b = S.plate.beats[S.n++]; S.now = b; beat(b); }
  }

  function tick(ms) {
    S.raf = 0;
    if (!S.on || S.hidden) return;
    const dt = Math.min(50, ms - (S.last || ms));
    S.last = ms;
    if (!S.held && !S.paused) {
      S.t += dt;
      step();
      const at = S.t - S.base, T = S.plate.T;
      if (S.fills[S.i]) S.fills[S.i].style.transform = "scaleX(" + Math.min(1, at / T) + ")";
      if (!S.said && at >= (S.plate.say || 0)) { S.said = true; S.el.words.dataset.said = "1"; }
      const cnt = S.plate.beats[0].count;
      if (cnt && at < cnt.ms + 60) { const v = cnt.at(clampN((at - 150) / (cnt.ms - 150), 0, 1)); S.el.fig.textContent = S.story.figure({ ...S.sc.figure, v }); S.el.fig.dataset.tone = cnt.tone || (v > 0 ? "up" : v < 0 ? "down" : "white"); }
      else if (cnt && !S.counted) { S.counted = true; S.el.fig.textContent = S.story.figure(S.sc.figure); S.el.fig.dataset.tone = S.sc.tone; }
      if (cnt && at < cnt.ms) S.counted = false;
      if (S.moving) {
        const now = (S.t - S.beatAt) / 1000;
        S.light.draw(now, now < S.until);
        if (now >= S.until) S.moving = false;
      }
      if (at >= T && Number.isFinite(T)) { go(S.i + 1); return; }
      if (!Number.isFinite(T) && !S.moving) return;
    }
    wake();
  }
  const wake = () => { if (!S.raf && S.on && !S.hidden && S.plate) S.raf = requestAnimationFrame(tick); };

  function toggle(v) {
    S.paused = v === undefined ? !S.paused : v;
    S.el.pause.setAttribute("aria-label", S.paused ? "Play" : "Pause");
    S.el.pause.title = S.paused ? "Play" : "Pause";
    S.el.pause.replaceChildren(mark(S.paused ? icon.play : icon.pause, S.paused));
    S.el.dlg.dataset.paused = S.paused ? "1" : "0";
    S.last = 0;
    if (!S.paused) { texts(false); reading(null); wake(); }
  }

  function texts(on) {
    S.text = on;
    S.el.read.setAttribute("aria-pressed", on ? "true" : "false");
    if (!on && S.el.text.contains(document.activeElement)) S.el.read.focus();
    S.el.text.hidden = !on;
    if (!on) return;
    if (!S.paused) toggle(true);
    S.el.text.replaceChildren(h("h2", null, S.story.title), h("p", { class: "mn-note" }, S.m.said), ...S.m.scenes.map((sc) => h("a", { class: "mn-text-r", href: sc.href }, h("span", null, sc.kind), h("b", { "data-tone": sc.tone }, S.story.figure(sc.figure)), h("p", null, tied(sc.say + " " + (sc.note || ""))), sc.rows ? h("span", { class: "mn-text-x" }, sc.rows.map((r) => h("span", null, r))) : null)));
    S.el.text.focus({ preventScroll: true });
  }

  function more() {
    S.el.more.hidden = true;
    if (!S.story.more) return;
    const el = S.el;
    Promise.resolve(S.story.more(S.m)).then((list) => {
      if (S.el !== el || !Array.isArray(list) || !list.length) return;
      el.more.replaceChildren(h("span", null, list.said || "Play next"), ...list.map((q) => h("a", { class: "mn-next", href: q.href, title: q.title || null }, UI.asset ? UI.asset.mark(q.t, { size: 24 }) : null, h("b", null, q.t))));
      el.more.hidden = false;
    }).catch(() => null);
  }

  function seat() {
    S.seats = new Map();
    S.fil.forEach((f, n) => { const own = S.seats.get(f.key); if (own) own.push(n); else S.seats.set(f.key, [n]); });
  }
  const held = [0, 0, 0, 0, 0, 0, 0, 0];
  function touch(key, p, hw, k, e, tone, heat) {
    const own = S.seats.get(key);
    if (!own) return;
    held[0] = p[0]; held[1] = p[1]; held[2] = p[2]; held[3] = p[3]; held[4] = hw; held[5] = k / own.length; held[6] = e / own.length; held[7] = TONE[tone];
    for (let i = 0; i < own.length; i++) S.light.put(own[i], held, held, 0, 0.001, 0, heat, heat);
  }
  const ready = () => Boolean(S.plate && S.plate.read && S.n >= S.plate.beats.length && (!S.moving || S.t - S.beatAt > S.until * 1000));

  function lay(x, y, aloud) {
    if (!S.seats) seat();
    const got = S.plate.read(x, y, touch);
    if (!got) return false;
    S.light.draw(1e6, false);
    S.laid = true;
    S.moving = false;
    const el = S.el;
    el.words.dataset.on = el.words.dataset.said = "1";
    el.words.dataset.laid = el.dlg.dataset.laid = "1";
    el.eye.textContent = got.kind;
    el.fig.textContent = got.figure;
    el.fig.dataset.tone = got.tone || "white";
    el.say.textContent = tied(got.say);
    el.near.hidden = !S.eyed;
    if (S.eyed) {
      el.near.textContent = got.figure;
      el.near.style.left = f1(got.x > S.c.W - 96 ? got.x - 12 - el.near.offsetWidth : got.x + 12) + "px";
      el.near.style.top = f1(got.y - 12) + "px";
    }
    if (aloud) el.live.textContent = got.figure + ". " + got.say;
    return true;
  }

  function unread() {
    if (!S.laid) return;
    S.laid = false; S.seats = null;
    delete S.el.words.dataset.laid;
    delete S.el.dlg.dataset.laid;
    S.el.near.hidden = true;
    if (S.sc && S.sc.figure) fill(S.sc);
    if (S.plate && S.plate.beats.length) { beat(S.plate.beats[S.plate.beats.length - 1], "cut"); S.light.draw(1e6, false); S.moving = false; }
  }

  function reading(e) {
    const el = S.el.finger;
    if (!e) unread(); else if (S.plate && S.plate.read) { if (ready()) lay(e.clientX, e.clientY); return; }
    if (!e || !S.marks) { el.hidden = true; return; }
    let best = null, d = 44;
    for (const m of S.marks) {
      if (!m.info) continue;
      const [x0, y0, x1, y1] = m.p, L = (x1 - x0) ** 2 + (y1 - y0) ** 2, u = L ? clampN(((e.clientX - x0) * (x1 - x0) + (e.clientY - y0) * (y1 - y0)) / L, 0, 1) : 0, q = Math.hypot(e.clientX - x0 - u * (x1 - x0), e.clientY - y0 - u * (y1 - y0));
      if (q < d) { d = q; best = m; }
    }
    el.hidden = !best;
    if (!best) return;
    el.textContent = best.info();
    const w = el.offsetWidth;
    el.style.left = clampN(e.clientX - w / 2, 12, S.c.W - w - 12) + "px";
    el.style.top = Math.max(60, e.clientY - 64) + "px";
  }

  const here = (href) => { const to = new URL(href, location.href); return to.origin === location.origin && to.pathname === location.pathname && to.search === location.search; };
  function leave(href) {
    if (!here(href)) { location.href = href; return; }
    close();
    location.hash = new URL(href, location.href).hash;
  }

  const told = () => S.on && S.el.dlg.dataset.state === "on";
  const inside = (e) => !(e.target.closest && e.target.closest("button, a, .mn-text"));
  function down(e) {
    if (!inside(e) || e.button || (S.press && e.pointerType === "touch" && S.press.id !== e.pointerId)) return;
    S.press = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    S.holdAt = setTimeout(() => { if (S.press) { S.eyed = false; S.held = true; S.el.dlg.dataset.held = "1"; reading(e); } }, HOLD_MS);
  }
  function eye(e) {
    if (e.pointerType !== "mouse" || S.press || !S.plate || !S.plate.read || S.sc.id === "end" || !ready()) return false;
    const over = inside(e) && S.plate.over(e.clientX, e.clientY);
    clearTimeout(S.eyeAt);
    if (!over) { if (S.eyed) blink(); return false; }
    S.eyed = true; S.held = true;
    lay(e.clientX, e.clientY);
    if (!S.paused) S.eyeAt = setTimeout(blink, EYE_MS);
    return true;
  }
  function blink() {
    clearTimeout(S.eyeAt);
    if (!S.eyed) return;
    S.eyed = false; S.held = false; S.last = 0;
    unread();
    wake();
  }
  function move(e) {
    if (eye(e)) return;
    if (S.held && !S.eyed) { reading(e); return; }
    if (S.press && Math.hypot(e.clientX - S.press.x, e.clientY - S.press.y) > SLIP) clearTimeout(S.holdAt);
    if (!S.press && S.paused && e.pointerType === "mouse" && inside(e) && !(S.plate && S.plate.read)) reading(e);
  }
  function release() { S.eyed = false; clearTimeout(S.eyeAt); clearTimeout(S.holdAt); S.press = null; S.held = false; S.last = 0; S.el.dlg.dataset.held = "0"; }
  function up(e) {
    const p = S.press, held = S.held && !S.eyed;
    if (!p || p.id !== e.pointerId) return;
    release();
    if (held) { if (!S.paused) reading(null); wake(); return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (Math.abs(dy) > SWIPE && Math.abs(dy) > Math.abs(dx) * 1.4) { if (dy > 0) close(); else if (told() && S.sc.href) leave(S.sc.href); return; }
    if (!told()) return;
    if (Math.abs(dx) > SWIPE) { go(S.i + (dx < 0 ? 1 : -1)); return; }
    go(S.i + (e.clientX < S.c.W * 0.33 ? -1 : 1));
  }
  function cancel(e) { if (S.press && S.press.id === e.pointerId) { release(); reading(null); wake(); } }

  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || !told() || S.text) return;
    const k = e.key, on = e.target.closest && e.target.closest("button, a");
    if (k === "ArrowRight") go(S.i + 1);
    else if (k === "ArrowLeft") go(S.i - 1);
    else if ((k === "ArrowUp" || k === "ArrowDown") && S.plate && S.plate.step && ready()) { const at = S.plate.step(k === "ArrowUp" ? 1 : -1, e.shiftKey, !S.laid); if (!S.paused) toggle(true); lay(at[0], at[1], true); }
    else if (k === " " && !on) toggle();
    else if (k === "Enter" && !on && S.sc.href) leave(S.sc.href);
    else return;
    e.preventDefault();
  }

  function resize() {
    if (!S.on) return;
    if (S.eyed) { S.eyed = S.held = false; clearTimeout(S.eyeAt); }
    unread();
    frame();
    S.plate = S.story.plates[S.sc.id](S.sc, S.c, null);
    if (S.plate.spot) S.spot = S.plate.spot;
    const all = S.plate.beats, b = all[Math.max(0, Math.min(all.length, S.n || 1) - 1)];
    beat(b, "cut");
    S.light.draw(1e6, false);
    S.moving = false;
  }
  let sized = 0;
  const onSize = () => { clearTimeout(sized); sized = setTimeout(resize, 120); };
  const onSee = () => { S.hidden = document.hidden; S.last = 0; if (!S.hidden) wake(); };

  const DAY = Object.freeze({ title: "The day in a minute", wait: "Reading the day", read, plates: ART.PLATES, figure: MODEL.figureText, ask: Object.freeze({ href: "/flows/ask/", text: "Ask about any of this" }) });

  function nothing(why) {
    const el = S.el;
    el.dlg.dataset.state = "none";
    el.day.textContent = S.story.title;
    el.fig.textContent = el.eye.textContent = el.note.textContent = "";
    el.say.textContent = el.live.textContent = why;
    el.words.dataset.on = el.words.dataset.said = "1";
  }

  async function open(from, at, story) {
    if (S.on) { if (told() && Number.isInteger(at)) go(at - 1); return; }
    S.story = story || DAY;
    S.back = from || document.activeElement;
    if (!S.el) S.el = build();
    S.sc = null; S.plate = null; S.laid = false; S.seats = null; S.eyed = false; S.level = 0; S.text = false;
    S.on = true; S.paused = false; S.held = false; S.hidden = document.hidden; S.t = 0; S.last = 0; S.fil = null; S.marks = []; S.until = 0; S.beatAt = 0; S.spot = null; S.counted = false;
    S.el.dlg.dataset.state = "wait";
    S.el.dlg.showModal();
    room();
    S.el.dlg.focus({ preventScroll: true });
    S.el.day.textContent = S.story.wait;
    const turn = S.turn = (S.turn || 0) + 1, soon = (work, ms) => Promise.race([work.catch(() => null), new Promise((r) => setTimeout(r, ms, null))]), [got] = await Promise.all([Promise.resolve().then(S.story.read).catch(() => null), UI.asset ? soon(UI.asset.load(), LATE_MS) : null]), m = got || { scenes: [], why: "This story could not be read." };
    if (!S.on || turn !== S.turn) return;
    if (!m.scenes.length) { nothing(m.why); return; }
    S.m = m;
    S.light = light(S.el.cv, { n: ART.N, accept: !!open.accept, keep: !!open.accept });
    S.el.day.replaceChildren(...(S.story.lead ? S.story.lead(m) : [h("b", null, m.said), " ", h("span", null, m.done ? "Closed" : "To " + F.tick(m.at) + " TRT")]));
    S.el.dlg.dataset.state = "on";
    S.el.read.hidden = false;
    S.el.pause.hidden = REDUCED.matches;
    frame();
    bars();
    addEventListener("resize", onSize);
    document.addEventListener("visibilitychange", onSee);
    go(Number.isInteger(at) ? at - 1 : 0);
  }

  function close() {
    if (!S.on) return;
    S.on = false;
    cancelAnimationFrame(S.raf); S.raf = 0;
    clearTimeout(S.eyeAt); clearTimeout(S.holdAt); S.held = S.eyed = false; S.press = null;
    removeEventListener("resize", onSize);
    document.removeEventListener("visibilitychange", onSee);
    if (S.light) { S.light.end(); S.light = null; }
    S.el.dlg.close();
    S.el.dlg.remove();
    S.el = null;
    if (/^#play/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    if (S.back && S.back.isConnected && S.back.focus) S.back.focus();
  }

  const seek = (i, ms) => { S.paused = S.seeks = true; go(i); S.seeks = false; S.el.words.dataset.said = ms >= (S.plate.say || 0) ? "1" : "0"; const end = S.t + ms; while (S.t < end) { S.t += 16; step(); } S.light.draw((S.t - S.beatAt) / 1000, (S.t - S.beatAt) / 1000 < S.until); S.moving = false; if (S.fills[i]) S.fills[i].style.transform = "scaleX(" + Math.min(1, ms / S.plate.T) + ")"; const box = S.marks.reduce((q, m) => [Math.min(q[0], m.p[0], m.p[2]), Math.min(q[1], m.p[1], m.p[3]), Math.max(q[2], m.p[0], m.p[2]), Math.max(q[3], m.p[1], m.p[3])], [1e9, 1e9, -1e9, -1e9]); return { scene: S.sc.id, marks: S.marks.length, filaments: S.fil.length, live: S.light.live, box, frames: S.light.frames() }; };
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { minute: Object.freeze({ open, close, seek, state: () => ({ on: S.on, i: S.i, scene: S.sc && S.sc.id, ids: S.m ? S.m.scenes.map((x) => x.id) : [], kinds: S.m ? S.m.scenes.map((x) => x.kind) : [] }), held: () => { const seats = new Set(S.fil.map((f) => f.key)); return { pic: S.c.pic, lost: S.marks.filter((m) => !seats.has(m.key)).length, marks: S.marks.map((m) => [m.key, ...m.p, m.tone]) }; }, accept(v) { open.accept = v; } }) }));
})();
