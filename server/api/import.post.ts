export default defineEventHandler(async (event) => {
  const files = (await readMultipartFormData(event) ?? []).filter(f => f.filename && f.data.length)
  if (!files.length) throw createError({ statusCode: 400, statusMessage: 'Keine Datei erhalten' })
  enqueue(files.map(f => ({ name: f.filename!, load: () => f.data })))
  return importStatus()
})
