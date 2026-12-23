---
name: ship
description: Take a finished piece live on anilkaya.org. Release number, generated files, checks, pull request, merge, deploy and reading the live site back. Use when a piece is built and its suites pass, or when main is ahead of the site.
---

# Ship a piece

Everything goes through one pull request from your own branch. A change that serves nothing new, such as a document or a tool, skips steps 2, 3 and 8 to 10.

1. **Bring main in.** `git fetch -q origin main && git merge -q origin/main`. If it stops at a generated file, take either side; step 4 writes it again.
2. **Name the release.** `node scripts/release.mjs feature "<what a reader gets>"` for something a reader sees, `performance` for speed or corrected data.
3. **Version the assets** once, if anything under `assets/` changed: `node scripts/bump-assets.mjs`.
4. **Write the generated files.** `node scripts/dev/regen.mjs`. It adds new files to git, runs the generators in their order and says what moved. A release also moves the About page: from `tests/`, `node --disable-warning=ExperimentalWarning flows-pos-route.mjs --write <tree> <branch>` writes its fixture.
5. **Prove it.** `node scripts/prepush.mjs 2>&1 | tail -25`, then `node contracts.mjs` and `node run-contract.mjs` from `tests/`, the two gates it leaves out, and the browser suites it names, a few at a time. Look at the pages with the skill `look`.
6. **Hand over.** Bring `docs/work.json` up to date: this piece leaves the list, the next one stands first with its next step. A new rule or decision goes into `docs/handoff.md`.
7. **Open a draft.** Read `git diff --stat origin/main` and then the diff itself. Commit, push, and:
   ```bash
   gh api repos/anilkaya001/anilkaya.org/pulls -f title="Release X.Y.Z: <what a reader gets>" -f head="$(git branch --show-current)" -f base=main -F draft=true -F body=@body.md --jq '.number'
   ```
   Then wait once, in the background: `node scripts/dev/pr-wait.mjs <full head sha>`. Checks take 10 to 20 minutes. If red: `node scripts/dev/red.mjs <number>`, find the cause, run that suite here, push once.
8. **Merge.** `node scripts/dev/ship.mjs merge <number> <full head sha>`. It refuses a red or moved head.
9. **Deploy.** From a tree that is `origin/main`: `git fetch -q origin main && git switch -q --detach origin/main && node scripts/dev/ship.mjs deploy`. It is closed on weekdays from 12:00 to 21:35 UTC, within 15 minutes of the last deploy and while main is red. If it is closed, write the deploy into `checks` of `docs/work.json` and leave it to a `send_later` at 21:37 UTC.
10. **Read it back.** The tool compares release, assets and health with the live site. Open what readers can see without an account. Say in one line what is live, and what you could not see.
11. **Cut the next branch** from `origin/main`.

A merge starts no deploy by itself. A migration adds and never removes: the Worker creates a table on first use.
