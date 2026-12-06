const STAMP = /^\d{4}-\d\d-\d\dT[\d:.]+Z /;
const HEAD = /^\s*#\s+suite\s+result\s+seconds\b/;
const RULE = /^\s*-+(?:\s+-+){3,4}\s*$/;

export function parseRunLog(text) {
  const lines = String(text).split(/\r?\n/).map((line) => line.replace(STAMP, ""));
  const rows = [];
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!HEAD.test(lines[i]) || !RULE.test(lines[i + 1])) continue;
    const spans = [...lines[i + 1].matchAll(/-+/g)].map((m) => [m.index, m.index + m[0].length]);
    const cell = (line, c) => (spans[c] ? line.slice(spans[c][0], spans[c][1]).trim() : "");
    for (let k = i + 2; k < lines.length && lines[k].trim(); k++) {
      const name = cell(lines[k], 1), seconds = cell(lines[k], 3);
      if (!/^\d+$/.test(cell(lines[k], 0)) || !name) break;
      rows.push({ name, result: cell(lines[k], 2), seconds: /^\d+(?:\.\d+)?$/.test(seconds) ? Number(seconds) : null });
    }
  }
  return rows;
}

export function medianOf(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const n = sorted.length;
  if (!n) return null;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

export function foldMedians(logs) {
  const samples = new Map();
  for (const text of logs) {
    for (const row of parseRunLog(text)) {
      if (row.result !== "passed" || row.seconds === null) continue;
      if (!samples.has(row.name)) samples.set(row.name, []);
      samples.get(row.name).push(row.seconds);
    }
  }
  return new Map([...samples].map(([name, list]) => [name, { medianS: Math.round(medianOf(list) * 10) / 10, samples: list.length }]));
}

export function planMedians(entries, medians, { floorS = 300, factor = 3, stepS = 30 } = {}) {
  const changes = [];
  const timeouts = [];
  const unmeasured = [];
  for (const entry of entries) {
    const got = medians.get(entry.name);
    if (!got) unmeasured.push(entry.name);
    else if (entry.medianS !== got.medianS) changes.push({ name: entry.name, from: entry.medianS ?? null, to: got.medianS, samples: got.samples });
    const median = got ? got.medianS : entry.medianS || 0;
    const least = Math.max(floorS, Math.ceil(factor * median));
    if (Number.isFinite(entry.timeoutS) && entry.timeoutS < least) timeouts.push({ name: entry.name, from: entry.timeoutS, to: Math.ceil(least / stepS) * stepS });
  }
  const known = new Set(entries.map((e) => e.name));
  const unknown = [...medians.keys()].filter((name) => !known.has(name)).sort();
  return { changes, timeouts, unmeasured: unmeasured.sort(), unknown };
}
