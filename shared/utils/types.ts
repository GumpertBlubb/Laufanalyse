export type RunType = 'interval' | 'long' | 'easy'
/** 0 = Stehen, 1 = Gehen, 2 = Laufen */
export type MotionState = 0 | 1 | 2

export interface RawLap {
  /** Sekunden seit Start (Echtzeit) */
  start: number
  elapsed: number
  intensity: string | null
}

/** Aus der FIT-Datei gelesene Rohdaten, Grundlage jeder Neuberechnung. */
export interface RawRun {
  startTime: number
  utcOffset: number
  subSport: string | null
  session: {
    distance: number | null
    timer: number | null
    elapsed: number | null
    ascent: number | null
    calories: number | null
    aerobicTe: number | null
    anaerobicTe: number | null
    load: number | null
    avgPower: number | null
    groundContact: number | null
    verticalRatio: number | null
  }
  laps: RawLap[]
  rec: {
    /** Echtzeit seit Start (s) */
    t: number[]
    /** Uhrzeit ohne Pausen (s) */
    m: number[]
    d: (number | null)[]
    hr: (number | null)[]
    /** Schritte pro Minute */
    cad: (number | null)[]
    alt: (number | null)[]
  }
}

export interface Settings {
  hrMax: number
  /** hrMax automatisch aus den Läufen bestimmen */
  hrMaxAuto: boolean
  /** Vergleichspuls-Bereich in % von hrMax */
  hrBandLow: number
  hrBandHigh: number
  /** Ab dieser Schrittfrequenz gilt es als Laufen */
  runCadence: number
  /** Ohne Schrittfrequenz: ab dieser Pace (s/km) gilt es als Laufen */
  runPace: number
  /** Kürzere Abschnitte werden dem Nachbarn zugeschlagen (s) */
  minSegment: number
  /** Ab dieser Distanz (km) gilt ein Lauf als lang */
  longRunKm: number
}

export interface Segment {
  state: MotionState
  start: number
  duration: number
  distance: number
  hr: number | null
}

export interface Rep {
  start: number
  duration: number
  distance: number
  hr: number | null
  hrMax: number | null
}

export interface Split {
  km: number
  distance: number
  runPace: number | null
  totalPace: number | null
  hr: number | null
  walkTime: number
}

export interface RunSummary {
  autoType: RunType
  distance: number
  timer: number
  elapsed: number
  runTime: number
  walkTime: number
  standTime: number
  runDistance: number
  walkDistance: number
  /** Pace nur der Laufabschnitte (s/km), die zentrale Vergleichszahl */
  runPace: number | null
  /** Laufpace auf die Ebene umgerechnet */
  gapPace: number | null
  /** Gehen + Laufen ohne Stehen, wie Garmins "Pace in Bewegung" */
  movingPace: number | null
  /** Distanz / Gesamtzeit der Uhr */
  totalPace: number | null
  /** Pace der aktiven Runden eines strukturierten Workouts */
  workPace: number | null
  repCount: number
  avgHr: number | null
  runHr: number | null
  maxHr: number | null
  /** Höchster 30-s-Mittelwert, robust gegen Messspitzen */
  peakHr: number | null
  /** Meter pro Herzschlag beim Laufen, steigungsbereinigt */
  efficiency: number | null
  /** Laufpace im Vergleichspuls-Bereich */
  hrPace: number | null
  hrPaceTime: number
  /** Puls-Drift in %, nur bei gleichmäßigen Läufen ab 40 min */
  decoupling: number | null
  runCadence: number | null
  stride: number | null
  ascent: number | null
  calories: number | null
  aerobicTe: number | null
  anaerobicTe: number | null
  load: number | null
  avgPower: number | null
  groundContact: number | null
  verticalRatio: number | null
  /** Bestzeit je Distanz in Sekunden */
  best: Record<string, number>
}

export interface RunDetail {
  segments: Segment[]
  reps: Rep[]
  splits: Split[]
  /** Sekunden in Zone 1–5 */
  zones: number[]
  stream: {
    /** km */
    d: number[]
    /** s (Uhrzeit ohne Pausen) */
    t: number[]
    /** s/km, geglättet */
    pace: (number | null)[]
    hr: (number | null)[]
    alt: (number | null)[]
    state: MotionState[]
  }
}

export interface RunListItem extends RunSummary {
  id: number
  startTime: number
  utcOffset: number
  subSport: string | null
  name: string | null
  note: string | null
  type: RunType
}

export type RunFull = RunListItem & { detail: RunDetail }

export interface ImportStatus {
  running: boolean
  total: number
  done: number
  added: number
  duplicates: number
  skipped: number
  errors: string[]
  finishedAt: number | null
}
