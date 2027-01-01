<script setup lang="ts">
useHead({ title: 'Vergleich' })
const route = useRoute()
const ids = computed(() => String(route.query.ids ?? '').split(',').map(Number).filter(n => Number.isInteger(n) && n > 0).slice(0, MAX_COMPARE))
const { data: runs, error } = await useAsyncData(() => `cmp-${ids.value.join('-')}`, async () => {
  const r = await Promise.all(ids.value.map(id => $fetch<RunFull>(`/api/runs/${id}`)))
  // Der älteste Lauf ist die Basis, so liest sich die Differenz als Entwicklung.
  return r.sort((a, b) => a.startTime - b.startTime)
}, { default: () => [] as RunFull[], deep: false })

const onlyRun = ref(true)
const name = (r: RunFull) => `${runTitle(r)} ${fmtDate(r)}`
const series = (key: 'pace' | 'hr') => runs.value.map((r, i) => {
  const s = r.detail.stream
  if (!onlyRun.value) return { name: name(r), color: RUN_COLORS[i]!, x: s.d, y: s[key] }
  // Gehpausen herausschneiden und die Laufabschnitte aneinanderreihen
  const x: number[] = [], y: (number | null)[] = []
  let d = 0
  s.d.forEach((v, j) => {
    if (s.state[j] !== 2) return
    // Linie an der Nahtstelle zweier Laufabschnitte unterbrechen
    if (j && s.state[j - 1] !== 2 && x.length) { x.push(+d.toFixed(3)); y.push(null) }
    d += Math.max(0, (s.d[j + 1] ?? v) - v)
    x.push(+d.toFixed(3)); y.push(s[key][j] ?? null)
  })
  return { name: name(r), color: RUN_COLORS[i]!, x, y }
})
const pace = computed(() => series('pace'))
const hr = computed(() => series('hr'))
const groups = computed(() => METRIC_GROUPS
  .map(g => ({ ...g, metrics: g.metrics.filter(m => runs.value.some(r => m.get(r) != null)) }))
  .filter(g => g.metrics.length))
const mixed = computed(() => new Set(runs.value.map(r => r.type)).size > 1)
</script>

<template>
  <p v-if="error" class="notice bad">Der Vergleich konnte nicht geladen werden. Vielleicht wurde ein Lauf gelöscht.</p>
  <section v-else-if="runs.length < 2" class="card hello">
    <h1>Zu wenige Läufe</h1><p>Wähle in der Liste mindestens zwei Läufe aus.</p>
    <NuxtLink to="/" class="btn primary">Zur Liste</NuxtLink>
  </section>
  <template v-else>
    <h1>Vergleich</h1>
    <p v-if="mixed" class="notice">Unterschiedliche Trainingsarten: Am ehrlichsten ist hier die <strong>Pace bei Vergleichspuls</strong>. Die Laufpace ist bei Intervallen naturgemäß schneller.</p>
    <section class="card">
      <div class="scroll">
        <table class="cmp">
          <thead>
            <tr>
              <th class="l">Abweichung zum ältesten Lauf</th>
              <th v-for="(r, i) in runs" :key="r.id">
                <NuxtLink :to="`/lauf/${r.id}`"><i class="dot" :style="{ background: RUN_COLORS[i] }" />{{ runTitle(r) }}</NuxtLink>
                <div class="muted">{{ fmtDate(r) }}</div>
              </th>
            </tr>
          </thead>
          <tbody v-for="g in groups" :key="g.title">
            <tr class="grp"><th :colspan="runs.length + 1" class="l">{{ g.title }}</th></tr>
            <tr v-for="m in g.metrics" :key="m.key">
              <th class="l" scope="row" :title="m.help">{{ m.label }}</th>
              <td v-for="(r, i) in runs" :key="r.id">
                <span class="strong">{{ m.fmt(m.get(r)) }}</span> <small v-if="m.unit && m.get(r) != null" class="muted">{{ m.unit }}</small>
                <div v-if="i && deltaText(m, m.get(r), m.get(runs[0]!))"><Delta :d="deltaText(m, m.get(r), m.get(runs[0]!))" /></div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <section class="card">
      <div class="head">
        <h2>Pace über die Strecke</h2>
        <label><input v-model="onlyRun" type="checkbox"> Nur Laufabschnitte</label>
      </div>
      <div class="legend"><span v-for="s in pace" :key="s.name"><i :style="{ background: s.color }" />{{ s.name }}</span><span class="muted">oben = schneller</span></div>
      <LineChart :series="pace" label="Pace über die Strecke" :fmt-y="fmtPace" unit="/km" :min-span="40" invert time :height="260" />
      <h2>Puls über die Strecke</h2>
      <LineChart :series="hr" label="Puls über die Strecke" :fmt-y="v => fmtNum(v)" unit="bpm" :min-span="20" />
      <p class="muted">x-Achse: {{ onlyRun ? 'gelaufene Kilometer, Gehen und Stehen herausgeschnitten' : 'Kilometer' }}</p>
    </section>
  </template>
</template>
