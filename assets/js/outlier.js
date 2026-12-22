(() => {
  "use strict";
  const MAX = 160, RUN = 3, OPEN = 0.86;

  function typed(path) {
    let s = String(path || "/");
    try { s = decodeURIComponent(s); } catch { s = String(path); }
    return s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").slice(0, MAX) || "/";
  }

  function run(a, b, a0, a1, b0, b1) {
    let best = [0, 0, 0], row = new Uint16Array(b1 - b0 + 1);
    for (let i = a0; i < a1; i++) {
      const next = new Uint16Array(b1 - b0 + 1);
      for (let j = b0; j < b1; j++) {
        if (a[i] !== b[j]) continue;
        const n = row[j - b0] + 1;
        next[j - b0 + 1] = n;
        if (n > best[0]) best = [n, i - n + 1, j - n + 1];
      }
      row = next;
    }
    return best;
  }

  function fit(from, to) {
    const a = [...from.toLowerCase()], b = [...to.toLowerCase()], A = new Uint8Array(a.length), B = new Uint8Array(b.length);
    const ends = (i, j) => { if (a[i] === "/" && b[j] === "/") A[i] = B[j] = 1; };
    const walk = (a0, a1, b0, b1) => {
      const [n, i, j] = run(a, b, a0, a1, b0, b1);
      if (n < RUN) return;
      A.fill(1, i, i + n);
      B.fill(1, j, j + n);
      walk(a0, i, b0, j);
      walk(i + n, a1, j + n, b1);
    };
    walk(0, a.length, 0, b.length);
    ends(0, 0);
    if (a.length > 1 && b.length > 1) ends(a.length - 1, b.length - 1);
    const own = [...from], theirs = [...to], sum = (x) => x.reduce((s, v) => s + v, 0);
    return { fits: A, shared: sum(A), wrong: own.filter((c, i) => !A[i]), missing: theirs.filter((c, j) => !B[j]), gap: Math.abs(a.length - b.length) };
  }

  function nearest(path, pages) {
    const words = new Set(path.toLowerCase().split(/[^\p{L}\p{N}]+/u));
    const all = pages.map((p, i) => ({ i, called: (p.also || []).some((w) => words.has(w)) ? 1 : 0, ...fit(path, p.href) }));
    const best = all.reduce((x, y) => (y.called - x.called || y.shared - x.shared || x.wrong.length - y.wrong.length || x.gap - y.gap) > 0 ? y : x);
    if (!best.wrong.length && !best.missing.length) { const own = [...path], theirs = [...pages[best.i].href]; best.fits = Uint8Array.from(own, (c, i) => (c === theirs[i] ? 1 : 0)); best.capital = own.filter((c, i) => c !== theirs[i]); }
    return { best, all };
  }

  const left = (row) => (row.wrong.length ? row.wrong : row.missing.length ? row.missing : row.capital || []);
  const said = (name, row) => {
    const n = left(row).length, one = n === 1, which = row.wrong.length ? (one ? "does not fit" : "do not fit") : row.missing.length ? (one ? "is missing" : "are missing") : one ? "is a capital" : "are capitals";
    return [`${one ? "One letter" : n + " letters"} ${which}.`, `The nearest page is ${name}.`];
  };

  if (typeof document === "undefined") { globalThis.__OutlierTest = { typed, fit, nearest, left, said }; return; }

  const root = document.getElementById("outlier");
  if (!root) return;
  const items = [...root.querySelectorAll(".ol-pages li")];
  const pages = items.map((li) => { const a = li.querySelector("a"); return { href: a.getAttribute("href"), said: a.dataset.said || a.textContent.trim(), also: (a.dataset.also || "").split(" ").filter(Boolean) }; });
  const path = typed(location.pathname), { best, all } = nearest(path, pages), page = pages[best.i], rest = left(best);
  if (!rest.length) return;
  const el = (tag, text) => { const x = document.createElement(tag); if (text !== undefined) x.textContent = text; return x; };
  const sky = root.querySelector(".ol-sky"), you = root.querySelector(".ol-you"), fall = root.querySelector(".ol-fall"), top = Math.max(1, ...all.map((r) => r.shared));

  sky.style.setProperty("--at", best.i);
  sky.style.setProperty("--d", rest.length);
  items.forEach((li, i) => { li.classList.toggle("is-near", i === best.i); li.style.setProperty("--k", (i === best.i ? 1 : top > 1 ? all[i].shared / top : 0).toFixed(3)); });

  const label = el("p"), chars = [...path];
  for (let i = 0; i < chars.length;) {
    const ok = best.fits[i];
    let j = i;
    while (j < chars.length && best.fits[j] === ok) j++;
    label.append(ok ? chars.slice(i, j).join("") : el("mark", chars.slice(i, j).join("")));
    i = j;
  }
  label.title = path;
  you.prepend(label);

  const first = items[0], last = items[items.length - 1], line = root.querySelector(".ol-line");
  function lean() {
    const a = first.getBoundingClientRect(), z = last.getBoundingClientRect();
    if (z.left > a.left) line.style.setProperty("--turn", Math.atan2(z.top - a.top, z.left - a.left).toFixed(5) + "rad");
  }

  function place() {
    lean();
    const room = fall.getBoundingClientRect().height, every = Math.max(1, Math.ceil(rest.length * (window.innerWidth < 2000 ? 26 : 40) / Math.max(room, 1)));
    fall.replaceChildren(...rest.filter((c, n) => n % every === 0).map((c, k) => { const i = el("i", c === " " ? "\u2423" : c); i.style.setProperty("--n", k * every); if (!best.wrong.length && best.missing.length) i.dataset.miss = "1"; return i; }));
    label.style.left = "";
    const edge = parseFloat(getComputedStyle(root.querySelector(".ol-say")).paddingLeft), box = label.getBoundingClientRect(), over = box.right - (document.documentElement.clientWidth - edge);
    if (over > 0) label.style.left = -6 - Math.min(over, box.left - edge) + "px";
  }
  place();
  addEventListener("resize", place);
  if (window.ResizeObserver) new ResizeObserver(place).observe(label);

  root.querySelector(".lead").replaceChildren(...said(page.said, best).flatMap((t, i) => (i ? [" ", el("span", t)] : [el("span", t)])));
  const [go, other] = root.querySelectorAll(".btns a");
  if (page.href !== "/") { go.href = page.href; go.textContent = "Open " + page.said; }
  else { go.href = "/"; go.textContent = "Go home"; other.href = "/lab/"; other.textContent = "Open the Lab"; }
  root.dataset.set = "1";

  const hand = you.querySelector("button");
  let from = null;
  hand.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    delete root.dataset.free;
    from = { y: e.clientY, h: fall.getBoundingClientRect().height, v: 0 };
    hand.setPointerCapture(e.pointerId);
  });
  hand.addEventListener("pointermove", (e) => {
    if (!from) return;
    from.v = Math.max(-0.12, Math.min(1, (e.clientY - from.y) / Math.max(1, from.h)));
    sky.style.setProperty("--pull", from.v.toFixed(4));
  });
  const drop = () => {
    if (!from) return;
    const there = from.v >= OPEN;
    from = null;
    if (there) { sky.style.setProperty("--pull", 1); location.assign(page.href); return; }
    root.dataset.free = "1";
    sky.style.setProperty("--pull", 0);
  };
  hand.addEventListener("touchmove", (e) => { if (from) e.preventDefault(); }, { passive: false });
  hand.addEventListener("pointerup", drop);
  hand.addEventListener("pointercancel", drop);
  addEventListener("pageshow", (e) => { if (e.persisted) sky.style.setProperty("--pull", 0); });
})();
