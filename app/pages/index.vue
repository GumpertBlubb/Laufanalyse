<script setup lang="ts">
useHead({ title: 'Läufe' })
const { data: runs, error, status } = await useFetch<RunListItem[]>('/api/runs', { default: () => [], deep: false })
const { data: settings } = await useFetch<Settings>('/api/settings')

const RANGES = [{ v: 28, l: '4 Wochen' }, { v: 84, l: '12 Wochen' }, { v: 182, l: '6 Monate' }, { v: 365, l: '1 Jahr' }, { v: 0, l: 'Alles' }]
const range = useState('range', () => 182)
const type = useState<RunType | 'all'>('type', () => 'all')
const metricKey = useState('metric', () => 'runPace')
const selected = useState<number[]>('selected', () => [])
const sort = useState('sort', () => ({ key: 'date', asc: false }))

const byType = computed(() => runs.value.filter(r => type.value === 'all' || r.type === type.value))
const filtered = computed(() => {
  const from = range.value ? Date.now() / 1000 - range.value * 86400 : 0
  return byType.value.filter(r => r.startTime >= from)
})

// "Werde ich schneller?": letzte 4 Wochen gegen die 4 Wochen davor
const tiles = computed(() => {
  const now = Date.now() / 1000
  const win = (a: number, b: number) => byType.value.filter(r => r.startTime >= now - a * 86400 && r.startTime < now - b * 86400)
  const cur = win(28, 0), old = win(56, 28)
  // Mit dem jeweiligen Umfang gewichtet, damit kurze Läufe nicht überwiegen
  const mean = (a: RunListItem[], key: string, w: (r: RunListItem) => number) => {
    let s = 0, n = 0
    for (const r of a) { const v = metric(key).get(r); if (v != null) { s += v * w(r); n += w(r) } }
    return n ? s / n : null
  }
  const tile = (key: string, w: (r: RunListItem) => number) => {
    const m = metric(key), v = mean(cur, key, w)
    return { label: m.label, value: m.fmt(v), unit: m.unit, help: m.help, delta: deltaText(m, v, mean(old, key, w)) }
  }
  const km = (a: RunListItem[]) => a.reduce((s, r) => s + r.distance, 0) / 4000
  const dist = { ...metric('distance'), digits: 1 }
  return [
    tile('hrPace', r => r.hrPaceTime),
    tile('runPace', r => r.runDistance),
    tile('efficiency', r => r.runTime),
    { label: 'Umfang pro Woche', value: fmtNum(km(cur), 1), unit: 'km', help: undefined, delta: old.length ? deltaText(dist, km(cur), km(old)) : null }
  ]
})

const CHART = ['runPace', 'hrPace', 'gapPace', 'workPace', 'efficiency', 'distance', 'timer', 'aerobicTe', 'anaerobicTe', 'load', 'runHr', 'runCadence', 'decoupling', 'best1000', 'best5000', 'best10000']
const chartLabel = (k: string) => (k.startsWith('best') ? `Schnellste ${metric(k).label}` : metric(k).label)
const cur = computed(() => metric(metricKey.value))

const COLS = ['distance', 'timer', 'runPace', 'movingPace', 'hrPace', 'runHr', 'efficiency', 'aerobicTe', 'anaerobicTe']
const SHORT: Record<string, string> = { movingPace: 'Garmin-Pace', hrPace: 'bei Vgl.-Puls', runHr: 'Puls', efficiency: 'm/Schlag' }
const sorted = computed(() => {
  const { key, asc } = sort.value
  const get = (r: RunListItem) => (key === 'date' ? r.startTime : metric(key).get(r))
  return [...filtered.value].sort((a, b) => {
    const x = get(a), y = get(b)
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1
    return asc ? x - y : y - x
  })
})
const setSort = (key: string) => { sort.value = { key, asc: sort.value.key === key ? !sort.value.asc : key !== 'date' && metric(key).better === 'low' } }
const ariaSort = (key: string) => (sort.value.key === key ? (sort.value.asc ? 'ascending' : 'descending') : undefined)
const arrow = (key: string) => (sort.value.key === key ? (sort.value.asc ? ' ↑' : ' ↓') : '')
const toggle = (id: number) => {
  if (selected.value.includes(id)) selected.value = selected.value.filter(x => x !== id)
  else if (selected.value.length < MAX_COMPARE) selected.value = [...selected.value, id]
}
</script>

<template>
  <p v-if="error" class="notice bad">Die Läufe konnten nicht geladen werden: {{ error.message }}</p>
  <section v-else-if="status === 'success' && !runs.length" class="card hello">
    <h1>Noch keine Läufe</h1>
    <p>Importiere deine Garmin-Dateien, dann siehst du hier, ob du schneller wirst.</p>
    <NuxtLink to="/import" class="btn primary">Läufe importieren</NuxtLink>
  </section>
  <template v-else>
    <div class="filters">
      <div class="seg" role="group" aria-label="Trainingsart">
        <button :aria-pressed="type === 'all'" @click="type = 'all'">Alle</button>
        <button v-for="(l, t) in TYPE_LABEL" :key="t" :aria-pressed="type === t" @click="type = t">{{ l }}</button>
      </div>
      <label>Zeitraum <select v-model="range"><option v-for="r in RANGES" :key="r.v" :value="r.v">{{ r.l }}</option></select></label>
    </div>

    <h2 class="sub">Letzte 4 Wochen <span class="muted">gegenüber den 4 Wochen davor</span></h2>
    <section class="tiles">
      <div v-for="t in tiles" :key="t.label" class="card tile" :title="t.help">
        <span class="lbl">{{ t.label }}</span>
        <span class="val">{{ t.value }} <small>{{ t.unit }}</small></span>
        <Delta :d="t.delta" />
      </div>
    </section>
    <p v-if="type === 'all'" class="muted">Laufpace und Meter pro Herzschlag hängen davon ab, wie viele Intervalle und lange Läufe dabei waren. Wähle oben eine Trainingsart für den direkten Vergleich.</p>

    <section class="card">
      <div class="head">
        <h2>{{ chartLabel(metricKey) }}</h2>
        <label>Wert <select v-model="metricKey"><option v-for="k in CHART" :key="k" :value="k">{{ chartLabel(k) }}</option></select></label>
      </div>
      <p v-if="metricKey === 'hrPace' && settings" class="muted">Tempo bei Puls {{ Math.round(settings.hrMax * settings.hrBandLow / 100) }} bis {{ Math.round(settings.hrMax * settings.hrBandHigh / 100) }}. Damit sind auch Intervalle und lange Läufe vergleichbar.</p>
      <p v-else-if="cur.help" class="muted">{{ cur.help }}</p>
      <TrendChart :runs="filtered" :metric="cur" />
    </section>

    <section class="card">
      <div class="head"><h2>{{ filtered.length }} Läufe</h2><span class="muted">Zum Vergleichen 2 bis {{ MAX_COMPARE }} auswählen</span></div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th><span class="sr">Auswahl</span></th>
              <th class="l" :aria-sort="ariaSort('date')"><button @click="setSort('date')">Lauf{{ arrow('date') }}</button></th>
              <th v-for="k in COLS" :key="k" :aria-sort="ariaSort(k)"><button :title="metric(k).help" @click="setSort(k)">{{ SHORT[k] ?? metric(k).label }}{{ arrow(k) }}</button></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in sorted" :key="r.id" :class="{ on: selected.includes(r.id) }">
              <td><input type="checkbox" :checked="selected.includes(r.id)" :disabled="!selected.includes(r.id) && selected.length >= MAX_COMPARE" :aria-label="`${runTitle(r)} vom ${fmtDate(r)} auswählen`" @change="toggle(r.id)"></td>
              <td class="l">
                <NuxtLink :to="`/lauf/${r.id}`"><i class="dot" :style="{ background: TYPE_COLOR[r.type] }" />{{ runTitle(r) }}</NuxtLink>
                <div class="muted">{{ fmtDate(r) }}</div>
              </td>
              <td v-for="k in COLS" :key="k" :class="{ strong: k === 'runPace' }">{{ metric(k).fmt(metric(k).get(r)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="selected.length" class="bar">
      <span>{{ selected.length }} ausgewählt</span>
      <button class="btn" @click="selected = []">Aufheben</button>
      <NuxtLink v-if="selected.length > 1" class="btn primary" :to="`/vergleich?ids=${selected.join(',')}`">Vergleichen</NuxtLink>
      <span v-else class="muted">noch einen auswählen</span>
    </div>
  </template>
</template>
