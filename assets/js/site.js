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
})();
