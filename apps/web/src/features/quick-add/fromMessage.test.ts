import { describe, expect, it } from 'vitest'
import type { Account } from '../../lib/api'
import { readMessage } from './fromMessage'

const account = (id: string, code: string, extra: Partial<Account> = {}): Account => ({
  id,
  code,
  kind: 'asset',
  owner: code[0] as 'C' | 'D' | 'P',
  currency: 'ARS',
  archived: false,
  ...extra,
})
const lawn = {
  name: 'Corte de pasto',
  group: 'other' as const,
  icon: 'zap',
  turns: false,
}
const accounts = [
  account('pool', 'P:BancoNacion:ARS'),
  account('galicia', 'C:Galicia:ARS'),
  account('lawn', 'P:Lawn', { kind: 'expense', owner: null, category: lawn }),
]
const read = (text: string, list = accounts) => readMessage(text, '2027-01-01', 'C', list)

describe('readMessage', () => {
  it('gives the fields of an expense', () => {
    expect(read('daniela pagó corte de pasto hoy por 50000 pesos para los dos')).toMatchObject({
      kind: 'expense',
      date: '2027-01-01',
      amountMinor: 5_000_000,
      currency: 'ARS',
      preset: 'shared',
      fundingAccountId: 'pool',
      categoryAccountId: 'lawn',
    })
  })

  it('leaves out what the message does not say', () => {
    const found = read('pagué 100 pesos')
    expect(found?.preset).toBeUndefined()
    expect(found?.fundingAccountId).toBeUndefined()
    expect(found?.categoryAccountId).toBeUndefined()
  })

  it('splits a transfer into the account it leaves and the one it reaches', () => {
    expect(read('saqué 2000 pesos a mi galicia')).toMatchObject({
      kind: 'draw',
      preset: 'pool-to-me',
      recipientAccountId: 'galicia',
    })
  })

  it('turns who the dollars are for into their owner', () => {
    expect(read('compré 100 dólares a 1500 para los dos')).toMatchObject({
      kind: 'usd',
      owner: 'half',
      usdMinor: 10_000,
      arsMinor: 15_000_000,
    })
    expect(read('compré 100 dólares a 1500')?.owner).toBeUndefined()
  })

  it('ignores a category only the other one uses', () => {
    const hers = accounts.map((item) =>
      item.id === 'lawn' ? { ...item, category: { ...lawn, usedBy: 'D' as const } } : item,
    )
    expect(read('pagué corte de pasto 100 pesos', hers)?.categoryAccountId).toBeUndefined()
  })

  it('gives nothing for a text without a movement', () => {
    expect(read('nos vemos el 5')).toBeUndefined()
  })
})
