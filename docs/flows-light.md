# Data as light: the design of Flows

Every page of Flows is built from the parts described here since release 2.77.0. The older guide, `docs/flows-design-system.md`, still holds for three things the new design kept: the curvature-continuous corners (`shared/flows-g2.js`), the optics of glass (`shared/flows-optics.js`) and the falling snow. Its tokens, tiles, garland, firs and snow caps are history.

## The idea

A page is a bench in a dark room. One lamp stands at the top left, and a glass pane answers it at its nearest corner and nowhere else. A pane's light follows its place on the page, not the scroll, so new data never relights a pane that stayed put. Data is the only thing that gives off light, and how much it gives off is a measured quantity. Everything else is black, or a quiet grey word.

## The rules

1. **One first thing.** At thumbnail size a screen has one obvious picture, then a second, then a rhythm.
2. **Brightness is data.** A line's strength comes from a number on the page: a share, a size, a distance from normal. A glow with no number behind it is a defect.
3. **Colour is data.** Green and red are for a signed measure, and the sign or a triangle stands in print as well. Ice is what options imply. White is price, the chosen thing and the Neuron. Amber is short gamma and report days, violet max pain, gold the gamma flip. An exact zero has no colour (`toneOf`).
4. **A figure stands in its context**: its own year, its peers, or its interval. A lone number is unfinished.
5. **A chart runs to the pane's edges** and carries its title, axes and labels inside. A label at the end of a line replaces a legend.
6. **Few words.** A title is a noun. The sentence under it is the answer, made of the data, at most fourteen words.
7. **Nothing is empty.** An absent value is a dash, and the reason stands where the value would.
8. **Text does not grow on a large screen.** Charts, rows and columns do.

## Tokens

They are the first block of `assets/css/flows-lux.css`, and no colour literal stands anywhere else in the design's sheets.

- **Ink** `--label-1` to `--label-3` for text; `--label-4` for lines only.
- **Light** `--white`, `--ice`, `--up`, `--down`, `--warn`, each with a `-hot` partner for the core of a bright line. `--seq-1..5` for a quantity, `--vol-1..6` for volatility, `--lvl-*` for the levels.
- **Panes** `--lx-pane`, raised `--lx-pane-2`, floating `--lx-float`; hairlines `--sep`, `--sep-strong`.
- **Type** 11, 12, 13, 15, 20 and 28 px, and a hero of 40 to 76 px at weight 400; figures are always tabular. No other size and no other weight.
- **Space** 4, 8, 12, 16, 24, 32. Controls are 24 px tall in a pane's header, 32 in a title row, 44 on touch. Rows are 24 in tiles, 28 on boards, 44 on touch.

## The kit

`assets/js/flows-lux.js` adds `FlowsUI.lux`; `assets/js/flows-lux-table.js` adds `FlowsUI.luxTable`.

| Part | What it draws |
|---|---|
| `stage(host, paint)` | Calls `paint(el, width, height)` when the host has a size and again when it changes. Everything below is drawn inside one. |
| `beam`, `point`, `halo`, `fade` | A line of light, its lit end, its glow and an area under it. `k` from 0 to 1 is the measured strength. |
| `light`, `canvasIn` | The same light on a canvas, for more than about four hundred marks. |
| `smooth`, `pathOf`, `runs` | A monotone curve that never overshoots its points, a plain path, and a series cut at its gaps, so a gap is never bridged. |
| `rule` | One value on its scale. `rug` draws the observations themselves as the scale's ticks. |
| `spark`, `spectrum`, `emission`, `fam` | A small series with a lit end; signed values as lines on a strip; many values as one emission line; named signed bars. |
| `facts`, `fig` | A row of keys and figures; a figure with its currency mark and unit set smaller. |
| `sheet` | The one dialog: a title, a close control on its line, one place that scrolls. From the bottom on a phone. |
| `toneOf` | The one place a sign becomes a colour. |
| `luxTable.table` | The one table. Columns appear by width and rows by height; cells are kept through a refresh, so focus and the reader's place survive it. Its painters are shared: name with mark, price, change, line, money, percentile, implied-day bracket, implied against past, score, days to a report. |

Macro, Rotation, Positioning, Events and Political share a frame as well, one sentence, one picture and its table: `shared/flows-page-bench.js` writes it and `FlowsUI.bench` (`assets/js/flows-lux-macro.js`) fills it. A page's own rules stand in one more sheet, `flows-lux-<group>.css`, which only its group loads.

## A page

```
title row   the title, its date, the views, the controls
answer      one sentence made of the data
hero        one picture, about half the height
evidence    the table, the second picture, the exceptions
```

- One screen at 1440 x 900, 1920 x 1080 and 2560 x 1440 without page scroll, unless the page is a document. From 2000 px the evidence stands beside the hero and gains columns.
- On a phone the title, the answer, the picture and the first rows stand above the tab bar at 390 x 844. Then the page scrolls in one column. Nothing needs a hover: a tap on a mark selects it, and its reading takes the title's place.
- Home keeps the owner's placement to one per cent of the picture he gave.

## Motion

A picture arrives once, in the direction of its own axis. A refresh moves the marks from their old place to the new one and lights the figures that changed. Nothing moves at rest, except the snow and the day in a minute, which a reader starts. With reduced motion nothing moves and a changed figure is underlined for two seconds.

Between pages the pressed name travels to the title of the next page, and a browser that supports it prepares that page while the pointer rests on its link (`shared/flows-speculate.js`). The leave to do so stands in the page's own head (`DESIGN_MOVE` in `shared/flows-pages.js`), never in a linked sheet: Chromium reads it when the body opens, and with the rule in a sheet still on its way it dropped most changes on a phone and one in fourteen on a desk.

## Something to press play on

One player tells every story of the site full screen: the market's day on Home, a name's day on its page, a list's on the Watchlist. `flows-minute.js` is handed a story and knows nothing of what it tells; the pictures are filaments of one light (`flows-light.js`), and a change of picture is a change of the axis under them, never a cut. A mark that means the same thing keeps its key, so it travels.

- A story is a leaf that returns scenes (one figure, one sentence of at most fourteen words, one note, the page behind it), a set of plates that draw them, and a reader that uses what the page already holds. A scene without its data is not made.
- A part is told as a part: a record that keeps the largest rows says so, and "the most" is said only where the rows that are missing could not change it. The sentence names the mark that is largest in the picture.
- A figure that is a guess of the feed (a report's date) carries the word where it is read, in the picture and in the text.
- Pictures that share a measure share its axis, frozen in the leaf. `level: true` keeps them in one box.
- A plate may be read by a finger: `read(x, y, paint)` returns the words for that point and repaints the threads, `over` says where, `step` is the same for the arrow keys. What a finger can read stands in the text view as well.
- With reduced motion each picture stands finished and nothing turns by itself.

## The display modes

Reduced transparency and more contrast make every pane opaque and lift the three inks to 7:1. Forced colours replace the light with system colours and keep every sign in print.

## What holds it

- `tests/flows-lux.mjs`: the tokens, the scale of sizes, the kit's arithmetic, and each sheet against a ratchet of literals.
- `tests/flows-lux-table.mjs`, `tests/flows-bench.mjs`: the table and the frame, with planted wrong builds.
- `tests/flows-sign.mjs`: no sign is decided outside `toneOf`. `tests/math-format.mjs`: one rounding rule.
- `tests/flows-shell-render.mjs`: every page's bar, dialogs and title at six widths. `tests/flows-glass-render.mjs`: contrast over a page's own pixels in four display modes.
- `tests/flows-design2-render.mjs`, `tests/flows-layout-sweep.mjs`, `tests/flows-wide-render.mjs`: no page scroll on a one-screen page, nothing cut, no pane left empty at 2560 x 1440.
- `node scripts/build-flows-lux.mjs --check`: the glass rims are cut from the optics.
