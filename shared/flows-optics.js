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

const EMITTER = (id, x, y, rx, ry, rgb, power, reach) => Object.freeze({ id, x, y, rx, ry, rgb: Object.freeze(rgb), power, reach });

export const FIELD = Object.freeze({
  base: Object.freeze([
    Object.freeze({ at: 0, rgb: Object.freeze([5, 7, 13]) }),
    Object.freeze({ at: 0.28, rgb: Object.freeze([7, 12, 22]) }),
    Object.freeze({ at: 0.6, rgb: Object.freeze([10, 19, 34]) }),
    Object.freeze({ at: 1, rgb: Object.freeze([14, 26, 44]) }),
  ]),
  emitters: Object.freeze([
    EMITTER("key", 0.16, -0.04, 0.46, 0.4, [120, 168, 255], 0.15, 0.72),
    EMITTER("right", 0.88, 0.02, 0.38, 0.32, [150, 214, 255], 0.07, 0.72),
    EMITTER("low", 0.5, 1.12, 0.7, 0.44, [176, 208, 255], 0.08, 0.72),
  ]),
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
