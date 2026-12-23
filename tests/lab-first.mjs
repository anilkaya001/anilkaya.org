import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { LESSONS, lessonsHash } from "./gen-first-fixtures.mjs";
import { ROOT, Rewriter, planted, press, scratch } from "./lib/lab-press.mjs";

const from = performance.now(), P = await press(), { sources, problems } = P.loadSources();
let checks = 0;
const clean = (wrong, message) => { checks++; assert.deepEqual(wrong.slice(0, 12), [], `${message}: ${wrong.length} wrong`); };
const same = (a, b, message) => { checks++; assert.deepEqual(a, b, message); };
clean(problems.map((p) => p.text), "the lessons read without a mistake");
const COURSES = sources.courses, stagesOf = (course) => course.modules.flatMap((module) => module.stages);
const FIXTURE = JSON.parse(readFileSync(new URL("./fixtures-first.json", import.meta.url), "utf8")), RAW = Object.entries(FIXTURE.made).flatMap(([name, list]) => list.map((figure) => ({ name: `${name} at ${figure.w}`, ...figure })));
const weight = (text) => gzipSync(text).length;
same([FIXTURE.provenance.lessons, Object.entries(FIXTURE.made).map(([name, list]) => [name, list.map((figure) => figure.w)])], [lessonsHash(), Object.entries(LESSONS).map(([name, { sheets }]) => [name, sheets.map(([w]) => w)])], "the raw figures are those of the made-up lessons as they stand: LAB_PYTHON=... node tests/gen-first-fixtures.mjs");

function spots(d) {
  const words = d.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi), out = [];
  let x = 0, y = 0, sx = 0, sy = 0, c = "", k = 0;
  const next = () => Number(words[k++]);
  while (k < words.length) {
    if (/[a-z]/i.test(words[k])) c = words[k++];
    const small = c === c.toLowerCase(), C = c.toUpperCase(), bx = small ? x : 0, by = small ? y : 0;
    if (C === "Z") { out.push("z"); x = sx; y = sy; continue; }
    if (C === "H") x = bx + next(); else if (C === "V") y = by + next();
    else { const n = C === "C" ? 3 : C === "Q" ? 2 : 1; for (let i = 1; i < n; i++) out.push([bx + next(), by + next()]); x = bx + next(); y = by + next(); }
    out.push([x, y]);
    if (C === "M") { sx = x; sy = y; c = small ? "l" : "L"; }
  }
  return out;
}
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const paint = (style = "") => Object.fromEntries(style.split(";").map((part) => part.split(":").map((v) => v.trim())).filter(([name]) => name).map(([name, value]) => [name, /^-?\.?\d/.test(value) && !value.includes(",") ? Number(Number(value.replace("px", "")).toFixed(3)) : value.replace(/\s/g, "")]));
const numbers = (text = "") => (text.match(/-?\d*\.?\d+/g) || []).map(Number);
const turned = (text = "") => { const turn = numbers(/rotate\(([^)]*)\)/.exec(text)?.[1]), move = numbers(/translate\(([^)]*)\)/.exec(text)?.[1]); return [...move, ...(turn[0] ? turn : [])]; };
function drawn(svg) {
  const shapes = {}, clips = {}, out = { paths: [], dots: [], words: [], box: /viewBox="([^"]+)"/.exec(svg)[1] }, open = [];
  let inside = 0, kept = null;
  for (const m of svg.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>([^<]*)/g)) {
    const [, end, tag, rest, single, text] = m, at = attributes(rest);
    if (end) { if (["defs", "marker", "clipPath"].includes(tag)) inside--; const last = open.pop(); if (last === "clipPath") kept = null; continue; }
    if (tag === "clipPath") kept = at.id;
    if (tag === "rect" && kept) clips[`url(#${kept})`] = ["x", "y", "width", "height"].map((k) => Number(at[k]));
    if (tag === "marker") shapes.last = at.id;
    if (tag === "path" && inside) { if (at.id) shapes[at.id] = { d: at.d, style: paint(at.style) }; else shapes[shapes.last] = { d: at.d, style: paint(at.style) }; }
    const up = open.filter((one) => typeof one === "object"), style = Object.assign({}, ...up.map((one) => one.style), paint(at.style)), clip = at["clip-path"] || [...up].reverse().find((one) => one.clip)?.clip || "";
    if (!inside && tag === "path" && at.d) {
      if (at["marker-start"]) { const list = spots(at.d), all = at["marker-mid"] ? list : list.slice(0, 1), mark = shapes[at["marker-start"].slice(5, -1)]; all.forEach((spot) => out.dots.push({ spot, shape: spots(mark.d), style: mark.style })); }
      else if (!(style.fill === "none" && !style.stroke)) out.paths.push({ list: spots(at.d), style, clip });
    }
    if (!inside && tag === "use") { const own = shapes[at["xlink:href"].slice(1)]; if (at.x === undefined) out.paths.push({ list: spots(own.d), style: { ...own.style, ...style }, clip }); else out.dots.push({ spot: [Number(at.x), Number(at.y)], shape: spots(own.d), style: { ...style, ...own.style } }); }
    if (tag === "text" && text.trim()) out.words.push({ text, place: [...numbers(at.x), ...numbers(at.y), ...turned(at.transform)], fill: style.fill, size: Number((/([\d.]+)px/.exec((at.style || "") + ";" + up.map((one) => one.raw).join(";")) || [])[1]) });
    if (tag === "rect" && !kept) out.words.push({ text: "the bar of a fraction", place: [...["x", "y", "width", "height"].map((k) => Number(at[k])), ...up.flatMap((one) => turned(one.move))], fill: style.fill, size: 0 });
    if (tag === "tspan") out.words.push({ text, place: [...numbers(at.x), ...numbers(at.y), ...up.flatMap((one) => turned(one.move))], fill: style.fill, size: Number((/([\d.]+)px/.exec(at.style || "") || [])[1]) });
    if (!single) { open.push(tag === "g" ? { style: paint(at.style), clip: at["clip-path"], raw: at.style || "", move: at.transform } : tag); if (["defs", "marker", "clipPath"].includes(tag)) inside++; }
  }
  out.clips = clips;
  return out;
}
const near = (a, b, most) => a === b || (Array.isArray(a) && Array.isArray(b) && Math.abs(a[0] - b[0]) <= most && Math.abs(a[1] - b[1]) <= most);
const LOOKS = ["fill", "stroke", "opacity", "fill-opacity", "stroke-opacity", "stroke-width", "stroke-dasharray"];
const USUAL = { opacity: 1, "fill-opacity": 1, "stroke-opacity": 1, "stroke-width": 1, "stroke-dasharray": "", fill: "none", stroke: "none" };
const look = (style) => JSON.stringify(LOOKS.map((name) => { const v = style[name] ?? USUAL[name]; return typeof v === "string" ? v.split(",").map((part) => (Number.isFinite(Number(part)) && part ? Number(Number(part).toFixed(3)) : part)).join() : v; }).map((v, i) => ((LOOKS[i] === "fill-opacity" && (style.fill ?? "none") === "none") || (/^stroke-/.test(LOOKS[i]) && (style.stroke ?? "none") === "none") ? "" : v)));
const low = (path) => path.style.stroke === "#e0e6f3" && path.style["stroke-opacity"] === 0.085;

function short(press) {
  const wrong = [];
  for (const figure of RAW) {
    const a = drawn(figure.svg), text = press.slim(figure.svg), b = drawn(text), say = (what) => wrong.push(`${figure.name}: ${what}`);
    if (text.length > 0.45 * figure.svg.length) say(`it is still ${text.length} of ${figure.svg.length} letters long`);
    if (JSON.stringify(b.box.split(" ").map(Number)) !== JSON.stringify([0, 0, figure.w, Number(figure.h.toFixed(2))])) say(`its box is ${b.box}`);
    for (const pick of [low, (path) => !low(path)]) {
      const old = a.paths.filter(pick), now = b.paths.filter(pick);
      if (old.length !== now.length) { say(`${old.length} paths became ${now.length}`); continue; }
      old.forEach((one, i) => {
        if (look(one.style) !== look(now[i].style)) say(`path ${i} is painted ${look(now[i].style)} and was ${look(one.style)}`);
        if (one.list.length <= 64 && one.list.length !== now[i].list.length) say(`path ${i} has ${now[i].list.length} points of ${one.list.length}`);
        else if (one.list.length === now[i].list.length ? !one.list.every((spot, k) => near(spot, now[i].list[k], 0.0501)) : !one.list.every((spot) => now[i].list.some((other) => near(spot, other, 0.101)))) say(`path ${i} runs another way`);
        const was = a.clips[one.clip], is = b.clips[now[i].clip];
        if (was && !is && !(was[0] <= 0 && was[1] <= 0)) say(`path ${i} lost its frame`);
        if (was && is && was.some((v, k) => Math.abs(v - is[k]) > 0.0501)) say(`path ${i} has another frame`);
      });
    }
    if (a.dots.length !== b.dots.length) say(`${a.dots.length} dots became ${b.dots.length}`);
    else a.dots.forEach((dot, i) => { if (!near(dot.spot, b.dots[i].spot, 0.0501) || look(dot.style) !== look(b.dots[i].style) || dot.shape.length !== b.dots[i].shape.length || !dot.shape.every((spot, k) => near(spot, b.dots[i].shape[k], 0.00501))) say(`dot ${i} moved or changed`); });
    const said = (list) => list.map((word) => [word.text, word.place.length, word.fill, word.size]).sort().map(String);
    if (JSON.stringify(said(a.words)) !== JSON.stringify(said(b.words))) say(`its words changed: ${said(b.words).filter((word, i) => word !== said(a.words)[i]).slice(0, 2)}`);
    a.words.forEach((word) => { if (word.place.length < 2 || !b.words.some((other) => other.text === word.text && other.place.length === word.place.length && word.place.every((v, i) => Math.abs(v - other.place[i]) <= 0.00051))) say(`the word ${word.text} moved`); });
  }
  const [one, two] = [RAW[0].svg, RAW[0].svg.replace(/>hours since noon</, ">hours since midnight<").replace(/ L (\d+)\./, " L 1$1.")].map((svg) => press.slim(svg)), ops = press.patch(one, two);
  if (press.patched(one, ops) !== two) wrong.push("a picture along a slider does not come back from its difference");
  if (JSON.stringify(ops).length > 0.7 * two.length) wrong.push("a difference is as long as the picture");
  if (press.patched(one, press.patch(one, one)) !== one || press.patch(one, one).length !== 1) wrong.push("no difference is not empty");
  return wrong;
}
const shapeOf = (press) => { const all = RAW.map((figure) => press.slim(figure.svg)); return createHash("sha256").update(JSON.stringify([all, press.patch(all[0], all[1])])).digest("hex").slice(0, 16); };
same([P.LOOK, shapeOf(P)], [1, "5eda5a026e7c7a65"], "the press writes figures in another shape than the stored ones: raise LOOK in scripts/lab/first-file.mjs, make every first result again and pin the new shape here");
clean(short(P), "a short figure draws every line, dot and word of the raw one within a twentieth of a pixel, in the same paint and frame");
{
  const bad = '<svg viewBox="0 0 10 10" xmlns="x"><foreignObject><p>x</p></foreignObject></svg>';
  checks++; assert.throws(() => P.slim(bad), /foreignObject/, "what the press does not know stops it");
  checks++; assert.throws(() => P.slim('<svg viewBox="0 0 10 10"><path d="M 0 0 A 1 1 0 0 0 2 2" style="stroke: #ffffff"/></svg>'), /uses A/, "and so does an arc");
}

const all = COURSES.flatMap((course) => stagesOf(course).map((stage) => ({ course, stage, entry: course.first?.stages[stage.id] || null })));
const asked = all.filter(({ stage }) => ["code", "interactive"].includes(stage.type));
clean(COURSES.flatMap((course) => P.faults(course, { look: sources.look }).map((fault) => `${course.id}: ${fault.text}`)), "every lesson whose Python a reader runs has a first result of its code as it stands: node scripts/lab/first.mjs <course>");
clean(all.filter(({ stage, entry }) => entry && !["code", "interactive"].includes(stage.type)).map(({ stage }) => stage.id), "a challenge, a case and a question have none, because it would give the answer away");
clean(COURSES.flatMap((course) => { const own = new Set(stagesOf(course).map((stage) => stage.id)); return Object.keys(course.first?.stages || {}).filter((id) => !own.has(id)); }), "no first result belongs to a lesson that is gone");
clean(COURSES.flatMap((course) => { const at = path.join(ROOT, P.FOLDER(course.id)), own = new Set(Object.values(course.first?.stages || {}).flatMap((entry) => P.heldFiles(entry).map(([name]) => name))); return existsSync(at) ? readdirSync(at).filter((name) => !own.has(name) && !/^[a-f0-9]{12}\.txt$/.test(name)) : []; }), "no picture is left over");

const read = (course, name) => readFileSync(path.join(ROOT, P.FOLDER(course.id), name), "utf8");
function measured(press, list) {
  const wrong = [], loads = [];
  for (const { course, stage, entry } of list) {
    const say = (what) => wrong.push(`${stage.id}: ${what}`);
    if (!entry.file) { if (!entry.out) say("it has neither words nor a figure"); loads.push(weight(entry.out)); continue; }
    if (String(entry.sheets.map(([width]) => width)) !== String(press.SHEETS[stage.type].map(([width]) => width))) say("it does not have the sheets of its kind");
    const each = entry.sheets.map(([width, height], k) => {
      const svg = read(course, press.picture(entry, k)), pics = entry.frames ? JSON.parse(read(course, press.pictures(entry, k))) : null, box = `viewBox="0 0 ${width} ${height}"`;
      if (!svg.includes(box)) say(`the picture at ${width} does not have the size the page keeps for it`);
      if (/(?:x|y|d|transform|width|height)="[^"]*(?:NaN|undefined|Infinity)/.test(svg)) say(`the picture at ${width} places something nowhere`);
      if (!/<path|<use|<image/.test(svg)) say(`the picture at ${width} is empty`);
      if (/<script|<foreignObject|\son\w+=|https?:(?!\/\/www\.w3\.org\/)/i.test(svg)) say("the picture holds what a picture should not");
      if (height > press.SHEETS[stage.type][k][1] && !/subplots\(|add_subplot|\.subplot\(/.test((stage.code || stage.template).v)) say(`the picture at ${width} is ${height} high`);
      if (pics) {
        const { at, out, said } = pics;
        if (at.length !== entry.frames || out.length !== at.length || said.length !== at.length || pics.pics.length !== at.length) say("its pictures along the sliders are not whole");
        at.forEach(([j, v], n) => {
          const p = stage.params[j], place = (v - p.min) / p.step;
          if (!p || Math.abs(place - Math.round(place)) > 1e-6 || v < p.min || v > p.max || v === p.value) say(`a picture stands at ${p?.name} = ${v}, which is no place of the slider`);
          const own = press.patched(svg, pics.pics[n]);
          if (!own.includes(box) || !own.endsWith("</svg>") || (own.match(/<g[\s>]/g) || []).length !== (own.match(/<\/g>/g) || []).length) say(`the picture at ${p.name} = ${v} is torn or has another size`);
        });
        stage.params.forEach((p, j) => { const mine = at.filter(([on]) => on === j).map(([, v]) => v), ends = [p.min, p.min + Math.round((p.max - p.min) / p.step) * p.step].filter((v) => Math.abs(v - p.value) > 1e-9); if (ends.some((end) => !mine.some((v) => Math.abs(v - end) < 1e-6))) say(`no picture stands at the ends of ${p.name}`); });
      }
      return weight(svg) + (pics ? weight(read(course, press.pictures(entry, k))) : 0);
    });
    if (Math.max(...each) > press.MOST) say(`it weighs ${Math.max(...each)} bytes on the wire and ${press.MOST} is the most`);
    if (JSON.stringify(each) !== JSON.stringify(entry.gz)) say("its weights are not the ones it names");
    loads.push(Math.max(...each) + weight(entry.out || ""));
  }
  const mean = loads.reduce((a, b) => a + b, 0) / loads.length;
  if (mean > 25 * 1024) wrong.push(`a first result weighs ${Math.round(mean)} bytes on average and 25 KB is the most`);
  return { wrong, mean, most: Math.max(...loads) };
}
const { wrong: heavy, mean, most } = measured(P, asked.filter(({ entry }) => entry));
clean(heavy, "every picture has the size the page keeps for it, stands on a step of its slider, and is light");

const today = P.build(sources);
{
  const wrong = [];
  for (const course of COURSES) for (const module of course.modules) {
    const payload = JSON.parse(today.files.get(`assets/data/courses/${course.id}/${module.id}.json`)).module;
    module.stages.forEach((stage, i) => {
      const first = payload.stages[i].first, entry = course.first?.stages[stage.id];
      if (!P.wants(stage)) { if (first) wrong.push(`${stage.id}: a first result nobody asked for`); return; }
      if (!first || !entry) { wrong.push(`${stage.id}: the page gets none`); return; }
      const said = first.text ? today.files.get(`${P.FOLDER(course.id)}/${first.text}.txt`) : first.out || "";
      if (said !== entry.out) wrong.push(`${stage.id}: the page gets other words`);
      if ((first.file || "") !== (entry.file || "") || (first.frames || 0) !== (entry.frames || 0)) wrong.push(`${stage.id}: the page gets another picture`);
      if (first.sheets && JSON.stringify(first.sheets) !== JSON.stringify(entry.sheets.map(([width, height], k) => [width, height, P.SHEETS[stage.type][k][1]]))) wrong.push(`${stage.id}: the page gets another size`);
    });
  }
  clean(wrong, "the page gets the words, the caption, the sizes and the name of the picture with the lesson");
}

function dated(press) {
  const wrong = [], course = COURSES.find((one) => one.id === "ols"), code = stagesOf(course).find((stage) => stage.type === "code"), dial = stagesOf(course).find((stage) => stage.type === "interactive");
  const other = (what, stage, want) => { if ((press.firstHash(stage) !== press.firstHash(stage.type === "code" ? code : dial)) !== want) wrong.push(`${what} ${want ? "goes unseen" : "makes a first result old"}`); };
  other("one letter of the code", { ...code, code: { ...code.code, v: code.code.v.replace("=", " =") } }, true);
  other("a dial's reach", { ...dial, params: dial.params.map((p, i) => (i ? p : { ...p, max: p.max + p.step })) }, true);
  other("a dial's start", { ...dial, params: dial.params.map((p, i) => (i ? p : { ...p, value: p.value + p.step })) }, true);
  other("a dial's step", { ...dial, params: dial.params.map((p, i) => (i ? p : { ...p, step: p.step / 2 })) }, true);
  other("the word that warms a figure", { ...code, note: [{ t: "p", c: [{ t: "text", v: "the orange dot" }] }] }, true);
  other("another title", { ...code, title: "Another", titleInline: [{ t: "text", v: "Another" }] }, false);
  other("another label", { ...dial, params: dial.params.map((p) => ({ ...p, label: "Another" })) }, false);
  const looks = [press.lookOf(), press.lookOf({ numpy: "a", pandas: "b", matplotlib: "c" }), press.lookOf({ numpy: "a", pandas: "b", matplotlib: "d" })];
  if (new Set(looks).size !== 3) wrong.push("another look of the page's figures goes unseen");
  const old = { ...course, first: { ...course.first, stages: { ...course.first.stages, [dial.id]: { ...course.first.stages[dial.id], h: "0".repeat(20) } } } };
  const told = press.faults(old, { look: sources.look });
  if (told.length !== 1 || told[0].id !== dial.id || !/changed since/.test(told[0].text) || told[0].line !== dial.n) wrong.push("a first result of older code is not named with its lesson and its line");
  if (press.faults({ ...course, first: { ...course.first, look: "x" } }, { look: sources.look }).length !== stagesOf(course).filter((stage) => press.wants(stage)).length) wrong.push("first results in an older look pass");
  if (press.faults({ ...course, first: null }, { look: sources.look }).length !== stagesOf(course).filter((stage) => press.wants(stage)).length) wrong.push("a course without first results passes");
  const drawnId = Object.keys(course.first.stages).find((id) => course.first.stages[id].file), read = (file) => (file.includes(course.first.stages[drawnId].file) ? null : readFileSync(path.join(ROOT, file), "utf8"));
  if (!press.faults(course, { look: sources.look, read }).some((fault) => fault.id === drawnId && /missing/.test(fault.text))) wrong.push("a picture that is gone goes unseen");
  if (!press.faults(course, { look: sources.look, read: (file) => `${readFileSync(path.join(ROOT, file), "utf8")} ` }).some((fault) => /by hand/.test(fault.text))) wrong.push("a picture changed by hand goes unseen");
  const text = press.build({ ...sources, courses: sources.courses.map((one) => (one.id === "ols" ? old : one)) }).files, shown = [...text].filter(([file]) => file.startsWith("assets/data/courses/ols/")).flatMap(([, body]) => { const got = JSON.parse(body); return got.module ? got.module.stages : []; });
  if (shown.find((stage) => stage.id === dial.id).first) wrong.push("the page shows a first result of older code");
  if (!shown.some((stage) => stage.first)) wrong.push("one old first result takes the others with it");
  const lines = press.writeFirst(course.first).split("\n"), torn = (one, other) => press.readFirst([lines[0], "<<<<<<< ours", one, "=======", other, ">>>>>>> theirs", ...lines.slice(2)].join("\n"), stagesOf(course)), older = lines[1].replace(/"h":"\w+"/, '"h":"0"');
  for (const got of [torn(lines[1], older), torn(older, lines[1])]) {
    if (JSON.stringify([got.look, got.by, got.stages]) !== JSON.stringify([course.first.look, course.first.by, course.first.stages])) wrong.push("a file torn by a merge does not heal to the results of the code that stands");
    if (press.faults({ ...course, first: got }, { look: sources.look }).map((fault) => fault.id).join() !== "") wrong.push("a file torn by a merge passes, or its good rows do not");
    if (!press.faults({ ...course, first: got }, { look: sources.look }).length) wrong.push("a file torn by a merge passes");
  }
  return wrong;
}
clean(dated(P), "a first result is as old as its code, its sliders and the page's look, and nothing older is shown");

function placed(press) {
  const wrong = [], dial = (min, max, step, value) => ({ name: "a", min, max, step, value });
  const want = [[[0, 100, 1, 30], 9, [0, 13, 25, 38, 50, 63, 75, 88, 100]], [[0, 100, 1, 30], 3, [0, 50, 100]], [[0, 100, 1, 50], 3, [0, 100]], [[1, 4, 1, 2], 9, [1, 3, 4]], [[0, 1, 0.1, 0.5], 5, [0, 0.3, 0.8, 1]], [[-2, 2, 0.5, 0], 9, [-2, -1.5, -1, -0.5, 0.5, 1, 1.5, 2]]];
  for (const [p, n, stops] of want) if (JSON.stringify(press.stopsOf(dial(...p), n)) !== JSON.stringify(stops)) wrong.push(`${p} in ${n}: ${press.stopsOf(dial(...p), n)}`);
  for (const p of [[0, 100, 1, 30], [0, 1, 0.02, 0.6], [100, 2000, 100, 500], [2, 64, 1, 8]]) { const nine = press.stopsOf(dial(...p), 9), five = press.stopsOf(dial(...p), 5), three = press.stopsOf(dial(...p), 3); if (!five.every((v) => nine.includes(v)) || !three.every((v) => five.includes(v))) wrong.push(`fewer pictures along ${p} are not some of the many`); }
  return wrong;
}
clean(placed(P), "pictures stand on steps of the slider, at both ends, never where the first one stands, and fewer are some of the many");

async function maker(press) {
  const wrong = [], ols = COURSES.find((one) => one.id === "ols"), code = stagesOf(ols).find((stage) => stage.type === "code"), dial = { ...stagesOf(ols).find((stage) => stage.type === "interactive"), id: "made-up-dial", params: [{ name: "a", label: "A", min: 0, max: 4, step: 1, value: 2 }], template: { v: "a = {{a}}", n: 3 } };
  const figure = (k, change = (svg) => svg) => JSON.stringify({ ...RAW.find((one) => one.name.startsWith("lines")), w: (press.SHEETS.interactive[k] || [360])[0], h: 236, svg: change(RAW.find((one) => one.name.startsWith("lines")).svg) });
  const python = (answer) => ({ run: async (space, text, more) => answer(text, more), drop: async () => {} });
  const good = (text, more) => ({ ok: true, out: `a is ${text}`, slip: "", figs: more.sheets.map((_, k) => [figure(k, (svg) => svg.replace("hours since noon", text))]) });
  const tries = async (stage, answer) => { try { return await press.makeStage(python(answer), stage, { look: "x" }); } catch (error) { return error.message; } };
  const done = await tries(dial, good);
  if (typeof done === "string") return [done];
  if (done.entry.frames !== 4 || done.files.size !== 2 * press.SHEETS.interactive.length) wrong.push(`five places of a slider gave ${done.entry.frames} pictures and ${done.files.size} files`);
  if (!done.entry.sheets.every((row) => row.length === 4 && [...done.files.values()].some((text) => press.seal(text) === row[2]) && [...done.files.values()].some((text) => press.seal(text) === row[3]))) wrong.push("the files are not sealed");
  const other = JSON.parse(done.files.get(`${done.entry.file}-360.json`));
  if (!press.patched(done.files.get(`${done.entry.file}-360.svg`), other.pics[0]).includes("a = 0")) wrong.push("the picture at the left end is not the one Python drew there");
  if (other.out[3] !== "a is a = 4") wrong.push("a picture does not carry its own numbers");
  const loose = await tries(code, (text, more) => ({ ...good(text, more), out: `mean 0.${more.seed}` }));
  if (!/no seed/.test(loose) || !/mean 0\.1/.test(loose)) wrong.push(`numbers that change with every run pass: ${JSON.stringify(loose).slice(0, 80)}`);
  const wild = await tries(code, (text, more) => ({ ...good(text, more), figs: more.sheets.map((_, k) => [figure(k, (svg) => svg.replace("hours", `hours ${more.seed}`))]) }));
  if (!/another figure/.test(wild)) wrong.push("a figure that changes with every run passes");
  const clock = await tries(code, (text, more) => ({ ...good(text, more), out: `Date:                Tue, 22 Dec 2026   Prob: 0.1\nTime:                        15:13:${10 + (more.seed % 40)}   AIC: 3` }));
  if (typeof clock === "string") wrong.push(`the clock in a summary is called a seed: ${clock}`);
  if (!/stops at \{"a":0\}.*division/.test(await tries(dial, (text, more) => (text === "a = 0" ? { ok: false, error: "ZeroDivisionError: division by zero", figs: [] } : good(text, more))))) wrong.push("a slider that stops the code is not named with its place");
  if (!/its own look/.test(await tries(code, (text, more) => ({ ...good(text, more), slip: "ValueError: x" })))) wrong.push("a figure that would be pixels passes");
  const thick = await tries({ ...dial, params: [0, 1, 2].map((i) => ({ name: `a${i}`, label: "A", min: 0, max: 100, step: 1, value: 50 })), template: { v: "{{a0}} {{a1}} {{a2}}", n: 3 } }, (text, more) => ({ ...good(text, more), out: Array.from({ length: 900 }, (_, i) => Math.sin(i * 7.1 + text.length * 3 + Number(text.split(" ")[0]) + 5 * Number(text.split(" ")[2])).toFixed(9)).join(" ") }));
  if (typeof thick === "string" || Math.max(...thick.entry.gz) > press.MOST || (thick.entry.frames || 0) >= 24) wrong.push(`heavy pictures are not thinned: ${typeof thick === "string" ? thick : `${thick.entry.frames} of 24, ${Math.max(...thick.entry.gz)} bytes`}`);
  return wrong;
}
clean(await maker(P), "the maker keeps what two runs agree on, names a forgotten seed, and thins what is heavy");

function refusing(root = ROOT) {
  const at = scratch("first"), wrong = [];
  for (const name of ["scripts", "courses"]) cpSync(path.join(root, name), path.join(at, name), { recursive: true, filter: (file) => !/node_modules|typeset/.test(file) });
  mkdirSync(path.join(at, "assets"));
  for (const name of readdirSync(path.join(ROOT, "assets"))) if (name !== "data") symlinkSync(path.join(ROOT, "assets", name), path.join(at, "assets", name));
  cpSync(path.join(ROOT, "assets/data"), path.join(at, "assets/data"), { recursive: true });
  for (const name of ["shared", "lab", "articles", "sitemap.xml", "404.html", "index.html"]) cpSync(path.join(ROOT, name), path.join(at, name), { recursive: true });
  const run = (...flags) => { const got = spawnSync(process.execPath, [path.join(at, "scripts/generate-course-payloads.mjs"), ...flags], { encoding: "utf8" }); return { code: got.status, said: got.stdout + got.stderr }; };
  const fresh = run("--check");
  if (fresh.code !== 0) wrong.push(`the lessons as they stand do not build: ${fresh.said.slice(0, 300)}`);
  const file = path.join(at, "courses/ols/01-ols-line.md"), text = readFileSync(file, "utf8"), stage = stagesOf(COURSES.find((one) => one.id === "ols")).find((one) => one.type === "interactive"), line = stage.template.v.split("\n").find((row) => /=/.test(row));
  writeFileSync(file, text.replace(line, `${line}  # changed`));
  const old = run("--check"), bare = run(), owed = run("--owed");
  if (old.code !== 1 || !old.said.includes(`${stage.id} changed since its first result was made`) || !old.said.includes("node scripts/lab/first.mjs ols")) wrong.push(`a changed lesson builds with its old first result: ${old.code} ${old.said.slice(0, 200)}`);
  if (bare.code !== 1 || !/Nothing was written/.test(bare.said)) wrong.push("without --check a changed lesson is written");
  const shown = JSON.parse(readFileSync(path.join(at, "assets/data/courses/ols/ols-line.json"), "utf8")).module.stages.find((one) => one.id === stage.id);
  if (owed.code !== 0 || shown.first || !shown.template.includes("# changed")) wrong.push("--owed does not leave the old first result out");
  writeFileSync(path.join(at, "assets/data/courses/ols/first/000000000000-360.svg"), "<svg/>");
  if (!run("--check", "--owed").said.includes("000000000000-360.svg is not what courses/ generates") && !run("--check", "--owed").code) wrong.push("a picture nobody owns is left standing");
  return wrong;
}
clean(refusing(), "a lesson whose code changed stops the build, which says which one and how to mend it");

function crowded(press) {
  const wrong = [], codeIn = (row) => { const course = COURSES.find((one) => one.id === row.course); return course.modules.find((module) => module.id === row.module).stages.find((stage) => stage.type === "code" && course.first?.stages[stage.id]); };
  const full = today.report.modules.filter(codeIn).reduce((a, b) => (b.gz > a.gz ? b : a)), code = codeIn(full), rows = Array.from({ length: 160 }, (_, i) => `row ${i}: ${Math.sin(i * 7.3).toFixed(9)} ${Math.cos(i * 3.1).toFixed(9)}`), long = rows.join("\n");
  const courses = COURSES.map((one) => (one.id === full.course ? { ...one, first: { ...one.first, stages: { ...one.first.stages, [code.id]: { ...one.first.stages[code.id], out: long } } } } : one));
  const got = press.build({ ...sources, courses, cap: full.gz + 100 });
  const stages = [...got.files].filter(([file]) => file.startsWith(`assets/data/courses/${full.course}/`) && today.files.has(file) && /"stages":\[\{/.test(today.files.get(file)) && JSON.parse(today.files.get(file)).module).flatMap(([, text]) => JSON.parse(text).module.stages), { first } = stages.find((stage) => stage.id === code.id);
  if (!first.text || first.out || first.rows !== rows.length) wrong.push(`the words of a first result do not step aside when a module is full: ${JSON.stringify(first).slice(0, 80)}`);
  if (got.files.get(`${press.FOLDER(full.course)}/${first.text}.txt`) !== long) wrong.push("words that step aside are lost");
  if (stages.filter((stage) => stage.first?.text).length !== 1) wrong.push("more words step aside than have to");
  return wrong;
}
clean(crowded(P), "words that would make a module too heavy stand beside the figure, and the page keeps their lines");
globalThis.HTMLRewriter = Rewriter;
async function outline(change = (text) => text) {
  const wrong = [], extra = [], root = scratch("worker"), at = (name) => path.join(ROOT, name);
  for (const name of ["server", "shared"]) cpSync(at(name), path.join(root, name), { recursive: true });
  writeFileSync(path.join(root, "package.json"), '{"type":"module"}');
  writeFileSync(path.join(root, "worker.js"), change(readFileSync(at("worker.js"), "utf8")));
  const worker = (await import(pathToFileURL(path.join(root, "worker.js")).href)).default, page = readFileSync(at("lab/course.html"), "utf8");
  const env = { ASSETS: { fetch: async () => new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } }) } };
  for (const course of COURSES) {
    const answer = await worker.fetch(new Request(`https://anilkaya.org/lab/${course.card.slug}/`), env, { waitUntil() {} }), text = await answer.text(), say = (what) => wrong.push(`${course.id}: ${what}`);
    const drawn = course.modules.filter((module) => module.stages.some((stage) => course.first?.stages[stage.id]?.file)), held = [...text.matchAll(/<noscript><img src="\/([^"]+)" width="(\d+)" height="(\d+)" alt="([^"]+)"><p aria-hidden="true">([^<]+)<\/p><\/noscript>/g)], bare = text.replace(/<noscript><img[\s\S]*?<\/noscript>/g, "");
    if (answer.status !== 200) say(`its page answers ${answer.status}`);
    if (held.length !== drawn.length) say(`${held.length} figures stand in its page for ${drawn.length} modules that draw`);
    for (const [, src, w, h, alt, says] of held) {
      const svg = existsSync(at(src)) ? readFileSync(at(src), "utf8") : "", box = /viewBox="0 0 (\S+) ([^"\s]+)"/.exec(svg);
      if (!box || Number(box[1]) !== Number(w) || Math.abs(Number(box[2]) - Number(h)) > 0.51) say(`${src} is not the picture its page names`);
      if (alt !== says || says.length < 16 || !/\.$/.test(says)) say(`${src} says "${says}"`);
    }
    if (/\/first\//.test(bare)) say("a figure is loaded by readers whose browser runs scripts");
    extra.push(weight(text) - weight(bare));
  }
  return { wrong, extra: Math.max(...extra) };
}
const crawled = await outline();
clean(crawled.wrong, "without scripts a course's page shows one figure of every module that draws, with a sentence of what it shows");
checks++; assert.ok(crawled.extra < 3072, `the figures add ${crawled.extra} bytes to a course's page`);
same(P.SHEETS, { code: [[360, 520], [500, 520], [760, 520]], interactive: [[360, 520], [800, 420], [820, 320], [1200, 540], [1240, 720]] }, "the page and the maker agree on the sheets");

const PLANTED = [
  ["a line is drawn a pixel aside", "figure.mjs", [["Math.round(v * step), say", "Math.round(v * step + 0.9 * step), say"]], short],
  ["the frame of a line is lost", "figure.mjs", [["if (!rect || (Array.isArray(rect) && whole(rect))) return \"\";", "return \"\";"]], short],
  ["a glow loses its strength", "figure.mjs", [['if (base[name] === v) continue;', 'if (base[name] === v || name === "opacity") continue;']], short],
  ["a cloud loses its last point", "figure.mjs", [["const spots = run.map(", "const spots = run.slice(0, -1).map("]], short],
  ["labels lose their sign for less than", "figure.mjs", [["const safe = (text) => text.replace(/[&<>]/g,", "const safe = (text) => text.replace(/[&]/g,"]], (q) => { try { return short(q); } catch (error) { return [error.message]; } }],
  ["a label falls on another quarter of a pixel", "figure.mjs", [["put, line, places = 3)", "put, line, places = 2)"]], short],
  ["a tilted label stands straight", "figure.mjs", [["${angle ? `rotate(${short(angle, 2)})` : \"\"}`;\n}", "`;\n}"]], short],
  ["a fraction loses its bar", "figure.mjs", [["const rule = (node, group, line, places = 3) => line(", "const rule = (node, group, line, places = 3) => void ("]], short],
  ["a raised sign falls onto its line", "figure.mjs", [['y="${list(kid.at.y)}"', 'y="${list(kid.at.y.split(" ")[0])}"']], short],
  ["a difference copies one line too many", "figure.mjs", [["lines.slice(op[0], op[1])", "lines.slice(op[0], op[1] + 1)"]], short],
  ["the code may change unseen", "first-file.mjs", [["(stage.code || stage.template).v, ", ""]], dated],
  ["a dial's reach may change unseen", "first-file.mjs", [["=> [name, min, max, step, value]), warm", "=> [name, step, value]), warm"]], dated],
  ["the page's look may change unseen", "first-file.mjs", [["[LOOK, numpy, pandas, matplotlib, SHEETS, STOPS]", "[LOOK, numpy, pandas, SHEETS, STOPS]"]], dated],
  ["old first results pass", "first-file.mjs", [["if (entry.h !== firstHash(stage)) { say(", "if (false) { say("]], dated],
  ["a missing picture passes", "first-file.mjs", [["if (text === null) say(", "if (false) say("]], (q) => { try { return dated(q); } catch (error) { return [error.message]; } }],
  ["a torn file keeps the older row", "first-file.mjs", [["(!got.stages[id] || value.h === own.get(id))", "!got.stages[id]"]], dated],
  ["a torn file passes", "first-file.mjs", [["  if (first?.torn) out.push(", "  if (false) out.push("]], dated],
  ["an old picture is shown", "first-file.mjs", [["if (!entry || entry.h !== firstHash(stage)) return null;", "if (!entry) return null;"]], dated],
  ["a challenge gets one too", "first-file.mjs", [['(stage.type === "code" && stage.code)', '(stage.type === "code" && stage.code) || !!stage.starter']], (q) => all.filter(({ stage }) => q.wants(stage) && !["code", "interactive"].includes(stage.type)).map(({ stage }) => stage.id)],
  ["pictures stand between two steps", "first.mjs", [["Math.round((k * n) / (most - 1))", "(k * n) / (most - 1)"]], placed],
  ["the right end has no picture", "first.mjs", [["Math.round((k * n) / (most - 1))", "Math.round((k * n) / most)"]], placed],
  ["a forgotten seed passes", "first.mjs", [["if (timeless(rest.out) !== timeless(again.out)) throw", "if (false) throw"]], maker],
  ["a wild figure passes", "first.mjs", [["if (rest.figs[0]?.svg !== again.figs[0]?.svg) throw", "if (false) throw"]], maker],
  ["both runs have the same seed", "first.mjs", [["once(start, 20211, sheets.slice(0, 1))", "once(start, 1, sheets.slice(0, 1))"]], maker],
  ["a slider's numbers are the first ones", "first.mjs", [["frames.push({ j, v, out: r.out,", "frames.push({ j, v, out: rest.out,"]], maker],
  ["nothing is thinned", "first.mjs", [["while (kept.length && weigh(kept) > AIM)", "while (false)"], ["if (weigh(kept) > MOST) {", "if (false) {"]], maker],
  ["a full module fails instead of making room", "build.mjs", [["of weight > cap ? module.stages", "of false ? module.stages"]], (q) => { try { return crowded(q); } catch (error) { return [error.message]; } }],
];
for (const [what, file, edits, battery] of PLANTED) {
  const found = await battery(await planted(file, edits));
  checks++;
  assert.ok(found.length > 0, `the planted build "${what}" passes everything`);
}
{
  const root = scratch("lenient");
  cpSync(path.join(ROOT, "scripts"), path.join(root, "scripts"), { recursive: true, filter: (file) => !/node_modules|typeset/.test(file) });
  cpSync(path.join(ROOT, "courses"), path.join(root, "courses"), { recursive: true });
  const file = path.join(root, "scripts/generate-course-payloads.mjs"), text = readFileSync(file, "utf8"), next = text.replace("if (check || !later)", "if (false)");
  assert.notEqual(next, text, "the planted generator applies");
  writeFileSync(file, next);
  checks++; assert.ok(refusing(root).length, 'the planted build "the generator lets old first results through" passes everything');
}
{
  const { wrong } = await outline((text) => { const next = text.replace("outlineFigure(module.figure)", '""'); assert.notEqual(next, text, "the planted Worker applies"); return next; });
  checks++; assert.ok(wrong.length, 'the planted build "the page without scripts has no figure" passes everything');
}
console.log(`✓ lab-first: ${checks} checks, ${PLANTED.length + 2} planted wrong builds caught, ${asked.length} lessons with a first result, ${asked.filter(({ entry }) => entry.file).length} with a figure, ${asked.reduce((n, { entry }) => n + (entry.frames || 0), 0)} pictures along sliders; ${(mean / 1024).toFixed(1)} KB on average and ${(most / 1024).toFixed(1)} at most, ${crawled.extra} bytes more in a crawled page, in ${Math.round(performance.now() - from)} ms`);
