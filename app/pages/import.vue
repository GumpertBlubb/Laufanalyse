<script setup lang="ts">
useHead({ title: 'Import' })
const status = ref<ImportStatus | null>(null)
const uploading = ref('')
const failed = ref<string[]>([])
const over = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let gone = false

async function poll() {
  clearTimeout(timer)
  try { status.value = await $fetch<ImportStatus>('/api/import') } catch { /* nächster Versuch folgt */ }
  if (!gone) timer = setTimeout(poll, status.value?.running ? 700 : 5000)
}
onMounted(poll)
onBeforeUnmount(() => { gone = true; clearTimeout(timer) })

async function upload(list: FileList | null | undefined) {
  failed.value = []
  const files = [...(list ?? [])]
  for (const [i, f] of files.entries()) {
    if (!/\.(fit|zip)$/i.test(f.name)) { failed.value.push(`${f.name}: nur .fit und .zip`); continue }
    uploading.value = `Datei ${i + 1} von ${files.length} wird hochgeladen`
    const body = new FormData()
    body.append('file', f)
    try { status.value = await $fetch<ImportStatus>('/api/import', { method: 'POST', body }) } catch { failed.value.push(`${f.name}: Hochladen fehlgeschlagen`) }
  }
  uploading.value = ''
  poll()
}
</script>

<template>
  <h1>Läufe importieren</h1>
  <label class="card drop" :class="{ over }" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="over = false; upload($event.dataTransfer?.files)">
    <input type="file" multiple accept=".fit,.zip" class="sr" @change="upload(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''">
    <strong>Dateien hierher ziehen oder auswählen</strong>
    <span class="muted">.fit oder .zip, auch viele auf einmal. Bereits vorhandene Läufe werden übersprungen.</span>
  </label>
  <p v-if="uploading" class="notice" role="status">{{ uploading }}</p>
  <section v-if="status && (status.running || status.finishedAt)" class="card" role="status">
    <h2>{{ status.running ? `Wird eingelesen: ${status.done} von ${status.total}` : 'Letzter Import abgeschlossen' }}</h2>
    <progress v-if="status.running" :value="status.done" :max="status.total" />
    <p><strong>{{ status.added }}</strong> neu, {{ status.duplicates }} schon vorhanden, {{ status.skipped }} ohne Lauf</p>
    <ul v-if="status.errors.length"><li v-for="e in status.errors" :key="e">{{ e }}</li></ul>
    <NuxtLink v-if="!status.running && status.added" to="/" class="btn primary">Zu den Läufen</NuxtLink>
  </section>
  <ul v-if="failed.length" class="notice bad"><li v-for="f in failed" :key="f">{{ f }}</li></ul>
  <section class="card prose">
    <h2>So kommst du zu den Dateien</h2>
    <h3>Alle bisherigen Läufe auf einmal</h3>
    <p>Fordere bei Garmin unter „Konto → Datenverwaltung → Daten exportieren“ deinen Gesamtexport an. Garmin schickt dir per E-Mail einen Link zu einer ZIP-Datei. Die kannst du hier unverändert hochladen, andere Sportarten werden ausgelassen.</p>
    <h3>Einzelne Läufe</h3>
    <p>Öffne den Lauf in Garmin Connect im Browser und wähle im Zahnrad-Menü „Original exportieren“ (oder „Datei exportieren“). Die ZIP-Datei hier hochladen.</p>
    <h3>Über den Import-Ordner</h3>
    <p>Dateien im Ordner <code>import</code> neben der <code>docker-compose.yml</code> werden jede Minute automatisch eingelesen. Gut geeignet für sehr große Exporte.</p>
  </section>
</template>
