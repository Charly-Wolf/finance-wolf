import { transcriptionRequestSchema, type Transcription } from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import { logError } from './log-error'

const MODEL = '@cf/openai/whisper-large-v3-turbo'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

export const transcriptionRoutes = new Hono<RouteEnv>()

/** Only returns the words: the audio is neither stored nor logged. */
transcriptionRoutes.post('/api/transcriptions', async (c) => {
  const parsed = transcriptionRequestSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) {
    return c.json({ error: { code: 'validation_error', message: 'Invalid audio' } }, 400)
  }

  try {
    const { text } = await c.env.AI.run(MODEL, {
      audio: parsed.data.audio,
      language: 'es',
      // Without it Whisper makes words up out of silence.
      vad_filter: true,
    })
    return c.json({ text: text.trim() } satisfies Transcription)
  } catch (error) {
    logError('POST /api/transcriptions', error)
    // The free neurons of the day are used up: error 3036 in the docs, and also seen as 4006.
    if (error instanceof Error && /\b3036\b|daily free allocation/.test(error.message)) {
      return c.json(
        { error: { code: 'transcription_quota', message: 'No transcriptions left today' } },
        429,
      )
    }
    return c.json(
      { error: { code: 'transcription_unavailable', message: 'Could not transcribe' } },
      503,
    )
  }
})
