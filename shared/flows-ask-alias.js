export const ALIASES = Object.freeze({
  google: "GOOGL", facebook: "META", instagram: "META", youtube: "GOOGL", square: "XYZ", "s and p": "SPY", "s and p 500": "SPY", "sp500": "SPY", "s p 500": "SPY",
  nasdaq: "QQQ", "nasdaq 100": "QQQ", "russell": "IWM", "russell 2000": "IWM", "dow": "DIA", "dow jones": "DIA", berkshire: "BRKB", "gold miners": "GDX", "junior gold miners": "GDXJ", "silver miners": "SIL", "copper miners": "COPX",
  "bitcoin miners": "MARA", bitcoin: "IBIT", ether: "ETHA", ethereum: "ETHA", oil: "USO", "natural gas": "UNG", "long bonds": "TLT", treasuries: "TLT", "emerging markets": "EEM", gold: "GLD", silver: "SLV",
});

export const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").toLowerCase()
  .replace(/['\u2019\u02bc`]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9.$]+/g, " ").trim();

export const STAND_IN = Object.freeze({ SPX: "SPY", SPXW: "SPY", XSP: "SPY", NDX: "QQQ", NDXP: "QQQ", RUT: "IWM", RUTW: "IWM", MRUT: "IWM", DJX: "DIA" });

export function oneEdit(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export function nearEdit(a, b) {
  if (oneEdit(a, b)) return 1;
  if (a.length < 8 || Math.abs(a.length - b.length) > 2 || a[0] !== b[0]) return 0;
  for (let i = 0; i <= a.length; i++) {
    if (i < a.length && oneEdit(a.slice(0, i) + a.slice(i + 1), b)) return 2;
    if (i + 1 < a.length && oneEdit(a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2), b)) return 2;
    if (i < b.length && oneEdit(a.slice(0, i) + b[i] + a.slice(i), b)) return 2;
    if (i < a.length && i < b.length && oneEdit(a.slice(0, i) + b[i] + a.slice(i + 1), b)) return 2;
  }
  return 0;
}
