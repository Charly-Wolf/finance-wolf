import { expect, test } from '@playwright/test'

test('the opening animation lets taps through and goes away by itself', async ({ page }) => {
  await page.goto('/')
  const splash = page.getByTestId('splash')

  await expect(splash).toHaveCSS('pointer-events', 'none')
  await expect(splash).toBeHidden()
})

test('there is no opening animation with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')

  await expect(page.getByTestId('splash')).toHaveCSS('display', 'none')
})
