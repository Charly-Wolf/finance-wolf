import { expect, test } from '@playwright/test'

// A service worker can take a request before `page.route` sees it.
test.use({ serviceWorkers: 'block' })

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
  await expect(page.getByTestId('quick-add-category')).toHaveAttribute('value', '')
})

test('writes in the message what was said into the microphone', async ({ page }) => {
  // No real microphone or model here: what is checked is the screen between the two.
  await page.addInitScript(() => {
    class Recorder {
      state = 'inactive'
      ondataavailable: ((event: { data: Blob }) => void) | null = null
      onstop: (() => void) | null = null
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({ data: new Blob(['voice']) })
        this.onstop?.()
      }
    }
    Object.defineProperty(window, 'MediaRecorder', { value: Recorder })
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.resolve({ getTracks: () => [] }) },
    })
  })
  await page.route('**/api/transcriptions', (route) =>
    route.fulfill({ json: { text: 'pagué 1234 pesos hoy para los dos' } }),
  )
  await page.goto('/')
  await page.getByTestId('screen-quick-add').click()
  await page.getByTestId('open-message').click()

  await page.getByTestId('voice-button').click()
  await expect(page.getByText('Tocá para terminar')).toBeVisible()
  await expect(page.getByTestId('message-complete')).toBeHidden()
  await page.getByTestId('voice-button').click()

  await expect(page.getByTestId('message-text')).toHaveValue(/1234 pesos/)
  await page.getByTestId('message-complete').click()
  await expect(page.getByTestId('quick-add-amount')).toHaveValue('1.234,00')
})
