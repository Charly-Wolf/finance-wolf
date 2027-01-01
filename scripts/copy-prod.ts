// Copies the production D1 into its own local database. Production is only exported, never written.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { restoreDrill } from './restore-drill.ts'
import { createTerminal, isPlain, messageOf, type OnStep } from './terminal.ts'

export const DATABASE = 'finance-wolf'
// Relative to apps/api, where wrangler runs.
export const TARGET = '.wrangler/prod-copy'
const STAGING = `${TARGET}.new`
const DUMPS = `${TARGET}.tmp`

interface SchemaEntry {
  type: string
  name: string
  sql: string
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`

/** The SQLite file wrangler keeps in a `--persist-to` folder, if there is one. */
export function localDatabase(persistTo: string): string | undefined {
  const folder = join(persistTo, 'v3/d1/miniflare-D1DatabaseObject')
  if (!existsSync(folder)) return undefined
  const files = readdirSync(folder).filter(
    (name) => name.endsWith('.sqlite') && name !== 'metadata.sqlite',
  )
  if (files.length > 1) throw new Error(`More than one local database in ${folder}`)
  return files[0] && join(folder, files[0])
}

function schemaOf(db: DatabaseSync): SchemaEntry[] {
  return db
    .prepare(
      "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY rowid",
    )
    .all() as unknown as SchemaEntry[]
}

/** The whole database as tables, then rows, then indexes and triggers. */
function dumpOf(db: DatabaseSync): string {
  const schema = schemaOf(db)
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
}

/**
 * Rewrites a D1 export so that it loads. The export goes table by table, so as it is it inserts rows
 * before the tables they reference exist, which D1 refuses.
 */
export function reorderDump(sql: string): string {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  try {
    db.exec(sql)
    return dumpOf(db)
  } finally {
    db.close()
  }
}

/** Tables ordered so that each one is dropped before those it references. */
function childrenFirst(db: DatabaseSync, tables: string[]): string[] {
  const parents = new Map(
    tables.map((name) => [
      name,
      (
        db.prepare('SELECT "table" AS name FROM pragma_foreign_key_list(?)').all(name) as {
          name: string
        }[]
      )
        .map((parent) => parent.name)
        .filter((parent) => parent !== name),
    ]),
  )
  const ordered: string[] = []
  while (parents.size > 0) {
    const referenced = new Set([...parents.values()].flat())
    // In a cycle every table is referenced: any of them goes first.
    const next =
      [...parents.keys()].find((name) => !referenced.has(name)) ?? [...parents.keys()][0]!
    ordered.push(next)
    parents.delete(next)
  }
  return ordered
}

/** SQL that empties `live`, whatever it has, and fills it with `next`. */
export function replaceSql(live: DatabaseSync, next: DatabaseSync): string {
  const schema = schemaOf(live)
  const named = (type: string) =>
    schema.filter((entry) => entry.type === type).map((entry) => entry.name)
  return [
    'PRAGMA defer_foreign_keys=TRUE;',
    ...named('trigger').map((name) => `DROP TRIGGER ${quoted(name)};`),
    ...named('view').map((name) => `DROP VIEW ${quoted(name)};`),
    ...childrenFirst(live, named('table')).map((name) => `DROP TABLE ${quoted(name)};`),
    dumpOf(next),
  ].join('\n')
}

function replaceSqlFromFiles(live: string, next: string): string {
  const liveDb = new DatabaseSync(live, { readOnly: true })
  try {
    const nextDb = new DatabaseSync(next, { readOnly: true })
    try {
      return replaceSql(liveDb, nextDb)
    } finally {
      nextDb.close()
    }
  } finally {
    liveDb.close()
  }
}

/**
 * Returns the rows per table. The new copy is loaded and migrated apart; then the contents of the one in
 * use are replaced in one transaction, so a running server keeps its file and sees the new rows.
 */
export function copyProd(
  apiDir: string,
  run: (args: string[]) => void,
  onStep: OnStep = () => {},
): Record<string, number> {
  const step = (at: number, name: string) => onStep({ at, total: 5, name })
  const target = join(apiDir, TARGET)
  const staging = join(apiDir, STAGING)
  const dumps = join(apiDir, DUMPS)
  const exported = join(dumps, 'export.sql')
  const ordered = join(dumps, 'ordered.sql')
  const replacement = join(dumps, 'replacement.sql')
  const clean = () => {
    rmSync(staging, { recursive: true, force: true })
    rmSync(dumps, { recursive: true, force: true })
  }

  clean()
  // The dumps are plaintext production data: owner-only, and removed whatever happens.
  mkdirSync(dumps, { recursive: true, mode: 0o700 })
  try {
    step(1, 'Exporting production')
    run(['d1', 'export', DATABASE, '--remote', '--skip-confirmation', '--output', exported])
    const sql = readFileSync(exported, 'utf8')
    step(2, 'Checking the export')
    // No ledger check: an unbalanced production database is one you need a local copy of.
    const counts = restoreDrill(sql, { ledger: false })
    writeFileSync(ordered, reorderDump(sql), { mode: 0o600 })
    step(3, 'Loading it apart')
    mkdirSync(staging, { mode: 0o700 })
    run(['d1', 'execute', DATABASE, '--local', '--persist-to', STAGING, '--file', ordered])
    step(4, 'Applying migrations')
    run(['d1', 'migrations', 'apply', DATABASE, '--local', '--persist-to', STAGING])

    step(5, 'Replacing the local copy')

    const live = localDatabase(target)
    if (live === undefined) {
      rmSync(target, { recursive: true, force: true })
      renameSync(staging, target)
      return counts
    }
    const next = localDatabase(staging)
    if (next === undefined) throw new Error('Wrangler left no local database to copy from')
    writeFileSync(replacement, replaceSqlFromFiles(live, next), { mode: 0o600 })
    run(['d1', 'execute', DATABASE, '--local', '--persist-to', TARGET, '--file', replacement])
    return counts
  } finally {
    clean()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const apiDir = fileURLToPath(new URL('../apps/api', import.meta.url))
  // No wrangler header in our output: it advertises another CLI on every run.
  process.env.WRANGLER_HIDE_BANNER = 'true'
  // With a handler, Ctrl-C stops wrangler but not this script, so the dumps are still removed.
  process.on('SIGINT', () => {})
  process.on('SIGTERM', () => {})
  const ui = createTerminal({
    plain: isPlain(process.stdout),
    write: (text) => process.stdout.write(text),
  })
  ui.title('📥 Copy of production')
  ui.line('The database may not answer for a few seconds.')
  try {
    const counts = copyProd(
      apiDir,
      (args) => {
        // Wrangler's output is dropped: the export prints a download link to the whole database.
        execFileSync('npx', ['wrangler', ...args], {
          cwd: apiDir,
          stdio: ['inherit', 'ignore', 'inherit'],
        })
      },
      ui.step,
    )
    ui.line()
    ui.ok(`Production copy ready in apps/api/${TARGET}`)
    ui.table(Object.entries(counts).map(([table, n]) => [table, `${n} rows`]))
    ui.next('Run: npm run dev')
  } catch (error) {
    ui.fail('Stopped: the local copy was not replaced', messageOf(error))
    process.exitCode = 1
  }
}
