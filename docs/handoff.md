# Handoff

What is live, what is in flight and what comes next. A session reads this first and rewrites it in every pull request, so a restart loses nothing. The owner's standing rules are in `AGENTS.md`; the audit, the order of work and the decisions taken on the owner's behalf are in `docs/programme-2026-12.md`.

Last written: 2026-12-05, with release 2.6.0.

## Live

| Release | What a reader gets |
|---|---|
| 2.6.0 | Fire & Forget shows what it measured: a calibration line on each house wire and a summary on the Digest, a held mark and Calibration on Wires, next-day open interest and the scale of a z on an Inbox hit, the intraday archive on the owner's Status page. |
| 2.5.0 | Flows design 2 for the owner: `FLOWS_DESIGN = "owner"` in `wrangler.toml`. An owner sees every listed page in the Flows 2 language; a member keeps the current design. |
| 2.4.1 | Fire & Forget keeps an intraday archive (`ff_arch`). |
| 2.4.0 | Fire & Forget measures each house wire against its false-alarm budget; the nightly writes a calibration. |

Fire & Forget runs in shadow (`FF_MODE = "shadow"`): hits are evaluated and stored as held, none is delivered. The live passes run on the Worker (`FLOWS_LIVE_MODE = "worker"`); rolling back is that one word set to `actions` and a deploy.

## In flight

Every branch below is on the remote. A `claude/wip/<branch>` ref is a snapshot of a working tree, uncommitted work included; restore one with `git fetch origin claude/wip/<branch>` and `git worktree add <dir> FETCH_HEAD`.

| Work | Branch | State | Next step |
|---|---|---|---|
| Data backbone: one complete write a night of each name's detail payload, Oracle rows retired with their names, the brief measured in bytes | `claude/wip/backbone` | Built; pipeline contract, simulator, kill matrix and golden emit pass locally. | Take main, write the programme record, cut a performance release, land before the nightly of Monday 2026-12-07. Proof: the door's ring holds no `regression` finding the night after. |
| A planted build that no longer applies fails its suite | `claude/wip/plant-guard` | The shared loader refuses a stale plant; 78 suites that load plants through it pass with the guard on. | Audit the suites that plant builds by their own means, then open a tests-only pull request. |
| Performance lab: the real Worker served over loopback to a throttled Chromium, D1 round trips counted per page | `claude/wip/perf` | The world builds and serves every page (575 of 575 emitted keys ingested through the Worker's own door). | Write the browser driver and the report, measure every page, fix the top costs (the wires health read is the first: seven store round trips cold). |
| Design 2, further passes: the last four surfaces (Strategy, Premium desk, the Flows 404, a refused sign-in), G2 corners everywhere, glass by Snell and Fresnel, a ground composed in linear light | `claude/flows-design`, draft pull request 356, snapshot `claude/wip/flows-design` | One agent in repeated passes; pass 1 is what release 2.5.0 shipped. | Review each pass, land it as its own release, then set `FLOWS_DESIGN = "2"` for every member. The suites that boot the local Worker sign in as an owner and are pinned to the current design (`FLOWS_DESIGN:1` in `tests/worker-server.mjs`); move them to the new design in the change that sets `2`. |

## Not started

- Fire & Forget acceptance suite (the fifteen checks the contract lists), then `FF_MODE = "on"` once a calibration is live and inside its budget.
- The ingest door's enforce mode, built and tested; the shipped value stays `warn` until the ring is clean.
- The final report: a status table of every deliverable, the decisions, the limits with their causes, the commands that reproduce each check, and the next three changes.

## Checks that must be made at a set time

| When (UTC) | What | If it fails |
|---|---|---|
| Monday 2026-12-07, 14:40 | The first live passes run by the Worker write their keys, and the first `ff_arch` rows appear. | After twenty minutes of failed passes set `FLOWS_LIVE_MODE = "actions"` and deploy. |
| Monday 2026-12-07, 23:30 | The first nightly after the cutover landed, wrote a calibration and left no `regression` finding in the door's ring. | If no run started, dispatch `flows-pipeline.yml` once. |

## How work is kept

- Release 2.5.0 was merged with a merge commit, not a squash, because the design branch goes on: a squash would cut it from main's history and turn every later pass into a file-by-file conflict. `git log --first-parent main` is still one commit a release. Every other release is a squash.

- A working tree is snapshotted to `claude/wip/<branch>` after each milestone and before a long wait. The snapshot is built from a temporary index, so it never touches the tree it copies.
- Production payloads pulled for review stay outside the repository and are never committed.
- `scripts/deploy.mjs` deploys only when the checkout is `origin/main` and the `test` check on that commit succeeded.
