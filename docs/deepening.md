# Deepening rotation

Design note for the nightly's rotation that gives every name in the universe a
full deep card within a bounded number of nights. Written 2026-10-18.

## The problem, measured

On 2026-10-16 the roster held 201 cards for a universe of 856 names: board 50,
focus 13, cross 126, index 3, fund 9. A cross-section card (KLAC) has eight
panels that say "this name was measured in the run's cross-section but is not on
today's board": surface, ivSurface, skewTerm, topContracts, aggressor, darkpool,
oiDeltas, volContext. The run made about 3,900 vendor calls against a working
line of 60,000 a day and 500 a minute (`shared/flows-plan-facts.js`), and took
about twelve minutes of a 36 minute deadline (`DEADLINE_MS`). The binding
constraint was the rule "only the board's top fifty and the focus names get the
per-name reads", not budget.

Positioning and Earnings for KLAC were empty for two gating rules, not for
missing data or a failed read:

- `ownershipParts` (`scripts/flows-legs/ownership.mjs`) wrote `short.borrow` and
  `short.volume` as "only the deep names carry a ... read" for every name outside
  `deepTickers`. The short-interest settlement and the insiders were read in
  batches for all carded names, which is why `short.interest` and `insiders` were
  ok and the rest was not.
- `runMarketLegs` read the earnings history only for `deepTickers` and the
  ten-session earnings window, so a cross name outside the window had no
  `earnings` section in its card-x at all.

Both are fixed by reading them for every carded name (`readTickers`): about
2 + 1 calls for each of the roughly 140 non-deep carded names, 420 calls a
night. The squeeze score keeps its cohort of board and focus names, so the
rotation does not move it.

## The design

Each night, after the boards are fixed and before the market legs, a stage
`deepen-plan` picks the names that join the deep build. They are built by the
existing deep path (enrichment, chain, per-name reads, volatility, flow,
ownership, earnings, engine, card-x, hist), not by a second implementation.

1. The governor (`governor` in `shared/flows-deepen.js`) sizes the rotation as
   the least of four limits: the cap (530, `FLOWS_DEEPEN_CAP`, hard ceiling 900),
   the backlog, the calls the day line leaves (85 per cent of the line less the
   larger of what the run has spent and the key's own daily count, and less the
   nightly's baseline with a 10 per cent margin, at 38 calls a name), and the
   time the deadline leaves (80 per cent of the 90 minute `DEADLINE_MS` less the
   projected baseline, at 6.5 s a name). A batch under four names is not run.
   The key's daily count is `x-uw-daily-req-count`, the highest value any of the
   run's own responses has carried (`stats.dailySeen` in `vendor.mjs`); it counts
   every caller of the key, so a day on which the Worker, the rail or an owner's
   session has already spent calls shrinks the night instead of being found out
   at the line. An unread counter is not a reading and changes nothing.
   The result also carries a pace: the rotation raises the read pace so the run
   never claims more than 80 per cent of the minute line (150 ms between calls at
   500 a minute), which leaves the rest to the live layer, the rail and members.
2. A ledger, the `deepen` key (`at[T]` = the session of the name's last deep
   read, `tries[T]` = session and count of consecutive failures), is the memory.
   `pickRotation` takes names with no deep read first, by liquidity (the
   screener's dollar volume), then the oldest read first. A name that failed
   waits 1, 2, 4, then 8 sessions between attempts. Board and focus names are
   deep every night and are recorded on the ledger as such.
3. A name counts as read only when its card and its card-x landed
   (`settleNight`). One that did not keeps its last card and goes on the retry
   list; the ledger never claims a read that did not happen.
4. Honesty. A deepened card is published with `depth: "deepened"` and its own
   session date; the roster counts it as `deep`; the page shows the Stale chip
   with the session and a sentence that the name is read in turn. A name whose
   deep read is on the ledger and whose stored card is the one the ledger dated
   is "carried": the nightly builds no cross-section card, no cross volatility
   or flow read and no card-x for it, so a shallower card never replaces a deeper
   one and the deep read keeps its true date. The roster's retire step exempts
   carried names (it ages a card out after three sessions otherwise), up to 40
   sessions. When the ledger cannot be read the night chooses nothing, builds no
   cross cards and retires nothing, because it cannot tell which cards are deep.
   A card that was rebuilt shallower since the ledger dated it (the switch was
   off for a night) is no longer carried and rejoins the queue.
5. Nothing the board is made of moves. Rotation names are left out of the ideas
   list and its track record, the board's chain columns, the unusual screen, the
   vanna unit probe and the risk-reversal ranking cohort. A test compares fifteen
   payloads byte for byte with the rotation switched off.

`FLOWS_DEEPEN=off` returns the nightly to its previous behaviour (no rotation,
no protection, no ledger read). `FLOWS_DEEPEN_CAP` and the workflow's
`deepen_cap` dispatch input set the size for one run or for good.

## The recorded plan, 2026-10-19

The table below was worked against the 60,000 working line of an unread plan.
The owner's screenshot of the vendor's API dashboard has since named the plan,
API Advanced with 100M daily requests included, and `FLOWS_UW_PLAN = "advanced"`
is set for the Worker and for the nightly's build step. The governor's day term
is therefore about 2.2 million names and never binds: an ordinary night is still
the cap (530), an uncapped one still the deadline (535), and the pace still comes
from the minute line, which the dashboard does not state and so stays the 500
working line (400 a minute for the rotation). The only night that changes is one
on which more than about 30,400 calls of the key were already spent, by the run or
by other callers, before the rotation was planned: it used to shrink and now reads
the cap. A whole night at the hard cap (4,500 + 900 x 38 = 38,700 calls) is under
a two-thousandth of the day line.

## Sizing, 2026-10-18: spend the budget

The owner's directive was to use almost all of the vendor limit until no name
has a gap, so the first sizing (80 a night, a quarter of the day line, a 36
minute deadline) was replaced. What binds now, with the figures the governor
works from:

| | before | now |
|---|---|---|
| day share of the 60,000 working line | 25 per cent (15,000) | 85 per cent (51,000), leaving 9,000 calls to the Worker, the rail, members and probes |
| run deadline (`DEADLINE_MS`) | 36 minutes | 90 minutes, workflow `timeout-minutes` 120 (30 minutes for the stages after the deadline) |
| time term | (36 x 0.8 - 14) x 60 / 6.5 = 80 names | (90 x 0.8 - 14) x 60 / 6.5 = 535 names |
| day term, nothing else spent | 267 names | (51,000 - 4,950) / 38 = 1,211 names |
| default cap, hard ceiling | 80, 240 | 530, 900 |
| minute pace | 80 per cent of 500 (400 a minute) | unchanged |
| names a night | 80 | 530 |
| nights for the 794 names behind the board | 10 | 2 |
| calls a night, rotation plus baseline | 7,440 (12 per cent of the day) | 24,640 (41 per cent of the day, 48 per cent of the 51,000 allowed) |

The deadline is what binds, not the day line or the minute line: 530 names at
6.5 s is 57 minutes, which with the 14 minute baseline is 71 minutes of the 72
the time share allows, and 20,140 rotation calls in those 57 minutes is 353 a
minute, under the 400 pace. The day line would allow 1,211 names, the cap 900.
A one-night full cover of 794 names needs (794 x 6.5 s + 14 min) / 0.8 = 125
minutes of deadline and a workflow timeout of about 150, which the platform
allows (a job may run six hours) and which is a two-line change (`DEADLINE_MS` in
`scripts/flows-nightly/vendor-params.mjs`, `timeout-minutes` in
`.github/workflows/flows-pipeline.yml`) once a measured night shows the
6.5 s a name is right. It is not done now because that figure is a model, not a
measurement of a rotated night, and every stage after the rotation shares the
same deadline.

Steady state is each name re-read about every 1.6 nights (856 names over 530 a
night), oldest first. The ceiling on a night is the least of the four terms, so
a night that begins with the key already spent (the Worker's own counter says
so) or that runs slowly shrinks on its own; `meta.deepen.binding` and the Status
page's Deepening card say which term bound.

Other budgets, checked, not assumed:

- D1 writes. A full rotation adds up to 535 cards, 535 card-x and 535 hist
  posts to the nightly's 698, 2,303 in all, and the door's manifest row and
  warn-mode quarantine ring scale with them: `tests/lib/d1-budget.mjs` now
  prices 2,303 posts and the door at 9,212 rows written, which keeps the day's
  sum under the 100,000 free-plan cap with the rest.
- Roster. 856 names landing tonight are about 50 KB of the 96 KiB roster budget
  and 856 names all carried (three held keys each) about 70 KB; the test builds
  both. The ledger for 856 names is about 35 KB of its 64 KiB budget and the
  128 KiB ingest cap.
- The compute stage's per-name CPU budget, the ledger rules, the backoff
  (1, 2, 4, 8 sessions), carried deep reads and `FLOWS_DEEPEN=off` are unchanged.

## A daytime freshness rotation: what is built and what is the owner's

The panels that decay fastest on a deep card are flow, short volume and
earnings. The question is whether to refresh the oldest deep cards' fast panels
in the day. Nothing is built for it, deliberately:

- The Tier 2 live leg writes `live:*` keys only, one writer each, and a card is
  not a live key. A fast-panel patch would have to rewrite `card:<T>` and
  `card-x:<T>`, which the nightly owns, so two writers would race on one row
  unless the door's compare-and-set were enforcing (it is in warn mode, B3b).
- The day's key budget is not idle. Tier 2 spends up to 180 calls a minute in
  session and the rail up to 240 while a member watches, against the 500 line
  the 120-a-minute on-demand limiter already shares. A refresh job would need a
  rate the owner chooses to take from them.
- The honest safe subset ships instead: the deep read of the night itself now
  lands every name within two nights, which makes the oldest panel at most about
  two sessions old, and the Status page shows the oldest read.

The design the owner would need to choose: (a) a scheduled Actions job at, say,
10:00 ET on trading days that reads flow, short volume and earnings for the 100
oldest deep cards (about 5 calls a name, 500 calls, once a day, 60 seconds at
the minute pace) and writes only a `card-x` fast-panels patch under its own
producer id, which needs B3b's enforcing door; or (b) nothing, and the nightly
alone, at two nights of age. Until (a) is chosen the repository carries (b).

## One job or two

The rotation runs inside the nightly job. A separate chained workflow would give
the rotation its own timeout, but it would have to rebuild the run's context
(the cross-section feeds, the variation probes, the quant pass, the vol and flow
legs' inputs) from stored payloads, which is a second implementation of the
card builder that would drift. The measured budget leaves room: at the shipped
cap a night adds about 20,000 calls and 57 minutes to a run of 4,500 calls and
about 14: 71 minutes against the 72 the governor allows (80 per cent of the 90 minute deadline). If a
measured run shows the time term binding (`binding: "time"` in the stage record
and `meta.deepen.binding`), the next step is the second job; the ledger and the
`planNight` / `settleNight` functions are already independent of the process
that calls them.

## Numbers

| | per night |
|---|---|
| calls added by 530 rotated names | 20,140 (38 each: 5 enrichment, 7 per-name reads, 1.4 chain, 8 volatility, 12.2 flow, 2 ownership, 1 earnings, batches) |
| calls for borrow, short volume and earnings of non-deep cross names | about 420 |
| nightly total | about 24,500, 41 per cent of a 60,000 day, under the 85 per cent share |
| minutes added | about 57 at 6.5 s a name; the pace never exceeds 400 calls a minute |
| nights to first deep read of 794 names behind the board | 2 at 530 a night, with nothing failing; more with failures |
| steady state | each name re-read about every 1.6 nights |

The per-name figures are the model in `vendor-params.mjs` and the stage
durations of the 2026-10-16 run, not a measurement of a rotated night. The first
live nights are the measurement; `meta.deepen`, the `deepen-plan` stage record
and the run's `deepen:` log lines carry it.

## What this does not do

- A deepened card is up to ten sessions old between turns, and its Neuron tier
  falls to expired at two sessions. The basic panels of a carried name (price,
  gamma, levels) are as old as its deep read; the live quote and the universe
  row stay current. Merging a fresh cross card's panels over a deep card's, with
  per-panel dates, would fix that and needs a panel-level as-of the card does not
  carry today.
- Real vendor behaviour for a rotated night (rate refusals, the time per name,
  names the chain endpoint returns nothing for) is unverified offline. A name
  with no chain fails its turn, goes on the retry list and waits out its backoff.
- The squeeze score is computed for board and focus names only.

## Sizing, 2026-10-25: the extras leg

The market legs now also read, for every name read that night, the dossier's
seven slow sources and four operations the spec documents and no code read
before (dividends, splits, ETF exposure, interpolated implied volatility), and
store them in the card-x sections `dx` and `vx` (design and decisions in
`docs/vendor-coverage.md`). That costs calls and time the rotation used to have,
so the governor's constants moved:

| | before | now |
|---|---|---|
| calls a rotated name | 38 | 39 (one interpolated implied volatility read a name every night) |
| milliseconds a rotated name | 6,500 | 6,650 (one more call at the 150 ms pace) |
| baseline calls | 4,500 | 6,900 (the nominal 4,432, 182 interpolated reads, an expected 1,500 slow reads and 720 positioning reads) |
| baseline time | 14 minutes | 19 minutes (the slow cap of 2,000 calls at 150 ms is five minutes) |
| time term, nothing else spent | 535 names | 478 names |
| default cap | 530 | 470, so the cap still binds on an ordinary night and the night still fits the 72 minute time share (19 + 470 x 6.65 s = 71.1 minutes) |
| nights to a deep read of 794 names | 2 | 2 |

The slow parts are read on a cadence, not every night. Each part has a refresh
age and a maximum age (`PARTS` in `shared/flows-vendor-extras.js`): a part inside
its refresh age is not read, one past it is read when its turn comes, one past its
maximum age is not shown. The night reads the due parts in order of how close they
are to their maximum age, a missing or outdated one first and ties by a hash of the
ticker and the part, up to `FLOWS_EXTRAS_CAP` calls (2,000). The leg reads each
name's stored card-x first so a part it does not read is carried forward with its
own read time. A 40-night simulation on 700 and on 856 names (the suite
`flows-vendor-extras`) gives a cold start of five nights at 856, about 1,300 to
1,900 calls a night after it, one night in forty at the cap, and no part ever read
after its maximum age. `FLOWS_EXTRAS=off` (repository variable) turns the leg off
and leaves the nightly as it was.

Three limits keep the extras from costing the rest of the night.

A card-x is held to 76 KiB so the other areas that write into it keep 24 KiB under
the 100 KiB budget. The line was 60 KiB until 2026-12-06: on the rows stored on
2026-12-04, 54 of 928 had lost parts to it (the largest row was 61,380 bytes and a
whole `dx` section is about 10 KB), and those were the largest names, whose
financials the ticker page is to draw. When the extras would carry a row past the
line, parts are turned into stubs in the order `SHED_ORDER` declares (the dossier
sources first, since the Worker can fetch them for a member who opens the name, then
the four operations only the nightly reads), one at a time and only until the card
fits, counted in bytes. A stub keeps its read time and is not read again before the
part's maximum age, because the card would only shed it again, with one exception: a
row that is `STUB_RETRY_ROOM_BYTES` (12 KiB) or more under the line has room for the
whole section, so its stubs are read at the next run. That is how a row gets its parts
back after it shrinks or after the line moves. The dossier prints a stub as withheld
with the reason `shed`, the card's size limit. The cost is one wasted call per shed
part per maximum age on a name whose row stays at the line.

The shape verdict of each part (`shapeHealth`) is kept in `meta.extras` with the
count of clean nights behind it (`extrasStanding`: fifty or more reads and a failure
rate of at most 5 per cent). A part fails the night only when it has seven clean
nights behind it and did not fail the night before; a new part that is past the
failing line, or one that is still failing, is a warning. A vendor change in a
never-observed operation therefore cannot turn the nightly red on its first night
or every night after, and the first night of a regression in a proven part does.

What is not done: a part that keeps failing is still read each night (no
quarantine that stops the calls), and a stub is not re-read earlier when the card
has shrunk before the maximum age.

## Every name, every night (2026-11-10)

The night of 2026-11-09 read 470 names in full and carried 710 cards from an
earlier night. Its ledger of 761 names held 228 stale ones, and the run took about
80 of its 90 minutes: the cap bound, and the time term (478) sat just above it, so
no cap could have read more. The feed's day allowance was not the limit: the night
made 23,304 calls.

The sizing moved so that the whole universe is read in full each night:

| | before | now |
|---|---|---|
| run deadline (`DEADLINE_MS`) | 90 minutes | 165 minutes |
| workflow `timeout-minutes` | 120 | 200 |
| default cap | 470 | 860 (hard ceiling 900 unchanged) |
| time term, nothing else spent | 478 names | 1,019 names |
| what binds on an ordinary night | the cap | the backlog: every name behind the board |
| nights to a deep read of 794 names | 2 | 1 |
| calls a full night | about 24,900 | about 40,100 (6,520 + 860 x 39 at most) |

The pace is unchanged: 39 calls in 6.65 s a name is about 352 calls a minute,
inside 80 per cent of the 500 working minute line, whatever the cap. A full night
of 794 names is 19 + 88 = 107 minutes by the governor's constants; at the 7.8 s a
name the night of 2026-11-09 measured, about 122 minutes, which ends near 19:35 ET
after a 17:30 ET start, before the 21:00 ET line the witness holds. A night that
runs slow is still cut by the time term, never by a timeout.

Not yet measured on a real night: the stage times at 794 names. The first run's
`deepen-plan` record and the ledger summary are the reading.

## The pace learns (2026-11-10)

The 7.8 s a name of 2026-11-09 was not the feed's speed. One call of 23,304 was
refused, the spacing floor rose from 150 to 225 ms, and it stayed there: 3,868 s
of that 4,842 s run were spent waiting in the run's own queue. Two changes, both
specified in `docs/fire-and-forget.md`:

- The floor eases. After 600 clean calls it comes down by a factor of 1.25, never
  under the paced spacing, so one refusal costs about two minutes and not the
  night.
- The minute line is learned. The ledger carries `line`: the line the next night
  paces by, the last line that held, the last that drew refusals, and fourteen
  nights of history. The run's share is the line less the 100 a minute reserved
  for members and the live layer, so the 500 working line still gives 400 a
  minute. A clean night that used its share raises the line by a quarter; a
  refused night returns it to the last line that held. It stays between 250 and
  1,500 and moves at most once a night.

The first night records a line and cannot move it. The governor's `msPerName`
(6,650) still assumes 150 ms, so a faster line makes the time term conservative,
never optimistic.

## What can still leave a name stale (2026-11-14)

The night of 2026-11-13 (run 43519759507) read all 630 universe names in full:
`deepen: 569 name(s) chosen ... limited by backlog`, 630 chains built and none
failed, the ledger recording 630 deep reads, 26,579 calls in 65 minutes, 2 of
them refused. The cap and the day line no longer bind. What can still leave a
figure old for a reader, path by path:

| path | what happens | what the reader is told |
|---|---|---|
| tonight's read of a name does not land | the roster's retire step keeps the older card, card-x and hist as held keys; the deepen ledger retries after 1, 2, 4 and 8 sessions | the ticker's Stale chip now counts the age in exchange sessions over the sessions the page carries (`#ftCal data-past`) and says the run for the expected session did not land a new read, so the older read is kept |
| the night has not published yet | every card is one session behind until `meta` lands | the chip says the run for that session has not published yet |
| a read failed inside a built card | the panel is `unavailable` with code `failed` and the route and status in its reason | unchanged: the panel's own reason |
| a card-x part past its maximum age | the dossier withholds it as expired | unchanged |
| a name outside the live roster in session | the ticker's price is the on-demand quote, any name | unchanged |
| a name that joined the universe today | not in the universe until tonight, so tier `none` with a live quote; tonight's run reads it in full | unchanged |

Two faults in the owner's coverage view are fixed. The listing behind
`/api/flows/coverage` was a prefix scan cut at 2,000 rows; on 2026-11-13 the
store held the 1,890 keys of tonight's names and 758 older held keys of names
that left the universe, so the report was cut and incomplete every night. It
now looks up exactly the three name keys of each universe name by primary key.
And the verifier took a name's tier from the roster, which lists only the names
that landed tonight, so a name whose read did not land counted as a screen name
with no card by design and was never flagged. `freshness`, the per-name
freshness contract, judges every universe name on its own card key, whatever
its tier: fresh, split, held, stale, undated, new, absent or unknown, with its
age in sessions; it holds only when every name is fresh.

Not built: the panel-level as-of on the card (a held card's figures are all one
session's), and a daytime re-read of a name whose nightly read failed. With
every name read each night, the second is the remaining gap: a name that fails
tonight waits for its backoff, and the page says so.
