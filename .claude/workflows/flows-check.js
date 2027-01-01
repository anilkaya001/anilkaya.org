export const meta = {
  name: 'flows-check',
  description: 'One read-only pass over Flows for one aspect: up to five readers and one skeptic, no fixes',
  whenToUse: 'Use a named aspect instead: flows-figures, flows-states, flows-motion, flows-screens, flows-server or flows-review',
  phases: [
    { title: 'Find', detail: 'one reader for each part, or one for the words that were given' },
    { title: 'Verify', detail: 'one skeptic tries to refute every finding' },
  ],
}

const FRONT = 'the front: /flows/, /flows/long/, /flows/short/, /flows/watch/, /flows/now/, /flows/status/, /flows/atlas/ and the shell every page shares'
const NAME = 'one name: /flows/ticker/, /flows/desk/, /flows/strategy/, /flows/draw/, /flows/ledger/, /flows/book/, /flows/work/'
const MARKET = 'the market: every tab of /flows/market/, then /flows/macro/, /flows/events/, /flows/political/, /flows/positioning/'
const LISTS = 'the lists: /flows/screen/, /flows/moves/, /flows/network/, /flows/rotation/, /flows/waterfall/, /flows/flowlab/, /flows/field/'
const PAGES = [FRONT, NAME, MARKET, LISTS]

const ASPECTS = {
  figures: {
    task: 'Is every number a reader sees right? Trace figures from the stored field to the screen: formula, unit, sign, scale, rounding, window, session date, order, parts against their total, a title against its table. Show a wrong one with a small Node check on invented data.',
    parts: PAGES,
  },
  states: {
    task: 'Is every state a reader can meet right? Absent, partial, stale, a closed market, a weekend, a holiday, the first session of a year, a reader without rights, a failed or slow request, a second visit. An absent value is an em dash with its reason, never a zero or a guess. Drive each state and read the screen.',
    parts: PAGES,
  },
  motion: {
    task: 'Does anything move that did not change? Drive real updates (ticks on /api/rt/ws, polling, visibility, refresh, timers) and measure layout shifts, boxes before and after, rebuilt nodes, replayed animations, and lost focus, hover or scroll.',
    parts: [...PAGES, 'the shared layers: assets/js/flows-ui.js, flows-lux*.js, flows-fresh.js, flows-rt.js, flows-glass.js and assets/css/flows*.css'],
  },
  screens: {
    task: 'Does each page follow docs/flows-light.md at 2560 x 1440, 1440 x 900 and 390 x 844? One screen on a desk, the answer above the tab bar on a phone, nothing cut or overlapping, at most 14 words a sentence, times in TRT, every control reachable by keyboard. Use node tests/look.mjs and read the pictures.',
    parts: PAGES,
  },
  server: {
    task: 'Do the Worker and its producers do what they say, safely and cheaply? Read the code and call it in the local harness of the suites.',
    parts: [
      'worker.js and server/routes: sessions and rights, bad input, cache headers, never a 500 for a bad cookie',
      'the live side: the socket, its producer and freshness: reconnects, silence, closed hours',
      'the night and its legs under scripts/: a failed read is absent with its reason, retries, byte caps, calls a night',
      'privacy and spend: what a member watches, holds or asks reaches no model, log or address; the budgets of neurons and requests hold',
    ],
  },
  change: {
    task: 'Read the change of this branch against origin/main (git diff origin/main, and new files in git status) as a stranger who wants it to fail.',
    parts: [
      'logic: edge cases, data flow, errors, server safety, privacy, cost',
      'the reader: figures, absent states, words, TRT, "the feed", the design, phone and wide screen, nothing moving on an update',
      'the proof: does each new check fail when its code is broken; is a changed behaviour without a check; are generated files fresh',
    ],
  },
}

const RULES = 'One pass, then stop. Read-only: change no tracked file and commit nothing; scratch files go in a temporary folder outside the repository. Invented data and local fakes only: no request to anilkaya.org or another host, no production store, never the feed, never print a secret. Stop every program you start. Report only what you saw happen or can point to as file:line. Do not fix.'

const LINES = { type: 'array', items: { type: 'string' } }
const FINDINGS = {
  type: 'object',
  properties: {
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          where: { type: 'string' },
          seen: { type: 'string' },
          cause: { type: 'string' },
          proof: { type: 'string' },
          fix: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['where', 'seen', 'cause', 'proof', 'fix', 'severity'],
      },
    },
    more: LINES,
    cleared: LINES,
    notChecked: LINES,
  },
  required: ['findings', 'cleared', 'notChecked'],
}
const VERDICTS = {
  type: 'object',
  properties: {
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          real: { type: 'boolean' },
          duplicateOf: { type: 'integer' },
          why: { type: 'string' },
          severity: { type: 'string', enum: ['high', 'medium', 'low'] },
          fix: { type: 'string' },
        },
        required: ['index', 'real', 'why', 'severity', 'fix'],
      },
    },
    order: { type: 'array', items: { type: 'integer' } },
    missed: LINES,
  },
  required: ['verdicts', 'order', 'missed'],
}

function read(value) {
  if (Array.isArray(value)) return { focus: value.join(' ') }
  if (value && typeof value === 'object') return value
  const said = typeof value === 'string' ? value.trim() : ''
  if (said.startsWith('{')) {
    try { return read(JSON.parse(said)) } catch { return { focus: said } }
  }
  return { focus: said }
}

const top = read(args)
const inner = top.given === undefined ? top : read(top.given)
let aspect = top.aspect || inner.aspect
let focus = String(inner.focus || '').trim()
if (!aspect && focus) {
  const [first, ...rest] = focus.split(/\s+/)
  if (Object.hasOwn(ASPECTS, first)) { aspect = first; focus = rest.join(' ') }
}
if (!aspect || !Object.hasOwn(ASPECTS, aspect)) return { error: `name an aspect: ${Object.keys(ASPECTS).join(', ')}` }

const { task, parts } = ASPECTS[aspect]
const slices = focus ? [`only this: ${focus}`] : parts

phase('Find')
const reports = (await parallel(slices.map((slice, i) => () =>
  agent(`${task}\n\nYour part is ${slice}.\n\n${RULES}\nAt most eight findings, the worst first; name any others in one line each under "more". List what you checked and found right, and what you could not check.`,
    { label: `${aspect}:${i + 1}`, phase: 'Find', schema: FINDINGS })
    .then((report) => report && { slice, ...report })))).filter(Boolean)
const all = reports.flatMap((report) => report.findings)
const lost = slices.filter((slice) => !reports.some((report) => report.slice === slice))
if (lost.length) log(`no report for: ${lost.join('; ')}`)

phase('Verify')
const judged = all.length
  ? await agent(`You did not find these. The question was: ${task}\n\nTry to refute each one: run its proof or read the code it names. It is not real when it does not happen, when docs/flows-light.md or a suite intends it, or when its fix would hide a real change. Mark duplicates, correct a fix that is wrong or too large, order the real ones worst first, and name in "missed" what nobody checked.\n\n${RULES}\n\n${JSON.stringify(all.map((finding, index) => ({ index, ...finding })))}`,
    { label: `${aspect}:verify`, phase: 'Verify', schema: VERDICTS })
  : null

const verdicts = judged ? judged.verdicts.filter((v) => all[v.index]) : []
const by = new Map(verdicts.map((v) => [v.index, v]))
const order = judged ? [...new Set([...judged.order, ...verdicts.map((v) => v.index)])] : []
const kept = (i) => {
  const verdict = by.get(i), twin = by.get(verdict?.duplicateOf)
  return verdict?.real === true && !(twin && twin.index !== i && twin.real && twin.duplicateOf !== i)
}

return {
  aspect,
  focus: focus || null,
  confirmed: order.filter(kept).map((i) => ({ ...all[i], severity: by.get(i).severity, fix: by.get(i).fix })),
  refuted: verdicts.filter((v) => !v.real).map((v) => `${all[v.index].where}: ${v.why}`),
  unverified: all.filter((_, i) => !by.has(i)),
  more: reports.flatMap((report) => report.more || []),
  cleared: reports.flatMap((report) => report.cleared),
  notChecked: reports.flatMap((report) => report.notChecked),
  missed: judged ? judged.missed : [],
  lost,
}
