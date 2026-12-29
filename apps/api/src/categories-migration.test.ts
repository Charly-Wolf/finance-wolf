import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

const expected = [
  ['sierra', 'Agua', 'P:Sierra:Water'],
  ['sierra', 'Luz', 'P:Sierra:Coop-Electric'],
  ['sierra', 'ABL', 'P:Sierra:Muni'],
  ['sierra', 'ARBA', 'P:Sierra:ARBA'],
  ['ezeiza', 'Municipal', 'C:Ezeiza:Municipal'],
  ['ezeiza', 'ARBA', 'C:ARBA'],
  ['other', 'Arreglos de casa', 'Expense:Repairs'],
  ['other', 'Abogada y trámites', 'Expense:Legal'],
  ['other', 'Teléfono e internet', 'Expense:Phone'],
  ['other', 'Viajes', 'Expense:Travel'],
  ['other', 'Regalos', 'Expense:Gifts'],
  ['other', 'Monotributo', 'C:Tax:Monotributo'],
  ['other', 'Personal', 'C:Personal:Other'],
  ['other', 'Otros', 'Expense:Other'],
  ['other', 'Gastos bancarios', 'Expense:BankFees'],
]

describe('category migration', () => {
  it('seeds each category with one expense account in ARS and one in USD', async () => {
    const { results } = await env.DB.prepare(
      `SELECT c.category_group AS grp, c.name, ars.code AS ars, usd.code AS usd,
              ars.kind AS arsKind, usd.kind AS usdKind
       FROM category c
       JOIN account ars ON ars.category_id = c.id AND ars.currency = 'ARS'
       JOIN account usd ON usd.category_id = c.id AND usd.currency = 'USD'
       ORDER BY c.rowid`,
    ).all()

    expect(results).toEqual(
      expected.map(([grp, name, code]) => ({
        grp,
        name,
        ars: code,
        usd: `${code}:USD`,
        arsKind: 'expense',
        usdKind: 'expense',
      })),
    )
  })

  it('starts with turns only for the four Sierra services', async () => {
    const { results } = await env.DB.prepare(
      'SELECT category_group AS grp, name FROM category WHERE turns = 1 ORDER BY rowid',
    ).all()

    expect(results).toEqual(expected.slice(0, 4).map(([grp, name]) => ({ grp, name })))
  })

  it('leaves no live expense account without a category', async () => {
    const { results } = await env.DB.prepare(
      "SELECT code, archived FROM account WHERE kind = 'expense' AND category_id IS NULL",
    ).all()

    expect(results).toEqual([{ code: 'D:Personal:Other', archived: 1 }])
  })

  it('refuses a category on an account that is not an expense', async () => {
    await expect(
      env.DB.prepare(
        `UPDATE account SET category_id = (SELECT id FROM category LIMIT 1)
         WHERE code = 'P:BancoNacion:ARS'`,
      ).run(),
    ).rejects.toThrow()
  })

  it('keeps the ledger triggers', async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'trigger'",
    ).all()

    expect(results).toHaveLength(17)
  })
})
