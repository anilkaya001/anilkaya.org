# Correctness audit of the site's calculations, 2026-12-07

Owner's request of 2026-12-07: "focus on the overall correctness of all calculations in the website ... record areas with errors or any incorrect things."

## How it was done

Every Flows page was rendered by the real `worker.js` over a copy of the production rows of the 2026-12-04 session (read-only, kept outside the repository), and each printed figure was traced to the stored row it came from and recomputed independently from that row. Where a figure is the feed's own, it was checked against the feed's document (`docs/uw-openapi.yaml`) and against the site's own data where both exist. No feed call was made.

The repository is public, so no feed figure of a named asset is written here. Findings are given by mechanism, with counts over the rows read.

The earlier audits stand: `docs/math-audit.md` (formulas against independent oracles) and `docs/flows-audit-2026-09.md`. This one looks at what a reader sees.

## Fixed in release 2.26.1

| # | Where | What was wrong | Fix |
|---|---|---|---|
| P1 | Positioning, insider tile and tab | The market-wide insider net counted buyers only. On the 2026-12-04 nightly the reducer rejected 713 of the 1,320 sector rows it read and every one of the eleven sectors showed no sellers, so the page printed an insider net of +1.00. The feed's document shows a sale with a positive volume; the rows it sends for sales evidently differ, which cannot be seen offline. | `shared/flows-pos-insider.js` names each rejected row by side and by fault (an unknown side, a date that is not a day, a count that is negative or not an integer) in `basis.insiderBadWhy`, and withholds the reading with the reason `rows` once more than 2% of the rows read could not be read. The next nightly's reasons say which form the feed uses; accepting it is the follow-up. |
| F2 | Market, the Session river and the index-fund tides | Two of the four index funds' tides came back with a price at every minute and no premium. The live layer stored them as `ok` with every net empty, and the river's fund lane, the sum of the four, lost its whole tide to the two empty series. | `shapeTideFeed` in `shared/flows-live.js` stores a series with prices and no premium as unreadable once it has three buckets (quiet before that, as at the open). The river's fund lane sums the funds that carry a tide and says which it leaves out. |
| E2 | Ticker, Earnings card and module; the glance cone's report step; the ex-event volatility | The priced report move was the first expiry after the report against the next one, with the diffusive variance assumed flat from the session. On a falling term structure that reads the slope of the curve as part of the report. Of 24 stored names with a dated report and a term structure, 21 printed a move; four of those were more than twice, or less than half, the median priced move of the name's own last eight reports, and the 21 were off by a factor of 1.5 on average (geometric). Most reports were two months or more away and bracketed only by monthly expiries. | `eventLocal` in `shared/flows-event-variance.js`: the event expiry's total variance over the last expiry before the report, less the diffusive forward variance after it. With no expiry before the report it is the old figure exactly. It is published only when the two expiries bracket the report within 14 days (`EVENT_BRACKET_DAYS`) and the variance is at least twice its error under half a vol point of quote noise per expiry (`EVENT_IV_NOISE`, `EVENT_SE_MIN`). Otherwise it is withheld as `far` or `noisy`, and both pages say which. On the same 24 names: 3 published, 18 far, 2 noisy, 1 with no premium. A report's move appears once weekly expiries bracket it. |
| E1 | Ticker, Earnings card | The card drew the last eight reports and printed a realised median over all twelve stored. | The median is over the same eight reports the card draws. |
| C1 | Ticker, Move lab | The typical day's facts said report sessions are left out. They are kept in, by the decision recorded in `docs/math-audit.md`: the reports ledger holds one report a name, so an exclusion would be partial. | The facts say report sessions are kept in, as in the counts beside them; the handbook row is corrected. |
| L1 | Home, Market, Flows 2, the ticker's Volatility block, the dossier | The realised volatility was labelled 20 days. The feed's document gives its realised volatility as 30 calendar days, 21 trading days, and the stored values match a 21-return close-to-close volatility in 23 of 25 names checked against their own closes (the other two within rounding of it). | Labelled RV 21d, and "Realised volatility, 21 sessions" in the dossier. |

## Fixed in release 2.27.0

| # | Where | What was wrong | Fix |
|---|---|---|---|
| F1 | Market, the Floor | The class Other funds held the index option roots, which are not funds, and they were most of its premium. | Each root is its own pillar in an Index options group, beside the index funds; a weekly root is counted under its parent. |
| F3 | Market, the Floor, whole session | The view drew the fund table alone and gave its shares of that table: on 2026-12-04, $13.2B of the feed's own market total of $43.8B, with the $20.4B of the universe's stocks and the $10.1B beyond them nowhere on it. | A market sweep reads the feed's screener by premium and adds every stock sector and the ETFs and index roots outside the tables; a last pillar holds the market total less every class read, so the shares add to the whole market. |
| F4 | Market, the Floor | A class whose net was within 10% of its premium was drawn slate and called Mixed, whatever its sided premium said, and the share was of all premium, sided or not. | The lean is the net over the premium that carries a side, with no band; slate means only that no premium carried a side, and the unsided part is printed as the sided share and the lean's range. |

## Fixed in release 2.58.2

| # | Where | What was wrong | Fix |
|---|---|---|---|
| C3 | Home and Market, the tide | After the close both pages drew the live tide series of the session even when the nightly series of the same session reached a later minute. On the 2026-12-08 session the live series held 78 points from 09:30 to 15:55 ET and the nightly 105 from 07:30 to 16:10 ET, and the next morning Home drew the shorter. | Of two series of one session, each page draws the one whose last point carrying a net is later; a tie keeps the live series, and a live series of an older session never displaces the nightly. The nightly tide keeps the 0DTE line the live layer read for the same session and borrows none of another. |
| M1 | Macro, Overview rates | Each rate's change was against the value 21 points of the treasury series earlier, printed with no interval beside one-day moves; the 10-year tile said so only on hover, as a count of sessions. | The Overview's rates end with the date their changes are measured from ("Changes are since Nov 4."), each change carries that date in its title, and the 10-year tile's title names the date rather than a count. |
| M2 | Macro, Overview commodities | Copper, a monthly series compared with the month before, stood beside daily changes with only a date. | The Overview's commodities say "Monthly series: compared with the previous month, not the previous day." whenever a monthly series is drawn, and the series' tile carries it in its title, as the grid already did. |
| L3 | Macro, futures | Contract months were printed as "Dec 26", which reads as a day of the month. | The nightly writes "Dec 2026", the page prints a payload stored before the change the same way, and the contract curve's ticks print "Dec ’26". |

## Fixed in release 2.58.3

| # | Where | What was wrong | Fix |
|---|---|---|---|
| R1 | Ticker, the reading | When the quote route gave no price, the reading's last price was the live strip's last read, even after the nightly had read the session's close. On the 2026-12-08 rows that read was 21 minutes after the close, and 79 of the 115 names it priced carried an after-hours price there, a median of 0.19% from the close the page prints. The nightly close carried no time. | Of the live strip and the nightly close of one session, the price packet takes the later read, so after the nightly the reading prints the close the page prints. The nightly close carries the close's own instant; a price quoted outside the regular session says so at its TRT time; an unstamped strip names when it was read; a quote's session is its Eastern day; and the analysts' target is set against the same price. |
| L2 | Market, put to call | The hero printed "Put / call" for the screened names' premium ratio, the label Home gives the whole market's contract ratio, so the two pages printed different figures under one name. | The hero says "P/C premium" over the screened names, the Tape tile's two ratios name the screened names, and the pulse module's "Market P/C" says it counts contracts. Home's "Put/Call" stays the whole market's contracts, as its disclosure says. |
| P1b | Positioning, insider tab | Release 2.26.1 named the rows the reader refused. On the 2026-12-08 nightly they were 713 of 1,320, every one a sale whose share count the feed signs negative, so the insider reading has been withheld since. | A sale's negative volume is read as its size. A negative volume on a purchase, and a negative count of any other kind, is still refused. |
| P2 | Positioning, insider tab | The window was the union of the dates any sector returned, so a weekend or holiday date stood as a column with the other sectors empty, and the payload called the count sessions. | A row dated on a day the exchange is closed counts on the next session (`insiderFolded` in the basis counts them), so the window holds exchange sessions only and the page says sessions. |

## Found and not yet fixed

None. Every finding above has its fix in a release.

## Checked and consistent

- Boards: the bullish board's net premium tile is the sum over the names shown, the median score and the count of names short gamma match the rows; the percentile columns are percentiles, as labelled.
- Moves: the move in typical days is the log move over the typical log move; the rarity counts and the significance test (the add-one exceedance rate and Benjamini-Hochberg over every tested name) match the universe's columns.
- Premium ledger: ask side, side unknown and bid side add to the held premium; the taker share is an interval rounded outward; the net calls and net puts and their ranges, the balancing rows and the sector table foot.
- Rotation: the gaps of the funds drawn sum to zero, as the centred coordinate requires.
- Events: the 21-session window, the macro release times in TRT, the session counts to each report.
- Macro: the dollar breadth count (the dollar against seven majors, the lira left out); the 2s10s spread.
- Positioning: the sector weights of the two quarters each sum to 100 and the changes are their differences.
- Ticker: the one-sigma range of the strike rail, the 25-delta strikes and the risk reversal, the forward session counts, the 52-week position and the returns, the implied and real-world ranges at 20 sessions.
- Home: the network's sums, the breadth colours, the put to call ratio from the pulse totals.
