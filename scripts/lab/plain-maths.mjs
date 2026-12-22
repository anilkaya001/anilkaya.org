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
  dto: "→ᵈ", pto: "→ᵖ", indep: "⊥", iid: "iid", R: "ℝ", N: "N", E: "E", P: "P", 1: "1",
});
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
  const sign = (c) => (c === "-" ? "−" : c === "'" ? "′" : c === "~" ? " " : c);
  const wrap = (text) => (/^[^\s+−=·×/,]+$/u.test(text) ? text : `(${text})`);

  function atom() {
    const c = tex[i];
    if (c === "{") return group();
    if (c !== "\\") { i++; return sign(c); }
    const name = command();
    if (Object.hasOwn(GREEK, name)) return GREEK[name];
    if (name === "frac" || name === "tfrac" || name === "dfrac") { const a = group(), b = group(); return `${wrap(a)}/${wrap(b)}`; }
    if (name === "sqrt") { space(); if (tex[i] === "[") i = tex.indexOf("]", i) + 1 || fail("a [ that never closes"); const a = group(); return `√${/^[^\s+−=·×/,]$/u.test(a) ? a : `(${a})`}`; }
    if (Object.hasOwn(MARKS, name)) { const a = group(), all = [...a]; const base = all[0] || ""; return all.length === 1 ? base + MARKS[name] : /^\p{M}*$/u.test(all.slice(1).join("")) ? a + MARKS[name] : a + MARKS[name]; }
    if (name === "text" || name === "textrm" || name === "textbf" || name === "textit" || name === "mbox" || name === "operatorname" || name === "operatorname*") return rawGroup().replace(/\\([%$&#_{}])/g, "$1").replace(/\\[,;: ]/g, " ");
    if (FACES.has(name)) return group();
    if (name === "abs") return `|${group()}|`;
    if (name === "norm") return `‖${group()}‖`;
    if (name === "ind") return `1{${group()}}`;
    if (WORDS.has(name)) return name + (tex[i] && /[A-Za-z0-9\\]/.test(tex[i]) && !/^\\(left|big|Big|,|!)/.test(tex.slice(i)) ? " " : "");
    if (SPACES.has(name)) return name === "!" ? "" : " ";
    if (NOTHING.has(name)) { if (tex[i] === "." && /^(left|right|middle|big|Big|bigl|bigr)$/.test(name)) i++; return ""; }
    if (name === "xrightarrow" || name === "xleftarrow") { const a = group(); return `→${/^[a-z]$/.test(a.trim()) ? UP[a.trim()] || "" : ""}`; }
    if (name === "stackrel" || name === "overset") { group(); return group(); }
    if (name === "underset") { group(); return group(); }
    if (name === "not") { const a = atom(); return a === "=" ? "≠" : a === "∈" ? "∉" : a + "\u0338"; }
    if (name === "begin") { rawGroup(); return ""; }
    if (name === "end") { rawGroup(); return ""; }
    if (name === "\\") return " ";
    if (/^[%$&#_{}|]$/.test(name)) return name === "|" ? "‖" : name;
    if (Object.hasOwn(SIGNS, name)) return SIGNS[name];
    return fail(`\\${name} has no plain form`);
  }
  const script = (text, table, mark) => {
    const all = [...text.replace(/\s+/g, "")];
    if (all.length && all.every((c) => Object.hasOwn(table, c))) return all.map((c) => table[c]).join("");
    return `${mark}${all.length === 1 || /^[\p{L}\p{N}]+$/u.test(text.trim()) ? text.trim() : `(${text.trim()})`}`;
  };
  function row(stop) {
    let out = "";
    while (i < tex.length && tex[i] !== stop) {
      const c = tex[i];
      if (/\s/.test(c)) { i++; if (/[A-Za-z0-9)\]]$/.test(out) && /^\s*(=|<|>|\+|-|\\(le|ge|ne|approx|sim|to|in|times|cdot|pm|propto)\b)/.test(tex.slice(i))) out += " "; else if (/[=<>+−≤≥≠≈~→∈×·±∝,]$/.test(out)) out += " "; continue; }
      if (c === "&") { i++; continue; }
      if (c === "^" || c === "_") { i++; const s = group(); out += script(s, c === "^" ? UP : DOWN, c); continue; }
      if (c === "}") fail("a } that opens nothing");
      out += atom();
    }
    return out;
  }
  const out = row(null);
  return out.replace(/\s+/g, " ").replace(/\s+([,;.)\]])/g, "$1").replace(/([(\[])\s+/g, "$1").trim().normalize("NFC");
}
