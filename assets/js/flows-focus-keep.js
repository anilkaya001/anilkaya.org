(() => {
  "use strict";
  const on = (type, fn) => document.addEventListener(type, fn, true);
  const SEL = 'a[href],button,input,select,textarea,summary,[tabindex]';
  const IDENT = /^data-(t|k|id|key|v|view|tab|name|row|ticker|sym|day|pair|sector|side|ex|f)$/;
  const AGAIN = [16, 60, 140, 300, 600];
  const CAP = 3;
  const SPAN = 1000;
  const text = (el) => (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
  const ident = (el) => Array.from(el.attributes).filter((a) => IDENT.test(a.name)).map((a) => a.name + "=" + a.value).join(";");
  const sig = (el) => ({ tag: el.localName, id: el.id, at: ident(el), lab: el.getAttribute("aria-label") || "", txt: text(el) });
  const homes = (el) => {
    const out = [];
    for (let p = el.parentElement; p && out.length < 4; p = p.parentElement) if (p.id && p.localName !== "main") out.push(p.id);
    return out;
  };
  const modalOf = (el) => el.closest('dialog,[role="dialog"],[aria-modal="true"]');
  const SAME = [
    (a, b) => a.id !== "" && b.id === a.id,
    (a, b) => b.at === a.at && b.lab === a.lab && b.txt === a.txt,
    (a, b) => a.at !== "" && b.at === a.at,
    (a, b) => a.lab !== "" && b.lab === a.lab,
    (a, b) => a.txt !== "" && b.txt === a.txt,
  ];
  const reach = (el) => !el.disabled && el.getClientRects().length > 0 && !el.closest("[inert]");
  const twins = (st, pass) => {
    const top = st.homes[0];
    const home = top ? document.getElementById(top) : null;
    if (top ? !home && pass > 0 : pass !== 0 && pass !== 2) return [];
    return Array.from((home || document).querySelectorAll(SEL)).filter((c) => c.localName === st.sig.tag && reach(c) && SAME[pass](st.sig, sig(c)));
  };
  const pick = (st) => {
    for (let pass = 0; pass < SAME.length; pass++) {
      const list = twins(st, pass);
      if (list.length) return list[Math.min(st.nth, list.length - 1)];
    }
    return null;
  };
  let cur = null;
  let given = [];
  let touched = 0;
  const seen = (e) => {
    const el = e.target;
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) { cur = null; return; }
    cur = { el, sig: sig(el), homes: homes(el), modal: modalOf(el), nth: 0 };
    cur.key = Object.values(cur.sig).join("|");
    cur.nth = Math.max(0, twins(cur, 1).indexOf(el));
  };
  const lost = (e) => {
    const st = cur;
    if (!st || e.relatedTarget || e.target !== st.el) return;
    let tries = 0;
    const since = touched;
    const go = () => {
      const a = document.activeElement;
      if (touched !== since || st.el.isConnected || (a && a !== document.body) || (st.modal && !st.modal.isConnected)) return;
      const to = pick(st);
      if (to) {
        const now = Date.now();
        given = given.filter((g) => now - g.t < SPAN);
        if (given.filter((g) => g.k === st.key).length >= CAP) return;
        given.push({ k: st.key, t: now });
        to.focus({ preventScroll: true });
        return;
      }
      if (tries < AGAIN.length) setTimeout(go, AGAIN[tries++]);
    };
    queueMicrotask(go);
  };
  on("focusin", seen);
  on("focusout", lost);
  for (const t of ["pointerdown", "keydown"]) on(t, () => { touched++; });
  if (document.activeElement && document.activeElement !== document.body) seen({ target: document.activeElement });
  document.documentElement.dataset.focusKeep = "on";
})();
