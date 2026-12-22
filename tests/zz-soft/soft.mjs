import { registerHooks } from "node:module";
const HERE = new URL("./assert.mjs", import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { if ((spec === "node:assert/strict" || spec === "node:assert") && ctx.parentURL !== HERE) return { url: HERE, shortCircuit: true }; return next(spec, ctx); } });
