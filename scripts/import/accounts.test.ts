import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { accounts, conceptRule, personFrom } from './accounts.ts'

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

describe('the spellings of the Sierra tab', () => {
  it.each([
    ['A-Sierra Sanitario', 'P:Sierra:Water'],
    ['B-Sierra ABL', 'P:Sierra:Muni'],
    ['C-Sierra Luz', 'P:Sierra:Coop-Electric'],
    ['D-Sierra Arba', 'P:Sierra:ARBA'],
  ])('knows %s', (concept, expenseAccountCode) => {
    expect(conceptRule(concept)).toMatchObject({ expenseAccountCode })
  })

  it.each(['Charly', 'Charly - Ezeiza', 'Charly - Alemania'])('reads %s as Carlos', (name) => {
    expect(personFrom(name)).toBe('C')
  })

  it.each(['Charly y Daniela', 'Charly - otro'])('does not guess %s', (name) => {
    expect(personFrom(name)).toBeUndefined()
  })
})
