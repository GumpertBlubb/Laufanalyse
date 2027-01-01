import { Decoder, Stream } from '@garmin/fitsdk'
import type { RawRun } from '../../shared/utils/types.ts'

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const sec = (v: unknown): number | null => (v instanceof Date ? v.getTime() / 1000 : null)

/** Liest eine FIT-Datei. Gibt null zurück, wenn sie keinen Lauf enthält. */
export function parseFit(data: Uint8Array): RawRun | null {
  const decoder = new Decoder(Stream.fromByteArray(data as unknown as number[]))
  if (!decoder.isFIT()) throw new Error('keine gültige FIT-Datei')
  // Herzfrequenz-Zusatznachrichten und Entwicklerfelder werden nicht gebraucht.
  const { messages, errors } = decoder.read({ mergeHeartRates: false }) as unknown as { messages: Record<string, any[]>, errors: Error[] }
  const session = messages.sessionMesgs?.find(x => x.sport === 'running')
  if (!session) {
    if (errors.length && !messages.fileIdMesgs?.length) throw new Error('FIT-Datei ist beschädigt')
    return null
  }
  const start = sec(session.startTime)
  const records = messages.recordMesgs ?? []
  if (start == null || !records.length) return null
  const end = start + (num(session.totalElapsedTime) ?? Infinity) + 1

  // Pausen (manuell oder Auto-Pause) aus den Timer-Ereignissen
  const pauses: [number, number][] = []
  let stop: number | null = null
  for (const e of messages.eventMesgs ?? []) {
    if (e.event !== 'timer') continue
    const ts = sec(e.timestamp)
    if (ts == null) continue
    if (String(e.eventType).startsWith('stop')) stop ??= ts
    else if (e.eventType === 'start' && stop != null) { if (ts > stop) pauses.push([stop, ts]); stop = null }
  }

  const rec: RawRun['rec'] = { t: [], m: [], d: [], hr: [], cad: [], alt: [] }
  let paused = 0
  let p = 0
  let prev = -1
  let d0: number | null = null
  for (const r of records) {
    const ts = sec(r.timestamp)
    if (ts == null || ts < start || ts > end || ts - start <= prev) continue
    while (p < pauses.length && pauses[p]![1] <= ts) { paused += pauses[p]![1] - Math.max(start, pauses[p]![0]); p++ }
    const current = pauses[p]
    const inPause = current && current[0] < ts ? ts - current[0] : 0
    const m = ts - start - paused - inPause
    prev = ts - start
    const dist = num(r.distance)
    // Mehrsport-Dateien zählen die Distanz durch.
    if (dist != null && d0 == null) d0 = messages.sessionMesgs!.length > 1 ? dist : 0
    const c = num(r.cadence)
    rec.t.push(prev)
    rec.m.push(Math.max(m, rec.m[rec.m.length - 1] ?? 0))
    rec.d.push(dist == null ? null : dist - (d0 ?? 0))
    rec.hr.push(num(r.heartRate))
    rec.cad.push(c == null ? null : Math.round((c + (num(r.fractionalCadence) ?? 0)) * 2))
    rec.alt.push(num(r.enhancedAltitude) ?? num(r.altitude))
  }
  if (rec.t.length < 10) return null

  const activity = messages.activityMesgs?.[0]
  const local = activity?.localTimestamp
  const utc = sec(activity?.timestamp)
  // localTimestamp liefert das SDK als Sekunden seit der FIT-Epoche (31.12.1989)
  const localSec = local instanceof Date ? local.getTime() / 1000 : typeof local === 'number' ? local + 631065600 : null
  const offset = localSec != null && utc != null ? Math.round((localSec - utc) / 900) * 900 : 0

  return {
    startTime: start,
    utcOffset: Math.abs(offset) <= 14 * 3600 ? offset : 0,
    subSport: typeof session.subSport === 'string' ? session.subSport : null,
    session: {
      distance: num(session.totalDistance),
      timer: num(session.totalTimerTime),
      elapsed: num(session.totalElapsedTime),
      ascent: num(session.totalAscent),
      calories: num(session.totalCalories),
      aerobicTe: num(session.totalTrainingEffect),
      anaerobicTe: num(session.totalAnaerobicTrainingEffect),
      load: num(session.trainingLoadPeak),
      avgPower: num(session.avgPower),
      groundContact: num(session.avgStanceTime),
      verticalRatio: num(session.avgVerticalRatio)
    },
    laps: (messages.lapMesgs ?? []).flatMap(l => {
      const ls = sec(l.startTime)
      const el = num(l.totalElapsedTime)
      return ls == null || el == null || ls < start || ls > end
        ? []
        : [{ start: ls - start, elapsed: el, intensity: typeof l.intensity === 'string' ? l.intensity : null }]
    }),
    rec
  }
}
