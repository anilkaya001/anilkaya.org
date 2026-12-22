(() => {
  "use strict";

  const K = Object.freeze({ HUE_FROM: 0.12, HUE_SPAN: 0.33, FLOOR: 0.45, LOW: 33, HIGH: 60, HALF: 0.5, FRAME_MS: 84, EASE_MS: 4000, POLL_MS: 300000, COST_MS: 4, LINE: 11, CORE: 0.4, VEIL: 0.56, EDGE: 0.34, TEXT_PX: 17, TEXT_LUM: 0.0205, GROUND: Object.freeze([7, 8, 11]) });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const soft = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const hueOf = (tau) => soft(K.HUE_FROM, K.HUE_FROM + K.HUE_SPAN, Math.abs(tau));
  const powerOf = (tau) => K.FLOOR + (1 - K.FLOOR) * Math.abs(tau);

  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const enc = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  const toLab = (c) => {
    const [r, g, b] = c.map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const toRgb = ([L, a, b]) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(enc(Math.max(0, v)), 0, 255));
  };
  const mix = (a, b, k) => { const p = toLab(a), q = toLab(b); return toRgb(p.map((v, i) => v + (q[i] - v) * k)); };

  const lumOf = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  function capOf(ink) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) {
      const a = (lo + hi) / 2;
      if (lumOf(ink.map((v, k) => v * a + K.GROUND[k] * (1 - a))) > K.TEXT_LUM) hi = a; else lo = a;
    }
    return lo;
  }

  const grain = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const wave = (x) => { const i = Math.floor(x), f = x - i, k = f * f * (3 - 2 * f); return grain(i) + (grain(i + 1) - grain(i)) * k; };

  function columns(W, wide, light, t) {
    const gain = new Float32Array(W), fall = new Float32Array(W);
    const calm = light.calm === null ? 0 : light.calm, amp = light.calm === null ? 0 : 0.34 + 0.62 * calm;
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W, px = u * wide;
      const fold = wave(px / 210 + t * 0.05), ray = wave(px / 34 + fold * 3 - t * 0.09), fine = wave(px / 9 + ray * 2 + t * 0.21);
      const lit = light.reach === null ? 0 : 1 - soft(light.reach - K.EDGE, light.reach + 0.02, u);
      const body = 0.5 * fold + 0.34 * ray + 0.16 * fine;
      gain[i] = lit * light.power * ((1 - amp) * 0.62 + amp * clamp(0.1 + 1.7 * body * body, 0, 1));
      fall[i] = 0.3 + 1.1 * ((1 - amp) * 0.5 + amp * (0.55 * fold + 0.45 * ray));
    }
    return { gain, fall };
  }

  function paint(out, W, H, tall, wide, light, t) {
    const { gain, fall } = columns(W, wide, light, t), rows = tall / H, quiet = capOf(light.ink);
    for (let y = 0; y < H; y++) {
      const py = (y + 0.5) * rows, end = 1 - soft(0.42, 0.98, py / tall), near = Math.exp(-py / K.LINE), hot = 0.08 * near;
      const r = light.ink[0] + (light.hot[0] - light.ink[0]) * hot, g = light.ink[1] + (light.hot[1] - light.ink[1]) * hot, b = light.ink[2] + (light.hot[2] - light.ink[2]) * hot;
      for (let x = 0; x < W; x++) {
        const a = gain[x] * end * (K.CORE * near + K.VEIL * quiet * Math.exp(-py / (tall * fall[x]))) * 254, d = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1), i = (y * W + x) * 4;
        out[i] = r; out[i + 1] = g; out[i + 2] = b;
        out[i + 3] = Math.floor(a + (d - Math.floor(d)));
      }
    }
    return out;
  }

  function nightsOf(days, due, most) {
    const on = new Map(), late = days.filter(([, d]) => d < due);
    for (const [, d] of days) if (d >= due) on.set(d, (on.get(d) || 0) + 1);
    return { on: [...on].sort((a, b) => (a[0] < b[0] ? 1 : -1)), late: late.slice(0, most), more: Math.max(0, late.length - most) };
  }

  if (typeof document === "undefined") { globalThis.__FlowsSkyTest = Object.freeze({ K, hueOf, powerOf, mix, lumOf, capOf, columns, paint, nightsOf }); return; }

  const UI = window.FlowsUI, body = document.body, band = document.getElementById("fxSky"), btn = document.getElementById("fxSkyB"), told = document.getElementById("fxSkyL");
  if (!UI || !UI.lux || UI.sky || !band) return;
  const { h, F, cssVar } = UI, X = UI.lux;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const plain = ["(prefers-reduced-transparency: reduce)", "(prefers-contrast: more)", "(forced-colors: active)"].map((q) => window.matchMedia(q));

  const read = () => {
    const s = getComputedStyle(band), n = (k) => parseFloat(s.getPropertyValue(k));
    if (!band.dataset.sky) return null;
    return { tau: n("--sky-t"), hue: (n("--sky-up") - n("--sky-down")) / 100, reach: n("--sky-x") / 100, calm: n("--sky-w") || null, power: n("--sky-k") };
  };
  let at = read(), from = null, to = null, since = 0, clock = 7, last = 0, timer = 0, slow = 0, tired = false, canvas = null, pen = null, frame = null, W = 0, H = 0, report = null, inks = null;
  const heard = [];

  const tone = (token) => X.ink(token);
  const lamp = (l) => {
    if (!inks) inks = { white: tone("--white"), whiteHot: tone("--white-hot"), up: tone("--up"), upHot: tone("--up-hot"), down: tone("--down"), downHot: tone("--down-hot") };
    const side = l.hue < 0 ? "down" : l.hue > 0 ? "up" : "white", k = Math.abs(l.hue);
    return { ink: mix(inks.white, inks[side], k), hot: mix(inks.whiteHot, inks[side + "Hot"], k), reach: l.reach, calm: l.calm, power: l.power };
  };

  function draw() {
    if (!at || plain.some((m) => m.matches)) return;
    if (!canvas) {
      canvas = h("canvas", { "aria-hidden": "true" });
      pen = canvas.getContext("2d");
      if (!pen) { canvas = null; return; }
      band.append(canvas);
    }
    const wide = band.clientWidth, tall = band.clientHeight;
    if (wide < 8 || tall < 8) return;
    const w = Math.max(8, Math.round(wide * K.HALF)), hh = Math.max(8, Math.round(tall * K.HALF));
    if (w !== W || hh !== H) { W = w; H = hh; canvas.width = w; canvas.height = hh; frame = pen.createImageData(w, hh); }
    const t0 = performance.now();
    paint(frame.data, W, H, tall, wide, lamp(at), clock);
    pen.putImageData(frame, 0, 0);
    const cost = performance.now() - t0;
    slow = slow ? slow * 0.9 + cost * 0.1 : cost;
    if (slow > 3 * K.COST_MS) tired = true;
    if (!band.dataset.on) band.dataset.on = "1";
  }

  const moving = () => at && at.calm !== null && !tired && !still.matches && !document.hidden && body.dataset.snow === "on" && !plain.some((m) => m.matches);
  function step(now) {
    timer = 0;
    const dt = last ? Math.min(0.3, (now - last) / 1000) : 0;
    last = now;
    if (from) {
      const k = Math.min(1, (now - since) / K.EASE_MS), e = k * k * (3 - 2 * k), go = (a, b) => (a === null || b === null ? b : a + (b - a) * e);
      at = { tau: go(from.tau, to.tau), reach: go(from.reach, to.reach), calm: go(from.calm, to.calm), power: go(from.power, to.power), hue: go(from.hue, to.hue) };
      if (k >= 1) from = null;
    }
    clock += dt * (0.35 + 1.9 * (at && at.calm !== null ? at.calm : 0));
    draw();
    if (moving() || from) wait();
  }
  function wait() { if (!timer) timer = setTimeout(() => requestAnimationFrame(step), K.FRAME_MS); }
  function wake() { last = 0; if (moving() || from) wait(); else requestAnimationFrame(() => draw()); }

  const lightOf = (r) => {
    const tau = r.tide.tau, hue = hueOf(tau) * Math.sign(tau);
    return { tau, hue, power: powerOf(tau), reach: r.reach ? r.reach.share : null, calm: r.calm ? r.calm.rank / 100 : null };
  };
  const pct = (v) => Math.round(100 * v) + "%";
  function dress(l, session) {
    const two = (v) => String(Math.round(100 * v) / 100);
    const own = { "--sky-down": l.hue < 0 ? pct(-l.hue) : "0%", "--sky-up": l.hue > 0 ? pct(l.hue) : "0%", "--sky-x": pct(l.reach || 0), "--sky-t": two(l.tau), "--sky-k": two(l.power), "--sky-w": two(l.calm || 0) };
    for (const el of [band, btn, told]) {
      if (!el) continue;
      for (const [k, v] of Object.entries(own)) el.style.setProperty(k, v);
      el.dataset.sky = session;
    }
  }
  function keep(r) {
    const n = (v) => (v === null ? "x" : String(v));
    const light = [n(Math.round(100 * r.tide.tau)), n(r.reach ? Math.round(100 * r.reach.share) : null), n(r.calm ? Math.round(r.calm.rank) : null), r.session.replaceAll("-", "")].join(".");
    document.cookie = "fx_sky=" + light + "; Path=/flows; Max-Age=345600; SameSite=Lax";
  }
  function take(r) {
    if (!r || r.v !== 1) return;
    report = r;
    if (r.status === "ok") {
      const next = lightOf(r);
      if (at && band.dataset.on) { from = { ...at }; to = next; since = performance.now(); } else at = next;
      dress(next, r.session);
      keep(r);
      wake();
    }
    name();
    const tide = document.querySelector('[data-rail-count="market"]');
    if (tide && r.status === "ok") { tide.hidden = false; tide.textContent = F.money(r.tide.net, false, 1); tide.dataset.tone = toneOf(r.tide.tau); tide.title = "Net tide, " + F.day(r.session); }
    for (const f of heard) f(r);
  }

  const known = () => report && report.status === "ok";
  function name() {
    if (!btn) return;
    const said = known() ? report.said : "";
    btn.setAttribute("aria-label", said ? said + ". What the light says" : "What the light says");
    btn.title = said;
    const l = btn.querySelector(".fx-sky-l");
    if (l) l.textContent = said;
  }

  const toneOf = (tau) => (tau < -0.12 ? "down" : tau > 0.12 ? "up" : "white");
  function rows(r) {
    if (!r || r.status !== "ok") return [];
    const t = r.tide, low = t.rank <= 0.5, so = r.basis === "live" ? " so far" : "";
    const top = Math.max(1, ...t.year.map(Math.abs), Math.abs(t.net) / 1e6);
    return [
      { k: "Net tide" + so, v: F.money(t.net, false, 1), tone: toneOf(t.tau), n: (low ? "below " : "above ") + F.pct(low ? 1 - t.rank : t.rank, 0) + " of " + t.of + " sessions",
        rule: { lo: -top, hi: top, v: t.net / 1e6, tone: toneOf(t.tau), rug: t.year, rugTall: 10, tall: 16, refs: [{ v: 0, tall: 12 }] } },
      r.reach ? { k: "With the tide", v: F.pct(r.reach.share, 0), n: r.reach.k + " of " + r.reach.of + " names", rule: { lo: 0, hi: 100, from: 0, v: r.reach.share * 100, refs: [{ v: 50, tall: 10 }] } }
        : { k: "With the tide", v: null, n: r.reachWhy === "no-side" ? "The tide is exactly level." : "Too few names are read this session." },
      r.calm ? { k: "Median IV rank", v: F.num(r.calm.rank, false, 0), n: "of 100, " + r.calm.of + " names", rule: { lo: 0, hi: 100, from: 0, v: r.calm.rank, refs: [{ v: K.LOW, tall: 8 }, { v: K.HIGH, tall: 8 }] } }
        : { k: "Median IV rank", v: null, n: "Too few names carry an IV rank." },
    ];
  }
  const when = (r) => F.day(r.session) + (r.basis === "live" && r.asOf ? " " + UI.MID + " " + F.time(r.asOf) : r.basis === "live" ? "" : " " + UI.MID + " whole session");
  function fill(box, r) {
    if (!r) { box.replaceChildren(h("p", { class: "lx-meta" }, "Reading the session.")); return; }
    if (r.status !== "ok") { box.replaceChildren(h("p", { class: "lx-meta" }, r.note || "No reading of the session yet.")); return; }
    const parts = ["Colour", "Reach", "Ripple"];
    box.replaceChildren(h("p", { class: "lx-meta" }, when(r)), h("dl", { class: "lx-sky-d" }, rows(r).map((q, i) => {
      const line = h("span", { class: "lx-sky-r" + (q.rule ? "" : " is-dark") });
      const row = h("div", null, h("dt", null, h("span", null, q.k), h("i", null, parts[i])), h("dd", null, h("b", { "data-tone": q.tone && q.tone !== "white" ? q.tone : null }, q.v === null ? UI.DASH : q.v), h("span", null, q.n)), line);
      if (q.rule) X.rule(line, { ...q.rule, label: q.k + " " + q.v + ", " + q.n });
      return row;
    })));
  }
  const keepFull = (box) => { fill(box, report); if (!report) heard.push((r) => { if (box.isConnected) fill(box, r); }); return box; };
  const title = () => (known() ? report.said : "The session\u2019s light");
  const details = () => ({ title: title(), node: keepFull(h("div", { class: "lx-panel lx-sky" })) });
  const NIGHTLY = { Market: "Market totals", Pulse: "Tide by minute", Regime: "Sectors and funds", Universe: "All names", "Tide-daily": "Tide by day", Scoretrack: "Score history", "Card-x": "Company detail", Hist: "Price history", Flowalerts: "Flagged windows", Meta: "Nightly run" };
  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], dayOf = (d) => WEEK[new Date(d + "T12:00:00Z").getUTCDay()] + ", " + F.day(d);
  const MIN = 60000, age = (s) => (s < 60 ? Math.floor(s) + " s" : s < 3600 ? Math.floor(s / 60) + " min" : s < 172800 ? Math.floor(s / 3600) + " h" : Math.floor(s / 86400) + " days");
  function session(m) {
    const now = Date.now(), box = h("div", { class: "lx-panel lx-ses" }), [state, till] = m.said.split(" " + UI.MID + " ");
    const left = m.open && m.until > now ? ", in " + age((m.until - now) / 1000) : "";
    box.append(h("p", { class: "lx-meta" }, till ? till[0].toUpperCase() + till.slice(1) + left : "Session " + F.day(m.session)));
    if (m.from > 0 && m.to > m.from) {
      const a = m.from - 330 * MIN, z = m.to + 240 * MIN, u = (t) => (t - a) / MIN, at = now > a && now < z ? now : null, clock = h("span", { class: "lx-ses-c" });
      box.append(clock);
      X.rule(clock, {
        lo: 0, hi: u(z), ticks: Math.round(u(z) / 30), major: 1e9, band: [u(m.from), u(m.to)], v: at === null ? null : u(at), from: at !== null && at > m.from ? u(Math.min(at, m.to)) === u(at) ? u(m.from) : undefined : undefined, tall: 16,
        refs: [m.from, m.to].map((t) => ({ v: u(t), tall: 11, text: F.time(t, false) })), ends: [F.time(a, false), F.time(z, false)], label: m.said,
      });
    }
    const reads = m.reads.filter((r) => r.age !== null), lg = (s) => Math.log10(Math.max(1, s));
    if (reads.length) {
      const newest = Math.min(...reads.map((r) => r.age)), line = h("span", { class: "lx-ses-c" });
      box.append(h("p", { class: "lx-ses-k" }, h("span", null, "Newest read"), h("b", null, age(newest))), line);
      X.rule(line, { lo: 0, hi: lg(432000), rug: reads.map((r) => lg(r.age)), rugTall: 10, v: lg(newest), tone: m.state === "live" ? "up" : m.state === "stale" ? "amber" : "white", tall: 16, refs: [[60, "1 min"], [3600, "1 h"], [86400, "1 day"]].map(([s, text]) => ({ v: lg(s), tall: 4, text })), ends: ["now", "5 days"], label: "How old each read on this page is" });
    }
    const row = (dot, k, v) => h("li", null, h("i", { "data-state": dot, "aria-hidden": "true" }), h("span", null, k), h("b", null, v));
    const streams = reads.filter((r) => r.klass !== "nightly").sort((a, b) => a.age - b.age), on = streams.filter((r) => r.state === "live"), off = streams.filter((r) => r.state !== "live");
    const nights = nightsOf(m.days, m.expected || m.session, 4), one = on.length && age(on[0].age), last = on.length && age(on[on.length - 1].age);
    box.append(h("ul", { class: "lx-ses-l" },
      on.length ? row("live", on.length === 1 ? on[0].name : on.length + " live reads", one === last ? one : one + " to " + last) : null,
      off.slice(0, 5).map((r) => row(r.state, r.name, age(r.age))),
      nights.on.map(([d, n]) => row("fresh", n + (n === 1 ? " nightly read" : " nightly reads"), dayOf(d))),
      nights.late.map(([k, d]) => row("stale", NIGHTLY[k] || k, dayOf(d))),
      nights.more ? row("stale", nights.more + " more nightly reads", "late") : null));
    if (![btn, told].some((e) => e && e.offsetWidth)) box.append(h("p", { class: "lx-ses-h" }, title()), keepFull(h("div", { class: "lx-sky" })));
    return { title: state, node: box };
  }
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  function tell(r) {
    if (!told || !r) return;
    told.hidden = r.status !== "ok";
    if (told.hidden) return;
    const [year, side, calm] = rows(r), short = [nth(Math.max(1, Math.min(99, Number(F.num(100 * r.tide.rank, false, 0)) || 0))), side.v || UI.DASH, calm.v || UI.DASH];
    told.querySelector(".lx-line-w").textContent = r.said;
    told.querySelectorAll(".lx-line-i").forEach((el, i) => {
      el.title = [year.v + " net, " + year.n, side.n, calm.n][i];
      el.querySelector("b").textContent = short[i];
      el.classList.toggle("is-dark", short[i] === UI.DASH);
    });
  }
  heard.push(tell);

  for (const el of [btn, told && told.querySelector(".lx-line-w")]) if (el) el.dataset.info = UI.info(details);
  const pill = document.getElementById("fxFresh");
  if (pill && pill.getAttribute("aria-expanded") === "true") UI.openInfo(pill, session(UI.freshness.model()));
  let asked = 0;
  const ask = () => (asked = Date.now()) && fetch("/api/flows/sky", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then(take).catch(() => {});
  window.FlowsUI = Object.freeze({ ...window.FlowsUI, sky: Object.freeze({ get: () => report, on(f) { heard.push(f); if (report) f(report); }, details, rows, session }) });
  wake();
  ask();
  setInterval(() => { if (!document.hidden) ask(); }, K.POLL_MS);
  document.addEventListener("visibilitychange", () => { if (document.hidden) return; if (Date.now() - asked >= K.POLL_MS) ask(); wake(); });
  for (const m of [...plain, still]) m.addEventListener("change", wake);
  if (window.ResizeObserver) new ResizeObserver(() => { if (canvas) requestAnimationFrame(() => draw()); }).observe(band);
  if (window.MutationObserver) new MutationObserver(wake).observe(body, { attributes: true, attributeFilter: ["data-snow"] });
})();
