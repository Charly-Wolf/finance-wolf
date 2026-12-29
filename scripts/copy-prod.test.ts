import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyProd, reorderDump } from './copy-prod.ts'

// Invented data, shaped like a D1 export: a row before its parent table, a trigger after the rows.
const dump = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE account (id text PRIMARY KEY, category_id text REFERENCES category(id), note text);
INSERT INTO "account" ("id","category_id","note") VALUES('a1','c1','it''s; two
lines');
INSERT INTO "account" ("id","category_id","note") VALUES('a2',NULL,NULL);
CREATE TABLE category (id text PRIMARY KEY, amount integer);
INSERT INTO "category" ("id","amount") VALUES('c1',9007199254740993);
CREATE INDEX account_category ON account (category_id);
CREATE TRIGGER account_no_insert BEFORE INSERT ON account BEGIN SELECT RAISE(ABORT, 'closed'); END;
`

describe('reorderDump', () => {
  // D1 keeps foreign keys on and runs the file as one transaction.
  function loadAsD1(sql: string): DatabaseSync {
    const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: true })
    db.exec(`BEGIN;\n${sql}\nCOMMIT;`)
    return db
  }

  it('is needed: the export does not load as it is', () => {
    expect(() => loadAsD1(dump)).toThrow(/no such table/i)
  })

  it('loads with foreign keys on and keeps every value', () => {
    const db = loadAsD1(reorderDump(dump))
    expect(db.prepare('SELECT * FROM account ORDER BY id').all()).toEqual([
      { id: 'a1', category_id: 'c1', note: "it's; two\nlines" },
      { id: 'a2', category_id: null, note: null },
    ])
    expect(db.prepare('SELECT CAST(amount AS text) AS amount FROM category').get()).toEqual({
      amount: '9007199254740993',
    })
  })

  it('creates indexes and triggers after the rows, so they still apply', () => {
    const db = loadAsD1(reorderDump(dump))
    expect(() => db.exec(`INSERT INTO account (id) VALUES ('a3')`)).toThrow(/closed/)
    expect(
      db.prepare("SELECT name FROM sqlite_master WHERE name = 'account_category'").get(),
    ).toBeDefined()
  })
})

describe('copyProd', () => {
  let apiDir: string
  const calls: string[][] = []
  const copy = () => join(apiDir, '.wrangler/prod-copy')

  /** Stands in for wrangler: writes the export file, or creates the local database folder. */
  function fakeWrangler(exported: string, failLoad = false) {
    return (args: string[]) => {
      calls.push(args)
      if (args[1] === 'export') {
        writeFileSync(args[args.indexOf('--output') + 1]!, exported)
        return
      }
      if (failLoad) throw new Error('load failed')
      const target = join(apiDir, args[args.indexOf('--persist-to') + 1]!)
      mkdirSync(target, { recursive: true })
      writeFileSync(join(target, 'new'), '')
    }
  }

  beforeEach(() => {
    apiDir = mkdtempSync(join(tmpdir(), 'copy-prod-'))
    calls.length = 0
    mkdirSync(copy(), { recursive: true })
    writeFileSync(join(copy(), 'old'), '')
  })

  afterEach(() => rmSync(apiDir, { recursive: true, force: true }))

  it('only reads from production and replaces the old copy', () => {
    expect(copyProd(apiDir, fakeWrangler(dump))).toEqual({ account: 2, category: 1 })

    const remote = calls.filter((args) => args.includes('--remote'))
    expect(remote.map((args) => args.slice(0, 2))).toEqual([['d1', 'export']])
    expect(calls.filter((args) => args.includes('--local'))).toHaveLength(1)
    expect(readdirSync(copy())).toEqual(['new'])
    expect(readdirSync(join(apiDir, '.wrangler'))).toEqual(['prod-copy'])
  })

  it('does not wait for an answer, since the export output is hidden', () => {
    copyProd(apiDir, fakeWrangler(dump))

    expect(calls[0]).toContain('--skip-confirmation')
  })

  it('keeps the copy readable by its owner only', () => {
    copyProd(apiDir, fakeWrangler(dump))

    expect(statSync(copy()).mode & 0o777).toBe(0o700)
  })

  it.each([
    ['the dump is broken', dump.slice(0, 120), false],
    ['loading fails', dump, true],
  ])('keeps the old copy and leaves no dump behind when %s', (_, exported, failLoad) => {
    expect(() => copyProd(apiDir, fakeWrangler(exported, failLoad))).toThrow()

    expect(existsSync(join(copy(), 'old'))).toBe(true)
    expect(readdirSync(join(apiDir, '.wrangler'))).toEqual(['prod-copy'])
  })
})
