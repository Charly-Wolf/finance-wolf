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
})
