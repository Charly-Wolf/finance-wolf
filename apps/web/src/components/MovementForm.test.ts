import { tileName } from './tileName'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../i18n'
import { person } from '../composables/useSession'
import type { Account } from '../lib/api'
import type { MovementValues } from '../lib/quickAdd'
import MovementForm from './MovementForm.vue'
import { createIn, offeredIn, pickIn } from './pickerFake'

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`
const account = (number: number, code: string, extra: Partial<Account> = {}): Account => ({
  id: id(number),
  code,
  kind: 'asset',
  owner: 'P',
  currency: 'ARS',
  archived: false,
  ...extra,
})
const accounts: Account[] = [
  account(1, 'P:Sierra:ARBA', {
    kind: 'expense',
    owner: null,
    category: { name: 'ARBA', group: 'sierra', groupName: 'Sierra', icon: 'landmark', turns: true },
  }),
  account(2, 'P:Sierra:Water', {
    kind: 'expense',
    owner: null,
    category: { name: 'Agua', group: 'sierra', groupName: 'Sierra', icon: 'drop', turns: true },
  }),
  account(3, 'P:BancoNacion:ARS'),
  account(4, 'C:Galicia:ARS', { owner: 'C' }),
  account(5, 'C:MercadoPago:ARS', { owner: 'C' }),
  account(6, 'D:Unreconciled:ARS', { owner: 'D' }),
  account(7, 'P:BancoNacion:USD', { currency: 'USD' }),
]

const initial: MovementValues = {
  preset: 'shared',
  amountMinor: 123_450,
  currency: 'ARS',
  date: '2026-11-03',
  description: 'Agua',
  fundingAccountId: id(5),
  categoryAccountId: id(2),
}

function mountForm(
  props: { initial?: MovementValues | undefined; accounts?: Account[]; showEur?: boolean } = {},
) {
  const wrapper = mount(MovementForm, {
    props: { accounts, initial, debt: { ARS: 0, USD: 0, EUR: 0 }, ...props },
    global: { plugins: [createI18nInstance()] },
  })
  const read = () => (wrapper.vm as unknown as { read(): MovementValues | undefined }).read()
  return { wrapper, read }
}

// A new Sierra expense asks for the month's turn.
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json({ period: '2026-12', responsible: 'C' }))),
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('MovementForm when editing', () => {
  it('prefills every field, so reading it back changes nothing', () => {
    const { wrapper, read } = mountForm()

    const value = (testId: string) =>
      (wrapper.get(`[data-testid="${testId}"]`).element as HTMLInputElement).value
    expect(value('quick-add-amount')).toBe('1.234,50')
    expect(value('quick-add-date')).toBe('2026-11-03')
    expect(read()).toEqual(initial)
  })

  it('keeps the accounts that stay valid when the preset changes', async () => {
    const { wrapper, read } = mountForm()

    await wrapper.get('[data-testid="preset-mine"]').trigger('click')
    expect(read()).toEqual({ ...initial, preset: 'mine' })

    await wrapper.get('[data-testid="preset-pool-to-her"]').trigger('click')
    await flushPromises()
    expect(read()).toBeUndefined()
    expect(wrapper.findAll('input[type="radio"]:checked')).toHaveLength(0)

    await wrapper.get('[data-testid="preset-shared"]').trigger('click')
    expect(read()).toEqual(initial)
  })

  it('leaves an archived account blank until another is chosen', async () => {
    const archived = accounts.map((item) =>
      item.id === id(5) ? { ...item, archived: true } : item,
    )
    const { wrapper, read } = mountForm({ accounts: archived })

    expect(wrapper.text()).toContain('está archivada')
    expect(read()).toBeUndefined()

    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()
    expect(wrapper.text()).not.toContain('está archivada')
    expect(read()).toEqual({ ...initial, fundingAccountId: id(4) })

    // Blank for another reason: the archived account is no longer the problem.
    await wrapper.get('[data-testid="preset-pool-to-her"]').trigger('click')
    expect(wrapper.text()).not.toContain('está archivada')
  })
})

describe('MovementForm recording an income', () => {
  const withIncome = [
    ...accounts,
    account(8, 'P:Pension', {
      kind: 'income',
      owner: null,
      concept: { name: 'Pensión', icon: 'wallet' },
    }),
    account(9, 'P:Rent-Ezeiza2', {
      kind: 'income',
      owner: null,
      concept: { name: 'Alquiler Ezeiza', icon: 'house' },
    }),
  ]
  const inDollars = [
    ...withIncome,
    account(10, 'C:BancoNacion:USD:Carlos', { owner: 'C', currency: 'USD' }),
    account(11, 'P:Pension:USD', {
      kind: 'income',
      owner: null,
      currency: 'USD',
      concept: { name: 'Pensión', icon: 'wallet' },
    }),
    account(12, 'P:Rent-Ezeiza2:USD', {
      kind: 'income',
      owner: null,
      currency: 'USD',
      concept: { name: 'Alquiler Ezeiza', icon: 'house' },
    }),
  ]

  async function mountIncome() {
    const form = mountForm({ accounts: withIncome, initial: undefined })
    await form.wrapper.setProps({ kind: 'income' })
    await form.wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await form.wrapper.get('[data-testid="quick-add-description"]').setValue('Alquiler')
    return form
  }

  it('asks for the concept and where it landed, with rent into the pool preselected', async () => {
    const { wrapper, read } = await mountIncome()

    expect(read()).toMatchObject({
      preset: 'shared-income',
      amountMinor: 10_000,
      currency: 'ARS',
      receivingAccountId: id(3),
      incomeAccountId: id(9),
    })
    const concepts = offeredIn(wrapper, 'quick-add-concept')[0]!.options.map((item) => item.label)
    expect(concepts).toEqual(expect.arrayContaining(['Alquiler Ezeiza', 'Pensión']))
    expect(wrapper.text()).toContain('¿Dónde entró?')
    expect(wrapper.text()).toContain('Se reparte 50 / 50')
    expect(wrapper.find('[data-testid="preset-shared"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="quick-add-category"]').exists()).toBe(false)
  })

  it('shows the debt change for the receiving account', async () => {
    const { wrapper } = await mountIncome()
    const effect = () => wrapper.get('[data-testid="quick-add-effect"]').text().replace(/\s/g, ' ')

    expect(effect()).toContain('No cambia la deuda')
    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()
    expect(effect()).toContain('Tu deuda sube AR$ 50,00')
  })

  const pickCurrency = (wrapper: ReturnType<typeof mountForm>['wrapper'], code: string) =>
    wrapper
      .findAll('button')
      .find((button) => button.text() === code)!
      .trigger('click')

  it("records a dollar income into the viewer's dollars, keeping the concept", async () => {
    const { wrapper, read } = mountForm({ accounts: inDollars, initial: undefined })
    await wrapper.setProps({ kind: 'income' })
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1,01')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')
    await pickIn(wrapper, 'quick-add-concept', id(8))
    await pickCurrency(wrapper, 'USD')

    expect(read()).toMatchObject({
      currency: 'USD',
      amountMinor: 101,
      receivingAccountId: id(10),
      incomeAccountId: id(11),
    })
    expect(wrapper.text()).toContain('¿Quién recibió los dólares?')
  })

  it('leaves the expense choices alone while the income changes currency', async () => {
    const usdWater = account(13, 'P:Sierra:Water:USD', {
      kind: 'expense',
      owner: null,
      currency: 'USD',
      category: { name: 'Agua', group: 'sierra', groupName: 'Sierra', icon: 'drop', turns: true },
    })
    const { wrapper, read } = mountForm({
      accounts: [...inDollars, usdWater],
      initial: undefined,
    })
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')
    await pickIn(wrapper, 'quick-add-category', id(2))
    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()
    await flushPromises()

    await wrapper.setProps({ kind: 'income' })
    await pickCurrency(wrapper, 'USD')
    await pickCurrency(wrapper, 'ARS')
    await wrapper.setProps({ kind: 'expense' })
    expect(read()).toMatchObject({ categoryAccountId: id(2), fundingAccountId: id(4) })

    await wrapper.setProps({ kind: 'income' })
    await pickCurrency(wrapper, 'USD')
    await wrapper.setProps({ kind: 'expense' })
    await flushPromises()
    expect(read()).toMatchObject({ currency: 'USD', categoryAccountId: id(13) })
  })

  it('offers no euros for an income', async () => {
    const { wrapper } = mountForm({ accounts: inDollars, initial: undefined, showEur: true })
    await pickCurrency(wrapper, 'EUR')
    await wrapper.setProps({ kind: 'income' })

    const codes = wrapper.findAll('[aria-label="Moneda"] button').map((button) => button.text())
    expect(codes).toEqual(['ARS', 'USD'])
    expect(wrapper.get('[aria-label="Moneda"] [aria-pressed="true"]').text()).toBe('ARS')
  })

  it('goes back to the expense preset that was chosen', async () => {
    const { wrapper } = mountForm({ accounts: withIncome, initial: undefined })
    await wrapper.get('[data-testid="preset-hers"]').trigger('click')
    await wrapper.setProps({ kind: 'income' })
    await wrapper.setProps({ kind: 'expense' })

    expect(wrapper.get('[data-testid="preset-hers"]').attributes('aria-pressed')).toBe('true')
  })

  it('keeps what was chosen on each side when the kind is toggled', async () => {
    const { wrapper, read } = mountForm({ accounts: withIncome, initial: undefined })
    const income = (value: boolean) => wrapper.setProps({ kind: value ? 'income' : 'expense' })
    const pick = (accountId: string) =>
      wrapper.get(`input[type="radio"][value="${accountId}"]`).setValue()
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')
    await pickIn(wrapper, 'quick-add-category', id(2))
    await pick(id(5))
    await flushPromises()

    await income(true)
    await wrapper.get('[data-testid="quick-add-description"]').setValue('y')
    await pickIn(wrapper, 'quick-add-concept', id(8))
    await pick(id(4))

    await income(false)
    expect(read()).toMatchObject({ categoryAccountId: id(2), fundingAccountId: id(5) })
    await income(true)
    expect(read()).toMatchObject({ incomeAccountId: id(8), receivingAccountId: id(4) })
  })

  it('preselects the pool for an income whoever paid the last expense', async () => {
    const { wrapper, read } = mountForm({ accounts: withIncome, initial: undefined })
    await wrapper.get('[data-testid="preset-mine"]').trigger('click')
    await wrapper.setProps({ kind: 'income' })
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')

    expect(read()).toMatchObject({ receivingAccountId: id(3) })
  })

  it('keeps the kind of an entry being edited', async () => {
    const values: MovementValues = {
      preset: 'shared-income',
      amountMinor: 10_000,
      currency: 'ARS',
      date: '2026-11-03',
      description: 'Pensión',
      receivingAccountId: id(4),
      incomeAccountId: id(8),
    }
    const { wrapper, read } = mountForm({ accounts: withIncome, initial: values })

    await wrapper.setProps({ kind: 'expense' })
    expect(read()).toEqual(values)
  })
})

describe("MovementForm with Daniela's dollars", () => {
  it('tells her two accounts apart and preselects the bank', async () => {
    const wrapper = mount(MovementForm, {
      props: {
        accounts: [
          ...accounts,
          account(8, 'D:BancoNacion:USD:Daniela', { owner: 'D', currency: 'USD' }),
          account(9, 'D:Unreconciled:USD', { owner: 'D', currency: 'USD' }),
        ],
      },
      global: { plugins: [createI18nInstance()] },
    })
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'USD')!
      .trigger('click')
    const tiles = wrapper.findAll('label').filter((label) => label.find('[type="radio"]').exists())
    // The pool holds no dollars, so there is no "Cuenta común" and no fund to take from.
    expect(tiles.map(tileName)).toEqual(['Dólares de Daniela', 'Otros dólares de Daniela'])
    expect(tileName(tiles.find((tile) => tile.find('input:checked').exists())!)).toBe(
      'Dólares de Daniela',
    )
    expect(wrapper.find('[data-testid="preset-pool-to-me"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('¿Con los dólares de quién?')
  })

  it('pays a shared dollar expense from the dollars of whoever is looking', async () => {
    const wrapper = mount(MovementForm, {
      props: {
        accounts: [
          ...accounts,
          account(8, 'D:BancoNacion:USD:Daniela', { owner: 'D', currency: 'USD' }),
          account(9, 'C:BancoNacion:USD:Carlos', { owner: 'C', currency: 'USD' }),
        ],
      },
      global: { plugins: [createI18nInstance()] },
    })
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'USD')!
      .trigger('click')

    const tiles = wrapper.findAll('label').filter((label) => label.find('[type="radio"]').exists())
    expect(tiles.map(tileName)).toEqual(['Mis dólares', 'Dólares de Daniela'])
    expect(tiles[0]!.find('input:checked').exists()).toBe(true)

    // Saying for whom it was never changes who paid.
    await wrapper.get('[data-testid="preset-hers"]').trigger('click')
    expect((tiles[0]!.find('input').element as HTMLInputElement).checked).toBe(true)
  })
})

describe('MovementForm for a Sierra expense', () => {
  const household = account(8, 'C:Personal:Other', { kind: 'expense', owner: null })
  const all = [...accounts, household]

  function stubTurn(responsible: 'C' | 'D' | null = 'C', status = 200) {
    const fetchMock = vi.fn((url: string | URL | Request) => {
      const period = new URL(String(url), 'http://local').searchParams.get('period')
      return Promise.resolve(Response.json({ period, responsible }, { status }))
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  async function mountNew() {
    const { wrapper, read } = mountForm({ accounts: all, initial: undefined })
    await flushPromises()
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Agua')
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-12-10')
    await flushPromises()
    const payFrom = async (number: number) => {
      await wrapper.get(`input[value="${id(number)}"]`).setValue(true)
      await flushPromises()
    }
    const category = async (number: number) => {
      await pickIn(wrapper, 'quick-add-category', id(number))
      await flushPromises()
    }
    // No category is chosen in advance.
    await category(1)
    const tap = async (preset: string) => {
      await wrapper.get(`[data-testid="preset-${preset}"]`).trigger('click')
      await flushPromises()
    }
    const turn = async (next: string) => {
      await wrapper.get('[data-testid="quick-add-turn"]').setValue(next)
      await flushPromises()
    }
    return { wrapper, read, payFrom, category, tap, turn }
  }

  it('suggests the split from the paying account and the turn of that month', async () => {
    const fetchMock = stubTurn('D')
    const { wrapper, read, payFrom } = await mountNew()
    expect(fetchMock).toHaveBeenCalledWith('/api/rotation?period=2026-12', expect.anything())
    expect(read()).toMatchObject({ preset: 'shared', fundingAccountId: id(3) })

    await payFrom(4)
    expect(read()).toMatchObject({ preset: 'hers', fundingAccountId: id(4) })
    await payFrom(3)
    expect(read()).toMatchObject({ preset: 'shared' })
    wrapper.unmount()
  })

  it('changes or drops the turn for this movement', async () => {
    stubTurn('C')
    const { wrapper, read, payFrom, turn } = await mountNew()
    await payFrom(4)
    expect(read()).toMatchObject({ preset: 'mine' })

    await turn('D')
    expect(read()).toMatchObject({ preset: 'hers' })
    await turn('none')
    expect(read()).toMatchObject({ preset: 'shared' })
    // Picked by hand, the turn can still be put back.
    await turn('C')
    expect(read()).toMatchObject({ preset: 'mine' })
    wrapper.unmount()
  })

  it('shows the turn only while it changes the split, and says how', async () => {
    stubTurn('C')
    const { wrapper, payFrom, tap } = await mountNew()
    const turn = () => wrapper.find('[data-testid="quick-add-turn"]').exists()

    // From the common account it stays in halves.
    expect(turn()).toBe(false)
    await payFrom(6)
    expect(turn()).toBe(true)
    expect(wrapper.text()).toContain('Es tu turno: queda todo tuyo en vez de 50 / 50.')
    await payFrom(5)
    expect(wrapper.text()).toContain(
      'Es tu turno y pagaste de tu cuenta: queda todo tuyo en vez de 50 / 50.',
    )

    // A split picked by hand leaves the turn nothing to change.
    await tap('shared')
    expect(turn()).toBe(false)
    wrapper.unmount()
  })

  it('still suggests by turn after a choice made in a withdrawal', async () => {
    stubTurn('C')
    const { wrapper, read, payFrom, tap } = await mountNew()
    await wrapper.setProps({ kind: 'draw' })
    await tap('pool-to-her')
    await wrapper.setProps({ kind: 'expense' })
    await flushPromises()

    await payFrom(5)
    expect(read()).toMatchObject({ preset: 'mine' })
    wrapper.unmount()
  })

  it('shows the turn while saving waits for it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    )
    const { wrapper, read, payFrom } = await mountNew()
    await payFrom(5)

    expect(read()).toBeUndefined()
    expect(wrapper.find('[data-testid="quick-add-turn"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('says when the other one has the turn', async () => {
    stubTurn('D')
    const { wrapper, payFrom } = await mountNew()
    await payFrom(5)
    expect(wrapper.text()).toContain(
      'Es el turno de Daniela: queda todo de Daniela en vez de 50 / 50.',
    )
    wrapper.unmount()
  })

  it('stops suggesting once a split is picked, without touching the accounts', async () => {
    stubTurn('C')
    const { wrapper, read, payFrom, category, tap } = await mountNew()
    await category(2)
    await payFrom(5)

    await tap('shared')
    expect(read()).toMatchObject({
      preset: 'shared',
      categoryAccountId: id(2),
      fundingAccountId: id(5),
    })
    await payFrom(6)
    expect(read()).toMatchObject({ preset: 'shared' })
    wrapper.unmount()
  })

  it('keeps a split picked before choosing a Sierra category', async () => {
    stubTurn('C')
    const { wrapper, read, category, tap } = await mountNew()
    await category(8)
    await tap('hers')

    await category(2)
    expect(read()).toMatchObject({ preset: 'hers', categoryAccountId: id(2) })
    wrapper.unmount()
  })

  it('drops the suggested split when the turn of another month cannot be read', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) => {
        const period = new URL(String(url), 'http://local').searchParams.get('period')
        const status = period === '2027-01' ? 500 : 200
        return Promise.resolve(Response.json({ period, responsible: 'D' }, { status }))
      }),
    )
    // The next month has to be reachable: no day after today can be saved.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-15T12:00:00Z'))
    const { wrapper, read, payFrom } = await mountNew()
    await payFrom(4)
    expect(read()).toMatchObject({ preset: 'hers' })

    await wrapper.get('[data-testid="quick-add-date"]').setValue('2027-01-10')
    await flushPromises()
    expect(read()).toMatchObject({ preset: 'shared', fundingAccountId: id(4) })
    expect(wrapper.text()).toContain('No se pudo leer el turno')
    wrapper.unmount()
    vi.useRealTimers()
  })

  it('suggests nothing outside Sierra and restores the split on leaving it', async () => {
    stubTurn('C')
    const { wrapper, read, payFrom, category } = await mountNew()
    await payFrom(4)
    expect(read()).toMatchObject({ preset: 'mine' })

    await category(8)
    expect(read()).toMatchObject({ preset: 'shared' })
    expect(wrapper.find('[data-testid="quick-add-turn"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('says the turn could not be read and suggests nothing from it', async () => {
    stubTurn(null, 500)
    const { wrapper, read, payFrom } = await mountNew()

    await payFrom(4)
    expect(read()).toMatchObject({ preset: 'shared' })
    expect(wrapper.text()).toContain('No se pudo leer el turno')
    wrapper.unmount()
  })

  it('does not suggest on a saved entry', async () => {
    const fetchMock = stubTurn('D')
    const { wrapper, read } = mountForm()
    await flushPromises()

    expect(read()).toEqual(initial)
    expect(wrapper.find('[data-testid="quick-add-turn"]').exists()).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('MovementForm suggested description', () => {
  const travel = account(20, 'Expense:Travel', {
    kind: 'expense',
    owner: null,
    category: { name: 'Viajes', group: 'other', icon: 'plane', turns: false },
  })
  async function mountNew() {
    const { wrapper } = mountForm({ accounts: [...accounts, travel], initial: undefined })
    const field = wrapper.get<HTMLInputElement>('[data-testid="quick-add-description"]')
    const choose = async (number: number) => {
      await pickIn(wrapper, 'quick-add-category', id(number))
    }
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-03-04')
    return { wrapper, field, choose }
  }

  it('follows the category and the date while nothing is typed', async () => {
    const { wrapper, field, choose } = await mountNew()

    await choose(2)
    expect(field.element.value).toBe('Agua Sierra 03/26')
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2026-02-28')
    expect(field.element.value).toBe('Agua Sierra 02/26')
    await choose(20)
    expect(field.element.value).toBe('')
    // A suggestion alone is nothing to lose.
    expect(wrapper.emitted('dirty')).toBeUndefined()
  })

  it('keeps what was typed, and suggests again on the next choice once emptied', async () => {
    const { field, choose } = await mountNew()

    await field.setValue('Bomba de agua')
    await choose(2)
    expect(field.element.value).toBe('Bomba de agua')
    // Left empty while it is being rewritten.
    await field.setValue('')
    expect(field.element.value).toBe('')
    await choose(1)
    expect(field.element.value).toBe('ARBA Sierra 2026')
  })
})

describe('MovementForm categories by who uses them', () => {
  const used = (number: number, name: string, usedBy: 'C' | 'D' | null) =>
    account(number, `Expense:${number}`, {
      kind: 'expense',
      owner: null,
      category: { name, group: 'x', groupName: 'Varios', icon: 'more', turns: false, usedBy },
    })
  const all = [
    ...accounts.filter((item) => item.kind === 'asset'),
    used(30, 'Mía', 'C'),
    used(31, 'Suya', 'D'),
    used(32, 'Nuestra', null),
  ]
  const offered = (initialValues?: MovementValues) =>
    offeredIn(mountForm({ accounts: all, initial: initialValues }).wrapper, 'quick-add-category')
      .find((group) => group.name === 'Varios')!
      .options.map((option) => option.label)

  it('offers the viewer theirs and the shared ones', () => {
    person.value = 'C'
    expect(offered()).toEqual(['Mía', 'Nuestra'])
  })

  it('keeps the category of an entry being corrected', () => {
    person.value = 'C'
    expect(offered({ ...initial, categoryAccountId: id(31) })).toEqual(['Mía', 'Nuestra', 'Suya'])
  })
})

describe('MovementForm categories', () => {
  const category = (
    number: number,
    name: string,
    group: 'sierra' | 'ezeiza' | 'other',
    currency: 'ARS' | 'USD',
    turns = false,
  ) =>
    account(number, `Expense:${number}`, {
      kind: 'expense',
      owner: null,
      currency,
      category: {
        name,
        group,
        groupName: { sierra: 'Sierra', ezeiza: 'Ezeiza', other: 'Otros' }[group],
        groupOrder: { sierra: 1, ezeiza: 2, other: 3 }[group],
        icon: 'more',
        turns,
      },
    })
  const all: Account[] = [
    ...accounts.filter((item) => item.kind === 'asset'),
    category(20, 'ARBA', 'ezeiza', 'ARS'),
    category(21, 'Viajes', 'other', 'ARS'),
    category(22, 'ARBA', 'sierra', 'ARS'),
    category(23, 'Viajes', 'other', 'USD'),
    category(24, 'ARBA', 'ezeiza', 'USD'),
  ]
  const select = (wrapper: ReturnType<typeof mountForm>['wrapper']) =>
    wrapper.get('[data-testid="quick-add-category"]')

  it('groups them by name, telling apart a name used twice', () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined })

    const groups = offeredIn(wrapper, 'quick-add-category').map((group) => [
      group.name,
      ...group.options.map((option) => option.label),
    ])

    expect(groups).toEqual([
      ['Sierra', 'ARBA · Sierra'],
      ['Ezeiza', 'ARBA · Ezeiza'],
      ['Otros', 'Viajes'],
    ])
  })

  it('keeps the category when the currency changes', async () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined })
    await pickIn(wrapper, 'quick-add-category', id(21))

    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'USD')!
      .trigger('click')

    expect((select(wrapper).element as HTMLButtonElement).value).toBe(id(23))
  })

  it('keeps the category through a currency that has none', async () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined, showEur: true })
    const currency = (code: string) =>
      wrapper
        .findAll('button')
        .find((button) => button.text() === code)!
        .trigger('click')
    await pickIn(wrapper, 'quick-add-category', id(20))

    await currency('EUR')
    await currency('USD')

    expect((select(wrapper).element as HTMLButtonElement).value).toBe(id(24))
  })

  it('asks for the turn only where the category is paid by turns', async () => {
    const byTurns = category(25, 'Gas', 'other', 'ARS', true)
    const { wrapper, read } = mountForm({ accounts: [...all, byTurns], initial: undefined })
    const turn = () => wrapper.find('[data-testid="quick-add-turn"]').exists()
    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()

    // A Sierra category without turns: the split stays in halves.
    await pickIn(wrapper, 'quick-add-category', id(22))
    await flushPromises()
    expect(turn()).toBe(false)
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Pasto')
    expect(read()).toMatchObject({ preset: 'shared', fundingAccountId: id(4) })

    await pickIn(wrapper, 'quick-add-category', id(25))
    await flushPromises()
    expect(turn()).toBe(true)
    expect(read()).toMatchObject({ preset: 'mine' })
  })
})

describe('MovementForm taking money from the common account', () => {
  async function mountDraw() {
    const form = mountForm({ initial: undefined })
    await form.wrapper.setProps({ kind: 'draw' })
    await form.wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await form.wrapper.get('[data-testid="quick-add-description"]').setValue('Para el mes')
    return form
  }

  it('asks only for whom and into which account', async () => {
    const { wrapper, read } = await mountDraw()

    expect(wrapper.find('[data-testid="quick-add-category"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="preset-shared"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="preset-pool-to-me"]').text()).toBe('Para míCarlos')
    const hers = wrapper.get('[data-testid="preset-pool-to-her"]')
    expect(hers.get('[role="img"]').attributes('aria-label')).toBe('Daniela')
    expect(hers.text().replace(/\s+/g, '')).toBe('ParaDDaniela')
    expect(wrapper.text()).toContain('¿A qué cuenta?')
    expect(wrapper.text()).toContain(
      'Pasa pesos de la cuenta común a una cuenta propia, por ejemplo mi Galicia o Deel.',
    )
    expect(read()).toMatchObject({ preset: 'pool-to-me', poolAccountId: id(3) })

    await wrapper.get('[data-testid="preset-pool-to-her"]').trigger('click')
    expect(read()).toMatchObject({ preset: 'pool-to-her', recipientAccountId: id(6) })
  })

  it('keeps each kind its own description', async () => {
    const { wrapper } = await mountDraw()
    const description = () =>
      (wrapper.get('[data-testid="quick-add-description"]').element as HTMLInputElement).value

    await wrapper.setProps({ kind: 'expense' })
    expect(description()).toBe('')
    await wrapper.setProps({ kind: 'draw' })
    expect(description()).toBe('Para el mes')
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('names each one, herself first', () => {
    const { wrapper } = mountForm({ initial: undefined })
    const presets = wrapper.findAll('[data-testid^="preset-"]')

    expect(
      presets.map((preset) => [
        preset.get('[role="img"]').attributes('aria-label'),
        preset.text().replace(/\s/g, ''),
      ]),
    ).toEqual([
      ['Daniela', 'D100%'],
      ['Carlos', 'C100%'],
      ['Compartido', 'CD50/50'],
    ])
  })
})

describe('MovementForm currencies', () => {
  const offered = (wrapper: ReturnType<typeof mountForm>['wrapper']) =>
    wrapper.findAll('[aria-label="Moneda"] button').map((button) => button.text())

  it('leaves euros out while there are none', () => {
    const { wrapper } = mountForm({ initial: undefined })

    expect(offered(wrapper)).toEqual(['ARS', 'USD'])
  })

  it('offers euros while some are held or owed', () => {
    const { wrapper } = mountForm({ initial: undefined, showEur: true })

    expect(offered(wrapper)).toEqual(['ARS', 'USD', 'EUR'])
  })

  it('keeps euros when editing an entry in euros', () => {
    const { wrapper } = mountForm({ initial: { ...initial, currency: 'EUR' } })

    expect(offered(wrapper)).toEqual(['ARS', 'USD', 'EUR'])
  })
})

describe('date', () => {
  afterEach(() => vi.useRealTimers())

  it('offers no day after today, also once the day has changed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T15:00:00Z'))
    const wrapper = mountForm().wrapper
    const date = wrapper.get('[data-testid="quick-add-date"]')
    const max = () => (date.element as HTMLInputElement).max
    expect(max()).toBe('2026-12-29')

    vi.setSystemTime(new Date('2026-12-30T15:00:00Z'))
    await date.trigger('focus')

    expect(max()).toBe('2026-12-30')
    wrapper.unmount()
  })
})

describe('MovementForm for a new expense', () => {
  const household = account(8, 'C:Personal:Other', {
    kind: 'expense',
    owner: null,
    category: { name: 'Otros', group: 'other', icon: 'more', turns: false },
  })
  const all = [
    ...accounts,
    household,
    account(9, 'C:Unreconciled:ARS', { owner: 'C' }),
    account(10, 'C:Unreconciled:EUR', { owner: 'C', currency: 'EUR' }),
    account(11, 'D:Unreconciled:EUR', { owner: 'D', currency: 'EUR' }),
  ]
  const chips = (wrapper: ReturnType<typeof mountForm>['wrapper']) =>
    wrapper.findAll('label').filter((label) => label.find('[type="radio"]').exists())
  const names = (wrapper: ReturnType<typeof mountForm>['wrapper']) => chips(wrapper).map(tileName)
  const checked = (wrapper: ReturnType<typeof mountForm>['wrapper']) =>
    tileName(chips(wrapper).find((chip) => chip.find('input:checked').exists())!)

  afterEach(() => {
    person.value = undefined
  })

  it('chooses no category in advance', async () => {
    const { wrapper, read } = mountForm({ accounts: all, initial: undefined })
    const category = wrapper.get('[data-testid="quick-add-category"]')
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')

    expect((category.element as HTMLButtonElement).value).toBe('')
    expect(read()).toBeUndefined()
    await pickIn(wrapper, 'quick-add-category', id(8))
    expect(read()).toMatchObject({ categoryAccountId: id(8) })
  })

  it('says what happens to the debt before a category is chosen', async () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined })
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="preset-hers"]').trigger('click')
    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()

    const effect = wrapper.get('[data-testid="quick-add-effect"]').text().replace(/\s/g, ' ')
    expect(effect).toContain('La deuda de Daniela sube AR$ 100,00')
  })

  it('keeps who paid whoever it was for', async () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined })

    await wrapper.get('[data-testid="preset-hers"]').trigger('click')
    expect(checked(wrapper)).toBe('Cuenta común')
    await wrapper.get('[data-testid="preset-mine"]').trigger('click')
    expect(checked(wrapper)).toBe('Cuenta común')
  })

  it('asks for the amount, what it was, for whom and then who paid', () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined })
    const html = wrapper.html()
    const order = [
      'quick-add-amount',
      'quick-add-description',
      'quick-add-category',
      'preset-shared',
      'quick-add-funding',
    ].map((mark) => html.indexOf(mark))

    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it("offers no placeholder account of Carlos's", () => {
    const { wrapper } = mountForm({ accounts: all, initial: undefined })

    expect(names(wrapper)).toEqual([
      'Cuenta común',
      'Mi Galicia',
      'Mi Mercado Pago',
      'Galicia de Daniela',
    ])
  })

  it('names the accounts as Daniela reads them', () => {
    person.value = 'D'
    const { wrapper } = mountForm({ accounts: all, initial: undefined })

    expect(names(wrapper)).toEqual([
      'Cuenta común',
      'Galicia de Carlos',
      'Mercado Pago de Carlos',
      'Mi Galicia',
    ])
  })

  it('offers the placeholder where it is the only account, preselecting the own one', async () => {
    person.value = 'D'
    const { wrapper } = mountForm({ accounts: all, initial: undefined, showEur: true })
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'EUR')!
      .trigger('click')

    expect(names(wrapper)).toEqual(['Euros de Carlos', 'Mis euros'])
    expect(checked(wrapper)).toBe('Mis euros')
  })

  it('keeps the placeholder on an entry that used it', () => {
    const { wrapper, read } = mountForm({
      accounts: all,
      initial: { ...initial, fundingAccountId: id(9) },
    })

    expect(checked(wrapper)).toBe('Sin conciliar')
    expect(read()).toMatchObject({ fundingAccountId: id(9) })
  })
})

describe('MovementForm with data missing', () => {
  type Exposed = { showErrors(): boolean }

  async function mountMissing() {
    const form = mountForm({ initial: undefined })
    const invalid = (form.wrapper.vm as unknown as Exposed).showErrors()
    await flushPromises()
    return { ...form, invalid }
  }
  const errors = (form: Awaited<ReturnType<typeof mountMissing>>) =>
    form.wrapper.findAll('.field-error').map((error) => error.text())

  it('says nothing before saving is tried', () => {
    const { wrapper } = mountForm({ initial: undefined })
    expect(wrapper.find('.field-error').exists()).toBe(false)
  })

  it('names each missing field, and drops the message once it is corrected', async () => {
    const form = await mountMissing()

    expect(form.invalid).toBe(true)
    expect(errors(form)).toEqual(['Escribí el importe.', 'Escribí qué fue.', 'Elegí la categoría.'])
    const amount = form.wrapper.get('[data-testid="quick-add-amount"]')
    expect(amount.attributes('aria-invalid')).toBe('true')

    await amount.setValue('100')
    await form.wrapper.get('[data-testid="quick-add-description"]').setValue('Luz')
    expect(errors(form)).toEqual(['Elegí la categoría.'])
    expect(amount.attributes('aria-invalid')).toBeUndefined()

    await pickIn(form.wrapper, 'quick-add-category', id(2))
    await flushPromises()
    expect(errors(form)).toEqual([])
  })

  it('refuses a day after today, naming the date', async () => {
    const { wrapper, read } = mountForm()
    await wrapper.get('[data-testid="quick-add-date"]').setValue('2999-01-01')

    expect(read()).toBeUndefined()
    ;(wrapper.vm as unknown as Exposed).showErrors()
    await flushPromises()
    expect(wrapper.get('.field-error').text()).toBe('La fecha no puede ser posterior a hoy.')
  })

  it('shows the debt line with the scale', async () => {
    const { wrapper } = mountForm()
    expect(wrapper.get('[data-testid="quick-add-effect"]').classes()).toContain('scale')
  })
})

describe('MovementForm after a refused save', () => {
  it('takes the user to the first field with a message', async () => {
    const wrapper = mount(MovementForm, {
      props: { accounts },
      global: { plugins: [createI18nInstance()] },
      attachTo: document.body,
    })
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('10')

    ;(wrapper.vm as unknown as { showErrors(): boolean }).showErrors()
    await flushPromises()

    expect(document.activeElement).toBe(
      wrapper.get('[data-testid="quick-add-description"]').element,
    )
    wrapper.unmount()
  })
})

describe('MovementForm creating a category or concept', () => {
  const concept = account(20, 'P:Income:pension', {
    kind: 'income',
    owner: null,
    concept: { name: 'Pensión', icon: 'wallet' },
  })
  const garden = account(30, 'Expense:garden', {
    kind: 'expense',
    owner: null,
    category: { name: 'Jardín', group: 'other', icon: 'more', turns: false },
  })
  const interest = account(31, 'P:Income:interest', {
    kind: 'income',
    owner: null,
    concept: { name: 'Intereses', icon: 'wallet' },
  })
  const all = [...accounts, concept]

  function stubApi(post = () => new Response(null, { status: 201 })) {
    const posted: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          posted.push(url)
          return Promise.resolve(post())
        }
        if (url === '/api/accounts') {
          return Promise.resolve(Response.json([...all, garden, interest]))
        }
        return Promise.resolve(Response.json({ period: '2026-12', responsible: 'C' }))
      }),
    )
    return posted
  }

  function mountNew(kind: 'expense' | 'income') {
    const wrapper = mount(MovementForm, {
      props: { accounts: all, kind },
      global: { plugins: [createI18nInstance()], stubs: { teleport: true } },
    })
    const read = () => (wrapper.vm as unknown as { read(): MovementValues | undefined }).read()
    return { wrapper, read }
  }

  type Wrapper = ReturnType<typeof mountNew>['wrapper']
  const select = (wrapper: Wrapper, testId: string) =>
    wrapper.get<HTMLButtonElement>(`[data-testid="${testId}"]`)

  async function createNamed(wrapper: Wrapper, name: string) {
    await wrapper.get('[data-testid="category-name"]').setValue(name)
    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()
  }

  it('creates a category and chooses it, keeping what was typed', async () => {
    const posted = stubApi()
    const { wrapper, read } = mountNew('expense')
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('100')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('Pasto')
    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()

    await createIn(wrapper, 'quick-add-category')
    await createNamed(wrapper, 'Jardín')

    expect(posted).toEqual(['/api/categories'])
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(select(wrapper, 'quick-add-category').element.value).toBe(id(30))
    expect(read()).toMatchObject({
      amountMinor: 10_000,
      description: 'Pasto',
      fundingAccountId: id(4),
      categoryAccountId: id(30),
    })
  })

  it('starts the new category with the name that was searched', async () => {
    stubApi()
    const { wrapper } = mountNew('expense')

    await createIn(wrapper, 'quick-add-category', 'Peaje')

    const name = wrapper.get<HTMLInputElement>('[data-testid="category-name"]')
    expect(name.element.value).toBe('Peaje')
  })

  it('creates an income concept and chooses it', async () => {
    const posted = stubApi()
    const { wrapper } = mountNew('income')

    await createIn(wrapper, 'quick-add-concept')
    await createNamed(wrapper, 'Intereses')

    expect(posted).toEqual(['/api/income-concepts'])
    expect(select(wrapper, 'quick-add-concept').element.value).toBe(id(31))
  })

  it('keeps the earlier choice when the sheet is closed', async () => {
    stubApi()
    const { wrapper } = mountNew('expense')
    await pickIn(wrapper, 'quick-add-category', id(2))

    await createIn(wrapper, 'quick-add-category')
    expect(select(wrapper, 'quick-add-category').element.value).toBe(id(2))
    await wrapper.get('[role="dialog"] .close').trigger('click')

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(select(wrapper, 'quick-add-category').element.value).toBe(id(2))
  })

  it('stays open and says why when the name is taken', async () => {
    stubApi(() => Response.json({ error: { code: 'duplicate_name' } }, { status: 409 }))
    const { wrapper } = mountNew('expense')

    await createIn(wrapper, 'quick-add-category')
    await createNamed(wrapper, 'Agua')

    expect(wrapper.get('[role="alert"]').text()).not.toBe('')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
  })

  it('does not offer a new category in euros', async () => {
    const euros = account(40, 'C:Cash:EUR', { owner: 'C', currency: 'EUR' })
    stubApi()
    const wrapper = mount(MovementForm, {
      props: { accounts: [...all, euros], showEur: true },
      global: { plugins: [createI18nInstance()] },
    })
    await wrapper.findAll('.segmented button')[2]!.trigger('click')

    expect(wrapper.find('option[value="new"]').exists()).toBe(false)
  })
})
