export const fmtPace = (s: number | null | undefined) => {
  if (s == null) return '–'
  const r = Math.round(s)
  return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`
}
export const fmtDur = (s: number | null | undefined) => {
  if (s == null) return '–'
  const r = Math.round(s)
  const h = Math.floor(r / 3600)
  const m = Math.floor((r % 3600) / 60)
  const ss = String(r % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
export const fmtNum = (v: number | null | undefined, digits = 0) =>
  v == null ? '–' : v.toLocaleString('de-AT', { minimumFractionDigits: digits, maximumFractionDigits: digits })

type Dated = { startTime: number, utcOffset: number }
// Zeigt die Ortszeit der Uhr, unabhängig von der Zeitzone des Browsers.
const local = (r: Dated) => new Date((r.startTime + r.utcOffset) * 1000)
export const fmtDate = (r: Dated) => local(r).toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'UTC' })
export const fmtDay = (ms: number) => new Date(ms).toLocaleDateString('de-AT', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const fmtTime = (r: Dated) => local(r).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
