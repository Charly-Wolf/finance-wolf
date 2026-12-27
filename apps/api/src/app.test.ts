import { exports } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const response = await exports.default.fetch('http://localhost/api/health')

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok' })
  })

  it('returns 404 for unknown routes', async () => {
    const response = await exports.default.fetch('http://localhost/api/nope')

    expect(response.status).toBe(404)
  })
})
