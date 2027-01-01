# Finance Wolf Kanban

`Next → In Progress → Review → Done (archived)`

Phases and exit criteria: `docs/ROADMAP.md`. Finished cards: `docs/archive/kanban-2026.md`.

## Rules

- One card in progress, at most three in Review.
- Only cards of the current phase start. Later phases are reviewed with the owner first.
- One card = one testable change = one commit by the user. Sizes: S, M, L. Split an L when planning it.
- A finished card moves to the archive as one line.
- A card always has an ID, size (S/M/L), title and acceptance criteria. Only if needed: **Why** (one line, when the
  title does not explain it), **Out of scope** (something easy to confuse) and **Questions** (a missing rule; removed
  once decided). No other fields. Old cards are adjusted when their phase is reviewed.

## In Progress

## Review

- **FW-143 (M) `npm run ci`: the GitHub Actions runs in text**
  - Acceptance: last CI and Backup runs; for the newest and those running, jobs and steps with durations, the failed
    step, its annotations and the time left estimated from earlier successful runs. No token nor `gh`.
  - Acceptance: a shared cache keeps within 60 anonymous requests an hour and shows how old the data is. Exit code:
    0 green, 1 failed, 2 running or unknown. A failed e2e annotates the test in CI.
  - Out of scope: full logs, re-running or cancelling, the view in `npm run board` (FW-144).

- **FW-145 (S) Card descriptions on `npm run board`**
  - Acceptance: a card's sub-bullets, folded; a click opens them and they stay open when the board updates itself.
  - Acceptance: the same in the three columns and in "Otras fases"; a card without sub-bullets looks as before.

- **FW-146 (M) `npm run board` readable at a glance**
  - Acceptance: numbers on top (Te toca a vos, En curso, En revisión, Próximas, with IDs), each a link to its section; amber
    with something pending, red with 3 in Review. Then phases, Kanban, pending tasks and ideas.
  - Acceptance: a line of the roadmap phases (current with its goal, later ones dimmed, card count, click to its
    cards) and the exit criteria folded, without ticks or percentage.
  - Acceptance: card descriptions with labels and short bullets; the whole card opens it, plus "abrir/cerrar todas";
    pending tasks cut to 2 lines; what is open stays open when the board updates itself.
  - Acceptance: each label of a card has its colour and emoji, and a closed card shows which ones it holds.
  - Out of scope: the GitHub runs (FW-144).

## Phase 1: Cuentas (current), in order

### Part A: figures to trust

All its cards are done.

When part A is deployed, the two weeks without Excel start, in parallel with part B.

### Part B: easy to understand

The mockups of FW-071A, FW-071B and FW-082 are approved together, before FW-082 is coded; the code is one card at a time. The app is their
base, with what `docs/ui-audit.md` takes from the old mockups. A mockup always matches the app: a card that changes a
screen updates it in the same card. `A..` below are findings of that audit.

All its cards are done.

### Part C: design system

Inspired by the icon, without a redesign. It does not block closing the phase. The owner compared other palettes and kept
the current colours, so FW-126 (indigo) was dropped (2026-12-31).

### Part D: tools the owner runs

It does not block closing the phase.

- **FW-147 (M) Archived cards and card links on `npm run board`** (before FW-144)
  - Acceptance: the archived cards, folded at the end, with a search box.
  - Acceptance: a card ID anywhere on the page is a link that opens that card in a modal, without losing the place.
  - Out of scope: a modal on the cards of the columns; they keep opening in place.

- **FW-148 (M) Card summary and type on `npm run board`** (after FW-147)
  - Why: to know what a card is about without opening it.
  - Acceptance: each open card has a one-line `Summary` in plain English, shown with 💬 on the closed card and not
    repeating the title; the card rule in "Rules" and the `finance-wolf-slice` skill include it.
  - Acceptance: each open card has one type (App, Tools, Security or Docs), with its colour and emoji, and the Kanban
    can be filtered by it.
  - Out of scope: epics; the phases already group the cards.

- **FW-144 (S) The runs on `npm run board`** (after FW-143)
  - Acceptance: a CI section with jobs, steps, progress, a local countdown and a link to the run. GitHub is asked only
    while a run is in progress, when the page opens, when local Git refs or tags change, and with "Actualizar".
  - Acceptance: the page's one-second question stays on the local server; the FW-143 cache and budget are reused.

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
