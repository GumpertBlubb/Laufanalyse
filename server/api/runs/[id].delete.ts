export default defineEventHandler((event) => {
  useDb().prepare('DELETE FROM runs WHERE id = ?').run(runId(event))
  return { ok: true }
})
