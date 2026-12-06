(() => {
  "use strict";
  const ENCODE_STEPS = 1024;
  const decode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const encode = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const linear = (rgb) => rgb.map((v) => decode(v / 255));
  const hash = (i) => {
    let r = Math.imul(i | 0, 0x9e3779b1) ^ 0x85ebca6b;
    r = Math.imul(r ^ (r >>> 15), 0x2c1b3c6d);
    r = Math.imul(r ^ (r >>> 12), 0x297a2d39);
    return ((r ^ (r >>> 15)) >>> 0) / 4294967296;
  };
  const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));
  const threshold = (x, y) => {
    const a = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
    return a - Math.floor(a);
  };
  function encodeTable() {
    const table = new Float64Array(ENCODE_STEPS + 2);
    for (let k = 0; k < table.length; k++) table[k] = 255 * encode(Math.min(1, (k / ENCODE_STEPS) ** 2));
    return table;
  }
  function codeOf(v, i, j, c, table, dither) {
    const s = Math.sqrt(v <= 0 ? 0 : v >= 1 ? 1 : v) * ENCODE_STEPS, k = s | 0;
    return Math.floor(table[k] + (table[k + 1] - table[k]) * (s - k) + (dither ? threshold(i + 5 * c, j + 3 * c) : 0.5));
  }
  function ambient(v, field) {
    const s = field.base;
    let i = 1;
    while (i < s.length - 1 && v > s[i].at) i++;
    const a = s[i - 1], b = s[i], k = Math.min(1, Math.max(0, (v - a.at) / (b.at - a.at)));
    const out = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const lo = decode(a.rgb[c] / 255); out[c] = lo + (decode(b.rgb[c] / 255) - lo) * k; }
    return out;
  }
  function twinkle(bulb, t, g) {
    if (!(bulb.rate > 0)) return 1;
    const turn = bulb.rate * t + bulb.phase, x = (turn - Math.floor(turn)) / g.dip;
    return x >= 1 ? 1 : 1 - g.depth * (0.5 - 0.5 * Math.cos(6.283185307179586 * x));
  }
  function fieldOf(list) {
    if (!Array.isArray(list) || list[0] !== 2 || list.some((v) => typeof v !== "number" || v !== v)) return null;
    let at = 1;
    const take = (n) => { at += n; return list.slice(at - n, at); };
    const base = [], emitters = [], greens = [], palette = [];
    for (let n = take(1)[0]; n > 0; n--) { const [p, r, g, b] = take(4); base.push({ at: p, rgb: [r, g, b] }); }
    for (let n = take(1)[0]; n > 0; n--) { const [x, y, rx, ry, r, g, b, power] = take(8); emitters.push({ x, y, rx, ry, rgb: [r, g, b], power }); }
    const [flux, height, limit, area, most, seed, low, high, skew, sigma] = take(10);
    const stars = { area, most, seed, low, high, skew, sigma, cold: take(3), warm: take(3) };
    const [band, crowd, reach, depth, slow, fast, dip, jitter, sown, rise, span, top, sag, deep, droop] = take(15);
    const [body, fringe, step, short, long, half, taper, floor, over, ambient] = take(10);
    const cool = take(3), [frost, rime, mound, sheen] = take(4), bark = take(3), snow = take(3);
    for (let n = take(1)[0]; n > 0; n--) greens.push(take(3));
    const [pitch, drop, sway, size, edge, line, glow, halo, power, every, cast, near, fill, hot, front] = take(15);
    for (let n = take(1)[0]; n > 0; n--) palette.push(take(3));
    const [span2, room, far2, sown2, every2, least, more, apart, lowest, highest, nearer, farther, heap, hoar, small, shine, ring, thrown, close, lights, each, crown, skirt] = take(23);
    const [crest, a, l, p, b2, m, q, fall] = take(8);
    if (at !== list.length || base.length < 2 || !palette.length || !greens.length) return null;
    const yard = { band: span2, room, reach: far2, seed: sown2, every: every2, least, more, apart, low: lowest, high: highest, near: nearer, far: farther, mound: heap, frost: hoar, size: small, glow: shine, halo: ring, cast: thrown, close, lights, each, crown, skirt, bank: { top: crest, a, l, p, b: b2, m, q, fall } };
    const fir = { body, fringe, step, short, long, half, taper, low: floor, over, ambient, cool, frost, rime, mound, sheen, bark, snow, greens };
    const bulb = { pitch, drop, sway, size, edge, floor: line, glow, halo, power, every, cast, near, fill, hot, front };
    return { base, emitters, flux, height, limit, stars, garland: { band, most: crowd, reach, depth, slow, fast, dip, jitter, seed: sown, rise, span, top, sag, deep, droop, fir, bulb, palette }, yard };
  }
  function gridOf(w, h, field) {
    const k = Math.min(1, Math.sqrt(field.limit / (Math.max(1, w) * Math.max(1, h))));
    return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };
  }
  function layout(cols, rows, w, h, field) {
    const s = field.stars, stars = [];
    const count = Math.min(s.most, Math.round((w * h) / s.area));
    for (let n = 0; n < count; n++) {
      const k = s.seed + n * 4, peak = s.low * Math.pow(s.high / s.low, Math.pow(hash(k + 2), s.skew)), tone = hash(k + 3), rgb = [0, 0, 0];
      for (let c = 0; c < 3; c++) { const cold = decode(s.cold[c] / 255); rgb[c] = peak * (cold + (decode(s.warm[c] / 255) - cold) * tone); }
      stars.push({ x: Math.min(cols - 1, Math.floor(hash(k) * cols)), y: Math.min(rows - 1, Math.floor(hash(k + 1) * rows)), rgb });
    }
    return { cols, rows, w, h, stars };
  }
  function painter(scene, field) {
    const { cols, rows, stars } = scene;
    const table = encodeTable(), hh = field.height * field.height, far = 2 * field.stars.sigma * field.stars.sigma;
    const pools = field.emitters.map((e) => ({ x: e.x, y: e.y, rx: e.rx, ry: e.ry, k: field.flux * e.power, c: [decode(e.rgb[0] / 255), decode(e.rgb[1] / 255), decode(e.rgb[2] / 255)] }));
    const byRow = new Map();
    for (const s of stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = s.x + dx, y = s.y + dy, k = Math.exp(-(dx * dx + dy * dy) / far);
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      if (!byRow.has(y)) byRow.set(y, []);
      byRow.get(y).push(x, k * s.rgb[0], k * s.rgb[1], k * s.rgb[2]);
    }
    const line = new Float64Array(cols * 3);
    const frame = (pixels, dither) => {
      for (let j = 0; j < rows; j++) {
        const v = (j + 0.5) / rows, a = ambient(v, field), spots = byRow.get(j);
        for (let i = 0; i < cols; i++) {
          const u = (i + 0.5) / cols;
          let r = a[0], gr = a[1], b = a[2];
          for (let p = 0; p < pools.length; p++) {
            const e = pools[p], dx = (u - e.x) / e.rx, dy = (v - e.y) / e.ry, f = e.k * lamp((dx * dx + dy * dy) / hh);
            r += f * e.c[0];
            gr += f * e.c[1];
            b += f * e.c[2];
          }
          line[i * 3] = r;
          line[i * 3 + 1] = gr;
          line[i * 3 + 2] = b;
        }
        if (spots) for (let n = 0; n < spots.length; n += 4) {
          line[spots[n] * 3] += spots[n + 1];
          line[spots[n] * 3 + 1] += spots[n + 2];
          line[spots[n] * 3 + 2] += spots[n + 3];
        }
        for (let i = 0; i < cols; i++) {
          const to = (j * cols + i) * 4;
          pixels[to] = codeOf(line[i * 3], i, j, 0, table, dither);
          pixels[to + 1] = codeOf(line[i * 3 + 1], i, j, 1, table, dither);
          pixels[to + 2] = codeOf(line[i * 3 + 2], i, j, 2, table, dither);
          pixels[to + 3] = 255;
        }
      }
    };
    return { frame };
  }
  function eaveGrid(w, dpr, field) {
    const g = field.garland, k = Math.min(Math.max(1, dpr), Math.sqrt(g.most / (Math.max(1, w) * g.band))), cols = Math.max(1, Math.round(w * k));
    return { cols, rows: Math.max(1, Math.min(Math.round(g.band * k), Math.floor(g.most / cols))) };
  }
  const lookOf = (f) => ({ f, greens: f.greens.map(linear), bark: linear(f.bark), snow: linear(f.snow) });
  function sprig(items, look, rnd, bx, by, ang, reach, z, k) {
    const { f, greens, bark, snow } = look;
      const dx = Math.cos(ang), dy = Math.sin(ang), bend = (0.01 + 0.018 * rnd(k + 7)) * Math.abs(dx);
    let long = reach;
    if (by + dy * long + bend * long * long > f.low) long = Math.max(0, bend > 1e-9 ? (Math.sqrt(dy * dy + 4 * bend * (f.low - by)) - dy) / (2 * bend) : (f.low - by) / dy);
    const at = (t) => [bx + dx * long * t, by + dy * long * t + bend * long * long * t * t];
    const tone = 0.55 + 0.8 * z, count = Math.max(2, Math.floor(long / f.step)), end = at(1);
    items.push({ kind: 0, z: z - 0.0005, x0: bx, y0: by, x1: end[0], y1: end[1], half: 0.45, taper: 0, rgb: bark, tip: bark });
    for (let n = 1; n <= count; n++) {
      const t = n / count, p = at(t), q = at(Math.min(1, t + 0.02)), along = n === count ? ang : Math.atan2(q[1] - p[1], q[0] - p[0]);
      for (let side = n === count ? 0 : -1; side <= 1; side += 2) {
        const kk = k + n * 31 + (side > 0 ? 7 : 0);
        if (rnd(kk + 100) < 0.06) continue;
        const a = along + side * (0.5 + 0.4 * rnd(kk + 101)), size = (f.short + f.long * rnd(kk + 102)) * (1 - 0.4 * t * t);
        const x1 = p[0] + Math.cos(a) * size, y1 = p[1] + Math.sin(a) * size;
        if (y1 > f.low + f.over) continue;
        const shade = tone * (0.8 + 0.4 * rnd(kk + 103)) * (t > 0.7 ? 1.2 : 1), green = greens[Math.min(greens.length - 1, Math.floor(rnd(kk + 104) * greens.length))];
        const rime = rnd(kk + 105) < f.frost + 0.4 * Math.max(0, -Math.sin(a)) ? (0.25 + 0.55 * rnd(kk + 107)) * (0.5 + 0.5 * z) : 0;
        const rgb = [green[0] * shade, green[1] * shade, green[2] * shade];
        items.push({ kind: 0, z: z + 0.0001 * n, x0: p[0], y0: p[1], x1, y1, half: f.half * (0.8 + 0.4 * rnd(kk + 106)), taper: f.taper, rgb, tip: [rgb[0] + (snow[0] * f.rime - rgb[0]) * rime, rgb[1] + (snow[1] * f.rime - rgb[1]) * rime, rgb[2] + (snow[2] * f.rime - rgb[2]) * rime] });
      }
    }
    if (z > 0.45 && rnd(k + 8) < f.mound && Math.abs(dx) > 0.55) {
      const from = 0.15 + 0.2 * rnd(k + 9), to = from + 0.35 + 0.35 * rnd(k + 10);
      for (let m = 0; m <= 7; m++) {
        const p = at(Math.min(1, from + (to - from) * m / 7)), bell = Math.sin(Math.PI * m / 7);
        items.push({ kind: 1, z: z + 0.02, x: p[0] + (rnd(k + 40 + m) - 0.5) * 1.2, y: p[1] - 0.7 - 0.5 * bell - 0.5 * rnd(k + 50 + m), r: 0.7 + (0.7 + 0.7 * rnd(k + 60 + m)) * bell });
      }
    }
    return at;
  }
  function hung(w, h, cols, rows, from, band, items, bulbs, field) {
    const edge = 0.5 * w / cols, stars = [];
    for (const it of items) {
      if (it.kind === 0) {
        const pad = it.half + edge;
        it.bx0 = Math.min(it.x0, it.x1) - pad; it.bx1 = Math.max(it.x0, it.x1) + pad; it.by0 = Math.min(it.y0, it.y1) - pad; it.by1 = Math.max(it.y0, it.y1) + pad;
      } else if (it.kind === 3) {
        it.bx0 = -1e9; it.bx1 = 1e9; it.by0 = it.y - Math.abs(it.a) - Math.abs(it.b) - edge - 1; it.by1 = band + 1;
      } else {
        const pad = it.kind === 1 ? it.r + 0.56 : it.r + it.edge;
        it.bx0 = it.x - pad; it.bx1 = it.x + pad; it.by0 = it.y - pad; it.by1 = it.y + pad;
      }
    }
    items.sort((a, b) => a.z - b.z);
    const grid = gridOf(w, h, field), sown = layout(grid.cols, grid.rows, w, h, field).stars, wide = w / grid.cols, tall = h / grid.rows;
    for (const s of sown) if ((s.y + 2) * tall > from && (s.y - 1) * tall < from + band) stars.push({ x: (s.x + 0.5) * wide, y: (s.y + 0.5) * tall - from, rx: 1.5 * wide, ry: 1.5 * tall, rgb: s.rgb });
    return { w, h, cols, rows, from, band, wide, tall, items, bulbs, stars };
  }
  function eaveScene(w, h, cols, rows, field) {
    const g = field.garland, f = g.fir, bl = g.bulb, items = [], bulbs = [];
    const spans = Math.max(1, Math.round(w / g.span)), len = w / spans, sag = Math.min(g.deep, len * g.sag), top = Math.cosh(g.droop);
    const dip = (q) => sag * (top - Math.cosh(g.droop * (2 * q - 1))) / (top - 1);
    const line = (x) => g.top + dip(x / len - Math.floor(x / len));
    const rnd = (k) => hash(g.seed + k);
    const look = lookOf(f);
    const twig = (bx, by, ang, reach, z, k) => sprig(items, look, rnd, bx, by, ang, reach, z, k);
    let id = 0;
    for (let x = -30; x < w + 30; x += f.body, id++) {
      const k = id * 17, bx = x + (rnd(k) - 0.5) * 3, by = line(bx) + (rnd(k + 1) - 0.5) * 5, lean = 0.1 + rnd(k + 4) * 0.55, tan = Math.atan(line(bx + 0.5) - line(bx - 0.5));
      twig(bx, by, rnd(k + 3) < 0.5 ? Math.PI + tan - lean : tan + lean, 10 + 9 * rnd(k + 5), rnd(k + 6), k);
    }
    for (let x = -30; x < w + 30; x += f.fringe, id++) {
      const k = id * 17 + 5, bx = x + (rnd(k) - 0.5) * 5;
      twig(bx, line(bx) + (rnd(k + 1) - 0.2) * 3, Math.PI / 2 + (rnd(k + 4) - 0.5) * 1.5, 8 + 9 * rnd(k + 5), rnd(k + 6), k);
    }
    const cuts = 240, arc = [0];
    for (let i = 1; i <= cuts; i++) arc.push(arc[i - 1] + Math.hypot(len / cuts, dip(i / cuts) - dip((i - 1) / cuts)));
    const each = Math.max(1, Math.round(arc[cuts] / bl.pitch)), gap = arc[cuts] / each;
    for (let n = -1, at = 0; n <= spans; n++) for (let b = 0; b < each; b++, at++) {
      const want = (b + 0.5) * gap, k = 9000 + at * 7, tone = linear(g.palette[at % g.palette.length]);
      let i = 1;
      while (i < cuts && arc[i] < want) i++;
      const q = (i - 1 + (want - arc[i - 1]) / (arc[i] - arc[i - 1])) / cuts, x = (n + q) * len;
      if (x < -g.reach || x > w + g.reach) continue;
      const r = bl.size * (1 - g.jitter + 2 * g.jitter * rnd(k + 2)), lit = 1 - g.jitter + 2 * g.jitter * rnd(k + 1);
      const y = Math.min(bl.floor - r - bl.edge, Math.max(r + 0.5, g.top + dip(q) + bl.drop + bl.sway * rnd(k)));
      const bulb = {
        kind: 2, z: bl.front + (1 - bl.front) * 0.93 * rnd(k + 5), x, y, r, edge: bl.edge, n: bulbs.length,
        rgb: [bl.power * lit * tone[0], bl.power * lit * tone[1], bl.power * lit * tone[2]],
        shine: [bl.cast * lit * tone[0], bl.cast * lit * tone[1], bl.cast * lit * tone[2]],
        disc: [bl.fill * lit * tone[0], bl.fill * lit * tone[1], bl.fill * lit * tone[2]],
        rate: at % bl.every === 0 ? g.slow + (g.fast - g.slow) * rnd(k + 3) : 0, phase: rnd(k + 4),
      };
      bulbs.push(bulb);
      items.push(bulb);
    }
    return hung(w, h, cols, rows, 0, g.band, items, bulbs, field);
  }
  function yardOf(field) {
    const g = field.garland, y = field.yard;
    return { ...field, garland: { ...g, band: y.band, reach: y.reach, seed: y.seed, fir: { ...g.fir, low: y.band, over: y.band, mound: y.mound, frost: y.frost }, bulb: { ...g.bulb, size: y.size, glow: y.glow, halo: y.halo, cast: y.cast, near: y.close } } };
  }
  function yardScene(w, h, cols, rows, field, from = -1) {
    const own = yardOf(field), g = own.garland, bl = g.bulb, y = field.yard, k = y.bank, items = [], bulbs = [], look = lookOf(g.fir);
    const rnd = (n) => hash(g.seed + n);
    const crest = (x) => k.top - k.a * Math.sin(x / k.l + k.p) - k.b * Math.sin(x / k.m + k.q);
    const groups = Math.max(1, Math.round(w / y.every));
    for (let n = 0, id = 0; n < groups; n++) {
      const mid = (n + 0.5 + (rnd(600 + n) - 0.5) * 0.5) * w / groups, count = y.least + Math.floor(rnd(610 + n) * y.more), stand = [];
      for (let m = 0; m < count; m++, id++) {
        const depth = 0.2 + 0.75 * rnd(900 + id * 3), x = mid + (m - (count - 1) / 2) * (y.apart + 26 * rnd(903 + id * 3)) + (rnd(904 + id * 3) - 0.5) * 18, base = g.band - crest(x) + 4 + 5 * (1 - depth);
        stand.push({ id, depth, x, base, tall: Math.min(base - 8, (y.low + y.high * rnd(901 + id * 3)) * (y.near + y.far * depth)) });
      }
      const star = n % y.each === (groups > 2 ? 1 : 0) % y.each ? stand.reduce((a, b) => (b.tall > a.tall ? b : a)) : null;
      for (const { id, depth, x, base, tall } of stand) {
        const top = base - tall, k0 = 5000 + id * 5000, lit = stand.length > 0 && star !== null && star.id === id;
        items.push({ kind: 0, z: depth - 0.002, x0: x, y0: base + 2, x1: x, y1: top + 3, half: 0.9, taper: 0.6, rgb: look.bark, tip: look.bark });
        for (let at = top + 1.5, row = 0; at < base - tall * 0.1; at += 2.3 + 0.9 * rnd(k0 + row * 3), row++) {
          const part = (at - top) / tall, kk = k0 + 20 + row * 97;
          for (let side = -1; side <= 1; side += 2) {
            const droop = 0.3 + 0.35 * part + 0.2 * rnd(kk + side + 3), long = (2.5 + part * tall * 0.4) * (0.75 + 0.5 * rnd(kk + side + 5));
            sprig(items, look, rnd, x + side * 0.5, at, side > 0 ? droop : Math.PI - droop, long, depth + 0.0008 * (row % 7) + 0.002 * rnd(kk + side + 9), kk + (side > 0 ? 0 : 53));
            if (!lit || part < y.crown || part > y.skirt || rnd(kk + side + 11) >= y.lights) continue;
            const tone = linear(g.palette[(row + (side > 0 ? 1 : 3)) % g.palette.length]), reach = long * (0.45 + 0.4 * rnd(kk + side + 13));
            const bulb = {
              kind: 2, z: depth + 0.05, x: x + side * reach * Math.cos(droop), y: at + reach * Math.sin(droop) + 1.5, r: bl.size * (1 - g.jitter + 2 * g.jitter * rnd(kk + side + 17)), edge: bl.edge, n: bulbs.length,
              rgb: [bl.power * tone[0], bl.power * tone[1], bl.power * tone[2]], shine: [bl.cast * tone[0], bl.cast * tone[1], bl.cast * tone[2]], disc: [bl.fill * tone[0], bl.fill * tone[1], bl.fill * tone[2]],
              rate: bulbs.length % bl.every === 0 ? g.slow + (g.fast - g.slow) * rnd(kk + side + 19) : 0, phase: rnd(kk + side + 21),
            };
            bulbs.push(bulb);
            items.push(bulb);
          }
        }
      }
    }
    items.push({ kind: 3, z: 2, y: g.band - k.top, a: -k.a, l: k.l, p: k.p, b: -k.b, m: k.m, q: k.q, fall: k.fall });
    return hung(w, h, cols, rows, from >= 0 ? from : h - g.band, g.band, items, bulbs, own);
  }
  function cover(it, x, y, s, out) {
    if (it.kind === 0) {
      const ex = it.x1 - it.x0, ey = it.y1 - it.y0, across = ex * ex + ey * ey;
      let t = across > 0 ? ((x - it.x0) * ex + (y - it.y0) * ey) / across : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ox = x - it.x0 - ex * t, oy = y - it.y0 - ey * t, c = 0.5 + (it.half * (1 - it.taper * t) - Math.sqrt(ox * ox + oy * oy)) * s;
      out[1] = t < 0.4 ? 0 : (t - 0.4) / 0.6;
      return c <= 0 ? 0 : c >= 1 ? 1 : c;
    }
    if (it.kind === 1) {
      const dx = x - it.x, dy = y - it.y, c = 0.92 * (0.5 + (it.r - Math.sqrt(dx * dx + 1.5625 * dy * dy)) * 0.9), up = -dy / it.r;
      out[1] = 0.78 + 0.22 * (up < -1 ? -1 : up > 1 ? 1 : up);
      return c <= 0 ? 0 : c >= 0.92 ? 0.92 : c;
    }
    if (it.kind === 3) {
      const under = y - it.y + it.a * Math.sin(x / it.l + it.p) + it.b * Math.sin(x / it.m + it.q), c = 0.5 + under * s;
      out[1] = 0.74 + 0.26 * Math.exp(-Math.max(0, under) / it.fall);
      return c <= 0 ? 0 : c >= 1 ? 1 : c;
    }
    const d = Math.sqrt((x - it.x) * (x - it.x) + (y - it.y) * (y - it.y)), hot = 1 - d / it.r;
    out[1] = hot > 0 ? hot * hot : 0;
    return d <= it.r - it.edge ? 1 : d >= it.r + it.edge ? 0 : 0.5 - 0.5 * Math.sin(1.5707963267948966 * (d - it.r) / it.edge);
  }
  function eavePainter(scene, field) {
    const { w, h, cols, rows, from, band, wide, tall, items, bulbs, stars } = scene, g = field.garland, f = g.fir, bl = g.bulb;
    const table = encodeTable(), px = w / cols, py = band / rows, s = cols / w, far = g.reach * g.reach, near = bl.near * bl.near, halo = bl.halo * bl.halo, snow = linear(f.snow), mark = [0, 0], lift = Math.round(from * rows / band);
    const base = new Float32Array(cols * rows * 3), work = new Float32Array(cols * rows * 3);
    const lay = (me, buf, x0, y0, across, down) => {
      const left = x0 * px, right = (x0 + across) * px;
      for (let m = 0; m < items.length; m++) {
        const it = items[m];
        if (it.bx1 < left || it.bx0 > right) continue;
        const i0 = Math.max(x0, Math.floor(it.bx0 / px)), i1 = Math.min(x0 + across - 1, Math.ceil(it.bx1 / px)), j0 = Math.max(y0, Math.floor(it.by0 / py)), j1 = Math.min(y0 + down - 1, Math.ceil(it.by1 / py));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = (i + 0.5) * px, y = (j + 0.5) * py, c = cover(it, x, y, s, mark);
          if (c <= 0) continue;
          const at = ((j - y0) * across + i - x0) * 3;
          let r = 0, gr = 0, b = 0;
          if (me === null) {
            if (it.kind === 0) {
              r = (it.rgb[0] + (it.tip[0] - it.rgb[0]) * mark[1]) * f.ambient * f.cool[0];
              gr = (it.rgb[1] + (it.tip[1] - it.rgb[1]) * mark[1]) * f.ambient * f.cool[1];
              b = (it.rgb[2] + (it.tip[2] - it.rgb[2]) * mark[1]) * f.ambient * f.cool[2];
            } else if (it.kind !== 2) {
              r = snow[0] * f.sheen * mark[1] * f.cool[0];
              gr = snow[1] * f.sheen * mark[1] * f.cool[1];
              b = snow[2] * f.sheen * mark[1] * f.cool[2];
            }
          } else if (it === me) {
            r = me.disc[0] + (1 - me.disc[0]) * bl.hot * mark[1];
            gr = me.disc[1] + (1 - me.disc[1]) * bl.hot * mark[1];
            b = me.disc[2] + (1 - me.disc[2]) * bl.hot * mark[1];
          } else if (it.kind !== 2) {
            const d2 = (x - me.x) * (x - me.x) + (y - me.y) * (y - me.y);
            if (d2 < far) {
              const lf = lamp(d2 / near) * (1 - d2 / far) * (1 - d2 / far);
              if (it.kind === 0) {
                r = (it.rgb[0] + (it.tip[0] - it.rgb[0]) * mark[1]) * lf * me.shine[0];
                gr = (it.rgb[1] + (it.tip[1] - it.rgb[1]) * mark[1]) * lf * me.shine[1];
                b = (it.rgb[2] + (it.tip[2] - it.rgb[2]) * mark[1]) * lf * me.shine[2];
              } else {
                r = snow[0] * f.sheen * mark[1] * lf * me.shine[0] / f.ambient;
                gr = snow[1] * f.sheen * mark[1] * lf * me.shine[1] / f.ambient;
                b = snow[2] * f.sheen * mark[1] * lf * me.shine[2] / f.ambient;
              }
            }
          }
          buf[at] += (r - buf[at]) * c;
          buf[at + 1] += (gr - buf[at + 1]) * c;
          buf[at + 2] += (b - buf[at + 2]) * c;
        }
      }
    };
    const hh = field.height * field.height, pools = field.emitters.map((e) => ({ x: e.x, y: e.y, rx: e.rx, ry: e.ry, k: field.flux * e.power, c: [decode(e.rgb[0] / 255), decode(e.rgb[1] / 255), decode(e.rgb[2] / 255)] }));
    for (let j = 0; j < rows; j++) {
      const v = (from + (j + 0.5) * py) / h, a = ambient(v, field);
      for (let i = 0; i < cols; i++) {
        const u = (i + 0.5) / cols, at = (j * cols + i) * 3;
        let r = a[0], gr = a[1], b = a[2];
        for (let p = 0; p < pools.length; p++) {
          const e = pools[p], dx = (u - e.x) / e.rx, dy = (v - e.y) / e.ry, k = e.k * lamp((dx * dx + dy * dy) / hh);
          r += k * e.c[0];
          gr += k * e.c[1];
          b += k * e.c[2];
        }
        base[at] = r;
        base[at + 1] = gr;
        base[at + 2] = b;
      }
    }
    for (const st of stars) {
      const i0 = Math.max(0, Math.ceil((st.x - st.rx) / px - 0.5)), i1 = Math.min(cols - 1, Math.floor((st.x + st.rx) / px - 0.5)), j0 = Math.max(0, Math.ceil((st.y - st.ry) / py - 0.5)), j1 = Math.min(rows - 1, Math.floor((st.y + st.ry) / py - 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = ((i + 0.5) * px - st.x) / wide, dy = ((j + 0.5) * py - st.y) / tall, k = Math.exp(-(dx * dx + dy * dy) / (2 * field.stars.sigma * field.stars.sigma)), at = (j * cols + i) * 3;
        base[at] += k * st.rgb[0];
        base[at + 1] += k * st.rgb[1];
        base[at + 2] += k * st.rgb[2];
      }
    }
    lay(null, base, 0, 0, cols, rows);
    const kernels = bulbs.map((b) => {
      const x0 = Math.max(0, Math.floor((b.x - g.reach) / px)), x1 = Math.min(cols - 1, Math.ceil((b.x + g.reach) / px)), y0 = Math.max(0, Math.floor((b.y - g.reach) / py)), y1 = Math.min(rows - 1, Math.ceil((b.y + g.reach) / py));
      const across = Math.max(0, x1 - x0 + 1), down = Math.max(0, y1 - y0 + 1), k = new Float32Array(across * down * 3);
      lay(b, k, x0, y0, across, down);
      for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
        const dx = (x0 + i + 0.5) * px - b.x, dy = (y0 + j + 0.5) * py - b.y, d2 = dx * dx + dy * dy;
        if (d2 >= far) continue;
        const v = bl.glow * (1 - d2 / far) * (1 - d2 / far) * lamp(d2 / halo), at = (j * across + i) * 3;
        k[at] += v * b.rgb[0];
        k[at + 1] += v * b.rgb[1];
        k[at + 2] += v * b.rgb[2];
      }
      return { x0, y0, across, down, k, lit: 0, lively: b.rate > 0 };
    });
    const add = (q, by, to) => {
      for (let j = 0; j < q.down; j++) for (let i = 0; i < q.across * 3; i++) to[((q.y0 + j) * cols + q.x0) * 3 + i] += by * q.k[j * q.across * 3 + i];
    };
    for (const q of kernels) if (!q.lively) { add(q, 1, base); q.k = null; q.lit = 1; }
    const seal = (pixels, x0, y0, x1, y1, dither) => {
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
        const at = (j * cols + i) * 3, to = (j * cols + i) * 4;
        pixels[to] = codeOf(work[at], i, j + lift, 0, table, dither);
        pixels[to + 1] = codeOf(work[at + 1], i, j + lift, 1, table, dither);
        pixels[to + 2] = codeOf(work[at + 2], i, j + lift, 2, table, dither);
        pixels[to + 3] = 255;
      }
    };
    const frame = (pixels, t, full, dither) => {
      work.set(base);
      for (let n = 0; n < bulbs.length; n++) {
        const q = kernels[n];
        if (!q.lively) continue;
        q.lit = full ? 1 : twinkle(bulbs[n], t, g);
        add(q, q.lit, work);
      }
      seal(pixels, 0, 0, cols - 1, rows - 1, dither);
    };
    const flick = (pixels, t, slack, dither) => {
      const moved = [];
      for (let n = 0; n < bulbs.length; n++) {
        const q = kernels[n];
        if (!q.lively || q.across === 0 || q.down === 0) continue;
        const lit = twinkle(bulbs[n], t, g);
        if (Math.abs(lit - q.lit) <= slack) continue;
        add(q, lit - q.lit, work);
        q.lit = lit;
        seal(pixels, q.x0, q.y0, q.x0 + q.across - 1, q.y0 + q.down - 1, dither);
        moved.push([q.x0, q.y0, q.across, q.down]);
      }
      return moved;
    };
    return { frame, flick };
  }
  if (typeof document === "undefined") {
    const TICK_MS = 80, SLACK = 0.004, MAX_DT = 0.25;
    const bands = [];
    let canvas = null, ctx = null, field = null, scene = null, hung = false;
    let W = 1, H = 1, DPR = 1, lit = false, still = false, paused = false, frozen = false, running = false, full = false;
    let t = 0, timer = 0, last = -1, ticks = 0, draws = 0, hangs = 0, drawMs = 0, hangMs = 0, tickMs = 0;
    const band = (surface, own, make) => {
      const to = surface ? surface.getContext("2d", { alpha: false }) : null;
      if (to) bands.push({ surface, to, own, make, on: true, from: -1, scene: null, paint: null, image: null });
      return bands[bands.length - 1];
    };
    const draw = () => {
      const at = performance.now(), g = gridOf(W, H, field), frame = new ImageData(g.cols, g.rows);
      scene = layout(g.cols, g.rows, W, H, field);
      painter(scene, field).frame(frame.data, true);
      if (canvas.width !== g.cols || canvas.height !== g.rows) { canvas.width = g.cols; canvas.height = g.rows; }
      ctx.putImageData(frame, 0, 0);
      draws++;
      drawMs = performance.now() - at;
      self.postMessage({ t: "drawn", w: W, h: H, cols: g.cols, rows: g.rows });
    };
    const shown = () => bands.map((b) => (b.scene ? [b.scene.cols, b.scene.rows] : null));
    const hang = () => {
      if (!bands.length) return;
      const at = performance.now();
      for (const b of bands) {
        b.scene = null;
        if (!b.on) continue;
        const g = eaveGrid(W, DPR, b.own);
        b.scene = b.make(W, H, g.cols, g.rows, field, b.from);
        b.paint = eavePainter(b.scene, b.own);
        b.image = new ImageData(g.cols, g.rows);
        b.paint.frame(b.image.data, t, frozen ? full : still, true);
        if (b.surface.width !== g.cols || b.surface.height !== g.rows) { b.surface.width = g.cols; b.surface.height = g.rows; }
        b.to.putImageData(b.image, 0, 0);
      }
      hung = true;
      hangs++;
      hangMs = performance.now() - at;
      self.postMessage({ t: "hung", w: W, dpr: DPR, bands: shown() });
    };
    const step = () => {
      timer = 0;
      if (!running) return;
      const now = performance.now();
      t += last < 0 ? 0 : Math.min(MAX_DT, (now - last) / 1000);
      last = now;
      for (const b of bands) if (b.scene) for (const d of b.paint.flick(b.image.data, t, SLACK, true)) b.to.putImageData(b.image, 0, 0, d[0], d[1], d[2], d[3]);
      ticks++;
      tickMs += (performance.now() - now - tickMs) * 0.1;
      timer = setTimeout(step, TICK_MS);
    };
    const go = () => {
      if (!scene || frozen) return;
      const was = running;
      if (lit && !hung) hang();
      else if (lit && hung) self.postMessage({ t: "hung", w: W, dpr: DPR, bands: shown() });
      running = lit && hung && !still && !paused;
      if (!running && timer) { clearTimeout(timer); timer = 0; }
      if (lit && hung && still && was) for (const b of bands) if (b.scene) { b.paint.frame(b.image.data, t, true, true); b.to.putImageData(b.image, 0, 0); }
      if (running && !timer) { last = -1; timer = setTimeout(step, TICK_MS); }
    };
    const fit = (m) => {
      W = Math.max(1, Number(m.w) || 1);
      H = Math.max(1, Number(m.h) || 1);
      DPR = Math.max(1, Number(m.dpr) || 1);
      const yard = bands.find((b) => b.make === yardScene);
      if (yard) { yard.on = Number(m.yard) >= 0; yard.from = yard.on ? Number(m.yard) : -1; }
    };
    self.addEventListener("message", (e) => {
      const m = e.data || {};
      if (m.t === "init" && !ctx) {
        field = fieldOf(m.list);
        canvas = m.canvas;
        ctx = field && canvas ? canvas.getContext("2d", { alpha: false }) : null;
        if (!ctx || typeof ImageData !== "function") { ctx = null; self.postMessage({ t: "stop" }); return; }
        band(m.eave, field, eaveScene);
        band(m.under, yardOf(field), yardScene);
        fit(m);
        lit = m.lit === true;
        still = m.still === true;
        paused = m.hidden === true;
        draw();
        go();
      } else if (!ctx) {
        return;
      } else if (m.t === "size") {
        fit(m);
        draw();
        hung = false;
        if (frozen) { if (lit) hang(); } else go();
      } else if (m.t === "scene") {
        lit = m.lit === true;
        still = m.still === true;
        paused = m.hidden === true;
        go();
      } else if (m.t === "freeze") {
        frozen = true;
        running = false;
        if (timer) { clearTimeout(timer); timer = 0; }
        t = Number(m.at) || 0;
        full = m.full === true;
        lit = m.lit !== false;
        draw();
        hung = false;
        for (const b of bands) b.scene = null;
        if (lit) hang();
      } else if (m.t === "stats") {
        const eave = bands.find((b) => b.make === eaveScene && b.scene), yard = bands.find((b) => b.make === yardScene && b.scene);
        self.postMessage({ t: "stats", ask: m.ask, w: W, h: H, dpr: DPR, cols: scene.cols, rows: scene.rows, stars: scene.stars.length, eave: eave ? [eave.scene.cols, eave.scene.rows] : null, yard: yard ? [yard.scene.cols, yard.scene.rows, yard.scene.from] : null, bulbs: eave ? eave.scene.bulbs.length : 0, items: eave ? eave.scene.items.length : 0, trees: yard ? yard.scene.bulbs.length : 0, lit, still, paused, frozen, running, full, time: t, ticks, draws, hangs, drawMs, hangMs, tickMs });
      }
    });
    return;
  }
  const c = document.getElementById("fxGround");
  if (!c) return;
  const e = document.getElementById("fxEave"), y = document.getElementById("fxYard");
  const body = document.body;
  const able = typeof Worker === "function" && typeof c.transferControlToOffscreen === "function";
  const NONE = ["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));
  const STILL = matchMedia("(prefers-reduced-motion: reduce)");
  const LATE_MS = 140;
  const none = () => NONE.some((m) => m.matches);
  const CARD = ".flows-auth__card, main.fx-doc";
  const plot = () => {
    if (!y) return -1;
    y.hidden = false;
    const at = y.getBoundingClientRect(), card = document.querySelector(CARD), room = parseFloat(getComputedStyle(body).getPropertyValue("--gl-room"));
    const fits = at.height > 0 && room === room && (!card || card.getBoundingClientRect().bottom + room <= at.top);
    y.hidden = !fits;
    return fits ? Math.round(at.top) : -1;
  };
  const size = () => ({ w: c.clientWidth, h: c.clientHeight, dpr: window.devicePixelRatio || 1, yard: plot() });
  let w = null, dead = false, late = 0, sent = "";
  const snowy = () => body.dataset.snow === "on";
  const tell = () => {
    if (!snowy() || none()) body.dataset.eave = "off";
    if (w) w.postMessage({ t: "scene", lit: snowy(), still: STILL.matches, hidden: document.hidden || none() });
  };
  const key = (s) => s.w + "x" + s.h + "@" + s.dpr + "+" + s.yard;
  const fit = () => {
    const s = size();
    if (!w || key(s) === sent || s.w < 1 || s.h < 1) return;
    sent = key(s);
    w.postMessage({ t: "size", w: s.w, h: s.h, dpr: s.dpr, yard: s.yard });
  };
  const soon = () => { clearTimeout(late); late = setTimeout(fit, LATE_MS); };
  const begin = () => {
    const list = getComputedStyle(body).getPropertyValue("--gl-field").trim().split(/\s+/).map(Number), s = size();
    if (list.length < 8 || list.some((v) => v !== v) || s.w < 1 || s.h < 1) return;
    const off = c.transferControlToOffscreen(), over = e ? e.transferControlToOffscreen() : null, under = y ? y.transferControlToOffscreen() : null;
    w = new Worker(c.dataset.src);
    w.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.t === "drawn") { if (!dead && !none()) body.dataset.ground = "on"; c.dispatchEvent(new CustomEvent("ground:drawn", { detail: m })); }
      else if (m.t === "hung") { if (!dead && !none() && snowy()) body.dataset.eave = "on"; c.dispatchEvent(new CustomEvent("ground:hung", { detail: m })); }
      else if (m.t === "stop") { dead = true; body.dataset.ground = "off"; body.dataset.eave = "off"; }
      else if (m.t === "stats") c.dispatchEvent(new CustomEvent("ground:stats", { detail: m }));
    };
    w.onerror = () => { dead = true; body.dataset.ground = "off"; body.dataset.eave = "off"; };
    sent = key(s);
    w.postMessage({ t: "init", canvas: off, eave: over, under, list, lit: snowy(), still: STILL.matches, hidden: document.hidden, w: s.w, h: s.h, dpr: s.dpr, yard: s.yard }, [off, over, under].filter(Boolean));
    new MutationObserver(tell).observe(body, { attributes: true, attributeFilter: ["data-snow"] });
    if (typeof ResizeObserver === "function") new ResizeObserver(soon).observe(c);
    window.addEventListener("resize", soon);
  };
  const sync = () => {
    if (dead || !able) return;
    if (none()) { body.dataset.ground = "off"; tell(); return; }
    if (!w) { begin(); return; }
    body.dataset.ground = "on";
    fit();
    tell();
  };
  for (const m of [...NONE, STILL]) m.addEventListener("change", sync);
  document.addEventListener("visibilitychange", tell);
  c.addEventListener("ground:ask", (ev) => { if (w) w.postMessage(Object.assign({ t: "stats" }, ev.detail || {})); });
  const idle = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(f, 200);
  if (document.readyState === "complete") idle(sync);
  else window.addEventListener("load", () => idle(sync), { once: true });
})();
