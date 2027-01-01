export default defineEventHandler((event) => {
  const run = getRun(runId(event))
  if (!run) throw createError({ statusCode: 404, statusMessage: 'Lauf nicht gefunden' })
  return run
})
