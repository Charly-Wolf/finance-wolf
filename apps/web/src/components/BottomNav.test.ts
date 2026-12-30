import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import BottomNav from './BottomNav.vue'

describe('BottomNav', () => {
  it('lists the two areas around the add button, in Spanish', () => {
    const wrapper = mount(BottomNav, {
      props: { modelValue: 'obligations' },
      global: { plugins: [createI18nInstance()] },
    })

    expect(wrapper.findAll('button').map((button) => button.text())).toEqual([
      'Resumen',
      'Saldos',
      '',
      'Movimientos',
      'Facturas',
    ])
    expect(wrapper.get('[data-testid="screen-obligations"]').classes()).toContain('area-bills')
  })

  it('marks the current screen and asks for the one tapped', async () => {
    const wrapper = mount(BottomNav, {
      props: { modelValue: 'pulse' },
      global: { plugins: [createI18nInstance()] },
    })

    expect(wrapper.get('[data-testid="screen-pulse"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="screen-history"]').attributes('aria-pressed')).toBe('false')

    for (const screen of ['obligations', 'quick-add', 'balances', 'history', 'pulse']) {
      await wrapper.get(`[data-testid="screen-${screen}"]`).trigger('click')
    }

    expect(wrapper.emitted('update:modelValue')).toEqual([
      ['obligations'],
      ['quick-add'],
      ['balances'],
      ['history'],
      ['pulse'],
    ])
  })

  it('turns the add button into a close button while a new movement is open', async () => {
    const wrapper = mount(BottomNav, {
      props: { modelValue: 'quick-add' },
      global: { plugins: [createI18nInstance()] },
    })
    const button = wrapper.get('[data-testid="screen-quick-add"]')

    expect(button.attributes('aria-label')).toBe('Cerrar')
    expect(button.attributes('aria-pressed')).toBeUndefined()
    expect(button.classes()).toContain('closing')
    await button.trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })
})
