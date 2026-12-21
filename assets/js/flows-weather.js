(() => {
  "use strict";
  const body = document.body, root = document.documentElement;
  if (!body || body.dataset.lux !== "1") return;
  const sky = document.getElementById("lxSky"), btn = document.getElementById("lxWx"), line = document.getElementById("lxLine");
  const STILL = matchMedia("(prefers-reduced-motion: reduce)");
  const PLAIN = ["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"].map((q) => matchMedia(q));
  const FRAME_MS = 80, EASE_MS = 2600, COST_MS = 9, SCALE = 0.5, MAX_PIXELS = 1100000, POLL_MS = 150000, FLOOR = 0.45, HUE_FROM = 0.12, HUE_SPAN = 0.33;
  const plain = () => PLAIN.some((m) => m.matches);
  const paused = () => /(?:^|; )fx_snow=off/.test(document.cookie);

  const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const colour = (name) => {
    const s = document.createElement("i");
    s.style.color = "var(" + name + ")";
    s.hidden = true;
    body.append(s);
    const m = getComputedStyle(s).color.match(/[\d.]+/g) || ["0", "0", "0"];
    s.remove();
    return m.slice(0, 3).map((x) => lin(Number(x)));
  };
  const toLab = ([r, g, b]) => {
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const toRgb = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.max(0, v));
  };
  const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  let ink = null;
  const inks = () => ink || (ink = {
    ember: toLab(colour("--lx-ember")), ice: toLab(colour("--lx-ice")), jade: toLab(colour("--lx-jade")),
    emberHigh: toLab(colour("--lx-ember-high")), iceHigh: toLab(colour("--lx-ice-high")), jadeHigh: toLab(colour("--lx-jade-high")),
    emberDeep: toLab(colour("--lx-ember-deep")), iceDeep: toLab(colour("--lx-ice-deep")), jadeDeep: toLab(colour("--lx-jade-deep")),
    emberCrest: toLab(colour("--lx-ember-crest")), iceCrest: toLab(colour("--lx-ice")), jadeCrest: toLab(colour("--lx-jade")),
    top: colour("--lx-sky-0"), mid: colour("--lx-sky-1"), low: colour("--lx-sky-2"), star: colour("--lx-ink"),
  });
  const hueOf = (tau) => { const k = Math.max(0, Math.min(1, (Math.abs(tau) - HUE_FROM) / HUE_SPAN)); return k * k * (3 - 2 * k); };
  const inkOf = (tau, high = "") => toRgb(blend(inks()["ice" + high], tau < 0 ? inks()["ember" + high] : inks()["jade" + high], hueOf(tau)));

  const VERT = "#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}";
  const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uT, uReach, uRough, uPower;
uniform vec3 uInk, uHigh, uDeep, uTop, uMid, uLow, uStar;
out vec4 o;
float hash(float n){ n = fract(n * .1031); n *= n + 33.33; n *= n + n; return fract(n); }
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(hash(i), hash(i+1.), f); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-6)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 ramp(float t){
  vec3 c = mix(uDeep, uHigh, smoothstep(0., .24, t));
  c = mix(c, mix(uHigh, uInk, .5), smoothstep(.18, .62, t));
  return mix(c, uInk, smoothstep(.60, 1.15, t));
}
void main(){
  vec2 p = gl_FragCoord.xy / uSize; p.y = 1. - p.y;
  float a = uSize.x / uSize.y, X = p.x * a;
  vec3 c = mix(mix(uTop, uMid, smoothstep(0., .5, p.y)), uLow, smoothstep(.45, 1., p.y));
  float wob = .05 * (n2(vec2(p.y * 4.5, uT * .015)) - .5);
  float edge = 1. - smoothstep(uReach - .16, uReach + .09, p.x + wob);
  float left = smoothstep(-.10, .06, p.x + .02);
  vec3 light = vec3(0.);
  float sum = 0.;
  for (int i = 0; i < 3; i++) {
    float k = float(i), drift = uT * (.006 + .02 * uRough) * (1. + .35 * k);
    float w = fbm(vec2(X * (.95 + .4 * k) + drift + k * 9.7, k * 4.3 + uT * .004)) - .47;
    float fold = X * (1.3 + .45 * k) + w * 5.6;
    float wave = sin(X * (2.6 + k) + k * 2.4 + w * 6. + uT * .01);
    float hem = .245 - .075 * k + w * (.26 + .34 * uRough) + .034 * wave - .05 * (n1(fold * 6.5 + k * 3.) - .5);
    float sheet = .22 + .78 * smoothstep(.18, .80, n1(fold * 2.1 + k * 11. + 3.1));
    float ray = mix(n1(fold * 8. + k * 31.), n1(fold * 23. + k * 13. + uT * .03), .42);
    ray = (.08 + 1.35 * ray * ray) * (.74 + .5 * n1(fold * 61. + k * 7.)) * sheet;
    float d = hem - p.y;
    float up = exp(-max(d, 0.) / (.15 + .06 * k + .05 * n1(fold * 5. + 8.)));
    float lo = smoothstep(-.075, .012, d); lo *= lo;
    float veil = up * lo * ray;
    float halo = exp(-abs(d) / (d > 0. ? .24 : .12)) * .14 * sheet;
    float g = (pow(veil, 1.3) * 2. + halo) * (1. - .20 * k);
    light += ramp(veil) * g + uInk * pow(veil, 3.) * .22;
    sum += g;
  }
  light *= uPower * edge * left * .34;
  float lum = dot(light, vec3(.2126, .7152, .0722));
  c += light * (.082 / (.082 + lum));
  float far = exp(-pow((p.x - uReach * .5) / .62, 2.)) * exp(-p.y * 1.5);
  vec3 body = mix(uHigh, uInk, .3);
  c += body * far * uPower * .007;
  float lift = exp(-pow((1.02 - p.y) / .16, 2.));
  c += body * lift * uPower * .007 * (.4 + .6 * edge);
  vec2 cell = floor(gl_FragCoord.xy / 9.);
  float s = hash2(cell);
  if (s > .9925) {
    vec2 q = fract(gl_FragCoord.xy / 9.) - vec2(hash(cell.x * 7.1 + cell.y), hash(cell.y * 3.7 + cell.x)) * .6 - .2;
    float tw = .75 + .25 * sin(uT * (.6 + 2. * hash(s * 91.)) + s * 400.);
    c += uStar * exp(-dot(q, q) * 90.) * .16 * tw * (1. - .75 * min(1., sum * edge)) * (1. - .55 * p.y);
  }
  float dz = hash2(gl_FragCoord.xy + fract(uT)) - .5;
  o = vec4(enc(c) + dz / 255., 1.);
}`;

  let gl = null, prog = null, loc = null, W = 0, H = 0, at = { tau: 0, reach: 0.5, rough: 0.3, power: FLOOR }, from = null, to = null, since = 0;
  let clock = 0, last = 0, timer = 0, slow = false, shown = false, report = null;
  const say = [];

  const read = () => {
    const s = getComputedStyle(body), v = (k) => parseFloat(s.getPropertyValue(k));
    const tau = v("--wx-tau") || 0, reach = v("--wx-reach"), rough = v("--wx-rough");
    return light({ tau, reach: Number.isFinite(reach) ? reach / 100 : 0.5, rough: Number.isFinite(rough) ? rough : 0.3 });
  };
  const light = (l) => ({ tau: l.tau, reach: l.reach, rough: l.rough, power: FLOOR + (1 - FLOOR) * Math.min(1, Math.abs(l.tau)) });

  function begin() {
    if (!sky || gl || plain()) return false;
    const g = sky.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false });
    if (!g) return false;
    const make = (type, src) => { const x = g.createShader(type); g.shaderSource(x, src); g.compileShader(x); return g.getShaderParameter(x, g.COMPILE_STATUS) ? x : null; };
    const vs = make(g.VERTEX_SHADER, VERT), fs = make(g.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    const q = g.createProgram();
    g.attachShader(q, vs); g.attachShader(q, fs); g.linkProgram(q);
    if (!g.getProgramParameter(q, g.LINK_STATUS)) return false;
    gl = g; prog = q; loc = {};
    for (const n of ["uSize", "uT", "uReach", "uRough", "uPower", "uInk", "uHigh", "uDeep", "uTop", "uMid", "uLow", "uStar"]) loc[n] = g.getUniformLocation(q, n);
    sky.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; shown = false; delete body.dataset.sky; }, { once: true });
    return true;
  }
  function size() {
    const w = root.clientWidth, h = window.innerHeight, k = Math.min(SCALE * Math.min(1.5, window.devicePixelRatio || 1), Math.sqrt(MAX_PIXELS / (w * h)));
    const pw = Math.max(2, Math.round(w * k)), ph = Math.max(2, Math.round(h * k));
    if (pw !== W || ph !== H) { W = pw; H = ph; sky.width = pw; sky.height = ph; }
  }
  function draw() {
    if (!gl) return;
    size();
    const c = inks();
    gl.viewport(0, 0, W, H);
    gl.useProgram(prog);
    gl.uniform2f(loc.uSize, W, H);
    gl.uniform1f(loc.uT, clock);
    gl.uniform1f(loc.uReach, at.reach);
    gl.uniform1f(loc.uRough, at.rough);
    gl.uniform1f(loc.uPower, at.power);
    gl.uniform3fv(loc.uInk, inkOf(at.tau, "Crest"));
    gl.uniform3fv(loc.uHigh, inkOf(at.tau, "High"));
    gl.uniform3fv(loc.uDeep, inkOf(at.tau, "Deep"));
    gl.uniform3fv(loc.uTop, c.top); gl.uniform3fv(loc.uMid, c.mid); gl.uniform3fv(loc.uLow, c.low); gl.uniform3fv(loc.uStar, c.star);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!shown) {
      shown = true;
      body.dataset.sky = "on";
      const t0 = performance.now(), px = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      slow = performance.now() - t0 > COST_MS;
      if (slow) body.dataset.still = "1";
    }
  }
  const moving = () => gl && !slow && !STILL.matches && !paused() && !document.hidden && !plain();
  function tick(now) {
    timer = 0;
    const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
    last = now;
    if (from) {
      const k = Math.min(1, (now - since) / EASE_MS), e = k * k * (3 - 2 * k);
      at = { tau: from.tau + (to.tau - from.tau) * e, reach: from.reach + (to.reach - from.reach) * e, rough: from.rough + (to.rough - from.rough) * e, power: from.power + (to.power - from.power) * e };
      if (k >= 1) from = null;
    }
    clock += dt;
    draw();
    if (moving() || from) wait();
  }
  function wait() { if (!timer) timer = setTimeout(() => requestAnimationFrame(tick), FRAME_MS); }
  function go() {
    if (plain()) { delete body.dataset.sky; return; }
    if (!gl && !begin()) return;
    last = 0;
    if (moving()) wait(); else requestAnimationFrame(() => draw());
  }

  const write = (l) => {
    const s = body.style;
    const hue = Math.round(hueOf(l.tau) * 100) + "%";
    s.setProperty("--wx-tau", String(l.tau));
    s.setProperty("--wx-down", l.tau < 0 ? hue : "0%");
    s.setProperty("--wx-up", l.tau > 0 ? hue : "0%");
    s.setProperty("--wx-reach", Math.round(l.reach * 100) + "%");
    s.setProperty("--wx-rough", String(Math.round(l.rough * 100) / 100));
    s.setProperty("--wx-power", String(Math.round(light(l).power * 100) / 100));
  };
  function take(w) {
    if (!w || w.status !== "ok") return;
    report = w;
    const l = { tau: w.tide.tau, reach: w.reach ? w.reach.share : 0.5, rough: w.calm ? w.calm.rank / 100 : 0.3 };
    const next = light(l);
    if (gl && moving()) { from = { ...at }; to = next; since = performance.now(); wait(); } else { at = next; if (gl) requestAnimationFrame(() => draw()); }
    write(l);
    document.cookie = "fx_wx=" + [Math.round(l.tau * 100), Math.round(l.reach * 100), Math.round(l.rough * 100), w.session.replaceAll("-", "")].join(".") + "; Path=/flows; Max-Age=259200; SameSite=Lax";
    for (const f of say) f(report);
  }

  const UI = window.FlowsUI;
  const F = UI && UI.F;
  const tone = (l) => (l.tau <= -0.25 ? "down" : l.tau >= 0.25 ? "up" : "ice");
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  function facts(w) {
    const usd = F ? (v) => F.money(v) : String, t = w.tide, below = Math.round(t.rank * 100);
    const sofar = w.basis === "live";
    const list = [];
    list.push({ k: "tide", l: "Colour", v: usd(t.net), s: "Net tide" + (sofar ? " so far" : ""), at: t.rank, lo: "Most bearish", hi: "Most bullish",
      n: (below < 50 ? "Below " + (100 - below) : "Above " + below) + "% of " + t.of + " whole sessions." });
    if (w.reach) list.push({ k: "reach", l: "Reach", v: Math.round(w.reach.share * 100) + "%", s: "With the tide", at: w.reach.share, lo: "None", hi: "All", n: w.reach.k + " of " + w.reach.of + " names flow the same way." });
    if (w.calm) list.push({ k: "calm", l: "Motion", v: String(Math.round(w.calm.rank)), s: "Median IV rank", at: w.calm.rank / 100, lo: "Calm", hi: "Rough", n: "Of 100, across " + w.calm.of + " names." });
    return list;
  }
  const stamp = (w) => (F && w.asOf ? F.time(w.asOf) : "");

  let sheet = null;
  function open() {
    if (!report) return;
    if (!sheet) {
      sheet = make("dialog", "lx-sheet lx-wx-sheet");
      sheet.setAttribute("aria-labelledby", "lxWxH");
      body.append(sheet);
      sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
    }
    const h = make("header", "lx-h"), t = make("h2", "lx-t", "What drives the light"), x = make("button", "lx-ib", "×");
    t.id = "lxWxH";
    x.type = "button"; x.setAttribute("aria-label", "Close");
    x.addEventListener("click", () => sheet.close());
    h.append(t, x);
    const lead = make("p", "lx-wx-said", report.said + ".");
    const rows = make("dl", "lx-wx-rows");
    for (const f of facts(report)) {
      const r = make("div", "lx-wx-row"), dt = make("dt"), dd = make("dd");
      dt.append(make("b", "", f.l), make("span", "", f.s));
      const g = make("span", "lx-gauge"), i = make("i");
      g.dataset.k = f.k;
      i.style.left = (f.at * 100).toFixed(1) + "%";
      g.append(i);
      const ends = make("span", "lx-ends");
      ends.append(make("span", "", f.lo), make("span", "", f.hi));
      dd.append(make("b", "lx-fig-m", f.v), g, ends, make("p", "", f.n));
      r.append(dt, dd);
      rows.append(r);
    }
    const foot = make("p", "lx-note", (report.basis === "live" ? "Session of " + F.day(report.session) + ", read " + stamp(report) : "Session of " + F.day(report.session)) + ". No forecast is implied.");
    const mv = make("button", "lx-tb", paused() ? "Resume motion" : "Pause motion");
    mv.type = "button";
    mv.addEventListener("click", () => {
      const off = !paused();
      document.cookie = "fx_snow=" + (off ? "off; Max-Age=31536000" : "on; Max-Age=0") + "; Path=/flows; SameSite=Lax";
      const s = document.getElementById("fxSnowB");
      if (s && !s.hidden && (s.getAttribute("aria-pressed") === "true") === off) s.click();
      mv.textContent = off ? "Resume motion" : "Pause motion";
      go();
    });
    const last2 = make("div", "lx-wx-foot");
    last2.append(foot, mv);
    sheet.replaceChildren(h, lead, rows, last2);
    if (!sheet.open) sheet.showModal();
  }

  function chip(w) {
    if (!btn) return;
    btn.hidden = false;
    btn.dataset.tone = tone(w.tide);
    btn.querySelector(".lx-wx-t").textContent = w.tide.word;
    btn.setAttribute("aria-label", w.said + ". What drives the light");
    btn.title = w.said;
  }
  function strip(w) {
    if (!line) return;
    const list = facts(w), said = make("button", "lx-line-w", w.said);
    said.type = "button";
    said.setAttribute("aria-haspopup", "dialog");
    said.setAttribute("aria-label", w.said + ". What drives the light");
    said.addEventListener("click", open);
    const dl = make("dl", "lx-line-d");
    for (const f of list) {
      const d = make("div"), g = make("span", "lx-gauge"), i = make("i");
      g.dataset.k = f.k; i.style.left = (f.at * 100).toFixed(1) + "%"; g.append(i);
      d.append(make("dt", "", f.s), make("dd", "", f.v), g);
      d.title = f.n;
      dl.append(d);
    }
    line.dataset.tone = tone(w.tide);
    line.replaceChildren(said, dl);
  }

  if (btn) btn.addEventListener("click", open);
  say.push(chip, strip);
  at = read();
  go();
  window.addEventListener("resize", () => { if (gl && !timer) requestAnimationFrame(() => draw()); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) go(); });
  for (const m of [...PLAIN, STILL]) m.addEventListener("change", go);

  if (UI) {
    window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, {
      weather: Object.freeze({ get: () => report, on: (f) => { say.push(f); if (report) f(report); }, open }),
    }));
    const ask = () => fetch("/api/flows/weather", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null)).then(take).catch(() => {});
    ask();
    setInterval(() => { if (!document.hidden) ask(); }, POLL_MS);
  }
})();
