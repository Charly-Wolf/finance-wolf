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
