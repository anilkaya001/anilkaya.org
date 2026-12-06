import { fromBase64 } from "../../shared/flows-identity.js";
import { DRY_SESSION_DATE } from "../flows-nightly/fixtures.mjs";
import { touch } from "./taint.mjs";

export const FAKE_IDENTITY_NAMES = Object.freeze(["SYX001", "SYX002", "SYX003", "SYX004", "SYX005", "SYX006"]);

export const FAKE_PIXEL_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const FAKE_ISSUERS = Object.freeze({
  SYX001: { full_name: "LARKSPUR TOOLING", name: "Larkspur Tooling Inc", logo: "https://img.example.com/logos/syx001.png" },
  SYX002: { full_name: "BRINDLE & OAKE HLDGS", name: "Brindle & Oake Holdings plc", logo: "https://img.example.com/logos/syx002.png" },
  SYX003: { full_name: "PELLAM MARINE CORP", name: null, logo: "https://img.example.com/logos/syx003.png" },
  SYX004: { full_name: "MCALLORY'S OF TARN", name: null, logo: null },
  SYX005: { full_name: "QUILLON 3X SEMI ETF", name: null, logo: "http://img.example.com/logos/syx005.png" },
  SYX006: { full_name: null, name: null, logo: "https://img.example.com/logos/syx006.txt" },
});

export function fakeIdentityDeps() {
  touch("fakeIdentityDeps");
  let at = Date.parse(DRY_SESSION_DATE + "T22:00:00Z");
  const pixel = fromBase64(FAKE_PIXEL_PNG);
  return {
    fixture: true,
    now: () => at,
    readUniverse: async () => ({ sessionDate: DRY_SESSION_DATE, t: FAKE_IDENTITY_NAMES.slice(0, 5) }),
    readRoster: async () => ({ depth: { SYX006: "fund" } }),
    readNames: async () => null,
    listLogos: async () => new Map([["logo:SYX001", null], ["logo:GONE1", null]]),
    uw: async (path) => {
      at += 300;
      const ticker = path.split("/")[3];
      const issuer = FAKE_ISSUERS[ticker];
      if (!issuer) { const error = new Error("404"); error.status = 404; throw error; }
      if (path.endsWith("/info")) return { full_name: issuer.full_name, logo: issuer.logo, sector: "Industrials" };
      if (issuer.name === null) { const error = new Error("404"); error.status = 404; throw error; }
      return { name: issuer.name, exchange: "NYSE" };
    },
    fetchImage: async (url) => {
      at += 200;
      if (url.endsWith(".txt")) return { bytes: new TextEncoder().encode("this is not an image, it is a page of text") };
      return { bytes: pixel };
    },
    resize: null,
  };
}
