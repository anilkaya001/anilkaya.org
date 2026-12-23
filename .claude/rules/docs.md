---
paths:
  - "docs/**"
  - "AGENTS.md"
  - "CLAUDE.md"
  - ".claude/**"
---

# Texts for the next reader

- `AGENTS.md` and `CLAUDE.md` are paid for in every call. A line stays only if an agent would act wrongly without it. `tests/agent-harness.mjs` holds the sizes.
- State goes into `docs/work.json`, a decision into `docs/handoff.md`, how a part works into `docs/handbook.md`, the reason of a change into its commit. Nothing is written in two places.
- A tracked file has a row in `docs/modules.json`; then `node scripts/gen-docs.mjs`.
- Say what is true now. History belongs to git and to `docs/archive/`.
- The provider is "the feed". No production figure, no name of a member, no address of a person.
