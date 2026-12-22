(function () {
  "use strict";
  var UI = window.FlowsUI;
  if (!UI || UI.asset) return;

  var NAMES_URL = "/api/flows/names";
  var LOGO_URL = "/flows/logo";
  var TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
  var S = { flight: null, status: "idle", at: new Map(), waiting: [], forms: new Map() };
  var HELD = /^(?:technology|technologies|systems|platforms|markets|group|global|holdings?|international|companies|worldwide|communications|automotive|wholesale|financial|pharmaceuticals?|therapeutics|sciences|software|computers?|computing|quantum|enterprise|us)$/;
  var KNOWN = new Set(("abercrombie accenture adobe airbnb albemarle alcoa allstate altria amgen anthropic applovin astrazeneca autodesk biogen blackrock blackstone boeing broadcom carvana cencora cerebras chevron chipotle cigna cisco citigroup cloudflare coinbase comcast conocophillips corning costco coupang danaher datadog dell docusign doordash duolingo dynatrace ebay equinix etsy expedia exxonmobil fedex figma fortinet gamestop gilead halliburton hasbro honeywell humana illumina intuit invesco jabil klarna kohl's kroger lennar lowe's lululemon lumentum lyft macy's marriott marvell mastercard mattel mcdonald's medtronic merck micron microsoft moderna mondelez mongodb nebius netflix newmont nike novavax nucor nvidia okta oklo oneok palantir paychex paypal pepsico pfizer pinterest qualcomm quantinuum rambus reddit regeneron rigetti rivian robinhood roblox salesforce samsara sandisk schlumberger seagate shopify sirius skydance sofi sonos spotify starbucks synopsys teladoc teradyne tesla trulieve twilio uber ulta uipath unitedhealth verizon vertiv vistra walmart wayfair wendy's workday zillow zoetis zscaler").split(" "));
  var LOOSE = new Set(["best buy", "clear secure", "energy fuels", "energy transfer", "expand energy", "first solar", "five below", "formula one", "genuine parts", "global payments", "on holding", "quantum computing", "realty income", "royal gold", "super group", "surgery partners", "uranium energy", "usa rare earth", "waste management"]);
  var NEVER = new Set(["nasdaq", "dow", "monday"]);
  var ALIAS = { alphabet: "GOOGL", amd: "AMD", citi: "C", disney: "DIS", facebook: "META", google: "GOOGL", ibm: "IBM", instagram: "META", jpmorgan: "JPM", spacex: "SPCX", youtube: "GOOGL" };
  var TAGGED = { gm: "GM", ups: "UPS" };
  var JOIN = /^(?:of|and|the|&)$/;
  var INNER = /[a-z][A-Z]|[A-Z]&[A-Z]|[A-Za-z]-[A-Z]/;
  var LISTED = /\((?:NYSE(?: American| Arca)?|NASDAQ|AMEX|CBOE)\s*:\s*([A-Z][A-Z.]{0,5})\b/i;
  var CASH = /(?:^|[\s(])\$([A-Z]{1,5})(?=[\s,.:;)!?]|$)/;
  var TOPICS = [
    ["coins", "Crypto", /\b(?:bitcoin|ether|ethereum|solana|crypto\w*|stablecoins?|tokeni[sz]\w+|blockchain|defi)\b/i],
    ["health", "Health", /\b(?:\w*virus|covid|mers|flu|measles|vaccin\w+|diseases?|outbreak|cancer|tumou?rs?|sepsis|fda|hhs|cdc|hospitals?|patients?|clinical|medic(?:al|are|aid|ine|ines|ation)|pharma\w*|drugs?|glp-1|organ donors?)\b/i],
    ["conflict", "Conflict", /\b(?:war|wars|militias?|missiles?|troops|gaza|israel|iran|ukraine|russian?|military|navy|naval|blockade|ceasefire|truce|defen[cs]e (?:ministry|forces?)|airstrikes?|drone strikes?|sanctions)\b/i],
    ["law", "Law", /\b(?:sec|doj|ftc|court|lawsuits?|sues?|sued|judge|jury|fraud|charges|charged|antitrust|settle(?:s|d|ment)|subpoena\w*|indict\w+|probe|senate|congress|legislation|ruling|patents?)\b/i],
    ["energy", "Energy", /\b(?:oil|crude|opec\+?|natural gas|gasoline|lng|solar|nuclear|uranium|rig count|refiner\w+|pipelines?|electricity|power grid|barrels?)\b/i],
    ["economy", "Economy", /\b(?:fed|ecb|boj|inflation|cpi|pce|gdp|payrolls?|jobless|unemployment|treasur\w+|yields?|rate (?:cut|hike)s?|tariffs?|recession|stock market|dow|s&p|futures|sentiment|central bank|debt ceiling|economy|economic)\b/i],
    ["technology", "Tech", /\b(?:ai|artificial intelligence|chips?|chipmakers?|semiconductors?|software|cyber\w*|hack\w*|cloud|data cent(?:er|re)s?|quantum|robot\w*|web|apps?|gpus?|cpus?|servers?|satellites?|openai|deepseek|claude|chatgpt|gemini)\b/i],
    ["economy", "Economy", /\b(?:stocks|shares|earnings|bonds?|ipos?|nasdaq|markets?|investors?|banks?)\b/i],
    ["page", "News", /^/],
  ];
  var ART = {
    page: "M5.5 3.5h6l3 3v10h-9zM11.5 3.5v3h3M8 10h4M8 13h4",
    health: "M8 4h4v4h4v4h-4v4H8v-4H4V8h4z",
    conflict: "M10 3.5l5.5 2v4.600c0 3.200-2.200 5.300-5.5 6.400-3.300-1.100-5.5-3.200-5.5-6.400V5.5z",
    law: "M10 4v12M7 16h6M4.5 6.5h11M4.5 6.5l-2 5h4zM15.5 6.5l-2 5h4z",
    coins: "M4.5 6.800c0-1.300 2.5-2.300 5.5-2.300s5.5 1 5.5 2.300-2.5 2.300-5.5 2.300-5.5-1-5.5-2.300zM4.5 6.800v3.200c0 1.300 2.5 2.300 5.5 2.300s5.5-1 5.5-2.300V6.800M4.5 10v3.200c0 1.300 2.5 2.300 5.5 2.300s5.5-1 5.5-2.300V10",
    energy: "M11 3.5L5.5 11H10l-1 5.5L14.5 9H10z",
    technology: "M6 6h8v8H6zM8 3.5V6M12 3.5V6M8 14v2.5M12 14v2.5M3.5 8H6M3.5 12H6M14 8h2.5M14 12h2.5",
    economy: "M3.5 8L10 4l6.5 4zM5.5 8v6M10 8v6M14.5 8v6M3.5 16.5h13",
  };

  function index(body) {
    var out = new Map();
    if (!body || body.v !== 1 || !Array.isArray(body.t) || !Array.isArray(body.nm) || !Array.isArray(body.lg)) return out;
    if (body.nm.length !== body.t.length || body.lg.length !== body.t.length) return out;
    var fr = Array.isArray(body.fr) && body.fr.length === body.t.length ? body.fr : null;
    var sn = Array.isArray(body.sn) && body.sn.length === body.t.length ? body.sn : null;
    for (var i = 0; i < body.t.length; i++) {
      var t = body.t[i];
      if (typeof t !== "string" || !TICKER.test(t)) continue;
      var nm = typeof body.nm[i] === "string" && body.nm[i] ? body.nm[i] : null;
      var lg = Number.isInteger(body.lg[i]) && body.lg[i] > 0 ? body.lg[i] : 0;
      out.set(t, [nm, lg, lg > 0 && fr !== null && fr[i] === 1 ? 1 : 0, sn !== null && typeof sn[i] === "string" && sn[i] ? sn[i] : nm]);
    }
    return out;
  }

  function name(t) {
    var e = S.at.get(t);
    return e ? e[0] : null;
  }

  function short(t) {
    var e = S.at.get(t);
    return e ? e[3] : null;
  }

  function version(t) {
    var e = S.at.get(t);
    return e ? e[1] : 0;
  }

  function framed(t) {
    var e = S.at.get(t);
    return e ? e[2] === 1 : false;
  }

  function words(text) {
    return String(text).replace(/\u2019/g, "'").split(/\s+/).map(function (w) {
      var core = w.replace(/^["'\u201c\u2018([]+/, "").replace(/[.,:;!?"\u201d)\]]+$/, "");
      return { raw: core, low: core.toLowerCase().replace(/\.com$/, ""), bare: core.toLowerCase().replace(/'s?$/, ""), last: /[,:;!?)\]]$/.test(w) };
    }).filter(function (w) { return w.raw; });
  }

  function learn() {
    var put = function (list, t) {
      if (!list.length) return;
      var held = S.forms.get(list[0]);
      if (held) held.push([list, t]); else S.forms.set(list[0], [[list, t]]);
    };
    S.forms = new Map();
    S.at.forEach(function (e, t) {
      var full = words(e[3]).map(function (w) { return w.low; }), cut = full.slice();
      while (cut.length > 1 && HELD.test(cut[cut.length - 1])) cut.pop();
      put(full, t);
      if (cut.length < full.length) put(cut, t);
    });
    [ALIAS, TAGGED].forEach(function (map) { Object.keys(map).forEach(function (k) { if (S.at.has(map[k])) put([k], map[k]); }); });
  }

  function named(list, i, form) {
    for (var k = 0; k < form.length; k++) {
      var w = list[i + k];
      if (!w || (w.low !== form[k] && w.bare !== form[k])) return false;
      if (!/^[A-Z0-9]/.test(w.raw) && !INNER.test(w.raw) && !(k && JOIN.test(w.low))) return false;
      if (w.last && k < form.length - 1) return false;
    }
    return true;
  }

  function about(headline, tags) {
    if (typeof headline !== "string" || !S.at.size) return null;
    var told = LISTED.exec(headline) || CASH.exec(headline), own = new Set(Array.isArray(tags) ? tags : []), list = words(headline), best = null;
    if (told && S.at.has(told[1].toUpperCase())) return told[1].toUpperCase();
    for (var i = 0; i < list.length; i++) {
      var at = (S.forms.get(list[i].low) || []).concat(list[i].bare === list[i].low ? [] : S.forms.get(list[i].bare) || []);
      for (var j = 0; j < at.length; j++) {
        var form = at[j][0], t = at[j][1], one = form.length === 1, key = form.join(" "), tagged = own.has(t);
        if (!named(list, i, form) || (one && NEVER.has(key))) continue;
        if (!tagged && (one ? !(KNOWN.has(key) || ALIAS[key] || (INNER.test(list[i].raw) && !TAGGED[key])) : LOOSE.has(key))) continue;
        if (!best || (tagged && !best.tagged) || (tagged === best.tagged && i === best.i && form.length > best.n)) best = { t: t, i: i, n: form.length, tagged: tagged };
      }
    }
    return best ? best.t : null;
  }

  function topic(headline) {
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i][2].test(String(headline))) return { k: TOPICS[i][0], said: TOPICS[i][1] };
    return null;
  }

  function sign(k, o) {
    var NS = "http://www.w3.org/2000/svg", el = document.createElement("span"), svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path");
    el.className = "ui-logo";
    el.setAttribute("aria-hidden", "true");
    el.dataset.state = "topic";
    el.dataset.topic = k;
    el.style.setProperty("--logo", (o && o.size > 0 ? Math.round(o.size) : 24) + "px");
    svg.setAttribute("viewBox", "0 0 20 20");
    path.setAttribute("d", ART[k] || ART.page);
    svg.append(path);
    el.append(svg);
    return el;
  }

  function monogram(t) {
    var letters = String(t || "").replace(/[^A-Z0-9]/g, "");
    return letters.slice(0, 2) || "?";
  }

  function tint(t) {
    var h = 0x811c9dc5, text = String(t || "");
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h % 12;
  }

  function letters(el) {
    var m = document.createElement("span");
    m.className = "ui-logo-mono";
    m.textContent = monogram(el.dataset.t);
    return m;
  }

  function mono(el) {
    el.dataset.state = "mono";
    delete el.dataset.fit;
    delete el.dataset.wait;
    el.replaceChildren(letters(el));
  }

  function fill(el) {
    var t = el.dataset.t, v = version(t);
    if (!v) { if (el.dataset.state !== "mono") mono(el); return; }
    var fit = framed(t) ? "full" : null;
    if (el.dataset.state === "img" && el.dataset.v === String(v) && (el.dataset.fit || null) === fit) return;
    var img = document.createElement("img");
    var size = Number(el.dataset.size) || 24;
    img.alt = "";
    img.decoding = "async";
    img.loading = "lazy";
    img.width = size;
    img.height = size;
    img.addEventListener("error", function () { mono(el); }, { once: true });
    img.src = LOGO_URL + "?t=" + encodeURIComponent(t) + "&v=" + v;
    el.dataset.state = "img";
    el.dataset.v = String(v);
    if (fit) el.dataset.fit = fit;
    else delete el.dataset.fit;
    delete el.dataset.wait;
    if (img.complete && img.naturalWidth > 0) { el.replaceChildren(img); return; }
    var under = letters(el), show = function () { if (img.parentNode !== el) return; delete el.dataset.wait; under.remove(); };
    el.dataset.wait = "1";
    img.addEventListener("load", function () { img.decode().then(show, show); }, { once: true });
    el.replaceChildren(under, img);
  }

  function mark(t, o) {
    var el = document.createElement("span");
    var ok = typeof t === "string" && TICKER.test(t);
    var size = o && o.size > 0 ? Math.round(o.size) : 24;
    el.className = "ui-logo";
    el.setAttribute("aria-hidden", "true");
    el.dataset.t = ok ? t : "";
    el.dataset.size = String(size);
    el.dataset.tint = String(tint(ok ? t : ""));
    el.style.setProperty("--logo", size + "px");
    fill(el);
    if (S.status === "idle" || S.status === "loading") S.waiting.push(el);
    return el;
  }

  function settle(status, body) {
    S.status = status;
    S.at = index(body);
    learn();
    var waiting = S.waiting;
    S.waiting = [];
    for (var i = 0; i < waiting.length; i++) fill(waiting[i]);
    return api;
  }

  function load() {
    if (S.flight) return S.flight;
    S.status = "loading";
    S.flight = fetch(NAMES_URL, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (body) { return settle(body && body.status === "ok" ? "ok" : body ? "pending" : "unavailable", body); })
      .catch(function () { return settle("unavailable", null); });
    return S.flight;
  }

  var api = Object.freeze({
    load: load,
    name: name,
    short: short,
    version: version,
    has: function (t) { return version(t) > 0; },
    framed: framed,
    status: function () { return S.status; },
    mark: mark,
    about: about,
    topic: topic,
    sign: sign,
    monogram: monogram,
    tint: tint,
  });
  window.FlowsUI = Object.freeze(Object.assign({}, UI, { asset: api }));
})();
