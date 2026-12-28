import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  addArrearsTab,
  addCarlosTab,
  addIouTabs,
  addSettlementTabs,
  addUsdTab,
  paidBill,
  sierraWorkbook,
} from './test-workbook.ts'

const script = join(import.meta.dirname, '../import-excel.ts')
let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'import-excel-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const run = (args: readonly string[]) =>
  execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', stdio: 'pipe' })

describe('import-excel', () => {
  it('writes the manifest and report and prints no row content', async () => {
    const input = join(dir, 'book.xlsx')
    const workbook = sierraWorkbook([{ ...paidBill, note: 'nota-inventada' }])
    addIouTabs(workbook, [[paidBill.paid, 'Regalo inventado', -5]])
    addArrearsTab(addSettlementTabs(workbook))
    addUsdTab(addCarlosTab(workbook))
    await workbook.xlsx.writeFile(input)

    const out = run([input, '--cutoff', '2026-06-30', '--out', join(dir, 'out')])

    const manifest = JSON.parse(await readFile(join(dir, 'out/import-manifest.json'), 'utf8'))
    expect(manifest).toMatchObject({ version: 1, cutoff: '2026-06-30' })
    const tabs = manifest.events.map((e: { source: { tab: string } }) => e.source.tab)
    expect(new Set(tabs).size).toBe(7)
    expect(await readFile(join(dir, 'out/import-report.md'), 'utf8')).toContain('| ready | 1 |')
    expect(out).toContain('ready: 1')
    expect(out).not.toMatch(
      /Sanitario|1000|Regalo|nota-inventada|Picaporte|Salud|Monotributo|Compra|dudosa/,
    )
  })

  it.each([
    [['book.xlsx']],
    [['book.xlsx', '--cutoff', '2026-02-30']],
    [['--cutoff', '2026-06-30']],
  ])('refuses %j', (args) => {
    expect(() => run(args)).toThrow(/Usage/)
  })
})
