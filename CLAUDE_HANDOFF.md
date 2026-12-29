# Finance Wolf: handoff

Snapshot: 2026-12-29, FW-065 on top of commit `c6730e1`. Verify against Git before relying on it.

## 1. Scope and source of truth
Product: `docs/design.md`. Contracts and backlog: `docs/technical-plan.md`. Status: `KANBAN.md`.
Rules: `AGENTS.md`. Where design and technical plan differ, the technical plan refines the ledger.

## 2. Environment and stack
Node from `.nvmrc`; npm workspaces; Vue PWA, Hono Worker, D1, R2, Drizzle, Zod.
Start Claude with a clean environment:

```bash
env -i HOME="$HOME" USER="$USER" LOGNAME="$LOGNAME" SHELL="$SHELL" PATH="$PATH" \
  TERM="$TERM" LANG="${LANG:-en_US.UTF-8}" TMPDIR="$TMPDIR" \
  claude
```

The Cloudflare connector reaches the production account. `.claude/settings.json` asks before
account access and denies Supabase, private files, commit, push, deploy and secrets. These rules
prevent accidents; they are not isolation.

## 3. Workflow rules
Approval before edits, one card, TDD, user-only commit/push/deploy.

## 4. Product and domain model
Two members: C (Carlos) and D (Daniela). P is the 50/50 pool, legally held by D.
Obligation template -> monthly instance -> paid or skipped resolution.

## 5. Current implementation state
Ledger, balances, quick add, obligations and Pulse are implemented. The UI is Spanish only.
The ICS endpoint still serves the FW-004 fake event. The inbox stores PDFs in R2 without a DB row.

FW-065: `hasEur` (`lib/eur.ts`) over `/api/balances`; `composables/useEurInUse.ts` is called by
`QuickAddScreen`, `EditSheet` and `OpeningScreen`; `MovementForm` takes `showEur`. While loading or on
failure EUR stays hidden. With every EUR amount at zero the app cannot record a first EUR movement.
Lint, typecheck, 864 tests, web build and 78 e2e tests (2 skipped) passed. In Review, commit pending.

## 6. Working tree
Uncommitted changes belong to the user until committed. Check: `git status --short --branch`.

## 7. Completed slices
FW-002 to FW-005, FW-007, FW-008, FW-010 to FW-016, FW-018 to FW-029, FW-029A, FW-041 to FW-043.
FW-045: logout and `GET /api/login` (session section on Más).
FW-046: Spanish only.
FW-029B: Obligations and Mark Paid parity.
FW-047: forms default to today (Buenos Aires).
FW-048: login screen; API calls go through `apiFetch` (`apps/web/src/lib/apiFetch.ts`; session state in `composables/useSession.ts`), which does not
follow redirects, so an expired Access session is not mistaken for being offline.
Login: the owner made Passkeys the only Access login method (One-time PIN removed); Android sign-in works.
iPhone is tested after the owner approves the whole app on Android.
In Review, owner action pending: FW-001, FW-006, FW-009, FW-044 (CI run), FW-045 (logout and sign-in on a real device), FW-046 (CI run), FW-029B (CI run), FW-047 (CI run), FW-048 (CI run, screen check on Android).
FW-051: `App.vue` split; web layout rules are in `CLAUDE.md`. In Review, CI run pending.
FW-052: shared logic is in `apps/web/src/lib/` and `composables/`. In Review, CI run pending.
FW-053: Obligations lives in `features/obligations/`; the screen keeps the API calls and `PaymentSheet`
only emits the request. Shared style rules are in `obligations.css`. In Review, CI run pending.
FW-054: Pulse, Quick Add and Balances live in `features/{pulse,quick-add,balances}/`; `SettlementForm`
only emits the request. A parent's scoped rules also reach a child component's root element, so check
specificity when extracting one. No screens remain at the top of `src/`. In Review, CI run pending.
FW-029C: Balances and Quick Add parity, done ahead of FW-049/050. Shared `BottomSheet`, `AccountTiles`,
`IouEffect` and `lib/iouEffect.ts`; IOU effects come from the shared ledger. In Review, CI run pending.
FW-049: `POST /api/transactions/:id/replace`. Committed inside `ab267d4`, whose message says FW-054.
In Review, CI run pending.
FW-050A: History screen (`features/history/`), opened from Saldos: entries by month and void, dated as
the original. `GET /api/transactions` adds `reversedById`. The API does not tell an edit from a void.
In Review, CI run pending.

FW-050B: Editar in History for what Quick Add writes, saved through `/replace`. `presetFromTransaction` is the
inverse of `buildPreset` (a shared centavo reads back as Mío, stored identically). The form is
`components/MovementForm.vue` and `lib/quickAdd.ts`. In Review, CI run pending.

FW-055: mockups split into Cuentas and Facturas, navigation A. Done.
FW-056: the web app follows them (`components/AreaSwitch.vue`, area header in `AppBar`, Pulso in two
blocks, movement rows). Code names stay `obligations`/`balances`. Mockups must be updated whenever the
plan changes the design. Committed in `10fef84`. In Review, CI run pending.

FW-059A: `buildOpening` in `packages/shared/src/ledger.ts`; migration `0005_opening.sql` (equity accounts
and trigger `txn_finalize_opening_rules`); 409 codes via `openingRuleResponse` in `transactions.ts`.
Committed in `d929780`. In Review, CI run pending.

FW-059B: `features/opening/`, opened from Más. The entry is built in the browser with `buildOpening`; the
live opening is found by listing every transaction. `RequestError` carries the API error code and
`isBeforeCutoff` drives the message on Quick Add, settlement, Mark Paid and History edit.
Committed in `cb76606`. In Review, CI run pending.

FW-060A: preset `shared-income` (`receivingAccountId`, `incomeAccountId`), shares `splitPoolAmount(-amount)`,
kind `income`. Owner decisions: rent and pension only (always 50/50), ARS only, any receiving account.
The API does not check that the category is a `P:` income. Committed in `26e723d`. In Review, CI run
pending.

FW-060B: `MovementForm` has a `Gasto | Ingreso` switch, hidden when editing (to change the kind, void
and record again). Income mode is ARS, offers `P:` income accounts and any ARS asset account. History
tags kind `income` as "Ingreso" and edits it when its concept is a `P:` account. Toggling the
switch keeps what was chosen on each side. Mockups: `quick-add.html#income`, `movements.html`.
Committed in `805c436`. In Review, CI run pending.

FW-058A: owner decisions: pool pesos only, dollars stay at Banco Nación; for shared, Carlos or
Daniela; the user enters ARS debited (taxes and fees included) and USD received, and the rate is
derived (`deriveFxRate`), with source `Banco Nación`. Migration `0006_daniela_usd.sql`. Committed in
`2f57ec9`. In Review, CI run pending.

FW-058B: `QuickAddScreen` owns the `Gasto | Ingreso | Dólares` switch and keeps both forms alive;
`MovementForm` takes `income` as a prop. `features/quick-add/UsdPurchaseForm.vue` finds its accounts by
code and blocks saving while one is missing. `buildUsdPurchase` is in `lib/quickAdd.ts`;
`presetIouDelta` answers in ARS for USD presets. History treats kind `fx` with ARS and USD as a
purchase (void only). Committed in `0ebad4c`. In Review, CI run pending.

FW-057: `features/balances/WhyBalance.vue` and `balanceReasons.ts` (not `whyBalance.ts`: macOS ignores
case). Totals come from `/api/balances`; rows from the unfiltered `GET /api/transactions`, which grows
with the Excel import. "Ver todos" opens Movimientos on the current month, not the month of the listed
rows. Committed in `fe7a016`. In Review, CI run pending.

FW-031A: `scripts/import-excel.ts` and `scripts/import/` (`normalize`, `accounts`, `sierra`, `report`),
now typechecked through `scripts/tsconfig.json`. New dev dependency `exceljs`. Tests use invented
workbooks only; the script has not been run on the real file, and Claude must not run it there or
read its output. Committed in `7b055b0`. In Review, CI run pending.

FW-031B1: `scripts/import/iou.ts` (with `events.ts` and `sheet.ts`, moved out of `sierra.ts`). Owner
allowed reading the real workbook on 2026-12-28 to learn the layout; only the two IOU tabs were read,
digits masked, then a counts-only check. The import script was not run on it and nothing was written.
For FW-031C, ask the owner: (1) `Saldo Daniela` rows 45 and 46 halve Sierra bills labelled as
Daniela's, while earlier rows charge them whole; (2) whether "Saldo deuda de Carlos" (row 20) is a
settlement; (3) the rounding rule for `ROUNDED` shares. Committed in `9d2f96d`. In Review, CI run pending.

FW-031B2: `scripts/import/settlements.ts` and `arrears.ts`. Owner allowed reading only those three tabs,
digits masked, and not running the import script; the two readers were then run on them printing row
numbers, statuses and reasons only: both written differences and the arrears total match.
For FW-031C, also ask: (4) who owes the 2019-2020 arrears, and where Tasa de Salud is booked;
(5) 10-3-23: the door handle counts whole against Daniela's debt, or half; (6) 11-4-23: whether
the difference was really settled, and for how much. Committed in `3d72874`. In Review, CI run pending.

FW-031A1: the owner's first run gave `ready: 0` (238 unresolved, 48 skipped) because the Sierra tab
writes `A-Sierra Sanitario` and "Charly". Both are fixed; the owner has not run it again. 22 rows have a
`Mes` without a year and stay unresolved. For FW-031C: whether an Ezeiza bill belongs to Carlos's flat
or to the shared house is not known. Committed in `5b1fad3`. In Review, CI run pending.

FW-031B3: `scripts/import/carlos.ts` and `usd.ts`. There is no USD tab: it is the `USD Carlos` block of
`Ingresos en común`. Both tabs were read with digits masked; neither reader nor the script was run on
the real workbook. All events are `unresolved` or `skipped`. USD purchases carry `kind:
'usd-purchase'`. For FW-031C, also ask: (7) who paid the Carlos tab bills, from which account;
(8) whose the dollars are and where the pesos are recorded; (9) what the note in `L4` means for that
purchase. In Review, commit and CI run pending.

FW-061: owner goal is the balance per person in ARS and USD. Rules in `design.md` §6 and
`technical-plan.md` §1.2-1.3; cards and AC in §5. Defaults taken without comment from the owner:
turn not used from an own account = 50/50; drop "Provisorio" once an opening is live; note on
Daniela's card while her opening dollars cannot be loaded. Committed in `ca1f1dc`.

FW-062: `packages/shared/src/person-balances.ts` (common own accounts are `C:`/`D:BancoNacion:USD:*`);
`people` in `/api/balances` and `/api/pulse`; `provisional` is false while an opening is live. "Tu
saldo" is always Carlos's, like the rest of the texts; a per-member view waits for Daniela's access.
Euros show only when not zero on the new cards. Committed in `4a28ccb`. In Review, CI run pending.

FW-063: `suggestRotationSplit` and `rotationBearer` in `packages/shared/src/obligations.ts`;
`allocationRule` on obligation items; `GET /api/rotation?period=`. `components/TurnSelect.vue` is used by
`PaymentSheet` and `MovementForm`. In `MovementForm` account defaults now follow a preset only when the
user taps it and has not picked an account. In Review, commit and CI run pending.

FW-063 fix (`components/MovementForm.vue`): any hand-picked split stands until the turn is changed or the
movement saved; without a suggestion the split before it comes back. Open: a hand-picked split also
survives a month change, even if the stored turn differs.

FW-064: migration `0007_categories.sql` (hand-written: drizzle-kit wanted to rebuild `account`, which
would drop its trigger); `apps/api/src/categories.ts`; `features/categories/`. A category a bill uses
cannot be archived or deleted (409). Archived ones are hidden and cannot be restored yet. Sierra is now
the category group, not the code prefix. `D:Personal:Other` is archived. In Review, commit, CI run and
deploy pending.

FW-066 (Done, deployed; CI green per owner): `person` in `composables/useSession.ts` holds the signed-in member; `PERSON_NAMES` in shared.
Only the avatar and greeting use it. Saldos and Pulso still treat `C` as "mine" (`personAmounts(…, 'C')`),
so Daniela sees Carlos's balance as "Tu saldo" and the debt wording from his side. Fixed by FW-067.
Lint, typecheck, 840 tests and 77 e2e tests (2 skipped) passed.

FW-067: `composables/useViewer.ts` (`me`, `other`, `fromMe`) words Saldos, Pulso, forms and account
names from the signed-in member; stored data and IOU sign are unchanged. `accountMessage` in
`lib/accounts.ts` picks `viewerAccounts.*` for D. Movement and payment effects stay in the third person.
Lint, typecheck, 849 tests, web build and 78 e2e tests (2 skipped) passed. In Review.

## 8. Next work queue
1. No card is ordered; ask the owner.
2. Parked: FW-031C and FW-032, documents, rent invoice, Daniela's opening dollars. FW-032 needs a
   design first: the live FW-059 opening blocks entries dated on or before it, and history on top
   would double count. Facturas and FW-030 are parked; FW-017 is blocked on real bills.

## 9. Important files
- Project skills: `.claude/skills/finance-wolf-{slice,ledger,web-mockup}/SKILL.md`
- Ledger: `packages/shared/src/ledger.ts`, `apps/api/src/transactions.ts`
- Obligations: `packages/shared/src/obligations.ts`, `apps/api/src/obligations.ts`
- Auth: `apps/api/src/auth.ts`; routes: `apps/api/src/app.ts`
- Schema and triggers: `apps/api/src/db/schema.ts`, `apps/api/drizzle/`
- UI: `apps/web/src/` (`App.vue`, `components/`, `composables/`, `lib/`, `features/`), `apps/web/src/locales/`; mockups: `docs/mockups/`

## 10. Domain invariants
See `AGENTS.md`. Implemented IOU form: `delta = -delta_a_C - share_C`, per currency.
Triggers live in SQL migrations, not in `schema.ts`; preserve them in new migrations.

## 11. API and data model
Contract: `docs/technical-plan.md` sections 2 and 3. Client UUID plus the same payload replays;
a different payload returns 409. Payment and resolution share one D1 batch.

## 12. Private and manual operations
Secrets by name: `MEMBERS`, `CALENDAR_TOKEN`. Private seed: `docs/private/seed.sql`; do not read it.
Deploy and restore: `docs/deploy.md`, `docs/backup.md`. Daniela's Access setup is pending.

## 13. Known risks and deviations
- Opening rules: reversing the reversal of a voided opening (API only; History hides reversals) brings
  its amounts back without counting as a live opening, so a second one could be entered. Not guarded.
- The API accepts any balanced `kind: 'opening'`; only `buildOpening` enforces the encoding.
- Opening screen: amounts take no thousands separator, like the other forms. The API still lets the
  reversal of a voided opening be reversed (see above), and the screen would not list that as live.
- E2E uses its own D1 (`apps/api/.wrangler/e2e`) and `e2e/seed.sql`; a new migration must keep the seed valid.
- Quick add shows the raw code `C:Unreconciled:ARS` on its account tile, for expenses and incomes.
  No card yet.
- Not in mockup parity: balance-changing movements, other split, attach receipt. No cards yet.
- Copying a reference on Obligations shows no error if it fails (Pulse does). No card yet.
- Mockup features without an API: change rotation, attach receipt, PDF prefill (FW-029B); property
  ownership pill, month owner on Pulso, rent invoice item (FW-056). No cards yet.
- Generated instances have no expected amount, so payment shares start empty. The API would need to
  expose the allocation rule to suggest them. FW-063 fills them for `rotation` templates only.
- The blank option of the category and concept selects shows the raw key `quickAdd.select` (missing
  in `es.json`). No card yet.
- The currency selector in `MovementForm` has the English `aria-label="currency"`. No card yet.
- Documented but unused: Pinia, TanStack Query, Tailwind, `hono/client`.
- The Worker was modified 30 seconds after the FW-029A commit, so it is probably deployed.
  Its code and the CI status were not verified.

- The API does not check that a USD preset's accounts match the preset, or `fxRate` the amounts;
  negative amounts are accepted, as in the other presets.
- Opening balances cannot load dollars Daniela holds for herself (the debt is unaffected).

- "Por qué este saldo": reversing a reversal (API only) puts that amount under "Movimientos
  anteriores".

- `exceljs` brings `npm audit` findings, one high (`unzipper`, used only by its streaming reader,
  which the import does not call). No fix without downgrading exceljs.
- Import: a `Mes` cell stored as a date, and dates typed as text, stay unresolved.

## 14. Verification
`npm run lint`, `npm run typecheck`, `npm test`,
`npm run build -w @finance-wolf/web`, `npm run test:e2e`.
At FW-029C: lint, typecheck, 330 tests, web build and 36 e2e tests passed.
At FW-049 close: lint, typecheck and 343 tests passed; web build and e2e not run (no web change).
At FW-050A: lint, typecheck, 371 tests, web build and 42 e2e tests passed.
At FW-050B: lint, typecheck, 404 tests, web build (inside e2e) and 45 e2e tests passed.
At FW-056: lint, typecheck, 412 tests, web build and 48 e2e tests passed.
At FW-059A: lint, typecheck, 443 tests and 48 e2e tests (with web build) passed.
At FW-059B: lint, typecheck, 472 tests, web build and 52 e2e tests (2 skipped on purpose) passed.
At FW-060A: lint, typecheck, 490 tests, web build and 52 e2e tests (2 skipped on purpose) passed.
At FW-060B: lint, typecheck, 501 tests, web build (inside e2e) and 58 e2e tests (2 skipped on
purpose) passed.

At FW-058A: lint, typecheck, 526 tests, web build (inside e2e) and 58 e2e tests (2 skipped on
purpose) passed.
At FW-058B: lint, typecheck, 560 tests, web build (inside e2e) and 64 e2e tests (2 skipped on
purpose) passed.
At FW-057: lint, typecheck, 576 tests, web build and 65 e2e tests (2 skipped on purpose) passed.
At FW-031A: lint, typecheck and 680 tests passed; web build and e2e not run (no web change).

At FW-031B1: lint, typecheck and 710 tests passed; web build and e2e not run (no web change).

At FW-031B2: lint, typecheck and 733 tests passed; web build and e2e not run (no web change).

At FW-031A1: lint, typecheck and 742 tests passed; web build and e2e not run (no web change).

At FW-031B3: lint, typecheck and 769 tests passed; web build and e2e not run (no web change).
At FW-062: lint, typecheck, 784 tests, web build (inside e2e) and e2e passed.
At FW-063: lint, typecheck, 809 tests, web build and 71 e2e tests (2 skipped on purpose) passed.
At FW-065: lint, typecheck, 864 tests, web build and 78 e2e tests (2 skipped) passed.
At FW-064: see the card report; lint, typecheck, tests, web build and e2e passed.

## 15. First action
Run the session start in `CLAUDE.md`, then propose the first unfinished card of section 8 and wait for approval.
