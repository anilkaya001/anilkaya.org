const RULES = [
  [/\bcomma\b/g, ","], [/\b(?:blank|empty(?! set))\b/g, ""],
  [/\bnormal triangle\b/g, "cap Delta"], [/\bohms\b/g, "cap Omega"], [/\bnormal E\b/g, "expectation"], [/\bnormal P\b/g, "probability"], [/\bnormal N\b/g, "normal"],
  [/\bnormal (?:cap )?(?=(?:Gamma|Delta|Theta|Lambda|Lamda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega)\b)/g, "cap "], [/\b([Ll])amda\b/g, "$1ambda"],
  [/\bthe metric of\b/g, "the norm of"], [/\bsub imaginary\b/g, "sub i m"], [/\bnormal dollars\b/g, "dollars"], [/\bpartial differential\b/g, "partial"], [/\b(?:of )?slash\b/g, "divided by"],
  [/\bchi squared times open paren\b/g, "chi squared of open paren"], [/(?<=\bLine (?:[2-9]|\d\d): )positive /g, "plus "], [/(?<=\bLine (?:[2-9]|\d\d): )negative /g, "minus "],
  [/ raised to the asterisk power\b/g, " star"], [/\basterisk\b/g, "star"], [/ to the sans serif cap T power\b/g, " transpose"],
  [/^(\d+) lines Line 1:/, "$1 lines. Line 1:"], [/\s+(?=Line \d+:)/g, ". "], [/\.\.\s/g, ". "], [/\s+([,.])/g, "$1"], [/,\./g, "."], [/\s{2,}/g, " "],
];
const TEXT = /\\text(rm|bf|it)?\{([^{}]*)\}/g;
export const inText = (tex, how) => tex.replace(TEXT, (whole, face = "", inside) => `\\text${face}{${how(inside)}}`);
export const drawable = (tex) => inText(tex, (inside) => inside.replace(/\\([%&_#])/g, "$1"));
export function spoken(tex, said) {
  let out = said;
  for (const [from, to] of RULES) out = out.replace(from, to);
  for (const [, inside] of tex.matchAll(/\\text(?:rm|bf|it)?\{([^{}]*)\}/g)) for (const [, word, end] of inside.matchAll(/(\p{L}+)['’](\p{L}+)/gu)) out = out.replaceAll(`${word} prime ${end}`, `${word}'${end}`);
  out = out.replace(/(?<!\bcap )\b([FGH])\b(?!['’-])/g, "cap $1").replace(/\bsub cap ([FGH]) of cap ([A-Z])\b(?! of)/g, "sub cap $1 cap $2");
  if (/\\%/.test(tex) && !/\//.test(tex)) out = out.replace(/\bdivided by\b/g, "percent");
  if (/[FGH]'\s*(?:[A-Z]|\\(?:hat|bar|tilde|Omega|Sigma))/.test(tex)) out = out.replace(/\bcap ([FGH]) prime of (?=cap )/g, "cap $1 prime ");
  return out.trim();
}
