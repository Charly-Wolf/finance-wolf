import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../i18n'
import VoiceRecorder from './VoiceRecorder.vue'
import { fakeVoice } from './voiceFake'

const open = () =>
  mount(VoiceRecorder, { global: { plugins: [createI18nInstance()] }, attachTo: document.body })

const answer = (body: unknown, status = 200) => {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function tap(wrapper: ReturnType<typeof open>) {
  await wrapper.get('[data-testid="voice-button"]').trigger('click')
  await flushPromises()
}

/** Reading the recording takes a turn of the real event loop. */
const sent = async () => {
  await vi.advanceTimersByTimeAsync(10)
  await flushPromises()
}

const pass = async (seconds: number) => {
  await vi.advanceTimersByTimeAsync(seconds * 1000)
  await flushPromises()
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('VoiceRecorder', () => {
  it('gives back what was said, and turns the microphone off', async () => {
    const { track } = fakeVoice()
    const fetchMock = answer({ text: 'pagué la luz' })
    const wrapper = open()

    await tap(wrapper)
    await pass(12)
    expect(wrapper.text()).toContain('0:12')
    await tap(wrapper)
    await sent()

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({ audio: btoa('voice') })
    expect(wrapper.emitted('text')).toEqual([['pagué la luz']])
    expect(wrapper.emitted('busy')).toEqual([[true], [false]])
    expect(track.stop).toHaveBeenCalled()
  })

  it('warns in the last 10 seconds and stops by itself at 1:00', async () => {
    fakeVoice()
    const fetchMock = answer({ text: 'listo' })
    const wrapper = open()

    await tap(wrapper)
    await pass(49)
    expect(wrapper.text()).not.toContain('Quedan 10 segundos')
    await pass(1)
    expect(wrapper.text()).toContain('Quedan 10 segundos')
    expect(fetchMock).not.toHaveBeenCalled()
    await pass(11)

    expect(wrapper.emitted('text')).toEqual([['listo']])
  })

  it('stops and sends when the app is left', async () => {
    fakeVoice()
    answer({ text: 'listo' })
    const wrapper = open()

    await tap(wrapper)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    await sent()

    expect(wrapper.emitted('text')).toEqual([['listo']])
    vi.restoreAllMocks()
  })

  it('keeps the focus on the button while the words are on their way', async () => {
    fakeVoice()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    )
    const wrapper = open()

    await tap(wrapper)
    await tap(wrapper)
    await sent()
    const button = wrapper.get('[data-testid="voice-button"]')

    expect(button.attributes('aria-disabled')).toBe('true')
    expect(button.attributes('disabled')).toBeUndefined()
  })

  it('does not start recording behind another app', async () => {
    const { track } = fakeVoice()
    const wrapper = open()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')

    await tap(wrapper)

    expect(track.stop).toHaveBeenCalled()
    expect(wrapper.emitted('busy')).toBeUndefined()
    vi.restoreAllMocks()
  })

  it.each([
    ['NotAllowedError', 'No hay permiso para el micrófono'],
    ['NotFoundError', 'No se pudo pasar a texto'],
  ])('says so when the microphone fails with %s', async (refused, message) => {
    fakeVoice({ refused })
    const wrapper = open()

    await tap(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toContain(message)
  })

  it.each([
    [429, { error: { code: 'transcription_quota' } }, 'Se acabó el audio a texto por hoy'],
    [503, { error: { code: 'transcription_unavailable' } }, 'No se pudo pasar a texto'],
    [200, { text: '' }, 'No se escuchó nada'],
  ])('gives no text on %s and says why', async (status, body, message) => {
    fakeVoice()
    answer(body, status)
    const wrapper = open()

    await tap(wrapper)
    await tap(wrapper)
    await sent()

    expect(wrapper.get('[role="alert"]').text()).toContain(message)
    expect(wrapper.emitted('text')).toBeUndefined()
  })

  it('sends nothing and turns the microphone off when it is closed', async () => {
    const { track } = fakeVoice()
    const fetchMock = answer({ text: 'listo' })
    const wrapper = open()

    await tap(wrapper)
    wrapper.unmount()
    await sent()

    expect(track.stop).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores an answer that arrives after it is closed', async () => {
    fakeVoice()
    let reply: (response: Response) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => (reply = resolve))),
    )
    const wrapper = open()

    await tap(wrapper)
    await tap(wrapper)
    await sent()
    wrapper.unmount()
    reply(Response.json({ text: 'tarde' }))
    await flushPromises()

    expect(wrapper.emitted('text')).toBeUndefined()
  })
})
