@AGENTS.md

# For a Claude session

AGENTS.md above is the state and the rules, one source for every agent. Keep it short, and add here only what a Claude session alone needs.

- **Start.** Run `git fetch origin` and read `origin/main`: this checkout can be days old. Work in a worktree of your own, cut from `origin/main`.
- **Handoff.** Read "In flight" above, then the top of `docs/handoff.md`. When you finish a piece of work, change both.
- **GitHub.** Use `gh api` with REST addresses. `gh pr` and the other GraphQL commands are refused in the cloud sandbox.
- **Agents.** Workflows are allowed. A brief names the tree, the branch, the files that belong to the agent, the checks and the hour of hand-in: an agent has not read this chat.
- **Sandbox.** Browser suites need `PLAYWRIGHT_BROWSERS_PATH`, suites that start the Worker need `FLOWS_TEST_SANDBOX=1`. A suite that fails only on a time limit while the machine is busy is run again on a GitHub runner.
- **Look.** Open every picture you call right, at 2560 x 1440, 1440 x 900 and 390 x 844.
- **Commits.** Use the repository's own identity, and end with the attribution lines the session gives you.
- **Report.** Say what a reader gets, what is not done and what was not checked.
