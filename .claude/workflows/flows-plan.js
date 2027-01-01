export const meta = {
  name: 'flows-plan',
  description: 'Cut an upgrade of Flows into releasable pieces, each with its proof: one scout, one planner, one critic',
  whenToUse: 'Before work that will not fit one pull request. Args: the goal in words',
  phases: [
    { title: 'Scout', detail: 'what the site does today for the goal' },
    { title: 'Cut', detail: 'pieces a reader can use, riskiest first' },
    { title: 'Attack', detail: 'one critic looks for what the cut misses' },
  ],
}

const goal = String((Array.isArray(args) ? args.join(' ') : typeof args === 'string' ? args : args?.goal) || '').trim()
if (!goal) return { error: 'give the goal in words' }

const RULES = 'One pass, then stop. Read-only: change no tracked file and commit nothing. Invented data and local fakes only: no request to anilkaya.org or another host, no production store, never the feed, never print a secret. Do not implement anything.'

const LINES = { type: 'array', items: { type: 'string' } }
const SCOUT = {
  type: 'object',
  properties: { today: { type: 'string' }, files: LINES, suites: LINES, data: LINES, risks: LINES },
  required: ['today', 'files', 'suites', 'data', 'risks'],
}
const CUT = {
  type: 'object',
  properties: {
    pieces: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          gain: { type: 'string' },
          files: LINES,
          proof: LINES,
          risk: { type: 'string' },
          size: { type: 'string', enum: ['small', 'medium'] },
          after: LINES,
        },
        required: ['id', 'title', 'gain', 'files', 'proof', 'risk', 'size', 'after'],
      },
    },
    later: LINES,
    open: LINES,
  },
  required: ['pieces', 'later', 'open'],
}
const ATTACK = {
  type: 'object',
  properties: {
    problems: {
      type: 'array',
      items: {
        type: 'object',
        properties: { piece: { type: 'string' }, problem: { type: 'string' }, repair: { type: 'string' } },
        required: ['piece', 'problem', 'repair'],
      },
    },
    verdict: { type: 'string', enum: ['sound', 'repair'] },
  },
  required: ['problems', 'verdict'],
}

phase('Scout')
const scout = await agent(`Goal: ${goal}\n\nRead, do not plan. Say what the site does today for this goal, which files and suites hold it (node scripts/dev/where.mjs <words>), which data it has and lacks, and what could break: the states, the phone and the wide screen, privacy, cost.\n\n${RULES}`,
  { label: 'scout', phase: 'Scout', schema: SCOUT })
if (!scout) return { goal, error: 'the scout did not report' }

phase('Cut')
const cut = await agent(`Goal: ${goal}\n\nCut it into pieces. A piece is one gain a reader can see or use, one pull request and one review. The riskiest seam comes first, behind a FLOWS_* switch set to owner. For each piece: its gain, its files, the checks written before the code (each with a wrong build that must fail), its risk, and the pieces it follows. Leave out what the goal does not need and name it under "later". Put under "open" only what only the owner can decide.\n\nThe scout saw:\n${JSON.stringify(scout)}\n\n${RULES}`,
  { label: 'cut', phase: 'Cut', schema: CUT })
if (!cut) return { goal, scout, error: 'the planner did not report' }

phase('Attack')
const attack = await agent(`Goal: ${goal}\n\nAttack this cut as a stranger who wants it to fail: a piece too big for one review, a missing state (absent, stale, closed, holiday, new year, no rights, failed request, phone, wide screen), a check that cannot fail, movement on an update, data the site does not have, a cost over five dollars a month or 30,000 neurons a day, a rule of AGENTS.md broken. Say each repair.\n\n${JSON.stringify(cut)}\n\nThe scout saw:\n${JSON.stringify(scout)}\n\n${RULES}`,
  { label: 'attack', phase: 'Attack', schema: ATTACK })

return { goal, scout, cut, attack }
