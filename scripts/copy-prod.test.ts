import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyProd, localDatabase, reorderDump, replaceSql } from './copy-prod.ts'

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

// D1 keeps foreign keys on and runs the file as one transaction.
function loadAsD1(sql: string, path = ':memory:'): DatabaseSync {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  try {
    db.exec(`BEGIN;\n${sql}\nCOMMIT;`)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

describe('reorderDump', () => {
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

describe('replaceSql', () => {
  // The old copy has a table, a view and triggers that the new one does not know.
  const old = `CREATE TABLE parent (id text PRIMARY KEY, up text REFERENCES parent(id));
CREATE TABLE child (id text PRIMARY KEY, parent_id text NOT NULL REFERENCES parent(id));
CREATE TABLE account (id integer PRIMARY KEY);
CREATE VIEW both_ids AS SELECT id FROM parent UNION SELECT id FROM child;
INSERT INTO parent VALUES ('p1', NULL), ('p2', 'p1');
INSERT INTO child VALUES ('x', 'p1');
CREATE TRIGGER parent_no_delete BEFORE DELETE ON parent BEGIN SELECT RAISE(ABORT, 'closed'); END;
`

  it('drops everything the old copy has and loads the new one', () => {
    const live = loadAsD1(old)
    const next = loadAsD1(reorderDump(dump))
    live.exec(`BEGIN;\n${replaceSql(live, next)}\nCOMMIT;`)

    const names = (db: DatabaseSync) =>
      db.prepare('SELECT type, name FROM sqlite_master ORDER BY type, name').all()
    expect(names(live)).toEqual(names(next))
    expect(live.prepare('SELECT count(*) AS n FROM account').get()).toEqual({ n: 2 })
    expect(live.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  })

  it('can replace a copy with itself, whatever the order of its tables', () => {
    const live = loadAsD1(reorderDump(dump))
    const next = loadAsD1(reorderDump(dump))
    live.exec(`BEGIN;\n${replaceSql(live, next)}\nCOMMIT;`)

    expect(live.prepare('SELECT count(*) AS n FROM account').get()).toEqual({ n: 2 })
  })
})

describe('copyProd', () => {
  let apiDir: string
  const calls: string[][] = []
  const copy = () => join(apiDir, '.wrangler/prod-copy')
  const valueOf = (args: string[], flag: string) => args[args.indexOf(flag) + 1]!

  /** Stands in for wrangler, with a SQLite file where wrangler keeps the local database. */
  function fakeWrangler(exported: string, failOn?: 'staging' | 'migrations' | 'live') {
    return (args: string[]) => {
      calls.push(args)
      if (args[1] === 'export') {
        writeFileSync(valueOf(args, '--output'), exported)
        return
      }
      const persistTo = valueOf(args, '--persist-to')
      const step =
        args[1] === 'migrations'
          ? 'migrations'
          : persistTo === '.wrangler/prod-copy'
            ? 'live'
            : 'staging'
      if (failOn === step) throw new Error(`${step} failed`)
      const folder = join(apiDir, persistTo, 'v3/d1/miniflare-D1DatabaseObject')
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'metadata.sqlite'), '')
      const sql =
        step === 'migrations'
          ? 'CREATE TABLE migrated (id text);'
          : readFileSync(valueOf(args, '--file'), 'utf8')
      loadAsD1(sql, join(folder, 'abc.sqlite')).close()
    }
  }

  function rowsOf(sql: string): unknown[] {
    const db = new DatabaseSync(localDatabase(copy())!)
    try {
      return db.prepare(sql).all()
    } finally {
      db.close()
    }
  }

  beforeEach(() => {
    apiDir = mkdtempSync(join(tmpdir(), 'copy-prod-'))
    calls.length = 0
  })

  afterEach(() => rmSync(apiDir, { recursive: true, force: true }))

  /** A copy in use: the server keeps its database file open. */
  function existingCopy(): DatabaseSync {
    const folder = join(copy(), 'v3/d1/miniflare-D1DatabaseObject')
    mkdirSync(folder, { recursive: true })
    return loadAsD1(
      "CREATE TABLE old (id text); INSERT INTO old VALUES ('kept');",
      join(folder, 'abc.sqlite'),
    )
  }

  it('makes the first copy, with the pending migrations applied', () => {
    expect(copyProd(apiDir, fakeWrangler(dump))).toEqual({ account: 2, category: 1 })

    expect(rowsOf('SELECT id FROM account ORDER BY id')).toEqual([{ id: 'a1' }, { id: 'a2' }])
    expect(rowsOf('SELECT * FROM migrated')).toEqual([])
    expect(readdirSync(join(apiDir, '.wrangler'))).toEqual(['prod-copy'])
  })

  it('replaces the contents of a copy in use, without replacing its file', () => {
    const server = existingCopy()
    try {
      copyProd(apiDir, fakeWrangler(dump))

      expect(server.prepare('SELECT count(*) AS n FROM account').get()).toEqual({ n: 2 })
      expect(server.prepare("SELECT name FROM sqlite_master WHERE name = 'old'").all()).toEqual([])
      expect(server.prepare('SELECT * FROM migrated').all()).toEqual([])
      expect(readdirSync(join(apiDir, '.wrangler'))).toEqual(['prod-copy'])
    } finally {
      server.close()
    }
  })

  it('names each step before doing it', () => {
    const steps: string[] = []
    copyProd(apiDir, fakeWrangler(dump), (step) =>
      steps.push(`${step.at}/${step.total} ${step.name}`),
    )

    expect(steps).toEqual([
      '1/5 Exporting production',
      '2/5 Checking the export',
      '3/5 Loading it apart',
      '4/5 Applying migrations',
      '5/5 Replacing the local copy',
    ])
  })

  it('only reads from production', () => {
    existingCopy().close()
    copyProd(apiDir, fakeWrangler(dump))

    const [remote, ...local] = calls
    expect(remote!.slice(0, 2)).toEqual(['d1', 'export'])
    // The export output is hidden, so it must not wait for an answer.
    expect(remote).toEqual(expect.arrayContaining(['--remote', '--skip-confirmation']))
    expect(local).toHaveLength(3)
    expect(local.every((args) => args.includes('--local') && !args.includes('--remote'))).toBe(true)
  })

  it('keeps the copy readable by its owner only', () => {
    copyProd(apiDir, fakeWrangler(dump))

    expect(statSync(copy()).mode & 0o777).toBe(0o700)
  })

  it.each([
    ['the dump is broken', dump.slice(0, 120), undefined],
    ['loading fails', dump, 'staging'],
    ['a migration fails', dump, 'migrations'],
    ['replacing the contents fails', dump, 'live'],
  ] as const)('keeps the old copy and leaves no dump behind when %s', (_, exported, failOn) => {
    existingCopy().close()

    expect(() => copyProd(apiDir, fakeWrangler(exported, failOn))).toThrow()

    expect(rowsOf('SELECT id FROM old')).toEqual([{ id: 'kept' }])
    expect(readdirSync(join(apiDir, '.wrangler'))).toEqual(['prod-copy'])
  })
})
