import { todayInBuenosAires, pulseResponseSchema, type PulseResponse } from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import { loadBalances } from './balances'
import { loadNextOpenObligations, loadObligations } from './obligations'

type RouteEnv = {
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}

export const pulseRoutes = new Hono<RouteEnv>()

pulseRoutes.get('/api/pulse', async (c) => {
  const period = todayInBuenosAires().slice(0, 7)
  const [balances, obligations, nextDue] = await Promise.all([
    loadBalances(c.env.DB),
    loadObligations(c.env.DB, period),
    loadNextOpenObligations(c.env.DB),
  ])
  const applicable = obligations.filter((item) => item.status !== 'skipped')
  const pulse: PulseResponse = pulseResponseSchema.parse({
    period,
    month: {
      total: applicable.length,
      paid: applicable.filter((item) => item.status === 'paid').length,
      dueSoon: applicable.filter((item) => item.status === 'due-soon').length,
      overdue: applicable.filter((item) => item.status === 'overdue').length,
    },
    balances: {
      provisional: balances.provisional,
      iou: balances.iou,
      pool: balances.pool,
      people: balances.people,
    },
    nextDue,
  })

  return c.json(pulse)
})
