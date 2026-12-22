import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { buildField, readField } from "../shared/flows-field-layout.js";
import * as RT from "../shared/flows-rt.js";
import { launch } from "./lib/browser.mjs";
import { DAY, NIGHT, NOW, entry, fieldWorld, openField } from "./lib/field-world.mjs";
import { advance, flick, installClock, restoreClock } from "./lib/virtual-clock.mjs";
import { applyTransforms } from "./truth/mutants.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const AXE = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const PART = ((process.argv.find((a) => a.startsWith("--part=")) || "--part=1/1").slice(7)).split("/").map(Number), mine = (k) => PART[1] === 1 || PART[0] === k;
const WORLD = fieldWorld(), P = buildField(WORLD), LEAF = readField(P), { universe: U, strips: ST, series: SE, alerts: AL } = WORLD;
const AT = new Map(P.t.map((t, i) => [t, i])), UNI = new Map(U.t.map((t, i) => [t, i])), LIVE = new Set(WORLD.roster), MINUS = "\u2212";
const LENSES = ["move", "flow", "vol", "premium", "dealers", "reports"];
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); checks++; };
const near = (a, b, e = 1e-6) => (Number.isNaN(a) && Number.isNaN(b)) || Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b));

const cell = (key, t) => { const v = U.cols[key][UNI.get(t)]; return v === null || v === undefined ? NaN : v / U.units[key][1]; };
const strip = (t, k) => { const v = ST.rows[t][ST.fields.indexOf(k)]; return v === null ? NaN : v; };
const premium = (t) => (LIVE.has(t) ? strip(t, "cp") + strip(t, "pp") : NaN);
function truth(lens, t) {
  const on = LIVE.has(t);
  if (lens === "move") return Math.log(1 + (on ? strip(t, "chg") : cell("chg", t))) / cell("sig", t);
  if (lens === "flow") return on ? Math.max(-1, Math.min(1, strip(t, "net") / premium(t))) : cell("tilt", t);
  if (lens === "reports") return cell("ed", t) - 1 >= 0 ? cell("ed", t) - 1 : NaN;
  return lens === "vol" ? cell("ivp", t) : lens === "premium" ? cell("vrp", t) * 100 : cell("gexAdv", t);
}
function extremes(id, count) {
  const own = P.t.map((t, i) => [truth(id, t), i, LEAF.r[i]]).filter(([v, i]) => !Number.isNaN(v) && ((id !== "move" && id !== "flow") || LIVE.has(P.t[i]))), way = id === "reports" ? -1 : 1, up = own.slice().sort((a, b) => (b[0] - a[0]) * way || b[2] - a[2] || a[1] - b[1]), dn = own.slice().sort((a, b) => a[0] - b[0] || b[2] - a[2] || a[1] - b[1]);
  return new Set((id === "vol" || id === "reports" ? up.slice(0, count) : [...up.slice(0, count / 2), ...dn.slice(0, count / 2)]).map((x) => x[1]));
}
const lights = (page) => page.evaluate((names) => names.map((t) => window.FlowsUI.field.light(t)), P.t);
const state = (page) => page.evaluate(() => window.FlowsUI.field.state());
const settle = async (page, ms = 6000) => { const end = Date.now() + ms; let was = -1, calm = 0; while (Date.now() < end && calm < 3) { const s = await state(page); calm = s.moving === 0 && s.paints === was ? calm + 1 : 0; was = s.paints; await page.waitForTimeout(60); } };
const goHash = async (page, text) => { await page.evaluate((h) => { location.hash = h; }, text); await page.waitForTimeout(40); await settle(page); };
const lens = async (page, id) => { await page.evaluate((k) => document.querySelectorAll(".fld-seg .ui-seg-i")[k].click(), LENSES.indexOf(id)); await settle(page); };
const footLight = async (page, sel) => {
  const box = await page.locator(sel).boundingBox(), shot = await page.screenshot({ clip: { x: box.x, y: box.y + box.height * 0.68, width: Math.min(box.width, 200), height: box.height * 0.1 } });
  return page.evaluate(async (b64) => { const img = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()), c = new OffscreenCanvas(img.width, img.height).getContext("2d"); c.drawImage(img, 0, 0); const d = c.getImageData(0, 0, img.width, img.height).data; let top = 0; for (let i = 0; i < d.length; i += 4) top = Math.max(top, Math.min(d[i], d[i + 1], d[i + 2])); return top; }, shot.toString("base64"));
};
const text = (page, id) => page.evaluate((x) => { const el = document.getElementById(x); return el ? el.textContent : null; }, id);

async function judgePlace(page, { W, H, touch = false }) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, L = await lights(page), shape = W / H >= 1 ? "wide" : "tall", spot = LEAF[shape], n = P.n, min = touch ? 1.05 : 1.35;
  if (L.some((l) => l === null)) return ["place: a name of the payload has no light"];
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) { if (spot.x[i] < spot.x[a]) a = i; if (spot.x[i] > spot.x[b]) b = i; }
  const s = (L[b].x - L[a].x) / (spot.x[b] - spot.x[a]), ox = L[a].x - spot.x[a] * s, oy = L[a].y - spot.y[a] * s;
  say(s > 0 && L.every((l, i) => Math.abs(l.x - (ox + spot.x[i] * s)) < 0.02 && Math.abs(l.y - (oy + spot.y[i] * s)) < 0.02), "place: every light is where the layout puts it, on one scale");
  say(L.every((l, i) => near(l.r, Math.max(min, LEAF.r[i] * s), 1e-3)), "place: a light's size is the layout's, never under " + min + " px");
  say(L.every((l) => l.x > l.r && l.y > l.r && l.x < W && l.y < H), "place: every light is inside the window");
  const seen = await page.evaluate(({ L, id }) => { const box = document.getElementById(id).getBoundingClientRect(), hit = (x, y) => { const el = document.elementFromPoint(box.left + x, box.top + y); return Boolean(el && el.closest("#" + id)); }; return { under: L.filter((l) => ![[0, 0], [l.r, 0], [-l.r, 0], [0, l.r], [0, -l.r]].every(([dx, dy]) => hit(l.x + dx, l.y + dy))).length, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth, tall: document.documentElement.scrollHeight - document.documentElement.clientHeight }; }, { L, id: "fldPlane" });
  say(seen.under === 0, "place: no control stands over a light at rest: " + seen.under);
  say(seen.wide <= 0 && seen.tall <= 0, "place: the page does not scroll: " + seen.wide + " " + seen.tall);
  const small = Math.min(...L.map((l) => l.r)), span = Math.max(...L.map((l) => l.x)) - Math.min(...L.map((l) => l.x)), high = Math.max(...L.map((l) => l.y)) - Math.min(...L.map((l) => l.y));
  say(small >= min - 1e-6 && (span > W * 0.5 || high > H * 0.55), "place: the field uses the window: " + span.toFixed(0) + " by " + high.toFixed(0));
  return faults;
}

async function judgeLabels(page, { W, H, far = false, name = "" }) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, L = await lights(page), placed = await page.evaluate(() => window.FlowsUI.field.labels()), meet = (a, b, g = 0) => a.x < b.x + b.w - g && b.x < a.x + a.w - g && a.y < b.y + b.h - g && b.y < a.y + a.h - g;
  let over = 0;
  placed.forEach((a, i) => { for (const b of placed.slice(i + 1)) if (meet(a, b)) over++; });
  say(over === 0, "labels" + name + ": two labels meet: " + over);
  say(placed.every((a) => a.x >= 0 && a.y >= 0 && a.x + a.w <= W && a.y + a.h <= H), "labels" + name + ": a label leaves the window");
  const under = await page.evaluate((boxes) => { const box = document.getElementById("fldPlane").getBoundingClientRect(); return boxes.filter((a) => ![[1, 1], [a.w - 1, 1], [1, a.h - 1], [a.w - 1, a.h - 1], [a.w / 2, a.h / 2]].every(([dx, dy]) => { const el = document.elementFromPoint(box.left + a.x + dx, box.top + a.y + dy); return Boolean(el && el.closest("#fldPlane")); })).map((a) => a.key); }, placed);
  say(under.length === 0, "labels" + name + ": a label stands under a control: " + under);
  const lit = L.map((l, i) => ({ ...l, i })).filter((l) => l.glow * l.alpha > 0.26), hidden = [], now = await state(page), crown = extremes(now.lens, 4), firm = (a) => a.kind === "name" && a.hid > 0 && (L[a.i].r > (W < 860 ? 9 : 12) || crown.has(a.i) || P.t[a.i] === now.figure), forced = placed.filter((a) => a.hid > 0 && a.kind !== "sector" && !firm(a));
  say(forced.length === 0, "labels" + name + ": only a large light or an extreme of the lens may be named over another: " + forced.map((a) => a.key));
  for (const a of placed) { if (a.kind === "hub" || a.kind === "sector" || firm(a)) continue; for (const l of lit) if (l.i !== a.i && meet(a, { x: l.x - l.r * 0.8, y: l.y - l.r * 0.8, w: l.r * 1.6, h: l.r * 1.6 })) hidden.push(a.key + " over " + P.t[l.i]); }
  say(hidden.length === 0, "labels" + name + ": a label covers a lit light: " + hidden.slice(0, 4));
  const adrift = placed.filter((a) => a.kind === "name" && Math.hypot(Math.max(a.x - L[a.i].x, 0, L[a.i].x - a.x - a.w), Math.max(a.y - L[a.i].y, 0, L[a.i].y - a.y - a.h)) > L[a.i].r + 62);
  say(adrift.length === 0, "labels" + name + ": a ticker stands away from its light: " + adrift.map((a) => P.t[a.i]));
  const apart = placed.filter((a) => a.kind === "name" && P.t[a.i] !== now.figure).map((a) => { const l = L[a.i], nx = Math.max(a.x + 3, Math.min(a.x + a.w - 3, l.x)), ny = Math.max(a.y + 3, Math.min(a.y + a.h - 2, l.y)), d = Math.hypot(nx - l.x, ny - l.y), k = d > 0 ? (l.r + (d - l.r) / 2) / d : 0; return { i: a.i, gap: d - l.r, x: l.x + (nx - l.x) * k, y: l.y + (ny - l.y) * k }; }).filter((q) => q.gap > 14);
  const drawn = await page.evaluate((own) => { const c = document.querySelector("canvas.fld-ink"), x = c.getContext("2d"), k = c.width / c.clientWidth; return own.map((q) => Math.max(...[-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => x.getImageData(Math.round((q.x + dx) * k), Math.round((q.y + dy) * k), 1, 1).data[3])))); }, apart), bare = apart.filter((q, k) => !(drawn[k] > 70));
  say(bare.length === 0, "labels" + name + ": a ticker set apart from its light has no leader to it: " + bare.map((q) => P.t[q.i]));
  const told = new Set(placed.filter((a) => a.kind === "name").map((a) => a.i)), mute = far ? L.map((l, i) => ({ ...l, i })).filter((l) => l.r > (W < 860 ? 9 : 12) + 0.01 && l.alpha > 0.2 && !told.has(l.i)) : [];
  say(mute.length === 0, "labels" + name + ": a large light has no name: " + mute.map((l) => P.t[l.i]));
  if (far) {
    say(placed.filter((a) => a.kind === "sector").length === 11 && placed.filter((a) => a.kind === "hub").length === 1, "labels" + name + ": the eleven sectors and the market are named: " + placed.filter((a) => a.kind === "sector").length);
    const mid = placed.filter((a) => a.kind === "sector").map((a) => { const s = Number(a.key.slice(1)), own = L.filter((_, i) => P.s[i] === s), xs = own.map((l) => l.x).sort((p, q) => p - q), ys = own.map((l) => l.y).sort((p, q) => p - q); return Math.hypot(a.x + a.w / 2 - xs[own.length >> 1], a.y + a.h / 2 - ys[own.length >> 1]); });
    say(Math.max(...mid) < Math.min(W, H) * 0.34, "labels" + name + ": a sector's name stands by its names: " + Math.max(...mid).toFixed(0));
  }
  return { faults, apart: apart.length, kinds: Object.fromEntries(["sector", "group", "name", "hub", "tie", "flare"].map((k) => [k, placed.filter((a) => a.kind === k).length])) };
}

async function judgeLens(page, id) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, L = await lights(page), want = P.t.map((t) => truth(id, t)), signed = id !== "vol" && id !== "reports", top = { move: 3, flow: 0.5, premium: 30, dealers: 0.05 }[id];
  const wrong = P.t.filter((t, i) => !near(L[i].value === null ? NaN : L[i].value, want[i], 1e-6));
  say(wrong.length === 0, "lens " + id + ": a light holds another figure than its name's own: " + wrong.length + " " + wrong.slice(0, 3));
  const strength = want.map((v) => (Number.isNaN(v) ? NaN : signed ? Math.max(-1, Math.min(1, v / top)) : id === "vol" ? v / 100 : Math.max(0, Math.min(1, (42 - v) / 42)))), held = P.t.map((t) => (id === "move" || id === "flow") && !LIVE.has(t));
  let hue = 0, order = 0, ring = 0;
  L.forEach((l, i) => {
    const p = strength[i], [r, g, b] = l.rgb;
    if (Math.abs(p) > 0.22 && !held[i]) { if (id === "move" || id === "flow") { if (p > 0 ? !(g > r && g > b) : !(r > g && r > b)) hue++; } else if (id === "premium" ? p > 0 : id === "dealers" ? p < 0 : false) { if (!(r > b)) hue++; } else if (!(b > r)) hue++; }
    if (l.ring !== (held[i] || Number.isNaN(p) || (id === "flow" && !LIVE.has(P.t[i])) ? 1 : 0)) ring++;
  });
  say(hue === 0, "lens " + id + ": a colour is on the wrong side of zero: " + hue);
  say(ring === 0, "lens " + id + ": a ring marks an older or an absent reading, and only that: " + ring);
  const lit = L.map((l, i) => [Math.abs(strength[i]), l.glow, held[i]]).filter(([p, , h]) => !Number.isNaN(p) && !h).sort((a, b) => a[0] - b[0]);
  for (let k = 1; k < lit.length; k++) if (lit[k][1] < lit[k - 1][1] - 1e-5) order++;
  say(order === 0 && lit[lit.length - 1][1] > 0.3 && L.every((l, i) => !(Number.isNaN(strength[i]) && l.glow > 0)), "lens " + id + ": the brighter light is the larger figure, and an absent one is dark: " + order);
  if (id === "flow") { const live = P.t.map((t, i) => [premium(t), L[i].r]).filter(([v]) => v > 0), most = live.reduce((a, b) => (b[0] > a[0] ? b : a)); say(live.every(([v, r]) => near(r, Math.max(L.reduce((a, l) => Math.min(a, l.r), Infinity), most[1] * Math.sqrt(v / most[0])), 2e-2)), "lens flow: area is the premium"); }
  const ends = await page.evaluate(() => [...document.querySelectorAll("#fldKey .fld-key-e span")].map((s) => s.textContent).join(" ")), said = await text(page, "fldKeyU");
  say(ends === { move: MINUS + "3 0 +3", flow: MINUS + "50% 0 +50%", vol: "0 100", premium: MINUS + "30 0 +30", dealers: MINUS + "5% 0 +5%", reports: "42 0" }[id] && said === { move: "Move, in typical days", flow: "Net share of option premium", vol: "Implied volatility, percentile of its year", premium: "Implied less realised, points", dealers: "Dealer gamma to daily volume", reports: "Sessions to the next report" }[id], "lens " + id + ": the legend states its unit and its ends: " + said + " " + ends);
  return faults;
}

async function judgePixels(page) {
  const faults = [], L = await lights(page), pick = L.map((l, i) => ({ ...l, i, v: truth("move", P.t[i]) })).filter((l) => LIVE.has(P.t[l.i]) && l.r > 2.5 && Math.abs(l.v) > 0.8).sort((a, b) => b.glow - a.glow).slice(0, 24);
  const got = await page.evaluate((own) => own.map((l) => [window.FlowsUI.field.read(l.x, l.y), window.FlowsUI.field.read(l.x + l.r + 26, l.y)]), pick);
  let wrong = 0;
  got.forEach(([c], k) => { if (!(c[3] > 90) || (pick[k].v > 0 ? !(c[1] > c[0]) : !(c[0] > c[1]))) wrong++; });
  if (pick.length < 8 || wrong) faults.push("pixels: a light is not drawn at its place in its colour: " + wrong + " of " + pick.length);
  return faults;
}

async function judgeKeys(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const sel = async () => (await state(page)).sel, focus = () => page.evaluate(() => document.activeElement && document.activeElement.id);
  await page.focus("#fldCur");
  const rest = await page.evaluate(() => { const a = document.getElementById("fldCur"); return { href: a.getAttribute("href"), said: a.getAttribute("aria-label") }; }), t0 = rest.href.split("t=")[1];
  say(AT.has(t0) && rest.said.startsWith(t0 + ", ") && /typical days/.test(rest.said) && / TRT|\d/.test(rest.said), "keys: the plane is one link that names a light with its figure: " + rest.said);
  await page.keyboard.press("ArrowRight");
  const first = await sel();
  await settle(page);
  const from = await lights(page);
  await page.keyboard.press("ArrowRight");
  const next = await sel();
  await settle(page);
  say(first === t0 && next !== first && AT.has(next) && from[AT.get(next)].x > from[AT.get(first)].x, "keys: the first arrow picks the light in focus, the next goes to its neighbour that way: " + [first, next]);
  await page.keyboard.press("ArrowDown");
  const low = await sel();
  await settle(page);
  say(low !== next && from[AT.get(low)].y > from[AT.get(next)].y, "keys: down is down: " + low);
  const peek = await page.evaluate(() => ({ open: !document.getElementById("fldPeek").hidden, name: document.querySelector("#fldPeek h2").textContent, rows: [...document.querySelectorAll("#fldPeek .fld-m")].map((b) => b.textContent), links: [...document.querySelectorAll("#fldPeek .fld-p")].map((a) => a.getAttribute("href")), open2: document.querySelector("#fldPeek .fld-open").getAttribute("href") }));
  const kin = LEAF.pairs.filter(([a, b]) => a === AT.get(low) || b === AT.get(low)).map(([a, b, r]) => [a === AT.get(low) ? b : a, r]).sort((x, y) => y[1] - x[1] || x[0] - y[0]).slice(0, 5).map(([j]) => "#s=" + P.t[j]);
  say(peek.open && peek.name === low && peek.rows.length === 6 && JSON.stringify(peek.links) === JSON.stringify(kin) && peek.open2 === "/flows/ticker/?t=" + low, "keys: the panel holds the name, six measures, its own partners and a way in: " + JSON.stringify(peek.links) + " " + JSON.stringify(kin));
  await page.keyboard.press("Escape");
  await settle(page);
  say((await sel()) === null && (await focus()) === "fldCur", "keys: Escape lets the light go and keeps the focus on the plane");
  await page.keyboard.type(low.toLowerCase());
  await page.waitForTimeout(60);
  const hits = await page.evaluate(() => [...document.querySelectorAll("#fldHits [role=option] b")].map((b) => b.textContent));
  say(hits[0] === low && (await focus()) === "fldQ", "keys: typing a ticker searches for it: " + hits);
  await page.keyboard.press("Enter");
  await settle(page);
  const s = await state(page), l = (await lights(page))[AT.get(low)], view = await page.evaluate(() => window.FlowsUI.field.view());
  say(s.sel === low && s.cam.z >= 5.4 && l.x > 60 && l.y > 80 && l.x < view.W - 60 && l.y < view.H - 100 && (await focus()) === "fldCur", "keys: Enter flies to it: " + JSON.stringify([s.sel, s.cam.z, Math.round(l.x), Math.round(l.y)]));
  await page.keyboard.press("Escape");
  await settle(page);
  const out = await state(page);
  say(out.cam.z < 1.02 && out.sel === low, "keys: Escape steps out to the whole field first: " + out.cam.z);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  say(new URL(page.url()).pathname + new URL(page.url()).search === "/flows/ticker/?t=" + low, "keys: Enter opens the name: " + page.url());
  if (errors.length) faults.push("keys: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeHands(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const L = await lights(page), far = L.map((l, i) => ({ ...l, i })).filter((l) => l.r > 4 && l.r < 14).sort((a, b) => b.r - a.r).slice(0, 5);
  for (const l of far) { await page.mouse.click((await page.evaluate(() => document.getElementById("fldPlane").getBoundingClientRect().left)) + l.x, l.y); const s = await state(page); say(s.sel === P.t[l.i], "hands: a click picks the light under it: " + P.t[l.i] + " got " + s.sel); await page.keyboard.press("Escape"); await settle(page); }
  const left = await page.evaluate(() => document.getElementById("fldPlane").getBoundingClientRect().left), v0 = await page.evaluate(() => window.FlowsUI.field.view()), X = 620, Y = 420, before = { x: v0.x + (X - v0.ox) / v0.s, y: v0.y + (Y - v0.oy) / v0.s };
  await page.mouse.move(left + X, Y);
  for (let k = 0; k < 4; k++) await page.mouse.wheel(0, -120);
  await settle(page);
  const v1 = await page.evaluate(() => window.FlowsUI.field.view()), after = { x: v1.x + (X - v1.ox) / v1.s, y: v1.y + (Y - v1.oy) / v1.s };
  say(v1.z > 2 && v1.z < 3.6 && Math.hypot(after.x - before.x, after.y - before.y) < 1, "hands: the wheel zooms about the pointer: " + v1.z.toFixed(2) + " " + Math.hypot(after.x - before.x, after.y - before.y).toFixed(2));
  await page.mouse.down();
  await page.mouse.move(left + X + 60, Y + 30, { steps: 4 });
  await page.waitForTimeout(260);
  await page.mouse.up();
  await settle(page);
  const v2 = await page.evaluate(() => window.FlowsUI.field.view());
  say(near(v2.x, v1.x - 60 / v1.s, 2e-2) && near(v2.y, v1.y - 30 / v1.s, 2e-2) && v2.z === v1.z, "hands: a drag moves the plane with the pointer: " + [v2.x - v1.x, v2.y - v1.y]);
  await page.click("#fldAll");
  await settle(page);
  const home = await state(page);
  say(near(home.cam.z, 1) && Math.abs(home.cam.x) < 1 && Math.abs(home.cam.y) < 1 && (await page.evaluate(() => document.getElementById("fldAll").disabled)), "hands: one button shows the whole field again");
  await page.click("#fldIn");
  await settle(page);
  say(near((await state(page)).cam.z, 1.7, 1e-3), "hands: plus zooms in");
  await page.click("#fldOut");
  await settle(page);
  await installClock(page);
  await flick(page, "#fldPlane", { cx: 700, cy: 430, dx: 24, dy: 6 });
  const let0 = (await state(page)).cam;
  await advance(page, 120);
  const let1 = (await state(page)).cam;
  await advance(page, 1400);
  const let2 = await state(page);
  say(let1.x < let0.x - 5 && let2.cam.x < let1.x - 5 && let2.moving === 0, "hands: a flick glides on and comes to rest: " + [let0.x, let1.x, let2.cam.x].map((v) => v.toFixed(0)) + " " + let2.moving);
  await flick(page, "#fldPlane", { cx: 700, cy: 430, dx: -24, dy: 0 });
  await advance(page, 40);
  await flick(page, "#fldPlane", { cx: 700, cy: 430, dx: 0, dy: 0, n: 1, up: false });
  const stop = (await state(page)).cam;
  await advance(page, 300);
  say(near((await state(page)).cam.x, stop.x, 1e-9), "hands: a touch stops the glide");
  await restoreClock(page);
  if (errors.length) faults.push("hands: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeAddress(browser, opts = {}) {
  const who = WORLD.roster[9], faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const { page, context, errors } = await openField(browser, { world: WORLD, hash: "#lens=vol&z=3.2&c=100,-60&s=" + who + "&m=1201&f=20,90", ...opts }), s = await state(page);
  say(s.lens === "vol" && near(s.cam.z, 3.2, 1e-3) && near(s.cam.x, 100, 1e-3) && near(s.cam.y, -60, 1e-3) && s.sel === who && s.minute === 1201 && JSON.stringify(s.filter) === "[0.2,0.9]", "address: it opens on lens, zoom, centre, name, minute and range: " + JSON.stringify(s));
  const reads = async () => { await page.waitForTimeout(320); return page.evaluate(() => location.hash); };
  await page.evaluate(() => document.querySelectorAll(".fld-seg .ui-seg-i")[3].click());
  await settle(page);
  const one = await reads();
  say(/lens=premium/.test(one) && one.includes("s=" + who) && one.includes("m=1201") && !/f=/.test(one) && /z=3\.2/.test(one), "address: a change is kept, and a range belongs to its lens: " + one);
  await page.click("#fldNow");
  await page.click("#fldAll");
  await settle(page);
  await page.keyboard.press("Escape");
  await settle(page);
  const two = await reads();
  say(two === "#lens=premium", "address: the opening view of a lens needs only the lens: " + two);
  await goHash(page, "#s=" + WORLD.roster[4] + "&v=list");
  const l = await state(page);
  say(l.view === "list" && l.sel === WORLD.roster[4] && l.lens === "move", "address: going to another address follows it: " + JSON.stringify([l.view, l.sel, l.lens]));
  if (errors.length) faults.push("address: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeRange(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, hash: "#lens=vol", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const box = await page.evaluate(() => { const r = document.querySelector("#fldKey .fld-key-b").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await page.mouse.move(box[0] + box[2] * 0.8, box[1] + 10);
  await page.mouse.down();
  await page.mouse.move(box[0] + box[2] * 0.995, box[1] + 10, { steps: 5 });
  await page.mouse.up();
  await settle(page);
  const s = await state(page), L = await lights(page), v = P.t.map((t) => truth("vol", t)), kept = v.filter((x) => x >= s.filter[0] * 100 - 1e-6 && x <= s.filter[1] * 100 + 1e-6).length;
  say(s.filter && Math.abs(s.filter[0] - 0.8) < 0.02 && s.filter[1] > 0.98, "range: a drag across the legend keeps a range: " + s.filter);
  say(L.every((l, i) => { const inn = v[i] >= s.filter[0] * 100 - 1e-6 && v[i] <= s.filter[1] * 100 + 1e-6; return inn ? l.alpha > 0.5 : l.alpha <= 0.11 && l.glow === 0; }), "range: only the names inside it stay lit");
  const said = await text(page, "fldSaid");
  say(said.startsWith(kept + " names sit from "), "range: the headline counts them: " + said + " / " + kept);
  await page.focus("#fldLo");
  await page.keyboard.press("PageDown");
  await settle(page);
  const wider = (await state(page)).filter;
  say(near(wider[0], s.filter[0] - 0.1, 1e-6) && (await page.evaluate(() => document.getElementById("fldLo").getAttribute("aria-valuetext"))).endsWith("percentile of the past year"), "range: its ends move from the keyboard: " + wider);
  await page.click("#fldKey button:text-is('Clear')");
  await settle(page);
  say((await state(page)).filter === null && (await lights(page)).every((l) => l.alpha > 0.3), "range: Clear lights every name again");
  if (errors.length) faults.push("range: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeList(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, hash: "#v=list", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const read = () => page.evaluate(() => ({ rows: [...document.querySelectorAll("#fldList tbody tr[data-i]")].map((r) => ({ t: r.querySelector("b").textContent, cells: [...r.children].map((c) => c.textContent) })), sub: [...document.querySelectorAll("#fldList tr.sub")].map((r) => [r.textContent, [...r.parentNode.children].indexOf(r)]), sort: [...document.querySelectorAll("#fldList th[aria-sort]")].map((h) => h.textContent + " " + h.getAttribute("aria-sort")), head: [...document.querySelectorAll("#fldList thead th")].map((h) => h.textContent) }));
  const a = await read(), by = (own) => own.sort((x, y) => { const p = truth("move", x), q = truth("move", y); return Number.isNaN(p) !== Number.isNaN(q) ? (Number.isNaN(p) ? 1 : -1) : q - p || AT.get(x) - AT.get(y); }), want = [...by(P.t.filter((t) => LIVE.has(t))), ...by(P.t.filter((t) => !LIVE.has(t)))];
  say(a.rows.length === P.n && a.rows.every((r, k) => near(truth("move", r.t), truth("move", want[k]), 1e-9)), "list: every name, live names first, the largest move first: " + a.rows.length + " " + a.rows.slice(0, 3).map((r) => r.t) + " / " + want.slice(0, 3));
  say(a.sub.length === 1 && a.sub[0][1] === LIVE.size && a.sub[0][0] === P.n - LIVE.size + " names at the close of Dec 18", "list: a line parts the live names from the older readings: " + JSON.stringify(a.sub));
  const px = (v, dp = 2) => (Number.isNaN(v) ? "\u2014" : (v < 0 && Number(v.toFixed(dp)) !== 0 ? MINUS : "") + Math.abs(v).toFixed(dp)), first = a.rows[0], v = truth("move", first.t);
  say(first.cells[1] === P.sectors[P.s[AT.get(first.t)]] && first.cells[2].replace("+", "") === px(v, 1) && first.cells[3] === px(strip(first.t, "px")), "list: a row prints the name's own figures: " + first.cells + " / " + px(v, 1) + " " + px(strip(first.t, "px")));
  say(a.sort.length === 1 && a.sort[0].startsWith("Move") && a.sort[0].endsWith("descending"), "list: the sorted column says so: " + a.sort);
  await page.click("#fldList thead th:nth-child(1) button");
  const b = await read();
  say(b.rows.map((r) => r.t).join() === P.t.join() && b.sort[0].startsWith("Name"), "list: by name is the alphabet: " + b.rows.slice(0, 3).map((r) => r.t));
  await page.evaluate(() => document.querySelectorAll(".fld-seg .ui-seg-i")[4].click());
  await page.waitForTimeout(120);
  const c = await read(), d = P.t.filter((t) => !Number.isNaN(truth("dealers", t))).sort((x, y) => truth("dealers", y) - truth("dealers", x));
  say(c.head[2].startsWith("Dealers") && near(truth("dealers", c.rows[0].t), truth("dealers", d[0])) && c.sub.length === 0, "list: a lens sorts by itself: " + c.head[2] + " " + c.rows[0].t);
  await page.click("#fldList tbody tr[data-i] td:nth-child(3)");
  await page.waitForTimeout(80);
  const s = await state(page);
  say(s.sel === c.rows[0].t && (await page.evaluate(() => !document.getElementById("fldPeek").hidden && document.querySelectorAll('#fldList tr[aria-selected="true"]').length === 1)), "list: a row opens the same panel: " + s.sel);
  const spill = await page.evaluate(() => { const peek = document.getElementById("fldPeek").getBoundingClientRect(), table = document.querySelector("#fldList table").getBoundingClientRect(); return { x: document.documentElement.scrollWidth - document.documentElement.clientWidth, over: peek.left < table.right && peek.right > table.left }; });
  say(spill.x <= 0 && !spill.over, "list: the panel stands beside the table: " + JSON.stringify(spill));
  if (errors.length) faults.push("list: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeWideList(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, width: 1920, height: 1080, hash: "#v=list&lens=vol", ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const num = (words) => (words === "\u2014" ? NaN : words.includes("<") ? (words.startsWith(MINUS) ? -1e-4 : 1e-4) : Number(words.replace(MINUS, "-").replace(/[+%]/g, "")) / (words.endsWith("%") ? 100 : 1)), room = { move: 0.051, flow: 0.0051, vol: 0.51, premium: 0.51, dealers: 0.00051, reports: 0.01 };
  const read = () => page.evaluate(() => ({ head: [...document.querySelectorAll("#fldList thead th")].filter((x) => x.checkVisibility()).map((x) => x.textContent), sort: [...document.querySelectorAll("#fldList th[aria-sort]")].map((x) => x.textContent + " " + x.getAttribute("aria-sort")), rows: [...document.querySelectorAll("#fldList tbody tr[data-i]")].map((r) => ({ t: r.querySelector("b").textContent, old: r.querySelector(".fld-nm").hasAttribute("data-old"), cells: [...r.querySelectorAll("td.m")].map((c) => c.textContent) })), note: document.getElementById("fldKeyN").textContent }));
  const a = await read();
  say(a.head.length === 12 && ["Name", "Sector", "Move", "Flow", "Volatility", "Premium", "Dealers", "Reports", "Price", "Change", "Market value", "Flagged today"].every((w, k) => a.head[k].startsWith(w)) && a.head[2].endsWith("typical days") && a.head[4].endsWith("percentile \u00b7 Dec 18"), "wide list: all six measures stand side by side, dated where they are older: " + a.head);
  const off = a.rows.filter((r) => !LENSES.every((id, k) => { const v = truth(id, r.t), q = num(r.cells[k]); return Number.isNaN(v) ? Number.isNaN(q) : Math.abs(v - q) <= room[id]; }));
  say(a.rows.length === P.n && off.length === 0, "wide list: every figure of every name is its own: " + off.length + " wrong, first " + (off[0] ? off[0].t + " " + off[0].cells + " / " + LENSES.map((id) => truth(id, off[0].t)) : "none"));
  say(a.rows.every((r) => r.old === !LIVE.has(r.t)) && a.note === "At the close of Dec 18, ringed prices too.", "wide list: a ring stands by the names that hold the last close and by no other: " + a.rows.filter((r) => r.old).length + " " + a.note);
  say(a.sort.length === 1 && a.sort[0].startsWith("Volatility") && a.sort[0].endsWith("descending") && a.rows.every((r, k) => k === 0 || !(truth("vol", r.t) > truth("vol", a.rows[k - 1].t))), "wide list: the lens is the column it is sorted by: " + a.sort);
  await page.evaluate(() => document.querySelectorAll("#fldList tbody tr").forEach((r) => { r.style.contentVisibility = "visible"; }));
  const cut = await page.evaluate(() => { const box = document.getElementById("fldList").getBoundingClientRect(), at = document.elementFromPoint(box.left + 5, box.top + 2); return { cells: [...document.querySelectorAll("#fldList :is(td:not(:first-child), th button, tr)")].filter((c) => c.checkVisibility() && c.scrollWidth > c.clientWidth + 1).length, corner: Boolean(at && at.closest("#fldList")), left: box.left - document.getElementById("fxTitle").getBoundingClientRect().left }; });
  say(cut.cells === 0 && !cut.corner && Math.abs(cut.left) < 1, "wide list: no figure is cut, no corner leaves the pane and it lines up with the title: " + JSON.stringify(cut));
  await page.click("#fldList thead th:nth-child(4) button");
  await page.waitForTimeout(120);
  const b = await read(), up = (own) => own.every((r, k) => k === 0 || !(truth("flow", r.t) > truth("flow", own[k - 1].t)));
  say((await state(page)).lens === "flow" && b.sort.length === 1 && b.sort[0].startsWith("Flow") && b.sort[0].endsWith("descending") && up(b.rows.slice(0, LIVE.size)) && up(b.rows.slice(LIVE.size)) && b.note === "Rings hold Dec 18.", "wide list: a measure's head turns the lens to it: " + b.sort + " " + b.note);
  await page.click("#fldList thead th:nth-child(4) button");
  await page.waitForTimeout(120);
  const c = await read();
  say(c.sort[0].endsWith("ascending") && truth("flow", c.rows[0].t) < truth("flow", c.rows[20].t), "wide list: and turns it round: " + c.sort);
  if (errors.length) faults.push("wide list: page error " + errors[0]);
  await context.close();
  return faults;
}

const minuteOf = (iso) => (Date.parse(iso) + 3 * 3600e3 - Date.parse(DAY + "T00:00:00Z")) / 60e3;
const FLAGS = (() => { const kept = new Map(); for (const r of AL.rows) { const a = r.askPrem || 0, b = r.bidPrem || 0, k = a + b > r.prem ? r.prem / (a + b) : 1, key = r.oc + "|" + r.spanStart; if (kept.has(key) && kept.get(key).p >= r.prem) continue; kept.set(key, { p: r.prem, up: (r.cp === "C" ? a : b) * k, dn: (r.cp === "C" ? b : a) * k, m: minuteOf(r.spanStart) }); } return [...kept.values()]; })();
const money = (v) => (v >= 1e9 ? "$" + (v / 1e9).toFixed(1) + "B" : v >= 1e6 ? "$" + (v / 1e6).toFixed(1) + "M" : "$" + (v / 1e3).toFixed(1) + "K");
const tallyAt = (m) => { const own = FLAGS.filter((r) => r.m <= m), up = own.reduce((a, r) => a + r.up, 0), dn = own.reduce((a, r) => a + r.dn, 0); return money(own.reduce((a, r) => a + r.p, 0)) + " in " + own.length + " flagged windows" + Math.round(up / (up + dn) * 100) + "% bullish of sided premium"; };
const tick = (m) => String(Math.floor(m / 60) % 24).padStart(2, "0") + ":" + String(Math.floor(m) % 60).padStart(2, "0");

async function judgeReplay(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const bar = () => page.evaluate(() => ({ clock: document.getElementById("fldClock").textContent, sum: document.getElementById("fldSum").textContent, now: !document.getElementById("fldNow").hidden, at: Number(document.getElementById("fldAt").value), said: document.getElementById("fldAt").getAttribute("aria-valuetext"), stamp: document.getElementById("fldStamp").textContent }));
  const end = await bar();
  say(end.clock === "23:16 TRT" && end.sum === tallyAt(1396) && !end.now, "replay: the bar ends at the last read: " + JSON.stringify(end) + " / " + tallyAt(1396));
  const hours = await page.evaluate(() => [...document.querySelectorAll("#fldHours span")].map((s) => s.textContent));
  say(hours[0] === "17:30" && hours[hours.length - 1] === "00:00", "replay: its hours are the session's in Türkiye time: " + hours);
  for (const m of [1090, 1201, 1333]) {
    await page.evaluate((v) => { const el = document.getElementById("fldAt"); el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }, m - 1050);
    await settle(page);
    const b = await bar(), L = await lights(page), k = SE.t.reduce((a, t, j) => (Math.floor(minuteOf(t)) <= m ? j : a), -1);
    say(b.clock === tick(m) + " TRT" && b.sum === tallyAt(m) && b.now && b.stamp === "Replay \u00b7 " + tick(m) + " TRT", "replay: at " + tick(m) + " the counter is the windows so far: " + JSON.stringify(b) + " / " + tallyAt(m));
    const wrong = WORLD.roster.filter((t) => AT.has(t)).filter((t) => { const first = SE.base[t] + SE.cols.px[t][0] * 0.01, now = SE.base[t] + SE.cols.px[t][k] * 0.01, want = Math.log(now / first) / cell("sig", t), got = L[AT.get(t)].value; return !near(got === null ? NaN : got, want, 1e-6); });
    say(wrong.length === 0, "replay: at " + tick(m) + " each live name is its move from the open: " + wrong.length);
    say(P.t.every((t, i) => LIVE.has(t) || L[i].ring === 1), "replay: the rest hold the last close and are drawn as rings");
  }
  const from = Math.floor(minuteOf(SE.t[0]));
  for (const [m, want] of [[from - 4, "The first live read is at " + tick(from) + " TRT."], [from + 2, "Moves count from this read, " + tick(from) + " TRT."]]) {
    await page.evaluate((v) => { const el = document.getElementById("fldAt"); el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }, m - 1050);
    await settle(page);
    say((await text(page, "fldSaid")) === want, "replay: at " + tick(m) + " the headline says where the moves begin: " + (await text(page, "fldSaid")));
  }
  await page.click("#fldNow");
  await settle(page);
  say((await state(page)).minute === null && (await bar()).clock === "23:16 TRT", "replay: Now returns to the last read");
  await installClock(page);
  const go = (ms) => page.evaluate((v) => window.__vc.advance(v, 100), ms);
  await page.evaluate(() => document.getElementById("fldPlay").click());
  await go(600);
  const s0 = await state(page), flares = [];
  for (let k = 0; k < 9; k++) { await go(1000); flares.push(await page.evaluate(() => window.FlowsUI.field.labels().filter((l) => l.kind === "flare").length)); }
  const s1 = await state(page), rate = (s1.minute - s0.minute) / 9;
  say(s0.playing && s0.minute > 1050 && s0.minute < 1064 && Math.abs(rate - 390 / 25) < 0.6, "replay: Play runs a session in 25 seconds: " + s0.minute.toFixed(1) + " " + rate.toFixed(2) + " minutes a second");
  say(flares.some((n) => n > 0), "replay: the larger windows are named as they flare: " + flares);
  await go(16000);
  const s2 = await state(page);
  say(!s2.playing && s2.minute === 1396 && s2.moving === 0, "replay: it stops at the last read and rests: " + JSON.stringify([s2.playing, s2.minute, s2.moving]));
  await restoreClock(page);
  if (errors.length) faults.push("replay: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeHalf(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, dress: (html) => html.replace('id="fld" ', 'id="fld" data-half="2026-11-27 ' + DAY + '" '), ...opts }), faults = [], last = await page.evaluate(() => [[...document.querySelectorAll("#fldHours span")].map((s) => s.textContent).pop(), document.getElementById("fldAt").max, document.getElementById("fldClock").textContent]);
  if (last.join() !== "21:00,210,21:00 TRT") faults.push("half day: the bar ends at 21:00: " + last);
  if (errors.length) faults.push("half day: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeStill(browser, opts = {}) {
  const init = "(() => { const raf = window.requestAnimationFrame.bind(window); window.__asked = 0; window.requestAnimationFrame = (f) => { window.__asked++; return raf(f); }; })();";
  const { page, context, errors } = await openField(browser, { world: WORLD, init, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  await settle(page);
  await page.waitForTimeout(700);
  const a = await page.evaluate(() => [window.FlowsUI.field.state().paints, window.__asked]);
  await page.waitForTimeout(1500);
  const b = await page.evaluate(() => [window.FlowsUI.field.state().paints, window.__asked]);
  say(a[0] === b[0] && a[1] === b[1], "still: nothing is drawn and no frame is asked for at rest: " + a + " " + b);
  if (errors.length) faults.push("still: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeCalm(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, motion: false, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); }, who = WORLD.roster[12];
  await page.evaluate((t) => { location.hash = "#s=" + t + "&z=6&c=0,0"; }, who);
  await page.waitForTimeout(120);
  const s = await state(page);
  say(s.sel === who && near(s.cam.z, 6) && s.moving === 0, "calm: under reduced motion the plane jumps: " + JSON.stringify([s.sel, s.cam.z, s.moving]));
  await page.evaluate(() => { location.hash = "#"; });
  await page.waitForTimeout(120);
  await page.click("#fldPlay");
  await page.waitForTimeout(900);
  const p0 = await state(page);
  await page.waitForTimeout(750);
  const p1 = await state(page);
  say(p0.playing && (p0.minute - 1050) % 15 === 0 && p1.minute > p0.minute && (p1.minute - 1050) % 15 === 0 && p1.moving === 0, "calm: and the session steps by a quarter of an hour: " + [p0.minute, p1.minute]);
  await page.click("#fldPlay");
  if (errors.length) faults.push("calm: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeNames(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); }, labels = () => page.evaluate(() => window.FlowsUI.field.labels());
  const left = await page.evaluate(() => document.getElementById("fldPlane").getBoundingClientRect().left), press = async (x, y) => { await page.mouse.move(left + x, y); await page.mouse.click(left + x, y); await settle(page); };
  let L = await lights(page);
  const bare = (x, y, but) => L.every((l, i) => i === but || Math.hypot(l.x - x, l.y - y) > l.r + 1), own = (await labels()).filter((a) => a.kind === "name" && bare(a.x + 6, a.y + a.h / 2, -1) && Math.hypot(L[a.i].x - a.x - 6, L[a.i].y - a.y - a.h / 2) > L[a.i].r + 10).slice(0, 3);
  for (const a of own) { await press(a.x + 6, a.y + a.h / 2); const s = await state(page); say(s.sel === P.t[a.i], "names: a press on a ticker picks its light: " + P.t[a.i] + " got " + s.sel); await page.keyboard.press("Escape"); await settle(page); }
  say(own.length === 3, "names: there are tickers to press: " + own.length);
  const pair = LEAF.pairs.map(([a, b, r]) => ({ a, b, r, d: Math.hypot(L[a].x - L[b].x, L[a].y - L[b].y), x: (L[a].x + L[b].x) / 2, y: (L[a].y + L[b].y) / 2 })).filter((q) => q.d > 70 && q.d < 190 && q.r > 0.42 && L[q.a].r > 3 && L[q.a].y > 120 && L[q.a].y < 760 && L.every((l) => Math.hypot(l.x - q.x, l.y - q.y) > l.r + 6) && LEAF.pairs.filter(([a, b]) => a === q.a || b === q.a).sort((x, y) => y[2] - x[2]).slice(0, 5).some(([a, b]) => a === q.b || b === q.b)).slice(0, 4), read = () => page.evaluate((own) => own.map((q) => Math.max(...[-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => window.FlowsUI.field.read(q.x + dx, q.y + dy)[3])))), pair), traced = [];
  const before = await read();
  for (const [k, q] of pair.entries()) { await page.mouse.move(left + 8, 470); await page.waitForTimeout(40); await page.mouse.move(left + L[q.a].x, L[q.a].y); await page.waitForTimeout(260); await settle(page); traced.push((await read())[k] - before[k]); }
  say(pair.length > 0 && traced.every((v) => v > 24) && (await state(page)).sel === null, "names: resting on a light draws its partners: " + traced);
  await page.mouse.move(left + 8, 470);
  const sector = (await labels()).filter((a) => a.kind === "sector").sort((a, b) => P.s.filter((s) => s === Number(b.key.slice(1))).length - P.s.filter((s) => s === Number(a.key.slice(1))).length)[0], s0 = Number(sector.key.slice(1)), clear = Array.from({ length: 24 }, (_, k) => sector.x + 4 + (sector.w - 8) * k / 23).find((x) => bare(x, sector.y + 9, -1));
  await press(clear, sector.y + 9);
  const there = await state(page), view = await page.evaluate(() => window.FlowsUI.field.view());
  L = await lights(page);
  const seen = L.map((l, i) => ({ ...l, i })).filter((l) => l.x >= 0 && l.x <= view.W && l.y >= 90 && l.y <= view.H - 100), mine = P.s.map((s, i) => (s === s0 ? i : -1)).filter((i) => i >= 0), inside = mine.filter((i) => L[i].x > 0 && L[i].x < view.W && L[i].y > 60 && L[i].y < view.H - 60).length;
  say(there.sel === null && there.cam.z >= 1.89 && there.cam.z <= 4.01 && inside >= mine.length * 0.6 && (await page.evaluate(() => document.getElementById("fld").dataset.level)) === "mid", "names: a press on a sector flies to it: " + JSON.stringify([there.cam.z, inside, mine.length]));
  await page.waitForTimeout(320);
  const said = await text(page, "fldSaid"), live = seen.filter((l) => LIVE.has(P.t[l.i]) && !Number.isNaN(truth("move", P.t[l.i]))), up = live.filter((l) => truth("move", P.t[l.i]) > 0).length;
  say(said.startsWith(up + " of " + live.length + " live names in view are up."), "names: inside the field the headline counts the names in view: " + said + " / " + up + " of " + live.length);
  const group = (await labels()).filter((a) => a.kind === "group" && a.y > 230 && a.y < 740 && bare(a.x + 8, a.y + 8, -1)).sort((a, b) => b.w - a.w)[0], g0 = group ? Number(group.key.slice(1)) : -1;
  if (group) await press(group.x + 8, group.y + 8);
  const deep = await state(page), G = await lights(page), kin = P.g.map((g, i) => (g === g0 ? i : -1)).filter((i) => i >= 0);
  say(kin.length > 0 && deep.cam.z >= 2.99 && deep.cam.z <= 7.01 && kin.filter((i) => G[i].x > 0 && G[i].x < view.W && G[i].y > 50 && G[i].y < view.H - 40).length >= kin.length * 0.8, "names: and a press on a group flies to the group: " + JSON.stringify([deep.cam.z, kin.length]));
  if (errors.length) faults.push("names: page error " + errors[0]);
  await context.close();
  const homes = async (hash) => { const o = await openField(browser, { world: WORLD, hash, ...opts }), out = await o.page.evaluate(() => Object.fromEntries(window.FlowsUI.field.labels().filter((l) => l.kind === "sector").map((l) => [l.key, [l.x, l.y]]))); await o.context.close(); return out; }, one = await homes(""), two = await homes("#lens=dealers"), moved = Object.keys(one).filter((k) => !two[k] || Math.hypot(one[k][0] - two[k][0], one[k][1] - two[k][1]) > 26);
  say(Object.keys(one).length === 11 && moved.length === 0, "names: a sector's name has one home, whichever lens the page opens with: " + moved);
  return faults;
}

async function judgeLines(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); }, mean = { short: [], through: [] };
  for (const c of ["60,-150", "140,-120", "-300,140", "-420,-60", "0,-40", "200,60"]) {
    await goHash(page, "#z=6&c=" + c);
    const L = await lights(page), { W, H } = await page.evaluate(() => { const v = window.FlowsUI.field.view(); return { W: v.W, H: v.H }; }), least = Math.min(W, H), own = [];
    for (const [a, b, r] of LEAF.pairs) {
      if (r < 0.5) continue;
      const dx = L[b].x - L[a].x, dy = L[b].y - L[a].y, len = Math.hypot(dx, dy), kind = len > least * 0.95 ? "through" : len < least * 0.3 && len > 60 ? "short" : null, nx = -dy / len, ny = dx / len;
      if (!kind) continue;
      for (let k = 0.2; k < 0.81; k += 0.05) {
        const x = L[a].x + dx * k, y = L[a].y + dy * k;
        if (x < 60 || y < 170 || x > W - 60 || y > H - 170 || L.some((l) => Math.hypot(l.x - x, l.y - y) < l.r + 26)) continue;
        own.push({ kind, x, y, nx, ny, ink: (0.1 + 0.3 * r * r) * (0.15 + 0.85 / (1 + (Math.hypot(LEAF.wide.x[a] - LEAF.wide.x[b], LEAF.wide.y[a] - LEAF.wide.y[b]) / 150) ** 2)) * (r >= 0.7 ? 1 : 0.81) });
        break;
      }
    }
    const got = await page.evaluate((own) => own.map((q) => { const at = (d) => window.FlowsUI.field.read(q.x + q.nx * d, q.y + q.ny * d)[3]; return Math.max(at(-1), at(0), at(1)) - Math.min(at(-5), at(5)); }), own);
    own.forEach((q, k) => mean[q.kind].push(got[k] / 255 / q.ink));
  }
  const mid = (list) => list.slice().sort((a, b) => a - b)[list.length >> 1], short = mid(mean.short), through = mid(mean.through);
  say(mean.short.length >= 6 && mean.through.length >= 6, "lines: there are both kinds in view: " + [mean.short.length, mean.through.length]);
  say(short > 0.45 && short < 1.2, "lines: one between two names in view is drawn at its strength: " + short.toFixed(2));
  say(through < short * 0.45, "lines: and one that only passes through is far fainter: " + through.toFixed(2) + " against " + short.toFixed(2));
  if (errors.length) faults.push("lines: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeColumn(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, width: 2560, height: 1440, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const read = () => page.evaluate(() => { const el = document.getElementById("fldTop"); return { on: el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }), heads: [...el.querySelectorAll("p")].map((p) => p.textContent), rows: [...el.querySelectorAll("button")].map((b) => [b.querySelector("b").textContent, b.querySelector("i").textContent]) }; });
  const names = (id) => { const want = [...extremes(id, 10)].map((i) => P.t[i]); return want; }, print = { move: (v) => (v > 0 ? "+" : MINUS) + Math.abs(v).toFixed(1), reports: (v) => String(v) };
  const a = await read(), want = names("move");
  say(a.on && a.heads.join() === "Up most,Down most" && a.rows.map((r) => r[0]).join() === want.join() && a.rows.every(([t, v]) => v === print.move(truth("move", t))), "column: on a wide window the lens's extremes stand beside the field: " + JSON.stringify(a.rows.slice(0, 6)) + " / " + want.slice(0, 6));
  await page.hover("#fldTop li:nth-child(2) button");
  await settle(page);
  const i = AT.get(a.rows[1][0]), ring = await page.evaluate((k) => window.FlowsUI.field.labels().find((l) => l.i === k && l.kind === "name"), i);
  say(ring && ring.h > 24, "column: pointing at a row finds its light: " + JSON.stringify(ring));
  await lens(page, "reports");
  const b = await read(), next = names("reports");
  say(b.on && b.heads.join() === "Next to report" && b.rows.map((r) => r[0]).join() === next.join() && b.rows.every(([t, v]) => v === print.reports(truth("reports", t))), "column: and follow the lens: " + JSON.stringify(b.rows.slice(0, 4)) + " / " + next.slice(0, 4));
  await page.click("#fldTop li:nth-child(3) button");
  await settle(page);
  say((await state(page)).sel === next[2] && !(await read()).on && (await page.evaluate(() => document.activeElement.id)) === "fldCur", "column: a row picks its name and gives way to the panel");
  await page.keyboard.press("Escape");
  await settle(page);
  say((await read()).on, "column: and comes back when the name is let go");
  await page.keyboard.press("+");
  await settle(page);
  await page.keyboard.press("+");
  await settle(page);
  await page.waitForTimeout(500);
  say(!(await read()).on, "column: inside the field it is gone");
  if (errors.length) faults.push("column: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeOpening(browser, opts = {}) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); }, spot = LEAF.wide, reach = P.t.map((_, i) => Math.hypot(spot.x[i] / P.shapes.wide[0], spot.y[i] / P.shapes.wide[1])), core = P.t.filter((_, i) => reach[i] < 0.3), rim = P.t.filter((_, i) => reach[i] > 0.85);
  const init = "(() => { const raf = window.requestAnimationFrame.bind(window), own = " + JSON.stringify([core, rim]) + "; window.__seen = []; let at = 0, last = -1; window.requestAnimationFrame = (f) => raf((t) => { if (t !== last) { last = t; at += 30; } f(at); const F = window.FlowsUI && window.FlowsUI.field; if (F && F.view() && window.__seen.length < 400) window.__seen.push(own.map((l) => l.reduce((a, x) => a + F.light(x).alpha, 0) / l.length)); }); })();";
  const { page, context, errors } = await openField(browser, { world: WORLD, init, ...opts });
  await settle(page, 12000);
  const seen = await page.evaluate(() => window.__seen), end = seen[seen.length - 1], part = seen.map(([c, r]) => [c / end[0], r / end[1]]);
  say(core.length > 5 && rim.length > 5 && end[0] > 0.3 && end[1] > 0.3 && (await lights(page)).every((l) => l.alpha > 0.2), "opening: every light is lit at the end: " + end);
  say(part.some(([c, r]) => c > 0.5 && r < c * 0.6) && part.every(([c], k) => k === 0 || c > part[k - 1][0] - 0.02), "opening: the lights come up from the centre outward: " + part.filter((_, k) => k % 6 === 0).slice(0, 10).map((p) => p.map((v) => v.toFixed(2)).join("/")));
  if (errors.length) faults.push("opening: page error " + errors[0]);
  await context.close();
  const calm = await openField(browser, { world: WORLD, motion: false, init, ...opts }), own = await calm.page.evaluate(() => window.__seen);
  say(own.length > 0 && own.every(([c, r]) => c > end[0] * 0.98 && r > end[1] * 0.98), "opening: and are simply there for a reader who asked for no motion: " + JSON.stringify(own.slice(0, 2)));
  await calm.context.close();
  return faults;
}

async function judgePhone(browser, opts = {}) {
  const { page, context, errors } = await openField(browser, { world: WORLD, width: 390, height: 844, touch: true, dpr: 2, ...opts }), faults = [], say = (c, m) => { if (!c) faults.push(m); };
  const sizes = await page.evaluate(() => [...document.querySelectorAll("#fld button, #fld input, #fld a")].filter((el) => el.checkVisibility({ checkVisibilityCSS: true }) && el.id !== "fldCur").map((el) => { const r = el.getBoundingClientRect(); return { id: el.id || el.className || el.textContent, w: r.width, h: r.height, x: r.left, r: r.right }; }).filter((b) => b.r > 0 && b.x < 390 && (b.w < 43.5 || b.h < 43.5)));
  say(sizes.length === 0, "phone: every control is a thumb wide: " + JSON.stringify(sizes));
  const calm = await footLight(page, ".fld-head h1");
  await goHash(page, "#z=3");
  await page.waitForTimeout(400);
  const level = await page.evaluate(() => document.getElementById("fld").dataset.level), lit = await footLight(page, ".fld-head h1");
  say(level === "mid", "phone: the view is inside the field when the title is read again: " + level);
  say(calm > 200 && lit >= calm - 4, "phone: the title is as bright inside the field as over all of it: " + [calm, lit]);
  await goHash(page, "#lens=premium");
  const burnt = await page.evaluate(() => { const c = [...document.querySelectorAll("#fldPlane canvas")].find((q) => !q.classList.contains("fld-ink")), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let hot = 0, on = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; if (a > 0.25) on++; if (Math.min(d[i], d[i + 1], d[i + 2]) * a > 200) hot++; } return hot / on; });
  say(burnt < 0.0025, "phone: a crowd of bright names is not burnt to white: " + (burnt * 100).toFixed(2) + "%");
  await goHash(page, "");
  const wheel = await page.evaluate(() => { const s = document.querySelector(".fld-strip"), tabs = document.querySelector(".fx-tabs, .fx-tabbar, #fxTabs"); return { shown: s.checkVisibility(), bottom: s.getBoundingClientRect().bottom, bar: tabs && tabs.checkVisibility() ? tabs.getBoundingClientRect().top : 844 }; });
  say(wheel.shown && wheel.bottom <= wheel.bar + 1, "phone: the lenses run along the bottom, above the tab bar: " + JSON.stringify(wheel));
  await page.evaluate(() => { const s = document.querySelector(".fld-strip"), b = s.children[2]; s.scrollTo({ left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: "instant" }); });
  await page.waitForTimeout(420);
  await settle(page);
  say((await state(page)).lens === "vol", "phone: a swipe of the strip changes the lens: " + (await state(page)).lens);
  const L = await lights(page), big = L.map((l, i) => ({ ...l, i })).filter((l) => l.r > 3 && l.y > 520 && l.y < 640).sort((a, b) => b.r - a.r)[0];
  await page.touchscreen.tap(big.x, big.y);
  await settle(page);
  const sheet = await page.evaluate(() => { const r = document.getElementById("fldPeek").getBoundingClientRect(), t = document.getElementById("fldTime"); return { x: r.left, w: r.width, top: r.top, name: document.querySelector("#fldPeek h2").textContent, bar: getComputedStyle(t).visibility, thin: [...document.querySelectorAll("#fldPeek button, #fldPeek a")].filter((el) => el.checkVisibility()).map((el) => el.getBoundingClientRect()).filter((q) => q.height < 43.5 && q.right > 0 && q.left < 390).length }; }), after = (await lights(page))[big.i];
  say(sheet.name === P.t[big.i] && sheet.x === 0 && sheet.w === 390 && sheet.top > 844 * 0.36 && sheet.bar === "hidden", "phone: a tap opens the name as a sheet: " + JSON.stringify(sheet) + " " + P.t[big.i]);
  say(after.y < sheet.top - 8 && after.y > 90, "phone: and the light stays in view above it: " + after.y.toFixed(0) + " " + sheet.top.toFixed(0));
  say(sheet.thin <= 1, "phone: the sheet's own controls are a thumb tall: " + sheet.thin);
  await page.click("#fldPeek .fld-pk-x");
  await settle(page);
  await page.click("#fldViewB");
  await page.waitForTimeout(200);
  const list = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - document.documentElement.clientWidth, rows: document.querySelectorAll("#fldList tbody tr[data-i]").length, h: document.querySelector("#fldList tbody tr[data-i]").getBoundingClientRect().height, cols: [...document.querySelectorAll("#fldList thead th")].filter((h) => h.checkVisibility()).length }));
  say(list.x <= 0 && list.rows === P.n && list.h >= 44 && list.cols === 3, "phone: the list fits without a sideways scroll: " + JSON.stringify(list));
  if (errors.length) faults.push("phone: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeStates(browser, opts = {}) {
  const faults = [], say = (c, m) => { if (!c) faults.push(m); };
  {
    const { page, context } = await openField(browser, { world: WORLD, wait: false, over: { "/api/flows/field": () => ({ v: 1, status: "pending", reason: "No name has been stored yet.", n: 0 }) }, ...opts });
    await page.waitForTimeout(900);
    const s = await page.evaluate(() => [document.getElementById("fldWait").textContent, document.querySelectorAll("#fldWait button").length, document.getElementById("fldStatus").textContent]);
    say(s[0] === "The field is drawn after the first nightly run." && s[1] === 0 && s[2] === s[0], "states: with nothing stored it says when it will be drawn: " + s);
    await context.close();
  }
  for (const route of ["/api/flows/field", "/api/flows/universe"]) {
    let calls = 0;
    const { page, context, errors } = await openField(browser, { world: WORLD, wait: false, over: { [route]: () => (++calls === 1 ? 503 : route.endsWith("field") ? P : U) }, ...opts });
    await page.waitForTimeout(900);
    const s = await page.evaluate(() => [document.getElementById("fldWait").textContent, document.getElementById("fld").dataset.state]);
    say(/could not be read\.Try again$/.test(s[0]) && s[1] === "failed", "states: a failed read of " + route + " says so and offers another: " + s);
    await page.click("#fldWait button", { timeout: 1500 }).catch(() => {});
    await page.waitForFunction(() => document.getElementById("fld").dataset.state === "ok", null, { timeout: 6000 }).catch(() => {});
    say((await page.evaluate(() => document.getElementById("fld").dataset.state)) === "ok" && errors.length === 0, "states: and Try again draws it: " + errors);
    await context.close();
  }
  {
    const { page, context, errors } = await openField(browser, { world: WORLD, over: { "/api/flows/lk": () => 503, "/api/flows/flowalerts": () => 503 }, ...opts }), s = await page.evaluate(() => [document.getElementById("fldStamp").textContent, document.getElementById("fldTime").hidden, document.getElementById("fldSaid").textContent]), L = await lights(page);
    say(s[0] === P.n + " names \u00b7 Dec 18 close" && s[1] && /^\d+ of \d+ names are up\./.test(s[2]) && errors.length === 0, "states: with no live read the last close stands and is dated: " + s + errors);
    say(P.t.every((t, i) => near(L[i].value === null ? NaN : L[i].value, Math.log(1 + cell("chg", t)) / cell("sig", t))) && P.t.every((t, i) => L[i].ring === (Number.isNaN(cell("sig", t)) ? 1 : 0)), "states: every light then holds the close's own move");
    await context.close();
  }
  {
    const quiet = fieldWorld({ live: false }), { page, context } = await openField(browser, { world: quiet, ...opts }), s = await page.evaluate(() => [document.getElementById("fldTime").hidden, document.getElementById("fldClock").textContent, document.getElementById("fldStamp").textContent]);
    say(!s[0] && s[2].endsWith("Dec 18 close"), "states: before the open the last session can be replayed: " + s);
    await context.close();
  }
  {
    const { page, context } = await openField(browser, { world: WORLD, forced: "active", ...opts }), s = await page.evaluate(() => [document.getElementById("fld").dataset.view, document.getElementById("fldList").checkVisibility(), document.getElementById("fldPlane").checkVisibility(), document.querySelectorAll("#fldList tbody tr[data-i]").length]);
    say(s[0] === "list" && s[1] && !s[2] && s[3] === P.n, "states: forced colours show the list: " + s);
    await context.close();
  }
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

async function judgeKept(browser, opts = {}) {
  const live = await onRail(browser, { hash: "#v=list", ...opts }), { page, context, errors } = live, faults = [], say = (c, m) => { if (!c) faults.push(m); };
  if (!live.push) { await context.close(); return ["kept: the list never reached the rail"]; }
  const order = () => page.evaluate(() => [...document.querySelectorAll("#fldList tbody tr[data-i]")].map((r) => r.querySelector("b").textContent)), was = await order(), who = was[LIVE.size - 4], reader = was[6];
  await page.evaluate((t) => { const rows = [...document.querySelectorAll("#fldList tbody tr[data-i]")]; rows.forEach((r) => { r.__mine = r.querySelector("b").textContent; }); window.__writes = 0; new MutationObserver((list) => { window.__writes += list.length; }).observe(document.querySelector("#fldList tbody"), { childList: true, subtree: true, characterData: true, attributes: true }); rows.find((r) => r.__mine === t).querySelector("a").focus(); }, reader);
  const cells = (t) => page.evaluate((x) => { const r = [...document.querySelectorAll("#fldList tbody tr[data-i]")].find((q) => q.querySelector("b").textContent === x); return { mine: r.__mine === x, all: [...document.querySelectorAll("#fldList tbody tr[data-i]")].every((q) => q.__mine === q.querySelector("b").textContent), px: r.children[3].textContent, at: document.activeElement.closest("tr") ? document.activeElement.closest("tr").querySelector("b").textContent : null, writes: window.__writes }; }, t);
  await live.price(reader, strip(reader, "px"));
  await page.waitForTimeout(1300);
  const calm = await cells(who);
  say(calm.writes === 0, "kept: a refresh that changes nothing writes nothing: " + calm.writes);
  const to = Number((strip(who, "prev") * 1.6).toFixed(2));
  await live.price(who, to);
  await page.waitForTimeout(1300);
  const held = await order(), seen = await cells(who);
  say(seen.px === to.toFixed(2) && seen.mine && seen.all && seen.at === reader, "kept: a live price is written into the row that is there, and the reader's focus stays: " + JSON.stringify(seen) + " " + to);
  say(held.join() === was.join(), "kept: no row moves while the reader is in the list: " + held.indexOf(who) + " from " + was.indexOf(who));
  await page.evaluate(() => document.activeElement.blur());
  await live.price(who, to * 1.01);
  await page.waitForTimeout(1300);
  const after = await order(), last = await cells(who);
  say(after[0] === who && last.all, "kept: and once the reader has left the row takes its place: " + after.slice(0, 3));
  if (errors.length) faults.push("kept: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeRail(browser, opts = {}) {
  const live = await onRail(browser, opts), { page, context, errors, asks } = live, faults = [], say = (c, m) => { if (!c) faults.push(m); }, who = WORLD.roster[2], base = strip(who, "px");
  say(asks.length > 0 && /k=px%2Cfl|k=px,fl|k=fl,px/.test(asks[0] || ""), "rail: the page asks the rail for prices and windows alone: " + asks[0]);
  if (!live.push) { await context.close(); return faults; }
  const calm = await page.evaluate(() => window.FlowsUI.field.state().paints), at = await page.evaluate(() => Date.now()), sum0 = await text(page, "fldSum");
  const win = { id: "w1", ts: at - 2000, t: who, cp: "C", k: 100, exp: "2027-01-15", prem: 9.4e6, askPrem: 9e6, bidPrem: 2e5, spanStart: new Date(at - 60000).toISOString(), spanEnd: new Date(at - 2000).toISOString(), oc: who + "270115C00100000", size: 900 };
  await live.push("fl", () => [win]);
  await page.waitForTimeout(420);
  const flare = await page.evaluate(() => ({ labels: window.FlowsUI.field.labels().filter((l) => l.kind === "flare").length, moving: window.FlowsUI.field.state().moving, paints: window.FlowsUI.field.state().paints }));
  say(flare.moving > 0 && flare.paints > calm, "rail: a window that arrives flares on the plane: " + JSON.stringify(flare) + " after " + calm);
  await page.waitForTimeout(2100);
  await settle(page);
  say((await state(page)).moving === 0, "rail: and goes out");
  const all = [...FLAGS.map((r) => r.p), 9.4e6].sort((x, y) => y - x).slice(0, 180), sum1 = await text(page, "fldSum");
  say(sum0 === tallyAt(1396) && sum1.startsWith(money(all.reduce((x, y) => x + y, 0)) + " in " + all.length + " flagged windows"), "rail: a window that arrives joins the session's count: " + sum0 + " / " + sum1);
  const to = Number((base * 1.05).toFixed(2));
  await live.price(who, to);
  await page.waitForTimeout(1300);
  await settle(page);
  const l = (await lights(page))[AT.get(who)], want = Math.log(to / strip(who, "prev")) / cell("sig", who);
  say(near(l.value, want, 1e-4), "rail: a streamed price moves its light: " + l.value + " / " + want);
  await goHash(page, "#z=4&c=40,-60");
  const view = () => page.evaluate(() => { const v = window.FlowsUI.field.view(); return [v.s0, v.ox, v.oy, v.x, v.y, v.z]; }), stood = await view();
  await live.price(who, to * 1.01);
  await page.waitForTimeout(1300);
  await settle(page);
  say(JSON.stringify(await view()) === JSON.stringify(stood) && (await lights(page))[AT.get(who)].value > l.value, "rail: a price that arrives while you are inside leaves the view where it is: " + JSON.stringify([stood, await view()]));
  if (errors.length) faults.push("rail: page error " + errors[0]);
  await context.close();
  return faults;
}

async function judgeAxe(page, where) {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => (await window.axe.run(document.querySelector("#flowsMain"), { rules: { region: { enabled: false } }, resultTypes: ["violations"] })).violations.map((v) => v.id + ": " + v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")));
  return found.map((f) => "axe on " + where + ": " + f);
}

const ONLY = process.env.FIELD_ONLY ? new RegExp(process.env.FIELD_ONLY) : null, wanted = (name) => !ONLY || ONLY.test(name);
const browser = await launch();
try {
  if (mine(1)) {
    for (const [W, H, o] of [[2560, 1440, {}], [1920, 1080, {}], [1440, 900, {}], [1440, 820, {}], [1024, 768, {}], [390, 844, { touch: true, dpr: 2 }], [360, 740, { touch: true, dpr: 2 }]]) {
      if (!wanted("WINDOW " + W + "x" + H)) continue;
      const { page, context, errors } = await openField(browser, { world: WORLD, width: W, height: H, ...o }), left = await page.evaluate(() => { const v = window.FlowsUI.field.view(); return [v.W, v.H]; }), size = { W: left[0], H: left[1], touch: Boolean(o.touch) };
      eq(await judgePlace(page, size), [], W + " by " + H + ": the lights");
      eq((await judgeLabels(page, { ...size, far: true, name: " at " + W })).faults, [], W + " by " + H + ": the labels");
      if (W === 1440 && H === 900) {
        eq(await judgePixels(page), [], "the pixels at the lights' own places");
        eq(await judgeAxe(page, "the map"), [], "axe on the map");
        for (const id of LENSES) { if (id !== "move") await lens(page, id); eq(await judgeLens(page, id), [], "the " + id + " lens"); eq((await judgeLabels(page, { ...size, far: true, name: " in " + id })).faults, [], "labels in " + id); }
        await lens(page, "move");
      }
      if (W === 1440 || W === 390) {
        const g = P.groups.map((x, k) => k).find((k) => P.g.filter((q) => q === k).length >= 8), own = P.g.map((q, i) => (q === g ? i : -1)).filter((i) => i >= 0), spot = LEAF[W >= H ? "wide" : "tall"], cx = own.reduce((a, i) => a + spot.x[i], 0) / own.length, cy = own.reduce((a, i) => a + spot.y[i], 0) / own.length;
        for (const [z, kind, level] of [[3, "group", "mid"], [8, "name", "near"]]) {
          await goHash(page, "#z=" + z + "&c=" + cx.toFixed(0) + "," + cy.toFixed(0));
          const got = await judgeLabels(page, { ...size, name: " at zoom " + z });
          eq(got.faults, [], "labels at zoom " + z + " at " + W);
          ok(got.kinds[kind] > 0 && got.kinds.sector === 0 && (await page.evaluate(() => document.getElementById("fld").dataset.level)) === level, "ZOOM " + z + " at " + W + " names " + kind + "s: " + JSON.stringify(got.kinds));
        }
      }
      eq(errors, [], W + " by " + H + ": no page error");
      await context.close();
    }
    const soft = wanted("PAINTERS") ? await launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }) : null;
    if (soft) try {
      const { page, context, errors } = await openField(soft, { world: WORLD, width: 1200, height: 760 });
      const compare = async (where) => {
        const L = await lights(page), size = await page.evaluate(() => { const v = window.FlowsUI.field.view(); return [v.W, v.H]; }), spots = [];
        L.map((l, i) => ({ ...l, i })).filter((l) => l.x > 24 && l.y > 24 && l.x < size[0] - 24 && l.y < size[1] - 24).sort((a, b) => b.glow - a.glow || b.r - a.r).filter((l, k) => k < 40 || k % 19 === 0).forEach((l) => { spots.push(["core", l.x, l.y]); if (l.r > 5) spots.push(["body", l.x + l.r * 0.6, l.y], ["halo", l.x, l.y + l.r + 7]); });
        for (let k = 0; k < 60; k++) spots.push(["ground", 30 + (k * 197) % (size[0] - 60), 90 + (k * 131) % (size[1] - 120)]);
        const read = () => page.evaluate((s) => s.map(([, x, y]) => window.FlowsUI.field.read(x, y)), spots), flat = await read(), kind = await page.evaluate(() => window.FlowsUI.field.repaint("gl"));
        ok(kind === "gl", where + ": the second painter is WebGL");
        const glow = await read(), gap = flat.map((c, k) => { const a = c[3] / 255, two = [c[0] * a, c[1] * a, c[2] * a, c[3]]; return Math.max(...two.map((v, q) => Math.abs(v - glow[k][q]))); }), sorted = gap.slice().sort((a, b) => a - b), mid = sorted[sorted.length >> 1], p95 = sorted[Math.floor(sorted.length * 0.95)];
        console.log("  " + where + ": the painters differ by " + mid.toFixed(1) + " at the median and " + p95.toFixed(1) + " at the 95th of 255 over " + spots.length + " points");
        ok(mid <= 4 && p95 <= 26, where + ": BOTH PAINTERS DRAW ONE PICTURE: " + spots.length + " points, median gap " + mid.toFixed(1) + " and 95th " + p95.toFixed(1) + " of 255");
        const lit = spots.map(([w], k) => [w, Math.max(...glow[k].slice(0, 3))]).filter(([w]) => w === "core").slice(0, 20);
        ok(lit.length > 8 && lit.every(([, v]) => v > 50), where + ": and the brightest lights are lit in both: " + lit.map(([, v]) => v));
        await page.evaluate(() => window.FlowsUI.field.repaint("2d"));
        return p95;
      };
      await compare("the whole field");
      await goHash(page, "#z=5&c=60,-120&lens=vol");
      await compare("a closer view");
      ok(errors.length === 0, "no page error in either painter: " + errors);
      const lost = await page.evaluate(async () => { const F = window.FlowsUI.field; F.repaint("gl"); const c = document.querySelector("#fldPlane canvas"), gl = c.getContext("webgl2"); gl.getExtension("WEBGL_lose_context").loseContext(); await new Promise((r) => setTimeout(r, 400)); return [F.state().painter, document.querySelectorAll("#fldPlane canvas").length, document.getElementById("fld").dataset.paint]; });
      eq(lost, ["2d", 2, "2d"], "A LOST CONTEXT hands the plane to the other painter");
      await context.close();
      const auto = await openField(soft, { world: WORLD, width: 900, height: 700, paint: "auto" });
      eq(await auto.page.evaluate(() => window.FlowsUI.field.state().painter), "2d", "A SOFTWARE RASTERISER gets the 2D painter by itself");
      await auto.context.close();
    } finally { await soft.close(); }
  }

  if (mine(2) || mine(3)) {
    const touchable = [["THE KEYBOARD", judgeKeys], ["THE POINTER", judgeHands], ["THE NAMES", judgeNames], ["THE LINES", judgeLines], ["THE COLUMN", judgeColumn], ["THE ADDRESS", judgeAddress], ["THE LEGEND AS A FILTER", judgeRange], ["THE LIST", judgeList], ["THE WIDE LIST", judgeWideList]], timed = [["THE REPLAY", judgeReplay], ["A HALF DAY", judgeHalf], ["AT REST", judgeStill], ["THE OPENING", judgeOpening], ["REDUCED MOTION", judgeCalm], ["THE PHONE", judgePhone], ["THE STATES", judgeStates], ["THE LIVE RAIL", judgeRail], ["THE LIVE LIST", judgeKept]];
    for (const [name, judge] of [...(mine(2) ? touchable : []), ...(mine(3) ? timed : [])]) if (wanted(name)) { const t0 = Date.now(); eq(await judge(browser), [], name); console.log("  " + name.toLowerCase() + ": " + ((Date.now() - t0) / 1000).toFixed(1) + " s"); }
    if (mine(2) && wanted("AXE")) {
      const few = fieldWorld({ n: 200, seed: 9 }), one = "s=" + few.roster[3];
      for (const [where, o] of [["the panel", { hash: "#" + one }], ["the list", { hash: "#v=list&" + one }], ["the wide window", { width: 1920, height: 1080 }], ["the phone's sheet", { hash: "#" + one, width: 390, height: 844, touch: true, dpr: 2 }]]) { const t0 = Date.now(), { page, context } = await openField(browser, { world: few, ...o }); if (where === "the wide window") ok(await page.evaluate(() => document.getElementById("fldTop").checkVisibility()), "the column is on the page axe reads"); eq(await judgeAxe(page, where), [], "axe on " + where); await context.close(); console.log("  axe on " + where + ": " + ((Date.now() - t0) / 1000).toFixed(1) + " s"); }
    }
    if (mine(2) && wanted("HOSTILE")) {
      const hostile = structuredClone(WORLD), bad = '<img src=x onerror="window.__owned=1">';
      hostile.names.nm = hostile.names.nm.map(() => bad);
      const { page, context } = await openField(browser, { world: hostile, hash: "#v=list&s=" + WORLD.roster[3] });
      await page.waitForTimeout(300);
      eq(await page.evaluate(() => [window.__owned === undefined, document.querySelectorAll("#fld img[src='x']").length, document.querySelector("#fldPeek .fld-pk-h p").textContent.startsWith("<img")]), [true, 0, true], "A HOSTILE NAME is text everywhere");
      await context.close();
    }
  }

  if (mine(4) || mine(5)) {
    const kindOf = (file) => (file.endsWith(".css") ? "assets/css/" : "assets/js/"), source = (file) => fs.readFileSync(path.join(ROOT, kindOf(file), file), "utf8");
    const planted = async (file, edits, judge) => { const body = applyTransforms(source(file), edits, file); return judge({ serve: (p) => (p === "/" + kindOf(file) + file ? body : null) }); };
    const on = (judge) => async (opts) => { const { page, context } = await openField(browser, { world: WORLD, ...opts }); const v = await page.evaluate(() => { const q = window.FlowsUI.field.view(); return { W: q.W, H: q.H }; }); try { const out = await judge(page, { ...v, touch: false }); return Array.isArray(out) ? out : out.faults; } finally { await context.close(); } };
    const place = on(judgePlace), labels = on((page, size) => judgeLabels(page, { ...size, far: true })), crowd = on(async (page, size) => { await lens(page, "premium"); const out = await judgeLabels(page, { ...size, far: true }); return out.apart ? out.faults : [...out.faults, "labels: a crowded lens sets no ticker apart"]; }), move = on((page) => judgeLens(page, "move")), pixels = on(judgePixels), flow = on(async (page) => { await lens(page, "flow"); return judgeLens(page, "flow"); }), by = (judge) => (opts) => judge(browser, opts);
    for (const [name, judge] of [["place", place], ["labels", labels], ["crowded labels", crowd], ["move", move], ["pixels", pixels], ["flow", flow]]) if (mine(4) && wanted("RIGHT")) eq(await judge({}), [], "the right build passes the " + name + " judge the plants are held to");
    const wrong = [
      ["the field drawn upside down", "flows-field-model.js", [["toY: (y) => fit.oy + (y - cam.y) * s,", "toY: (y) => fit.oy - (y - cam.y) * s,"]], place, /place/],
      ["the controls not kept clear", "flows-field.js", [["|| rects.some((q) => meets(f, q))", ""]], place, /control/],
      ["radius by the square of the zoom", "flows-field-model.js", [["k: fit.s0 * Math.sqrt(cam.z)", "k: fit.s0 * fit.s0"]], place, /size/],
      ["the column laid over the lights", "flows-field.js", [["if (free(fit, [box])) to = fit;", "to = fit;"]], place, /control/],
      ["labels laid without looking", "flows-field-model.js", [["r.x + r.w > W - 2 || r.y + r.h > H - 2 || hits(r, it, over)) continue;", "r.x + r.w > W - 2 || r.y + r.h > H - 2) continue;"]], labels, /meet|covers|control/],
      ["every name forced over its neighbours", "flows-field-ink.js", [["must = card || ((r > (small ? 9 : 12) || S.tops.has(i)) && !(kin && !kin.has(i)));", "must = true;"]], crowd, /only a large light/],
      ["a large light left without its name", "flows-field-ink.js", [["must = card || ((r > (small ? 9 : 12) || S.tops.has(i)) && !(kin && !kin.has(i)));", "must = card || (S.tops.has(i) && !(kin && !kin.has(i)));"]], crowd, /large light has no name/],
      ["a ticker set apart with no leader", "flows-field-ink.js", [["if (!card && o.side >= 8) {", "if (false) {"]], crowd, /no leader/],
      ["sector names left out", "flows-field-ink.js", [["if (L.far > 0.02) for (const q of S.sectorAt) {", "if (L.far > 0.02) for (const q of S.sectorAt.slice(1)) {"]], labels, /eleven/],
      ["red for up", "flows-field.js", [["lens.kind === \"sign\" ? (p > 0 ? I.up : I.down)", "lens.kind === \"sign\" ? (p > 0 ? I.down : I.up)"]], move, /wrong side/],
      ["an older reading drawn as live", "flows-field.js", [["t.ring[i] = held || !has || (live && !(S.m.prem[i] > 0)) ? 1 : 0;", "t.ring[i] = 0;"]], move, /ring/],
      ["the brightest are the quietest", "flows-field.js", [["let a = has ? 0.62 + 0.38 * soft(0.05, 0.5, size) : 0.4, g = M.glowOf(lens, p)", "let a = has ? 0.62 + 0.38 * soft(0.05, 0.5, size) : 0.4, g = M.glowOf(lens, 1 - size)"]], move, /brighter/],
      ["one size for every premium", "flows-field.js", [["rad = live ? flowSpot().rad : f.r", "rad = f.r"]], flow, /area/],
      ["lights drawn beside their places", "flows-field-paint.js", [["const X = v.toX(spot.x[i]), Y = v.toY(spot.y[i]), R = Math.max(min, rad[i] * v.k), a = alpha[i];", "const X = v.toX(spot.x[i]) + 24, Y = v.toY(spot.y[i]), R = Math.max(min, rad[i] * v.k), a = alpha[i];"]], pixels, /pixels/],
      ["a wheel that zooms about the middle", "flows-field.js", [["S.cam = M.held({ x: px - (x - S.fit.ox) / s, y: py - (y - S.fit.oy) / s, z }, S.spot);", "S.cam = M.held({ x: S.cam.x, y: S.cam.y, z }, S.spot);"]], by(judgeHands), /about the pointer/],
      ["a flick that stops dead", "flows-field.js", [["if (dt > 0 && dt < 200 && e.timeStamp - b[0] < 60 && !still()) coast(", "if (false) coast("]], by(judgeHands), /glides/],
      ["Escape that lets go before it steps out", "flows-field.js", [["if (S.cam.z > 1.02 || Math.abs(S.cam.x) > 1 || Math.abs(S.cam.y) > 1) {", "if (S.sel < 0 && S.cam.z > 1.02) {"]], by(judgeKeys), /steps out/],
      ["partners of the wrong name", "flows-field.js", [["partners: f.partners[i].map(", "partners: f.partners[(i + 1) % f.n].map("]], by(judgeKeys), /partners/],
      ["the address forgets the name", "flows-field.js", [["s: S.sel >= 0 ? S.field.t[S.sel] : S.want || null,", "s: null,"]], by(judgeAddress), /address/],
      ["a range that dims what it keeps", "flows-field.js", [["if (S.filter && !inside(i)) { a = 0.1; g = 0; }", "if (S.filter && inside(i)) { a = 0.1; g = 0; }"]], by(judgeRange), /range/],
      ["the list by the alphabet alone", "flows-field-panels.js", [["return (y - x) * way || a - b;", "return a - b;"]], by(judgeList), /list/],
      ["six columns of one measure", "flows-field-panels.js", [["const v = o.measure(lens.id, i), pct", "const v = o.measure(o.lens.id, i), pct"]], by(judgeWideList), /its own/],
      ["an older name without its ring", "flows-field-panels.js", [["flag(r.name, \"data-old\", older ? \"\" : null)", "flag(r.name, \"data-old\", null)"]], by(judgeWideList), /ring/],
      ["a table whose corners leave the pane", "flows-field.css", [["container: fldlist / inline-size; overflow: clip;", "container: fldlist / inline-size;"]], by(judgeWideList), /corner/],
      ["a list made new at every refresh", "flows-field-panels.js", [["r = lines[i] || (lines[i] = build(i, o.field))", "r = lines[i] = build(i, o.field)"], ["if (order === seats || (live && seats && busy())) return;", ""]], by(judgeKept), /writes nothing/],
      ["rows that move under the reader", "flows-field-panels.js", [["if (order === seats || (live && seats && busy())) return;", "if (order === seats) return;"]], by(judgeKept), /no row moves/],
      ["the counter for the whole session", "flows-field.js", [["tally: M.tally(S.session, to === null ? S.session.end : to) });\n    if (flip", "tally: M.tally(S.session, S.session.end) });\n    if (flip"]], by(judgeReplay), /counter/],
      ["a replay twice as fast", "flows-field.js", [["PLAY_S = 25", "PLAY_S = 12"]], by(judgeReplay), /25 seconds/],
      ["lines that cross the view at full strength", "flows-field.js", [["l.fade = fade;", "l.fade = 0;"]], by(judgeLines), /only passes through/],
      ["a half day with a whole day's bar", "flows-field.js", [["HALF.has(day) ? 210 : 390", "390"]], by(judgeHalf), /half day/],
      ["a loop that never rests", "flows-field.js", [["if (jobs.size) wake();\n  }", "wake();\n  }"]], by(judgeStill), /rest/],
      ["motion for a reader who asked for none", "flows-field.js", [["const still = () => UI.reduced();", "const still = () => false;"]], by(judgeCalm), /calm/],
      ["a sheet over the light it names", "flows-field.js", [["return S.small ? { x: S.W / 2, y: (r.top - p.top + 110) / 2 }", "return S.small ? { x: S.W / 2, y: S.H - 60 }"]], by(judgePhone), /phone/],
      ["halos that burn a small window out", "flows-field.js", [["36 * Math.max(1, 0.9 / (S.fit ? S.fit.s0 : 0.9))", "36"]], by(judgePhone), /burnt to white/],
      ["the headline's plate laid over the title", "flows-field.css", [[".flows-body .fld-head { position: absolute; z-index: 4;", ".flows-body .fld-head { position: absolute; z-index: 3;"]], by(judgePhone), /title is as bright/],
      ["a failed read left silent", "flows-field.js", [["wait(field && field.status === \"pending\" ? \"The field is drawn after the first nightly run.\" : \"The field could not be read.\", !(field && field.status === \"pending\"));", "wait(null);"]], by(judgeStates), /states/],
      ["an arrival that shows nothing", "flows-field.js", [["if (S.view === \"list\") table(true); else wake();\n        arrive(more);", "if (S.view === \"list\") table(true); else wake();"]], by(judgeRail), /flares/],
      ["an arrival that is not counted", "flows-field.js", [["const sent = UI.rt && typeof UI.rt.alerts === \"function\" && UI.rt.feeds(\"fl\") ? UI.rt.alerts().rows || [] : [],", "const sent = [],"]], by(judgeRail), /joins the session|flares/],
      ["a price that moves the view", "flows-field.js", [["if (ink) { if (far())", "{ if (far())"]], by(judgeRail), /leaves the view/],
      ["a ticker that cannot be pressed", "flows-field.js", [["(q.i >= 0 || q.kind === \"sector\" || q.kind === \"group\") && over(q, x, y)", "(q.kind === \"sector\" || q.kind === \"group\") && over(q, x, y)"]], by(judgeNames), /press on a ticker/],
      ["sector names that move with the lens", "flows-field.js", [["S.sectorAt = M.sectorSpots(S.field, S.spot, v, sizes,", "S.sectorAt = M.sectorSpots(S.field, S.spot, v, S.lens === \"dealers\" ? sizes.map((q) => ({ w: q.w * 2.4, h: q.h * 2.4 })) : sizes,"]], by(judgeNames), /one home/],
      ["a sector that leads nowhere", "flows-field.js", [["      if (to) fly(to);\n    };", "    };"]], by(judgeNames), /flies to it/],
      ["partners shown only after a press", "flows-field.js", [["S.trace = S.hover; tie(200);", ""]], by(judgeNames), /draws its partners/],
      ["the whole field's headline inside a view", "flows-field.js", [["if (near) use = seen;", ""]], by(judgeNames), /names in view/],
      ["a row that points at nothing", "flows-field-panels.js", [["onpointerenter: () => on.point(i),", ""]], by(judgeColumn), /finds its light/],
      ["an opening that leaves the rim dark", "flows-field.js", [["dawn(); } wake(); };", "dawn(); S.look.alpha.fill(0); jobs.delete(\"look\"); } wake(); };"]], by(judgeOpening), /lit at the end/],
      ["an opening for a reader who asked for none", "flows-field.js", [["if (still() || S.view !== \"map\") return;", "if (S.view !== \"map\") return;"], ["if (still() || !(ms > 0)) { jobs.delete(name);", "if (!(ms > 0)) { jobs.delete(name);"]], by(judgeOpening), /simply there/],
    ];
    let held = 0;
    for (const [k, [name, file, edits, judge, expect]] of wrong.entries()) {
      if (!wanted(name) || !mine(k % 2 ? 5 : 4)) continue;
      held++;
      const out = await planted(file, edits, judge).catch((error) => ["threw: " + String(error && error.message || error).split("\n")[0]]);
      ok(out.length > 0 && out.some((f) => expect.test(f)), "PLANTED: " + name + " is caught: " + (out[0] || "nothing"));
    }
    console.log("  " + held + " of " + wrong.length + " planted wrong builds of the page run, each caught");
  }
} finally {
  await browser.close();
}

console.log("\u2713 flows-field-render" + (PART[1] > 1 ? " (part " + PART[0] + " of " + PART[1] + ")" : "") + ": " + checks + " assertions passed");
