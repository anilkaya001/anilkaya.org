const s2 = (domain) => "https://www.google.com/s2/favicons?domain=" + domain + "&sz=256";

const commons = (file) => "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(file) + "?width=512";

const own = (url, why) => Object.freeze({ url, why });

export const LOGO_SOURCES_SEEN = "2026-12-08";

export const LOGO_SOURCE_WHY = Object.freeze(["wrong", "missing"]);

export const LOGO_SOURCES = Object.freeze({
  AGLT: own("https://cdn.prod.website-files.com/68d6ca150ffa11fdc25d7575/699377afd9048d7c92197d1b_Favicon-1.png", "missing"),
  AMD: own(commons("AMD Logo.svg"), "wrong"),
  AMRZ: own("https://amrize.com/content/dam/newco/favicons/android-chrome-512x512.png", "missing"),
  ANT: own("https://www.anthropic.com/images/icons/apple-touch-icon.png", "missing"),
  ASST: own("https://strive.com/apple-touch-icon.png", "wrong"),
  AWK: own(commons("American Water Works Company Logo.svg"), "wrong"),
  BFB: own("https://www.brown-forman.com/themes/custom/bf/assets/favicon/apple-touch-icon.png", "missing"),
  BLSH: own("https://cdn.prod.website-files.com/67e428d18ac85216b5a9d0e4/6881910b4a4dc92ccc2eec82_Bullish%20Apple%20Logo.png", "missing"),
  BNY: own("https://www.bny.com/content/dam/bnymellon/web/img/bnym-logo-350x350.jpg", "wrong"),
  BRKB: own(commons("Berkshire-Hathaway-Logo.svg"), "missing"),
  CBRS: own("https://cdn.sanity.io/images/e4qjo92p/production/e7a55ae5ab7e2c4fdfd4e66a51f628d1f2f44207-967x967.png?w=512&h=512&fit=max&auto=format", "missing"),
  CDNS: own(commons("Cadence-Logo.svg"), "wrong"),
  CHTR: own(commons("Charter Communications logo.svg"), "wrong"),
  COMP: own("https://www.compass.com/apple-touch-icon.png", "wrong"),
  CPNG: own("https://www.aboutcoupang.com/wp-content/uploads/2025/05/Coupang_Vector-300x300.png", "wrong"),
  DAL: own("https://www.delta.com/apple-touch-icon.png", "wrong"),
  DFTX: own("https://definiumtx.com/wp-content/uploads/2025/11/cropped-mindmed-favicon-1-180x180.webp", "missing"),
  DHT: own(s2("dhtankers.com"), "wrong"),
  ECHO: own("https://echostar.com/content/dam/echostar/favicon/favicon.png", "wrong"),
  ET: own("https://www.energytransfer.com/static/img/favicons/apple-touch-icon.png", "missing"),
  FIGR: own("https://cdn.figure.com/shared-assets/favicons/figure/apple-touch-icon-180x180.png", "missing"),
  FLY: own("https://fireflyspace.com/wp-content/uploads/2022/01/cropped-Firefly-Aerospace-Icon-Pantone-389-180x180.png", "wrong"),
  FPS: own("https://cdn.prod.website-files.com/6893778635b6c37b503a3335/68af128819f6868af25e6e8d_Group%202896.png", "missing"),
  FRVO: own(s2("fervoenergy.com"), "missing"),
  HAWK: own(s2("he360.com"), "missing"),
  HL: own(commons("Hecla Mining logo.svg"), "wrong"),
  INFQ: own(s2("infleqtion.com"), "missing"),
  JPM: own(s2("chase.com"), "wrong"),
  KLAR: own(s2("klarna.com"), "missing"),
  MAR: own(commons("Marriott Logo.svg"), "wrong"),
  MDLN: own("https://www.medline.com/apple-touch-icon.png", "missing"),
  MMED: own("https://www.minimed.com/content/minimedweb/us/en-us.thumb.319.319.png", "missing"),
  MNR: own("https://machnr.com/wp-content/uploads/2024/09/favicon-1-300x300.png", "missing"),
  MPLX: own(s2("mplx.com"), "missing"),
  NAVN: own("https://d2w7f1pl8j4yzn.cloudfront.net/favicon/apple-touch-icon.png", "missing"),
  NCLH: own("https://d1io3yog0oux5.cloudfront.net/_095f3084f0069caa2aa8ec15242499c2/nclhltd/files/theme/images/favicons/apple-touch-icon.png", "wrong"),
  NEXT: own(s2("investors.next-decade.com"), "wrong"),
  NTSK: own("https://www.netskope.com/wp-content/uploads/2019/04/cropped-favicon-180x180.png", "missing"),
  NVTS: own("https://navitassemi.com/uploads/favicon.png", "wrong"),
  ON: own("https://www.onsemi.com/images/logo/onsemi_logo_full_color.svg", "wrong"),
  PAA: own("https://www.plains.com/images/favicon-white-bg.png", "missing"),
  PURR: own("https://hypestrat.xyz/apple-touch-icon.png", "missing"),
  QNT: own("https://cdn.prod.website-files.com/669960f53cd73aedb80c8eea/66a27a596b380c7df0f12edf_quantinuum_webclip.png", "missing"),
  RF: own(commons("Regions Financial Corp logo.svg"), "wrong"),
  SKYD: own(commons("Skydance Corporation Dark Logo 2026.svg"), "missing"),
  STRC: own(s2("strategy.com"), "missing"),
  VG: own("https://ventureglobal.com/wp-content/uploads/2024/11/cropped-VG_Favicon-1-180x180.png", "wrong"),
  VNOM: own(s2("www.viperenergy.com"), "missing"),
  VOYG: own("https://voyagertechnologies.com/wp-content/uploads/2025/03/Favicon_64x64.svg", "missing"),
  VSXY: own(s2("victoriassecret.com"), "missing"),
  WYNN: own(s2("wynnresorts.com"), "wrong"),
  XE: own("https://cdn.x-energy.com/wp-content/uploads/2026/02/13125906/cropped-symbol_X.png", "missing"),
  XYZ: own(s2("block.xyz"), "wrong"),
  YUMC: own("https://www.yumchina.com/logo.png", "wrong"),
});

export const logoSourceOf = (ticker, sources = LOGO_SOURCES) => (typeof ticker === "string" && Object.hasOwn(sources, ticker) ? sources[ticker] : null);
