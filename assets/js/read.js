(() => {
  "use strict";
  const page = document.querySelector(".read");
  if (!page) return;
  const root = document.documentElement, bar = page.querySelector(".read__bar"), toc = page.querySelector(".read__toc");
  const heads = [...page.querySelectorAll(".prose > h2")];
  const lit = () => !window.CSS || !CSS.supports("animation-timeline: scroll()");
  const room = () => Math.max(1, root.scrollHeight - window.innerHeight);
  const lead = () => parseFloat(getComputedStyle(heads[0] || root).scrollMarginTop) || 0;
  let links = [], asked = 0;

  heads.forEach((h, i) => { if (!h.id) h.id = "s" + (i + 1); });
  if (toc && heads.length > 1) {
    links = heads.map((h) => {
      const li = document.createElement("li"), a = document.createElement("a"), s = document.createElement("span");
      a.href = "#" + h.id;
      s.textContent = h.textContent;
      a.append(s);
      li.append(a);
      toc.append(li);
      return a;
    });
  }

  function place() {
    const full = room(), top = lead();
    heads.forEach((h, i) => { if (links[i]) links[i].parentNode.style.setProperty("--at", Math.min(1, Math.max(0, (h.getBoundingClientRect().top + window.scrollY - top) / full)).toFixed(4)); });
  }

  const notes = [...page.querySelectorAll(".ref")].map((a) => ({ a, n: document.getElementById(decodeURIComponent(a.hash.slice(1))) })).filter((x) => x.n);

  function look() {
    asked = 0;
    const y = window.scrollY, h = window.innerHeight, full = room();
    if (bar && lit()) bar.style.setProperty("--read", Math.min(1, y / full).toFixed(4));
    let now = -1;
    heads.forEach((x, i) => { if (x.getBoundingClientRect().top < h * 0.38) now = i; });
    if (y >= full - 2) now = heads.length - 1;
    links.forEach((a, i) => { if (i === now) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    let best = null, least = h * 0.3;
    for (const x of notes) { const d = Math.abs(x.a.getBoundingClientRect().top - h * 0.42); if (d < least) { least = d; best = x; } }
    for (const x of notes) { x.a.classList.toggle("is-lit", x === best); x.n.classList.toggle("is-lit", x === best); }
  }
  const ask = () => { if (!asked) asked = requestAnimationFrame(look); };

  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", () => { place(); ask(); });
  if (window.ResizeObserver) new ResizeObserver(() => { place(); ask(); }).observe(page);
  place();
  look();
})();
