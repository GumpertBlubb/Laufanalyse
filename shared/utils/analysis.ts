import type { MotionState, RawRun, Rep, RunDetail, RunSummary, RunType, Segment, Settings, Split } from './types.ts'

export const DEFAULT_SETTINGS: Settings = {
  hrMax: 190,
  hrMaxAuto: true,
  hrBandLow: 70,
  hrBandHigh: 85,
  runCadence: 140,
  runPace: 500,
  minSegment: 8,
  longRunKm: 12
}

export const BEST_DISTANCES = [400, 1000, 5000, 10000, 21097.5]

const STAND_SPEED = 0.6 // m/s
const MIN_RUN_SPEED = 1.3 // m/s, langsamer ist trotz hoher Schrittfrequenz kein Laufen
const SURE_RUN_SPEED = 2.8 // m/s, schneller ist auch bei Aussetzern der Schrittfrequenz Laufen
const MAX_GAP = 30 // s ohne Messwert, danach gilt der Wert als fehlend

const pace = (seconds: number, meters: number) => (meters >= 20 && seconds > 0 ? (seconds / meters) * 1000 : null)

/** Gleitender Mittelwert über ±half Sekunden, null-Werte werden ausgelassen. */
function smooth(a: (number | null)[], half: number): (number | null)[] {
  const out: (number | null)[] = new Array(a.length).fill(null)
  let sum = 0
  let n = 0
  const add = (v: number | null | undefined, s: 1 | -1) => {
    if (v != null) { sum += s * v; n += s }
  }
  for (let i = 0; i < Math.min(half, a.length); i++) add(a[i], 1)
  for (let i = 0; i < a.length; i++) {
    if (i + half < a.length) add(a[i + half], 1)
    if (i - half - 1 >= 0) add(a[i - half - 1], -1)
    out[i] = n > 0 ? sum / n : null
  }
  return out
}

interface Grid {
  n: number
  /** Distanz an der Grenze i (Länge n+1) */
  dist: number[]
  /** Echtzeit an der Grenze i (Länge n+1) */
  clock: number[]
  hr: (number | null)[]
  cad: (number | null)[]
  alt: (number | null)[]
}

/**
 * Bringt die Aufzeichnung auf ein 1-Sekunden-Raster der Uhrzeit ohne Pausen.
 * So zählen Läufe mit "intelligenter" und sekündlicher Aufzeichnung gleich.
 */
function toGrid(raw: RawRun): Grid {
  const { t, m, d, hr, cad, alt } = raw.rec
  const n = m.length ? Math.floor(m[m.length - 1]!) : 0
  const g: Grid = { n, dist: [], clock: [], hr: [], cad: [], alt: [] }
  // Fehlende Distanzen mit dem letzten bekannten Wert füllen, nie rückwärts.
  const dd: number[] = []
  let last = 0
  for (const v of d) { if (v != null && v > last) last = v; dd.push(last) }

  let j = 0
  for (let s = 0; s <= n; s++) {
    while (j < m.length - 2 && m[j + 1]! <= s) j++
    const k = Math.min(j + 1, m.length - 1)
    const span = m[k]! - m[j]!
    const f = span > 0 ? Math.min(1, Math.max(0, (s - m[j]!) / span)) : 1
    g.dist.push(dd[j]! + (dd[k]! - dd[j]!) * f)
    g.clock.push(t[j]! + (t[k]! - t[j]!) * f)
    if (s < n) {
      const near = span <= MAX_GAP
      g.hr.push(near ? (hr[j] ?? null) : null)
      g.cad.push(near ? (cad[j] ?? null) : null)
      g.alt.push(alt[j] ?? null)
    }
  }
  return g
}

/** Ordnet jeder Sekunde Stehen, Gehen oder Laufen zu. */
function classify(g: Grid, speed: (number | null)[], s: Settings): MotionState[] {
  const cad = smooth(g.cad, 2)
  const noCadRun = 1000 / s.runPace
  const state: MotionState[] = speed.map((v0, i) => {
    const v = v0 ?? 0
    if (v < STAND_SPEED) return 0
    const c = cad[i]
    if (c == null || c === 0) return v >= noCadRun ? 2 : 1
    if (v >= SURE_RUN_SPEED) return 2
    return c >= s.runCadence && v >= MIN_RUN_SPEED ? 2 : 1
  })
  // Kürzeste Abschnitte zuerst mit dem längeren Nachbarn verschmelzen.
  const segs: { st: MotionState, len: number }[] = []
  for (const st of state) {
    const l = segs[segs.length - 1]
    if (l && l.st === st) l.len++
    else segs.push({ st, len: 1 })
  }
  while (segs.length > 1) {
    let min = 0
    for (let i = 1; i < segs.length; i++) if (segs[i]!.len < segs[min]!.len) min = i
    if (segs[min]!.len >= s.minSegment) break
    const a = segs[min - 1]
    const b = segs[min + 1]
    const target = !a ? b! : !b ? a : a.len >= b.len ? a : b
    target.len += segs[min]!.len
    segs.splice(min, 1)
    for (let i = Math.max(1, min - 1); i < Math.min(segs.length, min + 2); i++) {
      if (segs[i]!.st === segs[i - 1]!.st) {
        segs[i - 1]!.len += segs[i]!.len
        segs.splice(i, 1)
        i--
      }
    }
  }
  return segs.flatMap(x => new Array<MotionState>(x.len).fill(x.st))
}

/** Energiekosten der Steigung relativ zur Ebene (Minetti et al. 2002), begrenzt. */
function gradeFactor(i: number): number {
  const x = Math.max(-0.3, Math.min(0.3, i))
  const c = 155.4 * x ** 5 - 30.4 * x ** 4 - 43.3 * x ** 3 + 46.3 * x ** 2 + 19.5 * x + 3.6
  return Math.max(0.85, c / 3.6)
}

function bestEffort(g: Grid, target: number): number | null {
  let best: number | null = null
  let a = 0
  for (let b = 1; b <= g.n; b++) {
    while (a + 1 < b && g.dist[b]! - g.dist[a + 1]! >= target) a++
    const over = g.dist[b]! - g.dist[a]! - target
    if (over < 0) continue
    const step = g.dist[a + 1]! - g.dist[a]!
    const frac = step > 0 ? Math.min(1, over / step) : 0
    const from = g.clock[a]! + (g.clock[a + 1]! - g.clock[a]!) * frac
    const time = g.clock[b]! - from
    if (best == null || time < best) best = time
  }
  return best
}

const WORK = new Set(['active', 'interval'])
const REST = new Set(['rest', 'recovery'])

export function analyze(raw: RawRun, s: Settings): { summary: RunSummary, detail: RunDetail } {
  const g = toGrid(raw)
  const { n, dist, clock, hr } = g
  const step = Array.from({ length: n }, (_, i) => dist[i + 1]! - dist[i]!)
  const speed = smooth(step, 2)
  const state = classify(g, speed, s)

  const altS = smooth(g.alt, 10)
  const factor = step.map((_, i) => {
    const a = Math.max(0, i - 10)
    const b = Math.min(n - 1, i + 10)
    const dx = dist[b]! - dist[a]!
    const y0 = altS[a]
    const y1 = altS[b]
    return y0 == null || y1 == null || dx < 15 ? 1 : gradeFactor((y1 - y0) / dx)
  })

  const range = (from: number, to: number) => {
    const time = [0, 0, 0]
    const d = [0, 0, 0]
    let hrSum = 0, hrN = 0, hrMax = 0
    for (let i = from; i < to; i++) {
      time[state[i]!]!++
      d[state[i]!]! += step[i]!
      const h = hr[i]
      if (h != null) { hrSum += h; hrN++; if (h > hrMax) hrMax = h }
    }
    return { time, d, hr: hrN ? hrSum / hrN : null, hrMax: hrMax || null }
  }

  const all = range(0, n)
  const [standTime, walkTime, runTime] = all.time as [number, number, number]
  const [standDistance, walkDistance, runDistance] = all.d as [number, number, number]

  const segments: Segment[] = []
  for (let i = 0; i < n;) {
    let j = i
    while (j < n && state[j] === state[i]) j++
    const r = range(i, j)
    segments.push({ state: state[i]!, start: i, duration: j - i, distance: dist[j]! - dist[i]!, hr: r.hr })
    i = j
  }

  // Werte, die nur Laufsekunden betreffen
  const bandLo = (s.hrMax * s.hrBandLow) / 100
  const bandHi = (s.hrMax * s.hrBandHigh) / 100
  const hrS = smooth(hr, 5)
  let gapDist = 0, hrSum = 0, hrN = 0, effDist = 0, bandT = 0, bandD = 0, cadSum = 0, cadN = 0, cadDist = 0
  const zones = [0, 0, 0, 0, 0]
  const steady: number[] = []
  let sinceRunStart = 0
  for (let i = 0; i < n; i++) {
    const h = hr[i]
    if (h != null) {
      const z = Math.floor((h / s.hrMax) * 10) - 5
      if (z >= 0) zones[Math.min(4, z)]!++
    }
    if (state[i] !== 2) { sinceRunStart = 0; continue }
    sinceRunStart++
    const gd = step[i]! * factor[i]!
    gapDist += gd
    const c = g.cad[i]
    if (c) { cadSum += c; cadN++; cadDist += step[i]! }
    if (h != null) { hrSum += h; hrN++; effDist += gd }
    // Der Puls hinkt dem Tempo nach: erste Minute jedes Laufabschnitts zählt nicht.
    const hs = hrS[i]
    if (hs != null && sinceRunStart > 60 && hs >= bandLo && hs <= bandHi) { bandT++; bandD += gd }
    if (h != null && i >= 300) steady.push(i)
  }

  // Strukturierte Workouts: aktive Runden sind die Belastungen
  const laps = raw.laps.map(l => {
    // Echtzeit -> Rasterindex
    const idx = (x: number) => { let lo = 0, hi = n; while (lo < hi) { const mid = (lo + hi) >> 1; if (clock[mid]! < x) lo = mid + 1; else hi = mid } return lo }
    return { from: idx(l.start), to: idx(l.start + l.elapsed), intensity: l.intensity }
  })
  const work = laps.filter(l => l.intensity && WORK.has(l.intensity) && l.to - l.from >= 5)
  const structured = work.length >= 2 && laps.some(l => l.intensity && REST.has(l.intensity))
  const breaks = segments.filter((x, i) => x.state !== 2 && x.duration >= 20 && i > 0 && i < segments.length - 1)
  const walkShare = (walkTime + standTime) / Math.max(1, n)

  let autoType: RunType = 'easy'
  if (structured || (breaks.length >= 3 && walkShare >= 0.1)) autoType = 'interval'
  else if (all.d.reduce((a, b) => a + b, 0) >= s.longRunKm * 1000) autoType = 'long'

  const rep = (from: number, to: number): Rep => {
    const r = range(from, to)
    return { start: from, duration: to - from, distance: dist[to]! - dist[from]!, hr: r.hr, hrMax: r.hrMax }
  }
  const reps = autoType !== 'interval'
    ? []
    : structured
      ? work.map(l => rep(l.from, l.to))
      : segments.filter(x => x.state === 2 && x.duration >= 20).map(x => rep(x.start, x.start + x.duration))
  let workPace: number | null = null
  if (structured) {
    // Auch innerhalb aktiver Runden zählen nur Laufsekunden.
    let wt = 0, wd = 0
    for (const l of work) { const r = range(l.from, l.to); wt += r.time[2]!; wd += r.d[2]! }
    workPace = pace(wt, wd)
  }

  let decoupling: number | null = null
  if (autoType !== 'interval' && steady.length >= 2100) {
    const mid = steady.length >> 1
    const ef = (idx: number[]) => {
      let d = 0, h = 0
      for (const i of idx) { d += step[i]! * factor[i]!; h += hr[i]! }
      return d / h
    }
    const e1 = ef(steady.slice(0, mid))
    decoupling = ((e1 - ef(steady.slice(mid))) / e1) * 100
  }

  const best: Record<string, number> = {}
  for (const m of BEST_DISTANCES) { const b = bestEffort(g, m); if (b != null) best[String(m)] = b }

  const splits: Split[] = []
  for (let km = 1, i = 0; i < n; km++) {
    let j = i
    while (j < n && dist[j]! < km * 1000) j++
    const r = range(i, j)
    const len = dist[j]! - dist[i]!
    if (len >= 50) splits.push({ km, distance: len, runPace: pace(r.time[2]!, r.d[2]!), totalPace: pace(j - i, len), hr: r.hr, walkTime: r.time[0]! + r.time[1]! })
    i = Math.max(j, i + 1)
  }

  let peakHr: number | null = null
  for (const h of smooth(hr, 15)) if (h != null && h > (peakHr ?? 0)) peakHr = h

  // Diagrammdaten ausdünnen; 15-s-Glättung macht den Verlauf lesbar
  const every = Math.max(1, Math.ceil(n / 700))
  // Je Abschnitt glätten, sonst verschwimmen Gehen und Laufen an den Übergängen.
  const vS = segments.flatMap(x => smooth(step.slice(x.start, x.start + x.duration), 7))
  const stream: RunDetail['stream'] = { d: [], t: [], pace: [], hr: [], alt: [], state: [] }
  for (let i = 0; i < n; i += every) {
    const v = vS[i]
    stream.d.push(+(dist[i]! / 1000).toFixed(3))
    stream.t.push(i)
    stream.pace.push(v != null && v >= STAND_SPEED ? Math.round(1000 / v) : null)
    stream.hr.push(hr[i] ?? null)
    stream.alt.push(altS[i] == null ? null : +altS[i]!.toFixed(1))
    stream.state.push(state[i]!)
  }

  const total = standDistance + walkDistance + runDistance
  const ses = raw.session
  const runCadence = cadN >= 30 ? cadSum / cadN : null
  return {
    summary: {
      autoType,
      distance: total,
      timer: n,
      elapsed: ses.elapsed ?? (clock[n] ?? n),
      runTime, walkTime, standTime, runDistance, walkDistance,
      runPace: pace(runTime, runDistance),
      gapPace: raw.rec.alt.some(a => a != null) ? pace(runTime, gapDist) : null,
      movingPace: pace(runTime + walkTime, runDistance + walkDistance),
      totalPace: pace(n, total),
      workPace,
      repCount: reps.length,
      avgHr: all.hr,
      runHr: hrN ? hrSum / hrN : null,
      maxHr: all.hrMax,
      peakHr,
      efficiency: hrN >= 60 ? effDist / (hrSum / 60) : null,
      hrPace: bandT >= 120 ? pace(bandT, bandD) : null,
      hrPaceTime: bandT,
      decoupling,
      runCadence,
      stride: runCadence ? cadDist / (cadSum / 60) : null,
      ascent: ses.ascent,
      calories: ses.calories,
      aerobicTe: ses.aerobicTe,
      anaerobicTe: ses.anaerobicTe,
      load: ses.load,
      avgPower: ses.avgPower,
      groundContact: ses.groundContact,
      verticalRatio: ses.verticalRatio,
      best
    },
    detail: { segments, reps, splits, zones, stream }
  }
}
