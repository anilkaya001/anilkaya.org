(() => {
  "use strict";

  const BANK_SCHEMA = 1;
  const QUESTION_COUNT = 15;
  const PLACEMENT_TYPES = Object.freeze(["choice", "boolean", "multi", "numeric", "fill"]);
  const PLACEMENT_BANDS = Object.freeze(["foundation", "applied", "advanced"]);
  const TOPIC_ORDER = Object.freeze(["ols", "iv2sls", "did", "panel", "var", "logit", "gmm"]);
  const FORMAT_LABEL = Object.freeze({
    choice: "Single choice",
    boolean: "True or false",
    multi: "Select all that apply",
    numeric: "Numeric response",
    fill: "Fill in the blank",
  });

  const COURSES = Object.freeze({
    ols: Object.freeze({ title: "Ordinary Least Squares", short: "OLS", href: "/lab/ordinary-least-squares/" }),
    iv2sls: Object.freeze({ title: "Instrumental Variables & 2SLS", short: "IV & 2SLS", href: "/lab/instrumental-variables-2sls/" }),
    did: Object.freeze({ title: "Difference-in-Differences", short: "DiD", href: "/lab/difference-in-differences/" }),
    panel: Object.freeze({ title: "Panel Data: Fixed & Random Effects", short: "Panel FE & RE", href: "/lab/panel-fixed-random-effects/" }),
    var: Object.freeze({ title: "Vector Autoregression (VAR)", short: "VAR", href: "/lab/vector-autoregression/" }),
    logit: Object.freeze({ title: "Logit & Probit (Binary Outcomes)", short: "Logit & Probit", href: "/lab/logit-probit/" }),
    gmm: Object.freeze({ title: "Generalized Method of Moments", short: "GMM", href: "/lab/generalized-method-of-moments/" }),
  });

  const APPLIED_ROUTES = Object.freeze({
    ols: Object.freeze(["ols", "iv2sls", "gmm"]),
    iv2sls: Object.freeze(["iv2sls", "gmm", "panel"]),
    did: Object.freeze(["did", "panel", "iv2sls"]),
    panel: Object.freeze(["panel", "did", "gmm"]),
    var: Object.freeze(["var", "gmm", "panel"]),
    logit: Object.freeze(["logit", "panel", "did"]),
    gmm: Object.freeze(["gmm", "var", "panel"]),
  });

  const ADVANCED_ROUTES = Object.freeze({
    ols: Object.freeze(["ols", "iv2sls", "gmm"]),
    iv2sls: Object.freeze(["iv2sls", "gmm", "panel"]),
    did: Object.freeze(["did", "panel", "gmm"]),
    panel: Object.freeze(["panel", "gmm", "var"]),
    var: Object.freeze(["var", "gmm", "panel"]),
    logit: Object.freeze(["logit", "gmm", "panel"]),
    gmm: Object.freeze(["gmm", "var", "panel"]),
  });

  let bankPromise = null;
  let session = null;
  let introMessage = "";

  const hasText = (value) => typeof value === "string" && value.trim().length > 0;

  function validDay(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function localDay(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function normalizedText(value) {
    return String(value == null ? "" : value).normalize("NFKC").toLocaleLowerCase("en").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[{}]/g, "").trim().replace(/\s+/g, " ")
      .replace(/^[\s"'(]+|[\s"'.,;:!?)]+$/g, "").replace(/^the\s+/, "");
  }

  function numericValue(value) {
    const text = String(value == null ? "" : value).trim();
    if (!text) return NaN;
    return Number(text.includes(",") && !text.includes(".") ? text.replace(",", ".") : text);
  }

  function validChoice(question) {
    return Array.isArray(question.choices) && question.choices.length >= 2 && question.choices.length <= 6 &&
      question.choices.every(hasText) && Number.isInteger(question.answer) &&
      question.answer >= 0 && question.answer < question.choices.length;
  }

  function validMulti(question) {
    if (!Array.isArray(question.choices) || question.choices.length < 2 || question.choices.length > 7 ||
        !question.choices.every(hasText) || !Array.isArray(question.answers) || !question.answers.length) return false;
    const unique = new Set(question.answers);
    return unique.size === question.answers.length && question.answers.every((answer) =>
      Number.isInteger(answer) && answer >= 0 && answer < question.choices.length);
  }

  function validQuestion(question) {
    if (!question || typeof question !== "object" || Array.isArray(question) ||
        !hasText(question.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(question.id) ||
        !TOPIC_ORDER.includes(question.topic) || !hasText(question.topicTitle) ||
        !PLACEMENT_BANDS.includes(question.difficulty) || !PLACEMENT_TYPES.includes(question.type) ||
        !hasText(question.prompt) || !hasText(question.explanation)) return false;
    if (question.type === "choice") return validChoice(question);
    if (question.type === "boolean") return typeof question.answer === "boolean";
    if (question.type === "multi") return validMulti(question);
    if (question.type === "numeric") {
      return Number.isFinite(question.answer) && Number.isFinite(question.tolerance) && question.tolerance >= 0;
    }
    return (question.prompt.match(/___/g) || []).length === 1 &&
      Array.isArray(question.accept) && question.accept.length > 0 && question.accept.every(hasText) && hasText(question.displayAnswer);
  }

  function normalizeBank(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
        payload.schemaVersion !== BANK_SCHEMA || !Array.isArray(payload.questions) ||
        payload.questions.length !== QUESTION_COUNT) throw new Error("invalid-placement-bank");
    const seen = new Set();
    for (const question of payload.questions) {
      if (!validQuestion(question) || seen.has(question.id)) throw new Error("invalid-placement-question");
      seen.add(question.id);
    }
    return payload.questions;
  }

  function isCorrect(question, response) {
    if (response === undefined || response === null) return false;
    if (question.type === "choice") return Number(response) === question.answer;
    if (question.type === "boolean") return response === question.answer;
    if (question.type === "multi") {
      if (!Array.isArray(response)) return false;
      const actual = [...new Set(response.map(Number))].sort((a, b) => a - b);
      const expected = [...question.answers].sort((a, b) => a - b);
      return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
    }
    if (question.type === "numeric") {
      const actual = numericValue(response);
      return Number.isFinite(actual) && Math.abs(actual - question.answer) <= question.tolerance;
    }
    const answer = normalizedText(response);
    return !!answer && question.accept.some((accepted) => normalizedText(accepted) === answer);
  }

  function bandForScore(score, total = QUESTION_COUNT) {
    if (!Number.isInteger(score) || score < 0 || score > total || total !== QUESTION_COUNT) {
      throw new TypeError("Invalid placement score");
    }
    if (score <= 6) return "foundation";
    if (score <= 11) return "applied";
    return "advanced";
  }

  function weakestTopic(topicStats) {
    return TOPIC_ORDER.reduce((weakest, topic) => {
      const current = topicStats[topic];
      const prior = topicStats[weakest];
      const currentRate = current.total ? current.correct / current.total : 1;
      const priorRate = prior.total ? prior.correct / prior.total : 1;
      return currentRate < priorRate ? topic : weakest;
    }, TOPIC_ORDER[0]);
  }

  function recommendedTopicFor(band, weakest, score) {
    if (band === "foundation") return "ols";
    if (score === QUESTION_COUNT) return "gmm";
    if (band === "applied" && weakest === "gmm") return "iv2sls";
    return weakest;
  }

  function courseRoute(band, recommendedTopic) {
    if (!PLACEMENT_BANDS.includes(band) || !TOPIC_ORDER.includes(recommendedTopic)) {
      throw new TypeError("Invalid placement route");
    }
    if (band === "foundation") return Object.freeze(["ols", "logit", "did"]);
    return band === "applied" ? APPLIED_ROUTES[recommendedTopic] : ADVANCED_ROUTES[recommendedTopic];
  }

  function grade(questions, responses) {
    if (!Array.isArray(questions) || questions.length !== QUESTION_COUNT || !Array.isArray(responses)) {
      throw new TypeError("Invalid placement submission");
    }
    const topicStats = Object.fromEntries(TOPIC_ORDER.map((topic) => [topic, { correct: 0, total: 0 }]));
    const details = questions.map((question, index) => {
      const correct = isCorrect(question, responses[index]);
      topicStats[question.topic].total += 1;
      if (correct) topicStats[question.topic].correct += 1;
      return { question, response: responses[index], correct };
    });
    const score = details.filter((detail) => detail.correct).length;
    const band = bandForScore(score);
    const weakest = weakestTopic(topicStats);
    const recommendedTopic = recommendedTopicFor(band, weakest, score);
    return { score, total: QUESTION_COUNT, band, weakestTopic: weakest, recommendedTopic, topicStats, details };
  }

  function normalizeResult(value) {
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        !PLACEMENT_BANDS.includes(value.band) || !Number.isInteger(value.score) ||
        value.total !== QUESTION_COUNT || value.score < 0 || value.score > value.total ||
        bandForScore(value.score, value.total) !== value.band || !validDay(value.completedDay) ||
        !TOPIC_ORDER.includes(value.recommendedTopic)) return null;
    return {
      band: value.band,
      score: value.score,
      total: value.total,
      completedDay: value.completedDay,
      recommendedTopic: value.recommendedTopic,
    };
  }

  const TEST_API = Object.freeze({
    QUESTION_COUNT,
    PLACEMENT_TYPES,
    PLACEMENT_BANDS,
    TOPIC_ORDER,
    COURSES,
    normalizeBank,
    isCorrect,
    bandForScore,
    recommendedTopicFor,
    courseRoute,
    grade,
    normalizeResult,
  });

  if (typeof document === "undefined") {
    globalThis.__IEWTPlacementTest = TEST_API;
    return;
  }

  const byId = (id) => document.getElementById(id);
  const quiz = byId("quizFrame") && byId("quizFrame").frame;
  const GROUPS = Object.freeze({ foundation: "Foundation", applied: "Applied", advanced: "Advanced" });
  let film = null;
  let bars = null;
  let replay = null;
  let methods = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }
  function plain(node, text) { if (quiz) quiz.typeset(node, text); else node.textContent = text; return node; }
  function said(node, item, key, at) { return quiz ? quiz.say(node, item, key, at) : plain(node, at === undefined ? item[key] : item[key][at]); }

  function announce(message, tone = "") {
    const status = byId("placementStatus");
    if (!status) return;
    status.className = `q-status placement-status${tone ? ` placement-status--${tone}` : ""}`;
    status.textContent = message || "";
  }

  function focusHeading(heading) {
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      if (heading.isConnected && document.activeElement !== heading) heading.focus({ preventScroll: true });
    });
  }

  function mode(on) {
    document.body.dataset.story = on ? "on" : "off";
    scrollTo(0, 0);
  }

  function placementStore() {
    return window.IEWTStorage && typeof window.IEWTStorage.placement === "function" ? window.IEWTStorage : null;
  }

  function readSavedResult() {
    try {
      const store = placementStore();
      return store ? normalizeResult(store.placement()) : null;
    } catch {
      return null;
    }
  }

  async function persistResult(result) {
    if (window.Auth && typeof window.Auth.savePlacement === "function") {
      try {
        const saved = await window.Auth.savePlacement(result);
        const placement = saved && typeof saved === "object" ? normalizeResult(saved.placement) : null;
        return {
          saved: !!placement && saved.saved !== false,
          synced: !!placement && saved.synced === true,
        };
      } catch {

        return { saved: false, synced: false };
      }
    }
    const store = placementStore();
    if (!store || typeof store.setPlacement !== "function") return { saved: false, synced: false };
    try {
      store.setPlacement(result);
      return { saved: true, synced: false };
    } catch {
      return { saved: false, synced: false };
    }
  }

  async function clearSavedResult() {
    if (window.Auth && typeof window.Auth.clearPlacement === "function") {
      try {
        return (await window.Auth.clearPlacement()) !== false;
      } catch {
        return false;
      }
    }
    const store = placementStore();
    if (!store || typeof store.setPlacement !== "function") return false;
    try {
      store.setPlacement(null);
      return true;
    } catch {
      return false;
    }
  }

  function loadBank() {
    if (bankPromise) return bankPromise;
    const version = document.documentElement.dataset.assetVersion;
    const suffix = version ? `?v=${encodeURIComponent(version)}` : "";
    bankPromise = fetch(`/assets/data/placement-bank.json${suffix}`, {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    }).then(async (response) => {
      if (!response.ok) throw new Error("placement-bank-unavailable");
      return normalizeBank(await response.json());
    }).catch((error) => {
      bankPromise = null;
      throw error;
    });
    return bankPromise;
  }

  function formatCompletedDay(day) {
    if (!validDay(day)) return day;
    const [year, month, date] = day.split("-").map(Number);
    return new Date(year, month - 1, date, 12).toLocaleDateString(undefined, {
      year: "numeric", month: "short", day: "numeric",
    });
  }

  function resultBandTitle(band) {
    if (band === "foundation") return "Foundation builder";
    if (band === "applied") return "Applied practitioner";
    return "Advanced econometrician";
  }

  function routeRows(band, recommendedTopic) {
    const list = el("ol", "q-route placement-route");
    courseRoute(band, recommendedTopic).forEach((topic, index) => {
      const course = COURSES[topic], item = document.createElement("li"), link = el("a", "", course.title);
      link.href = course.href;
      item.append(el("span", "q-route__n", String(index + 1)), link);
      list.append(item);
    });
    return list;
  }

  function privacy() {
    const note = el("p", "note placement-privacy", "No points are awarded. Your answers stay on this page and are never stored or sent. Only the ");
    note.append(el("span", "q-nb", "five-field"), " placement summary is saved.");
    return note;
  }

  function methodMap() {
    methods = byId("placementMethods") || methods || el("div", "q-map");
    return methods;
  }

  function drawMap(cut, fetchBank) {
    if (!film) return;
    const paint = (questions, still) => {
      const app = byId("placementApp");
      if (session || replay || !app || app.dataset.view !== "cover") return;
      film.show((box) => quiz.art.map(box, { total: QUESTION_COUNT, topics: TOPIC_ORDER, marks: questions.map((question, i) => ({ i, topic: question.topic, state: "wait" })) }), { cut: still });
    };
    paint([], cut);
    if (fetchBank || bankPromise) loadBank().then((questions) => paint(questions, false)).catch(() => {});
  }

  function clearButton() {
    const clear = el("button", "btn btn--quiet", "Clear saved result");
    clear.type = "button";
    clear.dataset.plain = "";
    clear.addEventListener("click", async () => {
      clear.disabled = true;
      announce("Clearing the saved result…");
      if (await clearSavedResult()) {
        renderIntro("Saved placement result cleared.", { cleared: true });
        announce("Saved placement result cleared.", "success");
      } else {
        clear.disabled = false;
        announce("The saved result could not be cleared. Nothing changed; please try again.", "error");
      }
    });
    return clear;
  }

  function renderIntro(message = introMessage, options = {}) {
    session = null;
    replay = null;
    introMessage = message || "";
    const live = byId("placementLive");
    const app = byId("placementApp");
    if (!live || !app) return;
    app.dataset.view = "cover";
    app.setAttribute("aria-busy", "false");
    app.setAttribute("aria-labelledby", "placementAppTitle");
    app.setAttribute("aria-describedby", "placementAppDescription");

    const saved = readSavedResult();
    if (saved) {
      renderSaved(saved, message, options);
      return;
    }
    const wrap = el("div", "q-cover placement-intro");
    const words = el("div", "q-cover__say");
    const heading = el("h2", "lead", "A diagnostic, not an exam.");
    heading.id = "placementAppTitle";
    const description = el("p", "q-cover__more", "Fifteen questions over seven methods find your first course.");
    description.id = "placementAppDescription";
    const actions = el("div", "btns placement-intro__actions"), start = el("button", "btn btn--big placement-primary", "Begin"), courses = el("a", "btn btn--quiet", "Browse courses");
    start.type = "button";
    start.addEventListener("click", () => { void startDiagnostic(start); });
    courses.href = "/lab/";
    actions.append(start, courses);
    words.append(heading, description, actions, privacy());
    wrap.append(words, methodMap());
    live.replaceChildren(wrap);
    mode(false);
    drawMap(options.focus === false, options.cleared !== true);
    announce(message || "");
    if (options.focus !== false) focusHeading(heading);
  }

  function renderSaved(saved, message, options) {
    const app = byId("placementApp"), course = COURSES[saved.recommendedTopic], route = courseRoute(saved.band, saved.recommendedTopic);
    methodMap();
    app.dataset.view = "end";
    const wrap = el("div", "q-end placement-intro"), words = el("div", "q-end__say");
    const heading = el("h2", "", `${resultBandTitle(saved.band)} · ${saved.score}/${saved.total}`);
    heading.id = "placementAppTitle";
    const description = el("p", "q-end__line", `Completed ${formatCompletedDay(saved.completedDay)}. Retake it when your coursework has moved on.`);
    description.id = "placementAppDescription";
    const actions = el("div", "btns placement-intro__actions"), go = startLink(course), start = el("button", "btn btn--quiet", "Retake diagnostic");
    start.type = "button";
    start.dataset.plain = "";
    start.addEventListener("click", () => { void startDiagnostic(start); });
    actions.append(go, start, clearButton());
    words.append(heading, description, routeRows(saved.band, saved.recommendedTopic), actions);
    const picture = el("div", "q-pic q-pic--sky");
    picture.setAttribute("aria-hidden", "true");
    wrap.append(words, picture);
    byId("placementLive").replaceChildren(wrap);
    mode(false);
    announce(message || "");
    if (film) film.sky(picture, (of) => ({ progress: window.IEWTStorage.progress(), after: window.IEWTStorage.skillMastery ? window.IEWTStorage.skillMastery() : {}, today: localDay(), route, first: of(route[0])[0] }));
    if (options.focus !== false) focusHeading(heading);
  }

  async function startDiagnostic(button) {
    const app = byId("placementApp");
    if (!app) return;
    app.setAttribute("aria-busy", "true");
    if (button) button.disabled = true;
    announce("Loading the diagnostic…");
    try {
      const questions = await loadBank();
      session = { questions, responses: new Array(questions.length), index: 0, completed: false };
      replay = null;
      bars = quiz ? quiz.bars(questions.length, questions.map((q, i) => i > 0 && q.difficulty !== questions[i - 1].difficulty)) : null;
      announce("");
      renderQuestion();
    } catch {
      app.setAttribute("aria-busy", "false");
      if (button) button.disabled = false;
      announce("The diagnostic could not load. Your saved learning data is unchanged; please try again.", "error");
    }
  }

  function currentAnsweredCount() {
    return session.responses.reduce((count, value) => count + (value !== undefined ? 1 : 0), 0);
  }

  function storyTop(total, at, marks, leave, label) {
    const top = el("header", "q-top"), head = el("div", "q-head"), progress = document.createElement("progress");
    progress.className = "visually-hidden";
    progress.max = total;
    progress.value = label === "Questions answered" ? currentAnsweredCount() : at + 1;
    progress.setAttribute("aria-label", label);
    if (bars) { bars.set(at, marks); top.append(bars.host); }
    const out = el("button", "iconbtn iconbtn--close");
    out.type = "button";
    out.setAttribute("aria-label", leave[0]);
    out.addEventListener("click", leave[1]);
    top.append(progress, head);
    return { top, head, out };
  }

  function makeRows(question, response, key, still) {
    const fieldset = el("fieldset", `q-rows placement-options${question.type === "boolean" ? " q-rows--two" : ""}`);
    fieldset.append(el("legend", "visually-hidden", question.type === "multi" ? "Select every correct answer" : "Choose one answer"));
    const own = question.type === "boolean" ? { choices: ["True", "False"] } : question;
    own.choices.forEach((_, index) => {
      const value = question.type === "boolean" ? index === 0 : index;
      const id = `placement-answer-${key}-${index}`;
      const row = el("label", "q-row placement-option");
      row.htmlFor = id;
      row.style.setProperty("--i", String(4 + index));
      const input = document.createElement("input");
      input.id = id;
      input.name = "placement-answer";
      input.type = question.type === "multi" ? "checkbox" : "radio";
      input.value = String(value);
      input.checked = question.type === "multi" ? Array.isArray(response) && response.includes(index) : response === value;
      input.disabled = !!still;
      const dot = el("i", "q-at"), tap = el("span", "q-key", String(index + 1));
      dot.setAttribute("aria-hidden", "true");
      tap.setAttribute("aria-hidden", "true");
      row.append(input, dot, said(el("span", "q-txt"), own, "choices", index), tap);
      row.classList.toggle("is-on", input.checked);
      fieldset.append(row);
    });
    return fieldset;
  }

  function makeWritten(question, response, key) {
    const id = `placement-answer-${key}`, input = document.createElement("input");
    input.id = id;
    input.name = "placement-answer";
    input.type = "text";
    input.autocomplete = "off";
    input.value = response === undefined ? "" : String(response);
    input.setAttribute("aria-label", question.type === "numeric" ? "Numeric answer" : "Answer for the blank");
    if (question.type === "numeric") {
      input.placeholder = "?";
      const wrap = el("div", "q-write placement-written"), dot = el("i", "q-at");
      input.className = "q-input placement-input";
      input.inputMode = "decimal";
      dot.setAttribute("aria-hidden", "true");
      wrap.append(dot, input);
      if (hasText(question.unit)) wrap.append(el("span", "q-unit placement-input__unit", question.unit));
      return { wrap, input };
    }
    input.className = "q-blank placement-input";
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "none");
    return { wrap: null, input };
  }

  function readResponse(form, question) {
    if (question.type === "choice" || question.type === "boolean") {
      const input = form.querySelector("input[name='placement-answer']:checked");
      if (!input) return { answered: false };
      return { answered: true, value: question.type === "boolean" ? input.value === "true" : Number(input.value) };
    }
    if (question.type === "multi") {
      const values = [...form.querySelectorAll("input[name='placement-answer']:checked")].map((input) => Number(input.value));
      return values.length ? { answered: true, value: values } : { answered: false };
    }
    const input = form.elements.namedItem("placement-answer");
    const value = input ? String(input.value).trim() : "";
    return value ? { answered: true, value } : { answered: false };
  }

  function showQuestionError(form) {
    const error = form.querySelector(".placement-question__error");
    if (!error) return;
    error.hidden = false;
    error.textContent = `${wanted(form)} first.`;
  }

  const wanted = (form) => (form.querySelector("input[type='text']") ? "Enter an answer" : "Choose an answer");

  function promptLine(question, blank) {
    const prompt = el("div", "q-line placement-question__prompt");
    prompt.id = "placementQuestionPrompt";
    if (!blank) return said(prompt, question, "prompt");
    if (quiz) return quiz.gap(prompt, question, "prompt", blank);
    const [before, ...after] = question.prompt.split("___");
    prompt.append(before, blank, after.join("___"));
    return prompt;
  }

  function wordsFor(question, blank) {
    const words = el("div", "q-say"), spec = quiz && quiz.art.OWN[question.id];
    if (spec && spec.figure) words.append(quiz.big(question, spec.figure));
    const prompt = promptLine(question, blank);
    prompt.classList.toggle("is-lone", !words.firstChild);
    words.append(prompt);
    return words;
  }

  function spot(form, question) {
    if (!film) return;
    if (question.type === "numeric" || question.type === "fill") {
      const input = form.elements.namedItem("placement-answer"), wrap = form.querySelector(".q-write"), filled = !!input.value.trim();
      if (wrap) { wrap.classList.toggle("is-on", filled); film.sit(filled ? wrap.querySelector(".q-at") : null); }
      return;
    }
    const rows = [...form.querySelectorAll(".q-row")], on = rows.filter((row) => row.querySelector("input").checked);
    rows.forEach((row) => row.classList.toggle("is-on", on.includes(row)));
    const last = on.find((row) => row.contains(document.activeElement)) || on[on.length - 1];
    film.sit(last ? last.querySelector(".q-at") : null);
  }

  function renderQuestion() {
    if (!session || session.completed) return;
    const app = byId("placementApp");
    const live = byId("placementLive");
    if (!app || !live) return;
    const question = session.questions[session.index], last = session.index === session.questions.length - 1;
    app.dataset.view = "ask";
    app.setAttribute("aria-busy", "false");
    app.setAttribute("aria-labelledby", "placementQuestionTitle");
    app.setAttribute("aria-describedby", "placementQuestionPrompt");

    const heading = el("h2", "", `Question ${session.index + 1}`);
    heading.id = "placementQuestionTitle";
    const { top, head, out } = storyTop(session.questions.length, session.index, session.responses.map((v, i) => (v !== undefined && i !== session.index ? "done" : "")), ["Leave the diagnostic", () => renderIntro("")], "Questions answered");
    head.append(heading, el("p", "", question.topicTitle), out);

    const form = el("form", "q-ask placement-form is-new");
    form.noValidate = true;
    form.setAttribute("aria-labelledby", heading.id);
    form.setAttribute("aria-describedby", "placementQuestionPrompt");
    const prior = session.responses[session.index], rows = question.type === "choice" || question.type === "boolean" || question.type === "multi";
    const written = rows ? null : makeWritten(question, prior, session.index);
    form.append(wordsFor(question, question.type === "fill" ? written.input : null));
    const picture = el("div", "q-pic");
    picture.setAttribute("aria-hidden", "true");
    form.append(picture);
    const answers = el("div", "q-ans");
    if (rows) answers.append(makeRows(question, prior, session.index));
    else if (written.wrap) answers.append(written.wrap);
    const error = el("p", "visually-hidden placement-question__error");
    error.hidden = true;
    error.setAttribute("role", "alert");
    answers.append(error);
    form.append(answers);

    const actions = el("div", "q-acts placement-question__actions");
    const next = el("button", "btn placement-primary");
    next.type = "submit";
    const back = el("button", "btn btn--quiet q-back");
    back.type = "button";
    back.setAttribute("aria-label", "Back");
    back.disabled = session.index === 0;
    const goBack = () => {
      if (session.index === 0) return;
      const draft = readResponse(form, question);
      if (draft.answered) session.responses[session.index] = draft.value;
      session.index -= 1;
      renderQuestion();
    };
    back.addEventListener("click", goBack);
    session.back = goBack;
    back.hidden = session.index === 0;
    actions.append(next, back);
    form.append(actions);
    const name = () => { const on = readResponse(form, question).answered; next.classList.toggle("btn--soft", !on); next.textContent = !on ? wanted(form) : last ? "Find my level" : "Continue"; };
    const lit = () => { name(); error.hidden = true; spot(form, question); };
    form.addEventListener("input", lit);
    form.addEventListener("change", lit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (session.completed) return;
      const answer = readResponse(form, question);
      if (!answer.answered) {
        showQuestionError(form);
        return;
      }
      session.responses[session.index] = answer.value;
      if (!last) {
        session.index += 1;
        renderQuestion();
      } else {
        void finishDiagnostic(next);
      }
    });
    if (film) quiz.fade(app);
    live.replaceChildren(top, form);
    mode(true);
    announce(`Question ${session.index + 1} of ${session.questions.length}. ${question.topicTitle}.`, "quiet");
    name();
    if (quiz) quiz.room(form);
    if (film) film.show(quiz.art.specFor(question));
    if (prior !== undefined) spot(form, question);
    focusHeading(heading);
  }

  function responseText(question, response) {
    if (response === undefined || response === null) return "No answer";
    if (question.type === "choice") return question.choices[Number(response)] || "No answer";
    if (question.type === "boolean") return response ? "True" : "False";
    if (question.type === "multi") return Array.isArray(response) ? response.map((index) => question.choices[index]).filter(Boolean).join("; ") : "No answer";
    return String(response);
  }

  function correctAnswerText(question) {
    if (question.type === "choice") return question.choices[question.answer];
    if (question.type === "boolean") return question.answer ? "True" : "False";
    if (question.type === "multi") return question.answers.map((index) => question.choices[index]).join("; ");
    if (question.type === "numeric") return `${question.answer}${hasText(question.unit) ? ` ${question.unit}` : ""}`;
    return question.displayAnswer;
  }

  function renderMarked() {
    const app = byId("placementApp"), live = byId("placementLive");
    if (!replay || !app || !live) return;
    const { list, at, outcome } = replay, detail = list[at], question = detail.question, number = outcome.details.indexOf(detail) + 1;
    app.dataset.view = "ask";
    const heading = el("h2", "", `Answer ${number}`);
    heading.id = "placementQuestionTitle";
    app.setAttribute("aria-labelledby", heading.id);
    app.setAttribute("aria-describedby", "placementQuestionPrompt");
    const { top, head, out } = storyTop(list.length, at, list.map((d, i) => (i < at ? (d.correct ? "on" : "off") : "")), ["Back to the result", () => showResult()], "Answers read");
    head.append(heading, el("p", "", question.topicTitle), out);
    const page = el("div", "q-ask is-new is-marked");
    page.append(wordsFor(question, question.type === "fill" ? el("em", "q-filled", question.displayAnswer.split(",")[0]) : null));
    const picture = el("div", "q-pic");
    picture.setAttribute("aria-hidden", "true");
    page.append(picture);
    const answers = el("div", "q-ans"), rows = question.type === "choice" || question.type === "boolean" || question.type === "multi";
    if (rows) {
      const set = makeRows(question, detail.response, "r" + number, true);
      const right = question.type === "multi" ? question.answers : question.type === "boolean" ? [question.answer ? 0 : 1] : [question.answer];
      const chosen = question.type === "multi" ? detail.response || [] : question.type === "boolean" ? [detail.response ? 0 : 1] : [detail.response];
      [...set.querySelectorAll(".q-row")].forEach((row, i) => { row.classList.toggle("is-right", right.includes(i)); row.classList.toggle("is-miss", chosen.includes(i) && !right.includes(i)); });
      answers.append(set);
    } else {
      const told = el("p", "q-told");
      told.append(el("span", detail.correct ? "" : "is-off", responseText(question, detail.response)));
      if (!detail.correct) told.append(" ", el("b", "", correctAnswerText(question)));
      answers.append(told);
    }
    const why = whyBlock(detail);
    page.classList.toggle("has-why", !!why.querySelector(".q-because"));
    answers.append(why);
    page.append(answers);
    const actions = el("div", "q-acts"), next = el("button", "btn", at === list.length - 1 ? "Back to the result" : "Next"), back = el("button", "btn btn--quiet q-back");
    next.type = back.type = "button";
    back.setAttribute("aria-label", "Back");
    back.hidden = at === 0;
    replay.go = () => { if (replay.at === list.length - 1) showResult(); else { replay.at += 1; renderMarked(); } };
    replay.back = () => { if (replay.at > 0) { replay.at -= 1; renderMarked(); } };
    next.addEventListener("click", replay.go);
    back.addEventListener("click", replay.back);
    actions.append(next, back);
    page.append(actions);
    if (film) quiz.fade(app);
    live.replaceChildren(top, page);
    mode(true);
    if (film) { film.show(quiz.art.specFor(question)); setTimeout(() => { if (page.isConnected) film.verdict(detail.correct); }, quiz.reduced() ? 0 : 1150); }
    focusHeading(heading);
  }

  function whyBlock(detail) {
    const why = el("div", "q-why is-new"), { question } = detail, item = { why: question.why, whyHtml: question.whyHtml, explain: question.explanation, explainHtml: question.explanationHtml };
    why.append(el("strong", "", detail.correct ? "Correct." : "Not quite."));
    const own = quiz && question.type === "choice" ? quiz.reasons(item, detail.response, question.answer) : [];
    why.append(...own, ...(quiz ? quiz.tell(item, own.length > 0) : [el("p", "", question.explanation)]));
    return why;
  }

  function showResult() {
    const { outcome, result } = replay;
    replay.list = null;
    renderResults(outcome, result);
  }

  function openAnswers(outcome, result, list, at = 0) {
    replay = { outcome, result, list, at };
    bars = quiz ? quiz.bars(list.length) : null;
    renderMarked();
  }

  function renderExplanations(outcome, result) {
    const section = el("section", "q-below placement-explanations"), title = el("h2", "", "Your fifteen answers");
    title.id = "placementAnswers";
    section.setAttribute("aria-labelledby", title.id);
    section.append(title, renderTopicProfile(outcome, result));
    outcome.details.forEach((detail, index) => {
      const disclosure = document.createElement("details");
      disclosure.className = `placement-explanation ${detail.correct ? "is-correct" : "is-review"}`;
      const summary = document.createElement("summary");
      summary.append(el("span", "placement-explanation__number", String(index + 1)),
        plain(el("span", "placement-explanation__topic"), detail.question.prompt.replace(/___\.?/, "…")),
        el("strong", "", detail.correct ? "Correct" : "Missed"));
      const body = el("div", "placement-explanation__body");
      body.append(said(el("div", "placement-explanation__prompt"), detail.question, "prompt"));
      const answers = el("dl", "placement-explanation__answers");
      answers.append(el("dt", "", "Your answer"), detail.question.type === "choice" && Number.isInteger(detail.response) ? said(el("dd"), detail.question, "choices", detail.response) : plain(el("dd"), responseText(detail.question, detail.response)),
        el("dt", "", "Correct answer"), detail.question.type === "choice" ? said(el("dd"), detail.question, "choices", detail.question.answer) : plain(el("dd"), correctAnswerText(detail.question)));
      body.append(answers, said(el("p"), detail.question, "explanation"));
      disclosure.append(summary, body);
      section.append(disclosure);
    });
    return section;
  }

  function renderTopicProfile(outcome, result) {
    const list = el("ul", "q-profile placement-topic-profile"), total = outcome.details.length;
    list.setAttribute("aria-label", "Correct answers by method");
    TOPIC_ORDER.forEach((topic) => {
      const stats = outcome.topicStats[topic], item = document.createElement("li"), road = el("div", "q-road"), own = outcome.details.map((detail, i) => [detail, i]).filter(([detail]) => detail.question.topic === topic);
      road.style.setProperty("--got", String(stats.correct / stats.total));
      own.forEach(([detail, i], n) => {
        const at = (i + 0.5) / total, from = n ? (own[n - 1][1] + i + 1) / 2 / total : 0, to = n < own.length - 1 ? (own[n + 1][1] + i + 1) / 2 / total : 1;
        const open = el("button", `q-shot ${detail.correct ? "is-on" : "is-off"}`), dot = el("i");
        open.type = "button";
        open.setAttribute("aria-label", `Answer ${i + 1}, ${detail.correct ? "correct" : "missed"}. Read why.`);
        open.style.cssText = `left:${(from * 100).toFixed(3)}%;width:${((to - from) * 100).toFixed(3)}%`;
        dot.style.left = `${((at - from) / (to - from) * 100).toFixed(3)}%`;
        open.append(dot);
        open.addEventListener("click", () => openAnswers(outcome, result, outcome.details, i));
        road.append(open);
      });
      item.append(el("span", "", COURSES[topic].short), road, el("strong", "", `${stats.correct}/${stats.total}`));
      list.append(item);
    });
    return list;
  }

  async function finishDiagnostic(button) {
    if (!session || session.completed) return;
    session.completed = true;
    if (button) button.disabled = true;
    const outcome = grade(session.questions, session.responses);
    const result = {
      band: outcome.band,
      score: outcome.score,
      total: outcome.total,
      completedDay: localDay(),
      recommendedTopic: outcome.recommendedTopic,
    };
    renderResults(outcome, result);
    announce("Your route is ready. Saving the five-field placement summary…");
    const save = await persistResult(result);
    if (!save.saved) announce("Your route is ready, but this browser could not save the summary. Your course progress is unchanged.", "error");
    else if (save.synced) announce("Saved to your learning profile.", "success");
    else announce("Saved on this device.", "success");
  }

  function coverageSentence(outcome) {
    if (outcome.band === "foundation") return "Every route rests on least squares. Build it first, then binary outcomes and causal design.";
    const rate = (topic) => (outcome.topicStats[topic].total ? outcome.topicStats[topic].correct / outcome.topicStats[topic].total : 1);
    const lowest = Math.min(...TOPIC_ORDER.map(rate));
    if (lowest === 1) return "Full marks in every method. The route starts at the most advanced course.";
    if (outcome.recommendedTopic !== outcome.weakestTopic) return `${COURSES[outcome.weakestTopic].short} is your weakest method. It rests on ${COURSES[outcome.recommendedTopic].short}, so that comes first.`;
    const tied = TOPIC_ORDER.filter((topic) => rate(topic) === lowest).map((topic) => COURSES[topic].short);
    if (tied.length === 1) return `${tied[0]} is your weakest method, so the route starts there.`;
    const others = tied.slice(1), list = others.length > 1 ? `${others.slice(0, -1).join(", ")} and ${others[others.length - 1]}` : others[0];
    return `${tied[0]} shares your lowest score with ${list}. The earliest comes first.`;
  }

  function startLink(course) {
    const link = el("a", "btn btn--big placement-primary"), text = el("span", "", `Start ${course.short}`);
    link.href = course.href;
    text.append(el("span", "q-wide", ", lesson 1"));
    link.append(text);
    return link;
  }

  function renderResults(outcome, result) {
    const live = byId("placementLive");
    const app = byId("placementApp");
    if (!live || !app) return;
    app.dataset.view = "end";
    app.setAttribute("aria-busy", "false");
    app.setAttribute("aria-labelledby", "placementResultTitle");
    app.removeAttribute("aria-describedby");
    replay = { outcome, result, list: null, at: 0 };
    const wrap = el("div", "q-end placement-results"), words = el("div", "q-end__say");

    const score = el("p", "q-score placement-score");
    score.setAttribute("aria-label", `${outcome.score} correct out of ${outcome.total}`);
    score.setAttribute("role", "img");
    score.append(el("strong", "", outcome.score), el("span", "", `of ${outcome.total} correct`));
    const heading = el("h2", "", resultBandTitle(outcome.band));
    heading.id = "placementResultTitle";
    const course = COURSES[outcome.recommendedTopic];
    words.append(score, heading, el("p", "q-end__line", coverageSentence(outcome)), routeRows(outcome.band, outcome.recommendedTopic));
    const actions = el("div", "btns placement-results__actions");
    actions.append(startLink(course));
    const missed = outcome.details.filter((detail) => !detail.correct);
    const see = el("button", "btn btn--quiet", missed.length ? `See the ${missed.length === 1 ? "one" : missed.length} missed` : "See all fifteen");
    see.type = "button";
    see.addEventListener("click", () => openAnswers(outcome, result, missed.length ? missed : outcome.details));
    actions.append(see);
    words.append(actions);
    const picture = el("div", "q-pic q-pic--sky");
    picture.setAttribute("aria-hidden", "true");
    wrap.append(words, picture);

    const more = el("div", "q-more"), retake = el("button", "btn btn--quiet", "Retake diagnostic"), lab = el("a", "btn btn--quiet", "Return to the Lab");
    retake.type = "button";
    retake.dataset.plain = "";
    lab.dataset.plain = "";
    lab.href = "/lab/";
    retake.addEventListener("click", () => { void startDiagnostic(retake); });
    more.append(retake, clearButton(), lab);

    const answers = renderExplanations(outcome, result);
    answers.append(more);
    answers.append(el("p", "note placement-results__no-points", "The result awards no points, completes no lesson and leaves the review queue as it is."));
    live.replaceChildren(wrap, answers);
    mode(false);
    if (film) film.sky(picture, (of) => {
      const route = courseRoute(outcome.band, outcome.recommendedTopic), after = {};
      TOPIC_ORDER.forEach((topic) => { const stats = outcome.topicStats[topic], own = of(topic); own.slice(0, Math.round(own.length * stats.correct / stats.total)).forEach((id) => { after[id] = { level: 3, dueDay: null }; }); });
      return { after, route, first: of(route[0])[0] };
    });
    focusHeading(heading);
  }

  function init() {
    const app = byId("placementApp");
    if (quiz && app) {
      film = quiz.stage(app);
      quiz.hands(app, {
        live: () => document.body.dataset.story === "on",
        go() { if (replay && replay.list) { replay.go(); return; } const form = app.querySelector("form.placement-form"); if (form) form.requestSubmit(); },
        back() { if (replay && replay.list) replay.back(); else if (session && session.back) session.back(); },
        pick(n) { const form = app.querySelector("form.placement-form"); return !!form && quiz.pick(form, n); },
        walk(step, target) { const form = app.querySelector("form.placement-form"); return !!form && quiz.walk(form, step, target); },
      });
    }
    renderIntro("", { focus: false });
    document.addEventListener("iewt:auth-ready", () => {
      if (!session && !replay) renderIntro(introMessage, { focus: false });
    });
    document.addEventListener("iewt:owner-changed", () => {
      if (!session && !replay) renderIntro("", { focus: false });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
