import { expect, test, type Page } from '@playwright/test'
import { BILLS_ENABLED } from '../apps/web/src/lib/features'

/** No category is chosen in advance: takes the first one offered. */
async function chooseCategory(page: Page) {
  const select = page.getByTestId('quick-add-category')
  const first = await select.locator('optgroup option').first().getAttribute('value')
  await select.selectOption(first!)
}

test('shows system health in Spanish only', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('locale', 'en'))
  await page.goto('/')

  await page.getByTestId('open-settings').click()
  await expect(page.getByText('Todo funciona')).toBeVisible()

  await expect(page.getByText('Idioma')).toHaveCount(0)
})

test('adds a shared expense from the quick-add form', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('12.34')
  await page.getByTestId('quick-add-description').fill('E2E shared expense')
  await chooseCategory(page)
  await page.getByTestId('quick-add-date').fill('2026-12-28')
  await page.getByTestId('quick-add-submit').click()

  await expect(page.getByText('Movimiento guardado')).toBeVisible()
})

test('shows balances and records a settlement', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('preset-hers').click()
  await page.getByTestId('quick-add-amount').fill('10')
  await page.getByTestId('quick-add-description').fill('E2E Daniela expense paid by Carlos')
  await chooseCategory(page)
  await page.getByTestId('quick-add-date').fill('2026-12-28')
  await page.getByRole('radio', { name: 'Mi Galicia' }).check()
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-balances').click()
  await expect(page.getByRole('heading', { name: 'Saldos', level: 1 })).toBeVisible()
  await expect(page.getByTestId('balance-mine')).toContainText('Tus dólares')
  await expect(page.getByTestId('balance-hers')).toContainText('Lo de Daniela')
  await page.getByTestId('balance-main').locator('summary').click()
  await page.getByTestId('balance-settle-ARS').click()
  await page.getByTestId('settlement-date').fill('2026-12-28')
  await page.getByRole('radio', { name: 'Galicia de Daniela' }).check()
  await page.getByTestId('settlement-submit').click()

  await expect(page.getByText('Pago registrado')).toBeVisible()
})

test('checks the common pesos against the bank', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('screen-balances').click()
  await page.getByText('Verificar con el banco').click()
  await page.getByTestId('bank-row-P').getByRole('button').click()
  // Far from what the other tests leave in the shared database.
  await page.getByTestId('bank-check-amount').fill('99999999')
  await page.getByTestId('bank-check-submit').click()

  await expect(page.getByTestId('bank-check-result')).toContainText('No se cambió nada')
  await page.getByTestId('bank-check-submit').click()
  await expect(page.getByTestId('quick-add-effect')).toHaveText('No cambia la deuda entre ustedes.')
  await page.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page.getByTestId('bank-row-P')).toContainText('No coincidía el')
})

test('explains the balance and leads to the movements', async ({ page }) => {
  // Other tests settle the shared database at any moment, so the debt is fixed here.
  await page.route('**/api/balances', async (route) => {
    const balances = await (await route.fetch()).json()
    await route.fulfill({ json: { ...balances, iou: [{ currency: 'ARS', minor: 4_832_000 }] } })
  })
  await page.goto('/')

  await page.getByTestId('screen-balances').click()
  await page.getByTestId('balance-main').locator('summary').click()
  await expect(page.getByTestId('why-ARS')).toContainText('Daniela te debe')
  await page.getByTestId('why-history').click()

  await expect(page.getByTestId('history-filter')).toBeVisible()
})

test('says Facturas is not available yet', async ({ page }) => {
  test.skip(BILLS_ENABLED, 'replaced by the list of bills')
  await page.goto('/')

  await page.getByTestId('screen-obligations').click()
  await expect(page.getByRole('heading', { name: 'Facturas', level: 1 })).toBeVisible()
  await expect(page.getByTestId('coming-soon')).toContainText('Todavía no está disponible')
})

test('shows obligations for the selected month', async ({ page }) => {
  test.skip(!BILLS_ENABLED, 'Facturas is not available yet')
  await page.goto('/')

  await page.getByTestId('screen-obligations').click()
  await expect(page.getByRole('heading', { name: 'Facturas', level: 1 })).toBeVisible()
  await expect(page.getByTestId('obligations-month')).toBeVisible()
})

test('shows the Pulse dashboard by default', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByTestId('pulse-heading')).toHaveText('Resumen')
  await expect(page.getByTestId('pulse-month-card')).toBeVisible()
  await expect(page.getByTestId('pulse-money-card')).toContainText('Lo de Daniela')
})

test.describe('as Daniela', () => {
  // page.route only sees requests that bypass the service worker.
  test.use({ serviceWorkers: 'block' })

  test('shows balances from her side', async ({ page }) => {
    await page.route('**/api/me', (route) =>
      route.fulfill({ json: { email: 'd@example.test', person: 'D' } }),
    )
    await page.goto('/')

    await page.getByTestId('screen-balances').click()
    await expect(page.getByTestId('balance-mine')).toContainText('Tus dólares')
    await expect(page.getByTestId('common-total')).toContainText('Pesos en la cuenta común')
    await expect(page.getByTestId('balance-hers')).toContainText('Lo de Carlos')
  })
})

test('writes the thousands dots while an amount is typed', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  const amount = page.getByTestId('quick-add-amount')

  await amount.pressSequentially('1234567.5')
  await expect(amount).toHaveValue('1.234.567,5')

  // A digit typed after the first one stays where it was typed.
  // `Home` does not move the caret on macOS.
  await amount.evaluate((input: HTMLInputElement) => input.setSelectionRange(1, 1))
  await amount.pressSequentially('89')
  await expect(amount).toHaveValue('189.234.567,5')

  // Text inserted over a part of the number keeps the meaning of the dots around it.
  await amount.fill('53360')
  await amount.evaluate((input: HTMLInputElement) => input.setSelectionRange(3, 6))
  await page.keyboard.insertText('50')
  await expect(amount).toHaveValue('5.350')
})

test('leaves a new movement with the close button or back, asking if something was typed', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByTestId('open-settings').click()

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('entry-close').click()
  await expect(page.getByRole('heading', { name: 'Ajustes', level: 1 })).toBeVisible()

  // The add button closes it too.
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('screen-quick-add').click()
  await expect(page.getByRole('heading', { name: 'Ajustes', level: 1 })).toBeVisible()

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('10')
  await page.goBack()
  await page.getByTestId('discard-keep').click()
  await expect(page.getByTestId('quick-add-amount')).toHaveValue('10')
  await page.goBack()
  await page.getByTestId('discard-confirm').click()
  await expect(page.getByRole('heading', { name: 'Ajustes', level: 1 })).toBeVisible()
})

test('the back gesture closes a sheet, then returns a screen at a time', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('screen-balances').click()
  await page.getByTestId('screen-history').click()
  await page.getByTestId('history-filter').click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Movimientos', level: 1 })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Saldos', level: 1 })).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('pulse-heading')).toBeAttached()
})

test('keeps how old a bank check may be', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('open-settings').click()
  // Until the stored value is read, a tap reads again instead of opening the sheet.
  await expect(page.getByTestId('bank-check-age')).toContainText(/días|Nunca/)
  await page.getByTestId('bank-check-age').click()
  // The radio is invisible and covers its whole option.
  await page.getByRole('radio', { name: '30 días' }).check()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await page.reload()
  await page.getByTestId('open-settings').click()
  await expect(page.getByTestId('bank-check-age')).toContainText('30 días')
})

test('keeps the date in sight under the search row while its day scrolls', async ({ page }) => {
  await page.goto('/')
  for (const description of ['E2E sticky one', 'E2E sticky two']) {
    await page.getByTestId('screen-quick-add').click()
    await page.getByTestId('quick-add-amount').fill('1')
    await page.getByTestId('quick-add-description').fill(description)
    await chooseCategory(page)
    await page.getByTestId('quick-add-date').fill('2026-12-28')
    await page.getByTestId('quick-add-submit').click()
    await expect(page.getByText('Movimiento guardado')).toBeVisible()
  }
  await page.setViewportSize({ width: 390, height: 320 })
  const date = page.locator('.history h3').first()
  // Past the start of the day, so the date has to stick.
  await date.evaluate((heading) => {
    const scroller = heading.closest('.screen-content')!
    const day = heading.parentElement!
    scroller.scrollTop += day.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  })

  const search = (await page.locator('.history .searchrow').boundingBox())!
  const stuck = (await date.boundingBox())!
  expect(Math.abs(stuck.y - (search.y + search.height))).toBeLessThan(1.5)
  await page.screenshot({ path: 'test-results/sticky-date.png' })
})
