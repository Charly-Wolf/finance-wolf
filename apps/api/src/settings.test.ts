import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app } from './app'

const carlosEmail = 'carlos@example.test'
const danielaEmail = 'daniela@example.test'
const members = JSON.stringify({ [carlosEmail]: 'C', [danielaEmail]: 'D' })
const as = (email: string) => ({
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: email,
  MEMBERS: members,
})

async function read(email = carlosEmail): Promise<unknown> {
  const response = await app.request('/api/settings', {}, as(email))
  expect(response.status).toBe(200)
  return response.json()
}

function save(body: unknown, email = carlosEmail, headers: Record<string, string> = {}) {
  return app.request(
    '/api/settings',
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    },
    as(email),
  )
}

async function audited(): Promise<{ actor: string; data: string }[]> {
  const { results } = await env.DB.prepare(
    `SELECT actor_email AS actor, data FROM audit_log WHERE action = 'settings.updated'
     ORDER BY rowid`,
  ).all<{ actor: string; data: string }>()
  return results
}

describe('settings', () => {
  it('starts with 14 days', async () => {
    expect(await read()).toEqual({ bankCheckDays: 14 })
  })

  it('is one setting for both, and records who changed it', async () => {
    const response = await save({ bankCheckDays: 30 }, danielaEmail)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ bankCheckDays: 30 })
    expect(await read(carlosEmail)).toEqual({ bankCheckDays: 30 })
    expect(await audited()).toContainEqual({
      actor: danielaEmail,
      data: JSON.stringify({ bankCheckDays: 30 }),
    })
  })

  it('can be set to never', async () => {
    expect((await save({ bankCheckDays: null })).status).toBe(200)
    expect(await read()).toEqual({ bankCheckDays: null })
  })

  it('refuses other values and writes from another site', async () => {
    await save({ bankCheckDays: 7 })

    expect((await save({ bankCheckDays: 15 })).status).toBe(400)
    expect((await save(undefined)).status).toBe(400)
    const foreign = await save({ bankCheckDays: 60 }, carlosEmail, {
      'sec-fetch-site': 'cross-site',
    })
    expect(foreign.status).toBe(403)
    expect(await read()).toEqual({ bankCheckDays: 7 })
  })

  it('falls back to 14 days when the stored value is not one of the choices', async () => {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('bank_check_days', '')",
    ).run()

    expect(await read()).toEqual({ bankCheckDays: 14 })
  })
})
