# Finance Wolf: handoff

Snapshot: 2026-12-29, on top of commit `4dde867`. Trust Git over this file. Keep it under 50 lines.

## Now
- Phase 1, Cuentas (`docs/ROADMAP.md`).
- Everything up to FW-096 is deployed and checked by the owner (2026-12-29).
- Plan reviewed with the owner (2026-12-29): phase 1 has part A (figures to trust) and part B (easy to understand).
  New cards: FW-101, FW-102, FW-103, FW-104. FW-072 and FW-073 were merged into others; FW-095 left the phase.
- Found on a local copy: a future date already counts in today's balance, negative amounts are accepted (FW-101),
  and the API does not check where a write comes from (FW-102).
- Before phase 2, remind the owner to find out about direct debit; it is not decided.
- Decided: transfers and settlements also ask; with no live opening a marked entry is only voided;
  dollar purchases and settlements are voided and entered again; bill payments before the opening
  stay refused; a settlement stays limited to today's debt.
- Next: **FW-069**. Check CI with the anonymous GitHub API; `gh` here holds the work account only.

## Production
- A live opening balance dated 2026-12-28 holds approximate figures; the owner corrects them later.
  Entries dated on or before it ask whether they were already included.
- Daniela's opening dollars are not loaded; the owner does not know the figure.
- No bills are loaded. Both siblings sign in with passkeys, Carlos on Android and Daniela on iPhone.
- The calendar feed serves a fake event for "tomorrow", so it seems to repeat every day (FW-074).

## Where things are
- Ledger: `packages/shared/src/ledger.ts`, `person-balances.ts`; writes: `apps/api/src/transactions.ts`
- Entries before the opening: `packages/shared/src/before-opening.ts`, `apps/api/src/opening.ts`
- Bills: `packages/shared/src/obligations.ts`, `apps/api/src/obligations.ts`
- Auth: `apps/api/src/auth.ts`; the signed-in member is `c.get('member').person`
- Schema: `apps/api/src/db/schema.ts`; triggers exist only in `apps/api/drizzle/*.sql`
- Web screens and the back gesture: `composables/useNavigation.ts` (no router)
- Web: `apps/web/src/features/`; `composables/useViewer.ts` words everything from the viewer's side
- The entry form is `components/MovementForm.vue`; API errors are `RequestError` in `lib/api.ts`

## Watch out
- `drizzle-kit` may rebuild `account` and drop its trigger; write such migrations by hand.
- A new migration must keep `e2e/seed.sql` valid. E2E uses its own D1 and the port 8788.
- A category used by a bill cannot be archived or deleted.
- Local user picker: `apps/api/src/dev-picker.ts`, page at `/api/dev` (`docs/deploy.md`).
- Parent scoped styles reach a child component's root element.
- Generating bills fails without at least one `rotation` row.
- Never read `apps/api/.wrangler/prod-copy`: it is real data.
- The import scripts are archived; do not run them on the real workbook.
- Until FW-069, if Daniela voids the opening and enters it again, Carlos's hidden balances are lost.
- Whatever returns entries must pass them through `apps/api/src/privacy.ts`.
- Accepted gaps: `docs/technical-plan.md` §8.

## Manual operations
Secrets by name: `MEMBERS`, `CALENDAR_TOKEN`. Deploy: `docs/deploy.md`. Backup: `docs/backup.md`.
