import { describe, expect, it } from 'vitest'
import { paymentIouDelta, presetIouDelta, transactionIouDeltas } from './iouEffect'

describe('payment IOU effect', () => {
  // Positive means Daniela owes Carlos. Cases from docs/technical-plan.md §1.2.
  it.each([
    ['shared bill from the pool', 'P', 10_000, 5_000, 0],
    ['shared bill paid by Carlos', 'C', 10_000, 5_000, 5_000],
    ['shared bill paid by Daniela', 'D', 10_000, 5_000, -5_000],
    ["Daniela's bill paid by Carlos", 'C', 10_000, 0, 10_000],
    ["Carlos's month from the pool", 'P', 10_000, 10_000, -5_000],
    ["Daniela's month from the pool", 'P', 10_000, 0, 5_000],
    ['odd shared bill from the pool', 'P', 10_001, 5_001, 0],
    ["odd Carlos's month from the pool", 'P', 10_001, 10_001, -5_000],
  ] as const)('%s', (_name, owner, total, carlos, expected) => {
    const delta = paymentIouDelta(
      { id: 'funding', owner, currency: 'ARS' },
      {
        amounts: [
          { kind: 'principal', amountMinor: total - 1 },
          { kind: 'interest', amountMinor: 1 },
        ],
        allocations: [
          { person: 'C', shareMinor: carlos },
          { person: 'D', shareMinor: total - carlos },
        ],
      },
    )
    expect(delta === undefined ? delta : delta + 0).toBe(expected)
  })

  it('has no effect to show while the shares do not match the total', () => {
    expect(
      paymentIouDelta(
        { id: 'funding', owner: 'P', currency: 'ARS' },
        {
          amounts: [{ kind: 'principal', amountMinor: 100 }],
          allocations: [
            { person: 'C', shareMinor: 50 },
            { person: 'D', shareMinor: 49 },
          ],
        },
      ),
    ).toBeUndefined()
  })
})

describe('preset IOU effect', () => {
  const accounts = [
    { id: 'c', kind: 'asset', owner: 'C', currency: 'ARS' },
    { id: 'd', kind: 'asset', owner: 'D', currency: 'ARS' },
    { id: 'p', kind: 'asset', owner: 'P', currency: 'ARS' },
    { id: 'x', kind: 'expense', owner: null, currency: 'ARS' },
  ] as const

  it.each([
    ['mine', 'c', 0],
    ['mine', 'p', -5_000],
    ['hers', 'c', 10_001],
    ['hers', 'd', 0],
    ['shared', 'c', 5_000],
    ['shared', 'd', -5_001],
    ['shared', 'p', 0],
  ] as const)('%s expense funded by %s', (preset, funding, expected) => {
    expect(
      presetIouDelta(
        {
          preset,
          amountMinor: 10_001,
          currency: 'ARS',
          fundingAccountId: funding,
          categoryAccountId: 'x',
        },
        accounts,
      ),
    ).toBe(expected)
  })

  it.each([
    ['pool-to-me', 'c', -5_000],
    ['pool-to-her', 'd', 5_001],
  ] as const)('%s transfer', (preset, recipient, expected) => {
    expect(
      presetIouDelta(
        {
          preset,
          amountMinor: 10_001,
          currency: 'ARS',
          poolAccountId: 'p',
          recipientAccountId: recipient,
        },
        accounts,
      ),
    ).toBe(expected)
  })

  it.each([
    ['d', 'c', -10_001],
    ['c', 'd', 10_001],
  ])('settlement from %s to %s', (from, to, expected) => {
    expect(
      presetIouDelta(
        {
          preset: 'settlement',
          amountMinor: 10_001,
          currency: 'ARS',
          fromAccountId: from,
          toAccountId: to,
        },
        accounts,
      ),
    ).toBe(expected)
  })

  it('has no effect to show while an account is missing', () => {
    expect(
      presetIouDelta(
        {
          preset: 'shared',
          amountMinor: 100,
          currency: 'ARS',
          fundingAccountId: '',
          categoryAccountId: 'x',
        },
        accounts,
      ),
    ).toBeUndefined()
  })
})

describe('stored entry IOU effect', () => {
  const accounts = [
    { id: 'galicia', kind: 'asset', owner: 'C', currency: 'ARS' },
    { id: 'expense', kind: 'expense', owner: null, currency: 'ARS' },
  ] as const
  const entry = {
    postings: [
      { accountId: 'expense', amountMinor: 101, currency: 'ARS' },
      { accountId: 'galicia', amountMinor: -101, currency: 'ARS' },
    ],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: 51 },
      { currency: 'ARS', person: 'D', shareMinor: 50 },
    ],
  } as const

  it('derives the change from the postings and shares', () => {
    expect(transactionIouDeltas(entry, accounts)).toMatchObject({ ARS: 50 })
  })

  it('is undefined when an account is unknown', () => {
    expect(transactionIouDeltas(entry, accounts.slice(1))).toBeUndefined()
  })
})
