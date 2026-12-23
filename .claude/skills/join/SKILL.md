---
name: join
description: Bring a paused copy (a claude/wip branch) onto today's main without undoing newer work. Use when docs/work.json names a branch for the next piece, or when a branch is many releases old.
---

# Join a paused copy

A copy is one commit whose tree was often cut from an older main than its parent says. A plain merge would undo newer work, so give the merge its true base.

1. `git fetch -q origin main claude/wip/<name>`, then `node scripts/dev/join.mjs origin/claude/wip/<name>`. It finds the nearest main, leaves out what is only the state of the release before, sets version numbers and generated files to main's, merges, and lists what is new, changed, deleted and left to settle. It touches nothing yet.
2. **Read the list.** A deletion is suspect: main may have gained the file after the copy was cut. `git log --oneline -3 origin/main -- <file>` tells. A place that only takes lines of main away is suspect too: either the piece means it, or main repaired something the copy never had, and then main's lines go back. If the base looks wrong, name one with `--base <sha>`, and the state before it with `--older <sha>`.
3. Run it again with `--branch claude/<name> --dir <folder>`: the result stands in its own tree with the open conflicts marked.
4. **Settle by hand**, one file at a time. Main's newer behaviour stays, the piece's own part is added. Golden files are written again by their suite with `--write`, and what moved is read. `docs/modules.json` is merged row by row; read the rows it names.
5. `git grep -n '^<<<<<<< '` must be empty. Then `node scripts/dev/regen.mjs --all`.
6. Compare with the copy: `git diff --stat origin/claude/wip/<name> -- <the piece's own files>`. Every difference has a reason.
7. Read the whole piece once as a second reader: wrong figures, wrong words, what a member's data touches, both screens and the phone. Then ship it.
