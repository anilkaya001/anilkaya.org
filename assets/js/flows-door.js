(() => {
  "use strict";

  const cv = document.querySelector("canvas.fx-door");
  if (!cv) return;

  const D = cv.dataset, body = document.body, root = document.documentElement;
  const read = (k, d) => (D[k] !== undefined && Number.isFinite(Number(D[k])) ? Number(D[k]) : d);
  const S = { vol: read("vol", 0.24), rho: read("rho", -0.55), day: read("day", 45), move: read("move", 0.07) };
  const GAUSS = [[0.1834346424956498, 0.362683783378362], [0.525532409916329, 0.3137066458778873], [0.7966664774136267, 0.2223810344533745], [0.9602898564975363, 0.1012285362903763]];
  const ETA = 1.05, GAMMA = 0.45, FROM = 3 / 365, STEP = 0.0025, SPAN = 0.816, NARROW = 0.16, WIDE = 1.55, HIGH = 0.6, RIDGES = 74, ROOT2PI = Math.sqrt(2 * Math.PI);
  const REST_MS = 32, WAVE_MS = 2400, OPEN_MS = 1700, LEAVE_MS = 900, NX = 200, NZ = 280;
  const STILL = matchMedia("(prefers-reduced-motion: reduce)"), PLAIN = ["(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));

  const phi = (x) => Math.exp(-0.5 * x * x) / ROOT2PI;
  const cnd = (x) => {
    const h = 0.5 * Math.max(-6, Math.min(6, x));
    return 0.5 + h * GAUSS.reduce((a, [n, w]) => a + w * (phi(h * (1 + n)) + phi(h * (1 - n))), 0);
  };
  const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const theta = (t) => S.vol * S.vol * t + S.move * S.move * step(S.day / 365 - STEP, S.day / 365 + STEP, t);
  const slice = (t) => { const th = theta(t); return { th, fi: ETA * Math.pow(th, -GAMMA) * Math.pow(1 + th, GAMMA - 1) }; };
  function at(sl, k) {
    const { th, fi } = sl, rho = S.rho, u = fi * k + rho, q = Math.sqrt(u * u + 1 - rho * rho);
    const w = 0.5 * th * (1 + rho * fi * k + q), w1 = 0.5 * th * fi * (rho + u / q), w2 = 0.5 * th * fi * fi * (1 - rho * rho) / (q * q * q);
    const r = Math.sqrt(w), d2 = -k / r - 0.5 * r;
    const g = (1 - 0.5 * k * w1 / w) ** 2 - 0.25 * w1 * w1 * (1 / w + 0.25) + 0.5 * w2;
    return { p: Math.max(0, g) * phi(d2) / r, up: cnd(d2) - phi(d2) * w1 / (2 * r) };
  }
  function crest(sl) {
    const s = Math.sqrt(sl.th);
    let a = -s, b = s;
    for (let i = 0; i < 48; i++) { const m = a + 0.382 * (b - a), n = a + 0.618 * (b - a); if (at(sl, m).p < at(sl, n).p) a = m; else b = n; }
    const k = (a + b) / 2;
    return { k, p: at(sl, k).p };
  }
  function quantile(sl, up) {
    const s = Math.sqrt(sl.th);
    let a = -9 * s, b = 6 * s;
    for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (at(sl, m).up > up) a = m; else b = m; }
    return (a + b) / 2;
  }

  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const lens = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
  function eye(e, c) {
    const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const z = unit([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = unit([z[2], 0, -z[0]]), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1];
  }

  const V = { yaw: 0, pitch: 0, near: 0, phase: 0, gain: 1.25, show: 2, waves: [-1, -1, -1, -1] };
  let W = 0, H = 0, dpr = 1, M = null, top = 1;
  function camera() {
    const asp = W / H, tall = asp < 0.8, yaw = V.yaw + (tall ? 0.16 : -0.21), pit = V.pitch + (tall ? 0.62 : 0.44), R = (tall ? 3 : 2.45) * (1 - 0.42 * V.near);
    const c = tall ? [0, 0.1, 0.25] : [0.16, 0.1, 0.16];
    M = mul(lens(tall ? 0.8 : 0.72, asp, 0.05, 12), eye([c[0] + R * Math.sin(yaw) * Math.cos(pit), c[1] + R * Math.sin(pit), c[2] + R * Math.cos(yaw) * Math.cos(pit)], c));
    top = crest(slice(FROM));
  }
  function project(k, p, z) {
    const x = k * WIDE, y = p * HIGH / top.p, zz = 2 * z - 1, v = [0, 1, 3].map((r) => M[r] * x + M[4 + r] * y + M[8 + r] * zz + M[12 + r]);
    return [(v[0] / v[2] + 1) / 2 * W, (1 - v[1] / v[2]) / 2 * H];
  }
  const timeAt = (z) => FROM + (1 - FROM) * z;

  const ink = (name) => {
    cv.style.color = `var(${name})`;
    const m = (getComputedStyle(cv).color.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map((v) => { const c = Number(v) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    cv.style.color = "";
    return m;
  };

  const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 a;
uniform mat4 uM; uniform vec4 uP; uniform vec4 uE; uniform float uH; uniform vec3 uX;
out float vK; out float vQ; out float vR; out float vC; out vec2 vZ;
const float R2 = 2.5066282746;
float phi(float x) { return exp(-0.5 * x * x) / R2; }
float cnd(float x) {
  float h = 0.5 * clamp(x, -6.0, 6.0), a = 0.0;
  ${GAUSS.map(([n, w]) => `a += ${w} * (phi(h * ${1 + n}) + phi(h * ${1 - n}));`).join(" ")}
  return 0.5 + h * a;
}
void main() {
  float t = uE.z + (1.0 - uE.z) * a.y;
  float th = uP.x * uP.x * t + uE.y * uE.y * smoothstep(uE.x - uE.w, uE.x + uE.w, t);
  float fi = uP.z * pow(th, -uP.w) * pow(1.0 + th, uP.w - 1.0), rho = uP.y, k = a.x * uX.x * (uX.z + sqrt(t));
  float u = fi * k + rho, q = sqrt(u * u + 1.0 - rho * rho);
  float w = 0.5 * th * (1.0 + rho * fi * k + q), w1 = 0.5 * th * fi * (rho + u / q), w2 = 0.5 * th * fi * fi * (1.0 - rho * rho) / (q * q * q);
  float r = sqrt(w), d2 = -k / r - 0.5 * r;
  float g = pow(1.0 - 0.5 * k * w1 / w, 2.0) - 0.25 * w1 * w1 * (1.0 / w + 0.25) + 0.5 * w2;
  float p = max(0.0, g) * phi(d2) / r;
  vec3 pos = vec3(k * uX.y, p * uH, 2.0 * a.y - 1.0);
  vK = k; vQ = p * R2 * sqrt(th); vR = length(pos.xz - vec2(0.0, -1.0)); vC = cnd(d2) - phi(d2) * w1 / (2.0 * r); vZ = vec2(a.y, pos.y);
  gl_Position = uM * vec4(pos, 1.0);
}`;
  const FRAG = `#version 300 es
precision highp float;
in float vK; in float vQ; in float vR; in float vC; in vec2 vZ;
uniform vec4 uL; uniform vec4 uWave; uniform float uDpr; uniform vec3 uInk; uniform vec3 uHot; uniform vec3 uVoid;
out vec4 o;
float line(float d, float w) { return 1.0 - smoothstep(w - 0.5, w + 0.75, d); }
float at(float q, float w) { return line(abs(vC - q) / max(1e-6, fwidth(vC)), w * uDpr); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float z = vZ.x, v = z * uL.x - uL.y, px = max(1e-4, fwidth(z * uL.x)), d = abs(fract(v - 0.5) - 0.5) / px;
  float lamp = 1.9 * pow(1.0 + vR * vR / 0.34, -1.5) + 0.17 * pow(1.0 + vR * vR / 3.2, -1.5);
  float mass = pow(clamp(vQ, 0.0, 1.0), 0.72), room = clamp(0.07 / px, 0.0, 1.0), wave = 0.0;
  for (int i = 0; i < 4; i++) { float s = (z - uWave[i]) / 0.07; wave += uWave[i] < 0.0 ? 0.0 : exp(-s * s) * (1.0 - uWave[i]); }
  float e = (line(d, 0.55 * uDpr) + 0.32 * exp(-d * d / (10.0 * uDpr * uDpr))) * room * mass * (0.16 + lamp) * (1.0 + 2.2 * wave);
  float fan = 0.75 * at(0.5, 0.6) + 0.34 * (at(0.05, 0.5) + at(0.95, 0.5)) + 0.22 * (at(0.25, 0.5) + at(0.75, 0.5));
  e += fan * smoothstep(0.012, 0.05, z) * (0.1 + 0.75 * lamp);
  e += 0.45 * exp(-vR * vR / 0.0025) * mass;
  float far = smoothstep(1.0, 0.84, z), seen = smoothstep(uL.w, uL.w - 0.14, z);
  e *= uL.z * far * seen;
  vec3 c = mix(uInk, uHot, clamp(0.8 * e, 0.0, 1.0)) * e;
  c /= 1.0 + 0.35 * max(c.r, max(c.g, c.b));
  float cover = 0.95 * smoothstep(0.0, 0.2, vQ) * smoothstep(1.0, 0.86, z) * seen;
  vec3 s = pow(clamp(c + (uVoid + 0.05 * uInk * lamp * mass) * cover, 0.0, 1.0), vec3(1.0 / 2.2)) + (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  float a = clamp(max(cover, max(s.r, max(s.g, s.b))), 0.0, 1.0);
  o = vec4(clamp(s, vec3(0.0), vec3(a)), a);
}`;
  const GLOW_V = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }`;
  const GLOW_F = `#version 300 es
precision highp float;
uniform vec4 uT; uniform vec4 uG; uniform vec3 uInk; uniform vec3 uHot;
out vec4 o;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float r = length(gl_FragCoord.xy - uT.xy) / uT.z, q = r * r;
  float e = uT.w * (uG.x * pow(1.0 + q / uG.y, -1.5) + uG.z * exp(-q / uG.w));
  vec3 s = pow(clamp(mix(uInk, uHot, clamp(e, 0.0, 1.0)) * e, 0.0, 1.0), vec3(1.0 / 2.2)) + (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  s = max(s, vec3(0.0));
  o = vec4(s, clamp(max(s.r, max(s.g, s.b)), 0.0, 1.0));
}`;

  let gl = null, main = null, glow = null, vao = null, bare = null, count = 0, colours = null;
  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  function open() {
    gl = cv.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return false;
    main = program(VERT, FRAG);
    glow = program(GLOW_V, GLOW_F);
    if (!main || !glow) { gl = null; return false; }
    const pos = new Float32Array((NX + 1) * (NZ + 1) * 2), idx = new Uint32Array(NX * NZ * 6);
    let n = 0;
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1, z = j / NZ; pos[n++] = u * (0.55 + 0.45 * Math.abs(u)); pos[n++] = z * (0.65 + 0.35 * z); }
    n = 0;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, c = a + NX + 1; idx[n++] = a; idx[n++] = a + 1; idx[n++] = c; idx[n++] = a + 1; idx[n++] = c + 1; idx[n++] = c; }
    count = idx.length;
    bare = gl.createVertexArray();
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    return true;
  }
  function halo(tip, a, b, c, d) {
    gl.useProgram(glow.p);
    gl.bindVertexArray(bare);
    gl.uniform4f(glow.u.uT, tip[0] * dpr, (H - tip[1]) * dpr, Math.min(W, H) * dpr, V.gain * Math.min(1, V.show * 3));
    gl.uniform4f(glow.u.uG, a, b, c, d);
    gl.uniform3fv(glow.u.uInk, colours.ink);
    gl.uniform3fv(glow.u.uHot, colours.hot);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function drawLight() {
    const tip = project(top.k, top.p, 0), u = main.u;
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    halo(tip, 0.012, 0.05, 0, 1);
    gl.useProgram(main.p);
    gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(u.uM, false, M);
    gl.uniform4f(u.uP, S.vol, S.rho, ETA, GAMMA);
    gl.uniform4f(u.uE, S.day / 365, S.move, FROM, STEP);
    gl.uniform1f(u.uH, HIGH / top.p);
    gl.uniform3f(u.uX, SPAN * Math.max(1, S.vol / 0.24), WIDE, NARROW);
    gl.uniform4f(u.uL, RIDGES, V.phase, V.gain, V.show);
    gl.uniform4fv(u.uWave, V.waves);
    gl.uniform1f(u.uDpr, dpr);
    gl.uniform3fv(u.uInk, colours.ink);
    gl.uniform3fv(u.uHot, colours.hot);
    gl.uniform3fv(u.uVoid, colours.dark);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    halo(tip, 0, 1, 0.9, 0.00002);
  }

  let flat = null;
  function drawPlain() {
    flat = flat || cv.getContext("2d");
    if (!flat) return;
    const g = flat, N = 60, K = 96;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    cv.style.color = "var(--white)";
    const pen = getComputedStyle(cv).color;
    cv.style.color = "var(--lx-void)";
    const dark = getComputedStyle(cv).color;
    cv.style.color = "";
    g.lineJoin = "round";
    for (let i = 0; i < N; i++) {
      const z = i / N, sl = slice(timeAt(z)), wide = SPAN * Math.max(1, S.vol / 0.24) * (NARROW + Math.sqrt(timeAt(z))), pts = [], q = [];
      for (let j = 0; j <= K; j++) { const k = (j / K * 2 - 1) * wide, p = at(sl, k).p; pts.push(project(k, p, z)); q.push(Math.min(1, p * ROOT2PI * Math.sqrt(sl.th))); }
      g.beginPath();
      pts.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      g.fillStyle = dark;
      g.globalAlpha = 0.9;
      g.fill();
      g.strokeStyle = pen;
      for (let j = 0; j < K; j += 4) {
        g.globalAlpha = Math.min(1, (0.12 + 0.85 / (1 + 9 * z)) * Math.pow(q[j + 2] || 0, 0.72)) * (1 - z * z * z);
        g.beginPath();
        for (let m = j; m <= j + 4; m++) (m === j ? g.moveTo : g.lineTo).call(g, pts[m][0], pts[m][1]);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }

  function paint() {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return false;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    W = w; H = h;
    camera();
    if (gl) drawLight(); else drawPlain();
    return true;
  }

  const button = document.getElementById("fxStill");
  let held = /(?:^|; )fx_still=1/.test(document.cookie), raf = 0, last = 0, born = 0, shown = true, left = 0, slow = 0, cost = 0;
  let aimX = 0, aimY = 0, leanX = 0, leanY = 0, busy = 0;
  const moving = () => Boolean(gl) && !held && !STILL.matches && !document.hidden && shown;
  const ease = (x) => 1 - (1 - x) ** 3;
  function frame(now) {
    raf = 0;
    if (!moving()) { last = 0; return; }
    raf = requestAnimationFrame(frame);
    const gap = last ? now - last : REST_MS;
    if (gap < REST_MS - 4 && now > busy) return;
    last = now;
    born = born || now;
    const dt = Math.min(0.06, gap / 1000), age = now - born;
    V.show = 1.16 * ease(Math.min(1, age / OPEN_MS));
    if (age > OPEN_MS) V.show = 2;
    V.near = left ? ease(Math.min(1, (now - left) / LEAVE_MS)) : 0;
    V.gain = 1.25 + 0.7 * V.near;
    V.phase = (V.phase + dt * (left ? 3 : 0.32)) % 1;
    leanX += (aimX - leanX) * Math.min(1, dt * 3);
    leanY += (aimY - leanY) * Math.min(1, dt * 3);
    V.yaw = 0.075 * Math.sin(age / 7400) + 0.06 * leanX;
    V.pitch = 0.012 * Math.sin(age / 9100) + 0.03 * leanY;
    for (let i = 0; i < 4; i++) if (V.waves[i] >= 0) { V.waves[i] += dt * 1000 / WAVE_MS; if (V.waves[i] > 1) V.waves[i] = -1; }
    const a = performance.now();
    paint();
    cost += performance.now() - a > 24 || gap > 70 ? 1 : -0.25;
    cost = Math.max(0, cost);
    if (cost > 40) { cost = 0; if (dpr > 1) dpr = 1; else if (++slow > 1) hold(true, false); }
  }
  function rest() { V.show = 2; V.near = 0; V.gain = 1.25; paint(); }
  function go() { if (moving()) { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } } else rest(); }
  function hold(on, keep = true) {
    held = on;
    if (button) { button.setAttribute("aria-pressed", String(on)); button.title = on ? "Play motion" : "Pause motion"; }
    if (keep) document.cookie = "fx_still=" + (on ? "1; Max-Age=31536000" : "0; Max-Age=0") + "; Path=/flows; SameSite=Lax";
    dispatchEvent(new CustomEvent("fx:still", { detail: on }));
    go();
  }
  function wave() {
    const i = V.waves.indexOf(-1);
    if (i < 0 || !moving()) return;
    V.waves[i] = 0;
    busy = performance.now() + WAVE_MS;
  }

  const whole = (v) => Math.trunc(100 * Math.abs(v) + 0.5) + "%", signed = (v) => (v < 0 ? "\u2212" : "+") + whole(v);
  function say() {
    const out = document.getElementById("fxDoorSaid");
    if (!out) return;
    const sl = slice(1), lo = Math.expm1(quantile(sl, 0.95)), hi = Math.expm1(quantile(sl, 0.05)), up = at(sl, 0).up;
    out.textContent = `In this model, a year from now: ${whole(up)} above today's forward, and 90% between ${signed(lo)} and ${signed(hi)}.`;
  }
  function explore() {
    for (const el of document.querySelectorAll("input[data-door]")) {
      const k = el.dataset.door, scale = Number(el.dataset.scale) || 1, tell = document.getElementById(el.id + "V");
      const set = () => { S[k] = Number(el.value) / scale; if (tell) tell.textContent = el.value.replace("-", "\u2212") + (el.dataset.unit || ""); say(); busy = performance.now() + 400; if (!moving()) rest(); };
      el.addEventListener("input", set);
      set();
    }
  }

  const form = document.querySelector(".flows-form"), u = document.getElementById("u"), p = document.getElementById("p");
  if (form && u && p) {
    const send = form.querySelector("[type=submit]");
    let met = form.dataset.kept !== undefined || document.activeElement === p;
    const next = (e) => { if (met || p.value || !u.value.trim()) return; e.preventDefault(); p.focus(); };
    p.addEventListener("focus", () => { met = true; });
    u.addEventListener("focus", () => { met = false; });
    u.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) next(e); });
    send.addEventListener("mousedown", (e) => e.preventDefault());
    send.addEventListener("click", next);
  }

  const start = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    if (PLAIN.some((m) => m.matches)) { cv.hidden = true; if (button) button.hidden = true; return; }
    if (D.plain === undefined) open();
    colours = { ink: ink("--ice"), hot: ink("--white-hot"), dark: ink("--lx-void") };
    if (button) { button.hidden = !gl; button.addEventListener("click", () => hold(!held)); button.setAttribute("aria-pressed", String(held)); }
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; cv.hidden = true; });
    new ResizeObserver(() => { if (!raf) paint(); }).observe(cv);
    if (window.IntersectionObserver) new IntersectionObserver((es) => { shown = es[es.length - 1].isIntersecting; if (shown) go(); }).observe(cv);
    document.addEventListener("visibilitychange", go);
    STILL.addEventListener("change", go);
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { aimX = e.clientX / innerWidth * 2 - 1; aimY = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
    document.addEventListener("input", (e) => { if (e.target.closest("form")) wave(); });
    document.addEventListener("submit", () => { left = performance.now(); busy = left + LEAVE_MS; });
    addEventListener("pageshow", (e) => { if (e.persisted) { left = 0; go(); } });
    explore();
    root.dataset.door = gl ? "light" : "plain";
    cv.fxDoor = Object.freeze({ S, V, at, slice, crest, quantile, project, timeAt, paint, rest, hold, RIDGES, FROM });
    if (held) dispatchEvent(new CustomEvent("fx:still", { detail: true }));
    go();
  };
  void body;
  start();
})();
