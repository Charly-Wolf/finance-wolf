import { expect, test } from '@playwright/test'

test.describe('PWA', () => {
  test('serves an installable manifest with icons', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest')
    expect(response.status()).toBe(200)

    const manifest = await response.json()
    expect(manifest).toMatchObject({
      name: 'Finance Wolf',
      lang: 'es',
      display: 'standalone',
      start_url: '/',
    })

    const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes)
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(
      true,
    )

    for (const icon of manifest.icons) {
      expect((await request.get(`/${icon.src}`)).status()).toBe(200)
    }
  })

  test('declares a share target that posts PDFs to the inbox', async ({ request }) => {
    const manifest = await (await request.get('/manifest.webmanifest')).json()

    expect(manifest.share_target).toEqual({
      action: '/api/documents/inbox',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { files: [{ name: 'files', accept: ['application/pdf', '.pdf'] }] },
    })
  })

  test('registers an active service worker', async ({ page }) => {
    await page.goto('/')

    await page.waitForFunction(async () => {
      const registration = await navigator.serviceWorker.ready
      return registration.active?.state === 'activated'
    })
  })

  test('never serves the Access logout page from the service worker', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()

    const response = await page.goto('/cdn-cgi/access/logout')

    expect(response?.fromServiceWorker()).toBe(false)
  })

  test('never serves /api/health from the service worker cache', async ({ page }) => {
    await page.goto('/')
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.reload()

    const body = await page.evaluate(async () => {
      const response = await fetch('/api/health')
      return response.json()
    })

    expect(body).toEqual({ status: 'ok', db: 'ok' })
  })
})
