---
name: finance-wolf-ledger
description: Protect Finance Wolf money, ledger, IOU, FX, allocation and reversal rules. Use for any change to transactions, balances, payments, imports or their migrations.
---

# Change ledger behavior safely

1. Read `docs/technical-plan.md` section 1, `packages/shared/src/ledger.ts` and its tests.
2. Write the case first: postings, C/D shares, currency, expected IOU delta and pool change.
3. If the economic rule is not documented, ask before coding.
4. Add table-driven tests, including odd minor units and the reversal.
5. Check each currency: postings sum to 0; shares equal the non-asset postings.
6. Check IOU: `delta = -delta_a_C - share_C`. Positive means Daniela owes Carlos.
7. For writes, test same-ID replay, changed-payload 409 and rollback of the whole batch.
8. For migrations, test triggers in SQL and confirm existing triggers survive table rebuilds.

## Never

- Use floats for money or JS `Date` for date-only values.
- Update or delete finalized rows; corrections are reversals.
- Store IOU, infer it from `responsible`, or net different currencies.
- Edit a migration that may already be deployed.
