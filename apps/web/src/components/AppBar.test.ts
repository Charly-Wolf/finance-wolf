import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AppBar from './AppBar.vue'

describe('AppBar', () => {
  it('tints the header of an area and shows its icon instead of the logo', () => {
    const wrapper = mount(AppBar, {
      props: { title: 'Facturas', subtitle: '', person: 'C', area: 'bills' },
    })

    expect(wrapper.get('header').classes()).toContain('area-bills')
    expect(wrapper.find('.area-icon').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('FW')
  })

  it.each([
    ['C', 'Carlos'],
    ['D', 'Daniela'],
  ] as const)('shows the title, subtitle and the avatar of member %s', (person, name) => {
    const wrapper = mount(AppBar, {
      props: { title: 'Saldos', subtitle: 'Hoy', person },
    })

    expect(wrapper.get('h1').text()).toBe('Saldos')
    expect(wrapper.get('p').text()).toBe('Hoy')
    expect(wrapper.get(`[aria-label="${name}"]`).text()).toBe(person)
  })

  it('leaves out an empty subtitle and the avatar when signed out', () => {
    const wrapper = mount(AppBar, {
      props: { title: 'Finance Wolf', subtitle: '' },
    })

    expect(wrapper.find('p').exists()).toBe(false)
    expect(wrapper.find('.avatar').exists()).toBe(false)
  })
})
