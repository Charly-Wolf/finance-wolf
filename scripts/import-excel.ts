// Usage: node scripts/import-excel.ts <file.xlsx> --cutoff YYYY-MM-DD [--out <dir>]
// Stage only: writes a manifest and a report to review (default docs/private/), never to D1.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import ExcelJS from 'exceljs'
import { dateOnlySchema } from '../packages/shared/src/transaction-schemas.ts'
import { readArrears } from './import/arrears.ts'
import { readCarlos } from './import/carlos.ts'
import { readIou } from './import/iou.ts'
import { countByStatus, renderReport } from './import/report.ts'
import { readSettlements } from './import/settlements.ts'
import { readSierra } from './import/sierra.ts'
import { readUsd } from './import/usd.ts'

const usage = 'Usage: node scripts/import-excel.ts <file.xlsx> --cutoff YYYY-MM-DD [--out <dir>]'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { cutoff: { type: 'string' }, out: { type: 'string' } },
})
const [file] = positionals
const cutoff = dateOnlySchema.safeParse(values.cutoff)
if (!file || positionals.length > 1 || !cutoff.success) {
  console.error(usage)
  process.exit(1)
}

const workbook = new ExcelJS.Workbook()
await workbook.xlsx.readFile(file)
const options = { cutoff: cutoff.data }
const settlements = readSettlements(workbook, options)
const arrears = readArrears(workbook, options)
const usd = readUsd(workbook, options)
const events = [
  ...readSierra(workbook, options),
  ...readIou(workbook, options),
  ...settlements.events,
  ...arrears.events,
  ...readCarlos(workbook, options),
  ...usd.events,
]

const out = values.out ?? join(import.meta.dirname, '../docs/private')
const manifestPath = join(out, 'import-manifest.json')
const reportPath = join(out, 'import-report.md')
await mkdir(out, { recursive: true })
const manifest = { version: 1, cutoff: cutoff.data, events }
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
await writeFile(
  reportPath,
  renderReport(events, cutoff.data, [...settlements.checks, ...arrears.checks, ...usd.checks]),
)

for (const [status, count] of countByStatus(events)) console.log(`${status}: ${count}`)
console.log(`Wrote ${manifestPath}\nWrote ${reportPath}`)
