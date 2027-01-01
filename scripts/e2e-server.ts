// The Worker of the e2e tests and of `npm run shot`, with a fresh and fictional database.
// Own port and database: it never touches the dev server on :8787 or its local data.
const port = 8788
const state = '.wrangler/e2e' // relative to apps/api

export const e2eUrl = `http://localhost:${port}`

export const e2eServer = [
  'npm run build -w @finance-wolf/web',
  `rm -rf apps/api/${state}`,
  `npm run db:migrate:local -w @finance-wolf/api -- --persist-to ${state}`,
  `npm exec -w @finance-wolf/api -- wrangler d1 execute finance-wolf --local --persist-to ${state} --file ../../e2e/seed.sql`,
  `npm run dev -w @finance-wolf/api -- --local --port ${port} --persist-to ${state} --var ENVIRONMENT:development --var DEV_AUTH_EMAIL:e2e@example.test --var 'MEMBERS:{"e2e@example.test":"C"}'`,
].join(' && ')
