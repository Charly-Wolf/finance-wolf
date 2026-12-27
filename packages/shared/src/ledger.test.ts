import { describe, expect, it } from 'vitest'
import {
  buildPreset,
  calculateIouDeltas,
  reverseTransaction,
  splitPoolAmount,
  validateTransaction,
  type Currency,
  type LedgerAccount,
  type LedgerTransaction,
  type IouDeltas,
  type LedgerPosting,
  type Allocation,
  type TransactionPresetInput,
} from './ledger'

const asset = (id: string, currency: Currency, owner: 'C' | 'S' | 'P'): LedgerAccount => ({
  id,
  currency,
  kind: 'asset',
  owner,
})

const category = (
  id: string,
  currency: Currency,
  kind: 'income' | 'expense' | 'fx' | 'equity',
): LedgerAccount => ({ id, currency, kind })

const accounts = new Map<string, LedgerAccount>([
  ['c-ars', asset('c-ars', 'ARS', 'C')],
  ['c-ars-other', asset('c-ars-other', 'ARS', 'C')],
  ['s-ars', asset('s-ars', 'ARS', 'S')],
  ['pool-ars', asset('pool-ars', 'ARS', 'P')],
  ['c-usd', asset('c-usd', 'USD', 'C')],
  ['s-usd', asset('s-usd', 'USD', 'S')],
  ['pool-usd', asset('pool-usd', 'USD', 'P')],
  ['expense-ars', category('expense-ars', 'ARS', 'expense')],
  ['s-expense-ars', category('s-expense-ars', 'ARS', 'expense')],
  ['income-ars', category('income-ars', 'ARS', 'income')],
  ['fx-ars', category('fx-ars', 'ARS', 'fx')],
  ['fx-usd', category('fx-usd', 'USD', 'fx')],
])

const posting = (
  accountId: string,
  amountMinor: number,
  currency: Currency = 'ARS',
): LedgerPosting => ({ accountId, amountMinor, currency })

const allocation = (currency: Currency, person: 'C' | 'S', shareMinor: number): Allocation => ({
  currency,
  person,
  shareMinor,
})

const transaction = (
  postings: LedgerPosting[],
  allocations: Allocation[] = [],
): LedgerTransaction => ({ postings, allocations })

const iou = (ARS = 0, USD = 0, EUR = 0): IouDeltas => ({ ARS, USD, EUR })
const split = (currency: Currency, carlos: number, sister: number) => [
  allocation(currency, 'C', carlos),
  allocation(currency, 'S', sister),
]

const iouCases: {
  name: string
  transaction: LedgerTransaction
  expected: IouDeltas
}[] = [
  {
    name: 'shared bill 100 paid from the pool',
    transaction: transaction(
      [posting('expense-ars', 100), posting('pool-ars', -100)],
      split('ARS', 50, 50),
    ),
    expected: iou(),
  },
  {
    name: 'her flight 300 paid from the pool',
    transaction: transaction(
      [posting('s-expense-ars', 300), posting('pool-ars', -300)],
      split('ARS', 0, 300),
    ),
    expected: iou(150),
  },
  {
    name: 'Carlos pays a shared bill 100',
    transaction: transaction(
      [posting('expense-ars', 100), posting('c-ars', -100)],
      split('ARS', 50, 50),
    ),
    expected: iou(50),
  },
  {
    name: 'Carlos pays her bill 100',
    transaction: transaction(
      [posting('s-expense-ars', 100), posting('c-ars', -100)],
      split('ARS', 0, 100),
    ),
    expected: iou(100),
  },
  {
    name: "rotation bill 100, Carlos's month, paid from the pool",
    transaction: transaction(
      [posting('expense-ars', 100), posting('pool-ars', -100)],
      split('ARS', 100, 0),
    ),
    expected: iou(-50),
  },
  {
    name: 'rent 1000 deposited into the pool',
    transaction: transaction(
      [posting('pool-ars', 1000), posting('income-ars', -1000)],
      split('ARS', -500, -500),
    ),
    expected: iou(),
  },
  {
    name: 'Carlos sends his sister 100 as a settlement',
    transaction: transaction([posting('c-ars', -100), posting('s-ars', 100)]),
    expected: iou(100),
  },
  {
    name: 'Carlos-only USD purchase uses pool ARS for both currency legs',
    transaction: transaction(
      [
        posting('pool-ars', -100),
        posting('fx-ars', 100),
        posting('c-usd', 10, 'USD'),
        posting('fx-usd', -10, 'USD'),
      ],
      [...split('ARS', 100, 0), ...split('USD', -10, 0)],
    ),
    expected: iou(-50, 0),
  },
  {
    name: "shared income 100 lands in Carlos's account",
    transaction: transaction(
      [posting('c-ars', 100), posting('income-ars', -100)],
      split('ARS', -50, -50),
    ),
    expected: iou(-50),
  },
  {
    name: "shared income 100 lands in his sister's account",
    transaction: transaction(
      [posting('s-ars', 100), posting('income-ars', -100)],
      split('ARS', -50, -50),
    ),
    expected: iou(50),
  },
  {
    name: "Carlos's own income 100 lands in his account",
    transaction: transaction(
      [posting('c-ars', 100), posting('income-ars', -100)],
      split('ARS', -100, 0),
    ),
    expected: iou(),
  },
  {
    name: 'transfer between Carlos’s own accounts',
    transaction: transaction([posting('c-ars', -100), posting('c-ars-other', 100)]),
    expected: iou(),
  },
  {
    name: 'his sister sends Carlos 100 as a settlement',
    transaction: transaction([posting('s-ars', -100), posting('c-ars', 100)]),
    expected: iou(-100),
  },
  {
    name: 'shared USD purchase balances both currency legs',
    transaction: transaction(
      [
        posting('pool-ars', -100),
        posting('fx-ars', 100),
        posting('pool-usd', 10, 'USD'),
        posting('fx-usd', -10, 'USD'),
      ],
      [...split('ARS', 50, 50), ...split('USD', -5, -5)],
    ),
    expected: iou(),
  },
]

describe('calculateIouDeltas', () => {
  it.each(iouCases)('$name', ({ transaction: entry, expected }) => {
    validateTransaction(entry, accounts)
    expect(calculateIouDeltas(entry, accounts)).toEqual(expected)
  })

  it('nets any transaction to zero when followed by its reversal', () => {
    const original = iouCases[2]!.transaction
    const reversal = reverseTransaction(original)
    const originalDelta = calculateIouDeltas(original, accounts)
    const reversalDelta = calculateIouDeltas(reversal, accounts)

    expect(
      Object.fromEntries(
        Object.keys(originalDelta).map((currency) => [
          currency,
          originalDelta[currency as Currency] + reversalDelta[currency as Currency],
        ]),
      ),
    ).toEqual(iou())
  })
})

describe('splitPoolAmount', () => {
  it.each([
    [1, 1, 0],
    [-1, -1, 0],
    [3, 2, 1],
    [-3, -2, -1],
    [0, 0, 0],
  ])('splits %i minor units as Carlos %i and his sister %i', (amount, carlos, sister) => {
    expect(splitPoolAmount(amount)).toEqual({ carlosMinor: carlos, sisterMinor: sister })
  })

  it('rejects an amount that is not a safe integer', () => {
    expect(() => splitPoolAmount(1.5)).toThrow('integer')
  })
})

describe('validateTransaction', () => {
  it('rejects postings that do not sum to zero per currency', () => {
    const entry = transaction(
      [posting('expense-ars', 100), posting('c-ars', -99)],
      split('ARS', 100, 0),
    )

    expect(() => validateTransaction(entry, accounts)).toThrow(/sum to zero.*ARS/i)
  })

  it('rejects allocation shares that do not match non-asset postings', () => {
    const entry = transaction(
      [posting('expense-ars', 100), posting('c-ars', -100)],
      split('ARS', 40, 50),
    )

    expect(() => validateTransaction(entry, accounts)).toThrow(/allocation.*ARS/i)
  })

  it('rejects an account currency mismatch', () => {
    const entry = transaction(
      [posting('expense-ars', 100), posting('c-usd', -100, 'ARS')],
      split('ARS', 100, 0),
    )

    expect(() => validateTransaction(entry, accounts)).toThrow(/currency/i)
  })

  it('rejects duplicate allocations for one person and currency', () => {
    const entry = transaction(
      [posting('expense-ars', 100), posting('c-ars', -100)],
      [allocation('ARS', 'C', 50), allocation('ARS', 'C', 0), allocation('ARS', 'S', 50)],
    )

    expect(() => validateTransaction(entry, accounts)).toThrow(/duplicate.*allocation/i)
  })

  it('rejects postings and allocations outside the safe integer range', () => {
    const invalidPosting = transaction(
      [posting('expense-ars', Number.MAX_SAFE_INTEGER + 1), posting('c-ars', 0)],
      split('ARS', Number.MAX_SAFE_INTEGER + 1, 0),
    )
    const invalidAllocation = transaction(
      [posting('expense-ars', 100), posting('c-ars', -100)],
      split('ARS', Number.MAX_SAFE_INTEGER + 1, 0),
    )

    expect(() => validateTransaction(invalidPosting, accounts)).toThrow(/safe integer/i)
    expect(() => validateTransaction(invalidAllocation, accounts)).toThrow(/safe integer/i)
  })
})

describe('reverseTransaction', () => {
  it('negates every posting and allocation without mutating the original', () => {
    const original = iouCases[2]!.transaction
    const reversal = reverseTransaction(original)

    expect(reversal.postings).toEqual(
      original.postings.map((entry) => ({ ...entry, amountMinor: -entry.amountMinor })),
    )
    expect(reversal.allocations).toEqual(
      original.allocations.map((entry) => ({ ...entry, shareMinor: -entry.shareMinor })),
    )
    expect(original.postings[0]!.amountMinor).toBe(100)
    validateTransaction(reversal, accounts)
  })
})

describe('buildPreset', () => {
  const cases: {
    name: string
    input: TransactionPresetInput
    expected: LedgerTransaction
  }[] = [
    {
      name: 'mine',
      input: {
        preset: 'mine',
        amountMinor: 100,
        currency: 'ARS',
        fundingAccountId: 'c-ars',
        categoryAccountId: 'expense-ars',
      },
      expected: transaction(
        [posting('expense-ars', 100), posting('c-ars', -100)],
        split('ARS', 100, 0),
      ),
    },
    {
      name: 'hers',
      input: {
        preset: 'hers',
        amountMinor: 100,
        currency: 'ARS',
        fundingAccountId: 'c-ars',
        categoryAccountId: 's-expense-ars',
      },
      expected: transaction(
        [posting('s-expense-ars', 100), posting('c-ars', -100)],
        split('ARS', 0, 100),
      ),
    },
    {
      name: 'shared',
      input: {
        preset: 'shared',
        amountMinor: 100,
        currency: 'ARS',
        fundingAccountId: 'pool-ars',
        categoryAccountId: 'expense-ars',
      },
      expected: transaction(
        [posting('expense-ars', 100), posting('pool-ars', -100)],
        split('ARS', 50, 50),
      ),
    },
    {
      name: 'pool-to-me',
      input: {
        preset: 'pool-to-me',
        amountMinor: 100,
        currency: 'ARS',
        poolAccountId: 'pool-ars',
        recipientAccountId: 'c-ars',
      },
      expected: transaction([posting('pool-ars', -100), posting('c-ars', 100)]),
    },
    {
      name: 'pool-to-her',
      input: {
        preset: 'pool-to-her',
        amountMinor: 100,
        currency: 'ARS',
        poolAccountId: 'pool-ars',
        recipientAccountId: 's-ars',
      },
      expected: transaction([posting('pool-ars', -100), posting('s-ars', 100)]),
    },
    {
      name: 'settlement',
      input: {
        preset: 'settlement',
        amountMinor: 100,
        currency: 'ARS',
        fromAccountId: 'c-ars',
        toAccountId: 's-ars',
      },
      expected: transaction([posting('c-ars', -100), posting('s-ars', 100)]),
    },
    {
      name: 'usd-shared',
      input: {
        preset: 'usd-shared',
        arsMinor: 100,
        usdMinor: 10,
        poolArsAccountId: 'pool-ars',
        poolUsdAccountId: 'pool-usd',
        fxArsAccountId: 'fx-ars',
        fxUsdAccountId: 'fx-usd',
      },
      expected: transaction(
        [
          posting('pool-ars', -100),
          posting('fx-ars', 100),
          posting('pool-usd', 10, 'USD'),
          posting('fx-usd', -10, 'USD'),
        ],
        [...split('ARS', 50, 50), ...split('USD', -5, -5)],
      ),
    },
    {
      name: 'usd-carlos',
      input: {
        preset: 'usd-carlos',
        arsMinor: 100,
        usdMinor: 10,
        poolArsAccountId: 'pool-ars',
        carlosUsdAccountId: 'c-usd',
        fxArsAccountId: 'fx-ars',
        fxUsdAccountId: 'fx-usd',
      },
      expected: transaction(
        [
          posting('pool-ars', -100),
          posting('fx-ars', 100),
          posting('c-usd', 10, 'USD'),
          posting('fx-usd', -10, 'USD'),
        ],
        [...split('ARS', 100, 0), ...split('USD', -10, 0)],
      ),
    },
  ]

  it.each(cases)('expands the $name preset', ({ input, expected }) => {
    const result = buildPreset(input)

    expect(result).toEqual(expected)
    validateTransaction(result, accounts)
  })
})
