<script setup lang="ts">
export interface Series { name: string, color: string, x: number[], y: (number | null)[], scaleY?: (number | null)[] }
const props = withDefaults(defineProps<{
  series: Series[]
  label: string
  fmtY: (v: number) => string
  unit?: string
  invert?: boolean
  time?: boolean
  height?: number
  /** Kleinste Spanne der y-Achse, damit flache Verläufe flach aussehen */
  minSpan?: number
  /** Hinterlegte Bereiche (Gehen/Stehen) auf der x-Achse */
  bands?: { from: number, to: number }[]
}>(), { unit: '', height: 220, minSpan: 1, bands: () => [] })
const { el, width } = useWidth()
const M = { t: 10, r: 12, b: 26, l: 46 }

const dom = computed(() => {
  const ys = props.series.flatMap(s => (s.scaleY ?? s.y).filter((v): v is number => v != null))
  // Ausreißer (Anlaufen, GPS-Sprünge) sollen die Achse nicht stauchen.
  const lo = quantile(ys, 0.01), hi = quantile(ys, 0.98)
  const pad = Math.max((hi - lo) * 0.08, (props.minSpan - (hi - lo)) / 2)
  return { y0: lo - pad, y1: hi + pad, x1: Math.max(0.01, ...props.series.map(s => s.x[s.x.length - 1] ?? 0)) }
})
const sx = (v: number) => M.l + (v / dom.value.x1) * (width.value - M.l - M.r)
const sy = (v: number) => {
  const f = Math.min(1, Math.max(0, (v - dom.value.y0) / (dom.value.y1 - dom.value.y0)))
  return M.t + (props.invert ? f : 1 - f) * (props.height - M.t - M.b)
}
const yt = computed(() => ticks(dom.value.y0, dom.value.y1, 4, props.time))
const xt = computed(() => ticks(0, dom.value.x1, Math.max(3, Math.floor(width.value / 90))))
const paths = computed(() => props.series.map((s) => {
  let d = ''
  let pen = false
  s.x.forEach((x, i) => {
    const y = s.y[i]
    if (y == null) { pen = false; return }
    d += `${pen ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`
    pen = true
  })
  return d
}))

const at = ref<number | null>(null)
function move(e: PointerEvent) {
  const b = (e.currentTarget as SVGElement).getBoundingClientRect()
  const v = ((e.clientX - b.left - M.l) / (width.value - M.l - M.r)) * dom.value.x1
  at.value = v >= 0 && v <= dom.value.x1 ? v : null
}
const tip = computed(() => at.value == null
  ? []
  : props.series.map((s) => {
      if (at.value! > (s.x[s.x.length - 1] ?? 0)) return { s, y: null }
      let lo = 0, hi = s.x.length - 1
      while (lo < hi) { const m = (lo + hi) >> 1; if (s.x[m]! < at.value!) lo = m + 1; else hi = m }
      return { s, y: s.y[lo] ?? null }
    }))
</script>

<template>
  <div ref="el" class="chart">
    <svg :width="width" :height="height" role="img" :aria-label="label" @pointermove="move" @pointerleave="at = null">
      <rect v-for="(b, i) in bands" :key="i" class="band" :x="sx(b.from)" :width="Math.max(1, sx(b.to) - sx(b.from))" :y="M.t" :height="height - M.t - M.b" />
      <g v-for="v in yt" :key="v">
        <line class="grid" :x1="M.l" :x2="width - M.r" :y1="sy(v)" :y2="sy(v)" />
        <text class="tick" :x="M.l - 8" :y="sy(v) + 4" text-anchor="end">{{ fmtY(v) }}</text>
      </g>
      <text v-for="v in xt" :key="v" class="tick" :x="sx(v)" :y="height - 6" text-anchor="middle">{{ fmtNum(v, v % 1 ? 1 : 0) }}</text>
      <path v-for="(d, i) in paths" :key="i" :d="d" fill="none" :stroke="series[i]!.color" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <template v-if="at != null">
        <line class="cross" :x1="sx(at)" :x2="sx(at)" :y1="M.t" :y2="height - M.b" />
        <template v-for="(t, i) in tip" :key="i">
          <circle v-if="t.y != null" :cx="sx(at)" :cy="sy(t.y)" r="4.5" :fill="t.s.color" stroke="var(--surface)" stroke-width="2" />
        </template>
      </template>
    </svg>
    <div v-if="at != null" class="tip" :style="{ left: `${sx(at) > width / 2 ? Math.max(0, sx(at) - 190) : sx(at) + 12}px`, top: '8px' }">
      <span class="muted">km {{ fmtNum(at, 2) }}</span>
      <span v-for="(t, i) in tip" :key="i"><i :style="{ background: t.s.color }" /><strong>{{ t.y == null ? '–' : fmtY(t.y) }} {{ t.y == null ? '' : unit }}</strong><template v-if="series.length > 1">{{ ` ${t.s.name}` }}</template></span>
    </div>
  </div>
</template>
