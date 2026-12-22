(() => {
  "use strict";
  const app = document.getElementById("challengeApp");
  if (!app) return;
  const live = document.getElementById("challengeLive");
  const frame = document.getElementById("quizFrame"), quiz = frame && frame.frame;
  const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = String(text); return node; };
  const said = (node, text) => { if (quiz) quiz.typeset(node, text); else node.textContent = text; return node; };
  const mode = (on) => { document.body.dataset.story = on ? "on" : "off"; scrollTo(0, 0); };
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const courseId = new URLSearchParams(location.search).get("course");
  let state = null;
  let film = null;
  let bars = null;
  let act = null;

  function choose(items) {
    const skills = window.SKILL_CATALOG || [];
    const eligible = courseId && window.TOPIC_BY_ID?.[courseId] ? skills.filter((skill) => skill.courseId === courseId).map((skill) => skill.id) : skills.map((skill) => skill.id);
    const mastery = window.IEWTStorage.skillMastery();
    const selected = courseId ? eligible.slice(0, 12) : window.SkillMasteryScheduler.selectWeakestSkills(eligible, mastery, day(), 3);
    const rotation = Number(day().replaceAll("-", "")) % 3;
    const questions = [];
    for (const skillId of selected) {
      const variants = items.filter((item) => item.skillId === skillId);
      const count = courseId ? 1 : 2;
      for (let offset = 0; offset < count && offset < variants.length; offset++) questions.push(variants[(rotation + offset) % variants.length]);
    }
    return questions.slice(0, courseId ? 12 : 6);
  }

  function top() {
    const head = el("header", "q-top"), row = el("div", "q-head"), item = state.items[state.index], topic = window.TOPIC_BY_ID?.[item.courseId];
    const progress = document.createElement("progress"), course = el("p"), link = el("a", "review-question__course", topic?.title || item.courseId), out = el("a", "iconbtn iconbtn--close");
    progress.className = "visually-hidden";
    progress.max = state.items.length;
    progress.value = state.index;
    progress.setAttribute("aria-label", "Questions completed");
    link.href = "/lab/" + (topic?.slug || "") + "/";
    course.append(link);
    out.href = "/lab/";
    out.setAttribute("aria-label", "Leave the challenge");
    const position = el("span", "q-pos", `Question ${state.index + 1} of ${state.items.length}`);
    position.id = "challengePosition";
    row.append(position, course, el("span", "q-save review-save-mode", "Saved on this device"), out);
    if (bars) { bars.set(state.index, state.marks); head.append(bars.host); }
    head.append(progress, row);
    return head;
  }

  function why(host, kind, title, lines, note) {
    host.hidden = false;
    host.className = "q-why review-feedback is-new is-" + kind;
    host.replaceChildren(el("strong", "", title), ...lines.filter(Boolean).map((line) => said(el("p"), line)));
    if (note) host.append(el("p", "q-note review-feedback__save", note));
    host.focus({ preventScroll: true });
    const box = host.getBoundingClientRect(), room = innerHeight - (document.querySelector(".q-acts")?.offsetHeight || 0);
    if (box.bottom > room) scrollBy({ top: Math.min(box.bottom - room + 12, box.top - 80), behavior: quiz && quiz.reduced() ? "auto" : "smooth" });
  }

  function render() {
    if (state.index >= state.items.length) return finish();
    const item = state.items[state.index], form = el("form", "q-ask review-form is-new"), words = el("div", "q-say");
    app.dataset.view = "ask";
    form.noValidate = true;
    const title = el("h2", "q-name is-big", item.title);
    title.id = "challengeQuestion";
    title.tabIndex = -1;
    form.setAttribute("aria-labelledby", title.id);
    words.append(title, said(el("p", "q-line review-question__prompt"), item.prompt));
    const picture = el("div", "q-pic"), answers = el("div", "q-ans"), rows = el("fieldset", "q-rows review-options"), feedback = el("div", "q-why review-feedback"), hint = said(el("p", "q-hint"), item.hint);
    picture.setAttribute("aria-hidden", "true");
    rows.append(el("legend", "visually-hidden", "Choose one answer"));
    item.choices.forEach((choice, index) => {
      const row = el("label", "q-row review-option"), input = document.createElement("input"), dot = el("i", "q-at"), key = el("span", "q-key", index + 1);
      input.type = "radio";
      input.name = "answer";
      input.value = String(index);
      input.id = row.htmlFor = `challenge-${state.index}-${index}`;
      row.style.setProperty("--i", String(4 + index));
      dot.setAttribute("aria-hidden", "true");
      key.setAttribute("aria-hidden", "true");
      row.append(input, dot, said(el("span", "q-txt"), choice), key);
      rows.append(row);
    });
    hint.hidden = true;
    hint.tabIndex = -1;
    feedback.id = "challengeFeedback";
    feedback.tabIndex = -1;
    feedback.hidden = true;
    feedback.setAttribute("role", "status");
    answers.append(rows, hint, feedback);
    const actions = el("div", "q-acts review-actions"), submit = el("button", "btn btn--soft", "Check answer"), help = el("button", "btn btn--quiet", "Hint");
    submit.type = "submit";
    help.type = "button";
    help.id = "challengeHint";
    help.dataset.plain = "";
    actions.append(submit, help);
    form.append(words, picture, answers, actions);
    live.replaceChildren(top(), form);
    mode(true);
    if (film) film.show(quiz.art.specFor(item));
    title.focus({ preventScroll: true });
    act = { form, go: () => form.requestSubmit() };

    let hinted = false, answered = false;
    help.addEventListener("click", () => { hinted = true; help.disabled = true; hint.hidden = false; hint.focus({ preventScroll: true }); });
    form.addEventListener("change", () => {
      if (answered) return;
      const on = [...rows.querySelectorAll(".q-row")].find((row) => row.querySelector("input").checked);
      rows.querySelectorAll(".q-row").forEach((row) => row.classList.toggle("is-on", row === on));
      submit.classList.toggle("btn--soft", !on);
      if (film) film.sit(on ? on.querySelector(".q-at") : null);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (answered) { if (!submit.disabled) { state.index++; render(); } return; }
      const selected = form.querySelector('input[name="answer"]:checked');
      if (!selected) { why(feedback, "hint", "Choose an answer first.", []); return; }
      answered = true;
      submit.disabled = true;
      const correct = Number(selected.value) === item.answer;
      if (correct) state.correct++;
      state.marks[state.index] = correct ? "on" : "off";
      const before = window.IEWTStorage.skillMastery()[item.skillId];
      if (!(item.skillId in state.before)) state.before[item.skillId] = before || null;
      form.querySelectorAll("input").forEach((input) => { input.disabled = true; });
      form.classList.remove("is-new");
      form.classList.add("is-marked");
      [...rows.querySelectorAll(".q-row")].forEach((row, index) => { row.classList.toggle("is-right", index === item.answer); row.classList.toggle("is-miss", index === Number(selected.value) && !correct); });
      hint.hidden = true;
      help.hidden = true;
      why(feedback, correct ? "correct" : "incorrect", correct ? "On the line" : "Off the line", quiz ? quiz.first(item.explain) : [item.explain], "Saving…");
      if (film) film.verdict(correct);
      const result = window.Auth?.recordSkillAttempt ? await window.Auth.recordSkillAttempt(item.skillId, item.id, { correct, hinted }) : null;
      if (!form.isConnected) return;
      feedback.querySelector(".q-note").textContent = result?.synced ? "Saved to your account." : "Saved on this device.";
      submit.disabled = false;
      submit.textContent = state.index === state.items.length - 1 ? "See results" : "Next question";
    });
  }

  function finish() {
    const total = state.items.length, percent = Math.round(100 * state.correct / total), badge = courseId && percent >= 80, held = window.IEWTStorage.skillMastery(), wrap = el("div", "q-end review-empty"), words = el("div", "q-end__say");
    app.dataset.view = "end";
    act = null;
    const score = el("p", "q-score");
    score.append(el("strong", "", state.correct), el("span", "", `of ${total} on the line`));
    const title = el("h2", "", `${percent}% correct`);
    title.tabIndex = -1;
    words.append(score, title, el("p", "q-end__line", badge ? "Course challenge badge earned. The skill schedule is updated." : percent >= 80 ? "Strong recall. The skill schedule is updated." : "The weakest skills now return for review."));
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
      const version = document.documentElement.dataset.assetVersion;
      const response = await fetch(`/assets/data/challenge-bank.json${version ? `?v=${version}` : ""}`, { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("challenge-bank-unavailable");
      const payload = await response.json();
      if (!payload || payload.schemaVersion !== 1 || !Array.isArray(payload.items)) throw new Error("invalid-challenge-bank");
      const items = choose(payload.items);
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
  void init();
})();
