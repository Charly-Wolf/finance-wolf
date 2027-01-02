import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.vue'
import { offeredIn, pickIn } from './components/pickerFake'
import { createI18nInstance } from './i18n'
import { resetBackStack } from './composables/useBackStack'
import { usdAccounts } from './lib/usdFixtures'

const expense = {
  id: '00000000-0000-4000-8000-000000000001',
  code: 'P:Sierra:ARBA',
  kind: 'expense',
  owner: null,
  currency: 'ARS',
  archived: false,
}
const push = vi.fn()
const dropped = vi.fn()
let wrapper: VueWrapper
/** Where the history stands, as the browser would know it. */
let level = 0

beforeEach(() => {
  push.mockReset()
  dropped.mockReset()
  level = 0
  resetBackStack()
  vi.spyOn(history, 'pushState').mockImplementation((state) => {
    push()
    level = state.level
  })
  // As a browser does, moving in the history reports once it got there.
  vi.spyOn(history, 'go').mockImplementation((delta) => {
    dropped(delta)
    level += delta ?? 0
    queueMicrotask(arrive)
  })
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string | URL | Request, init?: RequestInit) => {
      const path = String(url)
      if (path === '/api/me') {
        return Promise.resolve(Response.json({ email: 'c@example.test', person: 'C' }))
      }
      if (path === '/api/accounts') return Promise.resolve(Response.json([...usdAccounts, expense]))
      if (path === '/api/opening') return Promise.resolve(Response.json({ opening: null }))
      if (init?.method === 'POST') return Promise.resolve(Response.json({}, { status: 201 }))
      if (path.startsWith('/api/transactions')) return Promise.resolve(Response.json([]))
      return Promise.resolve(Response.json({}, { status: 500 }))
    }),
  )
})

afterEach(() => {
  wrapper.unmount()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const arrive = () => window.dispatchEvent(new PopStateEvent('popstate', { state: { level } }))
const find = (testid: string) => wrapper.find(`[data-testid="${testid}"]`)
const click = async (testid: string) => {
  await find(testid).trigger('click')
  await flushPromises()
}
const type = (testid: string, value: string) => find(testid).setValue(value)
const title = () => wrapper.get('h1').text()
const goBack = async () => {
  level -= 1
  arrive()
  await flushPromises()
}

/** Starts a new movement from Ajustes. */
async function openEntry() {
  wrapper = mount(App, { global: { plugins: [createI18nInstance()] } })
  await flushPromises()
  await click('open-settings')
  await click('screen-quick-add')
}

describe('leaving a new movement', () => {
  it('returns to the screen it came from with the close button', async () => {
    await openEntry()
    expect(push).toHaveBeenCalledTimes(2)

    await click('entry-close')

    expect(title()).toBe('Ajustes')
    expect(dropped).toHaveBeenCalledTimes(1)
    expect(find('entry-close').exists()).toBe(false)
  })

  it('returns to it with the add button, now a close button', async () => {
    await openEntry()

    await click('screen-quick-add')

    expect(title()).toBe('Ajustes')
  })

  it('asks first when the add button closes something typed', async () => {
    await openEntry()
    await type('quick-add-amount', '10')

    await click('screen-quick-add')

    expect(wrapper.text()).toContain('¿Descartar el movimiento?')
  })

  it('returns to it with the back gesture', async () => {
    await openEntry()

    await goBack()

    expect(title()).toBe('Ajustes')
    expect(dropped).not.toHaveBeenCalled()
  })

  it('asks first when something was typed, and stays if told to', async () => {
    await openEntry()
    await type('quick-add-amount', '10')

    await click('entry-close')
    expect(wrapper.text()).toContain('¿Descartar el movimiento?')

    await click('discard-keep')
    expect(wrapper.text()).not.toContain('¿Descartar el movimiento?')
    expect(title()).toBe('Nuevo movimiento')
    expect(push).toHaveBeenCalledTimes(3)
    expect(dropped).toHaveBeenCalledWith(-1)
  })

  it('gives the focus back after staying', async () => {
    await openEntry()
    document.body.appendChild(wrapper.element)
    await type('quick-add-amount', '10')
    const amount = find('quick-add-amount').element as HTMLInputElement
    amount.focus()

    await goBack()
    await click('discard-keep')

    expect(document.activeElement).toBe(amount)
    wrapper.element.remove()
  })

  it('drops the history entry left by a reload', async () => {
    vi.spyOn(history, 'state', 'get').mockReturnValue({ level: 1 })
    resetBackStack()
    wrapper = mount(App, { global: { plugins: [createI18nInstance()] } })
    await flushPromises()

    expect(dropped).toHaveBeenCalledWith(-1)
  })

  it('goes where the bottom bar pointed once discarded', async () => {
    await openEntry()
    await type('quick-add-description', 'Compra')

    await click('screen-obligations')
    await click('discard-confirm')

    expect(title()).toBe('Facturas')
    expect(dropped).toHaveBeenCalledTimes(1)
  })

  it('asks after the back gesture and keeps the next one working', async () => {
    await openEntry()
    await type('quick-add-amount', '10')

    await goBack()
    expect(title()).toBe('Nuevo movimiento')
    await click('discard-keep')
    expect(push).toHaveBeenCalledTimes(4)

    await goBack()
    await click('discard-confirm')
    expect(title()).toBe('Ajustes')
  })

  it('opens Movimientos on the saved month once saved', async () => {
    await openEntry()
    await type('quick-add-amount', '10')
    await type('quick-add-description', 'Compra')
    await type('quick-add-date', '2020-03-05')
    // No category is chosen in advance.
    const [group] = offeredIn(wrapper, 'quick-add-category')
    await pickIn(wrapper, 'quick-add-category', group!.options[0]!.id)

    await find('quick-add-submit').trigger('submit')
    await flushPromises()

    expect(title()).toBe('Movimientos')
    expect(wrapper.get('[role="status"]').text()).toBe('Movimiento guardado en marzo de 2020')
    // Back from there returns to Ajustes.
    expect(dropped).not.toHaveBeenCalled()

    await click('screen-balances')
    await click('screen-history')
    expect(wrapper.text()).not.toContain('Movimiento guardado')
  })
})

describe('the back gesture', () => {
  it('returns to the screen before, one at a time', async () => {
    wrapper = mount(App, { global: { plugins: [createI18nInstance()] } })
    await flushPromises()
    await click('screen-balances')
    await click('screen-history')

    await goBack()
    expect(title()).toBe('Saldos')
    await goBack()
    expect(wrapper.find('[data-testid="pulse-heading"]').exists()).toBe(true)
  })
})
