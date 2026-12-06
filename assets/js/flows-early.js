(() => {
  "use strict";
  const me = document.currentScript;
  if (!me || window.FlowsUI || location.protocol !== "https:" || typeof fetch !== "function" || typeof AbortController !== "function") return;
  const nav = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
  if (nav && /^http\/1/.test(nav.nextHopProtocol || "")) return;
  let name = null;
  try { name = String(new URL(location.href).searchParams.get("t") || "").trim().toUpperCase(); } catch { name = null; }
  if (!/^[A-Z][A-Z.\-]{0,9}$/.test(name || "")) name = null;
  const held = new Map();
  for (const raw of (me.dataset.reads || "").split(" ")) {
    if (!raw || (raw.indexOf("{t}") >= 0 && !name)) continue;
    const url = raw.replace("{t}", name || "");
    if (held.has(url)) continue;
    const c = new AbortController();
    const p = fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" }, signal: c.signal });
    p.catch(() => {});
    held.set(url, { c, p });
  }
  me.reads = held;
  setTimeout(() => { for (const e of held.values()) e.c.abort(); held.clear(); }, 8000);
})();
