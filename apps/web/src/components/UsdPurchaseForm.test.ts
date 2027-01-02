import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../i18n'
import { person } from '../composables/useSession'
import type { Account } from '../lib/api'
import UsdPurchaseForm from './UsdPurchaseForm.vue'
import type { UsdPurchaseValues } from '../lib/quickAdd'
import { usdAccounts } from '../lib/usdFixtures'

function mountForm(accounts: Account[] = usdAccounts, initial?: UsdPurchaseValues) {
  const wrapper = mount(UsdPurchaseForm, {
    props: { accounts, initial, debt: { ARS: 0, USD: 0, EUR: 0 } },
    global: { plugins: [createI18nInstance()] },
  })
  const set = (testId: string, value: string) =>
    wrapper.get(`[data-testid="${testId}"]`).setValue(value)
  const text = (testId: string) => {
    const found = wrapper.find(`[data-testid="${testId}"]`)
    return found.exists() ? found.text().replace(/\s/g, ' ') : undefined
  }
  /** A purchase with all the pesos, the dollars half each. */
  const fill = async (ars = '53360', usd = '100') => {
    await choose('half')
    await set('usd-ars', ars)
    await set('usd-usd', usd)
    await set('usd-description', ' Dólares diciembre ')
  }
  /** All the pesos bought dollars, for that person or half each. */
  const choose = async (owner: string) => {
    await wrapper.get('[data-testid="usd-all"]').trigger('click')
    await wrapper.get(`[data-testid="usd-owner-${owner}"]`).trigger('click')
  }
  /** Dollars for Carlos out of a withdrawal. */
  const withdraw = async (withdrawn = '500000', usd = '200') => {
    await set('usd-usd', usd)
    await set('usd-withdrawn', withdrawn)
  }
  const value = (testId: string) =>
    wrapper.get<HTMLInputElement>(`[data-testid="${testId}"]`).element.value
  return { wrapper, set, text, fill, choose, withdraw, value }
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

  it('asks for the pesos paid first, then for the dollars', async () => {
    const { wrapper, choose } = mountForm()
    await choose('half')
    const fields = wrapper.findAll('.field').slice(0, 2)

    expect(fields.map((field) => field.get('span').text())).toEqual([
      'ARS pagados',
      'USD comprados',
    ])
    expect(fields.map((field) => field.get('input').attributes('data-testid'))).toEqual([
      'usd-ars',
      'usd-usd',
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

    await set('usd-withdrawn', '500000')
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
    await wrapper.get('[data-testid="usd-all"]').trigger('click')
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

    await choose('half')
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

describe('dollars for Carlos and the rest for Daniela', () => {
  const debtOf = (text: string | undefined) => text?.replace(/\s/g, ' ')

  it('is the first of two options and the one chosen', () => {
    const { wrapper } = mountForm()
    const options = wrapper.findAll('fieldset button')

    expect(options.map((option) => option.attributes('aria-pressed'))).toEqual(['true', 'false'])
    expect(options.map((option) => option.get('strong').text().replace(/\s+/g, ' '))).toEqual([
      'Transferencia ARS a D + compra USD para C',
      'Compra directa de USD, sin transferir ARS',
    ])
    expect(
      options[0]?.findAll('[role="img"]').map((token) => token.attributes('aria-label')),
    ).toEqual(['Daniela', 'Carlos'])
    expect(options[0]?.get('small').text()).toBe(
      'Van a su Galicia y con la mitad compra los dólares',
    )
    expect(wrapper.findAll('.field > label > span').map((label) => label.text())).toEqual([
      'ARS retirados de la cuenta común',
      'USD comprados',
      'ARS usados para comprar los USD',
      'Fecha',
      'Descripción',
    ])
  })

  it('reads the withdrawal, with half of it used', async () => {
    const { wrapper, withdraw, text } = mountForm()
    await withdraw()

    expect(wrapper.vm.read()).toMatchObject({
      owner: 'split',
      withdrawnMinor: 50_000_000,
      arsMinor: 25_000_000,
      usdMinor: 20_000,
      fxRate: '1250',
      danielaArsAccountId: account('D:Unreconciled:ARS'),
      carlosUsdAccountId: account('C:BancoNacion:USD:Carlos'),
    })
    expect(text('usd-rate')).toBe('Cotización: AR$ 1.250,00 por dólar')
    expect(text('usd-owner-split')).toContain('AR$ 250.000,00 y US$ 200,00')
    expect(debtOf(text('usd-effect'))).toBe('No cambia la deuda entre ustedes.')
  })

  it('follows half of the withdrawal until the pesos used are edited', async () => {
    const { set, value, withdraw, wrapper } = mountForm()
    await withdraw('100,01')
    // Carlos takes the odd centavo, so the debt stays as it was.
    expect(value('usd-used')).toBe('50,01')
    expect(wrapper.text()).toContain('La mitad de lo retirado')
    await set('usd-withdrawn', '500000')
    expect(value('usd-used')).toBe('250.000,00')

    await set('usd-used', '200000')
    await set('usd-withdrawn', '600000')
    expect(value('usd-used')).toBe('200.000')
    expect(wrapper.text()).not.toContain('La mitad de lo retirado')
  })

  it.each([
    ['C', '200000', 'La deuda de Daniela sube AR$ 50.000,00'],
    ['D', '200000', 'Tu deuda sube AR$ 50.000,00'],
    ['C', '300000', 'Tu deuda sube AR$ 50.000,00'],
    ['D', '300000', 'La deuda de Carlos sube AR$ 50.000,00'],
  ] as const)('tells %s what using %s does to the debt', async (viewer, used, message) => {
    person.value = viewer
    const { set, text, withdraw } = mountForm()
    await withdraw()
    await set('usd-used', used)

    expect(debtOf(text('usd-effect'))).toContain(message)
    person.value = undefined
  })

  it.each([
    ['500000', 'Tiene que ser menos que lo retirado.'],
    ['600000', 'Tiene que ser menos que lo retirado.'],
    ['', 'Escribí los pesos usados.'],
  ])('refuses "%s" used out of 500000', async (used, message) => {
    const { wrapper, set, text, withdraw } = mountForm()
    await withdraw()
    await set('usd-used', used)

    expect(wrapper.vm.read()).toBeUndefined()
    expect(text('usd-rate')).toBeUndefined()
    expect(wrapper.vm.showErrors()).toBe(true)
    await wrapper.vm.$nextTick()
    expect(wrapper.get('#purchase-used-error').text()).toBe(message)
  })

  it('asks for the pesos withdrawn', async () => {
    const { wrapper, withdraw } = mountForm()
    await withdraw('')
    wrapper.vm.showErrors()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('#purchase-withdrawn-error').text()).toBe('Escribí los pesos retirados.')
  })

  it("is blocked while Daniela's pesos have no account", () => {
    const without = usdAccounts.filter((candidate) => candidate.code !== 'D:Unreconciled:ARS')

    expect(mountForm(without).wrapper.vm.blocked).toBe(true)
  })
})

describe('all the pesos to dollars', () => {
  it('asks whose they are before the amounts, with nobody chosen', async () => {
    const { wrapper, choose } = mountForm()
    expect(wrapper.find('[data-testid="usd-owner-half"]').exists()).toBe(false)
    await wrapper.get('[data-testid="usd-all"]').trigger('click')

    const owners = wrapper.findAll('[data-testid^="usd-owner-"]').slice(1)
    expect(owners.map((owner) => owner.attributes('aria-pressed'))).toEqual(Array(3).fill('false'))
    expect(wrapper.get('[data-testid="usd-all"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="usd-usd"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="usd-withdrawn"]').exists()).toBe(false)

    await choose('carlos')
    expect(wrapper.find('[data-testid="usd-ars"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="usd-usd"]').exists()).toBe(true)
  })

  it('says that nobody was chosen, until someone is', async () => {
    const { wrapper, withdraw, choose, text } = mountForm()
    await withdraw()
    await wrapper.get('[data-testid="usd-all"]').trigger('click')

    expect(wrapper.vm.blocked).toBe(false)
    expect(wrapper.vm.read()).toBeUndefined()
    expect(text('usd-effect')).toBeUndefined()
    expect(wrapper.vm.showErrors()).toBe(true)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.field-error').map((error) => error.text())).toEqual([
      'Elegí para quién son.',
    ])
    expect(wrapper.get('[data-invalid]').attributes('aria-describedby')).toBe(
      'purchase-owner-error',
    )

    await choose('daniela')
    expect(wrapper.find('#purchase-owner-error').exists()).toBe(false)
  })

  it('keeps what was chosen and typed on each side', async () => {
    const { wrapper, choose, set, value, withdraw } = mountForm()
    await withdraw()
    await choose('daniela')
    await set('usd-ars', '90000')
    await wrapper.get('[data-testid="usd-owner-split"]').trigger('click')
    expect(value('usd-withdrawn')).toBe('500.000')

    await wrapper.get('[data-testid="usd-all"]').trigger('click')
    expect(wrapper.get('[data-testid="usd-owner-daniela"]').attributes('aria-pressed')).toBe('true')
    expect(value('usd-ars')).toContain('90.000')
  })
})

describe('correcting a purchase', () => {
  const accountsOf = {
    poolArsAccountId: account('P:BancoNacion:ARS'),
    carlosUsdAccountId: account('C:BancoNacion:USD:Carlos'),
    danielaUsdAccountId: account('D:BancoNacion:USD:Daniela'),
    fxArsAccountId: account('FX:ARS'),
    fxUsdAccountId: account('FX:USD'),
  }
  const base = { ...accountsOf, date: '2026-12-08', description: 'Para el viaje', usdMinor: 20_000 }
  const split = (arsMinor: number, fxRate: string): UsdPurchaseValues => ({
    ...base,
    owner: 'split',
    withdrawnMinor: 50_000_000,
    arsMinor,
    fxRate,
    danielaArsAccountId: account('D:Unreconciled:ARS'),
  })

  it.each(['half', 'carlos', 'daniela'] as const)('opens filled for %s', (owner) => {
    const initial = { ...base, owner, arsMinor: 25_000_000, fxRate: '1250' }
    const { wrapper, value } = mountForm(usdAccounts, initial)

    expect(wrapper.get(`[data-testid="usd-owner-${owner}"]`).attributes('aria-pressed')).toBe(
      'true',
    )
    expect(value('usd-ars')).toBe('250.000,00')
    expect(value('usd-usd')).toBe('200,00')
    expect(value('usd-date')).toBe('2026-12-08')
    expect(value('usd-description')).toBe('Para el viaje')
    expect(wrapper.vm.read()).toEqual(initial)
  })

  it('goes on following half of the withdrawal when half was used', async () => {
    const initial = split(25_000_000, '1250')
    const { wrapper, set, value } = mountForm(usdAccounts, initial)

    expect(value('usd-withdrawn')).toBe('500.000,00')
    expect(wrapper.text()).toContain('La mitad de lo retirado')
    expect(wrapper.vm.read()).toEqual(initial)
    await set('usd-withdrawn', '600000')
    expect(value('usd-used')).toBe('300.000,00')
  })

  it('keeps the pesos used when they were not half', async () => {
    const initial = split(20_000_000, '1000')
    const { wrapper, set, value } = mountForm(usdAccounts, initial)

    expect(wrapper.text()).not.toContain('La mitad de lo retirado')
    expect(wrapper.vm.read()).toEqual(initial)
    await set('usd-withdrawn', '600000')
    expect(value('usd-used')).toBe('200.000,00')
  })

  it('keeps the description when the date changes, and tells what changed', async () => {
    const { wrapper, set, value } = mountForm(usdAccounts, split(25_000_000, '1250'))
    const opened = wrapper.vm.snapshot()

    await set('usd-date', '2026-12-09')
    expect(value('usd-description')).toBe('Para el viaje')
    expect(wrapper.vm.snapshot()).not.toBe(opened)
    await set('usd-date', '2026-12-08')
    expect(wrapper.vm.snapshot()).toBe(opened)
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('names the owners from her side', async () => {
    const { wrapper } = mountForm()
    await wrapper.get('[data-testid="usd-all"]').trigger('click')
    const owners = wrapper.findAll('[data-testid^="usd-owner-"]')

    expect(
      owners
        .slice(1)
        .map((owner) => [
          owner.get('[role="img"]').attributes('aria-label'),
          owner.text().replace(/\s/g, ''),
        ]),
    ).toEqual([
      ['Daniela', 'D100%'],
      ['Carlos', 'C100%'],
      ['Mitad cada uno', 'CD50/50'],
    ])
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
