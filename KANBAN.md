# Finance Wolf Kanban

`Next → In Progress → Review → Done (archived)`

Phases and exit criteria: `docs/ROADMAP.md`. Finished cards: `docs/archive/kanban-2026.md`.

## Rules

- One card in progress, at most three in Review.
- Only cards of the current phase start. Later phases are reviewed with the owner first.
- One card = one testable change = one commit by the user. Sizes: S, M, L. Split an L when planning it.
- A finished card moves to the archive as one line.

## In Progress

- **FW-082** (card below, Part B): commit 3 of 5 ready, form order, no preset category, payer never moved, chips
  and names (A04, A21). Ideas for the owner to hear again when this card closes: see "Ideas".

## Review

- **FW-116** Bottom bar with Movimientos; Ajustes behind the avatar (owner, 2026-12-30): check on the phone that
  "Movimientos" is not cut.

## Phase 1: Cuentas (current), in order

### Part A: figures to trust

All its cards are done.

When part A is deployed, the two weeks without Excel start, in parallel with part B.

### Part B: easy to understand

The mockups of FW-071A, FW-071B and FW-082 are approved together, before FW-082 is coded; the code is one card at a time. The app is their
base, with what `docs/ui-audit.md` takes from the old mockups. A mockup always matches the app: a card that changes a
screen updates it in the same card. `A..` below are findings of that audit.

- **FW-082 (M) Simpler Movimientos and entry form** (mockup first)
  - The debt line of the entry form uses the icons of its mockup; today it always shows the same one (FW-114).
  - A row shows what, when, amount and debt effect (only if there is one, FW-110); tapping it opens the detail with Editar and Anular.
  - Decided 2026-12-30: rows are grouped under their day; in grey, the category or income concept and for whom
    as their initial in a circle like the avatars (both when shared 50 / 50); pesos are written "AR$" everywhere and Movimientos puts a small round flag after each
    "AR$" and "US$" amount (owner, 2026-12-30); "Incluido en saldo inicial" and, in amber, "No
    incluido en saldo inicial" (owner, 2026-12-30) show on the row and in the detail; money taken from the common account is its own kind, "Transferencia" (renamed from "Retiro", owner, 2026-12-30).
  - The form asks in order: amount, what it was, for whom, who paid. The turn shows only when it changes the split.
  - Everything that can be recorded, edited or voided today still can.
  - No category is chosen in advance, and "Guardar" is always visible above the navigation.
  - No internal account code is shown (`C:Unreconciled:ARS`), Carlos's placeholder account is not offered (except
    for euros, where Carlos has no other one), and
    the currency group has a Spanish label (was FW-073). The colour rules of FW-071A apply.
  - Choosing "for whom" never changes who paid, and the debt line stays in view (A04). When the turn changes the split, the
    form says so (A20).
  - The effect says what happens to the current debt, from the viewer's side: it goes up or down (A05).
  - Missing data is named by its field, and the message goes away when corrected (A22). Money taken from the common account
    is not a "Gasto" (A23). Changing the kind does not carry over the description (A24).
  - The opening row shows its name, date and starting debt, without totals (A41); its detail lists each account with
    its amount (owner, 2026-12-30). The detail's "Editar" and "Anular" have an icon and their own colour.
- **FW-100 (M) All movements with filters** (after FW-082, mockup first)
  - Movimientos lists every entry, newest first, grouped by month, 30 at a time with "Ver más", paginated by the API.
  - "Filtrar" picks period (all, year, month), type (all, expense, income, other) and category or concept.
  - Search by description; "Mostrar anulados" moves into the filters; active filters are removed with one tap.
  - No totals per filter. After a save (FW-096) the full list is what opens. Coming back keeps the place (A38).
- **FW-115 (M) Small fixes from the audit** (mockup of what changes first)
  - Back closes a sheet or returns to the previous screen (A16). A correction with changes asks before closing (A17).
  - Saldos and Movimientos say they are loading, and Saldos offers "Reintentar" (A14). Figures are read again when the
    app comes back to the front (A15).
  - "Anular" on the opening says that every balance depends on it (A18); "contraasiento" is reworded (A25).
  - An entry dated the day of the opening is not called "anterior" (A40).
- **FW-071A (M) Show how each balance is made** (mockup first)
  - Name of the common money: "Cuenta común" (decided 2026-12-30).
  - Saldos starts with the total common money (shown since FW-111), then each one's part; the parts add up to it.
  - Each part shows its sum: half of the common money, own dollars, plus or minus the debt. Pulso agrees.
  - When a debt is larger than the debtor's part, a notice says the other's balance is more than the bank holds.
  - Colours have a meaning (was FW-072): blue and purple only identify Carlos and Daniela; green is in the viewer's
    favour and red against, on the debt and its changes, as today (owner, 2026-12-30); green income (FW-093); other
    amounts use the text colour, and the wording still says it without colour. Daniela's avatar is purple (A29).
  - Dollars do not look shared (A11); a failed bank check shows on the figures it affects, also on Resumen (A12).
  - The initial debt has its own row (A10), and the common money has one name everywhere, chosen by the owner (A26).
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

- **Remind the owner when FW-082 closes** (2026-12-30):
  - A faster CI, for example tests in parallel: today about 3 minutes before a deploy of a few seconds.
  - Mockups are hard to find from `docs/mockups/index.html`, also the one just changed; and could a changed
    mockup be shown next to the current one, to see the difference (or is that not advisable)?
- CI: `playwright install --with-deps` was canceled at 9 minutes while still downloading system packages.
- Income of one person (Mercado Pago yield, interest on own dollars): today income is always 50/50, so the bank
  check (FW-083) can only show that difference.
- The debt also shown in official dollars, for information only, if a free and reliable rate source exists.
- AI, by steps, after FW-103: ask questions; dictate an entry and confirm the draft; prepare the month close.
  The AI only proposes and never saves; the app does the sums.
- Missing entries: compare a bank statement with the app and point out what nobody entered (needs phase 3).
- Month close signed with both passkeys, so a later change shows (after FW-104).
- Pay bills from the app: only if an official, safe and free way appears. Bank passwords are never stored.
- Carlos's accounts in Germany (nice to have): N26 (EUR), Revolut (several currencies) and Trade Republic (EUR,
  with ETFs, shares and other investments). A private area that never reaches Daniela, not even through the API,
  and stays out of the debt and of the balances of the common money. Money sent from there to the common account
  or to her is shared; its rule is agreed first. No bank connection or stored passwords. To define before a card:
  what to see (balances, spending by category, savings), which currencies, and how investments are valued.
- Categories in foreign currency (2026-12-30): a per-category setting in Ajustes, like "Por turnos", so that in USD or
  EUR only those are offered (taxes and utilities are paid in pesos; a house repair may not be). Needs a migration;
  an edited entry keeps its category.

## To verify

Built, committed and deployed before 2026-12-29. No development pending; archive each line when checked.

- FW-063 is checked with FW-076.
- Text that follows the phone's text size (audit A28).
- Polish from the audit (`docs/ui-audit.md`): one Spanish form of address (A30), messages that contradict the app (A31, A32),
  small buttons (A34), long amounts (A35), icons and minus signs (A36), the space of Facturas on Resumen (A37).
