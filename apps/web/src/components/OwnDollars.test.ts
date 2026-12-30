import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resetCardEyes } from '../composables/useHiddenCard'
import { createI18nInstance } from '../i18n'
import OwnDollars from './OwnDollars.vue'

const parts = [
  { person: 'C', currency: 'USD', minor: 195_000, poolMinor: 0, ownMinor: 200_000 },
  { person: 'C', currency: 'EUR', minor: 1_234, poolMinor: 0, ownMinor: 1_234 },
] as const

function mountCard() {
  return mount(OwnDollars, {
    props: { parts, detail: true },
    global: { plugins: [createI18nInstance()] },
  })
}
const eye = '[data-testid="hide-dollars"]'

afterEach(() => {
  localStorage.clear()
  resetCardEyes()
  vi.restoreAllMocks()
})

describe('hiding the own dollars', () => {
  it('leaves no figure in sight until the eye is tapped, with the whole card blurred', () => {
    const wrapper = mountCard()
    const content = wrapper.get('.veiled')

    expect(wrapper.text()).not.toMatch(/\d,\d\d/)
    expect(content.text().replace(/\s/g, ' ')).toContain('US$ ••••')
    expect(content.text().replace(/\s/g, ' ')).toContain('EUR ••••')
    expect(content.text()).toContain('Tus dólares')
    expect(content.text()).toContain('En las cuentas de Daniela')
    expect(content.find(eye).exists()).toBe(false)
    expect(wrapper.get(eye).attributes('aria-label')).toBe('Mostrar la tarjeta de dólares')
  })

  it('shows the amounts when asked, everywhere, until the app is opened again', async () => {
    const first = mountCard()
    await first.get(eye).trigger('click')
    expect(first.text()).toContain('1.950,00')
    expect(first.find('.veiled').exists()).toBe(false)
    expect(mountCard().text()).toContain('1.950,00')

    resetCardEyes()

    expect(mountCard().text()).not.toContain('1.950,00')
  })

  it('still shows them when the phone cannot store the choice', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const wrapper = mountCard()
    await wrapper.get(eye).trigger('click')

    expect(wrapper.text()).toContain('1.950,00')
  })
})
