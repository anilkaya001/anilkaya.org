export const FRAME = Object.freeze({
  probe: 512,
  minEdge: 16,
  clearAlpha: 16,
  solidAlpha: 240,
  inkAlpha: 24,
  clearShare: 0.3,
  solidShare: 0.6,
  groundDistance: 30,
  margin: 0.11,
  wideMargin: 0.06,
  wideAspect: 2.5,
  lightInk: 1.6,
  lightShare: 0.5,
  dark: Object.freeze([22, 24, 29]),
  white: Object.freeze([255, 255, 255]),
});

const lin = (c) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };

export const luminance = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

export const contrastWithWhite = (r, g, b) => 1.05 / (luminance(r, g, b) + 0.05);

const near = (data, i, c, d) => (data[i] - c[0]) ** 2 + (data[i + 1] - c[1]) ** 2 + (data[i + 2] - c[2]) ** 2 <= d * d;

function ringOf(w, h) {
  const out = [];
  for (let x = 0; x < w; x++) { out.push(x); if (h > 1) out.push((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { out.push(y * w); if (w > 1) out.push(y * w + w - 1); }
  return out;
}

export function groundOf(data, w, h, F = FRAME) {
  const ring = ringOf(w, h);
  let clear = 0;
  const solid = [];
  for (const p of ring) {
    const a = data[p * 4 + 3];
    if (a < F.clearAlpha) clear++;
    else if (a >= F.solidAlpha) solid.push(p * 4);
  }
  if (clear / ring.length >= F.clearShare) return { kind: "clear", colour: null };
  if (solid.length) {
    const mean = [0, 0, 0];
    for (const i of solid) { mean[0] += data[i]; mean[1] += data[i + 1]; mean[2] += data[i + 2]; }
    for (let k = 0; k < 3; k++) mean[k] /= solid.length;
    const alike = solid.filter((i) => near(data, i, mean, F.groundDistance));
    if (alike.length / ring.length >= F.solidShare) {
      const c = [0, 0, 0];
      for (const i of alike) { c[0] += data[i]; c[1] += data[i + 1]; c[2] += data[i + 2]; }
      return { kind: "flat", colour: c.map((v) => Math.round(v / alike.length)) };
    }
    return { kind: "busy", colour: mean.map((v) => Math.round(v)) };
  }
  return { kind: "busy", colour: F.white.slice() };
}

export function inkBox(data, w, h, ground, F = FRAME) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, light = 0, weight = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = data[i + 3];
      if (a < F.inkAlpha) continue;
      if (ground.kind === "flat" && near(data, i, ground.colour, F.groundDistance)) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      weight += a;
      if (contrastWithWhite(data[i], data[i + 1], data[i + 2]) < F.lightInk) light += a;
    }
  }
  if (x1 < 0) return null;
  return { box: [x0, y0, x1 - x0 + 1, y1 - y0 + 1], light: weight ? light / weight : 0 };
}

export function squareFrame(bw, bh, F = FRAME) {
  const long = Math.max(bw, bh), short = Math.min(bw, bh);
  const m = long / short >= F.wideAspect ? F.wideMargin : F.margin;
  const side = Math.max(long, Math.ceil(long / (1 - 2 * m)));
  return { side, offset: [Math.floor((side - bw) / 2), Math.floor((side - bh) / 2)], margin: m };
}

export function logoFrame(data, w, h, F = FRAME) {
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray)) return null;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || data.length < w * h * 4) return null;
  if (Math.max(w, h) < F.minEdge) return { kind: "small" };
  const ground = groundOf(data, w, h, F);
  if (ground.kind === "busy") {
    const side = Math.min(w, h);
    return { kind: "busy", box: [Math.floor((w - side) / 2), Math.floor((h - side) / 2), side, side], tile: ground.colour, side, offset: [0, 0] };
  }
  const ink = inkBox(data, w, h, ground, F);
  if (ink === null) return { kind: "blank" };
  const tile = ground.kind === "flat" ? ground.colour : (ink.light >= F.lightShare ? F.dark : F.white).slice();
  const [, , bw, bh] = ink.box;
  const { side, offset } = squareFrame(bw, bh, F);
  return { kind: ground.kind, box: ink.box, tile, side, offset, light: ink.light };
}
