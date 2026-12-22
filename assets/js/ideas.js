(() => {
  "use strict";
  const STAY = 90;
  const list = document.querySelector(".ideas__list"), light = window.Light;
  if (!list) return;
  const rows = [...list.children], wide = matchMedia("(min-width: 1024px)"), drawn = new Map();
  let on = rows.findIndex((r) => r.classList.contains("is-on"));

  function draw(row) {
    if (!light || drawn.has(row)) return;
    drawn.set(row, light.poster(row.querySelector(".ideas__pic"), row.dataset.idea));
  }

  function show(row) {
    const i = rows.indexOf(row);
    if (i < 0) return;
    if (i !== on) { rows[on] && rows[on].classList.remove("is-on"); row.classList.add("is-on"); on = i; }
    draw(row);
  }

  const seen = window.IntersectionObserver ? new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting && !wide.matches) { draw(e.target); seen.unobserve(e.target); } }, { rootMargin: "200px" }) : null;
  for (const row of rows) {
    const t = row.querySelector(".ideas__t");
    let soon = 0;
    t.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch" && wide.matches) { clearTimeout(soon); soon = setTimeout(show, STAY, row); } });
    t.addEventListener("pointerleave", () => clearTimeout(soon));
    t.addEventListener("focus", () => { if (wide.matches) show(row); });
    if (seen) seen.observe(row);
  }
  list.addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], at = rows.findIndex((r) => r.contains(document.activeElement));
    if (!step || at < 0) return;
    e.preventDefault();
    rows[Math.min(rows.length - 1, Math.max(0, at + step))].querySelector(".ideas__t").focus();
  });
  const start = () => { if (wide.matches) show(rows[Math.max(0, on)]); };
  wide.addEventListener("change", start);
  start();
})();
