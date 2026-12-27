import { expect, test } from '@playwright/test'

test('shows system health in Spanish, then English', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByText('Estado del sistema')).toBeVisible()
  await expect(page.getByText('API: ok')).toBeVisible()
  await expect(page.getByText('Base de datos: ok')).toBeVisible()

  await page.getByTestId('locale-en').click()

  await expect(page.getByText('System status')).toBeVisible()
  await expect(page.getByText('Database: ok')).toBeVisible()
})

test('adds a shared expense from the quick-add form', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('quick-add-amount').fill('12.34')
  await page.getByTestId('quick-add-description').fill('E2E shared expense')
  await page.getByTestId('quick-add-date').fill('2026-12-28')
  await page.getByTestId('quick-add-submit').click()

  await expect(page.getByText('Movimiento guardado')).toBeVisible()
})
