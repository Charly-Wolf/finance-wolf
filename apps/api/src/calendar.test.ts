import { describe, expect, it } from 'vitest'
import { app } from './app'

const env = { CALENDAR_TOKEN: 'secret-token-1234567890' }

describe('GET /api/calendar/:token', () => {
  it('serves the ICS feed for the right token', async () => {
    const response = await app.request('/api/calendar/secret-token-1234567890.ics', {}, env)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/calendar')
    expect(response.headers.get('cache-control')).toBe('no-store')
    const body = await response.text()
    expect(body).toContain('BEGIN:VCALENDAR')
    expect(body).toContain('BEGIN:VALARM')
  })

  it('returns 404 for a wrong token', async () => {
    const response = await app.request('/api/calendar/wrong.ics', {}, env)

    expect(response.status).toBe(404)
  })

  it('returns 404 when no token is configured, never matching an empty one', async () => {
    const response = await app.request('/api/calendar/.ics', {}, {})

    expect(response.status).toBe(404)
  })
})
