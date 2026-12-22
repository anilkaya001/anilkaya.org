import { nameFold, nameWords, shouted } from "./flows-judge-names.js";

export const STORY = Object.freeze({ HOURS: 12, NAMED: 0.6, PLAIN: 0.6, SAME: 0.9, WORDS: 2, SHARED: 3, COPY: 5 });

const set = (text) => new Set(text.split(/\s+/).filter(Boolean));

const STOP = set("a an the and or but of to in on at for from by with as is are was be been its it this that these those than then so if not no new now after before amid over into out up off down about against among between per via vs says say said sees see seen report reports reported sources source exclusive update updated breaking news us usa m y q yoy mom est prev prevr final prelim flash today year years week month day inc corp co ltd plc group company firm jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday first more less most just also still will would could may can all any other their his her him they we our you your i he she who what why how when where stock stocks share shares equity rise rises rising rose jump jumps jumped soar soars soared surge surges surged gain gains gained climb climbs climbed rally rallies pop pops higher fall falls falling fell drop drops dropped sink sinks sank dive dives dived slide slides slid tumble tumbles tumbled plunge plunges plunged slump slumps bloomberg reuters");

const PHRASES = Object.freeze([
  [/\bchief executive(?: officer)?s?\b/g, "ceo"], [/\bchief financial(?: officer)?s?\b|\bfinance chief\b/g, "cfo"], [/\bconsumer prices?(?: index)?\b/g, "cpi"],
  [/\bnon ?farm payrolls?\b|\bjobs report\b/g, "payrolls"], [/\b(?:steps?|stepping|stepped) down\b|\bresign(?:s|ed|ation)?\b|\bquits?\b|\bdeparts?\b|\bousted\b|\bleaves?\b|\bexits?\b/g, "leave"],
  [/\b(?:a )?quarter[- ]points?\b|\b25 basis points?\b|\b25 ?bps?\b/g, "25bp"], [/\b(?:late[- ]stage|phase (?:3|iii|three)) (?:trial|study)\b|\bphase (?:3|iii|three)\b/g, "phase3"],
  [/\bjoint venture\b/g, "jv"], [/\bdata breach\b/g, "breach"], [/\b(?:initiat(?:es|ed|ion)|starts?|begins?) (?:of )?coverage\b/g, "initiate"],
]);

const ALIKE = Object.freeze(Object.fromEntries(Object.entries({
  buy: "acquire acquires acquired acquiring acquisition buys buying bought purchase purchases takeover takeovers",
  probe: "probes investigation investigations investigate investigates inquiry inquiries", cut: "cuts cutting lower lowers lowered trim trims trimmed reduce reduces reduced slash slashes slashed",
  raise: "raises raised lift lifts lifted boost boosts boosted hike hikes hiked increase increases",
  win: "wins won award awards awarded gets lands landed secures secured", contract: "contracts order orders deal deals pact pacts agreement agreements partnership partnerships",
  sell: "sells selling sold sale sales offering offerings offer", open: "opens opened launch launches launched", halt: "halts halted pause pauses paused stop stops stopped suspend suspends",
  blast: "blasts explosion explosions", breach: "hackers hacked hack hacks hacking", customer: "customers", record: "records data", plant: "plants factory factories", recall: "recalls recalled", target: "targets", top: "tops topped topping beat beats beating exceed exceeds",
  miss: "misses missed", europe: "eu european", regulator: "regulators", fee: "fees", rate: "rates", fine: "fined fines penalty", loss: "losses", profit: "profits earnings", missile: "missiles", army: "military pentagon",
}).flatMap(([to, from]) => from.split(" ").map((w) => [w, to]))));

const UNITS = Object.freeze({ million: "m", mln: "m", mn: "m", billion: "b", bln: "b", bn: "b", trillion: "t", percent: "%", pct: "%" });

export function storyWords(headline, names = []) {
  let text = nameFold(headline).toLowerCase().replace(/\.?https?:\S+|\bwww\.\S+/g, " ").replace(/\s-\s[a-z]{2,6}(?:\s|$)/g, " ").replace(/\$\s?(?=\d)/g, "").replace(/(\d),(?=\d{3}\b)/g, "$1");
  for (const [from, to] of PHRASES) text = text.replace(from, ` ${to} `);
  text = text.replace(/(\d+(?:\.\d+)?)[\s-]*(million|mln|mn|billion|bln|bn|trillion|percent|pct)\b/g, (_, n, u) => n + UNITS[u]);
  const drop = new Set(names.flatMap((nm) => nameWords(nm))), out = new Set();
  for (const m of text.matchAll(/\d+(?:\.\d+)?(?:bp|[%kmbt])?(?![a-z0-9])|[a-z][a-z0-9]*/g)) {
    let w = m[0];
    if (STOP.has(w) || drop.has(w)) continue;
    w = ALIKE[w] || (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? ALIKE[w.slice(0, -1)] || w.slice(0, -1) : w);
    if (w.length > 1 || /\d/.test(w)) out.add(w);
  }
  return out;
}

const worded = (w) => /^[a-z]/.test(w);

const LANDS = set("russia russian iran iranian iraq iraqi china chinese israel israeli ukraine ukrainian taiwan taiwanese canada canadian mexico mexican japan japanese korea korean india indian germany german france french italy italian spain spanish turkey turkish brazil brazilian saudi qatar uae egypt syria venezuela cuba poland polish britain british uk europe australia australian switzerland swiss sweden norway greece argentina");

const apart = (a, b) => {
  const only = (x, y) => [...x].some((w) => LANDS.has(w) && !y.has(w));
  return only(a, b) && only(b, a);
};

export function leadOf(headline) {
  const m = /^\s*([^:]{6,60}):\s/.exec(nameFold(headline));
  return m && m[1].trim().split(/\s+/).length > 1 ? m[1].trim().toLowerCase() : null;
}

export function overlap(a, b) {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a], shared = [];
  for (const w of small) if (large.has(w)) shared.push(w);
  return { share: small.size ? shared.length / small.size : 0, shared, small: small.size };
}

const SIDES = Object.freeze([
  ["raise raises raised raising lift lifts lifted hike hikes hiked boost boosts boosted increase increases", "cut cuts cutting lower lowers lowered trim trims trimmed reduce reduces reduced slash slashes slashed"],
  ["win wins won winning wins", "lose loses losing lost"],
  ["approve approves approved approval clear clears cleared backs backed", "reject rejects rejected rejection block blocks blocked deny denies denied refuse refuses refused"],
  ["succeed succeeds succeeded success meets met", "fail fails failed failure flop flops"],
  ["beat beats beating top tops topped exceed exceeds", "miss misses missed trail trails"],
  ["open opens opened reopen reopens resume resumes resumed restart restarts launch launches", "halt halts halted close closes closed pause pauses paused suspend suspends suspended shut shuts"],
  ["upgrade upgrades upgraded", "downgrade downgrades downgraded"],
  ["rise rises rising rose jump jumps jumped soar soars soared surge surges surged gain gains climb climbs climbed rally rallies rallied pop pops up", "fall falls falling fell drop drops dropped sink sinks sank dive dives slide slides slid tumble tumbles tumbled plunge plunges plunged slump slumps slumped down"],
  ["buy buys buying acquire acquires acquired agrees agreed signs signed", "scrap scraps scrapped abandon abandons abandoned withdraw withdraws withdrew cancel cancels cancelled canceled ends"],
].map((pair) => Object.freeze(pair.map((s) => set(s)))));

const DENIES = set("deny denies denied denial refutes refuted not no never without false unfounded dismisses dismissed scrap scraps scrapped cancels cancelled canceled withdraws withdrew abandons abandoned");

const STAYS = set("hold holds held holding steady unchanged");

const plainWords = (headline) => nameFold(headline).toLowerCase().match(/[a-z]+(?:n't)?/g) || [];

export function sidesOf(headline) {
  const words = plainWords(headline), out = SIDES.map(([up, down]) => {
    const u = words.some((w) => up.has(w)), d = words.some((w) => down.has(w));
    return u === d ? 0 : u ? 1 : -1;
  });
  return { at: out, denies: words.some((w) => DENIES.has(w)), stays: words.some((w) => STAYS.has(w)) };
}

export const opposed = (a, b) => a.denies !== b.denies || a.stays !== b.stays && (a.at[0] !== 0 || b.at[0] !== 0) || a.at.some((x, i) => x * b.at[i] < 0);

export const figuresOf = (words) => [...words].filter((w) => /^\d/.test(w)).sort();

export function figuresAgree(a, b) {
  const x = figuresOf(a), y = figuresOf(b), [few, many] = x.length <= y.length ? [x, y] : [y, x];
  return few.every((w) => many.includes(w));
}

const sameNames = (a, b) => a.length === b.length && a.every((t) => b.includes(t));

export const tellingOf = (r, names = []) => ({ ...r, words: storyWords(r.text, names), sides: sidesOf(r.text), lead: leadOf(r.text) });

export function sameStory(a, b) {
  if (Math.abs(a.at - b.at) > STORY.HOURS * 3600000) return 0;
  if (a.kind === null || a.kind !== b.kind || !sameNames(a.names, b.names)) return 0;
  if (a.kind === "market" && a.lead && a.lead === b.lead) return 1;
  if (opposed(a.sides, b.sides) || !figuresAgree(a.words, b.words)) return 0;
  const o = overlap(a.words, b.words), named = a.names.length > 0;
  if (o.small < STORY.WORDS) return 0;
  if (named) return o.share >= STORY.NAMED && o.shared.length >= STORY.WORDS ? o.share : 0;
  if (o.share < STORY.PLAIN || !o.shared.some(worded) || apart(a.words, b.words)) return 0;
  return o.shared.length >= STORY.SHARED || !o.shared.every(worded) || o.share >= STORY.SAME ? o.share : 0;
}

export function storyOf(row, others) {
  let best = null, top = 0;
  for (const o of others) {
    const s = sameStory(row, o);
    if (s > top || s > 0 && s === top && o.at < best.at) { best = o; top = s; }
  }
  return best ? { id: best.story, like: top, of: best } : null;
}

const said = (headline) => new Set(nameFold(headline).toLowerCase().match(/[a-z0-9]+/g) || []);

const unsigned = (headline) => nameFold(headline).replace(/\s-\s[A-Za-z]{2,12}\s*$/, "");

export function namedWords(headline) {
  if (shouted(headline)) return null;
  return [...unsigned(headline).matchAll(/\b[A-Z][A-Za-z0-9]*/g)].map((m) => m[0].toLowerCase()).filter((w) => !STOP.has(w) && w.length > 1);
}

function namesStand(a, b) {
  const x = namedWords(a), y = namedWords(b), inA = said(a), inB = said(b);
  return (x === null || x.every((w) => inB.has(w))) && (y === null || y.every((w) => inA.has(w)));
}

export function repeatOf(row, others) {
  let best = null;
  for (const o of others) {
    if (Math.abs(row.at - o.at) > STORY.HOURS * 3600000 || !sameNames(row.offered, o.offered)) continue;
    const s = overlap(row.words, o.words), large = Math.max(row.words.size, o.words.size);
    if (s.small < STORY.COPY || s.shared.length < STORY.SAME * large || best && o.at >= best.at) continue;
    if (figuresOf(row.words).join() === figuresOf(o.words).join() && !opposed(row.sides, o.sides) && namesStand(row.text, o.text)) best = o;
  }
  return best;
}
