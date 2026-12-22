import { createHash } from "node:crypto";
import { loadProof, saveProof } from "./prove.mjs";

const PLACE = "https://api.openalex.org/works/doi:", WAIT_MS = 15000, AT_ONCE = 4;
export const refHash = (ref) => createHash("sha256").update(JSON.stringify([ref.doi || ref.href, ref.title, ref.year])).digest("hex").slice(0, 12);
export const unseen = (course, proof) => course.refs.filter((ref) => proof.refs?.[ref.key] !== refHash(ref));

export const bare = (text) => String(text).replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/ize\b/g, "ise").replace(/ization/g, "isation");
export function sameTitle(ours, theirs) {
  const a = bare(ours), given = bare(theirs), b = given === a ? a : given.replace(/(\p{L}{3})\d{1,2}$/u, "$1");
  if (a === b) return "same";
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short.split(" ").length >= 3 && long.startsWith(`${short} `)) return "shorter";
  const A = new Set(a.split(" ")), B = new Set(b.split(" ")), both = [...A].filter((word) => B.has(word)).length;
  return both / (A.size + B.size - both) >= 0.8 ? "near" : "other";
}
export const surname = (authors) => bare(authors.split(/,| and /)[0]).split(" ").pop();

export function judgeRef(ref, work) {
  const wrong = [], note = [];
  const title = work.title || work.display_name || "", year = work.publication_year;
  const same = sameTitle(ref.title, title);
  if (!title) note.push(`${ref.key}: OpenAlex holds no title for ${ref.doi}: read the page of the DOI`);
  else if (same === "other") wrong.push(`${ref.key}: ${ref.doi} is "${title}" (${year})`);
  else if (same !== "same") note.push(`${ref.key}: OpenAlex writes the title "${title}"`);
  if (Number.isInteger(year) && year !== ref.year) (Math.abs(year - ref.year) > 1 ? wrong : note).push(`${ref.key}: OpenAlex says ${year}, refs.md ${ref.year}${Math.abs(year - ref.year) > 1 ? "" : " (first online or in print: the volume decides)"}`);
  const names = (work.authorships || []).map((row) => bare(row.author?.display_name || row.raw_author_name || ""));
  if (names.length && !names.some((name) => name.split(" ").includes(surname(ref.authors)))) note.push(`${ref.key}: OpenAlex names ${work.authorships.slice(0, 3).map((row) => row.author?.display_name).join(", ")}`);
  if (work.is_retracted) wrong.push(`${ref.key}: this work was retracted`);
  return { wrong, note };
}

async function look(doi, ask) {
  for (let turn = 0; ; turn++) {
    let answer;
    try { answer = await ask(`${PLACE}${encodeURIComponent(doi)}?select=title,display_name,publication_year,authorships,is_retracted`, { signal: AbortSignal.timeout(WAIT_MS) }); }
    catch (error) { if (turn < 2) continue; return { down: String(error.cause?.code || error.name || error) }; }
    if (answer.status === 404) return { none: true };
    if ((answer.status === 429 || answer.status >= 500) && turn < 3) { await new Promise((done) => setTimeout(done, 1000 * 2 ** turn)); continue; }
    if (!answer.ok) return { down: `HTTP ${answer.status}` };
    return { work: await answer.json() };
  }
}

export async function checkRefs(course, { ask = fetch, all = false } = {}) {
  const problems = [], notes = [], proof = loadProof(course.dir), queue = all ? [...course.refs] : unseen(course, proof);
  const say = (ref, text) => problems.push({ file: course.refsFile, line: ref.n, text });
  if (!course.refs.length) return { problems, notes: ["this course has no refs.md yet"] };
  proof.refs = Object.fromEntries(Object.entries(proof.refs || {}).filter(([key]) => course.refs.some((ref) => ref.key === key)));
  let seen = 0;
  const count = queue.length;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let ref = queue.shift(); ref; ref = queue.shift()) {
      if (!ref.doi) { notes.push(`${ref.key} has no DOI: OpenAlex was not asked, open ${ref.href} yourself`); proof.refs[ref.key] = refHash(ref); continue; }
      const got = await look(ref.doi, ask);
      if (got.down) { notes.push(`${ref.key}: OpenAlex did not answer (${got.down}): ask again`); continue; }
      if (got.none) { say(ref, `${ref.key}: OpenAlex knows no work with the DOI ${ref.doi}`); delete proof.refs[ref.key]; continue; }
      const { wrong, note } = judgeRef(ref, got.work);
      notes.push(...note);
      for (const text of wrong) say(ref, text);
      if (wrong.length) delete proof.refs[ref.key]; else { proof.refs[ref.key] = refHash(ref); seen++; }
    }
  }));
  saveProof(course.dir, proof);
  notes.push(`${seen} of ${count} references looked up and found, ${course.refs.length - count} stood already`);
  return { problems, notes };
}
