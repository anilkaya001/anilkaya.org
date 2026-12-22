import { launch } from "./lib/browser.mjs";
import { SCENARIOS } from "./lib/screen-scenarios.mjs";
const browser = await launch();
console.log("BACK version " + browser.version());
const before = async (page) => {
  page.on("console", (m) => { if (m.text().startsWith("BACK")) console.log(m.text()); });
  await page.addInitScript(() => {
    if (window.top !== window) return;
    const note = (w) => console.log("BACK " + Math.round(performance.now()) + " " + w + " len " + history.length + (window.navigation && navigation.currentEntry ? " at " + navigation.currentEntry.index : ""));
    for (const k of ["pointerdown", "pointerup", "pointercancel", "click", "close", "popstate", "touchend"]) addEventListener(k, (e) => note(k + " " + (e.target && (e.target.id || e.target.className || e.target.tagName) || "page")), true);
    const back = history.back.bind(history), push = history.pushState.bind(history), rep = history.replaceState.bind(history);
    history.back = () => { note("BACK CALLED active " + navigator.userActivation.isActive); back(); setTimeout(() => note("50 ms after back"), 50); setTimeout(() => note("2 s after back"), 2000); };
    history.pushState = (...a) => { note("push " + String(a[2]).slice(-60)); push(...a); };
    history.replaceState = (...a) => { note("replace " + String(a[2]).slice(-60)); rep(...a); };
    if (window.navigation) for (const k of ["navigate", "navigatesuccess", "navigateerror", "currententrychange"]) navigation.addEventListener(k, (e) => note("nav:" + k + " " + (e.navigationType || "") + (e.destination ? " to " + e.destination.index + " " + e.destination.url.slice(-40) : "") + (k === "navigateerror" ? " " + e.message : "")));
  });
};
const got = await SCENARIOS.phone(browser, { before }, {}).catch((e) => ({ bad: [String(e)] }));
console.log("BACK result " + JSON.stringify(got.bad));
await browser.close();
process.exit(1);
