(() => {
  "use strict";
  const app = document.getElementById("challengeApp");
  if (!app) return;
  const live = document.getElementById("challengeLive");
  const byId = (id) => document.getElementById(id), frame = byId("quizFrame"), quiz = frame && frame.frame;
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = String(text); return node; };
  const said = (node, item, key, at) => { if (quiz) quiz.say(node, item, key, at); else node.textContent = at === undefined ? item[key] : item[key][at]; return node; };
  const mode = (on) => { document.body.dataset.story = on ? "on" : "off"; scrollTo(0, 0); };
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const courseId = new URLSearchParams(location.search).get("course");
  let state = null;
  let film = null;
  let bars = null;
  let act = null;

  function chosen() {
    const skills = window.SKILL_CATALOG || [];
    const eligible = courseId && window.TOPIC_BY_ID?.[courseId] ? skills.filter((skill) => skill.courseId === courseId).map((skill) => skill.id) : skills.map((skill) => skill.id);
    return courseId ? eligible.slice(0, 12) : window.SkillMasteryScheduler.selectWeakestSkills(eligible, window.IEWTStorage.skillMastery(), day(), 3);
  }

  async function read(name) {
    const version = document.documentElement.dataset.assetVersion;
    const response = await fetch(`/assets/data/${name}.json${version ? `?v=${version}` : ""}`, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("challenge-bank-unavailable");
    const payload = await response.json();
    if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.items || payload.courses)) throw new Error("invalid-challenge-bank");
    return payload;
  }

  async function bank(skills) {
    const whole = await read("challenge-bank");
    if (!whole.courses) return [whole];
    const wanted = new Set(skills.map((id) => window.SKILL_BY_ID?.[id]?.courseId));
    return Promise.all(whole.courses.filter((id) => wanted.has(id)).map((id) => read(`challenge-bank/${id}`)));
  }

  function choose(items, selected) {
    const rotation = Number(day().replaceAll("-", "")) % 3;
    const questions = [];
    for (const skillId of selected) {
      const variants = items.filter((item) => item.skillId === skillId);
      const count = courseId ? 1 : 2;
      for (let offset = 0; offset < count && offset < variants.length; offset++) questions.push(variants[(rotation + offset) % variants.length]);
    }
    return questions.slice(0, courseId ? 12 : 6);
  }

  function saveMode() { return window.Auth?.isSignedIn?.() ? "Account sync on" : "Saved on this device"; }

  function top() {
    const head = el("header", "q-top"), row = el("div", "q-head"), item = state.items[state.index], topic = window.TOPIC_BY_ID?.[item.courseId];
    const progress = document.createElement("progress"), course = el("p"), link = said(el("a", "review-question__course"), item, "title"), out = el("a", "iconbtn iconbtn--close");
    progress.className = "visually-hidden";
    progress.max = state.items.length;
    progress.value = state.index;
    progress.setAttribute("aria-label", "Questions completed");
    link.href = "/lab/" + (topic?.slug || "") + "/";
    link.title = topic?.title || item.courseId;
    course.append(link);
    out.href = "/lab/";
    out.setAttribute("aria-label", "Leave the challenge");
    const position = el("h2", "", `Question ${state.index + 1} of ${state.items.length}`);
    position.id = "challengePosition";
    position.tabIndex = -1;
    row.append(position, course, el("span", "q-save review-save-mode", saveMode()), out);
    if (bars) { bars.set(state.index, state.marks); head.append(bars.host); }
    head.append(progress, row);
    return head;
  }

  function why(host, kind, title, lines, note) {
    host.hidden = false;
    host.className = "q-why review-feedback is-new is-" + kind;
    host.replaceChildren(el("strong", "", title), ...lines);
    if (note) { const at = el("p", "q-note review-feedback__save", note); host.append(at); if (quiz) quiz.kept(app, at, note); }
    host.focus({ preventScroll: true });
    if (quiz) quiz.reveal(host);
  }

  function render() {
    if (state.index >= state.items.length) return finish();
    const item = state.items[state.index], form = el("form", "q-ask review-form is-new"), words = el("div", "q-say");
    app.dataset.view = "ask";
    form.noValidate = true;
    form.setAttribute("aria-labelledby", "challengePosition");
    form.setAttribute("aria-describedby", "challengeQuestion");
    const prompt = said(el("div", "q-line review-question__prompt"), item, "prompt");
    prompt.id = "challengeQuestion";
    prompt.classList.toggle("is-lone", item.prompt.length < 150);
    words.append(prompt);
    const picture = el("div", "q-pic"), answers = el("div", "q-ans"), rows = el("fieldset", "q-rows review-options"), feedback = el("div", "q-why review-feedback"), hint = said(el("p", "q-hint"), item, "hint");
    picture.setAttribute("aria-hidden", "true");
    rows.append(el("legend", "visually-hidden", "Choose one answer"));
    item.choices.forEach((_, index) => {
      const row = el("label", "q-row review-option"), input = document.createElement("input"), dot = el("i", "q-at"), key = el("span", "q-key", index + 1);
      input.type = "radio";
      input.name = "answer";
      input.value = String(index);
      input.id = row.htmlFor = `challenge-${state.index}-${index}`;
      row.style.setProperty("--i", String(4 + index));
      dot.setAttribute("aria-hidden", "true");
      key.setAttribute("aria-hidden", "true");
      row.append(input, dot, said(el("span", "q-txt"), item, "choices", index), key);
      rows.append(row);
    });
    hint.hidden = true;
    hint.tabIndex = -1;
    feedback.id = "challengeFeedback";
    feedback.tabIndex = -1;
    feedback.hidden = true;
    feedback.setAttribute("role", "status");
    answers.append(rows, hint, feedback);
    const actions = el("div", "q-acts review-actions"), submit = el("button", "btn btn--soft", "Choose an answer"), help = el("button", "btn btn--quiet", "Hint");
    submit.type = "submit";
    help.type = "button";
    help.id = "challengeHint";
    help.dataset.plain = "";
    const ask = el("p", "visually-hidden");
    ask.setAttribute("role", "alert");
    actions.append(submit, help, ask);
    form.append(words, picture, answers, actions);
    if (film) quiz.fade(app);
    live.replaceChildren(top(), form);
    mode(true);
    if (quiz) quiz.room(form);
    if (film) film.show(quiz.art.specFor(item));
    byId("challengePosition").focus({ preventScroll: true });
    act = { form, go: () => form.requestSubmit() };

    let hinted = false, answered = false;
    help.addEventListener("click", () => { hinted = true; help.disabled = true; hint.hidden = false; hint.focus({ preventScroll: true }); if (film) film.fit(); if (quiz) quiz.reveal(hint); });
    form.addEventListener("change", () => {
      if (answered) return;
      const on = [...rows.querySelectorAll(".q-row")].find((row) => row.querySelector("input").checked);
      rows.querySelectorAll(".q-row").forEach((row) => row.classList.toggle("is-on", row === on));
      submit.classList.toggle("btn--soft", !on);
      submit.textContent = on ? "Check" : "Choose an answer";
      if (film) film.sit(on ? on.querySelector(".q-at") : null);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (answered) { if (!submit.disabled) { state.index++; render(); } return; }
      const selected = form.querySelector('input[name="answer"]:checked');
      if (!selected) { ask.textContent = ""; ask.textContent = "Choose an answer first."; return; }
      answered = true;
      submit.disabled = true;
      const correct = Number(selected.value) === item.answer;
      if (correct) state.correct++;
      state.marks[state.index] = correct ? "on" : "off";
      if (bars) bars.set(state.index, state.marks);
      const before = window.IEWTStorage.skillMastery()[item.skillId];
      if (!(item.skillId in state.before)) state.before[item.skillId] = before || null;
      form.querySelectorAll("input").forEach((input) => { input.disabled = true; });
      form.classList.remove("is-new");
      form.classList.add("is-marked");
      [...rows.querySelectorAll(".q-row")].forEach((row, index) => { row.classList.toggle("is-right", index === item.answer); row.classList.toggle("is-miss", index === Number(selected.value) && !correct); });
      hint.hidden = true;
      help.hidden = true;
      const own = quiz ? quiz.reasons(item, Number(selected.value), item.answer) : [];
      form.classList.toggle("has-why", own.length > 0);
      why(feedback, correct ? "correct" : "incorrect", correct ? "Correct." : "Not quite.", [...own, ...(quiz ? quiz.tell(item, own.length > 0) : [el("p", "", item.explain)])], "Saving…");
      if (film) film.verdict(correct);
      if (quiz) quiz.reveal(feedback);
      const result = window.Auth?.recordSkillAttempt ? await window.Auth.recordSkillAttempt(item.skillId, item.id, { correct, hinted }) : null;
      if (!form.isConnected) return;
      const note = feedback.querySelector(".q-note"), where = result?.synced ? "Saved to your account." : "Saved on this device.";
      if (quiz) quiz.kept(app, note, where); else note.textContent = where;
      submit.disabled = false;
      submit.textContent = state.index === state.items.length - 1 ? "See results" : "Next question";
    });
  }

  function finish() {
    const total = state.items.length, percent = Math.round(100 * state.correct / total), badge = courseId && percent >= 80, held = window.IEWTStorage.skillMastery(), wrap = el("div", "q-end q-end--sky review-empty"), words = el("div", "q-end__say");
    app.dataset.view = "end";
    act = null;
    const title = el("h2", "q-score");
    title.append(el("strong", "", state.correct), " ", el("span", "", `of ${total} correct`));
    title.tabIndex = -1;
    words.append(title, el("p", "q-end__line", badge ? "Course challenge badge earned. The skill schedule is updated." : percent >= 80 ? "Strong recall. The skill schedule is updated." : "The weakest skills now return for review."));
    const list = el("ul", "q-back-on");
    list.setAttribute("aria-label", "Each skill, before and after");
    Object.keys(state.before).slice(0, 8).forEach((id) => {
      const row = document.createElement("li"), old = state.before[id] ? state.before[id].level : 0, now = held[id] ? held[id].level : 0;
      row.append(el("span", "", window.SKILL_BY_ID?.[id]?.title || id), el("small", "", old === now ? `level ${now} of 5` : `level ${old} to ${now} of 5`));
      list.append(row);
    });
    words.append(list);
    const actions = el("div", "btns review-empty__actions"), again = el("button", "btn btn--big", "Practice again"), lab = el("a", "btn btn--quiet", "Return to the Lab");
    again.id = "challengeAgain";
    again.type = "button";
    again.addEventListener("click", () => location.reload());
    lab.href = "/lab/";
    actions.append(again, lab);
    words.append(actions);
    const picture = el("div", "q-pic q-pic--sky");
    picture.setAttribute("aria-hidden", "true");
    wrap.append(words, picture);
    live.replaceChildren(wrap);
    mode(false);
    if (film) {
      const before = { ...held };
      for (const id of Object.keys(state.before)) { if (state.before[id]) before[id] = state.before[id]; else delete before[id]; }
      film.sky(picture, () => ({ before, after: held, stars: Object.keys(state.before), progress: window.IEWTStorage.progress(), today: day() }));
    }
    title.focus({ preventScroll: true });
  }

  async function init() {
    try {
      const skills = chosen(), parts = await bank(skills), items = choose(parts.flatMap((part) => part.items), skills);
      if (quiz) parts.forEach((part) => quiz.glyphs(part.glyphs));
      if (!items.length) throw new Error("empty-challenge");
      state = { items, index: 0, correct: 0, marks: items.map(() => ""), before: {} };
      bars = quiz ? quiz.bars(items.length) : null;
      render();
    } catch {
      const wrap = el("div", "q-end review-empty"), words = el("div", "q-end__say"), retry = el("button", "btn btn--big", "Try again"), actions = el("div", "btns");
      app.dataset.view = "end";
      retry.type = "button";
      retry.addEventListener("click", () => location.reload());
      actions.append(retry);
      words.append(el("h2", "", "The challenge could not load."), el("p", "q-end__line", "Your progress is safe. Check the connection and try again."), actions);
      wrap.append(words);
      live.replaceChildren(wrap);
      mode(false);
    }
  }
  if (quiz) {
    film = quiz.stage(app);
    quiz.hands(app, { live: () => !!act && document.body.dataset.story === "on", go: () => act.go(), pick: (n) => quiz.pick(act.form, n), walk: (step, target) => quiz.walk(act.form, step, target) });
  }
  document.addEventListener("iewt:auth-state", () => { const at = app.querySelector(".q-head .q-save"); if (at && !app.querySelector("#challengeFeedback .q-note")) at.textContent = saveMode(); });
  void init();
})();
