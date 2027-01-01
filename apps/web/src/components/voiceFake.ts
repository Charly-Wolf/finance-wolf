import { vi } from 'vitest'

/** A microphone and a recorder that hear `sound`, for tests. */
export function fakeVoice({ refused = '', sound = 'voice' } = {}): Record<
  'track',
  { stop: () => void }
> {
  const track = { stop: vi.fn() }
  const getUserMedia = vi.fn(() =>
    refused
      ? Promise.reject(new DOMException('no', refused))
      : Promise.resolve({ getTracks: () => [track] }),
  )
  class FakeRecorder {
    state = 'inactive'
    mimeType = 'audio/webm'
    ondataavailable: ((event: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    start() {
      this.state = 'recording'
    }
    stop() {
      this.state = 'inactive'
      this.ondataavailable?.({ data: new Blob([sound]) })
      this.onstop?.()
    }
  }
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  return { track }
}
