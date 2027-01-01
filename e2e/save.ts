import { expect, type Page } from '@playwright/test'

/**
 * Saves a new movement. All devices share one database, so another test may have saved one that
 * looks like it: the question about a duplicate is then answered "it is another one".
 */
export async function saveNew(page: Page) {
  await page.getByTestId('quick-add-submit').click()
  const another = page.getByTestId('duplicate-save')
  await expect(another.or(page.getByText('Movimiento guardado'))).toBeVisible()
  if (await another.isVisible()) await another.click()
}
