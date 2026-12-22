export const FPS = 24, WIDTH = 1920, HEIGHT = 1080, BAND = 64, STAGE = HEIGHT - BAND, RIBBON = "Sample data";

const answers = async (r, u) => (await import("./world.mjs")).answer(r, u);

const waterfall = async (browser, [width, height]) => {
  const [{ DAY, PREV, openWaterfall, session }, { easternInstant }, { waterfallBodies }] = await Promise.all([import("../lib/waterfall-world.mjs"), import("../../shared/flows-freshness.js"), import("./world.mjs")]);
  const day = session({ seed: 12, count: 2400, start: easternInstant(DAY, 9 * 60 + 35), stepMs: 9000 });
  return openWaterfall(browser, { viewport: { width, height }, reduced: false, rows: day.rows, meta: day.meta, served: waterfallBodies(day, PREV) });
};

const STORY = [
  { id: "front", url: "/flows/about/", seconds: 5, said: "Flows reads what the options market did and what it implies.",
    from: { on: "input[type=range]", nth: 0, u: 0.25 },
    act: [
      { t: 0.7, press: true }, { t: 0.75, go: { on: "input[type=range]", nth: 0, u: 0.62 }, for: 1.5 }, { t: 2.35, lift: true },
      { t: 2.6, go: { on: "input[type=range]", nth: 1, u: 0.36 }, for: 0.5 }, { t: 3.2, press: true }, { t: 3.25, go: { on: "input[type=range]", nth: 1, u: 0.72 }, for: 1.1 }, { t: 4.45, lift: true },
    ] },
  { id: "home", url: "/flows/", seconds: 6, poster: 2, said: "Home holds the session on one screen.",
    before: async (page) => { await page.evaluate(() => { const b = [...document.querySelectorAll("#hmHero button")].find((n) => n.textContent.trim() === "Session"); if (b) b.click(); }); for (let i = 0; i < 12; i++) await page.clock.runFor(100); },
    from: { on: "#hmTide", u: 0.25, v: 0.62 },
    act: [
      { t: 0.3, go: { on: "#hmTide", u: 0.86, v: 0.58 }, for: 1.7 }, { t: 2.3, go: { on: "#hmNetHost", u: 0.3, v: 0.45 }, for: 0.9 },
      { t: 3.5, go: { on: "#hmNetHost", u: 0.62, v: 0.3 }, for: 0.8 }, { t: 4.9, go: { on: ".hm-play" }, for: 0.8 },
    ] },
  { id: "minute", url: "/flows/", seconds: 9, speed: 1.9, cursor: false, said: "The day in a minute tells it in pictures.",
    act: [{ t: 0, run: (page) => page.evaluate(() => { const b = [...document.querySelectorAll(".hm-play")].find((n) => n.checkVisibility()); if (!b) throw new Error("no control plays the day"); b.click(); }) }] },
  { id: "floor", url: "/flows/market/#view=floor", seconds: 6, said: "Market shows where the money went, by class, sector and index.",
    from: { on: "#mkStage canvas", u: 0.5, v: 0.72 },
    act: [{ t: 0.4, press: true }, { t: 0.45, go: { on: "#mkStage canvas", u: 0.34, v: 0.66 }, for: 2.2 }, { t: 2.7, go: { on: "#mkStage canvas", u: 0.55, v: 0.7 }, for: 1.9 }, { t: 4.7, lift: true }] },
  { id: "name", url: "/flows/ticker/?t=NVDA", seconds: 7, said: "A name: its price, dealer gamma by strike, the smile and a reading.",
    from: { on: "#ftGlanceChart", u: 0.2, v: 0.5 },
    act: [{ t: 0.3, go: { on: "#ftGlanceChart", u: 0.52, v: 0.34 }, for: 2 }, { t: 2.6, go: { on: "#ftGlanceChart", u: 0.8, v: 0.46 }, for: 1.6 }, { t: 5.2, go: { on: "#ftTabSurface" }, for: 0.9 }] },
  { id: "surface", url: "/flows/ticker/?t=NVDA", seconds: 6, said: "Its volatility surface, drawn from the fitted smiles alone.",
    before: async (page) => { await page.evaluate(() => { const b = document.getElementById("ftTabSurface"); if (b) b.click(); }); for (let i = 0; i < 40; i++) await page.clock.runFor(100); },
    from: { on: "#ftGSurf canvas", u: 0.5, v: 0.6 },
    act: [{ t: 0.4, press: true }, { t: 0.45, go: { on: "#ftGSurf canvas", u: 0.24, v: 0.52 }, for: 2.4 }, { t: 3, go: { on: "#ftGSurf canvas", u: 0.62, v: 0.6 }, for: 2 }, { t: 5.1, lift: true }] },
  { id: "waterfall", open: waterfall, seconds: 5, said: "The Waterfall scores every option print against its own past.",
    from: { on: "#wfList .wf-rb", nth: 0, u: 0.4 },
    act: [{ t: 0.5, go: { on: "#wfList .wf-rb", nth: 2, u: 0.4 }, for: 0.9 }, { t: 1.6, press: true }, { t: 1.7, lift: true }, { t: 2.6, go: { on: "#wfList .wf-rb", nth: 5, u: 0.4 }, for: 0.9 }, { t: 3.7, press: true }, { t: 3.8, lift: true }] },
  { id: "moves", url: "/flows/moves/", seconds: 5, said: "Moves weighs each stock against its usual day and the implied one.",
    from: { on: "#mvField", u: 0.3, v: 0.7 },
    act: [{ t: 0.4, go: { on: "#mvField", u: 0.72, v: 0.42 }, for: 2 }, { t: 2.8, go: { on: "#mvField", u: 0.85, v: 0.24 }, for: 1.4 }] },
  { id: "macro", url: "/flows/macro/", seconds: 5, said: "Macro puts rates, currencies and releases behind the options.",
    from: { on: "main svg", u: 0.3, v: 0.5 },
    act: [{ t: 0.4, go: { on: "main svg", u: 0.75, v: 0.42 }, for: 2.4 }] },
  { id: "phone-home", part: true, phone: true, url: "/flows/", seconds: 5.5,
    act: [{ t: 2.2, run: (page) => page.evaluate(() => { const b = document.querySelectorAll("#hmPager button")[1]; if (b) b.click(); }) }] },
  { id: "phone-name", part: true, phone: true, url: "/flows/ticker/?t=NVDA", seconds: 5.5,
    act: Array.from({ length: 44 }, (_, i) => ({ t: 1.6 + i / 24, run: (page) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), 560 * (1 - Math.cos(Math.PI * (i + 1) / 44)) / 2) })) },
  { id: "phone-market", part: true, phone: true, url: "/flows/market/", seconds: 5.5,
    act: Array.from({ length: 44 }, (_, i) => ({ t: 1.9 + i / 24, run: (page) => page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), 520 * (1 - Math.cos(Math.PI * (i + 1) / 44)) / 2) })) },
  { id: "phones", parts: ["phone-home", "phone-name", "phone-market"], said: "The same instruments, laid out for a phone." },
  { id: "end", card: { title: "Flows", line: "Every figure carries its source and its age." }, seconds: 3.2, said: "Sample data throughout. Not investment advice." },
];

export const SCENES = Object.freeze(STORY.map((s) => Object.freeze(s.url ? { api: answers, ...s } : s)));
