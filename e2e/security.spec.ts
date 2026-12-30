import { expect, test, type Response } from '@playwright/test'

function expectProtected(response: Response | null) {
  const headers = response?.headers() ?? {}
  const policy = headers['content-security-policy']
  expect(policy).toContain("default-src 'self'")
  expect(policy).toContain("frame-ancestors 'none'")
  expect(policy).not.toContain('unsafe')
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('no-referrer')
}

test('sends the protective headers from the network and from the service worker', async ({
  page,
}, testInfo) => {
  expectProtected(await page.goto('/'))

  // Playwright reports service worker responses only on Chromium.
  test.skip(testInfo.project.name === 'iphone', 'WebKit does not report the service worker')
  await page.evaluate(() => navigator.serviceWorker.ready)
  const cached = await page.reload()
  expect(cached?.fromServiceWorker()).toBe(true)
  expectProtected(cached)
})

test('no screen breaks the content policy', async ({ page }) => {
  const violations: string[] = []
  await page.exposeFunction('reportViolation', (text: string) => violations.push(text))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const { reportViolation } = window as unknown as { reportViolation: (text: string) => void }
      reportViolation(`${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`)
    })
  })

  await page.goto('/')
  await expect(page.getByTestId('pulse-month-card')).toBeVisible()
  await page.getByTestId('screen-balances').click()
  await expect(page.getByTestId('common-total')).toBeVisible()
  await page.getByTestId('open-settings').click()
  await page.getByTestId('open-categories').click()
  await expect(page.getByTestId('category-new')).toBeVisible()
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('quick-add-amount').fill('1234567')
  await expect(page.getByTestId('quick-add-amount')).toHaveValue('1.234.567')

  // The listener works: an inline script is blocked and reported.
  expect(violations).toEqual([])
  await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'window.injected = true'
    document.head.append(script)
  })
  await expect.poll(() => violations.length).toBe(1)
  expect(await page.evaluate(() => 'injected' in window)).toBe(false)
})
