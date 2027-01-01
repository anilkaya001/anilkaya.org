---
paths:
  - "assets/js/flows-*.js"
  - "assets/css/flows*.css"
  - "shared/flows-page*.js"
---

# A page of Flows

- The design is `docs/flows-light.md`; read the section you need. Colours, sizes and spaces are the tokens at the top of `assets/css/flows-lux.css`, and no literal stands anywhere else.
- Draw with the kit: `FlowsUI.lux` in `assets/js/flows-lux.js`, `FlowsUI.luxTable` in `assets/js/flows-lux-table.js`. Never a second chart, table or dialog.
- `shared/flows-page*.js` writes the HTML on the server and the browser fills it. A script is a strict IIFE that adds to `FlowsUI`; a new global fails `contracts`.
- Figures go through the formatters of `FlowsUI`: the minus is U+2212, an absent value is an em dash, and the reason stands where the value would.
- New data moves only what changed: a list waits for the order it is sorted by, and a label keeps the width of its widest words.
- A picture leads, one sentence of at most 14 words answers, the table is the evidence. Remove words before you add any.
- On a desk a page is one screen without scroll at 1440 x 900 and 2560 x 1440. On a phone the answer, the picture and the first rows stand above the tab bar. Nothing needs a hover; targets are 44 px.
- A new page starts behind a switch in `wrangler.toml` that reads `owner`, and opens to all with `on`.
- What a member watches or holds never enters an address, a log or a model call.
- Afterwards: `node scripts/dev/regen.mjs`, then `node tests/look.mjs /flows/<page>/`.
