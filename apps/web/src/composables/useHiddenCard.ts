import { computed, ref } from 'vue'

export type MoneyCard = 'dollars' | 'pesos'

// Until the setting is read: the dollars hidden, the pesos in sight.
const fallback: Record<MoneyCard, boolean> = { dollars: true, pesos: false }
/** Whether each card starts hidden, from the settings. */
const preference = { dollars: ref(fallback.dollars), pesos: ref(fallback.pesos) }
/** What the eye said last, one for the whole app; null while the setting decides. */
const eye = { dollars: ref<boolean | null>(null), pesos: ref<boolean | null>(null) }

// The phone keeps the last setting, so a card does not flash before it is read.
function remembered(card: MoneyCard): boolean {
  try {
    const stored = localStorage.getItem(`hide-setting-${card}`)
    return stored === null ? fallback[card] : stored === '1'
  } catch {
    return preference[card].value
  }
}

/** The setting was read or changed. A change overrules what the eye said. */
export function setCardPreference(card: MoneyCard, hidden: boolean) {
  if (hidden !== preference[card].value) eye[card].value = null
  preference[card].value = hidden
  try {
    localStorage.setItem(`hide-setting-${card}`, hidden ? '1' : '0')
  } catch {
    // Read again the next time.
  }
}

/** Back to how the app is opened. */
export function resetCardEyes() {
  eye.dollars.value = null
  eye.pesos.value = null
}

/** Whether a card is hidden from whoever looks at this phone. */
export function useHiddenCard(card: MoneyCard) {
  preference[card].value = remembered(card)
  const hidden = computed(() => eye[card].value ?? preference[card].value)
  function toggle() {
    eye[card].value = !hidden.value
  }
  return { hidden, toggle }
}
