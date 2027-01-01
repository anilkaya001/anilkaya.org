export const meta = {
  name: 'flows-states',
  description: 'Is every state of Flows right that nobody checks by hand? One read-only pass with a skeptic',
  whenToUse: 'Absent, stale, closed, holiday, new year, no rights, failed request. Args: a page or words to focus on',
}

const ask = { aspect: 'states', given: args }
try {
  return await workflow('flows-check', ask)
} catch (error) {
  if (!/not found/i.test(String(error?.message))) throw error
  return await workflow({ scriptPath: '.claude/workflows/flows-check.js' }, ask)
}
