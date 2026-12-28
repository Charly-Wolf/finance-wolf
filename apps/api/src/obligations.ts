import {
  generateObligationOccurrences,
  periodSchema,
  responsibleForPeriod,
  scheduleSchema,
  shiftObligationPeriod,
  type ObligationResponsible,
} from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'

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

export class ObligationGenerationUnavailable extends Error {}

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

export async function generateObligationInstances(db: D1Database, until: string): Promise<number> {
  const [templatesResult, rotationsResult] = await Promise.all([
    db
      .prepare(
        `SELECT id, schedule, active_from, active_to
         FROM obligation_template
         WHERE active_from IS NULL OR active_from <= ?
         ORDER BY id`,
      )
      .bind(`${until}-31`)
      .all<TemplateRow>(),
    db.prepare('SELECT period, responsible FROM rotation ORDER BY period').all<RotationRow>(),
  ])

  const firstRotation = rotationsResult.results[0]
  if (!firstRotation) {
    throw new ObligationGenerationUnavailable('The rotation anchor is not configured')
  }

  const explicitRotations = Object.fromEntries(
    rotationsResult.results.map(({ period, responsible }) => [period, responsible]),
  ) as Record<string, ObligationResponsible>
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
              firstRotation.period,
              firstRotation.responsible,
              explicitRotations,
            ),
          ),
      )
    }
  }

  if (statements.length === 0) return 0
  const results = await db.batch(statements)
  return results.reduce((total, result) => total + (result.meta.changes ?? 0), 0)
}

export const obligationRoutes = new Hono<RouteEnv>()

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
