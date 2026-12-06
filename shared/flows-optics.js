export const GLASSES = Object.freeze({
  "N-BK7": Object.freeze({ nd: 1.5168, vd: 64.17 }),
});

export const FRAUNHOFER = Object.freeze({ F: 486.1327, d: 587.5618, C: 656.2725 });

export const BANDS = Object.freeze({ r: 650, g: 550, b: 450 });

const glassOf = (glass) => {
  const g = typeof glass === "string" ? GLASSES[glass] : glass;
  if (!g || !(g.nd > 1) || !(g.vd > 0)) throw new RangeError("flows-optics: not a glass: " + String(glass));
  return g;
};

export function cauchy(glass) {
  const { nd, vd } = glassOf(glass);
  const inv = (nm) => 1e6 / (nm * nm);
  const b = (nd - 1) / (vd * (inv(FRAUNHOFER.F) - inv(FRAUNHOFER.C)));
  return Object.freeze({ a: nd - b * inv(FRAUNHOFER.d), b });
}

export function indexAt(glass, nm) {
  const { a, b } = cauchy(glass);
  return a + b * 1e6 / (nm * nm);
}

export const bandIndices = (glass) => Object.freeze({ r: indexAt(glass, BANDS.r), g: indexAt(glass, BANDS.g), b: indexAt(glass, BANDS.b) });

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function unit(v) {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (!(len > 0)) throw new RangeError("flows-optics: a zero vector has no direction");
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function refract(v, n, eta) {
  const cosI = -dot(v, n);
  const sin2 = (1 - cosI * cosI) / (eta * eta);
  if (sin2 > 1) return null;
  const k = cosI / eta - Math.sqrt(1 - sin2);
  return [v[0] / eta + k * n[0], v[1] / eta + k * n[1], v[2] / eta + k * n[2]];
}

export function reflect(v, n) {
  const k = 2 * dot(v, n);
  return [v[0] - k * n[0], v[1] - k * n[1], v[2] - k * n[2]];
}

export function fresnel(cosI, eta) {
  const c = Math.min(1, Math.max(0, cosI));
  const sin2 = (1 - c * c) / (eta * eta);
  if (sin2 >= 1) return 1;
  const ct = Math.sqrt(1 - sin2);
  const rs = (c - eta * ct) / (c + eta * ct);
  const rp = (ct - eta * c) / (ct + eta * c);
  return (rs * rs + rp * rp) / 2;
}

export function fresnelParts(cosI, eta) {
  const c = Math.min(1, Math.max(0, cosI));
  const sin2 = (1 - c * c) / (eta * eta);
  if (sin2 >= 1) return Object.freeze({ s: 1, p: 1 });
  const ct = Math.sqrt(1 - sin2);
  const rs = (c - eta * ct) / (c + eta * ct);
  const rp = (ct - eta * c) / (ct + eta * c);
  return Object.freeze({ s: rs * rs, p: rp * rp });
}

export const normalReflectance = (eta) => ((eta - 1) / (eta + 1)) ** 2;

export const brewster = (eta) => Math.atan(eta);

export const critical = (eta) => Math.asin(1 / eta);

export function profile(u, q) {
  if (u >= 1) return 1;
  if (u <= 0) return 0;
  return (1 - (1 - u) ** q) ** (1 / q);
}

export function profileSlope(u, q) {
  if (u >= 1) return 0;
  if (u <= 0) return Infinity;
  return (1 - (1 - u) ** q) ** (1 / q - 1) * (1 - u) ** (q - 1);
}

const slabOf = (slab) => {
  if (!slab || !(slab.t > 0) || !(slab.w > 0) || !(slab.q >= 1)) throw new RangeError("flows-optics: not a slab: " + JSON.stringify(slab));
  return slab;
};

export const height = (d, slab) => slabOf(slab).t * profile(d / slab.w, slab.q);

export const slope = (d, slab) => (slabOf(slab).t / slab.w) * profileSlope(d / slab.w, slab.q);

export function normal(d, e, slab) {
  const s = slope(d, slab);
  if (s === Infinity) return [e[0], e[1], 0];
  const len = Math.sqrt(1 + s * s);
  return [s * e[0] / len, s * e[1] / len, 1 / len];
}

export const VIEW = Object.freeze([0, 0, -1]);

export function displacement(d, slab, index) {
  if (d <= 0 || d >= slabOf(slab).w) return 0;
  const t = refract(VIEW, normal(d, [1, 0], slab), index);
  return height(d, slab) * Math.hypot(t[0], t[1]) / Math.abs(t[2]);
}

export function bend(d, e, slab, index) {
  const size = displacement(d, slab, index);
  return [-size * e[0], -size * e[1]];
}

export function glassPath(d, slab, index) {
  if (d <= 0) return 0;
  if (d >= slabOf(slab).w) return slab.t;
  const t = refract(VIEW, normal(d, [1, 0], slab), index);
  return height(d, slab) / Math.abs(t[2]);
}

export function peak(slab, index, steps = 4096) {
  let best = 0, at = 0;
  for (let i = 1; i < steps; i++) {
    const d = slab.w * i / steps;
    const v = displacement(d, slab, index);
    if (v > best) { best = v; at = d; }
  }
  return Object.freeze({ d: at, size: best });
}

export function spread(slab, glass, steps = 4096) {
  const n = bandIndices(glass);
  let worst = 0;
  for (let i = 1; i < steps; i++) {
    const d = slab.w * i / steps;
    worst = Math.max(worst, Math.abs(displacement(d, slab, n.b) - displacement(d, slab, n.r)));
  }
  return worst;
}

export const transmission = (absorb, length) => Math.exp(-absorb * length);

export const tint = (absorb, thickness) => 1 - transmission(absorb, thickness);

export const frost = (scatter, thickness) => thickness * Math.tan(scatter);

export function toward(azimuth, zenith) {
  const s = Math.sin(zenith);
  return [s * Math.cos(azimuth), s * Math.sin(azimuth), Math.cos(zenith)];
}

export function lobe(direction, light) {
  const c = Math.min(1, Math.max(-1, dot(direction, light.at)));
  const angle = Math.acos(c);
  if (angle >= light.size) return 0;
  return (1 + Math.cos(Math.PI * angle / light.size)) / 2;
}

export const EYE = Object.freeze([0, 0, 1]);

export function mirror(n) {
  const k = 2 * n[2];
  return [k * n[0], k * n[1], k * n[2] - 1];
}

export function reflected(d, e, slab, index, scene) {
  const n = normal(d, e, slab);
  const m = mirror(n);
  const r = fresnel(n[2], index);
  const out = [0, 0, 0];
  if (m[2] <= 0) {
    for (let c = 0; c < 3; c++) out[c] = r * scene.ground[c];
    return out;
  }
  for (let c = 0; c < 3; c++) out[c] = r * scene.sky[c];
  for (const light of scene.lights) {
    const k = r * light.radiance * lobe(m, light);
    for (let c = 0; c < 3; c++) out[c] += k * light.colour[c];
  }
  return out;
}

export const decode = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

export const encode = (v) => (v <= 0 ? 0 : v >= 1 ? 1 : v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export const linear = (rgb) => rgb.map((v) => decode(v / 255));

const Q = 2 ** 1.6;

export const FINISHES = Object.freeze({
  smoke: Object.freeze({ absorb: 0.2546, scatter: Math.atan(4.8) }),
  opal: Object.freeze({ absorb: 0.0471, scatter: Math.atan(3.75) }),
});

const SLAB = (t, finish) => Object.freeze({ t, w: t, q: Q, glass: "N-BK7", finish });

export const SLABS = Object.freeze({
  thin: SLAB(2.4, "smoke"),
  chrome: SLAB(3.4, "smoke"),
  pane: SLAB(5, "smoke"),
  float: SLAB(7.2, "smoke"),
  knob: SLAB(3.2, "opal"),
  control: SLAB(1.3, "opal"),
});

export const slabTint = (slab) => tint(FINISHES[slab.finish].absorb, slab.t);

export const slabFrost = (slab) => frost(FINISHES[slab.finish].scatter, slab.t);

export const slabIndex = (slab) => indexAt(slab.glass, BANDS.g);

const EMITTER = (id, x, y, rx, ry, rgb, power) => Object.freeze({ id, x, y, rx, ry, rgb: Object.freeze(rgb), power });

export const FIELD = Object.freeze({
  base: Object.freeze([
    Object.freeze({ at: 0, rgb: Object.freeze([5, 7, 13]) }),
    Object.freeze({ at: 0.28, rgb: Object.freeze([7, 12, 22]) }),
    Object.freeze({ at: 0.6, rgb: Object.freeze([10, 19, 34]) }),
    Object.freeze({ at: 1, rgb: Object.freeze([14, 26, 44]) }),
  ]),
  emitters: Object.freeze([
    EMITTER("key", 0.16, -0.04, 0.46, 0.4, [120, 168, 255], 0.15),
    EMITTER("right", 0.88, 0.02, 0.38, 0.32, [150, 214, 255], 0.07),
    EMITTER("low", 0.5, 1.12, 0.7, 0.44, [176, 208, 255], 0.08),
  ]),
  flux: 0.2,
  height: 0.26,
  limit: 2200000,
  stars: Object.freeze({ area: 9000, most: 280, seed: 20261224, low: 0.003, high: 0.02, skew: 2.5, sigma: 0.6, cold: Object.freeze([206, 224, 255]), warm: Object.freeze([255, 236, 214]) }),
  garland: Object.freeze({
    reach: 26, depth: 0.55, slow: 0.12, fast: 0.22, dip: 0.42, jitter: 0.12, seed: 1225, rise: 1.4,
    strings: Object.freeze([
      Object.freeze({ span: 210, shift: 0, top: -10, sag: 0.09, most: 13, droop: 1.15, pitch: 42, drop: 4, core: 3.3, edge: 0.9, glow: 0.24, halo: 8, power: 0.52, every: 3 }),
      Object.freeze({ span: 300, shift: 0.5, top: -17, sag: 0.11, most: 17, droop: 1.3, pitch: 68, drop: 0, core: 7.5, edge: 3.2, glow: 0.04, halo: 12, power: 0.1, every: 4 }),
    ]),
    palette: Object.freeze([Object.freeze([255, 196, 120]), Object.freeze([255, 214, 150]), Object.freeze([255, 176, 96]), Object.freeze([255, 228, 186]), Object.freeze([214, 232, 255])]),
  }),
});

export const LIGHTING = Object.freeze({ zenith: Math.PI / 3, size: 46 * Math.PI / 180, gain: 10, fill: 0.35 });

export function baseMean(field = FIELD) {
  const out = [0, 0, 0];
  for (let i = 1; i < field.base.length; i++) {
    const a = field.base[i - 1], b = field.base[i];
    const la = linear(a.rgb), lb = linear(b.rgb);
    for (let c = 0; c < 3; c++) out[c] += (b.at - a.at) * (la[c] + lb[c]) / 2;
  }
  return out;
}

export function sceneOf(field = FIELD, lighting = LIGHTING) {
  const area = (e) => e.rx * e.ry;
  const ref = field.emitters[0];
  const lights = field.emitters.map((e) => Object.freeze({
    id: e.id,
    at: Object.freeze(toward(Math.atan2(e.y - 0.5, e.x - 0.5), lighting.zenith)),
    size: lighting.size * Math.sqrt(area(e) / area(ref)),
    radiance: lighting.gain * (e.y > 0.5 ? lighting.fill : 1) * (e.power / area(e)) / (ref.power / area(ref)),
    colour: Object.freeze(linear(e.rgb)),
  }));
  return Object.freeze({ sky: Object.freeze([0, 0, 0]), ground: Object.freeze(baseMean(field)), lights: Object.freeze(lights) });
}

export function rimPixel(d, e, slab, scene) {
  const lin = reflected(d, e, slab, slabIndex(slab), scene);
  const p = lin.map(encode);
  return Object.freeze({ linear: lin, premultiplied: p, alpha: Math.max(p[0], p[1], p[2]) });
}

export function leading(d, e, slab, scene) {
  const n = normal(d, e, slab);
  const m = mirror(n);
  if (m[2] <= 0) return -1;
  let best = -1, most = 0;
  scene.lights.forEach((light, i) => { const v = light.radiance * lobe(m, light); if (v > most) { most = v; best = i; } });
  return best;
}

export const FIELD_LIST = 1;

export function fieldList(field = FIELD) {
  const s = field.stars, g = field.garland;
  return [
    FIELD_LIST, field.base.length, ...field.base.flatMap((b) => [b.at, ...b.rgb]),
    field.emitters.length, ...field.emitters.flatMap((e) => [e.x, e.y, e.rx, e.ry, ...e.rgb, e.power]),
    field.flux, field.height, field.limit,
    s.area, s.most, s.seed, s.low, s.high, s.skew, s.sigma, ...s.cold, ...s.warm,
    g.reach, g.depth, g.slow, g.fast, g.dip, g.jitter, g.seed, g.rise,
    g.strings.length, ...g.strings.flatMap((r) => [r.span, r.shift, r.top, r.sag, r.most, r.droop, r.pitch, r.drop, r.core, r.edge, r.glow, r.halo, r.power, r.every]),
    g.palette.length, ...g.palette.flat(),
  ];
}

export function fieldOf(list) {
  if (!Array.isArray(list) || list[0] !== 1 || list.some((v) => typeof v !== "number" || v !== v)) return null;
  let at = 1;
  const take = (n) => { at += n; return list.slice(at - n, at); };
  const base = [], emitters = [], strings = [], palette = [];
  for (let n = take(1)[0]; n > 0; n--) { const [p, r, g, b] = take(4); base.push({ at: p, rgb: [r, g, b] }); }
  for (let n = take(1)[0]; n > 0; n--) { const [x, y, rx, ry, r, g, b, power] = take(8); emitters.push({ x, y, rx, ry, rgb: [r, g, b], power }); }
  const [flux, height, limit, area, most, seed, low, high, skew, sigma] = take(10);
  const stars = { area, most, seed, low, high, skew, sigma, cold: take(3), warm: take(3) };
  const [reach, depth, slow, fast, dip, jitter, sown, rise] = take(8);
  for (let n = take(1)[0]; n > 0; n--) { const [span, shift, top, sag, deep, droop, pitch, drop, core, edge, glow, halo, power, every] = take(14); strings.push({ span, shift, top, sag, most: deep, droop, pitch, drop, core, edge, glow, halo, power, every }); }
  for (let n = take(1)[0]; n > 0; n--) palette.push(take(3));
  if (at !== list.length || base.length < 2 || !palette.length) return null;
  return { base, emitters, flux, height, limit, stars, garland: { reach, depth, slow, fast, dip, jitter, seed: sown, rise, strings, palette } };
}

export const hash = (i) => {
  let r = Math.imul(i | 0, 0x9e3779b1) ^ 0x85ebca6b;
  r = Math.imul(r ^ (r >>> 15), 0x2c1b3c6d);
  r = Math.imul(r ^ (r >>> 12), 0x297a2d39);
  return ((r ^ (r >>> 15)) >>> 0) / 4294967296;
};

export const lamp = (q) => 1 / ((1 + q) * Math.sqrt(1 + q));

export const threshold = (x, y) => {
  const a = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1);
  return a - Math.floor(a);
};

export const ENCODE_STEPS = 1024;

export function encodeTable() {
  const table = new Float64Array(ENCODE_STEPS + 2);
  for (let k = 0; k < table.length; k++) table[k] = 255 * encode(Math.min(1, (k / ENCODE_STEPS) ** 2));
  return table;
}

export function codeOf(v, i, j, c, table, dither) {
  const s = Math.sqrt(v <= 0 ? 0 : v >= 1 ? 1 : v) * ENCODE_STEPS, k = s | 0;
  return Math.floor(table[k] + (table[k + 1] - table[k]) * (s - k) + (dither ? threshold(i + 5 * c, j + 3 * c) : 0.5));
}

export function ambient(v, field) {
  const s = field.base;
  let i = 1;
  while (i < s.length - 1 && v > s[i].at) i++;
  const a = s[i - 1], b = s[i], k = Math.min(1, Math.max(0, (v - a.at) / (b.at - a.at)));
  const out = [0, 0, 0];
  for (let c = 0; c < 3; c++) { const lo = decode(a.rgb[c] / 255); out[c] = lo + (decode(b.rgb[c] / 255) - lo) * k; }
  return out;
}

export function sky(u, v, field = FIELD) {
  const out = ambient(v, field), hh = field.height * field.height;
  for (const e of field.emitters) {
    const dx = (u - e.x) / e.rx, dy = (v - e.y) / e.ry, f = field.flux * e.power * lamp((dx * dx + dy * dy) / hh);
    for (let c = 0; c < 3; c++) out[c] += f * decode(e.rgb[c] / 255);
  }
  return out;
}

export function bulbAt(d2, bulb, reach) {
  const far = reach * reach;
  if (d2 >= far) return 0;
  const d = Math.sqrt(d2), s = 1 - d2 / far;
  const core = d <= bulb.r - bulb.edge ? 1 : d >= bulb.r + bulb.edge ? 0 : 0.5 - 0.5 * Math.sin(1.5707963267948966 * (d - bulb.r) / bulb.edge);
  return core + bulb.glow * s * s * lamp(d2 / (bulb.halo * bulb.halo));
}

export function twinkle(bulb, t, g) {
  if (!(bulb.rate > 0)) return 1;
  const turn = bulb.rate * t + bulb.phase, x = (turn - Math.floor(turn)) / g.dip;
  return x >= 1 ? 1 : 1 - g.depth * (0.5 - 0.5 * Math.cos(6.283185307179586 * x));
}

export function layout(cols, rows, w, h, field) {
  const s = field.stars, g = field.garland, stars = [], bulbs = [];
  const count = Math.min(s.most, Math.round((w * h) / s.area));
  for (let n = 0; n < count; n++) {
    const k = s.seed + n * 4, peak = s.low * Math.pow(s.high / s.low, Math.pow(hash(k + 2), s.skew)), tone = hash(k + 3), rgb = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const cold = decode(s.cold[c] / 255); rgb[c] = peak * (cold + (decode(s.warm[c] / 255) - cold) * tone); }
    stars.push({ x: Math.min(cols - 1, Math.floor(hash(k) * cols)), y: Math.min(rows - 1, Math.floor(hash(k + 1) * rows)), rgb });
  }
  let id = 0, low = 0;
  for (const r of g.strings) {
    const spans = Math.max(1, Math.round(w / r.span)), len = w / spans, sag = Math.min(r.most, len * r.sag), top = Math.cosh(r.droop), cuts = 240, arc = [0];
    const dip = (q) => sag * (top - Math.cosh(r.droop * (2 * q - 1))) / (top - 1);
    for (let i = 1; i <= cuts; i++) arc.push(arc[i - 1] + Math.hypot(len / cuts, dip(i / cuts) - dip((i - 1) / cuts)));
    const each = Math.max(1, Math.round(arc[cuts] / r.pitch)), gap = arc[cuts] / each;
    for (let n = -1; n <= spans; n++) for (let b = 0; b < each; b++, id++) {
      const want = (b + 0.5) * gap, k = g.seed + id * 5, tone = g.palette[id % g.palette.length], rgb = [0, 0, 0];
      let i = 1;
      while (i < cuts && arc[i] < want) i++;
      const q = (i - 1 + (want - arc[i - 1]) / (arc[i] - arc[i - 1])) / cuts, x = (n + r.shift + q) * len, lit = r.power * (1 - g.jitter + 2 * g.jitter * hash(k + 1));
      if (x < -g.reach || x > w + g.reach) continue;
      for (let c = 0; c < 3; c++) rgb[c] = lit * decode(tone[c] / 255);
      bulbs.push({ x, y: r.top + dip(q) + r.drop, r: r.core * (1 - g.jitter + 2 * g.jitter * hash(k + 2)), edge: r.edge, glow: r.glow, halo: r.halo, rate: id % r.every === 0 ? g.slow + (g.fast - g.slow) * hash(k + 3) : 0, phase: hash(k + 4), rgb });
    }
    low = Math.max(low, r.top + sag + r.drop);
  }
  return { cols, rows, w, h, stars, bulbs, strip: Math.min(rows, Math.max(0, Math.ceil((low + g.reach) * rows / h) + 1)) };
}

export function painter(scene, field) {
  const { cols, rows, w, h, stars, bulbs, strip } = scene, g = field.garland;
  const table = encodeTable(), hh = field.height * field.height, far = 2 * field.stars.sigma * field.stars.sigma, sx = w / cols, sy = h / rows;
  const pools = field.emitters.map((e) => ({ x: e.x, y: e.y, rx: e.rx, ry: e.ry, k: field.flux * e.power, c: [decode(e.rgb[0] / 255), decode(e.rgb[1] / 255), decode(e.rgb[2] / 255)] }));
  const byRow = new Map();
  for (const s of stars) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = s.x + dx, y = s.y + dy, k = Math.exp(-(dx * dx + dy * dy) / far);
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    if (!byRow.has(y)) byRow.set(y, []);
    byRow.get(y).push(x, k * s.rgb[0], k * s.rgb[1], k * s.rgb[2]);
  }
  const line = new Float64Array(cols * 3), base = new Float32Array(cols * strip * 3), work = new Float32Array(cols * strip * 3);
  const kernels = bulbs.map((b) => {
    const x0 = Math.max(0, Math.floor((b.x - g.reach) / sx)), x1 = Math.min(cols - 1, Math.ceil((b.x + g.reach) / sx));
    const y0 = Math.max(0, Math.floor((b.y - g.reach) / sy)), y1 = Math.min(strip - 1, Math.ceil((b.y + g.reach) / sy));
    const wide = Math.max(0, x1 - x0 + 1), tall = Math.max(0, y1 - y0 + 1), k = new Float32Array(wide * tall);
    for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) {
      const dx = (x0 + i + 0.5) * sx - b.x, dy = (y0 + j + 0.5) * sy - b.y;
      k[j * wide + i] = bulbAt(dx * dx + dy * dy, b, g.reach);
    }
    return { x0, y0, wide, tall, k, lit: 0 };
  });
  const seal = (pixels, x0, y0, x1, y1, dither) => {
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const at = (j * cols + i) * 3, to = (j * cols + i) * 4;
      pixels[to] = codeOf(work[at], i, j, 0, table, dither);
      pixels[to + 1] = codeOf(work[at + 1], i, j, 1, table, dither);
      pixels[to + 2] = codeOf(work[at + 2], i, j, 2, table, dither);
      pixels[to + 3] = 255;
    }
  };
  const add = (n, by) => {
    const q = kernels[n], rgb = bulbs[n].rgb;
    for (let j = 0; j < q.tall; j++) for (let i = 0; i < q.wide; i++) {
      const k = by * q.k[j * q.wide + i], at = ((q.y0 + j) * cols + q.x0 + i) * 3;
      if (k === 0) continue;
      work[at] += k * rgb[0];
      work[at + 1] += k * rgb[1];
      work[at + 2] += k * rgb[2];
    }
  };
  const glow = (pixels, t, gain, dither) => {
    work.set(base);
    for (let n = 0; n < bulbs.length; n++) {
      kernels[n].lit = gain > 0 ? gain * twinkle(bulbs[n], t, g) : 0;
      if (kernels[n].lit > 0) add(n, kernels[n].lit);
    }
    if (strip > 0) seal(pixels, 0, 0, cols - 1, strip - 1, dither);
  };
  const frame = (pixels, t, gain, dither) => {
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
      if (j < strip) { base.set(line, j * cols * 3); continue; }
      for (let i = 0; i < cols; i++) {
        const to = (j * cols + i) * 4;
        pixels[to] = codeOf(line[i * 3], i, j, 0, table, dither);
        pixels[to + 1] = codeOf(line[i * 3 + 1], i, j, 1, table, dither);
        pixels[to + 2] = codeOf(line[i * 3 + 2], i, j, 2, table, dither);
        pixels[to + 3] = 255;
      }
    }
    glow(pixels, t, gain, dither);
  };
  const flick = (pixels, t, gain, dither, slack) => {
    let x0 = cols, y0 = strip, x1 = -1, y1 = -1;
    for (let n = 0; n < bulbs.length; n++) {
      const q = kernels[n], lit = gain > 0 ? gain * twinkle(bulbs[n], t, g) : 0;
      if (Math.abs(lit - q.lit) <= slack || q.wide === 0 || q.tall === 0) continue;
      add(n, lit - q.lit);
      q.lit = lit;
      seal(pixels, q.x0, q.y0, q.x0 + q.wide - 1, q.y0 + q.tall - 1, dither);
      x0 = Math.min(x0, q.x0);
      y0 = Math.min(y0, q.y0);
      x1 = Math.max(x1, q.x0 + q.wide - 1);
      y1 = Math.max(y1, q.y0 + q.tall - 1);
    }
    return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  };
  return { strip, frame, glow, flick };
}

export function radiance(scene, i, j, t = 0, gain = 1, field = FIELD) {
  const { cols, rows, w, h } = scene, g = field.garland, far = 2 * field.stars.sigma * field.stars.sigma;
  const out = sky((i + 0.5) / cols, (j + 0.5) / rows, field);
  for (const s of scene.stars) {
    const dx = i - s.x, dy = j - s.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue;
    const k = Math.exp(-(dx * dx + dy * dy) / far);
    for (let c = 0; c < 3; c++) out[c] += k * s.rgb[c];
  }
  if (gain > 0) {
    const x = (i + 0.5) * w / cols, y = (j + 0.5) * h / rows;
    for (const b of scene.bulbs) {
      const k = gain * twinkle(b, t, g) * bulbAt((x - b.x) ** 2 + (y - b.y) ** 2, b, g.reach);
      if (k > 0) for (let c = 0; c < 3; c++) out[c] += k * b.rgb[c];
    }
  }
  return out;
}

export function gridOf(w, h, field) {
  const k = Math.min(1, Math.sqrt(field.limit / (Math.max(1, w) * Math.max(1, h))));
  return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };
}
