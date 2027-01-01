@AGENTS.md

# Only for a Claude session

- The brief is printed when a session starts, resumes or is compacted. Run it again only when something has changed.
- A rule in `.claude/rules/` loads when Read or Edit opens a file it covers, not through `cat` or `sed`. Open the first file of a part with Read.
- The procedures are skills: `piece`, `upkeep`, `ship`, `join`, `nightly`, `look`, `lab-course`. Call the skill and do not work the steps out again.
- The workflows are in `.claude/workflows/`. One added in this session is not known by name yet: run it by `scriptPath`.
- `scripts/dev/guard.mjs` refuses what this repository never does and says what to do instead. Do that, or leave it. Never reach the same end by another way.
- GitHub is `gh api` with REST addresses. `gh pr` and GraphQL are refused.
- Work for a set time, such as a deploy tonight, is one `send_later` to this session that names its commands. A scheduled task in a fresh session starts without the repository.
- Commit with the repository's own identity and end with the attribution lines the session gives you.
- Report in a few lines: what a reader gets, what is not done, what was not checked.
