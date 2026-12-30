import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { person } from '../../composables/useSession'
import type { Account } from '../../lib/api'
import UsdPurchaseForm from './UsdPurchaseForm.vue'
import { usdAccounts } from '../../lib/usdFixtures'

function mountForm(accounts: Account[] = usdAccounts) {
  const wrapper = mount(UsdPurchaseForm, {
    props: { accounts, debt: { ARS: 0, USD: 0, EUR: 0 } },
    global: { plugins: [createI18nInstance()] },
  })
  const set = (testId: string, value: string) =>
    wrapper.get(`[data-testid="${testId}"]`).setValue(value)
  const text = (testId: string) => {
    const found = wrapper.find(`[data-testid="${testId}"]`)
    return found.exists() ? found.text().replace(/\s/g, ' ') : undefined
  }
  const fill = async (ars = '53360', usd = '100') => {
    await set('usd-ars', ars)
    await set('usd-usd', usd)
    await set('usd-description', ' Dólares diciembre ')
  }
  const choose = (owner: string) =>
    wrapper.get(`[data-testid="usd-owner-${owner}"]`).trigger('click')
  return { wrapper, set, text, fill, choose }
}

const account = (code: string) => usdAccounts.find((candidate) => candidate.code === code)!.id

afterEach(() => vi.useRealTimers())

describe('UsdPurchaseForm', () => {
  it('reads a shared purchase dated today, with the derived rate', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T01:00:00Z'))
    const { wrapper, fill } = mountForm()
    await fill()

    expect(wrapper.vm.read()).toEqual({
      date: '2026-12-28',
      description: 'Dólares diciembre',
      owner: 'half',
      arsMinor: 5_336_000,
      usdMinor: 10_000,
      poolArsAccountId: account('P:BancoNacion:ARS'),
      carlosUsdAccountId: account('C:BancoNacion:USD:Carlos'),
      danielaUsdAccountId: account('D:BancoNacion:USD:Daniela'),
      fxArsAccountId: account('FX:ARS'),
      fxUsdAccountId: account('FX:USD'),
      fxRate: '533.6',
    })
  })

  it.each([
    ['carlos', 'C:BancoNacion:USD:Carlos'],
    ['daniela', 'D:BancoNacion:USD:Daniela'],
  ])('puts the dollars for %s in that account', async (owner, code) => {
    const { wrapper, fill, choose } = mountForm()
    await fill()
    await choose(owner)

    expect(wrapper.vm.read()).toMatchObject({ owner, [`${owner}UsdAccountId`]: account(code) })
  })

  it('asks for the dollars first, then for the pesos paid', () => {
    const { wrapper } = mountForm()
    const fields = wrapper.findAll('label.field').slice(0, 2)

    expect(fields.map((field) => field.get('span').text())).toEqual([
      'USD comprados',
      'ARS pagados (con impuestos y comisiones)',
    ])
    expect(fields.map((field) => field.get('input').attributes('data-testid'))).toEqual([
      'usd-usd',
      'usd-ars',
    ])
  })

  it('suggests a description with the date', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T15:00:00Z'))
    const { wrapper, set } = mountForm()
    const shown = () =>
      wrapper.get<HTMLInputElement>('[data-testid="usd-description"]').element.value
    expect(shown()).toBe('Compra USD 29-12-2026')

    await set('usd-date', '2026-11-30')
    expect(shown()).toBe('Compra USD 30-11-2026')
    // A suggestion is nothing to lose by leaving.
    expect(wrapper.emitted('dirty')).toBeUndefined()

    await set('usd-ars', '53360')
    await set('usd-usd', '100')
    expect(wrapper.vm.read()).toMatchObject({ description: 'Compra USD 30-11-2026' })
  })

  it.each(['Para el viaje', ''])('keeps "%s" when the date changes', async (typed) => {
    const { wrapper, set } = mountForm()
    await set('usd-description', typed)
    await set('usd-date', '2026-11-30')

    expect(wrapper.get<HTMLInputElement>('[data-testid="usd-description"]').element.value).toBe(
      typed,
    )
  })

  it('shows the rate and how each choice changes the debt', async () => {
    const { text, fill, choose } = mountForm()
    expect(text('usd-rate')).toBeUndefined()
    expect(text('usd-effect')).toBeUndefined()

    await fill()
    expect(text('usd-rate')).toBe('Cotización: AR$ 533,60 por dólar')
    expect(text('usd-effect')?.replace(/\s/g, ' ')).toBe(
      'US$ 50,00 para cada uno. El saldo entre ustedes no cambia.',
    )

    await choose('carlos')
    expect(text('usd-effect')).toContain('Tu deuda sube AR$ 26.680,00')

    await choose('daniela')
    expect(text('usd-effect')).toContain('La deuda de Daniela sube AR$ 26.680,00')
  })

  it('says on the button how many dollars each one gets', async () => {
    const { wrapper, fill } = mountForm()
    const half = () =>
      wrapper.get('[data-testid="usd-owner-half"] small').text().replace(/\s/g, ' ')
    expect(half()).toBe('50 / 50')

    await fill('53360', '100')
    expect(half()).toBe('US$ 50,00 cada uno')

    // Carlos, then Daniela.
    await fill('53360', '100,01')
    expect(half()).toBe('US$ 50,01 y US$ 50,00')
  })

  it.each([
    ['', '100'],
    ['100', ''],
    ['0', '100'],
    ['100', '0'],
    ['1,000.50', '1'],
    ['100', 'abc'],
  ])('reads nothing for %s pesos and %s dollars', async (ars, usd) => {
    const { wrapper, text, fill } = mountForm()
    await fill(ars, usd)

    expect(wrapper.vm.read()).toBeUndefined()
    expect(text('usd-rate')).toBeUndefined()
  })

  it('reads nothing without a description', async () => {
    const { wrapper, fill, set } = mountForm()
    await fill()
    await set('usd-description', '  ')

    expect(wrapper.vm.read()).toBeUndefined()
  })

  it('is blocked, with a message, while an account is missing', async () => {
    const without = usdAccounts.filter((candidate) => candidate.code !== 'FX:USD')
    const { wrapper, fill } = mountForm(without)
    await fill()

    expect(wrapper.vm.blocked).toBe(true)
    expect(wrapper.vm.read()).toBeUndefined()
    expect(wrapper.text()).toContain('Falta una cuenta')
  })

  it('is blocked when the account for that person is archived', async () => {
    const archived = usdAccounts.map((candidate) =>
      candidate.code === 'D:BancoNacion:USD:Daniela' ? { ...candidate, archived: true } : candidate,
    )
    const { wrapper, choose } = mountForm(archived)

    expect(wrapper.vm.blocked).toBe(true)
    await choose('carlos')
    expect(wrapper.vm.blocked).toBe(false)
    await choose('daniela')
    expect(wrapper.vm.blocked).toBe(true)
  })

  it('says nothing about accounts while they are still loading', () => {
    const { wrapper } = mountForm([])

    expect(wrapper.vm.blocked).toBe(true)
    expect(wrapper.text()).not.toContain('Falta una cuenta')
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('names the owners from her side', () => {
    const { wrapper } = mountForm()
    const owners = wrapper.findAll('[data-testid^="usd-owner-"]')

    expect(owners.map((owner) => owner.attributes('data-testid'))).toEqual([
      'usd-owner-half',
      'usd-owner-daniela',
      'usd-owner-carlos',
    ])
    expect(owners[1]?.text()).toContain('Míos')
    expect(owners[2]?.text()).toContain('De Carlos')
  })
})

describe('date', () => {
  afterEach(() => vi.useRealTimers())

  it('offers no day after today, also once the day has changed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T15:00:00Z'))
    const wrapper = mountForm().wrapper
    const date = wrapper.get('[data-testid="usd-date"]')
    const max = () => (date.element as HTMLInputElement).max
    expect(max()).toBe('2026-12-29')

    vi.setSystemTime(new Date('2026-12-30T15:00:00Z'))
    await date.trigger('focus')

    expect(max()).toBe('2026-12-30')
    wrapper.unmount()
  })
})
