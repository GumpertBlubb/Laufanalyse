<script setup lang="ts">
useHead({ title: 'Einstellungen' })
const { data } = await useFetch<Settings>('/api/settings')
const { data: hr } = await useFetch<{ detected: number | null }>('/api/hr-max')
const s = ref<Settings>({ ...DEFAULT_SETTINGS, ...data.value })
// Beim Einschalten gleich den ermittelten Wert zeigen, nicht erst nach dem Speichern.
watch(() => s.value.hrMaxAuto, (auto) => { if (auto) s.value.hrMax = hr.value?.detected ?? DEFAULT_SETTINGS.hrMax })
const busy = ref(false)
const msg = ref<{ bad: boolean, text: string } | null>(null)
async function save() {
  busy.value = true
  msg.value = null
  try {
    s.value = await $fetch<Settings>('/api/settings', { method: 'PUT', body: s.value })
    msg.value = { bad: false, text: 'Gespeichert. Alle Läufe wurden neu berechnet.' }
  } catch (e: any) {
    msg.value = { bad: true, text: e?.data?.statusMessage ?? e?.statusMessage ?? 'Speichern fehlgeschlagen.' }
  }
  busy.value = false
}
const bpm = (p: number) => Math.round((s.value.hrMax * p) / 100)
</script>

<template>
  <h1>Einstellungen</h1>
  <form class="card form" @submit.prevent="save">
    <h2>Puls</h2>
    <label class="row"><input v-model="s.hrMaxAuto" type="checkbox"> Maximalpuls aus den Läufen ermitteln ({{ hr?.detected ? `ermittelt: ${hr.detected}` : 'noch kein Wert' }})</label>
    <label>Maximalpuls <input v-model.number="s.hrMax" type="number" min="120" max="230" :disabled="s.hrMaxAuto" required></label>
    <p class="muted">Wenn du deinen Maximalpuls kennst, trage ihn ein. Der ermittelte Wert ist zu niedrig, solange kein sehr harter Lauf dabei ist.</p>
    <label>Vergleichspuls von (% vom Maximum) <input v-model.number="s.hrBandLow" type="number" min="40" max="95" required></label>
    <label>Vergleichspuls bis (% vom Maximum) <input v-model.number="s.hrBandHigh" type="number" min="45" max="100" required></label>
    <p class="muted">Entspricht {{ bpm(s.hrBandLow) }} bis {{ bpm(s.hrBandHigh) }} Schlägen. In diesem Bereich wird dein Tempo über alle Läufe verglichen.</p>
    <h2>Gehen oder Laufen</h2>
    <label>Laufen ab Schrittfrequenz (Schritte pro Minute) <input v-model.number="s.runCadence" type="number" min="100" max="200" required></label>
    <p class="muted">Gehen liegt meist bei 100 bis 130, Laufen über 150. Zählt langsames Traben als Gehen, senke den Wert.</p>
    <label>Ohne Schrittfrequenz: Laufen schneller als (Sekunden pro km) <input v-model.number="s.runPace" type="number" min="240" max="900" required></label>
    <p class="muted">Entspricht {{ fmtPace(s.runPace) }} /km.</p>
    <label>Kürzeste Dauer eines Abschnitts (Sekunden) <input v-model.number="s.minSegment" type="number" min="1" max="60" required></label>
    <h2>Trainingsart</h2>
    <label>Langer Lauf ab (km) <input v-model.number="s.longRunKm" type="number" min="3" max="60" step="0.5" required></label>
    <button class="btn primary" :disabled="busy">{{ busy ? 'Wird neu berechnet' : 'Speichern' }}</button>
    <p v-if="msg" class="notice" :class="{ bad: msg.bad }" role="status">{{ msg.text }}</p>
  </form>
</template>
