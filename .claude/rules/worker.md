---
paths:
  - "worker.js"
  - "server/**"
  - "schema.sql"
  - "migrations/**"
  - "wrangler.toml"
---

# The Worker

- Every response goes through the one finalizer, which starts from `new Response(response.body, response)`. A response rebuilt from its headers loses its encoding at the edge.
- HTML is `no-cache`, API and sessions are `no-store`, versioned assets are immutable. `_headers` is the policy of `/assets/*`. No `Clear-Site-Data`, no `'unsafe-inline'` for scripts.
- A malformed or expired session is an anonymous reader, never an error of 500.
- A route is a module in `server/routes/`. A new or changed answer moves the golden matrix: `node route-matrix.mjs --write` from `tests/`, then read what moved.
- A table is created on first use by the Worker and stands in `schema.sql` and in one file of `migrations/`. Nothing is run by hand against production.
- Bind only to what this repository creates. A switch is a `FLOWS_*` variable in `wrangler.toml`: `off`, `owner` or `on`.
- A call to the model goes through the meter and the daily budget, is checked by a guard, and has a sentence written by rule for the day it fails.
- What a member watches, holds or asks never reaches a model binding, a log or an address.
