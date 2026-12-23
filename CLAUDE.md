@AGENTS.md

# Only for a Claude session

- The brief is printed when a session starts, resumes or is compacted. Run it again only when something has changed.
- A rule in `.claude/rules/` loads when Read or Edit opens a file it covers, not through `cat` or `sed`. Open the first file of a part with Read.
- The procedures are skills: `ship`, `join`, `nightly`, `look`, `lab-course`. Call the skill and do not work the steps out again.
- `scripts/dev/guard.mjs` refuses what this repository never does and says what to do instead. Do that, or leave it. Never reach the same end by another way.
- GitHub is `gh api` with REST addresses. `gh pr` and GraphQL are refused.
- Work for a set time, such as a deploy tonight, is a scheduled task with its own short prompt in a fresh session. It is not a wake-up of a long one.
- Commit with the repository's own identity and end with the attribution lines the session gives you.
- Report in a few lines: what a reader gets, what is not done, what was not checked.
