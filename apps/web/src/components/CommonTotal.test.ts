import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CommonTotal from './CommonTotal.vue'
import { createI18nInstance } from '../i18n'

const show = () =>
  mount(CommonTotal, {
    props: {
      minor: 101,
      part: { person: 'C', currency: 'ARS', minor: 81, poolMinor: 51, ownMinor: 0 },
    },
    global: { plugins: [createI18nInstance()] },
  })

describe('CommonTotal', () => {
  it('shows the pesos of both and my part, and never dollars', () => {
    const wrapper = show()
    const text = wrapper.text().replace(/\s/g, ' ')

    expect(wrapper.get('h2').text()).toBe('Pesos en la cuenta común (BNA)')
    expect(text).toContain('AR$ 1,01')
    expect(text).toContain('Tu parteAR$ 0,81')
    expect(text).not.toContain('US$')
  })

  it('folds what my part is made of', () => {
    const fold = show().get('details')

    expect(fold.attributes('open')).toBeUndefined()
    expect(fold.text()).toContain('Mitad de la cuenta común')
  })
})
