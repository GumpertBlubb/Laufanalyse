export default defineNitroPlugin((nitro) => {
  const scan = () => {
    try { scanImportDir() } catch (e) { console.error('Import-Ordner:', e) }
  }
  scan()
  const timer = setInterval(scan, 60_000)
  nitro.hooks.hook('close', () => clearInterval(timer))
})
