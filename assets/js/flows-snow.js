(() => {
  "use strict";
  const c = document.getElementById("fxSnow");
  if (!c) return;
  const b = document.getElementById("fxSnowB");
  const body = document.body, root = document.documentElement;
  const able = typeof Worker === "function" && typeof c.transferControlToOffscreen === "function";
  const PAD_TOP = 14, PAD_BELOW = 9, DRAPE = 0.8727, SILL_TOP = 28, SILL_H = 30, SILL_MIN_W = 900, SILL_LIFT = 2;
  const MIN_W = 56, MIN_H = 28, SLOW_MS = 4000, LATE_MS = 250, FOLLOW_MS = [160, 360, 640], Z_PAGE = 20, Z_BAR = 101, Z_SIDE = 121, Z_SILL = 99;
  const SEL = ".ui-card, .ui-mod, .ftg-card, .ft-strip, .ft-rail, .ft-gchart, .fv2-destination, .fx-doc > section, .fx-doc:not(:has(> section, > .fx-doc-list)), .fx-doc-term, .flows-auth__card, .fx-bar .fx-search, .fx-bar .ak-dock-tab, .fx-bar .ui-fresh, .fx-side, .fx-tabs";
  const CHROME = ".fx-side, .fx-bar, .fx-tabs";
  const NONE = ["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
  const STILL = { get matches() { return REDUCED.matches || paused; } };
  const GROUND = c.dataset.mode === "ground";
  const none = () => NONE.some((m) => m.matches);
  const keep = (v) => {
    try {
      if (v === undefined) return !/(?:^|; )fx_snow=off/.test(document.cookie);
      document.cookie = "fx_snow=" + (v ? "on; Max-Age=0" : "off; Max-Age=31536000") + "; Path=/flows; SameSite=Lax";
    } catch (_) { }
    return true;
  };
  const ids = new WeakMap(), caps = new Map(), SILL = {};
  let wanted = keep(), w = null, gave = false, next = 1, sig = "", sized = false, moved = false, scrolled = false, late = 0, framed = false, px = -1, py = 0, barTop = 0, ready = false;
  const size = () => ({ w: root.clientWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 });
  const ink = (v) => {
    c.style.color = v;
    const m = getComputedStyle(c).color.match(/[\d.]+/g) || [];
    return m.slice(0, 3).map(Number);
  };
  const seen = (el) => (el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
  const clipped = (el, r, memo) => {
    for (let p = el.parentElement; p && p !== body; p = p.parentElement) {
      let k = memo.get(p);
      if (!k) {
        const s = getComputedStyle(p), clip = s.overflowX !== "visible" || s.overflowY !== "visible";
        k = { clip, box: clip ? p.getBoundingClientRect() : null, moves: clip && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1) && /auto|scroll/.test(s.overflowX + s.overflowY) };
        memo.set(p, k);
      }
      if (!k.clip) continue;
      if (k.moves || r.top < k.box.top - 1 || r.left < k.box.left - 1 || r.right > k.box.right + 1) return true;
    }
    return false;
  };
  const idOf = (key) => {
    let id = ids.get(key);
    if (!id) { id = next++; ids.set(key, id); }
    return id;
  };
  const measure = () => {
    if (!w || GROUND) return;
    const sx = window.scrollX, sy = window.scrollY, vw = root.clientWidth, vh = window.innerHeight, memo = new Map(), list = [], give = [], live = new Set();
    const put = (id, kind, fixed, z, x, y, wd, ht, r, ch) => {
      let k = caps.get(id);
      const it = { id, kind, fixed, x, y, w: wd, h: ht, r, cw: wd, ch };
      if (!k) {
        const el = document.createElement("canvas");
        el.className = "fx-cap";
        el.setAttribute("aria-hidden", "true");
        el.style.position = fixed ? "fixed" : "absolute";
        el.style.zIndex = String(z);
        body.append(el);
        k = { el, at: "" };
        caps.set(id, k);
        it.cap = el.transferControlToOffscreen();
        give.push(it.cap);
      }
      const at = x + "," + y + "," + wd + "," + ch;
      if (k.at !== at) {
        k.at = at;
        k.el.style.left = x + "px";
        k.el.style.top = y - (kind === "sill" ? SILL_TOP : PAD_TOP) + "px";
        k.el.style.width = wd + "px";
        k.el.style.height = ch + "px";
      }
      live.add(id);
      list.push(it);
    };
    for (const el of document.querySelectorAll(SEL)) {
      if (el.parentElement.closest(SEL) || el.closest("dialog") || !seen(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < MIN_W || r.height < MIN_H || r.right <= 0 || r.left >= vw) continue;
      const chrome = el.closest(CHROME);
      if (!chrome && clipped(el, r, memo)) continue;
      const rad = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
      const x = Math.round(r.left + (chrome ? 0 : sx)), y = Math.round(r.top + (chrome ? 0 : sy)), wd = Math.round(r.width);
      put(idOf(el), "cap", Boolean(chrome), chrome ? (chrome.matches(".fx-side") ? Z_SIDE : Z_BAR) : Z_PAGE, x, y, wd, Math.round(r.height), rad, PAD_TOP + Math.ceil(rad * (1 - Math.cos(DRAPE))) + PAD_BELOW);
    }
    if (vw >= SILL_MIN_W && !document.querySelector(".fx-tabs")?.getClientRects().length) put(idOf(SILL), "sill", true, Z_SILL, 0, vh - SILL_LIFT, vw, SILL_H, 0, SILL_H);
    for (const [id, k] of caps) if (!live.has(id)) { k.el.remove(); caps.delete(id); }
    const now = list.map((it) => it.id + ":" + it.x + ":" + it.y + ":" + it.w + ":" + it.h + ":" + it.r).join("|");
    if (now === sig && !give.length) return;
    sig = now;
    w.postMessage({ t: "ledges", list, y: sy }, give);
  };
  const frame = () => {
    framed = false;
    if (!w) return;
    if (sized) { sized = false; w.postMessage({ t: "size", ...size() }); moved = true; }
    if (moved) { moved = false; measure(); }
    if (scrolled) {
      scrolled = false;
      w.postMessage({ t: "scroll", y: window.scrollY });
      const bar = document.querySelector(".fx-bar"), top = bar ? Math.round(bar.getBoundingClientRect().top) : 0;
      if (top !== barTop) { barTop = top; measure(); }
    }
    if (px >= 0) { w.postMessage({ t: "ptr", x: px, y: py }); px = -1; }
  };
  const ask = () => { if (!framed) { framed = true; requestAnimationFrame(frame); } };
  const soon = () => { clearTimeout(late); late = setTimeout(() => { moved = true; ask(); }, LATE_MS); };
  const burst = () => { moved = true; ask(); for (const ms of FOLLOW_MS) setTimeout(() => { moved = true; ask(); }, ms); };
  const paint = () => {
    if (!b) return;
    b.hidden = !able || none();
    b.setAttribute("aria-pressed", String(wanted && !gave));
  };
  const begin = () => {
    const off = c.transferControlToOffscreen();
    w = new Worker(c.dataset.src);
    w.onmessage = (e) => {
      const m = e.data || {};
      if (m.t === "live") { ready = true; if (wanted && !none()) body.dataset.snow = "on"; }
      else if (m.t === "stop") { gave = true; body.dataset.snow = "off"; paint(); }
      else if (m.t === "stats") c.dispatchEvent(new CustomEvent("snow:stats", { detail: m }));
    };
    w.onerror = () => { gave = true; body.dataset.snow = "off"; paint(); };
    const snow = ink("var(--label-1)"), cool = ink("var(--accent-soft)"), dark = ink("var(--ground-base)");
    c.style.color = "";
    w.postMessage({ t: "init", canvas: off, snow, cool, dark, padTop: PAD_TOP, sillTop: SILL_TOP, drape: DRAPE, still: STILL.matches, govern: c.dataset.govern !== "off", ground: GROUND, seed: Number(c.dataset.seed) || (Date.now() >>> 0), ...size() }, [off]);
    if (GROUND) return;
    const main = document.getElementById("flowsMain") || body;
    if (typeof ResizeObserver === "function") {
      const ro = new ResizeObserver(() => { moved = true; ask(); });
      ro.observe(main);
      ro.observe(body);
    }
    new MutationObserver((list) => {
      if (list.some((m) => m.type === "attributes")) burst(); else soon();
    }).observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "inert", "class", "open", "data-on", "aria-hidden", "aria-selected"] });
    body.addEventListener("transitionend", soon);
    setInterval(() => { if (!document.hidden && body.dataset.snow === "on") { moved = true; ask(); } }, SLOW_MS);
  };
  const sync = (fresh) => {
    const on = able && wanted && !none();
    if (on && !w) begin();
    if (w) {
      if (on) measure();
      w.postMessage({ t: "run", on: on && !document.hidden, still: STILL.matches, fresh: fresh === true });
    }
    body.dataset.snow = on && ready ? "on" : on ? body.dataset.snow || "" : "off";
    paint();
  };
  if (b) b.addEventListener("click", () => {
    wanted = gave ? true : !wanted;
    gave = false;
    keep(wanted);
    sync(true);
  });
  for (const m of [...NONE, REDUCED]) m.addEventListener("change", () => sync());
  window.addEventListener("fx:still", (e) => { paused = e.detail === true; sync(); });
  document.addEventListener("visibilitychange", () => sync());
  window.addEventListener("resize", () => { sized = true; ask(); });
  window.addEventListener("scroll", () => { scrolled = true; ask(); }, { passive: true });
  window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && w) { px = e.clientX; py = e.clientY; ask(); } }, { passive: true });
  c.addEventListener("snow:ask", (e) => { if (w) w.postMessage(Object.assign({ t: "stats" }, e.detail || {})); });
  paint();
  const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 200);
  if (document.readyState === "complete") idle(() => sync());
  else window.addEventListener("load", () => idle(() => sync()), { once: true });
})();
