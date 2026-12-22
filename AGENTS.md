# anilkaya.org: read this first

One Cloudflare Worker serves three things:

- **Flows** (`/flows/`): an options terminal for signed-in members.
- **The Econometrics Lab** (`/lab/`): courses that run real Python in the browser.
- The front page and Articles.

It is plain HTML, CSS and JavaScript, with no framework. D1 is the store, one Durable Object carries the live rail and Workers AI is the model. A nightly run on GitHub Actions reads the feed and fills the store.

This file is the short version and stays under 130 lines. The long one is `docs/handbook.md`.

## Where we stand

<!-- gen:state -->
Newest release here: **2.79.0** (2026-12-22). Every volatility curve passes inside its quotes and is drawn with them, the right to exercise early is priced, and a finger pulls any sheet shut.

- 2.78.0 (2026-12-22): The odds on every name's chart, the Screener over every name and measure, the Field, and the mark without its box.
- 2.77.1 (2026-12-22): Each page is sent one stylesheet holding only the rules it can use, and every change of page is carried.
- 2.77.0 (2026-12-22): Every page of Flows rebuilt in one design, for every member, on the desktop and the phone.
- 2.76.0 (2026-12-22): The Neuron's market brief says what the day did, what stands out and what is next.
- 2.75.0 (2026-12-22): The Neuron makes one argument about a name and opens its live note with what changed; companies and headlines read plainly.

421 test suites, 12 courses with 365 lessons.
<!-- /gen:state -->

What is live can be older than `main`, because a weekday deploy waits for 21:35 UTC. Ask the site: `curl -s https://anilkaya.org/flows/about/ | grep -o 'Release [0-9.]*'`.

### In flight, 2026-12-22

| Work | State | Copy on the remote |
|---|---|---|
| Release 2.80.0, Draw your view: bend the market's odds and see what your view is worth | Ready. Goes out next. | `claude/wip/ov-draw` |
| Release 2.81.0, the whole site outside Flows in the new design, each course opening with a film | Joined. Three fresh readers' findings are being repaired. | `claude/wip/ov-site` |
| The Lab, second edition: twelve courses written again and extended, four new ones | An author and a referee each. Goes out in slices, old lessons first. | `claude/wip/lab-<course>`, `claude/wip/lab-press` |
| One bar for search and questions, the Book, Days like this one, the judge of headlines | Built and checked. Being joined into one tree. | `claude/wip/ov-neuron`, `ov-book`, `ov-days`, `ov-judge` |
| Hedging map, the argued market reading, standing questions | Built. They join after the row above. | `claude/wip/ov-market-read`, `ov-stand` |
| The Workspace and Play a name | Being built. | None yet |

Due next: everything merged is deployed at 21:36 UTC on 22 December, before the nightly of 22:30 UTC. That nightly writes the first quoted curves, the Field's map and the Screener's second table. Read them back the next morning.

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
| `lab/`, `articles/`, `index.html` | The site outside Flows |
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
| Volatility curves and the surface | `docs/surface.md` |
| Formulas and their checks | `docs/math-audit.md` |
| The model: budget, prompts, measurements | `docs/neuron-ai.md` |
| The nightly and its gate | `docs/fire-and-forget.md` |
| Deploys, secrets, limits, incidents | `DEPLOY.md` |
