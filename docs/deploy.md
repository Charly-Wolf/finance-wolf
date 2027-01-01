# Deploying Finance Wolf

Production is one Cloudflare Worker (`finance-wolf`) serving the web app and the API, with a D1 database,
behind Cloudflare Access. A deploy happens only when the owner asks for it: a push alone never deploys.

## Deploy

One-time, before the first deploy that has the `DOCS` binding (R2 must be enabled in the Cloudflare dashboard first; it asks for a payment method, free tier is 10 GB):

```bash
npx wrangler r2 bucket create finance-wolf-docs
```

### From GitHub Actions (the normal way)

`npm run ci` shows the runs, their jobs, the failed step with its messages and the time left. It needs no
token; full logs are only on GitHub, signed in.

Either of:

- `./ship --deploy`: commits, pushes and pushes a `deploy-<date>-<time>` tag. With nothing to commit it deploys
  what is already on `main`.
- GitHub → Actions → CI → Run workflow → branch `main`, tick **deploy** (off by default).

A push to `main` that changes only `KANBAN.md`, `CLAUDE_HANDOFF.md`, `CLAUDE.md`, `AGENTS.md`, `docs/` or
`.claude/` starts no run at all. A push that also touches anything else runs everything. Deploy tags are not
filtered, so `./ship --deploy` works after such a push. If a new file is ever read by a check, take it off
`paths-ignore` in `ci.yml` (`scripts/ci-workflow.test.ts` pins the list).

The workflow (`.github/workflows/ci.yml`) runs the checks first, side by side: one job for lint, typecheck and
tests, and one e2e job for each Playwright project (desktop, Android, iPhone), which builds the web app.
If installing the browser hangs, it is tried once more after 90 seconds.
Only if all of them pass does the `deploy` job build the web app, apply pending migrations to the cloud D1 and run
`wrangler deploy`.

- The migrations are applied **without asking**. Run any check on production data before asking for the deploy.
  With a migration, run `./backup` first and wait for it to be green (`docs/backup.md`).
- Only the newest code of `main` is deployed. If newer code reached `main` while the checks ran, the deploy fails:
  ask for it again. Later commits that only change the files of `paths-ignore` do not stop it. Pull requests never deploy.
- A running workflow is not canceled by a newer push. Of the pushes to `main` only the newest waits in line; a
  deploy asked for by hand waits apart.
- Two deploys never run at once.
- The repo is public, so the logs are too: they show migration names and the app URL, never secrets.
- If it fails, read the failed step, fix it and run `./ship --deploy` again.

One-time setup:

1. Cloudflare dashboard → Manage account → Account API tokens → Create Token, custom, only this account:
   the Workers **Editor** role for the Worker `finance-wolf`, and **D1 Edit**. If the dashboard does not offer
   that role, use the "Edit Cloudflare Workers" template and add D1 Edit.
2. GitHub → repo → Settings → Environments → New environment `production`. Under **Deployment branches and
   tags** choose "Selected branches and tags" and add the branch `main` and the tag `deploy-*`. No reviewers.
3. In that environment → Add environment secret: `CLOUDFLARE_DEPLOY_TOKEN`. Not as a repository secret, which
   any pushed branch could read. `CLOUDFLARE_ACCOUNT_ID` is already there for the backup.

Keep this token separate from the backup's `CLOUDFLARE_API_TOKEN`, so each can be revoked alone. Whoever
controls the GitHub account or can push to the repo can use it to change the app: keep two-factor on.

### From your machine (fallback)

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

## Cloudflare Access JWT authentication

The Worker verifies the Cloudflare Access JWT on every `/api/*` request except
`GET /api/calendar/<token>.ics`. The non-secret team domain and application AUD tag are configured
as `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `apps/api/wrangler.jsonc`.

After creating or updating the Access application, set the member mapping as a Worker secret:

```bash
npx wrangler secret put MEMBERS --config apps/api/wrangler.jsonc
```

Paste a JSON object mapping each allowed Access email to `C` or `D`, for example
`{"<carlos-access-email>":"C","<sister-access-email>":"D"}`. Do not put this mapping in
`wrangler.jsonc` or commit real email addresses.

Current setup: Carlos (`C`) and Daniela (`D`) both have access.

For local development only, put `ENVIRONMENT=development`, `DEV_AUTH_EMAIL=<your-access-email>`,
and a local `MEMBERS` mapping in the ignored `apps/api/.dev.vars` file. `DEV_AUTH_EMAIL` is ignored
unless `ENVIRONMENT` is exactly `development` and is never deployed.

To try the app as either sibling, also set `DEV_USER_PICKER=true` there, with both `C` and `D` in
`MEMBERS`. With `npm run dev` running, open `http://localhost:8787/api/dev`:
`carlos.localhost` and `daniela.localhost` sign in as that person, and other local hosts keep
`DEV_AUTH_EMAIL`. It works through the Vite dev server too.

## Local copy of the production data

The local app has one database: a copy of production, in `apps/api/.wrangler/prod-copy`.

```bash
npm run db:copy-prod    # reads production: exports the cloud D1 and loads it in the local copy
npm run dev             # migrates the copy, builds the web app, serves :8787 (built) and :5173 (hot reload)
```

`npm run dev` runs with `--local`: Workers AI is off, so transcribing answers an error there.
`db:copy-prod` needs `wrangler login`; the database may not answer for a few seconds while it is exported.
It works with `dev` running or stopped: the new data is loaded and migrated apart, and then replaces the
contents of the copy in one transaction, so a failure or Ctrl-C keeps the old copy. Reload the page to see the
new data. Changes made locally are lost. Only row counts are printed.

`dev` fails without a copy or with a busy port. The e2e database is separate and fictional, and documents (R2)
are not copied. The copy is real data in plaintext: to delete it, stop `dev` and remove the `prod-copy`
folder. `apps/api/.wrangler/state`, the local database used before, is no longer used.

## Calendar feed (ICS)

`GET /api/calendar/<token>.ics` is read by Google Calendar, which cannot log in, so it must bypass Access. The secret token in the URL is its only protection (wrong token → 404).

One-time setup:

1. Generate a token and store it as a Worker secret (never in git): `openssl rand -hex 24`, then `npx wrangler secret put CALENDAR_TOKEN --config apps/api/wrangler.jsonc` and paste it.
2. Zero Trust → Access → Applications → add a second self-hosted application for `finance-wolf.cardan1990.workers.dev` with path `/api/calendar`, policy action **Bypass**, include **Everyone**. A more specific path takes precedence over the main application.
3. Subscribe in Google Calendar on the web: Other calendars → From URL → `https://finance-wolf.cardan1990.workers.dev/api/calendar/<token>.ics`. It then syncs to the Android Calendar app.

If the token leaks, run step 1 again with a new value and re-subscribe.

## Where things are configured

| What | Where |
|------|-------|
| Worker, static assets, D1 and R2 bindings | `apps/api/wrangler.jsonc` (`DB` binding with `database_id`, `DOCS` binding to bucket `finance-wolf-docs`) |
| Schema and migrations | `apps/api/src/db/schema.ts`, `apps/api/drizzle/` |
| Login (Cloudflare Access) | Cloudflare dashboard → Zero Trust → Access → Applications → `finance-wolf` |
| Allowed users | Access policy "Allow Carlos" (both emails) |
| Login method | Passkeys only; see [Login with passkeys](#login-with-passkeys) |
| Session length | Access application, Session Duration (30 days) |
| Session cookie | Access application → Advanced settings → Cookie settings: SameSite `Lax`, HttpOnly on (2026-12-30). Not `Strict`: it can cause a redirect loop |
| Protective headers | Page: `apps/web/public/_headers`. API: `apps/api/src/request-origin.ts`, because Cloudflare does not apply `_headers` to Worker responses |

There are no passwords or connection strings in the repo. The Worker reaches D1 through the binding.

## Login with passkeys

Passkeys is the only login method on the `finance-wolf` Access application (One-time PIN was removed).
A passkey is unlocked with the device's fingerprint, face or PIN. The Access policy still decides who
gets in.

- Settings: Zero Trust → Integrations → Identity providers → Passkeys, and Zero Trust → Access controls →
  Applications → `finance-wolf` → Edit → Login methods.
- Enroll (first time, a new device, or after losing a passkey): on the Access login page choose
  "Sign in with a passkey" → "Don't have a passkey? Set one up", verify with the code Access emails,
  name the passkey and follow the device prompts. The email must already be in the Access policy.
- Remove a passkey (lost device): Zero Trust → Team & Resources → Users → the user → User identity →
  Passkeys → Delete. This does not end open sessions; revoke those separately.
- Because enrolling relies on an emailed code, whoever controls an allowed mailbox can enroll a passkey.
- Sign-in works on Android (Carlos) and iPhone (Daniela).

Source: [Cloudflare passkeys docs](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/passkeys/).

## Log in and out

- Machine: `npx wrangler login` (use `BROWSER=none` and paste the printed URL into the right browser profile),
  `npx wrangler whoami` to check the account, `npx wrangler logout` to remove the token.
- App session (cookie `CF_Authorization`): log out at `/cdn-cgi/access/logout` on the app URL.
  Revoke all of a user's sessions in Zero Trust → Access.

## Schema changes

1. Edit `apps/api/src/db/schema.ts`.
2. `npm run db:generate -w @finance-wolf/api` and commit the new file in `apps/api/drizzle/`.
3. The deploy applies it. Migrations are forward-only: never edit a migration that was already deployed.

## Troubleshooting

- `No configuration file found` → you ran Wrangler outside `apps/api`; use the npm scripts from the repo root.
- Health check: `GET /api/health` should return `{"status":"ok","db":"ok"}` (behind Access, check it in the logged-in browser).
- `wrangler d1 create` asks to add the binding to the config → answer **no**; the binding is named `DB` in this repo.
