import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { restoreDrill } from './restore-drill.ts'

const goodDump = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE app_meta (key text PRIMARY KEY NOT NULL, value text NOT NULL);
INSERT INTO "app_meta" ("key","value") VALUES('schema','1');
INSERT INTO "app_meta" ("key","value") VALUES('seed','x');
CREATE TABLE posting (txn_id text NOT NULL, account_id text NOT NULL, amount_minor integer NOT NULL, currency text NOT NULL);
`

describe('restoreDrill', () => {
  it('restores a dump and reports the row count per table', () => {
    expect(restoreDrill(goodDump)).toEqual({ app_meta: 2, posting: 0 })
  })

  it('rejects a truncated dump', () => {
    const truncated = goodDump.slice(0, goodDump.indexOf("VALUES('seed") + 10)
    expect(() => restoreDrill(truncated)).toThrow(/restore failed/i)
  })

  // SQLite quotes the offending text in its errors, and the output goes to public CI logs.
  it('does not repeat any of the dump when it cannot load it', () => {
    const cut = goodDump.slice(0, goodDump.indexOf("'seed") + 3)
    let thrown: Error | undefined
    try {
      restoreDrill(cut)
    } catch (error) {
      thrown = error as Error
    }
    expect(thrown?.message).toBe('Restore failed: the dump does not load')
    expect(thrown?.cause).toBeUndefined()
  })

  it('rejects a dump without any table', () => {
    expect(() => restoreDrill('PRAGMA defer_foreign_keys=TRUE;\n')).toThrow(/no tables/i)
  })

  // D1 exports table by table, so rows can point to a table that is created later.
  const posting =
    'CREATE TABLE posting (txn_id text, account_id text, amount_minor integer, currency text);'
  const laterParent = `PRAGMA defer_foreign_keys=TRUE;
${posting}
CREATE TABLE account (id text PRIMARY KEY, category_id text REFERENCES category(id));
INSERT INTO "account" ("id","category_id") VALUES('a1','c1');
CREATE TABLE category (id text PRIMARY KEY);
`

  it('restores rows that come before the table they reference', () => {
    const dump = `${laterParent}INSERT INTO "category" ("id") VALUES('c1');\n`
    expect(restoreDrill(dump)).toEqual({ account: 1, category: 1, posting: 0 })
  })

  it('rejects a row whose referenced row is missing, without printing data', () => {
    expect(() => restoreDrill(laterParent)).toThrow(
      /^Restore failed: broken foreign keys: account -> category$/,
    )
  })

  const ledger = (...rows: [txn: string, amount: number, currency: string][]) =>
    [
      'CREATE TABLE posting (txn_id text, account_id text, amount_minor integer, currency text);',
      ...rows.map(
        ([txn, amount, currency]) =>
          `INSERT INTO posting VALUES('${txn}','a',${amount},'${currency}');`,
      ),
    ].join('\n')

  it('accepts transactions that add up to 0 in each currency', () => {
    const dump = ledger(
      ['t1', -150000, 'ARS'],
      ['t1', 150000, 'ARS'],
      ['t1', 100, 'USD'],
      ['t1', -100, 'USD'],
    )
    expect(restoreDrill(dump)).toEqual({ posting: 4 })
  })

  // The output goes to public CI logs: no amounts, ids or descriptions.
  it('rejects a transaction that does not add up to 0 in one currency', () => {
    const dump = ledger(['t1', -500, 'ARS'], ['t1', 500, 'ARS'], ['t1', 700, 'USD'])
    expect(() => restoreDrill(dump)).toThrow(
      /^Restore failed: unbalanced ledger: 1 transaction\(s\) in USD$/,
    )
  })

  it('rejects two transactions whose errors cancel out', () => {
    const dump = ledger(['t1', 500, 'ARS'], ['t2', -500, 'ARS'])
    expect(() => restoreDrill(dump)).toThrow(
      /^Restore failed: unbalanced ledger: 2 transaction\(s\) in ARS$/,
    )
  })

  it('rejects a dump without the ledger', () => {
    expect(() => restoreDrill('CREATE TABLE app_meta (key text);')).toThrow(
      /^Restore failed: no such table: posting$/,
    )
  })
})

// The backup workflow runs it: it must fail the job, and its log is plain text.
describe('npm run backup:drill', () => {
  const drill = (dump: string) => {
    const folder = mkdtempSync(join(tmpdir(), 'drill-'))
    const file = join(folder, 'dump.sql')
    writeFileSync(file, dump)
    try {
      const script = fileURLToPath(new URL('./restore-drill.ts', import.meta.url))
      return spawnSync(process.execPath, [script, file], { encoding: 'utf8' })
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }

  it('lists the rows of each table', () => {
    const run = drill(goodDump)

    expect(run.status).toBe(0)
    expect(run.stdout).toContain('✔ Restore drill OK')
    expect(run.stdout).toMatch(/app_meta +2 rows/)
    expect(run.stdout).not.toContain(String.fromCharCode(27))
  })

  it('fails with the reason', () => {
    const run = drill('PRAGMA defer_foreign_keys=TRUE;\n')

    expect(run.status).toBe(1)
    expect(run.stdout + run.stderr).toContain('✖ Restore failed: dump contains no tables')
  })
})
