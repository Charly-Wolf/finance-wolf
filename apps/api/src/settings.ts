import {
  BANK_CHECK_DAYS_CHOICES,
  DEFAULT_SETTINGS,
  settingsPatchSchema,
  type Person,
  type Settings,
  type SettingsPatch,
} from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

/** The days both shared before each had their own: where both start. */
const SHARED_DAYS_KEY = 'bank_check_days'
/** In `app_meta`, one row for each member and setting, so that two saves never undo each other. */
const settingKey = (person: Person, name: string) => `settings:${person}:${name}`

export const settingsRoutes = new Hono<RouteEnv>()

/** A stored value, or nothing when it cannot be read. */
function parseStored(name: string, value: string): SettingsPatch {
  try {
    const parsed = settingsPatchSchema.safeParse({ [name]: JSON.parse(value) })
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

async function loadSettings(db: D1Database, person: Person): Promise<Settings> {
  const own = settingKey(person, '')
  const { results } = await db
    .prepare('SELECT key, value FROM app_meta WHERE key = ? OR key LIKE ?')
    .bind(SHARED_DAYS_KEY, `${own}%`)
    .all<{ key: string; value: string }>()
  const days = results.find((row) => row.key === SHARED_DAYS_KEY)?.value
  const shared = BANK_CHECK_DAYS_CHOICES.find((choice) => String(choice ?? 'never') === days)
  return Object.assign(
    { ...DEFAULT_SETTINGS },
    shared === undefined ? {} : { bankCheckDays: shared },
    ...results
      .filter((row) => row.key.startsWith(own))
      .map((row) => parseStored(row.key.slice(own.length), row.value)),
  ) as Settings
}

settingsRoutes.get('/api/settings', async (c) =>
  c.json(await loadSettings(c.env.DB, c.get('member').person)),
)

settingsRoutes.put('/api/settings', async (c) => {
  const parsed = settingsPatchSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) {
    return c.json({ error: { code: 'validation_error', message: 'Invalid settings' } }, 400)
  }
  const { person, email } = c.get('member')
  await c.env.DB.batch([
    ...Object.entries(parsed.data).map(([name, value]) =>
      c.env.DB.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').bind(
        settingKey(person, name),
        JSON.stringify(value),
      ),
    ),
    c.env.DB.prepare(
      `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
       VALUES (?, ?, ?, 'settings.updated', 'settings', ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      new Date().toISOString(),
      email,
      person,
      JSON.stringify(parsed.data),
    ),
  ])
  return c.json(await loadSettings(c.env.DB, person))
})
