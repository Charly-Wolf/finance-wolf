import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { resetBackStack, setScreenBack, setScreenDepth, useBackClose } from './useBackStack'

const push = vi.fn()
const go = vi.fn()
const pop = async () => {
  window.dispatchEvent(new PopStateEvent('popstate'))
  await nextTick()
  await Promise.resolve()
}
const settle = () => new Promise((resolve) => setTimeout(resolve))

beforeEach(() => {
  push.mockReset()
  go.mockReset()
  vi.spyOn(history, 'pushState').mockImplementation(push)
  vi.spyOn(history, 'go').mockImplementation(go)
  resetBackStack()
})
afterEach(() => vi.restoreAllMocks())

const sheet = (close: () => void) =>
  mount(
    defineComponent({
      setup() {
        useBackClose(close)
        return () => h('div')
      },
    }),
  )

describe('back stack', () => {
  it('adds an entry per open sheet and drops it when the app closes it', async () => {
    const wrapper = sheet(vi.fn())
    await settle()
    expect(push).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    await settle()
    expect(go).toHaveBeenCalledWith(-1)
  })

  it('closes the sheet before going back a screen', async () => {
    const screenBack = vi.fn()
    const close = vi.fn()
    setScreenBack(screenBack)
    setScreenDepth(1)
    const wrapper = sheet(close)
    await settle()

    await pop()

    expect(close).toHaveBeenCalledTimes(1)
    expect(screenBack).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('adds the entry again for a sheet that stayed open', async () => {
    const wrapper = sheet(vi.fn())
    await settle()

    await pop()
    await settle()

    expect(push).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('does not count one sheet replacing another', async () => {
    const first = sheet(vi.fn())
    await settle()
    first.unmount()
    const second = sheet(vi.fn())
    await settle()

    expect(push).toHaveBeenCalledTimes(1)
    expect(go).not.toHaveBeenCalled()
    second.unmount()
  })
})
