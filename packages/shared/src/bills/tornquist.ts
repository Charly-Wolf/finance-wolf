import { money, type Money } from '../money'
import { parseArgAmount, parseArgDate, requireMatch } from './parse-utils'

export interface TornquistVoucher {
  biller: 'tornquist'
  kind: 'water' | 'abl'
  partida: string
  inmueble: string
  period: string
  // The portal stamps the generation date as the due date; the real due date is not on the voucher.
  voucherDate: string
  principal: Money
  interest: Money
  total: Money
}

const KINDS: Record<string, TornquistVoucher['kind']> = {
  'TASA POR SERVICIOS SANITARIOS': 'water',
  'TASA POR SERVICIOS PÚBLICOS URBANOS': 'abl',
}

export function parseTornquistVoucher(text: string): TornquistVoucher {
  const title = requireMatch(text, /^(TASA POR [^\n]+)$/m, 'tax title')[1].trim()
  const kind = KINDS[title]
  if (!kind) throw new Error(`Unknown Tornquist tax title: "${title}"`)

  const amount = (label: string) =>
    money(
      parseArgAmount(
        requireMatch(text, new RegExp(`^${label}\\s+\\$\\s+([\\d.]+,\\d{2})\\s*$`, 'm'), label)[1],
      ),
      'ARS',
    )
  const principal = amount('Origen')
  const interest = amount('Interés')
  const total = amount('Total')
  const extras = ['Actualización', 'Multa'].map(amount)
  const sum = [principal, interest, ...extras].reduce((s, m) => s + m.minor, 0)
  if (sum !== total.minor) {
    throw new Error(
      `Tornquist voucher total mismatch: parts add up to ${sum}, total is ${total.minor}`,
    )
  }

  const period = requireMatch(text, /PERÍODOS INCLUÍDOS\s+(\d{4}-\d{2})\b/, 'period')[1]
  return {
    biller: 'tornquist',
    kind,
    partida: requireMatch(text, /^Partida\s+(\d+)$/m, 'partida')[1],
    inmueble: requireMatch(text, /Nro\. Inmueble (\d+)/, 'inmueble')[1],
    period,
    voucherDate: parseArgDate(
      requireMatch(text, /FECHA DE VENCIMIENTO\s+(\d{2}\/\d{2}\/\d{4})/, 'voucher date')[1],
    ),
    principal,
    interest,
    total,
  }
}
