import { expect, test } from '@playwright/test'

test('fills a movement from a message and saves nothing by itself', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  // Measured on the built app: the build once dropped the duration.
  const stars = page.getByTestId('open-message').locator('.icon').first()
  await expect(stars).toHaveCSS('animation-duration', '6s')
  await page.getByTestId('open-message').click()
  await page.getByTestId('message-examples').click()
  await page.getByTestId('example-rent').click()
  await expect(page.getByTestId('message-text')).toHaveValue(/alquiler/)
  await page.getByTestId('message-text').fill('nos vemos el 5')
  await page.getByTestId('message-complete').click()
  await expect(page.getByText('No entendí ningún movimiento')).toBeVisible()

  await page.getByTestId('message-text').fill('pagué 1234 pesos hoy para los dos')
  await page.getByTestId('message-complete').click()

  await expect(page.getByTestId('quick-add-amount')).toHaveValue('1.234,00')
  await expect(page.getByText('todavía no se guardó')).toBeVisible()
  await expect(page.getByTestId('preset-shared')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('quick-add-category')).toHaveValue('')
})
