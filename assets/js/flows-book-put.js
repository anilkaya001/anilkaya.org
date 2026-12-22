(() => {
  "use strict";
  const UI = window.FlowsUI;
  if (!UI || UI.bookPut) return;
  const { h } = UI, LABEL = "Put in Book", SHOWN_MS = 5000;
  const known = (v) => typeof v === "number" && Number.isFinite(v);

  async function put(spec) {
    try {
      await UI.defer("book-store", { when: "now" });
      return await window.FlowsUI.bookStore.put(spec);
    } catch { return { ok: false, said: "Not saved. Try again." }; }
  }

  function button(get) {
    let timer = 0;
    const b = h("button", { type: "button", class: "ui-more bk-put" }, LABEL);
    b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const spec = get();
      if (!spec || b.dataset.busy) return;
      clearTimeout(timer);
      b.dataset.busy = "1";
      const r = await put(spec);
      delete b.dataset.busy;
      b.textContent = r.ok ? "It is in your Book" : r.said;
      UI.announce(r.said);
      timer = setTimeout(() => { b.textContent = LABEL; }, SHOWN_MS);
    });
    return b;
  }

  const legsOf = (s) => (s.legs || []).map((l) => ({ ...l, expiry: l.expiry || s.expiry }));
  const midOf = (legs) => (legs.length && legs.every((l) => l.type !== "S" && known(l.mid)) ? Math.round(legs.reduce((a, l) => a + (l.side < 0 ? -1 : 1) * (l.qty || 1) * l.mid, 0) * 1e4) / 1e4 : null);
  const idea = (t, s) => button(() => { const legs = legsOf(s); return { t, legs, e: midOf(legs), n: 1 }; });

  window.FlowsUI = Object.freeze(Object.assign({}, UI, { bookPut: Object.freeze({ button, idea, put }) }));
})();
