# Flows design system v2

Since release 2.77.0 the pages are built from `docs/flows-light.md`. What still holds here: the curves (`shared/flows-g2.js`), the glass optics (`shared/flows-optics.js`) and the falling snow. The tokens, the tiles, the garland, the firs and the snow caps describe earlier releases.

This document is the contract for the tokens, the state set and the kit test
that ship with `assets/css/flows.css` (P1-57). Nothing on an existing page
changes until that page adopts a `ds-` class: every added rule is either a
custom property on `:root` or a `.ds-` selector, and `tests/flows-kit-render.mjs`
holds that.

The direction is the one the owner approved from the rendered concepts of
OD-39: opaque surface steps over the near-black ground, hairline borders, one
blue accent, compact density on a desktop pointer and comfortable density on a
phone, tabular figures, and a state chip and a provenance footer on every
module.

## Tokens

All tokens are added; no existing value moved.

| Group | Tokens | Use |
|---|---|---|
| Surfaces | `--surface-0` (the ground), `--surface-1`, `--surface-2`, `--surface-3` | Opaque steps for a module, a nested panel and a control. Text on `--surface-3` uses `--label-1` or `--label-2`. |
| Elevation | `--lift-1`, `--lift-2`, existing `--lift-3` | Module, popover, dialog. |
| Focus | `--focus-ring` | `outline: var(--focus-ring); outline-offset: 2px`. An outline, not a shadow, so forced-colors mode keeps it. |
| Hit area | `--min-hit` | 44 px. A control drawn shorter reaches this through its `::after`. |
| Density | `--row-h`, `--cell-px`, `--mod-pad` | 44 px, 12 px, 16 px by default. `[data-density="compact"]` sets 32 px, 10 px, 14 px, and a coarse pointer sets the default back. |
| Data type | `--t-data` (13 px), `--t-data-sm` (12 px), `--t-overline` (11 px caps) | Figures are tabular. 11 px is the floor; nothing is set below it. |
| Sequential | `--seq-1`, `--seq-2`, `--seq-3`, `--seq-4`, `--seq-5` | One blue ramp from dark to light for heat maps and density. |

`data-density` is set on `<html>` or on a module from the stored preference,
server side, so there is no flash. Nothing sets it yet.

### Data-visualisation palette

There is one palette, in `:root`: series `--s-blue`, `--s-orange`, `--s-purple`,
`--s-teal`, `--s-yellow`, `--s-gray`; dealer gamma `--g-long` and `--g-short`;
direction `--up` and `--down` with `--up-mark` and `--down-mark` for filled
marks; levels `--lvl-flip`, `--lvl-call`, `--lvl-put`, `--lvl-pain`; sectors
`--sect-*`; and the sequential ramp above.

The colour-vision rule: any encoding that uses two colours to say two things
carries a second cue. Under deuteranopia `--up` against `--down` falls well
below a distance of 20 (CIEDE2000), so a rise is always printed with `+` and a
fall with U+2212, and `.ds-sg` draws an up triangle, a down triangle or a bar
beside the figure. Blue and orange pairs (`--g-long` and `--g-short`,
`--s-blue` and `--s-orange`) stay apart under all three simulations; a chart
that uses them still labels its series directly. The kit test computes the
distance of every listed pair under protanopia, deuteranopia and tritanopia
(Machado, severity 1) and fails a pair that is under 20 without a stated cue.

## Materials v3: liquid glass

OD-39 note. The owner approved opaque surface steps for the `.ds-` kit; the
bento tiles and the shell chrome of design v3 become dense liquid glass instead.
The `.ds-` kit stays opaque, as do the data canvases (the flow network, the
skyline, the surface and terrain, the floor and the river), which paint their
own backgrounds. Glass applies to `.ui-card` and the three ticker panels
(`.ft-strip`, `.ft-rail`, `.ft-gchart`), to the sidebar `.fx-side`, the top bar
`.fx-bar::before`, the bar controls (`.fx-search`, `.ak-dock-tab`, `.ui-fresh`,
`.fx-iconbtn:hover`), the segmented control `.ui-seg` and the sidebar's two
switchers `.fx-site`, which wear its well and its knob, and the scrolling sheets
(`.ui-pop`, `.ui-pal`, `.ak-dock-panel`), which take the thick material with a
box-shadow edge and no pseudo rim because their content scrolls under it.

### Tokens

All in the first `:root` of `assets/css/flows.css`.

| Token | Value and use |
|---|---|
| `--glass-sheen` | A 3% white top sheen fading out by 30% of the height; the first background layer of every glass surface. |
| `--glass-rim` | The 1 px specular rim: a 150deg gradient bright top-left (0.40), faint in the middle (0.03) and bright bottom-right (0.24), drawn by `.ui-card::before` as a masked ring. `--glass-rim-w` is its width. |
| `--glass-caustic` | An inset bottom glow in cool blue at 16%. |
| `--glass-lift` | A 0.5 px outer dark hairline and a three-step drop shadow. |
| `--glass-chrome-edge` | The inset top highlight and 0.5 px hairline of the chrome: sidebar, bar controls, sheets. |
| `--glass-track`, `--glass-track-edge` | The segmented control's track: a dark well with an inset shadow. |
| `--glass-knob`, `--glass-knob-edge` | The segmented control's knob: 14% white with a top highlight and a soft drop. |
| `--glass-ctl`, `--glass-ctl-hover` | The bar controls at rest (6% white) and on hover (10%). |
| `--glass-lens` | The backdrop filter of the four refracting surfaces: `blur(12px) saturate(160%)` everywhere, `url("#fx-lens") blur(12px) saturate(160%)` where the root carries `data-refract="1"`, `none` under reduced transparency, high contrast and forced colours. A surface writes `-webkit-backdrop-filter: var(--glass-lens); backdrop-filter: var(--glass-lens)` and nothing else. |
| `--glass-solid`, `--glass-solid-thick`, `--glass-solid-chrome` | The opaque colours the materials fall back to where `backdrop-filter` is not supported. |
| `--mask-on`, `--mask-mid` | Mask stops for the rim ring, so no colour literal sits inside a `mask` function. |
| `--aur-1`, `--aur-2`, `--aur-3` | The three static aurora pools (blue, violet, cyan) painted on top of the ground, under the overlay; they never move. |
| `--ground-base`, `--ground-sky`, `--ground` | The page ground. With the three pools it is defined once, in `assets/css/base.css`, and every page of the site paints it: `body` on the landing page, the Lab, Articles and the 404, `.flows-body::before` in Flows. |
| `--num-ice-a`, `--num-ice-b` | The resting `.ui-num` gradient: white to a light blue. |
| `--num-up-a`, `--num-up-b`, `--num-down-a`, `--num-down-b` | The `.ui-num` gradients for `data-tone` `up`/`long` and `down`/`short`. |
| `--r-tile` | The bento tile radius, 22 px. |

Re-pointed in place: `--label-3` rises from 0.52 to 0.58 (the 0.52 value falls
to 4.4:1 in a tile's top band), `--mat-thin`, `--mat-regular` (0.72),
`--mat-thick` (0.84), `--mat-chrome` and `--mat-side` (0.58), `--mat-blur`
(blur 24, saturate 180%, brightness 0.96) and `--mat-blur-thick` (blur 40,
saturate 190%, brightness 0.90). `--mat-edge` is unchanged; small elements read
it. Retired, with no reader left: `--bar-blur`, `--bar-glass`, `--flows-ground`,
`--blue-mystic`, `--panel-glass`, `--panel-head-glass`, `--glass-filter`,
`--glass-edge`, `--t-panel`, `--acc-jade`, `--acc-amber`, `--acc-violet`,
`--flow-mag`, `--flow-mag-dim`, `--flow-surface`, `--panel-recessed`, `--call`,
`--put`, `--word`, and the dead `.ak-nn` rules.

### The seven layers of `.ui-card`

From back to front:

1. the backdrop: blur 24, saturate 180%, brightness 0.96 (`--mat-blur`);
2. the translucent tint at 0.72 (`--mat-regular`);
3. the top sheen at 3%, fading out by 30% of the height (`--glass-sheen`);
4. the inner top highlight and hairline (`--mat-edge`);
5. the bottom caustic glow (`--glass-caustic`);
6. the 0.5 px outer dark hairline and the three-step drop shadow (`--glass-lift`);
7. the 1 px gradient specular rim, a masked ring drawn by `::before`
   (`-webkit-mask` and `-webkit-mask-composite: xor` before `mask` and
   `mask-composite: exclude`), bright top-left, faint in the middle, bright
   bottom-right. It follows the squircle where `corner-shape` is supported.

The rim is on `.ui-card`, `.ft-strip`, `.ft-rail` and `.ft-gchart` only. None of
the classes that co-occur with `ui-card` draws a `::before` or `::after` of its
own, and none is a scroll container; a `.ui-card` that becomes one takes
`.is-scroll`, which drops the rim, because the pseudo-element would scroll with
the content. The scrolling sheets and the sidebar carry their edge as a
box-shadow for the same reason.

`.ui-num` paints a numeral with a vertical gradient clipped to the glyphs
through `-webkit-text-fill-color: transparent`, not `color: transparent`, so the
computed `color` stays the tone and every test that reads `color` keeps working;
the sign is always printed, `data-tone="silent"` drops the gradient, and the
gradient goes on each digit span of a rolling figure rather than on the
transformed `.ui-roll` parent.

### Refraction on four surfaces

Where a glass piece sits over something it can bend without harming legibility
it refracts its backdrop for real: an SVG displacement filter, `#fx-lens`, in
`backdrop-filter`. `shared/flows-pages.js` emits the filter once on every
shell page, right after the glyph sprite, as a zero-size `.ui-sprite` svg (the
sprite's own pattern: a `display: none` svg is not safe for a filter reference
in every engine). Its `feImage` carries the displacement map from `lensMap()`,
a 100 by 100 svg data URI in which the red channel is a horizontal ramp and the
green channel a vertical one, both flat at 128 across the middle 56% of the box
and running to 40 at the left and top edges and 216 at the right and bottom
edges, so the backdrop is left alone in the middle and bent by up to 4.8 px
(`scale="14"`) at the rim, the way the bevel of a glass lens bends what lies
beyond it. Chromium displaces whole pixels, so on a 140 px knob the rim moves
what is behind it by 2 to 3 px, the next 8 px by 1 and the rest by none. The filter region is the box plus 5% on every side, and the map is
stretched over it with `preserveAspectRatio="none"`, so one map serves every
size.

The surfaces are exactly four: the segmented knob `.ui-seg-knob`, the dock's
head `.ak-dock-head` (its own box only), and, when Home lands, the pager's
selected button `.hm-pager button[aria-current]` and the Neuron tile's pill
`.hm-ask`, which take `var(--glass-lens)` and no other backdrop filter of their
own. No running text sits under any of them.

The gate is one root attribute, `data-refract="1"`. `assets/js/flows-ui.js`
sets it in its first statement, before it lays out any knob, when
`navigator.userAgentData` lists the Chromium brand, and at no other time. The
gate is not `@supports (backdrop-filter: url(...))`: Safari and Firefox parse a
`url()` in `backdrop-filter` and draw nothing for it (WebKit bug 245510;
Mozilla's tracker says the same of Firefox), so that query can pass where the
filter does not run, and the four surfaces would then have no blur at all. The
rule is `:root:where([data-refract="1"])`, which weighs what `:root` weighs and
sits before the blocks below, so reduced transparency, high contrast and forced
colours still set the token to `none` on a marked root. Everywhere else the
token stays `blur(12px) saturate(160%)`, the plain glass control of the bar.
Safari and Firefox therefore get blur and saturation alone and no live
refraction, until they ship a `url()` backdrop filter and the glass suite has
proved it on them. Neither engine can be run by this repository's tests, so
nothing is claimed about them beyond the plain blur they are given.

While this material shipped, `tests/flows-glass-render.mjs` rendered the real
segmented knob over a hairline grid; the suite now holds the display modes, and
`tests/flows-optics-render.mjs` holds the computed lens. It measured where the
lines land with and without the lens: at least
2 px of displacement within 10 px of the knob's edge and under 0.5 px at its
centre. It requires that its own engine bends the backdrop, so the gate names
an engine the run has proved. It then opens the same page as an engine with no
`navigator.userAgentData` and as one whose brands omit Chromium, and requires
no attribute and the plain blur on the knob and the dock head, although the
engine underneath does parse the `url()`. Nine of its planted wrong builds are
gates: the `@supports` query put back, a script that marks every engine, one
that marks any engine listing brands, one that reads the user agent string, the
rule deleted, a rule that outranks the reduced-transparency or the
high-contrast drop, and a drop deleted under reduced transparency or forced
colours.

### The three fallbacks

- `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))`
  re-points `--mat-regular`, `--mat-thick`, `--mat-chrome`, `--mat-side` and
  `--mat-thin` to the `--glass-solid*` opaque colours.
- `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more)`
  already made the materials opaque and the ground flat; it now also sets the
  aurora pools to `transparent`, the sheen to a flat transparent gradient, the
  rim to a solid `--sep-strong` line, the caustic to nothing, and the bar
  controls and the knob to `--fill-3` and `--fill-1`.
- `@media (forced-colors: active)` hides the rims, gives `.ui-card` a
  `CanvasText` border, paints `.ui-num` in `CanvasText` with no gradient, and
  keeps the segmented knob in `Highlight`.

Under reduced motion only the segmented control's press (`scale: 1.04`, inside
a `no-preference` query) stands down; nothing else in the material moves.

Under the design switch none of the hand-made pieces above is used: the
sheen, the top highlight, the knob's edge and the stretched lens are set
flat, and the edge and the lens are computed (see "Glass optics").
`--glass-lens` is then the knob's frost, and the engine gate above decides
which engines are sent a computed lens.

### Contrast budget

Worked from the tokens of the first glass. Contrast is read from pixels:
`tests/flows-glass-render.mjs` in every display mode and
`tests/flows-design2-render.mjs` on every page are the authority. The
brightest backdrop under any tile is the aurora's blue peak over the overlay,
about rgb(40, 55, 95) after saturate and brightness.

| Surface | Composite (approx.) | Relative luminance |
|---|---|---|
| Tile body (tint 0.72) | rgb(23, 28, 45) | 0.012 |
| Tile top band (sheen 3%) | rgb(30, 35, 51) | 0.016 |

| Text | On tile body | In the top band |
|---|---|---|
| `--label-1` | 17:1 | 15:1 |
| `--label-2` (0.64) | 6.6:1 | 6.0:1 |
| `--label-3` (0.58) | 5.5:1 | 5.1:1 |
| `--down` | 4.95:1 | 4.67:1 |
| `--accent-ink` | 6.0:1 | 5.5:1 |
| `--num-down-b` | 5.9:1 | 5.4:1 |
| `--num-up-b` | 7.5:1 | 7.0:1 |
| `--num-ice-b` | 10.4:1 | 9.6:1 |

The sidebar's text sits over the left sky under the 0.88 overlay, at most
rgb(37, 37, 35); the `--mat-side` composite is about rgb(23, 24, 28), giving
`--label-2` 6.6:1 and `--label-3` 5.5:1.

The dials, in order, if a measurement fails: `--mat-regular` 0.72 to 0.78;
`--aur-1` 0.16 to 0.12; the sheen 0.03 to 0.

## The state set

A module has one state at a time, set as `data-s` on `.ds-mod`, and its chip
`.ds-st` repeats it. The chip always carries the state's name as text and its
own glyph, so colour is never the only cue. The tone is a custom property,
`--ds-tone`, shared by the chip and the module's left rule.

| State | Name on the chip | Glyph | Tone | Meaning and body |
|---|---|---|---|---|
| `loading` | Loading | turning arc | neutral | The first read is on its way. The body reserves `--ds-reserve` (96 px by default) with `.ds-sk` bars so nothing jumps when it arrives. |
| `quiet` | Quiet | small ring | neutral | The read succeeded and there is nothing to show. Dashed edge. Say so in a sentence. |
| `partial` | Partial | half-filled circle | warn | Some sources answered. Name which did not. |
| `pending` | Pending | dashed ring | neutral | A source is still being read and will finish; the page does not poll for it faster than its class. Dashed edge. |
| `stale` | Stale | diamond | warn | The data is older than its class allows. Print its age from the source's own timestamp. |
| `withheld` | Withheld | dash | neutral | The page holds the value back and says why (a null input, an unstated unit). Dashed edge. |
| `unavailable` | Unavailable | cross | down | The source failed. The body offers `Retry` as a `.ds-btn`. |
| `signedOut` | Signed out | square ring | accent | The reader needs to sign in. The body offers the sign-in link as a `.ds-btn`. |
| `quota` | Quota reached | bar | warn | A daily budget is spent; say when it resets. |
| `plan` | Plan | filled square | accent | The module belongs to a plan the reader does not have. The body offers the plans link. |
| `held` | Held | two bars | accent | The previous model text is kept while a new one is written. Label it as the previous reading. |
| `live` | Live | filled circle | up | Updating inside its live window. |
| `fresh` | Fresh | ring | accent | Read inside its fresh window but not streaming. |
| `closed` | Closed | half circle | neutral | The market is closed; the last session is shown and labelled. |

The first eleven describe what a module holds; the last three are the
freshness states the pill and the rail already speak, drawn once here. A
module's footer, `.ds-foot`, names its source, its as-of time and its grade.

## Components in the kit

| Class | What it is |
|---|---|
| `.ds-mod`, `.ds-head`, `.ds-ov`, `.ds-body`, `.ds-foot` | The module: overline, chip, body, provenance footer. |
| `.ds-st` | The state chip. Put an empty `<i>` first and the name after it. |
| `.ds-sk` | A skeleton bar for `loading`. It pulses; reduced motion stills it. |
| `.ds-btn` | A button or link-as-button, `--row-h` tall, with its 44 px hit area. |
| `.ds-row` | A table or list row, `--row-h` tall, tabular figures. |
| `.ds-sg` | A signed figure: `data-dir` is `up`, `down` or `flat`, an `<i>` draws the shape, and the text carries `+` or U+2212. |

## Adopted by

The Track page, the first adopter of the kit, was removed; the kit stays in `assets/css/flows.css`.

## Design 2: one switch for the whole of Flows

`FLOWS_DESIGN` in `wrangler.toml` `[vars]` renders every listed Flows page in
the language of the Flows 2 page. `2` is every member, `owner` is owners
alone, and anything else (`1`, unset, a misspelling) is the current design.
Production ships `owner` since release 2.5.0: an owner gets the new design
on every listed page, a member keeps the current one until the surfaces
still outside `DESIGN_PAGES` are converted; staging ships `1`. `designOn(env, owner)` in `server/routes/flows-pages.js` reads
it, and `designShell(html, on)` in `shared/flows-pages.js` is the last string
step of a page response: it adds `data-design="2"` to the body and links
three sheets as the last of the head, `assets/css/flows-d2.css` and then the
generated `assets/css/flows-g2.css` (see "Curves" below) and
`assets/css/flows-glass.css` (see "Glass optics"), and writes the ground's
canvas as the first child of the body and its deferred client as the last
(see "The ground"). Nothing else in the HTML moves, no script of the page
changes, and with the switch off the response is byte for byte what it was.

A page is converted only when it is on `DESIGN_PAGES` (the shell's
`data-flows-page`, `login` for the sign-in card, `doc` for About and the
not-found page). A page that is not listed keeps the current design whole,
so a reader never meets a half-converted page. Every Flows page is listed
today, Strategy and the Premium desk among them. The two pages `worker.js`
renders itself, the Flows 404 and a refused sign-in, pass through the same
`designShell` with `designOn(env, false)`: they read no session, so `2`
reaches them and `owner` does not.

Every rule in the sheet starts with `.flows-body[data-design="2"]` and reads
tokens only. A rule's subject is a class, never a list of several: write
`P .a, P .b`, not `P :is(.a, .b)`, unless the members weigh differently (see
"How one sheet reaches every radius"). What it lays down:

| Part | Rule |
|---|---|
| Title row | The h1 at 600 28 px (22 px under 900 px), the session stamp beside it on one line with an ellipsis, the view switch at the right. From 900 px the row is 40 px tall with 10 px beneath and never wraps, so the first pane starts at the same height on every page. Under 900 px the newer pages keep their own tuned phone title. |
| Pane | `--mat-regular` with the material edge, `--r-lg` radius, 14 px side padding, on a 12 px gap (8 px under 900 px). The rim layer of `.ui-card` is dropped. |
| Pane header | An h2 at 600 14 px and at most one muted line. |
| Rows | 12.5 px text, an 11 px header row in `--label-3`, tabular numerals page-wide. |
| View switch | In the title row: a `--fill-3` track, 28 px buttons at 13 px, a glass knob on the selected one. 44 px on a coarse pointer. |
| Pane switch | Inside a pane: 24 px buttons at 12 px on a fine pointer. |
| Phone panel switch | Under 900 px, the page's own grid of panel buttons with the same glass knob. |
| Stat strip | One slim pane, the label over the figure, no glyph, 48 px; two rows of three on a phone when it holds six figures. |
| Boards | Rows 40 px tall (46 px in a narrow container) under a flat header row, the Bullish, Bearish and Watch switch in the title row. A 1440x820 board shows 13 names where the current design shows 7. |
| Float | Everything that opens over the page is one surface: the float glass on `--r-lg`, 12 px from every edge when centred, 8 px when it is a sheet. See "Floats" below. |

Rows that do not fit are hidden by each page's own fitter, never clipped; the
sheet changes heights and leaves the fitters to count again.

The sheet also carries repairs that exist only under the switch, because the
current design must not move: targets under 24 px (the sign-in card's links,
the Flows 2 rows, Rotation's week slider, the Ledger's drill buttons, the
ticker links of the Now pop-out, the row links of Positioning and the Vol
desk, four disclosure summaries), the focus
ring on the ticker glance's chart, cards, marks and expiry ticks, dark ink on
the primary button, the Ledger's compact tier at 1024x768, Macro's empty hero
band on a phone, and the Market Session readout, which was cut after two
lines with no ellipsis.

A page's own fallbacks must survive the pane rule. Market's fitter sets
`data-tight` on a module that still overflows after it has hidden rows; the
generic pane padding outranks that rule, so the sheet restates the tight
padding under the prefix. A page with a similar last-resort class needs the
same restatement, and the suite's tab sweep is what finds a missing one.

To convert a page: add its key to `DESIGN_PAGES`, write its rules under the
prefix, and extend the page-world spec list if the page has no spec.
`tests/flows-design2-render.mjs` then sweeps it at 1440x820, 1024x768 and
390x844 for one h1, no horizontal scroll, no page scroll on a one-screen page
(the pages allowed to scroll are `SCROLLS` in `tests/lib/design2-audit.mjs`),
no text cut by a clipping ancestor, targets of 24 px, text at 4.5:1 over its
own pixels and a visible focus ring, presses every further tab of the page's
first tab list and repeats the layout checks there, and fails when a listed
page has no spec.
`D2_ONLY='^long@1440'` runs one page and viewport; `D2_ONLY='^planted$'` runs
the planted wrong builds alone.

### Floats: one glass for everything that opens over the page

A float is anything that opens over the page: every `dialog` element
whatever its class, the popover, the command palette, the Ask dock and the
ticker's module sheet. Under the switch they are one surface.

| Part | Rule |
|---|---|
| Material | The float slab of "Glass optics": `--mat-thick` under the sheen, the float frost behind it, the float rim, and the float lens where the engine bends a backdrop (`--gl-back-float-22`). |
| Corner | `--r-lg` on all four corners, in the float role's curve. |
| Place, centred | 12 px from every edge of the window (`max-width: calc(100vw - 24px)`). The engine's own dialog width left 18 px on five dialog classes and 12 px on the rest. |
| Place, sheet | A sheet on a phone (the Home sheet, the Ask dock, the event drill, Positioning's drill) floats 8 px from the sides and the bottom and keeps four round corners. On a desktop the Ask dock stands 8 px from the right and 12 px from the bottom, and the page makes room for it. The ticker's module sheet stops 8 px above the phone's tab bar. |
| Full bleed | The Flow Lab's contract drill under 900 px is the one float that fills the window: square, with no rim. |
| Scrim | `--scrim` behind a modal dialog, and no blur of its own: the float frosts what is behind it once. |
| Inside | A module moved into a sheet (a Home tile, a ticker module) lies flat on the float: no pane material, no rim and no radius of its own. |
| Scrolling | Content that scrolls inside a float scrolls in a box that ends 8 px inside the outline (the float's 6 px bevel and 2 px more), so a row leaves the float before it reaches the rim, where its text would stand on the bevel's bright band. Home's sheet does not scroll its own box: the module inside it scrolls, under the Close button. The command palette's list and the body of the feed pages' Show all dialog (`fd-dlg`) stop 8 px above the outline. The suite reads the distance on every float, holds these three, and prints the kinds whose scrolling box still reaches the outline (three today, by class: `fl-dlg`, `sf-dlg`, `dk-sc-dialog`); they follow with the float's shader rim. |

Five repairs live here because the current design must not move, and each
is a fault of the current design too:

- the two Flow Lab dialogs open at the main column's full width (the
  shell's `.flows-main > *` width outranks the dialog's own, and Flow Lab
  alone does not restate it);
- the dialogs of the desk, the Events page, the network map and the vol
  desk have no `margin: auto` under the reset and open in the top left
  corner, and three of them name a background token that does not exist,
  so the page shows through their text;
- the ticker's module sheet ends under the phone's tab bar, so its last
  38 px cannot be read;
- the Ask dock's on-page button is 28 px tall on a touch screen, because
  the sheet states the 44 px before the 28 px;
- a focused tab of the ticker's sheet lost three sides of its ring to the
  tab row's own clip.

`tests/flows-design2-render.mjs` holds this in its `floats` block
(`D2_ONLY=floats`; `D2_FLOATS='^ticker@'` picks pages). At 1440x820 and
390x844 it shows every dialog a page holds, then opens the Ask dock, the
freshness popover, the command palette, the first Show all (looking on
every tab of the page's first tab list until it finds one) and the
ticker's module sheet by their own controls. Each float must be the float
glass with something frosted behind it, wear the float rim on four equal
corners of the registered curve, and stand 8 px inside every edge of the
window or be a square full-bleed sheet with no rim; one opened by its own
control must have nothing of the page over any of its four edges; with it
open the glass census and both curve tiers must still hold; and the text
inside it must keep 4.5:1 over its own pixels. On Home's sheet, the
command palette and the feed pages' Show all dialog no scrolling box may
end less than 8 px from the outline. Thirteen planted wrong floats each
fail, the Flow Lab dialog at full width, the sheet under the tab bar and
a Home sheet that scrolls its own box among them.

### 2560 x 1440 is a first-class screen

The owner's direction of 2026-12-06. A larger screen is spent in this order: more of what the page has first,
larger marks second, margins last. Text does not grow, and a line stays under about 110 characters. The
breakpoint is a stage of 2000 x 1100 px, so an open Ask dock or a short ultrawide falls back to the grid
below it.

What the three pages of this pass do with it:

- **Home** takes a seven-row grid. The Neuron keeps the tile its words need and Headlines, a single headline
  in a strip below that size, becomes a list beside the hero. The boards and the alerts draw up to sixteen
  rows and the fitter shows the fourteen or so that fit. Leaders stands over Metals, which frees the lower
  band for Volatility with its Rich and Cheap rows and for Reporting as full tiles.
- **A name's page** drops its three caps (the 2112 px column, the 720 px chart panel, the 260 px cards). The
  surface and terrain, a tab below that size, stand beside the price chart: two scenes over the smile and
  gamma by strike. The six glance cards draw their charts at the card's own width and spare height, where a
  184 x 66 px picture sat centred in a card twice as wide.
- **Market**'s charts take the height their module has: the tide, the term structure, the advancers
  histogram, the insiders bars and the seasonality grid stopped at the height they have on a laptop.

What the other pages show at this size, and what each wastes, from every page rendered at 2560 x 1440:

| Page | At 2560 x 1440 | Still to do |
|---|---|---|
| Boards | more than twice the rows, in thirteen columns stretched across the width | two columns of rows, so every cleared name is on the screen |
| Watchlist | the same table; a short list leaves the pane empty | a pane as tall as its rows |
| Moves | a larger field and more list rows; dots keep their pixel size | dot scale that follows the field |
| Rotation | a larger plane with the paths in its middle third | a domain fitted to the drawn weeks |
| Events | the week grid in a capped column, out of line with the chips above it, ending halfway down | an uncapped stage and day lists fitted by height |
| Macro | modules stretched to the height with content in their top quarter | the sub-tabs' charts on the overview |
| Positioning | the same bars, larger | two views side by side |
| Political | the map and the filings list cut at their laptop counts | both fitted by area and height |
| Flows 2, Now | nine panes; several lists stop at a fixed count | lists fitted by height |
| Desk, Strategy, Ledger, Status | panes to the bottom of the screen with content in their upper half | views that are tabs below this size shown side by side |

`tests/flows-wide-render.mjs` holds the three pages of this pass, thirteen screens with Market's tabs: one
screen with no scroll and nothing cut; modules, each grown by the 8 px gutter, over nine tenths of the content
area; no list cut by Show all, or showing fewer rows than its header counts, with room for another row; no
list shorter than at 1440x820; no chart leaving more than 15% of its box empty, whether by a picture narrower
than its box or by a module empty under it. Four planted wrong builds must fail: a centred 1440 px column,
lists cut at the laptop row count, a card chart at its old pixel size, and a chart held at its old height.

### The winter scene

`FLOWS_SNOW` in `wrangler.toml` `[vars]` (`on`; anything else is off, and
staging leaves it unset) adds the winter scene to a page the design shell has
marked: `snowShell(html, on)` in `shared/flows-pages.js` writes a
`canvas.fx-snow`, a deferred `assets/js/flows-snow.js` and a Snow switch in
the sidebar foot. The scene is drawn by one worker,
`assets/js/flows-snow-worker.js`.

| Rule | Value |
|---|---|
| Flakes | One per 4,200 px², 48 to 340; 40 per cent near; alpha 0.16 to 0.62, radius 0.5 to 2.5 px |
| Frame | 33 ms at the fastest, step clamped to 50 ms, one canvas pixel per CSS pixel |
| Depth | A far flake inside a pane is not drawn; a near flake or crystal over a pane is drawn at 55 per cent |
| Settled snow | One cap per top-level visible pane, 14 px above its top and as wide; limit = width / 28, 3.5 to 9 px, six tenths on a pane under 80 px tall |
| Layers | Flakes 99; caps on the page 20, on the top bar and tab bar 101, on the sidebar 121; the sill 99 |
| Reduced motion | Settled snow only; nothing moves |
| Reduced transparency, more contrast, forced colours | No scene, no switch |
| The reader's switch | `fx_snow=off`, a first-party cookie on `/flows` |
| A slow device | After 90 frames averaging over 45 ms the flakes are halved; after a second such window the scene stops |

Every colour is read from the page's tokens (`--label-1`, `--accent-soft`,
`--ground-base`); the sheet adds no colour value. Text is held to 4.5:1 over
its own pixels with every cap at its limit (`tests/flows-snow-render.mjs`).

The scene's garland is drawn with the ground, not on the snow's canvas: while
`body[data-snow="on"]` a fir garland with snow and coloured bulbs hangs along
the top edge of the window, and the Snow switch takes it down with the snow
(see "The eave" under "The ground").

## Curves: every rounded outline is curvature-continuous

Under the design switch no outline is a circular arc joined to a straight
edge. Such a join is tangent-continuous and no more (G1): the curvature jumps
from 0 on the edge to 1/r on the arc, and the eye reads the jump as a seam in
any highlight that runs along the edge. The house corner is a quarter
superellipse, |x/a|^n + |y/b|^n = 1 with n above 2. Its curvature is 0 where
it meets the straight edges and continuous between them, so the whole outline
is curvature-continuous (G2). CSS draws it with
`corner-shape: superellipse(K)`, whose exponent is n = 2^K.

What is modelled is that superellipse and nothing else. No platform's
continuous-corner construction is published, and this is not a copy of one:
the claim is curvature continuity of the outline, which the suites below
prove, on the one curve a style sheet can ask an engine to draw natively.

### The registered roles

`shared/flows-g2.js` is the one table (`G2_ROLES`), a leaf with no imports.

| Role | K | n | Corner box | Chosen because |
|---|---|---|---|---|
| pane (panes, cards, tiles) | 1.6 | 3.03 | 1.3 design radii | Rendered beside 1.72 at 1.53 and the squircle 2 at 1.5 and 1.84: at a 22 px design radius this one keeps the corner as tight as the arc it replaces (its diagonal point sits 0.27 radii from the corner, the arc's 0.29) and starts 28.6 px out, inside the pane's own padding; the wider curves took 34 to 40 px of every pane edge. |
| control (buttons, inputs, selects, segmented tracks and knobs, tab bars, sidebar items, chips with corners) | 1.6 | 3.03 | 1.3 design radii | One curve at every size, so a knob sits in its track and a tile in its pane on the same family of outline. |
| float (popovers, sheets, dialogs, toasts) | 1.6 | 3.03 | 1.3 design radii | The same, for the same reason. |
| pill (tags, capsules, tracks rounded by the pill token) | 1.25 | 2.38 | caps 1.3 half-heights long | At 1.6 a half-height corner flattens the tip and the capsule reads as a rounded rectangle; 1.25 keeps a curved tip while the curvature still starts at 0 on the straight side. |

A full circle is not a role. Its curvature is constant, there is no join, and
it stays a circle (`G2_ROUND`). Out of scope as well: data marks in charts
(a drawn series is data and is never smoothed; chart marks are svg, and no
rule here reaches inside an `svg`), and icon artwork.

### Three tiers

The engine support read on 2026-12-05 (check it again before relying on it):
`corner-shape` ships in Chromium 139 and later and in no release of Safari or
Firefox; `clip-path: shape()` ships in Chromium 135, Safari 18.4 and Firefox
148.

1. **Native**, `@supports (corner-shape: superellipse(2))`. A rounded element
   under the design body takes `corner-shape: superellipse(K)` for its role
   and a corner box of 1.3 design radii (a pill: `1298.7px / 999px`, which the
   engine's own clamp turns into caps 1.3 half-heights long). Border, inset
   and outer shadow, outline, overflow clip and backdrop clip all follow the
   curve, because the engine draws them from it.
2. **Path**, where `shape()` parses and `corner-shape` does not. The same
   outline as a piecewise cubic path that is itself G2, as
   `clip-path: shape(...)`. This is the tier Safari and Firefox take. Below a
   floor it draws the hugging arc instead, the largest circular arc that
   contains the path (0.698 of the corner box; 0.863 of a pill's cap), as a
   plain `border-radius` and with no clip: a corner whose design radius is
   under 12.55 px (`pathFloor()` in the leaf) and a capsule under 37.7 px
   tall. There the path and that arc differ by less than 0.25 px
   (`G2_PATH_GAP`), half a device pixel on a display at scale 2. Such an
   outline is G1 and says so here; it lies within a quarter pixel of the G2
   curve, keeps its outer shadow and its outside focus ring, and costs no
   path (see "Cost").
3. **Arc**, everywhere else: the design's own `border-radius`. It is G1 and
   named here as the fallback.

### The tier 2 path, in closed form

Per corner, in a corner box of radius r with the corner at the origin and the
joins at (0, r) and (r, 0), two cubic Beziers mirrored in the diagonal. The
first runs (0, r), (0, p), (0, 2m), (m, m):

- m = r (1 - 2^(-1/n)), where the superellipse itself meets the diagonal.
- The first three points lie on the edge, so the curvature at the join is
  exactly 0.
- (0, 2m) makes the tangent at the diagonal perpendicular to it, so the two
  halves meet with one tangent and, by symmetry, one curvature.
- p = 2m + (3m + sqrt(12 m r - 15 m^2)) / 6 (lengths in units of r in the
  leaf). It is the smallest p for which the curvature rises all the way to
  the diagonal, so each corner has one curvature maximum and the curvature is
  stationary there.

The control point that would give the path the superellipse's own diagonal
curvature, p = 2m + 3 m^2 (n - 1) 2^(1/n) / r, is not used: with it the
curvature peaks before the diagonal and dips at it (0.13% at n = 3, 0.6% at
n = 4), two maxima per corner. With the registered p the diagonal curvature is
2.3% above the superellipse's for the corner roles and 3.6% for the pill, and
the path stays within 0.0012 of a corner box of the superellipse (0.0017 for
the pill): 0.033 px at the pane's 28.6 px corner box.

`scripts/build-flows-glass.mjs` writes `assets/css/flows-g2.css` from the
leaf (`--check` exits 1 when the file is stale; `tests/flows-g2.mjs` holds
it). No stylesheet carries a hand-typed control point.

### How one sheet reaches every radius

The generated sheet mirrors every `border-radius` declaration of the Flows
sheets (base, the shell, the page sheets in the order the pages link them,
the design sheet last) under its own selector and its own at-rules, nested
beneath the design prefix. A mirrored rule therefore weighs its source plus
one class and one attribute and resolves exactly as the cascade it copies.
Whatever the build can settle it writes as a number, so that an engine
matches a selector and reads two declarations and computes nothing. A
subject that is only a list, `:is(.a, .b)`, is written as its members where
they weigh the same: an engine files a rule under the class of its subject,
a list of several has none, and such a rule is tried on every element of the
page. The design sheet's own rules are written the same way.

**Native tier.** `corner-shape: superellipse(K); border-radius: <1.3 design
radii>` per mirrored rule, with no custom property and no shared rule. A
token counts as settled when its definitions agree, or when the design sheet
sets it unconditionally on the prefix and on every selector where a base
sheet sets it (the tile radius is 22 px under the switch for that reason). A
radius the build cannot settle is written as its source scaled by 1.3 in a
`calc()`.

**Path tier.** Per mirrored rule, the hugging arc as a plain length and two
registered, non-inherited properties: `--g2-k`, the clip (a shape variable,
or `initial`), and `--g2-f`, the ring offset of a clipped element. The path
depends on the corner box alone, so one `shape()` per distinct corner box
(five, for design radii of 14, 16, 22, 26 and 28 px) and per capsule height
(one, 44 px) is written once on the body (`--g2-s2860`, `--g2-p4400`); a
radius that is not settled carries its own shape built from its source
expression. Two rules inside
`@scope (.flows-body[data-design="2"]) to (svg > *)` then do the work:
the 130 selectors whose mirrored rule clips take `clip-path: var(--g2-k)`,
and a focused element takes `outline-offset: var(--g2-f, var(--g2-o))`.
Nothing inside an `svg` is reached. The clip travels in a property so that
the last mirrored rule to match decides the arc and the clip together and an
exception clears both with one declaration.

A pill's cap needs its height, which no coordinate of `shape()` can read:
the mirror takes the `height` or `min-height` the pill's own selector
declares, `G2_PILL_HEIGHTS` holds the few set by another class, and a pill
whose height no sheet states keeps the semicircle it has (7 selectors,
counted in the build's report). Under the floor, a rule that
states a height takes the arc of the smaller of its corner box and half that
height (46 selectors), which is what the native tier's own clamp draws;
`G2_TIGHT` names the one track whose height another rule states.

**Exceptions**, written `!important` so that no mirrored rule clips them
again: an element with a pseudo-element that reaches outside its box (hit
areas, markers; the build finds 39), an element whose own rule draws an
outer shadow the design sheet does not flatten (popovers, sheets, dialogs,
toasts, the segmented knob; 70 selectors), the elements of `G2_OWN_CLIP`,
and an element whose sheet declares a `clip-path` of its own (30, restated).
Every `outline-offset` of the sheets is mirrored into `--g2-o` (144).

Under the switch every radius must therefore be declared in a Flows sheet
with the `border-radius` shorthand. An inline style would keep its own arc,
and a longhand would be zeroed; `tests/flows-g2.mjs` fails on a longhand and
the render suite on any element whose outline is not its role's. After a
change to any `border-radius`, `outline-offset`, `box-shadow`, pill height
or pseudo-element that reaches outside its host, run
`node scripts/build-flows-glass.mjs`.

### What follows the curve in the path tier, and what does not

- **Fill edge**: the path, exactly, on a clipped element; under the floor
  the hugging arc, within 0.25 px of it.
- **Border, inset shadow, backdrop blur**: the engine shapes these with
  `border-radius`, the hugging arc. On a clipped element the clip then trims
  it, so the outer edge is the path and the inner edge the arc's, within
  0.0154 of a corner box: 0.44 px at the pane.
- **Rim**: the computed rim (see "Glass optics") is an image cut on the
  superellipse itself, so its bright line follows the curve in both tiers.
- **Focus ring**: an outline outside the box would be cut by the clip, so a
  clipped element draws it inside (`outline-offset: -2px`). Every other
  element keeps the offset its own rule gave it.
- **An element that casts an outer shadow is not clipped.** `clip-path`
  removes everything outside the outline, the shadow with it. Popovers,
  sheets, dialogs, toasts and the segmented knob therefore keep their lift
  in the path tier and stand on the hugging arc: G1, within 0.44 px of the
  path at a 22 px radius. Putting them on the exact curve needs the shadow
  drawn by a second box, component by component; it is recorded and not
  done.
- **A clipped container becomes a backdrop root.** A descendant's
  `backdrop-filter` then sees only what the container painted.
- **Not clipped at all**: a corner under the floor, the exceptions above,
  and a square corner.
- **Four-corner radii** (a sheet rounded at the top only, the Ask bubbles)
  get an explicit rule each, per corner, in both tiers.

The path tier is rendered in three engines. In Chromium the suite drops
`corner-shape` with an injected rule. Playwright's WebKit and Firefox builds
take the tier by themselves, and where they are installed the suite judges
every Flows page in them (`D2_ENGINES=webkit,firefox` makes a missing build a
failure; CI installs Chromium alone and prints that the block did not run).
Those are Linux builds of the engines, not Safari on a device: what is
proved is how WebKit and Gecko resolve and paint the rule, not one vendor's
compositor. One WebKit defect is worked round: an explicit `inherit` of a
registered non-inherited property can resolve from another element's cached
style, so a mirrored `border-radius: inherit` sets `--g2-k: initial` and its
element is covered by the ancestor's clip.

### Cost

Bytes, held by `tests/flows-weight.mjs` (`DESIGN-A`) and paid only under the
switch: `flows-d2.css` 67.9 KB (9.7 KB gzip); the generated `flows-g2.css`
188.6 KB (17.8 KB gzip), of which an engine applies one of two blocks, the
native one about a third of the file; the generated `flows-glass.css`
18.9 KB (11.4 KB gzip); and, for a marked engine alone, the lens file,
13.0 KB (4.7 KB gzip). None of the sheets adds a script; the one script of
the design, the ground's client, is counted under "The ground".

Style time, measured on 2026-12-06 in Chromium 153 at 1440x820. One
full-document style recalculation is forced (a custom property changed on
the root, then a computed style read) and traced. The figure is the
recalculation's thread time, which a busy machine does not stretch the way
it stretches the wall clock, times four for a processor throttled four
times; each is the median of 84 recalculations, with the sheets switched in
turn inside one page load. The path tier is Chromium with `corner-shape`
dropped.

| Page (elements) | Design and glass sheets | + curves, native | + curves, path |
|---|---|---|---|
| Home (1,597) | 84 ms | + 8 ms | + 28 ms |
| Bullish board (3,278) | 98 ms | + 2 ms | + 7 ms |
| Market (3,754) | 164 ms | + 10 ms | + 38 ms |
| Ticker (1,795) | 62 ms | + 11 ms | + 4 ms |

The bar set for shipping was 20 ms for the native tier and 60 ms for the
path tier on Home and the bullish board, and both tiers ship. The machine
is shared: on a busy minute the medians ran to twice these (Home's path
tier once read 61 ms), while the lowest fifth of each run stayed within a
few milliseconds of the table. The glass sheet's share of the first column
is 1 to 10 ms. A full recalculation is the worst case; an interaction
recalculates a subtree.

How the cost came down, on Home by the same method:

| Form of the curve sheet | Native | Path |
|---|---|---|
| Every corner computed on the element through registered properties, one rule per tier keyed by 592 selectors | about 45 ms | about 200 ms |
| Plain declarations per mirrored rule, a path only from 12.55 px | about 10 ms | about 30 ms |
| List subjects written apart, in the design sheet and in the mirror | 8 ms | 28 ms |

The last step did more for the larger pages, where a rule tried on every
element is tried on twice as many: Market's path tier fell from about 56 ms
to 38 ms, the board's from about 29 ms to 7 to 11 ms, and the design sheet itself
lost 2 to 4 ms of thread time there.

What still costs. On the path tier each clipped element substitutes and
parses its `shape()` (28 elements on Home, 50 on Market, 3 on the board),
and every mirrored rule sets two registered properties. Thirteen rules of
the design sheet keep a list subject whose members weigh differently and
are tried on every element; writing them apart without changing which rule
wins is recorded and not done.

### Proof

`tests/flows-g2.mjs` (Node): for each registered exponent, and five more, the
tangent and the curvature taken from both sides of every join agree to 1e-9,
the curvature is 0 at the edge joins and has one maximum per corner, and the
deviation and hugging bounds hold. The generated sheet is what the build
writes; every `border-radius` and `outline-offset` of the Flows sheets is
mirrored; the native tier holds no custom property; every literal corner
box is 1.3 times a radius its own source rule states, through a token where
the source names one; every capsule is the registered pair; each shape
variable, evaluated with numbers, is the leaf's outline control point for
control point; the floor is the radius at which the gap is 0.25 px, and a
path-tier rule is an arc below it and a shape from it up; the scoped rule's
list is exactly the selectors whose rule sets a clip; the exceptions, the
restated clips and the ring offsets are all there. Planted wrong
constructions each fail: a circular arc (the curvature jumps), a kink (the
tangent breaks), the curvature-matched control point (two maxima), a control
point moved 3% either way, a control point off the edge, another exponent.

`tests/flows-design2-render.mjs`: on every Flows page at 1440x820 and
390x844, in every tab state, each visible element with a radius is read with
the generated sheet on and off: its computed `corner-shape`, `border-radius`
and `clip-path`, and none of the sheet's own properties. Natively it must
compute its role's `superellipse(K)` on a corner box of 1.3 times the radius
the page gives it without the sheet. With `corner-shape` dropped, a clipped
element must compute a `shape()` whose control points, evaluated for its own
box, are the leaf's within 0.05 px, over the hugging arc; an unclipped one
must sit under the floor on an arc within 0.5 px of the native outline
(0.75 px where the box is narrower than 1.3 of its height). A circle must
stay a circle, a square corner square, and no clipped element may keep a
part outside its box. The focus ring of each sampled control is read in
both tiers: a control clipped to the path must draw it inside, and every
other one must keep the offset it has natively. The silhouette of a pane, a
button and a pill is read off a device-scale-4 screenshot at each corner and
held within 0.5 px of the superellipse in both tiers (measured: 0.04 to
0.08 px natively; on the path 0.09 px for the pane, and for the button and
the pill, which stand on the arc, 0.15 px and 0.19 to 0.25 px).

Where Playwright's WebKit and Firefox are installed the suite then opens
every page at 1440x820 in each. Both take the path tier by themselves; on
2026-12-05, in WebKit 26.5 and Firefox 151, 2,041 and 2,040 rounded elements
were judged, 168 of them clipped, with no fault, and the silhouettes lay
0.08 to 0.19 px from the superellipse.

Planted wrong builds, each failing: an arc in the scaled corner box, the
squircle exponent, a control point moved 3%, the pane left out of the clip
list, a pill cap two thirds as long, the scale left out, a rounded square
corner, a circle given the corner role, a clipped hit area, a stale corner
box, every clip cleared, a rim arc of the design radius, a squeezed track on
its full corner box, a ring fallback dropped, a clipped control with its
ring outside, and two wrong silhouettes.

## Glass optics: one slab model

Under the design switch the edge of every glass surface is computed, not
drawn by hand. `shared/flows-optics.js` is the model, a leaf with no imports;
`scripts/build-flows-glass.mjs` turns it into `assets/css/flows-glass.css`
(tokens and rims) and `assets/img/flows-glass.svg` (lens maps). No sheet
carries a hand-typed highlight, sheen or lens under the switch: the build
flattens the shell's own.

### What is modelled

A surface is a slab of clear glass lying on the page, seen from straight
above. Its top is flat in the middle and rounded over at the rim: at a
distance d inside the outline, measured along the inward normal of the
superellipse the surface is cut on, its height is

    h(d) = T g(d / W),    g(u) = (1 - (1 - u)^q)^(1/q),    q = 2^1.6

with T the thickness and W the width of the rounded edge. g is a quarter
superellipse of the same exponent as the corner, so the profile of the edge
and the outline of the corner are one family of curve.

- **Refraction.** A ray from the eye meets the top surface, whose normal
  follows from the slope of h, and is bent by Snell's law in vector form. It
  then runs through the glass to the page beneath and lands
  D(d) = h tan(angle to the vertical) nearer the middle of the surface than
  it entered. The underside is in contact with the page, so there is no
  second refraction. D is the displacement the lens map carries.
- **Reflection.** The share of light the top surface reflects is the exact
  Fresnel reflectance for unpolarised light (the mean of the two
  polarisations), not Schlick's approximation: 4.2% face on, rising to
  everything at grazing incidence. The rim's brightness at a point is that
  share times the radiance of the lights in the mirror direction.
- **Dispersion.** The index comes from a catalogue glass, N-BK7
  (n_d 1.5168, Abbe number 64.17), through a two-term Cauchy fit
  n = A + B / lambda^2 with A = 1.50458 and B = 0.0042174 square
  micrometres: 1.5146, 1.5185 and 1.5254 at 650, 550 and 450 nm. The
  displacement of red and of blue then differ by at most 0.032 px on the
  thickest slab. That is under a device pixel on any display, so no colour
  fringe is drawn; one index, at 550 nm, shapes every map.
- **Absorption.** The tint of a slab is 1 - exp(-a T) (Beer-Lambert). The
  build stops when a material token's alpha is not its slab's tint.
- **Scatter.** A frosted slab spreads what is behind it over a radius of
  T tan(scatter angle); that radius is the blur of its backdrop filter.
- **Light.** The lights are the ground's own emitters (`FIELD`, the three
  radial pools of the winter ground, value for value: the build stops when
  the shell paints another ground). Each becomes a soft source at 60 degrees
  from the vertical in the direction of its pool, the low pool at 0.35 of
  its strength as fill. One gain, 10, sets how bright a rim reads; it is a
  free choice, stated here, and not a measurement of anything.

### The slabs

| Slab | Surfaces | T = W | Finish | Tint | Frost | Largest D |
|---|---|---|---|---|---|---|
| thin | chip rows | 2.4 px | smoke | 0.46 | 11.5 px | 0.86 px |
| chrome | sidebar, tab bar, top bar | 3.4 px | smoke | 0.58 | 16.3 px | 1.22 px |
| pane | panes, cards, tiles, strips | 5 px | smoke | 0.72 | 24 px | 1.79 px |
| float | dialogs, sheets, the popover, the palette, the Ask dock | 7.2 px | smoke | 0.84 | 34.6 px | 2.57 px |
| knob | the selected item of a switch | 3.2 px | opal | 0.14 | 12 px | 1.14 px |
| control | top bar controls | 1.3 px | opal | 0.06 | 4.9 px | 0.47 px |

Smoke absorbs 0.2546 a pixel of depth and scatters at atan 4.8; opal 0.0471
and atan 3.75. Every slab is N-BK7 with q = 2^1.6. Thickness follows
elevation: what floats higher is thicker, so it is darker, softer behind and
bends more.

### What is drawn from it

- **Rims, in every engine.** Per surface and radius the build ray-traces
  the rim once: a tile at two pixels a CSS pixel, sixteen samples a pixel
  averaged in linear light, stored as a palette PNG in a data URI and applied
  as a nine-slice `border-image` (`--gl-rim-pane-22`, `pane-14`, `chrome-22`,
  `chrome-top`, `float-22`, `knob-6`, `knob-8`, `control-10`; 9.6 KB of
  PNG in all). The corner tile is cut on the superellipse, so the bright
  line follows the curve in both curve tiers. A rim needs a curve tier: it
  is set inside the same `@supports` as the curves.
- **Lenses, where the engine can bend a backdrop.** Four registered
  surfaces carry a displacement map built from D: the two knobs, the float
  (which every dialog, sheet, popover and the Ask dock wears) and the phone
  tab bar's top edge. A map is an SVG filter in the lens file whose image is nine
  tiles of fixed size (four corners, four edges, a neutral middle), so the
  rounded edge keeps its width whatever the size of the box. The token is
  the slab's frost and then the map, in that order. Only an engine the shell
  has marked (`data-refract="1"`, see "Refraction on four surfaces") is
  given a token that names the file, so no other engine requests it.
- **Frost and tint**, as tokens: `--gl-frost-<slab>`, and the material
  alphas the build checks.

Under reduced transparency, more contrast or forced colours every token of
the sheet is unset and the shell's own fallbacks stand.

### What is not modelled, and what is not claimed

- No light bounces inside the glass, the glass casts no caustic and no
  shadow of its own, and nothing but the three lights is reflected: a rim
  does not mirror the page, the snow or a neighbour.
- The rims are images made at build time. They do not move with the
  pointer, with scrolling or with what passes behind the glass.
- The view is orthographic and the lights are fixed.
- Safari and Firefox draw no live refraction: both parse a `url()` in
  `backdrop-filter` and draw nothing for it. They get the frost and the
  computed rim.
- The frost is proved in Chromium alone. Playwright's WebKit and Firefox
  builds for Linux paint no backdrop filter at all (a probe over stripes
  reads them sharp through a `blur(12px)`), so in those builds the suites
  prove the curve and the rim and say nothing of the blur; a float there
  shows the page sharp through its 0.84 tint, which Safari and Firefox
  themselves do not do.
- The lens is on the two knobs, the phone tab bar's top edge and every
  float (dialogs, sheets, the popover, the palette, the Ask dock, the
  ticker's module sheet). Tooltips, toggles, sliders and the top bar's
  strip have none.
- This is a model of a glass slab under stated lights, held to closed forms
  and a ray tracer. It is not a copy of any platform's material, whose
  construction is not published, and it does not claim to match one.

### Cost

Bytes are in "Cost" under "Curves": the glass sheet is 18.9 KB (11.4 KB
gzip, because an image does not compress twice; 3.1 KB of it is the ground's
first paint and table) and the lens file 13.0 KB (4.7 KB gzip), requested by
a marked engine alone. Neither adds a script; the ground's client is counted
under "The ground". A
rim is one `border-image` on an element that already has a border; a lens is
one more primitive in a `backdrop-filter` that already blurs.

### Proof

`tests/flows-optics.mjs` (Node) holds the leaf to closed forms:
the Cauchy fit returns n_d at the d line and the catalogue's Abbe number;
the refraction vector obeys sin i = n sin r for 400 rays, stays in the plane
of incidence and retraces itself, and the displacement equals an independent
tracer's through the same profile; the reflectance is the textbook form at
every tenth of a degree, with reflected and transmitted flux summing to 1 in
both polarisations, the parallel term vanishing at Brewster's angle and
everything reflected past the critical angle; the edge leaves the page
vertically and meets the flat top with no jump in curvature; two slabs
absorb as one of their summed thickness; the frost of the pane and of the
knob are the blurs the shell gives them; the highlight sits where the mirror
condition puts it; every map and rim tile is the leaf's, pixel for pixel;
and the rim's lights are the ground's own emitters. Planted: Schlick's curve, Snell's law the
wrong way round, air's index, lights on the far side, a map with the sign
turned, a stretched map. The same suite holds the ground's model (see "The
ground").

`tests/flows-optics-render.mjs` (Chromium, and WebKit and Firefox where
installed) renders the real surfaces. Every pixel inside a lens is read at
device scales 1 and 2 and must be displaced as the leaf says, within half a
pixel and one step of the map, with nothing moved past the edge width; on a
hairline grid, lines placed at known distances across an edge and a corner
must be drawn where D puts them, to the pixel. Every rim is read off the
page at samples on its edges, its corner diagonals and scattered over its
corners and held to the Fresnel share times the light, within 5 code
values, in all three engines. The gate, the
drop under each preference and the order of frost and map are checked.
Planted wrong builds, each failing: the old stretched ramp, a displacement
that points outward, air's index, an edge width tied to the box, a map cut
for another slab, a rim lit from the far side, a rim of another radius, a
rim ten times too dim, a rim of another slab, a rim at one pixel a CSS
pixel, lens tokens outside the gate, the drop block deleted, a token that
bends before it frosts.

`tests/flows-design2-render.mjs` then counts them on every swept page: each
surface that should own a rim or a lens has the registered one for its
radius and slab (1,331 rims and 173 lenses read), and none has another's.

## The shader glass: the rim as a fragment shader

The owner's direction of 2026-12-06 moves the optics of the glass from stylesheet images and SVG displacement
filters to a WebGL2 GLSL ES 3.00 fragment shader, in every engine, with a bevel so thin that nothing is harder
to read. The stylesheet rim of the slab model above stays as the first paint and as the fallback. The shader is
written as text in `shared/flows-optics.js` (`RIM_FRAGMENT`) beside the reference arithmetic it is held to, and
the page role of `assets/js/flows-glass.js` runs it.

### What is modelled

- **The outline** is the registered G2 curve of the surface, and the shader's distance to it is the true
  Euclidean one: straight edges exactly, and on a corner the foot point of the superellipse by four Newton steps
  in whichever chart is better conditioned (under 1e-12 px from a brute-force nearest point in the leaf, within
  0.004 px in the shader as read back). The superellipse's own gauge is not a distance: on a 22 px corner it is
  off by more than 0.1 px, and the planted build that uses it fails.
- **The bevel** is a circular meniscus, the owner's profile: at a distance d inside the outline the surface
  stands `h = T sqrt(1 - (1 - d / W)^2)` above the page, vertical at the outline and flat at W. Inside W the
  face is flat and the shader writes nothing there: the displacement of the core is exactly zero.
- **Refraction** is Snell's law, once for each colour channel, with the indices of the catalogue glass N-SF11
  (n_d 1.78472, V_d 25.68) worked from those two numbers: 1.7762 for red, 1.7913 for green, 1.8174 for blue.
  A dense flint is chosen because a bevel this narrow shows dispersion only in a glass that has some. On the
  pane lens the page is displaced by at most 10.7 px, 1.4 px inside the outline, and red and blue part by at
  most 0.31 px.
- **Reflection** is the exact unpolarised Fresnel term of the tilted surface, not Schlick's approximation, which
  is off by more than 0.02 at these angles. The transmitted light is scaled by one less the reflectance and
  normalised by the flat face's own, so the bevel meets the face without a step.
- **What the mirror sees.** A reflected ray that points down lands on the page outside the outline and takes its
  colour from there; one that points up sees the three lights of the ground, as lobes.
- **Tint** is Beer-Lambert along the bent path, from the surface's own computed fill: a pane that is 60%
  opaque through its depth is more opaque where the path through the bevel is longer.
- **The bevel is polished.** Frost is the finish of the flat face (the surface's own backdrop blur); the bevel
  carries none, which is what lets a hairline behind it stay a hairline.
- **Four taps a pixel**, on a rotated grid, so the outline's edge and the caustic line are antialiased.

### The lenses

| Role | Bevel W | Depth T | On a 22 px corner | On a 14 px corner | On a 10 px corner |
|---|---|---|---|---|---|
| thin | 3 px | 10 px | 3 | 3 | 2.5 |
| chrome (bars) | 4 px | 12 px | 4 | 3.5 | 2.5 |
| pane | 4 px | 16 px | 4 | 3.5 | 2.5 |
| float (sheets, dialogs) | 6 px | 22 px | 5.5 | 3.5 | 2.5 |
| knob | 3 px | 8 px | 3 | 3 | 2.5 |
| control | 3 px | 8 px | 3 | 3 | 2.5 |

W is never wider than a quarter of the corner radius (`lensOf`), so a small corner narrows its own bevel. No
line of text, numeral, mark or control lies within W plus 2 px of its surface's outline; the render suite
measures it with the same distance on five pages (text by its ink, a rounded control by its own corner), and a
canvas that fills its surface edge to edge is the surface's own picture and is not counted.

### How it is drawn

- **One context for the page.** The shader draws into one canvas that is never attached to the document.
- **Each surface carries its own strips.** A surface gets four small 2D canvases (top, bottom, left, right; one
  tile when the surface is small) inside an open shadow root, behind its content, so the glass moves with its
  surface and cannot swim against it. Only the band is drawn: at 2560x1440 Home's nineteen surfaces hold 2.1 MiB
  of strip, against 14 MiB for a canvas the size of the window.
- **One draw and one readback a flush.** Every strip that changed is packed into one atlas 2048 px wide, drawn,
  read back once and copied to its strip.
- **Nothing at rest.** A strip is redrawn only when its surface's box, lens, fill or what lies behind it
  changes (a resize, a scroll under the fixed ground, a font arriving). No frame loop exists.
- **Handover.** The root is marked `data-glass="gl"` only after the first full flush, and one generated rule
  then takes the stylesheet rim off each surface the shader has drawn (`[data-gl]`). Until then, and on any
  failure, the page is the stylesheet material, pixel for pixel.

### The probe and the ways back

Before the root is marked, the shader renders a bar texture through a known lens and the page reads numbers
back: the distance at a corner (within 0.25 px), the displacement of each channel at four depths (within
0.5 px), and the reflected light. The expected numbers travel in the generated sheet (`--gl-lens`). A device
that answers wrong keeps the stylesheet rim. So do: no WebGL2, a shader that does not compile or link, a
software rasteriser (refused by `failIfMajorPerformanceCaveat` and by the renderer's name), and a context lost
in mid-session, which hands every surface back and proves itself again when it is restored. A reader who asks
for less transparency, more contrast or forced colours never has a context asked for.

### Which surfaces, this pass

The shader draws the rim of every surface that lies on the ground: the sidebar, every pane and card, and the
smaller panes (the KPI cells, the hero strips, the glance cards). Still on the stylesheet rim: everything that
opens over the page (floats keep their backdrop frost and take a shader rim next), controls and knobs, the top
bar's lower edge, and Home's hero, whose glass is drawn on a pseudo-element.

### What is not modelled, and what is not claimed

- The rim refracts the ground: the light field, the garland and the yard. The garland is refracted in its
  steady frame; a bulb's twinkle is not followed into the rim. The stars are not in it.
- The first paint is the stylesheet rim of the slab model above (a crown glass, a bevel as wide as the slab), so
  the edge changes once, at the handover, to the thinner and denser lens.
- The shader is compiled on the main thread and its readback is synchronous. On the software rasteriser used
  for the proofs the first frame takes about two seconds, nearly all of it the compile; on a graphics processor
  it has not been timed.
- Chromium ran every proof. A WebKit build (26.5) ran the same shader and its numbers matched the leaf.
  Firefox's headless build here offers no WebGL2, so there the shader did not run and only its way back was
  exercised. Safari on Apple hardware has not been run: look at the edge of a pane over a lamp of the ground,
  and at a pane's corner against the garland.
- Where the owner's showcase and this differ: the showcase measures distance by the superellipse's gauge, uses
  Schlick's term, an index of 1.52 moved by a fixed 0.055 for red and blue, a 52 px bevel with frost in it, and a
  frame loop. Here the distance is Euclidean, the Fresnel term exact, the indices a catalogue glass's, the bevel
  3 to 6 px and polished, and a strip is drawn once.

### Cost

| Where | Surfaces | Strips | Strip memory | Window-sized canvas would be | Draws to first frame | Readbacks |
|---|---|---|---|---|---|---|
| Home, 2560x1440, scale 1 | 19 | 76 | 2.1 MiB | 14.1 MiB | 105 | 6 |
| Home, 2560x1440, scale 2 | 19 | 76 | 7.8 MiB | 56.3 MiB | 161 | 6 |
| Home, 390x844, scale 3 | 6 | 24 | 1.5 MiB | 11.3 MiB | 33 | 6 |

The drawing buffer is the atlas (2048 px wide, as tall as a flush needs: 4.5 MiB, 12.5 MiB and 4.0 MiB above)
and is given back two seconds after the last flush, so at rest the shader holds the strips and nothing else.
The client grew by 26.8 KB (8.8 KB gzip) and the generated sheet by 1.3 KB.

### Proof

`tests/flows-optics.mjs` holds the leaf: the indices against the glass's Sellmeier coefficients, the ray
against the slab model's own functions, reflectance plus transmittance equal to one, the foot point against a
brute-force nearest point on six corners, the strips and the atlas, the field as uniforms, the probe's
expectations, and the generated tokens. `tests/flows-rim-render.mjs` runs the page in Chromium with a software
GL the page is told to accept and reads the shader back through a test hook: distance, displacement per
channel, reflectance, dispersion and the ground held to the leaf; every rim pixel on the live ground and on a
hairline grid within two and three code values of the leaf's reference renderer; the core unchanged to the
pixel; one context; the attribute after the first frame; nothing drawn at rest; strips locked through scroll,
resize and reopening; nothing under the bevel; the four ways back pixel for pixel the stylesheet material; the
three reader preferences; and twelve planted wrong builds, each of which must fail: the gauge as the distance,
Schlick, one index for three channels, a displaced core, a 12 px bevel, the SVG lens left as the engine, the
probe skipped, the attribute before the first frame, a second context, a frame at rest, canvases that swim on
scroll, and content under the bevel.

## The ground: a light field in linear light

Under the design switch the page ground is radiance, not a stack of
gradients. `FIELD` in `shared/flows-optics.js` is the one table, and the
functions after `fieldList` in that leaf are the model. Layered backgrounds
cannot draw it: an engine adds layers in encoded values and rounds each to
whole codes, so the sum of three pools is neither a sum of light nor free of
bands. The same three pools added after encoding are 11.5 code values from
the field where they overlap.

### What is modelled

- **An ambient term.** Four stops down the viewport (`FIELD.base`), decoded
  and interpolated in linear light.
- **Three emitters** (`FIELD.emitters`: key, right, low), each placed and
  sized as a fraction of the viewport. A pool is the irradiance of a small
  lamp at height h over a matte plane, `E(r) = E0 (1 + r²/h²)^(-3/2)`, which
  is the cube of the cosine of the angle from the vertical. h is 0.26 of the
  pool's radii and E0 is 0.2 times the emitter's power times its colour,
  decoded (`FIELD.height`, `FIELD.flux`).
- **Stars.** One for every 9,000 px², at most 280, placed by a hash of the
  size; each a three by three spot of a Gaussian of 0.6 px whose peak lies
  between 0.003 and 0.02 of display white, most of them faint.
- **One sum, one encoding.** Every term is added as radiance and the sum is
  encoded once through the sRGB curve (a table of 1,024 steps in the square
  root of radiance, read with interpolation, within 0.002 of a code value).
- **Dither.** Before a value is rounded down, the interleaved gradient noise
  threshold of its pixel is added, offset by channel. A flat radiance is then
  two neighbouring codes whose mean is its exact encoded value, and a run of
  pixels follows the field where rounding would hold a band. The thresholds
  of two neighbours are never a whole step apart (at most 0.573 across and
  0.691 down), so two neighbours can be two code values apart only where the
  field itself climbs more than 0.43 of a code value a pixel across or 0.31
  down. At 1440x820, 1024x768 and 390x844 there is no such pair.

### How it is drawn

- **The first paint** is `--gl-ground` in the generated glass sheet: one
  radial gradient an emitter over the ambient gradient, 2.3 KB. Each
  gradient's colour and its seventeen stops are fitted by the build so that
  the layered result is the radiance sum under that lamp. It is within 1.2
  code values of the field as an engine layers it and within 3 as an engine
  rounds it, with no stars and no lights. It is also the ground of an engine
  with no worker canvas.
- **The field** is drawn on `canvas.fx-ground`, which the design shell
  writes as the first child of the body (fixed, z-index -2: over the first
  paint, under the page). `assets/js/flows-glass.js`, the shell's last
  script, has two roles. On the page it never draws: it reads the table from
  the sheet (`--gl-field`, 144 plain numbers), transfers its two canvases to
  a worker started from the same file and tells it the size, the device's
  pixel ratio, whether the winter scene is on, reduced motion and a hidden
  tab. As the worker it
  paints the whole field once a size, at one canvas pixel a CSS pixel and at
  most 2.2 million pixels, and the canvas fades in over the first paint. It
  is static: nothing on it is ever repainted.
- **The canvas is 100lvh tall**, so a phone's collapsing toolbar changes
  nothing and draws nothing again.

### The eave: a fir garland, drawn in the same light

The winter scene's lights are not dots on the ground. While
`body[data-snow="on"]` a garland of fir hangs across the top edge of the
window with snow on it and a string of coloured bulbs in it, and the bulbs
light the fir. `FIELD.garland` is its table and `eaveScene`, `cover`,
`eavePainter` and `eaveRadiance` in the leaf are its model.

- **Geometry.** The garland's line is a catenary between pins every 236 px
  or so, from 6 px above the edge to at most 3 px below it. Along it, every
  2.6 px, a twig of 10 to 19 px lies along the line, and every 6.5 px one
  hangs. A twig is a spine of bark that bends under its weight, with a pair
  of needles every 1.35 px, 3.2 to 6 px long, tapering to half their width.
  Every length, angle and shade comes from a hash of the table's seed and
  the thing's index, so a width has one garland. About ten needles a pixel
  of width: 15,500 things at 1440 px.
- **Rime and snow.** Three needles in ten, more of those that point up,
  pale toward their tip. On about a third of the front twigs lies a mound
  of snow: a short chain of soft discs, wider than tall, lit from above.
- **Bulbs.** One every 46 px along the line, 3.2 px across, in six colours
  taken in turn: warm white, red, amber, green, soft white and blue. Each
  hangs in front of most of the fir (so a few needles cross it), is whitened
  toward its hot centre and carries a halo that ends at 26 px. Every third
  bulb dips to 45 per cent in a raised cosine once every 4.5 to 8.3 s; the
  others burn steadily.
- **Light.** A needle or a mound shows its own colour times the light that
  reaches it: the cold light of the sky, plus for each bulb the lamp law
  again (`(1 + d²/n²)^(-3/2)`, n 6 px) times a window that ends at 26 px,
  in the bulb's colour. So fir near a red bulb is red, snow near a blue one
  blue, and a twinkle moves the fir around it. Things are laid back to
  front with the coverage of their own outline; everything is radiance
  until the one encoding and the one dither of the ground.
- **Linear in each bulb.** What a bulb adds to a pixel, on needles, on
  snow, through the fir in front of it and in its halo, is one amount times
  its level. The painter keeps that amount as a patch for each twinkling
  bulb and adds or takes away the change; the steady bulbs are part of the
  resting band.
- **Two lines it does not cross.** No bulb reaches below 12 px and no needle
  below 18.5 px, which keeps the garland above the text of the top bar's
  controls: with every bulb at full, all text keeps 4.5:1.
- **On the device's grid.** The garland is fine detail, so it is not drawn
  on the ground's canvas. `canvas.fx-eave` is the body's second child (fixed,
  36 px tall, z-index -1: over the ground, under the page) and is painted at
  the device's own pixels, up to 700,000 of them. Its sky is the ground's
  sky with the ground's stars, so at one canvas pixel a CSS pixel the rows
  under the lights are the ground's own pixels and the band has no seam.
- **Ticks.** While lit, the worker wakes every 80 ms and repaints only the
  patch of a bulb whose light has moved by 0.004. The band fades in over
  1.4 s when the scene starts and out with the Snow switch (an opacity of an
  opaque band, so the settled frame is exact). Under reduced motion every
  bulb is at full and nothing ticks; in a hidden tab nothing ticks. Without
  the winter scene the garland is never built.

Red and green bulbs are in the string on purpose. The pass before held them
back because every page reads those two colours as down and up; but the
bulbs sit in fir, on a cord, above every pane, six colours in turn, and a
string of Christmas lights without them is not one.

### The yard: a line of firs under the open pages

Three pages leave the ground open under a single card: the sign-in page, a
refused sign-in and the not-found page. There, while the winter scene is
on, a line of snowy firs stands on a bank of snow along the bottom edge of
the window, and one fir in every second group wears the garland's bulbs.
`FIELD.yard` is its table; `yardOf` and `yardScene` in the leaf build it,
and the eave's own painter and model draw and prove it.

- **Firs.** A group every 300 px or so, two to five firs each, 28 to 112 px
  tall, nearer ones taller. A fir is a trunk of bark with a pair of boughs
  every 2.3 to 3.2 px, longer and more drooped toward its foot; a bough is
  the garland's twig, with the same needles, rime and mounds of snow (on
  four boughs in ten of the nearer firs). Every fir stands behind the
  bank's crest, so its foot is in the snow, and none grows into the top
  five pixels of the band.
- **The bank.** One thing in front of all the others: everything below a
  crest of two swells, bright on the crest and falling into shade below it
  by a third of its range every 16 px.
- **The lit fir.** The tallest fir of every second group carries bulbs on a
  third of its boughs between a tenth and two thirds of its height, in the
  garland's six colours, 1.7 px across, a third of them twinkling. They
  light the boughs and the snow on them by the same law as the garland's.
  No bulb hangs within 8 px of the bank, because snow that near a bulb
  burns white.
- **Its own sky.** `canvas.fx-yard` is the body's third child on those
  pages alone (fixed over the bottom 120 px, z-index -1, written `hidden`).
  The page tells the worker where the canvas really lies, and the band's
  sky is the field at that height with the ground's stars, dithered on the
  ground's own rows: at one canvas pixel a CSS pixel its top rows are the
  ground's pixels.
- **Only with room.** The client measures where the page's card ends. The
  yard is planted, and the canvas shown, only when the card ends at least
  12 px above the band; a short window, or a taller card after a refused
  sign-in on a narrow phone, leaves it out, and a resize asks again.
- **No yard elsewhere.** A shell page's panes cover the ground down to the
  bottom edge, and a document page's text scrolls over it, so neither gets
  the canvas and the worker builds nothing for them.

| State | Ground | Eave | Yard (open pages) |
|---|---|---|---|
| Design 2 | The first paint, then the drawn field with its stars | Not built | Not built |
| Design 2 with the winter scene on | The same | The garland, twinkling | The firs, the lit ones twinkling, where the card leaves room |
| The Snow switch off, or `FLOWS_SNOW` off | The same | Faded out; the worker sleeps | Faded out |
| Reduced motion | The same | Every bulb at full, still | The same |
| Reduced transparency, more contrast, forced colours | The flat `--ground-base`; no canvas, no worker | None | None |
| No worker canvas in the engine | The first paint | None | None |

Under the three preferences three guards stand, and any one alone keeps the
worker away: the canvas has no box, the sheet hands out no table, and the
client asks the preference itself.

### One table

The rims of "Glass optics" take their key and fill lights from the same
three emitters (`sceneOf`). The generated sheet sets `--aur-1` to
`--aur-3` to the emitters on a designed page. The Neuron orb no longer reads
them: since release 2.26.0 it is clear, colourless glass whose environment is
the luminance of `--ground-base` and `--label-1`. The first paint is fitted to the table by the build, and the
client is handed the table as numbers by the same build. The radiance
functions in the client are the leaf's own source: the build writes them
between the file's strict opener and its roles (`GLASS_MIRROR`), and
`--check` fails on a copy that differs.

### What is not modelled, and what is not claimed

- This is a ground with lamps over it, not a sky. There is no atmosphere, no
  moon and no horizon, and the stars are specks placed by a hash.
- The garland is a picture of fir, not a tree. A needle is a tapered stroke
  with half a pixel of soft edge, shaded by distance alone: it has no normal,
  casts no shadow and does not sway. A bulb is a disc with a halo; no glass
  is traced. Snow lies where a hash put it and never falls off.
- The cold light on the fir is a constant, chosen so that its snow is as
  bright as the snow on the panes; it is not derived from the sky's emitters.
- The yard is a row of drawings of firs on a drawn bank, not a landscape:
  one plane, no perspective beyond a nearer fir being taller and brighter,
  no shadows on the snow, and falling flakes do not settle on it.
- The glass does not answer the lights. The rims are the build's images, lit
  by the three emitters alone; a pane near the garland is no warmer for it.
  A control of the top bar does show the bulbs behind it, through its frost.
- The field is drawn at one canvas pixel a CSS pixel and stretched on a
  denser display, so the dither's grain is a CSS pixel there. The eave is
  drawn on the device's grid.
- The first paint is an approximation, held to 3.5 code values as rendered.
- On a document page that scrolls, a line of text set straight on the ground
  passes over the garland as it leaves the top of the window. Shell pages cover
  that band with the bar's chrome once they scroll; the Premium desk, which
  never scrolls, shows no chrome strip under the switch.
- The frame is proved value for value in Chromium, and within one code value
  in Playwright's WebKit and Firefox builds, whose exponentials and powers
  are their own. No real Safari has drawn it.

### Cost

`flows-glass.js` is 35.2 KB (10.6 KB gzip), 25.8 KB of it the leaf's source
(6.4 KB of the file is the yard, which only three pages draw); the glass
sheet is 19.3 KB (11.5 KB gzip). Both reach a page only under the switch. In the worker, measured in Chromium on the machine the suites run
on: the ground's frame at 1440x820 takes about 130 to 160 ms; the garland
takes about 250 ms to hang at 1440 px at one or two device pixels a pixel
and 80 to 190 ms at 390 px; a tick costs 0.5 ms at one canvas pixel a CSS
pixel and 1.3 to 1.8 ms on a dense display, twelve times a second while the
scene is lit, and nothing at all otherwise. On an open page the yard adds
its own build: garland and yard together take about 270 ms at 1440 px and
480 ms at two device pixels a pixel, and a tick 0.7 to 2.2 ms. The main
thread pays one style read, two or three transfers and a message a resize. The band is kept as radiance
(two single-precision buffers of the band) with one patch of at most 107
canvas pixels square for each twinkling bulb.

### Proof

`tests/flows-optics.mjs` (Node, 4,207 checks with the glass) holds the
model. For the ground: the lamp against the cosine cube at fifty distances;
superposition in linear light at nine points, and the distance of the same
terms added after encoding; the table's trip through a list of numbers; the
threshold's range, mean and largest neighbour step; the dither's mean at six
levels; the painter against a per-pixel oracle at four sizes, the largest
above the pixel limit; no pair of neighbours two code values apart over
whole frames at three viewports and every run of 32 pixels within a quarter
of a code value of the field; the contrast the faintest label of the shell
keeps on every pixel of the bare ground (at least 4.5:1, stars included);
and the first paint's fit at 6,000 points. For the eave: the grid at seven
sizes and device scales; the garland as a function of the size alone; the
catenary, the equal spacing of the bulbs along it, the 12 px line of the
bulbs and the 18.5 px line of the needles; the coverage of a needle against
a distance worked out in the test at 4,000 points, and of a mound and a
bulb at their own marks; a needle, its rimed tip, a mound, a bulb's glass
and the open sky beside it against closed forms written in the test, code
for code, at three levels of the bulb; the painter against a per-pixel
model at seven sizes and scales (whole bands and 100,000 scattered pixels);
no seam between the band and the ground; what one bulb adds read at two
levels and found to be one amount (linear light, to 1e-12); 400 ticks of
small repaints against a band drawn afresh; the client's source against the
leaf's; and the worker run in a bare context against two recording
canvases: still, lit, ticking, hidden, off, frozen, resized, refused, with
no eave canvas. For the yard: its table as the garland's with its own band;
the grid at five sizes; firs that stand behind the crest, inside the band
and under its top five pixels; bulbs on the tallest fir of a group and none
within 8 px of the snow; the bank's crest, edge and shade against the
table; the same painter against the same model at four sizes; no seam at
its upper edge, and the sky moving with the place the page gives; and the
worker with a third canvas, planted, twinkling, taken down in a short
window and brought back. Planted, each failing: the same field composited in sRGB,
an inverse-square pool, an ambient term interpolated in encoded values,
stars at twice their light, a frame with no dither, stars ten times as
bright, the hand-written cones this replaces, a first paint fitted to
another table; and for the eave a bulb's light added after encoding, a
twinkle that ignores its phase, needles with one canvas pixel of softness
whatever the device, a fir that takes no light from its bulbs, a bulb
behind the whole fir, snow that ignores the bulbs, a halo twice as wide and
a garland hung with another seed; and for the yard a bank that has lost a
swell, firs in front of their bank, a yard under the sky of the top of the
window and a yard that lights every fir.

`tests/flows-ground-render.mjs` (Chromium; WebKit and Firefox where
installed) reads the real page. At 1440x820, 1024x768 and 390x844 the whole
frame is the leaf's frame: on the machine the suites run on every value is
equal, and the suite allows one code value on at most one value in ten
thousand, because another build of an engine may round a power or an
exponential one unit in the last place apart and move a pixel that sits on
its dither threshold. Along three scan lines through the pools every pixel
is within two code values of the field computed from the table (the
farthest is one), no two neighbours are two code values apart, and every
run of 32 pixels keeps the field's mean within a quarter of a code value
(the worst is 0.15). With the winter scene on, a frozen instant of the
sign-in page is the leaf's ground with the leaf's band over its top and the
leaf's yard over its bottom at 1440 and 390 px, and at two and three device
pixels a pixel both bands are the leaf's on the device's grid, needle for
needle; every bulb of the garland inside the window shows through the fir
and four in five of the lit fir's through its boughs. The yard appears on
the sign-in page, a refused sign-in and the not-found page and on no other;
it is left out when the card would come within 12 px of it and comes back
when the window grows. The Snow switch takes the garland down and puts it up
without building it twice, reduced motion draws it still with every bulb at
full, a hidden tab stops the ticks, a resize draws both canvases again, and
each of the three preferences leaves the flat base with no worker. The
first paint is the sky within 3.5 code values at 3,000 points. Under the
garland with every bulb at full, all text on Home, the bullish board, the
ticker, the sign-in page and the not-found page keeps 4.5:1 at 1440x820 and
390x844, and on the sign-in page and a refused sign-in at 1280x720 and
390x740 as well. Planted
wrong builds, each failing: the same field composited in sRGB (9.4 code
values off on the scan lines), a frame with no dither, a field drawn at
half size and stretched, an inverse-square pool, a garland without the
winter scene, a client that reads no table, a table with one emitter moved,
a twinkle under reduced motion, a hidden tab that keeps ticking, all three
guards removed under reduced transparency, a ground canvas above the page,
an eave above the page, a first paint from another table, a garland hung
20 px lower, behind the top bar's controls, a fir that takes no light from
its bulbs, a bulb's light added in encoded values, a band drawn at one
canvas pixel a CSS pixel on a dense display, a garland left up after the
snow is switched off, and a client that plants the yard without asking
where the card ends.

`tests/flows-design2-render.mjs` waits for the drawn ground on every swept
page before it measures contrast, so every page's text is held to 4.5:1
over the field and its stars.

## Home under the switch: the bento, and the rail at rest

The owner's direction of 2026-12-06: Home takes the placement of his picture, not its look. The glass, the
curves, the ground and the type scale stay as the sections above define them.

### The placement

The picture is 1672 x 941. Its stage runs from x 13 to 1660 and from y 105 to 910, in three rows of 381, 225
and 173 px with 12 to 13 px between them. Each row has column lines of its own:

| Row | Tiles, left to right | Widths in the picture (px) |
|---|---|---|
| A | the tide over three reading tiles; the Neuron over Headlines; the flow network | 580, 376, 667 |
| B | Bullish, Bearish, Leaders | 493, 524, 607 |
| C | Sectors, Metals, Volatility, What changed, Reporting, Nearly in | 494, 220, 217, 235, 227, 199 |

In row A the tide is 301 px over reading tiles of 70 px, and the Neuron is 118 px over Headlines of 252 px.

One CSS grid carries all of it. Its columns are the union of the three rows' lines: nine `fr` tracks taken
from the picture's pixels (493, 75, 132, 216, 4, 48, 158, 226, 199) with a gutter track between each pair,
and its rows are 117.7, 169.7, 69.6, 225 and 173 `fr` with a gutter between each pair. Every gutter is one
length, `--g`, 0.7286% of the stage's width held between 8 and 20 px, so gutters scale with the frame. A tile
is placed by line numbers, never by a named area, because no rectangle of named cells can describe three
rows that do not share their lines. The stage box is set in viewport units (0.78vw to 99.28vw, 11.16vh to
96.7vh), so a 16:9 window of any size puts every tile on the picture's fractions; the top bar keeps its 56 px
and the band between it and the stage takes what is left.

The placement holds at the xl and l fits. The m fit keeps a twelve-column area map in the same order (the
reading tiles under the tide, Headlines under the Neuron); the s fit keeps the pager, with the picture's first
column and the Neuron over Headlines as its first page.

### What a tile carries

A tile shows what the picture's tile shows and no more; what would otherwise be unreachable sits behind the
tile's chevron or its disclosure button, which is drawn when the pointer or focus is in the tile.

- The tide tile: the net figure, the lean chip, the cap-weighted line, three rows (Net calls, Net puts,
  0DTE), and the chart. A Session and Daily switch chooses the chart: Daily is the day's net tide as signed
  bars under the index's close on one date axis, with one line of how often they had the same sign, printed
  as the route gives it with its count and interval. The tile opens on Daily only when the daily ledger
  answers; a ledger that is not written, holds one day, or is not the contract is said in words.
- Three reading tiles, Flow bias, Breadth and Put/Call, replace the chip row. Each is a button that opens the
  reading's disclosure. A reading that is absent is a dash with its reason in the title.
- Headlines: each row has a 44 px thumbnail, the headline on two lines, the source and the names it carries,
  and its age. The thumbnail is the mark of the first screened name in the row; a row that names none gets a
  drawn glyph on a tinted tile, by the tier of its source (newsroom, release wire, notice). A thumbnail is
  never a photograph.
- The Alerts tile and the hero's chip row are not on this page.

### The rail

On every Flows page under the switch the rail is hidden at rest and the page has the whole width. The top
bar's first control is drawn as the brand mark. A press opens the rail as a drawer at any width: focus goes
into it, the page behind is inert, Escape closes it and returns focus to the mark. On a fine pointer from
1025 px, resting on the mark or on the left edge of the window shows the rail without taking the page, and it
leaves when the pointer does. A pin in the rail's head keeps it open: the first-party cookie `fn_rail=pin`
(Path `/flows`, one year) is served as `data-rail="pin"` on the body, so a pinned rail is in the first paint,
and pinned is the layout the pages had before. A phone has no pin.

### Proof

`tests/flows-home-bento-render.mjs` measures every tile's box in a browser at 1672 x 941, 1920 x 1080 and
2560 x 1440 and holds each edge within 1% of the frame of the picture's own pixels, with four planted wrong
builds (two tiles swapped, a wrong column track, the rows of another grid, a tile left on the page). It also
holds the three smaller fits, the reading tiles against the market payload, the thumbnails by kind, the daily
view against its contract, and the rail at rest, opened, closed, shown by the pointer, pinned, served pinned
and on a phone.

### What is not done

Home's design rules sit in the shared design sheet, so every page under the switch downloads them; a
Home-only sheet needs the curve build to read a second design sheet. At 1440 x 820 the network tile is 574 px
wide, under the 640 px the scene and the four-column map need, so it shows the single-layer map. Names and
logos on the other tiles and pages, and the Financials module on a name's page, are the next steps of the
same direction.

## A name's page under the switch: Financials

`assets/js/flows-ticker-fin.js` with `assets/css/flows-ticker-fin.css`, the deferred group `fin`, declared by `tickerPage({ design })` only under the switch. It draws the parts of the companion record the nightly already stores (`dx.parts` of `GET /api/flows/card-x`) and makes no request of its own.

- **One module, nine blocks, no nested cards.** The blocks are divided by hairlines (each block draws a 1 px line to its left and top and the grid clips the outer ones), so the module is one pane of glass and adds no radius: the curve sheet has nothing to mirror.
- **Vocabulary.** A block is a 13 px title with its period and currency at the right in the caption ink. A figure is a caption label over a 20 px numeral with a caption sub-line (a signed change takes the up or down ink and its sign; colour is never the only channel). Tables are the compact row table: caption-ink header, hairline rows, right-aligned tabular numerals, a truncated name with its title.
- **Charts** are SVG on a fixed frame (160 by 56 for a small multiple, 320 by 72 in a block) scaled uniformly with the box, never stretched. Bars share one scale within a chart; the newest bar takes the accent ink and the earlier ones 44 per cent of it; a loss hangs below a zero line in the down mark; a period the feed did not state is a dashed outline. The three margin lines differ by dash as well as by tone.
- **Absent is said, block by block.** A part left out of the record, failed, empty or never read is an em dash with that sentence in its own block. A reason is never repeated where one statement covers it: when every block is absent for the same reason the module is one block across its width that says it once, and figures of the valuation block that share a reason print a bare dash each and the sentence once beneath them. A fund or an index files no company statements, so its page builds no module and the dock's Financials entry is disabled with that reason. A figure is written in dollars only when the statements say USD; otherwise the currency code follows the number, or "currency not stated".
- **Segments that nest.** Where a row's members contain another row's, the parts stand under their segment as a share of it and no share of a whole is drawn: the stored total would count the parts twice.
- **Fit.** The module is a size container: one column under 620 px, two to 980 px, rows of two and three above, and from 1,500 px three rows of 24 columns, which is the whole module in one view of an open module on a 2560 x 1440 screen.
- **Not drawn:** forward estimates (the stored part holds the oldest rows, see the state file's note for the backend), dividends and splits (their amounts carry no stated unit).

## Forced colors

`@media (forced-colors: active)` gives the module, chip and button a
`CanvasText` edge, drops the shadows, paints the glyph and sign shapes in
`CanvasText` (their fills would otherwise be flattened to the canvas), draws a
skeleton bar in `GrayText`, and keeps the focus outline. Anything new that
draws its meaning with a background colour needs the same treatment.

## Backdrop blur

The existing materials keep their backdrop blur, and the reduced-transparency
and high-contrast branch still turns it off. The kit's surfaces are opaque, so
it adds no blur. Whether to extend the reduced branch to `(pointer: coarse)` is
decided by a real-device trace of Market scrolling (an iPhone Safari timeline
and a mid-range Android Chrome trace); if frames drop, add the media query to
that branch, a one-line change.

## Browser floor

The kit uses `color-mix()`, `:is()`, `clip-path`, `inset`, `max()` inside
`calc()` and `@media (forced-colors)`, which every evergreen Chromium, Firefox
and Safari from 2023 on supports. A browser without them loses a chip's border
tint or a hit area's extension and keeps the text, the glyph and the edge.

## The kit test

`tests/flows-kit-render.mjs` (`npm run test:flows-kit`) needs Chromium and no
server. It serves the shipped `base.css` and `flows.css` from disk on a fake
origin and renders every state, a compact and a default density block, signed
figures and every control, then checks at 320, 390, 768 and 1440 px:

- no horizontal overflow, no element outside the viewport;
- every text node at least 4.5:1 over its composited surface, nothing under 11
  px, no text under a translucent ancestor;
- the 44 by 44 px area around every control resolves to the control by
  `elementFromPoint`;
- a visible focus outline of at least 2 px on every control, reached by Tab in
  document order;
- the fourteen named states, each with its name, its own glyph and its tone, a
  loading module that reserves its height, and a provenance footer;
- the colour-vision rule above, and the printed sign beside a rise and a fall;
- forced colors, reduced motion and a coarse pointer, where compact density
  gives way to 44 px rows.

A new component adds its states and its markup to the kit before it ships.
