import { defineConfig, devices } from '@playwright/test'
import { e2eServer, e2eUrl } from './scripts/e2e-server.ts'

const mobileSpecs = /(accessibility|core-flow|message|security)\.spec\.ts/

export default defineConfig({
  testDir: 'e2e',
  // On CI a failed test annotates the run, which `npm run ci` can read without signing in.
  ...(process.env.CI && { reporter: [['dot'], ['github']] }),
  use: { baseURL: e2eUrl },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'android', use: { ...devices['Pixel 7'] }, testMatch: mobileSpecs },
    { name: 'iphone', use: { ...devices['iPhone 14'] }, testMatch: mobileSpecs },
  ],
  webServer: {
    command: e2eServer,
    url: `${e2eUrl}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
