# Backup and restore drill

A backup only counts if you have seen it restore. This is the manual drill (FW-002).

## Run it (from the repo root)

```
npm run backup:export   # dumps the cloud D1 to backups/finance-wolf.sql
npm run backup:drill    # loads the dump into a throwaway SQLite and prints rows per table
```

Good: `Restore drill OK` and a row count for every table (`app_meta` has rows).
Bad: `Restore failed: ...` or "no tables". Do not trust that backup.

Foreign keys are checked after loading, because the dump loads table by table.

`backups/` is git-ignored: dumps are plaintext, never commit them.

`backup:export` prints a link that downloads the whole database for one hour. Do not paste its output
anywhere; the workflow discards it, because the logs of this repo are public.

## Nightly encrypted backup (FW-016)

`.github/workflows/backup.yml` runs daily at 03:00 UTC (and on demand: Actions → Backup → Run workflow). It exports D1, runs the restore drill, encrypts with `age` and commits `finance-wolf-YYYY-MM-DD.sql.age` to the private repo `Charly-Wolf/finance-wolf-backups`. A failure emails you.

### One-time setup

1. Create the private repo `finance-wolf-backups` (add a README so it has a `main` branch).
2. `brew install age`, then `age-keygen -o age-key.txt`. Store the whole file in your password manager, then delete it from disk. The line `# public key: age1...` is the public key.
3. Cloudflare dashboard → My Profile → API Tokens → Create Token → custom, permission Account · D1 · Edit. Account ID: Workers & Pages overview.
4. `ssh-keygen -t ed25519 -N "" -f deploy_key`. Add `deploy_key.pub` to `finance-wolf-backups` → Settings → Deploy keys, with **write access**. Then delete both key files from disk after step 5.
5. In `finance-wolf` → Settings → Secrets and variables → Actions, add:
   `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `AGE_PUBLIC_KEY` (the `age1...` line), `BACKUPS_DEPLOY_KEY` (contents of `deploy_key`).

### Restore from a backup

```
git clone git@github-charly:Charly-Wolf/finance-wolf-backups.git
age -d -i age-key.txt finance-wolf-YYYY-MM-DD.sql.age > backups/finance-wolf.sql
npm run backup:drill
```

Loading it into a new D1 database is a Phase 2 runbook item.

## Not done yet

- Ledger check (Σ postings = 0) in the drill, once the ledger tables exist.
