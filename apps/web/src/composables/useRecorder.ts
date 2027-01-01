import { onMounted, onUnmounted, ref } from 'vue'
import { RequestError, transcribe } from '../lib/api'

export const MAX_SECONDS = 60
/** Speech needs little, and a minute must fit the size the route takes. */
const BITS_PER_SECOND = 32_000

export type RecorderError = 'denied' | 'quota' | 'failed' | 'silent'

async function toBase64(blob: Blob): Promise<string> {
  let binary = ''
  for (const byte of new Uint8Array(await blob.arrayBuffer())) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/** Records up to a minute and hands its words to `onText`. The audio is not kept. */
export function useRecorder(onText: (text: string) => void) {
  const state = ref<'idle' | 'recording' | 'sending'>('idle')
  const seconds = ref(0)
  const error = ref<RecorderError | null>(null)
  let recorder: MediaRecorder | null = null
  let timer: ReturnType<typeof setInterval> | undefined
  let starting = false
  /** The piece is gone: nothing is sent and no answer counts. */
  let closed = false

  const release = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop())

  async function send(chunks: Blob[]) {
    try {
      const audio = await toBase64(new Blob(chunks))
      if (closed) return
      const text = audio ? await transcribe(audio) : ''
      if (closed) return
      if (text) onText(text)
      else error.value = 'silent'
    } catch (thrown) {
      error.value = thrown instanceof RequestError && thrown.status === 429 ? 'quota' : 'failed'
    } finally {
      state.value = 'idle'
    }
  }

  function record(stream: MediaStream) {
    const chunks: Blob[] = []
    recorder = new MediaRecorder(stream, { audioBitsPerSecond: BITS_PER_SECOND })
    recorder.ondataavailable = ({ data }) => chunks.push(data)
    // Also reached when the phone itself ends the recording, as on a call.
    recorder.onstop = () => {
      clearInterval(timer)
      release(stream)
      if (closed) return
      state.value = 'sending'
      void send(chunks)
    }
    recorder.start()
    const began = Date.now()
    seconds.value = 0
    timer = setInterval(() => {
      seconds.value = Math.min(MAX_SECONDS, Math.floor((Date.now() - began) / 1000))
      if (seconds.value === MAX_SECONDS) stop()
    }, 200)
    state.value = 'recording'
  }

  async function start() {
    if (starting || state.value !== 'idle') return
    starting = true
    error.value = null
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      // Nothing would stop a recording that began behind another app.
      if (closed || document.visibilityState === 'hidden') release(stream)
      else record(stream)
    } catch (thrown) {
      if (stream) release(stream)
      error.value =
        thrown instanceof DOMException && thrown.name === 'NotAllowedError' ? 'denied' : 'failed'
    } finally {
      starting = false
    }
  }

  function stop() {
    if (recorder?.state === 'recording') recorder.stop()
  }

  // A hidden app counts no time: what was said goes now.
  const onHidden = () => {
    if (document.visibilityState === 'hidden') stop()
  }
  onMounted(() => document.addEventListener('visibilitychange', onHidden))
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', onHidden)
    closed = true
    stop()
  })

  return { state, seconds, error, start, stop }
}
