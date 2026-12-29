import { defineConfig, devices } from '@playwright/test'

// Own port and database: e2e never touches the dev server on :8787 or its local data.
const port = 8788
const state = '.wrangler/e2e' // relative to apps/api
const mobileSpecs = /(accessibility|core-flow|security)\.spec\.ts/

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'android', use: { ...devices['Pixel 7'] }, testMatch: mobileSpecs },
    { name: 'iphone', use: { ...devices['iPhone 14'] }, testMatch: mobileSpecs },
  ],
  webServer: {
    command: [
      'npm run build -w @finance-wolf/web',
      `rm -rf apps/api/${state}`,
      `npm run db:migrate:local -w @finance-wolf/api -- --persist-to ${state}`,
      `npm exec -w @finance-wolf/api -- wrangler d1 execute finance-wolf --local --persist-to ${state} --file ../../e2e/seed.sql`,
      `npm run dev -w @finance-wolf/api -- --port ${port} --persist-to ${state} --var ENVIRONMENT:development --var DEV_AUTH_EMAIL:e2e@example.test --var 'MEMBERS:{"e2e@example.test":"C"}'`,
    ].join(' && '),
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
