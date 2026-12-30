import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { categoryIcons, type Category, type IncomeConcept } from '@finance-wolf/shared'
import { createI18nInstance } from '../../i18n'
import CategoriesScreen from './CategoriesScreen.vue'

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`
const category = (number: number, name: string, extra: Partial<Category> = {}): Category => ({
  id: id(number),
  name,
  group: 'other',
  icon: 'more',
  archived: false,
  used: false,
  billed: false,
  turns: false,
  usedBy: null,
  accounts: { ARS: id(number + 100), USD: id(number + 200) },
  ...extra,
})

/** Each write takes the next status; the list is what the server would return. */
function stubApi(
  categories: Category[],
  answers: { status: number; code?: string }[] = [],
  concepts: IncomeConcept[] = [],
) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    if (!init?.method) {
      const lists: Record<string, unknown> = {
        '/api/income-concepts': concepts,
        '/api/category-groups': [
          { id: 'sierra', name: 'Sierra', used: true },
          { id: 'ezeiza', name: 'Depto', used: false },
          { id: 'other', name: 'Otros', used: true },
        ],
      }
      const list = lists[String(url)] ?? categories
      return Promise.resolve(Response.json(list))
    }
    const answer = answers.shift() ?? { status: 204 }
    return Promise.resolve(
      answer.status === 204
        ? new Response(null, { status: 204 })
        : Response.json({ error: { code: answer.code } }, { status: answer.status }),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  const writes = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method)
      .map(([url, init]) => ({
        url: String(url),
        method: init?.method,
        body: init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined,
      }))
  return { writes }
}

async function mountScreen() {
  const wrapper = mount(CategoriesScreen, { global: { plugins: [createI18nInstance()] } })
  await flushPromises()
  return wrapper
}

type Screen = Awaited<ReturnType<typeof mountScreen>>
const click = async (wrapper: Screen, testId: string) => {
  await wrapper.get(`[data-testid="${testId}"]`).trigger('click')
  await flushPromises()
}
const save = async (wrapper: Screen) => {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

afterEach(() => vi.unstubAllGlobals())

describe('CategoriesScreen', () => {
  it('creates, renames and deletes a group, but never touches "Otros"', async () => {
    const api = stubApi([], [{ status: 204 }, { status: 204 }, { status: 204 }])
    const wrapper = await mountScreen()
    const name = () => wrapper.get('[data-testid="group-name"]')

    expect(wrapper.find('[data-testid="group-edit-other"]').exists()).toBe(false)
    await click(wrapper, 'group-new')
    await name().setValue('Campo')
    await save(wrapper)
    await click(wrapper, 'group-edit-ezeiza')
    await name().setValue('Casa')
    await save(wrapper)
    await click(wrapper, 'group-edit-ezeiza')
    await click(wrapper, 'group-delete')

    expect(api.writes()).toMatchObject([
      { method: 'POST', url: '/api/category-groups', body: { name: 'Campo' } },
      { method: 'PATCH', url: '/api/category-groups/ezeiza', body: { name: 'Casa' } },
      { method: 'DELETE', url: '/api/category-groups/ezeiza' },
    ])
  })

  it('lists the live categories by group', async () => {
    stubApi([
      category(1, 'Agua', { group: 'sierra' }),
      category(2, 'Viajes'),
      category(3, 'Vieja', { archived: true }),
    ])

    const wrapper = await mountScreen()

    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
      'Sierra',
      'Depto',
      'Otros',
    ])
    expect(wrapper.text()).toContain('Agua')
    expect(wrapper.text()).not.toContain('Vieja')
  })

  it('marks the ones paid by turns and changes it from the sheet', async () => {
    const api = stubApi([category(2, 'Gas', { turns: true }), category(4, 'Viajes')])
    const wrapper = await mountScreen()

    const rows = wrapper.findAll('li').map((row) => row.text())
    expect(rows[0]).toContain('Por turnos')
    expect(rows[1]).not.toContain('Por turnos')

    await click(wrapper, `category-edit-${id(4)}`)
    await wrapper.get('[data-testid="category-turns"]').setValue(true)
    await save(wrapper)

    expect(api.writes()).toMatchObject([{ method: 'PATCH', body: { turns: true } }])
  })

  it('creates one', async () => {
    const api = stubApi([], [{ status: 204 }])
    const wrapper = await mountScreen()

    await click(wrapper, 'category-new')
    await wrapper.get('[data-testid="category-name"]').setValue(' Jardín ')
    await wrapper.get('[data-testid="category-group"]').setValue('sierra')
    await save(wrapper)

    expect(api.writes()).toMatchObject([
      { url: '/api/categories', method: 'POST', body: { name: 'Jardín', group: 'sierra' } },
    ])
    expect(wrapper.find('form').exists()).toBe(false)
  })

  it('renames one', async () => {
    const api = stubApi([category(2, 'Viajes')])
    const wrapper = await mountScreen()

    await click(wrapper, `category-edit-${id(2)}`)
    await wrapper.get('[data-testid="category-name"]').setValue('Vacaciones')
    await save(wrapper)

    expect(api.writes()).toEqual([
      {
        url: `/api/categories/${id(2)}`,
        method: 'PATCH',
        body: { name: 'Vacaciones', group: 'other' },
      },
    ])
  })

  it('deletes one that was never used', async () => {
    const api = stubApi([category(2, 'Viajes')])
    const wrapper = await mountScreen()

    await click(wrapper, `category-edit-${id(2)}`)
    expect(wrapper.find('[data-testid="category-archive"]').exists()).toBe(false)
    await click(wrapper, 'category-delete')

    expect(api.writes()).toMatchObject([{ method: 'DELETE' }])
  })

  it('archives one with movements', async () => {
    const api = stubApi([category(2, 'Viajes', { used: true })])
    const wrapper = await mountScreen()

    await click(wrapper, `category-edit-${id(2)}`)
    expect(wrapper.find('[data-testid="category-delete"]').exists()).toBe(false)
    await click(wrapper, 'category-archive')

    expect(api.writes()).toMatchObject([{ method: 'PATCH', body: { archived: true } }])
  })

  it('offers neither for one a bill uses', async () => {
    stubApi([category(2, 'Agua', { billed: true })])
    const wrapper = await mountScreen()

    await click(wrapper, `category-edit-${id(2)}`)

    expect(wrapper.find('[data-testid="category-delete"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="category-archive"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('la usa una factura')
  })

  it('says when the name is taken and keeps the sheet open', async () => {
    stubApi([category(2, 'Viajes')], [{ status: 409, code: 'duplicate_name' }])
    const wrapper = await mountScreen()

    await click(wrapper, `category-edit-${id(2)}`)
    await save(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toContain('Ya hay una categoría')
  })

  it('offers the icons by theme and creates with the chosen one', async () => {
    const api = stubApi([], [{ status: 204 }])
    const wrapper = await mountScreen()

    await click(wrapper, 'category-new')
    expect(wrapper.findAll('input[name="category-icon"]')).toHaveLength(categoryIcons.length)
    expect(wrapper.findAll('legend').map((legend) => legend.text())).toContain('Casa y jardín')
    expect(wrapper.get<HTMLInputElement>('input[value="more"]').element.checked).toBe(true)
    await wrapper.get('[data-testid="category-name"]').setValue('Pasto')
    await wrapper.get('input[aria-label="Cortadora de césped"]').setValue(true)
    await save(wrapper)

    expect(api.writes()).toMatchObject([{ method: 'POST', body: { icon: 'mower' } }])
  })

  it('offers the logos of the agencies and draws the chosen one', async () => {
    stubApi([category(2, 'Impuesto', { icon: 'arba' })])
    const wrapper = await mountScreen()
    expect(wrapper.find('img[src="/logos/arba.png"]').exists()).toBe(true)

    await click(wrapper, `category-edit-${id(2)}`)
    expect(wrapper.findAll('legend').map((legend) => legend.text())).toContain('Organismos')
    expect(wrapper.get<HTMLInputElement>('input[value="arba"]').element.checked).toBe(true)
    for (const name of ['ARCA', 'Municipio de Ezeiza', 'Monotributo'])
      expect(wrapper.find(`input[aria-label="${name}"]`).exists()).toBe(true)
  })

  it('changes the icon of one', async () => {
    const api = stubApi([category(2, 'Viajes', { icon: 'plane' })])
    const wrapper = await mountScreen()

    await click(wrapper, `category-edit-${id(2)}`)
    expect(wrapper.get<HTMLInputElement>('input[value="plane"]').element.checked).toBe(true)
    await wrapper.get('input[value="car"]').setValue(true)
    await save(wrapper)

    expect(api.writes()).toMatchObject([{ method: 'PATCH', body: { icon: 'car' } }])
  })
})

const concept = (
  number: number,
  name: string,
  extra: Partial<IncomeConcept> = {},
): IncomeConcept => ({
  id: id(number),
  name,
  icon: 'wallet',
  archived: false,
  used: false,
  accounts: { ARS: id(number + 100), USD: id(number + 200) },
  ...extra,
})

describe('CategoriesScreen, income concepts', () => {
  async function mountIncome(
    concepts: IncomeConcept[],
    answers: { status: number; code?: string }[] = [],
  ) {
    const api = stubApi([category(2, 'Viajes')], answers, concepts)
    const wrapper = await mountScreen()
    await click(wrapper, 'categories-tab-income')
    return { api, wrapper }
  }

  it('lists the live ones by name, without the expense categories', async () => {
    const { wrapper } = await mountIncome([
      concept(1, 'Pensión'),
      concept(3, 'Alquiler'),
      concept(4, 'Viejo', { archived: true }),
    ])

    expect(wrapper.findAll('li strong').map((row) => row.text())).toEqual(['Alquiler', 'Pensión'])
    expect(wrapper.text()).toContain('Todos se reparten 50 / 50')
    expect(wrapper.text()).not.toContain('Viajes')
  })

  it('creates one with neither group nor turns', async () => {
    const { api, wrapper } = await mountIncome([])

    await click(wrapper, 'category-new')
    expect(wrapper.find('[data-testid="category-group"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="category-turns"]').exists()).toBe(false)
    await wrapper.get('[data-testid="category-name"]').setValue('Venta')
    await save(wrapper)

    expect(api.writes()).toEqual([
      {
        url: '/api/income-concepts',
        method: 'POST',
        body: { id: expect.any(String), name: 'Venta' },
      },
    ])
  })

  it('archives a used one and deletes an unused one', async () => {
    const { api, wrapper } = await mountIncome([
      concept(1, 'Pensión', { used: true }),
      concept(3, 'Venta'),
    ])

    await click(wrapper, `category-edit-${id(1)}`)
    await click(wrapper, 'category-archive')
    await click(wrapper, `category-edit-${id(3)}`)
    await click(wrapper, 'category-delete')

    expect(api.writes()).toMatchObject([
      { url: `/api/income-concepts/${id(1)}`, method: 'PATCH', body: { archived: true } },
      { url: `/api/income-concepts/${id(3)}`, method: 'DELETE' },
    ])
  })

  it('speaks of the concept when a save fails', async () => {
    const { wrapper } = await mountIncome([concept(1, 'Pensión')], [{ status: 500 }])

    await click(wrapper, `category-edit-${id(1)}`)
    await save(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toBe('No se pudo guardar el concepto')
  })

  it('says when the name is taken', async () => {
    const { wrapper } = await mountIncome(
      [concept(1, 'Pensión')],
      [{ status: 409, code: 'duplicate_name' }],
    )

    await click(wrapper, `category-edit-${id(1)}`)
    await save(wrapper)

    expect(wrapper.get('[role="alert"]').text()).toContain('Ya hay un concepto')
  })
})
