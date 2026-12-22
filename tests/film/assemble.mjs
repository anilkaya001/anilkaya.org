import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BAND, FPS, HEIGHT, RIBBON, SCENES, STAGE, WIDTH } from "./storyboard.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg", FFPROBE = process.env.FFPROBE_PATH || "ffprobe";
export const BASENAME = "flows-walkthrough-v3", MAX_BYTES = 8 * 1024 * 1024, MIN_SECONDS = 30, MAX_WORDS = 14, FADE = 10;
const nameOf = (i) => `f${String(i + 1).padStart(5, "0")}.jpg`;

const run = (cmd, args) => new Promise((done, fail) => {
  const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { err = (err + d).slice(-20000); });
  p.on("error", fail);
  p.on("close", (code) => (code === 0 ? done(out) : fail(new Error(`${path.basename(cmd)} ended with ${code}\n${err.split("\n").slice(-12).join("\n")}`))));
});

export function checkStory(scenes = SCENES) {
  const faults = [];
  for (const s of scenes) {
    if (s.part) continue;
    const words = String(s.said || "").trim().split(/\s+/).filter(Boolean).length;
    if (!words) faults.push(`${s.id} has no caption`);
    if (words > MAX_WORDS) faults.push(`${s.id}'s caption has ${words} words`);
    if (/\btape\b|\bvendor\b|\b(?:will|should|forecast|predict)\b/i.test(s.said || "")) faults.push(`${s.id}'s caption says a word the site does not use`);
  }
  return faults;
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const FACE = async () => `@font-face{font-family:"Film";src:url(data:font/woff2;base64,${(await readFile(path.join(ROOT, "assets/fonts/GoogleSans-latin.woff2"))).toString("base64")}) format("woff2");font-weight:400 700}*{box-sizing:border-box;margin:0}`;
const PAPER = async () => `${await FACE()}html,body{width:${WIDTH}px;height:${STAGE}px;overflow:hidden}body{font-family:"Film",system-ui,sans-serif;color:#fff;background:radial-gradient(60% 70% at 50% 0%,#141a26 0%,#0a0c12 48%,#050609 100%);-webkit-font-smoothing:antialiased}`;

export const band = (item, face = "") => `<!doctype html><meta charset="utf-8"><style>${face}html,body{width:${WIDTH}px;height:${BAND}px;overflow:hidden}body{display:flex;align-items:center;justify-content:space-between;padding:0 32px;font-family:"Film",system-ui,sans-serif;background:#050609;color:rgba(243,246,255,.94);border-top:1px solid rgba(255,255,255,.1);-webkit-font-smoothing:antialiased}
p{font-size:24px;line-height:32px;letter-spacing:-.005em}b{font-weight:500;font-size:18px;line-height:24px;color:rgba(224,230,243,.72)}</style><p>${item.card ? "" : esc(item.said)}</p><b>${RIBBON}</b>`;

const CARD = async (card) => `<!doctype html><meta charset="utf-8"><style>${await PAPER()}
main{position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:20px;opacity:var(--p);transform:translateY(calc((1 - var(--p))*14px))}
h1{font-size:132px;font-weight:600;letter-spacing:-.04em;line-height:1}p{font-size:34px;line-height:44px;color:rgba(235,240,255,.72)}</style><main><h1>${esc(card.title)}</h1><p>${esc(card.line)}</p></main>`;

const PHONES = async () => `<!doctype html><meta charset="utf-8"><style>${await PAPER()}
main{position:absolute;inset:0;display:flex;justify-content:center;align-items:center;gap:84px}
figure{width:390px;height:844px;border-radius:46px;overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.2),0 0 0 9px #0d1017,0 0 0 10px rgba(255,255,255,.12),0 60px 120px rgba(0,0,0,.6)}
img{display:block;width:390px;height:844px}</style><main><figure><img></figure><figure><img></figure><figure><img></figure></main>`;

const soft = (u) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;

async function paint(items, stage, frames, log) {
  const { launch } = await import("../lib/browser.mjs");
  const browser = await launch();
  try {
    const page = await (await browser.newContext({ viewport: { width: WIDTH, height: STAGE } })).newPage(), strip = await (await browser.newContext({ viewport: { width: WIDTH, height: BAND } })).newPage(), face = await FACE();
    for (const item of items) {
      item.band = path.join(stage, item.id + ".png");
      await strip.setContent(band(item, face), { waitUntil: "load" });
      await strip.evaluate(() => document.fonts.ready.then(() => true));
      const wide = await strip.evaluate(() => { const [p, b] = ["p", "b"].map((q) => document.querySelector(q).getBoundingClientRect()); return p.right + 24 <= b.left && b.right <= innerWidth && b.width > 40; });
      if (!wide) throw new Error(`${item.id}: its sentence does not fit beside ${RIBBON}`);
      await strip.screenshot({ path: item.band });
      if (item.dir) continue;
      const dir = path.join(stage, item.id);
      await mkdir(dir, { recursive: true });
      await page.setContent(item.card ? await CARD(item.card) : await PHONES(), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      for (let i = 0; i < item.frames; i++) {
        if (item.card) await page.evaluate((p) => document.documentElement.style.setProperty("--p", String(p)), soft(i / 16));
        else {
          const src = await Promise.all(item.parts.map(async (id) => "data:image/jpeg;base64," + (await readFile(path.join(frames, id, nameOf(i)))).toString("base64")));
          await page.evaluate((list) => Promise.all([...document.images].map((n, k) => { n.src = list[k]; return n.decode(); })).then(() => true), src);
        }
        await page.screenshot({ path: path.join(dir, nameOf(i)), type: "jpeg", quality: 94 });
      }
      item.dir = dir;
      log(`${item.id}: ${item.frames} frames painted`);
    }
  } finally { await browser.close(); }
}

const clock = (s) => { const ms = Math.max(0, Math.round(s * 1000)), two = (n) => String(n).padStart(2, "0"); return `${two(Math.floor(ms / 36e5))}:${two(Math.floor(ms / 6e4) % 60)}:${two(Math.floor(ms / 1000) % 60)}.${String(ms % 1000).padStart(3, "0")}`; };

export function timeline(items) {
  const fade = FADE / FPS;
  let at = 0;
  const out = items.map((item, i) => { const seconds = item.frames / FPS, start = i ? at - fade : 0; at = start + seconds; return { ...item, start, seconds }; });
  return { items: out.map((x, i) => ({ ...x, from: i ? x.start + fade / 2 : 0, to: i === out.length - 1 ? at : x.start + x.seconds - fade / 2 })), total: at };
}

export const captions = (items) => ["WEBVTT", "", ...items.flatMap((x, i) => [String(i + 1), `${clock(x.from)} --> ${clock(x.to)}`, x.said, ""])].join("\n");

export async function assembleFilm({ framesDir, outDir, log = console.log } = {}) {
  if (!framesDir || !outDir) throw new Error("assembleFilm needs framesDir and outDir");
  const faults = checkStory();
  if (faults.length) throw new Error(faults.join("; "));
  const frames = path.resolve(framesDir), out = path.resolve(outDir), shot = new Map(JSON.parse(await readFile(path.join(frames, "manifest.json"), "utf8")).scenes.map((s) => [s.id, s]));
  const stage = await mkdtemp(path.join(os.tmpdir(), "flows-film-"));
  try {
    const items = [];
    for (const s of SCENES) {
      if (s.part) continue;
      if (s.parts) { const n = Math.min(...s.parts.map((id) => (shot.get(id) || { frames: 0 }).frames)); if (!n) throw new Error(`${s.id}: a phone was not captured`); items.push({ ...s, frames: n }); continue; }
      if (s.card) { items.push({ ...s, frames: Math.round(s.seconds * FPS) }); continue; }
      const got = shot.get(s.id);
      if (!got) throw new Error(`${s.id} was not captured`);
      const dir = path.join(stage, s.id);
      await symlink(path.join(frames, s.id), dir);
      items.push({ ...s, frames: got.frames, dir });
    }
    await paint(items, stage, frames, log);
    const line = timeline(items), n = line.items.length;
    const chain = line.items.map((x, i) => `[${i}:v]fps=${FPS},setsar=1,pad=${WIDTH}:${HEIGHT}:0:0:color=0x050609[s${i}];[s${i}][${n + i}:v]overlay=0:${STAGE}:shortest=1,format=yuv420p,settb=AVTB[v${i}]`);
    let last = "v0";
    line.items.forEach((x, i) => { if (!i) return; const to = i === line.items.length - 1 ? "film" : "x" + i; chain.push(`[${last}][v${i}]xfade=transition=fade:duration=${(FADE / FPS).toFixed(4)}:offset=${x.start.toFixed(4)}[${to}]`); last = to; });
    await mkdir(out, { recursive: true });
    const mp4 = path.join(out, BASENAME + ".mp4"), poster = path.join(out, BASENAME + ".jpg");
    await run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...line.items.flatMap((x) => ["-framerate", String(FPS), "-start_number", "1", "-i", path.join(x.dir, "f%05d.jpg")]), ...line.items.flatMap((x) => ["-loop", "1", "-framerate", String(FPS), "-i", x.band]),
      "-filter_complex", chain.join(";"), "-map", "[film]", "-an", "-c:v", "libx264", "-preset", "slow", "-crf", process.env.FILM_CRF || "24", "-x264-params", "aq-mode=3:aq-strength=0.9:keyint=96", "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart", mp4]);
    const face = line.items.find((x) => x.poster) || line.items[0];
    await run(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-ss", (face.start + (face.poster || 1)).toFixed(3), "-i", mp4, "-vf", "scale=1280:720:flags=lanczos,format=yuvj420p", "-frames:v", "1", "-update", "1", "-q:v", "3", poster]);
    await writeFile(path.join(out, BASENAME + ".vtt"), captions(line.items));
    const info = JSON.parse(await run(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", mp4])), bytes = (await stat(mp4)).size, wrong = [];
    if (bytes > MAX_BYTES) wrong.push(`${(bytes / 1048576).toFixed(2)} MB is over 8`);
    if (info.streams[0].width !== WIDTH || info.streams[0].height !== HEIGHT) wrong.push(`${info.streams[0].width}x${info.streams[0].height}`);
    if (!(Number(info.format.duration) >= MIN_SECONDS)) wrong.push(`${info.format.duration} s is under ${MIN_SECONDS}`);
    if (wrong.length) throw new Error("the film is not as stated: " + wrong.join("; "));
    log(`${mp4}: ${Number(info.format.duration).toFixed(1)} s, ${(bytes / 1048576).toFixed(2)} MB`);
    return { mp4, seconds: Number(info.format.duration), bytes };
  } finally { await rm(stage, { recursive: true, force: true }); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const arg = (k) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : null; };
  if (!arg("frames") || !arg("out")) { console.error("node tests/film/assemble.mjs --frames <dir> --out <dir>"); process.exit(2); }
  await assembleFilm({ framesDir: arg("frames"), outDir: arg("out") });
}
