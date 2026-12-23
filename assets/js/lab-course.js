(async () => {
  "use strict";

  const esc = (s) => String(s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
  const LOW = { "\u208a": "+", "\u208b": "\u2212", "\u208d": "(", "\u208e": ")", "\u1d62": "i", "\u2c7c": "j", "\u209c": "t", "\u2096": "k", "\u2099": "n", "\u209a": "p" };
  const HIGH = { "\u2070": "0", "\u00b9": "1", "\u00b2": "2", "\u00b3": "3", "\u207a": "+", "\u207b": "\u2212", "\u207d": "(", "\u207e": ")", "\u1d40": "T", "\u1d56": "p", "\u02b0": "h", "\u207f": "n", "\u1d4f": "k", "\u1d57": "t" };
  const lower = (c) => LOW[c] || String.fromCharCode(c.charCodeAt(0) - 0x2080 + 48), higher = (c) => HIGH[c] || String.fromCharCode(c.charCodeAt(0) - 0x2070 + 48);
  const TYPE = /(\[\[[^\[\]]*\](?:,\s*\[[^\[\]]*\])+\])|([\u2080-\u2089\u208a\u208b\u208d\u208e\u1d62\u2c7c\u209c\u2096\u2099\u209a]+)|([\u2070\u00b9\u00b2\u00b3\u2074-\u207b\u207d-\u207f\u1d40\u1d56\u02b0\u1d4f\u1d57]+)|_(FE|RE|\u03b5|\u03b1)(?![A-Za-z(])|\^([-\u2212]?\([^()]*\)|[-\u2212]?\d+(?:\.\d+)?|[A-Za-z\u03b1-\u03c9])|([\u0391-\u03c9])([\u0302\u0304])?|([A-Za-z]+)([\u0302\u0304])?|([\u0233\u1e21])/gu;
  function matrix(text, inner) {
    const rows = text.slice(2, -2).split(/\],\s*\[/).map((row) => row.split(",").map((cell) => cell.trim()));
    return '<span class="mat" role="img" aria-label="a matrix with rows ' + esc(rows.map((row) => row.join(", ")).join("; ")) + '">' + rows.map((row) => '<span class="mat__r">' + row.map((cell) => "<span>" + inner(cell) + "</span>").join("") + "</span>").join("") + "</span>";
  }
  function setting(text, math) {
    text = text.replace(/\u2044(?=\u221a)/g, "/");
    let out = "", at = 0;
    const inner = (v) => setting(v, math), index = (v) => esc(v).replace(/[a-z]+/g, "<i>$&</i>");
    for (const m of text.matchAll(TYPE)) {
      const [all, table, low, high, tag, power, greek, over, word, accent, barred] = m, before = text[m.index - 1] || "";
      let put = esc(all);
      if (table) put = matrix(table, inner);
      else if (low) put = "<sub>" + index([...low].map(lower).join("")) + "</sub>";
      else if (high) put = "<sup>" + index([...high].map(higher).join("")) + "</sup>";
      else if (tag) put = /[\s_]|^$/.test(before) ? put : "<sub>" + inner(tag) + "</sub>";
      else if (power) put = /\s|^$/.test(before) ? put : "<sup>" + inner(power.replace(/^\((.*)\)$/, "$1").replace("-", "\u2212")) + "</sup>";
      else if (greek) {
        const slant = math && /[\u03b1-\u03c9]/.test(greek), hat = over ? (over === "\u0302" ? "hat" : "hat hat--bar") + (/[\u03b2\u03b4\u03b8\u03bb\u03be\u03b6]/.test(greek) ? " hat--tall" : "") : "";
        put = slant ? "<i" + (hat ? ' class="' + hat + '"' : "") + ">" + greek + "</i>" : hat ? '<span class="' + hat + '">' + greek + "</span>" : greek;
      } else if (barred) put = (math ? "<i>" : "") + (barred === "\u0233" ? "y\u0304" : "g\u0304") + (math ? "</i>" : "");
      else if (word && math && word.length === 1 && !(/[EP]/.test(word) && /^[[(]/.test(text.slice(m.index + all.length)))) put = "<i>" + word + (accent || "") + "</i>";
      const plain = esc(text.slice(at, m.index));
      out += (table ? plain.replace(/ = $/, "\u00a0=\u00a0") : plain) + put;
      at = m.index + all.length;
    }
    return out + esc(text.slice(at));
  }
  const spoken = (t) => (/~|"|\.\w+\(|\w\.\w/.test(t) ? false : /[\u0370-\u03ff\u1d00-\u1dbf\u2070-\u209f\u2200-\u22ff\u0300-\u036f\u00b2\u00b3\u00b9\u2212\u2032]/.test(t) || /^[A-Za-z]\d?(?: = \d)?$|^(?:Cov|Var|E|P)\(|\u00b7/.test(t));
  const normTxt = (s) => String(s).normalize("NFKC").toLowerCase().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[{}]/g, "").trim().replace(/\s+/g, " ")
    .replace(/^[\s"'(]+|[\s"'.,;:!?)]+$/g, "").replace(/^the\s+/, "");
  if (typeof document === "undefined") { globalThis.__CourseTest = Object.freeze({ setting, spoken, normTxt }); return; }

  let pressed = false;
  const named1 = /^[A-Za-z]\d?(?: = \d)?$/;
  function typeset(root) {
    for (const block of root.querySelectorAll(".katexish")) if (/\.\w+\(/.test(block.textContent)) block.classList.add("is-code");
    for (const code of root.querySelectorAll("code")) if (!code.closest("pre, .is-code") && spoken(code.textContent) && !(pressed && named1.test(code.textContent))) code.classList.add("is-math");
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const node of nodes) {
      if (node.parentElement.closest(".mx, svg")) continue;
      const code = node.parentElement.closest("pre, code, textarea, option, .is-code");
      if (code && !code.classList.contains("is-math")) continue;
      const math = Boolean(code || node.parentElement.closest(".katexish"));
      if (!math && !/\[\[|[\u0302\u0304\u0233\u1e21\u2044\u2070-\u209f\u1d40-\u1dbf\u2c7c\u02b0\u00b9\u00b2\u00b3^]|_(?:FE|RE|\u03b5|\u03b1)/.test(node.data)) continue;
      const box = document.createElement("template");
      box.innerHTML = setting(node.data, math);
      node.replaceWith(box.content);
    }
    for (const mx of root.querySelectorAll("span.mx")) {
      if (mx.closest(".mx--d, .mx-end")) continue;
      const next = mx.nextSibling, last = mx.previousSibling, close = next && next.nodeType === 3 && /^[.,;:!?)\]\u2019\u201d%]+/.exec(next.data), open = last && last.nodeType === 3 && /[(\[\u2018\u201c]+$/.exec(last.data);
      if (!close && !open) continue;
      const box = el("span", "mx-end");
      mx.before(box);
      if (open) { last.data = last.data.slice(0, -open[0].length); box.append(open[0]); }
      box.append(mx);
      if (close) { next.data = next.data.slice(close[0].length); box.append(close[0]); }
    }
    return root;
  }

  const root = document.getElementById("course");
  if (!root) return;
  const slug = location.pathname.split("/").filter(Boolean).pop();
  const queryId = new URLSearchParams(location.search).get("m");
  const meta = (window.TOPIC_META || []).find((item) => item.slug === slug || item.id === queryId);

  const topicId = meta && meta.id;
  if (!topicId) {
    root.innerHTML = '<div class="course-empty"><h1>Course not found</h1><p>No course stands at this address.</p><p><a class="btn" href="/lab/">Open the Lab</a></p></div>';
    return;
  }

  function failCourse() {
    root.setAttribute("aria-busy", "false");
    root.innerHTML = '<div class="course-empty"><h1>The course could not load</h1><p>Your saved progress is safe. Check your connection and try again.</p>' +
      '<p class="btns"><button class="btn" id="courseRetry" type="button">Try again</button><a class="btn btn--quiet" href="/lab/">Open the Lab</a></p></div>';
    root.querySelector("#courseRetry").addEventListener("click", () => location.reload());
  }

  const el = (t, c, h) => { const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };

  const headLine = (title, side) => '<div class="course-head__line"><h1>' + esc(title) + "</h1>" +
    ((window.Light && window.Light.ideas || []).some((idea) => idea.id === topicId) ? '<button class="btn btn--quiet course-play" id="cPlay" type="button" data-play="' + esc(topicId) + '"><span>Play<i> the idea</i></span></button>' : "") + side + "</div>";
  root.setAttribute("aria-busy", "true");
  root.innerHTML = '<section class="course-main"><header class="course-head">' + headLine(meta.title, "") + "</header></section>";
  const waits = el("p", "course-loading");
  waits.setAttribute("role", "status");
  root.firstElementChild.append(waits);
  setTimeout(() => { waits.textContent = "Loading the lessons…"; }, 1000);
  let topic;
  let modular = false;
  try {
    const version = document.documentElement.dataset.assetVersion;
    let response = await fetch(`/assets/data/courses/${encodeURIComponent(topicId)}/manifest.json${version ? `?v=${encodeURIComponent(version)}` : ""}`, {
      headers: { Accept: "application/json" },
    });
    if (response.ok) {
      topic = await response.json();
      modular = true;
    } else {
      response = await fetch(`/assets/data/courses/${encodeURIComponent(topicId)}.json${version ? `?v=${encodeURIComponent(version)}` : ""}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`course-payload-${response.status}`);
      topic = await response.json();
    }
    if (!topic || ![1, 2].includes(topic.schemaVersion) || topic.id !== topicId || !Array.isArray(topic.modules) || !topic.modules.length ||
        topic.modules.some((module) => !module || !Array.isArray(module.stages))) throw new Error("invalid-course-payload");
  } catch {
    failCourse();
    return;
  }
  root.setAttribute("aria-busy", "false");
  document.title = topic.title + " — Econometrics Lab";

  const stages = [];
  topic.modules.forEach((m, mi) => m.stages.forEach((s, si) =>
    stages.push({ ...s, mi, si, mTitle: m.title, mId: m.id })));
  const N = stages.length;
  const modulePromises = new Map();
  async function ensureModule(mi) {
    if (!modular || topic.modules[mi]._loaded) return;
    if (modulePromises.has(mi)) return modulePromises.get(mi);
    const promise = (async () => {
      const version = document.documentElement.dataset.assetVersion;
      const moduleId = topic.modules[mi].id;
      const response = await fetch(`/assets/data/courses/${encodeURIComponent(topicId)}/${encodeURIComponent(moduleId)}.json${version ? `?v=${encodeURIComponent(version)}` : ""}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout?.(15000) });
      if (!response.ok) throw new Error(`module-payload-${response.status}`);
      const payload = await response.json();
      if (!payload || payload.schemaVersion !== 2 || payload.courseId !== topicId || !payload.module || payload.module.id !== moduleId || !Array.isArray(payload.module.stages)) throw new Error("invalid-module-payload");
      const firstIndex = stages.findIndex((stage) => stage.mi === mi);
      payload.module.stages.forEach((stage, si) => { stages[firstIndex + si] = { ...stage, mi, si, mTitle: payload.module.title, mId: moduleId }; });
      topic.modules[mi] = { ...payload.module, _loaded: true };
      ink(payload.module.glyphs);
    })();
    modulePromises.set(mi, promise);
    try { await promise; }
    finally { modulePromises.delete(mi); }
  }

  const store = window.IEWTStorage;
  const DEFAULT_POINTS = Object.freeze({
    read: 5, code: 10, interactive: 10, conceptlab: 10, codechallenge: 20, case: 15, match: 15, quiz: 15,
    truefalse: 10, fillblank: 15, numeric: 20, multi: 20,
  });
  const KIND = Object.freeze({
    read: "Reading", code: "Code", interactive: "Figure", conceptlab: "Figure", codechallenge: "Code challenge", case: "Decision", match: "Evidence map",
    quiz: "Question", truefalse: "True or false", multi: "Several answers", numeric: "Number", fillblank: "Missing word",
  });
  const TOUCH = Object.freeze({
    var: [["surprise", "series"], "surprise", "shock", "series"],
    panel: [["levels", "levels"], ["pooled", "levels"], "slide", ["dial", "dial"]],
    gmm: [["one", "three"], ["one", "one"], ["valley", "test"], ["weights", "weights"]],
    forecast: ["series", "past", "fan", "memory", "promise"],
    coint: ["walks", "gap", "tied", "pull", "found"],
    financial: ["steps", "company", "band", "tail", "line"],
  });
  const rich = (of, key, k) => { const twin = of[key + "Html"], html = k === undefined ? twin : twin && twin[k]; return html || esc((k === undefined ? of[key] : of[key][k]) || ""); };
  const para = (html) => (/^\s*<(?:p|div|section|details|table|ul|ol|pre|h\d)\b/i.test(html) ? html : "<p>" + html + "</p>").replace(/<p>\s*<\/p>/g, "");
  const SVG = "http://www.w3.org/2000/svg";
  let glyphs = null;
  function ink(set) {
    if (!set) return;
    if (!glyphs) { glyphs = document.createElementNS(SVG, "svg"); glyphs.setAttribute("class", "mx-glyphs"); glyphs.setAttribute("aria-hidden", "true"); document.body.append(glyphs); }
    for (const [id, d] of Object.entries(set)) if (!glyphs.querySelector("#" + CSS.escape(id))) { const path = document.createElementNS(SVG, "path"); path.id = id; path.setAttribute("d", d); glyphs.append(path); }
  }
  if (!modular) for (const module of topic.modules) ink(module.glyphs);
  const named = (figure) => { const pair = typeof figure === "string" ? figure.split("/") : figure ? [figure.film, figure.picture] : []; return pair.length === 2 && pair.every((part) => /^[a-z0-9-]+$/.test(part)) ? pair : null; };
  const pictureOf = (st) => { const own = named(st.figure); if (own) return own; const mine = (TOUCH[topic.id] || [])[st.mi]; return Array.isArray(mine) ? mine[Math.min(mine.length - 1, stages.filter((s) => s.mi === st.mi && s.type === "read" && s.si < st.si).length)] : mine; };
  const filmOf = (st) => { const found = st.type === "read" && window.Light ? pictureOf(st) : null; return found ? (Array.isArray(found) ? found : [topic.id, found]) : null; };
  const ASKED = Object.freeze({ quiz: 1, truefalse: 1, multi: 1, numeric: 1, fillblank: 1 }), TONES = Object.freeze({ white: 0, ice: 1, up: 2, down: 3, amber: 4, flat: 5 });
  const roomy = matchMedia("(min-width: 1200px) and (min-height: 620px)");
  let brushes = null;
  function brush() {
    if (!brushes) brushes = new Promise((done, fail) => {
      const version = document.documentElement.dataset.assetVersion, made = el("script");
      made.id = "quizArt"; made.src = "/assets/js/quiz-art.js" + (version ? "?v=" + encodeURIComponent(version) : "");
      made.addEventListener("load", () => (made.art ? done(made.art) : fail(new Error("no pictures"))));
      made.addEventListener("error", () => { made.remove(); brushes = null; fail(new Error("no pictures")); });
      document.head.append(made);
    });
    return brushes;
  }
  function portrait(st, art) {
    const name = "ask-" + topic.id + "-" + (st.id || st.mi + "-" + st.si), spec = art.specFor({ ...st, id: topic.id + ":" + st.id, courseId: topic.id, prompt: st.prompt || st.note || "" });
    let at = "", plate = null;
    const of = (box) => { const now = box.W + "x" + box.H; if (at !== now) { at = now; plate = art.plate(spec, { ...box, phone: false, wide: innerWidth > 2000 }); } return plate; };
    const side = (state) => ({
      id: state, kind: "", hold: 1600, enter: 1100, figure: () => "", say: () => "",
      draw(p, _, box) {
        const whole = of(box), part = whole[state] || whole.ask, you = (state === "done" && whole.on) || whole.rest;
        p.as("all", { from: "all", lag: 0.5 });
        for (const m of part.marks) p.mark(m.p[0], m.p[1], m.p[2], m.p[3], m.hw, m.k, m.e, m.heat || 0, TONES[m.tone] || 0, 0);
        if (you) p.me(you[0], you[1]);
        part.tags.filter(Boolean).forEach((t, k) => p.label("t" + k, t.x, t.y, t.text + (t.sub ? " " + t.sub : ""), { align: t.align, mid: t.mid, up: t.up, hot: t.hot || t.cls === "fig", tone: t.tone, quiet: !t.hot && t.cls !== "fig" && !t.tone }));
      },
    });
    window.Light.film(name, { title: st.title || "Question", pictures: [side("ask"), side("done")] });
    return name;
  }
  function picture(st, body) {
    const host = el("div", "stage__touch stage__art"), mine = alive = { hand: null, host, film: null, kept: false, solved: false, solve() { mine.solved = true; if (mine.hand) mine.hand.show("done"); } };
    body.classList.add("has-art"); body.append(host);
    brush().then((art) => { if (alive !== mine) return; mine.hand = window.Light.touch(host, portrait(st, art), mine.solved ? "done" : "ask"); })
      .catch(() => { host.remove(); body.classList.remove("has-art"); if (alive === mine) alive = null; });
  }
  const all = () => store.progress();
  const doneSet = () => new Set((all()[topic.id] || {}).done || []);
  function mark(i, originEl) {
    const a = all(); const d = new Set((a[topic.id] || {}).done || []);
    if (d.has(i)) return;
    d.add(i); a[topic.id] = { done: [...d].sort((x, y) => x - y) };
    store.setProgress(a);
    paintProgress(i);
    paintNext();
    const manifest = window.COURSE_STAGE_POINTS && window.COURSE_STAGE_POINTS[topic.id];
    const canonical = manifest && manifest[i];
    const authored = stages[i].points;
    const pts = Number.isSafeInteger(canonical) && canonical >= 0 ? canonical :
      Number.isSafeInteger(authored) && authored >= 0 ? authored : (DEFAULT_POINTS[stages[i].type] || 5);
    if (window.Gamify) window.Gamify.award(pts);
    if (window.FX) window.FX.floatPoints(pts, root.querySelector("[data-gamify]"));
    if (window.Auth && typeof window.Auth.pushProgress === "function") void window.Auth.pushProgress(topic.id, [...d]);
    if (stages[i].id && window.Auth && typeof window.Auth.pushStableProgress === "function") void window.Auth.pushStableProgress(topic.id, stages[i].id);
    say("Lesson " + (i + 1), "is lit in your sky.");
    const mine = stages.map((s, k) => (s.mi === stages[i].mi ? k : -1)).filter((k) => k >= 0);
    if (window.FX && mine.every((k) => d.has(k))) window.FX.moduleDone(navEl.querySelectorAll(".spine__mod")[stages[i].mi]);
  }
  const pct = () => Math.max(0, Math.min(100, Math.round((100 * doneSet().size) / N)));

  const topicById = window.TOPIC_BY_ID || Object.fromEntries((window.TOPIC_META || []).map((item) => [item.id, item]));
  const prerequisites = (meta.prerequisites || []).map((id) => topicById[id]).filter(Boolean);
  const prerequisiteHTML = prerequisites.length
    ? prerequisites.map((item) => '<a href="/lab/' + encodeURIComponent(item.slug) + '/">' + esc(item.shortTitle || item.title) + "</a>").join(", ")
    : "None. Start here.";

  root.innerHTML =
    '<section class="course-main is-empty">' +
      '<header class="course-head">' +
        headLine(topic.title, '<span class="course-head__side"><span class="gamify" data-gamify></span>' +
          '<button class="course-list" id="cList" type="button" aria-haspopup="dialog"><span class="course-list__mod" id="cMod"></span><span class="course-list__n" id="cPctL"></span>All lessons</button></span>') +
        '<nav class="course-nav spine" id="cNav" aria-label="Lessons of this course"></nav>' +
        '<div class="progress visually-hidden" id="cProgress" role="progressbar" aria-label="Course completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="progress__bar" id="cBar"></div></div>' +
      "</header>" +
      '<div class="stage" id="cStage"></div>' +
      '<footer class="course-foot">' +
        '<button class="btn btn--quiet course-back" id="cPrev" type="button" aria-keyshortcuts="Alt+ArrowLeft" title="Alt and the left arrow">Back</button>' +
        '<span class="course-foot__pos" id="cPos"></span>' +
        '<p class="course-turn" id="cTurn" role="status"></p>' +
        '<p class="course-lit" id="cLit" role="status"></p>' +
        '<span class="course-foot__then" id="cThen" aria-hidden="true"></span>' +
        '<button class="btn" id="cNext" type="button" aria-keyshortcuts="Enter Alt+ArrowRight" title="Enter">Next</button>' +
      "</footer>" +
    "</section>";

  const navEl = root.querySelector("#cNav");
  const stageEl = root.querySelector("#cStage");
  const prevBtn = root.querySelector("#cPrev");
  const nextBtn = root.querySelector("#cNext");
  const turnEl = root.querySelector("#cTurn");
  const litEl = root.querySelector("#cLit");
  const thenEl = root.querySelector("#cThen");
  stageEl.append(waits);

  let quiet = 0;
  function say(name, rest) {
    clearTimeout(quiet);
    const b = el("b"); b.textContent = name;
    litEl.replaceChildren(b, " " + rest);
    litEl.classList.add("is-on");
    quiet = setTimeout(() => { litEl.classList.remove("is-on"); quiet = setTimeout(() => litEl.replaceChildren(), 400); }, 5200);
  }

  function paintProgress(fresh) {
    const percent = pct(), done = doneSet();
    root.querySelector("#cBar").style.width = percent + "%";
    root.querySelector("#cPctL").textContent = done.size + " of " + N;
    root.querySelector("#cProgress").setAttribute("aria-valuenow", String(percent));
    navEl.querySelectorAll(".spine__seg").forEach((seg, i) => {
      seg.classList.toggle("is-done", done.has(i));
      seg.classList.toggle("is-new", i === fresh);
      seg.setAttribute("aria-label", "Lesson " + (i + 1) + ", " + stages[i].title + (done.has(i) ? ", done" : ""));
    });
    navEl.querySelectorAll(".course-nav__mod").forEach((node) => {
      const mi = +node.dataset.mi;
      const idxs = stages.map((s, i) => (s.mi === mi ? i : -1)).filter((i) => i >= 0);
      const got = idxs.filter((i) => done.has(i)).length;
      node.setAttribute("aria-label", node.title + ", " + got + " of " + idxs.length + " done");
      node.classList.toggle("is-done", got === idxs.length);
    });
  }

  let reading = null, settle = () => {};
  function buildNav() {
    reading = el("p", "spine__say"); reading.setAttribute("aria-hidden", "true");
    topic.modules.forEach((m, mi) => {
      const box = el("div", "spine__mod"), segs = el("div", "spine__segs");
      const firstIdx = stages.findIndex((s) => s.mi === mi), count = stages.filter((s) => s.mi === mi).length;
      box.style.setProperty("--n", count);
      if (N > 40) navEl.classList.add("is-long");
      for (let i = firstIdx; i < firstIdx + count; i++) {
        const seg = el("button", "spine__seg", '<i aria-hidden="true"></i>'); seg.type = "button"; seg.dataset.i = i; seg.tabIndex = -1;
        segs.append(seg);
      }
      const node = el("button", "course-nav__mod", '<span class="course-nav__name">' + esc(m.title).replace(/^(\d+)(.*)$/s, "$1<span>$2</span>") + "</span>");
      node.type = "button"; node.dataset.mi = mi; node.title = m.title;
      node.addEventListener("click", () => { if (!scrubbed) go(firstIdx); scrubbed = false; });
      box.append(segs, node);
      navEl.append(box);
    });
    navEl.append(reading);
    let wide = 0;
    const names = [...navEl.querySelectorAll(".course-nav__name")];
    settle = () => {
      navEl.classList.remove("is-tight");
      navEl.classList.toggle("is-tight", names.some((name) => name.scrollWidth > name.clientWidth + 1));
      const said = names.map((name) => name.getBoundingClientRect()), own = names.findIndex((name) => name.parentElement.classList.contains("is-current")), mine = own < 0 ? null : said[own];
      names.forEach((name, k) => name.parentElement.classList.toggle("is-under", Boolean(mine) && k !== own && said[k].left < mine.right + 8 && said[k].right > mine.left - 8));
    };
    new ResizeObserver(() => { if (navEl.clientWidth !== wide) { wide = navEl.clientWidth; reading.style.transform = ""; settle(); } }).observe(navEl);
    document.fonts.ready.then(settle);
  }

  let scrubbed = false;
  function segAt(x) {
    const segs = [...navEl.querySelectorAll(".spine__seg")];
    let best = null, gap = Infinity;
    for (const seg of segs) { const r = seg.getBoundingClientRect(), d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0; if (d < gap) { gap = d; best = seg; } }
    return best;
  }
  function readSeg(seg) {
    navEl.querySelectorAll(".is-read").forEach((node) => node.classList.remove("is-read"));
    navEl.classList.toggle("is-reading", !!seg);
    if (!seg) return;
    seg.classList.add("is-read");
    const i = +seg.dataset.i, box = navEl.getBoundingClientRect(), r = seg.getBoundingClientRect();
    reading.innerHTML = "<b>" + (i + 1) + "</b> " + setting(stages[i].title, false) + " <span>" + KIND[stages[i].type].toLowerCase() + "</span>";
    const room = box.width - reading.offsetWidth;
    reading.style.transform = "translateX(" + Math.max(0, Math.min(room, r.left - box.left)).toFixed(1) + "px)";
  }
  function wireNav() {
    navEl.addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; readSeg(e.target.closest(".spine__seg")); });
    navEl.addEventListener("pointerleave", () => { if (!drag) readSeg(null); });
    navEl.addEventListener("focusin", (e) => readSeg(e.target.closest(".spine__seg")));
    navEl.addEventListener("focusout", () => { if (!drag) readSeg(null); });
    navEl.addEventListener("click", (e) => { const seg = e.target.closest(".spine__seg"); if (seg && !scrubbed) go(+seg.dataset.i); if (seg) scrubbed = false; });
    navEl.addEventListener("keydown", (e) => {
      const seg = e.target.closest(".spine__seg");
      if (!seg || e.altKey) return;
      const i = +seg.dataset.i, to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: N - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = navEl.querySelector('.spine__seg[data-i="' + Math.max(0, Math.min(N - 1, to)) + '"]');
      seg.tabIndex = -1; next.tabIndex = 0; next.focus();
    });
    let drag = null;
    navEl.addEventListener("pointerdown", (e) => { if (e.button) return; scrubbed = false; drag = { id: e.pointerId, x: e.clientX, on: false }; });
    navEl.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on && Math.abs(e.clientX - drag.x) < 8) return;
      if (!drag.on) { drag.on = true; try { navEl.setPointerCapture(e.pointerId); } catch {} }
      readSeg(segAt(e.clientX));
    });
    const drop = (e, land) => {
      if (!drag || e.pointerId !== drag.id) return;
      const was = drag; drag = null;
      if (!was.on) return;
      const seg = segAt(e.clientX);
      readSeg(null); scrubbed = true;
      setTimeout(() => { scrubbed = false; }, 60);
      if (land && seg) go(+seg.dataset.i);
    };
    steady(navEl, () => Boolean(drag && drag.on));
    navEl.addEventListener("pointerup", (e) => drop(e, true));
    navEl.addEventListener("pointercancel", (e) => drop(e, false));
  }

  function renderNav(current) {
    if (!navEl.childElementCount) { buildNav(); wireNav(); }
    navEl.querySelectorAll(".course-nav__mod").forEach((node) => {
      const here = +node.dataset.mi === stages[current].mi;
      node.classList.toggle("is-current", here);
      if (here) node.setAttribute("aria-current", "step"); else node.removeAttribute("aria-current");
    });
    navEl.querySelectorAll(".spine__seg").forEach((seg, i) => {
      seg.classList.toggle("is-here", i === current);
      seg.tabIndex = i === current ? 0 : -1;
      if (i === current) seg.setAttribute("aria-current", "true"); else seg.removeAttribute("aria-current");
    });
    settle();
    paintProgress();
  }

  let sheet = null;
  function openList() {
    if (!sheet) {
      sheet = el("dialog", "sheet course-sheet"); sheet.setAttribute("aria-labelledby", "cSheetT");
      document.body.append(sheet);
      sheet.addEventListener("click", (e) => {
        if (e.target === sheet || e.target.closest(".iconbtn--close")) { sheet.close(); return; }
        const row = e.target.closest("[data-go]");
        if (row) { sheet.close(); go(+row.dataset.go); }
      });
    }
    const done = doneSet();
    sheet.innerHTML = '<div class="sheet__h"><h2 id="cSheetT">' + esc(topic.title) + '</h2><button class="iconbtn iconbtn--close" type="button" aria-label="Close"></button></div><div class="sheet__b">' +
      '<p class="course-sheet__facts">' + esc(meta.level) + ". Needs: " + prerequisiteHTML + "</p>" +
      '<ul class="course-sheet__can">' + (meta.outcomes || []).map((line) => "<li>" + esc(line) + "</li>").join("") + "</ul>" +
      topic.modules.map((m, mi) => "<h3>" + esc(m.title) + '</h3><ol class="course-sheet__rows">' + stages.map((s, i) => (s.mi !== mi ? "" :
        '<li><button type="button" data-go="' + i + '"' + (i === shown ? ' aria-current="step"' : "") + (done.has(i) ? ' class="is-done"' : "") + '><i aria-hidden="true"></i><span>' + setting(s.title, false) + "</span><small>" + KIND[s.type] + (done.has(i) ? ", done" : "") + "</small></button></li>")).join("") + "</ol>").join("") + "</div>";
    sheet.showModal();
    const here = sheet.querySelector('[aria-current="step"]');
    if (here) here.scrollIntoView({ block: "center" });
  }

  const refsOf = (mi) => (Array.isArray(topic.modules[mi].refs) ? topic.modules[mi].refs : []);
  function referencesOf(mi) {
    const refs = refsOf(mi);
    if (!refs.length) return [];
    return [el("section", "refs", "<h2>References</h2><ol>" + refs.map((ref, k) => '<li value="' + (Number(ref.n) || k + 1) + '">' + workOf(ref) + "</li>").join("") + "</ol>")];
  }
  const workOf = (ref) => ref.html || esc(ref.authors) + " (" + esc(ref.year) + "). " + (/^https:/.test(ref.href || "") ? '<a href="' + esc(ref.href) + '" rel="noopener">' + esc(ref.title) + "</a>" : esc(ref.title)) + ". <i>" + esc(ref.where || "") + "</i>.";
  function unfold(link, html) {
    const open = link.getAttribute("aria-expanded") === "true", block = link.closest("p, li, td, th, blockquote, .bk__t, summary") || link.parentElement, home = block.closest(".tablewrap") || block;
    stageEl.querySelectorAll(".cite__note").forEach((node) => node.remove());
    stageEl.querySelectorAll('[aria-expanded="true"]:is(.cite, .mx-ref)').forEach((node) => node.setAttribute("aria-expanded", "false"));
    if (open) return;
    link.setAttribute("aria-expanded", "true");
    const note = el("div", "cite__note", html); note.setAttribute("role", "note");
    if (home.matches("li")) home.append(note); else home.after(note);
    fitMaths();
  }
  function cite(link) {
    const key = link.dataset.ref || (link.getAttribute("href") || "").replace(/^#ref-/, ""), ref = refsOf(stages[shown].mi).find((item) => item.key === key);
    if (ref) unfold(link, workOf(ref));
    return Boolean(ref);
  }
  function recall(link) {
    const key = link.dataset.eq || (link.getAttribute("href") || "").replace(/^#eq-/, ""), box = [...stageEl.querySelectorAll(".mx--d")].find((node) => node.dataset.eq === key && !node.closest(".cite__note"));
    if (!box) return true;
    const r = box.getBoundingClientRect(), folded = box.closest("details:not([open])");
    if (!folded && link.getAttribute("aria-expanded") !== "true" && r.height && r.top > 64 && r.bottom < innerHeight - 84) { box.classList.remove("is-lit"); void box.offsetWidth; box.classList.add("is-lit"); }
    else unfold(link, box.outerHTML);
    return true;
  }
  const narrow = matchMedia("(max-width: 999.98px)");
  function seat(body, host) {
    const text = body.querySelector(".stage__text"), lines = text ? [...text.children].filter((node) => node.matches("p, .mx--d")) : [];
    if (narrow.matches && lines.length > 1) lines[1].after(host); else body.append(host);
  }
  narrow.addEventListener("change", () => { const body = stageEl.querySelector(".has-touch"), host = stageEl.querySelector(".stage__touch"); if (body && host) seat(body, host); });
  function fitMaths() {
    stageEl.querySelectorAll(".mx--d").forEach((box) => {
      box.style.removeProperty("--fit");
      const need = box.scrollWidth, have = box.clientWidth, number = box.querySelector(".mx__n"), rest = number ? number.offsetWidth + (parseFloat(getComputedStyle(box).columnGap) || 0) : 0;
      if (have && need > have + 1) box.style.setProperty("--fit", Math.max(0.72, Math.floor(10000 * (have - rest) / (need - rest)) / 10000).toFixed(4));
    });
    const words = narrow.matches ? [...stageEl.querySelectorAll("span.mx")] : [];
    for (const mx of words) mx.style.removeProperty("font-size");
    const fits = words.map((mx) => {
      const block = mx.closest("p, li, td, th, summary, .quiz__choice, .quiz__prompt, .bk__t") || mx.parentElement, s = getComputedStyle(block), have = block.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), need = (mx.closest(".mx-end") || mx).offsetWidth;
      return have > 0 && need > have ? Math.max(0.6, Math.floor(1000 * have / need) / 1000) : 0;
    });
    words.forEach((mx, i) => { if (fits[i]) mx.style.fontSize = fits[i] + "em"; });
  }

  const QUESTION = { quiz: 1, truefalse: 1, multi: 1, numeric: 1, fillblank: 1 };

  function guideHTML(st) {
    if (st.type === "read") {
      const html = st.html || "";
      return /<h2\b/i.test(html) ? html : '<h2 class="stage__h2">' + esc(st.title || "Lesson") + "</h2>" + html;
    }
    const title = '<h2 class="stage__h2">' + esc(st.title || "Question") + "</h2>";
    if (st.type === "fillblank") return title + (st.lead ? '<p class="quiz__prompt">' + st.lead + "</p>" : "");
    if (QUESTION[st.type]) return title + (/^\s*<(?:p|div|table|pre|ul|ol)\b/i.test(st.prompt) ? '<div class="quiz__prompt">' + para(st.prompt) + "</div>" : '<p class="quiz__prompt">' + st.prompt + "</p>");
    return title + (st.note ? para(st.note) : "");
  }

  const looked = new Set();
  function wordsAfter(st, i) {
    if (!st.after) return null;
    const words = dress(el("div", "stage__text stage__after", para(st.after)));
    words.hidden = !(doneSet().has(i) || looked.has(st.id));
    return words;
  }
  function arrive(words) { if (words && words.hidden) { if (words.told) words.told(); words.hidden = false; words.classList.add("is-new"); fitMaths(); } }
  function guessFor(words, look) {
    const when = look ? "Your guess, before you look" : "Your guess, before you run it", box = el("div", "guess", '<label><span class="visually-hidden">' + when + '</span><input type="text" maxlength="160" autocomplete="off" placeholder="' + when + '"></label>'), input = box.querySelector("input");
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (look) look(); else stageEl.querySelector(".cell__run").click(); } });
    if (look) { const open = el("button", "guess__look", "Look"); open.type = "button"; open.addEventListener("click", look); box.append(open); }
    words.told = () => { const said = input.value.trim(); box.remove(); if (said) words.prepend(el("p", "guess__said", "You said: <q>" + esc(said) + "</q>")); };
    return box;
  }
  function dress(node) {
    typeset(node);
    node.querySelectorAll("pre.py > code").forEach((code) => { code.innerHTML = window.Lab.highlight(code.textContent); });
    return node;
  }
  function reasons(rows, st) {
    if (!st.why && !st.whyHtml) return;
    rows.forEach((row, k) => { const html = rich(st, "why", k); if (html) row.append(typeset(el("span", "quiz__why", html))); });
  }

  function buildWork(st, i, { figsEl, outEl, side, tail }) {
    if (st.type === "code") {
      const words = wordsAfter(st, i), waits = Boolean(words && words.hidden), seen = () => { const held = Boolean(document.activeElement.closest(".guess")); looked.add(st.id); arrive(words); if (held) { words.tabIndex = -1; words.focus({ preventScroll: true }); } };
      const cell = window.Lab.makeCell({ code: st.code, title: (st.title || "python").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + ".py", said: st.note, first: st.first || null, from: FIRSTS, waits, onLook: seen, onRun: (node) => { mark(i, node); arrive(words); }, figsEl, outEl });
      if (words) tail.push(words);
      if (waits) { side.push(guessFor(words, st.first ? cell.look : null)); if (st.first && figsEl.dataset.draws) figsEl.dataset.draws = "look"; }
      return cell.el;
    }
    if (st.type === "interactive") return buildInteractive(st, i, figsEl);
    if (st.type === "conceptlab") return buildConceptLab(st, i);
    if (st.type === "codechallenge") return buildCodeChallenge(st, i, figsEl, outEl, side);
    if (st.type === "case") return buildCase(st, i);
    if (st.type === "match") return buildMatch(st, i);
    if (QUESTION[st.type]) return buildQuestion(st, i);
    return null;
  }

  function recordSkills(st, correct, hinted) {
    if (!window.Auth || typeof window.Auth.recordSkillAttempt !== "function") return;
    for (const skillId of st.skillIds || []) void window.Auth.recordSkillAttempt(skillId, topic.id + ":" + st.id, { correct, hinted });
  }

  function buildCodeChallenge(st, i, figsEl, outEl, side) {
    const wrap = el("div", "challenge-cell");
    const feedback = el("div", "quiz__feedback"); feedback.setAttribute("role", "status");
    const hint = el("button", "btn btn--quiet quiz__hint", "Reveal hint 1"); hint.type = "button"; hint.dataset.plain = "";
    let hintIndex = 0, hinted = false, tries = 0;
    const answer = st.solution ? el("div", "challenge-answer") : null, ask = answer ? el("button", "btn btn--quiet challenge-ask", "Show a solution") : null;
    if (ask) {
      ask.type = "button"; ask.dataset.plain = ""; ask.hidden = true; answer.hidden = true; ask.setAttribute("aria-expanded", "false");
      answer.innerHTML = '<p class="challenge-answer__t">One solution. Yours may be another.</p><pre class="cell__hl"></pre>';
      answer.querySelector("pre").innerHTML = window.Lab.listing(st.solution.replace(/^\n+|\s+$/g, ""));
      ask.addEventListener("click", () => { answer.hidden = !answer.hidden; ask.setAttribute("aria-expanded", String(!answer.hidden)); ask.textContent = answer.hidden ? "Show a solution" : "Hide the solution"; });
    }
    const cell = window.Lab.makeCell({
      code: st.starter,
      title: "graded_challenge.py",
      figsEl, outEl,
      prepareCode: (code) => `${code}\n\n# Deterministic local grader\n${st.tests}`,
      onResult: (ok, button) => {
        recordSkills(st, ok, hinted);
        feedback.className = "quiz__feedback " + (ok ? "ok" : "err");
        feedback.innerHTML = ok ? "<b>Correct.</b> " + rich(st, "success") : "Not yet. Read the message, change one line, run again.";
        if (ok) { mark(i, button); hint.disabled = true; } else tries++;
        if (ask && (ok || tries >= 3)) ask.hidden = false;
      },
    });
    hint.addEventListener("click", () => {
      hinted = true;
      const hints = st.hints || [];
      feedback.className = "quiz__feedback hint";
      feedback.innerHTML = "Hint: " + (hints[hintIndex] ? rich(st, "hints", hintIndex) : "Compare each required variable with the task statement."); typeset(feedback);
      hintIndex = Math.min(hints.length, hintIndex + 1);
      hint.textContent = hintIndex < hints.length ? `Reveal hint ${hintIndex + 1}` : "All hints shown";
      if (hintIndex >= hints.length) hint.disabled = true;
    });
    const row = el("div", "quiz__actions"); row.append(hint); if (ask) row.append(ask);
    side.push(row, feedback); wrap.append(cell.el); if (answer) wrap.append(answer);
    return wrap;
  }

  function buildConceptLab(st, i) {
    const lab = el("div", "concept-lab");
    const id = `concept_${topic.id}_${i}`;
    lab.innerHTML = '<label class="control" for="' + id + '"><span class="control__label">' + esc(st.param.label) + ' <b class="control__val"></b></span>' +
      '<input class="control__range" id="' + id + '" type="range" min="' + st.param.min + '" max="' + st.param.max + '" step="' + st.param.step + '" value="' + st.param.value + '"></label>' +
      '<svg class="concept-lab__plot" viewBox="0 0 640 260" role="img" aria-labelledby="' + id + '_title ' + id + '_desc"><title id="' + id + '_title">Live ' + esc(st.title) + '</title><desc id="' + id + '_desc">A curve that updates when the control changes.</desc><path class="concept-lab__axis" d="M44 218H620M44 18V218"></path><path class="concept-lab__curve"></path><circle class="concept-lab__point" r="6"></circle></svg>' +
      '<p class="concept-lab__readout" role="status"></p><button class="btn btn--gold concept-lab__complete" type="button">Record insight</button>';
    const range = lab.querySelector("input"), value = lab.querySelector(".control__val"), curve = lab.querySelector(".concept-lab__curve"), point = lab.querySelector(".concept-lab__point"), readout = lab.querySelector(".concept-lab__readout");
    const update = () => {
      const v = Number(range.value), lo = Number(range.min), hi = Number(range.max), normalized = (v - lo) / Math.max(1e-9, hi - lo);
      value.textContent = range.value;
      const points = Array.from({ length: 81 }, (_, k) => {
        const x = k / 80, center = 0.18 + 0.64 * normalized;
        const y = st.kind === "ar" || st.kind === "garch" ? Math.pow(Math.max(0, 1 - x), 0.35 + 3 * (1 - normalized)) : Math.exp(-Math.pow((x - center) / (0.11 + 0.13 * (1 - normalized)), 2));
        return [44 + 576 * x, 218 - 178 * y];
      });
      curve.setAttribute("d", points.map((p, k) => (k ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" "));
      const chosen = points[Math.round(normalized * 80)]; point.setAttribute("cx", chosen[0]); point.setAttribute("cy", chosen[1]);
      readout.textContent = `${st.param.label}: ${range.value}. ${st.insight}`;
    };
    range.addEventListener("input", update); update();
    lab.querySelector("button").addEventListener("click", (event) => { mark(i, event.currentTarget); event.currentTarget.textContent = "Insight recorded ✓"; event.currentTarget.disabled = true; });
    return lab;
  }

  const choiceRow = (inner, n) => '<kbd aria-hidden="true">' + n + "</kbd>" + inner;

  function buildCase(st, i) {
    const box = el("div", "case-study"), past = el("ol", "case-study__past"), now = el("div", "case-study__now");
    let step = 0, clean = true;
    past.hidden = true; box.append(past, now);
    const renderStep = () => {
      const current = st.steps[step];
      now.innerHTML = '<p class="case-study__step">Decision ' + (step + 1) + " of " + st.steps.length + "</p><h3>" + rich(current, "prompt") + '</h3><div class="quiz__choices">' + current.choices.map((choice, index) => '<button class="quiz__choice case-study__choice" type="button" data-answer="' + index + '">' + choiceRow("<span>" + rich(current, "choices", index) + "</span>", index + 1) + "</button>").join("") + '</div><div class="quiz__feedback" role="status"></div>';
      typeset(now);
      let settled = false;
      now.querySelectorAll("button").forEach((button) => button.addEventListener("click", () => {
        if (settled) return;
        const picked = Number(button.dataset.answer), ok = picked === current.answer;
        if (!ok) clean = false;
        const fb = now.querySelector(".quiz__feedback"); fb.className = "quiz__feedback " + (ok ? "ok" : "err"); fb.innerHTML = ok ? rich(current, "explain") : (current.why || current.whyHtml) && rich(current, "why", picked) || "That action is not defensible here. Choose again."; typeset(fb);
        if (!ok) { button.classList.add("is-out"); recordSkills(st, false, false); return; }
        settled = true;
        const held = box.contains(document.activeElement);
        box.classList.add("is-solved"); button.classList.add("is-correct");
        now.querySelectorAll("button").forEach((other) => { other.disabled = true; });
        setTimeout(() => {
          step++;
          box.classList.remove("is-solved");
          past.hidden = false;
          past.append(typeset(el("li", "", '<p class="case-study__asked">' + rich(current, "prompt") + '</p><p class="case-study__chose">' + rich(current, "choices", current.answer) + '</p><p class="case-study__so">' + rich(current, "explain") + "</p>")));
          if (step < st.steps.length) { renderStep(); if (held && (document.activeElement === document.body || !document.activeElement)) now.querySelector("button").focus({ preventScroll: true }); }
          else { recordSkills(st, true, !clean); mark(i, button); now.innerHTML = '<div class="case-study__complete" role="status"><h3>Case resolved</h3></div>'; }
        }, 620);
      }));
    };
    renderStep(); return box;
  }

  function buildMatch(st, i) {
    const box = el("div", "match-lab"), rights = st.pairs.map((pair) => pair.right).slice().reverse(), shows = new Map(st.pairs.map((pair) => [pair.right, rich(pair, "right")]));
    const choices = '<option value="">Choose the evidence</option>' + rights.map((right) => '<option value="' + esc(right) + '">' + esc(right) + "</option>").join("");
    box.innerHTML = '<div class="match-lab__rows">' + st.pairs.map((pair, index) =>
      '<label class="match-lab__left"><span>' + rich(pair, "left") + '</span><em class="match-lab__said" aria-hidden="true">Choose the evidence</em><select data-match="' + index + '">' + choices + '</select><i class="match-lab__pin" aria-hidden="true"></i></label>' +
      '<div class="match-lab__right" data-right="' + index + '" aria-hidden="true"><i class="match-lab__pin"></i><span>' + shows.get(rights[index]) + "</span></div>").join("") +
      '<svg class="match-lab__wires" aria-hidden="true"></svg></div><div class="quiz__actions"><button class="btn" type="button">Check map</button></div><div class="quiz__feedback" role="status"></div>';
    const field = box.querySelector(".match-lab__rows"), wires = box.querySelector(".match-lab__wires"), selects = [...box.querySelectorAll("select")], ends = [...box.querySelectorAll(".match-lab__right")];
    const rowOf = (index) => selects[index].closest("label"), landed = (index) => rights.indexOf(selects[index].value);
    const lines = selects.map(() => { const path = document.createElementNS(SVG, "path"); path.setAttribute("pathLength", "1"); wires.append(path); return path; }), loose = document.createElementNS(SVG, "path");
    loose.setAttribute("class", "is-loose"); wires.append(loose);
    const pin = (host) => { const a = host.querySelector(".match-lab__pin").getBoundingClientRect(), o = field.getBoundingClientRect(); return [a.left + a.width / 2 - o.left, a.top + a.height / 2 - o.top]; };
    const bend = (a, b) => { const pull = Math.max(24, Math.abs(b[0] - a[0]) * 0.46); return "M" + a.map((v) => v.toFixed(1)).join(" ") + "C" + (a[0] + pull).toFixed(1) + " " + a[1].toFixed(1) + " " + (b[0] - pull).toFixed(1) + " " + b[1].toFixed(1) + " " + b.map((v) => v.toFixed(1)).join(" "); };
    let armed = null;
    function paint() {
      const wired = getComputedStyle(wires).display !== "none";
      selects.forEach((select, index) => {
        const to = landed(index), row = rowOf(index);
        row.classList.toggle("is-set", to >= 0); row.querySelector(".match-lab__said").textContent = select.value || "Choose the evidence";
        row.classList.toggle("is-armed", Boolean(armed) && armed.side === "left" && armed.index === index);
        lines[index].setAttribute("class", to < 0 ? "" : "is-on" + (row.classList.contains("is-out") ? " is-out" : ""));
        if (wired && to >= 0) lines[index].setAttribute("d", bend(pin(row), pin(ends[to]))); else lines[index].removeAttribute("d");
      });
      ends.forEach((end, index) => { end.classList.toggle("is-set", selects.some((_, k) => landed(k) === index)); end.classList.toggle("is-armed", Boolean(armed) && armed.side === "right" && armed.index === index); });
      if (!armed || !armed.at) loose.removeAttribute("d");
      else loose.setAttribute("d", armed.side === "left" ? bend(pin(rowOf(armed.index)), armed.at) : bend(armed.at, pin(ends[armed.index])));
    }
    function join(index, to) {
      selects.forEach((select, k) => { if (k !== index && rights.indexOf(select.value) === to) { select.value = ""; rowOf(k).classList.remove("is-out"); } });
      selects[index].value = rights[to]; rowOf(index).classList.remove("is-out");
      armed = null; paint();
    }
    selects.forEach((select, index) => select.addEventListener("change", () => { rowOf(index).classList.remove("is-out"); if (landed(index) >= 0) join(index, landed(index)); else paint(); }));
    const where = (e) => { const o = field.getBoundingClientRect(); return [e.clientX - o.left, e.clientY - o.top]; };
    const under = (e) => { const node = document.elementFromPoint(e.clientX, e.clientY), left = node && node.closest(".match-lab__left"), right = node && node.closest(".match-lab__right"); return left && box.contains(left) ? { side: "left", index: +left.querySelector("select").dataset.match } : right && box.contains(right) ? { side: "right", index: +right.dataset.right } : null; };
    const meet = (a, b) => (a && b && a.side !== b.side ? join(a.side === "left" ? a.index : b.index, a.side === "left" ? b.index : a.index) || true : false);
    field.addEventListener("pointerdown", (e) => {
      if (e.button || box.classList.contains("is-solved") || getComputedStyle(wires).display === "none") return;
      const hit = under(e);
      if (!hit) { armed = null; paint(); return; }
      e.preventDefault();
      if (hit.side === "left") selects[hit.index].focus({ preventScroll: true });
      if (meet(armed, hit)) return;
      armed = { ...hit, at: where(e), pulled: true }; paint();
    });
    box.addEventListener("pointermove", (e) => { if (!armed) return; const over = under(e); armed.at = over && over.side !== armed.side ? pin(over.side === "left" ? rowOf(over.index) : ends[over.index]) : where(e); paint(); });
    box.addEventListener("pointerup", (e) => { if (!armed || !armed.pulled) return; armed.pulled = false; meet(armed, under(e)); });
    box.addEventListener("pointercancel", () => { if (armed && armed.pulled) { armed = null; paint(); } });
    steady(field, () => Boolean(armed && armed.pulled));
    box.addEventListener("keydown", (e) => { if (e.key === "Escape" && armed) { armed = null; paint(); } });
    new ResizeObserver(paint).observe(field);
    box.querySelector("button").addEventListener("click", (event) => {
      const fb = box.querySelector(".quiz__feedback");
      if (selects.some((select) => !select.value)) { fb.className = "quiz__feedback hint"; fb.textContent = "Choose evidence for every role first."; return; }
      const ok = selects.every((select, index) => select.value === st.pairs[index].right);
      recordSkills(st, ok, false);
      selects.forEach((select, index) => rowOf(index).classList.toggle("is-out", select.value !== st.pairs[index].right));
      fb.className = "quiz__feedback " + (ok ? "ok" : "err"); fb.innerHTML = ok ? "<b>Correct.</b> Each claim has its evidence." : "Not yet. The amber ones are in the wrong place.";
      if (ok) { box.classList.add("is-solved"); mark(i, event.currentTarget); event.currentTarget.disabled = true; }
      paint();
    });
    return box;
  }

  const FIRSTS = "/assets/data/courses/" + encodeURIComponent(topic.id) + "/first/", saver = Boolean(navigator.connection && navigator.connection.saveData);
  const decimals = (step) => { const t = String(step); return t.includes(".") ? t.length - t.indexOf(".") - 1 : 0; };
  function buildInteractive(st, i, figsEl) {
    const first = st.first || null, drawn = Boolean(first && first.sheets), cell = el("div", "cell cell--interactive" + (drawn ? " has-first" : ""));
    const params = {}; st.params.forEach((p) => (params[p.name] = p.value));
    const bar = el("div", "cell__bar", '<button class="cell__run btn" type="button">Launch</button><p class="cell__idle">' + (drawn ? "Worked out before you came. Drag a slider." : first && first.out ? "Worked out before you came. Launch makes it live." : "Python starts in this page.") + "</p>"), idle = bar.querySelector(".cell__idle");
    const controls = el("div", "interactive__controls");
    const out = el("div", "cell__out"), figs = figsEl || el("div", "cell__figs"), spots = [];
    st.params.forEach((p, j) => {
      const row = el("label", "control", '<span class="control__label"><span>' + rich(p, "label") + '</span> <b class="control__val"></b></span>' +
        '<input class="control__range" type="range" min="' + p.min + '" max="' + p.max + '" step="' + p.step + '" value="' + p.value + '">');
      const range = row.querySelector(".control__range"), val = row.querySelector(".control__val"), places = decimals(p.step), said = (v) => Number(v).toFixed(places).replace("-", "\u2212");
      const paint = () => { val.textContent = said(range.value); range.style.setProperty("--v", ((range.value - p.min) / (p.max - p.min)).toFixed(4)); };
      paint();
      if (drawn) { const spot = el("small", "control__at"); spot.setAttribute("aria-hidden", "true"); row.append(spot); spots.push((v) => { spot.textContent = v === null || said(v) === said(range.value) ? "" : "picture at " + said(v); }); }
      range.addEventListener("input", () => { params[p.name] = parseFloat(range.value); paint(); if (drawn && !launched) nearest(j); schedule(); });
      controls.appendChild(row);
    });
    const stand = el("div", "interactive__stand"), words = wordsAfter(st, i); stand.append(figs, bar);
    cell.append(controls, stand, out); if (words) cell.append(words);
    const runBtn = bar.querySelector(".cell__run");
    let launched = false, running = false, pending = false, asked = false, gone = false, refocus = false, standing = null, find = null, turn = 0;
    const render = () => st.template.replace(/\{\{(\w+)\}\}/g, (_, k) => params[k]);
    function begin() {
      if (first.out) window.Lab.tell(out, first.out);
      standing = window.Lab.stand(figs, first, FIRSTS);
      standing.shown.then((there) => { if (!there && !launched && !figs.dataset.shown) { cell.classList.remove("has-first"); figs.replaceChildren(); out.replaceChildren(); idle.textContent = "Python starts in this page."; } });
      if (first.frames) { find = window.Lab.pictures(standing, first); find.catch(() => { find = null; }); }
    }
    async function nearest(j) {
      const mine = ++turn, at = find && await find.catch(() => null);
      if (mine !== turn || launched) return;
      const got = at && at(st.params, j, params[st.params[j].name]);
      if (got && figs.dataset.shown !== String(got.k)) { figs.dataset.shown = got.k; window.Lab.renderFigs(figs, [got.picture()]); window.Lab.tell(out, got.out || ""); }
      spots.forEach((spot, k) => spot(got && k === j ? got.value : st.params[k].value));
      idle.textContent = gone ? "Python did not load. The pictures are stored ones." : saver ? "Nearest stored picture. Launch makes it live." : (at ? "Nearest stored picture. " : "") + "Python is loading.";
    }
    const loud = () => { asked = true; refocus = document.activeElement === runBtn; cell.classList.add("is-asked", "is-running"); runBtn.disabled = true; runBtn.textContent = "Running…"; runBtn.setAttribute("aria-busy", "true"); };
    async function exec(quietly = false) {
      running = true;
      const opening = !launched;
      if (opening) { if (!quietly) loud(); window.Lab.seat(bar); await window.Lab.breath(); }
      const ok = await window.Lab.run(render, { out, figs, said: st.note, keep: !opening || drawn, sheet: standing && standing.sheet, ...(drawn ? { lost: () => { gone = true; idle.textContent = "Python did not load. The pictures are stored ones."; } } : {}) });
      if (opening) { asked = false; runBtn.disabled = false; runBtn.textContent = "Launch"; runBtn.removeAttribute("aria-busy"); cell.classList.remove("is-running", "is-asked"); }
      if (refocus && document.activeElement === document.body) runBtn.focus();
      refocus = running = false;
      if (ok && !launched) { launched = true; gone = false; cell.classList.add("is-live"); if (drawn) { idle.textContent = "Python draws every step now."; spots.forEach((spot) => spot(null)); } runBtn.className = "cell__run cell__again"; runBtn.textContent = "Re-run"; mark(i, runBtn); arrive(words); }
      if (pending) { pending = false; requestAnimationFrame(() => setTimeout(() => { if (!running) exec(); })); }
    }
    function schedule() { if (!launched) { if (!drawn || gone || saver) return; if (running) pending = true; else exec(true); return; } if (running) { pending = true; return; } if (schedule.held) return; schedule.held = true; requestAnimationFrame(() => setTimeout(() => { schedule.held = false; if (running) pending = true; else exec(); })); }
    runBtn.addEventListener("click", () => { if (!running) exec(); else if (!launched && !asked) loud(); });
    if (drawn) window.Lab.later(begin); else if (first && first.out) window.Lab.later(() => window.Lab.tell(out, first.out));
    return cell;
  }

  function parseNumeric(value) {
    let text = String(value).trim().replace(/\u2212/g, "-").replace(/\s+/g, "");
    if (!text) return null;
    const commas = (text.match(/,/g) || []).length;
    if (commas === 1 && !text.includes(".")) text = text.replace(",", ".");
    else if (commas) return null;
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  function grade(st, root, name) {
    if (st.type === "numeric") {
      const raw = root.querySelector(".q-num").value || "";
      if (!raw.trim()) return { empty: true };
      const value = parseNumeric(raw);
      if (value == null) return { invalid: true };
      const absolute = Number.isFinite(st.tol) && st.tol >= 0 ? st.tol : 0;
      const relative = Number.isFinite(st.rtol) && st.rtol >= 0 ? st.rtol : 0;

      const tolerance = Math.max(absolute, relative * Math.abs(st.answer), Number.EPSILON * Math.max(1, Math.abs(st.answer)) * 8);
      return { ok: Number.isFinite(st.answer) && Math.abs(value - st.answer) <= tolerance };
    }
    if (st.type === "fillblank") {
      const raw = root.querySelector(".q-blank").value;
      if (!raw.trim()) return { empty: true };
      return { ok: new Set((st.accept || []).map(normTxt)).has(normTxt(raw)) };
    }
    if (st.type === "multi") {
      const picked = [...root.querySelectorAll('input[name="' + name + '"]:checked')].map((e) => +e.value).sort((a, b) => a - b);
      if (!picked.length) return { empty: true };
      const ans = [...(st.answers || [])].sort((a, b) => a - b);
      return { ok: picked.length === ans.length && picked.every((v, k) => v === ans[k]) };
    }
    const sel = root.querySelector('input[name="' + name + '"]:checked');
    if (!sel) return { empty: true };
    if (st.type === "truefalse") return { ok: (sel.value === "true") === !!st.answer, sel };
    return { ok: +sel.value === st.answer, sel };
  }

  function emptyMsg(t) {
    return t === "numeric" ? "Enter a number." : t === "fillblank" ? "Type the missing term."
      : t === "multi" ? "Select all that apply first." : "Pick an answer first.";
  }
  function wrongMsg(st, r) {
    if (r.invalid) return "That is not a number yet. Use digits, with a point or a comma.";
    if ((st.why || st.whyHtml) && r.sel && rich(st, "why", +r.sel.value)) return rich(st, "why", +r.sel.value);
    if (st.type === "multi") return "Some are right, some are not. Try again.";
    return "Not quite. Try again.";
  }
  function markCorrect(st, root, name) {
    const tag = (v) => { const c = root.querySelector('input[name="' + name + '"][value="' + v + '"]'); if (c && c.closest(".quiz__choice")) c.closest(".quiz__choice").classList.add("is-correct"); };
    if (st.type === "quiz") tag(st.answer);
    else if (st.type === "truefalse") tag(st.answer ? "true" : "false");
    else if (st.type === "multi") (st.answers || []).forEach(tag);
  }

  function buildQuestion(st, i) {
    const q = el("div", "quiz quiz--" + st.type);
    const name = "q_" + topic.id + "_" + i;
    const rows = (items) => '<fieldset class="quiz__fieldset"><legend class="visually-hidden">' + esc(st.title || "Question") + ' answer choices</legend><div class="quiz__choices">' +
      items.map((it, k) => '<label class="quiz__choice"><input type="' + (st.type === "multi" ? "checkbox" : "radio") +
        '" name="' + name + '" value="' + it.v + '">' + choiceRow("<span>" + it.html + "</span>", k + 1) + "</label>").join("") + "</div></fieldset>";
    let inputHTML = "";
    if (st.type === "quiz" || st.type === "multi") inputHTML = rows(st.choices.map((c, k) => ({ v: k, html: rich(st, "choices", k) })));
    else if (st.type === "truefalse") inputHTML = rows([{ v: "true", html: "True" }, { v: "false", html: "False" }]);
    else if (st.type === "numeric") inputHTML = '<div class="q-numwrap"><input class="q-num" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" size="4" placeholder="0" aria-label="Your numeric answer">' + (st.unit ? '<span class="q-unit">' + esc(st.unit) + "</span>" : "") + "</div>";
    else if (st.type === "fillblank") { const parts = String(st.prompt).split("___"); inputHTML = '<p class="q-fill">' + (parts[0] || "") + '<input class="q-blank" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Fill in the blank">' + (parts.slice(1).join("___")) + "</p>"; }

    q.innerHTML = inputHTML +
      '<div class="quiz__actions"><button class="quiz__check btn" type="button">Check</button><button class="quiz__hint btn btn--quiet" type="button" data-plain>Hint</button></div>' +
      '<div class="quiz__feedback" role="status"></div>';
    const fb = q.querySelector(".quiz__feedback");
    const checkBtn = q.querySelector(".quiz__check");
    let hinted = false, given = 0;
    const hintBtn = q.querySelector(".quiz__hint"), hints = (st.hints || []).length ? st.hints.map((_, k) => rich(st, "hints", k)) : st.hint ? [rich(st, "hint")] : [];
    if (hints.length) hintBtn.addEventListener("click", () => {
      hinted = true; fb.className = "quiz__feedback hint"; fb.innerHTML = hints[Math.min(given, hints.length - 1)]; typeset(fb);
      given++; if (given < hints.length) hintBtn.textContent = "Another hint"; else if (hints.length > 1) hintBtn.textContent = "Last hint again";
    });
    else hintBtn.remove();
    q.querySelectorAll('input[type="text"]').forEach((inp) => {
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); if (q.classList.contains("is-solved")) nextBtn.click(); else checkBtn.click(); } });
      const fit = () => { inp.style.width = inp.classList.contains("q-num") ? Math.max(1.4, inp.value.length + 0.15).toFixed(2) + "ch" : Math.max(9, inp.value.length + 1) + "ch"; };
      inp.addEventListener("input", fit); fit();
    });
    q.querySelectorAll('input[type="radio"], input[type="checkbox"]').forEach((inp) => inp.addEventListener("change", () => {
      const row = inp.closest(".quiz__choice"); if (row) row.classList.remove("is-out");
      if (fb.classList.contains("err") || fb.classList.contains("hint")) { fb.className = "quiz__feedback"; fb.textContent = ""; }
    }));

    checkBtn.addEventListener("click", () => {
      if (q.classList.contains("is-solved")) return;
      const r = grade(st, q, name);
      if (r.empty) { fb.className = "quiz__feedback hint"; fb.textContent = emptyMsg(st.type); return; }
      if (typeof r.ok === "boolean" && st.id && window.Auth && typeof window.Auth.recordMasteryAttempt === "function") {
        void window.Auth.recordMasteryAttempt(topic.id + ":" + st.id, { correct: r.ok, hinted });
      }
      if (typeof r.ok === "boolean") recordSkills(st, r.ok, hinted);
      if (r.ok) {
        fb.className = "quiz__feedback ok"; fb.innerHTML = "<p><b>Correct.</b> " + (st.explain || "") + "</p>"; typeset(fb);
        q.classList.add("is-solved"); markCorrect(st, q, name); reasons(q.querySelectorAll(".quiz__choice"), st);
        const acts = checkBtn.parentElement, held = acts.contains(document.activeElement);
        acts.hidden = true;
        if (alive && alive.solve) alive.solve();
        const foot = nextBtn.closest(".course-foot"), way = foot.getBoundingClientRect().bottom - fb.getBoundingClientRect().top;
        (matchMedia("(max-width: 767.98px)").matches && way < innerHeight - 140 ? foot : fb).scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        mark(i, checkBtn);
        if (held) nextBtn.focus({ preventScroll: true });
      } else {
        fb.className = "quiz__feedback err"; fb.innerHTML = wrongMsg(st, r); typeset(fb);
        if (r.sel) { const ch = r.sel.closest(".quiz__choice"); if (ch) ch.classList.add("is-out"); }
        if (window.FX) window.FX.wrong(q);
      }
    });
    return q;
  }

  const steady = (node, held) => node.addEventListener("touchmove", (e) => { if (held() && e.cancelable) e.preventDefault(); }, { passive: false });

  let pinned = null;
  function pin(node) {
    if (pinned) pinned.end();
    pinned = null;
    if (!node) return;
    const place = () => node.style.setProperty("--pin", Math.round(Math.min(96, innerHeight - node.offsetHeight - 108)) + "px"), watch = new ResizeObserver(place);
    node.classList.add("is-pinned"); watch.observe(node); addEventListener("resize", place);
    pinned = { end: () => { watch.disconnect(); removeEventListener("resize", place); } };
  }

  function wireResize(splitEl, handle) {
    const saved = store.guideWidth();
    let lastP = (saved >= 25 && saved <= 72) ? saved : splitEl.classList.contains("is-figure") ? 30 : matchMedia("(min-width: 1200px)").matches ? 36 : 46;
    if (saved >= 25 && saved <= 72) splitEl.style.setProperty("--guideW", saved + "%");
    const persist = () => { if (lastP >= 25 && lastP <= 72) store.setGuideWidth(lastP); };
    const set = (p) => {
      lastP = Math.max(25, Math.min(72, p));
      splitEl.style.setProperty("--guideW", lastP + "%");
      handle.setAttribute("aria-valuenow", Math.round(lastP));
      handle.setAttribute("aria-valuetext", Math.round(lastP) + "% guide width");
    };
    handle.setAttribute("tabindex", "0");
    handle.setAttribute("aria-label", "Resize guide and workspace panels");
    handle.setAttribute("aria-valuemin", "25");
    handle.setAttribute("aria-valuemax", "72");
    handle.setAttribute("aria-valuenow", Math.round(lastP));
    handle.setAttribute("aria-valuetext", Math.round(lastP) + "% guide width");
    handle.addEventListener("keydown", (e) => {
      const act = { ArrowLeft: () => set(lastP - 3), ArrowRight: () => set(lastP + 3), Home: () => set(25), End: () => set(72) }[e.key];
      if (!act) return;
      e.preventDefault();
      e.stopPropagation();
      act(); persist();
    });
    let dragging = false, raf = 0, lastX = 0;
    const apply = () => {
      raf = 0;
      const r = splitEl.getBoundingClientRect();
      set(((lastX - r.left) / r.width) * 100);
    };
    const move = (e) => { if (!dragging) return; lastX = e.clientX; if (!raf) raf = requestAnimationFrame(apply); };
    handle.addEventListener("pointerdown", (e) => { dragging = true; handle.classList.add("drag"); handle.setPointerCapture(e.pointerId); e.preventDefault(); });
    handle.addEventListener("pointermove", move);
    steady(handle, () => dragging);
    const endDrag = (e) => {
      dragging = false; handle.classList.remove("drag");
      persist();
      try { handle.releasePointerCapture(e.pointerId); } catch {}
    };
    handle.addEventListener("pointerup", endDrag);

    handle.addEventListener("pointercancel", endDrag);
  }

  let cur = 0;
  let shown = -1;
  let seen = -1;
  let returnTo = null;
  const ready = (mi) => !modular || Boolean(topic.modules[mi]._loaded);
  const advanceable = () => shown >= 0 && (cur === shown || ready(stages[cur].mi));
  let alive = null;
  let prefetchTimer = 0;
  let renderSeq = 0;
  let turnSeq = 0;
  function paintNext() {
    const st = stages[shown];
    if (!st) return;
    const done = doneSet(), readPending = st.type === "read" && !done.has(shown);
    const remaining = N - done.size - (readPending ? 1 : 0), last = shown === N - 1;
    nextBtn.textContent = last
      ? (remaining > 0 ? (readPending ? "Complete & next unfinished" : "Next unfinished, " + remaining + " left") : (readPending ? "Complete & finish" : "Finish"))
      : (readPending ? "Complete & next" : "Next");
    nextBtn.classList.toggle("btn--soft", st.type !== "read" && !done.has(shown));
    thenEl.innerHTML = last ? "" : "<b>" + (shown + 2) + "</b> " + setting(stages[shown + 1].title, false);
  }

  function workFor(st, i) {
    const figsEl = st.type === "code" || st.type === "codechallenge" ? el("div", "stage__figs") : st.type === "interactive" ? el("div", "stage__figs stage__figs--live") : null;
    const draws = /\bplt\.|\.plot\(/.test(st.code || st.starter || st.template || ""), side = [], tail = [];
    if (figsEl && draws && st.type !== "interactive") figsEl.dataset.draws = "1";
    const outEl = figsEl && !draws && st.type !== "interactive" ? el("div", "stage__out") : null;
    return { figsEl, outEl, side, tail, work: st.type === "read" ? null : buildWork(st, i, { figsEl, outEl, side, tail }) };
  }

  async function render(i) {
    const seq = ++renderSeq;
    clearTimeout(prefetchTimer);
    if (!ready(stages[i].mi)) await ensureModule(stages[i].mi);
    if (seq !== renderSeq) return false;
    cur = i;
    pressed = Boolean(topic.modules[stages[i].mi].glyphs);
    const st = stages[i], { figsEl, outEl, side, tail, work } = workFor(st, i);
    const bench = st.type === "code" || st.type === "codechallenge" || st.type === "interactive";

    window.Lab.hush();
    stageEl.innerHTML = "";
    stageEl.dataset.kind = st.type;
    const kicker = el("div", "stage__kicker", "<span>Lesson " + (st.si + 1) + " of " + stages.filter((stage) => stage.mi === st.mi).length + "</span><span>" + KIND[st.type] + "</span>" + (st.estimatedMinutes ? "<span>" + st.estimatedMinutes + " min</span>" : ""));
    const body = el("div", bench ? "stage__split" + (st.type === "interactive" ? " is-figure" : "") : work ? "stage__ask" : "stage__solo");
    const guide = el("div", "stage__guide step--read");
    guide.append(kicker);
    guide.insertAdjacentHTML("beforeend", '<div class="stage__text">' + guideHTML(st) + "</div>");
    dress(guide.lastElementChild);
    guide.append(...side); if (outEl) guide.append(outEl);
    if (figsEl && st.type !== "interactive") guide.append(figsEl);
    guide.append(...tail);
    body.appendChild(guide);
    if (work) {
      if (!bench) typeset(work);
      const w = el("div", "stage__work"); w.appendChild(work);
      if (bench) {
        const handle = el("div", "stage__handle");
        handle.setAttribute("role", "separator");
        handle.setAttribute("aria-orientation", "vertical");
        handle.title = "Drag to resize";
        body.append(handle, w);
        wireResize(body, handle);
      } else body.append(w);
    }
    const film = filmOf(st), stays = Boolean(film && alive && alive.film === film[0] && (alive.ids || []).includes(film[1]) && alive.host.dataset.film === "on" && alive.hand.show);
    if (alive && !stays) { if (alive.hand) alive.hand.end(); alive = null; }
    const host = film ? (stays ? alive.host : el("div", "stage__touch")) : null;
    if (host) { body.classList.add("has-touch"); seat(body, host); }
    stageEl.appendChild(body);
    window.Lab.seated();
    if (st.si === topic.modules[st.mi].stages.length - 1) stageEl.append(...referencesOf(st.mi));
    pin(bench ? body.querySelector(st.type === "interactive" ? ".interactive__stand" : ".stage__guide") : null);
    fitMaths();
    if (stays) { alive.kept = true; alive.hand.show(film[1]); }
    else if (host) {
      const mine = alive = { hand: window.Light.touch(host, film[0], film[1]), host, film: film[0], kept: false };
      window.Light.warm(film[0]).then((found) => { mine.ids = found.pictures.map((picture) => picture.id); if (!mine.ids.includes(film[1])) throw new Error("no such picture"); })
        .catch(() => { mine.hand.end(); host.remove(); body.classList.remove("has-touch"); if (alive === mine) alive = null; });
    } else if (ASKED[st.type] && roomy.matches && window.Light) picture(st, body);
    shown = i;
    seen = -1;
    stageEl.parentElement.classList.remove("is-empty");
    requestAnimationFrame(() => requestAnimationFrame(() => { if (shown === i) seen = i; }));

    prevBtn.disabled = i === 0;
    paintNext();
    root.querySelector("#cPos").textContent = (i + 1) + " / " + N;
    root.querySelector("#cMod").textContent = st.mTitle;
    renderNav(i);
    const following = stages[i + 1];
    if (following && following.mi !== st.mi) prefetchTimer = setTimeout(() => { ensureModule(following.mi).catch(() => {}); }, 1000);
    return true;
  }

  async function go(i) {
    if (shown < 0) return;
    if (i < 0 || i >= N) {
      if (i >= N) {
        const done = doneSet();
        const firstOpen = stages.findIndex((_, index) => !done.has(index));
        if (firstOpen >= 0) {
          if (window.toast) window.toast((N - done.size) + " lessons are left. Your progress is saved.");
          go(firstOpen);
          return;
        }
        if (window.FX) window.FX.celebrate("Course complete.", navEl);
        else if (window.toast) window.toast("Course complete.");
        setTimeout(() => { location.href = "/lab/"; }, window.FX ? 1900 : 0);
      }
      return;
    }
    const dir = i >= cur ? 1 : -1;
    if (stageEl.contains(document.activeElement)) returnTo = document.activeElement;
    cur = i;

    history.replaceState(null, "", "#s" + i);
    const turn = ++turnSeq, here = ready(stages[i].mi);
    if (!here) { stageEl.inert = true; stageEl.setAttribute("aria-busy", "true"); }
    const swap = async () => {
      const waiting = setTimeout(() => { if (turn === turnSeq) turnEl.textContent = "Loading module…"; }, 650);
      let painted = false;
      try { painted = await render(i); }
      catch { if (turn === turnSeq && window.toast) window.toast("This module could not load. Your progress is safe."); }
      finally {
        clearTimeout(waiting);
        if (turn === turnSeq) {
          stageEl.inert = false;
          stageEl.removeAttribute("aria-busy");
          turnEl.textContent = "";
        }
      }
      if (!painted) {
        if (turn === turnSeq) {
          cur = shown;
          history.replaceState(null, "", "#s" + shown);
          if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
          returnTo = null;
        }
        return;
      }
      returnTo = null;
      if (scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
      const h = stageEl.querySelector(".stage__guide h2, .stage__guide h1, .stage__kicker");
      if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); }
    };
    if (window.FX && window.FX.pageTurn) window.FX.pageTurn(stageEl, dir, swap, { here, stays: () => (alive && alive.kept ? alive.host : null) });
    else swap();
  }

  prevBtn.addEventListener("click", () => go(cur - 1));
  nextBtn.addEventListener("click", () => {
    if (!advanceable()) return;
    if (stages[shown].type === "read" && seen === shown) mark(shown, nextBtn);
    go(cur + 1);
  });
  root.querySelector("#cList").addEventListener("click", openList);
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.repeat || (sheet && sheet.open) || document.querySelector("dialog[open]")) return;
    const field = e.target.matches("textarea, select, input:not([type=radio]):not([type=checkbox])");
    if (e.altKey && !field) {
      if (e.key === "ArrowRight") { e.preventDefault(); if (advanceable()) go(cur + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); }
      return;
    }
    if (field || e.ctrlKey || e.metaKey || shown < 0 || stageEl.inert) return;
    if (/^[1-9]$/.test(e.key)) {
      const rows = stageEl.querySelectorAll(".quiz__choice"), row = rows[+e.key - 1];
      if (!row || row.closest(".is-solved")) return;
      e.preventDefault();
      const input = row.querySelector("input");
      if (input) { input.click(); input.focus({ preventScroll: true }); } else row.click();
      return;
    }
    if (e.key === "Enter" && !e.target.closest("button, a, summary, [role=separator]")) {
      e.preventDefault();
      const ask = stageEl.querySelector(".quiz"), check = ask && !ask.classList.contains("is-solved") && ask.querySelector(".quiz__check");
      if (check) check.click(); else nextBtn.click();
    }
  });

  stageEl.addEventListener("click", (e) => {
    const link = e.target.closest(".cite, .mx-ref");
    if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey && (link.matches(".cite") ? cite(link) : recall(link))) e.preventDefault();
  });
  let fitting = 0;
  addEventListener("resize", () => { cancelAnimationFrame(fitting); fitting = requestAnimationFrame(() => { fitMaths(); stageEl.querySelectorAll(".cell__stream").forEach(window.Lab.snug); }); });
  stageEl.addEventListener("toggle", fitMaths, true);

  const hashMatch = location.hash.match(/^#s(\d+)/);
  const firstOpen = stages.findIndex((_, index) => !doneSet().has(index));
  const requestedStart = hashMatch ? Number(hashMatch[1]) : (firstOpen >= 0 ? firstOpen : 0);
  const start = Math.max(0, Math.min(N - 1, Number.isInteger(requestedStart) ? requestedStart : 0));
  renderNav(start);
  if (window.Gamify) window.Gamify.paint();
  try { await render(start); }
  catch {
    failCourse();
    return;
  }
  document.addEventListener("iewt:synced", () => { paintProgress(); renderNav(shown); if (window.Gamify) window.Gamify.paint(); });
  document.addEventListener("iewt:progress-reset", () => { paintProgress(); renderNav(shown); if (window.Gamify) window.Gamify.paint(); });
})();
