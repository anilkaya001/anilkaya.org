import { LISTED } from "./book-lines.mjs";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NAMES = ["NVDA", "SPY", "AAPL", "JPM", "TSLA", "SYA101"];
const WIDE = { spread: 2, strangle: 2, butterfly: 3, "iron condor": 4 };

const two = (v) => String(v).padStart(2, "0");

function datesOf(day) {
  const [y, m, d] = day.split("-").map(Number), yy = String(y).slice(2), mon = MON[m - 1];
  return [day, `${m}/${d}`, `${m}/${d}/${yy}`, `${two(m)}/${two(d)}/${y}`, `${mon} ${d}`, `${mon} ${d} ${y}`, `${d}${mon.toLowerCase()}${yy}`, `${two(d)} ${mon.toUpperCase()} ${y}`, `${FULL[m - 1]} ${d}, ${y}`, `${mon} ${d} '${yy}`];
}

export function speak(rng) {
  const pick = (l) => l[Math.floor(rng.uniform() * l.length)], chance = (p) => rng.uniform() < p;
  const t = pick(NAMES), n = 1 + Math.floor(rng.uniform() * 60), day = pick(LISTED.slice(5));
  const low = 100 + 5 * Math.floor(rng.uniform() * 80), step = pick([2.5, 5, 10]), right = pick(["C", "P"]), price = (100 * Math.floor(rng.uniform() * 30) + 1 + Math.floor(rng.uniform() * 99)) / 100;
  const kind = pick(["single", "single", "single", "spread", "straddle", "strangle", "butterfly", "iron condor", "shares"]);
  const ks = Array.from({ length: WIDE[kind] || 1 }, (_, i) => low + i * step), list = ks.join("/");
  const short = chance(0.4), priced = chance(0.8);
  const long = (body, tail) => `${short ? "-" : "+"}${n} ${t} ${body}${tail}`, paid = priced ? ` @${price}` : "";
  if (kind === "shares") {
    const lead = short ? pick([`-${n}`, `short ${n}`, `sold ${n}`]) : pick([`${n}`, `+${n}`, `buy ${n}`, `long ${n}`]);
    const tail = priced ? pick([` ${price}`, ` @${price}`, ` at ${price}`]) : "";
    return { line: `${lead} ${pick(["", "shares ", "sh "])}${t}${tail}`, want: long("", priced ? `@${price}` : "").trim() };
  }
  const lead = short ? pick([`-${n}`, `short ${n}`, `sell ${n}`, `sold ${n}`, `STO ${n}`, `(${n})`]) : pick([`${n}`, `+${n}`, `buy ${n}`, `long ${n}`, `BTO ${n}`]);
  const letter = pick(right === "C" ? ["C", "c", "call", "calls", "CALL"] : ["P", "p", "put", "puts", "PUT"]);
  const spoken = {
    single: `${ks[0]}${pick(["", " "])}${letter}`,
    spread: `${chance(0.5) ? list : ks.slice().reverse().join("/")} ${pick(right === "C" ? ["call spread", "call vertical", "C"] : ["put spread", "put vertical", "P"])}`,
    straddle: `${ks[0]} straddle`, strangle: `${list} strangle`,
    butterfly: `${list} ${right === "C" ? pick(["call butterfly", "butterfly", "call fly"]) : pick(["put butterfly", "put fly"])}`,
    "iron condor": `${list} ${pick(["iron condor", "IC"])}`,
  }[kind];
  const said = { single: `${ks[0]} ${right}`, spread: `${list} ${right} spread`, straddle: `${ks[0]} straddle`, strangle: `${list} strangle`, butterfly: `${list} ${right} butterfly` }[kind];
  const when = pick(datesOf(day)), body = chance(0.5) ? `${when} ${spoken}` : `${spoken} ${when}`, name = chance(0.5) ? t : t.toLowerCase();
  if (kind === "iron condor") {
    const bought = !short && lead !== `${n}`;
    return { line: `${lead} ${name} ${body}${priced ? ` ${price} cr` : ""}`, want: `${n} ${t} ${day} ${list} iron condor${priced ? ` ${price} cr` : bought ? " debit" : ""}` };
  }
  const tail = priced ? pick([` ${price}`, ` @${price}`, ` @ ${price}`, ` at ${price}`, ` $${price}`, ` for ${price}`]) : "";
  return { line: `${lead} ${name} ${body}${tail}`, want: long(`${day} ${said}`, paid) };
}
