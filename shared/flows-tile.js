export const TILE = Object.freeze({ max: 9, gap: 12, move: 0.6, size: 0.5, thin: 0.2, starve: 80, short: 60, grow: 1.35, weightMin: 0.4, weightMax: 4, deckMax: 520 });

export const TILE_SHAPES = Object.freeze({
  list: Object.freeze({ lo: 0.45, hi: 0.95, w: 260, h: 240, weight: 1 }),
  series: Object.freeze({ lo: 1.5, hi: 3.4, w: 320, h: 190, weight: 1.2 }),
  map: Object.freeze({ lo: 0.95, hi: 1.9, w: 320, h: 260, weight: 1.4 }),
  text: Object.freeze({ lo: 1.1, hi: 3, w: 280, h: 150, weight: 0.8 }),
  table: Object.freeze({ lo: 0.45, hi: 1.1, w: 310, h: 240, weight: 1 }),
  figure: Object.freeze({ lo: 1.1, hi: 2.6, w: 190, h: 120, weight: 0.5 }),
  note: Object.freeze({ lo: 1.4, hi: 7, w: 220, h: 88, weight: 0.4 }),
  offer: Object.freeze({ lo: 1.2, hi: 6, w: 260, h: 128, weight: 0.5 }),
});

const ACROSS = 0;
const DOWN = 1;
const EVEN = 1e-9;

const whole = (v) => Number.isSafeInteger(v) && v > 0;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const weightOf = (pane) => clamp(Number.isFinite(pane.weight) && pane.weight > 0 ? pane.weight : TILE_SHAPES[pane.shape].weight, TILE.weightMin, TILE.weightMax);
export const enlarged = (weight, steps) => clamp(weight * TILE.grow ** steps, TILE.weightMin, TILE.weightMax);

function sizesOf(length, gap, weights, least) {
  const n = weights.length, room = length - gap * (n - 1);
  if (room < n) return null;
  const need = least.reduce((a, v) => a + v, 0);
  let share;
  if (need >= room) share = least.map((v) => (room * v) / need);
  else {
    share = new Array(n).fill(0);
    const held = new Array(n).fill(false);
    for (;;) {
      let left = room, sum = 0;
      for (let i = 0; i < n; i++) if (held[i]) left -= least[i]; else sum += weights[i];
      let moved = false;
      for (let i = 0; i < n; i++) if (!held[i]) share[i] = (left * weights[i]) / sum;
      for (let i = 0; i < n; i++) if (!held[i] && share[i] < least[i]) { held[i] = true; share[i] = least[i]; moved = true; }
      if (!moved) break;
    }
  }
  const out = [];
  let run = 0, at = 0;
  for (let i = 0; i < n; i++) {
    run += share[i];
    const to = i === n - 1 ? room : Math.round(run);
    out.push(to - at);
    at = to;
  }
  return out.every((v) => v > 0) ? out : null;
}

export function paneCost(pane, rect, target, was, box) {
  const s = TILE_SHAPES[pane.shape], shape = Math.log(rect.w / rect.h);
  const under = Math.log(s.lo) - shape, over = shape - Math.log(s.hi), miss = Math.max(0, under, over);
  const short = Math.max(0, 1 - rect.w / s.w) + Math.max(0, 1 - rect.h / s.h);
  const size = Math.log((rect.w * rect.h) / target);
  const starved = Math.max(0, -size - TILE.thin);
  let move = 0;
  if (was) move = ((rect.x - was.x) ** 2 + (rect.y - was.y) ** 2 + (rect.w - was.w) ** 2 + (rect.h - was.h) ** 2) / (box.w ** 2 + box.h ** 2);
  return miss * miss + TILE.short * short + TILE.size * size * size + TILE.starve * starved * starved + TILE.move * move;
}

export function tile(panes, box, { gap = TILE.gap, was = null } = {}) {
  const n = panes.length;
  if (n > TILE.max) throw new RangeError("at most " + TILE.max + " panes");
  if (!whole(box.w) || !whole(box.h)) throw new RangeError("a box is whole pixels");
  if (!n) return Object.freeze({ rects: Object.freeze([]), cost: 0, short: Object.freeze([]), tried: 0 });
  const weights = panes.map(weightOf), total = weights.reduce((a, v) => a + v, 0), area = box.w * box.h;
  const target = weights.map((v) => (area * v) / total), old = panes.map((p) => (was && was.get(p.id)) || null);
  const leastW = panes.map((p) => TILE_SHAPES[p.shape].w), leastH = panes.map((p) => TILE_SHAPES[p.shape].h);
  const heavy = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += weights[k]; return s; };
  const widest = (i, j, of) => { let s = 0; for (let k = i; k < j; k++) s = Math.max(s, of[k]); return s; };
  const known = Array.from({ length: (n + 1) * (n + 1) * 2 }, () => new Map());
  let tried = 0;

  const best = (i, j, way, x, y, w, h) => {
    if (j - i === 1) return { cost: paneCost(panes[i], { x, y, w, h }, target[i], old[i], box), cuts: null };
    const memo = known[(i * (n + 1) + j) * 2 + way], key = ((x * 8192 + y) * 8192 + w) * 8192 + h;
    const had = memo.get(key);
    if (had) return had;
    let found = { cost: Infinity, cuts: null };
    const inner = j - i - 1, of = way === ACROSS ? leastW : leastH, length = way === ACROSS ? w : h;
    for (let mask = 1; mask < 1 << inner; mask++) {
      const cuts = [i];
      for (let b = 0; b < inner; b++) if (mask & (1 << b)) cuts.push(i + b + 1);
      cuts.push(j);
      const parts = cuts.length - 1, share = [], least = [];
      for (let k = 0; k < parts; k++) { share.push(heavy(cuts[k], cuts[k + 1])); least.push(widest(cuts[k], cuts[k + 1], of)); }
      const sizes = sizesOf(length, gap, share, least);
      if (!sizes) continue;
      tried++;
      let cost = 0, at = 0;
      for (let k = 0; k < parts && cost < found.cost; k++) {
        cost += way === ACROSS ? best(cuts[k], cuts[k + 1], DOWN, x + at, y, sizes[k], h).cost : best(cuts[k], cuts[k + 1], ACROSS, x, y + at, w, sizes[k]).cost;
        at += sizes[k] + gap;
      }
      if (cost < found.cost - EVEN) found = { cost, cuts, sizes };
    }
    memo.set(key, found);
    return found;
  };

  const rects = new Array(n);
  const place = (i, j, way, x, y, w, h) => {
    if (j - i === 1) { rects[i] = Object.freeze({ id: panes[i].id, x, y, w, h }); return; }
    const { cuts, sizes } = best(i, j, way, x, y, w, h);
    let at = 0;
    for (let k = 0; k < sizes.length; k++) {
      if (way === ACROSS) place(cuts[k], cuts[k + 1], DOWN, x + at, y, sizes[k], h);
      else place(cuts[k], cuts[k + 1], ACROSS, x, y + at, w, sizes[k]);
      at += sizes[k] + gap;
    }
  };

  const across = best(0, n, ACROSS, 0, 0, box.w, box.h), down = n === 1 ? across : best(0, n, DOWN, 0, 0, box.w, box.h);
  const way = down.cost < across.cost - EVEN ? DOWN : ACROSS, cost = Math.min(across.cost, down.cost);
  if (!Number.isFinite(cost)) return null;
  place(0, n, way, 0, 0, box.w, box.h);
  const short = rects.filter((r, i) => r.w < leastW[i] || r.h < leastH[i]).map((r) => r.id);
  return Object.freeze({ rects: Object.freeze(rects), cost, short: Object.freeze(short), tried });
}

export function deck(panes, width, { gap = TILE.gap } = {}) {
  const half = Math.floor((width - gap) / 2), rects = [], small = (p) => p.shape === "figure" && half >= TILE_SHAPES.figure.w - 40;
  const tall = (p, w) => { const s = TILE_SHAPES[p.shape]; return Math.round(clamp(w / Math.sqrt(s.lo * s.hi), s.h, TILE.deckMax)); };
  let y = 0;
  for (let i = 0; i < panes.length; ) {
    const pair = i + 1 < panes.length && small(panes[i]) && small(panes[i + 1]);
    const h = pair ? Math.max(tall(panes[i], half), tall(panes[i + 1], half)) : tall(panes[i], width);
    rects.push(Object.freeze({ id: panes[i].id, x: 0, y, w: pair ? half : width, h }));
    if (pair) rects.push(Object.freeze({ id: panes[i + 1].id, x: width - half, y, w: half, h }));
    y += h + gap;
    i += pair ? 2 : 1;
  }
  return Object.freeze({ rects: Object.freeze(rects), height: Math.max(0, y - gap) });
}

const WAYS = Object.freeze({
  left: (a, b) => (b.x + b.w <= a.x ? [a.x - b.x - b.w, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)] : null),
  right: (a, b) => (b.x >= a.x + a.w ? [b.x - a.x - a.w, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)] : null),
  up: (a, b) => (b.y + b.h <= a.y ? [a.y - b.y - b.h, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)] : null),
  down: (a, b) => (b.y >= a.y + a.h ? [b.y - a.y - a.h, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)] : null),
});

export function beside(rects, id, way) {
  const from = rects.find((r) => r.id === id), test = WAYS[way];
  if (!from || !test) return null;
  let found = null;
  for (const r of rects) {
    if (r === from) continue;
    const got = test(from, r);
    if (!got || got[1] <= 0) continue;
    if (!found || got[0] < found.far || (got[0] === found.far && got[1] > found.wide)) found = { id: r.id, far: got[0], wide: got[1] };
  }
  return found ? found.id : null;
}

export function reordered(order, id, to) {
  const from = order.indexOf(id);
  if (from < 0 || !Number.isInteger(to)) return order;
  const out = order.filter((x) => x !== id);
  out.splice(clamp(to, 0, out.length), 0, id);
  return out;
}
