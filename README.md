# Finance Wolf

Command sheet. Run everything from the repo root, with the Node version in `.nvmrc`.

🔴 changes production · 🟡 reads production (real data)

## Run

First time: the local login settings are in [docs/deploy.md](docs/deploy.md#cloudflare-access-jwt-authentication).

```bash
npm install
npm run db:migrate:local -w @finance-wolf/api   # also after pulling a new migration
npm run build -w @finance-wolf/web
npm run dev -w @finance-wolf/api                # http://localhost:8787 (user picker: /api/dev)
npm run dev -w @finance-wolf/web                # second terminal: hot reload
```

## Production copy

Stop `dev` first. Details: [docs/deploy.md](docs/deploy.md#local-copy-of-the-production-data).

```bash
npm run db:copy-prod    # 🟡 exports the cloud D1 into a local copy
npm run dev:prod-copy   # serves the copy on :8787
rm -rf apps/api/.wrangler/prod-copy   # when done: it is real data in plaintext
```

## Backup

Needs `npx wrangler login`. Details: [docs/backup.md](docs/backup.md).

```bash
npm run backup:export   # 🟡 dumps the cloud D1 to backups/finance-wolf.sql
npm run backup:drill    # loads the dump and prints rows per table
```

Do not paste the export output anywhere: it has a link that downloads the whole database.

## Restore

Decrypts a nightly backup and checks that it loads. It overwrites `backups/finance-wolf.sql`. Needs
`brew install age` and the `age-key.txt` from the password manager; delete that file afterwards.

```bash
git clone git@github-charly:Charly-Wolf/finance-wolf-backups.git ../finance-wolf-backups
mkdir -p backups
age -d -i age-key.txt ../finance-wolf-backups/finance-wolf-YYYY-MM-DD.sql.age > backups/finance-wolf.sql
npm run backup:drill
```

There is no command yet to load a backup into production.

## Tests

```bash
npm test
npm run lint
npm run format      # fixes what Prettier reports
npm run typecheck
npx playwright install chromium webkit   # once
npm run test:e2e
```

## Ship

Commits everything, pushes and deploys, stopping at the first error. It only asks for the commit
message; with nothing to commit it goes on to push and deploy. It deploys only from `main`.

```bash
./ship               # 🔴 commit, push, deploy
./ship --no-deploy   # commit and push
./ship --no-push     # 🔴 commit and deploy: production gets code that GitHub does not have
./ship --ask         # 🔴 also asks whether to push and to deploy
```

The checks of `npm run deploy` run after the push: if they fail, the commit is already on GitHub.

## Deploy

After CI is green on the commit. Details: [docs/deploy.md](docs/deploy.md).

```bash
npm run deploy   # 🔴 checks, builds, migrates the cloud D1 and deploys
```
