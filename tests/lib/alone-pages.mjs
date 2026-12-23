export const RAIL = Object.freeze({
  railToday: ["/flows/", "/flows/field/", "/flows/watch/", "/flows/book/", "/flows/waterfall/", "/flows/screen/"],
  railTools: ["/flows/work/", "/flows/draw/", "/flows/strategy/", "/flows/desk/"],
});

export const ALONE = Object.freeze([
  { key: "field", name: "Field", gate: "FLOWS_FIELD", glyph: "field", group: "railToday", tab: "Market", member: false, led: ["/flows/market/"] },
  { key: "screen", name: "Screener", gate: "FLOWS_SCREEN", glyph: "sliders", group: "railToday", tab: "Boards", member: true },
  { key: "draw", name: "Draw your view", gate: "FLOWS_DRAW", glyph: "draw", group: "railTools", tab: null, member: true, asks: true },
  { key: "work", name: "Workspace", gate: "FLOWS_WORK", glyph: "work", group: "railTools", tab: null, member: true, ships: "owner" },
  { key: "book", name: "Book", gate: "FLOWS_BOOK", glyph: "book", group: "railToday", tab: null, member: false, lends: ["/flows/ticker/", "/flows/strategy/"] },
].map((p) => Object.freeze({ ships: "on", ...p, path: `/flows/${p.key}/`, page: p.key + "Page" })));

const each = (f) => Object.freeze(Object.fromEntries(ALONE.map(f)));
export const ON = each((p) => [p.gate, "on"]);
export const OFF = each((p) => [p.gate, "off"]);
export const ALL_OPEN = each((p) => [p.key, true]);
export const aloneAt = (path) => ALONE.find((p) => p.path === path) || null;

const word = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
export const drawnOn = (env, owner) => { const w = word(env.FLOWS_DESIGN); return w === "2" || (w === "owner" && owner === true); };
export const openTo = (env, owner, p) => { const w = word(env[p.gate]); return drawnOn(env, owner) && (w === "on" || (w !== "off" && owner === true)); };
export const shownToAll = (env, p) => drawnOn(env, false) && word(env[p.gate]) === "on";

export const rowOf = (p) => `<a href="${p.path}" data-${p.key}-nav><svg class="ui-g" aria-hidden="true" focusable="false"><use href="#g-${p.glyph}"/></svg><span class="rail-label">${p.name}</span></a>`;
export const countRow = (html, p) => html.split(`<a href="${p.path}" data-${p.key}-nav>`).length - 1;

const WORDS = /( data-open=")([a-z0-9 ]+)(")/;
const worded = (html, p) => html.replace(WORDS, (m, a, list, b) => {
  const words = list.split(" "), next = [...ALONE.slice(ALONE.indexOf(p) + 1).map((x) => x.key), "ticker"].map((k) => words.indexOf(k)).find((i) => i >= 0);
  return next === undefined || words.includes(p.key) ? m : a + [...words.slice(0, next), p.key, ...words.slice(next)].join(" ") + b;
});
const unworded = (html, p) => html.replace(WORDS, (m, a, list, b) => a + list.split(" ").filter((w) => w !== p.key).join(" ") + b);

export function withRail(html, p) {
  const head = html.indexOf(`id="${p.group}">`), from = head < 0 ? -1 : html.indexOf('role="group"', head), end = from < 0 ? -1 : html.indexOf("</div>", from);
  if (end < 0) return html;
  const order = RAIL[p.group], mine = order.indexOf(p.path), rows = [...html.slice(from, end).matchAll(/<a href="([^"]+)"[^]*?<\/a>/g)].map((m) => [order.indexOf(m[1]), from + m.index, from + m.index + m[0].length]);
  const next = rows.find(([at]) => at > mine);
  return next ? html.slice(0, next[1]) + rowOf(p) + "\n      " + html.slice(next[1]) : html.slice(0, rows.at(-1)[2]) + "\n      " + rowOf(p) + html.slice(rows.at(-1)[2]);
}
export const withRow = (page, p) => withRail(worded(page, p), p);
export const withoutRow = (html, p) => unworded(html, p).replace("\n      " + rowOf(p), "");

const LENT = [/\n<script src="\/assets\/js\/flows-book-put\.js\?v=\d+" defer><\/script>/, /(?:<i hidden data-defer="book-store" data-src="[^"]+"><\/i>\n)+/];
export const lent = (html) => LENT.filter((re) => re.test(html)).length;
export const withoutLent = (html) => LENT.reduce((text, re) => text.replace(re, ""), html);
