export const meta = {
  name: 'flows-server',
  description: 'Do the Worker, the live side and the night hold: rights, errors, privacy, spend? One read-only pass',
  whenToUse: 'After a change under server/, scripts/ or worker.js. Args: a route, a file or words to focus on',
}

const ask = { aspect: 'server', given: args }
try {
  return await workflow('flows-check', ask)
} catch (error) {
  if (!/not found/i.test(String(error?.message))) throw error
  return await workflow({ scriptPath: '.claude/workflows/flows-check.js' }, ask)
}
