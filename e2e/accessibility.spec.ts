import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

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

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('Pulse has no accessibility violations', async ({ page }) => {
  await expect(page.getByTestId('pulse-summary')).toBeVisible()
  await expectNoViolations(page)
})

test('Obligations and the payment sheet have no accessibility violations', async ({ page }) => {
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

test('Balances has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-balances').click()
  await expect(page.locator('.balances[aria-busy="false"]')).toBeVisible()
  await expectNoViolations(page)
})

test('More has no accessibility violations', async ({ page }) => {
  await page.getByTestId('screen-more').click()
  await expect(page.getByText('API: ok')).toBeVisible()
  await expectNoViolations(page)
})
