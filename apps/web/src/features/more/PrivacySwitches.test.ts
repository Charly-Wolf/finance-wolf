import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetCardEyes, useHiddenCard } from '../../composables/useHiddenCard'
import { createI18nInstance } from '../../i18n'
import PrivacySwitches from './PrivacySwitches.vue'

const stored = { bankCheckDays: 14, hideDollars: true, hidePesos: false }

function stubApi(saveStatus = 200) {
  const fetchMock = vi.fn((_url: string | URL | Request, init?: RequestInit) =>
    Promise.resolve(
      init?.method === 'PUT'
        ? Response.json(
            { ...stored, ...(JSON.parse(String(init.body)) as object) },
            { status: saveStatus },
          )
        : Response.json(stored),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountSwitches() {
  const wrapper = mount(PrivacySwitches, { global: { plugins: [createI18nInstance()] } })
  await flushPromises()
  return wrapper
}

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  resetCardEyes()
})

describe('PrivacySwitches', () => {
  const pesos = '[data-testid="setting-hide-pesos"]'

  it('saves a switch at once, and the card follows', async () => {
    const fetchMock = stubApi()
    const wrapper = await mountSwitches()
    const card = useHiddenCard('pesos')
    // What the eye said before no longer counts.
    card.toggle()
    card.toggle()

    await wrapper.get(pesos).trigger('click')
    await flushPromises()

    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(sent?.[1]?.body).toBe(JSON.stringify({ hidePesos: true }))
    expect(wrapper.get(pesos).attributes('aria-checked')).toBe('true')
    expect(card.hidden.value).toBe(true)
  })

  it('goes back and says so when it was not saved', async () => {
    stubApi(500)
    const wrapper = await mountSwitches()

    await wrapper.get(pesos).trigger('click')
    await flushPromises()

    expect(wrapper.get(pesos).attributes('aria-checked')).toBe('false')
    expect(wrapper.get('[role="alert"]').text()).toContain('No se pudo guardar')
  })

  it('says when the settings cannot be read, and reads again on request', async () => {
    const fetchMock = stubApi()
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response('', { status: 500 })))
    // Nothing read yet, as on a first open.
    vi.resetModules()
    const { default: Fresh } = (await import('./PrivacySwitches.vue')) as {
      default: typeof PrivacySwitches
    }
    const wrapper = mount(Fresh, { global: { plugins: [createI18nInstance()] } })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('No se pudieron leer')

    await wrapper.get('[data-testid="settings-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.get(pesos).attributes('disabled')).toBeUndefined()
  })

  it('forgets what the eye showed when asked to', () => {
    const card = useHiddenCard('dollars')
    card.toggle()
    expect(card.hidden.value).toBe(false)

    resetCardEyes()

    expect(card.hidden.value).toBe(true)
  })
})
