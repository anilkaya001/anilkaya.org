---
name: piece
description: Plan and carry one piece of work. Use for an upgrade, a refinement or a fix before the first edit, and when a request is bigger than one pull request.
---

# A piece

One gain a reader can see or use, small enough for one pull request and one review.

1. **Name the kind.** Fix: something is wrong. Refinement: it works and could be better. Upgrade: something new. Upkeep: the skill `upkeep`.
2. **Look first.** A fix is reproduced by a failing check. A refinement is measured before it is touched. An upgrade is read end to end: what the site does today, which data it has.
3. **Cut.** Bigger than one pull request: `/flows-plan <goal>` with ultracode, else by hand. Each part has its own gain and proof. The riskiest seam goes first, behind a `FLOWS_*` switch set to `owner`.
4. **Write it into `docs/work.json`**: `id`, `title`, `done` (the check that proves it), `next` (the first step), `state`. Work the owner asked for goes in front.
5. **Check first.** Write the check, see it fail, then build the smallest whole thing on a branch from `origin/main`.
6. **Cover what nobody sees:** absent, partial, stale, closed market, weekend, holiday, new year, no rights, failed request, phone, wide screen. A date in a test is pinned, never today's.
7. **Prove:** `node run.mjs --affected` from `tests/`, the pictures with the skill `look`, then a second reading: `/flows-review` with ultracode, else your own diff as a stranger who wants it to fail.
8. **Ship** by `.claude/skills/ship/SKILL.md`. Small releases, often. Only then take the next piece.
