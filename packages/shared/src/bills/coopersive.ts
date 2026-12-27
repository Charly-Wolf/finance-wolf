import { money, type Money } from '../money'
import { parseArgAmount, parseArgDate, requireMatch } from './parse-utils'

export interface CoopersiveBill {
  biller: 'coopersive'
  kind: 'electricity'
  supply: string
  period: string
  dueDate: string
  total: Money
  lateDueDate: string
  lateTotal: Money
}

export function parseCoopersive(text: string): CoopersiveBill {
  const fail = (what: string) => new Error(`Coopersive bill: could not find ${what}`)
  try {
    const supply = requireMatch(text, /SUMINISTRO\s+(\d+)\s+VENCIMIENTO/, 'supply')[1]
    const period = requireMatch(text, /Per[ií]odo\s+(\d{2})\/(\d{4})\b/, 'period')
    const first = requireMatch(
      text,
      /TOTAL A PAGAR - 1° Vto\.\s*(\d{2}\/\d{2}\/\d{4})\s+([\d.]+,\d{2})/,
      'first due total',
    )
    const late = requireMatch(
      text,
      /Total a Pagar con Recargo - 2° Vto\.\s*(\d{2}\/\d{2}\/\d{4})\s+([\d.]+,\d{2})/,
      'late total',
    )
    return {
      biller: 'coopersive',
      kind: 'electricity',
      supply,
      period: `${period[2]}-${period[1]}`,
      dueDate: parseArgDate(first[1]),
      total: money(parseArgAmount(first[2]), 'ARS'),
      lateDueDate: parseArgDate(late[1]),
      lateTotal: money(parseArgAmount(late[2]), 'ARS'),
    }
  } catch (e) {
    throw fail((e as Error).message)
  }
}
