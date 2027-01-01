# Finance Wolf — Design v0.1

Status: product description. Phases and scope: `docs/ROADMAP.md`. Date: 2026-12-27, updated 2026-12-29.

## 1. Problem

Replace a messy Excel + Dropbox setup used by two siblings (Carlos in Germany, Daniela (sister) in Argentina)
to manage Argentine taxes/utilities, a shared account legally in the sister's name but economically
50/50, reciprocal debts, monthly rental invoicing and document archiving. Runtime cost: $0/month.

**Main goal** (2026-12-28): see how much of the common money is Carlos's and how much is Daniela's,
in ARS and in USD, whichever bank holds it.

## 2. Decisions so far

| #   | Decision                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Form factor: installable PWA (no app-store fees; iOS native would need $99/yr)                                                        |
| D2  | Stack: Vue 3 + TS PWA, Hono API on Cloudflare Workers, D1 (SQLite), R2 (files), Cloudflare Access (auth)                              |
| D3  | No chat bots (WhatsApp business-initiated messages are paid). Reminders: ICS calendar feed (primary), Web Push, optional email digest |
| D4  | IOU kept per currency (ARS, USD separately); settle often                                                                             |
| D5  | Sister is a full user (records payments, uploads receipts)                                                                            |
| D6  | Sister's Monotributo is out of scope for now                                                                                          |
| D7  | Only pesos are 50/50. Every dollar is Carlos's or Daniela's; a purchase with common pesos is for one of them or half each (replaces shared dollars) |
| D8  | Invoicing: only Carlos's apartment, manual via ARCA in MVP                                                                            |
| D9  | Import the full Excel history (multiple years)                                                                                        |
| D10 | Git: personal identity (Charly-Wolf) via repo-local config and the github-charly SSH alias |
| D11 | Personal GitHub (Charly-Wolf), private repos: CI on push + nightly encrypted D1 backup to a separate private repo `finance-wolf-backups` (backup option A) |
| D12 | FX valuation source: dólar oficial (display only) |
| D13 | UI: Spanish only (vue-i18n); code and docs in English |
| D14 | Notifications: MVP = ICS calendar feed (fixed reminders); Web Push with paid/unpaid awareness after MVP |
| D15 | Monorepo tool: npm workspaces |
| D16 | Balance per person first: own part of the common money + half the shared + the IOU (§6). Carlos's Galicia and Mercado Pago are outside it |
| D17 | The split is suggested from the paying account (§6): a category paid by turns is 50/50 from the common account; from an own account, whoever has the turn bears the total. The others start at 50/50 |
| D18 | Each one has their own dollars inside the common money, shown as "USD de Carlos" and "USD de Daniela"; they are spread over accounts of Daniela's, not at Banco Nación (FW-112). The account codes keep `BancoNacion` |
| D19 | Expense categories are editable (create, edit, delete; used ones are archived), each usable in ARS and USD. Income concepts are editable the same way (FW-097), always split 50/50, in ARS and USD |
| D20 | EUR is hidden in the UI; the database and API keep it |
| D21 | Delivery in four usable phases (`docs/ROADMAP.md`): Cuentas, Sierra bills, receipts, Carlos's apartment |
| D22 | The Excel import is archived (replaces D9): the live opening of 2026-12-28 covers the history |
| D23 | Daniela does not see the balances of Carlos's Galicia and Mercado Pago (phase 1), nor the entries and bills of Carlos's apartment (phase 4). What is paid with common money stays visible to both, at least its amount |
| D24 | For an entry dated before the opening, the app asks whether it was already included (today's balance stays) or forgotten (the balance changes). A forgotten one becomes included when the opening is corrected. Editing keeps the answer; with no opening, such an entry can only be voided |
| D25 | Dropbox stays the place for receipts until phase 3 is done |
| D26 | Cost: $0/month by default. An exception needs the owner's approval, and all together stay under $5/month. No own domain |
| D27 | Bank check: pesos against the common account; dollars per person, against what each one holds, because of D18 |
| D28 | A debt can be settled from the common account; it goes down by half of what is taken out, because half was already the creditor's |
| D29 | Carlos enters most movements and usually pays the Sierra bills; Daniela can do the same |
| D30 | AI may only propose: a person confirms and the app does the sums. The ledger stays the source of truth |

## 3. Existing tools verdict

No tool covers the core concept "legally hers, economically 50/50" + Argentine obligation calendar +
documents linked to payments. Best off-the-shelf hybrid (Sheets + Apps Script + Drive) ≈ 65–70%.
Build custom, borrow ideas:

- Spliit / Splitwise: split-entry UX
- Firefly III: rules engine for imports
- Beancount: plain-text export format (human-readable backup)
- Paperless-ngx: document model (correspondent / type / tags)

No reverse engineering: Galicia → CSV export; Mercado Pago → official API.

## 4. UX — core screens

The app has two areas, each with its own colour and heading:

- **Cuentas** (money between Carlos and Daniela): Saldos and Movimientos (entries by month with their
  effect on the balance, edit and void). Saving a new movement opens Movimientos on its month; closing
  it, or going back, asks first when an amount or a description was typed.
- **Facturas** (bills and the rent invoice), grouped by property: Sierra (shared), Ezeiza rented
  (shared), Carlos's Ezeiza apartment.

Navigation: Resumen · Saldos · + · Movimientos · Facturas. Ajustes (opening balances, categories, sign out)
opens from the avatar, shown with menu lines.
Pulso is the only screen showing both areas. Code keeps the name "obligation" for what the UI calls
Facturas. Mockups: `docs/mockups/`.
Until phase 2, Facturas and its block on Pulso only say they are not available yet.

1. Pulse (5-second check): month status (paid / due ≤7d / overdue), "Tu saldo" and Daniela's balance
   in ARS and USD, next 3 due items (portal link + copy partida), inbox count,
   invoice status.
2. Facturas (list per month grouped by property, Todas / Pendientes filter, assigned payer)
3. Mark paid (amount, date, funding account, receipt) — ~3 taps
4. Quick add transaction with split presets: Mine / Hers / 50-50 / Pool→me / Pool→her; a Gasto | Ingreso switch also records shared income (editable
   concepts, ARS or USD, always 50/50, into any account)
5. Balances & settle-up: "Tu saldo" first, then Daniela's, then the debt; for each currency with a debt, the last five movements that changed it
   plus one line for the earlier ones
6. Property vault (partida, nomenclatura catastral, account numbers, portal links, contracts, tenant,
   rent-adjustment clause)
7. Documents inbox + archive
8. Invoices (monthly checklist, record number + PDF)
9. Settings (accounts, categories, rotation, notifications, export); categories open from Ajustes, grouped
   (Sierra, Ezeiza, others), with create, rename, delete and archive
10. Opening balances (from Ajustes): cutoff date (yesterday by default), the balances of Carlos's and the
    pool accounts and the IOU per currency, review and confirm. Only one can be live; to correct it,
    void it in Movimientos and enter it again.

Phone input: Android Web Share Target; iOS Shortcut posting to the API; in-app upload.

## 5. Feature phases

Moved to `docs/ROADMAP.md`. The original MVP and what became of it: `docs/SPEC_TRACEABILITY.md`.

Outside the app: enable débito automático wherever possible; the app confirms via statements.

## 6. Ledger model

Two layers.

**Layer A — double entry (money movement).** Every transaction balances to 0 per currency; accounts
map to real places so they reconcile with statements. Owner prefixes: C (Carlos), D (Daniela),
P (pool). Physical accounts may hold several owners' money via owner sub-accounts:

- Assets: `C:Galicia:ARS`, `C:Galicia:USD`, `C:MercadoPago:ARS`, `C:MercadoPago:USD`,
  `P:BancoNacion:ARS`, `C:BancoNacion:USD:Carlos`,
  `D:BancoNacion:USD:Daniela`
- Income: `C:Rent-Apartment`; shared concepts `P:Rent-Ezeiza2`, `P:Pension`, `P:BankInterest` and any added in the app, each in ARS and USD (economic split 50/50)
- Expenses: `C:Tax:Monotributo`, `C:Ezeiza:Municipal`, `C:ARBA`, `P:Sierra:ARBA`, `P:Sierra:Muni`,
  `P:Sierra:Coop-Electric`, `D:Personal:*`, `C:Personal:*`

**Layer B — economic allocation (fairness).** Each transaction has funding fractions `f`
(pool = ½/½, C account = 1/0, D account = 0/1) and benefit fractions `b` (mine 1/0, hers 0/1,
shared ½/½).

```
ΔIOU(D owes C) = amount × (f_C − b_C), per currency
```

| Case                                   | Postings                                                             | ΔIOU                   |
| -------------------------------------- | -------------------------------------------------------------------- | ---------------------- |
| Shared bill from pool                  | `P:Sierra:ARBA +100 / P:BancoNacion:ARS −100`                          | 0                      |
| Her flight from pool                   | `D:Travel +300 / P:BancoNacion:ARS −300`                               | +150                   |
| Carlos pays shared bill               | `P:Sierra:Muni +100 / C:Galicia:ARS −100`                              | +50                    |
| Carlos pays her personal bill         | `D:Personal +100 / C:Galicia:ARS −100`                                 | +100                   |
| Rent / pension into pool              | `P:BancoNacion:ARS +X / P:Income −X`                                   | 0                      |
| USD purchase, half each with pool ARS | `C:…:USD:Carlos +Y/2`, `D:…:USD:Daniela +Y/2 USD / P:BancoNacion:ARS −X ARS` | 0 |
| Carlos-only USD purchase with pool ARS | `C:BancoNacion:USD:Carlos +Y USD / P:BancoNacion:ARS −X ARS`           | −X/2 ARS (Carlos owes) |
| Daniela-only USD purchase with pool ARS| `D:BancoNacion:USD:Daniela +Y USD / P:BancoNacion:ARS −X ARS`          | +X/2 ARS (Daniela owes)|
| Withdrawal X from the pool: U buys dollars for Carlos, the rest stays with Daniela | `C:BancoNacion:USD:Carlos +Y USD`, `D:Unreconciled:ARS +(X−U) ARS / P:BancoNacion:ARS −X ARS` | X/2 − U ARS (0 when U is half) |
| Settlement                            | `C:… +N / D:… −N` (type = settlement)                                 | resets                 |

Rules:

- Refined in `docs/technical-plan.md` §1: fractions became integer shares per person
  (`ΔIOU = −Δa_C − share_C`), FX uses trading accounts, append-only is enforced by SQLite triggers.
- USD purchases are paid with pool pesos and each one keeps their own dollars (D18). The pesos entered
  are everything debited (taxes and fees included); the rate is derived from both amounts (ARS per
  USD, four decimals) with source `Banco Nación`.
- The month rotation is only a suggestion; the ledger is the truth.
- **Balance per person**, per currency: own buckets inside the common money + half of the shared
  accounts + the IOU (Carlos adds it, Daniela subtracts it). The two balances add up to all the
  common money. Carlos's Galicia and Mercado Pago and the `Unreconciled` accounts are not part of it.
- **Suggested split** (always shown, always editable, frozen when saved):

  | Paid by turns, paid from     | Suggested split          | IOU effect                                  |
  | ---------------------------- | ------------------------ | ------------------------------------------- |
  | Common account               | 50/50                    | none                                        |
  | Own account, with a turn     | turn holder bears all    | none if they paid; otherwise they owe it all |
  | Own account, turn not used   | 50/50                    | the other owes half                         |

  Each category says whether it is paid by turns; at first only Sierra water, electricity, ABL and ARBA.
  The turn can be changed or left unused for one payment. Entries already saved keep their split.

- Initial categories: Sierra (water, electricity, ABL, ARBA), Ezeiza (municipal, ARBA), house
  repairs, lawyer and paperwork, phone and internet, travel, gifts, monotributo, personal, other.
- The ledger is append-only; corrections are reversals.
- Money as integer minor units + currency; FX rates as decimal strings.

**Documents & invoicing:**

- ObligationTemplate: property, authority, account/partida, portal URL, schedule, default payer
- ObligationInstance: period (`YYYY-MM`), due date, expected/actual amount, status, docs, payment tx
- Document: type, property, period, content hash, storage key (write-once, soft delete)
- RentInvoice: obligation instance of type invoice → number/CAE + PDF + income transaction

## 7. Automation & AI

- Deterministic first: ~8 recurring billers → pdf.js text extraction in the browser + per-biller
  regex templates. Matching, duplicates, missing receipts, due dates, IPC-adjusted amount anomalies,
  IOU thresholds and Monotributo limits are all rules.
- Workers AI (free daily allocation, no training on data): fallback for scans / unknown billers.
- Gemini free tier: avoid for tax docs (free-tier content may be used by Google).
- Local Ollama on Mac: one-time Dropbox backfill.
- AI only proposes; a human confirms in the inbox; it never posts directly to the ledger.

## 8. Architecture

- npm workspaces monorepo: `apps/web` (Vue 3, Vite, vite-plugin-pwa, vue-i18n),
  `apps/api` (Hono on Workers, Drizzle, D1), `packages/shared` (Zod schemas, money/date utils)
- One Worker serves frontend + API (same origin, no CORS)
- Auth: Cloudflare Access (Google / email OTP), Worker verifies Access JWT; fallback passkeys
- ICS feed: secret-token URL excluded from Access
- Cron Triggers: monthly instance generation, reminders, backups
- Tests: Vitest, Playwright

Free limits (verify at spike): Workers 100k req/day, 10 ms CPU/request; D1 5 GB total,
5M reads + 100k writes/day; R2 10 GB, free egress; Workers AI 10k neurons/day.

Why not Spring/Kotlin: no reliable free JVM hosting (sleeping / cold starts, or self-managed VM).
Why not Supabase: free projects pause after 7 days of low activity.

Gotchas:

- Time: store instants in UTC; due dates as plain dates in `America/Argentina/Buenos_Aires`;
  periods as `YYYY-MM`; no JS `Date` for date-only fields; reminders at 09:00 AR (DE is +4h/+5h).
- Workers 10 ms CPU → parse PDFs client-side.
- Access session expiry breaks background fetches → long session + clean re-login UX.
- Email ingestion via Cloudflare needs a paid domain → use Apps Script instead (Phase 3).
- iOS PWA: push only when installed, no share target, storage may be evicted.
- Never store clave fiscal or bank passwords; ARCA cert only in secrets.

### Spike results

- FW-001 (Cloudflare Access + PWA install), 2026-12-27:
  - Deployed to `https://finance-wolf.cardan1990.workers.dev`, D1 `finance-wolf` (region WEUR),
    protected by Access (policy "Allow Carlos", login via One-time PIN).
  - Android (Chrome): emailed code arrives, install works, installed app opens without a re-login.
  - Session is the `CF_Authorization` cookie; logout at `/cdn-cgi/access/logout`.
  - The Cloudflare-account login method is also offered when logged in to the dashboard;
    One-time PIN has to be added under Zero Trust → Settings → Authentication → Login methods.
  - Decision: Access session duration 30 days (phone screen lock is the first biometric layer;
    revoke sessions in Zero Trust if a device is lost). A server-verified passkey (WebAuthn)
    step-up is planned for Phase 2; a client-only biometric lock is rejected (no real security).
  - iPhone: Daniela signs in and uses the app (owner, 2026-12-29).
- FW-004 (ICS feed), 2026-12-27, Android + Google Calendar:
  - `GET /api/calendar/<token>.ics` works behind a second Access application on path `api/calendar/*`
    with a Bypass policy (Everyone); the rest of the app still asks for login. Wrong token → 404.
  - Google Calendar subscribed by URL and synced to the Android app.
  - Finding: Google **ignores the VALARM** of a subscribed feed (no notification until added by hand).
    Decision: set a default notification on the subscribed calendar in the Google Calendar app
    (Settings → the calendar → Event notifications, e.g. 1 day before at 09:00). One-time, per device.
    The VALARM stays in the feed for Apple Calendar, which honours it (to verify on the iPhone).
  - Events are marked `TRANSP:TRANSPARENT` so they do not show the user as busy.
  - Still open: Apple Calendar on the iPhone; Google's refresh interval for subscribed feeds
    (hours, not controllable) means the feed is for reminders, not live status.
- FW-003 (bill extraction), 2026-12-27, on real Sierra de la Ventana bills (coopersive electricity,
  Tornquist sanitario and ABL):
  - All three PDFs have a text layer; pdf.js (`pdfjs-dist`) extracts it and small per-biller
    parsers (`packages/shared/src/bills/`) read amount, period, due date and partida/supply.
    Values matched the paper bills. No OCR or AI needed for these. Parsers fail loudly on an
    unknown layout and check that principal + interest + extras = total.
  - Gotcha 1: Tornquist vouchers are generated on demand. The "due date" is the generation date
    and interest is already included. Store principal and interest separately; the real due date
    comes from the biller schedule, not the voucher.
  - Gotcha 2: Coopersive shows two dues (1st and surcharged 2nd). Use the 1st as the bill amount
    and keep the 2nd as a note.
  - Gotcha 3: period formats differ (`11/2026` vs `2026-12`); normalise to `YYYY-MM`. Coopersive
    bills the previous month's consumption.
  - Not yet tested: ARBA and Ezeiza municipal bills (card FW-017).
  - Document storage key convention (R2): `bills/{property}/{biller}/{YYYY}/{YYYY-MM}/{file}.pdf`.
    This is only a browsing convention; the database row (period, biller, property, partida,
    amount, due date, status, R2 key) is the source of truth.
  - Real bills live in `docs/private/` (git-ignored), never in git or in test fixtures.

## 9. Backups (3-2-1)

1. D1 Time Travel (point-in-time restore; free retention to verify)
2. Nightly logical dump, encrypted with `age`:
   - Option A (GitHub allowed): GitHub Actions → `wrangler d1 export` → private backup repo
   - Option B (no GitHub): cron Worker → JSONL dump to R2 → weekly rclone from Mac to
     Google Drive / Backblaze B2
3. Weekly R2 documents copy to Backblaze B2 or Google Drive
4. Automated restore drill: load dump into SQLite, check row counts and Σ postings = 0 per currency
5. Human-readable CSV + Beancount export
6. All infra as config → rebuild in < 1 hour

## 10. Open questions

- None currently.

## 11. Handoff gate → technical planning (passed)

Spikes FW-001..FW-006 done, open questions answered, decisions recorded.
Output of technical planning: ERD, API contract, thin TDD slice backlog → `docs/technical-plan.md` (FW-009).
