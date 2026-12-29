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

- **FW-096 (M) Save and go back from a new movement**
  - Saving opens Cuentas → Movimientos on the month of the entry's date and says it was saved.
  - A ✕ and the Android back gesture return to the screen you came from.
  - With an amount or a description typed, leaving asks first.
  - To check after deploy: the back gesture on Carlos's Android.

## Phase 1: Cuentas (current), in order

- **FW-087 (S) Command sheet**
  - A short `README.md` with copy-paste commands: run, production copy, backup and restore, tests, deploy.
  - Commands that touch production are marked; details link to `docs/backup.md` and `docs/deploy.md`.
- **FW-069 (M) Correct the opening balances** (after FW-070)
  - The figures shown to correct already have the forgotten entries: they count only for the old opening.
  - Más → Saldos iniciales opens with the live figures filled in; saving voids and re-enters in one batch.
  - Daniela's dollars can be entered; empty is allowed and keeps the notice on her card.
  - Entries dated after the opening are kept. If Daniela saves, Carlos's hidden balances are not lost.
- **FW-097 (M) Edit income concepts** (mockup first)
  - Más → Categorías switches between Gastos and Ingresos; a concept is created, renamed, given an icon or archived.
  - Every concept works in ARS and USD and is always split 50/50. "Intereses Banco Nación" is there from the start.
  - Saved entries do not change. The migration should not rebuild `account`. Replaces the income part of D19.
- **FW-083 (M) Check against the bank** (after FW-069, mockup first)
  - Either sibling enters what the bank shows; if it matches, Saldos says "Coincide con el banco al" and the date.
  - If it does not, the difference is shown and nothing is changed by itself.
  - The date stays visible on Saldos, also when the last check is old or there is none.
- **FW-071A (M) Show how each balance is made** (mockup first)
  - Saldos starts with the total common money in ARS and USD, then each one's part; the parts add up to it.
  - Each part shows its sum: half of the common money, own dollars, plus or minus the debt. Pulso agrees.
  - When a debt is larger than the debtor's part, a notice says the other's balance is more than the bank holds.
- **FW-071B (S) Debt card that leads to zero** (mockup first)
  - One card says who owes, how much and since when, per currency, with "Saldar".
  - With no debt it says "Están al día". The meaning of "since when" is agreed with the owner first.
- **FW-072 (S) Fewer colours, with a meaning** (mockup first)
  - The debt sentence and amount are done in FW-091; this card covers the other colours.
  - Other amounts are in the text colour, except the green income of FW-093; blue and purple only identify Carlos and Daniela.
  - The wording still says it without colour; contrast passes the accessibility tests.
- **FW-082 (M) Simpler Movimientos and entry form** (mockup first)
  - A row shows what, when, amount and debt effect; tapping it opens the detail with Editar and Anular.
  - The form asks in order: amount, what it was, for whom, who paid. The turn shows only when it changes the split.
  - Everything that can be recorded, edited or voided today still can.
- **FW-095 (M) Suggested description** (after FW-082, mockup first)
  - Bills, the Ezeiza rent and the pension suggest name and month of the entry's date ("Agua enero 2027").
  - "Juani - Corte de pasto" suggests only its name; travel, gifts, repairs, paperwork, personal and other, nothing.
  - What the user typed is never replaced.
- **FW-100 (M) All movements with filters** (after FW-095, mockup first)
  - Movimientos lists every entry, newest first, grouped by month, 30 at a time with "Ver más".
  - "Filtrar" picks period (all, year, month), type (all, expense, income, other) and category or concept.
  - Search by description; "Mostrar anulados" moves into the filters; active filters are removed with one tap.
  - No totals per filter. After a save (FW-096) the full list is what opens.
- **FW-073 (S) Polish the forms**
  - No internal account code is shown (`C:Unreconciled:ARS`); the currency group has a Spanish label.
- **FW-074 (S) Hide what is not ready**
  - Facturas, its block on Pulso and the PDF share target are not offered; the code stays.
  - The calendar feed is valid and has no events.
- **FW-039 (S) Restore drill checks the ledger**
  - The drill fails unless postings add up to 0 per currency; the nightly backup runs it.

- **FW-084 (S) UI/UX audit** (last card of the phase)
  - The third-party `/impeccable` skill is reviewed by the owner before installing it.
  - It evaluates the Cuentas screens and changes nothing; findings are listed with a priority.
  - The owner picks which ones become cards; a design change updates its mockup first.

## Phase 2: Sierra bills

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

- **FW-098 (S) See and copy the bank details** (mockup first) → first one after phase 1.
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
- **FW-080 (M) Sell dollars for pesos** → moves to phase 1 if a sale is coming.
- **FW-081 (M) Taxes of the shared Ezeiza house** → needs an agreement between the siblings first.
- **FW-036 (M) Property details screen**
- **FW-038 (M) CSV and Beancount export**

## Ideas

Not approved. The owner decides if and when an idea becomes a card.

- CI: `playwright install --with-deps` was canceled at 9 minutes while still downloading system packages.
- Archive the `Unreconciled` accounts: they only served the archived Excel import.

## To verify

Built, committed and deployed before 2026-12-29. No development pending; archive each line when checked.

- **CI green on `d823d75`** (GitHub → Actions) closes: FW-029B, FW-029C, FW-044, FW-046, FW-047,
  FW-049 to FW-054, FW-056, FW-058A, FW-059A, FW-060A.
- **CI green and a look on Carlos's phone:**
  - Log out and in again (FW-045, FW-048).
  - Record a shared income and a dollar purchase (FW-058B, FW-060B).
  - Create a category and use it (FW-064).
  - Saldos and Pulso: each one's balance, "Por qué este saldo", no euros (FW-057, FW-062, FW-065).
- **After the FW-068 deploy, on Daniela's phone:** Saldos and Movimientos show no Galicia or Mercado Pago
  balance.
- FW-059B is checked with FW-069; FW-063 with FW-076.
