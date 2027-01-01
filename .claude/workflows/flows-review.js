export const meta = {
  name: 'flows-review',
  description: 'Read the change against origin/main as a stranger who wants it to fail, before it ships',
  whenToUse: 'Before the pull request of a piece that touches figures, data, the Worker or a page. Args: what to watch for',
}

const ask = { aspect: 'change', given: args }
try {
  return await workflow('flows-check', ask)
} catch (error) {
  if (!/not found/i.test(String(error?.message))) throw error
  return await workflow({ scriptPath: '.claude/workflows/flows-check.js' }, ask)
}
