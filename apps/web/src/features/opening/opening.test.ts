import { describe, expect, it } from 'vitest'
import { accountId, accounts } from './fixtures'
import {
  buildOpeningRequest,
  findLiveOpening,
  openingAccounts,
  readOpening,
  type OpeningForm,
} from './opening'
import { entry } from '../history/fixtures'

function form(overrides: Partial<OpeningForm> = {}): OpeningForm {
  return {
    date: '2026-12-27',
    balances: {},
    iou: {
      ARS: { owes: 'daniela', amount: '' },
      USD: { owes: 'daniela', amount: '' },
      EUR: { owes: 'daniela', amount: '' },
    },
    ...overrides,
  }
}

const today = '2026-12-28'

describe('openingAccounts', () => {
  it('keeps the live accounts of Carlos and the pool that are not placeholders', () => {
    expect(openingAccounts(accounts).map((account) => account.code)).toEqual([
      'C:Galicia:ARS',
      'C:BancoNacion:USD:Carlos',
      'P:BancoNacion:ARS',
    ])
  })

  it('lists them by bank as the mockup does, whatever order they arrive in', () => {
    expect(openingAccounts([...accounts].reverse()).map((account) => account.code)).toEqual([
      'C:Galicia:ARS',
      'C:BancoNacion:USD:Carlos',
      'P:BancoNacion:ARS',
    ])
  })
})

describe('readOpening', () => {
  it('takes empty and zero as nothing and signs the debt by who owes', () => {
    const read = readOpening(
      form({
        balances: { [accountId(1)]: '1500,50', [accountId(2)]: '0,00', [accountId(3)]: '' },
        iou: {
          ARS: { owes: 'daniela', amount: '200' },
          USD: { owes: 'carlos', amount: '2.5' },
          EUR: { owes: 'carlos', amount: '0' },
        },
      }),
      today,
    )

    expect(read).toEqual({
      values: {
        date: '2026-12-27',
        balances: [{ accountId: accountId(1), amountMinor: 150_050 }],
        iou: { ARS: 20_000, USD: -250 },
      },
    })
  })

  it.each([
    ['a negative balance', { balances: { [accountId(1)]: '-5' } }, 'amount'],
    [
      'an unreadable debt',
      {
        iou: {
          ARS: { owes: 'daniela' as const, amount: '1,000.00' },
          USD: { owes: 'daniela' as const, amount: '' },
          EUR: { owes: 'daniela' as const, amount: '' },
        },
      },
      'amount',
    ],
    ['a future date', { date: '2026-12-29', balances: { [accountId(1)]: '1' } }, 'date'],
    ['no date', { date: '', balances: { [accountId(1)]: '1' } }, 'date'],
    ['nothing to declare', { balances: { [accountId(1)]: '0' } }, 'empty'],
  ])('refuses %s', (_, overrides, error) => {
    expect(readOpening(form(overrides), today)).toEqual({ error })
  })
})

describe('buildOpeningRequest', () => {
  it('posts the balances against the opening equity with the declared debt', () => {
    const request = buildOpeningRequest(
      {
        date: '2026-12-27',
        balances: [{ accountId: accountId(2), amountMinor: 1_000 }],
        iou: { ARS: 300 },
      },
      { id: accountId(99), description: 'Saldo inicial', accounts },
    )

    expect(request).toEqual({
      id: accountId(99),
      date: '2026-12-27',
      description: 'Saldo inicial',
      kind: 'opening',
      postings: [
        { accountId: accountId(2), amountMinor: 1_000, currency: 'ARS' },
        { accountId: accountId(8), amountMinor: -1_000, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: -800 },
        { currency: 'ARS', person: 'D', shareMinor: -200 },
      ],
    })
  })
})

describe('findLiveOpening', () => {
  it('skips voided openings', () => {
    const voided = entry(1, { kind: 'opening', reversedById: entry(2).id })
    const live = entry(3, { kind: 'opening' })

    expect(findLiveOpening([entry(4), voided])).toBeUndefined()
    expect(findLiveOpening([entry(4), voided, live])).toBe(live)
  })
})
