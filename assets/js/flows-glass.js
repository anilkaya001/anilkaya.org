(() => {
  "use strict";
  const ENCODE_STEPS = 1024;
  const ATLAS = {"wide":2048,"piece":1024,"tall":256};
  const RIM_VS = "#version 300 es\nin vec2 p;\nvoid main() { gl_Position = vec4(p, 0.0, 1.0); }\n";
  const RIM_FS = "#version 300 es\nprecision highp float;\nprecision highp sampler2D;\nuniform vec4 uAt;\nuniform vec4 uBox;\nuniform vec4 uCurve;\nuniform vec4 uLens;\nuniform vec3 uEta;\nuniform vec3 uTint;\nuniform vec2 uGrade;\nuniform vec4 uNestTint[2];\nuniform vec2 uNestGrade[2];\nuniform vec2 uView;\nuniform vec4 uBase[4];\nuniform vec4 uPool[3];\nuniform vec4 uGlow[3];\nuniform vec4 uLamp[3];\nuniform vec3 uShine[3];\nuniform sampler2D uEave;\nuniform sampler2D uYard;\nuniform vec4 uEaveAt;\nuniform vec4 uYardAt;\nout vec4 o;\nconst vec3 LUMA = vec3(0.213, 0.715, 0.072);\nvec3 dec(vec3 c) { vec3 x = max(c, 0.0); return mix(x / 12.92, pow((x + 0.055) / 1.055, vec3(2.4)), step(0.04045, x)); }\nvec3 enc(vec3 c) { vec3 x = clamp(c, 0.0, 1.0); return mix(12.92 * x, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x)); }\nvec3 grade(vec3 c, float s, float b) { float l = dot(c, LUMA); return clamp((vec3(l) + (c - vec3(l)) * s) * b, 0.0, 1.0); }\nvec3 field(vec2 p) {\nvec2 q = p / uView;\nvec3 c = uBase[0].rgb;\nfor (int i = 1; i < 4; i++) { if (q.y > uBase[i - 1].a) c = mix(uBase[i - 1].rgb, uBase[i].rgb, clamp((q.y - uBase[i - 1].a) / (uBase[i].a - uBase[i - 1].a), 0.0, 1.0)); }\nfor (int i = 0; i < 3; i++) { vec2 r = (q - uPool[i].xy) / uPool[i].zw; float s = 1.0 + dot(r, r) / uGlow[i].a; c += uGlow[i].rgb / (s * sqrt(s)); }\nreturn c;\n}\nvec3 scene(vec2 p) {\nvec2 e = (p - uEaveAt.xy) / uEaveAt.zw;\nif (e.x >= 0.0 && e.x <= 1.0 && e.y >= 0.0 && e.y <= 1.0) return textureLod(uEave, e, 0.0).rgb;\nvec2 y = (p - uYardAt.xy) / uYardAt.zw;\nif (y.x >= 0.0 && y.x <= 1.0 && y.y >= 0.0 && y.y <= 1.0) return textureLod(uYard, y, 0.0).rgb;\nreturn field(p);\n}\nvec3 back(vec2 p) {\nvec3 c = scene(p);\nfor (int i = 0; i < 2; i++) { if (float(i) < uLens.w) c = dec(mix(grade(enc(c), uNestGrade[i].x, uNestGrade[i].y), uNestTint[i].rgb, uNestTint[i].a)); }\nreturn c;\n}\nvec3 foot(vec2 q, vec2 ab, float n) {\nbool sw = pow(q.y / ab.y, n) < pow(q.x / ab.x, n);\nvec2 p = sw ? q.yx : q;\nvec2 r = sw ? ab.yx : ab;\nfloat g = pow(pow(p.x / r.x, n) + pow(p.y / r.y, n), 1.0 / n);\nfloat x = p.x / g;\nfloat s = 0.0;\nfloat sn = 0.0;\nfloat w = 1.0;\nfloat y = 0.0;\nfor (int i = 0; i <= 4; i++) {\ns = clamp(x / r.x, 1e-6, 0.97);\nx = s * r.x;\nsn = pow(s, n - 1.0);\nw = 1.0 - sn * s;\ny = r.y * pow(w, 1.0 / n);\nif (i == 4) break;\nfloat y1 = -(r.y / r.x) * sn * pow(w, 1.0 / n - 1.0);\nfloat y2 = -(r.y / (r.x * r.x)) * (n - 1.0) * pow(s, n - 2.0) * pow(w, 1.0 / n - 2.0);\nx -= ((x - p.x) + (y - p.y) * y1) / max(1.0 + y1 * y1 + (y - p.y) * y2, 0.25);\n}\nvec2 gr = normalize(vec2(sn / r.x, pow(y / r.y, n - 1.0) / r.y));\nfloat d = length(vec2(x, y) - p) * (g <= 1.0 ? 1.0 : -1.0);\nreturn vec3(d, sw ? gr.yx : gr);\n}\nvec3 outline(vec2 p) {\nvec2 sg = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);\nvec2 ab = uCurve.xy;\nvec2 q = abs(p) - (uBox.zw - ab);\nif (q.x <= 0.0 || q.y <= 0.0) { vec2 dd = ab - q; return dd.x < dd.y ? vec3(dd.x, sg.x, 0.0) : vec3(dd.y, 0.0, sg.y); }\nfloat low = (1.0 - pow(pow(q.x / ab.x, uCurve.z) + pow(q.y / ab.y, uCurve.z), 1.0 / uCurve.z)) * min(ab.x, ab.y);\nif (low >= uLens.y + 2.0) return vec3(low, sg * 0.70710678);\nif (q.x > ab.x + 2.0 || q.y > ab.y + 2.0) return vec3(-2.0, sg * 0.70710678);\nvec3 f = foot(q, ab, uCurve.z);\nreturn vec3(f.x, sg * f.yz);\n}\nvec2 pack(float v) { float f = floor(clamp(v, 0.0, 255.99) * 256.0); return vec2(floor(f / 256.0), mod(f, 256.0)) / 255.0; }\nvec4 tap(vec2 P, int mode) {\nvec3 f = outline(P - uBox.xy);\nfloat d = f.x;\nvec2 e = f.yz;\nif (mode == 1) return vec4(pack(d + 8.0), d > 0.0 && d < uLens.y ? 1.0 : 0.0, 1.0);\nif (d <= 0.0 || d >= uLens.y) return vec4(0.0);\nfloat u = max(d / uLens.y, 1e-4);\nfloat k = 1.0 - u;\nfloat c = sqrt(1.0 - k * k);\nfloat h = uLens.x * c;\nfloat s = (uLens.x / uLens.y) * k / c;\nfloat nz = inversesqrt(1.0 + s * s);\nfloat nr = s * nz;\nfloat mz = 2.0 * nz * nz - 1.0;\nfloat mr = 2.0 * nz * nr;\nvec3 seen = vec3(0.0);\nif (mz > 0.0) {\nvec3 m = vec3(mr * e, mz);\nfor (int i = 0; i < 3; i++) { float a = acos(clamp(dot(m, uLamp[i].xyz), -1.0, 1.0)); if (a < uLamp[i].w) seen += uShine[i] * (0.5 + 0.5 * cos(3.141592653589793 * a / uLamp[i].w)); }\n} else seen = back(P + e * min(4.0 * uLens.x, h * mr / max(-mz, 0.05)));\nvec3 lit = vec3(0.0);\nvec3 moved = vec3(0.0);\nvec3 bounced = vec3(0.0);\nfor (int ch = 0; ch < 3; ch++) {\nfloat eta = uEta[ch];\nfloat ct = sqrt(1.0 - (1.0 - nz * nz) / (eta * eta));\nfloat g = nz / eta - ct;\nfloat tz = g * nz - 1.0 / eta;\nfloat shift = h * abs(g * nr / tz);\nfloat path = h / abs(tz);\nfloat rs = (nz - eta * ct) / (nz + eta * ct);\nfloat rp = (ct - eta * nz) / (ct + eta * nz);\nfloat r = 0.5 * (rs * rs + rp * rp);\nfloat r0 = (eta - 1.0) / (eta + 1.0);\nmoved[ch] = shift;\nbounced[ch] = r;\nif (mode != 0) continue;\nfloat tau = pow(1.0 - uLens.z, path / uLens.x);\nfloat kk = uLens.z > 0.0 ? (1.0 - tau) / uLens.z : 0.0;\nvec3 through = grade(enc(back(P - e * shift)), 1.0 + (uGrade.x - 1.0) * kk, 1.0 + (uGrade.y - 1.0) * kk);\nlit[ch] = (1.0 - r) / (1.0 - r0 * r0) * dec(vec3(through[ch] * tau + uTint[ch] * (1.0 - tau))).x + r * seen[ch];\n}\nif (mode != 0) return vec4(pack(moved[mode - 2]), bounced[mode - 2], 1.0);\nreturn vec4(lit, 1.0);\n}\nconst vec2 TAPS[4] = vec2[4](vec2(-0.125, -0.375), vec2(0.375, -0.125), vec2(-0.375, 0.125), vec2(0.125, 0.375));\nvoid main() {\nvec2 P = uAt.xy + gl_FragCoord.xy;\nint mode = int(uAt.w + 0.5);\nif (mode == 5) { o = vec4(enc(back(P)), 1.0); return; }\nif (mode != 0) { o = tap(P, mode); return; }\nvec4 sum = vec4(0.0);\nfor (int i = 0; i < 4; i++) sum += tap(P + TAPS[i], 0);\nif (sum.a <= 0.0) { o = vec4(0.0); return; }\no = vec4(enc(sum.rgb / sum.a), sum.a * 0.25);\n}\n";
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
  function stripsOf(w, h, corner, band) {
    if (h <= 2 * corner + 8 || w <= 2 * band + 8) return [[0, 0, w, h]];
    return [[0, 0, w, corner], [0, h - corner, w, corner], [0, corner, band, h - 2 * corner], [w - band, corner, band, h - 2 * corner]];
  }
  function atlasOf(tiles, atlas = ATLAS) {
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
  function fieldUniforms(field, gain = 1) {
    return {
      base: field.base.flatMap((p) => [...linear(p.rgb).map((v) => v * gain), p.at]),
      pool: field.emitters.flatMap((e) => [e.x, e.y, e.rx, e.ry]),
      glow: field.emitters.flatMap((e) => [...linear(e.rgb).map((v) => v * field.flux * e.power * gain), field.height * field.height]),
    };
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
      } else if (m.t === "lend") {
        for (const b of bands) {
          if (!b.scene) continue;
          const copy = new Uint8ClampedArray(b.scene.cols * b.scene.rows * 4);
          eavePainter(b.scene, b.own).frame(copy, 0, true, true);
          self.postMessage({ t: "lent", k: b.make === yardScene ? 1 : 0, cols: b.scene.cols, rows: b.scene.rows, data: copy.buffer }, [copy.buffer]);
        }
      } else if (m.t === "stats") {
        const eave = bands.find((b) => b.make === eaveScene && b.scene), yard = bands.find((b) => b.make === yardScene && b.scene);
        self.postMessage({ t: "stats", ask: m.ask, w: W, h: H, dpr: DPR, cols: scene.cols, rows: scene.rows, stars: scene.stars.length, eave: eave ? [eave.scene.cols, eave.scene.rows] : null, yard: yard ? [yard.scene.cols, yard.scene.rows, yard.scene.from] : null, bulbs: eave ? eave.scene.bulbs.length : 0, items: eave ? eave.scene.items.length : 0, trees: yard ? yard.scene.bulbs.length : 0, lit, still, paused, frozen, running, full, time: t, ticks, draws, hangs, drawMs, hangMs, tickMs });
      }
    });
    return;
  }
  const railB = document.getElementById("fxSideBtn"), railS = document.getElementById("fxSide"), railP = document.getElementById("fxPin");
  if (railB && railS && railP) {
    const B = document.body, fine = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1025px)"), edge = document.createElement("i");
    const pinned = () => B.dataset.rail === "pin", has = (name) => B.classList.contains(name);
    const side = (on, p) => { const ui = window.FlowsUI; if (ui && ui.shell && ui.shell.side) ui.shell.side(on, p); };
    let openT = 0, shutT = 0, spot = null;
    const at = (e) => spot && Math.abs(e.clientX - spot[0]) < 1 && Math.abs(e.clientY - spot[1]) < 1;
    const want = (e) => { clearTimeout(openT); if (at(e)) return; spot = null; if (fine.matches && !pinned() && !has("has-side-open")) openT = setTimeout(() => side(true, true), 240); };
    const shut = () => {
      clearTimeout(openT);
      clearTimeout(shutT);
      if (has("is-side-peek")) shutT = setTimeout(() => { if (has("is-side-peek") && !railS.matches(":hover") && !railB.matches(":hover") && !railS.contains(document.activeElement)) side(false); }, 320);
    };
    edge.className = "fx-edge";
    edge.setAttribute("aria-hidden", "true");
    B.append(edge);
    for (const n of [railB, edge]) { n.addEventListener("pointerenter", want); n.addEventListener("pointerleave", shut); }
    railB.addEventListener("click", (e) => { spot = [e.clientX, e.clientY]; });
    railS.addEventListener("pointerenter", () => clearTimeout(shutT));
    railS.addEventListener("pointerleave", shut);
    railP.addEventListener("click", () => {
      const on = !pinned();
      try { document.cookie = "fn_rail=" + (on ? "pin; Max-Age=31536000" : "; Max-Age=0") + "; Path=/flows; SameSite=Lax"; } catch (error) { void error; }
      if (on) B.dataset.rail = "pin"; else delete B.dataset.rail;
      railP.setAttribute("aria-pressed", String(on));
      side(on);
      if (!on) railB.focus();
    });
  }
  const c = document.getElementById("fxGround");
  if (!c) return;
  const e = document.getElementById("fxEave"), y = document.getElementById("fxYard");
  const body = document.body;
  const able = typeof Worker === "function" && typeof c.transferControlToOffscreen === "function" && !/^Apple/.test(navigator.vendor || "");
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
  let w = null, dead = false, late = 0, sent = "", rim = null;
  const snowy = () => body.dataset.snow === "on";
  const tell = () => {
    if (!snowy() || none()) body.dataset.eave = "off";
    if (w) w.postMessage({ t: "scene", lit: snowy(), still: STILL.matches, hidden: document.hidden || none() });
    if (rim) rim.all();
  };
  const urlOf = (v) => { const m = /url\(\s*"?([^")]+)"?\s*\)/.exec(v || ""); return m ? m[1] : ""; };
  const table = () => getComputedStyle(body).getPropertyValue("--gl-field").trim().split(/\s+/).map(Number);
  const rimOf = () => {
    const style = getComputedStyle(body), root = document.documentElement;
    const L = style.getPropertyValue("--gl-lens").trim().split(/\s+/).map(Number), seek = style.getPropertyValue("--gl-seek").trim().replace(/^["']|["']$/g, ""), bar = seek.indexOf("|");
    if (L[0] !== 1 || L.some((v) => v !== v) || bar < 0 || typeof WebGL2RenderingContext !== "function" || typeof body.attachShadow !== "function") return null;
    let at = 1;
    const take = (n) => L.slice(at, at += n);
    const [scale, rise, bend] = take(4), ETA = take(3), N = 2 ** bend;
    const kinds = seek.slice(0, bar).split(" ").slice(0, take(1)[0]).map((id) => { const [r, t, lw] = take(3); return { url: urlOf(style.getPropertyValue("--gl-rim-" + id)), r, t, lw }; });
    const lamps = [0, 1, 2].map(() => take(7)), P = take(16), want = Array.from({ length: P[7] }, () => take(4));
    if (at !== L.length || kinds.some((k) => !k.url)) return null;
    const SEEK = seek.slice(bar + 1), FLOATS = "dialog, [popover], .ak-dock-panel, .ft-sheet, .ui-pop, .ui-pal", OFF = [-1e6, -1e6, 1, 1], LIMIT = 600000, WAIT = 200, REST = 2000;
    const NATIVE = CSS.supports("corner-shape", "superellipse(2)");
    const NAMES = ["uAt", "uBox", "uCurve", "uLens", "uEta", "uTint", "uGrade", "uNestTint", "uNestGrade", "uView", "uBase", "uPool", "uGlow", "uLamp", "uShine", "uEave", "uYard", "uEaveAt", "uYardAt"];
    const BARE = "position:absolute!important;display:block!important;margin:0!important;padding:0!important;border:0!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;background:none!important;transform:none!important;pointer-events:none!important;";
    const DRESS = BARE + "left:0;top:0", ANCHOR = BARE + "width:0!important;height:0!important;z-index:-1!important;left:0!important;top:0!important";
    const SOFT = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i;
    const glc = document.createElement("canvas"), known = new Map(), have = [false, false], pinned = [null, null], U = {};
    let gl = null, state = "idle", why = "", ver = 0, raf = 0, timer = 0, handed = false, draws = 0, reads = 0, frames = 0, born = 0, first = -1, made = 0, seen = null, watch = null, idle = 0, peak = 0;
    const dpr = () => window.devicePixelRatio || 1;
    const statics = (z) => {
      const f = fieldOf(table());
      if (!f || f.base.length !== 4 || f.emitters.length !== 3) return false;
      const lit = fieldUniforms(f, z);
      gl.uniform4fv(U.uBase, lit.base);
      gl.uniform4fv(U.uPool, lit.pool);
      gl.uniform4fv(U.uGlow, lit.glow);
      gl.uniform4fv(U.uLamp, lamps.flatMap((l) => l.slice(0, 4)));
      gl.uniform3fv(U.uShine, lamps.flatMap((l) => l.slice(4).map((v) => v * z)));
      gl.uniform3fv(U.uEta, ETA);
      return true;
    };
    const load = (k, cols, rows, bytes) => {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    };
    const paint = (x, y, wide, tall, mode, ax = 0, ay = 0) => {
      gl.viewport(ax, ay, wide, tall);
      gl.uniform4f(U.uAt, x - ax, y - ay, 0, mode);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      draws++;
    };
    const room = (wide, tall) => {
      if (glc.width < wide || glc.height < tall) { glc.width = Math.max(glc.width, (wide + 63) & ~63); glc.height = Math.max(glc.height, (tall + 63) & ~63); }
      peak = Math.max(peak, glc.width * glc.height);
      clearTimeout(idle);
      idle = setTimeout(() => { glc.width = glc.height = 1; }, REST);
    };
    const read = (wide, tall) => {
      const px = new Uint8Array(wide * tall * 4);
      gl.readPixels(0, 0, wide, tall, gl.RGBA, gl.UNSIGNED_BYTE, px);
      reads++;
      return px;
    };
    const aim = (g) => {
      const tint = new Float32Array(8), tone = new Float32Array(4);
      g.nest.forEach((m, i) => { tint.set([...m.tint, m.alpha], i * 4); tone.set([m.sat, m.bright], i * 2); });
      gl.uniform4f(U.uBox, g.x + g.w / 2, g.y + g.h / 2, g.w / 2, g.h / 2);
      gl.uniform4f(U.uCurve, g.a, g.b, g.n, 0);
      gl.uniform4f(U.uLens, g.t, g.lw, g.alpha, g.nest.length);
      gl.uniform3fv(U.uTint, g.tint);
      gl.uniform2f(U.uGrade, g.sat, g.bright);
      gl.uniform4fv(U.uNestTint, tint);
      gl.uniform2fv(U.uNestGrade, tone);
      gl.uniform2f(U.uView, g.view[0], g.view[1]);
      gl.uniform4fv(U.uEaveAt, g.eave);
      gl.uniform4fv(U.uYardAt, g.yard);
    };
    const probe = () => {
      const [pw, ph, pa, pk, pt, plw, row, cells, ci, cj, lo, hi, okShift, okD, okLit, cornerD] = P, bytes = new Uint8Array(pw * 4).fill(255);
      let px = null;
      for (let i = 0; i < pw; i++) if (i < lo || i >= hi) bytes.fill(0, i * 4, i * 4 + 3);
      if (!statics(0)) return false;
      load(0, pw, 1, bytes);
      aim({ x: 0, y: 0, w: pw, h: ph, a: pa, b: pa, n: 2 ** pk, t: pt, lw: plw, alpha: 0, tint: [0, 0, 0], sat: 1, bright: 1, nest: [], view: [pw, ph], eave: [0, 0, pw, ph], yard: OFF });
      const run = (mode) => { paint(0, 0, pw, ph, mode); px = read(pw, ph); };
      const got = (i, j, c) => px[(j * pw + i) * 4 + c];
      room(pw, ph);
      run(1);
      let good = Math.abs(got(ci, cj, 0) + got(ci, cj, 1) / 256 - 8 - cornerD) <= okD;
      for (let ch = 0; ch < 3 && good; ch++) { run(2 + ch); for (let i = 0; i < cells; i++) good = good && Math.abs(got(i, row, 0) + got(i, row, 1) / 256 - want[i][ch]) <= okShift; }
      if (good) { run(0); for (let i = 0; i < cells; i++) good = good && Math.abs(got(i, row, 1) - want[i][3]) <= okLit; }
      load(0, 1, 1, new Uint8Array(4));
      return good && statics(1);
    };
    const boot = () => {
      const strict = c.dataset.caveat !== "ok";
      gl = glc.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: strict });
      if (!gl) return "none";
      made++;
      if (strict) {
        const told = gl.getExtension("WEBGL_debug_renderer_info");
        if (SOFT.test(gl.getParameter(gl.RENDERER) + " " + (told ? gl.getParameter(told.UNMASKED_RENDERER_WEBGL) : ""))) return "soft";
      }
      const part = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null; };
      const vs = part(gl.VERTEX_SHADER, RIM_VS), fs = part(gl.FRAGMENT_SHADER, RIM_FS), prog = gl.createProgram();
      if (!vs || !fs) return "compile";
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return "link";
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(gl.getAttribLocation(prog, "p"));
      gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
      for (const name of NAMES) U[name] = gl.getUniformLocation(prog, name);
      gl.disable(gl.BLEND);
      for (const k of [0, 1]) {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
        load(k, 1, 1, new Uint8Array(4));
        have[k] = false;
      }
      gl.uniform1i(U.uEave, 0);
      gl.uniform1i(U.uYard, 1);
      return probe() ? "" : "probe";
    };
    const matOf = (cs) => {
      const c = cs.backgroundColor, unit = c.startsWith("color(srgb "), m = /^(?:rgba?\(|color\(srgb )([^)]+)\)/.exec(c), v = m ? m[1].split(/[\s,/]+/).map(Number) : [0, 0, 0, 0], f = cs.backdropFilter || cs.webkitBackdropFilter || "none";
      const num = (re) => { const q = re.exec(f); return q ? Number(q[1]) / (q[2] ? 100 : 1) : 1; };
      return { tint: v.slice(0, 3).map((x) => (unit ? x : x / 255)), alpha: v.length > 3 ? v[3] : 1, sat: num(/saturate\(([\d.]+)(%?)\)/), bright: num(/brightness\(([\d.]+)(%?)\)/), frost: f !== "none" };
    };
    const boxOf = (k, node, d) => {
      if (pinned[k]) return pinned[k].map((v) => v * d);
      if (!have[k] || !node || body.dataset.eave !== "on" || getComputedStyle(node).opacity !== "1") return OFF;
      const q = node.getBoundingClientRect();
      return q.height > 0 ? [q.left * d, q.top * d, q.width * d, q.height * d] : OFF;
    };
    const measure = (rec, d, sky) => {
      const el = rec.el, cs = getComputedStyle(el), k = kinds.findIndex((q) => q.url === urlOf(cs.borderImageSource)), tl = cs.borderTopLeftRadius;
      if (k < 0 || cs.display === "none" || tl !== cs.borderTopRightRadius || tl !== cs.borderBottomRightRadius || tl !== cs.borderBottomLeftRadius) return null;
      const m = matOf(cs);
      if (!m.frost && cs.isolation !== "isolate") return null;
      const r = el.getBoundingClientRect();
      if (cs.visibility !== "visible" || r.width < 12 || r.height < 12 || r.bottom <= 0 || r.right <= 0 || r.top >= window.innerHeight || r.left >= window.innerWidth) return rec.g ? rec.g : undefined;
      let a = kinds[k].r * scale, b = kinds[k].r * rise, n = N;
      if (NATIVE) {
        const q = tl.split(" ").map(parseFloat), bent = /superellipse\(([\d.]+)\)/.exec(cs.cornerTopLeftShape || "");
        if (!(q[0] > 0) || !bent || tl.includes("%")) return null;
        a = q[0];
        b = q.length > 1 ? q[1] : q[0];
        n = 2 ** Number(bent[1]);
      }
      const nest = [];
      for (let up = el.parentElement; up && up !== body && nest.length < 2; up = up.parentElement) { const q = matOf(getComputedStyle(up)); if (q.alpha > 0.02) nest.unshift(q); }
      const g = { x: r.left * d, y: r.top * d, w: r.width * d, h: r.height * d, a: Math.min(a, r.width / 2) * d, b: Math.min(b, r.height / 2) * d, n, t: kinds[k].t * d, lw: kinds[k].lw * d, tint: m.tint, alpha: m.alpha, sat: m.sat, bright: m.bright, nest, view: sky.view }, far = 5 * g.t;
      const near = (q) => q[2] > 1 && g.x - far < q[0] + q[2] && g.x + g.w + far > q[0] && g.y - far < q[1] + q[3] && g.y + g.h + far > q[1];
      g.key = JSON.stringify(g) + (near(sky.eave) || near(sky.yard) ? JSON.stringify([sky.eave, sky.yard, ver]) : "");
      g.eave = sky.eave;
      g.yard = sky.yard;
      return g;
    };
    const hostOf = (rec) => {
      const el = rec.el;
      if (el.shadowRoot) return null;
      const pin = document.createElement("i");
      pin.setAttribute("aria-hidden", "true");
      pin.className = "fx-rims";
      pin.style.cssText = ANCHOR;
      if (getComputedStyle(el).position === "static") { el.style.position = "relative"; rec.moved = true; }
      try { el.attachShadow({ mode: "open" }).append(pin, document.createElement("slot")); } catch (error) { el.append(pin); }
      return pin;
    };
    const shed = (rec) => {
      if (rec.host) rec.host.remove();
      if (rec.moved && rec.host) rec.el.style.position = "";
      rec.el.removeAttribute("data-gl");
      rec.g = null;
      rec.key = "";
    };
    const hand = () => {
      handed = true;
      root.dataset.glass = "gl";
      if (first < 0) first = performance.now() - born;
    };
    const flush = () => {
      raf = 0;
      frames++;
      if (state !== "on") return;
      const d = dpr(), sky = { view: [c.clientWidth * d, c.clientHeight * d], eave: boxOf(0, e, d), yard: boxOf(1, y, d) }, todo = [];
      for (const rec of known.values()) {
        if (!rec.dirty) continue;
        const g = measure(rec, d, sky);
        if (g === null) { shed(rec); rec.dirty = false; continue; }
        if (g === undefined || g === rec.g || (g.key === rec.key && rec.host.isConnected)) { rec.dirty = false; continue; }
        if (!rec.host && !(rec.host = hostOf(rec))) { rec.dirty = false; continue; }
        if (!rec.host.isConnected) { if (rec.moved) rec.el.style.position = "relative"; (rec.el.shadowRoot || rec.el)[rec.el.shadowRoot ? "prepend" : "append"](rec.host); }
        const x0 = Math.ceil(g.x - 1e-3), y0 = Math.ceil(g.y - 1e-3), parts = stripsOf(Math.floor(g.x + g.w + 1e-3) - x0, Math.floor(g.y + g.h + 1e-3) - y0, Math.ceil(g.b) + 2, Math.ceil(g.lw) + 2);
        while (rec.tiles.length > parts.length) rec.tiles.pop().c.remove();
        parts.forEach((q, i) => {
          const tile = rec.tiles[i] || (rec.tiles[i] = { c: document.createElement("canvas"), to: null, l: 0, t: 0 });
          if (!tile.to) { tile.to = tile.c.getContext("2d"); tile.c.style.cssText = DRESS; tile.c.setAttribute("aria-hidden", "true"); tile.c.className = "fx-rim"; }
          if (!tile.c.isConnected) rec.host.append(tile.c);
          if (tile.c.width !== q[2] || tile.c.height !== q[3]) { tile.c.width = q[2]; tile.c.height = q[3]; }
          tile.c.style.width = q[2] / d + "px";
          tile.c.style.height = q[3] / d + "px";
          Object.assign(tile, { x: x0 + q[0], y: y0 + q[1], w: q[2], h: q[3] });
        });
        todo.push([rec, g]);
      }
      if (!todo.length) { if (!handed) hand(); return; }
      const spots = todo.map(([rec]) => rec.tiles.map((tile) => tile.c.getBoundingClientRect())), tiles = [], owner = [];
      let most = todo.length, area = 0;
      todo.forEach(([rec], n) => {
        for (const tile of rec.tiles) area += tile.w * tile.h;
        if (handed && area > LIMIT && n > 0) most = Math.min(most, n);
      });
      todo.slice(0, most).forEach(([rec], n) => rec.tiles.forEach((tile, i) => { tiles.push([0, 0, tile.w, tile.h]); owner.push([n, i]); }));
      const plan = atlasOf(tiles);
      room(ATLAS.wide, plan.tall);
      let last = -1;
      for (const piece of plan.pieces) {
        const [n, i] = owner[piece.of], tile = todo[n][0].tiles[i];
        if (n !== last) { aim(todo[n][1]); last = n; }
        paint(tile.x + piece.x, tile.y + piece.y, piece.w, piece.h, 0, piece.ax, piece.ay);
      }
      const px = read(ATLAS.wide, plan.tall);
      for (const piece of plan.pieces) {
        const [n, i] = owner[piece.of], tile = todo[n][0].tiles[i], image = new ImageData(piece.w, piece.h);
        for (let row = 0; row < piece.h; row++) { const from = ((piece.ay + row) * ATLAS.wide + piece.ax) * 4; image.data.set(px.subarray(from, from + piece.w * 4), row * piece.w * 4); }
        tile.to.putImageData(image, piece.x, piece.y);
      }
      todo.slice(0, most).forEach(([rec, g], n) => {
        rec.tiles.forEach((tile, i) => {
          tile.l += tile.x / d - spots[n][i].left;
          tile.t += tile.y / d - spots[n][i].top;
          tile.c.style.left = tile.l + "px";
          tile.c.style.top = tile.t + "px";
        });
        rec.g = g;
        rec.key = g.key;
        rec.dirty = false;
        rec.el.setAttribute("data-gl", "");
      });
      if (most < todo.length) raf = requestAnimationFrame(flush);
      else if (!handed) hand();
    };
    const all = () => {
      if (state !== "on") return;
      for (const rec of known.values()) rec.dirty = true;
      if (!raf) raf = requestAnimationFrame(flush);
    };
    const scan = () => {
      timer = 0;
      if (state !== "on") return;
      const live = new Set();
      for (const el of document.querySelectorAll(SEEK)) {
        if (el.closest(FLOATS)) continue;
        live.add(el);
        if (!known.has(el)) { known.set(el, { el, host: null, moved: false, tiles: [], g: null, key: "", dirty: true }); if (seen) seen.observe(el); }
      }
      for (const [el, rec] of known) if (!live.has(el)) { shed(rec); if (seen) seen.unobserve(el); known.delete(el); }
      all();
    };
    const soon = () => { if (state === "on" && !timer) timer = setTimeout(scan, WAIT); };
    const stop = (reason) => {
      state = reason === "lost" || reason === "mode" ? "idle" : "off";
      why = reason;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(idle);
      raf = timer = 0;
      handed = false;
      for (const rec of known.values()) shed(rec);
      delete root.dataset.glass;
      if (state === "off" && gl) { const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); }
    };
    const go = () => {
      if (state !== "idle") return;
      born = performance.now();
      const fault = gl && !gl.isContextLost() && U.uAt ? "" : boot();
      if (fault) { stop(fault); return; }
      state = "on";
      if (!watch) {
        if (typeof ResizeObserver === "function") { seen = new ResizeObserver(all); seen.observe(body); }
        watch = new MutationObserver(soon);
        watch.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "hidden", "inert", "style", "open", "data-on", "data-fit", "data-eave", "aria-hidden", "aria-selected"] });
        window.addEventListener("resize", all);
        document.addEventListener("scroll", all, { capture: true, passive: true });
        document.addEventListener("transitionend", soon, true);
        document.addEventListener("animationend", soon, true);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
        glc.addEventListener("webglcontextlost", (ev) => { ev.preventDefault(); if (state === "on") stop("lost"); });
        glc.addEventListener("webglcontextrestored", () => { for (const name of NAMES) U[name] = null; go(); if (w && state === "on") w.postMessage({ t: "lend" }); });
      }
      scan();
    };
    const lent = (m) => {
      if (state !== "on") return;
      load(m.k, m.cols, m.rows, new Uint8Array(m.data));
      have[m.k] = true;
      pinned[m.k] = m.at || null;
      ver++;
      all();
    };
    document.addEventListener("rim:ask", (ev) => {
      const q = ev.detail || {}, rec = known.get(ev.target);
      let out = { state, why, surfaces: known.size, lit: [...known.values()].filter((r) => r.g).length, tiles: [...known.values()].reduce((n, r) => n + (r.g ? r.tiles.length : 0), 0), pixels: [...known.values()].reduce((n, r) => n + (r.g ? r.tiles.reduce((k, tile) => k + tile.w * tile.h, 0) : 0), 0), draws, reads, frames, first, made, handed, buffer: [glc.width, glc.height], peak, pending: raf !== 0 || timer !== 0 };
      if (q.t === "lent") lent(q);
      else if (q.t === "read" && rec && rec.g && state === "on") {
        aim(rec.g);
        room(q.w, q.h);
        paint(q.x, q.y, q.w, q.h, q.mode);
        out = { px: Array.from(read(q.w, q.h)), g: rec.g };
      }
      ev.target.dispatchEvent(new CustomEvent("rim:told", { detail: out }));
    });
    return { go, stop, all, lent, hung: () => { if (state === "on" && w) w.postMessage({ t: "lend" }); } };
  };
  const shade = () => {
    if (none()) { if (rim) rim.stop("mode"); return; }
    if (!rim) rim = rimOf();
    if (rim) rim.go();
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
    const list = table(), s = size();
    if (list.length < 8 || list.some((v) => v !== v) || s.w < 1 || s.h < 1) return;
    const off = c.transferControlToOffscreen(), over = e ? e.transferControlToOffscreen() : null, under = y ? y.transferControlToOffscreen() : null;
    w = new Worker(c.dataset.src);
    w.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.t === "drawn") { if (!dead && !none()) body.dataset.ground = "on"; c.dispatchEvent(new CustomEvent("ground:drawn", { detail: m })); }
      else if (m.t === "hung") { if (!dead && !none() && snowy()) body.dataset.eave = "on"; c.dispatchEvent(new CustomEvent("ground:hung", { detail: m })); if (rim) rim.hung(); }
      else if (m.t === "lent") { if (rim) rim.lent(m); }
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
    shade();
    if (dead || !able) return;
    if (none()) { body.dataset.ground = "off"; tell(); return; }
    if (!w) { begin(); if (rim) rim.hung(); return; }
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
