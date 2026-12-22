const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, name) => (name[0] === "#" ? String.fromCodePoint(name[1] === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1))) : NAMED[name] ?? all));
const safe = (text) => text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

export function parse(text) {
  const root = { tag: "", at: {}, kids: [] }, open = [root], piece = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<\/([\w:-]+)\s*>|<([\w:-]+)((?:\s+[\w:-]+\s*=\s*"[^"]*")*)\s*(\/?)>|([^<]+)/g;
  let at = 0;
  for (const m of text.matchAll(piece)) {
    if (m.index !== at) throw new Error(`the figure cannot be read at ${JSON.stringify(text.slice(at, at + 60))}`);
    at = m.index + m[0].length;
    const top = open[open.length - 1];
    if (m[1]) { if (top.tag !== m[1]) throw new Error(`the figure closes ${m[1]} inside ${top.tag}`); open.pop(); }
    else if (m[2]) {
      const node = { tag: m[2], at: Object.fromEntries([...m[3].matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map((a) => [a[1], plain(a[2])])), kids: [] };
      top.kids.push(node);
      if (!m[4]) open.push(node);
    } else if (m[5] && (/\S/.test(m[5]) || top.tag === "text" || top.tag === "tspan")) top.kids.push(plain(m[5]));
  }
  if (at !== text.length || open.length !== 1) throw new Error("the figure ends in the middle");
  return root.kids.find((node) => node.tag === "svg");
}

const styleOf = (text = "") => new Map(text.split(";").map((part) => part.split(/:(.*)/s)).filter((part) => part.length > 1 && part[0].trim()).map(([name, value]) => [name.trim(), value.trim()]));
const written = (map) => [...map].map(([name, value]) => `${name}:${value}`).join(";");
const short = (n, places) => { if (!Number.isFinite(n)) throw new Error("the figure places something nowhere"); const text = (Math.round(n * 10 ** places) / 10 ** places).toFixed(places).replace(/\.?0+$/, ""); return text === "-0" || text === "" ? "0" : text.replace(/^(-?)0\./, "$1."); };

const LONG = 64;
export function pathOf(d, places = 1) {
  const step = 10 ** places, whole = (v) => Math.round(v * step), say = (v) => short(v / step, places);
  const words = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || [], moves = [];
  let x = 0, y = 0, from = [0, 0], k = 0;
  const pair = () => { const to = [whole(Number(words[k])), whole(Number(words[k + 1]))]; k += 2; return to; };
  while (k < words.length) {
    const command = /[A-Za-z]/.test(words[k]) ? words[k++] : null;
    if (command === "z" || command === "Z") { moves.push(["z"]); [x, y] = from; continue; }
    if (command === "M") { const to = pair(); moves.push(["m", to[0] - x, to[1] - y]); [x, y] = to; from = to; }
    else if (command === "L" || command === null) { const to = pair(); moves.push(["l", to[0] - x, to[1] - y]); [x, y] = to; }
    else if (command === "C") { const a = pair(), b = pair(), to = pair(); moves.push(["c", a[0] - x, a[1] - y, b[0] - x, b[1] - y, to[0] - x, to[1] - y]); [x, y] = to; }
    else if (command === "Q") { const a = pair(), to = pair(); moves.push(["q", a[0] - x, a[1] - y, to[0] - x, to[1] - y]); [x, y] = to; }
    else throw new Error(`a path of the figure uses ${command}`);
  }
  const square = moves.every(([c, dx, dy]) => c === "m" || c === "z" || (c === "l" && (!dx || !dy))), long = moves.length > LONG;
  let out = "", mode = "";
  for (const [c, ...v] of moves) {
    if (c === "z") { out += "z"; mode = "z"; continue; }
    if (c === "l" && !v[0] && !v[1] && long && mode !== "m") continue;
    if (c === "l" && square) { out += v[1] ? `v${say(v[1])}` : `h${say(v[0])}`; mode = "h"; continue; }
    out += (c === mode || (mode === "m" && c === "l") ? " " : c) + v.map(say).join(" ");
    mode = c;
  }
  return out;
}

const PAINT = new Set(["fill", "stroke", "opacity", "fill-opacity", "stroke-opacity", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-dashoffset", "fill-rule"]);
function painted(style, base = {}) {
  const out = new Map();
  for (const [name, value] of style) {
    if (!PAINT.has(name)) throw new Error(`the figure is painted with ${name}, which the press does not know`);
    const v = /^#/.test(value) || value === "none" ? value : value.split(",").map((part) => (Number.isFinite(Number(part)) ? short(Number(part), 3) : part)).join(",");
    if (base[name] === v) continue;
    out.set(name, v);
  }
  if (out.get("stroke-dashoffset") === "0") out.delete("stroke-dashoffset");
  if (!style.has("stroke") || style.get("stroke") === "none") for (const name of [...out.keys()]) if (/^stroke-/.test(name)) out.delete(name);
  if (style.get("fill") === "none") out.delete("fill-opacity");
  return out;
}
const unseen = (style) => (style.get("fill") === "none" && !style.has("stroke")) || (style.get("stroke-width") === "0" && style.get("fill") === "none") || style.get("opacity") === "0";
const DEFAULTS = { "stroke-width": "1", opacity: "1", "stroke-linejoin": "round", "stroke-linecap": "butt" };

function textOf(node) {
  const style = styleOf(node.at.style), font = /([\d.]+)px/.exec(style.get("font") || style.get("font-size") || ""), out = new Map();
  if (style.get("fill") && style.get("fill") !== "#000000") out.set("fill", style.get("fill"));
  if (font) out.set("font-size", `${short(Number(font[1]), 2)}px`);
  if (/\b(?:italic|oblique)\b/.test(style.get("font") || "")) out.set("font-style", "italic");
  if (/\b(?:bold|[6-9]00)\b/.test(style.get("font") || "")) out.set("font-weight", "600");
  if (style.get("text-anchor") && style.get("text-anchor") !== "start") out.set("text-anchor", style.get("text-anchor"));
  for (const [name, value] of style) if (["opacity", "fill-opacity"].includes(name)) out.set(name, value);
  return out;
}

export function slim(svg, { places = 1 } = {}) {
  const root = parse(svg), box = root.at.viewBox.split(/\s+/).map(Number), lines = [], clips = new Map(), shapes = new Map(), defs = [], names = new Map();
  let made = 0;
  const letter = () => { let n = made++, out = ""; do { out = "abcdefghijklmnopqrstuvwxyz"[n % 26] + out; n = Math.floor(n / 26) - 1; } while (n >= 0); return out; };
  const seek = (node, seen) => { if (typeof node === "string") return; seen(node); node.kids.forEach((kid) => seek(kid, seen)); };
  seek(root, (node) => {
    if (node.tag === "clipPath") { const { tag, at } = node.kids.find((kid) => kid.tag); clips.set(node.at.id, tag === "path" ? pathOf(at.d, places) : ["x", "y", "width", "height"].map((k) => short(Number(at[k]), places))); }
    if (node.tag === "path" && node.at.id) shapes.set(node.at.id, node);
  });
  const whole = (rect) => Number(rect[0]) <= 0 && Number(rect[1]) <= 0 && Number(rect[0]) + Number(rect[2]) >= box[2] && Number(rect[1]) + Number(rect[3]) >= box[3];
  const named = (key, write) => { if (!names.has(key)) { const id = letter(); names.set(key, id); defs.push(write(id)); } return names.get(key); };
  const clipped = (value) => {
    const m = /^url\(#([\w-]+)\)$/.exec(value || ""), rect = m && clips.get(m[1]);
    if (!rect || (Array.isArray(rect) && whole(rect))) return "";
    return ` clip-path="url(#${named(`clip ${rect}`, (id) => `<clipPath id="${id}">${Array.isArray(rect) ? `<rect x="${rect[0]}" y="${rect[1]}" width="${rect[2]}" height="${rect[3]}"/>` : `<path d="${rect}"/>`}</clipPath>`)})"`;
  };
  const flat = [];
  const walk = (node, clip, turn) => {
    if (typeof node === "string" || ["defs", "style", "clipPath", "metadata"].includes(node.tag)) return;
    const own = node.at["clip-path"] || clip;
    if (node.tag === "g" || node.tag === "svg") {
      if (node.tag === "g" && node.at.style && !node.kids.some((kid) => kid.tag === "text")) throw new Error("the figure paints a whole group, which the press does not know");
      node.kids.forEach((kid) => walk(kid, own, node.tag === "g" ? node : null));
    } else flat.push({ node, clip: own, group: turn });
  };
  walk(root, "", null);
  const items = [], put = (kind, body, paint = "", tail = "", low = false) => items.push({ kind, body, paint, tail, low });
  for (let i = 0; i < flat.length; i++) {
    const { node, clip, group } = flat[i];
    if (node.tag === "path") {
      const style = styleOf(node.at.style);
      if (node.at.id || unseen(style) || !node.at.d?.trim()) continue;
      let k = i;
      while (flat[k + 1]?.node.tag === "path" && flat[k + 1].node.at.d === node.at.d && flat[k + 1].clip === clip) k++;
      const d = pathOf(node.at.d, places), paints = flat.slice(i, k + 1).map((one) => written(painted(styleOf(one.node.at.style), DEFAULTS))), tail = clipped(clip);
      if (k === i || d.length < 60) paints.forEach((paint) => put("path", `d="${d}"`, paint, tail, GRID.test(paint)));
      else { const id = letter(); items.push({ line: `<defs><path id="${id}" d="${d}"/></defs>` }); paints.forEach((paint) => put("use", `xlink:href="#${id}"`, paint, tail)); }
      i = k;
    } else if (node.tag === "use") {
      const run = [];
      let k = i;
      for (; flat[k] && flat[k].node.tag === "use" && flat[k].clip === clip && flat[k].node.at["xlink:href"] === node.at["xlink:href"] && flat[k].node.at.style === node.at.style; k++) run.push(flat[k].node.at);
      const mark = shapes.get(node.at["xlink:href"].slice(1));
      if (!mark) throw new Error("the figure repeats a mark it does not draw");
      const style = new Map([...styleOf(node.at.style), ...styleOf(mark.at.style)]);
      if (!unseen(style)) {
        const shape = pathOf(mark.at.d, 2), paint = written(painted(style, DEFAULTS));
        const id = named(`mark ${shape} ${paint}`, (own) => `<marker id="${own}" markerUnits="userSpaceOnUse" overflow="visible"><path style="${paint}" d="${shape}"/></marker>`);
        const spots = run.map((at) => [Number(at.x), Number(at.y)]), url = `url(#${id})`;
        items.push({ line: `<path${clipped(clip)} style="fill:none" marker-start="${url}"${run.length > 1 ? ` marker-mid="${url}" marker-end="${url}"` : ""} d="${spreadOut(spots, places)}"/>` });
      }
      i = k - 1;
    } else if (node.tag === "text") words(node, group, put, (line) => items.push({ line }));
    else if (node.tag === "rect" && group?.at.transform) rule(node, group, (line) => items.push({ line }));
    else if (node.tag === "image" && /^data:image\/png;base64,/.test(node.at["xlink:href"])) {
      const sides = ["x", "y", "width", "height"].filter((k) => node.at[k] !== undefined).map((k) => `${k}="${short(Number(node.at[k]), places)}"`), turned = node.at.transform ? ` transform="${node.at.transform.replace(/-?\d+\.?\d*/g, (v) => short(Number(v), 3))}"` : "";
      items.push({ line: `<image${clipped(clip)} ${sides.join(" ")}${turned} xlink:href="${node.at["xlink:href"].replace(/\s+/g, "")}"/>` });
    }
    else throw new Error(`the figure holds <${node.tag}>, which the press does not know`);
  }
  for (let i = 0; i < items.length; i++) {
    if (!items[i].low && items[i].kind !== "text") continue;
    let k = i;
    while (items[k] && (items[k].low || items[k].kind === "text")) k++;
    const run = items.slice(i, k), low = run.filter((one) => one.low), said = run.filter((one) => !one.low);
    items.splice(i, k - i, ...low, ...said);
    i = k - 1;
  }
  for (let i = 0; i < items.length; i++) {
    const one = items[i];
    if (one.line) { lines.push(one.line); continue; }
    let k = i + 1;
    while (items[k] && items[k].kind === one.kind && items[k].paint === one.paint && items[k].tail === one.tail && !/(^|;)opacity:/.test(one.paint)) k++;
    const run = items.slice(i, k), wrap = (body) => (one.kind === "text" ? `<text ${body[0]}>${body[1]}</text>` : `<${one.kind} ${body}/>`);
    lines.push(run.length === 1 ? wrap(one.kind === "text" ? [`${one.body[0]} style="${one.paint}"`, one.body[1]] : `${one.tail.trim() ? `${one.tail.trim()} ` : ""}style="${one.paint}" ${one.body}`) : `<g${one.tail} style="${one.paint}">${run.map((each) => wrap(each.body)).join("")}</g>`);
    i = k - 1;
  }
  const head = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${box.map((v) => short(v, 2)).join(" ")}" font-family="Google Sans,system-ui,sans-serif" stroke-linejoin="round" style="background:#07080b">`;
  return [head, ...(defs.length ? ["<defs>", ...defs, "</defs>"] : []), ...lines, "</svg>"].join("\n");
}

const GRID = /stroke:#e0e6f3;stroke-opacity:\.085/;
function spreadOut(spots, places) {
  const step = 10 ** places, whole = spots.map((spot) => spot.map((v) => Math.round(v * step)));
  let x = 0, y = 0;
  const out = whole.map(([a, b]) => { const said = `${short((a - x) / step, places)} ${short((b - y) / step, places)}`; x = a; y = b; return said; });
  return `m${out.join(" ")}${spots.length > 1 ? "" : "h0"}`;
}

const angleOf = (text) => Number(/rotate\((-?[\d.]+)/.exec(text)?.[1] || 0), listed = (text, places) => text.trim().split(/[\s,]+/).map((v) => short(Number(v), places)).join(" ");
function moved(text, places) {
  const move = /translate\((-?[\d.]+)[ ,]+(-?[\d.]+)\)/.exec(text), angle = angleOf(text);
  if (!move) throw new Error(`a label stands at ${text}, which the press does not know`);
  return `translate(${short(Number(move[1]), places)} ${short(Number(move[2]), places)})${angle ? `rotate(${short(angle, 2)})` : ""}`;
}
const within = (group, places, body) => `<g transform="${moved(group.at.transform, places)}" style="${written(new Map([...styleOf(group.at.style)].filter(([name]) => ["fill", "opacity"].includes(name))))}">${body}</g>`;
const rule = (node, group, line, places = 3) => line(within(group, places, `<rect ${["x", "y", "width", "height"].map((k) => `${k}="${short(Number(node.at[k]), places)}"`).join(" ")}/>`));

function words(node, group, put, line, places = 3) {
  const list = (text) => listed(text, places);
  if (group?.at.transform) {
    const kids = node.kids.filter((kid) => kid.tag === "tspan").map((kid) => `<tspan x="${list(kid.at.x)}" y="${list(kid.at.y)}" style="${written(textOf(kid))}">${safe(kid.kids.join(""))}</tspan>`);
    line(within(group, places, `<text>${kids.join("")}</text>`));
    return;
  }
  const angle = angleOf(node.at.transform || ""), [x, y] = node.at.x === undefined ? [] : [list(node.at.x), list(node.at.y)];
  const where = x === undefined ? `transform="${moved(node.at.transform || "", places)}"` : `x="${x}" y="${y}"${angle ? ` transform="rotate(${short(angle, 2)} ${x} ${y})"` : ""}`;
  put("text", [where, safe(node.kids.join(""))], written(textOf(node)));
}

export function patch(rest, next) {
  const a = rest.split("\n"), b = next.split("\n"), at = new Map(), ops = [];
  a.forEach((line, i) => { if (!at.has(line)) at.set(line, []); at.get(line).push(i); });
  let from = 0;
  for (const line of b) {
    const k = (at.get(line) || []).find((i) => i >= from), last = ops[ops.length - 1];
    if (k === undefined) { ops.push(line); continue; }
    if (Array.isArray(last) && last[1] === k) last[1] = k + 1; else ops.push([k, k + 1]);
    from = k + 1;
  }
  return ops;
}
export const patched = (rest, ops) => { const lines = rest.split("\n"); return ops.map((op) => (typeof op === "string" ? op : lines.slice(op[0], op[1]).join("\n"))).join("\n"); };
