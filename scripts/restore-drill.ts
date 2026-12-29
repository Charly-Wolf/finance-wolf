import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'

/** Loads a D1 SQL dump into a throwaway in-memory SQLite and returns the row count per table. */
export function restoreDrill(sql: string): Record<string, number> {
  // The dump loads table by table, so foreign keys are checked after loading, not during it.
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  try {
    try {
      db.exec(sql)
      // Table names only: the output goes to CI logs.
      const broken = db
        .prepare('SELECT DISTINCT "table", "parent" FROM pragma_foreign_key_check')
        .all() as { table: string; parent: string }[]
      if (broken.length > 0) {
        const pairs = broken.map((row) => `${row.table} -> ${row.parent}`)
        throw new Error(`broken foreign keys: ${pairs.join(', ')}`)
      }
    } catch (error) {
      throw new Error(`Restore failed: ${(error as Error).message}`, {
        cause: error,
      })
    }
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
      )
      .all() as { name: string }[]
    if (tables.length === 0) {
      throw new Error('Restore failed: dump contains no tables')
    }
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
  const counts = restoreDrill(readFileSync(file, 'utf8'))
  console.log(`Restore drill OK: ${file}`)
  for (const [table, n] of Object.entries(counts)) {
    console.log(`  ${table}: ${n} rows`)
  }
}
