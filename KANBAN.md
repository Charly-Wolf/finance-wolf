# Finance Wolf Kanban

`Next → In Progress → Review → Done (archived)`

Phases and exit criteria: `docs/ROADMAP.md`. Finished cards: `docs/archive/kanban-2026.md`.

## Rules

- One card in progress, at most three in Review.
- Only cards of the current phase start. Later phases are reviewed with the owner first.
- One card = one testable change = one commit by the user. Sizes: S, M, L. Split an L when planning it.
- A finished card moves to the archive: its line and, under it, its bullets.
- A card always has an ID, size (S/M/L), title, **Type** (App, Tools, Security or Docs), **Summary** (one line in
  plain English, not repeating the title) and acceptance criteria. Only if needed: **Why** (one line, when the title
  does not explain it), **Out of scope** (something easy to confuse) and **Questions** (a missing rule; removed once
  decided). No other fields. Old cards are adjusted when their phase is reviewed.

## In Progress

- **FW-171 (M) Search and create while choosing a category** (owner, 2027-01-02)
  - Type: App.
  - Summary: Categoría and Concepto open a sheet with icons and a search box that can create what was typed.
  - Acceptance:
    - The search ignores case and accents and also finds by group.
    - Without an exact match, "Crear «texto»" opens the new category (or concept) with that name.
    - Saving or closing it comes back to the same movement with what was typed; saving leaves it chosen.
    - Euros offer no creation. Filters and the other lists stay as they are.

## Review

- **FW-174 (S) For whom is chosen by initials** (owner, 2027-01-02)
  - To check on both phones.
  - Type: App.
  - Summary: the "for whom" buttons of a new movement show the initials and the share instead of the names.
  - Acceptance:
    - Gasto and Compra USD: C, D or both, with "100%" or "50 / 50" on the same line; screen readers hear the name.
    - A name in an option's title is its initials ("Transferencia ARS a D + compra USD para C"); explanatory lines keep names.
    - Each one's dollars, once typed, go under the initials. "Para mí / Para …" of money taken keep words.
- **FW-173 (S) Accounts are chosen by logo and owner** (owner, 2027-01-02)
  - To check on both phones.
  - Type: App.
  - Summary: each account button shows its bank's logo, a short name and the owner's initials, common account first.
  - Acceptance:
    - "Común" (C and D overlapped), "Galicia" and "Mercado Pago" carry the official logo; dollars with no bank, text
      and initial. Screen readers still hear the full name.
    - The common account is first in every account choice, whoever it is for.
    - The chosen one looks like any other chosen option.
- **FW-169 (S) Transfer link in the dollar purchase too** (owner, 2027-01-02)
  - To check on both phones.
  - Type: App.
  - Summary: "¿Transferiste ARS sin comprar USD?" also shows in Compra USD, in the same place as in Gasto.
  - Acceptance: it opens the transfer from both tabs; Ingreso does not have it.
- **FW-168 (S) Autocomplete understands the usual dollar purchase** (owner, 2027-01-02)
  - To check on Carlos's phone.
  - Type: App.
  - Summary: saying that Daniela took the pesos out and bought the dollars with half of them fills the usual option.
  - Acceptance: "Daniela sacó 500000 pesos de la cuenta común para comprar 200 dólares" and "Daniela transfirió 500000
    pesos a su Galicia y me pasó 200 dólares" both give 500.000 withdrawn and 250.000 used; "Daniela compró" are
    still hers.
- **FW-167 (S) Transfer out of the tabs** (owner, 2027-01-02)
  - To check on both phones.
  - Type: App.
  - Summary: a new movement has three tabs, and a transfer opens from a link under them in Gasto.
  - Acceptance: the link says "¿Transferiste ARS sin comprar USD?" and opens the same form, with its title; under
    it, for both, "Solo si no se compraron USD. Si se compraron, usá Compra USD" leads to that tab and replaces the
    hint shown only for Daniela; a message still opens it; history and corrections stay the same.
  - Also: "Todo a dólares" (FW-166) is now "Compra directa de USD, sin transferir ARS".

## Phase 1: Cuentas (current), in order

### Part A: figures to trust

All its cards are done.

When part A is deployed, the two weeks without Excel start, in parallel with part B.

### Part B: easy to understand

The mockups of FW-071A, FW-071B and FW-082 are approved together, before FW-082 is coded; the code is one card at a time. The app is their
base, with what `docs/ui-audit.md` takes from the old mockups. A mockup always matches the app: a card that changes a
screen updates it in the same card. `A..` below are findings of that audit.

- **FW-170 (S) Autocomplete knows who "she", "he" and "you" are** (owner, 2027-01-02)
  - Type: App.
  - Summary: words for the other sibling are read according to who is signed in, as are more spellings of Carlos.
  - Acceptance:
    - Written by Carlos, "para ella", "para vos" and "para mi hermana" are Daniela; written by Daniela, "para él",
      "para vos" and "para mi hermano" are Carlos. Any other combination names nobody, so the form asks.
    - "para el" without the accent is "him" only at the end of a sentence: "para el gas" names nobody.
    - "para mi hermana" and "para mi hermano" are no longer read as "para mí".
    - "compré" and "yo compré" dollars still give the usual option.
    - "Carlos", "Charly", "Charlie" and "Charli" (as voice may write it) are the same person, each with a test.

### Part C: design system

Inspired by the icon, without a redesign. It does not block closing the phase. The owner compared other palettes and kept
the current colours, so FW-126 (indigo) was dropped (2026-12-31).

### Part D: tools the owner runs

It does not block closing the phase.

## Phase 2: Sierra bills

**Before starting, ask the owner:** which bills can go on direct debit (débito automático), from which account, and
whether the app should expect those debits and ask to confirm the amount. Not decided yet (2026-12-29).
Also ask where an uneven split (for example 70/30, possible when a bill is paid) goes in the filter by person of
Movimientos: today it shows under none of C, D or CD.

Start with one real Sierra bill from end to end: created, reminded, paid and reflected in Cuentas. Then the others.

- **FW-075 (L) Create and edit bills**
  - Type: App
  - Summary: Set up a new expense that repeats, without asking a developer.
  - From the app: property, biller, name, due schedule, reference, portal link and split rule.
  - Editing or ending a bill does not change paid months. Bills can be generated afterwards.
- **FW-076 (S) Turns**
  - Type: App
  - Summary: Know whose month it is to pay, and change it when needed.
  - The rule for who pays is confirmed with the owner using examples before coding.
  - The turn of a month can be seen and changed; paid bills do not change.
- **FW-077 (M) Show Facturas and load Sierra**
  - Type: App
  - Summary: See what is due again, starting with the Sierra house.
  - Facturas and its block on Pulso show the bills again, and PDF sharing is offered again if it is used (the Pulso mockup of the block with bills is in Git before FW-074); water, electricity, ABL and ARBA are loaded from a new month.
  - No loaded bill was already entered as an expense.
  - Pulso puts overdue bills first and shows what is left after the pending bills with a known amount;
    how those bills count for each one is agreed with the owner first.
  - Ask the owner how many days before its due date a bill becomes "por vencer" (7 today, fixed), and whether that is
    changed in Ajustes.
- **FW-030 (M) Real calendar reminders**
  - Type: App
  - Summary: The phone calendar warns before something is due.
  - The feed lists open bills by due date; paid and skipped ones disappear; amounts are not exposed.

## Phase 3: Receipts

- **FW-033 (M) See shared PDFs**
  - Type: App
  - Summary: Send a file from the phone to the app and find it later.
  - Sharing confirms it arrived; the PDF is listed and opens; the same file is not stored twice.
  - PDFs shared before this card are listed too.
- **FW-034 (M) Link a PDF to a payment or bill**
  - Type: App
  - Summary: Keep the proof next to what it paid for.
  - A PDF can be linked and unlinked; the payment opens it; deleting is recoverable.
- **FW-040 (M) Documents backup**
  - Type: Security
  - Summary: Files survive if the cloud account is lost.
  - Documents are copied, encrypted, outside Cloudflare, and one restore is tested.
- **FW-035 (M) Read a bill and prefill the payment**
  - Type: App
  - Summary: Less typing: the amount and date come from the file.
  - Coopersive and Tornquist bills fill amount and date; the user confirms; an unknown bill says so.
  - ARBA (was FW-017) waits for a real bill.

## Phase 4: Carlos's apartment

- **FW-078 (M) Private entries and bills**
  - Type: Security
  - Summary: What belongs to Carlos alone stays hidden from Daniela.
  - What is Carlos's alone and paid from his accounts never reaches Daniela's session, tested in the API.
  - Paid with common money, she sees at least the amount and the effect.
- **FW-079 (M) Apartment rent and taxes**
  - Type: App
  - Summary: The flat in Buenos Aires gets its income and costs tracked.
  - The rent is recorded as Carlos's income and changes neither the common money nor the debt.
  - Monotributo, municipal and ARBA are bills of the apartment, visible only to him.
- **FW-037 (M) Monthly invoice**
  - Type: App
  - Summary: Never forget to bill the tenant.
  - Each month shows whether the invoice was issued, with number, date and PDF.

## No phase yet

- **FW-104 (M) Month close** (after FW-083, mockup first) → right after phase 1.
  - Type: App
  - Summary: Both agree that a month is right and stop doubting it.
  - Once a month both confirm the figures and the month is shown as agreed, with the date of each confirmation.
  - What happens to an entry dated in a closed month is agreed with the owner before coding.
- **FW-098 (S) See and copy the bank details** (mockup first) → after FW-104.
  - Type: Security
  - Summary: Send money without looking for the numbers in the bank app.
  - Saldos → Cuenta común → "Datos para transferir": holder, CBU and alias, for pesos and for dollars, each with Copiar.
  - Entered from the app by either sibling; the values never go to the repo or the audit log.
- **FW-099A (S) Spike: passkey encryption** → after FW-098.
  - Type: Security
  - Summary: Find out if both phones can lock a secret with their fingerprint or face.
  - A passkey (WebAuthn PRF) encrypts and decrypts a test value on Carlos's Android and Daniela's iPhone.
  - If it fails on either phone, FW-099B is dropped and the card goes in a shared password manager.
- **FW-099B (M) Debit card details** (mockup first) → only if FW-099A works.
  - Type: Security
  - Summary: Pay online without having the plastic at hand.
  - In the same sheet, locked, with only the last 4 digits; both siblings can open it, each with their own passkey.
  - Encrypted on the phone: the API, D1 and the backups only hold ciphertext. The details hide again after a while.
  - The security code is stored too (the owner accepted the risk), shown apart and asking for the passkey again.
  - If the passkeys are lost, the card is entered again.
- **FW-103 (S) Spike: ask from an AI assistant** → reviewed after phase 2.
  - Type: App
  - Summary: Find out if questions about money can be asked in plain words.
  - An assistant reads balances and movements, read only, with fictional data, on the free plan.
  - It reports sign-in for each sibling, what the AI provider receives, privacy between them and the real cost.
- **FW-080 (M) Sell dollars for pesos** → moves to phase 1 if a sale is coming.
  - Type: App
  - Summary: Turning foreign cash into local money gets its own entry.
- **FW-081 (M) Taxes of the shared Ezeiza house** → needs an agreement between the siblings first.
  - Type: App
  - Summary: Share what the family home costs the two of them.
- **FW-036 (M) Property details screen**
  - Type: App
  - Summary: Account numbers and cadastral data of each home in one place.
- **FW-038 (M) CSV and Beancount export**
  - Type: App
  - Summary: Take the data out to a spreadsheet or another tool.

Ideas, not approved: `docs/ideas.md`.

## To verify

Built, committed and deployed before 2026-12-29. No development pending; archive each line when checked.

- FW-063 is checked with FW-076.
- Once the owner loads the right opening figures, remove the note under the debt (`balances.debtNote` in `es.json`, Saldos,
  and the mockups).
- Text that follows the phone's text size (audit A28).
- Polish from the audit (`docs/ui-audit.md`): messages that contradict the app (A31, A32),
  small buttons (A34), long amounts (A35), icons and minus signs (A36), the space of Facturas on Resumen (A37).
