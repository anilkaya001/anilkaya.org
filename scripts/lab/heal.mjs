export const torn = (text) => /^<{7}(?: |$)/m.test(text);
export function rowsIn(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    const m = /^("(?:[^"\\]|\\.)*"):(\{.*\}|".*"),?$/.exec(line);
    if (!m) continue;
    try { rows.push([JSON.parse(m[1]), JSON.parse(m[2])]); } catch { continue; }
  }
  return rows;
}
export const makersIn = (text) => [...new Set([...text.matchAll(/^\{"v":\d+,"by":("(?:[^"\\]|\\.)*"),/gm)].map((m) => JSON.parse(m[1])))];
