import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'

export const app = new Hono<{ Bindings: Env }>()

app.get('/api/health', async (c) => {
  try {
    await drizzle(c.env.DB).run(sql`SELECT 1`)
    return c.json({ status: 'ok', db: 'ok' })
  } catch {
    return c.json({ status: 'ok', db: 'error' }, 503)
  }
})
