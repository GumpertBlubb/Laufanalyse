import { Encoder, Profile } from '@garmin/fitsdk'

export interface Block {
  seconds: number
  /** m/s; 0 = Stehen */
  speed: number
  cadence: number
  hr: number
  intensity?: 'active' | 'rest' | 'warmup' | 'cooldown' | 'recovery'
  /** Steigung, z. B. 0.05 */
  grade?: number
  /** Uhr ist angehalten */
  paused?: boolean
}

/** Erzeugt eine Lauf-FIT-Datei aus Abschnitten (für Tests und Demo-Daten). */
export function makeFit(start: Date, blocks: Block[], o: { sport?: string, aerobic?: number, anaerobic?: number, load?: number, noise?: () => number, noCadence?: boolean } = {}): Uint8Array {
  const N = Profile.MesgNum as Record<string, number>
  const enc = new Encoder()
  const at = (s: number) => new Date(start.getTime() + s * 1000)
  const noise = o.noise ?? (() => 0)
  enc.onMesg(N.FILE_ID!, { type: 'activity', manufacturer: 'garmin', product: 1, timeCreated: start, serialNumber: 1 })
  enc.onMesg(N.EVENT!, { timestamp: start, event: 'timer', eventType: 'start' })
  let t = 0, timer = 0, dist = 0, hr = 95, alt = 300, ascent = 0
  const laps: object[] = []
  const rec = (speed: number, cadence: number) => enc.onMesg(N.RECORD!, {
    timestamp: at(t), distance: dist, enhancedSpeed: speed, heartRate: Math.round(hr), enhancedAltitude: alt,
    ...(o.noCadence ? {} : { cadence: Math.floor(cadence / 2), fractionalCadence: (cadence / 2) % 1 })
  })
  rec(0, 0)
  for (const b of blocks) {
    const from = t
    const d0 = dist
    if (b.paused) {
      enc.onMesg(N.EVENT!, { timestamp: at(t), event: 'timer', eventType: 'stopAll' })
      t += b.seconds
      enc.onMesg(N.EVENT!, { timestamp: at(t), event: 'timer', eventType: 'start' })
      continue
    }
    for (let i = 0; i < b.seconds; i++) {
      t++; timer++
      const v = b.speed ? Math.max(0.2, b.speed * (1 + noise() * 0.06)) : 0
      dist += v
      const up = v * (b.grade ?? 0)
      alt += up
      if (up > 0) ascent += up
      hr += (b.hr - hr) / 35 + noise()
      rec(v, b.cadence + Math.round(noise() * 4))
    }
    laps.push({ startTime: at(from), timestamp: at(t), totalElapsedTime: t - from, totalTimerTime: t - from, totalDistance: dist - d0, event: 'lap', eventType: 'stop', ...(b.intensity ? { intensity: b.intensity } : {}) })
  }
  enc.onMesg(N.EVENT!, { timestamp: at(t), event: 'timer', eventType: 'stopAll' })
  for (const l of laps) enc.onMesg(N.LAP!, l)
  enc.onMesg(N.SESSION!, {
    timestamp: at(t), startTime: start, sport: o.sport ?? 'running', subSport: 'generic', event: 'session', eventType: 'stop',
    totalElapsedTime: t, totalTimerTime: timer, totalDistance: dist, totalAscent: Math.round(ascent), totalCalories: Math.round(dist / 14),
    totalTrainingEffect: o.aerobic ?? 3, totalAnaerobicTrainingEffect: o.anaerobic ?? 0.5, trainingLoadPeak: o.load ?? 120
  })
  enc.onMesg(N.ACTIVITY!, { timestamp: at(t), totalTimerTime: timer, numSessions: 1, type: 'manual', event: 'activity', eventType: 'stop', localTimestamp: Math.round(at(t).getTime() / 1000) - 631065600 + 3600 })
  return enc.close()
}
