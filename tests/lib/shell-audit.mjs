export const dialogRead = () => {
  const d = [...document.querySelectorAll("dialog[open]")].pop();
  if (!d) return null;
  const vw = document.documentElement.clientWidth, vh = innerHeight, n = (v) => Math.round(v * 10) / 10;
  const box = (b) => ({ l: n(b.left), t: n(b.top), r: n(b.right), b: n(b.bottom), w: n(b.width), h: n(b.height) });
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const said = (e) => (e.getAttribute("aria-label") || e.textContent || "").trim();
  const range = document.createRange();
  const title = document.getElementById(d.getAttribute("aria-labelledby") || "") || d.querySelector("h1, h2, h3");
  let head = null;
  if (title) {
    range.selectNodeContents(title);
    const line = [...range.getClientRects()].find((q) => q.width > 1);
    const at = line && document.elementFromPoint(Math.min(line.left + 6, vw - 1), line.top + line.height / 2);
    head = { said: title.textContent.trim().slice(0, 60), size: parseFloat(getComputedStyle(title).fontSize), box: line ? box(line) : null, seen: Boolean(at && (title.contains(at) || at.contains(title))) };
  }
  const closes = [...d.querySelectorAll("button, a")].filter((b) => shown(b) && /^(close|done|cancel)\b/i.test(said(b))).map((b) => {
    const q = b.getBoundingClientRect(), style = getComputedStyle(b), cx = q.left + q.width / 2, cy = q.top + q.height / 2;
    const mine = (x, y) => { const e = document.elementFromPoint(Math.max(0, Math.min(vw - 1, x)), Math.max(0, Math.min(vh - 1, y))); return Boolean(e && (e === b || b.contains(e))); };
    const far = (dx, dy) => { let k = 0; while (k < 30 && mine(cx + dx * (k + 1), cy + dy * (k + 1))) k++; return k; };
    const reach = Math.min(far(-1, 0) + far(1, 0) + 1, far(0, -1) + far(0, 1) + 1);
    return { said: said(b).slice(0, 30), box: box(q), reach, seen: mine(cx, cy), drawn: style.fontSize === "0px" || Boolean(b.querySelector("svg")) };
  });
  const rolls = [...d.querySelectorAll("*"), d].filter((e) => shown(e) && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1);
  const cut = getComputedStyle(d).overflowY === "hidden" && d.scrollHeight > d.clientHeight + 1 ? d.scrollHeight - d.clientHeight : 0;
  let low = 0;
  const walk = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
  let node, words = 0;
  while ((node = walk.nextNode())) {
    if (!node.data.trim() || !shown(node.parentElement) || (title && title.contains(node.parentElement)) || node.parentElement.closest("button")) continue;
    range.selectNodeContents(node);
    const q = range.getBoundingClientRect();
    if (q.width < 2 || q.height < 2) continue;
    words++;
    low = Math.max(low, q.bottom);
  }
  return { id: d.id || d.className, vw, vh, box: box(d.getBoundingClientRect()), head, closes, rolls: rolls.map((e) => (e === d ? "dialog" : e.id || e.className || e.tagName)), cut, words, low: n(low), coarse: matchMedia("(pointer: coarse)").matches };
};

export function dialogFaults(r) {
  const bad = [];
  if (!r) return ["NO DIALOG IS OPEN"];
  const { vw, vh, box: q } = r;
  if (q.l < -0.6 || q.t < -0.6 || q.r > vw + 0.6 || q.b > vh + 0.6) bad.push(`IT LEAVES THE SCREEN (${q.l} ${q.t} ${q.r} ${q.b} of ${vw}x${vh})`);
  if (vw < 768 && (q.l > 0.6 || q.r < vw - 0.6 || q.b < vh - 0.6)) bad.push(`ON A PHONE IT DOES NOT SIT ON THE BOTTOM EDGE (${q.l} ${q.r} ${q.b})`);
  if (!r.head || !r.head.box) return bad.concat("IT HAS NO TITLE");
  if (Math.abs(r.head.size - 15) > 0.1) bad.push(`ITS TITLE IS ${r.head.size}px, NOT 15`);
  if (!r.head.seen) bad.push("ITS TITLE IS COVERED OR SCROLLED AWAY");
  if (r.closes.length !== 1) bad.push(`IT HAS ${r.closes.length} WAYS TO CLOSE IN SIGHT (${r.closes.map((c) => c.said).join(", ")})`);
  for (const c of r.closes.slice(0, 1)) {
    const off = (c.box.t + c.box.b) / 2 - (r.head.box.t + r.head.box.b) / 2, side = q.r - c.box.r;
    if (Math.abs(off) > 3) bad.push(`THE CLOSE STANDS ${Math.round(off)}px OFF THE TITLE'S LINE`);
    if (side < 2 || side > 22) bad.push(`THE CLOSE STANDS ${Math.round(side)}px FROM THE RIGHT EDGE`);
    if (c.reach < (r.coarse ? 42 : 24)) bad.push(`THE CLOSE IS A TARGET OF ${c.reach}px`);
    if (!c.seen) bad.push("THE CLOSE IS COVERED");
    if (!c.drawn) bad.push(`THE CLOSE IS THE WORD ${c.said}`);
  }
  if (r.rolls.length > 1) bad.push(`IT SCROLLS IN ${r.rolls.length} PLACES (${r.rolls.join(", ")})`);
  if (r.cut) bad.push(`${r.cut}px OF IT ARE CUT`);
  if (r.words && r.low < r.head.box.b + 8) bad.push("NOTHING STANDS UNDER ITS TITLE");
  return bad;
}
