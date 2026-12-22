# The volatility surface: every curve inside its quotes

Everything Flows says about options stands on one curve an expiry: the smile, the surface, the probability field, the chance of profit of every structure, the desk's win rate, local volatility, the touch model, Draw your view and the Book. This page says what that curve is, how it was chosen, what is stored, which lines decide and why, and what it cannot do.

## What was wrong

**The shape was too stiff.** `calibrateSurface` gives an expiry one correlation and one curvature. That shape cannot follow 60 to 110 tight quotes between minus 40% and plus 8% of the spot. `refineChain` then moves an expiry toward its own SVI fit only as far as the calendar check allows, and that check ran against the neighbour's extrapolated wing, where the neighbour has no quote. The tighter the quotes, the worse it did: where they are under two points wide, one expiry in ten had fewer than four quotes in ten inside, and the index funds were the worst of all.

**American quotes were read as European.** An option on a share or a fund may be exercised before it expires and its price holds that right. The engine's forward, smile and law are European and know nothing of it. The right is worth most in a put in the money, and in a call on something that pays out. Read as European, such quotes move the forward that is found from pairs of a call and a put, and the two sides of the money then disagree in volatility by the same amount. A stiff slice averages the disagreement away and misses the quotes. A curve that passes inside every quote draws it, as a step at the money, and a step in volatility is a wrong chance. This was found after the curve was built, by an adversarial check on worlds with early exercise in them; the worlds the curve had been held to were European.

The machinery was right and the family was too stiff. So the parametric slice stays, as the start, the fallback and the shape that is moved between contracts, and an expiry with enough quotes gets a curve of its own on top of it. Before either is fitted, the quotes are made European.

## The right to exercise early

`withoutExercise` in `shared/flows-quant-exercise.js` works out for every row of a chain what the right is worth (`eep`, dollars a share) and `asEuropean` takes it off. The forward, the fit, the test on left-out quotes and the drawn quotes read the European price. What is paid stays as traded: fills, spreads, gates and costs read the quoted bid and ask.

- **Value.** The American price less the European one on the same trinomial grid, so that most of the grid's own error drops out, at 48 and 96 steps and extrapolated. One pass back prices every strike at one volatility; six volatilities a side with cubics between them serve a whole chain. It agrees with a lattice of 900 steps to 0.4 basis points of the spot.
- **Volatility.** Each strike's own, read from its quote out of the money once that is European.
- **What is paid out**, dividends and the cost of borrowing alike, is read off the chain's own forwards as `r T - ln(F / S)`. At three days a spot one minute older than the quotes looks like a yield of tens of per cent. So the first expiry's is believed only where it stands clear of three times the quotes' width and three times 0.2% of the spot, and every later expiry adds what its forward says past the first one's, where the spot does not enter.
- Forward, volatilities and value go round until the forward settles, six times at most.
- A quote with no bid, a chain with no forward, and an index option, which is exercised at expiry alone, are left as they are.

Three made-up American worlds, priced by finite differences on a local volatility (`tests/gen-exercise-fixtures.py`), with the quotes a real chain would show. Largest error, before and after the right is taken off:

| World | Expiry | Premium, volatility points | Forward, dollars | Chance on the slice, points | Chance on the curve, points |
|---|---|---|---|---|---|
| Index fund at 680, pays 1.2% a year, pennies wide | 10 days | 0.44, 0.24 | 0.08, 0.04 | 0.31, 0.16 | 0.31, 0.16 |
| | 32 days | 0.35, 0.08 | 0.24, 0.05 | 0.51, 0.11 | 0.51, 0.11 |
| | 60 days | 0.49, 0.08 | 0.43, 0.06 | 0.66, 0.14 | 1.88, 0.28 |
| | 178 days | 0.83, 0.12 | 1.46, 0.21 | 1.14, 0.19 | 3.88, 0.19 |
| Share at 40 that costs 45% a year to borrow | 32 days | 4.63, 0.98 | 0.17, 0.04 | 1.04, 0.35 | 1.04, 0.35 |
| | 60 days | 7.70, 1.21 | 0.34, 0.06 | 1.88, 0.41 | 2.54, 0.59 |
| | 178 days | 22.4, 1.20 | 1.33, 0.05 | 3.87, 0.25 | 7.06, 0.25 |
| Share at 180 that pays nothing | 32 days | 0.20, 0.01 | 0.09, 0.03 | 0.28, 0.12 | 0.28, 0.12 |
| | 88 days | 0.50, 0.03 | 0.18, 0.00 | 0.28, 0.02 | 0.28, 0.02 |
| | 178 days | 0.75, 0.06 | 0.34, 0.05 | 0.49, 0.09 | 0.49, 0.09 |

A structure's expected value counts the right on both sides. A put at the money on that fund, bought at the middle six months out, showed a gain of 13.69 dollars a contract under the market's own law; it now shows a loss of 0.09, on a quote 11 dollars wide. A leg stores its part as `eep`, the card says `early: "priced"` among its assumptions, and the Oracle reads a fair volatility off the price less it.

## The model

For one expiry, the smoothest smile without arbitrage that passes inside the bids and asks.

- **Unknown.** Total variance over the expiry's at-the-money variance, `w/w0`, at knots standing at `2 sinh(0.14 j)` standard deviations: about 0.28 of a deviation apart near the money and wider outside, from half a deviation past the quotes (four at least) on each side. Between knots it is a natural cubic spline, so value, slope and curvature are continuous; beyond them it is a straight line. This is the stored form itself, so nothing is lost by compressing the answer afterwards.
- **Quotes.** Each two-sided quote pulls the curve to its middle with a weight of one over its half-width squared, and a curve outside a bid or an ask pays a price per half-width. One bad quote is paid for and does not bend the rest. A strike near the money quoted on both sides counts once, with the mean of its call's and its put's volatilities, as it always did here.
- **Smooth.** Two second differences are kept small: of the ratio to the parametric slice, and of the density factor `g` less the slice's own. The second is what stops a curve that fits from having a density that ripples. Where nothing is quoted the ratio stops drifting, so a wing is the slice's wing, scaled.
- **No arbitrage.** `g` stays positive at three points a knot and out to three times the ladder (a negative `g` is a negative density); the wings go outward, inside Lee's bound of 2; and total variance at equal moneyness does not fall from one expiry to the next, out to six deviations at least. A thin expiry can miss that by a hair ("What it cannot do").
- **Solver.** Everything but `g` is linear, and `g` is made linear about the last answer, so an expiry is a short sequence of convex quadratic programmes in 23 to 32 unknowns with a banded Hessian (`shared/flows-quant-qp.js`, a primal-dual interior-point method; tolerance 1e-7, a stated reason when it does not settle). Every row is elastic: a programme always has an answer, and two rows that contradict each other are settled by price. The density is priced ten times above the calendar, so a neighbour that asks too much is crossed, and the expiry is then judged on that, instead of the density being bent.

**Between expiries.** The expiries with six two-sided quotes or more are fitted alone and then settled with each other. Where two cross, a boundary is drawn between them at each strike by pooling adjacent violators, and the expiry that is quoted there outweighs one that is not by a thousand to one, falling further with the distance from its quotes. An expiry that keeps its parametric slice may bend that slice's unquoted wing alone, so an extrapolation never refuses a quote. If a pair still crosses, the margin is raised to sixteen times and then the curve that gained least gives way. At the end each curve that still misses a quote, each that gave way, and each slice that still crosses is drawn once more between its neighbours as they then stand, and the answer is kept when it holds more quotes or clears the crossing.

**Thin expiries last.** An expiry with fewer than six two-sided quotes says little about its own curve, and once stood as a wall that pushed a neighbour's curve off quotes it could have held. It now takes its seat after the others, the best quoted first. Its slice stands when it crosses neither neighbour and has a density. If not, it is drawn along the line in time between its neighbours with its own quotes kept as its slice kept them, and only where that still crosses do its quotes yield to theirs. Two neighbours are compared as far as their own quotes carry them; a wider expiry between them is compared further out, where the two may cross each other, and then no seat is clean. It takes the drawing that crosses least and its own calendar check (`cal`) says that it crosses.

## The choice

Chosen by prediction, not by fit. The quotes are 119 names of every size read before the close of one session, 891 expiries. Every fifth quote is left out in turn, the rest are fitted, and the left-out quotes are scored. The constants were set on 60 of the names; the table is the other 59. These two tables were made when quotes were still read as European. Every row reads the same quotes, so they compare ways to fit; what the site stores now is measured further down.

Columns: share of left-out quotes inside their own bid and ask, the two outermost on each side apart (10th percentile, median); error on them in volatility points (median, 90th percentile); the same error at those four ends; share inside of the quotes fitted; roughness of the density against a normal law's (1 is a normal law); expiries whose density has more than one peak; move of the curve when each quote is redrawn inside its own spread; expiries with a negative density; pairs that cross within six standard deviations, and where both are quoted; share of strikes whose chance lies in the market's own bracket; CPU an expiry. Each row is one method alone, with no neighbour.

Expiries with 20 or more two-sided quotes (138, 110 pairs):

| Method | Left out, inside | Left out, error | Error at the ends | Fitted, inside | Roughness | Peaks | Redraw | Negative | Crossing | Bracket | ms |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Parametric slice (before) | 0.53, 0.95 | 0.610, 1.274 | 1.32, 3.82 | 0.49, 0.97 | 1.5 | 0% | 0.276 | 0 | 0, 0 | 99.8% | 9 |
| SVI for each expiry | 0.74, 1.00 | 0.473, 0.998 | 1.00, 2.65 | 0.66, 1.00 | 1.5 | 1% | 0.154 | 1 | 39, 0 | 99.9% | 1.4 |
| One-step local volatility | 0.90, 1.00 | 0.422, 1.000 | 0.90, 2.68 | 0.96, 1.00 | 2,952 | 96% | 0.300 | 61 | 31, 0 | 99.9% | 2.9 |
| Smooth tilt of the density | 0.94, 1.00 | 0.382, 0.875 | 0.82, 2.08 | 1.00, 1.00 | 7.2 | 1% | 0.146 | 3 | 9, 0 | 100% | 4.0 |
| **Variance spline** | 0.96, 1.00 | 0.378, 0.872 | 0.71, 1.58 | 1.00, 1.00 | 2.7 | 0% | 0.142 | 0 | 23, 0 | 100% | 0.7 |

Expiries whose quotes are under two volatility points wide at the median, eight of them or more (103, 89 pairs):

| Method | Left out, inside | Left out, error | Error at the ends | Fitted, inside | Roughness | Peaks | Redraw | Negative | Crossing | Bracket | ms |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Parametric slice (before) | 0.36, 0.82 | 0.462, 0.995 | 1.06, 4.15 | 0.36, 0.88 | 1.6 | 0% | 0.187 | 0 | 0, 0 | 99.7% | 9 |
| SVI for each expiry | 0.50, 0.97 | 0.310, 0.632 | 0.77, 2.54 | 0.52, 1.00 | 1.5 | 1% | 0.102 | 0 | 36, 0 | 99.8% | 1.4 |
| One-step local volatility | 0.87, 0.97 | 0.283, 0.491 | 0.65, 1.41 | 0.94, 1.00 | 1,654 | 96% | 0.210 | 44 | 16, 0 | 99.6% | 2.9 |
| Smooth tilt of the density | 0.91, 1.00 | 0.231, 0.411 | 0.65, 1.61 | 1.00, 1.00 | 6.8 | 2% | 0.106 | 3 | 12, 0 | 99.9% | 4.0 |
| **Variance spline** | 0.91, 1.00 | 0.222, 0.414 | 0.53, 1.07 | 1.00, 1.00 | 2.8 | 0% | 0.098 | 0 | 25, 0 | 100% | 0.7 |

- **The tilt of the density** was the first proposal: masses on a fine grid, the smoothest tilt of the slice's density. It predicts as well. It is rougher, costs six times as much, and its answer still has to be compressed into the stored form, where three densities went slightly negative.
- **One-step local volatility**, the method of Andreasen and Huge as Le Floc'h (2020) describes it, has no arbitrage on its own grid and fits. Its density is a staircase, so a chance read between two strikes is not one, and it moves twice as much when a quote is redrawn. Their own paper was not available here and is not cited as read.
- **SVI for each expiry** is smooth and cheap. On tight quotes it leaves a tenth of expiries with half their quotes outside, and it predicts worse at the ends.
- **The variance spline** ties the tilt on the left-out quotes, is best at the ends and is solved in the form it is stored in. Alone it went negative once in 313 expiries; that one keeps its slice.

## Which expiry takes a curve

An expiry keeps its parametric slice unless all of this holds on its own quotes and on the stored form after rounding:

1. six two-sided quotes at least;
2. strictly more of them inside than the slice has;
3. an error on left-out quotes no larger than the slice's error on quotes it was fitted to, or, failing that, no larger than the error on the same left-out quotes of the slice built again without them, a miss counted at three half-widths at most;
4. a density that is nowhere negative, at 2,001 points out to one and a half times the ladder;
5. no crossing with either neighbour, at 801 points out to one and a half times the longer ladder, which is six standard deviations at least.

**The third rule has two halves.** The first is stricter than a fair comparison, costs nothing and lets most curves through. Alone it refused 76 expiries of the two samples below, and 56 of them pass the second. On those 56 the curve misses a left-out quote by 1.30 points at the median and 3.35 at the 90th percentile, the slice built again by 1.59 and 4.18, and 84 of the 121 quotes that stood outside are held. A margin in the slice's favour was tried and only lost quotes. The test cannot tell everything apart: on noise about a smile that an SVI draws exactly, it refuses the curve six times in ten and takes it four. The curve is then inside its quotes and rougher than it need be.

**Why six quotes.** The line was eight. On the 94 expiries of six or seven quotes that could be tested, each quote left out in turn and the slice built again without it, the curve predicts better on 72%, and the error on a left-out quote falls from 1.61 to 1.27 points at the median and from 4.4 to 4.0 at the 90th percentile; on the half of the names that set no constant, from 1.44 to 1.08 and from 3.7 to 2.5. With four or five quotes the median gains nothing, so those keep the slice. A call of the Oracle and a fact of the top grade ask for more than a drawing does: eight two-sided quotes with four in five inside, or an SVI of the expiry's own.

**The slices beside the curves.** An expiry that takes no curve is stored exactly as it is with curves off, unless one of its unquoted wings does harm: it would cross a neighbour, or the slice has no density out there. Such a wing is drawn like a curve that is pulled to its own slice instead of to the quotes, and the slice keeps every quote it held. It is stored with `bent: true` and is read, graded, gated and counted as the slice it was.

## What is stored

`method: "curve"`, `base` (the slice's own method), the slice's `params` as before, and `knots: [j0, d0, d1, ...]`: the first knot's index and, for each knot, a whole number of 2e-4 against the slice's variance there. A median curve is 100 bytes and the longest 135. `sliceAt` gives the value, the slope and the curvature in one call, and every reader goes through it. A code that cannot be read falls back to the slice.

Beside each expiry, `bands` holds at most 32 of its quotes, less the right to exercise, as the volatility of the bid and of the ask, for the page to draw. Past 32, every quote the curve misses is among them and the rest stand evenly, so a miss is never the one that was left out. On the 45 names with the most quotes the curves add at most 1,212 bytes to a card and the drawn quotes at most 4,090, together 5,229; the largest real card held 120,782 of the door's 131,072 before them. A card that would not fit gives up the drawn quotes first.

## What it does

One evening, two samples: the 140 names at hand while the curve was built, 60 of which set its constants, and 131 others first read when it was checked. The second half of the third rule was settled on both. Each is read as a night would read it, through `buildSlices`, on the quotes from before the close. "Outside" counts two-sided quotes that the curve, or the slice, does not pass between. From the fourth row down, the quotes and the market's bracket are those less the right to exercise, which is the engine's own estimate, so they say how well the curve follows its quotes and not whether that estimate is right. The two tests of the estimate are the made-up worlds above and the slopes below.

| | The 140 | The other 131 |
|---|---|---|
| Expiries | 971 | 769 |
| Two-sided quotes on expiries of six or more: read as European, less the right to exercise | 14,531, 14,516 | 9,629, 9,606 |
| Outside: slices, quotes read as European | 1,919 | 523 |
| Outside: slices, quotes less the right to exercise | 1,849 | 451 |
| **Outside: as stored** | **30** | **23** |
| Expiries of 20 quotes or more that hold every one: slices, as stored | 119, 266 of 273 | 114, 153 of 159 |
| Expiries that take a curve; keep a slice with a bent wing; are refused on left-out quotes | 261; 93; 17 | 131; 86; 14 |
| Pairs that cross within six deviations: slices, as stored | 10, 0 of 831 | 11, 0 of 638 |
| Expiries with a negative density: slices, as stored | 7, 0 | 1, 0 |
| Smiles the gate finds sound: slices, as stored | 897, 911 | 693, 707 |
| Quoted strikes whose chance lies in the market's own bracket: slices, as stored | 13,387, 13,404 of 13,404 | 8,706, 8,721 of 8,721 |

No expiry holds fewer quotes than its slice did. The 53 quotes still outside stand on 33 expiries: 30 whose curve was refused on left-out quotes, two whose curve misses one quote by half its half-width at most, and one whose programme did not settle.

Left out, every fifth quote in turn, from the whole path, so that slices and curves alike never saw it: the error on it in volatility points, median and 90th percentile over expiries, with the number of expiries. Those with fewer than eight quotes keep theirs and are not scored. The right to exercise was taken off once, with every quote in place.

| Expiries | The 140: slice, as stored | The other 131: slice, as stored |
|---|---|---|
| 20 quotes or more | 0.79 and 2.04, 0.50 and 1.12 (273) | 0.78 and 1.88, 0.71 and 1.59 (159) |
| eight or more, under 2 points wide | 0.70 and 2.01, 0.36 and 0.65 (183) | 0.50 and 1.39, 0.42 and 0.74 (56) |
| eight or more, 2 to 5 wide | 0.76 and 1.87, 0.64 and 1.22 (245) | 0.73 and 1.85, 0.67 and 1.30 (185) |
| eight or more, 5 and wider | 1.42 and 3.07, 1.35 and 2.89 (187) | 1.21 and 3.18, 1.17 and 2.74 (239) |

Over the 1,095 expiries that could be scored the stored fit misses by less than the slice on 44% and by more on 9%; on the rest the two are one.

**The right to exercise, on real quotes.** Each strike quoted as a call and as a put gives a forward of its own, and with European quotes that forward is the same at every strike. Read as quoted it falls as the strike rises, more the longer the expiry, which is what a put in the money that may be exercised does. Less the right, it all but stops falling, and past four months it rises a little: at the median about a quarter too much is taken off there, or the options carry a rate above the treasury's that the engine uses. The slope is weighed by the quotes' widths over strikes within 15% of the forward; it is clear when it is over twice what the widths can hide.

| Days to expiry | Expiries | Slope of the forward on the strike, median: as quoted, less the right | Clear slopes: as quoted, less the right | The expiry's forward moves, basis points of the spot | Largest move of a chance at a quoted strike, points |
|---|---|---|---|---|---|
| to 10 | 255 | −0.25%, −0.10% | 4, 4 | 0.4, 1.1 | 0.08, 0.25 |
| 11 to 45 | 445 | −0.58%, −0.11% | 26, 8 | 2.3, 4.3 | 0.17, 0.53 |
| 46 to 120 | 306 | −0.93%, −0.15% | 29, 7 | 7.3, 13.2 | 0.32, 0.76 |
| over 120 | 149 | −1.12%, +0.34% | 17, 4 | 18.6, 26.4 | 0.59, 1.21 |

The last two columns are a median and a 90th percentile over all 1,740 expiries. The largest moves, up to nine points, are on shares that cost tens of per cent a year to borrow. For the fit it matters less: it removes 6% of what the slices missed on these names, most of which pay little.

## The gate's line

`SMILE_GATE` called a fit loose when it missed its quotes by three volatility points. Three points is a fifth of an index fund's level and a twentieth of a biotech's. For a curve the line is the smaller of three points and 8% of the at-the-money level; the two meet at 37.5%. It is asked of curves alone. A slice, a slice with a bent wing, a card already stored, a night with curves off and every live chain keep the three points, because the new line would have withheld four and five of the ten smiles of the two index funds from the day of the deploy until the next night.

8% comes from the same quotes. Over 820 expiries, those with four quotes in five inside miss by 1.1% of their level at the median and 4.0% at the 97th percentile; those with under half inside miss by 3.8% at the median and 17% at the 97th. Eight is twice the first group's 97th percentile. On the two samples the gate finds all 392 curves sound, 27 of them where the slice was called loose.

A curve inside four of its quotes in five is never loose, however wide they are. Three of the 392 miss by more than 8% and stand on that clause; all three are inside every quote they have. A curve has no kink test, because its bends are its quotes', and needs six quotes.

## The night

Two switches in the nightly's workflow, each `on`, each a repository variable away from off, and any other word is off: `FLOWS_CURVE` keeps the parametric slices, `FLOWS_EXERCISE` reads the quotes as they stand. Off, a card is byte for byte what it was. The two solvers are handed to the engine by the pipeline and are in no import graph of the Worker or of a page.

A chain is solved once a night however often it is fitted. On the 271 names above the curves of a chain take 4 ms of CPU at the median, 172 on average, half a second at the 90th percentile and 3.1 seconds at most, and the right to exercise 12 on average and 47 at most, on a machine shared by many; the slices they start from take 65. At those averages 900 names cost under three minutes. A real night has not been timed. Two log lines and the run record's `meta.curves` say how many expiries took a curve, how much of twenty quotes or more lies inside, what each step cost and how many chains failed; a chain whose solver fails keeps its slices, one whose right to exercise cannot be worked out is read as quoted, and both are counted.

The twelve carded funds are read before the close with the names, first in the list, and priced on that read.

**The site goes first.** A page from before this change cannot read a stored curve and draws no smile for it. So the Worker and its assets are deployed before the first night that writes curves, and a rollback of the site after such a night needs `FLOWS_CURVE` off and another night, or the smiles stay blank until then.

## What a reader sees

Each quote is drawn from its bid to its ask, 1.5 px wide, with the curve through them and the share inside in words: on the strike rail, on the phone's smile, on the surface tab's smile, and under the Volatility map for the expiry being read, on the map's own strike axis. A quote so tight that its mark would be under four pixels is a small hollow ring, and the legend says that a mark runs from bid to ask. Where a chain has more quotes than are drawn, the line under the map says how many of how many. The share is rounded down, counts every quote and stands where nothing else is drawn. An expiry whose curve is withheld shows its quotes and claims no share.

## What it was held to

- `tests/gen-curve-fixtures.py` (numpy, scipy, mpmath; versions and its own hash in the fixture) writes five worlds with known laws, sampled into quotes with a spread and a tick: a mixture of lognormals, a report with two peaks, stochastic volatility with and without jumps from its characteristic function, and an index with an expiry almost every day. In the first four every quote of all 21 expiries ends inside. On the index-like world, eight expiries of 54 to 101 quotes, the slice held 3% to 57% of them. There the chance of finishing above a strike is out by at most 0.09 to 0.38 points an expiry, where the slice was out by 0.67 to 3.9, and an option on a 600-dollar index is mispriced by at most 0.3 to 1.4 cents, where it was 4 to 57. The index with an expiry almost every day, one to ten days out and each quote struck about two cents off, is the case the old surface did worst: its slices hold 28 of 385 quotes and the curves 384, a chance is out by at most 0.2 to 0.8 points an expiry where it was 2.3 to 4.8, and an option by 0.04 to 0.14 basis points of the forward where it was 1.2 to 5.6. The quotes of these five worlds are European.
- `tests/gen-exercise-fixtures.py` writes the three American worlds above, and checks its own finite differences against a lattice of 4,000 steps (1.9e-6 of the spot) and the closed form.
- A second program, with a parser, a pricer, a spline and a bracket of its own in numpy and scipy, read the stored JSON of the first version for 119 names and agreed with it: the chance of finishing above a strike lay in the market's own bracket at 99.99% of 11,361 strikes.
- On 90 of the 271 names the surface carries local volatility at all but 7 of 24,615 points, where 37 were missing with the slices, and at every point that lies between quotes on both sides. The touch model accepts every surface it accepted and one more. Its chance of touching one standard deviation moves by 0.10 points at the median, 0.75 at the 90th percentile, and by 13 on one name whose forward drops 4% between two expiries.
- `tests/flows-quant-qp.mjs`, `flows-curve.mjs`, `flows-curve-readers.mjs`, `flows-curve-nightly.mjs`, `flows-exercise.mjs` and `flows-whiskers-render.mjs` hold the solver, the curve, every reader, the nightly, the right to exercise and the page, each with planted wrong builds.

## What it cannot do

- **It does not know a dividend's date.** What is paid out is one steady yield over the life of the option. A call that is exercised the day before one large dividend is worth more early than that yield says, and a put less.
- **The right to exercise is priced at each strike's own volatility** and one yield. Under a skew that overstates it, by 15% at most at six months on the made-up fund, and on real chains past four months by about a quarter at the median, read from the slopes above.
- **A spot older than its quotes looks like a payout** at the first expiry, where nothing else tells them apart. A gap of 0.6% of the spot is half believed there. So a true payout smaller than that is partly missed at the first expiry, and a spot further off than that partly passes for one. Later expiries see the payout and not the spot.
- **The live chains are still read the old way.** The Strategy page and the desk price a chain as it stands, in the Worker, where neither solver is: slices, on quotes read as European. They take their shape from the card's slice, as before, so a curve's own bends do not reach them. Before the card's quotes lost the right to exercise, a chance on the desk and on the card at the same contract differed by 0.34 points at the median, 1.2 at the 90th percentile and 3.6 at the 99th, where it was 0.15, 0.7 and 2.6 with no curves; the card's lay outside the market's own bracket at 0.03% of strikes and the desk's at 1%.
- **A thin expiry can cross a neighbour far out.** When it happens is said above. On 1,469 real pairs it happened to none as the quotes are read now, and to one with quotes read as European: by 6e-6 of total variance at 6.7 deviations, where the slice it replaced crossed by 0.07 and the quotes ended at 1.2. The expiry's `cal` is then 0. A crossing inside the quotes would be counted among the checks the Volatility map names.
- **A choice can flip from one night to the next.** When every quote is redrawn inside its own spread, 445 of 1,440 expiries (31%) change from slice to curve or back. The chance at a strike then moves by 1.5 points at the median and 4.7 at the 90th percentile, though no quote moved outside its spread. Holding on to last night's choice would calm this; the chain does not read last night's card.
- **A report week can be refused for the calendar.** In 3 of 48 made-up report weeks, whose law has two peaks, the report's own expiry could not be drawn between its neighbours and kept its slice, with as few as 4 of its 14 quotes inside and chances 1.5 to 2 points off. Drawn alone it holds every quote and is 0.2 to 0.3 off. Drawing it again once its neighbours have settled did not win these three back.
- **One session of quotes.** The names are many and the evening is one. The index funds are not among them: none is stored from before a close yet, and the first night with this change reads the first.
- **Beyond the quotes a wing is an extrapolation**, the slice's wing scaled. On the index-like world a chance past the last quote is out by at most 0.4 points up to three months, 0.8 at four and 2.8 at six, where the slice is out by 0.6 to 2.9.
- **Past six standard deviations two expiries are not compared**, and there the curves do worse than the slices they replace: within twelve, 60 of 761 pairs crossed in the first version, 58 of them beside a curve, where 9 did with slices. Both wings are straight lines out there. Holding their order at every strike was tried. It sent 25 curves back to their slices, the worst from all 26 quotes inside to 5, for strikes with no quote and no weight in any chance.
- **A quote is one the engine uses.** It sets aside those worth less than a tick, wider than 60% of their middle, in the money, or so far out that their price hardly depends on volatility.
- **A bent wing can leave a bump.** Raised over its neighbour past its last quote, a slice can show a second, low peak in its density there: 7.8% of the highest on one 25-day slice of eight quotes, where it was 0.9%.
- **A two-peaked expiry** is fitted, and the touch model, which knows no jump on a date, misses it by about three points at the edge of its own line.
- **A profit before expiry is a European one.** The engine's value of a position closed early, and every surface or touch reading, knows no early exercise.

## References read

- F. Le Floc'h, *An arbitrage-free interpolation of class C2 for option prices*, arXiv 2004.08650, 2020.
- M. Fengler, *Arbitrage-free smoothing of the implied volatility surface*, working paper version.
