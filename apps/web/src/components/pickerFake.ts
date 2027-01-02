import type { VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import CategoryPicker from './CategoryPicker.vue'

const pickerOf = (wrapper: VueWrapper, testid: string) =>
  wrapper.findAllComponents(CategoryPicker).find((item) => item.props('testid') === testid)!

/** What the field offers, by group. */
export const offeredIn = (wrapper: VueWrapper, testid: string) =>
  pickerOf(wrapper, testid).props('groups')

/** Asking, from the sheet, to create what was typed. */
export async function createIn(wrapper: VueWrapper, testid: string, name = '') {
  pickerOf(wrapper, testid).vm.$emit('create', name)
  await nextTick()
}

/** What choosing in the sheet of a picker does; the sheet has its own tests. */
export async function pickIn(wrapper: VueWrapper, testid: string, id: string) {
  pickerOf(wrapper, testid).vm.$emit('choose', id)
  await nextTick()
}
