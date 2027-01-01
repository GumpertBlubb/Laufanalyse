import type { Settings } from '../../shared/utils/types'

const LIMITS: Record<Exclude<keyof Settings, 'hrMaxAuto'>, [number, number]> = {
  hrMax: [120, 230],
  hrBandLow: [40, 95],
  hrBandHigh: [45, 100],
  runCadence: [100, 200],
  runPace: [240, 900],
  minSegment: [1, 60],
  longRunKm: [3, 60]
}

export default defineEventHandler(async (event) => {
  const body = await readBody<Partial<Settings>>(event) ?? {}
  const next = getSettings()
  for (const [k, [lo, hi]] of Object.entries(LIMITS) as [keyof typeof LIMITS, [number, number]][]) {
    const v = body[k]
    if (v === undefined) continue
    if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw createError({ statusCode: 400, statusMessage: `${k} muss zwischen ${lo} und ${hi} liegen` })
    next[k] = v
  }
  if (typeof body.hrMaxAuto === 'boolean') next.hrMaxAuto = body.hrMaxAuto
  if (next.hrBandLow >= next.hrBandHigh) throw createError({ statusCode: 400, statusMessage: 'Vergleichspuls: "von" muss kleiner als "bis" sein' })
  saveSettings(next)
  if (!await updateAutoHrMax()) await reanalyzeAll()
  return getSettings()
})
