import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { euroDebt } from '../lib/eurFixtures'
import { useEurInUse } from './useEurInUse'

const Probe = defineComponent(() => {
  const inUse = useEurInUse()
  return () => h('p', String(inUse.value))
})

afterEach(() => vi.unstubAllGlobals())

describe('useEurInUse', () => {
  it('turns true once the balances show euros', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json(euroDebt))),
    )
    const wrapper = mount(Probe)

    expect(wrapper.text()).toBe('false')
    await flushPromises()
    expect(wrapper.text()).toBe('true')
  })

  it('stays false when the balances cannot be loaded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('offline'))),
    )
    const wrapper = mount(Probe)
    await flushPromises()

    expect(wrapper.text()).toBe('false')
  })
})
