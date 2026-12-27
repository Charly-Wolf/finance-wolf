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

### Walking skeleton (local, no Cloudflare account needed)

- **FW-012 — Local D1 + Drizzle with first migration**
  - AC: migration applies to local D1; `/api/health` reports `db: "ok"` via a real query; test covers it.
- **FW-013 — Vue shell served by the same Worker, with vue-i18n**
  - AC: the Worker serves the built web app; the page shows API health in Spanish (English toggle);
    component test + Playwright smoke test pass.
- **FW-014 — PWA installability**
  - AC: manifest + icons + service worker via vite-plugin-pwa; Playwright verifies the manifest
    and service worker registration; Lighthouse installable check passes locally.
- **FW-015 — GitHub Actions CI**
  - AC: on push, CI runs install, lint, test and build on the personal repo and passes.

### Handoff gate: spikes

- **FW-001 — Spike: Cloudflare Access + PWA install on iPhone and Android**
  - AC: both users log in; app installs; session length and re-login behavior documented.
- **FW-002 — Spike: D1 dump + restore drill**
  - AC: dump encrypted, restored into SQLite locally, row counts verified.
- **FW-003 — Spike: pdf.js extraction on 3 real bills (ARBA, Ezeiza municipal, cooperative)**
  - AC: amount, due date, partida extracted correctly by templates.
- **FW-004 — Spike: ICS calendar feed in Google + Apple Calendar**
  - AC: token URL subscribed on both phones; event alert fires.
- **FW-005 — Spike: iOS Shortcut + Android share target upload**
  - AC: a PDF shared from each phone lands in a test Worker/R2.
- **FW-006 — Spike: Excel history mapping**
  - AC: every tab/column mapped to the ledger model; ambiguous rows listed for review.

## In Progress

- **FW-011 — API health endpoint on local Workers runtime**
  - AC: Hono `GET /api/health` returns `{ status: "ok" }`; tested with
    `@cloudflare/vitest-plugin` (replaces the deprecated pool-workers); `npm run dev` serves it via Wrangler.
  - Status: tests/lint/typecheck pass. Waiting for the user to confirm `npm run dev -w @finance-wolf/api`
    + `curl http://localhost:8787/api/health` (agent sandbox cannot write Wrangler's config dir).

## Review

- **FW-010 — Scaffold npm-workspaces monorepo**
  - AC: `apps/web`, `apps/api`, `packages/shared` exist; TS strict; ESLint + Prettier;
    `npm test` and `npm run lint` pass with one shared-package test; AGENTS.md commands filled in.

## Done

- **FW-007 — Decide GitHub usage** → option A (CI + nightly encrypted backup to private repo)
- **FW-008 — Decide FX valuation source and UI language** → dólar oficial; Spanish default + English
