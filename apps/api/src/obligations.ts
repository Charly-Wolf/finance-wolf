import {
  calculateObligationAllocation,
  generateObligationOccurrences,
  obligationListItemSchema,
  payObligationRequestSchema,
  periodSchema,
  responsibleForPeriod,
  scheduleSchema,
  shiftObligationPeriod,
  skipObligationRequestSchema,
  splitSchema,
  type Currency,
  type LedgerTransaction,
  type ObligationListItem,
  type ObligationResponsible,
  usesCommonForeignMoney,
  validateTransaction,
} from '@finance-wolf/shared'
import { Hono, type Context } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import {
  hashPayload,
  loadLedgerAccounts,
  openingRuleResponse,
  readTransaction,
  transactionWriteStatements,
  commonForeignMessage,
} from './transactions'

type RouteEnv = {
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}

type TemplateRow = {
  id: string
  schedule: string
  active_from: string | null
  active_to: string | null
}

type RotationRow = {
  period: string
  responsible: ObligationResponsible
}

type ObligationRow = {
  id: string
  template_id: string
  period: string
  due_date: string
  expected_minor: number | null
  responsible: ObligationResponsible
  note: string | null
  property_code: string
  property_name: string
  biller_code: string
  biller_name: string
  portal_url: string | null
  label: string
  reference: string | null
  allocation_rule: 'rotation' | 'shared' | 'split' | 'carlos' | 'daniela'
  split: string | null
  expense_account_id: string
  currency: Currency
  resolution_kind: 'paid' | 'skipped' | null
  txn_id: string | null
}

export class ObligationGenerationUnavailable extends Error {}

function jsonError(
  c: Context<RouteEnv>,
  status: 400 | 404 | 409 | 503,
  code: string,
  message: string,
) {
  return c.json({ error: { code, message } }, status)
}

export function buenosAiresDate(instant = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value
  if (!year || !month || !day) throw new Error('Could not determine the Buenos Aires date')
  return `${year}-${month}-${day}`
}

function dateOrdinal(date: string): number {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  const day = Number(date.slice(8, 10))
  const previousYear = year - 1
  const daysBeforeYear =
    365 * previousYear +
    Math.floor(previousYear / 4) -
    Math.floor(previousYear / 100) +
    Math.floor(previousYear / 400)
  const cumulativeDays = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return daysBeforeYear + (cumulativeDays[month - 1] ?? 0) + (month > 2 && leap ? 1 : 0) + day
}

function statusFor(dueDate: string, resolution: 'paid' | 'skipped' | null): string {
  if (resolution) return resolution
  const today = buenosAiresDate()
  if (dueDate < today) return 'overdue'
  return dateOrdinal(dueDate) - dateOrdinal(today) <= 7 ? 'due-soon' : 'open'
}

export function obligationGenerationPeriod(scheduledTime: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(scheduledTime))
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  if (!year || !month) throw new Error('Could not determine the Buenos Aires period')
  return shiftObligationPeriod(`${year}-${month}`, 1)
}

/** The explicit rows and the earliest one, which the other months alternate from. */
async function loadRotation(db: D1Database) {
  const { results } = await db
    .prepare('SELECT period, responsible FROM rotation ORDER BY period')
    .all<RotationRow>()
  const anchor = results[0]
  if (!anchor) return undefined
  const explicit = Object.fromEntries(
    results.map(({ period, responsible }) => [period, responsible]),
  ) as Record<string, ObligationResponsible>
  return { anchor, explicit }
}

export async function generateObligationInstances(db: D1Database, until: string): Promise<number> {
  const [templatesResult, rotation] = await Promise.all([
    db
      .prepare(
        `SELECT id, schedule, active_from, active_to
         FROM obligation_template
         WHERE active_from IS NULL OR active_from <= ?
         ORDER BY id`,
      )
      .bind(`${until}-31`)
      .all<TemplateRow>(),
    loadRotation(db),
  ])

  if (!rotation) {
    throw new ObligationGenerationUnavailable('The rotation anchor is not configured')
  }
  const statements: D1PreparedStatement[] = []

  for (const template of templatesResult.results) {
    let rawSchedule: unknown
    try {
      rawSchedule = JSON.parse(template.schedule)
    } catch {
      throw new ObligationGenerationUnavailable(`Template ${template.id} has invalid schedule JSON`)
    }
    const schedule = scheduleSchema.safeParse(rawSchedule)
    if (!schedule.success) {
      throw new ObligationGenerationUnavailable(`Template ${template.id} has an invalid schedule`)
    }

    const occurrences = generateObligationOccurrences(
      schedule.data,
      template.active_from,
      template.active_to,
      until,
    )
    for (const occurrence of occurrences) {
      statements.push(
        db
          .prepare(
            `INSERT INTO obligation_instance
              (id, template_id, period, due_date, expected_minor, responsible, flags, note,
               import_event_id)
             VALUES (?, ?, ?, ?, NULL, ?, '{}', NULL, NULL)
             ON CONFLICT(template_id, period) DO NOTHING`,
          )
          .bind(
            crypto.randomUUID(),
            template.id,
            occurrence.period,
            occurrence.dueDate,
            responsibleForPeriod(
              occurrence.period,
              rotation.anchor.period,
              rotation.anchor.responsible,
              rotation.explicit,
            ),
          ),
      )
    }
  }

  if (statements.length === 0) return 0
  const results = await db.batch(statements)
  return results.reduce((total, result) => total + (result.meta.changes ?? 0), 0)
}

const obligationSelect = `SELECT oi.id, oi.template_id, oi.period, oi.due_date, oi.expected_minor,
            oi.responsible, oi.note,
            p.code AS property_code, p.name AS property_name,
            b.code AS biller_code, b.name AS biller_name, b.portal_url,
            ot.label, ot.reference, ot.allocation_rule, ot.split,
            ot.expense_account_id, ot.currency,
            r.kind AS resolution_kind, r.txn_id
     FROM obligation_instance oi
     JOIN obligation_template ot ON ot.id = oi.template_id
     JOIN property p ON p.id = ot.property_id
     JOIN biller b ON b.id = ot.biller_id
     LEFT JOIN obligation_resolution r ON r.instance_id = oi.id`

function parseObligations(rows: ObligationRow[]): ObligationListItem[] {
  return obligationListItemSchema.array().parse(
    rows.map((row) => {
      let suggestedAllocation: { C: number; D: number } | null = null
      if (row.expected_minor !== null) {
        const parsedSplit = row.split === null ? null : splitSchema.safeParse(JSON.parse(row.split))
        if (row.allocation_rule === 'split' && (!parsedSplit || !parsedSplit.success)) {
          throw new Error(`Template ${row.template_id} has an invalid split`)
        }
        suggestedAllocation = calculateObligationAllocation(
          row.expected_minor,
          row.allocation_rule,
          row.responsible,
          parsedSplit?.success ? parsedSplit.data : null,
        )
      }

      return {
        id: row.id,
        period: row.period,
        dueDate: row.due_date,
        expectedMinor: row.expected_minor,
        currency: row.currency,
        responsible: row.responsible,
        allocationRule: row.allocation_rule,
        note: row.note,
        property: { code: row.property_code, name: row.property_name },
        biller: {
          code: row.biller_code,
          name: row.biller_name,
          portalUrl: row.portal_url,
        },
        label: row.label,
        reference: row.reference,
        suggestedAllocation,
        status: statusFor(row.due_date, row.resolution_kind),
        resolution:
          row.resolution_kind === null
            ? null
            : { kind: row.resolution_kind, transactionId: row.txn_id },
      }
    }),
  )
}

export async function loadObligations(
  db: D1Database,
  period: string,
): Promise<ObligationListItem[]> {
  const result = await db
    .prepare(
      `${obligationSelect}
       WHERE oi.period = ?
       ORDER BY oi.due_date, p.code, ot.label`,
    )
    .bind(period)
    .all<ObligationRow>()
  return parseObligations(result.results)
}

export async function loadNextOpenObligations(
  db: D1Database,
  limit = 3,
): Promise<ObligationListItem[]> {
  const result = await db
    .prepare(
      `${obligationSelect}
       WHERE r.kind IS NULL
       ORDER BY oi.due_date, p.code, ot.label
       LIMIT ?`,
    )
    .bind(limit)
    .all<ObligationRow>()
  return parseObligations(result.results)
}

export const obligationRoutes = new Hono<RouteEnv>()

obligationRoutes.get('/api/obligations', async (c) => {
  const period = periodSchema.safeParse(c.req.query('period'))
  if (!period.success) return jsonError(c, 400, 'validation_error', 'Invalid period')
  return c.json(await loadObligations(c.env.DB, period.data))
})

obligationRoutes.get('/api/rotation', async (c) => {
  const period = periodSchema.safeParse(c.req.query('period'))
  if (!period.success) return jsonError(c, 400, 'validation_error', 'Invalid period')
  const rotation = await loadRotation(c.env.DB)
  return c.json({
    period: period.data,
    responsible: rotation
      ? responsibleForPeriod(
          period.data,
          rotation.anchor.period,
          rotation.anchor.responsible,
          rotation.explicit,
        )
      : null,
  })
})

obligationRoutes.post('/api/obligations/generate', async (c) => {
  const until = c.req.query('until')
  const parsed = periodSchema.safeParse(until)
  if (!parsed.success) {
    return c.json(
      {
        error: {
          code: 'validation_error',
          message: 'until must be a valid YYYY-MM period',
        },
      },
      400,
    )
  }

  try {
    const generated = await generateObligationInstances(c.env.DB, parsed.data)
    return c.json({ until: parsed.data, generated })
  } catch (error) {
    if (error instanceof ObligationGenerationUnavailable) {
      console.error('Obligation generation is unavailable', error)
      return c.json(
        {
          error: {
            code: 'generation_unavailable',
            message: 'Obligation generation is not configured correctly',
          },
        },
        503,
      )
    }
    throw error
  }
})

obligationRoutes.post('/api/obligations/:id/pay', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError(c, 400, 'validation_error', 'Invalid JSON')
    throw error
  }
  const parsed = payObligationRequestSchema.safeParse(body)
  if (!parsed.success) {
    return jsonError(c, 400, 'validation_error', 'Invalid payment request')
  }

  const instanceId = c.req.param('id')
  const instance = await c.env.DB.prepare(
    `SELECT oi.period, ot.label, ot.expense_account_id, ot.currency
     FROM obligation_instance oi
     JOIN obligation_template ot ON ot.id = oi.template_id
     WHERE oi.id = ?`,
  )
    .bind(instanceId)
    .first<{ period: string; label: string; expense_account_id: string; currency: Currency }>()
  if (!instance) return jsonError(c, 404, 'not_found', 'Obligation instance not found')

  const request = parsed.data
  const requestHash = await hashPayload({ instanceId, request })
  const existing = await readTransaction(c.env.DB, request.id)
  if (existing) {
    const state = await c.env.DB.prepare(
      `SELECT t.request_hash, t.instance_id,
              r.instance_id AS resolution_instance_id
       FROM txn t
       LEFT JOIN obligation_resolution r ON r.txn_id = t.id AND r.kind = 'paid'
       WHERE t.id = ?`,
    )
      .bind(request.id)
      .first<{
        request_hash: string
        instance_id: string
        resolution_instance_id: string | null
      }>()
    if (
      state?.request_hash !== requestHash ||
      state.instance_id !== instanceId ||
      state.resolution_instance_id !== instanceId
    ) {
      return jsonError(c, 409, 'conflict', 'Payment ID is already used')
    }
    return c.json(existing, 200)
  }

  const totalMinor = request.amounts.reduce((total, amount) => total + amount.amountMinor, 0)
  const transaction: LedgerTransaction = {
    postings: [
      ...request.amounts.map((amount) => ({
        accountId: instance.expense_account_id,
        amountMinor: amount.amountMinor,
        currency: instance.currency,
      })),
      {
        accountId: request.fundingAccountId,
        amountMinor: -totalMinor,
        currency: instance.currency,
      },
    ],
    allocations: request.allocations.map((allocation) => ({
      currency: instance.currency,
      person: allocation.person,
      shareMinor: allocation.shareMinor,
    })),
  }
  const accounts = await loadLedgerAccounts(c.env.DB)
  try {
    validateTransaction(transaction, accounts)
  } catch (error) {
    if (error instanceof Error) return jsonError(c, 400, 'validation_error', error.message)
    throw error
  }
  if (usesCommonForeignMoney(transaction, accounts)) {
    return jsonError(c, 400, 'validation_error', commonForeignMessage)
  }

  const createdBy = c.get('member').email
  const createdAt = new Date().toISOString()
  const statements = transactionWriteStatements(c.env.DB, {
    id: request.id,
    date: request.date,
    kind: 'expense',
    description: request.description ?? `${instance.label} ${instance.period}`,
    instanceId,
    requestHash,
    createdBy,
    createdAt,
    transaction,
    auditAction: 'obligation.paid',
    auditData: { instanceId, date: request.date, totalMinor: String(totalMinor) },
  })
  const transactionAudit = statements.pop()
  if (!transactionAudit) throw new Error('Payment write is missing its audit statement')

  try {
    await c.env.DB.batch([
      ...statements,
      c.env.DB.prepare(
        `INSERT INTO obligation_resolution
          (instance_id, kind, txn_id, resolved_by, resolved_at)
         VALUES (?, 'paid', ?, ?, ?)`,
      ).bind(instanceId, request.id, createdBy, createdAt),
      transactionAudit,
    ])
  } catch (error) {
    const raced = await readTransaction(c.env.DB, request.id)
    const racedState = raced
      ? await c.env.DB.prepare('SELECT request_hash, instance_id FROM txn WHERE id = ?')
          .bind(request.id)
          .first<{ request_hash: string; instance_id: string }>()
      : null
    if (
      raced &&
      racedState?.request_hash === requestHash &&
      racedState.instance_id === instanceId
    ) {
      return c.json(raced, 200)
    }
    const resolution = await c.env.DB.prepare(
      'SELECT kind FROM obligation_resolution WHERE instance_id = ?',
    )
      .bind(instanceId)
      .first()
    if (resolution) return jsonError(c, 409, 'conflict', 'Obligation is already resolved')
    const refused = openingRuleResponse(c, error)
    if (refused) return refused
    throw error
  }

  const result = await readTransaction(c.env.DB, request.id)
  if (!result) throw new Error(`Payment ${request.id} could not be read`)
  return c.json(result, 201)
})

obligationRoutes.post('/api/obligations/:id/skip', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch (error) {
    if (error instanceof SyntaxError) return jsonError(c, 400, 'validation_error', 'Invalid JSON')
    throw error
  }
  const parsed = skipObligationRequestSchema.safeParse(body)
  if (!parsed.success) return jsonError(c, 400, 'validation_error', 'Invalid skip request')

  const instanceId = c.req.param('id')
  const exists = await c.env.DB.prepare('SELECT id FROM obligation_instance WHERE id = ?')
    .bind(instanceId)
    .first()
  if (!exists) return jsonError(c, 404, 'not_found', 'Obligation instance not found')

  const auditId = parsed.data.id
  const replay = await c.env.DB.prepare(
    "SELECT entity_id, data FROM audit_log WHERE id = ? AND action = 'obligation.skipped'",
  )
    .bind(auditId)
    .first<{ entity_id: string; data: string }>()
  if (replay) {
    if (replay.entity_id !== instanceId)
      return jsonError(c, 409, 'conflict', 'Skip ID is already used')
    return c.json({ id: auditId, instanceId, status: 'skipped' }, 200)
  }

  const createdBy = c.get('member').email
  const createdAt = new Date().toISOString()
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO obligation_resolution
          (instance_id, kind, txn_id, resolved_by, resolved_at)
         VALUES (?, 'skipped', NULL, ?, ?)`,
      ).bind(instanceId, createdBy, createdAt),
      c.env.DB.prepare(
        `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
         VALUES (?, ?, ?, 'obligation.skipped', 'obligation_instance', ?, ?)`,
      ).bind(
        auditId,
        createdAt,
        createdBy,
        instanceId,
        JSON.stringify({ instanceId, note: parsed.data.note ?? null }),
      ),
    ])
  } catch (error) {
    const racedReplay = await c.env.DB.prepare(
      "SELECT entity_id FROM audit_log WHERE id = ? AND action = 'obligation.skipped'",
    )
      .bind(auditId)
      .first()
    if (racedReplay?.entity_id === instanceId) {
      return c.json({ id: auditId, instanceId, status: 'skipped' }, 200)
    }
    const resolution = await c.env.DB.prepare(
      'SELECT kind FROM obligation_resolution WHERE instance_id = ?',
    )
      .bind(instanceId)
      .first()
    if (resolution) return jsonError(c, 409, 'conflict', 'Obligation is already resolved')
    throw error
  }

  return c.json({ id: auditId, instanceId, status: 'skipped' }, 201)
})

obligationRoutes.delete('/api/obligations/:id/skip', async (c) => {
  const instanceId = c.req.param('id')
  const at = new Date().toISOString()
  const [, result] = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
       SELECT ?, ?, ?, 'obligation.unskipped', 'obligation_instance', ?, '{}'
       WHERE EXISTS (
         SELECT 1 FROM obligation_resolution
         WHERE instance_id = ? AND kind = 'skipped'
       )`,
    ).bind(crypto.randomUUID(), at, c.get('member').email, instanceId, instanceId),
    c.env.DB.prepare(
      "DELETE FROM obligation_resolution WHERE instance_id = ? AND kind = 'skipped'",
    ).bind(instanceId),
  ])
  if (!result || result.meta.changes === 0) {
    return jsonError(c, 404, 'not_found', 'Skipped obligation resolution not found')
  }
  return c.body(null, 204)
})
