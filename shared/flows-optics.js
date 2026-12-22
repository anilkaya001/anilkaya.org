export const GLASSES = Object.freeze({
  "N-BK7": Object.freeze({ nd: 1.5168, vd: 64.17 }),
  "N-SF11": Object.freeze({ nd: 1.78472, vd: 25.68 }),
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
    band: 36, most: 700000, reach: 26, depth: 0.55, slow: 0.12, fast: 0.22, dip: 0.42, jitter: 0.12, seed: 1225, rise: 1.4,
    span: 236, top: -6, sag: 0.05, deep: 9, droop: 1.2,
    fir: Object.freeze({
      body: 2.6, fringe: 6.5, step: 1.35, short: 3.2, long: 2.8, half: 0.5, taper: 0.55, low: 15.5, over: 3,
      ambient: 0.55, cool: Object.freeze([0.8, 0.9, 1]), frost: 0.3, rime: 0.8, mound: 0.3, sheen: 0.9,
      bark: Object.freeze([30, 25, 20]), snow: Object.freeze([232, 240, 252]),
      greens: Object.freeze([Object.freeze([9, 34, 22]), Object.freeze([13, 44, 26]), Object.freeze([18, 54, 30]), Object.freeze([26, 66, 38])]),
    }),
    bulb: Object.freeze({ pitch: 46, drop: 6, sway: 2.5, size: 3.2, edge: 0.8, floor: 12, glow: 0.2, halo: 8, power: 0.6, every: 3, cast: 7.5, near: 6, fill: 0.8, hot: 0.75, front: 0.86 }),
    palette: Object.freeze([Object.freeze([255, 206, 140]), Object.freeze([255, 84, 70]), Object.freeze([255, 190, 96]), Object.freeze([84, 222, 128]), Object.freeze([255, 226, 180]), Object.freeze([104, 170, 255])]),
  }),
  yard: Object.freeze({
    band: 120, room: 12, reach: 18, seed: 2412, every: 300, least: 2, more: 3.4, apart: 34, low: 46, high: 56, near: 0.6, far: 0.5,
    mound: 0.42, frost: 0.45, size: 1.7, glow: 0.16, halo: 6, cast: 2.2, close: 5, lights: 0.36, each: 2, crown: 0.1, skirt: 0.66,
    bank: Object.freeze({ top: 22, a: 7, l: 210, p: 1, b: 3.5, m: 71, q: 2.2, fall: 16 }),
  }),
});

export const LIGHTING = Object.freeze({ zenith: Math.PI / 3, size: 46 * Math.PI / 180, gain: 10, fill: 0.35 });

const COOL = Object.freeze([222, 232, 255]);

export const LAMP = Object.freeze({
  ...FIELD,
  base: Object.freeze([
    Object.freeze({ at: 0, rgb: Object.freeze([9, 10, 13]) }),
    Object.freeze({ at: 0.3, rgb: Object.freeze([7, 8, 11]) }),
    Object.freeze({ at: 0.65, rgb: Object.freeze([6, 7, 9]) }),
    Object.freeze({ at: 1, rgb: Object.freeze([5, 6, 8]) }),
  ]),
  emitters: Object.freeze([
    EMITTER("key", -0.02, -0.02, 1.1, 1, COOL, 0.055),
    EMITTER("right", 1.04, -0.04, 0.5, 0.4, COOL, 0.0005),
    EMITTER("low", 1.04, 1.04, 0.7, 0.6, COOL, 0.0012),
  ]),
  stars: Object.freeze({ ...FIELD.stars, area: 26000, most: 120, high: 0.012 }),
});

export const LAMPLIGHT = Object.freeze({ zenith: Math.PI / 3, size: 34 * Math.PI / 180, gain: 17, fill: 0.35 });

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

export const FIELD_LIST = 2;

export function fieldList(field = FIELD) {
  const s = field.stars, g = field.garland, f = g.fir, b = g.bulb, y = field.yard, k = y.bank;
  return [
    FIELD_LIST, field.base.length, ...field.base.flatMap((p) => [p.at, ...p.rgb]),
    field.emitters.length, ...field.emitters.flatMap((e) => [e.x, e.y, e.rx, e.ry, ...e.rgb, e.power]),
    field.flux, field.height, field.limit,
    s.area, s.most, s.seed, s.low, s.high, s.skew, s.sigma, ...s.cold, ...s.warm,
    g.band, g.most, g.reach, g.depth, g.slow, g.fast, g.dip, g.jitter, g.seed, g.rise, g.span, g.top, g.sag, g.deep, g.droop,
    f.body, f.fringe, f.step, f.short, f.long, f.half, f.taper, f.low, f.over, f.ambient, ...f.cool, f.frost, f.rime, f.mound, f.sheen, ...f.bark, ...f.snow,
    f.greens.length, ...f.greens.flat(),
    b.pitch, b.drop, b.sway, b.size, b.edge, b.floor, b.glow, b.halo, b.power, b.every, b.cast, b.near, b.fill, b.hot, b.front,
    g.palette.length, ...g.palette.flat(),
    y.band, y.room, y.reach, y.seed, y.every, y.least, y.more, y.apart, y.low, y.high, y.near, y.far, y.mound, y.frost, y.size, y.glow, y.halo, y.cast, y.close, y.lights, y.each, y.crown, y.skirt,
    k.top, k.a, k.l, k.p, k.b, k.m, k.q, k.fall,
  ];
}

export function fieldOf(list) {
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

export function twinkle(bulb, t, g) {
  if (!(bulb.rate > 0)) return 1;
  const turn = bulb.rate * t + bulb.phase, x = (turn - Math.floor(turn)) / g.dip;
  return x >= 1 ? 1 : 1 - g.depth * (0.5 - 0.5 * Math.cos(6.283185307179586 * x));
}

export function gridOf(w, h, field) {
  const k = Math.min(1, Math.sqrt(field.limit / (Math.max(1, w) * Math.max(1, h))));
  return { cols: Math.max(1, Math.round(w * k)), rows: Math.max(1, Math.round(h * k)) };
}

export function layout(cols, rows, w, h, field) {
  const s = field.stars, stars = [];
  const count = Math.min(s.most, Math.round((w * h) / s.area));
  for (let n = 0; n < count; n++) {
    const k = s.seed + n * 4, peak = s.low * Math.pow(s.high / s.low, Math.pow(hash(k + 2), s.skew)), tone = hash(k + 3), rgb = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const cold = decode(s.cold[c] / 255); rgb[c] = peak * (cold + (decode(s.warm[c] / 255) - cold) * tone); }
    stars.push({ x: Math.min(cols - 1, Math.floor(hash(k) * cols)), y: Math.min(rows - 1, Math.floor(hash(k + 1) * rows)), rgb });
  }
  return { cols, rows, w, h, stars };
}

export function painter(scene, field) {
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

export function radiance(scene, i, j, field = FIELD) {
  const { cols, rows } = scene, far = 2 * field.stars.sigma * field.stars.sigma;
  const out = sky((i + 0.5) / cols, (j + 0.5) / rows, field);
  for (const s of scene.stars) {
    const dx = i - s.x, dy = j - s.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue;
    const k = Math.exp(-(dx * dx + dy * dy) / far);
    for (let c = 0; c < 3; c++) out[c] += k * s.rgb[c];
  }
  return out;
}

export function eaveGrid(w, dpr, field) {
  const g = field.garland, k = Math.min(Math.max(1, dpr), Math.sqrt(g.most / (Math.max(1, w) * g.band))), cols = Math.max(1, Math.round(w * k));
  return { cols, rows: Math.max(1, Math.min(Math.round(g.band * k), Math.floor(g.most / cols))) };
}

export const lookOf = (f) => ({ f, greens: f.greens.map(linear), bark: linear(f.bark), snow: linear(f.snow) });

export function sprig(items, look, rnd, bx, by, ang, reach, z, k) {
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

export function eaveScene(w, h, cols, rows, field) {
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

export function hung(w, h, cols, rows, from, band, items, bulbs, field) {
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

export function yardOf(field) {
  const g = field.garland, y = field.yard;
  return { ...field, garland: { ...g, band: y.band, reach: y.reach, seed: y.seed, fir: { ...g.fir, low: y.band, over: y.band, mound: y.mound, frost: y.frost }, bulb: { ...g.bulb, size: y.size, glow: y.glow, halo: y.halo, cast: y.cast, near: y.close } } };
}

export function yardScene(w, h, cols, rows, field, from = -1) {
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
            rate: bulbs.length % bl.every === 0 ? g.slow + (g.fast - g.slow) * rnd(kk + side + 19) : 0, phase: rnd(kk + side + 23),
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

export function cover(it, x, y, s, out) {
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

export function eavePainter(scene, field) {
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

export function eaveRadiance(scene, i, j, t = 0, full = false, field = FIELD) {
  const { w, h, cols, rows, from, band, wide, tall, items, bulbs, stars } = scene, g = field.garland, f = g.fir, bl = g.bulb;
  const x = (i + 0.5) * w / cols, y = (j + 0.5) * band / rows, s = cols / w, far = g.reach * g.reach, snow = linear(f.snow), mark = [0, 0];
  const out = sky((i + 0.5) / cols, (from + y) / h, field);
  for (const st of stars) {
    if (Math.abs(x - st.x) > st.rx || Math.abs(y - st.y) > st.ry) continue;
    const dx = (x - st.x) / wide, dy = (y - st.y) / tall, k = Math.exp(-(dx * dx + dy * dy) / (2 * field.stars.sigma * field.stars.sigma));
    for (let c = 0; c < 3; c++) out[c] += k * st.rgb[c];
  }
  const lit = bulbs.map((b) => (full ? 1 : twinkle(b, t, g))), light = [f.ambient * f.cool[0], f.ambient * f.cool[1], f.ambient * f.cool[2]], glow = [0, 0, 0];
  bulbs.forEach((b, n) => {
    const d2 = (x - b.x) ** 2 + (y - b.y) ** 2;
    if (d2 >= far) return;
    const fall = (1 - d2 / far) ** 2, lf = lamp(d2 / (bl.near * bl.near)) * fall, v = bl.glow * fall * lamp(d2 / (bl.halo * bl.halo));
    for (let c = 0; c < 3; c++) { light[c] += lit[n] * lf * b.shine[c]; glow[c] += lit[n] * v * b.rgb[c]; }
  });
  for (const it of items) {
    if (x < it.bx0 - 1 || x > it.bx1 + 1 || y < it.by0 - 1 || y > it.by1 + 1) continue;
    const c = cover(it, x, y, s, mark);
    if (c <= 0) continue;
    for (let k = 0; k < 3; k++) {
      const tone = it.kind === 0 ? (it.rgb[k] + (it.tip[k] - it.rgb[k]) * mark[1]) * light[k] : it.kind === 2 ? (it.disc[k] + (1 - it.disc[k]) * bl.hot * mark[1]) * lit[it.n] : snow[k] * f.sheen * mark[1] * light[k] / f.ambient;
      out[k] += (tone - out[k]) * c;
    }
  }
  for (let c = 0; c < 3; c++) out[c] += glow[c];
  return out;
}

const LENS = (w, t) => Object.freeze({ w, t, q: 2, glass: "N-SF11" });

export const LENSES = Object.freeze({
  thin: LENS(3, 10),
  chrome: LENS(4, 12),
  pane: LENS(4, 16),
  float: LENS(6, 22),
  knob: LENS(3, 8),
  control: LENS(3, 8),
});

export const RIM = Object.freeze({
  quarter: 4, steps: 4, chart: 0.97, least: 1e-6, edge: 1e-4, floor: 0.05, far: 4, margin: 2, nests: 2,
  taps: Object.freeze([-0.125, -0.375, 0.375, -0.125, -0.375, 0.125, 0.125, 0.375]),
  luma: Object.freeze([0.213, 0.715, 0.072]),
});

export function lensOf(name, radius) {
  const l = LENSES[name];
  if (!l) throw new RangeError("flows-optics: no lens for " + String(name));
  return Object.freeze({ t: l.t, w: radius > 0 ? Math.min(l.w, radius / RIM.quarter) : l.w, q: l.q, glass: l.glass });
}

export function cornerFoot(qx, qy, a, b, n, steps = RIM.steps) {
  const swap = Math.pow(qy / b, n) < Math.pow(qx / a, n);
  const u = swap ? qy : qx, v = swap ? qx : qy, ra = swap ? b : a, rb = swap ? a : b;
  const g = Math.pow(Math.pow(u / ra, n) + Math.pow(v / rb, n), 1 / n);
  let x = u / g, y = 0, s = 0, sn1 = 0, w1 = 1;
  for (let i = 0; i <= steps; i++) {
    s = Math.min(RIM.chart, Math.max(RIM.least, x / ra));
    x = s * ra;
    sn1 = Math.pow(s, n - 1);
    w1 = 1 - sn1 * s;
    y = rb * Math.pow(w1, 1 / n);
    if (i === steps) break;
    const y1 = -(rb / ra) * sn1 * Math.pow(w1, 1 / n - 1);
    const y2 = -(rb / (ra * ra)) * (n - 1) * Math.pow(s, n - 2) * Math.pow(w1, 1 / n - 2);
    x -= ((x - u) + (y - v) * y1) / Math.max(1 + y1 * y1 + (y - v) * y2, 0.25);
  }
  const gx = sn1 / ra, gy = Math.pow(y / rb, n - 1) / rb, len = Math.hypot(gx, gy);
  const d = Math.hypot(x - u, y - v) * (g <= 1 ? 1 : -1);
  return swap ? [d, gy / len, gx / len] : [d, gx / len, gy / len];
}

export function outlineField(px, py, hw, hh, a, b, n, reach) {
  const sx = px < 0 ? -1 : 1, sy = py < 0 ? -1 : 1;
  const qx = Math.abs(px) - (hw - a), qy = Math.abs(py) - (hh - b);
  if (qx <= 0 || qy <= 0) {
    const dx = a - qx, dy = b - qy;
    return dx < dy ? [dx, sx, 0] : [dy, 0, sy];
  }
  const low = (1 - Math.pow(Math.pow(qx / a, n) + Math.pow(qy / b, n), 1 / n)) * Math.min(a, b);
  if (low >= reach) return [low, sx * Math.SQRT1_2, sy * Math.SQRT1_2];
  if (qx > a + RIM.margin || qy > b + RIM.margin) return [-RIM.margin, sx * Math.SQRT1_2, sy * Math.SQRT1_2];
  const f = cornerFoot(qx, qy, a, b, n);
  return [f[0], sx * f[1], sy * f[2]];
}

export function rimTerms(d, lens, index, alpha = 0) {
  const u = Math.min(1, Math.max(RIM.edge, d / lens.w)), k = 1 - u, c = Math.sqrt(1 - k * k);
  const h = lens.t * c, s = (lens.t / lens.w) * k / c;
  const nz = 1 / Math.sqrt(1 + s * s), nr = s * nz;
  const ct = Math.sqrt(1 - (1 - nz * nz) / (index * index));
  const g = nz / index - ct, tz = g * nz - 1 / index;
  const shift = h * Math.abs(g * nr / tz), path = h / Math.abs(tz);
  const rs = (nz - index * ct) / (nz + index * ct), rp = (ct - index * nz) / (ct + index * nz);
  const r = (rs * rs + rp * rp) / 2, r0 = ((index - 1) / (index + 1)) ** 2;
  const mz = 2 * nz * nz - 1, mr = 2 * nz * nr;
  return {
    h, nz, nr, shift, path, r, pass: (1 - r) / (1 - r0), tau: Math.pow(1 - alpha, path / lens.t), mz, mr,
    travel: mz > 0 ? 0 : Math.min(RIM.far * lens.t, h * mr / Math.max(-mz, RIM.floor)),
  };
}

export function grade(rgb, sat, bright) {
  const l = RIM.luma[0] * rgb[0] + RIM.luma[1] * rgb[1] + RIM.luma[2] * rgb[2];
  return rgb.map((v) => Math.min(1, Math.max(0, (l + (v - l) * sat) * bright)));
}

export function bodyOver(lin, body) {
  const g = grade(lin.map(encode), body.sat, body.bright);
  return g.map((v, c) => decode(v * (1 - body.alpha) + body.tint[c] * body.alpha));
}

export function rimLight(mx, my, mz, scene) {
  const out = [0, 0, 0], m = [mx, my, mz];
  for (const light of scene.lights) {
    const k = light.radiance * lobe(m, light);
    for (let c = 0; c < 3; c++) out[c] += k * light.colour[c];
  }
  return out;
}

export function rimShade(x, y, s, back, scene) {
  const f = outlineField(x - s.cx, y - s.cy, s.hw, s.hh, s.a, s.b, s.n, s.lens.w + RIM.margin);
  const d = f[0];
  if (!(d > 0) || d >= s.lens.w) return null;
  const out = [0, 0, 0];
  let seen = null;
  for (let c = 0; c < 3; c++) {
    const q = rimTerms(d, s.lens, s.eta[c], s.alpha);
    if (seen === null) seen = q.mz > 0 ? rimLight(q.mr * f[1], q.mr * f[2], q.mz, scene) : back(x + f[1] * q.travel, y + f[2] * q.travel);
    const k = s.alpha > 0 ? (1 - q.tau) / s.alpha : 0;
    const through = grade(back(x - f[1] * q.shift, y - f[2] * q.shift).map(encode), 1 + (s.sat - 1) * k, 1 + (s.bright - 1) * k);
    out[c] = q.pass * decode(through[c] * q.tau + s.tint[c] * (1 - q.tau)) + q.r * seen[c];
  }
  return out;
}

export function rimPixelAt(i, j, s, back, scene) {
  const sum = [0, 0, 0];
  let n = 0;
  for (let t = 0; t < RIM.taps.length; t += 2) {
    const v = rimShade(i + 0.5 + RIM.taps[t], j + 0.5 + RIM.taps[t + 1], s, back, scene);
    if (v === null) continue;
    n++;
    for (let c = 0; c < 3; c++) sum[c] += v[c];
  }
  const taps = RIM.taps.length / 2;
  return n === 0 ? [0, 0, 0, 0] : [encode(sum[0] / n), encode(sum[1] / n), encode(sum[2] / n), n / taps];
}

export function stripsOf(w, h, corner, band) {
  if (h <= 2 * corner + 8 || w <= 2 * band + 8) return [[0, 0, w, h]];
  return [[0, 0, w, corner], [0, h - corner, w, corner], [0, corner, band, h - 2 * corner], [w - band, corner, band, h - 2 * corner]];
}

export function fieldUniforms(field, gain = 1) {
  return {
    base: field.base.flatMap((p) => [...linear(p.rgb).map((v) => v * gain), p.at]),
    pool: field.emitters.flatMap((e) => [e.x, e.y, e.rx, e.ry]),
    glow: field.emitters.flatMap((e) => [...linear(e.rgb).map((v) => v * field.flux * e.power * gain), field.height * field.height]),
  };
}

export const ATLAS = Object.freeze({ wide: 2048, piece: 1024, tall: 256 });

export function atlasOf(tiles, atlas = ATLAS) {
  const pieces = [];
  tiles.forEach((tile, of) => {
    for (let y = 0; y < tile[3]; y += atlas.tall) for (let x = 0; x < tile[2]; x += atlas.piece) pieces.push({ of, x, y, w: Math.min(atlas.piece, tile[2] - x), h: Math.min(atlas.tall, tile[3] - y), ax: 0, ay: 0 });
  });
  const order = pieces.map((piece, i) => i).sort((i, j) => pieces[j].h - pieces[i].h || i - j);
  let x = 0, y = 0, shelf = 0;
  for (const i of order) {
    const piece = pieces[i];
    if (x + piece.w > atlas.wide) { x = 0; y += shelf; shelf = 0; }
    piece.ax = x;
    piece.ay = y;
    x += piece.w;
    shelf = Math.max(shelf, piece.h);
  }
  return { pieces, tall: y + shelf };
}

export const RIM_VERTEX = "#version 300 es\nin vec2 p;\nvoid main() { gl_Position = vec4(p, 0.0, 1.0); }\n";

export const RIM_MODES = Object.freeze({ colour: 0, distance: 1, shift: 2, back: 5 });

export const RIM_FRAGMENT = [
  "#version 300 es",
  "precision highp float;",
  "precision highp sampler2D;",
  "uniform vec4 uAt;",
  "uniform vec4 uBox;",
  "uniform vec4 uCurve;",
  "uniform vec4 uLens;",
  "uniform vec3 uEta;",
  "uniform vec3 uTint;",
  "uniform vec2 uGrade;",
  "uniform vec4 uNestTint[2];",
  "uniform vec2 uNestGrade[2];",
  "uniform vec2 uView;",
  "uniform vec4 uBase[4];",
  "uniform vec4 uPool[3];",
  "uniform vec4 uGlow[3];",
  "uniform vec4 uLamp[3];",
  "uniform vec3 uShine[3];",
  "uniform sampler2D uEave;",
  "uniform sampler2D uYard;",
  "uniform vec4 uEaveAt;",
  "uniform vec4 uYardAt;",
  "out vec4 o;",
  "const vec3 LUMA = vec3(0.213, 0.715, 0.072);",
  "vec3 dec(vec3 c) { vec3 x = max(c, 0.0); return mix(x / 12.92, pow((x + 0.055) / 1.055, vec3(2.4)), step(0.04045, x)); }",
  "vec3 enc(vec3 c) { vec3 x = clamp(c, 0.0, 1.0); return mix(12.92 * x, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x)); }",
  "vec3 grade(vec3 c, float s, float b) { float l = dot(c, LUMA); return clamp((vec3(l) + (c - vec3(l)) * s) * b, 0.0, 1.0); }",
  "vec3 field(vec2 p) {",
  "  vec2 q = p / uView;",
  "  vec3 c = uBase[0].rgb;",
  "  for (int i = 1; i < 4; i++) { if (q.y > uBase[i - 1].a) c = mix(uBase[i - 1].rgb, uBase[i].rgb, clamp((q.y - uBase[i - 1].a) / (uBase[i].a - uBase[i - 1].a), 0.0, 1.0)); }",
  "  for (int i = 0; i < 3; i++) { vec2 r = (q - uPool[i].xy) / uPool[i].zw; float s = 1.0 + dot(r, r) / uGlow[i].a; c += uGlow[i].rgb / (s * sqrt(s)); }",
  "  return c;",
  "}",
  "vec3 scene(vec2 p) {",
  "  vec2 e = (p - uEaveAt.xy) / uEaveAt.zw;",
  "  if (e.x >= 0.0 && e.x <= 1.0 && e.y >= 0.0 && e.y <= 1.0) return textureLod(uEave, e, 0.0).rgb;",
  "  vec2 y = (p - uYardAt.xy) / uYardAt.zw;",
  "  if (y.x >= 0.0 && y.x <= 1.0 && y.y >= 0.0 && y.y <= 1.0) return textureLod(uYard, y, 0.0).rgb;",
  "  return field(p);",
  "}",
  "vec3 back(vec2 p) {",
  "  vec3 c = scene(p);",
  "  for (int i = 0; i < 2; i++) { if (float(i) < uLens.w) c = dec(mix(grade(enc(c), uNestGrade[i].x, uNestGrade[i].y), uNestTint[i].rgb, uNestTint[i].a)); }",
  "  return c;",
  "}",
  "vec3 foot(vec2 q, vec2 ab, float n) {",
  "  bool sw = pow(q.y / ab.y, n) < pow(q.x / ab.x, n);",
  "  vec2 p = sw ? q.yx : q;",
  "  vec2 r = sw ? ab.yx : ab;",
  "  float g = pow(pow(p.x / r.x, n) + pow(p.y / r.y, n), 1.0 / n);",
  "  float x = p.x / g;",
  "  float s = 0.0;",
  "  float sn = 0.0;",
  "  float w = 1.0;",
  "  float y = 0.0;",
  "  for (int i = 0; i <= 4; i++) {",
  "    s = clamp(x / r.x, 1e-6, 0.97);",
  "    x = s * r.x;",
  "    sn = pow(s, n - 1.0);",
  "    w = 1.0 - sn * s;",
  "    y = r.y * pow(w, 1.0 / n);",
  "    if (i == 4) break;",
  "    float y1 = -(r.y / r.x) * sn * pow(w, 1.0 / n - 1.0);",
  "    float y2 = -(r.y / (r.x * r.x)) * (n - 1.0) * pow(s, n - 2.0) * pow(w, 1.0 / n - 2.0);",
  "    x -= ((x - p.x) + (y - p.y) * y1) / max(1.0 + y1 * y1 + (y - p.y) * y2, 0.25);",
  "  }",
  "  vec2 gr = normalize(vec2(sn / r.x, pow(y / r.y, n - 1.0) / r.y));",
  "  float d = length(vec2(x, y) - p) * (g <= 1.0 ? 1.0 : -1.0);",
  "  return vec3(d, sw ? gr.yx : gr);",
  "}",
  "vec3 outline(vec2 p) {",
  "  vec2 sg = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);",
  "  vec2 ab = uCurve.xy;",
  "  vec2 q = abs(p) - (uBox.zw - ab);",
  "  if (q.x <= 0.0 || q.y <= 0.0) { vec2 dd = ab - q; return dd.x < dd.y ? vec3(dd.x, sg.x, 0.0) : vec3(dd.y, 0.0, sg.y); }",
  "  float low = (1.0 - pow(pow(q.x / ab.x, uCurve.z) + pow(q.y / ab.y, uCurve.z), 1.0 / uCurve.z)) * min(ab.x, ab.y);",
  "  if (low >= uLens.y + 2.0) return vec3(low, sg * 0.70710678);",
  "  if (q.x > ab.x + 2.0 || q.y > ab.y + 2.0) return vec3(-2.0, sg * 0.70710678);",
  "  vec3 f = foot(q, ab, uCurve.z);",
  "  return vec3(f.x, sg * f.yz);",
  "}",
  "vec2 pack(float v) { float f = floor(clamp(v, 0.0, 255.99) * 256.0); return vec2(floor(f / 256.0), mod(f, 256.0)) / 255.0; }",
  "vec4 tap(vec2 P, int mode) {",
  "  vec3 f = outline(P - uBox.xy);",
  "  float d = f.x;",
  "  vec2 e = f.yz;",
  "  if (mode == 1) return vec4(pack(d + 8.0), d > 0.0 && d < uLens.y ? 1.0 : 0.0, 1.0);",
  "  if (d <= 0.0 || d >= uLens.y) return vec4(0.0);",
  "  float u = max(d / uLens.y, 1e-4);",
  "  float k = 1.0 - u;",
  "  float c = sqrt(1.0 - k * k);",
  "  float h = uLens.x * c;",
  "  float s = (uLens.x / uLens.y) * k / c;",
  "  float nz = inversesqrt(1.0 + s * s);",
  "  float nr = s * nz;",
  "  float mz = 2.0 * nz * nz - 1.0;",
  "  float mr = 2.0 * nz * nr;",
  "  vec3 seen = vec3(0.0);",
  "  if (mz > 0.0) {",
  "    vec3 m = vec3(mr * e, mz);",
  "    for (int i = 0; i < 3; i++) { float a = acos(clamp(dot(m, uLamp[i].xyz), -1.0, 1.0)); if (a < uLamp[i].w) seen += uShine[i] * (0.5 + 0.5 * cos(3.141592653589793 * a / uLamp[i].w)); }",
  "  } else seen = back(P + e * min(4.0 * uLens.x, h * mr / max(-mz, 0.05)));",
  "  vec3 lit = vec3(0.0);",
  "  vec3 moved = vec3(0.0);",
  "  vec3 bounced = vec3(0.0);",
  "  for (int ch = 0; ch < 3; ch++) {",
  "    float eta = uEta[ch];",
  "    float ct = sqrt(1.0 - (1.0 - nz * nz) / (eta * eta));",
  "    float g = nz / eta - ct;",
  "    float tz = g * nz - 1.0 / eta;",
  "    float shift = h * abs(g * nr / tz);",
  "    float path = h / abs(tz);",
  "    float rs = (nz - eta * ct) / (nz + eta * ct);",
  "    float rp = (ct - eta * nz) / (ct + eta * nz);",
  "    float r = 0.5 * (rs * rs + rp * rp);",
  "    float r0 = (eta - 1.0) / (eta + 1.0);",
  "    moved[ch] = shift;",
  "    bounced[ch] = r;",
  "    if (mode != 0) continue;",
  "    float tau = pow(1.0 - uLens.z, path / uLens.x);",
  "    float kk = uLens.z > 0.0 ? (1.0 - tau) / uLens.z : 0.0;",
  "    vec3 through = grade(enc(back(P - e * shift)), 1.0 + (uGrade.x - 1.0) * kk, 1.0 + (uGrade.y - 1.0) * kk);",
  "    lit[ch] = (1.0 - r) / (1.0 - r0 * r0) * dec(vec3(through[ch] * tau + uTint[ch] * (1.0 - tau))).x + r * seen[ch];",
  "  }",
  "  if (mode != 0) return vec4(pack(moved[mode - 2]), bounced[mode - 2], 1.0);",
  "  return vec4(lit, 1.0);",
  "}",
  "const vec2 TAPS[4] = vec2[4](vec2(-0.125, -0.375), vec2(0.375, -0.125), vec2(-0.375, 0.125), vec2(0.125, 0.375));",
  "void main() {",
  "  vec2 P = uAt.xy + gl_FragCoord.xy;",
  "  int mode = int(uAt.w + 0.5);",
  "  if (mode == 5) { o = vec4(enc(back(P)), 1.0); return; }",
  "  if (mode != 0) { o = tap(P, mode); return; }",
  "  vec4 sum = vec4(0.0);",
  "  for (int i = 0; i < 4; i++) sum += tap(P + TAPS[i], 0);",
  "  if (sum.a <= 0.0) { o = vec4(0.0); return; }",
  "  o = vec4(enc(sum.rgb / sum.a), sum.a * 0.25);",
  "}",
  "",
].join("\n");

export const RIM_PROBE = Object.freeze({ w: 48, h: 32, a: 13, k: 1.6, t: 16, lens: 4, row: 16, cells: 4, corner: Object.freeze([4, 4]), slack: Object.freeze({ shift: 0.5, d: 0.25, lit: 40 }) });

export function rimProbe(probe = RIM_PROBE, glass = LENSES.pane.glass) {
  const n = 2 ** probe.k, lens = { t: probe.t, w: probe.lens, q: 2, glass }, bands = bandIndices(glass), eta = [bands.r, bands.g, bands.b];
  const shifts = [], reach = [];
  for (let i = 0; i < probe.cells; i++) {
    shifts.push(eta.map((index) => rimTerms(i + 0.5, lens, index).shift));
    reach.push(i + 0.5 + shifts[i][1]);
  }
  const sorted = reach.slice().sort((x, y) => x - y), cut = probe.cells >> 1;
  const lo = (sorted[cut - 1] + sorted[cut]) / 2, room = (sorted[cut] - sorted[cut - 1]) / 2;
  const bar = [Math.round(lo), probe.w];
  const texel = (x) => { const k = Math.min(probe.w - 1, Math.max(0, x)); return k >= bar[0] && k < bar[1] ? 1 : 0; };
  const back = (x) => { const f = x - 0.5, i0 = Math.floor(f), t = f - i0, v = texel(i0) * (1 - t) + texel(i0 + 1) * t; return [v, v, v]; };
  const s = { cx: probe.w / 2, cy: probe.h / 2, hw: probe.w / 2, hh: probe.h / 2, a: probe.a, b: probe.a, n, lens, eta, alpha: 0, tint: [0, 0, 0], sat: 1, bright: 1 };
  const dark = { lights: [] };
  const lit = [];
  for (let i = 0; i < probe.cells; i++) { const px = rimPixelAt(i, probe.row, s, back, dark); lit.push(Math.round(255 * px[1] * px[3])); }
  const corner = outlineField(probe.corner[0] + 0.5 - s.cx, probe.corner[1] + 0.5 - s.cy, s.hw, s.hh, s.a, s.b, n, lens.w + RIM.margin)[0];
  return { n, lens, eta, bar, room, shifts, lit, corner, surface: s, back };
}
