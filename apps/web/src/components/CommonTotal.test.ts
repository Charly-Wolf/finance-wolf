import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CommonTotal from './CommonTotal.vue'
import { createI18nInstance } from '../i18n'

const show = (eur: number) =>
  mount(CommonTotal, {
    props: { amounts: { ars: 100, usd: 200, eur } },
    global: { plugins: [createI18nInstance()] },
  })

describe('CommonTotal', () => {
  it('is a heading of its own', () => {
    expect(show(0).get('h2').text()).toBe('Total en común')
  })

  it('shows euros only when there are any', () => {
    expect(show(0).text()).not.toContain('Euros')
    expect(show(300).text()).toContain('Euros')
    expect(show(300).text().replace(/\s/g, ' ')).toContain('EUR 3,00')
  })
})
