(() => {
  "use strict";
  const forgive = (move) => { if (move) for (const told of [move.updateCallbackDone, move.ready, move.finished]) if (told) told.catch(() => {}); };
  addEventListener("unhandledrejection", (e) => { if (e.reason instanceof DOMException && /^Transition was /.test(e.reason.message)) e.preventDefault(); });
  addEventListener("pageswap", (e) => forgive(e.viewTransition));
  addEventListener("pagereveal", (e) => forgive(e.viewTransition));

  if (!window.CSS || !CSS.supports("animation-timeline: scroll()")) {
    const lift = () => document.body.toggleAttribute("data-lift", window.scrollY > 24);
    addEventListener("scroll", lift, { passive: true });
    lift();
  }

  const REST = 60, ROOMS = /^\/(?:$|lab\/|articles\/)/, asked = new Set([location.pathname]), saving = navigator.connection && navigator.connection.saveData;
  let soon = 0;
  const next = (e) => { const a = e.target instanceof Element && e.target.closest("a[href]"); return a && a.origin === location.origin && ROOMS.test(a.pathname) && !asked.has(a.pathname) ? a.pathname : null; };
  const fetchPage = (to) => {
    if (asked.has(to)) return;
    asked.add(to);
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = to;
    document.head.append(link);
  };
  if (!saving) {
    addEventListener("pointerover", (e) => { clearTimeout(soon); const to = next(e); if (to) soon = setTimeout(fetchPage, REST, to); }, { passive: true });
    for (const kind of ["pointerdown", "focusin"]) addEventListener(kind, (e) => { const to = next(e); if (to) fetchPage(to); }, { passive: true });
  }
})();
