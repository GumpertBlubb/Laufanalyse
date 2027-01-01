import type { H3Event } from 'h3'

export function runId(event: H3Event): number {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id)) throw createError({ statusCode: 400, statusMessage: 'Ungueltige ID' })
  return id
}
