import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const token = (file) => readFileSync(path.join(ROOT, file), "utf8").trim();

export const ASSETS = () => token("assets/version.txt");
export const FONTS = () => token("assets/fonts-version.txt");

export const ROOMS = Object.freeze([
  Object.freeze({ id: "home", href: "/", label: "Home" }),
  Object.freeze({ id: "lab", href: "/lab/", label: "Lab" }),
  Object.freeze({ id: "flows", href: "/flows/", label: "Flows" }),
  Object.freeze({ id: "articles", href: "/articles/", label: "Articles" }),
]);

export const LINKEDIN = "https://www.linkedin.com/in/anillkaya";
export const SHEETS = Object.freeze(["site-home", "site-lab", "site-course", "site-quiz", "site-read"]);
export const DROPPED = Object.freeze(["base.css", "ground.css", "home.css", "lab.css", "review.css", "placement.css", "article.css"]);
export const MOVE = "<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>";

const v = (file) => `${file}?v=${ASSETS()}`;

export function shellHead(sheet = "") {
  return [
    '<meta name="theme-color" content="#07080b">',
    '<meta name="color-scheme" content="dark">',
    '<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">',
    '<link rel="apple-touch-icon" href="/assets/img/icon-180.png">',
    '<link rel="manifest" href="/site.webmanifest">',
    `<link rel="preload" href="/assets/fonts/GoogleSans-latin.woff2?v=${FONTS()}" as="font" type="font/woff2" crossorigin>`,
    MOVE,
    '<link rel="expect" href="#main" blocking="render">',
    `<link rel="stylesheet" href="${v("/assets/css/site.css")}">`,
    ...(sheet ? [`<link rel="stylesheet" href="${v(`/assets/css/${sheet}.css`)}">`] : []),
    `<script src="${v("/assets/js/site.js")}" defer></script>`,
  ].map((line) => "  " + line).join("\n");
}

export function shellBar(room = "", skip = "Skip to the content") {
  const link = (r) => (r.id === room
    ? `    <a href="${r.href}" class="is-active" aria-current="page">${r.label}<i class="pill__here" aria-hidden="true"></i></a>`
    : `    <a href="${r.href}">${r.label}</a>`);
  return [
    `<a class="skip" href="#main">${skip}</a>`,
    '<header class="topbar">',
    '  <a class="topbar__brand" href="/" aria-label="Anıl Kaya, home">&#949;</a>',
    '  <nav class="pill" aria-label="Primary">',
    ...ROOMS.map(link),
    "  </nav>",
    `  <a class="topbar__social" href="${LINKEDIN}" target="_blank" rel="me noopener" aria-label="Anıl Kaya on LinkedIn"></a>`,
    "</header>",
  ].map((line) => "  " + line).join("\n");
}

export function shellFoot() {
  return ['<footer class="site-footer">', "  <p>&copy; Anıl Kaya</p>", "  <p>In Econometrics We Trust</p>", "</footer>"].map((line) => "  " + line).join("\n");
}

const squash = (s) => String(s).replace(/>\s+</g, "><").replace(/\s+/g, " ").trim();
const count = (html, re) => (html.match(re) || []).length;

export function roomOf(file) {
  if (file === "index.html") return "home";
  if (file.startsWith("lab/")) return "lab";
  if (file.startsWith("articles/")) return "articles";
  return "";
}

export function problems(html, { room = "", foot = true } = {}) {
  const out = [], flat = squash(html), head = flat.slice(0, flat.indexOf("</head>"));
  const sheets = [...head.matchAll(/<link rel="stylesheet" href="\/assets\/css\/([\w.-]+)\?v=(\d+)">/g)].map((m) => m[1]);
  const own = sheets.filter((s) => s !== "site.css").map((s) => s.replace(/\.css$/, ""));
  if (sheets[0] !== "site.css") out.push("the first stylesheet is not site.css");
  if (own.length > 1) out.push(`more than one sheet of its own: ${own.join(", ")}`);
  for (const s of own) if (!SHEETS.includes(s)) out.push(`${s}.css is not a sheet of the site`);
  for (const old of DROPPED) if (flat.includes(`/assets/css/${old}`)) out.push(`${old} is still linked`);
  const wanted = squash(shellHead(own[0] || ""));
  if (!head.includes(wanted)) {
    const miss = shellHead(own[0] || "").split("\n").map((l) => l.trim()).filter((l) => !head.includes(squash(l)));
    out.push(miss.length ? `the head lacks ${miss.join(" and ")}` : "the head block is not in its order");
  }
  const bar = /<a class="skip" href="#main">([^<]{4,40})<\/a>/.exec(flat);
  if (!bar) out.push("no skip link to #main");
  else if (!flat.includes(squash(shellBar(room, bar[1])))) out.push("the bar is not the shared block for this room");
  if (count(flat, /<main\b/g) !== 1 || !/<main\b[^>]*\bid="main"/.test(flat)) out.push("no single main with the id main");
  if (!/<main\b[^>]*\btabindex="-1"/.test(flat)) out.push("main cannot take the focus of the skip link");
  if (foot && !flat.includes(squash(shellFoot()))) out.push("the footer is not the shared block");
  if (count(flat, /<h1\b/g) !== 1) out.push(`${count(flat, /<h1\b/g)} h1 elements`);
  if (/class="[^"]*\b(topbar__brand|pill|topbar)\b/.test(flat) && count(flat, /class="topbar"/g) !== 1) out.push("more than one bar");
  if (/<style\b(?![^>]*>@media \(prefers-reduced-motion: no-preference\) \{ @view-transition)/.test(flat)) out.push("a style element of its own");
  if (/flows-glass\.js|class="fx-ground"/.test(flat)) out.push("the old ground is still on the page");
  if (flat.indexOf('<meta name="viewport"') > flat.indexOf("<link")) out.push("a link stands before the viewport");
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [part, arg = "", word] = process.argv.slice(2);
  const said = { head: () => shellHead(arg), bar: () => shellBar(arg, word), foot: () => shellFoot() }[part];
  if (said) console.log(said());
  else console.log("node tests/lib/site-shell.mjs head [site-lab] | bar [home|lab|flows|articles] [skip words] | foot");
}
