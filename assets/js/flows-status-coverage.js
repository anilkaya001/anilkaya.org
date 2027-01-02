(() => {
  "use strict";

  const UI = window.FlowsUI;
  const kit = UI && UI.statusKit;
  if (!kit) return;
  const { h, DASH, num, whole, count, cardsOf, trt, clock, clockSec, ago, span, bytes, table, fill, unread, chip, okBody, whyOf, state, sameDay, dayOf, landing, landedSaid, everyOf } = kit;
  const { s, F, lux: L, luxTable: T } = UI;
  if (!L || !T) return;
  const $ = (id) => document.getElementById(id);
  const NEAR = 0.8, SLACK_MS = 12e4;

  const pctOf = (p) => (num(p) === null ? DASH : F.pct(p, Math.abs(p) < 0.1 ? 1 : 0));
  const named = (key) => (kit.panels.keyName ? kit.panels.keyName(key) : key);
  const stageName = (id) => (kit.panels.titled ? kit.panels.titled(id) : id);

  function verdict(k, sessionDate) {
    if (!k.present) return chip("pending", "no row");
    if (!k.session) return chip("pending", "no session stamp");
    if (sessionDate && k.session < sessionDate) return chip("stale", "behind " + dayOf(sessionDate));
    return chip("fresh", dayOf(k.session));
  }

  function night() {
    const r = state().D.cover, meta = okBody("meta"), l = landing(), keys = r && r.ok && r.body.coverage ? r.body.coverage.keys : null;
    if (!keys || !meta || !l) return null;
    const stages = (Array.isArray(meta.stages) ? meta.stages : []).filter((x) => x && num(x.ms) > 0), ran = stages.reduce((a, x) => a + num(x.ms), 0), end = l.at === null ? l.began + ran : l.at, start = Math.min(l.began, end - ran);
    const held = keys.filter((k) => k.present && num(k.updatedAt) !== null), inside = held.filter((k) => k.updatedAt >= start - SLACK_MS && k.updatedAt <= end + SLACK_MS);
    return { start, end, stages, lights: inside.map((k) => ({ key: k.key, at: k.updatedAt, share: num(k.share), bytes: k.bytes, cap: k.capBytes })), before: held.filter((k) => k.updatedAt < start - SLACK_MS), after: held.filter((k) => k.updatedAt > end + SLACK_MS) };
  }

  let G = null, over = null, high = 0;
  function drawNight(el, W, H) {
    const n = night();
    G = over = null;
    if (!n || !n.lights.length || n.end <= n.start) return;
    const pad = { l: 14, r: 14, t: 18, b: 46 }, base = H - pad.b, X = (t) => 44 + (t - n.start) / (n.end - n.start) * (W - pad.r - 50), Y = (v) => base - Math.min(1.04, v) * (base - pad.t);
    const svg = L.svgIn(el, W, H, count(n.lights.length, "payload") + " written between " + clock(n.start) + " and " + clock(n.end) + ", each as high as it fills its own cap. The table below holds every one.");
    for (const [v, text] of [[0.5, "50%"], [1, "its cap"]]) { s("path", { class: v === 1 ? "lx-ref" : "lx-hair", d: "M0 " + Y0(Y(v)) + "H" + W, style: v === 1 ? "stroke: var(--label-2)" : null }, svg); s("text", { class: v === 1 ? "lx-tx-2" : "lx-tx-3", x: pad.l, y: L.f1(Y(v) - 5), text }, svg); }
    s("path", { class: "lx-hair", d: "M0 " + Y0(base) + "H" + W }, svg);
    let at = n.start;
    for (const x of n.stages) {
      const a = X(at), b = X(at + num(x.ms));
      at += num(x.ms);
      s("rect", { x: L.f1(a), y: base + 6, width: L.f1(Math.max(0.7, b - a - 1)), height: 6, rx: 1, fill: x.status === "ok" || x.status === "skipped" ? "var(--white)" : "var(--down)", "fill-opacity": x.status === "ok" || x.status === "skipped" ? 0.3 : 1 }, svg);
      const name = stageName(x.id);
      if (b - a > name.length * 6.1 + 6) s("text", { class: "lx-tx-3", x: L.f1(a), y: base + 25, text: name }, svg);
    }
    const every = everyOf(n.end - n.start, W);
    for (let t = Math.ceil(n.start / every) * every; t <= n.end; t += every) if (X(t) > 20 && X(t) < W - 18) s("text", { class: "lx-tx-3", x: L.f1(X(t)), y: H - 5, "text-anchor": "middle", text: clock(t).slice(0, 5) }, svg);
    const marks = n.lights.map((k) => ({ k, x: X(k.at), y: Y(k.share === null ? 0 : k.share), tone: k.share !== null && k.share >= 1 ? "down" : k.share !== null && k.share >= NEAR ? "amber" : "white" })).sort((a, b) => a.y - b.y);
    for (const m of marks) { L.halo(svg, "M" + L.f1(m.x) + " " + base + "V" + L.f1(m.y), { tone: m.tone, w: 1, k: 0.15 * (m.k.share || 0) }); s("path", { d: "M" + L.f1(m.x) + " " + base + "V" + L.f1(m.y), stroke: m.tone === "white" ? "var(--label-3)" : L.hue(m.tone), "stroke-width": 1, "stroke-opacity": 0.6, fill: "none" }, svg); }
    const boxes = [];
    for (const m of marks) {
      L.point(svg, m.x, m.y, { tone: m.tone, r: 1.8 + 1.4 * (m.k.share || 0), k: 0.3 + 0.7 * (m.k.share || 0) });
      const text = named(m.k.key), w = text.length * 6.1;
      const under = Math.abs(m.y - Y(1)) < 10 ? Y(1) - m.y + 14 : 4;
      for (const x of [m.x + 8, m.x - 8 - w]) {
        const box = [x - 2, m.y + under - 12, x + w + 2, m.y + under + 3];
        if (box[0] < 46 || box[2] > W - 6 || boxes.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1]) || marks.some((q) => q !== m && q.x > box[0] - 3 && q.x < box[2] + 3 && q.y < box[3])) continue;
        boxes.push(box);
        s("text", { class: "lx-tx-2", x: L.f1(x), y: L.f1(m.y + under), text }, svg);
        break;
      }
    }
    over = s("g", null, svg);
    G = marks;
    high = base;
  }
  const Y0 = (y) => Math.round(y) + 0.5;
  function aim(m) {
    const read = $("kStoreRead");
    read.toggleAttribute("data-on", Boolean(m));
    read.textContent = m ? named(m.k.key) + ": " + clockSec(m.k.at) + ", " + bytes(m.k.bytes) + ", " + pctOf(m.k.share) + " of its cap." : restSaid();
    if (!over) return;
    over.replaceChildren();
    if (m) L.beam(over, "M" + L.f1(m.x) + " " + high + "V" + L.f1(m.y), { tone: m.tone, w: 1.6, k: 1, cap: "butt" });
  }
  function restSaid() {
    const n = night();
    if (!n) return "";
    const lot = (list, word) => (list.length ? list.slice(0, 3).map((k) => named(k.key)).join(", ") + (list.length > 3 ? " and " + (list.length - 3) + " more" : "") + word : null);
    return [lot(n.before, " kept from before"), lot(n.after, " written again since")].filter(Boolean).join("; ") + (n.before.length || n.after.length ? "." : "Height is how full each one is.");
  }
  const near = (e) => { if (!G) return null; const b = $("kStore").getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, d = 48 * 48; for (const m of G) { const q = (m.x - x) ** 2 + ((m.y - y) / 2) ** 2; if (q < d) { d = q; best = m; } } return best; };
  $("kStore").addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") aim(near(e)); });
  $("kStore").addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") aim(null); });
  $("kStore").addEventListener("click", (e) => aim(near(e)));

  const card = $("kKeysCard");
  let kept = [], two = null;
  const cut = () => { const more = $("kKeysMore"), seen = new Set(tables.filter((t) => t.root.clientWidth).flatMap((t) => t.painted).map((r) => r.key)), n = kept.filter((r) => !seen.has(r.key)).length; more.hidden = n <= 0; if (n > 0) more.textContent = "+" + n + " more"; };
  const tables = ["kKeys", "kRest"].map((id, i) => T.table($(id), { label: i ? "The rest of the payloads" : "Every payload the nightly keeps, the fullest first", key: (r) => r.key, fill: [24, 28],
    cols: () => [
      { k: "nm", t: "Payload", l: true, lead: true, min: 124, w: "minmax(124px, 1.3fr)", p: 0, f(n, r) { const key = r.name + "|" + r.odd; if (n.oddK !== key) { n.oddK = key; n.replaceChildren(r.name, ...(r.odd ? [h("small", { "data-tone": r.behind ? "amber" : null }, r.odd)] : [])); } T.attr(n, "title", r.key + (r.dayWhy ? ". " + r.dayWhy : "")); } },
      T.cell.bar((r) => ({ v: r.share, text: r.share === null ? null : pctOf(r.share), tone: r.share >= 1 ? "down" : r.share >= NEAR ? "amber" : null, why: "No row is stored", said: r.share === null ? null : bytes(r.bytes) + " of " + r.cap }), { k: "sh", t: "Of its cap", min: 96, w: "minmax(96px, 1fr)", p: 0, room: 40 }),
      T.cell.text((r) => (r.bytes === null ? null : bytes(r.bytes)), { k: "sz", t: "Size", min: 62, p: 2, why: (r) => (r.bytes === null ? "No row is stored" : null) }),
      T.cell.text((r) => r.when, { k: "wr", t: "Written", min: 86, p: 0, why: (r) => (r.at === null ? "It has never been written" : null) }),
    ],
    fit: () => cut() }));
  function deal() {
    const wide = card.clientWidth > 780;
    if (wide !== two) { two = wide; for (const t of tables) t.release(); }
    card.toggleAttribute("data-two", two);
    const half = two ? Math.ceil(kept.length / 2) : kept.length;
    card.style.setProperty("--n", String(half));
    tables[0].set(kept.slice(0, half), { of: kept });
    tables[1].set(kept.slice(half), { of: kept });
  }
  const list = { set(rows) { kept = rows; deal(); } };
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { if (kept.length && card.clientWidth > 0 && card.clientWidth > 780 !== two) deal(); }).observe(card);

  function keyRows(c, sessionDate, now) {
    const l = landing(), at = (ms) => (l && l.at !== null && ms >= l.began - SLACK_MS && ms <= l.at + SLACK_MS ? clock(ms).slice(0, 5) : trt(ms, now).replace(" TRT", ""));
    const rank = (k) => (!k.present ? 0 : k.session && sessionDate && k.session < sessionDate ? 1 : 2);
    return c.keys.slice().sort((a, b) => rank(a) - rank(b) || (b.share || 0) - (a.share || 0)).map((k) => ({ key: k.key, name: named(k.key), odd: !k.present ? "" : !k.session ? "no session" : sessionDate && k.session < sessionDate ? "for " + dayOf(k.session) : "", dayWhy: k.present ? (k.session ? "Session " + dayOf(k.session) : "This payload carries no session of its own") : "No row is stored",
      behind: Boolean(k.present && k.session && sessionDate && k.session < sessionDate), share: k.present ? num(k.share) : null, bytes: k.present ? num(k.bytes) : null, cap: num(k.capBytes) ? bytes(k.capBytes) : "no cap sent", at: k.present ? num(k.updatedAt) : null, when: k.present && k.updatedAt ? at(k.updatedAt) : null }));
  }

  function rotation(now) {
    const r = state().D.cover, full = $("stDeep");
    if (!r || !r.ok || !r.body.coverage) { unread(full, "The deepening ledger", !r ? "no read yet" : !r.ok ? r.reason : "the answer carried no coverage"); return { why: !r ? "no read yet" : !r.ok ? r.reason : "the answer carried no coverage" }; }
    const x = r.body.coverage.rotation;
    if (!x || !x.present || !x.summary) { const why = x ? x.why : "the answer carried none"; unread(full, "The deepening ledger", why); return { why }; }
    const written = num(x.writtenAt), runToday = written !== null && sameDay(new Date(written), new Date(now)), keyRead = written === null ? ", " + DASH + " when it was read is not recorded" : ", read " + trt(written, now);
    const keyLabel = runToday ? "Feed calls, the key today" : "Feed calls, the key on the run's day", share = num(x.carded) !== null && num(x.universe) ? x.carded / x.universe : null, used = num(x.dailySeen) !== null && num(x.dayLine) ? x.dailySeen / x.dayLine : null;
    fill(full, table("Deepening rotation", ["Measure", "Reading"], [
      ["Names with a deep read", num(x.carded) === null ? DASH : whole(x.carded) + (num(x.universe) ? " of " + whole(x.universe) + " (" + pctOf(share) + ")" : " (" + DASH + " universe size not recorded)")],
      ["Oldest deep read", x.oldest ? dayOf(x.oldest) : DASH + " no read on record"],
      ["Tonight, planned and read", num(x.planned) === null ? DASH + " not recorded" : whole(x.planned) + " planned, " + (num(x.read) === null ? DASH + " not recorded" : whole(x.read)) + " read"],
      ["Feed calls, this run", num(x.calls) === null ? DASH + " not recorded" : whole(x.calls)],
      [keyLabel, num(x.dailySeen) === null ? DASH + " the feed's counter was not read" : whole(x.dailySeen) + (num(x.dayLine) ? " of " + whole(x.dayLine) + " (" + pctOf(used) + ")" : "") + keyRead],
      ["Ledger session", x.session ? dayOf(x.session) : DASH + " unstamped"],
    ], true), h("p", { class: "st-foot" }, "Written by the nightly into the deepen ledger. Names are read in turn: never read first, then the oldest read. A figure the ledger did not record is a dash, not zero."));
    return { x, share };
  }

  function strip(el, parts, total) {
    const key = JSON.stringify([parts, total]);
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.replaceChildren(...parts.filter((p) => p.n > 0).map((p) => h("i", { style: { "--w": String(p.n), "--b": String(p.b) }, "data-s": p.bad ? "bad" : p.none ? "none" : null, title: whole(p.n) + " " + p.name }, p.n / total > 0.14 ? h("span", { "data-n": p.name, "data-w": p.word || "" }) : null)));
    worded(el);
  }

  function worded(el) {
    for (const n of el.querySelectorAll("span")) for (const word of [n.dataset.n, n.dataset.w, ""]) { n.textContent = word; if (n.scrollWidth <= n.clientWidth) break; }
  }
  if (typeof ResizeObserver === "function") new ResizeObserver(() => worded($("kNames"))).observe($("kNames"));

  function coverage() {
    const r = state().D.cover, meta = okBody("meta"), sessionDate = meta && meta.sessionDate ? String(meta.sessionDate) : null, full = $("stCover"), now = Date.now(), none = $("kStoreNone"), c = r && r.ok ? r.body.coverage : null;
    const lost = !r ? "no read yet" : !r.ok ? r.reason : c ? null : r.body.why === "store" ? "the store could not be read" : "the answer carried no coverage";
    none.hidden = lost === null && Boolean(night());
    if (lost !== null) {
      unread(none, "The payload store", lost);
      unread(full, "The payload store", lost);
      $("kStoreMeta").textContent = $("kKeysMeta").textContent = "";
      list.set([]);
    } else {
      if (!none.hidden) fill(none, h("p", { class: "st-miss" }, DASH + " The night cannot be drawn: " + (meta ? "no run has been published yet" : "the nightly record was not read, " + whyOf("meta")) + "."));
      const present = c.keys.filter((k) => k.present), rows = keyRows(c, sessionDate, now), behind = rows.filter((x) => x.behind).length;
      $("kStoreMeta").textContent = meta && meta.generatedAt ? (sessionDate ? dayOf(sessionDate) + ", " : "") + landedSaid(now) : "";
      $("kKeysMeta").textContent = present.length + " of " + c.keys.length + " stored" + (card.clientWidth > 480 ? ", " + bytes(present.reduce((a, k) => a + (num(k.bytes) || 0), 0)) : "") + (behind ? ", " + behind + " behind" : "");
      list.set(rows);
      const capOf = (k) => (num(k.capBytes) ? bytes(k.capBytes) : DASH + " no cap sent");
      fill(full,
        table("Every stored key", ["Key", "Session", "Size", "Cap", "Of its cap", "Written", "Age"], c.keys.map((k) => [k.key, verdict(k, sessionDate),
          k.present ? bytes(k.bytes) : DASH, capOf(k), k.present ? pctOf(k.share) : DASH, k.present && k.updatedAt ? trt(k.updatedAt, now) : DASH, k.present && k.updatedAt ? ago(k.updatedAt, now) : DASH]), true),
        h("p", { class: "st-foot" }, "Sizes are the stored JSON text. Each key is measured against its own cap in the product registry: the universe against its shedding budget, events against the size its fitter keeps under, the rest against the ingest door's 128 KiB. Only the declared nightly and shared keys are read, by primary key; the card rows are not counted here because counting them scans the table. A key with no session stamp is shown as such, not as fresh."));
    }
    const drawn = JSON.stringify([lost, meta && meta.generatedAt, landing(), c ? c.keys.map((k) => [k.key, k.updatedAt, k.bytes]) : 0]);
    if (drawn !== was) { was = drawn; plot.set(drawNight); aim(null); }

    const deep = rotation(now), says = $("kNight"), bar = $("kNames");
    if (!meta || !meta.generatedAt) { bar.replaceChildren(); delete bar.dataset.key; $("kNightMeta").textContent = ""; unread(says, "The nightly record", meta ? "no run has been published yet" : whyOf("meta")); return; }
    const universe = num(meta.universe), cards = cardsOf(meta), built = cards.total, hl = meta.health || null, stages = Array.isArray(meta.stages) ? meta.stages : [], bad = stages.filter((x) => x && x.status && x.status !== "ok" && x.status !== "done" && x.status !== "skipped"), boards = num(meta.cardsBuilt) || 0, turned = meta.deepen ? num(meta.deepen.built) || 0 : 0, cross = num(meta.crossSectionCards) || 0, failed = num(meta.cardsFailed) || 0;
    const rest = Math.max(0, (universe || 0) - boards - turned - cross - failed);
    strip(bar, [{ n: boards, name: "boards and focus", word: "boards", b: 1 }, { n: turned, name: "read in rotation", word: "rotation", b: 0.5 }, { n: cross, name: "cross-section", word: "cross", b: 0.35 }, { n: failed, name: "failed", bad: true }, { n: rest, name: "no card", word: "none", none: true }], Math.max(1, universe || boards + turned + cross + failed));
    $("kNightMeta").textContent = built === null ? "" : whole(built) + (universe ? " of " + whole(universe) + " have a card" : " cards");
    const pair = (name, value, why, tone) => h("div", { "data-s": tone || null }, h("dt", null, name), h("dd", { title: why || null }, value)), x = deep.x || {}, first = hl && Array.isArray(hl.first) ? hl.first : [];
    fill(says, h("dl", { class: "sw-kv" },
      pair("Cards built", built === null ? DASH : whole(built) + (universe ? " of " + whole(universe) : ""), cards.split || "The total is not recorded"),
      pair("Failed, skipped", whole(meta.cardsFailed) + ", " + whole(meta.cardsSkipped), null, failed > 0 ? "bad" : null),
      pair("Stages not finished", stages.length ? whole(bad.length) + " of " + whole(stages.length) : DASH, stages.length ? bad.map((q) => stageName(q.id) + ": " + q.status).join("; ") : "The record carries no stage ledger", bad.length ? "bad" : null),
      pair("Health gate", hl ? count(hl.failures, "failure") + ", " + count(hl.warnings, "warning") : DASH, first.join("; ") || "This record carries none", hl && num(hl.failures) > 0 ? "bad" : null),
      pair("Oldest deep read", x.oldest ? dayOf(x.oldest) : DASH, deep.why ? "Not read: " + deep.why : null),
      pair("Read in turn tonight", num(x.read) === null || num(x.read) === undefined ? DASH : whole(x.read) + (num(x.planned) === null ? "" : " of " + whole(x.planned)), deep.why ? "Not read: " + deep.why : "Names never read come first, then the oldest read"),
      pair("Feed calls, the run", num(x.calls) === null || x.calls === undefined ? DASH : whole(x.calls), deep.why ? "Not read: " + deep.why : "Attempts, retries included"),
      pair("The whole key after it", num(x.dailySeen) === null || x.dailySeen === undefined ? DASH : whole(x.dailySeen), num(x.writtenAt) ? "Read " + trt(x.writtenAt, now) : deep.why ? "Not read: " + deep.why : null)),
      deep.why ? h("p", { class: "st-miss" }, DASH + " The deepening ledger was not read: " + deep.why + ".") : null);
  }

  function told() {
    const r = state().D.cover, c = r && r.ok ? r.body.coverage : null, meta = okBody("meta");
    if (!c) return null;
    const present = c.keys.filter((k) => k.present).length, all = c.keys.length, cards = meta ? cardsOf(meta) : null, universe = meta ? num(meta.universe) : null;
    return [...(present === all ? [["All " + all, 1], [" payloads are stored"]] : [[present + " of " + all, 1], [" payloads are stored"]]), ...(cards && cards.total !== null && universe ? [["; "], [whole(cards.total) + " of " + whole(universe), 1], [" names have a card"]] : []), ["."]];
  }

  let was = "";
  const plot = L.stage($("kStore"), drawNight);
  kit.attach({ coverage: () => { coverage(); for (const [id, key] of [["stCover", "cover"], ["stDeep", "cover"]]) { const el = $(id + "Asof"), x = state().D[key]; if (el) el.textContent = x && x.finished ? "read " + clockSec(x.finished) : ""; } }, coverageTold: told });
})();
