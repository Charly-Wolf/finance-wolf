import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BottomSheet from './BottomSheet.vue'

function mountSheet() {
  return mount(BottomSheet, {
    attachTo: document.body,
    props: { labelledby: 'title' },
    slots: { default: '<h3 id="title">Hoja</h3><button type="button">a</button><select></select>' },
  })
}

describe('BottomSheet', () => {
  it('is a focused modal dialog that emits submit', async () => {
    const wrapper = mountSheet()
    const dialog = wrapper.get('[role="dialog"]')

    expect(document.activeElement).toBe(dialog.element)
    expect(dialog.attributes('aria-labelledby')).toBe('title')
    await dialog.trigger('submit')
    expect(wrapper.emitted('submit')).toHaveLength(1)
    wrapper.unmount()
  })

  it('closes with Escape and a press on the scrim, not a drag onto it', async () => {
    const wrapper = mountSheet()
    const scrim = wrapper.get('.scrim')

    await wrapper.get('button').trigger('pointerdown')
    await scrim.trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()

    await scrim.trigger('pointerdown')
    await scrim.trigger('click')
    await wrapper.get('form').trigger('keydown.esc')
    expect(wrapper.emitted('close')).toHaveLength(2)
    wrapper.unmount()
  })

  it('stays open and keeps the focus while something is being saved', async () => {
    const wrapper = mountSheet()
    wrapper.get('button').element.focus()
    await wrapper.setProps({ busy: true })
    expect(document.activeElement).toBe(wrapper.get('form').element)

    await wrapper.get('form').trigger('keydown.esc')
    await wrapper.get('.scrim').trigger('pointerdown')
    await wrapper.get('.scrim').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()

    await wrapper.setProps({ busy: false })
    await wrapper.get('form').trigger('keydown.esc')
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('keeps Tab inside, selects included', async () => {
    const wrapper = mountSheet()
    const select = wrapper.get('select').element as HTMLSelectElement
    select.focus()

    await wrapper.get('select').trigger('keydown', { key: 'Tab' })

    expect(document.activeElement).toBe(wrapper.get('button').element)
    wrapper.unmount()
  })
})
