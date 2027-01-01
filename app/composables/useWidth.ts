/** Breite eines Elements, damit Diagramme mit dem Fenster mitwachsen. */
export function useWidth() {
  const el = ref<HTMLElement>()
  const width = ref(640)
  let ro: ResizeObserver | undefined
  onMounted(() => {
    ro = new ResizeObserver(([e]) => { if (e) width.value = Math.max(260, e.contentRect.width) })
    if (el.value) ro.observe(el.value)
  })
  onBeforeUnmount(() => ro?.disconnect())
  return { el, width }
}
