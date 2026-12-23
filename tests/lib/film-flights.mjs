import { SIZES } from "./film-boot.mjs";

const middle = (f, j) => [(f[j] + f[j + 2]) / 2, (f[j + 1] + f[j + 3]) / 2];

function power(L, f, n) {
  let sum = 0;
  for (let i = 0; i < n; i++) { const j = i * L.F; sum += (f[j + 5] + f[j + 6]) * f[j + 4] * (Math.hypot(f[j + 2] - f[j], f[j + 3] - f[j + 1]) + 2 * f[j + 4]); }
  return sum;
}

function through(x0, y0, x1, y1, q) {
  let a = 0, b = 1;
  for (const [p, r] of [[x0 - x1, x0 - q.x0 - 1], [x1 - x0, q.x1 - 1 - x0], [y0 - y1, y0 - q.y0 - 3], [y1 - y0, q.y1 - 3 - y0]]) {
    if (!p) { if (r < 0) return false; } else if (p < 0) a = Math.max(a, r / p); else b = Math.min(b, r / p);
  }
  return a <= b;
}

export function crossed(L, pen, boxes) {
  const found = new Set();
  for (const [group, g] of pen.groups) for (const i of g.at) {
    const [x0, y0, x1, y1, , core, glow] = pen.f.subarray(i * L.F, i * L.F + 7);
    if (core + glow > 0.3 && Math.abs(x1 - x0) + Math.abs(y1 - y0) > 0.01) for (const q of boxes) if (q.id !== group && through(x0, y0, x1, y1, q)) found.add(`${q.text} (${group})`);
  }
  return [...found];
}

export function flights(own, sizes = ["phone", "desk"]) {
  const L = own.light, F = L.F, bad = [];
  for (const size of sizes) {
    const box = SIZES[size], reach = Math.hypot(box.W, box.H), run = new L.Run(own.film);
    run.open(0, box, "cut"); run.frame(run.T, 0);
    let now = 0;
    for (let n = 1; n < own.film.pictures.length; n++) {
      const before = power(L, run.air.f, run.air.n), name = `${size}, into ${own.film.pictures[n].id}`;
      run.open(n, box, "fly");
      let was = null, jump = 0, who = "";
      for (let ms = 0; ms <= run.enter + 2400; ms += 16) {
        now += 16;
        run.frame(ms, now);
        const a = run.air, here = new Map();
        if (!ms) { const p = power(L, a.f, a.n) / before; if (Math.abs(p - 1) > 0.02) bad.push(`${name}: the light at the turn is ${p.toFixed(3)} of what it was`); }
        for (let i = 0; i < a.n; i++) { const j = i * F; if (a.f[j + 5] + a.f[j + 6] >= 0.12) here.set(a.key[i], middle(a.f, j)); }
        if (was && ms <= run.enter) for (const [key, p] of here) { const q = was.get(key); if (!q) continue; const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d > jump) { jump = d; who = `${ms} ms, mark ${key % L.ROOM} of group ${Math.floor(key / L.ROOM)}`; } }
        was = here;
      }
      if (jump > reach * 0.06) bad.push(`${name}: a light leaps ${Math.round(jump)} px in one frame (${who})`);
      for (const later of [16, 2000, 2016]) run.frame(run.T, now + later);
      if (run.hand) bad.push(`${name}: the hand-over does not end`);
      const free = new L.Run(own.film);
      free.open(n, box, "cut"); free.frame(run.T, 0);
      let off = 0;
      for (let i = 0; i < free.pen.n * F; i++) off = Math.max(off, Math.abs(free.pen.f[i] - run.pen.f[i]));
      if (off > 1e-3 || free.pen.n !== run.pen.n) bad.push(`${name}: it does not end as the picture that was never flown to`);
    }
  }
  return bad;
}
