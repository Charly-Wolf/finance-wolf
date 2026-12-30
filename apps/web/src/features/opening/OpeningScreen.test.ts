import { buildOpening, type ListedTransaction } from '@finance-wolf/shared'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { entry } from '../history/fixtures'
import { accountId, accounts } from './fixtures'
import { toLedgerAccounts } from '../../lib/iouEffect'
import { euroDebt } from '../../lib/eurFixtures'
import OpeningScreen from './OpeningScreen.vue'

import { person } from '../../composables/useSession'
/** Each POST takes the next answer; lists show what a successful one stored. */
function stubApi(answers: { status: number; code?: string }[] = [], existing = [] as unknown[]) {
  let stored = existing
  /** What the other sibling writes while this screen is open. */
  const add = (...entries: unknown[]) => {
    stored = [...stored, ...entries]
  }
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
    if (init?.method !== 'POST') return Promise.resolve(Response.json(stored))
    const answer = answers.shift() ?? { status: 201 }
    if (answer.status === 201) {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>
      const written = (body.transaction ?? body) as Record<string, unknown>
      stored = [entry(2, { ...written, reversedById: null } as Partial<ListedTransaction>)]
    }
    return Promise.resolve(
      Response.json({ error: { code: answer.code } }, { status: answer.status }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  const posts = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>)
  const urls = () =>
    fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => String(url))
  const replaceAll = (...entries: unknown[]) => {
    stored = entries
  }
  return { posts, urls, add, replaceAll }
}

/** A live opening: Galicia 500, common 1.000, and Daniela owes 300. */
const loadedOpening = entry(1, {
  kind: 'opening',
  date: '2026-11-30',
  ...(buildOpening(
    {
      balances: [
        { accountId: accountId(1), amountMinor: 50_000 },
        { accountId: accountId(2), amountMinor: 100_000 },
      ],
      iou: { ARS: 30_000 },
      equityAccountIds: { ARS: accountId(8) },
    },
    toLedgerAccounts(accounts),
  ) as Partial<ListedTransaction>),
})

/** A bill of 200 paid from Galicia, forgotten from that opening. */
const forgotten = (number: number, amountMinor = 20_000) =>
  entry(number, {
    beforeOpening: 'forgotten',
    postings: [
      { accountId: accountId(7), amountMinor, currency: 'ARS' },
      { accountId: accountId(1), amountMinor: -amountMinor, currency: 'ARS' },
    ],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: amountMinor / 2 },
      { currency: 'ARS', person: 'D', shareMinor: amountMinor / 2 },
    ],
  })

const valueOf = (wrapper: Awaited<ReturnType<typeof mountScreen>>, testId: string) =>
  (wrapper.get(`[data-testid="${testId}"]`).element as HTMLInputElement).value
const balanceOf = (wrapper: Awaited<ReturnType<typeof mountScreen>>, account: number) =>
  valueOf(wrapper, `opening-balance-${accountId(account)}`)

async function saveReviewed(wrapper: Awaited<ReturnType<typeof mountScreen>>) {
  await wrapper.get('[role="dialog"]').trigger('submit')
  await flushPromises()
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
    expect(wrapper.text()).toContain('Galicia · ARS')
    expect(wrapper.text()).not.toContain('Mi Galicia')
    expect(wrapper.text()).not.toContain('Mi Mercado Pago')
    expect(wrapper.text()).toContain('Mis USD en cuentas de Daniela')
    expect(wrapper.text()).not.toContain('Mis USD en cuentas de Daniela · USD')
    expect(wrapper.text()).toContain('Galicia (Daniela), Deel, Dólar App, etc.')
    expect(wrapper.text()).not.toContain('Si no sabes la cifra')
    expect(wrapper.text()).toContain('USD de Daniela')
    expect(wrapper.text()).not.toContain('Banco Nación')
    expect(wrapper.text()).toContain('Pesos de la cuenta común')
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
    expect(text(dialog.text())).toContain('Pesos de la cuenta comúnAR$ 1.000,00')
    expect(text(dialog.text())).toContain('Le debés AR$ 300,00 a Daniela.')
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

  it('opens the live opening filled in, forgotten entries counted', async () => {
    stubApi([], [loadedOpening, forgotten(3)])
    const wrapper = await mountScreen()

    expect(valueOf(wrapper, 'opening-date')).toBe('2026-11-30')
    expect(balanceOf(wrapper, 1)).toBe('300,00')
    expect(balanceOf(wrapper, 2)).toBe('1.000,00')
    expect(balanceOf(wrapper, 11)).toBe('')
    expect(valueOf(wrapper, 'opening-iou-ARS')).toBe('400,00')
    expect(valueOf(wrapper, 'opening-owes-ARS')).toBe('daniela')
    expect(wrapper.text()).toContain('Cargados al 30 nov 2026')
    expect(wrapper.text()).toContain('Revisar cambios')
  })

  it('replaces the opening with the reviewed figures', async () => {
    const { posts, urls } = stubApi([], [loadedOpening])
    const wrapper = await mountScreen()

    await wrapper.get(`[data-testid="opening-balance-${accountId(11)}"]`).setValue('25')
    await wrapper.get('form').trigger('submit')
    await saveReviewed(wrapper)

    expect(urls()).toEqual([`/api/transactions/${loadedOpening.id}/replace`])
    expect(posts()[0]).toMatchObject({ transaction: { kind: 'opening', date: '2026-11-30' } })
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe('Saldos iniciales corregidos')
    expect(balanceOf(wrapper, 11)).toBe('25,00')
  })

  it('asks to review again when a forgotten entry arrived meanwhile', async () => {
    const { posts, add } = stubApi([], [loadedOpening])
    const wrapper = await mountScreen()
    await wrapper.get(`[data-testid="opening-balance-${accountId(2)}"]`).setValue('900')
    await wrapper.get('form').trigger('submit')
    add(forgotten(3))
    await saveReviewed(wrapper)

    expect(posts()).toEqual([])
    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain(
      'Hubo movimientos nuevos',
    )
    // The changed figure is taken over; what was typed elsewhere stays.
    expect(balanceOf(wrapper, 1)).toBe('300,00')
    expect(balanceOf(wrapper, 2)).toBe('900')

    await saveReviewed(wrapper)
    expect(posts()).toHaveLength(1)
  })

  it('says so on the form when the opening was voided meanwhile', async () => {
    const { posts, replaceAll } = stubApi([], [loadedOpening])
    const wrapper = await mountScreen()
    await wrapper.get('form').trigger('submit')
    replaceAll()
    await saveReviewed(wrapper)

    expect(posts()).toEqual([])
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[role="alert"]').text()).toContain('Hubo movimientos nuevos')
  })

  it('does not send a balance whose field is gone', async () => {
    const unreconciled = (number: number, amountMinor: number) =>
      entry(number, {
        beforeOpening: 'forgotten',
        postings: [
          { accountId: accountId(4), amountMinor, currency: 'ARS' },
          { accountId: accountId(2), amountMinor: -amountMinor, currency: 'ARS' },
        ],
        allocations: [],
      })
    const { posts, add } = stubApi([], [loadedOpening, unreconciled(3, 500)])
    const wrapper = await mountScreen()
    await wrapper.get('form').trigger('submit')
    // Back to nothing, so the placeholder account is no longer offered.
    add(unreconciled(4, -500))
    await saveReviewed(wrapper)
    expect(wrapper.find(`[data-testid="opening-balance-${accountId(4)}"]`).exists()).toBe(false)
    await saveReviewed(wrapper)

    expect(posts()).toHaveLength(1)
    expect(JSON.stringify(posts()[0])).not.toContain(accountId(4))
  })

  it('repeats a failed correction with the same IDs', async () => {
    const { posts } = stubApi([{ status: 500 }], [loadedOpening])
    const wrapper = await mountScreen()
    await wrapper.get('form').trigger('submit')
    await saveReviewed(wrapper)
    await saveReviewed(wrapper)

    expect(posts()).toHaveLength(2)
    expect(posts()[1]).toEqual(posts()[0])
  })

  it('asks for a real balance where the forgotten entries left less than zero', async () => {
    stubApi([], [loadedOpening, forgotten(3, 60_000)])
    const wrapper = await mountScreen()

    expect(balanceOf(wrapper, 1)).toBe('−100,00')
    expect(wrapper.text()).toContain('quedó por debajo de cero')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('says when only Carlos can correct it', async () => {
    stubApi([{ status: 409, code: 'opening_needs_carlos' }], [loadedOpening])
    const wrapper = await mountScreen()
    await wrapper.get('form').trigger('submit')
    await saveReviewed(wrapper)

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain(
      'la tiene que hacer Carlos',
    )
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
  it('does not ask her for the accounts of Carlos she cannot see', async () => {
    stubApi([], [loadedOpening])
    const wrapper = await mountScreen()

    expect(wrapper.text()).not.toContain('Galicia de Carlos')
    expect(wrapper.text()).not.toContain('Mi Galicia')
    expect(wrapper.text()).toContain('USD de Carlos')
    expect(wrapper.text()).not.toContain('Sus otras cuentas')
    expect(wrapper.find(`[data-testid="opening-balance-${accountId(1)}"]`).exists()).toBe(false)
    expect(balanceOf(wrapper, 2)).toBe('1.000,00')
  })

  it('words accounts and debt from her side without changing what is saved', async () => {
    const { posts } = stubApi()
    const wrapper = await mountScreen()

    expect(wrapper.text()).toContain('Cuentas de Carlos')
    expect(wrapper.text()).toContain('Galicia de Carlos')
    expect(wrapper.text()).toContain('USD de Daniela')
    expect(wrapper.text()).toContain('En mis cuentas: Galicia, Deel, Dólar App, etc.')
    expect(wrapper.get('[data-testid="opening-owes-ARS"]').text()).toContain('Le debo a Carlos')

    await review(wrapper)
    expect(text(wrapper.text())).toMatch(/Carlos te debe AR\$ 300,00\./)
    expect(posts()).toEqual([])
  })
})
