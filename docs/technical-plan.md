# Finance Wolf — Technical plan (FW-009)

Status: draft for owner review. Date: 2026-12-27.
Inputs: `docs/design.md` (D1–D15, §6 ledger, §8 spike results), `docs/excel-mapping.md`.

## 1. Ledger model, refined

Design §6 stays the concept. Three refinements make it implementable without rounding or special cases.

### 1.1 Accounts own money, allocations own the economics

- **Asset accounts** have an owner: `C`, `D` or `P` (pool, 50/50). The owner says whose money it is,
  not whose name the bank account is in. Carlos-only USD held in the shared Banco Nación account is
  the ledger bucket `C:BancoNacion:USD:Carlos`; shared USD is `P:BancoNacion:USD:Shared`.
- **Non-asset accounts** (income, expense, FX, equity) are only categories for reporting.
  `P:Sierra:Water` says "this is a Sierra water cost"; it does not say who bears it.
- **Allocation** says who bears (expense) or is entitled to (income) the non-asset side:
  one row per transaction, currency and person (`C` or `D`) with an integer `share_minor`.
  Shares add up to the sum of the non-asset postings in that currency.

### 1.2 One IOU formula, no special cases

Per transaction and currency, with `Δa_C` = change of Carlos's economic assets (his own accounts
plus half of every pool posting):

```
ΔIOU(D owes C) = −Δa_C − share_C
```

| Case (design §6)                        | Δa_C   | share_C | ΔIOU   |
| --------------------------------------- | ------ | ------- | ------ |
| Shared bill 100 from pool               | −50    | 50      | 0      |
| Her flight 300 from pool                | −150   | 0       | +150   |
| Carlos pays shared bill 100             | −100   | 50      | +50    |
| Carlos pays her bill 100                | −100   | 0       | +100   |
| Rotation bill 100, Carlos's month, pool | −50    | 100     | −50    |
| Rent 1000 into pool                     | +500   | −500    | 0      |
| Settlement: Carlos sends her N          | −N     | 0       | +N     |
| Carlos-only USD with pool ARS X (ARS)   | −X/2   | X       | −X/2   |
| same, USD leg Y                         | +Y     | −Y      | 0      |
| Daniela-only USD with pool ARS X (ARS)  | −X/2   | 0       | +X/2   |
| same, USD leg Y                         | 0      | 0       | 0      |

Extra cases the tests must cover:

| Case                                         | Δa_C | share_C | ΔIOU |
| -------------------------------------------- | ---- | ------- | ---- |
| Shared income 100 lands in Carlos's account  | +100 | −50     | −50  |
| Shared income 100 lands in Daniela's account | 0    | −50     | +50  |
| Carlos's own income 100 into his account     | +100 | −100    | 0    |
| Transfer between Carlos's own accounts       | 0    | 0       | 0    |
| Settlement: Daniela sends Carlos N           | +N   | 0       | −N   |
| Shared USD purchase, both legs               | —    | 50/50   | 0    |
| Any transaction followed by its reversal     | —    | —       | 0    |

Both tables become the test table of the ledger core (FW-019).

Rules:

- Splits are stored as integer shares, not fractions. A `39400 / 3` split stores the real amounts.
- Rounding: a pool posting `x` splits as `C = sign(x) × ceil(|x| / 2)`, `D = x − C`. The two halves
  always add up to `x` (no lost centavo), and a reversal (`−x`) produces exactly the negated halves.
  Split shares are stored as integers, so they have no rounding at read time.
- **FX** goes through trading accounts `FX:ARS` and `FX:USD`, so every currency still sums to 0.
  The rate (decimal string) and the source are stored on the transaction.
- **Append-only, enforced in SQLite** (triggers, so the import SQL cannot bypass it either):
  - `txn` is inserted with `finalized = 0`, then postings and allocations, then
    `UPDATE txn SET finalized = 1` as the last statement of the same batch.
  - The finalize trigger aborts unless postings sum to 0 per currency, allocation shares match the
    non-asset postings per currency, and each posting's currency equals its account's currency.
  - Inserts into a finalized transaction's postings/allocations abort; no UPDATE (except
    `finalized` 0 → 1) or DELETE on `txn`, `posting`, `allocation`.
  - `account.owner`, `kind` and `currency` cannot change once the account has postings.
  - A correction is a reversal: a new transaction with negated postings and shares, `reverses_id`
    unique, so a transaction can only be reversed once.
  - Audit log rows are append-only.
- **Opening balances** (FW-059): one `opening` transaction with the balances as of the **end** of
  cutoff day D and the declared IOU `I` (positive: Daniela owes Carlos). Per currency with a balance
  or an IOU: each non-zero asset balance (never negative), `Equity:Opening:<CUR>` = `−A` (A = sum of
  balances, posted even when 0), and shares `C = −Δa_C − I`, `D = −A − C`, so `ΔIOU = I`.
  - "Live" means finalized, not a reversal and not reversed. One opening can be live at a time.
  - An opening is refused while live entries are dated ≤ D (an opening with `import_event_id` is
    exempt). While it is live, new entries dated ≤ D are refused. Voids are allowed; correct an
    opening by voiding it and entering it again.
  - A finalize trigger (migration 0005) enforces these three rules.
- **Unknown funding** (Excel rows without a payment method): posts against `C:Unreconciled` or
  `D:Unreconciled` asset accounts, so the IOU is right even when the bank account is unknown.
- Balances are labelled **provisional** until the history import is reconciled (flag in `app_meta`,
  set after FW-032). Recording a settlement stays possible, because a real transfer must be recorded.
  With the import parked, FW-062 drops the label once an opening is live.
- **Balance per person** (FW-062), per currency, is derived and never stored:
  `B_C = A_C,common + pool / 2 + IOU` and `B_D = A_D,common + pool / 2 − IOU`, where `A_x,common` is
  the sum of that person's asset accounts held in the common money (today
  `C:BancoNacion:USD:Carlos` and `D:BancoNacion:USD:Daniela`). Galicia, Mercado Pago and
  `Unreconciled` are excluded. The pool half uses the rounding rule above, so
  `B_C + B_D` equals the common money exactly. A pure function in `packages/shared`.

### 1.3 Obligations and rotation

- Rotation is data: table `rotation(period, responsible)`, generated forward from the current order,
  editable per month.
- An obligation template has an allocation rule: `rotation`, `shared` (50/50), `split` (fixed shares),
  `carlos`, `daniela`.
- **Responsible ≠ payer.** The responsible person is copied onto the instance when it is generated, so
  a later rotation edit only affects instances generated after the edit.
- **Split for `rotation` (Sierra), from the funding account** (FW-063): pool → 50/50; a `C` or `D`
  account → the turn holder bears 100%, whoever pays; turn not used → 50/50. Changing or dropping the
  turn applies to that payment only; it does not edit `rotation` or the instance. The other rules do
  not depend on the account. History rows of the parked import keep what the Excel says; whether this
  rule applies to them is open.
- **Where it is suggested:** Mark Paid for `rotation` templates, with the instance's responsible as
  the turn; Quick Add for categories of the Sierra group, with the stored turn of the entry date's month
  (`GET /api/rotation`). An edited split stands until the turn changes.
- **Allocation is frozen at payment:** the pay screen computes the allocation with the shared pure
  function, shows it, and sends it. The server re-validates totals and posts exactly what was shown.
- Status is derived at read time from the Buenos Aires date: `paid`, `skipped`, `overdue`,
  `due-soon` (≤ 7 days), `open`. Paid and skipped come from `obligation_resolution`.

## 2. Data model

```mermaid
erDiagram
  account ||--o{ posting : ""
  txn ||--|{ posting : ""
  txn ||--|{ allocation : ""
  txn |o--o| txn : reverses
  property ||--o{ obligation_template : ""
  biller ||--o{ obligation_template : ""
  account ||--o{ obligation_template : "default expense"
  obligation_template ||--o{ obligation_instance : ""
  obligation_instance ||--o| obligation_resolution : ""
  txn ||--o| obligation_resolution : ""
  obligation_instance ||--o{ txn : "history"
  obligation_instance ||--o| rent_invoice : ""
  txn |o--o| rent_invoice : "income"
  document }o--o| obligation_instance : ""
  document }o--o| txn : ""
  document }o--o| property : ""
```

| Table                 | Key columns                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `account`             | id, code (`P:Sierra:Water`), kind (asset/income/expense/fx/equity), owner (C/D/P, assets only), currency, statement_key (stable id of the real bank account, shared by its C/P sub-accounts), archived, category_id (FW-064, expense only) |
| `category`            | FW-064: id, name, group (sierra/ezeiza/other), archived; has one expense account per currency (ARS, USD) |
| `txn`                 | id (client UUID), date (`YYYY-MM-DD`), kind (expense/income/transfer/fx/settlement/reversal/opening), description, fx_rate, fx_source, instance_id, reverses_id (unique), import_event_id (unique), request_hash, finalized, created_by, created_at |
| `posting`             | txn_id, account_id, amount_minor (signed), currency                                                                |
| `allocation`          | txn_id, currency, person (C/D), share_minor                                                                        |
| `property`            | id, code, name, owner (C/P), partida, nomenclatura, supply/account numbers (JSON), notes                           |
| `biller`              | id, code, name, portal_url, parser_key                                                                             |
| `obligation_template` | id, property_id, biller_id, kind (payment/invoice), label, reference (partida, supply no.), schedule (JSON), allocation_rule, split (JSON), expense_account_id, currency, active_from, active_to |
| `rotation`            | period (PK), responsible (C/D)                                                                                     |
| `obligation_instance` | id, template_id, period, due_date, expected_minor, responsible, flags (JSON), note, import_event_id; unique (template_id, period) |
| `obligation_resolution` | instance_id (PK), kind (paid/skipped), txn_id (unique, null when skipped), resolved_by, resolved_at              |
| `document`            | id, r2_key, sha256 (unique), original_name, size, type (bill/receipt/invoice/contract/other), status (inbox/filed/deleted), property_id, biller_id, period, instance_id, txn_id, extracted (JSON), uploaded_by, created_at |
| `rent_invoice`        | instance_id (PK), number, cae, issued_on, amount_minor, document_id, income_txn_id                                 |
| `audit_log`           | id, at (UTC), actor_email, action, entity, entity_id, data (JSON)                                                  |

Notes:

- `obligation_resolution` makes pay and skip safe against a double tap, both siblings acting at once,
  or pay racing skip: the primary key rejects the second resolution and the whole D1 batch rolls back
  (→ 409). Reversing the payment transaction deletes only the resolution that points to that
  transaction, in the same batch; `txn.instance_id` keeps the history. Un-skipping deletes a
  `skipped` resolution. One payment per instance in the MVP; principal and interest are two postings
  in that one transaction.
- Schedules (Zod-validated JSON): `monthly { dueDay }`, `bimonthly { dueDay, startMonth }`,
  `annual { dueMonth, dueDay }`, `installments { dueDates[] }`. Monthly vs annual Ezeiza municipal is
  two templates with different active ranges.
- Categories (FW-064, migration 0007): a posting's currency must equal its account's currency, so one
  category is two accounts. Existing expense accounts are reused for ARS where they match; a category
  does not say who bears the cost (the allocation does), so `C:`/`D:` personal become one "Personal".
  A category is deleted only if neither account has postings nor a template points to it; otherwise
  it is archived. A category a template points to can be neither deleted nor archived, because paying
  the bill would fail. Columns: id, name, category_group, icon (not editable), archived; names are unique
  per group among live ones.
- Members are not a table: the Worker secret `MEMBERS` maps email → `C`/`D`, so emails stay out of git.
- Real identifiers (partida, supply numbers, portal links) are loaded from a private seed file
  `docs/private/seed.sql` (git-ignored) and later edited in the vault screen. After local migrations,
  run `npm run db:seed:local -w @finance-wolf/api` from the repository root. The command only reads
  the ignored file and does not copy private values into migrations, tests, or build output.
- IDs are UUIDs generated by the client. Retry rule: same id + same payload (`request_hash`) →
  return the existing result; same id + different payload → 409.
- D1 has no interactive transactions: validate in pure code, then write with one `db.batch()`.
  Every rule that must hold under concurrency is a constraint or trigger inside the batch
  (primary keys, unique indexes, finalize trigger), never a read done before the batch.

## 3. API contract

- Hono routes under `/api`, request/response schemas in `packages/shared` (Zod). The web app uses
  Hono's typed client (`hono/client`), so there is no OpenAPI tooling to maintain.
- **Auth middleware**, fail closed, on every `/api/*` route except exactly `GET /api/calendar/:token.ics`:
  verify the `Cf-Access-Jwt-Assertion` header with `jose` against the Access JWKS of the team domain,
  pinning issuer (team domain), audience (app AUD tag), algorithm (RS256) and expiry. Only after
  verification map the email through `MEMBERS`, else 403. Today the Worker trusts the network edge
  only; if the Access app is ever misconfigured, the API is open.
- Local dev: `DEV_AUTH_EMAIL` exists only in `.dev.vars` (git-ignored, never deployed). A test asserts
  that `wrangler.jsonc` defines no such var, and the middleware ignores it unless
  `ENVIRONMENT = "development"` (also only in `.dev.vars`).
- Tests: missing, expired, wrong-issuer, wrong-audience, wrong-key token, non-member, valid member.
- Errors: `{ error: { code, message } }`; 400 validation, 403 not a member, 404, 409 conflict.
- Money in JSON: `{ "minor": 1234500, "currency": "ARS" }`. Dates `YYYY-MM-DD`, periods `YYYY-MM`.
- `POST /api/obligations/generate?until=YYYY-MM` returns `{ until, generated }`. It creates only
  missing active instances and derives missing rotation months by alternating from the earliest
  explicit `rotation` row. Explicit rows override that derivation, and generated instances preserve
  their responsible person. The monthly cron runs at 03:00 UTC on day 1 and generates through the
  next `America/Argentina/Buenos_Aires` month.

| Endpoint                                    | Purpose                                                       | Slice  |
| ------------------------------------------- | ------------------------------------------------------------- | ------ |
| `GET /api/me`                               | email + person (C/D)                                          | FW-018 |
| `GET /api/login`                            | redirects to `/`; lets Access ask for the code outside the cached app | FW-045 |
| `GET /api/accounts`                         | chart of accounts, including archived status, sorted by code | FW-021 |
| `POST /api/transactions`                    | create (postings + allocation, or a preset)                   | FW-021 |
| `GET /api/categories`, `POST`, `PATCH /:id`, `DELETE /:id` | list, create, rename, move or archive (409 if a bill uses it), delete (409 if used) | FW-064 |
| `GET /api/transactions?from&to&account`     | inclusive date bounds, account matches any posting; newest-first, unpaginated; each entry has `reversedById` | FW-021 |
| `POST /api/transactions/:id/reverse`        | reverse with client-supplied ID and date                     | FW-021 |
| `POST /api/transactions/:id/replace`        | reverse and re-enter in one batch                             | FW-049 |
| `GET /api/balances`                         | finalized IOU and pool totals per currency; balance per asset account | FW-022 |
| `POST /api/obligations/generate?until=YYYY-MM` | create missing instances (also run by the monthly cron)    | FW-026 |
| `GET /api/obligations?period=YYYY-MM`       | instances with derived status                                 | FW-027 |
| `GET /api/rotation?period=YYYY-MM`          | `{ period, responsible }` of the month, null without rotation | FW-063 |
| `POST /api/obligations/:id/pay`             | txn id, date, amount(s), funding account, shown allocation → txn + resolution | FW-027 |
| `POST /api/obligations/:id/skip`            | mark not applicable (and `DELETE` to undo)                    | FW-027 |
| `GET /api/pulse`                            | 5-second check payload; M2 = obligations, IOU, pool; inbox and invoice fields added in FW-033 and FW-037 | FW-029 |
| `GET /api/documents?status=inbox`           | inbox list                                                    | FW-033 |
| `POST /api/documents/:id/file`              | link to instance/txn/property, move R2 key to the convention  | FW-034 |

FW-062 adds `people` to `GET /api/balances`: `{ person, currency, minor }` per §1.2.

`GET /api/balances` returns `{ provisional, iou, pool, accounts, people }`. `iou` and `pool` contain
`{ currency, minor }` entries for ARS, EUR and USD, including zero balances. `accounts` contains
each asset account with its ID, code, owner, currency and minor-unit balance. Positive IOU means
Daniela owes Carlos. `people` holds `{ person, currency, minor }` per §1.2, and `GET /api/pulse`
returns it too. Only finalized transactions count; balances stay provisional unless
`app_meta.balances_reconciled` has the value `"true"` or an opening is live.

`GET /api/obligations?period=YYYY-MM` returns generated instances with joined property/biller
metadata, expected amount, frozen responsible person, allocation rule, suggested integer
allocation, and the derived status. `POST /api/obligations/:id/pay` requires a client transaction UUID, date, funding
asset account, positive principal/interest/extra components, and explicit C/D shares shown to the
user. The components and allocations must both equal the same total. The server writes the
finalized expense transaction and paid resolution in one D1 batch. `POST /api/obligations/:id/skip`
is idempotent by its client UUID; `DELETE` removes only a skipped resolution. Reversing a payment
removes its paid resolution in the reversal batch.

`GET /api/pulse` returns
`{ period, month, balances, nextDue }`. `period` is the current
`America/Argentina/Buenos_Aires` month. `month` contains `total`, `paid`, `dueSoon` (unresolved
and due within 7 days), and `overdue` counts; skipped instances are excluded. `balances` contains
the provisional flag plus IOU and pool totals per currency, without the account list. `nextDue`
contains at most the next three unresolved instances ordered by due date across periods, including
overdue items.

Presets (`POST /api/transactions` with `preset`): `mine`, `hers`, `shared`, `pool-to-me`,
`pool-to-her`, `shared-income`, `settlement`, `usd-shared`, `usd-carlos`, `usd-daniela`. Presets are pure functions in
`packages/shared` that expand to postings + allocation; the server validates the result the same way
as a hand-built transaction. The same client ID and payload replays the existing result; reusing an
ID with a different payload returns 409. A reversal negates the original postings and allocations;
its date and UUID are supplied by the client. Each create and reversal writes an immutable audit row.

`POST /api/transactions/:id/replace` takes `{ reversalId, transaction }`, where `transaction` is a
create body with a new ID, and returns `{ reversal, transaction }`. The reversal takes the date of
the original; both entries are written in one D1 batch. Reversals, already reversed entries and
obligation payments return 409 (undo and pay again). The corrected entry cannot set `instanceId`.
The link between the original and the corrected entry is kept only in the audit log
(`replacesId`, `replacedById`).

Opening rules (§1.2) return 409 from create, replace and pay, with code `opening_exists`,
`entries_before_cutoff` or `before_cutoff`. An opening is a normal `POST /api/transactions` with
`kind: "opening"`, built with `buildOpening` from `packages/shared`.

## 4. Excel import (M3)

- Script `scripts/import-excel.ts` (Node, reads the xlsx with `exceljs`). Real data never
  enters git: input path is an argument, output goes to `$TMPDIR` or `docs/private/`.

Run: `node scripts/import-excel.ts <file.xlsx> --cutoff <opening date> [--out <dir>]`. It reads the
Sierra tab, the two IOU tabs, the two settlement worksheets, the arrears tab, the Carlos tab and the
`USD Carlos` block of `Ingresos en común`; only documented Sierra allocation rules give `ready` events,
everything else is `unresolved` until it is matched.

Two steps, with a human review in between:

1. **Stage (FW-031):** read all tabs into canonical events, each with a stable event id and the source
   rows it came from (tab + row are provenance only, not the id). Write a manifest
   (`docs/private/import-manifest.json`) and a report: counts per tab, skipped rows with the reason,
   flagged rows (`FALTA COMPROBANTE`, `CHEQUEAR`, missing amount/date), unresolved rows, and the
   resulting IOU per currency.
2. **Apply (FW-032):** after the owner approves the manifest, generate a SQL file and run it with
   `wrangler d1 execute --remote --file` (Workers have a 10 ms CPU limit, so no bulk import through
   the API). Each event is one finalized transaction, so the same triggers validate it as the API.
   `import_event_id` is unique; re-applying the manifest skips existing events.

**Risk: double counting.** A Sierra row may hold the full amount while an IOU-tab line holds only a
share of the same payment; missing dates, settlement sheets and arrears make simple matching fail.
So the stage step:

- links Sierra rows and IOU-tab rows that describe the same event (amount or share, concept, date
  window) and compares gross amount, share and IOU effect separately;
- treats an IOU-tab row with no match as **unresolved**, not as a separate event, until the owner
  decides in the manifest;
- computes the "VIEJO" tab's final balance; if it is not 0, the owner decides on an opening entry
  instead of silently zeroing it.

Payment-method → asset-account mapping lives in a small config in the script
(payer + method → account; unknown → `X:Unreconciled`).

## 5. Delivery plan

Each card is one test-first slice and one commit. Go-live (stop adding new rows to the Excel) is
after M2; the history import (M3) follows.

### M1 — Ledger

- **FW-018** Access JWT middleware + `GET /api/me` (secret `MEMBERS`, deploy doc update)
- **FW-019** Ledger core in `packages/shared`: validate transaction (Σ = 0 per currency, shares add up),
  IOU delta, pool split, reversal, presets. Tests = both tables in §1.2 + odd-cent cases
- **FW-020** Migration: ledger tables, finalize and append-only triggers, chart-of-accounts seed
- **FW-021** `POST/GET /api/transactions`, reversal, audit log
- **FW-022** `GET /api/balances`
- **FW-023** Web: quick add with presets
- **FW-024** Web: balances and settle-up
- **FW-049** `POST /api/transactions/:id/replace`: correct an entry (reversal + new entry, one batch)
- **FW-050A** History screen, opened from Saldos: entries by month, void (reversal dated as the original);
  `GET /api/transactions` adds `reversedById`
- **FW-050B** History: edit quick-add entries through `/replace` (Mío, De Daniela, Compartido and pool
  transfers; obligation payments, settlements and FX stay void-only)

### Cuentas (current focus)

Order of the next work: FW-062, FW-063, FW-064, FW-065. Parked: FW-031C, FW-032, FW-033 to FW-035,
FW-037 and Daniela's opening dollars.

- **FW-055** Mockups for two areas, Cuentas and Facturas
- **FW-056** Web: two areas and navigation from the mockups; code names (obligations) unchanged
- **FW-059A** Opening balances (ledger, migration, API): one dated entry with account balances and
  IOU. The Excel import reverses it and loads history only up to that date, so nothing is counted twice
- **FW-059B** Web: opening balances screen, mockup first
- **FW-060A** Shared income (rent, pension), ledger and API: preset `shared-income`, 50/50, into any
  asset account
- **FW-060B** Web: record shared income in Quick Add and show it in History, mockup first
- **FW-058A** USD purchases, ledger and API: preset `usd-daniela`, account `D:BancoNacion:USD:Daniela`
  (migration 0006), rate derived by `deriveFxRate`
- **FW-058B** Web: record a USD purchase (Gasto | Ingreso | Dólares) and show it in History, mockup first
- **FW-057** "Por qué este saldo" on Saldos
- **FW-061** Plan balance per person, split by account and categories: docs and mockups only
- **FW-062** Balance per person, mockups `balances.html` and `pulse.html`. AC: shared function with
  table tests (odd centavo, both IOU signs); `people` in `/api/balances`; "Tu saldo" then Daniela's in
  ARS and USD on Saldos and Pulso; the two add up to the common money; Daniela's card says her opening
  dollars are not loaded; "Provisorio" disappears once an opening is live
- **FW-063** Suggested split, mockups `mark-paid.html` and `quick-add.html`. AC: shared function for
  the three cases in §1.3; recomputed when the account changes, until the user edits it; turn can be
  changed or not used; Quick Add can read the month's turn for Sierra categories; no new suggestion
  outside Sierra; saved entries unchanged
- **FW-064** Categories, mockup `categories.html`. AC: migration 0007 with the initial list and
  triggers preserved; create, rename, delete, archive; used ones cannot be deleted; Quick Add offers
  them in ARS and USD; e2e seed stays valid
- **FW-065** Hide EUR, mockups `opening.html` and `quick-add.html`. AC: no EUR in forms or balances
  unless a balance or debt in EUR is not 0; ledger, database and API unchanged

### M2 — Facturas (parked; using Cuentas does not wait for it)

Balances stay provisional until the opening balances are entered (FW-062).

- **FW-025** Migration: property, biller, template, rotation, instance, resolution; private seed
- **FW-026** Schedule → instances (pure function) + monthly cron + `POST /api/obligations/generate`
- **FW-027** `GET /api/obligations`, pay, skip
- **FW-028** Web: obligations month view + mark paid (portal link, copy partida)
- **FW-029** `GET /api/pulse` + Pulse screen
- **FW-045** Logout link on Más (`/cdn-cgi/access/logout`, excluded from the service worker fallback) and
  `GET /api/login` to sign back in
- **FW-048** Login screen when signed out: `GET /api/me` on start, no screens or navigation without a
  session, also when it expires mid-use
- **FW-046** Spanish only: remove English and the language switcher; keep vue-i18n
- **FW-030** ICS feed from open instances (replaces the spike's fake event; postponed)

### M3 — Excel history

- **FW-031A** Import stage: Sierra tab into events, manifest and report
- **FW-031A1** Import stage: the concept and name spellings of the real Sierra tab
- **FW-031B1** Import stage: current and old IOU tabs
- **FW-031B2** Import stage: settlement worksheets and arrears tabs
- **FW-031B3** Import stage: Carlos and USD tabs
- **FW-031C** Import stage: Sierra/IOU matching, IOU totals, owner decisions file (owner reviews)
- **FW-032** Import apply from the approved manifest; set "balances reconciled" flag

### M4 — Documents

- **FW-033** Inbox writes a `document` row (sha256 dedup) + inbox list + `?shared=` banner
- **FW-034** File a document (link + R2 key convention)
- **FW-035** In-browser bill parsing prefills "mark paid"

### M5 — Vault, invoice, export

- **FW-036** Property vault screen
- **FW-037** Rent invoice checklist + income booking
- **FW-038** CSV + Beancount export
- **FW-039** Restore drill checks Σ postings = 0 per currency
- **FW-040** R2 documents backup

## 6. Test strategy

- Pure logic (`packages/shared`): table-driven Vitest; the §1.2 table and the schedule rules.
- API: Vitest in the Workers runtime with real D1 migrations (existing `apply-migrations.ts`);
  each route test covers success, validation error, auth failure, and for writes the idempotent retry.
- Database invariants tested at the SQL level: finalize/append-only triggers, account immutability,
  pay-vs-pay and pay-vs-skip races on `obligation_resolution`, idempotent retry vs 409.
- Web: component tests for forms and presets; one Playwright happy path per milestone.

## 7. Risks

| Risk                                   | Mitigation                                                         |
| -------------------------------------- | ------------------------------------------------------------------ |
| Import double counts IOU               | staged manifest, unmatched = unresolved, owner approves (§4)       |
| Wrong allocation rule on a template    | allocation shown on the pay screen, editable, frozen when posted   |
| Access misconfiguration exposes API    | fail-closed JWT verification in the Worker (FW-018)                |
| Two users edit at once                 | append-only ledger, client UUIDs, resolution primary key           |
| Balances trusted before history is in  | "provisional" label until FW-032 reconciles                        |
| Free-tier limits                       | expected load is < 1% of D1/Workers limits; R2 docs ≈ 100 MB/year  |
