export const OUTLETS = Object.freeze({
  bbg: "Bloomberg", bloomberg: "Bloomberg", bloombergnews: "Bloomberg", rtrs: "Reuters", reuters: "Reuters", wsj: "The Wall Street Journal", thewallstreetjournal: "The Wall Street Journal",
  ft: "Financial Times", financialtimes: "Financial Times", cnbc: "CNBC", axios: "Axios", nyt: "The New York Times", newyorktimes: "The New York Times", thenewyorktimes: "The New York Times",
  information: "The Information", theinformation: "The Information", wapo: "The Washington Post", washingtonpost: "The Washington Post", politico: "Politico", semafor: "Semafor", ap: "AP", apnews: "AP",
  nbc: "NBC News", nbcnews: "NBC News", cbs: "CBS News", cbsnews: "CBS News", abc: "ABC News", abcnews: "ABC News", cnn: "CNN", foxbusiness: "Fox Business", foxnews: "Fox News", nikkei: "Nikkei",
  nikkeiasia: "Nikkei Asia", scmp: "South China Morning Post", n12: "N12", kyodo: "Kyodo News", yonhap: "Yonhap", barrons: "Barron's", marketwatch: "MarketWatch", businessinsider: "Business Insider",
  theverge: "The Verge", techcrunch: "TechCrunch", theguardian: "The Guardian", guardian: "The Guardian", handelsblatt: "Handelsblatt", lesechos: "Les Echos", economist: "The Economist",
  theeconomist: "The Economist", dowjones: "Dow Jones", mni: "MNI", caixin: "Caixin", punchbowl: "Punchbowl News", punchbowlnews: "Punchbowl News", bbc: "BBC", skynews: "Sky News", npr: "NPR",
});

export const OUTLET_HOSTS = Object.freeze({
  "bloomberg.com": "Bloomberg", "reuters.com": "Reuters", "wsj.com": "The Wall Street Journal", "ft.com": "Financial Times", "cnbc.com": "CNBC", "axios.com": "Axios", "nytimes.com": "The New York Times",
  "theinformation.com": "The Information", "washingtonpost.com": "The Washington Post", "politico.com": "Politico", "semafor.com": "Semafor", "apnews.com": "AP", "nbcnews.com": "NBC News",
  "cbsnews.com": "CBS News", "abcnews.go.com": "ABC News", "cnn.com": "CNN", "foxbusiness.com": "Fox Business", "foxnews.com": "Fox News", "asia.nikkei.com": "Nikkei Asia", "scmp.com": "South China Morning Post",
  "barrons.com": "Barron's", "marketwatch.com": "MarketWatch", "businessinsider.com": "Business Insider", "theverge.com": "The Verge", "techcrunch.com": "TechCrunch", "theguardian.com": "The Guardian",
  "economist.com": "The Economist", "bbc.com": "BBC", "bbc.co.uk": "BBC", "npr.org": "NPR", "yna.co.kr": "Yonhap",
});

const ENTITY = Object.freeze({ amp: "&", quot: "\"", apos: "'", nbsp: " ", ndash: "\u2013", mdash: "\u2014", rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201d", ldquo: "\u201c", hellip: "\u2026" });
const UNSEEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
const ADDRESS = /[\s.,;:(\[]*(?:https?:\/\/|www\.)([^\s]*)/gi;
const TAIL = /[\s\-\u2013\u2014|:;,.]+$/;
const LEAST = 12;

const key = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const own = (table, k) => (Object.hasOwn(table, k) ? table[k] : null);

export function plainText(raw) {
  if (typeof raw !== "string") return "";
  return raw.normalize("NFC").replace(/&(?:#(\d{2,6})|#x([0-9a-f]{2,5})|([a-z]{2,6}));/gi, (whole, dec, hex, word) => {
    if (word) return own(ENTITY, word.toLowerCase()) ?? whole;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code >= 32 && code !== 60 && code !== 62 && code <= 0xffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCharCode(code) : whole;
  }).replace(UNSEEN, " ").replace(/\s+/g, " ").trim();
}

export function outletOfHost(address) {
  const host = String(address).toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0];
  const parts = host.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const said = own(OUTLET_HOSTS, parts.slice(i).join("."));
    if (said !== null) return said;
  }
  return null;
}

export function headlineOf(raw) {
  let text = plainText(raw);
  let outlet = null, addressed = false;
  text = text.replace(ADDRESS, (whole, rest) => {
    addressed = true;
    if (outlet === null) outlet = outletOfHost(rest);
    return " ";
  }).replace(/\s+/g, " ").trim();
  if (addressed) text = text.replace(TAIL, "");
  const cut = /^(.+)\s+[-\u2013\u2014]\s+([^-\u2013\u2014()]{2,28})$/.exec(text) || /^(.+)\s+\(([^()]{2,28})\)$/.exec(text);
  if (cut) {
    const said = own(OUTLETS, key(cut[2]));
    if (said !== null && cut[1].length >= LEAST) {
      outlet = said;
      text = cut[1].replace(TAIL, "");
    }
  }
  const tag = /^\$[A-Z][A-Z.]{0,6}\s+(\S.*)$/.exec(text);
  if (tag && tag[1].length >= LEAST) text = tag[1];
  return { text: text || null, outlet };
}
