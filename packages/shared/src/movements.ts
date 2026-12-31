import { z } from 'zod'
import { splitPoolAmount, type Allocation } from './ledger'
import { dateOnlySchema, transactionListSchema } from './transaction-schemas'

export const MOVEMENTS_PAGE_SIZE = 30

const id = z.string().uuid()

export const movementsQuerySchema = z
  .object({
    /** A year, a month or a day. */
    period: z.union([z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/), dateOnlySchema]).optional(),
    type: z.enum(['expense', 'income', 'transfer', 'fx', 'settlement', 'opening']).optional(),
    /** Whose it is, by its split. */
    person: z.enum(['carlos', 'daniela', 'shared']).optional(),
    category: id.optional(),
    concept: id.optional(),
    q: z.string().max(500).optional(),
    voided: z.literal('1').optional(),
    /** The last entry of the previous page. */
    cursor: id.optional(),
  })
  .strict()
  .superRefine((query, context) => {
    if (query.category && query.type !== 'expense') {
      context.addIssue({ code: 'custom', path: ['category'], message: 'Only expenses have one' })
    }
    if (query.concept && query.type !== 'income') {
      context.addIssue({ code: 'custom', path: ['concept'], message: 'Only income has one' })
    }
  })

export type MovementsQuery = z.infer<typeof movementsQuerySchema>
export type MovementFilter = Omit<MovementsQuery, 'cursor'>

const iouSchema = z.object({ ARS: z.number(), USD: z.number(), EUR: z.number() })
const named = z.object({ id, name: z.string() })

const monthCountsSchema = z.object({
  expense: z.number(),
  income: z.number(),
  fx: z.number(),
  other: z.number(),
})

export type MonthCounts = z.infer<typeof monthCountsSchema>

export const movementPageSchema = z.object({
  movements: z.array(
    transactionListSchema.element.extend({
      /** The debt there was on its date, before it; left out when it does not count. */
      debtBefore: iouSchema.optional(),
      /** The debt now without it, which a correction starts from. */
      debtWithout: iouSchema,
    }),
  ),
  nextCursor: id.nullable(),
  /** What there is to filter by, whatever the filter. */
  months: z.array(z.string()),
  /** What each month holds that matches the filter, loaded or not; voided entries do not count. */
  counts: z.record(z.string(), monthCountsSchema),
  categories: z.array(named.extend({ group: z.string(), groupName: z.string().optional() })),
  concepts: z.array(named),
})

export type MovementPage = z.infer<typeof movementPageSchema>
export type ListedMovement = MovementPage['movements'][number]

type FilteredEntry = {
  readonly date: string
  readonly kind: string
  readonly description: string
  readonly reversedById: string | null
  readonly allocations: readonly Allocation[]
}

export type Split = NonNullable<MovementsQuery['person']>

/** Whose an entry is; undefined when it has no split to name. */
export function splitOf({
  kind,
  allocations,
}: Pick<FilteredEntry, 'kind' | 'allocations'>): Split | undefined {
  // The opening's shares only encode the declared debt.
  if (kind === 'opening') return undefined
  // A purchase has one split per currency; the pesos are what can change the debt.
  const shares =
    kind === 'fx' ? allocations.filter(({ currency }) => currency === 'ARS') : allocations
  const carlos = shares.find(({ person }) => person === 'C')
  const daniela = shares.find(({ person }) => person === 'D')
  if (shares.length !== 2 || !carlos || !daniela) return undefined
  if (daniela.shareMinor === 0) return 'carlos'
  if (carlos.shareMinor === 0) return 'daniela'
  const total = carlos.shareMinor + daniela.shareMinor
  return splitPoolAmount(total).carlosMinor === carlos.shareMinor ? 'shared' : undefined
}

export type MovementTags = {
  readonly categoryIds: readonly string[]
  readonly conceptIds: readonly string[]
}

/** Without case or accents. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** A reversal is never listed: it shows through the entry it voids. */
export function matchesMovement(
  entry: FilteredEntry & { readonly id?: string },
  { period, type, person, category, concept, q, voided }: MovementFilter,
  { categoryIds, conceptIds }: MovementTags,
): boolean {
  const { kind } = entry
  if (kind === 'reversal') return false
  if (entry.reversedById !== null && !voided) return false
  if (period && !entry.date.startsWith(period)) return false
  if (type && kind !== type) return false
  if (person && splitOf(entry) !== person) return false
  if (category && !categoryIds.includes(category)) return false
  if (concept && !conceptIds.includes(concept)) return false
  return !q || plain(entry.description).includes(plain(q.trim()))
}

/** How many entries of each kind a month has. Voided ones and reversals do not count. */
export function countByMonth(
  entries: readonly Pick<FilteredEntry, 'date' | 'kind' | 'reversedById'>[],
): Record<string, MonthCounts> {
  const months: Record<string, MonthCounts> = {}
  for (const { date, kind, reversedById } of entries) {
    if (kind === 'reversal' || reversedById !== null) continue
    const counts = (months[date.slice(0, 7)] ??= { expense: 0, income: 0, fx: 0, other: 0 })
    counts[kind === 'expense' || kind === 'income' || kind === 'fx' ? kind : 'other'] += 1
  }
  return months
}

/**
 * The next `limit` matches after `cursor`, or null when it is not an entry of the list.
 * `entries` is the whole list, so the cursor holds even once it stops matching.
 */
export function pageMovements<T extends { readonly id: string }>(
  entries: readonly T[],
  matches: (entry: T) => boolean,
  cursor: string | undefined,
  limit: number = MOVEMENTS_PAGE_SIZE,
): { items: T[]; nextCursor: string | null } | null {
  let start = 0
  if (cursor !== undefined) {
    start = entries.findIndex((entry) => entry.id === cursor) + 1
    if (start === 0) return null
  }
  const found = entries.slice(start).filter(matches)
  const items = found.slice(0, limit)
  return { items, nextCursor: found.length > limit ? (items.at(-1)?.id ?? null) : null }
}
