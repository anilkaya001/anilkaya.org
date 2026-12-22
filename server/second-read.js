import { JUDGE, guardAsk, readGuard } from "../shared/flows-judge.js";
import { judgeModels } from "../shared/flows-ai.js";

export const SECOND = Object.freeze({ MOST: 48, CHARS: 600, DEADLINE_MS: 4000 });

export const GUARDED = Object.freeze(["ask", "board", "neuron", "read", "now", "night", "fall"]);

export function guardOn(env, surface) {
  const raw = env && typeof env.FLOWS_GUARD === "string" ? env.FLOWS_GUARD.trim() : "";
  return GUARDED.includes(surface) && (raw === "on" || raw.split(",").map((s) => s.trim()).includes(surface));
}

export async function secondRead(env, sentences, ask) {
  const models = judgeModels(env), flagged = new Map();
  if (models === null || typeof ask !== "function") return flagged;
  const list = [...new Set((Array.isArray(sentences) ? sentences : []).filter((s) => typeof s === "string" && s.trim() !== "" && s.length <= SECOND.CHARS))].slice(0, SECOND.MOST);
  const parts = Array.from({ length: Math.ceil(list.length / JUDGE.SENTENCES) }, (_, i) => list.slice(i * JUDGE.SENTENCES, (i + 1) * JUDGE.SENTENCES));
  await Promise.all(parts.map(async (part) => {
    try {
      const said = await ask(models.first, guardAsk(part));
      if (said && said.ok) for (const x of readGuard(said.answers, part)) if (x.refused) flagged.set(x.s, x.does);
    } catch {}
  }));
  return flagged;
}
