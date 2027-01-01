# Finance Wolf — Technical plan (FW-009)

Status: reference for ledger rules, data model and API. Date: 2026-12-27, updated 2026-12-29.
Inputs: `docs/design.md` (D1–D15, §6 ledger, §8 spike results), `docs/excel-mapping.md`.

## 1. Ledger model, refined

Design §6 stays the concept. Three refinements make it implementable without rounding or special cases.

### 1.1 Accounts own money, allocations own the economics

- **Asset accounts** have an owner: `C`, `D` or `P` (pool, 50/50). The owner says whose money it is,
  not whose name the bank account is in. Carlos-only USD held in the shared Banco Nación account is
  the ledger bucket `C:BancoNacion:USD:Carlos`. The pool holds only pesos: the API refuses new postings on a
  pool account in another currency, and a reversal of an old one is still allowed. The odd centavo of a
  half-each purchase is Carlos's.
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
| Carlos's USD with U of X withdrawn (ARS) | −X/2   | U       | X/2 − U |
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
| USD half each with pool ARS, both legs       | —    | 50/50   | 0    |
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
    exempt). While it is live, new entries dated ≤ D are refused unless they are marked. Voids are
    allowed.
  - Correcting (FW-069) is one `/replace`: the old opening is voided and the new one written in the
    same batch. The form starts from `currentOpeningFigures`: the live opening plus the entries
    forgotten from it, which therefore count once. A balance below zero has to be typed again.
  - Only Carlos can void an opening. A correction by Daniela cannot state his Galicia or Mercado Pago
    accounts; the server adds their current figures with `addToOpening`, keeping the debt as sent,
    and refuses (409 `opening_needs_carlos`) if one of them is below zero.
  - A marked entry (FW-070) says what the opening knew about it: `included` (its balances already have
    it) or `forgotten` (they do not). An included entry is listed but changes no balance and no debt.
  - A forgotten entry stores the opening it was missing from and counts only while that one is live. A
    corrected opening states the real balances, so the entry is included from then on
    (`beforeOpeningNow`). With no live opening, no marked entry counts.
  - An opening cannot be dated before a live marked entry. A reversal carries the mark of its entry.
    Openings and bill payments cannot be marked.
  - Finalize triggers (migrations 0005 and 0008) enforce these rules.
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
  `B_C + B_D` equals the common money exactly. A pure function in `packages/shared`. Each balance also brings
  its `poolMinor` and `ownMinor` (FW-071A), so the screens show the sum without calculating it.
- **Bank check** (FW-083, design D27): pesos against `P:BancoNacion:ARS`, dollars against each one's own
  Banco Nación account. Either sibling can check any of the three. Carlos also checks Galicia and Mercado
  Pago; those checks never reach Daniela (D23). A check is the picture of one day and
  never changes the ledger; an entry added later with an earlier date does not undo it. The user can save
  the difference as an ordinary entry that leaves the IOU alone (`differencePreset`): more pesos,
  `P:BankInterest` 50/50; fewer pesos, `Expense:BankFees` 50/50; less in someone's own account,
  `Expense:BankFees(:USD)`, all on its owner. More in an own account is only shown: income is always 50/50 and would change the debt.
  A match stops showing as good after the days chosen in Ajustes (`isOldBankCheck`, FW-122).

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
  the turn; Quick Add for categories
  paid by turns (`category.turns`, any group, off unless set), with the stored turn of the entry date's month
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
  account ||--o{ bank_check : ""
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
| `account`             | id, code (`P:Sierra:Water`), kind (asset/income/expense/fx/equity), owner (C/D/P, assets only), currency, statement_key (stable id of the real bank account, shared by its C/P sub-accounts), archived, category_id (FW-064, expense only), income_concept_id (FW-097, income only) |
| `category`            | FW-064: id, name, group_id, used_by (C/D, null for both: only what the entry form offers), archived, turns (FW-094, paid by the month's turn, off unless set); has one expense account per currency (ARS, USD) |
| `income_concept`      | FW-097: id, name, icon, archived; has one income account per currency (ARS, USD), coded `P:…` so it is shared |
| `txn`                 | id (client UUID), date (`YYYY-MM-DD`), kind (expense/income/transfer/fx/settlement/reversal/opening), description, fx_rate, fx_source, instance_id, reverses_id (unique), import_event_id (unique), request_hash, before_opening (included/forgotten, null for an ordinary entry), opening_id (forgotten only), finalized, created_by, created_at |
| `posting`             | txn_id, account_id, amount_minor (signed), currency                                                                |
| `allocation`          | txn_id, currency, person (C/D), share_minor                                                                        |
| `bank_check`          | FW-083: id (client UUID), account_id, date, bank_minor (zero or more), app_minor (the app's balance then), created_by, created_at; append-only by trigger |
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
  the bill would fail. Columns: id, name, group_id (table `category_group`, edited in Settings; `category_group` is the old fixed column, unused), used_by, icon (listed with each account for Movimientos), archived, turns; names are unique
  per group among live ones.
- Members are not a table: the Worker secret `MEMBERS` maps email → `C`/`D`, so emails stay out of git.
- Real identifiers (partida, supply numbers, portal links) never go into migrations, tests or
  build output. They are entered in production, later in the vault screen, and the local
  database gets them with `npm run db:copy-prod` (`docs/deploy.md`).
- IDs are UUIDs generated by the client. Retry rule: same id + same payload (`request_hash`) →
  return the existing result; same id + different payload → 409.
- D1 has no interactive transactions: validate in pure code, then write with one `db.batch()`.
  Every rule that must hold under concurrency is a constraint or trigger inside the batch
  (primary keys, unique indexes, finalize trigger), never a read done before the batch.

## 3. API contract

- Hono routes under `/api`, request/response schemas in `packages/shared` (Zod). The web app
  calls them through `apps/web/src/lib/api.ts`, which checks the responses with those schemas.
- **Auth middleware**, fail closed, on every `/api/*` route except exactly `GET /api/calendar/:token.ics`:
  verify the `Cf-Access-Jwt-Assertion` header with `jose` against the Access JWKS of the team domain,
  pinning issuer (team domain), audience (app AUD tag), algorithm (RS256) and expiry. Only after
  verification map the email through `MEMBERS`, else 403. Today the Worker trusts the network edge
  only; if the Access app is ever misconfigured, the API is open.
- **Writes from another site** are refused with 403 `cross_site_request` before the session is checked:
  `Sec-Fetch-Site` must be `same-origin` or `none`, or, when missing, `Origin` must be the app's own.
- Unexpected errors answer 500 `internal_error`; the log has only the route pattern, the kind of error
  and the SQLite code.
- Local dev: `DEV_AUTH_EMAIL` exists only in `.dev.vars` (git-ignored, never deployed). A test asserts
  that `wrangler.jsonc` defines no such var, and the middleware ignores it unless
  `ENVIRONMENT = "development"` (also only in `.dev.vars`).
- Local user picker: with `ENVIRONMENT = "development"` and `DEV_USER_PICKER = "true"`, the hosts
  `carlos.localhost` and `daniela.localhost` sign in as that member, and `/api/dev` on a local host
  shows both. Tests assert that the host name gives nothing otherwise.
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
| `POST /api/transcriptions`                  | base64 audio → `{ text }` (Whisper on Workers AI); stores and logs nothing; 429 without quota, 503 on failure | FW-160 |
| `POST /api/transactions`                    | create (postings + allocation, or a preset)                   | FW-021 |
| `GET /api/categories`, `POST`, `PATCH /:id`, `DELETE /:id` | list, create, rename, move or archive (409 if a bill uses it), delete (409 if used) | FW-064 |
| `GET /api/income-concepts`, `POST`, `PATCH /:id`, `DELETE /:id` | list, create, rename or archive, delete (409 if used) | FW-097 |
| `GET /api/transactions?from&to&account`     | inclusive date bounds, account matches any posting; newest-first, unpaginated; each entry has `reversedById` | FW-021 |
| `POST /api/transactions/:id/reverse`        | reverse with client-supplied ID and date                     | FW-021 |
| `POST /api/transactions/:id/replace`        | reverse and re-enter in one batch                             | FW-049 |
| `GET /api/balances`                         | finalized IOU and pool totals per currency; balance per asset account | FW-022 |
| `GET /api/bank-checks`                      | last check of each account the member may check, with `matchedOn`, the last day both agreed, and `part`: whose common money it is (`P`, `C`, `D`), null for Carlos's own accounts | FW-083 |
| `POST /api/bank-checks`                     | `{ id, accountId, bankMinor }`; the server adds the date and its own balance; same ID replays or 409 | FW-083 |
| `POST /api/obligations/generate?until=YYYY-MM` | create missing instances (also run by the monthly cron)    | FW-026 |
| `GET /api/obligations?period=YYYY-MM`       | instances with derived status                                 | FW-027 |
| `GET /api/rotation?period=YYYY-MM`          | `{ period, responsible }` of the month, null without rotation | FW-063 |
| `POST /api/obligations/:id/pay`             | txn id, date, amount(s), funding account, shown allocation → txn + resolution | FW-027 |
| `POST /api/obligations/:id/skip`            | mark not applicable (and `DELETE` to undo)                    | FW-027 |
| `GET`, `PUT /api/settings` | Each member’s own: `bankCheckDays` (7, 14, 30, 60 or null; 14), `hideDollars` (true) and `hidePesos` (false). `PUT` takes only what changes. In `app_meta`, one row per member and setting; each change in `audit_log` | FW-122 |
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
`pool-to-her`, `shared-income`, `settlement`, `usd-half`, `usd-carlos`, `usd-daniela`,
`usd-carlos-rest-daniela`. Presets are pure functions in
`packages/shared` that expand to postings + allocation; the server validates the result the same way
as any transaction. The same client ID and payload replays the existing result; reusing an
ID with a different payload returns 409. A reversal negates the original postings and allocations;
its date and UUID are supplied by the client. Each create and reversal writes an immutable audit row.

`POST /api/transactions/:id/replace` takes `{ reversalId, transaction }`, where `transaction` is a
create body with a new ID, and returns `{ reversal, transaction }`. The reversal takes the date of
the original; both entries are written in one D1 batch. Reversals, already reversed entries and
obligation payments return 409 (undo and pay again). The corrected entry cannot set `instanceId`.
The link between the original and the corrected entry is kept only in the audit log
(`replacesId`, `replacedById`).

An entry marked as earlier than an opening cannot be replaced while no opening is live (409
`opening_missing`): an unmarked copy would start to count. It can still be voided. The replacement
otherwise takes its own `beforeOpening` and `openingId`; the client starts from the entry's answer.
This check is in the route only, not in a trigger.

Movimientos offers "Editar" only when a form can show the entry exactly (`presetFromTransaction`, and
`purchaseFromTransaction` for dollar purchases, FW-152). A purchase with common dollars, other accounts, or a
rate or source the form would change is only voided, and so is a settlement.

A new entry also has to pass `entry-rules.ts` in `packages/shared` (400 `validation_error`):

- Postings sent by hand are accepted only as `kind: 'opening'`, and only as `buildOpening` makes them.
  Everything else is a preset.
- Preset amounts are positive, `fxRate` equals `deriveFxRate` of the two amounts, and the accounts fit
  the preset (a settlement is between an account of each sibling; shared income comes from a `P:` concept).
- No entry, correction or bill payment is dated after today in Buenos Aires. A reversal may keep the
  date of its original.
- The reversal of a voided opening cannot be reversed (409 `conflict`).

Entries written before these rules are not checked again and can be voided.

Opening rules (§1.2) return 409 from create, replace and pay, with code `opening_exists`,
`entries_before_cutoff`, `marked_after_cutoff`, `before_cutoff` or `not_before_cutoff`. Create and
replace take an optional `beforeOpening` (`included` or `forgotten`); lists return it as it is today.
`forgotten` needs `openingId`, the opening the user was asked about; if it is no longer the live one the
answer is `not_before_cutoff`, so the client asks again. An opening is a normal `POST /api/transactions` with
`kind: "opening"`, built with `buildOpening` from `packages/shared`.

`/replace` swaps an opening only for an opening, and nothing else for one (409 `conflict`). Voiding
an opening as Daniela returns 403 `opening_void_carlos_only`.

## 4. Excel import (archived)

Archived on 2026-12-29: the live opening already covers the history, so applying the import would
count it twice. The stage scripts stay in `scripts/`; nothing was applied to D1.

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

Phases and exit criteria: `docs/ROADMAP.md`. Cards and acceptance criteria: `KANBAN.md`.
The original M1-M5 slices and finished cards are in `docs/archive/kanban-2026.md`.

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

## 8. Known gaps

Accepted or without a card. Take one up only through `docs/ideas.md`.

- The API does not tell an edit from a void; only the audit log links the two entries.
- The server does not check that a corrected opening still counts an entry forgotten between the
  screen's last read and the write; the screen reads again just before saving.
- Using the API directly, Daniela can record a movement from a hidden account of Carlos and learn
  from `opening_needs_carlos` whether it exceeds the balance.
- `GET /api/transactions` is unpaginated and Saldos and the opening screen read all of it.
- `GET /api/movements` sends 30 at a time but reads the whole ledger for each page, for the debt
  on each date and the filter options (FW-100).
- An archived category cannot be restored.
- More money in someone's own account than in the app cannot be recorded as one person's income (FW-083).
- A hand-picked split survives a month change, even if the stored turn differs.
- Copying a reference on Facturas shows no error if it fails (Pulso does).
- Mockup features without an API: change rotation, attach receipt, PDF prefill, month owner on Pulso,
  rent invoice item, property ownership pill.
- `exceljs` (archived import only) brings `npm audit` findings in development dependencies.
