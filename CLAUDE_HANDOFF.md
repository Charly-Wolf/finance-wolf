# Finance Wolf: handoff

Snapshot: 2026-12-29, on top of commit `e33a762` plus FW-110. Trust Git over this file. Keep it under 50 lines.

## Now
- Phase 1, Cuentas (`docs/ROADMAP.md`).
- Everything up to FW-096, FW-069 and FW-101 is deployed and checked by the owner (2026-12-29).
- Phase 1 has part A (figures to trust) and part B (easy to understand); order in `KANBAN.md`.
- Before phase 2, remind the owner to find out about direct debit. Decided: transfers and settlements also ask; with no live opening a marked entry is only voided;
  dollar purchases and settlements are voided and entered again; bill payments before the opening
  stay refused; a settlement stays limited to today's debt.
- FW-105 (dollar purchase wording), FW-109 (pesos and dollars side by side) and FW-110 (quiet Movimientos
  rows) are done, not deployed.
- FW-074 is done, not deployed: Facturas says it is not available (`lib/features.ts`), no PDF share target,
  empty calendar feed. After the deploy, Android and Google Calendar may take a day or more to notice.
- FW-039 is done: the drill checks the ledger, after the nightly copy is stored; `db:copy-prod` skips it.
- FW-108 is done: the owner backs up on demand with `./backup` (`docs/backup.md`); agents never run it. A `./backup` run was green on real data (2026-12-29), drill included.
- FW-097 is done (editable income concepts), not deployed. Migration `0010`: `./backup` before deploy, `db:migrate:local` to see it locally.
- Next: **FW-083** (mockup first). Bank interest accounts: `P:BankInterest(:USD)`.

## Production
- A live opening balance dated 2026-12-28 holds approximate figures; the owner corrects them later.
  Entries dated on or before it ask whether they were already included.
- Daniela's opening dollars are not loaded; the owner does not know the figure.
- No bills are loaded; both siblings sign in with passkeys, Carlos on Android and Daniela on iPhone.
- Until FW-074 is deployed, the calendar feed serves a fake event every day.

## Where things are
- Ledger: `packages/shared/src/{ledger,person-balances,entry-rules}.ts`; writes: `apps/api/src/transactions.ts`
- Categories and income concepts: `apps/api/src/{categories,income-concepts}.ts`
- Entries before the opening, corrections: `packages/shared/src/{before-opening,opening-figures}.ts`, `apps/api/src/opening.ts`
- Bills: `packages/shared/src/obligations.ts`, `apps/api/src/obligations.ts`
- Auth: `apps/api/src/auth.ts`; the signed-in member is `c.get('member').person`
- Schema: `apps/api/src/db/schema.ts`; triggers exist only in `apps/api/drizzle/*.sql`
- Web screens and the back gesture: `composables/useNavigation.ts` (no router). Parent scoped styles reach a child's root element.
- Web: `apps/web/src/features/`; `composables/useViewer.ts` words everything from the viewer's side
- The entry form is `components/MovementForm.vue`; API errors are `RequestError` in `lib/api.ts`

## Watch out
- `drizzle-kit` may rebuild `account` and drop its trigger; write such migrations by hand.
- A new migration must keep `e2e/seed.sql` valid. E2E uses its own D1 and the port 8788.
- A category used by a bill cannot be archived or deleted. User picker: `/api/dev` (`docs/deploy.md`).
- Generating bills fails without a `rotation` row. Never read `apps/api/.wrangler/prod-copy` (real data).
- The import scripts are archived; do not run them on the real workbook.
- Whatever returns entries must pass them through `apps/api/src/privacy.ts`.
- Accepted gaps: `docs/technical-plan.md` §8. No browser test signs in as Daniela (API and component tests do).

## Manual operations
Check CI with the anonymous GitHub API (`gh` holds the work account). Secrets by name: `MEMBERS`, `CALENDAR_TOKEN`; GitHub: `CLOUDFLARE_DEPLOY_TOKEN`. Deploy: `docs/deploy.md`. Backup: `./backup`, `docs/backup.md`.
