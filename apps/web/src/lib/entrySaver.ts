import type { CreateTransactionRequest } from '@finance-wolf/shared'
import { isTransactionSaved, postTransaction, RequestError } from './api'

/**
 * How a save ended:
 * - `saved`: it is stored, even if the answer was lost.
 * - `failed`: it was not found among the stored entries.
 * - `unknown`: nobody could tell. Saving the same again is safe.
 * - `earlier`: nothing was sent, because an earlier try with other values is stored.
 */
export type SaveOutcome = 'saved' | 'failed' | 'unknown' | 'earlier'

/** The server decided not to store it; anything else says nothing about what was stored. */
function isRefusal(error: unknown): boolean {
  return error instanceof RequestError && error.status >= 400 && error.status < 500
}

/** Saves the entries of one form, so that a lost answer never ends in a second entry. */
export function createEntrySaver() {
  /** The last try without a clear answer. Its ID makes the API replay it instead of adding one. */
  let unclear: { key: string; id: string; date: string } | undefined

  /** Whether the unclear try is stored; undefined when it cannot be read. */
  async function look(): Promise<boolean | undefined> {
    if (!unclear) return false
    try {
      return await isTransactionSaved(unclear.id, unclear.date)
    } catch {
      return undefined
    }
  }

  const keyOf = (build: (id: string) => CreateTransactionRequest) => JSON.stringify(build(''))

  return {
    /** Takes how to build the entry once it has an ID. Throws when the server refuses it. */
    async save(build: (id: string) => CreateTransactionRequest): Promise<SaveOutcome> {
      const blank = build('')
      const key = keyOf(build)
      if (unclear && unclear.key !== key) {
        const stored = await look()
        if (stored === undefined) return 'unknown'
        // Kept, so saving again does not add the changed entry either.
        if (stored) return 'earlier'
        unclear = undefined
      }
      const known = unclear
      const current = known ?? { key, id: crypto.randomUUID(), date: blank.date }
      unclear = current
      try {
        await postTransaction(build(current.id))
      } catch (error) {
        if (isRefusal(error)) {
          // A refusal speaks for this try only, not for an earlier one without an answer.
          unclear = known
          throw error
        }
        const stored = await look()
        if (stored === undefined) return 'unknown'
        // Its ID stays: the server may still be storing it.
        if (!stored) return 'failed'
      }
      unclear = undefined
      return 'saved'
    },
    /** Whether saving this would try the unclear one again. */
    retries: (build: (id: string) => CreateTransactionRequest) => unclear?.key === keyOf(build),
    /** The ID of the try without a clear answer, which may be stored. */
    pendingId: () => unclear?.id,
    /** Whether a try is still without a clear answer. */
    pending: () => unclear !== undefined,
    /** Looks for the unclear try once more, and forgets it when it is stored. */
    async settle(): Promise<boolean | undefined> {
      const looked = unclear
      const stored = await look()
      if (stored && unclear === looked) unclear = undefined
      return stored
    },
    /** Forgets the unclear try, once the user has been told about it. */
    reset(): void {
      unclear = undefined
    },
  }
}

export type EntrySaver = ReturnType<typeof createEntrySaver>

const kept = new Map<string, EntrySaver>()

/** The saver of a form that is unmounted when its screen is left, so an unclear try outlives it. */
export function keptEntrySaver(form: string): EntrySaver {
  const saver = kept.get(form) ?? createEntrySaver()
  kept.set(form, saver)
  return saver
}

/** For tests, which share the module. */
export function forgetKeptSavers(): void {
  kept.clear()
}
