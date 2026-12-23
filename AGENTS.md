# anilkaya.org: read this first

One Cloudflare Worker serves three things:

- **Flows** (`/flows/`): an options terminal for signed-in members.
- **The Econometrics Lab** (`/lab/`): courses that run real Python in the browser.
- The front page and Articles.

It is plain HTML, CSS and JavaScript, with no framework. D1 is the store, one Durable Object carries the live rail and Workers AI is the model. A nightly run on GitHub Actions reads the feed and fills the store.

This file is the short version and stays under 130 lines. The long one is `docs/handbook.md`.

## Where we stand

<!-- gen:state -->
Newest release here: **2.87.0** (2026-12-23). Play a name: any name's day in six full-screen pictures, and your own list the same way.

- 2.86.0 (2026-12-22): The judge: what a headline is about and how much it weighs, and what the price did around it, for the owner first.
- 2.85.0 (2026-12-22): One bar for search, function codes and questions: an answer is a small page of live instruments, and any figure explains itself.
- 2.84.0 (2026-12-22): The market in one argument: the claim, how often it held, its evidence, and what stands against it.
- 2.83.0 (2026-12-22): The whole site in the design of Flows, and every idea in it can be played.
- 2.82.0 (2026-12-22): Days like this one, why a name moved, and which moves are its own.

508 test suites, 12 courses with 365 lessons.
<!-- /gen:state -->

What is live can be older than `main`, because a weekday deploy waits for 21:35 UTC. Ask the site: `curl -s https://anilkaya.org/flows/about/ | grep -o 'Release [0-9.]*'`.

### In flight, 2026-12-22

All builders were stopped at 18:01 UTC to save the owner's tokens. Nothing was lost; start one piece at a time.

| Work | State | Copy on the remote |
|---|---|---|
| The Lab, second edition: twelve courses written again and extended, four new ones | Five are joined with their pictures and need a run of the browser suites (`quiz-render` is red on small phones): foundations, ols, iv2sls, did, mle. design and logit are refereed. panel, var and gmm were with their referee; six wait for one. | `claude/wip/ov-lab1`, `claude/wip/lab-<course>`, `claude/wip/site-hands-a` to `-d` |
| Play a name: any name's day in six full-screen pictures | Finished and checked alone. To join. | `claude/wip/ov-play` |
| Standing questions, the Workspace | Built; a second reader has not finished with them. | `claude/wip/ov-stand`, `claude/wip/ov-workspace` |
| Hedging map | Joined on 2.84.0, for the owner first. | None: on the machine of that session only |

Due next: 2.83.0 is live since 18:13 UTC on 22 December, on the owner's word during the session. 2.84.0 to 2.86.0 are deployed at 21:36 UTC, before the nightly of 22:30 UTC. That nightly writes the first quoted curves, the Field's map, the Screener's second table, the split of each move and the market reading's facts. Read them back the next morning.

The owner wants, in the order they came: a competitor to the established options terminals, in design, modelling, data, AI and on the phone; the same design on the whole site; the Lab's courses developed to the frontier. The exact words and the older directions are in `docs/handoff.md`.

## The owner's rules

- **Decide and ship.** Do not ask. Decide, write the decision down, ship it, and say in one line what is live.
- **Words.** The data provider is "the feed"; its name is never written. A reader never sees the word "tape". Times are in TRT. A sentence on a screen has at most 14 words, and fewer sentences are better. A person whose pronouns are unknown is "they".
- **Honest data.** An absent value is an em dash with its reason, never a zero and never a guess. Nothing is called passing unless it was run and seen.
- **Design.** One language, `docs/flows-light.md`: a dark room, clear glass, and data as the only light. Every page is made for 2560 x 1440 and for a phone. Corners are curvature-continuous and glass follows optics. Snow falls in Flows only. Home keeps the owner's bento.
- **Code.** No comments in any source file, tests included; the reason goes into the commit. Small modules with pure leaves, data as columns and batches. Every convention is named and tested, and every suite plants wrong builds that must fail.
- **Cost.** Five dollars a month, on Cloudflare wherever it can do the job. At most 30,000 neurons a day. No job runs longer than ten hours.
- **Agents.** Workflows and sub-agents are allowed where they help. Each works in its own worktree and branch. One lead alone merges, opens pull requests and deploys, and looks at every picture and figure first.
- **Nothing is lost.** Unfinished work is kept as `claude/wip/<branch>` after each milestone, squashed to one commit on `main`.

## Never

- Call the feed's API or its hosted tool server, or read its key.
- Write to the production database by hand. An agent only reads it.
- Commit or push a stored figure, headline or screenshot of production: this repository is public. Fixtures are invented, with tickers like `SYA101`.
- Print, store or commit a secret.
- Send a member's list, position or saved question to a model or a log.
- Merge with a red check, push to `main`, or rewrite another agent's branch.

## Ship a change

1. Branch from `main`. Cut a release: `node scripts/release.mjs feature "<title>"` for something a reader sees, `performance` for speed or correct data.
2. Once a release, if anything under `assets/` changed: `node scripts/bump-assets.mjs`.
3. Write the generated files again: `scripts/build-flows-glass.mjs`, `build-flows-lux.mjs`, the `build-flows-*-bundle.mjs`, then `build-flows-sheets.mjs`, and `scripts/gen-docs.mjs` last.
4. Run `node scripts/prepush.mjs`, then open a draft pull request. Its checks take 10 to 20 minutes: one fast job and 24 shards.
5. When they are green, mark it ready and merge: `node scripts/dev/ship.mjs merge <number> <full head sha>`.
6. Deploy with `node scripts/dev/ship.mjs deploy`. It refuses on weekdays from 12:00 to 21:35 UTC, within 15 minutes of the last deploy and while a check on `main` is red. Then it reads the live site back.
7. In the same pull request, bring "In flight" above and `docs/handoff.md` up to date.

## Where things are

| Path | What it holds |
|---|---|
| `worker.js`, `server/` | The Worker: routes, sessions, the store, the model's calls |
| `shared/` | Logic used by the Worker, the nightly and the pages; `shared/flows-page*.js` writes the HTML of Flows |
| `assets/js/`, `assets/css/` | What the browser runs; `flows-lux.js` and `flows-lux.css` are the kit of every Flows page |
| `scripts/flows-pipeline.mjs`, `scripts/flows-nightly/`, `scripts/flows-legs/` | The nightly and its legs |
| `courses/` | The Lab's lessons as text; `docs/lab-press.md` says how a course is written and pressed |
| `lab/`, `articles/`, `index.html`, `assets/js/films/` | The site outside Flows and its films |
| `wrangler.toml` | Bindings, schedules and every switch (`FLOWS_*`) |
| `schema.sql`, `migrations/` | The store |
| `tests/`, `tests/suites/` | One file a suite; run one with `node run.mjs --only <name>` from `tests/` |

Never edit a generated file: `assets/css/pages/`, any `*.bundle.js`, `docs/index.md`, `docs/file-map.md`, the text between `gen:` markers, or the Lab's payloads.

## Read next

| For | Read |
|---|---|
| What is live, open work, the owner's words | `docs/handoff.md` |
| The overhaul: design, instruments, decisions, branches | `docs/overhaul-2026-12.md` |
| How a part works: API, caching, sessions, rail, fixtures, tests | `docs/handbook.md` |
| Which file does what, and which suites hold it | `docs/file-map.md`, `docs/index.md` |
| Design: tokens, parts, rules | `docs/flows-light.md` |
| The Lab: how a lesson is written, checked and pressed | `docs/lab-press.md` |
| The films: how a picture is drawn, moved and touched | `docs/films.md` |
| Volatility curves and the surface | `docs/surface.md` |
| Formulas and their checks | `docs/math-audit.md` |
| The model: budget, prompts, measurements | `docs/neuron-ai.md` |
| The nightly and its gate | `docs/fire-and-forget.md` |
| Deploys, secrets, limits, incidents | `DEPLOY.md` |
