// Copies the production D1 into its own local database. Production is only exported, never written.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { restoreDrill } from './restore-drill.ts'

const DATABASE = 'finance-wolf'
// Relative to apps/api, where wrangler runs.
const TARGET = '.wrangler/prod-copy'
const STAGING = `${TARGET}.new`
const DUMPS = `${TARGET}.tmp`

interface SchemaEntry {
  type: string
  name: string
  sql: string
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`

/**
 * Rewrites a D1 export as tables, then rows, then indexes and triggers. The export goes table by
 * table, so as it is it inserts rows before the tables they reference exist, which D1 refuses.
 */
export function reorderDump(sql: string): string {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  try {
    db.exec(sql)
    const schema = db
      .prepare(
        "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY rowid",
      )
      .all() as unknown as SchemaEntry[]
    const tables = schema.filter((entry) => entry.type === 'table')

    const rows = tables.flatMap(({ name }) => {
      const columns = (
        db.prepare('SELECT name FROM pragma_table_info(?)').all(name) as { name: string }[]
      ).map((column) => quoted(column.name))
      // SQLite writes the literals itself, so large integers and quotes survive.
      const values = columns.map((column) => `quote(${column})`).join(` || ',' || `)
      return (
        db.prepare(`SELECT ${values} AS "values" FROM ${quoted(name)}`).all() as {
          values: string
        }[]
      ).map((row) => `INSERT INTO ${quoted(name)} (${columns.join(',')}) VALUES(${row.values});`)
    })

    return [
      'PRAGMA defer_foreign_keys=TRUE;',
      ...tables.map((entry) => `${entry.sql};`),
      ...rows,
      ...schema.filter((entry) => entry.type !== 'table').map((entry) => `${entry.sql};`),
      '',
    ].join('\n')
  } finally {
    db.close()
  }
}

/** Returns the rows per table. The old copy is replaced only once the new one has loaded. */
export function copyProd(apiDir: string, run: (args: string[]) => void): Record<string, number> {
  const target = join(apiDir, TARGET)
  const staging = join(apiDir, STAGING)
  const dumps = join(apiDir, DUMPS)
  const exported = join(dumps, 'export.sql')
  const ordered = join(dumps, 'ordered.sql')
  const clean = () => {
    rmSync(staging, { recursive: true, force: true })
    rmSync(dumps, { recursive: true, force: true })
  }

  clean()
  // The dumps are plaintext production data: owner-only, and removed whatever happens.
  mkdirSync(dumps, { recursive: true, mode: 0o700 })
  try {
    run(['d1', 'export', DATABASE, '--remote', '--skip-confirmation', '--output', exported])
    const sql = readFileSync(exported, 'utf8')
    // No ledger check: an unbalanced production database is one you need a local copy of.
    const counts = restoreDrill(sql, { ledger: false })
    writeFileSync(ordered, reorderDump(sql), { mode: 0o600 })
    mkdirSync(staging, { mode: 0o700 })
    run(['d1', 'execute', DATABASE, '--local', '--persist-to', STAGING, '--file', ordered])
    rmSync(target, { recursive: true, force: true })
    renameSync(staging, target)
    return counts
  } finally {
    clean()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const apiDir = fileURLToPath(new URL('../apps/api', import.meta.url))
  // With a handler, Ctrl-C stops wrangler but not this script, so the dumps are still removed.
  process.on('SIGINT', () => {})
  process.on('SIGTERM', () => {})
  console.log('Exporting production; the database may not answer for a few seconds.')
  const counts = copyProd(apiDir, (args) => {
    // Wrangler's output is dropped: the export prints a download link to the whole database.
    execFileSync('npx', ['wrangler', ...args], {
      cwd: apiDir,
      stdio: ['inherit', 'ignore', 'inherit'],
    })
  })
  console.log(`Production copy ready in apps/api/${TARGET}. Run: npm run dev:prod-copy`)
  for (const [table, n] of Object.entries(counts)) {
    console.log(`  ${table}: ${n} rows`)
  }
}
