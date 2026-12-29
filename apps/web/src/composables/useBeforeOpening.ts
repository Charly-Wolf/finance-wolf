import type { BeforeOpening, LiveOpening } from '@finance-wolf/shared'
import { computed, ref, watch } from 'vue'
import type { OpeningAnswer } from '../lib/quickAdd'

/** The question about a date on or before the live opening (design D24). */
export function useBeforeOpening(
  date: () => string,
  opening: () => LiveOpening | null | undefined,
  /** The answer an edited entry already has. */
  given?: BeforeOpening,
) {
  const answer = ref<BeforeOpening | undefined>(given)
  /** The opening's date while the question applies. */
  const openingDate = computed(() => {
    const live = opening()
    return live && date() && date() <= live.date ? live.date : undefined
  })

  function reset() {
    answer.value = undefined
  }

  // An answer is about one date and one opening. An entry that came with one keeps the current
  // answer while its date is corrected.
  if (!given) watch(date, reset)
  watch(() => opening()?.id, reset)

  /** What to send with the entry, or undefined while the question is unanswered. */
  const mark = computed<OpeningAnswer | undefined>(() => {
    const live = opening()
    if (!openingDate.value || !live) return {}
    if (!answer.value) return undefined
    return answer.value === 'forgotten'
      ? { beforeOpening: answer.value, openingId: live.id }
      : { beforeOpening: answer.value }
  })

  return { answer, openingDate, mark, reset }
}
