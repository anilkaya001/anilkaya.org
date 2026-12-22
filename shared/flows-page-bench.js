const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const benchTop = ({ id, title, tabs = [], label = "" }) =>
  `<div class="mc-top"><header class="flows-head mc-head" data-fx-hero><h1 id="fxTitle">${esc(title)}</h1><p class="lx-meta mc-meta" id="${id}Meta"></p></header><i class="bx-top" data-fx-hero aria-hidden="true"></i>` +
  (tabs.length > 1 ? `<div class="mc-tabs" role="tablist" aria-label="${esc(label)}" id="${id}Tabs">` + tabs.map(([key, name], i) =>
    `<button type="button" role="tab" id="${id}T-${key}" class="mc-tab" aria-controls="${id}V-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-v="${key}">${esc(name)}</button>`).join("") + `</div>` : "") + `</div>`;

export const benchSay = (id) => `<div class="bx-say" id="${id}Say"><p class="bx-say-t">\u2060</p><p class="bx-say-r"></p></div>`;

export const benchPane = (id, title, { cls = "", acts = "", body = "", off = false } = {}) =>
  `<section class="ui-card ui-mod bx-p${cls ? " " + cls : ""}" id="${id}" aria-labelledby="${id}T"${off ? " hidden" : ""}><header class="ui-mod-h"><h2 class="ui-mod-t" id="${id}T">${esc(title)}</h2><span class="lx-meta" id="${id}M"></span><span class="ui-mod-sp"></span>${acts}</header><div class="bx-b" id="${id}B">${body}</div></section>`;

export const benchView = (id, key, panes, on = false) =>
  `<div class="bx-view" id="${id}V-${key}" role="tabpanel" aria-labelledby="${id}T-${key}" data-v="${key}"${on ? "" : " hidden"}>${panes.join("")}</div>`;

export const benchStatus = (id, text) => `<p class="visually-hidden" id="${id}Status" role="status">${esc(text)}</p>`;
