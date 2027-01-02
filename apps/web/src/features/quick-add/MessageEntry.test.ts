import { flushPromises, mount } from '@vue/test-utils'
import AppIcon from '../../components/AppIcon.vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { forgetKeptSavers } from '../../lib/entrySaver'
import { fakeVoice } from '../../components/voiceFake'
import { usdAccounts } from '../../lib/usdFixtures'
import QuickAddScreen from './QuickAddScreen.vue'
import { pickIn } from '../../components/pickerFake'

const lawn = {
  id: '00000000-0000-4000-8000-000000000009',
  code: 'P:Lawn',
  kind: 'expense',
  owner: null,
  currency: 'ARS',
  archived: false,
  category: { name: 'Corte de pasto', group: 'other', icon: 'zap', turns: false },
}

const light = {
  ...lawn,
  id: '00000000-0000-4000-8000-000000000010',
  code: 'P:Power',
  category: { ...lawn.category, name: 'Electricidad', turns: true },
}

async function open(text: string) {
  const fetchMock = vi.fn((url: string | URL | Request) =>
    Promise.resolve(
      String(url) === '/api/accounts'
        ? Response.json([...usdAccounts, lawn, light])
        : String(url).includes('rotation')
          ? Response.json({ period: '2027-01', responsible: 'D' })
          : Response.json({}, { status: 500 }),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = mount(QuickAddScreen, {
    global: { plugins: [createI18nInstance()] },
    attachTo: document.body,
  })
  await flushPromises()
  await wrapper.get('[data-testid="open-message"]').trigger('click')
  await wrapper.get('[data-testid="message-text"]').setValue(text)
  await wrapper.get('[role="dialog"]').trigger('submit')
  await flushPromises()
  return { wrapper, fetchMock }
}

const value = (wrapper: Awaited<ReturnType<typeof open>>['wrapper'], id: string) =>
  (wrapper.get(`[data-testid="${id}"]`).element as HTMLInputElement).value

const pressed = (wrapper: Awaited<ReturnType<typeof open>>['wrapper'], prefix: string) =>
  wrapper.findAll(`[data-testid^="${prefix}"][aria-pressed="true"]`).length

afterEach(() => {
  forgetKeptSavers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('a movement from a message', () => {
  it('fills the form and saves nothing', async () => {
    const { wrapper, fetchMock } = await open('pagué corte de pasto hoy 50000 pesos para los dos')

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(value(wrapper, 'quick-add-amount')).toBe('50.000,00')
    expect(value(wrapper, 'quick-add-category')).toBe(lawn.id)
    expect(wrapper.text()).toContain('Completado con tu mensaje')
    expect(fetchMock.mock.calls.every(([url]) => !String(url).includes('transactions'))).toBe(true)
    expect((wrapper.vm as unknown as { dirty: boolean }).dirty).toBe(true)
  })

  it('leaves what is missing to be chosen, and asks for it on saving', async () => {
    const { wrapper } = await open('pagué corte de pasto 50000')

    expect(pressed(wrapper, 'preset-')).toBe(0)
    expect(wrapper.findAll('input[name="quick-add-funding"]:checked')).toHaveLength(0)
    expect(wrapper.text()).toContain('el mensaje no dice la moneda')
    expect(wrapper.text()).toContain('Falta: el mensaje no lo dice')
    expect(wrapper.find('[data-testid="quick-add-effect"]').exists()).toBe(false)

    await wrapper.get('form.quick-add__form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Elegí para quién es')

    await wrapper.get('[data-testid="preset-mine"]').trigger('click')
    expect(pressed(wrapper, 'preset-')).toBe(1)
    expect(wrapper.findAll('input[name="quick-add-funding"]:checked')).toHaveLength(0)
  })

  it('chooses nobody again when the turn suggestion goes away', async () => {
    const { wrapper } = await open('pagué la luz 50000 pesos con la cuenta común')
    await pickIn(wrapper, 'quick-add-category', light.id)
    await flushPromises()
    expect(pressed(wrapper, 'preset-')).toBe(1)
    await pickIn(wrapper, 'quick-add-category', lawn.id)
    await flushPromises()

    expect(pressed(wrapper, 'preset-')).toBe(0)
  })

  it('takes a dollar purchase that names nobody as a split withdrawal', async () => {
    const { wrapper } = await open('compré 100 dólares a 1500')

    expect(value(wrapper, 'usd-usd')).toBe('100,00')
    expect(value(wrapper, 'usd-used')).toBe('150.000,00')
    expect(value(wrapper, 'usd-withdrawn')).toBe('300.000,00')
    expect(pressed(wrapper, 'usd-owner-')).toBe(1)
    const split = wrapper.get('[data-testid="usd-owner-split"]')
    expect(split.attributes('aria-pressed')).toBe('true')
    expect(split.element.closest('fieldset')?.textContent).not.toContain('del mensaje')
  })

  it('keeps the withdrawal it worked out at twice the pesos used, until it is typed', async () => {
    const { wrapper } = await open('compré 100 dólares a 1500')
    const used = wrapper.get('[data-testid="usd-used"]')

    await used.setValue('15000')
    expect(value(wrapper, 'usd-withdrawn')).toBe('30.000,00')

    await wrapper.get('[data-testid="usd-withdrawn"]').setValue('40000')
    await used.setValue('16000')
    expect(value(wrapper, 'usd-withdrawn')).toBe('40.000')
  })

  it('shows no rate while nobody is chosen for all the dollars', async () => {
    const { wrapper } = await open('compré 100 dólares a 1500')
    expect(wrapper.find('[data-testid="usd-rate"]').exists()).toBe(true)
    await wrapper.get('[data-testid="usd-all"]').trigger('click')
    expect(wrapper.find('[data-testid="usd-rate"]').exists()).toBe(false)

    await wrapper.get('[data-testid="usd-owner-carlos"]').trigger('click')
    expect(value(wrapper, 'usd-ars')).toBe('150.000,00')
    expect(wrapper.find('[data-testid="usd-rate"]').exists()).toBe(true)
  })

  it('takes the pesos withdrawn to buy dollars, and uses half of them', async () => {
    const { wrapper } = await open('saqué 500 mil pesos para comprar 100 dólares')

    expect(value(wrapper, 'usd-withdrawn')).toBe('500.000,00')
    expect(value(wrapper, 'usd-used')).toBe('250.000,00')
    expect(value(wrapper, 'usd-usd')).toBe('100,00')
  })

  it('gives the dollars to whoever the message names', async () => {
    const { wrapper } = await open('compré 100 dólares a 1500 para mí')

    const carlos = wrapper.get('[data-testid="usd-owner-carlos"]')
    expect(carlos.attributes('aria-pressed')).toBe('true')
    expect(carlos.element.closest('fieldset')?.textContent).toContain('del mensaje')
    expect(wrapper.get('[data-testid="usd-all"]').attributes('aria-pressed')).toBe('true')
    expect(value(wrapper, 'usd-ars')).toBe('150.000,00')
  })

  it('keeps what was typed when there is no text to paste', async () => {
    const { wrapper } = await open('nos vemos el 5')
    vi.stubGlobal('navigator', { clipboard: { readText: () => Promise.resolve('') } })

    await wrapper.get('[data-testid="message-paste"]').trigger('click')
    await flushPromises()

    expect(value(wrapper, 'message-text')).toBe('nos vemos el 5')
    expect(wrapper.text()).toContain('No se pudo pegar')
  })

  it('writes an example in the field on a tap, and closes the list', async () => {
    const { wrapper } = await open('nos vemos el 5')
    const toggle = wrapper.get('[data-testid="message-examples"]')
    expect(wrapper.find('[data-testid="example-rent"]').exists()).toBe(false)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[data-testid="message-complete"]').exists()).toBe(false)
    await wrapper.get('[data-testid="example-rent"]').trigger('click')

    expect(value(wrapper, 'message-text')).toBe('Ayer cobramos el alquiler, 450000 pesos')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="message-complete"]').exists()).toBe(true)
  })

  it('shows one button per example, with an arrow and no copy', async () => {
    const { wrapper } = await open('nos vemos el 5')

    await wrapper.get('[data-testid="message-examples"]').trigger('click')
    const row = wrapper.get('[data-testid="example-rent"]')

    expect(row.getComponent(AppIcon).props('name')).toBe('insert')
    expect(wrapper.find('[data-testid="copy-rent"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Copiar')
  })

  it('writes what was said in the field, and hides the rest while recording', async () => {
    const { wrapper } = await open('nos vemos el 5')
    fakeVoice()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json({ text: 'pagué la luz' }))),
    )
    const mic = wrapper.get('[data-testid="voice-button"]')

    await mic.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="message-complete"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="message-paste"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="message-examples"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="message-text"]').attributes('readonly')).toBeDefined()
    await mic.trigger('click')

    await vi.waitFor(() => expect(value(wrapper, 'message-text')).toBe('pagué la luz'))
    expect(wrapper.find('[data-testid="message-complete"]').exists()).toBe(true)
  })

  it('keeps a text it does not understand', async () => {
    const { wrapper } = await open('nos vemos el 5')

    expect(wrapper.text()).toContain('No entendí ningún movimiento')
    expect(value(wrapper, 'message-text')).toBe('nos vemos el 5')
  })
})
