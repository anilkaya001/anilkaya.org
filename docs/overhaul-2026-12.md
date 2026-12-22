# The overhaul of Flows, December 2026

The owner asked for it on 2026-12-21 (direction 33 in `docs/handoff.md`): a competitor to the established options terminals that sets the standard, on every page, in design, modelling, data, the model's part and the phone. This file says what was chosen, why, what is built and where it is kept. It is updated with every release of the overhaul.

## The one design

Three directions were built as working pages on the production store's own figures and compared at five sizes. The first won and is the design of every page.

| Direction | What it was | Verdict |
|---|---|---|
| A, the optical bench | A dark room with one lamp. Glass panes answer the lamp at their nearest corner. Data is the only thing that gives off light, and how much is a measured quantity. | Chosen. It is the only one in which the picture, the glass and the figures are one idea. |
| B, the desk | A dense terminal with a quiet frame. | Not chosen. Its scales with a year behind each figure, its one-line tooltips and its table are in A. |
| C, weather | The day as fronts and pressure over a map. | Not chosen for pages. Its idea of pressure over price and time became an instrument. |

The rules every page follows:

1. One first thing on a screen, then a second, then a rhythm.
2. Brightness is data. A line's light comes from a share, a size or a distance from normal, never from taste.
3. Colour is data. Green and red are for a signed measure, with the sign in print. Ice is what options imply, white is price, amber short gamma and report days, violet max pain, gold the gamma flip.
4. A figure sits in its context: its own year, its peers or its interval.
5. A chart runs to the pane's edges and carries its labels inside.
6. Words are few. A title is a noun and the sentence under it is the answer.
7. Nothing is empty, and an absent value says why where it would stand.
8. Text does not grow on a large screen. Charts, rows and columns do.

Kept from the owner's earlier directions: Home's bento to within one per cent, physically based glass and curvature-continuous corners, falling snow in Flows only, no rail at rest, the name page's candles, strike rail, surface, reading and cards, and a Neuron of clear glass. Removed as additions nobody asked for: the garland, the firs, the snow caps and the sill.

The guide is `docs/flows-light.md`; the parts are in `assets/js/flows-lux.js` and `assets/css/flows-lux.css`, and `node scripts/build-flows-lux.mjs` writes the glass rims.

## The instruments

Each reads only what the site already stores, makes no new read of the feed while a reader waits, and states its own uncertainty.

| Instrument | What it answers | Method |
|---|---|---|
| Probability field | How likely the options hold every price on every future date, as light that continues the candles. | The arbitrage-free surface's own densities, joined between expiries. |
| Pressure field | Where dealers' hedging would damp a move or feed it, over price and the sessions ahead. | Black-Scholes gamma of the whole chain at 41 prices and nine closes, on the feed's sign convention, with the range of answers under other conventions. |
| Why it moved | How much of a move was the market, the group and the name itself. | A two-step regression with leave-one-out groups. The three parts add to the move exactly. |
| Days like this one | What followed the sessions that most resembled today. | The nearest twenty sessions by Mahalanobis distance with a shrunk covariance, against every session of the year as the base rate. A difference is claimed only when a block permutation test puts it past the 5% line. |
| Draw your view | Which listed structure comes nearest to the reader's own distribution. | The growth-optimal payoff of the reader's law against the market's, projected onto four listed legs at real quotes. |
| Screener | Which names meet a rule, typed as a sentence or dragged on histograms. | A crossfilter over 33 stored measures, with a grammar that prints the rule it understood. |
| Field | Where the day happened, on a map where names that move together live together. | A stable layout of the residual correlations. |
| Book | What the reader's own positions can do to them, as one probability field of profit and loss. | Filtered historical simulation, joint across the names, every leg revalued on every path. Positions stay on the device unless the reader chooses a sealed copy. |
| One bar | Names, functions and questions in one place, a question answered with live instruments. | A planner chooses instruments; the site draws them and prints every figure. |
| Standing questions | A question kept, answered every night, with only the new names said. | The Screener's grammar run on the server over stored columns. |
| The day in a minute | The session told in seven pictures. | Stored figures only. |

## The model's part

| Part | What changed | Measured |
|---|---|---|
| A name's reading | The site states facts with their comparison (its own year, its peers, the previous session) and the model writes only prose around slots. A second model reads each sentence against its facts, and a sentence it cannot support is removed. | Twelve names of the production store: every sentence that was kept stated only figures the site printed. |
| The live note | The site finds at most three things worth saying in the last minutes, weighed by the flow behind them. The model words them. | One production session: 26 of 28 model notes kept, about 23 neurons each. |
| The judge | A decision model says what a headline is about, how much it matters and what may explain a move, as probabilities. | In progress. |

The daily ceiling of 30,000 neurons stands. No reader's list, question or position reaches a model.

## Decisions taken on the owner's behalf

| Decision | Reason |
|---|---|
| The new design goes to every member at once, in one release, and not page by page. | A half-changed site looks worse than either half, and the design is one language. |
| The conviction score is called Agreement for readers. | It counts how many measures point one way. It has never been shown to order outcomes. |
| A company's short name is used in lists, its full name in titles; both come without legal forms or share classes. | A row has room for one name, and the legal form tells a reader nothing. |
| A headline is cut of web addresses and relay codes and shows its outlet. | The feed relays headlines with the marks of the service they passed through. |
| Each instrument is its own file and its own stylesheet, loaded when it is near the screen. | A page's first paint must not carry what a reader may never open. |
| In Safari the page draws the falling snow itself. | Safari's engine crashed on 12 of 216 page visits while a background worker drew it, and on none of 144 since. |
| A column of a table may state the least width it can live with. | A phone of 360 px lost the end of a last column. The table now takes what is missing from the columns that can give. |
| Every flagship was reviewed by a second agent told to break it, then repaired, before it was dressed in the final design. | A model that is wrong and beautiful is worse than none. |

## The site outside Flows

The front page, Articles and the Econometrics Lab take the same language, data as light, and one verb: play. One traveller goes through all of it, a single observation of white light.

| Page | What it becomes |
|---|---|
| Front page | A live regression. The reader is one more observation: the plane is refitted to them as they move, and the page says by how much they moved it. The market strip becomes one line of 24 hours. "Play the site" tells it in six pictures. |
| The Lab's home | A sky of the 84 skills in twelve constellations. A star is as bright as it has been mastered, and the next step breathes. |
| Every course | Opens with its idea in a minute: five or six pictures drawn from simulated data, every printed figure computed from what is on the screen, and in half of them the reader takes hold of the thing itself. |
| A lesson | Set like a book, with the figure of its module beside it to be touched, or the editor and its output. |
| Placement, review, challenge | One question a screen, with the film's bars at the top. |
| Articles, template, not found | A page for one long argument at night. |

## State

| Part | Branch | State |
|---|---|---|
| Reading, live note, plain names | `claude/flows-plain-neuron` | Release 2.75.0. |
| Market brief | `claude/flows-day-brief` | Release 2.76.0. The argued market reading goes behind it. |
| Design, every page, the day in a minute, instant page changes | `claude/ov-lux`, joined from `claude/ov-p-home`, `-name`, `-market`, `-macro`, `-tools`, `-tools2`, `-shell` and `claude/ov-min` | Release 2.77.0. |
| One compiled sheet a page | `claude/flows-sheets` | Release 2.77.1. `scripts/build-flows-sheets.mjs` writes the sheets; `FLOWS_SHEETS` is the way back. |
| Volatility curves inside their quotes | `claude/ov-curve` | Built, chosen by held-out quotes against the present fit; under its last check. |
| Probability field, Screener, Field | `claude/ov-odds`, `claude/ov-screen`, `claude/ov-field` | Release 2.78.0, each after a review, its repair and a second check by a fresh pair of eyes. |
| Pressure field | `claude/ov-press2` | Built and reviewed. It opens for the owner first. |
| Why it moved, days like this one | `claude/ov-days` | Reviewed; being repaired and joined to the design. |
| Draw your view, one bar, Book, judge of headlines | `claude/ov-view`, `claude/ov-neuron`, `claude/ov-book`, `claude/ov-judge` | Reviewed; being repaired and joined to the design. |
| Standing questions | `claude/ov-stand` | Built. They join once the Screener and the bar are final. |
| The argued market reading behind the brief | `claude/ov-market-read` | Being built. |
| Workspace: panes a reader arranges | `claude/ov-work` | Its layout engine is built and proved. Panes and page follow the bar. |
| The site outside Flows | `claude/site-shell`, `-films-a`, `-films-b`, `-films-c`, `-home`, `-lab`, `-course`, `-quiz` | Being built since 22 December. |

Order of release: 2.75.0 was the reading, the live note and plain names, 2.76.0 the market brief, 2.77.0 the design for every member, 2.78.0 the odds, the Screener and the Field. The rest follow in groups: the hedging map with days like this one, the bar, the reader's own view and Book, then the workspace.
