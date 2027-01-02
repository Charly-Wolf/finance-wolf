import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import CategoryPicker from './CategoryPicker.vue'

const groups = [
  {
    key: 'sierra',
    name: 'Sierra',
    options: [
      { id: 'gas', name: 'Gas', label: 'Gas', icon: 'flame' },
      { id: 'water', name: 'Agua', label: 'Agua', icon: 'drop' },
    ],
  },
  {
    key: 'garden',
    name: 'Jardín',
    options: [{ id: 'lawn', name: 'Césped', label: 'Césped', icon: 'mower' }],
  },
]

async function open(props: { value?: string; creatable?: boolean } = {}) {
  const wrapper = mount(CategoryPicker, {
    props: { testid: 'field', title: 'Categoría', groups, value: '', creatable: true, ...props },
    global: { plugins: [createI18nInstance()], stubs: { teleport: true } },
  })
  await wrapper.get('[data-testid="field"]').trigger('click')
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof open>>
const options = (wrapper: Wrapper) =>
  wrapper.findAll('[data-testid="picker-option"]').map((option) => option.text())
const search = (wrapper: Wrapper, text: string) =>
  wrapper.get('[data-testid="picker-search"]').setValue(text)
const create = (wrapper: Wrapper) => wrapper.find('[data-testid="picker-create"]')

describe('CategoryPicker', () => {
  it('shows what is chosen on the closed field', async () => {
    const wrapper = await open({ value: 'gas' })

    expect(wrapper.get('[data-testid="field"]').text()).toBe('Gas')
  })

  it('finds by name or group, ignoring case and accents', async () => {
    const wrapper = await open()

    await search(wrapper, 'CESP')
    expect(options(wrapper)).toEqual(['Césped'])
    await search(wrapper, 'sierra')
    expect(options(wrapper)).toEqual(['Gas', 'Agua'])
  })

  it('chooses one and closes', async () => {
    const wrapper = await open()

    await wrapper.findAll('[data-testid="picker-option"]')[1]!.trigger('click')

    expect(wrapper.emitted('choose')).toEqual([['water']])
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('offers to create what was typed, unless that name exists', async () => {
    const wrapper = await open()

    await search(wrapper, 'ga')
    expect(create(wrapper).text()).toBe('Crear «ga»')
    await search(wrapper, ' gas ')
    expect(create(wrapper).exists()).toBe(false)
    await search(wrapper, 'Jardinero ')
    await create(wrapper).trigger('click')

    expect(wrapper.emitted('create')).toEqual([['Jardinero']])
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('takes the first match, or creates, with the enter key', async () => {
    const wrapper = await open()
    await search(wrapper, 'agu')
    await wrapper.get('[role="dialog"]').trigger('submit')
    expect(wrapper.emitted('choose')).toEqual([['water']])

    await wrapper.get('[data-testid="field"]').trigger('click')
    await search(wrapper, 'Peaje')
    await wrapper.get('[role="dialog"]').trigger('submit')
    expect(wrapper.emitted('create')).toEqual([['Peaje']])
  })

  it('takes the exact name with the enter key, not an earlier one that contains it', async () => {
    const wrapper = await open()
    await wrapper.setProps({
      groups: [
        { key: 'a', options: [{ id: 'diesel', name: 'Gasoil', label: 'Gasoil', icon: 'fuel' }] },
        ...groups,
      ],
    })

    await search(wrapper, 'gas')
    await wrapper.get('[role="dialog"]').trigger('submit')

    expect(wrapper.emitted('choose')).toEqual([['gas']])
  })

  it('offers no creation where it is not possible', async () => {
    const wrapper = await open({ creatable: false })

    expect(create(wrapper).exists()).toBe(false)
  })
})
