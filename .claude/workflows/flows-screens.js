export const meta = {
  name: 'flows-screens',
  description: 'Does each Flows page hold its design on the wide screen, the desk and the phone? One read-only pass',
  whenToUse: 'After a change a reader can see. Args: a page or words to focus on',
}

const ask = { aspect: 'screens', given: args }
try {
  return await workflow('flows-check', ask)
} catch (error) {
  if (!/not found/i.test(String(error?.message))) throw error
  return await workflow({ scriptPath: '.claude/workflows/flows-check.js' }, ask)
}
