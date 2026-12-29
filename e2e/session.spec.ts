import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// page.route only sees requests that bypass the service worker.
test.use({ serviceWorkers: 'block' })

// Cloudflare Access answers an expired session with a redirect to its own login host.
async function expireSession(page: Page, url: string) {
  await page.route(url, (route) =>
    route.fulfill({
      status: 302,
      headers: { location: 'https://team.cloudflareaccess.example/login' },
    }),
  )
}

async function expectLoginScreen(page: Page) {
  await expect(page.getByTestId('login')).toHaveAttribute('href', '/api/login')
  await expect(page.getByTestId('bottom-navigation')).toHaveCount(0)
}

test('shows only the login screen when signed out', async ({ page }) => {
  await expireSession(page, '**/api/me')
  await page.goto('/')

  await expectLoginScreen(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations).toEqual([])
})

test('goes to the login screen when the session expires mid-use', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('pulse-month-card')).toBeVisible()

  await expireSession(page, '**/api/balances')
  await page.getByTestId('screen-balances').click()

  await expectLoginScreen(page)
})
