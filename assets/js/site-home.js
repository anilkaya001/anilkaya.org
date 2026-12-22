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
    const eye = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { eye.disconnect(); run(); } }, { rootMargin: "25% 0px" });
    eye.observe(el);
  };

  const engine = () => load("light.js");
  const calls = (e) => (e.target && e.target.closest ? e.target.closest("[data-play]") : null);
  document.addEventListener("click", (e) => {
    const el = calls(e);
    if (!el || window.Light || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    el.setAttribute("aria-busy", "true");
    engine().then(() => window.Light.play(el.dataset.play, { at: el.dataset.at, from: el })).catch(() => { location.href = el.href || "/lab/"; }).finally(() => el.removeAttribute("aria-busy"));
  }, true);
  for (const type of ["pointerover", "focusin", "touchstart"]) document.addEventListener(type, (e) => { const el = calls(e); if (el && !window.Light) engine().then(() => window.Light.warm(el.dataset.play)).catch(() => {}); }, { passive: true });
  const ideas = () => engine().then(() => { const all = window.Light.ideas, n = all.length, day = Math.floor(Date.now() / 864e5); return { read: all[day % n], lab: all[(day + (n >> 1)) % n] }; });
  const offer = (el, it) => { el.dataset.play = it.id; el.href = it.href + "#play"; el.textContent = it.title; };
  if (/^#play/.test(location.hash)) engine().catch(() => {});
  else addEventListener("load", () => { const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200)); idle(() => engine().catch(() => {}), { timeout: 6000 }); }, { once: true });

  const sky = document.getElementById("roomSky");
  soon(sky, () => inTurn(["course-catalog.js", "skill-catalog.js", "storage.js", "lab-sky.js"]).then(() => {
    const S = window.IEWTStorage, courses = window.TOPIC_META || [], skills = window.SKILL_CATALOG || [], small = matchMedia("(max-width: 767.98px)"), view = window.Lab.sky(sky, { kind: () => (small.matches ? "tall" : "wide"), box: (W, H) => (small.matches ? { x: 14, y: 20, w: W - 28, h: H - 28 } : { x: W * 0.03, y: H * 0.08, w: W * 0.94, h: H * 0.84 }) }), note = document.getElementById("roomSkyNote");
    let progress = S ? S.progress() : {}, mastery = S && S.skillMastery ? S.skillMastery() : {};
    const now = new Date(), own = Object.values(progress).some((c) => c && c.done && c.done.length) || Object.values(mastery).some((m) => m && m.level > 0);
    if (!own) {
      progress = Object.fromEntries(courses.map((c) => [c.id, { done: Array.from(window.Lab.sky.LESSONS[c.id] || "", (_, i) => i) }]));
      mastery = Object.fromEntries(skills.map((s) => [s.id, { level: 5, dueDay: "9999-12-31" }]));
    }
    if (note) note.textContent = own ? "Your sky today." : "A finished sky: " + courses.length + " courses, " + skills.length + " skills. Yours begins dark.";
    const today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    view.update({ progress, mastery, today });
    sky.dataset.ready = "1";
    const play = document.getElementById("roomLabPlay");
    ideas().then(({ lab }) => {
      const stars = skills.filter((s) => s.courseId === lab.id).map((s) => s.id);
      offer(play, lab);
      if (!stars.length) return;
      view.update({ progress, mastery, today, next: stars[0] });
      for (const [on, off] of [["pointerenter", "pointerleave"], ["focus", "blur"]]) { play.addEventListener(on, () => view.find(stars)); play.addEventListener(off, () => view.find(null)); }
      play.dataset.ready = "1";
    }).catch(() => {});
    const arrive = () => view.arrive();
    if (!("IntersectionObserver" in window)) { arrive(); return; }
    const eye = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { eye.disconnect(); arrive(); } }, { threshold: 0.45 });
    eye.observe(sky);
  }).catch(() => { sky.dataset.ready = "0"; }));

  const idea = document.getElementById("roomIdea"), go = document.getElementById("roomPlay");
  soon(idea, () => ideas().then(({ read }) => { offer(go, read); return window.Light.poster(idea, read.id); }).then(() => { idea.dataset.ready = "1"; }).catch(() => { idea.dataset.ready = "0"; }));

  const surface = document.getElementById("roomSurface");
  soon(surface, () => load("flows-door.js").then(() => { surface.dataset.ready = "1"; }).catch(() => { surface.dataset.ready = "0"; }));
})();
