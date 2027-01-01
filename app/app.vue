<script setup lang="ts">
useHead({ titleTemplate: t => (t && t !== 'Laufvergleich' ? `${t} – Laufvergleich` : 'Laufvergleich') })
</script>

<template>
  <header class="top">
    <nav>
      <NuxtLink to="/" class="brand">Laufvergleich</NuxtLink>
      <NuxtLink to="/">Läufe</NuxtLink>
      <NuxtLink to="/import">Import</NuxtLink>
      <NuxtLink to="/einstellungen">Einstellungen</NuxtLink>
    </nav>
  </header>
  <main><NuxtPage /></main>
</template>
