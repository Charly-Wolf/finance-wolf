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

function mountForm(props: { initial?: MovementValues; accounts?: Account[] } = {}) {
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
