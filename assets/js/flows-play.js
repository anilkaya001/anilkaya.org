(() => {
  "use strict";

  const UI = window.FlowsUI;
  if (!UI || !UI.minute || !UI.playModel || !UI.playArt || UI.play) return;
  const { h, F, playModel: PLAY, playArt: ART } = UI;
  const LATE_MS = 2600, WAIT_MS = 15000, MORE = 3;

  const pause = (ms) => new Promise((done) => setTimeout(done, ms));
  const soon = (work, ms = LATE_MS) => Promise.race([Promise.resolve(work).catch(() => null), pause(ms).then(() => null)]);
  const get = (path) => fetch("/api/flows/" + path, { headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const sessions = () => { const el = document.getElementById("ftCal"); return el ? [el.dataset.past, el.dataset.sessions].join(",").split(",").filter(Boolean).sort() : []; };

  function held() {
    let own = null;
    document.dispatchEvent(new CustomEvent("ft:hold", { detail: (state) => { own = { state }; } }));
    return own;
  }

  function heldList() {
    let own = null;
    document.dispatchEvent(new CustomEvent("bd:hold", { detail: (list) => { own = list; } }));
    return own;
  }

  async function readName() {
    const t0 = performance.now();
    let own = held();
    while (own && !own.state.card && !own.state.none && performance.now() - t0 < WAIT_MS) { await pause(60); own = held(); }
    if (!own || !own.state.card) return PLAY.name(null);
    const t1 = performance.now(), group = document.querySelector('i[data-defer="odds"]') ? UI.defer("odds", { when: "now" }) : null, feed = get("flowalerts");
    const loading = () => (own.state.cardX && own.state.cardX.loading) || (UI.luxName && !UI.luxName.now(own.state.card) && UI.luxName.waits());
    while (loading() && performance.now() - t1 < LATE_MS) await pause(60);
    const left = Math.max(300, LATE_MS - (performance.now() - t1)), [, alerts] = await Promise.all([soon(group, left), soon(feed, left)]);
    const card = own.state.card, X = own.state.cardX, name = UI.luxName, quant = window.FlowsQuant || {};
    return PLAY.name({
      expected: UI.freshness.market().expected, card, cardX: X && !X.loading && !X.off && typeof X.sessionDate === "string" ? X : null, now: name ? name.now(card) : null, days: sessions(), alerts,
      odds: quant.odds || null, gate: quant.smileGate || null, hover: matchMedia("(hover: hover) and (pointer: fine)").matches, split: Boolean(name && name.model.reads(card, name.total()).split),
    });
  }

  function kin(ticker) {
    return get("relations?t=" + encodeURIComponent(ticker)).then((r) => (r && r.status === "ok" && Array.isArray(r.partners) ? r.partners.slice(0, MORE).map((q) => ({ t: q.t, href: "/flows/ticker/?t=" + encodeURIComponent(q.t) + "#play", title: "Play " + q.t })) : []));
  }

  const dated = (m) => (matchMedia("(max-width: 699px)").matches ? F.day(m.day) : m.said) + (m.done ? "" : ", to " + F.tick(m.at) + " TRT");
  function name() {
    const t = (new URLSearchParams(location.search).get("t") || "").trim().toUpperCase();
    return Object.freeze({
      title: (t || "This name") + "\u2019s day", wait: "Reading " + (t || "the name"), read: readName, plates: ART.PLATES, figure: PLAY.figure,
      ask: Object.freeze({ href: "/flows/ask/?t=" + encodeURIComponent(t), text: "Ask about " + t }),
      lead: (m) => [UI.asset ? UI.asset.mark(m.t, { size: 20 }) : null, h("b", null, m.t), h("span", null, dated(m))].filter(Boolean),
      more: (m) => { const list = kin(m.t); return list.then((q) => Object.assign(q, { said: "Moves with it" })); },
    });
  }

  async function readList() {
    const t0 = performance.now(), late = () => performance.now() - t0;
    let own = heldList();
    while (late() < WAIT_MS && own && !(own.model && own.told)) { await pause(60); own = heldList(); }
    const t1 = late(), whole = () => window.FlowsUI.boardMine && own.data.series !== undefined && own.data.flags !== undefined;
    while (own && own.model && !whole() && late() - t1 < LATE_MS) { await pause(60); own = heldList(); }
    if (!own || !own.model) return PLAY.list(null);
    const { model, data } = own, mine = window.FlowsUI.boardMine, day = model.live ? model.liveDay : model.day, at = model.live && model.liveAt ? F.axis(model.liveAt, day) : null;
    return PLAY.list({ day, at, going: Boolean(model.liveNow && at !== null && at < F.open(day) + 390), rows: UI.boardsModel.pick(model, "watch", { names: own.names }), paths: mine && data.series ? mine.paths(data.series, data.strips) : null, alerts: data.flags });
  }

  function list() {
    const own = heldList(), title = own && own.ready ? own.ready : "My list";
    return Object.freeze({
      title, wait: "Reading the list", read: readList, plates: ART.PLATES, figure: PLAY.figure,
      ask: Object.freeze({ href: "/flows/ask/", text: "Ask about any of this" }),
      lead: (m) => [h("b", null, title), h("span", null, dated(m))],
    });
  }

  const STORIES = Object.freeze({ name, list });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { play: Object.freeze({ story: (kind) => (Object.prototype.hasOwnProperty.call(STORIES, kind) ? STORIES[kind]() : undefined), held }) }));
})();
