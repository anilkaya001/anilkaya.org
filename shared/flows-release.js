export const RELEASE = "2.100.0";

export const RELEASE_KINDS = Object.freeze({
  feature: "A visual, feature or interface update: the middle number goes up by one and the last returns to zero.",
  performance: "A performance, latency, throughput or data-correctness update with nothing new to see: the last number goes up by one.",
});

const RELEASE_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseRelease(text) {
  const m = RELEASE_RE.exec(String(text));
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => Number.isSafeInteger(n)) ? { major: parts[0], minor: parts[1], patch: parts[2] } : null;
}

export function nextRelease(current, kind) {
  const v = parseRelease(current);
  if (!v) throw new Error("not a release number: " + current);
  if (kind === "feature") return `${v.major}.${v.minor + 1}.0`;
  if (kind === "performance") return `${v.major}.${v.minor}.${v.patch + 1}`;
  throw new Error("unknown release kind: " + kind);
}

export function parseLog(text) {
  const out = [];
  for (const line of String(text).split("\n")) {
    const m = /^## (\d+\.\d+\.\d+) · (\d{4}-\d{2}-\d{2}) · (start|feature|performance) · (.+)$/.exec(line);
    if (m) out.push({ release: m[1], day: m[2], kind: m[3], title: m[4] });
  }
  return out;
}

export function logProblems(entries, current = RELEASE) {
  const problems = [];
  if (!entries.length) return ["the release log holds no entry"];
  if (entries[0].release !== current) problems.push(`the newest entry is ${entries[0].release} and the site says ${current}`);
  const last = entries[entries.length - 1];
  if (last.kind !== "start") problems.push("the oldest entry is not the start of the numbering");
  for (let i = 0; i < entries.length - 1; i++) {
    const e = entries[i], before = entries[i + 1];
    if (e.kind === "start") { problems.push(`${e.release} is marked as a start but is not the oldest entry`); continue; }
    if (nextRelease(before.release, e.kind) !== e.release) problems.push(`${e.release} does not follow ${before.release} by a ${e.kind} update`);
    if (e.day < before.day) problems.push(`${e.release} is dated before ${before.release}`);
  }
  return problems;
}
