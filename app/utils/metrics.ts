export const TYPE_LABEL: Record<RunType, string> = { easy: 'Dauerlauf', interval: 'Intervall', long: 'Langer Lauf' }
export const TYPE_COLOR: Record<RunType, string> = { easy: 'var(--s1)', interval: 'var(--s2)', long: 'var(--s3)' }
export const RUN_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)']
export const MAX_COMPARE = RUN_COLORS.length
export const STATE_LABEL = ['Stehen', 'Gehen', 'Laufen'] as const
export const runTitle = (r: RunListItem) => r.name || TYPE_LABEL[r.type]

export interface Metric {
  key: string
  label: string
  unit: string
  help?: string
  get: (r: RunSummary) => number | null
  fmt: (v: number | null) => string
  /** Was ist besser? Ohne Angabe wird nicht gewertet. */
  better?: 'low' | 'high'
  kind: 'pace' | 'time' | 'num'
  digits?: number
}

const paceM = (key: keyof RunSummary, label: string, help?: string): Metric =>
  ({ key, label, unit: '/km', help, get: r => r[key] as number | null, fmt: fmtPace, better: 'low', kind: 'pace' })
const timeM = (key: string, label: string, get: Metric['get'], better?: Metric['better'], help?: string): Metric =>
  ({ key, label, unit: '', help, get, fmt: fmtDur, better, kind: 'time' })
const numM = (key: keyof RunSummary, label: string, unit: string, digits = 0, better?: Metric['better'], help?: string, scale = 1): Metric =>
  ({ key, label, unit, help, digits, get: (r) => { const v = r[key] as number | null; return v == null ? null : v * scale }, fmt: v => fmtNum(v, digits), better, kind: 'num' })

export const METRIC_GROUPS: { title: string, metrics: Metric[] }[] = [
  {
    title: 'Tempo',
    metrics: [
      paceM('runPace', 'Laufpace', 'Nur die Abschnitte, in denen du wirklich läufst. Gehen und Stehen zählen nicht mit.'),
      paceM('gapPace', 'Laufpace bereinigt', 'Laufpace umgerechnet auf ebene Strecke.'),
      paceM('hrPace', 'Pace bei Vergleichspuls', 'Dein Tempo im festgelegten Pulsbereich. Sinkt es, bist du bei gleicher Anstrengung schneller.'),
      paceM('workPace', 'Pace der Belastungen', 'Nur die aktiven Runden eines auf der Uhr geplanten Workouts.'),
      paceM('movingPace', 'Pace in Bewegung (Garmin)', 'Gehen und Laufen gemischt, nur ohne Stehen.'),
      paceM('totalPace', 'Pace gesamt')
    ]
  },
  {
    title: 'Umfang',
    metrics: [
      numM('distance', 'Distanz', 'km', 2, undefined, undefined, 0.001),
      numM('runDistance', 'davon gelaufen', 'km', 2, undefined, undefined, 0.001),
      timeM('timer', 'Dauer', r => r.timer),
      timeM('runTime', 'davon gelaufen', r => r.runTime),
      timeM('walkTime', 'davon gegangen', r => r.walkTime),
      numM('ascent', 'Anstieg', 'm')
    ]
  },
  {
    title: 'Herz und Ausdauer',
    metrics: [
      numM('runHr', 'Puls beim Laufen', 'bpm'),
      numM('maxHr', 'Höchster Puls', 'bpm'),
      numM('efficiency', 'Meter pro Herzschlag', 'm', 2, 'high', 'Steigungsbereinigt, nur beim Laufen. Mehr ist besser. Nur innerhalb derselben Trainingsart vergleichen, weil der Puls bei Intervallen dem Tempo nachhinkt.'),
      numM('decoupling', 'Puls-Drift', '%', 1, 'low', 'Wie stark der Puls in der zweiten Hälfte im Verhältnis zum Tempo steigt. Unter 5 % gilt als gute Grundlage. Nur für gleichmäßige Läufe ab etwa 40 Minuten.')
    ]
  },
  {
    title: 'Trainingseffekt (Garmin)',
    metrics: [
      numM('aerobicTe', 'Aerob', '', 1, undefined, 'Skala 0 bis 5: Reiz für die Ausdauer.'),
      numM('anaerobicTe', 'Anaerob', '', 1, undefined, 'Skala 0 bis 5: Reiz für Tempo und Kraft.'),
      numM('load', 'Trainingsbelastung', ''),
      numM('calories', 'Kalorien', 'kcal')
    ]
  },
  {
    title: 'Laufstil',
    metrics: [
      numM('runCadence', 'Schrittfrequenz', 'spm', 0, undefined, 'Nur beim Laufen gemessen.'),
      numM('stride', 'Schrittlänge', 'm', 2),
      numM('groundContact', 'Bodenkontaktzeit', 'ms', 0, 'low'),
      numM('verticalRatio', 'Vertikales Verhältnis', '%', 1, 'low'),
      numM('avgPower', 'Leistung', 'W')
    ]
  },
  {
    title: 'Schnellste Teilstücke',
    metrics: ([['400', '400 m'], ['1000', '1 km'], ['5000', '5 km'], ['10000', '10 km'], ['21097.5', 'Halbmarathon']] as const)
      .map(([k, l]) => timeM(`best${k}`, l, r => r.best[k] ?? null, 'low'))
  }
]
export const METRICS = METRIC_GROUPS.flatMap(g => g.metrics)
export const metric = (key: string) => METRICS.find(m => m.key === key)!

/** Differenz in Worten, z. B. "12 s schneller". */
export function deltaText(m: Metric, v: number | null, base: number | null): { text: string, tone: 'good' | 'bad' | 'flat' } | null {
  if (v == null || base == null) return null
  const d = v - base
  const eps = m.kind === 'num' ? 0.5 * 10 ** -(m.digits ?? 0) : 0.5
  if (Math.abs(d) < eps) return { text: 'gleich', tone: 'flat' }
  const tone = !m.better ? 'flat' : (d < 0) === (m.better === 'low') ? 'good' : 'bad'
  const abs = m.kind === 'num' ? fmtNum(Math.abs(d), m.digits) : Math.abs(d) < 60 ? `${Math.round(Math.abs(d))} s` : fmtDur(Math.abs(d))
  if (m.kind === 'pace' || m.key.startsWith('best')) return { text: `${abs} ${d < 0 ? 'schneller' : 'langsamer'}`, tone }
  return { text: `${d > 0 ? '+' : '−'}${abs}`, tone }
}
