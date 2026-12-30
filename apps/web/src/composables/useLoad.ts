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

  /** Reads again behind what is on screen, which stays if this fails. */
  async function refresh(): Promise<void> {
    const started = ++latest
    const isCurrent = () => started === latest
    try {
      await task(isCurrent)
      if (isCurrent()) loadFailed.value = false
    } catch {
      // It took over from a load that never got to say how it ended.
      if (isCurrent() && loading.value) loadFailed.value = true
    } finally {
      if (isCurrent()) loading.value = false
    }
  }

  return { loading, loadFailed, load, refresh }
}
