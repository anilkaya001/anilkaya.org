import { RELATIONS } from "../shared/flows-relations.js";
import { industriesOf } from "../shared/flows-attrib.js";
import { SPLIT_FUNDS, cardBars, reactsOf, runRelations, universeNames } from "./flows-legs/relations.mjs";
import { stampNow } from "./flows-legs/stamp.mjs";
import { publish, readStored, targetRefusal } from "./flows-nightly/store.mjs";

export const REBUILD_WIDTH = 8;

export const REBUILD_PRODUCTS = Object.freeze(["relations"]);

async function pooled(items, width, work) {
  let next = 0;
  const lane = async () => { while (next < items.length) await work(items[next++]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(width, items.length)) }, lane));
}

const day = (payload) => (payload && typeof payload.sessionDate === "string" ? payload.sessionDate : null);

export async function rebuildRelations({ read = readStored, write = publish, now = stampNow, width = REBUILD_WIDTH } = {}) {
  const universe = (await read("universe")).payload;
  const session = day(universe);
  if (!session || !Array.isArray(universe.t) || !universe.t.length) throw new Error("the stored universe could not be read, so nothing is rebuilt");
  const meta = (await read("meta")).payload;
  if (day(meta) !== session) {
    throw new Error(`the stored universe is for ${session} and the run record for ${day(meta) || "no session"}: a nightly is in progress or did not finish, so nothing is rebuilt`);
  }
  const names = universeNames(universe), stored = (await read("relations")).payload, prior = industriesOf(stored), days = stored && stored.days && stored.days.day === session ? stored.days : null;
  const wanted = [...new Set([RELATIONS.MARKET, ...names.map((n) => n.t)])];
  const bars = new Map();
  const cards = { session: 0, older: 0, absent: 0, failed: 0 };
  await pooled(wanted, width, async (t) => {
    const got = await read("card:" + t);
    if (!got || got.failed) { cards.failed++; return; }
    const held = cardBars(got.payload);
    if (!held || !held.bars.length) { cards.absent++; return; }
    bars.set(t, held);
    if (day(got.payload) === session) cards.session++;
    else cards.older++;
  });
  if (cards.failed) throw new Error(`${cards.failed} of ${wanted.length} card read(s) failed, so nothing is rebuilt: a payload from part of the cards would call the rest unrelated`);
  await pooled(SPLIT_FUNDS.map((f) => f.t).filter((t) => !wanted.includes(t)), width, async (t) => {
    const held = cardBars((await read("card:" + t)).payload);
    if (held && held.bars.length) bars.set(t, held);
  });
  const built = await runRelations({
    sessionDate: session, generatedAt: now(), universe: names, publish: write,
    barsFor: async (t) => bars.get(t) || null, fetchBars: null, cap: 0, industryOf: (t) => prior.get(t) || null, reacts: reactsOf(universe), days,
  });
  return { ...built, session, cards, line: `${built.line}; cards: ${cards.session} of the session, ${cards.older} older, ${cards.absent} without bars` };
}

const BUILDERS = Object.freeze({ relations: rebuildRelations });

export async function rebuild(product, deps = {}) {
  if (!REBUILD_PRODUCTS.includes(product)) throw new Error(`unknown product ${JSON.stringify(product)}: one of ${REBUILD_PRODUCTS.join(", ")}`);
  return BUILDERS[product](deps);
}

async function main() {
  const product = process.argv[2];
  const refused = targetRefusal();
  if (refused) throw new Error(refused);
  const out = await rebuild(product);
  (out.state === "published" ? console.log : console.warn)(out.line);
  if (out.state !== "published") process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === new URL("file://" + process.argv[1]).href) {
  main().catch((error) => { console.error(`rebuild: ${error.message}`); process.exitCode = 1; });
}
