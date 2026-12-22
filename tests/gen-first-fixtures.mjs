import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { interpreter } from "../scripts/lab/python.mjs";

const HEAD = "import numpy as np\nimport matplotlib.pyplot as plt\nrng = np.random.default_rng(7)\nx = np.linspace(0, 10, 120)\n";
export const LESSONS = {
  lines: { sheets: [[360, 520], [500, 520]], code: `${HEAD}plt.figure(figsize=(6, 3.7))\nplt.plot(x, np.sin(x), label="the wave")\nplt.plot(x, np.cos(x) - 0.4, "--", label="the other, -> later")\nplt.axhline(0, color="C3", lw=1)\nplt.axvspan(2, 3, color="C1", alpha=0.15)\nplt.text(6, 0.8, "a word < here", fontsize=12)\nplt.xlabel("hours since noon")\nplt.ylabel("height, metres")\nplt.legend()` },
  cloud: { sheets: [[360, 520], [760, 520]], code: `${HEAD}u = rng.normal(size=90)\nplt.figure(figsize=(6, 3.7))\nplt.scatter(u, 2 * u + rng.normal(size=90), s=18, alpha=0.6, label="ninety people")\nplt.scatter([0], [0], s=90, color="C2", label="the mean")\nplt.plot([-3, 3], [-6, 6], color="C1", label="the line")\nplt.errorbar([-2, 0, 2], [-4, 0, 4], yerr=[1, 0.6, 1], fmt="o", color="C2")\nplt.xlabel("hours")\nplt.ylabel("score")\nplt.title("Ninety people and a line")` },
  piles: { sheets: [[360, 520], [800, 460]], code: `${HEAD}fig, (a, b) = plt.subplots(1, 2, figsize=(8, 3.4))\na.hist(rng.normal(size=400), bins=24, color="C1")\na.set_title("four hundred draws")\nb.bar(["one", "two", "three"], [3, -1.5, 2.2], color="C0")\nb.fill_between([0, 1, 2], [0, 0.5, 1], [0.2, 0.9, 1.6], color="C2", alpha=0.3)\nb.set_xticks([0, 1, 2])\nb.set_xticklabels(["one", "two", "three"], rotation=30)\nb.set_ylabel(r"share $\\frac{\\hat{\\beta}^2}{n}$")\nb.text(0.4, 2.6, "leaning", rotation=40, fontsize=11)` },
};
export const lessonsHash = () => createHash("sha256").update(JSON.stringify(LESSONS)).digest("hex");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const py = interpreter(), made = {}, by = await py.versions();
  for (const [name, { sheets, code }] of Object.entries(LESSONS)) {
    const r = await py.run(name, code, { draw: true, sheets, seed: 1 });
    if (!r.ok || r.slip) throw new Error(`${name}: ${r.error || r.slip}`);
    made[name] = r.figs.map((figs) => JSON.parse(figs[0]));
  }
  await py.end();
  writeFileSync(new URL("./fixtures-first.json", import.meta.url), `${JSON.stringify({ provenance: { generator: "tests/gen-first-fixtures.mjs", lessons: lessonsHash(), by, nature: "figures of three made-up lessons as the lab's own Python draws them" }, made })}\n`);
  console.log(by, Object.entries(made).map(([name, list]) => `${name} ${list.map((f) => f.svg.length)}`).join("; "));
}
