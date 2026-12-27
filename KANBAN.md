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

- **FW-016 — Nightly encrypted D1 backup to private repo `finance-wolf-backups`**
  - AC: GitHub Actions cron dumps D1, encrypts with `age`, pushes; needs Cloudflare API token + `age` key as secrets (user steps).
- **FW-003 — Spike: pdf.js extraction on 3 real bills (ARBA, Ezeiza municipal, cooperative)**
  - AC: amount, due date, partida extracted correctly by templates.
- **FW-004 — Spike: ICS calendar feed in Google + Apple Calendar**
  - AC: token URL subscribed on both phones; event alert fires.
- **FW-005 — Spike: iOS Shortcut + Android share target upload**
  - AC: a PDF shared from each phone lands in a test Worker/R2.
- **FW-006 — Spike: Excel history mapping**
  - AC: every tab/column mapped to the ledger model; ambiguous rows listed for review.

## In Progress

## Review

- **FW-002 — Spike: D1 dump + restore drill** → `npm run backup:export` + `npm run backup:drill`, see `docs/backup.md`. Remaining AC: user runs it once against the real D1 and confirms; encryption moves to FW-016
- **FW-001 — Spike: Cloudflare Access + PWA install on iPhone and Android** → Android ✅ (emailed code, install, no re-login); session set to 30 days; results in `docs/design.md` §8. Remaining AC: sister's iPhone + her email in the Access policy (no device yet)

## Done

- **FW-015 — GitHub Actions CI** → verified: first run green on GitHub
- **FW-014 — PWA installability** → manifest + generated icons + Workbox service worker (app shell only, `/api/*` never cached); 3 Playwright PWA tests green. Lighthouse check dropped; real install is covered by FW-001
- **FW-013 — Vue shell served by the same Worker, with vue-i18n** → 5 component tests + Playwright smoke test green; Worker serves `apps/web/dist` via static assets
- **FW-012 — Local D1 + Drizzle with first migration** → verified live: `GET /api/health` → `{"status":"ok","db":"ok"}`
- **FW-010 — Scaffold npm-workspaces monorepo** → commit 7cf1522
- **FW-011 — API health endpoint on local Workers runtime** → commit d1587b2; verified live: `GET /api/health` → `{"status":"ok"}`
- **FW-007 — Decide GitHub usage** → option A (CI + nightly encrypted backup to private repo)
- **FW-008 — Decide FX valuation source and UI language** → dólar oficial; Spanish default + English
