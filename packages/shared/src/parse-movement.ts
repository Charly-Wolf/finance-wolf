/**
 * Reads one movement written or dictated in Argentine Spanish, with fixed rules. What the text
 * does not say is reported as missing or doubtful, never guessed.
 */
import { shiftDay } from './dates'
import type { Person } from './ledger'
import type { Currency } from './money'

export interface MessageAccount {
  id: string
  code: string
  kind: 'asset' | 'income' | 'expense' | 'fx' | 'equity'
  owner: Person | 'P' | null
  currency: Currency
  archived: boolean
  /** The name of its category or income concept. */
  name?: string | undefined
}

export interface MessageContext {
  today: string
  /** Who wrote the message: "pagué" and "para mí" are theirs. */
  author: Person
  accounts: readonly MessageAccount[]
}

export type MessageField =
  'date' | 'amount' | 'currency' | 'forWhom' | 'account' | 'category' | 'rate'

export interface ParsedMovement {
  kind: 'expense' | 'income' | 'transfer' | 'fx'
  date?: string
  amountMinor?: number
  currency?: Currency
  usdMinor?: number
  arsMinor?: number
  /** Pesos withdrawn to buy dollars with half of them; then `arsMinor` is not said. */
  withdrawnMinor?: number
  rate?: string
  /** Whose the expense or the dollars are, or who receives a transfer. */
  forWhom?: Person | 'both'
  /** Where the money left from, or where an income went. */
  accountId?: string
  categoryAccountId?: string
  missing: MessageField[]
  doubtful: MessageField[]
}

/** "para comprar de ahí la mitad de dólares": the dollars are what is bought, not something else. */
function buysDollars(tokens: string[]): boolean {
  const filler = /^(\d.*|de|ahi|eso|con|la|mitad|en|a|los|unos|mil|y)$/
  return tokens.some((token, at) => {
    if (!/^((comprar|cambiar)(me|le|nos|les)?|compre|compro|compramos|compra)$/.test(token))
      return false
    let next = at + 1
    while (filler.test(tokens[next] ?? '') || words.has(tokens[next] ?? '')) next += 1
    return /^(usd|us\$|u\$s|dolar|dolares|verdes)$/.test(tokens[next] ?? '')
  })
}

const COMMON_PESOS = 'P:BancoNacion:ARS'

/** Lower case without accents. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')

const units =
  'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split(
    ' ',
  )
const words = new Map<string, number>([
  ...units.map((word, value): [string, number] => [word, value]),
  ['un', 1],
  ['una', 1],
  ['veintiun', 21],
  ...'treinta cuarenta cincuenta sesenta setenta ochenta noventa'
    .split(' ')
    .map((word, index): [string, number] => [word, (index + 3) * 10]),
  ['cien', 100],
  ['ciento', 100],
  ...'doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'
    .split(' ')
    .map((word, index): [string, number] => [word, (index + 2) * 100]),
])
const scales = new Map([
  ['mil', 1_000],
  ['millon', 1_000_000],
  ['millones', 1_000_000],
])
const months =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
    ' ',
  )

/** "600.000", "12,50" or "1500"; dots and commas with three digits after them are thousands. */
function digits(token: string): number | undefined {
  if (!/^\d+(?:[.,]\d+)*$/.test(token)) return undefined
  const decimals = /[.,](\d{1,2})$/.exec(token)
  const whole = (decimals ? token.slice(0, decimals.index) : token).replace(/[.,]/g, '')
  return Number(decimals ? `${whole}.${decimals[1]}` : whole)
}

interface Amount {
  value: number
  currency?: Currency | undefined
  /** Said as a price per dollar: "a 1500". */
  isRate: boolean
}

const currencyOf = (token: string | undefined): Currency | undefined => {
  if (!token) return undefined
  if (/^(usd|us\$|u\$s|dolar|dolares|verdes)$/.test(token)) return 'USD'
  if (/^(ars|pesos|peso|\$)$/.test(token)) return 'ARS'
  if (/^(eur|euro|euros|€)$/.test(token)) return 'EUR'
  return undefined
}

/** The numbers of a text, written with digits, words or both ("500 mil"). */
function amountsIn(tokens: string[]): Amount[] {
  const found: Amount[] = []
  for (let start = 0; start < tokens.length;) {
    let end = start
    let total = 0
    let group = 0
    while (end < tokens.length) {
      const token = tokens[end]!
      const scale = scales.get(token)
      const value = digits(token) ?? words.get(token)
      if (scale) {
        if (scale === 1_000) total += (group || 1) * scale
        else total = (total + (group || 1)) * scale
        group = 0
      } else if (value !== undefined) {
        // Digits do not add up with what came before them: "100 200" are two amounts.
        if (digits(token) !== undefined && group) break
        group += value
      } else if (!(token === 'y' && group && words.has(tokens[end + 1] ?? ''))) break
      end += 1
    }
    // "un teclado" is not an amount.
    if (end === start || (end === start + 1 && /^una?$/.test(tokens[start]!))) {
      start += 1
      continue
    }
    const before = tokens[start - 1]
    const priced = currencyOf(before) ? tokens[start - 2] : before
    found.push({
      value: total + group,
      // "usd 300 $600.000": a sign between two numbers goes with the second one.
      currency:
        currencyOf(before) && digits(tokens[end + 1] ?? '') !== undefined
          ? currencyOf(before)
          : (currencyOf(tokens[end]) ?? currencyOf(before)),
      isRate: /^(a|al|cotizacion)$/.test(priced ?? ''),
    })
    start = end
  }
  return found
}

const two = (value: number) => String(value).padStart(2, '0')

/** The latest day not after today with that day, and month if said. */
function latest(today: string, day: number, month?: number): string | undefined {
  for (let back = 0; back <= 366; back += 1) {
    const date = shiftDay(today, -back)
    if (date.slice(8) === two(day) && (!month || date.slice(5, 7) === two(month))) return date
  }
  return undefined
}

/** The date said, and the text without it so that its numbers are not read as amounts. */
function takeDate(text: string, today: string): { date?: string | undefined; rest: string } {
  const patterns: [RegExp, (match: RegExpExecArray) => string | undefined][] = [
    [/\b(anteayer|antes de ayer)\b/, () => shiftDay(today, -2)],
    [/\bayer\b/, () => shiftDay(today, -1)],
    [/\bhoy\b/, () => today],
    [
      new RegExp(`\\b(?:el )?(\\d{1,2}) de (${months.join('|')})\\b`),
      (match) => latest(today, Number(match[1]), months.indexOf(match[2]!) + 1),
    ],
    [/\b(?:el )?(\d{1,2})\/(\d{1,2})\b/, (m) => latest(today, Number(m[1]), Number(m[2]))],
    [/\bel (\d{1,2})\b(?![.,]\d)/, (match) => latest(today, Number(match[1]))],
  ]
  for (const [pattern, dateOf] of patterns) {
    const match = pattern.exec(text)
    if (match) return { date: dateOf(match), rest: text.replace(match[0], ' ') }
  }
  return { rest: text }
}

const personNames: [Person, string][] = [
  ['C', 'carlos|charly'],
  ['D', 'daniela|dani'],
]

function forWhomIn(text: string, author: Person): Person | 'both' | undefined {
  if (
    /\b(mitad (para )?cada uno|para cada uno|para (los|las) dos|para ambos|entre los dos|a medias|mitad y mitad)\b/.test(
      text,
    )
  ) {
    return 'both'
  }
  if (/\bpara mi\b/.test(text)) return author
  return personNames.find(([, names]) => new RegExp(`\\bpara (${names})\\b`).test(text))?.[0]
}

/** Who is named as doing it, not as receiving it. */
function namedActors(text: string): Person[] {
  return personNames
    .filter(([, names]) => new RegExp(`(?<!\\b(?:para|a|de) )\\b(${names})\\b`).test(text))
    .map(([person]) => person)
}

/** Who did it: named, or the writer when it is said in first person. */
function actorIn(text: string, author: Person): Person | undefined {
  const [named] = namedActors(text)
  if (named) return named
  return /\b(pague|gaste|compre|cambie|saque|retire)\b/.test(text) ? author : undefined
}

/** "me pasó 200 dólares", said by Carlos, or "te pasé 200 dólares", said by Daniela. */
const handedDollars = {
  C: /\bme (paso|dio|mando|transfirio) (?:(?!pesos|ars)\S+ ){0,6}?(usd|us\$|u\$s|dolar|dolares|verdes)(?!\S)/,
  D: /\b(te|le) (pase|di|mande|transferi) (?:(?!pesos|ars)\S+ ){0,6}?(usd|us\$|u\$s|dolar|dolares|verdes)(?!\S)/,
}

/**
 * Daniela moved common pesos to her account and bought dollars with them, or handed Carlos the
 * dollars: the usual purchase, whose dollars are not hers unless the text says so.
 */
function danielaWithdrew(text: string, tokens: string[], author: Person, pesos: boolean): boolean {
  const named = namedActors(text)
  if (!pesos || (named.length ? named.join() !== 'D' : author !== 'D')) return false
  const rest = text.replace(handedDollars[author], ' ')
  // Pesos handed to the other one are not a withdrawal.
  if (/\b(me|te|le) (pague|pago|transferi|transfirio|pase|paso|di|dio|mande|mando)\b/.test(rest)) {
    return false
  }
  // "Daniela sacó", or "saqué" in her own message: "saqué" in his is Carlos's.
  const took = named.length
    ? /\b(saco|retiro|transfirio|paso)\b/
    : /\b(saque|saco|retire|retiro|transferi|pase|paso)\b/
  return took.test(rest) && (rest !== text || buysDollars(tokens))
}

/** The categories or concepts said in the text: in full, or else by their first word. */
function named(
  accounts: readonly MessageAccount[],
  kind: 'expense' | 'income',
  currency: Currency,
  said: Set<string>,
): MessageAccount[] {
  const candidates = accounts
    .filter(
      (account) => !account.archived && account.kind === kind && account.currency === currency,
    )
    .map((account) => ({
      account,
      parts: plain(account.name ?? '')
        .split(/[^a-z0-9]+/)
        .filter((part) => part.length > 2 && part !== 'del'),
    }))
    .filter(({ parts }) => parts.length > 0)
  const isSaid = (part: string) => said.has(part) || said.has(`${part}s`)
  const inFull = candidates.filter(({ parts }) => parts.every(isSaid))
  const matches = inFull.length ? inFull : candidates.filter(({ parts }) => isSaid(parts[0]!))
  return matches.map(({ account }) => account)
}

/** The account the money moved in: the one named, or the one the owner's rules give. */
function moneyAccount(
  text: string,
  kind: ParsedMovement['kind'],
  actor: Person | undefined,
  currency: Currency,
  accounts: readonly MessageAccount[],
): MessageAccount | undefined {
  const find = (prefix: string) =>
    accounts.find(
      (account) =>
        !account.archived &&
        account.kind === 'asset' &&
        account.currency === currency &&
        account.code.startsWith(prefix),
    )
  if (/\b(cuenta comun|la comun|banco nacion)\b/.test(text)) return find('P:BancoNacion:')
  // Her Galicia is the account of her own pesos.
  if (/\bgalicia\b/.test(text)) return find(actor === 'D' ? 'D:Unreconciled:' : 'C:Galicia:')
  if (/\b(mercado ?pago|mp)\b/.test(text)) return find('C:MercadoPago:')
  const common = kind === 'income' || kind === 'transfer' || (kind === 'expense' && actor === 'D')
  return common && currency === 'ARS' ? find(COMMON_PESOS) : undefined
}

export function parseMovement(
  message: string,
  { today, author, accounts }: MessageContext,
): ParsedMovement | undefined {
  const { date, rest } = takeDate(plain(message), today)
  const tokens = rest.match(/u\$s|us\$|\$|€|\d+(?:[.,]\d+)*|[a-z]+/g) ?? []
  const text = tokens.join(' ')
  // "para los dos" counts people, not money.
  const amounts = amountsIn(
    tokens.filter(
      (token, at) =>
        !(
          (token === 'uno' && tokens[at - 1] === 'cada') ||
          (token === 'dos' &&
            /^(para|entre|de) l[oa]s$/.test(`${tokens[at - 2]} ${tokens[at - 1]}`) &&
            !scales.has(tokens[at + 1] ?? ''))
        ),
    ),
  )
  if (!amounts.length) return undefined
  const byDaniela = danielaWithdrew(
    text,
    tokens,
    author,
    amounts.some((amount) => amount.currency === 'ARS'),
  )
  // Money from one sibling to the other is not one of the movements read here.
  if (!byDaniela && /\ble (pague|pago|transferi|transfirio|pase|paso)\b/.test(text))
    return undefined

  const dollars = /\b(usd|dolar|dolares|verdes)\b|u\$s|us\$/.test(text)
  const bought = /\b(compre|compro|compra|compramos|cambie|cambio|cambiamos)\b/.test(text)
  // "saqué X para comprar dólares"
  const withdrawing =
    byDaniela || (/\b(saque|saco|sacamos|retire|retiro)\b/.test(text) && buysDollars(tokens))
  const fx =
    withdrawing ||
    (bought &&
      dollars &&
      (amounts.some((amount) => amount.isRate || amount.currency === 'ARS') ||
        /\b(compre|compro|compra|compramos) (\S+ )?(dolares|usd)\b/.test(text)))
  const kind: ParsedMovement['kind'] | undefined = fx
    ? 'fx'
    : /\b(cobre|cobro|cobramos|entro|entraron)\b/.test(text)
      ? 'income'
      : /\b(saque|saco|sacamos|retire|retiro)\b/.test(text)
        ? 'transfer'
        : /\b(pague|pago|pagamos|gaste|gasto|gastamos|compre|compro|compramos|salio|costo)\b/.test(
              text,
            )
          ? 'expense'
          : undefined
  if (!kind) return undefined

  const result: ParsedMovement = { kind, missing: [], doubtful: [] }
  const { missing, doubtful } = result
  if (date) result.date = date
  else missing.push('date')
  const forWhom = forWhomIn(text, author)
  const actor = actorIn(text, author)

  if (kind === 'fx') {
    const rates = amounts.filter((amount) => amount.isRate)
    const sums = amounts.filter((amount) => !amount.isRate)
    // Dollars bought by someone named are theirs; "compré" alone does not say whose they are, and
    // neither does what someone bought for the writer or what Daniela took out.
    const forWriter = author === 'C' && /\bme (compro|compra|cambio)\b/.test(text)
    const buyers = forWriter || byDaniela ? [] : namedActors(text)
    // Two buyers name nobody.
    let owner = forWhom ?? (buyers.length === 1 ? buyers[0] : undefined)
    const usd = sums.filter((amount) => amount.currency !== 'ARS')
    const ars = sums.filter((amount) => amount.currency === 'ARS')
    if (usd.length > 1 || ars.length > 1 || rates.length > 1) doubtful.push('amount')
    else {
      const dollarsBought = usd[0]?.value
      const rate = rates[0]?.value
      const pesos =
        ars[0]?.value ?? (rate && dollarsBought ? rate * dollarsBought : undefined) ?? undefined
      if (dollarsBought) result.usdMinor = Math.round(dollarsBought * 100)
      // Pesos withdrawn and not all for one: half buy the dollars, the other half are Daniela's.
      const halved =
        withdrawing && !!ars[0] && (!owner || (/\bla mitad\b/.test(text) && owner === 'C'))
      if (halved) {
        result.withdrawnMinor = Math.round(ars[0]!.value * 100)
        owner = undefined
      } else if (pesos) result.arsMinor = Math.round(pesos * 100)
      const paid = halved ? ars[0]!.value / 2 : pesos
      if (!dollarsBought || !paid) missing.push('amount')
      // Both amounts and a rate that do not match are not for us to choose.
      else if (rate && Math.abs(rate * dollarsBought - paid) >= 1) doubtful.push('rate')
      else result.rate = String(Number((paid / dollarsBought).toFixed(6)))
    }
    // With nobody named nothing is missing: the form takes it as a split withdrawal.
    if (owner) result.forWhom = owner
    return result
  }

  // A number with its currency wins over one without: "2 teclados por 50 usd".
  const withCurrency = amounts.filter((amount) => amount.currency)
  const candidates = withCurrency.length ? withCurrency : amounts
  const amount = candidates.length === 1 && !/\d o \d/.test(text) ? candidates[0] : undefined
  if (amount) result.amountMinor = Math.round(amount.value * 100)
  else doubtful.push('amount')
  const currency = amount?.currency ?? currencyOf(tokens.find((token) => currencyOf(token)))
  if (currency) result.currency = currency
  else missing.push('currency')

  if (kind !== 'income') {
    const whom = kind === 'transfer' ? (forWhom ?? actor) : forWhom
    if (whom) result.forWhom = whom
    else missing.push('forWhom')
  }

  const account = currency && moneyAccount(text, kind, actor, currency, accounts)
  if (account) result.accountId = account.id
  else missing.push('account')

  if (kind !== 'transfer') {
    const matches = named(accounts, kind, currency ?? 'ARS', new Set(tokens))
    if (matches.length > 1) doubtful.push('category')
    else if (!matches[0] || !currency) missing.push('category')
    else result.categoryAccountId = matches[0].id
  }
  return result
}
