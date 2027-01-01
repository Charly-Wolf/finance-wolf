import { describe, expect, it } from 'vitest'
import {
  buildOpening,
  buildPreset,
  isCommonForeignAccount,
  usesCommonForeignMoney,
  calculateIouDeltas,
  deriveFxRate,
  presetFromTransaction,
  purchaseFromTransaction,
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

const asset = (id: string, currency: Currency, owner: 'C' | 'D' | 'P'): LedgerAccount => ({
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
  ['d-ars', asset('d-ars', 'ARS', 'D')],
  ['pool-ars', asset('pool-ars', 'ARS', 'P')],
  ['c-usd', asset('c-usd', 'USD', 'C')],
  ['d-usd', asset('d-usd', 'USD', 'D')],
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

const allocation = (currency: Currency, person: 'C' | 'D', shareMinor: number): Allocation => ({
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
  allocation(currency, 'D', sister),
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
    transaction: transaction([posting('c-ars', -100), posting('d-ars', 100)]),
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
      [posting('d-ars', 100), posting('income-ars', -100)],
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
    transaction: transaction([posting('d-ars', -100), posting('c-ars', 100)]),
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
      [allocation('ARS', 'C', 50), allocation('ARS', 'C', 0), allocation('ARS', 'D', 50)],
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
        recipientAccountId: 'd-ars',
      },
      expected: transaction([posting('pool-ars', -100), posting('d-ars', 100)]),
    },
    {
      name: 'settlement',
      input: {
        preset: 'settlement',
        amountMinor: 100,
        currency: 'ARS',
        fromAccountId: 'c-ars',
        toAccountId: 'd-ars',
      },
      expected: transaction([posting('c-ars', -100), posting('d-ars', 100)]),
    },
    {
      name: 'usd-half',
      input: {
        preset: 'usd-half',
        arsMinor: 100,
        usdMinor: 10,
        poolArsAccountId: 'pool-ars',
        carlosUsdAccountId: 'c-usd',
        danielaUsdAccountId: 'd-usd',
        fxArsAccountId: 'fx-ars',
        fxUsdAccountId: 'fx-usd',
      },
      expected: transaction(
        [
          posting('pool-ars', -100),
          posting('fx-ars', 100),
          posting('c-usd', 5, 'USD'),
          posting('d-usd', 5, 'USD'),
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
    {
      name: 'usd-daniela',
      input: {
        preset: 'usd-daniela',
        arsMinor: 100,
        usdMinor: 10,
        poolArsAccountId: 'pool-ars',
        danielaUsdAccountId: 'd-usd',
        fxArsAccountId: 'fx-ars',
        fxUsdAccountId: 'fx-usd',
      },
      expected: transaction(
        [
          posting('pool-ars', -100),
          posting('fx-ars', 100),
          posting('d-usd', 10, 'USD'),
          posting('fx-usd', -10, 'USD'),
        ],
        [...split('ARS', 0, 100), ...split('USD', 0, -10)],
      ),
    },
    {
      name: 'usd-carlos-rest-daniela',
      input: {
        preset: 'usd-carlos-rest-daniela',
        withdrawnMinor: 300,
        arsMinor: 100,
        usdMinor: 10,
        poolArsAccountId: 'pool-ars',
        danielaArsAccountId: 'd-ars',
        carlosUsdAccountId: 'c-usd',
        fxArsAccountId: 'fx-ars',
        fxUsdAccountId: 'fx-usd',
      },
      expected: transaction(
        [
          posting('pool-ars', -300),
          posting('fx-ars', 100),
          posting('d-ars', 200),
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

  const purchase = {
    poolArsAccountId: 'pool-ars',
    fxArsAccountId: 'fx-ars',
    fxUsdAccountId: 'fx-usd',
  }
  const purchases = [
    {
      ...purchase,
      preset: 'usd-half',
      carlosUsdAccountId: 'c-usd',
      danielaUsdAccountId: 'd-usd',
    },
    { ...purchase, preset: 'usd-carlos', carlosUsdAccountId: 'c-usd' },
    { ...purchase, preset: 'usd-daniela', danielaUsdAccountId: 'd-usd' },
  ] as const

  // Positive means Daniela owes Carlos; Carlos's half of the pool takes the odd centavo.
  it.each([
    [100, 10, [0, -50, 50]],
    [101, 11, [0, -50, 51]],
    [1, 1, [0, 0, 1]],
  ])('changes only the ARS debt when %i ARS buy %i USD', (arsMinor, usdMinor, expected) => {
    purchases.forEach((input, index) => {
      const entry = buildPreset({ ...input, arsMinor, usdMinor })
      const reversal = reverseTransaction(entry)
      const change = expected[index]!

      validateTransaction(entry, accounts)
      validateTransaction(reversal, accounts)
      expect(calculateIouDeltas(entry, accounts)).toEqual(iou(change))
      expect(calculateIouDeltas(reversal, accounts)).toEqual(iou(change === 0 ? 0 : -change))
    })
  })
})

describe('dollars for Carlos with part of a withdrawal', () => {
  // Carlos's half of the withdrawal takes the odd centavo; positive means Daniela owes Carlos.
  it.each([
    ['exactly half', 50_000_000, 25_000_000, 0],
    ['the bigger half of an odd amount', 101, 51, 0],
    ['the smaller half of an odd amount', 101, 50, 1],
    ['less than half', 50_000_000, 20_000_000, 5_000_000],
    ['more than half', 50_000_000, 30_000_000, -5_000_000],
  ])('changes the debt by the difference from %s', (_, withdrawnMinor, arsMinor, change) => {
    const entry = buildPreset({
      preset: 'usd-carlos-rest-daniela',
      withdrawnMinor,
      arsMinor,
      usdMinor: 11,
      poolArsAccountId: 'pool-ars',
      danielaArsAccountId: 'd-ars',
      carlosUsdAccountId: 'c-usd',
      fxArsAccountId: 'fx-ars',
      fxUsdAccountId: 'fx-usd',
    })
    const reversal = reverseTransaction(entry)

    validateTransaction(entry, accounts)
    validateTransaction(reversal, accounts)
    expect(calculateIouDeltas(entry, accounts)).toEqual(iou(change))
    expect(calculateIouDeltas(reversal, accounts)).toEqual(iou(0 - change))
  })
})

describe('deriveFxRate', () => {
  it.each([
    ['exact', 14_500_000, 10_000, '1450'],
    ['with decimals', 14_505_000, 10_000, '1450.5'],
    ['repeating, rounded down', 10_000, 300, '33.3333'],
    ['repeating, rounded up', 20_000, 300, '66.6667'],
    ['tie, rounded up', 100_005, 100_000, '1.0001'],
    ['below one', 5, 1_000, '0.005'],
    ['the largest amount', Number.MAX_SAFE_INTEGER, 1, '9007199254740991'],
  ])('derives a rate that is %s', (_name, arsMinor, usdMinor, expected) => {
    expect(deriveFxRate(arsMinor, usdMinor)).toBe(expected)
  })

  it.each([
    ['rounds to zero', 1, 1_000_000],
    ['has no pesos', 0, 100],
    ['has no dollars', 100, 0],
    ['has negative pesos', -100, 100],
    ['has negative dollars', 100, -100],
    ['has a fraction', 100.5, 100],
    ['is out of range', Number.MAX_SAFE_INTEGER + 1, 100],
  ])('gives no rate when it %s', (_name, arsMinor, usdMinor) => {
    expect(deriveFxRate(arsMinor, usdMinor)).toBeUndefined()
  })
})

describe('presetFromTransaction', () => {
  const spend = (preset: 'mine' | 'hers' | 'shared', amountMinor: number) =>
    ({
      preset,
      amountMinor,
      currency: 'ARS',
      fundingAccountId: preset === 'mine' ? 'pool-ars' : 'c-ars',
      categoryAccountId: 'expense-ars',
    }) as const
  const move = (preset: 'pool-to-me' | 'pool-to-her', amountMinor: number) =>
    ({
      preset,
      amountMinor,
      currency: 'ARS',
      poolAccountId: 'pool-ars',
      recipientAccountId: preset === 'pool-to-me' ? 'c-ars' : 'd-ars',
    }) as const
  const stored = (input: TransactionPresetInput, kind: string) => ({
    kind,
    ...buildPreset(input),
  })

  it.each([100, 101, 2])('inverts every quick-add preset for %i', (amount) => {
    for (const preset of ['mine', 'hers', 'shared'] as const) {
      const input = spend(preset, amount)
      expect(presetFromTransaction(stored(input, 'expense'), accounts)).toEqual(input)
    }
    for (const preset of ['pool-to-me', 'pool-to-her'] as const) {
      const input = move(preset, amount)
      expect(presetFromTransaction(stored(input, 'transfer'), accounts)).toEqual(input)
    }
  })

  it('reads a shared centavo as Mío, which is stored identically', () => {
    const original = buildPreset(spend('shared', 1))
    const inverted = presetFromTransaction({ kind: 'expense', ...original }, accounts)

    expect(inverted?.preset).toBe('mine')
    expect(inverted && buildPreset(inverted)).toEqual(original)
  })

  it.each([
    ['mine from the pool', spend('mine', 101), 'expense', -50],
    ["Daniela's paid by Carlos", spend('hers', 101), 'expense', 101],
    ['shared paid by Carlos', spend('shared', 101), 'expense', 50],
    ['pool to Carlos', move('pool-to-me', 101), 'transfer', -50],
    ['pool to Daniela', move('pool-to-her', 101), 'transfer', 51],
  ] as const)('keeps the IOU effect of %s', (_name, input, kind, expected) => {
    const inverted = presetFromTransaction(stored(input, kind), accounts)

    expect(inverted && calculateIouDeltas(buildPreset(inverted), accounts)).toEqual(iou(expected))
  })

  it('does not depend on the order of postings and allocations', () => {
    const input = spend('shared', 101)
    const { postings, allocations } = buildPreset(input)
    const reordered = {
      kind: 'expense',
      postings: [...postings].reverse(),
      allocations: [...allocations].reverse(),
    }

    expect(presetFromTransaction(reordered, accounts)).toEqual(input)
  })

  const expense = buildPreset(spend('shared', 100))
  const transfer = buildPreset(move('pool-to-me', 100))

  it.each([
    ['a settlement from the pool', { kind: 'settlement', ...transfer }],
    ['a reversal', { kind: 'reversal', ...reverseTransaction(expense) }],
    ['a negative amount', { kind: 'expense', ...reverseTransaction(expense) }],
    ['a transfer into the pool', { kind: 'transfer', ...reverseTransaction(transfer) }],
    [
      'a custom split',
      { kind: 'expense', ...transaction([...expense.postings], split('ARS', 70, 30)) },
    ],
    [
      'income',
      {
        kind: 'income',
        ...transaction([posting('c-ars', 100), posting('income-ars', -100)], split('ARS', -100, 0)),
      },
    ],
    [
      'a transfer between own accounts',
      {
        kind: 'transfer',
        ...transaction([posting('c-ars', -100), posting('c-ars-other', 100)]),
      },
    ],
    [
      'an unknown account',
      {
        kind: 'expense',
        ...transaction(
          [posting('expense-ars', 100), posting('missing', -100)],
          split('ARS', 50, 50),
        ),
      },
    ],
    [
      'a USD purchase',
      {
        kind: 'fx',
        ...buildPreset({
          preset: 'usd-carlos',
          arsMinor: 1000,
          usdMinor: 1,
          poolArsAccountId: 'pool-ars',
          carlosUsdAccountId: 'c-usd',
          fxArsAccountId: 'fx-ars',
          fxUsdAccountId: 'fx-usd',
        }),
      },
    ],
  ])('leaves %s alone', (_name, value) => {
    expect(presetFromTransaction(value, accounts)).toBeUndefined()
  })
})

describe('purchaseFromTransaction', () => {
  const pool = {
    poolArsAccountId: 'pool-ars',
    fxArsAccountId: 'fx-ars',
    fxUsdAccountId: 'fx-usd',
  }
  const purchases = (arsMinor: number, usdMinor: number) =>
    [
      {
        ...pool,
        preset: 'usd-half',
        arsMinor,
        usdMinor,
        carlosUsdAccountId: 'c-usd',
        danielaUsdAccountId: 'd-usd',
      },
      { ...pool, preset: 'usd-carlos', arsMinor, usdMinor, carlosUsdAccountId: 'c-usd' },
      { ...pool, preset: 'usd-daniela', arsMinor, usdMinor, danielaUsdAccountId: 'd-usd' },
      ...[arsMinor * 2, arsMinor * 2 - 1, arsMinor + 1].map((withdrawnMinor) => ({
        ...pool,
        preset: 'usd-carlos-rest-daniela' as const,
        withdrawnMinor,
        arsMinor,
        usdMinor,
        danielaArsAccountId: 'd-ars',
        carlosUsdAccountId: 'c-usd',
      })),
    ] as const

  it.each([
    [100, 10],
    [101, 11],
    [2, 2],
  ])('inverts every purchase of %i ARS for %i USD, in any order', (arsMinor, usdMinor) => {
    for (const input of purchases(arsMinor, usdMinor)) {
      const { postings, allocations } = buildPreset(input)

      expect(purchaseFromTransaction({ kind: 'fx', postings, allocations }, accounts)).toEqual(
        input,
      )
      const reordered = {
        kind: 'fx',
        postings: [...postings].reverse(),
        allocations: [...allocations].reverse(),
      }
      expect(purchaseFromTransaction(reordered, accounts)).toEqual(input)
    }
  })

  const [half, carlos, daniela, withdrawal] = purchases(100, 10).map((input) => buildPreset(input))
  const sharedDollars = transaction(
    [
      posting('pool-ars', -100),
      posting('fx-ars', 100),
      posting('pool-usd', 10, 'USD'),
      posting('fx-usd', -10, 'USD'),
    ],
    [...split('ARS', 50, 50), ...split('USD', -5, -5)],
  )

  it.each([
    ['common dollars', { kind: 'fx', ...sharedDollars }],
    ['a sale', { kind: 'fx', ...reverseTransaction(carlos!) }],
    ['a reversal', { kind: 'reversal', ...reverseTransaction(half!) }],
    ['another kind', { kind: 'transfer', ...carlos! }],
    ['another split', { kind: 'fx', ...carlos!, allocations: daniela!.allocations }],
    [
      'a withdrawal with another split',
      { kind: 'fx', ...withdrawal!, allocations: half!.allocations },
    ],
    [
      'pesos that are not from the pool',
      {
        kind: 'fx',
        ...carlos!,
        postings: carlos!.postings.map((item) =>
          item.accountId === 'pool-ars' ? { ...item, accountId: 'c-ars' } : item,
        ),
      },
    ],
    [
      'an unknown account',
      {
        kind: 'fx',
        ...carlos!,
        postings: carlos!.postings.map((item) =>
          item.accountId === 'c-usd' ? { ...item, accountId: 'missing' } : item,
        ),
      },
    ],
    [
      'an expense',
      {
        kind: 'expense',
        ...buildPreset({
          preset: 'mine',
          amountMinor: 100,
          currency: 'ARS',
          fundingAccountId: 'pool-ars',
          categoryAccountId: 'expense-ars',
        }),
      },
    ],
    // Only Carlos's account is stored, so the entry does not say where hers would be.
    ['one cent in halves', { kind: 'fx', ...buildPreset(purchases(100, 1)[0]) }],
  ])('leaves %s alone', (_name, value) => {
    expect(purchaseFromTransaction(value, accounts)).toBeUndefined()
  })
})

describe('shared-income preset', () => {
  const income = (receivingAccountId: string, amountMinor = 100_001) =>
    ({
      preset: 'shared-income',
      amountMinor,
      currency: 'ARS',
      receivingAccountId,
      incomeAccountId: 'income-ars',
    }) as const

  it.each([
    ['the pool', 'pool-ars', 0],
    ["Carlos's account", 'c-ars', -50_000],
    ["Daniela's account", 'd-ars', 50_001],
  ])('splits income landing in %s', (_name, receivingAccountId, delta) => {
    const built = buildPreset(income(receivingAccountId))

    expect(built).toEqual(
      transaction(
        [posting(receivingAccountId, 100_001), posting('income-ars', -100_001)],
        split('ARS', -50_001, -50_000),
      ),
    )
    expect(calculateIouDeltas(built, accounts)).toEqual(iou(delta))
    expect(calculateIouDeltas(reverseTransaction(built), accounts)).toEqual(iou(0 - delta))
  })

  it.each([100_001, 100, 1])('reads an income of %i back for editing', (amount) => {
    for (const receiving of ['pool-ars', 'c-ars', 'd-ars']) {
      const input = income(receiving, amount)
      expect(presetFromTransaction({ kind: 'income', ...buildPreset(input) }, accounts)).toEqual(
        input,
      )
    }
  })

  const built = buildPreset(income('pool-ars', 100))

  it.each([
    ['another split', { ...built, allocations: split('ARS', -100, 0) }],
    ['no split', { ...built, allocations: [] }],
    [
      'money from another asset',
      { ...built, postings: [posting('pool-ars', 100), posting('c-ars', -100)] },
    ],
    [
      'money from an expense category',
      { ...built, postings: [posting('pool-ars', 100), posting('expense-ars', -100)] },
    ],
  ])('does not offer to edit an income with %s', (_name, value) => {
    expect(presetFromTransaction({ kind: 'income', ...value }, accounts)).toBeUndefined()
  })
})

describe('buildOpening', () => {
  const openingAccounts = new Map<string, LedgerAccount>([
    ...accounts,
    ['equity-ars', category('equity-ars', 'ARS', 'equity')],
    ['equity-usd', category('equity-usd', 'USD', 'equity')],
  ])
  const equityAccountIds = { ARS: 'equity-ars', USD: 'equity-usd' }
  const build = (balances: [string, number][], iou: Partial<Record<Currency, number>> = {}) =>
    buildOpening(
      {
        balances: balances.map(([accountId, amountMinor]) => ({ accountId, amountMinor })),
        iou,
        equityAccountIds,
      },
      openingAccounts,
    )

  it.each<{
    name: string
    balances: [string, number][]
    iou: Partial<Record<Currency, number>>
    expected: LedgerTransaction
  }>([
    {
      name: "gives Carlos the odd centavo of the pool and keeps Daniela's debt",
      balances: [['pool-ars', 101]],
      iou: { ARS: 30 },
      expected: transaction(
        [posting('pool-ars', 101), posting('equity-ars', -101)],
        [allocation('ARS', 'C', -81), allocation('ARS', 'D', -20)],
      ),
    },
    {
      name: 'records a debt that Carlos owes Daniela',
      balances: [['c-ars', 100]],
      iou: { ARS: -40 },
      expected: transaction(
        [posting('c-ars', 100), posting('equity-ars', -100)],
        [allocation('ARS', 'C', -60), allocation('ARS', 'D', -40)],
      ),
    },
    {
      name: 'records a debt in a currency without balances',
      balances: [],
      iou: { USD: 25 },
      expected: transaction(
        [posting('equity-usd', 0, 'USD')],
        [allocation('USD', 'C', -25), allocation('USD', 'D', 25)],
      ),
    },
    {
      name: 'mixes Carlos and pool balances and skips empty ones',
      balances: [
        ['c-ars', 200],
        ['c-ars-other', 0],
        ['pool-ars', 100],
      ],
      iou: {},
      expected: transaction(
        [posting('c-ars', 200), posting('pool-ars', 100), posting('equity-ars', -300)],
        [allocation('ARS', 'C', -250), allocation('ARS', 'D', -50)],
      ),
    },
  ])('$name', ({ balances, iou, expected }) => {
    const opening = build(balances, iou)

    expect(opening).toEqual(expected)
    expect(calculateIouDeltas(opening, openingAccounts)).toEqual({
      ARS: 0,
      USD: 0,
      EUR: 0,
      ...iou,
    })
    const reversed = calculateIouDeltas(reverseTransaction(opening), openingAccounts)
    for (const currency of ['ARS', 'USD', 'EUR'] as const) {
      expect(reversed[currency] + (iou[currency] ?? 0)).toBe(0)
    }
  })

  it('keeps currencies apart', () => {
    const opening = build(
      [
        ['c-ars', 100],
        ['c-usd', 7],
      ],
      { ARS: 10, USD: -3 },
    )

    expect(calculateIouDeltas(opening, openingAccounts)).toEqual({ ARS: 10, USD: -3, EUR: 0 })
  })

  it.each<[string, [string, number][], Partial<Record<Currency, number>>, RegExp]>([
    ['nothing to open', [['c-ars', 0]], { ARS: 0 }, /at least one posting/],
    ['a negative balance', [['c-ars', -1]], {}, /negative/],
    ['a fractional balance', [['c-ars', 1.5]], {}, /safe integer/],
    ['a fractional debt', [], { ARS: 0.5 }, /safe integer/],
    ['a non-asset account', [['expense-ars', 1]], {}, /not an asset account/],
    ['an unknown account', [['missing', 1]], {}, /Unknown account/],
    [
      'a repeated account',
      [
        ['c-ars', 1],
        ['c-ars', 2],
      ],
      {},
      /Duplicate balance/,
    ],
    ['a currency without an equity account', [], { EUR: 5 }, /equity account for EUR/],
  ])('rejects %s', (_name, balances, iou, message) => {
    expect(() => build(balances, iou)).toThrow(message)
  })
})

describe('dollars always belong to someone', () => {
  const chart = new Map<string, LedgerAccount>([
    ['pool-ars', { id: 'pool-ars', kind: 'asset', owner: 'P', currency: 'ARS' }],
    ['pool-usd', { id: 'pool-usd', kind: 'asset', owner: 'P', currency: 'USD' }],
    ['c-usd', { id: 'c-usd', kind: 'asset', owner: 'C', currency: 'USD' }],
  ])

  it('calls common only what the pool holds outside pesos', () => {
    expect([...chart.values()].filter(isCommonForeignAccount).map(({ id }) => id)).toEqual([
      'pool-usd',
    ])
  })

  it('tells whether an entry touches common dollars', () => {
    const moves = (accountId: string) => ({
      postings: [{ accountId, amountMinor: 1, currency: 'USD' as const }],
      allocations: [],
    })

    expect(usesCommonForeignMoney(moves('pool-usd'), chart)).toBe(true)
    expect(usesCommonForeignMoney(moves('c-usd'), chart)).toBe(false)
  })

  it('leaves no empty posting when one centavo cannot be halved', () => {
    const entry = buildPreset({
      preset: 'usd-half',
      arsMinor: 100,
      usdMinor: 1,
      poolArsAccountId: 'pool-ars',
      carlosUsdAccountId: 'c-usd',
      danielaUsdAccountId: 'd-usd',
      fxArsAccountId: 'fx-ars',
      fxUsdAccountId: 'fx-usd',
    })

    expect(entry.postings.map((posting) => posting.accountId)).toEqual([
      'pool-ars',
      'fx-ars',
      'c-usd',
      'fx-usd',
    ])
  })
})
