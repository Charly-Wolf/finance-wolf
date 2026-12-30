import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App.vue'
import { createI18nInstance } from './i18n'

function mountApp() {
  return mount(App, { global: { plugins: [createI18nInstance()] } })
}

const member = { email: 'c@example.test', person: 'C' }

function stubHealth(response: Response | Error, me: Response | Error = Response.json(member)) {
  const fetchMock = vi.fn((url: string | URL | Request) => {
    if (String(url) === '/api/me') {
      return me instanceof Error ? Promise.reject(me) : Promise.resolve(me.clone())
    }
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

    await wrapper.get('[data-testid="open-settings"]').trigger('click')
    expect(wrapper.text()).toContain('Todo funciona')
  })

  it('stays in Spanish, without a language switcher, when English was stored before', async () => {
    localStorage.setItem('locale', 'en')
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="open-settings"]').trigger('click')

    expect(wrapper.text()).not.toContain('Idioma')
    expect(wrapper.find('[data-testid^="locale-"]').exists()).toBe(false)
  })

  it('shows an error state when the API is unreachable', async () => {
    stubHealth(new Error('offline'))

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('[data-testid="open-settings"]').trigger('click')
    expect(wrapper.text()).toContain('No se pudo contactar la API')
  })

  it('heads Resumen with the icon, the day in Argentina and a greeting', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-01T01:00:00Z'))
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.get('header h1').text()).toBe('31 diciembre 2026')
    expect(wrapper.get('header p').text()).toBe('Hola Carlos')
    expect(wrapper.get('header img').attributes('src')).toBe('/icon.svg')
    vi.useRealTimers()
  })

  it('offers logout in Ajustes', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="open-settings"]').trigger('click')

    expect(wrapper.get('[data-testid="logout"]').attributes('href')).toBe('/cdn-cgi/access/logout')
    expect(wrapper.find('[data-testid="login"]').exists()).toBe(false)
  })

  it('shows only the login link when signed out', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }), new Response('', { status: 401 }))

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.get('[data-testid="login"]').attributes('href')).toBe('/api/login')
    expect(wrapper.find('[data-testid="bottom-navigation"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="pulse-heading"]').exists()).toBe(false)
  })

  it('shows a retry, and no screens, when the session cannot be checked', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }), new TypeError('offline'))

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.text()).toContain('Sin conexión con Finance Wolf')
    expect(wrapper.find('[data-testid="bottom-navigation"]').exists()).toBe(false)

    stubHealth(Response.json({ status: 'ok', db: 'ok' }))
    await wrapper.get('[data-testid="retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="bottom-navigation"]').exists()).toBe(true)
  })

  it('offers logout, and no screens, to an account that is not a member', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }), new Response('', { status: 403 }))

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.text()).toContain('no es miembro')
    expect(wrapper.get('[data-testid="logout"]').attributes('href')).toBe('/cdn-cgi/access/logout')
    expect(wrapper.find('[data-testid="bottom-navigation"]').exists()).toBe(false)
  })

  it('heads Saldos, Movimientos and Facturas, each from the bottom bar', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="screen-balances"]').trigger('click')

    expect(wrapper.get('h1').text()).toBe('Saldos')
    expect(wrapper.text()).toContain('Entre Carlos y Daniela')

    await wrapper.get('[data-testid="screen-history"]').trigger('click')
    expect(wrapper.get('h1').text()).toBe('Movimientos')
    expect(wrapper.get('[data-testid="screen-history"]').attributes('aria-pressed')).toBe('true')

    await wrapper.get('[data-testid="screen-obligations"]').trigger('click')
    expect(wrapper.get('h1').text()).toBe('Facturas')
    expect(wrapper.text()).toContain('Pagos por propiedad')
    expect(wrapper.text()).toContain('Todavía no está disponible')
    expect(wrapper.find('[data-testid="obligations-month"]').exists()).toBe(false)
  })

  it('goes back from Ajustes and its screens to where the avatar was tapped', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'ok' }))

    const wrapper = mountApp()
    await flushPromises()
    await wrapper.get('[data-testid="screen-balances"]').trigger('click')
    await wrapper.get('[data-testid="open-settings"]').trigger('click')
    expect(wrapper.get('h1').text()).toBe('Ajustes')

    await wrapper.get('[data-testid="open-categories"]').trigger('click')
    await wrapper.get('[data-testid="back"]').trigger('click')
    expect(wrapper.get('h1').text()).toBe('Ajustes')

    await wrapper.get('[data-testid="back"]').trigger('click')
    expect(wrapper.get('h1').text()).toBe('Saldos')
  })

  it.each([
    ['C', 'Carlos'],
    ['D', 'Daniela'],
  ])('greets member %s by name', async (person, name) => {
    stubHealth(
      Response.json({ status: 'ok', db: 'ok' }),
      Response.json({ email: 'member@example.test', person }),
    )

    const wrapper = mountApp()
    await flushPromises()

    expect(wrapper.text()).toContain(`Hola ${name}`)
    expect(wrapper.get('.avatar').text()).toBe(person)
  })

  it('shows the database failure reported by the API', async () => {
    stubHealth(Response.json({ status: 'ok', db: 'error' }, { status: 503 }))

    const wrapper = mountApp()
    await flushPromises()

    await wrapper.get('[data-testid="open-settings"]').trigger('click')
    expect(wrapper.text()).toContain('API: ok')
    expect(wrapper.text()).toContain('Base de datos: error')
  })
})
