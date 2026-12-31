# Finance Wolf: handoff

Snapshot: 2026-12-31, on top of commit `baa1ce4`. Trust Git over this file. Keep it under 50 lines.
## Now
- Migration `0012` (category groups) applied locally and in production. Phase 1, Cuentas (`docs/ROADMAP.md`), part B. Mockups always match the app.
- Before phase 2, ask about direct debit; decided: transfers and settlements also ask; with no live opening a marked entry is only voided;
  dollar purchases and settlements are voided and entered again; bill payments before the opening stay refused; a settlement stays limited to today's debt.
- FW-074: Facturas says it is not available (`lib/features.ts`), no PDF share target, empty calendar feed. FW-083: check against the bank, `features/balances/BankCheckSheet.vue`, `apps/api/src/bank-checks.ts`.
  The owner corrects the approximate opening figures first. More money in an own account is only shown; Carlos alone checks Galicia and Mercado Pago.
- FW-102 (web security): `apps/api/src/{request-origin,log-error}.ts`, `apps/web/public/_headers`. Access cookie `Lax` and
  HttpOnly, sign-in checked on Android; **pending: Daniela signs out and in on the iPhone**.
- **FW-115** (done, checked on Android): back closes the top sheet, then returns a screen (`composables/useBackStack.ts`, one history
  entry per level; every `BottomSheet` joins it). `useResume` + `useLoad().refresh` read again on return.
- Forms are `novalidate` (`components/FieldError.vue`). Mockup states: `page.html#name`. Movimientos reads `GET /api/movements` (`apps/api/src/movements.ts`, 30 a page, debt from the whole ledger);
  filters and place last until a reload (`features/history/movementMemory.ts`).
- `npm run mockups` screenshots every figure (both views) and shows "Actual / Nuevo" only where it looks different (`scripts/mockups.ts`, `docs/mockups/gallery.js`). Known: `movements.html#load-error`/`#no-results`, `quick-add.html#usd` and `splash.html` sometimes show as changed when they are not. A new screen needs its section and menu link in `docs/mockups/index.html`; `data-views` marks figures with her view.
- `/impeccable` (ignored by Git): `critique` new mockups, then remove `style.impeccable.browser.json`.
- **FW-071A** done, deployed and checked on both phones: Resumen and Saldos share `components/{CommonTotal,OwnDollars,OtherPart,
  BalanceSum,FoldSection}.vue`; the sums come from `people` (`poolMinor`, `ownMinor`). **FW-071C** done and checked on both phones: failed bank checks
  come from `lib/failedChecks.ts` through `part` in `GET /api/bank-checks`; **FW-122** done and checked on both phones: the days until a
  match is old are chosen in Ajustes (`GET`/`PUT /api/settings`).
- **FW-125** (design system: `apps/web/src/tokens.css`, `docs/design-system.md`), **FW-128** and **FW-129** (boxes on what changed, `docs/mockups/marks.js`; every screen includes it) and **FW-127** (values only in the tokens; a test enforces it) are closed.
- **FW-130** (filter Movimientos by person; `splitOf` in `packages/shared/src/movements.ts`) checked by the owner and archived.
- **FW-131** done and checked by the owner: one local database, the production copy (`scripts/{dev,copy-prod}.ts`). Agents check the app only on the e2e database. **FW-133** (pesos in a purchase row) checked and archived. **FW-132** (fold months) and **FW-134** (flying bills on a dollar purchase, `public/logos/usd-purchase.svg`) are in Review, with **FW-135** (income as a filled green pill): the owner checks all three on the phone. **FW-136** (counts per month, `counts` in `GET /api/movements`, `MonthPills.vue`) is in Review too: four there, so no new card until they are checked.
- **FW-124** (`apps/web/src/splash.css`; `npm run icons` cuts from `public/icon-full.svg`), **FW-123** and the other phase 1 cards are checked. Money cards have an eye; settings are per person (`app_meta` `settings:C|D`,
  `composables/{useSettings,useHiddenCard}.ts`); the eye lasts until the app is left. Debt: `features/balances/DebtCard.vue`,
  `packages/shared/src/debt-change.ts`. Closing phase 1 needs its exit criteria and the owner's confirmation.
- Phase 1 (2026-12-30): no bank check yet of the common pesos or dollars held there; no close before 2027-01-13.
## Production
- The live opening is dated 2026-12-29 (corrected by the owner, Daniela's dollars included); some figures are
  approximate, and a note under the debt says so (`balances.debtNote`): remove it once they are corrected. Entries dated on or before it ask whether they were already included. No bills are loaded;
  passkeys: Carlos on Android, Daniela on iPhone.
## Where things are
- Ledger: `packages/shared/src/{ledger,person-balances,entry-rules}.ts`; writes: `apps/api/src/transactions.ts`
- Categories, income concepts: `apps/api/src/{categories,income-concepts}.ts`
- Before the opening, corrections: `packages/shared/src/{before-opening,opening-figures}.ts`, `apps/api/src/opening.ts`
- Bills: `obligations.ts` in `packages/shared/src` and `apps/api/src`. Auth: `apps/api/src/auth.ts`; the signed-in member is `c.get('member').person`. Schema: `apps/api/src/db/schema.ts`; triggers exist only in `apps/api/drizzle/*.sql`
- Web screens and the back gesture: `composables/useNavigation.ts` (no router). Parent scoped styles reach a child's root element.
- Entry form: `components/MovementForm.vue`; API errors are `RequestError` in `lib/api.ts`. Unanswered saves: `lib/entrySaver.ts` (a reload loses the unclear ID). Web: `apps/web/src/features/`; `composables/useViewer.ts` words everything from the viewer's side
## Watch out
- Log errors only with `logError`: Drizzle puts amounts and descriptions in the message.
- The content policy blocks inline scripts, `style=""` attributes, `data:`/`blob:` and other hosts; `e2e/security.spec.ts` checks it.
- `drizzle-kit` may rebuild `account` and drop its trigger; write such migrations by hand.
- A new migration must keep `e2e/seed.sql` valid. E2E uses its own D1 and the port 8788.
- A category used by a bill cannot be archived or deleted. User picker: `/api/dev` (`docs/deploy.md`). Generating bills fails without a `rotation` row. Never read `apps/api/.wrangler/prod-copy` (real data).
- Whatever returns entries passes them through `apps/api/src/privacy.ts`. The import scripts are archived; never run
  them on the real workbook.
- Accepted gaps: `docs/technical-plan.md` §8. No browser test signs in as Daniela.
Check CI with the anonymous GitHub API (`gh` holds the work account). Secrets by name: `MEMBERS`, `CALENDAR_TOKEN`; GitHub: `CLOUDFLARE_DEPLOY_TOKEN`. Deploy: `docs/deploy.md`. Backup: `./backup`, `docs/backup.md`.
