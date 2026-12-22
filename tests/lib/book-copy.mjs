const WORDS = 14;
const BANNED = [/\btapes?\b/i, /\b(?:will|won't|should|shall|likely|unlikely|expect(?:s|ed|ing)?|forecast(?:s|ed|ing)?|predict(?:s|ed|ing|ion|ions)?|guarantee[ds]?|recommend(?:s|ed|ing)?|must buy|must sell)\b/i, /\u2014/, /!/, /\bunusual\b/i];

export function copyProblems(text) {
  const out = [];
  for (const s of String(text).split(/(?<=[.?;])\s+/)) { const n = s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length; if (n > WORDS) out.push(`${n} words`); }
  for (const re of BANNED) { const m = re.exec(text); if (m) out.push(m[0]); }
  return out;
}
