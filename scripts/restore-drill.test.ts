import { describe, expect, it } from 'vitest'
import { restoreDrill } from './restore-drill.ts'

const goodDump = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE app_meta (key text PRIMARY KEY NOT NULL, value text NOT NULL);
INSERT INTO "app_meta" ("key","value") VALUES('schema','1');
INSERT INTO "app_meta" ("key","value") VALUES('seed','x');
CREATE TABLE postings (id integer PRIMARY KEY, amount integer NOT NULL);
`

describe('restoreDrill', () => {
  it('restores a dump and reports the row count per table', () => {
    expect(restoreDrill(goodDump)).toEqual({ app_meta: 2, postings: 0 })
  })

  it('rejects a truncated dump', () => {
    const truncated = goodDump.slice(0, goodDump.indexOf("VALUES('seed") + 10)
    expect(() => restoreDrill(truncated)).toThrow(/restore failed/i)
  })

  it('rejects a dump without any table', () => {
    expect(() => restoreDrill('PRAGMA defer_foreign_keys=TRUE;\n')).toThrow(/no tables/i)
  })

  // D1 exports table by table, so rows can point to a table that is created later.
  const laterParent = `PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE account (id text PRIMARY KEY, category_id text REFERENCES category(id));
INSERT INTO "account" ("id","category_id") VALUES('a1','c1');
CREATE TABLE category (id text PRIMARY KEY);
`

  it('restores rows that come before the table they reference', () => {
    const dump = `${laterParent}INSERT INTO "category" ("id") VALUES('c1');\n`
    expect(restoreDrill(dump)).toEqual({ account: 1, category: 1 })
  })

  it('rejects a row whose referenced row is missing, without printing data', () => {
    expect(() => restoreDrill(laterParent)).toThrow(
      /^Restore failed: broken foreign keys: account -> category$/,
    )
  })
})
