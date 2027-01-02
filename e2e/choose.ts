import type { Page } from '@playwright/test'

/** Opens the field of a category or concept and picks one by id, or the first offered. */
export async function choose(page: Page, testId: string, id?: string) {
  await page.getByTestId(testId).click()
  const options = page.getByTestId('picker-option')
  await (
    id ? page.locator(`[data-testid="picker-option"][value="${id}"]`) : options.first()
  ).click()
}

/** No category is chosen in advance: takes the first one offered. */
export const chooseCategory = (page: Page) => choose(page, 'quick-add-category')
