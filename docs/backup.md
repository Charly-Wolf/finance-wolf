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

Then the ledger: the postings of every transaction must add up to 0 in each currency. A failure says only
the currency and how many transactions.

`backups/` is git-ignored: dumps are plaintext, never commit them.

`backup:export` prints a link that downloads the whole database for one hour. Do not paste its output
anywhere; the workflow discards it, because the logs of this repo are public.

## Back up now: `./backup`

```bash
./backup   # from the repo root; `./backup -h` says what it does
```

It pushes a `backup-<date>-<time>` tag on the newest commit of `main` on GitHub, which runs the workflow
below. It commits nothing, does not deploy and uses your normal git access. It does not wait: follow the link
it prints, and count the backup as done only when the run is green.

Worth running:

- before a deploy that has a migration: wait for green, then `./ship --deploy`;
- after entering or correcting figures that would be hard to type again (opening balances, many entries);
- before changing production data by hand;
- after a change to `backup.yml` or `restore-drill.ts`, to see it work.

Not needed for docs, tests or a deploy without a migration: the nightly run covers those. Agents never run
it; they tell the owner when.

The same can be asked with "Backup ahora" in the CI section of `npm run board`: it confirms, runs
`./backup` and shows what it printed. The run then appears there. Only the board's own page can ask.

## Nightly encrypted backup (FW-016)

`.github/workflows/backup.yml` runs daily at 03:00 UTC (and on demand: `./backup`, or Actions → Backup → Run workflow). It exports D1, encrypts with `age`, commits `finance-wolf-YYYY-MM-DD-HHMM.sql.age` to the private repo `Charly-Wolf/finance-wolf-backups` and then runs the restore drill. A failure emails you. If only the drill failed, that night's copy is stored anyway: do not trust it, and keep the earlier ones.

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
age -d -i age-key.txt finance-wolf-YYYY-MM-DD-HHMM.sql.age > backups/finance-wolf.sql
npm run backup:drill
```

Loading it into a new D1 database is a Phase 2 runbook item.
