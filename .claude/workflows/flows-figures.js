export const meta = {
  name: 'flows-figures',
  description: 'Is every number on Flows right? One read-only pass with a skeptic',
  whenToUse: 'After a change to a formula, a formatter or a table, and before a page opens to members. Args: a page or words to focus on',
}

const ask = { aspect: 'figures', given: args }
try {
  return await workflow('flows-check', ask)
} catch (error) {
  if (!/not found/i.test(String(error?.message))) throw error
  return await workflow({ scriptPath: '.claude/workflows/flows-check.js' }, ask)
}
