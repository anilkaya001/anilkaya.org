# The press of the Econometrics Lab

How a course is written, checked and turned into what a page loads. The source is text under `courses/`; everything under `assets/` and `shared/` that a course needs is generated from it and never edited by hand.

## The files of a course

| File | Holds | Written by |
|---|---|---|
| `courses/<course>/course.md` | `slug`, `number`, `title`, `short`, `level`, `blurb`, `tags`, `needs`, `image` (the share picture), then the outcomes as a list | an author |
| `courses/<course>/<NN>-<module>.md` | one module, its stages in order; `NN` is its place | an author |
| `courses/<course>/skills.md` | every skill and its three questions | an author |
| `courses/<course>/refs.md` | every work cited, `key \| authors \| year \| title \| where \| doi` | an author |
| `courses/<course>/maths.json` | every formula, set once: outlines, size, baseline, spoken words | the check |
| `courses/<course>/proof.json` | what the Python printed, its time, a hash of the code, the references that were looked up | the check |
| `courses/<course>/first.json` | the first result of every lesson whose Python a reader runs: its words, its figure's caption, sizes and weights, a hash of the code | `first.mjs` |

All seven are committed, and so are the pictures under `assets/data/courses/<course>/first/` that belong to `first.json`. `courses/` is never served (`/courses/` in `.assetsignore`, tied to the root, because the payloads stand under `assets/data/courses/`).

## The four commands

```bash
node scripts/lab/check.mjs <course> [module]          # grammar, ids, skills, formulas, words: under a second
node scripts/lab/check.mjs <course> [module] --run    # and the Python that changed since proof.json (--all: every block)
node scripts/lab/check.mjs <course> --refs            # and the references that changed, at OpenAlex
node scripts/lab/first.mjs <course> [part of an id]   # the first result of every lesson whose code changed (--all: of every lesson)
node scripts/generate-course-payloads.mjs             # payloads, catalogues, banks, Worker manifests, sitemap, the Lab's page, the site's lists
```

- `--run` and `first.mjs` need the lab's own Python: `LAB_PYTHON` names a folder with the full Pyodide 0.26.4 distribution. `node scripts/lab/fetch-python.mjs <folder>` brings what the lab uses of it, 144 MB held to its published hashes, and `LAB_PYTHON=<folder>` is all that is left to set. CI has none, and needs none: it holds `proof.json` and `first.json` against the code.
- A new formula needs the typesetter once: `npm ci --prefix scripts/lab/typeset`. Its result is committed in `maths.json`, so neither CI nor production installs it, and the generator refuses a formula that is not in the file. When the setter changes (`BY` in `scripts/lab/maths-file.mjs`) the next check sets every formula of the course again.
- After the generator run `node scripts/gen-docs.mjs`, because the handbook counts the courses too. `node scripts/generate-course-payloads.mjs --check` writes nothing and exits 1 on drift.
- The check fails when it could not do what it was asked: `--run` without `LAB_PYTHON`, or a new formula without the typesetter. A stage with a mistake in its python waits, the others run.
- If a merge stops at `maths.json` or `proof.json`, leave the file as git left it and run the check: it puts both sides together, keeps for every lesson the run of the code that stands, and writes the file whole. `first.mjs` does the same for `first.json`, and starts Python only for what neither side holds. If a merge stops at a generated file, take either side and run the generator.

## What never changes

A learner's progress is stored by the place of a stage in its course, and points are paid once.

- A stage keeps its id, type, place, module and points for ever. `scripts/lab/moved.json` holds the 365 lessons of the first edition to this, with a hash of their words; `scripts/lab/moved.mjs` reads it.
- New stages stand only in new modules, and new modules only at the end of a course. New courses take the next number.
- Words, titles, code, choices, answers, skills, minutes and level are free. A lesson whose words are still the old ones is "owed": the check counts it and asks nothing else of it. The first edit puts it under every rule below.

A few old lessons are driven by the browser suite and must keep one property each: `ols-line-02` estimates with statsmodels and draws a figure; `foundations-probability-lab` draws a figure; the starter and tests of `foundations-probability-challenge` import NumPy alone; `iv2sls-2sls-07` accepts two answers or more; one numeric question on the site has a negative answer; the ten checkpoint questions keep their `variant:` line, under which old answers of readers are stored.

## A module

```
---
course: iv2sls
module: iv2sls-weak
title: 5 · Weak instruments
summary: What the first stage must carry before the second can be believed.
---

=== read | iv2sls-weak-idea | An instrument that barely moves anything
skills: iv2sls.weak-instrument-diagnostics
minutes: 9
level: advanced
figure: iv2sls/weak

The body, in Markdown.
```

A stage begins with `=== type | id | title`. Its settings follow, up to the first empty line: `skills` (one or two ids of this course; the first is the star the lesson leads to), `minutes` (1 to 35), `level` (`core`, `applied`, `advanced`; `core` when it is left out), `figure` (`<film>/<picture>`, a picture the reader can touch), `points` (only to override). The settings at the top of a file, and the short lines of a skill, are plain words without marks or formulas.

| Type | Body |
|---|---|
| `read` | Markdown with at least one `statement` block and one of `example`, `pitfall`, `practice`; 500 to 1,000 words |
| `code` | the words before the block are its note; one `python` block; the words after it are shown once it has run |
| `interactive` | the same, with `param: name \| label \| 0 to 1 by 0.02 \| 0.6` among the settings and `{{name}}` in the code |
| `codechallenge` | the task, then blocks `python starter`, `python tests`, `python solution`, one to three `hint:`, one `success:` |
| `quiz`, `multi` | the prompt, then `- [x] choice :: reason` and `- [ ] choice :: reason`, then `hint:` and `explain:` |
| `truefalse` | the claim, `answer: true` or `false`, `hint:`, `explain:` |
| `numeric` | the question, `answer:`, `tol:` or `rtol:`, `unit:`, and a `python check` block that ends in `answer = ...` |
| `fillblank` | a prompt with one `___`, `accept: a \| b \| c`; `lead:` is a line above it |
| `case` | a situation with a table or output, then two or more `step:` with choices and `explain:` |
| `match` | four to six lines `left => right`, each right side belonging to one left only |

A `python check` block may stand in any stage, but not under a question of a skill, where nothing runs it. The reader never sees it; it asserts the numbers the words claim, and in a `code` stage it can use the code's variables. A `text` block holds printed output.

`heading:`, `variant:`, `::: callout` and `::: lead` are forms of the first edition and pass only there.

## Markdown, a small part of it

Quotes and apostrophes are typed straight and set as a printer sets them (`curled` in `scripts/lab/compose.mjs`); a prime after one letter (`X'X`, `y'`) and code stay as typed. Paragraphs; `## ` and `### `; `**bold**`, `*slanted*`, `` `code` ``; lists with `- ` or `1. `; tables with `|`; links to `/lab/<address>/`, to one lesson with `/lab/<address>/#<stage-id>` (the generator finds its place), to pages of this site and to https addresses. `\$`, `\*`, `\[`, `\_`, `\|` are themselves. What other Markdown or LaTeX would take, and this page would print as typed, is refused with what to write instead: HTML, its comments and `&nbsp;`, `*` or `+` for a list, `1)`, a table without its outer `|`, `![ ]`, footnotes, `~~`, `(@key)`, `\(x\)`, `\eqref`, `\cite`.

`$...$` is maths in a line, a paragraph between `$$` lines a displayed formula; a per cent sign in either is `\%`, because TeX takes `%` for a comment and drops what follows; `$$ {#eq:wald}` numbers it and `[eq:wald]` refers to it; `[@andersonrubin1949]` cites a row of `refs.md`.

Blocks open with `::: kind Title` and close with `:::`: `statement`, `example`, `pitfall`, `practice` stand open; `proof` and `aside` are folded.

Macros: `\E \P \Var \Cov \Corr \plim \argmin \argmax \tr \rank \diag \sign \se \vec \indep \R \N \iid \dto \pto \1 \ind{} \abs{} \norm{}`. Transpose is a prime. A question, a choice, a hint or a label keeps to maths that a line of plain text can carry, because the review pages also show it as text: `$\hat\beta$`, `$x^2$`, `$1/\sqrt{n}$`.

## Skills

```
=== skill | iv2sls.anderson-rubin | Anderson–Rubin inference
practice: ...
diagnostic: ...
risk: ...
after: iv2sls.weak-instrument-diagnostics

--- v1
the question in quiz form
--- v2
--- v3
```

`after:` names what a skill rests on when that is not the skill before it; the first skill of a course that needs another course must have it. A skill without questions of its own is asked the generated three until somebody writes them.

## The rules the check holds

- Sentences of at most 26 words; titles, labels, hints and choices 14 where they can. No "we", no exclamation mark, no em dash in new text, none of the words in `BANNED` (`scripts/lab/words.mjs`), British spelling, a true minus.
- Every choice has its reason. Every number a question asks for is computed by a check block. A challenge's solution passes its tests and its starter does not. A slider runs at both ends and in the middle, two sliders in all four corners as well, and three or more all at their left ends and all at their right.
- Python: at most 76 characters a line, two seconds a block, random numbers from a seeded `default_rng`, no `plt.show()`; numpy 1.26, scipy 1.12, pandas 2.2, statsmodels 0.14.2, matplotlib 3.5.2 and nothing else: no `input()`, no address. A block prints at most 60 lines and 6,000 characters and draws at most one figure, at every end of its sliders, and never falls silent there. The two seconds are those of the processor, so a busy machine does not count against the code; only the stop at 40 seconds is the clock's. `nan`, a warning of Python and a figure above 600 KB are told as a note.
- Python that stands in a `read` is only shown: it keeps to 76 characters, and the check says that nothing runs it.
- The page draws a figure as lines in its own type and colours. Where it could not, it would show pixels, and the check refuses the figure with Python's reason; it tries the ends of every slider too.
- A displayed formula fits a phone at 72 % of its size or is broken with `aligned`. A formula in a line of text is told from 20 em on, where a phone begins to shrink it, and refused from 28 em on, where it would stand under 12 px. A title is plain words: it also stands in lists and in the tab.
- What a formula says aloud comes from the speech engine and then from `scripts/lab/spoken.mjs`, a small table that turns "normal triangle y" into "cap Delta y". It is applied whenever `maths.json` is read, so a new row needs nothing to be set again.
- Every reference that is cited is listed, every one listed is cited, and each DOI was looked up: title and year are compared, a retracted work is refused.

The check also counts how the right answers stand: when they are the longest choice in more than half of a course's questions, or stand in one place in 45 % of them, it says so and names the five worst.

What stops a commit is printed as `file:line: reason`. "Could be better" is advice, "note" is for information, "owed" counts the old lessons.

## The first result

Python is fifteen megabytes and starts in five to twenty seconds. So a lesson brings the result of its own code with it, worked out by the same Python: what the code prints, and the figure it draws. It stands there when the lesson opens, and a run replaces it in the same place.

- **Which lessons.** Every `code` and every `interactive` lesson, at the first place of its sliders. A challenge has none, because it would give the answer away, and a case runs no Python.
- **The question first.** Where a lesson has words after its run, the result and those words wait: the reader writes a guess, or presses Look or Run, and sees both at once. So end the words before the code with the question. Who has finished the lesson is not asked again.
- **The figure** is drawn on sheets of a fixed size, `SHEETS` in `scripts/lab/first-file.mjs`: 360, 500 and 760 wide for code, and for sliders 360, two about 800 and two about 1,200, one of each pair flat and one high. The page takes the one nearest to its place, the highest that ends above the foot of the page, and asks a run for the same sheet, so the first result and the run are one picture in one box. `scripts/lab/figure.mjs` writes Python's SVG a fifth as long, with no line moved by more than a twentieth of a pixel and no word by more than a two-thousandth.
- **The sliders** have up to nine pictures each, at both ends and between them, kept as the lines in which they differ from the first one. Where they weigh more than `AIM` (24 KB) there are five or three, and over `MOST` (60 KB) none. While the reader drags, the page shows the nearest one with its own numbers, says so, and starts Python; the live figure takes over at the values the sliders have by then.
- **Nothing old.** A first result carries a hash of the code, the sliders and the page's own look (`SETUP` in `lab-core.js`). `node scripts/generate-course-payloads.mjs` stops when one is missing or older than its lesson, names the file and the line, and says which command makes it. `--owed` writes the site without them, for a look at the page before they are made; it does not pass the tests.
- **What stops the maker.** Two runs that differ: the random numbers have no seed, and it prints both lines. Code that prints other numbers than when it was checked, that stops at a place of a slider, that draws two figures, or whose figure the page could only show as pixels.
- **Room.** Words stand in the module's file. When a module would be heavier than `MODULE_CAP` they step aside into a file of their own, longest first, and the page keeps their lines free.
- When the shape of the stored pictures changes, raise `LOOK` in `first-file.mjs`: every first result is then old, and has to be made again.
- The crawlable page of a course holds the first figure of each module inside `<noscript>`, with a sentence of what it shows.

## What the generator writes

From `courses/`, `scripts/lab/paths.json` (the guided paths) and the browser scripts it bundles: the payload of every module, manifests, whole-course files, `skill-graph.json`, both question banks, `course-catalog.js`, `skill-catalog.js`, `skill-notes.js`, `stage-catalog.js`, `review-catalog.js`, `lab-suite.bundle.js`, the five Worker manifests under `shared/`, the words of first results that stand beside their module, new courses in `sitemap.xml`, `lab/index.html` through `scripts/build-lab-home.mjs`, and `articles/index.html` and `404.html` through `scripts/build-site-lists.mjs`. No total is written down anywhere: pages, catalogues and tests count, and the tests keep a floor.

- A module's file holds its stages, `glyphs` (the outlines its formulas draw with, `{ id: path }`) and `refs` (numbered in the order they are cited). At most `MODULE_CAP` bytes compressed; the author's check says so when a module comes near.
- A field that carries typeset maths has a twin with `Html` behind its name (`promptHtml`, `choicesHtml`, `whyHtml`, `hintHtml`, `explainHtml`, ...). The plain field is always there, with the maths in Unicode.
- A question bank over `BANK_CAP` bytes compressed becomes `{ schemaVersion, courses }` with one file a course under `assets/data/<name>-bank/`.
- `skill-catalog.js` holds the id, the course, the order and the title of every skill, and every page of the Lab brings it. The `practice` and `diagnostic` lines stand in `skill-notes.js`, two columns in the order of the catalogue. Only the Lab's front page shows and searches them: it asks for the file once its first picture is drawn, or when a reader chooses a star or opens a search. `risk` goes into the questions of the challenge and into no script.
- In the catalogue, `ways` and `times` are one digit of base 36 a lesson: the order of the skill it leads to, and its minutes.

## A new course

Make the folder with `course.md` (the next free `number`, a new `slug`, `needs` for its prerequisites), `skills.md`, `refs.md` and `01-<module>.md`, run the check until it is silent, then the generator. Give it a place in the guided paths (`scripts/lab/paths.json`), a short name in `COURSES` of `scripts/build-site-lists.mjs` and its share picture under `assets/img/`. `tests/lab-source.mjs` proves on a made-up course that this is enough for the catalogue, the sitemap, the Lab's page, the Worker's page and redirects, and the progress API, and that an old learner's progress and points do not move.
