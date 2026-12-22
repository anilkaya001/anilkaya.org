(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || UI.fieldPaint) return;

  const TAU = Math.PI * 2;
  const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render/i;
  const exact = (v) => (Number.isInteger(v) ? v + ".0" : String(v));
  const HALO_GAIN = 0.8, HALO_FALL = 3, HALO_REACH = 3.1, HALO_PAD = 18, HEART = 0.82, RING_FILL = 0.22, RIM = 1.25;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const reachOf = (R, g) => R + (R * HALO_REACH + HALO_PAD) * Math.pow(g, 0.7);
  const haloAt = (u) => Math.pow(1 - clamp(u, 0, 1), HALO_FALL);
  const hollowOf = (ring, R) => ring * smooth(2.1, 3.6, R);
  const orbAt = (u, R, g, a, hollow) => {
    const q = Math.sqrt(g), solid = smooth(2.2, 5.5, R), body = 1 + (0.44 + 0.5 * q + (0.2 * q - 0.18 - 0.36 * q) * u * u - 1) * solid;
    return { a: a * body * (1 - hollow * (1 - RING_FILL)), heart: HEART * Math.pow(g, 0.7) * a * (1 - hollow) * (1 - smooth(0, 0.82, u)) * (0.45 + 0.55 * solid) };
  };
  const rimOf = (R, g, hollow) => smooth(2.2, 5.5, R) * (0.5 + 0.4 * Math.sqrt(g)) * (1 - hollow) + hollow * 0.95;
  const byte = (v) => Math.round(clamp(v, 0, 1) * 255);
  const css = (r, g, b, a) => "rgba(" + byte(r) + "," + byte(g) + "," + byte(b) + "," + (a === undefined ? 1 : a) + ")";

  function sprite(size, stops) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const x = c.getContext("2d"), g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [at, style] of stops) g.addColorStop(at, style);
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return c;
  }

  function painter2d(canvas) {
    const x = canvas.getContext("2d", { alpha: true });
    if (!x) return null;
    const halos = new Map(), STOPS = 14;
    const haloFor = (r, g, b) => {
      const R = byte(r) >> 3, G = byte(g) >> 3, B = byte(b) >> 3, key = R << 10 | G << 5 | B;
      let s = halos.get(key);
      if (!s) {
        if (halos.size > 400) halos.clear();
        const f = (v) => (v * 8 + 4) / 255;
        s = sprite(64, Array.from({ length: STOPS + 1 }, (_, k) => [k / STOPS, css(f(R), f(G), f(B), haloAt(k / STOPS))]));
        halos.set(key, s);
      }
      return s;
    };
    const lines = (l, v) => {
      if (!l || !l.n || !(l.gain > 0.01)) return;
      const buckets = new Map();
      const far = (l.fade || 0) * v.s * v.s;
      for (let k = 0; k < l.n; k++) { const q = k * 4, dx = l.seg[q + 2] - l.seg[q], dy = l.seg[q + 3] - l.seg[q + 1], a = Math.round(l.a[k] * l.gain / (1 + far * (dx * dx + dy * dy)) * 24); if (a <= 0) continue; const own = buckets.get(a); if (own) own.push(k); else buckets.set(a, [k]); }
      x.lineWidth = l.w;
      for (const [a, own] of buckets) {
        x.strokeStyle = css(l.rgb[0], l.rgb[1], l.rgb[2], a / 24);
        x.beginPath();
        for (const k of own) { const q = k * 4; x.moveTo(v.toX(l.seg[q]), v.toY(l.seg[q + 1])); x.lineTo(v.toX(l.seg[q + 2]), v.toY(l.seg[q + 3])); }
        x.stroke();
      }
    };
    const discs = (own, v, glow) => {
      for (const d of own) {
        if (Boolean(d.glow) !== glow) continue;
        const X = v.toX(d.x), Y = v.toY(d.y);
        if (X + d.r < 0 || Y + d.r < 0 || X - d.r > v.W || Y - d.r > v.H || !(d.a > 0)) continue;
        if (glow) { x.globalAlpha = d.a; x.drawImage(haloFor(d.rgb[0], d.rgb[1], d.rgb[2]), X - d.r, Y - d.r, d.r * 2, d.r * 2); continue; }
        x.globalAlpha = 1;
        x.beginPath();
        x.arc(X, Y, Math.max(0.1, d.r - d.w / 2), 0, TAU);
        x.lineWidth = d.w;
        x.strokeStyle = css(d.rgb[0], d.rgb[1], d.rgb[2], d.a);
        x.stroke();
      }
      x.globalAlpha = 1;
    };
    return {
      kind: "2d",
      paint(sc) {
        const v = sc.view, { spot, rgb, glow, alpha, rad, ring, halo, n, min } = sc;
        x.setTransform(sc.dpr, 0, 0, sc.dpr, 0, 0);
        x.globalCompositeOperation = "source-over";
        x.globalAlpha = 1;
        x.clearRect(0, 0, v.W, v.H);
        if (sc.nebula && sc.nebula.a > 0) {
          const b = sc.nebula;
          x.globalCompositeOperation = "lighter";
          x.globalAlpha = b.a;
          x.imageSmoothingEnabled = true;
          x.drawImage(b.canvas, v.toX(b.x0), v.toY(b.y0), (b.x1 - b.x0) * v.s, (b.y1 - b.y0) * v.s);
          x.globalAlpha = 1;
          x.globalCompositeOperation = "source-over";
        }
        for (const l of sc.links) lines(l, v);
        x.globalCompositeOperation = "lighter";
        discs(sc.discs, v, true);
        for (let i = 0; i < n; i++) {
          const g = glow[i] * alpha[i];
          if (g < 0.02) continue;
          const X = v.toX(spot.x[i]), Y = v.toY(spot.y[i]), R = Math.max(min, rad[i] * v.k), H = reachOf(R, g);
          if (X + H < 0 || Y + H < 0 || X - H > v.W || Y - H > v.H) continue;
          x.globalAlpha = HALO_GAIN * g * halo[i];
          x.drawImage(haloFor(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]), X - H, Y - H, H * 2, H * 2);
        }
        x.globalCompositeOperation = "source-over";
        x.globalAlpha = 1;
        lines(sc.ties, v);
        for (let i = 0; i < n; i++) {
          const X = v.toX(spot.x[i]), Y = v.toY(spot.y[i]), R = Math.max(min, rad[i] * v.k), a = alpha[i];
          if (a <= 0 || X + R < 0 || Y + R < 0 || X - R > v.W || Y - R > v.H) continue;
          const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2], e = glow[i], hollow = hollowOf(ring[i], R), rim = rimOf(R, e, hollow);
          const tint = (u) => { const o = orbAt(u, R, e, a, hollow), A = o.a * (1 - o.heart) + o.heart, k = A > 0 ? o.heart / A : 0; return css(r + (1 - r) * k, g + (1 - g) * k, b + (1 - b) * k, A); };
          x.beginPath();
          x.arc(X, Y, R, 0, TAU);
          if (R < 2.4 && e < 0.12) x.fillStyle = tint(0.5);
          else {
            const grad = x.createRadialGradient(X, Y, 0, X, Y, R);
            for (const u of R < 4 ? [0, 0.4, 0.8, 1] : [0, 0.2, 0.4, 0.6, 0.8, 1]) grad.addColorStop(u, tint(u));
            x.fillStyle = grad;
          }
          x.fill();
          if (rim > 0.02) {
            x.beginPath();
            x.arc(X, Y, Math.max(0.1, R - RIM / 2), 0, TAU);
            x.lineWidth = RIM;
            x.strokeStyle = css(r, g, b, a * rim);
            x.stroke();
          }
        }
        discs(sc.discs, v, false);
      },
      read(px, py, dpr) { return Array.from(x.getImageData(Math.round(px * dpr), Math.round(py * dpr), 1, 1).data); },
      free() { halos.clear(); },
    };
  }

  const HEAD = "#version 300 es\nprecision highp float;\nprecision highp int;\n";
  const PLANE = "uniform vec4 uV;uniform vec4 uC;vec2 seat(vec2 p){return (p-uC.xy)*uV.x+uV.yz;}vec4 clip(vec2 s){return vec4(s.x/uC.z*2.-1.,1.-s.y/uC.w*2.,0.,1.);}\n";
  const LIGHT_VS = HEAD + PLANE + `
layout(location=0) in vec2 aQ;layout(location=1) in vec2 aP;layout(location=2) in vec4 aC;layout(location=3) in vec4 aK;
uniform float uMin;uniform int uHalo;
out vec2 vD;flat out vec4 fC;flat out vec4 fK;flat out float fH;
void main(){
  float R=max(uMin,aK.x*uV.w),g=aK.y,E=R+1.5;
  if(uHalo==1){g*=aC.a;E=R+(R*${exact(HALO_REACH)}+${exact(HALO_PAD)})*pow(max(g,0.),.7);}
  if(uHalo==1&&g<.02)E=0.;
  vec2 s=seat(aP)+aQ*E;
  vD=aQ*E;fC=aC;fK=vec4(R,g,aK.z,E);fH=aK.w;
  gl_Position=clip(s);
}`;
  const LIGHT_FS = HEAD + `
uniform int uHalo;in vec2 vD;flat in vec4 fC;flat in vec4 fK;flat in float fH;out vec4 oC;
void main(){
  float d=length(vD),R=fK.x;
  if(uHalo==1){float u=clamp(d/max(fK.w,.001),0.,1.),i=${exact(HALO_GAIN)}*fK.y*fH*pow(1.-u,${exact(HALO_FALL)});oC=vec4(fC.rgb*i,i);return;}
  float hollow=fK.z*smoothstep(2.1,3.6,R),cut=clamp(R-d+.5,0.,1.),edge=cut*clamp(d-(R-${exact(RIM)})+.5,0.,1.);
  float g=clamp(fK.y,0.,1.),q=sqrt(g),u=clamp(d/max(R,.001),0.,1.),solid=smoothstep(2.2,5.5,R);
  float body=1.+(.44+.5*q+(.2*q-.18-.36*q)*u*u-1.)*solid,A=fC.a*body*(1.-hollow*(1.-${exact(RING_FILL)}));
  float h=${exact(HEART)}*pow(g,.7)*fC.a*(1.-hollow)*(1.-smoothstep(0.,.82,u))*(.45+.55*solid);
  vec4 orb=vec4(fC.rgb*A*(1.-h)+vec3(h),A*(1.-h)+h)*cut;
  float line=edge*fC.a*(solid*(.5+.4*q)*(1.-hollow)+hollow*.95);
  oC=vec4(fC.rgb*line,line)+orb*(1.-line);
}`;
  const DISC_VS = HEAD + PLANE + `
layout(location=0) in vec2 aQ;layout(location=1) in vec2 aP;layout(location=2) in vec4 aC;layout(location=3) in vec2 aK;
out vec2 vD;flat out vec4 fC;flat out vec2 fK;
void main(){float E=aK.x+1.5;vD=aQ*E;fC=aC;fK=aK;gl_Position=clip(seat(aP)+aQ*E);}`;
  const DISC_FS = HEAD + `
in vec2 vD;flat in vec4 fC;flat in vec2 fK;out vec4 oC;
void main(){
  float d=length(vD);
  if(fK.y<=0.){float i=fC.a*pow(1.-clamp(d/max(fK.x,.001),0.,1.),${exact(HALO_FALL)});oC=vec4(fC.rgb*i,i);return;}
  float a=fC.a*clamp(fK.x-d+.5,0.,1.)*clamp(d-(fK.x-fK.y)+.5,0.,1.);
  oC=vec4(fC.rgb*a,a);
}`;
  const LINE_VS = HEAD + PLANE + `
layout(location=0) in vec2 aQ;layout(location=1) in vec4 aS;layout(location=2) in float aA;
uniform float uW;uniform float uFade;out float vN;flat out float fA;
void main(){
  vec2 a=seat(aS.xy),b=seat(aS.zw),t=b-a;float l=max(length(t),.001);t/=l;vec2 n=vec2(-t.y,t.x);
  float w=uW*.5+1.;vec2 s=mix(a,b,aQ.x*.5+.5)+n*aQ.y*w;vN=aQ.y*w;fA=aA/(1.+uFade*dot(b-a,b-a));gl_Position=clip(s);
}`;
  const LINE_FS = HEAD + "uniform vec4 uRGB;uniform float uW;in float vN;flat in float fA;out vec4 oC;void main(){float a=fA*uRGB.a*clamp(uW*.5-abs(vN)+.5,0.,1.);oC=vec4(uRGB.rgb*a,a);}";
  const CLOUD_VS = HEAD + PLANE + "layout(location=0) in vec2 aQ;uniform vec4 uB;out vec2 vT;void main(){vec2 u=aQ*.5+.5;vT=u;gl_Position=clip(seat(mix(uB.xy,uB.zw,u)));}";
  const CLOUD_FS = HEAD + "uniform sampler2D uT;uniform float uA;in vec2 vT;out vec4 oC;void main(){oC=texture(uT,vT)*uA;}";

  function painterGl(canvas, accept, onLost) {
    let gl = null;
    try { gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: accept, powerPreference: "default", failIfMajorPerformanceCaveat: !accept }); } catch (_) { return null; }
    if (!gl) return null;
    const about = gl.getExtension("WEBGL_debug_renderer_info");
    if (!accept && about && SOFTWARE.test(String(gl.getParameter(about.UNMASKED_RENDERER_WEBGL)))) { const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); return null; }
    const build = (vs, fs, names) => {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      return { p, u: Object.fromEntries(names.map((k) => [k, gl.getUniformLocation(p, k)])) };
    };
    const light = build(LIGHT_VS, LIGHT_FS, ["uV", "uC", "uMin", "uHalo"]), disc = build(DISC_VS, DISC_FS, ["uV", "uC"]), line = build(LINE_VS, LINE_FS, ["uV", "uC", "uW", "uFade", "uRGB"]), cloud = build(CLOUD_VS, CLOUD_FS, ["uV", "uC", "uB", "uT", "uA"]);
    if (!light || !disc || !line || !cloud) return null;
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const mesh = (parts) => {
      const vao = gl.createVertexArray(), buffers = [];
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const sizes of parts) {
        const b = gl.createBuffer(), stride = sizes.reduce((a, [, s]) => a + s, 0) * 4;
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        let at = 0;
        for (const [loc, s] of sizes) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, s, gl.FLOAT, false, stride, at); gl.vertexAttribDivisor(loc, 1); at += s * 4; }
        buffers.push({ b, room: 0 });
      }
      gl.bindVertexArray(null);
      return { vao, buffers };
    };
    const lights = mesh([[[1, 2]], [[2, 4], [3, 4]]]), rings = mesh([[[1, 2], [2, 4], [3, 2]]]), restLines = [0, 1, 2].map(() => mesh([[[1, 4], [2, 1]]])), tieLines = mesh([[[1, 4], [2, 1]]]), blank = mesh([]);
    const load = (slot, data, hint) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, slot.b);
      if (data.length > slot.room) { gl.bufferData(gl.ARRAY_BUFFER, data, hint); slot.room = data.length; } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    };
    const tex = gl.createTexture(), seen = { place: null, look: null, l0: null, l1: null, l2: null, ties: null, cloud: null, fresh: null };
    let looks = new Float32Array(0), dead = false;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!dead) { dead = true; onLost(); } }, { once: true });
    const wire = (l) => { const d = new Float32Array(l.n * 5); for (let k = 0; k < l.n; k++) { d.set(l.seg.subarray(k * 4, k * 4 + 4), k * 5); d[k * 5 + 4] = l.a[k]; } return d; };
    const pose = (prog, v) => { gl.useProgram(prog.p); gl.uniform4f(prog.u.uV, v.s, v.ox, v.oy, v.k); gl.uniform4f(prog.u.uC, v.x, v.y, v.W, v.H); };
    const strokes = (l, slot, name, v) => {
      if (!l || !l.n || !(l.gain > 0.01)) return;
      if (seen[name] !== l.seg) { load(slot.buffers[0], wire(l), gl.DYNAMIC_DRAW); seen[name] = l.seg; }
      pose(line, v);
      gl.uniform1f(line.u.uW, l.w);
      gl.uniform1f(line.u.uFade, l.fade || 0);
      gl.uniform4f(line.u.uRGB, l.rgb[0], l.rgb[1], l.rgb[2], l.gain);
      gl.bindVertexArray(slot.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.n);
    };
    const round = (own, v) => {
      if (!own.length) return;
      const d = new Float32Array(own.length * 8);
      own.forEach((o, k) => d.set([o.x, o.y, o.rgb[0], o.rgb[1], o.rgb[2], o.a, o.r, o.glow ? 0 : o.w], k * 8));
      load(rings.buffers[0], d, gl.DYNAMIC_DRAW);
      pose(disc, v);
      gl.bindVertexArray(rings.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, own.length);
    };
    const add = () => gl.blendFunc(gl.ONE, gl.ONE), over = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return {
      kind: "gl",
      paint(sc) {
        if (dead) return;
        const v = sc.view, n = sc.n;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        if (seen.place !== sc.spot) { const d = new Float32Array(n * 2); for (let i = 0; i < n; i++) { d[i * 2] = sc.spot.x[i]; d[i * 2 + 1] = sc.spot.y[i]; } load(lights.buffers[0], d, gl.STATIC_DRAW); seen.place = sc.spot; }
        if (seen.look !== sc.look) {
          if (looks.length !== n * 8) looks = new Float32Array(n * 8);
          for (let i = 0; i < n; i++) { const q = i * 8; looks[q] = sc.rgb[i * 3]; looks[q + 1] = sc.rgb[i * 3 + 1]; looks[q + 2] = sc.rgb[i * 3 + 2]; looks[q + 3] = sc.alpha[i]; looks[q + 4] = sc.rad[i]; looks[q + 5] = sc.glow[i]; looks[q + 6] = sc.ring[i]; looks[q + 7] = sc.halo[i]; }
          load(lights.buffers[1], looks, gl.DYNAMIC_DRAW);
          seen.look = sc.look;
        }
        if (sc.nebula && sc.nebula.a > 0) {
          const b = sc.nebula;
          add();
          pose(cloud, v);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          if (seen.cloud !== b.canvas || b.fresh !== seen.fresh) {
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b.canvas);
            for (const [k, w] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
            seen.cloud = b.canvas;
            seen.fresh = b.fresh;
          }
          gl.uniform1i(cloud.u.uT, 0);
          gl.uniform1f(cloud.u.uA, b.a);
          gl.uniform4f(cloud.u.uB, b.x0, b.y0, b.x1, b.y1);
          gl.bindVertexArray(blank.vao);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        over();
        sc.links.forEach((l, k) => strokes(l, restLines[k], "l" + k, v));
        add();
        round(sc.discs.filter((d) => d.glow && d.a > 0), v);
        pose(light, v);
        gl.uniform1f(light.u.uMin, sc.min);
        gl.uniform1i(light.u.uHalo, 1);
        gl.bindVertexArray(lights.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
        over();
        strokes(sc.ties, tieLines, "ties", v);
        pose(light, v);
        gl.uniform1f(light.u.uMin, sc.min);
        gl.uniform1i(light.u.uHalo, 0);
        gl.bindVertexArray(lights.vao);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
        round(sc.discs.filter((d) => !d.glow && d.a > 0), v);
        gl.bindVertexArray(null);
      },
      read(px, py, dpr) { const out = new Uint8Array(4); gl.readPixels(Math.round(px * dpr), canvas.height - 1 - Math.round(py * dpr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); return Array.from(out); },
      free() { dead = true; const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); },
    };
  }

  function cloudOf(spot, weight, rgb, cols, rows, sigma) {
    const pad = 1.18, x0 = -spot.A * pad, y0 = -spot.B * pad, w = 2 * spot.A * pad / cols, h = 2 * spot.B * pad / rows, field = new Float32Array(cols * rows), k = 1 / (2 * sigma * sigma), span = sigma * 3;
    let max = 0;
    for (let i = 0; i < weight.length; i++) {
      if (!(weight[i] > 0)) continue;
      const cx = (spot.x[i] - x0) / w, cy = (spot.y[i] - y0) / h, rx = Math.ceil(span / w), ry = Math.ceil(span / h);
      for (let q = Math.max(0, Math.floor(cy - ry)); q < Math.min(rows, cy + ry); q++) for (let p = Math.max(0, Math.floor(cx - rx)); p < Math.min(cols, cx + rx); p++) {
        const dx = (p + 0.5 - cx) * w, dy = (q + 0.5 - cy) * h;
        field[q * cols + p] += weight[i] * Math.exp(-(dx * dx + dy * dy) * k);
      }
    }
    for (let i = 0; i < field.length; i++) if (field[i] > max) max = field[i];
    const c = document.createElement("canvas");
    c.width = cols;
    c.height = rows;
    const x = c.getContext("2d"), img = x.createImageData(cols, rows);
    for (let i = 0; i < field.length; i++) {
      const t = max > 0 ? Math.sqrt(field[i] / max) : 0;
      img.data[i * 4] = byte(rgb[0]);
      img.data[i * 4 + 1] = byte(rgb[1]);
      img.data[i * 4 + 2] = byte(rgb[2]);
      img.data[i * 4 + 3] = Math.round(t * t * (3 - 2 * t) * 255);
    }
    x.putImageData(img, 0, 0);
    return { canvas: c, x0, y0, x1: x0 + w * cols, y1: y0 + h * rows };
  }

  function make(host, want, onLost) {
    const fresh = () => { const c = document.createElement("canvas"); c.className = "fld-c"; c.setAttribute("aria-hidden", "true"); return c; };
    let canvas = fresh(), p = want === "2d" ? null : painterGl(canvas, want === "gl", () => { canvas.remove(); onLost(); });
    if (!p) { canvas = fresh(); p = painter2d(canvas); }
    if (!p) return null;
    host.prepend(canvas);
    return { ...p, canvas, drop() { p.free(); canvas.remove(); } };
  }

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { fieldPaint: Object.freeze({ make, cloudOf, reachOf, haloAt, hollowOf, orbAt, rimOf, HALO_GAIN, RIM }) }));
})();
