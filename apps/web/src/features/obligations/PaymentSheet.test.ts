import type { ObligationListItem } from '@finance-wolf/shared'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import type { Account } from '../../lib/api'
import PaymentSheet from './PaymentSheet.vue'

const item: ObligationListItem = {
  id: '00000000-0000-4000-8000-000000000600',
  period: '2026-12',
  dueDate: '2026-12-21',
  expectedMinor: 10_001,
  currency: 'ARS',
  responsible: 'C',
  allocationRule: 'shared',
  note: null,
  property: { code: 'cabana-sierra', name: 'Cabaña Sierra' },
  biller: { code: 'coopersive', name: 'Coopersive', portalUrl: null },
  label: 'Electricidad',
  reference: null,
  suggestedAllocation: { C: 5_001, D: 5_000 },
  status: 'open',
  resolution: null,
}

const account: Account = {
  id: '00000000-0000-4000-8000-000000000601',
  code: 'P:BancoNacion:ARS',
  kind: 'asset',
  owner: 'P',
  currency: 'ARS',
  archived: false,
}

function mountSheet(failed = false) {
  return mount(PaymentSheet, {
    attachTo: document.body,
    props: { item, accounts: [account], submitting: false, failed },
    global: { plugins: [createI18nInstance()] },
  })
}

describe('PaymentSheet', () => {
  it('emits the payment without calling the API', async () => {
    const wrapper = mountSheet()
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      fundingAccountId: account.id,
      amounts: [{ kind: 'principal', amountMinor: 10_001 }],
    })
    wrapper.unmount()
  })

  it('shows an error instead of emitting an invalid payment', async () => {
    const wrapper = mountSheet()
    await wrapper.get('[data-testid="pay-share-d"]').setValue('abc')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows the failure reported by the screen and takes focus', () => {
    const wrapper = mountSheet(true)

    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(document.activeElement).toBe(wrapper.get('[role="dialog"]').element)
    wrapper.unmount()
  })
})

describe('PaymentSheet for a rotation bill', () => {
  const galicia: Account = {
    ...account,
    id: '00000000-0000-4000-8000-000000000602',
    code: 'C:Galicia:ARS',
    owner: 'C',
  }
  const daniela: Account = {
    ...account,
    id: '00000000-0000-4000-8000-000000000603',
    code: 'D:Unreconciled:ARS',
    owner: 'D',
  }

  function mountRotation(changes: Partial<ObligationListItem> = {}) {
    const wrapper = mount(PaymentSheet, {
      attachTo: document.body,
      props: {
        item: {
          ...item,
          allocationRule: 'rotation',
          suggestedAllocation: { C: 10_001, D: 0 },
          ...changes,
        },
        accounts: [account, galicia, daniela],
        submitting: false,
        failed: false,
      },
      global: { plugins: [createI18nInstance()] },
    })
    const value = (testId: string) =>
      (wrapper.get(`[data-testid="${testId}"]`).element as HTMLInputElement).value
    const shares = () => [value('pay-share-c'), value('pay-share-d')]
    const payFrom = (chosen: Account) => wrapper.get(`input[value="${chosen.id}"]`).setValue(true)
    const turn = (next: string) => wrapper.get('[data-testid="pay-turn"]').setValue(next)
    return { wrapper, shares, payFrom, turn }
  }

  it('splits by the paying account', async () => {
    const { wrapper, shares, payFrom } = mountRotation()
    expect(shares()).toEqual(['50,01', '50,00'])

    await payFrom(daniela)
    expect(shares()).toEqual(['100,01', '0,00'])
    expect(wrapper.get('[data-testid="pay-effect"]').text()).toContain(
      'Es el turno de Carlos y pagó Daniela.',
    )

    await payFrom(account)
    expect(shares()).toEqual(['50,01', '50,00'])
    wrapper.unmount()
  })

  it('changes or drops the turn for this payment', async () => {
    const { wrapper, shares, payFrom, turn } = mountRotation()
    await payFrom(galicia)

    await turn('D')
    expect(shares()).toEqual(['0,00', '100,01'])
    await turn('none')
    expect(shares()).toEqual(['50,01', '50,00'])
    wrapper.unmount()
  })

  it('follows the typed amounts when the bill has no expected one', async () => {
    const { wrapper, shares } = mountRotation({ expectedMinor: null, suggestedAllocation: null })

    await wrapper.get('[data-testid="pay-principal"]').setValue('100')
    await wrapper.get('[data-testid="pay-interest"]').setValue('1')
    expect(shares()).toEqual(['50,50', '50,50'])
    wrapper.unmount()
  })

  it('keeps an edited share until the turn changes', async () => {
    const { wrapper, shares, payFrom, turn } = mountRotation()

    await wrapper.get('[data-testid="pay-share-c"]').setValue('30')
    await payFrom(galicia)
    expect(shares()).toEqual(['30', '50,00'])

    await turn('D')
    expect(shares()).toEqual(['0,00', '100,01'])
    wrapper.unmount()
  })

  it('leaves other rules alone', async () => {
    const { wrapper, shares, payFrom } = mountRotation({
      allocationRule: 'shared',
      suggestedAllocation: { C: 5_001, D: 5_000 },
    })

    await payFrom(galicia)
    expect(shares()).toEqual(['50,01', '50,00'])
    expect(wrapper.find('[data-testid="pay-turn"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('date', () => {
  afterEach(() => vi.useRealTimers())

  it('offers no day after today, also once the day has changed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T15:00:00Z'))
    const wrapper = mountSheet()
    const date = wrapper.get('[data-testid="pay-date"]')
    const max = () => (date.element as HTMLInputElement).max
    expect(max()).toBe('2026-12-29')

    vi.setSystemTime(new Date('2026-12-30T15:00:00Z'))
    await date.trigger('focus')

    expect(max()).toBe('2026-12-30')
    wrapper.unmount()
  })
})
