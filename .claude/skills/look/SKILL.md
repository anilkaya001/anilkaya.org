---
name: look
description: See and judge a page of the site at 2560 x 1440, 1440 x 900 and on a phone, with invented data. Use after any change a reader can see and before calling a page right.
---

# Look at a page

1. `node tests/look.mjs /flows/market/ [more addresses]` opens each page at the three sizes and prints a line a size: page errors, sideways movement, length in screens, words, text that is cut. It writes one sheet a page with the three pictures side by side. The first run of a day takes about 90 seconds, because it makes the invented nightly; later ones ten.
2. Read the sheet first. Open a full picture only where the sheet leaves a doubt: `--sizes phone`.
3. **Judge**, in this order:
   - One obvious first thing, then a second. If everything is equal, the page has no answer.
   - Every bright line stands for a number. A glow, a chip or a sentence that changes nothing goes.
   - No empty room on the wide screen, no crowding on the phone, nothing cut, nothing under the tab bar.
   - The figures agree with each other: a sum with its parts, a title with its table, a sign with its colour.
   - Absent values are dashes with a reason.
4. A page that needs a state (an open tab, a chosen name, a running session) is opened by its own render suite; `node scripts/dev/where.mjs <page file>` names it.
5. Say which pages you looked at and at which sizes. A page you did not open is not checked.
