import {
  BANK_CHECK_DAYS_CHOICES,
  DEFAULT_SETTINGS,
  settingsSchema,
  type Settings,
} from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

/** In `app_meta`, as the number of days or `never`. */
const BANK_CHECK_DAYS_KEY = 'bank_check_days'

export const settingsRoutes = new Hono<RouteEnv>()

async function loadSettings(db: D1Database): Promise<Settings> {
  const row = await db
    .prepare('SELECT value FROM app_meta WHERE key = ?')
    .bind(BANK_CHECK_DAYS_KEY)
    .first<{ value: string }>()
  const stored = BANK_CHECK_DAYS_CHOICES.find((days) => String(days ?? 'never') === row?.value)
  return stored === undefined ? DEFAULT_SETTINGS : { bankCheckDays: stored }
}

settingsRoutes.get('/api/settings', async (c) => c.json(await loadSettings(c.env.DB)))

settingsRoutes.put('/api/settings', async (c) => {
  const parsed = settingsSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) {
    return c.json({ error: { code: 'validation_error', message: 'Invalid settings' } }, 400)
  }
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').bind(
      BANK_CHECK_DAYS_KEY,
      String(parsed.data.bankCheckDays ?? 'never'),
    ),
    c.env.DB.prepare(
      `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
       VALUES (?, ?, ?, 'settings.updated', 'settings', ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      new Date().toISOString(),
      c.get('member').email,
      BANK_CHECK_DAYS_KEY,
      JSON.stringify(parsed.data),
    ),
  ])
  return c.json(parsed.data)
})
