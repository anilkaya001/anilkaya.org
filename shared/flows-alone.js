const page = (row) => Object.freeze({ tab: "", member: true, named: false, linked: false, ...row, path: `/flows/${row.key}/`, reads: Object.freeze([...(row.reads || [])]) });

export const ALONE = Object.freeze([
  page({
    key: "field", label: "Field", gate: "FLOWS_FIELD", glyph: "field", group: "railToday", after: "overview", tab: "railMarket", member: false, sheet: "/assets/css/flows-field.css",
    reads: ["field", "universe?cols=t,px,chg,mcap,sig,ivp,vrp,tilt,gexAdv,ed,rd,iv30", "lk?k=strips,strips:series,alerts"],
    ask: "What does it add up to?", line: "Every name as one light", plate: "moves", said: "Every name is a light, placed by how names move together. Replay the session.",
  }),
  page({
    key: "screen", label: "Screener", gate: "FLOWS_SCREEN", glyph: "sliders", group: "railToday", after: "waterfall", tab: "railBoards", sheet: "/assets/css/flows-lux-screen.css",
    reads: ["universe", "names"],
    ask: "Which names stand out?", line: "Every name, every measure", plate: "boards", said: "Every name against every stored measure, by a drag or by one typed sentence.",
  }),
  page({
    key: "draw", label: "Draw your view", gate: "FLOWS_DRAW", glyph: "draw", group: "railTools", after: "", named: true, sheet: "/assets/css/flows-lux-view.css",
    reads: ["card?t={t}"],
    ask: "How would I trade it?", line: "Your curve, and its trade", plate: "positioning", said: "Bend the market's odds to yours and see the listed trade that fits.",
  }),
  page({
    key: "book", label: "Book", gate: "FLOWS_BOOK", glyph: "book", group: "railToday", after: "watch", member: false, sheet: "/assets/css/flows-book.css", linked: true,
    ask: "What do I hold?", line: "Your positions as one field", plate: "desk", said: "Your own positions as one field of profit and loss, kept on your device.",
  }),
]);

export function placeAfter(list, after, item, keyOf) {
  const at = list.findIndex((x) => keyOf(x) === after) + 1;
  return [...list.slice(0, at), item, ...list.slice(at)];
}
