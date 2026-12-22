export const COVER = 0.9, GUTTER = 8, EMPTY = 0.15, ROOM = 4, BAND = 48;
export const MODULES = ".ui-card, .ui-mod, .ft-gchart, .ft-rail, .ftg-card, .ft-strip, .ft-verdict, .ft-dock, .mc-hero, .mk-hero, .flows-head, .ft-hero, .fx-tabs, .sc-top, #hmStrip";

export const wideRead = ({ modules, gutter }) => {
  const main = document.getElementById("flowsMain") || document.querySelector(".flows-main");
  const cs = getComputedStyle(main), mr = main.getBoundingClientRect();
  const area = { l: mr.left + parseFloat(cs.paddingLeft), t: mr.top + parseFloat(cs.paddingTop), r: Math.min(innerWidth, mr.right) - parseFloat(cs.paddingRight), b: Math.min(innerHeight, mr.bottom) - parseFloat(cs.paddingBottom) };
  const shown = (el) => {
    if (el.closest("[inert], [hidden], dialog, [popover]")) return false;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return s.visibility === "visible" && s.display !== "none" && r.width > 8 && r.height > 8 && r.bottom > area.t && r.top < area.b;
  };
  const name = (el) => (el.id ? "#" + el.id : el.tagName.toLowerCase() + "." + String(el.getAttribute("class") || "").split(" ")[0]);
  const cell = 8, cols = Math.max(1, Math.ceil((area.r - area.l) / cell)), rows = Math.max(1, Math.ceil((area.b - area.t) / cell)), grid = new Uint8Array(cols * rows);
  for (const el of main.querySelectorAll(modules)) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    const x0 = Math.max(0, Math.floor((r.left - gutter - area.l) / cell)), x1 = Math.min(cols, Math.ceil((r.right + gutter - area.l) / cell));
    const y0 = Math.max(0, Math.floor((r.top - gutter - area.t) / cell)), y1 = Math.min(rows, Math.ceil((r.bottom + gutter - area.t) / cell));
    for (let y = y0; y < y1; y++) grid.fill(1, y * cols + x0, y * cols + Math.max(x0, x1));
  }
  let lit = 0;
  for (const v of grid) lit += v;
  const band = { h: 0, at: 0 };
  for (let y = 0, from = 0; y <= rows; y++) {
    if (y < rows && !grid.subarray(y * cols, (y + 1) * cols).includes(1)) continue;
    if ((y - from) * cell > band.h) { band.h = (y - from) * cell; band.at = Math.round(area.t + from * cell); }
    from = y + 1;
  }
  const bodyOf = (mod) => mod.querySelector(":scope > .hm-body, :scope > .mk-body, :scope > .hx-b") || null;
  const inkBottom = (body) => {
    let low = body.getBoundingClientRect().top;
    const walk = document.createTreeWalker(body, NodeFilter.SHOW_ELEMENT);
    for (let el = walk.nextNode(); el; el = walk.nextNode()) {
      const picture = el.tagName === "svg" || el.tagName === "CANVAS" || el.tagName === "IMG";
      if (!picture && el.closest("svg")) continue;
      if (!picture && ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
      const s = getComputedStyle(el);
      if (s.visibility !== "visible" || s.display === "none" || el.closest("[hidden]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) low = Math.max(low, r.bottom);
    }
    return low;
  };
  const lists = [], charts = [];
  for (const mod of main.querySelectorAll(".ui-mod")) {
    if (!shown(mod) || !mod.id) continue;
    const body = bodyOf(mod);
    if (!body) continue;
    const br = body.getBoundingClientRect();
    let count = 0, rowH = 0;
    for (const list of body.querySelectorAll(".ui-list, .hm-qlist, ul, ol, tbody, [role=list], .lx-tb")) {
      if (list.closest("[hidden]") || getComputedStyle(list).display === "none") continue;
      const vis = [...list.children].filter((c) => !c.hidden && c.tagName !== "BUTTON" && c.getBoundingClientRect().height > 1);
      if (vis.length > count) { count = vis.length; rowH = vis[vis.length - 1].getBoundingClientRect().height; }
    }
    const all = mod.querySelector(":scope > .ui-mod-h > :is(.hm-all, .mk-all)");
    const said = mod.querySelector(":scope > .ui-mod-h :is(.hm-count, .lx-meta)");
    const nums = said ? (said.textContent.match(/\d+/g) || []).map(Number) : [];
    const free = br.bottom - Math.min(br.bottom, inkBottom(body));
    lists.push({ id: mod.id, rows: count, rowH, free, cut: Boolean(all && !all.hidden && getComputedStyle(all).display !== "none"), total: nums.length ? Math.max(...nums) : 0, tall: br.height });
  }
  for (const el of main.querySelectorAll("svg[viewBox], canvas")) {
    if (!shown(el) || el.closest(".ui-g, .fx-rim, button, a, .ui-seg, .ui-legend")) continue;
    const r = el.getBoundingClientRect();
    if (r.width * r.height < 9000 || r.height < 36) continue;
    let fill = 1;
    if (el.tagName === "svg") {
      const vb = el.viewBox.baseVal, par = el.getAttribute("preserveAspectRatio") || "";
      if (vb && vb.width > 0 && vb.height > 0 && !/none/.test(par)) { const k = Math.min(r.width / vb.width, r.height / vb.height); fill = vb.width * k * vb.height * k / (r.width * r.height); }
    }
    const mod = el.closest(".ui-mod"), body = mod ? bodyOf(mod) : null;
    let spare = 0, share = 0;
    if (body) { const br = body.getBoundingClientRect(); share = r.width * r.height / Math.max(1, br.width * br.height); spare = (br.bottom - Math.min(br.bottom, inkBottom(body))) / Math.max(1, br.height); }
    charts.push({ id: name(mod || el.closest("[id]") || el), kind: el.tagName.toLowerCase(), w: Math.round(r.width), h: Math.round(r.height), fill, share, spare });
  }
  for (const host of main.querySelectorAll(".lx-plot")) {
    const q = host.getBoundingClientRect(), pictures = [...host.querySelectorAll("svg, canvas")];
    if (!shown(host) || !pictures.length || q.width * q.height < 9000 || q.height < 36) continue;
    const over = (r) => Math.max(0, Math.min(r.right, q.right) - Math.max(r.left, q.left)) * Math.max(0, Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)) / (q.width * q.height);
    charts.push({ id: name(host.closest(".ui-mod") || host.closest("[id]") || host), kind: "plot", w: Math.round(q.width), h: Math.round(q.height), fill: Math.max(...pictures.map((p) => over(p.getBoundingClientRect()))), share: 0, spare: 0 });
  }
  return { cover: lit / grid.length, band, area: [Math.round(area.r - area.l), Math.round(area.b - area.t)], lists, charts };
};

export function faultsOf(read, desk = null) {
  const bad = [];
  if (read.cover < COVER) bad.push(`MODULES COVER ${(read.cover * 100).toFixed(1)}% of the ${read.area.join(" x ")} content area, under ${COVER * 100}%`);
  if (read.band && read.band.h > BAND) bad.push(`AN EMPTY BAND ${read.band.h} px TALL LIES ACROSS THE PAGE at ${read.band.at} px, over the ${BAND} px a row of controls takes`);
  for (const l of read.lists) {
    if (l.rows < 1 || l.rowH < 1) continue;
    if (l.cut && l.free >= l.rowH + ROOM) bad.push(`${l.id}: A LIST IS CUT with room for another row (${l.rows} rows of ${Math.round(l.rowH)} px shown, ${Math.round(l.free)} px free under it)`);
    else if (l.total > l.rows && l.free >= l.rowH + ROOM) bad.push(`${l.id}: A LIST SHOWS ${l.rows} OF ${l.total} with ${Math.round(l.free)} px free under it, room for another ${Math.round(l.rowH)} px row`);
    const was = desk && desk.lists.find((d) => d.id === l.id);
    if (was && l.rows < was.rows) bad.push(`${l.id}: shows ${l.rows} rows where 1440x820 shows ${was.rows}`);
  }
  for (const c of read.charts) {
    if (c.fill < 1 - EMPTY) bad.push(`${c.id}: A CHART LEAVES ${Math.round((1 - c.fill) * 100)}% OF ITS BOX EMPTY (a ${c.kind} ${c.w} x ${c.h} px drawn from a narrower picture)`);
    else if (c.share >= 0.2 && c.spare > EMPTY) bad.push(`${c.id}: A CHART'S MODULE IS ${Math.round(c.spare * 100)}% EMPTY under it`);
  }
  return [...new Set(bad)];
}
