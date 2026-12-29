# Specification traceability

Original requirements against the code at commit `d823d75` (2026-12-29). Updated when a phase closes.
Sources: `idea` = `docs/initial-idea.md`; `design0` = `docs/design.md` in the first commit (`4447426`).
Status: Done, Partial, Not started, Archived. "Done" means code and tests exist, not that production was checked.

## Requirements

| ID | Requirement | Source | Status | Evidence | Notes |
| --- | --- | --- | --- | --- | --- |
| R1 | $0/month runtime | idea, Context | Done | `apps/api/wrangler.jsonc`, `docs/design.md` §8 | Free tiers only; the bill itself was not checked |
| R2 | Installable PWA for Android, iPhone and desktop | design0 D1 | Done | `e2e/pwa.spec.ts` | Owner uses Android, Daniela iPhone |
| R3 | Access for two users | design0 §5 | Done | `apps/api/src/auth.ts`, `auth.test.ts` | Her session gets no Galicia or Mercado Pago balance (FW-068); private bills are FW-078 |
| R4 | Audit log | design0 §5 | Done | migration `0002`, `transactions.ts` | Append-only by trigger; no screen |
| R5 | Double-entry ledger, IOU and pool | design0 §6 | Done | `packages/shared/src/ledger.ts`, `ledger.test.ts`, migration `0001` | |
| R6 | Entries with funding source and split | design0 §5 | Done | `components/MovementForm.vue`, `e2e/smoke.spec.ts` | Not before the opening date: FW-070 |
| R7 | Shared or one-person USD purchases | design0 D7 | Done | `UsdPurchaseForm.vue`, `e2e/core-flow.spec.ts` | Selling is FW-080 |
| R8 | Common income: rent, pension, bank interest | idea 2 | Done | preset `shared-income`, `income-concepts.ts`, `e2e/core-flow.spec.ts` | ARS or USD, always 50/50; concepts editable (FW-097) |
| R9 | Settle debts between siblings | design0 §4 | Done | `SettlementForm`, `e2e/smoke.spec.ts` | |
| R10 | Pulse, the 5-second check | design0 §4 | Partial | `features/pulse/`, `apps/api/src/pulse.ts` | No inbox count, invoice status or last-reconciled date |
| R11 | Bill templates: monthly, annual, installments | design0 §5 | Partial | `packages/shared/src/obligations.ts`, migration `0003` | No API or screen to create them: FW-075 |
| R12 | Monthly bills generated | design0 §5 | Done | cron in `apps/api/src/index.ts`, `obligations.test.ts` | Needs templates and a rotation month loaded |
| R13 | Mark a bill as paid | design0 §5 | Done | `PaymentSheet.vue`, `e2e/core-flow.spec.ts` | |
| R14 | Alternating responsibility, with exceptions | idea 3 | Partial | `rotation` table, `TurnSelect.vue` | Cannot be edited in the app: FW-076 |
| R15 | Due dates, portal links, copy partida | idea 4 | Partial | `ObligationRow.vue` | Shown, but only loadable with SQL: FW-075 |
| R16 | Reminders by calendar feed | design0 D3 | Partial | `apps/api/src/app.ts` | Lists no events until FW-030 |
| R17 | Web Push reminders | design0 §5 | Not started | | Moved after the MVP by D14 |
| R18 | Receipts linked to payments | design0 §5 | Not started | | FW-033, FW-034 |
| R19 | Share a PDF from the phone | design0 Phase 2 | Partial | `POST /api/documents/inbox`, `inbox.test.ts` | Not offered for now (FW-074); stored without a list or a confirmation; no iPhone Shortcut |
| R20 | Read bills automatically | design0 Phase 2 | Partial | `packages/shared/src/bills/` | Two billers, used only by `scripts/parse-bills.ts`: FW-035 |
| R21 | Property vault | design0 §5 | Partial | `property` table, migration `0003` | No screen: FW-036 |
| R22 | Monthly invoice checklist for the apartment | design0 D8 | Not started | | FW-037 |
| R23 | Carlos's apartment: rent and taxes | idea 1 | Partial | expense categories in migration `0007` | Its rent cannot be recorded in the app: FW-079 |
| R24 | Full Excel history | design0 D9 | Archived | `scripts/import/` | Replaced by the opening balances (D22) |
| R25 | Nightly encrypted backup | design0 §9 | Done | `.github/workflows/backup.yml` | `./backup` ran green on real data (2026-12-29) |
| R26 | Restore drill checks the ledger | design0 §9 | Done | `scripts/restore-drill.ts`, `.github/workflows/backup.yml` | Per transaction and currency (FW-039) |
| R27 | Documents backup | design0 §9 | Not started | | FW-040 |
| R28 | CSV and Beancount export | design0 §5 | Not started | | FW-038 |
| R29 | Settings: accounts, categories, rotation, notifications, export | design0 §4 | Partial | `CategoriesScreen.vue` | Categories only |

## Added after the original plan

| Addition | Cards | Decision |
| --- | --- | --- |
| Balance per person | FW-062, FW-067 | Keep; it is now the main goal |
| Opening balances | FW-059 | Keep; improve in FW-069 |
| Void and correct entries | FW-049, FW-050 | Keep |
| "Por qué este saldo" | FW-057 | Keep |
| Editable categories | FW-064 | Keep |
| Split suggested from the paying account | FW-063 | Keep; review with examples in FW-076 |
| Two areas, Cuentas and Facturas | FW-055, FW-056 | Keep; Facturas says it is not available until phase 2 (FW-074, FW-077) |
| Mockup parity and web refactors | FW-029A-C, FW-051 to FW-054 | Keep; no more visual work without a card |
| Excel stage scripts | FW-031A, A1, B1-B3 | Archived, not applied |

## Contradictions found

- Going live was planned "after M2", but M2 was parked before FW-030 while Cuentas grew. Resolved by
  the phases in `docs/ROADMAP.md`.
- Web Push was in the original MVP and moved out on 2026-12-27 (D14).
- The interface was planned as Spanish and English, and became Spanish only (D13, FW-046).
- Pinia, TanStack Query, Tailwind and `hono/client` were documented but never installed. Removed from the docs.
