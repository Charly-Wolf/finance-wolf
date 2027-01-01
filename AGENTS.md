# Finance Wolf — Agent Instructions

Personal project (not Otto). Do not apply Otto/Sparks conventions, skills or tooling here.

## Product

Installable PWA for two siblings (Carlos in Germany, sister in Argentina) to manage Argentine
taxes/utilities, a shared account (legally the sister's, economically 50/50), reciprocal debts,
monthly rental invoicing and documents. Runtime cost is $0/month by default (design D26).
Roadmap and scope: `docs/ROADMAP.md`. Product: `docs/design.md`. Look: `docs/design-system.md`,
read before changing a screen or a mockup. Status and cards: `KANBAN.md`.
The UI has two areas: Cuentas (balances and movements between the siblings) and Facturas (bills by
property).

## Workflow

- Always show proposed file changes and wait for approval before creating/editing files.
- Build only what is in `docs/ROADMAP.md`, one phase at a time. A new idea goes to
  `docs/ideas.md` (`/atajo`) until the owner approves it and gives it a phase.
- Closing a phase needs its exit criteria and the owner's confirmation. Review the next phase's cards
  with the owner before starting it.
- Work in small TDD slices: one kanban card = one testable change = one commit.
- Never commit or push; at the end of a slice propose a commit message.
- Before proposing a commit message, make sure `KANBAN.md` is current (move finished cards).
- Ask when a domain rule is unclear; never invent tax/accounting rules.

## Stack

npm workspaces: `apps/web` (Vue 3, TS, Vite, vite-plugin-pwa, vue-i18n),
`apps/api` (Hono on Cloudflare Workers, Drizzle, D1, R2), `packages/shared` (Zod schemas,
money/date utils). One Worker serves web + API (same origin). Tests: Vitest, Playwright.
TypeScript strict everywhere. Code, identifiers, comments and docs in English.

## Invariants (never break)

- Money: integer minor units + ISO currency code (`ARS`, `USD`, `EUR`). No floats.
  FX rates stored as decimal strings, with source and date.
- Ledger: double entry; every transaction sums to 0 per currency. Append-only:
  corrections are reversal transactions, never in-place edits or deletes.
- IOU (who owes whom) is derived, never stored by hand:
  `ΔIOU(S owes C) = amount × (f_C − b_C)` per currency (see design §6).
- Legal holder and economic owner are separate fields (e.g. pool money in the sister's account).
- Time: instants in UTC; due dates as plain dates (`YYYY-MM-DD`) in
  `America/Argentina/Buenos_Aires`; periods as `YYYY-MM`. Never use JS `Date` for date-only values.
- Documents: write-once, keyed by content hash; soft delete only.
- Valuation FX: dólar oficial (display only; the ledger keeps the real rate used).
- UI: Argentine Spanish with voseo ("guardá", "elegí", "tenés"), never "tú"; all user-facing strings via vue-i18n.
- Secrets: never store clave fiscal or bank passwords. Secrets only via Wrangler/GitHub secrets.
- Free tier by default: a paid service needs the owner's approval, all together under $5/month; Workers CPU is 10 ms/request → heavy work (PDF parsing) client-side.

## Glossary

| Term | Meaning |
|------|---------|
| Monotributo | Simplified Argentine tax regime; monthly payment, category by gross income |
| ARBA (Impuesto Inmobiliario) | Buenos Aires province property tax |
| Partida | Property tax account number (ARBA / municipality) |
| Nomenclatura catastral | Cadastral identification of a property |
| Tasa municipal / ABL | Municipal services charge |
| ARCA (ex AFIP) | Federal tax agency; issues Factura C / CAE |
| Factura C / CAE | Invoice type for monotributistas / its electronic authorization code |
| Débito automático | Automatic bank debit |
| Dólar oficial / MEP / blue | Official / stock-market / informal USD rates |
| ICL / IPC | Rent adjustment indexes (BCRA / INDEC) |
| Pool (P) | Shared 50/50 money held in the sister's account |
| IOU | Net reciprocal debt between the siblings, per currency |
| Obligation | Recurring bill/tax template; instance = one period's occurrence. Called "Facturas" in the UI; code keeps "obligation" |

## Commands

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test, web build and e2e on every push to `main` and on pull requests. Keep it green; Node version comes from `.nvmrc`.

Deploys run in the same workflow, only when the owner asks: `./ship --deploy` (pushes a `deploy-*` tag) or Run workflow with "deploy" ticked. A push alone never deploys. A push to `main` that changes only `KANBAN.md`, `CLAUDE_HANDOFF.md`, `CLAUDE.md`, `AGENTS.md`, `docs/` or `.claude/` runs no CI. Commits are made by the owner with `./ship` (`./ship -h`). Agents never run `./ship`, push tags or trigger the workflow.

The owner can back up production at any time with `./backup` (it pushes a `backup-*` tag; the nightly run stays). The "Backup ahora" button of `npm run board` runs it too. Agents never run it or press that button; they say when to: before a deploy with a migration or a manual change to production data, and after a change to the backup itself. Details: `docs/backup.md`.

```bash
npm install
npm test            # vitest: shared (Node) + api (Workers runtime)
npm run lint        # eslint + prettier --check
npm run format      # prettier --write
npm run typecheck   # tsc -b
npm run db:copy-prod                 # owner only: replaces the local database with a copy of production (real data)
npm run board                        # phase, pending tasks, Kanban and ideas on one page, read from the .md files and kept up to date (:4400, Ctrl+C stops it)
npm run ci                           # the GitHub Actions runs in text, no token (shared cache, 60 requests an hour); exit 0 green, 1 failed, 2 running or unknown
npm run dev                          # owner only: migrates that copy, builds web, serves :8787 (built) and :5173 (hot reload)
npm run types -w @finance-wolf/api   # regenerate worker-configuration.d.ts after editing wrangler.jsonc
npm run db:generate -w @finance-wolf/api       # drizzle-kit: new migration in apps/api/drizzle after editing src/db/schema.ts
npm run build -w @finance-wolf/web   # build the PWA into apps/web/dist (served by the Worker as static assets)
npm run test:e2e                     # Playwright: desktop, Android and iPhone (needs `npx playwright install chromium webkit`); builds web and starts its own Worker on :8788 with a fresh, seeded D1 (e2e/seed.sql)
npm run shot -- "pulse.html#state" "app:screen-balances>screen-history"  # one picture of several mockups or e2e app screens; starts and stops the e2e Worker
npm run icons -w @finance-wolf/web   # regenerate PWA icons from apps/web/public/icon.svg
npm run backup:export                # D1 dump to backups/ (needs `wrangler login`); `npm run backup:drill` loads it into SQLite. Details: docs/backup.md
npx tsx scripts/parse-bills.ts       # parse the PDFs in docs/private/bills (git-ignored real bills); `scripts/` is a Vitest project too
npm run deploy                       # fallback from your machine (needs `wrangler login`); the normal deploy is GitHub Actions. Details: docs/deploy.md
```
