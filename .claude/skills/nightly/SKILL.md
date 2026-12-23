---
name: nightly
description: Read whether last night's run of Flows landed, from the store and read only. Use in the morning after a release that changed the nightly, or when a page shows an old session.
---

# Read a night back

The run starts at 22:30 UTC and ends near 00:00. The brief prints when the last one ended and how. The store is the D1 database `iewt`; its id stands in `wrangler.toml`. Read it with the Cloudflare tool, only with `SELECT`, and ask for counts and lengths, not for payloads.

1. **Stages and health**
   ```sql
   SELECT session, json_extract(payload,'$.health') AS health, json_extract(payload,'$.curves') AS curves FROM flows_payload WHERE id='meta'
   ```
   ```sql
   SELECT json_extract(s.value,'$.name') AS stage, json_extract(s.value,'$.status') AS status FROM flows_payload p, json_each(p.payload,'$.stages') s WHERE p.id='meta' AND json_extract(s.value,'$.status') NOT IN ('ok')
   ```
2. **What was written.** One line a payload; every `session` should be the night's.
   ```sql
   SELECT id, session, length(payload) AS bytes, datetime(updated_at/1000,'unixepoch') AS at FROM flows_payload WHERE id NOT LIKE 'card:%' AND id NOT LIKE 'oracle:%' AND id NOT LIKE 'card-x:%' ORDER BY updated_at DESC LIMIT 40
   ```
3. **If the run failed**, read its log: `gh api "repos/anilkaya001/anilkaya.org/actions/workflows/flows-pipeline.yml/runs?per_page=3" --jq '.workflow_runs[]|[.id,.conclusion,.html_url]'`, then the job's log through `grep -nE "FAILED|Error|refused" | head -20`.
4. Say what landed and what did not. No figure or name from the store goes into a commit, a pull request or a document. A row is never repaired by hand: the next night or `scripts/flows-rebuild.mjs` writes it.
