(() => {
  "use strict";

  const META = window.TOPIC_META || [];
  const PATHS = window.LEARNING_PATHS || [];
  const SKILLS = window.SKILL_CATALOG || [];
  const PROJECTS = Object.freeze([
    { id: "macro-forecasting-desk", title: "Macro Forecasting Desk", blurb: "Build a vintage-aware CPI, industrial production, and policy-rate forecasting brief.", tasks: ["inspect-vintage", "transform-series", "fit-benchmark", "estimate-system", "rolling-evaluation", "publish-brief"] },
    { id: "fx-volatility-risk", title: "FX Volatility & Risk", blurb: "Model USD/EUR volatility, forecast tail risk, and backtest exceptions.", tasks: ["build-returns", "diagnose-volatility", "fit-garch", "forecast-var", "estimate-es", "backtest-risk"] },
    { id: "factor-pricing-lab", title: "Factor Pricing Lab", blurb: "Estimate CAPM and factor exposures, test moments, and publish a tear sheet.", tasks: ["align-excess-returns", "estimate-capm", "estimate-three-factor", "rolling-exposures", "test-moments", "publish-tearsheet"] },
  ]);
  const byId = window.TOPIC_BY_ID || Object.fromEntries(META.map((topic) => [topic.id, topic]));
  const skillById = window.SKILL_BY_ID || {};
  const ORDERED = Object.freeze([...META].sort((a, b) => { const path = PATHS[0] ? PATHS[0].courses : [], place = (topic) => { const at = path.indexOf(topic.id); return at < 0 ? path.length : at; }; return place(a) - place(b); }));
  const STAMP = (/\?.*$/.exec(document.currentScript?.src || "") || [""])[0], LONGEST = 1200;
  const LEVELS = Object.freeze(["Not started", "Introduced", "Developing", "Practicing", "Proficient", "Mastered"]);
  const store = () => window.IEWTStorage;
  const progress = () => store().progress();
  const $ = (id) => document.getElementById(id);
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
  const COUNT = Object.freeze(["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"]);
  const NUMBER = Object.freeze({ 12: "Twelve", 13: "Thirteen", 14: "Fourteen", 15: "Fifteen", 16: "Sixteen", 17: "Seventeen", 18: "Eighteen", 19: "Nineteen", 20: "Twenty" });
  const PROPER = /^(?:[A-Z]{2}|DiD|Law of|Central Limit|Monte Carlo|Engle|Johansen|Kalman|Granger|Gauss|Hausman|Value at|Expected S)/;
  const within = (title) => (PROPER.test(title) ? title : title.charAt(0).toLowerCase() + title.slice(1));
  const text = (id, value) => { const el = $(id); if (el && el.textContent !== value) el.textContent = value; };
  let sky = null, view = { skill: null, path: null }, model = null, fresh = null, arrived = false;

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) if (value != null && value !== false) node.setAttribute(key, value === true ? "" : value);
    node.append(...kids.flat().filter((kid) => kid != null));
    return node;
  }

  function courseState(topic, snapshot = progress()) {
    const source = ((snapshot[topic.id] || {}).done || []);
    const done = [...new Set(source.filter((index) => Number.isInteger(index) && index >= 0 && index < topic.stages))].sort((a, b) => a - b);
    const firstOpen = Array.from({ length: topic.stages }, (_, index) => index).find((index) => !done.includes(index));
    const percent = topic.stages ? Math.round((100 * done.length) / topic.stages) : 0;
    return {
      done,
      firstOpen: firstOpen == null ? 0 : firstOpen,
      percent,
      status: done.length === 0 ? "not-started" : done.length >= topic.stages ? "completed" : "in-progress",
    };
  }

  function hrefFor(topic, index = 0) {
    return `/lab/${encodeURIComponent(topic.slug)}/${index > 0 ? `#s${index}` : ""}`;
  }

  const filmed = (topic) => !!(window.Light && typeof window.Light.play === "function" && (window.Light.ideas || []).some((idea) => idea.id === topic.id));
  function playable(link, topic) {
    const on = filmed(topic);
    link.href = `/lab/${topic.slug}/${on ? "#play" : ""}`;
    if (on) link.dataset.play = topic.id; else delete link.dataset.play;
    link.setAttribute("aria-label", (on ? "Play the idea of " : "Open ") + topic.title);
    return link;
  }

  let notes = null, coming = false, missed = false, kept = null;
  const noteOf = (skill) => (notes && notes.get(skill.id)) || {};
  const sofar = () => (notes ? "" : missed ? " by title" : " so far");
  function learn() {
    if (notes || coming) return;
    const file = document.createElement("script");
    coming = true;
    file.src = "/assets/js/skill-notes.js" + STAMP;
    file.onload = file.onerror = () => {
      const got = window.Lab && window.Lab.notes, whole = !!got && [got.practice, got.diagnostic].every((column) => column.length === SKILLS.length);
      file.remove();
      coming = false;
      missed = !whole;
      if (whole) notes = new Map(SKILLS.map((skill, index) => [skill.id, { practice: got.practice[index], diagnostic: got.diagnostic[index] }]));
      if (view.skill) words();
      again("globalSearch", "skillMap", renderSkillMap);
      again("courseSearch", "skillHits", renderGrid);
    };
    document.head.append(file);
  }
  function again(search, list, render) {
    if (!($(search)?.value || "").trim()) return;
    const at = document.activeElement, star = $(list)?.contains(at) ? at.dataset.star : null;
    render();
    if (star) $(list).querySelector(`[data-star="${star}"]`)?.focus();
  }
  function atRest(run) {
    const idle = window.requestIdleCallback || ((then) => setTimeout(then, 1200)), go = () => idle(run, { timeout: 6000 });
    if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
  }
  function room(skill) {
    const line = $("dashboardSummary"), id = skill ? skill.id : null;
    if (kept === id) return;
    kept = id;
    line.style.minHeight = skill && !notes && !missed ? Math.ceil(LONGEST / line.clientWidth) + "lh" : "";
  }

  const courseOf = (topic) => (window.Lab && window.Lab.sky && window.Lab.sky.book()[topic.id]) || { skills: [], lessons: [], minutes: [], name: topic.shortTitle || topic.title };
  const minutesOf = (topic, index) => courseOf(topic).minutes[index] || 7;

  function focusSteps(states, active, minutes) {
    const start = Math.max(0, states.indexOf(active));
    const ordered = [...states.slice(start), ...states.slice(0, start)];
    const steps = [];
    let left = minutes;
    for (const state of ordered) {
      const completed = new Set(state.done);
      for (let index = 0; index < state.topic.stages; index++) {
        if (completed.has(index)) continue;
        const cost = minutesOf(state.topic, index);
        if (steps.length && cost > left) return steps;
        steps.push({ state, index, review: false, minutes: cost });
        left -= cost;
        if (steps.length === 9) return steps;
      }
      if (steps.length) return steps;
    }

    if (!steps.length && states[0]) {
      for (let index = 0; index < Math.min(3, states[0].topic.stages); index++) {
        steps.push({ state: states[0], index, review: true, minutes: minutesOf(states[0].topic, index) });
      }
    }
    return steps;
  }

  function localDay() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function reviewQueue(snapshot) {
    const catalogue = Array.isArray(window.REVIEW_ITEMS) ? window.REVIEW_ITEMS : [];
    const mastery = typeof store().mastery === "function" ? store().mastery() : {};
    const today = localDay();
    const eligible = catalogue.filter((item) => {
      if (!item || typeof item.id !== "string" || typeof item.courseId !== "string" || !Number.isSafeInteger(item.stageIndex)) return false;
      return Array.isArray(snapshot[item.courseId] && snapshot[item.courseId].done) && snapshot[item.courseId].done.includes(item.stageIndex);
    });
    const due = eligible.filter((item) => {
      if (!Object.hasOwn(mastery, item.id)) return true;
      const dueDay = mastery[item.id] && mastery[item.id].dueDay;
      return typeof dueDay === "string" && dueDay <= today;
    });
    return { eligible: eligible.length, due: due.length };
  }

  function skillQueue() {
    const mastery = typeof store().skillMastery === "function" ? store().skillMastery() : {};
    const today = localDay();
    const introduced = Object.keys(mastery).filter((skillId) => SKILLS.some((skill) => skill.id === skillId));
    return { eligible: introduced.length, due: introduced.filter((skillId) => mastery[skillId].dueDay <= today).length };
  }

  function lessonSkill(topic, index) {
    const course = courseOf(topic);
    return skillById[course.skills[course.lessons[index] - 1]] || null;
  }

  function read() {
    const snapshot = progress();
    const states = META.map((topic) => ({ topic, ...courseState(topic, snapshot) }));
    const placement = typeof store().placement === "function" ? store().placement() : null;
    const preferences = store().preferences();
    const totalLessons = META.reduce((sum, topic) => sum + topic.stages, 0);
    const lessons = states.reduce((sum, state) => sum + state.done.length, 0);
    const placedState = placement && byId[placement.recommendedTopic]
      ? states.find((state) => state.topic.id === placement.recommendedTopic)
      : null;
    const placementGuided = lessons === 0 && placedState && placedState.status !== "completed";
    const path = PATHS.find((entry) => entry.id === preferences.activePathId) || PATHS[0];
    const pathState = path
      ? path.courses.map((id) => states.find((state) => state.topic.id === id)).find((state) => state && state.status !== "completed")
      : null;
    const running = path ? path.courses.map((id) => states.find((state) => state.topic.id === id)).find((state) => state && state.status === "in-progress") : null;
    const active = running || states.find((state) => state.status === "in-progress") ||
      (placementGuided ? placedState : null) || pathState || states.find((state) => state.status === "not-started") || states[0];
    const steps = focusSteps(states, active, preferences.sessionMinutes);
    const mastery = store().skillMastery();
    return { snapshot, states, placement, placementGuided, preferences, totalLessons, lessons, path, active, steps, mastery, today: localDay(), due: skillQueue(), next: active.status === "completed" ? null : lessonSkill(active.topic, active.firstOpen) };
  }

  function renderAccount() {
    const container = $("account");
    if (!container) return;
    const auth = window.Auth;
    const status = auth && typeof auth.status === "function" ? auth.status() : "checking";
    const signedIn = !!(auth && auth.isSignedIn());
    const user = signedIn ? auth.user() : null;
    const busy = ["checking", "syncing", "resetting", "signing-out"].includes(status);
    const identity = user && (user.name || user.email);

    let title = "This device", note;
    if (status === "checking") note = "Checking your account and saved progress…";
    else if (status === "syncing") note = "Synchronizing your latest learning state…";
    else if (status === "resetting") note = "Resetting your learning state securely…";
    else if (status === "signing-out") note = "Signing out securely…";
    else if (signedIn) { title = identity || "Signed in"; note = "Progress syncs across your devices."; }
    else if (status === "offline") note = "Offline. Progress is safe on this device.";
    else note = "Progress is saved here. Sign in to sync it.";
    if (signedIn) title = identity || "Signed in";

    const held = document.activeElement && container.contains(document.activeElement) ? document.activeElement.id : null;
    container.className = "account" + (busy ? " account--loading" : "");
    container.replaceChildren(
      el("p", { class: "account__txt" }, title, el("small", null, note)),
      el("p", { class: "btns account__right" },
        el("button", { class: "btn btn--soft", id: "authBtn", type: "button", disabled: busy }, signedIn ? "Sign out" : "Sign in"),
        el("button", { class: "btn btn--quiet", id: "resetProgressBtn", type: "button", "data-plain": true, disabled: busy }, "Reset progress")));
    $("authBtn").addEventListener("click", () => (signedIn ? auth.signOut() : auth.signIn()));
    $("resetProgressBtn").addEventListener("click", openResetDialog);
    if (held && $(held)) $(held).focus();
  }

  const nameOf = (topic) => courseOf(topic).name;
  const placeOf = (skill) => { const own = courseOf(byId[skill.courseId]).skills; return own.indexOf(skill.id) + 1 + " of " + own.length; };
  const verb = (state) => (state.status === "completed" ? "Review" : state.status === "not-started" ? "Start" : "Continue");

  function starWords(skill, star) {
    if (star.due) return "Due today, " + LEVELS[star.level].toLowerCase();
    if (star.lit) return LEVELS[star.level];
    if (star.done) return star.done + " of " + star.of + " lessons";
    return "Not started";
  }

  function wayTo(m) {
    const course = courseOf(m.active.topic), order = course.skills.indexOf(m.next.id) + 1, done = new Set(m.active.done), left = course.lessons.filter((d, index) => d === order && !done.has(index)).length - 1;
    const minutes = plural(minutesOf(m.active.topic, m.active.firstOpen), "minute");
    return left > 0 ? `${minutes}, then ${COUNT[left] || left} more ${left === 1 ? "lesson" : "lessons"} to its star.` : `${minutes}, the last step to its star.`;
  }

  function words() {
    const box = $("skyWords"), m = model;
    if (!box || !m) return;
    const cta = $("heroPrimaryCta"), aside = $("skyAside"), back = $("skyBack"), note = $("skyNote"), play = $("skyPlay");
    const skill = view.skill && skillById[view.skill], path = !skill && view.path;
    const mode = skill ? "skill" : path ? "path" : fresh ? "news" : "next";
    if (box.dataset.view !== mode || box.dataset.of !== (view.skill || "")) { const first = !box.dataset.view; box.dataset.view = mode; box.dataset.of = view.skill || ""; box.classList.remove("is-new"); if (!first) { void box.offsetWidth; box.classList.add("is-new"); } }
    back.hidden = !skill && !path;
    note.hidden = !skill && !path && !fresh;
    aside.hidden = !!(skill || path);
    const topicOf = skill ? byId[skill.courseId] : path ? null : m.active.topic;
    play.hidden = !topicOf || !filmed(topicOf);
    if (topicOf) playable(play, topicOf);
    room(skill);
    if (skill) {
      const topic = byId[skill.courseId], star = sky.light().stars[skill.id], own = sky.light().lessons[skill.courseId].filter((l) => l.skill === courseOf(topic).skills.indexOf(skill.id) + 1);
      const open = own.find((l) => !l.done) || own[0];
      text("skySay", skill.title);
      const minutes = own.reduce((sum, l) => sum + minutesOf(topic, l.index), 0);
      text("dashboardSummary", !notes ? plural(own.length, "lesson") + ", " + plural(minutes, "minute") + (own.length > 1 ? " in all." : ".") : noteOf(skill).practice.replace(/([A-Z])'(?=[A-Za-z)])/g, "$1\u2032").replace(/\^-1/g, "\u207b\u00b9").replace(/\bbeta\b/g, "\u03b2").replace(/\]=0/g, "] = 0"));
      note.replaceChildren(nameOf(topic) + ", " + placeOf(skill) + " ", el("span", star.due ? { "data-due": "1" } : null, starWords(skill, star)));
      cta.href = star.due ? "/lab/challenge/" : hrefFor(topic, open.index);
      cta.textContent = star.due ? "Recall it now" : (own.every((l) => l.done) ? "Lesson " + (open.index + 1) + " again" : "Open lesson " + (open.index + 1));
      return;
    }
    if (path) {
      const states = path.courses.map((id) => m.states.find((state) => state.topic.id === id));
      const total = states.reduce((sum, state) => sum + state.topic.stages, 0), done = states.reduce((sum, state) => sum + state.done.length, 0);
      const next = states.find((state) => state.status === "in-progress") || states.find((state) => state.status !== "completed") || states[0];
      text("skySay", path.title);
      text("dashboardSummary", path.blurb);
      note.replaceChildren(plural(path.courses.length, "course") + " ", el("span", null, done + " of " + total + " lessons"));
      cta.href = hrefFor(next.topic, next.firstOpen);
      cta.textContent = (done === 0 ? "Start with " : done === total ? "Review " : "Continue ") + nameOf(next.topic);
      return;
    }
    const lit = Object.values(sky ? sky.light().stars : {}).filter((star) => star.lit).length, short = nameOf(m.active.topic), over = m.active.status === "completed";
    text("skySay", over ? (lit === SKILLS.length ? "Every star is lit." : "Every lesson is done.") : m.lessons && m.next ? "Next, " + within(m.next.title) + "." : "Nothing is lit yet.");
    text("dashboardSummary", m.placementGuided ? `Your ${m.placement.band} diagnostic result recommends ${short} first.`
      : over ? "Recall keeps them lit." : m.lessons && m.next ? wayTo(m) : `Begin with ${short}, lesson\u00a0${m.active.firstOpen + 1}. Python runs in the page.`);
    cta.href = hrefFor(m.active.topic, m.active.firstOpen);
    cta.textContent = `${verb(m.active)} ${short}${m.active.status === "completed" ? "" : ` · lesson ${m.active.firstOpen + 1}`}`;
    if (fresh) note.replaceChildren("Since last time", ...fresh.flatMap((part) => [" ", el("span", null, part)]));
    aside.hidden = !m.due.due && m.lessons > 0;
    if (m.due.due) {
      aside.textContent = plural(m.due.due, "skill") + " due today";
      aside.href = "/lab/challenge/";
      aside.dataset.due = "1";
    } else {
      delete aside.dataset.due;
      aside.href = "/lab/placement/";
      aside.textContent = m.placement ? "Retake diagnostic" : "Find your level";
    }
  }

  function figures() {
    const m = model, gamify = window.Gamify ? window.Gamify.get() : { points: 0, streak: 0 };
    const lit = Object.values(sky ? sky.light().stars : {}).filter((star) => star.lit).length;
    $("dashboardGrid")?.classList.toggle("is-zero", !m.lessons && !Number(gamify.points || 0));
    const put = (id, value, of) => { const node = $(id); if (node) node.replaceChildren(value, ...(of ? [" ", el("i", null, "of " + of)] : [])); };
    put("figLessons", String(m.lessons), m.totalLessons);
    put("figSkills", String(lit), SKILLS.length);
    put("figDays", String(Number(gamify.streak || 0)));
    put("figPoints", Number(gamify.points || 0).toLocaleString("en-US"));
  }

  function rows() {
    const m = model, focus = $("dashboardFocus");
    if (focus) focus.replaceChildren(...m.steps.map(({ state, index, review }) => el("li", null, el("a", { href: hrefFor(state.topic, index) }, (review ? "Review lesson " : "Lesson ") + (index + 1), el("span", { class: "visually-hidden" }, ", " + nameOf(state.topic))))));
    const select = $("sessionMinutes");
    if (select) select.value = String(m.preferences.sessionMinutes);
    const challenge = $("dailyReviewCta");
    if (challenge) {
      challenge.dataset.eligible = String(m.due.eligible);
      challenge.dataset.due = String(m.due.due);
      text("dailyReviewCount", m.due.eligible === 0 ? "Start your mastery map" : m.due.due ? plural(m.due.due, "skill") + " due now" : "");
      text("dailyReviewSummary", m.due.eligible === 0 ? "Six questions, to introduce your first skills." : m.due.due ? "Six questions on your three weakest skills." : `All ${plural(m.due.eligible, "skill")} on schedule.`);
      challenge.setAttribute("aria-label", "Mastery challenge: " + (m.due.eligible === 0 ? "start your mastery map" : plural(m.due.due, "skill") + " due now"));
    }
    const review = reviewQueue(m.snapshot), reviewRow = $("reviewRow");
    if (reviewRow) {
      reviewRow.dataset.due = String(review.due);
      text("reviewCount", review.eligible === 0 ? "" : review.due ? plural(review.due, "question") + " due" : "On schedule");
      text("reviewSummary", review.eligible === 0 ? "Opens with your first finished question." : "Up to five questions from lessons you finished.");
    }
    if ($("placementRow")) {
      $("placementRow").querySelector("span").firstChild.data = m.placement ? "Retake diagnostic" : "Find your level";
      text("placementCount", m.placement ? m.placement.score + " of " + m.placement.total : "");
      text("placementSummary", m.placement ? `Your band is ${m.placement.band}. ${nameOf(byId[m.placement.recommendedTopic])} comes first.` : "Fifteen questions, then one place to begin.");
    }
  }

  function renderProjects() {
    const root = $("projectGrid");
    if (!root) return;
    const state = store().projects();
    root.replaceChildren(...PROJECTS.map((project) => {
      const saved = state[project.id] || { mode: "guided", done: [] };
      const task = project.tasks.find((taskId) => !saved.done.includes(taskId));
      return el("li", null, el("a", { class: "project-card", href: "/lab/projects/" + project.id + "/" }, el("span", null, project.title, el("small", null, saved.done.length && task ? "Next, " + task.replace(/-/g, " ") + "." : project.blurb)), el("span", null, saved.done.length ? saved.done.length + " of " + project.tasks.length : project.tasks.length + " tasks")));
    }));
  }

  function choosePath(path) {
    const preferences = { ...store().preferences(), activePathId: path.id };
    if (window.Auth?.savePreferences) void window.Auth.savePreferences(preferences);
    else store().setPreferences(preferences);
  }

  function showPath(path) {
    view = { skill: null, path };
    if (sky) { sky.choose(null); sky.path(path ? path.courses : null); }
    if (path) choosePath(path);
    model = read();
    paintSky();
    paintPaths();
    text("skySaid", path ? path.title + ": " + path.courses.map((id) => nameOf(byId[id])).join(", ") : "");
  }

  const pathRows = new Map();
  function mountPaths(strip, root) {
    for (const path of PATHS) {
      const chip = strip && el("button", { type: "button" }, path.title), share = el("span");
      const row = root && el("button", { class: "path-card", type: "button" }, el("span", null, path.title, el("small", { class: "path-sequence" }, path.courses.map((id) => nameOf(byId[id])).join(", "))), share);
      if (chip) { chip.addEventListener("click", () => showPath(view.path === path ? null : path)); strip.append(chip); }
      if (row) { row.addEventListener("click", () => { showPath(path); $("academyDashboard").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); }); root.append(el("li", null, row)); }
      pathRows.set(path, { chip, row, share });
    }
  }

  function paintPaths() {
    const strip = $("skyPaths"), root = $("learningPaths"), m = model;
    if (!pathRows.size) mountPaths(strip, root);
    for (const [path, { chip, row, share }] of pathRows) {
      const states = path.courses.map((id) => m.states.find((state) => state.topic.id === id)).filter(Boolean), on = view.path === path;
      const total = states.reduce((sum, state) => sum + state.topic.stages, 0), done = states.reduce((sum, state) => sum + state.done.length, 0);
      share.textContent = done ? Math.round(100 * done / total) + "%" : plural(path.courses.length, "course");
      for (const b of [chip, row]) if (b) b.setAttribute("aria-pressed", String(on));
      if (chip && on && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = chip.offsetLeft - 24;
    }
  }

  function matches(query) {
    if (!query) return [];
    return SKILLS.filter((skill) => [skill.title, noteOf(skill).practice, noteOf(skill).diagnostic, byId[skill.courseId].title].join(" ").toLowerCase().includes(query));
  }

  function skillRow(skill) {
    const star = sky ? sky.light().stars[skill.id] : { level: 0, lit: false, due: false, done: 0, of: 0 };
    const b = el("button", { class: "lb-star skill-chip", type: "button", "data-star": skill.id, "data-level": star.level, "data-due": star.due ? "1" : null, "data-done": star.done ? "1" : null }, el("i", { "aria-hidden": "true", style: "--k:" + (star.lit ? star.level / 5 : 0) }), el("span", null, skill.title), el("small", null, star.due ? "Due today" : starWords(skill, star)));
    b.addEventListener("click", () => { const dialog = $("skillsDialog"); if (dialog.open) dialog.close("skill"); pick(skill.id); $("academyDashboard").scrollIntoView({ block: "start" }); $("heroPrimaryCta").focus({ preventScroll: true }); });
    return b;
  }

  function renderSkillMap() {
    const root = $("skillMap");
    if (!root) return;
    const query = ($("globalSearch")?.value || "").trim().toLowerCase(), hits = new Set(matches(query));
    let matched = 0;
    root.replaceChildren(...ORDERED.map((topic) => {
      const skills = SKILLS.filter((skill) => skill.courseId === topic.id && (!query || hits.has(skill)));
      if (!skills.length) return null;
      matched += skills.length;
      const lit = skills.filter((skill) => sky && sky.light().stars[skill.id].lit).length;
      return el("section", { class: "skill-course", "aria-label": topic.title }, el("h3", null, nameOf(topic), el("small", null, lit + " of " + skills.length + " lit")), el("ul", null, ...skills.map((skill) => el("li", null, skillRow(skill)))));
    }).filter(Boolean));
    if (query && !matched) root.replaceChildren(el("p", { class: "lb-none" }, `${notes ? "No skill matches" : missed ? "No title matches" : "Looking for"} \u201c${query}\u201d${notes || missed ? "." : "\u2026"}`));
    text("skillsTitle", query ? `${matched} of ${SKILLS.length} skills${sofar()}` : `${SKILLS.length} skills`);
  }

  const ideas = new Map();
  function mountIdeas(grid) {
    const titles = Object.fromEntries(((window.Light && window.Light.ideas) || []).map((idea) => [idea.id, idea.title]));
    for (const topic of ORDERED) if (!grid.querySelector(`[data-course="${topic.id}"]`)) grid.append(el("div", { class: "lb-idea", "data-course": topic.id }, playable(el("a", { class: "lb-play" }, el("span", { class: "lb-still", "aria-hidden": "true" }), el("span", { class: "lb-tri", "aria-hidden": "true" }, "Play")), topic),
      el("a", { class: "model-card", href: hrefFor(topic) }, el("h3", null, titles[topic.id] || topic.title), el("p", { class: "lb-meta" }, el("span", { class: "model-card__badge" }, topic.level), " ", el("span", null, topic.stages + " lessons")))));
    for (const root of grid.querySelectorAll(".lb-idea")) {
      const topic = byId[root.dataset.course];
      root.removeAttribute("style");
      if (!topic) continue;
      const card = root.querySelector(".model-card"), still = root.querySelector(".lb-still"), mark = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      mark.setAttribute("class", "lb-mark");
      mark.setAttribute("viewBox", "-3 -3 62 36");
      mark.setAttribute("aria-hidden", "true");
      const lines = ["", "is-lit"].map((name) => { const line = document.createElementNS("http://www.w3.org/2000/svg", "path"); if (name) line.setAttribute("class", name); mark.append(line); return line; });
      const lessons = root.querySelector(".lb-meta > span:last-child"), count = document.createElement("span");
      count.textContent = lessons.textContent;
      lessons.replaceChildren(count, mark);
      ideas.set(topic.id, { root, card, lessons: count, lines });
      if (window.Lab && window.Lab.sky && window.Lab.sky.still) window.Lab.sky.still(still, topic.id);
      if (window.Light && typeof window.Light.poster === "function") window.Light.poster(still, topic.id);
    }
  }

  function paintIdea(topic, state) {
    const idea = ideas.get(topic.id);
    if (!idea) return null;
    idea.card.href = hrefFor(topic, state.firstOpen);
    idea.card.dataset.status = state.status;
    idea.lessons.textContent = state.done.length ? state.done.length + " of " + topic.stages + " lessons" : topic.stages + " lessons";
    if (window.Lab && window.Lab.sky && window.Lab.sky.mark) { const mark = window.Lab.sky.mark(topic.id, state.done, 56, 30); idea.lines[0].setAttribute("d", mark.base); idea.lines[1].setAttribute("d", mark.lit); }
    return idea.root;
  }

  function renderGrid() {
    const grid = $("labGrid");
    if (!grid) return;
    const query = ($("courseSearch")?.value || "").trim().toLowerCase();
    const level = $("levelFilter")?.value || "all";
    const status = $("statusFilter")?.value || "all";
    const more = $("filterMore"), on = (level !== "all") + (status !== "all");
    if (more) { more.textContent = on ? "Filter, " + on + " on" : "Filter"; more.dataset.on = on ? "1" : "0"; }
    const snapshot = progress();
    const visible = ORDERED.filter((topic) => {
      const state = courseState(topic, snapshot);
      const haystack = [topic.title, topic.shortTitle, topic.blurb, ...(topic.tags || []), ...(topic.outcomes || [])].join(" ").toLowerCase();
      return (!query || haystack.includes(query)) && (level === "all" || topic.level === level) && (status === "all" || state.status === status);
    });
    if (!ideas.size) mountIdeas(grid);
    const cards = visible.map((topic) => paintIdea(topic, courseState(topic, snapshot))).filter(Boolean);
    if (cards.length !== grid.children.length || cards.some((card, index) => card !== grid.children[index])) grid.replaceChildren(...cards);

    text("courseResults", `${visible.length} ${visible.length === 1 ? "course" : "courses"}`);
    $("courseResults")?.classList.toggle("visually-hidden", visible.length === META.length);
    const empty = $("courseEmptyState");
    if (empty) empty.hidden = visible.length !== 0;
    const hits = matches(query), box = $("skillHits");
    if (box) {
      box.hidden = !hits.length;
      box.replaceChildren(...(hits.length ? [el("h3", null, plural(hits.length, "skill") + sofar()), el("ul", null, ...hits.slice(0, 12).map((skill) => el("li", null, skillRow(skill))))] : []));
    }
    if (sky) sky.find(query && hits.length ? hits.map((skill) => skill.id) : null);
  }

  function skyNow(m) {
    const done = {}, level = {};
    for (const state of m.states) if (state.done.length) { const held = new Set(state.done); done[state.topic.id] = Array.from({ length: state.topic.stages }, (_, index) => (held.has(index) ? "1" : "0")).join(""); }
    for (const skill of SKILLS) { const record = m.mastery[skill.id]; if (record && record.level > 0) level[skill.id] = record.level; }
    return { done, level };
  }

  function newsOf(seen, now) {
    const lessons = [], stars = [];
    if (!seen) return { lessons, stars };
    for (const [id, marks] of Object.entries(now.done)) for (let index = 0; index < marks.length; index++) if (marks[index] === "1" && (seen.done[id] || "")[index] !== "1") lessons.push(id + ":" + index);
    for (const [id, level] of Object.entries(now.level)) if (level > (seen.level[id] || 0)) stars.push([id, seen.level[id] || 0]);
    return { lessons, stars };
  }

  function light() {
    if (!sky || !model || document.hidden || typeof store().skySeen !== "function") return;
    const now = skyNow(model), seen = store().skySeen(), news = newsOf(seen, now);
    const same = seen && JSON.stringify(seen) === JSON.stringify(now), some = news.lessons.length + news.stars.length;
    if (!same) store().setSkySeen(now);
    if (some) {
      const lit = news.stars.filter(([, was]) => was === 0).length, bright = news.stars.length - lit;
      fresh = [news.lessons.length ? plural(news.lessons.length, "lesson") : "", lit ? plural(lit, "new skill") : "", bright ? plural(bright, "skill") + " brighter" : ""].filter(Boolean);
      words();
    }
    if (!arrived) atRest(learn);
    if (some || !arrived) { const calm = !arrived && here(); arrived = true; sky.arrive(some ? news : null, calm); }
  }

  function here() {
    const way = typeof performance.getEntriesByType === "function" ? performance.getEntriesByType("navigation")[0] : null;
    if (way && (way.type === "reload" || way.type === "back_forward")) return true;
    try { const from = document.referrer ? new URL(document.referrer) : null; return !!from && from.origin === location.origin && from.pathname.startsWith("/lab/"); } catch { return false; }
  }

  function paintSky() {
    const m = model;
    if (!sky) return;
    sky.update({ progress: m.snapshot, mastery: m.mastery, today: m.today, order: m.path ? [...m.path.courses, ...META.map((topic) => topic.id).filter((id) => !m.path.courses.includes(id))] : null, next: m.next ? m.next.id : null, plan: m.steps.length && !m.steps[0].review ? { courseId: m.steps[0].state.topic.id, lessons: m.steps.map((step) => step.index) } : null });
    words();
    figures();
    sky.fit();
  }

  function pick(id) {
    if (!sky) return;
    const skill = id && skillById[id];
    if (skill) learn();
    if (view.path) sky.path(null);
    view = { skill: skill ? skill.id : null, path: null };
    words();
    sky.choose(skill ? skill.id : null);
    if (!skill) sky.fit();
    paintPaths();
    text("skySaid", skill ? skill.title + ". " + byId[skill.courseId].title + ". " + starWords(skill, sky.light().stars[skill.id]) + "." : "Whole sky");
  }

  function mountSky() {
    const host = $("sky");
    if (!host || sky || !window.Lab || !window.Lab.sky) return;
    const hero = $("academyDashboard"), box = $("skyWords"), foot = hero.querySelector(".lb-foot");
    const edge = () => { const h = hero.getBoundingClientRect(), w = box.getBoundingClientRect(), f = foot.getBoundingClientRect(); const last = box.querySelector(getComputedStyle($("dashboardGrid")).visibility === "hidden" ? ".lb-do" : ".lb-fig").getBoundingClientRect(); return { right: w.right - h.left, top: w.top - h.top, bottom: last.bottom - h.top, foot: f.top - h.top }; };
    const tall = () => getComputedStyle(hero).getPropertyValue("--sky").trim() === "tall";
    sky = window.Lab.sky(host, {
      wait: true,
      name: SKILLS.length + " skills. Arrow keys move between them.",
      kind: () => (tall() ? "tall" : "wide"),
      box: (W, H) => { const e = edge(); return tall() ? { x: 10, y: 62, w: W - 20, h: Math.max(220, e.top - 86) } : { x: 0, y: 52, w: W, h: e.foot - 60 }; },
      keep: () => { const e = edge(); return tall() ? null : { right: e.right - 40, bottom: e.bottom + 30 }; },
      free: (W, H) => { const e = edge(); return tall() ? { x: 18, y: 64, w: W - 36, h: Math.max(200, e.top - 76) } : { x: Math.max(e.right + 48, W * 0.36), y: 84, w: W - Math.max(e.right + 48, W * 0.36) - 56, h: e.foot - 112 }; },
      pick,
      say: (skill, star) => `${skill.title}. ${nameOf(byId[skill.courseId])}, ${placeOf(skill)}. ${starWords(skill, star)}`,
    });
  }

  function travel() {
    const point = document.querySelector(".pill__here"), star = document.querySelector("#sky .sky-b-p");
    if (!point || !star || !("onpageswap" in window)) return;
    const wear = (on) => { point.style.viewTransitionName = on ? "none" : ""; star.style.viewTransitionName = on ? "site-here" : ""; star.style.opacity = on ? "1" : "0"; };
    addEventListener("pageswap", (event) => {
      const at = star.getBoundingClientRect();
      if (event.viewTransition && at.width && at.top > 0 && at.bottom < innerHeight) wear(true);
    });
    addEventListener("pageshow", (event) => { if (event.persisted) wear(false); });
  }

  function renderAll() {
    const section = $("academyDashboard");
    if (!section) return;
    model = read();
    if (view.skill && !skillById[view.skill]) view.skill = null;
    paintSky();
    if (!sky) { words(); figures(); }
    rows();
    renderAccount();
    renderGrid();
    paintPaths();
    renderSkillMap();
    renderProjects();
    section.setAttribute("aria-busy", "false");
  }

  function openResetDialog() {
    const dialog = document.getElementById("resetDialog");
    if (!dialog || typeof dialog.showModal !== "function") return;
    const signedIn = !!(window.Auth && window.Auth.isSignedIn());
    dialog.querySelector("#resetScope").textContent = signedIn
      ? "Your synced account record and this device will both be reset. Local data is removed only after the server confirms success."
      : "Only progress on this device will be reset. Nothing is sent to a server.";
    dialog.querySelector("#resetStatus").textContent = "";
    dialog.querySelector("#resetConfirm").disabled = false;
    dialog.querySelector(".reset-cancel").disabled = false;
    delete dialog.dataset.resetBusy;
    dialog.setAttribute("aria-busy", "false");
    dialog.showModal();
    dialog.querySelector(".reset-cancel").focus();
  }

  async function confirmReset() {
    const dialog = document.getElementById("resetDialog");
    const confirm = dialog.querySelector("#resetConfirm");
    const cancel = dialog.querySelector(".reset-cancel");
    const status = dialog.querySelector("#resetStatus");
    dialog.dataset.resetBusy = "true";
    dialog.setAttribute("aria-busy", "true");
    confirm.disabled = true;
    cancel.disabled = true;
    status.className = "reset-dialog__status";
    status.textContent = window.Auth && window.Auth.isSignedIn() ? "Resetting your synced account securely…" : "Resetting progress on this device…";
    try {
      if (!window.Auth || typeof window.Auth.resetProgress !== "function") throw new Error("Reset is not ready. Refresh the page and try again.");
      await window.Auth.resetProgress();
      delete dialog.dataset.resetBusy;
      dialog.setAttribute("aria-busy", "false");
      dialog.close();
      renderAll();
      const dashboard = document.getElementById("academyTitle");
      if (dashboard) { dashboard.setAttribute("tabindex", "-1"); dashboard.focus(); }
    } catch (error) {
      delete dialog.dataset.resetBusy;
      dialog.setAttribute("aria-busy", "false");
      status.className = "reset-dialog__status reset-dialog__status--error";
      status.textContent = error && error.message ? error.message : "Progress could not be reset. Nothing was removed from this device.";
      confirm.disabled = false;
      cancel.disabled = false;
      cancel.focus();
    }
  }

  let renderFrame = 0;
  function scheduleRender() {
    if (renderFrame) return;
    renderFrame = requestAnimationFrame(() => {
      renderFrame = 0;
      if (waiting) { if (!expected()) begin(); return; }
      renderAll();
      light();
    });
  }

  const expected = () => { const owner = store().announcedOwner && store().announcedOwner(); return typeof owner === "string" && !!window.Auth && typeof window.Auth.status === "function" && window.Auth.status() === "checking"; };

  let initialized = false, waiting = false;
  function begin() {
    if (!waiting) return;
    waiting = false;
    $("skyWords").classList.remove("is-held");
    renderAll();
    light();
  }

  function init() {
    if (initialized || !document.getElementById("account")) return;
    initialized = true;
    mountSky();
    travel();
    text("skyList", "All " + SKILLS.length + " skills");
    text("coursesTitle", (NUMBER[META.length] || META.length) + " ideas");
    $("courseSearch")?.addEventListener("input", renderGrid);
    $("levelFilter")?.addEventListener("change", renderGrid);
    $("statusFilter")?.addEventListener("change", renderGrid);
    $("filterMore")?.addEventListener("click", (event) => { const open = event.currentTarget.getAttribute("aria-expanded") !== "true"; event.currentTarget.setAttribute("aria-expanded", String(open)); $("filterBox").classList.toggle("is-open", open); });
    $("resetConfirm")?.addEventListener("click", confirmReset);
    $("sessionMinutes")?.addEventListener("change", (event) => {
      const preferences = { ...store().preferences(), sessionMinutes: Number(event.currentTarget.value) };
      if (window.Auth?.savePreferences) void window.Auth.savePreferences(preferences);
      else store().setPreferences(preferences);
      model = read();
      rows();
      paintSky();
    });
    $("globalSearch")?.addEventListener("input", renderSkillMap);
    for (const search of ["courseSearch", "globalSearch"]) $(search)?.addEventListener("focus", learn);
    $("skyBack")?.addEventListener("click", () => { if (view.path) showPath(null); else pick(null); $("heroPrimaryCta").focus({ preventScroll: true }); });
    $("skyList")?.addEventListener("click", () => { learn(); renderSkillMap(); $("skillsDialog").showModal(); });
    $("skillsClose")?.addEventListener("click", () => $("skillsDialog").close());
    $("skillsDialog")?.addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]") && (view.skill || view.path)) { event.preventDefault(); $("skyBack").click(); return; }
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.target.matches("input, textarea, select")) return;
      event.preventDefault(); $("courseSearch")?.focus();
    });
    $("resetDialog")?.addEventListener("cancel", (event) => {
      if (event.currentTarget.dataset.resetBusy === "true") event.preventDefault();
    });
    waiting = expected();
    if (waiting) {
      $("skyWords").classList.add("is-held");
      renderAccount();
      setTimeout(begin, 2500);
    } else {
      renderAll();
      light();
    }
    for (const eventName of ["iewt:auth-ready", "iewt:auth-state", "iewt:synced", "iewt:progress-reset", "iewt:owner-changed", "iewt:storage-reset"]) {
      document.addEventListener(eventName, scheduleRender);
    }
    addEventListener("pageshow", (event) => { if (event.persisted) { view = { skill: null, path: null }; sky?.choose(null, true); sky?.path(null); renderAll(); light(); } });
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !arrived) light(); });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  }
  init();
})();
