import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app } from './app'

describe('GET /api/health', () => {
  it('reports ok with a working database', async () => {
    const response = await app.request(
      '/api/health',
      {},
      {
        ...env,
        ENVIRONMENT: 'development',
        DEV_AUTH_EMAIL: 'carlos@example.test',
        MEMBERS: JSON.stringify({ 'carlos@example.test': 'C' }),
      },
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', db: 'ok' })
  })

  it('has the migrated app_meta table', async () => {
    const row = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_meta'",
    ).first()

    expect(row).toEqual({ name: 'app_meta' })
  })

  it('returns 503 when the database fails', async () => {
    const brokenDb = {
      prepare: () => {
        throw new Error('boom')
      },
    } as unknown as D1Database

    const response = await app.request(
      '/api/health',
      {},
      {
        ...env,
        DB: brokenDb,
        ENVIRONMENT: 'development',
        DEV_AUTH_EMAIL: 'carlos@example.test',
        MEMBERS: JSON.stringify({ 'carlos@example.test': 'C' }),
      },
    )

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ status: 'ok', db: 'error' })
  })

  it('returns 404 for unknown routes', async () => {
    const response = await app.request(
      '/api/nope',
      {},
      {
        ...env,
        ENVIRONMENT: 'development',
        DEV_AUTH_EMAIL: 'carlos@example.test',
        MEMBERS: JSON.stringify({ 'carlos@example.test': 'C' }),
      },
    )

    expect(response.status).toBe(404)
  })
})
