(() => {
  "use strict";
  const UI = window.FlowsUI, K = UI && UI.workKit, W = UI && UI.work;
  if (!K || !W || UI.workSay) return;
  const { h, glyph } = UI, $ = (id) => document.getElementById(id);
  const form = $("wkSay"), input = $("wkQ"), heard = $("wkHeard"), keep = $("wkKeep"), share = $("wkShare"), about = $("wkInfo"), copy = $("wkCopy");
  const SAVED = "fx_work", YEAR = 31536000, NARROW = window.matchMedia("(max-width: 767.98px)");
  const SAID = { 401: "Your session has ended. Sign in again.", 413: "That sentence is too long to read.", 429: "Ten sentences a minute is the limit." };
  const S = { asked: 0, sheet: null, ctl: null }, WAIT_MS = 30000;

  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).slice(0, 10);
  const spoken = (code) => String(code || "").replace(/\./g, " ").replace(/_/g, ".");

  function note(text, more = []) {
    heard.replaceChildren(...[text ? h("li", { class: "wk-note" }, text) : null, ...more].filter(Boolean));
    if (text) UI.announce(text);
  }

  function chips(row, { by = null, note: said = null } = {}) {
    const out = [], all = (row && Array.isArray(row.clauses) ? row.clauses : []).flatMap((c) => c.chips || []);
    for (const c of all.filter((x) => x.state !== "unread")) out.push(h("li", { class: "qb-ch", "data-s": c.state, "data-k": c.k }, c.k === "name" && UI.asset ? UI.asset.mark(c.text.replace(/^on /, ""), { size: 16 }) : null, h("span", null, c.text), c.state === "assumed" ? h("span", { class: "visually-hidden" }, ", assumed") : null));
    const lost = all.filter((x) => x.state === "unread");
    for (const c of lost) out.push(h("li", { class: "qb-ch", "data-s": "unread" }, h("s", null, c.text), h("span", { class: "visually-hidden" }, ", not read")));
    if (by === "model") out.push(h("li", { class: "wk-note" }, "panes chosen by a model"));
    if (said) out.push(h("li", { class: "wk-note" }, said));
    heard.replaceChildren(...out);
    if (out.length) UI.announce("Read as " + out.map((n) => n.textContent).join(", ") + ".");
  }

  const isName = (t) => Boolean(UI.asset && UI.asset.rows().has(t)) && !K.standIn(t);

  function titled(text) {
    const b = [...$("wkReady").children].find((x) => x.textContent.toLowerCase() === text.toLowerCase());
    if (b) b.click();
    return Boolean(b);
  }

  function lone(text) {
    const m = /^(?:([ABCabc])\s*:\s*)?\$?([A-Za-z][A-Za-z0-9.-]{0,9})$/.exec(text), own = m ? K.tickerOf(m[2]) : null, fund = own ? K.standIn(own) : null, t = fund || own;
    if (!t || !isName(t) || (/^[a-z]+$/.test(m[2]) && t.length > 5)) return false;
    const at = W.at(), c = m[1] ? m[1].toUpperCase() : at && at.link ? at.link : "A";
    if (!W.channels().some(([x]) => x === c)) return false;
    W.rename(c, t);
    note(c + " now follows " + t + (fund ? ", the fund for " + own + "." : "."));
    return true;
  }

  function codes(text) {
    const panes = K.typedPanes(text, { subject: W.subject(), today: today() });
    if (!panes || !K.surePanes(text, panes, { known: isName, subject: W.subject() })) return false;
    return put(panes);
  }

  function put(panes, given = null) {
    let full = false, last = null;
    for (const p of panes) { const got = W.add(p, given); if (got.full) { full = true; break; } last = got; }
    const p = panes[panes.length - 1];
    note(full ? "Nine panes are the most. Close one first." : p.from ? p.from + " is a page. Its nearest pane is " + spoken(K.codeOfCall(p.call)) + "." : last && last.had ? spoken(K.codeOfCall(p.call)) + " is already here." : null);
    return true;
  }

  async function sentence(text) {
    const mine = ++S.asked, before = W.text();
    if (S.ctl) S.ctl.abort();
    const ctl = S.ctl = new AbortController(), guard = setTimeout(() => ctl.abort(), WAIT_MS);
    form.dataset.busy = "1";
    note(null, [h("li", { class: "wk-note" }, "Reading")]);
    let body = null, code = 0;
    try {
      const r = await fetch("/api/flows/layout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ text, subject: W.subject() }), signal: ctl.signal });
      code = r.status;
      body = r.ok ? await r.json() : null;
    } catch { body = null; }
    clearTimeout(guard);
    if (mine !== S.asked) return null;
    delete form.dataset.busy;
    if (W.text() !== before) { note(null); return null; }
    if (!body) { note(SAID[code] || "That sentence could not be read. Try again."); return false; }
    if (body.ask) { note(body.note); if (UI.shell) UI.shell.openPalette(text); return false; }
    if (!body.panes.length) { chips(body.row, { note: body.note }); return false; }
    const panes = body.panes.map((c) => K.paneOfCode(c)).filter(Boolean);
    if (body.by === "code") return put(panes, body.views);
    W.open(panes, { push: true, given: body.views });
    chips(body.row, { by: body.by, note: body.note });
    return true;
  }

  async function go(text) {
    const said = text.trim();
    if (!said) return;
    if (UI.asset && UI.asset.status() !== "ready" && (/^(?:[ABC]\s*:\s*)?\$?[A-Za-z.-]{1,10}$/.test(said) || K.typedPanes(said, { subject: W.subject(), today: today() }))) await Promise.race([UI.asset.load(), new Promise((ok) => setTimeout(ok, 600))]);
    const own = () => input.value.trim() === said;
    if (titled(said) || lone(said) || codes(said)) { if (own()) input.value = ""; return; }
    const got = await sentence(said);
    if (!own() || got === null) return;
    if (got) input.value = ""; else if (document.activeElement === input) input.select();
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); go(input.value); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); if (input.value) input.value = ""; else input.blur(); note(null); }
    if (e.key === "ArrowUp" && !input.value) { e.preventDefault(); input.blur(); W.focus(0); }
  });
  form.addEventListener("pointerdown", (e) => { if (e.target === form || e.target.closest(".wk-pr, .wk-key")) { e.preventDefault(); input.focus(); } });
  function start(text, whole = false) {
    input.focus({ preventScroll: NARROW.matches });
    input.value = whole ? text : input.value + text;
    input.setSelectionRange(input.value.length, input.value.length);
  }
  $("wkNames").addEventListener("click", (e) => { const b = e.target.closest("[data-ch]"); if (b) start(b.dataset.ch + ": ", true); });
  const hush = () => heard.replaceChildren();
  $("wkReady").addEventListener("click", hush);
  addEventListener("popstate", hush);
  addEventListener("fx:followed", () => { if (heard.querySelector(".qb-ch")) hush(); });

  const cookie = () => { const m = new RegExp("(?:^|;\\s*)" + SAVED + "=([^;]*)").exec(document.cookie); return K.readSaved(m ? m[1] : ""); };
  function store(list) {
    const text = K.writeSaved(list);
    if (text === null) return false;
    document.cookie = SAVED + "=" + text + "; Path=/flows/work/; Max-Age=" + (text ? YEAR : 0) + "; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : "");
    return true;
  }

  function saved() {
    const list = cookie(), name = h("input", { type: "text", maxlength: String(K.WORK.name), "aria-label": "Name of this layout", placeholder: "Name this layout", autocomplete: "off", spellcheck: "false" }), said = h("p", { class: "wk-dlg-n", role: "status" });
    const save = h("form", { class: "wk-dlg-f" }, name, h("button", { type: "submit", class: "wk-dlg-b" }, "Save"));
    const rows = h("ul", { class: "wk-dlg-l" }, list.map((x) => h("li", null,
      h("button", { type: "button", class: "wk-dlg-o", onclick: () => { S.sheet.close(); heard.replaceChildren(); W.open(K.readLayout(x.codes).panes, { push: true }); } }, h("b", null, x.name), h("span", null, x.codes.split("+").map((c) => spoken(c.replace(/^[ABC]:|\*.*$/g, ""))).join(", "))),
      h("button", { type: "button", class: "lx-ib", "aria-label": "Forget " + x.name, title: "Forget", onclick: () => { store(cookie().filter((y) => y.name !== x.name)); fill(); } }, glyph("x")))));
    save.addEventListener("submit", (e) => {
      e.preventDefault();
      const own = K.savedName(name.value);
      if (!own) { said.textContent = "Letters and digits, 24 at most."; name.focus(); return; }
      const next = K.keptWith(cookie(), own, W.text());
      if (next.length > K.WORK.saved) { said.textContent = "Eight layouts are kept. Forget one first."; return; }
      if (!store(next)) { said.textContent = "These layouts are too long to keep together."; return; }
      fill();
      UI.announce("Saved as " + own + ".");
    });
    const fill = () => S.sheet.body.replaceChildren(...saved());
    return [save, said, list.length ? rows : h("p", { class: "wk-dlg-n" }, "Nothing is saved yet. Layouts stay on this device.")];
  }

  function sheet(title, nodes, opener) {
    if (!UI.lux) return;
    if (!S.sheet) S.sheet = UI.lux.sheet({ id: "wkSheet", title });
    S.sheet.title.textContent = title;
    S.sheet.body.replaceChildren(...nodes);
    S.sheet.open(opener);
  }

  keep.addEventListener("click", () => { sheet("Saved layouts", saved(), keep); const name = S.sheet && S.sheet.body.querySelector("input"); if (name && !NARROW.matches) name.focus(); });
  about.addEventListener("click", () => sheet("The workspace", [h("div", { class: "wk-about" }, copy.content.cloneNode(true))], about));
  share.addEventListener("click", async () => {
    const said = location.origin + "/flows/work/#w=" + W.text(), done = (word) => { share.textContent = word; UI.announce(word); setTimeout(() => { share.textContent = "Copy link"; }, 1600); };
    try { await navigator.clipboard.writeText(said); done("Copied"); } catch { done("Copy the address"); }
  });

  addEventListener("fx:pane", (e) => { const text = e.detail && e.detail.text; if (typeof text === "string") go(text); });

  const api = Object.freeze({ start, go, chips, note, saved: cookie, sheet, shut: () => { if (S.sheet) S.sheet.close(); } });
  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { workSay: api }));
  if (UI.asset) UI.asset.load();
  if (W.lost()) note(W.lost() + (W.lost() === 1 ? " code in the address opens no pane." : " codes in the address open no pane."));
})();
