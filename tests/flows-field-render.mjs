import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildField, readField } from "../shared/flows-field-layout.js";
import * as RT from "../shared/flows-rt.js";
import { launch } from "./lib/browser.mjs";
import { DAY, afterBell, fieldRoutes, fieldWorld, landed, openField } from "./lib/field-world.mjs";
import { advance, flick, installClock, restoreClock } from "./lib/virtual-clock.mjs";
import { applyTransforms } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), need = createRequire(import.meta.url), sharp = need("sharp");
const AXE = fs.readFileSync(need.resolve("axe-core/axe.min.js"), "utf8");
const PART = ((process.argv.find((a) => a.startsWith("--part=")) || "--part=1/1").slice(7)).split("/").map(Number), mine = (k) => PART[1] === 1 || PART[0] === k;
const WORLD = fieldWorld(), P = buildField(WORLD), LEAF = readField(P), { universe: U, strips: ST, series: SE, alerts: AL } = WORLD, MINUS = "\u2212";
const AT = new Map(P.t.map((t, i) => [t, i])), UNI = new Map(U.t.map((t, i) => [t, i])), LIVE = new Set(WORLD.roster), LENSES = ["move", "flow", "vol", "premium", "dealers", "reports"];
const LINE = { move: 1, flow: 0.1, vol: 50, premium: 20, dealers: 0.03, reports: 21 };
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const near = (a, b, e = 1e-6) => (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));
const whole = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ","), tick = (m) => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(Math.floor(m) % 60).padStart(2, "0");
const minuteOf = (iso) => (Date.parse(iso) - Date.parse(DAY + "T00:00:00Z")) / 60000 + 180, money = (v) => (v >= 999.95e6 ? "$" + (v / 1e9).toFixed(1) + "B" : "$" + (Math.floor(v / 1e5 + 0.5) / 10).toFixed(1) + "M");
const median = (v) => { const s = v.slice().sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : NaN; };

const cell = (key, t) => { const v = U.cols[key][UNI.get(t)]; return v === null || v === undefined ? NaN : v / U.units[key][1]; };
const strip = (t, k) => { const v = ST.rows[t] ? ST.rows[t][ST.fields.indexOf(k)] : null; return v === null || v === undefined ? NaN : v; };
const days = (chg, t) => (cell("sig", t) > 0 ? Math.log(1 + chg) / cell("sig", t) : NaN), lastRead = (m) => SE.t.reduce((a, t, k) => (Math.floor(minuteOf(t)) <= m ? k : a), -1);
function truth(lens, t, minute = null) {
  const on = LIVE.has(t);
  if (lens === "vol") return cell("ivp", t);
  if (lens === "premium") return cell("vrp", t) * 100;
  if (lens === "dealers") return cell("gexAdv", t);
  if (lens === "reports") return cell("ed", t) - 1 >= 0 ? cell("ed", t) - 1 : NaN;
  if (!on) return NaN;
  if (minute === null) return lens === "move" ? days(strip(t, "chg"), t) : strip(t, "net") / (strip(t, "cp") + strip(t, "pp"));
  const k = lastRead(minute), px = SE.base[t] + SE.cols.px[t][k] * 0.01;
  return lens === "move" ? days(px / (strip(t, "px") / (1 + strip(t, "chg"))) - 1, t) : Math.max(-1, Math.min(1, SE.cols.net[t][k] * 1000 / (strip(t, "cp") + strip(t, "pp"))));
}
const isLit = (lens, v) => !Number.isNaN(v) && (lens === "reports" ? v <= 21 : lens === "vol" ? v >= 50 : Math.abs(v) >= LINE[lens]);
const FLAGS = AL.rows.map((r) => ({ t: r.t, m: minuteOf(r.spanStart), p: r.prem })).sort((a, b) => b.p - a.p);
const lights = (page) => page.evaluate((names) => names.map((t) => window.FlowsUI.field.light(t)), P.t), state = (page) => page.evaluate(() => window.FlowsUI.field.state());
const settle = async (page, ms = 7000) => { const end = Date.now() + ms; let was = -1, calm = 0; while (Date.now() < end && calm < 3) { const s = await state(page); calm = s.moving === 0 && s.paints === was ? calm + 1 : 0; was = s.paints; await page.waitForTimeout(50); } };
const goHash = async (page, text) => { await page.evaluate((h) => { location.hash = h; }, text); await page.waitForTimeout(60); await settle(page); };
const lens = async (page, id) => { await page.click("#fldL-" + id); await settle(page); };
const text = (page, id) => page.evaluate((x) => { const el = document.getElementById(x); return el ? el.textContent.replace(/\s+/g, " ").trim() : null; }, id);
const keyRows = (page) => page.evaluate(() => [...document.querySelectorAll("#fldKey .fld-key-k li")].filter((l) => !l.hidden).map((l) => [l.children[1].textContent, Number(l.querySelector("b").textContent.replace(/,/g, ""))]));
const rectsOf = (page) => page.evaluate(() => ["fldMap", "fldPlane", "fldTime"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 2) / 2).join(); }).join(" | "));

async function shotOf(page) {
  const box = await page.locator("#fldPlane").boundingBox(), { data, info } = await sharp(await page.screenshot({ clip: box })).raw().toBuffer({ resolveWithObject: true }), k = info.width / box.width;
  return (x, y, r) => { let n = 0, s = [0, 0, 0]; for (let dy = -r; dy <= r; dy += 0.5) for (let dx = -r; dx <= r; dx += 0.5) { if (dx * dx + dy * dy > r * r) continue; const px = Math.round((x + dx) * k), py = Math.round((y + dy) * k); if (px < 0 || py < 0 || px >= info.width || py >= info.height) continue; const q = (py * info.width + px) * info.channels; for (let c = 0; c < 3; c++) s[c] += data[q + c]; n++; } return n ? s.map((v) => v / n) : [0, 0, 0]; };
}
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

async function judgePixels(page, id = "move", minute = null) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, L = await lights(page), put = await page.evaluate(() => window.FlowsUI.field.labels()), at = await shotOf(page), view = await page.evaluate(() => window.FlowsUI.field.view()), warm = await page.evaluate(() => window.FlowsUI.field.embers());
  const free = (l, i) => l.r >= 2 && l.x > 24 && l.y > 24 && l.x < view.W - 24 && l.y < view.H - 24 && !put.some((o) => l.x + l.r > o.x - 2 && l.x - l.r < o.x + o.w + 2 && l.y + l.r > o.y - 2 && l.y - l.r < o.y + o.h + 2) && !warm.some((e) => Math.hypot(e.x - l.x, e.y - l.y) < e.r + l.r) && !L.some((q, j) => j !== i && Math.hypot(q.x - l.x, q.y - l.y) < q.r + l.r + 1 + (q.glow > 0 ? q.r * 2 : 0));
  const want = P.t.map((t) => truth(id, t, minute)), pick = (test, most = 26) => L.map((l, i) => ({ ...l, i, v: want[i] })).filter((l) => test(l) && free(l, l.i)).sort((a, b) => b.r - a.r).slice(0, most).map((l) => ({ ...l, c: at(l.x, l.y, Math.max(1, l.r * 0.7)) }));
  const lit = pick((l) => isLit(id, l.v)), quiet = pick((l) => !Number.isNaN(l.v) && !isLit(id, l.v)), held = pick((l) => Number.isNaN(l.v)), med = (own) => median(own.map((l) => lum(l.c)));
  say(Math.min(lit.length, quiet.length) >= (view.W < 500 ? 3 : 5) && med(lit) > med(quiet) * 1.5, "pixels in " + id + ": a light past the line is far brighter than one inside it: " + [lit.length, med(lit).toFixed(0), quiet.length, med(quiet).toFixed(0)]);
  if (held.length > 4) say(med(quiet) > med(held) * 1.3 && med(held) > 9, "pixels in " + id + ": a light with no figure of the session is seen, and dimmer than any that has one: " + [med(quiet).toFixed(0), held.length, med(held).toFixed(0)]);
  say([...quiet, ...held].every((l) => Math.max(...l.c) - Math.min(...l.c) < 16), "pixels in " + id + ": only a light past the line has a colour");
  const hue = { move: (c, v) => (v > 0 ? c[1] > c[0] + 12 : c[0] > c[1] + 12), flow: (c, v) => (v > 0 ? c[1] > c[0] + 12 : c[0] > c[1] + 12), vol: (c) => c[2] > c[0] + 6, reports: (c) => c[0] > c[2] + 12, premium: (c, v) => (v > 0 ? c[2] > c[0] + 6 : c[0] > c[2] + 12), dealers: (c, v) => (v > 0 ? c[2] > c[0] + 6 : c[0] > c[2] + 12) }[id], off = lit.filter((l) => !hue(l.c, l.v));
  say(off.length === 0, "pixels in " + id + ": a colour says the side of zero: " + off.slice(0, 3).map((l) => P.t[l.i] + " " + l.v.toFixed(2) + " " + l.c.map(Math.round)));
  if (id === "move" || id === "flow") {
    const pure = (l) => (Math.max(...l.c) - Math.min(...l.c)) / Math.max(...l.c), reach = (l) => Math.abs(l.v) / { move: 3, flow: 0.5 }[id], far = lit.filter((l) => reach(l) >= 0.8);
    if (process.env.FIELD_SAY) console.log("  far in " + id + ": " + far.map((l) => l.r.toFixed(1) + " " + pure(l).toFixed(2)).join(", ") + " | all " + lit.map((l) => l.v.toFixed(2) + " " + l.r.toFixed(1) + " " + pure(l).toFixed(2)).join(", "));
    say(far.every((l) => pure(l) >= (reach(l) >= 0.9 ? 0.25 : 0.35)), "pixels in " + id + ": the furthest lights keep the colour of their side: " + far.map((l) => P.t[l.i] + " " + l.v.toFixed(2) + " " + pure(l).toFixed(2)));
  }
  return faults;
}

async function judgePlace(page) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, L = await lights(page), v = await page.evaluate(() => window.FlowsUI.field.view()), shape = (await state(page)).shape, spot = LEAF[shape], n = P.n;
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { if (spot.x[i] < spot.x[a]) a = i; if (spot.x[i] > spot.x[b]) b = i; }
  const s = (L[b].x - L[a].x) / (spot.x[b] - spot.x[a]), ox = L[a].x - spot.x[a] * s, oy = L[a].y - spot.y[a] * s, min = Math.min(...L.map((l) => l.r));
  say(s > 0 && L.every((l, i) => Math.abs(l.x - (ox + spot.x[i] * s)) < 0.02 && Math.abs(l.y - (oy + spot.y[i] * s)) < 0.02), "place: every light is where the layout puts it, on one scale");
  say(L.every((l, i) => near(l.r, Math.max(min, LEAF.r[i] * s), 1e-3)) && min >= 1, "place: a light's size is the layout's");
  say(L.every((l) => l.x > l.r && l.y > l.r && l.x < v.W - l.r && l.y < v.H - l.r), "place: every light is inside the map");
  const seen = await page.evaluate((own) => { const box = document.getElementById("fldPlane").getBoundingClientRect(); return { under: own.filter((l) => { const el = document.elementFromPoint(box.left + l.x, box.top + l.y); return !(el && el.closest("#fldPlane")); }).length, wide: document.documentElement.scrollWidth - innerWidth, tall: document.documentElement.scrollHeight - innerHeight, box: box.width * box.height / (innerWidth * innerHeight) }; }, L.map(({ x, y }) => ({ x, y })));
  say(seen.under === 0, "place: no control stands over a light: " + seen.under);
  say(seen.wide <= 0 && seen.tall <= 0, "place: the page is one screen: " + seen.wide + " " + seen.tall);
  const span = Math.max(...L.map((l) => l.x)) - Math.min(...L.map((l) => l.x)), high = Math.max(...L.map((l) => l.y)) - Math.min(...L.map((l) => l.y));
  say(span > v.W * 0.8 || high > v.H * 0.8, "place: the field fills its map: " + [span / v.W, high / v.H].map((q) => q.toFixed(2)));
  return faults;
}

async function judgeWords(page, id, minute = null) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, want = P.t.map((t) => truth(id, t, minute)), read = want.filter((v) => !Number.isNaN(v)), up = read.filter((v) => v > 0).length, dn = read.filter((v) => v < 0).length, swift = id === "move" || id === "flow", by = minute === null ? "" : "By " + tick(Math.floor(minuteOf(SE.t[lastRead(minute)]))) + ", ";
  const first = { move: by + whole(up) + " of " + whole(read.length) + " names read are up.", flow: minute === null ? read.filter((v) => v > 0.05).length + " lean bullish, " + read.filter((v) => v < -0.05).length + " bearish, " + read.filter((v) => Math.abs(v) <= 0.05).length + " near zero." : by + up + " of " + read.length + " names are net bullish, " + dn + " net bearish.", vol: "Half the names sit at or below percentile " + Math.round(median(read)) + ".", premium: "Implied is below realised in " + whole(dn) + " of " + whole(read.length) + " names.", dealers: "Dealers are short gamma in " + whole(dn) + " of " + whole(read.length) + " names, on the feed's convention.", reports: whole(read.filter((v) => v <= 21).length) + " names report within 21 sessions." }[id];
  const said = await text(page, "fldSaid"), rows = await keyRows(page), lit = read.filter((v) => isLit(id, v)).length, stamp = await text(page, "fldStamp"), rest = P.n - read.length;
  say(said.startsWith(first), "words in " + id + ": the sentence counts the names read: " + said + " | " + first);
  say(rows[0][1] === lit && rows[1][1] === read.length - lit && (rest ? rows.length === 3 && rows[2][1] === rest && (swift ? /Dec 18/.test(rows[2][0]) : /No figure/.test(rows[2][0])) : rows.length === 2), "words in " + id + ": the key counts the lit, the quiet and the rest: " + JSON.stringify(rows) + " " + [lit, read.length - lit, rest]);
  say(swift && minute !== null ? stamp.startsWith("Replay of Dec 21, read at " + by.slice(3, 8) + " TRT") : swift ? stamp.startsWith(whole(read.length) + " names read at 23:16 TRT, Dec 21") : stamp === whole(read.length) + (id === "reports" ? " names, counted from Dec 21" : " names, close of Dec 18"), "words in " + id + ": the stamp says when it was read: " + stamp);
  const title = await text(page, "fldKeyT"), told = await text(page, "fldStatus");
  say(/so far, share of the day's/.test(title) === (id === "flow" && minute !== null), "words in " + id + ": the key says what a net so far is a share of: " + title);
  say(told.endsWith(said), "words in " + id + ": what is read aloud is what is shown: " + told + " | " + said);
  const hub = await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "hub").map((l) => l.text).join()), size = await page.evaluate(() => document.querySelector("#fldKey .fld-key-n").textContent), least = Math.max(...P.t.map((t) => cell("mcap", t)).filter((v) => !Number.isNaN(v))) * (Math.min(...LEAF.r) / Math.max(...LEAF.r)) ** 2;
  say(/Dec 21/.test(hub) === !swift, "words in " + id + ": the market's changes carry their own day where the rest is of the last close: " + hub);
  say(size.startsWith("Near lights move together. " + (id === "flow" ? "Area is the session's option premium." : "Area is market value; the smallest light is $" + Math.round(least / 1e9) + "B or less.")), "words in " + id + ": what the area is, and where it stops: " + size + " | " + (least / 1e9).toFixed(1));
  const packs = await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "group").map((l) => l.text)), lead = said.slice(first.length).trim(), some = await page.evaluate(() => innerWidth < 900);
  const stand = P.groups.map((g, k) => { const own = P.t.map((_, i) => i).filter((i) => P.g[i] === k), at = own.filter((i) => !Number.isNaN(want[i])), v = median(at.map((i) => want[i])); return { v, of: own.length, n: at.length, by: at.sort((a, b) => (cell("mcap", P.t[b]) || 0) - (cell("mcap", P.t[a]) || 0) || a - b).slice(0, 2).map((i) => P.t[i]).join(", ") }; }).filter((g) => g.n >= 3 && (g.n >= 5 || g.n * 2 >= g.of) && isLit(id, g.v)).sort((a, b) => (id === "reports" ? a.v - b.v : id === "vol" ? b.v - a.v : Math.abs(b.v) - Math.abs(a.v)) || b.n - a.n).slice(0, some ? 2 : 3);
  say(packs.length === stand.length && stand.every((g) => packs.some((q) => q.startsWith(g.by + " and peers ") && (g.n === g.of ? !/ of /.test(q) : q.includes(g.n + " of " + g.of)))), "words in " + id + ": the groups named on the map are those past the line, with how many were read: " + packs + " | " + stand.map((g) => g.by + " " + g.v.toFixed(3) + " " + g.n + "/" + g.of));
  if (id !== "reports") say(stand.length ? lead.startsWith(stand[0].by + " and peers") : !/ and peers/.test(lead), "words in " + id + ": and the sentence names the first of them, or none: " + lead);
  if (id === "move" && !stand.length && lit > 1) {
    const far = want.reduce((a, v, i) => (!Number.isNaN(v) && (a < 0 || Math.abs(v) > Math.abs(want[a])) ? i : a), -1), sign = (v) => (v > 0 ? "+" : MINUS) + (Math.floor(Math.abs(v) * 10 + 0.5) / 10).toFixed(1), named = await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "name").map((l) => l.i));
    say(lead === lit + " passed a typical day; " + P.t[far] + " went furthest, " + sign(want[far]) + "." && named.includes(far), "words in " + id + ": with no group past the line the sentence gives the name that went furthest, and the map names it too: " + lead + " " + named.includes(far));
  }
  const top = await page.evaluate(() => { const p = document.getElementById("fldTop"); return p && p.checkVisibility() ? { title: document.getElementById("fldTopT").textContent, bands: p.querySelectorAll(".lx-band").length, rows: [...p.querySelectorAll(".lx-tr:not(.lx-th)")].map((r) => r.querySelector(".lx-tk").textContent) } : null; });
  if (top) {
    const two = id !== "vol" && id !== "reports", order = (test, way) => P.t.map((t, i) => [t, want[i], LEAF.r[i], i]).filter((q) => !Number.isNaN(q[1]) && test(q[1])).sort((a, b) => (b[1] - a[1]) * way || b[2] - a[2] || a[3] - b[3]).map((q) => q[0]), sets = two ? [order((v) => v > 0, 1), order((v) => v < 0, -1)] : [order(() => true, id === "reports" ? -1 : 1), []], n = top.rows.length, cut = top.rows.findIndex((t) => !sets[0].includes(t)), k = cut < 0 ? n : cut;
    say(n >= 4 && (!two || Math.abs(2 * k - n) <= 1) && top.rows.every((t, q) => t === (q < k ? sets[0][q] : sets[1][q - k])) && top.bands === (two ? 2 : 0) && (top.title === "Furthest out") === two, "words in " + id + ": the names that stand furthest are listed in order: " + top.title + " " + top.rows + " | " + sets.map((q) => q.slice(0, n)));
  }
  return faults;
}

async function judgeLabels(page) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, put = await page.evaluate(() => window.FlowsUI.field.labels()), v = await page.evaluate(() => window.FlowsUI.field.view()), boxes = await page.evaluate(() => window.FlowsUI.field.boxes()), L = await lights(page), meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let over = 0;
  put.forEach((a, i) => { for (const b of put.slice(i + 1)) if (meet(a, b)) over++; });
  say(over === 0, "labels: two labels meet: " + over);
  say(put.every((a) => a.x >= 12 && a.y >= 6 && a.x + a.w <= v.W - 12 && a.y + a.h <= v.H - 6 && !boxes.some((b) => meet(a, b))), "labels: a label stands in the map's fading edge or under a control");
  say(put.filter((a) => a.kind === "hub").length === 1 && put.filter((a) => a.kind === "sector").length === 11 && put.filter((a) => a.kind === "name").length >= 5, "labels: the market, the eleven sectors and the names that matter: " + ["hub", "sector", "group", "name"].map((k) => k + " " + put.filter((a) => a.kind === k).length));
  const names = put.filter((a) => a.kind === "name"), run = names.flatMap((a, k) => names.slice(k + 1).filter((b) => a.y < b.y + b.h && b.y < a.y + a.h && a.x < b.x + b.w + 10.5 && b.x < a.x + a.w + 10.5).map((b) => a.text + " " + b.text));
  say(run.length === 0, "labels: two names on one line are read apart: " + run.slice(0, 4));
  const top = L.map((l, i) => [l.glow * l.r, i]).sort((a, b) => b[0] - a[0])[0][1], far = L.reduce((a, l, i) => (typeof l.value === "number" && l.state === 2 && (a < 0 || Math.abs(l.value) > Math.abs(L[a].value)) ? i : a), -1), first = [top, (await state(page)).lens === "move" ? far : -1];
  const beside = names.filter((a) => !first.includes(a.i) && Math.hypot(a.x + a.w / 2 - L[a.i].x, a.y + a.h / 2 - L[a.i].y) > L[a.i].r).flatMap((a) => L.flatMap((l, j) => { const q = l.r * 0.82, d = Math.max(a.x - l.x - q, l.x - q - a.x - a.w); return j !== a.i && l.glow > 0.08 && l.r > 1.8 && l.y + q > a.y + 1 && l.y - q < a.y + a.h - 1 && d < 10 ? [P.t[a.i] + " by " + P.t[j] + " " + d.toFixed(0)] : []; }));
  say(beside.length === 0, "labels: a name does not stand against a light that is not its own: " + beside.slice(0, 4));
  say(put.some((a) => a.i === top), "labels: the brightest light is named: " + P.t[top]);
  const adrift = put.filter((a) => a.kind === "name" && Math.hypot(Math.max(a.x - L[a.i].x, 0, L[a.i].x - a.x - a.w), Math.max(a.y - L[a.i].y, 0, L[a.i].y - a.y - a.h)) > L[a.i].r + 16);
  say(adrift.length === 0, "labels: a ticker stands by its own light: " + adrift.map((a) => P.t[a.i]));
  const half = (own) => { const s = own.sort((a, b) => a - b); return [s[Math.floor((s.length - 1) * 0.25)], s[Math.ceil((s.length - 1) * 0.75)]]; }, lost = put.filter((a) => a.kind === "group").map((a) => { const own = L.filter((_, i) => P.g[i] === a.k), [x0, x1] = half(own.map((l) => l.x)), [y0, y1] = half(own.map((l) => l.y)); return [a.text, Math.round(Math.hypot(Math.max(0, x0 - a.x - a.w, a.x - x1), Math.max(0, y0 - a.y - a.h, a.y - y1)))]; });
  say(lost.every(([, gap]) => gap <= 48), "labels: a group's name stands by the middle of its own lights: " + lost.map((q) => q.join(" ")));
  return faults;
}

async function judgeThreads(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], spot = LEAF.wide, core = P.hub * Math.min(...P.shapes.wide), five = P.t.map((_, i) => LEAF.pairs.filter(([a, b]) => a === i || b === i).map(([a, b, r]) => [a === i ? b : a, r]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 5).map((q) => q[0]));
  const nearest = (i, j) => { const dx = spot.x[j] - spot.x[i], dy = spot.y[j] - spot.y[i], t = Math.min(1, Math.max(0, -(spot.x[i] * dx + spot.y[i] * dy) / (dx * dx + dy * dy))); return Math.hypot(spot.x[i] + t * dx, spot.y[i] + t * dy); }, clear = (i) => Math.hypot(spot.x[i], spot.y[i]) > core * 1.06, across = (i) => (clear(i) ? five[i].filter((j) => clear(j) && nearest(i, j) < core * 0.98).length : 0), who = P.t.findIndex((_, i) => five[i].length > 2 && across(i) > 0 && five[i].some((j) => clear(j) && nearest(i, j) < core * 0.5));
  if (who < 0) { await context.close(); return ["threads: no name of the world has a partner across the market"]; }
  await goHash(page, "#s=" + P.t[who]);
  const { rows, at, r } = await page.evaluate((c) => { const F = window.FlowsUI.field, v = F.view(); return { rows: F.threads(), at: [v.ox - v.x * v.s, v.oy - v.y * v.s], r: c * v.s }; }, core), into = rows.filter(([x0, y0, x1, y1]) => { const least = Math.min(r, Math.hypot(spot.x[who], spot.y[who]) * r / core, Math.hypot(x0 - at[0], y0 - at[1]), Math.hypot(x1 - at[0], y1 - at[1])); for (let k = 0; k <= 40; k++) if (Math.hypot(x0 + (x1 - x0) * k / 40 - at[0], y0 + (y1 - y0) * k / 40 - at[1]) < least * 0.99) return true; return false; });
  if (!(rows.length >= five[who].length + across(who) && into.length === 0)) faults.push("threads: a line passes behind the market and never over its figures: " + P.t[who] + " " + rows.length + " " + into.length);
  const ends = five[who].filter((j) => !rows.some((q) => Math.hypot(q[2] - (at[0] + spot.x[j] * r / core), q[3] - (at[1] + spot.y[j] * r / core)) < 0.6)).length;
  if (ends) faults.push("threads: and every one of the five still arrives: " + ends);
  if (errors.length) faults.push("threads: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeSheet(browser, opts = {}) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, pc = (v) => Math.round(v * 100) + "%";
  for (const apart of [true, false]) {
    const world = apart ? WORLD : { ...WORLD, relations: { ...WORLD.relations, a: undefined } }, own = buildField(world), { page, context, errors } = await openField(browser, { world, ...opts });
    await page.click("#fldInfoBtn");
    await page.waitForTimeout(250);
    const said = await page.evaluate(() => document.querySelector("dialog[open]").textContent.replace(/\s+/g, " ")), t = own.truth;
    say(/kept apart/.test(said) === apart && /pairs that move against each other/.test(said) === apart, "sheet: names are said to be kept apart only where the night knows which: " + apart + " " + t.apart);
    say(said.includes(pc(t.wide.near) + "of a name's partners are among its 12 nearest lights. By sector alone it would be " + pc(t.sector) + ", by chance " + pc(t.chance) + ".") && said.includes(pc(t.wide.top) + "for the 50 largest names.") && said.includes(pc(t.wide.home) + "of names stand in their own sector's part."), "sheet: the map's own measures, beside what it would be by sector and by chance: " + said.slice(0, 420));
    say(/In a replay, over the whole day's\./.test(said) && /One more where its time is not stated\./.test(said) && /place among the names read/.test(said), "sheet: what a replayed share, a report and the mark under a figure are");
    if (errors.length) faults.push("sheet: page error " + errors[0]);
    await context.close();
  }
  return faults;
}

async function judgeHand(page, { phone = false } = {}) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, who = P.t[LEAF.r.reduce((a, r, i) => (LIVE.has(P.t[i]) && LEAF.pairs.filter(([x, y]) => x === i || y === i).length >= 3 && LEAF.apart.some(([x, y]) => x === i || y === i) && (a < 0 || r > LEAF.r[a]) ? i : a), -1)], i = AT.get(who), was = await rectsOf(page), L0 = await lights(page);
  await page.evaluate((t) => { location.hash = "s=" + t; }, who);
  await page.waitForTimeout(60);
  await settle(page);
  const L1 = await lights(page), now = await rectsOf(page), peek = await page.evaluate(() => { const p = document.getElementById("fldPeek"), r = p.getBoundingClientRect(), m = document.getElementById("fldMap").getBoundingClientRect(); return { seen: p.checkVisibility(), over: r.left < m.right - 1 && m.left < r.right - 1 && r.top < m.bottom - 1 && m.top < r.bottom - 1, head: p.querySelector(".fld-pk-h a").textContent, now: [...p.querySelectorAll(".fld-kin-t .lx-tr:not(.lx-th)")].filter((r) => r.checkVisibility()).map((r) => [r.querySelector(".lx-tk").textContent, r.lastElementChild.textContent, r.lastElementChild.hasAttribute("data-old")]), ms: [...p.querySelectorAll(".fld-m")].map((b) => b.querySelector("span").textContent + " " + b.querySelector("b").textContent), kin: p.querySelector(".fld-kin").checkVisibility() ? [...p.querySelectorAll(".fld-ps")].map((u) => [...u.querySelectorAll(".fld-p")].map((a) => a.textContent)) : [...p.querySelectorAll(".fld-kin-t .lx-tb > *")].reduce((a, r) => { if (r.classList.contains("lx-band")) a.push([]); else a[a.length - 1].push(r.querySelector(".lx-tk").textContent + r.querySelector('[data-k="r"]').textContent); return a; }, [[]]), said: [...p.querySelectorAll(".fld-pk-s > span")].map((e) => (e.checkVisibility() ? e.textContent.trim() : null)), clip: p.scrollHeight - p.clientHeight }; });
  say(was === now && L0.every((l, k) => Math.abs(l.x - L1[k].x) < 0.01 && Math.abs(l.y - L1[k].y) < 0.01), "hand: choosing a name moves nothing: " + was + " / " + now);
  say(peek.seen && !peek.over && peek.head === who && peek.clip <= 1, "hand: the name has a lane of its own beside the map, whole: " + JSON.stringify([peek.head, peek.over, peek.clip]));
  const mv = truth("move", who), sign = (v, dp) => { const q = (Math.floor(Math.abs(v) * 10 ** dp + 0.5) / 10 ** dp).toFixed(dp); return (Number(q) === 0 ? "" : v > 0 ? "+" : MINUS) + q; };
  say(peek.ms[0] === "Move " + sign(mv, 1) && peek.ms[2] === "Volatility " + Math.round(truth("vol", who)) && peek.ms.length === 6, "hand: its six measures are its own: " + peek.ms);
  const kinOf = (rows, most) => rows.filter(([a, b]) => a === i || b === i).map(([a, b, r]) => [a === i ? b : a, r]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, most), pal = kinOf(LEAF.pairs, 5), foe = kinOf(LEAF.apart, 3), spot = LEAF[(await state(page)).shape];
  const whole_ = phone || (await page.evaluate(() => innerHeight >= 880 || innerWidth < 1200)), wants = [pal.map(([j, r]) => P.t[j] + r.toFixed(2)), foe.map(([j, r]) => P.t[j] + MINUS + r.toFixed(2))];
  say(peek.kin.length === 2 && peek.kin.every((own, k) => own.length >= (whole_ ? wants[k].length : Math.min(wants[k].length, 3 - k)) && JSON.stringify(own) === JSON.stringify(wants[k].slice(0, own.length))), "hand: the names it moves with, and those it moves against, the closest first: " + JSON.stringify(peek.kin));
  if (!phone) say(peek.now.length >= 4 && peek.now.every(([t, v, old]) => { const x = truth("move", t); return Number.isNaN(x) ? old || v === "\u2014" : v === sign(x, 1) && !old; }), "hand: and how each of them moved, beside its own light: " + peek.now);
  const twelve = new Set(P.t.map((_, j) => [Math.hypot(spot.x[j] - spot.x[i], spot.y[j] - spot.y[i]), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]).slice(0, 12).map((q) => q[1])), stand = pal.filter(([j]) => twelve.has(j)).length;
  const [told, stands, grey] = peek.said, low = await page.evaluate(() => innerWidth >= 1200 && innerHeight <= 860), then = pal.map(([j]) => truth("move", P.t[j])).filter((v) => !Number.isNaN(v));
  say(told === (then.length * 2 >= pal.length ? "Its partners' median is " + sign(median(then), 1) + (then.length < pal.length ? ", " + then.length + " of " + pal.length + " read." : ".") : then.length + " of its " + pal.length + " partners " + (then.length === 1 ? "is" : "are") + " read, too few for a median."), "hand: how its partners moved, at every size: " + told + " | " + then.map((v) => v.toFixed(2)) + " of " + pal.length);
  if (phone || low) say(stands === null, "hand: where room is short the map's own measure goes first: " + stands); else say(stand === 0 ? /^None of its|does not stand near/.test(stands) : stands.startsWith(stand + " of its " + pal.length + " partner"), "hand: and how many of them stand near it: " + stands + " | " + stand);
  if (!phone) say(peek.now.some((q) => q[2]) ? grey === "Figures in grey are of Dec 18." : grey === "", "hand: and what a grey figure is, at every height: " + grey);
  if (phone) say(await page.evaluate(() => { const k = document.querySelector("#fldPeek .fld-kin"), r = k.getBoundingClientRect(), last = Math.max(...[...k.querySelectorAll(".fld-p")].map((a) => a.getBoundingClientRect().right)); return last <= r.right + 0.5 || getComputedStyle(k).maskImage !== "none"; }), "hand: a partner that runs past the pane fades and is not cut");
  if (phone) say(await page.evaluate(() => innerWidth === screen.width && document.documentElement.scrollWidth <= screen.width), "hand: the page is no wider than the phone: " + (await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth, screen.width])));
  if (phone) say(await page.evaluate(() => { const p = document.getElementById("fldPeek").getBoundingClientRect(), k = document.getElementById("fldKey").getBoundingClientRect(), c = document.getElementById("fldChips").getBoundingClientRect(); return Math.abs(p.top - k.top) < 2 && Math.abs(p.bottom - c.bottom) < 2; }), "hand: on a phone it takes the lane the session stood in, and no more");
  await page.keyboard.press("Escape");
  await settle(page);
  say((await state(page)).sel === null && (await rectsOf(page)) === was, "hand: and Escape lets go");
  return faults;
}

async function onRail(browser, opts = {}) {
  const FIELDS = RT.RT_ROW_FIELDS.px, conns = [], asks = [], rail = (ws) => { conns.push(ws); asks.push(ws.url()); ws.onMessage(() => {}); };
  const { page, context, errors } = await openField(browser, { world: WORLD, rail, ...opts });
  await page.waitForFunction(() => window.FlowsUI.rt && window.FlowsUI.rt.status, null, { timeout: 5000 });
  for (let k = 0; k < 60 && !conns.length; k++) await page.waitForTimeout(50);
  const own = { page, context, errors, asks, conns, sq: { px: 0, fl: 0 } };
  if (!conns.length) return own;
  const now = await page.evaluate(() => Date.now()), names = Object.keys(ST.rows), pxMeta = { status: "ok", reason: null, rowDate: DAY, asked: names.length, returned: names.length, ahead: { n: 0, maxS: 0 }, off: 0, cols: FIELDS, missing: [], prevFill: null };
  const fresh = (k, at) => RT.streamEntry({ k, readAt: at, vendorAt: at - 800, session: DAY, now: at, updatedAt: at }), snap = (k, rows, meta) => RT.frame(k, { ep: 7000, sq: 0, at: now, snap: true, fresh: fresh(k, now), meta, rows });
  const row = (t, px, at) => [t, at - 900, ...FIELDS.slice(2).map((f) => { const v = ST.fields.includes(f) ? ST.rows[t][ST.fields.indexOf(f)] : null; return f === "px" ? px : f === "chg" ? px / strip(t, "prev") - 1 : v; })];
  const send = (f) => { const bad = RT.checkFrame(f); if (bad.length) throw new Error("the rail's frame breaks the contract: " + bad); conns[conns.length - 1].send(JSON.stringify(f)); };
  own.push = async (k, rowsOf) => { const at = await page.evaluate(() => Date.now()); send(RT.frame(k, { ep: 7000, sq: ++own.sq[k], at, fresh: fresh(k, at), meta: k === "px" ? { ...pxMeta, cols: undefined } : { cursor: null }, rows: rowsOf(at) })); };
  own.price = (t, px) => own.push("px", (at) => [row(t, px, at)]);
  send(RT.ctlFrame("hello", { ep: 7000, at: now, meta: { transport: "ws", upstream: "rest", mode: "on", audience: "members", topics: ["px", "fl"], hbS: 5, cold: false, phase: "rth", session: DAY, f: null }, rows: [snap("px", names.map((t) => row(t, strip(t, "px"), now)), pxMeta), snap("fl", [], {})] }));
  await page.waitForTimeout(1300);
  await settle(page);
  return own;
}

const opened = (judge, o = {}) => async (browser, more = {}) => {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...o, ...more });
  try { const out = await judge(page); return errors.length ? [...out, "page error " + errors[0]] : out; } finally { await context.close(); }
};
const all = (...judges) => async (page) => { const out = []; for (const j of judges) out.push(...await j(page)); return out; };
const restOf = (page) => page.evaluate((names) => names.map((t) => { const l = window.FlowsUI.field.light(t); return [l.value, l.state, l.alpha, l.glow, ...l.rgb].map((v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v)); }), P.t);

async function judgeRank(browser, opts = {}) {
  const who = WORLD.roster[7], { page, context } = await openField(browser, { world: WORLD, hash: "#m=1110&s=" + who, ...opts }), faults = [];
  for (const m of [1110, 1237]) {
    await goHash(page, "#m=" + m + "&s=" + who);
    const then = P.t.map((t) => truth("move", t, m)).filter((v) => !Number.isNaN(v)), own = truth("move", who, m), bar = await page.evaluate(() => parseFloat(document.querySelector('#fldPeek .fld-m[data-lens="move"] i').style.getPropertyValue("--p"))), want = 100 * Math.min(0.99, Math.max(0.01, then.filter((v) => v < own).length / then.length));
    if (!(Math.abs(bar - want) < 0.06)) faults.push("rank: a name's place at " + tick(m) + " is among the same minute's names: " + bar + " " + want.toFixed(1));
  }
  await context.close();
  return faults;
}

async function judgeReplay(browser, opts = {}) {
  const { page, context, errors, asked } = await openField(browser, { world: WORLD, hash: "#m=1237", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); }, once = asked.filter((u) => u.startsWith("/api/flows/")).map((u) => u.split("?")[0].slice(11));
  say(!once.includes("flowalerts") && ["field", "universe"].every((k) => once.filter((u) => u === k).length === 1), "replay: the night's windows are not asked for while the live ones are there, and nothing is asked for twice: " + once);
  await settle(page);
  faults.push(...await judgeWords(page, "move", 1237), ...await judgePixels(page, "move", 1237));
  for (const id of ["flow", "vol", "reports"]) { await lens(page, id); faults.push(...await judgeWords(page, id, 1237)); }
  await lens(page, "move");
  const kept = FLAGS.slice(0, 180), by = (m) => kept.filter((r) => r.m <= m), sum = (m) => money(by(m).reduce((a, r) => a + r.p, 0)) + " by " + tick(m) + ", in " + by(m).length + " of the day's 180 largest windows";
  const dayOf = () => page.evaluate(() => { const d = document.getElementById("fldDay"); return [d.textContent, d.checkVisibility()]; });
  say((await text(page, "fldSum")) === sum(1237) && (await text(page, "fldClock")) === "20:37 TRT", "replay: the counter holds the windows so far: " + (await text(page, "fldSum")) + " | " + sum(1237));
  const full = await page.evaluate(() => window.FlowsUI.field.flares().filter((f) => f.age > 0.8 && f.i >= 0).map((f) => f.r));
  say(full.every((r) => r >= 4.9), "replay: a flare is five pixels at least: " + full.map((r) => r.toFixed(1)));
  await page.click("#fldNow");
  await settle(page);
  const rest = await restOf(page), said = await text(page, "fldSaid"), stamp = await text(page, "fldStamp");
  say(JSON.stringify(await dayOf()) === '["Dec 21",true]', "replay: at rest the bar says which day it holds: " + (await dayOf()));
  const end = (await state(page)).session.end;
  await goHash(page, "#m=" + Math.floor(end));
  const last = await restOf(page);
  say(JSON.stringify(last) === JSON.stringify(rest) && (await text(page, "fldSaid")) === said && (await text(page, "fldStamp")) === stamp && (await state(page)).minute === null, "replay: the last frame is the resting view");
  say((await text(page, "fldSum")).startsWith(money(by(1e9).reduce((a, r) => a + r.p, 0)) + " in the 180 largest of "), "replay: and its counter holds every window kept: " + (await text(page, "fldSum")));
  await installClock(page);
  await page.evaluate(() => document.getElementById("fldPlay").click());
  await advance(page, 18000, 1000 / 30);
  const half = await state(page), seen = await page.evaluate(() => ({ on: document.getElementById("fldPlay").getAttribute("aria-label"), clock: document.getElementById("fldClock").textContent }));
  say(half.playing && Math.abs(half.minute - (half.session.open + 195)) < 8 && seen.on === "Pause", "replay: half the session in eighteen seconds: " + [half.minute, seen.clock]);
  await advance(page, 19000, 1000 / 30);
  const done = await state(page);
  say(!done.playing && done.minute === null && JSON.stringify(await restOf(page)) === JSON.stringify(rest), "replay: it stops at the resting view: " + [done.playing, done.minute]);
  await restoreClock(page);
  if (errors.length) faults.push("replay: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeNight(browser, opts = {}) {
  const world = landed(WORLD), faults = [], say = (c, m) => { if (!c) faults.push(m); }, { page, context, errors } = await openField(browser, { world, hash: "#m=1100", ...opts });
  await settle(page);
  const L = await lights(page), rows = await keyRows(page), out = L.filter((l, i) => !LIVE.has(P.t[i]));
  say(out.every((l) => l.state === 0 && l.value === null || Number.isNaN(l.value)) && out.every((l) => l.alpha < 0.2 && l.glow === 0), "night: a name without a reading during the session has no figure and no colour in its replay");
  say(rows.length === 3 && /^No reading/.test(rows[2][0]) && rows[2][1] === L.filter((l) => l.value === null || Number.isNaN(l.value)).length, "night: and they are counted in words: " + JSON.stringify(rows));
  await page.click("#fldNow");
  await settle(page);
  say((await text(page, "fldClock")) === "Close" && (await text(page, "fldDay")) === "Dec 21" && (await page.getAttribute("#fldAt", "aria-valuetext")).startsWith("Close, "), "night: a session that is over stands at its close, not at a time of the next day: " + (await text(page, "fldClock")) + " " + (await text(page, "fldDay")));
  say((await lights(page)).filter((l) => typeof l.value === "number" && !Number.isNaN(l.value)).length > LIVE.size * 4 && / names closed up\./.test(await text(page, "fldSaid")), "night: at rest every name has the close's own move: " + (await text(page, "fldSaid")));
  if (errors.length) faults.push("night: page error " + errors[0]);
  await context.close();
  const late = { ...WORLD, alerts: afterBell(WORLD.alerts, 9) }, end = Math.max(...late.alerts.rows.map((r) => minuteOf(r.spanStart))), next = await openField(browser, { world: late, ...opts }), hours = await next.page.evaluate(() => [...document.querySelectorAll("#fldHours span")].map((s) => s.textContent)), bell = await next.page.evaluate(() => document.querySelectorAll("#fldBars .fld-bell").length), rowsKept = late.alerts.rows.map((r) => r.prem).sort((a, b) => b - a).slice(0, 180).reduce((a, b) => a + b, 0);
  say(end > 1440 && hours[hours.length - 1] === "00:00" && bell === 1 && (await next.page.evaluate(() => Number(document.getElementById("fldAt").max))) >= Math.floor(end - 1050) && (await text(next.page, "fldSum")).startsWith(money(rowsKept)), "night: the bar runs past the bell to the last window, and the counter holds it: " + [hours, bell, await text(next.page, "fldSum")]);
  await next.context.close();
  return faults;
}

async function judgeRail(browser, opts = {}) {
  const live = await onRail(browser, { hash: "#s=" + WORLD.roster[2], ...opts }), { page, context, errors, asks } = live, faults = [], say = (c, m) => { if (!c) faults.push(m); }, who = WORLD.roster[2], base = strip(who, "px");
  if (!live.push) { await context.close(); return ["rail: the page never reached it"]; }
  say(/k=px%2Cfl|k=px,fl|k=fl,px/.test(asks[0] || ""), "rail: the page asks for prices and windows alone: " + asks[0]);
  await page.focus('#fldPeek .fld-m[data-lens="vol"]');
  await page.evaluate(() => { window.__m = document.activeElement; window.__link = document.querySelector("#fldPeek .fld-pk-h a"); window.__spoke = 0; new MutationObserver((list) => { window.__spoke += list.length; }).observe(document.getElementById("fldStatus"), { childList: true, characterData: true, subtree: true }); });
  const seen = new Set(), px = () => page.evaluate(() => document.querySelector("#fldPeek .fld-pk-px").textContent);
  for (let k = 0; k < 16; k++) { await live.price(who, Number((base * (1 + 0.002 * (k + 1))).toFixed(2))); await page.waitForTimeout(250); seen.add(await px()); }
  say(seen.size >= 4, "rail: a rail that sends four times a second still reaches the reader: " + [...seen]);
  await page.waitForTimeout(1100);
  await settle(page);
  const to = Number((base * 1.032).toFixed(2)), l = (await lights(page))[AT.get(who)];
  say((await px()) === to.toFixed(2) && near(l.value, Math.log(to / (base / (1 + strip(who, "chg")))) / cell("sig", who), 1e-3), "rail: and the last price is the one shown: " + (await px()) + " " + l.value);
  say(/^\d+ names live, \d\d:\d\d TRT/.test(await text(page, "fldStamp")), "rail: and only then does the page say live: " + (await text(page, "fldStamp")));
  say(await page.evaluate(() => window.__m.isConnected && document.activeElement === window.__m && window.__link === document.querySelector("#fldPeek .fld-pk-h a")), "rail: the name in hand keeps its own buttons under the reader's finger");
  say((await page.evaluate(() => window.__spoke)) === 0, "rail: prices that arrive are not read aloud: " + (await page.evaluate(() => window.__spoke)));
  const at = await page.evaluate(() => Date.now()), kept = [...FLAGS.map((r) => r.p), 9.4e6].sort((x, y) => y - x).slice(0, 180).reduce((x, y) => x + y, 0);
  await live.push("fl", () => [{ id: "w1", ts: at - 2000, t: who, cp: "C", k: 100, exp: "2027-01-15", prem: 9.4e6, askPrem: 9e6, bidPrem: 2e5, spanStart: new Date(at - 60000).toISOString(), spanEnd: new Date(at - 2000).toISOString(), oc: who + "270115C00100000", size: 900 }]);
  await page.waitForTimeout(1500);
  say((await page.evaluate(() => window.FlowsUI.field.flares().length)) > 0 && (await text(page, "fldSum")).startsWith(money(kept)), "rail: a window that arrives flares, and joins the count: " + (await text(page, "fldSum")) + " " + money(kept));
  if (errors.length) faults.push("rail: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeHeld(browser, opts = {}) {
  const live = await onRail(browser, opts), { page, context, errors } = live, faults = [], say = (c, m) => { if (!c) faults.push(m); };
  if (!live.push) { await context.close(); return ["held: the page never reached the rail"]; }
  const listed = () => page.evaluate(() => [...document.querySelectorAll("#fldTop .fld-top-b:not([hidden]) .lx-tk")].map((n) => n.textContent)), was = await listed();
  const who = P.t.find((t) => !was.includes(t) && !Number.isNaN(truth("move", t)) && !Number.isNaN(strip(t, "px")) && !Number.isNaN(cell("sig", t)));
  await page.hover("#fldTop .fld-top-b:not([hidden]) .lx-tb .lx-tr .lx-go");
  await page.waitForTimeout(2700);
  await live.price(who, Number((strip(who, "px") / (1 + strip(who, "chg")) * Math.exp(6 * cell("sig", who))).toFixed(2)));
  await page.waitForTimeout(1400);
  await settle(page);
  const told = await page.evaluate(() => document.querySelector("#fldTop .ui-mod-h .lx-since").textContent), now = await listed();
  say(told === "1 new" && !now.includes(who), "held: under a resting pointer a new name is told in the header and does not push in: " + JSON.stringify([told, who, now.includes(who)]));
  if (errors.length) faults.push("held: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeRefresh(browser, opts = {}) {
  let bad = false, stamp = 1;
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, NOWS = (await import("./lib/field-world.mjs")).NOW, { page, context, errors } = await openField(browser, { world: WORLD, over: { "/api/flows/field": () => (bad ? 503 : P), "/api/flows/now": () => ({ serverNow: NOWS, phase: { phase: "rth", endsAt: "2026-12-21T21:00:00Z" }, keys: { meta: { state: "fresh", updatedAt: stamp } } }) }, ...opts }), beat = async () => { stamp++; await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.waitForTimeout(700); await settle(page); };
  const L0 = await lights(page);
  bad = true;
  await beat();
  say((await text(page, "fldNotes")) === "Tonight's map could not be read.Try again" && (await lights(page)).every((l, i) => l && Math.abs(l.x - L0[i].x) < 0.01) && (await page.evaluate(() => document.getElementById("fldWait").hidden && document.querySelector("#fldNotes button").checkVisibility())), "refresh: a night that cannot be read leaves the map and says so: " + (await text(page, "fldNotes")));
  bad = false;
  await page.click("#fldNotes button").catch(() => {});
  await page.waitForTimeout(700);
  await settle(page);
  say(await page.evaluate(() => document.getElementById("fldNotes").hidden) && (await state(page)).faults.map === undefined, "refresh: and Try again clears it");
  if (errors.length) faults.push("refresh: page error " + errors[0]);
  await context.close();
  const dark = await openField(browser, { world: WORLD, over: { "/api/flows/lk": () => 503, "/api/flows/flowalerts": () => 503 }, ...opts }), s = [await text(dark.page, "fldNotes"), await text(dark.page, "fldStamp"), await text(dark.page, "fldSaid")];
  say(s[0] === "Live prices could not be read.Try again" && /^\d+ names, close of Dec 18$/.test(s[1]) && / names closed up\./.test(s[2]), "refresh: without live prices the last close stands, dated, and it says why: " + s);
  await dark.context.close();
  for (const [over, want] of [[{ "/api/flows/field": () => 503 }, "The field could not be read.Try again"], [{ "/api/flows/field": () => ({ v: 2, status: "pending", n: 0 }) }, "The field is drawn after the first nightly run."]]) {
    const one = await openField(browser, { world: WORLD, wait: false, over, ...opts });
    await one.page.waitForTimeout(900);
    say((await text(one.page, "fldWait")) === want, "refresh: with no map at all: " + (await text(one.page, "fldWait")));
    await one.context.close();
  }
  return faults;
}

const page_stamp = (page) => page.evaluate(() => [...document.querySelectorAll("#fldStamp span")].filter((e) => e.checkVisibility()).map((e) => e.textContent).join(""));

async function judgeList(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, hash: "#v=list", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  await page.waitForTimeout(400);
  const rows = () => page.evaluate(() => [...document.querySelectorAll("#fldList .lx-tb .lx-tr")].map((r) => ({ t: r.querySelector(".lx-tk").textContent, v: r.querySelector('.lx-tc[data-k="move"]').textContent, old: r.hasAttribute("data-old"), c: getComputedStyle(r.querySelector('.lx-tc[data-k="move"]')).color }))), got = await rows();
  const want = P.t.map((t, i) => ({ t, i, v: truth("move", t) })), read = want.filter((w) => !Number.isNaN(w.v)).sort((a, b) => b.v - a.v);
  say(got.length === P.n && got.slice(0, read.length).every((r) => !r.old) && got.slice(read.length).every((r) => r.old), "list: every name is in it, those read first: " + [got.length, read.length]);
  say(got.slice(0, 12).every((r, k) => near(read[k].v, truth("move", r.t), 1e-9)), "list: the largest figure first: " + got.slice(0, 4).map((r) => r.t + " " + r.v));
  const dim = (c) => { const m = c.match(/[\d.]+/g).map(Number); return lum(m) * (m[3] === undefined ? 1 : m[3]); };
  const older = want.filter((w) => Number.isNaN(w.v) && !Number.isNaN(days(cell("chg", w.t), w.t))).length, meta = await page.evaluate(() => document.querySelector("#fldList .lx-meta").textContent);
  say(older < P.n - read.length && meta === whole(P.n) + " names by typical days; " + whole(older) + " of them at the close of Dec 18", "list: only a name that has an older figure is said to have one: " + meta + " | " + older + " of " + (P.n - read.length));
  say(dim(got[read.length + 3].c) < dim(got[read.length >> 1].c) * 0.8 && /Dec 18/.test(await text(page, "fldList")), "list: an older figure is dim, and dated: " + [got[read.length + 3].c, got[read.length >> 1].c]);
  await page.evaluate(() => document.querySelector("#fldList .lx-tb .lx-tr .lx-go, #fldList .lx-tb .lx-tr a").click());
  await page.waitForTimeout(300);
  say((await state(page)).sel === got[0].t && (await page.evaluate(() => document.querySelector("#fldPeek .fld-pk-h a").textContent)) === got[0].t, "list: a press takes the name in hand");
  await goHash(page, "#f=66,100");
  await page.waitForTimeout(250);
  const held = read.filter((w) => w.v >= 0.96 - 1e-9).length, top = await page.evaluate(() => { const b = document.querySelector("#fldTop .fld-top-b"); return [b.querySelectorAll(".lx-tr:not(.lx-th)").length, Math.floor(b.clientHeight / 24) - 2]; });
  say(held > 10 && top[0] === Math.min(held, top[1]), "list: a range on one side fills the ranking with its own names: " + top[0] + " of " + held + ", room for " + top[1]);
  if (errors.length) faults.push("list: page error " + errors[0]);
  await context.close();
  const phone = await openField(browser, { world: WORLD, hash: "#v=list", width: 390, height: 844, touch: true, dpr: 2, ...opts }), said = await page_stamp(phone.page);
  say(said.endsWith(". " + whole(older) + " in grey, of Dec 18"), "list: on a phone too the grey figures have their day: " + said);
  await phone.context.close();
  return faults;
}

async function judgeAddress(browser, opts = {}) {
  const who = WORLD.roster[4], { page, context, errors } = await openField(browser, { world: WORLD, hash: "#lens=vol&s=" + who + "&f=40,100", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  await settle(page);
  const s = await state(page), own = P.t.filter((t) => truth("vol", t) >= 40).length;
  say(s.lens === "vol" && s.sel === who && (await text(page, "fldSaid")).startsWith(own + " of " + P.t.filter((t) => !Number.isNaN(truth("vol", t))).length + " names sit at or above 40."), "address: the lens, the name and the range come back: " + JSON.stringify([s.lens, s.sel, await text(page, "fldSaid")]));
  await page.waitForTimeout(400);
  const hash = await page.evaluate(() => location.hash);
  say(hash === "#lens=vol&s=" + who + "&f=40,100", "address: and are written as they were read: " + hash);
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.type(who.slice(0, 5), { delay: 30 });
  const hits = await page.evaluate(() => [...document.querySelectorAll("#fldHits li b")].map((b) => b.textContent));
  say(hits.length > 0 && hits.every((t) => t.startsWith(who.slice(0, 5))), "address: typing a ticker finds it: " + hits);
  await page.keyboard.press("Enter");
  await settle(page);
  say((await state(page)).sel === hits[0] && (await state(page)).cam.z > 4, "address: and Enter flies to it");
  await goHash(page, "#s=" + who + "&z=4");
  await settle(page);
  const seen = (await lights(page))[AT.get(who)], view = await page.evaluate(() => window.FlowsUI.field.view());
  say(Math.abs(seen.x - view.W / 2) < view.W * 0.25 && Math.abs(seen.y - view.H / 2) < view.H * 0.25, "address: a link to a name and a depth opens on the name: " + [seen.x, seen.y, view.W, view.H].map(Math.round));
  await goHash(page, "#s=SYX999");
  const gone = [(await state(page)).sel, await text(page, "fldNotes"), await page.locator("#fldNotes a").getAttribute("href").catch(() => null), await page.evaluate(() => location.hash)];
  await goHash(page, "#s=SPX");
  const index = await text(page, "fldNotes");
  await goHash(page, "#s=QQQ");
  const fund = await text(page, "fldNotes"), hub = await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "hub").map((l) => l.text).join());
  say(index === "SPX has no light; its windows flare in the middle.Open SPX" && !/SPX/.test(hub) && fund === "QQQ is read with the market, in the middle.Open QQQ" && /QQQ/.test(hub), "address: an index is said to be read only where its figure stands: " + [index, fund, hub]);
  await page.focus("#fldCur");
  await page.keyboard.press("ArrowRight");
  await settle(page);
  const after = [(await state(page)).sel, await page.evaluate(() => document.getElementById("fldNotes").checkVisibility()), await page.evaluate(() => location.hash)];
  say(gone[0] === null && gone[1] === "SYX999 has no light on this map.Open SYX999" && gone[2] === "/flows/ticker/?t=SYX999" && gone[3] === "#s=SYX999" && after[0] !== null && after[1] === false && after[2].includes("s=" + after[0]), "address: a name without a light is answered in words, until another is chosen: " + JSON.stringify([gone, after]));
  if (errors.length) faults.push("address: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeSlow(browser, opts = {}) {
  const faults = [], routes = fieldRoutes(WORLD), wait = (ms) => new Promise((r) => setTimeout(r, ms)), { page, context, errors } = await openField(browser, { world: WORLD, hash: "#m=1170", over: { "/api/flows/lk": async (url) => { await wait(1300); return routes["/api/flows/lk"](url); } }, ...opts });
  await page.waitForTimeout(1500);
  await settle(page);
  const got = [(await state(page)).minute, await page.evaluate(() => location.hash), await text(page, "fldStamp")];
  if (!(got[0] === 1170 && got[1] === "#m=1170" && /^Replay of Dec 21/.test(got[2]))) faults.push("slow: a shared minute outlives live prices that come late: " + JSON.stringify(got));
  if (errors.length) faults.push("slow: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeMorning(browser, opts = {}) {
  const world = { ...WORLD, alerts: { ...WORLD.night, key: "live:alerts", session: WORLD.night.sessionDate } }, faults = [], { page, context, errors } = await openField(browser, { world, hash: "#m=1170", ...opts });
  await page.waitForTimeout(300);
  const got = [await page.evaluate(() => document.getElementById("fldTime").checkVisibility()), await text(page, "fldNotes"), await text(page, "fldStamp"), (await state(page)).minute];
  if (got[0] || got[1] !== "No flagged windows to replay." || !/ names read at 23:16 TRT, Dec 21$/.test(got[2].replace(/\. \d+ others dim$/, "")) || got[3] !== null) faults.push("morning: last night's windows are not replayed under today's prices: " + JSON.stringify(got));
  if (errors.length) faults.push("morning: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeHub(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, hash: "#m=1220", ...opts }), faults = [], HUB = ["SPX", "SPXW", "SPY", "QQQ", "IWM"], own = AL.rows.filter((r) => HUB.includes(r.t)).map((r) => ({ p: r.prem, age: (1220 - minuteOf(r.spanStart)) / 10 })).filter((r) => r.age >= 0 && r.age < 1);
  await settle(page);
  const v = await page.evaluate(() => window.FlowsUI.field.view()), at = await shotOf(page), core = P.hub * Math.min(P.shapes.wide[0], P.shapes.wide[1]) * v.s, x = v.ox - v.x * v.s, y = v.oy - v.y * v.s, ring = [];
  for (let r = core * 0.9; r < core * 2.2; r += 0.5) { const seen = Array.from({ length: 60 }, (_, k) => { const c = at(x + Math.cos(k / 60 * 2 * Math.PI) * r, y + Math.sin(k / 60 * 2 * Math.PI) * r, 0.5); return Math.max(...c); }); ring.push([r, median(seen)]); }
  const base = median(ring.map((q) => q[1])), peaks = ring.filter(([r, q], k) => q > base + 14 && r > core * 1.035 && ring.slice(Math.max(0, k - 5), k + 6).every(([, o]) => o <= q)).filter(([r], k, all_) => k === 0 || r - all_[k - 1][0] > 1.5).map((q) => q[0]), lit = await page.evaluate(() => window.FlowsUI.field.flares().filter((f) => f.i >= 0 && f.age > 0.85).map((f) => [f.key, f.r])), left = own.reduce((a, r) => a + r.p * (1 - r.age), 0);
  if (own.length < 4 || peaks.length !== 1) faults.push("hub: the index windows of ten minutes are one ring around the market: " + own.length + " windows, rings at " + peaks.map((r) => r.toFixed(1)) + ", the market ends at " + core.toFixed(1));
  const near_ = lit.map(([key, r]) => [AL.rows.find((q) => q.oc + "|" + q.spanStart === key), r]).filter(([q, r]) => q && r > 5.5)[0];
  if (near_ && peaks.length === 1) { const want = Math.sqrt((core * 1.02) ** 2 + near_[1] ** 2 * left / near_[0].prem); if (Math.abs(peaks[0] - want) > 2.4) faults.push("hub: and the area it adds is the premium that is left of them: " + peaks[0].toFixed(1) + " " + want.toFixed(1)); }
  if (errors.length) faults.push("hub: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeRing(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, width: 390, height: 844, touch: true, dpr: 2, ...opts }), faults = [], L = await lights(page), small = P.t.map((t, i) => i).filter((i) => LIVE.has(P.t[i]) && L[i].r < 5 && L[i].glow === 0 && LEAF.pairs.filter(([a, b]) => (a === i || b === i) && Math.hypot(L[a].x - L[b].x, L[a].y - L[b].y) < 28).length >= 2).slice(0, 7);
  for (const i of small) {
    await goHash(page, "#s=" + P.t[i]);
    const put = await page.evaluate(() => window.FlowsUI.field.labels()), over = put.filter((a) => a.i !== i && a.kind === "name" && Math.max(a.x, Math.min(L[i].x, a.x + a.w)) - L[i].x < L[i].r + 5 && L[i].x - Math.min(a.x + a.w, Math.max(L[i].x, a.x)) < L[i].r + 5 && Math.abs(Math.max(a.y, Math.min(L[i].y, a.y + a.h)) - L[i].y) < L[i].r + 5);
    if (over.length) faults.push("ring: no name lies over the light in hand: " + P.t[i] + " under " + over.map((a) => a.text));
  }
  if (small.length < 4) faults.push("ring: the trial has too few small lights with partners beside them: " + small.length);
  if (errors.length) faults.push("ring: page error " + errors[0]);
  await context.close();
  return faults;
}

const crowdWorld = (t) => {
  const { fields, rows } = WORLD.strips, at = (f) => fields.indexOf(f), set = (row, by) => { const out = row.slice(), prev = row[at("prev")]; out[at("px")] = Number((prev * (1 + by)).toFixed(2)); out[at("chg")] = Number((out[at("px")] / prev - 1).toFixed(6)); return out; };
  return { ...WORLD, strips: { ...WORLD.strips, rows: Object.fromEntries(Object.entries(rows).map(([n, r]) => [n, set(r, n === t ? Math.exp(-2.6 * cell("sig", t)) - 1 : r[at("chg")] * 0.6)])) } };
};

async function judgeTold(browser, opts = {}) {
  const faults = [];
  for (const t of ["SYJ120", "SYF177", "SYA146"]) {
    const { page, context, errors } = await openField(browser, { world: crowdWorld(t), width: 390, height: 844, touch: true, dpr: 2, ...opts });
    await settle(page);
    const said = await text(page, "fldSaid"), named = await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "name").map((l) => l.text));
    if (!said.includes("; " + t + " went furthest, " + MINUS + "2.6.") || !named.includes(t)) faults.push("told: the name the sentence gives has its name on the map, in a crowd too: " + t + " | " + said + " | " + named);
    if (errors.length) faults.push("told: page error " + errors[0]);
    await context.close();
  }
  return faults;
}

async function judgeNote(browser, opts = {}) {
  const bare = { ...WORLD, relations: { ...WORLD.relations, p: WORLD.relations.p.map(() => []), a: undefined, groups: [], g: WORLD.relations.g.map(() => -1) } }, faults = [], { page, context, errors } = await openField(browser, { world: bare, width: 390, height: 844, touch: true, dpr: 2, hash: "#z=5", ...opts });
  await settle(page);
  const under = async () => { const [who, v] = await page.evaluate((names) => { const F = window.FlowsUI.field; return [names.map((t) => F.light(t)).filter((l) => l && l.glow > 0.2).sort((a, b) => b.r - a.r)[0], F.view()]; }, buildField(bare).t); return [v.x + (who.x - v.ox - (70 - v.ox)) / v.s, v.y + (who.y - v.oy - (12 - v.oy)) / v.s, who.r]; }, [cx, cy, r] = await under();
  await goHash(page, "#z=5&c=" + cx.toFixed(0) + "," + cy.toFixed(0));
  const note = await page.evaluate(() => { const n = document.getElementById("fldNotes"), s = n.querySelector("span"), q = document.createRange(); q.selectNodeContents(s); const b = q.getBoundingClientRect(), ink = getComputedStyle(s).color.match(/[\d.]+/g).map(Number); s.style.color = "transparent"; return { said: n.textContent, ink, box: { x: b.x, y: b.y, width: b.width, height: b.height } }; });
  const { data, info } = await sharp(await page.screenshot({ clip: note.box })).raw().toBuffer({ resolveWithObject: true }), lin = (v) => { const u = v / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; }, L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]), a = note.ink[3] === undefined ? 1 : note.ink[3];
  let least = Infinity;
  for (let q = 0; q < info.width * info.height; q++) { const p = [0, 1, 2].map((c) => data[q * info.channels + c]), on = L(p.map((v, c) => note.ink[c] * a + v * (1 - a))), off = L(p); least = Math.min(least, (Math.max(on, off) + 0.05) / (Math.min(on, off) + 0.05)); }
  if (!note.said.startsWith("Placed by sector: ") || !(r > 8) || !(least >= 4.5)) faults.push("note: a note is read over any light that passes under it: " + note.said + " " + [r.toFixed(1), least.toFixed(2)]);
  if (errors.length) faults.push("note: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeBell(browser, opts = {}) {
  const late = "2026-12-21T21:16:00Z", world = { ...WORLD, strips: { ...WORLD.strips, fresh: { ...WORLD.strips.fresh, readAt: late, vendorAt: late } } }, faults = [], { page, context, errors } = await openField(browser, { world, hash: "#s=" + WORLD.roster[3], ...opts });
  await settle(page);
  const got = [await text(page, "fldStamp"), await text(page, "fldClock"), await text(page, "fldDay"), await page.evaluate(() => document.querySelector("#fldPeek .fld-pk-p small").textContent)];
  if (!/^\d+ names read after the close of Dec 21/.test(got[0]) || got[1] !== "Close" || got[2] !== "Dec 21" || got[3] !== "after the close") faults.push("bell: a read after the bell is said so in the stamp, the bar and the hand, never with a time of the next day: " + JSON.stringify(got));
  if (errors.length) faults.push("bell: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeFew(browser, opts = {}) {
  const faults = [], id = "reports", { page, context, errors } = await openField(browser, { world: WORLD, width: 390, height: 844, touch: true, dpr: 2, hash: "#lens=reports", ...opts });
  await settle(page);
  const pressed = await page.evaluate(() => { const F = window.FlowsUI.field, l = F.labels().filter((q) => q.kind === "group"), p = document.getElementById("fldPlane"), r = p.getBoundingClientRect(); return l.map((q) => [q.k, r.left + q.x + q.w / 2, r.top + q.y + q.h / 2]); }), few = pressed.map(([k, x, y]) => ({ k, x, y, own: P.t.filter((_, i) => P.g[i] === k) })).sort((a, b) => a.own.length - b.own.length)[0];
  await page.touchscreen.tap(few.x, few.y);
  await page.waitForTimeout(1400);
  await settle(page);
  const names = await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "name").map((l) => l.text.split(" ")[0])), lost = few.own.filter((t) => !names.includes(t)), note = await text(page, "fldNotes");
  if (few.own.length > 9 || !/ and peers: median /.test(note) || lost.length) faults.push("few: a tap on a small group's name says each of its names on the map: " + JSON.stringify([few.own, lost, note, id]));
  if (errors.length) faults.push("few: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeSectors(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], seen = [];
  for (const z of [1, 1.9, 2.05, 2.2, 2.3, 2.4, 2.5]) {
    if (z > 1) await goHash(page, "#z=" + z);
    const own = (await page.evaluate(() => window.FlowsUI.field.labels())).filter((l) => l.kind === "sector"), at = await shotOf(page);
    seen.push([z, own.length, own.length ? median(own.map((l) => { let most = 0; for (let x = l.x; x < l.x + l.w; x += 1) for (let y = l.y; y < l.y + l.h; y += 1) most = Math.max(most, lum(at(x, y, 0.5))); return most; })) : 0]);
  }
  if (seen[0][1] !== 11 || seen.some(([, n, b]) => n > 0 && b < seen[0][2] * 0.5)) faults.push("sectors: a sector's name is drawn to be read, or not at all: " + seen.map(([z, n, b]) => z + ":" + n + ":" + b.toFixed(0)));
  if (errors.length) faults.push("sectors: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeGroups(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, hash: "#v=list", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  let lead = null;
  for (const id of ["move", "premium"]) {
    if (id !== "move") await lens(page, id);
    await page.waitForTimeout(250);
    const got = await page.evaluate(() => { const own = [...document.querySelectorAll("#fldTop .lx-tr:not(.lx-th)")].filter((r) => r.checkVisibility()); return { title: document.getElementById("fldTopT").textContent, rows: own.map((r) => [...r.querySelectorAll(".lx-tc")].map((c) => c.textContent)) }; });
    const all_ = P.groups.map((g, k) => { const own = P.t.map((_, i) => i).filter((i) => P.g[i] === k), at = own.filter((i) => !Number.isNaN(truth(id, P.t[i]))), by = at.slice().sort((a, b) => (cell("mcap", P.t[b]) || 0) - (cell("mcap", P.t[a]) || 0) || a - b).slice(0, 2); return { k, v: median(at.map((i) => truth(id, P.t[i]))), n: at.length, of: own.length, name: by.map((i) => P.t[i]).join(", ") }; }).filter((g) => g.n >= 3 && (g.n >= 5 || g.n * 2 >= g.of)).sort((a, b) => Math.abs(b.v) - Math.abs(a.v) || b.n - a.n);
    const dp = id === "move" ? 1 : 0, sign = (v) => { const q = (Math.floor(Math.abs(v) * 10 ** dp + 0.5) / 10 ** dp).toFixed(dp); return Number(q) === 0 ? null : (v > 0 ? "+" : MINUS) + q; };
    lead = { ...all_.find((g) => g.name === got.rows[0][0]), sign };
    say(got.title === "Groups" && got.rows.length >= Math.min(all_.length, 6) && got.rows.every((r, k) => { const g = all_.find((q) => q.name === r[0]); return g && Math.abs(Math.abs(g.v) - Math.abs(all_[k].v)) < 1e-9 && r[1] === (g.n < g.of ? whole(g.n) + " of " + whole(g.of) : whole(g.of) + " names") && (sign(g.v) === null || r[2] === sign(g.v)); }), "groups: beside the list in " + id + " are the groups, the furthest median first, each with the names it has read: " + JSON.stringify(got.rows.slice(0, 5)) + " | " + all_.slice(0, 5).map((g) => g.name + " " + g.n + "/" + g.of + " " + g.v.toFixed(3)));
  }
  await page.evaluate(() => [...document.querySelectorAll("#fldTop .lx-tr:not(.lx-th)")].find((r) => r.checkVisibility()).querySelector(".lx-go").click());
  await page.waitForTimeout(900);
  await settle(page);
  const s = await state(page), box = await page.evaluate(() => { const v = window.FlowsUI.field.view(); return [v.W, v.H]; }), L = await lights(page), own = L.filter((_, i) => P.g[i] === lead.k), rest = L.filter((_, i) => P.g[i] !== lead.k), dimmest = median(own.map((l) => l.alpha)), loudest = Math.max(...rest.map((l) => l.alpha)), note = await text(page, "fldNotes");
  say(s.view === "map" && s.cam.z >= 2.9 && own.every((l) => l.x > 0 && l.y > 0 && l.x < box[0] && l.y < box[1]), "groups: a press shows the group whole on the map: " + JSON.stringify([s.view, s.cam.z, lead.name, own.length]));
  say(dimmest > loudest * 1.2, "groups: and its lights stand out from all the others: " + [dimmest.toFixed(2), loudest.toFixed(2)]);
  say(note === lead.name + " and peers: median " + lead.sign(lead.v) + ", " + (lead.n < lead.of ? whole(lead.n) + " of " + whole(lead.of) + " read" : whole(lead.of) + " names") + ".", "groups: a line on the map says which group it is and where it stands: " + note);
  await goHash(page, "#lens=premium&z=1&c=0,0");
  await page.waitForTimeout(300);
  await settle(page);
  say(await page.evaluate(() => { const b = document.getElementById("fldAll"), open = !b.disabled; b.click(); return open; }), "groups: a lit group has its way back from the whole field too");
  await page.waitForTimeout(900);
  await settle(page);
  say((await text(page, "fldNotes")) === "" && Math.max(...(await lights(page)).filter((_, i) => P.g[i] !== lead.k).map((l) => l.alpha)) > 0.9, "groups: the whole field lets the group go: " + (await text(page, "fldNotes")));
  if (errors.length) faults.push("groups: page error " + errors[0]);
  await context.close();
  const small = await openField(browser, { world: WORLD, hash: "#v=list", width: 1024, height: 768, ...opts });
  await small.page.waitForTimeout(300);
  const past = await small.page.evaluate(() => { const host = document.getElementById("fldTop"), pad = parseFloat(getComputedStyle(host).paddingRight), edge = host.getBoundingClientRect().right - pad; return [...host.querySelectorAll(".lx-tr:not(.lx-th)")].filter((r) => r.checkVisibility()).map((r) => [r.textContent, r.lastElementChild.getBoundingClientRect().right - edge]); });
  await small.context.close();
  say(past.length > 4 && past.every((q) => q[1] < 0.6), "groups: on a small window too the median stands whole inside the pane: " + JSON.stringify(past.slice(0, 3)));
  return faults;
}

async function judgeGlow(browser, opts = {}) {
  const { page, context } = await openField(browser, { world: WORLD, ...opts }), got = await page.evaluate(() => {
    const host = document.createElement("div"), n = 14, PAINT = window.FlowsUI.fieldPaint, p = PAINT.make(host, "2d", () => {}), at = Array.from({ length: n }, (_, k) => [100 + Math.cos(k / n * 2 * Math.PI) * 18, 100 + Math.sin(k / n * 2 * Math.PI) * 18]), rgb = [0.5, 0.36, 0.2], f = (own) => Float32Array.from({ length: n }, () => own);
    p.canvas.width = p.canvas.height = 200;
    p.paint({ view: { W: 200, H: 200, k: 1, s: 1, toX: (x) => x, toY: (y) => y }, dpr: 1, spot: { x: at.map((q) => q[0]), y: at.map((q) => q[1]) }, n, min: 1, rgb: Float32Array.from({ length: n * 3 }, (_, q) => rgb[q % 3]), glow: f(1), alpha: f(1), rad: f(10), ring: f(0), look: 1, ties: null, discs: [] });
    const c = p.read(100, 100, 1), H = PAINT.reachOf(10, 1), one = PAINT.HALO_GAIN * PAINT.haloAt(18 / H);
    return { c, rgb, one, n };
  });
  await context.close();
  const a = got.c[3] / 255, seen = got.c.slice(0, 3).map((v) => v / 255 * a), want = got.rgb.map((v) => 1 - (1 - v * got.one) ** got.n), sum = got.rgb.map((v) => v * got.one * got.n);
  return sum[0] > 1.2 && seen.every((v, k) => Math.abs(v - want[k]) < 0.07) ? [] : ["glow: many lights close together add up and never burn to white: " + JSON.stringify([seen, want, sum].map((q) => q.map((v) => Number(v.toFixed(2)))))];
}

async function judgeKeys(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); }, sel = async () => (await state(page)).sel;
  await page.focus("#fldCur");
  await page.keyboard.press("ArrowRight");
  const first = await sel();
  await settle(page);
  const from = await lights(page);
  await page.keyboard.press("ArrowRight");
  const next = await sel();
  say(first !== null && next !== first && from[AT.get(next)].x > from[AT.get(first)].x, "keys: the first arrow takes the brightest, the next goes to its neighbour that way: " + [first, next]);
  const said = await page.evaluate(() => document.activeElement.getAttribute("aria-label"));
  say(said.startsWith(next + ", ") && /typical days|no move/.test(said), "keys: and the light in focus is read out: " + said);
  await page.keyboard.press("+");
  await settle(page);
  say((await state(page)).cam.z > 1.5, "keys: plus goes closer");
  await page.keyboard.press("Escape");
  await settle(page);
  say((await state(page)).cam.z === 1 && (await sel()) === next, "keys: Escape steps out first");
  const mid = (await lights(page))[AT.get(WORLD.roster[0])], box = await page.locator("#fldPlane").boundingBox();
  await page.mouse.move(box.x + mid.x, box.y + mid.y);
  await page.mouse.wheel(0, -400);
  await page.waitForTimeout(500);
  await settle(page);
  const after = (await lights(page))[AT.get(WORLD.roster[0])];
  say((await state(page)).cam.z > 1.3 && Math.hypot(after.x - mid.x, after.y - mid.y) < 40, "keys: the wheel goes in about the pointer: " + [(await state(page)).cam.z.toFixed(2), mid.x, after.x, mid.y, after.y].map((v) => Math.round(v * 100) / 100));
  if (errors.length) faults.push("keys: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeStill(browser, opts = {}) {
  const { page, context } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  await settle(page);
  const a = (await state(page)).paints;
  await page.waitForTimeout(1500);
  say((await state(page)).paints === a, "still: at rest nothing is painted: " + ((await state(page)).paints - a));
  const cost = await page.evaluate(() => { const F = window.FlowsUI.field, t0 = performance.now(); for (let k = 0; k < 30; k++) F.frame(); return (performance.now() - t0) / 30; });
  console.log("  a frame of 850 lights costs " + cost.toFixed(2) + " ms here");
  await context.close();
  const calm = await openField(browser, { world: WORLD, motion: false, ...opts });
  await calm.page.evaluate(() => document.getElementById("fldPlay").click());
  await calm.page.waitForTimeout(300);
  const s0 = await state(calm.page), p0 = s0.paints;
  await calm.page.waitForTimeout(250);
  say(s0.playing && (await state(calm.page)).paints - p0 <= 1, "still: a reader who asked for no motion gets steps");
  await calm.context.close();
  return faults;
}

async function judgePhone(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, width: 390, height: 844, touch: true, dpr: 2, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  faults.push(...await judgePlace(page), ...await judgeLabels(page), ...await judgePixels(page), ...await judgeHand(page, { phone: true }));
  const small = await page.evaluate(() => [...document.querySelectorAll("#fld button, #fld a[href]")].filter((b) => b.checkVisibility({ visibilityProperty: true }) && !b.closest("[inert]") && b.id !== "fldCur").map((b) => { const r = b.getBoundingClientRect(), y = r.top + r.height / 2, x = Math.min(innerWidth - 2, Math.max(2, r.left + r.width / 2)), hit = (dy) => { const el = document.elementFromPoint(x, y + dy); return el && (el === b || b.contains(el)); }; return [b.id || b.textContent.slice(0, 14), r.right > 4 && r.left < innerWidth - 4 && !(hit(-11) && hit(11))]; }).filter((q) => q[1]).map((q) => q[0]));
  say(small.length === 0, "phone: a target is under 24 px: " + small);
  const thumb = await page.evaluate(() => [...document.querySelectorAll("#fldChips .fld-chip, #fldPlay, .fld-tools .fld-sm, #fldInfoBtn")].filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => { const r = b.getBoundingClientRect(), y = r.top + r.height / 2, x = r.left + r.width / 2, hit = (dy) => { const el = document.elementFromPoint(x, y + dy); return el && (el === b || b.contains(el)); }; return [b.id || b.className + " " + b.textContent.slice(0, 8), x > 2 && x < innerWidth - 2 ? (hit(-21) ? 1 : 0) + (hit(21) ? 1 : 0) : null]; }).filter((q) => q[1] !== null));
  say(thumb.length >= 6 && thumb.every((q) => q[1] === 2), "phone: a thumb has 44 px on every control beside the map: " + thumb.map((q) => q.join(":")));
  say((await page.evaluate(() => { const m = document.getElementById("fldMap").getBoundingClientRect(); return m.height; })) > 330, "phone: the map keeps most of the screen");
  await goHash(page, "#lens=vol");
  faults.push(...(await judgeLabels(page)).map((f) => "in volatility, " + f));
  if (errors.length) faults.push("phone: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeAxe(page, where) {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => (await window.axe.run(document.querySelector("#flowsMain"), { rules: { region: { enabled: false } }, resultTypes: ["violations"] })).violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " " + (n.any[0] ? n.any[0].message.slice(0, 120) : "")).join(" | ")));
  return found.map((f) => "axe on " + where + ": " + f);
}
async function judgeCut(page, where) {
  const cut = await page.evaluate(() => [...document.querySelectorAll("#fld *")].filter((e) => e.childElementCount === 0 && e.textContent.trim() && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest(".visually-hidden")).filter((e) => { const r = e.getBoundingClientRect(); if (r.width < 1) return false; for (let p = e; p && p.id !== "fld"; p = p.parentElement) { const s = getComputedStyle(p), q = p.getBoundingClientRect(); if (s.textOverflow === "ellipsis" || /auto|scroll/.test(s.overflowX + s.overflowY)) return false; if (/hidden|clip/.test(s.overflowX) && (r.right > q.right + 1.5 || r.left < q.left - 1.5)) return true; if (/hidden|clip/.test(s.overflowY) && (r.bottom > q.bottom + 1.5 || r.top < q.top - 1.5)) return true; } return r.right > innerWidth + 1 || r.left < -1; }).map((e) => (e.id || e.className || e.tagName) + " " + e.textContent.trim().slice(0, 24)).slice(0, 6));
  return cut.length ? ["cut at " + where + ": " + cut.join(" | ")] : [];
}

const ONLY = process.env.FIELD_ONLY ? new RegExp(process.env.FIELD_ONLY) : null, wanted = (name) => !ONLY || ONLY.test(name);
const browser = await launch();
const rule = async (name, run) => { if (!wanted(name)) return; const t0 = Date.now(), out = await run(); console.log("  " + name + ": " + ((Date.now() - t0) / 1000).toFixed(1) + " s"); eq(out, [], name); };
try {
  if (mine(1)) {
    for (const [W, H, o] of [[2560, 1440, {}], [1440, 900, {}], [1440, 820, {}], [1024, 768, {}]]) await rule("WINDOW " + W + " by " + H, () => opened(all(judgePlace, judgeLabels, (page) => judgeCut(page, W), judgeHand, (page) => judgeAxe(page, W)), { width: W, height: H })(browser, o));
    await rule("PHONE", () => judgePhone(browser));
    await rule("SMALL PHONE", () => opened(all(judgePlace, (page) => judgeCut(page, 360), (page) => judgeAxe(page, 360)), { width: 360, height: 740, touch: true, dpr: 2 })(browser));
  }
  if (mine(2)) {
    await rule("LENSES", () => opened(async (page) => { const out = []; for (const id of LENSES) { if (id !== "move") await lens(page, id); out.push(...await judgeWords(page, id), ...await judgePixels(page, id), ...(await judgeLabels(page)).map((f) => "in " + id + ", " + f)); } return out; })(browser));
    await rule("LIST", () => judgeList(browser));
    await rule("GROUPS", () => judgeGroups(browser));
    await rule("ADDRESS", () => judgeAddress(browser));
    await rule("SLOW", () => judgeSlow(browser));
    await rule("MORNING", () => judgeMorning(browser));
    await rule("KEYS", () => judgeKeys(browser));
    await rule("THREADS", () => judgeThreads(browser));
    await rule("SHEET", () => judgeSheet(browser));
  }
  if (mine(3)) {
    await rule("REPLAY", () => judgeReplay(browser));
    await rule("RANK", () => judgeRank(browser));
    await rule("HUB", () => judgeHub(browser));
    await rule("RING", () => judgeRing(browser));
    await rule("GLOW", () => judgeGlow(browser));
    await rule("TOLD", () => judgeTold(browser));
    await rule("NOTE", () => judgeNote(browser));
    await rule("BELL", () => judgeBell(browser));
    await rule("FEW", () => judgeFew(browser));
    await rule("SECTORS", () => judgeSectors(browser));
    await rule("NIGHT", () => judgeNight(browser));
    await rule("STILL", () => judgeStill(browser));
    await rule("PAINTERS", async () => {
      const soft = await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), faults = [];
      try {
        const { page, context, errors } = await openField(soft, { world: WORLD, width: 1200, height: 760, hash: "#lens=vol" }), L = await lights(page), V = await page.evaluate(() => { const v = window.FlowsUI.field.view(); return [v.W, v.H]; }), spots = [];
        L.map((l, i) => ({ ...l, i })).filter((l) => l.x > 24 && l.y > 24 && l.x < V[0] - 24 && l.y < V[1] - 24).sort((a, b) => b.glow - a.glow || b.r - a.r).filter((l, k) => k < 40 || k % 19 === 0).forEach((l) => { spots.push([l.x, l.y]); if (l.r > 5) spots.push([l.x + l.r * 0.5, l.y]); });
        for (let k = 0; k < 60; k++) spots.push([30 + (k * 197) % (V[0] - 60), 30 + (k * 131) % (V[1] - 60)]);
        const read = () => page.evaluate((s) => s.map(([x, y]) => window.FlowsUI.field.read(x, y)), spots), flat = await read(), kind = await page.evaluate(() => window.FlowsUI.field.repaint("gl")), glow = await read(), gap = flat.map((c, k) => { const a = c[3] / 255; return Math.max(...[c[0] * a, c[1] * a, c[2] * a, c[3]].map((v, q) => Math.abs(v - glow[k][q]))); }).sort((a, b) => a - b), mid = gap[gap.length >> 1], high = gap[Math.floor(gap.length * 0.95)];
        if (kind !== "gl" || !(mid <= 4) || !(high <= 26)) faults.push("painters: both draw one picture: " + [kind, mid.toFixed(1), high.toFixed(1)]);
        const lost = await page.evaluate(async () => { const F = window.FlowsUI.field; F.repaint("gl"); document.querySelector("#fldPlane canvas").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext(); await new Promise((r) => setTimeout(r, 400)); return F.state().painter; });
        if (lost !== "2d" || errors.length) faults.push("painters: a lost context hands the map to the other: " + lost + " " + errors);
        await context.close();
      } finally { await soft.close(); }
      return faults;
    });
  }
  if (mine(4)) {
    await rule("RAIL", () => judgeRail(browser));
    await rule("HELD", () => judgeHeld(browser));
    await rule("REFRESH", () => judgeRefresh(browser));
    await rule("HOSTILE", async () => {
      const hostile = structuredClone(WORLD), bad = '<img src=x onerror="window.__owned=1">';
      hostile.names.nm = hostile.names.nm.map(() => bad);
      const { page, context } = await openField(browser, { world: hostile, hash: "#v=list&s=" + WORLD.roster[3] });
      await page.waitForTimeout(400);
      const out = await page.evaluate(() => [window.__owned === undefined, document.querySelectorAll("#fld img[src='x']").length, document.querySelector("#fldPeek .fld-pk-n").textContent.startsWith("<img")]);
      await context.close();
      return JSON.stringify(out) === "[true,0,true]" ? [] : ["hostile: a name is text everywhere: " + out];
    });
    await rule("FORCED COLOURS", async () => { const { page, context } = await openField(browser, { world: WORLD, forced: "active" }), s = await page.evaluate(() => [document.getElementById("fld").dataset.view, document.getElementById("fldList").checkVisibility()]); await context.close(); return s[0] === "list" && s[1] ? [] : ["forced: the list stands in for the map: " + s]; });
  }

  if (mine(5) || mine(4) || mine(2)) {
    const kindOf = (file) => (file.endsWith(".css") ? "assets/css/" : "assets/js/"), planted = async (file, edits, judge) => { const body = applyTransforms(fs.readFileSync(path.join(ROOT, kindOf(file), file), "utf8"), edits, file); return judge(browser, { serve: (p) => (p === "/" + kindOf(file) + file ? body : null) }); };
    const inLens = (...ids) => opened(async (p) => { const out = []; for (const id of ids) { await lens(p, id); out.push(...await judgeWords(p, id), ...await judgePixels(p, id), ...await judgeLabels(p)); } return out; });
    const move = opened(all((p) => judgeWords(p, "move"), (p) => judgePixels(p, "move"))), place = opened(judgePlace), labels = opened(judgeLabels), hand = opened(judgeHand), phone = opened(async (p) => judgeHand(p, { phone: true }), { width: 390, height: 844, touch: true, dpr: 2 });
    const wrong = [
      ["an older figure drawn like a quiet one", "flows-field.js", [["st === HELD ? 0.2 : 0.14", "st === HELD ? 0.5 : 0.5"], ["t.ring[i] = st === READ && !(sized && !(S.m.prem[i] > 0)) ? 0 : 1;", "t.ring[i] = 0;"]], move, /dimmer than any/],
      ["an older figure in its own colour", "flows-field.js", [["tint(lens, st === READ ? R.values[i] : NaN, t.rgb, i * 3)", "tint(lens, st === READ ? R.values[i] : R.past[i], t.rgb, i * 3)"]], move, /only a light past the line/],
      ["red for up", "flows-field.js", [["(v > 0 ? S.ink.up : S.ink.down)", "(v > 0 ? S.ink.down : S.ink.up)"]], move, /side of zero/],
      ["two hundred lights at once", "flows-field-model.js", [["lo: -3, hi: 3, line: 1,", "lo: -3, hi: 3, line: 0.05,"]], move, /key counts|far brighter/],
      ["a count of names not read", "flows-field-read.js", [["if (state[i] !== READ) { count[state[i] === HELD ? \"held\" : \"none\"]++; continue; }", "if (state[i] === NONE) { count.none++; continue; }"]], move, /sentence counts|key counts/],
      ["a read of minutes ago called live", "flows-field.js", [["UI.rt.feeds(\"px\") ? S.clock : null, now, ", "UI.rt.feeds(\"px\") ? S.clock : S.clock, now, "]], move, /stamp says/],
      ["a map that shifts under the choice", "flows-field.js", [["    peek();\n    if (i >= 0) { S.want", "    peek();\n    S.fit = { ...S.fit, ox: S.fit.ox - (i >= 0 ? 60 : 0) };\n    if (i >= 0) { S.want"]], hand, /moves nothing/],
      ["the hand laid over the map", "flows-field.css", [[".flows-body[data-lux=\"1\"] .fld-lane { grid-area: lane;", ".flows-body[data-lux=\"1\"] .fld-lane { grid-area: map; z-index: 5; width: 300px; justify-self: end;"]], hand, /lane of its own|moves nothing/],
      ["the names it moves against left out", "flows-field.js", [["against: f.against[i].map((p) => near(p, -1))", "against: []"]], hand, /moves against/],
      ["partners said to stand near that do not", "flows-field-read.js", [["by = own.filter((j) => near.has(j)).length;", "by = own.length;"]], hand, /stand near it/],
      ["a shared minute lost when live prices come late", "flows-field.js", [["S.due = S.session ? null : o.m;", "S.due = null;"]], judgeSlow, /outlives live prices/],
      ["last night's windows in this morning's bar", "flows-field.js", [["sent, S.m.day), S.m.day), day =", "sent, S.m.day)), day ="]], judgeMorning, /not replayed under today's/],
      ["a ring for every index window", "flows-field.js", [["    if (hub) out.push({ x: 0, y: 0, r: round, w: 2.2, rgb: leanInk(hub.lean), a: Math.pow(1 - hub.age, 1.4) });", "    for (const e of live.filter((q) => q.r.i < 0 && q.r.hub)) out.push({ x: 0, y: 0, r: Math.sqrt(core * core + flareR(e.r.p) ** 2 * 4 * (1 - Math.pow(1 - e.age, 3))), w: 2.2, rgb: leanInk(M.leanOf(e.r)), a: Math.pow(1 - e.age, 1.4) });"]], judgeHub, /one ring around the market/],
      ["a partner's name over the light in hand", "flows-field-ink.js", [["if (i !== S.sel && !(look.glow[i] > 0.02 && r > 1.6) && r < 6) continue;", "if (!(look.glow[i] > 0.02 && r > 1.6) && r < 6) continue;"]], judgeRing, /over the light in hand/],
      ["lights that add up to white", "flows-field-paint.js", [["x.globalCompositeOperation = \"screen\";", "x.globalCompositeOperation = \"lighter\";"]], judgeGlow, /never burn to white/],
      ["half a ranking where a whole one fits", "flows-field-panels.js", [["Math.max(most >> 1, most - both[1].length)", "most >> 1"]], judgeList, /fills the ranking/],
      ["grey figures without their day on a phone", "flows-field.js", [["Q.restSaid(R, S.view === \"list\")", "Q.restSaid(R, false)"]], judgeList, /grey figures have their day/],
      ["a partner cut at the pane's edge", "flows-field-panels.js", [["m.kins.toggleAttribute(\"data-more\", m.kins.scrollWidth > m.kins.clientWidth + 1)", "m.kins.toggleAttribute(\"data-more\", false)"]], phone, /fades and is not cut/],
      ["the partners' move left off the phone", "flows-field.css", [[".fld-pk-s > :not(.fld-pk-k)) { display: none; }", ".fld-pk-s) { display: none; }"]], phone, /how its partners moved/],
      ["the furthest name left off the map", "flows-field.js", [["S.told = S.filter ? -1 : Q.furthest(R);", "S.told = -1;"]], judgeTold, /in a crowd too/],
      ["a note laid bare over the lights", "flows-field.css", [[":is(.fld-notes, .fld-idea) { border-radius: var(--lx-r-cell); background: color-mix(in srgb, var(--ground-base) 88%, transparent); }", ".fld-notes { opacity: 1; }"]], judgeNote, /read over any light/],
      ["a sector's name left as a ghost", "flows-field-ink.js", [["GHOST = 0.6,", "GHOST = 0.02,"]], judgeSectors, /to be read, or not at all/],
      ["groups in the order of the map", "flows-field-read.js", [["const listed = (R) => judged(R).sort(order(R.lens));", "const listed = (R) => judged(R);"]], judgeGroups, /furthest median first/],
      ["a name between its own light and a brighter one", "flows-field-ink.js", [[", lit: look.glow[i] > 0.05 }", " }"]], inLens("vol", "reports"), /light that is not its own/],
      ["a group's median cut at the pane's edge", "flows-field-panels.js", [["min: 96, w: \"minmax(96px, 1fr)\"", "min: 130, w: \"minmax(130px, 1fr)\""], ["min: 58, p: 1 }", "min: 58 }"]], judgeGroups, /stands whole inside the pane/],
      ["a pressed group lost in the crowd", "flows-field.js", [["S.group >= 0 ? new Set(f.groups[S.group].m) : null, sized", "null, sized"]], judgeGroups, /stand out from all the others/],
      ["a lit group without its way back", "flows-field.js", [[" && Math.abs(S.cam.y) < 1 && S.group < 0);", " && Math.abs(S.cam.y) < 1);"]], judgeGroups, /its way back/],
      ["a group's line left behind", "flows-field.js", [["const whole = () => { leave(); fly(", "const whole = () => { fly("]], judgeGroups, /lets the group go/],
      ["a group's press that shows another place", "flows-field.js", [["ring(k); if (to) fly(to); };", "ring(k); };"]], judgeGroups, /group whole on the map/],
      ["a bar without its day", "flows-field.js", [["day: F.day(S.session.day) }", "day: \"\" }"]], judgeReplay, /which day it holds/],
      ["an index said to be read in the middle", "flows-field.js", [["hub: S.small ? M.HUB_FUNDS.slice(0, 1) : M.HUB_FUNDS", "hub: M.HUB_NAMES"]], judgeAddress, /only where its figure stands/],
      ["the phone's hand over the map", "flows-field.css", [["grid-row: key / chips;", "grid-row: map / chips;"]], phone, /lane|moves nothing/],
      ["chips a thumb misses", "flows-field.css", [["\"chips\" 44px", "\"chips\" 34px"]], judgePhone, /44 px on every control/],
      ["a page wider than the phone", "flows-field.css", [[".flows-main > #fldStatus { width: 1px; }", ".flows-main > #fldStatus { width: 100%; }"]], phone, /no wider than the phone/],
      ["the field drawn upside down", "flows-field-model.js", [["toY: (y) => fit.oy + (y - cam.y) * s,", "toY: (y) => fit.oy - (y - cam.y) * s,"]], place, /place/],
      ["the brightest light left without its name", "flows-field-ink.js", [["stars.forEach((i, k) => items.push(k > told.length ? ticker(i) : { ...ticker(i), must: true }));", ""], ["if (i === S.sel || i === S.hover || stars.includes(i) ||", "if (i === S.sel || i === S.hover || look.glow[i] > 0.5 ||"]], labels, /brightest light/],
      ["labels laid without looking", "flows-field-model.js", [["r.x + r.w > W - ex || r.y + r.h > H - ey || hits(r, it, over)) continue;", "r.x + r.w > W - ex || r.y + r.h > H - ey) continue;"]], labels, /meet|control/],
      ["a refresh that waits for silence", "flows-field-read.js", [["let due = false;\n    return () => { if (due) return; due = true; later(() => { due = false; run(); }, ms); };", "let timer = 0;\n    return () => { clearTimeout(timer); timer = setTimeout(run, ms); };"]], judgeRail, /still reaches the reader/],
      ["a hand made new at every price", "flows-field-panels.js", [["if (!made || made.t !== o.t) made = build(o);", "made = build(o);"]], judgeRail, /keeps its own buttons/],
      ["a failed refresh that wipes the map", "flows-field.js", [["if (again) { S.faults.map = \"failed\"; notes(); return; }", ""]], judgeRefresh, /leaves the map/],
      ["a failed read left silent", "flows-field.js", [["box.hidden = !own.length;\n    if (S.fit)", "box.hidden = true;\n    if (S.fit)"]], judgeRefresh, /says so/],
      ["the close shown in the night's replay", "flows-field-read.js", [["own = rep ? (on ? rep : null)", "own = rep ? (on ? rep : m.past)"]], judgeNight, /no figure and no colour/],
      ["a small group with a name left out", "flows-field-ink.js", [["    few.forEach((i) => items.push({ ...ticker(i), must: true }));\n", ""]], judgeFew, /each of its names/],
      ["a hand that gives a time of the next day", "flows-field.js", [["(Q.rung(S.m, bell()) ? \"after the close\" : F.time(S.m.readAt))", "F.time(S.m.readAt)"]], judgeBell, /after the bell/],
      ["a stamp that is not told the close", "flows-field.js", [["now, bell()), said =", "now), said ="]], judgeBell, /after the bell/],
      ["a finished session given a time of the next day", "flows-field-panels.js", [["o.minute === null && session.end >= session.close ? \"Close\" : F.tick(m) + \" TRT\"", "F.tick(m) + \" TRT\""]], judgeNight, /stands at its close/],
      ["a bar that ends at the bell", "flows-field-model.js", [["stop = Math.max(close, window),", "stop = close,"]], judgeNight, /past the bell/],
      ["a counter ahead of the clock", "flows-field.js", [["said: Q.windowsSaid(S.session, S.windows, S.minute, BRIEF.matches)", "said: Q.windowsSaid(S.session, S.windows, null, BRIEF.matches)"]], judgeReplay, /so far/],
      ["a replay that ends on its last read", "flows-field.js", [["const to = m === null || m >= S.session.end - 0.01 ? null : Math.max(m, S.session.open)", "const to = m === null ? null : Math.max(Math.min(m, S.session.end - 0.02), S.session.open)"]], judgeReplay, /resting view/],
      ["the list in the order of its letters", "flows-field-panels.js", [["return p && q ? (y - x) * way || o.cap[b.i] - o.cap[a.i] || a.i - b.i :", "return p && q ? a.i - b.i :"]], judgeList, /largest figure first/],
      ["the address forgets the name", "flows-field.js", [["s: S.sel >= 0 ? S.field.t[S.sel] : S.want || null,", "s: null,"]], judgeAddress, /written as they were read/],
      ["a loop that never rests", "flows-field.js", [["if (jobs.size) wake();\n  }", "wake();\n  }"]], judgeStill, /nothing is painted/],
      ["the ranking the wrong way round", "flows-field-model.js", [["(values[b] - values[a]) * way || size[b] - size[a]", "(values[a] - values[b]) * way || size[b] - size[a]"]], move, /listed in order/],
      ["a status that speaks at every price", "flows-field.js", [["    wait(null);\n    notes();", "    wait(null);\n    tell();\n    notes();"]], judgeRail, /read aloud/],
      ["groups inside the line named on the map", "flows-field-read.js", [["listed(R).filter((g) => past(R, g.v))", "listed(R)"]], move, /past the line/],
      ["how many were read left off the map", "flows-field.js", [["part: Q.part(g, S.small)", "part: \"\""]], inLens("flow"), /with how many were read/],
      ["a group's name far from its lights", "flows-field-ink.js", [["for (const gap of [6, 14, 24, 36])", "for (const gap of [66, 80, 94])"]], inLens("premium", "dealers"), /middle of its own lights/],
      ["the furthest lights burnt to white", "flows-field.js", [["SIDE_HOT = 0.35", "SIDE_HOT = 1"]], move, /colour of their side/],
      ["a line over the market's figures", "flows-field-model.js", [["if (!(a > 0) || d <= 0) return", "if (a >= 0) return"]], judgeThreads, /never over its figures/],
      ["opposites said to be apart on a night without any", "flows-field.js", [["(t && t.apart > 0 ? \"Names that move against each other are kept apart. \" : \"\")", "\"Names that move against each other are kept apart. \""]], judgeSheet, /only where the night knows/],
      ["the resting view read aloud over a shared minute", "flows-field.js", [["begun = true; obey(true); dawn();", "begun = true; tell(\"The field: \"); obey(true); dawn();"], [" tell(\"The field: \" + Q.names(S.field.n) + \". \"); wake();", " wake();"], ["else keep(); tell(); }", "else keep(); }"]], judgeReplay, /read aloud is what is shown/],
      ["a name without any figure called older", "flows-field-panels.js", [["const old = rows.filter((r) => R.state[r.i] === Q.HELD).length;", "const old = rows.filter((r) => R.state[r.i] !== Q.READ).length;"]], judgeList, /only a name that has an older figure/],
      ["a note about one name kept beside another", "flows-field.js", [["if (i >= 0) { S.want = null; notes(); label(i); }", "if (i >= 0) label(i);"]], judgeAddress, /answered in words/],
      ["a place among another minute's names", "flows-field.js", [["S.reads.clear(); S.ranks.clear();", "S.reads.clear();"]], judgeRank, /same minute's names/],
      ["the header note unwired on the names list", "flows-field-panels.js", [["label: \"Names furthest out\", key: (r) => (r.band === undefined ? r.t : \"b\" + r.band), fill: [24, 30], note: since,", "label: \"Names furthest out\", key: (r) => (r.band === undefined ? r.t : \"b\" + r.band), fill: [24, 30],"]], judgeHeld, /told in the header/],
    ];
    let held = 0;
    const seat = (k) => [5, 4, 2, 5, 5][k % 5];
    for (const [k, [name, file, edits, judge, expect]] of wrong.entries()) {
      if (!wanted(name) || !mine(seat(k))) continue;
      held++;
      const t0 = Date.now(), out = await planted(file, edits, judge).catch((error) => ["threw: " + String(error && error.message || error).split("\n")[0]]);
      ok(out.length > 0 && out.some((f) => expect.test(f)), "PLANTED: " + name + " is caught: " + (out[0] || "nothing"));
      console.log("  planted " + name + ": " + ((Date.now() - t0) / 1000).toFixed(1) + " s");
    }
    console.log("  " + held + " of " + wrong.length + " planted wrong builds of the page run, each caught");
  }
} finally {
  await browser.close();
}

console.log("\u2713 flows-field-render" + (PART[1] > 1 ? " (part " + PART[0] + " of " + PART[1] + ")" : "") + ": " + checks + " assertions passed");
