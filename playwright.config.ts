import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:8787' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build -w @finance-wolf/web && npm run db:migrate:local -w @finance-wolf/api && npm run dev -w @finance-wolf/api -- --var ENVIRONMENT:development --var DEV_AUTH_EMAIL:e2e@example.test --var 'MEMBERS:{"e2e@example.test":"C"}'`,
    url: 'http://localhost:8787/api/health',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
