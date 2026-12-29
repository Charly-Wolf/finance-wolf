# Finance Wolf: handoff

Snapshot: 2026-12-29, on top of commit `ea866f9`. Trust Git over this file. Keep it under 50 lines.

## Now
- Phase 1, Cuentas (`docs/ROADMAP.md`). FW-086 (local production copy) is committed (`ea866f9`); the owner ran it
  and reports the local app works.
- FW-089 is done (`6a3b4b9`): the owner checked that the Backup log shows no link.
- FW-090 (no shared dollars) is in Review: waits for commit and deploy; no migration. Production shows
  US$ 0,00 shared dollars.
- FW-091 ("Resumen", coloured debt sentences) is in Review: waits for commit and deploy.
- E2E is flaky locally: now and then a save is not confirmed in 5 s (different tests); cause unknown.
  The settlement sheet test's debt colour check fails in some parallel runs (shared D1).
- FW-068 is committed and waits for deploy. FW-088 is done: the Backup run on `1965aa8` passed and stored the dump.
- FW-073A (thousands dots in amounts) is in Review: waits for commit and deploy. A dot is now the thousands
  separator: `1.234` is 1234. Review is full: ask the owner first.
- Next: **FW-087**, then **FW-092** (category icons, mockup first), Sonnet; then FW-069 (Opus). One session each.
- Check CI with the anonymous GitHub API; `gh` here holds the work account only.

## Production
- A live opening balance dated 2026-12-28 holds approximate figures; the owner corrects them later.
  Entries dated on or before it are refused (FW-070).
- Daniela's opening dollars are not loaded; the owner does not know the figure.
- No bills are loaded. Both siblings sign in with passkeys, Carlos on Android and Daniela on iPhone.
- The calendar feed serves a fake event for "tomorrow", so it seems to repeat every day (FW-074).

## Where things are
- Ledger: `packages/shared/src/ledger.ts`, `person-balances.ts`; writes: `apps/api/src/transactions.ts`
- Bills: `packages/shared/src/obligations.ts`, `apps/api/src/obligations.ts`
- Auth: `apps/api/src/auth.ts`; the signed-in member is `c.get('member').person`
- Schema: `apps/api/src/db/schema.ts`; triggers exist only in `apps/api/drizzle/*.sql`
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
