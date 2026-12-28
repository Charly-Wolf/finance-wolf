import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import type { Account } from '../lib/api'
import type { MovementValues } from '../lib/quickAdd'
import MovementForm from './MovementForm.vue'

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
  account(1, 'P:Sierra:ARBA', { kind: 'expense', owner: null }),
  account(2, 'P:Sierra:Water', { kind: 'expense', owner: null }),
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

function mountForm(props: { initial?: MovementValues | undefined; accounts?: Account[] } = {}) {
  const wrapper = mount(MovementForm, {
    props: { accounts, initial, ...props },
    global: { plugins: [createI18nInstance()] },
  })
  const read = () => (wrapper.vm as unknown as { read(): MovementValues | undefined }).read()
  return { wrapper, read }
}

describe('MovementForm when editing', () => {
  it('prefills every field, so reading it back changes nothing', () => {
    const { wrapper, read } = mountForm()

    const value = (testId: string) =>
      (wrapper.get(`[data-testid="${testId}"]`).element as HTMLInputElement).value
    expect(value('quick-add-amount')).toBe('1234.50')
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
    account(8, 'P:Pension', { kind: 'income', owner: null }),
    account(9, 'P:Rent-Ezeiza2', { kind: 'income', owner: null }),
  ]

  async function mountIncome() {
    const form = mountForm({ accounts: withIncome, initial: undefined })
    await form.wrapper.get('[data-testid="kind-income"]').trigger('click')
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
    expect(wrapper.text()).toContain('Alquiler Ezeiza')
    expect(wrapper.text()).toContain('Pensión')
    expect(wrapper.text()).toContain('¿Dónde entró?')
    expect(wrapper.text()).toContain('Se reparte 50 / 50')
    expect(wrapper.find('[data-testid="preset-shared"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="quick-add-category"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('USD')
  })

  it('shows the debt change for the receiving account', async () => {
    const { wrapper } = await mountIncome()
    const effect = () => wrapper.get('[data-testid="quick-add-effect"]').text().replace(/\s/g, ' ')

    expect(effect()).toContain('No cambia la deuda')
    await wrapper.get(`input[type="radio"][value="${id(4)}"]`).setValue()
    expect(effect()).toContain('Carlos le debe $ 50,00 más')
  })

  it('records an income in pesos even after picking another currency', async () => {
    const { wrapper, read } = mountForm({ accounts: withIncome, initial: undefined })
    await wrapper
      .findAll('button')
      .find((button) => button.text() === 'USD')!
      .trigger('click')
    await wrapper.get('[data-testid="kind-income"]').trigger('click')
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')

    expect(read()).toMatchObject({ currency: 'ARS', receivingAccountId: id(3) })
  })

  it('goes back to the expense preset that was chosen', async () => {
    const { wrapper } = mountForm({ accounts: withIncome, initial: undefined })
    await wrapper.get('[data-testid="preset-hers"]').trigger('click')
    await wrapper.get('[data-testid="kind-income"]').trigger('click')
    await wrapper.get('[data-testid="kind-expense"]').trigger('click')

    expect(wrapper.get('[data-testid="preset-hers"]').attributes('aria-pressed')).toBe('true')
  })

  it('keeps what was chosen on each side when the kind is toggled', async () => {
    const { wrapper, read } = mountForm({ accounts: withIncome, initial: undefined })
    const click = (testId: string) => wrapper.get(`[data-testid="${testId}"]`).trigger('click')
    const pick = (accountId: string) =>
      wrapper.get(`input[type="radio"][value="${accountId}"]`).setValue()
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')
    await wrapper.get('[data-testid="quick-add-category"]').setValue(id(2))
    await pick(id(5))

    await click('kind-income')
    await wrapper.get('[data-testid="quick-add-concept"]').setValue(id(8))
    await pick(id(4))

    await click('kind-expense')
    expect(read()).toMatchObject({ categoryAccountId: id(2), fundingAccountId: id(5) })
    await click('kind-income')
    expect(read()).toMatchObject({ incomeAccountId: id(8), receivingAccountId: id(4) })
  })

  it('preselects the pool for an income whoever paid the last expense', async () => {
    const { wrapper, read } = mountForm({ accounts: withIncome, initial: undefined })
    await wrapper.get('[data-testid="preset-mine"]').trigger('click')
    await wrapper.get('[data-testid="kind-income"]').trigger('click')
    await wrapper.get('[data-testid="quick-add-amount"]').setValue('1')
    await wrapper.get('[data-testid="quick-add-description"]').setValue('x')

    expect(read()).toMatchObject({ receivingAccountId: id(3) })
  })

  it('keeps the kind of an entry being edited', () => {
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

    expect(wrapper.find('[data-testid="kind-income"]').exists()).toBe(false)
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
    await wrapper.get('[data-testid="preset-hers"]').trigger('click')

    const tiles = wrapper.findAll('label').filter((label) => label.find('[type="radio"]').exists())
    expect(tiles.map((tile) => tile.text())).toEqual([
      'Cuenta común',
      'Banco Nación de Daniela',
      'Daniela',
    ])
    expect(tiles.find((tile) => tile.find('input:checked').exists())?.text()).toBe(
      'Banco Nación de Daniela',
    )
  })
})
