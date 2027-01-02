import { tileName } from '../../components/tileName'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import QuickAddScreen from './QuickAddScreen.vue'
import { pickIn } from '../../components/pickerFake'
import MessageSheet from './MessageSheet.vue'
import AutoButton from './AutoButton.vue'
import AppIcon from '../../components/AppIcon.vue'
import { createI18nInstance } from '../../i18n'
import { forgetKeptSavers } from '../../lib/entrySaver'
import { usdAccounts } from '../../lib/usdFixtures'
import { euroDebt } from '../../lib/eurFixtures'

const accounts = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    code: 'P:Sierra:ARBA',
    kind: 'expense',
    owner: null,
    currency: 'ARS',
    archived: false,
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    code: 'P:BancoNacion:ARS',
    kind: 'asset',
    owner: 'P',
    currency: 'ARS',
    archived: false,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    code: 'C:Galicia:ARS',
    kind: 'asset',
    owner: 'C',
    currency: 'ARS',
    archived: false,
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    code: 'D:Unreconciled:ARS',
    kind: 'asset',
    owner: 'D',
    currency: 'ARS',
    archived: false,
  },
] as const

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

const noBalances = () => Response.json({}, { status: 500 })

const turnResponse = () => Response.json({ period: '2026-12', responsible: 'C' })

function stubApi(postStatus = 201, postBody: object = {}, listed: object[] = [...accounts]) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void init
    if (String(url) === '/api/accounts') return Promise.resolve(Response.json(listed))
    if (String(url) === '/api/balances') return Promise.resolve(noBalances())
    return Promise.resolve(Response.json(postBody, { status: postStatus }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function mountForm() {
  return mount(QuickAddScreen, { global: { plugins: [createI18nInstance()] } })
}

/** No category is chosen in advance: picks the one of the fixtures. */
async function chooseCategory(wrapper: ReturnType<typeof mountForm>) {
  const select = wrapper.find('[data-testid="quick-add-category"]')
  if (select.exists()) await pickIn(wrapper, 'quick-add-category', accounts[0].id)
}

afterEach(() => {
  forgetKeptSavers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('QuickAddScreen', () => {
  it('cannot save until the accounts have arrived', async () => {
    let deliver = () => {}
    const slow = new Promise<Response>((resolve) => {
      deliver = () => resolve(Response.json(accounts))
    })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) =>
        String(url) === '/api/accounts' ? slow : Promise.resolve(noBalances()),
      ),
    )
    const wrapper = mountForm()
    await flushPromises()
    const save = () => wrapper.get('[data-testid="quick-add-submit"]')

    expect(save().attributes('disabled')).toBeDefined()

    deliver()
    await flushPromises()
    expect(save().attributes('disabled')).toBeUndefined()
  })

  it('defaults the date to today in Buenos Aires', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T01:00:00Z'))
    stubApi()
    const wrapper = mountForm()
    await flushPromises()

    const date = wrapper.get('[data-testid="quick-add-date"]').element as HTMLInputElement
    expect(date.value).toBe('2026-12-28')
  })

  it('offers euros only while some are held or owed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(Response.json(url === '/api/balances' ? euroDebt : accounts)),
      ),
    )
    const wrapper = mountForm()
    await flushPromises()

    expect(wrapper.get('[aria-label="Moneda"]').text()).toContain('EUR')
  })

  it('submits a shared expense with integer minor units', async () => {
    const fetchMock = stubApi()
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('85000.25')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Arreglo techo Sierra')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([url]) => String(url) === '/api/transactions')
    expect(post).toBeDefined()
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      date: '2026-12-28',
      description: 'Arreglo techo Sierra',
      preset: 'shared',
      amountMinor: 8_500_025,
      currency: 'ARS',
      fundingAccountId: accounts[1].id,
      categoryAccountId: accounts[0].id,
    })
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('switches to pool-to-Daniela and uses pool and Daniela accounts', async () => {
    const fetchMock = stubApi()
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Transferencia')
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="kind-draw"]').trigger('click')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Transferencia')
    await wrapper.get('[data-testid="preset-pool-to-her"]').trigger('click')
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([url]) => String(url) === '/api/transactions')
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      preset: 'pool-to-her',
      poolAccountId: accounts[1].id,
      recipientAccountId: accounts[3].id,
    })
  })

  it('submits a shared income', async () => {
    const rent = {
      id: '00000000-0000-4000-8000-000000000005',
      code: 'P:Rent-Ezeiza2',
      kind: 'income',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const fetchMock = stubApi(201, {}, [...accounts, rent])
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="kind-income"]').trigger('click')
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('450000')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Alquiler diciembre')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(([url]) => String(url) === '/api/transactions')
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      preset: 'shared-income',
      amountMinor: 45_000_000,
      currency: 'ARS',
      receivingAccountId: accounts[1].id,
      incomeAccountId: rent.id,
    })
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('reports the date of what it saved', async () => {
    stubApi()
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('10')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Compra')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-11-30')
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.emitted('saved')).toEqual([['2026-11-30']])
  })

  it('has something typed once there is an amount or a description, on any tab', async () => {
    stubApi()
    const wrapper = mountForm()
    await flushPromises()
    const set = (testid: string, value: string) =>
      wrapper.get(`[data-testid="${testid}"]`).setValue(value)

    await set('quick-add-date', '2026-11-30')
    expect(wrapper.vm.dirty).toBe(false)
    await set('quick-add-amount', '10')
    expect(wrapper.vm.dirty).toBe(true)
    await set('quick-add-amount', '')
    expect(wrapper.vm.dirty).toBe(false)

    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    await set('usd-description', 'Dólares')
    await wrapper.get('[data-testid="kind-expense"]').trigger('click')
    expect(wrapper.vm.dirty).toBe(true)
  })

  it('shows an explicit API error without clearing the form', async () => {
    stubApi(400)
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('10')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Compra')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('No se pudo guardar el movimiento')
    expect(
      (wrapper.get('[data-testid="quick-add-amount"]').element as HTMLInputElement).value,
    ).toBe('10')
  })

  it('says when the date falls under the opening balances', async () => {
    stubApi(409, { error: { code: 'before_cutoff' } })
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('10')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Old entry')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('saldos iniciales')
  })

  it('reuses the transaction ID when retrying the same failed request', async () => {
    let attempts = 0
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      void init
      if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
      if (String(url).startsWith('/api/rotation')) return Promise.resolve(turnResponse())
      if (String(url) === '/api/balances') return Promise.resolve(noBalances())
      if (String(url) === '/api/opening') return Promise.resolve(Response.json({ opening: null }))
      // Reads are not tries to save.
      if (String(url).startsWith('/api/transactions?')) return Promise.resolve(Response.json([]))
      attempts += 1
      return Promise.resolve(Response.json({}, { status: attempts === 1 ? 503 : 201 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('10')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Reintento')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
    await flushPromises()

    const posts = fetchMock.mock.calls.filter(([url]) => String(url) === '/api/transactions')
    const first = JSON.parse(String(posts[0]?.[1]?.body)) as { id: string }
    const second = JSON.parse(String(posts[1]?.[1]?.body)) as { id: string }
    expect(first.id).toBe(second.id)
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  describe('when the answer to a save is lost', () => {
    /** Stores every entry; the first answer is lost, and `offline` stops the reads. */
    function stubServer(listed: object[] = [...accounts]) {
      const stored: { id: string; date: string }[] = []
      const state = { offline: false }
      let lost = true
      vi.stubGlobal(
        'fetch',
        vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
          const path = String(url)
          if (init?.method === 'POST') {
            const entry = JSON.parse(String(init.body)) as (typeof stored)[number]
            if (!stored.some(({ id }) => id === entry.id)) stored.push(entry)
            if (!lost) return Response.json({}, { status: 201 })
            lost = false
            throw new TypeError('answer lost')
          }
          if (path === '/api/accounts') return Response.json(listed)
          if (path === '/api/opening') return Response.json({ opening: null })
          if (path.startsWith('/api/rotation')) return turnResponse()
          if (!path.startsWith('/api/transactions') || state.offline) return noBalances()
          return Response.json(
            stored.map(({ id, date }) => ({
              id,
              date,
              kind: 'expense',
              description: 'Compra',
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
        }),
      )
      return { stored, state }
    }
    async function fill(values: Record<string, string>, kind?: string) {
      const wrapper = mountForm()
      await flushPromises()
      if (kind) await wrapper.get(`[data-testid="kind-${kind}"]`).trigger('click')
      const save = async (changes: Record<string, string>) => {
        for (const [testid, value] of Object.entries(changes)) {
          await wrapper.get(`[data-testid="${testid}"]`).setValue(value)
        }
        await chooseCategory(wrapper)
        await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
        await flushPromises()
      }
      await save(values)
      return { wrapper, save }
    }
    const expense = { 'quick-add-amount': '10', 'quick-add-description': 'Compra' }
    const purchase = { 'usd-withdrawn': '53360', 'usd-usd': '100' }

    it.each([
      ['an entry', expense, undefined, [...accounts]],
      ['a dollar purchase', purchase, 'usd', usdAccounts],
    ])('counts %s as saved', async (_, values, kind, listed) => {
      const { stored } = stubServer(listed as object[])
      const { wrapper } = await fill(values as Record<string, string>, kind)

      expect(stored).toHaveLength(1)
      expect(wrapper.emitted('saved')).toHaveLength(1)
    })

    it('says on the next visit that the entry was saved, and saves another one', async () => {
      const { stored, state } = stubServer()
      state.offline = true
      const first = await fill(expense)
      expect(first.wrapper.vm.unclear).toBe(true)
      first.wrapper.unmount()
      state.offline = false
      const { wrapper } = await fill(expense)

      expect(stored).toHaveLength(2)
      expect(wrapper.emitted('saved')).toHaveLength(1)
    })

    it('stops an entry typed again while the earlier one could not be looked for', async () => {
      const { stored, state } = stubServer()
      state.offline = true
      const first = await fill(expense)
      first.wrapper.unmount()
      const wrapper = mountForm()
      await flushPromises()
      state.offline = false
      await wrapper.get('[data-testid="quick-add-amount"]').setValue('11')
      await wrapper.get('[data-testid="quick-add-description"]').setValue('Compra')
      await chooseCategory(wrapper)
      const save = async () => {
        await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
        await flushPromises()
      }
      await save()
      expect(stored).toHaveLength(1)
      expect(wrapper.text()).toContain('El movimiento anterior sí se guardó')

      await save()
      expect(stored).toHaveLength(2)
    })

    it.each([
      ['entry', expense, { 'quick-add-amount': '20' }, undefined, [...accounts]],
      ['dollar purchase', purchase, { 'usd-usd': '200' }, 'usd', usdAccounts],
    ])('never adds a changed %s to the one saved', async (_, values, change, kind, listed) => {
      const { stored, state } = stubServer(listed as object[])
      state.offline = true
      const { wrapper, save } = await fill(values as Record<string, string>, kind)
      expect(wrapper.text()).toContain('No sabemos si se guardó')
      state.offline = false
      await save(change as Record<string, string>)
      await save({})

      expect(stored).toHaveLength(1)
      expect(wrapper.text()).toContain('El intento anterior sí se guardó')
      expect(wrapper.text()).toContain('corregilo en Movimientos')
      expect(wrapper.emitted('saved')).toBeUndefined()
    })
  })

  it('shows how the movement changes the debt once the amount is valid', async () => {
    const api = stubApi()
    const answer = api.getMockImplementation()!
    api.mockImplementation((url, init) =>
      String(url) === '/api/balances'
        ? Promise.resolve(Response.json(euroDebt))
        : answer(url, init),
    )
    const wrapper = mountForm()
    await flushPromises()
    const effect = () => wrapper.find('[data-testid="quick-add-effect"]')

    expect(effect().exists()).toBe(false)
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    expect(effect().text()).toContain('No cambia la deuda')

    await wrapper.get('[data-testid="preset-hers"]').trigger('click')
    await wrapper.get('input[type="radio"][value="' + accounts[2].id + '"]').setValue()
    expect(effect().text().replace(/\s/g, ' ')).toContain('La deuda de Daniela sube AR$ 100,00')
  })

  it('reads the debt again after a save, so the next change is worded against it', async () => {
    const api = stubApi()
    const wrapper = mountForm()
    await flushPromises()
    const reads = () => api.mock.calls.filter(([url]) => String(url) === '/api/balances').length
    const atStart = reads()

    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Compra')
    await chooseCategory(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(reads()).toBe(atStart + 1)
  })

  it('labels each funding account', async () => {
    const funding = labelledCodes.map((code, index) => ({
      id: `00000000-0000-4000-8000-00000000070${index}`,
      code,
      kind: 'asset',
      owner: 'C',
      currency: 'ARS',
      archived: false,
    }))
    vi.stubGlobal(
      'fetch',
      // A body is read once, and the screen also asks for the balances.
      vi.fn(() => Promise.resolve(Response.json(funding))),
    )
    const wrapper = mountForm()
    await flushPromises()

    expect(wrapper.findAll('label.option').map(tileName)).toEqual([
      'Mi Galicia',
      'Mi Mercado Pago',
      'USD de Carlos',
      'Cuenta común',
      'Galicia de Daniela',
      'D:Other:ARS',
      'X:Unknown:ARS',
    ])
  })
})

describe('QuickAddScreen buying dollars', () => {
  function stubUsdApi(...statuses: { status: number; body?: object }[]) {
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === '/api/accounts') {
        return Promise.resolve(Response.json([...accounts.slice(0, 1), ...usdAccounts]))
      }
      if (String(url) === '/api/balances') return Promise.resolve(noBalances())
      if (String(url).startsWith('/api/rotation')) return Promise.resolve(turnResponse())
      if (String(url) === '/api/balances') return Promise.resolve(noBalances())
      if (String(url) === '/api/opening') return Promise.resolve(Response.json({ opening: null }))
      // Nothing was stored by a failed save.
      if (init?.method !== 'POST') return Promise.resolve(Response.json([]))
      const { status, body } = statuses.shift() ?? { status: 201 }
      return Promise.resolve(Response.json(body ?? {}, { status }))
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  async function openDollars() {
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    const set = (testId: string, value: string) =>
      wrapper.get(`[data-testid="${testId}"]`).setValue(value)
    const fill = async () => {
      await wrapper.get('[data-testid="usd-all"]').trigger('click')
      await wrapper.get('[data-testid="usd-owner-half"]').trigger('click')
      await set('usd-ars', '53360')
      await set('usd-usd', '100')
      await set('usd-description', 'Dólares diciembre')
    }
    const submit = async () => {
      await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
      await flushPromises()
    }
    return { wrapper, set, fill, submit }
  }

  const posted = (fetchMock: ReturnType<typeof stubUsdApi>) =>
    fetchMock.mock.calls
      .filter(([url]) => String(url) === '/api/transactions')
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>)

  it('shows on each tab the icon that kind has in Movimientos, only as decoration', async () => {
    stubUsdApi()
    const { wrapper } = await openDollars()
    const tabs = wrapper.findAll('.kind button')

    expect(tabs.map((tab) => tab.text())).toEqual(['Gasto', 'Ingreso', 'Compra USD'])
    expect(tabs.map((tab) => tab.find('.icon, .drawing').exists())).toEqual(Array(3).fill(true))
    expect(tabs[2]!.get('img').attributes('alt')).toBe('')
  })

  it('names the tab after the purchase', async () => {
    stubUsdApi()
    const { wrapper } = await openDollars()

    expect(wrapper.get('[data-testid="kind-usd"]').text()).toBe('Compra USD')
  })

  it.each([
    ['half', 'usd-half', 'danielaUsdAccountId', 3],
    ['carlos', 'usd-carlos', 'carlosUsdAccountId', 2],
    ['daniela', 'usd-daniela', 'danielaUsdAccountId', 3],
  ])('records a %s purchase', async (owner, preset, field, index) => {
    const fetchMock = stubUsdApi()
    const { wrapper, fill, submit } = await openDollars()
    await fill()
    await wrapper.get(`[data-testid="usd-owner-${owner}"]`).trigger('click')
    await submit()

    expect(posted(fetchMock)[0]).toMatchObject({
      preset,
      arsMinor: 5_336_000,
      usdMinor: 10_000,
      poolArsAccountId: usdAccounts[0]!.id,
      [field]: usdAccounts[index]!.id,
      fxRate: '533.6',
      fxSource: 'Banco Nación',
    })
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('records dollars for Carlos out of a withdrawal', async () => {
    const fetchMock = stubUsdApi()
    const { wrapper, set, submit } = await openDollars()
    await set('usd-usd', '200')
    await set('usd-withdrawn', '500000')
    await submit()

    expect(posted(fetchMock)[0]).toMatchObject({
      preset: 'usd-carlos-rest-daniela',
      withdrawnMinor: 50_000_000,
      arsMinor: 25_000_000,
      usdMinor: 20_000,
      danielaArsAccountId: usdAccounts[6]!.id,
      fxRate: '1250',
    })
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('opens a transfer from a link in Gasto and Compra USD, as it has no tab', async () => {
    stubUsdApi()
    const wrapper = mountForm()
    await flushPromises()
    const link = () => wrapper.find('[data-testid="kind-draw"]')
    expect(link().text()).toBe('¿Transferiste ARS sin comprar USD?')
    await wrapper.get('[data-testid="kind-income"]').trigger('click')
    expect(link().exists()).toBe(false)
    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    await link().trigger('click')
    expect(wrapper.find('[data-testid="transfer-title"]').exists()).toBe(true)

    await wrapper.get('[data-testid="kind-expense"]').trigger('click')
    expect(wrapper.find('[data-testid="transfer-title"]').exists()).toBe(false)
    await link().trigger('click')
    expect(link().exists()).toBe(false)
    expect(wrapper.get('[data-testid="transfer-title"]').text()).toBe('Transferencia')
    const pressed = wrapper.findAll('.kind button').map((tab) => tab.attributes('aria-pressed'))
    expect(pressed).toEqual(['false', 'false', 'false'])

    await wrapper.get('[data-testid="kind-expense"]').trigger('click')
    expect(link().exists()).toBe(true)
  })

  it.each(['pool-to-me', 'pool-to-her'])('leads from a transfer (%s) to Compra USD', async (to) => {
    stubUsdApi()
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.get('[data-testid="kind-draw"]').trigger('click')
    await wrapper.get(`[data-testid="preset-${to}"]`).trigger('click')

    expect(wrapper.get('[data-testid="transfer-note"]').text()).toBe(
      'Solo si no se compraron USD. Si se compraron, usá Compra USD.',
    )
    await wrapper.get('[data-testid="go-to-usd"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="kind-usd"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="usd-owner-split"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="usd-withdrawn"]').exists()).toBe(true)
  })

  it('keeps what was typed on each side of the switch', async () => {
    stubUsdApi()
    const { wrapper, fill } = await openDollars()
    await fill()
    await wrapper.get('[data-testid="kind-expense"]').trigger('click')
    expect(wrapper.find('[data-testid="usd-ars"]').exists()).toBe(false)
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('12')
    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    expect((wrapper.get('[data-testid="usd-ars"]').element as HTMLInputElement).value).toBe(
      '53.360',
    )
    await wrapper.get('[data-testid="kind-income"]').trigger('click')
    await wrapper.get('[data-testid="kind-expense"]').trigger('click')
    expect(
      (wrapper.get('[data-testid="quick-add-amount"]').element as HTMLInputElement).value,
    ).toBe('12')
  })

  it('reuses the ID on a retry and names the cutoff error', async () => {
    const fetchMock = stubUsdApi(
      { status: 503 },
      { status: 409, body: { error: { code: 'before_cutoff' } } },
    )
    const { wrapper, fill, submit } = await openDollars()
    await fill()
    await submit()
    expect(wrapper.text()).toContain('No se pudo guardar el movimiento')
    await submit()

    expect(wrapper.text()).toContain('saldos iniciales')
    const [first, second] = posted(fetchMock)
    expect(first!.id).toBe(second!.id)
  })

  it('keeps the purchase ID when something else is saved before the retry', async () => {
    const fetchMock = stubUsdApi({ status: 503 })
    const { wrapper, set, fill, submit } = await openDollars()
    await fill()
    await submit()
    await wrapper.get('[data-testid="kind-expense"]').trigger('click')
    await set('quick-add-amount', '10')
    await set('quick-add-description', 'Compra')
    await chooseCategory(wrapper)
    await submit()
    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    await submit()

    const [failed, expense, retried] = posted(fetchMock)
    expect(expense!.preset).toBe('shared')
    expect(retried!.id).toBe(failed!.id)
  })

  it('does not change kind while saving', async () => {
    stubUsdApi()
    const { wrapper, fill } = await openDollars()
    await fill()
    await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')

    expect(wrapper.get('[data-testid="kind-expense"]').attributes('disabled')).toBeDefined()
    await flushPromises()
    expect(wrapper.get('[data-testid="kind-expense"]').attributes('disabled')).toBeUndefined()
  })

  it('cannot be saved while an account is missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(accounts)))
    const { wrapper } = await openDollars()

    expect(wrapper.get('[data-testid="quick-add-submit"]').attributes('disabled')).toBeDefined()
  })
})

describe('a movement dated on or before the opening', () => {
  const opening = { id: '00000000-0000-4000-8000-000000000099', date: '2026-12-28' }
  const corrected = { id: '00000000-0000-4000-8000-000000000098', date: '2026-12-28' }

  function stub(answers: { status: number; code?: string }[] = [], openings = [opening]) {
    let asked = 0
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url === '/api/accounts') return Promise.resolve(Response.json(accounts))
      if (url === '/api/balances') return Promise.resolve(noBalances())
      if (url === '/api/opening') {
        const current = openings[Math.min(asked++, openings.length - 1)]
        return Promise.resolve(Response.json({ opening: current }))
      }
      if (init?.method !== 'POST') return Promise.resolve(noBalances())
      const { status, code } = answers.shift() ?? { status: 201 }
      return Promise.resolve(Response.json({ error: { code } }, { status }))
    })
    vi.stubGlobal('fetch', fetchMock)
    return () =>
      fetchMock.mock.calls
        .filter(([, init]) => init?.method === 'POST')
        .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>)
  }

  async function fill(date: string) {
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Gas')
    await chooseCategory(wrapper)
    await wrapper.get('[data-testid="quick-add-date"]').setValue(date)
    const submit = async () => {
      await wrapper.get('[data-testid="quick-add-submit"]').trigger('submit')
      await flushPromises()
    }
    const answer = (value: 'included' | 'forgotten') =>
      wrapper.get(`[data-testid="before-opening-${value}"]`).trigger('click')
    const question = () => wrapper.find('[data-testid="before-opening"]')
    return { wrapper, submit, answer, question }
  }

  it('is not asked for a later date', async () => {
    const posts = stub()
    const { submit, question } = await fill('2026-12-29')

    expect(question().exists()).toBe(false)
    await submit()
    expect(posts()[0]).not.toHaveProperty('beforeOpening')
  })

  it.each(['2026-12-28', '2026-12-27'])('needs an answer for %s', async (date) => {
    const posts = stub()
    const { wrapper, question } = await fill(date)

    expect(question().text()).toContain('28 dic 2026')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(posts()).toHaveLength(0)
    expect(wrapper.text()).toContain('Elegí una de las dos opciones.')
  })

  it('sends an included one without the opening', async () => {
    const posts = stub()
    const { wrapper, submit, answer } = await fill('2026-12-27')
    await answer('included')
    expect(wrapper.text()).toContain('No cambia los saldos ni la deuda')
    await submit()

    expect(posts()[0]).toMatchObject({ beforeOpening: 'included' })
    expect(posts()[0]).not.toHaveProperty('openingId')
  })

  it('names the opening a forgotten one was missing from', async () => {
    const posts = stub()
    const { submit, answer } = await fill('2026-12-27')
    await answer('forgotten')
    await submit()

    expect(posts()[0]).toMatchObject({ beforeOpening: 'forgotten', openingId: opening.id })
  })

  it('asks again when the opening changed meanwhile', async () => {
    const posts = stub([{ status: 409, code: 'not_before_cutoff' }], [opening, corrected])
    const { wrapper, submit, answer } = await fill('2026-12-27')
    await answer('forgotten')
    await submit()

    expect(wrapper.text()).toContain('Los saldos iniciales cambiaron')
    await submit()
    expect(posts()).toHaveLength(1)

    await answer('forgotten')
    await submit()
    expect(posts()[1]).toMatchObject({ openingId: corrected.id })
    expect(posts()[1]!.id).not.toBe(posts()[0]!.id)
  })

  it('asks when the API says the date is covered and the opening was not known', async () => {
    stub([{ status: 409, code: 'before_cutoff' }], [{ ...opening, date: '2026-11-30' }, opening])
    const { wrapper, submit, question } = await fill('2026-12-27')
    expect(question().exists()).toBe(false)
    await submit()

    expect(question().exists()).toBe(true)
    expect(wrapper.text()).toContain('Respondé si ya estaba incluido')
  })

  it('says under the question that it needs an answer, with save enabled', async () => {
    const posts = stub()
    const { wrapper, submit, answer } = await fill('2026-12-27')
    const save = () => wrapper.get('[data-testid="quick-add-submit"]')

    expect(save().attributes('disabled')).toBeUndefined()
    await submit()
    expect(posts()).toHaveLength(0)
    expect(wrapper.get('[data-testid="before-opening"] .field-error').text()).toBe(
      'Elegí una de las dos opciones.',
    )

    await answer('included')
    expect(wrapper.find('.field-error').exists()).toBe(false)
  })

  it('asks for a dollar purchase too', async () => {
    stub()
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    await wrapper.get('[data-testid="usd-date"]').setValue('2026-12-27')

    expect(wrapper.find('[data-testid="before-opening"]').exists()).toBe(true)
  })

  it('asks for an income too', async () => {
    stub()
    const { wrapper, question } = await fill('2026-12-27')
    await wrapper.get('[data-testid="kind-income"]').trigger('click')

    expect(question().exists()).toBe(true)
  })
})

describe('QuickAddScreen save bar', () => {
  it('keeps the debt line with the save button, below the form', async () => {
    stubApi()
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')

    const bar = wrapper.get('.savebar')
    expect(bar.find('[data-testid="quick-add-effect"]').exists()).toBe(true)
    expect(bar.find('[data-testid="quick-add-submit"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="quick-add-effect"]')).toHaveLength(1)
  })

  it('names what is missing by field, without calling it a failed save', async () => {
    const fetchMock = stubApi()
    const wrapper = mountForm()
    await flushPromises()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Escribí el importe.')
    expect(wrapper.text()).not.toContain('No se pudo guardar el movimiento')
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0)
  })

  it.each([
    ['split', 'Escribí los pesos retirados.'],
    ['half', 'Escribí los pesos pagados.'],
  ])('names what a dollar purchase (%s) is missing', async (owner, pesos) => {
    stubApi(201, {}, usdAccounts)
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.get('[data-testid="kind-usd"]').trigger('click')
    if (owner !== 'split') await wrapper.get('[data-testid="usd-all"]').trigger('click')
    await wrapper.get(`[data-testid="usd-owner-${owner}"]`).trigger('click')

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.findAll('.field-error').map((error) => error.text())).toEqual([
      pesos,
      'Escribí los dólares comprados.',
    ])
  })
})

describe('QuickAddScreen, a possible duplicate', () => {
  const pool = accounts[1]
  const stored = {
    id: '00000000-0000-4000-8000-0000000000aa',
    date: '2027-03-01',
    kind: 'expense',
    description: 'ARBA de marzo',
    fxRate: null,
    fxSource: null,
    instanceId: null,
    reversesId: null,
    reversedById: null,
    beforeOpening: null,
    finalized: true,
    createdBy: 'D',
    createdAt: '2027-03-01T00:00:00Z',
    postings: [
      { accountId: accounts[0].id, amountMinor: 123_400, currency: 'ARS' },
      { accountId: pool.id, amountMinor: -123_400, currency: 'ARS' },
    ],
    allocations: [],
  }

  function stubEntries(entries: () => Response) {
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
      if (String(url) === '/api/balances') return Promise.resolve(noBalances())
      if (init?.method === 'POST') return Promise.resolve(Response.json({}, { status: 201 }))
      if (String(url).startsWith('/api/transactions?')) return Promise.resolve(entries())
      return Promise.resolve(Response.json({}, { status: 500 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST').length
    return { fetchMock, posts }
  }

  async function save() {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-02T15:00:00Z'))
    const wrapper = mountForm()
    await flushPromises()
    await wrapper.find('[data-testid="quick-add-amount"]').setValue('1234')
    await wrapper.find('[data-testid="quick-add-description"]').setValue('ARBA')
    await chooseCategory(wrapper)
    await wrapper.find(`input[type="radio"][value="${pool.id}"]`).setValue()
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    return wrapper
  }

  it('asks before saving, showing the entry it looks like', async () => {
    const { fetchMock, posts } = stubEntries(() => Response.json([stored]))
    const wrapper = await save()

    expect(posts()).toBe(0)
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toContain(
      '/api/transactions?from=2027-02-27&to=2027-03-05',
    )
    const sheet = wrapper.find('[role="dialog"]')
    expect(sheet.text()).toContain('¿Ya estaba cargado?')
    expect(sheet.text()).toContain('1 mar 2027 · Cuenta común')
    expect(sheet.text()).toContain('2 mar 2027')
  })

  it('stores nothing and keeps the form when it is the same one', async () => {
    const { posts } = stubEntries(() => Response.json([stored]))
    const wrapper = await save()

    await wrapper.find('[data-testid="duplicate-keep"]').trigger('click')

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(posts()).toBe(0)
    const amount = wrapper.find<HTMLInputElement>('[data-testid="quick-add-amount"]')
    expect(amount.element.value).not.toBe('')
    expect(wrapper.emitted('saved')).toBeUndefined()
  })

  it('saves it once when it is another one', async () => {
    const { posts } = stubEntries(() => Response.json([stored]))
    const wrapper = await save()

    await wrapper.find('[data-testid="duplicate-save"]').trigger('click')
    await flushPromises()

    expect(posts()).toBe(1)
    expect(wrapper.emitted('saved')).toEqual([['2027-03-02']])
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('saves as usual when the check fails', async () => {
    const { posts } = stubEntries(() => Response.json({}, { status: 500 }))
    const wrapper = await save()

    expect(posts()).toBe(1)
    expect(wrapper.emitted('saved')).toEqual([['2027-03-02']])
  })

  it('does not ask about the entry a retry of the same save stored', async () => {
    let sentId = ''
    let stores = false
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
      if (String(url) === '/api/balances') return Promise.resolve(noBalances())
      if (init?.method === 'POST') {
        sentId = (JSON.parse(String(init.body)) as { id: string }).id
        if (!stores) return Promise.reject(new TypeError('offline'))
        return Promise.resolve(Response.json({}, { status: 201 }))
      }
      // Nothing can be read until the connection is back.
      if (!stores) return Promise.reject(new TypeError('offline'))
      return Promise.resolve(Response.json([{ ...stored, id: sentId }]))
    })
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await save()
    stores = true

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.emitted('saved')).toEqual([['2027-03-02']])
  })

  it('locks the fields while it looks for a duplicate', async () => {
    const { fetchMock } = stubEntries(() => Response.json([]))
    const answer = fetchMock.getMockImplementation()!
    let deliver = () => {}
    fetchMock.mockImplementation((url, init) =>
      String(url).startsWith('/api/transactions?')
        ? new Promise<Response>((resolve) => (deliver = () => resolve(Response.json([]))))
        : answer(url, init),
    )
    const wrapper = await save()

    expect(wrapper.find('[data-testid="quick-add-fields"]').attributes('inert')).toBeDefined()
    deliver()
    await flushPromises()
    expect(wrapper.find('[data-testid="quick-add-fields"]').attributes('inert')).toBeUndefined()
  })

  it('does not ask again when an unanswered save is tried again', async () => {
    let back = false
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
      if (String(url) === '/api/balances') return Promise.resolve(noBalances())
      // The first look finds the similar entry; from the save on, nothing gets through for a while.
      const sent = fetchMock.mock.calls.some(([, options]) => options?.method === 'POST')
      if (!back && (init?.method === 'POST' || sent))
        return Promise.reject(new TypeError('offline'))
      return Promise.resolve(Response.json([stored]))
    })
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await save()
    await wrapper.find('[data-testid="duplicate-save"]').trigger('click')
    await flushPromises()

    back = true

    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })
})

describe('QuickAddScreen save bar', () => {
  const rect = (edges: Partial<DOMRect>) => () => edges as DOMRect

  it('holds the autocomplete button, which opens the message sheet', async () => {
    stubApi()
    const wrapper = mountForm()
    await flushPromises()

    const button = wrapper.get('.savebar [data-testid="open-message"]')
    expect(button.text()).toBe('Auto')
    expect(
      wrapper
        .getComponent(AutoButton)
        .findAllComponents(AppIcon)
        .map((icon) => icon.props('name')),
    ).toEqual(['stars', 'pencil', 'mic'])
    await button.trigger('click')
    expect(wrapper.findComponent(MessageSheet).exists()).toBe(true)
  })

  it('shows an arrow only while fields are left under the bar, and scrolls to them', async () => {
    stubApi()
    const wrapper = mountForm()
    await flushPromises()
    const fields = wrapper.get('[data-testid="quick-add-fields"]').element
    const bar = wrapper.get('.savebar').element
    const scrollBy = vi.fn()
    wrapper.element.scrollBy = scrollBy
    bar.getBoundingClientRect = rect({ top: 600 })

    fields.getBoundingClientRect = rect({ bottom: 590 })
    window.dispatchEvent(new Event('scroll'))
    await flushPromises()
    expect(wrapper.find('[data-testid="more-below"]').exists()).toBe(false)

    fields.getBoundingClientRect = rect({ bottom: 800 })
    window.dispatchEvent(new Event('scroll'))
    await flushPromises()
    const arrow = wrapper.get('[data-testid="more-below"]')
    expect(arrow.attributes('aria-label')).toBe('Ver lo que sigue abajo')
    expect(arrow.findComponent(AppIcon).props('name')).toBe('chevronsDown')
    await arrow.trigger('click')
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: 214 }))
  })
})
