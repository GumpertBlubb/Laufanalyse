import assert from 'node:assert/strict'
import test from 'node:test'
import { makeFit, type Block } from '../scripts/make-fit.ts'
import { parseFit } from '../server/utils/fit.ts'
import { analyze, DEFAULT_SETTINGS } from '../shared/utils/analysis.ts'

const START = new Date(Date.UTC(2026, 9, 1, 16, 0, 0))
const near = (a: number | null, b: number, tol: number, what = '') => assert.ok(a != null && Math.abs(a - b) <= tol, `${what}: ${a} statt ${b} (±${tol})`)
const run = (blocks: Block[], o = {}, s = {}) => {
  const raw = parseFit(makeFit(START, blocks, o))!
  return { raw, ...analyze(raw, { ...DEFAULT_SETTINGS, ...s }) }
}
const RUN: Block = { seconds: 180, speed: 1000 / 300, cadence: 172, hr: 165 } // 5:00/km
const WALK: Block = { seconds: 120, speed: 1000 / 600, cadence: 112, hr: 120 } // 10:00/km
const EASY: Block = { seconds: 1800, speed: 1000 / 360, cadence: 164, hr: 145 } // 6:00/km

test('Intervalle: Laufpace enthält keine Gehpausen', () => {
  const { summary: s } = run([RUN, WALK, RUN, WALK, RUN, WALK, RUN, WALK, RUN])
  near(s.runPace, 300, 3, 'Laufpace')
  near(s.movingPace, 1380 / (900 * 1 / 300 + 480 / 600), 3, 'Pace in Bewegung')
  near(s.runTime, 900, 15, 'Laufzeit')
  near(s.walkTime, 480, 15, 'Gehzeit')
  assert.equal(s.autoType, 'interval')
  assert.equal(s.repCount, 5)
  near(s.runDistance + s.walkDistance, s.distance, 1, 'Summe')
})

test('Dauerlauf: alle Pace-Werte sind gleich', () => {
  const { summary: s } = run([EASY])
  for (const p of [s.runPace, s.movingPace, s.totalPace, s.gapPace]) near(p, 360, 2)
  assert.equal(s.autoType, 'easy')
  near(s.runCadence, 164, 1, 'Schrittfrequenz')
  near(s.stride, (1000 / 360) * 60 / 164, 0.01, 'Schrittlänge')
})

test('Ohne Schrittfrequenz entscheidet das Tempo', () => {
  const { summary: s } = run([RUN, WALK, RUN, WALK, RUN, WALK, RUN], { noCadence: true })
  near(s.runPace, 300, 4)
  assert.equal(s.runCadence, null)
})

test('Schnelles Gehen bleibt Gehen, langsames Traben bleibt Laufen', () => {
  const { summary: s } = run([{ seconds: 300, speed: 2.05, cadence: 128, hr: 120 }, { seconds: 300, speed: 1.9, cadence: 152, hr: 140 }])
  near(s.walkTime, 300, 5); near(s.runTime, 300, 5)
})

test('Stehen zählt weder zur Laufpace noch zur Pace in Bewegung', () => {
  const { summary: s } = run([EASY, { seconds: 90, speed: 0, cadence: 0, hr: 110 }, EASY])
  near(s.standTime, 90, 6); near(s.runPace, 360, 2); near(s.movingPace, 360, 2)
  assert.equal(s.autoType, 'easy')
})

test('Angehaltene Uhr verfälscht Zeit und Pace nicht, Bestzeiten zählen sie mit', () => {
  const { summary: s } = run([{ ...EASY, seconds: 900 }, { seconds: 300, speed: 0, cadence: 0, hr: 100, paused: true }, { ...EASY, seconds: 900 }])
  near(s.timer, 1800, 2, 'Uhrzeit'); near(s.elapsed, 2100, 2, 'Gesamtzeit'); near(s.runPace, 360, 2)
  near(s.best['1000']!, 360, 2, 'beste 1 km')
  near(s.best['5000']!, 1800 + 300, 3, 'beste 5 km über die Pause')
})

test('Strukturiertes Workout: Belastungspace nur aus aktiven Runden', () => {
  const jog: Block = { seconds: 120, speed: 1000 / 420, cadence: 158, hr: 140, intensity: 'recovery' }
  const hard: Block = { ...RUN, intensity: 'active' }
  const { summary: s, detail } = run([{ ...EASY, seconds: 600, intensity: 'warmup' }, hard, jog, hard, jog, hard, { ...EASY, seconds: 300, intensity: 'cooldown' }])
  assert.equal(s.autoType, 'interval')
  assert.equal(detail.reps.length, 3)
  near(s.workPace, 300, 3, 'Belastungspace')
  assert.ok(s.runPace! > 320)
})

test('Steigung: bereinigte Pace ist bergauf schneller als die echte', () => {
  const { summary: s } = run([{ ...EASY, grade: 0.05 }])
  near(s.runPace, 360, 2)
  near(s.gapPace, 360 / ((46.3 * 0.0025 + 19.5 * 0.05 + 3.6 - 43.3 * 0.000125) / 3.6), 6, 'GAP')
})

test('Vergleichspuls: Pace nur im Pulsbereich', () => {
  const { summary: s } = run([EASY], {}, { hrMax: 190 }) // 145 liegt in 133–162
  near(s.hrPace, 360, 3)
  near(s.efficiency, (1000 / 360) * 60 / 145, 0.05, 'Meter pro Herzschlag')
  assert.equal(run([EASY], {}, { hrMax: 170 }).summary.hrPace, null)
})

test('Langer Lauf wird nach Distanz erkannt, Kilometer-Splits sind vollständig', () => {
  const { summary: s, detail } = run([{ ...EASY, seconds: 4500 }])
  assert.equal(s.autoType, 'long')
  assert.equal(detail.splits.length, 13)
  near(detail.splits.reduce((a, b) => a + b.distance, 0), s.distance, 1)
  near(s.decoupling, 0, 1, 'Drift')
})

test('Garmin-Werte und Zeitzone werden übernommen', () => {
  const { raw, summary: s } = run([EASY], { aerobic: 3.4, anaerobic: 1.2, load: 155 })
  near(s.aerobicTe, 3.4, 0.01); near(s.anaerobicTe, 1.2, 0.01); near(s.load, 155, 0.1)
  assert.equal(raw.startTime, START.getTime() / 1000)
  assert.equal(raw.utcOffset, 3600)
})

test('Andere Sportarten werden übersprungen, kaputte Dateien gemeldet', () => {
  assert.equal(parseFit(makeFit(START, [EASY], { sport: 'cycling' })), null)
  assert.throws(() => parseFit(new Uint8Array([1, 2, 3, 4])))
})
