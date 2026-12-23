# Films: `assets/js/light.js` and `assets/js/films/<id>.js`

A film tells one idea in five or six full-screen pictures drawn with light. `assets/js/light.js` is the engine (one global, `Light`), `assets/css/film.css` its sheet, and each film is one file of its own. The engine needs nothing else of the site.

## On a page

`<script defer src="/assets/js/light.js?v=NNN"></script>`. Anything with `data-play="ols"` then plays that film on a press, warms it when the pointer comes near and gets the focus back at the end. The film and its sheet load when they are first needed, with the version `light.js` was asked for. `#play`, `#play=3`, `#play=panel` and `#play=panel.3` open a film by address; a course page knows its own film from its address, any other page may say `<body data-course="ols">`.

| Call | What it does |
| --- | --- |
| `Light.play(id, { at, from })`, `Light.close()` | opens a film at a picture (a number from 1, or its id), closes it |
| `Light.poster(host, id, { picture })` | one finished picture as a still in `host`. It returns at once, loads and draws when it is seen, arrives once and leans under the pointer. Drawn in a box of at least 480 px and scaled down, so it is the same picture at 170 px and at 460 |
| `Light.touch(host, id, picture)` | one picture alive in a page, with its handle, its figure and its sentence |
| `.show(picture)`, `.end()` | on what both return: turn the same host to another picture of the film, take it away |
| `Light.stage(canvas, { draw, still, ground, labels })` | a canvas of one's own, see below |
| `Light.pen(ctx2d, box)` | the same light on any 2D canvas; `pen.done()` ends a frame |
| `Light.ideas` | `{ id, slug, title, href }` of every course that has a film, in learning order |

A poster is 16:10 and a figure is 16:10, on a phone 1:1.06. `--fm-ratio` on the host changes it. The halo of both fades out before the edge of the canvas.

```js
const own = Light.stage(canvas, { draw(pen, t, box) { ...; return moving; }, still(pen, box) { ... }, ground: false, labels: layer });
own.wake(); own.rest(); own.paint(); own.end(); own.box; own.live;
```
`draw` gets a pen, the seconds since it began and the box. It runs while the canvas is on the screen and the tab is seen; return `false` when nothing moves and it rests until `wake()`. Reduced motion calls `still` once (or `draw` with `t = Infinity`). `ground: false` paints on black: give the canvas `mix-blend-mode: screen` and the page shows through. `labels` is an empty positioned element over the canvas where `pen.label` writes real text.

Where a browser gives no WebGL2 the same marks are drawn by the same law on a 2D canvas: posters look the same, and a film becomes the deck of its finished pictures, as under reduced motion.

## The box

`{ x, y, w, h }` is the place of the picture, `W` and `H` the whole canvas, `foot` the line for words under an axis, `top` where the words begin. Choose the **layout** by `box.phone` (the box is taller than wide), the **size of dots and the length of labels** by `box.small` (there is little room). `box.bare` is a poster: no words will be written. `box.split` is a phone on its side (a window under 520 px tall that is wider than tall): the words stand left of the picture, `box.small` is true, `box.phone` is not. Nothing may stand above `box.y`, the three controls are there.

## The pen: strength is a number from 0 to 1

`k` is the measured strength; core, glow and heat follow from it, and each can be given by hand. Tones: `white ice up down amber flat violet teal`. **White is what was observed. Ice is what was estimated or what a model says. Amber is what misses, or what the reader has moved away from the best. Dashed is an assumption, a counterfactual or a truth that was chosen for a simulation.** Green and red only for a sign.

```js
pen.point(x, y, { r: 2.5, k: 0.5, tone: "white" });           a dot
pen.beam(x0, y0, x1, y1, { w: 1.2, k: 0.8, tone: "ice" });    a straight line of light, w is half its width
pen.path([[x, y], ...], { w: 1, k: 0.8, upto: s.grow });       a curve; upto draws a part of it; k may be a function of i; a y that is not finite is a gap
pen.area(points, baseY, { tone: "ice", core: 0.1 });           the veil of hairlines under a curve, points sorted by x
pen.density(values, { lo, hi, X, base, h, top, tone });        a kernel density, veil and curve
pen.hairline(x0, y0, x1, y1, { k: 0.17 });                     an axis
pen.dash(x0, y0, x1, y1, { on: 6, off: 6, k: 0.5 });
pen.ring(cx, cy, r, { k, upto }); pen.square(x, y, w, h, { k, fill: 0.05 }); pen.halo(x, y, r, { glow }); pen.grid({ x: [...], y: [...] });
pen.mark(x0, y0, x1, y1, halfWidth, core, glow, heat, tone, lag);   the one all others call; widths here are not scaled, multiply by pen.z
pen.me(x, y);                                                  the traveller: exactly one in every picture, white, with its tail
pen.label("id", x, y, "text", { align: "l"|"c"|"r", mid, up, hot, fig, quiet, tone, k });
```
Widths and radii grow by themselves from 1,440 to 2,560 px. A label with the same id is the same element, so it moves. In a loop reuse one options object, then nothing is allocated.

## A film

```js
(() => {
  "use strict";
  const L = typeof document === "undefined" ? globalThis.__LightTest : window.Light;
  const { clamp, mix, ease, rng, math, eye, fixed, signed, pct } = L;

  function make() { const r = rng("did-1"); return { y: r.normals(100), ... }; }

  const gap = {
    id: "gap", kind: "The effect", enter: 1200, hold: 8600, after: 600,
    drive: { move: [[1500, 0], [3200, 1]] },
    at(s) { s.effect = ...; },
    figure: (s) => ({ text: signed(s.effect, 2), tone: s.held ? "amber" : "" }),
    say: (s) => "The gap is the effect.",
    note: "What is simulated, estimated or assumed.",
    draw(pen, s, box) { ... },
    touch: { key: "move", min: 0, max: 1, step: 0.05, back: true, label: "Date of the law", hint: "Take the date and move it",
             at: (s, box) => [x, y], of: (x, y, s, box) => value, near: (x, y, s, box) => boolean, text: (s) => "effect 1.90" },
  };
  const film = { title: "Difference in differences", poster: "gap", make, pictures: [ ... ] };
  if (typeof document === "undefined") { globalThis.__FilmTest = film; return; }
  L.film("did", film);
})();
```

1. **One state.** `make` simulates the data once from a seed. `drive` moves numbers of the state along the story, a finger moves the same number (`touch.key`), and picture, figure, sentence, note and labels are functions of that state. So they always agree, and they answer in the same frame. `draw` knows no time, no chance and no memory.
2. **`drive`** holds `[ms, value]` frames, eased; `"line"` or `"out"` as a third entry changes the ease into that frame. `enter` is how long the marks take to come over from the picture before, `after` when the sentence is said, `hold` the whole length.
3. **The end of the drives is the finished picture.** The deck for reduced motion, the text list, posters, a resize and the plan for the next picture use it.
4. **`touch`.** `at` says where the handle stands, `of` which value belongs to a place under the finger, on any scale, `near` (optional) which other presses take hold. `of(at(s))` must give the value back. `back: true` lets the value swing home when the finger leaves; without it it stays. A touched picture never turns by itself: the reader taps to go on. `key2`, `limits: { a: [lo, hi], b: [lo, hi] }` and `step2` make a handle for two numbers. The handle is a real slider: Tab reaches it, arrows, Home and End move it, `text` is what is read aloud.
5. **`kind`, `figure`, `say`, `note`** are strings or functions of the state. A figure may be `{ text, tone }`. No sentence has more than 14 words, and each is true of the numbers on the screen at that moment.

### How a picture hands its marks to the next

`pen.as("obs")` names the marks that follow, in order. Mark 17 of `"obs"` in one picture is mark 17 of `"obs"` in the next: it flies there, whatever it becomes. That is all it takes for points to turn into bars.

- `pen.as("bars", { from: "obs" })`: a new group grows out of an old one, by rank. If the old group stays too, the new one leaves it like a second light.
- No `from` and no such group before: the group takes whatever marks of the last picture nobody claimed, left to right. Something always becomes something.
- `from: null`: it fades in where it stands (axes, a line that sweeps by its own drive).
- `{ lag: 0.5, by: "x" | "y" | "i" }` lets them leave one after another, `curl: 0.15` bends their way.
- Keep the number of marks of a group the same in every frame of a picture: draw what is not there yet with `k: 0`.
- Give a pile of dots its lights by rank, not by index, then they flow under a finger instead of flickering.
- A hill that hides what is behind it: draw front to back and keep the highest y of every column. Light cannot be painted over.
- Fewer than about 2,500 marks a picture; 9,000 is the most.

### Numbers

`fixed(v, d)` rounds half away from zero, groups thousands and writes the true minus; `signed(v, d)`, `pct(0.95, 0)`. `math`: `mean variance sd sorted quantile line fit solve pdf cdf tail tIn tOut chi2 width density pile smooth`. `line(x, y)` is a simple regression, `fit(cols, y)` a multiple one; `tIn(t, df)` is the chance that Student's t lies within t, `tOut(0.95, df)` its inverse; `chi2(x, k)` and `tail(x)` are upper tails, exact far out; `pile(values, lo, hi, cols)` gives each value its column and row. `rng(seed)` has `uniform normal expo int fill normals`: small fast counter 32 seeded by xmur3, and Box and Muller's pairs, cosine first. `eye({ yaw, pitch, dist, fov, x, y, unit })` returns `(X, Y, Z) => [x, y, scale]`, Y up, Z away from the reader: turn `pitch` to 0 in a drive and a surface becomes its own profile.

## Holding a film to the truth

`tests/lib/film-boot.mjs` runs the real files without a page: `own = bootFilm("did", edits)`, `own.at("gap", ms, held)` the state, `own.text("gap", ms, held)` the words, `own.draw("gap", SIZES.phone, ms, held)` the marks. `lint(own)` holds every sentence to 14 words, every mark and label to a number, the traveller to every picture and half the pictures to a touch, over the whole story and the whole reach of the finger, at seven sizes. Each film has one suite, `tests/film-<id>.mjs`, which

- compares every printed number, at rest and under the finger, with a reference that numpy, scipy or statsmodels computed from the film's own data (the suite prints them with `--dump`, a generator in `tests/` writes the fixture with its versions and its own hash);
- measures what is drawn: the slope of the line in the picture is the slope that is printed, the lights that are lit are as many as the figure says;
- checks that `touch.of(touch.at(s))` gives the value back;
- plants wrong builds with exact-once edits, each of which must fail.

`tests/light.mjs` holds the engine's numbers and every hand-over (no light leaps, is lost or doubled), `tests/light-render.mjs` the player in a browser.
