# The overhaul of Flows, December 2026

The owner asked for it on 2026-12-21 (direction 33 in `docs/archive/handoff-2026-12.md`): a competitor to the established options terminals that sets the standard, on every page, in design, modelling, data, the model's part and the phone. This file says what was chosen, why, what is built and where it is kept. It is updated with every release of the overhaul.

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
| Draw your view | Which listed structure comes nearest to the reader's own distribution. | The growth-optimal payoff of the reader's law against the market's, projected onto four listed legs at the stored quotes. The stake is held to a quarter of wealth, and what it loses if the market is right stands beside what it gains. |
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
| The judge | Two decision models say what a headline is: its kind, whom it is about and how much news it is, asked twice near a boundary. The site measures how much of the move came after it. Nobody guesses a cause. | 22 held-out headlines asked as the site asks: 14 names right and 1 wrong, 20 of 20 kinds and 21 of 22 classes right, 23 neurons a headline. |

The daily ceiling of 30,000 neurons stands. No reader's list, question or position reaches a model.

## The headline beside the move

One contract for every page that prints a headline or a move. The leaf is `shared/flows-reaction.js` (pure, reference in numpy, 42 planted wrong builds); the server draws the sentence, a page only prints it. No sentence says why.

**What is measured.** The stored prices `live:strips:series`: one read a quarter of an hour, 126 names and the market fund on one clock. A name's own path is its log move since the previous close less beta times the fund's (`relations.bm / 100`, or 1), less its group's part once one is handed in (`basis` says `market` or `group`). It is split at the time of the story's first telling. A price moved when it went beyond one usual move of its own over the time it had: `own usual day x sqrt(minutes / 390)` between the two stored prices the move is measured from, and a whole usual day where it is measured from the last close (`usualMove`, the one rule of the sentence, the state, the lists and the picture). It replaced a floor of two five-minute moves, under which a price that only wandered was given a share of a move in more than half of all hours; by arithmetic a walk with the usual day's own spread still passes one usual move about one time in three, so a line is a size and not a test. On the stored prices of 21 December 2026 108 of 2,530 pairs of a name and a time did, 4 per cent, so most headlines of such a day read "within its usual move". The move a share is taken of is the day's own where the price had moved before the headline, else what came since. The one step of the reads that holds the headline is given to neither side.

| `state` | When | `said` |
|---|---|---|
| `within` | the move since the headline is inside its usual one | +0.7% since, within its usual move. |
| `after` | both sides moved, the same way | 70% of the move came after it. |
| `most` | more than half after it, wherever the step around it is put | Most of the move came after it. |
| `with` | half or more in the step around it | 82% of the move came around it. |
| `still` | nothing before, a move after | Beyond the market it had not moved. |
| `late` | both sides moved, less than half of it after | Most of the move came before it. |
| `turn` | two moves, opposite ways | Up 2.3% before it, down 1.4% after. |
| `gap` | told between two sessions, the day and its first price beyond a usual day | +3.1% on its own by 17:41 TRT. |
| `gap`, later | told between two sessions, the first price inside a usual day and the day beyond it: the time is the last price's | +3.3% on its own by 22:41 TRT. |
| `gap`, taken back | told between two sessions, and the day has crossed the last close since | +0.9% on its own by 17:41 TRT, −0.7% by 23:16 TRT. |

**Where a page finds it.** No page makes a request for it. `GET /api/flows/card?t=` carries `judge` for a name, `GET /api/flows/news` carries `judge` for the day, `GET /api/flows/headlines` and `?t=` are the same as routes of their own (`?t=` with thirty days in `heads`).

```
card.judge  { status, session, asOf, moved: story | null, none: { since, upto, said } | null, count, heads: [story], path }   newest first, at most six, the one that stands beside the move always among them
news.judge  { status, session, asOf, prices, count, stories: [story], paths }                                   by class and age, at most 24
path        { from, close, span, m: [minutes after from], bp: [own move in basis points or null], usual, whole: basis points | null }
paths       { from, span, m, of: { ticker: bp } }                                                                     the names of the stories sent
story       { id, h, s, at, from, kind, word, class, n, names, unread?, wait?, of?, line }
line        { state, said, share, before, after, near, day, by, asOf, step, basis } | null
```

- `status` is `ok`, `stale` (the judge has not answered for an hour) or `pending`. Anything but `ok`: draw nothing of it. `session` other than the session the page shows: draw nothing of it.
- Every time is ISO in UTC and printed in TRT; a move is a fraction and a simple return (0.0230 is +2.3%); `share` is a fraction of the own move and null in every state but `after` and `with`. A null is never a zero.
- `h` is the newest telling, `s` its source, `at` its time, `from` the first telling's time (the line is measured from it, so print that time beside the line), `n` the number of tellings.
- `word` is the kind in a reader's word, null for the thirteenth kind or when two answers differ; `class` is `major`, `real`, `minor` or null. `names` holds only names two answers agree on. `of` says whose line it is on a list.
- `moved` is the headline that stands beside the name's move: of the real and the major ones, that with the largest own move in the first quarter of an hour after it (`near`), if what came since and the day went the same way as that step. Of two alike the heavier stands, then the newer. A headline the price first ran against stands beside nothing; where that leaves none, the name has none. Market's list picks by the same rule.
- On Home (`news.judge`) a story whose line went beyond its usual move weighs 1.1 times its class and age (`VIEW.MEASURED`); one within it, one still waiting and one without a line weigh what they are, and no other list is ordered so. On a list a story that names several shows the line of a name that went beyond its usual move before one that stayed within it.
- `none.said` is a whole sentence with both ends of its hours (`since`, `upto`), because after the bell "since the last close" is another close: "No headline from Dec 18’s close to 23:16 TRT names it." It stands only when every headline between them was read and none of them holds a word the name could be meant by, whatever the model answered. Print it beside a move past the name's implied day.
- `path` is the name's own part of the session, the market's taken out, one figure a stored read; `close` is the day whose close it is measured from and `span` the session's length in minutes, 210 on a half day. `usual` is the name's own usual day and `whole` its whole move at the newest price, so `(1 + whole) / (1 + the last bp) - 1` is the market's part. The picture draws the one rule itself: a cone of one usual move that starts at the price the headline is measured from, and before the bell a band of one usual day. A line that ends inside it is the one the sentence calls within its usual move, held equal on 400 invented days. `count` is the whole number of stories, of the day in `news.judge` and of the name in `card.judge`. A row with `unread: true` came after the judge's last firing: show it plain, with no kind and no class. `path.m` is minutes since `path.from`, to a hundredth, so `from + round(m x 60)` seconds is the second a price was stored in. `wait: true` says the prices that would measure a headline have not come yet: none since it, or fewer than two of its day. A null `line` without it means the stored prices do not measure it: the name is outside the live roster or has no usual day, the day's first price came late or after the headline, or its move stands on both sides of it with half of it inside one step.
- A reader for whom `FLOWS_JUDGE` is closed gets a body with no `judge` key at all, and a page with no `<i data-defer="story">`.

**How a page draws it.** Every picture cuts the path at the last price stored before the headline, because `before` ends and `after` begins there; a headline told between two sessions starts from the last close. The kit does the refusing: `L.judged(block, session)` gives the block back or null (status, session, and an hour of age while the market trades), `L.measured(story)` the line or null (forty-five minutes after its last price). For the block that stands beside a move, load the group and ask for it:

```
if (card.judge && document.querySelector('i[data-defer="story"]')) UI.defer("story").then(() => FlowsUI.story.styled).then(() => {
  const el = FlowsUI.story.beside(card.judge, { session, past, report });      session of the figure beside it; past: the move is over one implied day; report: it reported this session
  if (el) host.append(el);
});
```

It answers an element (kind, time, headline, small picture, sentence), a sentence that no headline names it, or null. A real or major headline that nothing measured is given without a picture or a sentence. `href` is the name's page with `#m-news`; the element adds `=` and the story's id, and that page opens the sheet at that headline, also for a name the nightly holds no card for. Moves' drill does exactly this.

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
| Volatility curves inside their quotes, early exercise priced | `claude/ov-curve` | Release 2.79.0, after a check by a second program, a review and its repair. `docs/surface.md` holds the model and the measurements. |
| Probability field, Screener, Field | `claude/ov-odds`, `claude/ov-screen`, `claude/ov-field` | Release 2.78.0, each after a review, its repair and a second check by a fresh pair of eyes. |
| Hedging map: what dealers would have to trade | `claude/ov-press2` | Built and reviewed. It opens for the owner first. |
| Draw your view | `claude/ov-view` | Release 2.80.0. A view kept and scored at expiry is noted under what comes next. |
| Book: the reader's own positions | `claude/ov-book`, `claude/ov-book2` | Release 2.81.0, after a review, its repair and a check by a second reader with a simulation of their own. |
| Days like this one, why it moved, moved on its own | `claude/ov-days` | Release 2.82.0, after a review, its repair and a check by a fresh pair of eyes. |
| The one bar | `claude/ov-neuron`, `claude/ov-follow` | Release 2.85.0, after two reviews, their repairs and a check by a fresh pair of eyes. |
| The judge of headlines | `claude/ov-judge2` | Release 2.86.0, for the owner first, after a review and its repairs. For every member once its first live days are read. |
| The bar's second line: the site's own next sentence | `claude/ov-follow` | Release 2.85.0. No model chooses it: measured on 69 questions, the best one was not eight points better than the site's own order. |
| Standing questions | `claude/ov-stand` | Built. They join once the Screener and the bar are final. |
| The argued market reading behind the brief | `claude/ov-market-read` | Release 2.84.0, after a review of twenty-seven findings, all repaired. |
| Workspace: panes a reader arranges | `claude/ov-workspace` | Its layout engine is built and proved. The page is being built. |
| Play a name: any name's day in six pictures | not on the remote until its history is clean | Being built. |
| The site outside Flows | `claude/ov-site`, joined from eight branches | Release 2.83.0, after three readers who had not built it, and the repair of what they found. |
| The Lab, second edition | `claude/lab-press`, one branch a course (`claude/lab-ols` and so on), `claude/site-hands-a`, `-b` | Below. |

Order of release: 2.75.0 was the reading, the live note and plain names, 2.76.0 the market brief, 2.77.0 the design for every member, 2.78.0 the odds, the Screener and the Field, 2.79.0 the curves, 2.80.0 Draw your view, 2.81.0 the Book, 2.82.0 Days like this one, 2.83.0 the site outside Flows, 2.84.0 the market reading, 2.85.0 the one bar, 2.86.0 the judge for the owner. The Lab's courses follow in slices, then the other instruments one release at a time, and the Workspace.

## The Lab, second edition

The owner asked on 22 December that the courses themselves be developed to the frontier. Every one of the twelve courses is written again, module by module, and gains new modules that reach today's research; four new courses join them: experiments and quasi-experiments, causal machine learning, Bayesian econometrics, and what option prices imply.

- **One text file a module** (`courses/<course>/NN-<module>.md`), read by a press that sets the formulas once with a TeX engine, runs every block of code in the lab's own Python and writes the payloads. A number in a sentence is held by a check in the code beside it.
- **One author a course, one referee who did not write it.** The referee works every exercise, runs every line, reads every cited paper or its abstract, and repairs what is wrong.
- **A picture to take hold of** for every new module, in the film engine, on the lesson's own numbers.
- The course on option prices uses invented chains only.
- Order of release: the old modules first, since progress is kept by stage; then the new modules, appended; then the new courses with their films.

## What comes next

| Part | What it is |
|---|---|
| A sector's month, by price | Asked how technology did this month, the bar can rank the eleven sector funds by today's move alone, because the night keeps no closes of theirs. A nightly read of the funds' daily closes, eleven calls and one row, would answer any span. Not built. |
| A kept view, scored | Draw your view keeps nothing yet. A view kept and scored at expiry by ln(p(S)/q(S)), the reader's density over the market's where the price ended, is exactly the growth the ideal payoff would have made. Kept over time it is a reader's own record in the page's own unit. |
