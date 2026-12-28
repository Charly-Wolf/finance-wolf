@AGENTS.md

# Claude Code: Finance Wolf

## Start of every session
1. Run `git status --short` and `git log -n 5 --oneline`.
2. Read `KANBAN.md` and `CLAUDE_HANDOFF.md`. If they disagree with Git, trust Git and report it.
3. Read the relevant card in `docs/technical-plan.md`; for UI, also its mockup.
4. State the next card and propose a plan. Do not edit before explicit approval.

## Replies
- Be brief: result first, no restating the request, no repeated summaries.
- Never cut what the user needs to decide or act: proposed changes, failures, manual steps,
  the commit message.

## Architecture
- `packages/shared`: pure domain logic and Zod schemas. No I/O.
- `apps/api`: auth, routes, D1 writes. Multi-step writes use one `db.batch()`.
- `apps/web`: Vue UI. Reuse shared logic; never reimplement ledger rules.
- Pinia, TanStack Query, Tailwind and `hono/client` are documented but not installed.
  Do not add them without approval.

## Web layout (`apps/web/src`)
- `features/<screen>/`: a screen, its own components, logic and tests.
- `components/`: UI used by the shell or by more than one feature.
- `composables/`: shared stateful Vue logic (`useX.ts`).
- `lib/`: framework-free helpers and the API client.
- Features do not import from each other; move shared code up first.
- Tests sit next to the file they cover.

## Slice workflow
- One card in progress. Failing test first, then implementation.
- Finish with lint, typecheck and tests; for web changes also build and e2e.
- E2E starts its own Worker on :8788; stop a stale one that you started there.
- Update `KANBAN.md` and `CLAUDE_HANDOFF.md`, then propose a conventional commit with the card ID.
  Never commit or push: the user does.
- List deploy, migration, seed and manual steps. The user commits, pushes and deploys.

## Session and model
- Tell the user, without being asked, whenever a new session would save tokens:
  - a card is finished and committed;
  - the next request is unrelated to the current card;
  - the session is resumed after more than an hour;
  - the context is long and mostly about finished work.
  Each time, write in the reply itself: why, a copy-paste block with the prompt for the next
  session, the recommended model and the mode (plan or implementation). Do not just point to a file.
- Mid-card, prefer `/compact` over a new session.
- At each checkpoint, end with one line: `Next: <model> · <plan mode or implementation> · <same or new session>`.
- Opus: planning, and all work on ledger, migrations, auth or import. Sonnet: approved UI, tests and docs.
- Change model at the start of a session when possible: the prompt cache is per model.
- If the current model or mode does not fit the next step, say so and stop before starting it.

## Domain guardrails
- Accounts: the pool is at Banco Nación (Daniela's name). Galicia and Mercado Pago are Carlos's own.
- `responsible` says who should attend to a bill; the funding account decides the IOU effect
  together with the frozen allocation. Positive IOU means Daniela owes Carlos.
- Paying from the pool is IOU-neutral only when the allocation is 50/50.
- Ask when a tax, accounting or allocation rule is missing.

## Isolation and privacy
- Never read `~/.copilot`, `sparks_copilot-configs`, or any OTTO/Sparks configuration or skill.
- Never read or print `docs/private/`, `backups/`, `.dev.vars*`, `.env*`, SSH keys or Keychain.
- Report secret names and presence only. Do not assume private data; ask.
- Do not use `gh` with an inherited token. Do not add MCP servers without approval.
- Remote migrations, secrets and deploys are manual and user-run.

## Connectors and skills
- Cloudflare connector: use `docs` freely. Use `execute` for GET requests only, and `d1_studio`
  only when the user asks; it returns real financial data. Never write to production with them.
- Prefer local D1 through Wrangler for development and debugging.
- Playwright (repo dependency or connector): local app and mockups only.
- Production check: only after the user says a deploy is done and asks for it. The user signs in;
  never handle the login code. Look only: no form submit, pay, skip or settle. Do not save screenshots
  in the repo, because production shows real data.
- Useful skills: Cloudflare `wrangler` and `workers-best-practices` for API work; `code-review`
  before proposing a commit. Project rules win over any skill, including suggestions to migrate tools.
- Do not use Supabase, AWS or Jira tooling here.
