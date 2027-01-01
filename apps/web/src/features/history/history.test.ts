import { describe, expect, it } from 'vitest'
import type { Account } from '../../lib/api'
import { accounts, entry, transfer, withDebt, withdrawalPurchase } from './fixtures'
import { usdAccounts } from '../../lib/usdFixtures'
import { historyRows as rowsOf } from './history'

const historyRows = (
  listed: Parameters<typeof withDebt>[0],
  known: Account[],
  opening?: Parameters<typeof rowsOf>[2],
) => rowsOf(withDebt(listed, known), known, opening)

describe('history rows', () => {
  it('describes an expense with its funding, split and IOU effect', () => {
    expect(historyRows([entry(1)], accounts)).toEqual([
      {
        id: entry(1).id,
        date: '2026-12-27',
        description: 'Entry 1',
        voided: false,
        isPayment: false,
        isWithdrawal: false,
        category: undefined,
        concept: undefined,
        isPurchase: false,
        rate: undefined,
        isSettlement: false,
        isOpening: false,
        beforeOpening: null,
        needsOpening: false,
        isIncome: false,
        sign: 'out',
        look: { name: 'more', tone: 'work' },
        amounts: [{ currency: 'ARS', minor: 10_000 }],
        balances: [],
        from: ['C:Galicia:ARS'],
        to: [],
        split: 'shared',
        effects: [{ currency: 'ARS', minor: 5_000 }],
        debtBefore: { ARS: 0, USD: 0, EUR: 0 },
        debtWithout: { ARS: 0, USD: 0, EUR: 0 },
        editable: {
          preset: 'shared',
          amountMinor: 10_000,
          currency: 'ARS',
          date: '2026-12-27',
          description: 'Entry 1',
          fundingAccountId: accounts[1]?.id,
          categoryAccountId: accounts[2]?.id,
        },
      },
    ])
  })

  it('shows both ends of a transfer', () => {
    expect(historyRows([entry(1, transfer)], accounts)[0]).toMatchObject({
      amounts: [{ currency: 'ARS', minor: 700 }],
      from: ['P:BancoNacion:ARS'],
      to: ['C:Galicia:ARS'],
      split: undefined,
      effects: [{ currency: 'ARS', minor: -350 }],
    })
  })

  it.each([
    [10_000, 0, 'carlos'],
    [0, 10_000, 'daniela'],
    [7_000, 3_000, undefined],
  ] as const)('names the split C %i / D %i', (c, d, split) => {
    const allocations = [
      { currency: 'ARS', person: 'C', shareMinor: c },
      { currency: 'ARS', person: 'D', shareMinor: d },
    ] as const
    expect(historyRows([entry(1, { allocations: [...allocations] })], accounts)[0]?.split).toBe(
      split,
    )
  })

  it('marks what was voided or paid', () => {
    const rows = historyRows(
      [entry(2, { reversedById: entry(1).id }), entry(3, { instanceId: entry(9).id })],
      accounts,
    )
    expect(rows.map((row) => [row.id, row.voided, row.isPayment])).toEqual([
      [entry(2).id, true, false],
      [entry(3).id, false, true],
    ])
  })
})

describe('sign and icon', () => {
  const income = (code: string): Account => ({
    id: '00000000-0000-4000-8000-000000000009',
    code,
    kind: 'income',
    owner: null,
    currency: 'ARS',
    archived: false,
  })
  const row = (overrides: Parameters<typeof entry>[1], known = accounts) =>
    historyRows([entry(1, overrides)], known)[0]

  it.each([
    ['mower', { name: 'mower', tone: 'doc' }],
    ['unheard-of', { name: 'more', tone: 'work' }],
  ])('gives an expense a minus and the icon of its category: %s', (icon, look) => {
    const known = accounts.map((account) =>
      account.kind === 'expense'
        ? { ...account, category: { name: 'Pasto', group: 'sierra' as const, icon, turns: false } }
        : account,
    )
    expect(row({}, known)).toMatchObject({ sign: 'out', look })
    expect(row({ instanceId: entry(9).id }, known)).toMatchObject({ sign: 'out', look })
  })

  it.each([
    ['P:Rent-Ezeiza2', 'house'],
    ['P:BankInterest', 'landmark'],
  ])('gives an income a plus and the icon of its concept: %s', (code, name) => {
    const concept = { ...income(code), concept: { name: 'Concepto', icon: name } }
    const postings = [
      { accountId: accounts[0]!.id, amountMinor: 100, currency: 'ARS' as const },
      { accountId: concept.id, amountMinor: -100, currency: 'ARS' as const },
    ]
    expect(row({ kind: 'income', postings }, [...accounts, concept])).toMatchObject({
      sign: 'in',
      look: { name, tone: 'doc' },
    })
  })

  it.each([
    ['transfer', 'swap'],
    ['settlement', 'swap'],
    ['fx', 'dollar'],
    ['opening', 'scale'],
  ] as const)('gives no sign to money that is neither: %s', (kind, name) => {
    expect(row({ ...transfer, kind })).toMatchObject({
      sign: undefined,
      look: { name, tone: 'work' },
    })
  })
})

describe('shared income', () => {
  it('is tagged, shows where it landed and can be edited', () => {
    const income: Account = {
      id: '00000000-0000-4000-8000-000000000009',
      code: 'P:Pension',
      kind: 'income',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const row = historyRows(
      [
        entry(1, {
          kind: 'income',
          postings: [
            { accountId: accounts[0]!.id, amountMinor: 100, currency: 'ARS' },
            { accountId: income.id, amountMinor: -100, currency: 'ARS' },
          ],
          allocations: [
            { currency: 'ARS', person: 'C', shareMinor: -50 },
            { currency: 'ARS', person: 'D', shareMinor: -50 },
          ],
        }),
      ],
      [...accounts, income],
    )[0]

    expect(row).toMatchObject({
      isIncome: true,
      from: [],
      to: ['P:BancoNacion:ARS'],
      split: 'shared',
      effects: [],
      editable: {
        preset: 'shared-income',
        amountMinor: 100,
        currency: 'ARS',
        receivingAccountId: accounts[0]!.id,
        incomeAccountId: income.id,
      },
    })
  })

  it('can only be voided when the form does not offer its concept', () => {
    const other: Account = {
      id: '00000000-0000-4000-8000-000000000008',
      code: 'C:Rent-Apartment',
      kind: 'income',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const transaction = entry(1, {
      kind: 'income',
      postings: [
        { accountId: accounts[0]!.id, amountMinor: 100, currency: 'ARS' },
        { accountId: other.id, amountMinor: -100, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: -50 },
        { currency: 'ARS', person: 'D', shareMinor: -50 },
      ],
    })

    expect(historyRows([transaction], [...accounts, other])[0]?.editable).toBeUndefined()
  })

  it('can only be voided when it used common dollars', () => {
    const common: Account = {
      id: '00000000-0000-4000-8000-000000000009',
      code: 'P:BancoNacion:USD:Shared',
      kind: 'asset',
      owner: 'P',
      currency: 'USD',
      archived: false,
    }
    const water: Account = {
      id: '00000000-0000-4000-8000-000000000010',
      code: 'P:Sierra:Water:USD',
      kind: 'expense',
      owner: null,
      currency: 'USD',
      archived: false,
    }
    const transaction = entry(1, {
      postings: [
        { accountId: water.id, amountMinor: 100, currency: 'USD' },
        { accountId: common.id, amountMinor: -100, currency: 'USD' },
      ],
      allocations: [
        { currency: 'USD', person: 'C', shareMinor: 50 },
        { currency: 'USD', person: 'D', shareMinor: 50 },
      ],
    })

    expect(historyRows([transaction], [common, water])[0]?.editable).toBeUndefined()
  })
})

describe('historyRows with a USD purchase', () => {
  const purchase = (carlosShare: number, usdCode: string) => {
    const id = (code: string) => usdAccounts.find((account) => account.code === code)!.id
    const half = (total: number) => Math.round(total * carlosShare)
    return entry(1, {
      kind: 'fx',
      fxRate: '533.6',
      fxSource: 'Banco Nación',
      postings: [
        { accountId: id('P:BancoNacion:ARS'), amountMinor: -5_336_000, currency: 'ARS' },
        { accountId: id('FX:ARS'), amountMinor: 5_336_000, currency: 'ARS' },
        { accountId: id(usdCode), amountMinor: 10_000, currency: 'USD' },
        { accountId: id('FX:USD'), amountMinor: -10_000, currency: 'USD' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: half(5_336_000) },
        { currency: 'ARS', person: 'D', shareMinor: 5_336_000 - half(5_336_000) },
        { currency: 'USD', person: 'C', shareMinor: -half(10_000) },
        { currency: 'USD', person: 'D', shareMinor: -(10_000 - half(10_000)) },
      ],
    })
  }

  it('does not call a sale of dollars a purchase', () => {
    const bought = purchase(0.5, 'P:BancoNacion:USD:Shared')
    const sold = {
      ...bought,
      postings: bought.postings.map((posting) => ({
        ...posting,
        amountMinor: -posting.amountMinor,
      })),
    }

    expect(historyRows([sold], usdAccounts)[0]).toMatchObject({
      isPurchase: false,
      look: { name: 'dollar', tone: 'work' },
    })
  })

  it.each([
    [0.5, 'P:BancoNacion:USD:Shared', 'shared', []],
    [1, 'C:BancoNacion:USD:Carlos', 'carlos', [{ currency: 'ARS', minor: -2_668_000 }]],
    [0, 'D:BancoNacion:USD:Daniela', 'daniela', [{ currency: 'ARS', minor: 2_668_000 }]],
  ])('reads Carlos share %s', (share, code, split, effects) => {
    expect(historyRows([purchase(share, code)], usdAccounts)[0]).toMatchObject({
      isPurchase: true,
      look: { name: 'usd-purchase', tone: 'work' },
      rate: '533.6',
      amounts: [
        { currency: 'USD', minor: 10_000 },
        { currency: 'ARS', minor: 5_336_000 },
      ],
      from: ['P:BancoNacion:ARS'],
      to: [code],
      split,
      effects,
    })
  })

  const fields = {
    date: '2026-12-27',
    description: 'Entry 1',
    arsMinor: 5_336_000,
    usdMinor: 10_000,
    fxRate: '533.6',
  }
  const [forCarlos, forDaniela] = [
    purchase(1, 'C:BancoNacion:USD:Carlos'),
    purchase(0, 'D:BancoNacion:USD:Daniela'),
  ]

  it.each([
    ['carlos', forCarlos],
    ['daniela', forDaniela],
  ])('fills the form with a purchase for %s', (owner, listed) => {
    const [row] = historyRows([listed], usdAccounts)

    expect(row?.editable).toMatchObject({ ...fields, owner })
  })

  it.each([
    ['common dollars', purchase(0.5, 'P:BancoNacion:USD:Shared')],
    ['a voided one', { ...forCarlos, reversedById: entry(9).id }],
    // The form would change them without saying so.
    ['a rate that is not the one of its amounts', { ...forCarlos, fxRate: '533' }],
    ['another source of the rate', { ...forCarlos, fxSource: 'bank' }],
  ])('can only be voided: %s', (_name, listed) => {
    expect(historyRows([listed], usdAccounts)[0]?.editable).toBeUndefined()
  })

  it('can only be voided when the form does not use one of its accounts', () => {
    const renamed = usdAccounts.map((account) =>
      account.code === 'C:BancoNacion:USD:Carlos' ? { ...account, code: 'C:Other:USD' } : account,
    )

    expect(historyRows([forCarlos], renamed)[0]?.editable).toBeUndefined()
  })

  it('needs a live opening when it is marked', () => {
    const marked = { ...forCarlos, beforeOpening: 'included' as const }
    const live = { id: entry(9).id, date: '2026-12-28' }

    expect(historyRows([marked], usdAccounts, null)[0]).toMatchObject({
      editable: undefined,
      needsOpening: true,
    })
    expect(historyRows([marked], usdAccounts, live)[0]?.editable).toMatchObject({
      owner: 'carlos',
      beforeOpening: 'included',
    })
  })
})

it('counts only the pesos used as the cost of a purchase out of a withdrawal', () => {
  expect(historyRows([withdrawalPurchase(1, usdAccounts)], usdAccounts)[0]).toMatchObject({
    isPurchase: true,
    amounts: [
      { currency: 'USD', minor: 20_000 },
      { currency: 'ARS', minor: 25_000_000 },
    ],
    restMinor: 25_000_000,
    from: ['P:BancoNacion:ARS'],
    to: ['C:BancoNacion:USD:Carlos'],
    split: 'carlos',
    effects: [],
    editable: { owner: 'split', withdrawnMinor: 50_000_000, arsMinor: 25_000_000 },
  })
})

describe('editing an entry dated before the opening', () => {
  const opening = { id: '00000000-0000-4000-8000-000000000999', date: '2026-12-28' }

  it('keeps the answer an included entry had', () => {
    const [row] = historyRows([entry(1, { beforeOpening: 'included' })], accounts, opening)

    expect(row?.editable).toMatchObject({ beforeOpening: 'included' })
    expect(row?.editable).not.toHaveProperty('openingId')
    expect(row?.needsOpening).toBe(false)
  })

  it('names the live opening for a forgotten one', () => {
    const [row] = historyRows([entry(1, { beforeOpening: 'forgotten' })], accounts, opening)

    expect(row?.editable).toMatchObject({ beforeOpening: 'forgotten', openingId: opening.id })
  })

  it('cannot edit a marked entry while no opening is live', () => {
    const [marked, ordinary] = historyRows(
      [entry(1, { beforeOpening: 'included' }), entry(2)],
      accounts,
      null,
    )

    expect(marked?.editable).toBeUndefined()
    expect(marked?.needsOpening).toBe(true)
    expect(ordinary?.editable).toBeDefined()
    expect(ordinary?.needsOpening).toBe(false)
  })

  it('leaves it editable when the opening could not be read: the API still decides', () => {
    const [row] = historyRows([entry(1, { beforeOpening: 'included' })], accounts)

    expect(row?.editable).toMatchObject({ beforeOpening: 'included' })
    expect(row?.needsOpening).toBe(false)
  })
})
