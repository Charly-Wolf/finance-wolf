import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { resetCardEyes } from '../composables/useHiddenCard'
import { createI18nInstance } from '../i18n'
import CommonTotal from './CommonTotal.vue'

const part = { person: 'C', currency: 'ARS', minor: 6_000, poolMinor: 5_000, ownMinor: 0 } as const
const mountCard = () =>
  mount(CommonTotal, {
    props: { minor: 10_000, part },
    global: { plugins: [createI18nInstance()] },
  })

afterEach(() => {
  localStorage.clear()
  resetCardEyes()
})

describe('hiding the common pesos', () => {
  it('shows them until the eye is tapped, then blurs the whole card without figures', async () => {
    const wrapper = mountCard()
    expect(wrapper.text()).toContain('100,00')
    expect(wrapper.find('.veiled').exists()).toBe(false)

    await wrapper.get('[data-testid="hide-pesos"]').trigger('click')

    expect(wrapper.text()).not.toMatch(/\d,\d\d/)
    expect(wrapper.get('.veiled').text()).toContain('Pesos en la cuenta común')
    expect(mountCard().find('.veiled').exists()).toBe(true)
  })
})
