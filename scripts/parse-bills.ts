// Usage: node scripts/parse-bills.ts [dir]  (default docs/private/bills)
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { parseCoopersive } from '../packages/shared/src/bills/coopersive.ts'
import { parseTornquistVoucher } from '../packages/shared/src/bills/tornquist.ts'

export async function pdfText(data: Uint8Array): Promise<string> {
  const pdf = await getDocument({ data }).promise
  let out = ''
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    for (const item of content.items) {
      if ('str' in item) out += item.str + (item.hasEOL ? '\n' : ' ')
    }
    out += '\n'
  }
  return out.replace(/[ \t]+/g, ' ').replace(/ \n/g, '\n')
}

export function parseBill(text: string) {
  if (text.includes('Municipalidad de Tornquist')) return parseTornquistVoucher(text)
  if (text.includes('coopersive.coop')) return parseCoopersive(text)
  throw new Error('Unknown biller')
}

const dir = process.argv[2] ?? 'docs/private/bills'
for (const file of (await readdir(dir)).filter((f) => f.endsWith('.pdf'))) {
  const text = await pdfText(new Uint8Array(await readFile(join(dir, file))))
  console.log(`\n== ${file} (${text.length} chars)`)
  try {
    console.log(JSON.stringify(parseBill(text), null, 2))
  } catch (e) {
    console.log(`FAILED: ${(e as Error).message}`)
  }
}
