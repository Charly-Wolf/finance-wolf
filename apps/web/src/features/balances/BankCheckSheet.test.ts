import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MovementForm from '../../components/MovementForm.vue'
import { createI18nInstance } from '../../i18n'
import BankCheckSheet from './BankCheckSheet.vue'

const id = (number: number) => `00000000-0000-4000-8000-000000000${number}`
const pesos = {
  id: id(301),
  code: 'P:BancoNacion:ARS',
  owner: 'P' as const,
  currency: 'ARS' as const,
  minor: 100_000,
}
const dollars = (owner: 'C' | 'D') => ({
  id: id(owner === 'C' ? 304 : 305),
  code: owner === 'C' ? 'C:BancoNacion:USD:Carlos' : 'D:BancoNacion:USD:Daniela',
  owner,
  currency: 'USD' as const,
  minor: 80_000,
})
const category = { name: 'Gastos bancarios', group: 'other', icon: 'landmark', turns: false }
const concept = { name: 'Intereses Banco Nación', icon: 'landmark' }
const accounts = [
  ...[pesos, dollars('C'), dollars('D')].map((account) => ({
    ...account,
    kind: 'asset',
    archived: false,
  })),
  ...[
    { id: id(401), code: 'Expense:BankFees', kind: 'expense', currency: 'ARS', category },
    { id: id(402), code: 'Expense:BankFees:USD', kind: 'expense', currency: 'USD', category },
    { id: id(403), code: 'P:BankInterest', kind: 'income', currency: 'ARS', concept },
  ].map((account) => ({ ...account, owner: null, archived: false })),
]

type Options = {
  account?: typeof pesos | ReturnType<typeof dollars>
  /** The app's balance at each check; the last one stays. */
  app?: number[]
  accounts?: object[]
  /** Status and error code of each POST to `/api/transactions`; the last one stays. */
  saves?: [number, string?][]
  /** Which check, counted from 0, fails. */
  failedCheck?: number
  opening?: { id: string; date: string } | null
  /** The accounts never answer. */
  hang?: boolean
}

function open({ account = pesos, app = [100_000], failedCheck, ...options }: Options = {}) {
  const saves = options.saves ?? [[201]]
  let checks = 0
  let saved = 0
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    if (String(url) === '/api/accounts') {
      if (options.hang) return new Promise<Response>(() => undefined)
      return Promise.resolve(Response.json(options.accounts ?? accounts))
    }
    if (String(url) === '/api/opening') {
      return Promise.resolve(Response.json({ opening: options.opening ?? null }))
    }
    if (String(url).startsWith('/api/transactions?')) return Promise.resolve(Response.json([]))
    if (String(url) === '/api/transactions') {
      const [status, code] = saves[Math.min(saved++, saves.length - 1)]!
      return Promise.resolve(Response.json(code ? { error: { code } } : {}, { status }))
    }
    const number = checks++
    if (number === failedCheck) return Promise.reject(new Error('offline'))
    const appMinor = app[Math.min(number, app.length - 1)]
    const request = JSON.parse(String(init?.body)) as object
    return Promise.resolve(
      Response.json({ ...request, date: '2026-12-30', appMinor }, { status: 201 }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = mount(BankCheckSheet, {
    props: { account, title: 'Verificar' },
    global: { plugins: [createI18nInstance()] },
  })
  const text = () => wrapper.text().replace(/\s+/g, ' ')
  const submit = async () => {
    await wrapper.get('form').trigger('submit')
    await flushPromises()
  }
  const verify = async (figure: string) => {
    await wrapper.get('[data-testid="bank-check-amount"]').setValue(figure)
    await submit()
  }
  const sent = (url: string) =>
    fetchMock.mock.calls
      .filter(([called, init]) => String(called) === url && init?.method === 'POST')
      .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>)
  return { wrapper, text, submit, verify, sent }
}

afterEach(() => vi.unstubAllGlobals())

describe('BankCheckSheet', () => {
  it('shows what the app says and stores what the bank shows', async () => {
    const { wrapper, text, verify, sent } = open()
    expect(wrapper.get('.figure strong').text().replace(/\s+/g, ' ')).toBe('AR$ 1.000,00')
    await verify('1000')

    expect(sent('/api/bank-checks')).toEqual([
      { id: expect.any(String) as string, accountId: pesos.id, bankMinor: 100_000 },
    ])
    expect(text()).toContain('Coincide con el banco al 30/12/2026')
    expect(text()).not.toContain('Registrar la diferencia')
    expect(wrapper.emitted('changed')).toHaveLength(1)
  })

  it('accepts an empty account but not a blank figure', async () => {
    const { text, submit, verify, sent } = open()
    await submit()
    expect(text()).toContain('Escribe el saldo que muestra el banco.')
    expect(sent('/api/bank-checks')).toEqual([])

    await verify('0')
    expect(sent('/api/bank-checks')).toMatchObject([{ bankMinor: 0 }])
  })

  it.each([
    [
      'more pesos',
      pesos,
      '1010',
      { preset: 'shared-income', receivingAccountId: pesos.id, incomeAccountId: id(403) },
    ],
    [
      'fewer pesos',
      pesos,
      '990',
      { preset: 'shared', fundingAccountId: pesos.id, categoryAccountId: id(401) },
    ],
    [
      'fewer dollars of Carlos',
      dollars('C'),
      '790',
      { preset: 'mine', fundingAccountId: id(304), categoryAccountId: id(402) },
    ],
    [
      'fewer dollars of Daniela',
      dollars('D'),
      '790',
      { preset: 'hers', fundingAccountId: id(305), categoryAccountId: id(402) },
    ],
  ])('records %s and checks again', async (_, account, figure, expected) => {
    const bankMinor = Number(figure) * 100
    const { wrapper, text, submit, verify, sent } = open({
      account,
      app: [account.minor, bankMinor],
    })
    await verify(figure)
    expect(text()).toContain('No se cambió nada.')
    expect(sent('/api/transactions')).toEqual([])

    await submit()
    expect(text()).toContain('No cambia la deuda entre ustedes.')
    expect(sent('/api/transactions')).toEqual([])
    await submit()

    expect(sent('/api/transactions')).toEqual([
      {
        id: expect.any(String) as string,
        date: '2026-12-30',
        description: 'Diferencia con el banco',
        amountMinor: 1_000,
        currency: account.currency,
        ...expected,
      },
    ])
    const checks = sent('/api/bank-checks')
    expect(checks.map((check) => check.bankMinor)).toEqual([bankMinor, bankMinor])
    expect(checks[0]?.id).not.toBe(checks[1]?.id)
    expect(text()).toContain('Coincide con el banco al 30/12/2026')
    expect(wrapper.emitted('changed')).toHaveLength(2)
  })

  it('only shows the difference when someone has more dollars', async () => {
    const { wrapper, text, verify } = open({ account: dollars('D'), app: [80_000] })
    await verify('805')

    expect(text()).toContain('En el banco hay US$ 5,00 más. No se cambió nada.')
    expect(text()).toContain('Revisa si falta anotar un movimiento.')
    expect(wrapper.find('[data-testid="bank-check-submit"]').exists()).toBe(false)
  })

  it('asks for a category when the one for bank fees is archived', async () => {
    const archived = accounts.map((account) =>
      account.code === 'Expense:BankFees' ? { ...account, archived: true } : account,
    )
    const { text, submit, verify, sent } = open({ accounts: archived })
    await verify('990')
    await submit()
    await submit()

    expect(text()).toContain('Elige la categoría.')
    expect(sent('/api/transactions')).toEqual([])
  })

  it('keeps the ID when a failed movement is saved again', async () => {
    const { text, submit, verify, sent } = open({ saves: [[500], [201]], app: [100_000, 99_000] })
    await verify('990')
    await submit()
    await submit()
    expect(text()).toContain('No se pudo guardar el movimiento')

    await submit()
    const [first, second] = sent('/api/transactions')
    expect(second).toEqual(first)
    expect(text()).toContain('Coincide con el banco')
  })

  it('never offers the movement again when only the second check failed', async () => {
    const { wrapper, text, submit, verify, sent } = open({
      failedCheck: 1,
      app: [100_000, 0, 99_000],
    })
    await verify('990')
    await submit()
    await submit()

    expect(text()).toContain('El movimiento se guardó')
    expect(wrapper.findComponent(MovementForm).exists()).toBe(false)
    const input = wrapper.get('[data-testid="bank-check-amount"]').element as HTMLInputElement
    expect(input.value).toBe('990,00')
    expect(wrapper.emitted('changed')).toHaveLength(2)

    await submit()
    expect(text()).toContain('Coincide con el banco')
    expect(sent('/api/transactions')).toHaveLength(1)
  })

  it('says when the check could not be saved and retries the same one', async () => {
    const { wrapper, text, submit, verify, sent } = open({ failedCheck: 0 })
    await verify('1000')
    expect(text()).toContain('No se pudo guardar la verificación')
    expect(wrapper.emitted('changed')).toBeUndefined()

    await submit()
    const [first, second] = sent('/api/bank-checks')
    expect(second).toEqual(first)
  })

  it('asks about the opening when it is dated that day', async () => {
    const opening = { id: id(901), date: '2026-12-30' }
    const { wrapper, submit, verify, sent } = open({ opening })
    await verify('990')
    await submit()
    const button = wrapper.get('[data-testid="bank-check-submit"]')
    expect(button.attributes('disabled')).toBeUndefined()
    await submit()
    expect(sent('/api/transactions')).toEqual([])
    expect(wrapper.get('.field-error').text()).toBe('Elige una de las dos opciones.')

    await wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')
    await submit()
    expect(sent('/api/transactions')).toMatchObject([
      { beforeOpening: 'forgotten', openingId: opening.id },
    ])
  })

  it('can be left while it only reads', async () => {
    const { wrapper, submit, verify } = open({ hang: true })
    await verify('990')
    await submit()
    expect(wrapper.get('[data-testid="bank-check-submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('form').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('stays open while something is being saved', async () => {
    const { wrapper } = open()
    await wrapper.get('[data-testid="bank-check-amount"]').setValue('1000')
    void wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toBeUndefined()

    await flushPromises()
    await wrapper.get('form').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
