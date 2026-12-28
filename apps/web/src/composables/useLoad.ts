import { ref } from 'vue'

/** Loading and failure state of a screen's data. Starts as loading. */
export function useLoad(task: () => Promise<void>) {
  const loading = ref(true)
  const loadFailed = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    loadFailed.value = false
    try {
      await task()
    } catch {
      loadFailed.value = true
    } finally {
      loading.value = false
    }
  }

  return { loading, loadFailed, load }
}
