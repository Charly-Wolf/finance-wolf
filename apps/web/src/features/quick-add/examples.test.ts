import { parseMovement, type Person } from '@finance-wolf/shared'
import { describe, expect, it } from 'vitest'
import es from '../../locales/es.json'
import { usdAccounts } from '../../lib/usdFixtures'
import { exampleKeys, exampleTextKey } from './examples'

const named = (code: string, kind: 'asset' | 'income' | 'expense', name?: string) => ({
  id: code,
  code,
  kind,
  owner: kind === 'asset' ? ('C' as const) : null,
  currency: 'ARS' as const,
  archived: false,
  name,
})

const accounts = [
  ...usdAccounts,
  named('C:MercadoPago:ARS', 'asset'),
  named('P:Power', 'expense', 'Luz'),
  named('P:Rent', 'income', 'Alquiler Ezeiza'),
  named('P:Pension', 'income', 'Pensión'),
]

const textOf = (key: string) =>
  key.split('.').reduce<unknown>((at, part) => (at as Record<string, unknown>)[part], es) as string

describe('the examples of a message', () => {
  it.each<Person>(['C', 'D'])('are read whole when %s writes them', (author) => {
    expect(exampleKeys).toHaveLength(6)
    for (const key of exampleKeys) {
      const text = textOf(exampleTextKey(key, author))
      const parsed = parseMovement(text, { today: '2027-01-02', author, accounts })
      expect({ text, missing: parsed?.missing, doubtful: parsed?.doubtful }).toEqual({
        text,
        missing: [],
        doubtful: [],
      })
    }
  })

  it('pays her own expense from her Galicia, not from his Mercado Pago', () => {
    const text = textOf(exampleTextKey('myExpense', 'D'))
    const parsed = parseMovement(text, { today: '2027-01-02', author: 'D', accounts })
    expect(parsed?.accountId).toBe(
      usdAccounts.find((account) => account.code === 'D:Unreconciled:ARS')?.id,
    )
  })
})
