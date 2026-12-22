import { existsSync } from "node:fs";
import path from "node:path";
import { COURSES, ROOT, courseIds, readText } from "./files.mjs";

export const PLANNED = Object.freeze(["experiments-discontinuities-synthetic-control", "causal-machine-learning", "bayesian-econometrics", "option-implied-information"]);
const PAGES = ["/", "/lab/", "/lab/placement/", "/lab/review/", "/lab/challenge/", "/articles/"];
let slugs = null;
function places() {
  if (slugs) return slugs;
  slugs = new Map();
  for (const id of courseIds()) {
    const file = path.join(COURSES, id, "course.md");
    const slug = existsSync(file) ? /^slug:\s*(\S+)/m.exec(readText(file))?.[1] : null;
    if (slug) slugs.set(slug, id);
  }
  return slugs;
}
let ids = null;
function stageIds(id) {
  ids ||= new Map();
  if (!ids.has(id)) ids.set(id, new Set(Object.values(courseFiles(id)).flatMap((text) => [...text.matchAll(/^=== [a-z]+ \| ([a-z0-9-]+) \|/gm)].map((m) => m[1]))));
  return ids.get(id);
}
import { readdirSync } from "node:fs";
const courseFiles = (id) => Object.fromEntries(readdirSync(path.join(COURSES, id)).filter((name) => /^\d.*\.md$/.test(name)).map((name) => [name, readText(path.join(COURSES, id, name))]));

export function checkLinks(href) {
  if (/^https:/.test(href)) return {};
  const m = /^\/lab\/([a-z0-9-]+)\/(?:#([a-z0-9-]+))?$/.exec(href);
  if (!m) {
    if (PAGES.includes(href)) return {};
    if (/^\/flows\/[a-z0-9-]*\/?(\?[a-z0-9=&-]*)?$/i.test(href) || /^\/lab\/projects\/[a-z-]+\/$/.test(href)) return {};
    return { wrong: `no page of the site stands at ${href}` };
  }
  if (["placement", "review", "challenge"].includes(m[1])) return {};
  const id = places().get(m[1]);
  if (!id) return PLANNED.includes(m[1]) ? { note: `the course at ${href} does not stand yet: until it does, these are plain words` } : { wrong: `no course stands at /lab/${m[1]}/` };
  if (m[2] && !stageIds(id).has(m[2])) return { note: `${id} has no lesson ${m[2]} yet: the link opens the course` };
  return {};
}

let films = null;
export function picturesOf(film) {
  films ||= new Map();
  if (!films.has(film)) {
    const file = path.join(ROOT, "assets/js/films", `${film}.js`);
    films.set(film, existsSync(file) ? new Set([...readText(file).matchAll(/\bid:\s*"([a-z0-9-]+)"/g)].map((m) => m[1])) : null);
  }
  return films.get(film);
}
export function checkFigures({ film, picture }) {
  const own = picturesOf(film);
  return own && own.has(picture) ? null : `nobody has drawn the picture ${film}/${picture} yet`;
}
