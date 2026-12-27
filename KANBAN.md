# Finance Wolf Kanban

Local-first workflow:

`Backlog → Ready → In Progress → Review → Done`

## Rules

- Keep at most one card in **In Progress**.
- Keep each card small, testable, and suitable for one local commit.
- Move a card to **Review** only when its acceptance criteria are satisfied.
- Agents never push; the user pushes with their own scripts.
- Link details to `docs/design.md`; keep this board focused on delivery status.

## Backlog

### Handoff gate: technical planning

- **FW-009 — Technical plan: ERD, API contract, TDD slice backlog** (after FW-001..FW-008)

## Ready

### Handoff gate: spikes

- **FW-017 — Spike: pdf.js templates for ARBA and Ezeiza municipal bills**
  - AC: amount, due date, partida extracted correctly from one real bill of each (owner has no copies yet).

## In Progress

## Review

- **FW-004 — Spike: ICS calendar feed (Google Calendar → Android)** → code done: `GET /api/calendar/<token>.ics` (secret Worker token, fake test event for tomorrow with a 09:00-the-day-before alarm), `buildIcs` in `packages/shared` (4 tests) + 3 API tests green. Remaining AC: set `CALENDAR_TOKEN`, add the Access bypass, deploy, subscribe in Google Calendar, see the event on the phone and whether the reminder fires (steps in `docs/deploy.md`). iPhone/Apple Calendar deferred
- **FW-006 — Spike: Excel history mapping** → all 8 tabs and the Sierra columns mapped, decisions recorded (row-by-row import, opening balance 0, rotation as data); see `docs/excel-mapping.md`. Remaining AC: owner reads the doc and confirms
- **FW-001 — Spike: Cloudflare Access + PWA install on iPhone and Android** → Android ✅ (emailed code, install, no re-login); session set to 30 days; results in `docs/design.md` §8. Remaining AC: sister's iPhone + her email in the Access policy (no device yet)

## Done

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
