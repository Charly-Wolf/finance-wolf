# Deploying Finance Wolf

Production is one Cloudflare Worker (`finance-wolf`) serving the web app and the API, with a D1 database,
behind Cloudflare Access. Deploys are manual: CI never deploys.

## Deploy

One-time, before the first deploy that has the `DOCS` binding (R2 must be enabled in the Cloudflare dashboard first; it asks for a payment method, free tier is 10 GB):

```bash
npx wrangler r2 bucket create finance-wolf-docs
```

From the repo root, after CI is green on the commit you want to ship:

```bash
npm run deploy
```

It runs, in order, and stops at the first failure:

1. `npm run lint`, `npm run typecheck`, `npm test`
2. `npm run build -w @finance-wolf/web`
3. `npm run db:migrate:remote -w @finance-wolf/api` (applies new Drizzle migrations to the cloud D1; confirm with `y`)
4. `npm run deploy -w @finance-wolf/api` (`wrangler deploy`)

Always run it from the repo root. Inside `apps/api` the script only runs `wrangler deploy` and skips the checks.

Live URL: `https://finance-wolf.cardan1990.workers.dev`

## Where things are configured

| What | Where |
|------|-------|
| Worker, static assets, D1 and R2 bindings | `apps/api/wrangler.jsonc` (`DB` binding with `database_id`, `DOCS` binding to bucket `finance-wolf-docs`) |
| Schema and migrations | `apps/api/src/db/schema.ts`, `apps/api/drizzle/` |
| Login (Cloudflare Access) | Cloudflare dashboard → Zero Trust → Access → Applications → `finance-wolf` |
| Allowed users | Access policy "Allow Carlos" (add the sister's email as a second Include value) |
| Login methods | Zero Trust → Settings → Authentication → Login methods (One-time PIN) |
| Session length | Access application, Session Duration (30 days) |

There are no passwords or connection strings in the repo. The Worker reaches D1 through the binding.

## Log in and out

- Machine: `npx wrangler login` (use `BROWSER=none` and paste the printed URL into the right browser profile),
  `npx wrangler whoami` to check the account, `npx wrangler logout` to remove the token.
- App session (cookie `CF_Authorization`): log out at `/cdn-cgi/access/logout` on the app URL.
  Revoke all of a user's sessions in Zero Trust → Access.

## Schema changes

1. Edit `apps/api/src/db/schema.ts`.
2. `npm run db:generate -w @finance-wolf/api` and commit the new file in `apps/api/drizzle/`.
3. `npm run deploy` applies it. Migrations are forward-only: never edit a migration that was already deployed.

## Troubleshooting

- `No configuration file found` → you ran Wrangler outside `apps/api`; use the npm scripts from the repo root.
- Health check: `GET /api/health` should return `{"status":"ok","db":"ok"}` (behind Access, check it in the logged-in browser).
- `wrangler d1 create` asks to add the binding to the config → answer **no**; the binding is named `DB` in this repo.
