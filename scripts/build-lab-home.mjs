import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), PAGE = "lab/index.html";
export const COUNT = Object.freeze({ 12: "Twelve", 13: "Thirteen", 14: "Fourteen", 15: "Fifteen", 16: "Sixteen", 17: "Seventeen", 18: "Eighteen", 19: "Nineteen", 20: "Twenty" });
const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function shelf(root = ROOT) {
  const read = (file) => readFileSync(path.join(root, file), "utf8"), window = {}, bare = vm.createContext({ console });
  window.window = window;
  vm.createContext(window);
  for (const file of ["assets/js/course-catalog.js", "assets/js/skill-catalog.js"]) vm.runInContext(read(file), window, { filename: file });
  vm.runInContext(read("assets/js/light.js"), bare, { filename: "light.js" });
  return { topics: window.TOPIC_META, first: window.LEARNING_PATHS[0].courses, skills: window.SKILL_CATALOG.length, ideas: vm.runInContext("globalThis.__LightTest.IDEAS", bare) };
}

const put = (text, from, to) => { const n = text.split(from).length - 1; if (n !== 1) throw new Error(`${PAGE}: ${n} places read ${String(from).slice(0, 60)}`); return text.replace(from, () => to); };
const between = (text, open, close, body) => { const a = text.indexOf(open), b = text.indexOf(close, a); if (a < 0 || b < 0) throw new Error(`${PAGE} has no ${open}`); return text.slice(0, a + open.length) + body + text.slice(b); };
const read = (text, pattern) => { const m = pattern.exec(text); if (!m) throw new Error(`${PAGE} has no ${pattern}`); return m[0]; };

export function card(topic, title, place, film) {
  const at = `/lab/${topic.slug}/`;
  return `        <div class="lb-idea" data-course="${topic.id}" style="order:${place}"><a class="lb-play" href="${at}${film ? `#play" data-play="${topic.id}" aria-label="Play the idea of ` : `" aria-label="Open `}${escape(title)}"><span class="lb-still" aria-hidden="true"></span><span class="lb-tri" aria-hidden="true">Play</span></a><a class="model-card" href="${at}"><h3>${escape(title)}</h3><p class="lb-meta"><span class="model-card__badge">${escape(topic.level)}</span> <span>${topic.stages} lessons</span></p></a></div>`;
}

export function written(text, { topics, first, skills, ideas }) {
  const place = (t) => { const i = first.indexOf(t.id); return i < 0 ? first.length : i; }, order = [...topics].sort((a, b) => place(a) - place(b)), name = (t) => (ideas.find((i) => i.id === t.id) || {}).title || t.shortTitle || t.title;
  const lessons = topics.reduce((sum, t) => sum + t.stages, 0);
  let out = between(text, 'id="labGrid">', "\n      </div>", "\n" + topics.map((t) => card(t, name(t), order.indexOf(t) + 1, ideas.some((i) => i.id === t.id))).join("\n"));
  out = put(out, read(out, /<dd id="figLessons">0 <i>of \d+<\/i>/), `<dd id="figLessons">0 <i>of ${lessons}</i>`);
  out = put(out, read(out, /<dd id="figSkills">0 <i>of \d+<\/i>/), `<dd id="figSkills">0 <i>of ${skills}</i>`);
  out = put(out, read(out, /aria-haspopup="dialog">All \d+ skills</), `aria-haspopup="dialog">All ${skills} skills<`);
  out = put(out, read(out, /<h2 id="coursesTitle">[^<]+</), `<h2 id="coursesTitle">${COUNT[topics.length] || topics.length} ideas<`);
  out = put(out, read(out, /id="courseResults"[^>]*>\d+ courses</), read(out, /id="courseResults"[^>]*>/) + `${topics.length} courses<`);
  out = put(out, read(out, /<h2 id="skillsTitle"([^>]*)>\d+ skills</), read(out, /<h2 id="skillsTitle"[^>]*>/) + `${skills} skills<`);
  const open = '<script type="application/ld+json">', a = out.indexOf(open) + open.length, b = out.indexOf("</script>", a), graph = JSON.parse(out.slice(a, b)), list = graph["@graph"].find((o) => o["@id"] === "https://anilkaya.org/lab/").mainEntity;
  list.itemListElement = topics.map((t, i) => { const at = `https://anilkaya.org/lab/${t.slug}/`; return { "@type": "ListItem", position: i + 1, item: { "@type": "Course", "@id": at, url: at, name: t.title, description: t.blurb, provider: { "@id": "https://anilkaya.org/#person" }, isAccessibleForFree: true, inLanguage: "en", educationalLevel: t.level, hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online" } } }; });
  return out.slice(0, a) + "\n" + JSON.stringify(graph, null, 2) + "\n" + (/[ ]*$/.exec(out.slice(0, b)) || [""])[0] + out.slice(b);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = readFileSync(path.join(ROOT, PAGE), "utf8"), want = written(text, shelf());
  if (process.argv.includes("--check")) {
    if (want !== text) { console.error(`build-lab-home: ${PAGE} does not say what the catalogue has; run node scripts/build-lab-home.mjs`); process.exit(1); }
    console.log("build-lab-home: the page says what the catalogue has");
  } else {
    if (want !== text) writeFileSync(path.join(ROOT, PAGE), want);
    console.log(want === text ? "build-lab-home: nothing to write" : `build-lab-home: wrote ${PAGE}`);
  }
}
