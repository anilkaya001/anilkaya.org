(() => {
  "use strict";

  const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

  function floatPoints(n, anchor) {
    if (!n || !anchor || reduce()) return;
    const r = anchor.getBoundingClientRect();
    if (!r.width) return;
    const mark = document.createElement("span");
    mark.className = "fx-points";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "+" + n;
    mark.style.left = r.left + Math.min(24, r.width / 2) + "px";
    mark.style.top = r.bottom - 6 + "px";
    document.body.appendChild(mark);
    setTimeout(() => mark.remove(), 920);
  }

  function wrong(host) {
    if (!host || reduce() || !host.animate) return;
    host.animate([{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(4px)" }, { transform: "none" }], { duration: 220, easing: "ease-out" });
  }

  function sweep(nodes, step) {
    nodes.forEach((node, i) => {
      if (!node.animate) return;
      node.animate([{ filter: "brightness(1)" }, { filter: "brightness(1.8) drop-shadow(0 0 6px rgba(223, 230, 245, 0.8))", offset: 0.35 }, { filter: "brightness(1)" }], { duration: 760, delay: i * step, easing: "ease-out" });
    });
  }

  function moduleDone(box) {
    if (!box || reduce()) return;
    sweep([...box.querySelectorAll(".spine__seg")], 60);
  }

  function celebrate(message, spine) {
    if (window.toast) window.toast(message || "Done.");
    if (spine && !reduce()) sweep([...spine.querySelectorAll(".spine__seg")], 26);
  }

  function reveal(box, { stagger = 0 } = {}) {
    if (!box || reduce() || !box.animate) return;
    const plot = box.querySelector(".plot__svg") || box;
    plot.animate([{ clipPath: "inset(-20px 100% -20px -20px)", opacity: 0.2 }, { clipPath: "inset(-20px -20px -20px -20px)", opacity: 1 }], { duration: 520, delay: Math.min(stagger, 6) * 60, easing: EASE, fill: "backwards" });
  }

  const NUMBER = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
  const shape = (d) => d.replace(NUMBER, "0");
  function flow(from, to, ms = 160) {
    const olds = [...from.querySelectorAll("path[d]")], news = [...to.querySelectorAll("path[d]")], moves = [];
    if (olds.length !== news.length || news.length > 600) return false;
    for (let i = 0; i < news.length; i++) {
      const a = olds[i].getAttribute("d"), b = news[i].getAttribute("d");
      if (a === b) continue;
      if (a.length > 60000 || shape(a) !== shape(b)) continue;
      moves.push([news[i], b, a.match(NUMBER).map(Number), b.match(NUMBER).map(Number), b.split(NUMBER)]);
    }
    const was = [...from.querySelectorAll("use")], now = [...to.querySelectorAll("use")], dots = [];
    if (was.length === now.length && now.length < 3000) now.forEach((node, i) => {
      const x0 = +was[i].getAttribute("x"), y0 = +was[i].getAttribute("y"), x1 = +node.getAttribute("x"), y1 = +node.getAttribute("y");
      if (x0 !== x1 || y0 !== y1) dots.push([node, x0, y0, x1, y1]);
    });
    if (!moves.length && !dots.length) return false;
    const start = performance.now();
    const draw = (p) => {
      for (const [node, , a, b, cut] of moves) { let d = cut[0]; for (let k = 0; k < b.length; k++) d += (a[k] + (b[k] - a[k]) * p).toFixed(2) + cut[k + 1]; node.setAttribute("d", d); }
      for (const [node, x0, y0, x1, y1] of dots) { node.setAttribute("x", (x0 + (x1 - x0) * p).toFixed(2)); node.setAttribute("y", (y0 + (y1 - y0) * p).toFixed(2)); }
    };
    const step = (t) => {
      const p = Math.min(1, (t - start) / ms);
      if (p < 1 && to.isConnected) { draw(1 - (1 - p) ** 3); requestAnimationFrame(step); return; }
      for (const [node, d] of moves) node.setAttribute("d", d);
      for (const [node, , , x1, y1] of dots) { node.setAttribute("x", x1); node.setAttribute("y", y1); }
    };
    draw(0);
    requestAnimationFrame(step);
    return true;
  }

  function swap(host, box) {
    if (!host) return;
    const before = host.querySelector(".plot__svg");
    host.replaceChildren(box);
    if (!before) { reveal(box); return; }
    if (!reduce()) flow(before, box);
  }

  function landed(box) {
    if (!box || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const r = box.getBoundingClientRect();
    if (r.top > innerHeight - 120 || r.bottom < 60) box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  const turns = new WeakMap();
  function pageTurn(host, dir, swapIn, { here = true, stays = null } = {}) {
    if (!host) return;
    const turn = {}, still = reduce(), d = dir < 0 ? -1 : 1;
    turns.set(host, turn);
    const arrive = () => {
      if (turns.get(host) !== turn) return;
      host.style.transition = "none";
      host.style.opacity = "1";
      const kept = stays && stays(), moving = kept && kept.parentElement ? [...kept.parentElement.children].filter((node) => node !== kept) : [host];
      if (!still && host.animate) for (const node of moving) node.animate([{ opacity: 0.25, transform: `translateX(${d * 14}px)` }, { opacity: 1, transform: "none" }], { duration: 180, easing: EASE });
    };
    if (here) { Promise.resolve(swapIn()).finally(arrive); return; }
    host.style.transition = still ? "none" : "opacity 140ms linear";
    host.style.opacity = "0";
    setTimeout(() => { Promise.resolve(swapIn()).finally(arrive); }, still ? 0 : 140);
  }

  const none = () => {};
  window.FX = { correct: none, wrong, floatPoints, moduleDone, celebrate, ignite: none, reveal, swap, flow, runState: none, landed, coin: none, streakUp: none, setStreakState: none, pageTurn };
})();
