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
