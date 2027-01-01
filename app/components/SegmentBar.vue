<script setup lang="ts">
// Zeitband eines Laufs: auf einen Blick, wann gelaufen und wann gegangen wurde.
const props = defineProps<{ segments: Segment[], total: number }>()
const shades = ['var(--stand)', 'var(--walk)', 'var(--s1)']
const totals = computed(() => [2, 1, 0].map(st => ({ st, t: props.segments.filter(s => s.state === st).reduce((a, s) => a + s.duration, 0) })).filter(x => x.t))
</script>

<template>
  <div>
    <div class="legend">
      <span v-for="x in totals" :key="x.st"><i :style="{ background: shades[x.st] }" />{{ STATE_LABEL[x.st] }} {{ fmtDur(x.t) }} ({{ Math.round((x.t / total) * 100) }} %)</span>
    </div>
    <div class="segbar">
      <div
        v-for="(s, i) in segments" :key="i" :style="{ flexGrow: s.duration, background: shades[s.state] }"
        :title="`${STATE_LABEL[s.state]} ${fmtDur(s.duration)}, ${Math.round(s.distance)} m${s.state ? `, ${fmtPace(s.distance > 20 ? s.duration / s.distance * 1000 : null)} /km` : ''}`"
      />
    </div>
  </div>
</template>
