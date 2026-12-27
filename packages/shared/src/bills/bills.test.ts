import { describe, expect, it } from 'vitest'
import { parseArgAmount, parseArgDate } from './parse-utils'
import { parseCoopersive } from './coopersive'
import { parseTornquistVoucher } from './tornquist'

// Anonymised copies of the real text layout (names, numbers and amounts are fake).
const coopersiveText = `SUMINISTRO DE ENERGÍA ELECTRICA
USUARIO
00001
SUMINISTRO
01234
VENCIMIENTO
21/12/2026
LIQUIDACIÓN DE SERVICIOS PÚBLICOS
Próximo Vencimiento
20/01/2027
Fecha
03/12/2026
Nº
B 0003-00000001
Período
11/2026
Clave
000000000
EVOLUCIÓN DE SU CONSUMO
Período
11/25
Subtotal Energía                                                                 10.000,00
TOTAL A PAGAR - 1° Vto. 21/12/2026                               12.345,67
Recargo por Pago Fuera de Término 1,0399%                                  100,00
Total a Pagar con Recargo - 2° Vto. 04/01/2027                               12.500,00
`

const tornquistText = (
  title: string,
  total: string,
  origen: string,
  interes: string,
) => `Municipalidad de Tornquist
CUIT 30-00000000-0
${title}
Comprobante de Pago Nº
007 - 000000000001
CÓDIGO RED LINK PAGOS
30000000000001
PERÍODOS INCLUÍDOS
2026-12
FECHA DE VENCIMIENTO
27/12/2026
TOTAL
$ ${total}
Nro. Inmueble 11111
Partida
22222
Origen $ ${origen}
Actualización $ 0,00
Interés $ ${interes}
Multa $ 0,00
Total $ ${total}
`

describe('parse-utils', () => {
  it('parses Argentine amounts into minor units', () => {
    expect(parseArgAmount('30.840,54')).toBe(3084054)
    expect(parseArgAmount('0,23')).toBe(23)
    expect(parseArgAmount('1.234.567,00')).toBe(123456700)
  })

  it('rejects malformed amounts', () => {
    expect(() => parseArgAmount('12.34')).toThrow(/amount/i)
  })

  it('parses dd/mm/yyyy into an ISO date', () => {
    expect(parseArgDate('04/01/2027')).toBe('2027-01-04')
  })
})

describe('parseCoopersive', () => {
  it('extracts the first due date and total, not the surcharged ones', () => {
    expect(parseCoopersive(coopersiveText)).toEqual({
      biller: 'coopersive',
      kind: 'electricity',
      supply: '01234',
      period: '2026-11',
      dueDate: '2026-12-21',
      total: { minor: 1234567, currency: 'ARS' },
      lateDueDate: '2027-01-04',
      lateTotal: { minor: 1250000, currency: 'ARS' },
    })
  })

  it('fails loudly when the layout is not recognised', () => {
    expect(() => parseCoopersive('hello world')).toThrow(/coopersive/i)
  })
})

describe('parseTornquistVoucher', () => {
  it('parses a sanitary voucher with principal and interest split', () => {
    const text = tornquistText('TASA POR SERVICIOS SANITARIOS', '1.879,84', '1.872,35', '7,49')
    expect(parseTornquistVoucher(text)).toEqual({
      biller: 'tornquist',
      kind: 'water',
      partida: '22222',
      inmueble: '11111',
      period: '2026-12',
      voucherDate: '2026-12-27',
      principal: { minor: 187235, currency: 'ARS' },
      interest: { minor: 749, currency: 'ARS' },
      total: { minor: 187984, currency: 'ARS' },
    })
  })

  it('maps the urban public services title to the abl kind', () => {
    const text = tornquistText('TASA POR SERVICIOS PÚBLICOS URBANOS', '100,00', '100,00', '0,00')
    expect(parseTornquistVoucher(text).kind).toBe('abl')
  })

  it('rejects a voucher whose parts do not add up to the total', () => {
    const text = tornquistText('TASA POR SERVICIOS SANITARIOS', '1.879,84', '1.872,35', '9,99')
    expect(() => parseTornquistVoucher(text)).toThrow(/total/i)
  })

  it('rejects an unknown tax title', () => {
    expect(() => parseTornquistVoucher(tornquistText('TASA OTRA', '1,00', '1,00', '0,00'))).toThrow(
      /tax/i,
    )
  })
})
