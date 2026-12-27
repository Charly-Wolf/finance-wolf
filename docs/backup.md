# Backup and restore drill

A backup only counts if you have seen it restore. This is the manual drill (FW-002).

## Run it (from the repo root)

```
npm run backup:export   # dumps the cloud D1 to backups/finance-wolf.sql
npm run backup:drill    # loads the dump into a throwaway SQLite and prints rows per table
```

Good: `Restore drill OK` and a row count for every table (`app_meta` has rows).
Bad: `Restore failed: ...` or "no tables". Do not trust that backup.

`backups/` is git-ignored: dumps are plaintext, never commit them.

## Not done yet

- Nightly encrypted backup to the private `finance-wolf-backups` repo (GitHub Actions, `age`).
- Ledger check (Σ postings = 0) in the drill, once the ledger tables exist.
