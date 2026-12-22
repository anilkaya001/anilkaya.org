import { isEarlyCloseDay } from "./flows-freshness.js";

export const FIELD_TITLE = "Field";

export const FIELD_DESCRIPTION = "Every name in the options universe on one plane, placed by how the names move together, with six lenses and a replay of the session.";

export const FIELD_STYLES = Object.freeze([]);

export const FIELD_SHEET = "/assets/css/flows-field.css";

export const FIELD_SCRIPTS = Object.freeze([
  "/assets/js/flows-fresh.js", "/assets/js/flows-rt.js", "/assets/js/flows-field-model.js", "/assets/js/flows-field-read.js", "/assets/js/flows-field-paint.js",
  "/assets/js/flows-field-ink.js", "/assets/js/flows-field-panels.js", "/assets/js/flows-field.js",
]);

export const FIELD_LENSES = Object.freeze([["move", "Move"], ["flow", "Flow"], ["vol", "Volatility"], ["premium", "Vol premium"], ["dealers", "Dealers"], ["reports", "Reports"]].map(Object.freeze));

export const FIELD_GLYPH = '<circle cx="12" cy="11" r="3.1" fill="currentColor" stroke="none"/><circle cx="5.2" cy="6.6" r="1.7" fill="currentColor" stroke="none"/><circle cx="18.8" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="6.4" cy="17.4" r="2.1" fill="currentColor" stroke="none"/><circle cx="17.6" cy="17.8" r="1.6" fill="currentColor" stroke="none"/><path d="M7 7.6l2.6 1.6M17 7.4l-2.6 1.8M8 16l2.2-2.4M16.4 16.6l-2.2-3" opacity=".55"/>';

const PLAY = '<svg class="ui-g fld-g" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="fld-g-play" d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/><path class="fld-g-stop" d="M7.5 5.5h3v13h-3zM13.5 5.5h3v13h-3z" fill="currentColor" stroke="none"/></svg>';

const DAY_MS = 86400000;

export function halfDays(now, back = 10, ahead = 20) {
  const out = [];
  for (let k = -back; k <= ahead; k++) {
    const day = new Date(now + k * DAY_MS).toISOString().slice(0, 10);
    if (isEarlyCloseDay(day)) out.push(day);
  }
  return out;
}

export function fieldBody(glyph, now = Date.now()) {
  const half = halfDays(now);
  return `
  <p class="visually-hidden" id="fldStatus" role="status">Loading the field\u2026</p>
  <div class="fld" id="fld" data-view="map" data-state="pending"${half.length ? ` data-half="${half.join(" ")}"` : ""}>
    <div class="mc-top" data-fx-row>
      <header class="flows-head mc-head" data-fx-hero><h1 id="fxTitle">${FIELD_TITLE}</h1></header>
      <div class="mc-tabs" id="fldLens" role="tablist" aria-label="What the colour says">${FIELD_LENSES.map(([id, label], k) => `<button type="button" class="mc-tab" role="tab" id="fldL-${id}" data-v="${id}" aria-selected="${k === 0}" aria-controls="fldPlane"${k ? ' tabindex="-1"' : ""}>${label}</button>`).join("")}</div>
      <p class="lx-meta mc-meta" id="fldStamp"></p>
    </div>
    <div class="fld-say">
      <p class="fld-said" id="fldSaid"></p>
      <div class="fld-tools" id="fldTools">
        <button type="button" class="lx-ib fld-sm" id="fldSeek" aria-label="Fly to a name">${glyph("search")}</button>
        <button type="button" class="lx-ib fld-sm" id="fldViewB" aria-label="Show as a list" aria-pressed="false">${glyph("list")}</button>
        <div class="fld-find" id="fldFind" role="search">
          ${glyph("search")}
          <input id="fldQ" type="text" role="combobox" inputmode="search" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Fly to a name" aria-label="Fly to a name" aria-autocomplete="list" aria-expanded="false" aria-controls="fldHits">
          <ul class="fld-hits" id="fldHits" role="listbox" aria-label="Names" hidden></ul>
        </div>
      </div>
    </div>
    <div class="fld-map" id="fldMap">
      <div class="fld-plane" id="fldPlane" role="group" aria-label="The field. Arrow keys move between names, Enter opens one.">
        <a class="fld-cur" id="fldCur" href="/flows/ticker/" hidden></a>
      </div>
      <p class="fld-notes" id="fldNotes" hidden></p>
      <div class="fld-zoom" id="fldZoom" role="group" aria-label="Zoom">
        <button type="button" class="lx-ib" id="fldIn" aria-label="Zoom in"><span aria-hidden="true">+</span></button>
        <button type="button" class="lx-ib" id="fldOut" aria-label="Zoom out"><span aria-hidden="true">\u2212</span></button>
        <button type="button" class="lx-ib" id="fldAll" aria-label="Show the whole field"><svg class="ui-g" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/></svg></button>
      </div>
      <p class="fld-idea" id="fldIdea">Near lights move together</p>
      <section class="ui-card fld-list" id="fldList" aria-labelledby="fldListT" hidden></section>
      <div class="fld-wait" id="fldWait"><p>Placing every name\u2026</p></div>
    </div>
    <div class="fld-lane">
      <section class="ui-card fld-key" id="fldKey" aria-labelledby="fldKeyT" hidden></section>
      <section class="ui-card fld-side fld-top" id="fldTop" aria-labelledby="fldTopT" hidden></section>
      <section class="ui-card fld-side fld-peek" id="fldPeek" aria-labelledby="fldPeekT" hidden></section>
      <div class="fld-chips" id="fldChips" role="group" aria-label="Names furthest out" hidden></div>
    </div>
    <section class="ui-card fld-time" id="fldTime" aria-label="The session" hidden>
      <button type="button" class="fld-play" id="fldPlay" aria-label="Replay the session">${PLAY}</button>
      <div class="fld-clock"><output id="fldClock" for="fldAt"></output><small id="fldDay"></small><button type="button" class="ui-more" id="fldNow" hidden>Back to now</button></div>
      <div class="fld-track" id="fldTrack"><div class="fld-bars" id="fldBars" aria-hidden="true"></div><input type="range" id="fldAt" min="0" max="390" step="1" value="390" aria-label="Minute of the session"><div class="fld-hours" id="fldHours" aria-hidden="true"></div></div>
      <p class="fld-sum"><span id="fldSum"></span><span id="fldLean"></span></p>
    </section>
  </div>
`;
}
