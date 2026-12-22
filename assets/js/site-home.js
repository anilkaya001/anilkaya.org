(() => {
  "use strict";
  const here = document.currentScript, mark = here && /\?.*$/.exec(here.src), stamp = mark ? mark[0] : "";
  const got = new Map();
  const load = (file) => {
    if (!got.has(file)) got.set(file, new Promise((done, fail) => {
      const el = document.createElement("script");
      el.src = "/assets/js/" + file + stamp;
      el.onload = done;
      el.onerror = () => { got.delete(file); el.remove(); fail(new Error(file)); };
      document.head.append(el);
    }));
    return got.get(file);
  };
  const inTurn = (files) => files.reduce((p, f) => p.then(() => load(f)), Promise.resolve());
  const soon = (el, run) => {
    if (!el) return;
    if (!("IntersectionObserver" in window)) { run(); return; }
    const eye = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { eye.disconnect(); run(); } }, { rootMargin: "70% 0px" });
    eye.observe(el);
  };

  const engine = () => load("light.js");
  const play = document.getElementById("playSite");
  if (play) {
    play.addEventListener("click", (e) => {
      if (window.Light) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      play.setAttribute("aria-busy", "true");
      engine().then(() => window.Light.play("site", { from: play })).catch(() => { location.href = "/lab/"; }).finally(() => play.removeAttribute("aria-busy"));
    }, true);
    for (const type of ["pointerenter", "focus", "touchstart"]) play.addEventListener(type, () => engine().then(() => window.Light.warm && window.Light.warm("site")).catch(() => {}), { once: true, passive: true });
  }
  if (/^#play/.test(location.hash)) engine().catch(() => {});
  else addEventListener("load", () => { const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200)); idle(() => engine().catch(() => {}), { timeout: 6000 }); }, { once: true });

  const sky = document.getElementById("roomSky");
  soon(sky, () => inTurn(["course-catalog.js", "skill-catalog.js", "storage.js", "lab-sky.js"]).then(() => {
    const S = window.IEWTStorage, all = (window.TOPIC_META || []).map((t) => t.id), path = (window.LEARNING_PATHS || [])[0];
    const view = window.Lab.sky(sky);
    const progress = S ? S.progress() : {}, mastery = S && S.skillMastery ? S.skillMastery() : {}, now = new Date();
    view.update({ progress, mastery, today: now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0") });
    sky.dataset.ready = "1";
    const lit = Object.values(progress).some((list) => Array.isArray(list) && list.length);
    const arrive = () => { view.arrive(); if (!lit) view.path(path ? path.courses : all); };
    if (!("IntersectionObserver" in window)) { arrive(); return; }
    const eye = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { eye.disconnect(); arrive(); } }, { threshold: 0.45 });
    eye.observe(sky);
  }).catch(() => { sky.dataset.ready = "0"; }));

  const surface = document.getElementById("roomSurface");
  soon(surface, () => load("flows-door.js").then(() => { surface.dataset.ready = "1"; }).catch(() => { surface.dataset.ready = "0"; }));
})();
