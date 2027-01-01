import { z } from 'zod'

/** One minute of speech from either phone fits with room to spare. */
export const MAX_AUDIO_CHARS = 2_000_000

export const transcriptionRequestSchema = z.strictObject({
  audio: z.base64().min(1).max(MAX_AUDIO_CHARS),
})

export const transcriptionSchema = z.object({ text: z.string() })

export type Transcription = z.infer<typeof transcriptionSchema>
