import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AppBar from './AppBar.vue'
import AppIcon from './AppIcon.vue'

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

  it('gives each member their own colour', () => {
    for (const member of ['C', 'D'] as const) {
      const wrapper = mount(AppBar, { props: { title: 'x', subtitle: '', person: member } })
      expect(wrapper.get('.avatar').classes()).toContain(`person-${member.toLowerCase()}`)
    }
  })

  it('leaves out an empty subtitle and the avatar when signed out', () => {
    const wrapper = mount(AppBar, {
      props: { title: 'Finance Wolf', subtitle: '' },
    })

    expect(wrapper.find('p').exists()).toBe(false)
    expect(wrapper.find('.avatar').exists()).toBe(false)
  })

  it('opens Ajustes from the avatar and goes back with the arrow', async () => {
    const wrapper = mount(AppBar, {
      props: { title: 'Saldos', subtitle: '', person: 'C', menuLabel: 'Ajustes' },
    })

    expect(wrapper.getComponent(AppIcon).props('name')).toBe('gear')
    await wrapper.get('[data-testid="open-settings"]').trigger('click')
    expect(wrapper.emitted('settings')).toHaveLength(1)
    expect(wrapper.find('[data-testid="back"]').exists()).toBe(false)

    await wrapper.setProps({ menuLabel: undefined, backLabel: 'Volver' })
    await wrapper.get('[data-testid="back"]').trigger('click')
    expect(wrapper.emitted('back')).toHaveLength(1)
    expect(wrapper.find('[data-testid="open-settings"]').exists()).toBe(false)
  })

  it('takes turns between stars, pencil and microphone in the message button', () => {
    const wrapper = mount(AppBar, {
      props: { title: 'x', subtitle: '', closeLabel: 'Cerrar', starsLabel: 'Autocompletado' },
    })

    const icons = wrapper.findAllComponents(AppIcon)
    expect(icons.map((icon) => icon.props('name'))).toEqual(['close', 'stars', 'pencil', 'mic'])
  })
})
