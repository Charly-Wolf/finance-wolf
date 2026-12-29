import { onMounted, ref } from 'vue'
import { fetchBalances } from '../lib/api'
import { hasEur } from '../lib/eur'

/** Whether forms should offer euros; false until the balances show some, and if they fail to load. */
export function useEurInUse() {
  const inUse = ref(false)
  onMounted(async () => {
    try {
      inUse.value = hasEur(await fetchBalances())
    } catch {
      // Euros stay out: the form works without them.
    }
  })
  return inUse
}
