(function () {
  "use strict";

  var U = window.FlowsUI;
  if (!U || U.nnOrb) return;

  var MIN = 40, FRAME = 33, CAP = 180000, BLOOM = 720, TAU = 6.2832, SCALE = 0.0384;
  var MARK = [-7.2,-7,-7.2,4.66,-7.19,5.15,-7.14,5.64,-7,6.11,-6.72,6.52,-6.31,6.8,-5.84,6.94,-5.35,6.99,-4.86,7,-4.35,6.9,-3.88,6.69,-3.45,6.41,-3.06,6.07,-2.7,5.69,-2.39,5.29,-2.1,4.86,-1.84,4.41,-1.16,2.97,-0.56,1.49,0,0,0.56,-1.49,1.16,-2.97,1.84,-4.41,2.1,-4.86,2.39,-5.29,2.7,-5.69,3.06,-6.07,3.45,-6.41,3.88,-6.69,4.35,-6.9,4.86,-7,5.35,-6.99,5.84,-6.94,6.31,-6.8,6.72,-6.52,7,-6.11,7.14,-5.64,7.19,-5.15,7.2,-4.66,7.2,7,0,0];
  var SLOTS = MARK.length / 4;
  var VS = "attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0.,1.);}";
  var FS = [
    "#ifdef GL_FRAGMENT_PRECISION_HIGH", "precision highp float;", "#else", "precision mediump float;", "#endif",
    "varying vec2 p;uniform vec3 u[2];uniform vec4 nq[" + SLOTS + "];uniform float t,b,px,k;",
    "float sq(float x){return x*x;}",
    "float fres(float c,float n){float s=sqrt(max(1.-(1.-c*c)/(n*n),0.));float a=(c-n*s)/(c+n*s),e=(s-n*c)/(s+n*c);return .5*(a*a+e*e);}",
    "vec3 env(vec3 d,vec3 L){float c=smoothstep(.47,.31,-d.z),f=smoothstep(.15,-.15,d.z);",
    "float v=.003+.006*smoothstep(.4,-.6,d.y)+c*(.12+.6*smoothstep(.05,.9,d.y))*mix(.08,1.,f)+14.*smoothstep(.95,.985,dot(d,L));",
    "return u[0]+u[1]*v;}",
    "float seg(vec2 P,vec2 a,vec2 c,inout float s,inout float fd,inout float fs){c-=a;float l=length(c);float h=clamp(dot(P-a,c)/max(l*l,1e-8),0.,1.);float d=length(P-a-c*h);if(d<fd){fd=d;fs=s+h*l;}s+=l;return d;}",
    "float mark(vec2 P,out float fu){float fd=9.,fs=0.,s=0.;for(int i=0;i<" + (SLOTS - 1) + ";i++){vec4 q=nq[i];vec2 z=nq[i+1].xy;seg(P,q.xy,q.zw,s,fd,fs);seg(P,q.zw,z,s,fd,fs);}fu=fs/s;return fd;}",
    "void main(){float r2=dot(p,p),r=sqrt(r2);float aa=1.-smoothstep(1.-px*1.5,1.,r);",
    "if(aa<=0.){gl_FragColor=vec4(0.);return;}",
    "vec3 n=vec3(p,sqrt(max(1.-r2,0.))),I=vec3(0.,0.,-1.);",
    "vec3 L=normalize(vec3(-.68+.22*sin(t),.68+.1*cos(t*.7),-.2));",
    "float ci=n.z,ph=fract(t*.6046);vec3 rf=env(reflect(I,n),L),ior=vec3(1.5146,1.5185,1.5254),col=vec3(0.);",
    "for(int i=0;i<3;i++){float e=1./ior[i];vec3 T=refract(I,n,e);float F=fres(ci,ior[i]);float len=-2.*dot(n,T);vec3 q=n+T*len;",
    "vec3 T2=refract(T,-q,ior[i]);if(dot(T2,T2)<.01)T2=reflect(T,-q);",
    "float fu;float fd=mark((n+T*(-n.z/T.z)).xy,fu);float pu=k*exp(-sq((fu-ph)/.06));",
    "float em=3.2*exp(-sq(fd/.011))+(.55*exp(-sq(fd/.034))+.07*exp(-sq(fd/.1)))*(1.+2.4*pu+.9*b);",
    "vec3 tv=env(T2,L);col[i]=rf[i]*F+tv[i]*(1.-F)*(1.-F)+u[1][i]*em*(1.-F);}",
    "col=1.-exp(-1.1*col);col=mix(12.92*col,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col));",
    "gl_FragColor=vec4(col*aa,aa);}"
  ].join("\n");

  var ORBS = new Map(), cx = null, NQ = null;

  function mq(q) { return !!(window.matchMedia && window.matchMedia(q).matches); }
  function tok(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function col(name) {
    if (!cx) { var c = document.createElement("canvas"); c.width = c.height = 1; cx = c.getContext("2d"); }
    if (!cx) return [0, 0, 0, 1];
    cx.fillStyle = tok(name);
    var v = String(cx.fillStyle);
    if (v.charAt(0) === "#") return [parseInt(v.slice(1, 3), 16) / 255, parseInt(v.slice(3, 5), 16) / 255, parseInt(v.slice(5, 7), 16) / 255, 1];
    var m = v.match(/[\d.]+/g) || [0, 0, 0, 1];
    return [m[0] / 255, m[1] / 255, m[2] / 255, m.length > 3 ? +m[3] : 1];
  }
  function lin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function luma(c) { var y = 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); return [y, y, y]; }
  function envs() { return new Float32Array(luma(col("--ground-base")).concat(luma(col("--label-1")))); }
  function plane() {
    if (NQ) return NQ;
    NQ = new Float32Array(MARK.length);
    for (var i = 0; i < MARK.length; i++) NQ[i] = MARK[i] * SCALE;
    return NQ;
  }

  function stateOf(el) {
    var s = el.hasAttribute("data-nn") ? el.getAttribute("data-nn") : ((el.closest("[data-nn]") || el).getAttribute("data-nn") || "off");
    if (s === "idle" && el.classList.contains("nn-mirror") && document.documentElement.hasAttribute("data-nn-busy")) return "think";
    return s;
  }

  function shader(gl, type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }

  function build(o) {
    var el = o.el, size = el.offsetWidth, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cv = document.createElement("canvas");
    cv.width = cv.height = Math.max(2, Math.round(size * dpr));
    cv.setAttribute("aria-hidden", "true");
    var gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (!gl) return false;
    var vs = shader(gl, gl.VERTEX_SHADER, VS), fs = shader(gl, gl.FRAGMENT_SHADER, FS), pr = gl.createProgram();
    if (!vs || !fs || !pr) return false;
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    var buf = gl.createBuffer(), at = gl.getAttribLocation(pr, "a");
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.clearColor(0, 0, 0, 0);
    o.gl = gl;
    o.cv = cv;
    o.loc = { u: gl.getUniformLocation(pr, "u"), nq: gl.getUniformLocation(pr, "nq"), t: gl.getUniformLocation(pr, "t"), b: gl.getUniformLocation(pr, "b"), k: gl.getUniformLocation(pr, "k"), px: gl.getUniformLocation(pr, "px") };
    cv.addEventListener("webglcontextlost", function (e) { e.preventDefault(); teardown(o); });
    var kids = el.children;
    el.insertBefore(cv, kids[3] || null);
    el.classList.add("has-gl");
    return true;
  }

  function draw(o, t, b) {
    var gl = o.gl;
    if (!gl) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3fv(o.loc.u, o.env);
    gl.uniform4fv(o.loc.nq, plane());
    gl.uniform1f(o.loc.k, o.state === "think" ? 1 : o.state === "refresh" ? 0.6 : 0);
    gl.uniform1f(o.loc.t, t);
    gl.uniform1f(o.loc.b, b);
    gl.uniform1f(o.loc.px, 2 / o.cv.width);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function stop(o) {
    if (o.raf) cancelAnimationFrame(o.raf);
    o.raf = 0;
  }

  function teardown(o) {
    stop(o);
    if (o.cv && o.cv.parentNode) o.cv.remove();
    o.cv = o.gl = null;
    o.el.classList.remove("has-gl");
  }

  function bloomAt(o, now) {
    var k = (now - o.spokeAt) / BLOOM;
    return k >= 1 ? 0 : Math.sin(Math.PI * Math.max(0, k));
  }

  function tick(o, now) {
    o.raf = 0;
    if (!o.gl || document.hidden || !o.vis) return;
    if (now - o.last >= FRAME) {
      o.last = now;
      var el = now - o.t0;
      var capped = el > CAP && o.state !== "spoke";
      var b = o.state === "spoke" ? bloomAt(o, now) : 0;
      draw(o, (el / 1000) * (TAU / 5.2), b);
      if (capped || (o.state === "spoke" && b === 0 && now - o.spokeAt >= BLOOM)) { o.anim = false; return; }
    }
    o.raf = requestAnimationFrame(function (n) { tick(o, n); });
  }

  function apply(o) {
    var s = stateOf(o.el);
    if (s === "plain" || s === "off") { teardown(o); o.state = s; return; }
    if (!o.gl) {
      if (mq("(prefers-reduced-transparency: reduce)") || mq("(forced-colors: active)") || !build(o)) { teardown(o); o.state = s; return; }
    }
    var was = o.state;
    o.state = s;
    o.env = envs();
    stop(o);
    var t0 = performance.now();
    var motion = !mq("(prefers-reduced-motion: reduce)");
    if (s === "think" || s === "refresh") {
      if (was !== s || !o.anim) { o.t0 = t0; }
      o.anim = motion;
    } else if (s === "spoke") {
      o.spokeAt = t0;
      o.anim = motion;
      if (!o.t0) o.t0 = t0;
    } else {
      o.anim = false;
    }
    if (o.anim && o.vis && !document.hidden) {
      o.last = 0;
      o.raf = requestAnimationFrame(function (n) { tick(o, n); });
    } else {
      draw(o, 0, 0);
    }
  }

  function mount(el) {
    if (!el || ORBS.has(el) || el.offsetWidth < MIN) return;
    var o = { el: el, gl: null, cv: null, raf: 0, state: "", anim: false, vis: true, last: 0, t0: 0, spokeAt: 0, env: null, mo: null, io: null };
    ORBS.set(el, o);
    var host = el.closest("[data-nn]") || el;
    o.mo = new MutationObserver(function () { apply(o); });
    o.mo.observe(host, { attributes: true, attributeFilter: ["data-nn"] });
    if (host !== el) o.mo.observe(el, { attributes: true, attributeFilter: ["data-nn"] });
    if (el.classList.contains("nn-mirror")) o.mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-nn-busy"] });
    if (typeof IntersectionObserver === "function") {
      o.vis = false;
      o.io = new IntersectionObserver(function (es) {
        var v = es[es.length - 1].isIntersecting;
        if (v === o.vis) return;
        o.vis = v;
        if (!v) stop(o); else if (o.anim && !o.raf && o.gl) o.raf = requestAnimationFrame(function (n) { tick(o, n); });
      });
      o.io.observe(el);
    }
    apply(o);
  }

  function update(el, state) {
    var o = ORBS.get(el);
    if (!o) { mount(el); return; }
    if (typeof state === "string") el.setAttribute("data-nn", state);
    apply(o);
  }

  function destroy(el) {
    var o = ORBS.get(el);
    if (!o) return;
    teardown(o);
    if (o.mo) o.mo.disconnect();
    if (o.io) o.io.disconnect();
    ORBS.delete(el);
  }

  function scan(root) {
    (root || document).querySelectorAll(".nn-orb").forEach(function (el) {
      if (!ORBS.has(el)) mount(el);
    });
  }

  document.addEventListener("visibilitychange", function () {
    ORBS.forEach(function (o) {
      if (document.hidden) stop(o);
      else if (o.anim && o.vis && o.gl && !o.raf) o.raf = requestAnimationFrame(function (n) { tick(o, n); });
    });
  });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { nnOrb: Object.freeze({ mount: mount, update: update, destroy: destroy, scan: scan }) }));
  scan();
}());
