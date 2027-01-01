---
name: finance-wolf-slice
description: Plan and deliver one Finance Wolf KANBAN card with TDD, validation and handoff. Use when starting, continuing or closing an FW-xxx card.
---

# Deliver one slice

1. Check Git status, `CLAUDE_HANDOFF.md` and the card in `KANBAN.md`. The card must belong to the current
   phase of `docs/ROADMAP.md`; if it does not, stop and ask.
2. If another card is in progress or the tree has unrelated changes, stop and ask.
3. Propose scope, acceptance criteria, files, tests and the diff, including the mockups in `docs/mockups/`
   that change. Wait for approval.
4. Move the card to In Progress. Write a failing test and show that it fails for the right reason.
5. Implement the minimum, then refactor with tests green.
6. Run lint, typecheck and tests; for web changes, also e2e with the scope in "Local e2e" in `CLAUDE.md`.
   Use the `checks` subagent and tell it the scope.
7. Run `code-review` and fix what it confirms; run the checks again if code changed.
   Update KANBAN and the handoff. Report failures and skipped checks plainly, and any difference between
   the screen and its mockup.
8. Propose one conventional commit with the card ID, as in "Proposing a commit" in `CLAUDE.md`, plus deploy,
   migration, seed and manual steps.
   CI and deploy: see "Commits, CI and deploy" in `CLAUDE.md`.
9. If the user reports a deploy and asks for a check, follow the production check in `CLAUDE.md`
   at phone and desktop widths, and report differences from local.

## Checkpoints

Follow "Session and model" in `CLAUDE.md`, including the `Next:` line at each checkpoint.

## Last card of a phase

Check the exit criteria in `docs/ROADMAP.md` with the owner, update `docs/SPEC_TRACEABILITY.md`, and
review the next phase's cards with them. Do not start the next phase before they confirm.

## Never

- Build something outside the roadmap; write it in `docs/ideas.md` with `/atajo`.
- Commit, push, deploy or run remote migrations.
- Mix cards, weaken tests to pass, or invent tax or accounting rules.
- Read private data or use OTTO/Sparks tooling.
