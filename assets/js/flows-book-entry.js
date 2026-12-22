(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.bookKit;
  if (!K || UI.bookEntry) return;
  const { h, F } = UI, WAIT_MS = 280, NOTE_MS = 12000;

  function readLine(text, { asOf, known, listed }) {
    let r = K.parseLine(text, { asOf, known });
    if (!r.ok && r.code === "cover") { const again = K.parseLine(text, { asOf }); if (again.ok) r = again; }
    if (!r.ok) return { state: "bad", why: r.why };
    const days = listed(r.pos.t);
    if (days === undefined) return { state: "wait", pos: r.pos };
    if (days === null) return { state: "bad", why: `${r.pos.t} is not covered here.` };
    const d = K.resolvePosition(r.pos, days, asOf);
    return d.ok ? { state: "ok", pos: d.pos, took: d.took, unlisted: d.unlisted } : { state: "date", pos: r.pos, date: d };
  }

  const nearButtons = (l, asOf, onPick) => l.date.near.map((day) => h("button", { type: "button", class: "bk-near", onclick: () => onPick(K.withDate(l.pos, l.date.spec, day)) }, K.sayDay(day, asOf)));

  function mount(o) {
    const { form } = o, q = form.querySelector("input"), add = form.querySelector('[type="submit"]'), attempt = form.querySelector(".bk-try"), read = form.querySelector(".bk-read");
    let at = null, timer = 0, quiet = 0, eager = false, forced = null, fresh = false, asked = 0;

    const look = () => {
      const text = q.value.trim();
      if (!text) return { state: "empty" };
      if (forced && forced.text === text) { const d = K.resolvePosition(forced.pos, o.listed(forced.pos.t) || [], o.asOf()); return d.ok ? { state: "ok", pos: d.pos, took: [], unlisted: d.unlisted } : { state: "date", pos: forced.pos, date: d }; }
      return readLine(text, { asOf: o.asOf(), known: o.known(), listed: o.listed });
    };
    const show = (kind, ...nodes) => { read.dataset.kind = kind; read.replaceChildren(...nodes.filter(Boolean)); read.hidden = false; };
    const hide = () => { read.hidden = true; read.replaceChildren(); };

    function paint(l = look()) {
      const asOf = o.asOf();
      add.hidden = l.state !== "ok" || o.tried();
      attempt.hidden = add.hidden || at !== null || !o.canTry();
      add.textContent = at === null ? "Add" : "Save";
      if (l.state === "empty") { hide(); return; }
      if (l.state === "bad") { show("bad", h("span", null, l.why)); return; }
      if (l.state === "wait") { show("wait", h("span", null, `Reading the expiries of ${l.pos.t}.`)); return; }
      if (l.state === "date") {
        show("date", h("span", null, K.sayDate(l.date, asOf)), ...nearButtons(l, asOf, (pos) => { forced = { text: q.value.trim(), pos }; paint(); q.focus(); }));
        return;
      }
      const today = l.pos.e !== null && o.session() === asOf ? h("label", { class: "bk-check" }, h("input", { type: "checkbox", checked: fresh || null, onchange: (e) => { fresh = e.target.checked; } }), "Opened today") : null;
      show("ok", h("b", null, K.sayPosition(l.pos, asOf)), h("span", null, K.sayCost(costSaid(l.pos))), l.took.length ? h("span", null, K.sayTook(l.took, asOf)) : l.unlisted ? h("span", null, "Its expiries are not stored; the date is kept as typed.") : null, today);
      doubt(l);
    }
    async function doubt(l) {
      const mine = ++asked, all = l.pos.e === null || l.pos.f === "shares" ? null : await o.each([l.pos]), each = all ? all[0] : null;
      if (mine !== asked || each === null || read.dataset.kind !== "ok") return;
      read.append(h("button", { type: "button", class: "bk-near", onclick: () => { forced = { text: q.value.trim(), pos: { ...l.pos, e: each } }; paint(); q.focus(); } }, `${F.px(Math.abs(each), 2)} a share?`));
    }
    const costSaid = (pos) => (pos.e === null ? null : pos.e * pos.n * (pos.f === "shares" ? 1 : 100));

    async function fetchName(t) {
      const ok = await o.need(t);
      if (!q.value.trim()) return;
      if (!ok) { add.hidden = true; show("bad", h("span", null, "The stored prices did not load."), h("button", { type: "button", class: "bk-near", onclick: () => typed() }, "Try again")); return; }
      const l = look();
      paint(l);
      if (eager && l.state === "ok") commit(l);
      eager = false;
    }

    function typed() {
      clearTimeout(timer); clearTimeout(quiet);
      const l = look();
      paint(l);
      if (l.state === "wait") timer = setTimeout(() => fetchName(l.pos.t), WAIT_MS);
    }

    async function commit(l) {
      add.disabled = true;
      const r = await o.commit(fresh && l.pos.e !== null ? { ...l.pos, o: o.asOf() } : l.pos, at);
      add.disabled = false;
      if (!r.ok) { show("bad", h("span", null, r.said)); return; }
      const took = l.took.length ? " " + K.sayTook(l.took, o.asOf()) : "";
      at = null; q.value = ""; forced = null; fresh = false;
      note(`${K.sayPosition(l.pos, o.asOf())} ${r.verb || "added"}.${took}`, r.undo);
      if (r.held) show("bad", h("span", null, r.held));
      q.focus({ preventScroll: true });
    }

    function note(text, undo) {
      clearTimeout(quiet);
      add.hidden = attempt.hidden = true;
      show("note", h("span", null, text), undo ? h("button", { type: "button", class: "bk-near", onclick: async () => { hide(); const r = await undo(); if (r && !r.ok && !r.kept) show("bad", h("span", null, r.said)); q.focus({ preventScroll: true }); } }, "Undo") : null);
      quiet = setTimeout(() => { if (read.dataset.kind === "note") hide(); }, NOTE_MS);
    }

    q.addEventListener("input", () => { eager = false; fresh = false; o.untry(); typed(); });
    q.addEventListener("focus", () => { if (q.value.trim()) paint(); });
    q.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !(q.value || at !== null || !read.hidden)) return;
      e.preventDefault();
      at = null; q.value = ""; forced = null;
      hide(); add.hidden = attempt.hidden = true;
      o.untry();
    });
    attempt.addEventListener("click", () => { const l = look(); if (l.state !== "ok") return; hide(); o.trial(l.pos); });
    q.addEventListener("paste", (e) => {
      const text = e.clipboardData ? e.clipboardData.getData("text") : "";
      if (!/[\r\n\t]/.test(text.trim())) return;
      e.preventDefault();
      o.paste(text);
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const l = look();
      if (l.state === "ok") commit(l);
      else if (l.state === "wait") { eager = true; clearTimeout(timer); fetchName(l.pos.t); }
      else { paint(l); if (l.state === "date") { const first = read.querySelector("button"); if (first) first.focus(); } }
    });
    document.addEventListener("pointerdown", (e) => { if (!form.contains(e.target) && !read.hidden && read.dataset.kind !== "note") hide(); });

    return Object.freeze({
      note, paint, focus: () => q.focus({ preventScroll: true }), typing: () => q.value.trim() !== "",
      add() { const l = look(); if (l.state === "ok") commit(l); },
      ready() { if (!q.value.trim() || look().state !== "ok") return; add.hidden = o.tried(); attempt.hidden = add.hidden || at !== null || !o.canTry(); },
      clear() { at = null; q.value = ""; forced = null; hide(); add.hidden = attempt.hidden = true; },
      edit(i, text, day) { at = i; forced = null; fresh = !!day; q.value = text; typed(); q.focus(); q.setSelectionRange(text.length, text.length); },
    });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { bookEntry: Object.freeze({ mount, readLine, nearButtons }) }));
})();
