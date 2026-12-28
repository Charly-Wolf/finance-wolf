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

/** A formula with its cached result, as a saved workbook holds it. */
export const calc = (formula: string, result: number): ExcelJS.CellValue => ({ formula, result })

/** Date, concept and the signed share: negative when Carlos paid. */
export type IouRow = readonly [
  date: ExcelJS.CellValue,
  concept: ExcelJS.CellValue,
  amount: ExcelJS.CellValue,
  received?: ExcelJS.CellValue,
]

/** The old ledger has no header: its balance lines are placed by the test. */
export type OldRow = readonly [
  date: ExcelJS.CellValue,
  concept: ExcelJS.CellValue,
  amount: ExcelJS.CellValue,
  note?: ExcelJS.CellValue,
]

export function addIouTabs(
  workbook: ExcelJS.Workbook,
  current: readonly IouRow[] = [],
  old: readonly OldRow[] = [],
): ExcelJS.Workbook {
  const sheet = workbook.addWorksheet('Saldo Daniela')
  sheet.addRow([
    'Fecha',
    'Concepto',
    null,
    'Pagos (negativo = pagó Carlos; todo dividido por 2)',
    'Saldo',
  ])
  for (const [date, concept, amount, received] of current) {
    sheet.addRow([date, concept, received, amount, calc('C2-D2', 0), 'texto-lateral'])
  }
  // The real tab name ends in a space.
  const oldSheet = workbook.addWorksheet('Saldo con Daniela VIEJO ')
  for (const row of old) oldSheet.addRow([...row])
  return workbook
}

/** The two one-off settlement worksheets, laid out as the real ones. */
export function addSettlementTabs(workbook: ExcelJS.Workbook): ExcelJS.Workbook {
  const repair = workbook.addWorksheet('Saldo con Daniela 11-4-23')
  const paidForHer = 'Impuestos Sierra pagados por Charly que le correspondian a Daniela'
  repair.getCell('A2').value = 'Arreglo inventado'
  repair.getCell('B2').value = 30000
  repair.getCell('C2').value = 'Pagado por Daniela el ...'
  repair.getCell('A4').value = 'Mitad'
  repair.getCell('B4').value = calc('B2/2', 15000)
  repair.getCell('A5').value = `1-23 ${paidForHer}`
  repair.getCell('B5').value = calc('Sierra!G26+Sierra!G27', 4000.5)
  repair.getCell('A6').value = `2/23 ${paidForHer}`
  repair.getCell('B6').value = calc('Sierra!G41+Sierra!G40', 5000)
  repair.getCell('A9').value = 'Diferencia'
  repair.getCell('B9').value = calc('B4-B5-B6', 5999.5)
  repair.getCell('C9').value = 'A favor Daniela'
  repair.getCell('D9').value = 'SALDADO inventado CHEQUEAR'

  const month = workbook.addWorksheet('Saldo con Daniela 10-3-23')
  month.addRow(['Concepto', 'Yo', 'Daniela', 'Deuda'])
  month.addRow(['Arba', 1000])
  month.addRow(['ABL Feb', null, '?', 300])
  month.addRow(['Agua Feb', null, null, 'X'])
  month.addRow(['Picaporte', null, 2000])
  month.getCell('A7').value = 'Total'
  month.getCell('B7').value = calc('+SUM(B2:B5)', 1000)
  month.getCell('A9').value = 'Diferencia'
  month.getCell('B9').value = calc('+C7-B10', 1200)
  month.getCell('C9').value = 'Transferido por Mercado Pago 9-3-23 10:15'
  month.getCell('A10').value = 'Deuda Dani'
  month.getCell('B10').value = calc('+B7/2+D7', 800)
  return workbook
}

/** The arrears tab: items, a total per group with who paid it, and the grand total. */
export function addArrearsTab(workbook: ExcelJS.Workbook): ExcelJS.Workbook {
  const sheet = workbook.addWorksheet('Deudas ABL Sierra')
  sheet.addRow(['Concepto', 'Vencimiento', 'Monto', 'Intereses', 'Subtotal'])
  const items = [
    ['ABL Serv Pub', day('2019-05-10'), 500, 700.25],
    ['Tasa de Salud', day('2019-05-10'), 50.5, 70],
    ['ABL Serv Pub', day('2020-05-10'), 600, 400.1],
  ] as const
  items.forEach(([concept, due, principal, interest], i) => {
    const row = i + 2
    sheet.addRow([concept, due, principal, interest, calc(`C${row}+D${row}`, principal + interest)])
  })
  sheet.getCell('C6').value = 'Total Serv'
  sheet.getCell('E6').value = calc('+E2+E4', 2200.35)
  sheet.getCell('G6').value = 'Pagado por Charly 16/03/23 ProvinciaNet'
  sheet.getCell('C7').value = 'Total Tasa Salud'
  sheet.getCell('E7').value = calc('+E3', 120.5)
  sheet.getCell('G7').value = 'Pagado por Charly 17/03/23 ProvinciaNet'
  sheet.getCell('C9').value = 'TOTAL'
  sheet.getCell('E9').value = calc('+E6+E7', 2320.85)
  return workbook
}

/** Carlos's monthly checklist: an amount and a paid date per month, under the month's date. */
export function addCarlosTab(workbook: ExcelJS.Workbook): ExcelJS.Workbook {
  const sheet = workbook.addWorksheet('Carlos')
  sheet.addRow([null, day('2024-10-01'), null, day('2024-11-01')])
  sheet.addRow([null, '$', 'Pagado ', '$', 'Pagado '])
  sheet.addRow(['Monotributo', 1000, day('2024-10-15'), 1100.5])
  sheet.addRow(['Municipal Ezeiza', 200, day('2024-10-16')])
  sheet.addRow(['Arba Ezeiza'])
  return workbook
}

/** The shared-income tab: an empty peso block and the dollar block with its running balance. */
export function addUsdTab(workbook: ExcelJS.Workbook): ExcelJS.Workbook {
  const sheet = workbook.addWorksheet('Ingresos en común')
  const titles = ['Fecha', 'Concepto', 'Suma', 'Resta', 'Saldo']
  sheet.getRow(1).values = ['ARS', null, null, null, null, null, 'USD Carlos']
  sheet.getRow(2).values = [...titles, null, ...titles]
  const purchase = (row: number, values: ExcelJS.CellValue[]) => {
    values.forEach((value, i) => (sheet.getRow(row).getCell(7 + i).value = value))
  }
  purchase(3, [day('2024-01-05'), 'Compra usd', 100, null, calc('I3-J3', 100)])
  purchase(4, [day('2024-02-05'), 'Compra usd', 50.5, null, calc('K3+I4-J4', 150.5)])
  sheet.getCell('L4').value = 'nota dudosa CHEQUEAR'
  sheet.getCell('K5').value = calc('K4+I5-J5', 150.5)
  return workbook
}
