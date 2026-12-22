(() => {
  "use strict";

  const SUPPORTED_TYPES = new Set(["quiz", "truefalse", "multi", "numeric", "fillblank"]);
  const TYPE_LABELS = Object.freeze({
    quiz: "Single choice",
    truefalse: "True or false",
    multi: "Select all that apply",
    numeric: "Numeric response",
    fillblank: "Fill in the blank",
  });

  let initialized = false;
  const files = new Map();
  let startGeneration = 0;
  let state = null;

  const byId = (id) => document.getElementById(id);
  const quiz = byId("quizFrame") && byId("quizFrame").frame;
  let film = null;
  let bars = null;
  let act = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }
  function said(node, item, key, at) { if (quiz) quiz.say(node, item, key, at); else node.textContent = at === undefined ? item[key] : item[key][at]; return node; }
  function mode(on) { document.body.dataset.story = on ? "on" : "off"; scrollTo(0, 0); }

  function localDay(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function attemptId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    const random = Math.random().toString(36).slice(2, 14);
    return `review-${Date.now().toString(36)}-${random}`;
  }

  function hasText(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function validChoiceQuestion(item) {
    return Array.isArray(item.choices) && item.choices.length >= 2 &&
      item.choices.every(hasText) && Number.isInteger(item.answer) &&
      item.answer >= 0 && item.answer < item.choices.length;
  }

  function validMultiQuestion(item) {
    if (!Array.isArray(item.choices) || item.choices.length < 2 || !item.choices.every(hasText) ||
        !Array.isArray(item.answers) || !item.answers.length) return false;
    const answers = new Set(item.answers);
    return answers.size === item.answers.length &&
      item.answers.every((value) => Number.isInteger(value) && value >= 0 && value < item.choices.length);
  }

  function validItem(item) {
    if (!item || typeof item !== "object" || Array.isArray(item) ||
        !hasText(item.id) || !/^[A-Za-z0-9._:-]{1,128}$/.test(item.id) || !hasText(item.courseId) ||
        !Number.isInteger(item.stageIndex) || item.stageIndex < 0 ||
        !SUPPORTED_TYPES.has(item.type) || !hasText(item.title) || !hasText(item.prompt)) return false;

    if (item.type === "quiz") return validChoiceQuestion(item);
    if (item.type === "truefalse") return typeof item.answer === "boolean";
    if (item.type === "multi") return validMultiQuestion(item);
    if (item.type === "numeric") return Number.isFinite(Number(item.answer));
    return Array.isArray(item.accept) && item.accept.length > 0 && item.accept.every(hasText);
  }

  const suffix = document.documentElement.dataset.assetVersion ? `?v=${encodeURIComponent(document.documentElement.dataset.assetVersion)}` : "";

  function readFile(name) {
    if (files.has(name)) return files.get(name);
    const wanted = fetch(`/assets/data/${name}.json${suffix}`, {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    }).then(async (response) => {
      if (!response.ok) throw new Error("review-bank-unavailable");
      const payload = await response.json();
      if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
          payload.schemaVersion !== 2 || !Array.isArray(payload.items || payload.courses)) {
        throw new Error("invalid-review-bank");
      }
      return payload;
    });
    files.set(name, wanted);
    wanted.catch(() => files.delete(name));
    return wanted;
  }

  function readCatalogue() {
    if (window.REVIEW_ITEMS) return Promise.resolve(window.REVIEW_ITEMS);
    return new Promise((done) => {
      const script = document.createElement("script");
      script.src = `/assets/js/review-catalog.js${suffix}`;
      script.onload = () => done(window.REVIEW_ITEMS || null);
      script.onerror = () => { script.remove(); done(null); };
      document.head.append(script);
    });
  }

  async function loadBank(progress, mastery, today) {
    const whole = await readFile("review-bank");
    let met = whole.courses && whole.courses.filter((id) => Array.isArray(progress[id] && progress[id].done) && progress[id].done.length);
    if (met && met.length > 3) {
      const list = await readCatalogue();
      const due = list && new Set(window.MasteryScheduler.selectSession(list, mastery, progress, today, 5).map((item) => item.courseId));
      if (due) met = met.filter((id) => due.has(id));
    }
    if (met && !met.length) return [];
    const parts = met ? await Promise.all(met.map((id) => readFile(`review-bank/${id}`))) : [whole];
    const seen = new Set();
    const items = parts.flatMap((part) => part.items).filter((item) => {
      if (!validItem(item) || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
    if (!items.length) throw new Error("empty-review-bank");
    if (quiz) parts.forEach((part) => quiz.glyphs(part.glyphs));
    return items;
  }

  function courseMeta(item) {
    const catalogue = window.TOPIC_BY_ID && window.TOPIC_BY_ID[item.courseId];
    const title = hasText(item.courseTitle) ? item.courseTitle.trim() :
      catalogue && hasText(catalogue.title) ? catalogue.title : item.courseId.toUpperCase();
    const candidateSlug = hasText(item.courseSlug) ? item.courseSlug.trim() : catalogue && catalogue.slug;
    const slug = typeof candidateSlug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(candidateSlug) ? candidateSlug : null;
    return { title, href: slug ? `/lab/${slug}/` : "/lab/" };
  }

  function saveMode() {
    const auth = window.Auth;
    if (auth && typeof auth.isSignedIn === "function" && auth.isSignedIn()) return "Account sync on";
    if (auth && typeof auth.status === "function" && auth.status() === "checking") return "Checking saved progress";
    return "Saved on this device";
  }

  function refreshSaveMode() {
    document.querySelectorAll("[data-review-save-mode]").forEach((node) => {
      node.textContent = saveMode();
    });
  }

  function setFallbackError(message) {
    const app = byId("reviewApp");
    const status = byId("reviewBootStatus");
    if (app) app.setAttribute("aria-busy", "false");
    if (status) {
      status.classList.add("is-error");
      status.textContent = message;
    }
  }

  function revealLive(content) {
    const app = byId("reviewApp");
    const fallback = byId("reviewFallback");
    const live = byId("reviewLive");
    if (!app || !fallback || !live) return;
    live.replaceChildren(content);
    fallback.hidden = true;
    live.hidden = false;
    app.setAttribute("aria-busy", "false");
  }

  function readMastery() {
    const value = window.IEWTStorage.mastery();
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return value.items && typeof value.items === "object" && !Array.isArray(value.items) ? { ...value.items } : { ...value };
  }

  function readProgress() {
    const value = window.IEWTStorage.progress();
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }

  function hasCompletedWork(progress) {
    return Object.values(progress).some((entry) => Array.isArray(entry && entry.done) && entry.done.length > 0);
  }

  function returning() {
    const days = new Map();
    for (const record of Object.values(readMastery())) if (record && record.dueDay) days.set(record.dueDay, (days.get(record.dueDay) || 0) + 1);
    return [...days].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }

  function dayName(day, today) {
    const [y, m, d] = day.split("-").map(Number), at = new Date(y, m - 1, d, 12), [ty, tm, td] = today.split("-").map(Number), gap = Math.round((at - new Date(ty, tm - 1, td, 12)) / 864e5);
    if (gap === 1) return "tomorrow";
    return gap > 1 && gap < 7 ? `on ${at.toLocaleDateString("en", { weekday: "long" })}` : `on ${at.toLocaleDateString("en", { month: "long", day: "numeric" })}`;
  }

  function renderEmpty(progress) {
    const some = hasCompletedWork(progress), today = localDay(), ahead = returning().filter(([day]) => day > today), wrap = el("div", "q-end review-empty"), words = el("div", "q-end__say");
    const heading = el("h2", "", some ? "You are caught up for today." : "Complete an assessment to unlock review.");
    heading.id = "reviewEmptyTitle";
    words.append(heading, el("p", "q-end__line", some ?
      (ahead.length ? `Nothing is due. ${ahead[0][1] === 1 ? "One question returns" : `${ahead[0][1]} questions return`} ${dayName(ahead[0][0], today)}.` : "Nothing is due. Questions return here on their review dates.") :
      "Review draws on questions you have answered in a lesson. Answer one and it returns here."));
    const actions = el("div", "btns review-empty__actions"), library = el("a", "btn btn--big", some ? "Continue learning" : "Choose a course");
    library.href = "/lab/";
    actions.append(library);
    words.append(actions);
    const picture = el("div", "q-pic q-pic--sky");
    picture.setAttribute("aria-hidden", "true");
    wrap.append(words, picture);
    revealLive(wrap);
    byId("reviewApp").dataset.view = "end";
    act = null;
    mode(false);
    if (!film) return;
    if (!some || !ahead.length) { film.sky(picture, (of) => ({ progress, first: some ? null : of("ols")[0] })); return; }
    picture.dataset.draw = "";
    film.show((box) => quiz.art.horizon(box, { today, days: ahead }));
  }

  function createSessionHeader() {
    const top = el("header", "q-top review-session__head"), head = el("div", "q-head"), position = el("span", "q-pos", `Question 1 of ${state.items.length}`);
    position.id = "reviewPosition";
    const course = el("p");
    course.id = "reviewCourse";
    const save = el("span", "q-save review-save-mode", saveMode());
    save.dataset.reviewSaveMode = "";
    const progress = document.createElement("progress");
    progress.className = "visually-hidden";
    progress.id = "reviewProgress";
    progress.max = state.items.length;
    progress.value = 0;
    progress.setAttribute("aria-label", "Questions completed");
    const out = el("a", "iconbtn iconbtn--close");
    out.href = "/lab/";
    out.setAttribute("aria-label", "Leave the review");
    head.append(position, course, save, out);
    bars = quiz ? quiz.bars(state.items.length) : null;
    if (bars) top.append(bars.host);
    top.append(progress, head);
    return top;
  }

  function updateSessionHeader(completed = state.index) {
    const position = byId("reviewPosition");
    const progress = byId("reviewProgress");
    if (position) position.textContent = `Question ${Math.min(state.index + 1, state.items.length)} of ${state.items.length}`;
    if (progress) progress.value = Math.max(0, Math.min(state.items.length, completed));
    if (bars) bars.set(state.index, state.items.map((item, i) => (i < completed ? (state.missed.has(item.id) ? "off" : "on") : state.missed.has(item.id) ? "miss" : "")));
  }

  function makeChoiceField(item, name, sessionKey) {
    const fieldset = el("fieldset", `q-rows review-options${item.type === "truefalse" ? " q-rows--two" : ""}`);
    fieldset.append(el("legend", "visually-hidden", item.type === "multi" ? "Select every correct answer" : "Choose one answer"));
    const choices = item.type === "truefalse" ? { choices: ["True", "False"] } : item;
    choices.choices.forEach((_, index) => {
      const id = `review-${sessionKey}-${state.index}-${index}`;
      const label = el("label", "q-row review-option");
      label.htmlFor = id;
      label.style.setProperty("--i", String(4 + index));
      const input = document.createElement("input");
      input.id = id;
      input.name = name;
      input.type = item.type === "multi" ? "checkbox" : "radio";
      input.value = item.type === "truefalse" ? String(index === 0) : String(index);
      const dot = el("i", "q-at"), key = el("span", "q-key", String(index + 1));
      dot.setAttribute("aria-hidden", "true");
      key.setAttribute("aria-hidden", "true");
      label.append(input, dot, said(el("span", "q-txt"), choices, "choices", index), key);
      fieldset.append(label);
    });
    return fieldset;
  }

  function makeWritten(item, sessionKey) {
    const input = document.createElement("input");
    input.id = `review-written-${sessionKey}-${state.index}`;
    input.name = "review-answer";
    input.type = "text";
    input.autocomplete = "off";
    input.setAttribute("aria-label", item.type === "numeric" ? "Numeric answer" : "Answer for the blank");
    if (item.type === "numeric") {
      const wrap = el("div", "q-write review-written"), dot = el("i", "q-at");
      input.className = "q-input review-input";
      input.inputMode = "decimal";
      input.placeholder = "?";
      dot.setAttribute("aria-hidden", "true");
      wrap.append(dot, input);
      if (hasText(item.unit)) wrap.append(el("span", "q-unit review-input__unit", item.unit.trim()));
      return { wrap, input };
    }
    input.className = "q-blank review-input";
    input.spellcheck = false;
    input.setAttribute("autocapitalize", "none");
    return { wrap: null, input };
  }

  function promptLine(item, blank) {
    const prompt = el("div", "q-line review-question__prompt");
    if (!blank) return said(prompt, item, "prompt");
    if (quiz) return quiz.gap(prompt, item, "prompt", blank);
    const [before, ...after] = item.prompt.split("___");
    prompt.append(before, blank, after.join("___"));
    return prompt;
  }

  function normalizedText(value) {
    return String(value == null ? "" : value).normalize("NFKC").toLocaleLowerCase("en").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[{}]/g, "").trim().replace(/\s+/g, " ")
      .replace(/^[\s"'(]+|[\s"'.,;:!?)]+$/g, "").replace(/^the\s+/, "");
  }

  function numericValue(value) {
    const text = String(value).trim();
    if (!text) return NaN;
    const normalized = text.includes(",") && !text.includes(".") ? text.replace(",", ".") : text;
    return Number(normalized);
  }

  function readAnswer(form, item) {
    if (item.type === "quiz" || item.type === "truefalse") {
      const checked = form.querySelector("input[name='review-answer']:checked");
      return checked ? { answered: true, value: checked.value } : { answered: false };
    }
    if (item.type === "multi") {
      const values = [...form.querySelectorAll("input[name='review-answer']:checked")].map((input) => Number(input.value));
      return values.length ? { answered: true, value: values } : { answered: false };
    }
    const input = form.elements.namedItem("review-answer");
    const value = input ? input.value : "";
    return String(value).trim() ? { answered: true, value } : { answered: false };
  }

  function isCorrect(item, response) {
    if (item.type === "quiz") return Number(response) === item.answer;
    if (item.type === "truefalse") return (response === "true") === item.answer;
    if (item.type === "multi") {
      const actual = [...response].sort((a, b) => a - b);
      const expected = [...item.answers].sort((a, b) => a - b);
      return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
    }
    if (item.type === "fillblank") {
      const answer = normalizedText(response);
      return item.accept.some((accepted) => normalizedText(accepted) === answer);
    }

    const actual = numericValue(response);
    const expected = Number(item.answer);
    if (!Number.isFinite(actual) || !Number.isFinite(expected)) return false;
    const absolute = Number(item.tol ?? item.tolerance);
    const relative = Number(item.rtol);
    const absTol = Number.isFinite(absolute) && absolute >= 0 ? absolute : 0;
    const relTol = Number.isFinite(relative) && relative >= 0 ? relative * Math.abs(expected) : 0;
    const tolerance = Math.max(absTol, relTol, Number.EPSILON * Math.max(1, Math.abs(expected)) * 8);
    return Math.abs(actual - expected) <= tolerance;
  }

  function told(item, whole) {
    const parts = [];
    if (hasText(item.explain)) parts.push(...(quiz ? quiz.tell(item, whole) : [el("p", "", item.explain.trim())]));
    if (hasText(item.why) && item.why.trim() !== String(item.explain || "").trim()) parts.push(said(el("p"), item, "why"));
    return parts;
  }

  function reasons(item, taken, right) { return quiz ? quiz.reasons(item, taken, right) : []; }

  function setFeedback(feedback, kind, title, lines = [], saveText = "") {
    feedback.className = `q-why review-feedback is-new${kind ? ` is-${kind}` : ""}`;
    feedback.replaceChildren(el("strong", "", title), ...lines);
    if (saveText) { const note = el("p", "q-note review-feedback__save", saveText); feedback.append(note); if (quiz) quiz.kept(byId("reviewApp"), note, saveText); }
    feedback.hidden = false;
    feedback.focus({ preventScroll: true });
    if (film) film.fit();
    if (quiz) quiz.reveal(feedback);
  }

  function resultSaveText(result) {
    if (result && result.duplicate) return "The original attempt was recovered; it was not counted twice.";
    if (result && result.synced) return "Saved to your account.";
    if (window.Auth && typeof window.Auth.isSignedIn === "function" && window.Auth.isSignedIn()) {
      return "Saved on this device. Account sync will retry when the connection is available.";
    }
    return "Saved on this device.";
  }

  function projectRecord(item, pending) {
    return window.MasteryScheduler.apply(state.mastery[item.id], {
      correct: pending.correct,
      hinted: pending.hinted,
      today: state.today,
      attemptId: pending.attemptId,
    });
  }

  function spot(form, item) {
    if (!film) return;
    if (item.type === "numeric" || item.type === "fillblank") {
      const input = form.elements.namedItem("review-answer"), wrap = form.querySelector(".q-write"), filled = !!input.value.trim();
      if (wrap) { wrap.classList.toggle("is-on", filled); film.sit(filled ? wrap.querySelector(".q-at") : null); }
      return;
    }
    const rows = [...form.querySelectorAll(".q-row")], on = rows.filter((row) => row.querySelector("input").checked);
    rows.forEach((row) => row.classList.toggle("is-on", on.includes(row)));
    const last = on.find((row) => row.contains(document.activeElement)) || on[on.length - 1];
    film.sit(last ? last.querySelector(".q-at") : null);
  }

  function rightRows(item) {
    if (item.type === "multi") return item.answers;
    if (item.type === "truefalse") return [item.answer ? 0 : 1];
    return item.type === "quiz" ? [item.answer] : [];
  }

  function renderQuestion() {
    const item = state.items[state.index];
    const host = byId("reviewQuestionHost");
    if (!item || !host) return;

    updateSessionHeader(state.index);
    const course = courseMeta(item), spot0 = byId("reviewCourse");
    if (spot0) { const link = el("a", "review-question__course", course.title); link.href = course.href; spot0.replaceChildren(link); }
    const form = el("form", "q-ask review-form is-new");
    form.noValidate = true;
    form.setAttribute("aria-labelledby", "reviewQuestionTitle");
    const words = el("div", "q-say"), title = said(el("h2", `q-name${/^check$/i.test(item.title.trim()) ? " visually-hidden" : ""}`), item, "title");
    title.id = "reviewQuestionTitle";
    title.tabIndex = -1;
    const sessionKey = state.sessionKey, rows = item.type === "quiz" || item.type === "truefalse" || item.type === "multi";
    const written = rows ? null : makeWritten(item, sessionKey), figure = quiz && quiz.big(item);
    words.append(title);
    if (figure) words.prepend(figure);
    const prompt = promptLine(item, item.type === "fillblank" ? written.input : null);
    prompt.classList.toggle("is-lone", !figure && item.prompt.length < 150);
    words.append(prompt);
    if (hasText(item.lead)) words.append(said(el("p", "q-lead review-question__lead"), item, "lead"));
    const picture = el("div", "q-pic");
    picture.setAttribute("aria-hidden", "true");
    const answers = el("div", "q-ans");
    if (rows) answers.append(makeChoiceField(item, "review-answer", sessionKey));
    else if (written.wrap) answers.append(written.wrap);

    const actions = el("div", "q-acts review-form__actions");
    const wanted = written ? "Enter an answer" : "Choose an answer", submit = el("button", "btn btn--soft", wanted), ask = el("p", "visually-hidden");
    submit.type = "submit";
    ask.setAttribute("role", "alert");
    actions.append(submit);

    let hintButton = null;
    let hint = null;
    let hinted = false;
    if (hasText(item.hint)) {
      hintButton = el("button", "btn btn--quiet", "Hint");
      hintButton.type = "button";
      hintButton.dataset.plain = "";
      hintButton.setAttribute("aria-expanded", "false");
      hintButton.setAttribute("aria-controls", "reviewHint");
      hint = said(el("p", "q-hint review-hint"), item, "hint");
      hint.id = "reviewHint";
      hint.hidden = true;
      hintButton.addEventListener("click", () => {
        hinted = true;
        state.hintedItems.add(item.id);
        const willShow = hint.hidden;
        hint.hidden = !willShow;
        hintButton.setAttribute("aria-expanded", String(willShow));
        hintButton.textContent = willShow ? "Hide hint" : "Hint";
        if (willShow) hint.focus({ preventScroll: true });
        if (film) film.fit();
        if (willShow && quiz) quiz.reveal(hint);
      });
      hint.tabIndex = -1;
      actions.append(hintButton);
    }
    actions.append(ask);

    const feedback = el("div", "q-why review-feedback");
    feedback.hidden = true;
    feedback.tabIndex = -1;
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.setAttribute("aria-atomic", "true");
    if (hint) answers.append(hint);
    answers.append(feedback);
    form.append(words, picture, answers, actions);
    if (film) quiz.fade(byId("reviewApp"));
    host.replaceChildren(form);
    scrollTo(0, 0);
    if (quiz) quiz.room(form);
    if (film) film.show(quiz.art.specFor(item));
    title.focus({ preventScroll: true });

    const controls = [...form.querySelectorAll("input")];
    let pending = null;
    let busy = false;
    let settled = false;
    let tries = 0;
    const lit = () => { if (settled) return; const on = readAnswer(form, item).answered; submit.classList.toggle("btn--soft", !on); if (!pending) submit.textContent = on ? "Check" : tries ? "Try again" : wanted; spot(form, item); };
    form.addEventListener("input", lit);
    form.addEventListener("change", lit);
    act = { form, go: () => { const next = actions.querySelector("[data-next]"); if (next) next.click(); else form.requestSubmit(); } };

    function disableInputs(disabled) {
      controls.forEach((control) => { control.disabled = disabled; });
      if (hintButton) hintButton.disabled = disabled;
    }

    async function persistPending() {
      if (!pending || busy) return;
      busy = true;
      submit.disabled = true;
      submit.textContent = "Saving…";
      disableInputs(true);

      try {
        const projected = projectRecord(item, pending);
        const result = await window.Auth.recordMasteryAttempt(item.id, {
          correct: pending.correct,
          hinted: pending.hinted,
          attemptId: pending.attemptId,
          day: state.today,
        });
        state.mastery[item.id] = result && result.record ? result.record : projected;
        state.totalAttempts += 1;
        const itemAttempts = (state.attemptsByItem.get(item.id) || 0) + 1;
        state.attemptsByItem.set(item.id, itemAttempts);
        const savedPending = pending;
        pending = null;
        const chosen = form.querySelectorAll(".q-row");

        if (savedPending.correct) {
          settled = true;
          state.solved += 1;
          if (itemAttempts === 1 && !state.hintedItems.has(item.id)) state.firstTry += 1;
          updateSessionHeader(state.index + 1);
          form.classList.remove("is-new");
          form.classList.add("is-marked");
          rightRows(item).forEach((i) => chosen[i] && chosen[i].classList.add("is-right"));
          if (hint) hint.hidden = true;
          const own = item.type === "quiz" ? reasons(item, item.answer, item.answer) : [];
          form.classList.toggle("has-why", own.length > 0);
          setFeedback(feedback, "correct", "Correct.", [...own, ...told(item, own.length > 0)], resultSaveText(result));
          submit.hidden = true;
          if (hintButton) hintButton.hidden = true;
          const next = el("button", "btn", state.index === state.items.length - 1 ? "See session summary" : "Next question");
          next.type = "button";
          next.dataset.next = "";
          next.addEventListener("click", () => {
            if (state.index === state.items.length - 1) finishSession();
            else {
              state.index += 1;
              renderQuestion();
            }
          }, { once: true });
          actions.prepend(next);
          if (film) film.verdict(true);
          if (quiz) quiz.reveal(feedback);
        } else {
          const taken = item.type === "multi" ? savedPending.answer.find((at) => !item.answers.includes(at)) : item.type === "quiz" ? Number(savedPending.answer) : -1;
          const nudge = reasons(item, taken, -1);
          state.missed.add(item.id);
          updateSessionHeader(state.index);
          setFeedback(feedback, "wrong", "Not quite.", itemAttempts >= 2 ? [...nudge, ...told(item, nudge.length > 0)] : nudge, resultSaveText(result));
          disableInputs(false);
          controls.forEach((control) => { const row = control.closest(".q-row"); if (row) { row.classList.toggle("is-tried", item.type !== "multi" && control.checked || row.classList.contains("is-tried")); row.classList.remove("is-on"); } if (control.type !== "text") control.checked = false; });
          tries += 1;
          submit.disabled = false;
          submit.classList.add("btn--soft");
          submit.textContent = "Try again";
          if (film) film.verdict(false, { state: "ask" });
          if (quiz) quiz.reveal(feedback);
        }
      } catch {
        setFeedback(feedback, "error", "Your answer was graded, but it could not be saved.", [
          el("p", "", "Retry the save before continuing. The same attempt identifier will be reused, so a delayed response cannot count it twice."),
        ]);
        submit.disabled = false;
        submit.textContent = "Retry saving answer";
      } finally {
        busy = false;
      }
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (busy || settled) return;
      if (pending) {
        void persistPending();
        return;
      }
      const response = readAnswer(form, item);
      if (!response.answered) {
        ask.textContent = "";
        ask.textContent = `${wanted} first.`;
        return;
      }
      pending = {
        correct: isCorrect(item, response.value),
        answer: response.value,
        hinted,
        attemptId: attemptId(),
      };
      void persistPending();
    });
  }

  function renderSession() {
    const session = el("section", "review-session");
    session.setAttribute("aria-label", "Daily mastery review session");
    session.append(createSessionHeader());
    const host = el("div", "q-host");
    host.id = "reviewQuestionHost";
    session.append(host);
    byId("reviewApp").dataset.view = "ask";
    mode(true);
    revealLive(session);
    renderQuestion();
  }

  function skillsOf(item) { return (item.skillIds || []).filter((id) => window.SKILL_BY_ID && window.SKILL_BY_ID[id]); }

  function comesBack() {
    const days = state.items.map((item) => ({ due: (state.mastery[item.id] || {}).dueDay, again: state.missed.has(item.id) })).filter((d) => d.due), all = days.map((d) => d.due).sort(), first = all[0], last = all[all.length - 1];
    if (!first) return "";
    const again = days.filter((d) => d.again).map((d) => d.due).sort(), rest = days.filter((d) => !d.again).map((d) => d.due).sort();
    if (again.length && rest.length && again[again.length - 1] < rest[0]) return "What needed another try returns sooner. The rest rests longer.";
    if (first !== last) return `The first returns ${dayName(first, state.today)}, the last ${dayName(last, state.today)}.`;
    return all.length === 1 ? `It returns ${dayName(first, state.today)}.` : `All ${all.length} return ${dayName(first, state.today)}.`;
  }

  function finishSession() {
    if (!state || state.solved !== state.items.length) return;

    if (state.items.length >= 1 && window.Gamify && typeof window.Gamify.touch === "function") {
      try { void window.Gamify.touch(); }
      catch {   }
    }

    act = null;
    byId("reviewApp").dataset.view = "end";
    const wrap = el("div", "q-end q-end--sky review-summary"), words = el("div", "q-end__say");
    const heading = el("h2", "", "Today’s retrieval work is done.");
    heading.id = "reviewSummaryTitle";
    heading.tabIndex = -1;
    words.append(heading, el("p", "q-end__line review-summary__intro", [state.firstTry === state.items.length ? "Every concept came back at the first try." : "", comesBack()].filter(Boolean).join(" ")));

    const back = el("ul", "q-back-on");
    back.setAttribute("aria-label", "When each question returns");
    state.items.forEach((item) => {
      const row = document.createElement("li"), record = state.mastery[item.id], skill = skillsOf(item).map((id) => window.SKILL_BY_ID[id].title)[0] || courseMeta(item).title;
      row.append(el("span", "", skill), el("small", "", record && record.dueDay ? `returns ${dayName(record.dueDay, state.today)}` : ""));
      back.append(row);
    });
    words.append(back);

    const stats = el("dl", "q-stats review-summary__stats");
    [[state.solved, "Concepts reviewed"], [state.firstTry, "First-try recall"], [state.hintedItems.size, "Hints opened"]].forEach(([value, label]) => {
      const cell = el("div");
      cell.append(el("dt", "", value), el("dd", "", label));
      stats.append(cell);
    });
    words.append(stats);

    const actions = el("div", "btns review-summary__actions");
    const more = el("button", "btn btn--big", "Review more concepts");
    more.type = "button";
    more.addEventListener("click", () => { void startSession(); });
    const academy = el("a", "btn btn--quiet", "Return to the Lab");
    academy.href = "/lab/";
    actions.append(more, academy);
    words.append(actions, el("p", "note review-summary__note", `${state.totalAttempts} answer${state.totalAttempts === 1 ? "" : "s"} saved. Course points stay as they were.`));
    const picture = el("div", "q-pic q-pic--sky");
    picture.setAttribute("aria-hidden", "true");
    wrap.append(words, picture);
    revealLive(wrap);
    mode(false);
    const before = skyLevels(state.before), after = skyLevels(state.mastery), stars = [...new Set(state.items.flatMap(skillsOf))], progress = state.progress, today = state.today;
    if (film) film.sky(picture, () => ({ before, after, stars, progress, today }));
    heading.focus({ preventScroll: true });
  }

  function skyLevels(records) {
    const levels = { ...(typeof window.IEWTStorage.skillMastery === "function" ? window.IEWTStorage.skillMastery() : {}) };
    state.items.forEach((item) => { const record = records[item.id]; if (record) skillsOf(item).forEach((id) => { const held = levels[id]; levels[id] = { level: Math.max(held ? held.level : 0, record.level || 0), dueDay: null, attempts: 1 }; }); });
    return levels;
  }

  function dependenciesReady() {
    return !!(window.IEWTStorage && typeof window.IEWTStorage.mastery === "function" &&
      typeof window.IEWTStorage.progress === "function" && window.MasteryScheduler &&
      typeof window.MasteryScheduler.selectSession === "function" &&
      typeof window.MasteryScheduler.apply === "function" && window.Auth &&
      typeof window.Auth.recordMasteryAttempt === "function");
  }

  async function startSession() {
    const generation = ++startGeneration;
    const app = byId("reviewApp");
    if (app) app.setAttribute("aria-busy", "true");

    try {
      if (!dependenciesReady()) throw new Error("review-dependencies-unavailable");
      const authReady = typeof window.Auth.whenReady === "function" ? window.Auth.whenReady() : Promise.resolve();
      await Promise.all([readFile("review-bank"), authReady]);
      if (generation !== startGeneration) return;

      const mastery = readMastery();
      const progress = readProgress();
      const today = localDay();
      const bank = await loadBank(progress, mastery, today);
      if (generation !== startGeneration) return;
      const selected = window.MasteryScheduler.selectSession(bank, mastery, progress, today, 5);
      const eligible = Array.isArray(selected) ? selected.filter(validItem).slice(0, 5) : [];
      if (!eligible.length) {
        state = null;
        renderEmpty(progress);
        return;
      }

      state = {
        bank,
        mastery,
        progress,
        today,
        items: eligible,
        index: 0,
        solved: 0,
        firstTry: 0,
        totalAttempts: 0,
        attemptsByItem: new Map(),
        hintedItems: new Set(),
        missed: new Set(),
        before: { ...mastery },
        sessionKey: attemptId().replace(/[^a-z0-9-]/gi, "").slice(0, 36),
      };
      renderSession();
    } catch {
      if (generation !== startGeneration) return;
      setFallbackError("Today’s review could not be prepared. Your course progress is unchanged; refresh to try again.");
    }
  }

  function init() {
    if (initialized || !byId("reviewApp")) return;
    initialized = true;
    if (quiz) {
      const app = byId("reviewApp");
      film = quiz.stage(app);
      quiz.hands(app, {
        live: () => !!act && document.body.dataset.story === "on",
        go: () => act.go(),
        pick: (n) => quiz.pick(act.form, n),
        walk: (step, target) => quiz.walk(act.form, step, target),
      });
    }
    document.addEventListener("iewt:auth-state", refreshSaveMode);
    document.addEventListener("iewt:synced", refreshSaveMode);
    document.addEventListener("iewt:owner-changed", () => { void startSession(); });
    document.addEventListener("iewt:progress-reset", () => { void startSession(); });
    void startSession();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  }

  init();
})();
