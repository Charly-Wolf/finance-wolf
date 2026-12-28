import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.vue'
import { createI18nInstance } from './i18n'

function mountApp() {
  return mount(App, { global: { plugins: [createI18nInstance()] } })
}

function stubHealth(response: Response | Error) {
  const fetchMock = vi.fn((url: string | URL | Request) => {
    if (String(url) === '/api/accounts') return Promise.resolve(Response.json([]))
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response.clone())
  })
  vi.stubGlobal('fetch', fetchMock)
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('App', () => {
  it('shows the API health in Spanish by default', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.get('[data-testid="app-shell"]').classes()).toContain('phone-shell')
    expect(wrapper.get('[data-testid="bottom-navigation"]').classes()).toContain('bottom-nav')
    expect(wrapper.get('[data-testid="screen-quick-add"]').classes()).toContain('quick-add-fab')

    await wrapper.get('[data-testid="screen-more"]').trigger('click')
    expect(wrapper.text()).toContain('Estado del sistema')
    expect(wrapper.text()).toContain('API: ok')
    expect(wrapper.text()).toContain('Base de datos: ok')
  })

  it('switches to English and remembers the choice', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="screen-more"]').trigger('click')
    await wrapper.get('[data-testid="locale-en"]').trigger('click')

    expect(wrapper.text()).toContain('System status')
    expect(wrapper.text()).toContain('Database: ok')
    expect(localStorage.getItem('locale')).toBe('en')
  })

  it('starts in the stored locale', async () => {
    localStorage.setItem('locale', 'en')
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('[data-testid="screen-more"]').trigger('click')
    expect(wrapper.text()).toContain('System status')
  })

  it('shows an error state when the API is unreachable', async () => {
    stubHealth(new Error('offline'))

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('[data-testid="screen-more"]').trigger('click')
    expect(wrapper.text()).toContain('No se pudo contactar la API')
  })

  it('offers logout on the More screen', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="screen-more"]').trigger('click')

    expect(wrapper.get('[data-testid="logout"]').attributes('href')).toBe('/cdn-cgi/access/logout')
    expect(wrapper.find('[data-testid="login"]').exists()).toBe(false)
  })

  it('offers to sign in again when the API is unreachable', async () => {
    stubHealth(new Error('offline'))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="screen-more"]').trigger('click')

    expect(wrapper.get('[data-testid="login"]').attributes('href')).toBe('/api/login')
  })

  it('shows the database failure reported by the API', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'error' }, { status: 503 }))

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('[data-testid="screen-more"]').trigger('click')
    expect(wrapper.text()).toContain('API: ok')
    expect(wrapper.text()).toContain('Base de datos: error')
  })
})
