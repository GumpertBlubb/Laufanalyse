const TYPES = ['interval', 'long', 'easy']

export default defineEventHandler(async (event) => {
  const id = runId(event)
  const body = await readBody<{ name?: string | null, note?: string | null, type?: string | null }>(event) ?? {}
  const db = useDb()
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
  if ('name' in body) db.prepare('UPDATE runs SET name = ? WHERE id = ?').run(text(body.name, 120), id)
  if ('note' in body) db.prepare('UPDATE runs SET note = ? WHERE id = ?').run(text(body.note, 2000), id)
  if ('type' in body) {
    if (body.type != null && !TYPES.includes(body.type)) throw createError({ statusCode: 400, statusMessage: 'Unbekannter Typ' })
    db.prepare('UPDATE runs SET type_override = ? WHERE id = ?').run(body.type ?? null, id)
  }
  const run = getRun(id)
  if (!run) throw createError({ statusCode: 404, statusMessage: 'Lauf nicht gefunden' })
  return run
})
