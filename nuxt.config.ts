export default defineNuxtConfig({
  compatibilityDate: '2026-10-01',
  // Reine Client-App: entlastet den Raspberry, der Server liefert nur Daten.
  ssr: false,
  telemetry: false,
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  app: {
    head: {
      title: 'Laufvergleich',
      htmlAttrs: { lang: 'de' },
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
    }
  },
  runtimeConfig: {
    dataDir: './data', // NUXT_DATA_DIR
    importDir: './import' // NUXT_IMPORT_DIR
  }
})
