(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.light) return;

  const TONES = Object.freeze(["white", "up", "down", "ice", "amber", "flat"]);
  const INKS = Object.freeze({ white: ["--white", "--label-1"], up: ["--up"], down: ["--down"], ice: ["--ice", "--accent-ink"], amber: ["--warn"], flat: ["--label-3"] });
  const HOTS = Object.freeze({ white: "--white-hot", up: "--up-hot", down: "--down-hot", ice: "--ice-hot", amber: "--amber-hot", flat: "--label-2" });
  const TONE = Object.freeze(Object.fromEntries(TONES.map((t, i) => [t, i])));
  const STRIDE = 8, LAMP = 15, REACH = 4.4, CELL = 3, MAX_PX = 5.2e6, SHUTTER = 0.022;

  const toLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const ease = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * t * (t * (6 * t - 15) + 10); };

  let probe = null;
  function inkOf(names, over) {
    if (!probe) { const c = document.createElement("canvas"); c.width = c.height = 1; probe = c.getContext("2d", { willReadFrequently: true }); }
    const held = getComputedStyle(document.body);
    const css = [].concat(names).map((n) => held.getPropertyValue(n).trim()).find(Boolean) || over;
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data, a = d[3] / 255 || 1;
    return [d[0], d[1], d[2]].map((v) => toLinear(v) * a);
  }

  const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\n";
  const VERT = HEAD + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aL;
layout(location=2) in vec4 bP; layout(location=3) in vec4 bL;
layout(location=4) in vec4 cT;
uniform vec4 uS; uniform vec4 uT; uniform vec3 uInk[6]; uniform vec3 uHot[6];
out vec2 vD; flat out vec4 vG; flat out vec3 vC;
float ease(float x) { x = clamp(x, 0.0, 1.0); return x * x * x * (x * (6.0 * x - 15.0) + 10.0); }
vec4 at(float p) {
  vec2 d = (bP.xy + bP.zw - aP.xy - aP.zw) * 0.5, n = vec2(-d.y, d.x) * cT.z * sin(3.14159265 * p);
  return mix(aP, bP, p) + vec4(n, n);
}
void main() {
  float p = ease((uT.x - cT.x) / cT.y), q = ease((uT.x - uT.y - cT.x) / cT.y);
  vec4 P = at(p), L = mix(aL, bL, p);
  vec2 a = P.xy, b = P.zw;
  float len = distance(a, b), hw = max(L.x, uS.z), power = L.x / hw;
  if (len < 6.0 && uT.y > 0.0) {
    vec2 v = a - at(q).xy; float s = length(v), full = len + 2.0 * hw;
    if (s > 0.6) { a -= v; power *= full / (full + s); len = distance(a, b); }
  }
  vec2 u = len > 1e-3 ? (b - a) / len : vec2(1.0, 0.0), w = vec2(-u.y, u.x);
  int c = int(cT.w + 0.5), ta = c & 7, tb = (c >> 3) & 7;
  float heat = mix(float((c >> 6) & 63), float((c >> 12) & 63), p) / 63.0;
  vec3 ink = mix(uInk[ta], uInk[tb], p), hot = mix(uHot[ta], uHot[tb], p);
  float halo = uT.z, reach = halo > 0.5 ? uS.w : hw + 7.0;
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float along = (k.x + 1.0) * 0.5 * len + k.x * reach, across = k.y * reach;
  vD = vec2(along, across);
  float e = halo > 0.5 ? L.z * power : L.y * power;
  vG = vec4(len, hw, e, L.z * power);
  vC = halo > 0.5 ? ink : mix(ink, hot, heat);
  vec2 pos = a + u * along + w * across;
  if (e + L.z < 1e-4) pos = vec2(-1e4);
  gl_Position = vec4(pos / uS.xy * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
  const LAW = `
float lamp(float along, float across, float len, float h) {
  float a2 = 1.0 + across * across / (h * h), s1 = along / h, s0 = (along - len) / h;
  return (s1 / sqrt(a2 + s1 * s1) - s0 / sqrt(a2 + s0 * s0)) / a2;
}`;
  const CORE = HEAD + `
in vec2 vD; flat in vec4 vG; flat in vec3 vC; uniform vec4 uS; out vec4 o;` + LAW + `
void main() {
  float len = vG.x, hw = vG.y, aa = uS.z, d = abs(vD.y);
  float butt = clamp((hw + aa - d) / (2.0 * aa), 0.0, 1.0) * clamp((vD.x + aa) / (2.0 * aa), 0.0, 1.0) * clamp((len - vD.x + aa) / (2.0 * aa), 0.0, 1.0);
  float far = length(vec2(max(max(-vD.x, vD.x - len), 0.0), vD.y)), disc = clamp((hw + aa - far) / (2.0 * aa), 0.0, 1.0);
  float body = mix(disc, butt, smoothstep(0.0, 0.03, len / hw));
  float ext = max(0.0, hw - 0.5 * len), near = 0.06 * lamp(vD.x + ext, vD.y, len + 2.0 * ext, 2.2 + hw) * smoothstep(hw + 7.0, hw + 3.0, far);
  o = vec4(1.0 - exp(-(vC * vG.z * body + vC * vG.w * near)), 1.0);
}`;
  const HALO = HEAD + `
in vec2 vD; flat in vec4 vG; flat in vec3 vC; uniform vec4 uS; out vec4 o;` + LAW + `
void main() {
  float hw = vG.y, ext = max(0.0, hw - 0.5 * vG.x), r = length(vec2(max(max(-vD.x, vD.x - vG.x), 0.0), vD.y));
  float e = vG.z * hw * lamp(vD.x + ext, vD.y, vG.x + 2.0 * ext, ${LAMP}.0) * smoothstep(uS.w, uS.w * 0.55, r);
  o = vec4(vC * e * 0.05, 1.0);
}`;
  const FULL = HEAD + `
out vec2 vU;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const MIX = HEAD + `
in vec2 vU; uniform sampler2D uCore; uniform sampler2D uGlow; uniform vec3 uVoid; uniform vec4 uRoom; out vec4 o;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 glow(vec2 u) {
  vec2 s = vec2(textureSize(uGlow, 0)), x = u * s - 0.5, f = fract(x), i = floor(x) + 0.5;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = (i - 1.0 + w1 / g0) / s, h1 = (i + 1.0 + w3 / g1) / s;
  return (texture(uGlow, h0).rgb * g0.x + texture(uGlow, vec2(h1.x, h0.y)).rgb * g1.x) * g0.y + (texture(uGlow, vec2(h0.x, h1.y)).rgb * g0.x + texture(uGlow, h1).rgb * g1.x) * g1.y;
}
void main() {
  vec2 d = (vU - uRoom.xy) * vec2(uRoom.z, 1.0);
  vec3 wall = uVoid * (0.55 + 1.5 * pow(1.0 + dot(d, d) / 0.32, -1.5) * uRoom.w);
  vec3 c = 1.0 - (1.0 - texture(uCore, vU).rgb) * exp(-glow(vU) - wall);
  c = mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  o = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

  function program(gl, v, f) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const x = gl.createShader(type);
      gl.shaderSource(x, src);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x) || "shader");
      gl.attachShader(p, x);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || "link");
    const at = (n) => gl.getUniformLocation(p, n);
    return { p, s: at("uS"), t: at("uT"), ink: at("uInk"), hot: at("uHot"), core: at("uCore"), glow: at("uGlow"), dark: at("uVoid"), room: at("uRoom") };
  }

  function light(canvas, o = {}) {
    const N = Math.max(8, o.n | 0), A = new Float32Array(N * STRIDE), B = new Float32Array(N * STRIDE), C = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) C[i * 4 + 1] = 1;
    let gl = null, R = null, W = 0, H = 0, scale = 1, dirty = true, ink = [], hot = [], dark = [0, 0, 0], ended = false, drawn = 0;
    const room = [0.5, 0.45, 1];

    function inks() {
      ink = TONES.map((t) => inkOf(INKS[t]));
      hot = TONES.map((t, i) => { const h = getComputedStyle(document.body).getPropertyValue(HOTS[t]).trim(); return h ? inkOf(HOTS[t]) : ink[i].map((v) => v + (1 - v) * 0.6); });
      dark = inkOf(["--lx-void", "--ground-base"]);
    }

    function boot() {
      gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: !!o.keep, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !o.accept });
      if (!gl) return false;
      try {
        const core = program(gl, VERT, CORE), halo = program(gl, VERT, HALO), mix = program(gl, FULL, MIX);
        const deep = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
        const vao = gl.createVertexArray(), bufs = [A, B, C].map(() => gl.createBuffer());
        gl.bindVertexArray(vao);
        [[0, 0, STRIDE, 0], [1, 0, STRIDE, 4], [2, 1, STRIDE, 0], [3, 1, STRIDE, 4], [4, 2, 4, 0]].forEach(([loc, b, stride, off]) => {
          gl.bindBuffer(gl.ARRAY_BUFFER, bufs[b]);
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride * 4, off * 4);
          gl.vertexAttribDivisor(loc, 1);
        });
        gl.bindVertexArray(null);
        R = { core, halo, mix, deep, vao, bare: gl.createVertexArray(), bufs, a: null, b: null };
      } catch (e) {
        R = null;
        gl = null;
        if (o.fault) o.fault(String(e && e.message));
        return false;
      }
      return true;
    }

    function target(w, h, format) {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb, w, h, ok };
    }
    const drop = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); } };

    function resize(w, h, dpr) {
      W = Math.max(1, w); H = Math.max(1, h);
      scale = Math.min(dpr || 1, 3, Math.sqrt(MAX_PX / (W * H)));
      const cw = Math.max(1, Math.round(W * scale)), ch = Math.max(1, Math.round(H * scale));
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      inks();
      if (!R) return;
      drop(R.a); drop(R.b);
      R.a = target(cw, ch, gl.SRGB8_ALPHA8);
      const gw = Math.max(4, Math.ceil(W / CELL)), gh = Math.max(4, Math.ceil(H / CELL));
      R.b = R.deep ? target(gw, gh, gl.RGBA16F) : null;
      if (!R.b || !R.b.ok) { drop(R.b); R.b = target(gw, gh, gl.SRGB8_ALPHA8); }
    }

    const at = (i, t, out) => {
      const c = i * 4, p = ease((t - C[c]) / C[c + 1]), j = i * STRIDE;
      const dx = (B[j] + B[j + 2] - A[j] - A[j + 2]) * 0.5, dy = (B[j + 1] + B[j + 3] - A[j + 1] - A[j + 3]) * 0.5, k = C[c + 2] * Math.sin(Math.PI * p);
      for (let f = 0; f < 7; f++) out[f] = A[j + f] + (B[j + f] - A[j + f]) * p;
      out[0] -= dy * k; out[2] -= dy * k; out[1] += dx * k; out[3] += dx * k;
      out[7] = p < 0.5 ? A[j + 7] : B[j + 7];
      return out;
    };

    const packed = (a, b, ha, hb) => a + 8 * b + 64 * Math.round(63 * Math.max(0, Math.min(1, ha))) + 4096 * Math.round(63 * Math.max(0, Math.min(1, hb)));
    function put(i, from, to, delay, dur, curl, heatA, heatB) {
      A.set(from, i * STRIDE);
      B.set(to, i * STRIDE);
      C[i * 4] = delay; C[i * 4 + 1] = Math.max(0.001, dur); C[i * 4 + 2] = curl || 0;
      C[i * 4 + 3] = packed(from[7] | 0, to[7] | 0, heatA, heatB);
      dirty = true;
    }
    function rest(from) {
      for (let i = from * STRIDE; i < N * STRIDE; i++) A[i] = B[i] = 0;
      dirty = true;
    }

    function pass(prog, fb, w, h, t, shutter, halo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog.p);
      gl.uniform4f(prog.s, W, H, 0.5 / scale, LAMP * REACH);
      gl.uniform4f(prog.t, t, shutter, halo ? 1 : 0, 0);
      gl.uniform3fv(prog.ink, ink.flat());
      gl.uniform3fv(prog.hot, hot.flat());
      gl.bindVertexArray(R.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
    }

    function draw(t, moving) {
      if (!R || ended || gl.isContextLost()) return false;
      if (dirty) {
        [A, B, C].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, R.bufs[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); });
        dirty = false;
      }
      const shutter = moving ? SHUTTER : 0;
      gl.enable(gl.BLEND);
      if (R.b.ok && R.deep) gl.blendFunc(gl.ONE, gl.ONE); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      pass(R.halo, R.b.fb, R.b.w, R.b.h, t, shutter, true);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      pass(R.core, R.a.fb, R.a.w, R.a.h, t, shutter, false);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(R.mix.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, R.a.tex); gl.uniform1i(R.mix.core, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, R.b.tex); gl.uniform1i(R.mix.glow, 1);
      gl.uniform3f(R.mix.dark, dark[0], dark[1], dark[2]);
      gl.uniform4f(R.mix.room, room[0], room[1], W / H, room[2]);
      gl.bindVertexArray(R.bare);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      drawn += 1;
      return true;
    }

    function plain(t) {
      const g = canvas.getContext("2d");
      if (!g) return false;
      const css = (c, a) => "rgba(" + c.map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))).join(",") + "," + Math.max(0, Math.min(1, a)).toFixed(3) + ")";
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.globalCompositeOperation = "source-over";
      g.fillStyle = css(dark, 1);
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      const x = new Float32Array(STRIDE);
      for (let i = 0; i < N; i++) {
        at(i, t, x);
        if (x[5] + x[6] < 1e-3) continue;
        const tone = x[7] | 0, dot = Math.hypot(x[2] - x[0], x[3] - x[1]) < 0.5;
        g.lineCap = dot ? "round" : "butt";
        for (const [m, a, hotter] of [[7, 0.05 * x[6], 0], [3, 0.13 * x[6], 0], [1, x[5], 1]]) {
          g.strokeStyle = css((hotter && x[5] > 0.8 ? hot : ink)[tone], a);
          g.lineWidth = 2 * x[4] * m;
          g.beginPath(); g.moveTo(x[0], x[1]); g.lineTo(x[2] + (dot ? 0.01 : 0), x[3]); g.stroke();
        }
      }
      g.globalCompositeOperation = "source-over";
      drawn += 1;
      return true;
    }

    const live = boot();
    const lost = (e) => { e.preventDefault(); R = null; if (o.lost) o.lost(); };
    if (live) canvas.addEventListener("webglcontextlost", lost);

    return Object.freeze({
      n: N, live, room, resize, put, rest, inks,
      at: (i, t) => at(i, t, new Float32Array(STRIDE)),
      draw: (t, moving) => (live ? draw(t, moving) : plain(t)),
      frames: () => drawn,
      deep: () => !!(R && R.deep),
      end() { if (ended) return; ended = true; canvas.removeEventListener("webglcontextlost", lost); if (gl) { const x = gl.getExtension("WEBGL_lose_context"); if (x) x.loseContext(); } R = null; },
    });
  }

  light.TONE = TONE;
  light.STRIDE = STRIDE;
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { light: Object.freeze(light) }));
})();
