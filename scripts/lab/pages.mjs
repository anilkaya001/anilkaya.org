const html = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const one = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const WORDS = Object.freeze(["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"]);
export const numberWord = (n) => WORDS[n] || String(n);

export function sitemapWith(xml, topics, site) {
  const at = (topic) => `${site}/lab/${topic.slug}/`, has = (topic) => xml.includes(`<loc>${at(topic)}</loc>`);
  let out = xml, before = null;
  for (const topic of topics) {
    if (!has(topic)) {
      const anchor = before ? at(before) : `${site}/lab/`, from = out.indexOf(`<loc>${anchor}</loc>`), end = from < 0 ? -1 : out.indexOf("</url>", from);
      if (end < 0) throw new Error(`sitemap.xml has no entry ${anchor} to stand after`);
      out = `${out.slice(0, end + 6)}\n  <url><loc>${at(topic)}</loc></url>${out.slice(end + 6)}`;
    }
    before = topic;
  }
  return out;
}

function listWith(text, topics, site) {
  const from = text.indexOf('"itemListElement": ['), key = '"itemListElement": [';
  if (from < 0) throw new Error("lab/index.html has no list of courses for search engines");
  let depth = 1, i = from + key.length, quoted = false;
  for (; depth && i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true; else if (c === "[") depth++; else if (c === "]") depth--;
  }
  const inside = text.slice(from + key.length, i - 1), items = JSON.parse(`[${inside}]`), known = new Set(items.map((row) => row.item.url));
  const more = topics.filter((topic) => !known.has(`${site}/lab/${topic.slug}/`));
  if (!more.length) return text;
  const rows = more.map((topic, n) => JSON.stringify({
    "@type": "ListItem", position: items.length + n + 1,
    item: { "@type": "Course", "@id": `${site}/lab/${topic.slug}/`, url: `${site}/lab/${topic.slug}/`, name: topic.title, description: topic.blurb, provider: { "@id": `${site}/#person` }, isAccessibleForFree: true, inLanguage: "en", educationalLevel: topic.level, hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online" } },
  }).replace(/</g, "\\u003c"));
  const tail = /\s*$/.exec(inside)[0], pad = /\n( *)\{[^\n]*$/.exec(inside.trimEnd())?.[1] ?? "          ";
  return `${text.slice(0, from + key.length)}${inside.trimEnd()},\n${rows.map((row) => pad + row).join(",\n")}${tail}${text.slice(i - 1)}`;
}

const ROWS = [
  { one: /<div class="lb-idea" data-course="[^"]*">[\s\S]*?<\/div>/g, slug: /<a class="model-card" href="\/lab\/([^"/]+)\/"/ },
  { one: /<a class="model-card" href="[^"]*">[\s\S]*?<\/a>/g, slug: /href="\/lab\/([^"/]+)\/"/ },
];
const counted = (row, topic) => row.replace(/\b\d+ lessons?\b/g, one(topic.stages, "lesson")).replace(/\b\d+ modules?\b/g, one(topic.modules, "module"));
function cloned(row, from, to) {
  const name = /<h[23][^>]*>([\s\S]*?)<\/h[23]>/.exec(row)[1], next = html(row.includes(html(from.title)) ? to.title : to.shortTitle);
  let out = row.split(name).join(next).replace(/<p>[\s\S]*?<\/p>/, () => `<p>${html(to.blurb)}</p>`);
  for (const [a, b] of [[`/lab/${from.slug}/`, `/lab/${to.slug}/`], [`data-course="${from.id}"`, `data-course="${to.id}"`], [`data-play="${from.id}"`, `data-play="${to.id}"`], [`>${from.level}<`, `>${to.level}<`], [`>${from.num}<`, `>${to.num}<`]]) out = out.split(a).join(b);
  return counted(out, to);
}
function rowsWith(text, topics) {
  const start = text.indexOf('id="labGrid"');
  if (start < 0) throw new Error("lab/index.html has no list with the id labGrid");
  const bySlug = new Map(topics.map((topic) => [topic.slug, topic])), kind = ROWS.find((k) => { k.one.lastIndex = start; const got = k.one.exec(text); k.one.lastIndex = 0; return got; });
  if (!kind) throw new Error("lab/index.html has no row of a course under labGrid");
  const head = text.slice(0, start), seen = new Set();
  let last = null, body = text.slice(start).replace(kind.one, (row) => {
    const topic = bySlug.get(kind.slug.exec(row)?.[1]);
    if (!topic) return row;
    seen.add(topic.slug);
    const made = counted(row, topic); last = { row: made, topic };
    return made;
  });
  const more = topics.filter((topic) => !seen.has(topic.slug));
  if (more.length) {
    const at = body.lastIndexOf(last.row) + last.row.length, pad = /\n( *)$/.exec(body.slice(0, at - last.row.length))?.[1] ?? "";
    body = `${body.slice(0, at)}${more.map((topic) => `\n${pad}${cloned(last.row, last.topic, topic)}`).join("")}${body.slice(at)}`;
  }
  return head + body;
}

const TOTALS = (t) => [
  ["figLessons", /(of )\d+/, `$1${t.stages}`], ["figSkills", /(of )\d+/, `$1${t.skills}`], ["skyList", /(All )\d+/, `$1${t.skills}`],
  ["skillsTitle", /^\d+/, `${t.skills}`], ["courseResults", /^\d+/, `${t.courses}`], ["coursesTitle", /^(?:[A-Z][a-z]+|\d+)(?= ideas$)/, numberWord(t.courses)],
  ["dashboardSummary", /^\d+ interactive lessons · \d+ skills · \d+ courses$/, `${t.stages} interactive lessons · ${t.skills} skills · ${t.courses} courses`],
];
export function labIndexWith(text, topics, totals, site) {
  let out = rowsWith(listWith(text, topics, site), topics);
  for (const [id, was, now] of TOTALS(totals)) out = out.replace(new RegExp(`(<(\\w+)[^>]*\\bid="${id}"[^>]*>)([\\s\\S]*?)(</\\2>)`), (whole, open, tag, inside, close) => open + inside.replace(was, now) + close);
  return out;
}
