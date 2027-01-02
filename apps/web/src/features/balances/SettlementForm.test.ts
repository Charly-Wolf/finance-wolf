import { tileName } from '../../components/tileName'
import type { BalancesResponse } from '@finance-wolf/shared'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import SettlementForm from './SettlementForm.vue'

import { person } from '../../composables/useSession'
const accounts: BalancesResponse['accounts'] = [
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
]

function mountForm(failed = false) {
  return mount(SettlementForm, {
    props: { currency: 'ARS', iouMinor: -5_000, accounts, submitting: false, failed },
    global: { plugins: [createI18nInstance()] },
  })
}

/** The other one's account is never chosen beforehand. */
const chooseOther = (wrapper: ReturnType<typeof mountForm>, account = 1) =>
  wrapper.get(`input[value="${accounts[account]?.id}"]`).setValue()

const poolAccount = {
  id: '00000000-0000-4000-8000-000000000301',
  code: 'P:BancoNacion:ARS',
  owner: 'P' as const,
  currency: 'ARS' as const,
  minor: 100_000,
}

describe('settling from the common account', () => {
  async function mountPool() {
    const wrapper = mountForm()
    await wrapper.setProps({ accounts: [...accounts, poolAccount] })
    await wrapper.get('input[value="pool"]').setValue()
    return wrapper
  }

  it('takes out twice the debt, into the account of whoever is owed', async () => {
    const wrapper = await mountPool()
    await chooseOther(wrapper)
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-28')

    expect(wrapper.get('[data-testid="settlement-effect"]').text()).toContain('quedan al día')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      amountMinor: 10_000,
      poolAccountId: poolAccount.id,
    })
  })

  it('says the debt goes down by half, and names the limit', async () => {
    const wrapper = await mountPool()
    const text = () => wrapper.text().replace(/\s+/g, ' ')
    await wrapper.get('input.amount').setValue('40')

    expect(text()).toContain('Como mucho AR$ 100,00.')
    expect(text()).toContain('La deuda baja AR$ 20,00.')

    await wrapper.get('input.amount').setValue('100.01')
    expect(text()).toContain('Como mucho AR$ 100,00, el doble de la deuda.')
    expect(wrapper.get('[data-testid="settlement-submit"]').attributes('disabled')).toBeDefined()
  })

  it('is offered only in pesos: the common account holds no dollars', async () => {
    const wrapper = mountForm()
    await wrapper.setProps({
      currency: 'USD',
      accounts: [{ ...poolAccount, code: 'P:BancoNacion:USD:Shared', currency: 'USD' }],
    })

    expect(wrapper.find('input[value="pool"]').exists()).toBe(false)
  })

  it('is not offered without a common account in that currency', () => {
    expect(mountForm().find('input[value="pool"]').exists()).toBe(false)
  })
})

describe('SettlementForm', () => {
  it.each([
    [true, 1],
    [false, 2],
  ])("offers Carlos's unreconciled account only without another one (%s)", async (other, count) => {
    const unreconciled = { ...accounts[0]!, id: 'u', code: 'C:Unreconciled:ARS' }
    const wrapper = mountForm()
    const own = other ? [accounts[0]!] : [{ ...unreconciled, id: 'v' }]
    await wrapper.setProps({ accounts: [...own, unreconciled, accounts[1]!] })

    expect(wrapper.findAll('input[name="settlement-C"]')).toHaveLength(count)
  })

  it('asks for the account of the other one', async () => {
    const wrapper = mountForm()
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('.field-error').text()).toBe('Elegí una cuenta.')
  })

  it('emits the settlement without calling the API', async () => {
    const wrapper = mountForm()
    await chooseOther(wrapper)
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-28')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      amountMinor: 5_000,
      currency: 'ARS',
      date: '2026-12-28',
      carlosAccountId: accounts[0]?.id,
      danielaAccountId: accounts[1]?.id,
      iouMinor: -5_000,
    })
  })

  it('shows the balance left after the payment', async () => {
    const wrapper = mountForm()
    await chooseOther(wrapper)
    const effect = () => wrapper.find('[data-testid="settlement-effect"]')

    expect(effect().text()).toContain('quedan al día')

    await wrapper.get('input[inputmode="decimal"]').setValue('20')
    expect(effect().text().replace(/\s/g, ' ')).toContain('Le quedás debiendo AR$ 30,00 a Daniela')

    await wrapper.get('input[inputmode="decimal"]').setValue('50.01')
    expect(effect().exists()).toBe(false)
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('Como mucho AR$ 50,00, que es la deuda.')
  })

  it('shows an error instead of emitting more than is owed', async () => {
    const wrapper = mountForm()
    await wrapper.get('input[inputmode="decimal"]').setValue('50.01')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('.field-error').exists()).toBe(true)
  })

  it('shows the failure reported by the screen and can be closed', async () => {
    const wrapper = mountForm(true)

    expect(wrapper.find('.error').exists()).toBe(true)
    await wrapper.get('button.close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it("does not preselect Daniela's account for Carlos", () => {
    const usd = (number: number, code: string, owner: 'C' | 'D') => ({
      id: `00000000-0000-4000-8000-00000000030${number}`,
      code,
      owner,
      currency: 'USD' as const,
      minor: 0,
    })
    const wrapper = mount(SettlementForm, {
      props: {
        currency: 'USD',
        iouMinor: 5_000,
        accounts: [
          usd(4, 'C:BancoNacion:USD:Carlos', 'C'),
          usd(5, 'D:BancoNacion:USD:Daniela', 'D'),
          usd(6, 'D:Unreconciled:USD', 'D'),
        ],
        submitting: false,
        failed: false,
      },
      global: { plugins: [createI18nInstance()] },
    })

    const checked = wrapper
      .findAll('label')
      .filter((label) => label.find('input[type="radio"]:checked').exists())
      .map(tileName)
    expect(checked).toEqual(['USD de Carlos'])
  })
})

describe('a date on or before the opening', () => {
  const opening = { id: '00000000-0000-4000-8000-000000000900', date: '2026-12-28' }

  async function mountDated(date: string) {
    const wrapper = mountForm()
    await wrapper.setProps({ opening })
    await wrapper.get('[data-testid="settlement-date"]').setValue(date)
    return wrapper
  }
  const question = '[data-testid="before-opening"]'
  const effect = '[data-testid="settlement-effect"]'
  const save = '[data-testid="settlement-submit"]'

  it('asks nothing about a later date', async () => {
    const wrapper = await mountDated('2026-12-29')

    expect(wrapper.find(question).exists()).toBe(false)
    expect(wrapper.get(save).attributes('disabled')).toBeUndefined()
  })

  it('says under the question that it needs an answer, with save enabled', async () => {
    const wrapper = await mountDated('2026-12-20')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.find(question).exists()).toBe(true)
    expect(wrapper.find(effect).exists()).toBe(false)
    expect(wrapper.get(save).attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('.field-error').text()).toBe('Elegí una de las dos opciones.')
  })

  it('says an included payment changes nothing and sends the answer', async () => {
    const wrapper = await mountDated('2026-12-28')
    await chooseOther(wrapper)
    await wrapper.get('[data-testid="before-opening-included"]').trigger('click')

    expect(wrapper.get(effect).text()).toContain('No cambia los saldos ni la deuda')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({ beforeOpening: 'included' })
    expect(wrapper.emitted('submit')?.[0]?.[0]).not.toHaveProperty('openingId')
  })

  it('shows what is left after a forgotten payment and names the opening', async () => {
    const wrapper = await mountDated('2026-12-20')
    await chooseOther(wrapper)
    await wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')

    expect(wrapper.get(effect).text()).toContain('quedan al día')
    await wrapper.get('form').trigger('submit')
    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      beforeOpening: 'forgotten',
      openingId: opening.id,
    })
  })

  it('forgets the answer when the date changes', async () => {
    const wrapper = await mountDated('2026-12-20')
    await wrapper.get('[data-testid="before-opening-included"]').trigger('click')
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-21')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('says what is left in the second person', async () => {
    const wrapper = mountForm()
    await wrapper.get('input.amount').setValue('20')

    const effect = wrapper.get('[data-testid="settlement-effect"]').text().replace(/\s+/g, ' ')
    expect(effect).toMatch(/Carlos te queda debiendo AR\$ 30,00/)
    expect(wrapper.find('input[aria-label="Galicia de Carlos"]').exists()).toBe(true)
  })
})

describe('date', () => {
  afterEach(() => vi.useRealTimers())

  it('offers no day after today, also once the day has changed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T15:00:00Z'))
    const wrapper = mountForm()
    const date = wrapper.get('[data-testid="settlement-date"]')
    const max = () => (date.element as HTMLInputElement).max
    expect(max()).toBe('2026-12-29')

    vi.setSystemTime(new Date('2026-12-30T15:00:00Z'))
    await date.trigger('focus')

    expect(max()).toBe('2026-12-30')
    wrapper.unmount()
  })
})
