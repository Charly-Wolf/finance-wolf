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

- **FW-101 (M) The server refuses impossible entries**
  - Preset amounts are positive, the FX rate matches the two amounts and the accounts match the preset.
  - An opening is accepted only as `buildOpening` makes it, and the reversal of a voided opening is refused.
  - No new entry has a date after today in Buenos Aires; the forms do not offer one either.
  - Existing entries and voids keep working; what production already holds is checked by the owner first.

## Phase 1: Cuentas (current), in order

### Part A: figures to trust

- **FW-105 (S) Dollar purchase form wording** (mockup first; owner request, after FW-101)
  - The tab reads "Compra de USD". "USD comprados" comes first, then "ARS pagados (con impuestos y comisiones)".
  - What is saved and how the rate is worked out do not change.
- **FW-074 (S) Hide what is not ready**
  - Facturas, its block on Pulso and the PDF share target are not offered; the code stays.
  - The calendar feed is valid and has no events.
- **FW-039 (S) Restore drill checks the ledger**
  - The drill fails unless postings add up to 0 per currency; the nightly backup runs it.
- **FW-097 (M) Edit income concepts** (mockup first)
  - Más → Categorías switches between Gastos and Ingresos; a concept is created, renamed, given an icon or archived.
  - Every concept works in ARS and USD and is always split 50/50. "Intereses Banco Nación" is there from the start.
  - Saved entries do not change. The migration should not rebuild `account`. Replaces the income part of D19.
- **FW-083 (M) Check against the bank** (after FW-097, mockup first)
  - Either sibling enters what the bank shows; if it matches, Saldos says "Coincide con el banco al" and the date.
  - If it does not, the difference is shown and nothing is changed by itself. "Registrar la diferencia" opens
    a bank interest or a bank expense already filled in; the user saves it.
  - Pesos are checked against the common account; dollars per person, against what each one really holds (D27).
  - The date stays visible on Saldos, also when the last check is old or there is none.
- **FW-102 (S) Web security layer**
  - The API refuses writes that come from another site; sharing a PDF from Android and signing in still work.
  - The page sends protective headers (content policy, no framing, no sniffing), also with the service worker.
  - Unexpected errors are logged without amounts, descriptions or emails. The Access cookie setting is reviewed by the owner.

When part A is deployed, the two weeks without Excel start, in parallel with part B.

### Part B: easy to understand

The mockups of FW-071A, FW-071B and FW-082 are approved together; the code is one card at a time.

- **FW-084 (S) UI/UX audit** (first card of part B, before its mockups)
  - The third-party `/impeccable` skill is reviewed by the owner before installing it.
  - It evaluates the Cuentas screens and changes nothing; findings are listed with a priority.
  - The owner picks which ones become cards; a design change updates its mockup first.
- **FW-071A (M) Show how each balance is made** (mockup first)
  - Saldos starts with the total common money in ARS and USD, then each one's part; the parts add up to it.
  - Each part shows its sum: half of the common money, own dollars, plus or minus the debt. Pulso agrees.
  - When a debt is larger than the debtor's part, a notice says the other's balance is more than the bank holds.
  - Colours have a meaning (was FW-072): blue and purple only identify Carlos and Daniela, other amounts use the
    text colour except the green income of FW-093, and the wording still says it without colour.
- **FW-071B (M) Debt card that leads to zero** (mockup first)
  - One card says who owes, how much and since when, per currency, with "Saldar".
  - With no debt it says "Están al día". The meaning of "since when" is agreed with the owner first.
  - The debt can also be settled from the common account; the form explains that it goes down by half of what is
    taken out, and what is left (D28).
  - Daniela's `Unreconciled` account gets a clear name: it is her only own account in pesos.
- **FW-082 (M) Simpler Movimientos and entry form** (mockup first)
  - A row shows what, when, amount and debt effect; tapping it opens the detail with Editar and Anular.
  - The form asks in order: amount, what it was, for whom, who paid. The turn shows only when it changes the split.
  - Everything that can be recorded, edited or voided today still can.
  - No category is chosen in advance, and "Guardar" is always visible above the navigation.
  - No internal account code is shown (`C:Unreconciled:ARS`), Carlos's placeholder account is not offered, and
    the currency group has a Spanish label (was FW-073). The colour rules of FW-071A apply.
- **FW-100 (M) All movements with filters** (after FW-082, mockup first)
  - Movimientos lists every entry, newest first, grouped by month, 30 at a time with "Ver más", paginated by the API.
  - "Filtrar" picks period (all, year, month), type (all, expense, income, other) and category or concept.
  - Search by description; "Mostrar anulados" moves into the filters; active filters are removed with one tap.
  - No totals per filter. After a save (FW-096) the full list is what opens.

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
  - Facturas is back on the navigation and Pulso; water, electricity, ABL and ARBA are loaded from a new month.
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

- Deploy from GitHub Actions, only when chosen and only after the checks pass on `main`: `./ship --deploy` pushes a
  `deploy-*` tag that the workflow reacts to; running the workflow by hand offers "deploy", off by default.
  Needs a deploy token.
- CI: `playwright install --with-deps` was canceled at 9 minutes while still downloading system packages.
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

## To verify

Built, committed and deployed before 2026-12-29. No development pending; archive each line when checked.

- FW-063 is checked with FW-076.
