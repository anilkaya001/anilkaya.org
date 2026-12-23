(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI) return;
  const own = document.getElementById("mnGroup"), kind = own && own.dataset.story;
  let asked = null;

  const sheet = (href) => new Promise((done) => {
    if (document.querySelector('link[href="' + href + '"]')) { done(); return; }
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    l.onload = l.onerror = done;
    document.head.append(l);
  });

  function ahead() {
    for (const i of document.querySelectorAll('i[data-defer="minute"], i[data-defer="odds"]')) {
      const l = document.createElement("link");
      l.rel = "preload";
      l.as = "script";
      l.href = i.dataset.src;
      if (![...document.scripts].some((q) => q.src === l.href)) document.head.append(l);
    }
  }

  function play(from, at) {
    if (!asked) ahead();
    if (!asked) asked = Promise.all([UI.defer("minute", { when: "now", free: true }), ...(own && own.dataset.css ? own.dataset.css.split(" ") : []).map(sheet)]);
    asked.then(() => { const now = window.FlowsUI; if (now.minute) now.minute.open(from, at, kind && now.play ? now.play.story(kind) : undefined); });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-minute]");
    if (b) play(b, 1);
  });

  const go = (m) => play([...document.querySelectorAll("[data-minute]")].find((b) => b.getClientRects().length), m[1] ? Number(m[1]) : 1);
  const asks = /^#play(?:=(\d{1,2}))?$/.exec(location.hash);
  if (asks) addEventListener("load", () => go(asks), { once: true });
  if (kind) addEventListener("hashchange", () => { const m = /^#play(?:=(\d{1,2}))?$/.exec(location.hash); if (m) go(m); });
})();
