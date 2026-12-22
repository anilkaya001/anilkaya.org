# The Neuron on Cloudflare AI

Research and plan, written 2026-12-07. Every price, limit and behaviour below was read from Cloudflare's documentation on that day or measured by calling the models from this account the same day. The measured figures say how they were measured; nothing here is assumed from memory.

## 1. What Cloudflare offers

| Capability | What it is | Limits and price | Used today |
|---|---|---|---|
| Workers AI binding | `env.AI.run(model, input, options)` from the Worker. Chat models take OpenAI-style `messages`. | 10,000 neurons a day free on every plan, then $0.011 per 1,000 neurons, reset 00:00 UTC (03:00 TRT). Text generation 300 requests a minute, 20 for models that need Workers Paid. | Yes, through `cappedAi` |
| Exact metering | Every reply's `usage` carries `neurons`, `prompt_tokens`, `completion_tokens` and `prompt_tokens_details.cached_tokens`. | Seen on every call on 2026-12-07. | No: the site estimates neurons from its own rate table |
| Function calling | A `tools` list in the request; the reply carries `tool_calls`. An "embedded" variant runs the loop for you through the `@cloudflare/ai-utils` package. | Billed as ordinary inference; each round is a call. | No |
| JSON mode | `response_format` of `json_object` or `json_schema`. The model may fail with "JSON Mode couldn't be met"; no streaming. | Same price. | No |
| Batch API | `env.AI.run(model, { requests: [...] }, { queueRequest: true })` returns a `request_id`; poll it, or subscribe a Queue to the batch events. Usually done within five minutes; it never fails for want of capacity. | Payload under 10 MB; only models marked Batch. | No |
| Prompt caching | Automatic prefix caching on select models. `extraHeaders: { "x-session-affinity": id }` keeps a session on one instance. Static text must come first. | Cached input is billed at a fraction: DeepSeek V4.1 Flash 545 neurons per million cached tokens against 27,273 uncached. | No |
| AI Gateway | `{ gateway: { id } }` on `env.AI.run`. Caching, rate limits, logs, spend limits (a dollar budget that answers 429 once spent) and routes with a fallback model. | Core features free; logs follow Workers Logs pricing for gateways made after 2026-09-24. | No |
| Embeddings | `@cf/baai/bge-m3` (multilingual, 1,024 dimensions), EmbeddingGemma and others. | bge-m3: 1,075 neurons per million tokens. | No |
| Vectorize | A vector index bound to the Worker; metadata filters; `topK` up to 100. | Workers Paid includes 10 million stored and 50 million queried dimensions a month. Needs one index created in the account. | No |
| AI Search | Managed retrieval over R2, a website or D1. | Billing began 2026-12-01: 1,000 semantic queries a month included, then $0.75 per 1,000. | No |
| Agents SDK | Durable-Object agents with state, schedules, WebSockets and MCP, from the `agents` npm package. | Durable Object pricing. | No |
| Workflows | Durable multi-step jobs with retries and sleeps. | Workers Paid includes 500,000 steps a month. | Only the private nightly container profile |

Model deprecations: twenty-four models stopped answering on 2026-11-20, among them GLM-5.2, GLM-5.3 Flash, Kimi K2.6 and Qwen3 30B. The two models the site names, GLM-4.7 Flash and Llama 3.3 70B fp8-fast, remain.

Sources: developers.cloudflare.com/workers-ai/platform/pricing/, /workers-ai/platform/limits/, /workers-ai/features/function-calling/, /workers-ai/features/json-mode/, /workers-ai/features/batch-api/, /workers-ai/features/prompt-caching/, /ai-gateway/features/spend-limits/, /vectorize/platform/pricing/, /ai-search/platform/limits-pricing/, /agents/, /changelog/post/2026-11-05-planned-model-deprecations/.

## 2. What the site does today

Four surfaces call a model, all through `cappedAi` and `aiCall`: the board summary (a cron firing), the Neuron's per-name read on `/api/flows/summary`, the reading of a name, and the Ask box. The model is GLM-4.7 Flash with thinking off, Llama 3.3 70B behind it. The day's cap is 30,000 neurons and 2,500 calls.

Measured from the production store (read only, 2026-12-07):

- Spend. The largest of the last ten days was 103,545 tokens in and 13,810 out on 2026-12-06: about 1,070 neurons, a tenth of the free allowance and 3.6% of the cap.
- Readings, 2026-12-05 to 2026-12-07: no reading passed the checks whole. 6 were refused whole, 3 could not be parsed, 10 were kept after removing parts, 8 were salvaged from a reply cut at its length. The stored readings carry 9 to 15 removed parts each (`read:trimmed:14` on NVDA and AMZN). Mean time 12 to 21 seconds.
- The Neuron's per-name read: 12 of 19 refused on 2026-12-05 and 06, mostly `claim-false` and `unknown-id`.
- The board summary is clean on most nights; two replies in ten days were refused for an invented figure.

## 3. Offline evaluation

Method: twelve names (NVDA, AAPL, AMZN, GOOGL, MS, CAT, RGTI, SCHW, CSX, TOL, MU, BAC). Each dossier was assembled by the site's own `assembleDossier` from the production store, read only and cache-only, so no feed call was made. The prompt was the production reading prompt. Each model was called through the Workers AI REST API from the owner's account, and every reply was judged by the site's own `parseReading`, `salvageReading` and `vetReading`. The full run cost about 10,000 neurons.

| Setup | Accepted | Refused whole | Parts kept | Parts removed | Neurons per reading | Median time | Slowest |
|---|---|---|---|---|---|---|---|
| GLM-4.7 Flash, as in production | 9 of 12 | 3 | 8.2 | 11.2 | 61 | 9.5 s | 67.8 s |
| GLM-4.7 Flash, JSON object | 10 of 12 | 2 | 6.5 | 12.9 | 60 | 7.3 s | 29.7 s |
| DeepSeek V4.1 Flash, reasoning off | 12 of 12 | 0 | 10.2 | 8.1 | 204 | 8.5 s | 10.1 s |
| DeepSeek V4.1 Flash, JSON schema | 12 of 12 | 0 | 10.2 | 7.5 | 252 | 8.7 s | 10.0 s |
| GPT-OSS 120B, JSON schema | 8 of 12 | 4 | 8.8 | 8.1 | 277 | 18.6 s | 38.4 s |

A probe of strict JSON schemas (an `enum` of allowed ids and a `maxItems`) on 2026-12-07: DeepSeek V4.1 Flash and GPT-OSS 120B kept both; GLM-4.7 Flash and Qwen 3.8 27B fell into runs of whitespace; Gemma 4 26B and GLM-5.3 returned empty content.

Why the parts were removed, DeepSeek V4.1 Flash with a schema, all twelve names: a packet named unknown though it printed figures 37, a dealer sentence without the convention clause 18, a figure not in the cited facts 13, a forecast word 11, a figure under the wrong label 7, other 4. Three of these causes, 68 of the 90 removals (76 per cent), are jobs the model should not be doing: deciding what is unknown, copying the dealer clause word for word, and copying figures. Their share on the other setups: 72 and 66 per cent for GLM-4.7 Flash, most of it an unknown entry that names no packet (36 and 38 removals); 65 per cent for DeepSeek without a schema; 49 per cent for GPT-OSS 120B, whose second cause is a forecast word (30).

A first trial of the remedy (section 4, N1) on the same twelve names kept 54% of DeepSeek's sentences and 56% of GPT-OSS's. It removed the unknown and most of the dealer refusals but brought two new ones that are the trial's own faults, not the method's: the length caps were counted after the figures were filled in, and the clause was added on sentence boundaries other than the checker's.

### The slots, measured (release 2.38.0)

N1 to N3 were built and measured on the same twelve dossiers on the evening of 2026-12-07, with the production code itself (`promptForReading`, `readingSchema`, `modelInput`, `vetSlotted`), not a copy of it. Four runs, each a fix of what the run before showed:

| Run | Change | Accepted | Clean | Sentences kept | Neurons per reading | Mean time |
|---|---|---|---|---|---|---|
| 1 | Slots, the site's dealer clause and list of what is not known, a strict schema, eight ids an item | 12 of 12 | 0 | 147 of 195 (75.4%) | 242 | 7.1 s |
| 2 | Sentence lines marked `(cite only)`; twelve ids an item; printed figures masked from the figure checks; level words checked against the slot | 12 of 12 | 1 | 171 of 195 (87.7%) | 250 | 7.2 s |
| 3 | Plain labels for four lines; tag sentences without upside or downside; masks by position; below or above spot read as a relation | 12 of 12 | 1 | 168 of 189 (88.9%) | 231 | 6.7 s |
| 4 | Short figures read from the priced-move and nearest-level lines | 12 of 12 | 6 | 185 of 194 (95.4%) | 228 | 7.3 s |

What the model still loses in run 4: three sentences that slot a whole-sentence line, three that bring a thirteenth id into one item, two that print a figure it typed and no cited fact carries, and one place name the dossier never printed. GLM-4.7 Flash, the fallback, kept 63 of 137 sentences on run 3's prompt with no schema (three replies unparsable, one refused): it is only asked when DeepSeek fails.

## 4. Plan

N1. The server owns the facts. The model writes `{{price.last}}` where a figure goes and never types a digit; the server prints the figure exactly. The list of what is not known is built by the server (`unknownEntries` already exists). The dealer clause is added by the server to every sentence that names dealers. What stays the model's job is the prose: which facts belong together, where they agree and where they pull apart. Before it ships, the offline evaluation must show at least 90% of sentences kept on the twelve names, with no invented figure possible by construction.

N2. Structured output. A JSON schema whose `cites` are an `enum` of the ids the dossier printed and the checks accept, and whose `tags` are the held tags, so an unknown id, an unheld tag and a cite past eight cannot be written. Used only on models that keep a schema; the parser stays for the others.

N3. Model. DeepSeek V4.1 Flash with reasoning off for readings: every reply accepted and the slowest under 11 seconds, against 68 seconds today. It costs three to four times more a reading (about 200 to 250 neurons billed). The rules every name shares are one 1,024-token block, about a sixth of the prompt; in the schema run that block was served from the cache from the second call on, with no session affinity set, and the run was billed 89 per cent of its uncached price. Reading calls will send one stable `x-session-affinity` key and put the shared rules first, and N6 measures what that saves; until then the figures here are the billed ones, not a cached estimate. Thirty readings a day stay inside the free allowance. GLM-4.7 Flash stays as the fallback and for the Ask box.

N4. Speak when something happens. Nothing runs on a timer that has nothing to say:
- after the nightly lands, a short "what changed" note for the names on the boards and on members' lists whose dossier changed, sent as one Batch API request in the 03:00 ET housekeeping firing and collected at the next one, at most 20 names and 5,000 neurons a night;
- during the session, when the Neuron's live detectors fire on a name a member is watching (a premium surge, a lean that flips, a sweep burst), one two-sentence note with slots, at most 12 a day;
- each event class has its own share of the cap, and normal operation stays inside the 10,000 free neurons a day.

N5. Ask with tools. Read-only tools over the site's stored data (a name's card, a screen of the universe by its columns, moves beyond k typical days, relations, the events calendar, the Premium ledger), at most three rounds, each tool's result becoming fact lines with ids the existing guard checks. The bar tells the model which page and selection it was opened from. No tool calls the feed.

N6. Exact metering. Record the `neurons` and cached tokens each reply reports instead of estimating them; keep the estimate only for a reply that reports none. Two gaps in today's meter close with it. A spend whose recording fails is lost: `askRecordSpend` logs once and returns, so the next check reads a total that is too low. And the check is a read before the call, so calls that start together each see the same total and can pass the cap together. The fix is a reservation written before the model is called (one conditional upsert that adds the call's largest possible cost only while the day's total stays under the cap, and refuses otherwise), settled to the reported figure afterwards, and a model call refused for the rest of the isolate's life once a settlement cannot be written.

N7. Optional second fuse and retrieval. An AI Gateway spend limit of $0.20 a day above `cappedAi`, with its logs for evaluation. A Vectorize index of company descriptions and headlines embedded with bge-m3 (about a million stored dimensions, a tenth of the included amount) for "names like this one". Both need an account resource created once.

Not now: the Agents SDK, because it adds a runtime npm dependency the Worker does not have and the rail's Durable Object and the cron already hold state and schedules; AI Search, because the corpus is the site's own D1 data and it bills per query beyond 1,000 a month.

## 5. Order

1. N1, N2 and N3 for the reading, proved offline first, behind `FLOWS_READ_MODE`. Done: release 2.38.0, above.
2. N6. Done: release 2.38.1, below.
3. N4, first part: the live read of the session's flagged windows. Done: release 2.39.0, section 7. Second part: the overnight read of the boards. Done: release 2.54.0, section 11. Notes on a watched name are not built: a member's watched names never reach a model or a log (Decision 6, `docs/member-state.md`).
4. N5, first part: the Ask box looks things up before it answers. Done: release 2.40.0, section 8. Second part: the dock tells the planner which page and view it was opened from, and the events calendar and the Premium ledger are lookups. Done: release 2.48.0, section 9. A name's card is not a lookup, because a question that names a ticker already reads the name's dossier and card facts. Third part: the Waterfall's selected cluster reaches the Ask box when the question points at it. Done: release 2.51.0, section 10. A selection on another page (a sector, a strike) is not sent yet. Fourth part: one bar for names, codes and questions, and answers drawn as instruments. Section 12.
5. N7 when the owner wants it.

The evaluation harness assembles real dossiers read only and spends from the account, so it stays outside the repository; the method above is enough to repeat it.

## 6. The meter (release 2.38.1)

N6 as built. Every model call is reserved before it runs and settled after it, through `cappedAi(env, meter)` and `server/ai-meter.js`:

- **The hold is the call's dearest cost.** One token for every UTF-8 byte of the messages and the schema plus 256, and every token the call may write, at the larger of the model's own rates and the dearest model on the plan, in milli-neurons. A reading of about 22,000 characters holds about 870 neurons against the 228 it costs; a byte-level tokenizer cannot produce more tokens than bytes, so the hold is a bound, not an estimate.
- **The reservation is one statement.** A conditional insert into `flows_ai_hold` that adds the hold only while the day's settled spend, the holds of calls still in flight (younger than ten minutes), the spend recorded before the meter (at the dearest rates) and the hold fit the cap, and the calls fit the call cap. Forty calls started together against room for seven are granted exactly seven (`flows-ai-meter`); the read-then-call check it replaces granted all forty.
- **Settlement is the reply's own figure.** `usage.neurons` to the milli-neuron when the reply reports it (counted `exact`), else its tokens at the configured rates with cached input at the third rate of `FLOWS_*_NEURONS` (DeepSeek: 545 a million against 27,273), else the estimate (counted `guessed`). One batch adds the call to `flows_ai_meter` and drops its hold, into the hold's own day.
- **A model that throws** releases its hold, so a call that was never billed costs nothing.
- **A settlement that cannot be written** leaves its hold counted at the bound until it lapses, is logged once (`ai spend not recorded`), and stops that isolate from asking a model again. The spend of that one call is then known only as its bound.
- **Holds lapse after ten minutes** so a call whose isolate died mid-reply (a `waitUntil` past its 30 seconds) does not hold its bound until midnight. Such a call was billed or not; the meter cannot know, and the owner view counts these holds as `lapsed`.

What is not proven yet: whether the binding's reply carries `usage.neurons` (the REST API's did on every call on 2026-12-07). The meter counts `exact` and `rated` calls apart, so the first day's rows answer it. The owner view (`/api/flows/ops`) carries the day's `metered` and `held` blocks; the Status page does not draw them yet.

## 7. The live read (release 2.39.0)

The first part of N4 as built: the Neuron reads the session as it happens, whether or not a page is open.

- **When.** Every five-minute session firing of the Worker, after the pass that writes `live:alerts` has settled, reads the windows the feed flagged since the last read, by the time the site first saw each one (`firstAt`). A stretch is read when it holds three windows and $1M of premium, or anything at all once thirty minutes have passed since the last read; a thin stretch waits and grows. The session's first stretch starts at the open. At most 96 notes a session; the busiest session so far would give about one every five to fifteen minutes.
- **What the model sees.** Slots and their meanings only (`shared/flows-neuron-now.js`): the stretch's ends in TRT, the count and premium, the larger right and its share, the share with a stated side and its lean by the one convention, the shares in sweeps, in opening-only windows and within the week, the three names with the most premium with their larger side and lean, the largest window, and the session so far. It writes two or three sentences with a slot wherever a figure, a name, a side or a lean goes.
- **What the site checks.** Each sentence as the Waterfall note is checked (no digit or number word, no forecast, modal, attribution, advice, inference or person, no markup, no other name), and also no typed bullish or bearish and no share in words: the lean and share slots carry them. A failing sentence is dropped; a note that keeps fewer than three figures, or none, leaves the rule's own note from the same slots.
- **Model and cost.** The reading's chain, DeepSeek V4.1 Flash first. On the 2026-12-07 session read offline in fifteen-minute stretches, 24 of 25 notes were accepted, at about 15 to 30 neurons and 1.6 seconds each, so a session costs about 2,000 neurons, inside the free allowance. A note asks the model only while the day's spend, holds included, is under 90% of the cap: the owner asked for this layer to be always on, and it is cheap.
- **Where it shows.** Home's Neuron tile takes the newest note while it is under forty minutes old, with a Live chip, the stretch in TRT and the provenance under More, and gives way to the session summary after. The Waterfall shows it in a band at the top of its prints, with the session's earlier reads in a dialog. `GET /api/flows/neuron-live` is one row read.

Not proven yet: the acceptance rate and the cadence on a live session (the first is Tuesday 2026-12-08), and whether thirty minutes is the right wait for a thin stretch. `FLOWS_NOW_READ = "rule"` keeps the notes and asks no model; `"off"` stops them.

## 8. Ask with lookups (release 2.40.0)

The first part of N5 as built: before the Ask box answers, the Neuron decides what to look up, and the site looks it up.

- **The plan.** One model call on a new broker surface, `plan`, asks the reading's chain (DeepSeek V4.1 Flash first) for at most three lookups under a strict JSON schema (`lookups`, `shared/flows-ask-tools.js`): every field required, every value from a fixed list, a ticker checked against the ticker pattern. The call holds about 220 output tokens and costs a few neurons. A plan that cannot be read, a model that fails or a site with no model falls back to the rule's own plan from the question's words (`rulePlan`), so a question is never left without its lookups. `FLOWS_ASK_TOOLS = "rule"` uses the rule alone and asks no model for the plan; anything but `model` or `rule` turns the lookups off and the Ask box is what it was.
- **The lookups.** Six open to every member and a seventh for the owner, each over what the site already holds, so none calls the feed: the session's flagged windows for a name or the market, in calls, puts or both (`live:alerts`, else the nightly `flowalerts`); the names that moved at least two, three or four of their own typical daily moves, up, down or both (the universe); the names ranked by the move, 30-day implied volatility, its one-day change or market value (the universe); the reports due within one to five sessions, with an unstated report time said as two candidate sessions (the universe and its unstated-time map); a name's relations beyond the market (`relations`); and the Neuron's three newest live reads (section 7). For the owner alone, the Waterfall: one snapshot of the rail hub's note topic, bounded at 1.5 seconds, read as the session's strong clusters of prints (prints, strikes, contracts, premium, sweeps, the first print, when each turned strong and its score) with the Neuron's note on each. A member's plan cannot name the Waterfall, and a plan that names it anyway looks nothing up. A question reads at most four stored rows more.
- **What the model is given.** Each lookup's result is a set of sentences written by the site with the site's own figures, each fact carrying the names it is about, so the existing guard checks the answer against them and the coverage line sees the name. A source that is not published or cannot be read is a sentence that says so, never a zero.
- **Where it shows.** The answer carries a Looked up mark that says what was looked up, whether the model or the rule chose it, that no feed was called, and what was not found. The response's `tools` block (`by`, `guard`, `ran`, `facts`, `silences`) is for the owner and the tests.
- **Counted.** The plan call is counted on the `plan` surface of the outcome table, so a plan that cannot be read shows as `unparsable` there and never as an Ask failure.

Not proven yet: how often the model's plan differs from the rule's on real questions, and whether three lookups are enough. The first live questions are the first evidence; the `plan` surface's counters on the owner view say how often the plan was read.

## 9. The page and two more lookups (release 2.48.0)

The second part of N5 as built.

- **The page.** The dock sends the page it is open on (the shell's `data-flows-page`) and the page's view from the address (`#view=`). The Worker keeps a page only when it is one of the Flows pages (`ASK_PAGES`) and a view only when it is letters, digits and dashes; anything else is no page. The planner is told the page and the lookups that read what it shows (`PAGE_TOOLS`: Home the live reads and the flagged windows, the Waterfall its strong clusters, a name's page its flagged windows and relations, Market the flagged windows and the live reads, Moves the moves, the Ledger the ledger, Events the events calendar and the reports), each only when the asker may open it, so a member is never offered the Waterfall even on its page. The rule's plan puts the page's own lookups first when the question points at the page (this page, here, what am I looking at, explain this), and uses them alone when the question asks for nothing of its own; a page with no lookup of its own adds none.
- **The events calendar.** The macro releases dated in the next one to five sessions (counted on the exchange calendar, so a window asked on a Saturday spans the weekend) and the FDA calendar's drug catalysts dated in that window, from the nightly `events` payload, one stored row. A release already out is not listed and a release the feed lists twice is one. A previous reading is passed on only when the feed writes its unit (a percent), because a bare figure such as 27800000000 carries none. For one name, every catalyst the calendar holds for it, a target not dated to the day said as the span it covers. Event, drug and indication names pass the dossier's `cleanLabel`, which drops one written as an instruction. No fact carries a forecast word: "target date" would be refused by the answer guard when quoted back, so a target is said as dated within a span.
- **The Premium ledger.** The ledger's own sentences for the period it chooses (intraday while the session is live, else the session): what was traded in the held flagged windows, the share takers bought with its bounds, net call and net put premium, and the sectors above or below their share. A ledger with nothing held, or one that did not close, is a silence with the ledger's own reason. The read is the route's own (`ledgerReader`), at most six rows; a question that reads the events calendar and the ledger together read 13 rows in the reads contract.
- **The stored calendar.** Every macro release the stored payload of 2026-12-04 held appeared twice (22 rows, 11 releases). The Events page already dropped the repeats as it drew them; the nightly now stores each release once (one time, one name, one period), the copy that states a forecast kept and the repeats counted in `dup`, so every reader of the payload sees the same rows, the lookup above among them.

Not proven yet: how often a docked question takes the page's lookups on real questions, and whether the model's plan uses the page line. The `plan` surface's counters say how often a plan was read.

## 10. The selection (release 2.51.0)

The third part of N5 as built: on the Waterfall, the Neuron knows which cluster the reader has selected.

- **The page.** When a print is selected, the Waterfall writes its cluster's key (ticker, side and expiry) on the page's body as `data-ask-sel`, with a label such as "NVDA calls · Dec 18", once a change. The dock shows it as a Selected chip that follows the page, and sends the key with each question.
- **When it counts.** The Worker keeps the selection only on a page that has selections (`ASK_SELECTIONS`: the Waterfall alone), only for a key with a real expiry, and only when the question points at it: this cluster, this print, this one, the selected one, what is this, explain this, why is this, or why is it flagged (`pointsAtSelection`). A question about the market ("what is flagged across the market?", "why is it so quiet today?") is not narrowed to it, because on a wide screen the page always selects its first print.
- **What it changes.** The selection's ticker becomes the question's subject when the question names none, so the name's dossier and card facts are read as on its own page, and the answer says the name came from the selection. The planner's page line names the selected cluster. The rule's plan reads the Waterfall for that name and its flagged windows first. The Waterfall's facts put the selected cluster first, past the cap of six, with one fact that names it as the selection; a selection that has not scored strong is said so, because the Waterfall lookup holds strong clusters alone.
- **Cost.** No new lookup, no new read and no model call: the plan was already one call, and the facts come from the same snapshot of the hub's note topic.

Not proven yet: how often a docked question on the Waterfall points at the selection, and whether the wording rule misses questions the owner asks. The rule is a fixed list of phrases; a question it does not recognise is answered as before.

## 11. The overnight read (release 2.54.0)

The second part of N4 as built: after the nightly lands, the Neuron reads the boards and writes a note on what changed, so Home leads with it until the next session opens.

- **Which names.** Each board's top four and the name that climbed most into its top fifteen, by ten places or more: at most ten names a night. On Monday's stored boards 31 of the 59 Bullish names were new since the previous build, so being new to a board is not a reason to be read; standing at the top of it, or climbing far into it, is.
- **When.** Every half-hourly housekeeping firing reads the run record's and both boards' session and build stamps and the overnight row in one batch (four rows). It acts once per build of a landed nightly whose boards are of its session, and only before the next session opens; a board rebuilt for the same session is read again. It then reads both boards and the universe and asks the model once a name, in parallel.
- **What the model sees.** Slots and their meanings (`shared/flows-neuron-night.js`): the name, its board and rank, how the rank changed (new, up or down so many places from a rank, unchanged), the score with its scale, the session's move and its size in the name's own typical daily moves (the log return over the universe's `sig`), the net premium, the implied volatility rank, the sector, and when the next earnings reaction session falls by the universe's own rule, with the report time said when it is not stated.
- **What the site checks.** The live read's checks, sentence by sentence, and one more: no typed direction (up, down, rose, fell, climbed, gained, dropped and their kin), because every sign and every change of rank is a slot, so a note cannot say that a falling name rose. A note must name the name, its board and its rank. A note that fails keeps the rule's own note from the same slots, which passes the same checks.
- **Model and cost.** The reading's chain, DeepSeek V4.1 Flash first, through `cappedAi` at half the day's cap; at about 30 to 50 neurons a note, a night costs a few hundred. The outcome table counts it on its own surface, `night`.
- **Where it shows.** Home's Neuron tile, drawn on the server so the first paint has no swap: the lead note (the first name that is new or climbed) as the headline with an Overnight chip whose title says what wrote it, and both boards' names in the More sheet with their rank, how it changed, their note and a link to their page. The board summary waits in an inert template and comes back at the next open; a fresh live note wins. `GET /api/flows/neuron-live` carries it as `night`, and the Ask box's Neuron lookup quotes the notes.

Not proven yet: how often the model's wording passes the new direction check on real boards, and whether ten names are the right count. The first read runs after tonight's nightly; `FLOWS_NIGHT_READ = "rule"` keeps the notes and asks no model, and `"off"` stops them.

## 12. One bar, and answers drawn as instruments

The fourth part of N5 as built. The search palette and the Ask panel are one bar, and a question becomes a small page of instruments that the site draws from its own rows. It replaces the panel described in sections 8 to 10: what they say of the plan, the page, the selection and the guard still holds, and the bar now sends the page, its view and the selection.

- **The bar.** Ctrl K, `/`, `?` or the search button opens one sheet with one field on every page. It ranks names, function codes and the question in one list as the reader types, on the page and with no model. The codes (`shared/flows-codes.js`) are the site's own functions under short names; a code whose page is closed to the reader is not listed.
- **Reading the question.** Before any model is asked, `shared/flows-ask-parse.js` reads the names (by ticker, by company, or a stand-in: SPX and VIX are read as SPY and the answer says so), a price, a date, a move, a sector, a measure and a side, and lists the words it could not read. `shared/flows-ask-plan.js` turns that into at most four lookups.
- **When the planner is asked.** A question read whole (every word accounted for, and a plan the rule is sure of) goes straight to its lookups and asks the planner nothing, which saves that call. So does a question whose own reading already fills the four lookups. Any other question is planned by the model as in section 8, while the lookups the site is already sure of are read and drawn; the planner's own lookups join them.
- **The lookups.** Eighteen are open to every member and the Waterfall to the owner. New: the market tide through the session and the eleven sector funds by how their option premium leans (both read from the live market row, and drawn first when the question is how the market is), a name's price and levels, its volatility against its own year, one expiry's smile, dealer gamma by strike, the chance of finishing past a price (read from the fitted curve, beside the site's model), a comparison of up to four names, a ranking by any of twenty measures inside a sector or across the market, and the two boards.
- **The views.** Each lookup returns its facts for the model and one view document for the page: a kind from a fixed list, a title, the session and the time it was read, its figures, its rows and the codes of the pages it leads to. The site prints every figure; the model never supplies a number, a label or markup.
- **One figure, one time.** A view is dated by its own rows. A live volatility stands beside the close it is counted from, and the share of the year stays with that close. A view with a live price also says which close its options are from. In a comparison only the day change is live, and it carries its own time.
- **Two steps.** The Worker answers a client that accepts `application/x-ndjson` in steps on one response: the row as it was read, then the views with both lines as soon as the rows are read, then the close. A client that does not is answered with the one JSON object it always was, whose sentence the answer guard still checks.
- **The second line.** It is the site's own sentence too, and no model writes or chooses it. For each kind of answer `shared/flows-ask-follow.js` holds the sentences a desk analyst would add, some seventy in all: each finished, of at most sixteen words, with its words worked out from the values it stands on, and left out when a value is missing, when a row is of another session and the sentence cannot say so, or when the first line has said it. A comparison of two names by short interest, market value or the tilt of their flow has none: no sentence speaks to it. They stand in the site's order, the question's own words lift the one they ask for, and the first is printed with the first line at once. The answer's details say that the site's order chose it. The free sentence a model wrote before, with its prompt and its checks, is gone: in its trials two sentences of eleven passed.
- **Why no model chooses.** On 2026-12-22 the choice was measured on the real route over stored rows: 80 questions, 69 of them with two sentences or more, the accepted ones written down before any model ran. The model was given the question, the row, the first line and the numbered sentences, and answered with a number. The bar for keeping it was eight points over the site's order.

| Chooser | Accepted, of 69 | Of the 17 with a nuance | Time, median and p95 | Neurons a question |
|---|---|---|---|---|
| The site's order | 58 (84.1%) | 12 | none | 0 |
| GLM-4.7 Flash | 51 (73.9%) | 12 | 453 ms, 15.3 s | 1.7 |
| DeepSeek V4.1 Flash | 60 (87.0%) | 12 | 661 ms, 914 ms | 7.8 |

The accepted sentences were written by the hand that set the order, which favours the order. The words that lift a sentence were added after this measure, from its misses, so the 69 say nothing of them; on twenty fresh questions labelled blind, 16 with a choice, the order went from 7 to 9 accepted. The measure cost 787 neurons.
- **Any figure, in place.** Alt with a click, `?` on a focused row or a long press explains a figure from a fixed table of 83 definitions (`shared/flows-define.js`), with the value as printed, its place among every name and in its own year, and one button that takes the follow-up to the bar unsent. No model is asked.
- **Cost.** One plan at most, only where a word was left unread, and no other call: a question read whole asks no model at all.

Not proven yet: how many real questions are read whole, and how often the planner adds a view the site had not already drawn. The `plan` surface's counters say how often it was asked and refused; the `ask` surface now counts only the clients answered with one JSON object.
