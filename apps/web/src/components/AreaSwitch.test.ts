import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import AreaSwitch from './AreaSwitch.vue'

describe('AreaSwitch', () => {
  it('marks the current view of Cuentas and asks for the other one', async () => {
    const wrapper = mount(AreaSwitch, {
      props: { modelValue: 'balances' },
      global: { plugins: [createI18nInstance()] },
    })

    expect(wrapper.get('[data-testid="switch-balances"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-testid="open-history"]').attributes('aria-current')).toBeUndefined()

    await wrapper.get('[data-testid="open-history"]').trigger('click')
    await wrapper.get('[data-testid="switch-balances"]').trigger('click')

    expect(wrapper.emitted('update:modelValue')).toEqual([['history'], ['balances']])
  })
})
