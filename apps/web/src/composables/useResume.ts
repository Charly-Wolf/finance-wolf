import { onMounted, onUnmounted } from 'vue'

/** Runs when the app comes back to the front: what it shows may be old by then. */
export function useResume(task: () => void) {
  const onChange = () => {
    if (document.visibilityState === 'visible') task()
  }
  onMounted(() => document.addEventListener('visibilitychange', onChange))
  onUnmounted(() => document.removeEventListener('visibilitychange', onChange))
}
