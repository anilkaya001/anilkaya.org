# The volatility surface: every curve inside its quotes

Everything Flows says about options stands on one curve an expiry: the smile, the surface, the probability field, the chance of profit of every structure, the desk's win rate, local volatility, the touch model, Draw your view and the Book. This page says what that curve is, how it was chosen, what is stored, which lines decide and why, and what is not proven.

## What was wrong

`calibrateSurface` gives an expiry one correlation and one curvature. That shape cannot follow 60 to 110 tight quotes between minus 40% and plus 8% of the spot. `refineChain` then moves an expiry toward its own SVI fit only as far as the calendar check allows, and that check ran against the neighbour's extrapolated wing, where the neighbour has no quote. The tighter the quotes, the worse it did: where they are under two points wide, one expiry in ten had fewer than four quotes in ten inside, and the index funds were the worst of all.

The machinery was right and the family was too stiff. So the parametric slice stays, as the start, the fallback and the shape that is moved between contracts, and an expiry with enough quotes gets a curve of its own on top of it.

## The model

For one expiry, the smoothest smile without arbitrage that passes inside the bids and asks.

- **Unknown.** Total variance over the expiry's at-the-money variance, `w/w0`, at knots standing at `2 sinh(0.14 j)` standard deviations: about 0.28 of a deviation apart near the money and wider outside, from half a deviation past the quotes (four at least) on each side. Between knots it is a natural cubic spline, so value, slope and curvature are continuous; beyond them it is a straight line. This is the stored form itself, so nothing is lost by compressing the answer afterwards.
- **Quotes.** Each two-sided quote pulls the curve to its middle with a weight of one over its half-width squared, and a curve outside a bid or an ask pays a price per half-width. One bad quote is paid for and does not bend the rest. A strike near the money quoted on both sides counts once, with the mean of its call's and its put's volatilities, as it always did here.
- **Smooth.** Two second differences are kept small: of the ratio to the parametric slice, and of the density factor `g` less the slice's own. The second is what stops a curve that fits from having a density that ripples. Where nothing is quoted the ratio stops drifting, so a wing is the slice's wing, scaled.
- **No arbitrage.** `g` stays positive at three points a knot and out to three times the ladder (a negative `g` is a negative density); the wings go outward, inside Lee's bound of 2; and total variance at equal moneyness never falls from one expiry to the next.
- **Solver.** Everything but `g` is linear, and `g` is made linear about the last answer, so an expiry is a short sequence of convex quadratic programmes in 23 to 32 unknowns with a banded Hessian (`shared/flows-quant-qp.js`, a primal-dual interior-point method; tolerance 1e-7, a stated reason when it does not settle). Every row is elastic: a programme always has an answer, and two rows that contradict each other are settled by price. The density is priced ten times above the calendar, so a neighbour that asks too much is crossed, and the expiry is then judged on that, instead of the density being bent.

**Between expiries.** Curves are first fitted alone. Where two cross, a boundary is drawn between them at each strike by pooling adjacent violators, and the expiry that is quoted there outweighs one that is not by a thousand to one, falling further with the distance from its quotes. An expiry that keeps its parametric slice may bend that slice's unquoted wing alone, so an extrapolation never refuses a quote. If a pair still crosses, the margin is raised to sixteen times and then the curve that gained least gives way. At the end each curve that still misses a quote, and each slice that still crosses, is drawn once more between its neighbours as they then stand, and the answer is kept when it holds more quotes or clears the crossing. Before that last look a raised margin was never taken back: four of the 891 expiries below stood outside some of their asks with room to spare on both sides.

## The choice

Chosen by prediction, not by fit. The quotes are 119 names of every size read before the close of one session, 891 expiries. Every fifth quote is left out in turn, the rest are fitted, and the left-out quotes are scored. The constants were set on 60 of the names; the table is the other 59.

Columns: share of left-out quotes inside their own bid and ask, the two outermost on each side apart (10th percentile, median); error on them in volatility points (median, 90th percentile); the same error at those four ends; share inside of the quotes fitted; roughness of the density against a normal law's (1 is a normal law); expiries whose density has more than one peak; move of the curve when each quote is redrawn inside its own spread; expiries with a negative density; pairs that cross within six standard deviations, and where both are quoted; share of strikes whose chance lies in the market's own bracket; CPU an expiry.

Expiries with 20 or more two-sided quotes (138, 110 pairs):

| Method | Left out, inside | Left out, error | Error at the ends | Fitted, inside | Roughness | Peaks | Redraw | Negative | Crossing | Bracket | ms |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Parametric slice (before) | 0.53, 0.95 | 0.610, 1.274 | 1.32, 3.82 | 0.49, 0.97 | 1.5 | 0% | 0.276 | 0 | 0, 0 | 99.8% | 9 |
| SVI for each expiry | 0.74, 1.00 | 0.473, 0.998 | 1.00, 2.65 | 0.66, 1.00 | 1.5 | 1% | 0.154 | 1 | 39, 0 | 99.9% | 1.4 |
| One-step local volatility | 0.90, 1.00 | 0.422, 1.000 | 0.90, 2.68 | 0.96, 1.00 | 2,952 | 96% | 0.300 | 61 | 31, 0 | 99.9% | 2.9 |
| Smooth tilt of the density | 0.94, 1.00 | 0.382, 0.875 | 0.82, 2.08 | 1.00, 1.00 | 7.2 | 1% | 0.146 | 3 | 9, 0 | 100% | 4.0 |
| Variance spline, alone | 0.96, 1.00 | 0.378, 0.872 | 0.71, 1.58 | 1.00, 1.00 | 2.7 | 0% | 0.142 | 0 | 23, 0 | 100% | 0.7 |
| **As stored** | 0.94, 1.00 | 0.412, 0.856 | 0.82, 1.73 | 1.00, 1.00 | 1.8 | 0% | 0.193 | 0 | 0, 0 | 100% | 2.2 |

Expiries whose quotes are under two volatility points wide at the median, eight of them or more (103, 89 pairs):

| Method | Left out, inside | Left out, error | Error at the ends | Fitted, inside | Roughness | Peaks | Redraw | Negative | Crossing | Bracket | ms |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Parametric slice (before) | 0.36, 0.82 | 0.462, 0.995 | 1.06, 4.15 | 0.36, 0.88 | 1.6 | 0% | 0.187 | 0 | 0, 0 | 99.7% | 9 |
| SVI for each expiry | 0.50, 0.97 | 0.310, 0.632 | 0.77, 2.54 | 0.52, 1.00 | 1.5 | 1% | 0.102 | 0 | 36, 0 | 99.8% | 1.4 |
| One-step local volatility | 0.87, 0.97 | 0.283, 0.491 | 0.65, 1.41 | 0.94, 1.00 | 1,654 | 96% | 0.210 | 44 | 16, 0 | 99.6% | 2.9 |
| Smooth tilt of the density | 0.91, 1.00 | 0.231, 0.411 | 0.65, 1.61 | 1.00, 1.00 | 6.8 | 2% | 0.106 | 3 | 12, 0 | 99.9% | 4.0 |
| Variance spline, alone | 0.91, 1.00 | 0.222, 0.414 | 0.53, 1.07 | 1.00, 1.00 | 2.8 | 0% | 0.098 | 0 | 25, 0 | 100% | 0.7 |
| **As stored** | 0.85, 1.00 | 0.255, 0.461 | 0.57, 1.28 | 1.00, 1.00 | 2.1 | 0% | 0.117 | 0 | 0, 0 | 100% | 2.2 |

The bold row is what a card carries: the curve where it is taken, the slice where it is not, after rounding and with the calendar held against both neighbours; its time holds the five folds and the fits between neighbours. The rows above it are each method alone, with no neighbour and no folds.

- **The tilt of the density** was the first proposal: masses on a fine grid, the smoothest tilt of the slice's density. It predicts as well. It is rougher, costs six times as much, and its answer still has to be compressed into the stored form, where three densities went slightly negative.
- **One-step local volatility**, the method of Andreasen and Huge as Le Floc'h (2020) describes it, has no arbitrage on its own grid and fits. Its density is a staircase, so a chance read between two strikes is not one, and it moves twice as much when a quote is redrawn. Their own paper was not available here and is not cited as read.
- **SVI for each expiry** is smooth and cheap. On tight quotes it leaves a tenth of expiries with half their quotes outside, and it predicts worse at the ends.
- **The variance spline** ties the tilt on the left-out quotes, is best at the ends and is solved in the form it is stored in. Alone it went negative once in 313 expiries; that one keeps its slice.

## What is stored

`method: "curve"`, `base` (the slice's own method), the slice's `params` as before, and `knots: [j0, d0, d1, ...]`: the first knot's index and, for each knot, a whole number of 2e-4 against the slice's variance there. A median curve is 100 bytes and the longest 135. `sliceAt` gives the value, the slope and the curvature in one call, and every reader goes through it. A code that cannot be read falls back to the slice.

Beside each expiry, `bands` holds at most 32 of its quotes as the volatility of the bid and of the ask, for the page to draw (about 280 bytes). The curves of a card add at most 1,215 bytes and the drawn quotes at most 3,335 more; the largest real card grows from 120,782 to 124,927 of the door's 131,072. A card that would not fit gives up the drawn quotes first.

## Which expiry takes a curve

An expiry keeps its parametric slice unless all of this holds on its own quotes and on the stored form after rounding:

1. six two-sided quotes at least;
2. strictly more of them inside than the slice has;
3. an error on left-out quotes no larger than the slice's error on quotes it was fitted to, which is stricter than comparing the two on left-out quotes;
4. a density that is nowhere negative, at 2,001 points out to one and a half times the ladder;
5. no crossing with either neighbour, at 801 points out to one and a half times the longer ladder, which is six standard deviations at least.

On the 891 expiries: 237 take a curve, 47 keep their slice with a wing bent, 347 already have every quote inside, 217 have fewer than six two-sided quotes, 42 are refused on left-out quotes and one on the calendar. Of 14,623 two-sided quotes 14,490 lie inside, where the slices hold 12,658, and no expiry holds fewer than its slice does. No stored curve and no slice beside one has a negative density within eight standard deviations. No pair that holds a curve or a bent wing crosses within six. Read back from the stored JSON, four of 761 pairs cross there with slices alone and one with curves on: two slices that touch, by 2e-9 of total variance, exactly as they do today.

**Why six quotes.** The line was eight. An expiry under it kept its slice as a wall, unquoted wing and all, and pushed a neighbour's curve off quotes it could have held; 95 of the 312 expiries under eight have six or seven. The line was moved on a test of its own: each quote left out in turn, the slice rebuilt without it, and the curve drawn on that. On the 94 expiries of six or seven quotes that could be tested the curve predicts better on 72%, and the error on a left-out quote falls from 1.61 to 1.27 points at the median and from 4.4 to 4.0 at the 90th percentile; on the half of the names that set no constant, from 1.44 to 1.08 and from 3.7 to 2.5. With four or five quotes the median gains nothing, so those keep the slice. A call of the Oracle and a fact of the top grade ask for more than a drawing does: eight two-sided quotes with four in five inside, or an SVI of the expiry's own.

**The slices beside the curves.** An expiry that takes no curve is stored exactly as it is with curves off, unless one of its unquoted wings does harm. Of the 47 bent wings 33 would cross a neighbour's curve; 9 cross another slice, seven of those in a report week, whose two-peaked slice has flat wings; and 6, one of the 9 among them, have no density: `refineChain` checks an own fit over its quotes and half a unit of log-moneyness past them, and six slices at six months are sound there and turn negative further out. Such a wing is drawn like a curve that is pulled to its own slice instead of to the quotes. The slice keeps every quote it held. At a quote it moves by less than a hundredth of a point at the median, and at the end that bends by up to four points in a report week, always inside the bid and the ask. The expiry is still read as what it was.

## The gate's line

`SMILE_GATE` called a fit loose when it missed its quotes by three volatility points. Three points is a fifth of an index fund's level and a twentieth of a biotech's. For a curve the line is the smaller of three points and 8% of the at-the-money level; the two meet at 37.5%. A curve inside four of its quotes in five is still never loose, however wide they are. A slice keeps the three points and is judged as it always was, at every level: the cards already stored, a night with curves off and every live chain hold slices, and the new line would have withheld four and five of the ten smiles of the two index funds from the day of the deploy until the next night.

8% comes from the same quotes. Over 820 expiries, those with four quotes in five inside miss by 1.1% of their level at the median and 4.0% at the 97th percentile; those with under half inside miss by 3.8% at the median and 17% at the 97th. Twice the first group's 97th percentile withholds 17 of the 820, nine of them with under half inside and none with four in five; five of the 17 passed before.

A curve has no kink test, because its bends are its quotes', and needs six quotes.

## The night

`FLOWS_CURVE` is `on` in the nightly's workflow; a repository variable can say otherwise, and any other word keeps the parametric slices. The solver is handed to the engine by the pipeline and is in no import graph of the Worker or of a page. A chain is solved once a night however often it is fitted. On the 119 names the engine takes 14 to 19% more CPU over seven runs. An expiry by itself takes 4.5 ms at the 90th percentile and 25 at most, the five folds included. Held against its neighbours a chain takes about three times the sum of its expiries: 11 ms a name at the median, 102 at the 90th percentile and 254 at most. A night does more for a card than this, the simulated law of each name above all: in the dry run the card stage takes 58.0 s of CPU with curves and 56.8 without. It prices the same 488 structures, 313 of them with the top grade where 300 had it. With curves off its 575 payloads are byte for byte the release's. A real night's stage has not been timed; at the rate of the 119 names its 900 would take about half a minute more. The run record's `meta.curves` and one log line say how many expiries took a curve and how much of twenty quotes or more lies inside; a chain whose solver fails keeps its slices and is counted.

The twelve carded funds are read before the close with the names, first in the list, and priced on that read.

## What a reader sees

Each quote is drawn from its bid to its ask, 1.5 px wide, with the curve through them and the share inside in words: on the strike rail, on the phone's smile, on the surface tab's smile, and under the Volatility map for the expiry being read, on the map's own strike axis. The share is rounded down and stands where nothing else is drawn. An expiry whose curve is withheld shows its quotes and claims no share.

## What it was held to

- `tests/gen-curve-fixtures.py` (numpy, scipy, mpmath; versions and its own hash in the fixture) writes five worlds with known laws, sampled into quotes with a spread and a tick: a mixture of lognormals, a report with two peaks, stochastic volatility with and without jumps from its characteristic function, and an index with an expiry almost every day. In the first four every quote of all 21 expiries ends inside. On the index-like world, eight expiries of 54 to 101 quotes, the slice held 3% to 57% of them. There the chance of finishing above a strike is out by at most 0.09 to 0.38 points an expiry, where the slice was out by 0.67 to 3.9, and an option on a 600-dollar index is mispriced by at most 0.3 to 1.4 cents, where it was 4 to 57. The index with an expiry almost every day, one to ten days out and each quote struck about two cents off, is the case the old surface did worst: its slices hold 28 of 385 quotes and the curves 384, a chance is out by at most 0.2 to 0.8 points an expiry where it was 2.3 to 4.8, and an option by 0.04 to 0.15 basis points of the forward where it was 1.2 to 5.6.
- A second program, with a parser, a pricer, a spline and a bracket of its own in numpy and scipy, read the stored JSON that the nightly's own path writes for the 119 names. Of the 264 expiries with 20 quotes or more, the median holds all of them (96% with slices) and 99.6% hold nine in ten (64.4%). With every fifth quote left out of the whole path, slice and curve alike, the error on it is 0.52 points at the median and 1.08 at the 90th percentile, against 0.83 and 2.13; these are larger than the table's because they count every left-out quote, the outermost included, on all 119 names. The chance of finishing above a strike lies in the market's own bracket at 99.99% of 11,361 strikes, and at 95% of them or more on every expiry.
- On the 119 real names the surface carries local volatility everywhere: not one of 37,575 points is missing, where 45 were with the slices, because no two expiries cross within reach any more. The touch model accepts the same 115 of 116 surfaces, and its chance of touching one standard deviation moves by 0.05 points at the median, 0.4 at the 90th percentile and 1.4 at most.
- `tests/flows-quant-qp.mjs`, `flows-curve.mjs`, `flows-curve-readers.mjs`, `flows-curve-nightly.mjs` and `flows-whiskers-render.mjs` hold the solver, the curve, every reader, the nightly and the page, each with planted wrong builds.

## Limits

- **The index funds are not measured on quotes read before the close.** None is stored yet; the first run with this change reads the first. The second table holds the names with quotes nearest to theirs.
- **One session of quotes.** The names are many and the evening is one.
- **Beyond the quotes a wing is an extrapolation**, the slice's wing scaled. On the index-like world a chance past the last quote is out by at most 0.4 points up to three months, 0.8 at four and 2.8 at six, where the slice is out by 0.6 to 2.9.
- **Past six standard deviations two expiries are not compared,** and there the curves do worse than the slices they replace: within twelve, 60 of 761 pairs cross, 58 of them beside a curve, where 9 did. Both wings are straight lines out there. Holding their order at every strike was tried. It sent 25 curves back to their slices, the worst from all 26 quotes inside to 5, for strikes with no quote and no weight in any chance.
- **A neighbour with too few quotes is still a wall.** Five of the 13,937 quotes on expiries of six or more lie outside because the expiry before has fewer and keeps its slice.
- **The live chains keep the parametric slice.** The Strategy page and the desk price a chain as it stands, in the Worker, and the solver is not there. They take their shape from the card's slice, as before.
- **The rule on left-out quotes is strict on purpose** and refuses some expiries that would gain.
- **A quote is one the engine uses.** It sets aside those worth less than a tick, wider than 60% of their middle, in the money, or so far out that their price hardly depends on volatility. Of every two-sided quote in the book, used or not, the median expiry of 20 or more holds all and one in ten holds under 90%; with slices those were 94% and under 38%. One pair of expiries crosses between two strikes the engine sets aside, eight and a half deviations out, where the book has a quote on both.
- **A bent wing can leave a bump.** Raised over its neighbour past its last quote, a slice can show a second, low peak in its density there: 7.8% of the highest on one 25-day slice of eight quotes, where it was 0.9%, and 1.8% on one of 178 days. One curve of 39 quotes has one of 3.6%.
- **A two-peaked expiry** is fitted, and the touch model, which knows no jump on a date, misses it by about three points at the edge of its own line.

## References read

- F. Le Floc'h, *An arbitrage-free interpolation of class C2 for option prices*, arXiv 2004.08650, 2020.
- M. Fengler, *Arbitrage-free smoothing of the implied volatility surface*, working paper version.
