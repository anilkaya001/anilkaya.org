(() => {
  "use strict";
  const UI = window.FlowsUI, bar = UI && UI.bar, V = UI && UI.barViews, kit = UI && UI.barKit;
  if (!UI || !bar || !V || !kit || UI.barAsk) return;
  const { h, glyph, F, MID } = UI;
  const $ = (id) => document.getElementById(id);
  const dlg = $("fxPal"), body = $("fxPalB"), head = $("fxPalN"), input = $("fxPalQ"), decl = document.querySelector('i[data-defer="bar-ask"][data-css]');
  if (!dlg || !body || !head || !input || !decl) return;

  const READ_MS = 30000;
  const S = { q: null, seq: 0, abort: null, cards: [], body: null, at: 0, first: null, done: null, state: "idle", site: false, stale: false, quiet: [], lines: [], lead: [], row: null };
  const styled = Promise.all(String(decl.dataset.css || "").split(" ").filter(Boolean).map((href) => new Promise((ok) => {
    if (document.querySelector('link[href="' + href + '"]')) return ok();
    document.head.append(h("link", { rel: "stylesheet", href, onload: () => ok(), onerror: () => ok() }));
  })));

  const said = h("div", { class: "qb-sent" });
  const by = h("p", { class: "qb-by2" }), doors = h("div", { class: "qb-doors", hidden: true });
  const next = h("div", { class: "qb-next", hidden: true });
  const source = h("details", { class: "qb-src", hidden: true });
  const hero = h("div", { class: "qb-hero", "aria-hidden": "true", hidden: true }), TALL = matchMedia("(min-width: 2000px) and (min-height: 1100px)");
  const read = h("div", { class: "qb-read nn-host", "data-nn": "idle" }, hero, h("span", { class: "nn-app", "aria-hidden": "true" }, glyph("neuron-s")), h("div", null, said, by, doors));
  const grid = h("div", { class: "qb-views", tabindex: "-1" });
  const more = h("div", { class: "qb-more" }, next, source);
  const root = h("section", { class: "qb-ans", id: "fxPalA", "aria-label": "Answer", hidden: true }, read, grid, more);
  body.append(root);

  const nn = (state) => { UI.nn(head, state, "ask"); UI.nn(read, state); };

  const when = (v) => ((v.live || v.running) && v.at ? "read " + F.time(v.at) + (v.base ? ", options at " + F.day(v.base) : "") : v.session ? "close of " + F.day(v.session) : "");

  function openLink(v) {
    const codes = bar.codes();
    for (const [code, t] of v.open || []) {
      const c = codes.find((x) => x.code === code), href = c ? kit.addressOf(c, t || null) : null;
      if (href) return h("a", { class: "qb-open", href, title: (t ? t + " " : "") + c.title, "aria-label": "Open " + (t ? t + " " : "") + c.title }, h("span", { class: "qb-key" }, (t && t !== v.t && !(v.names || []).includes(t) ? t + " " : "") + c.code), glyph("next"));
    }
    return null;
  }

  const company = (t) => { const x = bar.names(), i = t ? x.at.get(t) : undefined; return i === undefined ? null : x.nm[i]; };

  const firm = (t) => { const mark = window.FlowsUI.asset; return (mark && mark.short && mark.short(t)) || company(t); };

  function under(v) {
    const what = v.kind === "name" ? firm(v.t) : v.sub, at = when(v);
    return h("p", null, what ? h("span", { title: v.kind === "name" ? company(v.t) || what : what }, what + (at ? " " + MID + "\u00a0" : "")) : null, at ? h("span", null, at) : null);
  }

  const BESIDE = new Set(["px", "report"]);
  function card(v, i, first) {
    const top = i === 0 && (headline().length === 1 || (S.row && S.row.clauses.length === 1)) ? V.hero(v, headline()[0]) : null, id = "fxPv" + S.seq + "-" + i, host = h("div", { class: "qb-vb" }), figs = V.figures(v, { skip: top ? top.at : -1, only: i > 0 && v.kind === "name" && first === "compare" ? BESIDE : null });
    if (top) { hero.replaceChildren(...top.nodes); hero.hidden = false; }
    const flip = h("button", { type: "button", class: "qb-flip", "aria-pressed": "false", title: "Show as a table", "aria-label": v.title + " as a table" }, glyph("list"));
    const el = h("article", { class: "qb-v", "data-kind": v.kind, "data-ticker": v.t || null, "data-fit": FITS[v.kind] ? "1" : null, "aria-labelledby": id },
      h("header", { class: "qb-vh" }, UI.asset ? (v.t ? [v.t] : v.names || []).slice(0, 4).map((t) => UI.asset.mark(t, { size: 28 })) : null, h("div", null, h("h3", { id }, v.title), under(v)), flip, openLink(v)),
      figs.length ? h("dl", { class: "qb-vf" }, figs) : null, host);
    const note = v.note ? h("p", { class: "qb-vn" }, v.note) : null, c = { v, el, host, note, drawn: null, table: false };
    if (note) el.append(note);
    flip.addEventListener("click", () => { c.table = !c.table; flip.setAttribute("aria-pressed", String(c.table)); paint(c); });
    return c;
  }

  const FITS = { moves: 20, screen: 20, partners: 8, ledger: 13, flagged: 14 };

  function paint(c) {
    if (c.drawn) c.drawn.destroy();
    c.drawn = V.draw(c.v, c.host, { table: c.table, rows: FITS[c.v.kind] || 0 });
    if (c.note) c.note.hidden = c.host.textContent.includes(c.v.note);
  }

  const drawn = "svg:not(.ui-g), canvas, table, ol, ul, dl, .qv-c, .qv-pair", still = (c) => c.host.childElementCount > 0 && !c.host.querySelector(drawn);

  const bare = (on) => { if (on) dlg.dataset.bare = "1"; else delete dlg.dataset.bare; };
  const slim = (on) => { if (on) dlg.dataset.slim = "1"; else delete dlg.dataset.slim; };
  const size = () => { bare(S.cards.length === 1 && still(S.cards[0]) && !S.cards[0].el.querySelector(".qb-vf")); slim(S.cards.length > 0 && !dlg.dataset.bare && S.cards.every((c) => still(c) || /^(?:reports|events)$/.test(c.v.kind))); };
  const drop = () => { hero.hidden = true; hero.replaceChildren(); for (const c of S.cards) { if (c.drawn) c.drawn.destroy(); c.el.remove(); } S.cards = []; };

  function add(views) {
    if (S.stale && Array.isArray(views) && views.length) { S.stale = false; drop(); grid.replaceChildren(); delete grid.dataset.stale; }
    for (const v of Array.isArray(views) ? views : []) if (v && typeof v.line === "string" && v.line && !S.lines.includes(v.line)) S.lines.push(v.line);
    const held = new Set(S.cards.map((c) => c.v.id)), fresh = (Array.isArray(views) ? views : []).filter((v) => v && V.KINDS.includes(v.kind) && !held.has(v.id));
    if (!fresh.length) return;
    bare(false);
    const from = S.cards.length;
    fresh.forEach((v, k) => S.cards.push(card(v, from + k, (S.cards[0] ? S.cards[0].v : v).kind)));
    grid.dataset.n = String(S.cards.length);
    grid.dataset.flow = S.cards.length === 2 && S.cards.every((c) => c.v.kind === "screen" || c.v.kind === "moves") ? "lists" : S.cards.length === 2 ? "rows" : "";
    grid.removeAttribute("data-wait");
    grid.append(...S.cards.slice(from).map((c) => c.el));
    for (const c of S.cards) paint(c);
    size();
    if (S.first === null) S.first = performance.now() - S.at;
  }

  function sources(b) {
    const facts = (Array.isArray(b.facts) ? b.facts : []).filter((f) => f && typeof f.say === "string"), spoken = [...said.children].map((p) => p.textContent).join(" "), quiet = [...new Set(S.quiet)].filter((x) => !spoken.includes(x));
    source.hidden = !facts.length && !quiet.length;
    source.open = facts.length > 0 && TALL.matches && !dlg.dataset.bare && !dlg.dataset.slim;
    source.replaceChildren(h("summary", null, F.int(facts.length) + (facts.length === 1 ? " fact" : " facts") + " behind it"),
      h("div", null, quiet.map((q) => h("p", null, q)), h("ul", null, facts.map((f) => h("li", null, f.say, f.at && F.stamp(f.at) ? h("small", null, F.stamp(f.at)) : null)))));
  }

  const ONE = /([\u2212+\u00b1]\$[\d.,]*\d[KMBT]?|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b|\d\d:\d\d TRT)/;
  const whole = (x) => String(x).split(ONE).map((q, i) => (i % 2 ? h("span", { class: "qb-nb" }, q) : q)).filter(Boolean);
  const speak = (...lines) => {
    const kept = lines.filter(Boolean);
    if (S.lead.length > 1 && kept[1] === S.lead[1]) said.dataset.n = String(kept.length);
    else delete said.dataset.n;
    said.replaceChildren(...kept.map((x) => h("p", null, whole(x))));
  };
  const headline = () => (S.lead.length ? S.lead : [S.lines[0] || S.quiet[0] || ""]);
  const WORDY = /[a-z]{2,}/g, SMALL = new Set("best worst good time with from that this what when will should could would have does than then them they your is are was the and for how why who buy sell month last now next say way name price side market all any".split(" "));

  function ways() {
    const row = S.row, out = [], codes = bar.codes();
    if (!row) return out;
    const put = (c, t) => { const href = c ? kit.addressOf(c, t || null) : null; if (href && !out.some((x) => x.code === c.code)) out.push({ href, code: c.code, title: (t && c.namedTitle) || c.title }); };
    row.asks.forEach((q, i) => {
      const t = (q.names[0] && q.names[0].t) || null, words = (row.clauses[i] ? row.clauses[i].chips : []).filter((x) => x.k === "unread").flatMap((x) => x.text.toLowerCase().match(WORDY) || []).filter((w) => !SMALL.has(w));
      if (q.door) put(codes.find((x) => x.code === q.door), t);
      const hit = codes.filter((c) => (t ? c.named !== null || c.href !== null : c.href !== null)).map((c) => ({ c, n: words.filter((w) => (" " + c.words + " ").includes(" " + w + " ")).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || Number(b.c.named !== null) - Number(a.c.named !== null))[0];
      if (hit) put(hit.c, t);
    });
    return out.slice(0, 3);
  }

  function voice(b) {
    const model = b.llm === true && typeof b.answer === "string" ? b.answer.trim() : "", lead = b.stop && b.stop.say ? [b.stop.say] : headline(), list = ways(), R = window.FlowsUI.barRow, near = R && !b.stop ? R.nearest() : null;
    speak(...(lead[0] ? lead : [S.cards.length ? "" : "Nothing in that question matches what the site stores."]), model && !lead.includes(model) ? model : "");
    by.replaceChildren(...(model ? [h("span", { title: b.model ? String(b.model).split("/").pop() : null }, "Second sentence by the Neuron")] : []));
    const kept = typeof b.work === "string" && /^[A-Z][A-Za-z0-9:.*+_$-]{1,511}$/.test(b.work) && S.cards.length ? b.work : null;
    doors.hidden = !list.length && !near && !kept && !(b.stop && b.stop.fund);
    doors.replaceChildren(...(b.stop && b.stop.fund ? [h("button", { type: "button", onclick: () => instead(b.stop) }, "Ask in " + b.stop.fund + " dollars")] : []), ...(near ? [h("button", { type: "button", onclick: () => near.take() }, "Read it for " + F.day(near.day))] : []), ...list.map((x) => h("a", { href: x.href }, h("span", null, x.title), h("span", { class: "qb-key" }, x.code))), ...(kept ? [h("a", { href: "/flows/work/#w=" + kept }, h("span", null, "Keep as a workspace"), h("span", { class: "qb-key" }, "WORK"))] : []));
    return model !== "";
  }

  function instead(stop) {
    const q = S.row && S.row.asks.find((x) => x.names.some((n) => n.index)), text = S.row ? S.row.say.replace(new RegExp("(?:\\$)?\\b" + stop.index.replace(/[^A-Za-z0-9 ]/g, ".") + "\\b"), stop.fund) : stop.fund + " ", level = q && q.price !== undefined ? String(q.price) : "", put = text.includes(stop.fund) ? text : text.replace(/^chance \S+/, "chance " + stop.fund), at = level ? put.indexOf(level) : -1;
    input.value = at < 0 ? put : put.slice(0, at) + put.slice(at + level.length);
    bar.mode("find");
    input.focus();
    const caret = at < 0 ? input.value.length : at;
    input.setSelectionRange(caret, caret);
  }

  function follow(b) {
    const list = kit.followUps(S.cards.map((c) => c.v), S.q);
    next.hidden = !list.length;
    next.replaceChildren(h("p", { id: "fxPalAN" }, "Ask next"), h("ul", { "aria-labelledby": "fxPalAN" }, list.map((q) => h("li", null, h("button", { type: "button", class: "qb-nx", onclick: () => ask(q, { site: true }) }, h("span", null, q), glyph("next"))))));
  }

  const quietly = (b) => { for (const x of (b.silences || []).concat(b.tools && b.tools.silences || [])) if (x && x.say && !S.quiet.includes(x.say)) S.quiet.push(x.say); };
  const led = (b) => { if (Array.isArray(b.lead) && b.lead.length) S.lead = b.lead.filter((x) => typeof x === "string" && x); };
  const rowed = (row) => { S.row = row || S.row; const R = window.FlowsUI.barRow; if (R && row) R.paint(row); };

  function finish(b) {
    S.body = b;
    S.done = performance.now() - S.at;
    S.state = "done";
    quietly(b);
    led(b);
    rowed(b.row);
    if (Array.isArray(b.views)) add(b.views);
    if (S.stale) { S.stale = false; drop(); delete grid.dataset.stale; }
    if (!S.cards.length) { bare(true); grid.dataset.n = "0"; grid.removeAttribute("data-wait"); grid.replaceChildren(); }
    nn(voice(b) ? "spoke" : "idle");
    sources(b);
    follow(b);
    bar.status((S.cards.length ? S.cards.length + (S.cards.length === 1 ? " instrument. " : " instruments. ") : "") + [...said.children].map((p) => p.textContent).join(" "));
  }

  function fail(text, again) {
    S.state = "failed";
    nn("idle");
    grid.removeAttribute("data-wait");
    bare(!S.cards.length);
    speak(text);
    if (S.stale) { S.stale = false; drop(); delete grid.dataset.stale; bare(true); }
    doors.hidden = true;
    by.replaceChildren(again ? h("button", { type: "button", class: "qb-again", onclick: () => ask(S.q, { again: true, site: S.site }) }, "Try again") : "");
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

  async function ask(text, { again = false, site = false, row = null } = {}) {
    const q = String(text || "").trim().slice(0, 400);
    if (!q) return;
    input.value = q;
    if (q === S.q && S.state === "done" && !again && performance.now() - S.at < 60000) { rowed(S.row); show(); return; }
    if (S.abort) S.abort.abort();
    const mine = ++S.seq, ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), READ_MS), kept = site && S.cards.length > 0 && !root.hidden;
    Object.assign(S, { q, abort: ctl, body: null, at: performance.now(), first: null, done: null, state: "asking", site, quiet: [], lines: [], lead: [], row });
    const [R] = await Promise.all([window.FlowsUI.barRow || bar.reader(), styled]);
    if (mine !== S.seq) return;
    if (R) { R.onchange((said2, next2) => ask(said2, { site: true, row: next2 })); if (!row) rowed(R.read(q)); }
    S.stale = kept;
    if (kept) grid.dataset.stale = "1";
    else { drop(); grid.replaceChildren(); grid.dataset.n = "0"; grid.dataset.wait = "1"; speak(""); }
    bare(false);
    by.replaceChildren();
    doors.hidden = next.hidden = source.hidden = true;
    show();
    nn("think");
    if (!site && matchMedia("(pointer: coarse)").matches) input.blur();
    bar.status("Reading the site\u2019s data.");
    let got = false;
    const take = (o) => {
      if (mine !== S.seq) return;
      if (o.step === "read") rowed(o.row);
      else if (o.step === "views") { quietly(o); led(o); rowed(o.row); add(o.views); if (headline()[0]) speak(...headline()); }
      else if (o.step === "error") { got = true; fail(o.error && o.error.message || "The answer could not be finished.", true); }
      else { got = true; finish(o); }
    };
    try {
      const res = await fetch("/api/flows/ask", { method: "POST", credentials: "same-origin", signal: ctl.signal, headers: { "Content-Type": "application/json", Accept: "application/x-ndjson, application/json;q=0.9" }, body: JSON.stringify({ question: q, subject: bar.subject(), ...pageContext(), ...(site ? { site: true } : {}) }) });
      if (!res.ok) { const e = await res.json().catch(() => null); if (mine === S.seq) fail(SAID[res.status] || e && e.error && e.error.message || "The question could not be sent.", res.status !== 401); return; }
      if ((res.headers.get("Content-Type") || "").includes("ndjson") && res.body) await lines(res, take); else take(await res.json());
      if (!got && mine === S.seq) short();
    } catch (e) {
      if (mine === S.seq && S.state === "asking") short();
    } finally {
      clearTimeout(timer);
    }
  }

  const short = () => { if (S.cards.length && !S.stale) finish({ facts: [], tools: { silences: [] }, llm: false }); else fail("The answer did not arrive.", true); };

  dlg.addEventListener("close", () => { if (S.state !== "asking") return; S.state = S.cards.length ? "done" : "idle"; S.seq++; if (S.abort) S.abort.abort(); nn("idle"); });

  function grow(from) {
    const to = dlg.getBoundingClientRect(), left = from.left - to.left, top = from.top - to.top;
    if (UI.reduced() || !dlg.animate || left < 8 || !from.width) return;
    const o = { duration: 300, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" }, round = " round " + getComputedStyle(dlg).borderTopLeftRadius + ")";
    dlg.animate([{ clipPath: "inset(" + [top, to.right - from.right, Math.max(0, to.bottom - from.bottom), left].map((v) => v + "px").join(" ") + round }, { clipPath: "inset(0px 0px 0px 0px" + round }], o);
    for (const n of head.querySelectorAll(":scope > .ui-g, :scope > input")) n.animate([{ transform: "translate(" + left + "px, " + top + "px)" }, { transform: "none" }], o);
  }

  function show() {
    const from = dlg.open && dlg.dataset.mode === "find" ? dlg.getBoundingClientRect() : null;
    root.hidden = false;
    bar.mode("answer");
    for (const c of S.cards) paint(c);
    if (S.cards.length) size();
    if (from) grow(from);
  }

  const back = () => { if (!S.q || S.state === "idle") return false; input.value = S.q; rowed(S.row); show(); return true; };

  let raf = 0;
  const RO = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!root.hidden && dlg.dataset.mode === "answer") for (const c of S.cards) if (FITS[c.v.kind] && !c.table) paint(c); else if (c.drawn) c.drawn.redraw(); }); });
  RO.observe(grid);

  root.addEventListener("click", (e) => { const a = e.target.closest("a[href]"); if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); bar.follow(a.getAttribute("href")); } });

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { barAsk: Object.freeze({ ask, back, stats: () => ({ state: S.state, first: S.first, done: S.done, n: S.cards.length, q: S.q }), views: () => S.cards.map((c) => c.v) }) }));
})();
