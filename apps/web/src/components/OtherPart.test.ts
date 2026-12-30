import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { person } from '../composables/useSession'
import { createI18nInstance } from '../i18n'
import OtherPart from './OtherPart.vue'

const part = (currency: 'ARS' | 'USD') =>
  ({ person: 'C', currency, minor: 100, poolMinor: 0, ownMinor: 100 }) as const

const mountPart = () =>
  mount(OtherPart, {
    props: { parts: { ars: part('ARS'), foreign: [part('USD')] }, failed: {} },
    global: { plugins: [createI18nInstance()] },
  })

afterEach(() => {
  person.value = undefined
})

describe('OtherPart', () => {
  it('marks the dollars Daniela keeps for Carlos, and nothing else', () => {
    person.value = 'D'
    const marked = mountPart().findAll('.kept')

    expect(marked).toHaveLength(1)
    expect(marked[0]?.text()).toContain('USD que le guardás')
  })

  it('marks nothing for Carlos', () => {
    person.value = 'C'

    expect(mountPart().find('.kept').exists()).toBe(false)
  })
})
