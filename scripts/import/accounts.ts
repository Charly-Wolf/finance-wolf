// The accounts the import books to, by code. A test checks them against the migrations.
import type { Currency, LedgerAccount, Person } from '../../packages/shared/src/ledger.ts'
import { fold } from './normalize.ts'

const asset = (id: string, owner: Person, currency: Currency): LedgerAccount => ({
  id,
  kind: 'asset',
  owner,
  currency,
})
const expense = (id: string): LedgerAccount => ({ id, kind: 'expense', currency: 'ARS' })

export const accounts: ReadonlyMap<string, LedgerAccount> = new Map(
  [
    asset('C:Galicia:ARS', 'C', 'ARS'),
    asset('C:MercadoPago:ARS', 'C', 'ARS'),
    asset('C:Unreconciled:ARS', 'C', 'ARS'),
    asset('C:Unreconciled:EUR', 'C', 'EUR'),
    asset('D:Unreconciled:ARS', 'D', 'ARS'),
    asset('D:Unreconciled:EUR', 'D', 'EUR'),
    expense('C:ARBA'),
    expense('C:Ezeiza:Municipal'),
    expense('C:Tax:Monotributo'),
    expense('P:Sierra:ARBA'),
    expense('P:Sierra:Coop-Electric'),
    expense('P:Sierra:Muni'),
    expense('P:Sierra:Water'),
  ].map((account) => [account.id, account]),
)

export interface ConceptRule {
  currency: Currency
  expenseAccountCode?: string
  /** Why the rows of this concept cannot be booked without the owner. */
  problem?: string
}

const rotation = (expenseAccountCode: string): ConceptRule => ({
  currency: 'ARS',
  expenseAccountCode,
})
const noRule = 'no allocation rule for this concept'

const conceptRules: readonly (readonly [RegExp, ConceptRule])[] = [
  [/^(?:a ?- ?)?(?:sierra )?sanitario$/, rotation('P:Sierra:Water')],
  [/^(?:b ?- ?)?(?:sierra )?abl$/, rotation('P:Sierra:Muni')],
  [/^(?:c ?- ?)?(?:sierra )?luz$/, rotation('P:Sierra:Coop-Electric')],
  [
    /^(?:d ?- ?)?(?:sierra )?arba$/,
    {
      currency: 'ARS',
      expenseAccountCode: 'P:Sierra:ARBA',
      problem: 'split bill: the total and the shares need a decision',
    },
  ],
  [/^ezeiza\b/, { currency: 'ARS', problem: noRule }],
  [/^alemania\b/, { currency: 'EUR', problem: noRule }],
]

export function conceptRule(concept: string): ConceptRule {
  const text = fold(concept)
  const match = conceptRules.find(([pattern]) => pattern.test(text))
  return match?.[1] ?? { currency: 'ARS', problem: 'unknown concept' }
}

export function personFrom(name: string): Person | undefined {
  const text = fold(name)
  // "Charly" is Carlos; the sheet may add which place the bill belongs to.
  if (/^(?:carlos|charly)(?: - (?:ezeiza|alemania))?$/.test(text)) return 'C'
  return text === 'daniela' ? 'D' : undefined
}

/** Only Carlos's own banks are known accounts; a payment channel does not say whose money left. */
export function fundingAccountCode(payer: Person, method: string, currency: Currency): string {
  const text = fold(method)
  if (payer === 'C' && currency === 'ARS') {
    if (text.includes('galicia')) return 'C:Galicia:ARS'
    if (text.includes('mercado pago')) return 'C:MercadoPago:ARS'
  }
  return `${payer}:Unreconciled:${currency}`
}
