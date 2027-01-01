# Why the agent's texts are built this way

What an agent reads here was cut to what changes its actions. This page holds the evidence, the measurements and what is still unknown.

## Evidence

| Finding | What follows here |
|---|---|
| Files like `AGENTS.md` do not raise the rate of solved tasks in general and add over 20% to the cost; agents follow what they say; an overview of the repository does not help ([Gloaguen et al., 2026](https://arxiv.org/abs/2602.11988)). | No overview and no tree. Only rules an agent would otherwise break, and commands it could not guess. |
| In 10 repositories and 124 pull requests such a file went with 29% less time and 17% fewer output tokens ([2601.20404](https://arxiv.org/abs/2601.20404)). | The file stays, short. |
| With 500 instructions at once the best models follow 68%, and earlier ones better than later ones ([IFScale](https://arxiv.org/abs/2507.11538)). | How to work stands first. What belongs to one part of the site loads only with that part. |
| Hiding old tool output halves the cost and solves as much as summing it up ([The Complexity Trap](https://arxiv.org/abs/2508.21433)). | Tools print a verdict, not a log. Output is capped at 12,000 characters; the rest goes to a file. |
| Long work holds together with one feature at a time, a list in JSON, a progress file and git ([Anthropic, 2025](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)). | `docs/work.json` is the only state, one piece is being done, and it changes in the pull request that ships it. |
| A fresh context with a structured hand-over beats a long one, and a builder judges its own work too kindly ([Anthropic, 2026](https://www.anthropic.com/engineering/harness-design-long-running-apps)). | Start fresh after each release. Planted wrong builds, 24 shards and a second reading judge the work, not its author. |

## Measured on our own work

One session, 22 December 17:23 to 23 December 07:28 UTC, 197 calls, by `scripts/dev/usage.mjs` at the list price of the model:

- 50% of the cost was reading the conversation again, 37% writing it to the cache, 13% what the model wrote.
- The median call carried 470,000 tokens. Three calls after long pauses wrote 938,000 tokens to the cache again: written costs forty times read.
- The largest tenth of the tool results held 56% of all their text.
- A handbook of 346 KB that an old branch still carried was about 95,000 tokens in every call.

So the bill is the number of calls times the length of the conversation, plus every pause over an hour. That is why commands are batched, nothing is polled, and a session ends when its piece is live.

| Question | Before | Now |
|---|---|---|
| What every call carries | 9,384 bytes, without the state | 5,700 bytes, and the state in a brief of 2,500 |
| What is in flight, what is next | 123,765 bytes, the hand-off | in the brief |
| Which suites hold a file | 1.4 MB, the index | under 1 KB, `where.mjs` |
| Why the checks are red | about 70 KB a job | under 1 KB, `red.mjs` |
| A page at three sizes | three pictures and a script of one's own | one picture and three lines, `look.mjs` |
| What a paused copy changes | 1,200 files | 34 files, six to settle, `join.mjs` |

## Enforced, not asked

`.claude/settings.json` leaves workflows on for the owner's ultracode, caps output, prints the brief at every start and runs `scripts/dev/guard.mjs` before each command. The guard refuses the feed, the feed's key, writes to production, pushes to `main`, plain force-pushes and printing the giant files. Replayed on 324 real commands it refused none; its first version refused two that were harmless, and both are now in the test. `tests/agent-harness.mjs` holds the sizes, the names, the guard's table and the plan, each with planted wrong builds.

## Workflows that end

`.claude/workflows/` holds one pass for each question about Flows: at most five readers and one skeptic, read-only, no loop in the script. `tests/agent-workflows.mjs` runs each against fake agents and fails one that loops, grows with its findings, starts more than six agents or hides a part that went unread. The brief adds an upkeep line, so maintenance is seen before new work.

## Not known

Whether tasks are solved more often with these texts was not measured: that needs the same tasks run with and without them. The saving is computed from the parts above, not from a second session. After each release run `node scripts/dev/usage.mjs` and add a line here if the picture changes.
