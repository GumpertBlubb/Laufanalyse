/** Runde Achsenwerte; bei Zeiten in Schritten von Sekunden/Minuten. */
export function ticks(lo: number, hi: number, count: number, time = false): number[] {
  const span = hi - lo || 1
  const raw = span / count
  let step: number
  if (time) step = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].find(s => s >= raw) ?? 14400
  else {
    const p = 10 ** Math.floor(Math.log10(raw))
    step = ([1, 2, 5, 10].find(x => x * p >= raw) ?? 10) * p
  }
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(+v.toFixed(6))
  return out
}
export function quantile(a: number[], q: number): number {
  const s = [...a].sort((x, y) => x - y)
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] ?? 0
}
