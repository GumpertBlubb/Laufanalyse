<script setup lang="ts">
const id = Number(useRoute().params.id)
const { data: run, error } = await useFetch<RunFull>(`/api/runs/${id}`, { deep: false })
const { data: all } = await useFetch<RunListItem[]>('/api/runs', { default: () => [], deep: false })
const { data: settings } = await useFetch<Settings>('/api/settings')
useHead({ title: () => (run.value ? runTitle(run.value) : 'Lauf') })

const name = ref(run.value?.name ?? '')
const note = ref(run.value?.note ?? '')
const failed = ref('')
async function patch(body: object) {
  failed.value = ''
  try { run.value = await $fetch<RunFull>(`/api/runs/${id}`, { method: 'PATCH', body }) } catch { failed.value = 'Die Änderung wurde nicht gespeichert.' }
}
async function remove() {
  if (!confirm('Diesen Lauf aus dem Laufvergleich löschen? In Garmin bleibt er erhalten.')) return
  try {
    await $fetch(`/api/runs/${id}`, { method: 'DELETE' })
    useState<number[]>('selected', () => []).value = []
    await navigateTo('/')
  } catch { failed.value = 'Der Lauf wurde nicht gelöscht.' }
}

// Letzter früherer Lauf gleicher Art mit ähnlicher Distanz
const similar = computed(() => {
  const r = run.value
  return r && all.value
    .filter(x => x.type === r.type && x.startTime < r.startTime && Math.abs(x.distance / r.distance - 1) < 0.2)
    .sort((a, b) => b.startTime - a.startTime)[0]
})
const tiles = computed(() => run.value
  ? ['runPace', ...(run.value.workPace ? ['workPace'] : []), 'hrPace', 'distance', 'timer', ...(run.value.workPace ? [] : ['runHr']), 'aerobicTe', 'anaerobicTe'].map((k) => {
      const m = metric(k)
      return { m, v: m.get(run.value!), d: similar.value ? deltaText(m, m.get(run.value!), m.get(similar.value)) : null }
    })
  : [])
const st = computed(() => run.value!.detail.stream)
const bands = computed(() => {
  const out: { from: number, to: number }[] = []
  st.value.state.forEach((s, i) => {
    if (s === 2) return
    const to = st.value.d[i + 1] ?? st.value.d[i]!
    const l = out[out.length - 1]
    if (l && l.to >= st.value.d[i]!) l.to = to
    else out.push({ from: st.value.d[i]!, to })
  })
  return out
})
const line = (y: (number | null)[], n: string) => [{ name: n, color: 'var(--s1)', x: st.value.d, y }]
// Die Achse richtet sich nach dem Laufen; Gehen liegt am unteren Rand.
const paceLine = computed(() => {
  const running = st.value.pace.filter((_, i) => st.value.state[i] === 2)
  return line(st.value.pace, 'Pace').map(s => ({ ...s, scaleY: running.length ? running : undefined }))
})
const zoneSum = computed(() => run.value!.detail.zones.reduce((a, b) => a + b, 0))
const zoneNames = ['Sehr locker', 'Locker', 'Aerob', 'Schwelle', 'Maximal']
const repPace = (r: Rep) => (r.distance > 20 ? (r.duration / r.distance) * 1000 : null)
const groups = computed(() => METRIC_GROUPS.map(g => ({ ...g, metrics: g.metrics.filter(m => m.get(run.value!) != null) })).filter(g => g.metrics.length))
</script>

<template>
  <section v-if="error || !run" class="card hello"><h1>Lauf nicht gefunden</h1><NuxtLink to="/" class="btn primary">Zur Liste</NuxtLink></section>
  <template v-else>
    <div class="head">
      <div>
        <h1>{{ runTitle(run) }}</h1>
        <p class="muted">{{ fmtDate(run) }}, {{ fmtTime(run) }} Uhr</p>
      </div>
      <NuxtLink v-if="similar" class="btn primary" :to="`/vergleich?ids=${similar.id},${run.id}`">Mit ähnlichem Lauf vom {{ fmtDate(similar) }} vergleichen</NuxtLink>
    </div>
    <p v-if="failed" class="notice bad">{{ failed }}</p>

    <section class="tiles">
      <div v-for="t in tiles" :key="t.m.key" class="card tile" :title="t.m.help">
        <span class="lbl">{{ t.m.label }}</span>
        <span class="val">{{ t.m.fmt(t.v) }} <small>{{ t.v == null ? '' : t.m.unit }}</small></span>
        <Delta v-if="t.d" :d="t.d" />
      </div>
    </section>
    <p v-if="similar" class="muted">Abweichungen gegenüber dem ähnlichen Lauf vom {{ fmtDate(similar) }}.</p>

    <section class="card">
      <h2>Laufen und Gehen</h2>
      <SegmentBar :segments="run.detail.segments" :total="run.timer" />
      <p>Garmin zeigt für diesen Lauf etwa <strong>{{ fmtPace(run.movingPace) }} /km</strong> in Bewegung. Beim Laufen selbst warst du mit <strong>{{ fmtPace(run.runPace) }} /km</strong> unterwegs.</p>
    </section>

    <section class="card">
      <div class="head"><h2>Pace</h2><span class="muted">oben = schneller<template v-if="bands.length">, grau = Gehen oder Stehen</template></span></div>
      <LineChart :series="paceLine" label="Pace über die Strecke" :fmt-y="fmtPace" unit="/km" :min-span="60" invert time :bands="bands" />
      <template v-if="st.hr.some(v => v != null)">
        <h2>Puls</h2>
        <LineChart :series="line(st.hr, 'Puls')" label="Puls über die Strecke" :fmt-y="v => fmtNum(v)" unit="bpm" :height="180" :bands="bands" />
      </template>
      <template v-if="st.alt.some(v => v != null)">
        <h2>Höhe</h2>
        <LineChart :series="line(st.alt, 'Höhe')" label="Höhe über die Strecke" :fmt-y="v => fmtNum(v)" unit="m" :min-span="20" :height="130" />
      </template>
      <p class="muted">x-Achse: Kilometer</p>
    </section>

    <div class="cols">
      <section v-if="run.detail.reps.length" class="card">
        <h2>{{ run.workPace ? 'Belastungen laut Workout' : 'Laufabschnitte' }}</h2>
        <div class="scroll"><table>
          <thead><tr><th>Nr.</th><th>Dauer</th><th>Meter</th><th>Pace</th><th>Puls max.</th></tr></thead>
          <tbody><tr v-for="(r, i) in run.detail.reps" :key="i"><td>{{ i + 1 }}</td><td>{{ fmtDur(r.duration) }}</td><td>{{ fmtNum(r.distance) }}</td><td class="strong">{{ fmtPace(repPace(r)) }}</td><td>{{ fmtNum(r.hrMax) }}</td></tr></tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>Kilometer</h2>
        <div class="scroll"><table>
          <thead><tr><th>km</th><th>Laufpace</th><th>Gesamt</th><th>Puls</th><th>Gehen/Stehen</th></tr></thead>
          <tbody><tr v-for="s in run.detail.splits" :key="s.km"><td>{{ s.distance > 990 ? s.km : fmtNum(s.km - 1 + s.distance / 1000, 2) }}</td><td class="strong">{{ fmtPace(s.runPace) }}</td><td>{{ fmtPace(s.totalPace) }}</td><td>{{ fmtNum(s.hr) }}</td><td>{{ s.walkTime ? fmtDur(s.walkTime) : '–' }}</td></tr></tbody>
        </table></div>
      </section>
      <section v-if="zoneSum && settings" class="card">
        <h2>Pulszonen</h2>
        <div v-for="(z, i) in run.detail.zones" :key="i" class="zone">
          <span>Z{{ i + 1 }} {{ zoneNames[i] }}<br><small class="muted">{{ i === 4 ? 'ab' : '' }} {{ Math.ceil(settings.hrMax * (0.5 + i / 10)) }}{{ i < 4 ? `–${Math.ceil(settings.hrMax * (0.6 + i / 10)) - 1}` : '' }}</small></span>
          <div><div :style="{ width: `${(z / Math.max(...run.detail.zones)) * 100}%` }" /></div>
          <span class="num">{{ fmtDur(z) }}</span>
        </div>
      </section>
      <section class="card">
        <h2>Alle Werte</h2>
        <table>
          <tbody v-for="g in groups" :key="g.title">
            <tr class="grp"><th colspan="2" class="l">{{ g.title }}</th></tr>
            <tr v-for="m in g.metrics" :key="m.key"><th class="l" :title="m.help">{{ m.label }}</th><td>{{ m.fmt(m.get(run)) }} <small class="muted">{{ m.unit }}</small></td></tr>
          </tbody>
        </table>
      </section>
    </div>

    <section class="card form">
      <h2>Bearbeiten</h2>
      <label>Name <input v-model="name" maxlength="120" :placeholder="TYPE_LABEL[run.type]" @change="patch({ name })"></label>
      <label>Trainingsart
        <select :value="run.type" @change="patch({ type: ($event.target as HTMLSelectElement).value })">
          <option v-for="(l, t) in TYPE_LABEL" :key="t" :value="t">{{ l }}{{ t === run.autoType ? ' (erkannt)' : '' }}</option>
        </select>
      </label>
      <label>Notiz <textarea v-model="note" rows="2" maxlength="2000" @change="patch({ note })" /></label>
      <button class="btn danger" @click="remove">Lauf löschen</button>
    </section>
  </template>
</template>
