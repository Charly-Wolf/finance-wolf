import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BalancesScreen from './BalancesScreen.vue'
import { createI18nInstance } from '../../i18n'

afterEach(() => vi.unstubAllGlobals())

describe('Balances that are not there yet', () => {
  it('says it is loading, and offers to try again when that fails', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error('offline')))
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mount(BalancesScreen, { global: { plugins: [createI18nInstance()] } })
    expect(wrapper.text()).toContain('Cargando saldos…')
    await flushPromises()
    const before = fetchMock.mock.calls.length

    await wrapper.get('[data-testid="balance-retry"]').trigger('click')
    await flushPromises()

    expect(fetchMock.mock.calls.length).toBeGreaterThan(before)
  })
})
