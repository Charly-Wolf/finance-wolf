import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { createTerminal, isPlain, messageOf } from './terminal.ts'

/** Every transaction adds up to 0 per currency. The errors carry counts only: CI logs are public. */
function checkLedger(db: DatabaseSync, tables: { name: string }[]): void {
  if (!tables.some(({ name }) => name === 'posting')) {
    throw new Error('Restore failed: no such table: posting')
  }
  const unbalanced = db
    .prepare(
      `SELECT currency, COUNT(*) AS n FROM
         (SELECT currency FROM posting GROUP BY txn_id, currency HAVING SUM(amount_minor) <> 0)
       GROUP BY currency ORDER BY currency`,
    )
    .all() as { currency: string; n: number }[]
  if (unbalanced.length > 0) {
    const found = unbalanced.map((row) => `${row.n} transaction(s) in ${row.currency}`)
    throw new Error(`Restore failed: unbalanced ledger: ${found.join(', ')}`)
  }
}

/**
 * Loads a D1 SQL dump into a throwaway in-memory SQLite, checks the ledger (unless `ledger` is false)
 * and returns the row count per table.
 */
export function restoreDrill(sql: string, { ledger = true } = {}): Record<string, number> {
  // The dump loads table by table, so foreign keys are checked after loading, not during it.
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  try {
    try {
      db.exec(sql)
    } catch {
      // SQLite quotes the offending text, which is real data: neither its message nor the cause is kept.
      throw new Error('Restore failed: the dump does not load')
    }
    // Table names only: the output goes to CI logs.
    const broken = db
      .prepare('SELECT DISTINCT "table", "parent" FROM pragma_foreign_key_check')
      .all() as { table: string; parent: string }[]
    if (broken.length > 0) {
      const pairs = broken.map((row) => `${row.table} -> ${row.parent}`)
      throw new Error(`Restore failed: broken foreign keys: ${pairs.join(', ')}`)
    }
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
      )
      .all() as { name: string }[]
    if (tables.length === 0) {
      throw new Error('Restore failed: dump contains no tables')
    }
    if (ledger) checkLedger(db, tables)
    const counts: Record<string, number> = {}
    for (const { name } of tables) {
      const row = db.prepare(`SELECT COUNT(*) AS n FROM "${name}"`).get() as {
        n: number
      }
      counts[name] = row.n
    }
    return counts
  } finally {
    db.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2] ?? 'backups/finance-wolf.sql'
  const ui = createTerminal({
    plain: isPlain(process.stdout),
    write: (text) => process.stdout.write(text),
  })
  ui.title('🧪 Restore drill')
  try {
    const counts = restoreDrill(readFileSync(file, 'utf8'))
    ui.ok(`Restore drill OK: ${file}`)
    ui.table(Object.entries(counts).map(([table, n]) => [table, `${n} rows`]))
  } catch (error) {
    // The messages of `restoreDrill` carry no data: this goes to public CI logs.
    ui.fail(messageOf(error))
    process.exitCode = 1
  }
}
