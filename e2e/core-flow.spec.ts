import { expect, test, type Page } from '@playwright/test'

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

test('pays an obligation from the pool and keeps the list visible', async ({ page }, testInfo) => {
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

test('voids a quick-add entry from the history', async ({ page }, testInfo) => {
  // All devices share one database, so each needs its own description.
  const description = `E2E void ${testInfo.project.name} ${testInfo.retry}`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('123')
  await page.getByTestId('quick-add-description').fill(description)
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-balances').click()
  await page.getByTestId('open-history').click()
  await page.getByRole('button', { name: `Anular ${description}` }).click()
  await page.getByTestId('void-submit').click()

  await expect(page.getByRole('status')).toHaveText('Movimiento anulado')
  await expect(page.getByText(description)).toHaveCount(0)
  await page.getByTestId('history-show-voided').check()
  await expect(page.getByRole('listitem').filter({ hasText: description })).toContainText('Anulado')
})

test('corrects a quick-add entry from the history', async ({ page }, testInfo) => {
  const description = `E2E edit ${testInfo.project.name} ${testInfo.retry}`
  const corrected = `${description} fixed`

  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('123')
  await page.getByTestId('quick-add-description').fill(description)
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-balances').click()
  await page.getByTestId('open-history').click()
  await page.getByRole('button', { name: `Editar ${description}` }).click()
  await page.getByTestId('quick-add-amount').fill('456')
  await page.getByTestId('quick-add-description').fill(corrected)
  await page.getByTestId('edit-submit').click()

  await expect(page.getByRole('status')).toHaveText('Movimiento corregido')
  await expect(page.getByRole('listitem').filter({ hasText: corrected })).toContainText('456')
  await expect(page.getByText(description, { exact: true })).toHaveCount(0)
  await page.getByTestId('history-show-voided').check()
  await expect(
    page.getByRole('listitem').filter({ has: page.getByText(description, { exact: true }) }),
  ).toContainText('Anulado')
})
