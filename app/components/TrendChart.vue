<script setup lang="ts">
const props = defineProps<{ runs: RunListItem[], metric: Metric }>()
const { el, width } = useWidth()
const H = 280
const M = { t: 14, r: 14, b: 26, l: 48 }

const pts = computed(() => props.runs
  .map(r => ({ r, x: (r.startTime + r.utcOffset) * 1000, y: props.metric.get(r) }))
  .filter((p): p is typeof p & { y: number } => p.y != null)
  .sort((a, b) => a.x - b.x))
// Schneller = oben: bei Pace-Werten ist die Achse umgedreht.
const invert = computed(() => props.metric.kind === 'pace')

const dom = computed(() => {
  const ys = pts.value.map(p => p.y)
  const lo = Math.min(...ys), hi = Math.max(...ys)
  const pad = (hi - lo || Math.abs(hi) * 0.1 || 1) * 0.1
  const x0 = pts.value[0]?.x ?? 0, x1 = pts.value[pts.value.length - 1]?.x ?? 1
  const xp = (x1 - x0) * 0.02 || 86400_000
  return { y0: lo >= 0 ? Math.max(0, lo - pad) : lo - pad, y1: hi + pad, x0: x0 - xp, x1: x1 + xp }
})
const sx = (v: number) => M.l + ((v - dom.value.x0) / (dom.value.x1 - dom.value.x0)) * (width.value - M.l - M.r)
const sy = (v: number) => {
  const f = (v - dom.value.y0) / (dom.value.y1 - dom.value.y0)
  return M.t + (invert.value ? f : 1 - f) * (H - M.t - M.b)
}
const yt = computed(() => ticks(dom.value.y0, dom.value.y1, 5, props.metric.kind !== 'num'))
const xt = computed(() => {
  const n = Math.max(2, Math.floor(width.value / 130))
  return Array.from({ length: n }, (_, i) => dom.value.x0 + ((i + 0.5) / n) * (dom.value.x1 - dom.value.x0))
})
// Trendlinie je Art: Mittel aus dem Lauf und bis zu drei davor
const lines = computed(() => (Object.keys(TYPE_LABEL) as RunType[]).flatMap((type) => {
  const a = pts.value.filter(p => p.r.type === type)
  if (a.length < 3) return []
  const d = a.map((p, i) => {
    const w = a.slice(Math.max(0, i - 3), i + 1)
    return `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(w.reduce((s, q) => s + q.y, 0) / w.length).toFixed(1)}`
  }).join('')
  return [{ type, d }]
}))
const types = computed(() => (Object.keys(TYPE_LABEL) as RunType[]).filter(t => pts.value.some(p => p.r.type === t)))

const hover = ref<(typeof pts.value)[number] | null>(null)
watch(() => [props.metric, props.runs], () => { hover.value = null })
function move(e: PointerEvent) {
  const b = (e.currentTarget as SVGElement).getBoundingClientRect()
  const x = e.clientX - b.left, y = e.clientY - b.top
  let best = null, bd = 40 ** 2
  for (const p of pts.value) {
    const d = (sx(p.x) - x) ** 2 + (sy(p.y) - y) ** 2
    if (d < bd) { bd = d; best = p }
  }
  hover.value = best
}
</script>

<template>
  <div ref="el" class="chart">
    <div v-if="types.length > 1" class="legend">
      <span v-for="t in types" :key="t"><i :style="{ background: TYPE_COLOR[t] }" />{{ TYPE_LABEL[t] }}</span>
      <span v-if="invert" class="muted">oben = schneller</span>
    </div>
    <p v-if="!pts.length" class="empty">Für diese Auswahl gibt es keine Werte.</p>
    <svg
      v-else :width="width" :height="H" role="img" :aria-label="`${metric.label} im Zeitverlauf, Werte siehe Tabelle`"
      :style="{ cursor: hover ? 'pointer' : 'default' }"
      @pointermove="move" @pointerleave="hover = null" @click="hover && navigateTo(`/lauf/${hover.r.id}`)"
    >
      <g v-for="v in yt" :key="v">
        <line class="grid" :x1="M.l" :x2="width - M.r" :y1="sy(v)" :y2="sy(v)" />
        <text class="tick" :x="M.l - 8" :y="sy(v) + 4" text-anchor="end">{{ metric.fmt(v) }}</text>
      </g>
      <text v-for="v in xt" :key="v" class="tick" :x="sx(v)" :y="H - 6" text-anchor="middle">{{ fmtDay(v) }}</text>
      <path v-for="l in lines" :key="l.type" :d="l.d" fill="none" :stroke="TYPE_COLOR[l.type]" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <circle
        v-for="p in pts" :key="p.r.id" :cx="sx(p.x)" :cy="sy(p.y)" :r="hover === p ? 6 : 4.5"
        :fill="TYPE_COLOR[p.r.type]" stroke="var(--surface)" stroke-width="2"
      />
    </svg>
    <div v-if="hover" class="tip" :style="{ left: `${Math.min(width - 190, Math.max(0, sx(hover.x) + 12))}px`, top: `${sy(hover.y) + 30}px` }">
      <strong>{{ metric.fmt(hover.y) }} {{ metric.unit }}</strong>
      <span>{{ runTitle(hover.r) }}, {{ fmtNum(hover.r.distance / 1000, 1) }} km</span>
      <span class="muted">{{ fmtDate(hover.r) }}</span>
    </div>
  </div>
</template>
