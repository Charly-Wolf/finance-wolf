import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PersonAvatar from './PersonAvatar.vue'

describe('PersonAvatar', () => {
  it.each(['C', 'D'] as const)('shows the initial and the colour of %s', (person) => {
    const wrapper = mount(PersonAvatar, { props: { person } })
    expect(wrapper.text()).toBe(person)
    expect(wrapper.classes()).toEqual(
      expect.arrayContaining(['avatar', `person-${person.toLowerCase()}`]),
    )
  })

  it('has a small soft form and a large one', () => {
    const small = mount(PersonAvatar, { props: { person: 'C', size: 'small', soft: true } })
    expect(small.classes()).toEqual(expect.arrayContaining(['small', 'soft']))
    const large = mount(PersonAvatar, { props: { person: 'C', size: 'large' } })
    expect(large.classes()).toContain('large')
  })
})
