<script setup lang="ts">
defineProps<{ d: ReturnType<typeof deltaText> }>()
</script>

<template>
  <span class="delta" :class="d?.tone">{{ d ? `${d.tone === 'good' ? '▲ ' : d.tone === 'bad' ? '▼ ' : ''}${d.text}` : 'kein Vergleichswert' }}</span>
</template>
