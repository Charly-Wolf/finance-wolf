import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../../i18n'
import MoreScreen from './MoreScreen.vue'

function mountMore(props: InstanceType<typeof MoreScreen>['$props']) {
  return mount(MoreScreen, { props, global: { plugins: [createI18nInstance()] } })
}

describe('MoreScreen', () => {
  it('offers logout and shows the health it is given', () => {
    const wrapper = mountMore({ health: { status: 'ok', db: 'ok' }, unreachable: false })

    expect(wrapper.get('[data-testid="logout"]').attributes('href')).toBe('/cdn-cgi/access/logout')
    expect(wrapper.text()).toContain('API: ok')
    expect(wrapper.text()).toContain('Base de datos: ok')
  })

  it('opens the opening balances screen', async () => {
    const wrapper = mountMore({ health: null, unreachable: false })

    await wrapper.get('[data-testid="open-opening"]').trigger('click')

    expect(wrapper.emitted('open')).toEqual([['opening']])
  })

  it('opens the expense categories', async () => {
    const wrapper = mountMore({ health: null, unreachable: false })

    await wrapper.get('[data-testid="open-categories"]').trigger('click')

    expect(wrapper.emitted('open')).toEqual([['categories']])
  })

  it('says when the API is unreachable', () => {
    const wrapper = mountMore({ health: null, unreachable: true })

    expect(wrapper.text()).toContain('No se pudo contactar la API')
  })
})
