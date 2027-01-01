@AGENTS.md

# Claude Code: Finance Wolf

## Start of every session
1. Run `git status --short` and `git log -n 5 --oneline`.
2. Read `CLAUDE_HANDOFF.md` and only the next card in `KANBAN.md`: find it with `grep -n`, never print the whole
   file. If they disagree with Git, trust Git and report it.
3. Read only what the card needs: its section of `docs/technical-plan.md`, and its mockup for UI.
   Do not read `docs/archive/` or `docs/ideas.md`.
4. State the card and propose a plan. Do not edit before explicit approval.

## Replies
- Be brief: result first, no restating the request, no repeated summaries.
- The owner is very visual and does not like to read much: prefer a small table, icons (✅ ⚠️ ❌) or a few bullets
  to paragraphs.
- Explaining a concept or code: a diagram or a concrete example first, then as little text as it needs.
- After any visual change, take the pictures with `npm run shot` and open them in Preview with `open`, without being
  asked: the terminal shows no images.
- Never cut what the user needs to decide or act: proposed changes, failures, manual steps,
  the commit message.
- Whenever something has to be checked on a phone, without being asked, give the steps in the chat: compact and
  clear, numbered, one action each with what should happen, naming the phone (Android: Carlos, iPhone: Daniela)
  and whether it needs the deploy first.

## Architecture
- `packages/shared`: pure domain logic and Zod schemas. No I/O.
- `apps/api`: auth, routes, D1 writes. Multi-step writes use one `db.batch()`.
- `apps/web`: Vue UI. Reuse shared logic; never reimplement ledger rules.
- Do not add dependencies without approval.

## Web layout (`apps/web/src`)
- `features/<screen>/`: a screen, its own components, logic and tests.
- `components/`: UI used by the shell or by more than one feature.
- `composables/`: shared stateful Vue logic (`useX.ts`).
- `lib/`: framework-free helpers and the API client.
- Features do not import from each other; move shared code up first.
- Tests sit next to the file they cover.

## Slice workflow
- One card in progress, at most three in Review; with three, ask the owner to check them first.
- Failing test first, then implementation.
- Before planning or changing anything visual, read `docs/design-system.md` and say in the plan which pieces and
  tokens are reused, what has to be added or changed, and what contradicts the current system (or that nothing does).
- `docs/mockups/` is the reference for how the app looks. If a card changes the design, update its mockup
  first and show it to the user for approval before coding. If the design changes during the card, update
  the mockup in the same card and tell the user what changed.
- Any design change (a piece, a token, a name) goes into both `docs/design-system.md` and
  `docs/mockups/design-system.html` in the same card.
- When a card changes a mockup, remind the user, without being asked, to run `npm run mockups` before committing,
  and list what changes on each screen and why.
- Finish with lint, typecheck and tests; for web changes also e2e, with the scope in "Local e2e".
- To look at screens use `npm run shot`, with all of them in one picture. Do not write another screenshot script.
- An idea outside the card goes to `docs/ideas.md` with `/atajo`, and the card goes on.
- E2E starts its own Worker on :8788; stop a stale one that you started there.
- Move a finished card to `docs/archive/kanban-2026.md`: its line and, under it, its sub-bullets.
- Keep `CLAUDE_HANDOFF.md` under 4,000 characters, with "Now" in at most 8 lines: what is pending or decided, never
  finished cards. Replace old text, do not append history.
- Update `KANBAN.md` and `CLAUDE_HANDOFF.md`, run `code-review`, then propose the commit as in "Proposing a commit".
- List deploy, migration, seed, backup ("Backup on demand") and manual steps. The user commits, pushes and deploys (`docs/deploy.md`).
- When a change adds a migration (`apps/api/drizzle`), remind the user in that reply, without being asked,
  to restart `npm run dev` before looking at the app: it applies the pending migrations to the local copy.

## Local e2e
CI always runs the full suite on the three devices, and a deploy needs it green. Locally:
- **Full suite** if the change touches sign-in or session, `apps/api/drizzle`, `e2e/seed.sql`, API routes or Zod
  schemas, `apps/web/src/{components,composables}`, `tokens.css`, `App.vue`, the service worker, `_headers` or
  `playwright.config.ts`. Also when in doubt.
- **Otherwise** only the specs that cover the changed screen, on desktop; add android and iphone when layout,
  scrolling or gestures change: `npm run test:e2e -- e2e/smoke.spec.ts --project=desktop`.
  `smoke`, `pwa`, `session` and `splash` run only on desktop.
- Say in the reply which specs did not run. If CI then fails on one, widen this list.

## Commits, CI and deploy
- The user commits, pushes and deploys, with `./ship` (see "Proposing a commit").
- CI (`.github/workflows/ci.yml`) checks pushes to `main` and pull requests: lint, typecheck, tests, web build,
  e2e. A newer push does not cancel the running one.
- A push to `main` that changes only `KANBAN.md`, `CLAUDE_HANDOFF.md`, `CLAUDE.md`, `AGENTS.md`, `docs/` or
  `.claude/` starts no run: do not wait for one. `README.md` is not in that list, because tests read it.
- A push never deploys. A deploy is `./ship --deploy` (a `deploy-*` tag) or Actions → CI → Run workflow with
  "deploy" ticked. It runs the checks again and then migrates the cloud D1 and publishes the Worker, only for
  the newest code of `main` (later commits with only the files above do not stop it).
- To see a run, use `npm run ci` (anonymous API, cached; not `npm ci`). Setup, secrets and failures: `docs/deploy.md`.

## Proposing a commit
The user commits, pushes and deploys with `./ship`, the script at the repo root. Never run it, and never
commit or push. Do not hand over `git add` or `git commit` commands: say in the chat which `./ship` variant
to run. This applies to every commit, also docs-only ones and ones outside a card.

- `./ship`: asks for the message, commits everything (`git add -A`) and pushes. It does not deploy.
- `./ship --deploy`: also pushes a `deploy-*` tag, so GitHub Actions deploys if the checks pass. Suggest it
  when the change affects the app or the database and nothing has to happen first (a query or check on
  production, a secret). Migrations are applied without asking. Docs, tests and tooling do not need it.
- `./ship --no-push`: only commits. Suggest it only if the user asks for that.
- `./ship --ask`: asks before pushing and before deploying.
- With nothing to commit it goes on to push, so a later `./ship --deploy` deploys what is already there.
- Check `./ship -h` first: the script is the source of truth for its flags.

Each proposal has, in this order:
1. The command in its own copy-paste block.
2. The message to type at the prompt, in its own block: conventional commit with the card ID, without
   `Co-Authored-By`.
3. The manual steps in order, saying which go before the deploy (queries, migration, seed, secrets).
4. A warning if the tree holds changes that do not belong in this commit, because `./ship` takes all of them.

## Backup on demand
- `./backup` (repo root) asks GitHub Actions to back up production now: it pushes a `backup-*` tag, commits
  nothing and does not deploy. The nightly run stays. Details: `docs/backup.md`.
- The board (`npm run board`) has a "Backup ahora" button that runs it: remind the user of that button, not of
  the command. Never press it or call its address.
- The user runs it; never run it yourself. Check `./backup -h` first: the script is the source of truth.
- Tell the user to press it, as a manual step with its place in the order: before a deploy with a migration
  (wait for green, then `./ship --deploy`), before changing production data by hand, after entering figures
  that are hard to type again, and after a change to `backup.yml` or `restore-drill.ts` (once pushed).

## Session and model
- Tell the user, without being asked, whenever a new session would save tokens:
  - a card is finished and committed;
  - the next request is unrelated to the current card;
  - the session is resumed after more than an hour;
  - the context is long and mostly about finished work.
  Each time, write in the reply itself: why, a copy-paste block with the prompt for the next
  session (card ID, key paths, acceptance criteria, warnings; nothing the handoff already says), the recommended
  model and the mode (plan or implementation). Do not just point to a file.
- Mid-card, prefer `/compact` over a new session.
- At each checkpoint, end with one line: `Next: <model> · <plan mode or implementation> · <same or new session>`.
- Sonnet by default: S and M cards of UI, tests and docs, planning included.
- Opus: ledger, migrations, privacy and auth, planning an L card, or the same failure twice on Sonnet.
- A script, not a model, for what is always the same: `checks`, `npm run shot`, `npm run mockups`, `./ship`.
- If Opus planned and Sonnet implements, use a new session: write the approved plan under the card first.
- One card per session.
- Change model at the start of a session when possible: the prompt cache is per model.
- If the current model or mode does not fit the next step, say so and stop before starting it.

## Subagents
The owner approved these two, both on Haiku, to save tokens. Use them without asking:
- `checks`: the full validation at the end of a card. Run a single test file yourself.
- `finder`: a search across many files when only the locations matter.
Each one starts cold, so do small tasks yourself. Never delegate ledger, privacy or domain decisions,
and read the code yourself before changing it. Ask before using any other subagent.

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
- Remote migrations, secrets and deploys are the user's. A deploy runs in GitHub Actions only when the user asks
  for it; never push a tag or run the workflow. Secrets are set by hand.

## Connectors and skills
- Cloudflare connector: use `docs` freely. Use `execute` for GET requests only.
- Reading the D1 databases, local and production, is always allowed (owner, 2026-12-29): use it to check
  balances and entries, and quote the figures in the chat. Production is read with `d1_studio`, `SELECT` only.
  Never write to production. Figures from production never go into the repo (files or commit messages).
  This does not open `backups/` or `apps/api/.wrangler/prod-copy*`.
- The local database is a copy of production (`npm run db:copy-prod`, `npm run dev`; the user runs both).
  Check the app only on the fictional e2e database (:8788), never on `:8787` or `:5173`: they show real data.
- Playwright (repo dependency or connector): the e2e app and mockups only.
- Production check: only after the user says a deploy is done and asks for it. The user signs in;
  never handle the login code. Look only: no form submit, pay, skip or settle. Do not save screenshots
  in the repo, because production shows real data.
- Useful skills: Cloudflare `wrangler` and `workers-best-practices` for API work; `code-review`
  before proposing a commit. Project rules win over any skill, including suggestions to migrate tools.
- Do not use Supabase, AWS or Jira tooling here.
