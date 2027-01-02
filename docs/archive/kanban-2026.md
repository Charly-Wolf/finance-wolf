# Kanban archive, December 2026

Do not read it at session start. Only the list just below grows; the rest is frozen since 2026-12-29
(commit `d823d75`).
Current status: `KANBAN.md`. Phases: `docs/ROADMAP.md`.

# Finished since 2026-12-29

Newest first: a line per card and, under it, its bullets.

- **FW-166 (S) Dollar purchase in two options** (owner, 2027-01-02; mockups approved with those of FW-167)
  - Type: App.
  - Summary: "Compra USD" first asks only whether part of the pesos or all of them bought dollars.
  - Acceptance: "Transferencia ARS a Daniela + compra USD para Carlos" comes chosen; "Todo a dólares" shows Carlos, Daniela and
    "Mitad cada uno" with none chosen, the amounts appear after choosing, and saving without choosing says so; a
    correction or a message opens on its option; ledger entries and debt do not change.
  - Also: every screen says ARS and USD in words and keeps AR$ and US$ for figures; the pesos field says "ARS usados
    para comprar los USD".
- **FW-165 (S) Stronger "more below" arrow** (owner, 2027-01-02)
  - `--brand` border and double chevron that bobs, still with reduced motion.
- **FW-153** The kind of each run on the board (checked by the owner, 2027-01-01)
  - Type: Tools.
  - Summary: CI, deploy and backup runs are told apart at a glance.
  - Acceptance: each run has a coloured label without emojis (CI, DEPLOY, BACKUP), also in the side summary;
    tapping it opens that run, and the links to the CI and Backup lists are gone; a failed run keeps
    "Reintentar en GitHub" and its deploy warning.
- **FW-151** "Backup ahora" on the board (checked by the owner, 2027-01-01)
  - Type: Tools
  - Summary: Back up production without opening a terminal.
  - Acceptance: the button asks to confirm, runs `./backup` and shows how it ended.
  - Acceptance: another page open in the browser cannot start it.
  - Acceptance: `CLAUDE.md` says to remind the owner of the button instead of the command; agents never press it.
  - Out of scope: deploying from the board.
- **FW-150** Warn about a slow CI step on the board (checked by the owner, 2027-01-01)
  - Type: Tools
  - Summary: See on the board that a run may be hanging.
  - Acceptance: a running step that takes more than twice its usual time, and at least 30 s over, is marked ⚠️.
    The usual time comes from the earlier successful runs, without extra questions to GitHub.
- **FW-149** Links to GitHub on `npm run board` (checked by the owner, 2027-01-01)
  - Type: Tools
  - Summary: Open Actions, or retry what failed, in one click.
  - Acceptance: the CI section links to the CI and Backup pages of Actions, also without data from GitHub.
  - Acceptance: a failed run says "Reintentar en GitHub", and warns when retrying it may deploy again.
  - Out of scope: re-running from the board, a token or `gh`.
- **FW-148** Card summary and type on `npm run board` (checked by the owner, 2027-01-01)
  - Type: Tools
  - Summary: See what each card is for and show only one kind of work.
  - Why: to know what a card is about without opening it.
  - Acceptance: each open card has a one-line `Summary` in plain English, shown with 💬 on the closed card and not
    repeating the title; the card rule in "Rules" and the `finance-wolf-slice` skill include it.
  - Acceptance: each open card has one type (App, Tools, Security or Docs), with its colour and emoji, and the Kanban
    can be filtered by it.
  - Acceptance: one Kanban with every phase, filtered by phase (the current one at first) and by type together; it
    replaces "Otras fases".
  - Out of scope: epics; the phases already group the cards.
- **FW-147** Archived cards and card links on `npm run board` (checked by the owner, 2027-01-01)
  - Acceptance: the archived cards, folded at the end, with a search box.
  - Acceptance: a card ID anywhere on the page is a link that opens that card in a modal, without losing the place.
  - Out of scope: a modal on the cards of the columns; they keep opening in place.
- **FW-146** `npm run board` readable at a glance (checked by the owner, 2027-01-01)
  - Acceptance: numbers on top (Te toca a vos, En curso, En revisión, Próximas, with IDs), each a link to its section; amber
    with something pending, red with 3 in Review. Then phases, Kanban, pending tasks and ideas.
  - Acceptance: a line of the roadmap phases (current with its goal, later ones dimmed, card count, click to its
    cards) and the exit criteria folded, without ticks or percentage.
  - Acceptance: card descriptions with labels and short bullets; the whole card opens it, plus "abrir/cerrar todas";
    pending tasks cut to 2 lines; what is open stays open when the board updates itself.
  - Acceptance: each label of a card has its colour and emoji, and a closed card shows which ones it holds.
  - Out of scope: the GitHub runs (FW-144).
- **FW-145** Card descriptions on `npm run board` (checked by the owner, 2027-01-01)
  - Acceptance: a card's sub-bullets, folded; a click opens them and they stay open when the board updates itself.
  - Acceptance: the same in the three columns and in "Otras fases"; a card without sub-bullets looks as before.
- **FW-143** `npm run ci`: the GitHub Actions runs in text (checked by the owner, 2027-01-01)
  - Acceptance: last CI and Backup runs; for the newest and those running, jobs and steps with durations, the failed
    step, its annotations and the time left estimated from earlier successful runs. No token nor `gh`.
  - Acceptance: a shared cache keeps within 60 anonymous requests an hour and shows how old the data is. Exit code:
    0 green, 1 failed, 2 running or unknown. A failed e2e annotates the test in CI.
  - Out of scope: full logs, re-running or cancelling, the view in `npm run board` (FW-144).
- **FW-131** One local database, the production copy, and one command (`npm run dev`, `db:copy-prod`)
- **FW-089** The public backup log no longer shows the D1 download link
- **FW-086** Local copy of the production data (`db:copy-prod`, `dev:prod-copy`)
- **FW-088** Restore drill loads the dump again (foreign keys checked after loading)
- **FW-085** Try the app locally as either sibling (`/api/dev`, `*.localhost`)
- **FW-068** Daniela gets no balance of Carlos's Galicia and Mercado Pago from the API
---

# Board as of 2026-12-29

Local-first workflow:

`Backlog → Ready → In Progress → Review → Done`

## Rules

- Keep at most one card in **In Progress**.
- Keep each card small, testable, and suitable for one local commit.
- Move a card to **Review** only when its acceptance criteria are satisfied.
- Agents never push; the user pushes with their own scripts.
- Link details to `docs/design.md`; keep this board focused on delivery status.

## Backlog

Details per card: `docs/technical-plan.md` §5.

No next card is ordered.

### Cuentas — balance per person (current focus)


### Parked

- **FW-031C, FW-032 — Excel import** (matching, decisions file, apply)
- **FW-033, FW-034, FW-035 — Documents**
- **FW-037 — Rent invoice checklist + income booking**
- **Daniela's opening dollars** (no card yet)

### M2 — Facturas (parked; using Cuentas does not wait for it)

Balances stay provisional until the opening balances are entered.

- **FW-030 — ICS feed from open instances** (postponed)

### M5 — Vault, invoice, export

- **FW-036 — Property vault screen**
- **FW-038 — CSV + Beancount export**
- **FW-039 — Restore drill checks Σ postings = 0 per currency**
- **FW-040 — R2 documents backup**

## Ready

### M1 — Ledger

### Handoff gate: spikes

- **FW-017 — Spike: pdf.js templates for ARBA and Ezeiza municipal bills**
  - AC: amount, due date, partida extracted correctly from one real bill of each (owner has no copies yet).

## In Progress



## Review

- **FW-065 — Hide EUR** → Quick Add, History edit and the opening debt offer EUR only while some is held or owed (`lib/eur.ts`, `useEurInUse`); editing a EUR entry keeps it. Saldos and Pulso already hid it. Web only, no migration. Remaining AC: CI green after push; after deploy, owner checks it on Android
- **FW-067 — Saldos, Pulso and debt wording follow the signed-in member** → `useViewer` in web; with D, "Tu saldo", colours, debt wording, signs, "Mío" and account names are Daniela's; with C nothing changes. Web only, no migration. Remaining AC: CI green after push; after deploy, Daniela checks Saldos and Pulso on her iPhone
- **FW-064 — Editable expense categories in ARS and USD** → migration `0007_categories.sql` (14 categories, one expense account per currency); `GET/POST/PATCH/DELETE /api/categories`; "Categorías de gasto" under Más; Quick Add groups them by name. Remaining AC: CI green after push; `npm run deploy` (applies 0007); owner checks it on Android
- **FW-063 — Suggest the split from the paying account** → `suggestRotationSplit` in shared; `allocationRule` on `/api/obligations` and new `GET /api/rotation`; "Turno" on Mark Paid and, for Sierra categories, on Quick Add; picking a split no longer resets category or a chosen account. Fix: a split picked before choosing a Sierra category stands, and another month's suggestion is dropped when its turn is not known. No migration. Remaining AC: CI green after push; after deploy, owner checks it on Android
- **FW-062 — "Tu saldo" and Daniela's balance** → `calculatePersonBalances` in shared; `people` in `/api/balances` and `/api/pulse`; Saldos and Pulso follow the mockups; "Provisorio" goes away while an opening is live. No migration. Remaining AC: CI green after push; after deploy, owner checks it on Android
- **FW-061 — Plan balance per person, split by account and categories** → `design.md`, `technical-plan.md` and mockups (new `categories.html`); no app code. Remaining AC: owner reviews the mockups
- **FW-031B3 — Import stage: Carlos and USD tabs** → one event per Carlos bill and month, and per dollar purchase in the `USD Carlos` block; all `unresolved` or `skipped` (no payer, no pesos); the report compares the written dollar balance. Remaining AC: CI green after push; owner reviews the report
- **FW-031A1 — Import stage: Sierra tab spellings** → the four Sierra concept names and "Charly" (with or without the place) are recognised; the first real run had no `ready` row. Remaining AC: CI green after push; owner runs the import again
- **FW-031B2 — Import stage: settlement worksheets and arrears tabs** → paid items of 11-4-23 and 10-3-23 with their IOU change (calculations skipped, the Mercado Pago transfer as its own event); arrears with principal and interest and no IOU change until there is an allocation rule; all `unresolved`; the report compares the written differences and the arrears total. Remaining AC: CI green after push; owner reviews the report
- **FW-031B1 — Import stage: Saldo Daniela and Saldo con Daniela VIEJO tabs** → both tabs become `unresolved` events with the IOU change and the Sierra rows behind it; report adds counts per tab and each tab's written total, which matches the sheet's running balance. Remaining AC: CI green after push; owner reviews the report
- **FW-031A — Import stage: Sierra tab into events + report** → `node scripts/import-excel.ts` writes `import-manifest.json` and `import-report.md` to `docs/private/`, never to D1; only water, ABL and electricity rows can be `ready`. Remaining AC: CI green after push; owner runs it on the real file and reviews the report
- **FW-057 — "Por qué este saldo" on Saldos** → per currency with a debt: the five newest movements that changed it (voided ones hidden), "Movimientos anteriores" for the rest, the total from `/api/balances`, and "Ver todos" to Movimientos. Web only; mockup `balances.html`. Remaining AC: CI green after push; after deploy, owner checks it on Android
- **FW-058B — Web: record USD purchases** → third option Gasto | Ingreso | Dólares in Quick Add with its own form (pesos debited, dollars received, derived rate, for whom, debt effect); History tags it "Compra USD" with both amounts, rate, split and peso effect, void only; mockups `quick-add.html#usd`, `movements.html`, `balances.html`. Remaining AC: CI green after push; after deploy, owner checks it on Android
- **FW-058A — USD purchases: ledger, migration and API** → preset `usd-daniela` beside `usd-shared` and `usd-carlos`; `deriveFxRate` (ARS per USD, four decimals); migration `0006_daniela_usd` adds `D:BancoNacion:USD:Daniela`, named "Banco Nación de Daniela" and preselected for her in USD. Web form done in FW-058B. Remaining AC: CI green after push; migration applied by the next deploy
- **FW-060B — Web: record shared income** → Gasto | Ingreso switch in Quick Add (ARS only; concept Alquiler Ezeiza or Pensión; receiving account, pool preselected; debt effect); History tags it "Ingreso" and allows edit and void; the switch is hidden when editing; mockups `quick-add.html#income` and `movements.html`. Remaining AC: CI green after push; after deploy, owner checks it on Android
- **FW-060A — Shared income: ledger and API** → preset `shared-income` (50/50, into any asset account) saved as kind `income`; `presetFromTransaction` reads it back; no migration. Remaining AC: CI green after push
- **FW-059B — Web: opening balances screen** → Más → Saldos iniciales: cutoff date (yesterday), balances of Carlos's and the pool accounts, IOU per currency, review and confirm; a live opening shows its date and leads to Movimientos; History shows it as "Saldo inicial" (void only); specific messages for the three opening 409 codes; mockup `opening.html`. Remaining AC: CI green after push; after deploy, owner enters the real figures
- **FW-059A — Opening balances: ledger, migration and API** → `buildOpening` in the shared ledger; migration `0005_opening` adds `Equity:Opening:ARS|USD|EUR` and a finalize trigger (one live opening; none over live entries dated up to its date; no new entries under it); create, replace and pay return 409 `opening_exists`, `entries_before_cutoff` or `before_cutoff`. Screen in FW-059B. Remaining AC: CI green after push; migration applied by the next deploy
- **FW-056 — Web: two areas and navigation from the mockups** → Pulso · Cuentas · + · Facturas · Más with tinted area headers; Saldos | Movimientos switch; Pulso as one Cuentas block and one Facturas block; Facturas filtered only by Todas / Pendientes; movement rows with amount and debt change on the right; mockups and `design.md` §4 updated to match. Left out (no API): property ownership pill, month owner on Pulso, rent invoice item, PDF prefill, attach receipt. Remaining AC: CI green after push
- **FW-050B — History: edit quick-add entries** → Editar on Mío, De Daniela, Compartido and pool transfers, saved through `/replace`; `presetFromTransaction` in the shared ledger; the Quick Add form is now `components/MovementForm.vue`; no change on save writes nothing; an archived account must be chosen again. Remaining AC: CI green after push
- **FW-050A — History screen: entries by month + void** → opened from Saldos; a void is dated as the original; either member can void any entry; `GET /api/transactions` adds `reversedById`. Remaining AC: CI green after push
- **FW-049 — `POST /api/transactions/:id/replace`** → reversal dated as the original plus the corrected entry in one D1 batch; reversals and obligation payments are refused; the two entries are linked only in the audit log. Remaining AC: CI green after push
- **FW-029C — Mockup parity: Balances + Quick Add screens** → one main ARS balance, pool holder shown, settlement in a bottom sheet with the balance left after paying; Quick Add with account tiles and the real IOU change; `BottomSheet`, `AccountTiles`, `IouEffect` and `lib/iouEffect.ts` shared with Mark Paid; the Quick Add button is visible again on its own screen. Left out: balance-changing movements list (overlaps FW-050), other split, USD purchase, attach receipt. Remaining AC: CI green after push
- **FW-054 — Web refactor: split Pulse, Quick Add, Balances** → `features/pulse/` (with `PulseDueCard`), `features/quick-add/` and `features/balances/` (with `SettlementForm`); no behavior changes (20 local screenshots identical before and after). Remaining AC: CI green after push
- **FW-053 — Web refactor: split Obligations** → `features/obligations/` with screen, `ObligationRow`, `PaymentSheet`, labels and payment logic; no behavior changes (Android screenshots identical; desktop differs by 9 anti-aliasing pixels on the frame corner). Remaining AC: CI green after push
- **FW-052 — Web refactor: shared `composables/` and `lib/`** → date, money, account, icon, retry-ID and API helpers in `lib/`; `useLoad` and `useSession` in `composables/`; no behavior or visual changes (12 local screenshots identical before and after). Remaining AC: CI green after push
- **FW-051 — Web refactor: split `App.vue`** → `AppBar`, `BottomNav`, `SessionGate` and the More screen as own components; no behavior or visual changes (20 local screenshots identical before and after). Remaining AC: CI green after push
- **FW-048 — Login screen when signed out** → `GET /api/me` on start; signed out shows only "Iniciar sesión", offline shows a retry, non-members get logout; an expired session mid-use does the same; passkey login documented in `docs/deploy.md`. Remaining AC: CI green after push; after deploy, owner checks the screen on Android

- **FW-047 — Date defaults to today** → Nuevo movimiento and the settlement form prefill the Buenos Aires date. Remaining AC: CI green after push
- **FW-029B — Mockup parity: Obligations + Mark Paid screens** → list, bottom sheet, account tiles, shares in pesos, date prefill and IOU effect from the shared ledger; paid and skipped rows no longer open the form; unreadable charges block the payment; mockups place the pool at Banco Nación. Remaining AC: CI green after push
- **FW-046 — Spanish only** → English and the language switcher removed, vue-i18n kept with `es` only; `AGENTS.md`, design D13 and the mockup skill updated. Remaining AC: CI green after push
- **FW-045 — Logout** → link on Más to `/cdn-cgi/access/logout`, excluded from the service worker fallback; `GET /api/login` to sign back in; "Iniciar sesión" shows when the API is unreachable. Remaining AC: after deploy, owner logs out and signs in again on Android
- **FW-044 — Accessibility + core-flow e2e checks** → axe (WCAG 2.1 A/AA) on the five screens at desktop, Android and iPhone; pay, skip and undo e2e on an isolated D1; the list stays visible after paying; contrast and focus fixes. Remaining AC: CI green with WebKit after push
- **FW-009 — Technical plan: ERD, API contract, TDD slice backlog** → `docs/technical-plan.md`, reviewed by a rubber-duck agent (5 issues folded in); UI mockups of 5 core screens in `docs/mockups/` (open `index.html`). Remaining AC: owner reads and approves
- **FW-006 — Spike: Excel history mapping** → all 8 tabs and the Sierra columns mapped, decisions recorded (row-by-row import, opening balance 0, rotation as data); see `docs/excel-mapping.md`. Remaining AC: owner reads the doc and confirms
- **FW-001 — Spike: Cloudflare Access + PWA install on iPhone and Android** → Android ✅ (emailed code, install, no re-login); session set to 30 days; results in `docs/design.md` §8. Remaining AC: sister's iPhone + her email in the Access policy (no device yet)

## Done

- **FW-066 — Header and greeting follow the signed-in member** → avatar and Pulso greeting use `person` from `/api/me`; names in `shared/src/members.ts`. Deployed; Daniela sees her name. Saldos and Pulso followed in FW-067
- **FW-055 — Mockups for two areas, Cuentas and Facturas** → navigation A (Pulso · Cuentas · + · Facturas · Más), Movimientos mockup, area colours and headings; `design.md` §4 and `AGENTS.md` updated; no app code.
- **FW-043 — Project skills** → `.claude/skills/` with `finance-wolf-slice` (card delivery and session checkpoints), `finance-wolf-ledger` (money and IOU rules) and `finance-wolf-web-mockup` (mockup parity)
- **FW-042 — Claude instructions + handoff** → `CLAUDE.md` imports `AGENTS.md` and adds brief replies, session and model notices, and isolation rules; `CLAUDE_HANDOFF.md` carries state and the next work queue
- **FW-041 — Isolate local Claude configuration** → ignore rules for secrets, local state and private data; shared `.claude/settings.json` asks before Cloudflare account access and denies Supabase, private files, commit, push, deploy and secrets
- **FW-029A — Mockup parity: app shell + Pulse screen** → 412px desktop phone canvas, full-screen mobile shell, mockup app bar/bottom nav/FAB/More panel, and Pulse card/icon/status visual parity
- **FW-029 — `GET /api/pulse` + Pulse screen** → authenticated M2 snapshot with Buenos Aires month status, derived IOU/pool totals, cross-month next-three obligations, and bilingual Pulse-first PWA navigation
- **FW-028 — Web: obligations month view + mark paid** → bilingual month navigation/filtering, portal/reference actions, shown-allocation payment sheet, retry-safe pay, and skip/undo UI backed by typed API schemas
- **FW-027 — `GET /api/obligations`, pay, skip** → typed obligation listing/status, allocation suggestions, atomic component-based payment/resolution writes, idempotent skip/unskip, and payment-reversal resolution cleanup
- **FW-026 — Schedule → instances + monthly cron + `POST /api/obligations/generate`** → strict schedule/rotation helpers, idempotent instance generation, authenticated endpoint, and monthly Buenos Aires cron with frozen responsibility
- **FW-025 — Migration: property, biller, template, rotation, instance, resolution; private seed** → six obligation tables, relational/check constraints, D1 tests, dedicated Sierra water account, ignored private seed for Cabaña Sierra's two billers/three templates, and idempotent local seed workflow
- **FW-024 — Web: balances and settle-up** → bilingual balance screen with provisional IOU/pool/account totals, integer-safe money display, and retry-safe settlement recording using existing asset accounts
- **FW-023 — Web: quick add with presets** → mobile quick-add form for mine, Daniela, shared, pool-to-Carlos, and pool-to-Daniela presets; integer amount parsing, typed API calls, bilingual UI, and E2E submission coverage
- **FW-018 — Access JWT middleware + `GET /api/me`** → implemented and tested; Carlos's `MEMBERS` mapping configured, sister access still pending
- **FW-019 — Ledger core in `packages/shared`** → ledger validation, IOU deltas, pool rounding, reversals, and all eight presets implemented; §1.2 tables and odd-cent cases covered
- **FW-020 — Migration: ledger tables, finalize/append-only triggers, chart of accounts** → D1 schema, append-only/finalization triggers, and confirmed bank/currency seed; 98 tests green
- **FW-021 — `POST/GET /api/transactions`, reversal, audit log** → account listing, validated/idempotent transaction writes, filtered reads, one-time dated reversals, and immutable audit records
- **FW-022 — `GET /api/balances`** → finalized per-account and pool balances, derived IOU by currency, and provisional status until history reconciliation
- **FW-004 — Spike: ICS calendar feed (Google Calendar → Android)** → verified on Android: token URL served through an Access bypass on `api/calendar/*`, calendar synced; Google ignores the feed's alarm, so a default notification is set on the calendar in the app (findings in `docs/design.md` §8). Apple Calendar on iPhone deferred
- **FW-005 — Spike: Android share target upload (iOS Shortcut deferred until the Android flow works)** → code done: manifest `share_target` + `POST /api/documents/inbox` (PDF magic-byte check, 10 MB cap, R2 `inbox/`), 4 Workers tests + 1 e2e green Verified on Android: shared PDF landed in R2 `inbox/`. iOS Shortcut still open (needs Daniela's iPhone)
- **FW-003 — Spike: pdf.js extraction on real bills** → coopersive, Tornquist sanitario and ABL parsed correctly (parsers + 9 tests in `packages/shared/src/bills`, `npx tsx scripts/parse-bills.ts`); gotchas in `docs/design.md` §8 (owner confirmed; ARBA and Ezeiza municipal moved to FW-017)
- **FW-016 — Nightly encrypted D1 backup to private repo `finance-wolf-backups`** → verified: manual workflow run green, `.age` file pushed. Uses age v1.4.0 release (post-quantum key); setup + restore in `docs/backup.md`
- **FW-002 — Spike: D1 dump + restore drill** → verified against the real D1: `Restore drill OK` (`app_meta` 0 rows, `d1_migrations` 1 row); see `docs/backup.md`. Encryption moved to FW-016
- **FW-015 — GitHub Actions CI** → verified: first run green on GitHub
- **FW-014 — PWA installability** → manifest + generated icons + Workbox service worker (app shell only, `/api/*` never cached); 3 Playwright PWA tests green. Lighthouse check dropped; real install is covered by FW-001
- **FW-013 — Vue shell served by the same Worker, with vue-i18n** → 5 component tests + Playwright smoke test green; Worker serves `apps/web/dist` via static assets
- **FW-012 — Local D1 + Drizzle with first migration** → verified live: `GET /api/health` → `{"status":"ok","db":"ok"}`
- **FW-010 — Scaffold npm-workspaces monorepo** → commit 7cf1522
- **FW-011 — API health endpoint on local Workers runtime** → commit d1587b2; verified live: `GET /api/health` → `{"status":"ok"}`
- **FW-007 — Decide GitHub usage** → option A (CI + nightly encrypted backup to private repo)
- **FW-008 — Decide FX valuation source and UI language** → dólar oficial; Spanish default + English

---

# Delivery plan as of 2026-12-29 (was technical-plan.md section 5)

Each card is one test-first slice and one commit. Go-live (stop adding new rows to the Excel) is
after M2; the history import (M3) follows.

### M1 — Ledger

- **FW-018** Access JWT middleware + `GET /api/me` (secret `MEMBERS`, deploy doc update)
- **FW-019** Ledger core in `packages/shared`: validate transaction (Σ = 0 per currency, shares add up),
  IOU delta, pool split, reversal, presets. Tests = both tables in §1.2 + odd-cent cases
- **FW-020** Migration: ledger tables, finalize and append-only triggers, chart-of-accounts seed
- **FW-021** `POST/GET /api/transactions`, reversal, audit log
- **FW-022** `GET /api/balances`
- **FW-023** Web: quick add with presets
- **FW-024** Web: balances and settle-up
- **FW-049** `POST /api/transactions/:id/replace`: correct an entry (reversal + new entry, one batch)
- **FW-050A** History screen, opened from Saldos: entries by month, void (reversal dated as the original);
  `GET /api/transactions` adds `reversedById`
- **FW-050B** History: edit quick-add entries through `/replace` (Mío, De Daniela, Compartido and pool
  transfers; obligation payments, settlements and FX stay void-only)

### Cuentas (current focus)

Order of the next work: FW-062, FW-063, FW-064, FW-065. Parked: FW-031C, FW-032, FW-033 to FW-035,
FW-037 and Daniela's opening dollars.

- **FW-055** Mockups for two areas, Cuentas and Facturas
- **FW-056** Web: two areas and navigation from the mockups; code names (obligations) unchanged
- **FW-059A** Opening balances (ledger, migration, API): one dated entry with account balances and
  IOU. The Excel import reverses it and loads history only up to that date, so nothing is counted twice
- **FW-059B** Web: opening balances screen, mockup first
- **FW-060A** Shared income (rent, pension), ledger and API: preset `shared-income`, 50/50, into any
  asset account
- **FW-060B** Web: record shared income in Quick Add and show it in History, mockup first
- **FW-058A** USD purchases, ledger and API: preset `usd-daniela`, account `D:BancoNacion:USD:Daniela`
  (migration 0006), rate derived by `deriveFxRate`
- **FW-058B** Web: record a USD purchase (Gasto | Ingreso | Dólares) and show it in History, mockup first
- **FW-057** "Por qué este saldo" on Saldos
- **FW-061** Plan balance per person, split by account and categories: docs and mockups only
- **FW-062** Balance per person, mockups `balances.html` and `pulse.html`. AC: shared function with
  table tests (odd centavo, both IOU signs); `people` in `/api/balances`; "Tu saldo" then Daniela's in
  ARS and USD on Saldos and Pulso; the two add up to the common money; Daniela's card says her opening
  dollars are not loaded; "Provisorio" disappears once an opening is live
- **FW-063** Suggested split, mockups `mark-paid.html` and `quick-add.html`. AC: shared function for
  the three cases in §1.3; recomputed when the account changes, until the user edits it; turn can be
  changed or not used; Quick Add can read the month's turn for Sierra categories; no new suggestion
  outside Sierra; saved entries unchanged
- **FW-064** Categories, mockup `categories.html`. AC: migration 0007 with the initial list and
  triggers preserved; create, rename, delete, archive; used ones cannot be deleted; Quick Add offers
  them in ARS and USD; e2e seed stays valid
- **FW-065** Hide EUR, mockups `opening.html` and `quick-add.html`. AC: no EUR in forms or balances
  unless a balance or debt in EUR is not 0; ledger, database and API unchanged

### M2 — Facturas (parked; using Cuentas does not wait for it)

Balances stay provisional until the opening balances are entered (FW-062).

- **FW-025** Migration: property, biller, template, rotation, instance, resolution; private seed
- **FW-026** Schedule → instances (pure function) + monthly cron + `POST /api/obligations/generate`
- **FW-027** `GET /api/obligations`, pay, skip
- **FW-028** Web: obligations month view + mark paid (portal link, copy partida)
- **FW-029** `GET /api/pulse` + Pulse screen
- **FW-045** Logout link on Más (`/cdn-cgi/access/logout`, excluded from the service worker fallback) and
  `GET /api/login` to sign back in
- **FW-048** Login screen when signed out: `GET /api/me` on start, no screens or navigation without a
  session, also when it expires mid-use
- **FW-046** Spanish only: remove English and the language switcher; keep vue-i18n
- **FW-030** ICS feed from open instances (replaces the spike's fake event; postponed)

### M3 — Excel history

- **FW-031A** Import stage: Sierra tab into events, manifest and report
- **FW-031A1** Import stage: the concept and name spellings of the real Sierra tab
- **FW-031B1** Import stage: current and old IOU tabs
- **FW-031B2** Import stage: settlement worksheets and arrears tabs
- **FW-031B3** Import stage: Carlos and USD tabs
- **FW-031C** Import stage: Sierra/IOU matching, IOU totals, owner decisions file (owner reviews)
- **FW-032** Import apply from the approved manifest; set "balances reconciled" flag

### M4 — Documents

- **FW-033** Inbox writes a `document` row (sha256 dedup) + inbox list + `?shared=` banner
- **FW-034** File a document (link + R2 key convention)
- **FW-035** In-browser bill parsing prefills "mark paid"

### M5 — Vault, invoice, export

- **FW-036** Property vault screen
- **FW-037** Rent invoice checklist + income booking
- **FW-038** CSV + Beancount export
- **FW-039** Restore drill checks Σ postings = 0 per currency
- **FW-040** R2 documents backup


## Phase 1: Cuentas (checked by the owner on 2026-12-29)

- **FW-090** Dollars always belong to someone; only pesos are 50/50
- **FW-091** "Resumen" and coloured debt sentences
- **FW-073A** Thousands dots while typing an amount
- **FW-092** Pick the icon of a category
- **FW-070A** Earlier entries: rules and API
- **FW-070B** Earlier entries: enter them
- **FW-070C** Earlier entries: edit the date
- **FW-093** Sign, colour and icon in Movimientos
- **FW-094** Turns only where the category says so
- **FW-070D** Earlier entries: settle a debt
- **FW-087** Command sheet in `README.md`
- **FW-096** Go to the movements after saving and ask before discarding
- **FW-069** Correct the opening balances
- **FW-101** The server refuses impossible entries
- **FW-106** Deploy from GitHub Actions, only when chosen
- **FW-107** No CI run for docs-only pushes
- **FW-105** Dollar purchase form wording and suggested description
- **FW-074** Say Facturas is not available yet; no PDF share target; empty calendar feed
- **FW-039** The restore drill checks that every transaction adds up to 0 per currency
- **FW-108** `./backup` asks GitHub Actions for a production backup now
- **FW-097** Editable income concepts, in ARS and USD (migration 0010)
- **FW-109** Each one's pesos and dollars side by side on Resumen and Saldos
- **FW-110** Movimientos rows show an effect only when the debt changes
- **FW-111** "Total en común" on Resumen and Saldos; the notices about missing opening dollars are gone
- **FW-083** Check pesos, each one's dollars and Carlos's accounts against the bank, and record the difference (migration 0011)
- **FW-102** Web security layer: writes from another site are refused, protective headers, errors logged without private data
- **FW-112** Own dollars are named "USD de Carlos" and "USD de Daniela"; Saldos iniciales says where they are
- **FW-113** Saldos calls the common money "Dinero mezclado", names BNA on its pesos and lists where it is
- **FW-084** UI/UX audit of Cuentas: 41 findings, 5 serious, in `docs/ui-audit.md`; they became FW-114, FW-115 and lines in part B
- **FW-114** An entry whose answer is lost is looked for by its ID, so a payment, a new entry or a bank difference is never saved twice; "Pago registrado" at the top
- **FW-082** Simpler Movimientos and entry form: rows by day with a detail sheet, form in order with no preset category, "Transferencia", a message per missing field (the opening question included, with "Guardar" no longer disabled by it), "Guardar" fixed above the navigation; also closed audit A04, A05, A20-A24, A41 (2026-12-30)
- **FW-100** All movements with filters, search and "Ver más" (checked by the owner, 2026-12-30)
- **FW-117** Find, compare and switch viewer in the mockup gallery (checked by the owner, 2026-12-30)
- **FW-116** Bottom bar with Movimientos; Ajustes behind the avatar (checked by the owner, 2026-12-30)
- **FW-115** Audit fixes: back closes sheets and screens, a changed correction asks before closing, loading and retry, figures read again on return (checked on Android, 2026-12-30)
- **FW-118** Faster CI: checks and each e2e project run side by side, about 2 minutes instead of 3–4 (CI run on `9ae680c`, 2026-12-30)
- **FW-119** "¿Para quién es?" answers with names (checked by the owner, 2026-12-30)
- **FW-120** Create a category or concept from the entry (checked by the owner, 2026-12-30)
- **FW-071C** Notices on the balances: failed and old bank checks, a debt larger than the part, and the initial debt in "Por qué esta deuda" (checked by the owner on both phones, 2026-12-30)
- **FW-071A** Resumen and Saldos redesigned with Daniela's feedback: common pesos with "Tu parte" and its sum, each one's dollars in their colour, the other one's part folded; also voseo in every text (checked by the owner on both phones, 2026-12-30)
- **FW-122** The days until a bank check is old are chosen in Ajustes (checked by the owner on both phones, 2026-12-30)
- **FW-071B** A debt card per currency says who owes, how much and since when, with "Saldar", also from the common account for whoever is owed (checked by the owner on both phones, 2026-12-31)
- **FW-095** A new expense or income suggests its description from the category or concept (checked by the owner, 2026-12-31)
- **No card** Eye on the money cards and settings per person; editable category groups and who uses each category (migration `0012`); the add button closes a new movement (checked by the owner on the phones, 2026-12-31)
- **FW-123** Official logos (ARBA, ARCA, Ezeiza, Monotributo) as category icons, in an "Organismos" theme (checked by the owner on the phone, 2026-12-31)
- **FW-124** Opening animation and a new app icon (wolf and rising chart), also in Resumen's header, headed by the full day (checked by the owner on both phones, 2026-12-31)
- **FW-125** Design system: one file with colours, letters, corners and spaces, a page in the mockups and `docs/design-system.md` (checked by the owner, 2026-12-31)
- **FW-129** `npm run mockups` boxes what differs between "Actual" and "Nuevo", with a switch to hide it (checked by the owner, 2026-12-31)
- **FW-128** A gear and a filled avatar open Ajustes, in the header and in Ajustes (closed by the owner, 2026-12-31)
- **FW-127** Every colour, letter size and corner comes from the tokens, one avatar component, and a test refuses hand-written values (checked by the owner on both phones, 2026-12-31)
- **FW-130** Movimientos filters by person (C, D, CD), and every filter button is removed with a second tap (checked by the owner, 2026-12-31)
- **FW-133** A dollar purchase shows its pesos under the dollars in Movimientos (checked by the owner, 2026-12-31)
- **FW-132** A tap on a month title folds it in Movimientos (checked by the owner, 2026-12-31)
- **FW-134** A dollar purchase shows our own drawing of the flying bills (checked by the owner, 2026-12-31)
- **FW-135** The amount of an income is on a green pill in Movimientos (checked by the owner, 2026-12-31)
- **FW-136** Each month of Movimientos shows its counts of expenses, income, dollar purchases and the rest (checked by the owner, 2026-12-31)
- **FW-137** A withdrawal from the common account buys Carlos's dollars with part of it and leaves the rest in pesos to Daniela (checked by the owner on both phones, 2027-01-01)
- **FW-138** The tabs of a new movement have the icon and colour of their kind (checked by the owner on both phones, 2027-01-01)
- **FW-139** The amount of a movement looks like a field (checked by the owner on both phones, 2027-01-01)
- **FW-140** `npm run mockups` shows a progress bar, colours and a summary (checked by the owner, 2027-01-01)
- **FW-141** The other scripts the owner runs look like `npm run mockups` (checked by the owner, 2027-01-01)
- **FW-142** `npm run board`: a dashboard read from the .md files that refreshes by itself (checked by the owner, 2027-01-01)
- **FW-144** The runs on `npm run board` (checked by the owner, 2027-01-01)
  - Acceptance: a CI section with jobs, steps, progress, a local countdown and a link to the run. GitHub is asked only
    while a run is in progress, when the page opens, when local Git refs or tags change, and with "Actualizar".
  - Acceptance: the page's one-second question stays on the local server; the FW-143 cache and budget are reused.
- **FW-152** Edit a dollar purchase from Movimientos (checked by the owner on the phone, 2027-01-01)
  - Type: App.
  - Summary: A wrong dollar purchase is corrected in its own form instead of being voided and typed again.
  - Acceptance: every purchase the form can show has "Editar" and opens filled, including one from part of a
    withdrawal (FW-137); saving writes a reversal and a new entry in one batch; balances, debt and "my part" in ARS
    and USD are as if entered right the first time; both can edit; voided ones cannot; one marked as before the
    opening needs a live opening; one with common dollars is only voided.
  - Out of scope: settlements stay void and enter again.
- **FW-154** "Actualizar" really asks GitHub (checked by the owner, 2027-01-01)
  - Type: Tools.
  - Summary: The button on the board brings new data, or says why it cannot.
  - Acceptance: tapping it asks GitHub even if the kept answer is recent or few requests are left, keeping the last
    5 in reserve; with only those left it says when they come back; the automatic refresh stays as it was.
- **FW-155 (M) Warn about a possible duplicate** (mockup first; does not block closing the phase)
  - Type: App
  - Summary: Ask before saving something that looks already entered.
  - Why: both siblings may enter the same movement.
  - Acceptance: saving a new expense, income, transfer or dollar purchase with the same kind, amount, currency and
    account as another one dated up to 3 days before or after asks first, showing that one. A different category still asks.
  - Acceptance: "Cancelar, ya estaba cargado" stores nothing and keeps the form; "Es otro, guardar igual" saves it once.
  - Acceptance: voided entries do not count, nor does a retry of the same save. If the check fails, it saves as usual.
  - Acceptance: nothing private to the other person is shown or hinted at.
  - Out of scope: corrections of a movement, bill payments, and reading a pasted or dictated message.
  - Plan: a pure rule in `packages/shared`, over the list of `GET /api/transactions` (already filtered by
    `privacy.ts`); a sheet in `features/quick-add`, called before `saver.save`. No migration, API change or dependency.
  - Plan: mockup `quick-add.html#duplicate`. Full e2e, because a new save step touches every form.

- **FW-157 (M) Add a movement by pasting, typing or dictating it** (mockup first, after FW-156; does not block closing the phase)
  - Type: App
  - Summary: Say it in one sentence and only check the form.
  - Acceptance: in a new movement, a button with two little stars opens a sheet to paste, type or dictate with the
    microphone of the phone keyboard. "+" still opens the usual form, with no extra step.
  - Acceptance: it fills the current forms, marks what came from the message and what is missing, and saves nothing by
    itself. A text it does not understand is kept, and the form can be filled by hand.
  - Acceptance: a "Pegar" button reads the clipboard only when tapped; if the phone refuses, pasting in the field still works.
  - Acceptance: the sheet has typical examples to copy and send by WhatsApp. The message is neither stored nor sent.
  - Acceptance: dictating works on Android (Carlos) and on the iPhone (Daniela); the button carries a "BETA" tag, says "Autocompletado" under it and
    alternates stars and pencil, the stars longest; only still stars with "reduce motion".
  - Out of scope: an own microphone button (needs AI), sharing straight from WhatsApp, photos and PDFs.
  - Built (2027-01-01): full e2e green. Phone checks OK (owner, 2027-01-01).

- **FW-156 (M) Understand a movement written in plain words** (after FW-155; does not block closing the phase)
  - Type: App
  - Summary: Turn a sentence like "compré 100 dólares a 1500 ayer" into the data of a movement.
  - Acceptance: reads the kind, amounts, currency, rate, date, person, account and category of an expense, income, transfer or
    dollar purchase, in any order, with or without accents, also as dictated ("cien dólares a mil quinientos", "500 mil").
  - Acceptance: what is missing or doubtful (two possible amounts, "para mí", which is whoever wrote it) is reported as
    such, never guessed: above all, who it is for and who paid.
  - Acceptance: a text it does not understand gives no movement. One movement per message.
  - Plan: a pure function in `packages/shared` with fixed rules: no AI, dependency or network. Test it with many ways of
    saying the same, all with invented amounts.
  - Plan (approved 2027-01-01): `packages/shared/src/parse-movement.ts`, given the text, today, who writes, the accounts
    and the categories; it returns what it understood, what is missing and what is doubtful. No screen, API, migration
    or local e2e.

- **FW-158 (S) Category said by its first word**
  - Type: App
  - Summary: "Cobramos el alquiler" picks Alquiler Ezeiza without naming the place.
  - Acceptance: a name said in full still wins; otherwise its first word is enough. Two that fit leave it to be asked.

- **FW-159 (S) Tap an example to fill the message** (does not block closing the phase)
  - Type: App
  - Summary: Common cases behind "Ver ejemplos"; a tap writes one in the field.
  - Acceptance: as `quick-add.html#paste-examples`; each keeps "Copiar", and the parser reads all six whole.

- **FW-160 (M) Turn a recording into text** (does not block closing the phase)
  - Type: App
  - Summary: A signed-in route sends the audio to Whisper on Workers AI and returns the words.
  - Acceptance: the phone sends base64; the audio is not stored or logged; no quota or a failure gives a clear error.
  - Acceptance: the route only returns text and knows nothing of movements, so other screens can use it.

- **FW-162 (S) Microphone in the stars button and a clearer example row** (does not block closing the phase)
  - Type: App
  - Summary: Stars, pencil and microphone take equal turns; an example shows it fills the field, with no "Copiar".
  - Acceptance: as `quick-add.html#paste` and `#paste-examples`; 2 s each; only the stars with reduced motion.

- **FW-161 (M) Record a movement with an own microphone** (after FW-160; does not block closing the phase)
  - Type: App
  - Summary: Voice first in the message sheet, up to one minute.
  - Acceptance: as `quick-add.html#paste`, `#paste-recording` and `#paste-ending`; stops by itself at 1:00; checked on both phones.
  - Acceptance: the microphone is a piece of `components/` that takes the voice and gives back text; it does no action.

- **FW-163 (S) Default split for a dictated dollar purchase**
  - Type: App.
  - Summary: a message that names no owner for the dollars chooses "Carlos USD, Daniela ARS".
  - Acceptance: that option is chosen, without the "from the message" mark; the pesos said are the ones used and twice them are the withdrawal; "saqué X para comprar dólares" gives the withdrawal, with half of it used; a named owner still wins, except in "me compró".

- **FW-164 (S) Autocomplete beside Guardar and a "more below" arrow** (owner, 2027-01-02)
  - The violet button moved from the app bar to the save bar, with "Auto"; fields left under the bar fade and an arrow scrolls to them. New movement only.

- **FW-167 (S) Transfer out of the tabs** (owner, 2027-01-02)
  - Type: App.
  - Summary: a new movement has three tabs, and a transfer opens from a link under them in Gasto.
  - Acceptance: the link says "¿Transferiste ARS sin comprar USD?" and opens the same form, with its title; under
    it, for both, "Solo si no se compraron USD. Si se compraron, usá Compra USD" leads to that tab and replaces the
    hint shown only for Daniela; a message still opens it; history and corrections stay the same.
  - Also: "Todo a dólares" (FW-166) is now "Compra directa de USD, sin transferir ARS".

- **FW-168 (S) Autocomplete understands the usual dollar purchase** (owner, 2027-01-02)
  - Type: App.
  - Summary: saying that Daniela took the pesos out and bought the dollars with half of them fills the usual option.
  - Acceptance: "Daniela sacó 500000 pesos de la cuenta común para comprar 200 dólares" and "Daniela transfirió 500000
    pesos a su Galicia y me pasó 200 dólares" both give 500.000 withdrawn and 250.000 used; "Daniela compró" are
    still hers.

- **FW-169 (S) Transfer link in the dollar purchase too** (owner, 2027-01-02)
  - Type: App.
  - Summary: "¿Transferiste ARS sin comprar USD?" also shows in Compra USD, in the same place as in Gasto.
  - Acceptance: it opens the transfer from both tabs; Ingreso does not have it.

- **FW-171 (M) Search and create while choosing a category** (owner, 2027-01-02)
  - Type: App.
  - Summary: Categoría and Concepto open a sheet with icons and a search box that can create what was typed.
  - Acceptance:
    - The search ignores case and accents and also finds by group.
    - Without an exact match, "Crear «texto»" opens the new category (or concept) with that name.
    - Saving or closing it comes back to the same movement with what was typed; saving leaves it chosen.
    - Euros offer no creation. Filters and the other lists stay as they are.

- **FW-173 (S) Accounts are chosen by logo and owner** (owner, 2027-01-02)
  - Type: App.
  - Summary: each account button shows its bank's logo, a short name and the owner's initials, common account first.
  - Acceptance:
    - "Común" (C and D overlapped), "Galicia" and "Mercado Pago" carry the official logo; dollars with no bank, text
      and initial. Screen readers still hear the full name.
    - The common account is first in every account choice, whoever it is for.
    - The chosen one looks like any other chosen option.

- **FW-174 (S) For whom is chosen by initials** (owner, 2027-01-02)
  - Type: App.
  - Summary: the "for whom" buttons of a new movement show the initials and the share instead of the names.
  - Acceptance:
    - Gasto and Compra USD: C, D or both, with "100%" or "50 / 50" on the same line; screen readers hear the name.
    - A name in an option's title is its initials ("Transferencia ARS a D + compra USD para C"); explanatory lines keep names.
    - Each one's dollars, once typed, go under the initials. "Para mí / Para …" of money taken keep words.
