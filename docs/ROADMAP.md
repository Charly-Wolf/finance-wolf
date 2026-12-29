# Finance Wolf roadmap

The only source for scope and order. Agreed with the owner on 2026-12-29.
Cards: `KANBAN.md`. Product: `docs/design.md`. Original requirements: `docs/SPEC_TRACEABILITY.md`.

## Vision

Carlos and Daniela see, at any moment and from their own phones, how much of their common money
belongs to each one, in pesos and in dollars, and why. Bills, receipts and Carlos's own apartment are
added on top, one usable phase at a time. Runtime cost stays $0/month.

## Properties

- **Sierra:** cabin in Sierra de la Ventana, owned 50/50.
- **Ezeiza house:** owned 50/50 and rented out; the rent is common income.
- **Ezeiza apartment:** Carlos's alone, rented out. Daniela has no part in it.

## Rules

- Nothing outside this file is built without asking the owner. New ideas go to "Ideas" in `KANBAN.md`.
- One phase at a time. A phase closes when its exit criteria are met and the owner confirms.
- Before a phase starts, its cards are reviewed with the owner.

## Phase 1: Cuentas (current)

**Goal:** both siblings manage the common money in the app: pension and rent coming in, expenses for one
or for both, dollar purchases, and the debt between them. Nobody should think they have more money than
they do, and the debt is easy to understand and to bring to zero.

**Exit criteria**

- Both see the same totals on their phones.
- The totals match the bank, in pesos and in dollars.
- Two weeks pass without opening the Excel for this.

**Cards, in order:** FW-068, FW-085, FW-086, FW-090, FW-091, FW-073A, FW-092, FW-070A, FW-070B, FW-070C,
FW-093, FW-094, FW-070D, FW-096, FW-087, FW-069, FW-097, FW-083, FW-071A, FW-071B, FW-072, FW-082,
FW-095, FW-100,
FW-073, FW-074, FW-039, FW-084.

**Out:** due dates, receipts, Carlos's apartment, the old Excel history.

Usable today for entries dated from 2026-12-29.

## Phase 2: Sierra bills

**Goal:** water, electricity, ABL and ARBA of the cabin, with due dates and portal links, paid from the
app and reflected in Cuentas.

**Exit criteria:** one full month of Sierra bills is seen, paid and reflected in Cuentas.

**Cards, in order:** FW-075, FW-076, FW-077, FW-030.

**Risk:** counting a bill twice when it was already entered as an expense. Start with a new month.

## Phase 3: Receipts

**Goal:** the PDFs of bills and payments live in the app, linked to what they belong to.

**Exit criteria:** a payment opens its receipt, and new receipts no longer need Dropbox.

**Cards, in order:** FW-033, FW-034, FW-040, FW-035.

Until then Dropbox stays the place for receipts. PDFs already shared to the app stay in storage.

## Phase 4: Carlos's apartment

**Goal:** rent, monotributo, municipal tax, ARBA and the monthly invoice, private to Carlos.

**Exit criteria:** one full month of the apartment is recorded and Daniela does not see it.

**Cards, in order:** FW-078, FW-079, FW-037.

**Limit:** what is paid with common money stays visible to Daniela, at least its amount.

## Later, without a phase

- **FW-098** See and copy the CBU and alias of the common account. First one after phase 1.
- **FW-099A, FW-099B** Debit card details, encrypted with each one's passkey. After FW-098, only if the
  spike works on both phones.
- **FW-080** Sell dollars for pesos. Moves to phase 1 if a sale is coming.
- **FW-081** Taxes of the shared Ezeiza house. First the siblings agree how what Daniela pays is split.
- **FW-036** Property details screen. After phase 2, when there are references worth looking up.
- **FW-038** CSV and Beancount export. When there are several months of data.

## Not yet

- **Web Push:** the calendar feed of phase 2 has to prove insufficient first.
- **Automatic ARCA invoices:** one invoice a month does not justify handling the certificate.
- **AI for bills:** the few billers are read with fixed rules.
- **Galicia and Mercado Pago import:** those accounts are outside the common money.
- **Offline writes:** risk of conflicts, no need reported.

## Archived

- **Excel import (FW-031C, FW-032):** the opening of 2026-12-28 covers the history; importing it would
  count it twice.
