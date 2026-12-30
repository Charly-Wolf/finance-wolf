import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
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

const defaults = { bankCheckDays: 14, hideDollars: true, hidePesos: false }

describe('settings', () => {
  // The tests of a file share the database.
  beforeEach(async () => {
    await env.DB.prepare(
      "DELETE FROM app_meta WHERE key LIKE 'settings:%' OR key = 'bank_check_days'",
    ).run()
  })

  it('starts with 14 days, the dollars hidden and the pesos in sight', async () => {
    expect(await read()).toEqual(defaults)
  })

  it('keeps each one’s own, and records who changed what', async () => {
    const response = await save({ hidePesos: true }, danielaEmail)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ...defaults, hidePesos: true })
    expect(await read(carlosEmail)).toEqual(defaults)
    expect(await audited()).toContainEqual({
      actor: danielaEmail,
      data: JSON.stringify({ hidePesos: true }),
    })
  })

  it('changes only what is sent', async () => {
    await save({ bankCheckDays: null })
    await save({ hideDollars: false })

    expect(await read()).toEqual({ ...defaults, bankCheckDays: null, hideDollars: false })
  })

  it('keeps both of two saves made at once', async () => {
    await Promise.all([save({ hidePesos: true }), save({ bankCheckDays: 60 })])

    expect(await read()).toEqual({ ...defaults, hidePesos: true, bankCheckDays: 60 })
  })

  it('refuses other values and writes from another site', async () => {
    await save({ bankCheckDays: 7 })

    expect((await save({ bankCheckDays: 15 })).status).toBe(400)
    expect((await save(undefined)).status).toBe(400)
    const foreign = await save({ bankCheckDays: 60 }, carlosEmail, {
      'sec-fetch-site': 'cross-site',
    })
    expect(foreign.status).toBe(403)
    expect(await read()).toEqual({ ...defaults, bankCheckDays: 7 })
  })

  it('starts both from the days that were shared before', async () => {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('bank_check_days', '30')",
    ).run()

    expect(await read(carlosEmail)).toEqual({ ...defaults, bankCheckDays: 30 })
    expect(await read(danielaEmail)).toEqual({ ...defaults, bankCheckDays: 30 })
  })

  it('falls back to the defaults when what is stored cannot be read', async () => {
    await env.DB.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('bank_check_days', ''), ('settings:C:hidePesos', 'x')",
    ).run()

    expect(await read()).toEqual(defaults)
  })
})
