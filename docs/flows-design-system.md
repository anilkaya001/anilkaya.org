# Flows design system v2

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

`tests/flows-glass-render.mjs` renders the real segmented knob over a hairline
grid and measures where the lines land with and without the lens: at least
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

### Contrast budget

Worked from the tokens; `tests/flows-glass-render.mjs` measures the same
figures from pixels on four pages at three viewports and is the authority. The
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
step of a page response: it adds `data-design="2"` to the body and links two
sheets as the last of the head, `assets/css/flows-d2.css` and then the
generated `assets/css/flows-g2.css` (see "Curves" below). Nothing else in the
HTML moves, no script changes, and with the switch off the response is byte
for byte what it was.

A page is converted only when it is on `DESIGN_PAGES` (the shell's
`data-flows-page`, `login` for the sign-in card, `doc` for About, Glossary and
the not-found page). A page that is not listed keeps the current design whole,
so a reader never meets a half-converted page. Every Flows page is listed
today, Strategy and the Premium desk among them. The two pages `worker.js`
renders itself, the Flows 404 and a refused sign-in, pass through the same
`designShell` with `designOn(env, false)`: they read no session, so `2`
reaches them and `owner` does not.

Every rule in the sheet starts with `.flows-body[data-design="2"]` and reads
tokens only. What it lays down:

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
   `clip-path: shape(...)`. This is the tier Safari and Firefox take. A corner
   whose design radius is a literal under 5.02 px (`pathFloor()` in the leaf)
   is not clipped and keeps its design arc: there the path and the arc that
   hugs it differ by less than 0.1 px (`G2_PATH_GAP`), which no display
   resolves, and each path costs style time (see "Cost").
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

The generated sheet has three parts.

**The mirror.** Every `border-radius` declaration of the Flows sheets (base,
the shell, the page sheets in the order the pages link them, the design sheet
last) is copied into registered, non-inherited custom properties under the
design body: `--g2-r` (the design radius), `--g2-q` (the role index: 0
corner, 1 pill, 2 full circle) and `--g2-t` (whether the path tier clips).
Each mirrored rule keeps its selector and its at-rules and weighs its source
plus one class and one attribute, so the mirror resolves exactly as the
cascade it copies. A pill's cap in the path tier needs its height, which no
coordinate of `shape()` can read: the mirror copies the `height` and
`min-height` a pill's own selector declares into `--g2-h` and `--g2-n`, the
build stops on a pill with neither, and `G2_PILL_HEIGHTS` holds the few set
by another class. A `clip-path` a sheet already declares is mirrored into
`--g2-c` and wins over the generated one, and every `outline-offset` into
`--g2-o` (see the focus ring below).

**One rule per tier.** Each tier is a single rule inside
`@scope (.flows-body[data-design="2"]) to (svg > *)`, so nothing inside an
`svg` is reached. Its selector list is the set of elements a mirrored rule
can round: the class of the rule's subject (484 classes), or the whole
selector at no specificity where the subject carries no class (102, such as
`:where(.pill a)`). An engine finds a class by hash, so the rule is tried
only on an element that carries a listed class: 327 of the 1,602 elements of
Home, 691 of Market's 3,758. The role's numbers come out of the index
through a quadratic the leaf fits (`roleTable`). The list is written once in
each tier and never with the tiers nested inside it: a group rule nested in a
style rule is matched as one `:is()` of all 586 entries on every element,
which was measured at five times the cost.

**In the path tier** every intermediate term is gated by the clip toggle and
the lengths are registered (`--g2-e`, `--g2-x`, `--g2-y`, `--g2-m`,
`--g2-p`), so an element that is not clipped computes nothing and a clipped
one builds its `shape()` from computed lengths, not from nested expressions.

Under the switch every radius must therefore be declared in a Flows sheet
with the `border-radius` shorthand. An inline style would keep its own arc,
and a longhand would be zeroed; `tests/flows-g2.mjs` fails on a longhand and
the render suite on any element whose mirrored radius is not its design
radius. After a change to any `border-radius`, `outline-offset`, pill height
or pseudo-element that reaches outside its host, run
`node scripts/build-flows-glass.mjs`.

### What follows the curve in the path tier, and what does not

- **Fill edge**: the path, exactly. `clip-path` is the outline.
- **Rim, border, inset shadow, backdrop blur**: the engine shapes these with
  `border-radius`, which the path tier sets to the hugging arc on a clipped
  element, the largest arc that contains the path (0.698 of the corner box;
  0.863 for a pill). The clip then trims it, so the rim's outer edge is the
  path and its inner edge is the arc's, within 0.0154 of a corner box:
  0.44 px at the pane, 0.16 px at a 10.4 px control. No design-2 surface is
  rounded more than 25 px for that reason; the floating sidebar takes the
  pane radius under the switch.
- **Focus ring**: an outline outside the box would be cut by the clip, so a
  clipped element draws it inside (`outline-offset: -2px`). Every other
  element keeps the offset its own rule gave it, read back from the mirror
  (`--g2-o`).
- **Outer shadows are lost on a clipped element.** `clip-path` removes
  everything outside the outline, and no layer of the element can escape it.
  In the path tier the segmented knob has no drop shadow and popovers, sheets
  and dialogs have no lift; the rim carries their edge. Redrawing them on a
  pseudo-element that carries the fill is the recorded next step, component
  by component.
- **A clipped container becomes a backdrop root.** A descendant's
  `backdrop-filter` then sees only what the container painted, so a knob in a
  title-row switch loses the tint of the ground behind the track.
- **Not clipped at all**, and so left on the design's own arc: a corner under
  the path floor; an element with a pseudo-element that reaches outside its
  box (the build finds these: hit areas that extend a small control to its
  minimum target, markers); the elements of `G2_OWN_CLIP` (tracks whose
  marker stands proud of them, the ticker's chart pane); an element that
  clips itself (the Neuron's pill animates its own
  `clip-path: inset(... round ...)`, a G1 arc in both tiers); and a square
  corner.
- **Four-corner radii** (a sheet rounded at the top only, the Ask bubbles)
  get an explicit rule each, per corner, in both tiers.

The path tier has been rendered only in Chromium, with `corner-shape` dropped
by an injected rule. Safari and Firefox run the same `shape()` rule, and no
test here runs them: what is claimed for them is the rule they are sent, not
pixels.

### Cost

Bytes, held by `tests/flows-weight.mjs` (`DESIGN-A`) and paid only under the
switch: `flows-d2.css` 57.9 KB (8.8 KB gzip) and the generated
`flows-g2.css` 107.7 KB (12.0 KB gzip); the curves add no script.

Style time, measured on 2026-12-05 in Chromium 153 with the CPU throttled
four times: one full-document style recalculation (an inherited custom
property changed on the root, then a computed style read), the best of twelve
batches of eight. The machine was shared, so read the figures to about 15 ms.

| Page (elements) | Current design | Design sheet | + curves, native | + curves, path |
|---|---|---|---|---|
| Home (1,602) | 93 ms | 114 ms | 137 ms | 291 ms |
| Bullish board (3,283) | 63 ms | 137 ms | 161 ms | 231 ms |
| Market (3,758) | 229 ms | 216 ms | 354 ms | 656 ms |
| Ticker (1,778) | 73 ms | 77 ms | 125 ms | 160 ms |

The native tier adds 22 to 139 ms to a full recalculation at that throttle,
the path tier 83 to 441 ms; a full recalculation is the worst case, and an
interaction recalculates a subtree. What the path tier costs is the
`shape()` string each clipped element parses (150 clipped elements on Home,
233 on Market after the path floor took out 40 to 240 small ones). Two
changes are recorded and not made: the native tier written as plain
declarations per mirrored rule, with no custom property (about 60 KB more
sheet for roughly half the overhead), and a shorter path string.

### Proof

`tests/flows-g2.mjs` (Node): for each registered exponent, and five more, the
tangent and the curvature taken from both sides of every join agree to 1e-9,
the curvature is 0 at the edge joins and has one maximum per corner, the
deviation and hugging bounds hold, the generated sheet is what the build
writes, every `border-radius` and `outline-offset` of the Flows sheets is
mirrored, every mirrored rule that can round an element is reached by the
tier rule's list, no entry of that list is a bare tag, the path floor is the
radius at which the gap is 0.1 px, and the `shape()` string, evaluated with
numbers, is the leaf's outline control point for control point. Planted wrong
constructions each fail: a circular arc (the curvature jumps), a kink (the
tangent breaks), the curvature-matched control point (two maxima), a control
point moved 3% either way, a control point off the edge, another exponent, a
list without the pane's class.

`tests/flows-design2-render.mjs` (Chromium): on every Flows page at 1440x820
and 390x844, in every tab state, each visible element with a radius is read
with the generated sheet on and off. Natively it must compute its role's
`superellipse(K)` on a corner box of 1.3 mirrored radii; with `corner-shape`
dropped it must compute a `shape()` whose control points, evaluated for its
own box, are the leaf's within 0.05 px, on the hugging arc, or, under the
path floor, no path and its design arc. A circle must stay a circle, a square
corner square, and no clipped element may keep a part outside its box. The
focus ring of each sampled control is read in both tiers: a control clipped
to the path must draw it inside, and every other one must keep the offset it
has natively. The silhouette of a pane, a button and a pill is then read off
a device-scale-4 screenshot at each corner and held within 0.5 px of the
superellipse in both tiers (measured: 0.04 to 0.08 px natively, 0.07 to
0.25 px for the path, where Chromium snaps the box to whole pixels and not
the clip). Planted wrong builds: an arc in the scaled corner box, the
squircle exponent, a control point moved 3%, the path missing for the pane, a
pill cap a third of the height, the scale left out, a rounded square corner,
a circle given the corner role, a clipped hit area, a stale mirror, a ring
fallback dropped, a clipped control with its ring outside.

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
