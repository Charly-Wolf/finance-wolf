# Finance Wolf: handoff

Snapshot: 2026-12-30, on top of commit `df3ada2` (FW-082, part 3). Trust Git over this file. Keep it under 50 lines.

## Now
- Everything up to FW-113 is deployed (seen in the owner's screenshots, 2026-12-30), migration `0011` included.
- Phase 1, Cuentas (`docs/ROADMAP.md`), part B; order in `KANBAN.md`. Mockups always match the app.
- Before phase 2, ask about direct debit. Decided: transfers and settlements also ask; with no live opening a marked entry is only voided;
  dollar purchases and settlements are voided and entered again; bill payments before the opening stay refused; a settlement stays limited to today's debt.
- FW-074: Facturas says it is not available (`lib/features.ts`), no PDF share target, empty calendar feed. FW-083: check against the bank, `features/balances/BankCheckSheet.vue`, `apps/api/src/bank-checks.ts`.
  The owner corrects the approximate opening figures before the first check. More money in an own account is only shown. Galicia and
  Mercado Pago are checked too, by Carlos only.
- FW-102 (web security layer): origin check and API headers: `apps/api/src/request-origin.ts`;
  page headers: `apps/web/public/_headers`; logs: `apps/api/src/log-error.ts`. The Access cookie is `Lax` and HttpOnly since 2026-12-30:
  sign-in checked on Android; **pending: Daniela signs out and in on the iPhone**.
- FW-116 (in Review): bottom bar has Movimientos; Ajustes (`features/more`) opens from the avatar in `AppBar.vue`.
- **FW-082** in progress, in 5 commits; the owner approved the plan (2026-12-30). 1 done: a change says what it does to
  the debt (`shared/debt-change.ts`, `lib/debtWording.ts`; Movimientos reads every entry). 2 done: short rows,
  `features/history/DetailSheet.vue`. 3 done: form order, no preset category, payer never moved, chips and names. 4 done:
  "Transferencia" tab (was "Retiro"), turn only while it changes the split, her pesos named "Galicia de Daniela" (the
  owner assumes, for now, that they are all there). The edit sheet keeps the five splits. Left: 5 errors per field, fixed bar, scale icon, close the card, **then remind the owner of the two
  ideas** (`KANBAN.md`, "Ideas"). Ingreso keeps rent preselected. Carlos's placeholder is offered only for euros (no other
  account there) and on an entry that used it ("Sin conciliar"). Mockup states: `page.html#name` (`docs/mockups/states.js`).
- `/impeccable` 4.13.22 is installed in this project only, without its hook, ignored by Git, for `critique` of new mockups.
  Its installer adds a browser bridge (`NativeMessagingHosts/style.impeccable.browser.json`): remove it.

## Production
- The live opening is dated 2026-12-29 (corrected by the owner, Daniela's dollars included); some figures are
  approximate. Entries dated on or before it ask whether they were already included. No bills are loaded;
  passkeys: Carlos on Android, Daniela on iPhone.

## Where things are
- Ledger: `packages/shared/src/{ledger,person-balances,entry-rules}.ts`; writes: `apps/api/src/transactions.ts`
- Categories and income concepts: `apps/api/src/{categories,income-concepts}.ts`
- Entries before the opening, corrections: `packages/shared/src/{before-opening,opening-figures}.ts`, `apps/api/src/opening.ts`
- Bills: `packages/shared/src/obligations.ts`, `apps/api/src/obligations.ts`
- Auth: `apps/api/src/auth.ts`; the signed-in member is `c.get('member').person`. Schema: `apps/api/src/db/schema.ts`; triggers exist only in `apps/api/drizzle/*.sql`
- Web screens and the back gesture: `composables/useNavigation.ts` (no router). Parent scoped styles reach a child's root element.
- Entry form: `components/MovementForm.vue`; API errors are `RequestError` in `lib/api.ts`. Unanswered saves: `lib/entrySaver.ts` (a reload loses the unclear ID). Web: `apps/web/src/features/`; `composables/useViewer.ts` words everything from the viewer's side
## Watch out
- Log errors only with `logError`: Drizzle puts amounts and descriptions in the message.
- The content policy blocks inline scripts, `style=""` attributes, `data:`/`blob:` and other hosts; `e2e/security.spec.ts` checks it.
- `drizzle-kit` may rebuild `account` and drop its trigger; write such migrations by hand.
- A new migration must keep `e2e/seed.sql` valid. E2E uses its own D1 and the port 8788.
- A category used by a bill cannot be archived or deleted. User picker: `/api/dev` (`docs/deploy.md`).
- Generating bills fails without a `rotation` row. Never read `apps/api/.wrangler/prod-copy` (real data).
- Whatever returns entries must pass them through `apps/api/src/privacy.ts`.
- The import scripts are archived; do not run them on the real workbook. Accepted gaps: `docs/technical-plan.md` §8. No browser test signs in as Daniela (API and component tests do).
Check CI with the anonymous GitHub API (`gh` holds the work account). Secrets by name: `MEMBERS`, `CALENDAR_TOKEN`; GitHub: `CLOUDFLARE_DEPLOY_TOKEN`. Deploy: `docs/deploy.md`. Backup: `./backup`, `docs/backup.md`.
