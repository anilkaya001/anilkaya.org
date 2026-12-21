(() => {
  "use strict";
  if (!("onpagereveal" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement, HOLD = ".bd-row, .ui-row, .pn-tip, li";
  const nameOf = (address) => {
    try {
      const u = new URL(address, location.href);
      return u.origin === location.origin && u.pathname === "/flows/ticker/" ? (u.searchParams.get("t") || "").toUpperCase() : "";
    } catch { return ""; }
  };
  const main = () => document.getElementById("flowsMain");
  const seen = (el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < window.innerHeight && getComputedStyle(el).visibility !== "hidden"; };
  const rowOf = (t) => { const a = [...document.querySelectorAll('a[href*="/flows/ticker/"]')].find((x) => nameOf(x.href) === t && seen(x)); return a ? a.closest(HOLD) || a : null; };
  let pressed = null;

  document.addEventListener("click", (e) => {
    const a = e.target.closest ? e.target.closest("a[href]") : null, t = a ? nameOf(a.href) : "";
    pressed = t ? { t, el: a.closest(HOLD) || a } : null;
  }, true);

  function carry(way, el, transition) {
    root.dataset.pass = way;
    if (el) el.style.viewTransitionName = "lx-open";
    const done = () => { delete root.dataset.pass; if (el) el.style.removeProperty("view-transition-name"); };
    for (const step of [transition.updateCallbackDone, transition.ready]) if (step) step.catch(() => {});
    transition.finished.then(done, done);
  }

  window.addEventListener("pageswap", (e) => {
    if (!e.viewTransition) return;
    const to = e.activation && e.activation.entry ? nameOf(e.activation.entry.url) : "", here = nameOf(location.href);
    const row = to && !here ? (pressed && pressed.t === to && seen(pressed.el) ? pressed.el : rowOf(to)) : null;
    carry("out", row || (here && !to ? main() : null), e.viewTransition);
  });

  window.addEventListener("pagereveal", (e) => {
    if (!e.viewTransition) return;
    const past = window.navigation && window.navigation.activation && window.navigation.activation.from, was = past ? nameOf(past.url) : "", here = nameOf(location.href);
    carry("in", here && !was ? main() : was && !here ? rowOf(was) : null, e.viewTransition);
  });
})();
