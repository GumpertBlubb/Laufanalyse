import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { analyze, DEFAULT_SETTINGS } from '../../shared/utils/analysis'
import type { RawRun, RunFull, RunListItem, RunType, Settings } from '../../shared/utils/types'

let db: DatabaseSync | undefined

export function useDb(): DatabaseSync {
  if (db) return db
  const dir = resolve(useRuntimeConfig().dataDir)
  mkdirSync(dir, { recursive: true })
  const d = new DatabaseSync(join(dir, 'laufvergleich.db'))
  d.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY,
      start_time INTEGER NOT NULL UNIQUE,
      utc_offset INTEGER NOT NULL,
      sub_sport TEXT,
      name TEXT,
      note TEXT,
      type_override TEXT,
      raw BLOB NOT NULL,
      summary TEXT NOT NULL,
      detail TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS seen_files (path TEXT PRIMARY KEY, stamp TEXT NOT NULL);
  `)
  return (db = d)
}

export function getSettings(): Settings {
  const row = useDb().prepare('SELECT json FROM settings WHERE id = 1').get() as { json: string } | undefined
  return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.json) : {}) }
}

export function saveSettings(s: Settings) {
  useDb().prepare('INSERT INTO settings (id, json) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET json = excluded.json').run(JSON.stringify(s))
}

const COLS = 'id, start_time, utc_offset, sub_sport, name, note, type_override, summary'

function toItem(r: any): RunListItem {
  const summary = JSON.parse(r.summary)
  return {
    ...summary,
    id: r.id,
    startTime: r.start_time,
    utcOffset: r.utc_offset,
    subSport: r.sub_sport,
    name: r.name,
    note: r.note,
    type: (r.type_override as RunType | null) ?? summary.autoType
  }
}

export const listRuns = (): RunListItem[] =>
  useDb().prepare(`SELECT ${COLS} FROM runs ORDER BY start_time DESC`).all().map(toItem)

export function getRun(id: number): RunFull | null {
  const r = useDb().prepare(`SELECT ${COLS}, detail FROM runs WHERE id = ?`).get(id) as any
  return r ? { ...toItem(r), detail: JSON.parse(r.detail) } : null
}

/** false = Lauf war schon vorhanden */
export function insertRun(raw: RawRun): boolean {
  const start = Math.round(raw.startTime)
  if (useDb().prepare('SELECT 1 FROM runs WHERE start_time = ?').get(start)) return false
  const { summary, detail } = analyze(raw, getSettings())
  useDb().prepare('INSERT INTO runs (start_time, utc_offset, sub_sport, raw, summary, detail) VALUES (?, ?, ?, ?, ?, ?)')
    .run(start, raw.utcOffset, raw.subSport, gzipSync(JSON.stringify(raw)), JSON.stringify(summary), JSON.stringify(detail))
  return true
}

const pauseLoop = () => new Promise<void>(r => setImmediate(r))

/** Rechnet alle Läufe mit den aktuellen Einstellungen neu. */
export async function reanalyzeAll() {
  const d = useDb()
  const s = getSettings()
  const ids = d.prepare('SELECT id FROM runs').all() as { id: number }[]
  const read = d.prepare('SELECT raw FROM runs WHERE id = ?')
  const write = d.prepare('UPDATE runs SET summary = ?, detail = ? WHERE id = ?')
  for (const { id } of ids) {
    const row = read.get(id) as { raw: Uint8Array } | undefined
    if (!row) continue
    const { summary, detail } = analyze(JSON.parse(gunzipSync(row.raw).toString()), s)
    write.run(JSON.stringify(summary), JSON.stringify(detail), id)
    await pauseLoop()
  }
}

/** Maximalpuls aus den Läufen; null, solange kein brauchbarer Pulswert da ist. */
export function detectedHrMax(): number | null {
  const peak = Math.max(0, ...listRuns().map(r => r.peakHr ?? 0))
  return peak > 120 ? Math.round(peak) : null
}

/** Passt den Maximalpuls an die Läufe an, falls er nicht fest eingetragen ist. */
export async function updateAutoHrMax(): Promise<boolean> {
  const s = getSettings()
  if (!s.hrMaxAuto) return false
  const next = detectedHrMax() ?? DEFAULT_SETTINGS.hrMax
  if (next === s.hrMax) return false
  saveSettings({ ...s, hrMax: next })
  await reanalyzeAll()
  return true
}
