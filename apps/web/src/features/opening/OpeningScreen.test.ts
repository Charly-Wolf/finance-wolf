import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { entry } from '../history/fixtures'
import { accountId, accounts } from './fixtures'
import { euroDebt } from '../../lib/eurFixtures'
import OpeningScreen from './OpeningScreen.vue'

import { person } from '../../composables/useSession'
/** Each POST takes the next answer; lists show what a successful one stored. */
function stubApi(answers: { status: number; code?: string }[] = [], existing = [] as unknown[]) {
  let stored = existing
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
    if (init?.method !== 'POST') return Promise.resolve(Response.json(stored))
    const answer = answers.shift() ?? { status: 201 }
    if (answer.status === 201) stored = [entry(1, { kind: 'opening' })]
    return Promise.resolve(
      Response.json({ error: { code: answer.code } }, { status: answer.status }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  const posts = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>)
  return { posts }
}

async function mountScreen() {
  const wrapper = mount(OpeningScreen, { global: { plugins: [createI18nInstance()] } })
  await flushPromises()
  return wrapper
}

async function review(wrapper: Awaited<ReturnType<typeof mountScreen>>) {
  await wrapper.get(`[data-testid="opening-balance-${accountId(2)}"]`).setValue('1000')
  await wrapper.get('[data-testid="opening-iou-ARS"]').setValue('300')
  await wrapper.get('[data-testid="opening-owes-ARS"]').setValue('carlos')
  await wrapper.get('form').trigger('submit')
}

const text = (value: string) => value.replace(/\s/g, ' ')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('OpeningScreen', () => {
  it('offers each account and yesterday as the cutoff', async () => {
    stubApi()
    const wrapper = await mountScreen()

    const date = wrapper.get('[data-testid="opening-date"]').element as HTMLInputElement
    expect(date.value).toBe('2026-12-27')
    expect(date.max).toBe('2026-12-28')
    expect(wrapper.text()).toContain('Mi Galicia · ARS')
    expect(wrapper.text()).toContain('Mi Banco Nación · USD')
    expect(wrapper.text()).toContain('Cuenta común · ARS')
    expect(wrapper.text()).not.toContain('Unreconciled')
  })

  it('asks for a debt in euros only while there are some', async () => {
    stubApi()
    const without = await mountScreen()
    expect(without.find('[data-testid="opening-iou-EUR"]').exists()).toBe(false)
    expect(without.find('[data-testid="opening-iou-USD"]').exists()).toBe(true)

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url === '/api/balances' ? euroDebt : url === '/api/accounts' ? accounts : [],
          ),
        ),
      ),
    )
    const held = await mountScreen()
    expect(held.find('[data-testid="opening-iou-EUR"]').exists()).toBe(true)
  })

  it('reviews the figures before writing them, then shows the loaded opening', async () => {
    const { posts } = stubApi()
    const wrapper = await mountScreen()
    await review(wrapper)

    const dialog = wrapper.get('[role="dialog"]')
    expect(text(dialog.text())).toContain('Cuenta común · ARS$ 1.000,00')
    expect(text(dialog.text())).toContain('Le debes $ 300,00 a Daniela.')
    expect(posts()).toEqual([])

    await dialog.trigger('submit')
    await flushPromises()

    expect(posts()).toHaveLength(1)
    expect(posts()[0]).toMatchObject({ kind: 'opening', date: '2026-12-27' })
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Saldos iniciales cargados al 27 dic 2026')
  })

  it('does not open the review when there is nothing to declare', async () => {
    stubApi()
    const wrapper = await mountScreen()

    await wrapper.get('form').trigger('submit')

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('al menos un saldo o una deuda')
  })

  it('shows the live opening and leads to Movimientos', async () => {
    stubApi([], [entry(1, { kind: 'opening', date: '2026-11-30' })])
    const wrapper = await mountScreen()

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('Saldos iniciales cargados al 30 nov 2026')
    expect(wrapper.text()).toContain('Noviembre de 2026')

    await wrapper.get('[data-testid="opening-history"]').trigger('click')
    expect(wrapper.emitted('open')).toEqual([['history']])
  })

  it.each([
    ['entries_before_cutoff', 'Hay movimientos en esa fecha o antes'],
    ['opening_exists', 'Ya hay saldos iniciales cargados'],
    ['marked_after_cutoff', 'cargados como anteriores'],
    [undefined, 'No se pudieron guardar los saldos iniciales'],
  ])('explains a refused opening (%s)', async (code, message) => {
    stubApi([{ status: code ? 409 : 500, ...(code ? { code } : {}) }])
    const wrapper = await mountScreen()
    await review(wrapper)

    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain(message)
  })

  it('sends the same ID when a failed save is repeated', async () => {
    const { posts } = stubApi([{ status: 500 }])
    const wrapper = await mountScreen()
    await review(wrapper)

    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()
    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()

    expect(posts().map((post) => post.id)).toEqual([posts()[0]?.id, posts()[0]?.id])
  })

  it('offers a retry when it cannot load', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const wrapper = await mountScreen()

    expect(wrapper.text()).toContain('No se pudieron cargar las cuentas')
    expect(wrapper.find('form').exists()).toBe(false)
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('words accounts and debt from her side without changing what is saved', async () => {
    const { posts } = stubApi()
    const wrapper = await mountScreen()

    expect(wrapper.text()).toContain('Cuentas de Carlos')
    expect(wrapper.text()).toContain('Galicia de Carlos')
    expect(wrapper.text()).not.toContain('Mis cuentas')
    expect(wrapper.get('[data-testid="opening-owes-ARS"]').text()).toContain('Le debo a Carlos')

    await review(wrapper)
    expect(text(wrapper.text())).toMatch(/Carlos te debe \$ 300,00\./)
    expect(posts()).toEqual([])
  })
})
