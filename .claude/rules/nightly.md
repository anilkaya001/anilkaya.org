---
paths:
  - "scripts/flows-*.mjs"
  - "scripts/flows-legs/**"
  - "scripts/flows-nightly/**"
  - ".github/workflows/flows-*.yml"
---

# The nightly and its legs

- Only the workflows on GitHub read the feed. Here you work against the fakes in `scripts/flows-legs/*-fake.mjs`; a fake marks the process, and a marked process cannot publish.
- A read that failed is absent, and its stage records why. A gate withholds a value that fails its checks. Nothing is repaired by a guess and nothing is a silent gap.
- A leg is a pure module that is given its reads, a section that calls it, and a suite with planted wrong builds.
- Reads are spent by priority and paced to the feed's limit: `docs/fire-and-forget.md`. A new read names its cost in calls a night.
- A stored payload has a byte cap, a version and a validator at the ingest door.
- The night starts at 22:30 UTC. Merge what it needs before, and read it back after with the skill `nightly`.
