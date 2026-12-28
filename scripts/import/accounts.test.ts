import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accounts } from './accounts.ts'

const migrationsDir = join(import.meta.dirname, '../../apps/api/drizzle')
const sql = readdirSync(migrationsDir)
  .filter((file) => file.endsWith('.sql'))
  .map((file) => readFileSync(join(migrationsDir, file), 'utf8'))
  .join('\n')

describe('import account table', () => {
  it.each([...accounts.values()])('matches the migrated account $id', (account) => {
    const owner = account.kind === 'asset' ? `'${account.owner}'` : 'NULL'

    expect(sql).toContain(`'${account.id}', '${account.kind}', ${owner}, '${account.currency}'`)
  })
})
