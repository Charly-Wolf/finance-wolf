import { readonly, ref, type Ref } from 'vue'

// The dollars are hidden until asked for; the pesos are not.
const cards = { dollars: true, pesos: false }
// One for the whole app: an eye on Saldos also counts on Resumen.
const state: Record<keyof typeof cards, Ref<boolean>> = {
  dollars: ref(cards.dollars),
  pesos: ref(cards.pesos),
}

/** Whether a card is hidden from whoever looks at this phone. */
export function useHiddenCard(card: keyof typeof cards) {
  const key = `hide-${card}`
  const hidden = state[card]
  try {
    const stored = localStorage.getItem(key)
    hidden.value = stored === null ? cards[card] : stored === '1'
  } catch {
    // The phone stores nothing: the last choice stands until the app is closed.
  }
  function toggle() {
    hidden.value = !hidden.value
    try {
      localStorage.setItem(key, hidden.value ? '1' : '0')
    } catch {
      // As above.
    }
  }
  return { hidden: readonly(hidden), toggle }
}
