import { expect, test, type Page } from '@playwright/test'
import { BILLS_ENABLED } from '../apps/web/src/lib/features'

// Seeded in e2e/seed.sql: each device owns one obligation to pay and one to skip.
const devices = ['desktop', 'android', 'iphone']

function instanceId(project: string, action: 'pay' | 'skip'): string {
  const index = devices.indexOf(project) * 2 + (action === 'pay' ? 0 : 1)
  return `00000000-0000-4000-8000-e2e4${String(index).padStart(8, '0')}`
}

async function openObligations(page: Page) {
  await page.goto('/')
  await page.getByTestId('screen-obligations').click()
}

/** No category is chosen in advance: takes the first one offered. */
async function chooseCategory(page: Page) {
  const select = page.getByTestId('quick-add-category')
  const first = await select.locator('optgroup option').first().getAttribute('value')
  await select.selectOption(first!)
}

test('pays an obligation from the pool and keeps the list visible', async ({ page }, testInfo) => {
  test.skip(!BILLS_ENABLED, 'Facturas is not available yet')
  const id = instanceId(testInfo.project.name, 'pay')
  const row = page.getByTestId(`open-obligation-${id}`)

  await openObligations(page)
  await row.click()
  await page.getByTestId('pay-date').fill('2026-12-28')
  await page.getByTestId('pay-submit').click()

  await expect(page.getByRole('status')).toHaveText('Pago registrado')
  await expect(row).toContainText('Pagada')

  await openObligations(page)
  await expect(row).toContainText('Pagada')
  await row.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('skips an obligation and undoes it', async ({ page }, testInfo) => {
  test.skip(!BILLS_ENABLED, 'Facturas is not available yet')
  const id = instanceId(testInfo.project.name, 'skip')
  const row = page.getByTestId(`open-obligation-${id}`)
  const toggle = page.getByTestId(`skip-obligation-${id}`)

  await openObligations(page)
  await toggle.click()
  await expect(row).toContainText('Omitida')
  await expect(toggle).toHaveText('Deshacer no aplicable')

  await toggle.click()
  await expect(row).not.toContainText('Omitida')
  await expect(toggle).toHaveText('Marcar como no aplicable')
})

test('suggests the split of a Sierra bill from the paying account', async ({ page }) => {
  test.skip(!BILLS_ENABLED, 'Facturas is not available yet')
  await openObligations(page)
  await page.getByTestId('open-obligation-00000000-0000-4000-8000-e2e400000006').click()
  const carlos = page.getByTestId('pay-share-c')
  await expect(carlos).toHaveValue('50,01')

  await page.getByRole('radio', { name: /Mi Galicia/ }).check()
  await expect(carlos).toHaveValue('100,01')
  await page.getByTestId('pay-turn').selectOption('D')
  await expect(carlos).toHaveValue('0,00')
  await expect(page.getByTestId('pay-effect')).toContainText(
    'Es el turno de Daniela y pagó Carlos.',
  )
})

test('suggests the split of a Sierra expense in quick add', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  const currencies = page.getByRole('group', { name: 'Moneda' }).getByRole('button')
  await expect(currencies).toHaveText(['ARS', 'USD'])
  await page.getByTestId('quick-add-category').selectOption('00000000-0000-4000-8000-000000000026')
  // From the common account the turn changes nothing, so it is not asked.
  await expect(page.getByTestId('preset-shared')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('quick-add-turn')).toBeHidden()

  await page.getByRole('radio', { name: /Mi Galicia/ }).check()
  await expect(page.getByTestId('quick-add-turn')).toHaveValue('C')
  await expect(page.getByTestId('preset-mine')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('quick-add-turn').selectOption('D')
  await expect(page.getByTestId('preset-hers')).toHaveAttribute('aria-pressed', 'true')
})

test('asks for the turn once a category is paid by turns', async ({ page }, testInfo) => {
  // All devices share one database, so each needs its own category.
  const name = `E2E turnos ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('open-settings').click()
  await page.getByTestId('open-categories').click()
  await page.getByTestId('category-new').click()
  await page.getByTestId('category-name').fill(name)
  await page.getByTestId('category-turns').check()
  await page.getByTestId('category-save').click()
  await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText('Por turnos')

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-category').selectOption({ label: name })
  await page.getByRole('radio', { name: /Mi Galicia/ }).check()
  await expect(page.getByTestId('quick-add-turn')).toBeVisible()
})

async function showVoided(page: Page) {
  await page.getByTestId('history-filter').click()
  await page.getByTestId('history-show-voided').check()
  await page.getByTestId('filter-apply').click()
}

test('voids a quick-add entry from the history', async ({ page }, testInfo) => {
  // All devices share one database, so each needs its own description.
  const description = `E2E void ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('123')
  await page.getByTestId('quick-add-description').fill(description)
  await chooseCategory(page)
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-history').click()
  await page.getByRole('button', { name: description }).click()
  await page.getByRole('button', { name: 'Anular' }).click()
  await page.getByTestId('void-submit').click()

  await expect(page.getByRole('status')).toHaveText('Movimiento anulado')
  await expect(page.getByText(description)).toHaveCount(0)
  await showVoided(page)
  await expect(page.getByRole('listitem').filter({ hasText: description })).toContainText('Anulado')
})

test('corrects a quick-add entry from the history', async ({ page }, testInfo) => {
  const description = `E2E edit ${testInfo.project.name} ${testInfo.retry}`
  const corrected = `${description} fixed`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('123')
  await page.getByTestId('quick-add-description').fill(description)
  await chooseCategory(page)
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-history').click()
  await page.getByRole('button', { name: description }).click()
  await page.getByRole('button', { name: 'Editar' }).click()
  await page.getByTestId('quick-add-amount').fill('456')
  await page.getByTestId('quick-add-description').fill(corrected)
  await page.getByTestId('edit-submit').click()

  await expect(page.getByRole('status')).toHaveText('Movimiento corregido')
  await expect(page.getByRole('listitem').filter({ hasText: corrected })).toContainText('456')
  await expect(page.getByText(description, { exact: true })).toHaveCount(0)
  await showVoided(page)
  await expect(
    page.getByRole('listitem').filter({ has: page.getByText(description, { exact: true }) }),
  ).toContainText('Anulado')
})

test('records a shared income and shows it in the history', async ({ page }, testInfo) => {
  const description = `E2E rent ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-income').click()
  await page.getByTestId('quick-add-amount').fill('450000')
  await page.getByTestId('quick-add-description').fill(description)
  await expect(page.getByTestId('quick-add-effect')).toHaveText('No cambia la deuda entre ustedes.')
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-history').click()
  const row = page.getByRole('listitem').filter({ hasText: description })
  await expect(row).not.toContainText('deuda')
  await row.getByRole('button').click()
  await expect(page.getByRole('dialog')).toContainText('Cuenta común')
  await expect(page.getByRole('dialog')).toContainText('50 / 50')
})

test('records a USD purchase and shows it in the history', async ({ page }, testInfo) => {
  const description = `E2E dollars ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-usd').click()
  await page.getByTestId('usd-owner-carlos').click()
  await page.getByTestId('usd-ars').fill('53360')
  await page.getByTestId('usd-usd').fill('100')
  await page.getByTestId('usd-description').fill(description)
  await expect(page.getByTestId('usd-rate')).toContainText('533,60 por dólar')
  await expect(page.getByTestId('usd-effect')).toContainText(/deuda|deberle/)
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-history').click()
  const row = page.getByRole('listitem').filter({ hasText: description })
  await expect(row).toContainText('Compra USD')
  await expect(row).toContainText(/deuda|deberle/)
  await row.getByRole('button').click()
  const detail = page.getByRole('dialog')
  await expect(detail).toContainText('USD de Carlos')
  await expect(detail).toContainText('533,60 por dólar')

  await detail.getByRole('button', { name: 'Editar' }).click()
  await expect(page.getByTestId('usd-owner-carlos')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('usd-ars')).toHaveValue('53.360,00')
  await expect(page.getByTestId('usd-description')).toHaveValue(description)
  await page.getByTestId('usd-usd').fill('80')
  await expect(page.getByTestId('usd-rate')).toContainText('667,00 por dólar')
  await page.getByTestId('edit-submit').click()

  await expect(page.getByRole('status')).toHaveText('Movimiento corregido')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('80,00')
})

test('types the amount after a tap anywhere in its box, and shows all of it', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  const amount = page.getByTestId('quick-add-amount')
  const box = page.getByTestId('amount-box')
  await expect(box).toBeVisible()

  await box.click({ position: { x: 8, y: 8 } })
  await expect(amount).toBeFocused()
  for (const typed of ['800000,00', '12345678,90']) {
    await amount.fill(typed)
    expect(await amount.evaluate((input) => input.scrollWidth - input.clientWidth)).toBe(0)
  }
})

test('records dollars for Carlos out of a withdrawal and voids them at once', async ({
  page,
}, testInfo) => {
  const description = `E2E withdrawal ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-draw').click()
  await page.getByTestId('preset-pool-to-her').click()
  await page.getByTestId('go-to-usd').click()
  await expect(page.getByTestId('kind-usd')).toBeFocused()
  await page.getByTestId('usd-usd').fill('200')
  await page.getByTestId('usd-withdrawn').fill('500000')
  await expect(page.getByTestId('usd-used')).toHaveValue('250.000,00')
  await page.getByTestId('usd-description').fill(description)
  await expect(page.getByTestId('usd-effect')).toContainText('No cambia la deuda')
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-history').click()
  const row = page.getByRole('listitem').filter({ hasText: description })
  await expect(row).toContainText('250.000,00')
  await expect(row).not.toContainText('500.000,00')
  await row.getByRole('button').click()
  const detail = page.getByRole('dialog')
  await expect(detail).toContainText('Pesos retirados')
  await expect(detail).toContainText('500.000,00')
  await expect(detail).toContainText('Pesos para Daniela')

  await detail.getByRole('button', { name: 'Editar' }).click()
  await expect(page.getByTestId('usd-withdrawn')).toHaveValue('500.000,00')
  await expect(page.getByTestId('usd-used')).toHaveValue('250.000,00')
  await page.getByTestId('usd-withdrawn').fill('600000')
  await expect(page.getByTestId('usd-used')).toHaveValue('300.000,00')
  await expect(page.getByTestId('usd-effect')).toContainText('No cambia la deuda')
  await page.getByTestId('edit-submit').click()
  await expect(page.getByText('Movimiento corregido')).toBeVisible()

  // Taps are ignored until the list is read again.
  await expect(row).toContainText('300.000,00')
  await expect(page.locator('.history[aria-busy="false"]')).toBeVisible()
  await row.getByRole('button').click()
  await expect(detail).toContainText('600.000,00')
  await detail.getByRole('button', { name: 'Anular' }).click()
  await page.getByRole('button', { name: 'Confirmar anulación' }).click()
  await expect(page.getByText('Movimiento anulado')).toBeVisible()
  await expect(row).toHaveCount(0)
})

test.describe('with a lost answer', () => {
  // In WebKit the requests of a service worker do not reach `page.route`.
  test.use({ serviceWorkers: 'block' })

  test('records a payment once when its answer is lost and it is tried again', async ({ page }) => {
    // Other tests move the debt of the shared database, so it is fixed here.
    await page.route('**/api/balances', async (route) => {
      const balances = await (await route.fetch()).json()
      await route.fulfill({ json: { ...balances, iou: [{ currency: 'ARS', minor: 4_832_000 }] } })
    })
    // The server stores the payment, but neither its answer nor the look for it arrives.
    const sent: string[] = []
    let offline = true
    await page.route('**/api/transactions*', async (route) => {
      const request = route.request()
      if (request.method() === 'POST') {
        sent.push((request.postDataJSON() as { id: string }).id)
        if (offline) await route.fetch()
      }
      // The explanation of the balance reads every entry, without dates.
      const lookup = request.url().includes('from=')
      if (offline && (request.method() === 'POST' || lookup)) await route.abort()
      else await route.continue()
    })
    const pay = async () => {
      const fold = page.getByTestId('balance-main').locator('details')
      if ((await fold.getAttribute('open')) === null) await fold.locator('summary').click()
      await page.getByTestId('balance-settle-ARS').click()
      // One centavo, so the debt other tests settle does not run out.
      await page.getByRole('dialog').getByLabel('Importe').fill('0,01')
      await page.getByRole('radio', { name: 'Galicia de Daniela' }).check()
      await page.getByTestId('settlement-submit').click()
    }

    await page.goto('/')
    await page.getByTestId('screen-balances').click()
    await pay()
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
      'No sabemos si se guardó',
    )
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByTestId('balance-settle-ARS')).toBeFocused()

    offline = false
    await pay()
    await expect(page.getByRole('status')).toHaveText('Pago registrado')
    await expect(page.getByRole('status')).toBeFocused()

    expect(sent).toHaveLength(2)
    const listed = (await (await page.request.get('/api/transactions')).json()) as { id: string }[]
    expect(listed.filter(({ id }) => sent.includes(id))).toHaveLength(1)
  })
})

// All devices share one database, which allows a single live opening.
test('loads the opening balances and corrects them', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'one writer for the shared database')
  // Older than every other entry, so it neither is refused nor blocks the other tests.
  const cutoff = '2020-01-31'
  const voidLiveOpening = async () => {
    const listed = await page.request.get('/api/transactions')
    const transactions = (await listed.json()) as {
      id: string
      date: string
      kind: string
      reversedById: string | null
    }[]
    for (const { id, date, kind, reversedById } of transactions) {
      if (kind !== 'opening' || reversedById !== null) continue
      const reversed = await page.request.post(`/api/transactions/${id}/reverse`, {
        data: { id: crypto.randomUUID(), date },
      })
      expect(reversed.ok()).toBe(true)
    }
  }

  await voidLiveOpening()
  await page.goto('/')
  await page.getByTestId('open-settings').click()
  await page.getByTestId('open-opening').click()
  await page.getByTestId('opening-date').fill(cutoff)
  await page.getByRole('textbox', { name: 'Pesos de la cuenta común' }).fill('1000')
  await page.getByTestId('opening-review').click()
  await expect(page.getByRole('dialog')).toContainText('No hay deuda entre ustedes.')
  await page.getByTestId('opening-confirm').click()

  await expect(page.getByRole('status')).toHaveText('Saldos iniciales cargados al 31 ene 2020')

  // Only this test uses Mercado Pago, so its balance moves with these two entries alone.
  const mercadoPago = async () => {
    const response = await page.request.get('/api/balances')
    const { accounts } = (await response.json()) as { accounts: { code: string; minor: number }[] }
    return accounts.find(({ code }) => code === 'C:MercadoPago:ARS')!.minor
  }
  const before = await mercadoPago()
  const earlier = '2020-01-15'
  const record = async (answer: 'included' | 'forgotten') => {
    await page.getByTestId('screen-quick-add').click()
    await page.getByTestId('quick-add-amount').fill('100')
    await page.getByTestId('quick-add-description').fill(`E2E ${answer} ${testInfo.retry}`)
    await chooseCategory(page)
    await page.getByTestId('quick-add-date').fill(earlier)
    await page.getByTestId('preset-mine').click()
    await page.getByRole('radio', { name: 'Mi Mercado Pago' }).check()
    await page.getByTestId(`before-opening-${answer}`).click()
    await page.getByTestId('quick-add-submit').click()
    await expect(page.getByText('Movimiento guardado')).toBeVisible()
  }
  await record('included')
  expect(await mercadoPago()).toBe(before)
  await record('forgotten')
  expect(await mercadoPago()).toBe(before - 10_000)

  // Correcting: the forgotten entry is in the figures, and left this account below zero.
  await page.getByTestId('open-settings').click()
  await page.getByTestId('open-opening').click()
  const field = page.getByRole('textbox', { name: 'Mercado Pago · ARS' })
  await expect(field).toHaveValue('−100,00')
  await field.fill('50')
  await page.getByTestId('opening-review').click()
  await page.getByTestId('opening-confirm').click()
  await expect(page.getByRole('status')).toHaveText('Saldos iniciales corregidos')
  await expect(field).toHaveValue('50,00')
  expect(await mercadoPago()).toBe(5_000)

  // Voided, so a retry can load the opening again.
  const listed = await page.request.get(`/api/transactions?from=${earlier}&to=${earlier}`)
  for (const { id, kind, reversedById } of (await listed.json()) as {
    id: string
    kind: string
    reversedById: string | null
  }[]) {
    if (kind === 'reversal' || reversedById !== null) continue
    const reversed = await page.request.post(`/api/transactions/${id}/reverse`, {
      data: { id: crypto.randomUUID(), date: earlier },
    })
    expect(reversed.ok()).toBe(true)
  }
  // Both are included by now, so voiding them moves nothing.
  expect(await mercadoPago()).toBe(5_000)

  await voidLiveOpening()
})

test('creates a category, offers it in dollars and deletes it', async ({ page }, testInfo) => {
  // All devices share one database, so each needs its own name.
  const name = `E2E ${testInfo.project.name} ${testInfo.retry}`
  const openCategories = async () => {
    await page.getByTestId('open-settings').click()
    await page.getByTestId('open-categories').click()
  }

  await page.goto('/')
  await openCategories()
  await page.getByTestId('category-new').click()
  await page.getByTestId('category-name').fill(name)
  await page.getByRole('radio', { name: 'Cortadora de césped' }).check()
  await page.getByTestId('category-save').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.getByTestId('screen-quick-add').click()
  await page.getByRole('button', { name: 'USD', exact: true }).click()
  await expect(
    page.getByTestId('quick-add-category').getByRole('option', { name, exact: true }),
  ).toHaveCount(1)

  // Closing the new movement comes back to the categories.
  await page.getByTestId('entry-close').click()
  await page.getByRole('button', { name: `Editar ${name}` }).click()
  await page.getByTestId('category-delete').click()
  await expect(page.getByRole('button', { name: `Editar ${name}` })).toHaveCount(0)
})

test('creates a category from a new expense and saves it', async ({ page }, testInfo) => {
  // All devices share one database, so each needs its own category.
  const name = `E2E nueva ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('10')
  await page.getByTestId('quick-add-description').fill(name)
  await page.getByTestId('quick-add-category').selectOption('new')
  await page.getByTestId('category-name').fill(name)
  await page.getByTestId('category-save').click()

  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByTestId('quick-add-category').locator('option:checked')).toHaveText(name)
  await expect(page.getByTestId('quick-add-description')).toHaveValue(name)
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByTestId('quick-add-submit')).toBeHidden()
})
