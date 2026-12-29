import { todayInBuenosAires } from '@finance-wolf/shared'
import { ref } from 'vue'

/**
 * Today in Buenos Aires for a date field. Forms stay open for days, so the field asks again when it
 * gets the focus.
 */
export function useToday() {
  const today = ref(todayInBuenosAires())
  const refreshToday = () => {
    today.value = todayInBuenosAires()
  }
  return { today, refreshToday }
}
