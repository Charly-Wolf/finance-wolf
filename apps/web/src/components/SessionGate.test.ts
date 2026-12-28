import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../i18n'
import { session, type SessionState } from '../composables/useSession'
import SessionGate from './SessionGate.vue'

function mountGate(state: SessionState) {
  session.value = state
  return mount(SessionGate, { global: { plugins: [createI18nInstance()] } })
}

afterEach(() => {
  vi.unstubAllGlobals()
  session.value = 'checking'
})

describe('SessionGate', () => {
  it('reports that the session is being checked', () => {
    expect(mountGate('checking').find('[role="status"]').exists()).toBe(true)
  })

  it('offers login when signed out', () => {
    const wrapper = mountGate('signed-out')

    expect(wrapper.get('[data-testid="login"]').attributes('href')).toBe('/api/login')
  })

  it('offers logout to an account that is not a member', () => {
    const wrapper = mountGate('not-member')

    expect(wrapper.get('[data-testid="logout"]').attributes('href')).toBe('/cdn-cgi/access/logout')
  })

  it('checks the session again on retry', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ email: 'c@example.test', person: 'C' })),
    )
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mountGate('unavailable')

    await wrapper.get('[data-testid="retry"]').trigger('click')
    await flushPromises()

    expect(session.value).toBe('signed-in')
  })
})
