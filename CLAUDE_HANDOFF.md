# Finance Wolf: handoff

Snapshot: 2027-01-02, on top of commit `07c3cd1`. Trust Git over this file. Under 4,000 characters; "Now" in 8 lines at most.

## Now
- Phase 1, Cuentas (`docs/ROADMAP.md`): FW-155 (duplicate warning, only in the new-movement screen, always on) is done. FW-156 to FW-159 (say a movement in one sentence) are done, and so are FW-160 to FW-162 (own microphone). Closing the phase needs its exit criteria and the owner's confirmation, not before 2027-01-13; there is no bank check yet of the common pesos or of the dollars held there.
- **FW-171** (category and concept picker) is coded, in progress: it moves to Review once FW-167 to 169 are checked. Then FW-170.
- **FW-173** (account buttons with logo and initials) and **FW-174** (for whom by initials) are in Review.
- **Pending:** check FW-174, FW-173, FW-167, FW-168 and FW-169 on the phones after their deploy. Daniela signs out and in on the iPhone (FW-102). The owner corrects the approximate opening figures before the bank checks.
- Before phase 2, ask about direct debit and the uneven split (`KANBAN.md`, Phase 2).
- Message rules (owner, 2027-01-02): dollars that name no owner are the split withdrawal, with twice the pesos said as withdrawn ("Daniela compró" are hers, "Daniela sacó/transfirió X… compró/me pasó" is split, "me compró" is split); Daniela paying in pesos, and income in pesos, use the common account.
- Decided: transfers and settlements also ask about the opening; with no live opening a marked entry is only voided; dollar purchases are edited in their own form (FW-152), settlements are voided and entered again; bill payments before the opening stay refused; a settlement stays limited to today's debt; Carlos alone checks Galicia and Mercado Pago.

## Production
- Live opening dated 2026-12-29, Daniela's dollars included. Some figures are approximate and a note under the debt says so (`balances.debtNote`): remove it once corrected. No bills loaded. Migrations applied up to `0012`. Passkeys: Carlos on Android, Daniela on iPhone.

## Where things are
- Ledger: `packages/shared/src/{ledger,person-balances,entry-rules,debt-change}.ts`; writes: `apps/api/src/transactions.ts`
- Opening: `packages/shared/src/{before-opening,opening-figures}.ts`, `apps/api/src/opening.ts`
- In `apps/api/src`: `movements`, `categories`, `income-concepts`, `bank-checks`, `obligations` (also in shared), `privacy`, `request-origin`, `auth` (the member is `c.get('member').person`). Schema: `db/schema.ts`; triggers only in `apps/api/drizzle/*.sql`
- In `apps/web/src`: navigation and back gesture `composables/{useNavigation,useBackStack}.ts` (no router; every `BottomSheet` joins); `useViewer` words everything from the viewer's side; `useSettings`, `useHiddenCard`; entry forms `components/{MovementForm,UsdPurchaseForm}.vue`; unanswered saves `lib/entrySaver.ts`; API errors `RequestError` in `lib/api.ts`; Facturas is off in `lib/features.ts` (FW-074)
- Mockups: states are `page.html#name`; a new screen needs its section and menu link in `docs/mockups/index.html`; `data-views` marks figures with her view

## Watch out
- Log errors only with `logError`: Drizzle puts amounts and descriptions in the message.
- Whatever returns entries passes them through `privacy.ts`.
- The content policy blocks inline scripts, `style=""`, `data:`/`blob:` and other hosts (`e2e/security.spec.ts`).
- `drizzle-kit` may rebuild `account` and drop its trigger: write such migrations by hand. A migration must keep `e2e/seed.sql` valid.
- A category used by a bill cannot be archived or deleted. Generating bills fails without a `rotation` row.
- Parent scoped styles reach a child's root element.
- `npm run mockups` sometimes marks `movements.html#load-error`/`#no-results`, `quick-add.html#usd` and `splash.html` as changed when they are not.
- The import scripts are archived: never run them on the real workbook. Accepted gaps: `docs/technical-plan.md` §8. No browser test signs in as Daniela.
