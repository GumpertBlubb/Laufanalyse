// Erzeugt erfundene Läufe zum Ausprobieren: npm run demo  ->  Ordner demo-fit/
import { mkdirSync, writeFileSync } from 'node:fs'
import { makeFit, type Block } from './make-fit.ts'

let seed = 42
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const noise = () => rnd() - 0.5
const out = process.argv[2] ?? 'demo-fit'
mkdirSync(out, { recursive: true })

const first = Date.UTC(2026, 8, 7, 16, 30)
for (let w = 0; w < 16; w++) {
  const gain = 1 + w * 0.006
  const form = () => gain * (1 + noise() * 0.03)
  const save = (day: number, kind: string, blocks: Block[], o: object) => {
    const start = new Date(first + (w * 7 + day) * 86400_000 + Math.round(rnd() * 3600) * 1000)
    writeFileSync(`${out}/${start.toISOString().slice(0, 10)}-${kind}.fit`, makeFit(start, blocks, { noise, ...o }))
  }
  const e = 2.7 * form()
  const hills = Array.from({ length: 8 }, (_, i) => ({ seconds: 300, speed: e * (i % 2 ? 1.03 : 0.97), cadence: 164, hr: 146 + i, grade: i % 2 ? -0.015 : 0.015 }))
  save(0, 'dauerlauf', hills, { aerobic: 2.8 + rnd() * 0.5, anaerobic: 0.1, load: 90 })
  const f = 3.5 * form()
  const reps: Block[] = Array.from({ length: 6 }, () => [
    { seconds: 180, speed: f, cadence: 176, hr: 176 },
    { seconds: 120, speed: 1.45, cadence: 112, hr: 128 }
  ]).flat()
  const wu: Block = { seconds: 600, speed: 2.6 * gain, cadence: 162, hr: 140 }
  // Jedes zweite Intervalltraining als strukturiertes Workout
  const mark = w % 2 ? reps.map((b, i) => ({ ...b, intensity: i % 2 ? 'rest' as const : 'active' as const })) : reps
  save(2, 'intervall', w % 2 ? [{ ...wu, intensity: 'warmup' }, ...mark, { ...wu, seconds: 300, intensity: 'cooldown' }] : [wu, ...mark], { aerobic: 3.2 + rnd() * 0.5, anaerobic: 2 + rnd(), load: 160 })
  const l = 2.55 * form()
  const long: Block[] = Array.from({ length: 11 + Math.min(6, w >> 1) }, (_, i) => ({ seconds: 450, speed: l * (1 - i * 0.003), cadence: 161, hr: 142 + i }))
  long.splice(6, 0, { seconds: 60, speed: 0, cadence: 0, hr: 120 })
  save(5, 'langer-lauf', long, { aerobic: 3.6 + rnd() * 0.7, anaerobic: 0, load: 210 })
}
console.log(`Demo-Läufe liegen in ${out}/`)
