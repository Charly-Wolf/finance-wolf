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

- **FW-071A (M) Show how each balance is made** (mockup first; several commits, asked by the owner)
  - Redesigned with Daniela's feedback (2026-12-30); it replaces the compact row.
  - Built (2026-12-30), deployed; phone check pending. Then, with the owner: the dollars have a card of their own in the
    viewer's colour, as big as the common pesos, and the other one's dollars come before their pesos.
  - The colour says whose the money is (green is both's), not its currency; an icon says that.
  - The green card shows the total pesos of the common account, big, and "Tu parte" smaller under it, which opens
    its sum: half of the common account, plus or minus the debt. The dollars of both are never added up.
  - "Tus dólares" is one figure, the viewer's; a line says where they are and what is left
    out: for Carlos his Galicia and Mercado Pago, for Daniela the dollars of Carlos.
  - "Lo de Carlos" / "Lo de Daniela" is folded: the other one's part of the pesos and their dollars.
  - On Saldos the bank check rows are folded under "Verificar con el banco".
  - Euros only when there are any, next to each one's dollars.
  - One name, "cuenta común" (A26). Blue and purple only identify Carlos and Daniela, whose avatar is purple (A29); green
    is in the viewer's favour and red against, on the debt and its changes.

## Phase 1: Cuentas (current), in order

### Part A: figures to trust

All its cards are done.

When part A is deployed, the two weeks without Excel start, in parallel with part B.

### Part B: easy to understand

The mockups of FW-071A, FW-071B and FW-082 are approved together, before FW-082 is coded; the code is one card at a time. The app is their
base, with what `docs/ui-audit.md` takes from the old mockups. A mockup always matches the app: a card that changes a
screen updates it in the same card. `A..` below are findings of that audit.

- **FW-071C (S) Notices on the balances** (mockups drawn with FW-071A)
  - A failed bank check shows on the figures it affects, also on Resumen (A12): pesos affect both, dollars only their owner.
  - When a debt is larger than the debtor's part, a notice says the other's balance is more than the bank holds.
  - The initial debt has its own row in "Por qué esta deuda" (A10).
- **FW-121 (M) Daniela's dollars become Carlos's, without buying** (mockup first)
  - Daniela keeps the common pesos and gives Carlos dollars she already had: his go up and hers go down.
  - The rule is agreed with the owner using examples before coding.
  - Until then: a purchase for Carlos with his half of the pesos, a "Transferencia" for Daniela with the other half, and the
    difference recorded when checking Daniela's dollars.
- **FW-071B (M) Debt card that leads to zero** (mockup first)
  - Decided 2026-12-30: "since when" is the date the debt last went from zero, or changed side ("desde los saldos
    iniciales" from the opening); Daniela's account is "Galicia de Daniela" ("Mi Galicia" for her); settling from the common
    account is a choice inside the "Saldar" sheet.
  - One card says who owes, how much and since when, per currency, with "Saldar".
  - With no debt it says "Están al día". The meaning of "since when" is agreed with the owner first.
  - The debt can also be settled from the common account; the form explains that it goes down by half of what is
    taken out, and what is left (D28).
  - Daniela's `Unreconciled` account gets a clear name: it is her only own account in pesos.
  - The payment sheet says the currency (A07), does not choose the other one's account (A08) and names the limit when the
    amount is over the debt (A09). On Resumen the debt has its own place (A13); no debt has one wording (A33).

## Phase 2: Sierra bills

**Before starting, ask the owner:** which bills can go on direct debit (débito automático), from which account, and
whether the app should expect those debits and ask to confirm the amount. Not decided yet (2026-12-29).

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
- **FW-095 (M) Suggested description** (mockup first) → after phase 1.
  - Bills, the Ezeiza rent and the pension suggest name and month of the entry's date ("Agua enero 2027").
  - "Juani - Corte de pasto" suggests only its name; travel, gifts, repairs, paperwork, personal and other, nothing.
  - What the user typed is never replaced.
  - Dollar purchases already suggest "Compra USD DD-MM-YYYY" (FW-105).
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

## Ideas

Not approved. The owner decides if and when an idea becomes a card.

- All of Carlos's dollars in one figure, seen only by him (2026-12-30): those in Daniela's accounts plus his Galicia and
  Mercado Pago.
- Where the dollars are (2026-12-30): how many are in Daniela's Galicia, Deel and Dólar App. Those accounts mix the
  dollars of both, so it says where they are, not whose; they add up to Carlos's plus Daniela's. After phase 1.
- Income of one person (Mercado Pago yield, interest on own dollars): today income is always 50/50, so the bank
  check (FW-083) can only show that difference.
- The debt also shown in official dollars, for information only, if a free and reliable rate source exists.
- AI, by steps, after FW-103: ask questions; dictate an entry and confirm the draft; prepare the month close.
  The AI only proposes and never saves; the app does the sums.
- Missing entries: compare a bank statement with the app and point out what nobody entered (needs phase 3).
- Month close signed with both passkeys, so a later change shows (after FW-104).
- Loading and paying bills (2026-12-30, for the bills phases):
  - Paying from the app does not look viable: only if an official, safe and free way appears. Bank passwords are
    never stored.
  - A browser extension that reads the Coopersive or municipal bills would work only on a computer, not on the
    phone, and breaks when the page changes.
  - Possible way on the phone: share the PDF to read amount and due date (FW-033, FW-035); a button to the portal
    (FW-075) and one to copy the payment code; share the receipt to mark the bill paid, after confirming; reminders
    (FW-030).
  - Before designing: talk through each bill by voice (how it arrives, how and from which account it is paid,
    whether it can go on direct debit, a real PDF and receipt in `docs/private/`) and check what each portal offers.
- Carlos's accounts in Germany (nice to have): N26 (EUR), Revolut (several currencies) and Trade Republic (EUR,
  with ETFs, shares and other investments). A private area that never reaches Daniela, not even through the API,
  and stays out of the debt and of the balances of the common money. Money sent from there to the common account
  or to her is shared; its rule is agreed first. No bank connection or stored passwords. To define before a card:
  what to see (balances, spending by category, savings), which currencies, and how investments are valued.
- Categories in foreign currency (2026-12-30): a per-category setting in Ajustes, like "Por turnos", so that in USD or
  EUR only those are offered (taxes and utilities are paid in pesos; a house repair may not be). Needs a migration;
  an edited entry keeps its category.
- Pull to refresh in Movimientos (2026-12-30): dragging down at the top of the list reads it again, to see whether
  there are new movements, as current apps do.

## To verify

Built, committed and deployed before 2026-12-29. No development pending; archive each line when checked.

- FW-063 is checked with FW-076.
- Once the owner loads the right opening figures, remove the note under the debt (`balances.debtNote` in `es.json`, Resumen
  and Saldos, and the mockups).
- Text that follows the phone's text size (audit A28).
- Polish from the audit (`docs/ui-audit.md`): messages that contradict the app (A31, A32),
  small buttons (A34), long amounts (A35), icons and minus signs (A36), the space of Facturas on Resumen (A37).
