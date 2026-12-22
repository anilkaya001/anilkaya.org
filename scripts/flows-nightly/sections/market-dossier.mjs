import { MARKET } from "../../../shared/flows-market-dossier.js";
import { nightDossier } from "../../../shared/flows-market-past.js";
import { heldThemes } from "../../../shared/flows-market-themes.js";
import { ARCHIVE_DATE_RE, publish, publishedStore, readStored } from "../store.mjs";

export const MARKET_DOSSIER_KEY = "market-dossier";

const FROM = Object.freeze({
  tide: "tide-daily", pulse: "pulse", universe: "universe", regime: "regime", dispersion: "dispersion", alerts: "flowalerts", events: "events", macro: "macro",
  market: "market", relations: "relations", track: "scoretrack", long: "board:long", short: "board:short", watch: "board:watch", focus: "focus", spy: "card:SPY", qqq: "card:QQQ", iwm: "card:IWM", press: "press:SPY",
});

const marketInputs = (store) => Object.fromEntries(Object.entries(FROM).map(([name, key]) => [name, store[key]]));

export async function marketNight({ sessionDate, generatedAt }, { store, read, put }) {
  const held = await read(MARKET_DOSSIER_KEY);
  if (!held || held.failed) throw new Error("the stored one could not be read (" + ((held && (held.detail || held.status)) || "no answer") + "), so its ledger is kept and nothing is written");
  if (held.payload && held.payload.session > sessionDate) return { why: "the stored one is of " + held.payload.session + ", a later session" };
  const inputs = { ...marketInputs(store), prior: held.payload, log: (kind, error) => console.warn(`  market dossier: ${kind} could not be built (${error.message})`) };
  const built = nightDossier(inputs, { session: sessionDate, generatedAt, cardOf: (t) => store["card:" + t], histOf: (t) => store["hist:" + t] });
  if (!built) throw new Error("no dossier for " + sessionDate);
  const whole = built.order.filter((k) => built.packets[k].status !== "withheld");
  if (whole.length < 2) return { why: "fewer than two packets hold tonight" };
  await put(MARKET_DOSSIER_KEY, built);
  const past = built.past || {}, years = [past.night, past.close].map((p) => (p ? p.n : 0));
  return { built, packets: whole.length, facts: whole.reduce((n, k) => n + built.packets[k].facts.length, 0), held: heldThemes(built).map((t) => t.code), ledger: built.hist.d.length, years, cut: built.cut || [], bytes: Buffer.byteLength(JSON.stringify(built)) };
}

export async function runMarketDossierStage(ctx) {
  const { stages, sessionDate, generatedAt } = ctx;
  if (!ARCHIVE_DATE_RE.test(String(sessionDate || ""))) {
    stages.skip("market-dossier", "no session date");
    return;
  }
  await stages.run("market-dossier", async () => {
    const out = await marketNight({ sessionDate, generatedAt }, { store: publishedStore, read: readStored, put: publish });
    if (!out.built) {
      console.warn(`  market dossier: ${out.why} \u2014 nothing written, the stored row stands`);
      return;
    }
    stages.detail({ packets: out.packets, facts: out.facts, held: out.held.length, ledger: out.ledger, past: out.years[0], bytes: out.bytes });
    if (out.cut.length) console.warn(`  market dossier: cut to fit ${MARKET.capBytes} bytes: ${out.cut.join(", ")}`);
    console.log(`  market dossier: ${out.packets} of ${out.built.order.length} packets, ${out.bytes} of ${MARKET.capBytes} bytes, ${out.ledger} sessions in its ledger, ${out.years[0]} past sessions of tonight's names and ${out.years[1]} of the names read live; holds ${out.held.join(", ") || "no pattern"}`);
  }, (error) => {
    if (error && error.fixtureLeak) throw error;
    console.warn(`  market dossier: ${error.message} \u2014 the stored row stands`);
  });
}
