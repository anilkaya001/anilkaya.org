export const meta = {
  name: 'flows-motion',
  description: 'Does anything on Flows move that did not change? One read-only pass with a skeptic',
  whenToUse: 'A page jumps or flickers when data arrives, and around a change to how data is drawn. Args: a page or words to focus on',
}

const ask = { aspect: 'motion', given: args }
try {
  return await workflow('flows-check', ask)
} catch (error) {
  if (!/not found/i.test(String(error?.message))) throw error
  return await workflow({ scriptPath: '.claude/workflows/flows-check.js' }, ask)
}
