import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import BankCheckAge from './BankCheckAge.vue'

const settings = { bankCheckDays: 14, hideDollars: true, hidePesos: false }

function stubApi(stored: number | null, saveStatus = 200, readStatus = 200) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void url
    if (init?.method === 'PUT') {
      return Promise.resolve(
        new Response(
          JSON.stringify({ ...settings, ...(JSON.parse(String(init.body)) as object) }),
          {
            status: saveStatus,
            headers: { 'content-type': 'application/json' },
          },
        ),
      )
    }
    return Promise.resolve(
      Response.json({ ...settings, bankCheckDays: stored }, { status: readStatus }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountRow() {
  const wrapper = mount(BankCheckAge, { global: { plugins: [createI18nInstance()] } })
  await flushPromises()
  return wrapper
}

type Wrapper = Awaited<ReturnType<typeof mountRow>>

const row = (wrapper: Wrapper) => wrapper.get('[data-testid="bank-check-age"]')

async function choose(wrapper: Wrapper, value: string) {
  await row(wrapper).trigger('click')
  await wrapper.get(`input[value="${value}"]`).setValue()
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

// A row left mounted would still read again on resume, and take the next test's answer.
enableAutoUnmount(afterEach)
afterEach(() => vi.unstubAllGlobals())

describe('BankCheckAge', () => {
  it.each([
    [14, '14 días'],
    [null, 'Nunca'],
  ])('shows %s as %s', async (stored, text) => {
    stubApi(stored)

    expect(row(await mountRow()).text()).toContain(text)
  })

  it('saves the choice, closes the sheet and shows it', async () => {
    const fetchMock = stubApi(14)
    const wrapper = await mountRow()

    await choose(wrapper, 'never')

    const sent = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(sent?.[1]?.body).toBe(JSON.stringify({ bankCheckDays: null }))
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(row(wrapper).text()).toContain('Nunca')
  })

  it('keeps the sheet and says so when it was not saved', async () => {
    stubApi(14, 500)
    const wrapper = await mountRow()

    await choose(wrapper, '30')

    expect(wrapper.get('[role="alert"]').text()).toContain('No se pudo guardar')
    expect(row(wrapper).text()).toContain('14 días')
  })

  it('does not let a slow read replace what was just saved', async () => {
    const fetchMock = stubApi(14)
    const wrapper = await mountRow()
    let answer: (response: Response) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (answer = resolve)))
    document.dispatchEvent(new Event('visibilitychange'))

    await choose(wrapper, '30')
    answer(Response.json({ ...settings, bankCheckDays: 14 }))
    await flushPromises()

    expect(row(wrapper).text()).toContain('30 días')
  })

  it('gives the focus back to the row when the sheet closes', async () => {
    stubApi(14)
    const wrapper = mount(BankCheckAge, {
      global: { plugins: [createI18nInstance()] },
      attachTo: document.body,
    })
    await flushPromises()

    await row(wrapper).trigger('click')
    await wrapper.get('form').trigger('keydown.esc')
    await flushPromises()

    expect(document.activeElement).toBe(row(wrapper).element)
  })

  it('reads again instead of opening when it could not be read', async () => {
    const fetchMock = stubApi(14, 200, 500)
    const wrapper = await mountRow()
    expect(row(wrapper).text()).toContain('No se pudo leer')

    await row(wrapper).trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
