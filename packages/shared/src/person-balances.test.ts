import { describe, expect, it } from 'vitest'
import { calculatePersonBalances } from './person-balances'
import type { AccountOwner } from './ledger'
import type { Currency } from './money'

function account(code: string, owner: AccountOwner, minor: number, currency: Currency = 'ARS') {
  return { code, owner, currency, minor }
}

function pair(result: ReturnType<typeof calculatePersonBalances>, currency: Currency) {
  const find = (person: 'C' | 'D') =>
    result.find((b) => b.person === person && b.currency === currency)?.minor
  return [find('C'), find('D')]
}

describe('calculatePersonBalances', () => {
  it.each([
    { name: 'even pool, no debt', pool: 100, iou: 0, expected: [50, 50] },
    { name: 'odd centavo goes to Carlos', pool: 101, iou: 0, expected: [51, 50] },
    { name: 'Daniela owes Carlos', pool: 101, iou: 30, expected: [81, 20] },
    { name: 'Carlos owes Daniela', pool: 101, iou: -30, expected: [21, 80] },
    { name: 'negative pool', pool: -101, iou: 0, expected: [-51, -50] },
    { name: 'debt larger than the pool', pool: 10, iou: 40, expected: [45, -35] },
  ])('$name', ({ pool, iou, expected }) => {
    const result = calculatePersonBalances(
      [account('P:BancoNacion:ARS', 'P', pool)],
      [{ currency: 'ARS', minor: iou }],
    )

    expect(pair(result, 'ARS')).toEqual(expected)
  })

  it('adds each own dollar account held in the common money, and nothing else', () => {
    const result = calculatePersonBalances(
      [
        account('P:BancoNacion:USD:Shared', 'P', 2401, 'USD'),
        account('C:BancoNacion:USD:Carlos', 'C', 800, 'USD'),
        account('D:BancoNacion:USD:Daniela', 'D', 300, 'USD'),
        account('C:Galicia:USD', 'C', 999, 'USD'),
        account('C:MercadoPago:ARS', 'C', 999),
        account('C:Unreconciled:USD', 'C', 999, 'USD'),
        account('D:Unreconciled:USD', 'D', 999, 'USD'),
      ],
      [{ currency: 'USD', minor: 0 }],
    )

    expect(pair(result, 'USD')).toEqual([2001, 1500])
    expect(pair(result, 'ARS')).toEqual([0, 0])
  })

  it('splits the pool total once, so the two balances add up to the common money', () => {
    const result = calculatePersonBalances(
      [account('P:BancoNacion:ARS', 'P', 3), account('P:Other:ARS', 'P', 3)],
      [{ currency: 'ARS', minor: 7 }],
    )

    expect(pair(result, 'ARS')).toEqual([10, -4])
  })

  it.each([
    { name: 'no debt', iou: 0 },
    { name: 'Daniela owes Carlos', iou: 30 },
    { name: 'Carlos owes Daniela', iou: -30 },
    { name: 'debt larger than the part', iou: 90 },
  ])('says what each balance is made of: $name', ({ iou }) => {
    const [carlos, daniela] = calculatePersonBalances(
      [
        account('P:BancoNacion:USD:Shared', 'P', 101, 'USD'),
        account('C:BancoNacion:USD:Carlos', 'C', 800, 'USD'),
        account('D:BancoNacion:USD:Daniela', 'D', 300, 'USD'),
        account('C:Galicia:USD', 'C', 999, 'USD'),
      ],
      [{ currency: 'USD', minor: iou }],
    ).filter((balance) => balance.currency === 'USD')

    // The odd centavo is Carlos's, and the debt is the only thing left between the two.
    expect(carlos).toEqual({
      person: 'C',
      currency: 'USD',
      poolMinor: 51,
      ownMinor: 800,
      minor: 851 + iou,
    })
    expect(daniela).toEqual({
      person: 'D',
      currency: 'USD',
      poolMinor: 50,
      ownMinor: 300,
      minor: 350 - iou,
    })
  })

  it('returns both people in every currency', () => {
    expect(calculatePersonBalances([], [])).toHaveLength(6)
  })

  it('rejects totals outside the safe integer range', () => {
    expect(() =>
      calculatePersonBalances(
        [account('C:BancoNacion:USD:Carlos', 'C', Number.MAX_SAFE_INTEGER, 'USD')],
        [{ currency: 'USD', minor: 1 }],
      ),
    ).toThrow()
  })
})
