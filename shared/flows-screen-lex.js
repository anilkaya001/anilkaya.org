const SAME = Object.freeze({ realized: "realised", versus: "vs", capitalization: "capitalisation", annualized: "annualised", stdev: "sd", stdevs: "sd" });
const NUMBER = /(?:\d{1,3}(?:,\d{3})+(?![\d,])|\d+)(?:\.\d+)?|\.\d+/y;
const WORD = /[a-z]+(?:['’][a-z]+)*/iy;
const SPACE = /\s+/y;
const DASHES = "-−–—‐‑";

const digit = (c) => c >= "0" && c <= "9";
const letter = (c) => /[a-z]/i.test(c || "");

export function lex(text) {
  const s = String(text), out = [];
  const read = (re, at) => { re.lastIndex = at; const m = re.exec(s); return m ? m[0] : null; };
  const push = (t, word, at, end, v = null) => {
    const last = out[out.length - 1];
    out.push({ t, s: word, v, at, end, glued: Boolean(last) && last.end === at });
    return end;
  };
  let i = 0;
  while (i < s.length) {
    const gap = read(SPACE, i);
    if (gap) {
      if (gap.includes("\n") && out.length) push(",", ",", i, i + 1);
      i += gap.length;
      continue;
    }
    const c = s[i], last = out[out.length - 1], tight = Boolean(last) && last.end === i, num = read(NUMBER, i);
    if (num) { i = push("n", num.replace(/,/g, ""), i, i + num.length, Number(num.replace(/,/g, ""))); continue; }
    const word = read(WORD, i);
    if (word) {
      const low = word.toLowerCase().replace(/['’]/g, "");
      i = push("w", Object.hasOwn(SAME, low) ? SAME[low] : low, i, i + word.length);
      continue;
    }
    if (DASHES.includes(c)) {
      const j = s[i + 1] === "$" ? i + 2 : i + 1, next = s[j] || "", figure = digit(next) || (next === "." && digit(s[j + 1] || ""));
      if (tight && (last.t === "n" || last.t === "w") && letter(next)) { last.end = i + 1; i++; continue; }
      if (figure && !(tight && last.t !== "o" && last.t !== ",")) {
        const size = read(NUMBER, j);
        i = push("n", "-" + size.replace(/,/g, ""), i, j + size.length, -Number(size.replace(/,/g, "")));
        continue;
      }
      i = push("-", "-", i, i + 1);
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === ">=" || two === "=>") { i = push("o", ">=", i, i + 2); continue; }
    if (two === "<=" || two === "=<") { i = push("o", "<=", i, i + 2); continue; }
    if (c === "≥") { i = push("o", ">=", i, i + 1); continue; }
    if (c === "≤") { i = push("o", "<=", i, i + 1); continue; }
    if (c === ">" || c === "<" || c === "=") { i = push("o", c, i, i + 1); continue; }
    if (c === "×") { i = push("w", "x", i, i + 1); continue; }
    if (c === "&") { i = push("w", "and", i, i + 1); continue; }
    if (c === "," || c === ";") { i = push(",", ",", i, i + 1); continue; }
    if (c === "+" && digit(s[i + 1] || "") && !(tight && last.t === "n")) { i++; continue; }
    if (c === "%" || c === "$" || c === "/" || c === "+") { i = push(c, c, i, i + 1); continue; }
    if ("()'’\"“”.?!:".includes(c)) { i++; continue; }
    i = push("?", c, i, i + 1);
  }
  return out;
}

export const spoken = (text) => lex(text).map((t) => t.s).join(" ");

export function phraseBook(entries) {
  const at = new Map();
  let longest = 1;
  for (const [text, value] of entries) {
    const tokens = lex(text), key = tokens.map((t) => t.s).join(" ");
    if (!at.has(key)) at.set(key, value);
    longest = Math.max(longest, tokens.length);
  }
  return Object.freeze({
    longest,
    size: at.size,
    at: (tokens, i) => {
      const parts = [];
      let found = null;
      for (let len = 1; len <= longest && i + len <= tokens.length; len++) {
        parts.push(tokens[i + len - 1].s);
        const key = parts.join(" ");
        if (at.has(key)) found = { value: at.get(key), next: i + len };
      }
      return found;
    },
    shorter: (tokens, i, next) => {
      for (let len = next - i - 1; len > 0; len--) {
        const key = tokens.slice(i, i + len).map((t) => t.s).join(" ");
        if (at.has(key)) return { value: at.get(key), next: i + len };
      }
      return null;
    },
  });
}
