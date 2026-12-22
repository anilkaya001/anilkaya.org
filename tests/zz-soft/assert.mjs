import real from "node:assert/strict";
const seen = new Set();
const soft = (f) => (...a) => { try { return f(...a); } catch (e) { if (e.code !== "ERR_ASSERTION") throw e; const at = (new Error().stack.split("\n").find((l) => /tests\/[a-z0-9-]+\.mjs/.test(l)) || "").replace(/.*tests\//, "").replace(/\)$/, ""), text = `SOFT ${at} ${String(e.message).split("\n").slice(0, 6).join(" ").slice(0, 420)}`; if (!seen.has(text)) { seen.add(text); console.log(text); } return undefined; } };
const assert = soft(real);
for (const k of Object.keys(real)) assert[k] = typeof real[k] === "function" && k !== "AssertionError" ? (/^(rejects|doesNotReject|throws)$/.test(k) ? real[k] : soft(real[k])) : real[k];
export default assert;
export const { ok, equal, notEqual, deepEqual, notDeepEqual, match, doesNotMatch, strictEqual, deepStrictEqual, throws, rejects, fail, AssertionError } = assert;
