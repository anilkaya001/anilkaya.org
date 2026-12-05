import assert from "node:assert/strict";
import { launch } from "./lib/browser.mjs";
import * as W from "./lib/optics-world.mjs";
import * as B from "../scripts/build-flows-glass.mjs";
import * as O from "../shared/flows-optics.js";
import * as PAGES from "../shared/flows-pages.js";
import fs from "node:fs";
import { applyMode, clearMode, LENS_GATE_CODE, LENS_GATE_SCRIPT } from "./lib/glass-world.mjs";

const ONLY = process.env.OPTICS_ONLY ? new RegExp(process.env.OPTICS_ONLY) : null;
const WANT = (process.env.OPTICS_ENGINES || "").split(",").map((s) => s.trim()).filter(Boolean);
const on = (name) => !ONLY || ONLY.test(name);

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

const RIM_SLACK = 5;
const LENS_SIZES = { "knob-6": { width: 96, height: 28 }, "knob-8": { width: 96, height: 28 }, "float-22": { width: 200, height: 140 }, "chrome-top": { width: 200, height: 50 } };
const RIM_SIZES = { "pane-22": { width: 200, height: 140 }, "pane-14": { width: 160, height: 60 }, "chrome-22": { width: 200, height: 140 }, "chrome-top": { width: 200, height: 50 }, "float-22": { width: 200, height: 140 }, "knob-6": { width: 96, height: 28 }, "knob-8": { width: 96, height: 28 }, "control-10": { width: 120, height: 36 } };
const scene = O.sceneOf();
const GATE = (() => {
  const source = fs.readFileSync(new URL(".." + LENS_GATE_SCRIPT, import.meta.url), "utf8");
  assert.ok(source.includes(LENS_GATE_CODE), "the shell script carries the engine gate this suite runs");
  return LENS_GATE_CODE;
})();
const lensStep = (surface) => B.lensScale(surface) / 255;

async function lensOn(page, surface, size, back = "code", phase = null) {
  const token = await W.tokenValue(page, "--gl-back-" + surface.id);
  const url = W.lensUrlOf(token);
  await W.setProbe(page, { ...size, radius: surface.radius, style: url ? `-webkit-backdrop-filter:url("${url}");backdrop-filter:url("${url}");` : "", back, phase });
  await W.settle(page, 160);
  return { token, url };
}

async function lensFaults(world, surface) {
  const { page, dsf } = world;
  const size = LENS_SIZES[surface.id];
  const { slab } = B.tileOf(surface);
  const { token, url } = await lensOn(page, surface, size);
  const faults = [];
  if (!url || !url.startsWith(`/${B.GLASS_LENS}?v=${W.VERSION}#${surface.id}`)) faults.push(`--gl-back-${surface.id} names no lens of the generated file (${token.slice(0, 80)})`);
  if (!token.startsWith(`blur(`) || token.indexOf("url(") < token.indexOf("blur(")) faults.push(`--gl-back-${surface.id} does not frost before it bends (${token.slice(0, 80)})`);
  const rows = W.lensField(await W.shoot(page, size), surface, { ...size, dsf });
  const line = 0.5 + lensStep(surface) + 1e-9;
  const over = rows.filter((r) => r.miss > line);
  if (over.length) faults.push(`${over.length} of ${rows.length} pixels are displaced more than ${line.toFixed(3)} px from the leaf, first at (${over[0].x}, ${over[0].y}), ${over[0].d.toFixed(2)} px inside: the leaf says (${over[0].want.map((v) => v.toFixed(2)).join(", ")}), the page (${over[0].got.join(", ")})`);
  const inside = rows.filter((r) => r.d >= slab.w + 0.75);
  const stirred = inside.filter((r) => Math.hypot(...r.got) >= 0.25);
  if (stirred.length) faults.push(`${stirred.length} pixels of the interior, past the edge width, moved by a quarter of a pixel or more, first at (${stirred[0].x}, ${stirred[0].y})`);
  const strong = rows.filter((r) => Math.hypot(...r.want) >= 0.75);
  const moved = strong.filter((r) => Math.hypot(...r.got) >= 0.5 / dsf);
  if (O.peak(slab, O.slabIndex(slab)).size >= 0.75 && (!strong.length || moved.length < strong.length)) faults.push(`${strong.length - moved.length} of the ${strong.length} pixels the leaf moves by three quarters of a pixel or more did not move`);
  const outward = rows.filter((r) => Math.hypot(...r.want) >= 0.75 && r.got[0] * r.want[0] + r.got[1] * r.want[1] < 0);
  if (outward.length) faults.push(`${outward.length} pixels moved away from the inside of the surface`);
  const midY = (Math.floor(size.height * dsf / 2) + 0.5) / dsf, midX = (Math.floor(size.width * dsf / 2) + 0.5) / dsf;
  const across = rows.filter((r) => r.y === midY && r.x < slab.w + 1).sort((a, b) => a.x - b.x);
  const down = rows.filter((r) => r.x === midX && r.y < slab.w + 1).sort((a, b) => a.y - b.y);
  const diagonal = rows.filter((r) => r.x === r.y && r.x < B.tileOf(surface).size).sort((a, b) => a.x - b.x);
  return { faults, rows: rows.length, inside: inside.length, strong: strong.length, worst: rows.reduce((m, r) => Math.max(m, r.miss), 0), across, down, diagonal };
}

const said = (list, axis) => list.slice(0, 6).map((r) => `${r.d.toFixed(2)}: ${r.got[axis]}/${r.want[axis].toFixed(2)}`).join(", ");

async function gridFaults(world, surface, axis) {
  const { page } = world;
  const size = LENS_SIZES[surface.id];
  const { slab, size: tile } = B.tileOf(surface);
  const span = Math.ceil(slab.w) + 4;
  const other = surface.sides === "top" ? Math.floor(size.width / 2) : axis === 0 ? Math.floor(size.height / 2) : Math.floor(size.width / 2);
  const cornerRow = surface.sides === "top" ? null : Math.max(1, Math.round(B.tileOf(surface).box * 0.32));
  const faults = [];
  let lines = 0;
  for (const cross of [other, cornerRow]) {
    if (cross === null || (axis === 0 && surface.sides === "top")) continue;
    const at = (k) => (axis === 0 ? W.expectedBend(surface, size.width, size.height, k + 0.5, cross + 0.5) : W.expectedBend(surface, size.width, size.height, cross + 0.5, k + 0.5));
    const lookup = [];
    for (let k = 0; k < span + tile; k++) {
      const want = at(k);
      if (want.d < (cross === other ? 0.5 - 1e-9 : W.LENS_CLEAR)) { lookup.push(null); continue; }
      const moved = want.v[axis] + 0.5;
      lookup.push(k + Math.floor(moved));
    }
    const first = lookup.findIndex((v) => v !== null);
    const picks = [];
    for (let line = first; line < span + first && picks.length < 5; line++) {
      const seen = lookup.map((v, k) => (v === line ? k : -1)).filter((k) => k >= 0);
      const edgy = lookup.some((v, k) => v !== null && Math.abs(v - line) <= 1 && (() => { const m = at(k).v[axis] + 0.5; const f = m - Math.floor(m); return f < 0.07 || f > 0.93; })());
      if (!edgy) picks.push({ line, seen });
    }
    if (picks.length < (cross === other ? 5 : 3)) { faults.push(`only ${picks.length} grid lines across the ${cross === other ? "edge" : "corner"} can be placed away from a rounding boundary`); continue; }
    for (const pick of picks) {
      const offset = axis === 0 ? W.PROBE.left + pick.line : W.PROBE.top + pick.line;
      await lensOn(page, surface, size, axis === 0 ? "lines-x" : "lines-y", axis === 0 ? [offset % 24, 0] : [0, offset % 24]);
      const image = await W.shoot(page, size);
      const bright = [];
      for (let k = first; k < span + tile; k++) {
        if (lookup[k] === null) continue;
        const px = axis === 0 ? W.pixelAt(image, k, cross) : W.pixelAt(image, cross, k);
        if (px[1] > 128) bright.push(k);
      }
      lines++;
      const near = bright.filter((k) => Math.abs(k - pick.line) < 12);
      if (JSON.stringify(near) !== JSON.stringify(pick.seen)) faults.push(`a grid line ${pick.line} px inside the ${axis === 0 ? "left" : "top"} edge${cross === other ? "" : ", across the corner " + cross + " px in,"} is drawn at [${near.join(", ")}], where the leaf's displacement puts it at [${pick.seen.join(", ")}]`);
      else if (near.length) {
        const shift = near.reduce((s, k) => s + k, 0) / near.length - pick.line;
        const told = -near.reduce((s, k) => s + at(k).v[axis], 0) / near.length;
        if (Math.abs(shift - told) > 0.5) faults.push(`a grid line ${pick.line} px inside moved by ${shift.toFixed(2)} px, the leaf says ${told.toFixed(2)}`);
      }
    }
  }
  return { faults, lines };
}

async function rimShot(page, surface, back, style = null) {
  const size = RIM_SIZES[surface.id];
  await W.setProbe(page, { ...size, radius: surface.radius, style: style ?? `border-image:var(--gl-rim-${surface.id});`, back });
  await W.settle(page, 120);
  return { size, image: await W.shoot(page, size) };
}

function rimPoints(surface, size, dsf) {
  const { slab, size: tile } = B.tileOf(surface);
  const band = Math.ceil(slab.w) * dsf + 2;
  const w = size.width * dsf, h = size.height * dsf;
  const midX = Math.floor(w / 2), midY = Math.floor(h / 2);
  const pts = [];
  for (let k = 0; k < band; k++) {
    pts.push(["top", midX, k]);
    if (surface.sides === "all") pts.push(["bottom", midX, h - 1 - k], ["left", k, midY], ["right", w - 1 - k, midY]);
  }
  if (surface.sides === "all") {
    for (let k = 0; k < tile * dsf; k++) pts.push(["top left", k, k], ["top right", w - 1 - k, k], ["bottom right", w - 1 - k, h - 1 - k], ["bottom left", k, h - 1 - k]);
    for (let k = 0; k < 160; k++) {
      const u = Math.floor(((k * 0.6180339887) % 1) * tile * dsf), v = Math.floor(((k * 0.7548776662) % 1) * tile * dsf);
      const corner = k % 4;
      pts.push(["corner", corner % 2 ? w - 1 - u : u, corner > 1 ? h - 1 - v : v]);
    }
  }
  return pts;
}

async function rimFaults(world, surface, { backdrop = null } = {}) {
  const { page, dsf } = world;
  const { size, image } = await rimShot(page, surface, backdrop ? "flat" : "none");
  const under = backdrop || [0, 0, 0];
  const faults = [];
  const peaks = {};
  let worst = 0, lit = 0;
  for (const [where, ix, iy] of rimPoints(surface, size, dsf)) {
    const pre = W.rimAverage(surface, size.width, size.height, ix, iy, dsf, B.GLASS_SAMPLES, scene).map((c) => 255 * O.encode(c));
    const alpha = Math.max(...pre) / 255;
    const want = pre.map((c, i) => c + (1 - alpha) * under[i]);
    const got = W.pixelAt(image, ix, iy);
    const miss = Math.max(...want.map((v, c) => Math.abs(v - got[c])));
    if (miss > worst) worst = miss;
    if (Math.max(...pre) >= 8) lit++;
    if (miss > RIM_SLACK && faults.length < 3) faults.push(`on the ${where}, at pixel (${ix}, ${iy}), the page draws rgb(${got.join(", ")}) where the leaf's reflectance times the light gives rgb(${want.map((v) => v.toFixed(1)).join(", ")})`);
    peaks[where] = Math.max(peaks[where] || 0, got[2] - under[2]);
  }
  if (!lit) faults.push("no sampled pixel of the rim is lit");
  if (surface.sides === "all") {
    const corners = ["top left", "top right", "bottom right", "bottom left"];
    const brightest = corners.reduce((a, b) => (peaks[b] > peaks[a] ? b : a));
    if (brightest !== "top left") faults.push(`the brightest corner is the ${brightest}, not the one that faces the key light (${corners.map((c) => `${c} ${peaks[c].toFixed(0)}`).join(", ")})`);
    if (!(peaks.top > peaks.bottom && peaks.bottom > peaks.left && peaks.bottom > peaks.right)) faults.push(`the straight edges are not lit in the order top, bottom, sides (${["top", "bottom", "left", "right"].map((c) => `${c} ${peaks[c].toFixed(0)}`).join(", ")})`);
  }
  return { faults, worst, lit, peaks };
}

async function tokenState(page) {
  return page.evaluate(({ rims, lenses }) => {
    const s = getComputedStyle(document.body);
    const read = (n) => s.getPropertyValue(n).trim();
    return {
      refract: document.documentElement.dataset.refract || "",
      rims: rims.filter((id) => read("--gl-rim-" + id)).length,
      lenses: lenses.filter((id) => /url\(/.test(read("--gl-back-" + id))).length,
      frosts: lenses.filter((id) => /^blur\(/.test(read("--gl-back-" + id))).length,
      edge: read("--mat-edge"), chrome: read("--glass-chrome-edge"), knob: read("--glass-knob-edge"), sheen: read("--glass-sheen"), lens: read("--glass-lens"), thick: read("--mat-blur-thick"),
    };
  }, { rims: B.GLASS_RIMS.map((s) => s.id), lenses: B.GLASS_LENSES.map((s) => s.id) });
}

async function probeStyle(page, style) {
  await W.setProbe(page, { width: 200, height: 140, radius: 22, style, back: "flat" });
  return page.evaluate(() => { const s = getComputedStyle(document.getElementById("probe")); return { rim: s.borderImageSource, back: s.backdropFilter || s.webkitBackdropFilter || "" }; });
}

const browser = await launch();
const started = Date.now();
const version = browser.version();
const ran = [`chromium ${version}`];

try {
  if (on("tokens")) {
    const world = await W.openRig(browser, { dsf: 1 });
    const s = await tokenState(world.page);
    eq([s.rims, s.lenses, s.frosts], [B.GLASS_RIMS.length, B.GLASS_LENSES.length, B.GLASS_LENSES.length], "UNDER THE SWITCH, ON A MARKED ENGINE, every registered rim resolves to its image and every registered lens to its frost and then its map");
    ok(/^inset 0(px)? 0(px)? 0(px)? 1px/.test(s.edge) && !/inset 0(px)? 1px 0/.test(s.edge), `the hand-drawn top highlight of the material edge is gone: one hairline is left (${s.edge.slice(0, 70)})`);
    ok(!/inset 0(px)? 1px/.test(s.chrome) && !/inset 0(px)? 1px/.test(s.knob), "and so are the chrome's and the knob's");
    ok(/transparent/.test(s.sheen), "the hand-drawn sheen is flat");
    ok(!/url\(/.test(s.lens), "the stretched lens of the current design is not used: --glass-lens is the knob's frost");
    eq(s.thick, await W.tokenValue(world.page, "--gl-frost-float"), "the thick material's filter is the float slab's frost");
    for (const [slab, model] of Object.entries(O.SLABS)) {
      const value = await W.tokenValue(world.page, "--gl-frost-" + slab);
      ok(value.startsWith(`blur(${Number(O.slabFrost(model).toFixed(2))}px)`), `${slab}: its frost is its thickness times the tangent of the scattering angle (${value})`);
    }
    eq(await probeStyle(world.page, "border-image:var(--gl-rim-pane-22, none);-webkit-backdrop-filter:var(--gl-back-float-22, blur(2px));backdrop-filter:var(--gl-back-float-22, blur(2px));").then((p) => [p.rim !== "none", /url\(/.test(p.back)]), [true, true], "a surface that asks for a rim and a lens gets both");
    for (let n = 0; n < 40 && !world.requests.includes(W.LENS_FILE); n++) await world.page.waitForTimeout(50);
    ok(world.requests.includes(W.LENS_FILE), "the engine fetched the lens file");
    for (const mode of ["reduced-transparency", "contrast-more", "forced"]) {
      await applyMode(world.page, mode);
      const d = await tokenState(world.page);
      eq([d.rims, d.lenses, d.frosts], [0, 0, 0], `${mode}: NO RIM IMAGE, NO LENS AND NO FROST TOKEN IS LEFT`);
      ok(/inset 0(px)? 1px/.test(d.edge) || mode === "forced", `${mode}: the material edge is the shell's own again (${d.edge.slice(0, 60)})`);
      eq(d.lens, "none", `${mode}: the shell's own lens token, none, shows through`);
      const p = await probeStyle(world.page, "border-image:var(--gl-rim-pane-22, none);-webkit-backdrop-filter:var(--gl-back-float-22, var(--mat-blur-thick));backdrop-filter:var(--gl-back-float-22, var(--mat-blur-thick));");
      eq([p.rim, /url\(/.test(p.back)], ["none", false], `${mode}: a surface that asks for a rim and a lens draws neither`);
      await clearMode(world.page, mode);
    }
    await world.context.close();
    const gated = await W.openRig(browser, { dsf: 1, refract: false });
    await gated.page.evaluate(GATE);
    eq((await tokenState(gated.page)).refract, "1", "the shell's own engine gate, run in this engine, marks it");
    await gated.context.close();
    const plain = await W.openRig(browser, { dsf: 1, refract: false });
    const u = await tokenState(plain.page);
    eq([u.refract, u.rims, u.lenses, u.frosts], ["", B.GLASS_RIMS.length, 0, B.GLASS_LENSES.length], "ON AN ENGINE THE GATE HAS NOT MARKED the rims are all there, no token names a lens, and every lens surface keeps its frost");
    ok(!plain.requests.includes(W.LENS_FILE), "and the lens file is never fetched");
    await plain.context.close();
  }

  if (on("lens")) {
    for (const dsf of [1, 2]) {
      const world = await W.openRig(browser, { dsf });
      for (const surface of B.GLASS_LENSES) {
        const got = await lensFaults(world, surface);
        eq(got.faults, [], `${surface.id} at ${dsf} device pixels a CSS pixel: EVERY PIXEL THAT LIES WHOLLY INSIDE THE OUTLINE IS DISPLACED AS THE LEAF SAYS, WITHIN HALF A PIXEL AND ONE STEP OF THE MAP, and nothing past the edge width moves (${got.rows} pixels, ${got.strong} of them moved by three quarters of a pixel or more, worst ${got.worst.toFixed(3)} px)`);
        ok(got.rows > 1000 && got.inside > got.rows / 3, `${surface.id} at ${dsf}x: the check read the edge and the interior (${got.rows} pixels, ${got.inside} inside)`);
        if (dsf === 1) {
          ok(got.across.length >= 3 || surface.sides === "top", `${surface.id}: read at ${got.across.length} distances across the left edge`);
          ok(got.down.length >= 3, `${surface.id}: and at ${got.down.length} across the top edge`);
          console.log(`    ${surface.id}: across the top edge, distance: page/leaf ${said(got.down, 1)}${surface.sides === "all" ? "; on the corner diagonal " + said(got.diagonal.filter((r) => Math.hypot(...r.want) > 0.02), 0) : ""}`);
        }
      }
      if (dsf === 1) {
        for (const surface of B.GLASS_LENSES) {
          for (const axis of surface.sides === "top" ? [1] : [0, 1]) {
            const got = await gridFaults(world, surface, axis);
            eq(got.faults, [], `${surface.id}: ON THE HAIRLINE GRID, ${got.lines} LINES PLACED AT DISTANCES ACROSS THE ${axis === 0 ? "LEFT" : "TOP"} EDGE AND ACROSS A CORNER ARE EACH DRAWN WHERE THE LEAF'S DISPLACEMENT PUTS THEM, to the pixel, and each moves by the leaf's D within half a pixel`);
            ok(got.lines >= (surface.sides === "top" ? 5 : 8), `${surface.id}: ${got.lines} grid lines were measured`);
          }
        }
      }
      await world.context.close();
    }
  }

  if (on("rim")) {
    const world = await W.openRig(browser, { dsf: B.GLASS_SCALE });
    const flat = [23, 28, 45];
    for (const surface of B.GLASS_RIMS) {
      const got = await rimFaults(world, surface);
      eq(got.faults, [], `${surface.id}: AT EVERY SAMPLE ON ITS EDGES, ALONG ITS FOUR CORNER DIAGONALS AND SCATTERED OVER ITS CORNERS, THE DRAWN RIM IS THE FRESNEL REFLECTANCE TIMES THE LIGHT IN THE MIRROR DIRECTION, WITHIN ${RIM_SLACK} CODE VALUES; its brightest corner faces the key light and its top edge outshines its bottom edge and its sides (${got.lit} lit samples, worst ${got.worst.toFixed(1)})`);
      const over = await rimFaults(world, surface, { backdrop: flat });
      eq(over.faults, [], `${surface.id}: over a pane-coloured backdrop the rim covers what is under it by its own alpha, within ${RIM_SLACK} code values (worst ${over.worst.toFixed(1)})`);
    }
    await world.context.close();
  }

  if (on("engines")) {
    const { firefox, webkit } = await import("playwright");
    for (const [name, type] of [["webkit", webkit], ["firefox", firefox]]) {
      let other = null;
      try { other = await type.launch(); } catch (error) {
        if (WANT.includes(name)) throw error;
        console.log(`    ${name}: no build of it is installed here, so the rim was not rendered in it in this run`);
        continue;
      }
      try {
        const world = await W.openRig(other, { dsf: B.GLASS_SCALE, refract: false });
        await world.page.evaluate(GATE);
        const state = await tokenState(world.page);
        eq([state.refract, state.lenses], ["", 0], `${name}: the shell's own engine gate, run in it, does not mark it, and no token names a lens`);
        eq(state.rims, B.GLASS_RIMS.length, `${name}: it takes every rim`);
        for (const surface of B.GLASS_RIMS) {
          const got = await rimFaults(world, surface);
          eq(got.faults, [], `${name} ${other.version()}, ${surface.id}: THE RIM IT DRAWS IS THE LEAF'S, WITHIN ${RIM_SLACK} CODE VALUES (worst ${got.worst.toFixed(1)} over ${got.lit} lit samples)`);
        }
        ok(!world.requests.includes(W.LENS_FILE), `${name}: it never fetches the lens file`);
        ran.push(`${name} ${other.version()}`);
        await world.context.close();
      } finally {
        await other.close();
      }
    }
  }

  if (on("planted")) {
    const float = W.lensOf("float-22"), pane = W.rimOf("pane-22");
    const swapFilter = (make) => (svg) => {
      const at = svg.indexOf(`<filter id="${float.id}"`), end = svg.indexOf("</filter>", at) + 9;
      if (at < 0) throw new Error("the lens file has no float filter to replace");
      return svg.slice(0, at) + make() + svg.slice(end);
    };
    const wrongLens = [
      ["the old stretched ramp", swapFilter(() => `<filter id="${float.id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB"><feImage href="${PAGES.lensMap()}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="14" xChannelSelector="R" yChannelSelector="G"/></filter>`)],
      ["a displacement that points outward", swapFilter(() => B.lensFilter(float, { sign: -1 }))],
      ["air's index for the glass", swapFilter(() => B.lensFilter(float, { index: 1 }))],
      ["an edge width tied to the size of the box", swapFilter(() => B.lensFilter(float, { stretch: true }))],
      ["the float's map cut for the knob's thin slab", swapFilter(() => B.lensFilter({ ...float, slab: "knob" }).replace(/scale="[\d.]+"/, `scale="${B.lensScale(float)}"`))],
    ];
    for (const [title, edit] of wrongLens) {
      const world = await W.openRig(browser, { dsf: 1, patch: { [W.LENS_FILE]: [edit] } });
      const got = await lensFaults(world, float);
      ok(got.faults.length > 0, `PLANTED WRONG BUILD FAILS: ${title} (${(got.faults[0] || "nothing was reported").slice(0, 170)})`);
      if (process.env.OPTICS_DEBUG) console.log(`    planted, ${title}: ${got.faults[0]}`);
      if (title.startsWith("a displacement")) { const grid = await gridFaults(world, float, 0); ok(grid.faults.length > 0, `PLANTED WRONG BUILD FAILS ON THE HAIRLINE GRID TOO: ${title} (${(grid.faults[0] || "").slice(0, 150)})`); }
      await world.context.close();
    }
    const tokenOf = (css, id) => { const m = new RegExp(`--gl-rim-${id}: (url\\("[^"]+"\\)[^;]*);`).exec(css); if (!m) throw new Error("the sheet has no rim " + id); return m[1]; };
    const rimValue = (image) => `url("data:image/png;base64,${image.png.toString("base64")}") ${image.size * image.scale} / ${image.size}px`;
    const swapRim = (make) => (css) => {
      const from = `--gl-rim-${pane.id}: ${tokenOf(css, pane.id)};`, to = `--gl-rim-${pane.id}: ${make(css)};`;
      if (from === to || !css.includes(from)) throw new Error("the planted rim does not change the sheet");
      return css.replace(from, () => to);
    };
    const mirrored = O.sceneOf({ ...O.FIELD, emitters: O.FIELD.emitters.map((e) => ({ ...e, x: 1 - e.x, y: 1 - e.y })) });
    const wrongRim = [
      ["a rim that is brightest on the side away from the light", swapRim(() => rimValue(B.rimImage(pane, mirrored)))],
      ["the rim of the 14px corner on a 22px corner", swapRim((css) => tokenOf(css, "pane-14"))],
      ["a rim lit ten times too dimly", swapRim(() => rimValue(B.rimImage(pane, O.sceneOf(O.FIELD, { ...O.LIGHTING, gain: 1 }))))],
      ["a rim cut for the thicker slab of the floats", swapRim(() => rimValue(B.rimImage({ ...pane, slab: "float" }, scene)))],
      ["a rim drawn at one pixel a CSS pixel", swapRim(() => { const image = B.rimImage(pane, scene, { scale: 1 }); return rimValue(image); })],
    ];
    for (const [title, edit] of wrongRim) {
      const world = await W.openRig(browser, { dsf: B.GLASS_SCALE, patch: { [W.GLASS_SHEET]: [edit] } });
      const got = await rimFaults(world, pane);
      ok(got.faults.length > 0, `PLANTED WRONG BUILD FAILS: ${title} (${(got.faults[0] || "nothing was reported").slice(0, 170)})`);
      if (process.env.OPTICS_DEBUG) console.log(`    planted, ${title}: ${got.faults[0]}`);
      await world.context.close();
    }
    {
      const world = await W.openRig(browser, { dsf: 1, refract: false, patch: { [W.GLASS_SHEET]: [[B.GLASS_REFRACT + " {", B.G2_PREFIX + " {"]] } });
      ok((await tokenState(world.page)).lenses > 0, "PLANTED WRONG BUILD FAILS: the lens tokens set outside the engine gate reach an engine the gate has not marked");
      await world.context.close();
    }
    {
      const world = await W.openRig(browser, { dsf: 1, patch: { [W.GLASS_SHEET]: [(css) => css.slice(0, css.indexOf(B.GLASS_DROP))] } });
      await applyMode(world.page, "reduced-transparency");
      const d = await tokenState(world.page);
      ok(d.rims > 0 && d.lenses > 0, "PLANTED WRONG BUILD FAILS: with the drop block deleted the rim and the lens survive reduced transparency");
      await world.context.close();
    }
    {
      const world = await W.openRig(browser, { dsf: 1, patch: { [W.GLASS_SHEET]: [(css) => css.replace(/(--gl-back-float-22: var\(--gl-frost-float\)) (url\([^)]+\));/, "--gl-back-float-22: $2 var(--gl-frost-float);")] } });
      const got = await lensFaults(world, float);
      ok(got.faults.some((f) => /frost before it bends/.test(f)), "PLANTED WRONG BUILD FAILS: a token that bends the backdrop before it frosts it");
      await world.context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`flows-optics-render: ${checks} assertions passed in ${Math.round((Date.now() - started) / 1000)} s; engines: ${ran.join(", ")}`);
