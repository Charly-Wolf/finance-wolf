import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import AccountTiles from './AccountTiles.vue'

describe('AccountTiles', () => {
  it('offers one radio per account and reports the choice', async () => {
    const wrapper = mount(AccountTiles, {
      global: { plugins: [createI18nInstance()] },
      props: {
        legend: '¿Desde qué cuenta?',
        name: 'funding',
        modelValue: 'a',
        options: [
          { id: 'a', label: 'Cuenta común', detail: 'Daniela · 50/50' },
          { id: 'b', label: 'Mi Galicia' },
        ],
      },
    })

    expect(wrapper.get('legend').text()).toBe('¿Desde qué cuenta?')
    const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"]')
    expect(radios.map((radio) => radio.element.checked)).toEqual([true, false])
    expect(wrapper.text()).toContain('Daniela · 50/50')

    await radios[1]?.setValue()
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['b'])
  })

  it('shows the bank and whose the account is, and keeps its full name for reading', () => {
    const wrapper = mount(AccountTiles, {
      global: { plugins: [createI18nInstance()] },
      props: {
        legend: '¿Desde qué cuenta?',
        name: 'funding',
        modelValue: 'a',
        options: [{ id: 'a', label: 'Cuenta común', bank: 'common', people: ['C', 'D'] }],
      },
    })

    expect(wrapper.get('input').attributes('aria-label')).toBe('Cuenta común')
    expect(wrapper.get('img').attributes('src')).toBe('/logos/bank-nacion.png')
    expect(wrapper.text()).toContain('Común')
    expect(wrapper.findAll('.initial').map((initial) => initial.text())).toEqual(['C', 'D'])
  })
})
