# Finance Wolf Kanban

Local-first workflow:

`Backlog → Ready → In Progress → Review → Done`

## Rules

- Keep at most one card in **In Progress**.
- Keep each card small, testable, and suitable for one local commit.
- Move a card to **Review** only when its acceptance criteria are satisfied.
- No GitHub, CI, or remote-push work until FW-007 is decided.
- Link details to `docs/design.md`; keep this board focused on delivery status.

## Backlog

### Handoff gate: decisions

- **FW-007 — Decide GitHub usage (backup option A vs B, CI)**
- **FW-008 — Decide FX valuation source and UI language**

### Handoff gate: technical planning

- **FW-009 — Technical plan: ERD, API contract, TDD slice backlog** (after FW-001..FW-008)

## Ready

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

## Review

## Done
