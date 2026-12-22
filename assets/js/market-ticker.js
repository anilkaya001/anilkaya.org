(() => {
  "use strict";
  const mount = document.getElementById("marketTicker");
  if (!mount || typeof fetch !== "function") return;

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "market-ticker__toggle";
  const note = document.createElement("span");
  note.className = "tk tk--note";
  note.textContent = "Change from the previous close \u00b7 times in İstanbul \u00b7 Indicative only \u2014 not investment advice";
  const spare = document.createElement("div");
  spare.className = "market-ticker__spare";
  mount.append(note, toggle, spare);
  const slotOf = (q) => [...document.querySelectorAll(".market__quote")].find((el) => el.dataset.city === q.city) || spare;

  let held = null, shown = 0;
  function setPaused(paused) {
    mount.dataset.paused = paused;
    toggle.textContent = paused ? "Play" : "Pause";
    toggle.setAttribute("aria-label", toggle.textContent + " the index prices and the moving light");
    document.dispatchEvent(new CustomEvent("site:still", { detail: paused }));
    if (!paused && held) { const h = held; held = null; render(h[0], h[1]); }
  }
  setPaused(false);
  toggle.addEventListener("click", () => setPaused(mount.dataset.paused !== "true"));

  const priceFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pctFmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });

  const CLOSED_AFTER_MS = 25 * 60 * 1000;
  const FRESH_FOR_MS = 60 * 60 * 1000;
  const CLOSE_GRACE_MS = 5 * 60 * 1000;
  const zone = "Europe/Istanbul";
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false });
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: zone });
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" });
  const dm = new Intl.DateTimeFormat("en-US", { timeZone: zone, month: "short", day: "numeric" });

  function stampOf(q, updatedAt) {
    const at = Number(q.asOf);
    if (!Number.isFinite(at) || at <= 0) return null;
    const now = Date.now();
    const fetched = Number(updatedAt);
    const end = Number(q.sessionEnd);
    const closed = end > 0 ? at >= end - CLOSE_GRACE_MS
      : (Number.isFinite(fetched) && fetched > 0 ? fetched - at : now - at) > CLOSED_AFTER_MS || now - at > FRESH_FOR_MS;
    const today = ymd.format(now) === ymd.format(at);
    const recent = now - at < 6 * 24 * 3600 * 1000;
    const when = today ? hm.format(at) : recent ? wd.format(at) + (closed ? "" : " " + hm.format(at)) : dm.format(at);
    return { closed, text: (closed ? "Close " : "") + when, full: (closed ? "close, " : "quote, ") + wd.format(at) + " " + dm.format(at) + " " + hm.format(at) + " İstanbul time" };
  }

  const part = (cls, text) => Object.assign(document.createElement("span"), { className: cls, textContent: text });

  function item(q, updatedAt) {
    const pct = Number(q.changePct);
    const based = "asOfDay" in q && q.changePct !== null && q.changePct !== undefined && Number.isFinite(pct);
    const flat = based && Math.abs(pct) < 0.005;
    const dir = !based ? "none" : flat ? "flat" : pct > 0 ? "up" : "down";
    const arrow = !based ? "" : flat ? "•" : pct > 0 ? "▲" : "▼";
    const stamp = stampOf(q, updatedAt);
    const basis = based && q.prevDay ? "against the close of " + q.prevDay : "against the previous close";
    const change = pctFmt.format(pct).replace("-", "\u2212") + "%";
    const el = part("tk", "");
    el.dataset.dir = dir;
    el.title = q.label + " " + priceFmt.format(Number(q.price)) + " " + q.currency + (based ? ", " + change + " " + basis : ", no previous close to compare with") + (stamp ? "; " + stamp.full : "");
    const now = part("tk__now", "");
    now.append(part("tk__name", q.label), " ", part("tk__price", priceFmt.format(Number(q.price))), " ", part("tk__cur", q.currency), " ", part("tk__chg", based ? arrow + " " + change : "\u2014"));
    el.append(now);
    if (stamp) { const at = part("tk__asof", stamp.text); at.dataset.closed = stamp.closed; el.append(" ", at); }
    return el;
  }

  function render(quotes, updatedAt) {
    const valid = (quotes || []).filter((q) => q && Number.isFinite(Number(q.price)));
    shown = valid.length;
    mount.dataset.quotes = shown;
    if (!shown) return;
    for (const old of document.querySelectorAll(".tk:not(.tk--note)")) old.remove();
    for (const q of valid) slotOf(q).append(item(q, updatedAt));
  }

  let inFlight = false;
  async function load() {
    if (inFlight) return;
    inFlight = true;
    try {
      const resp = await fetch("/api/markets", { headers: { Accept: "application/json" } });
      if (!resp.ok) throw new Error("markets " + resp.status);
      const data = await resp.json();
      const quotes = Array.isArray(data.quotes) ? data.quotes : [];
      if (mount.dataset.paused === "true" && shown) held = [quotes, data.updatedAt];
      else render(quotes, data.updatedAt);
    } catch {
      mount.dataset.quotes = shown;
    } finally {
      inFlight = false;
    }
  }

  let timer = null;
  function start() {
    load();
    if (timer === null) timer = setInterval(load, 5 * 60 * 1000);
  }
  function stop() {
    if (timer !== null) { clearInterval(timer); timer = null; }
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  start();

  const disclaimer = document.getElementById("marketDisclaimer");
  if (disclaimer) {
    const close = () => disclaimer.removeAttribute("open");
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && disclaimer.open) {
        close();
        const summary = disclaimer.querySelector("summary");
        if (summary) summary.focus();
      }
    });
    document.addEventListener("pointerdown", (event) => {
      if (disclaimer.open && !disclaimer.contains(event.target)) close();
    });
  }
})();
