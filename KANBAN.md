# Finance Wolf Kanban

`Next → In Progress → Review → Done (archived)`

Phases and exit criteria: `docs/ROADMAP.md`. Finished cards: `docs/archive/kanban-2026.md`.

## Rules

- One card in progress, at most three in Review.
- Only cards of the current phase start. Later phases are reviewed with the owner first.
- One card = one testable change = one commit by the user. Sizes: S, M, L. Split an L when planning it.
- A finished card moves to the archive as one line.

## In Progress

## Review

- **FW-137 (M) Buy Carlos's dollars with half of a withdrawal** (owner, 2027-01-01, priority; mockup first)
  - **Why:** Daniela moves common pesos to her bank, buys dollars for Carlos with half and keeps the other half. Entered
    today as a transfer of the whole plus a purchase, the half of the purchase leaves the common account twice.
  - **Scope:** a fourth option in "¿Para quién son?", chosen by default: dollars for Carlos, the rest in pesos for
    Daniela. One entry, one date. Asks for the pesos withdrawn, the dollars, and the pesos used (half, editable).
    The other three options stay. Out: two dates, the mirror case for Daniela, what she does with her pesos.
  - **Ledger:** withdrawn W, used U, dollars Y, with 0 < U < W. Kind `fx`; postings `P:BancoNacion:ARS −W`, `FX:ARS +U`,
    `D:Unreconciled:ARS +(W−U)`, `C:BancoNacion:USD:Carlos +Y`, `FX:USD −Y`; shares all Carlos's (ARS U, USD −Y).
    ΔIOU ARS = half of W − U; USD 0. Rate = U / Y. By default U is Carlos's half of W (he takes the odd centavo).
    No migration expected.
  - **Files:** mockups `quick-add.html`, `movements.html`; `packages/shared/src/{ledger,entry-rules,transaction-schemas}.ts`;
    `apps/api/src/transactions.ts`; in `apps/web/src`: `features/quick-add/UsdPurchaseForm.vue`, `lib/quickAdd.ts`,
    `features/history/{history.ts,DetailSheet.vue}`, `locales/es.json`; `docs/design.md` §6, `docs/technical-plan.md` §1.2.
  - **Tests first:** shared: exact half, odd centavo, U below and above half, reversal, U = 0 or U ≥ W refused, wrong
    accounts refused. API: save, same-ID replay, changed payload 409, void. Web: the half follows W until it is edited,
    rate from U, debt line for both viewers, row and detail (cost is U, not W). Full e2e: API and Zod change.
  - **Accepted when:** AR$ 500.000 withdrawn with 250.000 used lowers the common pesos by 500.000, adds the dollars to
    Carlos and leaves the debt as it was; with 200.000 used, Daniela owes 50.000 more. Movimientos shows one row with
    the cost of 250.000 and, in the detail, what Daniela received. One void undoes all of it.
  - **Decided (owner):** purchase and withdrawal on the same day; a difference from the half becomes debt.
  - **Names (owner, with the mockup):** option "Carlos USD, Daniela ARS"; fields "ARS retirados de la cuenta común"
    and "ARS usados en la compra". Order: for whom, pesos,
    dollars with the rate, pesos used, date, description. A transfer for Daniela has a button that leads to Compra USD.
  - **Checked in production (2027-01-01):** every test purchase is already voided; nothing to clean.
  - **Pending:** the owner checks it on the phone after the deploy.
- **FW-138 (S) Icons on the tabs of a new movement** (owner, 2027-01-01)
  - **Why:** the owner is very visual: each kind is recognised without reading.
  - **Scope:** over each name, the icon that kind has in Movimientos, with its colour (Gasto red, Ingreso green). The
    name stays. In the mockup, `docs/design-system.md` and its page.
  - **Pending:** the owner checks it on the phone after the deploy.
- **FW-139 (S) The amount of a movement looks like a field** (owner, 2027-01-01)
  - **Why:** on the same grey as the screen it read as a title, not as something to type in.
  - **Scope:** a white box with a border, like the other fields, in Gasto, Ingreso, Transferencia and a correction. All
    of it can be tapped; green border with the focus, red with an error. Compra USD stays the same.
  - **Pending:** the owner checks it on the phone after the deploy.

## Phase 1: Cuentas (current), in order

### Part A: figures to trust

All its cards are done.

When part A is deployed, the two weeks without Excel start, in parallel with part B.

### Part B: easy to understand

The mockups of FW-071A, FW-071B and FW-082 are approved together, before FW-082 is coded; the code is one card at a time. The app is their
base, with what `docs/ui-audit.md` takes from the old mockups. A mockup always matches the app: a card that changes a
screen updates it in the same card. `A..` below are findings of that audit.

All its other cards are done; FW-137, FW-138 and FW-139 are in Review.

### Part C: design system

Inspired by the icon, without a redesign. It does not block closing the phase. The owner compared other palettes and kept
the current colours, so FW-126 (indigo) was dropped (2026-12-31).

## Phase 2: Sierra bills

**Before starting, ask the owner:** which bills can go on direct debit (débito automático), from which account, and
whether the app should expect those debits and ask to confirm the amount. Not decided yet (2026-12-29).
Also ask where an uneven split (for example 70/30, possible when a bill is paid) goes in the filter by person of
Movimientos: today it shows under none of C, D or CD.

Start with one real Sierra bill from end to end: created, reminded, paid and reflected in Cuentas. Then the others.

- **FW-075 (L) Create and edit bills**
  - From the app: property, biller, name, due schedule, reference, portal link and split rule.
  - Editing or ending a bill does not change paid months. Bills can be generated afterwards.
- **FW-076 (S) Turns**
  - The rule for who pays is confirmed with the owner using examples before coding.
  - The turn of a month can be seen and changed; paid bills do not change.
- **FW-077 (M) Show Facturas and load Sierra**
  - Facturas and its block on Pulso show the bills again, and PDF sharing is offered again if it is used (the Pulso mockup of the block with bills is in Git before FW-074); water, electricity, ABL and ARBA are loaded from a new month.
  - No loaded bill was already entered as an expense.
  - Pulso puts overdue bills first and shows what is left after the pending bills with a known amount;
    how those bills count for each one is agreed with the owner first.
  - Ask the owner how many days before its due date a bill becomes "por vencer" (7 today, fixed), and whether that is
    changed in Ajustes.
- **FW-030 (M) Real calendar reminders**
  - The feed lists open bills by due date; paid and skipped ones disappear; amounts are not exposed.

## Phase 3: Receipts

- **FW-033 (M) See shared PDFs**
  - Sharing confirms it arrived; the PDF is listed and opens; the same file is not stored twice.
  - PDFs shared before this card are listed too.
- **FW-034 (M) Link a PDF to a payment or bill**
  - A PDF can be linked and unlinked; the payment opens it; deleting is recoverable.
- **FW-040 (M) Documents backup**
  - Documents are copied, encrypted, outside Cloudflare, and one restore is tested.
- **FW-035 (M) Read a bill and prefill the payment**
  - Coopersive and Tornquist bills fill amount and date; the user confirms; an unknown bill says so.
  - ARBA (was FW-017) waits for a real bill.

## Phase 4: Carlos's apartment

- **FW-078 (M) Private entries and bills**
  - What is Carlos's alone and paid from his accounts never reaches Daniela's session, tested in the API.
  - Paid with common money, she sees at least the amount and the effect.
- **FW-079 (M) Apartment rent and taxes**
  - The rent is recorded as Carlos's income and changes neither the common money nor the debt.
  - Monotributo, municipal and ARBA are bills of the apartment, visible only to him.
- **FW-037 (M) Monthly invoice**
  - Each month shows whether the invoice was issued, with number, date and PDF.

## No phase yet

- **FW-104 (M) Month close** (after FW-083, mockup first) → right after phase 1.
  - Once a month both confirm the figures and the month is shown as agreed, with the date of each confirmation.
  - What happens to an entry dated in a closed month is agreed with the owner before coding.
- **FW-098 (S) See and copy the bank details** (mockup first) → after FW-104.
  - Saldos → Cuenta común → "Datos para transferir": holder, CBU and alias, for pesos and for dollars, each with Copiar.
  - Entered from the app by either sibling; the values never go to the repo or the audit log.
- **FW-099A (S) Spike: passkey encryption** → after FW-098.
  - A passkey (WebAuthn PRF) encrypts and decrypts a test value on Carlos's Android and Daniela's iPhone.
  - If it fails on either phone, FW-099B is dropped and the card goes in a shared password manager.
- **FW-099B (M) Debit card details** (mockup first) → only if FW-099A works.
  - In the same sheet, locked, with only the last 4 digits; both siblings can open it, each with their own passkey.
  - Encrypted on the phone: the API, D1 and the backups only hold ciphertext. The details hide again after a while.
  - The security code is stored too (the owner accepted the risk), shown apart and asking for the passkey again.
  - If the passkeys are lost, the card is entered again.
- **FW-103 (S) Spike: ask from an AI assistant** → reviewed after phase 2.
  - An assistant reads balances and movements, read only, with fictional data, on the free plan.
  - It reports sign-in for each sibling, what the AI provider receives, privacy between them and the real cost.
- **FW-080 (M) Sell dollars for pesos** → moves to phase 1 if a sale is coming.
- **FW-081 (M) Taxes of the shared Ezeiza house** → needs an agreement between the siblings first.
- **FW-036 (M) Property details screen**
- **FW-038 (M) CSV and Beancount export**

Ideas, not approved: `docs/ideas.md`.

## To verify

Built, committed and deployed before 2026-12-29. No development pending; archive each line when checked.

- FW-063 is checked with FW-076.
- Once the owner loads the right opening figures, remove the note under the debt (`balances.debtNote` in `es.json`, Saldos,
  and the mockups).
- Text that follows the phone's text size (audit A28).
- Polish from the audit (`docs/ui-audit.md`): messages that contradict the app (A31, A32),
  small buttons (A34), long amounts (A35), icons and minus signs (A36), the space of Facturas on Resumen (A37).
