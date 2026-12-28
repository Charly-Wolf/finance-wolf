import { ref } from 'vue'

/**
 * Loading and failure state of a screen's data. Starts as loading. Only the latest load sets the
 * state; a task that can overlap checks `isCurrent` before keeping its data.
 */
export function useLoad(task: (isCurrent: () => boolean) => Promise<void>) {
  const loading = ref(true)
  const loadFailed = ref(false)
  let latest = 0

  async function load(): Promise<void> {
    const started = ++latest
    const isCurrent = () => started === latest
    loading.value = true
    loadFailed.value = false
    try {
      await task(isCurrent)
    } catch {
      if (isCurrent()) loadFailed.value = true
    } finally {
      if (isCurrent()) loading.value = false
    }
  }

  return { loading, loadFailed, load }
}
