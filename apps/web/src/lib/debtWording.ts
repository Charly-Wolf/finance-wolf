import { debtChange, PERSON_NAMES, type Currency, type Person } from '@finance-wolf/shared'
import { formatMoney } from './money'

/** Green is in the viewer's favour, red against. */
export type DebtPhrase = { text: string; tone: 'up' | 'down' }

type Translate = (key: string, values: Record<string, string>) => string

/** What a change does to the debt there was, from `me`; undefined when it changes nothing. */
export function debtPhrase(
  t: Translate,
  me: Person,
  before: number,
  delta: number,
  currency: Currency,
): DebtPhrase | undefined {
  const change = debtChange(before, delta)
  if (!change) return undefined
  const tone = (me === 'C' ? delta : -delta) > 0 ? 'up' : 'down'
  if (change.type === 'settled') return { text: t(`debt.settled.${currency}`, {}), tone }
  const who = change.debtor === me ? 'mine' : 'theirs'
  const text = t(`debt.${change.type}.${who}`, {
    amount: formatMoney(change.minor, currency),
    name: PERSON_NAMES[me === 'C' ? 'D' : 'C'],
  })
  return { text, tone }
}
