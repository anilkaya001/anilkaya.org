(() => {
  "use strict";

  const DESK = 1400, PHONE = 600, BEAMS = 40, SHARE = 0.1, SEED = 0x1e3a5c7b;
  const WIDE = 0.8, EDGE_X = 1.95, DEEP = 0.5, EDGE_Z = 1.2, TRUE_B = 0.4, TRUE_C = 0.12, SD = 0.19, WILD = 0.4, WILD_SHARE = 0.16;
  const REST = Object.freeze([1.08, 1.02]), REST_TALL = Object.freeze([-0.62, 0.44]), REACH_Y = 1.7;
  const LAND = 0.62, FALL = 1.35, ARRIVED = 1.6;
  const D0 = 6, PITCH = 0.25, PITCH_TALL = 0.3, BREATH = 0.05, BREATH_S = 17, NOD = 0.6, NOD_AT = 2.2, NOD_S = 2;
  const LOW = 0.6;

  function sfc32(seed) {
    let a = 0x9e3779b9 ^ seed, b = 0x243f6a88 + seed | 0, c = 0xb7e15162, d = 1;
    const next = () => {
      const t = (a + b | 0) + d | 0;
      d = d + 1 | 0; a = b ^ b >>> 9; b = c + (c << 3) | 0; c = c << 21 | c >>> 11; c = c + t | 0;
      return (t >>> 0) / 4294967296;
    };
    for (let i = 0; i < 16; i++) next();
    return next;
  }

  function cloud(n) {
    const rnd = sfc32(SEED), xs = new Float32Array(n), ys = new Float32Array(n), zs = new Float32Array(n);
    const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    const within = (sd, edge) => { let v = sd * normal(); while (Math.abs(v) > edge) v = sd * normal(); return v; };
    for (let i = 0; i < n; i++) {
      xs[i] = within(WIDE, EDGE_X);
      zs[i] = within(DEEP, EDGE_Z);
      ys[i] = TRUE_B * xs[i] + TRUE_C * zs[i] + (rnd() < WILD_SHARE ? WILD : SD) * normal();
    }
    return { xs, ys, zs, n };
  }

  function moments(xs, ys, zs, n, m) {
    let sx = 0, sz = 0, sy = 0, sxx = 0, sxz = 0, szz = 0, sxy = 0, szy = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      const x = xs[i], y = ys[i], z = zs[i];
      sx += x; sz += z; sy += y;
      sxx += x * x; sxz += x * z; szz += z * z;
      sxy += x * y; szy += z * y; syy += y * y;
    }
    m[0] = n; m[1] = sx; m[2] = sz; m[3] = sxx; m[4] = sxz; m[5] = szz; m[6] = sy; m[7] = sxy; m[8] = szy; m[9] = syy;
    return m;
  }

  function weigh(m, w, x, y, z) {
    m[0] += w; m[1] += w * x; m[2] += w * z; m[3] += w * x * x; m[4] += w * x * z; m[5] += w * z * z;
    m[6] += w * y; m[7] += w * x * y; m[8] += w * z * y; m[9] += w * y * y;
    return m;
  }

  function solve(m, out, inv) {
    const n = m[0], sx = m[1], sz = m[2], sxx = m[3], sxz = m[4], szz = m[5], sy = m[6], sxy = m[7], szy = m[8];
    const c00 = sxx * szz - sxz * sxz;
    const c01 = sxz * sz - sx * szz;
    const c02 = sx * sxz - sxx * sz;
    const c11 = n * szz - sz * sz;
    const c12 = sx * sz - n * sxz;
    const c22 = n * sxx - sx * sx;
    const det = n * c00 + sx * c01 + sz * c02;
    if (!(n >= 3) || !(Math.abs(det) > 1e-10 * n * sxx * szz)) return false;
    out[0] = (c00 * sy + c01 * sxy + c02 * szy) / det;
    out[1] = (c01 * sy + c11 * sxy + c12 * szy) / det;
    out[2] = (c02 * sy + c12 * sxy + c22 * szy) / det;
    if (inv) { inv[0] = c00 / det; inv[1] = c01 / det; inv[2] = c02 / det; inv[3] = c11 / det; inv[4] = c12 / det; inv[5] = c22 / det; }
    return true;
  }

  const scratch = new Float64Array(10);
  const fitPlane = (xs, ys, zs, n, out, inv) => solve(moments(xs, ys, zs, n, scratch), out, inv);

  function squares(m, b, spread) {
    const tss = m[9] - m[6] * m[6] / m[0], rss = Math.max(0, m[9] - b[0] * m[6] - b[1] * m[7] - b[2] * m[8]), left = spread * spread * rss, all = tss - rss + left;
    return { tss, rss, left, r2: all > 0 ? 1 - left / all : 1 };
  }
  const varAt = (inv, x, z) => inv[0] + 2 * x * inv[1] + 2 * z * inv[2] + x * x * inv[3] + 2 * x * z * inv[4] + z * z * inv[5];

  function spring(at, v, to, w, zeta, dt) {
    const steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
    for (let i = 0; i < steps; i++) { v += (w * w * (to - at) - 2 * zeta * w * v) * h; at += v * h; }
    return [at, v];
  }

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const soft = (u) => { const t = clamp(u, 0, 1); return t * t * (3 - 2 * t); };
  const out3 = (u) => { const t = 1 - clamp(u, 0, 1); return 1 - t * t * t; };
  const delayOf = (x, r) => 0.04 + 0.4 * (x + EDGE_X) / (2 * EDGE_X) + 0.14 * r;
  const dropAt = (age, delay) => FALL * (1 - out3((age - delay) / LAND));

  if (typeof document === "undefined") {
    globalThis.__FieldTest = Object.freeze({ sfc32, cloud, moments, weigh, solve, fitPlane, squares, varAt, spring, dropAt, delayOf, DESK, PHONE, BEAMS, SHARE, ARRIVED, EDGE_X });
    return;
  }

  let cv = document.getElementById("field");
  const pin = cv && cv.closest(".you__pin"), scene = cv && cv.closest(".you");
  if (!cv || !pin || !scene) return;

  const STILL = matchMedia("(prefers-reduced-motion: reduce)"), PLAIN = ["(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));
  const want = (/[?&]light=(gl|2d)\b/.exec(location.search) || [])[1] || null;
  const small = Math.min(innerWidth, innerHeight) < 600, upright = () => innerWidth / innerHeight < 0.8;
  const N = small ? PHONE : DESK, data = cloud(N), W0 = N * SHARE;

  const base = new Float64Array(3), F = new Float64Array(3), F0 = new Float64Array(3), D = new Float64Array(3), V = new Float64Array(3), inv = new Float64Array(6), M0 = new Float64Array(10), M1 = new Float64Array(10);
  fitPlane(data.xs, data.ys, data.zs, N, base);
  const missOf = (i) => data.ys[i] - base[0] - base[1] * data.xs[i] - base[2] * data.zs[i];
  const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => Math.abs(missOf(b)) - Math.abs(missOf(a)) || a - b);
  const xs = Float32Array.from(order, (i) => data.xs[i]), zs = Float32Array.from(order, (i) => data.zs[i]), raw = Float32Array.from(order, (i) => data.ys[i]), ys = raw.slice();
  const lag = (() => { const r = sfc32(SEED ^ 7); return Float32Array.from(xs, (x) => delayOf(x, r())); })();
  const sigma = Math.sqrt(squares(moments(xs, raw, zs, N, M0), base, 1).rss / (N - 3));

  let tall = upright();
  const home = tall ? REST_TALL : REST;
  const S = {
    W: 0, H: 0, roll: 0, dpr: 1, unit: 1, f: 1, cx: 0, cy: 0, foot: 0, age: 0, t: 0, yaw: 0, pitch: PITCH, dip: 0, dipTo: 0, dipV: 0,
    me: home.slice(), goal: home.slice(), want: home.slice(), up: 0, dim: 1, lamp: 0, k: 1, at: null, edge: EDGE_X, high: REACH_Y, deepest: -REACH_Y, pull: 0, grip: 0, spread: 1, spreadV: 0, squash: 1, manual: false, held: false, touched: false, sea: 1e5, lift: 0, r2: 0, from: 0, to: 0, front: 9, on: false, live: null, frames: 0, zones: [], kept: false, most: 9, slow: 0, home: home[1],
  };
  const cam = { c: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] };
  let qx = 0, qy = 0, qd = 1;

  function aimCamera() {
    const a = S.yaw, p = S.pitch, ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(p), sp = Math.sin(p);
    const cr = Math.cos(S.roll), sr = Math.sin(S.roll), r = [ca, 0, -sa], u = [sp * sa, cp, sp * ca];
    cam.f = [sa * cp, -sp, ca * cp];
    cam.r = r.map((v, i) => v * cr + u[i] * sr); cam.u = u.map((v, i) => v * cr - r[i] * sr);
    cam.c = [-D0 * cam.f[0], -D0 * cam.f[1], -D0 * cam.f[2]];
  }
  function shot(x, y, z) {
    const { c, r, u, f } = cam, a = x - c[0], b = y - c[1], d = z - c[2];
    qd = Math.max(0.05, a * f[0] + b * f[1] + d * f[2]);
    qx = S.cx + S.f * (a * r[0] + b * r[1] + d * r[2]) / qd;
    qy = S.cy - S.f * (a * u[0] + b * u[1] + d * u[2]) / qd;
  }
  function placeUnder(px, py) {
    const { c, r, u, f } = cam, a = (px - S.cx) / S.f, b = (S.cy - py) / S.f;
    const dx = f[0] + a * r[0] + b * u[0], dy = f[1] + a * r[1] + b * u[1], dz = f[2] + a * r[2] + b * u[2], t = -c[2] / dz;
    return [clamp(c[0] + t * dx, -S.edge, S.edge), clamp(c[1] + t * dy, -REACH_Y, REACH_Y)];
  }

  const toLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  function inkOf(names, over) {
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), css = getComputedStyle(document.body);
    c.width = c.height = 1;
    g.fillStyle = names.map((n) => css.getPropertyValue(n).trim()).find(Boolean) || over;
    g.fillRect(0, 0, 1, 1);
    return Array.from(g.getImageData(0, 0, 1, 1).data).slice(0, 3);
  }

  const STROKES = 900, stroke = new Float32Array(STROKES * 8);
  let strokes = 0;
  function rod(ax, ay, bx, by, hw, k, e, tone) {
    if (strokes >= STROKES || !(k + e > 0.002)) return;
    const o = strokes++ * 8;
    stroke[o] = ax; stroke[o + 1] = ay; stroke[o + 2] = bx; stroke[o + 3] = by; stroke[o + 4] = hw; stroke[o + 5] = k; stroke[o + 6] = e; stroke[o + 7] = tone;
  }

  const SHEET = Object.freeze({ x: 2.3, z: 1.35, dx: 0.23, dz: 0.09 }), FLOOR = Object.freeze({ y: -1.32, x: 4.6, z: 4.6, step: 0.46 });
  const SEG = 72;

  function geometry() {
    strokes = 0;
    const show = (x) => soft((S.front - x) / 0.5), low = varAt(inv, 0, 0), [x0, y0] = S.me, foot = D[0] + D[1] * x0, h = y0 - foot, tallLamp = 0.3 + Math.abs(h) * 0.6;
    const here = S.lamp, m = S.k, glow = S.dim, apart = here * S.squash, held = S.r2 * S.r2 * 2.3;
    let px = 0, py = 0, gx = 0, gy = 0, lx = 0, ly = 0;
    for (let i = 0; i <= SEG; i++) {
      const x = -SHEET.x + 2 * SHEET.x * i / SEG, sure = low / varAt(inv, x, 0), lit = sure * held + here * 1.5 * (1 + (x - x0) * (x - x0) / (tallLamp * tallLamp)) ** -1.5;
      shot(x, D[0] + D[1] * x, 0);
      if (i) rod(px, py, qx, qy, 1.15 * m, (0.12 + 1.7 * lit) * show(x) * glow, 0.3 * lit * show(x) * glow, 2);
      px = qx; py = qy;
      shot(x, F0[0] + F0[1] * x, 0);
      const seen = show(x) * Math.sqrt(sure) * apart;
      if (i) rod(gx, gy, qx, qy, 0.5 * m, 0.34 * seen, 0, 0);
      if (i) {
        const wide = Math.abs(qx - gx), rungs = Math.max(1, Math.round(wide / (4.4 * m)));
        for (let j = 0; j < rungs; j++) {
          const t = (j + 0.5) / rungs, ty = lx + (px - lx) * t, top = ly + (py - ly) * t, low2 = gy + (qy - gy) * t;
          if (Math.abs(top - low2) > 2.5) rod(ty, low2, ty, top, 0.42 * m, 0.1 * seen, 0, 0);
        }
      }
      gx = qx; gy = qy; lx = px; ly = py;
    }
    if (here > 0.01) {
      shot(x0, foot, 0);
      const fx = qx, fy = qy;
      shot(x0, y0, 0);
      rod(qx, qy, fx, fy, 0.9 * m, 1.5 * here, 0.5 * here, 1);
      rod(fx, fy, fx, fy, 2.2 * m, 1.8 * here, 0.7 * here, 1);
      rod(qx, qy, qx, qy, 4.4 * m, 3.4 * here, 5.2 * here, 1);
      S.at = [qx, qy];
    }
  }

  const VOID = "#07080b";
  const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\n", LAMP = "15.0";
  const EYE = `
uniform vec4 uS; uniform vec4 uV; uniform vec3 uC; uniform vec3 uRi; uniform vec3 uUp; uniform vec3 uFo;
vec3 shot(vec3 p) { vec3 v = p - uC; float d = max(dot(v, uFo), 0.05); return vec3(uV.x + uV.z * dot(v, uRi) / d, uV.y - uV.z * dot(v, uUp) / d, d); }`;
  const ROD = EYE + `
uniform vec3 uInk[3]; uniform vec3 uHot[3];
out vec2 vD; flat out vec4 vG; flat out vec3 vC; flat out float vF;
void rod(vec2 a, vec2 b, float r, float k, float e, vec3 ink) {
  vF = 0.0;
  float len = distance(a, b), hw = max(r, uS.z), fill = r / hw, halo = uS.w;
  if (len < 1.0) fill *= fill;
  float reach = halo > 0.5 ? 66.0 : hw + 7.0;
  vec2 u = len > 1e-3 ? (b - a) / len : vec2(1.0, 0.0), w = vec2(-u.y, u.x), q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float al = (q.x + 1.0) * 0.5 * len + q.x * reach, ac = q.y * reach;
  vD = vec2(al, ac);
  vG = vec4(len, hw, (halo > 0.5 ? e : k) * fill, e * fill);
  vC = ink;
  vec2 p = a + u * al + w * ac;
  if (halo > 0.5 ? e < 0.012 : k < 0.004) p = vec2(-1e5);
  gl_Position = vec4(p / uS.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
  const OBS = HEAD + ROD + `
layout(location=0) in vec3 aX; layout(location=1) in float aY;
uniform vec3 uP; uniform vec3 uD; uniform vec4 uQ; uniform vec4 uA;
void main() {
  vec3 g = vec3(1.0, aX.xy);
  float fit = dot(uP, g), y = fit + uQ.x * (aY - fit), on = dot(uD, g), e = y - on;
  vec3 q = shot(vec3(aX.x, y, aX.y));
  float n = uV.w / q.z, land = smoothstep(0.0, 0.3, uA.x - aX.z), u = e * uQ.y;
  if (uA.y > 0.5) {
    vec2 f = shot(vec3(aX.x, on, aX.y)).xy;
    float k = 0.05 * u * u * uA.z * land * smoothstep(0.55, 1.0, (uA.x - aX.z) / 0.62);
    rod(q.xy, f, 0.42 * uQ.w * n, k, 0.1 * k, uInk[0]);
    vF = 0.88;
  } else {
    float p = land * (uQ.z + 0.3 * u * u) * n * n;
    rod(q.xy, q.xy, uQ.w * n * (1.0 + 0.22 * min(1.0, u * u / 9.0)), p, 0.42 * max(0.0, p - 0.25), uS.w > 0.5 ? uInk[0] : mix(uInk[0], uHot[0], clamp(p * 0.5, 0.0, 1.0)));
  }
}`;
  const LINES = HEAD + ROD + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aL;
void main() { int t = int(aL.w + 0.5); rod(aP.xy, aP.zw, aL.x, aL.y, aL.z, uS.w > 0.5 ? uInk[t] : mix(uInk[t], uHot[t], clamp(aL.y * 0.6, 0.0, 1.0))); }`;
  const LAW = `
float lamp(float al, float ac, float len, float h) {
  float a2 = 1.0 + ac * ac / (h * h), s1 = al / h, s0 = (al - len) / h;
  return (s1 / sqrt(a2 + s1 * s1) - s0 / sqrt(a2 + s0 * s0)) / a2;
}`;
  const CORE = HEAD + `
in vec2 vD; flat in vec4 vG; flat in vec3 vC; flat in float vF; uniform vec4 uS; out vec4 o;` + LAW + `
void main() {
  float len = vG.x, hw = vG.y, aa = uS.z, d = abs(vD.y);
  float butt = clamp((hw + aa - d) / (2.0 * aa), 0.0, 1.0) * clamp((vD.x + aa) / (2.0 * aa), 0.0, 1.0) * clamp((len - vD.x + aa) / (2.0 * aa), 0.0, 1.0);
  float far = length(vec2(max(max(-vD.x, vD.x - len), 0.0), vD.y)), disc = clamp((hw + aa - far) / (2.0 * aa), 0.0, 1.0);
  float body = mix(disc, butt, smoothstep(0.0, 0.03, len / hw)), ext = max(0.0, hw - 0.5 * len);
  float near = 0.06 * lamp(vD.x + ext, vD.y, len + 2.0 * ext, 2.2 + hw) * smoothstep(hw + 7.0, hw + 3.0, far);
  float dying = 1.0 - vF * clamp(vD.x / max(len, 1.0), 0.0, 1.0);
  o = vec4(1.0 - exp(-vC * dying * (vG.z * body + vG.w * near)), 1.0);
}`;
  const HALO = HEAD + `
in vec2 vD; flat in vec4 vG; flat in vec3 vC; flat in float vF; out vec4 o;` + LAW + `
void main() {
  float hw = vG.y, ext = max(0.0, hw - 0.5 * vG.x), r = length(vec2(max(max(-vD.x, vD.x - vG.x), 0.0), vD.y));
  o = vec4(vC * (1.0 - vF * clamp(vD.x / max(vG.x, 1.0), 0.0, 1.0)) * vG.z * hw * lamp(vD.x + ext, vD.y, vG.x + 2.0 * ext, ${LAMP}) * smoothstep(66.0, 36.0, r) * 0.05, 1.0);
}`;
  const PLATE = HEAD + EYE + `
uniform vec3 uD; uniform vec2 uE; out vec2 vX;
void main() {
  vec2 p = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * uE;
  vec3 q = shot(vec3(p.x, dot(uD, vec3(1.0, p)), p.y));
  vX = p;
  gl_Position = vec4((q.xy / uS.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0)) * q.z, 0.0, q.z);
}`;
  const WEAVE = HEAD + `
in vec2 vX; uniform vec4 uS; uniform vec4 uG; uniform vec4 uL; uniform vec4 uT; uniform mat3 uN; uniform vec3 uInk[3]; uniform vec3 uHot[3]; out vec4 o;
float rule(float u, float w) {
  float k = max(1e-5, fwidth(u)), d = abs(fract(u - 0.5) - 0.5) / k;
  return (1.0 - smoothstep(w - 0.5, w + 0.75, d)) * clamp((1.0 / k - 2.0) / 5.0, 0.0, 1.0);
}
void main() {
  vec3 g = vec3(1.0, vX);
  float sure = 1.0 / max(1.0, dot(g, uN * g)), r2 = dot(vX - uL.xy, vX - uL.xy) / (uL.z * uL.z), pool = uL.w * pow(1.0 + r2, -1.5);
  float e = (uG.z * sure + pool) * smoothstep(uG.w, uG.w - 0.5, vX.x) * smoothstep(uT.x, uT.x * 0.72, abs(vX.x)) * smoothstep(uT.y, uT.y * 0.8, abs(vX.y));
  float w = 0.5 * uT.w;
  vec3 c = mix(uInk[2], uHot[2], clamp(e * 0.55, 0.0, 1.0)) * e;
  if (uS.w > 0.5) { o = vec4(c * uT.z, 1.0); return; }
  o = vec4(1.0 - exp(-c * (0.75 * rule(vX.y / uG.y, w) + 0.42 * rule(vX.x / uG.x, w) + 0.022)), 1.0);
}`;
  const FULL = HEAD + "out vec2 vU; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }";
  const MIX = HEAD + `
in vec2 vU; uniform sampler2D uCore; uniform sampler2D uGlow; uniform vec3 uVoid; uniform vec4 uRoom; uniform vec4 uPix; uniform vec4 uZ[10]; uniform float uK[10]; uniform float uSea; out vec4 o;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 glow(vec2 u) {
  vec2 s = vec2(textureSize(uGlow, 0)), x = u * s - 0.5, f = fract(x), i = floor(x) + 0.5;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 1.0 + w1 / g0) / s, h1 = (i + 1.0 + w3 / g1) / s;
  return (texture(uGlow, h0).rgb * g0.x + texture(uGlow, vec2(h1.x, h0.y)).rgb * g1.x) * g0.y + (texture(uGlow, vec2(h0.x, h1.y)).rgb * g0.x + texture(uGlow, h1).rgb * g1.x) * g1.y;
}
void main() {
  vec2 d = (vU - uRoom.xy) * vec2(uRoom.z, 1.0);
  vec3 wall = uVoid * (0.55 + 1.5 * pow(1.0 + dot(d, d) / 0.32, -1.5)) * uRoom.w;
  vec3 c = 1.0 - (1.0 - texture(uCore, vU).rgb) * exp(-glow(vU) - wall);
  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  vec2 p = vec2(gl_FragCoord.x, uPix.y - gl_FragCoord.y) / uPix.z;
  for (int i = 0; i < 10; i++) {
    if (uK[i] <= 0.0) continue;
    vec2 h = (uZ[i].zw - uZ[i].xy) * 0.5, q = abs(p - uZ[i].xy - h) - h;
    float m = smoothstep(uPix.w, 0.0, length(max(q, 0.0))), t = max(c.r, max(c.g, c.b)) / uK[i];
    c *= mix(1.0, pow(1.0 + t * t * t * t, -0.25), m);
  }
  float under = smoothstep(uSea, uSea + 8.0, p.y), hold = 1.0 - smoothstep(uSea + 4.0, uSea + 84.0, p.y);
  c = max(c * (1.0 - 0.93 * under) + (ign(gl_FragCoord.xy) - 0.5) / 255.0, vec3(0.0));
  o = vec4(c * hold, hold);
}`;

  function glow() {
    const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: want !== "gl" });
    if (!gl) return null;
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) || "shader");
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || "link");
      const u = {};
      for (let i = (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n.replace("[0]", "")] = gl.getUniformLocation(p, n); }
      return { p, u };
    };
    const P = { obs: [program(OBS, CORE), program(OBS, HALO)], rods: [program(LINES, CORE), program(LINES, HALO)], plate: program(PLATE, WEAVE), mix: program(FULL, MIX) };
    const deep = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    const attach = (list) => {
      const a = gl.createVertexArray(), made = [];
      gl.bindVertexArray(a);
      for (const [loc, size, stride, off, buf] of list) {
        const b = made[buf] || (made[buf] = gl.createBuffer());
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, 1);
      }
      gl.bindVertexArray(null);
      return { a, b: made };
    };
    const obs = attach([[0, 3, 12, 0, 0], [1, 1, 4, 0, 1]]), rods = attach([[0, 4, 32, 0, 0], [1, 4, 32, 16, 0]]), bare = gl.createVertexArray();
    const still = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { still[i * 3] = xs[i]; still[i * 3 + 1] = zs[i]; still[i * 3 + 2] = lag[i]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, obs.b[0]); gl.bufferData(gl.ARRAY_BUFFER, still, gl.STATIC_DRAW);
    const linear = (rgb) => rgb.map(toLinear);
    const white = linear(inkOf(["--white"], "#dfe6f5")), hot = linear(inkOf(["--white-hot"], "#ffffff")), ice = linear(inkOf(["--ice"], "#8dbbff")), iceHot = linear(inkOf(["--ice-hot"], "#d5e6ff")), dark = linear(inkOf(["--lx-void"], VOID));
    const INK = new Float32Array([...white, ...white, ...ice]), HOT = new Float32Array([...hot, ...hot, ...iceHot]);
    const Z = new Float32Array(40), K = new Float32Array(10);
    let A = null, B = null, stale = true;
    const target = (w, h, format) => {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb, w, h, ok };
    };
    const drop = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } };
    function resize() {
      drop(A); drop(B);
      A = target(cv.width, cv.height, gl.SRGB8_ALPHA8);
      const w = Math.max(4, Math.ceil(S.W / 3)), h = Math.max(4, Math.ceil(S.H / 3));
      B = deep ? target(w, h, gl.RGBA16F) : null;
      if (!B || !B.ok) { drop(B); B = target(w, h, gl.SRGB8_ALPHA8); }
    }
    function look(p, halo) {
      gl.useProgram(p.p);
      const u = p.u;
      gl.uniform4f(u.uS, S.W, S.H, 0.5 / S.dpr, halo ? 1 : 0);
      gl.uniform4f(u.uV, S.cx, S.cy, S.f, D0);
      gl.uniform3fv(u.uC, cam.c); gl.uniform3fv(u.uRi, cam.r); gl.uniform3fv(u.uUp, cam.u); gl.uniform3fv(u.uFo, cam.f);
      gl.uniform3fv(u.uInk, INK); gl.uniform3fv(u.uHot, HOT);
      return u;
    }
    function pass(to, halo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb);
      gl.viewport(0, 0, to.w, to.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (halo && deep && B.ok) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      const [x0, y0] = S.me, h = Math.abs(y0 - D[0] - D[1] * x0), low = varAt(inv, 0, 0);
      let u = look(P.plate, halo);
      gl.bindVertexArray(bare);
      gl.uniform3f(u.uD, FLOOR.y, 0, 0); gl.uniform2f(u.uE, FLOOR.x, FLOOR.z);
      gl.uniform4f(u.uG, FLOOR.step, FLOOR.step, 0.05 * S.dim, 99);
      const up = y0 - FLOOR.y;
      gl.uniform4f(u.uL, x0, 0, 0.5 * up, 0.55 * S.lamp / Math.max(1, up * up));
      gl.uniform4f(u.uT, FLOOR.x, FLOOR.z, 0.02, S.dpr);
      gl.uniformMatrix3fv(u.uN, false, [1, 0, 0, 0, 0.5, 0, 0, 0, 0.3]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.uniform3f(u.uD, D[0], D[1], D[2]); gl.uniform2f(u.uE, SHEET.x, SHEET.z);
      gl.uniform4f(u.uG, SHEET.dx, SHEET.dz, 0.98 * S.r2 * S.r2 * S.dim, S.front);
      gl.uniform4f(u.uL, x0, 0, 0.3 + 0.6 * h, 0.9 * S.lamp / (0.5 + h));
      gl.uniform4f(u.uT, SHEET.x, SHEET.z, 0.05, S.dpr);
      gl.uniformMatrix3fv(u.uN, false, [inv[0], inv[1], inv[2], inv[1], inv[3], inv[4], inv[2], inv[4], inv[5]].map((v) => v / low));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      u = look(P.obs[halo ? 1 : 0], halo);
      gl.bindVertexArray(obs.a);
      gl.uniform3f(u.uP, F[0], F[1], F[2]); gl.uniform3f(u.uD, D[0], D[1], D[2]);
      gl.uniform4f(u.uQ, S.spread, 1 / sigma, 0.075 * S.dim, 1.45 * S.k);
      gl.uniform4f(u.uA, S.age, 1, S.dim, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, BEAMS);
      gl.uniform4f(u.uA, S.age, 0, 0, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
      look(P.rods[halo ? 1 : 0], halo);
      gl.bindVertexArray(rods.a);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, strokes);
    }
    function draw() {
      if (gl.isContextLost()) return false;
      if (!A) resize();
      if (stale) { gl.bindBuffer(gl.ARRAY_BUFFER, obs.b[1]); gl.bufferData(gl.ARRAY_BUFFER, ys, gl.DYNAMIC_DRAW); stale = false; }
      gl.bindBuffer(gl.ARRAY_BUFFER, rods.b[0]); gl.bufferData(gl.ARRAY_BUFFER, stroke.subarray(0, strokes * 8), gl.DYNAMIC_DRAW);
      gl.enable(gl.BLEND);
      pass(B, true);
      pass(A, false);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(P.mix.p);
      const u = P.mix.u;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex); gl.uniform1i(u.uCore, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.tex); gl.uniform1i(u.uGlow, 1);
      gl.uniform3fv(u.uVoid, dark);
      gl.uniform4f(u.uRoom, S.cx / S.W, 1 - S.cy / S.H, S.W / S.H, 1);
      gl.uniform4f(u.uPix, cv.width, cv.height, S.dpr, 44);
      Z.fill(0); K.fill(0);
      S.zones.forEach((z, i) => { const y = z.day ? S.sea : 0; Z[i * 4] = z.r[0]; Z[i * 4 + 1] = z.r[1] + y; Z[i * 4 + 2] = z.r[2]; Z[i * 4 + 3] = z.r[3] + y; K[i] = z.cap; });
      gl.uniform4fv(u.uZ, Z); gl.uniform1fv(u.uK, K); gl.uniform1f(u.uSea, S.sea);
      gl.bindVertexArray(bare);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    }
    return { kind: "gl", draw, resize, moved() { stale = true; } };
  }

  function brush() {
    const g = cv.getContext("2d");
    if (!g) return null;
    const css = (rgb, a) => "rgba(" + rgb.join(",") + "," + Math.max(0, Math.min(1, a)).toFixed(3) + ")";
    const white = inkOf(["--white"], "#dfe6f5"), ice = inkOf(["--ice"], "#8dbbff"), iceHot = inkOf(["--ice-hot"], "#d5e6ff"), dark = inkOf(["--lx-void"], VOID), hot = [255, 255, 255];
    const inks = [white, hot, ice], hots = [hot, hot, iceHot];
    const orb = document.createElement("canvas");
    orb.width = orb.height = 96;
    const og = orb.getContext("2d"), grad = og.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (let i = 0; i <= 12; i++) { const r = i / 12; grad.addColorStop(r, css(hot, 0.85 * (1 + r * r * 34) ** -1.5 * (1 - r) ** 0.6)); }
    og.fillStyle = grad;
    og.fillRect(0, 0, 96, 96);
    const LEVELS = 10;
    function lines(list, tone, width) {
      for (let b = 0; b < LEVELS; b++) {
        if (!list[b].length) continue;
        g.strokeStyle = css(tone, (b + 0.6) / LEVELS);
        g.lineWidth = width;
        g.beginPath();
        for (const [ax, ay, bx, by] of list[b]) { g.moveTo(ax, ay); g.lineTo(bx, by); }
        g.stroke();
      }
    }
    const bins = () => Array.from({ length: LEVELS }, () => []);
    const put = (list, a, line) => { const b = Math.min(LEVELS - 1, Math.floor(a * LEVELS)); if (a > 0.012) list[Math.max(0, b)].push(line); };
    const tone = (v) => 1 - Math.exp(-v);
    const enc = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    function plate(B, ex, ez, sx, sz, light, N0, lamp, front, colour, width) {
      const list = bins(), [lx, lh, lk] = lamp, seen = (x, z) => {
        const v = Math.max(1, N0[0] + 2 * x * N0[1] + 2 * z * N0[2] + x * x * N0[3] + 2 * x * z * N0[4] + z * z * N0[5]);
        return (light / v + lk * (1 + ((x - lx) ** 2 + z * z) / (lh * lh)) ** -1.5) * soft((front - x) / 0.5) * soft((ex - Math.abs(x)) / (0.28 * ex)) * soft((ez - Math.abs(z)) / (0.2 * ez));
      };
      const y = (x, z) => B[0] + B[1] * x + B[2] * z;
      const run = (along, count, step, edge, gain) => {
        for (let i = -count; i <= count; i++) {
          const fixed = i * step;
          let px = 0, py = 0;
          for (let j = 0; j <= 18; j++) {
            const v = -edge + 2 * edge * j / 18, x = along ? v : fixed, z = along ? fixed : v;
            shot(x, y(x, z), z);
            if (j) { const w = v - edge / 18; put(list, enc(tone(gain * seen(along ? w : fixed, along ? fixed : w))), [px, py, qx, qy]); }
            px = qx; py = qy;
          }
        }
      };
      run(true, Math.floor(ez / sz), sz, ex, 0.7);
      run(false, Math.floor(ex / sx), sx, ez, 0.4);
      lines(list, colour, width);
    }
    function draw() {
      g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.fillStyle = css(dark, 1);
      g.fillRect(0, 0, S.W, S.H);
      const room = g.createRadialGradient(S.cx, S.cy, 0, S.cx, S.cy, Math.max(S.W, S.H) * 0.6);
      room.addColorStop(0, css([20, 23, 31], 1)); room.addColorStop(0.5, css([11, 13, 18], 1)); room.addColorStop(1, css(dark, 1));
      g.fillStyle = room;
      g.fillRect(0, 0, S.W, S.H);
      const [x0, y0] = S.me, h = Math.abs(y0 - D[0] - D[1] * x0), low = varAt(inv, 0, 0), up = y0 - FLOOR.y;
      plate([FLOOR.y, 0, 0], FLOOR.x, FLOOR.z, FLOOR.step, FLOOR.step, 0.05 * S.dim, [1, 0, 0, 0.5, 0, 0.3], [x0, 0.5 * up, 0.55 * S.lamp / Math.max(1, up * up)], 99, ice, 0.7);
      plate(D, SHEET.x, SHEET.z, SHEET.dx, SHEET.dz * 1.5, 0.98 * S.r2 * S.r2 * S.dim, Array.from(inv, (v) => v / low), [x0, 0.3 + 0.6 * h, 0.9 * S.lamp / (0.5 + h)], S.front, ice, 0.8);
      const at = (i) => { const fit = F[0] + F[1] * xs[i] + F[2] * zs[i], y = fit + S.spread * (ys[i] - fit), on = D[0] + D[1] * xs[i] + D[2] * zs[i]; return [y, on, (y - on) / sigma]; };
      const beams = bins();
      for (let i = 0; i < BEAMS; i++) {
        const [y, on, u] = at(i), k = Math.min(1.2, 0.11 * u * u) * soft((S.age - lag[i] - 0.34) / 0.28);
        shot(xs[i], on, zs[i]); const fx = qx, fy = qy;
        shot(xs[i], y, zs[i]);
        put(beams, enc(tone(k)) * 0.9, [qx, qy, fx, fy]);
      }
      lines(beams, white, 1.1 * S.k);
      const dots = bins(), glow = [];
      for (let i = 0; i < N; i++) {
        const [y, , u] = at(i), land = soft((S.age - lag[i]) / 0.3);
        shot(xs[i], y, zs[i]);
        const n = D0 / qd, p = land * (0.075 * S.dim + 0.3 * u * u) * n * n, r = 1.45 * S.k * n * (1 + 0.22 * Math.min(1, u * u / 9));
        const a = enc(tone(p)), b = Math.min(LEVELS - 1, Math.floor(a * LEVELS));
        if (a > 0.02) dots[b].push([qx, qy, r]);
        if (p > 0.55) glow.push([qx, qy, 15 * S.k * (0.6 + 0.4 * Math.min(1, p / 3)), Math.min(0.9, 0.28 * p)]);
      }
      for (let b = 0; b < LEVELS; b++) {
        if (!dots[b].length) continue;
        g.fillStyle = css(b > 7 ? hot : white, (b + 0.6) / LEVELS);
        g.beginPath();
        for (const [x, y, r] of dots[b]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 6.2832); }
        g.fill();
      }
      for (let i = 0; i < strokes; i++) {
        const o = i * 8, t = stroke[o + 7] | 0, a = enc(tone(stroke[o + 5])), dot = stroke[o] === stroke[o + 2] && stroke[o + 1] === stroke[o + 3];
        if (dot) { g.fillStyle = css(hot, a); g.beginPath(); g.arc(stroke[o], stroke[o + 1], stroke[o + 4], 0, 6.2832); g.fill(); glow.push([stroke[o], stroke[o + 1], 60 * S.k, Math.min(1, 0.2 * stroke[o + 6])]); continue; }
        if (stroke[o + 6] > 0.1) { g.strokeStyle = css(inks[t], 0.1 * Math.min(1, stroke[o + 6])); g.lineWidth = stroke[o + 4] * 9; g.beginPath(); g.moveTo(stroke[o], stroke[o + 1]); g.lineTo(stroke[o + 2], stroke[o + 3]); g.stroke(); }
        g.strokeStyle = css(stroke[o + 5] > 1.2 ? hots[t] : inks[t], a);
        g.lineWidth = 2 * stroke[o + 4];
        g.beginPath(); g.moveTo(stroke[o], stroke[o + 1]); g.lineTo(stroke[o + 2], stroke[o + 3]); g.stroke();
      }
      for (const [x, y, r, a] of glow) { g.globalAlpha = a; g.drawImage(orb, x - r, y - r, 2 * r, 2 * r); }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "darken";
      for (const z of S.zones) veil(z.day ? { r: [z.r[0], z.r[1] + S.sea, z.r[2], z.r[3] + S.sea], cap: z.cap } : z);
      if (S.sea < S.H) {
        const deep = g.createLinearGradient(0, S.sea, 0, S.sea + 84);
        g.globalCompositeOperation = "destination-out";
        deep.addColorStop(0, css(dark, 0)); deep.addColorStop(0.095, css(dark, 0.93)); deep.addColorStop(1, css(dark, 1));
        g.fillStyle = deep;
        g.fillRect(0, S.sea, S.W, S.H - S.sea);
      }
      g.globalCompositeOperation = "source-over";
      return true;
    }
    function veil({ r: [x0, y0, x1, y1], cap }) {
      const v = Math.round(cap * 255), grey = (m) => { const c = Math.round(255 + (v - 255) * m); return "rgb(" + c + "," + c + "," + c + ")"; }, edge = 44;
      for (let k = 6; k >= 0; k--) {
        const d = edge * k / 6;
        g.fillStyle = grey(soft(1 - k / 6));
        g.beginPath();
        g.roundRect(x0 - d, y0 - d, x1 - x0 + 2 * d, y1 - y0 + 2 * d, d);
        g.fill();
      }
    }
    return { kind: "2d", draw, resize() {}, moved() {} };
  }

  const say = { box: document.getElementById("truth"), n: document.getElementById("truthN"), w: document.getElementById("truthW"), from: document.getElementById("truthFrom"), to: document.getElementById("truthTo"), r2: document.getElementById("truthR"), grip: document.getElementById("youGrip"), me: document.getElementById("youMe") };
  const minus = (v, d) => (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(d);
  const count = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, ",");
  const set = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  let voice = 0, spoke = -1e9, heard = "";
  function tell() {
    if (!say.box) return;
    set(say.n, count(N + 1)); set(say.w, count(W0));
    const mode = S.held || (S.spread < 0.5 && S.squash > 0.5) ? "held" : "free", to = minus(S.to, 3);
    set(say.from, minus(S.from, 3)); set(say.to, to); set(say.r2, minus(S.r2, 3));
    if (say.grip && !voice && heard !== mode + to) voice = setTimeout(spoken, Math.max(0, spoke + 300 - performance.now()));
    if (S.pull > 0.5 && !say.box.dataset.on) say.box.dataset.on = "1";
    if (say.box.dataset.mode !== mode) say.box.dataset.mode = mode;
    if (say.me && S.at) { const right = S.at[0] < S.W - 70, on = S.pull * (1 - soft(S.dip * 4)) * (S.touched ? 0 : 1); say.me.style.transform = "translate(" + (S.at[0] + (right ? 18 : -46)).toFixed(1) + "px," + (S.at[1] - 26).toFixed(1) + "px)"; say.me.style.opacity = on.toFixed(2); }
    if (say.grip && S.at) say.grip.style.transform = "translate(" + (S.at[0] - 22).toFixed(1) + "px," + (S.at[1] - 22).toFixed(1) + "px)";
  }

  function fit() {
    if (S.age < ARRIVED + 0.1 || S.fell !== 1) {
      const done = S.age >= ARRIVED;
      for (let i = 0; i < N; i++) ys[i] = done ? raw[i] : raw[i] + dropAt(S.age, lag[i]);
      S.fell = done ? 1 : 0;
      if (S.light) S.light.moved();
    }
    moments(xs, ys, zs, N, M0);
    solve(M0, F0);
    M1.set(M0);
    weigh(M1, W0 * S.pull, S.want[0], S.want[1], 0);
    solve(M1, F, inv);
    const sq = squares(M1, F, S.spread);
    S.r2 = sq.r2; S.from = F0[1]; S.to = F[1];
    const on = F[0] + F[1] * S.want[0];
    S.me[0] = S.want[0];
    S.me[1] = on + S.spread * (S.want[1] - on) + S.up;
  }

  function advance(dt) {
    S.age += dt; S.t += dt;
    const calm = STILL.matches || S.kept;
    const [dip, dipV] = calm ? [STILL.matches ? 0 : S.dipTo, 0] : spring(S.dip, S.dipV, S.dipTo, 9, 1, dt);
    S.dip = dip; S.dipV = dipV;
    const rest = tall ? PITCH_TALL : PITCH;
    const way = soft(S.dip), alive = STILL.matches ? 0 : 1 - way;
    S.pitch = rest + (-Math.atan(D[2]) - rest) * way + 0.012 * alive * Math.sin(S.t * 0.53);
    S.yaw = BREATH * alive * Math.sin(S.t * 2 * Math.PI / BREATH_S);
    S.roll = Math.atan(D[1]) * way;
    S.cy = S.cyRest + (S.cyFold - S.cyRest) * way;
    S.dim = 1 - soft((S.dip - 0.82) / 0.18);
    S.squash = 1 - soft(tall ? (S.dip - 0.12) / 0.6 : (S.dip - LOW - 0.02) / 0.3);
    aimCamera();
    S.front = -2.6 + 5.6 * soft((S.age - 0.2) / 0.95);
    S.pull = soft((S.age - 0.92) / 0.4);
    S.lamp = S.pull * S.dim * (tall ? 1 : 1 - soft((S.dip - LOW - 0.04) / 0.2));
    S.up = 1.1 * (1 - out3((S.age - 0.86) / 0.5));
    if (S.aim && !S.held) S.goal = placeUnder(S.aim[0], S.aim[1]);
    if (!S.touched && !calm) { const u = clamp((S.age - NOD_AT) / NOD_S, 0, 1); S.goal[1] = S.home - NOD * Math.sin(Math.PI * u) ** 2; if (u > 0 && u < 1) S.want[1] = S.goal[1]; }
    if (!S.held) {
      S.grip = S.aim ? Math.min(1, S.grip + dt / 0.38) : S.grip;
      const k = calm || !S.aim ? 1 : S.grip >= 1 ? 1 : 1 - Math.exp(-dt * (7 + 40 * S.grip * S.grip));
      const near = S.aim || S.keyed ? k : 1 - Math.exp(-dt * 5);
      S.want = [S.want[0] + (S.goal[0] - S.want[0]) * near, S.want[1] + (S.goal[1] - S.want[1]) * near];
    }
    const goal = S.held ? 0 : S.squash;
    if (calm) { S.spread = goal; S.spreadV = 0; }
    else { const [s, v] = spring(S.spread, S.spreadV, goal, S.held ? 11 : 9, S.held ? 0.9 : 0.5, dt); S.spread = Math.max(0, s); S.spreadV = v; }
    fit();
    let busy = 0;
    for (let i = 0; i < 3; i++) {
      if (calm || S.fresh) { D[i] = F[i]; V[i] = 0; continue; }
      const [at, v] = spring(D[i], V[i], F[i], 8.4, 0.46, dt);
      D[i] = at; V[i] = v;
      if (Math.abs(at - F[i]) < 2e-6 && Math.abs(v) < 2e-5) { D[i] = F[i]; V[i] = 0; } else busy = 1;
    }
    S.fresh = false;
    if (Math.abs(S.spread - goal) < 1e-4 && Math.abs(S.spreadV) < 1e-3) { S.spread = goal; S.spreadV = 0; }
    return busy || S.age < ARRIVED + 0.2 || S.spread !== goal || Math.abs(S.dip - S.dipTo) > 1e-3 || (S.aim && S.grip < 1);
  }

  function paint() {
    if (!S.light || !S.W) return;
    geometry();
    S.light.draw();
    S.frames += 1;
    tell();
  }

  const box = (el, pad = 6) => { const r = el.getBoundingClientRect(), p = pin.getBoundingClientRect(); return [r.left - p.left - pad, r.top - p.top - pad, r.right - p.left + pad, r.bottom - p.top + pad]; };
  function place() {
    const W = pin.clientWidth, H = pin.clientHeight;
    if (!W || !H) return;
    tall = upright();
    const under = scene.querySelector(".day"), words = pin.querySelector(".hero");
    S.lift = 0;
    if (under && words) {
      const free = H - under.offsetHeight - (box(words, 0)[3] + 12);
      S.lift = Math.max(0, Math.round(-free));
      scene.style.setProperty("--lift", S.lift + "px");
      scene.style.setProperty("--under", box(words, 0)[1] - S.lift < 60 ? "1" : "0");
    }
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 2.5 : 2, S.most, Math.sqrt((small ? 2.4e6 : 4.2e6) / (W * H)));
    S.W = W; S.H = H; S.dpr = Math.max(0.75, dpr);
    const cw = Math.round(W * S.dpr), ch = Math.round(H * S.dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; if (S.light) S.light.resize(); }
    S.unit = tall ? W * 0.47 : Math.min(W * 0.272, H * 0.47);
    S.k = clamp(S.unit / 390, 0.82, 1.6);
    S.f = S.unit * D0;
    S.cx = W * 0.5;
    S.edge = Math.min(EDGE_X, (W / 2 - 18) / S.unit);
    const seen = (list) => [...list].filter((el) => el.getClientRects().length), line = scene.querySelector(".day__line"), top = line ? line.getBoundingClientRect().top - pin.getBoundingClientRect().top : 0;
    const wordsOf = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r; };
    const inked = (el) => { const a = box(el), b = box(wordsOf(el)); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; };
    S.zones = seen(pin.querySelectorAll("[data-cap]")).map((el) => ({ r: inked(el), cap: Number(el.dataset.cap) }));
    if (W >= 768) for (const el of seen(document.querySelectorAll(".topbar .pill, .topbar__social"))) { const q = el.getBoundingClientRect(); S.zones.push({ r: [q.left - 6, q.top - 40, q.right + 6, q.bottom], cap: 0.16 }); }
    for (const el of seen(scene.querySelectorAll(".day__say, .day__zone, .disclaimer__summary"))) { const q = box(wordsOf(el), 4); if (q[3] < top + 2) S.zones.push({ r: [q[0], q[1] - top, q[2], Math.min(q[3], top - 6) - top], cap: 0.16, day: true }); }
    S.zones.length = Math.min(10, S.zones.length);
    const hero = pin.querySelector(".hero"), foot = say.box && !say.box.hidden ? box(say.box, 0)[1] : H * 0.86;
    const over = hero ? box(hero, 0)[3] : 0;
    S.cyRest = tall && hero ? (over + foot) / 2 + H * 0.01 : H * 0.575;
    if (!S.touched) {
      const rest = tall ? REST_TALL : REST;
      S.home = tall ? clamp((S.cyRest - over - 34) / S.unit, 0.1, rest[1]) : rest[1];
      S.goal = [rest[0], S.home]; S.want = S.goal.slice();
    }
    const day = scene.querySelector(".day");
    S.cyFold = day && line ? H - day.offsetHeight + line.offsetTop + line.offsetHeight / 2 + S.lift : H * 0.62;
  }

  let raf = 0, last = 0, due = 0;
  function pace(gap) {
    S.slow = Math.max(0, S.slow + (gap > 26 ? 1 : -0.5));
    if (S.slow > 40 && S.dpr > 1) { S.most = Math.max(1, S.dpr * 0.75); S.slow = 0; place(); }
  }
  const awake = () => S.on && !document.hidden && !STILL.matches && !S.kept && !S.manual && !document.querySelector("dialog.fm[open]");
  function tick(now) {
    raf = 0;
    if (!awake()) { last = 0; return; }
    raf = requestAnimationFrame(tick);
    const gap = last ? now - last : 16;
    if (now < due && gap < 30) return;
    if (last && !due && S.age > 0.4) pace(gap);
    last = now;
    const busy = advance(Math.min(0.05, gap / 1000));
    due = busy || now - (S.moved || -1e9) < 900 ? 0 : now + 30;
    paint();
  }
  const wake = () => { if (awake()) { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } } };
  let asked = 0;
  const redraw = () => { if (awake()) { wake(); return; } if (asked) return; asked = requestAnimationFrame(() => { asked = 0; advance(0); paint(); }); };
  const finish = () => { S.age = Math.max(S.age, 9); S.fresh = true; };

  const loose = (e) => !(e.target && e.target.closest && e.target.closest("a, button, summary, details, input, dialog, .day"));
  let press = null;
  const let_go = () => { if (press) clearTimeout(press.wait); press = null; if (S.held) { S.held = false; redraw(); } };
  scene.addEventListener("pointermove", (e) => {
    const r = pin.getBoundingClientRect();
    S.moved = performance.now();
    if (e.pointerType === "touch") {
      if (!press || press.id !== e.pointerId || S.held) return;
      const dx = e.clientX - press.x, dy = e.clientY - press.y;
      if (!press.drag && Math.abs(dx) < 7) return;
      if (!press.drag) { press.drag = true; clearTimeout(press.wait); press.x = e.clientX; press.y = e.clientY; press.at = S.want.slice(); return; }
      S.aim = null; S.keyed = true;
      S.goal = [clamp(press.at[0] + 1.3 * dx / S.unit, -S.edge, S.edge), clamp(press.at[1] - 1.3 * dy / S.unit, -1.2, 1.5)];
    } else if (!S.held) {
      S.keyed = false;
      if (!S.aim) S.grip = 0;
      S.aim = [e.clientX - r.left, e.clientY - r.top];
    }
    S.touched = true;
    redraw();
  });
  scene.addEventListener("pointerdown", (e) => {
    if (!loose(e) || e.button) return;
    const take = () => { S.held = true; S.touched = true; pin.dataset.met = "1"; redraw(); };
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, at: S.want.slice(), wait: 0 };
    if (e.pointerType === "touch") press.wait = setTimeout(take, 240); else take();
  });
  for (const type of ["pointerup", "pointercancel", "blur"]) addEventListener(type, let_go);
  scene.addEventListener("contextmenu", (e) => { if (press) e.preventDefault(); });
  if (say.grip) {
    say.grip.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 0.4 : 0.1, by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (by) { S.aim = null; S.keyed = S.touched = true; S.goal = [clamp(S.goal[0] + by[0], -S.edge, S.edge), clamp(S.goal[1] + by[1], -REACH_Y, REACH_Y)]; }
      else if (e.key === " " || e.key === "Enter") { S.held = S.touched = true; pin.dataset.met = "1"; }
      else return;
      e.preventDefault();
      S.moved = performance.now();
      redraw();
    });
    say.grip.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") { S.held = false; redraw(); } });
    say.grip.addEventListener("focus", () => { S.aim = null; });
    say.grip.addEventListener("blur", () => { if (S.held) { S.held = false; redraw(); } });
  }
  function spoken() {
    voice = 0;
    spoke = performance.now();
    heard = say.box.dataset.mode + say.to.textContent;
    say.grip.setAttribute("aria-valuenow", S.goal[0].toFixed(2));
    say.grip.setAttribute("aria-valuetext", say.box.dataset.mode === "held" ? "Every observation lies on the plane. R squared 1.000." : "At " + minus(S.goal[0], 1) + " across and " + minus(S.goal[1], 1) + " up you move the slope from " + minus(S.from, 3) + " to " + minus(S.to, 3) + ".");
  }

  function sea() {
    const line = scene.querySelector(".day__line");
    S.sea = line ? line.getBoundingClientRect().top - pin.getBoundingClientRect().top + 2 : S.H + 200;
  }
  function scrolled() {
    const run = scene.offsetHeight - pin.offsetHeight, y = -scene.getBoundingClientRect().top, part = run > 8 ? clamp(y / run, 0, 1) : 0, low = tall ? 1 : LOW;
    S.dipTo = low * part + (1 - low) * (run > 8 ? clamp((y - run) / (0.6 * pin.offsetHeight), 0, 1) : 0);
    pin.style.setProperty("--gone", soft(part * 5).toFixed(3));
    scene.style.setProperty("--come", run > 8 ? soft(part * 4).toFixed(3) : "1");
    sea();
    if (S.kept && !STILL.matches) redraw();
    if (awake()) wake();
  }

  function start() {
    const without = () => { if (say.grip) say.grip.hidden = true; };
    if (PLAIN.some((m) => m.matches)) { cv.hidden = true; without(); return; }
    if (say.box) say.box.hidden = false;
    try { S.light = want === "2d" ? null : glow(); } catch (err) { S.light = null; cv.dataset.fault = String(err && err.message).slice(0, 300); }
    if (!S.light) {
      if (cv.dataset.fault) { const next = cv.cloneNode(false); cv.replaceWith(next); cv = next; cv.field = handle; }
      S.light = brush();
    }
    if (!S.light) { without(); return; }
    cv.dataset.light = S.light.kind;
    tell();
    place();
    sea();
    if (STILL.matches) finish();
    S.fresh = STILL.matches;
    advance(0);
    if (!STILL.matches) { D[0] = 0.3; D[1] = 0; D[2] = 0; V.fill(0); }
    paint();
    let t = 0;
    const sized = () => { clearTimeout(t); t = setTimeout(() => { place(); sea(); scrolled(); redraw(); }, 90); };
    new ResizeObserver(sized).observe(pin);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { place(); sea(); redraw(); });
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { S.on = es[es.length - 1].isIntersecting; if (S.on) wake(); }).observe(scene); else { S.on = true; wake(); }
    addEventListener("scroll", scrolled, { passive: true });
    document.addEventListener("visibilitychange", wake);
    new MutationObserver(wake).observe(document.body, { childList: true });
    document.addEventListener("site:still", (e) => { S.kept = !!e.detail; if (S.kept) redraw(); else wake(); });
    STILL.addEventListener("change", () => { finish(); redraw(); wake(); });
    addEventListener("pageshow", (e) => { if (e.persisted) { place(); redraw(); } });
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; S.on = false; });
    cv.addEventListener("webglcontextrestored", () => { try { S.light = glow(); } catch { S.light = null; } if (S.light) { S.on = true; place(); S.light.resize(); redraw(); wake(); } });
    scrolled();
    pin.dataset.ready = "1";
  }

  const handle = cv.field = Object.freeze({
    seek(sec) { S.manual = true; cancelAnimationFrame(raf); raf = 0; if (sec < S.age) { S.age = 0; S.fell = 0; D[0] = 0.3; D[1] = D[2] = 0; V.fill(0); } while (S.age < sec) advance(Math.min(1 / 60, sec - S.age)); paint(); return this.state(); },
    aim(x, y) { S.aim = x === null ? null : [x, y]; S.grip = 1; S.touched = S.touched || x !== null; },
    hold(on) { S.held = !!on; },
    run(sec) { S.manual = true; for (let t = 0; t < sec; t += 1 / 60) advance(1 / 60); paint(); return this.state(); },
    free() { S.manual = false; wake(); },
    rows: () => ({ xs, ys, zs, n: N, w: W0, me: S.want.slice(), drawn: S.me.slice() }),
    state: () => ({ light: S.light && S.light.kind, n: N, w: W0, age: S.age, from: S.from, to: S.to, r2: S.r2, plane: Array.from(D), fit: Array.from(F), bare: Array.from(F0), spread: S.spread, held: S.held, me: S.want.slice(), at: S.at && S.at.slice(), frames: S.frames, dip: S.dip, fold: S.dipTo, awake: awake(), size: [cv.width, cv.height, S.dpr], strokes, zones: S.zones.length, fault: cv.dataset.fault || null }),
  });
  start();
})();
