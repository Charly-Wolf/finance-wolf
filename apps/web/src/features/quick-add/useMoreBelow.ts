import { onBeforeUnmount, onMounted, onUpdated, ref, type Ref } from 'vue'

/** Whether part of `content` is still under `bar`, which is stuck over it, and a way to see it. */
export function useMoreBelow(
  root: Ref<HTMLElement | null>,
  content: Ref<HTMLElement | null>,
  bar: Ref<HTMLElement | null>,
) {
  const more = ref(false)
  const hidden = () =>
    content.value && bar.value
      ? content.value.getBoundingClientRect().bottom - bar.value.getBoundingClientRect().top
      : 0
  // A few pixels are only the edge of the last field.
  const measure = () => {
    more.value = hidden() > 8
  }

  function showRest() {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const scroller = root.value?.closest('.screen-content') ?? root.value
    scroller?.scrollBy({ top: hidden() + 14, behavior: calm ? 'auto' : 'smooth' })
  }

  let sizes: ResizeObserver | undefined
  onMounted(() => {
    // Captured: it is the container of the screen that scrolls, and scroll does not bubble.
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    sizes = new ResizeObserver(measure)
    if (content.value) sizes.observe(content.value)
    measure()
  })
  onUpdated(measure)
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', measure, true)
    window.removeEventListener('resize', measure)
    sizes?.disconnect()
  })

  return { more, showRest }
}
