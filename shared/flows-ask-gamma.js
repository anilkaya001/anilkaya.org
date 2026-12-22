import { count, dayOf, envelope, fact, figure, fin, listed, money, nothing, pct, price, put, round, shortDay, str, strikeOf } from "./flows-ask-kit.js";
import { levelsOf, priceSaid, quoteOf, readSpot } from "./flows-ask-names.js";
import { past } from "./flows-ask-clock.js";

const sideOf = (v) => (v === null ? null : v > 0 ? "long" : v < 0 ? "short" : "level");
const sum = (a) => a.reduce((x, y) => x + y, 0);

export function gammaBars(card) {
  const G = card && card.panels && card.panels.surface && card.panels.surface.status === "ok" ? card.panels.surface : null, grid = G && G.oi && Array.isArray(G.oi.gamma) ? G.oi.gamma : null;
  if (!grid || !Array.isArray(G.strikes)) return null;
  const days = Array.isArray(G.expiries) ? G.expiries : [], used = days.map((_, j) => j).filter((j) => grid.some((r) => Array.isArray(r) && fin(r[j]) !== null)), front = used.length ? used[0] : 0;
  const bars = G.strikes.map((K, i) => {
    const cells = (Array.isArray(grid[i]) ? grid[i] : []).map(fin), got = cells.filter((v) => v !== null), first = cells[front] ?? null;
    return [fin(K), got.length ? Math.round(sum(got)) : null, first === null ? null : Math.round(first)];
  }).filter((x) => x[0] !== null).sort((x, y) => x[0] - y[0]);
  return { bars, n: used.length, front: used.length > 1 ? str(days[front]) : null, last: used.length ? str(days[used[used.length - 1]]) : null };
}

const ASKED = Object.freeze({ flip: "gamma flip", call: "call wall", put: "put wall", pain: "max pain" });
const apart = (k, px) => { const d = k / px - 1; return Math.abs(d) < 5e-4 ? "level with the price" : pct(Math.abs(d)) + (d > 0 ? " above" : " below") + " the price"; };

export function gammaLook(card, { ticker: t, level = null } = {}, { strips = null, now = null } = {}) {
  if (!card || !card.panels) return nothing("No dealer gamma by strike is stored for " + t + ".");
  const held = gammaBars(card), read = held ? held.bars.filter((x) => x[1] !== null) : [], at = str(card.generatedAt), day = dayOf(card.sessionDate), lv = levelsOf(card), q = quoteOf(card, strips, t, { bars: 2, now });
  if (!held) return nothing("No dealer gamma by strike is stored for " + t + ".");
  if (!read.length) return nothing("Every strike of " + t + "'s dealer gamma came back empty.");
  const Z = (card.panels.levels && card.panels.levels.zeroGamma) || {}, book = fin(Z.atSpot), cover = fin(Z.coverage), near = sum(read.map((x) => x[1])), peak = read.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a)), side = sideOf(book), part = sideOf(near), n = held.n, few = "nearest " + (n === 1 ? "expiry" : n);
  const within = (k) => held.bars.some((x) => x[0] === k), rows = held.bars.concat([lv.call, lv.put].filter((k) => k !== undefined && !within(k)).map((k) => [k, null, null])).sort((x, y) => x[0] - y[0]);
  const on = " at the close of " + shortDay(day), walls = [["call", "call wall"], ["put", "put wall"]].filter(([k]) => lv[k] !== undefined);
  const facts = [
    book === null ? null : fact("gamma/" + t, "On the feed's convention (dealers long calls, short puts), dealers held " + money(Math.abs(book)) + " of " + side + " gamma in " + t + " per 1% move, across all expiries" + on + ".", "card", at, [t], [put(t, "gex", money(Math.abs(book)), "dealer gamma per 1% move, all expiries", { v: book, side }), put(t, "gex.side", side, "the side of dealer gamma, all expiries", { side })]),
    fact("gamma/" + t + "/near", "In the " + (n === 1 ? "nearest expiry" : few + " expiries") + " alone it was " + money(Math.abs(near)) + " of " + part + " gamma per 1% move, on the same convention.", "card", at, [t], [put(t, "gex.near", money(Math.abs(near)), "dealer gamma per 1% move, " + few + (n === 1 ? "" : " expiries"), { v: near, side: part })]),
    fact("gamma/" + t + "/peak", "The largest strike in the " + (n === 1 ? "nearest expiry" : few + " expiries") + " of " + t + " was " + strikeOf(peak[0]) + ", " + money(peak[1], true) + " per 1% move.", "card", at, [t], [put(t, "gex.peak", strikeOf(peak[0]), "the strike with the most dealer gamma in the " + few, { v: peak[0] })]),
    walls.length ? fact("gamma/" + t + "/levels", t + "'s walls were " + listed(walls.map(([k, say]) => "the " + say + " at " + strikeOf(lv[k]))) + on + ".", "card", at, [t], walls.map(([k, say]) => put(t, k, strikeOf(lv[k]), say, { v: lv[k] }))) : null,
    lv.flip === undefined ? null : fact("gamma/" + t + "/flip", "Dealer gamma in " + t + " changed sign at " + price(lv.flip) + (cover === null ? "" : ", read on " + pct(cover, 0) + " of the feed's gross gamma") + ".", "card", at, [t], [put(t, "flip", price(lv.flip), "gamma flip", { v: lv.flip })]),
    q.px === null ? null : fact("gamma/" + t + "/price", priceSaid(t, q), q.src, q.at || at, [t], [put(t, "px", price(q.px), "price", { v: q.px })]),
  ].filter(Boolean);
  const figures = [
    book === null ? null : figure("All expiries, per 1%", book, "money", { k: "gex", signed: true, hue: "gamma", note: "dealers " + side + " gamma" }),
    figure(n === 1 ? "Nearest expiry, per 1%" : "Nearest " + n + ", per 1%", near, "money", { k: "gexNear", signed: true, hue: "gamma", note: "the sum of these bars" }),
    figure("Largest of these strikes", strikeOf(peak[0]), "text", { k: "gexPeak", note: money(peak[1], true) }),
    lv.flip === undefined ? null : figure("Gamma flip", price(lv.flip), "text", { k: "flip", note: q.px === null ? null : pct(lv.flip / q.px - 1, 1, true) + " from the price" }),
  ].filter(Boolean);
  const split = side !== null && side !== part, nearest = n === 1 ? "in the nearest expiry" : "in the nearest " + n, one = Object.hasOwn(ASKED, level || "") ? level : null, own = one && lv[one], old = past(day, now), then = old ? "On " + old + " " : "", they = old ? then + "dealers were " : "Dealers are ", it = old ? "changed" : "changes";
  const three = [["call", "call "], ["put", "put "]].filter(([k]) => fin(lv[k]) !== null).map(([k, w]) => w + strikeOf(lv[k])), whole = level !== "all" || (!three.length && fin(lv.flip) === null) ? null : t + (three.length ? "'s walls" + (old ? " on " + old : "") + ": " + three.join(", ") + (fin(lv.flip) === null ? "." : "; gamma flip " + price(lv.flip) + ".") : "'s dealer gamma " + it + " sign at " + price(lv.flip) + (old ? " on " + old : "") + ".");
  const where = whole ? whole : level === "peak" ? then + t + "'s largest gamma strike " + (old ? "was " : "is ") + strikeOf(peak[0]) + ", at " + money(peak[1], true) + " per 1%." : own === undefined || own === null || q.px === null ? null : one === "flip" ? then + t + "'s dealer gamma " + it + " sign at " + price(own) + ", " + apart(own, q.px) + "." : then + t + "'s " + ASKED[one] + (old ? " stood at " : " stands at ") + strikeOf(own) + ", " + apart(own, q.px) + ".";
  return { facts, used: facts.length, view: envelope("gamma", t + " dealer gamma by strike", { at, session: day, live: false, t, sub: "Open interest, " + count(n, "nearest expiry", "nearest expiries") + (held.last ? ", to " + shortDay(held.last) : "") + (held.front ? "; bright is " + shortDay(held.front) + " alone" : ""), open: [["GEX", t], ["HEDGE", t]],
    figures, rows, front: held.front, spot: round(q.px ?? readSpot(card), 4), levels: { ...lv }, cover, note: "Dealers long calls, short puts: the feed's convention.",
    line: where ? where
      : one ? "No " + ASKED[one] + " of " + t + (one === "pain" ? " is printed: too little expires to read one." : " is stored.")
        : side === null ? then + t + "'s dealer gamma " + (old ? "peaked" : "peaks") + " at " + strikeOf(peak[0]) + " " + nearest + "."
          : split ? they + side + " " + t + " gamma overall, " + part + " " + nearest + "."
            : lv.flip !== undefined && q.px !== null ? they + side + " gamma in " + t + "; it " + it + " sign at " + price(lv.flip) + "."
              : they + side + " gamma in " + t + ", most at the " + strikeOf(peak[0]) + " strike." }) };
}
