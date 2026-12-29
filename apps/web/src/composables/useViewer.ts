import { PERSON_NAMES, type Person } from '@finance-wolf/shared'
import { computed } from 'vue'
import { person } from './useSession'

/** The signed-in member's point of view. Data stays as stored; only its wording follows them. */
export function useViewer() {
  // Screens only show while signed in, so the fallback is never seen.
  const me = computed<Person>(() => person.value ?? 'C')
  const other = computed<Person>(() => (me.value === 'C' ? 'D' : 'C'))
  const otherName = computed(() => PERSON_NAMES[other.value])
  /** Turns "what Daniela owes Carlos" into "what the other one owes me". */
  const fromMe = (iouMinor: number) => (me.value === 'C' ? iouMinor : -iouMinor)
  return { me, other, otherName, fromMe }
}
