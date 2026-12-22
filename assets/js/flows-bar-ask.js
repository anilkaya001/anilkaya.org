(() => {
  "use strict";
  const UI = window.FlowsUI, bar = UI && UI.bar, V = UI && UI.barViews, kit = UI && UI.barKit;
  if (!UI || !bar || !V || !kit || UI.barAsk) return;
  const { h, glyph, F, MID } = UI;
  const $ = (id) => document.getElementById(id);
  const dlg = $("fxPal"), body = $("fxPalB"), head = $("fxPalN"), input = $("fxPalQ"), decl = document.querySelector('i[data-defer="bar-ask"][data-css]');
  if (!dlg || !body || !head || !input || !decl) return;

  const READ_MS = 30000;
  const S = { q: null, seq: 0, abort: null, cards: [], body: null, at: 0, first: null, done: null, state: "idle" };
  const styled = Promise.all(String(decl.dataset.css || "").split(" ").filter(Boolean).map((href) => new Promise((ok) => {
    if (document.querySelector('link[href="' + href + '"]')) return ok();
    document.head.append(h("link", { rel: "stylesheet", href, onload: () => ok(), onerror: () => ok() }));
  })));

  const said = h("div", { class: "qb-sent" });
  const by = h("p", { class: "qb-by2" });
  const next = h("div", { class: "qb-next", hidden: true });
  const source = h("details", { class: "qb-src", hidden: true });
  const read = h("div", { class: "qb-read nn-host", "data-nn": "idle" }, h("span", { class: "nn-app", "aria-hidden": "true" }, glyph("neuron-s")), h("div", null, said, by));
  const grid = h("div", { class: "qb-views", tabindex: "-1" });
  const more = h("div", { class: "qb-more" }, next, source);
  const root = h("section", { class: "qb-ans", id: "fxPalA", "aria-label": "Answer", hidden: true }, read, grid, more);
  body.append(root);

  const nn = (state) => { UI.nn(head, state, "ask"); UI.nn(read, state); };

  const when = (v) => (v.live && v.at ? "read " + F.time(v.at) + (v.base ? ", options at " + F.day(v.base) : "") : v.session ? "close of " + F.day(v.session) : "");

  function openLink(v) {
    const codes = bar.codes();
    for (const [code, t] of v.open || []) {
      const c = codes.find((x) => x.code === code), href = c ? kit.addressOf(c, t || null) : null;
      if (href) return h("a", { class: "qb-open", href, title: (t ? t + " " : "") + c.title, "aria-label": "Open " + (t ? t + " " : "") + c.title }, h("span", { class: "qb-key" }, (t && t !== v.t && !(v.names || []).includes(t) ? t + " " : "") + c.code), glyph("next"));
    }
    return null;
  }

  const company = (t) => { const x = bar.names(), i = t ? x.at.get(t) : undefined; return i === undefined ? null : x.nm[i]; };

  function under(v) {
    const what = v.kind === "name" ? company(v.t) : v.sub, at = when(v);
    return h("p", null, what ? h("span", { title: what }, what + (at ? " " : "")) : null, at ? h("span", null, (what ? MID + " " : "") + at) : null);
  }

  function card(v, i) {
    const id = "fxPv" + S.seq + "-" + i, host = h("div", { class: "qb-vb" }), figs = V.figures(v);
    const flip = h("button", { type: "button", class: "qb-flip", "aria-pressed": "false", title: "Show as a table", "aria-label": v.title + " as a table" }, glyph("list"));
    const el = h("article", { class: "qb-v", "data-kind": v.kind, "data-ticker": v.t || null, "data-fit": FITS[v.kind] ? "1" : null, "aria-labelledby": id },
      h("header", { class: "qb-vh" }, UI.asset ? (v.t ? [v.t] : v.names || []).slice(0, 4).map((t) => UI.asset.mark(t, { size: 28 })) : null, h("div", null, h("h3", { id }, v.title), under(v)), flip, openLink(v)),
      figs.length ? h("dl", { class: "qb-vf" }, figs) : null, host, v.note ? h("p", { class: "qb-vn" }, v.note) : null);
    const c = { v, el, host, drawn: null, table: false };
    flip.addEventListener("click", () => { c.table = !c.table; flip.setAttribute("aria-pressed", String(c.table)); paint(c); });
    return c;
  }

  const FITS = { moves: 20, screen: 20, partners: 8, ledger: 13, flagged: 14 }, BESIDE = { moves: 64, screen: 58, partners: 24, ledger: 66, flagged: 0 };

  const rowHeight = (el) => getComputedStyle(el).getPropertyValue("--qb-row");

  function paint(c) {
    const most = c.table ? 0 : FITS[c.v.kind] || 0, roomy = most && getComputedStyle(c.host).contain.includes("size");
    const row = parseFloat(rowHeight(c.host)) || 25, twice = c.v.kind === "ledger" && c.host.clientWidth >= 640 ? 2 : 1;
    let n = !most ? 0 : roomy ? UI.clamp(Math.floor((c.host.clientHeight - BESIDE[c.v.kind] - (c.v.today && c.v.today.row ? 22 : 0)) / row) * twice, 3, most) : 8;
    for (let pass = 0; pass < 3; pass++) {
      if (c.drawn) c.drawn.destroy();
      c.drawn = V.draw(c.v, c.host, { table: c.table, rows: n });
      const over = roomy ? c.host.scrollHeight - c.host.clientHeight : 0, li = over > 1 ? c.host.querySelectorAll("ol > li") : null;
      if (!li || li.length < 4) return;
      n = Math.max(3, li.length - Math.ceil(over / row) * twice);
    }
  }

  const bare = (on) => { if (on) dlg.dataset.bare = "1"; else delete dlg.dataset.bare; };
  const drop = () => { for (const c of S.cards) { if (c.drawn) c.drawn.destroy(); c.el.remove(); } S.cards = []; };

  function add(views) {
    const held = new Set(S.cards.map((c) => c.v.id)), fresh = (Array.isArray(views) ? views : []).filter((v) => v && V.KINDS.includes(v.kind) && !held.has(v.id));
    if (!fresh.length) return;
    bare(false);
    const from = S.cards.length;
    fresh.forEach((v, k) => S.cards.push(card(v, from + k)));
    grid.dataset.n = String(S.cards.length);
    grid.dataset.flow = S.cards.length === 2 && S.cards.every((c) => c.v.kind === "screen" || c.v.kind === "moves") ? "lists" : S.cards.length === 2 ? "rows" : "";
    grid.removeAttribute("data-wait");
    grid.append(...S.cards.slice(from).map((c) => c.el));
    for (const c of S.cards) paint(c);
    if (S.first === null) S.first = performance.now() - S.at;
  }

  const LOOKED = {
    flagged: (c) => "flagged windows" + (c.ticker ? " on " + c.ticker : c.sector ? " in " + c.sector : ""), moves: () => "moves in typical days", screen: () => "a ranking", rank: () => "a ranking", reports: () => "the reports ahead", relations: (c) => c.ticker + "\u2019s relations",
    neuron: () => "the Neuron\u2019s live reads", waterfall: () => "the Waterfall", events: () => "the calendar", ledger: () => "the ledger", name: (c) => c.ticker + "\u2019s price and levels", vol: (c) => c.ticker + "\u2019s volatility", smile: (c) => c.ticker + "\u2019s smile", gamma: (c) => c.ticker + "\u2019s dealer gamma", odds: (c) => c.ticker + "\u2019s probabilities", compare: (c) => (c.tickers || []).join(" and "), board: (c) => "the " + (c.side === "down" ? "Bearish" : "Bullish") + " board",
  };
  const together = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);

  function sources(b) {
    const facts = (Array.isArray(b.facts) ? b.facts : []).filter((f) => f && typeof f.say === "string"), tools = b.tools || {}, ran = (Array.isArray(tools.ran) ? tools.ran : []).filter((c) => c && LOOKED[c.name]).map((c) => LOOKED[c.name](c)), quiet = (Array.isArray(tools.silences) ? tools.silences : []).map((x) => x && x.say).filter(Boolean), spent = b.spend && UI.num(b.spend.neurons);
    source.hidden = !facts.length || !b.matched;
    source.replaceChildren(h("summary", null, F.int(facts.length) + (facts.length === 1 ? " fact" : " facts") + " behind it"),
      h("div", null, ran.length ? h("p", null, "Read " + together([...new Set(ran)]) + (tools.by === "model" ? ", as the model planned." : ".")) : null, quiet.map((q) => h("p", null, q)),
        h("ul", null, facts.map((f) => h("li", null, f.say, f.at && F.stamp(f.at) ? h("small", null, F.stamp(f.at)) : null))),
        spent === null || spent === undefined ? null : h("p", null, "The site has spent " + F.int(spent) + " model credits today.")));
  }

  function speak(text) {
    const parts = String(text).match(/[^.!?]*(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*(?:\s+|$)/g) || [text], all = parts.map((x) => x.trim()).filter(Boolean);
    said.replaceChildren(...[all[0], all.slice(1).join(" ")].filter(Boolean).map((x) => h("p", null, x)));
  }

  const OWN = "The site\u2019s own words.", SPENT = "The model\u2019s budget is spent until 03:00 TRT.";
  const UNHEARD = { allowance: SPENT, budget: SPENT, capacity: "The model has no room just now.", unreachable: "The model did not answer.", empty: "The model wrote nothing.", length: "The model ran past its limit." };

  function voice(b) {
    const lines = S.cards.map((c) => c.v.line).filter(Boolean).slice(0, 2), refused = Boolean(b.guard) && b.guard.ok === false, model = !refused && b.llm === true && typeof b.answer === "string" ? b.answer.trim() : "", lead = typeof b.lead === "string" ? b.lead : "";
    speak([lead, model || lines.join(" ") || (lead ? "" : b.matched ? "No instrument reads that yet; these stored readings come nearest." : "Nothing the site stores answers that.")].filter(Boolean).join(" "));
    by.textContent = model ? "Worded by " + modelSaid(b.model) + "; figures by the site." : refused ? "The model\u2019s wording was refused. " + OWN : UNHEARD[b.llmFailure] ? OWN + " " + UNHEARD[b.llmFailure] : OWN;
    by.title = model ? "" : typeof b.note === "string" ? b.note : "";
    return model !== "";
  }

  function nearest(b) {
    const got = b.matched ? (Array.isArray(b.facts) ? b.facts : []).filter((f) => f && typeof f.say === "string").slice(0, 6) : [];
    return got.length ? h("ul", { class: "qb-near" }, got.map((f) => h("li", null, h("p", null, f.say), f.at && F.stamp(f.at) ? h("small", null, F.stamp(f.at)) : null))) : null;
  }

  const modelSaid = (id) => { const w = String(id || "").split("/").pop().split("-").slice(0, 2).join(" "); return w ? w.toUpperCase() : "a model"; };

  function follow(b) {
    const list = kit.followUps(S.cards.map((c) => c.v), S.q);
    next.hidden = !list.length;
    next.replaceChildren(h("p", { id: "fxPalAN" }, "Ask next"), h("ul", { "aria-labelledby": "fxPalAN" }, list.map((q) => h("li", null, h("button", { type: "button", class: "qb-nx", onclick: () => ask(q) }, h("span", null, q), glyph("next"))))));
  }

  function finish(b) {
    S.body = b;
    S.done = performance.now() - S.at;
    S.state = "done";
    add(b.views);
    if (!S.cards.length) { bare(true); grid.dataset.n = "0"; grid.removeAttribute("data-wait"); grid.replaceChildren(...[nearest(b)].filter(Boolean)); }
    const heard = voice(b);
    sources(b);
    follow(b);
    nn(heard ? "spoke" : "idle");
    bar.status((S.cards.length ? S.cards.length + (S.cards.length === 1 ? " instrument. " : " instruments. ") : "") + [...said.children].map((p) => p.textContent).join(" "));
  }

  function fail(text, again) {
    S.state = "failed";
    nn("idle");
    grid.removeAttribute("data-wait");
    bare(!S.cards.length);
    speak(text);
    by.replaceChildren(again ? h("button", { type: "button", class: "qb-again", onclick: () => ask(S.q, true) }, "Try again") : "");
    follow({});
    bar.status(text);
  }

  const pageContext = () => {
    const slug = document.body.dataset.flowsPage || "", sel = document.body.getAttribute("data-ask-sel") || "", view = new URLSearchParams(location.hash.replace(/^#/, "")).get("view");
    return { page: /^[a-z0-9-]{1,24}$/.test(slug) ? slug : null, view: view && /^[a-z0-9-]{1,24}$/.test(view) ? view : null, sel: /^[A-Za-z0-9.|-]{1,40}$/.test(sel) ? sel : null };
  };

  const SAID = { 401: "Your session has ended. Sign in and ask again.", 413: "That question is too long to read.", 429: "Ten questions a minute is the limit. Ask again shortly." };

  async function lines(res, take) {
    const reader = res.body.getReader(), dec = new TextDecoder();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      rest += done ? dec.decode() : dec.decode(value, { stream: true });
      const cut = rest.split("\n");
      rest = done ? "" : cut.pop();
      for (const l of cut) if (l.trim()) take(JSON.parse(l));
      if (done) return;
    }
  }

  async function ask(text, again) {
    const q = String(text || "").trim().slice(0, 400);
    if (!q) return;
    input.value = q;
    if (q === S.q && S.state === "done" && !again && performance.now() - S.at < 60000) { show(); return; }
    if (S.abort) S.abort.abort();
    const mine = ++S.seq, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), READ_MS);
    Object.assign(S, { q, abort: ctl, body: null, at: performance.now(), first: null, done: null, state: "asking" });
    await styled;
    if (mine !== S.seq) return;
    drop();
    bare(false);
    grid.replaceChildren();
    grid.dataset.n = "0";
    grid.dataset.wait = "1";
    speak("Reading the site\u2019s data.");
    by.replaceChildren();
    next.hidden = source.hidden = true;
    show();
    nn("think");
    if (matchMedia("(pointer: coarse)").matches) input.blur();
    bar.status("Reading the site\u2019s data.");
    let got = false;
    const take = (o) => {
      if (mine !== S.seq) return;
      if (o.step === "views") { add(o.views); if (S.cards.length) speak("Writing a sentence."); }
      else if (o.step === "error") { got = true; fail(o.error && o.error.message || "The answer could not be finished.", true); }
      else { got = true; finish(o); }
    };
    try {
      const res = await fetch("/api/flows/ask", { method: "POST", credentials: "same-origin", signal: ctl.signal, headers: { "Content-Type": "application/json", Accept: "application/x-ndjson, application/json;q=0.9" }, body: JSON.stringify({ question: q, subject: bar.subject(), ...pageContext() }) });
      if (!res.ok) { const e = await res.json().catch(() => null); if (mine === S.seq) fail(SAID[res.status] || e && e.error && e.error.message || "The question could not be sent.", res.status !== 401); return; }
      if ((res.headers.get("Content-Type") || "").includes("ndjson") && res.body) await lines(res, take); else take(await res.json());
      if (!got && mine === S.seq) fail(S.cards.length ? "The sentence did not arrive; the instruments stand." : "The answer did not arrive.", true);
    } catch (e) {
      if (mine === S.seq) fail(S.cards.length ? "The sentence did not arrive; the instruments stand." : "The answer did not arrive.", true);
    } finally {
      clearTimeout(timer);
    }
  }

  function grow(from) {
    const to = dlg.getBoundingClientRect(), left = from.left - to.left, top = from.top - to.top;
    if (UI.reduced() || !dlg.animate || left < 8 || !from.width) return;
    const o = { duration: 300, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" }, round = " round " + getComputedStyle(dlg).borderTopLeftRadius + ")";
    dlg.animate([{ clipPath: "inset(" + [top, to.right - from.right, Math.max(0, to.bottom - from.bottom), left].map((v) => v.toFixed(1) + "px").join(" ") + round }, { clipPath: "inset(0px 0px 0px 0px" + round }], o);
    for (const n of head.querySelectorAll(":scope > .ui-g, :scope > input")) n.animate([{ transform: "translate(" + left.toFixed(1) + "px, " + top.toFixed(1) + "px)" }, { transform: "none" }], o);
  }

  function show() {
    const from = dlg.open && dlg.dataset.mode === "find" ? dlg.getBoundingClientRect() : null;
    root.hidden = false;
    bar.mode("answer");
    for (const c of S.cards) paint(c);
    if (from) grow(from);
  }

  const back = () => { if (!S.q || S.state === "idle") return false; input.value = S.q; show(); return true; };

  let raf = 0;
  const RO = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!root.hidden && dlg.dataset.mode === "answer") for (const c of S.cards) if (FITS[c.v.kind] && !c.table) paint(c); else if (c.drawn) c.drawn.redraw(); }); });
  RO.observe(grid);

  root.addEventListener("click", (e) => { const a = e.target.closest("a[href]"); if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); bar.follow(a.getAttribute("href")); } });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { barAsk: Object.freeze({ ask, back, stats: () => ({ state: S.state, first: S.first, done: S.done, n: S.cards.length, q: S.q }), views: () => S.cards.map((c) => c.v) }) }));
})();
