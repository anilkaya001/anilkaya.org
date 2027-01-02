(() => {
  "use strict";

  const known = (v) => typeof v === "number" && Number.isFinite(v);
  const clampTo = (v, a, b) => Math.max(a, Math.min(b, v));

  function spreadOut(tags, gap, lo, hi) {
    const list = tags.slice().sort((a, b) => a.y - b.y);
    for (let i = 0; i < list.length; i++) list[i].y = Math.max(list[i].y, i ? list[i - 1].y + gap : lo);
    for (let i = list.length - 1; i >= 0; i--) list[i].y = Math.min(list[i].y, i < list.length - 1 ? list[i + 1].y - gap : hi);
    return tags;
  }

  function standing(nets, now) {
    const past = (nets || []).filter(known);
    if (!past.length || !known(now)) return null;
    const under = past.filter((v) => v < now).length, over = past.length - under, sold = under < over;
    return { sold, place: (sold ? under : over) + 1, of: past.length + 1, below: under / past.length };
  }

  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

  function placeNames(points, W, H, wide, tall, taken = [], dots = []) {
    const out = [], boxes = taken.slice();
    const free = (b) => b.x >= 1 && b.y >= 1 && b.x + b.w <= W - 1 && b.y + b.h <= H - 1 && boxes.every((q) => b.x + b.w <= q.x || q.x + q.w <= b.x || b.y + b.h <= q.y || q.y + q.h <= b.y);
    const over = (b) => dots.reduce((n, d) => n + (d.x > b.x - 2 && d.x < b.x + b.w + 2 && d.y > b.y - 1 && d.y < b.y + b.h + 1 ? 1 : 0), 0);
    for (const p of points) {
      const w = wide(p), spots = [[5, -tall / 2], [-w - 5, -tall / 2], [-w / 2, -tall - 4], [-w / 2, 4], [5, -tall - 1], [-w - 5, -tall - 1], [5, 1], [-w - 5, 1], [9, -tall - 6], [-w - 9, -tall - 6], [9, 7], [-w - 9, 7]];
      const spot = spots.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy, w, h: tall })).filter(free).map((b, i) => ({ b, i, n: over(b) })).sort((a, b) => a.n - b.n || a.i - b.i)[0];
      if (!spot) continue;
      boxes.push(spot.b);
      out.push({ p, ...spot.b });
    }
    return out;
  }

  const WIRES = Object.freeze(["prnewswire", "businesswire", "globenewswire", "accesswire", "accessnewswire", "newsfile", "newsfilecorp", "einpresswire", "prweb", "cision"]);
  const NOTICE = /\b(class action|shareholder alert|investor alert|lead plaintiff|securities fraud|securities litigation|investigation notice|law firm|law offices?|llp|on behalf of (investors|shareholders)|(reminds|encourages|urges|notifies|alerts) (investors|shareholders))\b/i;
  const sourceKey = (v) => (typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9]+/g, "") : "");
  function newsTier(row, names) {
    const about = row.major === true || (Array.isArray(row.tickers) && row.tickers.some((t) => names.has(t)));
    return !WIRES.includes(sourceKey(row.source)) ? (about ? 0 : 1) : NOTICE.test(row.headline) ? 4 : about ? 2 : 3;
  }
  const credit = (text) => { const m = /^(.*\S)(\s[-\u2013\u2014]\s\S.{0,23})$/.exec(text); return m && m[2].trim().split(/\s+/).length <= 4 ? [m[1], m[2]] : [text, ""]; };
  const tidy = (text) => String(text).replace(/[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").replace(/(?:\s+(?:https?:\/\/|www\.)\S*)+$/i, "").replace(/\s+[-\u2013\u2014|:]+$/, "").trim() || String(text).trim();
  const opening = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ").slice(0, 5).join(" ");
  function newsPick(rows, names, most) {
    const seen = new Set(), at = (r) => (known(r.createdAtMs) ? r.createdAtMs : -1);
    return (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r.headline === "string" && r.headline).map((r, i) => ({ r, i }))
      .sort((a, b) => at(b.r) - at(a.r) || a.i - b.i)
      .filter(({ r }) => { const k = opening(r.headline); if (seen.has(k)) return false; seen.add(k); return true; })
      .map((x, i) => ({ r: x.r, i, tier: newsTier(x.r, names) })).sort((a, b) => a.tier - b.tier || a.i - b.i).slice(0, most).sort((a, b) => a.i - b.i);
  }

  function nextReports(events, today, most) {
    const cal = (events && events.earningsCalendar) || {}, own = new Map(), days = new Set(), hist = (events && events.history) || {};
    const put = (part, day) => {
      for (const r of part && Array.isArray(part.rows) ? part.rows : []) {
        const key = r && typeof r.t === "string" ? r.t + " " + (r.d || day) : null, em = r && known(r.em) && r.em > 0 ? r.em : null;
        if (key && (em !== null || !own.has(key))) own.set(key, { em, at: r.when === "premarket" || r.when === "postmarket" ? r.when : null });
      }
    };
    if (cal.tonight) days.add(events.sessionDate);
    put(cal.tonight, events && events.sessionDate);
    for (const s of Array.isArray(cal.sessions) ? cal.sessions : []) if (s) { days.add(s.date); put(s.premarket, s.date); put(s.afterhours, s.date); }
    return (events && Array.isArray(events.rows) ? events.rows : []).filter((r) => r && typeof r.t === "string" && typeof r.d === "string" && !(today && r.d < today))
      .map((r, i) => ({ t: r.t, d: r.d, i, em: null, at: null, ...own.get(r.t + " " + r.d), mv: hist[r.t] && known(hist[r.t].mv) ? hist[r.t].mv : null, soon: days.has(r.d), left: Number.isInteger(r.sdte) && r.sdte > 0 ? r.sdte : null }))
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (b.em ?? -1) - (a.em ?? -1) || a.i - b.i)).slice(0, most);
  }

  const pure = Object.freeze({ spreadOut, standing, nextReports, nth, placeNames, newsTier, newsPick, tidy, credit, WIRES, NOTICE });
  if (typeof document === "undefined") { globalThis.__LuxHomeTest = pure; return; }

  const UI = window.FlowsUI, L = UI && UI.lux, T = UI && UI.luxTable;
  if (!L || !T || UI.luxHome) return;
  const { h, s, F, isNum, DASH, fmtSigned } = UI;
  const { stage, svgIn, beam, point, smooth, fade, rule, spark, spectrum, facts, unpack, median, toneOf, hue, hot, clamp, f1, f3, nextId } = L;
  const { put, attr, cell } = T;
  const $ = (id) => document.getElementById(id);
  const usd = F.unit.of("moneyCompact", { dp: "short" }), usdS = F.unit.of("moneyCompact", { dp: "short", signed: true });
  const pct = (v, dp = 2) => F.pct(v, dp, true);
  const nameHref = (t) => "/flows/ticker/?t=" + encodeURIComponent(t) + "&s=signal&from=overview";
  const roomy = () => innerWidth >= 2000 && innerHeight >= 1100;
  const inset = () => (roomy() ? 16 : 14);
  const phone = () => $("hmStage").dataset.fit === "s";
  const inSheet = (id) => Boolean($(id) && $(id).hasAttribute("data-sheet"));
  const mark = (t, size) => { const A = window.FlowsUI.asset; return A && A.mark ? A.mark(t, { size }) : null; };
  function called(a, t) {
    const A = window.FlowsUI.asset;
    if (!a || !A || (a.hxT === t && a.title)) return;
    const say = () => attr(a, "title", T.firm(t) || null);
    a.hxT = t;
    if (A.name(t)) say(); else { attr(a, "title", null); A.load().then(() => { if (a.hxT === t) say(); }).catch(() => {}); }
  }
  const list = (x) => (Array.isArray(x) ? x : []);
  const counted = (n, one, many) => n + " " + (n === 1 ? one : many);
  const nums = (x) => list(x).filter(known);
  const dated = (d) => F.day(d) + (d.slice(0, 4) === UI.freshness.market().today.slice(0, 4) ? "" : ", " + d.slice(0, 4));
  let K = null;

  const day = (d) => { const st = K.stampFor(d); return st ? h("span", { class: "hx-day", title: st.said }, st.text) : null; };
  function late(body) {
    const ff = body && body.__ff, on = UI.freshness.market().open && ff && typeof ff.stateAt === "function" && ff.stateAt() === "stale";
    const at = on && body.fresh ? body.fresh.readAt : null;
    return on ? h("span", { class: "hx-late", title: "This read is late." }, at ? F.time(at, false) : "Late") : null;
  }
  function meta(id, ...parts) {
    const n = $(id + "M"), have = parts.filter(Boolean);
    if (!n) return;
    n.toggleAttribute("data-bare", !have.length);
    const nodes = have.map((p) => (typeof p === "string" ? h("span", null, p) : p)), said = nodes.map((c) => c.textContent).join(", ");
    n.replaceChildren(nodes.length ? h("span", { class: "hx-w" }, ...nodes.reverse()) : UI.glyph("info"));
    n.setAttribute("aria-label", "About " + $(id + "T").textContent.trim() + (said ? ", " + said : ""));
  }
  function define(id, build) {
    const m = $(id + "M");
    if (m && !m.hasAttribute("data-info")) m.setAttribute("data-info", UI.info(build));
  }
  function sheets(id, expand) {
    const b = $(id + "T") && $(id + "T").querySelector("button.hx-to");
    if (b && !b.onclick) b.onclick = () => K.openSheet($(id), expand);
  }
  const NONE = { unreadable: "could not be read", pending: "is not published yet", empty: "is empty this session", unavailable: "is not on this payload" };
  const none = (host, why, what) => host.replaceChildren(h("p", { class: "hx-none", role: "note", "data-state": why }, h("b", null, DASH), " " + what + " " + (NONE[why] || NONE.unavailable) + "."));
  const missing = (p) => (!p ? "unreadable" : p.status === "pending" ? "pending" : null);
  const asked = (k) => k in K.R;

  const broken = (pts) => { let d = "", pen = false; for (const p of pts) { if (p[1] === null) { pen = false; continue; } d += (pen ? "L" : "M") + f1(p[0]) + " " + f1(p[1]); pen = true; } return d; };
  const lastOf = (a) => { for (let i = a.length - 1; i >= 0; i--) if (isNum(a[i]) !== null) return isNum(a[i]); return null; };

  function scrub(host, next) {
    const held = host.hxScrub;
    host.hxScrub = next;
    if (held) return;
    let at = -1, keys = false, key = null;
    host.tabIndex = 0;
    const show = (i, quiet) => {
      const g = host.hxScrub, was = host.querySelector(".hx-cross"), spoken = keys && !quiet;
      if (was) was.remove();
      at = i;
      key = i < 0 ? null : g.keys[i];
      if (i < 0) { g.read(null, spoken); return; }
      const q = g.at(i), svg = svgIn(host, host.clientWidth, host.clientHeight, "");
      svg.classList.add("hx-cross");
      s("path", { class: "lx-rule-r", d: `M${Math.round(q.x) + 0.5} ${q.top}V${q.bottom}` }, svg);
      for (const p of q.dots) if (p.y !== null) point(svg, q.x, p.y, { tone: p.tone, r: 2.4, k: 0.8 });
      g.read(q.nodes, spoken);
    };
    host.addEventListener("lx-paint", () => { if (at >= 0) show(host.hxScrub.keys.indexOf(key), true); });
    const near = (e) => { keys = false; show(host.hxScrub.near(e.clientX - host.getBoundingClientRect().left)); };
    host.addEventListener("pointermove", near);
    host.addEventListener("pointerdown", near);
    host.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") show(-1); });
    document.addEventListener("pointerdown", (e) => { if (at >= 0 && !host.contains(e.target)) show(-1); }, { passive: true });
    host.addEventListener("blur", () => show(-1));
    host.addEventListener("keydown", (e) => {
      const n = host.hxScrub.n, to = e.key === "ArrowRight" ? (at < 0 ? n - 1 : Math.min(n - 1, at + 1)) : e.key === "ArrowLeft" ? (at < 0 ? n - 1 : Math.max(0, at - 1)) : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
      if (to !== null) { e.preventDefault(); keys = true; show(to); return; }
      if (e.key === "Escape" && at >= 0) { e.preventDefault(); show(-1); }
    });
  }
  const nearest = (xs) => (x) => { let k = 0; for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - x) < Math.abs(xs[k] - x)) k = i; return k; };
  function reading(id, nodes, spoken) {
    const head = $(id).querySelector(".ui-mod-h");
    let n = $(id + "R");
    if (!n && !nodes) return;
    if (!n) head.prepend(n = h("span", { class: "hx-read", id: id + "R", role: "status" }));
    n.setAttribute("aria-live", spoken ? "polite" : "off");
    head.toggleAttribute("data-read", Boolean(nodes));
    n.replaceChildren(...(nodes || []));
  }
  const says = (k, v, tone) => h("span", null, k ? k + " " : "", h("b", { "data-tone": tone || null }, v));

  const STRIP = ["SPY", "QQQ", "IWM", "10Y", "2s10s", "EURUSD", "USDJPY", "CL", "BTC", "GC", "NG", "GBPUSD"];
  const FUNDS = STRIP.slice(0, 3);
  const STRIP_NAME = { CL: "Crude", BTC: "Bitcoin", GC: "Gold", NG: "Nat gas" };
  const STRIP_SAID = { "10Y": "Ten-year Treasury yield", "2s10s": "Ten-year less two-year yield", EURUSD: "Euro in dollars", USDJPY: "Dollar in yen", CL: "Crude oil future", BTC: "Bitcoin in dollars", GC: "Gold future", NG: "Natural gas future", GBPUSD: "Pound in dollars" };
  const STRIP_DP = { EURUSD: 4, GBPUSD: 4, NG: 3 };
  const STRIP_VIEW = { "10Y": "rates", "2s10s": "rates", EURUSD: "fx", USDJPY: "fx", GBPUSD: "fx", BTC: "crypto", CL: "commod", GC: "commod", NG: "commod" };
  const cells = new Map();
  function strip() {
    const host = $("hmStrip");
    if (!host) return;
    const macro = K.ans(K.R.strip), by = new Map(list(macro && macro.strip).filter((x) => x && known(x.v)).map((x) => [x.k, x])), funds = new Map(K.focusRows(FUNDS).filter((v) => v.px !== null).map((v) => [v.t, v]));
    const flat = innerHeight < 860 && innerWidth >= 1040, room = phone() ? STRIP.length : clamp(Math.floor(host.clientWidth / (flat ? 176 : 152)), 4, STRIP.length);
    const all = STRIP.filter((k) => funds.has(k) || by.has(k)), shown = all.slice(0, room), bare = host.querySelector(".hx-none"), own = [...cells].find(([, c]) => c.root === document.activeElement);
    if (own && all.includes(own[0]) && !shown.includes(own[0])) shown[shown.length - 1] = own[0];
    if (bare) bare.remove();
    if (!shown.length && asked("strip") && asked("lk")) none(host, missing(K.R.strip) || "unavailable", "The strip of markets");
    host.style.setProperty("--n", String(shown.length || 1));
    const grew = cells.size, lost = own && !shown.includes(own[0]);
    for (const [k, c] of cells) if (!shown.includes(k)) { c.root.remove(); cells.delete(k); }
    shown.forEach((k, i) => {
      const fund = funds.get(k), m = by.get(k);
      let c = cells.get(k);
      if (!c) {
        c = { d: h("small"), v: h("b", { class: "hx-m-v" }), p: h("span", { class: "hx-m-p lx-plot" }), c: h("span", { class: "hx-m-c" }), x: h("span", { class: "hx-m-x" }) };
        c.root = h("a", { class: "hx-m", href: fund ? nameHref(k) : "/flows/macro/#view=" + STRIP_VIEW[k], "data-k": k }, h("span", { class: "hx-m-k" }, STRIP_NAME[k] || k, c.d), c.v, c.p, c.c, c.x);
        cells.set(k, c);
      }
      if (host.children[i] !== c.root) host.insertBefore(c.root, host.children[i] || null);
      if (fund) {
        put(c.v, F.px(fund.px));
        put(c.c, pct(fund.chg), toneOf(fund.chg));
        const st = K.stampFor(fund.day);
        c.d.textContent = st ? st.text : "";
        spark(c.p, fund.spark, { tone: "white", w: 1.2, k: 0.4, ref: fund.intraday ? fund.prev : null, endTone: toneOf(fund.chg), r: 1.9, right: 6, top: 4, bottom: 4 });
        c.x.replaceChildren(...[fund.net === null ? null : says("net", F.money(fund.net, true)), fund.iv30 === null ? null : says("IV", F.pct(fund.iv30, 1))].filter(Boolean));
        attr(c.root, "aria-label", k + " " + F.px(fund.px) + ", " + pct(fund.chg) + " on the day" + (st ? ", " + st.said : ""));
        return;
      }
      const st = K.stampFor(m.d), yieldRow = k === "10Y", spread = k === "2s10s";
      const value = yieldRow ? F.px(m.v, 2) + "%" : spread ? F.signed(m.v) + " bp" : Math.abs(m.v) >= 1000 ? F.int(m.v) : F.px(m.v, STRIP_DP[k] || 2);
      const moved = yieldRow ? (isNum(m.was) === null ? null : F.signed(Math.round((m.v - m.was) * 100)) + " bp in a month") : spread ? (m.v > 0 ? "upward" : m.v < 0 ? "inverted" : "flat") : pct(m.chg);
      put(c.v, value);
      put(c.c, yieldRow && moved ? moved.replace(" in a month", " 1m") : moved, yieldRow || spread ? "flat" : toneOf(m.chg));
      c.d.textContent = st ? st.text : "";
      if (yieldRow) {
        stage(c.p, (el, W, H) => span(el, W, H, isNum(m.ago), isNum(m.was), m.v));
        c.p.title = "Now " + value + ", a month before " + F.px(m.was, 2) + "%, a year before " + F.px(m.ago, 2) + "%";
      } else spark(c.p, spread ? m.curve : m.sp, { tone: "white", w: 1.1, k: 0.22, endTone: spread ? "white" : toneOf(m.chg), r: 1.7, right: 6, top: 4, bottom: 4 });
      const path = nums(m.sp), run = path.length > 1 ? path[path.length - 1] / path[0] - 1 : null, spanned = k === "BTC" ? " days" : " sessions";
      c.x.replaceChildren(...(yieldRow && isNum(m.ago) !== null ? [says("a year before", F.px(m.ago, 2) + "%")] : spread && nums(m.curve).length ? [says("3 months to 30 years", "")] : run === null ? [] : [says(path.length + spanned, pct(run, 1))]));
      attr(c.root, "aria-label", STRIP_SAID[k] + " " + value + (moved ? ", " + moved : "") + (st ? ", " + st.said : ""));
    });
    if (lost && shown.length) cells.get(shown[shown.length - 1]).root.focus({ preventScroll: true });
    if (cells.size !== grew && !host.hxOwn) host.scrollLeft = 0;
  }

  function span(el, W, H, ago, was, now) {
    const svg = svgIn(el, W, H, ""), seen = nums([ago, was, now]), lo = Math.min(...seen), hi = Math.max(...seen), y = Math.round(H / 2) + 0.5, X = (v) => 5 + (v - lo) / ((hi - lo) || 1) * (W - 12);
    s("path", { class: "lx-rule-l", d: `M0 ${y}H${W}` }, svg);
    if (was !== null) s("path", { class: "lx-rule-r", d: `M${f1(X(was))} ${y}H${f1(X(now))}M${f1(X(was))} ${y - 3}V${y + 3}` }, svg);
    if (ago !== null) s("path", { class: "lx-rule-m", d: `M${f1(X(ago))} ${y - 3}V${y + 3}` }, svg);
    beam(svg, `M${f1(X(now))} ${y - 6}V${y + 6}`, { tone: "white", w: 1.8, k: 0.9, cap: "butt" });
  }

  const TD = { t: null, led: null, view: null, own: false, seg: null, both: false };
  const indexName = () => { const i = TD.led && TD.led.index, s2 = i && i.symbol; return typeof s2 === "string" && /^[A-Z][A-Z.]{0,5}$/.test(s2) ? s2 : "Index"; };
  const level = (v) => (Math.abs(v) >= 1000 ? F.int(v) : F.px(v));

  function ledger() {
    const p = K.ans(K.R.days), c = list(p && p.cols), at = (k) => c.indexOf(k), iD = at("d"), iN = at("net"), iC = at("close");
    if (!p || p.status !== "ok" || iD < 0 || iN < 0) return null;
    const rows = list(p.days).map((r) => ({ d: r && r[iD], net: isNum(r && r[iN]), close: iC < 0 ? null : isNum(r && r[iC]) })).filter((r) => typeof r.d === "string" && r.net !== null);
    return rows.length ? { rows, follow: p.follow && typeof p.follow === "object" ? p.follow : null, index: p.index && typeof p.index === "object" ? p.index : null } : null;
  }

  function tide(t) {
    TD.t = t;
    TD.led = ledger();
    const v = $("hmTideV"), f1Host = $("hmTideF"), box = $("hmHero");
    if (!v || !box) return;
    define("hmHero", () => {
      const c = K.capOf(K.S), held = K.capHeld(c), now = TD.t, st = now && TD.led ? standing(TD.led.rows.filter((r) => r.d < now.session).map((r) => r.net), lastOf(now.net)) : null;
      return { title: "Market tide", state: null, lead: "Net call premium less net put premium, ask side less bid side, summed from the open.",
        facts: [["Session", now && now.session ? F.day(now.session) : DASH], ["Read", now && now.readAt ? F.time(now.readAt) : null], ["Source", !now ? DASH : now.live ? "live" : "nightly"],
          ["In its year", st ? nth(st.place) + " most " + (st.sold ? "sold" : "bought") + " of " + st.of : null], ["Cap-weighted", !c ? null : c.value === null ? DASH : F.pct(c.value, 1, true)], ["Cap-weighted from", c ? K.capShown(c) : null], ["Names", c ? K.capCover(c) : null]],
        notes: [TD.led && TD.led.follow && typeof TD.led.follow.said === "string" ? TD.led.follow.said : null, "Cap-weighted: " + K.CAP_COPY[0], held ? held[1] : null, K.CAP_COPY[1]] };
    });
    const st = K.heroState(t, K.S.boardsDay), state = st[0], slot = $("hmTideState");
    slot.replaceChildren(h("span", { class: "hx-stat", "data-state": state === "last" ? "closed" : state, title: st[1] }, state === "pending" ? "" : t && t.readAt && t.session === K.pageDay() ? F.time(t.readAt) : st[2] || st[1]));
    if (!t) {
      box.dataset.tide = "none";
      put(v, null);
      v.dataset.tone = "silent";
      f1Host.replaceChildren();
      none($("hmTide"), K.S.liveMkt === null && K.S.pulse === null ? "unreadable" : "pending", "The market tide");
      return;
    }
    const net = lastOf(t.net), past = TD.led ? TD.led.rows.filter((r) => !t.session || r.d < t.session) : [], nets = past.map((r) => r.net);
    const place = standing(nets, net), prev = past[past.length - 1] || null, cap = K.capOf(K.S), follow = TD.led && TD.led.follow, share = follow && follow.sameSign ? isNum(follow.sameSign.share) : null;
    v.dataset.tone = toneOf(net);
    put(v, net === null ? null : usdS(net));
    const known2 = place && place.of > 20 ? nth(Math.max(1, Math.round(100 * place.below))) : null;
    const capDay = cap && cap.session ? K.stampFor(cap.session) : null, zero = { k: "0DTE", v: t.zeroLast === null || t.zeroLast === undefined ? null : usdS(t.zeroLast), tone: toneOf(t.zeroLast), why: "Net premium in options that expire today" }, slim = phone();
    const left = [
      { k: "Percentile", v: known2, why: place ? "The " + nth(place.place) + " most " + (place.sold ? "sold" : "bought") + " of " + place.of + " sessions" + (t.live ? ", so far." : ".") : "The year of sessions is not published yet." },
      prev ? { k: (K.stampFor(prev.d) || { text: F.day(prev.d) }).text, v: usdS(prev.net), tone: toneOf(prev.net), why: "Net tide at the close of " + F.day(prev.d) } : null,
      slim ? zero : nets.length ? { k: "Median", v: usdS(median(nets)), why: "Median net tide of the last " + nets.length + " sessions" } : null,
    ];
    const right = slim ? [] : [
      zero,
      { k: capDay ? "Cap-wtd " + capDay.text : "Cap-weighted", v: cap && cap.value !== null ? pct(cap.value, 1) : null, tone: cap ? toneOf(cap.value) : null, why: (cap ? K.capShown(cap) + ". " : "") + K.CAP_COPY[0] },
      share === null ? null : { k: indexName() + " agrees", v: F.pct(share, 0), why: typeof follow.said === "string" ? follow.said : "Share of sessions in which both had the same sign" },
    ];
    if (f1Host.children.length !== 2) f1Host.replaceChildren(h("span"), h("span"));
    facts(f1Host.firstChild, left);
    facts(f1Host.lastChild, right);
    views(state);
    if (t.t.length < 2) none($("hmTide"), "pending", "A second read"); else stage($("hmTide"), session);
    if (TD.led && TD.led.rows.length > 1) stage($("hmTideD"), year); else none($("hmTideD"), missing(K.R.days) || "unavailable", "The daily tide");
  }

  function views(state) {
    const box = $("hmHero"), slot = $("hmTideSeg"), both = TD.both = roomy() || (phone() && box.clientHeight >= 262);
    const show = (i) => { TD.view = i; box.dataset.tide = both ? "both" : i ? "daily" : "session"; };
    if (!TD.seg && slot) {
      TD.seg = UI.segmented("Tide view", [{ label: "Session" }, { label: "Daily" }], (i) => { TD.own = true; show(i); }, 0);
      slot.append(TD.seg);
    }
    const want = state === "live" || state === "fresh" || state === "stale" || !TD.led ? 0 : 1;
    if (!TD.own && TD.seg && TD.view !== want) TD.seg.pick(want);
    show(TD.own ? TD.view : want);
  }

  function indexPath(t) {
    const b = K.ans(K.S.liveBreadth), q = b && b.etf && b.etf.QQQ;
    if (!q || q.status !== "ok" || !Array.isArray(q.t) || !Array.isArray(q.px) || (q.date || b.session) !== t.session) return null;
    const slotOf = (x) => Math.floor(Date.parse(x) / 300000), by = new Map(q.t.map((x, i) => [slotOf(x), isNum(q.px[i])]));
    const v = t.t.map((x) => by.get(slotOf(x)) ?? null);
    return nums(v).length > 3 ? v : null;
  }

  function session(el, W, H) {
    const t = TD.t, n = t.t.length, axis = t.t.map((x) => F.axis(x, t.session)), timed = axis.every((x, i) => x !== null && (!i || x > axis[i - 1])), mins = timed ? axis : t.t.map((_, i) => i);
    const t0 = timed ? Math.min(mins[0], F.open(t.session) ?? mins[0]) : 0, t1 = Math.max(mins[n - 1], t0 + (timed ? 45 : 1)), gut = W >= 640 ? 116 : W < 400 ? 98 : 96, x0 = inset(), x1 = W - gut;
    const X = (m) => x0 + (m - t0) / (t1 - t0) * (x1 - x0), xs = mins.map(X), q = H >= 96 ? indexPath(t) : null, qh = q ? clamp(Math.round((H - 18) * 0.26), 24, 78) : 0;
    const all = nums(t.net).concat(nums(t.call), nums(t.put), 0), hi = Math.max(...all), lo = Math.min(...all), top = qh ? qh + 10 : 8, bottom = H - 24;
    const Y = (v) => (v === null ? null : top + (hi - v) / ((hi - lo) || 1) * (bottom - top)), net = lastOf(t.net), tone = toneOf(net);
    const label = "Market tide by the minute, times in TRT. Net " + usdS(net) + ", calls " + usdS(lastOf(t.call)) + ", puts " + usdS(lastOf(t.put)) + ".";
    const svg = svgIn(el, W, H, label);
    if (timed) {
      let used = -99;
      for (let m = Math.ceil(t0 / 60) * 60; m <= t1; m += 60) {
        const x = X(m);
        if (x < 20 || x > x1 - 8 || x - used < 44) continue;
        used = x;
        s("path", { class: "lx-hair", d: `M${Math.round(x) + 0.5} 2V${H - 19}` }, svg);
        s("text", { class: "lx-tx-3", x: f1(x), y: H - 6, "text-anchor": "middle", text: F.tick(m) }, svg);
      }
    }
    const zero = Math.round(Y(0)) + 0.5, tags = [];
    s("path", { class: "lx-rule-l", d: `M${x0} ${zero}H${x1}` }, svg);
    let qy = () => null;
    if (q) {
      const v = K.focusRows(["QQQ"])[0], ref = v && v.src === "live" ? v.prev : null, qs = nums(q).concat(ref === null ? [] : [ref]), a = Math.min(...qs), b = Math.max(...qs);
      qy = (p) => (p === null ? null : 4 + (b - p) / ((b - a) || 1) * (qh - 9));
      if (ref !== null) s("path", { class: "lx-ref", d: `M${x0} ${f1(qy(ref))}H${x1}` }, svg);
      const e = q.map((p, i) => [xs[i], p]).filter((p) => p[1] !== null).pop();
      beam(svg, broken(q.map((p, i) => [xs[i], qy(p)])), { tone: "white", w: 1.1, k: 0.12, a: 0.8 });
      point(svg, e[0], qy(e[1]), { tone: "white", r: 1.9, k: 0.5 });
      const g = s("text", { class: "lx-tx-1", x: x1 + 10, y: f1(clamp(qy(e[1]) + 4, 10, qh)) }, svg);
      s("tspan", { class: "lx-tx-3", text: "QQQ " }, g);
      s("tspan", { class: "lx-tx-" + (v && v.chg !== null ? toneOf(v.chg) : "2").replace("flat", "2"), text: v && v.chg !== null ? pct(v.chg) : F.px(e[1]) }, g);
    }
    const line = broken(t.net.map((v, i) => [xs[i], Y(isNum(v))])), solid = t.net.map((v, i) => [xs[i], Y(isNum(v))]).filter((p) => p[1] !== null);
    if (solid.length > 1) {
      const up = net >= 0, area = "M" + f1(solid[0][0]) + " " + zero + solid.map((p) => "L" + f1(p[0]) + " " + f1(p[1])).join("") + "L" + f1(solid[solid.length - 1][0]) + " " + zero + "Z";
      s("path", { d: area, fill: up ? fade(svg, tone, 0.2, 0, nextId("a")) : fade(svg, tone, 0, 0.2, nextId("a")) }, svg);
    }
    for (const [k, vs] of [["calls", t.call], ["puts", t.put]]) {
      const v = lastOf(vs);
      if (v === null) continue;
      beam(svg, broken(vs.map((x, i) => [xs[i], Y(isNum(x))])), { tone: "white", w: 1, k: 0, a: 0.42 });
      tags.push({ y: Y(v), k, v });
    }
    beam(svg, line, { tone, w: 1.9, k: 0.95 });
    if (solid.length) point(svg, ...solid[solid.length - 1], { tone, r: 2.8, k: 1 });
    if (net !== null) tags.push({ y: Y(net), k: "net", v: net, tone });
    for (const g of spreadOut(tags, 15, top + 4, H - 14)) {
      const x = s("text", { class: "lx-tx-1", x: x1 + 10, y: f1(g.y + 4) }, svg);
      s("tspan", { class: g.tone ? "lx-tx-1" : "lx-tx-3", text: g.k + " " }, x);
      s("tspan", { class: g.tone && g.tone !== "flat" ? "lx-tx-" + g.tone : "lx-tx-2", text: usdS(g.v) }, x);
    }
    scrub(el, {
      n, keys: t.t, near: nearest(xs), read: (nodes, spoken) => reading("hmHero", nodes, spoken),
      at: (i) => ({ x: xs[i], top: 2, bottom: H - 19, dots: [{ y: Y(isNum(t.net[i])), tone }, { y: q ? qy(q[i]) : null, tone: "white" }],
        nodes: [h("time", null, F.time(t.t[i], false)), says("net", usdS(t.net[i]), toneOf(t.net[i])), q && q[i] !== null ? says("QQQ", F.px(q[i])) : null, says("calls", usdS(t.call[i])), says("puts", usdS(t.put[i]))].filter(Boolean) }),
    });
  }

  function year(el, W, H) {
    const t = TD.t, now = t ? lastOf(t.net) : null, led = TD.led.rows, run = t && t.session && now !== null && t.session > led[led.length - 1].d;
    const days = run ? led.concat({ d: t.session, net: now, close: null, run: true }) : led, cur = days[days.length - 1];
    const both = TD.both, gut = W >= 640 ? 116 : W < 400 ? 98 : 96, x0 = inset(), x1 = W - gut, pitch = Math.max(2, (x1 - x0) / days.length), shown = days.slice(-Math.floor((x1 - x0) / pitch)), n = shown.length, bw = pitch >= 5 ? 3 : pitch >= 2.8 ? 2 : 1;
    const x = (i) => Math.round(x1 - (n - i) * pitch), nets = days.map((d) => d.net), hi = Math.max(0, ...nets), lo = Math.min(0, ...nets), foot = 22;
    const closes = shown.map((d) => d.close), two = !both && nums(closes).length > 2 && H > 120, cut = two ? Math.round((H - foot) * 0.5) : 0, top = two ? cut + 8 : 6, bottom = H - foot;
    const Y = (v) => top + (hi - v) / ((hi - lo) || 1) * (bottom - top), zero = Math.round(Y(0)) + 0.5;
    const svg = svgIn(el, W, H, "Net tide of the last " + days.length + " sessions. " + F.day(cur.d) + " " + usdS(cur.net) + ", highest " + usdS(hi) + ", lowest " + usdS(lo) + ".");
    let month = shown[0].d.slice(0, 7), used = -99;
    shown.forEach((d, i) => {
      const m = d.d.slice(0, 7);
      if (m === month) return;
      month = m;
      if (x(i) - used < 48 || x(i) > x1 - 16 || x(i) < x0 + 10) return;
      used = x(i);
      s("path", { class: "lx-hair", d: `M${x(i) + 0.5} 2V${H - 17}` }, svg);
      s("text", { class: "lx-tx-3", x: x(i), y: H - 5, "text-anchor": "middle", text: F.day(d.d).split(" ")[0] }, svg);
    });
    const peak = nets.map(Math.abs).sort((a, b) => a - b)[Math.floor(0.97 * (nets.length - 1))] || 1, bins = new Map();
    shown.forEach((d, i) => {
      if (d.run) return;
      const k = Math.min(3, Math.floor(4 * Math.min(1, Math.abs(d.net) / peak))), key = toneOf(d.net === 0 ? 1 : d.net) + k, y = Math.round(Y(d.net)) + 0.5;
      bins.set(key, (bins.get(key) || "") + `M${x(i) + bw / 2} ${zero}V${Math.abs(y - zero) < 1 ? zero + (d.net >= 0 ? -1 : 1) : y}`);
    });
    for (const [key, d] of bins) { const k = Number(key.slice(-1)), tone = key.slice(0, -1); s("path", { d, fill: "none", stroke: k === 3 ? hot(tone) : hue(tone), "stroke-width": bw, "stroke-opacity": [0.32, 0.54, 0.78, 1][k] }, svg); }
    s("path", { class: "lx-rule-l", d: `M${x0} ${zero}H${x1}` }, svg);
    if (cur.run) beam(svg, `M${x(n - 1) + bw / 2} ${zero}V${f1(Y(cur.net))}`, { tone: toneOf(cur.net), w: bw + 1, k: 1, cap: "butt" });
    let cy = () => null;
    if (two) {
      const cs = nums(closes), a = Math.min(...cs), b = Math.max(...cs);
      cy = (v) => (v === null ? null : 6 + (b - v) / ((b - a) || 1) * (cut - 12));
      const pts = shown.map((d, i) => [x(i) + bw / 2, cy(d.close)]), solid = pts.filter((p) => p[1] !== null), e = solid[solid.length - 1];
      s("path", { d: broken(solid) + `L${f1(e[0])} ${cut}L${f1(solid[0][0])} ${cut}Z`, fill: fade(svg, "white", 0.09, 0, nextId("d")) }, svg);
      beam(svg, broken(pts), { tone: "white", w: 1.4, k: 0.55 });
      point(svg, e[0], e[1], { tone: "white", r: 2.2, k: 0.9 });
      const g = s("text", { class: "lx-tx-1", x: x1 + 10, y: f1(clamp(e[1] + 4, 12, cut)) }, svg);
      s("tspan", { class: "lx-tx-3", text: indexName() + " " }, g);
      s("tspan", { class: "lx-tx-2", text: level(cs[cs.length - 1]) }, g);
    }
    const rug = new Map(), rx = x1 + 10, rw = 16;
    for (const v of nets) { const y = Math.round(Y(v)); rug.set(y, (rug.get(y) || 0) + 1); }
    const by = ["", "", "", ""];
    for (const [y, c] of rug) by[Math.min(4, c) - 1] += `M${rx} ${y + 0.5}h${rw}`;
    by.forEach((d, i) => { if (d) s("path", { class: "lx-rug", "data-n": i + 1, d }, svg); });
    const at = Y(cur.net), tag = [{ y: at, k: cur.run ? "now" : "last", tone: toneOf(cur.net) }];
    beam(svg, `M${rx - 3} ${f1(at)}h${rw + 6}`, { tone: toneOf(cur.net), w: 2, k: 1, cap: "butt" });
    if (Math.abs(Y(hi) - at) > 14) tag.push({ y: Y(hi) + 3, k: usdS(hi) });
    if (Math.abs(Y(lo) - at) > 14) tag.push({ y: Y(lo) - 3, k: usdS(lo) });
    for (const g of tag) s("text", { class: g.tone ? "lx-tx-1" : "lx-tx-3", x: rx + rw + 7, y: f1(clamp(g.y + 4, 10, H - 6)), text: g.k }, svg);
    const xs = shown.map((_, i) => x(i) + bw / 2);
    scrub(el, {
      n, keys: shown.map((d) => d.d), near: nearest(xs), read: (nodes, spoken) => reading("hmHero", nodes, spoken),
      at: (i) => ({ x: xs[i], top: 2, bottom: H - 17, dots: [{ y: cy(shown[i].close), tone: "white" }],
        nodes: [h("time", null, dated(shown[i].d)), says("net", usdS(shown[i].net), toneOf(shown[i].net)), shown[i].close === null ? null : says(indexName(), level(shown[i].close))].filter(Boolean) }),
    });
  }

  function dial(id, key) {
    const b = $(id);
    let d = b.querySelector(":scope > .hm-kpi-i"), x = b.querySelector(":scope > .hm-kpi-x");
    if (!d) { d = h("span", { class: "lx-plot hm-kpi-i", "data-kpi-i": key }); x = h("span", { class: "hm-kpi-x" }); b.append(d, x); }
    return { d, x };
  }
  const words = (x, wide, main, slim) => {
    const on = x.parentNode.querySelector(".hm-kpi-s");
    x.replaceChildren(h("span", { class: "is-wide" }, main && wide ? wide : ""), h("span", { class: "is-main" }, main || wide || ""), h("span", { class: "is-slim" }, slim || main || wide || ""), h("span", { class: "hx-day" }, on ? on.textContent.trim() : ""));
  };

  function halves(el, W, H, sold, bought) {
    const svg = svgIn(el, W, H, sold + " names net sold, " + bought + " net bought"), all = sold + bought;
    if (!all) return;
    const x = Math.round(W * sold / all), y = Math.round(H * 0.45);
    s("rect", { x: 0, y, width: Math.max(0, x - 1), height: H - y, fill: hue("down"), "fill-opacity": 0.42 }, svg);
    s("rect", { x: x + 1, y, width: Math.max(0, W - x - 1), height: H - y, fill: hue("up"), "fill-opacity": 0.42 }, svg);
    beam(svg, `M${x} 0V${H}`, { tone: "white", w: 1.6, k: 0.6, cap: "butt" });
  }

  function kpis(o) {
    if (!$("hmKpiBias")) return;
    for (const id of ["hmKpiBias", "hmKpiBreadth", "hmKpiPc"]) {
      const why = $(id).dataset.empty, x = why && dial(id, id).x;
      if (x) { $(id).querySelector(".hm-kpi-v").textContent = DASH; dial(id, id).d.replaceChildren(); x.replaceChildren(h("span", { class: "is-why" }, (NONE[why] || NONE.unavailable).replace(/^is /, ""))); }
    }
    const tilts = nums(o.tilt), bias = dial("hmKpiBias", "bias"), br = dial("hmKpiBreadth", "breadth"), pc = dial("hmKpiPc", "pc"), big = roomy(), tall = big ? 34 : 16, rugTall = big ? 24 : 10;
    if (o.bias !== null) {
      const m = median(tilts);
      rule(bias.d, { lo: -0.5, hi: 0.5, v: o.bias, tone: toneOf(o.bias), k: 0.9, tall, rug: tilts.length ? tilts : null, rugTall, refs: tilts.length ? [] : [{ v: 0, tall: 8 }], label: "Flow bias " + pct(o.bias, 1) + " among the tilt of " + tilts.length + " names" });
      words(bias.x, tilts.length ? F.int(tilts.length) + " names" : "", m === null ? "" : "median " + pct(m, 0));
      if (Math.abs(o.bias) >= 0.0995) $("hmKpiBias").querySelector(".hm-kpi-v").replaceChildren(h("span", { class: "hm-v-full" }, pct(o.bias, 1)), h("span", { class: "hm-v-short", "aria-hidden": "true" }, pct(o.bias, 0)));
    }
    if (o.bull !== null && o.bear !== null) {
      if (tilts.length) spectrum(br.d, tilts, { label: "Every screened name by net over gross premium, most sold first" }); else stage(br.d, (el, W, H) => halves(el, W, H, o.bear, o.bull));
      words(br.x, o.flat ? F.int(o.flat) + " level" : "", o.bull + o.bear > 0 ? F.pct(o.bull / (o.bull + o.bear), 0) + " bought" : "", o.bull + "/" + o.bear);
    }
    if (o.pc && isNum(o.pc.now) !== null) {
      const { now, mean, sd, z, run } = o.pc, seen = nums(run).concat(nums([now, mean]));
      const lo = Math.min(...seen, mean !== null && sd !== null ? mean - 2 * sd : Infinity), hi = Math.max(...seen, mean !== null && sd !== null ? mean + 2 * sd : -Infinity), pad = (hi - lo || 0.2) * 0.04;
      rule(pc.d, { lo: lo - pad, hi: hi + pad, v: now, tone: "white", k: 0.9, tall, band: mean !== null && sd !== null ? [mean - sd, mean + sd] : null, rug: nums(run).length ? nums(run) : null, rugTall, refs: mean === null ? [] : [{ v: mean, tall: big ? 14 : 7 }], label: "Put to call volume " + F.px(now) + (mean === null ? "" : " against a year's mean of " + F.px(mean)) });
      words(pc.x, "", z === null ? "" : F.signed(z, 1) + " sd of its year", z === null ? "" : F.signed(z, 1) + " sd");
    }
  }

  const colsFor = (W, coarse, spec) => (coarse ? spec.touch : W >= 640 ? spec.wide : W >= 510 && spec.mid ? spec.mid : W < 420 && spec.slim ? spec.slim : spec.fine);
  const quiet = (n, r) => attr(n, "data-old", r.old ? "1" : null);
  const priced = (get, o) => { const c = cell.price(get, o), f = c.f; c.f = (n, r, x) => { f(n, r, x); quiet(n, r); }; return c; };
  const dayed = (get, o) => { const c = cell.day(get, o), f = c.f; c.f = (n, r, x) => { f(n, r, x); quiet(n, r); }; return c; };
  const monied = (get, o) => { const c = cell.money(get, o), f = c.f; c.f = (n, r, x) => { f(n, r, x); quiet(n, r); }; return c; };
  const both = (n, r) => { if (!n.firstChild) n.append(h("span"), h("small")); put(n.firstChild, r.px === null ? null : F.px(r.px)); put(n.lastChild, r.chg === null ? null : pct(r.chg), toneOf(r.chg)); quiet(n, r); };
  const stacked = { k: "pc", t: "Last", min: 58, w: "58px", f: both };
  const inDay = (r) => ({ v: r.chg, im: r.day1 });
  const named = (o) => { const c = cell.name(o), f = c.f; return { ...c, t: "", own: o, f: (n, r, x) => { f(n, r, x); if (!r.band) called(n.querySelector(".lx-go"), r.t); } }; };
  const ranks = (o = {}) => ({ k: "i", t: "", min: 12, w: "12px", f: (n, r, c) => put(n, c.i < 0 ? null : String(r.r || c.i + 1)), ...o });

  const SIDE = {
    fine: [ranks(), named({ size: 18, firm: false, min: 64 }), cell.spark((r) => ({ packed: r.spark, tone: r.end }), { t: "", said: "Daily close, 42 sessions", min: 44, w: "minmax(44px, 1.4fr)", p: 3 }), priced((r) => r.px, { min: 52, w: "52px" }), dayed((r) => r.chg, { min: 50, w: "50px" }), monied((r) => r.net, { t: "Net prem", min: 56, w: "56px", p: 1 }), cell.score((r) => r.s, { min: 30, w: "30px" })],
    mid: [ranks(), named({ size: 18, min: 150, fr: 1.2 }), cell.spark((r) => ({ packed: r.spark, tone: r.end }), { t: "42 sessions", min: 84, w: "minmax(84px, 1fr)", p: 3 }), priced((r) => r.px, { min: 52, w: "52px" }), dayed((r) => r.chg, { min: 50, w: "50px" }), monied((r) => r.net, { t: "Net prem", min: 56, w: "56px", p: 1 }), cell.score((r) => r.s, { min: 30, w: "30px" })],
    wide: [ranks({ w: "18px" }), named({ size: 20, min: 150, fr: 1.5 }), cell.spark((r) => ({ packed: r.spark, tone: r.end }), { t: "42 sessions", min: 84, w: "minmax(84px, 1fr)", p: 3 }), priced((r) => r.px, { min: 60, w: "60px" }), dayed((r) => r.chg, { min: 56, w: "56px" }), cell.implied(inDay, { min: 76, w: "76px", p: 2 }), monied((r) => r.net, { min: 76, w: "76px", p: 1 }), cell.text((r) => (r.ivr === null ? null : F.pct(r.ivr, 0)), { k: "iv", t: "IV rank", min: 46, w: "46px", p: 4, by: (r) => r.ivr }), cell.score((r) => r.s, { min: 40, w: "40px" })],
    touch: [named({ size: 26, min: 126, fr: 1.2 }), cell.spark((r) => ({ packed: r.spark, tone: r.end }), { t: "42 sessions", min: 66, w: "minmax(66px, 1fr)", p: 3 }), stacked, cell.score((r) => r.s, { min: 32, w: "32px" })],
  };
  const LEAD = {
    slim: [named({ size: 18, firm: false, min: 64 }), cell.spark((r) => ({ values: r.path, ref: r.ref, tone: toneOf(r.chg) }), { t: "", said: "Today's path against the previous close", min: 44, w: "minmax(44px, 1.4fr)", p: 2 }), priced((r) => r.px, { min: 52, w: "52px" }), dayed((r) => r.chg, { min: 50, w: "50px" }), monied((r) => r.net, { t: "Net prem", min: 58, w: "58px", p: 1 })],
    fine: [named({ size: 18, firm: false, min: 76 }), cell.spark((r) => ({ values: r.path, ref: r.ref, tone: toneOf(r.chg) }), { t: "", said: "Today's path against the previous close", min: 56, w: "minmax(56px, 1.1fr)", p: 3 }), priced((r) => r.px, { min: 52, w: "52px" }), dayed((r) => r.chg, { min: 50, w: "50px" }), cell.implied(inDay, { t: "Implied day", min: 66, w: "66px", p: 2 }), monied((r) => r.net, { t: "Net prem", min: 58, w: "58px", p: 1 }), cell.text((r) => (r.iv === null ? null : F.pct(r.iv, 1)), { k: "iv", t: "IV", min: 40, w: "40px", p: 4, by: (r) => r.iv })],
    wide: [named({ size: 20, min: 168, fr: 1.4 }), cell.spark((r) => ({ values: r.path, ref: r.ref, tone: toneOf(r.chg) }), { t: "Today", min: 96, w: "minmax(96px, 1.2fr)", p: 3 }), priced((r) => r.px, { min: 60, w: "60px" }), dayed((r) => r.chg, { min: 56, w: "56px" }), cell.implied(inDay, { min: 88, w: "88px", p: 2 }), monied((r) => r.net, { min: 76, w: "76px", p: 1 }), cell.text((r) => (r.iv === null ? null : F.pct(r.iv, 1)), { k: "iv", t: "IV 30d", min: 48, w: "48px", p: 4, by: (r) => r.iv }), cell.text((r) => (r.rank === null ? null : F.pct(r.rank, 0)), { k: "ir", t: "IV rank", min: 46, w: "46px", p: 5, by: (r) => r.rank })],
    touch: [named({ size: 26, min: 122, fr: 1.8 }), cell.spark((r) => ({ values: r.path, ref: r.ref, tone: toneOf(r.chg) }), { t: "Today", min: 60, w: "minmax(60px, 1fr)", p: 3 }), stacked, monied((r) => r.net, { t: "Net prem", min: 60, w: "60px" })],
  };
  const tables = {}, made = {}, LONG = {}, pen = document.createElement("canvas").getContext("2d");
  const widest = (rows) => { pen.font = "500 13px " + getComputedStyle(document.body).fontFamily; return Math.ceil(Math.max(20, ...rows.map((r) => (r.band ? 0 : pen.measureText(r.t).width)))); };
  const widen = (cols, px) => cols.map((c) => { const need = c.own ? (c.own.mark === false ? 0 : c.own.size + 8) + px : 0; return need > c.min ? { ...c, min: need, w: `minmax(${need}px, ${c.own.fr || 1}fr)` } : c; });
  function fill(id, o, rows) {
    const t = tableIn(id, o);
    LONG[id] = widest(rows);
    t.set(rows);
  }
  const plain = (r) => r.t + ", last " + F.px(r.px) + ", " + pct(r.chg) + " on the day, net premium " + usd(r.net);
  function tableIn(id, o) {
    if (tables[id]) return tables[id];
    const host = $(id + "B");
    host.replaceChildren();
    made[id] = o;
    const t = tables[id] = T.table(host, o), room = () => {
      const lo = parseFloat(getComputedStyle(host).getPropertyValue("--hx-row")) || 24, H = host.clientHeight - t.root.firstChild.offsetHeight, n = Math.max(1, Math.floor((H + 1) / lo));
      t.root.style.setProperty("--lx-row", f1(o.scroll ? lo : clamp(H / n, lo, lo + (lo >= 40 ? 14 : 3))) + "px");
    };
    const own = o.fit, cols = o.cols, head = $(id).querySelector(".ui-mod-h");
    let held = "";
    o.cols = (W, coarse) => widen(cols(W, coarse), LONG[id] || 0);
    o.fit = (n, all) => {
      if (own) own(n, all);
      const th = t.root.firstChild.firstChild, key = t.root.clientWidth + "|" + th.childNodes.length + "|" + o.scroll;
      if (key === held) return;
      held = key;
      const first = [...th.children].find((c) => c.textContent.trim()), box = document.createRange();
      if (first) box.selectNodeContents(first);
      head.style.paddingRight = first && !o.scroll ? Math.ceil(head.getBoundingClientRect().right - box.getBoundingClientRect().left + 20) + "px" : "";
    };
    room();
    new ResizeObserver(() => { room(); t.ask(); }).observe(host);
    return t;
  }
  function rankOf(t) {
    const st = K.FOCUS.strips, at = st && st.rows && Array.isArray(st.fields) ? st.fields.indexOf("ivRank") : -1, v = at < 0 || !st.rows[t] ? null : isNum(st.rows[t][at]);
    return v === null ? null : v / 100;
  }
  const day1 = (v) => (v && v.iv30p !== null && v.iv30p > 0 ? v.iv30p / Math.sqrt(252) : null);

  function boards() {
    for (const [id, p, side, word] of [["hmBull", K.R.lng, "long", "Bullish"], ["hmBear", K.R.sht, "short", "Bearish"]]) {
      const host = $(id + "B"), why = missing(p);
      if (!host || !asked(side === "long" ? "lng" : "sht")) continue;
      define(id, () => { const q = side === "long" ? K.R.lng : K.R.sht; return { title: word, lead: "Names past the dead band on the " + word.toLowerCase() + " board, in the board's rank order.",
        facts: [["Cleared", String(K.poolCount(q) ?? DASH)], ["Scored", isNum(q && q.scored) === null ? null : String(q.scored)], ["Session", q && q.sessionDate ? F.day(q.sessionDate) : DASH], ["Line", "Daily close, 42 sessions"]],
        notes: ["Last, Day and Net premium are read live where the name is on the live roster; a grey figure is the board's own session.", "Scores rank attention from \u2212100 to +100. They are not a forecast."] }; });
      if (why) { delete tables[id]; meta(id); none(host, why, "The " + word.toLowerCase() + " board"); continue; }
      const ranked = K.ranked(p.rows).filter((r) => r && r.t);
      if (!ranked.length) { delete tables[id]; meta(id, "0"); none(host, "empty", "The " + word.toLowerCase() + " board"); continue; }
      const past = Boolean(K.stampFor(p.sessionDate)), rows = ranked.slice(0, 24).map((r) => {
        const v = K.focusRows([String(r.t)])[0], live = Boolean(v && v.src === "live"), path = nums(unpack(r.spark));
        return { t: String(r.t), r: isNum(r.r), s: isNum(r.s), spark: r.spark, end: path.length > 1 ? toneOf(path[path.length - 1] - path[0]) : "white", old: past && !live, px: live && v.px !== null ? v.px : isNum(r.px), chg: live && v.chg !== null ? v.chg : isNum(r.chg), net: live && v.net !== null ? v.net : isNum(r.netPrem), day1: day1(v), ivr: (live ? rankOf(String(r.t)) : null) ?? isNum(r.ivr) };
      });
      fill(id, { label: word + " candidates, ranked", cols: (W, coarse) => colsFor(W, coarse, SIDE), key: (r) => r.t, href: (r) => nameHref(r.t), said: (r) => plain(r) + ", score " + fmtSigned(r.s) }, rows);
      meta(id, counted(K.poolCount(p) ?? ranked.length, "name", "names"), day(p.sessionDate));
    }
  }

  const GROUPS = [["mag7", "Mag 7"], ["ndx10", "NDX 10"]];
  const LD = { src: null };
  function leaders() {
    const host = $("hmLeadersB");
    if (!host || !asked("focus")) return;
    const f = K.ans(K.FOCUS.focus), have = GROUPS.map(([id, label]) => [label, list((list(f && f.groups).find((g) => g && g.id === id) || {}).tickers)]).filter(([, tickers]) => tickers.length);
    if (!have.length) { delete tables.hmLeaders; none(host, missing(K.FOCUS.focus) || "unavailable", "The leaders list"); return; }
    const open = inSheet("hmLeaders"), slim = phone() && !open, seen = new Set();
    define("hmLeaders", () => ({ title: "Leaders", lead: "The Magnificent Seven, then the rest of the ten largest in the Nasdaq-100.", facts: [["Implied day", "30-day IV over the root of 252"], ["Net prem", "net call less net put premium"]] }));
    const rows = have.flatMap(([label, tickers]) => {
      const own = K.focusRows(tickers).filter((v) => v.src && !seen.has(v.t)).map((v) => { seen.add(v.t); return v; });
      if (!LD.src || seen.size === own.length) LD.src = own[0] || null;
      return (open && own.length ? [{ band: label, t: "band:" + label }] : []).concat(own.map((v) => ({ t: v.t, old: v.src !== "live" && Boolean(K.stampFor(v.day)), px: v.px, chg: v.chg, net: v.net, iv: v.iv30, rank: rankOf(v.t), path: v.spark, ref: v.intraday ? v.prev : null, day1: day1(v) })));
    });
    sheets("hmLeaders", () => { delete tables.hmLeaders; leaders(); });
    if (slim) { delete tables.hmLeaders; leadBand(host, rows.slice(0, 7)); meta("hmLeaders", have[0][0], LD.src ? day(LD.src.day) : null, late(LD.src && LD.src.s)); return; }
    fill("hmLeaders", { label: "Leaders", scroll: open, cols: (W, coarse) => colsFor(W, coarse, LEAD), key: (r) => r.t, href: (r) => (r.band ? null : nameHref(r.t)), said: plain, fit: (n, all) => meta("hmLeaders", open ? null : n < all ? n + " of " + all : String(all), LD.src ? day(LD.src.day) : null, late(LD.src && LD.src.s)) }, rows);
  }

  function leadBand(host, rows) {
    if (host.children.length !== rows.length || !host.querySelector(".hx-lb")) host.replaceChildren(...rows.map((r) => h("a", { class: "hx-lb", href: nameHref(r.t) }, h("b", null, r.t), h("span", { class: "hx-lb-p lx-plot" }), h("span", { class: "hx-lb-c" }))));
    rows.forEach((r, i) => {
      const a = host.children[i], [t, p, c] = a.children;
      put(t, r.t);
      attr(a, "href", nameHref(r.t));
      attr(a, "aria-label", plain(r));
      spark(p, r.path, { tone: "white", w: 1.05, k: 0.25, ref: r.ref, endTone: toneOf(r.chg), r: 1.6, right: 4, top: 3, bottom: 3 });
      put(c, r.chg === null ? null : pct(r.chg), toneOf(r.chg));
    });
  }

  function metals() {
    const host = $("hmMetalsB");
    if (!host || !asked("focus")) return;
    const f = K.ans(K.FOCUS.focus), groups = list(f && f.groups).filter((g) => g && g.kind === "metal" && list(g.tickers).length);
    if (!groups.length) { none(host, missing(K.FOCUS.focus) || "unavailable", "The metals list"); return; }
    define("hmMetals", () => ({ title: "Metals", lead: "The fund that leads each metal, read live during the session.", facts: groups.map((g) => [g.label, g.tickers.join(", ")]) }));
    const rows = groups.map((g) => { const t = g.tickers.includes(g.lead) ? g.lead : g.tickers[0]; return { g, v: K.focusRows([t])[0] }; });
    if (host.children.length !== rows.length || !host.querySelector(".hx-mt")) host.replaceChildren(...rows.map(({ g, v }) => h("a", { class: "hx-mt", href: nameHref(v.t), "data-t": v.t }, h("b", null, g.label || v.t), h("small", null, v.t), h("span", { class: "hx-mt-p lx-plot" }), h("span", { class: "hx-mt-v" }), h("span", { class: "hx-mt-c" }), h("span", { class: "hx-mt-x" }))));
    const flat = !phone() && (host.clientHeight - 4) / rows.length < 32 && host.clientWidth >= 170;
    attr(host, "data-flat", flat ? (host.clientWidth < 226 ? "bare" : "path") : !phone() && host.clientWidth < 140 ? "tight" : null);
    if (!host.hxRo) { host.hxRo = new ResizeObserver(() => { if (host.querySelector(".hx-mt")) metals(); }); host.hxRo.observe(host); }
    rows.forEach(({ g, v }, i) => {
      const a = host.children[i], [, , p, px, c, x] = a.children;
      spark(p, v.spark, { tone: "white", w: 1.15, k: 0.3, ref: v.intraday ? v.prev : null, endTone: toneOf(v.chg), r: 1.8, right: 5, top: 4, bottom: 4 });
      put(px, v.px === null ? null : F.px(v.px));
      put(c, v.chg === null ? null : pct(v.chg), toneOf(v.chg));
      x.replaceChildren(...[v.net === null ? null : says("net", F.money(v.net, true)), v.iv30 === null ? null : says("IV", F.pct(v.iv30, 1))].filter(Boolean));
      attr(a, "aria-label", (g.label || v.t) + ", " + v.t + " " + F.px(v.px) + ", " + pct(v.chg) + " on the day, net premium " + usd(v.net));
    });
    const lead1 = rows.find((r) => r.v.src);
    meta("hmMetals", lead1 ? day(lead1.v.day) : null, late(lead1 && lead1.v.s));
  }

  const SHORT = { "Consumer Cyclical": "Cyclical", "Consumer Discretionary": "Cyclical", "Consumer Defensive": "Staples", "Consumer Staples": "Staples", "Communication Services": "Comms", Communication: "Comms", "Financial Services": "Financials", Financials: "Financials", "Basic Materials": "Materials", "Real Estate": "Real estate", Healthcare: "Health", "Health Care": "Health", "Information Technology": "Technology" };
  const SECT = [["Today", "$M"], ["Ratio", ""], ["Contracts", "thousands"]];
  const SE = { by: null, own: false, seg: null };
  function sectors() {
    const host = $("hmLeanB");
    if (!host) return;
    const b = K.ans(K.S.liveBreadth), live = b && b.sectors && b.sectors.rows && typeof b.sectors.rows === "object" ? b.sectors.rows : null, p = K.ans(K.R.lean), night = list(p && p.sectors);
    if (!SE.seg) $("hmLeanS").append(SE.seg = UI.segmented("Sector measure", SECT.map(([label]) => ({ label })), (i) => { SE.own = true; SE.by = i; sectors(); }, live ? 0 : 1));
    if (SE.by === null || (!SE.own && !live !== (SE.by === 1))) { SE.by = live ? 0 : 1; SE.seg.pick(SE.by); }
    $("hmLeanS").hidden = !live && !night.length;
    define("hmLean", () => ({ title: "Sectors", lead: "Net call less net put premium, by sector.",
      facts: [["Today", "whole sectors, in millions of dollars, from the open to the last read"], ["Per cent", "the sector fund's own move on the day"], ["Ratio", "bullish less bearish over both, on the sector's fund"], ["Contracts", "calls less puts on the fund, in thousands"]] }));
    const mk = K.ans(K.S.liveMkt), funds = new Map(b && mk && mk.session === b.session ? list(mk.sectors && mk.sectors.rows).filter(Boolean).map((r) => [r.etf, isNum(r.chg)]) : []);
    const rows = (SE.by === 0 ? Object.entries(live || {}).map(([k, r]) => ({ name: SHORT[k] || k, full: k, etf: r && r.etf, day: funds.get(r && r.etf) ?? null, v: r && r.status === "ok" ? lastOf(list(r.net)) : null, run: r && r.status === "ok" ? list(r.net).map(isNum) : null }))
      : night.map((r) => ({ name: SHORT[r.sector] || r.sector, full: r.sector, etf: r.etf, v: SE.by === 2 ? (isNum(r.callVolume) === null || isNum(r.putVolume) === null ? null : r.callVolume - r.putVolume) : isNum(r.leanRatio) })))
      .sort((x, y) => (y.v ?? -Infinity) - (x.v ?? -Infinity));
    if (!rows.some((r) => r.v !== null)) { none(host, SE.by === 0 ? missing(K.S.liveBreadth) || "unavailable" : missing(K.R.lean) || "unavailable", SE.by === 0 ? "The live sector read" : "The sector read"); meta("hmLean"); return; }
    const say = SE.by === 0 ? (v, tight) => F.signed(v / 1e6, tight || Math.abs(v) >= 9.95e7 ? 0 : 1) : SE.by === 2 ? (v) => F.signed(v / 1e3) : (v, tight) => pct(v, tight || Math.abs(v) >= 0.0995 ? 0 : 1);
    const long = SE.by === 0 ? usdS : SE.by === 2 ? (v) => F.int(v, true) + " contracts" : (v) => pct(v, 1);
    if (host.querySelector(".hx-none")) host.replaceChildren();
    stage(host, (el, W, H) => ((H - 8) / rows.length >= (phone() ? 15 : (W - 28) / rows.length < 26 ? 12.4 : Infinity) ? ladder : waterline)(el, W, H, rows, say, long, SE.by === 0 ? usdS : null));
    meta("hmLean", phone() && SE.by === 0 ? null : SECT[SE.by][1] || null, SE.by === 0 ? day(b.session) : day(p && p.sessionDate), SE.by === 0 ? late(b) : null);
  }

  const sectorSaid = (rows, long) => "By sector, highest first. " + rows.filter((r) => r.v !== null).map((r) => r.full + " " + long(r.v)).join(", ") + ".";
  const sectorTitle = (r, long) => r.full + (r.etf ? " (" + r.etf + ")" : "") + (r.v === null ? ": not read" : ": " + long(r.v)) + (known(r.day) ? ", fund " + pct(r.day) + " on the day" : "");
  function fund(g, v, dp, at) {
    const text = v === null ? DASH : Math.abs(v) < 0.5 * 10 ** -(dp + 2) ? "flat" : pct(v, dp);
    s("text", { class: "lx-tx-" + (v === null ? "3" : text === "flat" ? "2" : toneOf(v)), "data-fund": "1", ...at, text }, g);
  }
  function glow(svg, tone, k, x, y) {
    const id = nextId("s"), defs = svg.querySelector("defs") || s("defs", null, svg), lg = s("linearGradient", { id, x1: x < 0 ? 1 : 0, x2: x > 0 ? 1 : 0, y1: y < 0 ? 1 : 0, y2: y > 0 ? 1 : 0 }, defs);
    s("stop", { offset: 0, "stop-color": hue(tone), "stop-opacity": 0.02 }, lg);
    s("stop", { offset: 1, "stop-color": hue(tone), "stop-opacity": f3(0.14 + 0.34 * k) }, lg);
    return `url(#${id})`;
  }
  function ladder(el, W, H, rows, say, long, unit) {
    const have = rows.filter((r) => r.v !== null), svg = svgIn(el, W, H, sectorSaid(rows, long)), hi = Math.max(0, ...have.map((r) => r.v)), lo = Math.min(0, ...have.map((r) => r.v)), top = Math.max(hi, -lo) || 1;
    const funds = W >= 320 && rows.some((r) => known(r.day)), x0 = funds ? 138 : 84, x1 = W - 66, zero = Math.round(x0 - lo / ((hi - lo) || 1) * (x1 - x0)) + 0.5, per = (x1 - x0) / ((hi - lo) || 1), pitch = (H - 8) / rows.length;
    s("path", { class: "lx-rule-l", d: `M${zero} 0V${f1(H - 8)}` }, svg);
    rows.forEach((r, i) => {
      const cy = pitch * (i + 0.5), g = s("g", null, svg), tone = toneOf(r.v), k = Math.abs(r.v) / top;
      s("title", { text: sectorTitle(r, long) }, g);
      s("rect", { x: 0, y: f1(cy - pitch / 2), width: W, height: f1(pitch), fill: "transparent" }, g);
      s("text", { class: "lx-tx-2", x: inset(), y: f1(cy + 4), text: r.name }, g);
      s("text", { class: "lx-tx-" + (r.v === null ? "3" : tone === "flat" ? "2" : tone), x: W - inset(), y: f1(cy + 4), "text-anchor": "end", text: r.v === null ? DASH : unit ? unit(r.v) : say(r.v) }, g);
      if (funds) fund(g, r.day ?? null, 2, { x: x0 - 10, y: f1(cy + 4), "text-anchor": "end" });
      if (r.v === null) return;
      const at = zero + r.v * per, tall = Math.min(8, pitch - 5);
      if (Math.abs(at - zero) > 1.5) s("rect", { x: f1(Math.min(at, zero)), y: f1(cy - tall / 2), width: f1(Math.abs(at - zero)), height: f1(tall), fill: glow(svg, tone, k, r.v, 0) }, g);
      beam(g, `M${f1(at)} ${f1(cy - tall / 2)}V${f1(cy + tall / 2)}`, { tone, w: 1.6, k: 0.25 + 0.75 * k, cap: "butt" });
    });
  }

  function course(g, svg, run, o) {
    const pts = run.map((v, i) => [o.x + o.w * i / (run.length - 1), v === null ? null : o.zero - v * o.per]), solid = pts.filter((p) => p[1] !== null), end = solid[solid.length - 1], reach = solid.map((p) => p[1]);
    s("path", { d: `M${f1(solid[0][0])} ${o.zero}` + solid.map((p) => "L" + f1(p[0]) + " " + f1(p[1])).join("") + `L${f1(end[0])} ${o.zero}Z`, fill: glow(svg, o.tone, 0.45 + 0.9 * o.k, 0, o.up ? -1 : 1) }, g);
    beam(g, broken(pts), { tone: o.tone, w: 1.3, k: 0.1 + 0.6 * o.k, cap: "round" });
    point(g, end[0], end[1], { tone: o.tone, r: 1.7, k: 0.3 + 0.7 * o.k });
    s("text", { class: "lx-tx-" + (o.tone === "flat" ? "2" : o.tone), x: f1(o.cx), y: f1(Math.min(o.zero, ...reach) - 6), "text-anchor": "middle", text: o.say }, g);
  }

  function waterline(el, W, H, rows, say, long) {
    const have = rows.filter((r) => r.v !== null), svg = svgIn(el, W, H, sectorSaid(rows, long));
    const n = rows.length, x0 = inset(), pitch = (W - 2 * x0) / n, wide = pitch >= 60, tight = pitch < 29, run = (r) => (r.run && nums(r.run).length > 3 ? r.run : null), live = have.some(run), funds = pitch >= 35 && rows.some((r) => known(r.day)), foot = funds ? 33 : 20, bw = live ? Math.min(46, pitch * 0.68) : Math.min(wide ? 38 : 24, pitch * 0.64);
    const seen = have.flatMap((r) => (run(r) ? nums(r.run) : [r.v])), hi = Math.max(0, ...seen), lo = Math.min(0, ...seen), top = Math.max(hi, -lo) || 1;
    const y0 = hi > 0 || live ? 17 : 4, y1 = H - foot - (lo < 0 && !live ? 15 : 4), zero = Math.round(y0 + hi / ((hi - lo) || 1) * (y1 - y0)) + 0.5, per = (y1 - y0) / ((hi - lo) || 1);
    s("path", { class: "lx-rule-l", d: `M${x0} ${zero}H${W - x0}` }, svg);
    rows.forEach((r, i) => {
      const cx = x0 + pitch * (i + 0.5), g = s("g", null, svg);
      s("title", { text: sectorTitle(r, long) }, g);
      s("rect", { x: f1(cx - pitch / 2), y: 0, width: f1(pitch), height: H, fill: "transparent" }, g);
      s("text", { class: "lx-tx-3", x: f1(cx), y: H - foot + 14, "text-anchor": "middle", text: wide ? r.name : r.etf || r.name.slice(0, 4) }, g);
      if (funds) fund(g, r.day ?? null, pitch < 46 ? 1 : 2, { x: f1(cx), y: H - 6, "text-anchor": "middle" });
      if (r.v === null) { s("text", { class: "lx-tx-3", x: f1(cx), y: f1(zero - 6), "text-anchor": "middle", text: DASH }, g); return; }
      const tone = toneOf(r.v), y = zero - r.v * per, k = Math.abs(r.v) / top, up = r.v >= 0;
      if (live) { course(g, svg, run(r) || [r.v, r.v], { x: cx - bw / 2, w: bw, zero, per, tone, k, up, say: say(r.v, tight), cx }); return; }
      if (Math.abs(y - zero) > 1.5) s("rect", { x: f1(cx - bw / 2), y: f1(Math.min(y, zero)), width: f1(bw), height: f1(Math.abs(y - zero)), fill: glow(svg, tone, k, 0, -r.v) }, g);
      beam(g, `M${f1(cx - bw / 2)} ${f1(y)}H${f1(cx + bw / 2)}`, { tone, w: 1.6, k: 0.25 + 0.75 * k, cap: "butt" });
      s("text", { class: "lx-tx-" + (tone === "flat" ? "2" : tone), x: f1(cx), y: f1(up ? y - 5 : y + 13), "text-anchor": "middle", text: say(r.v, tight) }, g);
    });
  }

  const TENORS = [["v1", 1], ["v5", 5], ["v7", 7], ["v14", 14], ["v30", 30], ["v60", 60], ["v90", 90], ["v180", 180], ["v365", 365]];
  function vol(liveBody, nightBody) {
    const host = $("hmVolB"), live = K.ans(liveBody), night = K.ans(nightBody);
    if (!host) return;
    const idx = live && live.index && typeof live.index === "object" ? live.index : null, nightly = night && night.volCurve && night.volCurve.byIndex ? night.volCurve.byIndex : null;
    const read = (t) => {
      const a = idx && idx[t] && idx[t].status === "ok" ? TENORS.map(([k, d]) => [d, isNum(idx[t][k])]) : null, b = nightly && nightly[t] && nightly[t].status === "ok" ? list(nightly[t].tenors).map((d, i) => [d, isNum(nightly[t].iv[i])]) : null;
      return (a || b || []).filter((p) => p[1] !== null);
    };
    const rows = [["SPY", "white", 0.9], ["QQQ", "ice", 0.3], ["IWM", "flat", 0]].map(([t, tone, k]) => ({ t, tone, k, p: read(t) })).filter((r) => r.p.length > 2);
    if (!rows.length) { none(host, live || night ? "unavailable" : [liveBody, nightBody].some((p) => p && p.status === "pending") ? "pending" : "unreadable", "Index volatility"); return; }
    const top = rows[0], iv = (top.p.find((p) => p[0] === 30) || top.p[0])[1], from = idx && idx[top.t] ? idx[top.t] : nightly && nightly[top.t], rv = from ? isNum(from.rv) ?? isNum(from.rv20) : null, rank = idx && idx[top.t] ? isNum(idx[top.t].ivRank) : null;
    define("hmVol", () => ({ title: "Volatility", lead: "Implied volatility by days to expiry for the three index funds.",
      facts: rows.map((r) => [r.t, F.pct((r.p.find((p) => p[0] === 30) || r.p[0])[1], 1) + " at 30 days"]).concat([[top.t + " rank in its year", rank === null ? null : F.pct(rank / 100, 0)], [top.t + " realised, a month", rv === null ? null : F.pct(rv, 1)]]) }));
    let head = host.querySelector(".hx-vol-h"), plot = host.querySelector(".hx-vol-p");
    if (!head) { host.replaceChildren(head = h("div", { class: "hx-vol-h" }, h("b", { class: "hx-m2" }), h("span", { class: "hx-f1" })), plot = h("div", { class: "hx-vol-p lx-plot" })); }
    put(head.firstChild, F.pct(iv, 1));
    head.lastChild.replaceChildren(...[says(top.t + " 30d", ""), rv === null ? null : says("RV", F.pct(rv, 1)), rank === null ? null : says("rank", F.px(rank, 0))].filter(Boolean));
    stage(plot, (el, W, H) => {
      const svg = svgIn(el, W, H, rows.map((r) => r.t + " implied volatility " + F.pct(r.p[0][1], 1) + " at " + r.p[0][0] + " day, " + F.pct(r.p[r.p.length - 1][1], 1) + " at a year").join("; "));
      const roomyEnds = W >= 230, all = rows.flatMap((r) => r.p.map((p) => p[1])), lo = Math.min(...all), hi = Math.max(...all), x0 = inset(), x1 = W - (roomyEnds ? 78 : 42), y0 = 8, y1 = H - 24;
      const X = (d) => x0 + (Math.log(d + 2) - Math.log(3)) / (Math.log(367) - Math.log(3)) * (x1 - x0), Y = (v) => y1 - (v - lo) / ((hi - lo) || 1) * (y1 - y0);
      for (const [d, t] of [[1, "1d"], [7, "7"], [30, "30"], [90, "90"], [365, "1y"]]) {
        s("path", { class: "lx-hair", d: `M${Math.round(X(d)) + 0.5} ${y0 - 4}V${H - 18}` }, svg);
        if (d !== 90 || X(90) - X(30) >= 26) s("text", { class: "lx-tx-3", x: f1(X(d)), y: H - 6, "text-anchor": "middle", text: t }, svg);
      }
      for (const r of rows.slice().reverse()) {
        beam(svg, smooth(r.p.map((p) => [X(p[0]), Y(p[1])])), { tone: r.tone, w: r.k > 0.5 ? 1.6 : 1.1, k: r.k * 0.7, a: r.tone === "flat" ? 0.9 : null });
        const at = r.p.find((p) => p[0] === 30);
        if (at && r.k > 0.5) point(svg, X(30), Y(at[1]), { tone: "white", r: 2.2 });
      }
      for (const g of spreadOut(rows.map((r) => ({ y: Y(r.p[r.p.length - 1][1]), r })), 13, y0, y1)) {
        const x = s("text", { class: "lx-tx-1", x: x1 + 7, y: f1(g.y + 4) }, svg);
        s("tspan", { class: g.r.k > 0.5 ? "lx-tx-1" : "lx-tx-2", text: g.r.t }, x);
        if (roomyEnds) s("tspan", { class: "lx-tx-3", text: " " + F.pct(g.r.p[g.r.p.length - 1][1], 1) }, x);
      }
      const days = [...new Set(rows.flatMap((r) => r.p.map((p) => p[0])))].sort((a, b) => a - b), xs = days.map(X), on = (r, d) => { const p = r.p.find((q) => q[0] === d); return p ? p[1] : null; };
      scrub(el, { n: days.length, keys: days, near: nearest(xs), read: (nodes, spoken) => reading("hmVol", nodes, spoken),
        at: (i) => ({ x: xs[i], top: y0 - 4, bottom: H - 18, dots: rows.map((r) => ({ y: on(r, days[i]) === null ? null : Y(on(r, days[i])), tone: r.tone })), nodes: [h("time", null, days[i] === 365 ? "1y" : days[i] + "d"), ...rows.map((r) => says(r.t, F.pct(on(r, days[i]), 1)))] }) });
    });
    meta("hmVol", idx ? day(live.session) : day(night && night.sessionDate), idx ? late(live) : null);
  }

  function moved(track) {
    return list(track && track.names).filter((n) => n && n.t && n.d1 && known(n.last) && known(n.d1.v)).map((n) => ({ t: n.t, now: n.last, was: n.last - n.d1.v, x: n.d1.cross || null }));
  }
  const CH = { flips: [] };
  function changed() {
    const host = $("hmChgB"), p = K.R.track, track = K.ans(p);
    if (!host || !asked("track")) return;
    const pts = moved(track), c = track && track.change && typeof track.change === "object" ? track.change : null, cr = (c && c.crossings) || {};
    if (!pts.length) { none(host, missing(p) || "unavailable", "The score record"); meta("hmChg"); return; }
    const flips = pts.filter((q) => q.x === "flipped").sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was));
    define("hmChg", () => ({ title: "What changed", lead: "Each name's score a session before, across, and now, up.",
      facts: [["Compared", isNum(c && c.comparable) === null ? null : String(c.comparable)], ["Changed side", isNum(cr.flipped) === null ? null : String(cr.flipped)], ["Cleared the line", isNum(cr.cleared) === null ? null : String(cr.cleared)], ["Faded inside it", isNum(cr.faded) === null ? null : String(cr.faded)], ["Session", c && c.session ? F.day(c.session) : null]],
      notes: ["Names above the zero line now and left of it before have turned bullish; the other corner has turned bearish."] }));
    if (host.querySelector(".hx-none")) host.replaceChildren();
    let plot = host.querySelector(".hx-field");
    if (!plot) host.replaceChildren(plot = h("div", { class: "hx-field lx-plot" }));
    stage(plot, (el, W, H) => field(el, W, H, pts, flips));
    CH.flips = flips;
    sheets("hmChg", (open) => flipTable(host, open ? CH.flips : null));
    meta("hmChg", counted(isNum(cr.flipped) ?? flips.length, "name", "names"), day(c && c.session));
  }
  function flipTable(host, flips) {
    const old = host.querySelector(".hx-flips");
    if (old) old.remove();
    delete tables.flips;
    if (!flips) return;
    const box = h("div", { class: "hx-flips" });
    host.append(box);
    tables.flips = T.table(box, { label: "Names that changed side", scroll: true, key: (r) => r.t, href: (r) => nameHref(r.t), said: (r) => r.t + " went from " + fmtSigned(r.was) + " to " + fmtSigned(r.now),
      cols: [cell.name({ size: 20, min: 130 }), cell.score((r) => r.was, { k: "was", t: "Was", min: 40, w: "40px" }), { k: "mv", t: "Change", min: 90, w: "minmax(90px, 1fr)", f(n, r, x) { T.box(n, x.w, x.h, [x.w, x.h, r.was, r.now].join("|"), (svg) => { const X = (v) => 4 + (v + 100) / 200 * (x.w - 8), y = Math.round(x.h / 2) + 0.5, tone = toneOf(r.now); s("path", { class: "lx-rule-l", d: `M0 ${y}H${x.w}M${Math.round(X(0)) + 0.5} ${y - 4}V${y + 4}` }, svg); s("path", { d: `M${f1(X(r.was))} ${y}H${f1(X(r.now))}`, stroke: hue(tone), "stroke-width": 1.6, fill: "none" }, svg); point(svg, X(r.now), y, { tone, r: 2.2, k: 0.7 }); }); } }, cell.score((r) => r.now, { t: "Now", min: 40, w: "40px" })] });
    tables.flips.set(flips);
  }

  function field(el, W, H, pts, flips) {
    const m = 1.5, X = (v) => m + (v + 100) / 200 * (W - 2 * m), Y = (v) => H - m - (v + 100) / 200 * (H - 2 * m), zx = Math.round(X(0)) + 0.5, zy = Math.round(Y(0)) + 0.5;
    const named = flips.slice(0, W * H > 60000 ? 9 : 5), svg = svgIn(el, W, H, pts.length + " names by score, the session before across and this one up. " + flips.length + " changed side, the furthest " + named.map((p) => p.t + " " + fmtSigned(p.was) + " to " + fmtSigned(p.now)).join(", ") + ".");
    s("rect", { class: "hx-q", x: 0.5, y: 0.5, width: zx - 0.5, height: zy - 0.5 }, svg);
    s("rect", { class: "hx-q", x: zx, y: zy, width: W - zx - 0.5, height: H - zy - 0.5 }, svg);
    s("path", { class: "lx-rule-l", d: `M0 ${zy}H${W}M${zx} 0V${H}` }, svg);
    s("path", { class: "lx-ref", d: `M0 ${H}L${W} 0` }, svg);
    let calm = "";
    for (const p of pts) if (p.x !== "flipped") calm += `M${f1(X(p.was) - 0.9)} ${f1(Y(p.now))}h1.8`;
    if (calm) s("path", { class: "hx-calm", d: calm }, svg);
    for (const p of flips) {
      const g = s("g", null, svg);
      s("title", { text: p.t + " " + fmtSigned(p.was) + " to " + fmtSigned(p.now) }, g);
      point(g, X(p.was), Y(p.now), { tone: toneOf(p.now), r: named.includes(p) ? 2 : 1.3, k: named.includes(p) ? 1 : clamp(Math.abs(p.now - p.was) / 160, 0.1, 0.7) });
    }
    const spots = named.map((p) => ({ p, x: X(p.was), y: Y(p.now) }));
    const turned = [["up", flips.filter((p) => p.now > 0).length], ["down", flips.filter((p) => p.now < 0).length]].filter(([, n]) => n && zx > 60 && zy > 40).map(([tone, n]) => ({ tone, n, x: tone === "up" ? 6 : W - 6, y: tone === "up" ? 6 : H - 6 }));
    const corners = turned.map((c) => ({ x: c.tone === "up" ? 0 : W - 38, y: c.tone === "up" ? 0 : H - 20, w: 38, h: 20 }));
    const placed = { names: placeNames(spots, W, H, (q) => q.p.t.length * 7 + 3, 12, spots.map((q) => ({ x: q.x - 3, y: q.y - 3, w: 6, h: 6 })).concat(corners), flips.map((p) => ({ x: X(p.was), y: Y(p.now) }))), axis: [] };
    for (const c of turned) {
      const up = c.tone === "up", g = s("g", null, svg);
      s("path", { d: up ? `M${c.x} ${c.y + 8}h8l-4 -7z` : `M${c.x - 8} ${c.y - 8}h8l-4 7z`, fill: hue(c.tone) }, g);
      s("text", { class: "lx-tx-" + c.tone, x: up ? c.x + 12 : c.x - 12, y: up ? c.y + 9 : c.y, "text-anchor": up ? "start" : "end", text: String(c.n) }, g);
    }
    const clear = (b) => placed.names.concat(corners).every((q) => b.x + b.w <= q.x || q.x + q.w <= b.x || b.y + b.h <= q.y || q.y + q.h <= b.y);
    if (clear({ x: W - 42, y: H - 14, w: 42, h: 14 })) placed.axis.push({ x: W - 4, y: H - 5, end: true, text: "before" });
    if (clear({ x: zx, y: 0, w: 30, h: 14 })) placed.axis.push({ x: zx + 5, y: 12, text: "now" });
    for (const b of placed.names) s("text", { class: "lx-tx-1", x: f1(b.x + 1.5), y: f1(b.y + 10), text: b.p.p.t }, svg);
    for (const a of placed.axis) s("text", { class: "lx-tx-3", x: a.x, y: a.y, "text-anchor": a.end ? "end" : "start", text: a.text }, svg);
    aim(el, pts.map((p) => ({ p, x: X(p.was), y: Y(p.now) })));
  }
  const ROWS = ".lx-tb .lx-tr, .hx-n, .hx-near-r, .hx-mt, .hx-lb", LIT = { t: null };
  const rowName = (r) => { const go = r && (r.matches("a") ? r : r.querySelector("a[href]")), m = go && /[?&]t=([^&#]+)/.exec(go.getAttribute("href")); return m ? decodeURIComponent(m[1]) : null; };
  function light(t, from) {
    if (t === LIT.t) return;
    LIT.t = t;
    for (const r of $("hmStage").querySelectorAll(ROWS)) r.toggleAttribute("data-lit", t !== null && rowName(r) === t);
    const net = K.net(), field = $("hmChgB") && $("hmChgB").querySelector(".hx-field");
    if (net && net.look && from !== "net" && from !== "keys") net.look(t === null ? null : "n:" + t);
    if (field && field.hxLit && from !== "field") field.hxLit(t);
  }
  function linked(st) {
    const name = (e) => { const tag = e.target.closest(".nb-tag"); return tag ? (/^n:[^~]/.test(tag.dataset.id) ? tag.dataset.id.slice(2) : null) : rowName(e.target.closest(ROWS)); };
    st.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse" && !e.target.closest(".hx-field")) light(name(e), e.target.closest(".nb-tag") ? "net" : null); });
    st.addEventListener("pointerleave", () => light(null));
    st.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) light(name(e), "keys"); });
    st.addEventListener("focusout", (e) => { if (!st.contains(e.relatedTarget)) light(null, "keys"); });
  }

  function aim(host, spots) {
    const held = host.hxAim;
    host.hxAim = spots;
    if (held) return;
    let on = null;
    host.hxLit = (t) => show(t === null ? null : host.hxAim.find((q) => q.p.t === t) || null);
    host.addEventListener("lx-paint", () => { if (!on) return; const t = on.p.t; on = undefined; show(host.hxAim.find((q) => q.p.t === t) || null); });
    const show = (q) => {
      if (q === on) return;
      on = q;
      const was = host.querySelector(".hx-cross");
      if (was) was.remove();
      host.toggleAttribute("data-on", Boolean(q));
      if (!q) { reading("hmChg", null); return; }
      const svg = svgIn(host, host.clientWidth, host.clientHeight, "");
      svg.classList.add("hx-cross");
      s("circle", { class: "lx-rule-r", cx: f1(q.x), cy: f1(q.y), r: 6 }, svg);
      reading("hmChg", [h("time", null, q.p.t), says("", fmtSigned(q.p.was)), says("to", fmtSigned(q.p.now), toneOf(q.p.now))]);
    };
    const find = (e) => {
      const b = host.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, far = e.pointerType === "mouse" ? 15 : 26;
      let best = null, at = far * far;
      for (const q of host.hxAim) { const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < at) { at = d; best = q; } }
      return best;
    };
    const aimed = (q) => { show(q); light(q ? q.p.t : null, "field"); };
    host.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") aimed(find(e)); });
    host.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") aimed(null); });
    host.addEventListener("click", (e) => { const q = find(e); if (q && q === on) { location.href = nameHref(q.p.t); return; } show(q); });
    document.addEventListener("pointerdown", (e) => { if (on && !host.contains(e.target)) show(null); }, { passive: true });
  }

  const EV = { today: null, slim: null, only: false, far: false }, repWide = () => (EV.only ? 180 : 160);
  function reporting(today) {
    const host = $("hmEventsB"), p = K.R.events, ev = K.ans(p);
    if (!host || !asked("events")) return;
    EV.today = today;
    const rows = nextReports(ev, today, 24);
    if (!rows.length) { delete tables.hmEvents; none(host, missing(p) || "empty", "The report calendar"); meta("hmEvents"); return; }
    define("hmEvents", () => ({ title: "Reporting", lead: "The next reports, with the move the options price for the report itself.", facts: [["In the window", isNum(ev.inWindow) === null ? null : String(ev.inWindow)], ["Window", isNum(ev.windowSessions) === null ? null : ev.windowSessions + " sessions"], ["Bracket", "priced move"], ["Bar", "median past move"]], notes: ["A dash until a report is within five sessions, or where the calendar states no move."] }));
    const top = Math.max(0.01, ...rows.slice(0, 14).map((r) => Math.max(r.em || 0, r.mv || 0))), only = EV.only = rows.slice(0, 14).some((r) => r.em === null && r.mv !== null), far = EV.far = rows.slice(0, 14).some((r) => r.em === null && r.mv === null && r.left !== null), when = (d) => (d === today ? "Today" : F.day(d)), slim = EV.slim = host.clientWidth < repWide();
    const held = rows.flatMap((r, i) => {
      const first = !i || rows[i - 1].d !== r.d, row = { ...r, first, near: r.d === today };
      return slim && first ? [{ band: when(r.d), t: "band:", d: r.d }, row] : [row];
    });
    const past = cell.report((r) => ({ im: r.em, past: r.mv }), () => top, { t: "", min: 24, w: "minmax(24px, 2fr)", p: 1 }), bracket = past.f;
    const said = (dp, min, far) => { const c = cell.text((r) => (r.em !== null ? "\u00b1" + F.pct(r.em, 1) : r.mv !== null ? "past " + F.pct(r.mv, dp) : far && r.left !== null ? counted(r.left, "session", "sessions") : null), { k: "v", t: EV.slim ? "" : "Implied", said: "The move options price for the report, either way", min, w: min + "px", why: (r) => (r.em !== null ? null : (r.soon ? "The calendar states no move for it" : "Priced from five sessions before the report") + (r.mv === null ? "." : "; the median past move was " + F.pct(r.mv, 1) + ".")) }), put1 = c.f; c.f = (n, r, x) => { put1(n, r, x); attr(n, "data-old", r.em === null ? "1" : null); }; return c; };
    past.f = (n, r, c) => {
      if (r.em !== null) return bracket(n, r, c);
      attr(n, "title", null);
      if (r.mv === null) { n.lxK = null; n.replaceChildren(); return; }
      T.box(n, c.w, c.h, [c.w, c.h, r.mv, top].join("|"), (svg) => {
        const y = Math.round(c.h / 2) + 0.5, half = Math.max(1, r.mv / top * (c.w / 2 - 1));
        s("path", { class: "lx-rule-l", d: `M0 ${y}H${c.w}` }, svg);
        s("rect", { x: f1(c.w / 2 - half), y: y - 2, width: f1(2 * half), height: 4, fill: hue("white"), "fill-opacity": 0.4 }, svg);
      });
    };
    const date = { k: "d", t: "", l: true, min: 38, w: "38px", f: (n, r) => { put(n, r.first ? when(r.d) : "\u2060"); attr(n, "data-near", r.near ? "1" : null); } };
    fill("hmEvents", { label: "Next reports with the move priced for each", key: (r) => r.t + r.d, href: (r) => (r.band ? null : nameHref(r.t)), said: (r) => r.t + " reports " + F.day(r.d) + (r.at === "premarket" ? " before the open" : r.at === "postmarket" ? " after the close" : "") + (r.em === null ? ", no move priced for it yet" : ", options price " + F.pct(r.em, 1) + " either way") + (r.mv === null ? "" : ", past median " + F.pct(r.mv, 1)),
      fit: () => { if ((host.clientWidth < repWide()) !== EV.slim) requestAnimationFrame(() => reporting(EV.today)); },
      cols: (W, coarse) => (EV.slim || W < 130 ? [named({ mark: W >= (LONG.hmEvents || 40) + (coarse ? 84 : 78) + (EV.only ? 10 : 0), size: coarse ? 22 : 16, firm: false, min: 36 }), said(0, EV.only ? 50 : 42)] : coarse && W < 260 ? [date, named({ mark: W >= 170, size: 22, firm: false, min: 40 }), said(1, EV.only ? 62 : 42)] : [date, coarse ? named({ size: 26, min: 116 }) : named(W >= 420 ? { size: 18, min: 120 } : W >= 260 ? { size: 18, firm: false, min: 72 } : { mark: false, firm: false, min: 36 }), past, said(1, EV.far ? 68 : EV.only ? 62 : 42, true)]) }, held);
    meta("hmEvents", day(ev.sessionDate));
  }

  function near() {
    const host = $("hmWatchB"), p = K.R.watch, w = K.ans(p), track = K.ans(K.R.track);
    if (!host || !asked("watch") || !asked("track")) return;
    const cur = track ? list(track.sessions).length - 1 : -1, all = list(track && track.names).filter((n) => n && known(n.last) && n.lastAt === cur), band = isNum(w && w.deadBand) ?? isNum(track && track.deadBand) ?? 0;
    if (missing(p) && !all.length) { none(host, missing(p), "The watch board"); meta("hmWatch"); return; }
    const inside = K.ranked(list(w && w.rows)).filter((r) => r && r.t).map((r) => ({ t: r.t, s: isNum(r.s), in: true })), names = new Set(inside.map((r) => r.t));
    const edge = all.filter((n) => !names.has(n.t)).sort((a, b) => Math.abs(a.last) - Math.abs(b.last)).map((n) => ({ t: n.t, s: n.last, in: false }));
    define("hmWatch", () => ({ title: "Nearly in", lead: "Every score of the session on one line, and the names closest to zero.", facts: [["Scored", String(all.length || DASH)], ["Inside the line", String(inside.length)], ["Line", "\u00b1" + band]], notes: ["A name inside the line is on neither board."] }));
    let plot = host.querySelector(".hx-near-p"), box = host.querySelector(".hx-near-l");
    if (!plot) host.replaceChildren(plot = h("div", { class: "hx-near-p lx-plot" }), box = h("div", { class: "hx-near-l" }));
    if (all.length) stage(plot, (el, W, H) => spread(el, W, H, all.map((n) => n.last), band)); else none(plot, missing(K.R.track) || "unavailable", "The score record");
    const fill = () => {
      const row = matchMedia("(pointer: coarse)").matches ? 44 : 24, n = clamp(Math.floor((box.clientHeight + 1) / row), 1, 8), list1 = inside.concat(edge).slice(0, n);
      box.replaceChildren(...list1.map((r) => h("a", { class: "hx-near-r", href: nameHref(r.t), "data-in": r.in ? "1" : null, "aria-label": r.t + ", score " + fmtSigned(r.s) + (r.in ? ", inside the line" : ", just past the line") }, mark(r.t, 16), h("b", null, r.t), h("small", null, r.in ? "inside" : "just past"), h("span", { "data-tone": r.s === 0 ? null : toneOf(r.s) }, fmtSigned(r.s)))));
    };
    fill();
    if (!box.hxRo) { box.hxRo = new ResizeObserver(() => box.hxFill()); box.hxRo.observe(box); }
    box.hxFill = fill;
    meta("hmWatch", w ? inside.length + " inside" : null, day((w && w.sessionDate) || (track && track.sessionDate)));
  }

  function spread(el, W, H, scores, band) {
    const svg = svgIn(el, W, H, scores.length + " scores from \u2212100 to +100, " + scores.filter((v) => v > band).length + " above the line and " + scores.filter((v) => v < -band).length + " below."), foot = 14, n = Math.max(20, Math.min(50, 2 * Math.round(W / 14))), pitch = W / n, bins = new Array(n).fill(0);
    for (const v of scores) bins[clamp(Math.floor((v + 100) / 200 * n), 0, n - 1)]++;
    const top = Math.max(...bins), y1 = H - foot, step = Math.min(4, (y1 - 6) / top), bw = Math.max(2, Math.floor(pitch) - 1), by = { up: "", down: "" };
    bins.forEach((c, i) => { const x = Math.round(i * pitch), side = i >= n / 2 ? "up" : "down"; for (let j = 0; j < c; j++) by[side] += `M${x} ${f1(y1 - 2 - j * step)}h${bw}`; });
    for (const tone of ["up", "down"]) if (by[tone]) s("path", { d: by[tone], stroke: hue(tone), "stroke-width": f1(Math.max(1, step - 1)), "stroke-opacity": 0.72, fill: "none" }, svg);
    s("path", { class: "lx-rule-l", d: `M0 ${y1 + 0.5}H${W}` }, svg);
    beam(svg, `M${f1(W / 2)} 2V${y1}`, { tone: "white", w: 1.6, k: 0.8, cap: "butt" });
    s("text", { class: "lx-tx-3", x: 0, y: H - 2, text: "\u2212100" }, svg);
    s("text", { class: "lx-tx-3", x: W / 2, y: H - 2, "text-anchor": "middle", text: "0" }, svg);
    s("text", { class: "lx-tx-3", x: W, y: H - 2, "text-anchor": "end", text: "+100" }, svg);
  }

  const ago = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 60 ? m + "m" : m < 1440 ? Math.floor(m / 60) + "h" : Math.floor(m / 1440) + "d"; };
  const NW = { all: [], rank: [], judge: null, more: null, again: null };
  const KIND = ["newsroom", "newsroom", "wire", "wire", "notice"], KIND_SAID = { wire: "release", notice: "notice" };
  const TOLD = ["", "", "told twice"], toldSaid = (n) => (n > 1 ? TOLD[n] || "told " + n + " times" : "");
  function judgedPick(J, rows) {
    const held = new Set(J.stories.map((x) => x.h)), at = Date.parse(J.asOf), put = J.stories.map((j) => ({ j, at: Date.parse(j.at) }));
    const late = list(rows).filter((r) => r && typeof r.headline === "string" && r.headline && known(r.createdAtMs) && r.createdAtMs > at && !held.has(r.headline)).map((r) => ({ j: { id: null, unread: true, h: r.headline, at: r.createdAtMs, n: 1, names: [], line: null }, at: r.createdAtMs }));
    const seat = put.findIndex((x) => x.j.class !== "major" && x.j.class !== "real"), rank = seat < 0 ? put.concat(late) : put.slice(0, seat).concat(late, put.slice(seat));
    const all = rank.slice().sort((a, b) => b.at - a.at);
    all.forEach((x, i) => { x.i = i; });
    return { all, rank, count: (J.count || J.stories.length) + late.length };
  }
  function storyRow({ j, at }) {
    const A = window.FlowsUI.asset, N = window.FlowsUI.headline, said = tidy(j.h), [line, from] = credit(said), raw = j.unread ? list(K.R.news && K.R.news.rows).find((r) => r && r.headline === j.h) : null;
    const t = j.of || j.names[0] || (j.unread && N ? N.about(said, raw ? raw.tickers : null) : null), about = N ? N.topic(said) : null, told = toldSaid(j.n), m = L.measured(j), path = m ? L.pathFrom(NW.judge && NW.judge.paths, j.of) : null;
    const strip = path ? h("span", { class: "hx-n-p lx-plot" }) : null, names = j.names.length ? j.names : t ? [t] : [];
    const inside = [h("span", { class: "hx-n-m", title: t ? T.firm(t) || t : about ? about.said : null }, t ? A.mark(t, { size: 20 }) : about ? N.sign(about.k, { size: 20 }) : null),
      h("span", { class: "hx-n-w" }, h("span", { class: "hx-n-h", title: said }, line, from ? h("span", { class: "hx-n-f" }, from) : null, told ? h("span", { class: "hx-n-f is-told" }, "  " + told) : null),
        h("span", { class: "hx-n-s" }, names.slice(0, 2).map((x) => h("b", null, x)), j.word || (j.unread && !names.length && about ? about.said : null))),
      h("span", { class: "hx-n-a" }, h("time", { datetime: new Date(at).toISOString(), title: F.time(at) }, ago(at)), j.word ? h("span", { class: "hx-n-k" }, j.word) : null),
      m ? h("span", { class: "hx-n-l", title: (j.n > 1 ? "First told " : "Told ") + L.toldAt(j.from, NW.judge && NW.judge.session) + "; " + j.of + " on its own, the market taken out, to " + F.time(m.asOf) + "." }, strip, h("span", { class: "hx-n-lt" }, L.toldAt(j.from, NW.judge && NW.judge.session)), h("span", { class: "hx-n-ls" }, m.said), h("span", { class: "hx-n-lk" }, h("b", null, j.of), j.word)) : null];
    const li = h("li", { "data-kind": j.unread ? "unread" : "story", "data-class": j.class }, t ? h("a", { class: "hx-n", href: nameHref(t) + (j.names.includes(t) ? "#m-news=" + encodeURIComponent(j.id) : "") }, inside) : h("div", { class: "hx-n" }, inside));
    if (strip) li.hxDraw = () => L.split(strip, { path, at: j.from, line: m });
    return li;
  }
  const heavy = (x) => x.j.class !== "minor";
  function wholeList() {
    if (!NW.judge) return NW.all.map(newsRow);
    const light = NW.all.filter((x) => !heavy(x));
    return NW.all.filter(heavy).map(storyRow).concat(light.length ? h("li", { class: "hx-n-g" }, "Minor, " + light.length) : [], light.map(storyRow));
  }
  const rowOf = (x) => (x.j ? storyRow(x) : newsRow(x)), drawn = (ul) => { for (const li of ul.children) if (li.hxDraw) { li.hxDraw(); li.hxDraw = null; } };
  function renew(J, body) {
    if (!K.readNews || NW.again === body.readAt || !J.stories.some((x) => x.unread)) return;
    NW.again = body.readAt;
    setTimeout(() => { if (!document.hidden) K.readNews(); }, 90000);
  }
  function wholeDay() {
    if (NW.more) return;
    NW.more = fetch("/api/flows/headlines", { credentials: "same-origin", headers: { Accept: "application/json" } }).then((r) => (r.ok ? r.json() : null)).then((day) => {
      const J = L.judged(day);
      if (!J || !NW.judge || J.session !== NW.judge.session) return;
      const plain = NW.judge.stories.filter((x) => x.unread && !J.stories.some((y) => y.id === x.id));
      NW.judge = { ...J, stories: J.stories.concat(plain), count: Math.max(J.stories.length + plain.length, NW.judge.count || 0) };
      const { all, count } = judgedPick(NW.judge, K.R.news && K.R.news.rows);
      NW.all = all;
      NW.count = count;
      newsFit();
    }).catch(() => {}).finally(() => { NW.more = null; });
  }
  function newsRow({ r, tier }) {
    const kind = KIND[tier], A = window.FlowsUI.asset, N = window.FlowsUI.headline, said = tidy(r.headline), [line, from] = credit(said), at = known(r.createdAtMs) ? r.createdAtMs : null;
    const t = N ? N.about(said, r.tickers) : null, about = N ? N.topic(said) : null;
    const inside = [h("span", { class: "hx-n-m", title: t ? T.firm(t) || t : about ? about.said : null }, t ? A.mark(t, { size: 20 }) : about ? N.sign(about.k, { size: 20 }) : null),
      h("span", { class: "hx-n-w" }, h("span", { class: "hx-n-h", title: said }, line, from ? h("span", { class: "hx-n-f" }, from) : null),
        h("span", { class: "hx-n-s" }, KIND_SAID[kind] || (t ? h("b", null, t) : about ? about.said : ""))),
      h("span", { class: "hx-n-a" }, at === null ? DASH : h("time", { datetime: new Date(at).toISOString(), title: F.time(at) }, ago(at)))];
    return h("li", { "data-kind": kind }, t ? h("a", { class: "hx-n", href: nameHref(t) }, inside) : h("div", { class: "hx-n" }, inside));
  }
  function news() {
    const host = $("hmNewsB"), p = K.R.news, body = K.ans(p);
    if (!host || !asked("news")) return;
    const names = K.FOCUS.names || new Set(), J = body ? L.judged(body.judge) : null;
    NW.judge = J && J.stories.length ? J : null;
    if (NW.judge) { Object.assign(NW, judgedPick(J, body.rows)); renew(J, body); } else {
      NW.all = newsPick(body && body.rows, names, 60);
      NW.rank = NW.all.slice().sort((a, b) => (a.tier - b.tier) || (a.i - b.i));
      NW.count = NW.all.length;
    }
    if (!NW.all.length) { none(host, missing(p) || "empty", "The news wire"); meta("hmNews"); return; }
    define("hmNews", () => NW.judge ? ({ title: "Headlines", lead: "The day's stories, chosen by weight and age; the newest on top.", facts: [["Stories", String(NW.count)], ["Judged", F.time(NW.judge.asOf)], ["Prices to", NW.judge.prices ? F.time(NW.judge.prices) : null]], notes: ["A model says what a headline is: its kind, its weight and whom it names.", "The line under it is measured: the name's own part of the day, the market's taken out."] }) : ({ title: "Headlines", lead: "The newsroom's major rows and the names screened here first; the newest on top.", facts: [["Held", String(list(body.rows).length)], ["Read", body.readAt ? F.time(body.readAt) : null]] }));
    let ul = host.querySelector("ul");
    if (!ul) { host.replaceChildren(ul = h("ul", { class: "hx-nl" })); new ResizeObserver(() => newsFit()).observe(host); }
    sheets("hmNews", (open) => { if (open && NW.judge) wholeDay(); requestAnimationFrame(newsFit); });
    newsFit();
  }
  function newsFit() {
    const host = $("hmNewsB"), ul = host && host.querySelector("ul");
    if (!ul || !NW.all.length) return;
    const sheet = Boolean(host.closest("[data-sheet]"));
    if (sheet) ul.replaceChildren(...wholeList());
    else {
      const H = host.clientHeight, over = () => ul.lastChild.offsetTop + ul.lastChild.offsetHeight > H + 1;
      const draw = (n, one, whole) => ul.replaceChildren(...NW.rank.slice(0, n).concat(one || []).sort((a, b) => a.i - b.i).map((x) => { const li = rowOf(x); if (x === one && !whole) li.firstChild.classList.add("is-one"); return li; }));
      const long = (l) => l.scrollHeight > l.clientHeight + 1 || l.scrollWidth > l.clientWidth, trim = (at) => { for (const f of ul.querySelectorAll(at + " .hx-n-f")) f.hidden = long(f.parentNode); for (const k of ul.querySelectorAll(at + " .hx-n-k")) k.hidden = long(k.closest(".hx-n").querySelector(".hx-n-h")); };
      const cut = () => { trim(".is-one"); const line = ul.querySelector(".is-one .hx-n-h"); return line && long(line); };
      let n = Math.min(NW.rank.length, Math.max(1, Math.ceil(H / 28)));
      for (draw(n); n > 1 && over(); draw(n)) n--;
      const next = NW.rank.slice(n, n + 12);
      if (!(NW.judge && next.some((x) => { draw(n, x, true); return !over(); })) && !next.some((x) => { draw(n, x); return !over() && !cut(); })) draw(n);
      trim("li");
    }
    drawn(ul);
    const shown = ul.querySelectorAll(".hx-n").length;
    meta("hmNews", (shown >= NW.count ? "" : shown + " of ") + NW.count);
  }

  const ISO = /\b20\d\d-\d\d-\d\d\b/g, LEAD_MOST = 64;
  const bound = (text) => text.replace(ISO, dated).replace(/\b([Cc])onviction\b/g, (_, c) => (c === "C" ? "Agreement" : "agreement")).replace(/\u2212(?=[$\u20ac\u00a3])/g, "\u2212\u2060").replace(/\b(S&P|Nasdaq) (?=\d)/g, "$1\u00a0").replace(/(\d\d:\d\d) (?=TRT\b)/g, "$1\u00a0");
  const sentences = (text) => String(text).match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*\s*/g) || [text];
  let saying = false;
  function verdict() {
    const box = $("hmVerdict");
    if (!box || saying) return;
    saying = true;
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = bound(n.data); if (t !== n.data) n.data = t; }
    const line = box.querySelector(".hm-verdict-line"), rest = box.querySelector(".hm-verdict-rest"), wrap = box.querySelector(".hm-verdict-text");
    if (line && wrap) {
      if (rest && ![...rest.children].some((c) => c.classList.contains("hx-s"))) rest.replaceChildren(...sentences(rest.textContent).filter((t) => t.trim()).map((t, i) => h("span", { class: "hx-s" }, (i ? " " : "") + t.trim())));
      const parts = rest ? [...rest.children] : [], lead = parts.length > 0 && line.textContent.trim().length <= LEAD_MOST;
      const mark = (at) => { for (const p of [line, ...parts]) p.toggleAttribute("data-etc", p === at); };
      for (const p of parts) p.hidden = false;
      mark(null);
      box.toggleAttribute("data-lead", lead);
      box.removeAttribute("data-cut");
      if (!box.closest("dialog")) {
        const fits = () => wrap.scrollHeight <= wrap.clientHeight + 1;
        let n = parts.length;
        while (n > (lead ? 1 : 0) && !fits()) { parts[--n].hidden = true; mark(n ? parts[n - 1] : line); }
        if (!fits()) {
          const tall = parseFloat(getComputedStyle(wrap).lineHeight), whole = Math.max(1, Math.floor((wrap.clientHeight + 1) / tall));
          const left = lead ? Math.floor((wrap.getBoundingClientRect().top + wrap.clientHeight - rest.getBoundingClientRect().top + 1) / tall) : whole;
          mark(null);
          if (left < 1) { parts[0].hidden = true; mark(line); }
          box.style.setProperty("--hx-lines", String(left < 1 ? whole : left));
          box.setAttribute("data-cut", left < 1 ? "line" : lead ? "rest" : "all");
        }
      }
      box.toggleAttribute("data-more", box.hasAttribute("data-cut") || parts.some((p) => p.hidden));
    }
    queueMicrotask(() => { saying = false; });
  }

  function names() { boards(); leaders(); metals(); strip(); }

  function wire(kit) {
    K = kit;
    const box = $("hmVerdict"), orc = $("orcHome"), head = $("hmHead");
    if (orc && head) { orc.removeAttribute("style"); head.append(orc); }
    if (box) {
      verdict();
      new MutationObserver(verdict).observe(box, { childList: true, characterData: true, subtree: true });
      new ResizeObserver(() => { saying = false; verdict(); }).observe(box);
      box.addEventListener("click", (e) => { if (box.hasAttribute("data-more") && e.target.closest(".hm-verdict-text") && getSelection().isCollapsed && $("hmNeuronMore")) $("hmNeuronMore").click(); });
    }
    if ($("mrGroup") && $("hmNeuronX")) UI.defer("market-read").then(() => window.FlowsUI.marketRead.home($("hmNeuronX")));
    const host = $("hmStrip");
    linked($("hmStage"));
    if (window.FlowsUI.asset) UI.defer("home-headline", { when: "now" }).then(() => window.FlowsUI.headline.read()).then(newsFit).catch(() => {});
    if (host) {
      new ResizeObserver(strip).observe(host);
      for (const e of ["pointerdown", "wheel", "keydown"]) host.addEventListener(e, () => { host.hxOwn = true; }, { passive: true });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { for (const [id, t] of Object.entries(tables)) if (id in LONG) { LONG[id] = widest(t.rows); t.ask(); } });
    let was = roomy();
    const again = () => { names(); if (TD.t) tide(TD.t); };
    addEventListener("resize", () => { if (roomy() !== was) { was = roomy(); again(); } });
    new MutationObserver(again).observe($("hmStage"), { attributes: true, attributeFilter: ["data-fit"] });
  }

  window.FlowsUI = Object.freeze(Object.assign({}, window.FlowsUI, { luxHome: Object.freeze({ ...pure, wire, tide, kpis, names, boards, leaders, metals, strip, sectors, vol, changed, reporting, near, news, verdict, roomy }) }));
})();
