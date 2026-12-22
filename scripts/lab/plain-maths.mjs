const GREEK = Object.freeze({
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", omicron: "ο", pi: "π", rho: "ρ", varrho: "ϱ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
});
const SIGNS = Object.freeze({
  cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", ast: "*", star: "⋆", circ: "∘", bullet: "•",
  le: "≤", leq: "≤", leqslant: "≤", ge: "≥", geq: "≥", geqslant: "≥", ne: "≠", neq: "≠", approx: "≈", equiv: "≡", sim: "~", simeq: "≃", cong: "≅", propto: "∝", ll: "≪", gg: "≫", gtrsim: "≳", lesssim: "≲",
  in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", cup: "∪", cap: "∩", emptyset: "∅", varnothing: "∅", setminus: "∖", forall: "∀", exists: "∃", neg: "¬", land: "∧", lor: "∨", wedge: "∧", vee: "∨",
  to: "→", rightarrow: "→", longrightarrow: "→", leftarrow: "←", Rightarrow: "⇒", Longrightarrow: "⟹", implies: "⟹", iff: "⟺", Leftrightarrow: "⇔", leftrightarrow: "↔", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  infty: "∞", partial: "∂", nabla: "∇", sum: "Σ", prod: "∏", int: "∫", ell: "ℓ", hbar: "ℏ", prime: "′", dagger: "†", top: "ᵀ", perp: "⊥", parallel: "∥", mid: "|", vert: "|", Vert: "‖", lVert: "‖", rVert: "‖", lvert: "|", rvert: "|", langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉", lbrace: "{", rbrace: "}",
  dots: "…", ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", oplus: "⊕", otimes: "⊗", odot: "⊙", angle: "∠", checkmark: "✓", colon: ":", lt: "<", gt: ">",
  dto: "→ᵈ", pto: "→ᵖ", indep: "⊥", iid: "~ iid", R: "ℝ", N: "N", E: "E", P: "P", 1: "1",
});
const RELATIONS = new Set("= < > ≤ ≥ ≠ ≈ ≡ ~ ≃ ≅ ∝ ≪ ≫ ≳ ≲ ∈ ∉ ⊂ ⊆ → ← ⇒ ⟹ ⟺ ⇔ ↔ ↦ ⊥ ∥ →ᵈ →ᵖ".split(" ").concat("~ iid"));
const BINARY = new Set([..."+−·×÷±∓*⋆∘•∪∩∖∧∨⊕⊗⊙"]);
const GREAT = new Set([..."Σ∏∫"]);
const REL = "\u0001", BIN = "\u0002", GAP = "\u0003";
const ENDS = "\\p{L}\\p{N}\\p{M})\\]}|′⁺⁻⁼⁽⁾₊₋₌₍₎∞";
const tidy = (text) => text
  .replace(new RegExp(`\\s*${REL}([^${REL}]*)${REL}\\s*`, "gu"), " $1 ")
  .replace(new RegExp(`(?<=[${ENDS}…]${GAP}?\\s*)${BIN}(.)${BIN}\\s*`, "gu"), (whole, sign, at, all) => `${/\s$/.test(all.slice(0, at)) ? "" : " "}${sign} `)
  .replace(new RegExp(`${BIN}(.)${BIN}\\s*`, "gu"), "$1")
  .replace(new RegExp(`(?<=[${ENDS}])${GAP}(?=\\p{L})`, "gu"), " ").replace(new RegExp(`${GAP}(?=[\\p{L}\\p{N}√Σ∏∫])`, "gu"), " ").replaceAll(GAP, "")
  .replace(/,(?!\d{3}(?!\d))(?=\S)/g, ", ").replace(/([:;])(?=\S)/g, "$1 ").replace(/\s+/g, " ").replace(/\s+([,;:.)\]])/g, "$1").replace(/([(\[])\s+/g, "$1").trim();
const WORDS = new Set(["log", "ln", "exp", "sin", "cos", "tan", "max", "min", "sup", "inf", "lim", "det", "dim", "arg", "Pr", "gcd", "ker", "limsup", "liminf", "Var", "Cov", "Corr", "plim", "argmin", "argmax", "tr", "rank", "diag", "sign", "se"]);
const SPACES = new Set([",", ";", ":", "!", " ", "quad", "qquad", "enspace", "thinspace", "medspace", "thickspace", "negthinspace", "nobreakspace"]);
const NOTHING = new Set(["left", "right", "big", "Big", "bigg", "Bigg", "bigl", "bigr", "Bigl", "Bigr", "biggl", "biggr", "Biggl", "Biggr", "bigm", "displaystyle", "textstyle", "scriptstyle", "limits", "nolimits", "nonumber", "notag", "hfill", "middle"]);
const FACES = new Set(["mathrm", "mathbf", "mathit", "mathsf", "mathcal", "mathbb", "mathfrak", "boldsymbol", "bm", "operatorname", "text", "textbf", "textit", "textrm", "mbox", "mathop", "mathbin", "mathrel", "mathord", "mathopen", "mathclose", "vec", "phantom", "underbrace", "overbrace", "boxed", "smash"]);
const MARKS = Object.freeze({ hat: "\u0302", widehat: "\u0302", bar: "\u0304", overline: "\u0304", tilde: "\u0303", widetilde: "\u0303", dot: "\u0307", ddot: "\u0308", check: "\u030c", breve: "\u0306", acute: "\u0301", grave: "\u0300", underline: "\u0332" });
const UP = Object.freeze({ 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹", "+": "⁺", "−": "⁻", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ", f: "ᶠ", g: "ᵍ", h: "ʰ", i: "ⁱ", j: "ʲ", k: "ᵏ", l: "ˡ", m: "ᵐ", n: "ⁿ", o: "ᵒ", p: "ᵖ", r: "ʳ", s: "ˢ", t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", x: "ˣ", y: "ʸ", z: "ᶻ", T: "ᵀ", "ᵀ": "ᵀ", "′": "′", "*": "*" });
const DOWN = Object.freeze({ 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉", "+": "₊", "−": "₋", "-": "₋", "=": "₌", "(": "₍", ")": "₎", a: "ₐ", e: "ₑ", h: "ₕ", i: "ᵢ", j: "ⱼ", k: "ₖ", l: "ₗ", m: "ₘ", n: "ₙ", o: "ₒ", p: "ₚ", r: "ᵣ", s: "ₛ", t: "ₜ", u: "ᵤ", v: "ᵥ", x: "ₓ" });

export class PlainMathsError extends Error {}

export function plainMaths(tex) {
  let i = 0;
  const fail = (what) => { throw new PlainMathsError(what); };
  const space = () => { while (i < tex.length && /\s/.test(tex[i])) i++; };

  function command() {
    const m = /^\\([A-Za-z]+\*?|.)/s.exec(tex.slice(i));
    i += m[0].length;
    if (/^[A-Za-z]/.test(m[1])) space();
    return m[1];
  }
  function group() {
    space();
    if (tex[i] === "{") { i++; const out = row("}"); if (tex[i] !== "}") fail("a { that never closes"); i++; return out; }
    if (tex[i] === "\\") return atom();
    if (i >= tex.length) fail("something is missing at the end");
    return sign(tex[i++]);
  }
  function rawGroup() {
    space();
    if (tex[i] !== "{") fail("a { is missing");
    let depth = 0, from = i + 1;
    for (; i < tex.length; i++) { if (tex[i] === "\\") { i++; continue; } if (tex[i] === "{") depth++; else if (tex[i] === "}" && --depth === 0) { i++; return tex.slice(from, i - 1); } }
    return fail("a { that never closes");
  }
  const kind = (text) => (RELATIONS.has(text) ? REL + text + REL : BINARY.has(text) ? BIN + text + BIN : GREAT.has(text) ? text + GAP : text);
  const sign = (c) => (c === "-" ? kind("−") : c === "'" ? "′" : c === "~" ? " " : kind(c));
  const TOKEN = /^(?:[\d.,]+|√?[∂d]?[\p{L}∞][\p{M}\u2070-\u209c\u00b2\u00b3\u00b9\u1d2c-\u1d6a\u1d9b-\u1dbf\u02b0-\u02ff\u2c7c\u2c7d′*]*|\p{L}+\([^()]*\)|\([^()]*\)|√\d+)$/u;
  const over = (text) => { const flat = tidy(text); return /[\s/]/.test(flat.replace(/\([^()]*\)/g, "")) ? `(${flat})` : flat; };
  const under = (text) => { const flat = tidy(text); return TOKEN.test(flat) ? flat : `(${flat})`; };

  function atom() {
    const c = tex[i];
    if (c === "{") return group();
    if (c !== "\\") { i++; return sign(c); }
    const name = command();
    if (Object.hasOwn(GREEK, name)) return GREEK[name];
    if (name === "frac" || name === "tfrac" || name === "dfrac") { const a = group(), b = group(); return `${over(a)}/${under(b)}`; }
    if (name === "sqrt") { space(); if (tex[i] === "[") i = tex.indexOf("]", i) + 1 || fail("a [ that never closes"); return `√${under(group())}`; }
    if (Object.hasOwn(MARKS, name)) return tidy(group()) + MARKS[name];
    if (name === "text" || name === "textrm" || name === "textbf" || name === "textit" || name === "mbox" || name === "operatorname" || name === "operatorname*") return rawGroup().replace(/\\([%$&#_{}])/g, "$1").replace(/\\[,;: ]/g, " ");
    if (FACES.has(name)) return group();
    if (name === "abs") return `|${tidy(group())}|`;
    if (name === "norm") return `‖${tidy(group())}‖`;
    if (name === "ind") return `1{${tidy(group())}}`;
    if (WORDS.has(name)) return GAP + name + GAP;
    if (SPACES.has(name)) return name === "!" ? "" : " ";
    if (NOTHING.has(name)) { if (tex[i] === "." && /^(left|right|middle|big|Big|bigl|bigr)$/.test(name)) i++; return ""; }
    if (name === "xrightarrow" || name === "xleftarrow") { const a = tidy(group()); return `${REL}→${/^[a-z]$/.test(a) ? UP[a] || "" : ""}${REL}`; }
    if (name === "stackrel" || name === "overset") { group(); return group(); }
    if (name === "underset") { group(); return group(); }
    if (name === "not") { const a = tidy(atom()); return `${REL}${a === "=" ? "≠" : a === "∈" ? "∉" : a + "\u0338"}${REL}`; }
    if (name === "begin") { rawGroup(); return ""; }
    if (name === "end") { rawGroup(); return ""; }
    if (name === "\\") return " ";
    if (/^[%$&#_{}|]$/.test(name)) return name === "|" ? "‖" : name;
    if (name === "mid") return `${REL}|${REL}`;
    if (Object.hasOwn(SIGNS, name)) return kind(SIGNS[name]);
    return fail(`\\${name} has no plain form`);
  }
  const script = (text, table, mark) => {
    const flat = tidy(text), all = [...flat.replace(/\s+/g, "")];
    if (all.length && all.every((c) => Object.hasOwn(table, c))) return all.map((c) => table[c]).join("");
    return `${mark}${/^[A-Za-z0-9.]+$|^.\p{M}*$/u.test(flat) ? flat : `(${flat})`}`;
  };
  function row(stop) {
    let out = "";
    while (i < tex.length && tex[i] !== stop) {
      const c = tex[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "&") { i++; continue; }
      if (c === "^" || c === "_") { i++; const s = group(), open = out.endsWith(GAP); out = (open ? out.slice(0, -1) : out) + script(s, c === "^" ? UP : DOWN, c) + (open ? GAP : ""); continue; }
      if (c === "}") fail("a } that opens nothing");
      out += atom();
    }
    return out;
  }
  return tidy(row(null)).normalize("NFC");
}
