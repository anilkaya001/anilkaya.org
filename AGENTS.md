# anilkaya.org

One Cloudflare Worker serves **Flows** (`/flows/`, an options terminal for members), the **Econometrics Lab** (`/lab/`, courses that run Python in the browser), the front page and Articles. Plain HTML, CSS and JavaScript, no framework. A nightly run on GitHub Actions fills the store.

## A session

1. **Brief.** `node scripts/dev/brief.mjs` says what is live, what is broken, what is due and what comes next. Bring `origin/main` in before you read code: a checkout can be days old.
2. **Upkeep first.** A red `main`, a failed night or a site behind `main` comes before new work: `.claude/skills/upkeep/SKILL.md`.
3. **One piece.** What the owner asks now, else the first open piece of `docs/work.json`. Carry it until a reader has it.

## A piece of work

One gain a reader can see or use, one pull request, one review. Bigger is cut first: `.claude/skills/piece/SKILL.md`.

1. **Plan** before the first edit: what the reader gets, which check proves it, which files, what could break.
2. **Find, then read.** `node scripts/dev/where.mjs <file or words>` says what a file does and which suites hold it. Read the part you need.
3. **Build** the smallest whole thing on a branch cut from `origin/main`. A fix starts from a check that fails.
4. **Cover what nobody checks by hand:** absent, stale, closed market, holiday, new year, no rights, failed request, phone and wide screen.
5. **Prove.** Its suites, `node tests/look.mjs /flows/market/`, then your diff as a stranger who wants it to fail.
6. **Ship** by `.claude/skills/ship/SKILL.md`, to the live site. Small releases, often.
7. **Hand over** in the same pull request: bring `docs/work.json` up to date. The next session knows nothing else.

## Workflows

Run one only when the owner asks or turns ultracode on. Each is one bounded pass: none loops, none fixes, and a finding becomes a piece. `/flows-figures` numbers · `/flows-states` unseen states · `/flows-motion` movement · `/flows-screens` every screen size · `/flows-server` Worker and night · `/flows-plan` cutting an upgrade · `/flows-review` a change before it ships.

## The owner's rules

- **Decide and ship.** Do not ask. Decide, write the decision down, ship, and say in one line what is live.
- **Honest data.** An absent value is an em dash with its reason, never a zero and never a guess. Nothing is called passing unless it was run and seen.
- **Stillness.** New data moves only what changed: no jump, no flash, no replayed entrance.
- **Words.** The data provider is "the feed"; its name is never written. A reader never sees the word "tape". Times are in TRT. A sentence on a screen has at most 14 words, in the Lab 26. A person whose pronouns are unknown is "they".
- **Design.** One language, `docs/flows-light.md`: a dark room, clear glass, and data as the only light. Every page is made for 2560 x 1440 and for a phone. Corners are curvature-continuous, glass follows optics. Snow falls in Flows only. Home keeps the owner's bento.
- **Code.** No comments in any source file; the reason goes into the commit. Small modules with pure leaves. Every convention is named and tested, and every suite plants wrong builds that must fail.
- **Cost.** Five dollars a month, on Cloudflare wherever it can do the job. At most 30,000 neurons a day. No job runs longer than ten hours.
- **Nothing is lost.** Unfinished work goes to `claude/wip/<branch>` after each milestone, as one commit on `main`.

## Never

- Call the feed's API or its hosted tool server, or read its key.
- Write to the production store by hand. It is only read.
- Commit, push or log a stored figure, headline or screenshot of production: this repository is public. Fixtures are invented, with tickers like `SYA101`.
- Print, store or commit a secret, or send a member's list, position or question to a model or a log.
- Merge with a red check, push to `main`, loosen a test to pass it, or rewrite a branch you did not cut.
- Edit a generated file: `assets/css/pages/`, any `*.bundle.js`, `docs/index.md`, `docs/file-map.md`, text between `gen:` markers, the Lab's payloads. Change the source and run `node scripts/dev/regen.mjs`.

## A clean tree

A turn ends committed and pushed, or with nothing changed. Scratch lives in the scratchpad or `tests/zz-*.mjs`. A new file gets its row in `docs/modules.json`.

## Spend few tokens

Every call reads the whole conversation again. Batch commands and print the answer, not the log. Never poll: `node scripts/dev/pr-wait.mjs <sha>` waits, `node scripts/dev/red.mjs <pull request>` prints only what failed. Read a document by section: `node scripts/dev/doc.mjs <document> "<heading>"`; ask the file map and the index through `where.mjs`. Hand over before a pause of an hour, and start fresh when a piece is live.

## Read when you need it

| For | Read |
|---|---|
| Release, checks, merge, deploy | `.claude/skills/ship/SKILL.md` |
| Joining a paused copy | `.claude/skills/join/SKILL.md` |
| Whether last night's run landed | `.claude/skills/nightly/SKILL.md` |
| Judging a page | `.claude/skills/look/SKILL.md` |
| A course of the Lab | `.claude/skills/lab-course/SKILL.md` |
| The rules of one part of the site | the file in `.claude/rules/` whose `paths` fit |
| The owner's wishes, the decisions | `docs/handoff.md` |
| How a part works | `docs/handbook.md`, by section |
| Deploys, secrets, limits, incidents | `DEPLOY.md`, by section |
| Why this file is as it is | `docs/harness.md` |
