---
name: lab-course
description: Write, check and press a course of the Econometrics Lab, with its pictures and questions. Use for any change under courses/ or when a paused course is brought in.
---

# A course of the Lab

`docs/lab-press.md` holds the grammar and the rules. Read the section you need: `node scripts/dev/doc.mjs lab-press "<heading>"`.

1. **Write** in `courses/<course>/`. An old stage keeps its id, type, place, module and points. New stages go into new modules at the end.
2. **Check:** `node scripts/lab/check.mjs <course> [module]` reads grammar, ids, skills, formulas and words in under a second.
3. **Run:** the same with `--run` runs the Python that changed and keeps the proof in `proof.json`. It needs `LAB_PYTHON`, a folder with the full Pyodide 0.26.4; without one, say that the code was not run, and do not press a lesson whose proof is stale.
4. **References:** the same with `--refs`. A finding credited to a paper was read in the paper or its abstract.
5. **Pictures** are films: `docs/films.md`. A picture shows the idea move, answers a hand, and is right in its numbers. Recessions are shaded from the peak: 1970Q1, 2001Q2, 2008Q1.
6. **Press:** `node scripts/dev/regen.mjs` writes payloads, catalogues, question banks, the Worker's manifests, the sitemap and the lists.
7. **See it:** `node tests/look.mjs /lab/ /lab/<slug>/`, then `node run.mjs --only quiz-render` and the course's own suites from `tests/`. A question and its choices fit a phone of 320 px.
8. If a merge stops at `maths.json` or `proof.json`, leave the file as git left it and run the check: it puts both sides together.
