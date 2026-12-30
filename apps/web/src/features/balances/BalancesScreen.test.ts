import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BalancesScreen from './BalancesScreen.vue'
import BankCheckSheet from './BankCheckSheet.vue'
import SettlementForm from './SettlementForm.vue'
import { createI18nInstance } from '../../i18n'
import { forgetKeptSavers } from '../../lib/entrySaver'

import { person } from '../../composables/useSession'
const balances = {
  provisional: true,
  iou: [
    { currency: 'ARS', minor: 4_832_000 },
    { currency: 'USD', minor: 0 },
    { currency: 'EUR', minor: -250 },
  ],
  pool: [
    { currency: 'ARS', minor: 124_530_050 },
    { currency: 'USD', minor: 240_000 },
    { currency: 'EUR', minor: 0 },
  ],
  people: [
    { person: 'C', currency: 'ARS', minor: 67_097_025, poolMinor: 62_265_025, ownMinor: 0 },
    { person: 'C', currency: 'EUR', minor: 0, poolMinor: 0, ownMinor: 0 },
    { person: 'C', currency: 'USD', minor: 200_000, poolMinor: 0, ownMinor: 200_000 },
    { person: 'D', currency: 'ARS', minor: 57_433_025, poolMinor: 62_265_025, ownMinor: 0 },
    { person: 'D', currency: 'EUR', minor: 0, poolMinor: 0, ownMinor: 0 },
    { person: 'D', currency: 'USD', minor: 150_000, poolMinor: 0, ownMinor: 150_000 },
  ],
  accounts: [
    {
      id: '00000000-0000-4000-8000-000000000301',
      code: 'P:BancoNacion:ARS',
      owner: 'P',
      currency: 'ARS',
      minor: 124_530_050,
    },
    {
      id: '00000000-0000-4000-8000-000000000302',
      code: 'C:Galicia:ARS',
      owner: 'C',
      currency: 'ARS',
      minor: 100,
    },
    {
      id: '00000000-0000-4000-8000-000000000303',
      code: 'D:Unreconciled:ARS',
      owner: 'D',
      currency: 'ARS',
      minor: -100,
    },
    {
      id: '00000000-0000-4000-8000-000000000304',
      code: 'C:BancoNacion:USD:Carlos',
      owner: 'C',
      currency: 'USD',
      minor: 80_000,
    },
    {
      id: '00000000-0000-4000-8000-000000000305',
      code: 'C:MercadoPago:USD',
      owner: 'C',
      currency: 'USD',
      minor: 0,
    },
  ],
} as const

const labelledCodes = [
  'C:Galicia:ARS',
  'C:MercadoPago:ARS',
  'C:BancoNacion:ARS',
  'C:Unreconciled:ARS',
  'P:BancoNacion:ARS',
  'D:Unreconciled:ARS',
  'D:Other:ARS',
  'X:Unknown:ARS',
]

function stubApi(
  postStatus = 201,
  postBody: object = {},
  summary: object = balances,
  openings: ({ id: string; date: string } | null)[] = [null],
  checks: () => Response = () => Response.json([]),
  bankCheckDays: number | null = 14,
) {
  let read = 0
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void init
    if (String(url) === '/api/balances') return Promise.resolve(Response.json(summary))
    if (String(url) === '/api/bank-checks' && !init?.method) return Promise.resolve(checks())
    if (String(url) === '/api/settings')
      return Promise.resolve(Response.json({ bankCheckDays, hideDollars: false, hidePesos: false }))
    if (String(url) === '/api/opening') {
      // Each read takes the next opening; the last one stays.
      const opening = openings[Math.min(read++, openings.length - 1)]
      return Promise.resolve(Response.json({ opening }))
    }
    // The explanation of the balance lists the accounts and every entry.
    if (!init?.method) return Promise.resolve(Response.json([]))
    return Promise.resolve(Response.json(postBody, { status: postStatus }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function mountView() {
  return mount(BalancesScreen, { global: { plugins: [createI18nInstance()] } })
}

// The dollar card starts hidden; these tests read its figures.
beforeEach(() => localStorage.setItem('hide-setting-dollars', '0'))

afterEach(() => {
  forgetKeptSavers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('Balances', () => {
  it('shows provisional IOU, pool, and account balances in Spanish', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Provisorio')
    expect(wrapper.text()).toContain('Daniela te debe')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('AR$ 48.320,00')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('AR$ 1.245.300,50')
    expect(wrapper.text()).toContain('Galicia de Daniela')
  })

  it('shows ARS as the main balance and the other currencies compactly', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="balance-main"]').text().replace(/\s/g, ' ')).toContain(
      'AR$ 48.320,00',
    )
    expect(wrapper.text()).not.toContain('Al día')
    expect(wrapper.find('[data-testid="balance-settle-USD"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="balance-settle-EUR"]').exists()).toBe(true)
  })

  it.each([
    [0, false],
    [240_000, true],
  ])('lists %i common dollars only when there are any', async (minor, listed) => {
    stubApi(201, {}, { ...balances, pool: [balances.pool[0], { currency: 'USD', minor }] })
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text().includes('Dólares compartidos')).toBe(listed)
  })

  it.each([
    ['2026-12-12', 'Desde el 12 dic'],
    [null, 'Desde los saldos iniciales'],
  ])('says how long the debt has been there (%s)', async (since, text) => {
    stubApi(201, {}, { ...balances, iou: [{ currency: 'ARS', minor: 100, since }] })
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="balance-main"]').text()).toContain(text)
  })

  it('keeps the debt folded until it is tapped', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()
    const fold = wrapper.get('[data-testid="balance-main"] details')

    expect(fold.attributes('open')).toBeUndefined()
    expect(fold.get('summary').text()).toBe('Deuda en AR$ entre ustedes')
    expect(fold.text()).toContain('Saldar')
    expect(fold.text()).toContain('Por qué esta deuda')
  })

  it('has a card for each currency with debt', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="balance-main"]').text()).toContain('Deuda en AR$')
    expect(wrapper.get('[data-testid="balance-debt-EUR"]').text()).toContain('Le debés a Daniela')
  })

  it('says they are even when nobody owes anything', async () => {
    stubApi(201, {}, { ...balances, iou: [{ currency: 'ARS', minor: 0 }] })
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="balance-main"]').text()).toContain('Están al día')
    expect(wrapper.find('[data-testid="balance-settle-ARS"]').exists()).toBe(false)
  })

  it('records a settlement from Daniela to Carlos with the displayed IOU', async () => {
    const fetchMock = stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-28')
    await wrapper.get('input[name="settlement-D"]').setValue()
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/transactions' && init?.method === 'POST',
    )
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      preset: 'settlement',
      amountMinor: 4_832_000,
      currency: 'ARS',
      fromAccountId: '00000000-0000-4000-8000-000000000303',
      toAccountId: '00000000-0000-4000-8000-000000000302',
    })
    expect(wrapper.text()).toContain('Pago registrado')
  })

  it('says when the settlement date falls under the opening balances', async () => {
    stubApi(409, { error: { code: 'before_cutoff' } })
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')
    await wrapper.get('input[name="settlement-D"]').setValue()
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain('saldos iniciales')
  })

  const opening = (number: number) => ({
    id: `00000000-0000-4000-8000-00000000090${number}`,
    date: '2026-12-28',
  })

  async function openSheet(fetchArgs: Parameters<typeof stubApi>) {
    const fetchMock = stubApi(...fetchArgs)
    const wrapper = mountView()
    await flushPromises()
    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')
    await flushPromises()
    await wrapper.get('input[name="settlement-D"]').setValue()
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-20')
    return { wrapper, fetchMock }
  }
  const alert = '[role="dialog"] [role="alert"]'

  it('asks about an earlier settlement and sends the answer', async () => {
    const { wrapper, fetchMock } = await openSheet([201, {}, balances, [opening(1)]])
    await wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      preset: 'settlement',
      beforeOpening: 'forgotten',
      openingId: opening(1).id,
    })
  })

  it('asks again when the opening changed meanwhile', async () => {
    const { wrapper } = await openSheet([
      409,
      { error: { code: 'not_before_cutoff' } },
      balances,
      [opening(1), opening(2)],
    ])
    await wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get(alert).text()).toContain('Los saldos iniciales cambiaron')
    const chosen = wrapper.findAll('[data-testid="before-opening"] [aria-pressed="true"]')
    expect(chosen).toHaveLength(0)
  })

  it('asks when the opening appears only after the refusal', async () => {
    const { wrapper } = await openSheet([
      409,
      { error: { code: 'before_cutoff' } },
      balances,
      [null, opening(1)],
    ])
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="before-opening"]').exists()).toBe(true)
    expect(wrapper.get(alert).text()).toContain('Respondé si ya estaba incluido')
  })

  async function refused(code: string, openings: ({ id: string; date: string } | null)[]) {
    const summary = { ...balances, iou: [{ currency: 'ARS', minor: 4_832_000 }] }
    const sheet = await openSheet([409, { error: { code } }, summary, openings])
    await sheet.wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')
    return { ...sheet, summary }
  }
  const submitSheet = async (wrapper: ReturnType<typeof mountView>) => {
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()
  }

  it('limits the payment to the debt read again after a refusal', async () => {
    const { wrapper, summary } = await refused('not_before_cutoff', [opening(1), opening(2)])
    summary.iou = [{ currency: 'ARS', minor: -100 }]
    await submitSheet(wrapper)

    expect(wrapper.get('[role="dialog"]').text()).toContain('Le debés a Daniela')
  })

  it('closes the sheet when nothing is owed after a refusal', async () => {
    const { wrapper, summary } = await refused('not_before_cutoff', [opening(1), opening(2)])
    summary.iou = [{ currency: 'ARS', minor: 0 }]
    await submitSheet(wrapper)

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('says when the opening was removed meanwhile', async () => {
    const { wrapper } = await refused('not_before_cutoff', [opening(1), null])
    await submitSheet(wrapper)

    expect(wrapper.get(alert).text()).toBe('Los saldos iniciales cambiaron. Guardá otra vez.')
  })

  it('drops the request to answer once answered', async () => {
    const { wrapper } = await openSheet([
      409,
      { error: { code: 'before_cutoff' } },
      balances,
      [null, opening(1)],
    ])
    await submitSheet(wrapper)
    await wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')

    expect(wrapper.find(alert).exists()).toBe(false)
  })

  /** A server that stores every entry; `lost` answers never arrive after it did. */
  function stubServer({ lost = 1, debt = 20_000_000 } = {}) {
    const stored: { id: string; date: string; amountMinor: number }[] = []
    const state = { lost, offline: false, late: false }
    let hold: Promise<void> | undefined
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url)
      if (init?.method === 'POST') {
        await hold
        const entry = JSON.parse(String(init.body)) as (typeof stored)[number]
        if (!stored.some(({ id }) => id === entry.id)) stored.push(entry)
        if (state.lost-- > 0) throw new TypeError('answer lost')
        return Response.json({}, { status: 201 })
      }
      if (state.offline) throw new TypeError('offline')
      if (path === '/api/balances') {
        const paid = stored.reduce((sum, { amountMinor }) => sum + amountMinor, 0)
        return Response.json({
          ...balances,
          iou: [
            { currency: 'ARS', minor: debt - paid },
            { currency: 'USD', minor: 5_000 },
          ],
        })
      }
      if (path === '/api/opening') return Response.json({ opening: null })
      if (path.startsWith('/api/transactions?')) {
        // The first look comes before the server stored it.
        if (state.late) {
          state.late = false
          return Response.json([])
        }
        return Response.json(
          stored.map(({ id, date }) => ({
            id,
            date,
            kind: 'settlement',
            description: 'Pago',
            fxRate: null,
            fxSource: null,
            instanceId: null,
            reversesId: null,
            reversedById: null,
            beforeOpening: null,
            finalized: true,
            createdBy: 'carlos@example.com',
            createdAt: '2026-12-30T12:00:00.000Z',
            postings: [],
            allocations: [],
          })),
        )
      }
      return Response.json([])
    })
    vi.stubGlobal('fetch', fetchMock)
    const pause = () => {
      let release = () => {}
      hold = new Promise((resolve) => (release = resolve))
      return () => release()
    }
    return { stored, state, pause }
  }

  async function pay(wrapper: ReturnType<typeof mountView>, amount: string) {
    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')
    await flushPromises()
    await wrapper.get('[role="dialog"] input.amount').setValue(amount)
    await wrapper.get('input[name="settlement-D"]').setValue()
    await submitSheet(wrapper)
  }

  it('counts a payment as saved when only its answer was lost', async () => {
    const { stored } = stubServer()
    const wrapper = mountView()
    await flushPromises()
    await pay(wrapper, '100000')

    expect(stored).toHaveLength(1)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Pago registrado')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('AR$ 100.000,00')
  })

  it('records a payment once when it is tried again after closing the sheet', async () => {
    const { stored, state } = stubServer()
    const wrapper = mountView()
    await flushPromises()
    state.offline = true
    await pay(wrapper, '100000')
    expect(wrapper.get(alert).text()).toContain('No sabemos si se guardó')
    await wrapper.get('[role="dialog"]').trigger('keydown.esc')
    await flushPromises()
    state.offline = false
    await pay(wrapper, '100000')

    expect(stored).toHaveLength(1)
    expect(wrapper.text()).toContain('Pago registrado')
  })

  it('announces the payment at the top and moves the focus there', async () => {
    stubServer({ lost: 0 })
    const wrapper = mount(BalancesScreen, {
      attachTo: document.body,
      global: { plugins: [createI18nInstance()] },
    })
    await flushPromises()
    await pay(wrapper, '100000')

    const notice = wrapper.get('[role="status"]')
    expect(notice.text()).toBe('Pago registrado')
    expect(wrapper.element.firstElementChild).toBe(notice.element)
    expect(document.activeElement).toBe(notice.element)
    wrapper.unmount()
  })

  it('gives the focus back to the button when the sheet is closed', async () => {
    stubServer()
    const wrapper = mount(BalancesScreen, {
      attachTo: document.body,
      global: { plugins: [createI18nInstance()] },
    })
    await flushPromises()
    const button = wrapper.get('[data-testid="balance-settle-ARS"]')
    await button.trigger('click')
    await wrapper.get('[role="dialog"]').trigger('keydown.esc')

    expect(document.activeElement).toBe(button.element)
    wrapper.unmount()
  })

  it('finds out how a payment ended after leaving the screen', async () => {
    const { stored, state } = stubServer()
    const first = mountView()
    await flushPromises()
    state.offline = true
    await pay(first, '100000')
    first.unmount()
    state.offline = false
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.text()).toContain('Pago registrado')

    // Another payment, even an equal one, is a new entry.
    await pay(wrapper, '100000')
    expect(stored).toHaveLength(2)
  })

  it('says so when the debt was paid by a payment found late', async () => {
    const { state } = stubServer()
    state.late = true
    const wrapper = mountView()
    await flushPromises()
    await pay(wrapper, '200000')

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe('Pago registrado')
  })

  it('pays the other debt while a payment in pesos is unclear', async () => {
    const { stored, state } = stubServer()
    const wrapper = mountView()
    await flushPromises()
    state.offline = true
    await pay(wrapper, '100000')
    await wrapper.get('[role="dialog"]').trigger('keydown.esc')
    await flushPromises()
    // Only the look for the peso payment is still failing.
    await wrapper.get('[data-testid="balance-settle-USD"]').trigger('click')
    await flushPromises()
    state.offline = false
    wrapper.getComponent(SettlementForm).vm.$emit('submit', {
      amountMinor: 5_000,
      currency: 'USD',
      date: '2026-12-30',
      iouMinor: 5_000,
      carlosAccountId: '00000000-0000-4000-8000-000000000304',
      danielaAccountId: '00000000-0000-4000-8000-000000000306',
    })
    await flushPromises()

    expect(stored).toHaveLength(2)
    expect(wrapper.get('[role="status"]').text()).toBe('Pago registrado')
  })

  it('keeps the newest balances when the read after closing answers last', async () => {
    const { state } = stubServer()
    const wrapper = mountView()
    await flushPromises()
    state.offline = true
    await pay(wrapper, '100000')
    state.offline = false
    let release = () => {}
    // The held read answers with the debt from before.
    const before = Response.json({ ...balances, iou: [{ currency: 'ARS', minor: 20_000_000 }] })
    const real = fetch
    let held = false
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (url !== '/api/balances' || held) return real(url, init)
      held = true
      return new Promise<Response>((resolve) => (release = () => resolve(before)))
    })
    await wrapper.get('[role="dialog"]').trigger('keydown.esc')
    await flushPromises()
    await pay(wrapper, '50000')
    release()
    await flushPromises()

    expect(wrapper.get('[data-testid="balance-main"]').text().replace(/\s/g, ' ')).toContain(
      'AR$ 50.000,00',
    )
  })

  it('does not send a changed payment when the unclear one was saved', async () => {
    const { stored, state } = stubServer()
    const wrapper = mountView()
    await flushPromises()
    state.offline = true
    await pay(wrapper, '100000')
    state.offline = false
    await wrapper.get('[role="dialog"] input.amount').setValue('50000')
    await submitSheet(wrapper)

    expect(stored.map(({ amountMinor }) => amountMinor)).toEqual([10_000_000])
    expect(wrapper.text()).toContain('El intento anterior sí se guardó')
  })

  it('cannot be closed while the payment is being sent', async () => {
    const { pause } = stubServer({ lost: 0 })
    const release = pause()
    const wrapper = mountView()
    await flushPromises()
    await pay(wrapper, '100000')
    await wrapper.get('[role="dialog"]').trigger('keydown.esc')
    await wrapper.get('[role="dialog"] .close').trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)

    release()
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('defaults the settlement date to today in Buenos Aires', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T01:00:00Z'))
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')

    const date = wrapper.get('[data-testid="settlement-date"]').element as HTMLInputElement
    expect(date.value).toBe('2026-12-28')
  })

  it('shows an explicit load error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('No se pudieron cargar los saldos')
  })

  it('shows my balance, then Daniela’s, in pesos and dollars', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    const mine = wrapper.get('[data-testid="balance-mine"]').text().replace(/\s/g, ' ')
    const hers = wrapper.get('[data-testid="balance-hers"]').text().replace(/\s/g, ' ')
    expect(mine).toContain('Tus dólares')
    expect(mine).toContain('US$ 2.000,00')
    expect(mine).toContain('sin contar tu Galicia ni tu Mercado Pago')
    expect(mine).not.toContain('Tus euros')
    expect(hers).toContain('Lo de Daniela')
    expect(hers).toContain('Sus USD')
    expect(hers.indexOf('US$')).toBeLessThan(hers.indexOf('AR$'))
    expect(hers).toContain('AR$ 574.330,25')
    expect(hers).toContain('− Lo que te debe')
    expect(hers).toContain('US$ 1.500,00')
    const common = wrapper.get('[data-testid="common-total"]').text().replace(/\s/g, ' ')
    expect(common).toContain('Pesos en la cuenta común')
    expect(common).toContain('AR$ 1.245.300,50')
    expect(common).toContain('Tu parteAR$ 670.970,25')
    expect(common).toContain('+ Lo que Daniela te debe')
    // The dollars of both are never added up, and the other one's part waits to be asked for.
    expect(wrapper.text().replace(/\s/g, ' ')).not.toContain('US$ 3.500,00')
    expect(wrapper.get('[data-testid="balance-hers"] details').attributes('open')).toBeUndefined()
    expect(wrapper.html().indexOf('common-total')).toBeLessThan(
      wrapper.html().indexOf('balance-mine'),
    )
    expect(wrapper.html().indexOf('balance-mine')).toBeLessThan(
      wrapper.html().indexOf('balance-hers'),
    )
  })

  it('keeps each one’s own dollars in the common account and other money outside', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    const common = wrapper.get('[data-testid="balance-common"]').text()
    expect(common).toContain('USD de Carlos')
    expect(common).not.toContain('Euros')

    const outside = wrapper.findAll(
      '[data-testid="balance-outside"] .label, [data-testid="balance-outside"] .balance-row span',
    )
    expect(outside.map((row) => row.text())).toEqual(['Galicia ARS', 'Mercado Pago USD'])
    // Her money outside the common account is not listed as one of mine.
    expect(wrapper.get('[data-testid="balance-outside-hers"]').text()).toContain(
      'Galicia de Daniela',
    )
  })

  const check = { id: '00000000-0000-4000-8000-000000000801', date: '2026-12-29' }
  const [pesos, galicia, , carlos] = balances.accounts
  const on = (date: string) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${date}T15:00:00.000Z`))
  }

  it('says when each account was last checked against the bank', async () => {
    on('2026-12-30')
    const checks = [
      {
        ...check,
        accountId: pesos.id,
        bankMinor: 5,
        appMinor: 5,
        matchedOn: '2026-12-29',
        part: 'P',
      },
      {
        ...check,
        accountId: carlos.id,
        bankMinor: 0,
        appMinor: 2_000,
        matchedOn: '2026-11-20',
        part: 'C',
      },
    ]
    stubApi(201, {}, balances, [null], () => Response.json(checks))
    const wrapper = mountView()
    await flushPromises()
    const row = (owner: string) =>
      wrapper.get(`[data-testid="bank-row-${owner}"]`).text().replace(/\s+/g, ' ')

    expect(row('P')).toContain('Coincide con el banco al 29/12/2026')
    expect(row('C')).toContain('No coincidía el 29/12/2026: faltaban US$ 20,00')
    expect(row('C')).toContain('Coincidió por última vez el 20/11/2026')
    expect(wrapper.find('[aria-label="Hay una cuenta que no coincidía"]').exists()).toBe(true)
  })

  it('says that a match is old after 14 days, only in its row', async () => {
    const matched = { ...check, date: '2026-12-10', bankMinor: 5, appMinor: 5 }
    const checks = [
      { ...matched, accountId: pesos.id, matchedOn: matched.date, part: 'P' },
      { ...matched, accountId: galicia.id, matchedOn: matched.date, part: null },
    ]
    const rows = async (date: string) => {
      on(date)
      stubApi(201, {}, balances, [null], () => Response.json(checks))
      const wrapper = mountView()
      await flushPromises()
      return { wrapper, row: wrapper.get('[data-testid="bank-row-P"] .status') }
    }

    const fresh = await rows('2026-12-24')
    expect(fresh.row.text()).toBe('Coincide con el banco al 10/12/2026')
    expect(fresh.row.classes()).toContain('ok')

    const { wrapper, row } = await rows('2026-12-25')
    expect(row.text()).toBe('Coincidía el 10/12/2026, hace 15 días. Conviene revisarlo')
    expect(row.classes()).toContain('muted')
    expect(wrapper.get('[data-testid="bank-row-C:Galicia:ARS"]').text()).toContain('hace 15 días')
    expect(wrapper.find('[data-testid="bank-flag"]').exists()).toBe(false)
    expect(wrapper.find('[aria-label="Hay una cuenta que no coincidía"]').exists()).toBe(false)
  })

  it.each([
    [30, '2026-12-25', 'ok'],
    [7, '2026-12-18', 'muted'],
    [null, '2027-12-10', 'ok'],
  ])('with %s days chosen, a match read on %s is %s', async (days, date, tone) => {
    const matched = { ...check, date: '2026-12-10', bankMinor: 5, appMinor: 5 }
    const checks = [{ ...matched, accountId: pesos.id, matchedOn: matched.date, part: 'P' }]
    on(date)
    stubApi(201, {}, balances, [null], () => Response.json(checks), days)
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="bank-row-P"] .status').classes()).toContain(tone)
  })

  it('keeps the chosen days when a later read of them fails', async () => {
    const matched = { ...check, date: '2026-12-10', bankMinor: 5, appMinor: 5 }
    const checks = [{ ...matched, accountId: pesos.id, matchedOn: matched.date, part: 'P' }]
    on('2027-12-10')
    const answer = stubApi(201, {}, balances, [null], () => Response.json(checks), null)
    const wrapper = mountView()
    await flushPromises()
    const working = answer.getMockImplementation()!
    answer.mockImplementation((url, init) =>
      String(url) === '/api/settings' ? Promise.reject(new Error('offline')) : working(url, init),
    )

    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()

    expect(wrapper.get('[data-testid="bank-row-P"] .status').classes()).toContain('ok')
    wrapper.unmount()
  })

  it('shows the balances without waiting for the settings', async () => {
    const answer = stubApi()
    const working = answer.getMockImplementation()!
    answer.mockImplementation((url, init) =>
      String(url) === '/api/settings' ? new Promise<Response>(() => {}) : working(url, init),
    )
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text().replace(/\s/g, ' ')).toContain('AR$ 1.245.300,50')
  })

  it('shows a failed check on the figures it affects', async () => {
    const failed = { ...check, bankMinor: 0, appMinor: 5, matchedOn: null }
    const flags = async (part: string | null, accountId: string) => {
      stubApi(201, {}, balances, [null], () => Response.json([{ ...failed, accountId, part }]))
      const wrapper = mountView()
      await flushPromises()
      return ['common-total', 'balance-mine', 'balance-hers'].map((name) =>
        wrapper
          .get(`[data-testid="${name}"]`)
          .findAll('[data-testid="bank-flag"]')
          .map((flag) => flag.text()),
      )
    }
    const flag = 'No coincidía con el banco el 29/12'

    // The common pesos belong to both; dollars only to their owner.
    expect(await flags('P', pesos.id)).toEqual([[flag], [], [flag]])
    expect(await flags('C', carlos.id)).toEqual([[], [flag], []])
    expect(await flags('D', carlos.id)).toEqual([[], [], [flag]])
    expect(await flags(null, galicia.id)).toEqual([[], [], []])
  })

  it('warns when the debt is larger than the part of who owes it', async () => {
    const people = balances.people.map((row) =>
      row.currency === 'ARS'
        ? { ...row, minor: row.person === 'C' ? 128_230_050 : -3_700_000 }
        : row,
    )
    stubApi(201, {}, { ...balances, people })
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.get('[data-testid="debt-over-ARS"]').text()).toBe(
      'La deuda es mayor que la parte de Daniela: tu saldo es más de lo que hay en el banco.',
    )

    person.value = 'D'
    const theirs = mountView()
    await flushPromises()
    expect(theirs.get('[data-testid="debt-over-ARS"]').text()).toContain(
      'es mayor que tu parte: el saldo de Carlos es más',
    )
    person.value = undefined
  })

  it('checks each of my accounts, told apart by currency', async () => {
    const mine = (
      ['Galicia:ARS', 'Galicia:USD', 'MercadoPago:ARS', 'MercadoPago:USD'] as const
    ).map((name, index) => ({
      id: `00000000-0000-4000-8000-00000000060${index}`,
      code: `C:${name}`,
      owner: 'C',
      currency: name.slice(-3),
      // Empty in the app, which is what a check may put right.
      minor: 0,
    }))
    stubApi(201, {}, { ...balances, accounts: mine })
    const wrapper = mountView()
    await flushPromises()

    const card = wrapper.get('[data-testid="balance-outside"]')
    expect(card.findAll('.label').map((label) => label.text())).toEqual([
      'Galicia ARS',
      'Galicia USD',
      'Mercado Pago',
      'Mercado Pago USD',
    ])
    await wrapper.get('[data-testid="bank-row-C:Galicia:USD"] button').trigger('click')
    expect(wrapper.get('[role="dialog"]').text()).toContain('Verificar Galicia USD')
  })

  it('tells an account never checked from checks that cannot be read', async () => {
    stubApi()
    const never = mountView()
    await flushPromises()
    expect(never.get('[data-testid="bank-row-P"]').text()).toContain('Sin verificar todavía')
    expect(never.find('[aria-label="Hay una cuenta que no coincidía"]').exists()).toBe(false)

    stubApi(201, {}, balances, [null], () => new Response(null, { status: 500 }))
    const unread = mountView()
    await flushPromises()
    expect(unread.get('[data-testid="bank-row-P"]').text()).toContain(
      'No se pudo leer la última verificación',
    )
    expect(unread.find('[data-testid="balance-mine"]').exists()).toBe(true)
  })

  it('keeps the newest balances when an earlier load answers last', async () => {
    const loads: ((response: Response) => void)[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) =>
        String(url) === '/api/balances'
          ? new Promise<Response>((resolve) => loads.push(resolve))
          : Promise.resolve(Response.json([])),
      ),
    )
    const wrapper = mountView()
    await flushPromises()
    loads[0]?.(Response.json(balances))
    await flushPromises()
    await wrapper.get('[data-testid="bank-row-P"] button').trigger('click')
    const sheet = wrapper.getComponent(BankCheckSheet)
    sheet.vm.$emit('changed')
    sheet.vm.$emit('changed')
    await flushPromises()

    const pool = (minor: number) => ({ ...balances, pool: [{ currency: 'ARS', minor }] })
    loads[2]?.(Response.json(pool(200)))
    await flushPromises()
    loads[1]?.(Response.json(pool(100)))
    await flushPromises()
    expect(wrapper.get('[data-testid="bank-row-P"]').text()).toContain('2,00')
  })

  it('opens the check of the chosen account', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()
    await wrapper.get('[data-testid="bank-row-C"] button').trigger('click')

    const sheet = wrapper.get('[role="dialog"]').text().replace(/\s+/g, ' ')
    expect(sheet).toContain('Verificar USD de Carlos')
    expect(sheet).toContain('US$ 800,00')
  })

  it('labels each account outside the common money', async () => {
    const labelled = labelledCodes.map((code, index) => ({
      id: `00000000-0000-4000-8000-00000000070${index}`,
      code,
      owner: code.slice(0, 1) === 'X' ? 'C' : code.slice(0, 1),
      currency: 'ARS',
      minor: 1,
    }))
    vi.stubGlobal(
      'fetch',
      // A new one each time: a body can only be read once.
      vi.fn(() => Promise.resolve(Response.json({ ...balances, accounts: labelled }))),
    )
    const wrapper = mountView()
    await flushPromises()

    const rows = wrapper.findAll(
      '[data-testid="balance-outside"] .label, [data-testid="balance-outside"] .balance-row span',
    )
    expect(rows.map((row) => row.text())).toEqual([
      'Galicia ARS',
      'Mercado Pago',
      'USD de Carlos',
      'Cuenta por conciliar de Carlos',
      'X:Unknown:ARS',
    ])
    const theirs = wrapper.findAll('[data-testid="balance-outside-hers"] .balance-row span')
    expect(theirs.map((row) => row.text())).toEqual(['Galicia de Daniela', 'D:Other:ARS'])
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('shows her balance, debt and accounts from her side', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()
    const text = (testId: string) =>
      wrapper.get(`[data-testid="${testId}"]`).text().replace(/\s+/g, ' ')

    expect(text('balance-mine')).toContain('1.500,00')
    expect(text('balance-mine')).toContain('sin contar los de Carlos')
    expect(text('my-part')).toContain('574.330,25')
    expect(text('common-total')).toContain('1.245.300,50')
    expect(wrapper.get('[data-testid="balance-mine"]').classes()).toContain('person-d')
    expect(text('balance-hers')).toContain('USD que le guardás')
    expect(text('balance-hers')).toContain('670.970,25')
    expect(text('balance-main')).toContain('Le debés a Carlos')
    expect(wrapper.get('[data-testid="balance-main"] strong').classes()).toContain('negative')
    expect(wrapper.get('[data-testid="balance-main-sentence"]').classes()).toContain('down')
    expect(text('balance-outside')).toContain('Mi Galicia')
    expect(text('balance-outside')).not.toContain('Galicia de Carlos')
    expect(text('balance-outside-hers')).toContain('Cuentas de Carlos')
    expect(text('balance-outside-hers')).toContain('Galicia de Carlos')
  })

  it('leaves out the accounts whose balance is withheld', async () => {
    const accounts = balances.accounts.map((account) =>
      /^C:(Galicia|MercadoPago):/.test(account.code) ? { ...account, minor: null } : account,
    )
    stubApi(201, {}, { ...balances, accounts })
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="balance-outside-hers"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Galicia de Carlos')
    expect(wrapper.text()).toContain('Mi Galicia')
  })
})
