import { env } from 'cloudflare:workers'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { app } from './app'

const email = 'carlos@example.test'
const audio = btoa('invented audio')

function transcribe(body: unknown, run: Ai['run'], bindings: object = {}) {
  return app.request(
    '/api/transcriptions',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    {
      ...env,
      ENVIRONMENT: 'development',
      DEV_AUTH_EMAIL: email,
      MEMBERS: JSON.stringify({ [email]: 'C' }),
      AI: { run } as Ai,
      ...bindings,
    },
  )
}

const answering = (text: string) => vi.fn().mockResolvedValue({ text })
const failing = (message: string) => vi.fn().mockRejectedValue(new Error(message))

afterEach(() => vi.restoreAllMocks())

describe('POST /api/transcriptions', () => {
  it('returns the words Whisper heard, asking for Spanish', async () => {
    const run = answering(' Pagué la luz. ')

    const response = await transcribe({ audio }, run)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ text: 'Pagué la luz.' })
    expect(run).toHaveBeenCalledWith('@cf/openai/whisper-large-v3-turbo', {
      audio,
      language: 'es',
      vad_filter: true,
    })
  })

  it('needs a session', async () => {
    const run = answering('x')

    const response = await transcribe({ audio }, run, { DEV_AUTH_EMAIL: undefined })

    expect(response.status).toBe(401)
    expect(run).not.toHaveBeenCalled()
  })

  it.each([
    ['no body', undefined],
    ['empty audio', { audio: '' }],
    ['audio that is not base64', { audio: 'not base64!' }],
    ['audio that is too long', { audio: 'A'.repeat(2_000_004) }],
    ['another field', { audio, language: 'en' }],
  ])('refuses %s', async (_, body) => {
    const run = answering('x')

    const response = await transcribe(body, run)

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: { code: 'validation_error' } })
    expect(run).not.toHaveBeenCalled()
  })

  it.each([
    ['3036: You have used up your daily free allocation', 429, 'transcription_quota'],
    ['4006: you have used up your daily free allocation', 429, 'transcription_quota'],
    ['3040: Capacity temporarily exceeded', 503, 'transcription_unavailable'],
  ])('answers a clear error to "%s" and logs no data', async (message, status, code) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await transcribe({ audio }, failing(`${message} ${audio}`))

    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ error: { code } })
    expect(JSON.stringify(log.mock.calls)).not.toContain(audio)
  })
})
