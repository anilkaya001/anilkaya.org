import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COURSE_TOPICS } from "../shared/course-seo.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const COURSES = Object.freeze([
  ["foundations", "Foundations", "Statistical Foundations", "foundations statistics probability bootstrap"],
  ["ols", "Ordinary least squares", "Ordinary Least Squares", "ols regression"],
  ["iv2sls", "Instrumental variables", "Instrumental Variables", "iv 2sls iv2sls instruments"],
  ["did", "Difference in differences", "Difference-in-Differences", "did"],
  ["design", "Experiments", "Experiments", "design discontinuity synthetic rdd"],
  ["causalml", "Causal machine learning", "Causal Machine Learning", "causalml"],
  ["panel", "Panel data", "Panel Data", "panel fe re"],
  ["logit", "Logit and probit", "Logit and Probit", "logit probit"],
  ["gmm", "Method of moments", "GMM", "gmm moments"],
  ["mle", "Maximum likelihood", "Maximum Likelihood", "mle likelihood"],
  ["bayes", "Bayesian econometrics", "Bayesian Econometrics", "bayes bayesian"],
  ["forecast", "Forecasting", "Forecasting", "forecast forecasting arima arma"],
  ["var", "Vector autoregression", "Vector Autoregression", "var irf"],
  ["coint", "Cointegration", "Cointegration", "coint cointegration vecm kalman"],
  ["financial", "Financial econometrics", "Financial Econometrics", "financial garch arch risk"],
  ["implied", "What option prices know", "Option Prices", "implied options volatility"],
].map(([id, idea, name, also]) => Object.freeze({ id, idea, name, also })));
const LINE = Object.freeze(["foundations", "ols", "iv2sls", "did", "design", "causalml", "var", "panel", "logit", "gmm", "mle", "bayes", "forecast", "coint", "financial", "implied"]);
const BEFORE = Object.freeze([["/", "Home", "", "index home main default"], ["/articles/", "Articles"], ["/flows/", "Flows"], ["/flows/about/", "About Flows"], ["/lab/", "Lab", "the Lab"], ["/lab/placement/", "Placement", "", "level test diagnostic"]]);
const AFTER = Object.freeze([["/lab/review/", "Daily review", "the daily review"], ["/lab/challenge/", "Challenge", "the challenge"], ["/lab/projects/factor-pricing-lab/", "Factor pricing", "", "projects project factor"], ["/lab/projects/fx-volatility-risk/", "FX volatility", "", "fx"], ["/lab/projects/macro-forecasting-desk/", "Macro forecasting", "", "macro"]]);
const LATE = 0.6;

const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const known = (topic) => COURSES.find((c) => c.id === topic.id) || { id: topic.id, idea: topic.name, name: topic.name, also: topic.id };
const sorted = (topics, order) => [...topics].sort((a, b) => (order.indexOf(a.id) + 1 || 1e3 + topics.indexOf(a)) - (order.indexOf(b.id) + 1 || 1e3 + topics.indexOf(b)));
export const filmed = (id) => existsSync(path.join(ROOT, "assets/js/films", id + ".js"));

export function ideas(topics = COURSE_TOPICS, has = filmed) {
  return sorted(topics, COURSES.map((c) => c.id)).filter((t) => has(t.id)).map((t) => ({ id: t.id, href: `/lab/${t.slug}/`, name: known(t).idea, words: t.description }));
}

export function line(topics = COURSE_TOPICS) {
  return [...BEFORE, ...sorted(topics, LINE).map((t) => [`/lab/${t.slug}/`, known(t).name, "", known(t).also]), ...AFTER].map(([href, name, said = "", also = ""]) => ({ href, name, said, also }));
}

export function ideasHtml(rows) {
  return rows.map((r, i) => `        <li${i ? "" : " class=\"is-on\""} data-idea="${r.id}">
          <div class="ideas__pic" aria-hidden="true"></div>
          <h3><a class="ideas__t" href="${r.href}#play" data-play="${r.id}">${escape(r.name)}</a></h3>
          <div class="ideas__more">
            <p>${escape(r.words)}</p>
            <p class="btns"><a class="btn" href="${r.href}#play" data-play="${r.id}" tabindex="-1" aria-hidden="true">Play the idea</a> <a class="btn btn--quiet" href="${r.href}" aria-label="Open the course: ${escape(r.name)}">Open the course</a></p>
          </div>
        </li>`).join("\n");
}

export function lineHtml(rows) {
  const lab = rows.findIndex((r) => r.href === "/lab/");
  return rows.map((r, i) => `          <li${i === lab ? " class=\"is-near\"" : i > rows.length * LATE ? " class=\"is-late\"" : ""} style="--i:${i}"><a href="${r.href}"${r.said ? ` data-said="${escape(r.said)}"` : ""}${r.also ? ` data-also="${escape(r.also)}"` : ""}><span>${escape(r.name)}</span></a></li>`).join("\n");
}

const between = (text, open, close, body, file) => {
  const m = open.exec(text);
  if (!m) throw new Error(`${file} has no ${open}`);
  const from = m.index + m[0].length, to = text.indexOf(close, from);
  return text.slice(0, from) + "\n" + body + "\n" + text.slice(to - (/[ ]*$/.exec(text.slice(0, to)) || [""])[0].length);
};
const count = (text, open, n, file) => { if (!open.test(text)) throw new Error(`${file} has no ${open}`); return text.replace(open, (m, a, b, c) => a + n + c); };

export const LISTS = Object.freeze({
  "index.html": (text, topics, has) => between(text, /<script type="application\/json" id="ideas">/, "</script>", "  " + JSON.stringify(ideas(topics, has).map((r) => [r.id, r.href, r.name])), "index.html"),
  "articles/index.html": (text, topics, has) => { const rows = ideas(topics, has); return count(between(text, /<ol class="ideas__list"[^>]*>/, "</ol>", ideasHtml(rows), "articles/index.html"), /(<ol class="ideas__list" style="--ideas:)(\d+)(")/, rows.length, "articles/index.html"); },
  "404.html": (text, topics) => { const rows = line(topics); return count(between(text, /<ol class="ol-pages"[^>]*>/, "</ol>", lineHtml(rows), "404.html"), /(<div class="ol-sky" style="--pages:)(\d+)(;)/, rows.length, "404.html"); },
});

export function stale(topics = COURSE_TOPICS, has = filmed) {
  return Object.keys(LISTS).filter((f) => { const text = readFileSync(path.join(ROOT, f), "utf8"); return LISTS[f](text, topics, has) !== text; });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const old = stale();
  if (process.argv.includes("--check")) {
    if (old.length) { console.error(`build-site-lists: ${old.join(" and ")} ${old.length > 1 ? "do" : "does"} not list what the site has; run node scripts/build-site-lists.mjs`); process.exit(1); }
    console.log("build-site-lists: every list is what the site has");
  } else {
    for (const f of old) writeFileSync(path.join(ROOT, f), LISTS[f](readFileSync(path.join(ROOT, f), "utf8")));
    for (const t of COURSE_TOPICS) if (!COURSES.some((c) => c.id === t.id)) console.log(`build-site-lists: ${t.id} stands under its full name; give it a short one in COURSES`);
    console.log(old.length ? `build-site-lists: wrote ${old.join(" and ")}` : "build-site-lists: nothing to write");
  }
}
