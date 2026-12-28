// Synthetic workbooks for tests. Every value is invented.
import ExcelJS from 'exceljs'

export const headers = [
  'Concepto',
  'Mes',
  'Vencimiento',
  'A quien le toca',
  'Quién pagó',
  'Monto',
  'Medio de pago',
  'Fecha Pago',
  'Comentario',
]

export interface Row {
  concept?: ExcelJS.CellValue
  period?: ExcelJS.CellValue
  due?: ExcelJS.CellValue
  responsible?: ExcelJS.CellValue
  payer?: ExcelJS.CellValue
  amount?: ExcelJS.CellValue
  method?: ExcelJS.CellValue
  paid?: ExcelJS.CellValue
  note?: ExcelJS.CellValue
}

export const day = (value: string) => new Date(`${value}T00:00:00.000Z`)

export const paidBill: Row = {
  concept: 'A-Sanitario',
  period: 'Enero 23',
  due: day('2023-01-20'),
  responsible: 'Daniela',
  payer: 'Carlos',
  amount: 1000.01,
  method: 'Galicia',
  paid: day('2023-01-15'),
}

/** The header sits below a block with logins, as in the real sheet. */
export function sierraWorkbook(rows: readonly Row[], tab = 'Sierra'): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(tab)
  sheet.addRow(['Usuario', 'usuario-inventado', 'Clave', 'clave-inventada'])
  sheet.addRow(['DNI', '00000000'])
  sheet.addRow([])
  sheet.addRow([...headers, 'Total lateral'])
  for (const row of rows) {
    sheet.addRow([
      row.concept,
      row.period,
      row.due,
      row.responsible,
      row.payer,
      row.amount,
      row.method,
      row.paid,
      row.note,
      'resumen-lateral',
    ])
  }
  return workbook
}
