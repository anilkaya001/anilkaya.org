(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI) return;
  let asked = null;

  function sheet() {
    const own = document.getElementById("mnGroup"), href = own && own.dataset.css;
    if (!href || document.querySelector('link[href="' + href + '"]')) return Promise.resolve();
    return new Promise((done) => {
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = href;
      l.onload = l.onerror = done;
      document.head.append(l);
    });
  }

  function play(from, at) {
    if (!asked) asked = Promise.all([UI.defer("minute", { when: "now" }), sheet()]);
    asked.then(() => window.FlowsUI.minute.open(from, at));
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-minute]");
    if (b) play(b, 1);
  });

  const asks = /^#play(?:=(\d))?$/.exec(location.hash);
  if (asks) addEventListener("load", () => play([...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length), asks[1] ? Number(asks[1]) : 1), { once: true });
})();
