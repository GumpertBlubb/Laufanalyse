import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import type { ImportStatus } from '../../shared/utils/types'

const empty = (): ImportStatus => ({ running: false, total: 0, done: 0, added: 0, duplicates: 0, skipped: 0, errors: [], finishedAt: null })
let status = empty()
type Job = { name: string, load: () => Uint8Array }
const queue: Job[] = []

export const importStatus = () => status

const pauseLoop = () => new Promise<void>(r => setImmediate(r))
const isFit = (n: string) => /\.fit$/i.test(n)
const isZip = (n: string) => /\.zip$/i.test(n)
const fail = (name: string, e: unknown) => {
  if (status.errors.length < 50) status.errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`)
}

function importFit(name: string, data: Uint8Array) {
  try {
    const raw = parseFit(data)
    if (!raw) status.skipped++
    else if (insertRun(raw)) status.added++
    else status.duplicates++
  } catch (e) { fail(name, e) }
}

/** Der Garmin-Gesamtexport enthält ZIPs in ZIPs, daher rekursiv. */
async function importZip(name: string, data: Uint8Array, depth = 0) {
  const names: string[] = []
  unzipSync(data, { filter: f => { if (isFit(f.name) || (isZip(f.name) && depth < 3)) names.push(f.name); return false } })
  status.total += names.length
  // In Blöcken entpacken, damit der Speicher am Raspberry reicht.
  for (let i = 0; i < names.length; i += 25) {
    const block = new Set(names.slice(i, i + 25))
    for (const [n, content] of Object.entries(unzipSync(data, { filter: f => block.has(f.name) }))) {
      if (isZip(n)) {
        try { await importZip(n, content, depth + 1) } catch (e) { fail(n, e) }
      } else importFit(n, content)
      status.done++
      await pauseLoop()
    }
  }
}

async function work() {
  while (queue.length) {
    const job = queue.shift()!
    try {
      const data = job.load()
      if (isZip(job.name)) await importZip(job.name, data)
      else if (isFit(job.name)) importFit(job.name, data)
      else fail(job.name, 'nur .fit und .zip werden unterstützt')
    } catch (e) { fail(job.name, e) }
    status.done++
    await pauseLoop()
  }
  if (status.added) await updateAutoHrMax()
}

export function enqueue(jobs: Job[]) {
  if (!jobs.length) return
  queue.push(...jobs)
  if (status.running) { status.total += jobs.length; return }
  status = { ...empty(), running: true, total: jobs.length }
  work()
    .catch(e => fail('Import', e))
    .finally(() => {
      status.running = false
      status.finishedAt = Date.now()
    })
}

/** Sucht im Import-Ordner nach neuen oder geänderten Dateien. Löscht dort nichts. */
export function scanImportDir() {
  const dir = resolve(useRuntimeConfig().importDir)
  if (!existsSync(dir)) return
  const db = useDb()
  const jobs: Job[] = []
  for (const f of readdirSync(dir, { recursive: true }) as string[]) {
    if (!isFit(f) && !isZip(f)) continue
    const path = join(dir, f)
    const st = statSync(path)
    // Dateien, die gerade noch kopiert werden, erst beim nächsten Durchlauf
    if (!st.isFile() || Date.now() - st.mtimeMs < 5000) continue
    const stamp = `${st.size}:${Math.round(st.mtimeMs)}`
    const seen = db.prepare('SELECT stamp FROM seen_files WHERE path = ?').get(f) as { stamp: string } | undefined
    if (seen?.stamp === stamp) continue
    db.prepare('INSERT INTO seen_files (path, stamp) VALUES (?, ?) ON CONFLICT (path) DO UPDATE SET stamp = excluded.stamp').run(f, stamp)
    jobs.push({ name: f, load: () => readFileSync(path) })
  }
  enqueue(jobs)
}
