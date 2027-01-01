---
name: upkeep
description: Keep the site served and the repository clean. Use when the brief prints an upkeep line, a red main, a failed night or a site behind main.
---

# Upkeep

It comes before new work. One cause, one small pull request.

1. **Main is red:** `node scripts/dev/red.mjs <sha>`, fix the cause, ship. Nothing merges over a red main.
2. **The site is behind main:** deploy in the window (skill `ship`), or write it into `checks` of `docs/work.json` and send one `send_later`.
3. **A scheduled run failed:** for the night the skill `nightly`; else read the failed job's log. A stored row is never repaired by hand.
4. **Health is not ok:** `curl -s https://anilkaya.org/api/health`, then the incident and rollback sections of `DEPLOY.md`.
5. **Older pull requests:** a dependency bump with green checks is merged, a red one is fixed or closed with the reason. A branch whose work is on main is closed with a line saying where.
6. **The calendar** warns a year before its end: `tests/gen-calendar-fixtures.py` writes the next years, `shared/flows-calendar.js` grows with it, in one release.
7. **The tree:** `git status` is empty, `node scripts/dev/worktrees.mjs` shows nothing stale, scratch lives in the scratchpad or `tests/zz-*`.
8. **A check is due** in `docs/work.json`: do it, then take it off the list.
