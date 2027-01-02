import AxeBuilder from '@axe-core/playwright'
import { BILLS_ENABLED } from '../apps/web/src/lib/features'
import { expect, test, type Page } from '@playwright/test'
import { chooseCategory } from './choose'
import { saveNew } from './save'

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()

  expect(
    violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map((node) => `${node.target.join(' ')}: ${node.failureSummary}`),
    })),
  ).toEqual([])
}

// Some tests fake API answers. On WebKit a service worker that controls the page takes the requests
// past `page.route`, so the fake is used or not depending on how fast the worker starts.
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('Pulse has no accessibility violations', async ({ page }) => {
  await expect(page.getByTestId('pulse-month-card')).toBeVisible()
  await expectNoViolations(page)
})

test('Facturas, not available yet, has no accessibility violations', async ({ page }) => {
  test.skip(BILLS_ENABLED, 'replaced by the list of bills')
  await page.getByTestId('screen-obligations').click()
  await expect(page.getByTestId('coming-soon')).toBeVisible()
  await expectNoViolations(page)
})

test('Obligations and the payment sheet have no accessibility violations', async ({ page }) => {
  test.skip(!BILLS_ENABLED, 'Facturas is not available yet')
  await page.getByTestId('screen-obligations').click()
  await expect(page.locator('.obligations[aria-busy="false"]')).toBeVisible()
  await expectNoViolations(page)

  await page.locator('button.obligation').first().click()
  await expect(page.getByTestId('pay-submit')).toBeVisible()
  await expectNoViolations(page)
})

test('Quick add has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-quick-add').click()
  await expect(page.locator('.quick-add[aria-busy="false"]')).toBeVisible()
  await expectNoViolations(page)
})

test('Quick add names what is missing and keeps Guardar above the navigation', async ({
  page,
}, testInfo) => {
  await page.getByTestId('screen-quick-add').click()
  await expect(page.locator('.quick-add[aria-busy="false"]')).toBeVisible()

  const submit = page.getByTestId('quick-add-submit')
  const gap = async () => {
    const bar = (await page.locator('.savebar').boundingBox())!
    const nav = (await page.getByTestId('bottom-navigation').boundingBox())!
    return Math.abs(nav.y - (bar.y + bar.height))
  }
  await expect(submit).toBeInViewport({ ratio: 1 })
  expect(await gap()).toBeLessThan(2)

  await submit.click()
  await expect(page.getByText('Escribí el importe.')).toBeVisible()
  await expect(submit).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: testInfo.outputPath('errors.png') })
  await expectNoViolations(page)

  await page.getByTestId('quick-add-amount').fill('100')
  await expect(page.getByTestId('quick-add-effect')).toBeInViewport({ ratio: 1 })
  // Also at the end of the form, where the bar is in its own place.
  await page.locator('.screen-content').evaluate((element) => element.scrollTo(0, 100_000))
  expect(await gap()).toBeLessThan(2)
  await page.screenshot({ path: testInfo.outputPath('filled.png') })
})

test('The discard sheet has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('10')
  await page.getByTestId('entry-close').click()
  await expect(page.getByTestId('discard-confirm')).toBeVisible()
  await expectNoViolations(page)
})

test('Quick add recording an income has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-income').click()
  await page.getByTestId('quick-add-amount').fill('100')
  await expect(page.getByTestId('quick-add-effect')).toBeVisible()
  await expectNoViolations(page)
})

test('Quick add asking about an earlier date has no accessibility violations', async ({ page }) => {
  // An opening later than today, so the question shows. Nothing is written.
  const opening = { id: '00000000-0000-4000-8000-000000000099', date: '2999-01-01' }
  await page.route('**/api/opening', (route) => route.fulfill({ json: { opening } }))

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('before-opening-included').click()
  await expectNoViolations(page)
})

test('Quick add with a transfer has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-draw').click()
  await expect(page.getByTestId('transfer-note')).toBeVisible()
  await expectNoViolations(page)
})

test('Quick add buying dollars has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-usd').click()
  await page.getByTestId('usd-usd').fill('100')
  await page.getByTestId('usd-withdrawn').fill('106720')
  await expect(page.getByTestId('usd-effect')).toBeVisible()
  await expectNoViolations(page)
  await page.getByTestId('usd-all').click()
  await expectNoViolations(page)
  await page.getByTestId('usd-owner-daniela').click()
  await page.getByTestId('usd-ars').fill('53360')
  await expect(page.getByTestId('usd-effect')).toBeVisible()
  await expectNoViolations(page)
})

test('Balances has no accessibility violations', async ({ page }) => {
  // A debt makes the explanation show up; it is fixed because other tests settle the real one.
  await page.route('**/api/balances', async (route) => {
    const balances = await (await route.fetch()).json()
    await route.fulfill({ json: { ...balances, iou: [{ currency: 'ARS', minor: 4_832_000 }] } })
  })
  await page.getByTestId('screen-balances').click()
  await expect(page.locator('.balances[aria-busy="false"]')).toBeVisible()
  await page.getByTestId('balance-main').locator('summary').click()
  await expect(page.getByTestId('why-ARS')).toBeVisible()
  // What is folded is checked too.
  for (const fold of await page.locator('.balances summary').all()) await fold.click()
  await expect(page.getByTestId('bank-row-P')).toBeVisible()
  await expectNoViolations(page)
})

test('The bank check has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-balances').click()
  await page.getByText('Verificar con el banco').click()
  await page.getByTestId('bank-row-P').getByRole('button').click()
  await expect(page.getByTestId('bank-check-amount')).toBeVisible()
  await expectNoViolations(page)
  await page.getByTestId('bank-check-amount').fill('99999999')
  await page.getByTestId('bank-check-submit').click()
  await expect(page.getByTestId('bank-check-result')).toBeVisible()
  await expectNoViolations(page)
  await page.getByTestId('bank-check-submit').click()
  await expect(page.getByTestId('quick-add-effect')).toBeVisible()
  await expectNoViolations(page)
})

test('The settlement sheet has no accessibility violations', async ({ page }) => {
  // Fixed because other tests change the real debt between one screen and the next.
  const iou = [{ currency: 'ARS', minor: 4_832_000 }]
  await page.route('**/api/balances', async (route) => {
    const balances = await (await route.fetch()).json()
    await route.fulfill({ json: { ...balances, iou } })
  })
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('preset-hers').click()
  await page.getByTestId('quick-add-amount').fill('10000')
  await page.getByTestId('quick-add-description').fill('E2E debt for accessibility')
  await chooseCategory(page)
  await page.getByRole('radio', { name: 'Mi Galicia' }).check()
  await expectNoViolations(page)
  await saveNew(page)
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-balances').click()
  // The sentence takes the colour of its amount, which only a real browser can tell.
  const amountColour = await page
    .getByTestId('balance-main')
    .locator('.owed strong')
    .evaluate((element) => getComputedStyle(element).color)
  await expect(page.getByTestId('balance-main-sentence')).toHaveCSS('color', amountColour)
  await page.getByTestId('balance-main').locator('summary').click()
  await page.getByTestId('balance-settle-ARS').click()
  await expect(page.getByTestId('settlement-submit')).toBeVisible()
  await expectNoViolations(page)
})

test('History and the void sheet have no accessibility violations', async ({ page }, testInfo) => {
  const description = `E2E history axe ${testInfo.project.name} ${testInfo.retry}`
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('1')
  await page.getByTestId('quick-add-description').fill(description)
  await chooseCategory(page)
  await saveNew(page)
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-history').click()
  await expect(page.locator('.history[aria-busy="false"]')).toBeVisible()
  await expectNoViolations(page)

  await page.getByTestId('history-filter').click()
  await page.getByTestId('filter-type-expense').click()
  await page.getByTestId('filter-period-month').click()
  await expectNoViolations(page)
  await page.getByTestId('filter-close').click()

  await page.getByRole('button', { name: description }).click()
  await expectNoViolations(page)
  await page.getByRole('button', { name: 'Editar' }).click()
  await expect(page.getByTestId('edit-submit')).toBeVisible()
  await expectNoViolations(page)
  await page.getByTestId('edit-cancel').click()

  await page.getByRole('button', { name: description }).click()
  await page.getByRole('button', { name: 'Anular' }).click()
  await expect(page.getByTestId('void-submit')).toBeVisible()
  await expectNoViolations(page)
})

test('Pulse links to the movements of Cuentas', async ({ page }) => {
  await page.getByTestId('pulse-open-history').click()
  await expect(page.locator('.history[aria-busy="false"]')).toBeVisible()
  await expectNoViolations(page)
})

test('More has no accessibility violations', async ({ page }) => {
  await page.getByTestId('open-settings').click()
  await expect(page.getByText('Todo funciona')).toBeVisible()
  await expectNoViolations(page)
})

test('Opening balances and its review have no accessibility violations', async ({ page }) => {
  // Hide any live opening, so the form shows whatever runs at the same time. Nothing is written.
  await page.route('**/api/transactions', (route) => route.fulfill({ json: [] }))

  await page.getByTestId('open-settings').click()
  await page.getByTestId('open-opening').click()
  await expect(page.locator('.opening[aria-busy="false"]')).toBeVisible()
  await expectNoViolations(page)

  await page.getByTestId('opening-iou-ARS').fill('100')
  await page.getByTestId('opening-review').click()
  await expect(page.getByTestId('opening-confirm')).toBeVisible()
  await expectNoViolations(page)
})

test('Categories and its sheet have no accessibility violations', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.getByTestId('open-settings').click()
  await page.getByTestId('open-categories').click()
  await expect(page.getByRole('button', { name: 'Editar Agua' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('categories.png') })
  await expectNoViolations(page)

  await page.getByRole('button', { name: 'Editar Agua' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('category-sheet.png') })
  await expectNoViolations(page)

  await page.keyboard.press('Escape')
  await page.getByTestId('categories-tab-income').click()
  await expect(page.getByRole('button', { name: 'Editar Intereses Banco Nación' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('income-concepts.png') })
  await expectNoViolations(page)

  await page.getByRole('button', { name: 'Editar Intereses Banco Nación' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('income-concept-sheet.png') })
  await expectNoViolations(page)
  await page.keyboard.press('Escape')

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('kind-income').click()
  await page.getByRole('button', { name: 'USD', exact: true }).click()
  await page.getByTestId('quick-add-amount').fill('100')
  await expect(page.getByText('¿Quién recibió los dólares?')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('income-usd.png'), fullPage: true })
  await expectNoViolations(page)
})

test('The duplicate question has no accessibility violations', async ({ page }, testInfo) => {
  // All devices share one database, so each needs its own amount.
  const amount = `${7700 + ['desktop', 'android', 'iphone'].indexOf(testInfo.project.name)}`
  const fill = async () => {
    await page.getByTestId('screen-quick-add').click()
    await page.getByTestId('quick-add-amount').fill(amount)
    await page.getByTestId('quick-add-description').fill(`E2E twice ${testInfo.project.name}`)
    await chooseCategory(page)
  }
  await fill()
  await saveNew(page)
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await fill()
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByRole('dialog', { name: '¿Ya estaba cargado?' })).toBeVisible()
  await expectNoViolations(page)
  await page.getByTestId('duplicate-keep').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('quick-add-amount')).not.toHaveValue('')
})

test('The category list has no accessibility violations', async ({ page }, testInfo) => {
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-category').click()
  await expect(page.getByTestId('picker-option').first()).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('category-picker.png') })
  await expectNoViolations(page)

  await page.getByTestId('picker-search').fill('Peaje')
  await expect(page.getByTestId('picker-create')).toBeVisible()
  await expectNoViolations(page)
})
