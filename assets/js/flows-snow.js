(() => {
  "use strict";
  const c = document.getElementById("fxSnow");
  if (!c) return;
  const b = document.getElementById("fxSnowB"), body = document.body, root = document.documentElement;
  const near = /^Apple/.test(navigator.vendor || "");
  const able = near || (typeof Worker === "function" && typeof c.transferControlToOffscreen === "function");
  const NONE = ["(prefers-reduced-motion: reduce)", "(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));
  const none = () => NONE.some((m) => m.matches);
  const keep = (v) => {
    try {
      if (v === undefined) return !/(?:^|; )fx_snow=off/.test(document.cookie);
      document.cookie = "fx_snow=" + (v ? "on; Max-Age=0" : "off; Max-Age=31536000") + "; Path=/flows; SameSite=Lax";
    } catch (_) { }
    return true;
  };
  let wanted = keep(), w = null, gave = false, ready = false, held = false, sized = false, framed = false, px = -1, py = 0;
  const size = () => ({ w: root.clientWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 });
  const ink = (v) => {
    c.style.color = v;
    const m = getComputedStyle(c).color.match(/[\d.]+/g) || [];
    c.style.color = "";
    return m.slice(0, 3).map(Number);
  };
  const paint = () => {
    if (!b) return;
    b.hidden = !able || none();
    b.setAttribute("aria-pressed", String(wanted && !gave));
  };
  const frame = () => {
    framed = false;
    if (!w) return;
    if (sized) { sized = false; w.postMessage({ t: "size", ...size() }); }
    if (px >= 0) { w.postMessage({ t: "ptr", x: px, y: py }); px = -1; }
  };
  const ask = () => { if (!framed) { framed = true; requestAnimationFrame(frame); } };
  const hear = (m) => {
    if (m.t === "live") { ready = true; if (wanted && !none()) body.dataset.snow = "on"; }
    else if (m.t === "stop") { gave = true; body.dataset.snow = "off"; paint(); }
    else if (m.t === "stats") c.dispatchEvent(new CustomEvent("snow:stats", { detail: m }));
  };
  const lost = () => { gave = true; body.dataset.snow = "off"; paint(); };
  const begin = () => {
    const off = near ? c : c.transferControlToOffscreen();
    if (near) {
      const s = document.createElement("script"), kept = [];
      w = c.scene = { kept, hear, postMessage: (m) => kept.push(m) };
      s.onerror = lost;
      s.src = c.dataset.src;
      document.head.append(s);
    } else {
      w = new Worker(c.dataset.src);
      w.onmessage = (e) => hear(e.data || {});
      w.onerror = lost;
    }
    w.postMessage({ t: "init", canvas: off, snow: ink("var(--label-1)"), still: held, govern: c.dataset.govern !== "off", seed: Number(c.dataset.seed) || (Date.now() >>> 0), ...size() }, near ? [] : [off]);
  };
  const sync = (fresh) => {
    const on = able && wanted && !none();
    if (on && !w) begin();
    if (w) w.postMessage({ t: "run", on: on && !document.hidden, still: held, fresh: fresh === true });
    body.dataset.snow = on && ready ? "on" : on ? body.dataset.snow || "" : "off";
    paint();
  };
  if (b) b.addEventListener("click", () => {
    wanted = gave ? true : !wanted;
    gave = false;
    keep(wanted);
    sync(true);
  });
  for (const m of NONE) m.addEventListener("change", () => sync());
  window.addEventListener("fx:still", (e) => { held = e.detail === true; sync(); });
  document.addEventListener("visibilitychange", () => sync());
  window.addEventListener("resize", () => { sized = true; ask(); });
  window.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && w) { px = e.clientX; py = e.clientY; ask(); } }, { passive: true });
  c.addEventListener("snow:ask", (e) => { if (w) w.postMessage(Object.assign({ t: "stats" }, e.detail || {})); });
  paint();
  const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 200);
  if (document.readyState === "complete") idle(() => sync());
  else window.addEventListener("load", () => idle(() => sync()), { once: true });
})();
