const list = (text) => new Set(text.trim().split(/\s+/));

export const OURS = list(`
  corvane halvern brightmoor tessaly orrin quellin velmont dunmarrow pellworth ostrel accord rally summit harvest passport norbex harlan drew penderly castermoor lumevra zephyrine northgale
  ferrovale wexcombe grantwell ironquay solennis maravelle tidewick copperwick harkwell vantrell nimbara quorive elderwyn saffrin stonepike ardmoor telvane upbeat pivot relay sablepoint
  everdane winterbourne radnorfe fable oakhollow greyfen mossgate viremont trellane drayhorse cobaltine lanterne amberlow marlowe finch tolliver hashmere quarry three meridian five amara
  blackwell bram brookhaven carrow clearwater coastmere dalgaard fenwright greer keel keller nordlicht oskelmere paxwell quietcoin tarnwick tarrant tolland veldmark veltrix volta whitlock hbn
  ptw
`);

export const TRADES = list(`
  a aggregates airlines and apparel audio auto bank battery beverage biologics brands cannabis capital chemical class cloud co common company corp corporation cruise defense dental devices
  digital energy exchange financial fitness foods games gold group holdings homes hospitals inc insurance j learning line logistics ltd markets media mining motors networks optical outdoor
  packaging parts payments pharma quantum r rail realty restaurants robotics scientific semiconductor shipping software solar steel stock stores streaming the tobacco toys truck trust
  utilities wireless
`);

export const PUBLIC = list(`
  AI Alzheimer Arizona Army CEO CFO Chinese CPI December Denver Dow Dr EPS Ether EU Europe European Eurozone FCC FDA February Fed Friday G20 Germany Ghana Gulf IPO January Japan Japanese Jones
  LLP LNG March Mexico Nasdaq Nevada Nonfarm North Norway Nov November Oct Ohio Oslo Pentagon Peruvian Q1 Q3 Q4 Qatar Red S&P Saudi Sea SEC Swedish Treasury TRT Tuesday Turkey TV U.S US Wall
  Wednesday White
`);

export const PLAIN = list(`
  accounting acquire across action add adj admissions after against alert all an analysts announces answer appeal approves arena as at audit avert await be before bell best bets better bill
  billion biotech blast blizzard blocks blog blood board bond bonds break bridge business buy buyer by call cap cargo cash changed charges check chief chip clean climb clinic closes coin coins
  consumer contact contract cool cordless coverage crude cut cuts day deal dealer dealers deals deepens delays demand developers discount disorder dissent dollar down draft drain drivers
  drones drops drought drug durable during early earnings eases effective elects encourages end engineer est estimates evening every ex exempts expect expiry explores eye fact factory fades
  fails falling farmers fault favor fifth final finds fine firm fiscal flat flow for former four fourth fraud from futures gain gains gas generic goes goods gout grain grocer ground growth
  guidance guide half halted halts halves happens headphones hedge high hold holder holders holds holiday hosting hour hours house identity if ignore implied imports impose in injures interim
  introduces investor investors is issuer issues it its joins judge keep kiosks labs lane late law lead leaders lend lender lenders levy lifts like little live load longs look looks loses
  losses love machine main management market max mayor members merger mid migraine million minutes missile momentum month mood more named names nears net network new next nine northeastern
  notes nothing now obesity of offering offices official on one open opens or orders out outlook outperform output over pace pact painkiller pare parliament partners passes patent payrolls
  peaking pending pill pilots plant please point port practice premature preview price prices private profit provides push put quarter questions quiet quits race raises ranks rare rate rates
  ratings reach reaffirms realised really rebuild recall record recover redemptions regional regulator regulators reminds reopens report reports reserve results retail retailers rev revenue
  revised right rival rivals rolling routes safest sale sales savings say security seen sees sell selling sells senator service session share shareholder shares shelf shippers short sign
  signals skew skipping slides slip slips slow slower soars soft sources split spoils stablecoin stage start startup states stations stay step stocks street strike strong study summer surge
  survey swing system table take targets tariff tariffs ten test there thieves thin third this tires to today token tomorrow tool top tops toymakers trade traders trading trail transcript
  treatment trial trim trimmer trims truce two unions up update updates upgrade volatility vote vows wagon wait wallet war warning watch water weather weekend weight what wheat who why widens
  wildfire wins winter with withdrawals within without would wrap year years
`);

const TICKER = /^(?:SY[A-Z]\d{3}|Q3|M5)$/, WORD = /[A-Za-z][A-Za-z0-9&.]*[A-Za-z0-9]|[A-Za-z]/g, BESIDE = /\$([A-Z]{1,5})\b|\((?:[A-Za-z]+:\s*)?([A-Z]{1,5})\)/g;

export function strangers(L, real) {
  const out = [], ours = new Set(L.names.t.filter((t) => TICKER.test(t))), household = real.map((x) => [x, new RegExp("(?<![\\w&-])" + x.replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "(?![\\w&])")]);
  const read = (id, said) => {
    const text = said.replace(/\u2019/g, "'").replace(/'s\b/gi, "");
    for (const m of text.matchAll(BESIDE)) out.push([id, m[1] || m[2]]);
    for (const [name, re] of household) if (re.test(text)) out.push([id, name]);
    for (const word of text.match(WORD) || []) {
      const w = word.toLowerCase();
      if (w === word || word.length === 1 || TICKER.test(word) || PUBLIC.has(word) || OURS.has(w) || TRADES.has(w) || PLAIN.has(w)) continue;
      out.push([id, word]);
    }
  };
  L.names.t.forEach((t, i) => { if (!ours.has(t) || !OURS.has(L.names.nm[i].replace(/^The /, "").match(WORD).find((w) => w.length > 1).toLowerCase())) out.push([t, L.names.nm[i]]); read(t, L.names.nm[i]); });
  for (const h of L.headlines) { for (const t of [...(h.g || []), ...(h.a || []), ...(h.m || [])]) if (!ours.has(t)) out.push([h.id, t]); read(h.id, h.h); }
  for (const p of [...L.prose, ...L.company]) read(p.id, p.s);
  return out;
}

export function idle(L) {
  const said = new Set([...L.names.nm, ...L.headlines.map((h) => h.h), ...L.prose.map((p) => p.s), ...L.company.map((p) => p.s)].join(" ").replace(/\u2019/g, "'").replace(/'s\b/gi, "").match(WORD)), low = new Set([...said].filter((w) => w !== w.toLowerCase()).map((w) => w.toLowerCase()));
  return [...[...OURS, ...TRADES, ...PLAIN].filter((w) => !low.has(w)), ...[...PUBLIC].filter((w) => !said.has(w))];
}
