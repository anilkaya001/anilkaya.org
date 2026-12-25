import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyTransforms } from "./truth/mutants.mjs";
import { chartRig } from "./lib/chart-rig.mjs";
import { LAYERS, copy, world } from "./lib/odds-world.mjs";
import { smileGate } from "../shared/flows-gate.js";
import { formatFixed } from "../shared/flows-display-round.js";
import { ODDS, above, density, horizonOf, inside, oddsModel, quantile, quoted, readsOf, spreadAt } from "../shared/flows-quant-odds.js";
import { rangeAt, wholeRange } from "../shared/flows-odds-bound.js";

const PAGE = "flows-ticker-odds.js", CHART = "flows-bars.js", SRC = (f) => readFileSync(new URL("../assets/js/" + f, import.meta.url), "utf8");
const PART = (() => { const m = /^--part=(\d)\/(\d)$/.exec(process.argv[2] || ""); return m ? [Number(m[1]) - 1, Number(m[2])] : [0, 1]; })();
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => MON[Number(iso.slice(5, 7)) - 1] + " " + Number(iso.slice(8, 10));
const px = (v) => formatFixed(v, { dp: 2 }), pct = (p) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : Math.floor(100 * p + 0.5 + 1e-9) + "%");
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const truth = (w, more = {}) => oddsModel(w.card, { smileGate, ...readsOf(w.cardX), now: { day: "2026-12-18", px: w.last, at: Date.parse("2026-12-18T22:30:00Z") }, ...more });
const chance = (m, s, K) => (inside(m, s, K) ? pct(above(m, s, K)) : "—");

function seen(r) {
  const T = r.texts(), L = r.api.state().layout, at = T.findIndex((t) => /(^|\s)at or above$/i.test(t.text)), out = { when: at > 0 ? T[at - 1].text : null, rungs: [], tags: [], report: T.find((t) => /^Report /.test(t.text)) || null, all: T.map((t) => t.text), T, L };
  T.forEach((t, i) => {
    const q = T[i + 1];
    if (t.x < L.x1 && /^[\d.,]+$/.test(t.text) && q && /%$/.test(q.text) && q.y === t.y) out.rungs.push({ price: t.text, p: q.text, y: t.y, x: t.x, gap: q.x - t.x - t.w, col: t.x + t.w, end: q.x + q.w });
    if (t.x > L.x1 + 20 && /%$|^—$/.test(t.text)) { const name = T[i + 1], lone = !!name && /^[\d.,]+$/.test(name.text); if (name && (lone || T[i + 2])) out.tags.push({ name: lone ? "" : name.text, price: lone ? name.text : T[i + 2].text, p: t.text }); }
  });
  return out;
}
const film = (r) => { const q = r.ink().find((i) => i.t === "image"); return q && { ...q.img.image, a: q.a, clip: q.clip, alpha: (c, y) => q.img.image.data[4 * (y * q.img.image.width + c) + 3] }; };

const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
function beside(r) {
  const f = film(r), [, sy, , sh, x0, y0, w, h] = f.a, base = r.rgb(r.tokens["--lx-void"]), white = r.rgb(r.tokens["--white"]), all = r.ink(), out = [];
  all.forEach((t, i) => {
    if (t.t !== "text" || !/\d/.test(t.text) || t.x > x0 + w || t.x + t.w < x0 || t.y < y0 || t.y > y0 + h) return;
    let a = 0;
    for (let x = Math.max(x0, t.x); x < Math.min(x0 + w, t.x + t.w); x += 2) for (let y = t.y - 5; y <= t.y + 5; y++) a = Math.max(a, f.alpha(Math.min(f.width - 1, Math.floor(((x - x0) / w) * f.width)), Math.min(f.height - 1, Math.max(0, Math.floor(sy + ((y - y0) / h) * sh)))) / 255);
    const q = all[i - 1], dark = q && q.t === "halo" && q.text === t.text && q.x === t.x && q.y === t.y && q.lw >= 3 ? 1 - q.alpha : 1, bg = base.map((b, k) => b + (white[k] - b) * a * dark);
    out.push((lum(r.rgb(t.c)) + 0.05) / (lum(bg) + 0.05));
  });
  return out;
}

async function battery(files = {}, only = null) {
  const bad = [], rule = (name, fn) => { let pass = false; try { pass = fn() === true; } catch (e) { if (process.env.WHY) console.log("  !", name, e.message); pass = false; } if (!pass) bad.push(name); };
  const open = async (w, more = {}) => chartRig({ files, layers: LAYERS, bars: w.bars, answers: { "/api/flows/odds": w.bounds }, card: w.card, cardX: w.cardX, levels: w.levels, now: w.now, ...more });
  const run = async (group, f) => { if (only && !only.includes(group)) return; try { await f(); } catch (e) { bad.push(group + " ran to its end: " + String(e.message).slice(0, 120)); } };

  await run("read", async () => {
    const w = world("report"), r = await open(w, { expiry: "2027-01-29" }), s = seen(r), m = truth(w), n = 27, H = horizonOf(m, "2027-01-29");
    rule("THE COLUMN OF CHANCES NAMES ITS DATE, AND THE DATE IS THE PANEL'S OWN", () => s.when === "Jan 29" && s.all.includes("Implied finish at or above") && r.events.filter((e) => e[0] === "ft:expiry").length === 0);
    rule("EACH LEVEL AND THE LAST PRICE CARRY THE CHANCE OF A FINISH AT OR ABOVE THEM ON THAT DATE", () => s.tags.length === 4 && w.levels.every((l) => s.tags.some((t) => t.name === l.label && t.price === px(l.px) && t.p === chance(m, H.s, l.px))) && s.tags.some((t) => t.name === "" && t.price === px(w.last) && t.p === chance(m, H.s, w.last)));
    rule("THE MIDDLE LINE IS THE STRONGEST AND THE OUTER TWO THE FAINTEST, AND ALL ARE SEEN", () => { const five = r.ink().filter((q) => q.t === "line" && q.p.length > 3 && near(q.p.at(-1)[0], x(r, n), 0.6)).map((q) => q.alpha); return five.length === 5 && five[2] >= 0.9 && five[1] < five[2] && five[0] < five[1] && five[0] === five[4] && five[1] === five[3] && five[0] >= 0.35; });
    rule("FIVE LINES END THERE, EACH WITH ITS PRICE AND ITS OWN CHANCE", () => JSON.stringify(s.rungs.map((g) => [g.price, g.p])) === JSON.stringify(ODDS.LINES.map((p) => [px(quantile(m, H.s, 1 - p)), pct(p)])));
    rule("PRICES AND CHANCES STAND IN TWO COLUMNS WITH ROOM BETWEEN THEM", () => s.rungs.every((g) => g.gap >= 8 && near(g.end, s.rungs[0].end, 0.01) && near(g.col, s.rungs[0].col, 0.01)));
    rule("A LABEL OVER THE LIGHT STANDS ON THE OUTER SIDE OF ITS LINE AND ENDS AT THE DATE", () => s.rungs.every((g) => { const out = Number(g.p.slice(0, -1)) > 50 ? g.y - Y(r, Number(g.price)) : Y(r, Number(g.price)) - g.y; return near(out, 8, 7) && g.end <= s.L.x1; }));
    rule("AND NO LINE RUNS THROUGH THE FIGURES THAT NAME IT", () => { const five = lines(r, x(r, n)); return five.length === 5 && s.rungs.every((g, k) => !struck(five[k], [g.x, g.y - 4.5, g.end, g.y + 4.5])); });
    const stands = (at) => r.ink().filter((q) => q.t === "line" && q.p.length === 2 && q.p[0][0] === q.p[1][0] && near(q.p[0][0], at, 1.01)).length;
    rule("THE HAIRLINE AND ITS DATE STAND ON THAT DATE'S OWN SLOT, AND THE REPORT WHERE ITS SESSION STARTS", () => { const named = s.T.filter((t) => t.text === "Jan 29" && t.y > s.L.price.y1); return stands(x(r, n)) >= 2 && named.length === 1 && named[0].x <= x(r, n) && x(r, n) <= named[0].x + named[0].w && stands(x(r, m.report.session) - r.api.scene().px / 2) >= 1 && stands(x(r, m.report.session + 1) - r.api.scene().px / 2) === 0 && day(m.dates[m.report.session]) === "Jan 27"; });
    rule("THE REPORT'S LINE RUNS THE HEIGHT OF THE LIGHT AND BREAKS FOR THE FIGURES IT WOULD STRIKE", () => { const at = x(r, m.report.session) - r.api.scene().px / 2, own = r.ink().filter((q) => q.t === "line" && q.p.length === 2 && q.p[0][0] === q.p[1][0] && near(q.p[0][0], at, 1.01)).map((q) => [q.p[0][1], q.p[1][1]]), met = s.rungs.filter((g) => g.x < at && at < g.end); return met.length === 5 && own.length >= 4 && Math.min(...own.map((q) => q[0])) <= s.L.price.y0 + 17 && Math.max(...own.map((q) => q[1])) >= s.L.price.y1 - 17 && met.every((g) => own.every(([a, b]) => b <= g.y - 6 || a >= g.y + 6)); });
    rule("THE HEADING PARTS THE DATE FROM THE WORDS BEFORE IT, AS THE RAIL'S HEADINGS DO", () => { const T = s.T, i = T.findIndex((t) => t.text === "Implied finish at or above"), dot = T.find((t) => t.text === "·" && t.y === T[i].y); return !!dot && dot.x >= T[i].x + T[i].w && dot.x + dot.w <= T[i - 1].x + 0.5; });
    rule("THE REPORT IS NAMED UNDER THE LIGHT WITH ITS DATE AND WHAT IS NOT CONFIRMED", () => s.report.text === "Report Jan 27, est." && !s.all.includes("no separate move") && s.report.y > s.L.price.y1 && s.report.y < s.L.vol.y1);
    rule("THE LIGHT IS A THIRD OF THE PLOT AT 1440 AND THE CANDLES KEEP FIVE WEEKS", () => { const v = r.api.state().view, share = (v.to - 260) / (v.to - v.from); return share >= 0.33 && 260 - v.from >= 26 && v.to === 260 + n; });
    rule("NO SENTENCE OF A LACK STANDS WHERE THERE IS A FIELD", () => r.host.querySelector(".fb-lack") === null);
    rule("A FIGURE OVER THE LIGHT KEEPS 4.5 TO 1 BESIDE ITS LETTERS", () => { const all = beside(r); return all.length >= 10 && all.every((v) => v >= 4.5); });
    rule("WHAT IS SPOKEN HOLDS THE LEVELS TOO", () => { const said = r.canvas.getAttribute("aria-label"); return w.levels.every((l) => said.includes(l.label + " " + px(l.px) + ", " + chance(m, H.s, l.px))) && said.includes("read on Jan 29"); });
    rule("NOTHING FAILED AND NOTHING IS ASKED FOR BEFORE A READER ASKS", () => r.errors.length === 0 && !r.asked.some((u) => u.includes("/api/flows/odds")));
    const L = s.L, X = (i) => (i + 0.5 - r.api.state().view.from) * r.api.scene().px;
    await r.point(X(260 + 21), 150);
    const fr = r.api.scene(), v = fr.dom[1] - ((150 - L.price.y0) / (L.price.y1 - L.price.y0)) * (fr.dom[1] - fr.dom[0]), at22 = above(m, 22, v);
    await r.settle(20); await r.point(X(260 + 21), 150.0001);
    const wide = wholeRange(rangeAt(w.bounds, "2027-01-22", v * Math.exp(-m.read.move), w.card.engine.expiries[1].forward.D));
    rule("THE READING GIVES THE HOVERED DATE, PRICE AND CHANCE, AND WHAT THE QUOTES ALLOW", () => r.read() === `Jan 2222 sessions${px(v)}${pct(at22)} finish at or abovequotes ${wide.lo} to ${wide.hi}${100 - parseInt(pct(at22), 10)}% below` && at22 >= wide.lo / 100 && at22 <= wide.hi / 100);
    rule("ONE REQUEST BRINGS THE QUOTES' RANGES", () => r.asked.filter((u) => u.startsWith("/api/flows/odds?t=SYA")).length === 1);
    rule("NOTHING OF THE AXIS SHOWS UNDER THE CROSSHAIR'S PLATE", () => { const T = r.texts(), own = T.find((t) => t.x > L.x1 && t.text === px(v)); return !!own && T.filter((t) => t.x > L.x1 && Math.abs(t.y - own.y) <= 16).length === 2; });
    rule("THE FIVE LABELS STEP ASIDE FOR THE CROSSHAIR AND ITS DATE COVERS NO OTHER HALFWAY", () => { const T = r.texts(), tag = T.find((t) => t.text === "Jan 22, 2027"); return seen(r).rungs.length === 0 && !!tag && T.every((t) => t === tag || Math.abs(t.y - tag.y) > 4 || t.x + t.w < tag.x - 6 || t.x > tag.x + tag.w + 6); });
    rule("BOTH PLATES OF THE CROSSHAIR ARE LAID ON THE OPAQUE GROUND FIRST", () => { const all = r.ink().filter((q) => q.t === "rect"), ground = r.tokens["--surface-1"], soft = r.tokens["--label-2"], pairs = all.filter((q, i) => i && q.c === soft && all[i - 1].c === ground && JSON.stringify(q.r) === JSON.stringify(all[i - 1].r)); return pairs.length === 2 && pairs.some((q) => q.r[0] > L.x1) && pairs.some((q) => q.r[1] > L.vol.y1); });
    rule("ITS DATE LINE STANDS CLEAR OF THE HEADING ABOVE THE LIGHT AND OF THE WORDS UNDER IT", () => { const at = Math.round(X(260 + 21)) + 0.5, own = r.ink().filter((q) => q.t === "line" && q.dash && q.dash.length === 2 && q.dash[0] === 4 && q.p.length === 2 && q.p[0][0] === at && q.p[1][0] === at).map((q) => [q.p[0][1], q.p[1][1]]), T = r.texts(), words = T.filter((t) => t.y < L.price.y0 || (t.y > L.price.y1 && t.y < L.vol.y1)); return own.length === 2 && own[0][0] === L.price.y0 && own[0][1] === L.price.y1 && own[1][1] === L.vol.y1 && words.some((t) => /^Report/.test(t.text)) && words.every((t) => own.every(([a, b]) => b <= t.y - 5 || a >= t.y + 5)); });
    rule("THE SHAPE IS FILLED BRIGHTER FROM ITS PRICE UP, WHICH IS THE CHANCE THE READING GIVES", () => { const two = r.ink().filter((q) => q.t === "shape" && q.p.length > 20), mean = (q) => q.p.reduce((a, [, y]) => a + y, 0) / q.p.length, hot = two.reduce((a, q) => (q.alpha > a.alpha ? q : a), two[0]), dim = two.find((q) => q !== hot); return two.length === 2 && hot.alpha > 2 * dim.alpha && mean(hot) < mean(dim) && Math.max(...hot.p.map(([, y]) => y)) <= 151 && Math.min(...dim.p.map(([, y]) => y)) >= 149; });
    const outline = () => r.ink().filter((q) => q.t === "line" && q.p.length > 100).at(-1).p.map(([x]) => x), near22 = Math.round(X(260 + 21)) + 0.5, was = outline().map((v) => Math.abs(v - near22));
    await r.point(X(260 + 4), 150);
    rule("MOVED TO ANOTHER DATE IT IS THAT DATE'S SHAPE", () => { const at = Math.round(X(260 + 4)) + 0.5, now = outline().map((v) => Math.abs(v - at)); return Math.max(...now.map((v, i) => Math.abs(v - was[i]))) > 6; });
    await r.point(X(260 + 17), L.vol.y1 - 4);
    rule("OFF THE PRICES THE READING SAYS WHERE HALF OF THAT DATE'S FINISHES LIE", () => r.read() === `Jan 1518 sessionshalf within ${px(quantile(m, 18, 0.25))} to ${px(quantile(m, 18, 0.75))}`);
    await r.point(X(260 + 21), 150);
    rule("THE CROSSHAIR'S PRICE LINE STOPS AT THE AXIS", () => { const flat = r.ink().filter((q) => q.t === "line" && q.p.length === 2 && q.p[0][1] === q.p[1][1] && near(q.p[0][1], 150.5, 0.6)); return flat.length > 0 && flat.every((q) => Math.max(q.p[0][0], q.p[1][0]) <= L.x1); });
    rule("THE HEADING, EVERY LEVEL AND THE PRICE UNDER THE POINTER SPEAK OF THE POINTER'S OWN DATE, AS THE READING DOES", () => { const q = seen(r), own = r.texts().find((t, i, all) => t.text === px(v) && all[i + 1] && all[i + 1].y === t.y && /%$/.test(all[i + 1].text)), all = r.texts(); return q.when === "Jan 22" && !!own && all[all.indexOf(own) + 1].text === pct(at22) && r.read().includes(px(v) + pct(at22)) && q.tags.length >= 2 && q.tags.filter((t) => t.price !== px(v)).every((t) => t.p === chance(m, 22, Number(t.price))) && chance(m, 22, w.levels[0].px) !== chance(m, H.s, w.levels[0].px); });
    const crossed = [], named = [];
    for (const [expiry, more] of [["2027-01-22", {}], ["2027-01-15", { box: [460, 300] }], ["2027-01-15", { cookie: "fx_bars=" + encodeURIComponent("1w|0|") }]]) {
      const c = await open(w, { expiry, ...more }), st = c.api.state(), Lc = st.layout, bars = st.n; let seenAny = 0;
      for (let at = bars; at < Math.floor(st.view.to); at++) {
        await c.point((at + 0.5 - st.view.from) * c.api.scene().px, 0.4 * Lc.price.y0 + 0.6 * Lc.price.y1);
        const outline = c.ink().filter((q) => q.t === "line" && q.p.length > 100).at(-1), figures = c.texts().filter((t) => t.x < Lc.x1 - 1 && t.y > Lc.price.y0 && t.y < Lc.price.y1 && /^\d+%$|^\d[\d.,]+$/.test(t.text)); seenAny += figures.length;
        if (outline && figures.some((t) => struck(outline.p, [t.x - 1, t.y - 5, t.x + t.w + 1, t.y + 5]))) crossed.push([expiry, bars, Lc.W, at - bars]);
      }
      named.push(seenAny);
    }
    rule("THE SHAPE UNDER THE POINTER NEVER RUNS THROUGH THE CHANCES, WHICHEVER SIDE IT STANDS ON", () => { if (process.env.WHY) console.log("  ", JSON.stringify(crossed), JSON.stringify(named)); return crossed.length === 0 && named.every((k) => k > 9); });
    rule("THE SHAPE UNDER THE CROSSHAIR IS THAT DATE'S OWN DENSITY", () => { const shape = r.ink().filter((q) => q.t === "line" && q.p.length > 100).at(-1), x0 = Math.round(X(260 + 21)) + 0.5, top = Math.max(...shape.p.map(([x]) => Math.abs(x - x0))), f = (y) => { const K = fr.dom[1] - ((y - L.price.y0) / (L.price.y1 - L.price.y0)) * (fr.dom[1] - fr.dom[0]); return density(m, 22, K) * K; }, peak = Math.max(...shape.p.map(([, y]) => f(y))); return shape.p.every(([x, y]) => near(Math.abs(x - x0) / top, f(y) / peak, 0.03)); });
    await r.point(X(260 + 14), 150);
    rule("A DATE WITH NO EXPIRY OF ITS OWN HAS A CHANCE, NO QUOTES, AND THE WORD FOR IT", () => /finish at or aboveinterpolated\d+% below$/.test(r.read()) && !/quotes/.test(r.read()));
    await r.leave();
    rule("BACK ON THE CANDLES THE READING IS THE LAST BAR'S AND THE COLUMN IS THE PANEL'S", () => /^Dec 18, 2026O/.test(r.read()) && seen(r).when === "Jan 29" && seen(r).tags.find((t) => t.name === "Call").p === chance(m, H.s, w.levels[0].px));
  });

  await run("light", async () => {
    const w = world("skew"), r = await open(w, { expiry: "2027-01-15" }), m = truth(w), f = film(r), L = r.api.state().layout, fr = r.api.scene(), slots = r.api.state().view.to - 260, now = (260 - 0.5 - r.api.state().view.from) * fr.px;
    const lo = f.a, rowOf = (K, sess) => { const y = L.price.y0 + ((fr.dom[1] - K) / (fr.dom[1] - fr.dom[0])) * (L.price.y1 - L.price.y0); return Math.round(((y - L.price.y0) / (L.price.y1 - L.price.y0)) * f.a[3] + f.a[1]); }, colOf = (s) => Math.min(f.width - 1, Math.floor((s / slots) * f.width - 0.5));
    rule("THE LIGHT STARTS AT THE LAST CLOSE AND NOTHING OF IT LIES ON THE CANDLES", () => near(lo[4], now, 0.01) && near(lo[4] + lo[6], (260 - 0.5 + slots - r.api.state().view.from) * fr.px, 0.01) && lo[5] === L.price.y0);
    rule("BRIGHTNESS FOLLOWS THE DENSITY OF ITS OWN DATE", () => [6, 12, 18].every((s) => { const c = colOf(s), K = [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => quantile(m, s, p)), a = K.map((k) => f.alpha(c, rowOf(k))), d = K.map((k) => density(m, s, k) * k); return d.every((x, i) => d.every((y, j) => !(x > 1.05 * y) || a[i] > a[j])); }));
    rule("AND DIMS AS THE DATES GO OUT", () => { const peak = (s) => f.alpha(colOf(s), rowOf(quantile(m, s, 0.5))); return peak(2) > peak(6) && peak(6) > peak(12) && peak(12) > peak(18) && peak(18) > 60 && peak(18) < 135; });
    rule("IT IS ONE FIELD: NO COLUMN IS DARK BETWEEN TWO LIT ONES", () => { const row = rowOf(quantile(m, 9, 0.5)); for (let c = 2; c < colOf(20); c++) if (Math.abs(f.alpha(c, row) - (f.alpha(c - 1, row) + f.alpha(c + 1, row)) / 2) > 9) return false; return f.width >= 2 * slots; });
    rule("PAST THE DATE READ IT FADES OUT BEFORE THE EDGE", () => { const row = rowOf(quantile(m, 27, 0.5)); return f.alpha(f.width - 1, row) < 12 && f.alpha(colOf(20), row) > 40; });
    rule("AT THE TOP AND FOOT OF THE PLOT IT DISSOLVES, AND IS NOT CUT", () => { const all = r.ink(), at = all.findIndex((q) => q.t === "image"), two = all.filter((q) => q.t === "rect" && q.op === "destination-out"); return two.length === 2 && two.every((q) => near(q.r[0], lo[4], 0.01) && near(q.r[2], lo[6], 0.01) && q.r[3] >= 12 && q.r[3] <= 30 && all.indexOf(q) > at && q.c.stops[0][1] !== "transparent" && q.c.stops[1][1] === "transparent" && all.slice(all.indexOf(q) + 1).some((z) => z.t === "line" && z.p.length > 6)) && two[0].c.at[1] === L.price.y0 && two[1].c.at[1] === L.price.y1 && two[0].c.at[3] > L.price.y0 && two[1].c.at[3] < L.price.y1 && all.filter((q) => q.t === "rect" && q.op && q.op !== "destination-out").every((q) => q.op === "source-over"); });
    rule("ITS COLOUR IS THE DESIGN'S WHITE", () => { const [a, b, c] = r.rgb(r.tokens["--white"]); return f.data[0] === a && f.data[1] === b && f.data[2] === c; });
    const t = world("skew", { change: (c) => { c.engine.expiries[1].smile.kq = [-0.09, 0.085]; }, levels: [{ kind: "call_wall", label: "Call", px: 160 }, { kind: "put_wall", label: "Put", px: 135 }] }), q = await open(t, { expiry: "2027-01-15" }), g = film(q), mt = truth(t);
    rule("PAST THE LAST QUOTED STRIKE THE LIGHT IS DIMMED", () => { const K = quantile(mt, 18, 0.5) * Math.exp(0.12), c = colOf(18), row = (h, x) => Math.round(((x.dom[1] - K) / (x.dom[1] - x.dom[0])) * h.a[3] + h.a[1]); return g.alpha(c, row(g, q.api.scene())) < 0.5 * f.alpha(c, row(f, fr)); });
    const edge = truth(w), slim = world("skew", { change: (c) => { c.engine.expiries[0].smile.kq = [Math.log(quantile(edge, 8, 0.25) / Math.exp(edge.lnF[8])) - 0.004, Math.log(quantile(edge, 8, 0.75) / Math.exp(edge.lnF[8])) + 0.004]; } }), sq = await open(slim, { expiry: "2027-01-15" }), sf = film(sq), ms = truth(slim), sfr = sq.api.scene(), at = (h, fx, s, K) => h.alpha(colOf(s), Math.min(h.height - 1, Math.max(0, Math.round(((fx.dom[1] - K) / (fx.dom[1] - fx.dom[0])) * h.a[3] + h.a[1]))));
    rule("NOWHERE IS THE LIGHT WHOLE WHERE THE READING HAS NO CHANCE, BETWEEN TWO EXPIRIES EITHER", () => { let seenDim = 0; for (let s = 2; s <= 18; s++) for (const side of [-1, 1]) for (const z of [1.3, 1.6]) { const K = quantile(ms, s, 0.5) * Math.exp(side * z * spreadAt(ms, s)); if (inside(ms, s, K)) continue; const [a, b] = quoted(ms, s), off = Math.max(a - K, K - b) / (K * spreadAt(ms, s)); if (off < 0.45) continue; const was = at(f, fr, s, K); if (was < 16) continue; seenDim++; if (at(sf, sfr, s, K) > 0.62 * was) return false; } return seenDim >= 12; });
    rule("AND ITS EDGE DOES NOT JUMP WHERE A NARROW EXPIRY STANDS BESIDE A WIDE ONE", () => { const near9 = (h, fx) => { let worst = 0; for (let c = colOf(4); c < colOf(19); c++) for (let r = 0; r < h.height; r += 3) worst = Math.max(worst, Math.abs(h.alpha(c, r) - h.alpha(c + 1, r))); return worst; }; if (process.env.WHY) console.log("   jump", near9(sf, sfr), "of the whole field", near9(f, fr)); return near9(sf, sfr) <= 14; });
    const s = seen(q), own = t.card.engine.expiries[1], ends = own.smile.kq.map((k) => own.forward.F * Math.exp(k));
    rule("THE LAST QUOTE STANDS WHERE FIVE PER CENT WOULD BE, WITH ITS OWN STRIKE AND CHANCE", () => { const top = s.rungs[0], low = s.rungs.at(-1), notes = s.T.filter((x) => x.text === "last quote").map((x) => x.y).sort((a, b) => a - b); return near(Number(top.price), ends[1], 0.006) && near(Number(low.price), ends[0], 0.006) && top.p === pct(above(mt, 18, ends[1])) && low.p === pct(above(mt, 18, ends[0])) && top.p !== "5%" && low.p !== "95%" && notes.length === 2 && near(top.y - notes[0], 13, 0.01) && near(notes[1] - low.y, 13, 0.01) && !seen(r).all.includes("last quote"); });
    rule("A LEVEL PAST THE QUOTES HAS NO CHANCE", () => { const call = s.tags.find((x) => x.name === "Call"), lv = t.levels[0]; return !inside(mt, 18, lv.px) && call.p === "—" && s.tags.find((x) => x.name === "").p !== "—"; });
    rule("THE SCALE REACHES A THIRD OF THE QUOTED RANGE PAST THE LAST QUOTES, NOT AS FAR AS A TAIL NOBODY QUOTED", () => { const [lo, hi] = q.api.scene().dom, w0 = ends[1] - ends[0]; return lo < ends[0] - 0.3 * w0 && hi > ends[1] + 0.3 * w0 && lo > ends[0] - 0.6 * w0 && hi < ends[1] + 0.6 * w0; });
    const met = await open(world("skew", { change: (c) => { c.engine.expiries[1].smile.kq = [-0.09, 0.0565]; } }), { expiry: "2027-01-15" }), sm = seen(met);
    rule("A LAST QUOTE A HAIR FROM A LINE STANDS FOR BOTH", () => sm.rungs.length === 4 && new Set(sm.rungs.map((g) => g.p)).size === 4 && sm.all.filter((x) => x === "last quote").length === 2);
    const thin = await open(world("skew", { change: (c) => { const e = c.engine.expiries[1].smile; e.kq = [-0.065, 0.06]; e.params.b *= 1.6; } }), { expiry: "2027-01-15" });
    const fell = world("skew", { change: (c) => { c.engine.expiries[1].smile.kq = [-0.075, 0.07]; } }), steep = await open({ ...fell, bars: (tf) => { const p = copy(fell.bars(tf)); for (const k of ["o", "h", "l", "c"]) p[k] = p[k].map((v, i) => v * (1 + 0.006 * (p.n - 1 - i))); return p; } }, { expiry: "2027-01-15" });
    rule("WHERE THE LINES LIE CLOSE ONLY THE LABELS THAT FIT ARE SET, EACH BESIDE ITS OWN LINE", () => { const q = seen(steep), all = steep.api.layer().state().rungs, ys = all.map((g) => Y(steep, g.px)), date = x(steep, 18); return ys.some((v, i) => i && v - ys[i - 1] < 11) && q.rungs.length >= 3 && q.rungs.length < all.length && q.rungs[0].p === pct(all[0].p) && q.rungs.at(-1).p === pct(all.at(-1).p) && q.rungs.some((g) => g.p === "50%") && q.rungs.every((g) => near(Math.abs(Y(steep, Number(g.price)) - g.y), g.x > date ? 0 : 8, 4)); });
    rule("AND A CURVE QUOTED ONLY NEAR THE MONEY DOES NOT STRETCH THE CHART", () => { const [lo, hi] = thin.api.scene().dom; return !!film(thin) && hi / lo < 1.42; });
    rule("NO LINE IS DRAWN WHERE ITS PRICE IS NOT QUOTED", () => { const x18 = (260 + 17.5 - q.api.state().view.from) * q.api.scene().px, lines = q.ink().filter((i) => i.t === "line" && i.p.length > 6 && near(i.p.at(-1)[0], x18, 0.6)); return lines.length === 3; });
    rule("WHAT IS SPOKEN GIVES NO NINE TENTHS WHERE THE QUOTES DO NOT REACH THEM, AND NAMES THE DATE READ", () => { const cut = q.canvas.getAttribute("aria-label"), full = r.canvas.getAttribute("aria-label"); return /read on Jan 15\./.test(cut) && /Half of it lies between/.test(cut) && !/Nine tenths/.test(cut) && /read on Jan 15\./.test(full) && full.includes(`Nine tenths lie between ${px(quantile(m, 18, 0.05))} and ${px(quantile(m, 18, 0.95))}.`); });
    rule("UNDER THE AXIS THE DATE STANDS AT THE DATE READ, NOT AT THE LIGHT'S END", () => { const T = r.texts().filter((t) => t.y > L.vol.y1), own = T.find((t) => t.text === "Jan 15"); return !!own && near(own.x + own.w / 2, x(r, 18), 1) && !T.some((t) => t.text === day(m.dates[26])); });
    await q.point(x(q, 18), s.L.price.y0 + 3);
    rule("THE READING SAYS SO TOO", () => /past the last quoted strike$/.test(q.read()) && !/%/.test(q.read()));
    rule("AND THE PLATE BESIDE THE CROSSHAIR'S PRICE HAS A DASH", () => { const T = q.texts(), i = T.findIndex((z) => z.x > s.L.x1 && z.x < s.L.x1 + 20 && q.read().includes(z.text)); return i >= 0 && T[i + 1].y === T[i].y && T[i + 1].text === "—"; });
    await q.tap(x(q, 18), s.L.price.y0 + 3); await q.leave();
    rule("PINNED THERE, NEITHER THE AXIS NOR WHAT IS ANNOUNCED CLAIMS A CHANCE", () => { const at = Number(/pin=([\d.]+)/.exec(q.hash())[1]), tag = seen(q).tags.find((z) => z.price === px(at)); return !!tag && tag.p === "—" && q.said.at(-1) === `${px(at)} pinned. It is past the last quoted strike.`; });
    await q.press("Escape");
    const pair = world("skew"), eTwo = pair.card.engine.expiries[1]; eTwo.T = 28 / 365; eTwo.smile = { method: "mixture", params: { J: 0.13, sigmaD: 0.25 }, n: 21, dk: 0.02, rmseIvPts: 0.4, kq: [-0.35, 0.35] };
    const both = await open(pair, { expiry: "2027-01-15" }), mb = truth(pair), bf = film(both), bfr = both.api.scene(), hump = [-0.13, 0, 0.13].map((k) => Math.exp(mb.twos[0].lnF + k));
    rule("AN EXPIRY FITTED WITH TWO OUTCOMES SHOWS TWO HUMPS IN ITS OWN LIGHT, AND THE DAYS BESIDE IT ONE", () => { const [low, mid, high] = hump.map((K) => at(bf, bfr, 18, K)), [l0, m0, h0] = hump.map((K) => at(bf, bfr, 16, K)); return density(mb, 18, hump[0]) > density(mb, 18, hump[1]) && low > mid + 8 && high > mid + 8 && m0 > l0 && m0 > h0; });
    await both.point(x(both, 18), 150);
    rule("AND TWO IN THE SHAPE UNDER THE CROSSHAIR, AS ITS CHANCES HAVE", () => { const Lb = both.api.state().layout, shape = both.ink().filter((z) => z.t === "line" && z.p.length > 100).at(-1), x0 = Math.round(x(both, 18)) + 0.5, wide = shape.p.map(([a]) => Math.abs(a - x0)), rowAt = (K) => Math.round(Y(both, K) - Math.ceil(Lb.price.y0)); return wide[rowAt(hump[0])] > wide[rowAt(hump[1])] + 1 && wide[rowAt(hump[2])] > wide[rowAt(hump[1])] + 1; });
    const cell = (r2) => { r2.ctl.children.at(-1).fire("click"); return r2.host.querySelectorAll('[data-t="levels"] tr').map((tr) => tr.children.map((c) => c.textContent)); };
    rule("THE DATA TABLE HOLDS THE LEVELS, WITH A DASH AND ITS REASON WHERE NONE IS QUOTED", () => { const rows = cell(q); return rows.length === 3 && rows[0].join() === "Level,Price,Finish at or above" && rows[1].join() === `Call,${px(t.levels[0].px)},—` && rows[2].join() === `Put,${px(t.levels[1].px)},${chance(mt, 18, t.levels[1].px)}` && /A dash is past the last quoted strike\./.test(q.host.querySelector(".fb-far").textContent); });
    rule("AND EVERY DATE'S FIVE PRICES", () => { const rows = r.ctl.children.at(-1).fire("click") || r.host.querySelectorAll('[data-t="odds"] tr').map((tr) => tr.children.map((c) => c.textContent)); return rows.length === slots + 1 && rows[18][0] === "Jan 15" && rows[18].slice(1).join() === ODDS.LINES.map((p) => px(quantile(m, 18, 1 - p))).join(); });
  });

  await run("states", async () => {
    const none = world("flat", { change: (c) => { for (const e of c.engine.expiries) e.smile.kq = [-0.004, 0.004]; } }), r = await open(none, { expiry: "2027-01-15" }), b = r.pick("odds");
    rule("A NAME WITH NO FIELD KEEPS ITS CANDLES AND SAYS WHY IN ONE SENTENCE", () => r.api.layer().ahead() === null && !film(r) && r.api.state().view.to === 263 && b.getAttribute("aria-disabled") === "true" && /^[A-Z][^.]{20,110}\.$/.test(b.title) && b.title.split(" ").length <= 16 && r.errors.length === 0 && r.host.querySelector(".fb-lack").textContent === "Odds: " + b.title[0].toLowerCase() + b.title.slice(1));
    rule("AND ITS POPOVER GIVES THE SAME REASON, AND EACH REASON ONCE WITH EVERY EXPIRY IT LEAVES OUT", () => { const d = r.api.layer().info.build(), days = none.card.engine.expiries.map((e) => e.expiry); return d.title === "Odds" && d.lead === b.title && d.sections.map((x) => x.title).join() === "Left out" && d.sections[0].lines.join("|") === "Its quotes do not reach across its own middle half: " + days.map((iso) => ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][iso.slice(5, 7) - 1] + " " + Number(iso.slice(8))).join(", ") + "."; });
    const lost = await open(world("flat"), { layers: LAYERS.map((l) => ({ ...l, lost: "x" })) }), early = lost.pick("odds").getAttribute("aria-disabled");
    rule("THE CANDLES DO NOT WAIT FOR A FILE THAT IS LATE", () => lost.api.scene() !== null && lost.canvas.clears > 0 && early === null);
    await lost.settle(8200);
    rule("A FILE THAT NEVER COMES LEAVES THE SAME SWITCH, OFF, AND IT SAYS SO", () => lost.pick("odds").getAttribute("aria-disabled") === "true" && lost.pick("odds").title === "x" && lost.host.querySelector(".fb-lack").textContent === "Odds: x" && lost.pick("odds").textContent === "Odds");
    const dark = await open(world("flat"), { cookie: "fx_bars=" + encodeURIComponent("1d|0|sma:20|0"), expiry: "2027-01-15" });
    rule("TURNED OFF, NOTHING OF IT IS LOADED OR DRAWN AND THE CHART IS THE OLD ONE", () => dark.api.layer() === null && !film(dark) && dark.win.FlowsQuant.odds === undefined && dark.pick("odds").getAttribute("aria-pressed") === "false" && dark.api.state().view.to === 263);
    dark.pick("odds").fire("click"); await dark.settle(900);
    rule("AND ONE PRESS BRINGS IT, WITH THE COOKIE BACK TO WHAT IT WAS", () => !!film(dark) && dark.pick("odds").getAttribute("aria-pressed") === "true" && decodeURIComponent(dark.cookie()) === "fx_bars=1d|0|sma:20");
    dark.pick("odds").fire("click"); await dark.settle(50);
    rule("A SECOND PRESS KEEPS IT OFF", () => !film(dark) && decodeURIComponent(dark.cookie()) === "fx_bars=1d|0|sma:20|0");
    const small = await open(world("flat"), { cookie: "fx_bars=" + encodeURIComponent("15m|0|"), expiry: "2027-01-15" });
    rule("ON A SIZE UNDER ONE HOUR IT IS NOT LOADED AND THE SWITCH SAYS WHICH SIZES HAVE IT", () => small.win.FlowsQuant.odds === undefined && small.pick("odds").title === "One hour and longer sizes only." && small.pick("odds").getAttribute("aria-disabled") === "true");
    const hourOf = async (shift, ahead = 0) => {
      const w = world("flat", { ahead }), was = w.bars("1h"), r = await open({ ...w, bars: (tf) => (tf === "1h" ? { ...was, t: was.t.map((t) => t + shift) } : w.bars(tf)) }, { cookie: "fx_bars=" + encodeURIComponent("1h|1|"), expiry: "2027-01-15" }), n = was.n, view = r.api.state().view;
      const at = async (j) => { await r.point((n + j + 0.5 - view.from) * r.api.scene().px, 150); return r.read(); };
      return { r, first: await at(0), last: await at(17), ahead: view.to - n, on: r.pick("odds").getAttribute("aria-pressed") };
    };
    const day1 = await open(world("flat"), { expiry: "2027-01-15" }), saidOf = (r) => /The market-implied field.*?\. Its middle is [^ ]+/.exec(r.canvas.getAttribute("aria-label"))[0], own = await hourOf(0), late = await hourOf(3 * 86400 + 14400, 1);
    rule("ON HOURLY BARS THE SAME FIELD STANDS AHEAD OF THE PRICE, one step a session, and names the same middle as the daily chart", () => own.on === "true" && own.ahead === day1.api.state().view.to - world("flat").bars("1d").n && saidOf(own.r) === saidOf(day1) && /^Dec 211 session/.test(own.first) && /^Jan 1518 sessions/.test(own.last));
    rule("A BAR AFTER MIDNIGHT IN LONDON STILL BELONGS TO THE SESSION THAT ENDED, so the next session is not skipped", () => late.on === "true" && /^Dec 221 session/.test(late.first));
    const week = await open(world("skew"), { cookie: "fx_bars=" + encodeURIComponent("1w|0|"), expiry: "2027-02-19" }), mw = truth(world("skew")), sw = seen(week);
    await week.point((110 + 8 + 0.5 - week.api.state().view.from) * week.api.scene().px, 150); const far41 = week.read(); await week.leave();
    rule("ON WEEKLY BARS THE READING STILL COUNTS SESSIONS", () => /^Feb 1941 sessions/.test(far41));
    const bare = await open(world("flat", { change: (c) => { for (const e of c.engine.expiries) e.smile.kq = [-0.004, 0.004]; } }), { expiry: "2027-01-15", hash: "#pin=150" });
    rule("A PRICE IN THE ADDRESS OF A NAME WITH NO FIELD PUTS NOTHING ON THE CHIPS", () => bare.events.filter((e) => e[0] === "ft:odds").at(-1)[1] === null && /^Dec 18, 2026O/.test(bare.read()));
    rule("ON WEEKLY BARS IT HAS ONE SLOT A WEEK AND THE SAME FIGURES", () => !!film(week) && week.api.state().view.to - 110 <= 10 && sw.when === "Feb 19" && sw.rungs[2].price === px(quantile(mw, 41, 0.5)));
    const lag = world("skew"), short = { ...lag, bars: (tf) => (tf === "1w" ? { ...lag.bars("1w"), ...["t", "o", "h", "l", "c", "vol"].reduce((o, k) => ({ ...o, [k]: lag.bars("1w")[k].slice(0, -1).map((v, i, a) => (k === "c" && i === a.length - 1 ? 0.97 * v : v)) }), {}), n: lag.bars("1w").n - 1 } : lag.bars(tf)) }, sw1 = await open(short, { cookie: "fx_bars=" + encodeURIComponent("1w|0|"), expiry: "2027-02-19" });
    rule("ITS LINES START AT THE PRICE THE CURVES ARE CARRIED TO, ALSO WHERE THE LAST WEEKLY BAR IS A WEEK OLD", () => { const five = sw1.ink().filter((q) => q.t === "line" && q.p.length > 4 && q.c === sw1.tokens["--label-1"]); return five.length >= 3 && near(five[1].p[0][1], Y(sw1, lag.last), 0.6) && Math.abs(Y(sw1, 0.97 * lag.last) - Y(sw1, lag.last)) > 3; });
    const gone = world("flat", { ahead: 3 }), old = await open(gone, { expiry: "2027-01-15" });
    rule("CURVES SESSIONS BEHIND THE PRICE ARE NOT DRAWN", () => !film(old) && old.pick("odds").title === "The option curves are 3 sessions behind the price.");
  });

  await run("live", async () => {
    const at = Date.parse("2026-12-21T16:00:00Z"), w = world("skew", { ahead: 1 }), moved = (f) => (tf) => { const p = copy(w.bars(tf)); p.asOf = new Date(at).toISOString(); p.c[p.n - 1] *= f; p.h[p.n - 1] = Math.max(p.h[p.n - 1], p.c[p.n - 1]); return p; };
    let f = 1; const r = await open(w, { expiry: "2027-01-15", now: at, bars: (tf) => moved(f)(tf), hash: "#pin=150" }), asked = () => r.asked.filter((u) => u.startsWith("/api/flows/bars")).length, last = w.last, model = (g) => oddsModel(w.card, { smileGate, ...readsOf(w.cardX), now: { day: "2026-12-21", px: last * g, at } });
    const before = { asked: asked(), view: JSON.stringify(r.api.state().view), light: r.ink().find((q) => q.t === "image").img.image, said: seen(r).tags.find((t) => t.price === px(last)) };
    await r.point(x(r, 6), 150);
    f = 1.05; await r.settle(240000); const early = asked(); await r.settle(120000);
    const held = r.api.state().cross; await r.leave();
    const after = seen(r), light = r.ink().find((q) => q.t === "image").img.image, s17 = sessionOf(model(f), "2027-01-15");
    rule("WHILE THE MARKET IS OPEN THE LAST PRICE IS READ AGAIN EVERY FIVE MINUTES, AND NOT SOONER", () => before.asked === 1 && early === 1 && asked() === 2);
    rule("THE LIGHT AND EVERY CHANCE START FROM THE NEW PRICE", () => light !== before.light && !!before.said && after.tags.some((t) => t.price === px(last * f)) && r.events.filter((e) => e[0] === "ft:odds").at(-1)[1].said["2027-01-15"] === chance(model(f), s17, 150) && chance(model(f), s17, 150) !== chance(model(1), s17, 150));
    rule("THE VIEW, THE PIN AND THE POINTER STAY WHERE THE READER LEFT THEM", () => JSON.stringify(r.api.state().view) === before.view && /pin=150/.test(r.hash()) && held === 260 + 5 && r.errors.length === 0);
    const shut = await open(world("skew"), { expiry: "2027-01-15" }); await shut.settle(1300000);
    rule("WITH THE MARKET SHUT NOTHING IS ASKED FOR AGAIN", () => shut.asked.filter((u) => u.startsWith("/api/flows/bars")).length === 1);
    let n = 0; const down = await open(w, { expiry: "2027-01-15", now: at, bars: (tf) => (n++ ? null : moved(1)(tf)) }); await down.settle(640000);
    rule("A READ THAT FAILS LEAVES THE PICTURE, SAYS SO AND WAITS ITS FIVE MINUTES", () => n === 3 && !!film(down) && /^Last read failed: /.test(down.host.querySelector(".fb-note").textContent));
  });

  await run("two", async () => {
    const stub = `(() => { const none = () => null; window.FlowsUI = Object.freeze({ ...window.FlowsUI, past: { attach: () => ({ info: document.createElement("i"), why: none, off() { window.gone = (window.gone || 0) + 1; }, ahead: () => ({ t: [], fit: (d) => d, axis: (w) => w }), under(c, G) { c.fillStyle = "#123456"; c.fillRect(G.X(G.n - 10), G.L.price.y0, 5, 5); }, over() {}, tags: (l) => l, foot: () => ({ x: 0, text: "", shown: false, top: 0 }), chance: () => "", read: none, say: () => "", table: none, holds: () => false, tap() {}, key: () => false, state: none, destroy() {} }) } }); })();`;
    const w = world("skew"), r = await open(w, { layers: [...LAYERS, { defer: "past", src: "past.js", layer: "past", label: "Past" }], files: { ...files, "past.js": stub }, expiry: "2027-01-15", hash: "#pin=150" }), dot = () => r.ink().some((q) => q.t === "rect" && q.c === "#123456"), chips = () => r.events.filter((e) => e[0] === "ft:odds").at(-1)[1], on = (n) => r.pick(n).getAttribute("aria-pressed") === "true";
    rule("A SECOND PICTURE HAS A SWITCH OF ITS OWN AND IS NOT LOADED UNTIL IT IS CHOSEN", () => !!film(r) && on("odds") && !on("past") && r.win.FlowsUI.past === undefined && chips().price === 150);
    r.pick("past").fire("click"); await r.settle(900);
    rule("CHOSEN, IT TAKES THE FIRST ONE'S PLACE ON THE CHART'S OWN VIEW, AND THE CHIPS GET THEIR DAYS BACK", () => !film(r) && dot() && !on("odds") && on("past") && r.api.state().view.to === 263 && decodeURIComponent(r.cookie()) === "fx_bars=1d|0|sma:20,sma:50|past" && chips() === null);
    r.pick("odds").fire("click"); await r.settle(900);
    rule("AND GIVES IT BACK", () => !!film(r) && !dot() && on("odds") && !on("past") && r.win.gone === 1 && !/past/.test(r.cookie()) && chips().price === 150);
    r.ctl.querySelector(".ui-seg").children[1].fire("click"); await r.settle(900);
    rule("ON A SIZE WITHOUT THE FIELD THE CHIPS CARRY NO CHANCE", () => !film(r) && chips() === null);
    const cut = await open({ ...w, bars: (tf) => (tf === "15m" ? { error: { code: "chain_upstream" } } : w.bars(tf)) }, { expiry: "2027-01-15" }), on1 = cut.pick("odds").getAttribute("aria-pressed");
    cut.ctl.querySelector(".ui-seg").children[1].fire("click"); await cut.settle(900);
    rule("AND ITS SWITCH IS DIM THERE EVEN WHEN THE BARS DO NOT COME", () => on1 === "true" && !cut.host.querySelector(".fb-state").hidden && cut.pick("odds").getAttribute("aria-pressed") === "false" && cut.pick("odds").getAttribute("aria-disabled") === "true" && cut.pick("odds").title === "One hour and longer sizes only.");
  });

  await run("texts", async () => {
    const short = (c) => { for (const e of c.engine.expiries) e.smile.kq = [-0.16, 0.14]; }, met = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && Math.abs(a.y - b.y) < 10;
    for (const [name, o, more] of [["report", { change: short }, { expiry: "2027-01-29" }], ["report", { change: short }, { expiry: "2027-01-29", box: [346, 336] }], ["report", {}, { expiry: "2027-01-22", box: [330, 230] }], ["skew", {}, { expiry: "2027-01-15", box: [1066, 846] }], ["skew", {}, { expiry: "2026-12-31" }], ["skew", {}, { expiry: "2027-02-19", hash: "#pin=149" }], ["flat", {}, { expiry: "2027-01-15", hash: "#pin=108" }]]) {
      const r = await open(world(name, o), more), t = r.texts(), on = t.flatMap((a, i) => t.slice(i + 1).filter((b) => met(a, b)).map((b) => a.text + " on " + b.text));
      rule(`NO WORD OF THE CHART LIES ON ANOTHER: ${name} ${JSON.stringify(more)}`, () => t.length > 12 && on.length === 0);
      if (process.env.WHY && on.length) console.log(" ", name, JSON.stringify(more), on.join("; "));
    }
  });

  await run("dividend", async () => {
    const paid = (name, fall) => world(name, { change: (c, q) => { q.vx = { parts: { dividends: { x: { nextEx: "2027-01-07" } } } }; for (const e of c.engine.expiries) { e.forward.r = 0.04; e.forward.F = c.engine.spot * Math.exp((0.04 * (Date.parse(e.expiry) - Date.parse("2026-12-18"))) / 86400000 / 365) - (e.expiry > "2027-01-07" ? fall : 0); } } });
    const w = paid("flat", 2), r = await open(w, { expiry: "2027-01-29" }), m = truth(w), told = (q) => q.texts().find((t) => /^Ex-div/.test(t.text)) || null, t = told(r), L = r.api.state().layout, said = (q) => (q.ctl.querySelector(".ui-info").build().sections.find((s) => s.title === "Dividend") || { lines: [] }).lines.join();
    rule("WHERE THE LIGHT STEPS DOWN FOR A DIVIDEND ITS EX-DATE STANDS UNDER THE STEP", () => m.ex.session === 12 && quantile(m, 11, 0.5) - quantile(m, 12, 0.5) > 1 && t.text === "Ex-dividend Jan 7" && Math.abs(t.x - (x(r, 11) + x(r, 12)) / 2 - 6) < 1 && t.y > L.price.y1 && t.y < L.vol.y1);
    rule("THE POPOVER SAYS IT IN A SENTENCE", () => said(r) === "Ex-dividend on Jan 7, where the light steps down.");
    const reads = []; for (const s of [11, 12, 13]) { await r.point(x(r, s), 150); reads.push(/ex-dividend/.test(r.read())); }
    rule("AND THE READING ON THAT DAY ALONE", () => reads.join() === "false,true,false");
    const small = await open(paid("flat", 0.02), { expiry: "2027-01-29" });
    rule("A STEP TOO SMALL TO SEE IS IN THE POPOVER ONLY", () => told(small) === null && /Jan 7/.test(said(small)));
    const both = await open(paid("report", 8), { expiry: "2027-01-29" }), at = both.texts(), rp = at.find((q) => /^Report /.test(q.text)), dv = told(both);
    rule("A REPORT AND A DIVIDEND EACH HAVE A ROW", () => dv.y - rp.y >= 12);
    const none = await open(world("flat"), { expiry: "2027-01-29" });
    rule("AND A NAME WITH NONE SAYS NOTHING OF ONE", () => told(none) === null && said(none) === "");
  });

  await run("report", async () => {
    const habit = (when, t = "unknown") => world("report", { change: (c, x) => { x.earnings = { next: { when: t }, events: ["2026-10-27", "2026-07-28", "2026-04-28", "2026-01-27"].map((d) => [d, when]) }; x.term.earnings.time = t; } });
    for (const [when, t, words, s, told] of [["premarket", "unknown", "est., usually before open", 25, "report day"], ["postmarket", "unknown", "est., usually after close", 26, "after the report"], ["premarket", "premarket", "est., before open", 25, "report day"]]) {
      const h = habit(when, t), q = await open(h, { expiry: "2027-01-29" }), at = truth(h).report.session, name = q.texts().find((z) => /^Report /.test(z.text)).text;
      await q.point(x(q, at), 200);
      rule("A REPORT'S TIME OF DAY IS THE NAME'S OWN: " + words, () => at === s && name === "Report Jan 27, " + words && q.read().endsWith(told + "interpolated") && q.ctl.querySelector(".ui-info").build().sections.find((z) => z.title === "Report").lines[0].startsWith("Jan 27, " + words + ": "));
    }
    const large = world("report", { change: (c, z) => { z.term.eventMove.sd = 0.2; c.engine.event.jq = 0.05; } }), big = await open(large, { expiry: "2027-01-29" });
    rule("WHERE THE STEP DRAWN IS NOT THE CARD'S FIGURE BOTH ARE NAMED, WITH THE REASON", () => truth(large).report.move === 0.05 && big.ctl.querySelector(".ui-info").build().sections.find((z) => z.title === "Report").lines.join(" ") === "Jan 27, est.: a move of 5.0% is drawn as one step. The 20.0% on the Earnings card is more than its two expiries allow.");
    const same = world("report", { change: (c, z) => { c.engine.event.date = z.term.earnings.eventDay = z.term.earnings.date = "2027-01-29"; } }), on = await open(same, { expiry: "2027-01-29" }), px1 = on.api.scene().px;
    rule("A REPORT ON THE DATE READ KEEPS ITS NAME AND NO SECOND LINE BESIDE THE FIRST", () => on.texts().some((z) => z.text === "Report Jan 29, est.") && px1 / 2 < 6 && on.ink().filter((q) => q.t === "line" && q.p.length === 2 && q.p[0][0] === q.p[1][0] && near(q.p[0][0], x(on, 27) - px1 / 2, 1.01) && !near(q.p[0][0], Math.round(x(on, 27)) + 0.5, 0.6)).length === 0);
    const w = world("report", { change: (c, x) => { x.term.eventMove.sd = 0.05; } }), r = await open(w, { expiry: "2027-01-29" }), m = truth(w);
    const info = r.ctl.querySelector(".ui-info").build(), lines = (t) => (info.sections.find((s) => s.title === t) || { lines: [] }).lines;
    rule("THE STEP SAID IS THE STEP DRAWN, AND BOTH ARE THE MOVE THE PAGE PRINTS", () => m.report.step && lines("Report")[0] === "Jan 27, est.: its priced move, 5.0%, is drawn as one step." && Math.abs(m.report.move - 0.05) < 1e-12);
    rule("THE LEAD SAYS WHERE THE CURVES COME FROM BETWEEN EXPIRIES AND THAT IT IS NO FORECAST", () => /Between expiries it is interpolated\./.test(info.lead) && /It is not a forecast\./.test(info.lead) && info.lead.split(/(?<=\.) /).every((s) => s.split(" ").length <= 14));
    rule("WHY THE LIGHT IS DIM PAST THE QUOTES IS SAID, SO DIM IS NOT READ AS UNLIKELY", () => lines("Quotes")[1] === "Past the last quoted strike the light is dimmed and no chance is printed.");
    rule("THE MINUTE OF THE QUOTES AND THE PRICE THEN ARE STATED, AND THE CARRY WITH THEM", () => lines("Read").join(" ") === `Option prices of Dec 18, 23:38 TRT, with the stock at ${px(w.spot)}. The curves are carried to the chart's last close, ${px(w.last)}.`);
    await r.settle(30);
    rule("SINCE WHEN THE FIELD'S OWN PRICES ARE KEPT", () => r.ctl.querySelector(".ui-info").build().sections.find((s) => s.title === "Record").lines[0] === "Stored each night since Dec 17: the five prices nearest thirty sessions out.");
    const joined = world("skew", { change: (c) => { c.engine.expiries[1].smile.method = "essvi-interp"; } }), named = await open(joined, { expiry: "2027-01-15" });
    rule("AN EXPIRY JOINED FROM ITS NEIGHBOURS IS NOT LISTED AMONG THE FITTED", () => named.ctl.querySelector(".ui-info").build().sections.find((s) => s.title === "Curves used").lines.join("|") === "Dec 31, Feb 19.|Joined from their neighbours: Jan 15.");
    const flatEvent = world("report", { change: (c, x) => { x.term = { status: "ok", eventMove: { sd: null }, silent: { eventMove: { code: "noisy", why: "the two expiries do not agree" } }, earnings: { eventDay: "2027-01-27", date: "2027-01-27" } }; } }), f = await open(flatEvent, { expiry: "2027-01-29" }), mf = truth(flatEvent);
    rule("A REPORT WITH NO SEPARATE MOVE SAYS SO BESIDE ITS LINE", () => mf.report.step === false && seen(f).all.includes("no separate move") && /^Jan 27, est\.: no separate move, because /.test(f.ctl.querySelector(".ui-info").build().sections.find((s) => s.title === "Report").lines[0]));
    const late = world("report"), full = late.cardX; late.cardX = { loading: true };
    const l = await open(late, { expiry: "2027-01-29" }), first = !!seen(l).report && !seen(l).all.some((t) => /move/.test(t)), eve = () => px(l.api.layer().state().fan[0][24]), before = eve();
    l.page.cardX = full; await l.settle(1200);
    rule("WHEN THE COMPANION RECORD COMES LATE NOTHING IS SAID OF THE MOVE, AND THEN THE FIELD IS DRAWN AGAIN WITH IT", () => first && !seen(l).all.some((t) => /move/.test(t)) && before === px(quantile(truth({ ...late, cardX: null }), 25, 0.95)) && eve() === px(quantile(truth({ ...late, cardX: full }), 25, 0.95)) && eve() !== before);
    const lost = await open({ ...world("report"), cardX: null }, { expiry: "2027-01-29" });
    rule("ONE THAT NEVER COMES IS NOT CALLED A REPORT WITHOUT A MOVE", () => seen(lost).all.includes("its move did not load") && !seen(lost).all.includes("no separate move"));
  });

  await run("panel", async () => {
    const w = world("skew"), r = await open(w, { expiry: "2026-12-24" }), m = truth(w);
    rule("A PANEL OPENED ON A DATE WITH NO CURVE MOVES ONCE TO THE FIELD'S OWN DATE", () => JSON.stringify(r.events.filter((e) => e[0] === "ft:expiry")) === JSON.stringify([["ft:expiry", { expiry: horizonOf(m, null).expiry, source: "odds" }]]) && seen(r).when === day(horizonOf(m, null).expiry));
    const early = await open(w, { expiry: "2026-12-24", chosen: "2026-12-24" });
    rule("A DATE THE READER CHOSE BEFORE THE FIELD CAME IS NOT TAKEN BACK", () => early.events.filter((e) => e[0] === "ft:expiry").length === 0 && seen(early).when === day(horizonOf(m, null).expiry) && seen(early).all.includes("Dec 24: no sound curve"));
    await r.say("ft:expiry", { expiry: "2026-12-31", source: "chart" });
    rule("A DATE CHOSEN IN THE PANEL IS THE DATE EVERY CHANCE IS READ ON", () => { const s = seen(r); return s.when === "Dec 31" && s.rungs[2].price === px(quantile(m, 8, 0.5)) && s.tags.find((t) => t.name === "Call").p === chance(m, 8, w.levels[0].px) && s.T.filter((t) => t.text === "Dec 31").length === 2; });
    await r.say("ft:expiry", { expiry: "2026-12-24", source: "chart" });
    rule("ONE WITH NO CURVE IS NAMED, AND THE FIELD KEEPS ITS OWN", () => seen(r).when === day(horizonOf(m, null).expiry) && seen(r).all.includes("Dec 24: no sound curve") && r.events.filter((e) => e[0] === "ft:expiry").length === 3);
    const p = await open(w, { expiry: "2027-01-15", hash: "#l=A:t=SYA101;pin=150" }), said = () => p.events.filter((e) => e[0] === "ft:odds").at(-1)[1];
    await p.settle(30);
    rule("A PRICE PINNED IN THE ADDRESS IS READ AT ONCE, WITH THE QUOTES' RANGE", () => { const g = wholeRange(rangeAt(w.bounds, "2027-01-15", 150 * Math.exp(-m.read.move), w.card.engine.expiries[1].forward.D)); return p.read() === `Jan 1518 sessions150.00${pct(above(m, 18, 150))} finish at or abovequotes ${g.lo} to ${g.hi}×`; });
    rule("WHAT THE QUOTES ALLOW STANDS APART FROM THE CHANCE, SO A NARROW LINE LOSES IT AND NOT THE CHANCE", () => { const own = p.host.querySelector(".fb-read").children.map((c) => c.textContent), i = own.indexOf(pct(above(m, 18, 150)) + " finish at or above"); return i > 0 && /^quotes \d+/.test(own[i + 1]); });
    rule("AND EVERY EXPIRY'S CHIP TAKES ITS CHANCE", () => said().price === 150 && said().label === "Finish at or above 150.00" && JSON.stringify(said().said) === JSON.stringify({ "2026-12-31": chance(m, 8, 150), "2027-01-15": chance(m, 18, 150), "2027-02-19": chance(m, 41, 150) }));
    p.host.querySelector(".fb-unpin").fire("click"); await p.settle(20);
    rule("CLEARED, THE CHIPS GET THEIR DAYS BACK AND THE REST OF THE ADDRESS STAYS", () => said() === null && p.hash() === "#l=A:t=SYA101" && /^Dec 18, 2026O/.test(p.read()));
    const L = p.api.state().layout; await p.tap(x(p, 10), (L.price.y0 + L.price.y1) / 2); await p.leave();
    const pinned = /pin=([\d.]+)/.exec(p.hash()), rail = p.ink().filter((q) => q.t === "line" && q.p.length === 2 && q.p[0][1] === q.p[1][1] && !(q.dash || []).length && near(q.p[1][0], L.x1, 0.6) && q.alpha > 0.8);
    rule("THE PINNED PRICE HAS ONE UNBROKEN LINE THROUGH THE LIGHT AT ITS OWN HEIGHT", () => rail.length === 1 && near(rail[0].p[0][1], Y(p, Number(pinned[1])), 0.51) && near(rail[0].p[0][0], x(p, 0), 0.6));
    rule("A TAP IN THE LIGHT PINS A PRICE AND A TAP ON THE CANDLES DOES NOT", () => !!pinned && Number(pinned[1]) > 0 && p.texts().some((t) => t.text === px(Number(pinned[1]))));
    await p.tap(x(p, 14), Y(p, Number(pinned[1]))); await p.leave();
    rule("A SECOND TAP ON ITS LINE LETS IT GO", () => !/pin=/.test(p.hash()) && p.said.at(-1) === "Pin cleared.");
    await p.tap(x(p, 10), (L.price.y0 + L.price.y1) / 2); await p.leave();
    await p.press("Escape"); await p.tap(60, 120);
    rule("ESCAPE LETS IT GO", () => !/pin=/.test(p.hash()));
    await p.press("End"); await p.press("ArrowRight"); const one = p.said.at(-1); await p.press("ArrowUp"); const two = p.said.at(-1); await p.press("Enter");
    rule("THE ARROWS WALK INTO THE FIELD AND ARE SPOKEN, WITH NOTHING CLAIMED PAST THE QUOTES", () => /^Dec 21, 1 session ahead\. [\d.]+: \d+% finish at or above, interpolated\. \d+% below\.$/.test(one) && Number(/: ([\d.]+)\./.exec(two)?.[1] || /\. ([\d.]+):/.exec(two)[1]) > Number(/\. ([\d.]+):/.exec(one)[1]) && /pin=/.test(p.hash()) && / pinned\. (<1%|>99%|\d+%) finish at or above on Jan 15\.$/.test(p.said.at(-1)));
    await p.press("ArrowLeft"); const back = p.read();
    rule("AND LEFT LEAVES IT FOR THE LAST BAR", () => p.api.state().cross === p.api.state().n - 1 && /^Dec 18, 2026O/.test(back) && /^Dec 18, 2026: open [\d.]+, high /.test(p.said.at(-1)));
    const [ld, hd] = (await open(w, { expiry: "2027-01-15" })).api.scene().dom, high = Math.round(hd * 1.08), tall = await open(w, { expiry: "2027-01-15", hash: "#pin=" + high }), sky = await open(w, { expiry: "2027-01-15", hash: "#pin=" + 10 * high });
    rule("A PINNED PRICE JUST OUT OF THE PICTURE IS BROUGHT INTO IT, AND ONE FAR OUT DOES NOT FLATTEN IT", () => tall.api.scene().dom[1] > high && tall.api.scene().dom[0] <= ld + 1e-9 && near(sky.api.scene().dom[1], hd, 1e-9));
    const blind = await open(w, { expiry: "2027-01-15", hash: "#pin=150" }), jump = blind.host.querySelectorAll("span").find((n) => /^Arrow keys/.test(n.textContent)).textContent; await blind.press("End"); await blind.press("End");
    rule("A READER WHO HEARS THE CHART IS TOLD THE KEYS AND WHAT THE QUOTES ALLOW", () => { const g = wholeRange(rangeAt(w.bounds, "2027-01-15", 150 * Math.exp(-m.read.move), w.card.engine.expiries[1].forward.D)); return /up and down choose a price and Enter pins it\.$/.test(jump) && blind.said.at(-1) === `Jan 15, 18 sessions ahead. 150.00: ${pct(above(m, 18, 150))} finish at or above, quotes ${g.lo} to ${g.hi}. ${100 - parseInt(pct(above(m, 18, 150)), 10)}% below.`; });
    let tries = 0; const cutOff = await open(w, { expiry: "2027-01-15", answers: { "/api/flows/odds": () => { tries++; throw new Error("offline"); } } }); for (let i = 0; i < 12; i++) await cutOff.point(x(cutOff, 3 + i), 150);
    rule("A READ OF THE QUOTES THAT FAILED IS NOT REPEATED AT EVERY MOVE", () => tries === 1 && /finish at or above/.test(cutOff.read()));
    await cutOff.settle(31000); await cutOff.point(x(cutOff, 9), 150);
    rule("BUT TRIED AGAIN HALF A MINUTE LATER", () => tries === 2);
    const far = await open(world("skew", { change: (c) => { c.engine.expiries[1].smile.kq = [-0.09, 0.085]; } }), { expiry: "2027-01-15", hash: "#pin=165" });
    rule("A PIN PAST THE LAST QUOTED STRIKE HAS NO CHANCE ANYWHERE", () => /past the last quoted strike×$/.test(far.read()) && far.events.filter((e) => e[0] === "ft:odds").at(-1)[1].said["2027-01-15"] === "—" && !/\d%/.test(far.read()));
    const other = world("skew"); other.bounds.at = "2026-12-18T20:39:00.000Z";
    const o = await open(other, { expiry: "2027-01-15", hash: "#pin=150" }); await o.settle(30);
    rule("QUOTES OF ANOTHER MINUTE ARE NOT SET BESIDE THESE CURVES", () => /finish at or above×$/.test(o.read()));
    const part = world("skew", { change: (c) => { c.engine.expiries[0].smile.kq = [-0.004, 0.004]; } }), mp = truth(part), t = await open(part, { expiry: "2027-01-15", hash: "#pin=150" }), told = () => t.events.filter((e) => e[0] === "ft:odds").at(-1)[1];
    rule("A CHIP WITH NO CHANCE HAS ITS REASON", () => told().said["2026-12-31"] === undefined && told().because["2026-12-31"] === "Its quotes do not reach across its own middle half." && told().because["2027-01-15"] === undefined && far.events.filter((e) => e[0] === "ft:odds").at(-1)[1].because["2027-01-15"] === "Past the last quoted strike.");
    const over = []; for (const s of [7, 8, 9, 17, 18]) { await t.point(x(t, s), 200); over.push(t.read()); }
    rule("A CHANCE IS CALLED INTERPOLATED ON EVERY DAY WITHOUT A CURVE OF ITS OWN, THE LEFT OUT EXPIRY'S TOO, AND ON NO OTHER", () => mp.dates[8] === "2026-12-31" && over.slice(0, 4).every((q) => /\d% finish at or aboveinterpolated/.test(q)) && /\d% finish at or above/.test(over[4]) && !/interpolated/.test(over[4]));
    const weld = world("skew", { change: (c) => { c.engine.expiries[1].smile.method = "essvi-interp"; } }), wl = await open(weld, { expiry: "2027-02-19", answers: { "/api/flows/odds": { v: 1, at: null, x: [] } } }), joint = []; for (const s of [18, 41]) { await wl.point(x(wl, s), 150); joint.push(wl.read()); }
    rule("AN EXPIRY JOINED FROM ITS NEIGHBOURS HAS NO CURVE OF ITS OWN EITHER", () => /^Jan 15/.test(joint[0]) && /finish at or aboveinterpolated/.test(joint[0]) && /^Feb 19/.test(joint[1]) && /finish at or above/.test(joint[1]) && !/interpolated/.test(joint[1]));
    const today = world("skew", { ahead: 1, change: (c) => { c.engine.expiries[0].expiry = "2026-12-21"; c.engine.expiries[0].sessions = 1; } }), td = await open(today, { expiry: "2027-01-15", hash: "#pin=150" });
    rule("AN EXPIRY WHOSE LAST SESSION HAS BEGUN IS NAMED AMONG THOSE LEFT OUT", () => td.events.filter((e) => e[0] === "ft:odds").at(-1)[1].because["2026-12-21"] === "Its last session has begun." && td.ctl.querySelector(".ui-info").build().sections.find((s) => s.title === "Left out").lines.join() === "Its last session has begun: Dec 21.");
    const link = await open(w, { expiry: "2027-01-15", hash: "#pin=150@2026-12-31" }), sent = link.events.filter((e) => e[0] === "ft:expiry").map((e) => e[1]);
    rule("A LINK WITH A PRICE AND A DATE OPENS ON BOTH, AND THE PANEL FOLLOWS", () => seen(link).when === "Dec 31" && /^Dec 318 sessions150\.00/.test(link.read()) && JSON.stringify(sent) === JSON.stringify([{ expiry: "2026-12-31", source: "odds" }]) && link.hash() === "#pin=150@2026-12-31");
    await link.say("ft:expiry", { expiry: "2027-02-19", source: "chart" });
    rule("ANOTHER DATE CHOSEN, THE LINK SAYS SO", () => link.hash() === "#pin=150@2027-02-19" && /^Feb 19/.test(link.read()));
    const old = await open(w, { expiry: "2027-01-15", hash: "#pin=150@2026-12-24" });
    rule("A DATE THE FIELD DOES NOT HOLD IS PASSED OVER", () => seen(old).when === "Jan 15" && old.events.filter((e) => e[0] === "ft:expiry").length === 0 && /^Jan 15/.test(old.read()));
    const f = await open(w, { expiry: "2027-01-15", box: [346, 336] }), FL = f.api.state().layout, hit = [x(f, 10), FL.price.y0 + 0.4 * (FL.price.y1 - FL.price.y0)], scroll = async () => { for (const type of ["pointerdown", "pointercancel"]) f.canvas.fire(type, { clientX: hit[0], clientY: hit[1], pointerId: 3, pointerType: "touch" }); await f.settle(20); };
    await scroll(); const none = f.hash();
    await f.tap(hit[0], hit[1], "touch"); const set = Number(/pin=([\d.]+)/.exec(f.hash())?.[1]), read = f.read(), cross = f.api.state().cross;
    await scroll();
    rule("A PAGE SCROLLED BY A FINGER THAT BEGAN ON THE LIGHT PINS NOTHING AND LETS NOTHING GO", () => none === "" && set > 0 && f.hash().startsWith("#pin=" + set + "@"));
    rule("A FINGER'S TAP IS READ AS THE PRICE IT PINS, ON THE PANEL'S DATE", () => cross === null && read.startsWith("Jan 1518 sessions" + px(set) + pct(above(m, 18, set)) + " finish at or above") && f.texts().some((q) => q.x > FL.x1 && q.text === px(set)));
    const dear = world("skew", { times: 7, step: 35 }), whole = async (z, width) => { const q = await open(z, { expiry: "2027-01-15", box: [width, 380] }), T = q.texts(), Q = q.api.state().layout, all = q.api.layer().state().rungs; return { at: T.filter((t) => t.x < Q.x1 && t.y > Q.price.y0 && t.y < Q.price.y1 && /^[\d.<>]+%?$/.test(t.text)).map((t) => t.text).join(" "), to: (dp) => all.map((g) => (dp === null ? "" : formatFixed(g.px, { dp }) + " ") + pct(g.p)).join(" ") }; };
    const cents = await whole(dear, 636), dollars = await whole(dear, 480), alone = await whole(w, 420);
    rule("A DEAR NAME KEEPS ITS FIVE PRICES, TO THE DOLLAR WHERE CENTS DO NOT FIT AND THE CHART COULD NOT SHOW THEM", () => cents.at === cents.to(2) && dollars.at === dollars.to(0));
    rule("A NAME WHOSE DOLLARS THE CHART DOES SHOW IS NEVER ROUNDED TO THEM: THE CHANCES STAND ALONE", () => alone.at === alone.to(null));
    for (const [box, name] of [[[330, 230], "AT 1024"], [[346, 336], "ON A PHONE"]]) {
      const sm = await open(world("report"), { expiry: "2027-01-29", box }), s = seen(sm), inPlot = s.T.filter((t) => t.x < s.L.x1 && t.y > 30 && t.y < s.L.price.y1 && /%$/.test(t.text));
      rule(name + " THE LEVELS ARE NAMED ON THE AXIS ALONE, NO LABEL LIES ON ANOTHER, AND THE LIGHT IS NOT PAPERED OVER", () => s.rungs.length === 0 && s.T.filter((t) => ["Call", "Put", "Flip"].includes(t.text)).every((t) => t.x > s.L.x1) && inPlot.length >= 3 && inPlot.every((a, i) => inPlot.every((b, j) => i === j || Math.abs(a.y - b.y) >= 9)) && s.all.includes("Implied finish at or above") && s.T.every((t) => t.x >= 0 && t.x + t.w <= s.L.W + 1) && s.T.filter((t) => t.x > s.L.x1 && /^[\d.]+$/.test(t.text)).every((t) => t.y > 30));
    }
  });
  return bad;
}
const x = (r, s) => (r.api.state().n + s - 0.5 - r.api.state().view.from) * r.api.scene().px;
const sessionOf = (m, expiry) => m.knots.find((q) => q.expiry === expiry).s;
const Y = (r, v) => { const fr = r.api.scene(), L = r.api.state().layout; return L.price.y0 + ((fr.dom[1] - v) / (fr.dom[1] - fr.dom[0])) * (L.price.y1 - L.price.y0); };
const lines = (r, at) => r.ink().filter((q) => q.t === "line" && q.p.length > 3 && near(q.p.at(-1)[0], at, 0.6)).map((q) => q.p);
const struck = (p, [a, b, c, d]) => p.some((q, i) => { if (!i) return false; const [x0, y0] = p[i - 1], [x1, y1] = q; for (let k = 0; k <= 20; k++) { const u = x0 + ((x1 - x0) * k) / 20, v = y0 + ((y1 - y0) * k) / 20; if (u >= a && u <= c && v >= b && v <= d) return true; } return false; });

if (PART[0] === 0) { const bad = await battery(); assert.deepEqual(bad, [], "the drawn field passes every rule"); checks++; }
const PLANTS = [
  ["the pinned price's tag past the quotes", PAGE, "light", [["p: put(chanceAt(aimed(), pin)), pin: true", "p: put(Q.above(model, aimed(), pin)), pin: true"]]],
  ["the plate's chance past the quotes", PAGE, "light", [["const chance = (v) => put(chanceAt(aimed(), v));", "const chance = (v) => put(Q.above(model, aimed(), v));"]]],
  ["a level's chance past the quotes", PAGE, "light", [["q.p = put(chanceAt(aimed(), q.px));", "q.p = put(Q.above(model, aimed(), q.px));"]]],
  ["a chip's chance past the quotes", PAGE, "panel", [["const p = chanceAt(q.s, pin); said", "const p = Q.above(model, q.s, pin); said"]]],
  ["the table's chance past the quotes", PAGE, "light", [["p: chanceAt(H.s, lv.px) }", "p: Q.above(model, H.s, lv.px) }"]]],
  ["the last quotes spoken as nine tenths", PAGE, "light", [["r.line === line && !r.last)", "r.line === line)"]]],
  ["a chance announced past the quotes", PAGE, "light", [["(chanceAt(H.s, v) === null ? \"It is past the last quoted strike.\" : share(chanceAt(H.s, v)) +", "(share(Q.above(model, H.s, v)) +"]]],
  ["a plate one can see through", CHART, "read", [["for (const c of [C.ground, fill])", "for (const c of [fill])"]]],
  ["the crosshair's date line through the words", CHART, "read", [["line(x, G ? L.price.y0 : 0, x, low ? L.price.y1 : bottom, C.soft, [4, 4]);", "line(x, 0, x, bottom, C.soft, [4, 4]);"]]],
  ["the table's heading without the word finish", PAGE, "light", [["\"Finish at or above\"]), h(\"tbody\", null, lv.map", "\"At or above\"]), h(\"tbody\", null, lv.map"]]],
  ["the axis dates the light's end", PAGE, "light", [["text: day(H.expiry), shown:", "text: day(model.dates[slots[slots.length - 1]]), shown:"]]],
  ["another date spoken", PAGE, "light", [["\"The market-implied field is read on \" + day(H.expiry)", "\"The market-implied field is read on \" + day(model.dates[model.last])"]]],
  ["a price that is never read again", CHART, "live", [[": UI.freshness.market().open);", ": false);"]]],
  ["a price read again at every tick of the clock", CHART, "live", [["if (Date.now() - S.asked < Math.min(300, Math.max(60, SECONDS[S.raw.tf] / 5)) * 1000 || !running()) return;", "if (!running()) return;"]]],
  ["bars asked for through the night", CHART, "live", [[": UI.freshness.market().open);", ": true);"]]],
  ["a shape through the chances where it stands on the left", PAGE, "read", [["over = hand !== null && from + swell > edge - wideAs - 8 && from < edge + 8;", "over = hand !== null && hand + swell > edge - wideAs - 8 && hand < edge + 8;"]]],
  ["a light that keeps the old price", PAGE, "live", [["film = null; ridge = null;\n      if (panel", "ridge = null;\n      if (panel"], ["companion = JSON.stringify(r); film = null;", "companion = JSON.stringify(r);"]]],
  ["a shape that keeps the old date", PAGE, "read", [["const key = [s, G.fr.dom[0]", "const key = [G.fr.dom[0]"]]],
  ["the shape filled from its price down", PAGE, "read", [["fill(0, c, 0.34); fill(c, n, 0.1);", "fill(0, c, 0.1); fill(c, n, 0.34);"]]],
  ["half within the outer lines", PAGE, "read", [["money(fan[3][j]) + \" to \" + money(fan[1][j])", "money(fan[4][j]) + \" to \" + money(fan[0][j])"]]],
  ["five lines nobody can see", PAGE, "read", [["k === 2 ? 0.95 : k % 4 ? 0.6 : 0.42", "0.05"]]],
  ["sessions counted in weeks", PAGE, "states", [["const n = weekly() ? s : i === null", "const n = i === null"]]],
  ["chances on the chips of a name with no field", PAGE, "states", [["const on = !why && pin !== null", "const on = pin !== null"]]],
  ["a second tap that lets nothing go", PAGE, "panel", [["if (pin !== null && Math.abs(G.Y(pin) - p.y) <=", "if (false && Math.abs(G.Y(pin) - p.y) <="]]],
  ["the pinned price with no line", PAGE, "panel", [["if (pin !== null) { const y = Math.round(G.Y(pin)) + 0.5;", "if (false) { const y = Math.round(G.Y(pin)) + 0.5;"]]],
  ["the pinned line at another height", PAGE, "panel", [["if (pin !== null) { const y = Math.round(G.Y(pin)) + 0.5;", "if (pin !== null) { const y = Math.round(G.Y(pin * 1.01)) + 0.5;"]]],
  ["up that lowers the price", PAGE, "panel", [["(e.key === \"ArrowUp\" ? 1 : -1)", "(e.key === \"ArrowUp\" ? -1 : 1)"]]],
  ["left that never leaves the light", PAGE, "panel", [["if (e.key === \"ArrowLeft\" && i - (e.shiftKey ? 10 : 1) >= n)", "if (e.key === \"ArrowLeft\")"]]],
  ["a pinned price left out of the picture", PAGE, "panel", [["if (pin !== null && pin > lo * 0.7 && pin < hi * 1.4)", "if (false)"]]],
  ["a scale flattened by a pinned price", PAGE, "panel", [["if (pin !== null && pin > lo * 0.7 && pin < hi * 1.4)", "if (pin !== null)"]]],
  ["the panel's date ignored", PAGE, "panel", [["H = why ? null : Q.horizonOf(model, panel);", "H = why ? null : Q.horizonOf(model, null);"]]],
  ["labels struck through by their own lines", PAGE, "read", [["(right ? 0 : r.p > 0.505 ? 8 : -8)", "(right ? 0 : -8)"]]],
  ["the panel's chances under a pointer on another date", PAGE, "read", [["&& slots[i - S.b.n]) || H.s; };", "&& false) || H.s; };"]]],
  ["a heading that does not say whose odds", PAGE, "read", [["title = \"Implied finish at or above\"", "title = \"Finish at or above\""]]],
  ["every label however close the lines", PAGE, "light", [["kept = clear(rungs, at)", "kept = rungs.map((_, i) => i)"]]],
  ["lines from an old bar's close", PAGE, "states", [["ctx.moveTo(x0, G.Y(model.spot));", "ctx.moveTo(x0, G.Y(S.b.c[G.n - 1]));"]]],
  ["a report before the open said to come after the close", PAGE, "report", [["\"usually \" + word[r.usual]", "\"usually \" + word.postmarket"]]],
  ["the report day called the day after it", PAGE, "report", [["after: !!own || r.usual === \"postmarket\"", "after: !!own || !!r.usual"]]],
  ["a stated time of day kept back", PAGE, "report", [["word[mine.time] || \"\"", "\"\""]]],
  ["two moves for one report and no word of it", PAGE, "report", [["return fin(card) && F.pct(card, 1) !== own ?", "return false ?"]]],
  ["a dotted line beside the date's own", PAGE, "report", [["if (Math.abs(x - xc) < LOOK.APART || ", "if ("]]],
  ["the report's line through the figures", PAGE, "read", [["rows.concat([[0, L.price.y1, 0, L.price.y1]])", "[[0, L.price.y1, 0, L.price.y1]]"]]],
  ["a heading that reads on into its date", PAGE, "read", [["ctx.fillText(\"·\", L.W - 6 - wide(when), y);", ""]]],
  ["light cut flat at the plot's edges", PAGE, "light", [["ctx.globalCompositeOperation = \"destination-out\";", "ctx.globalCompositeOperation = \"source-over\"; ctx.globalAlpha = 0;"]]],
  ["light by each expiry's own quotes, the reading by both neighbours'", PAGE, "light", [["if (q && sd > 0) quotes.push(", "if (q && sd > 0 && Q.datesOf(model).some((z) => z.s === s)) quotes.push("], ["const ends = hem(quotes, LOOK.TURN)", "const ends = quotes"]]],
  ["an edge that jumps with each expiry's quotes", PAGE, "light", [["const ends = hem(quotes, LOOK.TURN)", "const ends = quotes"]]],
  ["a chance that goes when its note does not fit", PAGE, "panel", [["h(\"span\", { class: \"fb-soft\" }, \" finish at or above\")));", "h(\"span\", { class: \"fb-soft\" }, \" finish at or above\" + (beside(m) && \", \" + beside(m)))));"], ["if (m.p !== null && beside(m)) out.push(", "if (false) out.push("]]],
  ["interpolated said of left out expiries only", PAGE, "panel", [["(listed(m.s) ? \"\" : \"interpolated\")", "(!model.left.some((q) => q.expiry === model.dates[m.s]) ? \"\" : \"interpolated\")"]]],
  ["a joined expiry passed for a listed one", PAGE, "panel", [["q.s === s && !q.joined);", "q.s === s);"]]],
  ["joined expiries among the fitted", PAGE, "report", [["(r.used.length ? [list(r.used) + \".\"] : []).concat(r.joined.length ? \"Joined from their neighbours: \" + list(r.joined) + \".\" : [])", "[list(r.used.concat(r.joined).sort()) + \".\"]"]]],
  ["the record said to hold what is on the screen", PAGE, "report", [["[\"Stored each night since \" + day(since) + \": the five prices nearest thirty sessions out.\"]", "[\"These prices are kept each night since \" + day(since) + \".\"]"]]],
  ["a move denied while it is still being read", PAGE, "report", [["waiting() ? [] : \"its move did not load\"", "\"no separate move\""]]],
  ["a chip's dash without its reason", PAGE, "panel", [["for (const [expiry, why] of outside()) because[expiry] = why;", ";"]]],
  ["an interpolated chance on a left out expiry said like any other", PAGE, "panel", [["(listed(m.s) ? \"\" : \"interpolated\")", "\"\""]]],
  ["dim light left to be read as unlikely", PAGE, "report", [[", \"Past the last quoted strike the light is dimmed and no chance is printed.\"]", "]"]]],
  ["the quotes asked for again at every move", PAGE, "panel", [["setTimeout(() => { asked = false; }, LOOK.AGAIN);", "asked = false;"]]],
  ["the quotes' range kept from those who listen", PAGE, "panel", [["\" finish at or above\" + (beside(m) && \", \" + beside(m)) + \". \" + rest(m.p)", "\" finish at or above. \" + rest(m.p)"]]],
  ["keys nobody is told of", CHART, "panel", [["HINT + (beyond() && lay.hint ? \" \" + lay.hint : \"\")", "HINT"]]],
  ["today's expiry gone in silence", PAGE, "panel", [["e > model.read.asOf && e <= model.asOf", "false"]]],
  ["a link that forgets its date", PAGE, "panel", [["pin !== null && H ? H.expiry : null", "null"]]],
  ["a link's date not opened", PAGE, "panel", [["Q.datesOf(model).some((q) => q.expiry === wanted) ? wanted : null", "false ? wanted : null"]]],
  ["a link's date the rail never hears of", PAGE, "panel", [["if (asks !== shown) setTimeout", "if (false) setTimeout"]]],
  ["a scroll taken for a tap", CHART, "panel", [["cut = e.type === \"pointercancel\"", "cut = false"]]],
  ["a crosshair left where a finger pinned", CHART, "panel", [["S.cross = own ? null : {", "S.cross = {"]]],
  ["the chance of a finish below", PAGE, "read", [["(within(s, K) ? Q.above(model, s, K) : null)", "(within(s, K) ? 1 - Q.above(model, s, K) : null)"]]],
  ["odds printed past the quotes", PAGE, "light", [["(within(s, K) ? Q.above(model, s, K) : null)", "Q.above(model, s, K)"]]],
  ["a five per cent price past the quotes", PAGE, "light", [["rungs = Q.rungs(model, H.s);", "rungs = LINES.map((p) => ({ line: p, p, px: Q.quantile(model, H.s, 1 - p), last: false }));"]]],
  ["lines drawn past the quotes", PAGE, "light", [["(within(slots[j], v) ? v : null)", "v"]]],
  ["light as bright past the quotes", PAGE, "light", [["LOOK.LIGHT * after * lit(logs[r], q, sd) * 255", "LOOK.LIGHT * after * 255"]]],
  ["light of the wrong date", PAGE, "light", [["Q.glow(model, t, prices, P);\n        for", "Q.glow(model, H.s, prices, P);\n        for"]]],
  ["columns with gaps", PAGE, "light", [["img.data[k + 3] = ", "img.data[k + 3] = c % 3 === 0 ? 0 : "]]],
  ["light upside down", PAGE, "light", [["top - ((r + 0.5) * (top - low)) / R", "low + ((r + 0.5) * (top - low)) / R"]]],
  ["a hard edge past the date read", PAGE, "light", [["after = fade(u, cut + 1, slots.length)", "after = 1"]]],
  ["levels left out of what is spoken", PAGE, "read", [["(said.length ? \" Finish at or above: \" + said.join(\"; \") + \".\" : \"\")", "\"\""]]],
  ["levels left out of the table", PAGE, "light", [["lv.length ? [h(\"h4\"", "false ? [h(\"h4\""]]],
  ["the quotes' range beside every date", PAGE, "read", [["Q.datesOf(model).find((x) => x.s === s)", "Q.datesOf(model)[0]"]]],
  ["the quotes' range at today's price, not the read's", PAGE, "panel", [["Q.wholeRange(Q.rangeAt(bounds, q.expiry, v, q.D))", "Q.wholeRange(Q.rangeAt(bounds, q.expiry, K * 1.03, q.D))"]]],
  ["quotes of another minute", PAGE, "panel", [["b.at && Date.parse(b.at) === Date.parse(held.at) ? b : null", "b"]]],
  ["asked for before anyone reads", PAGE, "read", [["const waiting = () =>", "setTimeout(() => ask(), 0);\n    const waiting = () =>"]]],
  ["asked for at every move", PAGE, "read", [["      asked = true;\n", ""]]],
  ["a step the page does not print", PAGE, "report", [["own = r.step ? F.pct(r.move, 1) : \"\"", "own = r.step ? F.pct(((base.engine || {}).event || {}).jq, 1) : \"\""]]],
  ["silent about a report with no separate move", PAGE, "report", [["? \"no separate move\" : waiting()", "? [] : waiting()"]]],
  ["a late companion ignored", PAGE, "report", [["JSON.stringify(reads()) === companion) return;", "true) return;"]]],
  ["a date with no curve taken in silence", PAGE, "panel", [["if (picked && picked !== H.expiry) { ctx.fillStyle", "if (false) { ctx.fillStyle"]]],
  ["a date the reader chose taken back by a field that came late", PAGE, "panel", [["if (picked === null && typeof opts.chosen === \"function\") picked = opts.chosen();", ""]]],
  ["the panel left on a date the field cannot read", PAGE, "panel", [["if (panel && H.expiry !== panel && !picked)", "if (false)"]]],
  ["the chips' chances of the panel's date for all", PAGE, "panel", [["const p = chanceAt(q.s, pin); said", "const p = chanceAt(H.s, pin); said"]]],
  ["chips left with chances after the pin", PAGE, "panel", [["detail: on ? { price: pin, said, because, label: \"Finish at or above \" + money(pin) } : null", "detail: { price: pin, said, because, label: \"\" }"]]],
  ["the date's hairline two sessions off", PAGE, "read", [["cut = H ? slotAt(slots, model.dates, H.s, bar, weekly()) : -1;", "cut = H ? slotAt(slots, model.dates, H.s, bar, weekly()) - 2 : -1;"]]],
  ["the report's line a session late", PAGE, "read", [["x = Math.round((Xs(G, rep) + Xs(G, rep + 1)) / 2) + 0.5, rows", "x = Math.round((Xs(G, rep + 1) + Xs(G, rep + 2)) / 2) + 0.5, rows"]]],
  ["a switch left on where no bars came", CHART, "two", [["      mark();\n      load();", "      load();"]]],
  ["the dividend named a session late", PAGE, "dividend", [["slotAt(slots, model.dates, model.ex.session, bar, weekly())", "slotAt(slots, model.dates, model.ex.session + 1, bar, weekly())"]]],
  ["a dividend the popover keeps to itself", PAGE, "dividend", [["lines: r.ex && paid >= 0 && !why ?", "lines: false ?"]]],
  ["a dividend written over the report", PAGE, "dividend", [["row += lines.length;", ""]]],
  ["a dividend named where no step shows", PAGE, "dividend", [["(L.price.y1 - L.price.y0) >= 3) note(paid", "(L.price.y1 - L.price.y0) >= 0) note(paid"]]],
  ["the chart's close called the last price", PAGE, "report", [["the chart's last close, ", "the last price, "]]],
  ["a reason that forgets the expiries before the last", PAGE, "states", [["(by.get(why) || []).concat(at)", "[at]"]]],
  ["a popover that fails where there is no field", PAGE, "states", [["= model.read || {}, at", "= model.read, at"]]],
  ["a name with no field silent about it", CHART, "states", [["if (lack) legend.append(", "if (false) legend.append("]]],
  ["a scale cut at the last quotes", PAGE, "light", [["of j > cut ? fan.map((line) => line[j]) : beam[j])", "of fan.map((line) => line[j]))"]]],
  ["a scale that waits for dates nobody reads", PAGE, "light", [["Math.min(a > cut ? slots.length : cut + 1, ", "Math.min(slots.length, "]]],
  ["a scale stretched to tails nobody quoted", PAGE, "light", [["LOOK.BEYOND * (q[1] - q[0])", "1e9"]]],
  ["a level's tag left under the crosshair's plate", CHART, "read", [["drawTags(aim === null ? tags : tags.filter((q) => Math.abs(q.at - aim) > 16)", "drawTags(aim === null ? tags : tags.filter((q) => Math.abs(q.at - aim) > 0)"]]],
  ["a picture put away in silence", CHART, "two", [["if (was && was !== lay) was.off();", ""]]],
  ["a picture over the past given the future's view", CHART, "two", [["(beyond() ? aheadView(", "(S.far ? aheadView("]]],
  ["the report's name at the foot of the light", PAGE, "texts", [["L.vol.y0 + 8 + 13 * (row + k)", "L.price.y1 - 8 - 13 * k"]]],
  ["labels left under the crosshair", PAGE, "read", [["if (!over) set = () => kept.forEach", "set = () => kept.forEach"]]],
  ["a month half covered by the crosshair's date", CHART, "read", [["const bare = (x, label) => !date ||", "const bare = (x, label) => true || !date ||"]]],
  ["labels with nothing between them and the light", PAGE, "read", [["ctx.globalAlpha = 0.55; ctx.strokeText(text, x, y);", ""]]],
  ["labels in two columns on a phone", PAGE, "panel", [["+ wing + 20 <= side", "+ wing + 20 <= 1e9"]]],
  ["a dear name's prices left out for want of room", PAGE, "panel", [["[rungs.map((r) => F.px(r.px, 0))]", "[]"]]],
  ["prices rounded where the chart shows the cents", PAGE, "panel", [[">= LOOK.WHOLE * (", ">= 0 * ("]]],
  ["old curves drawn", PAGE, "states", [["behind >= LOOK.LAG", "behind >= 99"]]],
  ["the price line through the axis", CHART, "read", [["Math.round(S.cross.y) + 0.5, L.x1, Math.round(S.cross.y) + 0.5, C.soft, [4, 4]", "Math.round(S.cross.y) + 0.5, L.W, Math.round(S.cross.y) + 0.5, C.soft, [4, 4]"]]],
  ["the candles wait for a lost file", CHART, "states", [["Promise.race([bring(first), new Promise((done) => setTimeout(done, GEO.WAIT))])", "bring(first)"]]],
  ["a lost file says nothing", CHART, "states", [["l.why = l.lost; mark(); chrome(); } }, GEO.LOST);", "} }, GEO.LOST);"]]],
  ["loaded though turned off", CHART, "states", [["const chosen = (S) => (S.pick === \"0\" ? null : ", "const chosen = (S) => ("]]],
  ["a late bar taken for the next day", PAGE, "states", [["hours() ? NIGHT : 0", "0"]]],
  ["loaded on a five-minute chart", CHART, "states", [["const suits = (l, tf) => !l.sizes.length || l.sizes.includes(tf);", "const suits = () => true;"]]],
  ["the last bar's reading while the field is read", CHART, "read", [["if (own) read.replaceChildren(...own);", "if (false) read.replaceChildren();"]]],
  ["the axis without chances", CHART, "read", [["if (q.p) { ctx.textAlign", "if (false) { ctx.textAlign"]]],
];
let planted = 0;
for (const [i, [name, file, group, transforms]] of PLANTS.entries()) {
  if (i % PART[1] !== PART[0]) continue;
  const bad = await battery({ [file]: applyTransforms(SRC(file), transforms, file) }, [group]);
  planted++;
  if (process.env.SHOW) console.log(name, "->", bad.slice(0, 3).join(" | ").slice(0, 230));
  ok(bad.length > 0, "PLANTED WRONG BUILD, " + name + ": no rule failed");
}
console.log(`✓ flows-odds-draw: ${checks} assertions, ${planted} planted wrong builds each failed`);
