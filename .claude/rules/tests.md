---
paths:
  - "tests/**"
---

# Suites

- One suite: `node run.mjs --only <name>` from `tests/`. What a change touches: `node run.mjs --affected`. Pipe either through `tail -5`; on red, read that suite's own output.
- A suite is `tests/<name>.mjs` and one row in `tests/suites/<name>.json`.
- It plants wrong builds: take the real source, change one thing, and the checks must go red. An edit that no longer applies fails the suite.
- Fixtures are invented: tickers are `SY`, a letter and three digits. No row, headline or figure of production, not even clipped.
- Sources are read through `tests/lib/source-scan.mjs`, browsers opened through `launch()` in `tests/lib/browser.mjs`.
- A failure is real until it is explained. One that is only a time limit on a busy machine runs again alone, once. Never skip, loosen or delete a check to get green.
- Scratch files are `tests/zz-*.mjs` and are never committed.
