import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { person as signedIn } from '../composables/useSession'
import { createI18nInstance } from '../i18n'
import type { PersonPart } from '../lib/personAmounts'
import BalanceSum from './BalanceSum.vue'

function lines(viewer: 'C' | 'D', part: Partial<PersonPart>) {
  signedIn.value = viewer
  const whole = { person: 'C', currency: 'ARS', minor: 0, poolMinor: 0, ownMinor: 0, ...part }
  const wrapper = mount(BalanceSum, {
    props: { part: whole as PersonPart },
    global: { plugins: [createI18nInstance()] },
  })
  return wrapper.findAll('.sum > div').map((line) => line.text().replace(/\s/g, ' '))
}

afterEach(() => {
  signedIn.value = undefined
})

describe('BalanceSum', () => {
  const half = 'Mitad de la cuenta comúnAR$ 0,51'
  it.each([
    { viewer: 'C', person: 'C', minor: 81, debt: '+ Lo que Daniela te debeAR$ 0,30' },
    { viewer: 'C', person: 'C', minor: 21, debt: '− Lo que le debés a DanielaAR$ 0,30' },
    { viewer: 'C', person: 'D', minor: 21, debt: '− Lo que te debeAR$ 0,30' },
    { viewer: 'C', person: 'D', minor: 81, debt: '+ Lo que le debésAR$ 0,30' },
    { viewer: 'D', person: 'D', minor: 21, debt: '− Lo que le debés a CarlosAR$ 0,30' },
    { viewer: 'D', person: 'C', minor: 81, debt: '+ Lo que le debésAR$ 0,30' },
    { viewer: 'C', person: 'D', minor: -9, debt: '− Lo que te debeAR$ 0,60' },
  ] as const)('$viewer reads the $minor of $person', ({ viewer, person, minor, debt }) => {
    expect(lines(viewer, { person, minor, poolMinor: 51 })).toEqual([half, debt])
  })

  it('shows only the half when nothing is owed', () => {
    expect(lines('C', { minor: 51, poolMinor: 51 })).toEqual([half])
  })

  it('explains the dollars only when a debt changes them', () => {
    const dollars = { currency: 'USD', ownMinor: 200 } as const
    expect(lines('C', { ...dollars, minor: 200 })).toEqual([])
    expect(lines('C', { ...dollars, minor: 150 })).toEqual([
      'Guardados para vosUS$ 2,00',
      '− Lo que le debés a DanielaUS$ 0,50',
    ])
    expect(lines('D', { ...dollars, person: 'D', minor: 250 })).toEqual([
      'Tus dólaresUS$ 2,00',
      '+ Lo que Carlos te debeUS$ 0,50',
    ])
  })
})
