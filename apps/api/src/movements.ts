import {
  calculateIouDeltas,
  countByMonth,
  debtTimeline,
  matchesMovement,
  movementsQuerySchema,
  pageMovements,
  type IouDeltas,
  type LedgerAccount,
  type LedgerTransaction,
  type MovementPage,
  type MovementTags,
} from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import { visibleTransactions } from './privacy'
import { loadLedgerAccounts, readTransactions } from './transactions'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

type TagRow = {
  id: string
  categoryId: string | null
  categoryName: string | null
  categoryGroup: string | null
  categoryGroupName: string | null
  conceptId: string | null
  conceptName: string | null
}

type Listed = Awaited<ReturnType<typeof readTransactions>>[number]

function deltasOf(
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, LedgerAccount>,
): IouDeltas | undefined {
  try {
    return calculateIouDeltas(transaction, accounts)
  } catch {
    return undefined
  }
}

/** What each entry was for, and everything there is to filter by. */
async function readFilterOptions(db: D1Database, entries: readonly Listed[]) {
  const { results } = await db
    .prepare(
      `SELECT a.id, c.id AS categoryId, c.name AS categoryName, c.group_id AS categoryGroup,
              g.name AS categoryGroupName,
              i.id AS conceptId, i.name AS conceptName
       FROM account a
       LEFT JOIN category c ON c.id = a.category_id
       LEFT JOIN category_group g ON g.id = c.group_id
       LEFT JOIN income_concept i ON i.id = a.income_concept_id`,
    )
    .all<TagRow>()
  const rows = new Map(results.map((row) => [row.id, row]))

  const categories = new Map<string, MovementPage['categories'][number]>()
  const concepts = new Map<string, MovementPage['concepts'][number]>()
  const months = new Set<string>()
  const tags = new Map<string, MovementTags>()
  for (const entry of entries) {
    if (entry.kind === 'reversal') continue
    months.add(entry.date.slice(0, 7))
    const used = { categoryIds: [] as string[], conceptIds: [] as string[] }
    for (const { accountId } of entry.postings) {
      const row = rows.get(accountId)
      if (row?.categoryId) {
        used.categoryIds.push(row.categoryId)
        categories.set(row.categoryId, {
          id: row.categoryId,
          name: row.categoryName ?? '',
          group: row.categoryGroup ?? '',
          groupName: row.categoryGroupName ?? '',
        })
      }
      if (row?.conceptId) {
        used.conceptIds.push(row.conceptId)
        concepts.set(row.conceptId, { id: row.conceptId, name: row.conceptName ?? '' })
      }
    }
    tags.set(entry.id, used)
  }

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'es')
  return {
    tags,
    months: [...months],
    categories: [...categories.values()].sort(byName),
    concepts: [...concepts.values()].sort(byName),
  }
}

export const movementRoutes = new Hono<RouteEnv>()

const invalid = (message: string) => ({ error: { code: 'validation_error', message } })

movementRoutes.get('/api/movements', async (c) => {
  const parsed = movementsQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return c.json(invalid('Invalid filter'), 400)
  const { cursor, ...filter } = parsed.data

  // The whole ledger: the debt on a date comes from every entry before it, whatever is listed.
  const [stored, accounts] = await Promise.all([
    readTransactions(c.env.DB, 't.finalized = 1', []),
    loadLedgerAccounts(c.env.DB, true),
  ])
  const entries = await visibleTransactions(c.env.DB, c.get('member').person, stored)
  const { tags, ...options } = await readFilterOptions(c.env.DB, entries)

  const none: MovementTags = { categoryIds: [], conceptIds: [] }
  const matches = (entry: Listed) => matchesMovement(entry, filter, tags.get(entry.id) ?? none)
  const page = pageMovements(entries, matches, cursor)
  if (!page) return c.json(invalid('Unknown cursor'), 400)

  const deltaOf = (entry: LedgerTransaction) => deltasOf(entry, accounts)
  const { before, total } = debtTimeline(entries, deltaOf)

  return c.json({
    movements: page.items.map((entry) => {
      const debtBefore = before.get(entry.id)
      const delta = debtBefore && deltaOf(entry)
      return {
        ...entry,
        debtBefore,
        debtWithout: {
          ARS: total.ARS - (delta?.ARS ?? 0),
          USD: total.USD - (delta?.USD ?? 0),
          EUR: total.EUR - (delta?.EUR ?? 0),
        },
      }
    }),
    nextCursor: page.nextCursor,
    counts: countByMonth(entries.filter(matches)),
    ...options,
  })
})
