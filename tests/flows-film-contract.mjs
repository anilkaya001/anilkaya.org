import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { aboutPage } from "../shared/flows-pages.js";
import { flowsFilmRows } from "../server/routes/flows-film.js";
import { FLOWS_GONE, FLOWS_PAGE_SLUGS, FLOWS_PUBLIC_SLUGS } from "../server/routes/flows-pages.js";
import { BASENAME, FADE, MAX_BYTES, MIN_SECONDS, assembleFilm, band, captions, checkStory, timeline } from "./film/assemble.mjs";
import { captureScenes } from "./film/capture.mjs";
import { BAND, FPS, HEIGHT, RIBBON, SCENES, STAGE, WIDTH } from "./film/storyboard.mjs";

const at = (ext) => path.join(path.dirname(fileURLToPath(import.meta.url)), "../assets/img", `${BASENAME}.${ext}`);
let checks = 0;
const t = (ok, msg) => { assert.ok(ok, msg); checks++; }, eq = (a, b, msg) => { assert.deepEqual(a, b, msg); checks++; };

t(typeof captureScenes === "function" && typeof assembleFilm === "function", "the capture and the assembly are callable");

{
  eq(checkStory(), [], "every scene has a caption of at most fourteen words, in words the site uses");
  const wrong = (patch) => checkStory([{ id: "x", said: "A caption.", ...patch }]).length;
  eq([wrong({}), wrong({ said: "" }), wrong({ said: Array(15).fill("word").join(" ") }), wrong({ said: Array(14).fill("word").join(" ") }), wrong({ said: "It will rise." }), wrong({ said: "From the tape." }), wrong({ part: true, said: "" })], [0, 1, 1, 0, 1, 1, 0], "PLANTED CAPTIONS: none, long, a forecast and a banned word are each refused");
  const ids = SCENES.map((s) => s.id), served = new Set([...FLOWS_PAGE_SLUGS, ...FLOWS_PUBLIC_SLUGS].filter((x) => !(x in FLOWS_GONE)).map((x) => `/flows/${x ? x + "/" : ""}`));
  eq(new Set(ids).size, ids.length, "a scene has one name");
  t(SCENES.filter((s) => s.url).every((s) => served.has(s.url.replace(/[?#].*$/, ""))), "every scene is a page the site serves");
  t(SCENES.filter((s) => s.parts).every((s) => s.parts.length === 3 && s.parts.every((id) => SCENES.find((q) => q.id === id && q.part && q.phone))), "three phones are three scenes of a phone");
  t(SCENES.every((s) => !s.act || s.act.every((a, i) => a.t >= 0 && a.t < s.seconds && (!i || a.t >= s.act[i - 1].t))), "what happens in a scene happens inside it and in order");
}

{
  const text = (h) => h.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "|").split("|").map((x) => x.trim()).filter(Boolean);
  eq([RIBBON, STAGE + BAND], ["Sample data", HEIGHT], "the label says what the data is, in a band of its own under the page");
  t(SCENES.filter((s) => !s.part).every((s) => text(band(s)).at(-1) === RIBBON), "every scene of the film carries the label");
  eq([text(band({ said: "One & two." })), text(band({ said: "Its line.", card: {} }))], [["One &amp; two.", RIBBON], [RIBBON]], "a page's sentence stands beside it; a card says its own line in the picture");
}

{
  const line = timeline([{ frames: 48 }, { frames: 72 }, { frames: 24 }]), f = FADE / FPS;
  eq(line.items.map((x) => [x.start, x.seconds]), [[0, 2], [2 - f, 3], [2 - f + 3 - f, 1]], "a scene starts while the last one fades");
  t(Math.abs(line.total - (6 - 2 * f)) < 1e-9, "and the film is their sum less the fades");
  t(line.items.every((x, i) => !i || Math.abs(x.from - line.items[i - 1].to) < 1e-9) && line.items[0].from === 0 && line.items[2].to === line.total, "captions meet in the middle of a fade and cover the film");
  eq(captions([{ from: 0, to: 61.5, said: "One." }, { from: 61.5, to: 3661.0405, said: "Two." }]), "WEBVTT\n\n1\n00:00:00.000 --> 00:01:01.500\nOne.\n\n2\n00:01:01.500 --> 01:01:01.041\nTwo.\n", "a caption file by hand");
}

const story = (() => {
  const n = (s) => Math.round(s.seconds * FPS), by = new Map(SCENES.map((s) => [s.id, s]));
  return timeline(SCENES.filter((s) => !s.part).map((s) => ({ ...s, frames: s.parts ? Math.min(...s.parts.map((id) => n(by.get(id)))) : n(s) })));
})();
t(readFileSync(at("vtt"), "utf8") === captions(story.items), "the captions on disk are this storyboard's: a changed scene needs a new film");

{
  const mp4 = readFileSync(at("mp4")), box = (name) => { const i = mp4.indexOf(name, 0, "latin1"); t(i > 0, "the film holds a " + name + " box"); return i + 4; };
  t(statSync(at("mp4")).size < MAX_BYTES, "the film is under 8 MB");
  t(mp4.indexOf("moov", 0, "latin1") < mp4.indexOf("mdat", 0, "latin1"), "and starts before it has arrived");
  const mv = box("mvhd"), wide = mp4[mv] === 1, scale = mp4.readUInt32BE(mv + (wide ? 20 : 12)), span = wide ? Number(mp4.readBigUInt64BE(mv + 24)) : mp4.readUInt32BE(mv + 16), seconds = span / scale;
  t(seconds >= MIN_SECONDS && Math.abs(seconds - story.total) < 0.25, `it lasts what the storyboard says (${seconds.toFixed(2)} s against ${story.total.toFixed(2)})`);
  const tk = box("tkhd"), size = tk + (mp4[tk] === 1 ? 88 : 76);
  eq([mp4.readUInt32BE(size) / 65536, mp4.readUInt32BE(size + 4) / 65536], [WIDTH, HEIGHT], "and is as wide and tall as stated");
  const jpg = readFileSync(at("jpg"));
  let i = 2;
  while (i < jpg.length && !(jpg[i] === 0xff && jpg[i + 1] >= 0xc0 && jpg[i + 1] <= 0xc2)) i += 2 + jpg.readUInt16BE(i + 2);
  eq([jpg.readUInt16BE(i + 7), jpg.readUInt16BE(i + 5)], [1280, 720], "the poster is 1280 by 720");
}

{
  const html = String(aboutPage()), film = (/<section[^>]*aria-labelledby="aFilm"[\s\S]*?<\/section>/.exec(html) || [""])[0], video = (/<video\b[^>]*>/.exec(film) || [""])[0], track = (/<track\b[^>]*>/.exec(film) || [""])[0];
  t(/<h2[^>]*id="aFilm"[^>]*>\s*The walkthrough\s*<\/h2>/.test(film), "About holds the walkthrough");
  for (const re of [/\bcontrols\b/, /\bpreload="none"/, /\bplaysinline\b/, new RegExp(`\\bposter="/assets/img/${BASENAME}\\.jpg`)]) t(re.test(video), "its video: " + re);
  t(!/\b(?:autoplay|loop)\b/i.test(video) && !/<video\b[^>]*\bautoplay\b/i.test(html), "nothing plays by itself");
  t(/<source\b[^>]*src="\/flows\/about\/film\.mp4"[^>]*>/.test(film), "and it is read from the film's route");
  for (const re of [/\bkind="captions"/, /\bsrclang="en"/, /\blabel="English"/, new RegExp(`\\bsrc="/assets/img/${BASENAME}\\.vtt`)]) t(re.test(track), "its captions: " + re);
  t(!/\bdefault\b/.test(track), "and they are off until asked for, because the sentence is in the picture");
  const said = [...html.matchAll(/<(figcaption|caption)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => m[2].replace(/<[^>]*>/g, " ").trim());
  t(said.length > 0 && said.every((x) => /sample/i.test(x) && !/\btape\b/i.test(x)), "the line under it says the data is a sample");
}

{
  const bytes = new Uint8Array(1000).map((_, i) => i % 251);
  const env = { ASSETS: { fetch: async () => new Response(bytes, { status: 200 }) } };
  const [row] = flowsFilmRows();
  eq(row.path, "/flows/about/film.mp4");
  const call = (range, method = "GET", e = env) => row.handler({ request: new Request("https://x.test/flows/about/film.mp4", { method, headers: range ? { Range: range } : {} }), env: e, url: new URL("https://x.test/flows/about/film.mp4") });
  const whole = await call(null);
  eq(whole.status, 200);
  eq(whole.headers.get("accept-ranges"), "bytes");
  eq((await whole.arrayBuffer()).byteLength, 1000);
  const part = await call("bytes=10-19");
  eq(part.status, 206);
  eq(part.headers.get("content-range"), "bytes 10-19/1000");
  eq([...new Uint8Array(await part.arrayBuffer())], [...bytes.slice(10, 20)]);
  const open = await call("bytes=990-");
  eq(open.headers.get("content-range"), "bytes 990-999/1000");
  const suffix = await call("bytes=-5");
  eq(suffix.headers.get("content-range"), "bytes 995-999/1000");
  eq((await call("bytes=0-99999")).headers.get("content-range"), "bytes 0-999/1000");
  eq((await call("bytes=2000-")).status, 416);
  eq((await call("bytes=0-9", "HEAD")).status, 206);
  await assert.rejects(call(null, "GET", { ...env, FLOWS_FRONT_DOOR: "off" }));
  await assert.rejects(call(null, "GET", { ASSETS: { fetch: async () => new Response("", { status: 404 }) } }));
}

console.log(`✓ flows-film: ${checks} assertions: the walkthrough is this storyboard's, ${story.total.toFixed(1)} s of real pages on sample data at ${WIDTH}x${HEIGHT}, captioned, under 8 MB, and plays only when asked`);
