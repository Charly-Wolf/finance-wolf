import { expect, test } from '@playwright/test'

test('shows system health in Spanish, then English', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('screen-more').click()
  await expect(page.getByText('Estado del sistema')).toBeVisible()
  await expect(page.getByText('API: ok')).toBeVisible()
  await expect(page.getByText('Base de datos: ok')).toBeVisible()

  await page.getByTestId('locale-en').click()

  await expect(page.getByText('System status')).toBeVisible()
  await expect(page.getByText('Database: ok')).toBeVisible()
})

test('adds a shared expense from the quick-add form', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('12.34')
  await page.getByTestId('quick-add-description').fill('E2E shared expense')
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
  await page.getByTestId('quick-add-date').fill('2026-12-28')
  await page.getByText('Mi Galicia').click()
  await page.getByTestId('quick-add-submit').click()
  await expect(page.getByText('Movimiento guardado')).toBeVisible()

  await page.getByTestId('screen-balances').click()
  await expect(page.getByRole('heading', { name: 'Saldos', level: 1 })).toBeVisible()
  await page.getByTestId('balance-settle-ARS').click()
  await page.getByTestId('settlement-date').fill('2026-12-28')
  await page.getByTestId('settlement-submit').click()

  await expect(page.getByText('Pago registrado')).toBeVisible()
})

test('shows obligations for the selected month', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('screen-obligations').click()
  await expect(page.getByRole('heading', { name: 'Obligaciones', level: 1 })).toBeVisible()
  await expect(page.getByTestId('obligations-month')).toBeVisible()
})

test('shows the Pulse dashboard by default', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByTestId('pulse-heading')).toHaveText('Pulso')
  await expect(page.getByTestId('pulse-summary')).toBeVisible()
})
