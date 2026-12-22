const DIGITS = "\\$?\\d(?:[\\d,.]*\\d)?", COUNT = DIGITS + "\\s?(?:k|m|mm|bn|thousand|million|billion)?";
const HELD = [
  [new RegExp("(?:" + COUNT + ")\\s*(shares?|shs|contracts?|lots?|dollars|bucks|usd)\\b", "gi"), "$1"],
  [new RegExp(DIGITS + "\\s?(?:k|m|mm|bn|thousand|million|billion)\\b", "gi"), "an amount"],
  [new RegExp("\\b(my|have|own|hold|holding|bought|buying|sold|selling|short|long)\\s+(?:about |around |over |some )?" + COUNT + "(?=\\s)", "gi"), "$1"],
  [new RegExp("\\b((?:bought|sold|paid|cost|basis|average|avg|entry|entered|own|hold|holding|in|out)\\b[^.?!,;]{0,28}?\\b(?:at|of|is|for|was)|@|basis|average|avg|entry|paid)\\s+" + DIGITS, "gi"), "$1 a price"],
];
export const unheld = (text) => HELD.reduce((s, [re, to]) => s.replace(re, to), String(text || "")).replace(/\s+/g, " ").trim();
